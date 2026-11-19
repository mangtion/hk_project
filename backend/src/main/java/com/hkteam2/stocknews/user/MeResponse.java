package com.hkteam2.stocknews.user;

import java.time.OffsetDateTime;

/**
 * 현재 로그인한 회원 정보. 11/18 내 정보 화면용으로 DB 에서 다시 읽음
 * createdAt: 가입 시각, watchlistCount·postCount·commentCount: 관심 종목·쓴 글·쓴 댓글 수
 */
public record MeResponse(Long userId, String loginId, String role, OffsetDateTime createdAt,
                         int watchlistCount, int postCount, int commentCount) {
}
