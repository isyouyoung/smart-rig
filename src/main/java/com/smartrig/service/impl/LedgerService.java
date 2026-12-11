package com.smartrig.service.impl;

import com.smartrig.dto.LedgerEntryRequestDTO;
import com.smartrig.dto.LedgerResponseDTO;
import com.smartrig.repository.AccountLedgerRepository;
import com.smartrig.repository.UserInfoRepository;
import com.smartrig.repository.entity.AccountLedgerEntity;
import com.smartrig.repository.entity.CompletePcEntity;
import com.smartrig.repository.entity.LedgerType;
import com.smartrig.repository.entity.PcStatus;
import com.smartrig.repository.entity.UserInfoEntity;
import com.smartrig.service.ILedgerService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class LedgerService implements ILedgerService {

    private final AccountLedgerRepository accountLedgerRepository;
    private final UserInfoRepository userInfoRepository;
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

    // 매입부품 등록: 확인창에서 정한 금액만큼 출금 (0이나 빈칸이면 기록 안 남김)
    @Transactional
    @Override
    public void recordPurchase(long amount, int lineCount, String memo) {

        if (amount <= 0) {
            return;
        }

        String text = "매입부품 등록 (" + lineCount + "줄)";
        if (memo != null && !memo.isBlank()) {
            text += " - " + memo.trim();
        }

        accountLedgerRepository.save(AccountLedgerEntity.of(
                LedgerType.OUT, Math.toIntExact(amount), cut(text), null));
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

        return new LedgerResponseDTO(balance,
                all.stream().map(LedgerResponseDTO.Row::from).toList());
    }

    // description 칸이 255자라서 넘치면 자른다
    private String cut(String text) {
        return text.length() <= 255 ? text : text.substring(0, 255);
    }
}
