package com.smartrig.dto;

import com.smartrig.repository.entity.PcStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import jakarta.validation.Valid;

import java.util.List;

public record CompletePcUpdateRequestDTO(

        @NotBlank(message = "PC 이름은 필수입니다.")
        @Size(max = 100, message = "PC 이름은 100자 이하로 입력해 주세요.")
        String name,

        @NotBlank(message = "스펙은 필수입니다.")
        String specs,

        @NotNull(message = "가격은 필수입니다.")
        @PositiveOrZero(message = "가격은 0원 이상이어야 합니다.")
        Integer price,

        @NotNull(message = "상태는 필수입니다.")
        PcStatus status,

        // 부품 줄마다 이번 판매가 (보내지 않으면 부품 가격은 건드리지 않는다)
        @Valid
        @Size(max = 30, message = "부품은 30줄까지입니다.")
        List<PartDealPrice> partPrices

) {

    // 부품 한 줄의 이번 판매가
    public record PartDealPrice(
            @NotNull(message = "부품 줄 번호(pcPartId)는 필수입니다.")
            Long pcPartId,

            // null이면 "시세 그대로"로 되돌린다
            @PositiveOrZero(message = "이번 판매가는 0원 이상이어야 합니다.")
            Integer dealPrice
    ) {
    }
}