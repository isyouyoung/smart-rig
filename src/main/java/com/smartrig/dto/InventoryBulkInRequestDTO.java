package com.smartrig.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

// 매입부품 등록: 여러 부품을 한 번에 입고하는 요청
// (본체를 통째로 사 왔을 때 부품 7~8개를 한 번에 넣는 용도)
public record InventoryBulkInRequestDTO(

        @NotEmpty(message = "입고할 부품을 1개 이상 담아 주세요.")
        @Size(max = 100, message = "한 번에 100줄까지 입고할 수 있습니다.")
        @Valid   // 목록 안의 Item 하나하나도 검사하라는 뜻
        List<Item> items,

        // 구매일 (모르면 비워도 됨). 모든 줄에 똑같이 들어간다.
        LocalDate purchaseDate,

        // 메모 (예: "본체 통매입 - 홍길동"). 모든 줄에 똑같이 들어간다.
        @Size(max = 500, message = "메모는 500자 이하로 입력해 주세요.")
        String memo,

        // 계좌에서 빠져나갈 금액 (확인창에서 정함. 기본값은 매입가 합계, 고칠 수 있음)
        // 비우거나 0이면 계좌는 건드리지 않는다
        @PositiveOrZero(message = "계좌에서 빠질 금액은 0원 이상이어야 합니다.")
        Integer accountAmount

) {

    // 한 줄 = 부품 하나
    public record Item(

            @NotNull(message = "입고할 부품(modelId)은 필수입니다.")
            Long modelId,

            @NotNull(message = "입고 수량은 필수입니다.")
            @Positive(message = "입고 수량은 1개 이상이어야 합니다.")
            Integer quantity,

            // 개당 실제 매입가. 모르면 비워도 된다.
            @PositiveOrZero(message = "매입가는 0원 이상이어야 합니다.")
            Long unitPrice
    ) {
    }
}
