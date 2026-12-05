package com.smartrig.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

// 최근 입출고 기록 삭제 요청 (관리자만)
// 부품 1줄이면 번호 1개, PC 1대 줄이면 그 PC의 부품 기록 번호 여러 개를 보낸다
public record InventoryHistoryDeleteRequestDTO(

        @NotEmpty(message = "지울 기록을 골라주세요.")
        @Size(max = 100, message = "한 번에 100건까지만 지울 수 있어요.")
        List<@NotNull Long> historyIds
) {
}
