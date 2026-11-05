"""로직 평가에서 찾은 결함 재발 방지 (docs/평가/로직_평가.md 2절). 임시 메모리 DB 사용, 인터넷·LLM 없음"""
import json
from datetime import datetime
from unittest import mock

from sqlalchemy import create_engine, text
from sqlalchemy.pool import StaticPool

BODY = "삼성전자가 새 공장을 짓는다고 밝혔다. 삼성전자는 내년부터 가동한다. " * 5


def _db():
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    with engine.begin() as c:
        for ddl in ("stock_info (stock_code, stock_name)", "stock_alias (stock_code, alias, alias_type)",
                    "stock_theme (stock_code, theme)", "match_setting (setting_key, setting_value)",
                    """article (article_id INTEGER PRIMARY KEY, url_key, url, press, title, description, body, keywords, companies, status,
                                summary, sentiment, model, summarized_at, retry_count DEFAULT 0, last_error, source_type DEFAULT 'NEWS',
                                channel DEFAULT 'RSS', collect_mode, published_at)""",
                    """article_stock (article_id, stock_code, is_main, sentiment, reason, match_type, relevance, evidence, matched_keywords)"""):
            c.execute(text(f"CREATE TABLE {ddl}"))
        c.execute(text("INSERT INTO stock_info VALUES ('005930', '삼성전자'), ('047810', '한국항공우주')"))
        c.execute(text("INSERT INTO stock_alias VALUES ('047810', '한국항공우주산업', 'SHORT')"))
        for k, v in (("name_weight", 0.4), ("theme_weight", 0.4), ("context_weight", 0.2), ("min_score", 0.7)):
            c.execute(text("INSERT INTO match_setting VALUES (:k, :v)"), {"k": k, "v": v})
    return engine


def _company(name="삼성전자"):
    return {"name": name, "is_main": True, "sentiment": "POSITIVE", "long_term": "NEUTRAL", "reason": "공장을 짓는다"}


def test_rematch_keeps_article_without_body():
    """본문이 지워진 기사는 규칙을 다시 볼 수 없으니 그대로 둠. 예전에 탈락한 연결이 되살아나면 안 됨"""
    from hk_llm.steps.step6_match import match_articles

    engine = _db()
    companies = json.dumps([_company()], ensure_ascii=False)
    with engine.begin() as c:
        c.execute(text("INSERT INTO article (article_id, title, body, keywords, companies, status) VALUES (:i, '삼성전자 소식', :b, '', :c, 'NO_STOCK')"),
                  [{"i": 1, "b": None, "c": companies}, {"i": 2, "b": BODY, "c": companies}])
    assert match_articles(engine, statuses=("DONE", "NO_STOCK")) == 1
    with engine.connect() as c:
        status = dict(c.execute(text("SELECT article_id, status FROM article")).all())
        linked = [r[0] for r in c.execute(text("SELECT article_id FROM article_stock"))]
    assert status == {1: "NO_STOCK", 2: "DONE"}, status
    assert linked == [2], linked


def _articles(engine, status):
    """번호가 큰 쪽이 옛 기사: 나중에 저장된 피드의 옛 기사가 새 기사를 밀어내면 안 됨"""
    with engine.begin() as c:
        c.execute(text("""INSERT INTO article (article_id, url, press, title, body, status, published_at)
                          VALUES (:i, :u, '한국경제', '제목', :b, :s, :p)"""),
                  [{"i": 1, "u": "https://www.hankyung.com/article/1", "b": BODY, "s": status, "p": "2099-01-02 09:00:00"},
                   {"i": 2, "u": "https://www.hankyung.com/article/2", "b": BODY, "s": status, "p": "2099-01-01 09:00:00"}])


def test_summary_takes_newest_published_first():
    from hk_llm.steps import step5_summary as s5

    engine = _db()
    _articles(engine, "FETCHED")
    out = s5.ArticleSummary(summary="요약", sentiment="NEUTRAL", keywords=["공장"], companies=[])
    with mock.patch.object(s5, "summarize", return_value=(out, {})):
        assert s5.summarize_articles(engine, limit=1) == 1
    with engine.connect() as c:
        assert c.execute(text("SELECT article_id FROM article WHERE status = 'SUMMARIZED'")).scalars().all() == [1]


def test_body_takes_newest_published_first():
    from hk_llm.steps import step4_body as s4

    engine = _db()
    _articles(engine, "LISTED")
    page = mock.Mock(content=f'<div id="articletxt">{BODY}</div>'.encode())
    with mock.patch.object(s4, "reachable", return_value=True), mock.patch.object(s4, "allowed", return_value=True), \
            mock.patch.object(s4, "crawl_delay", return_value=0), mock.patch.object(s4, "_get", return_value=page):
        assert s4.fetch_bodies(engine, limit=1)["FETCHED"] == 1
    with engine.connect() as c:
        assert c.execute(text("SELECT article_id FROM article WHERE status = 'FETCHED'")).scalars().all() == [1]


def test_sns_starts_after_news():
    """SNS 대상은 최근 뉴스 연결 종목이라 뉴스를 먼저 처리해야 함. 하루 꺼 둔 뒤 켜면 대상이 0개였음"""
    from hk_llm import loop

    class Stop(Exception):
        pass

    order = []
    thread = mock.Mock(side_effect=lambda **kw: mock.Mock(start=lambda: order.append("sns")))
    with mock.patch.object(loop, "get_engine"), mock.patch.object(loop.threading, "Thread", thread), \
            mock.patch.object(loop, "run", side_effect=lambda *a, **k: order.append("news") or True), \
            mock.patch.object(loop.time, "sleep", side_effect=Stop):
        try:
            loop.main()
        except Stop:
            pass
    assert order == ["news", "sns"], order


def test_body_drops_related_stock_line():
    """파이낸셜뉴스 하단 관련종목 줄이 언급 횟수·명단 판정에 세이면 안 됨. 본문 문장은 지우지 않음"""
    from hk_llm.steps.step4_body import clean

    got = clean("현대모비스가 수주했다.\n관련종목현대모비스(012330), 모비스(250060)\n관련종목 수가 늘었다는 분석이다.")
    assert got == "현대모비스가 수주했다.\n관련종목 수가 늘었다는 분석이다.", repr(got)


def test_match_name_with_parenthetical_abbreviation():
    """LLM 이 본문 표기 그대로 '한국항공우주산업(KAI)' 로 뽑아도 연결 (실행마다 표기가 달라 D080 이 흔들렸음)"""
    from hk_llm.steps.step6_match import load_dictionary, match_one, norm

    dictionary = load_dictionary(_db())
    found = match_one([_company("한국항공우주산업(KAI)")], [], dictionary)
    assert [f[0] for f in found] == ["047810"], found
    assert norm("삼성전자(소속 임원)") != norm("삼성전자"), "본문 비교용 norm 은 괄호 내용을 지우지 않음 (언급 횟수가 줄면 안 됨)"


def test_disclosure_has_no_relevance():
    """공시는 기사 안 중심도를 재지 않음. 1.00 으로 넣으면 관련도순을 독점함"""
    from hk_llm.core.config import KST
    from hk_llm.steps.dart import save_disclosures

    engine = _db()
    row = {"rcept_no": "20261105000001", "rcept_dt": "20261105", "stock_code": "005930", "corp_name": "삼성전자", "report_nm": "단일판매 공급계약"}
    assert save_disclosures(engine, [row], datetime(2026, 11, 5, 9, tzinfo=KST)) == 1
    with engine.connect() as c:
        assert c.execute(text("SELECT relevance FROM article_stock")).scalar() is None
