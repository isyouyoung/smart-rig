package com.smartrig.controller;

import com.smartrig.dto.InventoryBulkInRequestDTO;
import com.smartrig.dto.InventoryBulkInResponseDTO;
import com.smartrig.dto.InventoryHistoryDeleteRequestDTO;
import com.smartrig.dto.InventoryInRequestDTO;
import com.smartrig.dto.InventoryInResponseDTO;
import com.smartrig.dto.RecentActivityResponseDTO;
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

    // POST /inventory/v1/stockInBulk : 매입부품 등록 (여러 부품 한 번에 입고, 관리자만)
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

    // POST /inventory/v1/deleteHistory : 입출고 기록 삭제 (관리자만, SecurityConfig의 anyRequest)
    // 기록만 지운다. 재고 수량은 그대로
    @PostMapping("/deleteHistory")
    public Map<String, Integer> deleteHistory(
            @Valid @RequestBody InventoryHistoryDeleteRequestDTO dto) {

        return Map.of("deleted", inventoryService.deleteHistory(dto));
    }
}
