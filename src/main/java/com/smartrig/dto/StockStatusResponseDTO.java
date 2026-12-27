package com.smartrig.dto;

import com.smartrig.repository.entity.InventoryHistoryEntity;
import com.smartrig.repository.entity.ModelEntity;
import com.smartrig.repository.entity.StockEntity;

import java.time.LocalDate;

// 재고 관리 화면 [현재 재고] 한 줄
public record StockStatusResponseDTO(

        Long modelId,
        String itemType,        // CPU, BOARD, RAM ...
        String modelName,
        Integer quantity,       // 지금 재고 수량
        LocalDate lastInDate    // 최근 입고일 (입고 기록이 없으면 null)
) {

    // model, lastIn은 없을 수도 있다 (지워진 부품 / 입고 기록 없이 수량만 넣은 부품)
    public static StockStatusResponseDTO of(StockEntity stock, ModelEntity model,
                                            InventoryHistoryEntity lastIn) {
        return new StockStatusResponseDTO(
                stock.getModelId(),
                model == null ? null : model.getItemType(),
                model == null ? "(삭제된 부품)" : model.getModelName(),
                stock.getQuantity(),
                lastIn == null ? null : StockHistoryResponseDTO.dateOf(lastIn)
        );
    }
}
