package com.smartrig.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.util.List;

// 여러 부품을 한 번에 출고하는 요청 (다이소 키보드+마우스+스피커 풀세트 등)
public record InventoryBulkOutRequestDTO(

        @NotEmpty(message = "출고할 부품을 1개 이상 골라 주세요.")
        @Size(max = 100, message = "한 번에 100줄까지 출고할 수 있습니다.")
        @Valid
        List<Item> items,

        // 모든 줄의 출고 기록에 똑같이 들어간다
        @NotBlank(message = "출고 사유를 입력해 주세요.")
        @Size(max = 500, message = "출고 사유는 500자 이하로 입력해 주세요.")
        String reason,

        // 받은 금액 총액 (줄마다가 아니라 전체). 비우거나 0이면 계좌는 건드리지 않는다
        @PositiveOrZero(message = "받은 금액은 0원 이상이어야 합니다.")
        Integer receivedAmount

) {

    // 한 줄 = 부품 하나
    public record Item(

            @NotNull(message = "출고할 부품(modelId)은 필수입니다.")
            Long modelId,

            @NotNull(message = "출고 수량은 필수입니다.")
            @Positive(message = "출고 수량은 1개 이상이어야 합니다.")
            Integer quantity
    ) {
    }
}
