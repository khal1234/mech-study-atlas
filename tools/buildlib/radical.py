"""Restricted inputs for SVG math. Only explicit operands can resolve ambiguous notation."""
import html
import json
import re
import xml.etree.ElementTree as _ET

_SIMPLE = re.compile(r'(?:[0-9]+(?:\.[0-9]+)?[a-zA-Z]?|[a-zA-Z](?:_[a-zA-Z0-9])?)')
_FACTOR = re.compile(r'([0-9]+(?:\.[0-9]+)?|[a-zA-ZΔπκρζ])(_[a-zA-Z0-9]|_\{[a-zA-Z]{2,8}\}|₁|₂|∞)?(²|⁻¹)?|([-−+·:])|( )')
_ROOT = re.compile(r'√(?:\(([^()]*)\)|([0-9]+(?:\.[0-9]+)?))')
_HANGUL_RE = re.compile(r'[가-힣]')
_TEXT_ELEM_RE = re.compile(r'<text\b([^>]*)>(.*?)</text>', re.S)


def valid_operand(text, arg):
    if not isinstance(text, str) or not isinstance(arg, str) or not arg or len(arg) > 80:
        return False
    if _SIMPLE.fullmatch(arg):
        compact = arg.replace('_', '')
        return text in ('√' + compact, '√(' + compact + ')', '√' + arg, '√(' + arg + ')')
    if re.fullmatch(r'@[a-zA-Z]{1,6}', arg):
        return text == '√' + arg[1:]
    if text != '√(' + re.sub(r'[_{}]', '', arg) + ')' or arg != arg.strip():
        return False
    i = 0
    want_factor = True
    while i < len(arg):
        token = _FACTOR.match(arg, i)
        if not token:
            return False
        i = token.end()
        if token[5]:
            continue
        if token[4] and want_factor:
            return False
        want_factor = bool(token[4])
    return not want_factor


def automatic(text):
    """A bare number or an unambiguous printed group. Keep prose and spacing intact."""
    runs = []
    end = 0
    for m in _ROOT.finditer(text):
        arg = m[1] or m[2]
        if (not valid_operand(m[0], arg) or '√' in text[end:m.start()] or
            (m[2] and re.match(r'[.0-9a-zA-Z_²³₀-₉⁻/]', text[m.end():])) or
            (m[1] and re.search(r'[a-zA-Z]{2}|[_{}:∞]|[0-9][A-Za-z]', arg))):
            return None
        if end < m.start():
            runs.append(text[end:m.start()])
        runs.append([m[0], arg])
        end = m.end()
    if not end or '√' in text[end:]:
        return None
    if end < len(text):
        runs.append(text[end:])
    return runs if len(runs) <= 48 else None


def spans_ok(t):
    shift = 0
    for child in t:
        if child.tag.split('}')[-1] != 'tspan' or len(child) or any(k in child.attrib for k in ('x', 'y', 'dx', 'rotate', 'textLength')):
            return False
        base = child.get('baseline-shift')
        dy = child.get('dy', '0')
        if base not in (None, 'sub') or not re.fullmatch(r'-?[0-9]+(?:\.[0-9]+)?', dy):
            return False
        delta = float(dy)
        if delta < 0:
            if not shift or abs(delta + shift) > .01 or base:
                return False
            shift = 0
        elif delta > 0 or base == 'sub':
            if shift or delta > 6 or not re.fullmatch(r'[a-zA-Z0-9]{1,8}', child.text or ''):
                return False
            shift = delta
    return True


# Progress keys historically hash raw exercise SVG strings. New pronunciation
# and radical metadata do not change a problem or its answer. Keep every other
# byte, including the fallback text. Release and figure hashes use the full SVG.
def progress_content(node):
    if isinstance(node, list):
        return [progress_content(x) for x in node]
    if not isinstance(node, dict):
        return node
    out = {k: progress_content(x) for k, x in node.items()}
    svg = node.get('svg')
    if isinstance(svg, str) and 'data-math-parts' in svg:
        def strip(match):
            tag = match[0]
            if not re.search(r'\sdata-math-parts\s*=', tag):
                return tag
            return re.sub(r"""\s+(?:data-math-parts|aria-label)\s*=\s*(?:"[^"]*"|'[^']*')""", '', tag)
        out['svg'] = re.sub(r'<text\b[^>]*>', strip, svg)
    return out


def korean_radical_aria(text):
    """한글+근호(`√`) 혼합 `<text>` 의 기본 한국어 읽기 이름(`aria-label`)을 만든다. 순수 함수."""
    if not isinstance(text, str):
        return ''
    out = re.sub(r'√\(([^()]+)\)', r'루트 \1', text)
    out = re.sub(r'√([0-9]+(?:\.[0-9]+)?)', r'루트 \1', out)
    return re.sub(r'\s+', ' ', out).strip()


def annotate_korean_radicals(svg):
    """한글과 `√` 가 함께 들어간 `<text>` 에 명시적 `data-math-parts` 와 `aria-label` 을 자동 부여한다.

    무엇을 하나: `markSvgMath` 의 `!/[가-힣]/` 분기에 걸려 근호 지붕선(vinculum)에서 누락되는
      한글+`√` 혼합 라벨(`(대각선 4R = a√2)`, `c 축이 a 축의 √2 배` 등)에 대해 `automatic()` 과
      `spans_ok()` 를 모두 통과하는 경우에만 안전한 `data-math-parts` · `aria-label` 속성을 주입한다.
    못 보는 것: `automatic()` 이 거부하는 모호한 문자 근호(`√x` 등 — 사람이 직접 `data-math-parts` 작성).
    """
    if not isinstance(svg, str) or '√' not in svg or not _HANGUL_RE.search(svg):
        return svg

    def _annotate(match):
        attrs, inner = match.group(1), match.group(2)
        if 'data-math-parts' in attrs:
            return match.group(0)
        plain = html.unescape(re.sub(r'<[^>]+>', '', inner))
        if '√' not in plain or not _HANGUL_RE.search(plain):
            return match.group(0)
        parts = automatic(plain)
        if not parts:
            return match.group(0)
        try:
            elem = _ET.fromstring(f'<text{attrs}>{inner}</text>')
        except _ET.ParseError:
            return match.group(0)
        if not spans_ok(elem):
            return match.group(0)
        encoded = html.escape(json.dumps(parts, ensure_ascii=False, separators=(',', ':')), quote=True)
        extra = f" data-math-parts='{encoded}'"
        if not re.search(r'\baria-label\s*=', attrs):
            aria = html.escape(korean_radical_aria(plain), quote=True)
            extra += f" aria-label='{aria}'"
        return f'<text{attrs}{extra}>{inner}</text>'

    return _TEXT_ELEM_RE.sub(_annotate, svg)
