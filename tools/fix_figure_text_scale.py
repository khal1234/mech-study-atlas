# -*- coding: utf-8 -*-
"""삽화 글자 크기를 화면 실효 규격(13~19px)으로 일괄 재조정한다.

    python tools/fix_figure_text_scale.py            # 미리보기(파일을 쓰지 않는다)
    python tools/fix_figure_text_scale.py --apply    # 실제 반영

**왜 손편집이 아니라 스크립트인가.**
2026-07-28 규격 신설(`checks_svg.figure_text_scale_issues`)로 5개 챕터 삽화 전체가 대상이 됐다.
글자를 하나씩 고치면 **한 삽화 안의 위계(라벨 vs 캡션)가 삽화마다 갈라진다** — 그건 이번 규격이
없애려는 결함 그 자체다. 그래서 **한 삽화의 모든 font-size에 같은 배율**을 곱해 상대 위계를 보존한다.

배율은 그 삽화 font-size의 **중앙값이 실효 16px(규격 13~19의 중앙)** 에 오도록 잡고,
0.5 단위로 반올림한 뒤 각 값을 규격 범위 안으로 clamp한다.
**이미 전부 규격 안인 삽화는 건드리지 않는다** — 불필요한 변경은 검수 부담이 된다.

주의: `<tspan font-size='78%'>` 같은 상대 지정은 대상이 아니다(정규식이 숫자만 받는다).
"""
import os
import re
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from buildlib.checks_svg import (  # noqa: E402
    FIGURE_RENDER_WIDTH, FIGURE_TEXT_MAX_PX, FIGURE_TEXT_MIN_PX, FIGURE_TEXT_BODY_PX,
    FIGURE_TEXT_MAX_TOL_PX, FIGURE_TEXT_EMPH_RATIO, FIGURE_TEXT_EMPH_MAX_COUNT, FIGURE_SUBTEXT_MIN_PX,
    _is_caption_text, _svg_texts, _tagged_group_spans, _text_bbox, _attr, _scaled_font_size,
    FIGURE_SUBTEXT_LOWER_BASE_MIN_PX, DIGIT_UNDER_LOWER_RATIO,
    FRACTION_AXIS, FRACTION_BAR_MIN, FRACTION_NUM_BASE, FRACTION_SIDE_PAD, run_width, expand_superscripts,
    _leaf_frac_groups, _FRAC_TEXT_RE, _FRAC_LINE_RE,
)

# ★ --floor 모드 (신설 2026-07-30). 위 기본 모드는 **규격 밖(13~19)** 인 것만 손댄다.
# 그래서 '규격 안이지만 본문보다 작은' 삽화는 영영 안 커졌다 — ch01 은 기본 모드로
# 0개가 나왔는데 사용자는 계속 *"글자가 작다"* 고 했다. 규격의 바닥이 낮았던 것이다.
# 이 모드는 **비-캡션 라벨의 최소 실효 크기**를 바닥(기본 15px = 본문)까지 끌어올린다.
# 캡션을 빼는 이유: 캡션은 라벨의 0.85배가 규격이라 같이 재면 바닥이 두 번 적용된다.

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_ROOT = os.path.join(ROOT, "data")
TARGET_PX = (FIGURE_TEXT_MIN_PX + FIGURE_TEXT_MAX_PX) / 2.0
# 따옴표는 홑(')과 JSON 안 겹(\") 둘 다 — 겹따옴표 삽화(응열 ch10 study-board)를 0개로 지나쳤다(2026-11-17)
FONT_RE = re.compile(r"font-size=(\\?['\"])(\d+(?:\.\d+)?)\1")
VIEWBOX_RE = re.compile(r"viewBox=\\?['\"]([-\d.\s]+)")
FIG_ID_RE = re.compile(r'"id":\s*"([^"]+)"')


def label_sizes(svg_line):
    """비-캡션(라벨·제목) 글자의 font-size 목록. 순수 함수 — 테스트가 부른다.

    ★ 2026-07-30 재작성: **검사기의 함수를 그대로 부른다**(`_svg_texts` + `_is_caption_text`).

    열린 날 2026-07-30 (ch02~05 이관 중). 이 함수는 원래 *"검사와 같은 규약"* 이라는 주석을
    달고 판정을 **다시 구현**하고 있었다. 다시 구현하면 반드시 갈라진다 — 실제로 두 군데서 갈렸다:
      ⑴ `<g font-size='11'>` 를 물려받는 `<text>` 를 **아예 못 봤다**(자기 attr 만 봤다).
         검사기는 `_inherited_font_size()` 로 상속을 따라간다 — 즉 **검사가 잡은 그 글자를
         수정 도구는 존재하지 않는 것으로 보고** 배율 계산에서 뺐다.
      ⑵ 원어 병기(`(boundary)`)를 검사기는 라벨의 하위 단으로 따로 처리하는데 여기는 몰랐다.
    결과: `fig-quality-mixture` 는 검사 13.1px · 도구 계산 14.2px 로 **다른 것을 재고 있었다.**
    고친 형태 = 규약을 공유하는 게 아니라 **함수를 공유**한다.
    """
    return [t["fs"] for t in _svg_texts(svg_line) if not _is_caption_text(t)]


