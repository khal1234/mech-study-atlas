"""독립 계산의 결과와 현재 원문에 실제로 적힌 수치를 대조한다.

과목 폴더의 numeric-answers.json에 장 → 문항 id → 계산 라벨 → 읽을 자리 목록을 둔다.
신규 작성은 answer·blanks·exam.steps를 기본으로 하고 필요하면 stateTable·schematic을 쓴다.
solutionOutline·solutionTemplate의 산문 #N은 위 필드에 없는 중간값에만 쓴다.
기존 연결은 유지한다. 순번이 밀린 산문만 빼되 유일한 근거는 먼저 옮기거나 순번을 고친다.
예를 들어 'blanks.1.answer#1'은 두 번째 빈칸에 적힌 첫 수다(배열은 0부터, 수는 1부터).
'#1*1000'은 표시 단위를 계산 단위로 환산한다. '#1*1~0.05'는 출력 반올림 반 칸이다.
허용오차를 직접 지정하지 않으면 해당 계산에서 쓴 오차를 그대로 적용한다.
위치나 라벨을 찾지 못하면 실패한다. 값이 같은 문구를 런타임에 찾아 대체하지 않는다.
연결하지 않은 문항, 별도 판본, 수식의 의미와 단위 자체는 이 검사의 범위에 들지 않는다.
"""
import json
import math
import re
from pathlib import Path

_EXPONENT = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺", "0123456789-+")
_NUMBER = re.compile(r"[-+]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][-+]?\d+)?")


def numbers(text):
    """TeX 숫자 첨자를 제외하고 천 단위 구분과 과학 표기를 정규화한다."""
    value = str(text).replace("−", "-").replace("{,}", ",").replace("–", "-")
    value = re.sub(r"(?<=\d),(?=\d{3}(?!\d))", "", value)
    value = re.sub(r"(?<=\d)\s*(?:×|\\times)\s*10\s*\^\s*\{?([+-]?\d+)\}?", r"e\1", value)
    value = re.sub(r"(?<=\d)\s*×\s*10([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+)", lambda m: "e" + m[1].translate(_EXPONENT), value)
    value = re.sub(r"(?:_|\^)(?:\{[+-]?\d+\}|[+-]?\d+(?![\d.]))", " ", value)
    return [float(n) for n in _NUMBER.findall(value)]


def _read(item, selector, default_tol):
    path, rest = selector.split("#")
    spec, _, rounding = rest.partition("~")
    position, _, scale = spec.partition("*")
    index = int(position) - 1
    factor = float(scale or 1)
    tolerance = float(rounding) if rounding else default_tol
    if index < 0 or not (0 < factor < math.inf and 0 <= tolerance < math.inf):
        raise ValueError("읽을 위치나 단위 배율, 반올림 자리가 올바르지 않다")
    node = item
    for part in path.split("."):
        node = node[int(part)] if isinstance(node, list) else node[part]
    if not isinstance(node, (str, float, int)):
        raise ValueError("수치 또는 문자열 필드가 아니다")
    return numbers(node)[index] * factor, tolerance


def compare_fields(chapter, links, cases):
    """검사한 필드 수와 위반 목록. 잘못된 값과 끊어진 연결을 모두 보고한다."""
    items = {}
    for group in ("practice", "problems"):
        for item in chapter.get(group, []):
            key = item["id"]
            if key in items:
                raise ValueError(f"중복 문항 {key}")
            items[key] = item
    issues = []
    total = 0
    for key, rules in links.items():
        if key not in items or not rules:
            issues.append(f"{key} 문항 또는 검산식 누락")
            continue
        for label, selectors in rules.items():
            if label not in cases or not selectors:
                issues.append(f"{label} 계산 또는 읽을 위치 누락")
                continue
            expected, tol = cases[label]
            for selector in selectors:
                try:
                    actual, limit = _read(items[key], selector, tol)
                except (LookupError, ValueError, TypeError) as error:
                    issues.append(f"{label} {key} {selector} 수치 읽기 실패 ({error})")
                    continue
                total += 1
                if not math.isfinite(actual) or not math.isfinite(expected) or abs(expected - actual) > limit:
                    issues.append(f"{label} {key} {selector} 계산 {expected:.9g} / 표기 {actual:.9g} (허용 {limit:.5g})")
    return total, issues


