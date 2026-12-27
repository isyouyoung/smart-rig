package com.smartrig.dto;

import com.smartrig.repository.entity.InventoryHistoryEntity;
import com.smartrig.repository.entity.ModelEntity;

import java.time.LocalDate;

// 재고 관리 화면의 입출고 기록 한 줄 ([나간 부품] 탭, 부품을 눌렀을 때 펼쳐지는 기록)
public record StockHistoryResponseDTO(

        Long historyId,
        Long modelId,
        String itemType,
        String modelName,
        String changeType,      // IN(입고) / OUT(출고)
        Integer quantity,
        LocalDate date,         // 들어온 날 / 나간 날
        String memo,            // 예: "판매 PC #5 조립"
        Integer currentStock,   // 지금 재고 (0이면 품절)
        boolean restored        // 나갔다가 판매 PC 삭제로 재고가 돌아온 기록이면 true
) {

    public static StockHistoryResponseDTO of(InventoryHistoryEntity h, ModelEntity model,
                                             Integer currentStock, boolean restored) {
        return new StockHistoryResponseDTO(
                h.getHistoryId(),
                h.getModelId(),
                model == null ? null : model.getItemType(),
                model == null ? "(삭제된 부품)" : model.getModelName(),
                h.getChangeType().name(),
                h.getQuantity(),
                dateOf(h),
                h.getMemo(),
                currentStock,
                restored
        );
    }

    // 구매일을 적었으면 구매일, 안 적었으면 기록한 날
    public static LocalDate dateOf(InventoryHistoryEntity h) {
        return h.getPurchaseDate() != null ? h.getPurchaseDate() : h.getRegDt().toLocalDate();
    }
}
