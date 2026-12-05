package com.smartrig.service.impl;

import com.smartrig.dto.InventoryBulkInRequestDTO;
import com.smartrig.dto.InventoryBulkInResponseDTO;
import com.smartrig.dto.InventoryHistoryDeleteRequestDTO;
import com.smartrig.dto.InventoryHistoryResponseDTO;
import com.smartrig.dto.InventoryInRequestDTO;
import com.smartrig.dto.InventoryInResponseDTO;
import com.smartrig.dto.RecentActivityResponseDTO;
import com.smartrig.exception.ModelNotFoundException;
import com.smartrig.repository.CompletePcRepository;
import com.smartrig.repository.InventoryHistoryRepository;
import com.smartrig.repository.ModelRepository;
import com.smartrig.repository.StockRepository;
import com.smartrig.repository.entity.CompletePcEntity;
import com.smartrig.repository.entity.InventoryHistoryEntity;
import com.smartrig.repository.entity.ModelEntity;
import com.smartrig.repository.entity.StockEntity;
import com.smartrig.service.IInventoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class InventoryService implements IInventoryService {

    private final ModelRepository modelRepository;
    private final StockRepository stockRepository;
    private final InventoryHistoryRepository inventoryHistoryRepository;
    private final CompletePcRepository completePcRepository;

    // 대시보드에 보여줄 줄 수
    private static final int RECENT_LIMIT = 10;

    // 판매 PC가 남기는 기록 메모 (CompletePcService에서 이 모양으로 저장한다)
    //   "판매 PC #5 조립"            -> 조립할 때 부품 출고
    //   "판매 PC #5 삭제로 재고 복구" -> 삭제할 때 부품 재고 복구
    // 메모에서 PC 번호를 꺼내서, 같은 PC의 기록을 한 줄로 묶는 데 쓴다.
    private static final Pattern PC_MEMO = Pattern.compile("^판매 PC #(\\d+) (조립|삭제로 재고 복구)$");

    // 재고 증가와 기록 저장을 한 트랜잭션으로 묶는다.
    // 둘 중 하나라도 실패하면 둘 다 취소되어 재고와 장부가 어긋나지 않는다.
    @Transactional
    @Override
    public InventoryInResponseDTO stockIn(InventoryInRequestDTO dto) {

        // 1. 존재하는 부품인지 확인
        modelRepository.findById(dto.modelId())
                .orElseThrow(() ->
                        new ModelNotFoundException("입고할 모델이 존재하지 않습니다. ID: " + dto.modelId())
                );

        // 2. 재고 행 찾기. 아직 없으면 수량 0으로 새로 만든다.
        StockEntity stock = stockRepository.findByModelId(dto.modelId())
                .orElseGet(() -> stockRepository.save(
                        StockEntity.builder().modelId(dto.modelId()).build()
                ));

        // 3. 재고 증가 (저장은 트랜잭션이 끝날 때 자동으로 반영된다)
        stock.increase(dto.quantity());

        // 4. 입고 기록 저장
        InventoryHistoryEntity history = inventoryHistoryRepository.save(
                InventoryHistoryEntity.ofIn(
                        dto.modelId(),
                        dto.quantity(),
                        dto.unitPrice(),
                        dto.purchaseDate(),
                        dto.memo()
                )
        );

        return new InventoryInResponseDTO(
                history.getHistoryId(),
                dto.modelId(),
                dto.quantity(),
                stock.getQuantity()
        );
    }

    // 여러 부품을 한 번에 입고한다 (매입부품 등록 화면)
    //
    // 핵심: 메서드 전체가 트랜잭션 하나다.
    // 5번째 줄에서 실패하면(없는 부품 등) 앞의 1~4번째 줄 입고도 전부 취소(롤백)된다.
    // -> "반만 들어간 입고"가 생기지 않는다.
    //
    // 줄마다 위의 stockIn()을 그대로 재사용한다. (재고 증가 + 기록 저장 로직을 두 번 쓰지 않으려고)
    // 같은 클래스 안에서 부르는 거라 stockIn의 @Transactional이 따로 동작하진 않지만,
    // 이미 이 메서드의 트랜잭션 안이라서 전부 한 트랜잭션으로 묶인다.
    @Transactional
    @Override
    public InventoryBulkInResponseDTO stockInBulk(InventoryBulkInRequestDTO dto) {

        int totalQuantity = 0;
        long totalPrice = 0;

        for (InventoryBulkInRequestDTO.Item item : dto.items()) {

            stockIn(new InventoryInRequestDTO(
                    item.modelId(),
                    item.quantity(),
                    item.unitPrice(),
                    dto.purchaseDate(),   // 구매일, 메모는 모든 줄에 똑같이
                    dto.memo()
            ));

            totalQuantity += item.quantity();
            if (item.unitPrice() != null) {
                totalPrice += item.unitPrice() * item.quantity();
            }
        }

        return new InventoryBulkInResponseDTO(dto.items().size(), totalQuantity, totalPrice);
    }

    // 최근 입출고 10줄 + 부품 이름
    // PC 조립/삭제 기록은 PC 1대 = 1줄로 묶는다 (부품 목록은 줄 안의 parts에)
    // 조회만 하므로 readOnly (변경 감지를 안 해서 조금 가볍다)
    @Transactional(readOnly = true)
    @Override
    public List<RecentActivityResponseDTO> getRecentHistory() {

        // 1. 최근 기록 60건 (history_id가 클수록 최근에 넣은 기록)
        //    PC 1대가 부품 6~12건을 차지하니까 10건만 가져오면 PC 1대로 끝나버린다
        List<InventoryHistoryEntity> histories =
                inventoryHistoryRepository.findTop60ByOrderByHistoryIdDesc();

        // 2. 기록을 줄 단위로 묶는다. LinkedHashMap이라 최신 순서가 그대로 유지된다
        //    키 예: "PART:31" (기록 1건), "PC_BUILD:5" (5번 PC 조립), "PC_DELETE:5"
        Map<String, List<InventoryHistoryEntity>> groups = new LinkedHashMap<>();

        for (InventoryHistoryEntity h : histories) {
            String key = groupKey(h);

            // 이미 10줄이 찼으면 새 줄은 안 만든다 (이미 있는 PC 줄에 부품 추가는 계속)
            if (!groups.containsKey(key) && groups.size() >= RECENT_LIMIT) {
                continue;
            }
            groups.computeIfAbsent(key, k -> new ArrayList<>()).add(h);
        }

        // 3. 부품 이름을 "한 번에" 조회 (N+1 방지: WHERE model_id IN (...) 1번)
        List<Long> modelIds = histories.stream()
                .map(InventoryHistoryEntity::getModelId)
                .distinct()
                .toList();

        Map<Long, String> nameById = modelRepository.findAllById(modelIds).stream()
                .filter(m -> m.getModelName() != null)   // toMap은 값이 null이면 터진다
                .collect(Collectors.toMap(ModelEntity::getModelId, ModelEntity::getModelName));

        // 4. PC 이름/상태도 "한 번에" 조회
        List<Long> pcIds = groups.keySet().stream()
                .filter(k -> k.startsWith("PC_"))
                .map(k -> Long.parseLong(k.substring(k.indexOf(':') + 1)))
                .distinct()
                .toList();

        Map<Long, CompletePcEntity> pcById = completePcRepository.findAllById(pcIds).stream()
                .collect(Collectors.toMap(CompletePcEntity::getPcId, pc -> pc));

        // 5. 묶음 -> DTO
        List<RecentActivityResponseDTO> result = new ArrayList<>();

        for (Map.Entry<String, List<InventoryHistoryEntity>> entry : groups.entrySet()) {

            String kind = entry.getKey().substring(0, entry.getKey().indexOf(':'));

            List<InventoryHistoryResponseDTO> rows = new ArrayList<>(
                    entry.getValue().stream()
                            .map(h -> InventoryHistoryResponseDTO.of(
                                    h, nameById.getOrDefault(h.getModelId(), "(삭제된 부품)")))
                            .toList()
            );

            if (kind.equals("PART")) {
                result.add(RecentActivityResponseDTO.ofPart(rows.get(0)));
                continue;
            }

            // 최신순으로 모였으니 뒤집어서 저장한 순서(CPU, 보드, 램...)로 보여준다
            Collections.reverse(rows);

            Long pcId = Long.parseLong(entry.getKey().substring(entry.getKey().indexOf(':') + 1));
            CompletePcEntity pc = pcById.get(pcId);

            String pcName = (pc != null) ? pc.getName() : null;
            String pcStatus = (pc != null) ? pc.getStatus().name() : "DELETED";

            result.add(RecentActivityResponseDTO.ofPc(kind, pcId, pcName, pcStatus, rows));
        }

        return result;
    }

    // 입출고 기록 삭제 (관리자만)
    //
    // 기록(장부)만 지운다. 재고 수량은 건드리지 않는다.
    //  -> 재고까지 되돌리면, 판매 PC 삭제할 때의 재고 복구와 겹쳐서 수량이 두 번 바뀔 수 있다
    //
    // 하나라도 없는 번호면 아무것도 안 지운다 (트랜잭션 + 먼저 개수 확인)
    @Transactional
    @Override
    public int deleteHistory(InventoryHistoryDeleteRequestDTO dto) {

        List<Long> ids = dto.historyIds().stream().distinct().toList();

        List<InventoryHistoryEntity> found = inventoryHistoryRepository.findAllById(ids);

        if (found.size() != ids.size()) {
            throw new NoSuchElementException("이미 지워진 기록이 있어요. 새로고침 후 다시 해주세요.");
        }

        inventoryHistoryRepository.deleteAll(found);
        return found.size();
    }

    // 기록 1건이 어느 줄에 속하는지 키를 만든다
    private String groupKey(InventoryHistoryEntity h) {

        Matcher m = PC_MEMO.matcher(Objects.requireNonNullElse(h.getMemo(), ""));

        if (m.matches()) {
            String kind = m.group(2).equals("조립") ? "PC_BUILD" : "PC_DELETE";
            return kind + ":" + m.group(1);
        }
        return "PART:" + h.getHistoryId();
    }
}
