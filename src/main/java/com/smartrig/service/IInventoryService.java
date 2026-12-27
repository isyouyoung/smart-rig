package com.smartrig.service;

import com.smartrig.dto.InventoryInRequestDTO;
import com.smartrig.dto.InventoryBulkInRequestDTO;
import com.smartrig.dto.InventoryBulkInResponseDTO;
import com.smartrig.dto.InventoryBulkOutRequestDTO;
import com.smartrig.dto.InventoryHistoryDeleteRequestDTO;
import com.smartrig.dto.InventoryInResponseDTO;
import com.smartrig.dto.InventoryOutRequestDTO;
import com.smartrig.dto.InventoryOutResponseDTO;
import com.smartrig.dto.RecentActivityResponseDTO;
import com.smartrig.dto.StockHistoryResponseDTO;
import com.smartrig.dto.StockStatusResponseDTO;

import java.util.List;

public interface IInventoryService {

    // 부품 입고: 재고를 늘리고 입고 기록을 남긴다.
    InventoryInResponseDTO stockIn(InventoryInRequestDTO dto);

    // 부품 출고: 재고를 줄이고 출고 기록(사유)을 남긴다. 받은 금액이 있으면 계좌에 입금
    InventoryOutResponseDTO stockOut(InventoryOutRequestDTO dto);

    // 여러 부품 한 번에 출고 (다이소 풀세트 등). 하나라도 재고가 모자라면 전부 취소
    List<InventoryOutResponseDTO> stockOutBulk(InventoryBulkOutRequestDTO dto);

    // 여러 부품 한 번에 입고 (매입 등록). 하나라도 실패하면 전부 취소
    InventoryBulkInResponseDTO stockInBulk(InventoryBulkInRequestDTO dto);

    // 최근 부품 입출고 (대시보드용, 최신순)
    // beforeId가 없으면 맨 위부터, 있으면 그 기록 번호 아래부터 size줄 ([더보기])
    List<RecentActivityResponseDTO> getRecentHistory(Long beforeId, int size);

    // 지금 재고가 1개 이상 있는 부품 + 최근 입고일 (재고 관리 화면)
    List<StockStatusResponseDTO> getCurrentStocks();

    // 나간 부품 기록 (최신순). beforeId가 있으면 그 기록 번호 아래부터 size줄
    List<StockHistoryResponseDTO> getOutHistory(Long beforeId, int size);

    // 부품 하나의 입출고 기록 전부 (최신순)
    List<StockHistoryResponseDTO> getModelHistory(Long modelId);

    // 입출고 기록 삭제 (관리자만). 기록만 지우고 재고 수량은 바꾸지 않는다. 지운 건수 반환
    int deleteHistory(InventoryHistoryDeleteRequestDTO dto);
}