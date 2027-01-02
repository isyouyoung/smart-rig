package com.smartrig.dto;

import com.smartrig.repository.entity.CompletePcEntity;
import com.smartrig.repository.entity.PcStatus;
import lombok.Getter;

import java.time.LocalDateTime;

@Getter
public class CompletePcResponseDTO {

    private final Long pcId;
    private final String name;
    private final String specs;
    private final Integer price;
    private final PcStatus status;
    private final LocalDateTime regDt;   // 등록일
    private final LocalDateTime updDt;   // 마지막 수정일
    private final LocalDateTime soldDt;  // 판매일 (안 팔렸으면 null)

    private final String memo;           // 관리자 메모. 손님에게 보낼 때는 항상 null

    private CompletePcResponseDTO(CompletePcEntity entity, String memo) {
        this.pcId = entity.getPcId();
        this.name = entity.getName();
        this.specs = entity.getSpecs();
        this.price = entity.getPrice();
        this.status = entity.getStatus();
        this.regDt = entity.getRegDt();
        this.updDt = entity.getUpdDt();
        this.soldDt = entity.getSoldDt();
        this.memo = memo;
    }

    // 기본: 메모를 빼고 만든다 (실수로 손님에게 메모가 나가지 않게, 안전한 쪽을 기본으로)
    public static CompletePcResponseDTO from(CompletePcEntity entity) {
        return new CompletePcResponseDTO(entity, null);
    }

    // 관리자용: 메모까지 넣는다
    public static CompletePcResponseDTO forAdmin(CompletePcEntity entity) {
        return new CompletePcResponseDTO(entity, entity.getMemo());
    }
}
