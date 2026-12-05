package com.smartrig.dto;

import com.smartrig.repository.entity.MarketPriceEntity;

// 시세 관리 화면용 (사장님 전용): 매입가, 판매가 둘 다 내려준다
// 매입 화면에는 이 DTO를 절대 쓰지 않는다 (합계만 MarketTotalResponseDTO로)
public record MarketPriceResponseDTO(Long modelId, Integer price, Integer sellPrice) {

    public static MarketPriceResponseDTO from(MarketPriceEntity entity) {
        return new MarketPriceResponseDTO(entity.getModelId(), entity.getPrice(), entity.getSellPrice());
    }
}