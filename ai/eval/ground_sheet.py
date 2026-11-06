"""사람 판정 시트 만들기 (설계 7.1·7.3): 기사 원문을 보면서 요약 문장마다 판정하는 HTML. 기사 본문이 들어가므로 data/eval/ground/ (Git 제외)

    python -m eval.ground_sheet sample            (ai 폴더에서) → sheet_sample.html, dropped_sample.html, key_sample.json, items_sample.json
    python -m eval.ground_sheet sample recheck    → recheck_sample.html (무작위 10건을 다시 판정해 자기 일치율을 재는 시트. 판정 2일 이상 뒤에)

- 1단계 sheet: 지금 방식과 새 방식의 최종 문장만 A/B 로 보여 줌. 방식 이름·근거 번호·버린 문장은 숨김. A/B 는 기사마다 무작위
  새 방식 문장 = 숫자 범위 두 가지(w1·w0) 중 하나라도 통과시킨 문장의 합 (문장마다 한 번만 판정). 채점 때 방식별로 다시 나눔
- 2단계 dropped: 새 방식이 버린 문장만 따로 판정 (가림 불필요)
- 판정은 화면 아래 "파일로 저장" → data/eval/ground/ 폴더로 옮겨 둠 (judgments_sheet-<이름>.json 등 받은 이름 그대로). 판정은 브라우저(localStorage)에도 자동 저장
"""
import html
import json
import random
import re
import sys
from pathlib import Path

from hk_llm.steps.step6_match import norm, sentences

SEED = 20261107
DIR = Path(__file__).parent.parent / "data" / "eval" / "ground"
ERROR_TYPES = ["회사·숫자", "서술", "시간·장소", "인과", "원문에 없음", "문법", "확정 단정"]  # FRANK 유형 + 확정 단정(예정·진행·목적·가능을 사실로 씀, 개발용 10건에서 확인)


def _new_sentences(new):
    """새 방식의 두 숫자 범위 중 하나라도 통과시킨 문장 (순서 유지, 중복 제거)"""
    out = []
    for k in ("w1", "w0"):
        for s in new[k]["kept"]:
            text_ = re.sub(r"\s*\[\d+\]", "", s["text"]).strip()  # 근거 번호표는 새 방식만 만들어서 남아 있으면 A/B 가림이 샘
            if text_ not in out:
                out.append(text_)
    return out


def build_sheet(results, articles, seed=SEED):
    """(항목 목록, A/B 정답표, 건너뛴 url_key). 지금 방식이나 새 방식이 실패한 기사는 뺌"""
    rng, body = random.Random(seed), {a["url_key"]: a for a in articles}
    items, key, skipped = [], {}, []
    for r in results:
        if "error" in r["old"] or "error" in r["new"]:
            skipped.append(r["url_key"])
            continue
        sides = [("old", sentences(r["old"]["summary"] or "")), ("new", _new_sentences(r["new"]))]
        if rng.random() < 0.5:
            sides.reverse()
        a, aid = body[r["url_key"]], f"a{len(items)}"
        items.append({"id": aid, "url_key": r["url_key"], "title": r["title"], "press": a.get("press", ""),
                      "body": a.get("body", ""), "A": sides[0][1], "B": sides[1][1]})
        key[aid] = {"url_key": r["url_key"], "A": sides[0][0], "B": sides[1][0]}
    return items, key, skipped


def build_dropped_sheet(results):
    """새 방식이 버린 문장 (기사마다 같은 문장은 한 번만, 다시 요청 전 첫 답에서 버린 것 포함)"""
    out = []
    for r in results:
        if "error" in r["new"]:
            continue
        seen = set()
        for k in ("w1", "w0"):
            for text_, why in r["new"][k]["dropped"] + r["new"][k].get("first_dropped", []):
                if text_ not in seen:
                    seen.add(text_)
                    out.append({"id": f"d{len(out)}", "url_key": r["url_key"], "title": r["title"], "sentence": text_, "reason": why})
    return out


def _has_key(text_, names):
    """판정 필터용: 두 자리 이상 숫자가 있거나 종목 사전 이름(3글자 이상)이 있는 문장 = 코드 검사와 같은 기준으로 숫자·회사가 든 문장"""
    if any(len(n.replace(",", "")) >= 2 for n in re.findall(r"\d[\d,]*(?:\.\d+)?", text_)):
        return True
    return any(len(n) >= 3 and n in norm(text_) for n in (names or ()))


def _radio(id_, field, options):
    return "".join(f'<label><input type="radio" name="{id_}-{field}" data-id="{id_}" data-f="{field}" value="{v}"> {label}</label>'
                   for v, label in options)


