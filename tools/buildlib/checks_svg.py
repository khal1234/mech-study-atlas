# -*- coding: utf-8 -*-
"""SVG geometry, answer-slot, and figure-style checks."""
import html
import math
import os
import re
import unicodedata
import xml.etree.ElementTree as _ET

from .textutil import _plain_math_text
from .viewer_src import assemble

# ★ 좌표 수정 대기 명단 (2026-07-22 신설).
# halo 글자가 여백 검사를 통째로 건너뛰던 구멍을 막자 그동안 **아무 검사도 받지 않던**
# 라벨 겹침이 ch02에서 19건 드러났다. 숨기려고 두는 목록이 아니라, 무엇이 남았는지
# 이름으로 남겨 두는 목록이다 — 좌표를 고칠 때마다 여기서 지운다. 비면 끝난 것이다.
PENDING_FIG_FIXES = set()
# ★ 2026-07-30: ch00·ch04·ch05 를 승격했다. 승격 전에는 **검사가 도는데 아무것도 막지 않는**
# 상태였고, 그게 이 리포에서 결함이 반복해서 되살아난 구조다(AGENTS 규칙 7-⑷).
# 새 챕터를 만들면 여기 8개 목록에 **그 챕터를 반드시 추가한다** —
# 잠금장치는 test_checks.py::test_strict_promotion_covers_all_chapters.
FIGURE_LINT_STRICT_CHAPTERS = {"ch00.json", "ch01.json", "ch02.json", "ch03.json",
                               "ch04.json", "ch05.json", "ch06.json", "ch07.json",
                               "ch12.json"}
ARROW_CONNECTION_STRICT_CHAPTERS = {"ch00.json", "ch01.json", "ch02.json", "ch03.json",
                                    "ch04.json", "ch05.json", "ch06.json", "ch07.json",
                                    "ch12.json"}
ANSWER_SLOT_GEOMETRY_STRICT_CHAPTERS = {"ch00.json", "ch01.json", "ch02.json", "ch03.json",
                                        "ch04.json", "ch05.json", "ch06.json", "ch07.json",
                                        "ch12.json"}
SVG_LAYOUT_STRICT_CHAPTERS = {"ch00.json", "ch01.json", "ch02.json", "ch03.json",
                              "ch04.json", "ch05.json", "ch06.json", "ch07.json",
                              "ch12.json"}
# 승격을 **의식적으로** 미루는 챕터. 비어 있는 것이 정상이다.
# 넣을 때는 왜 못 올리는지와 언제 올릴지를 여기 주석으로 남긴다 —
# 그래야 '보류'와 '잊음'이 구별된다(그 구별이 없어서 ch04·ch05가 조용히 새어나갔다).
#
# ★ ch00~ch02 = **`MIDDOT_STRICT_CHAPTERS` 하나만** 보류다 (2026-08-02, solids 세션).
#   나머지 7개 목록에는 이미 들어 있고, 고체역학 데이터는 오늘 가운데점 **0건**으로 정리했다.
#   그런데도 못 올리는 이유는 **이 목록이 과목 간에 공유되는 파일명 집합**이라서다 —
#   여기 `ch01.json` 을 넣으면 열역학 ch01·공학수학 ch01 에도 그대로 걸리는데,
#   그 두 과목은 아직 정리 전이다(C17 주석의 실측: 열역학 116줄 · 공학수학 22줄).
#   즉 지금 올리면 **다른 과목 빌드를 세운다**(AGENTS: 한 과목의 승격이 남의 데이터에 걸린다).
#   → 두 과목이 정리를 끝내면 그때 `MIDDOT_STRICT_CHAPTERS` 로 옮기고 여기서 지운다.
#
#   ⚠️ **이 집합이 과목별 사실을 파일명으로 들고 있다는 것 자체가 잠재 결함이다.**
#   `ch12.json` 은 지금 동역학 기준으로 올라가 있는데, 고체역학도 12장(평면응력의 응용)이
#   범위라 그 챕터를 만드는 순간 **남의 과목 승격 상태를 그대로 물려받는다.** 반대도 같다.
#   AGENTS 「공통 도구에 과목별 사실을 박지 않는다」에 걸리는 형태 — 고치려면 8개 목록을
#   과목 폴더로 내려야 해서 이번 배치 범위 밖으로 둔다(사용자 판단 대기).
#
# ★ ch12 = **`PLOT_STRICT_CHAPTERS` 하나만** 보류다 (2026-08-02, dynamics 세션).
#   나머지 목록에는 이미 들어 있다. 못 올리는 이유는 데이터가 아니라 **자가 못 보기 때문**이다:
#   `_plot_axes` 는 L자 축을 **하나의 `<path>`** 로 그린 것만 축으로 인정하는데, 동역학 ch12 의
#   v-t·v-s 선도는 축을 `<line>` **두 개**로 그린다. 그래서 이 챕터의 선도는 검사 대상에조차
#   들지 않고, 지금 올리면 `0건` 이 **"위반이 없다"가 아니라 "한 건도 안 봤다"** 가 된다
#   (AGENTS 규칙 11 · `PDF_FOR` 폴백 실사고와 같은 부류 — 통과와 미측정이 같은 출력이 된다).
#   → 검사를 여는 **것은 thermo 의 몫이다**(공통 1차 관리 주체). `<line>` 쌍도 축으로 인정하도록
#     `_plot_axes` 를 넓히면 **다른 과목의 안 보이던 선도가 한꺼번에 드러나** 그 빌드가 멈출 수
#     있으므로, 그 과목 세션에서 실측하며 여는 것이 맞다. 열리면 여기서 지우고 승격한다.
STRICT_PENDING_CHAPTERS = {"ch00.json", "ch01.json", "ch02.json", "ch12.json"}


_ATTR_RE = {}


def _attr(attrs, name, default=None):
    # 속성 이름마다 정규식을 한 번만 만든다 — 그림 한 장에 수만 번 불린다(2026-10-23 cProfile 응열 ch08: 24.6만 회)
    pats = _ATTR_RE.get(name)
    if pats is None:
        prefix = r"(?<![A-Za-z0-9:_-])" + re.escape(name)
        pats = _ATTR_RE[name] = (re.compile(prefix + r"='([^']*)'"), re.compile(prefix + r'="([^"]*)"'))
    m = pats[0].search(attrs) or pats[1].search(attrs)
    return m.group(1) if m else default


# ── 그림 파싱 캐시 — lint 한 장 동안만 켠다 ───────────────────────────────────
# 무엇을 재나: 같은 SVG 문자열을 검사 여럿이 각자 다시 파싱하던 것(응열 ch08 실측: 그림 68장에 글자 뽑기 793회 ·
#   선분 902회 · 채운 도형 1137회)을 lint_chapter 한 번 동안 한 번만 파싱한다. 돌려줄 때는 목록과 그 안의
#   dict 를 한 겹 복사해 호출자가 고쳐도 캐시가 안 바뀐다.
# 못 보는 것: 인자 밖 전역(모듈 상수)에 기대는 결과 — lint_chapter 가 시작마다 비우므로 장 사이에는 안 샌다.
#   lint 밖(감사 도구·테스트의 직접 호출)에서는 캐시가 꺼져 있다.
_PARSE_CACHE = None


def begin_parse_cache():
    global _PARSE_CACHE
    _PARSE_CACHE = {}


def end_parse_cache():
    global _PARSE_CACHE
    _PARSE_CACHE = None


def _memo_parse(fn):
    def wrapper(*args, **kw):
        cache = _PARSE_CACHE
        if cache is None or kw:
            return fn(*args, **kw)
        try:
            key = (fn.__name__,) + tuple(tuple(a) if isinstance(a, list) else a for a in args)
            hit = cache.get(key)
        except TypeError:
            return fn(*args)
        if hit is None:
            hit = cache[key] = fn(*args)
        if isinstance(hit, list):
            return [dict(x) if isinstance(x, dict) else x for x in hit]
        return hit
    wrapper.__name__ = fn.__name__
    wrapper.__doc__ = fn.__doc__
    wrapper.__wrapped__ = fn
    return wrapper

# ★★ 글자 폭 계수는 **브라우저에서 잰 값**이다 (교정 2026-08-07).
#
#   열린 계기: 사용자가 같은 자리를 두 번 지적했다 — *"+가 분수대랑 겹친다"*(ch01 유도 8번).
#   실측하니 겹침이 아니라 **벌어짐**이었고(브라우저 기준 1.9em), 그 구멍을 만든 것이
#   이 근사자였다. 분수를 붙이려 하면 빌드가 '글자끼리 겹침'으로 막고, 빌드를 만족시키면
#   화면에 구멍이 남는다 — **자가 실제보다 넓게 재고 있었기 때문**이다.
#
#   측정 방법: 뷰어가 실제로 쓰는 폰트에서 `<text>` 를 만들어 `getBBox().width / font-size`
#   (열역학 ch01 유도 카드, 2026-08-07). 옛 값 → 실측값:
#     한글 1.00 → **0.887**   (13% 과대 — 한글이 든 줄마다 그만큼 구멍이 생겼다)
#     공백 0.32 → **0.251**  (좁은 글자 목록에 뭉뚱그려 있었다)
#     `·()[]/°` 0.60 → **0.27~0.48**
#   ★ 반대 방향(과소 추정)도 있었다 — 이쪽이 **더 위험하다**(진짜 겹침을 놓친다):
#     `→` 0.60 → **0.957** · `←` 0.913 · `↔` 1.299 · `⇒` 0.957 · `≅` 1.001 · `%` 0.889
#   즉 이 자는 한쪽으로 안전한 자가 아니라 **양쪽으로 틀린 자**였다. 그래서 '완화'가 아니라
#   **교정**이다 — 잠금은 `test_checks.py::test_char_width_matches_the_browser`.
#
#   ★ 글자(A-Z·a-z·숫자)는 0.60 을 그대로 둔다. 실측은 대문자 0.644·소문자 0.512·숫자 0.590 이라
#     평균이 0.60 근처이고, 낱자별로 쪼개면 다른 과목의 통과하던 삽화가 무더기로 흔들린다.
#     여기서 고친 것은 **계통 오차가 확실한 자리**뿐이다.
_CHAR_W_WIDE = {"→": 0.957, "←": 0.913, "↔": 1.299, "⇒": 0.957, "≅": 1.001, "%": 0.889}
_CHAR_W_NARROW = {"·": 0.273, "(": 0.41, ")": 0.41, "[": 0.41, "]": 0.41,
                  "/": 0.478, "°": 0.478, " ": 0.251}
# ★★ **삽화에는 글꼴이 둘인데 자는 하나였다** (열린 날 2026-08-07 · 같은 자리 2회 지적).
#
#   위 표는 **삽화 라벨의 글꼴**(Pretendard)에서 잰 것이다. 그런데 2026-08-02 부터
#   조판 단위(`svg_fraction`·`svg_math_line`)는 산문 수식과 같은 **등폭 글꼴**(`MATH_FONT`)로
#   찍는다 — 그때 글꼴만 바꾸고 **폭을 재는 자는 그대로 두었다.**
#
#   실측(브라우저 `getExtentOfChar`, 2026-08-07 · **실제 삽화** `fig-d-piston-balance` 전수):
#       공백  삽화 0.251  vs  등폭 **0.586**  (2.3배)
#       한글  삽화 0.865  vs  등폭 **1.094**  (등폭 글꼴에 한글이 없어 대체 글꼴이 그린다)
#       `→`  삽화 0.892  vs  등폭 **0.586**
#       낱자  삽화 0.54~0.65 vs 등폭 **0.586** (등폭은 전부 같다 — 78% tspan 도 같은 비율)
#   ★★ **이 숫자들은 글꼴 선언에 딸린 값이다** — `MATH_FONT` 를 건드리면 함께 다시 잰다.
#     같은 날 스택이 Consolas 로 갈려 있을 때는 낱자 0.550 이었다.
#   ★★★ **재는 자리를 틀리면 한글 값이 조용히 바뀐다 — 같은 함정에 두 번 빠졌다.**
#     빈 `<svg>` 를 body 에 심어 재면 한글이 **1.000** 으로 나온다. 그 SVG 는 페이지의
#     글꼴 상속 사슬 밖이라 **대체 글꼴이 달라지기 때문**이다. 자는 반드시
#     **그 글자가 실제로 놓이는 삽화 안에서** 잰다(2026-08-07 두 번 모두 이걸로 틀렸고,
#     두 번째는 이 주석을 이미 적어 두고도 반복했다).
#   즉 한글·공백이 든 한 줄 수식은 조각 폭이 통째로 어긋나고, 그 어긋남은 **분수가 앞 글자
#   쪽으로 밀려드는 것**으로 나타난다. 사용자가 든 캡션(`정지 상태 → P_gas = P_atm + mg/A`)은
#   공백 7 + 한글 4 라 어긋남이 19px(1.9em)였다 — *"+가 분수대랑 겹친다"* 가 그것이다.
#
#   ★ **그 캡션이 화면에서 멀쩡해 보였던 이유가 이 부류의 정체다** — 손으로 조립된 줄이라
#     생성기를 안 탔고 그래서 `font-family` 가 없었다. 자(Pretendard)와 렌더 글꼴이 우연히
#     맞아떨어져, *규격대로 찍은 줄이 오히려 틀리고 규격 밖의 줄이 맞는* 상태였다.
#     그 우연을 없애려고 C20 이 「조판 그룹 안의 글자는 수식 글꼴이어야 한다」를 검사한다.
MONO_CJK_W = 1.094   # 등폭 글꼴 안의 한글 advance (대체 글꼴이 그린다 — 실제 삽화에서 실측)
MONO_W = 0.586       # 그 밖의 모든 글자 — 등폭이라 **공백까지** 같다


def _char_w(ch, fs, mono=False, cjk_w=None):
    """글자 하나의 advance. `mono` 는 **`MATH_FONT` 로 그려질 글자**인가 (위 주석이 정본).

    `cjk_w` 를 주면 한글 폭을 그 값으로 본다 — **잘림 검사가 최악 글꼴로 재려고** 쓴다
    (아래 `CJK_W_WORST` 주석이 정본).
    """
    o = ord(ch)
    cjk = (0x1100 <= o <= 0x11FF or 0x3000 <= o <= 0x9FFF
           or 0xAC00 <= o <= 0xD7AF or 0xFF00 <= o <= 0xFFEF)
    if mono:
        return fs * (MONO_CJK_W if cjk else MONO_W)
    if cjk_w:
        # ★★ **최악 글꼴에서는 한글만 넓어지는 게 아니다** (실측 2026-08-12, Malgun Gothic).
        #   줄표·말줄임표는 **전각**이 되고 공백도 넓어진다. 한글 계수만 올리고 이 둘을
        #   Pretendard 값으로 두었더니 그 캡션이 321 로 나와 **여전히 통과했다**(실제 338.3).
        #   검증: 16한글×1.0 + 줄표 1.0 + 공백 5×0.36 = 18.8em × 18 = **338.4** ≈ 실측 338.3.
        if cjk or ch in "—–―…·":
            return fs * cjk_w
        if ch == " ":
            return fs * 0.36
    if cjk:
        return fs * 0.887
    if ch in _CHAR_W_WIDE:
        return fs * _CHAR_W_WIDE[ch]
    if ch in _CHAR_W_NARROW:
        return fs * _CHAR_W_NARROW[ch]
    if ch in "iIljtf.,:;|'":
        return fs * 0.32
    return fs * 0.60

# 그려지지 않는 컨테이너 — 안의 도형은 **틀(template)** 이지 화면의 그림이 아니다.
_NON_RENDERED_TAGS = ("defs", "pattern", "clipPath", "mask", "marker", "symbol")
_DRAWABLE_CACHE = {}


def _drawable(svg):
    """`<defs>`·`<pattern>` 같은 **안 그려지는 자리를 지운** SVG 문자열.

    ★★ **원점 유령 조각의 정체다** (밝힌 날 2026-09-08). 교차 감사가 삽화 10개에서
      *"우리 상자만 (0,0) 에서 시작한다"* 고 신고했는데, 원인은 파서가 아니라 **순회 범위**
      였다: 빗금 무늬를 이렇게 선언한다 —

          <defs><pattern id='hatch-va' …><line x1='0' y1='0' x2='0' y2='8'/></pattern></defs>

      우리 수집기는 문자열 전체를 훑으므로 그 **틀 안의 선**을 도형으로 세었다. 그 선은
      화면 어디에도 그렇게 그려지지 않는다 — 무늬로 채워질 뿐이다. 그래서 원점 근처에
      **아무도 안 그린 선분**이 생겼고, 그 근처 글자의 여백·교차 판정이 그것을 상대로 났다.

    ★ **길이를 바꾸지 않고 지운다.** 자리표시로 같은 길이의 공백을 넣으면 모든 `m.start()`
      가 원본과 같은 뜻을 유지한다 — `_svg_texts` 의 `pos`·`end` 로 원본을 잘라 고치는
      도구(`fix_dim_label`)가 그대로 돈다.
    """
    hit = _DRAWABLE_CACHE.get(svg)
    if hit is not None:
        return hit
    out = svg
    for tag in _NON_RENDERED_TAGS:
        depth, start = 0, None
        for m in re.finditer(r"<(/?)" + tag + r"\b([^>]*?)(/?)>", out, re.I | re.S):
            if m.group(1):
                depth = max(0, depth - 1)
                if depth == 0 and start is not None:
                    out = out[:start] + " " * (m.end() - start) + out[m.end():]
                    start = None
            elif m.group(3) != "/":
                if depth == 0:
                    start = m.start()
                depth += 1
    if len(_DRAWABLE_CACHE) > 256:
        _DRAWABLE_CACHE.clear()
    _DRAWABLE_CACHE[svg] = out
    return out


def _inherited_attr(svg, pos, name, pattern=None):
    """`pos`의 요소가 조상 <g>에서 물려받는 속성값 (없으면 None).

    열린 날 2026-07-28(font-size) → **일반화 2026-07-30.**
    처음에는 font-size 전용이었는데, 같은 뿌리에서 결함이 셋 더 나왔다
    (thermo-ch03·ch04 세션 보고 + 이번 실측):
      - `<g text-anchor='middle'>` 안의 라벨을 전부 **좌측정렬로** 계산해 bbox가 틀렸다
      - `<g stroke='…'>` 안의 <rect>를 **도형으로 안 봤다**(fig-molecular-arrangement 상자 3개)
      - `<g fill='…'>` 안의 채운 path를 **채운 도형으로 안 봤다**(화살촉이 z-order 검사 밖)
    셋 다 '검사가 조용히 꺼진다'는 같은 증상이라 상속 자체를 한 곳에서 처리한다.
    각 챕터가 `<text>` 마다 속성을 다시 적어 **우회**하고 있었는데, 우회는 인스턴스
    처리라 다음 챕터에서 그대로 재발한다.

    여는 <g>를 스택에 쌓고 닫힐 때 빼서, 아직 열려 있는 것 중 **가장 안쪽** 값을 쓴다.
    """
    stack = []
    for m in re.finditer(r"<(/?)g\b([^>]*?)(/?)>", svg[:pos]):
        if m.group(1):
            if stack:
                stack.pop()
        elif not m.group(3):                      # 자체 종료(<g …/>)는 자식을 갖지 않는다
            stack.append(_attr(m.group(2), name))
    for value in reversed(stack):
        if value is None:
            continue
        if pattern and not re.fullmatch(pattern, value):
            continue
        return value
    return None


def _inherited_font_size(svg, pos):
    value = _inherited_attr(svg, pos, "font-size", r"\d+(?:\.\d+)?")
    return float(value) if value else None


def _effective(svg, pos, attrs, name, default=None):
    """자기 속성이 있으면 그것, 없으면 조상 <g>에서 물려받은 것."""
    own = _attr(attrs, name)
    if own is not None:
        return own
    inherited = _inherited_attr(svg, pos, name)
    return default if inherited is None else inherited


def _svg_texts(svg):
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 글자는 화면에 없다
    items = []
    for m in re.finditer(r"<text([^>]*)>(.*?)</text>", svg, re.S):
        attrs, inner = m.group(1), m.group(2)
        # ★★ **회전·이동한 글자도 센다** (고친 날 2026-09-08). 그전 한 줄은 «bbox 추정 불가»
        #   라며 `continue` 했는데, 그것은 **상자를 못 잰다**가 아니라 **안 돌렸다**였다 —
        #   상자는 지금도 그대로 잴 수 있고 네 모서리를 변환에 태우면 된다.
        #   그 한 줄 때문에 실측 4개의 글자가 **어느 충돌 검사에도 안 들어가** 있었다
        #   (축 제목처럼 세로로 세운 라벨이 대개 그렇다 — 겹치기 쉬운 자리다).
        #   ☐ 다만 **가로 리듬 검사(캡션 블록 묶기·눈금 고정)에서는 뺀다** — `rot` 표시가
        #     그 표시다. 돌아간 라벨은 캡션 블록의 줄이 아니라 도형에 붙은 이름이라,
        #     같은 축에 정렬됐는지를 묻는 자리에 넣으면 그 자가 시끄러워진다.
        s = re.sub(r"<[^>]+>", "", inner)
        s = s.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
        # ★ **수치 문자 참조도 풀어야 폭이 맞는다** (열린 날 2026-08-24, ee ch04).
        #   `&#8722;`(−) 를 안 풀면 **리터럴 8글자**로 재어 상자가 74px 이 된다 — 같은 자리의
        #   `+` 는 11px 다. 그래서 판에서 30px 이나 떨어뜨린 부호가 「도형 경계에 걸침」으로
        #   신고됐고, 좌표를 옮겨 피하려다 **전하를 판 바깥에 그리는** 틀린 삽화가 나왔다.
        #   폭을 재는 자가 틀리면 그 신고를 따르는 사람이 그림을 망가뜨린다.
        s = re.sub(r"&#(\d+);", lambda m: chr(int(m.group(1))), s)
        s = re.sub(r"&#[xX]([0-9a-fA-F]+);", lambda m: chr(int(m.group(1), 16)), s)
        own = _attr(attrs, "font-size")
        inherited = _inherited_font_size(svg, m.start())
        items.append({
            "x": float(_attr(attrs, "x", "0")), "y": float(_attr(attrs, "y", "0")),
            "fs": (float(own) if own and re.fullmatch(r"\d+(?:\.\d+)?", own)
                   else (inherited if inherited else 12.0)),
            "anchor": _effective(svg, m.start(), attrs, "text-anchor", "start"),
            "halo": ("paint-order" in attrs) or ("paint-order" in inner),
            # 이 글자가 **등폭(수식) 글꼴로 그려지는가** — 폭을 재는 자가 갈린다(`_char_w` 주석).
            "mono": _effective(svg, m.start(), attrs, "font-family", "") == MATH_FONT,
            # 굵기는 캡션 판정에 쓴다(제목은 굵다) — `_is_caption_text` 참조.
            "weight": _effective(svg, m.start(), attrs, "font-weight", ""),
            # 「포인트 주는 글자」 표지 — 본문 대비 상한(`figure_text_max_issues`)의 유일한 예외 통로다.
            "emph": _attr(attrs, "data-emph", ""),
            # 색은 **묶음의 표시**다 — 같은 색이면 같은 위계, 색이 바뀌면 블록 경계다
            # (`figure_text_grouping_hits` 가 이걸로 간격을 판정한다).
            "fill": (_effective(svg, m.start(), attrs, "fill", "") or "").strip().lower(),
            "s": s,
            # 원본 마크업 — 폭을 잴 때 `<tspan font-size='78%'>` 같은 비율을 반영하려면
            # 태그를 지운 문자열만으로는 부족하다(`run_width` 가 이걸 쓴다).
            "raw": inner,
            "pos": m.start(),   # 그리기 순서 — 뒤에 그려진 도형은 글자를 덮는다
            # 끝 오프셋은 **글자를 옮기는 도구**가 쓴다(`tools/fix_dim_label.py` 가 치수 라벨을
            # 치수 그룹 안으로 옮긴다). 잘라낸 사본으로는 원본에서의 자리를 되찾을 수 없다.
            "end": m.end(),
            # 좌표 변환 — 상자를 네 모서리째 여기에 태운다(`_text_bbox`).
            "mat": _element_matrix(svg, m.start(), attrs),
            # 돌아간 글자인가 — 가로 리듬 검사는 이 표시를 보고 건너뛴다.
            "rot": bool(_attr(attrs, "transform")) or bool(_ancestor_transforms(svg, m.start())),
        })
    return items


def _tagged_group_spans(svg, marks):
    """`class`/`id` 에 `marks` 중 하나가 든 <g> 의 (시작, 끝, 본문). **중첩을 세어 닫는다.**

    순수 함수 — 테스트가 직접 부른다.

    열린 날 2026-07-30 (ch04 규격 이관). 이걸 쓰는 두 검사가 `<g[^>]*>(.*?)</g>` 라는
    **비탐욕 정규식**으로 그룹 본문을 잘라 쓰고 있었다. 치수 그룹 안에서 보조선을
    `<g stroke=…>` 로 한 번 더 묶으면 본문이 **안쪽 `</g>` 에서 끊긴다.** 결과가 둘인데
    나쁜 쪽은 두 번째다:
      ⑴ 화살촉이 본문 밖으로 빠져 '치수 본선/채운 화살촉 구성 검토' **오경고**가 뜬다(시끄럽다).
      ⑵ 안쪽 `</g>` 뒤에 있는 굵은 선·파선이 **검사 범위 밖**이 된다 — 규격 위반이 조용히 통과한다.
    ⑴은 사람이 알아채지만 ⑵는 아무도 못 본다. 중첩을 세면 둘 다 없어진다.
    """
    out = []
    stack = []
    for t in re.finditer(r"<g\b([^>]*?)(/?)>|</g\s*>", svg, re.S):
        if t.group(0).startswith("</"):
            if stack:
                start, attrs, body_start = stack.pop()
                marker = " ".join((_attr(attrs, "id", ""), _attr(attrs, "class", ""))).lower()
                if any(m in marker for m in marks):
                    out.append((start, t.end(), svg[body_start:t.start()]))
        elif t.group(2) != "/":          # 자체 종료 <g …/> 는 자식을 갖지 않는다
            stack.append((t.start(), t.group(1), t.end()))
    return sorted(out)


def _svg_opaque_shapes_ordered(svg, viewbox):
    """채운 도형을 (bbox, 소스상 위치)로 돌려준다 — z-order 판정용.

    SVG는 소스 순서대로 덮어 그린다. 글자를 먼저 쓰고 채운 도형을 나중에 그리면
    글자는 화면에서 사라지는데, 좌표만 보는 검사는 '도형 안에 들어 있으니 정상'으로
    통과시킨다(_svg_filled_shapes의 contained 예외). 같은 지적이 3회 반복된 원인이다.
    반투명(fill-opacity<0.9) 도형은 밑이 비치므로 제외한다.
    """
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 도형은 화면에 없다
    vx, vy, vw, vh = viewbox
    out = []

    def add(x0, y0, x1, y1, pos, attrs):
        if x0 <= vx and y0 <= vy and x1 >= vx + vw and y1 >= vy + vh:
            return                      # 배경판
        try:
            if float(_attr(attrs, "fill-opacity", "1")) < 0.9:
                return
        except ValueError:
            return
        out.append((x0, y0, x1, y1, pos))

    for m in re.finditer(r"<rect([^>]*?)/?>", svg):
        a = m.group(1)
        if (_attr(a, "fill") or "none") == "none":
            continue
        x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
        w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        add(x, y, x + w, y + h, m.start(), a)
    for tag, rx_name, ry_name in (("circle", "r", "r"), ("ellipse", "rx", "ry")):
        for m in re.finditer(r"<" + tag + r"([^>]*?)/?>", svg):
            a = m.group(1)
            if (_attr(a, "fill") or "none") == "none":
                continue
            cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
            rx, ry = float(_attr(a, rx_name, "0")), float(_attr(a, ry_name, "0"))
            add(cx - rx, cy - ry, cx + rx, cy + ry, m.start(), a)
    for m in re.finditer(r"<path([^>]*?)/?>", svg):
        a = m.group(1)
        if (_attr(a, "fill") or "none") == "none":
            continue
        for subpath in (p for p in re.split(r"(?=[Mm])", _attr(a, "d", "")) if p.strip()):
            segments = _path_polyline(subpath)
            points = [(s[0], s[1]) for s in segments]
            points.extend((s[2], s[3]) for s in segments)
            if points:
                xs, ys = zip(*points)
                add(min(xs), min(ys), max(xs), max(ys), m.start(), a)
    return out

# ★★ **잘림은 「이 PC 의 글꼴」이 아니라 「가장 넓게 그리는 글꼴」로 재야 한다** (2026-08-12).
#
#   사용자: *"디퓨저 — 속도를 내주고 압력을 얻습니다 다 끝쪽에 글자 짤리는데"*. 이 PC 에는
#   Pretendard 가 있어 검사도 렌더도 *안 잘린다* 고 답했는데, 그 폰트가 없는 기기에서는 잘린다.
#   실측(같은 브라우저에서 `font-family` 만 바꿔 그 삽화의 실제 마크업으로, viewBox 폭 700):
#       Pretendard 289.1 (여유 +21.2) · Noto Sans KR 306.8 (+12.3)
#       **Malgun Gothic 338.3 (−3.3)** · **Gulim 339.7 (−3.9)**  ← 윈도 기본, 실제로 잘린다
#   한글 advance 로 환산하면 Pretendard ≈ 0.83em, Malgun·Gulim ≈ **1.0em(전각)**.
#
#   ★ **겹침·라벨 여백은 이 값을 쓰지 않는다.** 그쪽은 *실제 화면에서 붙어 보이는가* 를 묻는
#     자라 이 PC 의 글꼴(0.887)이 맞고, 최악값으로 올리면 멀쩡한 삽화가 무더기로 신고된다.
#     **잘림만** 최악 기준이다 — 기기에 따라 글자가 사라지는 것은 되돌릴 수 없는 결함이라서다.
CJK_W_WORST = 1.0

# 글자 **상자**(잉크가 아니다)가 baseline 위·아래로 뻗는 양(em).
# ★ **새로 고른 수가 아니다 — `_text_bbox` 가 쓰던 값에 이름만 붙였다**(값 불변, 2026-08-25).
#   이름이 필요해진 이유: 겹침·F1·F4 가 전부 **이 상자**로 판정하는데, 라벨을 **놓는** 자
#   (`svg_dimension`)는 잉크 descent(`BOX_INK_DESCENT`)로 놓고 있었다. 두 자가 다른 것을 재니
#   «규격대로 놓았는데 빌드가 막는» 자리가 났다(가로 치수 라벨, F4). 놓는 자와 재는 자가
#   같은 상수를 봐야 그 갈라짐이 안 생긴다.
TEXT_BOX_ASCENT_RATIO = 0.78
# 아래쪽(디센더 자리). 잉크 descent(`BOX_INK_DESCENT` 0.03)보다 훨씬 크고, **그 차이가 곧
# 2026-08-25 결함의 크기**였다 — 놓는 자가 잉크로 재면 상자는 선 밑으로 내려간다.
TEXT_BOX_DESCENT_RATIO = 0.24


def _text_bbox(it, cjk_w=None):
    # ★ 폭을 재는 자는 **하나여야 한다** (2026-07-31). 조판 도구(`svg_math_line`)는
    #   `run_width` 로 재는데 여기서는 태그를 지운 글자를 100% 크기로 세고 있었다 —
    #   그래서 첨자가 붙은 라벨의 상자가 실제보다 넓게 잡혀, 도구가 규격대로 놓은 분수를
    #   '글자끼리 겹침'으로 신고했다(ch01 피스톤 캡션 실측). 같은 대상을 두 자로 재면 갈라진다.
    w = run_width(it.get("raw", it["s"]), it["fs"], it.get("mono", False), cjk_w)
    x0 = it["x"] - (w / 2 if it["anchor"] == "middle" else w if it["anchor"] == "end" else 0)
    y0 = it["y"] - it["fs"] * TEXT_BOX_ASCENT_RATIO
    x1, y1 = x0 + w, it["y"] + it["fs"] * TEXT_BOX_DESCENT_RATIO
    mat = it.get("mat")
    if mat is None:
        return (x0, y0, x1, y1)
    # ★ 돌아간 글자는 **네 모서리를 태워** 그 바깥 상자를 쓴다 (2026-09-08).
    #   돌린 상자를 그대로 쓰지 않는 이유는 이 리포의 충돌 판정이 전부 축 정렬 상자이기
    #   때문이다. 바깥 상자는 45도에서 가장 헐거워지지만(√2 배) **없는 것보다 낫다** —
    #   그전에는 이 글자들이 아무 검사에도 안 들어갔다.
    pts = [mat.point_in_matrix_space(p)
           for p in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    xs = [float(p.x) for p in pts]
    ys = [float(p.y) for p in pts]
    return (min(xs), min(ys), max(xs), max(ys))


def _rect_corners_in(mat, rect):
    """축 정렬 사각형의 네 모서리를 그 변환에 태워 **다각형**으로 돌려준다."""
    x0, y0, x1, y1 = rect
    pts = []
    for p in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):
        q = mat.point_in_matrix_space(p)
        pts.append((float(q.x), float(q.y)))
    return pts


def _poly_x_rect(poly, rect):
    """볼록 다각형과 축 정렬 사각형이 겹치나 — **분리축**으로 정확히 본다.

    바깥 상자로 어림하면 기울어진 도형이 크게 부풀어 멀쩡한 라벨을 신고한다
    (`_text_frame` 독스트링의 그 자리). 축은 넷이면 된다: 사각형의 x·y 와
    다각형 변의 법선들.
    """
    rx = (rect[0], rect[2])
    ry = (rect[1], rect[3])
    if max(p[0] for p in poly) <= rx[0] or min(p[0] for p in poly) >= rx[1]:
        return False
    if max(p[1] for p in poly) <= ry[0] or min(p[1] for p in poly) >= ry[1]:
        return False
    corners = ((rect[0], rect[1]), (rect[2], rect[1]),
               (rect[2], rect[3]), (rect[0], rect[3]))
    for i in range(len(poly)):
        ax, ay = poly[i]
        bx, by = poly[(i + 1) % len(poly)]
        nx, ny = -(by - ay), (bx - ax)            # 변의 법선
        if nx == 0 and ny == 0:
            continue
        pa = [nx * px + ny * py for px, py in poly]
        pb = [nx * px + ny * py for px, py in corners]
        if max(pa) <= min(pb) or min(pa) >= max(pb):
            return False
    return True


def _point_in_poly(pt, poly):
    """볼록 다각형 안인가 — 모든 변에 대해 같은 쪽이면 안이다."""
    sign = 0
    for i in range(len(poly)):
        ax, ay = poly[i]
        bx, by = poly[(i + 1) % len(poly)]
        cross = (bx - ax) * (pt[1] - ay) - (by - ay) * (pt[0] - ax)
        if cross == 0:
            continue
        cur = 1 if cross > 0 else -1
        if sign == 0:
            sign = cur
        elif sign != cur:
            return False
    return True


def _text_world_poly(it, local_box, inv):
    """글자 상자를 **화면 좌표**의 네 점으로. 안 돌아간 글자면 그냥 그 상자의 모서리다."""
    x0, y0, x1, y1 = local_box
    corners = ((x0, y0), (x1, y0), (x1, y1), (x0, y1))
    mat = it.get("mat")
    if inv is None or mat is None:
        return list(corners)
    out = []
    for p in corners:
        q = mat.point_in_matrix_space(p)
        out.append((float(q.x), float(q.y)))
    return out


def _text_frame(it, cjk_w=None):
    """돌아간 글자를 **자기 좌표계에서** 재기 위한 `(역행렬, 안 돌린 상자)`.

    ★★ **바깥 상자로는 게이트를 못 만든다** (2026-09-08, 실측으로 정정). 회전한 라벨의
      축 정렬 바깥 상자는 실물보다 훨씬 크다 — 실측: 응용유체 `fig-ch09-separation` 의
      「순압력구배」(18px 다섯 글자, 실제 90x18)를 -40도 돌리면 바깥 상자가 **81x72** 가
      된다. 그 상자로 재면 그 라벨은 원기둥 **어디에 놓아도** 걸리고, 고칠 방법이 없는
      신고가 된다 — 자가 그렇게 되면 사람은 자를 끄게 된다.
    ★ 그래서 **글자를 돌리는 대신 도형을 되돌린다.** 선분을 역행렬에 태워 라벨의 좌표계로
      가져오면 상자는 다시 축에 정렬되고, 기존 축 정렬 판정을 그대로 쓸 수 있다.
      결과는 근사가 아니라 **정확한 판정**이다.

    돌아가지 않은 글자는 `(None, 바깥상자)` 라 부르는 쪽이 갈라지지 않는다.
    """
    box = _text_bbox(it, cjk_w)
    mat = it.get("mat")
    if mat is None:
        return None, box
    w = run_width(it.get("raw", it["s"]), it["fs"], it.get("mono", False), cjk_w)
    x0 = it["x"] - (w / 2 if it["anchor"] == "middle" else w if it["anchor"] == "end" else 0)
    local = (x0, it["y"] - it["fs"] * TEXT_BOX_ASCENT_RATIO,
             x0 + w, it["y"] + it["fs"] * TEXT_BOX_DESCENT_RATIO)
    try:
        inv = _SvgMatrix(mat)
        inv.inverse()
    except Exception:                                           # noqa: BLE001
        return None, box                  # 못 뒤집으면 바깥 상자로 — 느슨한 쪽이 안전하다
    return inv, local

def _bezier_points(p0, ctrls, steps):
    """de Casteljau — 2차·3차 모두 같은 코드로 편다. 순수 함수(테스트가 직접 부른다)."""
    out = []
    base = [p0] + list(ctrls)
    for k in range(1, steps + 1):
        t = k / float(steps)
        work = base
        while len(work) > 1:
            work = [((1 - t) * a[0] + t * b[0], (1 - t) * a[1] + t * b[1])
                    for a, b in zip(work, work[1:])]
        out.append(work[0])
    return out


def _bezier_steps(points):
    """제어 다각형 길이에 비례해 분할 수를 정한다 — 짧은 곡선을 과분할하지 않는다."""
    length = sum(_distance(points[i], points[i + 1]) for i in range(len(points) - 1))
    return max(4, min(24, int(length / 6.0) + 1))


# 곡선을 펼 때 현 하나의 최대 길이(사용자 좌표). **고른 값이고 회귀가 상한을 정했다.**
#   `test_checks.py` 의 「펴진 폴리라인이 곡선 중점을 1.5px 안에서 지난다」가 자다 —
#   처음에 4.0 으로 잡았더니 **1.86px** 로 그 회귀를 깼다(2026-09-08).
#   1.5 면 반지름 40~140 구간에서 현-호 벌어짐이 0.002~0.007 로 회귀 여유 안에 든다.
_CURVE_CHORD_MAX = 1.5
_CURVE_STEPS_MIN, _CURVE_STEPS_MAX = 8, 512

try:
    from svgelements import Matrix as _SvgMatrix, Path as _SvgPath
except ImportError as _exc:                                     # pragma: no cover
    raise ImportError(
        "svgelements 가 필요하다 — `python -m pip install svgelements`"
        " (매니페스트 `requirements.txt`). 2026-09-08 에 경로 기하 읽기를 이 라이브러리로"
        " 옮겼다 — 직접 쓴 파서는 호(A)를 현으로 근사했다.") from _exc


def _ancestor_transforms(svg, pos):
    """`pos` 의 요소를 감싼 `<g>` 들의 `transform` — **바깥에서 안쪽 순서로**.

    `_inherited_attr` 과 같은 스택 걷기인데 **되짚어 첫 값을 쓰지 않고 전부 모은다** —
    좌표 변환은 상속이 아니라 **합성**이기 때문이다(가장 안쪽 것만 쓰면 바깥 이동이 사라진다).
    """
    stack = []
    for m in re.finditer(r"<(/?)g\b([^>]*?)(/?)>", svg[:pos]):
        if m.group(1):
            if stack:
                stack.pop()
        elif not m.group(3):                      # 자체 종료(<g …/>)는 자식을 갖지 않는다
            stack.append(_attr(m.group(2), "transform"))
    return [t for t in stack if t]


def _element_matrix(svg, pos, attrs):
    """이 요소에 실제로 걸리는 좌표 변환(없으면 `None`).

    ★★ **열린 날 2026-09-08 — 형상 수집기가 `transform` 을 통째로 무시하고 있었다.**
      `_svg_segments` 는 `x`·`y`·`d` 에 적힌 **변환 전 좌표**를 그대로 선분으로 삼았다.
      그래서 돌려 놓거나 옮겨 놓은 도형은 **화면에 있는 자리가 아닌 곳**에 있는 것으로
      검사받았고, 그 자리의 글자 충돌·여백 판정이 전부 엉뚱한 좌표에서 났다.
      실측(전 과목): `transform` 이 걸린 요소 38개 — `<path>` 12 · `<ellipse>` 10 ·
      `<text>` 4 · `<g>` 4 · `<rect>` 3(나머지는 그 안의 것). 원·타원만 자기 코드로
      회전을 따로 풀고 있었고(`_stroked_ellipse_segments`), 나머지는 아무도 안 봤다.

    ★ **직접 파싱하지 않는다.** `rotate`·`translate`·`scale` 이 이어 붙은 문자열
      (실측: `translate(…) rotate(…) translate(…) scale(…) translate(…)`)을 손으로 읽으면
      또 하나의 자작 파서가 생긴다 — `svgelements.Matrix` 가 SVG/CSS 규격대로 읽는다.
    """
    parts = _ancestor_transforms(svg, pos)
    own = _attr(attrs, "transform")
    if own:
        parts.append(own)
    if not parts:
        return None
    try:
        return _SvgMatrix(" ".join(parts))
    except Exception:                                           # noqa: BLE001
        return None                       # 못 읽는 변환은 **없는 것으로 두지 않고** 원좌표를 쓴다


def _moved(mat, segs):
    """선분 목록에 변환을 먹인다. `mat` 이 없으면 그대로 돌려준다."""
    if mat is None:
        return list(segs)
    out = []
    for x1, y1, x2, y2 in segs:
        a = mat.point_in_matrix_space((x1, y1))
        b = mat.point_in_matrix_space((x2, y2))
        out.append((float(a.x), float(a.y), float(b.x), float(b.y)))
    return out


def _path_polyline(dstr):
    """path 의 `d` 를 선분 목록으로 편다. **경로 기하는 `svgelements` 가 읽는다**(2026-09-08).

    바뀐 것은 **정확도뿐이고 무엇을 세는지는 그대로다.**

    ⑴ **호(`A`)를 실제로 편다.** 옛 파서는 시작점-끝점 **현**으로 봤다(그 독스트링이
       *"이 리포의 SVG에 아직 A가 없어서"* 라고 적어 뒀는데, 그 뒤 `svg_arc_arrow.py` 가
       각도 호를 쓰기 시작해 전제가 깨졌다).
    ⑵ **표본이 곡률을 따라간다** — 현 길이 상한으로 자른다(위 상수).
    ⑶ 상대 명령·`S`/`T` 반사·`M` 뒤 잉여 좌표쌍 같은 규격 구석을 라이브러리가 맡는다.

    ★ **한 번 되돌린 자리다.** 2026-09-08 첫 시도는 이 함수와 `_svg_segments` 를 **함께**
      갈아서 잠금 회귀 7건을 깼고, 어느 쪽이 깼는지 못 갈랐다. 그래서 **함수 하나씩** 옮기고
      매번 `python tools/test_checks.py --fail-only` 를 수용 기준으로 삼는다.

    ☐ 이 함수가 안 보는 것: `<path>` 밖의 도형(`circle`·`ellipse`·`polygon`·`polyline`)과
      `transform`. 그건 `_svg_segments` 쪽 일이고 **다음 단계**다.
    """
    # ★★ **순서를 지켜 돌려준다.** 곧은 것 뒤에 굽은 것을 이어 붙였더니
    #   `_polyline_points` 가 그 순서를 그대로 점 목록으로 읽어 **경로 끝에서 시작점으로
    #   되돌아가는 가짜 구간**이 생겼고, 형태 검사가 멀쩡한 곡선을 신고했다
    #   (2026-09-08 회귀 `(384,157)→(95,239)`). 이 함수의 계약은 **경로 순서**다.
    return [seg for seg, _curved in _path_pieces(dstr)]


# 글자와 **굽은 둘레** 사이의 최소 여백(삽화 좌표 고정). **사용자가 고른 값이다.**
#   판정 표본 `docs/삽화-판정-표본.html` 축 A(원 둘레, 겹침/2/6/12) → «3번»(=6),
#   `-2.html` 축 E(사선 위 점의 이름표, 수선 방향 2/6/10) → «17번»(=6),
#   `-3.html` 축 F(12px 글자, 겹침/3/6) → «21번»(=6) — **글자 크기에 안 비례한다.**
#   직선 쪽은 같은 표본 축 C 에서 `0.5em` 이라 **두 눈금의 성질이 다르다**(하나는 고정,
#   하나는 글자 크기를 따른다). 정본은 `docs/삽화-규격.md` 「여백 눈금은 사용자 판정으로」.
CURVED_OUTLINE_LABEL_GAP = 6.0


def _path_polyline_classified(dstr):
    """`_path_polyline` 과 같되 **곧은 조각과 굽은 조각을 갈라** 돌려준다.

    왜 가르나 — 라벨 여백(F1)의 문턱이 둘에서 다르기 때문이다(위 상수).
    사용자가 같은 날 두 축을 따로 보고 **다른 답**을 냈다: 직선은 `0.5em`, 굽은 것은 6.

    ★ 여기서는 순서가 필요 없다(거리만 잰다). **순서가 필요한 쪽은 `_path_polyline`** 이고,
      그래서 둘 다 `_path_pieces` 하나에서 갈라져 나온다.
    """
    pieces = _path_pieces(dstr)
    return ([seg for seg, curved in pieces if not curved],
            [seg for seg, curved in pieces if curved])


def _path_pieces(dstr):
    """`(선분, 굽었나)` 를 **경로 순서대로**. `_path_polyline` 과 분류판이 함께 쓰는 뿌리."""
    if not dstr:
        return []
    try:
        pieces = list(_SvgPath(dstr).segments())
    except Exception:                                           # noqa: BLE001
        return [(seg, False) for seg in _path_polyline_legacy(dstr)]
    # ★ `svgelements` 는 `Z` 가 없는 경로에도 `Close` 조각을 붙일 수 있다. 그것을 선분으로
    #   세면 **끝점에서 시작점으로 돌아가는 가짜 현**이 생기고, 그 현은 x 를 크게 되돌려
    #   형태 검사(단조성)를 깨뜨린다 — 2026-09-08 회귀가 그 자리에서 잡았다
    #   (`(384,157)→(95,239)`, 뒤엣것이 그 경로의 `M` 시작점이었다).
    #   옛 손파서와 같은 규칙으로 맞춘다: **`d` 에 `Z` 가 있을 때만** 닫는 현을 센다.
    has_close = bool(re.search(r"[Zz]", dstr))
    out = []
    for piece in pieces:
        name = type(piece).__name__
        if name == "Move" or (name == "Close" and not has_close):
            continue
        start, end = getattr(piece, "start", None), getattr(piece, "end", None)
        if start is None or end is None:
            continue
        if name in ("Line", "Close"):
            out.append(((float(start.x), float(start.y),
                         float(end.x), float(end.y)), False))
            continue
        try:
            length = float(piece.length(error=1e-3))
        except Exception:                                       # noqa: BLE001
            length = _distance((float(start.x), float(start.y)),
                               (float(end.x), float(end.y)))
        steps = int(max(_CURVE_STEPS_MIN,
                        min(_CURVE_STEPS_MAX, math.ceil(length / _CURVE_CHORD_MAX))))
        prev = (float(start.x), float(start.y))
        for i in range(1, steps + 1):
            try:
                pt = piece.point(i / steps)
            except Exception:                                   # noqa: BLE001
                break
            cur = (float(pt.x), float(pt.y))
            out.append(((prev[0], prev[1], cur[0], cur[1]), True))
            prev = cur
    return out


def _svg_segments_split(svg):
    """형상선을 **곧은 것 / 굽은 것**으로 갈라 돌려준다 — F1 의 문턱이 둘에서 다르다."""
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 도형은 화면에 없다
    straight, curved = [], []
    for m in re.finditer(r"<rect([^>]*?)/?>", svg):
        a = m.group(1)
        if _effective(svg, m.start(), a, "stroke") in (None, "none"):
            continue
        x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
        w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        straight.extend(_moved(_element_matrix(svg, m.start(), a),
                               ((x, y, x + w, y), (x + w, y, x + w, y + h),
                                (x + w, y + h, x, y + h), (x, y + h, x, y))))
    for m in re.finditer(r"<line([^>]*?)/?>", svg):
        a = m.group(1)
        straight.extend(_moved(_element_matrix(svg, m.start(), a),
                               [tuple(float(_attr(a, k, "0"))
                                      for k in ("x1", "y1", "x2", "y2"))]))
    for m in re.finditer(r"<path([^>]*?)/?>", svg):
        a = m.group(1)
        dstr = _attr(a, "d")
        if dstr:
            mat = _element_matrix(svg, m.start(), a)
            s_part, c_part = _path_polyline_classified(dstr)
            straight.extend(_moved(mat, s_part))
            curved.extend(_moved(mat, c_part))
    straight.extend(_polygon_segments(svg))
    curved.extend(_stroked_ellipse_segments(svg))
    return straight, curved


def _curved_shape_boxes(svg):
    """테두리가 있는 `<circle>`·`<ellipse>` 의 바깥 상자 — **글자가 그 안에 통째로 들었나**만 본다.

    안에 든 글자는 「테두리에서 몇 떨어졌나」로 재면 안 된다(그 판정은 «가운데인가» 다).
    상자로 근사하는 것이라 모서리 쪽은 느슨하지만, **느슨한 쪽이 안전한 방향**이다 —
    새 검사가 멀쩡한 조판을 막는 것보다 한 건 놓치는 쪽이 낫다.
    """
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 도형은 화면에 없다
    out = []
    for tag, rx_name, ry_name in (("circle", "r", "r"), ("ellipse", "rx", "ry")):
        for m in re.finditer(r"<" + tag + r"([^>]*?)/?>", svg):
            a = m.group(1)
            if _effective(svg, m.start(), a, "stroke") in (None, "none"):
                continue
            cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
            rx, ry = float(_attr(a, rx_name, "0")), float(_attr(a, ry_name, "0"))
            if rx > 0 and ry > 0:
                out.append((cx - rx, cy - ry, cx + rx, cy + ry))
    return out


def _polygon_segments(svg):
    """`<polygon>`·`<polyline>` 의 변. **읽는 코드가 아예 없던 자리다**(2026-09-08).

    실측(785삽화): `polyline` 16개. 적어 보이지만 그 중 하나가 전기전자 `fig-ee04-tau-read`
    의 지수 곡선이었고, 「63% 지점」 라벨이 그 위에 얹힌 것을 **아무 자도 못 봤다**.
    개수가 아니라 «그 자리에 자가 없었다» 가 요점이다.
    """
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 도형은 화면에 없다
    out = []
    for tag in ("polygon", "polyline"):
        for m in re.finditer(r"<" + tag + r"([^>]*?)/?>", svg):
            a = m.group(1)
            if _effective(svg, m.start(), a, "stroke") in (None, "none"):
                continue
            nums = [float(v) for v in re.findall(r"-?\d*\.?\d+(?:e-?\d+)?",
                                                 _attr(a, "points", ""))]
            pts = list(zip(nums[0::2], nums[1::2]))
            if len(pts) < 2:
                continue
            if tag == "polygon":
                pts.append(pts[0])                    # 닫힌 도형은 마지막 변도 있다
            out.extend(_moved(_element_matrix(svg, m.start(), a),
                              [(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])
                               for i in range(len(pts) - 1)]))
    return out


def _path_polyline_legacy(dstr):
    """옛 손파서 — `svgelements` 가 그 `d` 를 못 읽을 때만(조용히 0을 내지 않기 위해).

    ★ 곡선을 실제로 편다 (열린 날 2026-07-29, thermo-ch03 세션 보고).
      예전에는 `C/S/Q/T` 를 **시작점-끝점 직선(현)** 으로만 봤다. 볼록한 곡선일수록 오차가
      커져서 포화 돔에서는 **30~40px** 이 났고, 그 결과 ⑴ 곡선 위에 얹힌 라벨을 '멀리 있다'고
      읽어 F4가 침묵하고 ⑵ 반대로 곡선 밖 라벨을 '겹친다'고 신고했다.
      즉 곡선을 쓰는 삽화가 많은 챕터일수록 **기하 검사가 조용히 꺼졌다.**
      '빠뜨렸다'가 아니라 근사 오차가 검사 결과와 구별되지 않는 구조가 원인이다.

    남은 근사: `A`(호)는 여전히 현으로 본다. 이 리포의 SVG에 아직 A가 없어서
    지금 고치면 검증할 대상이 없다 — 쓰기 시작하면 그때 같은 방식으로 편다.
    """
    toks = re.findall(r"[MLHVZCSQTAmlhvzcsqta]|-?\d*\.?\d+(?:e-?\d+)?", dstr)
    segs, cur, start, i, cmd = [], None, None, 0, None
    prev_ctrl, prev_kind = None, None
    ARG_N = {"M": 2, "L": 2, "H": 1, "V": 1, "C": 6, "S": 4, "Q": 4, "T": 2, "A": 7}
    while i < len(toks):
        t = toks[i]
        if t.isalpha():
            cmd = t
            i += 1
            if cmd in "Zz":
                if cur and start and cur != start:
                    segs.append((cur[0], cur[1], start[0], start[1]))
                cur = start
            continue
        n = ARG_N.get(cmd.upper(), 2)
        args = [float(x) for x in toks[i:i + n]]
        if len(args) < n:
            break
        i += n
        rel = cmd.islower()
        cx, cy = cur or (0.0, 0.0)
        u = cmd.upper()
        if u in ("C", "S", "Q", "T"):
            pts = [((cx + args[j]) if rel else args[j],
                    (cy + args[j + 1]) if rel else args[j + 1])
                   for j in range(0, len(args), 2)]
            # S·T의 첫 제어점은 직전 곡선의 제어점을 현재 점에 대해 반사한 것이다.
            # 직전이 곡선이 아니면 현재 점 자신(SVG 스펙).
            reflected = (2 * cx - prev_ctrl[0], 2 * cy - prev_ctrl[1]) if prev_ctrl else (cx, cy)
            if u == "C":
                ctrls = pts
            elif u == "S":
                ctrls = [reflected if prev_kind in ("C", "S") else (cx, cy)] + pts
            elif u == "Q":
                ctrls = pts
            else:
                ctrls = [reflected if prev_kind in ("Q", "T") else (cx, cy)] + pts
            flat = _bezier_points((cx, cy), ctrls, _bezier_steps([(cx, cy)] + ctrls))
            if cur is not None:
                prev_pt = (cx, cy)
                for pt in flat:
                    segs.append((prev_pt[0], prev_pt[1], pt[0], pt[1]))
                    prev_pt = pt
            cur = flat[-1]
            prev_ctrl, prev_kind = ctrls[-2], u
            continue
        prev_ctrl, prev_kind = None, None
        if u == "H":
            nxt = (cx + args[0] if rel else args[0], cy)
        elif u == "V":
            nxt = (cx, cy + args[0] if rel else args[0])
        else:  # M L A — A(호)만 아직 끝점 직선 근사
            px, py = args[-2], args[-1]
            nxt = (cx + px, cy + py) if rel else (px, py)
        if u == "M":
            start = nxt
        elif cur is not None:
            segs.append((cx, cy, nxt[0], nxt[1]))
        cur = nxt
        if u == "M":
            cmd = "l" if rel else "L"  # M 뒤 잉여 좌표쌍은 L로 처리 (SVG 스펙)
    return segs

def _svg_segments_by_element(svg):
    """형상선을 **그린 요소별로 묶어** 돌려준다 — `[[선분, …], …]`.

    ★★ **왜 필요한가 — 「한 끝은 안, 다른 끝은 밖」은 조각이 아니라 「그린 것」의 성질이다**
      (열린 날 2026-09-08). 원 윤곽 관통 판정이 **선분 하나**를 놓고 그 둘을 물었는데,
      경로 표본이 촘촘해지자(현 1.5) 어떤 조각도 «±3 밖» 을 못 채워 **관통이 통째로 안
      잡혔다.** 그래서 그 검사만 옛 성긴 파서를 쓰는 빚이 남아 있었다 — 자를 정확하게 만들수록
      검사가 죽는 구조였고, 그건 표본 수가 아니라 **묻는 단위**가 틀린 것이다.
      요소로 묶어 물으면 «이 선/경로가 원을 가로지르나» 가 되어 **표본 수와 무관**해진다.
    """
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 도형은 화면에 없다
    out = []
    for m in re.finditer(r"<rect([^>]*?)/?>", svg):
        a = m.group(1)
        if _effective(svg, m.start(), a, "stroke") in (None, "none"):
            continue
        x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
        w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        out.append(_moved(_element_matrix(svg, m.start(), a),
                          ((x, y, x + w, y), (x + w, y, x + w, y + h),
                           (x + w, y + h, x, y + h), (x, y + h, x, y))))
    for m in re.finditer(r"<line([^>]*?)/?>", svg):
        a = m.group(1)
        out.append(_moved(_element_matrix(svg, m.start(), a),
                          [tuple(float(_attr(a, k, "0"))
                                 for k in ("x1", "y1", "x2", "y2"))]))
    for m in re.finditer(r"<path([^>]*?)/?>", svg):
        a = m.group(1)
        dstr = _attr(a, "d")
        if dstr:
            # ★ **부분경로(`M` 으로 새로 시작하는 조각)마다 따로 묶는다.** 한 `<path>` 에
            #   여러 도막을 담는 삽화가 있어서, 통째로 묶으면 서로 다른 도막의 안/밖이
            #   섞여 «가로지른다» 가 된다.
            for sub in _path_subpaths(dstr):
                segs = _moved(_element_matrix(svg, m.start(), a), _path_polyline(sub))
                if segs:
                    out.append(segs)
    for group in _polygon_segments_by_element(svg):
        out.append(group)
    return [g for g in out if g]


def _polygon_segments_by_element(svg):
    """`<polygon>`·`<polyline>` 의 변을 요소별로 묶어."""
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 도형은 화면에 없다
    out = []
    for tag in ("polygon", "polyline"):
        for m in re.finditer(r"<" + tag + r"([^>]*?)/?>", svg):
            a = m.group(1)
            if _effective(svg, m.start(), a, "stroke") in (None, "none"):
                continue
            nums = [float(v) for v in re.findall(r"-?\d*\.?\d+(?:e-?\d+)?",
                                                 _attr(a, "points", ""))]
            pts = list(zip(nums[0::2], nums[1::2]))
            if len(pts) < 2:
                continue
            if tag == "polygon":
                pts.append(pts[0])
            out.append(_moved(_element_matrix(svg, m.start(), a),
                              [(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])
                               for i in range(len(pts) - 1)]))
    return out


def _svg_segments_coarse(svg):
    """`_svg_segments` 와 같되 **곡선을 옛 성긴 표본으로** 편다.

    ☒ **쓰는 자리가 없어졌다 (2026-09-08).** 원 윤곽 관통 판정이 요소 단위로 바뀌면서
      성긴 표본이 필요 없어졌다(`_svg_segments_by_element` 독스트링이 정본). 함수는
      옛 파서를 부르는 통로로만 남아 있고, 지우기 전에 **한 판 더 돌려 볼 자리**다.
    """
    return _svg_segments(svg, _flatten=_path_polyline_legacy)


def _svg_segments(svg, _flatten=None):
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 도형은 화면에 없다
    flatten = _flatten or _path_polyline
    segs = []
    # Stroke-only rectangles are common control-volume and system-boundary outlines.
    # They used to be omitted, so a label could straddle a vertical boundary unnoticed.
    for m in re.finditer(r"<rect([^>]*?)/?>", svg):
        a = m.group(1)
        # stroke는 조상 <g>에서 물려받을 수 있다 — 자기 속성만 보면 그런 상자가 통째로 안 보인다.
        if _effective(svg, m.start(), a, "stroke") in (None, "none"):
            continue
        x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
        w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        # ★ 변환은 여기서 먹인다 — 안 먹이면 **돌려 놓은 상자가 화면에 없는 자리**로 잡힌다
        #   (`_element_matrix` 독스트링이 정본).
        segs.extend(_moved(_element_matrix(svg, m.start(), a),
                           ((x, y, x + w, y), (x + w, y, x + w, y + h),
                            (x + w, y + h, x, y + h), (x, y + h, x, y))))
    for m in re.finditer(r"<line([^>]*?)/?>", svg):
        a = m.group(1)
        segs.extend(_moved(_element_matrix(svg, m.start(), a),
                           [tuple(float(_attr(a, k, "0"))
                                  for k in ("x1", "y1", "x2", "y2"))]))
    for m in re.finditer(r"<path([^>]*?)/?>", svg):
        a = m.group(1)
        dstr = _attr(a, "d")
        if dstr:
            segs.extend(_moved(_element_matrix(svg, m.start(), a), flatten(dstr)))
    if _flatten is None:                 # 성긴 판(원 관통 판정)은 옛 범위를 그대로 둔다
        segs.extend(_polygon_segments(svg))
    return segs


# 원 둘레를 폴리라인으로 근사할 때 쓰는 조각 수. **고른 값**이다(잰 값이 아니다).
# 근거: 조각 하나가 벌어지는 각이 360/32 = 11.25°이고, 그때 현과 호의 최대 벌어짐은
# r(1-cos(11.25°/2)) = r x 0.00482 이다. 이 리포의 원 반지름은 대개 60~140 이므로
# 오차는 0.3~0.7 단위 — 글자 상자(가장 작은 글자도 한 변이 9 단위 이상)로 판정하는
# 자리에서는 판정을 뒤집지 못한다. 조각을 늘리면 정확도가 아니라 시간만 는다.
_ELLIPSE_SEGMENTS = 32


def _stroked_ellipse_segments(svg):
    """테두리만 있는 `<circle>`·`<ellipse>` 의 둘레를 선분 목록으로 돌려준다.

    ★ 열린 날 2026-09-08. **이 리포에서 원 윤곽은 어떤 글자 충돌 검사도 안 받고 있었다.**

    사용자 지적: *"도형에 텍스트 가려지지 말라고 한건 되게 처음부터 만든 규약인데
    이게 아직도 안지켜지는게 되게 놀랍네"* — 응용고체역학 `fig-11-mohr-circle` 의
    `σ1`·`σ2` 라벨이 원 둘레 위에 앉아 있었는데 빌드는 초록이었다.

    **왜 안 걸렸나 — 자가 도형을 못 봤다.** 두 수집기가 원을 서로에게 미뤘다:

    - `_svg_segments` 는 `rect`·`line`·`path` 만 모았다 — 원은 아예 안 봤다.
    - `_svg_filled_shapes` 는 원을 보지만 `fill:none` 이면 건너뛴다.

    그래서 **테두리만 있는 원은 두 자 어디에도 안 들어갔다.** 「글자가 선/패스와 교차」·
    F1 여백·F4 셋이 전부 그 원에 대해 침묵했다. 모어원·풀리·관 단면·베어링처럼
    원을 윤곽으로 쓰는 삽화 전부가 같은 구멍 안에 있었다(한 삽화의 문제가 아니다).

    회전은 여기서 함께 받는다 — `transform='rotate(deg [cx cy])'` 를 실제로 적용해
    표본점을 돌린다. 회전 타원을 도형 검사가 못 보던 것(2026-09-07 인계 111행)의
    절반이 이 자리에서 같이 닫힌다(나머지 절반은 `_svg_filled_shapes` 쪽이다).
    """
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 도형은 화면에 없다
    out = []
    for tag, rx_name, ry_name in (("circle", "r", "r"), ("ellipse", "rx", "ry")):
        for m in re.finditer(r"<" + tag + r"([^>]*?)/?>", svg):
            a = m.group(1)
            if _effective(svg, m.start(), a, "stroke") in (None, "none"):
                continue
            # 시간율의 점은 **글자의 일부**다 — `_svg_filled_shapes` 가 두는 예외와 같은 자리.
            if "rate-dot" in _attr(a, "class", ""):
                continue
            cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
            rx, ry = float(_attr(a, rx_name, "0")), float(_attr(a, ry_name, "0"))
            if rx <= 0 or ry <= 0:
                continue
            rot = re.search(r"rotate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+))?\s*\)",
                            _attr(a, "transform", ""))
            th = math.radians(float(rot.group(1))) if rot else 0.0
            ox = float(rot.group(2)) if rot and rot.group(2) is not None else 0.0
            oy = float(rot.group(3)) if rot and rot.group(3) is not None else 0.0
            cos_t, sin_t = math.cos(th), math.sin(th)
            pts = []
            for i in range(_ELLIPSE_SEGMENTS + 1):
                ang = 2 * math.pi * i / _ELLIPSE_SEGMENTS
                px, py = cx + rx * math.cos(ang), cy + ry * math.sin(ang)
                dx, dy = px - ox, py - oy
                pts.append((ox + dx * cos_t - dy * sin_t, oy + dx * sin_t + dy * cos_t))
            out.extend((pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])
                       for i in range(_ELLIPSE_SEGMENTS))
    return out

def _rotated_ellipse(a, cx, cy, rx, ry):
    """`transform='rotate(deg [ox oy])'` 를 적용한 타원의 `(cx, cy, rx, ry)`.

    재는 것: 중심은 회전 중심 둘레로 돌리고, 반지름은 90° 배수면 맞바꾼다.
    못 보는 것: 90° 배수가 아닌 회전은 축 정렬 타원으로 못 쓰니 회전 타원을 감싸는
    상자의 반폭으로 어림한다(크게 잡는 쪽). 다른 변환(translate·scale)은 안 읽는다.
    """
    rot = re.search(r"rotate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+))?\s*\)",
                    _attr(a, "transform", ""))
    if not rot:
        return cx, cy, rx, ry
    deg = float(rot.group(1))
    ox = float(rot.group(2)) if rot.group(2) is not None else 0.0
    oy = float(rot.group(3)) if rot.group(3) is not None else 0.0
    th = math.radians(deg)
    c, s = math.cos(th), math.sin(th)
    dx, dy = cx - ox, cy - oy
    ncx, ncy = ox + dx * c - dy * s, oy + dx * s + dy * c
    q = deg % 180
    if abs(q) < 1e-6 or abs(q - 180) < 1e-6:
        return ncx, ncy, rx, ry
    if abs(q - 90) < 1e-6:
        return ncx, ncy, ry, rx
    return (ncx, ncy, math.sqrt((rx * c) ** 2 + (ry * s) ** 2),
            math.sqrt((rx * s) ** 2 + (ry * c) ** 2))


def _filled_ellipses(svg, viewbox):
    """채운 `<circle>`·`<ellipse>` 를 `(cx, cy, rx, ry, 바깥상자)` 로.

    ★★ **원을 사각형으로 재던 자리다** (열린 날 2026-09-08). `_svg_filled_shapes` 는 원을
      **바깥 사각형**으로 담는다 — 그 사각형의 네 모서리는 원 밖이므로, 원 옆 대각선
      자리에 놓은 라벨이 «도형 경계에 걸침» 으로 신고된다. 실측: 응용유체
      `fig-ch09-separation` 의 「순압력구배」를 원 밖 25 에 놓았는데도 걸렸다(원 반지름 80,
      바깥 사각형 160x160 의 모서리 자리). **그림이 옳은데 자가 틀린 신고**라, 그것을 피해
      라벨을 옮기면 자가 조판을 정하게 된다.
    ★ 바깥 상자를 함께 돌려주는 이유는 **같은 도형을 두 번 세지 않기 위해서**다 —
      부르는 쪽이 `_svg_filled_shapes` 의 그 사각형을 빼고 이 원으로 판정한다.
    """
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 도형은 화면에 없다
    vx, vy, vw, vh = viewbox
    out = []
    for tag, rx_name, ry_name in (("circle", "r", "r"), ("ellipse", "rx", "ry")):
        for m in re.finditer(r"<" + tag + r"([^>]*?)/?>", svg):
            a = m.group(1)
            fill = _effective(svg, m.start(), a, "fill")
            if fill is None or fill == "none":
                continue
            if "rate-dot" in _attr(a, "class", ""):
                continue                       # 시간율의 점은 글자의 일부다(아래 주석이 정본)
            cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
            rx, ry = float(_attr(a, rx_name, "0")), float(_attr(a, ry_name, "0"))
            if rx <= 0 or ry <= 0:
                continue
            # 상자는 회전 타원을 감싸는 반폭으로, 판정은 원래 반지름 + 회전각으로 한다 —
            # 반폭으로 다시 그린 축 정렬 타원은 회전 타원을 못 감싸 누락 · 오탐이 났다(Codex 검토 REV-018).
            ncx, ncy, hx, hy = _rotated_ellipse(a, cx, cy, rx, ry)
            rot = re.search(r"rotate\(\s*(-?[\d.]+)", _attr(a, "transform", ""))
            deg = float(rot.group(1)) % 180 if rot else 0.0
            box = (ncx - hx, ncy - hy, ncx + hx, ncy + hy)
            if box[0] <= vx and box[1] <= vy and box[2] >= vx + vw and box[3] >= vy + vh:
                continue                       # 배경판
            if deg in (0.0, 90.0):             # 직각 회전은 반폭이 곧 반지름이다
                out.append((ncx, ncy, hx, hy, box, 0.0))
            else:
                out.append((ncx, ncy, rx, ry, box, math.radians(deg)))
    return out


def _pt_seg_dist(px, py, ax, ay, bx, by):
    """점에서 선분까지의 거리 — 순수 함수."""
    dx, dy = bx - ax, by - ay
    l2 = dx * dx + dy * dy
    if l2 == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / l2))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def _poly_x_ellipse(poly, cx, cy, rx, ry, th=0.0):
    """볼록 다각형과 채운 타원이 `(겹치나, 통째로 들었나)`.

    타원을 **단위원으로 만드는 자리**로 옮겨서 본다(중심을 원점으로, th 만큼 역회전, 반지름으로 나눈다).
    그 자리에서 다각형은 여전히 볼록하므로 판정이 정확하다 — 바깥 상자로 어림하지 않는다.
    """
    if rx <= 0 or ry <= 0:
        return False, False
    c, s = math.cos(-th), math.sin(-th)
    pts = [(((x - cx) * c - (y - cy) * s) / rx, ((x - cx) * s + (y - cy) * c) / ry) for x, y in poly]
    if all(px * px + py * py <= 1.0 for px, py in pts):
        return True, True
    if _point_in_poly((0.0, 0.0), pts):
        return True, False
    for i in range(len(pts)):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % len(pts)]
        if _pt_seg_dist(0.0, 0.0, ax, ay, bx, by) <= 1.0:
            return True, False
    return False, False


def _svg_filled_shapes(svg, viewbox):
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 도형은 화면에 없다
    vx, vy, vw, vh = viewbox
    shapes = []

    def add_rect(x0, y0, x1, y1):
        # viewBox 전체를 덮는 배경판은 텍스트와의 경계 교차 대상이 아니다.
        if x0 <= vx and y0 <= vy and x1 >= vx + vw and y1 >= vy + vh:
            return
        shapes.append((x0, y0, x1, y1))

    # fill도 조상 <g>에서 물려받는다 — `<g fill='…'><path …/></g>` 로 그린 화살촉이
    # '채운 도형'으로 안 보여 z-order·halo 판정 밖에 있었다(2026-07-30).
    for m in re.finditer(r"<rect([^>]*?)/?>", svg):
        a = m.group(1)
        fill = _effective(svg, m.start(), a, "fill")
        if fill is None or fill == "none":
            continue
        x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
        w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        add_rect(x, y, x + w, y + h)
    for tag, rx_name, ry_name in (("circle", "r", "r"), ("ellipse", "rx", "ry")):
        for m in re.finditer(r"<" + tag + r"([^>]*?)/?>", svg):
            a = m.group(1)
            fill = _effective(svg, m.start(), a, "fill")
            if fill is None or fill == "none":
                continue
            # ★ 시간율의 점(`class='rate-dot'`)은 **글자의 일부**이지 도형이 아니다
            #   (열린 날 2026-08-12). 삽화에서도 뷰어처럼 점을 그리기로 하자마자,
            #   그 점이 자기가 얹힌 글자에 대해 *"글자가 도형 경계에 걸침"* 을 6건 냈다.
            #   `<g class='frac'>` 의 분수선이 자기 분자·분모에게 '선'이 아닌 것과 같은 자리다 —
            #   **태깅이 없으면 정상 조판이 전부 위반으로 신고된다.**
            if "rate-dot" in _attr(a, "class", ""):
                continue
            cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
            rx, ry = float(_attr(a, rx_name, "0")), float(_attr(a, ry_name, "0"))
            cx, cy, rx, ry = _rotated_ellipse(a, cx, cy, rx, ry)
            add_rect(cx - rx, cy - ry, cx + rx, cy + ry)
    for m in re.finditer(r"<path([^>]*?)/?>", svg):
        a = m.group(1)
        fill, dstr = _effective(svg, m.start(), a, "fill"), _attr(a, "d")
        if fill is None or fill == "none" or not dstr:
            continue
        for subpath in (p for p in re.split(r"(?=[Mm])", dstr) if p.strip()):
            segments = _path_polyline(subpath)
            points = [(s[0], s[1]) for s in segments]
            points.extend((s[2], s[3]) for s in segments)
            if points:
                xs, ys = zip(*points)
                add_rect(min(xs), min(ys), max(xs), max(ys))
    return shapes

def _ccw(p, q, r):
    return (r[1] - p[1]) * (q[0] - p[0]) - (q[1] - p[1]) * (r[0] - p[0])


def _seg_x_seg(a, b):
    p1, p2, p3, p4 = (a[0], a[1]), (a[2], a[3]), (b[0], b[1]), (b[2], b[3])
    d1, d2 = _ccw(p3, p4, p1), _ccw(p3, p4, p2)
    d3, d4 = _ccw(p1, p2, p3), _ccw(p1, p2, p4)
    return ((d1 > 0) != (d2 > 0)) and ((d3 > 0) != (d4 > 0))

def _seg_x_rect(seg, r):
    x0, y0, x1, y1 = r
    # 선분 둘레 상자가 직사각형과 아예 떨어져 있으면(엄격히 바깥) 끝점 포함도 변 교차도 없다 — 정밀 계산 전에 거른다.
    #   결과는 그대로다(2026-10-23, 응열 ch08 실측 22만 회 호출 · 변 교차 89만 회).
    if (max(seg[0], seg[2]) < min(x0, x1) or min(seg[0], seg[2]) > max(x0, x1)
            or max(seg[1], seg[3]) < min(y0, y1) or min(seg[1], seg[3]) > max(y0, y1)):
        return False
    if x0 <= seg[0] <= x1 and y0 <= seg[1] <= y1:
        return True
    if x0 <= seg[2] <= x1 and y0 <= seg[3] <= y1:
        return True
    edges = [(x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0)]
    return any(_seg_x_seg(seg, e) for e in edges)

def _rect_x_rect(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]

def _point_to_segment_distance(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    denom = dx * dx + dy * dy
    if not denom:
        return _distance((px, py), (x1, y1))
    t = max(0, min(1, ((px - x1) * dx + (py - y1) * dy) / denom))
    return _distance((px, py), (x1 + t * dx, y1 + t * dy))

def _segment_to_rect_distance(seg, rect):
    if _seg_x_rect(seg, rect):
        return 0.0
    x0, y0, x1, y1 = rect
    return min(_point_to_segment_distance(px, py, *seg)
               for px, py in ((x0, y0), (x0, y1), (x1, y0), (x1, y1)))

POINT_MARKER_MAX_R = 6.0       # 점 표식으로 볼 채운 원의 반지름 상한(이 리포 점 표식 실측 3~5)
POINT_LABEL_REACH_EM = 3.0     # 점에서 이만큼(글자 크기 배) 안의 가장 가까운 글자를 그 점의 이름표로 본다


def point_label_split_hits(svg):
    """점 표식과 그 이름표 사이를 다른 선이 가르는 자리 — 순수 함수.

    재는 것: 채운 작은 원(r ≤ POINT_MARKER_MAX_R)마다, 그 원이 가장 가까운 표식인 글자(거리 ≤ 3em)를 이름표로 보고
      원 중심 → 글자 상자의 가장 가까운 점을 잇는 선분이 다른 선(그 원을 지나는 선은 뺀다)과 교차하는지.
    왜: 응고 ch11 모어원에서 Y(10, −40)·X(20, 120) 을 τ 축 너머에 둬 점과 이름 사이를 축이 갈랐다(사용자 2026-10-10
      「타우축때매 겹치는거면 점 위로 하게 해도 됐잖아 · 연관성을 어디로 배치시키는게 더 연관성 높게 할지에 대해 로직이 없나」).
    못 보는 것: 변환(transform) 안의 원 · 이름표가 더 먼 다른 점의 것인 경우(가장 가까운 점으로만 짝짓는다) · 굽은 둘레(원 둘레는 선분 근사로 본다).
    """
    svg = _drawable(svg)
    marks = []
    for m in re.finditer(r"<circle([^>]*?)/?>", svg):
        a = m.group(1)
        try:
            r = float(_attr(a, "r", "0"))
        except ValueError:
            continue
        fill = (_effective(svg, m.start(), a, "fill", "") or "").strip().lower()
        if 0 < r <= POINT_MARKER_MAX_R and fill not in ("", "none"):
            marks.append((float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0")), r))
    if not marks:
        return []
    segs = _svg_segments(svg) + _stroked_ellipse_segments(svg)
    out = []
    for t in _svg_texts(svg):
        if t["rot"]:
            continue
        b = _text_bbox(t)

        def gap(mk):
            dx = max(b[0] - mk[0], 0, mk[0] - b[2])
            dy = max(b[1] - mk[1], 0, mk[1] - b[3])
            return math.hypot(dx, dy)
        mk = min(marks, key=gap)
        if gap(mk) > t["fs"] * POINT_LABEL_REACH_EM:
            continue
        near = (min(max(mk[0], b[0]), b[2]), min(max(mk[1], b[1]), b[3]))
        link = (mk[0], mk[1], near[0], near[1])
        for s in segs:
            if _point_to_segment_distance(mk[0], mk[1], *s) <= mk[2] + 1.5:
                continue   # 그 점을 지나는 선(지름·축 위의 점)은 이름표를 가르지 않는다
            if _seg_x_seg(link, s):
                out.append("이름표 %r 와 그 점(%.0f,%.0f) 사이를 선이 가른다 — 점 쪽(위·아래·옆)으로 옮길 것"
                           % (t["s"][:20], mk[0], mk[1]))
                break
    return out


# 고른 값: 그림 안 이름표 간격 하한이 0.5em(F1)이라, 그림 전체 설명 줄은 그 두 배로 위계를 가른다.
#   응고 ch11 위 4번 「E = 70 GPa」↔「점선이 원래 요소」 0.45em 이 「붙어 있다」로 지적됐고 1.3em 으로 고친 뒤 통과.
CAPTION_GAP_MIN_EM = 1.0


def caption_block(texts):
    """y 순으로 정렬된 글자 목록에서 맨 아래 캡션 블록(아래 → 위 순) — 맨 아래가 캡션이 아니면 [].

    블록은 맨 아래 줄과 **같은 색**인 줄까지만 잇는다 — 색이 묶음의 표시라(`_svg_texts` 「fill」), 다른 색 줄은
    그림 안 이름표다. 색을 안 보면 패널 이름표가 캡션 블록에 섞여 여백을 그 이름표 위에서 쟀다(2026-11-05 기공 ch21
    「봉우리 높이가 약 4.2분의 1」 + 회색 설명 줄 — 실제로 붙은 자리는 그 둘 사이였다).
    """
    if not texts or not _is_caption_text(texts[-1]):
        return []
    block = [texts[-1]]
    for t in reversed(texts[:-1]):
        if (_is_caption_text(t) and t["fill"] == block[0]["fill"]
                and block[-1]["y"] - t["y"] <= t["fs"] * 1.8):
            block.append(t)
        else:
            break
    return block


def figure_caption_gap_hits(svg):
    """그림 맨 아래 설명 줄(캡션 블록)이 그 위 그림 요소와 충분히 떨어졌나 — 순수 함수.

    재는 것: 맨 아래 글자가 캡션(`_is_caption_text`)이면, 그 위로 1.8em 안쪽에 이어진 캡션 줄까지 한 블록으로 묶고
      블록 상자 위끝과, 그보다 위에서 끝나는 글자·선분의 아래끝 중 가장 낮은 것 사이 간격이 CAPTION_GAP_MIN_EM 보다 작은지.
    왜: 그림 전체를 설명하는 줄과 그림 안 요소끼리의 이름표 간격이 같으면 설명 줄이 마지막 이름표에 딸려 보인다(사용자 2026-10-10
      「삽화 전체에 대해 가르키는거랑 삽화 서로 연관되는거랑은 여백 간격이 달라야지」, 같은 날 문제 2번에 이어 재발).
    못 보는 것: 캡션이 그림 위나 옆에 있는 경우 · 원·채운 도형의 아래끝(선분과 글자만 본다) · 캡션 판정이 한글 6음절 미만인 짧은 설명.
    """
    texts = [t for t in _svg_texts(svg) if not t["rot"]]
    if len(texts) < 2:
        return []
    texts.sort(key=lambda t: t["y"])
    block = caption_block(texts)
    if not block:
        return []
    top = min(_text_bbox(t)[1] for t in block)
    bottoms = [_text_bbox(t)[3] for t in texts if t not in block]
    bottoms += [max(s[1], s[3]) for s in _svg_segments(svg) + _stroked_ellipse_segments(svg)]
    above = [b for b in bottoms if b <= top]
    if not above:
        return []
    gap = top - max(above)
    need = block[-1]["fs"] * CAPTION_GAP_MIN_EM
    if gap < need:
        return ["설명 줄 %r 위 여백 %.1f < %.1f (%.1fem) — 그림 전체 설명은 그림 안 이름표보다 더 띄울 것"
                % (block[-1]["s"][:20], gap, need, CAPTION_GAP_MIN_EM)]
    return []


def _numeric_unit_labels(texts):
    pattern = r"\b\d+(?:\.\d+)?\s*(?:Pa|kPa|MPa|J|kJ|W|kW|m|cm|mm|m³|m/s|m/s²|°C)\b"
    return [t["s"] for t in texts if re.search(pattern, t["s"])]


# ── 공용 등축 프리미티브 ────────────────────────────────────────────────────────────
#
# **왜 도구인가.** `docs/삽화-규격.md` 「3D(등축투영)를 쓰는 조건」이 *"비용은 재사용으로
# 낮춘다 — 원기둥·직육면체·타원 단면은 공용 등축 프리미티브로 만들어 두고 재사용한다.
# 매번 좌표를 새로 잡는 것이 디버깅이 길어지는 진짜 원인이다"* 라고 이미 적어 뒀는데,
# **그 프리미티브가 없었다.** `iso_cuboid`·`iso_ellipse` 는 2026-08 에 이름만 생기고
# (열역학 `figure-spec-4.workorder.md`) 아무도 안 불렀다 — 그 삽화조차 좌표를 박아 넣었다.
# 부활시킨 자리는 3D 하한 배치(2026-09-07, 신호 3개짜리 8건)다.
#
# ★ **투영은 캐비닛(cabinet)이다 — 앞면이 찌그러지지 않는다.** 이 리포의 3D 조건은 셋 다
#   «단면»에 걸려 있어(단면적 A · 부피 변화 · 유동+단면), **단면이 참모양으로 보이는 것**이
#   진짜 등축(세 축 모두 기울이기)보다 읽기 쉽다. 원단면은 원으로, 사각단면은 직사각형으로
#   그려지고 깊이만 오른쪽 위로 물러난다.
# ★ 깊이의 기울기 `0.58` 은 **고른 값**이다 — tan30° = 0.577 에 맞춘 값이고, 이 리포의 첫
#   등축 삽화(열역학 `fig-mass-flow-column`)가 쓴 값과 같다. 새 값을 고르면 옛 삽화와
#   갈라진다(갈라짐이 이 부류의 재발 원인이다).
ISO_DEPTH_RISE = 0.58            # 깊이 1 만큼 물러날 때 화면에서 올라가는 양 (tan30°)


def iso_depth_offset(depth):
    """깊이 → 화면 변위 (dx, dy). 순수 함수 — 자와 생성기가 같은 값을 쓴다."""
    return (depth, -depth * ISO_DEPTH_RISE)


def iso_cuboid(x, y, width, depth, height):
    """직육면체 세 면(top·front·side)의 path data. `(x, y)` 는 앞면 **왼쪽 위**."""
    dx, dy = iso_depth_offset(depth)
    top = f"M{x} {y} L{x + width} {y} L{x + width + dx} {y + dy} L{x + dx} {y + dy} Z"
    front = f"M{x} {y} L{x + width} {y} L{x + width} {y + height} L{x} {y + height} Z"
    side = (f"M{x + width} {y} L{x + width + dx} {y + dy} "
            f"L{x + width + dx} {y + height + dy} L{x + width} {y + height} Z")
    return {"top": top, "front": front, "side": side}


def iso_ellipse(cx, cy, rx, ry):
    """등축 축에 수직인 단면의 타원 속성. 캐비닛 투영에서 앞단면은 `rx == ry`(참원)다."""
    return {"cx": cx, "cy": cy, "rx": rx, "ry": ry}


def iso_tube(x, y, r, depth):
    """깊이 축을 따라 누운 **원통**의 기하. `(x, y)` 는 앞단면 중심.

    돌려주는 것: 앞·뒤 단면 원 `(cx, cy, r)` 과 실루엣 두 줄. 실루엣은 깊이 방향에
    **수직**으로 반지름만큼 밀어 낸 평행선이다 — 캐비닛 투영에서 원통의 옆선은 언제나
    이 둘이고, 손으로 잡으면 삽화마다 접점이 어긋난다(그 어긋남이 이 부류의 재발 형태다).
    """
    dx, dy = iso_depth_offset(depth)
    length = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / length, dx / length
    return {"near": (x, y, r), "far": (x + dx, y + dy, r),
            "axis": (dx, dy),
            "silhouette": [((x + nx * r, y + ny * r), (x + dx + nx * r, y + dy + ny * r)),
                           ((x - nx * r, y - ny * r), (x + dx - nx * r, y + dy - ny * r))]}


def iso_tube_svg(x, y, r, depth, wall="#cbd5e0", face="#eef1f5",
                 stroke="#3a4252", stroke_width=2.0, face_stroke=None):
    """누운 원통 한 벌. **그리는 순서가 규격이다** — 뒤단면 → 몸통 → 앞단면.

    순서를 바꾸면 뒤단면 테두리가 몸통 위로 떠서 «관 속에 원이 하나 더 있는» 그림이 된다
    (빌드의 가림 검사는 글자만 본다 — 도형끼리는 사람이 본다).
    `face` 는 앞단면(단면적 A)의 색이다. 벽과 다른 색을 주는 것이 규격이다
    (`docs/삽화-규격.md` 「색으로 구분한다 — 단면·유체·벽을 무채색으로 겹쳐 그리지 않는다」).
    """
    g = iso_tube(x, y, r, depth)
    (fx, fy, _), (sx, sy) = g["far"], g["silhouette"][0][0]
    (ex, ey) = g["silhouette"][0][1]
    (sx2, sy2), (ex2, ey2) = g["silhouette"][1]
    body = (f"M{_fmt(sx)} {_fmt(sy)} L{_fmt(ex)} {_fmt(ey)} "
            f"L{_fmt(ex2)} {_fmt(ey2)} L{_fmt(sx2)} {_fmt(sy2)} Z")
    # ★ 몸통은 **테두리 없이 채우기만** 하고 옆선을 따로 긋는다. 닫힌 path 를 그대로
    #   그으면 뒤단면 자리에 **현(弦)이 한 줄 남아** 「관 끝에 띠가 하나 둘린」 그림이 된다
    #   (2026-09-07 첫 실사용 렌더에서 눈으로 잡았다 — 자는 이것을 못 본다).
    #   같은 이유로 뒤단면 원은 몸통보다 **먼저** 그린다: 그 원의 앞쪽 절반 테두리를
    #   몸통 채우기가 덮어 주므로 남는 것은 끝머리 반원뿐이다.
    return ("<g class='iso-tube'>"
            f"<circle cx='{_fmt(fx)}' cy='{_fmt(fy)}' r='{_fmt(r)}' fill='{wall}' "
            f"stroke='{stroke}' stroke-width='{_fmt(stroke_width)}'/>"
            f"<path d='{body}' fill='{wall}' stroke='none'/>"
            f"<line x1='{_fmt(sx)}' y1='{_fmt(sy)}' x2='{_fmt(ex)}' y2='{_fmt(ey)}' "
            f"stroke='{stroke}' stroke-width='{_fmt(stroke_width)}'/>"
            f"<line x1='{_fmt(sx2)}' y1='{_fmt(sy2)}' x2='{_fmt(ex2)}' y2='{_fmt(ey2)}' "
            f"stroke='{stroke}' stroke-width='{_fmt(stroke_width)}'/>"
            f"<circle cx='{_fmt(x)}' cy='{_fmt(y)}' r='{_fmt(r)}' fill='{face}' "
            f"stroke='{face_stroke or stroke}' stroke-width='{_fmt(stroke_width)}'/>"
            "</g>")


# ★ 축이 **화면 안에 누운** 관 — 갈래관·분기·노즐처럼 방향이 여럿인 배관에 쓴다.
#   `iso_tube` 는 축이 깊이 방향 하나뿐이라 Y 분기를 못 그린다.
# ★ 단면의 납작한 정도는 `ISO_DEPTH_RISE` 를 **그대로 다시 쓴다** — 참등축에서 주평면 안의
#   원은 단축/장축 = tan30° = 0.577 인 타원으로 투영되고, 깊이 기울기와 같은 수다.
#   상수를 따로 고르면 같은 그림 안에서 두 규칙이 갈린다.
ISO_SECTION_SQUASH = ISO_DEPTH_RISE


def iso_pipe(x1, y1, x2, y2, r):
    """양 끝이 `(x1,y1)`·`(x2,y2)` 인 관의 기하. 단면은 축에 수직인 **타원**이다.

    돌려주는 것: 실루엣 두 줄 · 양 끝 단면의 `(cx, cy, rx, ry, deg)`.
    `deg` 는 타원을 축 방향으로 돌리는 각이다(장축 = 축에 수직인 지름 `r`).
    """
    vx, vy = x2 - x1, y2 - y1
    length = math.hypot(vx, vy) or 1.0
    ux, uy = vx / length, vy / length
    nx, ny = -uy, ux
    deg = math.degrees(math.atan2(vy, vx))
    return {"axis": (ux, uy), "deg": deg,
            "near": (x1, y1, r * ISO_SECTION_SQUASH, r, deg),
            "far": (x2, y2, r * ISO_SECTION_SQUASH, r, deg),
            "silhouette": [((x1 + nx * r, y1 + ny * r), (x2 + nx * r, y2 + ny * r)),
                           ((x1 - nx * r, y1 - ny * r), (x2 - nx * r, y2 - ny * r))]}


def _iso_cap(cap, fill, stroke, sw):
    cx, cy, rx, ry, deg = cap
    return (f"<ellipse cx='{_fmt(cx)}' cy='{_fmt(cy)}' rx='{_fmt(rx)}' ry='{_fmt(ry)}' "
            f"transform='rotate({_fmt(deg)} {_fmt(cx)} {_fmt(cy)})' fill='{fill}' "
            f"stroke='{stroke}' stroke-width='{_fmt(sw)}'/>")


def iso_pipe_svg(x1, y1, x2, y2, r, wall="#cbd5e0", face="#eef1f5", stroke="#3a4252",
                 stroke_width=2.0, near_cap=True, far_cap=True, far_fill=None):
    """누운 관 한 벌. 순서는 `iso_tube` 와 같다 — 먼 단면 → 몸통 → 옆선 → 가까운 단면.

    `near_cap`·`far_cap` 을 끄면 그쪽 끝이 **열린 채**로 다른 관에 이어진다(분기·합류).
    끈 쪽에는 테두리가 안 남으므로 이어 붙인 자리가 이음매 없이 보인다.
    """
    g = iso_pipe(x1, y1, x2, y2, r)
    (ax, ay), (bx, by) = g["silhouette"][0]
    (cx2, cy2), (dx2, dy2) = g["silhouette"][1]
    body = (f"M{_fmt(ax)} {_fmt(ay)} L{_fmt(bx)} {_fmt(by)} "
            f"L{_fmt(dx2)} {_fmt(dy2)} L{_fmt(cx2)} {_fmt(cy2)} Z")
    out = ["<g class='iso-pipe'>"]
    if far_cap:
        out.append(_iso_cap(g["far"], far_fill or wall, stroke, stroke_width))
    out.append(f"<path d='{body}' fill='{wall}' stroke='none'/>")
    out.append(f"<line x1='{_fmt(ax)}' y1='{_fmt(ay)}' x2='{_fmt(bx)}' y2='{_fmt(by)}' "
               f"stroke='{stroke}' stroke-width='{_fmt(stroke_width)}'/>")
    out.append(f"<line x1='{_fmt(cx2)}' y1='{_fmt(cy2)}' x2='{_fmt(dx2)}' y2='{_fmt(dy2)}' "
               f"stroke='{stroke}' stroke-width='{_fmt(stroke_width)}'/>")
    if near_cap:
        out.append(_iso_cap(g["near"], face, stroke, stroke_width))
    out.append("</g>")
    return "".join(out)


def iso_cuboid_svg(x, y, width, depth, height, front="#eef1f5", top="#dbe3ea",
                   side="#c7d2dc", stroke="#3a4252", stroke_width=2.0):
    """직육면체 한 벌. 순서는 top → side → front (앞면이 마지막에 덮는다)."""
    f = iso_cuboid(x, y, width, depth, height)
    return ("<g class='iso-box'>"
            + "".join(f"<path d='{f[k]}' fill='{c}' stroke='{stroke}' "
                      f"stroke-width='{_fmt(stroke_width)}' stroke-linejoin='round'/>"
                      for k, c in (("top", top), ("side", side), ("front", front)))
            + "</g>")


# ★ 삽화 안의 분수를 조판하는 **공용 프리미티브** (신설 2026-07-30 — 검사 C9 와 한 쌍).
#
# 왜 도구로 만드나: 분수를 텍스트(`P/ρ`)로 쓰는 부류가 세 번 재발했고, 그 세 번 모두
# "고쳐라"는 알았지만 **어떻게 그리는지가 매번 새로 정해졌다.** 손으로 그리면 삽화마다
# 분수선 굵기·간격·중심선이 갈라지고, 그 갈라짐이 다음 지적("분수선과 등호가 같은 선상에
# 없어" — 인박스 2026-07-28)의 정체다. 좌표를 손으로 잡는 한 그 부류는 계속 돌아온다.
#
# 기하 결정과 근거:
#   · **분수선 y = 수식의 중심선(math axis)** — 인라인으로 쓸 때 등호와 같은 높이가 된다.
#   · 분자 baseline = 축 − 0.36em, 분모 baseline = 축 + 0.90em. 이 값은
#     `_text_bbox` 의 근사(위 0.78em · 아래 0.24em)로 잰 **글자 상자가 분수선에서
#     위아래 0.12em씩 떨어지도록** 역산한 것이다 — 겹치면 빌드의 글자·선 교차 검사에 걸린다.
#     그래서 상자 전체가 축을 기준으로 정확히 대칭(±1.14em)이 되고, 칸 가운데에 두면 가운데다.
#   · 분수선 길이 = max(분자, 분모) + 0.30em × 2. 굵기는 0.09em(하한 1.2) —
#     형상선(2~2.5)보다 가늘고 치수선 규격(≤1.5)과 겹치지만, 양 끝에 **틱이 없어서**
#     C7(치수선 태깅 누락)에는 걸리지 않는다. 30px 미만이면 치수 본선 후보도 아니다.
# ★★ 분자·분모 baseline 도 **산문 렌더러 실측값**이다 (2026-08-02, 사용자 3회차 지적).
#
#   사용자: *"내가 말한건 분모에서 2 사이 여백과 그 반대쪽 V와 분모 사이 여백 말한거였어"*
#
#   실측(브라우저 probe, 산문 `.frac` fs 15.5) — 분자 baseline 이 분수선 위로 **0.407em**,
#   분모 baseline 이 아래로 **1.065em**. 옛 삽화 값은 0.36 / 0.90 이었고, 이게 **눈에 보이는
#   비대칭**을 만들었다:
#       분자 쪽 틈 = 0.36em (V² 는 내림이 없어 baseline 이 곧 글자 아랫변)
#       분모 쪽 틈 = 0.90 − 0.70(대문자 높이) = **0.20em**
#   즉 **위가 아래의 1.8배**. 산문은 0.407 / (1.065−0.70)=0.365 로 **거의 대칭**이라 안 거슬린다.
#   → 두 값을 산문 실측치로 바꾼다. 분자 쪽을 그냥 줄이면 안 된다 — `ρ` 처럼 **내림이 있는 분자**가
#     분수선을 뚫는다(그게 옛 0.36 이 넉넉했던 이유다). 산문 값은 그 여유를 이미 품고 있다.
#   ★ **두 조건이 충돌한다 — 사용자가 골랐다(2026-08-02).**
#     ⑴ *칸 한가운데에 두면 가운데로 보인다* → 상자 축 대칭 → `DEN = NUM + 0.54`
#        (빌드 bbox 근사 ascent 0.78 / descent 0.24)
#     ⑵ *보이는 위·아래 틈이 같다* → `DEN = NUM + 0.71` (숫자 높이 실측)
#     동시에 성립하지 않는다. **사용자 판정: ⑵(보이는 여백 대칭).**
#     대가는 칸 가운데 정렬 시 0.085em 위로 치우치는 것이고, 분수를 칸에 넣는 삽화는 소수다.
#
#   값의 근거 — 산문 실측 위 0.407 / 아래 0.365 의 평균 **0.386** 을 양쪽에 같게 준다.
#   내림이 있는 분자(`ρ`, descent 0.23)도 0.386 − 0.23 = 0.156em 이 남아 분수선을 뚫지 않는다.
FRACTION_NUM_BASE = 0.386                        # 분자 baseline 이 축 위로 (em)
FRACTION_DEN_BASE = 0.386 + 0.71                 # = 1.096. 숫자 높이 0.71 만큼 더 내려야 틈이 같다
# ★★ 아래 세 값은 **산문 렌더러(`.frac`·`.frac-num`)를 브라우저에서 실측한 값**이다
#     (열린 날 2026-08-02, 사용자: *"2장은 아직도 삽화쪽 수식이 어색한 느낌인데"*).
#
#   ★ **맞춰야 할 자가 옆에 있었다.** 2026-08-01 에는 `RELATION_GAP = 0.28`(TeX thickmuskip)을
#     근거로 여백을 **넓혔는데**, 정작 사용자가 *"이쁘게 잘 나온다"* 고 한 것은 TeX 이 아니라
#     **이 뷰어의 산문 렌더러**였다. 같은 화면에 나란히 보이는 그것을 재면 됐다.
#
#   ★ 그리고 방향이 반대였다. 실측(fs 15.5) 대조 —
#       분수선 좌우 나옴  산문 **0.194em** vs 삽화 0.30em  (1.55배)
#       분수선 굵기      산문 **0.065em** vs 삽화 0.09em  (1.38배)
#       분수 양옆 여백    산문 **0.129em** vs 삽화 0.28em  (2.2배)
#     즉 `=` 에서 분자 글자까지 **산문 0.32em vs 삽화 0.58em** — 삽화가 거의 두 배였다.
#     인박스 R-8 은 *"답답하다"* 로 읽었지만 답답함의 원인은 **폰트 크기**(실효 15.9px)였고,
#     그건 따로 고쳤다. 여백은 건드리지 말았어야 했다.
#
#   ★ 관계/이항 구분도 없앴다 — **산문 렌더러에는 그 구분이 없다**(`margin:0 2px` 하나뿐).
#     기준이 산문이면 규칙도 산문의 것이어야 한다. TeX 규칙을 절반만 흉내 내면 둘 다 아니게 된다.
FRACTION_SIDE_PAD = 0.194    # 분수선이 글자보다 좌우로 더 나오는 양 (em) — 산문 실측
FRACTION_BAR_MIN = 1.0       # 분수선 굵기 하한 (px)
# ★ 분수선의 세로 위치 — **산문과 같은 자리**로 내렸다 (2026-08-02, 사용자 판정 "삽화를 고쳐라").
#
# ★★ **고쳐 놓고도 어긋나 있었다 — 상수를 「남의 글꼴」로 계산했기 때문이다** (2026-08-07 재측정).
#   사용자: *"왜 구분선과 등호가 같은 선에 안 있고 약간 위로 올라간거지 … 삽화에 들어가는
#   수식만 그러던데."* **맞는 지적이었다.**
#
#   2026-08-02 의 계산은 `=` 잉크가 baseline 위 **0.17~0.52em**(중심 0.345)이라는 값을 썼는데,
#   그건 **산문이 쓰는 글꼴(Cascadia Code)** 의 값이다. 삽화는 아래 `MATH_FONT` 가 스택을
#   줄여 놓아 **Consolas** 로 그려졌고, 그 글꼴의 `=` 잉크는 **0.14~0.40em**(중심 0.27)이다.
#   → 분수선 baseline−0.124em 은 `=` 잉크의 **아래쪽 획보다도 더 아래**(0.14 < 0.124 아님에
#   주의: 0.124 < 0.14) 로 떨어져, 글자 하나만큼 밑에 있는 것처럼 보인다.
#
#   ☞ **글꼴을 산문과 같게 맞추고(아래) 값을 산문 실측 그대로 쓴다.** 브라우저 실측
#   (`.fmath` 19px, 2026-08-07): 분수선 = baseline − **0.2417em**, 이때 `=` 중심보다
#   **0.103em 아래**. 새 글꼴의 `=` 잉크는 0.17~0.52em 이므로 이 값이 산문을 그대로 재현한다.
FRACTION_AXIS = 0.242        # 보통 글자 baseline 에서 수식 중심선까지 (em) — 산문 실측
# ★ 수식 글꼴 — **산문 수식과 같은 등폭 글꼴을 쓴다** (2026-08-02, 사용자 지적:
#   *"왜 수식으로 나타낸거와 삽화쪽에서 수식 나타낸게 일관적이지 않고 달라야 하는질 모르겠어"*).
#
# ★★ **그때 스택을 줄인 것이 이 부류의 뿌리였다** (2026-08-07). 옛 주석은 *"따옴표가 필요한
#   이름(`"SF Mono"` 등)은 SVG 속성 안에서 인용 충돌을 만들 수 있어 뺐다"* 고 적어 두었는데,
#   ⑴ **작은따옴표로 감싼 속성 안의 큰따옴표는 XML 에서 정상**이라 그 걱정은 근거가 없었고
#   ⑵ 이름을 빼자 **Windows 에서 산문은 Cascadia Code, 삽화는 Consolas** 로 갈렸다.
#   실측 차이(2026-08-07): advance 0.586 vs 0.550 · `=` 잉크 0.17~0.52 vs 0.14~0.40.
#   즉 *"같은 글꼴을 쓴다"* 고 선언해 놓고 두 글꼴을 쓰고 있었고, 그 위에서 계산한 상수가
#   전부 한쪽 글꼴 기준이 됐다(위 `FRACTION_AXIS` · 아래 `MONO_W`).
#
#   ☞ **뷰어 CSS 의 선언을 글자 그대로 옮긴다.** 특정 글꼴 이름을 고르는 것이 아니라
#     *스택을 같게* 하는 것이 핵심이다 — 그래야 어느 기계에서 무엇으로 해석되든 산문과 삽화가
#     **함께** 같은 글꼴로 떨어진다. 갈라짐은 `test_math_font_matches_the_prose_stack` 이 막는다
#     (뷰어 템플릿을 직접 읽어 대조한다 — 손으로 베낀 문자열은 반드시 언젠가 갈라진다).
MATH_FONT = 'ui-monospace,"SF Mono","Cascadia Code",Consolas,"Liberation Mono",monospace'
# 한 줄 수식에서 분수 **양옆**에 두는 여백 (em) — 산문의 `.frac{margin:0 2px}` 실측값.
# 0 으로 두면 분수선이 이웃 글자 상자에 맞닿아 '글자가 선과 교차' 검사에 걸린다
# (2026-07-31 실측: ch01 피스톤 캡션에서 정확히 0px 로 닿았다).
FRACTION_SIDE_GAP = 0.129


def _fmt(v):
    """좌표를 SVG 문자열로 — 소수 2자리, 꼬리 0 제거."""
    s = "%.2f" % float(v)
    s = s.rstrip("0").rstrip(".")
    return "0" if s in ("", "-0") else s


def run_width(text, fs, mono=False, cjk_w=None):
    """글자 열의 대략 폭. 빌드의 bbox 검사와 **같은 근사자**를 쓴다(둘이 갈라지면 안 된다).

    ★ `mono` — 이 글자들이 **`MATH_FONT` 로 그려지는가**. 조판 단위(분수·한 줄 수식)는
      등폭이라 자가 다르다. 넘기지 않으면 한글·공백이 든 줄이 통째로 어긋난다
      (경위는 `_char_w` 위 주석이 정본, 열린 날 2026-08-07).

    `<tspan>` 아래첨자가 섞여 있어도 **보이는 글자만** 잰다 — 태그 글자까지 세면
    첨자가 붙은 항의 폭이 두 배 넘게 부풀어 조판이 통째로 어긋난다.

    ★ `font-size='78%'` 같은 **비율 크기도 반영한다** (2026-07-31, 렌더 검수에서 발견).
      첨자를 100%로 세면 `P_gas·A = P_atm·A + mg → …` 같은 줄이 실제보다 **40px 넓게**
      잡히고, 그만큼 뒤따르는 분수가 오른쪽으로 밀려 빈칸이 뜬다(ch01 피스톤 캡션 실측).
    """
    total, scale, stack = 0.0, 1.0, []
    for m in re.finditer(r"<[^>]+>|[^<]+", text):
        token = m.group(0)
        if not token.startswith("<"):
            # 엔티티는 **한 글자**다 — `&gt;` 를 네 글자로 세면 상자가 그만큼 넓어져
            # 도형 경계 검사가 오탐을 낸다(ch05 `V₂ &gt; V₁` 실측).
            plain = token.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
            # ★ **수치 문자 참조도 한 글자다** (열린 날 2026-08-24, ee ch04).
            #   이름 엔티티 셋만 풀던 자리다. `&#8722;`(−) 가 8글자로 세어져 상자가
            #   74.5px(같은 자리 `+` 는 11.4px)이 됐고, 판에서 30px 뗀 부호가 「도형 경계에
            #   걸침」으로 신고됐다. 좌표로 피하려다 **전하를 판 바깥에 그린** 틀린 삽화가 났다.
            plain = re.sub(r"&#(\d+);", lambda mm: chr(int(mm.group(1))), plain)
            plain = re.sub(r"&#[xX]([0-9a-fA-F]+);",
                           lambda mm: chr(int(mm.group(1), 16)), plain)
            total += sum(_char_w(c, fs * scale, mono, cjk_w) for c in plain)
        elif token.startswith("</"):
            scale = stack.pop() if stack else 1.0
        elif not token.endswith("/>"):
            stack.append(scale)
            pct = re.search(r"font-size='(\d+(?:\.\d+)?)%'", token)
            if pct:
                scale = float(pct.group(1)) / 100.0
    return total


# ★★ 유니코드 위첨자(`²`)를 **산문 `<sup>` 과 같은 조판**으로 바꾼다 (열린 날 2026-08-02).
#
#   사용자: *"V가 작은 느낌이 들어 … 제곱 위치 차이 때문같긴한데"* — **맞았다.**
#   실측(등폭 글꼴, canvas TextMetrics):
#       유니코드 `²` 글리프 높이 **0.40em**  vs  산문 `<sup>` 실효 높이 0.65×0.833 = **0.541em**
#       → 삽화 제곱이 **26% 작다.** `V` 자체는 0.64em 로 같은데 제곱만 작아
#         `V²` 덩어리 전체가 작아 보인다.
#   산문 `<sup>` 실측: 크기 **0.833배**, baseline 위로 **0.40em**(부모 기준).
#
#   ★ 되돌림 tspan 을 **비워 두면 안 된다** — 브라우저는 글리프가 없는 tspan 의 dy 를 적용하지
#     않아 뒤따르는 글자가 올라간 채로 남는다(빌드 C11 이 아래첨자 쪽에서 이미 겪은 함정이다).
#     그래서 위첨자 뒤에 글자가 있으면 **그 글자들을 되돌림 tspan 안에** 넣는다.
SUPERSCRIPT_RATIO = 0.83     # 산문 <sup> 실측 12.5/15
SUPERSCRIPT_RISE = 0.40      # 산문 <sup> 의 baseline 상승 (부모 em)
_SUPERSCRIPT_CHARS = {"⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5",
                      "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "−",
                      "ⁿ": "n", "ⁱ": "i"}
_SUP_RUN = re.compile("[" + "".join(_SUPERSCRIPT_CHARS) + "]+")


def expand_superscripts(text, fs):
    """유니코드 위첨자를 산문과 같은 크기·높이의 tspan 으로 편다. 순수 함수(테스트가 부른다)."""
    rise = SUPERSCRIPT_RISE * fs
    pct = _fmt(SUPERSCRIPT_RATIO * 100) + "%"

    def walk(chunk):
        m = _SUP_RUN.search(chunk)
        if not m:
            return chunk
        body = "".join(_SUPERSCRIPT_CHARS[c] for c in m.group(0))
        out = (chunk[:m.start()] + "<tspan dy='" + _fmt(-rise) + "' font-size='" + pct
               + "'>" + body + "</tspan>")
        tail = chunk[m.end():]
        if tail:                       # 뒤 글자를 되돌림 tspan **안에** 넣는다(C11 의 교훈)
            out += "<tspan dy='" + _fmt(rise) + "'>" + walk(tail) + "</tspan>"
        return out

    # 이미 들어 있는 태그 안은 건드리지 않는다.
    return "".join(tok if tok.startswith("<") else walk(tok)
                   for tok in re.findall(r"<[^>]+>|[^<]+", text))


def svg_fraction(cx, axis_y, num, den, fs, fill="#2c3a44", weight=None):
    """가운데 정렬된 분수 한 덩어리를 (svg, 폭) 으로 돌려준다. 순수 함수 — 테스트가 부른다.

    `axis_y` 는 **분수선의 y**(수식 중심선)다. 칸 한가운데에 두려면 칸의 세로 중심을 준다.
    """
    # 위첨자를 먼저 편다 — **폭도 편 뒤에 재야 한다**(83% tspan 이라 그냥 세면 넓게 잡힌다).
    num, den = expand_superscripts(num, fs), expand_superscripts(den, fs)
    inner = max(run_width(num, fs, True), run_width(den, fs, True))   # 찍는 글꼴이 등폭이다
    width = inner + 2 * FRACTION_SIDE_PAD * fs
    bar = max(FRACTION_BAR_MIN, fs * 0.065)   # 0.065em = 산문 `.frac-num` 테두리 실측
    common = (" font-family='" + MATH_FONT + "' font-size='" + _fmt(fs)
              + "' text-anchor='middle' fill='" + fill + "'")
    if weight:
        common += " font-weight='" + str(weight) + "'"
    # ★ `<g class='frac'>` 로 묶는 이유 — **분수선은 라벨 여백 검사(F1)의 '선'이 아니다.**
    #   분자·분모는 분수선에서 0.12em 떨어지는 것이 정상인데, F1 은 글자와 선 사이 0.5em 을
    #   요구한다. 태깅이 없으면 우리가 만든 분수가 전부 F1 위반이 되고, 그 상태로 검사를
    #   느슨하게 만들면 진짜 겹침(4회 지적된 부류)이 함께 풀린다. 그래서 **면제 대상을
    #   자기 그룹 안으로 한정**한다 — 남의 라벨이 이 분수선에 붙는 것은 그대로 걸린다.
    svg = ("<g class='frac'>"
           + "<text x='" + _fmt(cx) + "' y='" + _fmt(axis_y - FRACTION_NUM_BASE * fs) + "'"
           + common + ">" + num + "</text>"
           + "<line x1='" + _fmt(cx - width / 2) + "' y1='" + _fmt(axis_y) + "' x2='"
           + _fmt(cx + width / 2) + "' y2='" + _fmt(axis_y) + "' stroke='" + fill
           + "' stroke-width='" + _fmt(bar) + "' stroke-linecap='butt'/>"
           + "<text x='" + _fmt(cx) + "' y='" + _fmt(axis_y + FRACTION_DEN_BASE * fs) + "'"
           + common + ">" + den + "</text></g>")
    return svg, width


def fraction_unit_boxes(svg):
    """분수 한 덩어리가 차지하는 상자 — ((그룹 범위), bbox) 목록. 순수 함수(테스트가 부른다).

    **조판 단위는 글자 하나가 아니라 분수 전체다.** 칸 안에 든 라벨의 여유를 잴 때
    분자 상자만으로 재면 "아직 24px 여유가 있다"가 나오지만, 실제로 움직일 수 있는 폭은
    분자+분수선+분모를 합친 높이가 결정한다(2026-07-30 ch05 실측: 24.6 vs 10.3).
    중첩된 그룹은 **바깥쪽**을 쓴다 — 한 줄 수식은 줄 전체가 함께 움직인다.
    """
    spans = sorted(_tagged_group_spans(svg, ("frac",)), key=lambda s: s[0])
    outer = []
    for start, end, _body in spans:
        if any(s <= start and end <= e for s, e in outer):
            continue
        outer.append((start, end))
    texts = _svg_texts(svg)
    out = []
    for start, end in outer:
        boxes = [_text_bbox(t) for t in texts if start <= t["pos"] < end]
        if boxes:
            out.append(((start, end), (min(b[0] for b in boxes), min(b[1] for b in boxes),
                                       max(b[2] for b in boxes), max(b[3] for b in boxes))))
    return out


def _fraction_bars(svg):
    """`<g class='frac'>` 안의 분수선 — (그룹 범위, 선 좌표). 순수 함수(테스트가 부른다).

    F1(라벨↔선 0.5em) 면제를 **자기 그룹 안으로만** 한정하기 위한 것이다.
    """
    out = []
    for start, end, body in _tagged_group_spans(svg, ("frac",)):
        for m in re.finditer(r"<line([^>]*?)/?>", body):
            a = m.group(1)
            out.append(((start, end),
                        tuple(float(_attr(a, k, "0")) for k in ("x1", "y1", "x2", "y2"))))
    return out


# 분자·분모 안에 `<tspan>` 이 들어올 수 있다 — 태그의 닫는 슬래시(`</tspan>`)를 구분자로
# 오해하면 첨자가 붙은 항이 통째로 마커에서 빠진다(실측: ch05 유입·유출 라벨).
_FRACTION_MARK = re.compile(r"\{((?:<[^>]*>|[^{}/])*)/((?:<[^>]*>|[^{}/])*)\}")


def svg_math_line(x, y, expr, fs, fill="#2c3a44", weight=None, anchor="middle"):
    """`{분자/분모}` 마커가 든 **한 줄 수식**을 조판한다 — `"θ = h + {V²/2} + gz"`.

    `y` 는 보통 글자의 baseline이고, 분수선은 그보다 0.34em 위(수식 중심선)에 놓인다.
    조각별 폭을 `run_width` 로 재서 이어 붙이므로 **글자 폭을 눈으로 재서 x를 정하는 일**이
    없어진다(AGENTS 「축 제목의 x는 눈으로 재지 말 것」과 같은 이유).
    순수 함수 — 테스트가 직접 부른다.
    """
    tokens, pos = [], 0
    for m in _FRACTION_MARK.finditer(expr):
        if m.start() > pos:
            tokens.append(("t", expr[pos:m.start()], ""))
        tokens.append(("f", m.group(1), m.group(2)))
        pos = m.end()
    if pos < len(expr):
        tokens.append(("t", expr[pos:], ""))

    # 분수 **밖**의 위첨자도 같은 조판으로 편다(`ke = V² + …`). 폭을 재기 **전에** 펴야
    # 83% tspan 이 반영된다 — 나중에 펴면 폭만 옛 값으로 남아 조각이 어긋난다.
    tokens = [(k, expand_superscripts(a, fs) if k == "t" else a, b) for k, a, b in tokens]
    has_frac = any(k == "f" for k, _a, _b in tokens)
    # 분수 양옆 여백은 **좌우 같다** — 산문 렌더러가 `margin:0 2px` 하나만 쓰기 때문이다
    # (2026-08-02, 관계/이항 구분을 없앴다. 경위는 FRACTION_SIDE_GAP 위 주석이 정본).
    widths = []
    for kind, a, b in tokens:
        widths.append(run_width(a, fs, True) if kind == "t"
                      else svg_fraction(0, 0, a, b, fs)[1] + 2 * FRACTION_SIDE_GAP * fs)
    total = sum(widths)
    left = {"middle": x - total / 2, "end": x - total, "start": x}[anchor]

    out, cur = [], left
    for i, ((kind, a, b), w) in enumerate(zip(tokens, widths)):
        if kind == "t":
            # ★ 분수 **바로 앞** 조각은 오른쪽 끝을 앵커로 잡는다 (2026-07-31 렌더 검수).
            #   폭 추정은 어차피 근사라 왼쪽부터 이어 붙이면 오차가 **분수 앞의 빈칸**으로 쌓인다
            #   (ch01 피스톤 캡션 실측 40px). 끝을 앵커로 잡으면 오차가 줄 전체의 미세한
            #   이동으로만 남고 조각 사이 간격은 항상 `FRACTION_SIDE_GAP` 로 일정해진다.
            after_frac = i > 0 and tokens[i - 1][0] == "f"
            # ★ `<tspan>` 이 든 조각은 끝 앵커를 쓰지 않는다 (2026-07-31 렌더 검수에서 확정).
            #   검수용 래스터(fitz)가 `text-anchor='end'` 의 기준 폭을 **부모 text 의 글자만으로**
            #   재서 tspan 몫이 빠지고, 그만큼 조각이 오른쪽으로 밀려 **글자가 서로 겹쳐 찍힌다**
            #   (ch01 피스톤 캡션에서 실제로 그렇게 나왔다). 브라우저는 다르게 그릴 수 있지만
            #   **확인할 수 없는 조판을 내보내지 않는다** — 그 경우 왼쪽 앵커 + 추정 폭으로 간다.
            before_frac = (i + 1 < len(tokens) and tokens[i + 1][0] == "f"
                           and "<tspan" not in a)
            # ★★ 분수 앞뒤의 **공백을 먹지 않는다** (열린 날 2026-08-02, 사용자 지적:
            #   *"삽화여도 `ke =` 과 같이 여백 있는데 `= V²/2 =` 일케 안하네"*).
            #
            #   SVG 는 글자 앞뒤 공백을 지우므로 공백 폭만큼 x 를 밀어 줘야 하는데,
            #   ⑴ 분수 **뒤** 조각은 `lead = 0.0` 으로 **앞 공백을 통째로 버렸고**
            #   ⑵ 분수 **앞** 조각은 오른쪽 끝 앵커를 `cur + w`(끝 공백 포함)에 두어
            #      **끝 공백만큼 글자를 오른쪽으로 밀어** 분수에 붙여 버렸다.
            #   그래서 `=` 잉크에서 분자 잉크까지가 산문 0.909em 대비 **0.323em** 이었다(2.8배 좁음).
            #   공백은 조판의 일부다 — `FRACTION_SIDE_GAP` 은 공백에 **더해지는** 값이지
            #   공백을 대신하는 값이 아니다.
            # ★ 양끝 공백은 **태그를 지운 글자**에서 잰다 (2026-08-07). SVG 렌더러는
            #   `<tspan dy='-2.5'> + </tspan>` 의 끝 공백도 지우는데, 날 문자열에 `lstrip`
            #   을 걸면 `</tspan>` 때문에 0 이 나와 그 공백이 조판에서 사라진다.
            plain = re.sub(r"<[^>]+>", "", a)
            lead = run_width(plain[:len(plain) - len(plain.lstrip())], fs, True)
            trail = run_width(plain[len(plain.rstrip()):], fs, True)
            text = a.strip()
            if text:
                side = "end" if before_frac else "start"
                at = cur + w - trail if before_frac else cur + lead
                attrs = (" font-family='" + MATH_FONT + "' font-size='" + _fmt(fs)
                         + "' text-anchor='" + side + "' fill='" + fill + "'")
                if weight:
                    attrs += " font-weight='" + str(weight) + "'"
                out.append("<text x='" + _fmt(at) + "' y='" + _fmt(y) + "'"
                           + attrs + ">" + text + "</text>")
        else:
            # 좌우 여백이 같으므로 조각 폭의 한가운데가 곧 분수의 중심이다.
            frag, _fw = svg_fraction(cur + w / 2, y - FRACTION_AXIS * fs,
                                     a, b, fs, fill, weight)
            out.append(frag)
        cur += w
    body = "".join(out)
    # 한 줄 전체를 `frac` 으로 묶는다 — 분수선 옆에 나란히 선 항(`θ = h +`)은 분수선에서
    # 0.5em 남짓 떨어지는 것이 정상 조판인데, 묶지 않으면 라벨 여백 자를 그대로 맞고 만다.
    # 면제 범위는 여전히 **이 그룹 안**이라, 바깥 라벨이 이 분수선에 붙는 것은 그대로 걸린다.
    #
    # ★ 분수가 없으면 `mathline` 로 묶는다 (2026-08-05, 부류31). 등폭은 **조판 단위**의
    #   글꼴이므로 C20 은 그룹 밖의 등폭을 전부 신고하는데, 분수 없는 줄을 안 묶으면
    #   *생성기가 찍은 것을 검사가 신고*하게 된다(자를 둘로 둔 것과 같다).
    #   `frac` 을 쓰지 않는 이유: 그 이름은 「분자 2 + 분수선 1」 규격 대조를 부르고,
    #   분수선이 없는 줄은 거기서 '구성이 규격과 다르다'로 걸린다. 이름이 곧 계약이다.
    return ("<g class='frac'>" if has_frac else "<g class='mathline'>") + body + "</g>"


# 밑중괄호 규격 — 전전 ch01 E39 에서 손으로 그린 눕힌 중괄호(p21)를 기준으로 고른 값이다.
BRACE_TOP_EM = 0.45     # 식 baseline → 괄호 윗끝. 등폭 글꼴 아래 삐침(≈0.2em)을 넘기고 0.25em 띄운다
BRACE_DEPTH_EM = 0.5    # 괄호 윗끝 → 가운데 뾰족점. 0.3 은 폰 폭에서 곧은 선처럼 읽혔다(p21 손그림 실측 0.5)
BRACE_LABEL_GAP_EM = 0.5  # 뾰족점 → 라벨 글자 윗끝. 라벨↔선 여백 규격(F1)과 같은 0.5em
BRACE_LABEL_ASCENT_EM = 0.8  # 라벨 글자 윗끝 → baseline. 한글 본문 글꼴 높이 근사(run_width 와 같은 근사 층)


def svg_underbrace(x0, x1, y_top, label, fs, fill="#2c3a44"):
    """x0–x1 아래에 눕힌 중괄호 하나와 그 아래 라벨을 (svg, 라벨 baseline) 으로 돌려준다. 순수 함수.

    재는 것 없음 — 찍기만 한다. 식 조각에 이름(「들어오는 합」)을 달 때 말을 식 줄에 섞지 않게 한다(E39).
    """
    h = BRACE_DEPTH_EM * fs
    xm = (x0 + x1) / 2
    r = min(h, (x1 - x0) / 4)
    mid = y_top + h / 2
    d = ("M%s %s Q%s %s %s %s L%s %s Q%s %s %s %s Q%s %s %s %s L%s %s Q%s %s %s %s" % tuple(
        _fmt(v) for v in (x0, y_top, x0, mid, x0 + r, mid, xm - r, mid, xm, mid, xm, y_top + h,
                          xm, mid, xm + r, mid, x1 - r, mid, x1, mid, x1, y_top)))
    base = y_top + h + (BRACE_LABEL_GAP_EM + BRACE_LABEL_ASCENT_EM) * fs
    svg = ("<path class='brace' d='" + d + "' fill='none' stroke='" + fill
           + "' stroke-width='1.4' stroke-linejoin='round'/>"
           + "<text x='" + _fmt(xm) + "' y='" + _fmt(base) + "' font-size='" + _fmt(fs)
           + "' text-anchor='middle' fill='" + fill + "'>" + label + "</text>")
    return svg, base


def svg_math_line_braced(x, y, parts, fs, fill="#2c3a44", anchor="middle"):
    """식 한 줄을 조각 목록 [(식 조각, 이름 또는 None)…] 으로 받아, 이름이 있는 조각 밑에 중괄호를 단다.

    `"2 + 3 = 1 + iₓ"` 에 「들어오는 합」·「나가는 합」을 붙이려면
    `[("2 + 3", "들어오는 합"), (" = ", None), ("1 + iₓ", "나가는 합")]`. 분수 마커는 안 받는다
    (분수 밑에 괄호를 다는 자리가 없어서다). 조각 폭은 `run_width` 근사라 괄호 끝은 글자 잉크와 ±1px 어긋날 수 있다.
    """
    items = [(expand_superscripts(t, fs), lab) for t, lab in parts]
    widths = [run_width(re.sub(r"<[^>]+>", "", t), fs, True) for t, _lab in items]
    total = sum(widths)
    cur = {"middle": x - total / 2, "end": x - total, "start": x}[anchor]
    texts, braces = [], []
    for (t, lab), w in zip(items, widths):
        plain = re.sub(r"<[^>]+>", "", t)
        lead = run_width(plain[:len(plain) - len(plain.lstrip())], fs, True)
        trail = run_width(plain[len(plain.rstrip()):], fs, True)
        if t.strip():
            texts.append("<text x='" + _fmt(cur + lead) + "' y='" + _fmt(y) + "' font-family='" + MATH_FONT
                         + "' font-size='" + _fmt(fs) + "' text-anchor='start' fill='" + fill + "'>"
                         + t.strip() + "</text>")
        if lab:
            braces.append(svg_underbrace(cur + lead, cur + w - trail, y + BRACE_TOP_EM * fs, lab, fs, fill)[0])
        cur += w
    return "<g class='mathline'>" + "".join(texts) + "</g>" + "".join(braces)


# ★★ 삽화 수식이 **지금 규격과 어긋난 자리** (열린 날 2026-08-02, 동역학 ch12).
#
#   사용자: *"열역학 이전 세션에서 분수에 대해 삽화 수정한게 있거든 … 근데 동역학도 그런 부분이
#   있는 것 같네."* — 같은 부류가 다른 과목에서 그대로 나왔다.
#
#   **원인은 빠뜨림이 아니라 「생성기만 고치고 자를 안 만든 것」이다.** 2026-08-02 에 위
#   `svg_fraction`·`svg_math_line` 이 글꼴(등폭)·분수선 굵기·중심선·위첨자 조판을 산문에 맞춰
#   전부 바뀌었는데, 생성기를 고치는 것은 **앞으로 찍을 것**만 고친다. 이미 데이터에 박힌 조각은
#   아무도 다시 보지 않으므로, 규격이 바뀔 때마다 옛 삽화가 조용히 뒤처진다
#   (열역학이 그 자리에서 `잔여 6곳` 을 남겼다 — 인스턴스를 세었을 뿐 자를 만들지 않았다).
#
#   그래서 **지금 생성기가 찍을 값과 데이터를 직접 대조**한다. 규격을 또 고치면 이 검사가
#   뒤처진 삽화를 자동으로 지목한다 — 상수를 베끼지 않고 위 정의를 그대로 쓰는 것이 핵심이다.
_FRAC_TEXT_RE = re.compile(r"<text\b([^>]*)>(.*?)</text>", re.S)
_FRAC_LINE_RE = re.compile(r"<line\b([^>]*?)/?>")
_SUP_GLYPHS = "".join(_SUPERSCRIPT_CHARS)


def _leaf_frac_groups(svg):
    """분수 **한 덩어리**(안에 다른 분수를 품지 않은 `frac` 그룹) — 한 줄 수식의 겉그룹은 뺀다."""
    spans = _tagged_group_spans(svg, ("frac",))
    return [(s, e, b) for s, e, b in spans
            if not any(s < s2 and e2 <= e for s2, e2, _b2 in spans)]


MATH_GROUP_MARKS = ("frac", "mathline")


def _standalone_texts(svg):
    """조판 그룹 **밖**의 `<text>` — (시작, 여는 태그 끝, 선언한 글꼴, 보이는 글자).

    C20 의 판정과 교정 도구(`tools/fix_figure_math_font.py`)가 **같은 자**를 쓰게 하려고
    필터를 여기 한 곳에 둔다. 각자 판정하면 갈라진다 — `run_width` 를 둘로 두었다가
    조판 도구가 규격대로 놓은 분수를 검사가 '겹침'으로 신고했던 것과 같은 부류다.
    """
    frac_spans = [(s, e) for s, e, _b in _tagged_group_spans(svg, MATH_GROUP_MARKS)]
    out = []
    for m in _FRAC_TEXT_RE.finditer(svg):
        if any(s <= m.start() < e for s, e in frac_spans):
            continue                      # 조판 그룹 안쪽은 따로 본다
        attrs = m.group(1)
        inner = re.sub(r"<[^>]+>", "", m.group(2)).strip()
        if not inner:
            continue
        out.append((m.start(), m.start() + len(attrs) + len("<text") + 1,
                    _attr(attrs, "font-family", ""), inner))
    return out


# ★★ **낱개 라벨은 삽화 자신의 글꼴을 따른다** — 자를 좁힌 날 2026-08-05 (부류31, 열역학 ch02).
#
#   사용자: *"2.1 삽화 KE = 5 kJ 이거 왜캐 이질감들지"* → **맞는 지적이라 되돌렸다.**
#
#   **무엇이 틀렸나.** 이 자리의 옛 자는 *관계 기호(`=≈≠≤≥∫∑→`)가 든 모든 `<text>`* 를 '식'으로
#   보고 산문 수식 글꼴(등폭)로 올리라고 신고했다(열역학 전 챕터 89건). 그런데 R-16 을 연
#   지적은 **분수 조판**(`P/ρ`·`V²/2`)의 여백·선 굵기·세로 위치였고, 글꼴을 등폭으로 맞춘
#   판단도 **분수 하나**(`fig-02-p01`)에 대한 것이었다. 자가 그 경계를 넘으면서
#   `fig-two-ledgers` 의 같은 막대 이름표가 **`KE = 5 kJ` 는 등폭 · `PE`·`U`·`+5 kJ` 는 본래 글꼴**로
#   갈렸다. 등폭은 **조판 단위**(분수·한 줄 수식)의 글꼴이지 이름표의 글꼴이 아니다.
#
#   ★ 이건 **짝 라벨 부류의 글꼴 판**이다(AGENTS 「같은 역할의 라벨은 같은 규칙으로 배치한다」).
#   그래서 경계를 **글자에서 조판 단위로** 옮긴다.
#     · 조판 그룹(`frac`·`mathline`) **안** → 생성기가 찍는 규격 그대로여야 한다(아래 조판 대조).
#     · 조판 그룹 **밖**(낱개 라벨) → **삽화 자신의 글꼴.** 등폭을 선언하면 그 자체가 결함이다.
#
#   **왜 '관계 기호' 자를 되살리면 안 되나.** 그 자는 *무엇이 식인가* 를 글자만 보고 판정하는데,
#   같은 삽화의 `KE = 5 kJ` 와 `PE` 는 **역할이 같고 글자만 다르다.** 역할은 글자에 안 적혀 있다 —
#   그래서 판정 기준을 '식인가'가 아니라 **'조판 단위 안인가'** 로 옮긴 것이다. 조판 단위는
#   저자가 `svg_fraction`·`svg_math_line` 을 불러 **선언**하는 것이라 글자를 훑어 추측할 필요가 없다.
#
#   ★ **그래서 조판 단위에는 분수가 아닌 항도 들어간다.** `fig-flow-mech-three-parts` 의 세 칸은
#   `P/ρ` · `V²/2` · `gz` 인데 앞 둘만 분수다. 앞 둘을 조판하고 `gz` 를 낱개 라벨로 두면
#   **같은 합의 세 항이 두 글꼴로 갈린다** — 사용자가 반려한 것과 똑같은 그림이다(렌더로 확인).
#   산문에서도 `\(gz\)` 는 분수와 같은 렌더러를 탄다. 그런 항은 `svg_math_line` 으로 찍어
#   `mathline` 그룹에 넣는다 — **저자가 '이건 조판이다'라고 선언하는 자리**이고,
#   선언이 없는 라벨은 삽화 글꼴을 따른다는 원칙은 그대로다.
#
#   **왜 '한 삽화 안에서 갈렸는가'(비교 판정)로 하지 않았나.** 그러면 라벨이 *우연히 전부* 식인
#   삽화는 통째로 등폭이 되어 통과한다(실측 `fig-01-p01`·`fig-01-p02` — 옛 자가 라벨 4개를 모두
#   바꿔 놓았다). 저자는 그 두 삽화에 글꼴을 선언한 적이 없고(`4649ed8^` 에 `font-family` 0건),
#   그 결과는 **옆 삽화와 갈라진다** — 한 단계 위에서 같은 부류가 된다.
def figure_math_font_targets(svg):
    """낱개 라벨에 **잘못 선언된** 산문 수식 글꼴 — 지워야 할 자리. 순수 함수(교정 도구가 부른다)."""
    return [(s, e, inner) for s, e, font, inner in _standalone_texts(svg)
            if font == MATH_FONT]


# ★★ **조판 그룹 안인데 수식 글꼴이 없는 글자** — 위 `figure_math_font_targets` 의 뒷면
#   (열린 날 2026-08-07, 사용자가 같은 자리를 2회 지적한 뒤).
#
#   C20 은 그동안 **분수 덩어리 안쪽**과 **그룹 밖 낱개 라벨**만 봤다. 그 사이, 즉 한 줄
#   수식에서 분수가 아닌 **글자 조각**은 아무도 안 봤다 — 그래서 손으로 조립된 줄
#   (`ch01 fig-d-piston-balance` 캡션)이 `font-family` 없이 몇 달을 지나갔다.
#
#   ★ 이건 미관 문제가 아니다. `run_width` 는 **등폭 가정**으로 조각 폭을 재서 분수 자리를
#     잡는데(`_char_w` 의 `mono`), 글꼴 선언이 없으면 그 글자는 삽화 글꼴로 그려진다 —
#     자와 렌더가 갈리므로 **분수가 앞 글자 쪽으로 밀려든다.** 사용자가 본 것이 그것이다.
def _line_fragment_texts(svg):
    """조판 그룹 안이지만 **분수 덩어리 밖**인 `<text>` — 한 줄 수식의 글자 조각.

    (시작, 선언한 글꼴, 보이는 글자). 순수 함수(테스트가 부른다).
    """
    groups = [(s, e) for s, e, _b in _tagged_group_spans(svg, MATH_GROUP_MARKS)]
    leaves = [(s, e) for s, e, _b in _leaf_frac_groups(svg)]
    out = []
    for m in _FRAC_TEXT_RE.finditer(svg):
        if not any(s <= m.start() < e for s, e in groups):
            continue
        if any(s <= m.start() < e for s, e in leaves):
            continue                      # 분자·분모는 위 조판 대조가 본다
        inner = re.sub(r"<[^>]+>", "", m.group(2)).strip()
        if not inner:
            continue
        out.append((m.start(),
                    _effective(svg, m.start(), m.group(1), "font-family", ""), inner))
    return out


def figure_math_typesetting_hits(svg):
    """지금 생성기가 찍을 조판과 어긋난 자리를 (사유, 미리보기) 로. 순수 함수 — 테스트가 부른다."""
    hits = []

    for _s, _e, body in _leaf_frac_groups(svg):
        texts = _FRAC_TEXT_RE.findall(body)
        lines = _FRAC_LINE_RE.findall(body)
        if len(texts) != 2 or len(lines) != 1:
            hits.append(("분수 덩어리의 구성이 규격과 다르다 (글자 2 + 분수선 1 이 아님)",
                         body[:70]))
            continue
        (num_attrs, num_body), (den_attrs, den_body) = texts
        try:
            fs = float(_attr(num_attrs, "font-size", ""))
        except ValueError:
            hits.append(("분자에 font-size 가 없다", body[:70]))
            continue
        preview = re.sub(r"<[^>]+>", "", num_body) + "/" + re.sub(r"<[^>]+>", "", den_body)
        for label, attrs in (("분자", num_attrs), ("분모", den_attrs)):
            got = _attr(attrs, "font-family", "")
            if got != MATH_FONT:
                hits.append(("%s 글꼴이 산문 수식과 다르다 — %r ≠ 수식 글꼴"
                             % (label, got or "(없음)"), preview))
        for label, raw in (("분자", num_body), ("분모", den_body)):
            if any(c in raw for c in _SUP_GLYPHS):
                hits.append(("%s 의 위첨자가 유니코드 글리프다 — 산문 <sup> 보다 26%% 작다"
                             % label, preview))
        axis = float(_attr(lines[0], "y1", "0"))
        want = {
            "분자 baseline": (float(_attr(num_attrs, "y", "0")),
                             axis - FRACTION_NUM_BASE * fs),
            "분모 baseline": (float(_attr(den_attrs, "y", "0")),
                             axis + FRACTION_DEN_BASE * fs),
            "분수선 굵기": (float(_attr(lines[0], "stroke-width", "0")),
                         max(FRACTION_BAR_MIN, fs * 0.065)),
            "분수선 폭": (abs(float(_attr(lines[0], "x2", "0"))
                           - float(_attr(lines[0], "x1", "0"))),
                        max(run_width(expand_superscripts(num_body, fs), fs, True),
                            run_width(expand_superscripts(den_body, fs), fs, True))
                        + 2 * FRACTION_SIDE_PAD * fs),
        }
        for label, (got, exp) in want.items():
            if abs(got - exp) > 0.06:
                hits.append(("%s %.2f ≠ 지금 규격 %.2f" % (label, got, exp), preview))

    # 한 줄 수식의 글자 조각에 수식 글꼴이 없는 자리 (위 `_line_fragment_texts` 주석이 정본).
    for _pos, font, inner in _line_fragment_texts(svg):
        if font != MATH_FONT:
            hits.append(("한 줄 수식의 글자 조각에 수식 글꼴이 없다 — %r ≠ 수식 글꼴. "
                         "자(`run_width`)는 등폭으로 재는데 화면은 삽화 글꼴로 그려져 "
                         "분수 자리가 어긋난다" % (font or "(없음)"), inner[:44]))

    # 낱개 라벨의 글꼴이 한 삽화 안에서 갈린 자리 (위 `figure_math_font_targets` 주석이 정본).
    for _start, _end, inner in figure_math_font_targets(svg):
        hits.append(("낱개 라벨에 산문 수식 글꼴이 선언돼 같은 삽화 안에서 글꼴이 갈렸다",
                     inner[:44]))
    return hits


# ★★ **간격이 묶음을 만든다** — 색으로 묶어 놓고 간격이 그것을 부정하면 결함 (열린 날 2026-08-02).
#
#   사용자(동역학 ch12 `fig-sva-chain`): *"'시간 t 를 거치지 않는다' 얘는 `a ds = v dv` 얘랑
#   직접적인 관련이 있으니 같은 글자 색으로 했고 그러니 간격이 좀 더 가까워야 하는건 맞는데,
#   '정의 두 개에서 dt 를 소거해 얻은 것이므로 새로운 법칙이 아니다' 얘는 그거에 대한 결과잖아.
#   그러니 다른 글자 색으로 했고, 그러면 쟤네 사이 여백보단 좀 더 멀어야 하지 않을까."*
#
#   실측(그 삽화): 같은 색 쌍 **7.7px** · 색이 바뀌는 쌍 **6.7px** — **거꾸로였다.**
#   독자는 색으로 한 묶음을 보고 간격으로 다른 묶음을 본다. 두 신호가 어긋나면 위계가 안 읽힌다.
#
# ★ **규칙은 이미 있었고, 없던 것은 「무엇이 블록 경계인가」를 판정하는 자였다.**
#   AGENTS 「라벨의 기준 위치」가 *블록 간 1.5em · 제목–부제 0.5em* 을 정해 두었지만,
#   어디부터가 새 블록인지는 사람의 눈에 맡겨져 있었다 — 그래서 삽화마다 갈렸다.
#   **색 변화가 그 판정자다.** 저자가 색을 바꾼 자리가 곧 저자가 선언한 블록 경계다.
#
# ★ 판정을 **절대값이 아니라 비교**로 한다. "0.5em/1.5em을 지켰는가"로 물으면 삽화마다 폰트와
#   여유가 달라 오탐이 쏟아진다(라벨 여백 자가 391건 중 91건 오탐이었던 선례). 물어야 할 것은
#   *"같은 묶음이 다른 묶음보다 가까운가"* 하나뿐이고, 그건 그 삽화 안에서 자족적으로 판정된다.
GROUPING_MIN_RATIO = 1.5     # 색 경계의 간격은 같은 색 이웃 간격의 이 배 이상이어야 한다
GROUPING_X_OVERLAP = 0.35    # 가로로 이만큼 겹쳐야 '같은 세로 줄기'로 본다
GROUPING_X_TOL = 2.0         # 기준 x 가 이보다 어긋나면 같은 축에 정렬된 블록이 아니다
GROUPING_MAX_GAP_EM = 3.0    # 이보다 멀면 이웃이 아니다(다른 도해)
# ★★ **눈금선이 자리를 정한 라벨은 이 자의 대상이 아니다** (좁힌 날 2026-08-02, ch01 실측).
#
#   이 검사의 전제는 *"세로 간격은 저자가 고른 것"* 이다. 그런데 눈금축의 라벨은 다르다 —
#   `Pabs = ?` 가 `Patm = 88 kPa` 아래 몇 px 에 있는지는 **압력값이 정하는 것**이고
#   조판으로 바꿀 수 있는 값이 아니다. 옮기면 그림이 물리적으로 틀려진다.
#
#   실측(`fig-01-p04`): 압력축 눈금 셋에 붙은 라벨이 색 경계 25.2px · 같은 색 38.0px 로
#   신고됐다. **고칠 방법이 없는 신고**다 — 라벨을 규격대로 눈금에 맞추면 25.2 → 15.0 으로
#   오히려 나빠진다(그 정렬 자체는 별개의 진짜 결함이라 데이터에서 고쳤다).
#   눈금 라벨은 이 부류의 어느 삽화에나 있으므로(압력 사다리·온도 눈금·T-v 선도)
#   인스턴스 면제로 덮으면 같은 신고가 챕터마다 돌아온다.
#
#   판정: 글자의 세로 중심 가까이에 **짧은 수평선**이 있고 그 선이 글자에 붙어 있으면
#   그 글자의 높이는 눈금이 정한 것이다. '짧은'을 요구하는 이유는 패널 상자의 가로변·
#   구분선이 우연히 캡션 높이에 걸려 **진짜 신고를 조용히 면제**하는 것을 막기 위해서다.
GROUPING_TICK_DY_EM = 0.5     # 눈금선이 글자 세로 중심에서 이만큼 안이면 그 눈금의 라벨이다
GROUPING_TICK_DX_EM = 3.0     # 그리고 가로로 이만큼 안에 붙어 있어야 한다
GROUPING_TICK_MAX_LEN = 60.0  # 이보다 길면 눈금이 아니라 상자변·구분선이다


def _horizontal_ticks(svg):
    """눈금으로 볼 만한 **짧은 수평선** — (x0, y, x1). 순수 함수(테스트가 부른다)."""
    out = []
    for x1, y1, x2, y2 in _svg_segments(svg):
        if abs(y1 - y2) >= 0.5 or abs(x1 - x2) > GROUPING_TICK_MAX_LEN:
            continue
        out.append((min(x1, x2), y1, max(x1, x2)))
    return out


# ★★ **다른 칸에 든 글자는 한 묶음이 아니다** (좁힌 날 2026-08-02, ch01 실측).
#
#   칸(채운 상자) 안의 라벨은 칸이 주는 여유가 상한이라 자유롭게 못 옮긴다 — 라벨 여백 자가
#   `min(1em, 칸 여유)` 로 바뀐 것과 같은 이유(`test_label_gap_respects_container`).
#   여기서는 한 걸음 더 나아간다: **칸 경계 자체가 블록 경계**이므로, 칸을 가로질러 잰
#   간격은 저자가 고른 조판 간격이 아니라 상자 배치의 결과다.
#
#   실측(`fig-intensive-extensive-split`): 위·아래 두 칸에 나눠 든 흰 글자 넷이 한 줄기로
#   묶여, **칸을 건너뛴 20.0px** 이 '같은 색 이웃' 의 대표값이 됐다. 그래서 패널 제목이
#   30px 넘게 떨어져야 한다는 요구가 나왔는데, 그러면 제목이 삽화 위 여백을 뚫는다.
#   게다가 왼쪽 패널(칸이 하나뿐)은 같은 20px 인데 신고되지 않아 **고치면 두 패널의 위계가
#   서로 어긋난다** — 규격이 없애려는 결함을 규격이 만드는 자리였다.
def _container_of(it, shapes):
    """이 글자를 담은 **가장 작은 칸**의 좌표 (없으면 None)."""
    cx = (it["box"][0] + it["box"][2]) / 2.0
    cy = (it["box"][1] + it["box"][3]) / 2.0
    best = None
    for x0, y0, x1, y1 in shapes:
        if not (x0 <= cx <= x1 and y0 <= cy <= y1):
            continue
        area = (x1 - x0) * (y1 - y0)
        if best is None or area < best[0]:
            best = (area, (x0, y0, x1, y1))
    return best[1] if best else None


def _tick_pinned(it, ticks):
    """이 글자의 높이를 **눈금선이 정했는가**. 그러면 간격은 조판이 아니라 값이 정한 것이다."""
    cy = it["y"] - it["fs"] * 0.27                 # _text_bbox 가 잡는 상자의 세로 중심
    for tx0, ty, tx1 in ticks:
        if abs(ty - cy) > GROUPING_TICK_DY_EM * it["fs"]:
            continue
        gap = max(tx0 - it["box"][2], it["box"][0] - tx1, 0.0)
        if gap <= GROUPING_TICK_DX_EM * it["fs"]:
            return True
    return False


def _text_stacks(svg):
    """세로로 이어진 글줄 묶음 — [[item, …], …]. 순수 함수(테스트가 부른다).

    분수 안쪽(`<g class='frac'>`)은 뺀다. 분자·분모는 한 덩어리라 간격이 규격상 아주 좁은데,
    그것을 '같은 색 이웃'으로 세면 그 삽화의 모든 블록 경계가 위반이 된다.

    눈금선이 높이를 정한 라벨도 뺀다 — 위 `_tick_pinned` 주석이 정본.
    서로 다른 칸에 든 글자는 잇지 않는다 — 위 `_container_of` 주석이 정본.

    ★ **돌아간 글자(`rot`)도 뺀다** (2026-09-08, 회전 글자를 검사에 들이면서). 이 자가 묻는
      것은 «캡션 블록의 줄들이 같은 축에 정렬돼 한 리듬으로 서 있나» 인데, 세로로 세운 축
      제목 같은 것은 **블록의 줄이 아니라 도형에 붙은 이름**이다. 넣으면 그 자가 시끄러워질
      뿐이고, 그 글자를 정말 봐야 하는 자리(충돌·여백)는 상자로 이미 본다.
    """
    frac = [(s, e) for s, e, _b in _tagged_group_spans(svg, ("frac",))]
    items = [it for it in _svg_texts(svg)
             if it["s"].strip() and not it.get("rot")
             and not any(s <= it["pos"] < e for s, e in frac)]
    for it in items:
        it["box"] = _text_bbox(it)
    ticks = _horizontal_ticks(svg)
    items = [it for it in items if not _tick_pinned(it, ticks)]
    vb = _attr(svg[svg.find("<svg"):svg.find(">") + 1], "viewBox")
    shapes = _svg_filled_shapes(svg, [float(v) for v in vb.split()]) if vb else []
    for it in items:
        it["cell"] = _container_of(it, shapes)
    items.sort(key=lambda it: it["box"][1])

    edges = {}
    for i, a in enumerate(items):
        best = None
        for b in items:
            if b["box"][1] <= a["box"][3] - 0.01:
                continue                                   # 위이거나 같은 줄
            # ★ **같은 정렬 기준을 공유해야 한 묶음이다** (2026-08-02, 첫 실행에서 오탐이 나와 정정).
            #   가로 겹침만 보면 넓은 삽화에서 **우연히 세로로 겹친 남남**이 한 줄기가 된다 —
            #   실측(`fig-rectilinear-position`): 화살표 라벨 둘과 상자 안 번호가 엮여
            #   32.7px/40.7px 로 신고됐는데, 셋은 서로 아무 관계도 없고 고칠 것도 없었다.
            #   캡션 블록은 **한 축에 정렬돼 있다**(AGENTS 「축 제목의 x는 눈으로 재지 말 것」) —
            #   앵커와 기준 x 가 같은 것만 묶으면 그 부류가 통째로 빠진다.
            if a["anchor"] != b["anchor"] or abs(a["x"] - b["x"]) > GROUPING_X_TOL:
                continue
            # ★ **둘 다 칸 안에 있고 칸이 다를 때만** 끊는다 (조인 날 2026-08-02, 양성 대조 실패).
            #   처음에는 `a["cell"] != b["cell"]` 로 끊었는데, 그러면 **칸 밖의 패널 제목**과
            #   칸 안의 첫 줄도 남남이 되어 *"제목이 자기 칸에 너무 붙었다"* 라는 정상 신고까지
            #   함께 꺼졌다. 좁히려던 것은 **칸을 건너뛴 이웃**이지 칸의 안팎이 아니다.
            if a["cell"] is not None and b["cell"] is not None and a["cell"] != b["cell"]:
                continue                                   # 칸 경계가 곧 블록 경계다
            lo, hi = max(a["box"][0], b["box"][0]), min(a["box"][2], b["box"][2])
            narrow = min(a["box"][2] - a["box"][0], b["box"][2] - b["box"][0])
            if narrow <= 0 or (hi - lo) < GROUPING_X_OVERLAP * narrow:
                continue                                   # 가로로 안 겹친다 — 다른 줄기
            gap = b["box"][1] - a["box"][3]
            if gap > GROUPING_MAX_GAP_EM * max(a["fs"], b["fs"]):
                continue
            if best is None or gap < best[0]:
                best = (gap, b)
        if best:
            edges[i] = (best[0], items.index(best[1]))

    stacks, seen = [], set()
    for i in range(len(items)):
        if i in seen or i in {t for _g, t in edges.values()}:
            continue                                       # 줄기의 머리에서만 출발한다
        chain, cur = [items[i]], i
        seen.add(i)
        while cur in edges:
            _g, nxt = edges[cur]
            if nxt in seen:
                break
            chain.append(items[nxt])
            seen.add(nxt)
            cur = nxt
        if len(chain) >= 3:
            stacks.append(chain)
    return stacks


def figure_text_grouping_hits(svg):
    """색이 묶은 것과 간격이 묶은 것이 어긋난 자리 — (사유, 미리보기). 순수 함수."""
    hits = []
    for chain in _text_stacks(svg):
        pairs = []
        for a, b in zip(chain, chain[1:]):
            pairs.append((b["box"][1] - a["box"][3], a["fill"] == b["fill"], a, b))
        same = [p for p in pairs if p[1]]
        diff = [p for p in pairs if not p[1]]
        if not same or not diff:
            continue                                       # 비교할 짝이 없다
        widest_same = max(same, key=lambda p: p[0])
        tightest_diff = min(diff, key=lambda p: p[0])
        if tightest_diff[0] >= GROUPING_MIN_RATIO * widest_same[0]:
            continue
        hits.append((
            "색이 바뀌는 자리(블록 경계)가 같은 색 이웃보다 안 멀다 — "
            "경계 %.1fpx ≤ 같은 색 %.1fpx × %.1f. 간격이 색과 같은 묶음을 만들어야 한다"
            % (tightest_diff[0], widest_same[0], GROUPING_MIN_RATIO),
            widest_same[2]["s"].strip()[:20] + " / " + widest_same[3]["s"].strip()[:20]
            + "  ↔  " + tightest_diff[2]["s"].strip()[:20] + " / "
            + tightest_diff[3]["s"].strip()[:20]))
    return hits


# ★ C31. **짝을 이루는 라벨이 자기 도형에서 같은 거리에 놓였는가** (열린 날 2026-08-05, R-24·R-26).
#
# 사용자(`fig-02-q02`): *"위쪽에 V랑 화살표는 저렇게 해놓고서 아래에 V닷은 왜 아래로 내렸으며
# 화살표는 왜 선이랑 겹치게 저리 해논거니"* · (`fig-02-q03`) *"정지, 주차는 물체 위쪽에 좀
# 가깝게 좀 하지 왤캐 멀리 두지"*
#
# ★ **왜 기존 자가 통과시켰나 — 자가 「하한」만 본다.** 라벨 여백 자(F1)는 *1.0em 이상인가*만
#   묻는다. 그래서 실측 2.53em 과 1.43em 이 **둘 다 통과**했다. 그런데 AGENTS 「여백·라벨 규격」이
#   요구하는 것은 절대값이 아니라 **비교**다 — *"같은 역할의 라벨은 … 선으로부터의 거리·방향을
#   동일하게 맞춘다. 하나만 붙어 있으면 결함이다."* **물어본 적이 없는 것**이지 빠뜨린 것이 아니다.
#
# ★ 판정을 **비율**로 하는 것은 C21(색 묶음)에서 이미 검증된 형태다. 절대값으로 물으면
#   삽화마다 폰트·여유가 달라 오탐이 쏟아진다(라벨 여백 자 391건 중 91건 오탐 선례).
#
# ★★ **묶음은 「같은 색 + 같은 크기 + 같은 굵기」로만 잡는다.** 역할은 기계가 못 읽으므로
#   저자가 이미 선언한 것(색·크기·굵기)을 역할의 대리로 쓴다 — C21 이 색을 블록 경계의
#   대리로 쓰는 것과 같다. 셋이 모두 같은 글자 둘은 *저자 스스로 같은 위계라고 선언한 것*이다.
# ★★ **캡션은 뺀다.** 삽화 아래 조건 캡션은 도형에서 멀리 떨어지는 것이 정상이라, 같은 색의
#   라벨과 묶이면 비율이 무조건 커진다 — 고칠 것이 없는 신고가 된다(`_is_caption_text` 공유).
#
# ★★★ **빌드 error 로 올리지 않는다 — 후보만 낸다(`audit_figure_balance` 「짝 라벨」 절).**
#   열역학 ch02 전수 실측(2026-08-05, 삽화 42개): **후보 8건 중 진짜 3건**(`fig-02-q12` 의
#   Qin/Qout · `fig-02-q16` 의 같은 문구 둘 · `fig-p07-hydro-chain` 의 부품 이름 둘).
#   나머지 5건은 **역할이 다른 글자가 우연히 같은 색·크기였던 것**이다 — 분수 분자 대 항
#   (`V²` ↔ `gz`), 식 대 상자 이름(`Ein - Eout = ΔE` ↔ `계`), 상태 설명 대 미지수
#   (`still air` ↔ `Ẇmin = ?`). 색·크기·굵기는 역할의 **대리**일 뿐이라 여기까지가 한계다.
#   정밀도 3/8 로 error 를 삼으면 멀쩡한 삽화가 멈춘다 — AGENTS 「잡지 못하는 검사를 다는 것이
#   가장 나쁘다」의 반대편 실수(과탐)를 피한다. 선례는 [L] 카드 중복(점수만 내고 사람이 판정).
#
# ★★★ **못 잡는 부류를 밝혀 둔다.** 이 자는 R-24(`fig-02-q02`)는 잡지만 **R-26(`fig-02-q03`)은
#   못 잡는다** — 그 짝은 색도 크기도 서로 달라(#4d7690 fs15 대 #2c3a44 fs14) 애초에 같은 묶음이
#   아니었다. 즉 *저자가 같다고 선언한 것들 사이의 어긋남*만 볼 수 있고, **선언 자체가 갈린 경우는
#   사람만 안다.** 이걸 적어 두지 않으면 다음 세션이 이 자의 0건을 '없다'로 읽는다(규칙 11).
LABEL_PAIR_RATIO_MAX = 1.5       # 짝 라벨의 선-거리 비 상한 (C21 의 GROUPING_MIN_RATIO 와 같은 값)
LABEL_PAIR_MIN_EM = 0.25         # 이보다 붙은 것은 F1(하한)의 몫이다 — 비율로 또 신고하지 않는다


def figure_label_pair_gap_hits(svg):
    """짝 라벨이 자기 도형에서 서로 다른 거리에 놓인 자리 — (사유, 미리보기). 순수 함수.

    거리는 **em**(그 글자의 font-size 기준)으로 잰다. px 로 재면 크기가 다른 라벨이
    같은 취급을 못 받는데, 이 규격이 묻는 것은 *보기에 같은 만큼 떨어졌는가*다.

    ★★ **분수 조각은 짝이 아니다** (열린 날 2026-08-13 — **두 과목이 독립으로 신고**했다).
      · 동역학 `fig-sva-chain` `dt` ↔ `d` — 같은 분수의 분모와 분자다. 분수선이 사이에
        있으니 도형까지의 거리가 다를 수밖에 없다.
      · 공학수학 `fig-existence-rect` `b` ↔ `K`(0.92em 대 2.26em) — `α = b/K` 한 수식의 조각.
      둘 다 *같은 색·크기·굵기* 라 이 자가 「같은 역할」로 묶었는데, **역할이 같은 것이 아니라
      한 라벨의 부분**이다. 그 자리는 사람이 정하지 않는다 — `svg_fraction.py` 가 조판한다.
      그래서 «맞추라»는 신고는 **고칠 수 없는 신고**이고, 두 과목이 각각 판정 기록을 남겨
      영구 잔량이 됐다(공학수학 2026-08-05 · 동역학 2026-08-13 워크오더).

      ★ 면제(`own`)로는 못 닫는다 — 그건 *자기 분수선까지의 거리*만 빼 주고, 여기서 문제는
        **묶은 것 자체**다. C21·F1·C28 이 `frac` 을 면제하는 것과 자리가 다르다.
    """
    segments = _svg_segments(svg)
    if not segments:
        return []
    bars = _fraction_bars(svg)
    frac_spans = {span for span, _seg in bars}
    groups = {}
    for t in _svg_texts(svg):
        if not t["fs"] or not t["s"].strip():
            continue
        if _is_caption_text(t):
            continue
        if any(gs <= t["pos"] < ge for gs, ge in frac_spans):
            continue                                   # 분수 조각 — 위 독스트링이 정본
        box = _text_bbox(t)
        own = {seg for (gs, ge), seg in bars if gs <= t["pos"] < ge}
        gaps = [_segment_to_rect_distance(s, box) for s in segments if s not in own]
        if not gaps:
            continue
        em = min(gaps) / t["fs"]
        if em < LABEL_PAIR_MIN_EM:
            continue
        groups.setdefault((t["fill"], round(t["fs"], 2), t["weight"]), []).append((em, t))
    hits = []
    for _key, members in sorted(groups.items(), key=lambda kv: str(kv[0])):
        if len(members) < 2:
            continue                                   # 짝이 없으면 비교할 것도 없다
        members.sort(key=lambda p: p[0])
        near, far = members[0], members[-1]
        if far[0] <= LABEL_PAIR_RATIO_MAX * near[0]:
            continue
        hits.append((
            "짝 라벨이 자기 도형에서 다른 거리에 있다 — %.2fem 대 %.2fem (%.1f배, 상한 %.1f). "
            "같은 색·크기·굵기는 같은 역할이라는 선언이므로 거리·방향을 맞출 것"
            % (near[0], far[0], far[0] / near[0], LABEL_PAIR_RATIO_MAX),
            near[1]["s"].strip()[:20] + "  ↔  " + far[1]["s"].strip()[:20]))
    return hits


# ★ C28. **칸 안 글자 덩어리가 칸의 세로 중앙인가** (열린 날 2026-08-04, R-74).
#
# 사용자 지적(2장 4절 `fig-name-at-boundary`): *"계 U가 도형 중앙에 안있고 …"*
# 실측 — `계`(fs 12.5, baseline 82.25) + `U`(fs 14.5, baseline 107.02) 두 줄의 덩어리 중심이
# **91.5** 인데 사각형(`y=60~160`)의 중심은 **110** 이었다. **18.5 위로 치우쳐 있었다.**
#
# ★ 왜 기존 자가 못 봤나 — **재는 대상이 다르다.** `audit_figure_balance` 의 세로 균형은
#   *삽화 전체*의 위·아래 여백만 보고(이 삽화는 36.5/36.9 로 **합격**이었다),
#   C21 은 *글줄 사이 간격*을 보고, 라벨 여백 자는 *글자와 도형 사이 최소 거리*를 본다.
#   **「담는 상자 안에서 덩어리가 어디에 있는가」를 묻는 자가 하나도 없었다.**
#   그래서 이 결함은 세 자를 전부 통과했다 — 빠뜨린 것이 아니라 물어본 적이 없는 것이다.
#
# ★ **세로만 본다.** 가로는 왼쪽 정렬이 정당한 설계가 흔하지만(표의 항목·목록·축 라벨),
#   칸 안 글자가 위나 아래로 치우칠 정당한 이유는 드물다. 물을 수 있는 것만 묻는다.
#
# ★ **칸이 글자에 비해 아주 크면 그것은 '칸'이 아니라 '패널'이다.** 패널 안의 글자는 제목·주석이라
#   위쪽에 붙는 것이 규격이므로 중앙 정렬을 요구하면 안 된다 — 그래서 높이 비를 문턱으로 둔다.
#   (이 문턱이 없으면 정상 삽화가 무더기로 신고된다. 라벨 여백 자가 391건 중 91건 오탐을 낸
#    선례가 있어, 비교 대상이 아닌 것을 재지 않도록 범위부터 좁힌다.)
#
# ★★ **글자만 담은 칸에만 묻는다** (첫 실측에서 곧바로 좁혔다 — 11건 중 10건이 오탐이었다).
#   칸 안에 그림이 함께 있으면(컵·탱크·선도 곡선·자유물체도의 화살표) 글자는 그 그림을
#   **가리키느라** 위나 아래에 놓인 것이다. 그걸 칸 중앙으로 끌어오면 그림을 덮는다 —
#   즉 규격을 지킬수록 삽화가 나빠지는 자리다. 실측 오탐 예: `fig-cup-macro-vs-micro`(컵 그림),
#   `fig-tv-diagram`·`fig-pv-diagram`(선도 곡선), `fig-q13-piston-spring-fbd`(자유물체도 화살표).
#   **비교 대상이 아닌 것을 재지 않는 것이 이 자의 정확도를 만든다.**
BOX_INNER_MARGIN = 1.5           # 칸 테두리와 겹치는 선은 '안에 든 그림'이 아니다
# ★★★ **0.5 → 0.3, 그리고 재는 상자를 「em 상자」에서 「잉크」로 바꿨다** (2026-08-13, 같은 지적 4회차).
#   사용자: *"탱크 왜 또 도형 중앙에 안있냐. 중앙에 안있다고 지적한 게 … 한 4번은 말하지 않았냐."*
#   실측(ch01 `fig-ch01-q05-situation`): 칸 y=58~146(중심 102) · `탱크` fs 13 baseline 101.
#   ⑴ **자가 다른 것을 재고 있었다.** `_text_bbox` 는 겹침 판정용 **em 상자**(위 0.78em ·
#      아래 0.24em)라 중심이 baseline − 0.27em 이다. 그런데 이 리포가 *글자를 선에 맞출 때* 쓰는
#      규약은 **`baseline = 중심 + fs × 0.35`**(AGENTS 「세로 눈금축의 라벨」)로, 중심이
#      baseline − 0.35em 이다. **같은 질문에 자가 둘이었고** 그 차이(0.08em)만큼 늘 통과했다.
#      → 이 검사만 **잉크 상자**(위 0.73em · 아래 0.03em — 한글은 디센더가 거의 없다)로 재서
#        규약과 같은 중심을 쓴다. 겹침 판정은 그대로 em 상자다(거기서는 그게 맞다).
#   ⑵ **문턱이 너무 느슨했다.** 위 실측의 어긋남은 잉크로 5.6px 인데 허용이 0.5em = 6.5px 라
#      **네 번을 지적받는 동안 한 번도 안 걸렸다.** 0.3em(3.9px)이면 걸린다.
#   ★ 문턱을 조이면 손으로 맞추던 자리가 무더기로 뜨므로 **처방을 함께 둔다** —
#     `python tools/fix_box_center.py [--chapter=chNN.json] [--apply]` 가 baseline 을 규약대로 옮긴다.
BOX_CENTER_TOL_EM = 0.3          # 덩어리 중심과 칸 중심의 허용 어긋남 (가장 큰 글자 기준)
BOX_INK_ASCENT = 0.73            # 잉크 상자 — 규약(baseline = 중심 + 0.35em)과 같은 중심을 준다
# 출처: 규약상 중심(baseline = 중심 + 0.35em)과 맞추는 잉크 상자 하단 오프셋(em)
BOX_INK_DESCENT = 0.03
# ★★ 칸 높이 / 글자 덩어리 높이 — 넘으면 '패널'로 보고 묻지 않는다.
#   **3 → 10 (2026-08-05, 사용자 재지적:** *"왜 위쪽은 U 계로 도형 중앙에 맞춰놓고 밑에껀 또
#   안맞춤? … 지적도 했는데?"*). 실측 `fig-in-out-subscripts`: 칸 90px 에 `계` 한 줄(12px)뿐이라
#   **높이비 7.5** 로 옛 문턱 3 을 훌쩍 넘어 '패널'로 면제됐다 — 그런데 그건 계 상자이지
#   패널이 아니었고 글자가 **28px 위로** 떠 있었다. 같은 지적 2회차이므로 문턱을 데이터로 다시 잡는다.
#   ★ 두 극을 재서 그 사이로 정했다: 진짜 계 상자 **7.35** vs 진짜 패널 제목 **24.7**
#     (회귀 `test_box_center` ⑸ 의 픽스처). 10 은 둘을 가르면서 어느 쪽에도 붙지 않는 값이다.
#   ★ 처음에 3 을 고른 근거는 *오탐을 줄인다*였는데, 실측하면 오탐을 막은 것은 대부분
#     `_holds_drawing`(그림이 함께 든 칸) 쪽이었다 — **문턱은 그만큼 좁을 이유가 없었다.**
BOX_CENTER_MAX_RATIO = 10.0


# ★ C29. **축류팬은 조각 하나로만 그린다** (열린 날 2026-08-04, 인박스 R-39).
#
# 사용자: *"q12 팬 일러 이상해. 이전에 팬 만든거 있잖아 일관되게 적용해줘."*
#
# ★ 원인은 **팬을 그릴 때마다 좌표를 새로 잡은 것**이다. 실측 — `fig-02-p05` 는 곡선 날개에
#   허브/링 0.238, `fig-02-q13` 은 **삼각형 날개**에 0.21 이었다. 같은 사물인데 정본이 없었다.
#   AGENTS 가 3D 프리미티브에 대해 적어 둔 진단과 같다:
#   *"매번 좌표를 새로 잡는 것이 디버깅이 길어지는 진짜 원인이다."*
#
# ★ 형상의 정본은 R-17 을 닫으며 다시 정의한 `fig-02-p05` 다. 세 가지가 규격이다 —
#   ⑴ **뿌리는 허브 원 안쪽의 현**(손 좌표로 찍으면 허브 반지름과 무관해져 한쪽은 묻히고
#      한쪽은 튀어나온다 — R-17 실측 6.80 vs 10.88, 허브 8)
#   ⑵ **허브/팁 ≈ 0.24**(축류팬의 실제 비율)
#   ⑶ **그리기 순서 링 → 날개 → 허브**(허브를 먼저 그리면 날개가 그 위에 얹혀 허브 원이
#      날개 수만큼 베어 물린 것처럼 보인다).
#
# ★ **`data-fan` 이 계약이다.** 그 속성이 붙은 `<g class='fan'>` 은 아래 `fan_svg` 가 같은
#   인자로 찍은 것과 **글자까지 같아야** 한다. 손으로 고치면 여기서 걸린다 —
#   `<g class='frac'>` 이 분수에 대해 하는 일과 같은 형태다.
BLADE_PROFILE = (
    (0.627381, -0.283333),      # 제어점 1
    (0.829762, -0.283333),      # 제어점 2
    (0.890476, 0.020238),       # 날개 끝
    (0.951190, 0.323810),       # 제어점 3
    (0.688095, 0.445238),       # 제어점 4
)
FAN_ROOT_SPAN_DEG = 38.66       # 뿌리 현이 허브 중심에서 벌리는 각
FAN_HUB_TIP_RATIO = 0.238       # 허브/팁 — 축류팬의 실제 비율
FAN_ROOT_IN_HUB = 0.85          # 뿌리 현의 반지름 ÷ 허브 반지름 (허브 아래로 숨는다)


def _fan_num(v):
    """좌표를 문자열로 — 정수는 정수로 적는다(손으로 적은 기존 조각과 표기를 맞춘다)."""
    r = round(v + 0.0, 2)
    return str(int(r)) if abs(r - int(r)) < 1e-9 else ("%.2f" % r).rstrip("0").rstrip(".")


def fan_blade_path(cx, cy, r, hub):
    """날개 한 장의 `d`. 순수 함수 — 테스트가 직접 부른다."""
    root = hub * FAN_ROOT_IN_HUB
    ang = math.radians(FAN_ROOT_SPAN_DEG)
    pts = [(cx + root, cy)]
    pts.extend((cx + r * dx, cy + r * dy) for dx, dy in BLADE_PROFILE)
    pts.append((cx + root * math.cos(ang), cy + root * math.sin(ang)))
    s = "M " + _fan_num(pts[0][0]) + " " + _fan_num(pts[0][1])
    s += " C " + " ".join(_fan_num(x) + " " + _fan_num(y) for x, y in pts[1:4])
    s += " C " + " ".join(_fan_num(x) + " " + _fan_num(y) for x, y in pts[4:7])
    return s + " Z"


def fan_svg(cx, cy, r, blades=3, fill="#4d7690", paper="#f7f4ec", hub_fill="#2c3a44",
            ring_width=4):
    """팬 조각 전체(링·날개·허브)를 `<g class='fan'>` 으로 묶어 돌려준다. 순수 함수."""
    hub = r * FAN_HUB_TIP_RATIO
    d = fan_blade_path(cx, cy, r, hub)
    step = 360.0 / blades
    out = ["<g class='fan' data-fan='"
           + ",".join(_fan_num(v) for v in (cx, cy, r)) + "," + str(blades) + "'>"]
    out.append("<circle cx='" + _fan_num(cx) + "' cy='" + _fan_num(cy) + "' r='" + _fan_num(r)
               + "' fill='" + paper + "' stroke='" + fill
               + "' stroke-width='" + _fan_num(ring_width) + "'/>")
    out.append("<g fill='" + fill + "'>")
    for i in range(blades):
        turn = ("" if i == 0 else
                " transform='rotate(" + _fan_num(step * i) + " " + _fan_num(cx) + " "
                + _fan_num(cy) + ")'")
        out.append("<path d='" + d + "'" + turn + "/>")
    out.append("</g>")
    out.append("<circle cx='" + _fan_num(cx) + "' cy='" + _fan_num(cy) + "' r='" + _fan_num(hub)
               + "' fill='" + hub_fill + "'/>")
    out.append("</g>")
    return "".join(out)


def fan_shape_issues(svg):
    """`data-fan` 을 단 조각이 정본과 어긋난 자리. 순수 함수 — 테스트가 직접 부른다."""
    out = []
    for start, end, _body in _tagged_group_spans(svg, ("fan",)):
        chunk = svg[start:end]
        params = _attr(chunk[:chunk.find(">") + 1], "data-fan")
        if not params:
            out.append("팬 조각에 `data-fan` 이 없다 — 정본 대조를 할 수 없다."
                       " `python tools/svg_fan.py` 가 찍는 조각으로 바꿀 것")
            continue
        # ★★ **색은 잠그지 않는다 — 잠그면 팔레트를 못 바꾼다** (고침 2026-08-13).
        #   이 계약이 지키려는 것은 **팬의 형상**이다(뿌리가 허브 안쪽 현인가 · 허브/팁 비 ·
        #   그리는 순서). 그런데 정본을 기본 색으로 찍어 글자까지 대조하니, 종이색을 바꾸는
        #   순간 **형상이 멀쩡한 팬 둘이 통째로 error** 가 됐다(사용자가 종이색을 고른 그 자리다).
        #   → 색은 **조각 자신에게서 읽어** 정본에 넣는다. 형상이 다르면 여전히 걸리고,
        #     팔레트를 갈아끼우는 것은 막지 않는다. **자가 재야 할 것과 잠글 것을 가른 것이다.**
        head = chunk[:chunk.find("/>") + 2]
        try:
            cx, cy, r, blades = params.split(",")
            want = fan_svg(float(cx), float(cy), float(r), int(blades),
                           fill=_attr(head, "stroke") or "#4d7690",
                           paper=_attr(head, "fill") or "#f7f4ec")
        except (ValueError, TypeError):
            out.append("팬 조각의 `data-fan` 을 읽을 수 없다: " + repr(params))
            continue
        if chunk != want:
            out.append("팬 조각이 정본과 다르다 — 같은 사물은 같은 조각으로 그린다"
                       " (`python tools/svg_fan.py --cx " + cx + " --cy " + cy
                       + " --r " + r + "` 가 찍는 것으로 바꿀 것)")
    return out


def symbol_below_caption_rows(svg):
    """한 묶음 안에서 **굵은 글자(기호·제목)가 안 굵은 글자 아래**에 놓인 자리. 순수 함수.

    열린 날 2026-08-04 — 사용자(`fig-name-at-boundary`):
    *"계 U 위아래 순서 바꿔. Q, W 다 위쪽인데 U를 아래로 둘 이유가 있나"*

    ★ **판정이 아니라 후보다.** `이름 위 / 기호 아래` 가 옳은 자리도 있다(흐름도의 단계 이름처럼).
      그래서 자는 세기만 하고 사람이 본다 — R-24(짝 라벨 비교 검사)가 열려 있는 동안의 눈이다.

    ★★ **`_text_stacks` 를 쓰지 않는다** (첫 구현이 그렇게 했다가 회귀에서 잡혔다).
      그 함수는 `len(chain) >= 3` 이라 **두 줄짜리 묶음을 아예 안 만든다** — 그런데 사용자가 든
      자리(`계` / `U`)가 정확히 두 줄이다. 그대로 뒀으면 이 자는 전 챕터 **0건**을 찍었을 것이고,
      그 0 은 *없다*가 아니라 *거기까지는 못 본다*였을 것이다(규칙 11). 짝 하나면 충분하므로
      여기서는 **이웃 한 쌍**을 직접 만든다. 묶는 조건(칸 경계·가로 겹침·최대 간격)은 공유한다.
    """
    head = svg[svg.find("<svg"):svg.find(">") + 1]
    vb = _attr(head, "viewBox")
    try:
        shapes = _svg_filled_shapes(svg, [float(v) for v in vb.split()]) if vb else []
    except ValueError:
        shapes = []
    items = [it for it in _svg_texts(svg) if it["s"].strip()]
    for it in items:
        it["box"] = _text_bbox(it)
        it["cell"] = _container_of(it, shapes)
    items.sort(key=lambda it: it["box"][1])
    rows = []
    for i, a in enumerate(items):
        for b in items[i + 1:]:
            if b["box"][1] <= a["box"][3] - 0.01:
                continue                                   # 위이거나 같은 줄
            if a["cell"] is not None and b["cell"] is not None and a["cell"] != b["cell"]:
                break                                      # 칸 경계가 곧 블록 경계다
            lo, hi = max(a["box"][0], b["box"][0]), min(a["box"][2], b["box"][2])
            narrow = min(a["box"][2] - a["box"][0], b["box"][2] - b["box"][0])
            if narrow <= 0 or (hi - lo) < GROUPING_X_OVERLAP * narrow:
                continue                                   # 가로로 안 겹친다 — 다른 줄기
            if b["box"][1] - a["box"][3] > GROUPING_MAX_GAP_EM * max(a["fs"], b["fs"]):
                break
            if (str(a.get("weight", "")).strip() not in ("700", "bold")
                    and str(b.get("weight", "")).strip() in ("700", "bold")):
                rows.append((a["s"].strip()[:20], b["s"].strip()[:20],
                             round(a["box"][1], 1), round(b["box"][1], 1)))
            break                                          # 바로 아래 이웃 하나만 본다
    return rows


def _holds_drawing(cell, shapes, segments):
    """이 칸 안에 **그림**(다른 채운 도형·선)이 함께 들어 있는가. 순수 함수.

    테두리와 겹치는 선은 그 칸 자신의 외곽이므로 세지 않는다(`BOX_INNER_MARGIN`).
    """
    x0, y0, x1, y1 = cell
    ix0, iy0 = x0 + BOX_INNER_MARGIN, y0 + BOX_INNER_MARGIN
    ix1, iy1 = x1 - BOX_INNER_MARGIN, y1 - BOX_INNER_MARGIN
    for sx0, sy0, sx1, sy1 in shapes:
        if (sx0, sy0, sx1, sy1) == cell:
            continue
        if sx0 >= ix0 and sy0 >= iy0 and sx1 <= ix1 and sy1 <= iy1:
            return True
    for seg in segments:
        ax, ay, bx, by = seg[0], seg[1], seg[2], seg[3]
        if (ix0 <= ax <= ix1 and iy0 <= ay <= iy1
                and ix0 <= bx <= ix1 and iy0 <= by <= iy1):
            return True
    return False


def figure_box_centering(svg, hide_reveal=False):
    """칸별 (칸, 덩어리 높이, 위 여백, 아래 여백, 어긋남, 최대 fs, 미리보기). 순수 함수.

    판정과 **재기**를 갈라 둔다 — 감사(`audit_figure_balance`)가 문턱 아래 값까지 보여 줘야
    규격을 데이터로 정할 수 있다. 판정만 내보내면 '왜 그 문턱인가'를 아무도 되짚을 수 없다.

    ★★ `hide_reveal` — **독자가 처음 보는 상태**로 잰다 (열린 날 2026-08-04, 사용자 재지적:
      *"탱크 이거 네모 도형의 중앙에 안오는데?"*). 문풀 삽화의 조건 수치는 `data-reveal` 이라
      뷰어가 `visibility:hidden` 으로 가려 두고 버튼을 눌러야 나온다. 정적 SVG 만 재면
      **화면에 없는 글자까지 덩어리에 넣어** 중앙을 계산하므로, 기본 화면에서는 오히려 치우친다.
      실측 사고: `fig-p08-bourdon-stack` 을 두 줄 기준으로 맞췄더니 기본 화면의 `탱크` 한 줄이
      **12px 위로** 떴다 — *검사를 통과시키려고 데이터를 나쁘게 만든* 형태다.
      → 두 상태를 **모두** 본다. 한쪽만 보면 반대쪽이 조용히 어긋난다.
    """
    head = svg[svg.find("<svg"):svg.find(">") + 1]
    vb = _attr(head, "viewBox")
    if not vb:
        return []
    try:
        viewbox = [float(v) for v in vb.split()]
    except ValueError:
        return []
    return [(cell, bot - top, top - cell[1], cell[3] - bot, off, fs, preview)
            for cell, _shown, (top, bot, off, fs, preview) in _box_cells(svg, viewbox, hide_reveal)]


BOX_CELL_MIN_FILL = 0.7   # 칸으로 볼 path 의 넓이 / 둘레 상자 넓이 하한(고른 값 — 원 π/4≈0.79 는 들고 삼각형 0.5 는 빠진다)
# 상자를 못 채워도 무게중심이 상자 중앙이면(마름모 · 돌린 사각형) 「글자가 도형 안에 들 때만」 칸으로 본다.
#   문턱 = 무게중심 어긋남 / 상자 변 길이. 잰 값(2026-12-04 전 과목 6,471그림, 글자를 담은 상자 못 채운 도형 401개):
#   대칭 꼴 124개는 0.0, 삼각형 · 사다리꼴 277개는 0.15 이상(직각삼각형 1/6 ≈ 0.167) — 그 사이 0.05 를 고른 값.
BOX_CELL_SYM_TOL = 0.05


def _non_cell_bboxes(svg):
    """칠한 path 중 둘레 상자를 채우지 못하는 꼴의 상자 — {상자: None(칸 아님) | 꼭짓점 목록(글자가 그 안이면 칸)}.

    재는 것: 칠한 `<path>` 의 하위 경로마다 신발끈 넓이 / 둘레 상자 넓이 < BOX_CELL_MIN_FILL 이면 후보, 그중
      무게중심이 상자 중앙에서 BOX_CELL_SYM_TOL 넘게 벗어난 꼴(삼각형 · 사다리꼴)은 칸이 아니고(None),
      대칭 꼴(마름모 · 돌린 사각형)은 꼭짓점을 돌려줘 `_box_cells` 가 글자 상자 네 귀가 도형 안일 때만 칸으로 센다.
      생성기가 `data-role`(자기 · 조상 `<g>`)을 달았으면 꼴 짐작보다 먼저 — `cell` 은 칸, 다른 값은 칸 아님(None).
    근거: 2026-11-22 전전 ch06 연산증폭기 18곳 — 칠한 삼각형 안의 입력 부호 + · − 를 「칸 안 글자」로 읽어 상자 가로 중앙에서
      25px 어긋났다고 막았다. 기호의 + · − 는 왼변에 붙는 것이 꼴이고, 삼각형의 상자 중앙은 눈이 보는 중앙도 아니다.
      2026-12-04 G2C-CRIT-007 ② — 넓이비 하나로 가르니 마름모(0.50 · 전전 tb-6.2 판단 기호)까지 칸에서 빠졌다.
    못 보는 것: 곡선 하위 경로(_path_polyline 이 펴는 만큼만 잰다) · 오목한 대칭 꼴(볼록 판정이라 글자가 안이어도 뺀다)."""
    out = {}
    svg = _drawable(svg)
    tagged = "data-role" in svg
    for m in re.finditer(r"<path([^>]*?)/?>", svg):
        a = m.group(1)
        fill, dstr = _effective(svg, m.start(), a, "fill"), _attr(a, "d")
        if fill is None or fill == "none" or not dstr:
            continue
        # 생성기가 단 역할이 먼저다(G2C-CRIT-011 ③) — `cell` 이면 꼴과 상관없이 칸, 다른 역할(opamp · support …)이면 칸 아님.
        role = (_effective(svg, m.start(), a, "data-role") or "").strip().lower() if tagged else ""
        if role == "cell":
            continue
        for subpath in (q for q in re.split(r"(?=[Mm])", dstr) if q.strip()):
            if role:
                segs = _path_polyline(subpath)
                if segs:
                    out[(min(min(g[0], g[2]) for g in segs), min(min(g[1], g[3]) for g in segs),
                         max(max(g[0], g[2]) for g in segs), max(max(g[1], g[3]) for g in segs))] = None
                continue
            segs = _path_polyline(subpath)
            if not segs:
                continue
            pts = [(g[0], g[1]) for g in segs]
            xs = [g[0] for g in segs] + [g[2] for g in segs]
            ys = [g[1] for g in segs] + [g[3] for g in segs]
            box = (min(xs), min(ys), max(xs), max(ys))
            w, h = box[2] - box[0], box[3] - box[1]
            cross = [pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1]
                     for i in range(len(pts))]
            signed = sum(cross) / 2.0
            if not (w > 0 and h > 0 and abs(signed) / (w * h) < BOX_CELL_MIN_FILL):
                continue
            poly = None
            if abs(signed) > 1e-9:
                gx = sum((pts[i][0] + pts[(i + 1) % len(pts)][0]) * cross[i] for i in range(len(pts))) / (6.0 * signed)
                gy = sum((pts[i][1] + pts[(i + 1) % len(pts)][1]) * cross[i] for i in range(len(pts))) / (6.0 * signed)
                if max(abs(gx - (box[0] + box[2]) / 2.0) / w, abs(gy - (box[1] + box[3]) / 2.0) / h) <= BOX_CELL_SYM_TOL:
                    poly = pts
            out[box] = None if (box in out and out[box] is None) else poly
    return out


def _box_cells(svg, viewbox, hide_reveal=False):
    """칸마다 (칸, 보이는 글자들, 세로 요약) 을 흘린다 — **세로 자와 가로 자가 함께 쓰는 몸통**.

    ★ 왜 떼어냈나 (2026-08-13): 가로 중앙 자를 새로 만들면서 이 판정(무엇이 «칸» 인가 ·
      패널 제외 · 그림 든 칸 제외 · 가려진 줄 처리)을 두 벌로 적을 뻔했다. **두 곳에 적으면
      갈라진다** — 이 리포가 자를 만들 때마다 겪은 부류라 몸통을 하나로 둔다.
    """
    shapes = _svg_filled_shapes(svg, viewbox)
    if not shapes:
        return []
    frac = [(s, e) for s, e, _b in _tagged_group_spans(svg, ("frac",))]
    groups = {}
    for it in _svg_texts(svg):
        if not it["s"].strip():
            continue
        if any(s <= it["pos"] < e for s, e in frac):
            continue                      # 분자·분모는 한 덩어리라 따로 세지 않는다
        it["hidden"] = "data-reveal" in svg[it["pos"]:it["end"]]
        it["box"] = _text_bbox(it)
        # 세로 중심은 **잉크**로 잰다 — 위 BOX_INK_ASCENT 주석이 정본(자가 둘이던 자리다).
        it["ink"] = (it["y"] - it["fs"] * BOX_INK_ASCENT,
                     it["y"] + it["fs"] * BOX_INK_DESCENT)
        cell = _container_of(it, shapes)
        if cell is not None:
            groups.setdefault(cell, []).append(it)
    segments = _svg_segments(svg)
    not_cells = _non_cell_bboxes(svg)
    out = []
    for cell in sorted(groups):
        items = groups[cell]
        if cell in not_cells:
            poly = not_cells[cell]
            if poly is None or not all(_point_in_poly(c, poly) for i in items
                                       for c in ((i["box"][0], i["ink"][0]), (i["box"][2], i["ink"][0]),
                                                 (i["box"][0], i["ink"][1]), (i["box"][2], i["ink"][1]))):
                continue                  # 삼각형은 칸이 아니고, 마름모는 글자가 도형 안일 때만 칸이다(_non_cell_bboxes)
        _x0, y0, _x1, y1 = cell
        top = min(i["ink"][0] for i in items)
        bot = max(i["ink"][1] for i in items)
        if top < y0 or bot > y1:
            continue                      # 칸을 넘치는 글자 — '담긴 것'이 아니다
        block = bot - top
        # ★★ **무엇이 '칸'인지는 저자가 거기 넣은 글 전체로 정하고, 중앙인지는 독자가 보는
        #   상태로 잰다** (2026-08-04, 첫 구현이 여기서 빗나갔다). 가려지는 줄을 빼고 나면 한 줄만
        #   남아 높이비가 커지는데, 그것을 '패널'로 읽으면 **바로 그 어긋난 화면이 검사 밖**이 된다
        #   (`fig-p08-bourdon-stack` 실측: 두 줄이면 비 2.8 로 칸, `탱크` 한 줄이면 6.5 로 패널).
        #   자격은 전체로, 측정은 부분으로 — 둘을 갈라야 두 상태를 다 볼 수 있다.
        if block <= 0 or (y1 - y0) > BOX_CENTER_MAX_RATIO * block:
            continue                      # 패널이지 칸이 아니다 (위 주석이 정본)
        if _holds_drawing(cell, shapes, segments):
            continue                      # 그림이 함께 든 칸 — 글자는 그 그림을 가리킨다
        shown = [i for i in items if not (hide_reveal and i["hidden"])]
        if not shown:
            continue                      # 기본 화면에 아무 글자도 없는 칸
        top = min(i["ink"][0] for i in shown)
        bot = max(i["ink"][1] for i in shown)
        out.append((cell, shown,
                    (top, bot, ((top + bot) - (y0 + y1)) / 2.0,
                     max(i["fs"] for i in shown),
                     " / ".join(i["s"].strip()[:14] for i in shown[:3]))))
    return out


def _effective_at(svg):
    """`_effective` 를 (pos, attrs, name, default) 꼴로 — 상속을 보는 자가 svg 를 매번 넘기지 않게."""
    return lambda pos, attrs, name, default=None: _effective(svg, pos, attrs, name, default)


def ks_dash_pattern_issues(svg, legacy=False):
    """역할(class)이 KS 선 종류인 파선의 마디 비가 KS A ISO 128-2 표 4 와 다른 자리 — [(역할, 실제 마디, 기대 마디)].

    재는 것: class 에 hidden-edge · axis · phantom 이 든 선 · 도형(`line` · `path` · `polyline` · `polygon` · `rect` ·
      `circle` · `ellipse`)의 stroke-dasharray 를 선 굵기로 나눈 마디가 `KS_DASH_D` 와 개수가 같고 각 마디가 ±KS_DASH_TOL
      안인가(굵기가 없으면 첫 마디를 기준 배수로 본다). class · dasharray · 굵기는 조상 `<g>` 에서 물려받은 것도 본다
      (2026-12-03 G2C-CRIT-007 ① — 선 셋만 보고 자기 속성만 읽어 숨은 원 · 중심선 그룹이 검사 밖이었다).
    문턱과 근거: 2026-11-22 제미나이 G2C-001 KS 정본 — 우리 파선이 「5 4」 같은 손 값이라 규격 비가 아니었다.
    못 보는 것: 역할 태깅이 없는 파선(그건 L2 가 따로 신고) · CSS `<style>` 규칙으로 준 dasharray · 렌더 배율에 따른 화면 길이.
    `legacy=True` 는 넓히기 전 범위(선 셋 · 자기 속성만) — 빌드가 그 범위는 error, 넓혀서 새로 잡힌 몫은 경고로 낸다
    (2026-12-03 첫 실측 3,933그림 중 14그림 23자리 · 장 JSON 수정이 남아 바로 올리지 않았다)."""
    out = []
    if not any(k in svg for k in KS_DASH_D):
        return out                        # KS 역할이 하나도 없으면 상속을 재는 비용을 안 쓴다
    tags = r"line|path|polyline" if legacy else r"line|path|polyline|polygon|rect|circle|ellipse"
    get = (lambda pos, attrs, name, d: _attr(attrs, name, d)) if legacy else _effective_at(svg)
    for pm in re.finditer(r"<(?:" + tags + r")\b([^>]*?)/?>", svg):
        attrs = pm.group(1)
        role = (get(pm.start(), attrs, "class", "") or "").lower()
        want = next((v for k, v in KS_DASH_D.items() if k in role.split()), None)
        dash = get(pm.start(), attrs, "stroke-dasharray", "")
        if not want or not dash or dash == "none":
            continue
        try:
            seg = [float(v) for v in re.split(r"[ ,]+", dash.strip()) if v]
            w = float(get(pm.start(), attrs, "stroke-width", "0") or 0)
        except ValueError:
            continue
        unit = w if w > 0 else (seg[0] / want[0] if seg and want[0] else 1.0)
        got = tuple(round(v / unit, 2) for v in seg)
        ok = len(got) == len(want) and all(abs(g - k) <= KS_DASH_TOL * max(k, 1) for g, k in zip(got, want))
        if not ok:
            out.append((role, got, want))
    return out


def figure_box_centering_x(svg, hide_reveal=False):
    """칸별 **가로** 어긋남 — (칸, 덩어리 폭, 왼 여백, 오른 여백, 어긋남, 최대 fs, 미리보기).

    ★★ **왜 이 자가 생겼나 (2026-08-13, 사용자 재지적).** C28 이 **세로만** 보고 있었다 —
      신고 문구가 전부 *"칸의 **세로** 중앙이 아니다"* 다. 그래서 `기체`·`진공` 처럼 가로로
      치우친 글자는 **아무도 안 봤고**, 같은 지적이 되풀이됐다. 사용자: *"왜 자꾸 도형 중앙에
      있으면 이쁠만한 걸 그렇게 배치 안 하나."* → **또 빠뜨린 것이 아니라 자가 반쪽이었다.**
    ★ 세로는 **잉크**로 재고(어센트·디센트가 글꼴마다 다르다) 가로는 **글자 상자**로 잰다 —
      가로에서는 상자 폭이 곧 잉크 폭에 가깝다.
    ★ **줄마다 x 앵커가 다른 칸은 대상이 아니다** — 왼쪽 정렬해 둔 목록을 가운데로 끌면
      그게 결함이다. 줄 중심이 1em 넘게 흩어져 있으면 «저자가 정렬해 놓은 것»으로 본다.
    """
    head = svg[svg.find("<svg"):svg.find(">") + 1]
    vb = _attr(head, "viewBox")
    if not vb:
        return []
    try:
        viewbox = [float(v) for v in vb.split()]
    except ValueError:
        return []
    rows = []
    for cell, shown, _vert in _box_cells(svg, viewbox, hide_reveal):
        x0, _y0, x1, _y1 = cell
        lefts = [i["box"][0] for i in shown]
        rights = [i["box"][2] for i in shown]
        fs = max(i["fs"] for i in shown)
        mids = [(l + r) / 2.0 for l, r in zip(lefts, rights)]
        if len(mids) > 1 and (max(mids) - min(mids)) > fs:
            continue                      # 줄마다 앵커가 다르다 — 저자가 정렬해 놓은 것이다
        left, right = min(lefts), max(rights)
        if left < x0 or right > x1:
            continue                      # 칸을 넘치는 글자 — '담긴 것'이 아니다
        rows.append((cell, right - left, left - x0, x1 - right,
                     ((left + right) - (x0 + x1)) / 2.0, fs,
                     " / ".join(i["s"].strip()[:14] for i in shown[:3])))
    return rows


def figure_box_center_x_hits(svg):
    """칸 안 덩어리가 칸의 **가로** 중앙에서 벗어난 자리 — (사유, 미리보기). 순수 함수."""
    hits, seen = [], set()
    states = [("", figure_box_centering_x(svg))]
    if "data-reveal" in svg:
        states.append(("기본 화면(조건 수치 가림)에서 ",
                       figure_box_centering_x(svg, hide_reveal=True)))
    for label, rows in states:
        for cell, _block, gap_l, gap_r, off, fs, preview in rows:
            if abs(off) <= BOX_CENTER_TOL_EM * fs:
                continue
            if (cell, round(off, 2)) in seen:
                continue
            seen.add((cell, round(off, 2)))
            hits.append((
                label
                + "칸 안 글자가 칸의 가로 중앙이 아니다 — 왼 %.1f vs 오른 %.1f (%s %.1fpx · 허용 %.1f). "
                "칸 x=%.0f~%.0f 의 중앙에 덩어리 중심을 맞출 것"
                % (gap_l, gap_r, "왼쪽으로" if off < 0 else "오른쪽으로", abs(off),
                   BOX_CENTER_TOL_EM * fs, cell[0], cell[2]),
                preview))
    return hits


def figure_box_center_hits(svg):
    """칸 안 덩어리가 칸의 세로 중앙에서 벗어난 자리 — (사유, 미리보기). 순수 함수.

    **두 상태를 다 본다** — 조건 수치를 펼친 정적 SVG 와, 독자가 처음 보는 가려진 상태.
    한쪽만 맞추면 반대쪽이 조용히 어긋난다(위 `figure_box_centering` 독스트링이 정본).
    """
    hits = []
    seen = set()
    states = [("", figure_box_centering(svg))]
    if "data-reveal" in svg:
        states.append(("기본 화면(조건 수치 가림)에서 ", figure_box_centering(svg, hide_reveal=True)))
    for label, rows in states:
        for cell, _block, gap_top, gap_bot, off, fs, preview in rows:
            if abs(off) <= BOX_CENTER_TOL_EM * fs:
                continue
            if (cell, round(off, 2)) in seen:
                continue                  # 두 상태가 같은 어긋남을 내면 한 번만 신고한다
            seen.add((cell, round(off, 2)))
            hits.append((
                label
                + "칸 안 글자가 칸의 세로 중앙이 아니다 — 위 %.1f vs 아래 %.1f (%s %.1fpx · 허용 %.1f). "
                "칸 y=%.0f~%.0f 의 중앙에 덩어리 중심을 맞출 것"
                % (gap_top, gap_bot, "위로" if off < 0 else "아래로", abs(off),
                   BOX_CENTER_TOL_EM * fs, cell[1], cell[3]),
                preview))
    return hits

# ★ 삽화 글자 크기는 절대 px이 아니라 **화면 실효 크기**로 잰다 (열린 날 2026-07-28).
#
# 사용자 지적 두 개가 상반돼 보였다 — *"삽화 글자 크기 줄일 것"*(문풀)과
# *"q9의 h(물) 이런거 너무 작은데"*(연습문제). **둘 다 맞았다.**
#
# 뷰어가 `.diagram-box svg{width:100%}` 로 SVG를 컨테이너 폭에 맞춰 스케일한다. 그러므로
# 화면에서 보이는 크기는 `font-size x (박스폭 / viewBox폭)` 이고, **SVG 안의 절대 px은
# 화면 크기와 아무 관계가 없다.** 예전 검사(`12px 미만` error · `16px 초과` warn)는
# 잴 수 없는 것을 재고 있었고, 그래서 *"작다"* 와 *"크다"* 가 동시에 참일 수 있었다.
#
# 실측(2026-07-28): 문풀 `fig-01-p01` 20.4px vs 연습문제 `fig-ch01-q09` 9.97px —
# 둘 다 12~16px 범위 안이라 예전 검사는 **한 건도 잡지 못했다**. 게다가 연습문제 박스만
# 460px이라 격차가 더 벌어져 있었다(뷰어에서 640px로 통일했다).
#
# 부작용 하나를 의도적으로 없앤다: 예전 절대 하한 12px은 **작은 viewBox 삽화에 큰 글자를
# 강요**했다(viewBox 320이면 12px이 화면 22.9px). 검사가 결함을 유도하던 자리다.
# 이론 그림이 실제로 그려지는 폭 — 템플릿 `.theory-c .diagram-box` 의 max-width 640 − padding 4×2 − border 1×2 = 630.
#   옛 값 612(padding 14×2)는 2026-11-24 커밋 f07756c8b 가 이론 상자 padding 을 4 로 줄이기 전의 값이었다.
#   내장 브라우저 1440px 실측 이론 그림 렌더 폭 630. 문제 카드 그림은 실측 556~564 로 더 좁다:
#   글자 상한(figure_text_max)은 좁은 쪽에서 실제보다 높게 재어 안전한 방향이지만, 하한 13px 은 실제보다
#   낮게 재어 느슨한 방향이다(문제 카드 그림 글자가 하한 근처면 화면에서 13px 미만일 수 있다 — 못 보는 것).
#   잠금 `test_figure_box_width_is_uniform` 이 템플릿 CSS 에서 이 값을 다시 계산해 대조한다.
FIGURE_RENDER_WIDTH = 630.0
DIMENSION_LINE_MAX_WIDTH = 1.5   # 치수선·치수보조선은 형상선(2~2.5)보다 가늘어야 구별된다

# ★ 파선이 허용되는 **역할** 목록 (신설 2026-07-30, ch02 이관 중 확장).
#
# 규칙의 요지는 *"파선을 쓰려면 역할을 밝혀라"* 이지 *"파선을 쓰지 마라"* 가 아니다.
# 처음에는 `dim`·`hidden-edge` 둘만 뒀는데, ch02 를 훑어 보니 **치수도 숨은선도 아닌**
# 정당한 파선이 세 종류 더 있었다 — 이걸 전부 실선으로 바꾸면 구분선이 진짜 외곽선처럼 보인다.
# 어휘가 모자라서 데이터를 틀리게 고칠 뻔한 것이므로, 완화가 아니라 **어휘를 채우는 것**이다.
#   dim/measure — 치수선·치수보조선. 파선이면 기존 L2 가 따로 잡는다(가는 실선이 규격).
#   hidden-edge — 가려진 형상. 파선이 맞는 유일한 '형상' 역할.
#   datum       — 기준면·중심선. 제도에서도 실선과 구별되는 선을 쓴다.
#   divider     — 패널·영역 구분선. 도형이 아니라 편집 요소다.
#   guide       — 투영선·대응선처럼 두 지점을 눈으로 잇는 보조선.
#   phantom     — '이전 위치'·가상 위치. 제도의 가상선이 맡는 자리라 파선이 **정본**이다
#                 (실선으로 그리면 지금 거기 물체가 있다는 뜻이 된다 — 틀린 그림).
#   axis        — **중심선**(1점 쇄선). 축·구멍의 중심을 가리키고 **형상을 가로지르는 것이 정상**이다
#                 (치수가 가장자리가 아니라 축을 잰다는 표시). 실선으로 그리면 원을 관통하는
#                 막대로 읽힌다 — 2026-08-23 사용자 3회차 지적이 정확히 그 자리였다
#                 (`checks_svg.centerline_style_issues` 주석이 정본).
# 새 역할을 추가할 때는 **왜 파선이어야 하는지**를 여기 한 줄로 남길 것.
# ★ 파선이 **정당한** 역할 (2026-07-30 분리). 이 다섯은 파선으로 그리는 것이 규격이다.
# `dim`·`measure` 는 여기 없다 — 치수 계열은 **가는 실선**이 규격이라, 파선이면 위반이고
# L2 가 따로 잡는다. 두 목록을 갈라 둔 이유: `audit_conventions.py` 의 [A] 감사가
# "파선인데 신고해야 하는가"를 물을 때 필요한 것은 **정당한 역할 목록**이기 때문이다.
# 예전에는 감사가 `hidden-edge` 하나만 알아서 datum·guide·divider·phantom 을 매번 신고했고,
# 그 11건이 영구 잡음으로 남아 있었다(실측 2026-07-30 ch02 10건·ch05 1건).
# **역할을 추가할 때는 이 목록에만 추가한다** — 감사와 빌드가 같은 것을 본다.
DASH_LEGIT_ROLES = ("hidden-edge", "datum", "divider", "guide", "phantom", "axis")
DASH_ROLES = ("dim", "measure") + DASH_LEGIT_ROLES
# KS A ISO 128-2 표 4 선 종류의 파선 마디 — 선 굵기 d 의 배수(정본 docs/ks-standards · svg_tbfig.DASH_D 와 같은 수).
#   숨은선 02(파선) 12d:3d · 중심선 04(1점 쇄선) 24d:3d:1d:3d · 가상선 05(2점 쇄선) 24d:3d:1d:3d:1d:3d.
KS_DASH_D = {"hidden-edge": (12, 3), "axis": (24, 3, 1, 3), "phantom": (24, 3, 1, 3, 1, 3)}
KS_DASH_TOL = 0.25          # 마디 비 허용 — 반올림한 dasharray(소수 둘째 자리) 와 손으로 고른 근삿값을 받는 여유(고른 값)
# 출처: 캡션 하한(본문 15.5×0.85 ≈ 13.2px)과 맞춘 삽화 글자 최소 실효 크기(px)
FIGURE_TEXT_MIN_PX = 13.0
# 고른 값: 본문 가독성 대비 과대 라벨을 거르는 삽화 글자 최대 실효 크기(px)
FIGURE_TEXT_MAX_PX = 19.0

# ★ 화살표 크기 규격 — **화면 실효 px** (신설 2026-08-02). 근거는 전 챕터 실측이다:
#   ch01 화살촉 137개의 **중앙값 12.8**, 사용자가 좋다고 본 `fig-abs-gage-vacuum-bars` **13.6**,
#   *"왜캐 두꺼운거임"* 이라 지적한 `fig-state-postulate-plane` **19.1**.
#   → 중심 13.5, 허용 11~16. 19.1·20.4 는 걸리고 13.6 은 통과한다.
# 폭은 길이에 비례해야 삼각형 인상이 일정하다(실측 대부분 폭 = 길이).
# 꼬리는 사용자 지적 *"꼬리가 너무 짧아"* — 실측 `fig-adiabatic-vs-isothermal` 6.7px 로
#   **화살촉(13.3)의 절반**이었다. 머리보다 짧은 꼬리는 화살표로 안 읽힌다 → 1.5배를 하한으로.
# ★ 하한은 **11 → 8 로 낮췄다** (같은 날, 첫 적용에서 곧바로 드러났다).
#   11 로 잡으니 `fig-closed-open-isolated` 의 화살촉 12개가 8.4 → 13.5 로 커졌고,
#   그 삽화는 **✗ 표식을 화살표 위에 얹는 설계**라 커진 머리와 겹쳐 빌드가 깨졌다.
#   사용자가 지적한 것은 *"두껍다"*(19.1)와 *"꼬리가 짧다"* 였지 저 삽화가 아니다.
#   → **상한과 꼬리 비율이 이 규격의 본체**이고, 하한은 '보이지도 않는 머리'만 거른다.
#   (AGENTS 「검사가 결함을 유도하던 자리」 — 지적받지 않은 삽화를 흔드는 규격은 규격이 아니다.)
ARROW_HEAD_MIN_PX = 8.0
# 출처: ch01 실측 중앙 12.8px · 지적 사례 19.1px 사이 방향 화살촉 길이 상한(px)
ARROW_HEAD_MAX_PX = 16.0
ARROW_HEAD_TARGET_PX = 15.5    # 2026-11-22 = 본문 글자 높이(FIGURE_TEXT_BODY_PX) — KS B ISO 129-1 「화살촉 길이 = 글자 높이」, 사용자 「변경해」
# 고른 값: 실측 삼각형 인상(폭≈길이)을 유지하는 방향 화살촉 폭/길이 하한
ARROW_WIDTH_RATIO_MIN = 0.7
# 고른 값: 실측 삼각형 인상(폭≈길이)을 유지하는 방향 화살촉 폭/길이 상한
ARROW_WIDTH_RATIO_MAX = 1.3
# ★★★ **치수 화살촉은 방향 화살촉보다 가늘다 — 폭 비는 아래 상수 옆 주석이 정본이다.**
#   대상은 `class='dim'`·`id='dim-…'` 로 **저자가 선언한** 그룹 안의 화살촉뿐이다 —
#   이름으로 추측하지 않는다(태깅이 없으면 규격이 안 걸리는 것은 치수선 자체와 같은 규약).
#   왜 갈랐나: 치수 화살촉은 *"여기까지"* 를 가리키는 표식이라 잉크가 적을수록 좋고,
#   방향 화살촉은 *"이쪽으로"* 라는 뜻을 실어야 해서 면적이 필요하다. 한 밴드로 묶으면
#   둘 중 하나는 반드시 어색해진다 — 그게 사용자가 두 번 짚은 그 느낌이었다.
# 치수 라벨과 자기 치수선 사이의 **글자 상자** 하한. 일반 라벨(0.5em)과 다른 이유는
# 아래 F1 주석이 정본이다 — 제도에서 치수 문자는 치수선에 바짝 붙는다.
# ★ 값이 작아 보이는 이유: 이 자는 **글자 상자**로 재는데 상자는 디센더 자리만큼 잉크보다
#   아래로 내려간다. `ℓ`·숫자처럼 디센더가 없는 글자는 상자 0.10em 이 **잉크로는 0.3em** 이다.
#   (잉크로 재는 자로 바꾸는 것이 옳지만 그건 F1 전체를 손대는 일이라 따로 판정받는다.)
DIM_LABEL_GAP_MIN_EM = 0.10
# 치수 라벨이 **세로 선 옆**에 붙을 때의 하한(글자 상자 기준).
# 문턱 근거(고른 값): 위 0.10em 은 상자가 디센더만큼 잉크보다 내려가 **잉크로 0.3em** 이 되는
#   세로 간격이다. 옆 간격은 상자 = 잉크라 0.10em 이 그대로 1.7px 로 보인다(2026-09-14 기계공작법
#   ch10 `fig-10-cooling-curves` 「응고 범위」, 사용자 *"보이는거 자체가 저리 여백이 짧으면 별론데"*).
#   그래서 옆 간격은 가로 라벨이 받는 **잉크 0.3em** 과 같게 둔다.
DIM_SIDE_LABEL_GAP_MIN_EM = 0.30
# ★★ 폭 비 — **0.60 으로 정착했다 (2026-08-13, 네 번의 판정을 거쳤다).**
#   ⑴ 1.00 → 0.80(지적한 자리만) ⑵ *"아직도 두껍다"* → 관례 3:1 근거로 **0.35**, 전 챕터
#   ⑶ *"좀 더 두껍게"* → *"원래로 돌려"* → 0.80 복구 ⑷ *"아 두껍긴 하다, 좀 줄여야"* → **0.60**
#   ★ 0.60 은 관례(0.33)와 원래 값(0.80) 사이에서 **사용자가 화면을 보고 고른 값**이다.
#   ★★ 값을 근거만 보고 되돌리지 말 것 — ⑵ 가 정확히 그 실패다. 관례는 종이·잉크의 자이고
#     이 자료는 화면이라, **관례는 출발점이고 판정은 눈이 한다.**
DIM_ARROW_WIDTH_RATIO_MIN = 0.50
# 고른 값: 사용자 화면 판정(0.60 정착) 기준 치수 화살촉 폭/길이 상한
DIM_ARROW_WIDTH_RATIO_MAX = 0.72
DIM_ARROW_WIDTH_RATIO_TARGET = 0.54    # 2026-11-22 꼭지각 30° (KS B ISO 129-1) — 사용자 「변경해」. 띠(0.50~0.72)는 그대로
# 고른 값: 화살촉 길이 대비 최소 꼬리 길이 배수(짧은 꼬리 0.5배 결함 방지)
ARROW_TAIL_MIN_RATIO = 1.5

# ★ 본문 대비 하한 (신설 2026-07-30). 사용자 지적이 두 방향으로 왔다:
#   2026-07-29 *"글자 크기가 좀 크다"* → 캡션을 라벨의 0.85배로 일괄 축소
#   2026-07-30 *"글자가 좀 작다 … 이후부터는 또 언급안할거야 반복되네 전반적으로"*
# **두 지적 다 맞다.** 어긋난 것은 위계가 아니라 **바닥**이었다.
# 실측(2026-07-30, 브라우저 getComputedStyle): 이론 본문 15.5px · 문제 본문 15px.
# 그런데 삽화 글자 규격의 하한은 13px이라, **삽화 라벨이 본문보다 작아도 규격을 통과**했다.
# ch01 실측 라벨 평균은 12.8~16.3px — 절반이 본문보다 작았다. '작게 느껴진다'가 아니라 작았다.
#
# 원칙: **삽화 라벨은 본문보다 작지 않다.** 캡션은 라벨의 0.85배이므로 15.5×0.85 ≈ 13.2 로
# 기존 하한 13과 어긋나지 않는다 — 두 규격이 동시에 성립하는 값으로 잡았다.
#
# 왜 에러가 아니라 경고인가: 하한을 올리면 ch02~05 삽화가 한꺼번에 규격 밖이 된다.
# 거기서 **에러를 내면 빌드가 통째로 멈춰 사용자가 검수를 못 한다.** 이관이 끝날 때까지
# 경고로 두어 빚을 보이게 하되(경고는 close 를 막는다) 진행은 막지 않는다.
# ★ 15.0 → 15.5 상향 (2026-07-30, 사용자 4회째 지적).
# 본문 실측이 **이론 15.5px · 문제 15px** 인데 하한을 15.0 으로 잡았더니, 라벨이 15.0~15.4 인
# 삽화가 '규격 통과'로 남았다 — 사용자는 그걸 계속 작다고 했다. 하한을 **본문 최대치**에 맞춘다.
# 하한은 '이 정도면 봐준다'가 아니라 '본문과 같은 크기'라는 뜻이어야 한다.
def _template_body_px():
    """뷰어 템플릿 `--fs-body` 의 px 값 — 산문 글자 크기의 정본(2026-11-24 사용자 「산문 텍스트 크기 체크」).

    무엇을 재나: 템플릿 `:root{--fs-body:15.5px}`. 읽지 못하면 예외를 낸다(15.5 를 조용히 박으면
    템플릿이 바뀐 날 상한·하한이 낡은 값으로 돈다). 못 보는 것: 문제 카드 본문(15px)처럼 다른 자리의 글자 크기.
    """
    m = re.search(r"--fs-body:\s*(\d+(?:\.\d+)?)px", assemble())
    if not m:
        raise RuntimeError("viewer.template.html 에서 --fs-body 를 못 읽었다")
    return float(m.group(1))


FIGURE_TEXT_BODY_PX = _template_body_px()

# ★ 본문 대비 상한 (신설 2026-11-24, 사용자 「삽화 내 주요 글자 크기가 산문의 일반크기보다 커야 할 이유가 없는데
#   가끔 뭔가 포인트 주는 애들이면 몰라도」). 위 하한과 한 쌍이다 — 삽화 라벨은 **본문과 같은 크기**(밴드 한 점).
#   실측(2026-11-24, 1440px 이론 탭): 산문 15.5px, 그림 주요 라벨 16.2~17.7px · 전 과목 그림 2453 중 2448 이 넘었다.
#   표지: 글자에 `data-emph='title'`(그림 제목)·`'point'`(독자 눈을 끌 한 글자) — 표지된 글자만 본문 ×1.2 까지.
#   표지가 남발되지 않게 한 그림에 3개까지만 받는다(셋을 넘으면 표지가 없는 것과 같다).
FIGURE_TEXT_MAX_TOL_PX = 0.1       # 넘음 판정 여유 — font-size 소수 둘째 자리 반올림(0.005 × 640/630)
FIGURE_TEXT_EMPH_RATIO = 1.2       # 표지된 글자의 상한 배율 (고른 값: 제목 > 라벨 위계가 서는 최소 격차 ≈ 3px)
FIGURE_TEXT_EMPH_MAX_COUNT = 3     # 고른 값: 제목 1 + 포인트 글자 2 — 그림 하나에 눈을 끌 자리가 셋을 넘으면 위계가 사라진다

# 캡션 판정 — `fix_figure_caption_tier.py` 와 **같은 규약**이어야 한다(갈리면 서로 다른 것을 잰다).
# 굵지 않고 한글 6음절 이상이면 캡션이다. 글자 수로만 재면 `0 K, -273.15°C` 가 캡션으로 잡힌다.
_HANGUL_RE = re.compile(r"[가-힣]")


_GLOSS_RE = re.compile(r"^\([A-Za-z][A-Za-z0-9 /·\-]*\)$")


def _is_caption_text(t):
    if str(t.get("weight", "")) == "700":
        return False                                   # 굵으면 제목이다
    body = (t.get("s", "") or "").strip()
    # ★ 원어 병기는 라벨의 **하위 단**이다 (신설 2026-07-30).
    # `경계` 아래 `(boundary)`, `주위` 아래 `(surroundings)` 처럼 괄호만으로 이루어진 라틴문자
    # 병기는 그 위 한글 용어를 보조하는 글자다 — 본문 크기를 강제하면 위계가 뒤집힌다.
    # 한글 음절 수로만 캡션을 판정하던 규칙의 구멍이었다(병기는 한글이 0음절이라 라벨로 잡혔다).
    # 범위를 좁게 잡는다: **괄호로 시작해 괄호로 끝나는 라틴문자 덩어리**만.
    if _GLOSS_RE.match(body):
        return True
    return len(_HANGUL_RE.findall(body)) >= 6


def _scaled_font_size(raw, parent):
    """`font-size` 한 값을 **부모 기준 SVG px** 로 푼다. 순수 함수.

    `%`·`em` 은 부모에 곱하고, 그 밖의 수치(`10`·`10px`)는 절대값이다. 못 읽으면 부모를 잇는다
    — 모르는 꼴을 0 이나 기본값으로 떨어뜨리면 **첨자가 통째로 규격 밖으로 잡힌다.**
    """
    if not raw:
        return parent
    raw = raw.strip()
    m = re.fullmatch(r"(-?\d+(?:\.\d+)?)\s*(%|em|rem|px|pt)?", raw)
    if not m:
        return parent
    value = float(m.group(1))
    unit = m.group(2)
    if unit == "%":
        return parent * value / 100.0
    if unit in ("em", "rem"):
        return parent * value
    if unit == "pt":
        return value * 4.0 / 3.0
    return value


def text_runs(t):
    """`<text>` 하나를 **글자 조각**으로 편다 — 조각마다 자기 실효 SVG font-size 를 단다.

    순수 함수 — 테스트가 직접 부른다. 돌려주는 각 조각은
    `s`(보이는 글자) · `fs`(실효 SVG px) · `depth`(0 이면 `<text>` 직속, 1 이상이면 tspan 안) ·
    `dy`(그 조각을 감싼 tspan 들의 **자기 dy 합**) · `own_dy`(가장 안쪽 tspan 의 dy).

    ★ **열린 날 2026-08-13 — 첨자 크기를 아무도 재지 않고 있었다.**
      사용자: *"1장 13 여기 아래첨자 글자가 좀 뭉개지는 느낌이네."* 실측이 그대로였다 —
      `fig-q13-piston-spring-fbd` 는 viewBox 폭 380 이라 화면 배율이 612/380 = 1.61 이고,
      부모 `<text font-size='10'>` 은 실효 16.1px 로 규격(13~19)을 **통과**하는데
      `font-size='78%'` 첨자는 7.8 SVG px → 실효 **12.6px** 로 하한 미만이었다.
      `check_svg` 는 *"아래/위첨자는 tspan 의 상대 크기로 처리되므로 부모 text 만 검사한다"* 고
      주석에 적어 두고 정말로 부모만 쟀다 — **빠뜨림이 아니라 빠뜨려도 통과되는 구조**다(규칙 7⑷).
      자를 넓혀 첨자도 같은 눈금(화면 실효 px)으로 재게 한다.

    `run_width` 와 **같은 토큰 순회**를 쓴다(둘이 갈라지면 폭과 크기가 다른 것을 잰다).
    """
    runs = []
    fs = float(t.get("fs") or 12.0)
    stack = []
    cur_fs, cur_dy, own_dy = fs, 0.0, 0.0
    for m in re.finditer(r"<[^>]+>|[^<]+", t.get("raw", "") or ""):
        token = m.group(0)
        if not token.startswith("<"):
            plain = (token.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">"))
            if plain.strip():
                runs.append({"s": plain, "fs": cur_fs, "depth": len(stack),
                             "dy": cur_dy, "own_dy": own_dy})
        elif token.startswith("</"):
            if stack:
                cur_fs, cur_dy, own_dy = stack.pop()
        elif not token.endswith("/>"):
            stack.append((cur_fs, cur_dy, own_dy))
            cur_fs = _scaled_font_size(_attr(token, "font-size"), cur_fs)
            try:
                own_dy = float(_attr(token, "dy", "0") or 0.0)
            except ValueError:
                own_dy = 0.0
            cur_dy += own_dy
    return runs


# ★ 첨자 하한 — **본문 하한과 따로 두되, 실측해 보니 거의 같은 값이 나왔다** (신설 2026-08-13).
#
# 물음은 둘이었다. ⓐ 첨자에 본문 하한 13px 을 그대로 씌워도 되나 ⓑ 아니면 첨자용 눈금을
# 따로 둬야 하나. **분포를 먼저 봤다**(전 챕터 tspan 조각 **347**개 · tspan 을 가진 삽화 **94**개):
#
#     하한 후보   걸리는 조각 / 삽화        비고
#     12.09px       15 / 3      = 15.5 × 0.78. 본문 바짜리 라벨의 78% 첨자
#     12.6px        70 / 27
#     12.7px        81 / 30
#     12.9px        91 / 34
#     13.0px        93 / 36     = 본문 하한 그대로
#
# ★ 판정 ⓐ — **따로 두어 아끼는 것이 삽화 3개뿐이다.** 12.9 와 13.0 의 차이가 조각 2개·삽화
#   2개라, *"첨자니까 더 작아도 된다"* 는 별도 눈금을 만들 값어치가 없다. 느슨한 쪽(12.09)은
#   사용자가 *"뭉개진다"* 고 지적한 `fig-q13-piston-spring-fbd` 의 **12.6px 을 통과시킨다** —
#   지적을 재현하지 못하는 하한은 하한이 아니다.
# ★ 판정 ⓑ — 그래도 **상수는 따로 둔다.** 값이 우연히 가까운 것이지 같은 근거가 아니기 때문이다.
#   본문 하한 13.0 은 *읽히는 최소 크기*이고, 이 값은 **두 기존 바를 곱해서 나온다**:
#       본문 바 `FIGURE_TEXT_BODY_PX` 15.5  ×  이 리포가 삽화 첨자에 쓰는 비율 0.83
#       (`SUPERSCRIPT_RATIO`, 산문 <sup> 실측에서 온 값) = **12.87 → 12.9**
#   즉 *"본문 크기의 라벨이 제 비율의 첨자를 달았을 때 나오는 크기"* 다.
#   ★ 상수를 곱셈식으로 **쓰지 않고** 숫자로 박는다 — `SUPERSCRIPT_RATIO` 는 조판용이라
#     누가 바꾸면 이 자가 조용히 느슨해진다(자를 남의 상수에 매달지 않는다).
#
# ★★ **처방은 라벨 확대가 아니라 비율 상향이다.** 걸린 91 조각의 대부분은 부모 라벨이 규격
#   안(13~19)인데 78% 가 작아서 걸린다 — 78 → 83% 로 올리면 12.2~12.7 이 13.0~13.5 로 올라온다.
#   그러고도 남는 것은 **부모가 본문 바 15.5 미만인 삽화**뿐이고, 그건 이미 `FIGURE_TEXT_BODY_PX`
#   가 따로 신고하는 결함이다. 두 자가 같은 곳을 가리키므로 규격끼리 안 부딪힌다.
# ★ 그래서 **경고로 연다.** 34개 삽화를 한꺼번에 error 로 박으면 데이터를 쥔 세션의 빌드가
#   멈춘다(`MIDDOT_STRICT_CHAPTERS` 실사고와 같은 부류). 승격은 과목별·챕터별
#   (`data/<과목>/index.json` 의 `strictChapters.subtext_scale`)이고, 경고는 `close_report` 가
#   close 를 막으므로 묻히지 않는다.
FIGURE_SUBTEXT_MIN_PX = 12.9

# ★ **소문자 밑의 숫자 첨자는 따로 잰다** (사용자 판정 2026-09-11).
#   σ·τ·x 는 x-height 글자이고 숫자는 대문자 높이라, 같은 0.83 비율이어도 숫자가 커 보인다
#   (지적: 응고 ch11 `σx1` 의 `1`). 비율과 하한 둘 다 사용자 승인 값이다.
#   ☐ 윗첨자(dy<0, `m²` 류)는 안 본다 — 판정이 아래첨자에만 내려졌다.
DIGIT_UNDER_LOWER_RATIO = 0.70              # 승인 2026-09-11 — 밑글자(소문자) 크기의 70%
FIGURE_SUBTEXT_LOWER_BASE_MIN_PX = 10.5     # 승인 2026-09-11 — 뷰어 산문 `--script-floor` 와 같은 값
DIGIT_UNDER_LOWER_TOL = 1.03                # 퍼센트를 소수 한 자리로 올려 적을 때의 여유(1% 안쪽) + 여분


def script_runs(t):
    """`<text>` 하나를 조각으로 펴고 조각마다 **앞 글자**와 **기준선에서 내려간 거리**를 단다.

    순수 함수. `text_runs` 와 달리 dy 를 SVG 규칙대로 **누적**한다 — 닫힌 tspan 의 dy 도 뒤 글자를
    옮긴다(`σ<tspan dy>x</tspan><tspan>1</tspan>` 의 `1` 은 dy 가 없어도 아래첨자다).
    단, 새 줄 시작(`<tspan x='…' dy='…'>` 또는 `y='…'`)은 기준선 누적을 0 으로 초기화한다.
    조각: `s` · `fs` · `depth` · `shift`(양수면 기준선 아래) · `prev`(바로 앞 글자) · `prev_fs`.
    """
    runs = []
    cur_fs = float(t.get("fs") or 12.0)
    stack = []
    shift, prev, prev_fs = 0.0, "", cur_fs
    for m in re.finditer(r"<[^>]+>|[^<]+", t.get("raw", "") or ""):
        token = m.group(0)
        if not token.startswith("<"):
            plain = (token.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">"))
            if plain.strip():
                runs.append({"s": plain, "fs": cur_fs, "depth": len(stack), "shift": shift,
                             "prev": prev, "prev_fs": prev_fs})
                prev, prev_fs = plain.rstrip()[-1], cur_fs
        elif token.startswith("</"):
            if stack:
                cur_fs = stack.pop()
        elif not token.endswith("/>"):
            stack.append(cur_fs)
            cur_fs = _scaled_font_size(_attr(token, "font-size"), cur_fs)
            if _attr(token, "x") is not None or _attr(token, "y") is not None:
                shift = 0.0
            else:
                try:
                    shift += float(_attr(token, "dy", "0") or 0.0)
                except ValueError:
                    pass
    return runs


UPPER_SUBSCRIPT_MIN_SHIFT_RATIO = 0.22      # 소문자 밑 대문자 아래첨자(σ_T · ε_T · σ_Y) 최소 하강 비율
_MIXED_UNICODE_SUP_RE = re.compile(r"[ⁿⁱ]")
_UNRESET_HANGUL_RE = re.compile(r"[가-힣]")


def digit_under_lower(run, include_upper=True):
    """소문자 바로 뒤에 붙은 **숫자 또는 (include_upper 시) 대문자 아래첨자**인가."""
    s = run["s"].strip()
    is_target = s.isdigit() or (include_upper and len(s) > 0 and s[0].isupper() and s.isalnum() and len(s) <= 4)
    return (run["depth"] >= 1 and run["shift"] > 0 and s.isascii() and is_target
            and bool(run["prev"]) and unicodedata.category(run["prev"]) == "Ll")


def digit_subscript_target(prev_fs, scale):
    """그 첨자가 가져야 할 SVG font-size — 비율과 하한 중 큰 쪽."""
    return max(DIGIT_UNDER_LOWER_RATIO * prev_fs, FIGURE_SUBTEXT_LOWER_BASE_MIN_PX / scale)


def digit_subscript_ratio_issues(fig_id, view_width, texts, include_upper=True):
    """소문자 밑 숫자·대문자 아래첨자의 비율(≤0.70배)·하강(대문자 ≥0.22배) 및 `<tspan>` 옆 유니코드 위첨자 혼용. 순수 함수."""
    if not view_width:
        return []
    scale = FIGURE_RENDER_WIDTH / view_width
    found_size = []
    found_shift = []
    found_unisup = []
    for t in texts:
        raw = t.get("raw", "") or ""
        if include_upper and "<tspan" in raw and _MIXED_UNICODE_SUP_RE.search(t.get("s", "") or ""):
            found_unisup.append((t.get("s") or "").strip()[:36])
        for run in script_runs(t):
            if not digit_under_lower(run, include_upper=include_upper):
                continue
            s_tok = run["s"].strip()
            want = digit_subscript_target(run["prev_fs"], scale)
            if run["fs"] > want * DIGIT_UNDER_LOWER_TOL:
                found_size.append(run["prev"] + s_tok
                                  + "(" + format(run["fs"] / run["prev_fs"], ".2f") + "배)")
            if include_upper and s_tok[0].isupper() and run["shift"] < UPPER_SUBSCRIPT_MIN_SHIFT_RATIO * run["prev_fs"]:
                found_shift.append(run["prev"] + s_tok
                                   + "(dy=" + format(run["shift"] / run["prev_fs"], ".2f") + "em)")
    out = []
    if found_size:
        out.append(fig_id + ": 소문자 밑 숫자·대문자 첨자가 크다 — 밑글자의 " + format(DIGIT_UNDER_LOWER_RATIO, ".2f")
                   + "배(하한 " + format(FIGURE_SUBTEXT_LOWER_BASE_MIN_PX, ".1f") + "px)여야 한다 · "
                   + str(len(found_size)) + "곳: " + ", ".join(found_size[:6]) + (" 외" if len(found_size) > 6 else "")
                   + " · 처방 `python tools/fix_digit_subscript.py --apply`")
    if found_shift:
        out.append(fig_id + ": 소문자 밑 대문자 아래첨자 하강량 부족 — `shift >= "
                   + format(UPPER_SUBSCRIPT_MIN_SHIFT_RATIO, ".2f") + " * prev_fs` 여야 한다 · "
                   + str(len(found_shift)) + "곳: " + ", ".join(found_shift[:6])
                   + (" 외" if len(found_shift) > 6 else ""))
    if found_unisup:
        out.append(fig_id + ": `<tspan>` 첨자 옆에 유니코드 위첨자(`ⁿ`/`ⁱ`) 혼용 — 정식 위첨자 `<tspan>` 으로 통일할 것 · "
                   + str(len(found_unisup)) + "곳: " + ", ".join(repr(x) for x in found_unisup[:4]))
    return out


def unreset_tspan_dy_issues(fig_id, texts):
    """누적 `<tspan dy='…'>` 기준선 미복귀(계단 추락) 검출. 순수 함수 — 테스트가 직접 부른다.

    재는 것: `script_runs(t)` 누적 `shift` 가 `|shift| >= 1.0` 인 상태에서 첨자 밖 일반 본문(`depth == 0`)·
      원래 크기 런(`fs >= 0.95 * parent_fs`)·등호(`=`)·한글 조각이 이어지면 앞선 `dy` 가 복귀되지 않은 결함으로 신고한다.
    못 보는 것: 새 줄(`<tspan x='…' dy='…'>`)은 줄바꿈이라 기준선 누적을 0 으로 본다.
    """
    found = []
    for t in texts:
        parent_fs = float(t.get("fs") or 12.0)
        for run in script_runs(t):
            if abs(run["shift"]) < 1.0:
                continue
            s_txt = run["s"]
            is_normal = (
                run["depth"] == 0
                or run["fs"] >= parent_fs * 0.95
                or "=" in s_txt
                or bool(_UNRESET_HANGUL_RE.search(s_txt))
            )
            if is_normal:
                found.append(
                    repr(s_txt.strip()[:28]) + "(shift=%+.1f)" % run["shift"]
                )
    if not found:
        return []
    return [fig_id + ": [unreset-tspan-dy] `<tspan dy>` 기준선 미복귀(계단 추락) — 첨자 뒤 음수 `dy` 로 기준선을 되돌릴 것 · "
            + str(len(found)) + "곳: " + ", ".join(found[:6]) + (" 외" if len(found) > 6 else "")]


def unreset_tspan_dy_hits(fig_id, svg):
    """SVG 한 장의 기준선 미복귀 검사(`…_hits` 규약)."""
    return unreset_tspan_dy_issues(fig_id, _svg_texts(svg or ""))


def _view_width(svg):
    head = svg[svg.find("<svg"):svg.find(">") + 1] if "<svg" in svg else ""
    vb = _attr(head, "viewBox")
    try:
        return float(vb.split()[2]) if vb else None
    except (IndexError, ValueError):
        return None


def digit_subscript_ratio_hits(fig_id, svg, include_upper=True):
    """SVG 한 장. `check_content` 의 삽화 순회가 부른다(`…_hits` 규약)."""
    vw = _view_width(svg or "")
    return digit_subscript_ratio_issues(fig_id, vw, _svg_texts(svg), include_upper=include_upper) if vw else []


# ★ 삽화 라벨의 **날것 첨자** — `σx1`·`τx1y1`·`σmax` 처럼 밑글자 뒤에 첨자를 그냥 이어 쓴 자리
#   (열린 날 2026-09-25 · 응고 ch11 APPSOLIDS11-SUBSCRIPT, 사용자 「몇 번을 지적해야 … 타우 다음에
#   x1y1 는 소문자잖아 왜 아래첨자로 안 하는데」). 규격 `docs/삽화-규격.md` 「아래첨자는 `<tspan dy>`」는
#   2026-07 부터 있었는데 재는 자가 `P_atm`(밑줄) 꼴만 봐서 밑줄 없는 날것은 전부 통과했다.
#   재는 것: 기준선(shift ≤ 0)에 놓인 글자 조각 안에서 응력·변형률 기호(σ τ ε γ) 바로 뒤에
#     축 첨자(x·y·z, 뒤에 숫자 하나 가능, 최대 둘) · 숫자 한두 자리 · max·min·avg·eq·allow·ult 가
#     붙고 그 뒤에 영숫자가 더 없는 자리. 유니코드 첨자 숫자(`x₁y₁`)도 같은 부류로 본다.
#   못 보는 것: 라틴 밑글자(`Vin`·`Pgas` — `mg`·`PV` 곱과 못 가른다) · ρgh·ωt 같은 곱(그래서 밑글자를
#     넷으로 좁혔다) · `<tspan>` 안에 `x1` 을 한 덩어리로 넣은 자리(C47-b 의 사각지대와 같다).
#   처방 `python tools/fix_flat_subscript.py --apply` — 등폭(수식 줄) 글자는 안 고치고 사람 몫으로 낸다.
FLAT_SUBSCRIPT_RE = re.compile(
    r"(?<![A-Za-z0-9α-ωΑ-Ω])([στεγ])((?:[xyz][0-9₀-₉]?){1,2}|[0-9]{1,2}|max|min|avg|eq|allow|ult)"
    r"(?![A-Za-z0-9])")


def flat_subscript_issues(fig_id, texts):
    """기준선 글자 조각에 날것 첨자가 있는 자리. 순수 함수 — 테스트가 직접 부른다."""
    found = []
    for t in texts:
        for run in script_runs(t):
            if run["shift"] > 0:
                continue
            for m in FLAT_SUBSCRIPT_RE.finditer(run["s"]):
                found.append(m.group(0) + ("(수식 줄)" if t.get("mono") else ""))
    if not found:
        return []
    return [fig_id + ": 라벨 첨자가 날것이다 — 밑글자 뒤 첨자는 `<tspan dy>` 로 내린다 · "
            + str(len(found)) + "곳: " + ", ".join(found[:6]) + (" 외" if len(found) > 6 else "")
            + " · 처방 `python tools/fix_flat_subscript.py --apply`(수식 줄은 생성기로 다시 찍는다)"]


def flat_subscript_hits(fig_id, svg):
    """SVG 한 장. `check_content` 의 삽화 순회가 부른다(`…_hits` 규약)."""
    return flat_subscript_issues(fig_id, _svg_texts(svg or ""))


# 곁 상자 폭 (640 − 여백 22)/2 = 309 에서 상자 테두리·패딩 10 을 뺀 SVG 폭 — 2026-12-03 브라우저 실측(1400px 창, 본문 칸 640).
SIDE_FIGURE_CAP_PX = 299.0


def side_figure_render_width(view_width):
    """곁에 띄운 SVG(.fig-text-pair)가 화면에서 실제로 그려지는 폭(px). 순수 함수.

    무엇을 재나: 뷰어 규칙 min(본문 50 % = SIDE_FIGURE_CAP_PX, viewBox 폭) — 배율 1.0 폭까지만 넓힌다(style.css `--side-w`).
    문턱과 근거: SIDE_FIGURE_CAP_PX 는 데스크톱(최대 본문 칸)에서 곁 상자 폭을 브라우저로 잰 값 — 칸이 더 좁은 창은 이보다 작다.
    못 보는 것: 어느 그림이 곁에 놓이는지(뒤 단락 조건이라 뷰어 JS 가 정한다) · 뷰어가 좁히는 viewBox(내용 둘레 12) · 상자 테두리·여백.
    """
    if not view_width:
        return SIDE_FIGURE_CAP_PX
    return min(SIDE_FIGURE_CAP_PX, float(view_width))


# 뷰어 textPara 의 글 분량 문턱(widgets.js LECFIG_PULL_CHARS) — 두 곳이 같은 값이어야 곁 판정이 갈리지 않는다.
SIDE_PAIR_TEXT_CHARS = 420
# 뷰어 fitFigEqPairs 가 곁 그림의 가장 작은 글자가 이 px 밑이면 짝을 풀고 위아래로 되돌린다(cards.js 의 12) — 같은 값.
SIDE_UNPAIR_TEXT_PX = 12.0
_SIDE_VB_RE = re.compile(r"""viewBox=['"]\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)""")
_SIDE_BLOCK_LINE_RE = re.compile(r"^\s*(:::|\||!\[|#|\$\$|\\\[)")
_SIDE_MATH_ONLY_RE = re.compile(r"^\s*\\\((?:(?!\\\)).)*\\\)\s*$")
_SIDE_INLINE_MATH_RE = re.compile(r"\\\((?:(?!\\\)).)*\\\)")


def side_pair_svg_ids(diagrams, paragraphs):
    """이론 절에서 글 곁에 띄워질(.fig-text-pair) SVG 삽화 id 집합. 순수 함수.

    무엇을 재나: 뷰어 renderTheoryBody 의 textFig · textPara 짝 조건 — 한 단락 뒤에 SVG 하나만 있고(짚어 보기 · 움직임 · 영상 · 위젯 없음),
      viewBox 가로/세로 < 3, 바로 뒤 단락이 머리말 한 줄 · 블록(:::, 표, 그림, 제목, 식 블록) · 식 한 줄이 아니고 식을 4자로 센 글이
      SIDE_PAIR_TEXT_CHARS 이하, 그 뒤 단락에 다른 삽화가 없다. afterParagraph 는 resolve_anchor_text 로 채운 값을 쓴다.
    못 보는 것: 유도 카드 끼움(derivAt) · 교재 그림 끌어오기(claimed) · 실행 중 짝 풀림(fig-eq-unpaired — 곁이 비거나 글자가 12px 밑) —
      그런 그림은 실제로는 본문 폭으로 그려져 이 판정보다 크게 보인다(글자 상한 쪽은 못 잡는다).
    """
    by = {}
    for dg in diagrams or []:
        a = dg.get("afterParagraph")
        if isinstance(a, int) and 1 <= a <= len(paragraphs):
            by.setdefault(a, []).append(dg)
    out = set()
    for a, lst in by.items():
        if len(lst) != 1 or a >= len(paragraphs) or (a + 1) in by:
            continue
        d = lst[0]
        if d.get("spotlight") or d.get("motion") or d.get("video") or d.get("widget") or d.get("image") or d.get("panels"):
            continue
        m = _SIDE_VB_RE.search(str(d.get("svg") or ""))
        if not m or float(m.group(2)) <= 0 or float(m.group(1)) / float(m.group(2)) >= 3:
            continue
        ls = [l for l in str(paragraphs[a]).split("\n") if l.strip()]
        if not ls or (len(ls) == 1 and re.match(r"^\s*\*\*[^*]+\*\*\s*$", ls[0])):
            continue
        if any(_SIDE_BLOCK_LINE_RE.match(l) or _SIDE_MATH_ONLY_RE.match(l) for l in ls):
            continue
        if len(_SIDE_INLINE_MATH_RE.sub("xxxx", " ".join(ls))) > SIDE_PAIR_TEXT_CHARS:
            continue
        out.add(str(d.get("id") or ""))
    return out


def figure_text_scale_issues(fig_id, view_width, texts, render_width=None):
    """화면 실효 크기가 규격 밖인 글자를 신고한다. 순수 함수 — 테스트가 직접 부른다.

    render_width: 그림이 실제로 그려지는 폭. 비우면 본문 폭(FIGURE_RENDER_WIDTH) — 곁 그림은 `side_figure_render_width` 를 넘긴다.
    """
    out = []
    if not view_width:
        return out
    width = FIGURE_RENDER_WIDTH if render_width is None else render_width
    lo = FIGURE_TEXT_MIN_PX * view_width / width
    hi = FIGURE_TEXT_MAX_PX * view_width / width
    for t in texts:
        eff = t["fs"] * width / view_width
        if eff < FIGURE_TEXT_MIN_PX or eff > FIGURE_TEXT_MAX_PX:
            out.append(
                fig_id + ": 글자 화면 실효 " + format(eff, ".1f") + "px — 규격 13~19px"
                + " (viewBox 폭 " + format(view_width, ".0f") + "이면 font-size "
                + format(lo, ".1f") + "~" + format(hi, ".1f") + ") — " + repr(t["s"][:20]))
    return out


def figure_text_max_issues(fig_id, view_width, texts, body_px=None, render_width=None):
    """삽화 글자가 산문 본문보다 크게 그려지는 자리. 순수 함수 — 테스트가 직접 부른다.

    무엇을 재나: 화면 px = font-size × 렌더 폭 / viewBox 폭 이 본문 px(`--fs-body`)를 넘는 `<text>`.
    예외: `data-emph='title'|'point'` 로 표지된 글자만 본문 × 1.2 까지(표지는 한 그림에 3개까지).
    못 보는 것: `<tspan font-size='%'>` 상대 크기(부모 글자가 잰다) · 문제 카드의 실제 렌더 폭(556~564 — 이론 폭 630 으로 잰다).
    """
    if not view_width:
        return []
    body = FIGURE_TEXT_BODY_PX if body_px is None else body_px
    width = FIGURE_RENDER_WIDTH if render_width is None else render_width
    cap = body + FIGURE_TEXT_MAX_TOL_PX
    emph_cap = body * FIGURE_TEXT_EMPH_RATIO + FIGURE_TEXT_MAX_TOL_PX
    over, marked = [], 0
    for t in texts:
        eff = t["fs"] * width / view_width
        # 기존 절대 상한(FIGURE_TEXT_MAX_PX 19)을 넘는 글자는 `figure_text_scale_issues` 가 이미 신고한다 — 같은 글자를
        # 두 검사가 이중으로 신고하지 않게 이 검사는 본문 초과 ~ 19 구간만 맡는다. 19 상한은 걷지 않는다(보류 장의 안전망).
        if eff > FIGURE_TEXT_MAX_PX:
            continue
        if t.get("emph"):
            marked += 1
            if eff > emph_cap:
                over.append((eff, t["s"], "표지 상한 " + format(emph_cap, ".1f")))
        elif eff > cap:
            over.append((eff, t["s"], ""))
    out = []
    if over:
        worst = max(over)
        need = body * view_width / width
        out.append(
            fig_id + ": [figure-text-max] 삽화 글자가 산문 본문 " + format(body, "g") + "px 보다 크다 — 최대 "
            + format(worst[0], ".1f") + "px (" + repr(worst[1][:16]) + ") 외 " + str(len(over) - 1) + "곳 · viewBox 폭 "
            + format(view_width, ".0f") + "이면 라벨 font-size " + format(need, ".2f") + " 이하 · "
            "포인트 글자만 data-emph='title|point' 로 표지(본문×" + format(FIGURE_TEXT_EMPH_RATIO, "g") + "까지) · "
            "처방 `python tools/fix_figure_text_scale.py --cap --subject=<과목> --apply`")
    if marked > FIGURE_TEXT_EMPH_MAX_COUNT:
        out.append(fig_id + ": [figure-text-max] data-emph 표지가 " + str(marked) + "개 — 한 그림에 "
                   + str(FIGURE_TEXT_EMPH_MAX_COUNT) + "개까지(남발하면 예외가 규칙이 된다)")
    return out


def _effective_render_width(svg, view_width, *, side=False):
    """SVG 의 실제 화면 렌더 폭(px). `<svg data-compact='1'>` 선언이 있으면 viewBox 폭을 넘겨 확대하지 않는다(2026-12-07)."""
    if not view_width:
        return SIDE_FIGURE_CAP_PX if side else None
    head = svg[svg.find("<svg"):svg.find(">") + 1] if svg and "<svg" in svg else ""
    if (_attr(head, "data-compact") or "").strip() == "1":
        cap = SIDE_FIGURE_CAP_PX if side else FIGURE_RENDER_WIDTH
        return min(cap, float(view_width))
    return side_figure_render_width(view_width) if side else None


def figure_text_max_hits(fig_id, svg):
    """SVG 한 장. `check_content` 의 삽화 순회가 부른다(`…_hits` 규약). 판정은 위 함수 하나뿐이다."""
    vw = _view_width(svg or "")
    return figure_text_max_issues(fig_id, vw, _svg_texts(svg or ""),
                                  render_width=_effective_render_width(svg or "", vw)) if vw else []


def figure_subtext_scale_issues(fig_id, view_width, texts, render_width=None):
    """`<tspan>` 첨자의 화면 실효 크기를 잰다. 순수 함수 — 테스트가 직접 부른다.

    부모 `<text>` 는 `figure_text_scale_issues` 가 이미 본다. 여기는 **그 자가 못 보던 자리** —
    `font-size='78%'` 처럼 부모에 상대적인 크기라 부모가 규격을 통과해도 첨자는 뭉개질 수 있다.
    상한은 두지 않는다: 첨자가 부모보다 커지는 일은 데이터에 없고, 커진다면 그건 첨자가 아니라
    부모 크기 문제라 위 검사가 잡는다.
    """
    if not view_width:
        return []
    width = FIGURE_RENDER_WIDTH if render_width is None else render_width
    scale = width / view_width
    # ★ **같은 크기의 첨자는 한 줄로 묶는다.** 한 삽화가 같은 비율을 열 번 쓰면 고칠 자리는
    #   하나인데 신고가 열 줄이 된다 — 빌드가 도는 자리마다 그만큼이 문맥에 다시 실린다
    #   (실행 규율 12: 비싼 것은 왕복 수가 아니라 출력의 크기다). 실측 91 조각 → 40 줄.
    groups = {}
    for t in texts:
        for run in script_runs(t):
            if run["depth"] == 0:
                continue                       # 부모 <text> 몫은 위 검사가 본다
            floor = (FIGURE_SUBTEXT_LOWER_BASE_MIN_PX if digit_under_lower(run)
                     else FIGURE_SUBTEXT_MIN_PX)
            if run["fs"] * scale < floor:
                groups.setdefault((round(run["fs"], 4), floor), []).append(run["s"].strip()[:20])
    out = []
    for fs, floor in sorted(groups):
        labels = sorted(set(groups[(fs, floor)]))
        need = floor / scale
        # ★ 소수 **두 자리**로 찍는다 — 첨자 크기는 부모 × 비율이라 값이 하한에 0.05px 차이로
        #   붙는 경우가 실제로 나온다(실측 3건). 한 자리로 찍으면 *"12.9px — 하한 12.9px"* 처럼
        #   **검사가 고장 난 것처럼 읽힌다.**
        out.append(
            fig_id + ": 첨자 화면 실효 " + format(fs * scale, ".2f") + "px — 하한 "
            + format(floor, ".2f") + "px"
            + " (viewBox 폭 " + format(view_width, ".0f") + "이면 font-size "
            + format(need, ".2f") + " 이상, 지금 " + format(fs, ".2f") + ")"
            + " — " + str(len(groups[(fs, floor)])) + "곳: " + ", ".join(repr(s) for s in labels[:6])
            + (" 외" if len(labels) > 6 else ""))
    return out


def figure_subtext_scale_hits(fig_id, svg):
    """SVG 한 장의 첨자 크기 위반. `check_content` 의 삽화 순회가 부른다(`…_hits` 규약).

    판정은 위 `figure_subtext_scale_issues` 하나뿐이다 — 여기서 다시 재면 자가 둘로 갈라진다.
    """
    head = svg[svg.find("<svg"):svg.find(">") + 1] if "<svg" in svg else ""
    vb = _attr(head, "viewBox")
    if not vb:
        return []                        # viewBox 없음은 `check_svg` 가 이미 신고한다
    try:
        view_width = float(vb.split()[2])
    except (IndexError, ValueError):
        return []
    return figure_subtext_scale_issues(fig_id, view_width, _svg_texts(svg),
                                       render_width=_effective_render_width(svg, view_width))


# 뷰어가 삽화를 그리는 폭 — 화면 실효 크기를 재는 분모다(`figure_text_scale_issues` 와 같은 값).
VIEWER_FIGURE_WIDTH = 612.0
# 글자와 viewBox 가장자리 사이의 최소 여유(화면 실효 px). 치수 간격 4px 과 같은 눈금을 쓴다.
FIGURE_EDGE_MARGIN_PX = 4.0


def balance_issue(fig_id, svg, out):
    """세로 균형(위 여백 == 아래 여백)을 **빌드 게이트로** 잰다 (승격 2026-09-08).

    ★★ **부르는 자리가 `check_svg` 가 아니다.** `check_svg` 는 **조각**에도 불린다 —
      생성기 자체 검사가 치수선 한 벌을 임의의 캔버스에 얹어 부르고, 슬라이드·동작
      프레임도 그 길로 온다. 조각을 감싼 캔버스의 여백은 **저자가 정한 것이 아니므로**
      균형을 물을 대상이 아니다(실측: 게이트를 `check_svg` 안에 두자 생성기 자체 검사
      셋이 곧바로 빨강이 됐다 — 그 셋은 그림이 아니라 **시험용 판**이다).
      → **저장된 삽화를 훑는 자리**(`checks_content` 의 `_iter_diagrams` 순회)에서만 부른다.
        균형은 「저자가 판을 어떻게 잡았나」의 판정이고, 그 판은 저장된 삽화에만 있다.

    ★★ **왜 승격하나.** 이 판정은 그동안 감사(`audit_figure_balance.py`)에만 있었고,
      감사는 사람이 부를 때만 돈다 — 그래서 이탈이 **253건**까지 쌓였다(788삽화 중 32%).
      한 번 다 고친 지금이 게이트를 세울 자리다. 안 세우면 다음 삽화부터 다시 쌓인다
      (AGENTS 「close 의 정의」 — 데이터를 고치는 것은 인스턴스를 지우는 것이지 close 가
      아니다).
    ★ **자를 새로 만들지 않는다** — 감사와 같은 `_content_extent`·`BALANCE_TOL_PX` 를
      그대로 쓴다. 같은 것을 두 곳에서 재면 반드시 갈라지고, 그러면 「감사는 초록인데
      빌드가 빨강」이 된다.
    ☐ **콘텐츠가 판 밖으로 나간 삽화는 여기서 함께 걸린다** — 여백이 음수면 차이도 커진다.
      처방은 다르다(판을 다시 잡는 일이지 배분이 아니다). 그래서 문구에 실제 값을 적는다.

    ☒☒ **슬라이드 프레임(`[단계 N]`)은 안 본다 — 빚이 아니라 닫힌 판정이다** (2026-09-08).
      게이트를 켜자 프레임에서 10장·72건이 떴고 처음에는 «아무도 안 보던 자리» 로 적었다.
      그런데 프레임이 무엇인지 다시 재니(`slide_step_figures`) **같은 SVG 에서 몇 묶음을
      숨긴 것**이라 **viewBox 가 구조상 하나다.** 그러면 프레임마다 균형을 맞추는 것은
      ⑴ 판이 하나뿐이라 **불가능**하고 ⑵ 가능하더라도 **단계를 넘길 때 그림이 튀므로
      틀린 목표**다. 슬라이드의 판은 모든 단계가 함께 쓰는 하나이고, 그 하나를 재는 것이
      옳다 — 그래서 프레임은 건너뛰고 **저장된 SVG**(전부 켠 상태)를 잰다.
      ☞ 진짜 구멍은 다른 데 있었다: **슬라이드 카드의 그림 자체가 어느 순회에도 없었다**
        (`_iter_diagrams` 는 `diagrams[]` 만 훑는다). 그쪽은 `checks_content` 에서 따로
        불러 닫았다.
    """
    if fig_id.endswith("]"):
        return
    try:
        from audit_figure_balance import BALANCE_TOL_PX, _content_extent, _viewbox
    except Exception:                                           # noqa: BLE001
        return                       # 감사 모듈을 못 부르면 조용히 넘긴다(빌드를 죽이지 않는다)
    vb = _viewbox(svg)
    if not vb or len(vb) != 4:
        return
    vx, vy, vw, vh = vb
    top, bottom = _content_extent(svg, vb)
    if top is None:
        return
    pad_top, pad_bottom = top - vy, (vy + vh) - bottom
    if abs(pad_bottom - pad_top) <= BALANCE_TOL_PX:
        return
    out.append(fig_id + ": 세로 균형 — 위 %.1f / 아래 %.1f (허용 %g)"
               % (pad_top, pad_bottom, BALANCE_TOL_PX)
               + " — `python tools/fix_figure_vertical_balance.py --apply` 로 맞출 것")


def check_svg(fig_id, svg, errors=None, warnings=None, *, layout_strict=False, numeric_labels=None,
              halo_gap_strict=False, clearance_strict=False, side=False, strict=False,
              curve_waiver=None):
    _return_errors = errors is None and warnings is None
    if errors is None:
        errors = []
    if warnings is None:
        warnings = []
    if strict:
        layout_strict = True
        halo_gap_strict = True
        clearance_strict = True
    out = errors if fig_id not in PENDING_FIG_FIXES else warnings
    # XML 로 안 읽히는 svg — 여는 태그 안 깨진 aria-label · 안 닫힌 tspan · 날것 「<」 「'」 (제미나이 G2C-CRIT-016, 2026-11-22 8건:
    #   브라우저는 관대해 그려 주고 아래 검사는 정규식이라 아무도 안 걸렸다 — 설명문이 그림 안에 글자로 쏟아졌다). 분모 3,735개 0건 확인 뒤 켰다.
    try:
        _ET.fromstring(svg)
    except _ET.ParseError as exc:
        errors.append(fig_id + ": [XML] svg 가 XML 로 안 읽힌다 — " + str(exc))
        # 여기서 끝내지 않는다 — 「</svg> 없음」 · 「속성 사이 공백」 같은 아래 정규식 검사가 원인을 더 좁혀 말한다(회귀 재현 케이스)
    vb = _attr(svg[svg.find("<svg"):svg.find(">") + 1], "viewBox")
    if not vb:
        out.append(fig_id + ": viewBox 없음")
        return errors if _return_errors else None
    # ★★ **닫는 태그가 없는 삽화가 있었다** (열린 날 2026-09-08). 스마트생산 `ch08
    #   fig-ch08-arm-wrist-split` 이 `</svg>` 없이 끝나 있었다. **브라우저는 관대해서 그대로
    #   그려 주고**, 우리 검사는 전부 정규식이라 아무도 안 걸렸다 — 규격 라이브러리로 읽으려
    #   하자 그제야 «no element found» 로 드러났다(교차 감사 2026-09-08).
    #   ☞ 이런 것은 **지금 안 아프다가 도구를 바꾸는 날 한꺼번에 아프다.** 그날 고치면
    #     원인이 「새 도구가 이상하다」로 잘못 읽힌다.
    if svg.count("<svg") != svg.count("</svg>"):
        out.append(fig_id + ": `</svg>` 가 없다 — 브라우저는 봐주지만 규격 파서는 못 읽는다")
    # 같은 부류(2026-09-25): 속성 값 따옴표 뒤에 공백 없이 다음 속성이 붙은 태그(`y='1'font-size=`) —
    #   브라우저는 봐주지만 규격 파서·렌더 검수 도구는 못 읽는다. 손 편집이 끝 공백을 잃어 세 장에 생겼다.
    glued = re.search(r"<[a-zA-Z][^<>]*='[^'<>]*'[a-zA-Z]", svg)
    if glued:
        out.append(fig_id + ": 속성 사이 공백이 빠졌다 — " + repr(glued.group(0)[-40:]))
    vx, vy, vw, vh = [float(v) for v in vb.split()]
    texts = _svg_texts(svg)
    # 여기는 부모 `<text>` 만 본다. **첨자(`<tspan>`)는 `figure_subtext_scale_issues` 가 따로 잰다** —
    # 예전에는 이 자리에 *"아래/위첨자는 tspan 의 상대 크기로 처리되므로 부모 text 만 검사한다"* 고
    # 적혀 있었는데, 그 문장이 곧 사각지대였다(경위는 `text_runs` 독스트링이 정본).
    # 첨자 쪽은 승격이 과목별이라 신고 통로가 갈린다 — 그래서 `checks_content` 의 삽화 순회에서 부른다.
    # 곁 그림(side=True, `side_pair_svg_ids`)은 실제 곁 폭으로 잰다 — 본문 폭 630 으로 재면 좁고 긴 그림의 글자를 크다고 막는다.
    #   곁 폭에서 가장 작은 글자가 SIDE_UNPAIR_TEXT_PX 밑이면 뷰어(fitFigEqPairs)가 짝을 풀어 본문 폭으로 그린다 — 그때는 옛 630 으로 잰다.
    _rw = _effective_render_width(svg, vw, side=side)
    if side and _rw and texts and min(t["fs"] for t in texts) * _rw / vw < SIDE_UNPAIR_TEXT_PX:
        _rw = _effective_render_width(svg, vw, side=False)
    for issue in figure_text_scale_issues(fig_id, vw, texts, render_width=_rw):
        out.append(issue)
    boxes = [_text_bbox(t) for t in texts]
    for t, b in zip(texts, boxes):
        if b[0] < vx or b[1] < vy or b[2] > vx + vw or b[3] > vy + vh:
            out.append(fig_id + ": 글자 viewBox 이탈 — " + repr(t["s"][:20]))
    # ★★ **여유가 0이면 화면에서는 잘린다** (열린 날 2026-08-12, 사용자: *"디퓨저 — 속도를
    #   내주고 압력을 얻습니다 다 끝쪽에 글자 짤리는데 글자 짤리는지 안짤리는지 체크 안해?"*).
    #   ★ 검사는 **이미 있었다** — 바로 위 「viewBox 이탈」이다. 그런데 그 자는 *넘었는가* 만
    #     보고 **딱 붙은 것은 통과**시킨다. 실측(브라우저 렌더): 그 캡션은 오른쪽 끝에 여유가
    #     사실상 0이라 이탈은 아니지만, 뷰어에서는 상자 테두리·반올림에 먹혀 잘려 보인다.
    #   판정 기준은 **화면 실효 px** 이다 — SVG 좌표는 viewBox 폭에 따라 뜻이 달라지므로
    #   글자 크기 검사(`figure_text_scale_issues`)와 같은 자(폭 612 기준 · `data-compact='1'` 은 1:1 폭)를 쓴다.
    _edge_w = min(VIEWER_FIGURE_WIDTH, vw) if _rw is not None and not side else VIEWER_FIGURE_WIDTH
    edge = FIGURE_EDGE_MARGIN_PX * vw / _edge_w
    for t, b0 in zip(texts, boxes):
        if b0[0] < vx or b0[1] < vy or b0[2] > vx + vw or b0[3] > vy + vh:
            continue                      # 이미 이탈로 신고했다 — 두 번 세지 않는다
        b = _text_bbox(t, cjk_w=CJK_W_WORST)   # 잘림은 **최악 글꼴** 기준으로 본다
        gap = min(b[0] - vx, b[1] - vy, vx + vw - b[2], vy + vh - b[3])
        if gap < edge:
            out.append(fig_id + ": 글자가 viewBox 가장자리에 붙었다 — "
                       + repr(t["s"][:20]) + " · 여유 "
                       + format(gap * _edge_w / vw, ".1f")
                       + "px (화면 실효 " + format(FIGURE_EDGE_MARGIN_PX, ".0f")
                       + "px 이상 두어야 잘려 보이지 않는다)")
    for i in range(len(boxes)):
        for j in range(i + 1, len(boxes)):
            if _rect_x_rect(boxes[i], boxes[j]):
                out.append(fig_id + ": 글자끼리 겹침 — " + repr(texts[i]["s"][:14]) + " x " + repr(texts[j]["s"][:14]))
    segs = _svg_segments(svg)
    # halo는 '선 위를 지나가도 읽힌다'는 예외일 뿐, 여백 규격의 면제가 아니다.
    # 2026-07-22: 여기서 halo 글자를 건너뛰는 바람에 paint-order가 붙은 라벨은
    # **여백 검사도 교차 검사도 받지 않았고**, 같은 겹침 지적이 4회 반복됐다
    # (fig-shaft-work-derivation '접선력 F'). 주석은 원래부터 이 규칙을 적고 있었는데
    # 코드가 반대로 되어 있었다 — 그래서 halo 예외는 아래 교차 검사에만 남긴다.
    # 분수선은 자기 분자·분모에게는 '선'이 아니다 — 그 둘 사이 간격은 조판이지 여백이 아니다.
    # 면제는 **같은 `<g class='frac'>` 안**에서만 성립한다(남의 라벨이 붙으면 그대로 걸린다).
    frac_bars = _fraction_bars(svg)
    # ★★ **치수 라벨은 자기 치수선에 붙는 것이 정상이다** (2026-08-13, 사용자 3회 지적).
    #   F1 의 0.5em 은 «라벨이 남의 선에 붙어 읽기 어렵다» 를 막는 자인데, 치수 라벨은
    #   그 반대다 — 제도에서 치수 문자는 치수선에 **바짝** 붙는다(그래서 이 리포에도
    #   「치수선 라벨은 0.94em(잉크)」 라는 **별도 규격**이 이미 있다).
    #   ★ 두 자가 서로 다른 것을 재고 있었다: 0.94em 은 **잉크**, F1 은 **글자 상자**다.
    #     글자 상자는 잉크보다 아래로 더 내려가므로(디센더 자리), 잉크로 0.94em 이어도
    #     상자로는 0.5em 을 못 넘는 자리가 생긴다 — 사용자가 «더 내려» 를 세 번 말한 이유다.
    #   ★ 완화가 아니라 **역할을 가른 것**이다. 대상은 `class='dim'`·`id='dim-…'` 안,
    #     즉 **저자가 치수라고 선언한** 글자뿐이고 나머지는 0.5em 그대로다
    #     (치수 화살촉에 별도 규격을 준 것과 같은 자리·같은 근거).
    dim_spans = [(s, e) for s, e, _b in _tagged_group_spans(svg, ("dim",))]
    # ★ 2026-11-22 — 「ㅡ/」 지시선의 글자는 자기 어깨 바로 위에 앉는다(KS A ISO 128-2 9.2 「선 굵기의 2배」 간격) — 치수 라벨과
    #   같은 역할 가르기다. `<g class='callout'>` 안의 선분은 그 글자의 자기 선으로 보고 `DIM_LABEL_GAP_MIN_EM` 만 요구,
    #   남의 선은 그대로 0.5em. 사용자 「이거 왜 이렇게 위로 띄워진 거지」(어깨에서 0.5em 넘게 떠 있었다).
    callout_groups = [(s, e, set(_svg_segments_split("<svg>" + b + "</svg>")[0]))
                      for s, e, b in _tagged_group_spans(svg, ("callout",))]
    straight_segs, curved_segs = _svg_segments_split(svg)
    # ★ 2026-09-25 — **자기 소자 이름표는 0.5em 의 대상이 아니다**(치수 라벨과 같은 역할 가르기).
    #   0.5em 은 표본 C(`docs/삽화-판정-표본.html`)에서 **지나가는 긴 직선** 옆 글자로 받은 답이라
    #   「남의 선에 붙어 읽기 어렵다」의 근거일 뿐, 저항 지그재그 곁 R₁ 처럼 **자기 대상에 붙는** 이름표의
    #   근거가 아니다(사용자 「그때 그 삽화에 대해서 정한 거지 · 상대적으로 봐야」). 지그재그 몸통 곁(몸통
    #   축 구간과 겹치는) 글자는 몸통 선분까지를 잉크로 `OWN_PART_LABEL_GAP_MIN_EM` 이상, 나머지 선은 0.5em.
    zig_boxes = _zigzag_boxes(svg)
    for t, b_out in zip(texts, boxes):
        beside = [] if t.get("mat") is not None else sorted(
            (_rect_gap(b_out, zb), axis, zb) for axis, zb in zig_boxes
            if ((b_out[0] < zb[2] and b_out[2] > zb[0]) if axis == "h" else (b_out[1] < zb[3] and b_out[3] > zb[1])))
        # 가장 가까운 몸통 하나만, 그것도 2em 안일 때만 자기 소자다 — 멀리 같은 줄에 있는 남의 저항은 아니다
        t["_own"] = [(axis, zb) for g, axis, zb in beside[:1] if g <= 2.0 * t["fs"]]
    place_spans = [(s, e) for s, e, _b in _tagged_group_spans(svg, ("at-place",))]
    curved_boxes = _curved_shape_boxes(svg)
    for t, b_out in zip(texts, boxes):
        # ★ 돌아간 글자는 **도형을 되돌려** 잰다 — `_text_frame` 독스트링이 정본.
        #   바깥 상자로 재면 −17도짜리 라벨의 상자가 17 → 46 으로 부풀어, 선에서 36 이나
        #   떨어진 글자가 「0.5em 미만」으로 신고된다(2026-09-08 동역학 `fig-vs-slope-trap`).
        inv, b = _text_frame(t)
        own = {seg for (gs, ge), seg in frac_bars if gs <= t["pos"] < ge}
        for gs, ge, cseg in callout_groups:
            if gs <= t["pos"] < ge and cseg:
                own |= cseg
                if inv is None and min(_segment_to_rect_distance(sg, b) for sg in cseg) < t["fs"] * DIM_LABEL_GAP_MIN_EM - 1e-9:
                    (errors if layout_strict else warnings).append(
                        fig_id + ": [layout F1] 지시선 어깨와 붙음 < %.2gem " % DIM_LABEL_GAP_MIN_EM + repr(t["s"][:20]))
        part_segs ={seg for seg in straight_segs for _axis, zb in t["_own"]
                     if all(zb[0] - 0.6 <= x <= zb[2] + 0.6 and zb[1] - 0.6 <= y <= zb[3] + 0.6
                            for x, y in ((seg[0], seg[1]), (seg[2], seg[3])))}
        if part_segs:
            own |= part_segs
            ink = text_ink_box(t, b)
            part_near = min(_segment_to_rect_distance(seg, ink) for seg in part_segs)
            if 0 < part_near < t["fs"] * OWN_PART_LABEL_GAP_MIN_EM:
                (errors if layout_strict else warnings).append(
                    fig_id + ": [layout F1] 자기 소자와 붙음 < %.2gem " % OWN_PART_LABEL_GAP_MIN_EM + repr(t["s"][:20]))
        nearest = min((_segment_to_rect_distance(
                           seg if inv is None else _moved(inv, [seg])[0], b)
                       for seg in straight_segs if seg not in own),
                      default=None)
        in_dim = any(s <= t["pos"] < e for s, e in dim_spans)
        floor = (DIM_LABEL_GAP_MIN_EM if in_dim else .5)
        # ★ **굽은 둘레는 문턱이 다르다** — 사용자 판정 6(고정). 직선 쪽 `0.5em`(글자 17이면
        #   8.5)을 곡선에도 그대로 대면, 사용자가 표본에서 «괜찮다» 고 한 6~8.5 구간까지 막는다.
        #   축이 다르면 눈금도 따로 잰다(정본 `docs/삽화-규격.md`).
        #   ☒ **자리가 곧 뜻인 글자는 뺀다** — `<g class='at-place'>` 안의 글자.
        #     실측 2026-09-08: 기계재료 `fig-secondary-bonds` 의 쌍극자 `+`·`−` 는 타원
        #     **양 끝**에 있어야 «한쪽이 +, 반대쪽이 −» 가 되고, 가운데로 옮기면 그림이
        #     뜻을 잃는다. 사용자 판정(표본 D «한가운데만»)은 **도형을 이름 짓는 글자**를
        #     두고 한 것이라 이 부류에 그대로 대면 안 된다.
        #     기계는 이름표와 자리표를 못 가른다 → **저자가 태그로 선언한다**
        #     (`dim`·`rate-dot` 이 이미 같은 형태다).
        #   ☒ **원 «안»에 통째로 든 글자도 뺀다 — 그건 다른 축이다.**
        #     사용자 판정(표본 D)은 «한가운데만» 이었는데, 그건 **가운데인가**를 묻는 것이지
        #     **테두리에서 몇 떨어졌나**가 아니다. 둘을 같은 자로 재면 원이 글자에 꼭 맞는
        #     삽화가 통째로 걸린다 — 실측: 기계재료 `fig-q07-slip` 의 이온 `+`·`−` 는
        #     **정확히 가운데인데** 원이 작아 테두리까지 4.7 이라 신고됐다.
        #     ☐ **빚: «얼마나 벗어나면 가운데가 아닌가» 는 아직 기계가 안 잰다.**
        #       재려면 표본을 한 벌 더 그려(어긋남을 눈금으로) 판정을 받아야 한다.
        inside = any(bx0 <= b_out[0] and by0 <= b_out[1]
                     and bx1 >= b_out[2] and by1 >= b_out[3]
                     for bx0, by0, bx1, by1 in curved_boxes)
        at_place = inside or any(s <= t["pos"] < e for s, e in place_spans)
        near_c = None if at_place else \
            min((_segment_to_rect_distance(
                     seg if inv is None else _moved(inv, [seg])[0], b)
                 for seg in curved_segs), default=None)
        if near_c is not None and 0 < near_c < CURVED_OUTLINE_LABEL_GAP:
            hard_c = (layout_strict and (halo_gap_strict or not t["halo"])
                      and fig_id.split(" ")[0] not in PENDING_FIG_FIXES)
            (errors if hard_c else warnings).append(
                fig_id + ": [layout F1c] 굽은 둘레와의 여백 < %g " % CURVED_OUTLINE_LABEL_GAP
                + repr(t["s"][:20]))
        side = None
        if in_dim and inv is None:
            for sx0, sy0, sx1, sy1 in straight_segs:
                if abs(sx0 - sx1) > 0.5 or max(sy0, sy1) < b[1] or min(sy0, sy1) > b[3]:
                    continue
                g = b[0] - sx0 if sx0 <= b[0] else (sx0 - b[2] if sx0 >= b[2] else 0.0)
                if 0 < g and (side is None or g < side):
                    side = g
        if side is not None and side < t["fs"] * DIM_SIDE_LABEL_GAP_MIN_EM:
            # 보류(사람 판정 대기): 전 과목 소급 `fix_dim_label_gap.py --apply` 가 bulk_apply_guard 에
            #   막혀 경고로만 낸다 — 응용열역학 미커밋 정리 판정이 나면 F1 과 같은 hard 로 올린다.
            warnings.append(
                fig_id + ": [layout F1] text-to-line gap < %.2gem (치수 라벨 옆 세로선) "
                % DIM_SIDE_LABEL_GAP_MIN_EM + repr(t["s"][:20]))
        elif nearest is not None and 0 < nearest < t["fs"] * floor:
            # halo 글자는 지금까지 이 검사를 아예 안 받았다. 한꺼번에 error로 올리면 기존
            # 챕터가 통째로 막히므로, 정리를 마친 챕터부터 halo_gap_strict 로 승격한다.
            hard = (layout_strict and (halo_gap_strict or not t["halo"])
                    and fig_id.split(" ")[0] not in PENDING_FIG_FIXES)
            (errors if hard else warnings).append(
                fig_id + ": [layout F1] text-to-line gap < %.2gem " % floor
                + ("(치수 라벨) " if in_dim else "") + repr(t["s"][:20]))
    # ★ 2026-09-08 — 원 둘레는 **교차 검사에만** 넣는다. F1(0.5em 여백)에는 안 넣는다.
    #   이 자를 처음 켰을 때 F1 이 21과목에서 무더기로 터졌는데, 실측하니 대부분
    #   **점 표식**(`r=3~4` 가 최다 인구 · 원자·핀·격자점)에 붙은 라벨이었다 —
    #   그 라벨은 그 점을 **가리키는** 것이라 0.5em 을 띄우면 오히려 어느 점의 이름인지
    #   흐려진다. 반지름으로 표식과 도형을 가르려 했으나 `r=5~9` 구간이 138건으로
    #   두터워 **깨끗한 경계가 없었다**(기계재료의 원자는 도형이면서 표식이다).
    #   그래서 이번에 닫는 것은 사용자가 실제로 지적한 것 하나다 — **둘레가 글자를 지나간다.**
    #   교차는 반지름과 무관하게 결함이고(작은 표식은 애초에 글자를 관통하지 않는다),
    #   판정이 모호하지 않다. ☐ **원 둘레의 0.5em 여백은 아직 아무도 안 잰다** —
    #   열어 두는 빚이고, 재려면 표식/도형을 반지름이 아니라 **태그**로 갈라야 한다
    #   (`rate-dot` 이 이미 그 형태다).
    cross_segs = segs + _stroked_ellipse_segments(svg)
    # ★ 돌아간 글자는 **도형을 되돌려** 잰다 — `_text_frame` 독스트링이 정본
    #   (바깥 상자로 재면 고칠 수 없는 신고가 된다).
    frames = [_text_frame(t) for t in texts]
    for t, (inv, b) in zip(texts, frames):
        if t["halo"]:
            continue  # halo(paint-order:stroke) 적용 글자는 선 위에 있어도 읽힘 — 통과
        for s in cross_segs:
            if _seg_x_rect(s if inv is None else _moved(inv, [s])[0], b):
                out.append(fig_id + ": 글자가 선/패스와 교차(halo 필요) — " + repr(t["s"][:20]))
                break
    ellipses = _filled_ellipses(svg, (vx, vy, vw, vh))
    ell_boxes = {e[4] for e in ellipses}         # 같은 도형을 두 번 세지 않는다
    for t, (inv, b) in zip(texts, frames):
        hit = False
        for shape in _svg_filled_shapes(svg, (vx, vy, vw, vh)):
            if shape in ell_boxes:
                continue                         # 아래에서 **원으로** 정확히 본다
            if inv is None:
                if not _rect_x_rect(b, shape):
                    continue
                contained = (shape[0] <= b[0] and shape[1] <= b[1]
                             and shape[2] >= b[2] and shape[3] >= b[3])
            else:
                # ★ 라벨 좌표계에서 도형은 **기울어진 사각형**이다. 그 바깥 상자로 재면
                #   40도에서 160 짜리 원이 225 로 부풀어, 원 밖 105 에 놓은 라벨까지
                #   신고된다(2026-09-08 실측). 분리축으로 정확히 판정한다.
                poly = _rect_corners_in(inv, shape)
                if not _poly_x_rect(poly, b):
                    continue
                contained = all(_point_in_poly(p, poly)
                                for p in ((b[0], b[1]), (b[2], b[1]),
                                          (b[2], b[3]), (b[0], b[3])))
            if not contained:
                hit = True
                break
        if not hit and ellipses:
            # ★ 원은 **원으로 잰다** — 바깥 사각형의 모서리는 원 밖이라, 그 자리에 놓은
            #   라벨이 걸리면 자가 조판을 정하게 된다(`_filled_ellipses` 독스트링이 정본).
            world = _text_world_poly(t, b, inv)
            for cx, cy, rx, ry, _bx, th in ellipses:
                touches, inside_all = _poly_x_ellipse(world, cx, cy, rx, ry, th)
                if touches and not inside_all:
                    hit = True
                    break
        if hit:
            out.append(fig_id + ": 글자가 도형 경계에 걸침 — " + repr(t["s"][:20]))

    # z-order: 글자보다 나중에 그려진 불투명 도형이 글자를 덮는가 (겹침 지적 3회의 원인)
    for t, b in zip(texts, boxes):
        for sx0, sy0, sx1, sy1, spos in _svg_opaque_shapes_ordered(svg, (vx, vy, vw, vh)):
            if spos < t["pos"]:
                continue                                  # 글자보다 먼저 그려짐 = 배경
            ox = min(b[2], sx1) - max(b[0], sx0)
            oy = min(b[3], sy1) - max(b[1], sy0)
            if ox > 1 and oy > 1:
                out.append(fig_id + ": 글자가 뒤에 그려진 도형에 가려짐 — " + repr(t["s"][:20]))
                break

    # F4: 글자 상자를 선/패스가 지나간다. 위 '교차(halo 필요)' 검사와 대상은 같지만 halo 글자까지
    # 포함한다 — halo가 붙어 읽히더라도 '선이 지나간다'는 사실 자체는 남겨 두려는 경고다.
    #
    # 2026-07-26: 예전에는 전체를 any()로 접어 **어떤 글자인지 말하지 않았다.** 고칠 대상을
    # 특정할 수 없으니 이 경고는 '6-B 대기'로 무기한 방치됐다(ch02 fig-char-cases·fig-resonance가
    # 그 상태로 남아 있었다). 바로 위 두 검사(도형 경계 걸침 / 뒤 도형에 가려짐)는 처음부터
    # 글자를 찍고 있었다 — F4만 예외였다. 이름을 남기지 않는 경고는 고쳐지지 않는다.
    # ★ 돌아간 글자는 여기서도 **도형을 되돌려** 잰다 (2026-09-08). 위 두 검사만 고치고
    #   여기를 두면 같은 글자에 대해 자가 둘로 갈린다 — 그것이 이 파일이 여러 번 겪은 부류다.
    for t, (inv, b) in zip(texts, frames):
        if any(_seg_x_rect(seg if inv is None else _moved(inv, [seg])[0], b)
               for seg in cross_segs):
            warnings.append(
                fig_id + ": [layout F4] 글자 상자를 선이 지나감"
                + (" (halo 있음 — 의도한 것인지 확인)" if t["halo"] else " (halo 없음)")
                + " — " + repr(t["s"][:20]))
    # F6: 화살표-도형 관통·화살촉끼리 근접 (2026-07-22 신설 — 6회 반복 지적의 사각지대)
    for issue in _arrow_clearance_issues(svg, (vx, vy, vw, vh)):
        target = out if (clearance_strict and fig_id.split(" ")[0] not in PENDING_FIG_FIXES) \
            else warnings
        target.append(fig_id + ": [layout F6] " + issue)
    for issue in arc_arrowhead_issues(svg):
        target = out if (clearance_strict and fig_id.split(" ")[0] not in PENDING_FIG_FIXES) \
            else warnings
        target.append(fig_id + ": [layout F7] " + issue)
    values = _numeric_unit_labels(texts)
    if values and numeric_labels != "intentional":
        warnings.append(fig_id + ": [layout F5] numeric unit label without numericLabels:intentional "
                        + repr(values[0][:20]))
    # 6대 보편 제도·게슈탈트 게이트(2026-12-25): strict=True 에서 전량 하드 에러,
    # 기본 빌드 경로에서는 레거시 비-v2.6 장 오탐을 피하면서 경고로 노출하고 arrow_ellipse_pierce 는 clearance_strict 승격.
    _draft_target = out if (strict and fig_id.split(" ")[0] not in PENDING_FIG_FIXES) else warnings
    _pierce_target = out if ((strict or clearance_strict) and fig_id.split(" ")[0] not in PENDING_FIG_FIXES) else warnings
    for issue in cylinder_flat_end_issues(fig_id, svg):
        _draft_target.append(issue)
    for issue in arrow_ellipse_pierce_issues(fig_id, svg):
        _pierce_target.append(issue)
    for issue in angle_arc_arrowhead_and_label_issues(fig_id, svg):
        _draft_target.append(issue)
    for issue in multi_panel_gestalt_gap_issues(fig_id, svg):
        _draft_target.append(issue)
    for issue in disguised_leader_issues(fig_id, svg):
        _draft_target.append(issue)
    for issue in leader_shoulder_issues(fig_id, svg):
        _draft_target.append(issue)
    for issue in indirect_color_prose_issues(fig_id, svg):
        _draft_target.append(issue)
    for issue in side_view_torque_arc_issues(fig_id, svg):
        out.append(issue)
    if strict:
        for issue in leader_line_issues(fig_id, svg):
            _draft_target.append(issue)
        for issue in l_axis_arrowhead_issues(fig_id, svg):
            _draft_target.append(issue)
        for issue in curve_smoothness_issues(fig_id, svg, curve_waiver=curve_waiver):
            _draft_target.append(issue)
        for issue in bezier_joint_c1_kink_issues(fig_id, svg, curve_waiver=curve_waiver):
            _draft_target.append(issue)
        for issue in label_proximity_issues(fig_id, svg):
            _draft_target.append(issue)
        for issue in peer_box_fontsize_issues(fig_id, svg):
            _draft_target.append(issue)
        for issue in svg_unicode_sub_issues(fig_id, svg):
            _draft_target.append(issue)
        for issue in italic_superscript_kerning_issues(fig_id, svg):
            _draft_target.append(issue)
        for issue in svg_non_unit_middot_issues(fig_id, svg):
            _draft_target.append(issue)
        for issue in svg_hangul_sqrt_parts_issues(fig_id, svg):
            _draft_target.append(issue)
        for issue in cube_hidden_edge_issues(fig_id, svg):
            _draft_target.append(issue)
    return errors if _return_errors else None

def side_view_torque_arc_issues(fig_id, svg):
    """측면도 가로 축 양단에 반대 토크(구동 +T / 저항 -T 등)를 2D 원호(rx≈ry)로 그려
    양쪽 화살표가 화면상 같은 상하 방향(dy1·dy2 > 0)을 가리키는 물리·시각 오류를 차단한다.
    """
    if not svg or "<svg" not in svg:
        return []
    # 양 끝 분리 단면도(`<g data-torque='end-view'>`)는 lesson_contracts._pair 가 별도로 기하·부호를 엄격 검증한다
    if "data-torque='end-view'" in svg or 'data-torque="end-view"' in svg:
        return []
    # 가로 원통/축 측면도(<rect width > 2*height)가 있을 때만 검사
    has_h_shaft = False
    for m in re.finditer(r"<rect\b[^>]*>", svg):
        tag = m.group(0)
        try:
            w = float(_attr(tag, "width", "0"))
            h = float(_attr(tag, "height", "0"))
        except ValueError:
            continue
        if w >= 120.0 and h >= 18.0 and w >= 2.0 * h:
            has_h_shaft = True
            break
    if not has_h_shaft:
        return []
    # 반대 부호 토크 쌍(+T/-T 또는 구동·저항) 문맥 확인
    opposing_ctx = ("구동" in svg and "저항" in svg) or ("+T" in svg and ("−T" in svg or "-T" in svg))
    if not opposing_ctx:
        return []
    # data-group='rot' 원호(rx≈ry)와 직후 화살촉의 수직 진행 방향 dy 추출
    arc_dys = []
    arc_re = re.compile(
        r"<path\b[^>]*\bdata-group=['\"]rot['\"][^>]*\bd=['\"]([^'\"]+)['\"][^>]*/>\s*"
        r"<path\b[^>]*\bd=['\"]([^'\"]+)['\"]",
        re.S,
    )
    for m in arc_re.finditer(svg):
        d_arc, d_head = m.group(1), m.group(2)
        nums = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", d_arc)]
        if len(nums) < 9:
            continue
        x0, y0, rx, ry, _rot, _large, _sweep, x1, y1 = nums[:9]
        if rx <= 0 or ry <= 0:
            continue
        # 원근 타원(rx < 0.75*ry)이 아닌 2D 평면 원호(rx≈ry)만 대상
        if min(rx, ry) / max(rx, ry) < 0.85:
            continue
        h_nums = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", d_head)]
        if len(h_nums) < 2:
            continue
        tip_y = h_nums[1]
        dy = tip_y - y0
        arc_dys.append((x0, dy))
    if len(arc_dys) >= 2:
        # 양끝 두 원호가 화면상 같은 상하 방향(둘 다 아래 또는 둘 다 위)으로 향하면 차단
        dy0, dy1 = arc_dys[0][1], arc_dys[-1][1]
        if dy0 * dy1 > 0 and abs(dy0) > 10.0 and abs(dy1) > 10.0:
            return [
                f"{fig_id}: [측면도 토크 방향] 반대 토크(+T/저항 −T)에 2D 평면 원호(rx≈ry)를 써 "
                f"양단 화살표가 화면상 같은 수직 방향(dy={dy0:+.1f}, {dy1:+.1f})으로 보인다 — "
                f"`svg_tbfig.Fig.axial_torque()`(3D 원근 감쌈 호) 또는 `axial_torque_vec()` 로 교체할 것"
            ]
    return []


def _svg_path_signature(dstr):
    """Return SVG command letters and numeric arguments without interpreting geometry."""
    tokens = re.findall(r"[MLHVZCSQTAmlhvzcsqta]|-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?", dstr, re.I)
    return [t for t in tokens if t.isalpha()], [t for t in tokens if not t.isalpha()]

# ── 지시선(leader) — AGENTS 삽화 표준 「지시선」 (열린 날 2026-08-06) ────────────
#
# 사용자: *"삽화들 보면 여러개를 지시선으로 가리켜 설명하는 상황은 없네. 그냥 그 선에 대해
#   가까이 문구를 갖다대서 1:1로만 설명하고."*
#
# **관찰이 맞았다** — 이 리포의 삽화는 라벨을 대상 옆에 붙이는 방식뿐이고, 대상을 가리키는
# 선은 치수선(`class='dim'`) 밖에 없었다. 1:1 근접 배치가 기본인 것은 옳지만(지시선은 잉크와
# 교차를 늘린다), ⑴ 대상이 작아 옆에 글자를 못 놓을 때 ⑵ 설명 하나가 여러 대상을 가리킬 때
# ⑶ 겹쳐 있어 모호할 때는 지시선이 필요하다.
#
# ★ **왜 하나도 없었나 — 규격이 없어서다.** 화살표·치수선·라벨 여백에는 규격이 있는데
#   지시선 항목이 없었다. 규격이 없으면 그릴 때마다 갈라지므로 안 쓰는 쪽이 안전했던 셈이다.
#   그래서 규격을 두고 **태깅한 것만** 잰다(`class='dim'` 선례 — 태깅이 없으면 아무도 안 본다).
LEADER_MAX_WIDTH = 1.2        # 가는 실선. 형상선(2~2.5)과 굵기로 구별된다
LEADER_DOT_MAX_R = 3.0        # 칸 안을 가리키는 끝의 점 반지름 상한
LEADER_DOT_TOL = 2.5          # 끝점과 점(또는 화살촉 밑변 중앙)이 이만큼 안이면 '붙었다'로 본다
# 대상 쪽 끝의 모양은 **무엇을 가리키나**로 갈린다 — 선·윤곽을 가리키면 화살촉, 칸 안이면 점
#   (KS A 0113·ISO 128 지시선 끝 규약. 2026-09-14 사용자 *"화살표 -> 점 우선순위로 둬야해"*).
#   옛 규격(2026-08-06)은 「채운 화살촉 = 방향」과 섞일까 봐 점 하나로만 뒀다.
# 문턱 근거(고른 값): 길이 9 는 방향 화살촉 하한(`ARROW_HEAD_MIN_PX` 8)을 넘는 가장 작은 머리 —
#   가는 실선(≤1.2)에 방향 화살촉(13.5)을 달면 굵은 화살표로 읽힌다. 폭 비 0.75 는 방향 화살촉
#   띠(0.7~1.3) 안이라 L 계열 화살촉 검사를 따로 면제할 필요가 없다.
LEADER_HEAD_LEN = 9.0
LEADER_HEAD_RATIO = 0.54      # 2026-11-22 꼭지각 30° 닫힌 채움(KS A ISO 128-2 9.1 → KS B ISO 129-1 A.1 a, docs/ks-standards/README.md)
# 지시선 머리의 폭 비 띠는 치수 띠 하한(0.50)부터 방향 띠 상한(1.3)까지 — 옛 0.75 로 그린 그림은 그대로 통과하고 새 그림은 KS 값.
LEADER_HEAD_RATIO_MIN, LEADER_HEAD_RATIO_MAX = 0.50, 1.3


def leader_spans(svg):
    return _tagged_group_spans(svg, ("leader",))


def _leader_heads(chunk):
    """지시선 그룹 안의 닫힌 삼각형 → [(밑변 중앙, 꼭짓점)]. 밑변 = 가장 짧은 변."""
    heads = []
    for m in re.finditer(r"<path([^>]*?)/?>", chunk):
        dstr = _attr(m.group(1), "d", "")
        if not _is_triangle_path(dstr, True):
            continue
        nums = [float(v) for v in re.findall(r"-?(?:\d+(?:\.\d*)?|\.\d+)", dstr)]
        pts = [(nums[0], nums[1]), (nums[2], nums[3]), (nums[4], nums[5])]
        sides = sorted(((_distance(pts[i], pts[(i + 1) % 3]), i) for i in range(3)))
        i = sides[0][1]
        a, b, apex = pts[i], pts[(i + 1) % 3], pts[(i + 2) % 3]
        heads.append((((a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0), apex))
    return heads


def leader_arrow_svg(pts, color="#6b7280", width=1.1):
    """화살촉 끝 지시선 한 벌. `pts` 의 마지막 점이 **꼭짓점**(대상에 닿는 자리)이다."""
    (x0, y0), (tx, ty) = pts[-2], pts[-1]
    seg = _distance((x0, y0), (tx, ty)) or 1.0
    ux, uy = (tx - x0) / seg, (ty - y0) / seg
    bx, by = tx - ux * LEADER_HEAD_LEN, ty - uy * LEADER_HEAD_LEN
    d = "M" + " L".join("%.2f %.2f" % p for p in list(pts[:-1]) + [(bx, by)])
    head = _filled_head(bx, by, ux, uy, LEADER_HEAD_LEN, LEADER_HEAD_RATIO)
    return ("<g class='leader'><path d='%s' fill='none' stroke='%s' stroke-width='%g'/>%s</g>"
            % (d, color, width, _head_tag(head, color)))


def in_leader(spans, pos):
    return any(start <= pos < end for start, end, _body in spans)


def _segments_cross(p, q):
    """두 선분이 끝점을 공유하지 않은 채 실제로 만나는가. 순수 함수."""
    def side(ax, ay, bx, by, cx, cy):
        return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)

    d1 = side(p[0], p[1], p[2], p[3], q[0], q[1])
    d2 = side(p[0], p[1], p[2], p[3], q[2], q[3])
    d3 = side(q[0], q[1], q[2], q[3], p[0], p[1])
    d4 = side(q[0], q[1], q[2], q[3], p[2], p[3])
    return ((d1 > 0) != (d2 > 0)) and ((d3 > 0) != (d4 > 0))


# ★ 축에는 양의 방향 화살표를 붙인다 — **규칙은 있었는데 자가 없었다**
#   (열린 날 2026-08-06, 사용자 지적).
#
# 사용자: *"축에 대해 그 축이 의미하는거 T나 v 이거 위치나 화살표 지적하지 않았나?
#   규칙 만들지 않았어? 왜 3절이랑 4절이랑 다른건데?"*
#
# AGENTS 삽화 표준은 *"축에는 양의 방향 화살표와 물리량 기호를 붙인다"* 와
# *"축 이름은 화살촉 끝에서 1.0em"* 을 이미 못 박아 두었다. 그런데 **검사가 0개**였다.
# 규칙만 있고 자가 없으면 삽화마다 갈리고, 실제로 갈렸다 — 열역학 ch03 실측에서
# 축 이름을 선언한 삽화 4개 중 **2개**(`fig-pt-diagram` 3절 · `fig-quality-mixture` 4절)에
# 축 화살표가 없었다. **같은 절 안에서도 갈렸다** — 3절의 T-v·P-v 는 있고 P-T 는 없었다.
# *"규칙만 있고 자가 없으면 규칙은 장식이다"*(C33 을 연 그 문장)의 재판이다.
#
# 판정: `class='axis-name'` 으로 **저자가 축 이름이라고 선언한** 글자마다, 그 앵커에서
#   2.0em 안에 채운 삼각형의 **첫 점**(이 리포는 화살촉의 꼭짓점을 `M` 으로 먼저 쓴다)이
#   있어야 한다. 태깅한 것만 재는 것은 `class='dim'`·`class='leader'` 와 같은 이유다 —
#   무엇이 축인지는 기하가 아니라 **마크업이 선언**한다.
# ※ 상한이 규격(1.0em)보다 훨씬 넉넉한 것은 일부러다. **이 자가 잡는 것은 "화살표가 아예
#   없다" 이지 "1.0em 에서 얼마나 벗어났나" 가 아니다.** 실측이 그 둘을 갈라야 한다고 말했다 —
#   진짜 결함은 14em(`fig-quality-mixture`)이거나 삼각형이 아예 없었고(`fig-pt-diagram`),
#   그 사이의 2.1~3.1em 은 화살표는 있는데 이름이 좀 먼 **다른 부류**다(열역학 ch04 실측 3건).
#   같은 자로 재면 *"화살표가 없다"* 는 틀린 진단을 내게 되므로, 거리 규격은 별도로 다룬다.
AXIS_ARROW_MAX_EM = 3.5


# 축 이름과 화살촉 사이의 거리 규격 — `docs/삽화-규격.md` 「라벨의 기준 위치」: *"축 이름은
# 화살촉 끝에서 0.5em. 두 축 모두 같은 값이어야 한다."* 위 `AXIS_ARROW_MAX_EM` 은 *"화살표가
# 아예 없다"* 를 잡는 자라 넉넉하고, **거리는 이 자가 따로 잰다** — 둘을 한 자로 묶으면 어느 쪽
# 결함인지 진단이 섞인다(2026-08-06 실측: ch04 3건이 화살표는 있는데 이름만 2.1~3.1em 떨어져 있었다).
# ★ 2026-09-24 — 값을 1.0em → **0.5em** 으로 내렸다(설계도 `2026-09-24-전전-ch01-E10-E26-설계도.md`
# 4절, 사용자 판정 *"절반으로"*, 반대 근거 없음). 허용도 절반(±0.5em → ±0.25em)으로 따라 내렸다 —
# 예전 상한(1.5em)을 그대로 두면 옛 결함(2.1~3.1em)의 일부가 다시 통과한다.
AXIS_NAME_GAP_EM = 0.5
AXIS_NAME_GAP_TOL_EM = 0.25     # 이만큼 벗어나면 신고 (0.25~0.75em 통과)


def _triangle_apex(nums):
    """채운 삼각형의 **꼭짓점** — 가장 짧은 변의 맞은편 점. 순수 함수.

    ★ 열린 날 2026-08-06. 처음에는 *"이 리포는 꼭짓점을 `M` 으로 먼저 쓴다"* 고 가정했는데
      **틀렸다.** 생성기가 뽑은 삽화(`M76 44 L71.5 54 L80.5 54 Z`)는 그렇지만, 손으로 그린
      것은 밑변을 먼저 쓴다(`M328 105 L340 110 L328 115 Z` — 꼭짓점은 **가운데** 점이다).
      그 가정으로 잰 거리가 실제와 달랐고, 그대로 라벨을 옮겼으면 엉뚱한 자리에 놓았을 것이다.
      화살촉은 이등변삼각형이므로 **밑변이 가장 짧다** — 표기 순서와 무관한 이 성질로 잡는다.
    """
    pts = [(float(nums[i]), float(nums[i + 1])) for i in range(0, 6, 2)]
    sides = [(_distance(pts[i], pts[(i + 1) % 3]), (i + 2) % 3) for i in range(3)]
    return pts[min(sides)[1]]


def _axis_name_gaps(svg):
    """(x, y, fs, 가장 가까운 화살촉까지 거리, 그 화살촉) — 두 자가 함께 쓰는 실측. 순수 함수."""
    apexes = []
    for m in re.finditer(r"<path([^>]*?)/?>", svg):
        attrs = m.group(1)
        fill = (_attr(attrs, "fill") or "").strip().lower()
        if not fill or fill == "none":
            continue
        dstr = _attr(attrs, "d", "")
        if not _is_triangle_path(dstr, closed=True):
            continue
        nums = re.findall(r"-?(?:\d+(?:\.\d*)?|\.\d+)", dstr)
        if len(nums) >= 6:
            apexes.append(_triangle_apex(nums))
    out = []
    for m in re.finditer(r"<text([^>]*)>", svg):
        attrs = m.group(1)
        if "axis-name" not in (_attr(attrs, "class") or ""):
            continue
        try:
            point = (float(_attr(attrs, "x", "0")), float(_attr(attrs, "y", "0")))
        except (TypeError, ValueError):
            continue
        own = _attr(attrs, "font-size")
        fs = (float(own) if own and re.fullmatch(r"\d+(?:\.\d*)?", own)
              else (_inherited_font_size(svg, m.start()) or 12.0))
        best = min(apexes, key=lambda p: _distance(point, p)) if apexes else None
        if best is not None and point[1] > best[1] + 0.5 * fs and abs(point[0] - best[0]) < fs:
            # 아래로 향하는 축(예: 모어원 τ 축) 끝 아래 글자는 기준선(y)이 글자 바닥이라 위쪽 가장자리(y − ascent)까지를 잰다.
            near = _distance((point[0], point[1] - TEXT_BOX_ASCENT_RATIO * fs), best)
        else:
            near = _distance(point, best) if best else None
        out.append((point[0], point[1], fs, near, best))
    return out


def axis_name_gap_issues(fig_id, svg):
    """축 이름이 화살촉에서 규격(0.5em)만큼 떨어져 있는가. 순수 함수 — 테스트가 부른다.

    ★ 화살표가 **없는** 것은 `axis_arrow_issues` 의 몫이다 — 여기서는 거리만 본다.
      한 자로 묶으면 *"화살표가 없다"* 는 틀린 진단이 거리 결함에 붙는다.
    """
    out = []
    for x, y, fs, near, apex in _axis_name_gaps(svg):
        if near is None or near > AXIS_ARROW_MAX_EM * fs:
            continue                     # 화살표 자체가 없다 — 다른 자의 몫
        em = near / fs if fs else 0.0
        if abs(em - AXIS_NAME_GAP_EM) > AXIS_NAME_GAP_TOL_EM:
            # 화살촉 좌표를 함께 찍는다 — **어디로 옮겨야 하는지**를 말하지 않는 신고는
            # 사람이 좌표를 다시 뒤지게 만든다(AGENTS: 경고가 갈 길을 알려주지 않으면
            # 그 상태가 그대로 유지된다).
            out.append(fig_id + ": [축] 축 이름이 화살촉에서 %.1fem 떨어져 있다 "
                       "(이름 %.0f,%.0f · 화살촉 %.0f,%.0f · 규격 0.5em = %.1fpx · 허용 ±0.25em). "
                       "`docs/삽화-규격.md` 「라벨의 기준 위치」 — 두 축 모두 같은 값이어야 한다"
                       % (em, x, y, apex[0], apex[1], AXIS_NAME_GAP_EM * fs))
    return out


# ── 전지 판 간격 (E15, 설계도 2026-09-24 3절 · 판정 조건 좁힘 2026-09-24 재판정) ─────
# 전지는 생성기(`svg_circuit.battery`)가 없어 손으로 그리다 판 간격이 20 으로 벌어졌다(재발 3회).
# **정본은 생성기다** — 이 값은 `svg_circuit.CAP_PLATE_WIDTH`(판 굵기)·`CAP_GAP`(간격)와 같다.
# 두 상수를 여기 되풀이하는 것은 규칙 16(근거 없는 숫자)의 예외로 본다 — checks_svg 는 도구쪽
# (svg_circuit)을 임포트하지 않는다(그쪽이 이미 이 파일을 임포트해 순환이 생긴다). 값이 갈리면
# `test_svg_generators_pass_their_own_rulers` 부류의 대조 테스트가 잡는다(생성기 출력을 이 자로 잰다).
#
# ★★ 재판정 2026-09-24 — **폭 고정 필터(3.0)만으로는 회로가 아닌 삽화까지 「길이 다른 평행선
#   둘」로 잡혔다**(응용열·열역학 실측, 전 과목 빌드 0건 목표가 안 됐다). 판을 회로 기호로
#   **구조로** 좁힌다 — 셋 다 만족해야 후보다:
#   ⑴ 두 판 각각의 중점에 **수직으로 닿는 리드**가 있다(`svg_circuit.battery` 출력 형태 그대로).
#   ⑵ 판 간격이 `BATTERY_GAP_CAP_EM` 을 넘으면 **아예 후보가 아니다**(그 이상은 우연히 평행한
#      무관한 선이다) — 규격 위반이 아니라 「전지가 아니다」.
#   ⑶ 판 굵기가 자기 리드의 굵기 **이상**이고 두 판의 굵기가 서로 **같다**.
#   폭을 특정 값(3.0)에 고정하지 않은 것은 이 조건이면 값과 무관하게 회로 기호만 남기 때문이다.
BATTERY_GAP_SCREEN_PX = 8.0      # = svg_circuit.CAP_GAP, 화면 실효 px(0.5em, 16px 기준)
# 고른 값(잰 값 아님) — 간격 자체(8px)의 1/4. 좁히면 생성기 반올림(소수 둘째 자리)에도 오탐이 나고,
# 넓히면 옛 손그림(간격 20 = 규격의 2.5배)이 빠져나간다.
BATTERY_GAP_TOL_PX = 2.0
# 고른 값(잰 값 아님, 재판정 2026-09-24) — 1.5em(16px 기준 24px). 이보다 멀리 떨어진 평행선
# 한 쌍은 전지 판일 수 없다(전지 판은 붙어 있는 소자다) — 규격 위반이 아니라 후보에서 뺀다.
BATTERY_GAP_CAP_EM = 1.5
# 두 판이 같은 전지의 짝인지 가르는 문턱 — 손으로 정한 값(잰 값 아님):
# ⑴ 평행 판정은 각도차 ~11.5°(코사인 0.98) 이내 — 렌더 반올림 오차보다 넉넉하게 잡았다.
BATTERY_PARALLEL_COS_MIN = 0.98
# ⑵ 길이비가 이보다 크면(=비슷하면) 커패시터로 보고 뺀다 — 전지만 「긴 판(0.5배 아님)+짧은 판」이
# 다르다(`svg_circuit.BATTERY_SHORT_RATIO` 0.5). 0.9 는 그 0.5 와 「같다(1.0)」 사이의 중간보다도
# 전지 쪽에 가깝게 잡아, 렌더 오차로 길이가 살짝 갈린 커패시터까지 전지로 오인하지 않는다.
BATTERY_LENGTH_RATIO_MAX = 0.9
# 재판정 2026-09-24 — 리드가 판 중점에 「닿았다」로 볼 허용 오차(px). 생성기 좌표가 소수
# 둘째 자리라 0.01 이면 되지만, 손그림은 반올림이 있어 넉넉히 잡는다.
BATTERY_LEAD_TOUCH_PX = 2.0
# 재판정 2026-09-24 — 리드는 판과 **대략 수직**이어야 한다. 코사인 절댓값이 이보다 작으면
# (=각도가 90°에 가까우면) 수직으로 본다. 0.3 은 약 72.5° 이상 벌어지면 수직으로 치는 값
# — 완전한 직각(0)만 요구하면 렌더 반올림에도 오탐(=미인식)이 난다.
BATTERY_LEAD_PERP_COS_MAX = 0.3


def _straight_segments(svg):
    """모든 **홑 선분**(`<path>`·`<line>`) — (선분, 굵기). 판·리드 후보 전부. 순수 함수.

    ★ 열린 날 2026-09-24(세션 3 신고, `fig-ee03-mesh-current` 오탐) — **저항 리드를 판으로
      읽었다.** `svg_circuit.resistor()` 는 리드+지그재그+리드를 **한 `<path>` 로 잇는다**
      (다중 세그먼트). `battery`·`capacitor` 의 판·리드는 각각 **독립된 두 점짜리 path/line**
      이다. 그래서 그 요소가 정확히 **선분 하나**(두 점)일 때만 후보로 본다 — 다중 세그먼트
      path 의 부분 선분(저항 리드처럼)은 그 path 통째로 제외한다.
    """
    out = []
    for m in re.finditer(r"<(path|line)\b([^>]*?)/?>", svg):
        tag, attrs = m.group(1), m.group(2)
        try:
            width = float(_attr(attrs, "stroke-width", "0") or 0)
        except ValueError:
            continue
        if tag == "line":
            seg = (float(_attr(attrs, "x1", "0")), float(_attr(attrs, "y1", "0")),
                  float(_attr(attrs, "x2", "0")), float(_attr(attrs, "y2", "0")))
        else:
            dstr = _attr(attrs, "d")
            segs = _path_polyline(dstr) if dstr else []
            if len(segs) != 1:
                continue                              # 다중 세그먼트 — 판·리드가 아니라 부품 몸통이다
            seg = segs[0]
        x1, y1, x2, y2 = seg
        length = math.hypot(x2 - x1, y2 - y1)
        if length > 1e-6:
            out.append({"mid": ((x1 + x2) / 2.0, (y1 + y2) / 2.0), "len": length,
                        "seg": seg, "width": width})
    return out


def _lead_width(candidate, mid, others):
    """`mid`(판 중점)에 수직으로 닿는 리드가 있으면 그 굵기, 없으면 `None`. 순수 함수."""
    ux, uy = ((candidate["seg"][2] - candidate["seg"][0]) / candidate["len"],
              (candidate["seg"][3] - candidate["seg"][1]) / candidate["len"])
    for other in others:
        if other is candidate:
            continue
        seg, olen = other["seg"], other["len"]
        touches = (_distance((seg[0], seg[1]), mid) <= BATTERY_LEAD_TOUCH_PX
                  or _distance((seg[2], seg[3]), mid) <= BATTERY_LEAD_TOUCH_PX)
        if not touches:
            continue
        vx, vy = (seg[2] - seg[0]) / olen, (seg[3] - seg[1]) / olen
        if abs(ux * vx + uy * vy) <= BATTERY_LEAD_PERP_COS_MAX:
            return other["width"]
    return None


def _ends_free(candidate, others):
    """판의 **양 끝**에 다른 선이 닿지 않는가. 순수 함수.

    ★ 열린 날 2026-09-24(병합 뒤 전체 빌드, 시스템제어 ch02 댐퍼 · 전전 ch01 접지 기호) —
      댐퍼의 컵(긴 판 끝에서 꺾여 나가는 두 선)과 접지 위의 도선(양 끝이 저항 리드와 이어짐)은
      「길이 다른 평행선 + 중점 수직 리드」까지 전지와 같다. 전지 판만이 **끝이 자유**다 —
      판 끝에서 이어지는 선이 있으면 판이 아니라 부품 몸통·도선이다.
    """
    x1, y1, x2, y2 = candidate["seg"]
    for other in others:
        if other is candidate:
            continue
        for end in ((x1, y1), (x2, y2)):
            seg = other["seg"]
            if (_distance((seg[0], seg[1]), end) <= BATTERY_LEAD_TOUCH_PX
                    or _distance((seg[2], seg[3]), end) <= BATTERY_LEAD_TOUCH_PX):
                return False
    return True


def battery_plate_gap_issues(fig_id, svg):
    """전지 기호(길이 다른 평행 판 둘, 각각 수직 리드가 있음)의 판 간격이 규격(0.5em)과 다른
    자리. 순수 함수 — 테스트가 부른다.

    ★ **커패시터는 대상이 아니다** — 두 판의 길이가 같아 `BATTERY_LENGTH_RATIO_MAX` 문턱에 걸리지
      않는다. 「길이가 다른 판 둘」이 전지만의 표지다(설계도 3절).
    ★ 재판정 2026-09-24 — 굵기를 특정 값에 고정하지 않고 **회로 기호의 구조**(수직 리드 · 간격
      상한 · 판–리드 굵기 관계) 셋을 전부 요구한다(위 상수 블록 주석이 정본). 회로가 아닌 삽화의
      우연한 평행선(응용열·열역학 실측)은 리드가 없거나 간격이 멀어 후보에서 빠진다.
    """
    segs = _straight_segments(svg)
    if len(segs) < 2:
        return []
    vb = _attr(svg[svg.find("<svg"):svg.find(">") + 1], "viewBox")
    try:
        view_width = float(vb.split()[2]) if vb else VIEWER_FIGURE_WIDTH
    except (ValueError, IndexError):
        view_width = VIEWER_FIGURE_WIDTH
    # ★ 재판정 2026-09-24 — `screen_scale()` 은 「화면 실효 px → SVG px」배율(`vb_width/612`)이다.
    #   거꾸로 SVG px 를 화면 실효 px 로 내리려면 **나눠야** 한다(같은 파일 3641행 주석이 정본:
    #   "SVG px × (1/scale) = 화면 실효 px"). 옛 코드가 곱해 viewBox 가 612 에서 먼 삽화일수록
    #   간격을 틀리게 쟀다(640 은 4.6 % 차이라 안 드러났다) — 여기서 바로잡는다.
    scale = 1.0 / screen_scale(view_width)
    gap_cap = BATTERY_GAP_CAP_EM * 16.0
    out = []
    for i, a in enumerate(segs):
        for b in segs[i + 1:]:
            (ax1, ay1, ax2, ay2), (bx1, by1, bx2, by2) = a["seg"], b["seg"]
            ux, uy = (ax2 - ax1) / a["len"], (ay2 - ay1) / a["len"]
            vx, vy = (bx2 - bx1) / b["len"], (by2 - by1) / b["len"]
            if abs(ux * vx + uy * vy) < BATTERY_PARALLEL_COS_MIN:
                continue                          # 평행이 아니다 — 판 짝이 아니다
            ratio = min(a["len"], b["len"]) / max(a["len"], b["len"])
            if ratio > BATTERY_LENGTH_RATIO_MAX:
                continue                          # 길이가 비슷하다 — 커패시터, 이 자의 대상이 아니다
            if abs(a["width"] - b["width"]) > 0.05:
                continue                          # ⑶ 두 판은 굵기가 같아야 한다
            dx, dy = b["mid"][0] - a["mid"][0], b["mid"][1] - a["mid"][1]
            if math.hypot(dx, dy) > a["len"] + b["len"]:
                continue                          # 너무 멀다 — 같은 부품이 아니다
            nx, ny = -uy, ux                       # 판의 법선 — 간격은 이 방향으로 잰다
            gap = abs(dx * nx + dy * ny) * scale
            if gap > gap_cap:
                continue                          # ⑵ 이만큼 떨어지면 전지 판일 수 없다 — 후보 아님
            lead_a = _lead_width(a, a["mid"], segs)
            lead_b = _lead_width(b, b["mid"], segs)
            if lead_a is None or lead_b is None:
                continue                          # ⑴ 수직 리드가 없다 — 회로 기호가 아니다
            if not (_ends_free(a, segs) and _ends_free(b, segs)):
                continue                          # ⑷ 판 끝에 다른 선이 닿는다 — 댐퍼 컵·도선이다
            if a["width"] < lead_a - 0.05 or b["width"] < lead_b - 0.05:
                continue                          # ⑶ 판이 자기 리드보다 가늘면 판이 아니다
            if abs(gap - BATTERY_GAP_SCREEN_PX) > BATTERY_GAP_TOL_PX:
                out.append(fig_id + ": [전지] 판 간격이 %.1fpx 다(규격 %.0fpx=0.5em · 허용 ±%.0fpx) — "
                           "`svg_circuit.battery()` 로 다시 그릴 것"
                           % (gap, BATTERY_GAP_SCREEN_PX, BATTERY_GAP_TOL_PX))
    return out


# ── 회로 소자 비율(자 `circuit-part-ratio`, 규격 「회로 소자」 절 · 2026-09-25 E43) ──
# 고른 값: 지그재그 꼭짓점 간격 상한(화면 px). 새 저항 40/9 ≈ 4.4(화면 4.25)는 통과, 옛 44/7 ≈ 6.3(화면 6.0)은 걸린다.
CIRCUIT_ZIG_PITCH_MAX_PX = 5.0
# 전원 지름 ≤ 저항 몸통 × 이 비(`svg_circuit.SRC_DIAM_RATIO` 와 같은 값). 그림에 저항이 없으면 기준 몸통 40.
CIRCUIT_SRC_DIAM_RATIO = 0.7
CIRCUIT_REF_BODY = 40.0      # 잰 값: `svg_circuit.RES_BODY` — 저항 없는 그림의 전원 지름 기준
# 고른 값: 반올림(0.01)·손그림 정수 좌표를 덮고, 지름 26.4 한계와 옛 34 사이를 가르는 여유.
CIRCUIT_SRC_DIAM_TOL = 1.0
# 전원 끝 리드의 하한 — 규격 여백 0.5em(8.5)에 조금 못 미치는 8. 이보다 짧은 리드 끝이 가로지르는 도선에 닿으면
# 「동그라미가 꺾인 도선에 바로 앉았다」로 본다(E43 사용자 「원 끝점을 수평선에 닿게 해야 했어?」).
CIRCUIT_SRC_LEAD_MIN = 8.0
_CIRCUIT_TOUCH = 1.5         # 고른 값: 끝점이 「닿았다」로 볼 거리 — 손그림 반올림(0.5)과 선 반굵기(1)
# 회로 표지 「저항값」 — 숫자 뒤 Ω(10 Ω · 1.5 kΩ). 홀로 선 Ω 는 각속도일 수 있다(동역학 ch16 「Ω = 5 rad/s」 오탐).
_OHM_VALUE = re.compile(r"\d\s*[kmMμ]?Ω")


def _chains(svg):
    """직선 꺾은선 전부 — `<line>` · `<polyline>` · 절대 `M/L/H/V` 만 쓴 `<path>`. [[점…]]. 순수 함수.
    못 보는 것: transform · 상대 명령 · 곡선(회로 도선은 생성기·손그림 모두 절대 직선이다)."""
    out = []
    for m in re.finditer(r"<line\b([^>]*?)/?>", svg):
        a = m.group(1)
        try:
            out.append([(float(_attr(a, "x1", "0")), float(_attr(a, "y1", "0"))),
                        (float(_attr(a, "x2", "0")), float(_attr(a, "y2", "0")))])
        except ValueError:
            continue
    for m in re.finditer(r"<polyline\b([^>]*?)/?>", svg):
        nums = [float(v) for v in re.findall(r"-?\d+(?:\.\d+)?", _attr(m.group(1), "points", "") or "")]
        if len(nums) >= 4:
            out.append(list(zip(nums[0::2], nums[1::2])))
    for m in re.finditer(r"<path\b([^>]*?)/?>", svg):
        d = _attr(m.group(1), "d", "") or ""
        if not re.fullmatch(r"[MLHV\d\s.,-]+", d) or not d.strip().startswith("M"):
            continue
        pts, cur = [], (0.0, 0.0)
        for cmd, args in re.findall(r"([MLHV])([^MLHV]*)", d):
            v = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", args)]
            if cmd in "ML":
                for x, y in zip(v[0::2], v[1::2]):
                    cur = (x, y)
                    pts.append(cur)
            elif cmd == "H" and v:
                cur = (v[-1], cur[1])
                pts.append(cur)
            elif cmd == "V" and v:
                cur = (cur[0], v[-1])
                pts.append(cur)
        if len(pts) >= 2:
            out.append(pts)
    return out


def _rect_gap(a, b):
    """축 정렬 사각형 둘 사이 최단 거리(겹치면 0)."""
    dx = max(b[0] - a[2], a[0] - b[2], 0.0)
    dy = max(b[1] - a[3], a[1] - b[3], 0.0)
    return math.hypot(dx, dy)


def _zigzag_boxes(svg):
    """저항(또는 스프링) 지그재그 몸통의 (축, 상자) — 리드를 뺀 꼭짓점들의 바깥 상자. 순수 함수."""
    out = []
    for pts in _chains(svg):
        if _zigzags([pts]):
            axis = _zigzags([pts])[0][0]
            body = pts[1:-1]
            out.append((axis, (min(p[0] for p in body), min(p[1] for p in body),
                               max(p[0] for p in body), max(p[1] for p in body))))
    return out


# 자기 소자 이름표의 붙음 하한(잉크). 짝 라벨 자 `LABEL_PAIR_MIN_EM` 과 같은 0.25em — 그보다 붙으면 글자가 소자에 닿아 보인다.
OWN_PART_LABEL_GAP_MIN_EM = 0.25
# 아래로 내려가는 글자(디센더)가 있으면 잉크 아래 끝을 상자 그대로 둔다. 한글은 글꼴마다 baseline 아래로 내려가 넣었다.
_DESCENDER_RE = re.compile(r"[gjpqyQ,;()\[\]{}|_μβγηρφχψζξ가-힣]")


def text_ink_box(it, box):
    """글자 상자의 아래 끝을 잉크로 — 디센더가 없으면 baseline + 잉크 descent + 아래첨자 내림(dy 합).
    못 보는 것: 돌아간 글자(상자 그대로) · 위첨자의 올림(위 끝은 상자 그대로)."""
    s = re.sub(r"<[^>]+>", "", it.get("raw", it["s"]))
    if it.get("mat") is not None or _DESCENDER_RE.search(s):
        return box
    drop = sum(float(v) for v in re.findall(r"dy=['\"](-?[\d.]+)", it.get("raw", "")) if float(v) > 0)
    return (box[0], box[1], box[2], min(box[3], it["y"] + it["fs"] * BOX_INK_DESCENT + drop))


def _zigzags(chains):
    """저항 지그재그 — 리드 둘이 한 축 위에 있고 가운데 꼭짓점(≥5)이 축 양쪽을 번갈아 같은 거리로 오간다.
    [(축 방향 'h'|'v', 몸통 길이, 평균 꼭짓점 간격, 첫 리드 끝, 끝 리드 끝)]. 순수 함수."""
    out = []
    for pts in chains:
        if len(pts) < 7:
            continue
        (x0, y0), (x1, y1), (xa, ya), (xb, yb) = pts[0], pts[1], pts[-2], pts[-1]
        if abs(y0 - y1) < 0.6 and abs(ya - yb) < 0.6 and abs(y0 - yb) < 0.6:
            axis, along, off = "h", [p[0] for p in pts[2:-2]], [p[1] - y0 for p in pts[2:-2]]
        elif abs(x0 - x1) < 0.6 and abs(xa - xb) < 0.6 and abs(x0 - xb) < 0.6:
            axis, along, off = "v", [p[1] for p in pts[2:-2]], [p[0] - x0 for p in pts[2:-2]]
        else:
            continue
        if len(off) < 5 or min(abs(o) for o in off) < 3.0:
            continue
        amp = sum(abs(o) for o in off) / len(off)
        if any(abs(abs(o) - amp) > 0.2 * amp for o in off):
            continue
        if any(off[i] * off[i + 1] >= 0 for i in range(len(off) - 1)):
            continue
        gaps = [abs(along[i + 1] - along[i]) for i in range(len(along) - 1)]
        body = abs((xa - x1) if axis == "h" else (ya - y1))
        out.append((axis, body, sum(gaps) / len(gaps), pts[0], pts[-1]))
    return out


def circuit_part_ratio_issues(fig_id, svg):
    """회로 소자 비율 규격(`docs/삽화-규격.md` 「회로 소자」) 위반. 순수 함수 — 테스트가 부른다.

    잰 것: ⑴ 저항 지그재그 꼭짓점 간격(화면 px) ⑵ 전원 동그라미 지름 : 저항 몸통 ⑶ 전원 끝 리드가 꺾인 도선에 바로 앉음.
    전원 = 채운 동그라미로 **양 극점에서 축 방향 리드가 나가는** 것(또는 한쪽 리드 + 다른 극점이 가로 도선에 닿음).
    회로 표지(전원 · 「Ω」 글자) 가 없는 그림의 지그재그(스프링)는 안 본다.
    못 보는 것: transform 안의 도형 · 곡선 도선 · 가로로 누운 전원(극점 축이 가로인 것은 세로와 같게 잰다).
    """
    chains = _chains(svg)
    vb = _attr(svg[svg.find("<svg"):svg.find(">") + 1], "viewBox")
    try:
        view_width = float(vb.split()[2]) if vb else VIEWER_FIGURE_WIDTH
    except (ValueError, IndexError):
        view_width = VIEWER_FIGURE_WIDTH
    to_screen = 1.0 / screen_scale(view_width)
    sources = _circuit_sources(svg, chains)
    if not sources and not _OHM_VALUE.search(svg):
        return []
    return _circuit_part_findings(fig_id, chains, sources, to_screen)


def _circuit_sources(svg, chains):
    """전원 동그라미 — [(cx, cy, r, {극 부호: (리드, 가로 도선 닿음)})]. 순수 함수(`circuit_part_ratio_issues` 주석)."""
    ends = []                                    # (끝점, 이웃점, 사슬 전체) — 극점에 닿은 선 찾기
    for pts in chains:
        ends.append((pts[0], pts[1], pts))
        ends.append((pts[-1], pts[-2], pts))
    text_at = []
    for m in re.finditer(r"<text\b([^>]*)>", svg):
        try:
            text_at.append((float(_attr(m.group(1), "x", "nan")), float(_attr(m.group(1), "y", "nan"))))
        except ValueError:
            continue
    circles = []
    for m in re.finditer(r"<circle\b([^>]*?)/?>", svg):
        a = m.group(1)
        fill = (_attr(a, "fill") or "").strip().lower()
        try:
            cx, cy, r = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0")), float(_attr(a, "r", "0"))
        except ValueError:
            continue
        circles.append((cx, cy, r, fill))
    sources = []
    for cx, cy, r, fill in circles:
        if fill in ("", "none") or not 6.0 <= r <= 40.0:
            continue
        if any(abs(tx - cx) < r and abs(ty - 6.0 - cy) < r for tx, ty in text_at):
            continue                              # 글자가 든 동그라미 — 계기(V·A)·기관(A·B)이지 전원이 아니다
        # 중심 피벗 점(작은 동심원)이 있는 동그라미는 압력계·유량계 같은 바늘 계기이지 전원이 아니다
        # (2026-12-07 유체역학 ch08 tb-8-121 수직 벤투리 압력계 오탐 수리).
        if any(r2 < r and r2 <= max(3.5, 0.25 * r) and math.hypot(cx2 - cx, cy2 - cy) <= 2.0
               for cx2, cy2, r2, _ in circles):
            continue
        poles = {}
        for sgn in (-1.0, 1.0):
            pole = (cx, cy + sgn * r)
            lead = next((pe for pe in ends if _distance(pe[0], pole) <= _CIRCUIT_TOUCH
                         and abs(pe[1][0] - cx) < 0.6 and (pe[1][1] - cy) * sgn > 0), None)
            rail = any(_distance(p, pole) <= _CIRCUIT_TOUCH and abs(q[1] - p[1]) < 0.6 and abs(q[0] - p[0]) > 0.6
                       for pts in chains for p, q in zip(pts, pts[1:] + pts[-2:-1]))
            poles[sgn] = (lead, rail)
        n_lead = sum(1 for v in poles.values() if v[0])
        n_rail = sum(1 for v in poles.values() if v[1])
        if n_lead == 2 or (n_lead == 1 and n_rail == 1):
            sources.append((cx, cy, r, poles))
    return sources


def _circuit_part_findings(fig_id, chains, sources, to_screen):
    out = []
    zigs = _zigzags(chains)
    for axis, body, pitch, p0, _p1 in zigs:
        if pitch * to_screen > CIRCUIT_ZIG_PITCH_MAX_PX:
            out.append(fig_id + ": [회로 소자] 저항 지그재그 꼭짓점 간격 %.1fpx(화면) > %.1f — `svg_circuit.resistor()` 로"
                       " 다시 찍을 것 (%.0f, %.0f)" % (pitch * to_screen, CIRCUIT_ZIG_PITCH_MAX_PX, p0[0], p0[1]))
    body = max([z[1] for z in zigs] or [CIRCUIT_REF_BODY])
    for cx, cy, r, poles in sources:
        if 2.0 * r > CIRCUIT_SRC_DIAM_RATIO * body + CIRCUIT_SRC_DIAM_TOL:
            out.append(fig_id + ": [회로 소자] 전원 지름 %.0f > 저항 몸통 %.0f × %.2f — 전원이 저항보다 크게 읽힌다 (%.0f, %.0f)"
                       % (2.0 * r, body, CIRCUIT_SRC_DIAM_RATIO, cx, cy))
        for sgn, (lead, rail) in poles.items():
            short_lead = False
            if lead:
                far = lead[1]
                length = abs(far[1] - (cy + sgn * r))
                if length < CIRCUIT_SRC_LEAD_MIN and len(lead[2]) == 2:
                    short_lead = any(_distance(p, far) <= _CIRCUIT_TOUCH and abs(q[1] - p[1]) < 0.6
                                     and abs(q[0] - p[0]) > 0.6
                                     for pts in chains for p, q in zip(pts, pts[1:] + pts[-2:-1]))
            if (rail and not lead) or short_lead:
                out.append(fig_id + ": [회로 소자] 전원 끝이 꺾인 도선에 바로 닿는다 — 동그라미를 세로 구간 가운데로"
                           " 옮겨 위아래 리드를 남길 것 (%.0f, %.0f)" % (cx, cy))
                break
    return out


BOUNDARY_INSET_PX = 3.0      # 고른 값: 소자가 사각 변 위(도선 고리)가 아니라 안쪽에 있다고 볼 거리 — 선 굵기 2 + 반올림


def boundary_dashed_issues(fig_id, svg):
    """회로 그림의 경계(관찰 영역) 사각이 실선인 자리(`docs/삽화-규격.md` 「회로 소자」 · E22). 순수 함수.

    경계 = 채움 없는 사각(`<rect>` 또는 네 꼭짓점 닫힌 `<path>`)으로 **저항·전원을 안쪽에 품은 것** — 도선 고리는
    소자가 변 위에 있어 안 걸린다. 실선 = `stroke-dasharray` 없음. 회로 표지(저항 지그재그·「Ω」)가 없는 그림은 안 본다.
    못 보는 것: transform 안의 사각 · 둥근 모양(원·타원) 경계 · 부모 `<g>` 에서 물려받은 dasharray.
    """
    chains = _chains(svg)
    zigs = _zigzags(chains)
    circles = []
    for m in re.finditer(r"<circle\b([^>]*?)/?>", svg):
        try:
            r = float(_attr(m.group(1), "r", "0"))
            if 6.0 <= r <= 40.0 and (_attr(m.group(1), "fill") or "none") not in ("none", ""):
                circles.append((float(_attr(m.group(1), "cx", "0")), float(_attr(m.group(1), "cy", "0"))))
        except ValueError:
            continue
    # 회로 표지 = 저항값(`_OHM_VALUE`) 또는 전원(양 극점 리드, `_circuit_sources`). 지그재그·채운 동그라미만으로는 스프링·질량일 수
    # 있다(전 과목 실행 두 번: 동역학 ch16 q05 가 지그재그만으로도, 지그재그 + 동그라미로도 걸렸다).
    if not _OHM_VALUE.search(svg) and not _circuit_sources(svg, chains):
        return []
    marks = [((p0[0] + p1[0]) / 2.0, (p0[1] + p1[1]) / 2.0) for _a, _b, _p, p0, p1 in zigs] + circles
    rects = []
    for m in re.finditer(r"<rect\b([^>]*?)/?>", svg):
        a = m.group(1)
        try:
            x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
            w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        except ValueError:
            continue
        rects.append((a, (x, y, x + w, y + h)))
    for m in re.finditer(r"<path\b([^>]*?)/?>", svg):
        a = m.group(1)
        d = _attr(a, "d", "") or ""
        if not re.fullmatch(r"\s*M[\d\s.,-]+(L[\d\s.,-]+){3}Z\s*", d):
            continue
        v = [float(t) for t in re.findall(r"-?\d+(?:\.\d+)?", d)]
        xs, ys = v[0::2], v[1::2]
        if len(set(round(t, 1) for t in xs)) == 2 and len(set(round(t, 1) for t in ys)) == 2:
            rects.append((a, (min(xs), min(ys), max(xs), max(ys))))
    out = []
    for a, (x0, y0, x1, y1) in rects:
        fill = (_attr(a, "fill") or "").strip().lower()
        stroke = (_attr(a, "stroke") or "").strip().lower()
        if fill not in ("none", "transparent") or stroke in ("", "none") or "dasharray" in a:
            continue
        inside = [p for p in marks if x0 + BOUNDARY_INSET_PX < p[0] < x1 - BOUNDARY_INSET_PX
                  and y0 + BOUNDARY_INSET_PX < p[1] < y1 - BOUNDARY_INSET_PX]
        if inside:
            out.append(fig_id + ": [경계] 소자를 품은 경계 사각이 실선이다 — 실선은 실물(도선), 경계·보조는 점선"
                       " (stroke-dasharray) (%.0f, %.0f)" % (x0, y0))
    return out


def axis_arrow_issues(fig_id, svg, *, require_l_axes=False):
    """축 이름을 선언했는데 그 축에 방향 화살표가 없는 자리(`require_l_axes=True` 면 모든 L자 축 화살촉·정렬까지 강제). 순수 함수."""
    svg_d = _drawable(svg or "")
    apexes = []
    for tag in ("path", "polygon"):
        for m in re.finditer(r"<" + tag + r"([^>]*?)/?>", svg_d):
            attrs = m.group(1)
            fill = (_effective(svg_d, m.start(), attrs, "fill") or "").strip().lower()
            if not fill or fill in ("none", "transparent"):
                continue
            pts = _triangle_points(tag, attrs)
            if not pts:
                continue
            mat = _element_matrix(svg_d, m.start(), attrs)
            pts = [_moved_point(mat, p) for p in pts]
            sides = [(_distance(pts[i], pts[(i + 1) % 3]), (i + 2) % 3) for i in range(3)]
            apexes.append(pts[min(sides)[1]])
    out = []
    for m in re.finditer(r"<text([^>]*)>", svg_d):
        attrs = m.group(1)
        if "axis-name" not in (_attr(attrs, "class") or ""):
            continue
        try:
            point = (float(_attr(attrs, "x", "0")), float(_attr(attrs, "y", "0")))
        except (TypeError, ValueError):
            continue
        own = _attr(attrs, "font-size")
        fs = (float(own) if own and re.fullmatch(r"\d+(?:\.\d*)?", own)
              else (_inherited_font_size(svg_d, m.start()) or 12.0))
        near = min((_distance(point, p) for p in apexes), default=None)
        if near is None or near > AXIS_ARROW_MAX_EM * fs:
            out.append(
                fig_id + ": [축] 축 이름 옆에 방향 화살표가 없다 — "
                + repr(_attr(attrs, "x", "?")) + "," + repr(_attr(attrs, "y", "?"))
                + (" (가장 가까운 화살촉이 %.0fpx, 상한 %.0f)" % (near, AXIS_ARROW_MAX_EM * fs)
                   if near is not None else " (이 삽화에 채운 삼각형이 하나도 없다)")
                + ". AGENTS 삽화 표준: 축에는 양의 방향 화살표와 물리량 기호를 붙이고,"
                  " 축 이름은 화살촉 끝에서 0.5~1.0em 에 둔다")
    if require_l_axes:
        out.extend(l_axis_arrowhead_issues(fig_id, svg))
    return out


# ── 화살촉 이음매 ──────────────────────────────────────────────────────────
# 열린 날 2026-08-07. 사용자: *"왜캐 화살표랑 막대 붙는 부분 약간 흰색 보이는게 불편하게
# 느껴지지"* → 어느 삽화냐고 묻자 *"이건 뭔 삽화든 다 동일해."*
#
# ★ 그 대답이 진단이다 — **한 삽화의 좌표 실수가 아니라 규격 자체가 만든 것**이다.
#   AGENTS 삽화 표준이 *"선 끝 = 삼각형 밑변 중앙"* 을 못 박아 두어서, 모든 화살표에서
#   축선의 끝 좌표와 화살촉 밑변의 y 가 **정확히 같다**(실측 `fig-d-piston-balance`:
#   주황 축선 `y2=100` ↔ 밑변 `y=100`, 파랑 `146`↔`146`).
#   맞닿은 두 도형은 렌더러가 **따로** 안티에일리어싱하므로 경계 픽셀이 어느 쪽에서도
#   불투명해지지 못하고 배경이 실선처럼 비친다. 삽화는 컨테이너에 맞춰 정수가 아닌 배율로
#   그려지므로(예 612/380 = 1.611) 그 경계는 늘 픽셀 중간에 떨어진다 — 그래서 **전 삽화 공통**이다.
#
# ★★ 처방은 좌표를 옮기는 것이 아니라 **겹치는 것**이다. 화살촉에 자기 fill 과 같은 색의
#   가는 테두리를 두르면 도형이 사방으로 조금 커져 축선과 겹친다 — 겹친 자리는 두 도형이
#   같은 색이라 눈에 안 보이고, 이음매만 사라진다. 축선 끝 좌표를 건드리지 않으므로
#   *"선 끝 = 밑변 중앙"* 규격도 그대로 산다(둘은 충돌하지 않는다).
# ☞ `stroke-linejoin='round'` 가 필수다. 기본값 miter 로 두면 화살촉의 뾰족한 꼭짓점에서
#   테두리가 길게 삐져나와(마이터 스파이크) 촉이 바늘처럼 보인다.
ARROW_SEAM_STROKE = 0.75      # 화살촉을 자기 색으로 두르는 굵기(SVG px) — 사방 0.375px 확장


def _elements_with_effective_fill(svg):
    """(태그 전체, 속성 문자열, 유효 fill) — `<g fill='…'>` 상속을 반영한다. 순수 함수.

    화살촉은 `<g fill='#b5602c'><path …/></g>` 로 묶어 그리는 경우가 많아, path 자신의
    `fill` 만 보면 **절반을 놓친다**(z-order 검사가 같은 이유로 한 번 뚫린 적이 있다).
    """
    stack, out = [], []
    for m in re.finditer(r"<(/?)([A-Za-z]+)([^>]*?)(/?)>", svg):
        closing, tag, attrs, selfclose = m.groups()
        if tag == "g":
            if closing:
                if stack:
                    stack.pop()
            elif not selfclose:
                stack.append((_attr(attrs, "fill") or "").strip())
            continue
        if closing:
            continue
        eff = (_attr(attrs, "fill") or "").strip()
        if not eff:
            for f in reversed(stack):
                if f:
                    eff = f
                    break
        out.append((m.group(0), attrs, eff))
    return out


def arrowhead_seam_hits(svg):
    """자기 색 테두리가 없는 화살촉 (태그 전체, 유효 fill). 순수 함수 — 도구·검사가 함께 쓴다."""
    hits = []
    for whole, attrs, fill in _elements_with_effective_fill(svg):
        if not whole.startswith("<path"):
            continue
        if not fill or fill.lower() == "none":
            continue
        # 그라데이션·패턴 fill 은 건너뛴다 — 같은 `url(#…)` 을 stroke 에 주면 테두리가
        # 도형과 다른 색으로 칠해져(그라데이션의 좌표계가 stroke 에 다시 적용된다) 되레 띠가 생긴다.
        if fill.lower().startswith("url("):
            continue
        if not _is_triangle_path(_attr(attrs, "d", ""), closed=True):
            continue
        stroke = (_attr(attrs, "stroke") or "").strip().lower()
        if stroke and stroke != "none":
            continue                      # 이미 둘렀거나, 테두리를 의도한 도형이다
        hits.append((whole, fill))
    return hits


def arrowhead_seam_issues(fig_id, svg):
    """C38 — 화살촉에 자기 색 테두리가 없는 자리(위 주석이 정본). 순수 함수 — 테스트가 부른다."""
    return [
        fig_id + ": [화살촉] 자기 색 테두리가 없다 — 선 끝과 밑변이 같은 좌표라 렌더러가"
        " 둘을 따로 안티에일리어싱해 **접합부에 배경이 실선처럼 비친다**."
        " stroke=<fill> · stroke-width=%g · stroke-linejoin='round' 를 붙일 것"
        " (`python tools/fix_arrow_seam.py --apply`)" % ARROW_SEAM_STROKE
        for _ in arrowhead_seam_hits(svg)]


# ★ 화살촉 축 ↔ 몸통 방향 (열린 2026-11-22 · 이 부류 두 번째 — 고체 ch02 fig-force-elements).
#   손으로 짠 화살표가 몸통(<line>)은 작용선과 다른 각도로 두고 **머리만 `transform='rotate(θ px py)'`** 로 돌려
#   작용선에 맞추면, 몸통 −19.7° · 머리 −20.8° 처럼 어긋나 머리가 몸통 위에 얹힌 듯 보인다. 그 그림은 G1
#   (`_arrowhead_connection_issues`)도 통과했다 — G1 은 변환 **전** 좌표로 «선 끝이 밑변 중앙인가» 를 재서, 돌리기 전
#   머리에는 몸통이 딱 맞았다(스킬 svg-checker-blind-spots 사고 ①의 되풀이). 이 자는 머리 세 꼭짓점에
#   변환을 먹인 **뒤의** 축(밑변 중앙→꼭짓점)과 거기 이어진 몸통의 끝 방향을 비교한다.
#   재는 것: 자기 `transform` 이 걸린 채운 삼각형(폴리곤 · M-L-L-Z 경로, 변 40 px 이하) 하나마다, 밑변 중앙 6 px 안에
#   끝이 있고 촉을 향해 뻗는 몸통(실선 <line> · 열린 <path>, 자기·조상 변환 적용)의 각도 차와 끝-밑변 거리.
#   문턱: 각도 0.5°(사용자 지정 — 12 px 촉에서 꼭짓점 쪽 어긋남 0.1 px), 거리 1.0 px(촉 선 굵기 2.6 의 반 이하 ·
#   생성기가 소수 둘째 자리에서 반올림하는 오차 0.01 의 100 배라 오탐 없이 실결함 2.0 px 이상을 가른다).
#   변환 없는 머리도 같은 자로 본다(`include_plain`): 몸통이 곡선이면 정확한 끝 접선, 문턱은 각도 0.5° 가 아니라 꼭짓점 옆 어긋남
#   L·tanΔ ≥ ARROW_AXIS_VISIBLE_SIDE_PX(0.5 px) 또는 몸통이 밑변 앞에서 1 px 넘게 끊긴 것(전 과목 7268 머리 · 몸통 이어진 6749 · 걸린 53 → 고친 뒤 0).
#   못 보는 것: 점선 몸통 · 밑변 6 px 밖에서 끝난 몸통 · 몸통이 `<line>`·`<path>` 가 아닌 머리(예: polyline 몸통).
ARROW_AXIS_MAX_DEG = 0.5
ARROW_AXIS_MAX_GAP = 1.0  # 고른 값 — 고친 그림의 끝-밑변 거리 0.01(반올림) 과 실결함 2.0~4.3 px(고체 ch02 넷) 사이, 촉 선 굵기 2.6 의 반 이하
ARROW_AXIS_VISIBLE_SIDE_PX = 0.5  # 고른 값 — 머리 꼭짓점이 몸통 연장선에서 옆으로 벗어난 길이 L·tanΔ 의 가시 문턱(화면 0.5 px 미만은 안티에일리어싱 안에 묻힌다)
_ARROW_AXIS_REACH = 6.0 # 고른 값 — 촉 밑변 반폭 6.18 px: 이 안에서 끝나는 몸통만 그 촉의 몸통으로 본다(실결함 최대 4.3 px 를 덮는다)
_ARROW_TRI_NUM = r"-?(?:\d+(?:\.\d*)?|\.\d+)"


def _moved_point(mat, p):
    if mat is None:
        return p
    q = mat.point_in_matrix_space(p)
    return (float(q.x), float(q.y))


def _triangle_points(tag, attrs):
    if tag == "polygon":
        nums = re.findall(_ARROW_TRI_NUM, _attr(attrs, "points", "") or "")
        if len(nums) == 6:
            return [(float(nums[i]), float(nums[i + 1])) for i in (0, 2, 4)]
        return None
    if not _is_triangle_path(_attr(attrs, "d", "") or "", closed=True):
        return None
    nums = re.findall(_ARROW_TRI_NUM, _attr(attrs, "d", "") or "")
    if len(nums) == 6:
        return [(float(nums[i]), float(nums[i + 1])) for i in (0, 2, 4)]
    return None


_TANGENT_EPS = 1e-3  # 고른 값 — 곡선 끝 접선을 점(1-ε)→점(1) 의 짧은 현으로 잰다(ε=0.001 이면 현-접선 오차 ≪ 0.01°)


def _with_exact_end_tangents(dstr, segs):
    """굽은 조각으로 끝나는 path 의 양 끝에 **정확한 접선 방향의 짧은 선분**을 덧붙여 돌려준다. 순수 함수.

    왜 — `_path_polyline` 은 곡선을 현 4 px 안팎으로 펴서 마지막 현이 접선에서 현-접선 차(반 굽힘각)만큼 틀어진다.
    몸통이 곡선이면 이 차를 «머리 어긋남» 으로 오독하므로 끝 접선을 따로 잰다. 못 읽으면 `segs` 그대로."""
    try:
        pieces = [p for p in _SvgPath(dstr).segments() if type(p).__name__ not in ("Move", "Close")]
    except Exception:                                           # noqa: BLE001
        return segs
    if not pieces:
        return segs
    head, tail = [], []
    first, last = pieces[0], pieces[-1]
    try:
        if type(first).__name__ != "Line":
            a, b = first.point(0.0), first.point(_TANGENT_EPS)
            head = [(float(a.x), float(a.y), float(b.x), float(b.y))]
        if type(last).__name__ != "Line":
            a, b = last.point(1.0 - _TANGENT_EPS), last.point(1.0)
            tail = [(float(a.x), float(a.y), float(b.x), float(b.y))]
    except Exception:                                           # noqa: BLE001
        return segs
    return head + list(segs) + tail


def arrowhead_axis_scan(svg, include_plain=False):
    """화살촉마다 `(base, tip, 몸통 or None)` — 몸통은 `(끝-밑변 거리, 각도 차°, 몸통 종류, 머리 길이, 끝 투영, 끝점, 방향)`. 순수 함수.

    기본은 자기 `transform` 이 걸린 머리만, `include_plain=True` 면 변환 없는 머리까지 본다.
    몸통 종류: line · spath(직선 path 한 선분) · poly(꺾은선 path) · curve(곡선 path — 정확한 끝 접선).

    분모(본 머리 수)는 길이로 낸다 — 0건이면 «머리를 못 봤다» 와 «다 맞다» 를 가를 수 있게."""
    return [(r["base"], r["tip"], r["body"]) for r in _arrowhead_axis_records(svg, include_plain)]


def _arrowhead_axis_records(svg, include_plain=False):
    """머리마다 dict(base, tip, body, start, whole, plain, pts, tip_index) — 위 scan 과 고치기 도구가 함께 쓴다."""
    heads, bodies = [], []
    for m in re.finditer(r"<(line|path|polygon)\b([^>]*?)/?>", svg):
        tag, attrs = m.group(1), m.group(2)
        mat = _element_matrix(svg, m.start(), attrs)
        pts = _triangle_points(tag, attrs) if tag != "line" else None
        if pts is not None:
            if not include_plain and not _attr(attrs, "transform"):
                continue
            pp = [_moved_point(mat, p) for p in pts]
            if max(_distance(a, b) for a in pp for b in pp) > 40:
                continue
            pairs = ((0, 1), (0, 2), (1, 2))
            bp = min(pairs, key=lambda pr: abs(
                _distance(pp[next(iter({0, 1, 2} - set(pr)))], pp[pr[0]])
                - _distance(pp[next(iter({0, 1, 2} - set(pr)))], pp[pr[1]])))
            fill, stroke = (_attr(attrs, "fill") or "").strip().lower(), (_attr(attrs, "stroke") or "").strip().lower()
            if mat is None and fill and stroke and stroke != "none" and fill != stroke:
                continue                      # 속이 다른 색인 삼각형은 지지대·기호이지 채운 화살촉이 아니다(고체 ch92 핀 지지대 · 치수보조선)
            ti = next(iter({0, 1, 2} - set(bp)))
            tip = pp[ti]
            base = ((pp[bp[0]][0] + pp[bp[1]][0]) / 2, (pp[bp[0]][1] + pp[bp[1]][1]) / 2)
            heads.append(dict(base=base, tip=tip, start=m.start(), whole=m.group(0), plain=mat is None,
                              pts=pts, tip_index=ti, mpts=pp))
            continue
        if _attr(attrs, "stroke-dasharray") is not None:
            continue
        kind = "line"
        if tag == "line":
            try:
                segs = [tuple(float(_attr(attrs, k)) for k in ("x1", "y1", "x2", "y2"))]
            except (TypeError, ValueError):
                continue
        elif tag == "path":
            dstr = _attr(attrs, "d", "") or ""
            if "Z" in dstr.upper():
                continue
            segs = _path_polyline(dstr)
            kind = "curve" if re.search(r"[CcQqAaSsTt]", dstr) else ("spath" if len(segs) == 1 else "poly")
            if kind == "curve":
                segs = _with_exact_end_tangents(dstr, segs)
        else:
            continue
        if segs:
            bodies.append((_moved(mat, segs), kind, (m.start(), m.group(0), tag, mat is None)))
    out = []
    # 꼭짓점이 서로 닿은 삼각형 한 쌍은 화살촉이 아니라 밸브 기호(⋈)다 — 열역학 ch05 fig-charging-tank. 몸통 연결을 재지 않는다.
    def _axis(h):
        ax, ay = h["tip"][0] - h["base"][0], h["tip"][1] - h["base"][1]
        n = math.hypot(ax, ay) or 1.0
        return ax / n, ay / n

    def _bowtie(h, o):
        a, b = _axis(h), _axis(o)
        return _distance(h["tip"], o["tip"]) < 0.5 and a[0] * b[0] + a[1] * b[1] < -0.9   # 꼭짓점이 맞닿고 서로 마주 봄
    heads = [h for i, h in enumerate(heads) if not any(j != i and _bowtie(h, o) for j, o in enumerate(heads))]
    for head in heads:
        base, tip = head["base"], head["tip"]
        ax, ay = tip[0] - base[0], tip[1] - base[1]
        alen = math.hypot(ax, ay)
        best = None
        if alen:
            for segs, kind, belem in bodies:
                first, last = segs[0], segs[-1]
                for end_is_last, end, other in ((True, (last[2], last[3]), (last[0], last[1])),
                                                (False, (first[0], first[1]), (first[2], first[3]))):
                    gap = _distance(end, base)
                    dx, dy = end[0] - other[0], end[1] - other[1]
                    dlen = math.hypot(dx, dy)
                    if gap > _ARROW_AXIS_REACH or not dlen or dx * ax + dy * ay <= 0:
                        continue
                    cosv = max(-1.0, min(1.0, (dx * ax + dy * ay) / (dlen * alen)))
                    proj = ((end[0] - base[0]) * ax + (end[1] - base[1]) * ay) / alen  # + 이면 몸통 끝이 머리 안으로 들어간 것
                    cand = (gap, math.degrees(math.acos(cosv)), kind, alen, proj, end, (dx / dlen, dy / dlen),
                            belem + (end_is_last,), segs)
                    if best is None or cand[0] < best[0]:
                        best = cand
        out.append(dict(head, body=best, under=None if best is not None or not alen
                        else _shaft_under_head(base, tip, bodies)))
    return out


# ★ 머리 밑을 지나가는 자루(열린 2026-12-03 · SYS-20261130-AXIS-HEAD-OFF-LINE 조사 중 확인한 위 자의 사각지대).
#   축선 · 화살 자루를 끝점까지 한 선으로 긋고 머리를 그 위에 얹으면 자루 끝이 밑변 6 px 밖(끝점 쪽)이라 위 자가 몸통을
#   못 찾는다(전 과목 장 JSON 머리 11977 중 471). 그 머리는 자루 직선에서 밑변 중앙 · 꼭짓점이 옆으로 벗어난 양으로 잰다.
#   문턱은 위 자와 같다(옆 어긋남 ARROW_AXIS_MAX_GAP 1.0 px). 자루 후보 각도 15° · 옆 6 px 는 고른 값 — 그보다 틀어진 선은
#   그 머리의 자루가 아니라 우연히 지나는 선이다(실측: 471 중 자루가 잡힌 447 의 각도 차 최대 6.6°).
_UNDER_SHAFT_MAX_DEG = 15.0   # 고른 값(위 주석) — 실측 자루 각도 차 최대 6.6° 의 두 배 남짓
_UNDER_SHAFT_REACH = 6.0      # 고른 값 = _ARROW_AXIS_REACH(촉 밑변 반폭 6.18 px) — 이보다 옆이면 그 머리의 자루가 아니다


def _shaft_under_head(base, tip, bodies):
    """머리 밑변 중앙을 지나는(투영이 선분 안) 거의 나란한 직선 조각 — `(밑변 옆 어긋남, 꼭짓점 옆 어긋남, 각도°, 꼬리 끝점)` 또는 None."""
    ax, ay = tip[0] - base[0], tip[1] - base[1]
    alen = math.hypot(ax, ay)
    best = None
    for segs, _kind, _belem in bodies:
        for s in segs:
            dx, dy = s[2] - s[0], s[3] - s[1]
            sl = math.hypot(dx, dy)
            if sl < 1.0:
                continue
            ang = math.degrees(math.acos(min(1.0, abs(dx * ax + dy * ay) / (sl * alen))))
            if ang > _UNDER_SHAFT_MAX_DEG:
                continue
            tb = ((base[0] - s[0]) * dx + (base[1] - s[1]) * dy) / sl
            if tb < -2.0 or tb > sl + 2.0:
                continue
            nx, ny = -dy / sl, dx / sl
            ob = (base[0] - s[0]) * nx + (base[1] - s[1]) * ny
            if abs(ob) > _UNDER_SHAFT_REACH:
                continue
            ot = (tip[0] - s[0]) * nx + (tip[1] - s[1]) * ny
            # 꼬리 = 꼭짓점에서 먼 쪽 끝
            far = (s[0], s[1]) if _distance((s[0], s[1]), tip) > _distance((s[2], s[3]), tip) else (s[2], s[3])
            cand = (abs(ob), abs(ot), ang, far)
            if best is None or cand[0] < best[0]:
                best = cand
    return best


def arrowhead_axis_visible(body):
    """몸통과 머리의 어긋남이 화면에 보이나 — 옆 어긋남 `머리길이·tanΔ ≥ ARROW_AXIS_VISIBLE_SIDE_PX` 이거나 끝-밑변 거리가 문턱 밖(밑변 앞에서 끊김)."""
    gap, deg, _kind, alen, proj = body[:5]
    return arrowhead_axis_side(deg, alen) >= ARROW_AXIS_VISIBLE_SIDE_PX or (gap > ARROW_AXIS_MAX_GAP and proj <= 0)


def arrowhead_axis_side(deg, alen):
    """머리 꼭짓점이 몸통 연장선에서 옆으로 벗어난 길이(SVG px)."""
    return alen * math.tan(math.radians(deg))


def arrowhead_axis_rebuild(svg):
    """변환 없는 머리 중 몸통과 어긋난 것을 **몸통 끝 접선 방향으로 다시 그린** svg 와 고친 수. 순수 함수.

    몸통은 그대로 둔다(작용선·곡선이 정본). 새 머리 = 밑변 중앙이 몸통 끝점, 축이 끝 접선, 길이·밑변 폭은 원래 그대로.
    그래서 꼭짓점이 최대 `L·sinΔ` 옮겨 간다 — 고친 뒤 꼭짓점이 가리키던 대상에서 벗어났는지는 호출자가 그림으로 본다."""
    recs = [r for r in _arrowhead_axis_records(svg, include_plain=True)
            if r["plain"] and r["body"] is not None and arrowhead_axis_visible(r["body"])]
    edits = []                                   # (시작, 원문, 새 문자열)
    for r in recs:
        gap, deg, _k, alen, _proj, end, d = r["body"][:7]
        if arrowhead_axis_side(deg, alen) < ARROW_AXIS_VISIBLE_SIDE_PX:
            # 각도는 맞고 몸통이 밑변 앞에서 끊긴 것 — 머리(꼭짓점이 가리키는 곳)는 두고 몸통 끝을 밑변 중앙까지 늘린다.
            bstart, bwhole, btag, bplain, end_is_last = r["body"][7]
            if not bplain:
                continue
            nb = _body_with_end(bwhole, btag, end_is_last, r["base"])
            if nb:
                edits.append((bstart, bwhole, nb))
            continue
        edits.append((r["start"], r["whole"], _rebuilt_head(r)))
    out, n = svg, 0
    for start, whole, new in sorted(edits, key=lambda e: -e[0]):
        out = out[:start] + new + out[start + len(whole):]
        n += 1
    return out, n


def _body_with_end(whole, tag, end_is_last, point):
    """몸통 요소의 끝점(끝이 마지막이면 뒤, 아니면 앞)을 `point` 로 바꾼 문자열. 절대좌표 `M`/`L` 직선만 — 아니면 None."""
    fmt = lambda v: ("%.2f" % v).rstrip("0").rstrip(".")  # noqa: E731
    if tag == "line":
        kx, ky = ("x2", "y2") if end_is_last else ("x1", "y1")
        out = whole
        for key, v in ((kx, point[0]), (ky, point[1])):
            out, k = re.subn(r"(\b%s\s*=\s*['\"])[^'\"]*(['\"])" % key, lambda m: m.group(1) + fmt(v) + m.group(2), out, count=1)
            if not k:
                return None
        return out
    m = re.search(r"""(\bd\s*=\s*(['"]))(.*?)(\2)""", whole)
    if not m or re.search(r"[A-KN-Za-z]", m.group(3).replace("M", "").replace("L", "")) or "m" in m.group(3) or "l" in m.group(3):
        return None
    toks = list(re.finditer(_ARROW_TRI_NUM, m.group(3)))
    if len(toks) < 4 or len(toks) % 2:
        return None
    pair = toks[-2:] if end_is_last else toks[:2]
    inner = m.group(3)
    for tk, v in sorted(zip(pair, point), key=lambda x: -x[0].start()):
        inner = inner[:tk.start()] + fmt(v) + inner[tk.end():]
    return whole[:m.start(3)] + inner + whole[m.end(3):]


def _rebuilt_head(r):
    """머리 하나를 몸통 끝 접선으로 다시 그린 요소 문자열."""
    _gap, _deg, _k, alen, _proj, end, d = r["body"][:7]
    pts, ti = r["pts"], r["tip_index"]
    others = [i for i in (0, 1, 2) if i != ti]
    half = _distance(pts[others[0]], pts[others[1]]) / 2
    nx, ny = -d[1], d[0]
    old_base = ((pts[others[0]][0] + pts[others[1]][0]) / 2, (pts[others[0]][1] + pts[others[1]][1]) / 2)
    new = list(pts)
    new[ti] = (end[0] + alen * d[0], end[1] + alen * d[1])
    for i in others:
        side = 1.0 if (pts[i][0] - old_base[0]) * nx + (pts[i][1] - old_base[1]) * ny >= 0 else -1.0
        new[i] = (end[0] + side * half * nx, end[1] + side * half * ny)
    nums = iter("%.2f" % v for p in new for v in p)
    return re.sub(r"""((?:\bpoints|\bd)\s*=\s*(['"]))(.*?)(\2)""",
                  lambda m: m.group(1) + re.sub(_ARROW_TRI_NUM, lambda _x: next(nums), m.group(3)) + m.group(4),
                  r["whole"], count=1)


def arrowhead_axis_issues(fig_id, svg):
    """화살촉을 변환으로 돌려 놓고 몸통과 어긋난 자리(위 주석이 정본). 순수 함수 — 빌드·테스트가 함께 쓴다."""
    issues = []
    for rec in _arrowhead_axis_records(svg, include_plain=True):
        base, body = rec["base"], rec["body"]
        if body is None:
            continue
        gap, deg = body[0], body[1]
        if rec["plain"]:
            # 변환 없는 머리(열린 2026-11-22 · 같은 스캔에서 262개) — 각도 0.5° 는 12 px 촉에서 옆 어긋남 0.1 px 이라 화면에 안 보여
            # 반올림 수준이 걸렸다. 옆 어긋남 L·tanΔ ≥ ARROW_AXIS_VISIBLE_SIDE_PX(0.5) 이거나 몸통이 밑변 앞에서 1 px 넘게 끊긴 것만 센다.
            if arrowhead_axis_visible(body):
                issues.append(
                    fig_id + ": [화살촉 축] 머리가 몸통과 어긋남 — 몸통(%s) 끝 방향과 %.1f° 차이(꼭짓점 옆 어긋남 %.1f px) · "
                    "몸통 끝이 밑변 중앙에서 %.1f px (밑변 중앙 (%.1f, %.1f)). 머리를 몸통 끝 방향으로 다시 그릴 것: "
                    "`python tools/audit_arrowhead_axis.py --apply <장 JSON>`" % (
                        body[2], deg, arrowhead_axis_side(deg, body[3]), gap, base[0], base[1]))
            continue
        if deg > ARROW_AXIS_MAX_DEG or gap > ARROW_AXIS_MAX_GAP:
            issues.append(
                fig_id + ": [화살촉 축] 변환(rotate)으로 돌린 머리가 몸통과 어긋남 — 몸통 방향과 %.1f° 차이 · "
                "몸통 끝이 밑변 중앙에서 %.1f px (머리 밑변 중앙 (%.1f, %.1f)). 머리를 transform 없이 좌표로 그리고 "
                "몸통을 작용선 위에서 밑변 중앙까지 이을 것" % (deg, gap, base[0], base[1]))
    return issues


def arrowhead_under_shaft_issues(fig_id, svg):
    """머리 밑을 지나는 자루에서 머리가 옆으로 벗어난 자리(위 `_shaft_under_head` 주석이 정본). 순수 함수."""
    out = []
    for rec in _arrowhead_axis_records(svg, include_plain=True):
        u = rec.get("under")
        if u is None or max(u[0], u[1]) <= ARROW_AXIS_MAX_GAP:
            continue
        out.append(fig_id + ": [화살촉 축] 머리 밑을 지나는 자루에서 머리가 옆으로 벗어남 — 밑변 중앙 %.1f px · 꼭짓점 %.1f px "
                   "(자루와 %.1f°, 밑변 중앙 (%.1f, %.1f)). 머리를 자루 직선 위로 옮기거나 자루를 밑변 중앙에서 끊을 것"
                   % (u[0], u[1], u[2], rec["base"][0], rec["base"][1]))
    return out


# ★ 벡터 라벨 ↔ 자기 화살표 (열린 2026-12-03 · SYS-20261130-ARROW-LABEL-DISTANCE · 유체 ch08 fig-08-p01-oil-pipe).
#   사용자 11-30 「타우zx는 거리가 좀 머네 화살표랑」 · 12-02 지시 「관 안쪽 화살표 vs 관 윗벽 바깥 중앙 0.2 m/s」.
#   기존 근접 자(`audit_figure_balance --proximity` far)는 라벨에서 **아무 선분**까지 재서, 관 벽이 14 px 곁에 있으면
#   자기 화살표가 200 px 떨어져도 통과했다. 이 자는 라벨의 **주인 화살표**까지 잰다.
#   재는 것 ⑴ 멀다: 라벨 잉크 상자(소문자만이면 x-높이) ↔ 주인 화살 축선(꼬리 ~ 끝점, 머리 폭 제외, 자기 · 조상 transform 적용)
#              최단 거리 > VECTOR_LABEL_MAX_EM. 라벨이 축선 연장 위(촉 너머 · 꼬리 너머)면 VECTOR_LABEL_ALONG_MAX_EM.
#           ⑵ 벽 너머: 주인 화살표(꼬리 · 밑변 중앙 · 꼭짓점)가 통째로 닫힌 도형(rect · polygon · 닫힌 path · 원 · 타원,
#              실선 테두리, 짧은 쪽 ≥ WALL_RING_MIN_EM) 안에 있는데 라벨 중심은 밖.
#   주인: 유채색 라벨이고 같은 색 화살표가 있으면 그중 가장 가까운 것(거리 제한 없음 — 색이 짝을 선언한다).
#         아니면 VECTOR_LABEL_OWN_EM 안의 가장 가까운 화살표. 점 표식(r ≤ 6)이나 다른 짧은 글이 그 화살에 더 가까우면 뺀다.
#   대상 라벨: 응력 · 힘 · 속도 · 열 · 전류 기호로 시작하는 짧은 글(_VECTOR_LABEL) · 단위 붙은 속도 · 힘 값(_VECTOR_VALUE).
#   못 보는 것: 두 줄 `<line>` · 굵은 path 로 그린 관 벽(닫힌 도형이 아님 — 동역학 ch15 굽은 관 vin 은 거리로만 걸린다) ·
#     남의 화살 곁에 붙은 라벨(가장 가까운 화살을 주인으로 본다) · 마커(marker-end) 화살 · 무채색 라벨이 2.0em 밖에 있는 것 ·
#     축 이름(`class='axis-name'`, axis_name_gap 이 잰다) · 회로 전압 라벨 v 가 맴돌이 화살 곁인 것(오탐으로 남는다).
#   문턱 근거(2026-12-03 실측 · 장 JSON 2774 그림 · 주인 정한 라벨 940): 사용자가 「멀다」고 한 유체 ch06 fig-06-stress-cube τzx 가
#     1.42em(옆) · 다른 세션이 고친 유체 ch08 oil-pipe 「0.2 m/s」(촉 오른쪽, 지적 없음)가 1.08em · 응력 요소 τzy 1.02em(지적 없음).
#     그 사이 1.35em 을 **고른 값**으로 둔다 — 분포: 1.0em 넘음 339 · 1.25em 132 · 1.5em 70 · 2.0em 15.
VECTOR_LABEL_MAX_EM = 1.35
VECTOR_LABEL_OWN_EM = 2.0     # 고른 값 — 무채색 라벨의 주인 반경. 2.5(checks_svg_stress 값)는 고체 ch09 비틀림 그림의 T(주인은 3.4em 밖 굽은 우력 화살)를 단면 안 전단 화살(2.39em)에 붙였다
WALL_RING_MIN_EM = 3.0        # 고른 값 — 전류원 원 지름 40 px = 2.5em(16 px 글자) 은 빼고 관 안지름 70 px = 4.4em 은 든다
#   기호 뒤 첨자는 세 글자까지(소문자 첨자는 두 글자 · max · min 까지 — 「Pump」 같은 낱말을 뺀다) · 「= 값」 은 힘 · 속도 · 응력 · 전류 단위만
#   (질량 「M = 1 kg」 · 압력 「400 kPa」 는 화살표의 이름이 아니다 — 첫 전 과목 실행의 벽 너머 68건 중 블록 · 탱크 이름표 부류).
_VECTOR_UNIT = r"(?:m/s|cm/s|mm/s|km/h|ft/s|N|kN|MN|lbf|MPa|A|mA)"
_VECTOR_LABEL = re.compile(r"^[−\-+]?[στωFPRVWQTMNvuwqi](?:[A-Z0-9₀-₉ₐ-ₜ′'*]{0,3}|max|min|[a-z]{1,2})[0-9₀-₉′']{0,2}"
                           r"(?:\s*=\s*[−\-]?[\d.,]+\s*" + _VECTOR_UNIT + r"?)?$")
_VECTOR_VALUE = re.compile(r"^[−\-]?\d+(?:[.,]\d+)?\s*(?:m/s|cm/s|mm/s|km/h|ft/s|N|kN|MN|lbf|A|mA)$")  # 맨 값 「6 MPa」 은 압력이라 뺀다
_PRESSURE_LABEL = re.compile(r"^[Pp].*=.*(?:MPa|kPa|Pa|bar)\s*$")
VECTOR_LABEL_ALONG_MAX_EM = 2.0   # 고른 값 — 축선 연장 위(촉 너머 · 꼬리 너머) 라벨의 상한. 화살이 라벨을 가리켜 짝이 읽힌다(표본: 동역학 ch12 u′ 1.53 · 응고 ch13 하중 6.4 kN 1.58 은 붙어 보였다)
VECTOR_ARROW_MAX_LEN = 200.0      # = checks_svg_stress.LABEL_ARROW_MAX_LEN — 더 긴 화살(선도 좌표축)은 주인 후보가 아니다(열역학 ch04 P–V 축 이름 P 오탐)
VECTOR_AXIS_LANE_EM = 0.25        # 고른 값 — 축선이 라벨 상자를 이 여유 안에서 지나면 「축선 연장 위」


def _on_axis_extension(box, arrow, fs):
    """라벨 상자가 화살 축선의 연장(촉 너머 또는 꼬리 너머) 위에 있나 — 축 직선이 여유 VECTOR_AXIS_LANE_EM 만큼 넓힌 상자를 지나고 상자 중심 투영이 꼬리–끝점 구간 밖."""
    (tx, ty), (hx, hy) = arrow["tail"], arrow["tip"]
    ax, ay = hx - tx, hy - ty
    n = math.hypot(ax, ay)
    if not n:
        return False
    ux, uy = ax / n, ay / n
    cx, cy = (box[0] + box[2]) / 2.0, (box[1] + box[3]) / 2.0
    t = (cx - tx) * ux + (cy - ty) * uy
    if 0.0 <= t <= n:
        return False
    pad = VECTOR_AXIS_LANE_EM * fs
    corners = ((box[0] - pad, box[1] - pad), (box[2] + pad, box[1] - pad), (box[2] + pad, box[3] + pad), (box[0] - pad, box[3] + pad))
    sides = {(px - tx) * uy - (py - ty) * ux > 0 for px, py in corners}
    return len(sides) == 2                       # 네 모서리가 축 직선 양쪽에 걸친다 = 직선이 상자를 지난다
_VECTOR_SKIP_ROLES = ("dim", "measure", "leader")
_AXIS_LETTER = re.compile(r"^[xyzXYZ]$")


def _ring_contains(ring, pt):
    """임의 다각형(오목 포함) 안인가 — 짝수-홀수 광선."""
    x, y = pt
    inside = False
    n = len(ring)
    for i in range(n):
        (x1, y1), (x2, y2) = ring[i], ring[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def _closed_outline_rings(svg):
    """실선 테두리가 있는 닫힌 도형의 화면 좌표 고리(점 목록). 원 · 타원은 32각형. 역할(dim · guide …) · 파선 · 점 표식은 뺀다."""
    out = []
    spans = [(s, e) for s, e, _b in _tagged_group_spans(svg, ("dim", "measure", "leader", "guide", "axis", "datum"))]
    for m in re.finditer(r"<(rect|polygon|path|circle|ellipse)\b([^>]*?)/?>", svg):
        tag, a = m.group(1), m.group(2)
        if any(s <= m.start() < e for s, e in spans):
            continue
        if _effective(svg, m.start(), a, "stroke") in (None, "none", ""):
            continue
        if _effective(svg, m.start(), a, "stroke-dasharray") not in (None, "none", ""):
            continue
        try:
            if tag == "rect":
                x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
                w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
                pts = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)] if w > 0 and h > 0 else []
            elif tag == "polygon":
                nums = [float(t) for t in re.findall(_ARROW_TRI_NUM, _attr(a, "points", "") or "")]
                pts = list(zip(nums[0::2], nums[1::2]))
            elif tag == "path":
                d = _attr(a, "d", "") or ""
                if not re.search(r"[Zz]\s*$", d) or len(re.findall(r"[Mm]", d)) != 1:
                    continue
                pts = [(s[0], s[1]) for s in _path_polyline(d)]
            else:
                cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
                rx = float(_attr(a, "r" if tag == "circle" else "rx", "0"))
                ry = float(_attr(a, "r" if tag == "circle" else "ry", "0"))
                if min(rx, ry) <= POINT_MARKER_MAX_R:
                    continue
                pts = [(cx + rx * math.cos(2 * math.pi * k / 32), cy + ry * math.sin(2 * math.pi * k / 32))
                       for k in range(32)]
        except (TypeError, ValueError):
            continue
        if len(pts) < 3:
            continue
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        if max(xs) - min(xs) <= 40 and max(ys) - min(ys) <= 40 and len(pts) == 3:
            continue                                  # 화살촉
        mat = _element_matrix(svg, m.start(), a)
        out.append([_moved_point(mat, p) for p in pts])
    return out


def _polyline_bodies(svg):
    """실선 `<polyline>` 의 화면 좌표 선분 목록들."""
    out = []
    for m in re.finditer(r"<polyline\b([^>]*?)/?>", svg):
        a = m.group(1)
        if _effective(svg, m.start(), a, "stroke-dasharray") not in (None, "none", ""):
            continue
        nums = [float(t) for t in re.findall(_ARROW_TRI_NUM, _attr(a, "points", "") or "")]
        pts = list(zip(nums[0::2], nums[1::2]))
        if len(pts) >= 2:
            segs = [(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) for i in range(len(pts) - 1)]
            out.append(_moved(_element_matrix(svg, m.start(), a), segs))
    return out


def _vector_arrows(svg):
    """화살표마다 dict(tip, base, tail, segs, color) — 자기 · 조상 transform 적용 뒤 화면 좌표. 치수 · 지시선 화살은 뺀다."""
    spans = [(s, e) for s, e, _b in _tagged_group_spans(svg, _VECTOR_SKIP_ROLES)]
    out = []
    polys = None
    for rec in _arrowhead_axis_records(svg, include_plain=True):
        if any(s <= rec["start"] < e for s, e in spans):
            continue
        tip, base = rec["tip"], rec["base"]
        segs = [(base[0], base[1], tip[0], tip[1])]       # 머리 폭은 안 센다 — 라벨은 화살 축선에서 잰다(촉 곁 라벨이 반폭만큼 손해 보지 않게)
        tail = base
        body = rec["body"]
        if body is not None:
            bsegs = body[8]
            segs += bsegs
            tail = (bsegs[0][0], bsegs[0][1]) if body[7][-1] else (bsegs[-1][2], bsegs[-1][3])
        elif rec.get("under") is not None:
            tail = rec["under"][3]
            segs.append((tail[0], tail[1], base[0], base[1]))
        else:
            # 몸통이 `<polyline>` 인 머리(위 축 자가 못 보는 꼴 — 유체 ch08 게이트 밸브 관 속 흐름 촉)
            if polys is None:
                polys = _polyline_bodies(svg)
            for psegs in polys:
                ends = ((psegs[-1][2], psegs[-1][3]), (psegs[0][0], psegs[0][1]))
                hit = next((i for i, e in enumerate(ends) if _distance(e, base) <= _ARROW_AXIS_REACH), None)
                if hit is not None:
                    segs += psegs
                    tail = ends[1 - hit]
                    break
        a = re.match(r"<\w+\b([^>]*)", rec["whole"]).group(1)
        color = (_effective(svg, rec["start"], a, "fill") or "").strip().lower()
        out.append(dict(tip=tip, base=base, tail=tail, segs=segs, color=color))
    return out


_XHEIGHT_ONLY = re.compile(r"^[acemnorsuvwxzαεικνοπστυωχ₀-₉ₐ-ₜ\s,.′'=+\-−]+$")
VECTOR_INK_XHEIGHT = 0.55     # 고른 값 — 본문 글꼴(Pretendard) x-높이 0.53em 에 반올림 여유. 소문자만인 라벨(τzx)의 잉크 윗끝


def _vector_ink_box(it):
    """벡터 라벨의 잉크 상자 — 아래는 `text_ink_box`, 위는 소문자만인 글이면 x-높이까지. 못 보는 것: 돌아간 글자(상자 그대로)."""
    box = text_ink_box(it, _text_bbox(it))
    if it.get("mat") is None and _XHEIGHT_ONLY.match(it.get("s") or ""):
        box = (box[0], max(box[1], it["y"] - it["fs"] * VECTOR_INK_XHEIGHT), box[2], box[3])
    return box


def _seg_box_gap(seg, box):
    """선분 ↔ 축 정렬 상자 최단 거리. `_segment_to_rect_distance` 는 상자 모서리 → 선분만 재서 선분 끝이 상자 변 정면에 있으면
    (상자 바로 아래에서 끝나는 세로 화살 꼬리) 모서리까지의 사선 거리를 낸다 — 응고 ch13 하중 「P = 6 kN」 이 0.98em 인데 2.12em 으로 재졌다."""
    if _seg_x_rect(seg, box):
        return 0.0
    x0, y0, x1, y1 = box
    ends = min(math.hypot(max(x0 - px, 0.0, px - x1), max(y0 - py, 0.0, py - y1))
               for px, py in ((seg[0], seg[1]), (seg[2], seg[3])))
    return min(ends, _segment_to_rect_distance(seg, box))


def _box_segs_gap(box, segs):
    return min((_seg_box_gap(s, box) for s in segs), default=float("inf"))


def _neutral_color(c):
    m = re.fullmatch(r"#([0-9a-f]{6})", c or "")
    if not m:
        m3 = re.fullmatch(r"#([0-9a-f]{3})", c or "")
        if not m3:
            return True
        c = "#" + "".join(ch * 2 for ch in m3.group(1))
    rgb = [int(c[i:i + 2], 16) for i in (1, 3, 5)]
    return max(rgb) - min(rgb) <= 24           # = audit_figure_balance.PROX_NEUTRAL_CHROMA (이 리포 잉크 #1f2933 은 20)


def vector_label_records(svg):
    """벡터 라벨 · 좌표축 이름마다 판정 dict — 빌드 자 둘과 전수 감사가 함께 쓴다. 순수 함수.

    kind='vector': s, fs, gap_em(주인까지), far, wall, arrow(주인 dict 또는 None).
    kind='axis'  : s, fs, lateral_em(축 직선에서 옆 어긋남), hit, arrow."""
    svg = _drawable(svg or "")
    arrows = _vector_arrows(svg)
    if not arrows:
        return []
    rings = None
    marks = []
    for m in re.finditer(r"<circle\b([^>]*?)/?>", svg):
        try:
            r = float(_attr(m.group(1), "r", "0"))
            if 0 < r <= POINT_MARKER_MAX_R:
                marks.append((float(_attr(m.group(1), "cx", "0")), float(_attr(m.group(1), "cy", "0")), r))
        except ValueError:
            continue
    attrs_at = {m.start(): m.group(1) for m in re.finditer(r"<text([^>]*)>", svg)}
    out = []
    skip_spans = [(s0, e0) for s0, e0, _b in _tagged_group_spans(svg, _VECTOR_SKIP_ROLES)]
    texts = [(it, (it.get("s") or "").strip(), _vector_ink_box(it)) for it in _svg_texts(svg)
             if not any(s0 <= it["pos"] < e0 for s0, e0 in skip_spans)]
    # 짝 다툼에 드는 글 — 짧은 글이면 기호 꼴이 아니어도(법선 「n」) 그 화살의 이름일 수 있다
    claimants = [(it["pos"], box) for it, s, box in texts if 0 < len(s) <= 14]
    for it, s, box in texts:
        cls = str(_effective(svg, it["pos"], attrs_at.get(it["pos"], ""), "class", "") or "")
        fs = float(it.get("fs") or 16)
        if _AXIS_LETTER.match(s) and "axis-name" not in cls:
            # 좌표축 이름 — 축 화살 끝 너머, 축 직선의 연장 위에 있어야 한다(사용자 11-30 「y는 누가봐도 축선에서 벗어난게」).
            cx = (box[0] + box[2]) / 2.0
            cy = it["y"] - fs * TEXT_MID_RATIO
            best = None
            for ar in arrows:
                ux, uy = ar["tip"][0] - ar["base"][0], ar["tip"][1] - ar["base"][1]
                n = math.hypot(ux, uy)
                if not n:
                    continue
                ux, uy = ux / n, uy / n
                along = (cx - ar["tip"][0]) * ux + (cy - ar["tip"][1]) * uy
                if along <= 0:
                    continue                          # 끝점 너머가 아니면 축 이름 자리가 아니다
                d = _box_segs_gap(box, ar["segs"])
                if d > AXIS_NAME_REACH_EM * fs:
                    continue
                if best is None or d < best[0]:
                    lat = abs((cx - ar["tail"][0]) * uy - (cy - ar["tail"][1]) * ux) if ar["tail"] != ar["base"] \
                        else abs((cx - ar["base"][0]) * uy - (cy - ar["base"][1]) * ux)
                    best = (d, lat, ar)
            if best is None:
                continue
            out.append(dict(kind="axis", s=s, fs=fs, lateral_em=best[1] / fs,
                            hit=best[1] > AXIS_NAME_LATERAL_MAX_EM * fs, arrow=best[2], box=box))
            continue
        if "axis-name" in cls or len(s) > 14 or not (_VECTOR_LABEL.match(s) or _VECTOR_VALUE.match(s)):
            continue
        if _PRESSURE_LABEL.match(s):
            continue                                  # 「P₁ = 1 MPa」 — 단면 상태값이지 화살 이름이 아니다
        fill = (it.get("fill") or "").strip().lower()
        short = [a for a in arrows if _distance(a["tail"], a["tip"]) < VECTOR_ARROW_MAX_LEN]
        same = [] if _neutral_color(fill) else [a for a in short if a["color"] == fill]
        pool = same or short
        if not pool:
            continue
        gaps = [(_box_segs_gap(box, a["segs"]), i) for i, a in enumerate(pool)]
        gap, idx = min(gaps)
        owner = pool[idx]
        rec = dict(kind="vector", s=s, fs=fs, gap_em=gap / fs, far=False, wall=False, arrow=None, box=box)
        if not same and gap > VECTOR_LABEL_OWN_EM * fs:
            out.append(rec)
            continue
        if any(math.hypot(max(box[0] - x, 0, x - box[2]), max(box[1] - y, 0, y - box[3])) - r < gap for x, y, r in marks):
            out.append(rec)
            continue
        # 그 화살에 더 가까운 다른 짧은 글이 있으면 그 글이 화살의 이름이다 — 응고 ch91 요소 그림의 파란 τxy 가 같은 색
        #   법선 화살 n(이름 「n」 이 곁에 있다)을 주인으로 잡아 「벽 너머」 로 오탐한 부류(2026-12-03 첫 실측).
        if any(pos != it["pos"] and _box_segs_gap(obox, owner["segs"]) < gap for pos, obox in claimants):
            out.append(rec)
            continue
        rec["arrow"] = owner
        centre = ((box[0] + box[2]) / 2.0, (box[1] + box[3]) / 2.0)
        rec["along"] = _on_axis_extension(box, owner, fs)
        rec["far"] = gap > (VECTOR_LABEL_ALONG_MAX_EM if rec["along"] else VECTOR_LABEL_MAX_EM) * fs
        if rings is None:
            rings = _closed_outline_rings(svg)
        for ring in rings:
            # 좁은 도형(짧은 쪽 < WALL_RING_MIN_EM)은 라벨이 들어갈 자리가 없다 — 전류원 원(지름 40) 안 화살 · 바깥 「2 A」 가 관례다.
            if min(max(p[0] for p in ring) - min(p[0] for p in ring),
                   max(p[1] for p in ring) - min(p[1] for p in ring)) < WALL_RING_MIN_EM * fs:
                continue
            # 화살이 통째로 안 · 라벨은 밖일 때만. 거꾸로(라벨이 도형 안, 화살은 밖)는 대개 그 도형의 이름표다(블록 M · 저수조 R)
            #   — 응력 이름표를 도형 안에 넣은 꼴은 `checks_svg_stress` 가 따로 본다.
            if all(_ring_contains(ring, p) for p in (owner["tail"], owner["base"], owner["tip"])) \
                    and not _ring_contains(ring, centre):
                rec["wall"] = True
                break
        out.append(rec)
    return out


AXIS_NAME_REACH_EM = 2.0          # = checks_svg_stress.AXIS_END_LABEL_EM — 축 끝에서 이 안의 글자만 그 축의 이름
# 축 이름 옆 어긋남 문턱(2026-12-03 실측 · 축 끝 너머 x · y · z 글자 191): 사용자가 「누가봐도 벗어났다」 한 stress-cube y 가 0.70em ·
#   「살짝」 이라 한 z 가 0.23em. 렌더로 본 0.21~0.23em(고체 ch05 fig-rotated-axes x · 공수2 ch07 fig-m207-point-box x)은 눈으로
#   축선 위였다 — 글자 중심 어림(baseline − 0.35em)의 오차가 소문자에서 1~2 px 라서. 그래서 0.3em 을 **고른 값**으로 둔다
#   (분포: 0.2em 넘음 38 · 0.3em 32 · 0.5em 28). 못 보는 것: z 같은 0.3em 미만의 살짝 틀어짐 · 축 이름이 촉 너머가 아니라 옆에만 있는 것.
AXIS_NAME_LATERAL_MAX_EM = 0.3


def vector_label_issues(fig_id, svg):
    """벡터 라벨이 자기 화살표에서 멀거나 닫힌 도형 벽 너머에 있는 자리 · 좌표축 이름이 축 연장선에서 벗어난 자리. 순수 함수."""
    out = []
    for r in vector_label_records(svg):
        if r["kind"] == "axis":
            if r["hit"]:
                out.append(fig_id + ": [축 이름] %r 이 자기 축 직선 연장에서 옆으로 %.2fem(%.1f px) 벗어남 — 축 끝 너머 "
                           "축선 위에 둘 것(허용 %.2fem)" % (r["s"], r["lateral_em"], r["lateral_em"] * r["fs"],
                                                         AXIS_NAME_LATERAL_MAX_EM))
            continue
        if r["arrow"] is None:
            continue
        tip = r["arrow"]["tip"]
        if r["wall"]:
            out.append(fig_id + ": [벡터 라벨] %r 이 자기 화살표(끝점 %.0f,%.0f)와 닫힌 도형 벽을 사이에 두고 있다 — "
                       "화살표와 같은 쪽(촉 곁)에 두고, 좁으면 입구 바깥 화살표 + 라벨 한 벌이나 지시선으로" % (r["s"], tip[0], tip[1]))
        if r["far"]:
            out.append(fig_id + ": [벡터 라벨] %r 이 자기 화살표(끝점 %.0f,%.0f)에서 %.2fem — 화살표 곁 %gem 안으로%s"
                       % (r["s"], tip[0], tip[1], r["gap_em"],
                          VECTOR_LABEL_ALONG_MAX_EM if r.get("along") else VECTOR_LABEL_MAX_EM,
                          " (축선 연장 위)" if r.get("along") else ""))
    return out


def centerline_style_issues(fig_id, svg):
    r"""**중심선은 1점 쇄선이다** — 실선이면 형상선으로 읽힌다. 순수 함수 — 테스트가 직접 부른다.

    ★★ **열린 날 2026-08-23, 사용자 3회차 지적**: *"12장 3번 Sc 치수 보조선 뚫고 나갔다 물체 지나서"*
      `fig-two-cord-layout` 의 \(s_C\) 는 도르래의 **축**까지 재므로 그 선이 원을 가로지르는 것은
      제도에서 정상이다 — **문제는 그것이 실선이었다는 것**이다. 실선으로 그리면 원을 관통하는
      **막대**로 읽히고, 사용자가 본 것이 정확히 그것이다.

    ★ **완화가 아니다.** 「관통하지 마라」로 고치면 치수가 축이 아니라 **가장자리**를 재는 그림이
      되어 뜻이 틀린다(그래서 앞선 두 배치가 이 자리를 못 닫았다). 고칠 것은 **선의 종류**다.

    ★ 이 자리가 사각지대였던 경위: 중심선을 `dim` 그룹 안에 두면 `audit_figure_balance` 가
      «치수보조선이 도형에 닿았다» 로 신고해서 `class='axis'` 라는 새 태깅으로 뺐는데,
      **그 태깅을 보는 자가 하나도 없었다**(워크오더에 *"검사는 아직 없다"* 라고 적힌 채 남았다).
      태깅으로 자를 피하면 그 자리는 «통과» 가 아니라 **아무도 안 보는 자리**가 된다.
    """
    issues = []
    for m in re.finditer(r"<(line|path)\b[^>]*class\s*=\s*['\"][^'\"]*\baxis\b[^'\"]*['\"][^>]*>",
                         svg):
        if "stroke-dasharray" not in m.group(0):
            issues.append(fig_id + ": [중심선] `class='axis'` 인데 실선이다 — 1점 쇄선"
                          "(`stroke-dasharray='12 3 2 3'`)으로 그릴 것. 실선이면 형상을 가로지르는"
                          " 순간 «관통하는 막대»로 읽힌다: " + m.group(0)[:80])
    return issues


# ★ **중심선 대칭** — 중심선(가는 1점 쇄선, KS A ISO 128-2 표 4 `04.1` 「중심선 · 대칭선」)이 그것이 가리키는 도형의
#   대칭축 위에 있는가 (열린 날 2026-11-22 · 고체 ch09 fig-torsion-deformation). 사용자 「이런거 중심선 도형이랑 안맞는데
#   왜 체크를 안하지」 · 「중심선 1점쇄선이잖아 기계제도에없나?」. KS A 0005 12 b 비고: 중심선은 대칭축으로 본다.
#   기존 자가 못 잡은 까닭: 중심선 자 셋(`centerline_style_issues` 선 종류 · drift `centerline_short` 길이 ·
#   `centerline_dashed` 파선)이 모두 선 **자신**만 재고 도형과의 **자리**는 안 쟀다. 게다가 그 그림엔 진짜 중심선이 없고
#   축 아래 10 px 에 가상선(2점 쇄선)만 축 방향으로 지나가 중심선으로 읽혔다 — 그 꼴은 아무 자의 대상도 아니었다.
CENTERLINE_SYMMETRY_TOL_PX = 1.5
"""중심선 위치와 짝 외형 가운데의 허용 어긋남(px) — **고른 값**. 외형선 굵기(1.8~3 px)보다 작은 어긋남은 화면에서 선 굵기 안에
묻히고, 생성기 좌표 반올림(0.01~0.5 px)은 받는다. 사용자가 짚은 그림은 10 px(지름 80 의 12.5 %) 어긋났다."""
CENTERLINE_PAIR_OVERLAP = 0.8
"""위 · 아래 두 변을 「한 도형의 짝」으로 볼 겹침 비 — 긴 변 길이의 80 % 이상 서로 겹쳐야 한다(**고른 값**: 같은 원통 · 단의 두
변은 100 %, 다른 도형의 변끼리는 2026-11-22 전 리포 실측에서 겹침이 긴 변의 30 % 아래였다 — 동역학 ch12 도르래 줄 46/200)."""


def _cl_two_points(tag, attrs):
    """곧은 두 점 선분 — `<line>` 또는 `M x y L x y` · `M x y H x` · `M x y V y` 경로. 아니면 None."""
    if tag == "line":
        try:
            return ((float(_attr(attrs, "x1", 0) or 0), float(_attr(attrs, "y1", 0) or 0)),
                    (float(_attr(attrs, "x2", 0) or 0), float(_attr(attrs, "y2", 0) or 0)))
        except ValueError:
            return None
    segs = _cl_path_segments(attrs) if tag == "path" else None
    return segs[0] if segs and len(segs) == 1 else None


def _cl_path_segments(attrs):
    """절대좌표 M · L · H · V · Z 만으로 된 경로의 선분 목록. 곡선 · 상대좌표가 있으면 None."""
    d = _attr(attrs, "d", "") or ""
    if not d or re.search(r"[^MLHVZmlhvz\d\s,.\-eE]", d) or re.search(r"[mlhv]", d):
        return None
    segs, cur, start = [], None, None
    for cmd, args in re.findall(r"([MLHVZ])([^MLHVZ]*)", d):
        vals = [float(v) for v in re.findall(r"-?\d*\.?\d+(?:[eE]-?\d+)?", args)]
        if cmd == "M" and len(vals) >= 2:
            cur = start = (vals[0], vals[1])
            vals = vals[2:]
            cmd = "L"
        if cur is None:
            return None
        if cmd == "L":
            for i in range(0, len(vals) - 1, 2):
                nxt = (vals[i], vals[i + 1])
                segs.append((cur, nxt))
                cur = nxt
        elif cmd in "HV":
            for v in vals:
                nxt = (v, cur[1]) if cmd == "H" else (cur[0], v)
                segs.append((cur, nxt))
                cur = nxt
        elif cmd == "Z" and start and cur != start:
            segs.append((cur, start))
            cur = start
    return segs or None


def _cl_chain_kind(attrs):
    """'center' — 1점 쇄선(마디 넷 · 긴 선 ≥ 점의 3배, `class='axis'` 포함) · 'phantom' — 2점 쇄선(마디 여섯) · None."""
    try:
        seg = [float(v) for v in re.split(r"[ ,]+", (_attr(attrs, "stroke-dasharray", "") or "").strip()) if v]
    except ValueError:
        return None
    if len(seg) in (4, 6) and seg[0] >= 3 * max(seg[2], 1e-9):
        return "center" if len(seg) == 4 else "phantom"
    if seg and "axis" in (_attr(attrs, "class", "") or "").split():
        return "center"
    return None


def centerline_symmetry_records(svg):
    """그림 안 가로 · 세로 쇄선마다 잰 기록 `[{kind, ax, pos, ref, off, hit}]`. 순수 함수 — 검사 · 분모 셈 · 테스트가 함께 쓴다.

    재는 것: ⑴ 1점 쇄선(중심선)이 사이에 둔 가장 가까운 위 · 아래 외형 변(사각형 변 · 곧은 선분 · 곧은 경로 변, 서로 긴 변의
      CENTERLINE_PAIR_OVERLAP 이상 겹침)의 가운데에서 CENTERLINE_SYMMETRY_TOL_PX 안인가 ⑵ 중심선이 원 · 타원을 가로지르면 그
      중심을 지나는가 ⑶ 2점 쇄선(가상선)이 짝 외형 안을 축 방향으로 80 % 넘게 지나가는데 그 도형에 진짜 중심선이 없고 가운데도
      아니면 — 중심선으로 읽힌다.
    문턱과 근거: 위 두 상수 주석.
    못 보는 것: 기운 중심선 · transform 아래 요소 · 곡선 외형(포물면 윤곽 등) · 그룹에서 상속한 dasharray · 치수 그룹 안의 선."""
    dims = [(s, e) for s, e, _ in _tagged_group_spans(svg, ("dim", "measure"))]
    heads = []
    for m in re.finditer(r"<path\b([^>]*?)/?>", svg):
        if (_attr(m.group(1), "fill", "none") or "none") != "none":
            segs = _cl_path_segments(m.group(1))
            if segs and len(segs) == 3:
                heads += [s[0] for s in segs]
    chains, edges, rounds = [], [], []

    def _add_edge(p, q, owner):
        if abs(p[1] - q[1]) < 0.5 and abs(p[0] - q[0]) > 1:
            edges.append(("h", (p[1] + q[1]) / 2, min(p[0], q[0]), max(p[0], q[0]), owner))
        elif abs(p[0] - q[0]) < 0.5 and abs(p[1] - q[1]) > 1:
            edges.append(("v", (p[0] + q[0]) / 2, min(p[1], q[1]), max(p[1], q[1]), owner))

    for m in re.finditer(r"<(line|rect|path|circle|ellipse)\b([^>]*?)/?>", svg):
        tag, attrs = m.group(1), m.group(2)
        if any(s <= m.start() < e for s, e in dims) or _attr(attrs, "transform"):
            continue
        kind = _cl_chain_kind(attrs)
        if kind:
            pts = _cl_two_points(tag, attrs) if tag in ("line", "path") else None
            if pts:
                (x1, y1), (x2, y2) = pts
                if abs(y1 - y2) < 0.5 and abs(x1 - x2) > 1:
                    chains.append((kind, "h", (y1 + y2) / 2, min(x1, x2), max(x1, x2)))
                elif abs(x1 - x2) < 0.5 and abs(y1 - y2) > 1:
                    chains.append((kind, "v", (x1 + x2) / 2, min(y1, y2), max(y1, y2)))
            continue
        stroke = (_attr(attrs, "stroke", "") or "").strip().lower()
        role = (_attr(attrs, "class", "") or "").lower()
        if not stroke or stroke == "none" or _attr(attrs, "stroke-dasharray") \
                or any(k in role for k in ("dim", "measure", "axis", "phantom", "hidden", "guide", "leader")):
            continue
        try:
            if tag == "rect":
                x, y = float(_attr(attrs, "x", 0) or 0), float(_attr(attrs, "y", 0) or 0)
                w, h = float(_attr(attrs, "width", 0) or 0), float(_attr(attrs, "height", 0) or 0)
                if w > 0 and h > 0:
                    for p, q in (((x, y), (x + w, y)), ((x, y + h), (x + w, y + h)),
                                 ((x, y), (x, y + h)), ((x + w, y), (x + w, y + h))):
                        _add_edge(p, q, m.start())
            elif tag in ("circle", "ellipse"):
                rx = float(_attr(attrs, "r" if tag == "circle" else "rx", 0) or 0)
                ry = float(_attr(attrs, "r" if tag == "circle" else "ry", 0) or 0)
                if rx > 0 and ry > 0:
                    rounds.append((float(_attr(attrs, "cx", 0) or 0), float(_attr(attrs, "cy", 0) or 0), rx, ry))
            else:
                segs = [_cl_two_points(tag, attrs)] if tag == "line" else (_cl_path_segments(attrs) or [])
                if len(segs) == 1 and segs[0] and any(
                        abs(p[0] - hd[0]) + abs(p[1] - hd[1]) < 16 for p in segs[0] for hd in heads):
                    continue                # 화살촉 곁에서 끝나는 한 선분은 화살표 몸통이지 외형이 아니다
                for seg in segs:
                    if seg:
                        _add_edge(seg[0], seg[1], m.start())
        except ValueError:
            continue

    centers = [c for c in chains if c[0] == "center"]
    out = []
    for kind, ax, pos, lo, hi in chains:
        par = [e for e in edges if e[0] == ax and min(e[3], hi) - max(e[2], lo) > 0.5 * min(e[3] - e[2], hi - lo)]
        near = sorted([e for e in par if e[1] < pos - 0.01], key=lambda e: pos - e[1])
        far = sorted([e for e in par if e[1] > pos + 0.01], key=lambda e: e[1] - pos)
        if near and far:
            a, b = near[0], far[0]
            ov = min(a[3], b[3]) - max(a[2], b[2])
            if ov >= CENTERLINE_PAIR_OVERLAP * max(a[3] - a[2], b[3] - b[2]):
                mid = (a[1] + b[1]) / 2
                off = pos - mid
                if kind == "center":
                    out.append({"kind": kind, "ax": ax, "pos": pos, "ref": ("pair", a[1], b[1]), "off": off,
                                "hit": abs(off) > CENTERLINE_SYMMETRY_TOL_PX})
                else:
                    # 축 방향으로 긴 몸체(쇄선 길이 ≥ 두 변 간격)를 따라가고 축 가까이(간격의 1/4 안) 있을 때만 중심선으로 읽힌다 —
                    #   열역학 ch02 추의 이전 자리(길이 108 · 간격 274 · 어긋남 77)는 가상선 본래 쓰임이다(2026-11-22 실측).
                    gap = b[1] - a[1]
                    covers = (min(hi, a[3], b[3]) - max(lo, a[2], b[2]) >= CENTERLINE_PAIR_OVERLAP * ov
                              and hi - lo >= gap and abs(off) <= gap / 4)
                    has_center = any(c[1] == ax and abs(c[2] - mid) <= CENTERLINE_SYMMETRY_TOL_PX for c in centers)
                    if covers:
                        out.append({"kind": kind, "ax": ax, "pos": pos, "ref": ("pair", a[1], b[1]), "off": off,
                                    "hit": not has_center and abs(off) > CENTERLINE_SYMMETRY_TOL_PX})
        if kind != "center":
            continue
        for cx, cy, rx, ry in rounds:
            along, across, r_across = (cx, cy, ry) if ax == "h" else (cy, cx, rx)
            if lo < along < hi and abs(pos - across) < r_across:
                off = pos - across
                out.append({"kind": kind, "ax": ax, "pos": pos, "ref": ("round", cx, cy), "off": off,
                            "hit": abs(off) > CENTERLINE_SYMMETRY_TOL_PX})
    return out


def centerline_symmetry_issues(fig_id, svg):
    """중심선이 도형의 대칭축에서 벗어난 자리(위 `centerline_symmetry_records` 가 정본)."""
    issues = []
    for r in centerline_symmetry_records(svg):
        if not r["hit"]:
            continue
        line = "%s=%g" % ("y" if r["ax"] == "h" else "x", r["pos"])
        if r["ref"][0] == "round":
            what = "원 · 타원 중심 (%g, %g) 을 안 지난다" % r["ref"][1:]
        else:
            what = "위 · 아래 외형(%g · %g) 가운데 %g 에서 %+.1f px" % (r["ref"][1], r["ref"][2],
                                                               (r["ref"][1] + r["ref"][2]) / 2, r["off"])
        if r["kind"] == "phantom":
            issues.append(fig_id + ": [중심선 대칭] 축 도형 안을 축 방향으로 지나는 2점 쇄선(%s)이 %s — 그 도형에 중심선이 없어"
                          " 중심선으로 읽힌다. 대칭축에 가는 1점 쇄선(KS A ISO 128-2 04.1) 중심선을 긋고 쇄선은 축에서"
                          " 뚜렷이 떼어 놓을 것" % (line, what))
        else:
            issues.append(fig_id + ": [중심선 대칭] 중심선(1점 쇄선 %s)이 %s — 중심선은 도형의 대칭축이다"
                          "(KS A ISO 128-2 표 4 04.1 · KS A 0005 12 b)" % (line, what))
    return issues


# ★★ **마이터 가시** — 예각 꼭짓점에서 이음이 뾰족하게 튀어나오는 자리 (열린 날 2026-08-23).
#
#   사용자 지적: *"뾰족뾰족 끝에 먼가 가시같은게 보이네"* — 3차원 유체 요소
#   (`fig-hydrostatic-column`)의 비스듬한 면 두 곳이었다.
#
#   기하: SVG 기본 `stroke-linejoin` 은 `miter` 다. 끼인각 θ 인 꼭짓점에서 이음의 끝은
#   꼭짓점에서 `(w/2)/sin(θ/2)` 만큼 나가고, 둥근 이음이면 `w/2` 에서 멈춘다 —
#   **튀어나오는 길이는 그 차이**다. 렌더러는 `1/sin(θ/2)` 가 `stroke-miterlimit`(기본 4)을
#   넘을 때만 깎으므로, 그 아래의 예각은 **깎이지 않고 그대로 가시로 남는다.**
#
#   왜 자가 필요한가 — 이건 «눈으로 보면 보이는데 아무도 안 재던» 부류다. 좌표에서
#   계산되므로 사람이 볼 이유가 없다. 처방은 그 요소에 `stroke-linejoin='round'` 하나뿐이라
#   전수 교정 도구(`tools/fix_miter_join.py`)와 짝으로 둔다.
MITER_SPIKE_RATIO = 2.0
"""가시로 칠 뾰족함 `1/sin(θ/2)` — 굵기와 무관한 **모양**의 값이다.

★ **첫 판은 돌출 화면px 로 쟀는데 틀렸다**(같은 날 실측). 절대 길이로 재면 **굵은 선이 벌을
받는다** — 관 벽(15px)의 **직각** 모서리가 3.5px 튀어나온다고 걸렸는데, 그건 가시가 아니라
«ㄱ자 엘보» 이고 한 해 동안 아무도 지적한 적이 없다. 사용자가 짚은 것은 길이가 아니라
**바늘 같은 모양**이다. 그래서 굵기를 나눈 비로 잰다.

**고른 값이다**(실행 규율 16). 견준 셋: 직각 1.41(정상 모서리) · 실측 36° 3.24(가시) ·
실측 31° 3.74(사용자가 짚음). 그 사이를 가르는 2.0 은 θ ≈ 59° 이고, 45° 사면(2.61)은 걸린다 —
45°에서 이미 꼭짓점이 선폭의 2.6배로 나가므로 걸리는 것이 맞다.
"""
# 그래도 **안 보이는 것은 안 센다** — 비만 보면 머리카락 같은 선까지 걸린다.
# **고른 값이다**: 사용자가 짚은 31° 사례의 돌출이 2.25 화면px 였으므로 그 절반을 바닥으로 둔다.
MITER_SPIKE_SCREEN_PX = 1.0
MITER_DEFAULT_LIMIT = 4.0                # SVG 기본 stroke-miterlimit (이보다 뾰족하면 렌더러가 깎는다)


def _polyline_joins(tag, attrs):
    """그 요소의 꼭짓점 목록 `[(vx, vy, 들어온 방향, 나갈 방향)]`. 순수 함수.

    곡선은 `_path_polyline` 이 잘게 펴 주므로 이음각이 180°에 가까워 저절로 걸러진다 —
    가시는 **사람이 찍은 꼭짓점**에서만 난다.
    """
    if tag in ("polygon", "polyline"):
        nums = [float(x) for x in re.findall(r"-?\d*\.?\d+(?:e-?\d+)?", _attr(attrs, "points", ""))]
        pts = list(zip(nums[0::2], nums[1::2]))
        if tag == "polygon" and len(pts) > 2:
            pts = pts + [pts[0], pts[1]]
        segs = [(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) for i in range(len(pts) - 1)]
    elif tag == "path":
        d = _attr(attrs, "d", "")
        segs = _path_polyline(d)
        # 닫힌 도형은 마지막 선분과 첫 선분 사이에도 꼭짓점이 있다 — 그 자리가 실제로 걸렸다.
        if segs and re.search(r"[Zz]", d) and _close(segs[-1][2], segs[0][0]) \
                and _close(segs[-1][3], segs[0][1]):
            segs = segs + [segs[0]]
    else:
        return []
    out = []
    for a, b in zip(segs, segs[1:]):
        if not (_close(a[2], b[0]) and _close(a[3], b[1])):
            continue                       # 붙어 있지 않으면 이음이 아니다(M 으로 건너뛴 자리)
        vin = (a[2] - a[0], a[3] - a[1])
        vout = (b[2] - b[0], b[3] - b[1])
        if not any(vin) or not any(vout):
            continue
        out.append((a[2], a[3], vin, vout))
    return out


def _close(a, b, tol=1e-6):
    return abs(a - b) <= tol


def miter_spike_hits(svg, view_width):
    """`[(요소 전체, 끼인각°, 돌출 화면 px)]`. 순수 함수 — 검사와 교정 도구가 함께 쓴다."""
    scale = screen_scale(view_width)       # SVG px × (1/scale) = 화면 실효 px
    hits = []
    for m in re.finditer(r"<(path|polygon|polyline)([^>]*?)/?>", svg):
        tag, attrs, whole = m.group(1), m.group(2), m.group(0)
        stroke = (_effective(svg, m.start(), attrs, "stroke") or "").strip().lower()
        if not stroke or stroke == "none":
            continue
        join = (_effective(svg, m.start(), attrs, "stroke-linejoin") or "miter").strip().lower()
        if join != "miter":
            continue
        try:
            width = float(_effective(svg, m.start(), attrs, "stroke-width") or 1.0)
            limit = float(_effective(svg, m.start(), attrs, "stroke-miterlimit")
                          or MITER_DEFAULT_LIMIT)
        except (TypeError, ValueError):
            continue
        if width <= 0:
            continue
        worst = None
        for _vx, _vy, vin, vout in _polyline_joins(tag, attrs):
            # 들어온 방향의 **반대**와 나갈 방향 사이가 끼인각이다.
            a1 = math.atan2(-vin[1], -vin[0])
            a2 = math.atan2(vout[1], vout[0])
            theta = abs(math.degrees(a2 - a1)) % 360.0
            if theta > 180.0:
                theta = 360.0 - theta
            half = math.sin(math.radians(theta) / 2.0)
            if half <= 1e-9 or 1.0 / half > limit:
                continue                   # 렌더러가 깎는다(bevel) — 가시가 안 남는다
            if 1.0 / half <= MITER_SPIKE_RATIO:
                continue                   # 모서리이지 가시가 아니다(직각·둔각)
            out_px = (width / 2.0) * (1.0 / half - 1.0) / scale
            if out_px > MITER_SPIKE_SCREEN_PX and (worst is None or out_px > worst[1]):
                worst = (theta, out_px)
        if worst:
            hits.append((whole, worst[0], worst[1]))
    return hits


#   어긋난 꼭짓점 — 같은 꼭짓점이어야 할 두 점이 몇 px 차이로 따로 찍혔다 (열린 날 2026-11-20).
#   사용자: *"선이 끝점에서 만나게 하는게 어렵나? 좌표 그냥 일치시키게만 하면 되는거일텐데"*.
#   재는 것: 요소들의 꼭짓점(polygon·polyline 점 · path 선분 끝 · line 끝 · rect 모서리)을 모아
#   **거의 같지만 같지 않은** 쌍을 센다. 같은 좌표(차이 0)는 이음이고, 멀면 다른 점이다.
#   못 보는 것: ⑴ `transform` 이 걸린 요소(좌표계가 달라 견줄 수 없어 뺀다) ⑵ 꼭짓점이 상대 선의
#   **가운데**에 떨어진 T자 어긋남 ⑶ 곡선(A·Q·C) 위 점은 끝점만 본다.
ISO_VERTEX_GAP_MIN = 0.05
"""이보다 작은 차이는 반올림 잡음으로 본다(SVG 좌표 소수 둘째 자리 = 0.01, 화면에서 안 보인다)."""
ISO_VERTEX_GAP_MAX = 3.0
"""이보다 먼 끝은 일부러 띄운 것으로 본다. **잰 값**(2026-11-20, 입체 그림 42장 · `audit_iso_vertex_gap.py`):
0.05~3px 쌍 7개는 셋 다 결함(베드 45° 외형선 끝 · 게이팅 뒷벽선이 입구 호를 2.1px 넘음)이었고,
3~12px 쌍 41개는 다른 꼭짓점 곁에서 일부러 끝낸 선(벤투리 관 끝 11px 등)이 대부분이라 문턱 밖에 둔다."""


ISO_VERTEX_TURN_DEG = 30.0
"""꺾은선 가운데 점은 이만큼 꺾여야 꼭짓점으로 센다 — 곡선을 펴 놓은 점(호 90°를 4~8토막 → 11~22°)은
모서리가 아니다. 입체 상자 모서리는 60° 이상 꺾인다."""


def _chain_corners(chain, closed):
    """점 사슬에서 꼭짓점만 — 열린 사슬의 두 끝 + ISO_VERTEX_TURN_DEG 이상 꺾인 가운데 점."""
    pts = [p for i, p in enumerate(chain) if i == 0 or p != chain[i - 1]]
    if closed and len(pts) > 2 and pts[0] == pts[-1]:
        pts = pts[:-1]
    n = len(pts)
    if n < 2:
        return pts
    out = [] if closed else [pts[0], pts[-1]]
    idx = range(n) if closed else range(1, n - 1)
    for i in idx:
        a, b, c = pts[i - 1], pts[i], pts[(i + 1) % n]
        v1, v2 = (b[0] - a[0], b[1] - a[1]), (c[0] - b[0], c[1] - b[1])
        n1, n2 = math.hypot(*v1), math.hypot(*v2)
        if n1 < 1e-9 or n2 < 1e-9:
            continue
        cos = max(-1.0, min(1.0, (v1[0] * v2[0] + v1[1] * v2[1]) / (n1 * n2)))
        if math.degrees(math.acos(cos)) >= ISO_VERTEX_TURN_DEG:
            out.append(b)
    return out


def _outline_elements(svg):
    """윤곽선 요소마다 `(요소 번호, 꼭짓점 목록, 열린 끝 목록, 선분 목록)`.

    윤곽선 = 획이 있고 획 색이 채움 색과 다른 요소. 면을 칠하며 같은 색 가는 획으로 틈만 메운
    조각(획 = 채움)과 지시선(`class='leader'` 묶음)은 눈에 «선»으로 안 보이므로 뺀다.
    transform 이 걸린 요소·조상 그룹도 뺀다(좌표계가 달라 견줄 수 없다).
    """
    svg = _drawable(svg)
    skip = [(s, e) for s, e, _b in _tagged_group_spans(svg, ("leader", "dim"))]
    out = []
    for k, m in enumerate(re.finditer(r"<(polygon|polyline|path|line|rect)\b([^>]*?)/?>", svg)):
        tag, attrs = m.group(1), m.group(2)
        if _attr(attrs, "transform") or _inherited_attr(svg, m.start(), "transform"):
            continue
        if any(s <= m.start() < e for s, e in skip):
            continue                     # 지시선·치수선 — 대상에서 일부러 띄운다(치수보조선 틈)
        if (_effective(svg, m.start(), attrs, "stroke-dasharray") or "none").strip().lower() != "none":
            continue                     # 파선(숨은선·중심선·안내선)은 끝이 허공에 있는 것이 규격이다
        stroke = (_effective(svg, m.start(), attrs, "stroke") or "none").strip().lower()
        fill = (_effective(svg, m.start(), attrs, "fill") or "").strip().lower()
        if stroke == "none" or stroke == fill:
            continue
        ends, segs = [], []
        try:
            width = float(_effective(svg, m.start(), attrs, "stroke-width") or 1.0)
            if tag in ("polygon", "polyline"):
                nums = [float(x) for x in
                        re.findall(r"-?\d*\.?\d+(?:e-?\d+)?", _attr(attrs, "points", ""))]
                chains = [(list(zip(nums[0::2], nums[1::2])), tag == "polygon")]
            elif tag == "path":
                d = _attr(attrs, "d", "")
                chains, cur = [], []
                for s in _path_polyline(d):
                    if cur and _close(cur[-1][0], s[0]) and _close(cur[-1][1], s[1]):
                        cur.append((s[2], s[3]))
                    else:
                        if cur:
                            chains.append(cur)
                        cur = [(s[0], s[1]), (s[2], s[3])]
                if cur:
                    chains.append(cur)
                chains = [(ch, len(ch) > 2 and ch[0] == ch[-1]) for ch in chains]
            elif tag == "ellipse":
                cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
                rx, ry = float(_attr(a, "rx", "0")), float(_attr(a, "ry", "0"))
                if rx > 0 and ry > 0:
                    ring = [(cx + rx * math.cos(2 * math.pi * k / 24), cy + ry * math.sin(2 * math.pi * k / 24))
                            for k in range(25)]
                    edges = [(p[0], p[1], q[0], q[1]) for p, q in zip(ring, ring[1:])]
                    if fill != "none":
                        filled.append(("poly", edges))
                    if stroke != "none":
                        strokes.extend((e, width / 2.0, fill != "none") for e in edges)
            elif tag == "line":
                chains = [([(float(_attr(attrs, "x1", "0")), float(_attr(attrs, "y1", "0"))),
                            (float(_attr(attrs, "x2", "0")), float(_attr(attrs, "y2", "0")))], False)]
            else:
                if _attr(attrs, "rx") or _attr(attrs, "ry"):
                    continue                 # 둥근 사각은 모서리 점이 없다
                x, y = float(_attr(attrs, "x", "0")), float(_attr(attrs, "y", "0"))
                w, h = float(_attr(attrs, "width", "0")), float(_attr(attrs, "height", "0"))
                chains = [([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], True)]
        except (TypeError, ValueError):
            continue
        corners = []
        for ch, closed in chains:
            corners += _chain_corners(ch, closed)
            if not closed and len(ch) >= 2:
                ends += [ch[0], ch[-1]]
            ring = ch + [ch[0]] if closed else ch
            segs += [(ring[i], ring[i + 1]) for i in range(len(ring) - 1)]
        out.append((k, corners, ends, segs, width))
    return out


def _point_seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dy * dy
    t = 0.0 if L2 < 1e-12 else max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)


ISO_DEPTH_SLOPE = (0.40, 0.75)
"""깊이 방향 모서리의 기울기 띠 |Δy/Δx| — 등축 0.58 · 캐비닛 0.5 를 가운데 둔다(audit_convention_drift 와 같은 띠)."""
ISO_DEPTH_PARALLEL_MIN = 4
"""같은 방향(0.5° 안) 기울어진 곧은 변이 이만큼이면 입체 그림이다. 상자 하나가 깊이 변 넷을 가진다.
곡선을 펴 놓은 그래프는 기울기가 점마다 달라 같은 방향 넷이 드물다."""
ISO_DEPTH_EDGE_MIN = 16.0
"""이보다 짧은 변은 곡선 토막·화살촉으로 보고 안 센다(SVG px). 첫 측정(6)에서 같은 쪽을 보는 화살촉
여럿의 변(8~14px)이 「같은 방향 넷」을 채워 블록선도가 입체로 잡혔다."""


def iso_depth_parallels(svg, include_singles=False):
    """가장 흔한 깊이 방향에 놓인 곧은 변 수 — 입체 그림인지 가르는 자. 순수 함수.
    include_singles — 홑 선분도 센다(빠진 그림을 사람이 다시 볼 때만, `audit_iso_vertex_gap --singles`)."""
    svg = _drawable(svg)
    bins = {}
    # 홑 선분은 두 끝이 모두 다른 요소의 끝점(0.5px 안)과 맞물릴 때만 센다 — 철사 틀 입체(단위정 큐브를
    # `<line>` 열둘로 그린 것, 기계재료 fig-metal-cells · fig-q01-slip-system)는 모서리끼리 끝을 나누고,
    # 방향장 눈금·빗금은 끝이 허공이나 변 가운데에 있다(2026-11-20 홑 선분 11장을 렌더로 본 판정).
    ends = []
    for m in re.finditer(r"<(line|path)\b([^>]*?)/?>", svg):
        a = m.group(2)
        try:
            if m.group(1) == "line":
                ends += [(float(_attr(a, "x1", "0")), float(_attr(a, "y1", "0"))),
                         (float(_attr(a, "x2", "0")), float(_attr(a, "y2", "0")))]
            else:
                ps = _path_pieces(_attr(a, "d", ""))
                if ps:
                    ends += [(ps[0][0][0], ps[0][0][1]), (ps[-1][0][2], ps[-1][0][3])]
        except (TypeError, ValueError):
            continue

    def shared(p):
        return sum(1 for q in ends if abs(q[0] - p[0]) <= 0.5 and abs(q[1] - p[1]) <= 0.5) >= 2

    for k, m in enumerate(re.finditer(r"<(polygon|polyline|path|line)\b([^>]*?)/?>", svg)):
        tag, attrs = m.group(1), m.group(2)
        if _attr(attrs, "transform") or _inherited_attr(svg, m.start(), "transform"):
            continue
        try:
            if tag in ("polygon", "polyline"):
                nums = [float(x) for x in
                        re.findall(r"-?\d*\.?\d+(?:e-?\d+)?", _attr(attrs, "points", ""))]
                p = list(zip(nums[0::2], nums[1::2]))
                if tag == "polygon" and len(p) > 2:
                    p = p + [p[0]]
                segs = [(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]) for i in range(len(p) - 1)]
            elif tag == "path":
                pieces = _path_pieces(_attr(attrs, "d", ""))
                segs = [s for s, curved in pieces if not curved]
                npieces = len(pieces)
            else:
                segs = [(float(_attr(attrs, "x1", "0")), float(_attr(attrs, "y1", "0")),
                         float(_attr(attrs, "x2", "0")), float(_attr(attrs, "y2", "0")))]
            if tag != "path":
                npieces = len(segs)
        except (TypeError, ValueError):
            continue
        # 홑 선분(`<line>`·두 점 path)은 안 센다 — 방향장의 기울기 눈금처럼 같은 방향 짧은 선을
        # 늘어놓은 그래프가 「같은 방향 넷」을 채웠다(2026-11-20 공학수학 1 fig-direction-field).
        # 입체의 깊이 변은 면·윤곽 사슬의 한 변이다.
        if npieces < 2 and tag != "polygon" and not include_singles:
            if not (segs and shared(segs[0][:2]) and shared(segs[-1][2:])):
                continue
        for x1, y1, x2, y2 in segs:
            dx, dy = x2 - x1, y2 - y1
            if abs(dx) < 1e-9 or math.hypot(dx, dy) < ISO_DEPTH_EDGE_MIN:
                continue
            if ISO_DEPTH_SLOPE[0] <= abs(dy / dx) <= ISO_DEPTH_SLOPE[1]:
                ang = round(math.degrees(math.atan2(dy, dx)) % 180.0 * 2) / 2.0
                bins.setdefault(ang, set()).add((round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1)))
    return max((len(v) for v in bins.values()), default=0)


def is_iso_figure(svg, include_singles=False):
    """입체 그림인가 — 공용 프리미티브 표식이 있거나 같은 방향 깊이 변이 ISO_DEPTH_PARALLEL_MIN 이상."""
    if re.search(r"class\s*=\s*['\"](?:iso-tube|iso-pipe|iso-box)['\"]", svg or ""):
        return True
    return iso_depth_parallels(svg or "", include_singles) >= ISO_DEPTH_PARALLEL_MIN


def iso_vertex_gap_issues(fig_id, svg):
    """입체 그림의 어긋난 꼭짓점. 순수 함수 — 빌드·회귀가 함께 쓴다."""
    if not is_iso_figure(svg):
        return []
    hits = iso_vertex_gap_hits(svg)
    if not hits:
        return []
    a, b, d = max(hits, key=lambda t: t[2])
    return ["%s: [어긋난 꼭짓점] 입체 그림에서 만나야 할 꼭짓점 %d쌍이 %.2f~%.2fpx 떨어져 따로 찍혔다"
            " — 가장 큰 것 (%.2f,%.2f)↔(%.2f,%.2f). 두 요소가 같은 좌표(같은 변수)를 쓰게 할 것"
            % (fig_id, len(hits), min(h[2] for h in hits), d, a[0], a[1], b[0], b[1])]


def iso_vertex_gap_hits(svg, lo=ISO_VERTEX_GAP_MIN, hi=ISO_VERTEX_GAP_MAX):
    """`[(허공 끝, 가까운 꼭짓점, 차이)]` — 윤곽선의 **열린 끝**이 어느 선에도 안 닿았는데(차이 < lo 인
    선분이 없다) 다른 윤곽선의 꼭짓점이 lo ≤ 차이 ≤ hi 안에 있다. 순수 함수 — 빌드·감사·회귀가 함께 쓴다.

    «선이 끝점에서 안 만난다» 를 그대로 옮긴 것이다 — 끝이 어떤 선(가운데든 끝이든)에 닿으면 이음이고,
    닿지 않은 채 몇 px 옆에 꼭짓점이 있으면 그 꼭짓점과 만나야 했던 끝이다. 같은 요소의 꼭짓점은
    상대로 안 친다(한 요소 안의 짧은 변은 그린 사람이 일부러 찍은 것이다).

    «닿았다» 는 상대 선의 **칠해진 획 안**(중심선에서 상대 굵기 절반 + lo 안)이다 — 모서리 맞댐 처방
    (`fix_corner_notch.py`)이 바깥 모서리를 메우려고 끝을 상대 굵기 절반만큼 일부러 넘기므로, 그
    자리는 눈에 이어져 보이고 이 자도 이음으로 본다.
    """
    els = _outline_elements(svg)
    # 끝끼리 정확히 맞물린 요소는 한 사슬로 묶는다 — 호를 두 점짜리 선 여럿으로 토막 내 그린 것의
    # 이웃 점(1~2px 간격)은 어긋남이 아니다(2026-11-20 기계공작법 fig-10-gating 첫 측정).
    parent = list(range(len(els)))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    by_end = {}
    for i, el in enumerate(els):
        for p in el[2]:
            by_end.setdefault(p, []).append(i)
    for idx in by_end.values():
        for j in idx[1:]:
            parent[root(j)] = root(idx[0])
    chain_pts = {}
    for i, el in enumerate(els):
        chain_pts.setdefault(root(i), set()).update(pt for seg in el[3] for pt in seg)
    out, seen = [], set()
    for i, (k, _c, ends, segs, _w) in enumerate(els):
        own = chain_pts[root(i)]                    # 자기 사슬의 점은 상대가 아니다
        for p in ends:
            touched = any(_point_seg_dist(p, a, b) < w2 / 2.0 + lo
                          for k2, _c2, _e2, segs2, w2 in els if k2 != k for a, b in segs2)
            if touched:
                continue
            best = None
            for k2, corners2, ends2, _s2, _w2 in els:
                if k2 == k:
                    continue
                for q in corners2:
                    if q in own:
                        continue
                    d = math.hypot(q[0] - p[0], q[1] - p[1])
                    if lo <= d <= hi and (best is None or d < best[1]):
                        best = (q, d)
            if best and (p, best[0]) not in seen:
                seen.add((p, best[0]))
                out.append((p, best[0], best[1]))
    return out


# ★ 치수보조선이 지점 기호 · 화살촉 · 롤러를 지난다 (열린 날 2026-11-22, 재발).
#   사용자 2026-11-21 「지점이랑 치수보조선이랑 왜 겹치게 그리지」 — 그때는 gen_artifact_beam_figs 한 생성기만 고쳤다.
#   2026-11-22 「이런거 반력쪽에 안겹치게 하라고 하지 않았나」 — 고체 ch03 fig-03-pr1-gantry-beam(svg_tbfig) 의 1.5 보조선이
#   핀 A 삼각형 · 바닥 빗금을 뚫었다.
#   기존 자가 못 본 까닭: C10 은 보조선 두 끝(면 쪽 간격 · 치수선 너머 넘김)만 재고 몸통이 무엇을 지나는지 안 봤다,
#   svg_tbfig.tidy_overlaps 는 같은 줄에 포개진 선(축 겹침)만 보고 가로지르는 도형은 안 봤다.
#   재는 것: 치수 그룹 안 축 정렬 보조선(가로 치수의 세로선 · 세로 치수의 가로선)이 그룹 밖의 닫힌 삼각형
#   (지점 기호 · 화살촉) 또는 속 빈 작은 원(롤러 · 핀 이음)의 속을 EXT_CROSS_MIN_PX 넘게 지나는가.
#   같은 줄 위 화살 · 작용선의 두 꼴(키 dim_ext_reach, 같은 날 사용자 고체 ch02 우력 그림): 하중 화살과 포개짐(「치수보조선이랑
#   화살표랑 왜 겹치지」) · 재는 화살 · 작용선까지 못 미치고 사이 외형선에서 끊김(「얘는 화살표랑 먼데 왜 연장을 안하지」).
#   2026-12-04 사용자 「구간 1 이거 지점이랑 선이랑 겹치잖아 그러면 치수보조선을 줄여야지 안겹치게」(응고 ch13 fig-13-overhang-conditions) —
#   사다리꼴 받침 · 밝은 회색으로 채운 롤러 원을 이 자가 못 봐서 0건이었다(삼각형 · 흰 원만 보던 사각지대). 넓힌 것: 4~8 꼭짓점 닫힌 다각형
#   (축 정렬 직사각형 · 한 변 64 초과 제외) · 밝은 무채색 채움 원. 못 보는 것: 사각형으로 그린 벽 · 받침, 기울어진 보조선, transform 걸린 요소, path 로 그린 화살 몸통.
EXT_CROSS_MIN_PX = 1.0
"""이보다 짧게 스치는 것(꼭짓점 · 변 끝에 닿기)은 안 센다 — 고른 값(반올림 0.01 보다 크고 선 굵기 1 수준)."""
SUPPORT_CIRCLE_MAX_R = 8.0
"""지점 쪽 작은 원의 반지름 상한 — 롤러 3.5 · 핀 이음 5 · 힌지 6(svg_tbfig). 큰 원(도르래 · 단면)은 축까지 재는
치수가 일부러 가로지를 수 있어(centerline_style_issues 주석) 뺀다. 고른 값."""


def dim_extension_segments(svg):
    """치수 그룹마다 보조선 `[(x1, y1, x2, y2)]` — 첫 점이 재는 면 쪽(치수선에서 먼 끝)으로 돌려 준다."""
    out = []
    for _s, _e, body in _tagged_group_spans(svg, ("dim",)):
        segs = []
        for m in re.finditer(r"<line\b([^>]*?)/?>", body):
            try:
                segs.append(tuple(float(_attr(m.group(1), k, "0")) for k in ("x1", "y1", "x2", "y2")))
            except ValueError:
                continue
        vert = [s for s in segs if abs(s[0] - s[2]) < 1e-6 and abs(s[1] - s[3]) > 1e-6]
        horz = [s for s in segs if abs(s[1] - s[3]) < 1e-6 and abs(s[0] - s[2]) > 1e-6]
        picked = dim_extension_pick(vert, horz)
        if not picked:
            continue
        isv = picked is vert
        base = (horz[0][1] if isv else vert[0][0])           # 치수선 자리(보조선과 직교하는 선의 공통 좌표)
        for s in picked:
            a, b = (s[1], s[3]) if isv else (s[0], s[2])
            if abs(b - base) > abs(a - base):                # 먼 끝을 앞으로
                s = (s[2], s[3], s[0], s[1])
            out.append(s)
    return out


def dim_extension_pick(vert, horz):
    """치수 한 벌의 세로선 · 가로선 중 보조선 쪽. 보조선은 서로 다른 자리(두 끝)에 서고 치수선 조각은 한 줄 위에 있다 —
    개수로 가르면 좁은 치수(치수선이 바깥으로 두 조각 연장)에서 치수선 연장을 보조선으로 읽었다(응고 ch14 secant δ, 2026-11-22)."""
    vx = {round(s[0], 2) for s in vert}
    hy = {round(s[1], 2) for s in horz}
    if len(vx) >= 2 and len(hy) == 1:
        return vert
    if len(hy) >= 2 and len(vx) == 1:
        return horz
    return []


EXT_POLY_MAX_VERTS = 8       # 고른 값: 사다리꼴 받침(4) · 빗금 달린 핀(5~6)을 덮고 꼭짓점이 많은 몸체 윤곽(곡선 근사)은 거르는 상한
EXT_POLY_MAX_SIDE_PX = 64.0  # 잰 값: 응고 ch13 사다리꼴 핀 48 · 롤러 받침 26 x 22 를 덮는 가장 작은 2의 거듭제곱 — 이보다 큰 다각형은 몸체
"""지점 기호로 읽는 다각형의 꼭짓점 수 상한 · 상자 한 변 상한(SVG 단위) — 사다리꼴 롤러 받침 26 x 22 · 핀 받침 48 실측에 맞춘 고른 값.
이보다 큰 다각형(벽 · 몸체)은 재는 대상일 수 있어 안 센다."""


def _is_light_neutral_fill(fill, stroke):
    """채움이 밝은 무채색이고 획과 색이 다른 속 빈 표식인가 — 받침 몸통색(#e4e7ec 류). 색 채운 점(곡선 위 표식)은 아니다."""
    fill = (fill or "").strip().lower()
    m = re.fullmatch(r"#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})", fill)
    if not m or (stroke or "").strip().lower() in ("", "none", fill):
        return False
    r, g, b = (int(x, 16) for x in m.groups())
    return max(r, g, b) - min(r, g, b) <= 16 and min(r, g, b) >= 200


def _is_support_poly(pts):
    """축 정렬 직사각형(보 · 벽 · 상자)이 아니고 상자 변이 EXT_POLY_MAX_SIDE_PX 이하인 닫힌 다각형 — 지점 기호 후보."""
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    if max(xs) - min(xs) > EXT_POLY_MAX_SIDE_PX or max(ys) - min(ys) > EXT_POLY_MAX_SIDE_PX:
        return False
    if len(pts) == 4 and len({round(x, 2) for x in xs}) == 2 and len({round(y, 2) for y in ys}) == 2:
        return False
    return True


def ext_obstacles(svg, with_lines=False):
    """치수 · 지시선 그룹 밖의 지점 쪽 도형 — `("tri", 꼭짓점 셋)` · `("circ", (cx, cy, r))`.
    with_lines=True 면 `("line", (x1, y1, x2, y2, 굵기))` 도 — 생성기가 받침 바닥 · 빗금까지 비켜 시작할 때만 쓴다."""
    svg = _drawable(svg)
    skip = [(s, e) for s, e, _b in _tagged_group_spans(svg, ("dim", "leader"))]
    out = []
    for m in re.finditer(r"<(polygon|path|circle|line)\b([^>]*?)/?>", svg):
        tag, attrs = m.group(1), m.group(2)
        if any(s <= m.start() < e for s, e in skip):
            continue
        if _attr(attrs, "transform") or _inherited_attr(svg, m.start(), "transform"):
            continue
        fill = (_effective(svg, m.start(), attrs, "fill") or "").strip().lower()
        try:
            if tag == "circle":
                r = float(_attr(attrs, "r", "0"))
                # 속 빈 원(흰 채움 — 롤러 굴림 · 핀 이음)만. 색 채운 점은 곡선 위 표식이라 그 자리를 재는 보조선이 지나는 것이 뜻이다
                # (응고 ch13 fig-f-13-cantilever 단면 x 의 처짐 점 — 첫 실행에서 걸려 판정).
                #   받침 몸통색(밝은 회색 채움 + 회색 획 — 응고 ch13 롤러, 2026-12-04 열림)도 같은 속 빈 원이다.
                if 0 < r <= SUPPORT_CIRCLE_MAX_R and (fill in ("#fff", "#ffffff", "white")
                                                      or _is_light_neutral_fill(fill, _effective(svg, m.start(), attrs, "stroke"))):
                    out.append(("circ", (float(_attr(attrs, "cx", "0")), float(_attr(attrs, "cy", "0")), r)))
            elif tag == "ellipse":
                cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
                rx, ry = float(_attr(a, "rx", "0")), float(_attr(a, "ry", "0"))
                if rx > 0 and ry > 0:
                    ring = [(cx + rx * math.cos(2 * math.pi * k / 24), cy + ry * math.sin(2 * math.pi * k / 24))
                            for k in range(25)]
                    edges = [(p[0], p[1], q[0], q[1]) for p, q in zip(ring, ring[1:])]
                    if fill != "none":
                        filled.append(("poly", edges))
                    if stroke != "none":
                        strokes.extend((e, width / 2.0, fill != "none") for e in edges)
            elif tag == "line":
                if with_lines:
                    out.append(("line", tuple(float(_attr(attrs, k, "0")) for k in ("x1", "y1", "x2", "y2"))
                                + (float(_effective(svg, m.start(), attrs, "stroke-width") or 1.0),)))
            else:
                if fill in ("", "none"):
                    continue
                if tag == "polygon":
                    nums = [float(x) for x in re.findall(r"-?\d*\.?\d+(?:e-?\d+)?", _attr(attrs, "points", ""))]
                    pts = list(zip(nums[0::2], nums[1::2]))
                else:
                    d = _attr(attrs, "d", "")
                    if not re.search(r"[Zz]\s*$", d) or re.search(r"[AaCcQqSsTt]", d):
                        continue
                    pts = [(s[0], s[1]) for s in _path_polyline(d)]
                uniq = []
                for p in pts:
                    if not any(abs(p[0] - q[0]) < 1e-6 and abs(p[1] - q[1]) < 1e-6 for q in uniq):
                        uniq.append(p)
                if len(uniq) == 3:
                    stroke = (_effective(svg, m.start(), attrs, "stroke") or "").strip().lower()
                    out.append(("tri", uniq, fill == stroke))      # 셋째 = 채운 화살촉(채움 = 획) — 지점 기호는 속색이 다르다
                elif 4 <= len(uniq) <= EXT_POLY_MAX_VERTS and _is_support_poly(uniq):
                    out.append(("poly", uniq))                     # 사다리꼴 롤러 받침 · 오각 핀 받침 — 삼각형만 보던 사각지대(2026-12-04)
        except (TypeError, ValueError):
            continue
    return out


def ext_cross_interval(seg, ob):
    """축 정렬 보조선 `seg` 의 줄과 도형 `ob` 가 겹치는 구간 (lo, hi) — 보조선 방향 좌표. 안 만나면 None."""
    vert = abs(seg[0] - seg[2]) < 1e-6
    c = seg[0] if vert else seg[1]

    def to(p):                                   # (가로지르는 좌표, 보조선 방향 좌표)
        return (p[0], p[1]) if vert else (p[1], p[0])
    kind, g = ob[0], ob[1]
    if kind == "tri" and len(ob) > 2 and ob[2]:
        # 보조선 줄 위에 축이 놓인 화살촉(꼭짓점 하나와 맞은변 가운데가 다 줄 위)은 가로지름이 아니라 그 화살의 연장 —
        #   몸통과 함께 아래 colinear 자(겹침 · 못 미침)가 본다.
        pts = [to(p) for p in g]
        for i in range(3):
            o1, o2 = pts[(i + 1) % 3], pts[(i + 2) % 3]
            if abs(pts[i][0] - c) < 1.0 and abs((o1[0] + o2[0]) / 2.0 - c) < 1.0:
                return None
    if kind == "circ":
        a, l = to(g[:2])
        d = abs(a - c)
        if d >= g[2]:
            return None
        h = math.sqrt(g[2] ** 2 - d * d)
        return (l - h, l + h)
    if kind in ("tri", "poly"):
        pts = [to(p) for p in g]
        ys = []
        for p, q in zip(pts, pts[1:] + pts[:1]):
            if abs(p[0] - q[0]) < 1e-9:
                if abs(p[0] - c) < 1e-6:
                    ys += [p[1], q[1]]
                continue
            if (p[0] - c) * (q[0] - c) <= 0:
                ys.append(p[1] + (c - p[0]) / (q[0] - p[0]) * (q[1] - p[1]))
        return (min(ys), max(ys)) if ys else None
    if kind == "line":                           # 가로지르는 선만 — 같은 줄에 포개진 선은 tidy_overlaps 몫
        p, q, w = to(g[:2]), to(g[2:4]), g[4]
        if abs(p[0] - q[0]) < 1e-9 or (p[0] - c) * (q[0] - c) > 0:
            return None
        at = p[1] + (c - p[0]) / (q[0] - p[0]) * (q[1] - p[1])          # 만나는 점 ± 획의 반폭(보조선 방향으로 잰 것)
        half = w / 2.0 * math.hypot(q[0] - p[0], q[1] - p[1]) / abs(q[0] - p[0])
        return (at - half, at + half)
    return None


EXT_SHORT_SCREEN_PX = 12.0
"""보조선 줄 위 화살 · 작용선(파선)이 보조선 면 쪽 끝에서 이보다 멀면 「재는 대상까지 안 닿음」 — 간격 규격 4 의 세 배(고른 값).
사용자 2026-11-22 고체 ch02 fig-force-couple-transfer 「얘는 화살표랑 먼데 왜 연장을 안하지 치수보조선」(상자 아랫변에서 끊김)."""


EXT_LAND_PX = 10.0
"""화살 끝이 도형 선에서 이만큼 안이면 그 도형에 「내려앉은」 하중으로 본다 — 굵은 막대 반폭 2.5 + 화살을 띄운 7.5
(고체 ch02 fig-couple-equivalent P₁ 꼬리 · 막대 중심 10 실측). 고른 값."""


def ext_colinear_marks(svg):
    """치수 · 지시선 그룹 밖, 축 정렬 화살(몸통 + 축이 같은 화살촉)과 파선 작용선 — `[(종류, (x1, y1, x2, y2))]`.
    화살 = 한 끝이 채운 화살촉(채움 = 획) 꼭짓점 · 밑변 가운데에서 2.5px 안인 선. 구간은 줄 위의 화살촉까지 늘린다."""
    d = _drawable(svg)
    skip = [(s, e) for s, e, _b in _tagged_group_spans(d, ("dim", "leader"))]
    heads = [ob[1] for ob in ext_obstacles(svg) if ob[0] == "tri" and len(ob) > 2 and ob[2]]
    out = []
    for m in re.finditer(r"<line\b([^>]*?)/?>", d):
        if any(s <= m.start() < e for s, e in skip):
            continue
        a = m.group(1)
        try:
            x1, y1, x2, y2 = (float(_attr(a, k, "0")) for k in ("x1", "y1", "x2", "y2"))
        except ValueError:
            continue
        if not (abs(x1 - x2) < 1e-6 or abs(y1 - y2) < 1e-6) or math.hypot(x2 - x1, y2 - y1) < 2:
            continue
        dash = (_effective(d, m.start(), a, "stroke-dasharray") or "none").strip().lower() != "none"
        isv = abs(x1 - x2) < 1e-6
        cc_ = x1 if isv else y1

        def aligned(h):                                   # 촉의 축(꼭짓점 · 맞은변 가운데)이 이 선 위 — 직교 화살 촉은 남의 것
            for i in range(3):
                o1, o2 = h[(i + 1) % 3], h[(i + 2) % 3]
                a_, b_ = (h[i][0], (o1[0] + o2[0]) / 2.0) if isv else (h[i][1], (o1[1] + o2[1]) / 2.0)
                if abs(a_ - cc_) < 1.0 and abs(b_ - cc_) < 1.0:
                    return True
            return False
        tip = [] if dash else [h for h in heads if aligned(h) and any(math.hypot(p[0] - ex, p[1] - ey) <= 2.5 for ex, ey in ((x1, y1), (x2, y2))
                                       for p in h + [((h[i][0] + h[(i + 1) % 3][0]) / 2.0,
                                                      (h[i][1] + h[(i + 1) % 3][1]) / 2.0) for i in range(3)])]
        if tip:
            xs = [x1, x2] + [p[0] for h in tip for p in h]
            ys = [y1, y2] + [p[1] for h in tip for p in h]
            if abs(x1 - x2) < 1e-6:
                out.append(("arrow", (x1, min(ys), x1, max(ys))))
            else:
                out.append(("arrow", (min(xs), y1, max(xs), y1)))
        elif dash:
            out.append(("dash", (x1, y1, x2, y2)))
    return out


def dim_ext_support_hits(svg):
    """`[(보조선, 종류, 길이)]` — 종류 tri/circ: 지점 기호 · 화살촉 · 롤러 속을 지남, arrow: 줄 위 하중 화살과 포개짐,
    short: 줄 위 화살 · 작용선까지 안 닿고 EXT_SHORT_SCREEN_PX 넘게 끊김(길이 = 화면 px). 순수 함수."""
    obs = ext_obstacles(svg)
    marks = ext_colinear_marks(svg)
    vb = _attr(svg[svg.find("<svg"):svg.find(">") + 1], "viewBox") or "0 0 640 0"
    try:
        scale = screen_scale(float(vb.split()[2]))
    except (IndexError, ValueError):
        scale = 1.0
    # 「못 미침」 판정의 예외 — 화살 끝이 도형 외형선 위에 닿아 있으면(보 윗면에 내려앉은 하중) 그 도형 면이 재는 면이라
    #   보조선이 반대쪽 면에서 시작하는 것이 맞다(고체 ch03 gantry 1.5). 끝이 도형 속에 떠 있을 때만(상자 속 작용점) 못 미침이다.
    body = svg
    for s_, e_, _b in reversed(_tagged_group_spans(svg, ("dim", "measure", "leader"))):
        body = body[:s_] + body[e_:]
    hv = [p for ob in obs if ob[0] == "tri" for p in ob[1]]
    raw = list(_svg_segments(body))
    for m_ in re.finditer(r"<rect\b([^>]*?)/?>", body):            # 채운 사각형(보 · 상자)의 변도 외형선이다
        try:
            x_, y_, w_, h_ = (float(_attr(m_.group(1), k, "0")) for k in ("x", "y", "width", "height"))
        except ValueError:
            continue
        raw += [(x_, y_, x_ + w_, y_), (x_ + w_, y_, x_ + w_, y_ + h_), (x_, y_ + h_, x_ + w_, y_ + h_), (x_, y_, x_, y_ + h_)]
    tris = [ob[1] for ob in obs if ob[0] == "tri"]

    def own_edge(sg):                                             # 한 삼각형의 두 꼭짓점을 잇는 변(화살촉 · 지점 기호 자신)
        near_ = lambda p, q: math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5      # noqa: E731
        return any(sum(near_(v, (sg[0], sg[1])) or near_(v, (sg[2], sg[3])) for v in t) >= 2 for t in tris)
    outline = [sg for sg in raw if not own_edge(sg)]

    def blocked(c_, a_, b_, vert_):
        """보조선 끝과 화살 사이(a_~b_)에 같은 줄 위 다른 선(부재 · 외형선)이 있으면 그것이 재는 대상이다(트러스 F–B 부재)."""
        for sg in outline:
            if vert_ and abs(sg[0] - sg[2]) < 1e-6 and abs(sg[0] - c_) < 1.0:
                lo_, hi_ = sorted((sg[1], sg[3]))
            elif (not vert_) and abs(sg[1] - sg[3]) < 1e-6 and abs(sg[1] - c_) < 1.0:
                lo_, hi_ = sorted((sg[0], sg[2]))
            else:
                continue
            if min(hi_, b_) - max(lo_, a_) > 1.0:
                return True
        return False

    def lands_on_outline(px, py, vert_):
        for sg in outline:
            if vert_ and abs(sg[0] - sg[2]) < 1e-6 or (not vert_) and abs(sg[1] - sg[3]) < 1e-6:
                continue                                   # 화살과 나란한 선(몸통 자신)은 안 센다
            if _point_to_segment_distance(px, py, *sg[:4]) <= EXT_LAND_PX:
                return True
        return False

    hits = []
    for seg in dim_extension_segments(svg):
        vert = abs(seg[0] - seg[2]) < 1e-6
        c = seg[0] if vert else seg[1]
        far, other = (seg[1], seg[3]) if vert else (seg[0], seg[2])
        lo, hi = sorted((far, other))
        for ob in obs:
            iv = ext_cross_interval(seg, ob)
            if not iv:
                continue
            run = min(hi, iv[1]) - max(lo, iv[0])
            if run > EXT_CROSS_MIN_PX:
                hits.append((seg, ob[0], run))
        s = 1.0 if far > other else -1.0                     # 면 쪽(치수선에서 멀어지는) 방향
        short = None
        for kind, g in marks:
            if vert != (abs(g[0] - g[2]) < 1e-6) or abs((g[0] if vert else g[1]) - c) > 1.0:
                continue
            mlo, mhi = sorted((g[1], g[3]) if vert else (g[0], g[2]))
            run = min(hi, mhi) - max(lo, mlo)
            if kind == "arrow" and run > EXT_CROSS_MIN_PX:
                hits.append((seg, "arrow", run))
                continue
            dgap = (mlo - far) if s > 0 else (far - mhi)     # 면 쪽 끝에서 그 화살 · 작용선까지
            near = mlo if s > 0 else mhi
            if dgap > 0 and not lands_on_outline(*((c, near) if vert else (near, c)), vert) \
                    and not blocked(c, min(far, near), max(far, near), vert) \
                    and (short is None or dgap < short):
                short = dgap
        if short is not None and short / scale > EXT_SHORT_SCREEN_PX:
            hits.append((seg, "short", short / scale))
    return hits


def dim_ext_support_issues(fig_id, svg):
    """치수보조선이 지점 기호 · 화살촉 · 롤러를 지난 자리(키 dim_ext_support). 순수 함수 — 빌드 · 회귀가 함께 쓴다."""
    return [m for m in _dim_ext_messages(fig_id, svg) if "[보조선-지점]" in m]


def dim_ext_reach_issues(fig_id, svg):
    """치수보조선이 하중 화살과 포개지거나 재는 화살 · 작용선까지 안 닿은 자리(키 dim_ext_reach). 순수 함수."""
    return [m for m in _dim_ext_messages(fig_id, svg) if "[보조선-지점]" not in m]


def _dim_ext_messages(fig_id, svg):
    out = []
    for seg, k, run in dim_ext_support_hits(svg):
        where = "치수보조선 (%.1f, %.1f)–(%.1f, %.1f)" % seg
        if k == "arrow":
            out.append("%s: [보조선-화살] %s 이 같은 줄의 하중 화살과 %.1f px 포개진다 — 화살 끝(촉 꼭짓점 · 꼬리)에서 간격을 두고 "
                       "그 너머에서 시작할 것(KS B ISO 129-1 · docs/삽화-규격.md 「치수보조선은 도형에 닿지 않는다」)" % (fig_id, where, run))
        elif k == "short":
            out.append("%s: [보조선-못미침] %s 이 같은 줄의 화살 · 작용선에서 %.1f 화면px 떨어져 끊겼다 — 보조선은 재는 대상"
                       "(작용선 · 화살 끝)에서 간격만 두고 시작한다(사이 외형선은 지나도 된다)" % (fig_id, where, run))
        else:
            name = {"tri": "삼각형(지점 기호 · 화살촉)", "circ": "작은 원(롤러 · 핀)", "poly": "다각형(사다리꼴 · 오각 받침)"}[k]
            out.append("%s: [보조선-지점] %s 이 %s 속을 %.1f px 지난다 — 보조선은 도형에 닿지 않는다"
                       "(docs/삽화-규격.md 「치수보조선은 도형에 닿지 않는다」). 지점 · 반력 반대쪽에서 뽑거나 그 도형 너머에서 시작할 것"
                       " (svg_tbfig 는 tidy_overlaps 가 비켜 시작한다)" % (fig_id, where, name, run))
    return out


def miter_spike_issues(fig_id, view_width, svg):
    """예각 꼭짓점에 남는 마이터 가시. 순수 함수 — 빌드·회귀가 함께 쓴다."""
    return [
        "%s: [마이터 가시] 끼인각 %.0f° 꼭짓점에서 이음이 %.1f 화면px 튀어나온다 —"
        " 기본 `stroke-linejoin` 이 miter 라 예각이 뾰족한 끝으로 남는다."
        " 그 요소에 stroke-linejoin='round' 를 줄 것"
        " (`python tools/fix_miter_join.py <챕터> --apply`)" % (fig_id, theta, out_px)
        for _whole, theta, out_px in miter_spike_hits(svg, view_width)]


def leader_line_issues(fig_id, svg):
    """지시선 규격 위반. 순수 함수 — 빌드·회귀가 함께 쓴다.

    잰다: ⑴ 굵기 상한 ⑵ marker 화살촉을 붙이지 않았는가 ⑶ 대상 쪽 끝에 점 또는 그린
          화살촉(닫힌 삼각형)이 있는가 ⑷ 갈래끼리 교차하지 않는가.
    점과 화살촉 중 무엇이어야 하나(대상이 선인가 칸인가)는 `leader_target_issues` 가 잰다.
    **형상선과의 교차는 여기서 재지 않는다** — 글자를 지나가는 것은 F4 가 이미 잡고,
    도형선과의 교차는 '무엇이 형상선인가' 를 공통 코드가 알아야 해서 지금 자가 없다.
    그 판정은 렌더 육안 검수의 몫으로 남긴다(규칙 11: 미검증이면 미검증이라고 적는다).
    """
    out = []
    spans = leader_spans(svg)
    if not spans:
        return out
    circles = []
    for m in re.finditer(r"<circle([^>]*?)/?>", svg):
        a = m.group(1)
        try:
            circles.append((float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0")),
                            float(_attr(a, "r", "0"))))
        except ValueError:
            continue
    strokes = []
    for start, end, _body in spans:
        chunk = svg[start:end]
        heads = _leader_heads(chunk)
        for m in re.finditer(r"<(path|line)([^>]*?)/?>", chunk):
            tag, a = m.group(1), m.group(2)
            if tag == "path" and _is_triangle_path(_attr(a, "d", ""), True):
                continue                  # 그린 화살촉 — 선이 아니라 끝 모양이다
            width = _effective(svg, start + m.start(), a, "stroke-width")
            try:
                width = float(width)
            except (TypeError, ValueError):
                width = 0.0
            if width > LEADER_MAX_WIDTH + 1e-9:
                out.append(fig_id + ": [지시선] 굵기 %.1f > %g — 지시선은 가는 실선이다"
                           % (width, LEADER_MAX_WIDTH))
            if _attr(a, "marker-end") or _attr(a, "marker-start"):
                out.append(fig_id + ": [지시선] 화살촉이 붙었다 — 이 리포에서 채운 화살촉은"
                                    " '방향'의 뜻이라 혼동된다. 대상 쪽 끝은 점으로 찍을 것")
            dstr = (_attr(a, "d", "") if tag == "path" else
                    "M%s %s L%s %s" % (_attr(a, "x1", "0"), _attr(a, "y1", "0"),
                                       _attr(a, "x2", "0"), _attr(a, "y2", "0")))
            segs = _path_polyline(dstr)
            if not segs:
                continue
            strokes.append(segs)
            tipx, tipy = segs[-1][2], segs[-1][3]
            dotted = any(r <= LEADER_DOT_MAX_R
                         and _distance((cx, cy), (tipx, tipy)) <= LEADER_DOT_TOL
                         for cx, cy, r in circles)
            headed = any(_distance(base, (tipx, tipy)) <= LEADER_DOT_TOL for base, _apex in heads)
            if not (dotted or headed):
                out.append(fig_id + ": [지시선] 대상 쪽 끝 (%.0f, %.0f) 에 점도 화살촉도 없다 — "
                           "선을 가리키면 화살촉(`leader_arrow_svg`), 칸 안이면 반지름 %g 이하 점"
                           % (tipx, tipy, LEADER_DOT_MAX_R))
    for i, a in enumerate(strokes):
        for b in strokes[i + 1:]:
            if any(_segments_cross(s, t) for s in a for t in b):
                out.append(fig_id + ": [지시선] 갈래끼리 교차한다 — 한 라벨에서 여러 갈래로"
                                    " 뻗을 때 갈래는 서로 만나지 않아야 한다")
                break
    return out


def leader_shoulder_issues(fig_id, svg):
    """KS B 0001 그림 94 「ㅡ/」 어깨 검증: 사선 구간이 있는 지시선은 수평 어깨선(길이 >= 3px)을 포함해야 한다."""
    out = []
    spans = leader_spans(svg)
    if not spans:
        return out
    for start, end, _body in spans:
        chunk = svg[start:end]
        for m in re.finditer(r"<(path|line)([^>]*?)/?>", chunk):
            tag, a = m.group(1), m.group(2)
            if tag == "path" and _is_triangle_path(_attr(a, "d", ""), True):
                continue
            dstr = (_attr(a, "d", "") if tag == "path" else
                    "M%s %s L%s %s" % (_attr(a, "x1", "0"), _attr(a, "y1", "0"),
                                       _attr(a, "x2", "0"), _attr(a, "y2", "0")))
            segs = _path_polyline(dstr)
            if not segs:
                continue
            has_diag = any(abs(sx2 - sx1) > 1.5 and abs(sy2 - sy1) > 1.5 for sx1, sy1, sx2, sy2 in segs)
            has_shoulder = any(abs(sy2 - sy1) <= 1.0 and abs(sx2 - sx1) >= 3.0 for sx1, sy1, sx2, sy2 in segs)
            if has_diag and not has_shoulder:
                out.append(fig_id + ": [지시선] 수평 어깨선(ㅡ/) 없이 사선 끝에 글자를 바로 매달았다 — "
                           "svg_tbfig.region_label/outline_label(ㅡ/ 어깨 위 글자) 규격을 따를 것")
    return out


# 고른 값 — 채운 칸의 테두리에서 이만큼 안이면 「경계 위」로 본다. 점 반지름(≈2)에 테두리 선
#   절반(≈1)을 더한 크기다. 이보다 크면 가는 칸(높이 16 게이트)의 안쪽 전부가 경계가 된다.
LEADER_EDGE_TOL = 3.0
# 고른 값 — 선 획에서 이만큼 더 벗어나도 「그 선에 닿았다」로 본다. 끝점 점(r≈2)이 획에 겹쳐
#   보이면 닿은 것이라 점 반지름에 반올림 0.5 를 더했다. 첫 실행(1.0)에서 동역학 fig-ut-change 의
#   점이 굵기 2.6 화살표 가장자리에 걸쳐 렌더에서 닿아 보이는데 2.32 로 「허공」이 났다.
LEADER_STROKE_SLACK = 2.5


def _leader_target_shapes(svg, spans):
    """지시선 밖의 채운 도형과 선 획. ([(kind, geom)], [(seg, half_width, owned)]) — 순수 함수.

    `owned` 는 그 획이 채운 도형 자기 테두리인가. 「경계 위」는 **남의 선**이 그 테두리와 겹칠 때만
    갈린다(칸 테두리 = 2차 가지 선). 자기 테두리만 있는 자리(T형 단면의 두께를 가리키는 지시선,
    두 판 사이 틈새)는 이름이 안 갈린다 — 첫 실행에서 고체역학 네 건이 그렇게 오신고였다.
    """
    filled, strokes = [], []
    for m in re.finditer(r"<(rect|circle|ellipse|line|path)\b([^>]*?)/?>", svg):
        if in_leader(spans, m.start()):
            continue
        tag, a = m.group(1), m.group(2)
        fill = _effective(svg, m.start(), a, "fill", "black")
        stroke = _effective(svg, m.start(), a, "stroke", "none")
        try:
            width = float(_effective(svg, m.start(), a, "stroke-width", "1") or 1)
        except ValueError:
            width = 1.0
        # 면과 같은 색 테는 선이 아니다 — 조각 경계 틈을 메우는 이음 테(0.6)다. 선으로 세면 조각으로 나눠 칠한
        # 빈자리 속 어디나 「선 위」가 되어 칸 안을 짚은 화살촉을 못 잡았다(2026-09-26 기계공작법 ch10 MFG10-LEADER).
        if stroke != "none" and stroke == fill:
            stroke = "none"
        try:
            if tag == "rect":
                x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
                w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
                edges = [(x, y, x + w, y), (x + w, y, x + w, y + h), (x + w, y + h, x, y + h), (x, y + h, x, y)]
                if fill != "none":
                    filled.append(("poly", edges))
                if stroke != "none":
                    strokes.extend((e, width / 2.0, fill != "none") for e in edges)
            elif tag == "circle":
                cx, cy, r = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0")), float(_attr(a, "r", "0"))
                if fill != "none":
                    filled.append(("circle", (cx, cy, r)))
                # 원 테도 선이다 — 안 세면 칸 안 작은 원(기공)의 테에 닿은 화살촉을 「칸 안 화살촉」으로
                # 오신고했다(2026-09-26 fig-10-dendrite-growth). 24 조각 근사.
                if stroke != "none" and r > 0:
                    ring = [(cx + r * math.cos(2 * math.pi * k / 24), cy + r * math.sin(2 * math.pi * k / 24))
                            for k in range(25)]
                    strokes.extend(((p[0], p[1], q[0], q[1]), width / 2.0, fill != "none")
                                   for p, q in zip(ring, ring[1:]))
            elif tag == "ellipse":
                cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
                rx, ry = float(_attr(a, "rx", "0")), float(_attr(a, "ry", "0"))
                if rx > 0 and ry > 0:
                    ring = [(cx + rx * math.cos(2 * math.pi * k / 24), cy + ry * math.sin(2 * math.pi * k / 24))
                            for k in range(25)]
                    edges = [(p[0], p[1], q[0], q[1]) for p, q in zip(ring, ring[1:])]
                    if fill != "none":
                        filled.append(("poly", edges))
                    if stroke != "none":
                        strokes.extend((e, width / 2.0, fill != "none") for e in edges)
            elif tag == "line":
                if stroke != "none":
                    strokes.append(((float(_attr(a, "x1", "0")), float(_attr(a, "y1", "0")),
                                     float(_attr(a, "x2", "0")), float(_attr(a, "y2", "0"))),
                                    width / 2.0, False))
            else:
                dstr = _attr(a, "d", "")
                segs = _path_polyline(dstr)
                if not segs:
                    continue
                closed = fill != "none" and bool(re.search(r"[Zz]\s*$", dstr.strip()))
                if stroke != "none":
                    strokes.extend((s, width / 2.0, closed) for s in segs)
                if closed:
                    closing = (segs[-1][2], segs[-1][3], segs[0][0], segs[0][1])
                    filled.append(("poly", list(segs) + [closing]))
        except ValueError:
            continue
    return filled, strokes


def _point_seg_distance(px, py, seg):
    x1, y1, x2, y2 = seg
    dx, dy = x2 - x1, y2 - y1
    t = 0.0 if dx == dy == 0 else max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)))
    return _distance((px, py), (x1 + t * dx, y1 + t * dy))


def _leader_point_in_edges(px, py, edges):
    inside = False
    for x1, y1, x2, y2 in edges:
        if (y1 > py) != (y2 > py) and px < x1 + (py - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def leader_target_issues(fig_id, svg):
    """지시선 끝이 **이름 붙인 대상에 닿았나** — 삽화 규격 「⑶ 지시선 끝은 대상의 안쪽」(2026-09-14).

    재는 것: `class='leader'` 그룹 안 각 선의 마지막 점 T 하나.
      ⑴ 허공 — T 가 어떤 채운 도형 안에도, 어떤 선 획 위에도 없다(가지 끝과 8px 떨어진 지시선).
      ⑵ 경계 — T 가 채운 도형의 테두리에서 `LEADER_EDGE_TOL` 안이고, **그 자리에 도형 자기 테두리가
         아닌 남의 선**(`<line>`·열린 path)이 함께 닿는다. 칸의 테두리가 다른 객체(2차 가지 선)와
         겹치는 자리라 어느 이름인지 갈린다 — 칸이면 안쪽으로 들인다.
    못 보는 것: 태깅 안 한 지시선(`<line>` 한 줄로 그린 옛 지시선은 통째로 안 보인다) ·
      `transform` 이 걸린 도형 · 곡선 채움의 테두리 근사 오차 · 「이름 없는 객체가 남았나」.
    """
    out = []
    spans = leader_spans(svg)
    if not spans:
        return out
    filled, strokes = _leader_target_shapes(svg, spans)
    for start, end, _body in spans:
        chunk = svg[start:end]
        heads = _leader_heads(chunk)
        for m in re.finditer(r"<(path|line)([^>]*?)/?>", chunk):
            tag, a = m.group(1), m.group(2)
            dstr = (_attr(a, "d", "") if tag == "path" else
                    "M%s %s L%s %s" % (_attr(a, "x1", "0"), _attr(a, "y1", "0"),
                                       _attr(a, "x2", "0"), _attr(a, "y2", "0")))
            if tag == "path" and _is_triangle_path(dstr, True):
                continue
            segs = _path_polyline(dstr)
            if not segs:
                continue
            tx, ty = segs[-1][2], segs[-1][3]
            head = next((apex for base, apex in heads
                         if _distance(base, (tx, ty)) <= LEADER_DOT_TOL), None)
            if head is not None:
                tx, ty = head
            deep, edge, edge_hits = False, False, 0
            for kind, geom in filled:
                if kind == "circle":
                    cx, cy, r = geom
                    gap = _distance((cx, cy), (tx, ty)) - r
                    if abs(gap) <= LEADER_EDGE_TOL:
                        edge = True
                        edge_hits += 1
                    elif gap < 0:
                        deep = True
                else:
                    near = min(_point_seg_distance(tx, ty, e) for e in geom)
                    if near <= LEADER_EDGE_TOL:
                        edge = True
                        edge_hits += 1
                    elif _leader_point_in_edges(tx, ty, geom):
                        deep = True
            touching = [owned for s, hw, owned in strokes
                        if _point_seg_distance(tx, ty, s) <= hw + LEADER_STROKE_SLACK]
            on_line = bool(touching)
            # 선 없이 두 조각 이상이 맞닿는 자리는 한 면을 나눠 칠한 이음매다 — 칸 안으로 본다
            # (2026-09-26 MFG10-LEADER: 48 조각으로 칠한 스프루 속이 어디나 「테두리」였다)
            if edge_hits >= 2 and not on_line:
                deep, edge = True, False
            foreign = any(not owned for owned in touching)
            if edge and not deep and foreign:
                out.append(fig_id + ": [지시선 끝] (%.0f, %.0f) 이 채운 도형의 테두리 위다 — "
                           "칸을 가리키면 안쪽으로, 선을 가리키면 다른 도형과 안 만나는 자리로" % (tx, ty))
            elif not (deep or on_line or edge):
                out.append(fig_id + ": [지시선 끝] (%.0f, %.0f) 이 아무 대상에도 닿지 않았다 — "
                           "가리키는 선·칸까지 끝을 옮길 것" % (tx, ty))
            elif head is None and (on_line or edge) and not deep:
                out.append(fig_id + ": [지시선 끝] (%.0f, %.0f) 은 선·윤곽을 가리키는데 점이다 — "
                           "선을 가리키는 끝은 화살촉(`leader_arrow_svg`), 점은 칸 안일 때만" % (tx, ty))
            elif head is not None and deep and not on_line:
                out.append(fig_id + ": [지시선 끝] (%.0f, %.0f) 은 칸 안을 가리키는데 화살촉이다 — "
                           "칸 안은 점으로 찍을 것" % (tx, ty))
    return out


# 고른 값 — 외형선 없는 윤곽 길이 문턱 40px(라벨 글자 두 자 폭). 조각 이음새·안티에일리어싱 틈(1~2px)이
#   여러 개 모여도 안 넘고, 면 하나의 한 변(베드 안내면 앞면 밑변 134px)은 넘는다.
FILL_OUTLINE_MIN_RUN = 40.0
FILL_OUTLINE_STEP = 4.0      # 윤곽을 재는 간격(px)
FILL_OUTLINE_PROBE = 2.0     # 윤곽 바깥쪽을 찔러 보는 거리 — 여기가 다른 면이면 윤곽이 아니라 이음매다
FILL_OUTLINE_MIN_AREA = 150.0   # 화살촉·점·작은 표지는 빼는 넓이(px²) — 촉 길이 9 짜리 화살촉은 약 30


def fill_without_outline_hits(fig_id, svg):
    """채운 면의 **바깥 윤곽**에 외형선이 없는 자리 — 후보만 낸다(2026-09-26 기계공작법 ch10 MFG10-OUTLINE).

    재는 것: 닫힌 채운 도형(rect·circle·Z 로 닫힌 path, 흰색·패턴 덧칠 제외)의 윤곽을 4px 간격으로 걸으며
      ⑴ 그 점에서 바깥쪽으로 2px 찌른 자리가 **다른 채운 면 안이 아니고**(바탕이다 — 이음매가 아니다)
      ⑵ 그 점 가까이에 **보이는 선**(면과 다른 색 획)이 없으면 「외형선 없는 윤곽」으로 센다.
      한 그림에서 그런 윤곽이 합쳐 `FILL_OUTLINE_MIN_RUN` 을 넘으면 후보 한 줄.
    못 보는 것: transform · 곡선의 정확한 둘레(꺾은선 근사) · 일부러 선 없이 두는 음영·배경 면(사람이 판정) ·
      면과 같은 색에 가까운 선(색 차이는 재지 않는다).
    """
    spans = leader_spans(svg)
    shapes, strokes = [], []
    vb = re.search(r"viewBox=['\"]\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)", svg)
    vb_area = float(vb.group(3)) * float(vb.group(4)) if vb else 0.0
    for m in re.finditer(r"<(rect|circle|line|path|polygon)\b([^>]*?)/?>", svg):
        if in_leader(spans, m.start()):
            continue
        tag, a = m.group(1), m.group(2)
        fill = _effective(svg, m.start(), a, "fill", "black").strip().lower()
        stroke = _effective(svg, m.start(), a, "stroke", "none").strip().lower()
        try:
            width = float(_effective(svg, m.start(), a, "stroke-width", "1") or 1)
        except ValueError:
            width = 1.0
        if stroke == fill:
            stroke = "none"
        try:
            if tag == "rect":
                x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
                w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
                pts = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
            elif tag == "circle":
                cx, cy, r = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0")), float(_attr(a, "r", "0"))
                pts = [(cx + r * math.cos(2 * math.pi * k / 32), cy + r * math.sin(2 * math.pi * k / 32))
                       for k in range(32)]
            elif tag == "polygon":
                nums = [float(v) for v in re.findall(r"[-\d.]+", _attr(a, "points", ""))]
                pts = list(zip(nums[0::2], nums[1::2]))
            elif tag == "ellipse":
                cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
                rx, ry = float(_attr(a, "rx", "0")), float(_attr(a, "ry", "0"))
                if rx > 0 and ry > 0:
                    ring = [(cx + rx * math.cos(2 * math.pi * k / 24), cy + ry * math.sin(2 * math.pi * k / 24))
                            for k in range(25)]
                    edges = [(p[0], p[1], q[0], q[1]) for p, q in zip(ring, ring[1:])]
                    if fill != "none":
                        filled.append(("poly", edges))
                    if stroke != "none":
                        strokes.extend((e, width / 2.0, fill != "none") for e in edges)
            elif tag == "line":
                pts = None
                if stroke != "none":
                    strokes.append(((float(_attr(a, "x1", "0")), float(_attr(a, "y1", "0")),
                                     float(_attr(a, "x2", "0")), float(_attr(a, "y2", "0"))), width / 2.0))
            else:
                dstr = _attr(a, "d", "")
                segs = _path_polyline(dstr)
                if not segs:
                    continue
                if stroke != "none":
                    strokes.extend((s, width / 2.0) for s in segs)
                closed = bool(re.search(r"[Zz]\s*$", dstr.strip()))
                pts = [(s[0], s[1]) for s in segs] if closed else None
        except ValueError:
            continue
        if not pts or len(pts) < 3:
            continue
        edges = [(pts[i][0], pts[i][1], pts[(i + 1) % len(pts)][0], pts[(i + 1) % len(pts)][1])
                 for i in range(len(pts))]
        if stroke != "none" and tag != "path":
            strokes.extend((e, width / 2.0) for e in edges)
        solid = fill not in ("none", "transparent") and not fill.startswith("url(")
        area2 = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
        if solid:
            shapes.append({"edges": edges, "fill": fill, "area2": area2,
                           "box": (min(p[0] for p in pts), min(p[1] for p in pts),
                                   max(p[0] for p in pts), max(p[1] for p in pts))})

    def inside_any(px, py):
        for s in shapes:
            x0, y0, x1, y1 = s["box"]
            if x0 <= px <= x1 and y0 <= py <= y1 and _leader_point_in_edges(px, py, s["edges"]):
                return True
        return False

    def lined(px, py):
        return any(_point_seg_distance(px, py, seg) <= hw + 1.5 for seg, hw in strokes)

    run, worst = 0.0, None
    for s in shapes:
        if s["fill"] in ("#fff", "#ffffff", "white") or abs(s["area2"]) / 2.0 < FILL_OUTLINE_MIN_AREA:
            continue
        x0, y0, x1, y1 = s["box"]
        if vb_area and (x1 - x0) * (y1 - y0) >= 0.9 * vb_area:
            continue                                   # 삽화 전체 바탕 판
        sign = 1.0 if s["area2"] > 0 else -1.0
        for ex0, ey0, ex1, ey1 in s["edges"]:
            ln = math.hypot(ex1 - ex0, ey1 - ey0)
            if ln < 2.0:
                continue
            nx, ny = sign * (ey1 - ey0) / ln, -sign * (ex1 - ex0) / ln      # 바깥 법선(화면 좌표)
            n = max(1, int(ln // FILL_OUTLINE_STEP))
            for k in range(n):
                t = (k + 0.5) / n
                px, py = ex0 + (ex1 - ex0) * t, ey0 + (ey1 - ey0) * t
                if inside_any(px + nx * FILL_OUTLINE_PROBE, py + ny * FILL_OUTLINE_PROBE):
                    continue
                if lined(px, py):
                    continue
                run += ln / n
                if worst is None:
                    worst = (px, py)
    if run >= FILL_OUTLINE_MIN_RUN:
        return [fig_id + ": [외형선] 채운 면의 바깥 윤곽 %.0fpx 에 선이 없다 — 첫 자리 (%.0f, %.0f). "
                "실물 면이면 외형선을 긋고, 음영·배경이면 판정으로 남긴다" % (run, worst[0], worst[1])]
    return []


def _is_triangle_path(dstr, closed=None):
    commands, numbers = _svg_path_signature(dstr)
    if closed is True:
        return [c.upper() for c in commands] == ["M", "L", "L", "Z"] and len(numbers) == 6
    if closed is False:
        return [c.upper() for c in commands] == ["M", "L", "L"] and len(numbers) == 6
    return _is_triangle_path(dstr, True) or _is_triangle_path(dstr, False)

def _path_subpaths(dstr):
    return [part for part in re.split(r"(?=[Mm])", dstr) if part.strip()]

def _distance(a, b):
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5

def _path_endpoints(dstr):
    """Return segment endpoints for the simple SVG commands used by figures."""
    tokens = re.findall(r"[A-Za-z]|-?(?:\d+(?:\.\d*)?|\.\d+)", dstr)
    counts = {"M": 2, "L": 2, "H": 1, "V": 1, "A": 7, "Q": 4, "C": 6}
    result, current, command, index = [], (0.0, 0.0), None, 0
    while index < len(tokens):
        if tokens[index].isalpha():
            command = tokens[index]
            index += 1
            if command.upper() == "Z":
                continue
        upper = command.upper() if command else ""
        count = counts.get(upper)
        if count is None or index + count > len(tokens):
            break
        values = [float(value) for value in tokens[index:index + count]]
        index += count
        start = current
        rel = command.islower()
        # 상대 h/v 는 움직인 축만 더한다 — 고정축까지 더하면 M10 20 h30 이 (40,40) 이 된다(batch_5 med)
        if upper == "H":
            end = (current[0] + values[0] if rel else values[0], current[1])
        elif upper == "V":
            end = (current[0], current[1] + values[0] if rel else values[0])
        else:
            end = (values[0], values[1]) if upper in ("M", "L") else (values[-2], values[-1])
            if rel:
                end = (current[0] + end[0], current[1] + end[1])
        current = end
        if upper != "M":
            result.extend((start, end))
    return result

def _stroked_circles(svg):
    svg = _drawable(svg)              # 틀(`<defs>`) 안의 도형은 화면에 없다
    out = []
    for m in re.finditer(r"<circle([^>]*?)/?>", svg):
        a = m.group(1)
        if _attr(a, "stroke") in (None, "none"):
            continue
        try:
            out.append((float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0")),
                        float(_attr(a, "r", "0"))))
        except (TypeError, ValueError):
            continue
    return out


def _circle_arc_tangent(start, end, radius, large_arc, sweep):
    """Return the SVG circular arc's unit tangent at its end point."""
    dx, dy = end[0] - start[0], end[1] - start[1]
    chord = math.hypot(dx, dy)
    if not chord or chord > 2 * radius:
        return None
    mx, my = (start[0] + end[0]) / 2, (start[1] + end[1]) / 2
    h = math.sqrt(max(0.0, radius * radius - (chord / 2) ** 2))
    ux, uy = -dy / chord, dx / chord
    candidates = ((mx + h * ux, my + h * uy), (mx - h * ux, my - h * uy))
    for cx, cy in candidates:
        a0 = math.atan2(start[1] - cy, start[0] - cx)
        a1 = math.atan2(end[1] - cy, end[0] - cx)
        delta = a1 - a0
        if sweep and delta < 0:
            delta += 2 * math.pi
        if not sweep and delta > 0:
            delta -= 2 * math.pi
        if (abs(delta) > math.pi) != bool(large_arc):
            continue
        rx, ry = end[0] - cx, end[1] - cy
        tx, ty = ((-ry, rx) if sweep else (ry, -rx))
        length = math.hypot(tx, ty)
        return (tx / length, ty / length) if length else None
    return None


# ── 삽화 조각 생성기 ② · ③ — 각도 호+접선 화살촉 / 치수선 한 벌 (신설 2026-08-16) ──
#
# 왜 있나: `svg_fraction`(위)과 **같은 이유**다. 규격을 문서에만 적어 두면 삽화마다 손으로
# 좌표를 잡게 되고, **그 갈라짐 자체가 다음 지적이 된다** — 분수는 *"분수선과 등호가 같은
# 선상에 없어"*(2026-07-28), 치수선은 *"스프링이랑 볼트랑 치수보조선 떨어진게 값이 달라"*
# (2026-07-31), 회전 화살표는 *"화살촉이 호를 거슬러 본다"*(2026-07-25)로 각각 왔다.
# ★ 이 둘이 서야 AGENTS §4 의 수치(4px·10px·접선 방향)가 **코드로 내려간다** —
#   나루 `기록/AGENTS-삭감-목록.md` §4: *"도구가 먼저고 삭감이 뒤다 — 순서를 바꾸면 규격만
#   사라지고 강제하는 자가 없다."*
# ★★ **생성기는 자기 출력을 자기 자로 잰다.** 아래 둘이 찍은 조각은 `arc_arrowhead_issues`·
#   `dim_extension_rows` 가 **그대로 통과시켜야 한다**(회귀가 그것을 잠근다). 규격을 두 벌
#   적으면 «찍는 값»과 «재는 값»이 갈리는데, 이 리포가 반복해 겪은 부류가 정확히 그것이다.

# 뷰어 본문 폭. 화면 실효 px 환산의 기준이고 **글자 크기 규격과 같은 자**다
# (`figure_text_scale_issues` 의 13~19px 도 이 폭으로 환산한다).
VIEWER_WIDTH_PX = 612.0

# 치수 라벨이 자기 치수선에서 떨어지는 목표(글자 **상자** 기준). 하한(`DIM_LABEL_GAP_MIN_EM`)에
# 여유 0.02em 을 얹은 값 — 하한에 딱 맞추면 반올림 한 번에 다시 걸린다.
# ★ 정본을 여기 둔다: `fix_dim_label_gap.py`(전수 교정)와 `svg_dimension`(신규 생성)이 **같은
#   값을 써야** «새로 그린 것은 통과하는데 고친 것은 걸리는» 상태가 안 생긴다.
DIM_LABEL_GAP_TARGET_EM = DIM_LABEL_GAP_MIN_EM + 0.02
DIM_SIDE_LABEL_GAP_TARGET_EM = DIM_SIDE_LABEL_GAP_MIN_EM + 0.02

# 치수 계열(치수선·보조선)을 **그릴** 굵기.
# ★ **형상선의 정확히 절반이다** (고친 날 2026-09-09, 사용자: *"이거 회로 내랑 치수선과
#   치수보조선이 두께가 다 달라야 하는데 한눈에 들어오게 / 이거에 대해선 기계제도 규약
#   얘기해주지 않았나?"*). 근거는 **고른 값**이다 — KS B 0001·ISO 128 의 선 굵기는 굵은
#   실선과 가는 실선 **두 군**이고 그 비가 2:1 이다(치수선과 치수보조선은 **같은 군**이라
#   서로 다르지 않다). 이 리포의 형상선이 2.0 이므로 가는 선은 1.0 이다.
# 옛 값 1.2 는 상한 `checks_content.DIM_EXTENSION_MAX_WIDTH`(1.5)에서 반올림 여유만큼
# 내려온 수였다 — **상한에서 내려온 값이라 형상선과의 비가 1.67:1 밖에 안 됐고**, 회로도처럼
# 선이 촘촘한 그림에서 치수가 형상선과 안 갈렸다.
DIM_EXT_WIDTH = 1.0

# 치수 라벨의 baseline 을 잡을 때 **상자 아래**로 내려가는 양. **같은 값을 다시 적지 않는다** —
# 정본은 위 `TEXT_BOX_DESCENT_RATIO`(= `_text_bbox` 가 쓰는 그 상자)다.
# ★ 여기는 원래 잉크 descent(`BOX_INK_DESCENT`)를 가리키고 있었고, **그것이 결함이었다**
#   (2026-08-25 첫 실사용): 간격 목표 `DIM_LABEL_GAP_TARGET_EM` 은 «상자 기준»인데 놓을 때만
#   잉크로 재서, 가로 치수 라벨의 **상자 아래가 치수선 밑으로 내려갔다**(F4 + 「글자가 선과 교차」).
#   세로 치수는 상자 옆면을 그대로 쓰고 있어 안 걸렸다 — 그쪽 형태에 맞춘 것이다.
TEXT_DESCENT_RATIO = TEXT_BOX_DESCENT_RATIO

# 글자의 **세로 중심**을 baseline 으로 옮기는 값. AGENTS 「세로 눈금축의 라벨」의 규약
# `baseline = 중심 + fs × 0.35` 그대로다 — 여기서 다시 정하면 같은 질문에 자가 둘이 된다
# (그 갈라짐이 실제로 0.08em 만큼 늘 통과하던 자리였다, 위 BOX_INK_ASCENT 주석).
TEXT_MID_RATIO = 0.35


def screen_scale(vb_width):
    """화면 실효 px → 그 삽화의 SVG px 배율. `viewBox` 폭이 넓을수록 크게 그려야 같아 보인다."""
    return float(vb_width) / VIEWER_WIDTH_PX


def _filled_head(tip_x, tip_y, ux, uy, length, ratio):
    """**밑변 중앙이 선 끝에 놓이는** 채운 삼각형. 꼭짓점이 아니라 밑변이 붙는다(§4 규격).

    `(ux, uy)` 는 향하는 방향의 단위벡터, `ratio` 는 밑변폭/길이.
    """
    apex = (tip_x + ux * length, tip_y + uy * length)
    half = length * ratio / 2.0
    nx, ny = -uy, ux
    return "M%.2f %.2f L%.2f %.2f L%.2f %.2f Z" % (
        apex[0], apex[1],
        tip_x + nx * half, tip_y + ny * half,
        tip_x - nx * half, tip_y - ny * half)


def _head_tag(d, fill):
    """채운 화살촉 태그 — **자기 색 테두리를 두른 채로** 낸다.

    ★ 열린 날 2026-08-25(생성기 첫 실사용). 테두리 없이 내면 `arrowhead_seam_issues` 가
      **바로 막아서**, 사람이 `fix_arrow_seam.py` 를 따로 돌려야 통과했다 — 그건 생성기를
      쓰는 뜻(사람이 좌표를 안 잡는다)을 깨뜨린다. **찍는 자가 처음부터 통과하게 낸다.**
    ★ 형태는 `fix_arrow_seam.seamed()` 가 이미 있는 삽화에 붙이는 것과 **같다** —
      `stroke=<fill>` · `stroke-width=ARROW_SEAM_STROKE` · `stroke-linejoin='round'`.
      두 자리가 갈리면 «새로 그린 것과 고친 것이 다른» 상태가 된다.
    """
    return ("<path d='%s' fill='%s' stroke='%s' stroke-width='%g' stroke-linejoin='round'/>"
            % (d, fill, fill, ARROW_SEAM_STROKE))


ANGLE_ARC_WIDTH = 1.4         # 각도 표시 호의 굵기(SVG px) — 형상선(2)보다 가늘게
ANGLE_HEAD_SCALE = 0.85       # 각도 표시 화살촉 길이 = 방향 화살촉 목표 × 이 값(13.5 → 11.5)


def svg_arc_arrow(cx, cy, r, a0, a1, vb_width=VIEWER_WIDTH_PX,
                  stroke="#3a4252", width=2.0, angle=False):
    """각도 호 + **접선 화살촉**. 각은 도(°)이고 SVG 좌표계(y 아래)다.

    `a1` 은 **화살촉 꼭짓점이 닿는 각**이다 — 호는 그보다 화살촉 길이만큼 물러난 자리에서
    끝나고, 그 자리에 밑변이 놓인다.

    회전(축일 기기·사이클)은 글자 `↻` 를 쓰지 않고 이 형태로 그린다(§4 「시각 문법」).
    화살촉은 **호의 접선 방향**이어야 한다 — 끝점만 맞추면 삼각형이 호를 거슬러 볼 수 있고,
    그것이 2026-07-25 에 열린 결함이다(`arc_arrowhead_issues` 가 그 자다).

    ★★ **`a1` 의 뜻을 2026-08-25 에 바꿨다 — 「호가 끝나는 각」 → 「꼭짓점이 닿는 각」.**
      옛 판은 호를 `a1` 까지 긋고 그 자리에 **밑변**을 놓아, 꼭짓점이 `a1` 을 화살촉 길이만큼
      **지나** 그려졌다. 각도 호가 놓이는 자리는 두 기준선 사이(바닥선↔빗면)라 그 초과분이
      **바닥선·트랙을 뚫고 나오고**, 렌더에서 「아래로 누르는 힘」으로 읽힌다
      (동역학 `fig-ch16-q01`·`q02`·`q06` 실측 · 생성기 출력이라 그리는 사람이 못 고쳤다).
      `audit_figure_balance._tip_alignment_rows` 는 그것을 **11.03px 지나침**으로 이미 신고하고
      있었는데 잠금이 그 축을 안 봐서 초록이었다.
    ★ **판정은 «자가 옳고 생성기가 틀렸다»** 다. 이 리포의 화살표는 전부 «닿는 곳 = 꼭짓점»
      이고(2026-07-29 에 열린 그 자가 규격의 자다), 생성기 둘만 «닿는 곳 = 밑변» 으로 찍었다.
      자를 고치면 손으로 그린 삽화 전부의 규격이 뒤집힌다 — 고칠 자리는 생성기 쪽이다.
    ★ 물리는 각은 `atan(hl/r)` 이다(`hl/r` 이 아니다). 그래야 꼭짓점이 **정확히 각 `a1`** 에
      놓인다: 밑변 `r·e^{iφ}` 에 접선 `hl` 을 더하면 `e^{iφ}(r + i·s·hl)` 이고
      그 편각이 `φ + s·atan(hl/r)` 이므로 `φ = a1 − s·atan(hl/r)` 이면 정확히 `a1` 이다.
      꼭짓점의 반지름은 `√(r²+hl²)` 로 조금 커지는데, 각도 호의 기준선은 **꼭짓점에서 뻗은
      반직선**이라 반지름은 착지에 영향을 주지 않는다.
    ★ `angle=True` 는 «여기서 여기까지의 각» 을 재는 표시다 — 치수와 같은 몫이라 `class='dim'`
      그룹으로 감싸 치수 화살촉 폭 비(0.60)를 받고, 호도 가늘게 긋는다. 방향 화살촉(폭 비 1.0)과
      형상선 굵기(2)를 그대로 쓰면 작은 각에서 화살촉이 호를 덮는다(사용자 2026-10-02
      「θ = ? 각도 화살표 왜캐 두껍게」 · 2026-10-10 응고 ch11 40° 재지적).
    """
    k = screen_scale(vb_width)
    hl = ARROW_HEAD_TARGET_PX * k * (ANGLE_HEAD_SCALE if angle else 1.0)
    if angle:
        width = ANGLE_ARC_WIDTH
    sweep = 1 if a1 >= a0 else 0
    s = 1.0 if sweep else -1.0
    pull = math.degrees(math.atan2(hl, r))       # 호를 물릴 각
    a1b = a1 - s * pull                          # 밑변(= 호의 끝)이 놓이는 각
    if (a1b - a0) * s <= 0:
        raise ValueError(
            "호가 화살촉보다 짧다 — %.1f° 만 남는데 화살촉이 %.1f° 를 먹는다. "
            "r 을 키우거나 각을 넓혀라." % (abs(a1 - a0), pull))
    a0r, a1r = math.radians(a0), math.radians(a1b)
    large = 1 if abs(a1b - a0) > 180 else 0
    p0 = (cx + r * math.cos(a0r), cy + r * math.sin(a0r))
    p1 = (cx + r * math.cos(a1r), cy + r * math.sin(a1r))
    # 끝점의 접선. 각이 커지는 방향이면 (-sin, cos), 줄어드는 방향이면 그 반대다.
    ux, uy = -math.sin(a1r) * s, math.cos(a1r) * s
    out = ("<path d='M%.2f %.2f A%.2f %.2f 0 %d %d %.2f %.2f' fill='none' "
           "stroke='%s' stroke-width='%.2f' stroke-linecap='butt'/>"
           % (p0[0], p0[1], r, r, large, sweep, p1[0], p1[1], stroke, width))
    out += "\n" + _head_tag(_filled_head(p1[0], p1[1], ux, uy, hl,
                                         DIM_ARROW_WIDTH_RATIO_TARGET if angle else 1.0), stroke)
    if angle:
        out = "<g class='dim'>" + out.replace("\n", "") + "</g>"
    return out, {"start": p0, "end": p1, "tangent": (ux, uy), "head_len": hl,
                 "tip": (p1[0] + ux * hl, p1[1] + uy * hl), "pullback_deg": s * pull}


def svg_dimension_line(p, q, vb_width, stroke="#3a4252"):
    """보조선 없는 **비스듬한 치수선** — 두 면 사이(p · q)에 꼭짓점이 닿는 양방향 화살표(2026-11-27).

    재는 것 없음(그리는 쪽). 화살촉 길이 · 꼭지각 · 선 굵기는 `svg_dimension` 과 같은 정본
    (`ARROW_HEAD_TARGET_PX` · `DIM_ARROW_WIDTH_RATIO_TARGET` · `DIM_EXT_WIDTH`)이라 한 그림 안 가로 · 세로 치수와
    촉 크기가 같다. 왜: 기공 ch21 직교절삭 그림의 t_c 를 일반 화살표(촉 9 · 굵기 1.8)로 그려 같은 그림의
    t_o 치수(촉 15.5)와 크기가 달랐다(사용자 「tc랑 to랑 치수선 화살표 왜 크기가 다르지」).
    못 보는 것: 안쪽에 촉 둘이 들어갈 길이(2 × 촉)가 안 되는 짧은 치수 — 그때는 호출한 쪽이 밖으로 돌린다.
    """
    import math as _m
    k = screen_scale(vb_width)
    hl = ARROW_HEAD_TARGET_PX * k
    n = _m.hypot(q[0] - p[0], q[1] - p[1])
    ux, uy = (q[0] - p[0]) / n, (q[1] - p[1]) / n
    b0 = (p[0] + ux * hl, p[1] + uy * hl)
    b1 = (q[0] - ux * hl, q[1] - uy * hl)
    # `class='dim'` 로 감싸야 화살촉 비율 자가 치수 규격(0.54)으로 잰다(아니면 일반 화살표 0.7~1.3 로 FAIL).
    return ("<g class='dim'><line x1='%.2f' y1='%.2f' x2='%.2f' y2='%.2f' stroke='%s' stroke-width='%.2f' stroke-linecap='butt'/>"
            % (b0[0], b0[1], b1[0], b1[1], stroke, DIM_EXT_WIDTH)
            + _head_tag(_filled_head(b0[0], b0[1], -ux, -uy, hl, DIM_ARROW_WIDTH_RATIO_TARGET), stroke)
            + _head_tag(_filled_head(b1[0], b1[1], ux, uy, hl, DIM_ARROW_WIDTH_RATIO_TARGET), stroke) + "</g>")


def svg_dimension(axis, p1, p2, face, line_pos, fs, vb_width,
                  label="", stroke="#3a4252", fill="#2c3a44"):
    """치수선 **한 벌** — 보조선 둘 + 치수선 + 화살촉 둘 + 라벨.

    `axis='h'` 는 가로 치수(보조선이 세로), `'v'` 는 세로 치수다.
    `p1`·`p2` 는 **재는 두 면의 좌표**(가로면 x, 세로면 y), `face` 는 그 면이 있는 **외형선**의
    반대 축 좌표, `line_pos` 는 치수선이 놓일 자리다.

    규격은 전부 정본에서 가져온다 — 간격 `DIM_GAP_SCREEN_PX`(4) · 넘김
    `DIM_OVERSHOOT_SCREEN_PX`(10) · 라벨 `DIM_LABEL_GAP_TARGET_EM` · 화살촉 비율
    `DIM_ARROW_WIDTH_RATIO_TARGET`. **여기에 수를 다시 적지 않는다.**
    ★ 보조선은 도형에 **닿지 않는다**(간격) 그리고 치수선을 **지나 더 나간다**(넘김) —
      둘 다 사용자가 적합하다고 판정한 `fig-elastic-rod-work` 실측에서 온 값이다.
    ★ 라벨은 가로 치수면 **위 중앙**, 세로 치수면 **치수선 왼쪽 중앙에 −90° 로 돌려** 쓴다(아래에서 위로 읽음 — KS B 0001 · ISO 129-1 의
      정렬식 「치수는 도면 아래나 오른쪽에서 읽는다」). 2026-12-04 사용자 「왼쪽 오른쪽으로 치수선 뽑는것들은 텍스트 돌려야 하지 않나?」 —
      옛 「회전 안 함」(학습 자료는 읽는 것이라는 의도적 반박)을 뒤집었다.

    ★★ **꼭짓점이 재는 면에 닿는다 — 밑변이 아니다** (고친 날 2026-08-25, `svg_arc_arrow` 와 같은 부류).
      옛 판은 밑변을 `p1`·`p2` 에 놓아 **꼭짓점이 치수보조선을 화살촉 길이(11.03px)만큼 지나** 있었다.
      2026-07-29 에 사용자가 지적한 결함(치수 화살촉 8곳이 보조선을 **2px** 지나침)의 5배다.
      **그 자가 이것을 못 봤다** — `_is_panel_divider` 가 화살촉 삼각형을 「패널 내용」으로 세어
      떠 있는 치수보조선을 칸막이로 오인하고 후보에서 통째로 뺐다(같은 날 그 자도 고쳤다).
    ★ 밑변은 치수선을 따라 `hl` 안쪽에 놓고 **본선은 두 밑변을 잇는다** — `dim_shaft_overshoot_issues`
      의 «본선 끝 = 밑변 중앙» 이 그대로 산다. 두 규격은 이렇게만 동시에 성립한다.
    ★ **좁은 치수는 밖으로 돌린다**(정당한 제도 표기 · `dim_extension_rows` 주석의 그 형태).
      판정선은 「안쪽에 남는 본선이 `DIM_MAIN_MIN_LEN` 을 넘는가」다 — 그 하한 아래로 내려가면
      본선이 본선으로 인식되지 못해 축이 90° 뒤집힌다.
    """
    from .checks_content import (dim_gap_target, DIM_OVERSHOOT_SCREEN_PX,  # 순환 임포트를 피해 지연
                                 DIM_MAIN_MIN_LEN)

    k = screen_scale(vb_width)
    gap, over = dim_gap_target(abs(line_pos - face) / k) * k, DIM_OVERSHOOT_SCREEN_PX * k
    sign = 1.0 if line_pos >= face else -1.0
    ext0, ext1 = face + sign * gap, line_pos + sign * over
    hl = ARROW_HEAD_TARGET_PX * k
    lo, hi = (p1, p2) if p1 <= p2 else (p2, p1)
    inward = (hi - lo) - 2.0 * hl >= DIM_MAIN_MIN_LEN
    d = 1.0 if inward else -1.0        # 밑변이 놓이는 쪽(안/밖)
    b_lo, b_hi = lo + d * hl, hi - d * hl
    parts = []

    def line(x1, y1, x2, y2, w):
        return ("<line x1='%.2f' y1='%.2f' x2='%.2f' y2='%.2f' stroke='%s' "
                "stroke-width='%.2f' stroke-linecap='butt'/>" % (x1, y1, x2, y2, stroke, w))

    # 바깥 화살촉이면 치수선이 밑변 너머로 꼬리만큼 더 나간다 — KS A 0113:2001 4.3 d) 와 그림 14
    # (공간이 충분하지 않으면 화살표를 치수보조선 바깥쪽에 그린다 · 치수선은 바깥으로 연장된다,
    # 2026-09-11 e나라표준인증 원문 열람). 규격은 연장 길이를 수로 정하지 않아 **화살촉 길이와
    # 같게 고른 값**이고, 그림 14 의 연장부도 화살촉 하나 남짓이다.
    tail = 0.0 if inward else hl
    if axis == "h":
        parts.append(line(lo, ext0, lo, ext1, DIM_EXT_WIDTH))
        parts.append(line(hi, ext0, hi, ext1, DIM_EXT_WIDTH))
        parts.append(line(b_lo, line_pos, b_hi, line_pos, DIM_EXT_WIDTH))
        if tail:
            parts.append(line(b_lo, line_pos, b_lo - tail, line_pos, DIM_EXT_WIDTH))
            parts.append(line(b_hi, line_pos, b_hi + tail, line_pos, DIM_EXT_WIDTH))
        for x, ux in ((b_lo, -d), (b_hi, d)):
            parts.append(_head_tag(_filled_head(x, line_pos, ux, 0.0, hl,
                                                DIM_ARROW_WIDTH_RATIO_TARGET), stroke))
        if label:
            # 글자 **상자**의 아래가 치수선에서 목표만큼 떨어지게 baseline 을 잡는다.
            base = line_pos - fs * DIM_LABEL_GAP_TARGET_EM - fs * TEXT_DESCENT_RATIO
            # ★ 라벨이 안쪽 화살촉 밑변 위까지 퍼지면 상자 아래를 화살촉 윗끝 위로 올린다
            #   (2026-09-18 `fig-15-pipe-tracking` 「잘라냄」 — 상자 아래가 밑변 세로선 옆에 걸려 F1).
            #   자리(위 중앙)는 그대로다 — 「세로 치수는 왼쪽 · 가로 치수는 위 중앙」 규격을 지킨다.
            if inward and (run_width(label, fs, False, None) / 2.0
                           > (b_hi - b_lo) / 2.0 - fs * DIM_SIDE_LABEL_GAP_TARGET_EM):
                base -= hl * DIM_ARROW_WIDTH_RATIO_TARGET / 2.0
            parts.append("<text x='%.2f' y='%.2f' font-size='%.1f' fill='%s' "
                         "text-anchor='middle'>%s</text>"
                         % ((lo + hi) / 2.0, base, fs, fill, label))
    else:
        parts.append(line(ext0, lo, ext1, lo, DIM_EXT_WIDTH))
        parts.append(line(ext0, hi, ext1, hi, DIM_EXT_WIDTH))
        parts.append(line(line_pos, b_lo, line_pos, b_hi, DIM_EXT_WIDTH))
        if tail:
            parts.append(line(line_pos, b_lo, line_pos, b_lo - tail, DIM_EXT_WIDTH))
            parts.append(line(line_pos, b_hi, line_pos, b_hi + tail, DIM_EXT_WIDTH))
        for y, uy in ((b_lo, -d), (b_hi, d)):
            parts.append(_head_tag(_filled_head(line_pos, y, 0.0, uy, hl,
                                                DIM_ARROW_WIDTH_RATIO_TARGET), stroke))
        if label:
            # 가로 치수의 라벨 자리를 90° 돌린 것 — 글자 상자의 «아래»(밑줄 쪽)가 치수선에서 라벨 목표 간격만큼 떨어진다.
            #   −90° 라 글자의 위는 왼쪽, baseline 이 치수선 쪽이다. 안쪽 화살촉 밑변 위까지 퍼지면 가로와 같이 비킨다.
            bx = line_pos - fs * DIM_LABEL_GAP_TARGET_EM - fs * TEXT_DESCENT_RATIO
            my = (lo + hi) / 2.0
            if inward and (run_width(label, fs, False, None) / 2.0
                           > (b_hi - b_lo) / 2.0 - fs * DIM_SIDE_LABEL_GAP_TARGET_EM):
                bx -= hl * DIM_ARROW_WIDTH_RATIO_TARGET / 2.0
            parts.append("<text x='%.2f' y='%.2f' font-size='%.1f' fill='%s' text-anchor='middle' "
                         "transform='rotate(-90 %.2f %.2f)'>%s</text>"
                         % (bx, my, fs, fill, bx, my, label))
    return ("<g class='dim'>\n  " + "\n  ".join(parts) + "\n</g>",
            {"gap": gap, "over": over, "scale": k, "head_len": hl})


def arc_arrowhead_issues(svg):
    """Check circular-arrow head attachment and tangent direction.

    Opened 2026-07-25: the cycle arrow's base midpoint touched the arc endpoint,
    but its triangle pointed against the tangent. Endpoint-only checks called it
    connected even though the rendered head visibly left the circular path.
    """
    number = r"-?(?:\d+(?:\.\d*)?|\.\d+)"
    arc_re = re.compile(
        rf"M\s*({number})[ ,]({number})\s*A\s*({number})[ ,]({number})\s+0\s+([01])\s+([01])\s+"
        rf"({number})[ ,]({number})", re.I)
    triangle_re = re.compile(
        rf"M\s*({number})[ ,]({number})\s*L\s*({number})[ ,]({number})"
        rf"\s*L\s*({number})[ ,]({number})\s*Z", re.I)
    triangles = [
        [(float(m[i]), float(m[i + 1])) for i in (1, 3, 5)]
        for m in triangle_re.finditer(svg)
    ]
    issues = []
    for arc in arc_re.finditer(svg):
        start = (float(arc[1]), float(arc[2]))
        rx, ry = float(arc[3]), float(arc[4])
        if abs(rx - ry) > 0.01:
            continue
        end = (float(arc[7]), float(arc[8]))
        tangent = _circle_arc_tangent(start, end, rx, int(arc[5]), int(arc[6]))
        if tangent is None:
            continue
        best = None
        for pts in triangles:
            for a in range(3):
                for b in range(a + 1, 3):
                    tip_index = 3 - a - b
                    base = ((pts[a][0] + pts[b][0]) / 2, (pts[a][1] + pts[b][1]) / 2)
                    gap = _distance(base, end)
                    candidate = (gap, base, pts[tip_index])
                    if best is None or candidate[0] < best[0]:
                        best = candidate
        if best is None or best[0] > 24:
            continue
        gap, base, tip = best
        if gap > 1:
            issues.append("원형 화살표 밑변 중앙-원주 끝점 간격 %.1fpx" % gap)
            continue
        vx, vy = tip[0] - base[0], tip[1] - base[1]
        length = math.hypot(vx, vy)
        alignment = (vx * tangent[0] + vy * tangent[1]) / length if length else -1
        if alignment < .94:
            issues.append("원형 화살촉이 원주 접선과 어긋남(cos=%.2f)" % alignment)
    return issues


def _arrow_clearance_issues(svg, viewbox=None):
    """화살표가 도형 윤곽을 관통하거나 화살촉끼리 닿는 경우.

    2026-07-22, 같은 삽화 6회 지적의 마지막 두 번이 정확히 이 사각지대였다:
    기존 검사는 전부 '글자 대 선'이라 **화살표 대 도형, 화살표 대 화살표는 아무도
    안 봤다.** AGENTS 규격('서로 다른 화살표는 최소 폰트 크기만큼 띄운다')을 검사로 승격.

    ★ **도형 종류별로 따로 짜지 않는다** (2026-08-29, 사용자: *"사각형·원형 이런 걸 하나의
    큰 집단으로 도형으로 보고 화살표와 비교해야지 따로 비교하는 게 맞아? 다음엔 별이면
    그땐 별 자 없어서 뚫었다고 하게?"*). 채운 도형 목록은 `_svg_filled_shapes` 하나가
    낸다(rect·circle·ellipse를 이미 bbox로 통일해 둔 자리) — **새 도형이 생겨도 그 함수
    한 곳만 넓히면 여기는 그대로 통한다.** `viewbox`가 없으면(레거시 호출) 이 부분은
    건너뛴다 — svg 문자열만으로는 viewBox를 다시 파싱해야 해서다.
    """
    issues = []
    number = r"-?(?:\d+(?:\.\d*)?|\.\d+)"
    triangle_re = re.compile(
        rf"M\s*({number})[ ,]({number})\s*L\s*({number})[ ,]({number})"
        rf"\s*L\s*({number})[ ,]({number})\s*Z", re.I)
    heads = []
    for match in triangle_re.finditer(svg):
        pts = [(float(match[i]), float(match[i + 1])) for i in (1, 3, 5)]
        if max(_distance(a, b) for a in pts for b in pts) > 32:
            continue
        heads.append(((sum(p[0] for p in pts) / 3, sum(p[1] for p in pts) / 3), pts))
    # ⑴ 화살촉끼리 — 중심 간 거리가 최소 폰트 크기(12px) 미만이면 시각적으로 닿는다
    #
    # ★ 예외: **꼭짓점을 공유하는 두 화살촉**은 붐비는 것이 아니라 하나의 도형이다
    #   (열린 날 2026-08-07). 사용자: *"화살표 끝점끼리 맞닿아야 하지 않아?
    #   dur, du세타 이거 왜 안닿아있지"* — 옳은 지적이었다.
    #
    #   벡터 삼각형(\\(\\mathbf{u} + d\\mathbf{u} = \\mathbf{u}'\\))에서 변화량 벡터는 **정의상**
    #   원래 벡터의 끝에서 새 벡터의 끝까지 간다. 그러면 두 화살촉의 꼭짓점이 같은 점이 되고,
    #   촉이 90° 벌어져 있으면 중심 간 거리가 11.3px 라 이 검사가 막았다.
    #   그래서 실제로 **삽화를 물리적으로 틀리게 그렸다**(26px 앞에서 끊었다) —
    #   검사가 데이터를 이기면 안 되는 자리였다.
    #
    #   ★ 느슨하게 푸는 것이 아니다. **꼭짓점이 실제로 일치할 때만**(2px) 넘어간다 —
    #   어긋난 채 가까운 두 촉은 그대로 막힌다. 그것이 원래 이 검사가 잡으려던 것이다.
    #   잠금은 test_checks.py::test_shared_vertex_arrowheads_are_not_crowding.
    def _apex(pts):
        """세 꼭짓점 중 **촉 끝**(나머지 둘의 중점에서 가장 먼 점)."""
        best, best_d = pts[0], -1.0
        for k in range(3):
            others = [pts[m] for m in range(3) if m != k]
            mid = ((others[0][0] + others[1][0]) / 2, (others[0][1] + others[1][1]) / 2)
            d = _distance(pts[k], mid)
            if d > best_d:
                best, best_d = pts[k], d
        return best

    apexes = [_apex(pts) for _c, pts in heads]
    for i in range(len(heads)):
        for j in range(i + 1, len(heads)):
            if _distance(apexes[i], apexes[j]) <= 2:
                continue                      # 꼭짓점 공유 — 벡터 삼각형의 정상 형태
            d = _distance(heads[i][0], heads[j][0])
            if d < 12:
                issues.append("화살촉끼리 %.0fpx — 최소 폰트 크기(12px)만큼 띄울 것" % d)
    # ⑵ 화살촉이 채운 도형(사각형·원·타원 — 종류를 안 가린다)을 관통 — 흐름도 화살표가
    #   모서리를 넘어 안으로 들어간 자리(2026-08-29, 사용자: *"화살표 뚫는거"*).
    #   꼭짓점(촉 끝)이 도형 bbox 안에 있는데 밑변 두 점 중 하나라도 밖에 있으면
    #   **경계를 가로질렀다**는 뜻이다 — 자유물체도처럼 화살표 전체(밑변까지)가 도형
    #   **안에서** 그려지는 정상 자리는 밑변까지 안에 있어 안 걸린다.
    if viewbox is not None:
        margin = 3.0
        for x0, y0, x1, y1 in _svg_filled_shapes(svg, viewbox):
            for (cx, cy), pts in heads:
                apex = _apex(pts)
                base = [p for p in pts if p != apex]
                apex_in = x0 + margin < apex[0] < x1 - margin and y0 + margin < apex[1] < y1 - margin
                if not apex_in:
                    continue
                base_out = any(not (x0 <= p[0] <= x1 and y0 <= p[1] <= y1) for p in base)
                if base_out:
                    issues.append("화살촉이 도형 안으로 파고듦 — 꼭짓점(%.0f,%.0f)" % apex)
    # ⑶ 선분·화살촉이 stroked 원의 윤곽을 관통 — 한쪽 끝이 확실히 안, 다른 끝이 확실히
    #    밖이면 관통이다. 반지름선처럼 윤곽 '위에서 끝나는' 선은 잡지 않는다(±3px 톨러런스).
    for cx, cy, r in _stroked_circles(svg):
        if r < 20:
            continue                      # 중심점 표시용 소원은 제외
        # ★★ **묻는 단위는 조각이 아니라 「그린 것」이다** (고친 날 2026-09-08).
        #   전에는 **선분 하나**를 놓고 «한 끝은 안, 다른 끝은 밖(±3px)» 을 물었다. 그러면
        #   경로 표본이 촘촘해질수록(현 1.5) 어떤 조각도 «±3 밖» 을 못 채워 **관통이 통째로
        #   안 잡힌다** — 실제로 그렇게 이 검사가 `[]` 를 냈고, 6회 지적으로 잠근 회귀가
        #   깨졌다. 그때는 이 검사만 옛 성긴 파서를 쓰는 것으로 막아 뒀는데, **자를 정확하게
        #   만들수록 검사가 죽는 구조**라 빚으로 적어 두었다.
        #   요소로 묶어 «이 선/경로가 원을 가로지르나» 를 물으면 **표본 수와 무관**해진다.
        for group in _svg_segments_by_element(svg):
            pts = [(group[0][0], group[0][1])] + [(s[2], s[3]) for s in group]
            ds = [_distance(p, (cx, cy)) for p in pts]
            # ★ 허브 예외는 **끝점**으로 본다 (2026-09-08). 「지나는 점 하나라도 중심에
            #   가까우면」으로 재면 표본이 촘촘할수록 예외가 넓어져 — 촘촘히 뜬 경로가
            #   가운데를 스치기만 해도 통째로 면제된다. 이 예외가 말하는 것은
            #   «허브에서 **나가는** 축·바늘» 이므로 시작·끝이 그 자리인지를 묻는다.
            if min(_distance(pts[0], (cx, cy)), _distance(pts[-1], (cx, cy))) < 10:
                continue
            if min(ds) < r - 3 and max(ds) > r + 3:
                i_in = ds.index(min(ds))
                i_out = ds.index(max(ds))
                issues.append("선분이 원(r=%.0f) 윤곽을 관통 — (%.0f,%.0f)→(%.0f,%.0f)"
                              % (r, pts[i_in][0], pts[i_in][1],
                                 pts[i_out][0], pts[i_out][1]))
        for _, pts in heads:
            ds = [_distance(p, (cx, cy)) for p in pts]
            if min(ds) < r - 3 and max(ds) > r + 3:
                issues.append("화살촉이 원(r=%.0f) 윤곽에 걸침" % r)
    return issues


def _support_spans(svg):
    """받침 삼각형(핀·롤러 지점) path 의 문자 범위 — 화살촉 판정에서 뺀다.

    재는 것: ⑴ 생성기가 단 `data-role`(자기 또는 조상 `<g>`) — `support` 면 받침, 다른 값(`arrowhead` 등)이면 받침 아님.
      ⑵ 역할이 없는 옛 그림은 하위 경로가 전부 삼각형이고 fill 과 stroke 가 둘 다 있으며 서로 다른 <path>. 화살촉은
      채움 = 테두리 색으로 칠하고, 받침은 옅은 채움에 진한 테두리다(2026-11-21 응고 ch92 핀 받침 14개를 「화살촉 21 px」로
      신고 → fix_arrow_scale 이 줄여 받침이 땅선에서 떴다).
    근거: 2026-12-04 G2C-CRIT-007 ③ — 옛 판은 삼각형이 아닌 칠한 path 까지(전 과목 6,471그림 8,517개 중 삼각형 941개)
      「받침」으로 셌다. 화살촉 자는 삼각형만 보니 판정은 같았지만 자가 받침이라 부르는 집합이 사실과 달랐다.
    못 보는 것: 역할이 없는 옛 그림에서 테두리 색을 채움과 같게 칠한 받침 · 채움과 테두리를 다르게 칠한 화살촉."""
    spans = []
    tagged = "data-role" in svg
    for pm in re.finditer(r"<path\b([^>]*?)/?>", svg):
        a = pm.group(1)
        role = _effective(svg, pm.start(), a, "data-role") if tagged else None
        if role is not None:
            if role.strip().lower() == "support":
                spans.append((pm.start(), pm.end()))
            continue
        subs = _path_subpaths(_attr(a, "d", "") or "")
        if not subs or not all(_is_triangle_path(p, True) for p in subs):
            continue
        fill, stroke = (_attr(a, "fill", "") or "").lower(), (_attr(a, "stroke", "") or "").lower()
        if fill and stroke and fill != "none" and fill != stroke:
            spans.append((pm.start(), pm.end()))
    return spans


def _arrowhead_connection_issues(svg):
    """Find stems that enter a small triangular arrowhead instead of ending at its base.

    받침 삼각형은 촉이 아니다(`_support_spans`) — 트러스 부재 끝이 핀 받침 꼭짓점에 닿으면 「촉 속으로 파고든 줄기」로
    잘못 읽혔다(2026-11-22 고체 ch07 7.7-14, 생성기가 1.5 px 물려 피했다)."""
    number = r"-?(?:\d+(?:\.\d*)?|\.\d+)"
    triangle_re = re.compile(
        rf"M\s*({number})[ ,]({number})\s*L\s*({number})[ ,]({number})"
        rf"\s*L\s*({number})[ ,]({number})\s*Z", re.I
    )
    endpoints = []
    for match in re.finditer(r"<line\b([^>]*?)/?>", svg):
        attrs = match.group(1)
        if _attr(attrs, "stroke-dasharray") is not None:
            continue  # 치수보조선은 화살촉의 stem이 아니라 tip이 닿는 기준선이다.
        try:
            endpoints.extend(((float(_attr(attrs, "x1")), float(_attr(attrs, "y1"))),
                              (float(_attr(attrs, "x2")), float(_attr(attrs, "y2")))))
        except (TypeError, ValueError):
            continue
    leaders = leader_spans(svg)
    for match in re.finditer(r"<path\b([^>]*?)/?>", svg):
        attrs = match.group(1)
        if _attr(attrs, "stroke-dasharray") is not None:
            continue
        if in_leader(leaders, match.start()):
            continue        # 지시선은 화살촉의 stem 이 아니다 — 끝은 점으로 찍는다
        dstr = _attr(attrs, "d", "")
        if "Z" not in dstr.upper():
            endpoints.extend(_path_endpoints(dstr))

    supports = _support_spans(svg)
    issues = []
    for match in triangle_re.finditer(svg):
        if any(s <= match.start() < e for s, e in supports):
            continue
        points = [(float(match[i]), float(match[i + 1])) for i in (1, 3, 5)]
        pairs = ((0, 1), (0, 2), (1, 2))
        if max(_distance(points[a], points[b]) for a, b in pairs) > 32:
            continue
        base_pair = min(
            pairs,
            key=lambda pair: abs(
                _distance(points[next(iter({0, 1, 2} - set(pair)))], points[pair[0]])
                - _distance(points[next(iter({0, 1, 2} - set(pair)))], points[pair[1]])
            ),
        )
        tip_index = next(iter({0, 1, 2} - set(base_pair)))
        tip = points[tip_index]
        base = ((points[base_pair[0]][0] + points[base_pair[1]][0]) / 2,
                (points[base_pair[0]][1] + points[base_pair[1]][1]) / 2)
        axis_x, axis_y = tip[0] - base[0], tip[1] - base[1]
        axis_len2 = axis_x * axis_x + axis_y * axis_y
        if not axis_len2:
            continue
        candidates = []
        for point in endpoints:
            t = ((point[0] - base[0]) * axis_x + (point[1] - base[1]) * axis_y) / axis_len2
            projected = (base[0] + t * axis_x, base[1] + t * axis_y)
            perpendicular = _distance(point, projected)
            if perpendicular < 0.6 and -0.02 <= t <= 1.02:
                candidates.append((_distance(point, base), t))
        if candidates and min(candidates)[1] > 0.02:
            issues.append((base, tip))
    return issues

# ★ 화살표 크기 규격 (신설 2026-08-02, 사용자 지적 2건이 같은 뿌리였다).
#
#   *"이거 2개 축 화살표 보면 다른게 이상하지 않냐 · T-v 선도 저거 화살표 왜캐 두꺼운거임?
#     이거에 대한 규칙도 없나"* (축 화살촉이 삽화마다 다르다)
#   *"2장 이론 5절에 화살표 나타낸거 보면 꼬리가 너무 짧아. 이거에 대해 최소한의 길이는 좀
#     만들었음 좋겠는데. 위아래 총 삽화 높이가 문제라면 늘리면 되는 부분이니까"* (꼬리 하한)
#
# **없었다.** AGENTS 삽화 표준은 화살표의 *모양*(채운 삼각형)과 *연결점*(밑변 중앙)만 정하고
# **크기는 한 줄도 없었다.** 그래서 좌표로는 다들 `10 × 10` 을 쓰는데 viewBox 폭이 달라
# 화면에서는 **19.1px vs 13.6px** 로 갈렸다(실측: viewBox 320 vs 450).
# 글자(`figure_text_scale_issues`)와 치수(4/10)는 이미 **화면 실효 px** 로 통일했는데
# 화살표만 그 자 밖이었다 — 같은 자를 대면 끝나는 자리였다.
def _element_polylines(svg):
    """(엘리먼트별 선분 목록) — 꼬리 길이를 재려면 '어느 선의 일부인가'를 알아야 한다."""
    out = []
    for m in re.finditer(r"<line\b([^>]*?)/?>", svg):
        a = m.group(1)
        try:
            seg = tuple(float(_attr(a, k)) for k in ("x1", "y1", "x2", "y2"))
        except (TypeError, ValueError):
            continue
        out.append([seg])
    for m in re.finditer(r"<path\b([^>]*?)/?>", svg):
        a = m.group(1)
        dstr = _attr(a, "d", "")
        if not dstr or all(_is_triangle_path(p) for p in _path_subpaths(dstr)):
            continue                      # 화살촉 자신은 꼬리가 아니다 — 한 경로에 촉 둘(`M…Z M…Z`)도 촉이다
        segs = _path_polyline(dstr)
        if segs:
            out.append(segs)
    return out


def arrow_geometry(svg):
    """화살표들의 기하 — [{tip, base, length, width, tail}] (SVG px). 순수 함수(테스트가 부른다).

    `tail` 은 밑변 중앙에 끝이 닿은 선의 **전체 길이**(없으면 None).
    """
    number = r"-?(?:\d+(?:\.\d*)?|\.\d+)"
    triangle_re = re.compile(
        rf"M\s*({number})[ ,]({number})\s*L\s*({number})[ ,]({number})"
        rf"\s*L\s*({number})[ ,]({number})\s*Z", re.I)
    elements = _element_polylines(svg)
    supports = _support_spans(svg)   # 받침 삼각형은 화살촉이 아니다
    out = []
    for match in triangle_re.finditer(svg):
        if any(s <= match.start() < e for s, e in supports):
            continue
        points = [(float(match[i]), float(match[i + 1])) for i in (1, 3, 5)]
        pairs = ((0, 1), (0, 2), (1, 2))
        if max(_distance(points[a], points[b]) for a, b in pairs) > 40:
            continue                      # 삼각형이지만 화살촉이라기엔 크다
        base_pair = min(pairs, key=lambda pair: abs(
            _distance(points[next(iter({0, 1, 2} - set(pair)))], points[pair[0]])
            - _distance(points[next(iter({0, 1, 2} - set(pair)))], points[pair[1]])))
        tip = points[next(iter({0, 1, 2} - set(base_pair)))]
        base = ((points[base_pair[0]][0] + points[base_pair[1]][0]) / 2,
                (points[base_pair[0]][1] + points[base_pair[1]][1]) / 2)
        tail = None
        for segs in elements:
            ends = [(segs[0][0], segs[0][1]), (segs[-1][2], segs[-1][3])]
            if min(_distance(e, base) for e in ends) > 1.5:
                continue
            length = sum(_distance((s[0], s[1]), (s[2], s[3])) for s in segs)
            if tail is None or length > tail:
                tail = length
        out.append({
            "tip": tip, "base": base,
            "length": _distance(base, tip),
            "width": _distance(points[base_pair[0]], points[base_pair[1]]),
            "tail": tail,
            # 소스 위치 — 치수 그룹 안인지 가리는 데 쓴다(아래 `dim_arrow_positions`).
            "pos": match.start(),
        })
    return out


def dim_arrow_positions(svg):
    """치수 그룹(`class='dim'`·`id='dim-…'`) **안에 있는** 화살촉의 소스 위치 집합. 순수 함수.

    ★ 저자가 선언한 태그만 본다 — 이름으로 «이건 치수 같다» 고 추측하면 삽화마다 갈린다.
      태깅이 없으면 규격이 안 걸리는 것은 치수선 자체(`class='dim'`)와 같은 규약이다.
    """
    spans = [(s, e) for s, e, _b in _tagged_group_spans(svg, ("dim",))]
    return {a["pos"] for a in arrow_geometry(svg)
            if any(s <= a["pos"] < e for s, e in spans)}


def figure_arrow_scale_issues(fig_id, view_width, svg):
    """화살표 크기가 규격 밖인 자리. 순수 함수 — 빌드·감사·회귀가 함께 쓴다.

    글자와 **같은 자**(화면 실효 px)로 잰다. 그게 이 규격의 요점이다 —
    SVG 좌표로 `10 × 10` 을 똑같이 써도 viewBox 폭이 다르면 화면 크기가 1.4배 갈린다.
    """
    scale = FIGURE_RENDER_WIDTH / view_width if view_width else 1.0
    dims = dim_arrow_positions(svg)
    lead = [(s, e) for s, e, _b in _tagged_group_spans(svg, ("leader",))]
    out = []
    for arrow in arrow_geometry(svg):
        length = arrow["length"] * scale
        width = arrow["width"] * scale
        is_dim = arrow["pos"] in dims
        is_lead = not is_dim and any(s <= arrow["pos"] < e for s, e in lead)
        lo, hi = ((DIM_ARROW_WIDTH_RATIO_MIN, DIM_ARROW_WIDTH_RATIO_MAX) if is_dim
                  else (LEADER_HEAD_RATIO_MIN, LEADER_HEAD_RATIO_MAX) if is_lead
                  else (ARROW_WIDTH_RATIO_MIN, ARROW_WIDTH_RATIO_MAX))
        where = "%s: %s화살표 끝점(%.0f,%.0f)" % (fig_id, "치수 " if is_dim else "",
                                              arrow["tip"][0], arrow["tip"][1])
        if not ARROW_HEAD_MIN_PX <= length <= ARROW_HEAD_MAX_PX:
            out.append(where + " — 화살촉 길이 %.1f (규격 %g~%g 화면 실효 px). "
                       "`python tools/fix_arrow_scale.py --apply` 가 맞춰 준다"
                       % (length, ARROW_HEAD_MIN_PX, ARROW_HEAD_MAX_PX))
        elif not lo <= (width / length if length else 0) <= hi:
            out.append(where + " — 화살촉 폭/길이 %.2f (규격 %g~%g%s). "
                       "`python tools/fix_arrow_scale.py --apply` 가 맞춰 준다"
                       % (width / length if length else 0, lo, hi,
                          " · 치수 화살촉은 제도 관례대로 가늘다" if is_dim else ""))
        tail = None if arrow["tail"] is None else arrow["tail"] * scale
        if tail is not None and tail < length * ARROW_TAIL_MIN_RATIO:
            # 꼬리는 **자동으로 늘리지 않는다** — 늘리면 다른 도형을 뚫을 수 있어서
            # 어디를 넓힐지는 사람이 정해야 한다(사용자: *"삽화 높이가 문제라면 늘리면 된다"*).
            out.append(where + " — 꼬리 %.1f < 화살촉 %.1f 의 %g배 (%.1f). "
                       "꼬리를 늘리거나 삽화를 키울 것 (머리보다 짧은 꼬리는 화살표로 안 읽힌다)"
                       % (tail, length, ARROW_TAIL_MIN_RATIO, length * ARROW_TAIL_MIN_RATIO))
    return out


def pipe_arrow_clearance_issues(fig_id, svg, margin=2.0):
    """이중 스트로크 관 안의 화살촉이 내부 폭보다 넓은 자리.

    관은 같은 경로를 굵은 외곽선과 가는 배경색 선으로 두 번 그린다. 이때 실제로
    비어 보이는 폭은 안쪽 선의 ``stroke-width``이고, 화살촉 폭보다 최소 ``margin``만큼
    넓어야 화살촉이 관 벽에 붙지 않는다. 그룹 상속을 직접 읽어, 숫자 하나를 고정한
    삽화 전용 검사가 되지 않게 한다.
    """
    layers = []
    for group in re.finditer(r"<g\b([^>]*)>(.*?)</g>", svg, re.S):
        width = _attr(group.group(1), "stroke-width")
        if width is None:
            continue
        try:
            width = float(width)
        except ValueError:
            continue
        paths = tuple(_attr(m.group(1), "d", "")
                      for m in re.finditer(r"<path\b([^>]*)/?>", group.group(2)))
        paths = tuple(p for p in paths if p)
        if paths:
            layers.append((width, paths))

    channels = []
    for i, (width_a, paths_a) in enumerate(layers):
        for width_b, paths_b in layers[i + 1:]:
            if paths_a != paths_b or width_a == width_b:
                continue
            channels.append((min(width_a, width_b), paths_a))

    out = []
    for inner_width, paths in channels:
        segments = [seg for dstr in paths for seg in _path_polyline(dstr)]
        for arrow in arrow_geometry(svg):
            tip, base = arrow["tip"], arrow["base"]
            on_channel = any(
                min(x1, x2) - 1 <= tip[0] <= max(x1, x2) + 1
                and min(y1, y2) - 1 <= tip[1] <= max(y1, y2) + 1
                and min(x1, x2) - 1 <= base[0] <= max(x1, x2) + 1
                and min(y1, y2) - 1 <= base[1] <= max(y1, y2) + 1
                for x1, y1, x2, y2 in segments
            )
            if on_channel and inner_width + 1e-9 < arrow["width"] + margin:
                out.append(
                    "%s: 관 내부 폭 %.1f < 화살촉 폭 %.1f + 여백 %.1f — "
                    "안쪽 스트로크를 넓히거나 화살촉을 줄일 것"
                    % (fig_id, inner_width, arrow["width"], margin)
                )
    return out


def _thick_curve_layer_count(svg):
    """이 SVG 안에서 '굵은 곡선 경로'가 몇 겹인지 센다. 순수 함수 — 테스트가 직접 부른다.

    열린 날 2026-07-29 — L5가 **표준을 지킨 삽화만 골라 때리고 있었다.**
    옛 조건은 `Q 명령 + 6 <= stroke-width <= 10`이었는데, 리포의 관 표준은
    *외곽 굵게 + 내부 배경색*(AGENTS 삽화 표준)이라 **올바른 이중 스트로크의 안쪽 층이
    정확히 그 6~10 구간에 들어온다.** 그래서
      - 안쪽을 10으로 그린 `fig-multifluid-manometer`는 **규격을 지켰는데 경고 2건**,
      - 안쪽을 12로 그린 같은 구조의 U자관은 **경고 0건**,
      - 정작 잡아야 할 *굵기 12짜리 단일선 U자관*은 상한 10에 걸려 **아예 못 잡는** 상태였다.
    즉 판정이 의도와 반대로 작동했다. 원인은 "빠뜨렸다"가 아니라 **굵기 구간으로 층수를 추정한 것**이다.

    고친 형태: 굵기 상한을 없애고(단일선은 굵어도 잡힌다), 대신 **층수를 직접 센다.**
    굵은 곡선 경로가 2겹 이상이면 이미 관 벽/내부로 분리된 것이므로 신고하지 않는다.
    """
    layers = 0
    for m in re.finditer(r"<path([^>]*?)/?>", svg):
        attrs = m.group(1)
        commands, _ = _svg_path_signature(_attr(attrs, "d", ""))
        if any(c.upper() == "Q" for c in commands) and float(_attr(attrs, "stroke-width", "0")) >= 6:
            layers += 1
    return layers


FIGURE_BALANCE_TOL_PX = 6.0
"""삽화 위·아래 여백 차이 허용치. 이보다 크면 한쪽으로 쏠려 보인다.

`tools/audit_figure_balance.py` 가 재던 값이고, 여기로 올린 것은 **재는 자만 있고 막는 자가
없었기 때문**이다 — 사용자가 2026-09-07 과 2026-09-09 에 같은 것을 두 번 물었다
(*"이거 맨위 맨 아래 여백에 대해 지적하지 않았나"* · *"수정 아직 안한건가?"*).
승격 시점 실측: 전 과목 796 삽화 **이탈 0건**. 데이터는 이미 맞아 있었고 막는 자만 없었다.
"""


_ARC_HEAD_RE = re.compile(
    r"<path d=(['\"])M\s*([-\d.]+)[ ,]+([-\d.]+)\s*A\s*([-\d.]+)[ ,]+([-\d.]+)[ ,]+[-\d.]+[ ,]+([01])[ ,]*([01])[ ,]+"
    r"([-\d.]+)[ ,]+([-\d.]+)\1([^>]*?)/>\s*"
    r"<path d=(['\"])M\s*([-\d.]+)[ ,]+([-\d.]+)\s*L\s*([-\d.]+)[ ,]+([-\d.]+)\s*L\s*([-\d.]+)[ ,]+([-\d.]+)\s*Z\11([^>]*?)/>")
ANGLE_LABEL_RE = re.compile(r"[°θφαβγ]")


def thick_angle_arcs(svg):
    """치수 그룹 밖에서 방향 화살촉·굵은 호로 그린 **각도 표시** 호 — 순수 함수.

    재는 것: 원호 path 바로 뒤에 채운 삼각형 path 가 붙은 짝 중, `class='dim'` 그룹 밖이고 호 중간점에서 3em 안에
      각도 글자(°·θ·φ·α·β·γ)가 있는 것. 돌려주는 것은 [{span, cx, cy, r, a0, a1, stroke}] — `svg_arc_arrow(angle=True)` 로 다시 찍을 재료.
    왜: 생성기가 각도 표시를 회전 화살표와 같은 굵기로 찍어 작은 각에서 화살촉이 호를 덮었다(사용자 2026-10-02 「θ = ?」 ·
      2026-10-10 「각도 화살표 왜캐 두꺼워」). 생성기는 고쳤고(e9f5600a) 이 자는 이미 붙여 넣은 옛 호를 찾는다.
    못 보는 것: 호와 화살촉 사이에 다른 요소가 낀 것 · 변환 안의 호 · 각도 글자가 3em 밖인 것(회전 화살표와 못 가른다).
    """
    dims = [(s, e) for s, e, _b in _tagged_group_spans(svg, ("dim",))]
    texts = [t for t in _svg_texts(svg) if ANGLE_LABEL_RE.search(t["s"])]
    out = []
    for m in _ARC_HEAD_RE.finditer(svg):
        if any(s <= m.start() < e for s, e in dims) or not texts:
            continue
        x0, y0, rx, _ry = (float(m.group(i)) for i in (2, 3, 4, 5))
        large, sweep = int(m.group(6)), int(m.group(7))
        x1, y1 = float(m.group(8)), float(m.group(9))
        arc_attrs, head_attrs = m.group(10), m.group(18)
        stroke = _attr(arc_attrs, "stroke", "#3a4252")
        if (_attr(head_attrs, "fill", "") or "").lower() != (stroke or "").lower():
            continue
        # 두 끝점·반지름·플래그로 중심을 푼다(SVG 원호 표준식, 원이므로 rx 하나).
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        dx, dy = x1 - x0, y1 - y0
        chord = math.hypot(dx, dy)
        if chord == 0 or chord > 2 * rx + 1e-6:
            continue
        h = math.sqrt(max(rx * rx - (chord / 2) ** 2, 0))
        ux, uy = -dy / chord, dx / chord
        s = 1 if large != sweep else -1
        cx, cy = mx + s * h * ux, my + s * h * uy
        pts = [(float(m.group(i)), float(m.group(i + 1))) for i in (12, 14, 16)]
        apex = max(pts, key=lambda p: math.hypot(p[0] - x1, p[1] - y1))
        a0 = math.degrees(math.atan2(y0 - cy, x0 - cx))
        a1 = math.degrees(math.atan2(apex[1] - cy, apex[0] - cx))
        # 방향을 sweep 에 맞춘다 — sweep=1 이면 각이 커지는 쪽.
        if sweep and a1 < a0:
            a1 += 360
        if not sweep and a1 > a0:
            a1 -= 360
        mid = math.radians((a0 + a1) / 2)
        px, py = cx + rx * math.cos(mid), cy + rx * math.sin(mid)
        if not any(math.hypot((b[0] + b[2]) / 2 - px, (b[1] + b[3]) / 2 - py) <= t["fs"] * 3
                   for t in texts for b in [_text_bbox(t)]):
            continue
        out.append({"span": (m.start(), m.end()), "cx": cx, "cy": cy, "r": rx,
                    "a0": a0, "a1": a1, "stroke": stroke})
    return out


def subscript_bottom(text):
    """회전하지 않은 라벨의 sub 기준선 이동과 글자 하강부를 합친 하단."""
    if text.get("mat") is None and re.search(r"""baseline-shift\s*=\s*['"]sub['"]""", text.get("raw", "")):
        # Edge에서 15.75px 본문과 14.82px 아래첨자의 잉크 하단은 기준선 아래 약 9px이다.
        return text["y"] + 0.60 * text["fs"]
    return None


def figure_vertical_extent(svg, vb=None):
    """배경(viewBox 테두리에 붙은 선)을 뺀 실제 콘텐츠의 세로 범위 (top, bottom).

    ★ 원은 선분으로 분해되지 않아 `_svg_segments` 가 못 본다(2026-07-29) — 원이 도판의
    거의 전부인 삽화가 「아래 여백 과다」로 **잘못** 신고됐다. 순회 범위를 확인하지 않은
    판정은 없는 결함을 만들어내기도 한다(규칙 11의 역방향).
    """
    if vb is None:
        head = svg[svg.find("<svg"):svg.find(">") + 1]
        raw = _attr(head, "viewBox")
        if not raw:
            return None, None
        try:
            vb = [float(v) for v in raw.split()]
        except ValueError:
            return None, None
    vx, vy, vw, vh = vb
    top, bottom = None, None
    for seg in _svg_segments(svg):
        x1, y1, x2, y2 = seg[0], seg[1], seg[2], seg[3]
        on_border = (abs(y1 - vy) < 1.5 and abs(y2 - vy) < 1.5) \
            or (abs(y1 - (vy + vh)) < 1.5 and abs(y2 - (vy + vh)) < 1.5) \
            or (abs(x1 - vx) < 1.5 and abs(x2 - vx) < 1.5) \
            or (abs(x1 - (vx + vw)) < 1.5 and abs(x2 - (vx + vw)) < 1.5)
        if on_border:
            continue
        lo, hi = min(y1, y2), max(y1, y2)
        top = lo if top is None else min(top, lo)
        bottom = hi if bottom is None else max(bottom, hi)
    for text in _svg_texts(svg):
        box = _text_bbox(text)
        top = box[1] if top is None else min(top, box[1])
        bottom = box[3] if bottom is None else max(bottom, box[3])
        sub_bottom = subscript_bottom(text)
        if sub_bottom is not None:
            bottom = max(bottom, sub_bottom)
    for m in re.finditer(r"<circle([^>]*)>", svg):
        a = m.group(1)
        try:
            cy, r = float(_attr(a, "cy", "0")), float(_attr(a, "r", "0"))
        except ValueError:
            continue
        if not r:
            continue
        top = cy - r if top is None else min(top, cy - r)
        bottom = cy + r if bottom is None else max(bottom, cy + r)
    # 타원도 원처럼 선분이 안 된다 — 빼면 타원이 맨 아래인 그림을 뷰박스가 잘라도 「균형」으로 잰다(2026-09-18 공수2 ch09 실측)
    for m in re.finditer(r"<ellipse([^>]*)>", svg):
        a = m.group(1)
        try:
            cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
            rx, ry = float(_attr(a, "rx", "0")), float(_attr(a, "ry", "0"))
        except ValueError:
            continue
        if not ry:
            continue
        _cx, cy, _rx, ry = _rotated_ellipse(a, cx, cy, rx, ry)
        top = cy - ry if top is None else min(top, cy - ry)
        bottom = cy + ry if bottom is None else max(bottom, cy + ry)
    return top, bottom


def figure_vertical_balance_issues(fig_id, svg, tol=FIGURE_BALANCE_TOL_PX):
    """위 여백과 아래 여백이 `tol` 을 넘게 갈린 삽화를 낸다."""
    head = svg[svg.find("<svg"):svg.find(">") + 1]
    raw = _attr(head, "viewBox")
    if not raw:
        return []
    try:
        vb = [float(v) for v in raw.split()]
    except ValueError:
        return []
    if len(vb) != 4:
        return []
    top, bottom = figure_vertical_extent(svg, vb)
    if top is None or bottom is None:
        return []
    _vx, vy, _vw, vh = vb
    above, below = top - vy, (vy + vh) - bottom
    if below < 0 and "baseline-shift" in svg:
        for text in _svg_texts(svg):
            sub_bottom = subscript_bottom(text)
            if sub_bottom is not None and sub_bottom > vy + vh:
                return [f"{fig_id}: 아래첨자 하단이 viewBox를 벗어난다 — {text['s'][:50]}"]
    diff = below - above
    if abs(diff) <= tol:
        return []
    return [fig_id + ": [layout F7] 위·아래 여백이 갈렸다 — 위 %.1f · 아래 %.1f (차이 %+.1f, 허용 ±%.0f)"
            % (above, below, diff, tol)]


LOAD_END_TOL = 1.5   # 고른 값(px) — 분포하중 끝 화살표 축과 하중선 끝의 허용 어긋남. 손좌표 반올림(0.5) 셋을 넘기면 눈에 띈다
LOAD_HEAD_MAX = 30    # 고른 값(px) — 화살촉으로 볼 닫힌 path 의 가로·세로 최대. 생성기 화살촉은 14 안팎, 칠한 면적 사각형은 수백
LOAD_GAP_RATIO = 1.5  # 고른 값 — 분포하중 화살표 줄로 볼 간격 고르기(넓은/좁은). 실측 fig-13-p02 옛 꼴 62/62, 고체 ch02 성분 화살표는 들쭉날쭉


def load_arrow_end_issues(fig_id, svg):
    """분포하중 — 하중선(가로선) 양 끝에 끝 화살표가 서 있나. 순수 함수.

    재는 것: 가로선(길이 60 이상)에 한 끝이 닿은 세로 화살표 축(길이 15 이상, 먼 끝에 채운 화살촉)이 셋 이상이면
      가장 왼쪽 · 오른쪽 축이 가로선 양 끝에서 LOAD_END_TOL 안에 있어야 한다.
    왜: 응고 ch13 fig-13-p02 하중선 120~440 에 화살표가 128~438 — 사용자 2026-11-21 「이런거 도대체 끝이 왜 안맞는거야
      직선이랑 화살표랑」. 손으로 화살표 간격을 잡아 끝을 안 맞췄고 이를 재는 자가 없었다.
    문턱: 간격이 고른 화살표 줄만 분포하중으로 본다 — 가장 넓은 간격 ≤ LOAD_GAP_RATIO × 가장 좁은 간격.
    못 보는 것: 화살표를 `<line>` 이 아닌 꺾인 path 나 transform 으로 그린 것 · 기울어진 하중선 · 삼각 분포의 경사선 ·
      끝 화살표가 너무 안쪽이라 간격이 들쭉날쭉해진 분포하중(그때는 안 잡는다).
    """
    num = r"(-?[\d.]+)"
    lines = []
    for m in re.finditer(r"<line\b([^>]*)>", svg):
        a = m.group(1)
        try:
            x1, y1, x2, y2 = (float(_attr(a, k, "nan")) for k in ("x1", "y1", "x2", "y2"))
        except ValueError:
            continue
        lines.append((x1, y1, x2, y2))
    heads = []
    for m in re.finditer(r"<path\b([^>]*)>", svg):
        d = _attr(m.group(1), "d", "")
        if "Z" in d.upper() and _attr(m.group(1), "fill", "none") != "none":
            pts = [(float(x), float(y)) for x, y in re.findall(num + r"[ ,]+" + num, d)]
            # 화살촉만 센다 — 칠한 면적 사각형(동역학 ch12 fig-vt-slope-area 300~520)이 「화살촉」으로 잡혀 오탐했다.
            if pts and max(max(p[0] for p in pts) - min(p[0] for p in pts), max(p[1] for p in pts) - min(p[1] for p in pts)) <= LOAD_HEAD_MAX:
                heads.append(pts)
    out = []
    for x1, y1, x2, y2 in lines:
        if abs(y1 - y2) > 0.5 or abs(x2 - x1) < 60:
            continue
        xa, xb, y = min(x1, x2), max(x1, x2), y1
        shafts = []
        for u1, v1, u2, v2 in lines:
            if abs(u1 - u2) > 0.5 or abs(v2 - v1) < 15 or not (xa - 6 <= u1 <= xb + 6):
                continue
            near, far = (v1, v2) if abs(v1 - y) < abs(v2 - y) else (v2, v1)
            if abs(near - y) > 1.5:
                continue
            if any(any(abs(px - u1) <= 1.0 for px, _ in h) and any(abs(py - far) <= 16 for _, py in h) for h in heads):
                shafts.append(u1)
        if len(shafts) < 3:
            continue
        xs = sorted(set(round(u, 1) for u in shafts))
        gaps = [b - a for a, b in zip(xs, xs[1:])]
        # 고르게 늘어선 화살표만 분포하중이다 — 좌표축 위 성분 화살표(고체 ch02 fig-components, 70~232)는 간격이 들쭉날쭉하다.
        if len(xs) < 3 or min(gaps) <= 0 or max(gaps) > LOAD_GAP_RATIO * min(gaps):
            continue
        lo, hi = min(shafts), max(shafts)
        if abs(lo - xa) > LOAD_END_TOL or abs(hi - xb) > LOAD_END_TOL:
            out.append(fig_id + ": [figure-lint F9] 분포하중 끝 화살표가 하중선 끝과 안 맞다 — 하중선 %.1f~%.1f, 화살표 %.1f~%.1f. "
                       "끝 화살표 둘을 하중선 양 끝에 세우고 사이를 고르게 나눌 것" % (xa, xb, lo, hi))
    return out


def check_figure_lint(fig_id, svg, errors, warnings, strict=False, geometry_strict=False):
    """Figure style lint from figure-lint.workorder.md.

    L1/L3 start in warning mode while existing chapters are audited. Once ch02/ch03
    are clean, callers can pass strict=True to promote only those two rules to errors.
    L2/L4/L5/L6 deliberately remain review warnings because intent is not reliably
    inferable from SVG geometry alone.
    """
    strict_out = errors if strict else warnings
    # F7 세로 균형 — **전 과목 error 다**(승격 2026-09-09). 재는 자만 있고 막는 자가 없어
    # 같은 지적을 두 번 받았다(규칙 17 · 실행 규율 9).
    # ★ **삽화 전체에만 건다.** 승격 첫 실행이 자를 고쳤다(규칙 21): 실패 90여 건이 전부
    #   `[단계 N]` 슬라이드 프레임이었다. 프레임은 완성 상태와 **같은 viewBox** 를 써야
    #   넘길 때 그림이 안 튀므로, 아직 안 나온 조각의 자리가 여백으로 남는 것이 정상이다.
    #   중간 프레임에 균형을 요구하면 「캔버스를 프레임마다 줄여라」가 되어 규격과 부딪힌다.
    #   빌드는 갈래 이름에 `[단계 N]`·`[답 표시]` 를 덧붙여 부르므로 그것으로 가른다.
    if "[" not in fig_id:
        errors.extend(figure_vertical_balance_issues(fig_id, svg))
    errors.extend(load_arrow_end_issues(fig_id, svg))
    path_items = []
    thick_curve_layers = _thick_curve_layer_count(svg)
    leaders = leader_spans(svg)
    for m in re.finditer(r"<path([^>]*?)/?>", svg):
        attrs = m.group(1)
        dstr = _attr(attrs, "d", "")
        path_items.append((attrs, dstr))

        # L1: a two-sided arrowhead is an accidentally open triangle.
        # ★ 지시선은 예외다 — `M…L…L`(글자 옆 수평 stub → 한 번 꺾어 대상) 이 곧 규격 형태라
        #   여는 삼각형과 서명이 같다. 화살촉이 아니라는 것은 `class='leader'` 가 선언한다.
        # ★★ **진행 표시(`class='travel'`)도 예외다** (신설 2026-08-18, 사용자 판정).
        #   *"화살표 삼각형 다 채운거 말고 `>` 이렇게 된걸로 못해? 이게 더 이쁠 것 같은데"*
        #   — 규격이 「방향은 채운 삼각형으로만」이라 이 자가 곧바로 신고하던 자리다.
        #   **완화가 아니라 뜻을 가른 것이다:** 채운 삼각형은 **선 끝**(여기서 끝난다 = 도착),
        #   열린 `>` 는 **선 중간**(이쪽으로 간다 = 진행). 모양 하나가 뜻 하나를 맡으므로
        #   「한 시각 요소는 한 물리량만」이 오히려 지켜진다 — 둘을 같은 모양으로 두면
        #   독자가 선 중간의 삼각형을 「여기가 끝인가」로 읽는다.
        #   ★ 선언이 있어야 예외다. 태그 없는 `M…L…L` 은 그대로 「닫다 만 화살촉」으로 신고된다.
        if (any(_is_triangle_path(part, closed=False) for part in _path_subpaths(dstr))
                and _attr(attrs, "fill") in (None, "none")
                and "travel" not in (_attr(attrs, "class") or "")
                and not in_leader(leaders, m.start())):
            strict_out.append(fig_id + ": [figure-lint L1] 열린 화살촉(M-L-L) — Z로 닫고 stroke 색으로 채울 것")

        # L5: a thick quadratic curve may be a U-tube fluid drawn as one heavy line.
        commands, _ = _svg_path_signature(dstr)
        stroke_width = float(_attr(attrs, "stroke-width", "0"))
        if (any(c.upper() == "Q" for c in commands) and stroke_width >= 6
                and thick_curve_layers == 1):
            warnings.append(fig_id + ": [figure-lint L5 후보] Q path + 굵은 단일 stroke — U자관이면 관 벽+내부 유체로 분리 검토")

        # L6: rounded thick strokes can look like detached floating bars.
        if stroke_width >= 5 and _attr(attrs, "stroke-linecap") == "round":
            warnings.append(fig_id + ": [figure-lint L6 후보] 굵은 round path — 연결부 이격 여부 검토")

    for m in re.finditer(r"<line([^>]*?)/?>", svg):
        attrs = m.group(1)
        stroke_width = float(_attr(attrs, "stroke-width", "0"))
        if stroke_width >= 5 and _attr(attrs, "stroke-linecap") == "round":
            warnings.append(fig_id + ": [figure-lint L6 후보] 굵은 round line — 연결부 이격 여부 검토")

    # L3/L4 apply to every <text>, including rotated labels that _svg_texts skips
    # because their bounding boxes cannot be estimated safely.
    plain_text_parts = []
    for text_match in re.finditer(r"<text[^>]*>(.*?)</text>", svg, re.S):
        text = re.sub(r"<[^>]+>", "", text_match.group(1))
        plain_text_parts.append(text.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">"))
    plain_text = " ".join(plain_text_parts)
    for raw_subscript in re.findall(r"[A-Za-zρ]_[A-Za-z0-9]{1,4}", plain_text):
        strict_out.append(fig_id + ": [figure-lint L3] SVG raw 아래첨자 " + repr(raw_subscript)
                          + " — <tspan dy='2.5' font-size='78%'> 사용")

    filled_triangle_count = sum(
        sum(_is_triangle_path(part, closed=True) for part in _path_subpaths(dstr))
        for attrs, dstr in path_items if _attr(attrs, "fill") not in (None, "none")
    )
    has_double_arrow_path = any(
        sum(_is_triangle_path(part, closed=True) for part in _path_subpaths(dstr)) == 2
        and float(_attr(attrs, "stroke-width", "0")) <= 2.5
        for attrs, dstr in path_items if _attr(attrs, "fill") not in (None, "none")
    )
    has_filled_triangle = filled_triangle_count > 0
    for base, tip in _arrowhead_connection_issues(svg):
        if geometry_strict:
            errors.append(
            fig_id + ": [figure-lint G1] 화살표 선 끝이 화살촉 밑변 중앙을 지나침 "
            + "(base=" + repr(base) + ", tip=" + repr(tip) + ")"
            )
    if has_filled_triangle and any(ch in plain_text for ch in "↑↓"):
        warnings.append(fig_id + ": [figure-lint L4 후보] 채운 화살촉과 ↑/↓ 문자 혼용 — 감소 기호 예외 여부 검토")

    # L2 is only machine-detectable when the author tagged the group as a dimension.
    #
    # ★ 규격 변경 2026-07-29 (워크오더 ch01-review-batch 항목 8) — 옛 규칙은 '점선 보조선'을
    # 요구했으나 **제도 관례에서 치수선·치수보조선은 둘 다 가는 실선**이고 파선은 숨은선의 몫이다.
    # 사용자 지적: *"일반 기준도 자체 일관성도 없다."* 그래서 dash를 요구하던 판정을 **금지로 뒤집고**,
    # 형상선과의 구별은 굵기로 강제한다.
    # 실측(2026-07-29): 태깅된 치수 그룹은 ch02에 3개뿐이었고 셋 다 파선이라 옛 검사를 **조용히
    # 통과**하고 있었다. 뒤집은 뒤 경고가 46→52로 는 것은 버그가 아니라 **그동안 안 보이던
    # 비적합이 드러난 것**이다. 나머지 치수 삽화는 태깅 자체가 없어 규격 검사를 받지 못한다.
    tagged_dimension = False
    for _start, _end, body in _tagged_group_spans(svg, ("dim", "measure")):
        tagged_dimension = True
        if "stroke-dasharray" in body:
            warnings.append(fig_id + ": [figure-lint L2] 치수 그룹에 파선 — 치수선·보조선은 둘 다 가는 실선이다(파선은 숨은선의 몫)")
        # ★ fill·stroke 는 **상속을 본다** (2026-07-30 보강, ch04 이관에서 드러났다).
        # `<g fill='#b5602c'><path d='…Z'/></g>` 처럼 그룹에 색을 걸면 요소 자신에는
        # fill 이 없어, 자기 속성만 보던 옛 판정은 **화살촉을 화살촉으로 못 봤다**
        # (fig-closed-energy-flow 가 규격을 다 지키고도 '구성 검토' 경고를 받았다).
        # 같은 부류를 이 파일이 이미 두 번 고쳤다 — font-size 상속(07-28)·dash 상속(07-30).
        thick = []
        for pm in re.finditer(r"<(?:path|line)([^>]*?)/?>", svg[_start:_end]):
            at, pos = pm.group(1), _start + pm.start()
            # 채운 도형(화살촉)의 stroke는 굵기 규격 대상이 아니다 — 선이 아니라 면을 살찌우는 값이다.
            if _effective(svg, pos, at, "fill", "none") != "none":
                continue
            width = float(_attr(at, "stroke-width", "0"))
            if width > DIMENSION_LINE_MAX_WIDTH:
                thick.append(width)
        if thick:
            warnings.append(fig_id + ": [figure-lint L2] 치수선이 굵다 " + repr(thick)
                            + " — 형상선과의 구별은 굵기로 한다(상한 "
                            + format(DIMENSION_LINE_MAX_WIDTH, "g") + ")")
        has_solid_body = any(
            _effective(svg, _start + pm.start(), pm.group(1), "stroke", "none") != "none"
            and not _effective(svg, _start + pm.start(), pm.group(1), "stroke-dasharray", "")
            for pm in re.finditer(r"<(?:path|line)([^>]*?)/?>", svg[_start:_end])
        )
        has_arrowhead = any(
            any(_is_triangle_path(part, closed=True)
                for part in _path_subpaths(_attr(pm.group(1), "d", "")))
            and _effective(svg, _start + pm.start(), pm.group(1), "fill", "none") != "none"
            for pm in re.finditer(r"<path([^>]*?)/?>", svg[_start:_end])
        )
        # ※ 여기 `<polygon>` 분기를 두지 않는다 (2026-07-30 판단, thermo 설계 채택).
        #   math 는 자를 넓히는 쪽(polygon 도 화살촉으로 인정)을 먼저 시도했는데, 그러면
        #   `_arrowhead_connection_issues`(G1) · `filled_triangle_count`(L4) 까지 **함수마다**
        #   가르쳐야 하고 하나라도 빠지면 그 자리만 조용히 꺼진다. 아래 L7 이 형식을 하나로
        #   못박으므로 판정 함수는 `<path d='…Z'/>` 하나만 알면 된다.
        if not has_solid_body or not has_arrowhead:
            warnings.append(fig_id + ": [figure-lint L2 후보] 치수 본선/채운 화살촉 구성 검토")
    if (not tagged_dimension and has_double_arrow_path
            and re.search(r"(?:\b\d+(?:\.\d+)?\s*(?:mm|cm|km|m|°)\b|(?:Δ?[xyzl])\s*=)", plain_text)):
        warnings.append(fig_id + ": [figure-lint L2 후보] 양방향 화살촉+치수 라벨 — 치수 그룹으로 태깅하고 가는 실선 규격을 확인할 것")

    # ★ 태깅 없는 가는 파선 (신설 2026-07-30). 위 L2 검사는 **태깅된 것만** 본다.
    #
    # ch01 실측(2026-07-30): 가는 파선 30곳이 **전부 태깅되지 않아** 규격 검사를 한 번도
    # 받지 않았다. 즉 '빌드가 조용하다'가 '규격을 지켰다'가 아니었고, 그 사이 사용자가
    # 같은 지적을 3회 했다(*"치수보조선 또 왜 점선이야 일관성 안지켜?"* 외 2건).
    # **원인은 빠뜨린 것이 아니라 태깅하지 않으면 검사를 안 받는 구조**다(AGENTS 규칙 7-⑷).
    #
    # 그래서 판정을 뒤집는다 — **파선을 쓰려면 역할을 태깅해야 한다.**
    #   치수 계열 → `dim`/`measure` (가는 실선이어야 하므로 파선이면 위에서 걸린다)
    #   숨은선   → `hidden-edge` (파선이 맞는 유일한 역할)
    # 태깅이 없으면 그 파선이 무슨 뜻인지 아무도 판정할 수 없다 — 사용자가 실제로 물었다:
    # *"문제 8 치수보조선 밑에꺼 점선은 무슨 의미야?"*
    dim_group_spans = [(s, e) for s, e, _ in _tagged_group_spans(svg, ("dim", "measure"))]
    for pm in re.finditer(r"<(?:line|path|polyline)\b([^>]*?)/?>", svg):
        attrs = pm.group(1)
        # ★ 상속을 본다 (2026-07-30 보강). 처음 구현은 요소 **자신의** 속성만 봤는데,
        # `<g stroke-dasharray='5 4'><line .../></g>` 처럼 그룹에 걸면 통째로 새어나갔다.
        # 실제로 fig-steady-flow-snapshots 의 시간 연결선이 그렇게 검사를 피했고,
        # 사용자가 *"점선은 먼가 애매한데"* 로 눈으로 먼저 잡았다 — 검사가 못 본 것을 사람이 봤다.
        dash = _effective(svg, pm.start(), attrs, "stroke-dasharray", "")
        if not dash or dash == "none":
            continue
        width = _effective(svg, pm.start(), attrs, "stroke-width", "0")
        try:
            if float(width or 0) > DIMENSION_LINE_MAX_WIDTH:
                continue                  # 형상선 굵기의 파선은 이 규격의 대상이 아니다
        except ValueError:
            pass
        role = (_effective(svg, pm.start(), attrs, "class", "") or "").lower()
        if any(mark in role for mark in DASH_ROLES):
            continue
        if any(s <= pm.start() < e for s, e in dim_group_spans):
            continue                      # 치수 그룹 안이면 위 L2 검사가 이미 본다
        warnings.append(
            fig_id + ": [figure-lint L2] 태깅 없는 가는 파선 — 역할을 밝힐 것"
            " (치수 계열은 class='dim', 숨은선은 class='hidden-edge')."
            " 치수선·치수보조선은 가는 실선이 규격이다: " + pm.group(0)[:64])

    # KS 선 종류 파선 마디 — error. 2026-11-22 경고로 시작(첫 실측 30그림) → 같은 날 장 JSON + 다시 그린 그림 SVG 3529개 0 이 되어
    #   올렸다(경고로 두면 무기한 유예 — 제미나이 G2C-CRIT-005).
    ks_strict = ks_dash_pattern_issues(svg, legacy=True)
    # 넓힌 몫(도형 · 그룹 상속, 2026-12-03 G2C-CRIT-007 ①)은 경고 — 첫 실측 14그림 23자리가 장 JSON 수정을 기다린다.
    #   그 수가 0 이 되면 아래 error 로 합친다(경고로 두면 무기한 유예라는 위 G2C-CRIT-005 와 같은 길).
    ks_wide = list(ks_dash_pattern_issues(svg))
    for item in ks_strict:
        if item in ks_wide:
            ks_wide.remove(item)
    for role, got, want in ks_wide:
        warnings.append(fig_id + ": [figure-lint L2-KS 넓힘] 도형 · 그룹 상속 파선 마디가 KS A ISO 128-2 와 다르다 — class='%s'"
                        " 굵기 배수 %s, 규격 %s (svg_tbfig.line(dash=…) 마디로 다시 찍을 것)"
                        % (role, ":".join("%g" % v for v in got), ":".join("%g" % v for v in want)))
    for role, got, want in ks_strict:
        errors.append(fig_id + ": [figure-lint L2-KS] 파선 마디가 KS A ISO 128-2 와 다르다 — class='%s' 굵기 배수 %s,"
                        " 규격 %s (svg_tbfig.line(dash='hidden'|'center'|'phantom') 이 맞춰 찍는다)"
                        % (role, ":".join("%g" % v for v in got), ":".join("%g" % v for v in want)))

    # ★ `<polygon>` 은 이 파일의 어느 검사도 보지 않는다 (신설 2026-07-30, dynamics 실측).
    #
    # 이 파일의 도형 판정은 **전부 `<path d='…Z'/>` 를 전제**한다 — `_arrowhead_connection_issues`
    # (G1: 선 끝이 화살촉 밑변 중앙인가), `filled_triangle_count`(L4), 위 L2 의 `has_arrowhead`
    # 가 모두 그렇다. 실측: 이 파일 전체에 `polygon` 이라는 문자열이 **한 번도 없었다.**
    #
    # 그래서 `<polygon>` 으로 그린 화살촉은 **규격을 통과한 것이 아니라 검사를 받지 않은 것**이다.
    # dynamics ch12 의 화살촉 11개가 그 상태였고, 빌드는 조용했다. 드러난 경위도 전형적이다 —
    # 태깅된 치수 그룹에서 `has_arrowhead` 가 False 가 되는 바람에 *"구성 검토"* 경고가 떴는데,
    # 그건 화살촉이 없어서가 아니라 **못 봐서**였다. path 로 바꾸자 경고가 사라지고 G1 이 처음으로
    # 실제 판정을 했다(통과). 즉 경고를 면제로 덮었으면 사각지대가 그대로 남았을 자리다.
    #
    # 어느 쪽을 고칠 것인가: 모든 판정 함수에 polygon 을 가르치는 것보다 **집 형식을 하나로**
    # 두는 편이 싸고 확실하다(SVG 로서는 동등하고 렌더 결과도 같다). 그래서 형식을 못박고,
    # 이 경고가 **다른 과목의 기존 polygon 도 지목**하게 둔다 — 실측 2026-07-30 기준
    # 공학수학 ch01 3건·ch02 2건이 같은 이유로 검사를 안 받고 있다.
    for pm in re.finditer(r"<polygon\b[^>]*>", svg):
        warnings.append(
            fig_id + ": [figure-lint L7] `<polygon>` 으로 그린 도형 — 채운 삼각형은"
            " `<path d='M… L… L… Z'/>` 로 그릴 것. 화살촉·치수 검사가 **path 만** 보므로"
            " polygon 은 규격을 통과하는 게 아니라 **검사를 안 받는다**: " + pm.group(0)[:60])

    # ★ 본문 대비 하한 (신설 2026-07-30) — `FIGURE_TEXT_BODY_PX` 주석이 경위의 정본이다.
    # 하한 13px 는 본문(15.5px)보다 낮아 **삽화 라벨이 본문보다 작아도 규격을 통과**했다.
    vb_lint = re.search(r"viewBox=['\"]\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)", svg)
    if vb_lint:
        view_w = float(vb_lint.group(1))
        small = []
        for t in _svg_texts(svg):
            if _is_caption_text(t):
                continue                     # 캡션은 라벨의 0.85배가 규격이라 대상이 아니다
            eff = t["fs"] * FIGURE_RENDER_WIDTH / view_w
            if eff < FIGURE_TEXT_BODY_PX - 0.05:
                small.append((round(eff, 1), (t["s"] or "").strip()[:18]))
        if small:
            worst = min(small)
            warnings.append(
                fig_id + ": [figure-lint L6] 라벨이 본문보다 작다 — 실효 "
                + format(worst[0], ".1f") + "px < 본문 " + format(FIGURE_TEXT_BODY_PX, "g")
                + "px ('" + worst[1] + "'" + (" 외 %d건" % (len(small) - 1) if len(small) > 1 else "")
                + "). 삽화 전체 배율을 올릴 것: tools/fix_figure_text_scale.py --floor")

_G_TOKEN = re.compile(r"<g\b[^>]*>|</g\s*>", re.I)


def svg_with_only(svg, keep):
    r"""`<g id=…>` 중 `keep` 에 없는 것을 통째로 지운 SVG. 순수 함수 — 테스트가 직접 부른다.

    ★★ **왜 필요한가** (열린 날 2026-08-19). 유도 슬라이드의 삽화는 **단계마다 다른 그림**이다.
      전부 켜진 SVG 는 **화면에 존재하지 않는 상태**인데, 자를 거기에 대면 두 방향으로 틀린다:
      ⑴ 같은 자리에 번갈아 놓인 조각(방향을 뒤집는 화살표·단계별 캡션)이 «겹침» 으로 잡히고
      ⑵ 반대로 **한 단계 안에서 실제로 겹치는 것**은 다른 단계의 조각에 가려 안 보인다.
      → 자를 대는 대상은 **그 단계에서 실제로 보이는 그림**이어야 한다.

    ★ 중첩 `<g>` 를 세어 균형을 맞춘다 — 정규식으로 `</g>` 를 짝짓지 않는다(안쪽 그룹을
      만나면 그대로 어긋난다).
    """
    keep, out, last, depth, drop_at = set(keep), [], 0, 0, None
    for m in _G_TOKEN.finditer(svg):
        tag = m.group(0)
        if tag.startswith("</"):
            depth -= 1
            if drop_at is not None and depth == drop_at:
                last, drop_at = m.end(), None
            continue
        # ★ **자기 닫는 `<g …/>` 는 깊이를 안 올린다** — 여는 태그로 세면 짝이 영영 안 와서
        #   그 뒤가 통째로 잘려 나간다(첫 판이 그렇게 틀렸고 회귀가 잡았다: 안 바뀐 그룹까지
        #   «바뀜» 으로 나왔다). 그릴 것이 없는 그룹이라 실제 삽화에도 흔하다.
        selfclose = tag.rstrip().endswith("/>")
        gid = _attr(tag, "id")
        if drop_at is None and gid and gid not in keep:
            out.append(svg[last:m.start()])
            if selfclose:
                last = m.end()
            else:
                drop_at = depth
        if not selfclose:
            depth += 1
    out.append(svg[last:])
    return "".join(out)


def _iter_diagrams(ch):
    # 이론·유도가 없는 장(모의고사·문제 모음 ch90~92 꼴)도 건너뛰고 나머지 삽화를 잰다 — KeyError 로 게이트가 죽었다(2026-11-21 수치해석).
    seen_stage = set()
    for s in (ch.get("theory") or {}).get("sections") or []:
        for dg in s.get("diagrams") or []:
            if isinstance(dg, dict) and dg.get("id"):
                seen_stage.add(str(dg["id"]))
            yield dg
        for dg in s.get("stageAssets") or []:
            if isinstance(dg, dict) and dg.get("svg"):
                if dg.get("id"):
                    seen_stage.add(str(dg["id"]))
                yield dg
    sa = ch.get("stageAssets")
    sa_items = sa.values() if isinstance(sa, dict) else (sa if isinstance(sa, list) else [])
    for a in sa_items:
        if not isinstance(a, dict):
            continue
        dg = a if a.get("svg") else (a.get("diagram") if isinstance(a.get("diagram"), dict) and a["diagram"].get("svg") else None)
        if dg and str(dg.get("id") or "") not in seen_stage:
            if dg.get("id"):
                seen_stage.add(str(dg["id"]))
            yield dg
    for f in (ch.get("derivation") or {}).get("formulas") or []:
        for dg in f.get("diagrams") or []:
            yield dg
        fig = f.get("figure")
        if str(ch.get("schemaVersion") or "") == "2.6" and isinstance(fig, dict) and fig.get("svg"):
            # show 단계가 없는 정적 유도 도판은 slide_step_figures 를 안 타므로 v2.6 정본에서 포함한다.
            named = {t for st in (f.get("derivationSteps") or [])
                     if isinstance(st, dict) for t in (st.get("show") or [])}
            if not named:
                yield fig
    # 정답을 먼저 보이지 않게 별도 배열에 둔 그림도 SVG 규격·글자 크기 검사를 받아야 한다.
    # 연습의 solutionDiagrams 가 빠져 응고 ch11 p13 모어원의 글자-축 교차가 빌드를 통과했다(2026-10-10).
    for item in (ch.get("practice") or []) + (ch.get("problems") or []):
        for key in ("diagrams", "solutionDiagrams"):
            for dg in item.get(key) or []:
                yield dg
    # 교재 문제 카드의 풀이 그림(2026-10-11 공수2 7.1 #16 「Graph」 문항)도 같은 규격 검사를 받는다.
    for item in (ch.get("textbookProblems") or {}).get("items") or []:
        for dg in item.get("solutionDiagrams") or []:
            yield dg

def _iter_answer_diagrams(ch):
    """Yield diagrams together with values inserted at runtime into answer slots."""
    for p in ch.get("practice") or []:
        slots = []
        for blank in p.get("blanks") or []:
            if blank.get("figureSlot"):
                slots.append({
                    "slot": blank["figureSlot"],
                    "value": _plain_math_text(blank.get("figureAnswer") or blank.get("answer", "")),
                })
        if slots:
            for dg in p.get("diagrams") or []:
                yield dg, slots
    for q in ch.get("problems") or []:
        slots = q.get("figureSlots") or []
        if slots:
            for dg in q.get("diagrams") or []:
                yield dg, slots

def answer_slot_reference_issues(ch):
    """선언된 답 슬롯 id가 그 문항의 삽화 SVG에 실제로 있는지 본다. 순수 함수 — 테스트가 직접 부른다.

    열린 날 2026-07-29 — `_svg_with_answer_slots()` 는 **id가 없으면 조용히 아무것도 안 한다.**
    그리고 호출부는 `if expanded != svg:` 로 감싸여 있어, 치환이 하나도 안 되면
    **답 변형 검사 자체를 통째로 건너뛴다.** 실패가 실패로 보이지 않는 구조였다.

    실측 피해: ch01 `q01·q04·q09` 의 슬롯이 선언만 된 채 SVG에 없었고, 값까지 문제를 개작하기
    전 것이 남아 있었다(q01 `2.40×10³ N` ← 실제 `2.45×10³ N`, q04·q09는 아예 무관한 값).
    **id만 고쳤다면 틀린 답 3개가 그대로 화면에 나갔을 것이다.** 값이 틀린 것은 사람이 봐야 알지만,
    **슬롯이 죽어 있다는 것은 기계가 볼 수 있다** — 그래서 여기서 막는다.
    """
    out = []

    def check(owner_id, slot_ids, diagrams):
        svgs = " ".join((dg.get("svg") or "") for dg in diagrams or [])
        for slot_id in slot_ids:
            if not slot_id:
                out.append(str(owner_id) + ": 답 슬롯 선언에 slot id가 비어 있다")
                continue
            if ("id='" + slot_id + "'") not in svgs and ('id="' + slot_id + '"') not in svgs:
                out.append(str(owner_id) + ": 선언된 답 슬롯 " + repr(slot_id)
                           + " 이 삽화 SVG에 없다 — 치환이 조용히 건너뛰어져 '?'가 그대로 남는다")

    for q in ch.get("problems") or []:
        slots = q.get("figureSlots") or []
        if slots:
            check(q.get("id"), [s.get("slot") for s in slots], q.get("diagrams"))
    for p in ch.get("practice") or []:
        slot_ids = [b.get("figureSlot") for b in p.get("blanks") or [] if b.get("figureSlot")]
        if slot_ids:
            check(p.get("id"), slot_ids, p.get("diagrams"))
    return out


def _svg_with_answer_slots(svg, slots):
    result = svg
    for slot in slots:
        slot_id = slot.get("slot")
        if not slot_id:
            continue
        pattern = re.compile(
            r"(<(?P<tag>tspan|text)\b(?=[^>]*\bid=(?:'" + re.escape(slot_id)
            + r"'|\"" + re.escape(slot_id) + r"\"))[^>]*>).*?(</(?P=tag)>)",
            re.S,
        )
        result = pattern.sub(
            lambda match: match.group(1) + html.escape(str(slot.get("value", ""))) + match.group(3),
            result,
        )
    return result


# ── 원기둥 양 끝면이 둘 다 온 실선 타원 — 숨은선 규약(열린 날 2026-12-04) ──────────────────────────────
# 실루엣 끝점이 타원 축 끝에 닿았다고 보는 여유 — 반지름의 비율과 바닥값(사용자 좌표, 고른 값: 생성기 반올림 0.1 과 선 굵기 2 를 넘게).
CYL_END_TOL_FRAC, CYL_END_TOL_MIN = 0.12, 3.0
# 두 끝면을 같은 원기둥의 것으로 보는 문턱 — 축에 수직인 반지름 차 12 % 안 · 끝면이 눌린 쪽(축 방향 반지름 ≤ 0.8 × 수직 반지름).
#   0.8 은 고른 값: 정면으로 본 원(1.0)은 끝면이 아니라 단면이라 뺀다.
CYL_END_R_TOL, CYL_END_FLAT_MAX = 0.12, 0.8


def _cyl_dashed(svg, pos, attrs):
    dash = _effective(svg, pos, attrs, "stroke-dasharray", "") or ""
    cls = (_attr(attrs, "class", "") or "") + " " + (_inherited_attr(svg, pos, "class") or "")
    return (dash.strip() not in ("", "none")) or "hidden-edge" in cls


def _cyl_point_in_poly(x, y, pts):
    inside = False
    for i in range(len(pts)):
        (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % len(pts)]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def _cyl_ellipses_and_lines(svg):
    """(온 실선 타원 [(cx, cy, rx, ry, 소스 위치)], 곧은 선분 [(x1, y1, x2, y2)], 불투명 채움 [(소스 위치, 안에 있나 함수)]).

    변환은 이동 · 배율만 받는다(회전이면 그 요소를 뺀다). 채움은 뒤 끝면이 몸통 채움에 덮여 반만 보이는지 재는 데 쓴다.
    """
    svg = _drawable(svg)
    ellipses, lines, fills = [], [], []

    def mapped(pos, attrs):
        mat = _element_matrix(svg, pos, attrs)
        if mat is None:
            return None, True
        if abs(float(mat.b)) > 1e-6 or abs(float(mat.c)) > 1e-6:
            return mat, False                     # 회전 · 기울임 — 이 자는 가로 · 세로 축만 본다
        return mat, True

    def pt(mat, x, y):
        if mat is None:
            return x, y
        q = mat.point_in_matrix_space((x, y))
        return float(q.x), float(q.y)

    def scale(mat):
        return (1.0, 1.0) if mat is None else (abs(float(mat.a)), abs(float(mat.d)))

    def add_fill(pos, a, test):
        if _effective(svg, pos, a, "fill", "black") in (None, "none", "transparent"):
            return
        try:
            if float(_effective(svg, pos, a, "fill-opacity", "1")) < 0.9 or float(_attr(a, "opacity", "1")) < 0.9:
                return
        except ValueError:
            return
        fills.append((pos, test))

    for m in re.finditer(r"<(ellipse|line|rect|polyline|polygon|path)\b([^>]*?)/?>", svg):
        tag, a = m.group(1), m.group(2)
        mat, ok = mapped(m.start(), a)
        if not ok:
            continue
        sx, sy = scale(mat)
        stroked = _effective(svg, m.start(), a, "stroke") not in (None, "none")
        try:
            if tag == "ellipse":
                cx, cy = pt(mat, float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0")))
                rx, ry = float(_attr(a, "rx", "0")) * sx, float(_attr(a, "ry", "0")) * sy
                if rx > 0 and ry > 0:
                    add_fill(m.start(), a, lambda x, y, c=(cx, cy, rx, ry):
                             ((x - c[0]) / c[2]) ** 2 + ((y - c[1]) / c[3]) ** 2 < 1)
                    if stroked and not _cyl_dashed(svg, m.start(), a):
                        ellipses.append((cx, cy, rx, ry, m.start()))
            elif tag == "ellipse":
                cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
                rx, ry = float(_attr(a, "rx", "0")), float(_attr(a, "ry", "0"))
                if rx > 0 and ry > 0:
                    ring = [(cx + rx * math.cos(2 * math.pi * k / 24), cy + ry * math.sin(2 * math.pi * k / 24))
                            for k in range(25)]
                    edges = [(p[0], p[1], q[0], q[1]) for p, q in zip(ring, ring[1:])]
                    if fill != "none":
                        filled.append(("poly", edges))
                    if stroke != "none":
                        strokes.extend((e, width / 2.0, fill != "none") for e in edges)
            elif tag == "line":
                if stroked:
                    x1, y1 = pt(mat, float(_attr(a, "x1", "0")), float(_attr(a, "y1", "0")))
                    x2, y2 = pt(mat, float(_attr(a, "x2", "0")), float(_attr(a, "y2", "0")))
                    lines.append((x1, y1, x2, y2))
            elif tag == "rect":
                x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
                w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
                c = [pt(mat, x, y), pt(mat, x + w, y), pt(mat, x + w, y + h), pt(mat, x, y + h)]
                add_fill(m.start(), a, lambda px, py, c=c: _cyl_point_in_poly(px, py, c))
                if stroked:
                    lines.extend((c[i][0], c[i][1], c[(i + 1) % 4][0], c[(i + 1) % 4][1]) for i in range(4))
            elif tag in ("polyline", "polygon"):
                nums = [float(v) for v in re.findall(r"-?[\d.]+(?:e-?\d+)?", _attr(a, "points", ""))]
                ps = [pt(mat, nums[i], nums[i + 1]) for i in range(0, len(nums) - 1, 2)]
                if tag == "polygon" and len(ps) >= 3:
                    add_fill(m.start(), a, lambda px, py, c=list(ps): _cyl_point_in_poly(px, py, c))
                    ps.append(ps[0])
                if stroked:
                    lines.extend((ps[i][0], ps[i][1], ps[i + 1][0], ps[i + 1][1]) for i in range(len(ps) - 1))
            else:
                dstr = _attr(a, "d")
                if not dstr:
                    continue
                poly = [pt(mat, sg[0], sg[1]) for sg in _path_polyline(dstr)]
                if len(poly) >= 3:
                    add_fill(m.start(), a, lambda px, py, c=poly: _cyl_point_in_poly(px, py, c))
                if not stroked:
                    continue
                arcs = {}
                for seg in _SvgPath(dstr).segments():
                    name = type(seg).__name__
                    if name in ("Line", "Close") and seg.start is not None and seg.end is not None:
                        p0, p1 = pt(mat, float(seg.start.x), float(seg.start.y)), pt(mat, float(seg.end.x), float(seg.end.y))
                        lines.append((p0[0], p0[1], p1[0], p1[1]))
                    elif name == "Arc":
                        key = (round(float(seg.center.x), 0), round(float(seg.center.y), 0),
                               round(float(seg.rx), 0), round(float(seg.ry), 0))
                        arcs[key] = arcs.get(key, 0.0) + abs(float(seg.sweep))
                if not _cyl_dashed(svg, m.start(), a):
                    for (cx, cy, rx, ry), sweep in arcs.items():
                        if sweep >= 2 * math.pi * 0.97:          # 호 몇 조각으로 한 바퀴를 다 그린 「온 타원」
                            cx, cy = pt(mat, cx, cy)
                            ellipses.append((cx, cy, rx * sx, ry * sy, m.start()))
        except (ValueError, TypeError, AttributeError, ZeroDivisionError):
            continue
    return ellipses, lines, fills


def _cyl_back_half_covered(e, toward, horiz, fills):
    """먼저 그린 끝면 타원 e 의 안쪽 반(다른 끝면 쪽 반 호)이 나중에 그린 불투명 채움에 80 % 이상 덮였나.

    표본: 안쪽 반 호의 가운데 70 %(접점 근처는 실루엣과 겹쳐 뺀다) 15점을 둘레에서 중심 쪽으로 1.5 들인 자리. 80 % 는 고른 값.
    """
    cx, cy, rx, ry, pos = e
    later = [t for p, t in fills if p > pos]
    if not later:
        return False
    n, hit = 15, 0
    for k in range(n):
        u = -0.35 * math.pi + 0.7 * math.pi * (k + 0.5) / n
        dx, dy = (toward * math.cos(u), math.sin(u)) if horiz else (math.sin(u), toward * math.cos(u))
        x, y = cx + (rx - 1.5) * dx, cy + (ry - 1.5) * dy
        if any(t(x, y) for t in later):
            hit += 1
    return hit >= 0.8 * n


def cylinder_both_ends_solid(svg):
    """[(앞 타원, 뒤 타원)] — 한 원기둥의 두 끝면이 **둘 다 화면에 온 실선 타원으로 보이는** 짝. 순수 함수.

    재는 것: 가로 축(중심 y 같음 · ry 같음 · rx ≤ 0.8 ry) 또는 세로 축(중심 x 같음 · rx 같음 · ry ≤ 0.8 rx)에 놓인 실선 타원
      (`<ellipse>` 또는 호 조각을 이어 한 바퀴를 다 그린 `<path>`) 두 개가, 각 타원의 축 끝 두 점(가로면 위 · 아래 끝)을
      서로 잇는 곧은 선분(실루엣) 두 줄로 이어졌는가. 파선(`stroke-dasharray`)이나 class `hidden-edge` 인 타원은 실선이 아니다.
      먼저 그린(뒤) 타원의 안쪽 반을 나중에 그린 불투명 몸통이 덮으면 화면에 반 호만 남으므로 통과(공용 iso-pipe 꼴).
    왜: 어떤 투영에서도 원기둥 끝면은 한쪽만 온 타원으로 보이고, 반대쪽은 보이는 반 호만 실선 · 가려진 반은 숨은선이다.
      사용자 2026-10-11 응고 ch12 「양쪽면이 어케 동시에 보이냐 하나는 안보이는게 점선이 있어야」 · 2026-12-04 응유 ch08
      fig-ch08-pipe-fbd 「어떻게 양쪽 둘 다 원형으로 단면이 보일 수가 있니」(재발 — 규격 · 자 어디에도 없었다).
    문턱: 끝점 여유 max(3, 0.12 × 반지름) · 반지름 차 12 % · 끝면 눌림 0.8 · 덮임 80 %(모듈 상수와 위 함수, 고른 값).
    못 보는 것: 비스듬한 축의 원기둥 · 회전 변환이 걸린 요소 · 베지어(C)로 그린 타원 · 실루엣이 곡선이거나 타원과 떨어진 그림 ·
      일부러 속을 보인 그림(절단 · 투시)인지의 판단 · 동심 타원(관 벽 두께 고리)은 같은 자리라 짝으로 안 센다.
    """
    ellipses, lines, fills = _cyl_ellipses_and_lines(svg)
    hits = []
    for i in range(len(ellipses)):
        for j in range(i + 1, len(ellipses)):
            e1, e2 = ellipses[i], ellipses[j]
            for horiz in (True, False):
                # 가로 축이면 (축 좌표, 수직 좌표, 축 방향 반지름, 수직 반지름) = (cx, cy, rx, ry)
                a1, b1, ra1, rb1 = (e1[0], e1[1], e1[2], e1[3]) if horiz else (e1[1], e1[0], e1[3], e1[2])
                a2, b2, ra2, rb2 = (e2[0], e2[1], e2[2], e2[3]) if horiz else (e2[1], e2[0], e2[3], e2[2])
                rb = max(rb1, rb2)
                if rb <= 0 or abs(rb1 - rb2) > CYL_END_R_TOL * rb:
                    continue
                if ra1 > CYL_END_FLAT_MAX * rb1 or ra2 > CYL_END_FLAT_MAX * rb2:
                    continue
                tol = max(CYL_END_TOL_MIN, CYL_END_TOL_FRAC * rb)
                if abs(b1 - b2) > tol or abs(a1 - a2) <= ra1 + ra2:
                    continue

                def near(u, v, r):
                    return abs(u[0] - v[0]) <= r + tol and abs(u[1] - v[1]) <= tol

                ok = 0
                for sign in (-1, 1):
                    p, q = (a1, b1 + sign * rb1), (a2, b2 + sign * rb2)
                    for x1, y1, x2, y2 in lines:
                        s = (x1, y1) if horiz else (y1, x1)
                        t = (x2, y2) if horiz else (y2, x2)
                        if (near(s, p, ra1) and near(t, q, ra2)) or (near(s, q, ra2) and near(t, p, ra1)):
                            ok += 1
                            break
                if ok != 2:
                    continue
                back, front = (e1, e2) if e1[4] < e2[4] else (e2, e1)
                toward = 1 if (front[0] if horiz else front[1]) > (back[0] if horiz else back[1]) else -1
                if _cyl_back_half_covered(back, toward, horiz, fills):
                    continue
                hits.append((front[:4], back[:4]))
    return hits


# ── 저장소 SVG 단일 공급기 (2026-12-04 G2C-CRIT-011 ①) ─────────────────────────────────────────────
# SVG 를 품은 파일 꼴의 **유일한 대장**. 자마다 순회 대상을 따로 열거해 교재풀이 그림 · 과제지 · 기호표가 「all checks passed」
#   밖에 있던 부류(G2C-002 3 · CRIT-008 ①)를 닫는다. 새 꼴이 생기면 `test_repo_svg_census_2026_12_04` 가 「대장에 없는 꼴」로 막는다.
#   꼴은 리포 기준 상대 경로의 정규식이고 과목 이름은 모른다(`[^/]+` 자리).
REPO_SVG_SOURCES = (
    (r"data/[^/]+/ch\d+\.json", "장 JSON — 본문 · 문풀 · 슬라이드 · 공식 그림"),
    (r"data/[^/]+/복습판/ch\d+\.json", "복습판 장 JSON"),
    (r"private/[^/]+/ch\d+\.textbook-figures-redraw\.json", "다시 그린 교재 그림"),
    (r"data/[^/]+/tables/symbols[^/]*\.json", "기호표 SVG"),
    (r"data/[^/]+/교재풀이/sol-ch\d+\.p\d+\.json", "교재풀이 「그려라」 풀이 그림"),
    (r"data/[^/]+/과제/[^/]+\.html", "과제 풀이 · 문제지 HTML"),
    (r"review-artifacts/.+\.html", "검수 산출물 HTML(git 밖 · 있으면 센다)"),
)
# SVG 를 품지만 자가 안 재는 꼴 — 사유와 함께. 여기 없는 꼴에서 <svg 가 나오면 census 가 실패한다.
REPO_SVG_EXEMPT = (
    (r"data/[^/]+/(복습판/)?(ch\d+\.)?retired[^/]*\.json", "은퇴 문항 보관 — 화면에 안 실린다"),
    (r"data/[^/]+/복습판/(?!교재풀이/)[^/]+/ch\d+(?:\.retired[^/]*)?\.json", "복습판 하위 구판·대체교재 보관본 — 빌드가 안 읽고 화면에 안 실린다"),
    (r"data/[^/]+/교재풀이/(보관/)?retired[^/]*\.json", "은퇴 풀이 보관 — 화면에 안 실린다"),
    (r"data/[^/]+/ch\d+\.(textbook-basis|validation)\.json", "근거 · 검산 기록 — 원문 대조용 메타, 화면에 안 실린다"),
    (r"data/[^/]+/motion-specs-\d+\.json", "동작 사양 초안 — 빌드가 장 JSON 의 motion 선언을 펴서 잰다"),
    (r"data/[^/]+/과제/보관/.*\.html", "지난 학기 과제 · 문제지 보관본 — 화면·현행 배포 대상이 아니다"),
    (r"data/[^/]+/lab/[^/]+\.html", "회로 실험실 — JS 가 그때 그린다(경로 규칙 tools.md 「대화형 도구」)"),
    (r"site/template/[^/]+\.html", "뷰어 · 표 템플릿 — 아이콘 · JS 가 그리는 선도, 뷰어 검사(checks_tests/viewer)가 본다"),
    (r"docs/.+\.(html|json)", "문서 · 판정 표본 · 생성기 스냅샷 — 기록이지 발행물이 아니다(스냅샷은 generator_snapshot 이 잰다)"),
    (r"private/[^/]+/.+\.(html|svg)", "private 비교 · 정리 산출물 — 사람이 연다(웹 자료 원본 포함)"),
    (r"기계공학-3D-도감/.+\.html", "기계공학 3D 원리 도감 대화형 앱 — 전용 게이트(check_atlas · audit_dynamic_ui · verify --visual-proof)가 잰다"),
)
_SVG_BLOCK = re.compile(r"<svg(?=[\s>]|/>)(?:[^>]*?/>|[^>]*>.*?</svg>)", re.S)


def repo_svg_kind(rel):
    """리포 상대 경로 → ("source"|"exempt"|None, 사유). None 이면 대장에 없는 꼴이다."""
    rel = rel.replace("\\", "/")
    for table, kind in ((REPO_SVG_SOURCES, "source"), (REPO_SVG_EXEMPT, "exempt")):
        for pat, why in table:
            if re.fullmatch(pat, rel):
                return kind, why
    return None, ""


def _json_svg_strings(node, path=""):
    if isinstance(node, str):
        if "<svg" in node:
            yield path, node
    elif isinstance(node, dict):
        for k, v in node.items():
            yield from _json_svg_strings(v, path + "/" + str(k))
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from _json_svg_strings(v, path + "/" + str(i))


def iter_all_repo_svgs(root, rels=None):
    """저장소의 모든 SVG — (리포 상대 경로, 그 파일 안 자리, svg 문자열) 를 흘린다. 순회 대상은 `REPO_SVG_SOURCES` 하나뿐.

    재는 것: 대장 꼴에 맞는 파일(JSON 은 문자열 값마다 · HTML 은 본문)의 `<svg …</svg>` 덩어리.
    rels 를 주면 그 상대 경로들만(대장 꼴이 아니면 건너뛴다) — 주지 않으면 root 아래를 걷는다(.git · node_modules 제외).
    못 보는 것: 닫는 `</svg>` 가 없는 조각 · JS 가 그때 만드는 SVG(그 꼴은 `REPO_SVG_EXEMPT` 에 사유로 남는다)."""
    import json as _json
    if rels is None:
        rels = []
        for dp, dns, fns in os.walk(root):
            dns[:] = [d for d in dns if d not in (".git", ".bare", "node_modules", "__pycache__")]
            for fn in fns:
                if fn.endswith((".json", ".html")):
                    rels.append(os.path.relpath(os.path.join(dp, fn), root).replace(os.sep, "/"))
    for rel in sorted(rels):
        if repo_svg_kind(rel)[0] != "source":
            continue
        try:
            text = open(os.path.join(root, rel), encoding="utf-8").read()
        except (OSError, UnicodeDecodeError):
            continue
        if "<svg" not in text:
            continue
        if rel.endswith(".json"):
            try:
                strings = list(_json_svg_strings(_json.loads(text)))
            except ValueError:
                continue
        else:
            strings = [("", text)]
        for where, s in strings:
            for k, m in enumerate(_SVG_BLOCK.finditer(s)):
                yield rel, "%s#%d" % (where, k), m.group(0)


def resolve_textbook_redraw_path(path):
    """장 JSON(`data/<과목>/[복습판/]chNN.json`) 또는 직접 redraw 경로 → `private/<과목>/chNN.textbook-figures-redraw.json`."""
    ap = os.path.abspath(str(path))
    if ap.endswith(".textbook-figures-redraw.json"):
        return ap
    parent = os.path.dirname(ap)
    stem = os.path.splitext(os.path.basename(ap))[0]
    if os.path.basename(parent) == "복습판":
        subj_dir = os.path.dirname(parent)
        subject = os.path.basename(subj_dir)
        root = os.path.dirname(os.path.dirname(subj_dir))
    else:
        subject = os.path.basename(parent)
        root = os.path.dirname(os.path.dirname(parent))
    return os.path.join(root, "private", subject, stem + ".textbook-figures-redraw.json")


def load_textbook_redraw_figures(path, *, allow_public=False):
    """다시 그린 교재 문제 그림(`private/<과목>/chNN.textbook-figures-redraw.json`)을 삽화 검사·렌더 공용 꼴로 돌려준다.

    장 JSON 경로와 redraw JSON 직접 경로 둘 다 받는다(2026-12-07 통합 — `checks_content` · `lint_textbook_redraw` · `render_figure_review` 단일 공급원).
    """
    import json as _json
    ap = os.path.abspath(str(path))
    is_direct = ap.endswith(".textbook-figures-redraw.json")
    if not is_direct and not allow_public and os.environ.get("SITE_TRACK", "").strip().lower() == "public":
        return []
    rpath = resolve_textbook_redraw_path(ap)
    if not os.path.isfile(rpath):
        return []
    with open(rpath, encoding="utf-8") as fh:
        figs = _json.load(fh).get("figures") or {}
    return [
        dict({"id": "tb-" + str(pid), "svg": fig["svg"]},
             **({"numericLabels": fig["numericLabels"]} if fig.get("numericLabels") else {}))
        for pid, fig in figs.items() if isinstance(fig, dict) and fig.get("svg")
    ]


def audit_textbook_redraw_svg(fig_id, svg, *, numeric_labels=None):
    """다시 그린 교재 문제 SVG 한 장을 빌드 정본 규칙(기하·화살·치수·응력·회로·표식·첨자) 전부로 검사한다."""
    from .checks_svg_marks import (
        axis_box_offset_hits,
        diagram_open_end_hits,
        point_marker_label_gap_hits,
        vector_sum_closure_hits,
    )
    from .checks_svg_stress import (
        axial_reaction_offset_hits,
        cross_axis_head_hits,
        stress_arrow_hug_hits,
        stress_label_head_hits,
    )

    errors, warnings = [], []
    check_svg(fig_id, svg, errors, warnings, layout_strict=True, numeric_labels=numeric_labels,
              halo_gap_strict=True, clearance_strict=True)
    balance_issue(fig_id, svg, errors)
    check_figure_lint(fig_id, svg, errors, warnings, strict=True, geometry_strict=True)
    for _txt, (_mx, _my), _gap in point_marker_label_gap_hits(svg):
        errors.append("%s: [layout M1] 글자 %r 가 점 표식(%.0f,%.0f) 테두리와 %.1fpx — 3px 이상 띄울 것"
                      % (fig_id, _txt, _mx, _my, _gap))
    for _axis, _k, _centre, _off in axis_box_offset_hits(svg):
        errors.append("%s: [layout M2] %s 축 %.1f 에 꿰인 상자 가운데가 %.1f (%+.1fpx) — 축에 맞출 것"
                      % (fig_id, _axis, _k, _centre, _off))
    for _col, _s, _e, _by in diagram_open_end_hits(svg):
        errors.append("%s: [diagram-open-end] 선도 선(%s)의 양 끝이 0 기준선 y=%g 에 안 닿는다 — 시작 (%g,%g) · 끝 (%g,%g)"
                      % (fig_id, _col, _by, _s[0], _s[1], _e[0], _e[1]))
    for _t0, _h1, _ct, _ch in vector_sum_closure_hits(svg):
        errors.append("%s: [vector-sum-closure] 이은 두 화살의 합 화살이 삼각형을 안 닫는다 — (%g,%g)→(%g,%g) vs (%g,%g)→(%g,%g)"
                      % (fig_id, _t0[0], _t0[1], _h1[0], _h1[1], _ct[0], _ct[1], _ch[0], _ch[1]))
    vb = _attr(svg[svg.find("<svg"):svg.find(">") + 1], "viewBox") if "<svg" in svg else None
    try:
        view_w = float(vb.split()[2]) if vb else VIEWER_FIGURE_WIDTH
    except (ValueError, IndexError):
        view_w = VIEWER_FIGURE_WIDTH
    errors.extend(miter_spike_issues(fig_id, view_w, svg))
    errors.extend(arrowhead_axis_issues(fig_id, svg))
    errors.extend(iso_vertex_gap_issues(fig_id, svg))
    errors.extend(dim_ext_support_issues(fig_id, svg))
    for _gap, _tip in stress_arrow_hug_hits(svg):
        errors.append("%s: [응력 화살] 끝점(%.0f,%.0f) 화살이 도형 변에 %s (간격 %+.1f)"
                      % (fig_id, _tip[0], _tip[1], "얹혔다" if _gap > -3.0 else "안쪽으로 붙었다", _gap))
    for _s, _d, _fs in stress_label_head_hits(svg):
        errors.append("%s: [응력 이름표] %r 가 자기 화살 끝에서 %.0fpx(%.1fem)" % (fig_id, _s, _d, _d / _fs))
    for _s, _end in cross_axis_head_hits(svg):
        errors.append("%s: [응력 평면 축] %r 축 끝(%.0f,%.0f)에 화살촉이 없다" % (fig_id, _s, _end[0], _end[1]))
    for _s, _y, _ly in axial_reaction_offset_hits(svg):
        errors.append("%s: [축하중 반력] %r 축선 y=%.0f 가 하중 작용선 y=%.0f 와 다르다" % (fig_id, _s, _y, _ly))
    errors.extend(centerline_style_issues(fig_id, svg))
    errors.extend(centerline_symmetry_issues(fig_id, svg))
    errors.extend(arrowhead_seam_issues(fig_id, svg))
    errors.extend(axis_name_gap_issues(fig_id, svg))
    errors.extend(battery_plate_gap_issues(fig_id, svg))
    errors.extend(circuit_part_ratio_issues(fig_id, svg))
    errors.extend(boundary_dashed_issues(fig_id, svg))
    errors.extend(leader_line_issues(fig_id, svg))
    errors.extend(axis_arrow_issues(fig_id, svg))
    errors.extend(figure_subtext_scale_hits(fig_id, svg))
    errors.extend(flat_subscript_hits(fig_id, svg))
    errors.extend(digit_subscript_ratio_hits(fig_id, svg))
    warnings.extend(dim_ext_reach_issues(fig_id, svg))
    warnings.extend(vector_label_issues(fig_id, svg))
    warnings.extend(arrowhead_under_shaft_issues(fig_id, svg))
    return errors, warnings


# 가짜 지시선 판정 문턱(2026-12-07 SYS-20261207-SVG-FAKE-LEADER-ANGLE):
#   `<text>` bbox 에서 16px(약 1글자 폭) 이내에서 출발해 비축평행(대각선)으로 뻗는 무촉 `class='guide'` 파선·직선은
#   보조선이 아니라 화살촉 없는 가짜 지시선이다. 14px 미만 짧은 눈금·축평행 보조선(Δx/Δy ≤ 2px)은 제외한다.
DISGUISED_LEADER_TEXT_DIST = 16.0   # 라벨 bbox ↔ 끝점 최대 거리(약 1글자 폭, 고른 값)
DISGUISED_LEADER_MIN_LEN = 14.0     # 짧은 틱·교차 표식 제외 하한(고른 값)
DISGUISED_LEADER_AXIS_TOL = 2.0     # 수평·수직 보조선 허용 오차(px, 고른 값)
_DISGUISED_GUIDE_LINE_RE = re.compile(r"<line\b([^>]*)/?>")
_DISGUISED_GUIDE_PATH_RE = re.compile(r"<path\b([^>]*)/?>")
_DISGUISED_SIMPLE_SEG_RE = re.compile(
    r"^\s*M\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)\s*L\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)\s*$"
)
_DISGUISED_ATTR_RE = re.compile(r"""(\w[\w-]*)\s*=\s*(?:'([^']*)'|"([^"]*)")""")


def _pt_bbox_dist(px, py, bb):
    x0, y0, x1, y1 = bb
    dx = max(x0 - px, 0.0, px - x1)
    dy = max(y0 - py, 0.0, py - y1)
    return math.hypot(dx, dy)


def disguised_leader_issues(fig_id, svg):
    """`<text>` bbox 16px 이내에서 출발하는 비축평행 무촉 `class='guide'` 및 무태그 가짜 지시선을 검출한다.

    열린 날 2026-12-07 (SYS-20261207-SVG-FAKE-LEADER-ANGLE) · 2026-12-25 확장:
    `if 'guide' not in svg:` 우회를 철폐해 `dim`/`leader`/`callout`/`axis`/`hidden-edge`·화살표·해칭·기하 외곽선·
    3D 좌표축이 아닌 무태그 대각선 `<line>` 이 `<text>` bbox 16px 이내에서 출발하면 즉시 차단한다.
    """
    if not svg:
        return []
    svg_d = _drawable(svg)
    text_items = _svg_texts(svg_d)
    texts = [_text_bbox(t) for t in text_items]
    if not texts:
        return []
    excl_spans = _tagged_group_spans(svg_d, ("dim", "leader", "callout", "axis"))
    heads = []
    for m in _DISGUISED_GUIDE_PATH_RE.finditer(svg_d):
        a = {am.group(1): (am.group(2) if am.group(2) is not None else am.group(3))
             for am in _DISGUISED_ATTR_RE.finditer(m.group(1))}
        d = a.get("d", "")
        fill = (a.get("fill") or "").strip().lower()
        if fill not in ("", "none", "transparent"):
            pts = [(float(x), float(y)) for x, y in re.findall(r"(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)", d)]
            if 3 <= len(pts) <= 5:
                xs = [p[0] for p in pts]
                ys = [p[1] for p in pts]
                if max(xs) - min(xs) <= 22.0 and max(ys) - min(ys) <= 22.0:
                    heads.append((sum(xs) / len(xs), sum(ys) / len(ys)))
    circles = []
    for m in re.finditer(r"<circle\b([^>]*?)/?>", svg_d):
        ca = m.group(1)
        try:
            circles.append((float(_attr(ca, "cx", "0")), float(_attr(ca, "cy", "0")),
                            float(_attr(ca, "r", "0"))))
        except ValueError:
            continue
    all_lines = []
    for m in _DISGUISED_GUIDE_LINE_RE.finditer(svg_d):
        a = {am.group(1): (am.group(2) if am.group(2) is not None else am.group(3))
             for am in _DISGUISED_ATTR_RE.finditer(m.group(1))}
        try:
            all_lines.append((m.start(), a, float(a["x1"]), float(a["y1"]),
                              float(a["x2"]), float(a["y2"]), False))
        except (KeyError, ValueError):
            continue
    for m in _DISGUISED_GUIDE_PATH_RE.finditer(svg_d):
        a = {am.group(1): (am.group(2) if am.group(2) is not None else am.group(3))
             for am in _DISGUISED_ATTR_RE.finditer(m.group(1))}
        cls = (a.get("class") or "").split()
        if "guide" in cls and not (a.get("marker-end") or a.get("marker-start")):
            sm = _DISGUISED_SIMPLE_SEG_RE.match(a.get("d", ""))
            if sm:
                all_lines.append((m.start(), a, float(sm.group(1)), float(sm.group(2)),
                                  float(sm.group(3)), float(sm.group(4)), True))
    # 3D 사투상 좌표축 판별: 수평선과 수직선이 만나는 원점을 지나는 x/y/z 축은 지시선이 아니다.
    h_lines = [(x1, y1, x2, y2) for _, _, x1, y1, x2, y2, _ in all_lines
               if abs(y2 - y1) <= 2.0 and abs(x2 - x1) >= 40.0]
    v_lines = [(x1, y1, x2, y2) for _, _, x1, y1, x2, y2, _ in all_lines
               if abs(x2 - x1) <= 2.0 and abs(y2 - y1) >= 40.0]
    origins_3d = []
    for hx1, hy1, hx2, hy2 in h_lines:
        for vx1, vy1, vx2, vy2 in v_lines:
            if (min(hx1, hx2) - 2.0 <= vx1 <= max(hx1, hx2) + 2.0
                    and min(vy1, vy2) - 2.0 <= hy1 <= max(vy1, vy2) + 2.0):
                origins_3d.append((vx1, hy1))
    short_diag_count = sum(
        1 for _, _, ax1, ay1, ax2, ay2, _ in all_lines
        if abs(ax2 - ax1) > DISGUISED_LEADER_AXIS_TOL
        and abs(ay2 - ay1) > DISGUISED_LEADER_AXIS_TOL
        and math.hypot(ax2 - ax1, ay2 - ay1) <= 30.0
    )
    out = []
    for idx, (pos, a, x1, y1, x2, y2, is_guide_path) in enumerate(all_lines):
        if any(s <= pos < e for s, e, _ in excl_spans):
            continue
        cls = (a.get("class") or "").split()
        if any(c in ("dim", "leader", "callout", "axis", "hidden-edge") for c in cls):
            continue
        if a.get("marker-end") or a.get("marker-start"):
            continue
        if abs(x2 - x1) <= DISGUISED_LEADER_AXIS_TOL or abs(y2 - y1) <= DISGUISED_LEADER_AXIS_TOL:
            continue
        length = math.hypot(x2 - x1, y2 - y1)
        if length < DISGUISED_LEADER_MIN_LEN:
            continue
        if any(math.hypot(hx - x1, hy - y1) <= 10.0 or math.hypot(hx - x2, hy - y2) <= 10.0 for hx, hy in heads):
            continue
        d1 = min(_pt_bbox_dist(x1, y1, bb) for bb in texts)
        d2 = min(_pt_bbox_dist(x2, y2, bb) for bb in texts)
        if not (min(d1, d2) <= DISGUISED_LEADER_TEXT_DIST and max(d1, d2) > 4.0):
            continue
        is_guide = ("guide" in cls) or is_guide_path
        if is_guide:
            out.append(
                "%s: [가짜 지시선] 비축평행 무촉 class='guide' 선 (%.1f,%.1f)→(%.1f,%.1f) 가 라벨 %.1fpx 근처에서 출발 — "
                "정식 실선+닫힌 화살촉(class='leader')으로 교체할 것"
                % (fig_id, x1, y1, x2, y2, min(d1, d2))
            )
            continue
        # 무태그 대각선 <line>: 기하 외곽선·해칭·X표식·결합선·방향장·3D좌표축을 걸러내고 가짜 지시선만 차단한다.
        try:
            sw = float(a.get("stroke-width") or _inherited_attr(svg_d, pos, "stroke-width") or 1.5)
        except ValueError:
            sw = 1.5
        if sw > 1.8:
            continue
        ang = math.atan2(y2 - y1, x2 - x1) % math.pi
        par = sum(1 for j, (_, _, ax1, ay1, ax2, ay2, _) in enumerate(all_lines)
                  if j != idx and abs((math.atan2(ay2 - ay1, ax2 - ax1) % math.pi) - ang) < 0.04)
        if par >= 2:
            continue
        c1 = any(j != idx and (_distance((x1, y1), (ax1, ay1)) <= 2.5 or _distance((x1, y1), (ax2, ay2)) <= 2.5)
                 for j, (_, _, ax1, ay1, ax2, ay2, _) in enumerate(all_lines))
        c2 = any(j != idx and (_distance((x2, y2), (ax1, ay1)) <= 2.5 or _distance((x2, y2), (ax2, ay2)) <= 2.5)
                 for j, (_, _, ax1, ay1, ax2, ay2, _) in enumerate(all_lines))
        if c1 or c2:
            continue
        mx, my = (x1 + x2) / 2.0, (y1 + y2) / 2.0
        if any(j != idx and _distance((mx, my), ((ax1 + ax2) / 2.0, (ay1 + ay2) / 2.0)) <= 2.0
               for j, (_, _, ax1, ay1, ax2, ay2, _) in enumerate(all_lines)):
            continue
        on_c1 = any(_distance((x1, y1), (cx, cy)) <= r + 3.0 for cx, cy, r in circles)
        on_c2 = any(_distance((x2, y2), (cx, cy)) <= r + 3.0 for cx, cy, r in circles)
        if on_c1 and on_c2:
            continue
        if length <= 30.0 and short_diag_count >= 6:
            continue
        # 3D 원점을 지나는 x/y/z 좌표축 제외
        if any(_point_seg_distance(ox, oy, (x1, y1, x2, y2)) <= 4.0 for ox, oy in origins_3d):
            near_txt = min(text_items, key=lambda t: min(_pt_bbox_dist(x1, y1, _text_bbox(t)),
                                                         _pt_bbox_dist(x2, y2, _text_bbox(t))))
            if near_txt["s"].strip().lower() in ("x", "y", "z", "x축", "y축", "z축"):
                continue
        out.append(
            "%s: [무태그 가짜 지시선 — svg_tbfig.region_label/outline_label(ㅡ/ 어깨 위 글자) 사용 필수] "
            "대각선 (%.1f,%.1f)→(%.1f,%.1f) 가 라벨 %.1fpx 근처에서 출발"
            % (fig_id, x1, y1, x2, y2, min(d1, d2))
        )
    return out


# ── 6대 보편 제도·게슈탈트 게이트 (신설 2026-12-25) ─────────────────────────────────
_ANGLE_LABEL_RE = re.compile(r"[θαβγφ°]")
_INDIRECT_COLOR_PROSE_RE = re.compile(
    r"(회색|노란|파란|파랑|빨간|초록|주황|보라|검은|갈색|황갈색)\s*"
    r"(실선|점선|파선|선|윗면|아랫면|면|영역|화살표)[은이가의]"
)


def cylinder_flat_end_issues(fig_id, svg):
    """원기둥 한쪽 끝에만 `<ellipse>` 를 얹고 반대쪽 끝을 일자 직선으로 둔 반쪽 원기둥을 차단한다.

    재는 것: 테두리가 있는 `<ellipse>`(납작 비 ≤ 0.85)에 폭/높이 `2*r` 로 맞닿은 `<rect>` 또는 평행 측선 한 쌍이
      반대쪽 끝에서 평평한 직선으로 닫히면서 대응하는 `<ellipse>` 나 반타원 호(`<path d='... A rx ry ...'>`)가 없고
      다른 불투명 벽·다이에 가려지지도 않은 경우.
    """
    if not svg or "<ellipse" not in svg:
        return []
    svg_d = _drawable(svg)
    ellipses = []
    for m in re.finditer(r"<ellipse\b([^>]*?)/?>", svg_d):
        a = m.group(1)
        if _effective(svg_d, m.start(), a, "stroke") in (None, "none"):
            continue
        try:
            cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
            rx, ry = float(_attr(a, "rx", "0")), float(_attr(a, "ry", "0"))
        except ValueError:
            continue
        if min(rx, ry) >= 5.0:
            ellipses.append((cx, cy, rx, ry))
    if not ellipses:
        return []
    arcs = []
    for m in re.finditer(r"<path\b([^>]*?)/?>", svg_d):
        a = m.group(1)
        d = _attr(a, "d", "")
        if not d or ("A" not in d and "a" not in d):
            continue
        try:
            for seg in _SvgPath(d).segments():
                if type(seg).__name__ == "Arc":
                    arcs.append((float(seg.center.x), float(seg.center.y), float(seg.rx), float(seg.ry),
                                 float(seg.start.x), float(seg.start.y), float(seg.end.x), float(seg.end.y)))
        except Exception:
            continue
    rects = []
    opaque_rects = []
    for m in re.finditer(r"<rect\b([^>]*?)/?>", svg_d):
        a = m.group(1)
        try:
            x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
            w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        except ValueError:
            continue
        if w > 8.0 and h > 8.0:
            if _effective(svg_d, m.start(), a, "stroke") not in (None, "none"):
                rects.append((x, y, w, h, m.start()))
            if _effective(svg_d, m.start(), a, "fill", "none") not in (None, "none", "transparent"):
                opaque_rects.append((x, y, w, h, m.start()))
    lines = []
    for m in re.finditer(r"<line\b([^>]*?)/?>", svg_d):
        a = m.group(1)
        if _effective(svg_d, m.start(), a, "stroke") in (None, "none"):
            continue
        try:
            lines.append((float(_attr(a, "x1", "0")), float(_attr(a, "y1", "0")),
                          float(_attr(a, "x2", "0")), float(_attr(a, "y2", "0")), m.start()))
        except ValueError:
            continue
    wall_lines = list(lines)
    for m in re.finditer(r"<path\b([^>]*?)/?>", svg_d):
        a = m.group(1)
        if _effective(svg_d, m.start(), a, "stroke") in (None, "none"):
            continue
        d = _attr(a, "d", "")
        if not d:
            continue
        for x1, y1, x2, y2 in _path_polyline(d):
            if abs(x1 - x2) <= 2.0 or abs(y1 - y2) <= 2.0:
                wall_lines.append((x1, y1, x2, y2, m.start()))

    def has_end_curve(cx, cy, rx, ry, horiz):
        tol = max(4.0, 0.18 * max(rx, ry))
        for ecx, ecy, erx, ery in ellipses:
            if abs(ecx - cx) <= tol and abs(ecy - cy) <= tol and abs(erx - rx) <= tol and abs(ery - ry) <= tol:
                return True
        for acx, acy, arx, ary, sx, sy, ex, ey in arcs:
            if abs(acx - cx) <= tol and abs(acy - cy) <= tol:
                return True
            if not horiz:
                if (abs(sy - cy) <= tol and abs(ey - cy) <= tol
                        and abs(min(sx, ex) - (cx - rx)) <= tol and abs(max(sx, ex) - (cx + rx)) <= tol):
                    return True
            else:
                if (abs(sx - cx) <= tol and abs(ex - cx) <= tol
                        and abs(min(sy, ey) - (cy - ry)) <= tol and abs(max(sy, ey) - (cy + ry)) <= tol):
                    return True
        return False

    def end_covered_by_wall(x0, y0, x1, y1, my_pos, horiz):
        for rx0, ry0, rw, rh, rpos in opaque_rects:
            if rpos == my_pos:
                continue
            if horiz:
                if (rx0 - 3.0 <= x0 <= rx0 + rw + 3.0) and ry0 < y0 - 4.0 and (ry0 + rh) > y1 + 4.0:
                    return True
            else:
                if (ry0 - 3.0 <= y0 <= ry0 + rh + 3.0) and rx0 < x0 - 4.0 and (rx0 + rw) > x1 + 4.0:
                    return True
        # 고정벽 지지선(원기둥 끝보다 양쪽으로 6px 이상 긴 직교 선분)에 맞닿은 끝면도 자유 끝면이 아니다.
        for lx1, ly1, lx2, ly2, lpos in wall_lines:
            if lpos == my_pos:
                continue
            if horiz:
                if abs(lx1 - lx2) <= 2.0 and abs(lx1 - x0) <= 3.0:
                    if min(ly1, ly2) <= y0 - 6.0 and max(ly1, ly2) >= y1 + 6.0:
                        return True
            else:
                if abs(ly1 - ly2) <= 2.0 and abs(ly1 - y0) <= 3.0:
                    if min(lx1, lx2) <= x0 - 6.0 and max(lx1, lx2) >= x1 + 6.0:
                        return True
        return False

    out = []
    seen = set()
    for cx, cy, rx, ry in ellipses:
        if ry < 0.85 * rx:
            tol = max(3.0, 0.15 * rx)
            for x, y, w, h, rpos in rects:
                if abs(x - (cx - rx)) <= tol and abs(w - 2.0 * rx) <= 2.0 * tol and h >= max(10.0, 2.0 * ry):
                    y_opp = (y + h) if abs(y - cy) <= tol else (y if abs((y + h) - cy) <= tol else None)
                    if y_opp is None:
                        continue
                    key = ("v", round(cx, 1), round(y_opp, 1))
                    if key not in seen and not has_end_curve(cx, y_opp, rx, ry, False) and not end_covered_by_wall(x, y_opp, x + w, y_opp, rpos, False):
                        seen.add(key)
                        out.append(
                            "%s: [원기둥 반쪽 타원] 윗/아랫면 타원 (%.0f,%.0f) 반대쪽 끝 y=%.0f 가 평면 직선이다 — "
                            "반타원 호(A %g %g ...)로 투영 곡면을 닫을 것" % (fig_id, cx, cy, y_opp, rx, ry)
                        )
            # 평행 세로 측선 한 쌍 + 평평한 가로 바닥선 조합도 검출
            left_s = [ln for ln in lines if abs(ln[0] - ln[2]) <= 1.5 and abs(ln[0] - (cx - rx)) <= tol
                      and (abs(min(ln[1], ln[3]) - cy) <= tol or abs(max(ln[1], ln[3]) - cy) <= tol)]
            right_s = [ln for ln in lines if abs(ln[0] - ln[2]) <= 1.5 and abs(ln[0] - (cx + rx)) <= tol
                       and (abs(min(ln[1], ln[3]) - cy) <= tol or abs(max(ln[1], ln[3]) - cy) <= tol)]
            for ls in left_s:
                y_opp = max(ls[1], ls[3]) if abs(min(ls[1], ls[3]) - cy) <= tol else min(ls[1], ls[3])
                if abs(y_opp - cy) < max(10.0, 2.0 * ry):
                    continue
                if not any(abs((max(rs[1], rs[3]) if abs(min(rs[1], rs[3]) - cy) <= tol else min(rs[1], rs[3])) - y_opp) <= tol for rs in right_s):
                    continue
                has_flat = any(abs(ln[1] - ln[3]) <= 1.5 and abs(ln[1] - y_opp) <= tol
                               and abs(min(ln[0], ln[2]) - (cx - rx)) <= tol and abs(max(ln[0], ln[2]) - (cx + rx)) <= tol
                               for ln in lines)
                key = ("v", round(cx, 1), round(y_opp, 1))
                if has_flat and key not in seen and not has_end_curve(cx, y_opp, rx, ry, False) and not end_covered_by_wall(cx - rx, y_opp, cx + rx, y_opp, -1, False):
                    seen.add(key)
                    out.append(
                        "%s: [원기둥 반쪽 타원] 타원 (%.0f,%.0f) 반대쪽 끝 y=%.0f 가 평면 직선이다 — "
                        "반타원 호(A %g %g ...)로 투영 곡면을 닫을 것" % (fig_id, cx, cy, y_opp, rx, ry)
                    )
        if rx < 0.85 * ry:
            tol = max(3.0, 0.15 * ry)
            for x, y, w, h, rpos in rects:
                if abs(y - (cy - ry)) <= tol and abs(h - 2.0 * ry) <= 2.0 * tol and w >= max(10.0, 2.0 * rx):
                    x_opp = (x + w) if abs(x - cx) <= tol else (x if abs((x + w) - cx) <= tol else None)
                    if x_opp is None:
                        continue
                    key = ("h", round(x_opp, 1), round(cy, 1))
                    if key not in seen and not has_end_curve(x_opp, cy, rx, ry, True) and not end_covered_by_wall(x_opp, y, x_opp, y + h, rpos, True):
                        seen.add(key)
                        out.append(
                            "%s: [원기둥 반쪽 타원] 좌/우 끝 타원 (%.0f,%.0f) 반대쪽 끝 x=%.0f 가 평면 직선이다 — "
                            "반타원 호(A %g %g ...)로 투영 곡면을 닫을 것" % (fig_id, cx, cy, x_opp, rx, ry)
                        )
    return out


def arrow_ellipse_pierce_issues(fig_id, svg):
    """외부 하중 화살표 꼬리가 `<ellipse>` 윤곽선을 미세하게(0.5~4.5px) 파고든 결함을 차단한다.

    중심(cy ± 2.5px 이내)에서 정식 출발하거나 윤곽선 밖으로 깨끗이 이격(≥ 3px)된 화살표는 통과한다.
    """
    if not svg or "<ellipse" not in svg:
        return []
    svg_d = _drawable(svg)
    ellipses = []
    for m in re.finditer(r"<ellipse\b([^>]*?)/?>", svg_d):
        a = m.group(1)
        if _effective(svg_d, m.start(), a, "stroke") in (None, "none"):
            continue
        try:
            cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
            rx, ry = float(_attr(a, "rx", "0")), float(_attr(a, "ry", "0"))
        except ValueError:
            continue
        if rx > 1.0 and ry > 1.0:
            ellipses.append((cx, cy, rx, ry))
    if not ellipses:
        return []
    heads = []
    for m in re.finditer(r"<path\b([^>]*?)/?>", svg_d):
        a = m.group(1)
        d = _attr(a, "d", "")
        if not _is_triangle_path(d, True):
            continue
        nums = [float(v) for v in re.findall(r"-?(?:\d+(?:\.\d*)?|\.\d+)", d)]
        if len(nums) >= 6:
            pts = [(nums[0], nums[1]), (nums[2], nums[3]), (nums[4], nums[5])]
            if max(_distance(p, q) for p in pts for q in pts) <= 32.0:
                sides = sorted((_distance(pts[i], pts[(i + 1) % 3]), i) for i in range(3))
                i = sides[0][1]
                p1, p2 = pts[i], pts[(i + 1) % 3]
                heads.append(((p1[0] + p2[0]) / 2.0, (p1[1] + p2[1]) / 2.0))
    excl_spans = _tagged_group_spans(svg_d, ("dim", "leader", "callout"))
    shafts = []
    for m in re.finditer(r"<line\b([^>]*?)/?>", svg_d):
        if any(s <= m.start() < e for s, e, _ in excl_spans):
            continue
        a = m.group(1)
        try:
            p1 = (float(_attr(a, "x1", "0")), float(_attr(a, "y1", "0")))
            p2 = (float(_attr(a, "x2", "0")), float(_attr(a, "y2", "0")))
        except ValueError:
            continue
        h1 = any(_distance(p1, h) <= 3.5 for h in heads)
        h2 = any(_distance(p2, h) <= 3.5 for h in heads)
        if h2 or _attr(a, "marker-end"):
            shafts.append((p1, p2))
        elif h1 or _attr(a, "marker-start"):
            shafts.append((p2, p1))
    for m in re.finditer(r"<path\b([^>]*?)/?>", svg_d):
        if any(s <= m.start() < e for s, e, _ in excl_spans):
            continue
        a = m.group(1)
        d = _attr(a, "d", "")
        sm = _DISGUISED_SIMPLE_SEG_RE.match(d)
        if not sm:
            continue
        p1 = (float(sm.group(1)), float(sm.group(2)))
        p2 = (float(sm.group(3)), float(sm.group(4)))
        h1 = any(_distance(p1, h) <= 3.5 for h in heads)
        h2 = any(_distance(p2, h) <= 3.5 for h in heads)
        if h2 or _attr(a, "marker-end"):
            shafts.append((p1, p2))
        elif h1 or _attr(a, "marker-start"):
            shafts.append((p2, p1))
    out = []
    for tail, head in shafts:
        for cx, cy, rx, ry in ellipses:
            ut = ((tail[0] - cx) / rx) ** 2 + ((tail[1] - cy) / ry) ** 2
            uh = ((head[0] - cx) / rx) ** 2 + ((head[1] - cy) / ry) ** 2
            if ut < 1.0 and uh > 1.0:
                if _distance(tail, (cx, cy)) <= 2.5:
                    continue
                dx, dy = head[0] - tail[0], head[1] - tail[1]
                ox, oy = tail[0] - cx, tail[1] - cy
                A = (dx / rx) ** 2 + (dy / ry) ** 2
                B = 2.0 * (ox * dx / (rx ** 2) + oy * dy / (ry ** 2))
                C = ut - 1.0
                disc = B * B - 4.0 * A * C
                if A > 0.0 and disc >= 0.0:
                    t = (-B + math.sqrt(disc)) / (2.0 * A)
                    if 0.0 < t < 1.0:
                        depth = t * math.hypot(dx, dy)
                        if 0.5 <= depth <= 4.5:
                            out.append(
                                "%s: [하중 화살표 타원 관통] 화살표 꼬리 (%.1f,%.1f) 가 타원 (%.0f,%.0f) 윤곽선을 %.1fpx 파고들었다 — "
                                "윤곽선 밖으로 3px 이상 띄우거나 도심에서 출발할 것"
                                % (fig_id, tail[0], tail[1], cx, cy, depth)
                            )
    return out


def angle_arc_arrowhead_and_label_issues(fig_id, svg):
    """각도 기호(`θ, α, β, γ, φ, °`) 곁의 각도 측정 호(`<path d='... A ...'>`)에 접선 화살촉이 누락된 경우를 차단한다."""
    if not svg or ("A" not in svg and "a" not in svg):
        return []
    svg_d = _drawable(svg)
    texts = _svg_texts(svg_d)
    angle_texts = [(t, _text_bbox(t)) for t in texts if _ANGLE_LABEL_RE.search(t["s"])]
    if not angle_texts:
        return []
    heads = []
    for m in re.finditer(r"<path\b([^>]*?)/?>", svg_d):
        a = m.group(1)
        d = _attr(a, "d", "")
        if not _is_triangle_path(d, True):
            continue
        nums = [float(v) for v in re.findall(r"-?(?:\d+(?:\.\d*)?|\.\d+)", d)]
        if len(nums) >= 6:
            pts = [(nums[0], nums[1]), (nums[2], nums[3]), (nums[4], nums[5])]
            if max(_distance(p, q) for p in pts for q in pts) <= 28.0:
                heads.extend(pts)
                heads.append((sum(p[0] for p in pts) / 3.0, sum(p[1] for p in pts) / 3.0))
    for m in re.finditer(r"<polygon\b([^>]*?)/?>", svg_d):
        a = m.group(1)
        if _effective(svg_d, m.start(), a, "fill", "black") in (None, "none", "transparent"):
            continue
        nums = [float(v) for v in re.findall(r"-?(?:\d+(?:\.\d*)?|\.\d+)", _attr(a, "points", ""))]
        if len(nums) == 6:
            pts = [(nums[0], nums[1]), (nums[2], nums[3]), (nums[4], nums[5])]
            if max(_distance(p, q) for p in pts for q in pts) <= 28.0:
                heads.extend(pts)
                heads.append((sum(p[0] for p in pts) / 3.0, sum(p[1] for p in pts) / 3.0))
    out = []
    for m in re.finditer(r"<path\b([^>]*?)/?>", svg_d):
        a = m.group(1)
        d = _attr(a, "d", "")
        if not d or ("A" not in d and "a" not in d):
            continue
        if _effective(svg_d, m.start(), a, "fill", "black") not in (None, "none", "transparent"):
            continue
        if _attr(a, "marker-start") or _attr(a, "marker-end"):
            continue
        try:
            segs = [s for s in _SvgPath(d).segments() if type(s).__name__ != "Move"]
        except Exception:
            continue
        arc_segs = [s for s in segs if type(s).__name__ == "Arc"]
        other_segs = [s for s in segs if type(s).__name__ not in ("Arc", "Move")]
        if len(arc_segs) != 1 or other_segs:
            continue
        arc = arc_segs[0]
        sweep_deg = abs(math.degrees(float(arc.sweep)))
        if sweep_deg < 4.0 or sweep_deg >= 170.0:
            continue
        rx, ry = float(arc.rx), float(arc.ry)
        if rx < 6.0 or ry < 6.0 or abs(rx - ry) > max(4.0, 0.2 * max(rx, ry)):
            continue
        p0 = (float(arc.start.x), float(arc.start.y))
        p1 = (float(arc.end.x), float(arc.end.y))
        mid = arc.point(0.5)
        pm = (float(mid.x), float(mid.y))
        near_t = None
        for t, bb in angle_texts:
            dist = min(_pt_bbox_dist(px, py, bb) for px, py in (p0, pm, p1))
            if dist <= 40.0:
                near_t = (t["s"], dist)
                break
        if near_t is None:
            continue
        has_head = any(_distance(p0, h) <= 12.0 or _distance(p1, h) <= 12.0 for h in heads)
        if not has_head:
            out.append(
                "%s: [각도 호 화살촉 누락] 각도 기호 %r 곁 호(반지름 %.0f, %.0f°)에 접선 화살촉이 없다 — "
                "svg_arc_arrow 규격의 접선 화살촉을 부착할 것" % (fig_id, near_t[0], rx, sweep_deg)
            )
    return out


def multi_panel_gestalt_gap_issues(fig_id, svg):
    """구분선·패널 테두리 없는 좌우 2패널 비교 도판에서 패널 간 여백이 60px 미만인 게슈탈트 그룹핑 결함을 차단한다."""
    if not svg:
        return []
    svg_d = _drawable(svg)
    vb = _attr(svg[svg.find("<svg"):svg.find(">") + 1], "viewBox")
    if not vb:
        return []
    try:
        vx, vy, vw, vh = [float(v) for v in vb.split()]
    except ValueError:
        return []
    texts = _svg_texts(svg_d)
    if len(texts) < 4:
        return []
    cands = []
    for t in texts:
        bb = _text_bbox(t)
        cx = (bb[0] + bb[2]) / 2.0
        is_bold = str(t.get("weight") or "").lower() in ("600", "700", "bold")
        is_tag = bool(re.match(r"^\s*(\([ab]\)|[①②])", t["s"]))
        if (t["y"] - vy) <= 0.35 * vh and (is_bold or is_tag) and t["anchor"] == "middle":
            cands.append((t, bb, cx))
    pairs = []
    used = set()
    for i in range(len(cands)):
        if i in used:
            continue
        row = [cands[i]]
        for j in range(i + 1, len(cands)):
            if abs(cands[j][0]["y"] - cands[i][0]["y"]) <= 8.0:
                row.append(cands[j])
                used.add(j)
        if len(row) == 2:
            row.sort(key=lambda r: r[2])
            tL, bbL, cxL = row[0]
            tR, bbR, cxR = row[1]
            if (cxR - cxL) >= 0.32 * vw and cxL < vx + 0.42 * vw and cxR > vx + 0.58 * vw:
                pairs.append((row[0], row[1]))
    if not pairs:
        return []
    (tL, bbL, cxL), (tR, bbR, cxR) = pairs[0]
    header_y = max(bbL[3], bbR[3])
    mid_x = (cxL + cxR) / 2.0
    # 좌·우 패널이 각자 둘러싼 카드 상자(<rect>) 안에 들면 명시적 경계가 이미 존재한다.
    panel_cards = []
    for m in re.finditer(r"<rect\b([^>]*?)/?>", svg_d):
        a = m.group(1)
        try:
            rx, ry = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
            rw, rh = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        except ValueError:
            continue
        if rw >= 0.25 * vw and rh >= 0.35 * vh and rw <= 0.55 * vw:
            panel_cards.append((rx, ry, rx + rw, ry + rh))
    left_card = any(c[0] <= cxL <= c[2] and c[2] <= mid_x + 25.0 for c in panel_cards)
    right_card = any(c[0] <= cxR <= c[2] and c[0] >= mid_x - 25.0 for c in panel_cards)
    if left_card and right_card:
        return []
    # 중앙 명시적 수직 구분선이 있으면 통과(단, 오른쪽 그래프 y축과 x축이 직교하는 L축은 구분선 제외).
    segs = _svg_segments(svg_d)
    for x1, y1, x2, y2 in segs:
        if abs(x1 - x2) <= 2.0 and abs(y2 - y1) >= 0.42 * vh and (vx + 0.38 * vw <= x1 <= vx + 0.62 * vw):
            lo_y, hi_y = min(y1, y2), max(y1, y2)
            attached_h = any(
                abs(hy1 - hy2) <= 2.0 and abs(hx2 - hx1) >= 60.0
                and (abs(hy1 - hi_y) <= 4.0 or abs(hy1 - lo_y) <= 4.0)
                and min(hx1, hx2) - 4.0 <= x1 <= max(hx1, hx2) + 4.0
                for hx1, hy1, hx2, hy2 in segs
            )
            if not attached_h:
                return []
    # 중앙을 가로지르는 단일 통합 도형(2개 이상 횡단 선분)이면 2패널 비교도가 아니다.
    spanning_segs = [s for s in segs if min(s[0], s[2]) < mid_x - 30.0 and max(s[0], s[2]) > mid_x + 30.0
                     and max(s[1], s[3]) > header_y]
    if len(spanning_segs) >= 2:
        return []
    left_xs, right_xs = [], []
    left_geo, right_geo = [], []
    for x1, y1, x2, y2 in segs:
        if max(y1, y2) < header_y - 4.0:
            continue
        xlo, xhi = min(x1, x2), max(x1, x2)
        if xhi - xlo > 0.50 * vw or (xlo < mid_x - 8.0 and xhi > mid_x + 8.0):
            continue
        c = (xlo + xhi) / 2.0
        if c < mid_x:
            left_xs.extend([xlo, xhi])
            left_geo.append((xlo, min(y1, y2), xhi, max(y1, y2)))
        else:
            right_xs.extend([xlo, xhi])
            right_geo.append((xlo, min(y1, y2), xhi, max(y1, y2)))
    if not left_geo or not right_geo:
        return []
    for t in texts:
        if t is tL or t is tR:
            continue
        bb = _text_bbox(t)
        if bb[3] <= header_y:
            continue
        tcx = (bb[0] + bb[2]) / 2.0
        if t["anchor"] == "middle" and abs(tcx - (vx + vw / 2.0)) <= 24.0 and (bb[2] - bb[0]) >= 0.30 * vw:
            continue
        dL = min(math.hypot(max(g[0] - bb[2], 0.0, bb[0] - g[2]), max(g[1] - bb[3], 0.0, bb[1] - g[3]))
                 for g in left_geo)
        dR = min(math.hypot(max(g[0] - bb[2], 0.0, bb[0] - g[2]), max(g[1] - bb[3], 0.0, bb[1] - g[3]))
                 for g in right_geo)
        if dL < dR:
            left_xs.extend([bb[0], bb[2]])
        else:
            right_xs.extend([bb[0], bb[2]])
    gap = min(right_xs) - max(left_xs)
    if gap < 60.0:
        return [
            "%s: [다중 패널 게슈탈트 여백] 좌(%r) max_x=%.1f 와 우(%r) min_x=%.1f 간격 %.1fpx < 60px — "
            "패널 간 여백 60px 이상 또는 명시적 수직 구분선을 둘 것"
            % (fig_id, tL["s"], max(left_xs), tR["s"], min(right_xs), gap)
        ]
    return []


def indirect_color_prose_issues(fig_id, svg):
    """도판 바닥에 색깔 이름으로 대상을 간접 설명하는 줄글(`회색 실선이 …`, `노란 윗면의 …`)을 차단한다."""
    if not svg:
        return []
    out = []
    for t in _svg_texts(svg):
        m = _INDIRECT_COLOR_PROSE_RE.search(t["s"])
        if m:
            out.append(
                "%s: [색 이름 간접 해설문 금지] %r (일치: %r) — "
                "바닥 색깔 설명문 대신 1:1 근접 직접 라벨 또는 KS 지시선(svg_tbfig.region_label/outline_label ㅡ/)을 부착할 것"
                % (fig_id, t["s"][:36], m.group(0))
            )
    return out


# ── §1-1. L자 직교 좌표축(<line>+<line> · <path>) 화살촉 & 양의 끝 축 이름 정렬 ────────────────
# 무엇을 재나: 단일 `<path>`·두 `<line>`·두 단일 선분 `<path>` 로 그린 열린 L자 직교 좌표축
#   (가로 ≥ 120px · 세로 ≥ 90px · 원점 코너 ≤ 4px) 양쪽 양(+)의 끝(세로 위끝·가로 오른끝)의
#   닫힌 삼각 화살촉(또는 `<marker>`) 유무와, 축 중앙에 방치된 축 이름 정렬 위반을 잰다.
# 문턱과 근거: 닫힌 4면 사각 상자·U자 탱크·C자 실린더(맞은편 윗변 또는 오른변 존재)·점선·굵은
#   외형선(stroke-width > 2.3, 단 class='axis' 제외)은 좌표축이 아니므로 제외한다.
# 못 보는 것: 비직교(사선·3D 등각) 좌표축 · 길이 120×90px 미만의 아주 작은 미니 인셋 그래프.
L_AXIS_MIN_H_LEN = 120.0  # 좌표축 가로 최소 길이(px) — 소형 인셋 제외, 전 55장 축 실측 하한
L_AXIS_MIN_V_LEN = 90.0   # 좌표축 세로 최소 길이(px) — 소형 인셋 제외, 120×90px 기준선
L_AXIS_CORNER_TOL = 4.0   # L자 원점 코너 교차 허용 오차(px) — stroke-width 2px 반폭×2 여유
L_AXIS_MAX_SW = 2.3       # 좌표축 선 굵기 상한(px) — 2.5px+ 외형선·벽면과 구분
L_AXIS_HEAD_REACH = 16.0  # 축 양의 끝 화살촉 탐지 반경(px) — 표준 9~12px 화살촉 길이+여유

_AXIS_NAME_TERM_RE = re.compile(
    r"(?:온도|시간|변형률|응력|기공률|속도|압력|부피|비체적|거리|위치|주파수|각도|반지름|길이|"
    r"질량|하중|힘|전류|전압|엔트로피|엔탈피|농도|조성|함량|깊이|두께|주기|사이클|수량|비용|"
    r"수명|계수|강도|회전수|유량|수두|밀도|점도|자유에너지|분율|배율|전단각|log\s*E|[σετγ])"
)
_PURE_TICK_NUM_RE = re.compile(r"[-−+]?\d+(?:\.\d+)?(?:\s*[a-zA-Z%°/]+)?")


def _is_axis_name_candidate(text_str, has_axis_class=False):
    if has_axis_class:
        return True
    s = (text_str or "").strip()
    if not s or len(s) > 20:
        return False
    if re.search(r"[=≠≤≥≈—:]|다\s*$|요\s*$|음\s*$|단위\s+.*당", s):
        return False
    if _PURE_TICK_NUM_RE.fullmatch(s):
        return False
    if _AXIS_NAME_TERM_RE.search(s):
        return True
    if re.fullmatch(r"[A-Za-z](?:\s*\([^)]{1,12}\))?", s):
        return True
    return False


def _svg_arrowheads_oriented(svg_d):
    """채운 삼각 화살촉(`path`·`polygon`) → [(base, apex, ux, uy)]. 순수 함수."""
    heads = []
    for tag in ("path", "polygon"):
        for m in re.finditer(r"<" + tag + r"([^>]*?)/?>", svg_d):
            attrs = m.group(1)
            fill = (_effective(svg_d, m.start(), attrs, "fill", "none") or "none").strip().lower()
            if fill in ("", "none", "transparent"):
                continue
            pts = _triangle_points(tag, attrs)
            if not pts:
                continue
            mat = _element_matrix(svg_d, m.start(), attrs)
            pts = [_moved_point(mat, p) for p in pts]
            sides = [(_distance(pts[i], pts[(i + 1) % 3]), i) for i in range(3)]
            if max(s[0] for s in sides) > 36.0:
                continue
            bi = min(sides)[1]
            pA, pB, apex = pts[bi], pts[(bi + 1) % 3], pts[(bi + 2) % 3]
            base = (0.5 * (pA[0] + pB[0]), 0.5 * (pA[1] + pB[1]))
            length = math.hypot(apex[0] - base[0], apex[1] - base[1])
            if length < 1e-6:
                continue
            heads.append((base, apex, (apex[0] - base[0]) / length, (apex[1] - base[1]) / length))
    return heads


def detect_l_axes(svg):
    """단일 `<path>`·`<line>+<line>`·`<path>+<path>` 열린 L자 직교 좌표축 전부를 반환한다. 순수 함수."""
    if not svg:
        return []
    svg_d = _drawable(svg)
    v_segs, h_segs = [], []   # (coord, lo, hi, pos, has_pos_marker)
    solid_h, solid_v = [], []
    excl_spans = [(s, e) for s, e, _ in _tagged_group_spans(svg_d, ("dim", "measure", "leader", "callout"))]

    def in_excl(pos):
        return any(s <= pos < e for s, e in excl_spans)

    for m in re.finditer(r"<rect([^>]*?)/?>", svg_d):
        a = m.group(1)
        if _effective(svg_d, m.start(), a, "stroke") in (None, "none"):
            continue
        dash = (_effective(svg_d, m.start(), a, "stroke-dasharray", "") or "").strip().lower()
        if dash and dash != "none":
            continue
        try:
            x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
            w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        except ValueError:
            continue
        if w > 1.0 and h > 1.0:
            mat = _element_matrix(svg_d, m.start(), a)
            for sx1, sy1, sx2, sy2 in _moved(mat, ((x, y, x + w, y), (x, y + h, x + w, y + h))):
                if abs(sy1 - sy2) <= 1.0:
                    solid_h.append((0.5 * (sy1 + sy2), min(sx1, sx2), max(sx1, sx2)))
            for sx1, sy1, sx2, sy2 in _moved(mat, ((x, y, x, y + h), (x + w, y, x + w, y + h))):
                if abs(sx1 - sx2) <= 1.0:
                    solid_v.append((0.5 * (sx1 + sx2), min(sy1, sy2), max(sy1, sy2)))

    for m in re.finditer(r"<line([^>]*?)/?>", svg_d):
        a = m.group(1)
        if in_excl(m.start()):
            continue
        stroke = (_effective(svg_d, m.start(), a, "stroke", "none") or "none").strip().lower()
        if stroke in ("", "none"):
            continue
        dash = (_effective(svg_d, m.start(), a, "stroke-dasharray", "") or "").strip().lower()
        cls = (_effective(svg_d, m.start(), a, "class", "") or "").lower()
        if (dash and dash != "none") or any(k in cls for k in ("guide", "hidden", "center")):
            continue
        try:
            x1, y1 = float(_attr(a, "x1", "0")), float(_attr(a, "y1", "0"))
            x2, y2 = float(_attr(a, "x2", "0")), float(_attr(a, "y2", "0"))
            sw = float(_effective(svg_d, m.start(), a, "stroke-width", "1") or "1")
        except ValueError:
            continue
        mat = _element_matrix(svg_d, m.start(), a)
        x1, y1, x2, y2 = _moved(mat, [(x1, y1, x2, y2)])[0]
        if abs(x1 - x2) <= 1.0:
            yt, yb = min(y1, y2), max(y1, y2)
            solid_v.append((0.5 * (x1 + x2), yt, yb))
            if (sw <= L_AXIS_MAX_SW or "axis" in cls) and (yb - yt) >= L_AXIS_MIN_V_LEN:
                mk = bool(_attr(a, "marker-end") and y2 < y1) or bool(_attr(a, "marker-start") and y1 < y2)
                v_segs.append((0.5 * (x1 + x2), yt, yb, m.start(), mk))
        elif abs(y1 - y2) <= 1.0:
            xl, xr = min(x1, x2), max(x1, x2)
            solid_h.append((0.5 * (y1 + y2), xl, xr))
            if (sw <= L_AXIS_MAX_SW or "axis" in cls) and (xr - xl) >= L_AXIS_MIN_H_LEN:
                mk = bool(_attr(a, "marker-end") and x2 > x1) or bool(_attr(a, "marker-start") and x1 > x2)
                h_segs.append((0.5 * (y1 + y2), xl, xr, m.start(), mk))

    for m in re.finditer(r"<path([^>]*?)/?>", svg_d):
        a = m.group(1)
        dstr = _attr(a, "d", "") or ""
        if not dstr:
            continue
        stroke = (_effective(svg_d, m.start(), a, "stroke", "none") or "none").strip().lower()
        if stroke in ("", "none"):
            continue
        dash = (_effective(svg_d, m.start(), a, "stroke-dasharray", "") or "").strip().lower()
        cls = (_effective(svg_d, m.start(), a, "class", "") or "").lower()
        mat = _element_matrix(svg_d, m.start(), a)
        segs = [s for s in _moved(mat, _path_polyline(dstr))
                if _distance((s[0], s[1]), (s[2], s[3])) > 1.0]
        if not (dash and dash != "none") and not any(k in cls for k in ("guide", "hidden", "center")):
            for s in segs:
                if abs(s[0] - s[2]) <= 1.0:
                    solid_v.append((0.5 * (s[0] + s[2]), min(s[1], s[3]), max(s[1], s[3])))
                elif abs(s[1] - s[3]) <= 1.0:
                    solid_h.append((0.5 * (s[1] + s[3]), min(s[0], s[2]), max(s[0], s[2])))
        if in_excl(m.start()) or re.search(r"[Zz]", dstr):
            continue
        fill = (_effective(svg_d, m.start(), a, "fill", "none") or "none").strip().lower()
        if fill not in ("", "none", "transparent"):
            continue
        try:
            sw = float(_effective(svg_d, m.start(), a, "stroke-width", "1") or "1")
        except ValueError:
            sw = 1.0
        if (dash and dash != "none") or (sw > L_AXIS_MAX_SW and "axis" not in cls) or any(k in cls for k in ("guide", "hidden", "center")):
            continue
        if 1 <= len(segs) <= 3:
            for s in segs:
                if abs(s[0] - s[2]) <= 1.0 and abs(s[3] - s[1]) >= L_AXIS_MIN_V_LEN:
                    mk = bool(_attr(a, "marker-end") or _attr(a, "marker-start"))
                    v_segs.append((0.5 * (s[0] + s[2]), min(s[1], s[3]), max(s[1], s[3]), m.start(), mk))
                elif abs(s[1] - s[3]) <= 1.0 and abs(s[2] - s[0]) >= L_AXIS_MIN_H_LEN:
                    mk = bool(_attr(a, "marker-end") or _attr(a, "marker-start"))
                    h_segs.append((0.5 * (s[1] + s[3]), min(s[0], s[2]), max(s[0], s[2]), m.start(), mk))

    axes, used = [], set()
    for vx, vyt, vyb, vpos, vmk in v_segs:
        for hy, hxl, hxr, hpos, hmk in h_segs:
            if abs(vx - hxl) <= L_AXIS_CORNER_TOL and abs(vyb - hy) <= L_AXIS_CORNER_TOL:
                width, height = hxr - vx, hy - vyt
                has_top = any(
                    abs(y - vyt) <= L_AXIS_CORNER_TOL and xl <= vx + 6.0 and (xr - max(xl, vx)) >= 0.5 * width
                    for y, xl, xr in solid_h
                )
                has_right = any(
                    abs(x - hxr) <= L_AXIS_CORNER_TOL and yb >= hy - 6.0 and (min(yb, hy) - yt) >= 0.4 * height
                    for x, yt, yb in solid_v
                )
                if has_top or has_right:
                    continue
                key = (round(vx), round(vyt), round(hxr), round(hy))
                if key in used:
                    continue
                used.add(key)
                axes.append({
                    "x0": vx, "y_top": vyt, "x1": hxr, "y_bottom": hy,
                    "pos": min(vpos, hpos), "v_marker": vmk, "h_marker": hmk,
                })
    return axes


def _plot_axes(svg):
    """첫 번째 L자 좌표축의 `((x0, y_top, x1, y_bottom), pos)`. 없으면 `(None, None)`. 순수 함수."""
    axes = detect_l_axes(svg)
    if not axes:
        return None, None
    a = axes[0]
    return (a["x0"], a["y_top"], a["x1"], a["y_bottom"]), a["pos"]


_QUANT_TICK_LABEL_RE = re.compile(
    r"[-−+]?\d+(?:\.\d+)?(?:\s*(?:\([^)]{1,12}\)|%|wt\s*%|°C|K))?"
)
_BOUNDED_COMP_RE = re.compile(r"wt\s*%|at\s*%|0\s*[~–-]\s*100", re.I)


def _is_quantitative_l_axis(ax, svg_d, texts):
    """정량 수치 눈금(`ticks >= 3`) 또는 유한 조성축(`0~100 wt%`) 여부를 판정한다.

    무엇을 재나: 가로·세로축 위 짧은 눈금선(`2~18px`) 수, 축 인접 수치 눈금 라벨 수,
      또는 `0~100 wt%` 유한 조성 축 표지 유무.
    문턱과 근거: 눈금 3개 이상(`>= 3`) 또는 `0~100 wt%` 유한 구간 — 상태도·정량 플롯에
      화살촉을 강제해 조성 100% 너머로 무한 증가하는 것처럼 오독시키는 과적용을 막는다.
    못 보는 것: 눈금선과 숫자 라벨을 둘 다 생략한 암묵적 정량 축.
    """
    x0, y_top, x1, y_bottom = ax["x0"], ax["y_top"], ax["x1"], ax["y_bottom"]
    h_ticks, v_ticks = set(), set()

    def _check_tick_seg(lx1, ly1, lx2, ly2):
        if abs(lx1 - lx2) <= 1.5 and 2.0 <= abs(ly2 - ly1) <= 18.0:
            xm = 0.5 * (lx1 + lx2)
            if x0 - 2.0 <= xm <= x1 + 2.0 and min(ly1, ly2) <= y_bottom + 4.0 and max(ly1, ly2) >= y_bottom - 4.0:
                h_ticks.add(round(xm))
        elif abs(ly1 - ly2) <= 1.5 and 2.0 <= abs(lx2 - lx1) <= 18.0:
            ym = 0.5 * (ly1 + ly2)
            if y_top - 2.0 <= ym <= y_bottom + 2.0 and min(lx1, lx2) <= x0 + 4.0 and max(lx1, lx2) >= x0 - 4.0:
                v_ticks.add(round(ym))

    for m in re.finditer(r"<line([^>]*?)/?>", svg_d):
        a = m.group(1)
        try:
            lx1, ly1 = float(_attr(a, "x1", "0")), float(_attr(a, "y1", "0"))
            lx2, ly2 = float(_attr(a, "x2", "0")), float(_attr(a, "y2", "0"))
        except ValueError:
            continue
        mat = _element_matrix(svg_d, m.start(), a)
        _check_tick_seg(*_moved(mat, [(lx1, ly1, lx2, ly2)])[0])

    for m in re.finditer(r"<path([^>]*?)/?>", svg_d):
        a = m.group(1)
        dstr = _attr(a, "d", "") or ""
        if not dstr or re.search(r"[CcSsQqTtAaZz]", dstr):
            continue
        mat = _element_matrix(svg_d, m.start(), a)
        for seg in _moved(mat, _path_polyline(dstr)):
            _check_tick_seg(*seg)

    if len(h_ticks) >= 3 or len(v_ticks) >= 3:
        return True

    h_nums, v_nums = set(), set()
    has_zero_at_left = False
    has_hundred_at_right = False
    for t in texts:
        s = (t["s"] or "").strip()
        if not s:
            continue
        box, fs = _text_bbox(t), t["fs"]
        cx, cy = 0.5 * (box[0] + box[2]), 0.5 * (box[1] + box[3])
        if x0 - 30.0 <= cx <= x1 + 40.0 and y_bottom - 10.0 <= cy <= y_bottom + 5.5 * fs:
            if _BOUNDED_COMP_RE.search(s):
                return True
        if _QUANT_TICK_LABEL_RE.fullmatch(s):
            if x0 - 20.0 <= cx <= x1 + 20.0 and y_bottom - 4.0 <= cy <= y_bottom + 3.5 * fs:
                h_nums.add(round(cx / 8.0))
                if re.match(r"^0(?:\s*\([^)]+\))?$", s) and abs(cx - x0) <= 28.0:
                    has_zero_at_left = True
                if re.match(r"^100(?:\s*(?:%|wt\s*%|\([^)]+\)))?$", s) and abs(cx - x1) <= 28.0:
                    has_hundred_at_right = True
            if x0 - 4.5 * fs <= box[2] <= x0 + 6.0 and y_top - 16.0 <= cy <= y_bottom + 16.0:
                v_nums.add(round(cy / 8.0))

    if len(h_nums) >= 3 or len(v_nums) >= 3 or (has_zero_at_left and has_hundred_at_right):
        return True
    return False


def l_axis_arrowhead_issues(fig_id, svg):
    """모든 정성(무눈금) 열린 L자 직교 좌표축(`<line>+<line>`·`<path>`)의 양쪽 양(+)의 끝 화살촉 및 축 이름 정렬을 검증한다.

    정량 수치 플롯(눈금 `>= 3` 또는 `0~100 wt%` 유한 조성축)은 제외한다(§1-1).
    """
    if not svg:
        return []
    axes = detect_l_axes(svg)
    if not axes:
        return []
    svg_d = _drawable(svg)
    heads = _svg_arrowheads_oriented(svg_d)
    texts = _svg_texts(svg_d)
    v_guides, h_guides = [], []
    for m in re.finditer(r"<line([^>]*?)/?>", svg_d):
        a = m.group(1)
        dash = (_effective(svg_d, m.start(), a, "stroke-dasharray", "") or "").strip().lower()
        if not dash or dash == "none":
            continue
        try:
            x1, y1 = float(_attr(a, "x1", "0")), float(_attr(a, "y1", "0"))
            x2, y2 = float(_attr(a, "x2", "0")), float(_attr(a, "y2", "0"))
        except ValueError:
            continue
        if abs(x1 - x2) <= 1.5:
            v_guides.append(0.5 * (x1 + x2))
        elif abs(y1 - y2) <= 1.5:
            h_guides.append(0.5 * (y1 + y2))

    out = []
    for ax in axes:
        if _is_quantitative_l_axis(ax, svg_d, texts):
            continue
        x0, y_top, x1, y_bottom = ax["x0"], ax["y_top"], ax["x1"], ax["y_bottom"]
        has_v = ax["v_marker"] or any(
            (_distance(base, (x0, y_top)) <= L_AXIS_HEAD_REACH
             or _distance(apex, (x0, y_top)) <= L_AXIS_HEAD_REACH)
            and uy < -0.7
            for base, apex, _ux, uy in heads
        )
        has_h = ax["h_marker"] or any(
            (_distance(base, (x1, y_bottom)) <= L_AXIS_HEAD_REACH
             or _distance(apex, (x1, y_bottom)) <= L_AXIS_HEAD_REACH)
            and ux > 0.7
            for base, apex, ux, _uy in heads
        )
        missing = []
        if not has_v:
            missing.append("세로축 위끝(%.0f,%.0f)" % (x0, y_top))
        if not has_h:
            missing.append("가로축 오른끝(%.0f,%.0f)" % (x1, y_bottom))
        if missing:
            out.append(
                "%s: [L자 축 화살촉 누락] 열린 좌표축(%.0f,%.0f–%.0f,%.0f)의 양(+)의 끝에 닫힌 삼각 화살촉이 없다 — %s. "
                "가로·세로 양쪽 양의 끝에 채운 삼각 화살촉을 부착할 것"
                % (fig_id, x0, y_top, x1, y_bottom, " · ".join(missing))
            )

        width, height = x1 - x0, y_bottom - y_top
        has_right_end_label = any(
            abs(_text_bbox(t)[0] - x1) <= 3.0 * t["fs"] or abs(_text_bbox(t)[2] - x1) <= 3.0 * t["fs"]
            for t in texts
            if _is_axis_name_candidate(t["s"], "axis-name" in (svg_d[t["pos"]:svg_d.find(">", t["pos"]) + 1]))
            and y_bottom - 2.0 * t["fs"] <= 0.5 * (_text_bbox(t)[1] + _text_bbox(t)[3]) <= y_bottom + 3.5 * t["fs"]
        )
        has_top_end_label = any(
            abs(0.5 * (_text_bbox(t)[0] + _text_bbox(t)[2]) - x0) <= 4.0 * t["fs"]
            and y_top - 3.5 * t["fs"] <= 0.5 * (_text_bbox(t)[1] + _text_bbox(t)[3]) <= y_top + 1.5 * t["fs"]
            for t in texts
            if _is_axis_name_candidate(t["s"], "axis-name" in (svg_d[t["pos"]:svg_d.find(">", t["pos"]) + 1]))
        )
        for t in texts:
            if str(t.get("weight") or "").lower() in ("600", "700", "bold") or t.get("emph"):
                continue
            tag = svg_d[t["pos"]:svg_d.find(">", t["pos"]) + 1]
            has_cls = "axis-name" in (_attr(tag, "class") or "")
            if not _is_axis_name_candidate(t["s"], has_cls):
                continue
            box, fs = _text_bbox(t), t["fs"]
            cx, cy = 0.5 * (box[0] + box[2]), 0.5 * (box[1] + box[3])
            if (not has_right_end_label
                    and y_bottom - 2.0 <= box[1] <= y_bottom + 4.5 * fs
                    and x0 + 0.18 * width <= cx <= x1 - 0.18 * width
                    and box[2] < x1 - 1.2 * fs):
                if not any(abs(cx - gx) <= 6.0 for gx in v_guides):
                    out.append(
                        "%s: [축 이름 중앙 배치 금지] 가로축 이름 %r 가 축 중앙(x=%.0f, 축 %.0f~%.0f)에 놓였다 — "
                        "양(+)의 화살촉 끝(%.0f,%.0f) 곁 0.45~1.0em 위치로 정렬할 것"
                        % (fig_id, t["s"].strip(), cx, x0, x1, x1, y_bottom)
                    )
            if (not has_top_end_label
                    and x0 - 4.5 * fs <= box[2] <= x0 + 2.0
                    and y_top + 0.20 * height <= cy <= y_bottom - 0.20 * height
                    and box[1] > y_top + 1.2 * fs):
                is_word_or_rot = bool(t.get("rot")) or bool(re.search(r"[가-힣]{2,}|log\s*E", t["s"])) or has_cls
                if is_word_or_rot and not any(abs(cy - gy) <= 6.0 for gy in h_guides):
                    out.append(
                        "%s: [축 이름 중앙 배치 금지] 세로축 이름 %r 가 축 중앙(y=%.0f, 축 %.0f~%.0f)에 놓였다 — "
                        "양(+)의 화살촉 끝(%.0f,%.0f) 곁 0.45~1.0em 위치로 정렬할 것"
                        % (fig_id, t["s"].strip(), cy, y_top, y_bottom, x0, y_top)
                    )
    return out


# ── §1-2. 곡선 미분가능성 (다각선 볼록 깊이 ≤ 1.0px + 베지어 이음매 C1 접선 8°~55° 차단) ─────
# 무엇을 재나:
#   ⑴ 다각선 곡선 근사(`polyline`/`polygon`/`path` 직선 사슬)의 볼록 깊이(sagitta) > 1.0px.
#   ⑵ 열린 곡선 `<path>` 의 베지어(`C/S/Q/T`) 포함 이음매(`C/S/Q/T`↔`C/S/Q/T` 또는 `L/H/V`)에서
#      좌·우 단위 접선 벡터 사잇각이 `8° ~ 55°` 인 미분불가 첨점(날카로운 기하 모서리 > 55° 제외).
# 문턱과 근거: 볼록 깊이 1.0px = 곡선 기본 두께 2px 의 절반(`audit_curve_smoothness.py` 정본).
#   베지어 꺾임 8°~55° = 실측 `ch07 fig-polymer-curves`(16.1°)·`fig-elastic-plastic-unload`(10.3°)·
#   `ch08 fig-anneal-stages`(9.1°)을 전량 적발하면서 정상 C1(< 8°)·직각 모서리(> 55°) 오탐 0건.
# 못 보는 것: 명시적 `curveWaiver` 로 사유를 남긴 물리적 꺾임점(상항복점 등) · `transform` 비등방 축척.
CURVE_POLYLINE_MIN_POINTS = 5   # 꺾은선 곡선 판정 최소 꼭짓점 수(5점 이상 연속 굴곡)
CURVE_INTENT_DEG = 3.0          # 연속 곡선 의도 판정 최소 회전각(°) — 직선 근사 잡음 제외
CURVE_CORNER_DEG = 60.0         # 의도적 직각·예각 모서리 제외 하한(°) — 삼각/사각 외형선 면제
CURVE_MIN_SEGMENT = 0.5         # 영길이 중복 꼭짓점 무시 하한(px) — 수치 발산 방지
CURVE_SAGITTA_LIMIT_PX = 1.0    # 직선 세그먼트 허용 볼록 깊이(px) — 기본 곡선 두께 2px의 절반
BEZIER_KINK_MIN_DEG = 8.0       # 베지어 접합부 C1 불연속 꺾임 하한(°) — 실측 9.1°~16.1° 적발·정상 <8° 통과
BEZIER_KINK_MAX_DEG = 55.0      # 베지어 접합부 의도적 모서리 제외 상한(°) — 60°+ 코너 오탐 방지

_CURVE_NUM_RE = re.compile(r"[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?")
_CURVE_CMD_RE = re.compile(r"([MmLlHhVvCcSsQqTtAaZz])")
_CURVE_POLY_RE = re.compile(r"<(polyline|polygon)\b[^>]*?\spoints\s*=\s*(['\"])(.*?)\2", re.S)
_CURVE_PATH_RE = re.compile(r"<path\b[^>]*?\sd\s*=\s*(['\"])(.*?)\1", re.S)


def _unpack_svg_and_waiver(svg_or_dg, curve_waiver=None):
    if isinstance(svg_or_dg, dict):
        curve_waiver = curve_waiver or svg_or_dg.get("curveWaiver")
        svg = str(svg_or_dg.get("svg") or "")
    else:
        svg = str(svg_or_dg or "")
    if not curve_waiver and svg:
        m = re.search(r"data-curve-waiver\s*=\s*['\"]([^'\"]+)['\"]", svg)
        if m and m.group(1).strip():
            curve_waiver = m.group(1).strip()
    return svg, curve_waiver


def _curve_polyline_runs(points_text):
    vals = [float(x) for x in _CURVE_NUM_RE.findall(points_text)]
    pts = list(zip(vals[0::2], vals[1::2]))
    return [pts] if len(pts) >= CURVE_POLYLINE_MIN_POINTS else []


def _curve_path_straight_runs(d_text):
    tokens = [t for t in _CURVE_CMD_RE.split(d_text) if t.strip() != ""]
    runs, cur = [], []
    x = y = 0.0
    start = None
    i = 0

    def flush():
        if len(cur) >= CURVE_POLYLINE_MIN_POINTS:
            runs.append(list(cur))
        cur.clear()

    while i < len(tokens):
        cmd = tokens[i]
        if not _CURVE_CMD_RE.fullmatch(cmd):
            i += 1
            continue
        args = ([float(v) for v in _CURVE_NUM_RE.findall(tokens[i + 1])]
                if i + 1 < len(tokens) and not _CURVE_CMD_RE.fullmatch(tokens[i + 1]) else [])
        i += 2 if args else 1
        low = cmd.lower()
        if low == "m":
            flush()
            for k in range(0, len(args) - 1, 2):
                dx, dy = args[k], args[k + 1]
                x, y = (x + dx, y + dy) if cmd.islower() else (dx, dy)
                if k == 0:
                    start = (x, y)
                cur.append((x, y))
        elif low == "l":
            for k in range(0, len(args) - 1, 2):
                dx, dy = args[k], args[k + 1]
                x, y = (x + dx, y + dy) if cmd.islower() else (dx, dy)
                cur.append((x, y))
        elif low == "h":
            for dx in args:
                x = x + dx if cmd.islower() else dx
                cur.append((x, y))
        elif low == "v":
            for dy in args:
                y = y + dy if cmd.islower() else dy
                cur.append((x, y))
        elif low == "z":
            if start:
                x, y = start
            flush()
        else:
            flush()
            if len(args) >= 2:
                x, y = (x + args[-2], y + args[-1]) if cmd.islower() else (args[-2], args[-1])
    flush()
    return runs


def curve_smoothness_measurements(svg):
    """SVG 한 장의 다각선 곡선 조각마다 `(볼록 깊이 px, 꺾임각 deg, 점 수, 선분 길이 px)` 목록을 반환한다."""
    if not svg:
        return []
    svg_d = _drawable(svg)
    runs = []
    for _tag, _q, text in _CURVE_POLY_RE.findall(svg_d):
        runs.extend(_curve_polyline_runs(text))
    for _q, text in _CURVE_PATH_RE.findall(svg_d):
        runs.extend(_curve_path_straight_runs(text))
    out = []
    for pts in runs:
        angles = []
        for idx in range(1, len(pts) - 1):
            ax, ay = pts[idx][0] - pts[idx - 1][0], pts[idx][1] - pts[idx - 1][1]
            bx, by = pts[idx + 1][0] - pts[idx][0], pts[idx + 1][1] - pts[idx][1]
            la, lb = math.hypot(ax, ay), math.hypot(bx, by)
            if la < CURVE_MIN_SEGMENT or lb < CURVE_MIN_SEGMENT:
                continue
            cos = max(-1.0, min(1.0, (ax * bx + ay * by) / (la * lb)))
            angles.append((math.degrees(math.acos(cos)), min(la, lb)))
        pieces, cur = [], []
        for deg, seg in angles:
            if deg > CURVE_CORNER_DEG:
                pieces.append(cur)
                cur = []
                continue
            cur.append((deg, seg))
        pieces.append(cur)
        for piece in pieces:
            npts = len(piece) + 2
            if npts < CURVE_POLYLINE_MIN_POINTS:
                continue
            degs = sorted(d for d, _s in piece)
            m = len(degs)
            med = degs[m // 2] if m % 2 else 0.5 * (degs[m // 2 - 1] + degs[m // 2])
            if med < CURVE_INTENT_DEG:
                continue
            depth, deg, seg = max((0.5 * s * math.tan(math.radians(d) / 4.0), d, s) for d, s in piece)
            out.append((depth, deg, npts, seg))
    return out


def curve_smoothness_issues(fig_id, svg, *, limit=CURVE_SAGITTA_LIMIT_PX, curve_waiver=None):
    """다각선 곡선 볼록 깊이(sagitta) > `limit`(1.0px) 를 차단한다. `curveWaiver` 선언 시 면제."""
    svg, curve_waiver = _unpack_svg_and_waiver(svg, curve_waiver)
    if not svg or curve_waiver:
        return []
    out = []
    for depth, deg, npts, seg in curve_smoothness_measurements(svg):
        if depth > limit:
            out.append(
                "%s: [다각선 곡선 꺾임] 볼록 깊이 %.2fpx > %.2fpx (%.1f° · %d점 · 선분 %.0fpx) — "
                "베지어 C/S 곡선 또는 촘촘한 표본으로 교정할 것 (물리적 꺾임점은 curveWaiver 사유 명시)"
                % (fig_id, depth, limit, deg, npts, seg)
            )
    return out


def _parse_open_curve_subpaths(d_text):
    """열린 곡선 `<path>` 의 각 서브패스를 `[(kind, p0, p1, tan_start, tan_end), ...]` 로 분해한다."""
    tokens = [t for t in _CURVE_CMD_RE.split(d_text) if t.strip() != ""]
    subpaths, cur = [], []
    x = y = sx = sy = 0.0
    prev_cmd = ""
    prev_c2 = prev_q1 = None
    i = 0

    def flush(closed=False):
        nonlocal cur
        if cur and not closed:
            subpaths.append(cur)
        cur = []

    while i < len(tokens):
        cmd = tokens[i]
        if not _CURVE_CMD_RE.fullmatch(cmd):
            i += 1
            continue
        args = ([float(v) for v in _CURVE_NUM_RE.findall(tokens[i + 1])]
                if i + 1 < len(tokens) and not _CURVE_CMD_RE.fullmatch(tokens[i + 1]) else [])
        i += 2 if args else 1
        rel = cmd.islower()
        u = cmd.upper()
        if u == "M":
            flush(False)
            for k in range(0, len(args) - 1, 2):
                nx, ny = (x + args[k], y + args[k + 1]) if rel else (args[k], args[k + 1])
                if k == 0:
                    x = sx = nx
                    y = sy = ny
                else:
                    cur.append(("L", (x, y), (nx, ny), (nx - x, ny - y), (nx - x, ny - y)))
                    x, y = nx, ny
            prev_c2 = prev_q1 = None
        elif u == "L":
            for k in range(0, len(args) - 1, 2):
                nx, ny = (x + args[k], y + args[k + 1]) if rel else (args[k], args[k + 1])
                cur.append(("L", (x, y), (nx, ny), (nx - x, ny - y), (nx - x, ny - y)))
                x, y = nx, ny
            prev_c2 = prev_q1 = None
        elif u == "H":
            for v in args:
                nx = x + v if rel else v
                cur.append(("L", (x, y), (nx, y), (nx - x, 0.0), (nx - x, 0.0)))
                x = nx
            prev_c2 = prev_q1 = None
        elif u == "V":
            for v in args:
                ny = y + v if rel else v
                cur.append(("L", (x, y), (x, ny), (0.0, ny - y), (0.0, ny - y)))
                y = ny
            prev_c2 = prev_q1 = None
        elif u == "C":
            for k in range(0, len(args) - 5, 6):
                c1x, c1y = (x + args[k], y + args[k + 1]) if rel else (args[k], args[k + 1])
                c2x, c2y = (x + args[k + 2], y + args[k + 3]) if rel else (args[k + 2], args[k + 3])
                nx, ny = (x + args[k + 4], y + args[k + 5]) if rel else (args[k + 4], args[k + 5])
                t0 = ((c1x - x, c1y - y) if math.hypot(c1x - x, c1y - y) > 1e-6 else
                      ((c2x - x, c2y - y) if math.hypot(c2x - x, c2y - y) > 1e-6 else (nx - x, ny - y)))
                t1 = ((nx - c2x, ny - c2y) if math.hypot(nx - c2x, ny - c2y) > 1e-6 else
                      ((nx - c1x, ny - c1y) if math.hypot(nx - c1x, ny - c1y) > 1e-6 else (nx - x, ny - y)))
                cur.append(("C", (x, y), (nx, ny), t0, t1))
                prev_c2 = (c2x, c2y)
                x, y = nx, ny
            prev_q1 = None
        elif u == "S":
            for k in range(0, len(args) - 3, 4):
                if prev_cmd in ("C", "c", "S", "s") and prev_c2 is not None:
                    c1x, c1y = 2.0 * x - prev_c2[0], 2.0 * y - prev_c2[1]
                else:
                    c1x, c1y = x, y
                c2x, c2y = (x + args[k], y + args[k + 1]) if rel else (args[k], args[k + 1])
                nx, ny = (x + args[k + 2], y + args[k + 3]) if rel else (args[k + 2], args[k + 3])
                t0 = ((c1x - x, c1y - y) if math.hypot(c1x - x, c1y - y) > 1e-6 else
                      ((c2x - x, c2y - y) if math.hypot(c2x - x, c2y - y) > 1e-6 else (nx - x, ny - y)))
                t1 = ((nx - c2x, ny - c2y) if math.hypot(nx - c2x, ny - c2y) > 1e-6 else
                      ((nx - c1x, ny - c1y) if math.hypot(nx - c1x, ny - c1y) > 1e-6 else (nx - x, ny - y)))
                cur.append(("S", (x, y), (nx, ny), t0, t1))
                prev_c2 = (c2x, c2y)
                prev_cmd = cmd
                x, y = nx, ny
            prev_q1 = None
        elif u == "Q":
            for k in range(0, len(args) - 3, 4):
                qx, qy = (x + args[k], y + args[k + 1]) if rel else (args[k], args[k + 1])
                nx, ny = (x + args[k + 2], y + args[k + 3]) if rel else (args[k + 2], args[k + 3])
                t0 = (qx - x, qy - y) if math.hypot(qx - x, qy - y) > 1e-6 else (nx - x, ny - y)
                t1 = (nx - qx, ny - qy) if math.hypot(nx - qx, ny - qy) > 1e-6 else (nx - x, ny - y)
                cur.append(("Q", (x, y), (nx, ny), t0, t1))
                prev_q1 = (qx, qy)
                x, y = nx, ny
            prev_c2 = None
        elif u == "T":
            for k in range(0, len(args) - 1, 2):
                if prev_cmd in ("Q", "q", "T", "t") and prev_q1 is not None:
                    qx, qy = 2.0 * x - prev_q1[0], 2.0 * y - prev_q1[1]
                else:
                    qx, qy = x, y
                nx, ny = (x + args[k], y + args[k + 1]) if rel else (args[k], args[k + 1])
                t0 = (qx - x, qy - y) if math.hypot(qx - x, qy - y) > 1e-6 else (nx - x, ny - y)
                t1 = (nx - qx, ny - qy) if math.hypot(nx - qx, ny - qy) > 1e-6 else (nx - x, ny - y)
                cur.append(("T", (x, y), (nx, ny), t0, t1))
                prev_q1 = (qx, qy)
                prev_cmd = cmd
                x, y = nx, ny
            prev_c2 = None
        elif u == "A":
            flush(False)
            for k in range(0, len(args) - 6, 7):
                nx, ny = (x + args[k + 5], y + args[k + 6]) if rel else (args[k + 5], args[k + 6])
                x, y = nx, ny
            prev_c2 = prev_q1 = None
        elif u == "Z":
            flush(True)
            x, y = sx, sy
            prev_c2 = prev_q1 = None
        prev_cmd = cmd
    flush(False)
    return subpaths


def bezier_joint_c1_kink_issues(fig_id, svg, *, min_deg=BEZIER_KINK_MIN_DEG,
                                max_deg=BEZIER_KINK_MAX_DEG, curve_waiver=None):
    """열린 곡선 `<path>` 의 베지어(`C/S/Q/T`) 이음매 좌·우 접선 각도 차 `8° ~ 55°` 첨점을 차단한다. 순수 함수."""
    svg, curve_waiver = _unpack_svg_and_waiver(svg, curve_waiver)
    if not svg or curve_waiver:
        return []
    svg_d = _drawable(svg)
    out = []
    for m in re.finditer(r"<path([^>]*?)/?>", svg_d):
        a = m.group(1)
        if _attr(a, "data-curve-waiver"):
            continue
        fill = (_effective(svg_d, m.start(), a, "fill", "none") or "none").strip().lower()
        if fill not in ("", "none", "transparent"):
            continue
        stroke = (_effective(svg_d, m.start(), a, "stroke", "none") or "none").strip().lower()
        if stroke in ("", "none"):
            continue
        dstr = _attr(a, "d", "") or ""
        if not dstr:
            continue
        for sp in _parse_open_curve_subpaths(dstr):
            if len(sp) < 2:
                continue
            if _distance(sp[0][1], sp[-1][2]) < 1.0:
                continue
            for s1, s2 in zip(sp, sp[1:]):
                if s1[0] == "L" and s2[0] == "L":
                    continue
                if _distance(s1[1], s1[2]) < 2.0 or _distance(s2[1], s2[2]) < 2.0:
                    continue
                l1 = math.hypot(*s1[4])
                l2 = math.hypot(*s2[3])
                if l1 < 1.0 or l2 < 1.0:
                    continue
                cos = max(-1.0, min(1.0, (s1[4][0] * s2[3][0] + s1[4][1] * s2[3][1]) / (l1 * l2)))
                ang = math.degrees(math.acos(cos))
                if min_deg <= ang <= max_deg:
                    jx, jy = s1[2]
                    out.append(
                        "%s: [베지어 C1 꺾임] 이음매(%.0f,%.0f) %s→%s 좌·우 접선 각도 차 %.1f° (허용 < %g°, "
                        "모서리 > %g°) — 제어점을 접선 방향에 맞춰 C1 매끄럽게 교정할 것 (물리적 꺾임점은 curveWaiver 사유 명시)"
                        % (fig_id, jx, jy, s1[0], s2[0], ang, min_deg, max_deg)
                    )
    return out


# ── §1-3. 라벨–대상 근접성 정본 게이트 (점 표식 3.0px~0.85em · 축·곡선·외형선 0.45~1.0em) ──────
# 무엇을 재나:
#   ⑴ 점 표식(`●` circle, r ≤ 7.5) 테두리 ↔ 끝점 이름표: 최소 3.0px(≈0.2em) · 권장 7~9px · 상한 0.85em.
#   ⑵ 축 화살촉 / 곡선·도형 외형선 ↔ 이름표: 최소 0.45em · 권장 8~11px · 상한 1.0em.
# 문턱과 근거: `audit_figure_balance.py` 의 역방향 하한(`>= 1.0em`)을 폐기하고, 정본 0.5~1.0em 대역을
#   단일 자로 통합한다. 제목·캡션·카드 내부·패널 머리말·다중 줄 주석·수식 표·눈금 숫자는 제외해
#   정상 도판 오탐을 막고 고아 곡선·축·끝점 라벨만 적발한다.
# 못 보는 것: 2차원 평면 구역 내부를 넓게 지칭하는 무채색 영역 라벨 · 색/선 연결이 없는 순수 텍스트 도식.
POINT_MARKER_LABEL_MIN_PX = 3.0   # 점 표식 테두리-글자 최소 간격(px) — 맞닿음·겹침 차단
POINT_MARKER_LABEL_REC_PX = (7.0, 9.0)
POINT_MARKER_LABEL_MAX_EM = 0.85  # 점 표식-라벨 최대 이격(em) — 14~16px 글꼴 기준 12~14px 근접 상한
LABEL_PROXIMITY_MIN_EM = 0.45     # 곡선·축 라벨 최소 이격(em) — 선-글자 접촉 차단(약 6~7px)
LABEL_PROXIMITY_REC_PX = (8.0, 11.0)
LABEL_PROXIMITY_MAX_EM = 1.0      # 곡선·축 라벨 최대 이격(em) — 게슈탈트 근접성 0.5~1.0em 정본 상한
LABEL_PROXIMITY_TOL_PX = 1.0      # SVG 좌표 반올림·폭 추정 허용 여유(px) — 1px 경계 오탐 방지
_PROX_NEUTRAL_CHROMA = 24         # 무채색 판별 RGB 채널 편차 상한(0~255) — 회색/검정 중립 라벨 구분


def _prox_rgb(color):
    c = (color or "").strip().lower()
    if re.fullmatch(r"#[0-9a-f]{3}", c):
        c = "#" + "".join(ch * 2 for ch in c[1:])
    if not re.fullmatch(r"#[0-9a-f]{6}", c):
        return None
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def _prox_is_chromatic(color):
    rgb = _prox_rgb(color)
    return rgb is not None and max(rgb) - min(rgb) > _PROX_NEUTRAL_CHROMA


def _dist_rect_to_circle(box, cx, cy, r):
    rx = max(box[0] - cx, 0.0, cx - box[2])
    ry = max(box[1] - cy, 0.0, cy - box[3])
    return max(0.0, math.hypot(rx, ry) - r)


def label_proximity_records(svg):
    """정본 근접성 위반 목록 `[(kind, text, got_px, limit_px, fs, detail), ...]`. 순수 함수."""
    if not svg:
        return []
    svg_d = _drawable(svg)
    vb_raw = _attr(svg_d[svg_d.find("<svg"):svg_d.find(">") + 1], "viewBox")
    vb = [float(v) for v in vb_raw.split()] if vb_raw else None
    segs = _svg_segments(svg_d) + _stroked_ellipse_segments(svg_d)

    dots = []          # (cx, cy, r, fill)
    big_circles = []   # (cx, cy, r)
    for m in re.finditer(r"<circle([^>]*?)/?>", svg_d):
        a = m.group(1)
        try:
            cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
            r = float(_attr(a, "r", "0"))
        except ValueError:
            continue
        if r < 1.5:
            continue
        mat = _element_matrix(svg_d, m.start(), a)
        cx, cy = _moved_point(mat, (cx, cy))
        fill = (_effective(svg_d, m.start(), a, "fill", "") or "").strip().lower()
        if r <= 7.5:
            dots.append((cx, cy, r, fill))
        else:
            big_circles.append((cx, cy, r))

    if not segs and not dots and not big_circles:
        return []

    card_rects = []
    outline_segs = list(segs)
    vx, vy, vw, vh = vb if vb else (0.0, 0.0, 1e9, 1e9)
    for m in re.finditer(r"<rect([^>]*?)/?>", svg_d):
        a = m.group(1)
        fill = (_effective(svg_d, m.start(), a, "fill", "none") or "none").strip().lower()
        stroke = (_effective(svg_d, m.start(), a, "stroke", "none") or "none").strip().lower()
        if fill in ("", "none", "transparent") and stroke in ("", "none"):
            continue
        try:
            x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
            w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        except ValueError:
            continue
        if w <= 1.0 or h <= 1.0:
            continue
        if vb and w >= 0.92 * vw and h >= 0.92 * vh:
            continue
        card_rects.append((x, y, x + w, y + h))
        outline_segs.extend([(x, y, x + w, y), (x + w, y, x + w, y + h),
                             (x + w, y + h, x, y + h), (x, y + h, x, y)])

    closed_polys = []
    for m in re.finditer(r"<path([^>]*?)/?>", svg_d):
        dstr = _attr(m.group(1), "d", "") or ""
        if not dstr or not re.search(r"[Zz]", dstr):
            continue
        ps = _path_polyline(dstr)
        pts = [(s[0], s[1]) for s in ps]
        if len(pts) >= 3:
            xs, ys = zip(*pts)
            closed_polys.append((pts, (min(xs), min(ys), max(xs), max(ys))))

    colored_segs = []
    for m in re.finditer(r"<(path|line)\b([^>]*?)/?>", svg_d):
        a = m.group(2)
        col = (_effective(svg_d, m.start(), a, "stroke", "") or "").strip().lower()
        if col in ("", "none"):
            continue
        mat = _element_matrix(svg_d, m.start(), a)
        if m.group(1) == "line":
            try:
                ls = [tuple(float(_attr(a, k, "0")) for k in ("x1", "y1", "x2", "y2"))]
            except ValueError:
                ls = []
        else:
            dstr = _attr(a, "d", "") or ""
            ls = _path_polyline(dstr) if dstr else []
        for s in _moved(mat, ls):
            colored_segs.append((s, col))

    axes = detect_l_axes(svg_d)
    heads = _svg_arrowheads_oriented(svg_d)
    texts = _svg_texts(svg_d)
    boxes = [_text_bbox(t) for t in texts]
    bars = _fraction_bars(svg_d)
    skip_spans = [(s, e) for s, e, _ in _tagged_group_spans(
        svg_d, ("dim", "measure", "callout", "leader", "frac", "mathline", "at-place", "fig-note")
    )]

    def _inside_closed(cx, cy):
        if any(x0 <= cx <= x1 and y0 <= cy <= y1 for x0, y0, x1, y1 in card_rects):
            return True
        if any(math.hypot(cx - bx, cy - by) <= br for bx, by, br in big_circles):
            return True
        for pts, bb in closed_polys:
            if not (bb[0] <= cx <= bb[2] and bb[1] <= cy <= bb[3]):
                continue
            inside = False
            for k in range(len(pts)):
                x1, y1 = pts[k]
                x2, y2 = pts[(k + 1) % len(pts)]
                if (y1 > cy) != (y2 > cy):
                    if cx < x1 + (cy - y1) * (x2 - x1) / (y2 - y1):
                        inside = not inside
            if inside:
                return True
        return False

    def _is_card_title(box, fs):
        cx = 0.5 * (box[0] + box[2])
        for x0, y0, x1, y1 in card_rects:
            if not (x0 <= cx <= x1):
                continue
            if box[1] < y1 and box[3] > y0:
                continue
            gap = (y0 - box[3]) if box[3] <= y0 else (box[1] - y1)
            if 0.0 <= gap <= 2.0 * fs:
                return True
        return False

    # 그래프·곡선·표식·화살촉이 전혀 없는 순수 수식·표 도식은 제외한다.
    has_visual_target = bool(axes or dots or heads or _svg_segments_split(svg_d)[1])
    if not has_visual_target:
        return []

    out = []
    for i, t in enumerate(texts):
        box, fs = boxes[i], t["fs"]
        s_clean = (t["s"] or "").strip()
        if not s_clean:
            continue
        tag = svg_d[t["pos"]:svg_d.find(">", t["pos"]) + 1]
        is_bold = str(t.get("weight") or "").lower() in ("600", "700", "bold")
        is_axis_cls = "axis-name" in (_attr(tag, "class") or "")
        if is_bold or t.get("emph"):
            continue
        if any(gs <= t["pos"] < ge for gs, ge in skip_spans):
            continue
        # 설명 캡션(한글 6음절 이상 또는 종결어미/대시/콜론/등식·번호 항목) 제외
        hangul_n = sum(1 for c in s_clean if 0xAC00 <= ord(c) <= 0xD7AF)
        if not is_axis_cls and (
            hangul_n >= 6
            or re.search(r"[=≠≤≥≈—:]|다\s*$|요\s*$|^[①②③④⑤⑴⑵⑶⑷]", s_clean)
        ):
            continue
        # 그림 바닥 중앙 주석 제외
        if (not is_axis_cls and vb
                and box[1] > vy + vh - 3.2 * fs
                and t["anchor"] == "middle"
                and abs(0.5 * (box[0] + box[2]) - (vx + 0.5 * vw)) < 0.20 * vw):
            continue

        cx, cy = 0.5 * (box[0] + box[2]), 0.5 * (box[1] + box[3])
        if _inside_closed(cx, cy) or _is_card_title(box, fs):
            continue

        # 축 이름인지 판정 (선언 또는 L자 축 인접 축 이름)
        near_axis_end = None
        if is_axis_cls or _is_axis_name_candidate(s_clean, is_axis_cls):
            for ax in axes:
                x0, y_top, x1, y_bottom = ax["x0"], ax["y_top"], ax["x1"], ax["y_bottom"]
                if (y_top - 4.0 * fs <= cy <= y_top + 1.5 * fs and abs(cx - x0) <= 5.0 * fs):
                    near_axis_end = (x0, y_top)
                    break
                if (y_bottom - 1.5 * fs <= cy <= y_bottom + 4.5 * fs and x0 <= cx <= x1 + 4.0 * fs):
                    near_axis_end = (x1, y_bottom)
                    break

        # 다중 패널 가로/세로 머리말 및 다중 줄 주석 제외 (축 이름 제외)
        if not is_axis_cls and near_axis_end is None:
            is_stacked = False
            for j, u in enumerate(texts):
                if j == i:
                    continue
                ub = boxes[j]
                ucx = 0.5 * (ub[0] + ub[2])
                vgap = (ub[1] - box[3]) if ub[1] >= box[3] else ((box[1] - ub[3]) if box[1] >= ub[3] else -1.0)
                if 0.0 <= vgap <= 1.5 * max(fs, u["fs"]) and (abs(ucx - cx) <= 24.0 or abs(ub[0] - box[0]) <= 12.0):
                    is_stacked = True
                    break
            if is_stacked:
                continue
            same_row_mid = sum(
                1 for j, u in enumerate(texts)
                if j != i and abs(u["y"] - t["y"]) <= 2.0 and u["anchor"] == "middle"
                and t["anchor"] == "middle" and abs(u["x"] - t["x"]) >= 90.0
            )
            if same_row_mid >= 1 and vb and (box[1] - vy) <= 0.65 * vh:
                above_geom = any(
                    max(s[1], s[3]) < box[1] and min(s[0], s[2]) <= box[2] + 30.0 and max(s[0], s[2]) >= box[0] - 30.0
                    for s in outline_segs
                )
                if not above_geom:
                    continue
            same_col_mid = sum(
                1 for j, u in enumerate(texts)
                if j != i and abs(u["x"] - t["x"]) <= 4.0 and u["anchor"] == "middle"
                and t["anchor"] == "middle" and abs(u["y"] - t["y"]) >= 70.0
            )
            if same_col_mid >= 1 and not _prox_is_chromatic(t.get("fill", "")):
                continue

        # 순수 눈금 숫자 제외
        if not is_axis_cls and _PURE_TICK_NUM_RE.fullmatch(s_clean) and not _prox_is_chromatic(t.get("fill", "")):
            continue

        own = {seg for (gs, ge), seg in bars if gs <= t["pos"] < ge}
        d_seg = min((_segment_to_rect_distance(s, box) for s in outline_segs if s not in own), default=None)
        d_big = min((_dist_rect_to_circle(box, bx, by, br) for bx, by, br in big_circles), default=None)
        if d_big is not None and (d_seg is None or d_big < d_seg):
            d_seg = d_big
        d_dot = min((_dist_rect_to_circle(box, dx, dy, dr) for dx, dy, dr, _ in dots), default=None)

        # 유채색 라벨은 같은 색 곡선·점 표식을 우선 대상으로 삼는다.
        fill = (t.get("fill") or "").strip().lower()
        if _prox_is_chromatic(fill):
            my_segs = [s for s, c in colored_segs if c == fill]
            my_dots = [(dx, dy, dr) for dx, dy, dr, df in dots if df == fill]
            d_my_dot = min((_dist_rect_to_circle(box, dx, dy, dr) for dx, dy, dr in my_dots), default=None)
            d_my_seg = min((_segment_to_rect_distance(s, box) for s in my_segs), default=None)
            if d_my_dot is not None and (d_my_seg is None or d_my_dot <= d_my_seg + 2.0):
                if d_my_dot < POINT_MARKER_LABEL_MIN_PX - 0.05:
                    out.append(("dot_near", s_clean[:24], d_my_dot, POINT_MARKER_LABEL_MIN_PX, fs, "점 표식 최소 3.0px 미만"))
                    continue
                if d_my_dot > POINT_MARKER_LABEL_MAX_EM * fs + LABEL_PROXIMITY_TOL_PX:
                    out.append(("dot_far", s_clean[:24], d_my_dot, POINT_MARKER_LABEL_MAX_EM * fs, fs, "점 표식 상한 0.85em 초과"))
                    continue
                continue
            if d_my_seg is not None:
                if d_my_seg > LABEL_PROXIMITY_MAX_EM * fs + LABEL_PROXIMITY_TOL_PX:
                    out.append(("far", s_clean[:24], d_my_seg, LABEL_PROXIMITY_MAX_EM * fs, fs, "곡선·선 상한 1.0em 초과"))
                continue

        if d_dot is not None and (d_seg is None or d_dot <= d_seg + 2.0):
            if d_dot < POINT_MARKER_LABEL_MIN_PX - 0.05:
                out.append(("dot_near", s_clean[:24], d_dot, POINT_MARKER_LABEL_MIN_PX, fs, "점 표식 최소 3.0px 미만"))
            elif d_dot > POINT_MARKER_LABEL_MAX_EM * fs + LABEL_PROXIMITY_TOL_PX:
                out.append(("dot_far", s_clean[:24], d_dot, POINT_MARKER_LABEL_MAX_EM * fs, fs, "점 표식 상한 0.85em 초과"))
        elif d_seg is not None:
            if d_seg > LABEL_PROXIMITY_MAX_EM * fs + LABEL_PROXIMITY_TOL_PX:
                kind = "axis_far" if (is_axis_cls or near_axis_end is not None) else "far"
                detail = "축 화살촉·축선 상한 1.0em 초과" if kind == "axis_far" else "곡선·외형선 상한 1.0em 초과"
                out.append((kind, s_clean[:24], d_seg, LABEL_PROXIMITY_MAX_EM * fs, fs, detail))
    return out


def label_proximity_issues(fig_id, svg):
    """정본 라벨–대상 근접성(점 표식 3.0px~0.85em · 축·곡선·외형선 0.45~1.0em) 위반을 반환한다. 순수 함수."""
    out = []
    for kind, label, got, limit, fs, detail in label_proximity_records(svg):
        if kind == "dot_near":
            out.append(
                "%s: [라벨 근접성] %r 이(가) 점 표식(●) 테두리에 너무 붙음 — %.1fpx < %.1fpx (권장 7~9px · 0.45~0.6em)"
                % (fig_id, label, got, limit)
            )
        elif kind == "dot_far":
            out.append(
                "%s: [라벨 근접성] %r 이(가) 점 표식(●)에서 너무 멂 — %.1fpx (%.2fem) > %.1fpx (0.85em 상한 · 권장 7~9px)"
                % (fig_id, label, got, got / fs if fs else 0.0, limit)
            )
        else:
            out.append(
                "%s: [라벨 근접성] %r 이(가) 대상에서 너무 멂(%s) — %.1fpx (%.2fem) > %.1fpx (1.0em 상한 · 권장 0.5~0.7em)"
                % (fig_id, label, detail, got, got / fs if fs else 0.0, limit)
            )
    return out


# ── §1-3. 동급 도형 박스 내 글자 크기 불일치 차단 (`peer_box_fontsize_issues`) ──────────────
# 무엇을 재나: 같은 크기(`w·h ±3px`)와 같은 열(`cx ±4px`) 또는 단일 행(`cy ±4px`)에 나란히 놓인
#   동급 리프 `<rect>` 박스들의 주 라벨 `<text>` `font-size` 차이가 `>= 1.5px` 인 불균형.
# 문턱과 근거: 1.5px — 전 55개 v2.6 장 실측 오탐 0건, 실제 결함 2건(`fig-bond-class-map` 17.71 vs
#   14.86, `fig-04-rtt-bridge` 15.75 vs 13.56)을 정확히 적발한다.
# 못 보는 것: `<path>` 로 그린 둥근 사각형 박스 · 박스 바깥에 놓인 외부 캡션.
PEER_BOX_SIZE_TOL_PX = 3.0       # 동급 박스 가로·세로 크기 동일 판정 허용 오차(px) — 소수 좌표 반올림 흡수
PEER_BOX_ALIGN_TOL_PX = 4.0      # 동급 박스 행·열 정렬 판정 허용 오차(px) — 시각 정렬 편차 여유
PEER_BOX_FONTSIZE_DIFF_PX = 1.5  # 동급 박스 간 주 라벨 font-size 불균형 문턱(px) — 실측 2.85/2.19px 적발·오탐 0건


def peer_box_fontsize_issues(svg_or_fig_id, svg=None):
    """동일 크기·동일 위계 `<rect>` 박스 군에서 주 라벨 `font-size` 차이 `>= 1.5px` 를 차단한다. 순수 함수."""
    if svg is None:
        fig_id, svg = "", svg_or_fig_id
    else:
        fig_id = str(svg_or_fig_id or "")
    if not svg:
        return []
    prefix = (fig_id + ": ") if fig_id else ""
    svg_d = _drawable(svg)
    vb_raw = _attr(svg_d[svg_d.find("<svg"):svg_d.find(">") + 1], "viewBox")
    vb = [float(v) for v in vb_raw.split()] if vb_raw else None
    vx, vy, vw, vh = vb if vb else (0.0, 0.0, 1e9, 1e9)

    rects = []
    for m in re.finditer(r"<rect([^>]*?)/?>", svg_d):
        a = m.group(1)
        try:
            x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
            w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        except ValueError:
            continue
        if w < 30.0 or h < 18.0:
            continue
        if vb and (w >= 0.85 * vw or h >= 0.85 * vh):
            continue
        stroke = (_effective(svg_d, m.start(), a, "stroke", "none") or "none").strip().lower()
        fill = (_effective(svg_d, m.start(), a, "fill", "none") or "none").strip().lower()
        if stroke in ("", "none") and fill in ("", "none", "transparent"):
            continue
        mat = _element_matrix(svg_d, m.start(), a)
        if mat is not None:
            pts = _rect_corners_in(mat, (x, y, x + w, y + h))
            xs, ys = [p[0] for p in pts], [p[1] for p in pts]
            x, y, w, h = min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)
        rects.append((x, y, w, h))
    if len(rects) < 2:
        return []

    texts = _svg_texts(svg_d)
    boxes = []
    for idx, (x, y, w, h) in enumerate(rects):
        contains_other = any(
            j != idx
            and ox >= x - 1.0 and oy >= y - 1.0
            and ox + ow <= x + w + 1.0 and oy + oh <= y + h + 1.0
            for j, (ox, oy, ow, oh) in enumerate(rects)
        )
        if contains_other:
            continue
        inside = []
        for t in texts:
            if not (t["s"] or "").strip():
                continue
            bx = _text_bbox(t)
            cx, cy = 0.5 * (bx[0] + bx[2]), 0.5 * (bx[1] + bx[3])
            if x - 2.0 <= cx <= x + w + 2.0 and y - 2.0 <= cy <= y + h + 2.0:
                inside.append(t)
        if not inside:
            continue
        primary = max(inside, key=lambda t: (t["fs"], -t["y"]))
        boxes.append({
            "idx": idx, "x": x, "y": y, "w": w, "h": h,
            "cx": x + 0.5 * w, "cy": y + 0.5 * h,
            "fs": primary["fs"], "text": primary["s"].strip(),
        })
    if len(boxes) < 2:
        return []

    issues = []
    in_col_grid = set()
    col_groups = []
    for b in boxes:
        for g in col_groups:
            ref = g[0]
            if (abs(b["w"] - ref["w"]) <= PEER_BOX_SIZE_TOL_PX
                    and abs(b["h"] - ref["h"]) <= PEER_BOX_SIZE_TOL_PX
                    and abs(b["cx"] - ref["cx"]) <= PEER_BOX_ALIGN_TOL_PX):
                g.append(b)
                break
        else:
            col_groups.append([b])

    for g in col_groups:
        if len(g) < 2:
            continue
        for b in g:
            in_col_grid.add(b["idx"])
        hi = max(g, key=lambda b: b["fs"])
        lo = min(g, key=lambda b: b["fs"])
        diff = hi["fs"] - lo["fs"]
        if diff >= PEER_BOX_FONTSIZE_DIFF_PX - 1e-6:
            issues.append(
                "%s[동급 박스 글자 크기 불일치] 같은 열 동급 박스 %r(%.2fpx) 와 %r(%.2fpx) 의 "
                "글자 크기 차이가 %.2fpx >= %.1fpx — 같은 열·위계 박스의 font-size 를 통일할 것"
                % (prefix, hi["text"][:24], hi["fs"], lo["text"][:24], lo["fs"], diff, PEER_BOX_FONTSIZE_DIFF_PX)
            )

    row_groups = []
    for b in boxes:
        if b["idx"] in in_col_grid:
            continue
        for g in row_groups:
            ref = g[0]
            if (abs(b["w"] - ref["w"]) <= PEER_BOX_SIZE_TOL_PX
                    and abs(b["h"] - ref["h"]) <= PEER_BOX_SIZE_TOL_PX
                    and abs(b["cy"] - ref["cy"]) <= PEER_BOX_ALIGN_TOL_PX):
                g.append(b)
                break
        else:
            row_groups.append([b])

    for g in row_groups:
        if len(g) < 2:
            continue
        hi = max(g, key=lambda b: b["fs"])
        lo = min(g, key=lambda b: b["fs"])
        diff = hi["fs"] - lo["fs"]
        if diff >= PEER_BOX_FONTSIZE_DIFF_PX - 1e-6:
            issues.append(
                "%s[동급 박스 글자 크기 불일치] 같은 행 동급 박스 %r(%.2fpx) 와 %r(%.2fpx) 의 "
                "글자 크기 차이가 %.2fpx >= %.1fpx — 같은 행·위계 박스의 font-size 를 통일할 것"
                % (prefix, hi["text"][:24], hi["fs"], lo["text"][:24], lo["fs"], diff, PEER_BOX_FONTSIZE_DIFF_PX)
            )
    return issues


# ── §4-2. SVG 유니코드 영문 아래/위첨자 금지 (`svg_unicode_sub_issues`) ───────────────────
# 무엇을 재나: SVG `<text>` 안의 유니코드 영문 첨자(`[ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓⁿⁱ]`).
# 문턱과 근거: 0건 — 수학 세리프 폰트에 글리프가 없어 고딕 대체 폰트로 깨지고 자간이 벌어진다.
#   단, 유니코드 숫자 위첨자(`²³`)는 이탤릭 충돌 검사(`italic_superscript_kerning_issues`)가 따로 본다.
# 못 보는 것: `<text>` 바깥 `aria-label` 의 음성 안내 문자열.
_SVG_UNICODE_LETTER_SUB_RE = re.compile(r"[ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓⁿⁱ]")


def svg_unicode_sub_issues(svg_or_fig_id, svg=None):
    """SVG `<text>` 내 유니코드 영문 아래/위첨자(`[ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓⁿⁱ]`)를 차단한다. 순수 함수."""
    if svg is None:
        fig_id, svg = "", svg_or_fig_id
    else:
        fig_id = str(svg_or_fig_id or "")
    if not svg:
        return []
    prefix = (fig_id + ": ") if fig_id else ""
    out = []
    for t in _svg_texts(_drawable(svg)):
        chars = sorted(set(_SVG_UNICODE_LETTER_SUB_RE.findall(t["s"])))
        if chars:
            out.append(
                "%s[SVG 유니코드 영문 첨자 금지] %r 에 유니코드 영문 첨자(%s)가 있다 — "
                "고딕 대체 폰트 깨짐을 막기 위해 정식 `<tspan dy='...' font-size='...'>` + 음수 `dy` 복귀로 조판할 것"
                % (prefix, t["s"].strip()[:40], "".join(chars))
            )
    return out


# ── §6-3. 이탤릭 변수 직후 정체 유니코드 위첨자 충돌 차단 (`italic_superscript_kerning_issues`) ─
# 무엇을 재나: `<tspan font-style='italic'>...R</tspan>²` 처럼 오른쪽으로 기운 이탤릭 영문자
#   바로 뒤에 `dx` 여백이나 `<tspan>` 없이 맨 유니코드 `²`/`³` 가 붙어 글자가 겹치는 자리.
# 문턱과 근거: 0건 — `fig-03-fcc-planes`(6건) · `fig-09-griffith-energy`(1건) 실측 7건 전량 적발.
# 못 보는 것: `<text font-style='italic'>R²</text>` 처럼 부모 전체가 이탤릭인 경우.
_ITALIC_SUPERSCRIPT_COLLISION_RE = re.compile(
    r"<tspan\b[^>]*font-style\s*=\s*['\"]italic['\"][^>]*>[^<]*[A-Za-z]</tspan>[²³]"
)


_SVG_SI_UNIT_MIDDOT_RE = re.compile(
    r"(?:^|[\s(/\[0-9])(?:[kMGTmμµnp]?[NVWAJCPKΩ]|kg|Pa|Hz|mol|rad|sr|bar|atm|cal|Btu|lb|ft|in|hp|mm|cm|km|dm|m|g|s|h|K|L|C|F|H|T|S|Wb|cd|lm|lx)"
    r"\s*·\s*"
    r"(?:[kMGTmμµnp]?[NVWAJCPKΩ]|kg|Pa|Hz|mol|rad|sr|bar|atm|cal|Btu|lb|ft|in|hp|mm|cm|km|dm|m|g|s|h|K|L|C|F|H|T|S|Wb|cd|lm|lx|°C|℃)"
    r"(?:[\s²³⁰¹⁴⁵⁶⁷⁸⁹⁻^/)\],;]|$)"
)
_SVG_HANGUL_RE = re.compile(r"[가-힣]")


def svg_non_unit_middot_issues(svg_or_fig_id, svg=None):
    """SVG `<text>` 안의 비단위 가운뎃점(`·`)을 차단한다(SI 복합 단위 `N·m`, `W/m·K` 등은 허용). 순수 함수."""
    if svg is None:
        fig_id, svg = "", svg_or_fig_id
    else:
        fig_id = str(svg_or_fig_id or "")
    if not svg:
        return []
    prefix = (fig_id + ": ") if fig_id else ""
    out = []
    for t in _svg_texts(_drawable(svg)):
        s = t["s"]
        if "·" not in s:
            continue
        bad = False
        for m in re.finditer(r"·", s):
            ctx = s[max(0, m.start() - 12):min(len(s), m.start() + 13)]
            if not _SVG_SI_UNIT_MIDDOT_RE.search(ctx):
                bad = True
                break
        if bad:
            out.append(
                "%s[SVG 비단위 가운뎃점 금지] %r — 수식·라벨 나열에 가운뎃점(·) 대신 쉼표(, )·줄바꿈·괄호를 사용할 것"
                % (prefix, s.strip()[:45])
            )
    return out


def svg_hangul_sqrt_parts_issues(svg_or_fig_id, svg=None):
    """한글과 `√`가 섞인 SVG `<text>`에 `data-math-parts` 속성이 없으면 차단한다. 순수 함수."""
    if svg is None:
        fig_id, svg = "", svg_or_fig_id
    else:
        fig_id = str(svg_or_fig_id or "")
    if not svg:
        return []
    prefix = (fig_id + ": ") if fig_id else ""
    out = []
    for t in _svg_texts(_drawable(svg)):
        s = t["s"]
        if "√" in s and _SVG_HANGUL_RE.search(s) and "data-math-parts" not in (t.get("raw") or ""):
            out.append(
                "%s[SVG 한글+√ data-math-parts 누락] %r — 근호 지붕선 조판을 위해 `<text data-math-parts='1'>` 및 `<tspan>` 분리 필수"
                % (prefix, s.strip()[:45])
            )
    return out


def italic_superscript_kerning_issues(svg_or_fig_id, svg=None):
    """이탤릭 `<tspan>` 영문자 직후 맨 유니코드 `²`/`³` 가 붙는 커닝 충돌을 차단한다. 순수 함수."""
    if svg is None:
        fig_id, svg = "", svg_or_fig_id
    else:
        fig_id = str(svg_or_fig_id or "")
    if not svg:
        return []
    prefix = (fig_id + ": ") if fig_id else ""
    out = []
    for m in _ITALIC_SUPERSCRIPT_COLLISION_RE.finditer(_drawable(svg)):
        out.append(
            "%s[이탤릭 위첨자 충돌] %r — 기울어진 이탤릭 영문자 뒤에 맨 유니코드 위첨자가 겹친다. "
            "`<tspan dx='1.5' dy='-5.5' font-size='...'>2</tspan><tspan dy='5.5'>` 로 커닝 보정할 것"
            % (prefix, m.group(0))
        )
    return out


# ── §5-1. 3D 단위정·육면체 은선 일관성 검사 (`cube_hidden_edge_issues`) ───────────────────
# 무엇을 재나:
#   ⑴ 12모서리 3D 육면체 와이어프레임(`V=8, E=12`, 3평행방향 `[4,4,4]`)에 파선 은선이 0개인 Necker 착시.
#   ⑵ 18모서리 3D 육각기둥(HCP) 와이어프레임(`V=12, E=18`, `[4,4,4,6]`)에 파선 은선이 0개인 경우.
#   ⑶ 불투명 채움 면이 없는 투명 9모서리 3D 육면체(`V=7, E=9`, `[3,3,3]`)에서 뒤쪽 파선 은선 3개가
#      통째로 누락된 경우(체심 대각선이 연결된 CsCl 등 `deg>=6` 중심 허브는 제거 후 판정).
# 문턱과 근거: 꼭짓점 병합 반경 3.0px · 평행 방향 허용 ±6° — 불투명 공작물 블록 오탐 0건,
#   `fig-metal-cells`·`fig-03-lattice-params`·`fig-03-ax-cells(CsCl)`·`fig-q04-bcc-planes`·
#   `fig-q01-slip-system`·`fig-11-bain` 등 3D 단위정 결함을 정확히 적발한다.
# 못 보는 것: `<path>` 에 곡선(`C/Q/A`)을 섞은 투시 상자 · 불투명 면으로 덮인 일반 솔리드 블록.
def _cube_dir_clusters(edges, verts, tol_deg=6.0):
    clusters = []
    for u, v, _ in edges:
        dx, dy = verts[v][0] - verts[u][0], verts[v][1] - verts[u][1]
        if math.hypot(dx, dy) < 8.0:
            continue
        ang = math.degrees(math.atan2(dy, dx)) % 180.0
        for c in clusters:
            diff = abs(ang - c[0])
            if min(diff, 180.0 - diff) <= tol_deg:
                c[1] += 1
                break
        else:
            clusters.append([ang, 1])
    return clusters


def cube_hidden_edge_issues(svg_or_fig_id, svg=None):
    """3D 단위정·육면체·육각기둥(HCP) 와이어프레임의 뒤쪽 파선 은선 누락을 차단한다. 순수 함수."""
    if svg is None:
        fig_id, svg = "", svg_or_fig_id
    else:
        fig_id = str(svg_or_fig_id or "")
    if not svg:
        return []
    prefix = (fig_id + ": ") if fig_id else ""
    svg_d = _drawable(svg)
    excl = [(s, e) for s, e, _ in _tagged_group_spans(svg_d, ("dim", "measure", "leader", "callout"))]

    def in_excl(pos):
        return any(s <= pos < e for s, e in excl)

    raw_lines = []
    filled_face_boxes = []
    for m in re.finditer(r"<line([^>]*?)/?>", svg_d):
        if in_excl(m.start()):
            continue
        a = m.group(1)
        stroke = (_effective(svg_d, m.start(), a, "stroke", "none") or "none").strip().lower()
        if stroke in ("", "none"):
            continue
        dash = (_effective(svg_d, m.start(), a, "stroke-dasharray", "") or "").strip().lower()
        is_dash = bool(dash and dash != "none")
        try:
            x1, y1 = float(_attr(a, "x1", "0")), float(_attr(a, "y1", "0"))
            x2, y2 = float(_attr(a, "x2", "0")), float(_attr(a, "y2", "0"))
        except ValueError:
            continue
        mat = _element_matrix(svg_d, m.start(), a)
        x1, y1, x2, y2 = _moved(mat, [(x1, y1, x2, y2)])[0]
        if math.hypot(x2 - x1, y2 - y1) >= 10.0:
            raw_lines.append((x1, y1, x2, y2, is_dash))

    for m in re.finditer(r"<path([^>]*?)/?>", svg_d):
        if in_excl(m.start()):
            continue
        a = m.group(1)
        dstr = _attr(a, "d", "") or ""
        if not dstr or _is_triangle_path(dstr, True) or re.search(r"[CcSsQqTtAa]", dstr):
            continue
        fill = (_effective(svg_d, m.start(), a, "fill", "none") or "none").strip().lower()
        stroke = (_effective(svg_d, m.start(), a, "stroke", "none") or "none").strip().lower()
        mat = _element_matrix(svg_d, m.start(), a)
        segs = _moved(mat, _path_polyline(dstr))
        if fill not in ("", "none", "transparent") and re.search(r"[Zz]", dstr):
            try:
                fop = float(_effective(svg_d, m.start(), a, "fill-opacity", "1") or "1")
            except ValueError:
                fop = 1.0
            if fop >= 0.6 and segs:
                xs = [p for s in segs for p in (s[0], s[2])]
                ys = [p for s in segs for p in (s[1], s[3])]
                filled_face_boxes.append((min(xs), min(ys), max(xs), max(ys)))
            continue
        if stroke in ("", "none"):
            continue
        dash = (_effective(svg_d, m.start(), a, "stroke-dasharray", "") or "").strip().lower()
        is_dash = bool(dash and dash != "none")
        for x1, y1, x2, y2 in segs:
            if math.hypot(x2 - x1, y2 - y1) >= 10.0:
                raw_lines.append((x1, y1, x2, y2, is_dash))

    if len(raw_lines) < 9:
        return []

    verts = []

    def vid(pt):
        for idx, v in enumerate(verts):
            if math.hypot(pt[0] - v[0], pt[1] - v[1]) <= 3.0:
                return idx
        verts.append(pt)
        return len(verts) - 1

    edge_map = {}
    for x1, y1, x2, y2, is_dash in raw_lines:
        u, v = vid((x1, y1)), vid((x2, y2))
        if u != v:
            k = (min(u, v), max(u, v))
            edge_map[k] = edge_map.get(k, False) or is_dash

    adj = {i: set() for i in range(len(verts))}
    for (u, v) in edge_map:
        adj[u].add(v)
        adj[v].add(u)

    def _check_component(comp_v, comp_e):
        sub_adj = {v: set() for v in comp_v}
        for u, v, _ in comp_e:
            sub_adj[u].add(v)
            sub_adj[v].add(u)
        # 체심 원자(deg >= 6 허브, 예: CsCl 8개 내부 대각선)를 떼어 내 외곽 육면체만 판정한다.
        hubs = {v for v, nbs in sub_adj.items() if len(nbs) >= 6}
        if hubs:
            rem_e = [(u, v, d_) for u, v, d_ in comp_e if u not in hubs and v not in hubs]
            rem_adj = {v: set() for v in comp_v if v not in hubs}
            for u, v, _ in rem_e:
                rem_adj[u].add(v)
                rem_adj[v].add(u)
            rem_v = [v for v, nbs in rem_adj.items() if nbs]
            if len(rem_v) >= 7:
                comp_v, comp_e, sub_adj = rem_v, rem_e, {v: rem_adj[v] for v in rem_v}

        degs = sorted(len(sub_adj[v]) for v in comp_v)
        n_dash = sum(1 for _, _, d_ in comp_e if d_)
        dirs = _cube_dir_clusters(comp_e, verts)
        if len(comp_v) == 8 and len(comp_e) == 12 and degs == [3] * 8:
            if sorted(c[1] for c in dirs) == [4, 4, 4] and n_dash == 0:
                return (
                    prefix + "[3D 육면체 은선 누락] 12모서리 육면체 와이어프레임이 전부 실선이다"
                    "(은선 파선 0개 → Necker 착시) — 뒤쪽 가려진 모서리 3개를 연한 파선(stroke-dasharray)으로 구분할 것"
                )
        elif len(comp_v) == 12 and len(comp_e) == 18 and degs == [3] * 12:
            if sorted(c[1] for c in dirs) == [4, 4, 4, 6] and n_dash == 0:
                return (
                    prefix + "[3D 육각기둥 은선 누락] 18모서리 육각기둥(HCP) 와이어프레임이 전부 실선이다 — "
                    "뒤쪽 가려진 모서리를 연한 파선(stroke-dasharray)으로 구분할 것"
                )
        elif len(comp_v) == 7 and len(comp_e) == 9 and degs == [2, 2, 2, 3, 3, 3, 3]:
            if sorted(c[1] for c in dirs) == [3, 3, 3] and n_dash == 0:
                xs = [verts[v][0] for v in comp_v]
                ys = [verts[v][1] for v in comp_v]
                cx, cy = 0.5 * (min(xs) + max(xs)), 0.5 * (min(ys) + max(ys))
                has_opaque_face = any(
                    bx0 <= cx <= bx1 and by0 <= cy <= by1
                    for bx0, by0, bx1, by1 in filled_face_boxes
                )
                if not has_opaque_face:
                    return (
                        prefix + "[3D 육면체 뒷모서리 누락] 투명 3차원 육면체 와이어프레임이 앞쪽 9모서리만 있고 "
                        "뒤쪽 파선 은선 3개가 빠졌다 — 뒤쪽 꼭짓점에서 뻗는 은선 3개를 연한 파선(stroke-dasharray)으로 복원할 것"
                    )
        return None

    seen = set()
    issues = []
    for i in range(len(verts)):
        if i in seen:
            continue
        q = [i]
        seen.add(i)
        comp_v = []
        while q:
            cur = q.pop()
            comp_v.append(cur)
            for nb in adj[cur]:
                if nb not in seen:
                    seen.add(nb)
                    q.append(nb)
        if len(comp_v) < 7:
            continue
        cv_set = set(comp_v)
        comp_e = [(u, v, d_) for (u, v), d_ in edge_map.items() if u in cv_set and v in cv_set]
        hit = _check_component(comp_v, comp_e)
        if hit:
            issues.append(hit)
    return issues


# 같은 그림을 검사마다 다시 파싱하던 뿌리들 — 위 `_memo_parse` 독스트링 참고. 함수 정의가 모두 끝난 뒤에 감싸야
#   모듈 안의 호출도 감싼 쪽을 부른다(이름으로 찾으므로).
_svg_texts = _memo_parse(_svg_texts)
_svg_segments = _memo_parse(_svg_segments)
_svg_filled_shapes = _memo_parse(_svg_filled_shapes)
_svg_opaque_shapes_ordered = _memo_parse(_svg_opaque_shapes_ordered)
_path_pieces = _memo_parse(_path_pieces)