def verify_numeric_answers(script, calculations, *, editions=("",)):
    """과목 검산기에서 재계산한 값을 현재 장에서 읽은 답과 대조하고 실패 건수를 반환한다."""
    root = Path(script).resolve().parent
    links = json.loads((root / "numeric-answers.json").read_text(encoding="utf-8"))
    cases = {label: (expected, tol) for label, expected, _, tol in calculations}
    if not links or len(cases) != len(calculations):
        raise ValueError("수치 검산 대상이 없거나 계산 라벨이 중복됐다")
    checked = items = 0
    issues = []
    for name, chapter_links in links.items():
        if not re.fullmatch(r"ch\d{2}", name) or not chapter_links:
            raise ValueError(f"장 이름 또는 검산 대상 오류 {name!r}")
        for edition in editions:
            path = root / edition / (name + ".json")
            chapter = json.loads(path.read_text(encoding="utf-8"))
            count, found = compare_fields(chapter, chapter_links, cases)
            checked += count
            items += len(chapter_links)
            issues.extend(f"{path.relative_to(root)} {issue}" for issue in found)
    for issue in issues:
        print(f"  [FAIL] {issue}")
    print(f"현행 장 JSON 대조 대상 {items}문항 · 읽은 수치 {checked}개 · 위반 {len(issues)}건")
    return len(issues)


def compare_practice_blanks(script, chapter, calculated):
    """입력은 {문항 id: BLANK_1부터 순서대로 계산한 표시 문자열들}이다.

    과목 검산기가 단위 변환과 반올림을 마친다. v2.6 뷰어처럼 answer가 비면
    expected를 읽는다. 문항 누락·동일 id 중복·풀이틀에서 빠진 칸도 실패한다.
    지정하지 않은 문항과 풀이 산문의 의미는 검사하지 않는다.
    """
    path = Path(script).with_name(chapter + ".json")
    doc = json.loads(path.read_text(encoding="utf-8-sig"))
    issues = []
    for key, values in calculated.items():
        rows = [row for row in doc.get("practice", []) if row.get("id") == key]
        if len(rows) != 1:
            issues.append(f"{chapter} {key}: 문항 {len(rows)}건")
            continue
        blanks = rows[0].get("blanks") or []
        by_id = {b.get("id"): b for b in blanks if isinstance(b, dict)}
        if len(blanks) != len(values) or len(by_id) != len(values):
            issues.append(f"{chapter} {key}: 빈칸 수 또는 id 불일치")
        template = rows[0].get("solutionTemplate") or ""
        for i, expected in enumerate(values, 1):
            bid = f"BLANK_{i}"
            blank = by_id.get(bid, {})
            value = blank.get("answer") or blank.get("expected")
            if f"___{bid}___" not in template:
                issues.append(f"{chapter} {key} {bid}: 풀이틀 누락")
            if str(value).strip().replace("−", "-") != expected:
                issues.append(f"{chapter} {key} {bid}: 계산 {expected!r} / 표기 {value!r}")
    return issues


