"""V2 단일 수식 컴파일러 — 화면 · 파일로 나가기 직전의 모든 수식이 이 하나를 거친다(장 빌드 · 교재풀이 · 문서 렌더러).

    from v2.mathc import normalize, compile_text, compile_doc
    python tools/v2/mathc.py --sample <math-all.json> [--limit N]   ← 바뀌는 수식을 전/후로 찍어 사람이 훑는다

무엇을 하나(데이터 파일은 안 고치고 출력만 바꾼다):
  ⑴ 수식 안 슬래시 a/b → \\frac{a}{b}. 지수 · 첨자 안(`x^{1/3}` · `(-1/2)^n` · `_{L/2}`)도 바꾼다.
     안 바꾸는 것: \\text · \\mathrm · \\operatorname 안(단위 글자) · 상대 첨자(`v_{B/A}` — 첨자 안 양쪽이 글자 1~3개)
     · 단위 꼴(양쪽이 UNIT 표의 단위이고 왼쪽 앞이 숫자 · 공백 · `\\,`).
  ⑵ KaTeX 가 못 읽는 꼴을 같은 뜻으로: `\\text{N·m}`(KaTeX 가 \\cdotp 로 바꿔 오류) → `\\text{N}\\cdot\\text{m}` ·
     `\\cancelto{X}{Y}`(KaTeX 에 없음) → `\\underbrace{\\cancel{Y}}_{X}` · `\\,^{…}`(간격 명령에 첨자) → `\\,{}^{…}` ·
     `_\\dot{x}`(중괄호 없는 꾸밈 첨자) → `_{\\dot{x}}`.
문턱과 근거: UNIT 표와 상대 첨자 길이(1~3) — 고른 값. 2026-11-26 전수(서로 다른 수식 89,598개)에서 슬래시가 남은 1,494종을 훑어 정했다.
못 보는 것: 산문(수식 밖) 슬래시 · SVG 안 글자 · 뜻으로만 가를 수 있는 한 글자 단위(m/s 가 단위인지 질량/변위인지 —
  앞이 숫자면 단위로 본다).
"""
import argparse
import io
import json
import re
import sys

BS = "\\"
UNIT = {"m", "s", "kg", "g", "N", "kN", "MN", "mN", "J", "kJ", "MJ", "W", "kW", "MW", "K", "mol", "kmol", "Pa", "kPa", "MPa", "GPa",
        "rad", "min", "h", "hr", "L", "mm", "cm", "km", "μm", "nm", "Hz", "kHz", "V", "kV", "mV", "A", "mA", "Ω", "kΩ", "MΩ",
        "°C", "°F", "℃", "R", "lbm", "lbf", "ft", "in", "psi", "Btu", "rpm", "kWh", "day", "yr", "cal", "kcal", "atm", "bar",
        "deg", "cycle", "rev", "mL", "dB", "bit", "bits", "byte", "bytes", "%", "in.", "ft."}
TEXT_CMDS = ("text", "mathrm", "operatorname", "textrm", "textbf", "textit", "mbox")
SPACING_SUP = re.compile(r"(\\[,;:! ])\s*([\^_])")
BARE_ACCENT_SUB = re.compile(r"([_^])\\(dot|ddot|hat|vec|bar|tilde|overline)\{")


def _match_close(s, i, op="{", cl="}"):
    """s[i] == op 인 자리의 짝 닫힘 인덱스 — 없으면 -1."""
    depth = 0
    for j in range(i, len(s)):
        c = s[j]
        if c == BS:
            continue
        if c == op and (j == 0 or s[j - 1] != BS):
            depth += 1
        elif c == cl and (j == 0 or s[j - 1] != BS):
            depth -= 1
            if depth == 0:
                return j
    return -1


def _match_open(s, j, op="{", cl="}"):
    depth = 0
    for i in range(j, -1, -1):
        c = s[i]
        if c == cl and (i == 0 or s[i - 1] != BS):
            depth += 1
        elif c == op and (i == 0 or s[i - 1] != BS):
            depth -= 1
            if depth == 0:
                return i
    return -1


def _text_ranges(s):
    """\\text{…} 류 안쪽 범위 — 슬래시 변환에서 뺀다."""
    out = []
    for m in re.finditer(r"\\(" + "|".join(TEXT_CMDS) + r")\s*\{", s):
        j = _match_close(s, m.end() - 1)
        if j > 0:
            out.append((m.start(), j))
    return out


ARG_CMDS = {"mathcal", "mathbf", "mathrm", "mathsf", "boldsymbol", "dot", "ddot", "bar", "vec", "hat", "tilde",
            "overline", "sqrt", "mathit"}
