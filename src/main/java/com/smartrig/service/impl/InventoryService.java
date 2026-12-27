package com.smartrig.service.impl;

import com.smartrig.dto.InventoryBulkInRequestDTO;
import com.smartrig.dto.InventoryBulkInResponseDTO;
import com.smartrig.dto.InventoryBulkOutRequestDTO;
import com.smartrig.dto.InventoryHistoryDeleteRequestDTO;
import com.smartrig.dto.InventoryHistoryResponseDTO;
import com.smartrig.dto.InventoryInRequestDTO;
import com.smartrig.dto.InventoryInResponseDTO;
import com.smartrig.dto.InventoryOutRequestDTO;
import com.smartrig.dto.InventoryOutResponseDTO;
import com.smartrig.dto.RecentActivityResponseDTO;
import com.smartrig.dto.StockHistoryResponseDTO;
import com.smartrig.dto.StockStatusResponseDTO;
import com.smartrig.exception.ModelNotFoundException;
import com.smartrig.repository.InventoryHistoryRepository;
import com.smartrig.repository.ModelRepository;
import com.smartrig.repository.StockRepository;
import com.smartrig.repository.entity.InventoryChangeType;
import com.smartrig.repository.entity.InventoryHistoryEntity;
import com.smartrig.repository.entity.ModelEntity;
import com.smartrig.repository.entity.StockEntity;
import com.smartrig.service.IInventoryService;
import com.smartrig.service.ILedgerService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class InventoryService implements IInventoryService {

    private final ModelRepository modelRepository;
    private final StockRepository stockRepository;
    private final InventoryHistoryRepository inventoryHistoryRepository;
    private final ILedgerService ledgerService;   // 매입 등록 -> 계좌 출금, 부품 출고 -> 계좌 입금

    // 판매 PC가 남기는 기록 메모의 앞부분 (CompletePcService에서 이 모양으로 저장한다)
    //   "판매 PC #5 조립"            -> 조립할 때 부품 출고
    //   "판매 PC #5 삭제로 재고 복구" -> 삭제할 때 부품 재고 복구
    // 대시보드 "부품 입출고"에서는 이 기록들을 뺀다.
    private static final String PC_MEMO_PREFIX = "판매 PC #";
    private static final String PC_BUILD_SUFFIX = " 조립";
    private static final String PC_RESTORE_SUFFIX = " 삭제로 재고 복구";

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

    // 부품 출고 (단품 판매, 고철, 불량 폐기 등)
    //
    // 재고 감소 + 출고 기록 + 계좌 입금을 한 트랜잭션으로 묶는다.
    // 하나라도 실패하면 셋 다 취소되어 재고, 기록, 계좌가 어긋나지 않는다.
    @Transactional
    @Override
    public InventoryOutResponseDTO stockOut(InventoryOutRequestDTO dto) {

        // 1. 존재하는 부품인지 확인
        ModelEntity model = modelRepository.findById(dto.modelId())
                .orElseThrow(() ->
                        new ModelNotFoundException("출고할 모델이 존재하지 않습니다. ID: " + dto.modelId())
                );

        // 2. 재고가 충분한지 확인 (재고 행이 없으면 0개로 본다)
        StockEntity stock = stockRepository.findByModelId(dto.modelId()).orElse(null);
        int have = (stock == null) ? 0 : stock.getQuantity();

        if (have < dto.quantity()) {
            throw new IllegalStateException(
                    "재고가 부족합니다. (" + model.getModelName() + ": 재고 " + have + "개, 출고 " + dto.quantity() + "개)");
        }

        // 3. 재고 감소 (변경 감지로 트랜잭션이 끝날 때 UPDATE)
        stock.decrease(dto.quantity());

        // 4. 출고 기록 저장 (사유는 memo 칸에)
        String reason = dto.reason().trim();
        InventoryHistoryEntity history = inventoryHistoryRepository.save(
                InventoryHistoryEntity.ofOut(dto.modelId(), dto.quantity(), reason));

        // 5. 받은 금액이 있으면 계좌에 입금 (비었거나 0이면 계좌는 그대로)
        if (dto.receivedAmount() != null) {
            ledgerService.recordPartSale(
                    dto.receivedAmount(), model.getModelName(), dto.quantity(), reason);
        }

        return new InventoryOutResponseDTO(
                history.getHistoryId(), dto.modelId(), dto.quantity(), stock.getQuantity());
    }

    // 여러 부품을 한 번에 출고한다 (주변기기 화면의 다이소 풀세트)
    //
    // stockInBulk와 같은 방식: 줄마다 위의 stockOut()을 재사용하고, 메서드 전체가 트랜잭션 하나다.
    // 스피커만 재고가 모자라도 앞에서 뺀 키보드·마우스까지 전부 취소된다.
    @Transactional
    @Override
    public List<InventoryOutResponseDTO> stockOutBulk(InventoryBulkOutRequestDTO dto) {

        List<InventoryOutResponseDTO> results = new ArrayList<>();
        int totalQuantity = 0;

        for (InventoryBulkOutRequestDTO.Item item : dto.items()) {
            // 받은 금액은 줄마다 나누지 않고 아래에서 한 번만 입금하니까 여기서는 null
            results.add(stockOut(new InventoryOutRequestDTO(
                    item.modelId(), item.quantity(), dto.reason(), null)));
            totalQuantity += item.quantity();
        }

        // 받은 금액이 있으면 총액을 한 줄로 입금 (예: "부품 출고: 다이소 키보드 외 2종 3개 - 세트 판매")
        if (dto.receivedAmount() != null) {
            String name = modelRepository.findById(dto.items().get(0).modelId())
                    .map(ModelEntity::getModelName)
                    .orElse("부품");
            if (dto.items().size() > 1) {
                name += " 외 " + (dto.items().size() - 1) + "종";
            }
            ledgerService.recordPartSale(
                    dto.receivedAmount(), name, totalQuantity, dto.reason().trim());
        }

        return results;
    }

    // 여러 부품을 한 번에 입고한다 (매입 등록 화면)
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

        // 계좌 장부: 화면 확인창에서 정한 금액만큼 출금 (매입가 합계가 기본값, 고칠 수 있음)
        // 같은 트랜잭션 -> 입고가 실패하면 출금 기록도 같이 취소된다
        // 금액을 안 보냈거나 0이면 계좌는 그대로
        // (부품 화면의 [입고] 버튼으로 1개씩 넣는 건 계좌에 반영하지 않는다)
        if (dto.accountAmount() != null) {
            ledgerService.recordPurchase(dto.accountAmount(), dto.items().size(), dto.memo());
        }

        return new InventoryBulkInResponseDTO(dto.items().size(), totalQuantity, totalPrice);
    }

    // 최근 "부품" 입출고 size줄 + 부품 이름 (beforeId가 있으면 그 기록 아래부터 = [더보기])
    // 판매 PC 조립/삭제 기록은 여기서 빼고, 판매 PC는 대시보드의 판매중/예약중/판매완료 탭에서 따로 본다
    // 조회만 하므로 readOnly (변경 감지를 안 해서 조금 가볍다)
    @Transactional(readOnly = true)
    @Override
    public List<RecentActivityResponseDTO> getRecentHistory(Long beforeId, int size) {

        // 한 번에 너무 많이 달라고 하면 막는다 (1 ~ 50줄)
        int limit = Math.max(1, Math.min(size, 50));

        // 처음 열 때(beforeId 없음)는 "모든 번호보다 큰 값"을 넣어서 맨 위부터 가져온다
        long before = (beforeId == null) ? Long.MAX_VALUE : beforeId;

        // 1. 최근 부품 기록 limit건 (메모가 "판매 PC #..."인 기록은 DB에서 걸러서 가져온다)
        List<InventoryHistoryEntity> histories = inventoryHistoryRepository.findPartHistoryBefore(
                PC_MEMO_PREFIX + "%", before, PageRequest.of(0, limit));

        // 2. 부품 이름을 "한 번에" 조회 (N+1 방지: WHERE model_id IN (...) 1번)
        List<Long> modelIds = histories.stream()
                .map(InventoryHistoryEntity::getModelId)
                .distinct()
                .toList();

        Map<Long, String> nameById = modelRepository.findAllById(modelIds).stream()
                .filter(m -> m.getModelName() != null)   // toMap은 값이 null이면 터진다
                .collect(Collectors.toMap(ModelEntity::getModelId, ModelEntity::getModelName));

        // 3. 기록 1건 = 1줄
        return histories.stream()
                .map(h -> RecentActivityResponseDTO.ofPart(
                        InventoryHistoryResponseDTO.of(h, nameById.getOrDefault(h.getModelId(), "(삭제된 부품)"))))
                .toList();
    }

    // 지금 실제로 있는 재고 (수량 1개 이상) + 최근 입고일
    //
    // 쿼리는 3번으로 끝난다: 재고 -> 부품 이름 -> 부품별 최근 입고 기록
    // (부품마다 하나씩 조회하면 부품 수만큼 쿼리가 나간다 = N+1)
    @Transactional(readOnly = true)
    @Override
    public List<StockStatusResponseDTO> getCurrentStocks() {

        List<StockEntity> stocks = stockRepository.findByQuantityGreaterThan(0);

        Map<Long, ModelEntity> modelById = findModels(
                stocks.stream().map(StockEntity::getModelId).toList());

        Map<Long, InventoryHistoryEntity> lastInByModel = inventoryHistoryRepository
                .findLatestPerModel(InventoryChangeType.IN, PC_MEMO_PREFIX + "%").stream()
                .collect(Collectors.toMap(InventoryHistoryEntity::getModelId, h -> h));

        return stocks.stream()
                .map(s -> StockStatusResponseDTO.of(
                        s, modelById.get(s.getModelId()), lastInByModel.get(s.getModelId())))
                .toList();
    }

    // 나간 부품 기록 (최신순)
    @Transactional(readOnly = true)
    @Override
    public List<StockHistoryResponseDTO> getOutHistory(Long beforeId, int size) {

        int limit = Math.max(1, Math.min(size, 50));
        long before = (beforeId == null) ? Long.MAX_VALUE : beforeId;

        return toStockHistory(inventoryHistoryRepository
                .findByChangeTypeAndHistoryIdLessThanOrderByHistoryIdDesc(
                        InventoryChangeType.OUT, before, PageRequest.of(0, limit)));
    }

    // 부품 하나의 입출고 기록 전부 (최신순)
    @Transactional(readOnly = true)
    @Override
    public List<StockHistoryResponseDTO> getModelHistory(Long modelId) {

        return toStockHistory(inventoryHistoryRepository.findByModelIdOrderByHistoryIdDesc(modelId));
    }

    // 기록 Entity 목록 -> 화면용 DTO 목록 (부품 이름, 현재 재고, 복구 여부를 붙인다)
    private List<StockHistoryResponseDTO> toStockHistory(List<InventoryHistoryEntity> histories) {

        if (histories.isEmpty()) {
            return List.of();
        }

        List<Long> modelIds = histories.stream()
                .map(InventoryHistoryEntity::getModelId)
                .distinct()
                .toList();

        Map<Long, ModelEntity> modelById = findModels(modelIds);

        Map<Long, Integer> stockByModel = stockRepository.findByModelIdIn(modelIds).stream()
                .collect(Collectors.toMap(StockEntity::getModelId, StockEntity::getQuantity));

        // "판매 PC #5 조립"으로 나갔는데 "판매 PC #5 삭제로 재고 복구" 기록이 있으면 되돌아온 부품이다
        List<String> restoreMemos = histories.stream()
                .map(InventoryService::restoreMemoOf)
                .filter(Objects::nonNull)
                .distinct()
                .toList();

        Set<String> restored = restoreMemos.isEmpty()
                ? Set.of()
                : inventoryHistoryRepository.findByMemoIn(restoreMemos).stream()
                        .map(InventoryHistoryEntity::getMemo)
                        .collect(Collectors.toSet());

        return histories.stream()
                .map(h -> {
                    String restoreMemo = restoreMemoOf(h);
                    return StockHistoryResponseDTO.of(
                            h,
                            modelById.get(h.getModelId()),
                            stockByModel.getOrDefault(h.getModelId(), 0),
                            restoreMemo != null && restored.contains(restoreMemo));
                })
                .toList();
    }

    // 조립 출고 기록이면 짝이 되는 복구 메모를 만들고, 아니면 null
    private static String restoreMemoOf(InventoryHistoryEntity h) {
        String memo = h.getMemo();
        if (h.getChangeType() != InventoryChangeType.OUT || memo == null
                || !memo.startsWith(PC_MEMO_PREFIX) || !memo.endsWith(PC_BUILD_SUFFIX)) {
            return null;
        }
        return memo.substring(0, memo.length() - PC_BUILD_SUFFIX.length()) + PC_RESTORE_SUFFIX;
    }

    // 부품 번호들 -> { 번호: 부품 } (한 번에 조회)
    private Map<Long, ModelEntity> findModels(List<Long> modelIds) {
        return modelRepository.findAllById(modelIds).stream()
                .collect(Collectors.toMap(ModelEntity::getModelId, m -> m));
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
}
