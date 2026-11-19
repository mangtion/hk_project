// 홈 '오늘 한눈에' 카드 (2026-11-18, 팀원 test/fe-ours 의 HomeKpi·TopicBubbles·StoryBoard 를 이 앱 모양으로 옮김)
// 위: 오늘 숫자 (기사·공시 수, 긍정·중립·부정 비율) / 아래: 탭 하나 — 주제 · 많이 보도된 소식 (11/18 단어 구름은 뺌)
// 재료는 오늘 글 전부(GET /api/articles?period=today). 3분마다 다시 받음. 받은 범위가 전체가 아니면 그렇다고 밝힘
import { useMemo, useState } from 'react';
import { useApi } from '../../hooks/useApi';
import { AiNote } from './Badges';
import { groupStories, loadTodayFeed, mainOf, relativeTime, sentimentCounts, storyLean, topicRows } from './insights';

const TABS = [
  ['topics', '주제'],
  ['stories', '많이 보도된 소식'],
];
const LEAN_TEXT = { pos: '긍정', neg: '부정', mixed: '긍정·부정 함께' };

function Topics({ rows, onPick, onOpenArticle }) {
  const [sel, setSel] = useState(null);
  const cur = rows.find((r) => r.label === sel) || rows[0];
  const max = Math.max(1, ...rows.map((r) => r.size));
  const tops = cur ? [...cur.stories].sort((a, b) => b.size - a.size).slice(0, 3) : [];
  return (
    <div className="ov-topics">
      <ul className="ov-topic-bars" aria-label="오늘 기사가 많이 다룬 주제">
        {rows.map((r) => (
          <li key={r.label}>
            <button type="button" className={cur?.label === r.label ? 'active' : ''} aria-pressed={cur?.label === r.label} onClick={() => setSel(r.label)}>
              <span className="ov-topic-name">{r.label}</span>
              <span className="ov-topic-track" aria-hidden="true">
                <i style={{ width: `${(r.size / max) * 100}%` }} />
              </span>
              <span className="ov-topic-n num">{r.size}건</span>
            </button>
          </li>
        ))}
      </ul>
      {cur && (
        <div className="ov-topic-detail" aria-live="polite">
          <p className="ov-topic-head">
            <strong>{cur.label}</strong> 기사 <strong className="num">{cur.size}</strong>건
          </p>
          <p className="ov-muted">제목·요약에 ‘{cur.words.slice(0, 4).join('·')}’ 같은 말이 나온 기사예요 (AI 판단 아님)</p>
          <ul className="ov-topic-list">
            {tops.map((st) => {
              const main = mainOf(st.lead);
              return (
                <li key={st.lead.id}>
                  <button type="button" className="ov-link" onClick={() => onOpenArticle(st.lead.id)}>
                    {st.lead.title}
                  </button>
                  <span className="ov-muted num">
                    {main ? `${main.name} · ` : ''}
                    {st.size > 1 ? `같은 소식 ${st.size}건 · ` : ''}
                    {relativeTime(st.lead.publishedAtIso)}
                  </span>
                </li>
              );
            })}
          </ul>
          <button type="button" className="more-link" onClick={() => onPick(cur.words[0])}>
            ‘{cur.label}’ 기사 목록에서 보기
          </button>
        </div>
      )}
    </div>
  );
}

