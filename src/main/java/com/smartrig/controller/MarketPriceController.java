package com.smartrig.controller;

import com.smartrig.dto.MarketPriceResponseDTO;
import com.smartrig.dto.MarketPriceUpdateRequestDTO;
import com.smartrig.dto.MarketSellPriceRequestDTO;
import com.smartrig.dto.MarketTotalRequestDTO;
import com.smartrig.dto.MarketTotalResponseDTO;
import com.smartrig.service.IMarketPriceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import com.smartrig.dto.MarketModelDTO;

import java.util.List;

@RestController
@RequestMapping("/api/v1/market-prices")
@RequiredArgsConstructor
public class MarketPriceController {

    private final IMarketPriceService marketPriceService;

    // 저장된 시세 전체
    @GetMapping
    public List<MarketPriceResponseDTO> getPriceList() {
        return marketPriceService.getPriceList();
    }

    // 모든 부품 이름 목록 (가격 없음)
    @GetMapping("/models")
    public List<MarketModelDTO> getModelList() {
        return marketPriceService.getModelList();
    }

    // 시세 저장/수정
    @PutMapping("/{modelId}")
    public MarketPriceResponseDTO savePrice(@PathVariable Long modelId,
                                            @Valid @RequestBody MarketPriceUpdateRequestDTO dto) {
        return marketPriceService.savePrice(modelId, dto);
    }

    // 판매 시세만 저장 (PC 등록 화면에서 바로 입력)
    @PutMapping("/{modelId}/sell-price")
    public MarketPriceResponseDTO saveSellPrice(@PathVariable Long modelId,
                                                @Valid @RequestBody MarketSellPriceRequestDTO dto) {
        return marketPriceService.saveSellPrice(modelId, dto);
    }

    // 담은 부품들의 매입 시세 합계
    @PostMapping("/total")
    public MarketTotalResponseDTO calculateTotal(@Valid @RequestBody MarketTotalRequestDTO dto) {
        return marketPriceService.calculateTotal(dto);
    }
}