package com.smartrig.dto;

// 매입부품 등록 결과 요약
public record InventoryBulkInResponseDTO(
        Integer lineCount,      // 입고한 줄 수 (부품 종류 수)
        Integer totalQuantity,  // 입고한 총 개수
        Long totalPrice         // 매입가 합계 (매입가를 비운 줄은 빠짐)
) {
}
