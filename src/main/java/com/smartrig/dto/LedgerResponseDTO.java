package com.smartrig.dto;

import com.smartrig.repository.entity.AccountLedgerEntity;

import java.time.LocalDateTime;
import java.util.List;

// 자산 관리 화면: 현재 잔액 + 재고 자산 + 기록 목록 (최신순)
//
// 총 자산 = balance + stockValue + salePcValue (화면에서 더한다)
public record LedgerResponseDTO(
        long balance,               // 계좌 잔액 = 지금 바로 매입에 쓸 수 있는 돈
        long stockValue,            // 부품 재고 = 본인이 직접 입력한 평가액 (총 자산에 들어가는 값)
        LocalDateTime stockValueUpdDt, // 부품 재고를 마지막으로 고친 때
        long expectedStockValue,    // 참고용: Σ 매입 시세 × 수량
        int noPriceStockCount,      // 참고용 계산에서 매입 시세가 없어 빠진 부품 종류 수
        long salePcValue,           // 판매중 + 예약중 PC 판매가 합계
        int salePcCount,            // 판매중 + 예약중 PC 대수
        List<Row> rows
) {

    public record Row(
            Long ledgerId,
            String type,          // IN(입금) / OUT(출금)
            Integer amount,       // 항상 양수
            String description,
            Long pcId,
            LocalDateTime regDt
    ) {
        public static Row from(AccountLedgerEntity e) {
            return new Row(e.getLedgerId(), e.getType().name(), e.getAmount(),
                    e.getDescription(), e.getPcId(), e.getRegDt());
        }
    }
}
