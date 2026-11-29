package com.smartrig.dto;

import com.smartrig.repository.entity.ModelEntity;

// 부품 이름만 담은 목록용 (가격 없음)
public record MarketModelDTO(Long modelId, String itemType, String manufacturer,
                             String series, String modelName) {

    public static MarketModelDTO from(ModelEntity entity) {
        return new MarketModelDTO(entity.getModelId(), entity.getItemType(),
                entity.getManufacturer(), entity.getSeries(), entity.getModelName());
    }
}