package com.smartrig.repository.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

// 부품 재고 평가액 (STOCK_VALUATION) - 자산 관리 화면에서 본인이 직접 입력하는 값
//
// 줄은 딱 하나(valuation_id = 1)만 쓴다. 테이블을 만들 때 SQL로 미리 넣어 둔다.
// 장부처럼 기록을 쌓지 않고 값을 덮어쓴다. (실제 돈이 움직이는 게 아니라 "지금 이 정도 가치"라는 평가라서)
// 마지막으로 고친 날은 BaseEntity의 upd_dt로 화면에 보여준다.
@Getter
@Entity
@Table(name = "STOCK_VALUATION")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class StockValuationEntity extends BaseEntity {

    // 하나뿐인 줄의 번호 (항상 1). 자동 증가 아님
    public static final long ONLY_ID = 1L;

    @Id
    @Column(name = "valuation_id")
    private Long valuationId;

    @Column(name = "amount", nullable = false)
    private Integer amount;

    // 더티 체킹용: findById -> update() -> 트랜잭션 끝나면 UPDATE (save 호출 없음)
    public void update(int amount) {
        this.amount = amount;
    }
}
