# -*- coding: utf-8 -*-
r"""출력 검사 — 뷰어의 **실제 렌더 함수**로 글자를 그려 보고, 화면에 LaTeX 가 날것으로 남는지 잰다.

    python tools/buildlib/checks_render_output.py          # 전 과목 전 장, 걸린 자리만
    python tools/buildlib/checks_render_output.py --count  # 장별 건수만

잰다: 독자에게 보이는 문자열마다 뷰어가 쓰는 렌더러(`renderMath` 또는 `fmtText`)를 `site/template/src/math.js` 에서
  그대로 읽어 node 로 돌리고, 태그를 걷은 결과 글자에 `\(`·`\)`·`\frac`·`\rho` 가 남으면 신고한다.
  입력(JSON)이 아니라 출력(렌더된 글자)을 보므로, 렌더러가 구분자를 모르는 필드·줄바꿈이 수식
  스팬을 가르는 자리처럼 **입력 검사의 등록표 밖**에서 새는 것도 잡는다(E19 — 전전 ch01 의
  `solutionTemplate` `\(R = \frac{ρℓ}{A}\)` 는 `renderMath` 가 `\(` 를 안 벗겨 화면에 그대로 나갔다.
  입력 자는 그 필드를 「통째로 LaTeX」로 보고 건너뛰었다).
렌더러 고르기: `is_whole_math_field` 이거나 `latex`·`equations`·`solutionTemplate` 이면 `renderMath`,
  나머지는 `fmtText`. 건너뛰는 것: 비표시 메타(`MATH_BLOB_NON_RENDERED_KEYS`)·`svg`·`changeNote`·
  `id`, 그리고 **템플릿 소스에 이름이 한 번도 안 나오는 키**(`anchorText` 처럼 빌드만 쓰는 키 —
  뷰어가 그 이름을 모르면 화면에 그릴 수 없다).
못 보는 것: 뷰어가 `esc()` 로만 찍는 필드(여기선 `fmtText` 로 그려 보므로 관대하다) ·
  `variables` 의 키 · 렌더는 되는데 틀리게 되는 경우 · node 가 없는 환경(그때는 error 한 줄).
"""
from collections import deque
import atexit
import glob
import json
import os
import re
import subprocess
import sys
import threading
from html.parser import HTMLParser

if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from buildlib.checks_content import (MATH_BLOB_NON_RENDERED_KEYS, is_whole_math_field,  # noqa: E402
                                     iter_visible_texts)
from buildlib.viewer_src import assemble, assemble_v26  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MATH_JS = os.path.join(ROOT, "site", "template", "src", "math.js")
V26_PRE_JS = os.path.join(ROOT, "site", "template", "src_v26", "v26_pre.js")

# 화면에 남으면 안 되는 수식 명령과 내부 표 참조 토큰.
LEAK_TOKENS = ("\\(", "\\)", "\\frac", "\\rho", "[[table:")
V26_LEAK_TOKENS = LEAK_TOKENS + ("[object Object]", ":::mx", ":::cmp", ":::chain", ":::detail")
_V26_SCAN_TRIGGERS = ("\\", "[[table:", "[object Object]", "___BLANK_", ":::", "$$")
_V26_WELL_FORMED_BLANK_RE = re.compile(r"___BLANK_[A-Za-z0-9_]+___")
_V26_SOLTPL_SLOT_RE = re.compile(r"___@?[A-Za-z0-9_]+___")
# 넷만 보면 그 밖의 명령이 새도 통과한다(2026-09-27 유체 ch01 「\mathrmN/m2」 — 잡았다던 것은 위 넷이었다).
# 화면 글자에 남은 `\낱말` 은 전부 센다. 못 보는 것: 역슬래시 없이 틀리게 그려진 것.
LEAK_COMMAND = re.compile(r"\\[A-Za-z]+")
LEAK_SYMBOL = re.compile(r"\\[^A-Za-z0-9\s\\]")
# 뒤에 빈칸·줄 끝이 오는 짝 없는 역슬래시 — 위 둘이 빈칸을 빼서 `:::mx` 사슬 머리 「(1, 1):\ 」 가 화면에 남아도 통과했다
# (2026-11-20 공수2 8장 1절). 인라인 식을 쉼표에서 가르다 `\,` 의 `\` 만 조각 끝에 남은 꼴도 이것이다.
# 태그를 걷으면 사슬 머리 `\` 뒤에 행렬 칸 숫자가 바로 붙으므로(「(1, 1):\2」) 숫자 앞도 센다 — 위 두 자가 숫자를 뺀다.
LEAK_BARE = re.compile(r"\\(?=[\s0-9]|$)")
RENDER_MATH_KEYS = ("latex", "equations", "solutionTemplate")
V26_WHOLE_MATH_KEYS = ("latex", "equations", "equation", "formula")
V26_INLINE_ONE_KEYS = frozenset({
    "anchor", "heading", "title", "question", "prerequisite", "nextLink",
    "belief", "refute", "model", "focusNote", "verdict", "label", "given",
    "explain", "note", "kicker", "footnote", "btn", "chain", "tabLabel", "ans",
})
_SKIP_KEYS = MATH_BLOB_NON_RENDERED_KEYS | {"svg", "changeNote", "id"}

