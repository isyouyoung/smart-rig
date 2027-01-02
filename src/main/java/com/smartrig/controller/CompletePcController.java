package com.smartrig.controller;

import com.smartrig.dto.CompletePcPartResponseDTO;
import com.smartrig.dto.CompletePcResponseDTO;
import com.smartrig.service.ICompletePcService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.smartrig.dto.CompletePcCreateRequestDTO;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import com.smartrig.dto.CompletePcUpdateRequestDTO;
import com.smartrig.dto.PcMemoRequestDTO;
import com.smartrig.dto.PcPartOptionDTO;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.DeleteMapping;

import java.util.List;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/pcs")
public class CompletePcController {

    private final ICompletePcService completePcService;

    // 판매 PC 목록 (누구나 볼 수 있음: SecurityConfig에서 GET /api/v1/pcs 만 permitAll)
    //
    // 로그인 안 한 손님이면 authentication이 null로 들어온다.
    // 관리자(ROLE_ADMIN)일 때만 판매완료 기록과 메모까지 보내고, 손님에게는 판매중·예약중만(메모 없이) 보낸다.
    // (화면에서 숨기는 게 아니라 서버에서 아예 안 보내야 주소를 직접 쳐도 안 보인다)
    @GetMapping
    public ResponseEntity<List<CompletePcResponseDTO>> getPcList(Authentication authentication) {

        boolean isAdmin = authentication != null
                && authentication.getAuthorities().stream()
                        .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));

        return ResponseEntity.ok(completePcService.getPcList(isAdmin));
    }

    @PostMapping
    public ResponseEntity<CompletePcResponseDTO> createPc(
            @Valid @RequestBody CompletePcCreateRequestDTO dto) {

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(completePcService.createPc(dto));
    }

    @PutMapping("/{pcId}")
    public ResponseEntity<CompletePcResponseDTO> updatePc(
            @PathVariable Long pcId,
            @Valid @RequestBody CompletePcUpdateRequestDTO dto) {

        return ResponseEntity.ok(completePcService.updatePc(pcId, dto));
    }

    // 메모만 저장 (관리자만: /api/v1/pcs/** 는 SecurityConfig에서 ADMIN만)
    // 돌려줄 내용이 없으니 204 No Content
    @PutMapping("/{pcId}/memo")
    public ResponseEntity<Void> updateMemo(
            @PathVariable Long pcId,
            @Valid @RequestBody PcMemoRequestDTO dto) {

        completePcService.updateMemo(pcId, dto.memo());
        return ResponseEntity.noContent().build();
    }

    // PC 등록 화면에서 고를 부품 목록 (관리자만: /api/v1/pcs/** 는 SecurityConfig에서 ADMIN만)
    @GetMapping("/part-options")
    public ResponseEntity<List<PcPartOptionDTO>> getPartOptions() {
        return ResponseEntity.ok(completePcService.getPartOptions());
    }

    // 판매 PC 한 대에 들어간 부품 목록 + 등록 당시 판매 시세 (관리자만: /api/v1/pcs/** 는 ADMIN만)
    // 수정 화면에서 "이 판매가가 어떻게 나왔는지" 보여줄 때 쓴다
    @GetMapping("/{pcId}/parts")
    public ResponseEntity<List<CompletePcPartResponseDTO>> getPcParts(@PathVariable Long pcId) {
        return ResponseEntity.ok(completePcService.getPcParts(pcId));
    }

    // 판매 PC 삭제 (관리자만: SecurityConfig에서 막음)
    // 성공하면 돌려줄 내용이 없으니 204 No Content
    @DeleteMapping("/{pcId}")
    public ResponseEntity<Void> deletePc(@PathVariable Long pcId) {
        completePcService.deletePc(pcId);
        return ResponseEntity.noContent().build();
    }
}
