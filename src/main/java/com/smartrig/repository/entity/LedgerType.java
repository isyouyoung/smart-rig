package com.smartrig.repository.entity;

// 장부 기록 종류 (PART_ACCOUNT_LEDGER.type)
// 금액(amount)은 항상 양수로 저장하고, 들어온 돈인지 나간 돈인지는 이 값으로 구분한다.
public enum LedgerType {
    IN,    // 입금 (판매완료, 부품 단품 판매, 직접 입금)
    OUT    // 출금 (매입 등록, 직접 출금, 환불·가격 정정)
}