def plan_line_floor(svg_line, floor=FIGURE_TEXT_BODY_PX):
    """라벨의 최소 실효 크기가 `floor` 에 닿도록 삽화 전체를 같은 배율로 키운다.

    **삽화 안의 상대 위계는 보존한다** — 한 값만 키우면 위계가 삽화마다 갈라지고,
    그건 이 규격이 없애려는 결함 그 자체다(기본 모드와 같은 이유).
    """
    vb = VIEWBOX_RE.search(svg_line)
    sizes = [float(v) for _q, v in FONT_RE.findall(svg_line)]
    labels = label_sizes(svg_line)
    if not vb or not sizes or not labels:
        return svg_line, 0, ""
    parts = vb.group(1).split()
    if len(parts) != 4:
        return svg_line, 0, ""
    vw = float(parts[2])
    to_px = FIGURE_RENDER_WIDTH / vw
    min_label_px = min(labels) * to_px
    if min_label_px >= floor - 0.05:
        return svg_line, 0, ""                       # 이미 본문만 하다 — 건드리지 않는다
    # ★ 배율을 `floor / min` 으로 잡으면 각 값을 0.5 단위로 **반올림**할 때 최소 라벨이
    # 하한 밑으로 다시 내려간다(2026-07-30 실측: 8.55 → 8.5 → 실효 14.9px < 15).
    # 그래서 목표 font-size 를 먼저 **0.5 단위로 올림**해 두고 그 값에서 배율을 역산한다.
    # 이렇게 하면 최소 라벨은 반올림 뒤에도 정확히 목표값이 된다.
    need = floor / to_px                             # 하한을 만족하는 font-size (viewBox 단위)
    target = _ceil_half(need)                        # 0.5 단위 올림
    scale = target / min(labels)
    # 상한을 넘기지 않는 선까지만 키운다.
    max_px = max(sizes) * to_px
    if max_px * scale > FIGURE_TEXT_MAX_PX:
        scale = FIGURE_TEXT_MAX_PX / max_px
    if scale <= 1.0:
        # 균등 배율이 상한에 막혔다 — 아래쪽만 압축한다(`_lift_below_floor` 독스트링이 경위).
        out, lifted = _lift_below_floor(svg_line, to_px, floor)
        if not lifted:
            return svg_line, 0, ""
        return out, lifted, ("라벨 최소 실효 " + format(min_label_px, ".1f") + "px → "
                             + format(min(label_sizes(out)) * to_px, ".1f")
                             + "px · 균등 배율 불가(상한) → 바닥 올림 " + str(lifted) + "개")

    changed = [0]
    # ★ 0.5 단위 반올림이 상한을 도로 넘길 수 있다 (2026-07-30 실사고).
    # `fig-name-at-boundary`: 배율을 상한에 맞춰 1.0276 으로 깎았는데, 14.5 × 1.0276 = 14.90 이
    # **반올림으로 15.0** 이 되어 실효 19.1px — 빌드가 exit 1 로 막았다.
    # 배율만 클램프하고 **반올림 뒤 값을 안 보면** 상한 보장이 성립하지 않는다.
    cap = _floor_half(FIGURE_TEXT_MAX_PX / to_px)

    def repl(m):
        old = float(m.group(2))
        new = _round_half(old * scale)
        new = max(old, min(new, cap))   # 바닥 모드는 키우기만 한다 — 이미 상한 밖인 값은 그대로 둔다
        if abs(new - old) > 1e-9:
            changed[0] += 1
        return "font-size=" + m.group(1) + _fmt(new) + m.group(1)

    out = FONT_RE.sub(repl, svg_line)
    out, lifted = _lift_below_floor(out, to_px, floor)
    changed[0] += lifted
    note = ("라벨 최소 실효 " + format(min_label_px, ".1f") + "px → "
            + format(min(label_sizes(out)) * to_px, ".1f") + "px · 배율 " + format(scale, ".2f")
            + (" + 바닥 올림 " + str(lifted) + "개" if lifted else ""))
    return out, changed[0], note


def _lift_below_floor(svg_line, to_px, floor):
    """균등 배율로는 못 닿는 라벨을 **값 단위로** 바닥까지 끌어올린다. (신설 2026-07-30)

    왜 필요한가 — 균등 배율은 상한(19px)에 먼저 부딪힌다. 한 삽화의 글자 폭이
    `13.4 ~ 19px` 이면 비율이 1.42 인데 허용 밴드 `15.5 ~ 19` 는 1.23 밖에 안 된다.
    **밴드보다 넓은 위계는 균등 배율로 절대 밴드 안에 못 들어간다** — 실측: ch04 4개 삽화가
    이 이유로 도구에서 0개로 나왔고, 그래서 "도구를 돌렸는데 경고가 그대로"인 상태가 남았다.

    그래서 상한에 막히면 **아래쪽만 압축한다**: 바닥 미만인 font-size 값을 바닥값으로 올린다.
    - 위계 손실을 인정한다. 바닥 밑에 두 단이 있었으면 한 단으로 합쳐진다.
      그래도 이게 맞다 — 바닥의 뜻은 '이 정도면 봐준다'가 아니라 **'본문과 같은 크기'** 이고,
      본문보다 작은 라벨을 위계라는 이름으로 남겨 두는 것이 사용자가 4회 지적한 그 결함이다.
    - **캡션은 건드리지 않는다.** 캡션 규격은 라벨의 아래 단(하한 13px)이라 별개다.
      그래서 값 단위가 아니라 **글자 단위**로 고친다 — 라벨과 캡션이 같은 font-size 값을
      쓰고 있으면 값 단위 치환은 캡션까지 끌어올린다(2026-07-30 실사고:
      `fig-thermal-equilibrium-snapshots` 의 패널 캡션 3개가 그렇게 14 → 14.5 로 딸려 올라가
      패널 폭 174px 을 넘겼고 빌드가 F1 로 막았다). 캡션은 크기를 올릴 이유가 없다.
    - `<g font-size>` 를 물려받던 라벨은 자기 태그에 font-size 를 **명시로 박아** 분리한다.
    """
    texts = _svg_texts(svg_line)
    need = _ceil_half(floor / to_px)
    bad = [t for t in texts
           if not _is_caption_text(t) and t["fs"] * to_px < floor - 0.05 and need > t["fs"]]
    if not bad:
        return svg_line, 0
    out = svg_line
    for t in sorted(bad, key=lambda t: t["pos"], reverse=True):   # 뒤에서부터 — 인덱스 보존
        tag = out[t["pos"]:out.find(">", t["pos"]) + 1]
        q = "\\\"" if "\\\"" in tag else "'"
        if "font-size=" in tag:
            new_tag = FONT_RE.sub(lambda m: "font-size=" + m.group(1) + _fmt(need) + m.group(1), tag, count=1)
        else:
            new_tag = tag.replace("<text", "<text font-size=" + q + _fmt(need) + q, 1)
        out = out[:t["pos"]] + new_tag + out[t["pos"] + len(tag):]
    return out, len(bad)


