package com.smartrig.service;

import com.smartrig.dto.InventoryInRequestDTO;
import com.smartrig.dto.InventoryBulkInRequestDTO;
import com.smartrig.dto.InventoryBulkInResponseDTO;
import com.smartrig.dto.InventoryHistoryResponseDTO;
import com.smartrig.dto.InventoryInResponseDTO;

import java.util.List;

public interface IInventoryService {

    // 부품 입고: 재고를 늘리고 입고 기록을 남긴다.
    InventoryInResponseDTO stockIn(InventoryInRequestDTO dto);

    // 여러 부품 한 번에 입고 (매입부품 등록). 하나라도 실패하면 전부 취소
    InventoryBulkInResponseDTO stockInBulk(InventoryBulkInRequestDTO dto);

    // 최근 입출고 기록 (대시보드용, 최신순 10건)
    List<InventoryHistoryResponseDTO> getRecentHistory();
}