_KATEX_CANDIDATES = (
    os.path.join(ROOT, "tools", "v2", "node_modules", "katex", "dist", "katex.min.js"),
    os.path.join(ROOT, "site", "_assets", "katex.min.js"),
    os.path.join(ROOT, "site", "_assets", "katex", "katex.min.js"),
)
_KATEX_JS = next((p for p in _KATEX_CANDIDATES if os.path.isfile(p)), _KATEX_CANDIDATES[0]).replace("\\", "/")
_MACROS_JSON = os.path.join(ROOT, "tools", "v2", "macros.json").replace("\\", "/")

_JS_DRIVER = (
    "var location = {hostname: 'probe', protocol: 'http:'};\n"
    "var LOCAL_PORTS = {};\n"
    "var katex = require(" + json.dumps(_KATEX_JS) + ");\n"
    "var __V2_MACROS = JSON.parse(require('fs').readFileSync(" + json.dumps(_MACROS_JSON) + ", 'utf8'));\n"
    "var window = {__V2: 1, __V2_MACROS: __V2_MACROS, katex: katex};\n"
)
_JS_V26_DRIVER = (
    _JS_DRIVER
    + "var CH = {chapterNumber: 1};\n"
    + "var CURRENT_SUBJECT = '';\n"
    + "var APP = {mode: 'lecture'};\n"
)
# 뷰어 코드는 명령줄 길이 상한(Windows 32K)을 넘으므로 stdin 첫 줄로 받아 eval 한다 — 파일을 안 쓴다.
_JS_LOADER = r"""
var rl = require('readline').createInterface({input: process.stdin}), ready = false;
rl.on('line', function(line){
  if (!ready) { (0, eval)(JSON.parse(line)); ready = true; return; }
  var items = JSON.parse(line), out = [];
  for (var i = 0; i < items.length; i++) {
    var html = items[i][0] === 'math' ? renderMath(items[i][1]) : fmtText(items[i][1]);
    out.push(items[i][2] === 'html' ? String(html) : String(html).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&'));
  }
  process.stdout.write(JSON.stringify(out) + '\n');
});
"""
# v2.6 실렌더러(`v26_pre.js`) 로더 — KaTeX 의 숨김 MathML(<annotation> 원문 TeX)을 제거한 가시 텍스트와 HTML 을 돌려준다.
_JS_V26_LOADER = r"""
var rl = require('readline').createInterface({input: process.stdin}), ready = false;
function stripVisible(html) {
  var s = String(html == null ? '' : html);
  s = s.replace(/<span class="katex-mathml">[\s\S]*?<\/span>/g, '');
  s = s.replace(/<[^>]*>/g, '');
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}
function renderV26SolTpl(raw) {
  var lines = String(raw == null ? '' : raw).replace(/\r\n/g, '\n').split('\n');
  var parts = [];
  for (var i = 0; i < lines.length; i++) {
    var ln = lines[i].trim();
    if (!ln) continue;
    ln = ln.replace(/___@?[A-Za-z0-9_]+___/g, '□');
    if (ln.indexOf(':::mx') === 0 || (/(?:^|[^A-Za-z\\])(?:mat|det)\(/.test(ln) && typeof v26ConvertMxDslToTex === 'function')) {
      ln = v26ConvertMxDslToTex(ln);
    }
    if (ln.indexOf('\\(') !== -1 || ln.indexOf('\\[') !== -1 || v26HasBareTex(ln)) {
      parts.push(v26RenderWholeMath(ln));
    } else {
      parts.push(fmtOne(ln));
    }
  }
  return parts.join('\n');
}
rl.on('line', function(line){
  if (!ready) { (0, eval)(JSON.parse(line)); ready = true; return; }
  var items = JSON.parse(line), out = [];
  for (var i = 0; i < items.length; i++) {
    var kind = items[i][0], txt = items[i][1], mode = items[i][2];
    var html;
    if (kind === 'katex') html = v26KatexToString(txt, false);
    else if (kind === 'math') html = v26RenderWholeMath(txt);
    else if (kind === 'soltpl') html = renderV26SolTpl(txt);
    else if (kind === 'one') html = fmtOne(txt);
    else html = fmtText(txt);
    var sHtml = String(html == null ? '' : html);
    if (mode === 'html') out.push(sHtml);
    else if (mode === 'both') out.push([sHtml, stripVisible(sHtml)]);
    else out.push(stripVisible(sHtml));
  }
  process.stdout.write(JSON.stringify(out) + '\n');
});
"""

