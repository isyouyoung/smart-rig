package com.smartrig.dto;

import com.smartrig.repository.entity.ModelEntity;

// 부품 이름만 담은 목록용 (가격 없음)
// generation: CPU는 "3" 같은 세대 번호 (시세 관리 화면에서 "3세대"로 표시)
// socket: 메인보드 소켓 (LGA1150 등). 시세 관리에서 보드를 세대별로 고를 때 쓴다
public record MarketModelDTO(Long modelId, String itemType, String manufacturer,
                             String series, String generation, String socket,
                             String modelName) {

    public static MarketModelDTO from(ModelEntity entity) {
        return new MarketModelDTO(entity.getModelId(), entity.getItemType(),
                entity.getManufacturer(), entity.getSeries(), entity.getGeneration(),
                entity.getSocket(), entity.getModelName());
    }
}