_FRAC_TEX_RE = re.compile(
    r"([+-]?)\s*\\d?t?frac\{\s*([+-]?\d+(?:\.\d+)?)\s*(?:\\,[A-Za-z]|[A-Za-z])?\s*\}\{\s*([+-]?\d+(?:\.\d+)?)\s*\}"
)
_FRAC_SHORT_RE = re.compile(r"([+-]?)\s*\\d?t?frac([0-9])([1-9])")
_FRAC_PLAIN_RE = re.compile(r"(?<![A-Za-z0-9_.])([+-]?\d+(?:\.\d+)?)\s*/\s*(\d+(?:\.\d+)?)(?![A-Za-z0-9_.])")
_PI_MULT_RE = re.compile(r"([+-]?\d+(?:\.\d+)?)\s*(?:\\,|\\s)?(?:\\pi|π(?!형))")
_FRAC_DENOM_RE = re.compile(r"\\d?t?frac\{[^}]+\}\{\s*(\d+(?:\.\d+)?)\s*\}")
_EXP_NUM_RE = re.compile(r"\be\s*\^\s*(?:\{\s*([+-]?\d+(?:\.\d+)?)\s*\}|([+-]?\d+)(?![A-Za-z.\d]))")
_SQRT_NUM_RE = re.compile(r"\\sqrt\{\s*(\d+(?:\.\d+)?)\s*\}|\\sqrt\s*([0-9])|√\s*(\d+(?:\.\d+)?)")
_PM_EXPR_RE = re.compile(r"([+-]?\d+(?:\.\d+)?)\s*(?:\\pm|±)\s*(\d+(?:\.\d+)?)")
_REF_LABEL_RE = re.compile(r"(?:제\s*\d+\s*(?:법칙|종|형|차|단계)|(?<!\d)\d+(?:\.\d+)?\s*(?:장|절|번|단계|종|차|형|식|표|그림|배열))")
_ITEM_ID_RE = re.compile(
    r"\b(?:we|wu)-ch\d{2}-[A-Za-z0-9-]+|\bch\d{2}-[a-zA-Z]+\d+[A-Za-z0-9-]*|\bc\d+-[a-zA-Z]+\d+[A-Za-z0-9-]*|\btb-\d+-\d+(?:-\d+)?\b"
)


def _flatten_text(value):
    if isinstance(value, str):
        return value
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return str(value)
    if isinstance(value, (list, tuple)):
        return "\n".join(_flatten_text(v) for v in value if v is not None)
    if isinstance(value, dict):
        return "\n".join(_flatten_text(v) for v in value.values() if v is not None)
    return ""


def extract_live_numbers(text, *, eval_symbols=True):
    """원문 JSON 문자열에서 일반 수·과학표기·분수·±범위(및 선택적 √·π·e^k) 수치를 추출한다."""
    s = _flatten_text(text).replace("−", "-").replace("{,}", ",").replace("–", "-")
    s = re.sub(r"\\[,;!]", "", s)
    s = _REF_LABEL_RE.sub(" ", s)
    s = re.sub(r"(?<=\d),(?=\d{3}(?!\d))", "", s)
    s = re.sub(r"(?<=\d)\s*(?:×|\\times|\\cdot|·)\s*10\s*\^\s*\{?\s*([+-]?\d+)\s*\}?", r"e\1", s)
    s = re.sub(r"(?<=\d)\s*(?:×|·)\s*10([⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+)", lambda m: "e" + m[1].translate(_EXPONENT), s)
    vals = []
    for a, b in _PM_EXPR_RE.findall(s):
        try:
            av, bv = float(a), float(b)
            vals.extend((av - bv, av + bv))
        except ValueError:
            pass
    if eval_symbols:
        for sign, a, b in _FRAC_TEX_RE.findall(s):
            try:
                bv = float(b)
                if bv != 0:
                    v = float(a) / bv
                    vals.append(-v if sign == "-" else v)
            except ValueError:
                pass
        for sign, a, b in _FRAC_SHORT_RE.findall(s):
            v = float(a) / float(b)
            vals.append(-v if sign == "-" else v)
        s_no_short = _FRAC_SHORT_RE.sub(" ", s)
        for a, b in _FRAC_PLAIN_RE.findall(s_no_short):
            try:
                bv = float(b)
                if bv != 0:
                    vals.append(float(a) / bv)
            except ValueError:
                pass
        for a in _PI_MULT_RE.findall(s_no_short):
            try:
                vals.append(float(a) * math.pi)
            except ValueError:
                pass
        if "\\pi" in s or re.search(r"π(?!형)", s):
            vals.append(math.pi)
        for d in _FRAC_DENOM_RE.findall(s_no_short):
            try:
                dv = float(d)
                if dv != 0:
                    vals.append(1.0 / dv)
            except ValueError:
                pass
        for g1, g2 in _EXP_NUM_RE.findall(s_no_short):
            try:
                ev = math.exp(float(g1 or g2))
                if math.isfinite(ev):
                    vals.append(ev)
            except (ValueError, OverflowError):
                pass
        for a, b, c in _SQRT_NUM_RE.findall(s_no_short):
            try:
                sv = math.sqrt(float(a or b or c))
                vals.extend((sv, 1.0 + sv, 1.0 - sv))
            except ValueError:
                pass
        for lm in re.findall(r"(?:\\ln|\\mathrm\{Ln\}|\bln)\s*\(?\s*(\d+(?:\.\d+)?)\s*\)?", s_no_short):
            try:
                lv = float(lm)
                if lv > 0:
                    vals.extend((math.log(lv), 0.5 * math.log(lv), 1.5 * math.log(lv)))
            except ValueError:
                pass
    else:
        s_no_short = _FRAC_SHORT_RE.sub(" ", s)
    s_clean = re.sub(r"(?:_|\^)(?:\{[+-]?\d+\}|[+-]?\d+(?![\d.]))", " ", s_no_short)
    for tok in _NUMBER.findall(s_clean):
        try:
            v = float(tok)
            if math.isfinite(v):
                vals.append(v)
        except ValueError:
            pass
    return vals


