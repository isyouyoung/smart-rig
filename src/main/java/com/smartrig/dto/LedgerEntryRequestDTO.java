package com.smartrig.dto;

import com.smartrig.repository.entity.LedgerType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

// 직접 입금/출금 (처음 시작 금액, 기타 지출 등)
// 돈이 움직이는 요청이라 이것도 비밀번호를 같이 보낸다
public record LedgerEntryRequestDTO(

        @NotBlank(message = "비밀번호를 입력해 주세요.")
        String password,

        @NotNull(message = "입금/출금을 골라 주세요.")
        LedgerType type,

        @NotNull(message = "금액을 입력해 주세요.")
        @Positive(message = "금액은 1원 이상이어야 합니다.")
        Integer amount,

        @NotBlank(message = "내용을 입력해 주세요.")
        @Size(max = 255, message = "내용은 255자 이하로 입력해 주세요.")
        String description
) {
}
