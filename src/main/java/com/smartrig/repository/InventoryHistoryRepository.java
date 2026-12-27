package com.smartrig.repository;

import com.smartrig.repository.entity.InventoryChangeType;
import com.smartrig.repository.entity.InventoryHistoryEntity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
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

    // 부품마다 "가장 최근 입고 기록" 1건씩 (재고 관리 화면의 최근 입고일)
    //   안쪽 쿼리: 부품별로 제일 큰 기록 번호를 구한다 (GROUP BY model_id)
    //   바깥 쿼리: 그 번호의 기록을 가져온다
    // 판매 PC를 지워서 재고가 돌아온 기록은 새로 매입한 게 아니라서 뺀다 (:memoPattern)
    @Query("SELECT h FROM InventoryHistoryEntity h WHERE h.historyId IN ("
            + "SELECT MAX(x.historyId) FROM InventoryHistoryEntity x "
            + "WHERE x.changeType = :type "
            + "AND (x.memo IS NULL OR x.memo NOT LIKE :memoPattern) "
            + "GROUP BY x.modelId)")
    List<InventoryHistoryEntity> findLatestPerModel(@Param("type") InventoryChangeType type,
                                                    @Param("memoPattern") String memoPattern);

    // 입고 또는 출고 기록만 최신순 (beforeId보다 번호가 작은 것부터)
    List<InventoryHistoryEntity> findByChangeTypeAndHistoryIdLessThanOrderByHistoryIdDesc(
            InventoryChangeType changeType, Long beforeId, Pageable pageable);

    // 부품 하나의 기록 전부 최신순
    List<InventoryHistoryEntity> findByModelIdOrderByHistoryIdDesc(Long modelId);

    // 메모가 정확히 일치하는 기록들 (판매 PC 삭제로 재고가 돌아왔는지 확인용)
    List<InventoryHistoryEntity> findByMemoIn(Collection<String> memos);
}