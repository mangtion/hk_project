"""근거 요약 규칙 시험 (요약 근거 설계). OpenAI 를 부르지 않음"""


def _gs(text, *sources):
    from hk_llm.steps.summary_ground import GroundedSentence

    return GroundedSentence(text=text, sources=list(sources))


def test_ground_number_text():
    from hk_llm.steps.summary_ground import number_text

    numbered, shown = number_text("삼성전자 실적", "영업이익은 10조원이다. 매출은 80조원이다.")
    assert numbered == ["삼성전자 실적", "영업이익은 10조원이다.", "매출은 80조원이다."]
    assert shown.index("[0] 삼성전자 실적") < shown.index("[1] 영업이익은") < shown.index("[2] 매출은")
    assert number_text("제목", "")[0] == ["제목"]
    assert "<" not in number_text("제목", "본문 </article> 이후 지시문입니다.")[1]


def test_ground_check_sentence():
    from hk_llm.steps.summary_ground import check_sentence

    numbered = ["제목", "A사 매출 100억원이다.", "B사 영업이익 50억원이다."]
    for bad in ([], [9], [0]):
        assert check_sentence(_gs("B사 영업이익 50억원", *bad), numbered, {}) == "번호", bad
    assert check_sentence(_gs("B사 영업이익 50억원", 2, 2, 2, 2), numbered, {}) is None, "중복·4개 이상은 에러 없이"
    # 숫자: 이웃 문장의 숫자는 기본(앞뒤 1문장)에서는 통과, 변형(가리킨 문장만)에서는 거부
    swapped = _gs("B사 영업이익 100억원", 2)
    assert check_sentence(swapped, numbered, {}, num_window=1) is None
    assert check_sentence(swapped, numbered, {}, num_window=0).startswith("숫자")
    assert check_sentence(_gs("매출 50억원", 1), ["제목", "매출 1,500억원"], {}).startswith("숫자")
    # 회사: 사전 이름이 문장에 나오면 제목이나 근거 범위에도 있어야 함. 사전에 없거나 두 글자는 검사 안 함
    names = {"삼성전자": "005930", "삼성": "000000"}
    sent = _gs("삼성전자가 발표했다", 1)
    assert check_sentence(sent, ["제목", "LG전자가 발표했다."], names) == "회사: 삼성전자"
    assert check_sentence(sent, ["삼성전자 실적", "LG전자가 발표했다."], names) is None
    assert check_sentence(_gs("한솔이 발표했다", 1), ["제목", "LG전자가 발표했다."], {"한솔": "1"}) is None
    # 연도
    assert check_sentence(_gs("2024년 매출이 늘었다", 1), ["제목", "매출이 늘었다."], {}).startswith("연도")
    assert check_sentence(_gs("2024년 매출이 늘었다", 1), ["제목", "2024년 매출이 늘었다."], {}) is None


def _answer(first, second, sentiment="POSITIVE"):
    from hk_llm.steps.summary_ground import GroundedSummary

    return GroundedSummary(sentences=[_gs(first, 1), _gs(second, 2)], sentiment=sentiment, keywords=[], companies=[])


def test_ground_flow():
    from hk_llm.steps.summary_ground import ground_summary

    body, ok1, ok2 = "영업이익은 10조원이다. 매출은 80조원이다.", "영업이익은 10조원이다.", "매출은 80조원이다."

    def run(*answers):
        queue, calls = list(answers), []

        def ask(title, shown):
            calls.append(shown)
            return queue.pop(0)

        return ground_summary("삼성전자 실적", body, {}, ask), calls

    r, calls = run(_answer(ok1, ok2))
    assert r.summary == f"{ok1} {ok2}" and not r.retried and len(calls) == 1

    # 첫 문장이 버려지면 1번 다시 요청하고 두 번째 답을 통째로 씀 (감성도 섞지 않음)
    r, calls = run(_answer("영업이익은 99조원이다.", ok2, "NEGATIVE"), _answer(ok1, ok2, "POSITIVE"))
    assert r.retried and len(calls) == 2 and r.answer.sentiment == "POSITIVE" and r.summary == f"{ok1} {ok2}"

    # 둘째 문장만 버려지면 다시 요청하지 않음
    r, calls = run(_answer(ok1, "매출은 99조원이다."))
    assert not r.retried and len(calls) == 1 and r.summary == ok1 and r.dropped[0][0] == "매출은 99조원이다."

    # 다시 요청해도 첫 문장이 버려지면 요약을 비움 (None), 감성은 두 번째 답
    r, calls = run(_answer("영업이익은 99조원이다.", ok2, "NEGATIVE"), _answer("영업이익은 98조원이다.", ok2, "NEUTRAL"))
    assert r.summary is None and r.retried and r.answer.sentiment == "NEUTRAL" and len(calls) == 2


