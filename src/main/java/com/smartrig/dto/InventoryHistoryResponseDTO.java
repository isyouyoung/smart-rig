package com.smartrig.dto;

import com.smartrig.repository.entity.InventoryHistoryEntity;

import java.time.LocalDateTime;

// 대시보드 "최근 입출고"에 보여줄 기록 1건
// 단가(unitPrice)와 메모는 대시보드에 필요 없어서 뺐다 (원칙 2: 지금 필요한 것만)
public record InventoryHistoryResponseDTO(

        Long historyId,         // 기록 번호
        Long modelId,           // 부품 번호
        String modelName,       // 부품 이름 (MODEL 테이블에서 찾아서 붙임)
        String changeType,      // IN(입고) / OUT(출고)
        Integer quantity,       // 수량
        LocalDateTime regDt     // 기록한 시각
) {

    // 기록 Entity + 부품 이름 -> DTO
    // 기록 테이블엔 이름이 없으니까 Service에서 찾은 이름을 같이 넘겨받는다
    public static InventoryHistoryResponseDTO of(InventoryHistoryEntity entity, String modelName) {
        return new InventoryHistoryResponseDTO(
                entity.getHistoryId(),
                entity.getModelId(),
                modelName,
                entity.getChangeType().name(),
                entity.getQuantity(),
                entity.getRegDt()
        );
    }
}