RENDER_BATCH_SIZE = 200  # 고른 값: 다중 장 연속 실행 시 단일 파이프 줄 크기 상한 억제(Windows 파이프 데드락 방지)
STDERR_RING_LIMIT = 20   # 고른 값: 비동기 stderr 드레인 링버퍼 최근 줄 수(4KB 파이프 버퍼 포화 차단 + 오류 진단 보존)

_proc = None
_stderr_tail = deque(maxlen=STDERR_RING_LIMIT)
_proc_v26 = None
_stderr_tail_v26 = deque(maxlen=STDERR_RING_LIMIT)
_template_names = None
_template_names_v26 = None


def _drain_stderr(stream, sink):
    try:
        for ln in stream:
            sink.append(ln)
    except Exception:
        pass


def viewer_render_js():
    """수식 렌더 함수 모음 `site/template/src/math.js` 통째 + node 용 전역 몇 개. 파일이 없으면 OSError(조용히 비지 않게)."""
    with open(MATH_JS, encoding="utf-8") as fh:
        return _JS_DRIVER + fh.read() + "\n"


def viewer_v26_render_js():
    """v2.6 실제 렌더 함수 모음 `site/template/src_v26/v26_pre.js` 통째 + KaTeX·node 용 전역."""
    with open(V26_PRE_JS, encoding="utf-8") as fh:
        return _JS_V26_DRIVER + fh.read() + "\n"


def is_v26_chapter(ch):
    """Stage 3 v2.6 스키마 장 여부."""
    return isinstance(ch, dict) and str(ch.get("schemaVersion", "")).strip() == "2.6"


def _template_src():
    return assemble()


def _template_src_v26():
    return assemble_v26()


def _renderer():
    global _proc
    if _proc is None or _proc.poll() is not None:
        js = viewer_render_js()
        _stderr_tail.clear()
        _proc = subprocess.Popen(["node", "-e", _JS_LOADER], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                 stderr=subprocess.PIPE, text=True, encoding="utf-8")
        atexit.register(lambda: _proc and _proc.poll() is None and _proc.terminate())
        threading.Thread(target=_drain_stderr, args=(_proc.stderr, _stderr_tail), daemon=True).start()
        _proc.stdin.write(json.dumps(js) + "\n")
        _proc.stdin.flush()
    return _proc


def _renderer_v26():
    global _proc_v26
    if _proc_v26 is None or _proc_v26.poll() is not None:
        js = viewer_v26_render_js()
        _stderr_tail_v26.clear()
        _proc_v26 = subprocess.Popen(["node", "-e", _JS_V26_LOADER], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     stderr=subprocess.PIPE, text=True, encoding="utf-8")
        atexit.register(lambda: _proc_v26 and _proc_v26.poll() is None and _proc_v26.terminate())
        threading.Thread(target=_drain_stderr, args=(_proc_v26.stderr, _stderr_tail_v26), daemon=True).start()
        _proc_v26.stdin.write(json.dumps(js) + "\n")
        _proc_v26.stdin.flush()
    return _proc_v26


