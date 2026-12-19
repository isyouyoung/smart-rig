package com.smartrig.repository;

import com.smartrig.repository.entity.CompletePcEntity;
import com.smartrig.repository.entity.PcStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface CompletePcRepository extends JpaRepository<CompletePcEntity, Long> {

    // 상태로 골라 오기 (자산 관리: 판매중 + 예약중 PC의 판매가 합계)
    List<CompletePcEntity> findByStatusIn(Collection<PcStatus> statuses);
}
