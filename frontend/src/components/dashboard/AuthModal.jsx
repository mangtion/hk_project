// 로그인·회원가입 창 (2026-11-16 V8 에서 화면 파일 밖으로 뗌). 입력값은 이 창 안에만 (닫으면 비워짐)
// 2026-11-19: 팀 main 의 계정 관리를 가져와 가입 때 확인 질문(선택)과 비밀번호·아이디 찾기(mode reset·findId)를 붙임
import { useState } from 'react';
import { authApi } from '../../api';
import { useApi } from '../../hooks/useApi';
import { Modal } from './Modal';

const TITLES = { login: '로그인', signup: '회원가입', reset: '비밀번호 찾기', findId: '아이디 찾기' };

/** 비밀번호 찾기: 아이디 → 내 질문 보기 → 답 + 새 비밀번호 */
function ResetPasswordForm({ onDone, setError }) {
  const [form, setForm] = useState({ loginId: '', answer: '', newPassword: '', confirm: '' });
  const [question, setQuestion] = useState(null);
  const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }), required: true });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (!question) {
        setQuestion(await authApi.questionOf(form.loginId.trim()));
        return;
      }
      if (form.newPassword.length < 8 || form.newPassword.length > 64) return setError('새 비밀번호는 8~64자입니다.');
      if (form.newPassword !== form.confirm) return setError('새 비밀번호 확인이 일치하지 않습니다.');
      await authApi.resetPassword(form.loginId.trim(), form.answer, form.newPassword);
      onDone('비밀번호를 바꿨습니다. 새 비밀번호로 로그인해 주세요.');
    } catch (err) {
      setError(err?.status && err.message ? err.message : '비밀번호를 찾지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    }
  };

  return (
    <form className="comment-form" onSubmit={handleSubmit}>
      <input type="text" className="watch-inline-input" placeholder="아이디" aria-label="아이디" autoComplete="username"
        readOnly={Boolean(question)} {...field('loginId')} />
      {question && (
        <>
          <p className="card-caption">{question.text}</p>
          <input type="text" className="watch-inline-input" placeholder="답" aria-label="확인 질문의 답" autoComplete="off" maxLength={50} {...field('answer')} />
          <input type="password" className="watch-inline-input" placeholder="새 비밀번호 (8~64자)" aria-label="새 비밀번호" autoComplete="new-password" {...field('newPassword')} />
          <input type="password" className="watch-inline-input" placeholder="새 비밀번호 확인" aria-label="새 비밀번호 확인" autoComplete="new-password" {...field('confirm')} />
        </>
      )}
      <div className="comment-form-footer">
        <button type="submit" className="btn-primary">{question ? '새 비밀번호로 바꾸기' : '내 질문 보기'}</button>
      </div>
    </form>
  );
}

/** 아이디 찾기: 질문·답 + 비밀번호 (답만으로 찾으면 같은 답을 쓴 남의 아이디가 보일 수 있어 서버가 비밀번호도 받음) */
function FindIdForm({ questions, onFound, setError }) {
  const [form, setForm] = useState({ question: '', answer: '', password: '' });
  const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }), required: true });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await authApi.findLoginId(form.question, form.answer, form.password);
      onFound(res.loginId);
    } catch (err) {
      setError(err?.status && err.message ? err.message : '아이디를 찾지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    }
  };

  return (
    <form className="comment-form" onSubmit={handleSubmit}>
      <QuestionSelect questions={questions} {...field('question')} />
      <input type="text" className="watch-inline-input" placeholder="답" aria-label="확인 질문의 답" autoComplete="off" maxLength={50} {...field('answer')} />
      <input type="password" className="watch-inline-input" placeholder="비밀번호" aria-label="비밀번호" autoComplete="current-password" {...field('password')} />
      <div className="comment-form-footer">
        <button type="submit" className="btn-primary">아이디 찾기</button>
      </div>
    </form>
  );
}