STOP_CMDS = {"int", "iint", "oint", "sum", "prod", "lim", "le", "ge", "leq", "geq", "approx", "ne", "neq", "to",
             "Rightarrow", "rightarrow", "Leftarrow", "iff", "implies", "cdot", "times", "pm", "mp", "quad", "qquad",
             "left", "right", "equiv", "sim", "propto", "in", "subset", "cup", "cap", "mid"}


def _term_back(s, j):
    """s[j] 에서 왼쪽으로 곱 항 하나의 시작 — 최상위의 + - = , ( { [ · 간격 명령 · 큰 연산자 · 관계 명령에서 멈춘다.
    `35000\\ln 2/18000` 의 분자를 `35000\\ln 2` 로, `\\partial h/\\partial y` 의 분자를 `\\partial h` 로 잡는다."""
    i = j
    while i >= 0:
        c = s[i]
        if c in "})]":
            op = {"}": "{", ")": "(", "]": "["}[c]
            p = _match_open(s, i, op, c)
            if p < 0:
                return None
            i = p - 1
            continue
        if c in "+-=,({[<>|&;":
            break
        if c == " " and i > 0 and s[i - 1] == BS:   # "\ " 간격
            break
        if c.isalpha() or c == ".":
            m = re.search(r"\\([A-Za-z]+)$", s[:i + 1])
            if m:
                if m.group(1) in STOP_CMDS:
                    break
                i = m.start() - 1
                continue
        if c == "," and i > 0 and s[i - 1] == BS:
            break
        i -= 1
    start = i + 1
    while start <= j and s[start] == " ":
        start += 1
    # 간격 명령(\, \; \!) 바로 뒤에서 시작하면 그 명령은 뺀다
    return start if start <= j else None


def _left_operand(s, k):
    """s[k] == '/' 의 왼쪽 피연산자 시작 인덱스와 내용(감싼 괄호 벗김 여부 포함)."""
    j = k - 1
    while j >= 0 and s[j] == " ":
        j -= 1
    if j < 0:
        return None
    c = s[j]
    if c == "}":
        i = _match_open(s, j)
        if i < 0:
            return None
        # 지수·첨자는 밑과 앞선 첨자까지 한 항이다. 문자 꼬리만 찾으면
        # \times10^{-5}의 명령 이름이나 \mathrm{x}^{2}의 지수가 분자로 떨어진다.
        if i and s[i - 1] in "^_":
            start = _term_back(s, j)
            if start is None or s[start] in "^_":
                return None
            opening = re.search(r"\\(?:left|bigl|Bigl)$", s[:start])
            if opening and s[start] in "([":
                start = opening.start()
            return start, s[start:j + 1], False
        # \frac{..}{..} · \sqrt{..} 처럼 앞에 붙은 것까지 한 덩이로
        start = i
        while start > 0 and s[start - 1] == "}":
            p = _match_open(s, start - 1)
            if p < 0:
                break
            start = p
        m = re.search(r"(\\[A-Za-z]+|[A-Za-z0-9.]+)$", s[:start])
        if m and not s[:start].endswith(("{", "(", " ")):
            start = m.start()
            if start and s[start - 1] == BS:
                return None  # 명령어를 쪼개지 않는다
        return start, s[start:j + 1], False
    if c == ")":
        i = _match_open(s, j, "(", ")")
        if i < 0:
            return None
        start = i
        m = re.search(r"\\(left|big|Big|bigl|Bigl)$", s[:start])
        if m:
            start = m.start()
        inner = s[i + 1:j]
        if inner.endswith(BS + "right"):
            inner = inner[:-6]
        return start, inner, True
    term = _term_back(s, j)
    if term is not None and term < j:
        return term, s[term:j + 1].strip(), False
    m = re.search(r"(\\[A-Za-z]+|[A-Za-z0-9.]+|[^\x00-\x7f])$", s[:j + 1])
    if not m:
        return None
    start = m.start()
    # x^2/2 · v_0/t — 중괄호 없는 첨자 덩이면 밑글자까지 한 피연산자(안 그러면 x^{2/2} 로 읽힌다)
    if start > 0 and s[start - 1] in "^_":
        b = start - 2
        if b >= 0 and s[b] in "})":
            p = _match_open(s, b, "{" if s[b] == "}" else "(", s[b])
            if p >= 0:
                return p, s[p:j + 1], False
        mb = re.search(r"(\\[A-Za-z]+|[A-Za-z0-9.]+|[^\x00-\x7f])$", s[:start - 1])
        if mb:
            return mb.start(), s[mb.start():j + 1], False
    return start, m.group(1), False


