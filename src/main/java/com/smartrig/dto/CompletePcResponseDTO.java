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
    private final LocalDateTime updDt;   // 마지막 수정일 (판매완료로 바꾼 날짜도 여기 찍힌다)

    private CompletePcResponseDTO(CompletePcEntity entity) {
        this.pcId = entity.getPcId();
        this.name = entity.getName();
        this.specs = entity.getSpecs();
        this.price = entity.getPrice();
        this.status = entity.getStatus();
        this.regDt = entity.getRegDt();
        this.updDt = entity.getUpdDt();
    }

    public static CompletePcResponseDTO from(CompletePcEntity entity) {
        return new CompletePcResponseDTO(entity);
    }
}
