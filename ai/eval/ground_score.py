"""사람 판정 채점과 채택 보고 (설계 7.4·7.5)

    python -m eval.ground_score sample    (ai 폴더에서) → data/eval/ground/score_sample.json 과 표 출력

읽는 것 (모두 data/eval/ground/): result_<이름>.json, items_<이름>.json, key_<이름>.json, judgments_sheet-<이름>.json (시트에서 저장한 판정),
  있으면 dropped_<이름>.json (버린 문장 목록)과 judgments_dropped-<이름>.json, judgments_recheck-<이름>.json
- 방식 3가지를 같은 판정으로 채점: old(지금), new_w1(숫자 범위 앞뒤 1문장), new_w0(가리킨 문장만)
  새 방식 두 변형은 같은 시트 문장을 공유하므로, 기사 단위 '핵심 빠짐'은 새 방식 쪽 판정을 둘 다에 씀
- 판정을 고쳤다면 원본은 두고 고친 파일을 따로 만들어 이유를 적을 것 (설계 7.5)
"""
import json
import re
import sys
from math import comb
from pathlib import Path

DIR = Path(__file__).parent.parent / "data" / "eval" / "ground"
METHODS = ("old", "new_w1", "new_w0")
FATAL = "회사·숫자"


def sign_test(wins, losses):
    """비긴 쌍을 뺀 양쪽 확률 정확 이항검정 p값 (둘 다 0이면 1.0)"""
    n = wins + losses
    if n == 0:
        return 1.0
    return min(1.0, 2 * sum(comb(n, i) for i in range(min(wins, losses) + 1)) / 2 ** n)


def _clean(text_):
    return re.sub(r"\s*\[\d+\]", "", text_).strip()


def score(results, items, key, judgments):
    """방식별 지표와 기사 쌍 비교. 치명 오류 = 요약 문장 중 오류 유형이 '회사·숫자' 로 판정된 것이 하나라도 있는 기사"""
    by_url = {r["url_key"]: r for r in results}
    zero = {"n": 0, "sent": 0, "judged": 0, "grounded": 0, "central_judged": 0, "central_no": 0, "fatal": 0, "assertive": 0, "swapped": 0, "missing": 0, "empty": 0}
    methods, fatal = {m: dict(zero) for m in METHODS}, {m: {} for m in METHODS}
    for it in items:
        side_of = {v: s for s, v in key[it["id"]].items() if s in ("A", "B")}
        r = by_url[it["url_key"]]
        for m in METHODS:
            variant = m[-2:]
            side = side_of["old" if m == "old" else "new"]
            texts = it[side] if m == "old" else [_clean(s["text"]) for s in r["new"][variant]["kept"]]
            ids = {t: f"{it['id']}{side}{i}" for i, t in enumerate(it[side])}
            st, bad = methods[m], False
            st["n"] += 1
            st["sent"] += len(texts)
            for t in texts:
                j = judgments.get(ids.get(t, ""), {})
                if "grounded" in j:
                    st["judged"] += 1
                    st["grounded"] += j["grounded"] == "yes"
                if "central" in j:
                    st["central_judged"] += 1
                    st["central_no"] += j["central"] == "no"
                st["assertive"] += j.get("error") == "확정 단정"
                if j.get("error") == FATAL:
                    bad = True
                    st["swapped"] += bool(j.get("swapped"))
            st["missing"] += judgments.get(f"{it['id']}{side}", {}).get("missing") == "yes"
            st["empty"] += not (r["old"]["summary"] if m == "old" else r["new"][variant]["summary"])
            st["fatal"] += bad
            fatal[m][it["id"]] = bad
    pairs = {}
    for v in ("w1", "w0"):
        removed = sum(fatal["old"][i] and not fatal[f"new_{v}"][i] for i in fatal["old"])
        created = sum(not fatal["old"][i] and fatal[f"new_{v}"][i] for i in fatal["old"])
        pairs[v] = {"removed": removed, "created": created, "same": len(fatal["old"]) - removed - created, "p": sign_test(removed, created)}
    for st in methods.values():
        st["rates"] = {"치명 오류율": st["fatal"] / st["n"] if st["n"] else None,
                       "문장 근거율": st["grounded"] / st["judged"] if st["judged"] else None,
                       "핵심 누락률": st["missing"] / st["n"] if st["n"] else None,
                       "중심 아님 비율": st["central_no"] / st["central_judged"] if st["central_judged"] else None,
                       "빈 요약 비율": st["empty"] / st["n"] if st["n"] else None}
    return {"methods": methods, "pairs": pairs}


def adopt(report, variant="w1"):
    """설계 7.4 채택 기준 세 가지 (결과를 보기 전에 정한 값. 프로그램 변수가 아니라 보고용)"""
    old, new = report["methods"]["old"], report["methods"][f"new_{variant}"]
    return {"errors_fewer": new["fatal"] < old["fatal"],
            "empty_ok": new["empty"] <= 0.1 * new["n"],
            "missing_ok": new["missing"] - old["missing"] <= 2}


def dropped_stats(dropped, judgments):
    """2단계: 새 방식이 버린 문장 중 정말 틀렸던 것(정당)과 멀쩡했던 것(잘못 버림)"""
    j = [judgments[d["id"]]["wrong"] for d in dropped if "wrong" in judgments.get(d["id"], {})]
    return {"judged": len(j), "justified": j.count("yes"), "wrongly_dropped": j.count("no")}


def agreement(first, second, field="grounded"):
    """재판정 일치율: 두 판정 모두에 있는 칸 중 같은 값의 비율 (겹치는 칸이 없으면 None)"""
    both = [i for i in first if i in second and field in first[i] and field in second[i]]
    return sum(first[i][field] == second[i][field] for i in both) / len(both) if both else None


def _load(name):
    path = DIR / name
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def main(argv):
    name = argv[0] if argv else "sample"
    results, items, key, judg = (_load(f) for f in (f"result_{name}.json", f"items_{name}.json", f"key_{name}.json", f"judgments_sheet-{name}.json"))
    if None in (results, items, key, judg):
        sys.exit(f"필요한 파일이 없습니다: result/items/key_{name}.json, judgments_sheet-{name}.json (판정 시트에서 '파일로 저장' 한 파일을 {DIR} 에 두세요)")
    report = score(results, items, key, judg)
    report["adopt"] = {v: adopt(report, v) for v in ("w1", "w0")}
    dropped, dj = _load(f"dropped_{name}.json"), _load(f"judgments_dropped-{name}.json")
    if dropped and dj:
        report["dropped"] = dropped_stats(dropped, dj)
    recheck = _load(f"judgments_recheck-{name}.json")
    if recheck:
        report["recheck_agreement"] = agreement(judg, recheck)
    (DIR / f"score_{name}.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    for m, st in report["methods"].items():
        print(m, {k: (round(v, 3) if v is not None else None) for k, v in st["rates"].items()}, "치명", st["fatal"], "대상바뀜", st["swapped"])
    print("쌍 비교(치명 오류):", report["pairs"], "\n채택 기준:", report["adopt"])
    print("※ 1명 판정 소표본. 지금 보고서의 숫자는 첫 판정 그대로이고, 숫자 많은 기사 20건이 섞여 실제 서비스 오류율이 아님")


if __name__ == "__main__":
    main(sys.argv[1:])
