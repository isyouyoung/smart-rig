package com.smartrig.service.impl;

import com.smartrig.dto.CompletePcCreateRequestDTO;
import com.smartrig.dto.CompletePcPartResponseDTO;
import com.smartrig.dto.CompletePcResponseDTO;
import com.smartrig.dto.CompletePcUpdateRequestDTO;
import com.smartrig.dto.PcPartOptionDTO;
import com.smartrig.exception.ModelNotFoundException;
import com.smartrig.repository.CompletePcPartRepository;
import com.smartrig.repository.CompletePcRepository;
import com.smartrig.repository.InventoryHistoryRepository;
import com.smartrig.repository.MarketPriceRepository;
import com.smartrig.repository.ModelRepository;
import com.smartrig.repository.StockRepository;
import com.smartrig.repository.entity.CompletePcEntity;
import com.smartrig.repository.entity.CompletePcPartEntity;
import com.smartrig.repository.entity.InventoryHistoryEntity;
import com.smartrig.repository.entity.MarketPriceEntity;
import com.smartrig.repository.entity.ModelEntity;
import com.smartrig.repository.entity.PcStatus;
import com.smartrig.repository.entity.StockEntity;
import com.smartrig.service.ICompletePcService;
import com.smartrig.service.ILedgerService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CompletePcService implements ICompletePcService {

    private final CompletePcRepository completePcRepository;
    private final CompletePcPartRepository completePcPartRepository;
    private final ModelRepository modelRepository;
    private final StockRepository stockRepository;
    private final InventoryHistoryRepository inventoryHistoryRepository;
    private final MarketPriceRepository marketPriceRepository;
    private final ILedgerService ledgerService;   // 판매완료/환불/가격 수정 -> 계좌 장부 자동 기록

    @Override
    public List<CompletePcResponseDTO> getPcList(boolean forAdmin) {
        // 새로 등록한 PC가 위로 (pcId 큰 순)
        return completePcRepository.findAll(Sort.by(Sort.Direction.DESC, "pcId"))
                .stream()
                // 손님에게는 판매완료 기록을 안 보여준다 (관리자만 봄)
                .filter(pc -> forAdmin || pc.getStatus() != PcStatus.SOLD_OUT)
                // 메모도 관리자에게만 보낸다 (손님은 from -> 메모가 null)
                .map(pc -> forAdmin ? CompletePcResponseDTO.forAdmin(pc) : CompletePcResponseDTO.from(pc))
                .toList();
    }

    // 판매 PC 등록 (+ 부품 구성 저장 + 부품 재고 차감)
    //
    // 전부 트랜잭션 하나다.
    // 부품 하나라도 재고가 모자라면 예외를 던지고 -> PC 저장, 앞에서 뺀 재고, 출고 기록까지 전부 취소된다.
    @Transactional
    @Override
    public CompletePcResponseDTO createPc(CompletePcCreateRequestDTO dto) {

        CompletePcEntity entity =
                new CompletePcEntity(dto.name(), dto.specs(), dto.price());

        // 상태를 골라서 보냈으면 그 값으로, 안 보냈으면 판매중(SALE) 그대로 둔다.
        if (dto.status() != null) {
            entity.changeStatus(dto.status());
        }

        CompletePcEntity saved = completePcRepository.save(entity);

        // 처음부터 판매완료로 등록했으면 계좌에 바로 입금 (판매중이면 아무것도 안 함)
        ledgerService.syncPcSale(saved);

        // 부품 없이 보냈으면 예전처럼 PC 정보만 저장하고 끝
        if (dto.parts() == null || dto.parts().isEmpty()) {
            return CompletePcResponseDTO.from(saved);
        }

        // 1. 같은 부품이 여러 줄로 왔으면 수량을 합친다 (순서는 화면에서 고른 순서 유지)
        Map<Long, Integer> qtyByModel = new LinkedHashMap<>();
        for (CompletePcCreateRequestDTO.PartItem part : dto.parts()) {
            qtyByModel.merge(part.modelId(), part.quantity(), Integer::sum);
        }

        // 2. 등록 당시 판매 시세 (한 번에 조회)
        Map<Long, Integer> sellByModel = marketPriceRepository
                .findByModelIdIn(qtyByModel.keySet()).stream()
                .filter(p -> p.getSellPrice() != null)
                .collect(Collectors.toMap(MarketPriceEntity::getModelId, MarketPriceEntity::getSellPrice));

        // 3. 부품마다: 재고 확인 -> 차감 -> 출고 기록 -> 부품 구성 저장
        //    모자란 부품은 바로 멈추지 않고 전부 모아서 한 번에 알려준다
        List<String> shortages = new ArrayList<>();
        String memo = "판매 PC #" + saved.getPcId() + " 조립";

        for (Map.Entry<Long, Integer> e : qtyByModel.entrySet()) {
            Long modelId = e.getKey();
            int need = e.getValue();

            ModelEntity model = modelRepository.findById(modelId)
                    .orElseThrow(() -> new ModelNotFoundException("존재하지 않는 부품입니다. ID: " + modelId));

            StockEntity stock = stockRepository.findByModelId(modelId).orElse(null);
            int have = (stock == null) ? 0 : stock.getQuantity();

            if (have < need) {
                shortages.add(model.getModelName() + " (재고 " + have + "개, 필요 " + need + "개)");
                continue;
            }

            stock.decrease(need);   // 변경 감지로 트랜잭션 끝날 때 UPDATE
            inventoryHistoryRepository.save(InventoryHistoryEntity.ofOut(modelId, need, memo));
            completePcPartRepository.save(
                    new CompletePcPartEntity(saved.getPcId(), modelId, need, sellByModel.get(modelId)));
        }

        // 4. 하나라도 모자랐으면 전부 취소 (RuntimeException이라 @Transactional이 롤백한다)
        if (!shortages.isEmpty()) {
            throw new IllegalStateException(
                    "재고가 부족해서 등록하지 못했습니다. (아무것도 저장되지 않았어요)\n- "
                            + String.join("\n- ", shortages));
        }

        return CompletePcResponseDTO.from(saved);
    }

    // 수정: 이름, 스펙, 가격, 상태만 (부품 구성은 바꾸지 않는다)
    @Transactional
    @Override
    public CompletePcResponseDTO updatePc(Long pcId, CompletePcUpdateRequestDTO dto) {

        CompletePcEntity entity = completePcRepository.findById(pcId)
                .orElseThrow(() ->
                        new NoSuchElementException("수정할 PC가 존재하지 않습니다. ID: " + pcId)
                );

        entity.update(dto.name(), dto.specs(), dto.price());
        entity.changeStatus(dto.status());

        // 부품 줄마다 이번 판매가 (보냈을 때만)
        if (dto.partPrices() != null && !dto.partPrices().isEmpty()) {
            Map<Long, CompletePcPartEntity> partById = completePcPartRepository.findByPcId(pcId).stream()
                    .collect(Collectors.toMap(CompletePcPartEntity::getPcPartId, p -> p));

            for (CompletePcUpdateRequestDTO.PartDealPrice pp : dto.partPrices()) {
                CompletePcPartEntity part = partById.get(pp.pcPartId());
                // 다른 PC의 부품 줄 번호를 보내면 막는다 (이 PC 줄만 고칠 수 있게)
                if (part == null) {
                    throw new IllegalStateException("이 PC의 부품 줄이 아닙니다. 줄 번호: " + pp.pcPartId());
                }
                part.changeDealPrice(pp.dealPrice());   // 변경 감지로 UPDATE
            }
        }

        // 계좌 장부 맞추기 (같은 트랜잭션이라 수정이 실패하면 장부 기록도 같이 취소)
        //   판매중 -> 판매완료 : 판매가 입금
        //   판매완료 -> 판매중/예약중 : 받은 돈 출금 (환불)
        //   판매완료인 채로 가격 수정 : 차액만큼 정정
        ledgerService.syncPcSale(entity);

        // 변경 감지(Dirty Checking)로 트랜잭션이 끝날 때 UPDATE가 자동 실행된다.
        return CompletePcResponseDTO.from(entity);
    }

    // 메모 저장. 이름·가격·상태와 따로 저장해서, 상태를 바꾸거나 PC를 수정해도 메모는 그대로 남는다
    @Transactional
    @Override
    public void updateMemo(Long pcId, String memo) {

        CompletePcEntity entity = completePcRepository.findById(pcId)
                .orElseThrow(() ->
                        new NoSuchElementException("PC가 존재하지 않습니다. ID: " + pcId)
                );

        // 빈칸만 적었으면 "메모 없음"(null)으로 저장. 변경 감지로 트랜잭션이 끝날 때 UPDATE
        entity.changeMemo((memo == null || memo.isBlank()) ? null : memo.trim());
    }

    // 삭제
    // - 판매중(SALE)·예약중(RESERVED)인 PC: 부품이 아직 PC 안에 있으니 부품 재고를 되돌린다 (입고 기록 남김)
    // - 판매완료(SOLD_OUT)인 PC: 부품은 이미 팔려 나갔으니 재고를 되돌리지 않고 기록만 지운다
    //   (받은 돈은 실제로 받은 돈이라 계좌 장부는 건드리지 않는다)
    @Transactional
    @Override
    public void deletePc(Long pcId) {
        // 없는 번호를 지우려 하면 조용히 넘어가지 않고 알려준다
        CompletePcEntity entity = completePcRepository.findById(pcId)
                .orElseThrow(() ->
                        new NoSuchElementException("삭제할 PC가 존재하지 않습니다. ID: " + pcId)
                );

        List<CompletePcPartEntity> parts = completePcPartRepository.findByPcId(pcId);

        // 판매완료만 아니면(판매중, 예약중) 재고 복구
        if (entity.getStatus() != PcStatus.SOLD_OUT) {
            String memo = "판매 PC #" + pcId + " 삭제로 재고 복구";
            for (CompletePcPartEntity part : parts) {
                StockEntity stock = stockRepository.findByModelId(part.getModelId())
                        .orElseGet(() -> stockRepository.save(
                                StockEntity.builder().modelId(part.getModelId()).build()));
                stock.increase(part.getQuantity());
                inventoryHistoryRepository.save(InventoryHistoryEntity.ofIn(
                        part.getModelId(), part.getQuantity(), null, null, memo));
            }
        }

        // 부품 구성 먼저 지우고 PC를 지운다 (외래키 때문에 순서가 중요)
        completePcPartRepository.deleteAll(parts);
        completePcRepository.delete(entity);
    }

    // 판매 PC 한 대에 들어간 부품 목록 (수정 화면에서 부품별 시세 보여주기용)
    // 가격은 지금 시세 관리(MARKET_PRICE)에 있는 판매 시세를 쓴다.
    // 시세 관리에서 판매 시세를 고치면 수정 화면에도 고친 값이 나온다.
    // (COMPLETE_PC_PART.sell_price에 등록 당시 값도 남아 있지만 화면에는 안 쓴다)
    @Override
    public List<CompletePcPartResponseDTO> getPcParts(Long pcId) {

        // 없는 PC 번호면 빈 목록 대신 404로 알려준다 (GlobalExceptionHandler가 처리)
        if (!completePcRepository.existsById(pcId)) {
            throw new NoSuchElementException("PC가 존재하지 않습니다. ID: " + pcId);
        }

        // pc_part_id 순서 = 등록할 때 화면에서 고른 순서
        List<CompletePcPartEntity> parts = completePcPartRepository.findByPcId(pcId);

        // 부품 이름·종류는 MODEL에서 한 번에 가져온다 (부품마다 findById 하지 않게)
        Map<Long, ModelEntity> modelById = modelRepository
                .findAllById(parts.stream().map(CompletePcPartEntity::getModelId).toList())
                .stream()
                .collect(Collectors.toMap(ModelEntity::getModelId, m -> m));

        // 지금 판매 시세도 한 번에 가져온다 (시세가 없는 부품은 Map에 안 들어감 -> null)
        Map<Long, Integer> sellByModel = marketPriceRepository
                .findByModelIdIn(modelById.keySet()).stream()
                .filter(mp -> mp.getSellPrice() != null)
                .collect(Collectors.toMap(MarketPriceEntity::getModelId, MarketPriceEntity::getSellPrice));

        return parts.stream()
                .map(p -> {
                    ModelEntity m = modelById.get(p.getModelId());
                    Integer sell = sellByModel.get(p.getModelId());
                    Integer subtotal = (sell == null) ? null : sell * p.getQuantity();
                    return new CompletePcPartResponseDTO(
                            p.getPcPartId(),
                            m == null ? null : m.getItemType(),
                            m == null ? null : m.getManufacturer(),
                            m == null ? null : m.getGeneration(),
                            m == null ? "(삭제된 부품 #" + p.getModelId() + ")" : m.getModelName(),
                            p.getQuantity(),
                            sell,
                            subtotal,
                            p.getDealPrice()
                    );
                })
                .toList();
    }

    // PC 등록 화면에서 고를 부품 목록: 이름 + 판매 시세 + 재고 (매입가는 안 보낸다)
    @Override
    public List<PcPartOptionDTO> getPartOptions() {

        Map<Long, Integer> sellByModel = marketPriceRepository.findAll().stream()
                .filter(p -> p.getSellPrice() != null)
                .collect(Collectors.toMap(MarketPriceEntity::getModelId, MarketPriceEntity::getSellPrice));

        Map<Long, Integer> stockByModel = stockRepository.findAll().stream()
                .collect(Collectors.toMap(StockEntity::getModelId, StockEntity::getQuantity));

        return modelRepository.findAll().stream()
                .map(m -> new PcPartOptionDTO(
                        m.getModelId(),
                        m.getItemType(),
                        m.getManufacturer(),
                        m.getSeries(),
                        m.getGeneration(),
                        m.getModelName(),
                        m.getSocket(),
                        sellByModel.get(m.getModelId()),
                        stockByModel.getOrDefault(m.getModelId(), 0)
                ))
                .toList();
    }
}
