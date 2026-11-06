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
