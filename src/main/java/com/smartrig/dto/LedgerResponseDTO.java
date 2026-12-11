package com.smartrig.dto;

import com.smartrig.repository.entity.AccountLedgerEntity;

import java.time.LocalDateTime;
import java.util.List;

// 자산 관리 화면: 현재 잔액 + 기록 목록 (최신순)
public record LedgerResponseDTO(
        long balance,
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