def _render_chunk(chunk):
    proc = _renderer()
    proc.stdin.write(json.dumps(chunk, ensure_ascii=False) + "\n")
    proc.stdin.flush()
    line = proc.stdout.readline()
    if not line:
        raise RuntimeError("뷰어 렌더러(node)가 응답하지 않았다: " + "".join(_stderr_tail)[-300:])
    return json.loads(line)


def _render_v26_chunk(chunk):
    proc = _renderer_v26()
    proc.stdin.write(json.dumps(chunk, ensure_ascii=False) + "\n")
    proc.stdin.flush()
    line = proc.stdout.readline()
    if not line:
        raise RuntimeError("v2.6 뷰어 렌더러(node)가 응답하지 않았다: " + "".join(_stderr_tail_v26)[-300:])
    return json.loads(line)


def render_texts(items):
    """[(kind, text)] → 태그를 걷은 화면 글자 목록. kind 는 'math'(renderMath) 또는 'text'(fmtText)."""
    seq = list(items)
    if not seq:
        return []
    out = []
    for i in range(0, len(seq), RENDER_BATCH_SIZE):
        out.extend(_render_chunk(seq[i:i + RENDER_BATCH_SIZE]))
    return out


def render_v26_texts(items):
    """[(kind, text[, mode])] → v2.6 실렌더러(`v26_pre.js`) 출력 목록."""
    seq = list(items)
    if not seq:
        return []
    out = []
    for i in range(0, len(seq), RENDER_BATCH_SIZE):
        out.extend(_render_v26_chunk(seq[i:i + RENDER_BATCH_SIZE]))
    return out


def _segments(where):
    return [re.sub(r"\[[^\]]*\]", "", s) for s in where.split("/")]


def template_knows(key):
    """템플릿 소스에 그 키 이름이 낱말로 나오나 — 안 나오면 뷰어는 그 필드를 못 그린다."""
    global _template_names
    if _template_names is None:
        _template_names = set(re.findall(r"[A-Za-z_]\w*", _template_src()))
    return key in _template_names


def template_knows_v26(key):
    """v2.6 템플릿(`viewer_v26.template.html` + `src_v26/*`) 소스에 그 키 이름이 나오나."""
    global _template_names_v26
    if _template_names_v26 is None:
        _template_names_v26 = set(re.findall(r"[A-Za-z_]\w*", _template_src_v26()))
    return key in _template_names_v26


def renderer_for(where, knows=None):
    """그 트레일을 뷰어가 어느 렌더러로 그리나 — None 은 화면에 안 나가는 필드."""
    segments = _segments(where)
    if any(s in _SKIP_KEYS for s in segments):
        return None
    key = segments[-1]
    if not (knows or template_knows)(key):
        return None
    if key in RENDER_MATH_KEYS or is_whole_math_field(key, where.rsplit("/", 1)[0]):
        return "math"
    return "text"


def renderer_for_v26(where, knows=None, blob=""):
    """v2.6 트레일에 대응하는 `v26_pre.js` 렌더러 종류('katex'|'math'|'soltpl'|'one'|'text'|None)."""
    segments = _segments(where)
    if any(s in _SKIP_KEYS for s in segments):
        return None
    key = segments[-1]
    if not (knows or template_knows_v26)(key):
        return None
    if key == "solutionTemplate":
        return "soltpl"
    if key == "chunks":
        return "math" if ("\\(" in blob or "\\[" in blob) else "katex"
    if (key in V26_WHOLE_MATH_KEYS
            or (key == "eq" and ("derivations" in segments or "gates" in segments))
            or is_whole_math_field(key, where.rsplit("/", 1)[0])):
        return "math"
    if key in V26_INLINE_ONE_KEYS:
        return "one"
    return "text"


