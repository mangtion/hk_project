package com.hkteam2.stocknews.user;

import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;

/** users 테이블. SQL은 resources/mapper/user/UserMapper.xml */
@Mapper
public interface UserMapper {

    boolean existsByLoginId(String loginId);

    /** 저장 후 user.userId에 DB가 만든 번호가 채워짐 */
    void insert(User user);

    /** 없으면 Optional.empty() */
    Optional<User> findByLoginId(String loginId);

    Optional<User> findById(Long userId);

    int countWatchlist(Long userId);

    int countPosts(Long userId);

    int countComments(Long userId);

    // 회원탈퇴 (11/18). 순서대로 지움: 내 공감·댓글 → 내 글(남이 단 댓글·공감은 CASCADE) → 관심 종목 → 회원(연결 신고는 CASCADE)
    void deleteLikesByUser(Long userId);

    void deleteCommentsByUser(Long userId);

    void deletePostsByUser(Long userId);

    void deleteWatchlistByUser(Long userId);

    void deleteById(Long userId);
}