def _right_with_scripts(s, j, end, inner=None):
    """분모 밑에 붙은 첨자를 모두 묶고, 괄호에 지수가 붙으면 괄호도 남긴다."""
    base_end = end
    while end < len(s) and s[end] in "^_":
        p = end + 1
        while p < len(s) and s[p] == " ":
            p += 1
        if p >= len(s):
            return None
        if s[p] == BS:
            mc = re.match(r"\\[A-Za-z]+", s[p:])
            if not mc:
                return None
            end = p + mc.end()
            if end >= len(s) or s[end] != "{":
                continue
            p = end
        if s[p] == "{":
            e = _match_close(s, p)
            if e < 0:
                return None
            end = e + 1
        elif s[p].isalnum():
            end = p + 1
        else:
            return None
    while end < len(s) and s[end] in "⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉":
        end += 1
    if inner is not None and end == base_end:
        return end, inner, True
    return end, s[j:end], False


def _right_operand(s, k):
    j = k + 1
    while j < len(s) and s[j] == " ":
        j += 1
    if j >= len(s):
        return None
    c = s[j]
    if c == "{":
        e = _match_close(s, j)
        return (e + 1, s[j + 1:e], False) if e > 0 else None
    if c == "(":
        e = _match_close(s, j, "(", ")")
        if e < 0:
            return None
        return _right_with_scripts(s, j, e + 1, s[j + 1:e])
    if c == BS:
        m = re.match(r"\\left\(", s[j:])
        if m:
            e = _match_close(s, j + 5, "(", ")")
            if e < 0 or not s[:e].endswith(BS + "right"):
                return None
            return _right_with_scripts(s, j, e + 1, s[j + 6:e - 6])
        m = re.match(r"\\[A-Za-z]+", s[j:])
        if not m:
            return None
        end = j + m.end()
        if m.group(0)[1:] in ARG_CMDS and end < len(s) and s[end] != "{":
            # \mathcal V · \dot m · \sqrt 2 — 중괄호 없는 인자 하나까지
            m3 = re.match(r"\s*(\\[A-Za-z]+|[A-Za-z0-9])", s[end:])
            if m3:
                end += m3.end()
        while end < len(s) and s[end] == "{":   # \sqrt{..} \frac{..}{..}
            e = _match_close(s, end)
            if e < 0:
                break
            end = e + 1
        if m.group(0) == BS + "partial":
            # \partial y · \partial x^2 — 미분 기호는 뒤 변수까지 한 덩이
            m2 = re.match(r"\s*([A-Za-z](?:\^\{[^{}]*\}|\^\d)?|\{[^{}]*\})", s[end:])
            if m2:
                end += m2.end()
        return _right_with_scripts(s, j, end)
    m = re.match(r"-?[A-Za-z0-9.]+", s[j:])
    if not m:
        m = re.match(r"[^\x00-\x7f]", s[j:])
        if not m:
            return None
    return _right_with_scripts(s, j, j + m.end())


def _inside_subscript(s, k):
    """k 가 _{…} 안인가 — 상대 첨자 판정용."""
    depth = 0
    for i in range(k - 1, -1, -1):
        c = s[i]
        if c == "}":
            depth += 1
        elif c == "{":
            if depth == 0:
                return i > 0 and s[i - 1] == "_"
            depth -= 1
    return False


def _unwrap_unit_cmd(t):
    t = t.strip()
    while len(t) >= 2 and ((t[0] == "{" and t[-1] == "}") or (t[0] == "(" and t[-1] == ")")):
        inner = t[1:-1].strip()
        if t[0] == "{" and ("{" in inner and "}" not in inner):
            break
        t = inner
    m = re.match(r"^\\(?:mathrm|text|textrm|operatorname)\s*\{([^{}]*)\}$", t)
    if m:
        t = m.group(1).strip()
    return t


def _is_unit_atom(tok):
    t = _unwrap_unit_cmd(tok)
    t = re.sub(r"(?:\^\{?-?\d+\}?|[²³]+)$", "", t).strip()
    t = _unwrap_unit_cmd(t)
    return t in UNIT


def _is_unit_expr(tok):
    """단일 단위 또는 곱 구분자(·, ⋅, \\cdot, \\,, 공백)로 묶인 복합 단위인지 판정한다."""
    t = _unwrap_unit_cmd(tok)
    if not t:
        return False
    if _is_unit_atom(t):
        return True
    parts = [p for p in re.split(r"(?:\s*(?:·|⋅|\\cdot|\\,|\\;|\\ )\s*|\s+)", t) if p]
    return len(parts) > 1 and all(_is_unit_atom(p) for p in parts)