YES_NO = [("yes", "예"), ("no", "아니오")]


def _sentence_row(id_, text_, key=False):
    errors = "".join(f"<option>{e}</option>" for e in ERROR_TYPES)
    return f"""<li class="{'s key' if key else 's'}"><div class="t">{html.escape(text_)}</div><div class="act">
<span>원문 근거 {_radio(id_, 'grounded', [('yes', '있음'), ('no', '없음')])}</span>
<span>오류 유형 <select data-id="{id_}" data-f="error"><option value="">-</option>{errors}</select></span>
<span><label><input type="checkbox" data-id="{id_}" data-f="swapped"> 대상 바뀜 (숫자·회사가 다른 대상의 것)</label></span>
<span>중심 내용 {_radio(id_, 'central', YES_NO)}</span></div></li>"""


def _side(item, side, names=None):
    rows = "".join(_sentence_row(f"{item['id']}{side}{k}", s, _has_key(s, names)) for k, s in enumerate(item[side])) or "<li class='s'>(요약 없음)</li>"
    return f"<div class='side'><h3>요약 {side}</h3><ol>{rows}</ol></div>"


def _card(item, names=None):
    aid = item["id"]
    return f"""<section class="card"><h2>{html.escape(item['title'])}</h2><p class="meta">{html.escape(item['press'])}</p>
<details><summary>기사 원문 전체</summary><p class="body">{html.escape(item['body'])}</p></details>
<div class="sides">{_side(item, 'A', names)}{_side(item, 'B', names)}</div>
<div class="act art">핵심 빠짐: A {_radio(aid + 'A', 'missing', YES_NO)} B {_radio(aid + 'B', 'missing', YES_NO)}
<input data-id="{aid}" data-f="missing_note" placeholder="무엇이 빠졌나">
<br>원문 자체 오류를 그대로 옮김: A {_radio(aid + 'A', 'carried', YES_NO)} B {_radio(aid + 'B', 'carried', YES_NO)}</div></section>"""


def _dropped_card(d, body):
    return f"""<section class="card"><h2>{html.escape(d['title'])}</h2><p class="meta">버려진 이유(코드): {html.escape(d['reason'])}</p>
<p class="t">{html.escape(d['sentence'])}</p>
<details><summary>기사 원문 전체</summary><p class="body">{html.escape(body)}</p></details>
<div class="act">원문 기준으로 이 문장은 틀렸나(정당하게 버림) {_radio(d['id'], 'wrong', YES_NO)}</div></section>"""


def render_sheet(items, title, storage_key, dropped=None, bodies=None, names=None):
    cards = [_dropped_card(d, (bodies or {}).get(d["url_key"], "")) for d in dropped] if dropped is not None else [_card(i, names) for i in items]
    return PAGE.replace("{{title}}", html.escape(title)).replace("{{key}}", storage_key).replace("{{cards}}", "\n".join(cards))


def main(argv):
    name = argv[0] if argv else "sample"
    articles = json.loads((DIR / f"{name}.json").read_text(encoding="utf-8"))
    results = json.loads((DIR / f"result_{name}.json").read_text(encoding="utf-8"))
    items, key, skipped = build_sheet(results, articles)
    try:
        from hk_llm.core.db import get_engine
        from hk_llm.steps.step6_match import load_dictionary
        names = load_dictionary(get_engine())[0]
    except Exception as e:  # DB 가 꺼져 있어도 시트는 만들되 필터가 숫자만 봄
        print("종목 사전을 못 불러옴 (필터는 숫자 문장만 표시):", str(e)[:80])
        names = {}
    if "recheck" in argv:  # 같은 기사 무작위 10건을 순서를 섞어 다시 판정 (자기 일치율). 문장 번호는 그대로라 판정끼리 비교됨
        pick = random.Random(SEED + 1).sample(items, min(10, len(items)))
        (DIR / f"recheck_{name}.html").write_text(render_sheet(pick, f"재판정 {name}", f"recheck-{name}", names=names), encoding="utf-8")
        print(f"재판정 {len(pick)}건 → recheck_{name}.html")
        return
    (DIR / f"sheet_{name}.html").write_text(render_sheet(items, f"요약 판정 {name}", f"sheet-{name}", names=names), encoding="utf-8")
    dropped = build_dropped_sheet(results)
    bodies = {a["url_key"]: a["body"] for a in articles}
    (DIR / f"dropped_{name}.html").write_text(render_sheet([], f"버린 문장 판정 {name}", f"dropped-{name}", dropped, bodies), encoding="utf-8")
    (DIR / f"dropped_{name}.json").write_text(json.dumps(dropped, ensure_ascii=False, indent=1), encoding="utf-8")
    (DIR / f"key_{name}.json").write_text(json.dumps(key, ensure_ascii=False, indent=1), encoding="utf-8")
    (DIR / f"items_{name}.json").write_text(json.dumps([{k: v for k, v in i.items() if k != "body"} for i in items], ensure_ascii=False, indent=1),
                                            encoding="utf-8")
    print(f"판정 {len(items)}건(건너뜀 {len(skipped)}), 버린 문장 {len(dropped)}개 → {DIR}")


