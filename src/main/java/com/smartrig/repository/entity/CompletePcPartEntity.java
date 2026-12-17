package com.smartrig.repository.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

// 판매 PC 한 대에 들어간 부품 한 줄 (COMPLETE_PC_PART 테이블)
// 예) 5번 PC에 "외산 DDR3 4GB 1600"이 2개, 등록 당시 판매 시세 8,000원
@Getter
@Entity
@Table(name = "COMPLETE_PC_PART")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class CompletePcPartEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "pc_part_id")
    private Long pcPartId;

    @Column(name = "pc_id", nullable = false)
    private Long pcId;

    @Column(name = "model_id", nullable = false)
    private Long modelId;

    @Column(name = "quantity", nullable = false)
    private Integer quantity;

    // 등록 당시 판매 시세 (개당). 나중에 시세가 바뀌어도 이 PC를 만들 때 값이 남는다.
    // 판매 시세가 없던 부품이면 null
    @Column(name = "sell_price")
    private Integer sellPrice;

    // 이번 판매가: 이 PC를 팔 때만 이 줄을 얼마로 칠지 (수량 전체 합친 금액)
    // null이면 시세 그대로. 값이 있어도 시세 관리(MARKET_PRICE) 값은 안 바뀐다.
    // 예) 램 ×2, 시세 8,000원 -> 보통은 16,000원, 3천원 빼주면 13,000원
    @Column(name = "deal_price")
    private Integer dealPrice;

    // 기록만 하고 고치지 않는 테이블이라 upd_dt 없이 reg_dt만 둔다 (INVENTORY_HISTORY와 같은 방식)
    @Column(name = "reg_dt", nullable = false, updatable = false)
    private LocalDateTime regDt;

    public CompletePcPartEntity(Long pcId, Long modelId, Integer quantity, Integer sellPrice) {
        this.pcId = pcId;
        this.modelId = modelId;
        this.quantity = quantity;
        this.sellPrice = sellPrice;
        this.regDt = LocalDateTime.now();   // DB DEFAULT 대신 자바에서 넣는다
    }

    // 이번 판매가 바꾸기 (null을 넣으면 "시세 그대로"로 되돌림)
    // @Transactional 안에서 부르면 변경 감지로 UPDATE된다 (save() 필요 없음)
    public void changeDealPrice(Integer dealPrice) {
        this.dealPrice = dealPrice;
    }
}