def _fmt2(value):
    return format(round(value, 2), "g")


def _set_font_size(svg, t, new_fs):
    """`<text>` 하나의 font-size 를 자기 태그에 명시로 박는다(상속이었으면 분리한다)."""
    end = svg.find(">", t["pos"]) + 1
    tag = svg[t["pos"]:end]
    if "font-size=" in tag:
        new_tag = re.sub(r"font-size=(['\"])\d+(?:\.\d+)?\1",
                         lambda m: "font-size=" + m.group(1) + _fmt2(new_fs) + m.group(1), tag, count=1)
    else:
        new_tag = tag.replace("<text", "<text font-size='" + _fmt2(new_fs) + "'", 1)
    return svg[:t["pos"]] + new_tag + svg[end:]


def _mark_emph(svg, t, kind):
    end = svg.find(">", t["pos"]) + 1
    tag = svg[t["pos"]:end]
    if "data-emph=" in tag:
        return svg
    return svg[:t["pos"]] + tag.replace("<text", "<text data-emph='" + kind + "'", 1) + svg[end:]


_TSPAN_PCT = re.compile(r"<tspan\b[^>]*?font-size=(['\"])(\d+(?:\.\d+)?)%\1[^>]*>([^<]*)")


def _bump_subscripts_raw(svg, to_px):
    """균등 축소 뒤 **첨자 하한** 밑으로 내려간 첨자 `<tspan>` 의 font-size 를 하한까지 올린다(상대 `%`·절대 숫자 둘 다).

    무엇을 고치나: 부모 글자가 본문(15.5px)으로 줄면 83% 첨자가 12.87px 로 하한 12.9 에 모자라고, 절대 크기 첨자(13.2 → 12.6)는
    더 모자란다. 하한은 checks_svg 와 같은 자(`figure_subtext_scale_issues`): 소문자 밑 숫자 첨자는 10.5px(밑글자의 0.70배 상한 안),
    그 밖은 12.9px. 부모 크기를 물려받는 tspan(font-size 없음)은 건드리지 않는다.
    """
    out, n = svg, 0
    for t in sorted(_svg_texts(svg), key=lambda t: t["pos"], reverse=True):
        chunk = out[t["pos"]:t["end"]] if t["end"] <= len(out) else None
        if not chunk or "<tspan" not in chunk:
            continue
        head_end = chunk.find(">") + 1
        cur_fs, stack, shift, prev = float(t["fs"]), [], 0.0, ""
        pieces, changed, pend = [chunk[:head_end]], False, None
        for m in re.finditer(r"<[^>]+>|[^<]+", chunk[head_end:]):
            tok = m.group(0)
            if tok.startswith("</"):
                if stack:
                    cur_fs = stack.pop()
                pieces.append(tok)
                pend = None
            elif tok.startswith("<") and not tok.endswith("/>"):
                stack.append(cur_fs)
                fs_attr = _attr(tok, "font-size")
                parent = cur_fs
                cur_fs = _scaled_font_size(fs_attr, parent)
                try:
                    shift += float(_attr(tok, "dy", "0") or 0.0)
                except ValueError:
                    pass
                pieces.append(tok)
                pend = (len(pieces) - 1, parent, fs_attr) if fs_attr else None
            elif tok.startswith("<"):
                pieces.append(tok)
            else:
                s = tok.strip()
                if pend and s:
                    idx, parent, fs_attr = pend
                    lower = (shift > 0 and s.isascii() and s.isdigit() and bool(prev)
                             and unicodedata.category(prev) == "Ll")
                    floor = FIGURE_SUBTEXT_LOWER_BASE_MIN_PX if lower else FIGURE_SUBTEXT_MIN_PX
                    if cur_fs * to_px < floor:
                        target = floor / to_px + 0.01
                        if lower:
                            target = min(target, DIGIT_UNDER_LOWER_RATIO * parent * 1.02)
                        pct = fs_attr.strip().endswith("%")
                        val = -(-target / parent * 1000.0 // 1) / 10.0 if pct else -(-target * 100.0 // 1) / 100.0
                        pieces[idx] = re.sub(
                            r"font-size=(['\"])[^'\"]+\1",
                            lambda mm: "font-size=" + mm.group(1) + _fmt2(val) + ("%" if pct else "") + mm.group(1),
                            pieces[idx], count=1)
                        cur_fs = val * parent / 100.0 if pct else val
                        changed = True
                        n += 1
                pend = None
                pieces.append(tok)
                if s:
                    prev = tok.rstrip()[-1]
        if changed:
            out = out[:t["pos"]] + "".join(pieces) + out[t["end"]:]
    return out, n


def _bump_subscripts(svg, to_px):
    """첨자를 하한까지 올린 뒤, 폭이 바뀐 분수의 분수선을 다시 맞춘다(첨자 올림이 글자 폭을 바꾼다)."""
    out, n = _bump_subscripts_raw(svg, to_px)
    if n:
        pieces, cur = [], 0
        for gs, ge, _gb in _outer_math_groups(out):
            pieces.append(out[cur:gs])
            pieces.append(_snap_bars(out[gs:ge]))
            cur = ge
        pieces.append(out[cur:])
        out = "".join(pieces)
    return out, n


def _num_attr_sub(tag, name, fn):
    rx = re.compile(r"(\s" + name + r"=)(['\"])(-?\d+(?:\.\d+)?)\2")
    return rx.sub(lambda m: m.group(1) + m.group(2) + _fmt2(fn(float(m.group(3)))) + m.group(2), tag)


def _outer_math_groups(svg):
    """조판 그룹(`frac`·`mathline`) 중 바깥쪽만 — (시작, 끝, 본문)."""
    spans = _tagged_group_spans(svg, ("frac", "mathline"))
    return [(s, e, b) for s, e, b in spans if not any(s2 < s and e <= e2 for s2, e2, _b in spans)]


def _snap_bars(group):
    """분수 한 덩어리마다 분수선 폭을 지금 규격(글자 폭 + 양옆 0.194em)으로 정확히 맞춘다 — 중심은 그대로.

    배율을 곱하면 글자 폭이 글꼴 폭표(반올림)와 0.1px 안쪽으로 어긋나 `분수선 폭` 검사(문턱 0.06px)가 걸린다.
    """
    out = group
    for s, e, body in reversed(_leaf_frac_groups(group)):
        texts = _FRAC_TEXT_RE.findall(body)
        lines = _FRAC_LINE_RE.findall(body)
        if len(texts) != 2 or len(lines) != 1:
            continue
        try:
            fs = float(_attr(texts[0][0], "font-size", ""))
        except ValueError:
            continue
        inner = max(run_width(expand_superscripts(texts[0][1], fs), fs, True),
                    run_width(expand_superscripts(texts[1][1], fs), fs, True))
        width = inner + 2 * FRACTION_SIDE_PAD * fs
        x1, x2 = float(_attr(lines[0], "x1", "0")), float(_attr(lines[0], "x2", "0"))
        cx = (x1 + x2) / 2.0
        seg = out[s:e]
        seg = _num_attr_sub(seg, "x1", lambda v: cx - width / 2.0)
        seg = _num_attr_sub(seg, "x2", lambda v: cx + width / 2.0)
        out = out[:s] + seg + out[e:]
    return out


def _rescale_math_group(group, to_px, k=1.0, repair=False):
    """조판 그룹 하나를 조판 규격 그대로 줄이거나 키운다. 반환: (새 그룹 문자열, 배율 r).

    왜: 분수·한 줄 수식의 글자 위치(분자 -0.386em · 분모 +1.096em · 분수선 폭 · 조각 x)는 글자 크기의 함수라
    font-size 만 바꾸면 조판 검사(분자 baseline · 분수선 폭)가 어긋난다. 그룹의 font-size 와 x·y 오프셋에 같은 r 을 곱한다.
    축: x 는 그룹 가로 중심, y 는 분수선(조각이 같이 든 줄은 baseline = 분수선 + 0.242em) — 그룹 자리는 안 움직이고 크기만 바뀐다.
    r = 그룹 글자(캡션 제외) 중 가장 큰 것을 본문 이하로 내리는 배율, 본문 밑으로는 안 내린다(L6 하한과 짝).
    못 보는 것: 조각 폭이 글자 크기에 정확히 비례하지 않는 미세 오차(0.06px 문턱 안인지는 빌드가 재다).
    """
    texts = _svg_texts(group)
    main = [t for t in texts if not _is_caption_text(t) and not t.get("emph")]
    if not main:
        return group, 1.0
    line_attrs = [m.group(1) for m in re.finditer(r"<line\b([^>]*?)/?>", group)]
    if repair:
        # 이미 글자만 줄어든 그룹 — 분자 baseline(분수선 − 0.386em)에 옛 글자 크기가 남아 있다.
        new = max(t["fs"] for t in main)
        old = None
        for m in re.finditer(r"<g\b[^>]*class=['\"]frac['\"][^>]*>(.*?)</g>", group, re.S):
            ts, ls = _svg_texts(m.group(1)), re.findall(r"<line\b([^>]*?)/?>", m.group(1))
            if len(ts) == 2 and len(ls) == 1 and "<g" not in m.group(1):
                old = (float(_attr(ls[0], "y1", "0")) - ts[0]["y"]) / FRACTION_NUM_BASE
                break
        if not old or abs(new / old - 1.0) < 0.01:
            return group, 1.0
        r = new / old
    else:
        old = max(t["fs"] for t in main)
        new = old * k
        if new * to_px < FIGURE_TEXT_BODY_PX - 0.05:
            new = FIGURE_TEXT_BODY_PX / to_px
        r = new / old
        if abs(r - 1.0) < 1e-6:
            return group, 1.0
    xs = []
    for t in texts:
        b = _text_bbox(dict(t, fs=old))
        xs += [b[0], b[2]]
    for a in line_attrs:
        xs += [float(_attr(a, "x1", "0")), float(_attr(a, "x2", "0"))]
    px = (min(xs) + max(xs)) / 2.0
    py = None
    if line_attrs:
        axis = float(_attr(line_attrs[0], "y1", "0"))
        leaf = len(texts) == 2 and len(line_attrs) == 1
        py = axis if leaf else axis + FRACTION_AXIS * old

    def sx(v):
        return px + r * (v - px)

    def sy(v):
        return v if py is None else py + r * (v - py)

    def fix_text(m):
        tag = m.group(0)
        for nm, fn in (("x", sx), ("y", sy), ("font-size", lambda v: v if repair else v * r)):
            tag = _num_attr_sub(tag, nm, fn)
        return tag

    def fix_line(m):
        tag = m.group(0)
        for nm, fn in (("x1", sx), ("x2", sx), ("y1", sy), ("y2", sy)):
            tag = _num_attr_sub(tag, nm, fn)
        return _num_attr_sub(tag, "stroke-width", lambda v: max(FRACTION_BAR_MIN, new * 0.065))

    out = re.sub(r"<text\b[^>]*>", fix_text, group)
    out = re.sub(r"<line\b[^>]*?/?>", fix_line, out)
    return _snap_bars(out), r


def plan_svg_cap(svg):
    """삽화 하나의 글자를 **산문 본문 크기 이하**로 맞춘다. 순수 함수 — 테스트가 부른다.

    위계는 보존한다: 한 삽화의 모든 font-size 에 같은 배율을 곱한다(배율 = 본문 / 가장 큰 일반 라벨).
    그 삽화에 **굵으면서 다른 라벨보다 4% 넘게 큰 글자**가 있으면 그것을 그림 제목으로 보고
    `data-emph='title'` 로 표지한다(표지된 글자는 본문×1.2 까지 허용 — checks_svg.FIGURE_TEXT_EMPH_RATIO).
    제목 후보가 3개를 넘으면 표지하지 않는다(제목이 아니라 서식이다).
    그 뒤 ⑴ 실효 13px 밑으로 내려간 글자를 13px 으로 ⑵ 본문 밑으로 내려간 일반 라벨을 본문으로 올리고(L6 하한과 짝)
    ⑶ 첨자 하한 밑으로 내려간 상대 크기를 올린다.
    반환: (새 svg, 바뀐 글자 수, 설명)
    """
    vb = re.search(r"viewBox=['\"]\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)", svg)
    if not vb:
        return svg, 0, ""
    vw = float(vb.group(1))
    to_px = FIGURE_RENDER_WIDTH / vw
    body = FIGURE_TEXT_BODY_PX
    cap = body + FIGURE_TEXT_MAX_TOL_PX
    # 글자만 줄고 조판 오프셋이 옛 크기로 남은 그룹(이 도구 이전 판이 남긴 것)을 먼저 규격에 맞춘다 — 멱등이다.
    fixed, pieces, cur, repaired = svg, [], 0, 0
    for gs, ge, _gb in _outer_math_groups(svg):
        grp, r = _rescale_math_group(svg[gs:ge], to_px, repair=True)
        pieces.append(svg[cur:gs])
        pieces.append(grp)
        cur = ge
        repaired += 1 if r != 1.0 else 0
    if repaired:
        pieces.append(svg[cur:])
        svg = "".join(pieces)
    texts = _svg_texts(svg)
    # 긴 한글 설명(캡션 판정)도 상한 검사 대상이다 — 라벨 풀에 넣는다(캡션만 든 삽화가 통째로 빠져 있었다).
    plain = [t for t in texts if not t.get("emph")]
    if not plain:
        return svg, repaired, ("조판 그룹 %d 보정" % repaired if repaired else "")
    nonbold = [t for t in plain if str(t["weight"]) != "700"]
    ref = max((t["fs"] for t in nonbold), default=None)
    titles = []
    if ref:
        titles = [t for t in plain if str(t["weight"]) == "700" and t["fs"] > ref * 1.04]
    if len(titles) > FIGURE_TEXT_EMPH_MAX_COUNT:
        titles = []
    title_pos = {t["pos"] for t in titles}
    labels = [t for t in plain if t["pos"] not in title_pos]
    if not labels:
        return svg, repaired, ("조판 그룹 %d 보정" % repaired if repaired else "")
    mx = max(t["fs"] for t in labels) * to_px
    over_title = any(t["fs"] * to_px > body * FIGURE_TEXT_EMPH_RATIO + FIGURE_TEXT_MAX_TOL_PX for t in titles)
    if mx <= cap and not over_title and all(t["fs"] * to_px <= cap for t in titles):
        svg, bumps = _bump_subscripts(svg, to_px)
        return svg, repaired + bumps, ("조판 그룹 %d 보정" % repaired if repaired else ("첨자 하한 올림 %d" % bumps if bumps else ""))
    k = min(1.0, body / mx)
    changed = [0]

    def repl(m):
        old = float(m.group(2))
        new = round(old * k, 2)
        if abs(new - old) > 1e-9:
            changed[0] += 1
        return "font-size=" + m.group(1) + _fmt2(new) + m.group(1)

    # 조판 그룹(분수·한 줄 수식)은 규격 오프셋째로 다시 놓고, 나머지만 font-size 를 곱한다.
    pieces, cur = [], 0
    for gs, ge, _gb in _outer_math_groups(svg):
        pieces.append(FONT_RE.sub(repl, svg[cur:gs]))
        grp, _r = _rescale_math_group(svg[gs:ge], to_px, k)
        pieces.append(grp)
        cur = ge
    pieces.append(FONT_RE.sub(repl, svg[cur:]))
    out = "".join(pieces)
    in_group = [(s, e) for s, e, _b in _tagged_group_spans(out, ("frac", "mathline"))]
    # 제목 표지(표지 뒤에도 본문 이하로 내려간 후보는 제목이 아니므로 표지하지 않는다)
    after = _svg_texts(out)
    by_pos_old = sorted(texts, key=lambda t: t["pos"])
    by_pos_new = sorted(after, key=lambda t: t["pos"])
    marks = 0
    lifts = 0
    if len(by_pos_old) == len(by_pos_new):
        # 위치(pos)는 글자 수가 바뀌어 어긋난다 → 뒤에서부터 순서쌍으로 처리한다
        for old_t, new_t in sorted(zip(by_pos_old, by_pos_new), key=lambda p: p[1]["pos"], reverse=True):
            eff = new_t["fs"] * to_px
            if any(s <= new_t["pos"] < e for s, e in in_group):
                continue                      # 조판 그룹은 위에서 규격째로 맞췄다
            if old_t["pos"] in title_pos and eff > cap:
                out = _mark_emph(out, new_t, "title")
                marks += 1
                continue
            if _is_caption_text(new_t) or new_t.get("emph"):
                if eff < FIGURE_TEXT_MIN_PX:
                    out = _set_font_size(out, new_t, FIGURE_TEXT_MIN_PX / to_px + 0.005)
                    lifts += 1
                continue
            if old_t["pos"] in title_pos:
                continue
            if eff < body - 0.05:
                out = _set_font_size(out, new_t, body / to_px)
                lifts += 1
    out, bumps = _bump_subscripts(out, to_px)
    note = ("최대 라벨 " + format(mx, ".1f") + "px → 본문 " + format(body, "g") + "px · 배율 " + format(k, ".3f")
            + (" · 제목 표지 " + str(marks) if marks else "")
            + (" · 바닥 올림 " + str(lifts) if lifts else "")
            + (" · 첨자 올림 " + str(bumps) if bumps else ""))
    return out, changed[0] + marks + lifts + bumps + repaired, note


def cap_change_note(note):
    """화면에 뜨는 변경 사유(존댓말). `plan_svg_cap` 설명의 `최대 라벨 A px → 본문 B px` 를 옮긴다."""
    m = re.search(r"최대 라벨 ([\d.]+)px → 본문 ([\d.]+)px", note or "")
    span = (" (주요 라벨 " + m.group(1) + " → " + m.group(2) + "px)") if m else ""
    return ("지적(2026-11-24 사용자 「삽화 내 주요 글자 크기가 산문의 일반크기보다 커야 할 이유가 없는데」) "
            "그림 글자를 산문 본문 크기 이하로 줄였습니다" + span + ".")


def add_change_note(lines, i, text):
    """`lines[i]`(`"svg"` 줄)가 든 삽화에 changeNote 를 달거나 이어 붙인다. 줄을 끼우면 True 를 돌려 호출부가 색인을 민다."""
    import json as _json
    indent = len(lines[i]) - len(lines[i].lstrip())
    lo = i
    while lo > 0 and (len(lines[lo - 1]) - len(lines[lo - 1].lstrip()) >= indent or not lines[lo - 1].strip()):
        lo -= 1
    hi = i
    while hi + 1 < len(lines) and (len(lines[hi + 1]) - len(lines[hi + 1].lstrip()) >= indent):
        hi += 1
    for j in range(lo, hi + 1):
        m = re.match(r'^(\s*"changeNote":\s*)(".*")(,?\s*)$', lines[j])
        if m:
            old = _json.loads(m.group(2))
            if text.rstrip(".") in old:
                return False
            lines[j] = m.group(1) + _json.JSONEncoder(ensure_ascii=False).encode(old + " · " + text) + m.group(3)
            return False
    eol = "\r" if lines[i].endswith("\r") else ""
    lines.insert(i, " " * indent + '"changeNote": ' + _json.JSONEncoder(ensure_ascii=False).encode(text) + "," + eol)
    return True


def plan_line_cap(line):
    """JSON 줄 하나(`"svg": "<…>"`)에 `plan_svg_cap` 을 건다. 줄을 풀었다 다시 쓴 결과가 원본과 달라지는
    줄(이스케이프 형태가 다른 줄)은 건드리지 않는다."""
    import json as _json
    m = re.match(r'^(\s*"svg":\s*)(".*")(,?\s*)$', line)
    if not m:
        return line, 0, ""
    try:
        svg = _json.loads(m.group(2))
    except ValueError:
        return line, 0, ""
    if _json.JSONEncoder(ensure_ascii=False).encode(svg) != m.group(2):
        return line, 0, "건너뜀 — 줄 왕복 불일치"
    new, n, note = plan_svg_cap(svg)
    if not n:
        return line, 0, ""
    # 글자 크기가 바뀌면 치수보조선 간격(4px)과 축 이름 거리(0.5em)가 같이 어긋난다 — 바뀐 삽화만 두 규격을 다시 맞춘다.
    from buildlib.checks_content import dim_extension_fixes
    from fix_dim_extension import _replace_line
    from fix_axis_name_gap import fix_svg as _axis_fix
    from audit_figure_balance import _viewbox
    # 분수선(<g class='frac'> 안의 가로선)을 치수보조선으로 오인해 늘리지 않도록 분수 묶음은 자리표시로 가려 둔다.
    saved = []

    def _mask(mm):
        saved.append(mm.group(0))
        return "<!--FRAC" + str(len(saved) - 1) + "-->"

    masked = re.sub(r"<g class='frac'>.*?</g>", _mask, new, flags=re.S)
    # 원래부터 규격 밖이던 보조선(교재 재그림·옛 작도)은 건드리지 않고, 글자 축소가 새로 어긋낸 것만 한 번 맞춘다
    # (맞춘 뒤 다시 재면 이미 옮긴 선이 또 후보가 되어 연쇄로 밀린다).
    pre = {tuple(round(v, 1) for v in o)
           for o, _nw in dim_extension_fixes(re.sub(r"<g class='frac'>.*?</g>", "", svg, flags=re.S))}
    for old, nw in dim_extension_fixes(masked):
        if max(abs(p - q) for p, q in zip(old, nw)) > 4 and tuple(round(v, 1) for v in old) in pre:
            continue                      # 원래 어긋난 선을 크게 옮기는 처방은 교재 재그림을 망친다(응고 ch14 실측)
        moved = _replace_line(masked, old, nw)
        if moved is not None:
            masked = moved
    new = re.sub(r"<!--FRAC(\d+)-->", lambda mm: saved[int(mm.group(1))], masked)
    new, axis_changes = _axis_fix(new, target_em=0.72)   # 0.5em·0.6em 은 글–선 하한(F1)에 걸리는 그림이 있어 허용 상한 0.75em 안쪽 0.72em 으로 둔다
    if axis_changes:
        note += " · 축 이름 거리 " + str(len(axis_changes)) + "곳"
    out = m.group(1) + _json.JSONEncoder(ensure_ascii=False).encode(new) + m.group(3)
    # 글자를 줄이면 콘텐츠가 작아져 위·아래 여백이 한계를 넘기 쉽다 — 바뀐 삽화만 여백을 목표값으로 되돌린다.
    from fix_figure_vertical_balance import plan_line as _vplan
    from rules import MARGIN_TARGET_PX
    out2, moved, vnote = _vplan(out, margin=MARGIN_TARGET_PX)
    if moved:
        out, note = out2, note + " · 여백 " + vnote
    return out, n, note


def _ceil_half(value):
    return -(-value * 2 // 1) / 2


def _floor_half(value):
    return (value * 2 // 1) / 2


def _round_half(value):
    return round(value * 2.0) / 2.0


def _fmt(value):
    return str(int(value)) if float(value).is_integer() else format(value, ".1f")


def plan_line(svg_line):
    """svg 한 줄을 받아 (새 줄, 바뀐 개수, 설명)을 돌려준다. 순수 함수 — 테스트가 부른다."""
    vb = VIEWBOX_RE.search(svg_line)
    sizes = [float(v) for _q, v in FONT_RE.findall(svg_line)]
    if not vb or not sizes:
        return svg_line, 0, ""
    parts = vb.group(1).split()
    if len(parts) != 4:
        return svg_line, 0, ""
    vw = float(parts[2])
    lo = FIGURE_TEXT_MIN_PX * vw / FIGURE_RENDER_WIDTH
    hi = FIGURE_TEXT_MAX_PX * vw / FIGURE_RENDER_WIDTH
    if all(lo <= s <= hi for s in sizes):
        return svg_line, 0, ""                      # 이미 규격 안 — 건드리지 않는다

    ordered = sorted(sizes)
    median = ordered[len(ordered) // 2]
    scale = (TARGET_PX * vw / FIGURE_RENDER_WIDTH) / median

    changed = [0]

    def repl(m):
        old = float(m.group(2))
        new = min(hi, max(lo, _round_half(old * scale)))
        new = _round_half(new)
        if new < lo:                                # clamp 뒤 반올림이 다시 벗어나지 않게
            new = _round_half(lo + 0.5)
        if new > hi:
            new = _round_half(hi - 0.5)
        if abs(new - old) > 1e-9:
            changed[0] += 1
        return "font-size=" + m.group(1) + _fmt(new) + m.group(1)

    return FONT_RE.sub(repl, svg_line), changed[0], (
        "viewBox " + _fmt(vw) + " · 배율 " + format(scale, ".2f")
        + " · 규격 font-size " + format(lo, ".1f") + "~" + format(hi, ".1f"))


def subject_dirs(names, mine):
    """`data/` 아래에서 **내 과목** 폴더만 고른다. 순수 함수 — 테스트가 부른다.

    과목 이름은 접두어다(`SUBJECT_BY_BRANCH` 의 `공학수학` ↔ 폴더 `공학수학 1`) —
    `new_subject.inherited_subject_dirs` 와 같은 규약을 쓴다.

    ★ 열린 날 2026-07-28. 이 파일은 처음에 `DATA = data/열역학` 으로 **과목을 하드코딩**했다.
    공통 도구(`tools/`)인데 한 과목만 보므로, 다른 과목은 같은 규격 위반을 **손으로** 고치게 된다 —
    그게 바로 이 도구가 없애려던 '삽화마다 위계가 갈라지는' 결함이다.
    AGENTS 「공통 vs 과목별」이 경고하는 부류(공통에 과목별 사실을 박지 말 것)라 여기서 뒤집는다.
    """
    return [n for n in names if mine and n.startswith(mine)]


def _my_subject():
    """이 실행이 어느 과목을 보는가. **환경변수 → 갈래** 순으로 본다.

    ★★ **갈래로 묻는 것은 죽은 전제다** (고친 날 2026-09-08). 이 함수는 갈래 이름에서
      과목을 찾았는데, 2026-09-07 평탄화로 갈래가 `main` 하나가 되면서 **어느 과목도
      못 찾는 자**가 됐다 — 그래서 이 도구를 순회기에 물리면 21과목 전부 `exit 2` 였고,
      「삽화 여백 253건」이 **도구가 있는데도 손으로 고칠 일**로 남아 있었다.
      평탄화 뒤의 규약은 `SUBJECT` 환경변수이고(`for_each_subject.py` 가 그것을 준다),
      `inspect_data`·`audit_content` 가 이미 그 규약으로 돈다. 여기만 옛 전제에 남아 있었다.
    ☐ 갈래 조회는 **지우지 않고 뒤에 둔다** — 과목 갈래를 다시 쓰는 곳이 있으면 그대로 돈다.
    """
    env = (os.environ.get("SUBJECT") or "").strip()
    if env:
        return env
    sys.path.insert(0, os.path.join(ROOT, ".claude", "hooks"))
    # 표를 직접 조회하지 않는다 — `subject_of_branch()` 가 챕터 브랜치까지 포함한 정본이다.
    pass  # guard_bash omitted in public mirror
    return subject_of_branch(_current_branch(""))


def main():
    apply = "--apply" in sys.argv
    # --cap: 삽화 글자를 산문 본문 크기 이하로 줄인다(상한 검사 figure_text_max 의 처방).
    cap_mode = "--cap" in sys.argv
    # --skip-file=경로: 한 줄에 `data/<과목>/chNN.json` 하나씩 — 다른 작업자가 쓰는 장을 건너뛴다.
    skip_chapters = set()
    for a in sys.argv:
        if a.startswith("--skip-file="):
            with open(a.split("=", 1)[1], encoding="utf-8") as fh:
                skip_chapters.update(l.strip() for l in fh if l.strip())
    # --floor[=px]: 규격 안이지만 **본문보다 작은** 라벨을 끌어올린다(기본 15px = 본문).
    floor_arg = next((a for a in sys.argv if a == "--floor" or a.startswith("--floor=")), None)
    floor = None
    if floor_arg:
        floor = float(floor_arg.split("=", 1)[1]) if "=" in floor_arg else FIGURE_TEXT_BODY_PX
    # --chapter=chNN: 한 챕터만. 다른 챕터를 같이 고치면 그 챕터의 검수 하이라이트가 오염된다.
    only_ch = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--chapter=")), None)
    if only_ch:
        only_ch = only_ch.replace(".json", "")
    # --except=fig-a,fig-b: 그 삽화만 건너뛴다. 사용자가 **재설계를 보류한** 삽화에
    # 배율만 먼저 걸면 겹침이 더 심해지고, 보류 중인 판단(글자 크기)을 도구가 대신 내려 버린다.
    skip = set()
    for a in sys.argv:
        if a.startswith("--except="):
            skip.update(s.strip() for s in a.split("=", 1)[1].split(",") if s.strip())
    arg = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--subject=")), None)
    mine = arg or _my_subject()
    names = sorted(n for n in os.listdir(DATA_ROOT)
                   if os.path.isdir(os.path.join(DATA_ROOT, n)))
    dirs = subject_dirs(names, mine)
    if not dirs:
        print("거부 — 이 브랜치의 과목 폴더를 찾지 못했다(과목=" + str(mine) + ").\n"
              "  과목 워크트리에서 실행하거나 `--subject=<폴더 접두어>` 를 줄 것.")
        return 2
    DATA = os.path.join(DATA_ROOT, dirs[0])
    print("[대상] data/" + dirs[0])
    total_figs = total_texts = 0
    # 교재풀이 풀이 파일(`교재풀이/sol-chNN.pK.json`)의 그림도 빌드가 장에 합쳐 같은 검사를 받는다 — --cap 은 그것도 돈다.
    targets = [n for n in sorted(os.listdir(DATA)) if re.fullmatch(r"ch\d+\.json", n)]
    sol_dir = os.path.join(DATA, "교재풀이")
    if cap_mode and os.path.isdir(sol_dir):
        targets += ["교재풀이/" + n for n in sorted(os.listdir(sol_dir)) if re.fullmatch(r"sol-ch\d+\.p\d+\.json", n)]
    # 다시 그린 교재 문제 그림(`private/<과목>/chNN.textbook-figures-redraw.json`)도 빌드가 삽화 검사에 먹인다
    #   (checks_content.textbook_redraw_figures). 이 파일엔 changeNote 칸이 없어 사유는 달지 않는다.
    priv_dir = os.path.join(ROOT, "private", dirs[0])
    if cap_mode and os.path.isdir(priv_dir):
        targets += ["private:" + n for n in sorted(os.listdir(priv_dir)) if re.fullmatch(r"ch\d+\.textbook-figures-redraw\.json", n)]
    for name in targets:
        base = os.path.basename(name.replace("private:", ""))
        ch_of = re.match(r"(?:sol-)?(ch\d+)", base).group(1)
        if only_ch and ch_of != only_ch:
            continue
        is_priv = name.startswith("private:")
        path = os.path.join(priv_dir, name[len("private:"):]) if is_priv else os.path.join(DATA, name)
        rel = ("private/" + dirs[0] + "/" + name[len("private:"):]) if is_priv else ("data/" + dirs[0] + "/" + name)
        if rel in skip_chapters:
            print("  " + name + ": 건너뜀 (--skip-file)")
            continue
        lines = open(path, encoding="utf-8", newline="").read().split("\n")
        touched = 0
        for i, line in enumerate(lines):
            if '"svg":' not in line:
                continue
            fig = "?"
            for back in range(i - 1, max(i - 6, -1), -1):
                m = FIG_ID_RE.search(lines[back])
                if m:
                    fig = m.group(1)
                    break
            if fig in skip:
                print("  " + name + " · " + fig + ": 건너뜀 (--except)")
                continue
            new_line, n, note = (plan_line_cap(line) if cap_mode
                                 else plan_line_floor(line, floor) if floor is not None
                                 else plan_line(line))
            if not n:
                continue
            print("  " + name + " · " + fig + ": 글자 " + str(n) + "개 — " + note)
            lines[i] = new_line
            if cap_mode and not is_priv:
                # 줄을 끼우면 svg 줄이 한 칸 밀려 다음 순회에서 한 번 더 보이지만, 이미 줄인 뒤라 바뀌는 것이 없다.
                add_change_note(lines, i, cap_change_note(note))
            touched += 1
            total_figs += 1
            total_texts += n
        if touched and apply:
            open(path, "w", encoding="utf-8", newline="").write("\n".join(lines))
    print()
    print(("반영" if apply else "미리보기") + " — 삽화 " + str(total_figs)
          + "개 · 글자 " + str(total_texts) + "개")
    if not apply:
        print("실제로 쓰려면 --apply 를 붙일 것")
    return 0


if __name__ == "__main__":
    sys.exit(main())
