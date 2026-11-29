package com.smartrig.service.impl;

import com.smartrig.dto.MarketPriceResponseDTO;
import com.smartrig.dto.MarketPriceUpdateRequestDTO;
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

        MarketPriceEntity entity = marketPriceRepository.findByModelId(modelId)
                .orElseGet(() -> marketPriceRepository.save(new MarketPriceEntity(modelId, dto.price())));

        entity.changePrice(dto.price());
        return MarketPriceResponseDTO.from(entity);
    }

    @Override
    public MarketTotalResponseDTO calculateTotal(MarketTotalRequestDTO dto) {
        // 같은 부품이 여러 줄이면 수량을 합친다
        Map<Long, Integer> quantityByModel = new HashMap<>();
        for (MarketTotalRequestDTO.Item item : dto.items()) {
            quantityByModel.merge(item.modelId(), item.quantity(), Integer::sum);
        }

        Map<Long, Integer> priceByModel = marketPriceRepository
                .findByModelIdIn(quantityByModel.keySet()).stream()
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