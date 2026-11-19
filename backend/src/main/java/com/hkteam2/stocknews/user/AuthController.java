package com.hkteam2.stocknews.user;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.hkteam2.stocknews.common.config.OpenApiConfig;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

@Tag(name = "회원", description = "회원가입·로그인·내 정보·회원탈퇴")
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserService userService;

    public AuthController(UserService userService) {
        this.userService = userService;
    }

    @Operation(summary = "회원가입", description = "아이디가 이미 있으면 409 DUPLICATE_LOGIN_ID, 규칙에 어긋나면 400 INVALID_REQUEST")
    @PostMapping("/signup")
    @ResponseStatus(HttpStatus.CREATED)
    public SignupResponse signup(@Valid @RequestBody SignupRequest request) {
        return userService.signup(request);
    }

    @Operation(summary = "로그인", description = "성공하면 JWT를 발급합니다. 아이디나 비밀번호가 틀리면 401 INVALID_CREDENTIALS. "
            + "같은 아이디·같은 곳에서 10분 안에 5번 틀리면 1분 동안 429 TOO_MANY_LOGIN_ATTEMPTS")
    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        // 접속한 사람의 IP. 화면은 nginx(frontend 컨테이너)를 거쳐 오므로, 내부망에서 온 요청일 때만 Tomcat 이 X-Forwarded-For 를 읽어 바꿔 줌
        // (application.yml server.forward-headers-strategy). 밖에서 바로 온 요청의 X-Forwarded-For 는 믿지 않음 (2026-11-16)
        return userService.login(request, http.getRemoteAddr());
    }

    /** Security가 토큰 검사를 통과시킨 경우에만 들어옴. jwt = 검사가 끝난 토큰 내용 */
    @Operation(summary = "내 정보", description = "가입 시각과 관심 종목·글·댓글 수도 줌. 토큰이 없거나 만료·위조되면 401 UNAUTHORIZED",
            security = @SecurityRequirement(name = OpenApiConfig.BEARER_AUTH))
    @GetMapping("/me")
    public MeResponse me(@AuthenticationPrincipal Jwt jwt) {
        return userService.me(Long.valueOf(jwt.getSubject()));
    }

    @Operation(summary = "회원탈퇴", description = "비밀번호를 한 번 더 받아 확인한 뒤 회원과 관심 종목·글·댓글·공감을 모두 지움 (되돌릴 수 없음). "
            + "비밀번호가 틀리면 400 WRONG_PASSWORD, 여러 번 틀리면 429 TOO_MANY_LOGIN_ATTEMPTS",
            security = @SecurityRequirement(name = OpenApiConfig.BEARER_AUTH))
    @DeleteMapping("/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void withdraw(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody WithdrawRequest request, HttpServletRequest http) {
        userService.withdraw(Long.valueOf(jwt.getSubject()), request.password(), http.getRemoteAddr());
    }
}
