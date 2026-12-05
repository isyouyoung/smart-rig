package com.smartrig.dto;

import jakarta.validation.constraints.PositiveOrZero;

// 시세 저장 요청: 둘 다 비워도 되지만(미입력), 적으면 0원 이상이어야 한다
public record MarketPriceUpdateRequestDTO(
        @PositiveOrZero Integer price,       // 매입 시세
        @PositiveOrZero Integer sellPrice    // 판매 시세
) {
}