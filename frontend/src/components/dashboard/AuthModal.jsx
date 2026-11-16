// 로그인·회원가입 창 (2026-11-16 V8 에서 화면 파일 밖으로 뗌). 입력값은 이 창 안에만 (닫으면 비워짐)
import { useState } from 'react';
import { authApi } from '../../api';
import { Modal } from './Modal';

export function AuthModal({ mode, setMode, error, setError, onClose, onLoggedIn }) {
  const [form, setForm] = useState({ username: '', password: '', passwordConfirm: '' });
  const switchMode = (next) => {
    setMode(next);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const id = form.username.trim();
    const pw = form.password;
    if (!id || !pw.trim()) {
      setError('아이디와 비밀번호를 모두 입력해 주세요.');
      return;
    }
    try {
      setError('');
      if (mode === 'signup') {
        // 서버(SignupRequest)와 같은 규칙 (2026-11-12. 전에는 3자·4자도 통과시켜 서버에서 막히면 이유를 몰랐음)
        if (!/^[a-z0-9]{4,20}$/.test(id)) {
          setError('아이디는 영문 소문자와 숫자 4~20자입니다.');
          return;
        }
        if (pw.length < 8 || pw.length > 64) {
          setError('비밀번호는 8~64자입니다.');
          return;
        }
        if (pw !== form.passwordConfirm) {
          setError('비밀번호 확인이 일치하지 않습니다.');
          return;
        }
        await authApi.signup(id, pw);
      }
      const result = await authApi.login(id, pw);
      if (!result?.accessToken) throw new Error('로그인 토큰이 발급되지 않았습니다.');
      localStorage.setItem('snm_current_user', id);
      onLoggedIn(id);
    } catch (err) {
      console.error('인증 API 오류:', err);
      // 서버가 알려 준 이유가 있으면 그대로 (예: "이미 사용 중인 아이디입니다"). 연결이 안 되면 일반 문구
      setError(
        err?.status && err.message
          ? err.message
          : mode === 'signup'
            ? '회원가입에 실패했습니다. 잠시 뒤 다시 시도해 주세요.'
            : '로그인에 실패했습니다. 아이디와 비밀번호를 확인해 주세요.'
      );
    }
  };

  const field = (key) => ({
    value: form[key],
    onChange: (e) => setForm({ ...form, [key]: e.target.value }),
    required: true,
  });

  return (
    <Modal
      titleId="auth-modal-title"
      title={mode === 'signup' ? '✨ 회원가입' : '🔐 로그인'}
      closeLabel="인증 모달 닫기"
      onClose={onClose}
    >
      <div className="segmented modal-tabs" role="tablist">
        {[['login', '로그인'], ['signup', '회원가입']].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={mode === key}
            className={mode === key ? 'active' : ''}
            onClick={() => switchMode(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="card-caption">
        대시보드 조회는 로그인 없이 가능하며, 관심종목 저장 및 종목토론 작성·공감 시 로그인이 필요합니다.
      </p>

      {error && (
        <div className="sns-warning-inline" role="alert">
          {error}
        </div>
      )}

      <form className="comment-form" onSubmit={handleSubmit}>
        <input type="text" className="watch-inline-input" placeholder="아이디 (영문 소문자·숫자 4~20자)" aria-label="아이디" {...field('username')} />
        <input type="password" className="watch-inline-input" placeholder="비밀번호" aria-label="비밀번호" {...field('password')} />
        {mode === 'signup' && (
          <input type="password" className="watch-inline-input" placeholder="비밀번호 확인" aria-label="비밀번호 확인" {...field('passwordConfirm')} />
        )}
        <div className="comment-form-footer">
          <button type="button" className="btn-outline" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="btn-primary">
            {mode === 'login' ? '로그인' : '가입 완료 및 로그인'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
