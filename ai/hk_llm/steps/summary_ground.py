"""근거 요약 (설계: docs/설계/요약_근거_설계.md): 요약 문장마다 원문 문장 번호를 받아 코드로 확인

    ask = make_ask()                                  # 실제 LLM 호출 (llm_call 을 지남, 비용 발생)
    r = ground_summary(title, body, names, ask)       # GroundedResult. r.summary 가 None 이면 요약을 비움

이번에는 평가용(eval/ground_*.py)으로만 쓰고 step5_summary 에는 아직 안 넣음. 채택되면 작업 10 에서 연결
"""
import re
from collections.abc import Callable

from langchain_core.prompts import ChatPromptTemplate
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field, field_validator

from hk_llm.steps.step5_summary import MAX_CHARS, MODEL, PROMPT as OLD_PROMPT, Company, Sentiment, _strip_tag, llm_call
from hk_llm.steps.step6_match import norm, sentences
from hk_llm.steps.step8_daily import unknown_numbers

WINDOW = 1  # 회사 이름은 가리킨 문장의 앞뒤 이만큼까지 인정 (한국어는 주어를 자주 생략). 이 설계에서 새로 생기는 유일한 숫자
MAX_SOURCES = 3
MAX_SUMMARY = 1000
YEAR = re.compile(r"(?<!\d)((?:19|20)\d\d)년")


class GroundedSentence(BaseModel):
    text: str = Field(description="요약 한 문장. 문장 속에 [번호] 를 쓰지 않는다")
    sources: list[int] = Field(description="그 문장의 근거가 되는 원문 문장 번호 1~3개")

    @field_validator("text")
    @classmethod
    def _strip_marks(cls, v):
        """모델이 번호표 [7][12] 를 문장 글자에도 붙이는 일이 있음 (개발용 10건 중 12/30문장). 두 자리 번호표가 숫자 검사에 걸리고 화면에 나가면 안 되므로 지움"""
        return re.sub(r"\s*\[\d+\]", "", v).strip()


class GroundedSummary(BaseModel):
    sentences: list[GroundedSentence] = Field(description="요약 문장 목록 (2~3문장)")
    sentiment: Sentiment = Field(description="그날 시장·주가 분위기")
    keywords: list[str] = Field(description="핵심 키워드 3~5개")
    companies: list[Company] = Field(description="[회사] 규칙에 맞는 회사. 없으면 빈 목록")


class GroundedResult(BaseModel):
    summary: str | None  # 통과한 문장을 이은 것. 첫 문장이 끝내 버려지면 None
    answer: GroundedSummary  # 실제로 쓴 답 (다시 요청했으면 두 번째 답)
    kept: list[GroundedSentence]
    dropped: list[tuple[str, str]]  # (문장, 버린 이유)
    retried: bool
    first_dropped: list[tuple[str, str]] = []  # 다시 요청했다면 첫 답에서 버려진 문장 (왜 다시 요청했는지)


_OLD_RULE = ("[요약] 제목의 소식을 2~3문장, 150자 안팎으로 쓴다. '~했다', '~이다' 처럼 완전하게 끝낸다. 핵심 숫자(실적, 등락률)만 쓴다.\n"
             "'올해', '내년' 같은 표현은 연도로 바꾸지 않는다.\n")
_NEW_RULE = ("[요약] 제목의 소식을 2~3문장, 150자 안팎으로 쓴다. '~했다', '~이다' 처럼 완전하게 끝낸다. 핵심 숫자(실적, 등락률)만 쓴다.\n"
             "'올해', '내년' 같은 표현은 연도로 바꾸지 않는다. 첫 문장은 기사의 중심 사건을 쓴다.\n"
             "기사 안에서 같은 대상의 숫자나 사실이 서로 다르면 그 내용은 쓰지 않는다.\n"
             "기사는 문장마다 [번호] 가 붙어 있고 제목은 [0] 이다. 요약 문장마다 근거가 되는 문장 번호를 1~3개 sources 에 단다. "
             "숫자는 그 숫자가 실제로 나온 문장의 번호를 단다. 번호는 sources 칸에만 쓰고 문장 글자 안에는 [번호] 를 쓰지 않는다.\n"
             "원문의 시제와 어미를 그대로 둔다. '~하고 있다'(진행), '~하기 위해'(목적), '~할 수 있도록'(가능), '~할 예정이다'(예정), "
             "'~하기로 했다'(계획)를 '~했다', '~한다' 처럼 이미 일어난 일이나 확정된 사실로 바꾸지 않는다. "
             "한 문장에 다른 문장의 내용을 섞어 새 인과를 만들지 않는다.\n")
