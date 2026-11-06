"""요약 근거 평가 실행 (설계 7.1): 같은 기사를 지금 방식과 새 방식으로 요약해 data/eval/ground/result.json 에 남김. DB 에 쓰지 않음

    python -m eval.ground_run dev --dry      (ai 폴더에서) LLM 을 부르지 않는 건조 실행: 흐름만 확인
    python -m eval.ground_run dev --yes      개발용 10건 실행 (LLM 비용 발생. 금액을 알리고 허락받은 뒤에만 --yes)
    python -m eval.ground_run sample --yes   50건 실행

- 새 방식은 LLM 답 1개를 숫자 범위 두 가지(w1: 가리킨 문장 앞뒤 1문장, w0: 가리킨 문장만)로 각각 검사해 둘 다 남김
  재요청이 필요하면 그 답도 두 가지가 같이 씀 → 비용은 두 배가 되지 않음
- 결과 파일에는 기사 본문을 넣지 않음 (본문은 sample.json·dev.json 에만 있고 7일 안에 지움)
"""
import json
import sys
from pathlib import Path
from types import SimpleNamespace

from hk_llm.steps.step5_summary import STOP_ERRORS, spent_today, summarize
from hk_llm.steps.summary_ground import GroundedSentence, GroundedSummary, ground_summary, make_ask

DIR = Path(__file__).parent.parent / "data" / "eval" / "ground"
COST_PER_ARTICLE = 0.003  # 달러. 지금 방식 약 0.0007 + 새 방식 약 0.001~0.002 (재요청 포함) 어림값. 첫 실행에서 실측으로 고침
VARIANTS = (("w1", 1), ("w0", 0))


def process(article, names, ask, old_fn):
    """기사 1건: 지금 방식(old_fn) 과 새 방식 두 범위. 한쪽이 실패해도 기록하고 넘어감. OpenAI 쪽 문제(STOP_ERRORS)는 그대로 던짐"""
    out = {"url_key": article["url_key"], "kind": article["kind"], "title": article["title"]}
    try:
        out["old"] = {"summary": old_fn(article["title"], article["body"])[0].summary}
    except STOP_ERRORS:
        raise
    except Exception as e:
        out["old"] = {"error": str(e)[:300]}
    cache = []  # LLM 답을 두 범위가 나눠 씀

    def shared():
        used = 0

        def ask_nth(title, shown):
            nonlocal used
            if used == len(cache):
                cache.append(ask(title, shown))
            used += 1
            return cache[used - 1]

        return ask_nth

    try:
        out["new"] = {k: ground_summary(article["title"], article["body"], names, shared(), w).model_dump() for k, w in VARIANTS}
    except STOP_ERRORS:
        raise
    except Exception as e:
        out["new"] = {"error": str(e)[:300]}
    return out


def _dry_ask(title, shown):
    return GroundedSummary(sentences=[GroundedSentence(text=title, sources=[0])], sentiment="NEUTRAL", keywords=[], companies=[])


def main(argv):
    if not argv or argv[0] not in ("dev", "sample"):
        sys.exit("사용법: python -m eval.ground_run dev|sample [--dry | --yes]")
    articles = json.loads((DIR / f"{argv[0]}.json").read_text(encoding="utf-8"))
    dry = "--dry" in argv
    print(f"{len(articles)}건, 예상 약 ${len(articles) * COST_PER_ARTICLE:.3f}" + (" (건조 실행: 비용 0)" if dry else ""))
    if dry:
        names, ask, old_fn = {}, _dry_ask, lambda t, b: (SimpleNamespace(summary="(건조 실행)"), None)
    else:
        if "--yes" not in argv:
            sys.exit("LLM 비용이 듭니다. 금액을 확인했으면 --yes 를 붙여 다시 실행하세요")
        from hk_llm.core.db import get_engine
        from hk_llm.steps.step6_match import load_dictionary

        names, ask, old_fn = load_dictionary(get_engine())[0], make_ask(), summarize  # DB 는 읽기만
    results, before, path = [], spent_today(), DIR / ("result_dry.json" if dry else f"result_{argv[0]}.json")
    try:
        for i, a in enumerate(articles, 1):
            results.append(process(a, names, ask, old_fn))
            print(f"{i}/{len(articles)}", end="\r")
    finally:  # 중간에 멈춰도 이미 돈을 낸 결과는 남김
        path.write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"\n{len(results)}건 → {path}  실제 사용 약 ${spent_today() - before:.4f}")


if __name__ == "__main__":
    main(sys.argv[1:])
