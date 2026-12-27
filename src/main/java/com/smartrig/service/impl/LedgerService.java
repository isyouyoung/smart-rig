package com.smartrig.service.impl;

import com.smartrig.dto.LedgerEntryRequestDTO;
import com.smartrig.dto.LedgerResponseDTO;
import com.smartrig.dto.StockValueRequestDTO;
import com.smartrig.repository.AccountLedgerRepository;
import com.smartrig.repository.CompletePcRepository;
import com.smartrig.repository.MarketPriceRepository;
import com.smartrig.repository.StockRepository;
import com.smartrig.repository.StockValuationRepository;
import com.smartrig.repository.UserInfoRepository;
import com.smartrig.repository.entity.AccountLedgerEntity;
import com.smartrig.repository.entity.CompletePcEntity;
import com.smartrig.repository.entity.LedgerType;
import com.smartrig.repository.entity.MarketPriceEntity;
import com.smartrig.repository.entity.PcStatus;
import com.smartrig.repository.entity.StockEntity;
import com.smartrig.repository.entity.StockValuationEntity;
import com.smartrig.repository.entity.UserInfoEntity;
import com.smartrig.service.ILedgerService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class LedgerService implements ILedgerService {

    private final AccountLedgerRepository accountLedgerRepository;
    private final UserInfoRepository userInfoRepository;
    private final StockRepository stockRepository;           // 재고 자산 계산용
    private final MarketPriceRepository marketPriceRepository;
    private final CompletePcRepository completePcRepository;
    private final StockValuationRepository stockValuationRepository;
    private final PasswordEncoder passwordEncoder;   // SecurityConfig의 BCrypt

    // ===== 화면용 (비밀번호 필요) =====

    @Transactional(readOnly = true)
    @Override
    public LedgerResponseDTO getLedger(String userId, String password) {
        checkPassword(userId, password);
        return buildResponse();
    }

    @Transactional
    @Override
    public LedgerResponseDTO addEntry(String userId, LedgerEntryRequestDTO dto) {
        checkPassword(userId, dto.password());

        accountLedgerRepository.save(
                AccountLedgerEntity.of(dto.type(), dto.amount(), dto.description().trim(), null));

        return buildResponse();
    }

    // 부품 재고 평가액 덮어쓰기 (더티 체킹: findById -> update -> 트랜잭션 끝에 UPDATE)
    @Transactional
    @Override
    public LedgerResponseDTO updateStockValue(String userId, StockValueRequestDTO dto) {
        checkPassword(userId, dto.password());

        findStockValuation().update(dto.amount());

        // 더티 체킹 UPDATE는 원래 트랜잭션이 끝날 때 나간다.
        // 그런데 수정일(upd_dt)은 UPDATE가 나갈 때 채워져서, 바로 아래 응답에 새 수정일을 담으려고 여기서 먼저 내보낸다.
        stockValuationRepository.flush();

        return buildResponse();
    }

    // ===== 다른 서비스에서 자동으로 부르는 것 (비밀번호 없음, 관리자만 쓰는 API 안에서만 불린다) =====

    // 판매 PC 한 대의 "받은 돈"을 지금 상태에 맞춘다.
    //   목표 = 판매완료면 판매가, 판매중·예약중이면 0
    //   지금까지 받은 돈 = 이 PC 번호로 쌓인 기록 합계 (입금 +, 출금 -)
    //   차이만큼만 새 기록을 남긴다
    //
    // 예) 136,000원에 판매완료          -> 목표 136,000 / 받은 돈 0       -> 입금 136,000
    //     판매완료 상태에서 130,000으로 수정 -> 목표 130,000 / 받은 돈 136,000 -> 출금 6,000 (가격 정정)
    //     판매중으로 되돌림(환불)        -> 목표 0 / 받은 돈 130,000       -> 출금 130,000 (환불)
    //     아무것도 안 바뀌면              -> 차이 0 -> 기록 안 남김
    //
    // 부르는 쪽(CompletePcService)의 트랜잭션 안에서 같이 돈다 -> PC 수정이 실패하면 장부 기록도 같이 취소
    @Transactional
    @Override
    public void syncPcSale(CompletePcEntity pc) {

        long target = (pc.getStatus() == PcStatus.SOLD_OUT) ? pc.getPrice() : 0;

        long received = accountLedgerRepository.findByPcId(pc.getPcId()).stream()
                .mapToLong(AccountLedgerEntity::signedAmount)
                .sum();

        long diff = target - received;
        if (diff == 0) {
            return;
        }

        String label = "판매 PC #" + pc.getPcId() + " " + pc.getName();
        String reason;
        if (diff > 0) {
            reason = (received == 0) ? "판매" : "가격 정정";
        } else {
            reason = (target == 0) ? "환불/판매 취소" : "가격 정정";
        }

        accountLedgerRepository.save(AccountLedgerEntity.of(
                diff > 0 ? LedgerType.IN : LedgerType.OUT,
                Math.toIntExact(Math.abs(diff)),
                cut(label + " " + reason),
                pc.getPcId()));
    }

    // 매입 등록: 확인창에서 정한 금액만큼 출금 (0이나 빈칸이면 기록 안 남김)
    @Transactional
    @Override
    public void recordPurchase(long amount, int lineCount, String memo) {

        if (amount <= 0) {
            return;
        }

        String text = "매입 등록 (" + lineCount + "줄)";
        if (memo != null && !memo.isBlank()) {
            text += " - " + memo.trim();
        }

        accountLedgerRepository.save(AccountLedgerEntity.of(
                LedgerType.OUT, Math.toIntExact(amount), cut(text), null));
    }

    // 부품 단품 판매: 재고 관리 화면의 [출고]에서 적은 "받은 금액"만큼 입금
    // 재고를 빼는 쪽(InventoryService.stockOut)의 트랜잭션 안에서 같이 돈다 -> 하나라도 실패하면 전부 취소
    @Transactional
    @Override
    public void recordPartSale(long amount, String partName, int quantity, String reason) {

        if (amount <= 0) {
            return;
        }

        accountLedgerRepository.save(AccountLedgerEntity.of(
                LedgerType.IN, Math.toIntExact(amount),
                cut("부품 출고: " + partName + " " + quantity + "개 - " + reason), null));
    }

    // ===== 내부 =====

    // 로그인한 본인의 비밀번호가 맞는지 (DB에는 BCrypt 해시로 저장돼 있어서 matches로 비교)
    // 틀리면 400 (401로 보내면 화면이 로그인 창으로 튕겨서 일부러 400)
    private void checkPassword(String userId, String rawPassword) {

        UserInfoEntity user = userInfoRepository.findByUserId(userId)
                .orElseThrow(() -> new IllegalArgumentException("사용자 정보를 찾을 수 없어요."));

        if (!passwordEncoder.matches(rawPassword, user.getPassword())) {
            throw new IllegalArgumentException("비밀번호가 맞지 않아요.");
        }
    }

    private LedgerResponseDTO buildResponse() {

        List<AccountLedgerEntity> all = accountLedgerRepository.findAllByOrderByLedgerIdDesc();

        long balance = all.stream().mapToLong(AccountLedgerEntity::signedAmount).sum();

        // ----- 부품 재고: 총 자산에는 직접 입력한 값을 쓴다 -----
        StockValuationEntity valuation = findStockValuation();

        // ----- 참고용 예상 재고 가치 = Σ 매입 시세 × 수량 -----
        // 판매 PC에 들어간 부품은 등록할 때 재고에서 이미 빠졌으니 여기서 겹쳐 세지 않는다.
        List<StockEntity> stocks = stockRepository.findAll().stream()
                .filter(s -> s.getQuantity() != null && s.getQuantity() > 0)
                .toList();

        // model_id -> 매입 시세 (시세 줄이 없거나 price가 NULL이면 맵에 없음)
        Map<Long, Integer> buyPrice = marketPriceRepository
                .findByModelIdIn(stocks.stream().map(StockEntity::getModelId).toList())
                .stream()
                .filter(p -> p.getPrice() != null)
                .collect(Collectors.toMap(MarketPriceEntity::getModelId, MarketPriceEntity::getPrice));

        long expectedStockValue = 0;
        int noPriceStockCount = 0;
        for (StockEntity s : stocks) {
            Integer price = buyPrice.get(s.getModelId());
            if (price == null) {
                noPriceStockCount++;      // 시세 없음 -> 계산에서 빼고 개수만 센다
                continue;
            }
            expectedStockValue += (long) price * s.getQuantity();
        }

        // ----- 판매중 + 예약중 PC: 지금 판매가 그대로 -----
        // 가격을 고치면 그 가격으로 바로 바뀐다.
        List<CompletePcEntity> salePcs =
                completePcRepository.findByStatusIn(List.of(PcStatus.SALE, PcStatus.RESERVED));
        long salePcValue = salePcs.stream().mapToLong(CompletePcEntity::getPrice).sum();

        return new LedgerResponseDTO(balance,
                valuation.getAmount(), valuation.getUpdDt(),
                expectedStockValue, noPriceStockCount,
                salePcValue, salePcs.size(),
                all.stream().map(LedgerResponseDTO.Row::from).toList());
    }

    // 부품 재고 평가액 줄 (테이블 만들 때 SQL로 넣어 둔 valuation_id = 1)
    private StockValuationEntity findStockValuation() {
        return stockValuationRepository.findById(StockValuationEntity.ONLY_ID)
                .orElseThrow(() -> new IllegalStateException(
                        "STOCK_VALUATION 테이블에 valuation_id = 1 줄이 없어요. 처음 만든 SQL의 INSERT를 실행해 주세요."));
    }

    // description 칸이 255자라서 넘치면 자른다
    private String cut(String text) {
        return text.length() <= 255 ? text : text.substring(0, 255);
    }
}
