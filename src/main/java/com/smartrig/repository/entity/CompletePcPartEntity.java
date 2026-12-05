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
}
