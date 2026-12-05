package com.smartrig.service.impl;

import com.smartrig.dto.InventoryBulkInRequestDTO;
import com.smartrig.dto.InventoryBulkInResponseDTO;
import com.smartrig.dto.InventoryHistoryResponseDTO;
import com.smartrig.dto.InventoryInRequestDTO;
import com.smartrig.dto.InventoryInResponseDTO;
import com.smartrig.exception.ModelNotFoundException;
import com.smartrig.repository.InventoryHistoryRepository;
import com.smartrig.repository.ModelRepository;
import com.smartrig.repository.StockRepository;
import com.smartrig.repository.entity.InventoryHistoryEntity;
import com.smartrig.repository.entity.ModelEntity;
import com.smartrig.repository.entity.StockEntity;
import com.smartrig.service.IInventoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class InventoryService implements IInventoryService {

    private final ModelRepository modelRepository;
    private final StockRepository stockRepository;
    private final InventoryHistoryRepository inventoryHistoryRepository;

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

        return new InventoryBulkInResponseDTO(dto.items().size(), totalQuantity, totalPrice);
    }

    // 최근 입출고 기록 10건 + 부품 이름
    // 조회만 하므로 readOnly (변경 감지를 안 해서 조금 가볍다)
    @Transactional(readOnly = true)
    @Override
    public List<InventoryHistoryResponseDTO> getRecentHistory() {

        // 1. 최근 기록 10건 (history_id가 클수록 최근에 넣은 기록)
        List<InventoryHistoryEntity> histories =
                inventoryHistoryRepository.findTop10ByOrderByHistoryIdDesc();

        // 2. 기록에 나온 부품 번호만 모아서 이름을 "한 번에" 조회한다.
        //    기록마다 findById를 부르면 쿼리가 최대 10번 나가는데 (N+1 문제),
        //    findAllById는 WHERE model_id IN (...) 쿼리 1번으로 끝난다.
        List<Long> modelIds = histories.stream()
                .map(InventoryHistoryEntity::getModelId)
                .distinct()
                .toList();

        Map<Long, String> nameById = modelRepository.findAllById(modelIds).stream()
                .collect(Collectors.toMap(ModelEntity::getModelId, ModelEntity::getModelName));

        // 3. 기록 + 이름 -> DTO (혹시 MODEL에서 지워진 부품이면 안내 문구)
        return histories.stream()
                .map(h -> InventoryHistoryResponseDTO.of(
                        h, nameById.getOrDefault(h.getModelId(), "(삭제된 부품)")))
                .toList();
    }
}