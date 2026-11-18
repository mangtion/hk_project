import { useState } from 'react';
import { boardApi } from '../../api';
import { COMMENT_MAX_LENGTH } from './constants';
import { formatDateTime } from './utils';

// 댓글도 의견과 같은 길이로 (11/18: 의견 200자인데 댓글이 500자였음)
const REPLY_MAX = COMMENT_MAX_LENGTH;

/**
 * 종목 의견 하나에 달린 댓글 (2026-11-17: 백엔드 댓글 API 를 화면에 연결). 펼칠 때 받음, 오래된 순
 * 쓰기·지우기는 로그인 필요 (지우기는 내 댓글만, 백엔드가 403 으로 한 번 더 막음)
 */
export function PostReplies({ postId, count, user, onRequireLogin }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const shown = items ? items.length : count || 0;

  const load = () =>
    boardApi
      .comments(postId)
      .then((res) => {
        setItems(res.items || []);
        setFailed(false);
      })
      .catch(() => setFailed(true));

  const toggle = () => {
    if (!open && items == null) load();
    setOpen(!open);
  };

  const submit = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    if (!user) {
      onRequireLogin('댓글 작성은 로그인이 필요합니다.');
      return;
    }
    setSending(true);
    try {
      const made = await boardApi.writeComment(postId, text);
      setItems((prev) => [...(prev || []), made]);
      setDraft('');
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  };

  const remove = (commentId) =>
    boardApi
      .removeComment(commentId)
      .then(() => setItems((prev) => prev.filter((c) => c.commentId !== commentId)))
      .catch(() => setFailed(true));

  return (
    <div className="post-replies">
      <button type="button" className="link-btn num" aria-expanded={open} onClick={toggle}>
        댓글 {shown}
      </button>
      {open && (
        <div className="reply-box">
          {failed && <p className="reply-error">댓글을 불러오거나 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.</p>}
          {items?.length === 0 && <p className="stock-meta">아직 댓글이 없습니다.</p>}
          {items?.length > 0 && (
            <ul className="reply-list">
              {items.map((c) => (
                <li key={c.commentId}>
                  <div className="comment-meta">
                    <strong>{c.authorLoginId}</strong>
                    <span className="num">{formatDateTime(c.createdAt)}</span>
                    {user?.username === c.authorLoginId && (
                      <button type="button" className="link-btn" onClick={() => window.confirm('이 댓글을 지울까요? 지우면 되돌릴 수 없습니다.') && remove(c.commentId)} aria-label="내 댓글 삭제">
                        삭제
                      </button>
                    )}
                  </div>
                  <p className="comment-content">{c.content}</p>
                </li>
              ))}
            </ul>
          )}
          <form className="reply-form" onSubmit={submit}>
            <input
              className="comment-input"
              maxLength={REPLY_MAX}
              value={draft}
              placeholder={user ? '댓글 달기' : '로그인 후 댓글을 달 수 있습니다'}
              aria-label="댓글 입력"
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" className="btn-primary" disabled={sending || !draft.trim()}>
              {sending ? '등록 중…' : '등록'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