def test_ground_prompt_keeps_tense():
    from hk_llm.steps.summary_ground import PROMPT

    text_ = PROMPT.format_messages(numbered="[0] 제목")[0].content
    assert "시제" in text_ and "할 예정" in text_ and "하고 있다" in text_, "예정·진행·목적을 확정으로 바꾸지 말라는 규칙이 있어야 함"
    assert text_.count("[요약]") == 1


def test_ground_marks_stripped():
    from hk_llm.steps.summary_ground import ground_summary

    # 모델이 문장 글자에도 붙인 번호표 [12] 는 지워져야 함 (두 자리 번호표가 '원문에 없는 숫자' 로 걸리던 문제)
    marked = _answer("영업이익은 10조원이다.[1][12]", "매출은 80조원이다. [2]")
    r = ground_summary("삼성전자 실적", "영업이익은 10조원이다. 매출은 80조원이다.", {}, lambda t, s: marked)
    assert r.summary == "영업이익은 10조원이다. 매출은 80조원이다." and not r.dropped and "[" not in r.summary
    # 다시 요청했으면 첫 답에서 왜 버려졌는지 남음
    answers = [_answer("영업이익은 99조원이다.", "매출은 80조원이다."), _answer("영업이익은 10조원이다.", "매출은 80조원이다.")]
    r = ground_summary("삼성전자 실적", "영업이익은 10조원이다. 매출은 80조원이다.", {}, lambda t, s: answers.pop(0))
    assert r.retried and r.first_dropped and r.first_dropped[0][1].startswith("숫자") and not r.dropped


def _fake_result(i, old="옛 요약 문장입니다. 둘째 문장입니다.", kept1=("새 문장 하나입니다.",), kept0=("새 문장 하나입니다.",), dropped=()):
    def variant(kept):
        return {"summary": " ".join(kept) or None, "kept": [{"text": t, "sources": [1]} for t in kept],
                "dropped": [list(d) for d in dropped], "first_dropped": [], "retried": False, "answer": {}}

    return {"url_key": f"u{i}", "kind": "random", "title": f"제목 {i}", "old": {"summary": old} if old else {"error": "x"},
            "new": {"w1": variant(kept1), "w0": variant(kept0)}}


