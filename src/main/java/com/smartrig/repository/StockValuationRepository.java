package com.smartrig.repository;

import com.smartrig.repository.entity.StockValuationEntity;
import org.springframework.data.jpa.repository.JpaRepository;

// 부품 재고 평가액 (줄 하나: StockValuationEntity.ONLY_ID)
public interface StockValuationRepository extends JpaRepository<StockValuationEntity, Long> {
}