function QuestionSelect({ questions, placeholder = '확인 질문을 고르세요', ...props }) {
  return (
    <select className="watch-inline-input" aria-label="확인 질문" {...props}>
      <option value="">{placeholder}</option>
      {(questions || []).map((q) => (
        <option key={q.code} value={q.code}>{q.text}</option>
      ))}
    </select>
  );
}

export function AuthModal({ mode, setMode, error, setError, onClose, onLoggedIn }) {
  const [form, setForm] = useState({ username: '', password: '', passwordConfirm: '', question: '', answer: '' });
  const [notice, setNotice] = useState('');
  // 가입·아이디 찾기 때만 질문 목록을 받음
  const questions = useApi((signal) => authApi.recoveryQuestions({ signal }), [], {
    enabled: mode === 'signup' || mode === 'findId',
  });
  const switchMode = (next) => {
    setMode(next);
    setError('');
    setNotice('');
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
        // 확인 질문은 선택. 고르면 답도 받아야 함 (서버도 둘 중 하나만 오면 400)
        if (Boolean(form.question) !== Boolean(form.answer.trim())) {
          setError('확인 질문을 쓰려면 질문과 답을 모두 입력해 주세요.');
          return;
        }
        await authApi.signup(id, pw, form.question || undefined, form.answer.trim() || undefined);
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
  const finding = mode === 'reset' || mode === 'findId';

  return (
    <Modal
      titleId="auth-modal-title"
      title={TITLES[mode] || '로그인'}
      closeLabel="인증 모달 닫기"
      onClose={onClose}
    >
      <div className="segmented modal-tabs" role="tablist">
        {(finding ? [['reset', '비밀번호 찾기'], ['findId', '아이디 찾기']] : [['login', '로그인'], ['signup', '회원가입']]).map(([key, label]) => (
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

      {notice && (
        <p className="card-caption" role="status">
          {notice}
        </p>
      )}

      {mode === 'reset' && (
        <ResetPasswordForm setError={setError} onDone={(text) => { switchMode('login'); setNotice(text); }} />
      )}
      {mode === 'findId' && (
        <FindIdForm
          questions={questions.data}
          setError={setError}
          onFound={(loginId) => {
            switchMode('login');
            setForm((f) => ({ ...f, username: loginId, password: '' }));
            setNotice(`아이디는 ${loginId} 입니다.`);
          }}
        />
      )}
      {finding && (
        <button type="button" className="more-link2 reset-btn" onClick={() => switchMode('login')}>
          로그인으로 돌아가기
        </button>
      )}

      {!finding && (
      <form className="comment-form" onSubmit={handleSubmit}>
        <input type="text" className="watch-inline-input" placeholder="아이디 (영문 소문자·숫자 4~20자)" aria-label="아이디" {...field('username')} />
        <input type="password" className="watch-inline-input" placeholder="비밀번호" aria-label="비밀번호" {...field('password')} />
        {mode === 'signup' && (
          <>
            <input type="password" className="watch-inline-input" placeholder="비밀번호 확인" aria-label="비밀번호 확인" {...field('passwordConfirm')} />
            <QuestionSelect
              questions={questions.data}
              placeholder="확인 질문 (선택: 비밀번호·아이디 찾기용)"
              value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
            />
            {form.question && (
              <input
                type="text"
                className="watch-inline-input"
                placeholder="답 (50자 이하)"
                aria-label="확인 질문의 답"
                autoComplete="off"
                maxLength={50}
                value={form.answer}
                onChange={(e) => setForm({ ...form, answer: e.target.value })}
              />
            )}
          </>
        )}
        <div className="comment-form-footer">
          <button type="button" className="btn-outline" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="btn-primary">
            {mode === 'login' ? '로그인' : '가입 완료 및 로그인'}
          </button>
        </div>
        {mode === 'login' && (
          <button type="button" className="more-link2 reset-btn" onClick={() => switchMode('reset')}>
            아이디·비밀번호 찾기
          </button>
        )}
      </form>
      )}
    </Modal>
  );
}
