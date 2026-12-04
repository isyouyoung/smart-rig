package com.smartrig.controller;

import com.smartrig.dto.InventoryHistoryResponseDTO;
import com.smartrig.dto.InventoryInRequestDTO;
import com.smartrig.dto.InventoryInResponseDTO;
import com.smartrig.service.IInventoryService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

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

    // GET /inventory/v1/recent : 최근 입출고 기록 10건 (메인 화면 대시보드용)
    @GetMapping("/recent")
    public List<InventoryHistoryResponseDTO> getRecentHistory() {

        return inventoryService.getRecentHistory();
    }
}