def _prep_for_render(where, kind, blob, for_leak=False):
    """V2 빌드(mathc)와 같은 전처리를 적용한다 — math 필드의 혼합 줄은 \\(...\\) 로 가르고,
    누출 검사(for_leak)는 KaTeX 호환 치환(\\cancelto · \\' · \\text{·})까지 반영한다(슬래시/분수 자는 원문 슬래시 유지)."""
    from v2.mathc import compile_soltpl, _match_close, BS
    if kind == "math":
        blob = compile_soltpl(blob, run_normalize=False)
    if for_leak:
        # KaTeX 미지원 표기를 빌드 mathc.normalize 와 동일하게 변환(슬래시는 건드리지 않음)
        blob = blob.replace(BS + "'", "'")
        for _ in range(6):
            b2 = re.sub(r"\\text\{([^{}]*?)·([^{}]*?)\}",
                        lambda m: BS + "text{" + m.group(1) + "}" + BS + "cdot" + BS + "text{" + m.group(2) + "}", blob)
            if b2 == blob:
                break
            blob = b2
        while BS + "cancelto{" in blob:
            i = blob.find(BS + "cancelto{")
            a0 = i + len(BS + "cancelto")
            a1 = _match_close(blob, a0)
            if a1 < 0 or a1 + 1 >= len(blob) or blob[a1 + 1] != "{":
                break
            b1 = _match_close(blob, a1 + 1)
            if b1 < 0:
                break
            blob = blob[:i] + BS + "underbrace{" + BS + "cancel{" + blob[a1 + 2:b1] + "}}_{" + blob[a0 + 1:a1] + "}" + blob[b1 + 1:]
    return blob


def _leak_core(ch, knows=None):
    """렌더된 화면 글자에 LaTeX 가 날것으로 남은 자리. 판정선은 모듈 독스트링이 정본."""
    todo = []
    for where, blob in iter_visible_texts(ch):
        if "\\" not in blob and "[[table:" not in blob:
            continue
        kind = renderer_for(where, knows)
        if kind:
            todo.append((where, kind, blob, _prep_for_render(where, kind, blob, for_leak=True)))
    if not todo:
        return []
    try:
        shown = render_texts([[kind, prepped] for _w, kind, _b, prepped in todo])
    except (OSError, RuntimeError, ValueError) as exc:
        return ["[render_leak] 출력 검사를 못 돌렸다 — " + str(exc)[:200]]
    out = []
    for (where, kind, blob, _p), text in zip(todo, shown):
        leaked = sorted({tok for tok in LEAK_TOKENS if tok in text}
                        | set(LEAK_COMMAND.findall(text)) | set(LEAK_SYMBOL.findall(text))
                        | ({"\\␣"} if LEAK_BARE.search(text) else set()))
        if leaked:
            out.append(where + ": 화면에 LaTeX 가 날것으로 남는다 " + repr(leaked)
                       + " (렌더러 " + ("renderMath" if kind == "math" else "fmtText") + ")"
                       + " — 산문의 `\\(…\\)` 는 한 줄 안에서 닫을 것: " + repr(blob[:60]))
    return out


def _leak_core_v26(ch, knows=None):
    r"""v2.6 장의 모든 가시 문자열을 실제 뷰어 렌더러(`site/template/src_v26/v26_pre.js`)에 통과시켜
    날 LaTeX(`\phi` 등)·`[object Object]`·`.katex-error`·미치환 토큰(`___BLANK_`, `:::mx`)을 100% 차단한다."""
    todo = []
    for where, blob in iter_visible_texts(ch):
        if not any(tok in blob for tok in _V26_SCAN_TRIGGERS):
            continue
        kind = renderer_for_v26(where, knows, blob=blob)
        if not kind:
            continue
        segs = _segments(where)
        test_blob = blob
        if segs[-1] == "text" and ("workedExample" in segs or "workedExamples" in segs):
            test_blob = _V26_WELL_FORMED_BLANK_RE.sub("□", test_blob)
        todo.append((where, kind, blob, test_blob))
    if not todo:
        return []
    try:
        shown = render_v26_texts([[kind, tb, "both"] for _w, kind, _b, tb in todo])
    except (OSError, RuntimeError, ValueError) as exc:
        return ["[render_leak_v26] 출력 검사를 못 돌렸다 — " + str(exc)[:200]]
    out = []
    for (where, kind, blob, _tb), (html, text) in zip(todo, shown):
        leaked = ({tok for tok in V26_LEAK_TOKENS if tok in text}
                  | set(LEAK_COMMAND.findall(text)) | set(LEAK_SYMBOL.findall(text)))
        if LEAK_BARE.search(text):
            leaked.add("\\␣")
        if "___BLANK_" in text:
            leaked.add("___BLANK_")
        if "[object Object]" in html:
            leaked.add("[object Object]")
        if "katex-error" in html:
            leaked.add(".katex-error")
        if leaked:
            out.append(where + ": v2.6 화면 출력 결함 " + repr(sorted(leaked))
                       + " (v26_pre.js " + kind + ")"
                       + " — 원문: " + repr(blob[:60]))
    return out