def _is_unit_numerator(s, ls, k, lv):
    """슬래시 왼쪽 피연산자가 단위(또는 수치+단위)인지 판정한다."""
    before = s[:ls].rstrip()
    if _is_unit_expr(lv) and (before.endswith((BS + ",", BS + " ", "~")) or re.search(r"[\d}\[(]\s*$", s[:ls]) or before == ""):
        return True
    # "0.01200 kg", "−0.0861 kJ", "0.00200 1" (1/m 역수 단위), "4 m²" 등 수치+단위(또는 '1')
    m_num_u = re.match(r"^(?:[+−-]?(?:\d[\d,]*(?:\.\d+)?|\.\d+)(?:\s*(?:\\times|\\cdot)\s*10\^\{?-?\d+\}?)?|[+−-]?10\^\{?-?\d+\}?)(?:\s+|\\,|\\;|~)+(.+)$", lv)
    if m_num_u:
        tail = m_num_u.group(1).strip()
        if tail == "1" or _is_unit_expr(tail):
            return True
    if lv.strip() == "1" and (before == "" or before.endswith((BS + ",", BS + " ", "~")) or re.search(r"[\d}\[(]\s*$", s[:ls])):
        return True
    # "3.00\times10^{-4}\,\mathrm{m}^{3}/\mathrm{s}" 처럼 \mathrm{m}^{3} 끝이나 \mathrm{kmol}(air)/\mathrm{kmol}(fuel) 같은 경우
    left_ctx = s[:k].rstrip()
    m_tail_cmd = re.search(r"\\(?:mathrm|text)\s*\{([^{}]+)\}\s*\^\{?-?\d+\}?$", left_ctx)
    if not m_tail_cmd:
        m_tail_cmd = re.search(r"\\(?:mathrm|text)\s*\{([^{}]+)\}(?:[²³]+)?$", left_ctx)
    if m_tail_cmd and _is_unit_expr(m_tail_cmd.group(1)):
        return True
    m_paren = re.search(r"\b([A-Za-z]+)\s*\([^()]+\)$", left_ctx)
    if m_paren and _is_unit_atom(m_paren.group(1)):
        return True
    return False


_QUANTITY_NUMBER = (r"(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)"
                    r"(?:\s*(?:\\times|\\cdot)\s*10\^(?:\{[+−-]?\d+\}|\d))?")
_QUANTITY_UNIT = r"(?:\\(?:mathrm|text|textrm)\{[^{}]+\}|[A-Za-zμΩ°℃]+)(?:\^(?:\{[+−-]?\d+\}|\d)|[²³])?"
_QUANTITY = _QUANTITY_NUMBER + r"(?:\s|\\[,;:! ]|~)*(" + _QUANTITY_UNIT + ")"
_QUANTITY_LEFT = re.compile(r"(?<![\w.^])" + _QUANTITY + r"\s*$")
_QUANTITY_RIGHT = re.compile(r"\s*[-+−]?" + _QUANTITY)


def _quantity_pair(s, k):
    """수치와 단위가 양쪽에 있으면 단위만 떼거나 분모 단위를 뒤에 남기지 않는다."""
    right = _QUANTITY_RIGHT.match(s, k + 1)
    if not right:
        return None
    left = _QUANTITY_LEFT.search(s, 0, k)
    if not left:
        return None
    for atom in (left[1], right[1]):
        # 명시한 한 글자 접두어끼리 단위를 생략하는 경우도 있다(mA와 pA의 비).
        if not (_is_unit_expr(atom) or (atom.startswith(BS) and
                re.fullmatch(r"[A-Za-zμ]", _unwrap_unit_cmd(atom)))):
            return None
    if re.match(r"\s*(?:[/·⋅×^_]|\\(?:cdot|times|mathrm|text|textrm)\b)", s[right.end():]):
        raise ValueError(r"연속된 곱과 나눗셈은 \frac{분자와 단위}{분모와 단위}로 범위를 지정하세요.")
    return (left.start(), left[0].strip(), False), (right.end(), right[0].strip(), False)


