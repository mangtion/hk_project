// 내 정보 화면 (2026-11-18): 계정·활동 수 → 바로 가기 → 비밀번호 바꾸기 → 확인 질문 → 회원탈퇴
// 비밀번호 바꾸기·확인 질문은 2026-11-19 팀 main 의 계정 관리 API 를 가져와 붙임 (기존 칸은 그대로)
// 머리의 'OOO님'을 누르면 열림 (/?view=me). 왼쪽 메뉴는 그대로 둠
// 탈퇴: 지울 것을 먼저 알리고, 비밀번호 + '되돌릴 수 없음' 확인을 받은 뒤에만 버튼이 켜짐
import { useState } from 'react';
import { authApi } from '../../api';
import { useApi } from '../../hooks/useApi';

// 서버 오류 코드 → 화면 문구 (비밀번호·답 확인이 있는 칸이 같이 씀)
const accountError = (err, fallback) =>
  err?.code === 'WRONG_PASSWORD'
    ? '비밀번호가 맞지 않아요. 다시 입력해 주세요.'
    : err?.status === 429
      ? '여러 번 틀려 잠시 막혔어요. 시간이 지난 뒤 다시 시도해 주세요.'
      : err?.status === 400 && err.message
        ? err.message
        : fallback;

/** 비밀번호 바꾸기: 지금 비밀번호 + 새 비밀번호 두 번 */
function ChangePasswordForm() {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ error: '', done: '' });
  const field = (key, label, autoComplete) => ({
    type: 'password',
    className: 'watch-inline-input',
    placeholder: label,
    'aria-label': label,
    autoComplete,
    value: form[key],
    onChange: (e) => setForm({ ...form, [key]: e.target.value }),
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    // 서버(AccountRequests.ChangePassword)와 같은 규칙
    if (form.next.length < 8 || form.next.length > 64) return setMsg({ error: '새 비밀번호는 8~64자예요.', done: '' });
    if (form.next !== form.confirm) return setMsg({ error: '새 비밀번호 확인이 일치하지 않아요.', done: '' });
    setBusy(true);
    try {
      await authApi.changePassword(form.current, form.next);
      setForm({ current: '', next: '', confirm: '' });
      setMsg({ error: '', done: '비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 쓰세요.' });
    } catch (err) {
      setMsg({ error: accountError(err, '비밀번호를 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요.'), done: '' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="content-card" aria-labelledby="mypage-password">
      <div className="card-header">
        <h2 id="mypage-password" className="card-title">비밀번호 바꾸기</h2>
      </div>
      {msg.error && <div className="sns-warning-inline" role="alert">{msg.error}</div>}
      {msg.done && <p className="mypage-note" role="status">{msg.done}</p>}
      <form className="mypage-withdraw-form" onSubmit={handleSubmit}>
        <input {...field('current', '지금 비밀번호', 'current-password')} />
        <input {...field('next', '새 비밀번호 (8~64자)', 'new-password')} />
        <input {...field('confirm', '새 비밀번호 확인', 'new-password')} />
        <button type="submit" className="btn-primary" disabled={!form.current || !form.next || !form.confirm || busy}>
          {busy ? '바꾸는 중…' : '비밀번호 바꾸기'}
        </button>
      </form>
    </section>
  );
}

/** 확인 질문: 비밀번호·아이디를 잊었을 때 쓸 질문과 답 (답은 서버에 원문으로 남지 않음) */
function RecoveryForm({ current, onSaved }) {
  const questions = useApi((signal) => authApi.recoveryQuestions({ signal }), []);
  const [form, setForm] = useState({ question: '', answer: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ error: '', done: '' });
  const question = form.question || current?.code || '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await authApi.setRecovery(form.password, question, form.answer);
      setForm({ question: '', answer: '', password: '' });
      setMsg({ error: '', done: '확인 질문을 저장했어요.' });
      onSaved();
    } catch (err) {
      setMsg({ error: accountError(err, '확인 질문을 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'), done: '' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="content-card" aria-labelledby="mypage-recovery">
      <div className="card-header">
        <h2 id="mypage-recovery" className="card-title">확인 질문</h2>
      </div>
      <p className="mypage-note">
        {current
          ? `지금 질문은 「${current.text}」예요. 비밀번호·아이디를 잊었을 때 로그인 창에서 이 답으로 찾을 수 있어요.`
          : '아직 정하지 않았어요. 정해 두면 비밀번호·아이디를 잊었을 때 로그인 창에서 찾을 수 있어요.'}
      </p>
      {msg.error && <div className="sns-warning-inline" role="alert">{msg.error}</div>}
      {msg.done && <p className="mypage-note" role="status">{msg.done}</p>}
      <form className="mypage-withdraw-form" onSubmit={handleSubmit}>
        <select
          className="watch-inline-input"
          aria-label="확인 질문"
          value={question}
          onChange={(e) => setForm({ ...form, question: e.target.value })}
        >
          <option value="">질문을 고르세요</option>
          {(questions.data || []).map((q) => (
            <option key={q.code} value={q.code}>{q.text}</option>
          ))}
        </select>
        <input
          type="text"
          className="watch-inline-input"
          placeholder="답 (50자 이하, 띄어쓰기·대소문자는 가리지 않음)"
          aria-label="확인 질문의 답"
          maxLength={50}
          autoComplete="off"
          value={form.answer}
          onChange={(e) => setForm({ ...form, answer: e.target.value })}
        />
        <input
          type="password"
          className="watch-inline-input"
          placeholder="지금 비밀번호"
          aria-label="비밀번호 확인"
          autoComplete="current-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
        <button type="submit" className="btn-primary" disabled={!question || !form.answer.trim() || !form.password || busy}>
          {busy ? '저장하는 중…' : current ? '질문 바꾸기' : '질문 정하기'}
        </button>
      </form>
    </section>
  );
}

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
            ? '비밀번호를 여러 번 틀려 잠시 막혔어요. 시간이 지난 뒤 다시 시도해 주세요.'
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
                <dd className="num">{d?.createdAt ? d.createdAt.slice(0, 10) : '-'}</dd>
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

      <ChangePasswordForm />
      <RecoveryForm current={d?.recoveryQuestion} onSaved={me.reload} />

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
