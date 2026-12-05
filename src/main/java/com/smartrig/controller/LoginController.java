package com.smartrig.controller;

import jakarta.servlet.http.HttpServletResponse;
import com.smartrig.auth.AuthInfo;
import com.smartrig.controller.response.CommonResponse;
import com.smartrig.dto.MsgDTO;
import com.smartrig.dto.UserInfoDTO;
import com.smartrig.service.IJwtTokenService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

@Slf4j
@RequestMapping(value = "/login/v1")
@RequiredArgsConstructor
@RestController
public class LoginController {

    private final AuthenticationManager authenticationManager;

    private final IJwtTokenService jwtTokenService;

    @PostMapping("loginProc")
    public ResponseEntity<CommonResponse<MsgDTO>> loginProc(@RequestBody UserInfoDTO pDTO,
                                                            HttpServletResponse response) {
        log.info("{}.loginProc Start!", getClass().getName());

        Authentication auth = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(pDTO.userId(), pDTO.password())
        );

        AuthInfo principal = (AuthInfo) auth.getPrincipal();
        UserInfoDTO u = principal.userInfoDTO();

        jwtTokenService.issueTokens(u, response);

        MsgDTO dto = MsgDTO.builder()
                .result(1)
                .msg("로그인 성공")
                .build();

        log.info("{}.loginProc End!", getClass().getName());

        return ResponseEntity.ok(
                CommonResponse.of(HttpStatus.OK, HttpStatus.OK.series().name(), dto)
        );
    }

    @PostMapping("loginInfo")
    public ResponseEntity<CommonResponse<UserInfoDTO>> loginInfo(
            @AuthenticationPrincipal Jwt jwt) {

        log.info("{}.loginInfo Start!", getClass().getName());
        UserInfoDTO dto;

        if (jwt == null) {
            dto = UserInfoDTO.builder()
                    .userId("")
                    .userName("")
                    .roles("")
                    .build();
        } else {

            String userId = jwt.getSubject();
            String userName = jwt.getClaim("username");
            List<String> roles = jwt.getClaim("roles");
            String rolesCsv = (roles == null) ? "" : String.join(",", roles);

            dto = UserInfoDTO.builder()
                    .userId(userId)
                    .userName(userName)
                    .roles(rolesCsv)
                    .build();
        }

        log.info("{}.loginInfo End!", getClass().getName());

        return ResponseEntity.ok(
                CommonResponse.of(HttpStatus.OK, HttpStatus.OK.series().name(), dto)
        );
    }

    // POST /login/v1/tokenInfo : 로그인 토큰(Access Token) 남은 시간 (초)
    //
    // 토큰은 HttpOnly 쿠키라서 브라우저 JS가 직접 못 읽는다 (해킹 스크립트도 못 읽게 하려고 일부러 막은 것)
    // 그래서 서버가 토큰 안의 만료 시각(exp)을 보고 "몇 초 남았는지"만 알려준다.
    // 남은 초를 서버가 계산하니까 내 PC 시계가 틀려도 정확하다.
    @PostMapping("tokenInfo")
    public ResponseEntity<CommonResponse<Map<String, Long>>> tokenInfo(
            @AuthenticationPrincipal Jwt jwt) {

        long remainSec = 0;   // 로그인 안 했으면 0

        if (jwt != null && jwt.getExpiresAt() != null) {
            remainSec = Math.max(0, Duration.between(Instant.now(), jwt.getExpiresAt()).getSeconds());
        }

        return ResponseEntity.ok(
                CommonResponse.of(HttpStatus.OK, HttpStatus.OK.series().name(),
                        Map.of("remainSec", remainSec))
        );
    }
}
