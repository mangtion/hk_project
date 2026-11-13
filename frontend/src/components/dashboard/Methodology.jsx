import { useEffect } from 'react';

// "이 서비스는 이렇게 판단합니다" (2026-11-13). 화면 문장을 이 파일 한 곳에 모음 → 화면을 다시 만들 때도 그대로 씀
// 숫자는 근거가 있는 것만, 근거 위치를 주석으로. 숫자를 다시 재면 여기와 ai/docs/결정사항.md 를 같이 고칠 것

// ai/docs/결정사항.md "알려진 한계"(정답지 v2.1 개발용 99건, 11/06), ai/eval/regress.py 머리말(감성 3번 범위),
// 결정사항.md "제목만 연결" 측정(금지 언론사 41건, Claude 라벨)
const ACCURACY = [
  { item: '맞게 연결한 비율 (Precision)', value: '92.2~92.3%', how: '정답지 99건 · AI가 붙인 답을 사람 2명이 확인 · 11/06' },
  { item: '놓치지 않은 비율 (Recall)', value: '87~89%', how: '같은 정답지' },
  { item: '기사 내용 판단이 정답과 같은 비율', value: '60~71%', how: '같은 정답지 · 3번 돌린 범위' },
  { item: '제목만으로 연결한 기사', value: 'Precision 96.7% · Recall 69.0%', how: 'AI 활용 금지 언론사 기사 41건 · AI 라벨 기준(사람 확인 전)' },
];

// ai/hk_llm/core/press_policy.py POLICY (11/12 팀 기준), 근거 문구는 ai/docs/조사/언론사_약관_조사_1112.md
const PRESS_RULES = [
  {
    rule: '본문 요약',
    presses: '한국경제 · 파이낸셜뉴스 · 전자신문 · 비즈워치 · 블로터 · 시사저널e · 인사이트코리아 · 헤럴드경제 · 뉴시스',
    why: '기사 끝에 AI 활용 금지 고지가 없고 robots.txt 가 허용',
  },
  { rule: '제목만', presses: '연합뉴스 · 서울경제 · 연합인포맥스', why: '기사 끝에 "AI 학습 및 활용 금지"를 밝힘 → 본문을 읽지 않음' },
  { rule: '제외', presses: '아주경제', why: '규약에 AI·대량 크롤링 금지 조항' },
];

// ai/hk_llm/steps/step5_summary.py check(), dart.py final_sentiment()
const NOT_JUDGED = [
  '판단할 근거가 전망·소문뿐이면 → 판단 보류',
  '자기주식 취득·처분, 유상·무상증자, 공급계약 공시 → 목적과 방식에 따라 주주에게 미치는 영향이 달라 판단하지 않음',
  '이유가 "주가가 올랐다/내렸다"뿐이면 → 중립 (원인 사실이 없으므로)',
  '요약에 기사에 없는 숫자·연도가 들어가면 → 그 요약은 버리고 다시 만듦',
];

export function Methodology({ onClose, lastCollected, staleMin }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card modal-wide method-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="method-title"
      >
        <div className="card-header">
          <h3 id="method-title" className="card-title">
            📐 이 서비스는 이렇게 판단합니다
          </h3>
          <button type="button" className="remove-btn" aria-label="판단 방법 닫기" onClick={onClose}>
            ✕
          </button>
        </div>

        <section>
          <h4>무엇을 하나요</h4>
          <p>
            경제 뉴스 12곳과 전자공시(DART)를 5분마다 모아, 기사마다 어떤 상장사 이야기인지 연결하고 기사 내용이 그
            회사 주주에게 좋은 소식인지 나쁜 소식인지 정리합니다. 주가가 오를지는 예측하지 않습니다. 판단은
            투자자의 몫입니다.
          </p>
        </section>

        <section>
          <h4>얼마나 정확한가요</h4>
          <table className="method-table">
            <thead>
              <tr>
                <th>항목</th>
                <th>값</th>
                <th>잰 방법</th>
              </tr>
            </thead>
            <tbody>
              {ACCURACY.map((a) => (
                <tr key={a.item}>
                  <td>{a.item}</td>
                  <td className="num">{a.value}</td>
                  <td>{a.how}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="method-note">
            놓치는 것보다 잘못 연결하는 것이 더 나쁘다고 보고, 애매하면 연결하지 않습니다.
            <br />
            한계: 11/11 이후 바뀐 규칙(답 검사, 공시 기준)으로는 아직 다시 재지 않았습니다. 같은 기사도 실행할 때마다
            판단이 달라질 수 있습니다.
          </p>
        </section>

        <section>
          <h4>언론사마다 다르게 다룹니다</h4>
          <ul className="method-list">
            {PRESS_RULES.map((p) => (
              <li key={p.rule}>
                <strong>{p.rule}</strong> — {p.presses}
                <div className="method-note">{p.why}</div>
              </li>
            ))}
          </ul>
          <p className="method-note">
            본문은 요약에만 쓰고 7일 뒤 지웁니다. 화면에는 요약과 원문 링크만 보여 줍니다. 유료 기사는 가져오지
            않습니다.
          </p>
        </section>

        <section>
          <h4>AI가 판단하지 않는 경우</h4>
          <ul className="method-list">
            {NOT_JUDGED.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>

        <section>
          <h4>운영</h4>
          <ul className="method-list">
            <li>모델: gpt-5.4-nano (날짜가 박힌 고정 버전 — 결과가 조용히 바뀌지 않게)</li>
            <li>하루 비용 상한 $2. 넘으면 그날은 요약을 멈춥니다</li>
            <li>
              마지막 수집: <span className="num">{lastCollected}</span>
              {staleMin > 0 && <span className="method-warn"> · {staleMin}분째 멈춤</span>}
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