def render_leak_issues(ch, knows=None):
    """출력 검사 전체 — LaTeX 날것·v2.6 출력 결함 자 + 숫자 분수 자 + (`unitNotation: mathrm` 선언 과목만) 화면 슬래시 자."""
    out = _leak_core_v26(ch, knows) if is_v26_chapter(ch) else _leak_core(ch, knows)
    out.extend(render_digit_fraction_issues(ch, knows))             # 화면 글자에 남은 숫자 분수(2026-12-05)
    from buildlib import checks_content as _cc                      # 순환 임포트 회피
    if _cc._unit_notation == "mathrm":
        out.extend(render_slash_issues(ch, knows))
    return out


render_output_issues = render_leak_issues



# ── 화면 출력 기준 슬래시 분수 자 (신설 2026-11-24 · 사용자 「b=B/m 여태 몇번 지적했는지」) ──────────
# 무엇을 재나: 뷰어가 그린 수식 글자에 남은 `/` 의 개수가 **단위 묶음(`\mathrm{}`·`\text{}`) 안 슬래시 개수**를
#   넘는가. 원문 자(`math_slash_fraction_issues`)는 `\( \)` 안만 보고 단위를 이름으로 추측하지만, 이 자는 화면에
#   찍힌 결과를 본다 — `latex`·`equations` 처럼 `\( \)` 가 없는 수식 필드와 렌더가 바꾸는 꼴까지 같은 판정선이다.
# 문턱: 위첨자·아래첨자 안 슬래시(`e^{-ax/2}`)는 센다고 하지 않는다(원문 자와 같은 관례). 단위 묶음 안 슬래시는
#   「단위」로 선언된 것이므로 허용 수로 뺀다.
# 못 보는 것: 어느 슬래시가 단위 것인지 자리로는 못 짝짓는다(개수만 비교) · 로만체/이탤릭은 렌더 결과에 안 남는다.
#   그래서 `unitNotation: mathrm` 선언 과목에서만 error 로 켠다(그 과목은 단위가 전부 `\mathrm{}` 라 개수가 맞는다).
_UNIT_GROUP_RE = re.compile(r"\\(?:mathrm|text|operatorname)\s*\{(?:[^{}]|\{[^{}]*\})*\}")


class _MathSlashCounter(HTMLParser):
    """`imath`/`katex` 스팬 안(또는 통째 수식)에서 `katex-mathml`·sup·sub(KaTeX msupsub 포함) 밖 글자의 `/` 를 센다."""

    def __init__(self, whole):
        super().__init__()
        self.whole, self.stack, self.count = whole, [], 0

    def handle_starttag(self, tag, attrs):
        cls = (dict(attrs).get("class") or "").split()
        self.stack.append((tag, ("imath" in cls or "katex" in cls), "msupsub" in cls, "katex-mathml" in cls))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break

    def handle_data(self, data):
        if any(t in ("sup", "sub") or sup or mml for t, _m, sup, mml in self.stack):
            return
        if self.whole or any(m for _t, m, _s, _mml in self.stack):
            self.count += data.count("/")


def _unit_slash_count(blob):
    r"""원문에서 단위로 선언된 슬래시 수 — 단위 묶음 안(`\mathrm{N/m}`)과 묶음 사이(`\mathrm{m}/\mathrm{s}` ·
    `1/\mathrm{s}` · `\mathrm{W}/(\mathrm{m}^2…)`). 묶음 뒤 지수는 걷고 본다."""
    inside = sum(g.count("/") for g in _UNIT_GROUP_RE.findall(blob))
    masked = _UNIT_GROUP_RE.sub("U", blob)
    masked = re.sub(r"\\Omega(?![A-Za-z])", "U", masked)
    masked = re.sub(r"(?<=U)\^(?:\{[^{}]*\}|[-\u2212]?\d)", "", masked)
    masked = re.sub(r"\^\{\\circ\}\s*U", "U", masked)
    between = len(re.findall(r"(?:U|\))\s*/\s*\(?\s*U|\d\s*/\s*\(?\s*U|U\s*/\s*\d", masked))
    return inside + between