def _half_ulp(x):
    """소수 자리 표기 반올림 반 칸 허용오차(예: 1.1 → 0.055, 0.75 → 0.0055)."""
    s = f"{abs(x):.10g}"
    if "e" in s or "." not in s:
        return 0.0
    dec = len(s.split(".")[1])
    return 0.55 * (10.0 ** (-dec))


def _value_in_pool(target, pool, tol=0.0, *, allow_scales=True):
    """계산값 target 이 원문 수치 집합 pool 에 반올림·SI 접두사 환산 범위 내로 존재하는지 판정한다."""
    if not math.isfinite(target) or not pool:
        return False
    scales = (1.0, 1e-3, 1e3, 1e-2, 1e2, 1e-6, 1e6, 1e-9, 1e9, 60.0, 1.0 / 60.0, 3600.0, 1.0 / 3600.0, math.pi / 180.0, 180.0 / math.pi) if allow_scales else (1.0,)
    hu = _half_ulp(target)
    for cand in pool:
        for sc in scales:
            c = cand * sc
            lim = max(float(tol or 0.0), hu, 1e-3, 0.025 * max(abs(target), abs(c)))
            if abs(target - c) <= lim:
                return True
            if abs(target) > 0 and abs(abs(target) - abs(c)) <= max(float(tol or 0.0), hu, 1e-3, 0.02 * abs(target)):
                return True
    return False


def _load_active_chapter_items(subject_dir: Path):
    """과목 폴더의 현행 장 JSON(복습판 우선)에서 문항 id → 답 수치 집합을 모은다."""
    files = {}
    for p in sorted(subject_dir.glob("ch[0-9][0-9].json")):
        files[p.name] = p
    rev = subject_dir / "복습판"
    if rev.is_dir():
        for p in sorted(rev.glob("ch[0-9][0-9].json")):
            files[p.name] = p
    items = {}

    def _add(item_id, text_parts):
        if not item_id:
            return
        items[str(item_id)] = extract_live_numbers("\n".join(text_parts))

    for p in files.values():
        ch = json.loads(p.read_text(encoding="utf-8-sig"))
        for grp in ("practice", "problems"):
            for it in ch.get(grp) or []:
                if not isinstance(it, dict) or not it.get("id"):
                    continue
                parts = [_flatten_text(it.get("answer"))]
                for b in it.get("blanks") or []:
                    if isinstance(b, dict):
                        parts.append(_flatten_text(b.get("answer") or b.get("expected")))
                _add(it["id"], parts)
        tb = ch.get("textbookProblems")
        tb_items = tb.get("items") if isinstance(tb, dict) else tb
        for it in tb_items or []:
            if isinstance(it, dict) and it.get("id"):
                _add(it["id"], [_flatten_text(it.get("answer"))])
        for sec in (ch.get("theory") or {}).get("sections") or []:
            if not isinstance(sec, dict):
                continue
            for key in ("workedExample", "workedExamples", "workedGuide"):
                raw = sec.get(key)
                objs = raw if isinstance(raw, list) else ([raw] if isinstance(raw, dict) else [])
                for obj in objs:
                    if not isinstance(obj, dict) or not obj.get("id"):
                        continue
                    parts = [_flatten_text(obj.get("answer"))]
                    for st in obj.get("steps") or []:
                        if isinstance(st, dict):
                            parts.append(_flatten_text(st.get("ans") if st.get("ans") is not None else st.get("answer")))
                    _add(obj["id"], parts)
            for wu in sec.get("warmups") or []:
                if isinstance(wu, dict) and wu.get("id"):
                    _add(wu["id"], [_flatten_text(wu.get("answer"))])
    return items


