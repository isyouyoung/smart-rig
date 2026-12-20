package com.smartrig.service.impl;

import com.smartrig.dto.InventoryBulkInRequestDTO;
import com.smartrig.dto.InventoryBulkInResponseDTO;
import com.smartrig.dto.InventoryHistoryDeleteRequestDTO;
import com.smartrig.dto.InventoryHistoryResponseDTO;
import com.smartrig.dto.InventoryInRequestDTO;
import com.smartrig.dto.InventoryInResponseDTO;
import com.smartrig.dto.RecentActivityResponseDTO;
import com.smartrig.exception.ModelNotFoundException;
import com.smartrig.repository.InventoryHistoryRepository;
import com.smartrig.repository.ModelRepository;
import com.smartrig.repository.StockRepository;
import com.smartrig.repository.entity.InventoryHistoryEntity;
import com.smartrig.repository.entity.ModelEntity;
import com.smartrig.repository.entity.StockEntity;
import com.smartrig.service.IInventoryService;
import com.smartrig.service.ILedgerService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class InventoryService implements IInventoryService {

    private final ModelRepository modelRepository;
    private final StockRepository stockRepository;
    private final InventoryHistoryRepository inventoryHistoryRepository;
    private final ILedgerService ledgerService;   // 매입부품 등록 -> 계좌에서 출금

    // 판매 PC가 남기는 기록 메모의 앞부분 (CompletePcService에서 이 모양으로 저장한다)
    //   "판매 PC #5 조립"            -> 조립할 때 부품 출고
    //   "판매 PC #5 삭제로 재고 복구" -> 삭제할 때 부품 재고 복구
    // 대시보드 "부품 입출고"에서는 이 기록들을 뺀다.
    private static final String PC_MEMO_PREFIX = "판매 PC #";

    // 재고 증가와 기록 저장을 한 트랜잭션으로 묶는다.
    // 둘 중 하나라도 실패하면 둘 다 취소되어 재고와 장부가 어긋나지 않는다.
    @Transactional
    @Override
    public InventoryInResponseDTO stockIn(InventoryInRequestDTO dto) {

        // 1. 존재하는 부품인지 확인
        modelRepository.findById(dto.modelId())
                .orElseThrow(() ->
                        new ModelNotFoundException("입고할 모델이 존재하지 않습니다. ID: " + dto.modelId())
                );

        // 2. 재고 행 찾기. 아직 없으면 수량 0으로 새로 만든다.
        StockEntity stock = stockRepository.findByModelId(dto.modelId())
                .orElseGet(() -> stockRepository.save(
                        StockEntity.builder().modelId(dto.modelId()).build()
                ));

        // 3. 재고 증가 (저장은 트랜잭션이 끝날 때 자동으로 반영된다)
        stock.increase(dto.quantity());

        // 4. 입고 기록 저장
        InventoryHistoryEntity history = inventoryHistoryRepository.save(
                InventoryHistoryEntity.ofIn(
                        dto.modelId(),
                        dto.quantity(),
                        dto.unitPrice(),
                        dto.purchaseDate(),
                        dto.memo()
                )
        );

        return new InventoryInResponseDTO(
                history.getHistoryId(),
                dto.modelId(),
                dto.quantity(),
                stock.getQuantity()
        );
    }

    // 여러 부품을 한 번에 입고한다 (매입부품 등록 화면)
    //
    // 핵심: 메서드 전체가 트랜잭션 하나다.
    // 5번째 줄에서 실패하면(없는 부품 등) 앞의 1~4번째 줄 입고도 전부 취소(롤백)된다.
    // -> "반만 들어간 입고"가 생기지 않는다.
    //
    // 줄마다 위의 stockIn()을 그대로 재사용한다. (재고 증가 + 기록 저장 로직을 두 번 쓰지 않으려고)
    // 같은 클래스 안에서 부르는 거라 stockIn의 @Transactional이 따로 동작하진 않지만,
    // 이미 이 메서드의 트랜잭션 안이라서 전부 한 트랜잭션으로 묶인다.
    @Transactional
    @Override
    public InventoryBulkInResponseDTO stockInBulk(InventoryBulkInRequestDTO dto) {

        int totalQuantity = 0;
        long totalPrice = 0;

        for (InventoryBulkInRequestDTO.Item item : dto.items()) {

            stockIn(new InventoryInRequestDTO(
                    item.modelId(),
                    item.quantity(),
                    item.unitPrice(),
                    dto.purchaseDate(),   // 구매일, 메모는 모든 줄에 똑같이
                    dto.memo()
            ));

            totalQuantity += item.quantity();
            if (item.unitPrice() != null) {
                totalPrice += item.unitPrice() * item.quantity();
            }
        }

        // 계좌 장부: 화면 확인창에서 정한 금액만큼 출금 (매입가 합계가 기본값, 고칠 수 있음)
        // 같은 트랜잭션 -> 입고가 실패하면 출금 기록도 같이 취소된다
        // 금액을 안 보냈거나 0이면 계좌는 그대로
        // (부품 화면의 [입고] 버튼으로 1개씩 넣는 건 계좌에 반영하지 않는다)
        if (dto.accountAmount() != null) {
            ledgerService.recordPurchase(dto.accountAmount(), dto.items().size(), dto.memo());
        }

        return new InventoryBulkInResponseDTO(dto.items().size(), totalQuantity, totalPrice);
    }

    // 최근 "부품" 입출고 size줄 + 부품 이름 (beforeId가 있으면 그 기록 아래부터 = [더보기])
    // 판매 PC 조립/삭제 기록은 여기서 빼고, 판매 PC는 대시보드의 판매중/예약중/판매완료 탭에서 따로 본다
    // 조회만 하므로 readOnly (변경 감지를 안 해서 조금 가볍다)
    @Transactional(readOnly = true)
    @Override
    public List<RecentActivityResponseDTO> getRecentHistory(Long beforeId, int size) {

        // 한 번에 너무 많이 달라고 하면 막는다 (1 ~ 50줄)
        int limit = Math.max(1, Math.min(size, 50));

        // 처음 열 때(beforeId 없음)는 "모든 번호보다 큰 값"을 넣어서 맨 위부터 가져온다
        long before = (beforeId == null) ? Long.MAX_VALUE : beforeId;

        // 1. 최근 부품 기록 limit건 (메모가 "판매 PC #..."인 기록은 DB에서 걸러서 가져온다)
        List<InventoryHistoryEntity> histories = inventoryHistoryRepository.findPartHistoryBefore(
                PC_MEMO_PREFIX + "%", before, PageRequest.of(0, limit));

        // 2. 부품 이름을 "한 번에" 조회 (N+1 방지: WHERE model_id IN (...) 1번)
        List<Long> modelIds = histories.stream()
                .map(InventoryHistoryEntity::getModelId)
                .distinct()
                .toList();

        Map<Long, String> nameById = modelRepository.findAllById(modelIds).stream()
                .filter(m -> m.getModelName() != null)   // toMap은 값이 null이면 터진다
                .collect(Collectors.toMap(ModelEntity::getModelId, ModelEntity::getModelName));

        // 3. 기록 1건 = 1줄
        return histories.stream()
                .map(h -> RecentActivityResponseDTO.ofPart(
                        InventoryHistoryResponseDTO.of(h, nameById.getOrDefault(h.getModelId(), "(삭제된 부품)"))))
                .toList();
    }

    // 입출고 기록 삭제 (관리자만)
    //
    // 기록(장부)만 지운다. 재고 수량은 건드리지 않는다.
    //  -> 재고까지 되돌리면, 판매 PC 삭제할 때의 재고 복구와 겹쳐서 수량이 두 번 바뀔 수 있다
    //
    // 하나라도 없는 번호면 아무것도 안 지운다 (트랜잭션 + 먼저 개수 확인)
    @Transactional
    @Override
    public int deleteHistory(InventoryHistoryDeleteRequestDTO dto) {

        List<Long> ids = dto.historyIds().stream().distinct().toList();

        List<InventoryHistoryEntity> found = inventoryHistoryRepository.findAllById(ids);

        if (found.size() != ids.size()) {
            throw new NoSuchElementException("이미 지워진 기록이 있어요. 새로고침 후 다시 해주세요.");
        }

        inventoryHistoryRepository.deleteAll(found);
        return found.size();
    }
}
