package com.smartrig.service.impl;

import com.smartrig.dto.MarketPriceResponseDTO;
import com.smartrig.dto.MarketPriceUpdateRequestDTO;
import com.smartrig.dto.MarketSellPriceRequestDTO;
import com.smartrig.dto.MarketTotalRequestDTO;
import com.smartrig.dto.MarketTotalResponseDTO;
import com.smartrig.repository.MarketPriceRepository;
import com.smartrig.repository.ModelRepository;
import com.smartrig.repository.entity.MarketPriceEntity;
import com.smartrig.service.IMarketPriceService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.smartrig.dto.MarketModelDTO;
import java.util.Comparator;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MarketPriceService implements IMarketPriceService {

    private final MarketPriceRepository marketPriceRepository;
    private final ModelRepository modelRepository;

    @Override
    public List<MarketPriceResponseDTO> getPriceList() {
        return marketPriceRepository.findAll().stream()
                .map(MarketPriceResponseDTO::from)
                .toList();
    }

    @Override
    public List<MarketModelDTO> getModelList() {
        return modelRepository.findAll().stream()
                .map(MarketModelDTO::from)
                .sorted(Comparator.comparing(MarketModelDTO::itemType)
                        .thenComparing(MarketModelDTO::modelName))
                .toList();
    }

    @Transactional
    @Override
    public MarketPriceResponseDTO savePrice(Long modelId, MarketPriceUpdateRequestDTO dto) {
        if (!modelRepository.existsById(modelId)) {
            throw new NoSuchElementException("존재하지 않는 부품입니다. ID: " + modelId);
        }

        // 있으면 꺼내고, 없으면 새로 만들어 저장 (가격은 아래에서 넣음 -> 변경 감지로 반영)
        MarketPriceEntity entity = marketPriceRepository.findByModelId(modelId)
                .orElseGet(() -> marketPriceRepository.save(new MarketPriceEntity(modelId)));

        entity.changePrices(dto.price(), dto.sellPrice());
        return MarketPriceResponseDTO.from(entity);
    }

    @Transactional
    @Override
    public MarketPriceResponseDTO saveSellPrice(Long modelId, MarketSellPriceRequestDTO dto) {
        if (!modelRepository.existsById(modelId)) {
            throw new NoSuchElementException("존재하지 않는 부품입니다. ID: " + modelId);
        }

        MarketPriceEntity entity = marketPriceRepository.findByModelId(modelId)
                .orElseGet(() -> marketPriceRepository.save(new MarketPriceEntity(modelId)));

        // 판매 시세만 바꾼다. 매입 시세(price)는 그대로 남는다.
        entity.changeSellPrice(dto.sellPrice());
        return MarketPriceResponseDTO.from(entity);
    }

    @Override
    public MarketTotalResponseDTO calculateTotal(MarketTotalRequestDTO dto) {
        // 같은 부품이 여러 줄이면 수량을 합친다
        Map<Long, Integer> quantityByModel = new HashMap<>();
        for (MarketTotalRequestDTO.Item item : dto.items()) {
            quantityByModel.merge(item.modelId(), item.quantity(), Integer::sum);
        }

        // 매입 시세만 쓴다 (판매 시세는 여기서 절대 안 씀)
        // toMap은 값이 null이면 에러가 나므로, 매입가가 비어 있는 줄은 빼고 만든다
        // -> 빠진 부품은 아래에서 "시세 없음(unpriced)"으로 센다
        Map<Long, Integer> priceByModel = marketPriceRepository
                .findByModelIdIn(quantityByModel.keySet()).stream()
                .filter(p -> p.getPrice() != null)
                .collect(Collectors.toMap(MarketPriceEntity::getModelId, MarketPriceEntity::getPrice));

        long total = 0;
        int unpriced = 0;
        for (Map.Entry<Long, Integer> entry : quantityByModel.entrySet()) {
            Integer price = priceByModel.get(entry.getKey());
            if (price == null) {
                unpriced++;
            } else {
                total += (long) price * entry.getValue();
            }
        }

        return new MarketTotalResponseDTO(total, unpriced);
    }
}