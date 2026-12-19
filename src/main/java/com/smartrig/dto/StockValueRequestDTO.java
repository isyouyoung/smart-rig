package com.smartrig.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

// 부품 재고 평가액 직접 입력
// 자산 관리 화면의 다른 요청처럼 비밀번호를 같이 보낸다
public record StockValueRequestDTO(

        @NotBlank(message = "비밀번호를 입력해 주세요.")
        String password,

        @NotNull(message = "부품 재고 금액을 입력해 주세요.")
        @PositiveOrZero(message = "부품 재고 금액은 0원 이상이어야 합니다.")
        Integer amount
) {
}
