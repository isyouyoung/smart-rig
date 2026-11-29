package com.smartrig.repository.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "MARKET_PRICE")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class MarketPriceEntity extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "price_id")
    private Long priceId;

    @Column(name = "model_id", nullable = false, unique = true)
    private Long modelId;

    @Column(name = "price", nullable = false)
    private Integer price;

    public MarketPriceEntity(Long modelId, Integer price) {
        this.modelId = modelId;
        this.price = price;
    }

    public void changePrice(Integer price) {
        this.price = price;
    }
}