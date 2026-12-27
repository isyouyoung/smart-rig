package com.smartrig.dto;

// 부품 출고 결과
public record InventoryOutResponseDTO(

        Long historyId,         // 저장된 출고 기록 번호
        Long modelId,
        Integer quantity,       // 이번에 나간 수량
        Integer currentStock    // 출고 후 남은 재고
) {
}
