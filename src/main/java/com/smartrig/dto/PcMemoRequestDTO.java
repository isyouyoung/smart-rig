package com.smartrig.dto;

import jakarta.validation.constraints.Size;

// 판매 PC 메모 저장 요청 (관리자 전용). 빈칸이나 null이면 메모를 지운다
public record PcMemoRequestDTO(

        @Size(max = 500, message = "메모는 500자까지 적을 수 있습니다.")
        String memo
) {
}
