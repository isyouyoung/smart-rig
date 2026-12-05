package com.smartrig.dto;

import java.time.LocalDateTime;
import java.util.List;

// 대시보드 "최근 입출고" 한 줄
//
// 줄의 종류(kind)는 3가지다.
//   PART      : 부품 1개 입고/출고 (기록 1건 = 1줄, 예전과 같음)
//   PC_BUILD  : 판매 PC 조립. 부품 출고 기록 여러 건을 PC 1대 = 1줄로 묶었다
//   PC_DELETE : 판매 PC 삭제로 재고 복구. 이것도 PC 1대 = 1줄
//
// PC 줄은 parts에 부품 기록들이 들어 있고, 화면에서 클릭하면 펼쳐서 보여준다.
public record RecentActivityResponseDTO(

        Long historyId,         // PART일 때만: 기록 번호 (삭제할 때 사용)
        String kind,            // PART / PC_BUILD / PC_DELETE
        String changeType,      // PART일 때만: IN(입고) / OUT(출고)
        String modelName,       // PART일 때만: 부품 이름
        Integer quantity,       // 수량 (PC 줄은 부품 수량 합계)
        LocalDateTime regDt,    // 기록한 시각

        Long pcId,              // PC 줄일 때만
        String pcName,          // PC 줄일 때만 (PC가 지워졌으면 null)
        String pcStatus,        // PC 줄일 때만: SALE / SOLD_OUT / DELETED
        List<InventoryHistoryResponseDTO> parts   // PC 줄일 때만: 들어간 부품 기록
) {

    // 부품 1건짜리 줄
    public static RecentActivityResponseDTO ofPart(InventoryHistoryResponseDTO h) {
        return new RecentActivityResponseDTO(
                h.historyId(), "PART", h.changeType(), h.modelName(), h.quantity(), h.regDt(),
                null, null, null, List.of()
        );
    }

    // PC 1대짜리 줄 (부품 기록 여러 건을 묶음)
    public static RecentActivityResponseDTO ofPc(String kind, Long pcId, String pcName,
                                                 String pcStatus,
                                                 List<InventoryHistoryResponseDTO> parts) {

        int total = parts.stream().mapToInt(InventoryHistoryResponseDTO::quantity).sum();

        // 한 트랜잭션에서 저장된 기록이라 시각은 거의 같다. 첫 번째 것을 쓴다
        LocalDateTime regDt = parts.isEmpty() ? null : parts.get(0).regDt();

        return new RecentActivityResponseDTO(
                null, kind, null, null, total, regDt,
                pcId, pcName, pcStatus, parts
        );
    }
}
