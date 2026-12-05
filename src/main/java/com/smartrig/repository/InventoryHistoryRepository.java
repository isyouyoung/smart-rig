package com.smartrig.repository;

import com.smartrig.repository.entity.InventoryHistoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InventoryHistoryRepository extends JpaRepository<InventoryHistoryEntity, Long> {

    // 최근 입출고 10건
    List<InventoryHistoryEntity> findTop10ByOrderByHistoryIdDesc();

    // 최근 입출고 60건 (대시보드용)
    // PC 1대 조립 기록은 부품 수만큼 여러 건이라, 넉넉히 가져와서 PC별로 묶은 뒤 10줄만 보여준다
    List<InventoryHistoryEntity> findTop60ByOrderByHistoryIdDesc();
}