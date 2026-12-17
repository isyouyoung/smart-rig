package com.smartrig.dto;

// 판매 PC 한 대에 들어간 부품 한 줄 (수정 화면에서 부품별 시세를 보여주는 용도, 관리자 전용)
// 가격은 "지금" 시세 관리(MARKET_PRICE)에 들어 있는 판매 시세다. 시세 관리에서 고치면 여기도 바뀐다.
// 매입가는 일부러 넣지 않았다. (PC 등록 화면과 같은 기준)
public record CompletePcPartResponseDTO(
        Long pcPartId,       // 부품 줄 번호 -> 이번 판매가를 저장할 때 어느 줄인지 알려주는 데 쓴다
        String itemType,     // 부품 종류 (CPU, BOARD, RAM ...) -> 화면에서 "메인보드"처럼 바꿔서 보여준다
        String manufacturer, // 제조사 (CPU는 Intel/AMD) -> 판매글에서 "인텔 9세대" 같은 문구 만들 때 씀
        String generation,   // 세대·종류 (CPU는 "9" 같은 세대 숫자) -> 판매글용
        String modelName,    // 부품 이름
        Integer quantity,    // 수량
        Integer sellPrice,   // 지금 판매 시세 (개당). 시세가 없으면 null
        Integer subtotal,    // 판매 시세 × 수량. 시세가 없으면 null
        Integer dealPrice    // 이번 판매가 (줄 전체 금액). null이면 시세 그대로
) {
}
