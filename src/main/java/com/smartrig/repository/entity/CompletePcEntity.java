package com.smartrig.repository.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Getter
@Entity
@Table(name = "COMPLETE_PC")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class CompletePcEntity extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "pc_id")
    private Long pcId;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "specs", nullable = false, columnDefinition = "TEXT")
    private String specs;

    @Column(name = "price", nullable = false)
    private Integer price;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private PcStatus status;

    // 관리자만 보는 메모 (거래 약속, A/S 약속 등). 없으면 null
    @Column(name = "memo", length = 500)
    private String memo;

    // 판매완료로 바꾼 시각. 아직 안 팔렸으면 null
    // (수정일 upd_dt는 이름·가격·메모만 고쳐도 바뀌어서 판매일로 쓸 수 없다)
    @Column(name = "sold_dt")
    private LocalDateTime soldDt;

    public CompletePcEntity(String name, String specs, Integer price) {
        this.name = name;
        this.specs = specs;
        this.price = price;
        this.status = PcStatus.SALE;
    }

    public void update(String name, String specs, Integer price) {
        this.name = name;
        this.specs = specs;
        this.price = price;
    }

    // 상태 바꾸기. 판매일도 여기서 같이 맞춘다 (상태와 판매일이 어긋나지 않게 한곳에서만 바꾼다)
    //   안 팔림 -> 판매완료 : 지금 시각을 판매일로
    //   판매완료 -> 판매완료 : 판매일 그대로 (팔고 나서 가격·이름만 고친 경우)
    //   판매완료 -> 판매중/예약중 : 판매일 지움 (환불, 판매 취소)
    public void changeStatus(PcStatus status) {
        if (status != PcStatus.SOLD_OUT) {
            this.soldDt = null;
        } else if (this.status != PcStatus.SOLD_OUT) {
            this.soldDt = LocalDateTime.now();
        }
        this.status = status;
    }

    public void changeMemo(String memo) {
        this.memo = memo;
    }

}