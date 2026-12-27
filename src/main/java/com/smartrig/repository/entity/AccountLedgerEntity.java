package com.smartrig.repository.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

// 매매용 계좌 장부 (PART_ACCOUNT_LEDGER)
//
// 잔액 칸은 따로 없다. 잔액 = 입금 합계 - 출금 합계 (그때그때 계산)
// -> 잔액을 저장해 두면 기록이랑 어긋날 수 있어서, 기록만 쌓고 합산한다.
// 잘못 넣은 기록은 수정·삭제하지 않고 반대 기록으로 정정한다. (INVENTORY_HISTORY와 같은 방식)
@Getter
@Entity
@Table(name = "PART_ACCOUNT_LEDGER")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AccountLedgerEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ledger_id")
    private Long ledgerId;

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 10)
    private LedgerType type;

    // 항상 양수. 들어온 돈/나간 돈은 type으로 구분
    @Column(name = "amount", nullable = false)
    private Integer amount;

    @Column(name = "description", nullable = false, length = 255)
    private String description;

    // 판매 PC 때문에 생긴 기록이면 그 PC 번호 (직접 입력·매입 등록·부품 출고는 null)
    // 이 PC 번호로 모은 금액 합계 = 그 PC로 지금까지 받은 돈 -> 환불/가격 수정 때 차액 계산에 쓴다
    @Column(name = "pc_id")
    private Long pcId;

    @Column(name = "reg_dt", nullable = false, updatable = false)
    private LocalDateTime regDt;

    public static AccountLedgerEntity of(LedgerType type, int amount, String description, Long pcId) {
        AccountLedgerEntity e = new AccountLedgerEntity();
        e.type = type;
        e.amount = amount;
        e.description = description;
        e.pcId = pcId;
        e.regDt = LocalDateTime.now();
        return e;
    }

    // 잔액 계산용: 입금이면 +, 출금이면 -
    public long signedAmount() {
        return (type == LedgerType.IN) ? amount : -amount;
    }
}
