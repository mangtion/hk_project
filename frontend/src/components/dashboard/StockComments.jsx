// V7 대시보드에서 나눈 파일 (2026-11-11). 동작은 나누기 전과 같음
import { useState, useMemo, useEffect } from 'react';
import { COMMENT_TAGS, COMMENT_MAX_LENGTH } from './constants';
import { formatDateTime, parseComment } from './utils';
import { PostReplies } from './PostReplies';

// 실시간 종목 토론장 컴포넌트
export function StockComments({
  stock,
  comments,
  user,
  tabKey,
  compact = false,
  onAdd,
  onDelete,
  onToggleLike,
  onRequireLogin,
}) {
  const resolvedDefaultTag = tabKey === 'mention' ? 'mention' : 'news';

  const [draft, setDraft] = useState('');
  const [selectedTag, setSelectedTag] = useState(resolvedDefaultTag);
  const [filterMode, setFilterMode] = useState('all');
  const [sortMode, setSortMode] = useState('latest');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setSelectedTag(resolvedDefaultTag);
  }, [resolvedDefaultTag, stock?.code]);

  const currentTag = COMMENT_TAGS[selectedTag] || COMMENT_TAGS.news;
  const prefix = `[${currentTag.label}] `;

  const parsedComments = useMemo(
    () => comments.map((c) => ({ ...c, ...parseComment(c.content) })),
    [comments]
  );

  const visibleComments = useMemo(() => {
    const filtered =
      filterMode === 'all'
        ? parsedComments
        : parsedComments.filter((c) => c.tagKey === filterMode);
    return [...filtered].sort((a, b) => {
      if (sortMode === 'likes') {
        if ((b.likes || 0) !== (a.likes || 0)) return (b.likes || 0) - (a.likes || 0);
      }
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  }, [parsedComments, filterMode, sortMode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (!user) {
      onRequireLogin('종목토론 의견 작성은 로그인이 필요합니다.');
      return;
    }
    const text = draft.trim();
    if (!text) return;
    // 등록이 끝난 뒤에만 입력칸을 비움 (실패하면 쓰던 글을 남김), 등록 중에는 두 번 못 누름
    setSending(true);
    try {
      if ((await onAdd(`${prefix}${text}`)) !== false) setDraft('');
    } finally {
      setSending(false);
    }
  };

  if (!stock) return null;

  return (
    <div className={compact ? 'comments-embedded' : 'content-card comments-section'}>
      <div className="card-header comments-header">
        <div className="comments-title-group">
          <div className="card-title">
            {stock.name} 종목 토론{' '}
            <span className="count-badge num">
              {visibleComments.length}
              {filterMode !== 'all' && ` / ${parsedComments.length}`}
            </span>
          </div>
          {!compact && (
            <span className="card-caption">
              뉴스·공시·언급량 탭에서 함께 보는 종목 의견입니다
            </span>
          )}
        </div>

        <div className="comments-controls">
          <div className="segmented" role="group" aria-label="의견 말머리 필터">
            {[
              { key: 'all', label: '전체 의견' },
              { key: 'news', label: '뉴스' },
              { key: 'mention', label: '언급량' },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                className={filterMode === f.key ? 'active' : ''}
                onClick={() => setFilterMode(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="segmented" role="group" aria-label="의견 정렬 기준">
            <button
              type="button"
              className={sortMode === 'latest' ? 'active' : ''}
              onClick={() => setSortMode('latest')}
            >
              최신순
            </button>
            <button
              type="button"
              className={sortMode === 'likes' ? 'active' : ''}
              onClick={() => setSortMode('likes')}
            >
              공감순
            </button>
          </div>
        </div>
      </div>

      <form className="comment-form" onSubmit={handleSubmit}>
        <textarea
          className="comment-input"
          rows={compact ? 2 : 3}
          maxLength={COMMENT_MAX_LENGTH - prefix.length}
          placeholder={
            user
              ? `${stock.name}에 대한 의견을 남겨 주세요 (현재 글 기준 [${currentTag.label}] 말머리 자동 부착)`
              : '로그인 후 종목토론 의견을 작성할 수 있습니다.'
          }
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className="comment-form-footer">
          <div className="comment-tag-selector">
            <span className="stock-meta">말머리 선택:</span>
            {[
              { key: 'news', label: '뉴스' },
              { key: 'mention', label: '언급량' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                className={`more-link2 ${selectedTag === t.key ? 'active' : ''}`}
                onClick={() => setSelectedTag(t.key)}
              >
                [{t.label}]
              </button>
            ))}
            <span className="stock-meta num">
              {draft.length + prefix.length}/{COMMENT_MAX_LENGTH}
            </span>
          </div>
          <button type="submit" className="btn-primary" disabled={sending}>
            {!user ? '로그인 후 작성' : sending ? '등록 중…' : '의견 등록'}
          </button>
        </div>
      </form>

      {visibleComments.length === 0 ? (
        <div className="empty-text">
          {filterMode !== 'all'
            ? '선택한 말머리 필터에 해당하는 의견이 아직 없습니다.'
            : '아직 등록된 종목 의견이 없습니다. 첫 의견을 남겨보세요!'}
        </div>
      ) : (
        <ul className="comment-list">
          {visibleComments.map((c) => {
            const cid = c.commentId ?? c.id;
            return (
              <li key={cid} className="comment-item">
                <div className="comment-meta">
                  {c.tagKey && COMMENT_TAGS[c.tagKey] && (
                    <span className={`comment-tag ${COMMENT_TAGS[c.tagKey].className}`}>
                      {COMMENT_TAGS[c.tagKey].label}
                    </span>
                  )}
                  <strong>{c.author}</strong>
                  <span className="num">{formatDateTime(c.createdAt)}</span>

                  <div className="comment-actions">
                    <button
                      type="button"
                      className={`like-btn ${c.likedByMe ? 'active' : ''} num`}
                      onClick={() => onToggleLike(cid)}
                      aria-label={`댓글 공감 ${c.likes || 0}개`}
                    >
                      공감 {c.likes || 0}
                    </button>
                    {user?.username === c.author && (
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => window.confirm('이 의견을 지울까요? 지우면 되돌릴 수 없습니다.') && onDelete(cid)}
                        aria-label="내 댓글 삭제"
                      >
                        삭제
                      </button>
                    )}
                  </div>
                </div>
                <p className="comment-content">{c.text}</p>
                <PostReplies postId={cid} count={c.replies} user={user} onRequireLogin={onRequireLogin} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
