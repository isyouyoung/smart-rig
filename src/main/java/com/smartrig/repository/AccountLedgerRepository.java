package com.smartrig.repository;

import com.smartrig.repository.entity.AccountLedgerEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AccountLedgerRepository extends JpaRepository<AccountLedgerEntity, Long> {

    // 전체 기록, 최신순 (자산 관리 화면)
    List<AccountLedgerEntity> findAllByOrderByLedgerIdDesc();

    // 판매 PC 한 대로 생긴 기록 (그 PC로 지금까지 받은 돈 계산용)
    List<AccountLedgerEntity> findByPcId(Long pcId);
}
