package com.smartrig.controller;

import com.smartrig.dto.InventoryBulkInRequestDTO;
import com.smartrig.dto.InventoryBulkInResponseDTO;
import com.smartrig.dto.InventoryBulkOutRequestDTO;
import com.smartrig.dto.InventoryHistoryDeleteRequestDTO;
import com.smartrig.dto.InventoryInRequestDTO;
import com.smartrig.dto.InventoryInResponseDTO;
import com.smartrig.dto.InventoryOutRequestDTO;
import com.smartrig.dto.InventoryOutResponseDTO;
import com.smartrig.dto.RecentActivityResponseDTO;
import com.smartrig.dto.StockHistoryResponseDTO;
import com.smartrig.dto.StockStatusResponseDTO;
import com.smartrig.service.IInventoryService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping(value = "/inventory/v1")
public class InventoryController {

    private final IInventoryService inventoryService;

    public InventoryController(IInventoryService inventoryService) {
        this.inventoryService = inventoryService;
    }

    // POST /inventory/v1/stockIn : 부품 입고 (재고 증가 + 입고 기록 저장)
    @PostMapping("/stockIn")
    public InventoryInResponseDTO stockIn(
            @Valid @RequestBody InventoryInRequestDTO dto) {

        return inventoryService.stockIn(dto);
    }

    // POST /inventory/v1/stockOut : 부품 출고 (재고 감소 + 출고 기록 + 받은 금액 입금, 관리자만)
    @PostMapping("/stockOut")
    public InventoryOutResponseDTO stockOut(
            @Valid @RequestBody InventoryOutRequestDTO dto) {

        return inventoryService.stockOut(dto);
    }

    // POST /inventory/v1/stockOutBulk : 여러 부품 한 번에 출고 (다이소 풀세트 등, 관리자만)
    @PostMapping("/stockOutBulk")
    public List<InventoryOutResponseDTO> stockOutBulk(
            @Valid @RequestBody InventoryBulkOutRequestDTO dto) {

        return inventoryService.stockOutBulk(dto);
    }

    // POST /inventory/v1/stockInBulk : 매입 등록 (여러 부품 한 번에 입고, 관리자만)
    @PostMapping("/stockInBulk")
    public InventoryBulkInResponseDTO stockInBulk(
            @Valid @RequestBody InventoryBulkInRequestDTO dto) {

        return inventoryService.stockInBulk(dto);
    }

    // GET /inventory/v1/recent              : 최근 부품 입출고 맨 위부터 size줄 (메인 화면 대시보드)
    // GET /inventory/v1/recent?beforeId=123 : 123번 기록 아래부터 size줄 ([더보기] 누를 때만)
    @GetMapping("/recent")
    public List<RecentActivityResponseDTO> getRecentHistory(
            @RequestParam(required = false) Long beforeId,
            @RequestParam(defaultValue = "15") int size) {

        return inventoryService.getRecentHistory(beforeId, size);
    }

    // GET /inventory/v1/stocks : 지금 재고가 1개 이상 있는 부품 + 최근 입고일 (재고 관리 화면)
    @GetMapping("/stocks")
    public List<StockStatusResponseDTO> getCurrentStocks() {

        return inventoryService.getCurrentStocks();
    }

    // GET /inventory/v1/outHistory?beforeId=123&size=30 : 나간 부품 기록 (최신순, [더보기] 방식은 /recent와 같다)
    @GetMapping("/outHistory")
    public List<StockHistoryResponseDTO> getOutHistory(
            @RequestParam(required = false) Long beforeId,
            @RequestParam(defaultValue = "30") int size) {

        return inventoryService.getOutHistory(beforeId, size);
    }

    // GET /inventory/v1/modelHistory?modelId=5 : 부품 하나의 입출고 기록 전부 (최신순)
    @GetMapping("/modelHistory")
    public List<StockHistoryResponseDTO> getModelHistory(@RequestParam Long modelId) {

        return inventoryService.getModelHistory(modelId);
    }

    // POST /inventory/v1/deleteHistory : 입출고 기록 삭제 (관리자만, SecurityConfig의 anyRequest)
    // 기록만 지운다. 재고 수량은 그대로
    @PostMapping("/deleteHistory")
    public Map<String, Integer> deleteHistory(
            @Valid @RequestBody InventoryHistoryDeleteRequestDTO dto) {

        return Map.of("deleted", inventoryService.deleteHistory(dto));
    }
}