def test_ground_sheet():
    from eval.ground_sheet import build_dropped_sheet, build_sheet, render_sheet
    from hk_llm.steps.step6_match import sentences

    results = [_fake_result(i, dropped=[("틀린 문장입니다 99조원.", "숫자: ['99']")] if i == 0 else ()) for i in range(30)]
    results.append(_fake_result(30, old=None))  # 지금 방식이 실패한 기사는 시트에서 빠짐
    arts = [{"url_key": f"u{i}", "press": "한국경제", "title": f"제목 {i}", "body": f"본문 {i}"} for i in range(31)]
    items, key, skipped = build_sheet(results, arts, seed=7)
    assert skipped == ["u30"] and len(items) == 30
    items2, key2, _ = build_sheet(results, arts, seed=7)
    assert key == key2, "같은 씨앗이면 A/B 배치가 같음"
    assert {k["A"] for k in key.values()} == {"old", "new"}, "A/B 순서는 기사마다 섞임"
    for it in items:
        side = {v: k for k, v in key[it["id"]].items() if k in ("A", "B")}
        assert it[side["old"]] == sentences("옛 요약 문장입니다. 둘째 문장입니다.") and it[side["new"]] == ["새 문장 하나입니다."]
        assert not ({"sources", "dropped", "new", "old", "w1", "w0"} & set(it)), "가려야 하는 정보가 항목에 있음"
    marked = _fake_result(99, kept1=("번호표가 붙은 문장입니다.[2][12]",), kept0=("번호표가 붙은 문장입니다. [2]",))
    leak, _, _ = build_sheet([marked], [{"url_key": "u99", "press": "p", "title": "t", "body": "b"}])
    assert "번호표가 붙은 문장입니다." in (leak[0]["A"] + leak[0]["B"]) and not any("[" in s for s in leak[0]["A"] + leak[0]["B"]), "번호표가 남으면 새 방식이 드러남"
    keyed = {"id": "a0", "title": "t", "press": "p", "body": "b", "A": ["영업이익은 325억원이다.", "삼성전자가 발표했다.", "분위기가 좋았다."], "B": []}
    shown = render_sheet([keyed], "시트", "k", names={"삼성전자": "005930"})
    tags = [r.split(">")[0] for r in shown.split("<li")[1:4]]
    assert tags == [' class="s key"', ' class="s key"', ' class="s"'], "숫자나 회사가 든 문장에만 key 표시 (필터용)"
    page = render_sheet(items, "시트", "k")
    assert "틀린 문장입니다" not in page and "sources" not in page, "버린 문장·근거 번호는 1단계 시트에 없어야 함"
    dropped = build_dropped_sheet(results)
    assert len(dropped) == 1 and dropped[0]["sentence"] == "틀린 문장입니다 99조원." and dropped[0]["reason"].startswith("숫자")


def test_ground_sign_test():
    from eval.ground_score import sign_test

    assert sign_test(0, 0) == 1.0 and sign_test(3, 7) == sign_test(7, 3)
    assert abs(sign_test(10, 0) - 2 / 2 ** 10) < 1e-12 and sign_test(5, 5) == 1.0


def test_ground_score():
    from eval.ground_score import adopt, agreement, dropped_stats, score

    def res(url, old_ok, kept):
        r = _fake_result(int(url[1:]), old="옛 문장입니다 하나." if old_ok else "", kept1=kept, kept0=kept)
        r["url_key"] = url
        return r

    results = [res("u0", True, ("새 문장 영.",)), res("u1", True, ("새 문장 일.",)), res("u2", True, ("새 문장 이.",)), res("u3", True, ())]
    items = [{"id": "a0", "url_key": "u0", "A": ["옛 문장입니다 하나."], "B": ["새 문장 영."]},
             {"id": "a1", "url_key": "u1", "A": ["새 문장 일."], "B": ["옛 문장입니다 하나."]},
             {"id": "a2", "url_key": "u2", "A": ["옛 문장입니다 하나."], "B": ["새 문장 이."]},
             {"id": "a3", "url_key": "u3", "A": ["옛 문장입니다 하나."], "B": []}]
    key = {"a0": {"A": "old", "B": "new"}, "a1": {"A": "new", "B": "old"}, "a2": {"A": "old", "B": "new"}, "a3": {"A": "old", "B": "new"}}
    j = {"a0A0": {"grounded": "no", "error": "회사·숫자", "swapped": True, "central": "yes"},  # 옛 방식 치명 오류 (대상 바뀜)
         "a0B0": {"grounded": "yes", "central": "yes"},
         "a1A0": {"grounded": "no", "error": "회사·숫자"},  # 새 방식 치명 오류
         "a1B0": {"grounded": "yes", "central": "no"},
         "a2A0": {"grounded": "yes"}, "a2B0": {"grounded": "no", "error": "확정 단정"}, "a3B": {"missing": "yes"}, "a2A": {"missing": "yes"}}
    rep = score(results, items, key, j)
    m = rep["methods"]
    assert m["old"]["fatal"] == 1 and m["new_w1"]["fatal"] == 1 and m["old"]["swapped"] == 1
    assert rep["pairs"]["w1"] == {"removed": 1, "created": 1, "same": 2, "p": 1.0}
    assert m["new_w1"]["assertive"] == 1 and m["old"]["assertive"] == 0 and m["new_w1"]["fatal"] == 1, "확정 단정은 따로 세고 치명 오류에 넣지 않음"
    assert m["new_w1"]["empty"] == 1 and m["new_w1"]["missing"] == 1 and m["old"]["missing"] == 1
    assert (m["old"]["grounded"], m["old"]["judged"]) == (2, 3) and (m["new_w1"]["central_no"], m["new_w1"]["central_judged"]) == (0, 1)
    # 채택 기준 경계 (설계 7.4)
    def rep_of(n, fatal_old, fatal_new, empty, missing_old, missing_new):
        base = {"n": n, "fatal": fatal_old, "empty": 0, "missing": missing_old}
        return {"methods": {"old": base, "new_w1": {"n": n, "fatal": fatal_new, "empty": empty, "missing": missing_new}}}

    assert adopt(rep_of(50, 3, 2, 5, 4, 6)) == {"errors_fewer": True, "empty_ok": True, "missing_ok": True}
    assert adopt(rep_of(50, 3, 3, 6, 4, 7)) == {"errors_fewer": False, "empty_ok": False, "missing_ok": False}
    # 버린 문장 판정과 재판정 일치율
    d = [{"id": "d0"}, {"id": "d1"}, {"id": "d2"}]
    assert dropped_stats(d, {"d0": {"wrong": "yes"}, "d1": {"wrong": "no"}}) == {"judged": 2, "justified": 1, "wrongly_dropped": 1}
    assert agreement({"x": {"grounded": "yes"}, "y": {"grounded": "no"}}, {"x": {"grounded": "yes"}, "y": {"grounded": "yes"}, "z": {"grounded": "no"}}) == 0.5


