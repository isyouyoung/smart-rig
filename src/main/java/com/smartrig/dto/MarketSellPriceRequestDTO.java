package com.smartrig.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

// 판매 시세만 저장하는 요청 (PC 등록 화면에서 바로 입력할 때)
// 매입 시세는 건드리지 않는다.
public record MarketSellPriceRequestDTO(
        @NotNull(message = "판매 시세를 입력해 주세요.")
        @PositiveOrZero(message = "판매 시세는 0원 이상이어야 합니다.")
        Integer sellPrice
) {
}
