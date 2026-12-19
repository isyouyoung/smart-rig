package com.smartrig.controller;

import com.smartrig.dto.LedgerEntryRequestDTO;
import com.smartrig.dto.LedgerResponseDTO;
import com.smartrig.dto.LedgerViewRequestDTO;
import com.smartrig.dto.StockValueRequestDTO;
import com.smartrig.service.ILedgerService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// 자산 관리 (매매용 계좌 장부). 관리자만: SecurityConfig의 anyRequest().hasRole("ADMIN")
//
// 비밀번호를 매번 같이 받는다. (서버는 세션이 없어서 "아까 확인했음"을 기억하지 않는다)
// 비밀번호가 주소창이나 로그에 남지 않게 GET이 아니라 POST 본문으로 받는다.
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/ledger")
public class LedgerController {

    private final ILedgerService ledgerService;

    // POST /api/v1/ledger/view : 잔액 + 기록 목록
    @PostMapping("/view")
    public LedgerResponseDTO view(@AuthenticationPrincipal Jwt jwt,
                                  @Valid @RequestBody LedgerViewRequestDTO dto) {
        return ledgerService.getLedger(jwt.getSubject(), dto.password());
    }

    // POST /api/v1/ledger/entries : 직접 입금/출금 -> 바뀐 잔액 + 목록
    @PostMapping("/entries")
    public LedgerResponseDTO addEntry(@AuthenticationPrincipal Jwt jwt,
                                      @Valid @RequestBody LedgerEntryRequestDTO dto) {
        return ledgerService.addEntry(jwt.getSubject(), dto);
    }

    // POST /api/v1/ledger/stock-value : 부품 재고 평가액 직접 입력 -> 바뀐 총 자산 + 목록
    @PostMapping("/stock-value")
    public LedgerResponseDTO updateStockValue(@AuthenticationPrincipal Jwt jwt,
                                              @Valid @RequestBody StockValueRequestDTO dto) {
        return ledgerService.updateStockValue(jwt.getSubject(), dto);
    }
}