_SYSTEM = OLD_PROMPT.messages[0].prompt.template
assert _OLD_RULE in _SYSTEM, "step5_summary.PROMPT 의 [요약] 규칙이 바뀌었음 — 여기도 맞춰 고칠 것"
PROMPT = ChatPromptTemplate.from_messages([
    ("system", _SYSTEM.replace(_OLD_RULE, _NEW_RULE)),
    ("human", "<article>\n{numbered}\n</article>"),
])


def number_text(title, body):
    """([제목, 문장1, 문장2, ...], '[0] 제목\\n[1] 문장1 ...'). 본문은 앞 MAX_CHARS 자만, 문장 나누기는 종목 연결의 근거 문장과 같은 기준"""
    numbered = [_strip_tag(title)] + [_strip_tag(s) for s in sentences(body[:MAX_CHARS])]
    return numbered, "\n".join(f"[{i}] {s}" for i, s in enumerate(numbered))


def _span(numbered, sources, window):
    """가리킨 문장들을 앞뒤 window 문장까지 넓혀 이은 글 (제목 [0] 은 넣지 않음)"""
    return " ".join(s for i in sources for s in numbered[max(1, i - window):i + window + 1])


def check_sentence(sent, numbered, names, num_window=WINDOW):
    """요약 문장 1개 검사. 통과면 None, 아니면 버리는 이유. names 는 step6_match.load_dictionary() 의 첫 값
    번호 → 연도(기사 어디에도 없는 연도) → 숫자(가리킨 문장 ± num_window) → 회사(제목 또는 가리킨 문장 ± WINDOW) 순
    연도를 숫자보다 먼저 보는 이유: 숫자 검사가 연도도 잡아서, 뒤에 두면 연도 변환이 '숫자' 로 찍혀 구분이 안 됨"""
    sources = list(dict.fromkeys(sent.sources))[:MAX_SOURCES]
    if not sources or any(not 1 <= i < len(numbered) for i in sources):
        return "번호"
    everything = " ".join(numbered)
    years = [y for y in YEAR.findall(sent.text) if y not in everything]
    if years:
        return f"연도: {years}"
    wrong = unknown_numbers(sent.text, _span(numbered, sources, num_window))
    if wrong:
        return f"숫자: {wrong}"
    near, mine = norm(numbered[0] + " " + _span(numbered, sources, WINDOW)), norm(sent.text)
    for name in names:  # ponytail: 사전에 없는 회사(비상장·해외)는 못 잡음. 3글자 이상만 (step6_match.mentions 와 같은 기준)
        if len(name) >= 3 and name in mine and name not in near:
            return f"회사: {name}"
    return None


def _judge(answer, numbered, names, num_window):
    kept, dropped, first_ok = [], [], False
    for k, s in enumerate(answer.sentences):
        why = check_sentence(s, numbered, names, num_window)
        if why:
            dropped.append((s.text, why))
        else:
            kept.append(s)
            first_ok = first_ok or k == 0
    return kept, dropped, first_ok


def ground_summary(title, body, names, ask: Callable[[str, str], GroundedSummary], num_window=WINDOW):
    """검사에 통과한 문장만 이어 요약을 만든다. 첫 문장이 버려지거나 남은 문장이 없으면 1번만 다시 요청하고
    두 번째 답을 통째로 쓴다 (감성·회사도). 그래도 안 되면 summary=None (감성·회사는 두 번째 답)"""
    numbered, shown = number_text(title, body)
    answer = ask(title, shown)
    kept, dropped, first_ok = _judge(answer, numbered, names, num_window)
    retried = not (kept and first_ok)
    first_dropped = dropped
    if retried:
        answer = ask(title, shown)
        kept, dropped, first_ok = _judge(answer, numbered, names, num_window)
    summary = " ".join(s.text for s in kept)[:MAX_SUMMARY] if kept and first_ok else None
    return GroundedResult(summary=summary, answer=answer, kept=kept, dropped=dropped, retried=retried,
                          first_dropped=first_dropped if retried else [])


def make_ask(model=MODEL):
    """실제 LLM 호출 (비용 발생). step5_summary.chain 과 같은 방식이고 llm_call 을 지나 하루 상한·비용 기록이 적용됨"""
    llm = ChatOpenAI(model=model, timeout=60, max_retries=2, max_tokens=2000)
    chain = PROMPT | llm.with_structured_output(GroundedSummary, include_raw=True)

    def ask(title, numbered_text):
        out = llm_call(lambda: chain.invoke({"numbered": numbered_text}))
        if out["parsed"] is None:
            raise ValueError(f"LLM 답이 형식에 안 맞음: {out['parsing_error']}")
        return out["parsed"]

    return ask
