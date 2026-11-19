// 오늘 한눈에·종목 보조 정보에 쓰는 계산 (2026-11-18, 팀원 test/fe-ours 의 lib/todayFeed·stories·digest·buzz 를 옮김)
// 화면 말은 이 앱 기준(긍정·부정·중립)으로 맞춤. 판단은 지어내지 않고 서버 값만 셈
import { articleApi } from '../../api';
import { toUiArticle } from '../../api/adapters';

// ---- 오늘 글 전부 (GET /api/articles?period=today 를 100건씩, 최대 10쪽) ----
const SIZE = 100;
const MAX_PAGES = 10;

export async function loadTodayFeed(signal) {
  const first = await articleApi.list({ period: 'today', size: SIZE, page: 1 }, { signal });
  const total = first?.totalCount ?? 0;
  const pages = Math.min(MAX_PAGES, Math.ceil(total / SIZE));
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) => articleApi.list({ period: 'today', size: SIZE, page: i + 2 }, { signal }))
  );
  // 받는 사이 새 글이 들어오면 쪽이 밀려 같은 글이 두 번 올 수 있음 → id 로 한 번만
  const seen = new Set();
  const items = [first, ...rest]
    .flatMap((res) => (res?.items || []).map(toUiArticle))
    .filter((a) => (seen.has(a.id) ? false : seen.add(a.id)));
  return { items, total, complete: items.length >= total };
}

// ---- 같은 소식 묶기: 주인공 종목 + 묶음 크기 + 첫 보도 언론사가 같고 24시간 안 ----
const DAY_MS = 24 * 3600 * 1000;
export const mainOf = (a) => a.relatedStocks?.find((s) => s.role === 'MAIN') || a.relatedStocks?.[0];

function storyKey(a) {
  const main = mainOf(a);
  if (!main || !(main.sameNewsCount >= 2)) return null;
  return `${main.code}:${main.sameNewsCount}:${main.firstReportPress}`;
}

/** [{ lead, others, size(받은 목록 안 기사 수), pressCount }] — 목록에서 처음 나온 순서 */
export function groupStories(articles) {
  const out = [];
  const open = new Map();
  for (const a of articles || []) {
    const key = storyKey(a);
    const prev = key ? open.get(key) : null;
    const t = new Date(a.publishedAtIso || 0).getTime();
    if (prev && Math.abs(new Date(prev.lead.publishedAtIso || 0).getTime() - t) <= DAY_MS) {
      if (a.firstReport && !prev.lead.firstReport) {
        prev.others.unshift(prev.lead);
        prev.lead = a;
      } else {
        prev.others.push(a);
      }
      continue;
    }
    const story = { lead: a, others: [] };
    if (key) open.set(key, story);
    out.push(story);
  }
  for (const st of out) {
    const all = [st.lead, ...st.others];
    st.size = all.length;
    st.pressCount = new Set(all.map((x) => x.press).filter(Boolean)).size;
  }
  return out;
}

/** 판단 수 { pos, neu, neg } (주인공 종목 기준, 제목만 연결·요약 전 공시 제외) */
export function sentimentCounts(articles) {
  const c = { pos: 0, neu: 0, neg: 0 };
  for (const a of articles) {
    if (a.titleOnly || a.disclosurePending) continue;
    const v = mainOf(a)?.sentiment;
    if (v === 'POSITIVE') c.pos += 1;
    else if (v === 'NEGATIVE') c.neg += 1;
    else if (v === 'NEUTRAL') c.neu += 1;
  }
  return c;
}

/** 소식 묶음 한마디: 'pos' | 'neg' | 'mixed' | null (긍정·부정 판단이 없으면 null) */
export function storyLean(story) {
  const c = sentimentCounts([story.lead, ...story.others]);
  if (!c.pos && !c.neg) return null;
  return c.pos && c.neg ? 'mixed' : c.pos ? 'pos' : 'neg';
}

