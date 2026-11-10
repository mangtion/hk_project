"""규칙을 하나씩 끄거나 값을 바꿔 연결이 어떻게 달라지나. DB 는 읽기만, LLM 없음

    python -m eval.ablation                      (ai 폴더에서) 오늘까지 요약한 RSS 기사에서 바뀌는 연결 수 (라벨 없음)
    python -m eval.ablation eval/gold_human.jsonl  그 정답지로 맞음·틀림·놓침까지

on_topic 과 같은 일을 스위치를 달아 다시 씀. 기준 설정이 실제 on_topic 과 다르면 assert 로 멈춤
"""
import json
import sys
from pathlib import Path

from sqlalchemy import bindparam, text

from eval.score import load_gold
from hk_llm.core.db import get_engine
from hk_llm.steps import step6_match as m

VARIANTS = {
    "on_topic 전부 끔": {"on": False}, "제외 단어 끔": {"type_words": ()}, "명단 규칙 끔": {"lst": False},
    "명단 5→4": {"list_max": 4}, "명단 5→7": {"list_max": 7}, "명단 9→7": {"titled": 7}, "명단 9→14": {"titled": 14},
    "제목 조건 끔": {"use_title": False}, "앞부분 조건 끔": {"use_lead": False}, "앞부분 200→100": {"lead": 100}, "앞부분 200→400": {"lead": 400},
    "2회 조건 끔": {"min_m": 0}, "2회→3회": {"min_m": 3}, "2회→1회": {"min_m": 1},
}


def topic(title, body, found, names, type_words=m.TYPE_WORDS, lst=True, list_max=m.LIST_MAX, titled=m.LIST_TITLED_MAX,
          use_title=True, use_lead=True, lead=m.LEAD_CHARS, min_m=m.MIN_MENTIONS, on=True):
    if not on:
        return found
    if "[특징주]" not in title and any(w in title for w in type_words):
        return []

    def seen(t, f):
        return m._seen(t, f[0], f[3], names)

    head, front, whole = m.norm(title), m.norm(body[:lead]), m.norm(body)
    if lst:
        stocks = len({c for n, c in names.items() if len(n) >= 3 and n in whole})
        if stocks > titled or (stocks > list_max and not any(f[1]["is_main"] and seen(head, f) for f in found)):
            return []
    return [f for f in found if (use_title and seen(head, f)) or (use_lead and seen(front, f))
            or (min_m and m.mentions(whole, f[0], f[3], names) >= min_m)]


def main(gold_path=None):
    engine = get_engine()
    dictionary = m.load_dictionary(engine)
    names = dictionary[0]
    gold = {g["url_key"]: {s["code"] for s in g["stocks"]} for g in load_gold(Path(gold_path))} if gold_path else None
    sql = "SELECT url_key, title, body, keywords, companies FROM article WHERE body IS NOT NULL AND companies IS NOT NULL AND "
    with engine.connect() as conn:
        rows = conn.execute(text(sql + "url_key IN :k").bindparams(bindparam("k", expanding=True)), {"k": list(gold)}).all() if gold \
            else conn.execute(text(sql + "channel = 'RSS' AND status = 'SUMMARIZED'")).all()
    found = [(r, m.match_one(json.loads(r.companies), (r.keywords or "").split(","), dictionary)) for r in rows]
    base = [{x[0] for x in topic(r.title, r.body, f, names)} for r, f in found]
    for (r, f), b in zip(found, base):
        assert b == {x[0] for x in m.on_topic(r.title, r.body, f, names)}, "on_topic 과 달라짐, 이 스크립트를 맞출 것"

    def line(links):
        if not gold:
            return ""
        tp = fp = fn = 0
        for (r, _), p in zip(found, links):
            t = gold[r.url_key]
            tp, fp, fn = tp + len(p & t), fp + len(p - t), fn + len(t - p)
        return f" | 맞음 {tp} 틀림 {fp} 놓침 {fn} P {tp / (tp + fp) if tp + fp else 0:.3f} R {tp / (tp + fn) if tp + fn else 0:.3f}"

    print(f"기사 {len(rows)}, 사전 일치 {sum(len(f) for _, f in found)}, 규칙 후 연결 {sum(map(len, base))}{line(base)}")
    for name, kw in VARIANTS.items():
        links = [{x[0] for x in topic(r.title, r.body, f, names, **kw)} for r, f in found]
        print(f"{name:14} 연결 {sum(map(len, links)):4} 늘어남 {sum(len(a - b) for a, b in zip(links, base)):3} "
              f"줄어듦 {sum(len(b - a) for a, b in zip(links, base)):3}{line(links)}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