function Stories({ stories, onOpenArticle, onSelectStock }) {
  const max = Math.max(1, ...stories.map((s) => s.size));
  return (
    <ol className="ov-stories">
      {stories.map((st, i) => {
        const a = st.lead;
        const main = mainOf(a);
        // 주가 움직임 뒤 기사엔 긍정·부정을 붙이지 않음 (목록 배지와 같은 규칙)
        const lean = a.priceMoveTitle ? null : storyLean(st);
        const sum = ([a, ...st.others].find((x) => x.hasSummary)?.summary || []).join(' ');
        const latest = [a, ...st.others].map((x) => x.publishedAtIso).filter(Boolean).sort().pop();
        return (
          <li key={a.id} className={`ov-story ${lean || 'none'}`}>
            <span className="ov-story-rank num">{i + 1}</span>
            <div className="ov-story-body">
              <div className="ov-story-top">
                {main && (
                  <button type="button" className="matched-stock-tag" onClick={() => onSelectStock(main.code)}>
                    #{main.name}
                  </button>
                )}
                {lean && <span className={`ov-lean ${lean}`}>{LEAN_TEXT[lean]}</span>}
              </div>
              <button type="button" className="ov-story-title" onClick={() => onOpenArticle(a.id)}>
                {a.title}
              </button>
              {sum && <p className="ov-story-sum">{sum}</p>}
              <div className="ov-story-foot num">
                <span className="ov-story-bar" aria-hidden="true">
                  <i style={{ width: `${(st.size / max) * 100}%` }} />
                </span>
                <span>
                  같은 소식 {st.size}건{st.pressCount > 1 ? ` · 언론 ${st.pressCount}곳` : ''}
                  {latest ? ` · 최근 ${relativeTime(latest)}` : ''}
                </span>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function TodayOverview({ onSearchWord, onOpenArticle, onSelectStock }) {
  const feed = useApi((signal) => loadTodayFeed(signal), [], { refreshMs: 180_000 });
  const [tab, setTab] = useState('topics');
  const items = useMemo(() => feed.data?.items || [], [feed.data]);
  const news = useMemo(() => items.filter((a) => !a.isDisclosure), [items]);
  const disclosureCount = items.length - news.length;
  const stories = useMemo(() => groupStories(news), [news]);
  const ranked = useMemo(() => [...stories].sort((a, b) => b.size - a.size).slice(0, 6), [stories]); // 두 칸 × 3줄
  // 주제는 많은 6개만 (13줄이 다 나오면 왼쪽만 길어지고 오른쪽 설명이 위로 쏠렸음, 11/18)
  const topics = useMemo(() => topicRows(stories).slice(0, 6), [stories]);
  const c = sentimentCounts(news);
  const read = c.pos + c.neu + c.neg;
  const pct = (n) => (read ? Math.round((n / read) * 100) : 0);
  const newsShare = items.length ? (news.length / items.length) * 100 : 0;

  if (feed.error && !feed.data) return null; // 홈의 다른 칸이 이미 오류를 알림. 여기서 같은 오류를 또 띄우지 않음
  if (!feed.data) {
    return (
      <div className="content-card today-overview" aria-busy="true">
        <div className="skeleton-line skeleton-title" />
        <div className="skeleton-line skeleton-tags" />
      </div>
    );
  }
  if (!items.length) return null; // 오늘 글이 아직 없으면(이른 아침·주말) 빈 카드 대신 숨김

  return (
    <section className="content-card today-overview" aria-label="오늘 한눈에">
      <div className="card-header">
        <div className="card-title">오늘 한눈에</div>
        <span className="card-caption num">
          {feed.data.complete ? '오늘 0시부터 받은 글 전부' : `최근 ${items.length.toLocaleString('ko-KR')}건 기준 (전체 ${feed.data.total.toLocaleString('ko-KR')}건)`}
        </span>
      </div>

      <div className="ov-kpi">
        <div className="ov-kpi-count">
          <span className="ov-kpi-k">오늘 들어온 뉴스·공시</span>
          <p className="ov-kpi-num num">
            {items.length.toLocaleString('ko-KR')}
            <small>건</small>
          </p>
          <div className="ov-split" role="img" aria-label={`뉴스 ${news.length}건, 공시 ${disclosureCount}건`}>
            <i className="news" style={{ width: `${newsShare}%` }} />
            <i className="disc" style={{ width: `${100 - newsShare}%` }} />
          </div>
          <div className="ov-split-legend num">
            <span><i className="news" />뉴스 {news.length.toLocaleString('ko-KR')}</span>
            <span><i className="disc" />공시 {disclosureCount.toLocaleString('ko-KR')}</span>
          </div>
        </div>
        <div className="ov-kpi-mood">
          <span className="ov-kpi-k">오늘 뉴스 기사 내용</span>
          <div className="ov-figs num">
            <div className="pos"><b>{pct(c.pos)}<small>%</small></b><span>긍정 기사 {c.pos}건</span></div>
            <div className="neu"><b>{pct(c.neu)}<small>%</small></b><span>중립 기사 {c.neu}건</span></div>
            <div className="neg"><b>{pct(c.neg)}<small>%</small></b><span>부정 기사 {c.neg}건</span></div>
          </div>
          <div className="ov-mood-bar" aria-hidden="true">
            {c.pos > 0 && <i className="pos" style={{ flexGrow: c.pos }} />}
            {c.neu > 0 && <i className="neu" style={{ flexGrow: c.neu }} />}
            {c.neg > 0 && <i className="neg" style={{ flexGrow: c.neg }} />}
          </div>
          <span className="ov-muted num">AI가 읽은 뉴스 {read.toLocaleString('ko-KR')}건 기준 · <AiNote /></span>
        </div>
      </div>

      <div className="segmented ov-tabs" role="tablist" aria-label="오늘 한눈에 보기 방식">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      <div className="ov-panel" role="tabpanel">
        {tab === 'topics' &&
          (topics.length ? <Topics rows={topics} onPick={onSearchWord} onOpenArticle={onOpenArticle} /> : <p className="ov-muted">아직 주제로 묶을 기사가 없어요.</p>)}
        {tab === 'stories' && <Stories stories={ranked} onOpenArticle={onOpenArticle} onSelectStock={onSelectStock} />}
      </div>
    </section>
  );
}
