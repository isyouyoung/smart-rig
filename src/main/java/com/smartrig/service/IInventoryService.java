package com.smartrig.service;

import com.smartrig.dto.InventoryInRequestDTO;
import com.smartrig.dto.InventoryHistoryResponseDTO;
import com.smartrig.dto.InventoryInResponseDTO;

import java.util.List;

public interface IInventoryService {

    // 부품 입고: 재고를 늘리고 입고 기록을 남긴다.
    InventoryInResponseDTO stockIn(InventoryInRequestDTO dto);

    // 최근 입출고 기록 (대시보드용, 최신순 10건)
    List<InventoryHistoryResponseDTO> getRecentHistory();
}