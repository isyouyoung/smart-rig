package com.smartrig.service.impl;

import com.smartrig.dto.CompletePcResponseDTO;
import com.smartrig.repository.CompletePcRepository;
import com.smartrig.service.ICompletePcService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.smartrig.dto.CompletePcCreateRequestDTO;
import com.smartrig.repository.entity.CompletePcEntity;
import com.smartrig.dto.CompletePcUpdateRequestDTO;
import java.util.NoSuchElementException;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CompletePcService implements ICompletePcService {

    private final CompletePcRepository completePcRepository;

    @Override
    public List<CompletePcResponseDTO> getPcList() {
        return completePcRepository.findAll(Sort.by(Sort.Direction.ASC, "pcId"))
                .stream()
                .map(CompletePcResponseDTO::from)
                .toList();
    }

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

        return CompletePcResponseDTO.from(saved);
    }

    @Transactional
    @Override
    public CompletePcResponseDTO updatePc(Long pcId, CompletePcUpdateRequestDTO dto) {

        CompletePcEntity entity = completePcRepository.findById(pcId)
                .orElseThrow(() ->
                        new NoSuchElementException("수정할 PC가 존재하지 않습니다. ID: " + pcId)
                );

        entity.update(dto.name(), dto.specs(), dto.price());
        entity.changeStatus(dto.status());

        // 변경 감지(Dirty Checking)로 트랜잭션이 끝날 때 UPDATE가 자동 실행된다.
        return CompletePcResponseDTO.from(entity);
    }

    @Transactional
    @Override
    public void deletePc(Long pcId) {
        // 없는 번호를 지우려 하면 조용히 넘어가지 않고 알려준다
        CompletePcEntity entity = completePcRepository.findById(pcId)
                .orElseThrow(() ->
                        new NoSuchElementException("삭제할 PC가 존재하지 않습니다. ID: " + pcId)
                );
        completePcRepository.delete(entity);
    }
}
