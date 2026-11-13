// "연결이 틀렸어요" (2026-11-13). 근거 카드마다. 보낸 의견은 AI 가 정답지 후보·매칭 규칙 점검에 씀 (ai/eval/feedback.py)
// 로그인한 사람만 (아무나 쌓지 못하게). 같은 의견을 다시 눌러도 서버에 1건만 남음
import { useState } from 'react';
import { feedbackApi } from '../../api';

const KINDS = [
  { key: 'WRONG_STOCK', label: '이 종목 이야기가 아니에요' },
  { key: 'WRONG_SENTIMENT', label: '기사 내용 판단이 틀렸어요', needsSentiment: true },
];

export function LinkFeedback({ articleId, rel, user, onRequireLogin }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null); // null | 'sending' | 'sent' | 오류 문구

  const send = (kind) => {
    if (!user) {
      onRequireLogin?.('🔒 로그인하면 틀린 연결을 알려 주실 수 있어요.');
      return;
    }
    setState('sending');
    feedbackApi
      .report(articleId, rel.code, kind)
      .then(() => setState('sent'))
      .catch((err) => {
        if (err?.status === 401) {
          setState(null);
          onRequireLogin?.('🔒 로그인이 만료되었습니다. 다시 로그인해 주세요.');
          return;
        }
        setState(err?.message ? `보내지 못했습니다: ${err.message}` : '보내지 못했습니다.');
      });
  };

  if (state === 'sent') {
    return <div className="link-feedback-done">알려 주셔서 고맙습니다. 연결 규칙을 고칠 때 확인합니다.</div>;
  }
  return (
    <div className="link-feedback">
      {!open ? (
        <button type="button" className="btn-text link-feedback-open" onClick={() => setOpen(true)}>
          연결이 틀렸나요?
        </button>
      ) : (
        <>
          {KINDS.filter((k) => !k.needsSentiment || rel.sentiment).map((k) => (
            <button
              key={k.key}
              type="button"
              className="link-feedback-btn"
              disabled={state === 'sending'}
              onClick={() => send(k.key)}
            >
              {k.label}
            </button>
          ))}
          <button type="button" className="btn-text" onClick={() => setOpen(false)}>
            취소
          </button>
          {state && state !== 'sending' && <span className="link-feedback-error">{state}</span>}
        </>
      )}
    </div>
  );
}
