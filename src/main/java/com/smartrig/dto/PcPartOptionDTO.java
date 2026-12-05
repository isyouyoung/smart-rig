package com.smartrig.dto;

// PC 등록 화면에서 고를 수 있는 부품 한 개 (관리자 전용)
// 매입가는 일부러 넣지 않았다. PC 등록 화면에는 판매 시세만 보여준다.
public record PcPartOptionDTO(
        Long modelId,
        String itemType,
        String manufacturer,
        String series,
        String generation,
        String modelName,
        Integer sellPrice,   // 판매 시세 (없으면 null)
        Integer stock        // 현재 재고 (재고 행이 없으면 0)
) {
}
