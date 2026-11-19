package com.hkteam2.stocknews.user;

import jakarta.validation.constraints.NotBlank;

/** 회원탈퇴: 지금 비밀번호를 한 번 더 받음 (자리를 비운 사이 남이 누르는 것을 막음) */
public record WithdrawRequest(@NotBlank String password) {
}
