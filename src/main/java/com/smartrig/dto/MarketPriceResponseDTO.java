package com.smartrig.dto;

import com.smartrig.repository.entity.MarketPriceEntity;

public record MarketPriceResponseDTO(Long modelId, Integer price) {

    public static MarketPriceResponseDTO from(MarketPriceEntity entity) {
        return new MarketPriceResponseDTO(entity.getModelId(), entity.getPrice());
    }
}