def convert_slashes(s):
    """수식 한 덩이의 슬래시 분수를 \\frac 로 — 바꾼 횟수와 함께."""
    n = 0
    guard = 0
    k = 0
    while True:
        guard += 1
        if guard > 200:
            break
        texts = _text_ranges(s)
        k = s.find("/", k)
        if k < 0:
            break
        if any(a <= k <= b for a, b in texts) or (k > 0 and s[k - 1] == BS):
            k += 1
            continue
        L, R = _quantity_pair(s, k) or (_left_operand(s, k), _right_operand(s, k))
        if not L or not R:
            k += 1
            continue
        ls, lval, _ = L
        re_, rval, grouped = R
        lv, rv = lval.strip(), rval.strip()
        if not lv or not rv:
            k += 1
            continue
        if _inside_subscript(s, k) and all(re.fullmatch(r"[A-Za-z]{1,3}", _unwrap_unit_cmd(v)) for v in (lv, rv)):
            k += 1
            continue
        # 수치의 역온도 단위에서 °만 떼어 분모로 바꾸면 C/F가 분수 바깥에 남는다.
        if re.match(r"°(?:[CF]\b|\\(?:mathrm|text|textrm)\{[CF]\})", s[k + 1:].lstrip()) and re.search(
                r"\d(?:\^\{[+−-]?\d+\})?$", lv):
            k += 1
            continue
        rv_base = rv
        if not grouped and (_right_paren_unit := re.match(r"^([A-Za-z]+)\([^()]+\)$", rv)):
            rv_base = _right_paren_unit.group(1)
        if (_is_unit_expr(rv) or _is_unit_atom(rv_base)) and _is_unit_numerator(s, ls, k, lv):
            k += 1
            continue
        new = BS + "frac{" + lv + "}{" + rv + "}"
        s = s[:ls] + new + s[re_:]
        n += 1
        k = ls + len(new)
    return s, n


def normalize(tex):
    """KaTeX 로 그릴 수식 한 덩이(구분자 `\\(` `\\)` 없이)를 정규화한다."""
    blanks = []

    def _keep(m):
        blanks.append(m.group(0))
        return "\x00B" + str(len(blanks) - 1) + "\x00"
    t = BLANK_TOKEN.sub(_keep, tex)   # 빈칸 자리표는 뷰어가 따로 바꾼다 — 밑줄 규칙에 안 걸리게 숨긴다
    for _ in range(6):   # \text{lbm·ft·s} 처럼 점이 여럿이면 한 번에 하나씩 가른다
        t2 = re.sub(r"\\text\{([^{}]*?)·([^{}]*?)\}", lambda m: BS + "text{" + m.group(1) + "}" + BS + "cdot" + BS + "text{" + m.group(2) + "}", t)
        if t2 == t:
            break
        t = t2
    while BS + "cancelto{" in t:
        i = t.find(BS + "cancelto{")
        a0 = i + len(BS + "cancelto")
        a1 = _match_close(t, a0)
        if a1 < 0 or a1 + 1 >= len(t) or t[a1 + 1] != "{":
            break
        b1 = _match_close(t, a1 + 1)
        if b1 < 0:
            break
        x, y = t[a0 + 1:a1], t[a1 + 2:b1]
        t = t[:i] + BS + "underbrace{" + BS + "cancel{" + y + "}}_{" + x + "}" + t[b1 + 1:]
    t = t.replace(BS + "'", "'")                      # y\' — 옛 렌더러가 봐주던 프라임 앞 역슬래시
    t = re.sub(r"(?<!\\)_(?=\s*(?:\}|$))", BS + "_", t)  # area_} — 빈 첨자는 밑줄 글자로
    t = SPACING_SUP.sub(lambda m: m.group(1) + "{}" + m.group(2), t)
    while True:   # _\dot{…} — 중괄호 없는 꾸밈 첨자는 통째로 감싼다(안쪽 중괄호가 겹쳐도)
        m = BARE_ACCENT_SUB.search(t)
        if not m:
            break
        e = _match_close(t, m.end() - 1)
        if e < 0:
            break
        t = t[:m.start()] + m.group(1) + "{" + t[m.start() + 1:e + 1] + "}" + t[e + 1:]
    t, _ = convert_slashes(t)
    # 설명 첨자(R_{mix} · T_{max} · h_{in})는 바로 세운다 — KaTeX 는 첨자 글자를 기울여 변수 곱처럼 보인다.
    #   옛 뷰어는 첨자를 세워 그렸다(2026-11-26 대조). 변수 첨자(τ_{xy} · σ_{xx})는 목록에 없어 그대로 기운다.
    t = re.sub(r"_\{(" + "|".join(sorted(UPRIGHT_SUB, key=len, reverse=True)) + r")((?:,[A-Za-z0-9]+)*)\}",
               lambda m: "_{" + BS + "mathrm{" + m.group(1) + m.group(2) + "}}", t)
    return re.sub(r"\x00B(\d+)\x00", lambda m: blanks[int(m.group(1))], t)


