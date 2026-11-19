// 내 정보 화면 (2026-11-18): 계정·활동 수 → 바로 가기 → 회원탈퇴
// 머리의 'OOO님'을 누르면 열림 (/?view=me). 왼쪽 메뉴는 그대로 둠
// 탈퇴: 지울 것을 먼저 알리고, 비밀번호 + '되돌릴 수 없음' 확인을 받은 뒤에만 버튼이 켜짐
import { useState } from 'react';
import { authApi } from '../../api';
import { useApi } from '../../hooks/useApi';
import { formatDateTime } from './utils';

export function MyPageView({ user, onLogin, onLogout, onWithdrawn, onGoWatchlist }) {
  const me = useApi((signal) => authApi.me({ signal }), [user?.username], { enabled: Boolean(user) });
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!user) {
    return (
      <div className="wrapper mypage">
        <div className="content-card">
          <div className="empty-state">
            <div className="empty-title">로그인이 필요해요</div>
            <div className="empty-sub">내 정보는 로그인한 뒤에 볼 수 있어요.</div>
            <button type="button" className="btn-primary" style={{ marginTop: '10px' }} onClick={onLogin}>
              로그인
            </button>
          </div>
        </div>
      </div>
    );
  }

  const d = me.data;
  const stats = [
    ['관심 종목', d?.watchlistCount],
    ['쓴 글', d?.postCount],
    ['쓴 댓글', d?.commentCount],
  ];

  const handleWithdraw = async (e) => {
    e.preventDefault();
    if (!password || !agreed || busy) return;
    setBusy(true);
    setError('');
    try {
      await authApi.withdraw(password);
      onWithdrawn();
    } catch (err) {
      setError(
        err?.code === 'WRONG_PASSWORD'
          ? '비밀번호가 맞지 않아요. 다시 입력해 주세요.'
          : err?.status === 429
            ? '비밀번호를 여러 번 틀렸어요. 1분 뒤에 다시 시도해 주세요.'
            : '탈퇴하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
      );
      setBusy(false);
    }
  };

  return (
    <div className="wrapper mypage">
      <section className="content-card" aria-labelledby="mypage-account">
        <div className="card-header">
          <h2 id="mypage-account" className="card-title">내 정보</h2>
        </div>
        {me.error && !d ? (
          <div className="empty-state" role="alert">
            <div className="empty-sub">내 정보를 불러오지 못했어요.</div>
            <button type="button" className="more-link2 reset-btn" style={{ marginTop: '8px' }} onClick={me.reload}>
              다시 시도
            </button>
          </div>
        ) : (
          <>
            <dl className="mypage-account">
              <div>
                <dt>아이디</dt>
                <dd>{d?.loginId || user.username}</dd>
              </div>
              <div>
                <dt>가입일</dt>
                <dd className="num">{d?.createdAt ? formatDateTime(d.createdAt).slice(0, 10) : '-'}</dd>
              </div>
            </dl>
            <ul className="mypage-stats" aria-label="내 활동">
              {stats.map(([label, n]) => (
                <li key={label}>
                  <span className="mypage-stat-n num">{n ?? '-'}</span>
                  <span className="mypage-stat-k">{label}</span>
                </li>
              ))}
            </ul>
            <div className="mypage-actions">
              <button type="button" className="btn-outline" onClick={onGoWatchlist}>
                관심 종목 보기
              </button>
              <button type="button" className="btn-outline" onClick={onLogout}>
                로그아웃
              </button>
            </div>
          </>
        )}
      </section>

      <section className="content-card mypage-danger" aria-labelledby="mypage-withdraw">
        <div className="card-header">
          <h2 id="mypage-withdraw" className="card-title">회원탈퇴</h2>
        </div>
        <p className="mypage-note">
          탈퇴하면 계정과 함께 관심 종목, 종목 토론에 쓴 글·댓글, 누른 공감, 연결 오류 신고가 모두 지워지고 되돌릴 수 없어요.
          내 글에 다른 사람이 단 댓글도 함께 지워져요.
        </p>
        {error && (
          <div className="sns-warning-inline" role="alert">
            {error}
          </div>
        )}
        <form className="mypage-withdraw-form" onSubmit={handleWithdraw}>
          <input
            type="password"
            className="watch-inline-input"
            placeholder="지금 비밀번호"
            aria-label="비밀번호 확인"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <label className="mypage-check">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            되돌릴 수 없다는 것을 확인했어요
          </label>
          <button type="submit" className="mypage-withdraw-btn" disabled={!password || !agreed || busy}>
            {busy ? '탈퇴하는 중…' : '회원탈퇴'}
          </button>
        </form>
      </section>
    </div>
  );
}