PAGE = """<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{{title}}</title><style>
:root{--bg:#F7F8FA;--card:#fff;--text:#1D2939;--muted:#667085;--line:#E4E7EC;--accent:#155EEF}
@media (prefers-color-scheme:dark){:root{--bg:#0F1115;--card:#181B21;--text:#E6E8EB;--muted:#98A2B3;--line:#2A2F37;--accent:#6E9BFF}}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 system-ui,'Malgun Gothic',sans-serif}
main{max-width:1100px;margin:0 auto;padding:16px}h1{font-size:20px}.guide{color:var(--muted);font-size:14px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:12px 0}
.card h2{font-size:16px;margin:0 0 4px}.meta{color:var(--muted);font-size:13px;margin:0}.body{font-size:14px;white-space:pre-wrap}
.sides{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media (max-width:800px){.sides{grid-template-columns:1fr}}
.side h3{font-size:14px;margin:8px 0}.side ol{padding-left:0;list-style:none;margin:0}
.s{border-top:1px dashed var(--line);padding:8px 0}.t{font-size:15px}.act{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:13px;color:var(--muted);margin-top:4px}
.act label{margin-right:6px;color:var(--text)}.art{border-top:1px solid var(--line);padding-top:8px}
input[data-f=missing_note]{flex:1;min-width:160px;padding:4px 6px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text)}
select{background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:6px}
body.only-key .s:not(.key){display:none}
.bar{position:sticky;bottom:0;background:var(--card);border-top:1px solid var(--line);padding:10px 16px;display:flex;gap:12px;align-items:center}
button{background:var(--accent);color:#fff;border:0;border-radius:8px;padding:8px 14px;font-size:15px;cursor:pointer}
</style></head><body><main><h1>{{title}}</h1>
<p class="guide">기사 원문을 열어 보며 요약 문장마다 판정합니다. 어느 방식이 만든 요약인지는 숨겨져 있습니다. 판정은 이 브라우저에 자동 저장됩니다.
끝나면 아래 "파일로 저장"을 눌러 받은 파일을 data/eval/ground/ 폴더로 옮겨 주세요.</p>
{{cards}}
</main><div class="bar"><label><input type="checkbox" id="onlykey"> 숫자·회사가 든 문장만 보기</label><span id="cnt"></span><button id="save">파일로 저장</button><button id="copy">결과 복사</button></div>
<script>
const KEY='ground-{{key}}';
function result(){const out={};document.querySelectorAll('[data-id]').forEach(e=>{const id=e.dataset.id,f=e.dataset.f;let v=null;
 if(e.type==='radio'){if(!e.checked)return;v=e.value}else if(e.type==='checkbox'){if(!e.checked)return;v=true}else{v=e.value.trim();if(!v)return}
 (out[id]=out[id]||{})[f]=v});return out}
function update(){const r=result();document.getElementById('cnt').textContent=`판정한 칸 ${Object.keys(r).length}개`;try{localStorage.setItem(KEY,JSON.stringify(r))}catch(e){}}
try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');document.querySelectorAll('[data-id]').forEach(e=>{const v=(s[e.dataset.id]||{})[e.dataset.f];if(v==null)return;
 if(e.type==='radio'){e.checked=e.value===v}else if(e.type==='checkbox'){e.checked=!!v}else{e.value=v}})}catch(e){}
document.addEventListener('input',update);
document.getElementById('onlykey').onchange=e=>document.body.classList.toggle('only-key',e.target.checked);
document.addEventListener('change',e=>{if(e.target.dataset.f==='swapped'&&e.target.checked){const s=document.querySelector(`select[data-id="${e.target.dataset.id}"][data-f=error]`);if(s&&!s.value)s.value='회사·숫자'}update()});
update();
document.getElementById('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(result(),null,1)],{type:'application/json'}));a.download='judgments_'+KEY.replace('ground-','')+'.json';a.click()};
document.getElementById('copy').onclick=async()=>{const t=JSON.stringify(result());try{await navigator.clipboard.writeText(t);document.getElementById('copy').textContent='복사됨'}catch(e){prompt('이 글을 복사하세요',t)}};
</script></body></html>"""


if __name__ == "__main__":
    main(sys.argv[1:])