UPRIGHT_SUB = {"mix", "in", "out", "max", "min", "gen", "avg", "rev", "act", "sat", "net", "tot", "cr", "eq", "eff",
               "ref", "atm", "gage", "abs", "sys", "surr", "rms", "stag", "rec", "dest", "cond", "conv", "rad", "th",
               "hp", "lp", "comp", "turb", "pump", "boil", "cycle", "ideal", "real", "total", "dyn", "kin", "pot",
               "fric", "loss", "air", "vap", "liq", "evap", "sol", "init", "final", "mean", "allow", "yield", "ult",
               "nom", "true", "app", "dry", "wet", "db", "wb", "dp", "fg", "fs", "CV", "cv", "CS", "cs", "in,rev",
               "out,rev", "rel", "av", "ave", "eng", "opt", "ext", "int", "crit", "elec", "mech", "shaft"}


BLANK_TOKEN = re.compile(r"___@?BLANK_\d+___")


SPAN = re.compile(r"\\\((.*?)\\\)", re.S)

# ── 풀이틀(solutionTemplate) 한글+수식 혼합 줄 정규화 (SYS-20261201-TWO-RENDERERS 2단계) ──
# 무엇을 하나: 풀이틀의 한글+수식 혼합 줄(구분자 `\(` 없이 `구할 것: 질량 유량 \dot{m}` 처럼 적은 줄)을
#   산문 조각 + `\(...\)` 인라인 수식 조각으로 가르고 수식 조각에 normalize() 를 적용한다.
#   이미 `\(` / `\[` 구분자가 있는 줄은 compile_text() 로 수식 조각만 정규화한다.
#   행렬 DSL(`:::mx` / `mat(` / `det(`)과 순수 한글 줄은 그대로 둔다.
SOLTPL_TEXT_CMD_RE = re.compile(r"\\(?:text|textrm|mathrm|mbox|operatorname|textbf|textit)\s*\{")
SOLTPL_HANGUL_RE = re.compile(r"[\uAC00-\uD7A3]")
SOLTPL_MAT_DSL_RE = re.compile(r"(^|[^A-Za-z\\])(mat|det)\(")
SOLTPL_SETUP_HEAD_RE = re.compile(r"^((?:구할 것|주어진 조건|주어진 것|조건|가정|표|기호)\s*:\s*)")
SOLTPL_ARROW_HEAD_RE = re.compile(r"^([➜→⇒•·\-]+\s*)")
SOLTPL_LINK_TOKEN = re.compile(r"\[\[(?:table:[^\]]+|(?:[^@\[\]]+@)?ch\d{2}:[^\]]+)\]\]")
SOLTPL_TWO_ARG_CMDS = frozenset(("\\frac", "\\dfrac", "\\tfrac", "\\overset", "\\underset", "\\cancelto"))


def _strip_text_cmds(s):
    """\\text{…} 류 인자를 걷은 문자열 — 수식 안 한글 라벨을 산문 한글로 오인하지 않게."""
    out = []
    i = 0
    while i < len(s):
        m = SOLTPL_TEXT_CMD_RE.match(s, i)
        if m:
            end = _match_close(s, m.end() - 1)
            if end > 0:
                i = end + 1
                continue
        out.append(s[i])
        i += 1
    return "".join(out)


def _has_prose_hangul(s):
    return bool(SOLTPL_HANGUL_RE.search(_strip_text_cmds(s)))


def _has_math_trigger(s):
    no_b = SOLTPL_LINK_TOKEN.sub("", BLANK_TOKEN.sub("", s))
    return bool(re.search(r"\\[A-Za-z]{2,}|\\[%$,;:! ]|[_^]", no_b))


