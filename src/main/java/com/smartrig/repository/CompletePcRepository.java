package com.smartrig.repository;

import com.smartrig.repository.entity.CompletePcEntity;
import com.smartrig.repository.entity.PcStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface CompletePcRepository extends JpaRepository<CompletePcEntity, Long> {

    // 상태로 골라 오기 (자산 관리: 판매중 + 예약중 PC의 판매가 합계)
    List<CompletePcEntity> findByStatusIn(Collection<PcStatus> statuses);

    // 메모만 저장 (수정일 upd_dt는 그대로 둔다)
    //
    // 다른 수정처럼 변경 감지(Dirty Checking)로 하면 @LastModifiedDate가 수정일을 지금 시각으로 바꾼다.
    // 그런데 대시보드 [판매완료] 탭은 수정일을 "판매 날짜"로 보여주고 있어서,
    // 팔고 나서 A/S 메모를 적으면 판매 날짜가 바뀌어 버린다.
    // 그래서 메모만 UPDATE 쿼리로 직접 바꾼다. (직접 쿼리는 @LastModifiedDate가 동작하지 않는다)
    // updDt = updDt : DB 컬럼에 ON UPDATE CURRENT_TIMESTAMP가 걸려 있어도 안 바뀌게 지금 값을 그대로 넣는다
    //
    // 돌려주는 값 = 바뀐 줄 수
    @Modifying
    @Query("update CompletePcEntity p set p.memo = :memo, p.updDt = p.updDt where p.pcId = :pcId")
    int updateMemo(@Param("pcId") Long pcId, @Param("memo") String memo);
}
