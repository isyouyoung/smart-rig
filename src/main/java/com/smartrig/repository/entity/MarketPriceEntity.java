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

    // 매입 시세: 손님한테 살 때 기준 (매입 화면 합계에 쓰임)
    // 판매가만 먼저 적는 경우도 있어서 비워둘 수 있다
    @Column(name = "price")
    private Integer price;

    // 판매 시세: PC 팔 때 기준 (판매 PC 등록 화면에서 쓸 예정)
    @Column(name = "sell_price")
    private Integer sellPrice;

    // 처음 만들 땐 부품 번호만 정하고, 가격은 changePrices로 넣는다
    public MarketPriceEntity(Long modelId) {
        this.modelId = modelId;
    }

    // 판매 시세만 바꾼다 (PC 등록 화면에서 바로 입력할 때. 매입 시세는 그대로)
    public void changeSellPrice(Integer sellPrice) {
        this.sellPrice = sellPrice;
    }

    // 매입/판매 시세를 한 번에 바꾼다 (null이면 "미입력"으로 비움)
    public void changePrices(Integer price, Integer sellPrice) {
        this.price = price;
        this.sellPrice = sellPrice;
    }
}