def split_hangul_and_math(segment):
    """한글+수식 혼합 조각을 ('prose'|'math', text) 토큰 쌍으로 가른다.
    \\text{…}/\\mathrm{…} 안의 한글은 수식 원자로 보존하고 괄호·중괄호 짝을 깨지 않는다."""
    atoms = []
    i = 0
    n = len(segment)
    while i < n:
        ml = SOLTPL_LINK_TOKEN.match(segment, i)
        if ml:
            atoms.append(("hangul", ml.group(0)))   # 표·장 링크([[table:...]] 등)는 산문 원자로 보존
            i = ml.end()
            continue
        mb = BLANK_TOKEN.match(segment, i)
        if mb:
            atoms.append(("blank", mb.group(0)))
            i = mb.end()
            continue
        if segment[i] == BS:
            if i + 1 < n and segment[i + 1].isalpha():
                m = re.match(r"\\[A-Za-z]+", segment[i:])
                end = i + m.end()
                cmd = m.group(0)
                if cmd == BS + "sqrt" and end < n and segment[end] == "[":
                    eb = _match_close(segment, end, "[", "]")
                    if eb > 0:
                        end = eb + 1
                max_args = 2 if cmd in SOLTPL_TWO_ARG_CMDS else 1
                for _ in range(max_args):
                    k = end
                    while k < n and segment[k] == " ":
                        k += 1
                    if k < n and segment[k] == "{":
                        ec = _match_close(segment, k, "{", "}")
                        if ec > 0:
                            end = ec + 1
                        else:
                            break
                    else:
                        break
                atoms.append(("cmd", segment[i:end]))
                i = end
                continue
            elif i + 1 < n:
                atoms.append(("esc", segment[i:i + 2]))
                i += 2
                continue
        if segment[i] in "_^" and i + 1 < n and segment[i + 1] == "{":
            ec = _match_close(segment, i + 1, "{", "}")
            if ec > 0:
                atoms.append(("script", segment[i:ec + 1]))
                i = ec + 1
                continue
        if SOLTPL_HANGUL_RE.match(segment[i]):
            j = i
            while j < n and SOLTPL_HANGUL_RE.match(segment[j]):
                j += 1
            atoms.append(("hangul", segment[i:j]))
            i = j
            continue
        atoms.append(("char", segment[i]))
        i += 1

    chunks = []
    cur = []
    for kind, val in atoms:
        if kind == "hangul":
            if cur:
                chunks.append(("cand", cur))
                cur = []
            chunks.append(("hangul", [(kind, val)]))
        else:
            cur.append((kind, val))
    if cur:
        chunks.append(("cand", cur))

    out = []
    for ctype, atms in chunks:
        txt = "".join(v for _, v in atms)
        if ctype == "hangul":
            out.append(("prose", txt))
            continue
        if not _has_math_trigger(txt):
            out.append(("prose", txt))
            continue
        lead = ""
        trail = ""
        s = txt
        while True:
            before = s
            m_lead = re.match(r"^(\s*(?:[,.;:·•→⇒➜]\s*)*)", s)
            if m_lead and m_lead.group(1):
                lead += m_lead.group(1)
                s = s[len(m_lead.group(1)):]
            m_lcmd = re.match(r"^((?:\\ |\\,|\\;|\\:|\s)+)", s)
            if m_lcmd and m_lcmd.group(1):
                lead += " "
                s = s[len(m_lcmd.group(1)):]
            m_trail = re.search(r"((?:\s*[,.;:·•→⇒➜])*\s*)$", s)
            if m_trail and m_trail.group(1):
                trail = m_trail.group(1) + trail
                s = s[:len(s) - len(m_trail.group(1))]
            m_tcmd = re.search(r"((?:\\ |\\,|\\;|\\:)+)$", s)
            if m_tcmd and m_tcmd.group(1):
                trail = " " + trail
                s = s[:len(s) - len(m_tcmd.group(1))]
            if s.endswith(BS) and not s.endswith(BS + BS):
                trail = " " + trail
                s = s[:-1]
            while s.startswith("(") and s.count("(") > s.count(")"):
                lead += "("
                s = s[1:]
            while s.endswith("(") and s.count("(") > s.count(")"):
                trail = "(" + trail
                s = s[:-1]
            while s.endswith(")") and s.count(")") > s.count("("):
                trail = ")" + trail
                s = s[:-1]
            while s.startswith(")") and s.count(")") > s.count("("):
                lead += ")"
                s = s[1:]
            while s.startswith("[") and s.count("[") > s.count("]"):
                lead += "["
                s = s[1:]
            while s.endswith("]") and s.count("]") > s.count("["):
                trail = "]" + trail
                s = s[:-1]
            if s == before:
                break
        if lead:
            out.append(("prose", lead))
        if s and _has_math_trigger(s):
            out.append(("math", s))
        elif s:
            out.append(("prose", s))
        if trail:
            out.append(("prose", trail))
    return out


def _normalize_mixed_segment(rest, run_normalize=True):
    """구분자 없는 한글+수식 조각을 산문 + \\(...\\) 로 가른다."""
    toks = split_hangul_and_math(rest)
    rebuilt = []
    for kind, val in toks:
        if kind == "math":
            normed = normalize(val) if run_normalize else val
            rebuilt.append(BS + "(" + normed + BS + ")")
        else:
            rebuilt.append(val)
    return "".join(rebuilt)