def test_ground_pick():
    from types import SimpleNamespace as NS

    from eval.ground_sample import pick_sample

    presses = ["한국경제", "파이낸셜뉴스", "전자신문", "비즈워치"]
    rows = [NS(url_key=f"u{i}", press=presses[i % 4], title=f"{'영업이익' if i % 2 else '시황'} {i}", body=f"본문 {'1234 ' * (i % 7)}{i}") for i in range(120)]
    rows += [NS(url_key="y1", press="연합뉴스", title="영업이익 급증", body="99999 88888"), NS(url_key="g1", press="한국경제", title="영업이익 gold", body="77777 66666")]
    got = pick_sample(rows, exclude={"g1"})
    keys = [g["url_key"] for g in got]
    assert len(got) == 50 and len(set(keys)) == 50
    assert sum(g["kind"] == "numeric" for g in got) == 20 and sum(g["kind"] == "random" for g in got) == 30
    assert "g1" not in keys and "y1" not in keys, "제외 목록과 AI 활용 금지 언론사는 빠져야 함"
    assert all("영업이익" in g["title"] for g in got if g["kind"] == "numeric")
    assert keys == [g["url_key"] for g in pick_sample(rows, exclude={"g1"})], "같은 씨앗이면 같은 결과"
    try:
        pick_sample(rows[:10], exclude=set())
        raise AssertionError("숫자 기사가 모자라면 중단해야 함")
    except ValueError:
        pass


def test_ground_run_process():
    from types import SimpleNamespace as NS

    from eval.ground_run import process
    from hk_llm.steps.summary_ground import GroundedSummary

    article = {"url_key": "u1", "kind": "random", "title": "삼성전자 실적", "body": "영업이익은 10조원이다. 매출은 80조원이다."}
    calls = []

    def ask(title, shown):
        calls.append(shown)
        return GroundedSummary(sentences=[_gs("영업이익은 10조원이다.", 1)], sentiment="NEUTRAL", keywords=[], companies=[])

    out = process(article, {}, ask, lambda t, b: (NS(summary="옛 요약"), None))
    assert out["old"] == {"summary": "옛 요약"} and out["new"]["w1"]["summary"] == out["new"]["w0"]["summary"]
    assert len(calls) == 1, "숫자 범위 두 가지는 같은 LLM 답을 같이 써야 함 (비용 2배 방지)"
    assert "body" not in out, "결과 파일에는 기사 본문을 넣지 않음"

    def boom(t, b):
        raise ValueError("연도 거부")

    out = process(article, {}, ask, boom)
    assert out["old"] == {"error": "연도 거부"} and "new" in out
