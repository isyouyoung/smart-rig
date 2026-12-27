package com.smartrig.repository;

import com.smartrig.repository.entity.StockEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface StockRepository extends JpaRepository<StockEntity, Long> {

    // 특정 model_id의 재고 엔티티 조회
    Optional<StockEntity> findByModelId(Long modelId);

    // 수량이 quantity보다 많은 재고만 (0을 넣으면 "지금 실제로 있는 재고")
    List<StockEntity> findByQuantityGreaterThan(Integer quantity);

    // 여러 부품의 재고를 한 번에 (WHERE model_id IN (...))
    List<StockEntity> findByModelIdIn(Collection<Long> modelIds);

}