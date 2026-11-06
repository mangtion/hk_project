"""요약 근거 평가용 표본 뽑기 (설계 7.2): 기사 본문이 들어가므로 data/eval/ground/ (Git 제외) 에만 저장

    python -m eval.ground_sample --since 2026-11-07   (ai 폴더에서) → data/eval/ground/sample.json 50건
    python -m eval.ground_sample dev                  → data/eval/ground/dev.json 10건 (프롬프트 다듬기용)

- 50건 = 숫자 많은 기사 20 (제목에 실적·수주·증자 등) + 무작위 30 (언론사 번갈아). 숫자 기사가 20건에 못 미치면 중단
- 본문을 쓰는 언론사(FULL)만. 지금까지 규칙을 정할 때 본 기사(eval/gold*.jsonl, eval/sample.json)는 뺌
- 개발용 10건은 정답지 기사 중 본문이 남은 것. 50건과 겹치지 않음 (정답지 기사는 50건에서 빠지므로)
- 7일 안에 끝내고 사본 본문을 지움: 기사 본문 파일은 채점이 끝나면 지울 것
"""
import json
import random
import re
import sys
from pathlib import Path

from sqlalchemy import bindparam, text

from eval.sample import pick
from hk_llm.core.db import get_engine
from hk_llm.core.press_policy import FULL, policy
from hk_llm.steps.step5_summary import MAX_CHARS

SEED = 20261106
HERE = Path(__file__).parent
OUT_DIR = HERE.parent / "data" / "eval" / "ground"
NUMERIC_TITLE = re.compile(r"실적|영업이익|매출|수주|증자|계약|배당")  # 시황 표처럼 숫자만 많은 기사를 피하려고 제목으로 먼저 거름


def n_numbers(body):
    return sum(len(n.replace(",", "")) >= 2 for n in re.findall(r"\d[\d,]*(?:\.\d+)?", body))


def excluded_keys():
    """규칙을 정할 때 본 기사의 url_key"""
    keys = set()
    for path in HERE.glob("gold*.jsonl"):
        keys |= {json.loads(line)["url_key"] for line in path.read_text(encoding="utf-8").splitlines() if line.strip()}
    sample = HERE / "sample.json"
    if sample.exists():
        keys |= set(json.loads(sample.read_text(encoding="utf-8"))["url_keys"])
    return keys


def _item(r, kind):
    return {"url_key": r.url_key, "press": r.press, "title": r.title, "body": r.body, "kind": kind}


def pick_sample(rows, exclude, seed=SEED, n_random=30, n_numeric=20):
    """rows: url_key·press·title·body 를 가진 기사들. 숫자 많은 n_numeric + 무작위 n_random, 섞어서 돌려줌"""
    rng = random.Random(seed)
    ok = [r for r in rows if r.url_key not in exclude and r.body and policy(r.press) == FULL]
    numeric = sorted((r for r in ok if NUMERIC_TITLE.search(r.title)),
                     key=lambda r: (-n_numbers(r.body[:MAX_CHARS]), r.url_key))[:n_numeric]
    if len(numeric) < n_numeric:
        raise ValueError(f"숫자 많은 기사가 {len(numeric)}건뿐 ({n_numeric}건 필요). 수집 기간을 늘려 주세요")
    taken = {r.url_key for r in numeric}
    rest = [r for r in ok if r.url_key not in taken]
    if len(rest) < n_random:
        raise ValueError(f"무작위로 뽑을 기사가 {len(rest)}건뿐 ({n_random}건 필요)")
    out = [_item(r, "numeric") for r in numeric] + [_item(r, "random") for r in pick(rest, n_random, rng)]
    rng.shuffle(out)  # 종류 순서가 드러나지 않게
    return out


def main(argv):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    engine = get_engine()
    if "dev" in argv:
        keys = [json.loads(line)["url_key"] for line in (HERE / "gold.jsonl").read_text(encoding="utf-8").splitlines() if line.strip()]
        with engine.connect() as conn:
            rows = conn.execute(text("SELECT url_key, press, title, body FROM article WHERE url_key IN :keys AND body IS NOT NULL")
                                .bindparams(bindparam("keys", expanding=True)), {"keys": keys}).all()
        rows = [r for r in rows if policy(r.press) == FULL]
        out = [_item(r, "dev") for r in random.Random(SEED).sample(sorted(rows, key=lambda r: r.url_key), min(10, len(rows)))]
        path = OUT_DIR / "dev.json"
    else:
        if "--since" not in argv:
            sys.exit("사용법: python -m eval.ground_sample --since YYYY-MM-DD   또는   python -m eval.ground_sample dev")
        since = argv[argv.index("--since") + 1]
        with engine.connect() as conn:
            rows = conn.execute(text("""SELECT url_key, press, title, body FROM article
                                        WHERE source_type = 'NEWS' AND body IS NOT NULL AND published_at >= :since"""),
                                {"since": since}).all()
        out = pick_sample(rows, excluded_keys())
        path = OUT_DIR / "sample.json"
    path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(out)}건 → {path}  (기사 본문 포함, Git 제외 폴더. 7일 안에 끝내고 지울 것)")


if __name__ == "__main__":
    main(sys.argv[1:])
