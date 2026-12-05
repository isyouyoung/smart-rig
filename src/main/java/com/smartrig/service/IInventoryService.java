package com.smartrig.service;

import com.smartrig.dto.InventoryInRequestDTO;
import com.smartrig.dto.InventoryBulkInRequestDTO;
import com.smartrig.dto.InventoryBulkInResponseDTO;
import com.smartrig.dto.InventoryHistoryDeleteRequestDTO;
import com.smartrig.dto.InventoryInResponseDTO;
import com.smartrig.dto.RecentActivityResponseDTO;

import java.util.List;

public interface IInventoryService {

    // 부품 입고: 재고를 늘리고 입고 기록을 남긴다.
    InventoryInResponseDTO stockIn(InventoryInRequestDTO dto);

    // 여러 부품 한 번에 입고 (매입부품 등록). 하나라도 실패하면 전부 취소
    InventoryBulkInResponseDTO stockInBulk(InventoryBulkInRequestDTO dto);

    // 최근 입출고 (대시보드용, 최신순 10줄. PC 조립 기록은 PC 1대 = 1줄로 묶음)
    List<RecentActivityResponseDTO> getRecentHistory();

    // 입출고 기록 삭제 (관리자만). 기록만 지우고 재고 수량은 바꾸지 않는다. 지운 건수 반환
    int deleteHistory(InventoryHistoryDeleteRequestDTO dto);
}