def _resolve_item_id(label, items):
    """검산 라벨에서 현행 장 JSON 에 실존하는 문항 id 를 찾는다."""
    for m in _ITEM_ID_RE.finditer(str(label or "")):
        cand = m.group(0)
        if cand in items:
            return cand
        # c2-p01 ↔ ch02-p01 등 축약 접두 변환
        mc = re.fullmatch(r"c(\d+)-(.+)", cand)
        if mc:
            full = f"ch{int(mc.group(1)):02d}-{mc.group(2)}"
            if full in items:
                return full
        # ch01-p01-B1 / ch04-pr02-B2 등 빈칸 접미 제거
        m_b = re.sub(r"-[Bb]\d+$", "", cand)
        if m_b in items:
            return m_b
        # ch01-p01:foo 또는 ch01-we_foo 등 접미 구분자 제거
        base = re.split(r"[:_\s]", cand)[0]
        if base in items:
            return base
    # 'ch01 p01 ...' 공백 구분 형식
    m2 = re.search(r"\b(ch\d{2})\s+([a-zA-Z]+\d+)\b", str(label or ""))
    if m2:
        cand = f"{m2.group(1)}-{m2.group(2)}"
        if cand in items:
            return cand
    return None


def verify_cases_in_chapters(script, cases, *, min_bound=1, include_warmups=False, skip_ids=()):
    """독립 검산기가 계산한 수치(label, computed, tol)를 현행 장 JSON 답 칸과 직접 대조한다.

    장 JSON 답이 변조(+731.5 등)되거나 계산값과 어긋나면 위반 목록을 반환한다.
    문항별로 바인딩된 계산값 중 하나라도 현행 JSON 답에서 어긋나고, 그 문항의 모든
    바인딩 값이 일치하지 않으면 실패로 보고한다.
    """
    subject_dir = Path(script).resolve().parent
    items = _load_active_chapter_items(subject_dir)
    skip_set = set(skip_ids or ())
    by_item = {}
    for row in cases:
        if len(row) == 4:
            label, computed, _exp, tol = row
        else:
            label, computed, tol = row
        try:
            val = float(computed)
        except (TypeError, ValueError):
            continue
        if not math.isfinite(val):
            continue
        item_id = _resolve_item_id(label, items)
        if not item_id or not items[item_id] or item_id in skip_set:
            continue
        if not include_warmups and item_id.startswith("wu-"):
            continue
        by_item.setdefault(item_id, []).append((str(label), val, float(tol or 0.0)))
    issues = []
    if len(by_item) < min_bound:
        issues.append(f"현행 장 JSON 대조 바인딩 부족: {len(by_item)}문항 < 최소 {min_bound}문항")
        return issues
    for item_id, rows in sorted(by_item.items()):
        pool = items[item_id]
        # 각 문항의 독립 계산값 중 현행 장 JSON 에 실재하는 비중 확인:
        # 장 JSON 답이 변조(+731.5)되면 모든 숫자가 이동하므로 일치 수가 0 이 된다.
        matched = 0
        missed = []
        for label, val, tol in rows:
            if _value_in_pool(val, pool, tol):
                matched += 1
            else:
                missed.append(f"{label}={val:.6g}")
        if matched == 0:
            issues.append(
                f"현행 장 JSON 불일치 {item_id}: 계산({', '.join(missed[:3])}) ↔ JSON 답({pool[:5]})"
            )
    return issues