def render_slash_issues(ch, knows=None):
    """렌더된 수식에 단위 아닌 슬래시가 남은 자리. 판정선은 위 주석이 정본. `mathrm` 선언 과목에서만 부른다."""
    v26 = is_v26_chapter(ch)
    todo = []
    for where, blob in iter_visible_texts(ch):
        if "/" not in blob:
            continue
        kind = renderer_for_v26(where, knows, blob=blob) if v26 else renderer_for(where, knows)
        if kind:
            todo.append((where, kind, blob))
    if not todo:
        return []
    try:
        if v26:
            shown = render_v26_texts([[kind, blob, "html"] for _w, kind, blob in todo])
        else:
            shown = render_texts([[kind, _prep_for_render(where, kind, blob), "html"] for where, kind, blob in todo])
    except (OSError, RuntimeError, ValueError):
        return []                                  # 렌더러가 없을 때의 신고는 render_leak_issues 가 한다
    out = []
    for (where, kind, blob), html in zip(todo, shown):
        counter = _MathSlashCounter(whole=(kind in ("math", "katex")))
        counter.feed(html)
        allowed = _unit_slash_count(blob)
        if counter.count > allowed:
            out.append(where + ": 화면 수식에 단위 아닌 슬래시가 남는다(" + str(counter.count - allowed)
                       + "곳) — `\\frac{}{}` 로 조판할 것: " + repr(blob[:60]))
    return out

# ── 화면 출력 기준 숫자 분수 자 (신설 2026-12-05 · 사용자 「1/2.5 텍스트 분수 도대체 언제까지」 · 「뭐든간에 실물 봐야 안다매」) ──
# 무엇을 재나: 뷰어 렌더 함수가 그린 결과(산문 fmtText · 수식 renderMath)의 sup·sub 밖 글자에 붙은 숫자 분수
#   `숫자/숫자`(`1/2.5`, `0.8/28.01`)가 남았나. 원문 모양을 추측하는 자(`text_fraction_hit`)와 따로 돈다 — 그 자에
#   구멍이 나도(12-05 「N2 1/2.5」) 화면 글자에 슬래시가 남으면 여기서 걸린다. 장 본문과 교재풀이 카드 둘 다.
# 문턱: 띄운 ` / ` 는 값 나열 구분(메모리 「값 나열은 쉼표 · /」)이라 안 센다. 지수 안(`y^{1/3}`)은 sup 이라 뺀다.
# 못 보는 것: 기호 분수(`P/ρ`)는 단위와 화면 글자로 못 가른다 — 그건 원문 자 몫 · 그림(SVG) 글자는 svg 자 몫.
_DIGIT_FRAC_RE = re.compile(r"(?<![A-Za-z0-9_.])\d+(?:\.\d+)?/\d+(?:\.\d+)?(?![A-Za-z0-9_.])")   # 한글 조사가 붙어도 잡는다(fmtText 가 「28.01 이다」→「28.01이다」)


class _ShownText(HTMLParser):
    """`katex-mathml`·sup·sub(KaTeX msupsub 포함) 밖 화면 글자를 모은다."""

    def __init__(self):
        super().__init__()
        self.stack, self.parts = [], []

    def handle_starttag(self, tag, attrs):
        cls = (dict(attrs).get("class") or "").split()
        self.stack.append((tag, "msupsub" in cls, "katex-mathml" in cls))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break

    def handle_data(self, data):
        if any(mml for _t, _sup, mml in self.stack):
            return
        self.parts.append(" " if any(t in ("sup", "sub") or sup for t, sup, _mml in self.stack) else data)


def render_digit_fraction_issues(ch, knows=None):
    """화면에 그려진 글자에 숫자 분수가 남은 자리. 판정선은 위 주석이 정본."""
    v26 = is_v26_chapter(ch)
    todo = []
    for where, blob in iter_visible_texts(ch):
        if "/" not in blob:
            continue
        kind = renderer_for_v26(where, knows, blob=blob) if v26 else renderer_for(where, knows)
        if kind:
            todo.append((where, kind, blob))
    if not todo:
        return []
    try:
        if v26:
            shown = render_v26_texts([[kind, blob, "html"] for _w, kind, blob in todo])
        else:
            shown = render_texts([[kind, _prep_for_render(where, kind, blob), "html"] for where, kind, blob in todo])
    except (OSError, RuntimeError, ValueError) as exc:
        return ["[render_digit_fraction] 출력 검사를 못 돌렸다 — " + str(exc)[:200]]
    out = []
    for (where, kind, blob), html in zip(todo, shown):
        p = _ShownText()
        p.feed(html)
        hits = _DIGIT_FRAC_RE.findall("".join(p.parts))
        if hits:
            out.append(where + ": 화면에 숫자 분수가 글자로 남는다 " + repr(sorted(set(hits)))
                       + r" — `\(\frac{…}{…}\)` 로 조판할 것(출력 자 render_digit_fraction)")
    return out


