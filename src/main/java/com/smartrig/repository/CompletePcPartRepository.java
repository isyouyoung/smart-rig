package com.smartrig.repository;

import com.smartrig.repository.entity.CompletePcPartEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CompletePcPartRepository extends JpaRepository<CompletePcPartEntity, Long> {

    // 특정 PC에 들어간 부품 목록
    List<CompletePcPartEntity> findByPcId(Long pcId);
}
