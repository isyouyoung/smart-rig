package com.smartrig.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

// 부품 출고 요청 (재고 관리 화면의 [출고])
public record InventoryOutRequestDTO(

        @NotNull(message = "출고할 부품(modelId)은 필수입니다.")
        Long modelId,

        @NotNull(message = "출고 수량은 필수입니다.")
        @Positive(message = "출고 수량은 1개 이상이어야 합니다.")
        Integer quantity,

        // 왜 나갔는지 (예: "당근 단품 판매"). INVENTORY_HISTORY.memo에 저장된다
        @NotBlank(message = "출고 사유를 입력해 주세요.")
        @Size(max = 500, message = "출고 사유는 500자 이하로 입력해 주세요.")
        String reason,

        // 받은 금액 총액. 비우거나 0이면 계좌는 건드리지 않는다
        @PositiveOrZero(message = "받은 금액은 0원 이상이어야 합니다.")
        Integer receivedAmount

) {
}
