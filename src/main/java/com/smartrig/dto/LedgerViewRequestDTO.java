package com.smartrig.dto;

import jakarta.validation.constraints.NotBlank;

// 자산 관리 화면 열기: 비밀번호 한 번 더
public record LedgerViewRequestDTO(

        @NotBlank(message = "비밀번호를 입력해 주세요.")
        String password
) {
}
