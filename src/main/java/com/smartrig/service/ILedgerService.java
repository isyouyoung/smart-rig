package com.smartrig.service;

import com.smartrig.dto.LedgerEntryRequestDTO;
import com.smartrig.dto.LedgerResponseDTO;
import com.smartrig.dto.StockValueRequestDTO;
import com.smartrig.repository.entity.CompletePcEntity;

public interface ILedgerService {

    // 비밀번호 확인 후 잔액 + 기록 목록
    LedgerResponseDTO getLedger(String userId, String password);

    // 비밀번호 확인 후 직접 입금/출금
    LedgerResponseDTO addEntry(String userId, LedgerEntryRequestDTO dto);

    // 비밀번호 확인 후 부품 재고 평가액 직접 입력 (덮어쓰기)
    LedgerResponseDTO updateStockValue(String userId, StockValueRequestDTO dto);

    // 판매 PC 상태/가격이 바뀐 뒤 호출: 그 PC로 받은 돈을 "판매완료면 판매가, 아니면 0"에 맞춘다
    void syncPcSale(CompletePcEntity pc);

    // 매입 등록: 확인창에서 정한 금액만큼 출금 (0이면 기록 안 함)
    void recordPurchase(long amount, int lineCount, String memo);

    // 부품 단품 판매(출고): 받은 금액만큼 입금 (0이면 기록 안 함)
    void recordPartSale(long amount, String partName, int quantity, String reason);
}
