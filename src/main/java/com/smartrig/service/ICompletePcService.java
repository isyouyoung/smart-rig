package com.smartrig.service;

import com.smartrig.dto.CompletePcResponseDTO;
import com.smartrig.dto.CompletePcCreateRequestDTO;
import com.smartrig.dto.CompletePcUpdateRequestDTO;

import java.util.List;

public interface ICompletePcService {

    // 판매 PC 전체 목록 조회
    List<CompletePcResponseDTO> getPcList();

    // 판매 PC 등록
    CompletePcResponseDTO createPc(CompletePcCreateRequestDTO dto);

    // 판매 PC 수정 (이름, 스펙, 가격, 상태)
    CompletePcResponseDTO updatePc(Long pcId, CompletePcUpdateRequestDTO dto);

    // 판매 PC 삭제
    void deletePc(Long pcId);
}