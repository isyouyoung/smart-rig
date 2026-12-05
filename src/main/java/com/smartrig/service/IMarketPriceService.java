package com.smartrig.service;

import com.smartrig.dto.MarketPriceResponseDTO;
import com.smartrig.dto.MarketPriceUpdateRequestDTO;
import com.smartrig.dto.MarketSellPriceRequestDTO;
import com.smartrig.dto.MarketTotalRequestDTO;
import com.smartrig.dto.MarketTotalResponseDTO;
import com.smartrig.dto.MarketModelDTO;

import java.util.List;

public interface IMarketPriceService {

    // 저장된 시세 전체 (사장님 전용)
    List<MarketPriceResponseDTO> getPriceList();

    // 시세 저장 또는 수정 (없으면 새로 만들고, 있으면 고침)
    MarketPriceResponseDTO savePrice(Long modelId, MarketPriceUpdateRequestDTO dto);

    // 판매 시세만 저장 (없으면 새로 만들고, 매입 시세는 건드리지 않음)
    MarketPriceResponseDTO saveSellPrice(Long modelId, MarketSellPriceRequestDTO dto);

    // 담은 부품들의 매입 시세 합계 (개별 가격은 내려주지 않음)
    MarketTotalResponseDTO calculateTotal(MarketTotalRequestDTO dto);

    // 모든 부품 이름 목록 (가격 없음)
    List<MarketModelDTO> getModelList();

}