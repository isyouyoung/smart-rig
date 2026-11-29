package com.smartrig.repository;

import com.smartrig.repository.entity.MarketPriceEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface MarketPriceRepository extends JpaRepository<MarketPriceEntity, Long> {

    Optional<MarketPriceEntity> findByModelId(Long modelId);

    List<MarketPriceEntity> findByModelIdIn(Collection<Long> modelIds);
}