def presolved_render_issues(ch_path, knows=None):
    """교재풀이 카드도 장 본문과 같은 출력 검사(날것 LaTeX · 숫자 분수)를 받게 한다 — lint 가 장 JSON 만 넘겨
    카드는 출력 자 밖이었다(2026-12-05 「N2 1/2.5」 가 그 틈으로 나감). 화면에 그리지 않는 note와 검산기용 exactAnswerValues는 뺀다."""
    m = re.search(r"ch(\d+)\.json$", os.path.basename(ch_path))
    if not m:
        return []
    from buildlib.render import presolved_textbook_for_chapter
    ps = presolved_textbook_for_chapter(ch_path, m.group(1))
    if not ps:
        return []
    items = [{k: v for k, v in it.items() if k not in ("note", "exactAnswerValues")} for it in ps.get("items") or []]
    payload = {"presolvedTextbook": dict(ps, items=items)}
    try:
        with open(ch_path, encoding="utf-8") as fh:
            if is_v26_chapter(json.load(fh)):
                payload["schemaVersion"] = "2.6"
    except (OSError, ValueError):
        pass
    return ["교재풀이 " + h for h in render_digit_fraction_issues(payload, knows)]


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    count_only = "--count" in sys.argv
    total = seen = 0
    # 장 파일만 — `ch01.validation.json` 같은 곁 파일은 화면에 안 나간다(2026-09-27 첫 실행 오탐 1)
    for path in sorted(glob.glob(os.path.join(ROOT, "data", "*", "ch[0-9][0-9].json"))):
        with open(path, encoding="utf-8") as fh:
            ch = json.load(fh)
        seen += 1
        hits = render_leak_issues(ch)
        total += len(hits)
        if hits:
            print(os.path.relpath(path, ROOT) + " — " + str(len(hits)))
            if not count_only:
                for h in hits:
                    print("  " + h)
    # 미리 푼 교재풀이도 같은 카드 렌더러로 화면에 나간다 — 장 파일만 훑던 때 공수2 7장 `\overrightarrow`·`\left〈`
    #   날것이 0건으로 통과했다(2026-11-20). 빌드와 같은 적재 함수(미지원 명령 정규화 포함)를 거쳐 같은 판정선으로 잰다 —
    #   원고를 그대로 재면 빌드가 고쳐 그리는 `\dfrac`·`\sqrt3` 까지 3839건 오탐이었다(첫 실행, 화면 실측 0 과 대조).
    from buildlib.render import presolved_textbook_for_chapter
    sol_seen = 0
    for path in sorted(glob.glob(os.path.join(ROOT, "data", "*", "ch[0-9][0-9].json"))):
        num = re.search(r"ch(\d\d)\.json$", path).group(1)
        ps = presolved_textbook_for_chapter(path, num)
        if not ps:
            continue
        sol_seen += 1
        # 문항의 note 는 제작 메모 자리라 카드에 안 그린다(presolvedCardHtml) — 재면 오탐이다.
        items = [{k: v for k, v in it.items() if k != "note"} for it in ps["items"]]
        payload = {"presolvedTextbook": dict(ps, items=items)}
        try:
            with open(path, encoding="utf-8") as fh:
                if is_v26_chapter(json.load(fh)):
                    payload["schemaVersion"] = "2.6"
        except (OSError, ValueError):
            pass
        hits = render_leak_issues(payload)
        total += len(hits)
        if hits:
            print(os.path.relpath(path, ROOT) + " 교재풀이 — " + str(len(hits)))
            if not count_only:
                for h in hits:
                    print("  " + h)
    print("합계 " + str(total) + "건 · 훑은 장 " + str(seen) + " · 교재풀이 붙은 장 " + str(sol_seen))
    return 1 if total else 0


if __name__ == "__main__":
    sys.exit(main())
