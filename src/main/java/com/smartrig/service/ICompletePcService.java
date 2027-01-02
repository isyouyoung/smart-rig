package com.smartrig.service;

import com.smartrig.dto.CompletePcPartResponseDTO;
import com.smartrig.dto.CompletePcResponseDTO;
import com.smartrig.dto.CompletePcCreateRequestDTO;
import com.smartrig.dto.CompletePcUpdateRequestDTO;
import com.smartrig.dto.PcPartOptionDTO;

import java.util.List;

public interface ICompletePcService {

    // 판매 PC 목록 조회 (최신 등록순)
    // forAdmin = false면 판매완료 PC와 메모를 뺀다 (손님용)
    List<CompletePcResponseDTO> getPcList(boolean forAdmin);

    // 판매 PC 등록
    CompletePcResponseDTO createPc(CompletePcCreateRequestDTO dto);

    // 판매 PC 수정 (이름, 스펙, 가격, 상태)
    CompletePcResponseDTO updatePc(Long pcId, CompletePcUpdateRequestDTO dto);

    // 판매 PC 메모 저장 (빈칸이면 메모 지우기)
    void updateMemo(Long pcId, String memo);

    // 판매 PC 삭제 (판매중이었으면 부품 재고를 되돌린다)
    void deletePc(Long pcId);

    // PC 등록 화면에서 고를 부품 목록 (판매 시세 + 재고, 매입가 없음)
    List<PcPartOptionDTO> getPartOptions();

    // 판매 PC 한 대에 들어간 부품 목록 (등록 당시 판매 시세, 수정 화면에서 보여주기용)
    List<CompletePcPartResponseDTO> getPcParts(Long pcId);
}