// ---- 주제 (글자 맞추기라 '많이 나온 주제' 정도의 뜻, AI 판단 아님) ----
export const TOPICS = [
  { label: '실적', words: ['실적', '영업이익', '매출', '순이익', '어닝'] },
  { label: '수주·계약', words: ['수주', '공급계약', '단일판매', '납품', '계약 체결'] },
  { label: '배당', words: ['배당'] },
  { label: '자사주', words: ['자사주', '자기주식'] },
  { label: '증자', words: ['유상증자', '무상증자'] },
  { label: '인수·합병', words: ['인수', '합병', 'M&A', '공개매수'] },
  { label: '신약·임상', words: ['신약', '임상', '품목허가'] },
  { label: '소송·제재', words: ['소송', '제재', '과징금', '압수수색', '검찰'] },
  { label: '투자·증설', words: ['증설', '설비투자', '신규 투자', '공장'] },
  { label: '증권사 의견', words: ['목표가', '목표주가', '투자의견'] },
  { label: '외국인·기관', words: ['외국인', '기관', '순매수', '순매도'] },
  { label: '신제품', words: ['출시', '신제품', '선보'] },
  { label: '주가 급변', words: ['급등', '급락', '상한가', '하한가', '신고가', '신저가'] },
];

const storyText = (st) => [st.lead, ...st.others].map((a) => `${a.title} ${(a.summary || []).join(' ')}`).join(' ');

/** [{ label, words, size(기사 수), stories }] 기사 많은 순. 공시는 뺌 */
export function topicRows(stories) {
  return TOPICS.map((t) => {
    const hit = stories.filter((st) => !st.lead.isDisclosure && t.words.some((w) => storyText(st).includes(w)));
    return { ...t, stories: hit, size: hit.reduce((s, st) => s + st.size, 0) };
  })
    .filter((r) => r.size > 0)
    .sort((a, b) => b.size - a.size);
}

// ---- 평소 대비 보도량: 오늘 ÷ 최근 하루 평균(오늘 제외, 평일은 평일끼리). 1.5배 미만이면 null ----
export function buzzOf(mentions) {
  const items = mentions?.items || [];
  if (items.length < 2) return null;
  const today = items[items.length - 1].totalCount;
  const dow = (it) => new Date(`${String(it.time).slice(0, 10)}T12:00:00Z`).getUTCDay();
  const weekday = (it) => dow(it) >= 1 && dow(it) <= 5;
  const before = items.slice(0, -1);
  const sameKind = before.filter((it) => weekday(it) === weekday(items[items.length - 1]));
  const past = sameKind.length >= 2 ? sameKind : before;
  const avg = past.reduce((s, p) => s + p.totalCount, 0) / past.length;
  if (today <= 0) return null;
  if (avg < 1) return today >= 3 ? { ratio: null, text: '평소엔 거의 없던 보도' } : null;
  const ratio = today / avg;
  // 오늘은 하루가 덜 끝나 낮은 배수는 '평소보다 적음'으로 잘못 읽힘 → 눈에 띄게 많을 때만
  return ratio < 1.5 ? null : { ratio, text: `평소의 ${ratio.toFixed(1)}배` };
}
export const BUZZ_TIP = '오늘 이 종목 기사 수를 최근 일주일 하루 평균(평일은 평일끼리, 오늘 제외)과 비교했어요. 오늘은 지금까지 나온 기사 기준이에요.';

// ---- 상대 시각 ('3분 전') ----
export function relativeTime(iso, now = new Date()) {
  if (!iso) return '';
  const diff = (now.getTime() - new Date(iso).getTime()) / 1000;
  if (Number.isNaN(diff)) return '';
  if (diff < 60) return '방금';
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  return `${Math.floor(diff / 86400)}일 전`;
}

