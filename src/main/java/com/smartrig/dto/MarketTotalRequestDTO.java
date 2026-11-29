package com.smartrig.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record MarketTotalRequestDTO(
        @NotEmpty @Valid List<Item> items
) {
    public record Item(
            @NotNull Long modelId,
            @NotNull @Min(1) Integer quantity
    ) {
    }
}