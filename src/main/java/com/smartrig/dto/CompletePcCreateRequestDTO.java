package com.smartrig.dto;

import com.smartrig.repository.entity.PcStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.util.List;

public record CompletePcCreateRequestDTO(

        @NotBlank(message = "PC 이름은 필수입니다.")
        @Size(max = 100, message = "PC 이름은 100자 이하로 입력해 주세요.")
        String name,

        @NotBlank(message = "스펙은 필수입니다.")
        String specs,

        @NotNull(message = "가격은 필수입니다.")
        @PositiveOrZero(message = "가격은 0원 이상이어야 합니다.")
        Integer price,

        // 비워서 보내면 판매중(SALE)으로 등록된다.
        PcStatus status,

        // 이 PC에 들어간 부품들. 등록하면 각 부품 재고가 빠진다.
        // 비워서 보내면 예전처럼 부품 없이 이름/스펙/가격만 저장된다.
        @Valid
        @Size(max = 30, message = "부품은 30줄까지 넣을 수 있습니다.")
        List<PartItem> parts

) {

    // 부품 한 줄
    public record PartItem(
            @NotNull(message = "부품(modelId)은 필수입니다.")
            Long modelId,

            @NotNull(message = "부품 수량은 필수입니다.")
            @Positive(message = "부품 수량은 1개 이상이어야 합니다.")
            Integer quantity
    ) {
    }
}