/** 제목 화살표(↑↓)와 AI 판단이 반대인가 — 예: "영업이익 20%↓" 인데 긍정 (둘 다 기사에 있는 내용) */
export function titleConflicts(article) {
  const t = String(article?.title || '');
  const up = /[↑▲△]/.test(t);
  const down = /[↓▼▽]/.test(t);
  if (up === down) return false;
  return (down && article.sentiment === 'POSITIVE') || (up && article.sentiment === 'NEGATIVE');
}

// ---- 공시 종류 쉬운 말 (무슨 일인지만, 좋다·나쁘다는 쓰지 않음). 이름은 백엔드 ArticleLabels.DISCLOSURE_TYPES 와 같게 ----
const GLOSSARY = {
  '해지·철회·해제': '앞서 알린 계약·결정을 없던 일로 하거나 풀었다는 알림이에요.',
  잠정실적: '결산을 다 마치기 전에 먼저 알리는 실적(매출·이익)이에요. 나중에 확정 실적과 다를 수 있어요.',
  '자기주식 취득': '회사가 자기 회사 주식을 사들이기로 했다는 알림이에요.',
  '자기주식 처분': '회사가 갖고 있던 자기 회사 주식을 팔거나 넘기기로 했다는 알림이에요.',
  '주식 소각': '회사가 자기 회사 주식 일부를 없애기로 했다는 알림이에요. 전체 주식 수가 줄어요.',
  유상증자: '회사가 새 주식을 만들어 돈을 받고 파는 거예요. 전체 주식 수가 늘어요.',
  무상증자: '회사가 새 주식을 만들어 기존 주주에게 돈을 받지 않고 나눠 주는 거예요.',
  감자: '회사가 자본금을 줄이는 거예요. 보통 주식 수를 줄이는 방식이에요.',
  공급계약: '회사가 물건이나 서비스를 팔기로 큰 계약을 맺었다는 알림이에요.',
  합병: '두 회사 이상이 하나로 합치기로 했다는 알림이에요.',
  분할: '회사를 둘 이상으로 나누기로 했다는 알림이에요.',
  '최대주주 변경': '이 회사 주식을 가장 많이 가진 주주가 바뀌었다는 알림이에요.',
  공개매수: '누군가 이 회사 주식을 정해진 값·기간에 공개적으로 사들이겠다고 알린 거예요.',
  '타법인 주식 취득·처분': '회사가 다른 회사의 주식을 사거나 팔기로 했다는 알림이에요.',
  '기업가치 제고 계획': '회사가 주주가치를 높이려는 계획(배당·자사주 등)을 알린 거예요.',
  '풍문·조회공시 답변': '소문이나 거래소의 질문에 회사가 사실인지 답한 공시예요.',
  소송: '회사가 소송을 걸었거나 소송을 당했다는 알림이에요.',
  '횡령·배임': '회사 돈이나 재산을 부당하게 쓴 혐의가 있다는 알림이에요.',
  '상장폐지·관리종목·거래정지': '거래소가 이 주식의 거래를 멈추거나 관리 대상으로 정했다는 안내예요.',
  '회생·부도': '회사가 빚을 갚지 못했거나 법원에 회생 절차를 신청했다는 알림이에요.',
  '생산중단·영업정지·중대재해': '공장·영업이 멈췄거나 중대한 사고가 있었다는 알림이에요.',
  '투자판단 관련 주요경영사항': '투자자가 알아야 할 중요한 경영 소식(임상시험 결과 등)을 알린 거예요.',
  '전환사채 등 발행': '나중에 주식으로 바꿀 수 있는 채권을 발행해 돈을 빌리기로 했다는 알림이에요.',
};
export const explainDisclosure = (type) => (type && GLOSSARY[type]) || '';

/** fetch 자체가 실패한 오류인가 (서버 꺼짐·인터넷 끊김). 서버가 답한 오류(4xx·5xx)는 아님 */
export const isNetworkError = (err) =>
  err instanceof TypeError && /^(Failed to fetch|NetworkError|Load failed)/i.test(err.message || '');