def normalize_soltpl_line(line, run_normalize=True):
    """solutionTemplate 한 줄을 V2 단일 렌더러 입력으로 정규화한다."""
    if not line.strip():
        return line
    if SOLTPL_MAT_DSL_RE.search(line) or line.lstrip().startswith(":::mx"):
        return line
    if re.match(r"^\s*(?:표\s*:|\|)", line):
        return compile_text(line) if run_normalize else line
    if not _has_prose_hangul(line):
        if "[[table:" in line or "**" in line:
            return compile_text(line) if run_normalize else line
        if re.search(r"\\[\(\[]", line):
            return compile_text(line) if run_normalize else line
        return normalize(line) if run_normalize else line
    if re.search(r"\\[\(\[]", line):
        # 이미 \(…\)·\[…\] 가 있어도 그 바깥에 구분자 없는 \mathrm{…}·\frac{…}·X_a 가 섞인 줄이 있다(40줄).
        # 기존 수식 덩이는 보존(run_normalize 시 내부 정규화)하고 바깥 틈만 혼합 정규화한다.
        out = []
        pos = 0
        for m in re.finditer(r"\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]", line):
            gap = line[pos:m.start()]
            if gap:
                out.append(_normalize_mixed_segment(gap, run_normalize=run_normalize) if _has_math_trigger(gap) else gap)
            if m.group(1) is not None:
                inner = normalize(m.group(1)) if run_normalize else m.group(1)
                out.append(BS + "(" + inner + BS + ")")
            else:
                inner = normalize(m.group(2)) if run_normalize else m.group(2)
                out.append(BS + "[" + inner + BS + "]")
            pos = m.end()
        tail = line[pos:]
        if tail:
            out.append(_normalize_mixed_segment(tail, run_normalize=run_normalize) if _has_math_trigger(tail) else tail)
        return "".join(out)
    if not _has_math_trigger(line):
        return line

    parts = re.split(r"(\s+·\s+(?=(?:구할 것|주어진 조건|주어진 것|조건|가정|표|기호)\s?:))", line)
    out_parts = []
    for p in parts:
        if re.fullmatch(r"\s+·\s+", p):
            out_parts.append(p)
            continue
        prefix = ""
        rest = p
        mh = SOLTPL_SETUP_HEAD_RE.match(rest)
        if mh:
            prefix = mh.group(1)
            rest = rest[len(prefix):]
        else:
            ma = SOLTPL_ARROW_HEAD_RE.match(rest)
            if ma:
                prefix = ma.group(1)
                rest = rest[len(prefix):]
        out_parts.append(prefix + _normalize_mixed_segment(rest, run_normalize=run_normalize))
    return "".join(out_parts)


def compile_soltpl(text, run_normalize=True):
    """solutionTemplate 전체 문자열을 줄 단위로 정규화한다."""
    if not isinstance(text, str) or not text:
        return text
    return "\n".join(normalize_soltpl_line(ln, run_normalize=run_normalize) for ln in text.split("\n"))


def compile_text(text):
    """산문 + `\\(…\\)` 섞인 문자열 — 수식 덩이만 normalize."""
    if not isinstance(text, str) or BS + "(" not in text:
        return text
    return SPAN.sub(lambda m: BS + "(" + normalize(m.group(1)) + BS + ")", text)


def compile_doc(node):
    """장 JSON 같은 중첩 구조 전체 — 문자열마다 compile_text, solutionTemplate·blanks[].answer 는 compile_soltpl. 원본은 안 바꾸고 새 구조를 돌려준다."""
    if isinstance(node, str):
        return compile_text(node)
    if isinstance(node, list):
        return [compile_doc(v) for v in node]
    if isinstance(node, dict):
        out = {}
        for k, v in node.items():
            if k in ("svg",):
                out[k] = v
            elif k == "solutionTemplate" and isinstance(v, str):
                out[k] = compile_soltpl(v)
            elif k == "blanks" and isinstance(v, list):
                out[k] = [
                    {bk: (compile_soltpl(bv) if bk == "answer" and isinstance(bv, str) else compile_doc(bv))
                     for bk, bv in item.items()} if isinstance(item, dict) else compile_doc(item)
                    for item in v
                ]
            else:
                out[k] = compile_doc(v)
        return out
    return node


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("--sample", required=True)
    ap.add_argument("--limit", type=int, default=80)
    ap.add_argument("--out", default="")
    a = ap.parse_args()
    rows = json.load(io.open(a.sample, encoding="utf-8"))
    changed = []
    for tex, where, cnt in rows:
        new = normalize(tex)
        if new != tex:
            changed.append([new, where, cnt, tex])
    print("바뀌는 수식 %d종 / %d" % (len(changed), len(rows)))
    for new, where, cnt, tex in changed[:a.limit]:
        print("-", tex[:110])
        print("+", new[:110])
    if a.out:
        io.open(a.out, "w", encoding="utf-8").write(json.dumps([[r[0], r[1], r[2]] if True else r for r in
                                                              [[normalize(t), w, c] for t, w, c in rows]], ensure_ascii=False))
