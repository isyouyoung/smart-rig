package com.smartrig.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

public record MarketPriceUpdateRequestDTO(
        @NotNull @PositiveOrZero Integer price
) {
}