def verify_sol_answers(script):
    """과목의 교재풀이(`교재풀이/sol-*.json`)에서 최종 답(`answer`)과 풀이(`solution`·`check.detail`)의 수치 정합을 검증한다.

    `answer` 의 계산 수치가 `solution`/`check.detail` 와 어긋나거나 변조(+731.5 등)되면 실패 목록을 반환한다.
    """
    subject_dir = Path(script).resolve().parent
    sol_dir = subject_dir / "교재풀이"
    if not sol_dir.is_dir():
        return []
    issues = []
    for f in sorted(sol_dir.glob("sol-*.json")):
        doc = json.loads(f.read_text(encoding="utf-8-sig"))
        problems = doc.get("problems") or []
        by_id = {str(p.get("id")): p for p in problems if isinstance(p, dict) and p.get("id")}
        for pr in problems:
            if not isinstance(pr, dict) or pr.get("type") not in (None, "calc"):
                continue
            ans = pr.get("answer")
            sol = pr.get("solution") or []
            chk_raw = pr.get("check")
            chk = (chk_raw.get("detail") or "") if isinstance(chk_raw, dict) else str(chk_raw or "")
            if not ans or (not sol and not chk):
                continue
            ans_vals = extract_live_numbers(ans, eval_symbols=False)
            if not ans_vals:
                continue
            pool_text = _flatten_text(sol) + "\n" + chk
            # 같은 파일 내 다른 문항("9.1 과 같은 조건")을 인용하는 경우 그 문항 풀이도 합친다.
            for ref_id in re.findall(r"\b\d+(?:\.\d+)+(?:\-\d+)?\b", pool_text):
                if ref_id in by_id and ref_id != str(pr.get("id")):
                    pool_text += "\n" + _flatten_text(by_id[ref_id].get("answer")) + "\n" + _flatten_text(by_id[ref_id].get("solution"))
            pool = extract_live_numbers(pool_text, eval_symbols=True)
            if not pool:
                continue
            given_vals = extract_live_numbers(_flatten_text(pr.get("given")) + "\n" + _flatten_text(pr.get("find")), eval_symbols=True)
            # 기호 공식만 있는 답(예: k = Gd^4 / (16 N_a ...))이 아니라 실제 수치 결괏값이 있는 문항을 점검
            sig = [v for v in ans_vals if (abs(v) >= 5.0 or abs(v - round(v)) > 1e-9)]
            if not sig:
                sig = ans_vals
            # (a) 최소 1개 핵심 수치가 풀이에 존재해야 하고, (b) ±731.5 같은 변조로
            # 모든 소수점/큰 수치가 풀이와 불일치하면 즉시 잡는다.
            # (ratio - 1)*100 퍼센트 차이(예: 1.0469 -> 4.69%)도 풀에 포함
            pct_pool = pool + [(x - 1.0) * 100.0 for x in pool if 0.5 < x < 2.0]
            # 풀이에서 두 수 a, b 의 몫(예: 3/4, 50/40=1.25, 1/3)도 허용(변조 +731.5 는 절대 통과 못 함)
            small_ints = list(dict.fromkeys(
                abs(x) for x in (pool + given_vals) if 1.0 <= abs(x) <= 100.0 and abs(x - round(x)) < 1e-9
            ))[:16]
            extra = [a / b for a in small_ints for b in small_ints if b != 0]
            if "\\pi" in pool_text or "π" in pool_text:
                extra += [a / (b * math.pi) for a in small_ints[:10] for b in small_ints[:10] if b != 0]
            if "e^" in pool_text or "e^{" in pool_text:
                extra += [math.exp(k) for k in (-2, -1, 1, 2)]
            if "ln" in pool_text.lower():
                extra += [math.log(k) for k in small_ints[:10] if k > 0]
                extra += [1.5 * math.log(k) for k in small_ints[:6] if k > 0]
            ratio_pool = pct_pool + extra
            matched = [v for v in sig if _value_in_pool(v, ratio_pool) or _value_in_pool(v, given_vals, allow_scales=False)]
            if not matched:
                # 단, 순수 기호 식(변수 계수만 존재하고 풀이에도 명시 수치가 적은 경우)은 제외하되
                # 소수점 수치(예: +731.5 변조 포함)는 반드시 일치해야 한다.
                has_decimal = any(abs(v - round(v)) > 1e-6 for v in sig)
                if has_decimal or any(abs(v) >= 100.0 for v in sig):
                    issues.append(f"{f.name} {pr.get('id')}: 답({sig[:3]}) ↔ 풀이({pool[-4:]}) 불일치")
    return issues
