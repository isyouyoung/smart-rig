package com.smartrig.repository;

import com.smartrig.repository.entity.InventoryHistoryEntity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface InventoryHistoryRepository extends JpaRepository<InventoryHistoryEntity, Long> {

    // 최근 입출고 10건
    List<InventoryHistoryEntity> findTop10ByOrderByHistoryIdDesc();

    // 최근 입출고 60건 (대시보드용)
    // PC 1대 조립 기록은 부품 수만큼 여러 건이라, 넉넉히 가져와서 PC별로 묶은 뒤 10줄만 보여준다
    List<InventoryHistoryEntity> findTop60ByOrderByHistoryIdDesc();

    // 최근 "부품" 입출고 (대시보드용, [더보기]로 이어서 가져온다)
    // 판매 PC 조립/삭제로 생긴 기록(메모가 "판매 PC #"로 시작)은 뺀다
    //
    //   WHERE (memo IS NULL OR memo NOT LIKE '판매 PC #%')
    //     AND history_id < :beforeId        <- 화면에 마지막으로 보인 기록 번호보다 작은 것만 (= 그 아래 기록)
    //   ORDER BY history_id DESC
    //   LIMIT (pageable 크기)
    //
    // 메서드 이름으로 만들면 OR와 AND가 섞일 때 괄호를 못 쳐서 (memo IS NULL) OR (... AND id < x)로
    // 잘못 묶이기 때문에 JPQL로 직접 쓴다.
    // "몇 번째 페이지"가 아니라 "이 번호 다음부터"로 가져와서, 그 사이에 새 기록이 생겨도 겹치거나 빠지지 않는다.
    @Query("SELECT h FROM InventoryHistoryEntity h "
            + "WHERE (h.memo IS NULL OR h.memo NOT LIKE :memoPattern) "
            + "AND h.historyId < :beforeId "
            + "ORDER BY h.historyId DESC")
    List<InventoryHistoryEntity> findPartHistoryBefore(@Param("memoPattern") String memoPattern,
                                                       @Param("beforeId") Long beforeId,
                                                       Pageable pageable);
}