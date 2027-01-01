# -*- coding: utf-8 -*-
"""점 표식 여백 · 축에 꿰인 상자 · 한 줄 짝 간격 — 삽화 배치 자 셋(열린 날 2026-11-20).

checks_svg 의 글자 상자·선분 수집기를 그대로 쓴다(같은 대상을 두 자로 재면 갈라진다).
"""
import math
import re

from .checks_svg import (GROUPING_MIN_RATIO, LABEL_PAIR_RATIO_MAX, POINT_MARKER_MAX_R, _attr, _drawable, _effective,
                         _inherited_attr, _is_caption_text, _stroked_ellipse_segments, _svg_segments, _svg_texts,
                         _text_bbox)

# 고른 값: 점 표식 테두리 바깥(반지름 + 선 굵기 절반)에서 글자 상자까지의 하한(px).
#   근거 — 굽은 둘레 하한 F1c 가 6 이고, 점 표식 곁 이름표는 그 점을 가리키느라 붙는 것이 정상이라(checks_svg F1 주석
#   「원 둘레는 교차 검사에만」) 6 의 절반을 하한으로 둔다. 실측: 열역학 ch06 fig-carnot-pv 의 「등온 압축 (T_L)」은
#   점 3 테두리에 -0.3(상자가 선 굵기 안으로 들어감)이었고, 같은 그림의 제 이름표 「1」~「4」는 6.5~8.6 이다.
POINT_MARKER_LABEL_GAP_MIN = 3.0

# 고른 값: 축에 꿰인 상자 가운데와 축의 어긋남 허용(px). 이 리포 좌표는 정수·반 정수라 1.5 는 반올림 잡음보다 크고,
#   실측 결함(열역학 ch06 fig-temp-scale-build 의 T₂ 상자, 20px)보다 한참 작다.
AXIS_BOX_OFFSET_TOL = 1.5


def point_markers(svg):
    """점 표식 `(cx, cy, 바깥 반지름)` — 반지름 ≤ POINT_MARKER_MAX_R 이고 채움이나 테두리가 있는 원.

    바깥 반지름은 테두리 굵기의 절반을 더한 값이다(화면에서 잉크가 끝나는 자리).
    못 보는 것: 변환(transform) 안의 원 · `rate-dot`(시간율 점은 글자의 일부라 뺀다).
    """
    svg = _drawable(svg)
    out = []
    for m in re.finditer(r"<circle([^>]*?)/?>", svg):
        a = m.group(1)
        if "rate-dot" in (_attr(a, "class", "") or ""):
            continue
        try:
            r = float(_attr(a, "r", "0"))
            cx, cy = float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))
        except ValueError:
            continue
        if not 0 < r <= POINT_MARKER_MAX_R:
            continue
        stroke = _effective(svg, m.start(), a, "stroke")
        fill = (_effective(svg, m.start(), a, "fill", "") or "").strip().lower()
        stroked = stroke not in (None, "none")
        if not stroked and fill in ("", "none"):
            continue
        try:
            sw = float(_effective(svg, m.start(), a, "stroke-width", "1") or 1) if stroked else 0.0
        except ValueError:
            sw = 1.0
        out.append((cx, cy, r + sw / 2.0))
    return out


def point_marker_label_gap_hits(svg, floor=POINT_MARKER_LABEL_GAP_MIN):
    """글자 상자가 점 표식 테두리에 붙은 자리 — `[(글자, (cx, cy), 여백px)]`. 순수 함수 — 감사·회귀가 함께 쓴다.

    재는 것: 점 표식(`point_markers`)마다 바깥 반지름에서 글자 상자(`_text_bbox`)까지의 거리가 `floor` 미만인지.
      음수면 상자가 표식 잉크 안으로 들어간 것이다.
    왜: F1(0.5em)·F1c(6px)는 원 둘레를 일부러 안 재고(점 이름표가 무더기로 걸려서 — checks_svg F1 주석), 교차 검사는
      글자를 **관통**할 때만 잡는다. 그래서 「붙었지만 안 꿰뚫은」 글자는 어느 자에도 안 걸렸다 — 열역학 ch06
      fig-carnot-pv 「등온 압축 (T_L)」의 (T_L) 이 점 3 원에 닿았는데 빌드는 초록이었다(사용자 2026-11-20
      「TL이 3번 점과 가까운게 불편함이 안느껴지나」).
    못 보는 것: 변환 안의 글자·원 · 글자 상자와 잉크의 차이(상자는 잉크보다 위아래로 넉넉하다).
    """
    marks = point_markers(svg)
    if not marks:
        return []
    out = []
    for t in _svg_texts(svg):
        if t["rot"] or not t["s"].strip():
            continue
        b = _text_bbox(t)
        for cx, cy, R in marks:
            dx = max(b[0] - cx, 0.0, cx - b[2])
            dy = max(b[1] - cy, 0.0, cy - b[3])
            gap = math.hypot(dx, dy) - R
            if gap < floor:
                out.append((t["s"].strip()[:20], (cx, cy), gap))
    return out


# 고른 값: 점 표식이 선 「위」라고 볼 여유(px, 바깥 반지름에 더한다) — 곡선을 선분으로 펴는 오차(현 1.5)와 같은 값.
MARKER_ON_LINE_TOL = 1.5
# 고른 값: 한 그림에서 선 위 점이 이만큼 이상이고 절반 이상일 때만 「점이 선 위에 찍히는 그림」으로 본다.
#   점 대부분이 선 밖인 그림(분자·격자점·범례 점)은 떠 있는 것이 뜻이라 묻지 않는다.
MARKER_ON_LINE_MIN = 3
# 고른 값: 「떠 있다」로 볼 거리(바깥 반지름의 배수). 첫 측정에서 관리도·산점도 자료점은 반지름의 1~4배,
#   결함인 앨리어싱 표본점은 8배 넘게 떨어져 그 사이를 갈랐다.
MARKER_OFF_LINE_RATIO = 5.0


def offcurve_marker_hits(svg, tol=MARKER_ON_LINE_TOL):
    """점 대부분이 선 위에 찍힌 그림에서 혼자 선 밖에 뜬 점 — `[((cx, cy), 가장 가까운 선까지 px)]`. 순수 함수. **후보**.

    재는 것: 점 표식(`point_markers`)마다 가장 가까운 선분(`_svg_segments`)까지 거리. 바깥 반지름 + tol 안이면 「선 위」.
      선 위 점이 MARKER_ON_LINE_MIN 이상이고 절반 이상인 그림에서, 선 밖 점을 낸다.
    왜: 계측 ch07 fig-ch07-aliasing 의 표본점 일곱 중 셋이 원신호·가짜 주파수 곡선 어느 위에도 없이 떠 있었다 —
      표본점은 곡선 위의 값이라 그림이 틀린 말을 했다(조정자 2026-11-20, 카르노 P-v 지적 배치의 소급).
    못 보는 것: 일부러 선 밖에 둔 점(범례·이름표 받침점 — 그래서 후보만 낸다) · 변환 안의 도형 · 점이 맞는 곡선이 아닌
      다른 선 위에 우연히 놓인 경우.
    """
    marks = point_markers(svg)
    if len(marks) < MARKER_ON_LINE_MIN:
        return []
    # 원 둘레도 선이다 — 모어원 위 응력점이 「떠 있다」로 잡히던 첫 측정 오탐(응고 ch11 셋)을 막는다.
    segs = _svg_segments(svg) + _stroked_ellipse_segments(svg)
    if not segs:
        return []
    texts = [(_text_bbox(t), t) for t in _svg_texts(svg) if t["s"].strip() and not t["rot"]]

    def legend(mk):
        # 범례 점 — 바로 오른쪽(1.5em 안) 같은 높이에 글자가 붙은 점은 설명용이라 곡선과 무관하다(유체 ch03 무게·부력중심)
        return any(0 <= b[0] - (mk[0] + mk[2]) <= 1.5 * t["fs"] and b[1] <= mk[1] <= b[3] for b, t in texts)

    def dist(mk):
        cx, cy = mk[0], mk[1]
        best = None
        for x0, y0, x1, y1 in segs:
            dx, dy = x1 - x0, y1 - y0
            den = dx * dx + dy * dy
            t = 0.0 if not den else max(0.0, min(1.0, ((cx - x0) * dx + (cy - y0) * dy) / den))
            d = math.hypot(cx - (x0 + t * dx), cy - (y0 + t * dy))
            best = d if best is None or d < best else best
        return best
    rows = [(mk, dist(mk)) for mk in marks]
    on = [mk for mk, d in rows if d <= mk[2] + tol]
    if len(on) < MARKER_ON_LINE_MIN or 2 * len(on) < len(rows):
        return []
    # 선 곁에 흩어진 자료점(관리도·산점도 — 첫 측정 5~20px)은 선 「근처」가 뜻이라 뺀다. 바깥 반지름의
    #   MARKER_OFF_LINE_RATIO 배를 넘게 떨어진 점만 낸다(앨리어싱 표본점은 40px 넘게 떠 있었다).
    return [((mk[0], mk[1]), d) for mk, d in rows
            if d > max(mk[2] + tol, MARKER_OFF_LINE_RATIO * mk[2]) and not legend(mk)]


def axis_box_offset_hits(svg, tol=AXIS_BOX_OFFSET_TOL):
    """연결선 축에 꿰인 상자의 가운데가 축에서 비켜난 자리 — `[(축 방향, 축 좌표, 상자 가운데, 어긋남)]`. 순수 함수.

    재는 것: 테두리 있는 상자(`rect`, 점선 안내 `class='guide'` 는 뺀다)의 위·아래 변(가로 축이면 좌·우 변)에 끝이 닿는
      곧은 세로(가로) 선분이 있고, 같은 좌표에 장치 원(반지름 > POINT_MARKER_MAX_R)의 중심이 있으면 그 좌표를 축으로 본다.
      상자 가운데와 축이 `tol` 넘게 어긋나면 낸다.
    왜: 열역학 ch06 fig-temp-scale-build 에서 원 A·B 와 세로 연결선은 x=150 축 위인데 T₂ 상자만 가운데가 170 이었다
      (사용자 2026-11-20 「T2를 약간 편심으로 할 이유가 있나?」). 상자 쪽 자는 칸 안 글자의 세로 중앙(C28)만 보고,
      「무엇에 꿰인 상자인가」는 아무도 안 물었다.
    못 보는 것: 장치 원이 없는 축(상자끼리만 이은 흐름도 — 일부러 비켜 잇는 배관이 흔해 뺐다) · 한 변만 닿는 끝 상자
      (같은 그림의 T₁·T₃ — 사람이 본다) · 변환 안의 도형 · 굽은 연결선.
    """
    d = _drawable(svg)
    rects = []
    for m in re.finditer(r"<rect([^>]*?)/?>", d):
        a = m.group(1)
        if _effective(d, m.start(), a, "stroke") in (None, "none") or "guide" in (_attr(a, "class", "") or ""):
            continue
        try:
            x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
            w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        except ValueError:
            continue
        if w > 0 and h > 0:
            rects.append((x, y, x + w, y + h))
    if not rects:
        return []
    devices = []
    for m in re.finditer(r"<circle([^>]*?)/?>", d):
        a = m.group(1)
        try:
            if float(_attr(a, "r", "0")) > POINT_MARKER_MAX_R:
                devices.append((float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0"))))
        except ValueError:
            continue
    if not devices:
        return []
    # 상자마다 변에 끝이 닿는 수직 선분의 좌표를 모은다 — 축이 둘 이상 닿는 상자(열교환기·분기 상자)는
    #   여러 관이 일부러 갈라 들어오는 자리라 「꿰인 상자」가 아니다(첫 측정 19건 중 그런 상자가 대부분이었다).
    touch = {}
    for x0, y0, x1, y1 in _svg_segments(svg):
        if abs(x0 - x1) <= 0.5 and abs(y0 - y1) > 0.5:
            axis, ends, k = "세로", (y0, y1), round((x0 + x1) / 2.0, 1)
        elif abs(y0 - y1) <= 0.5 and abs(x0 - x1) > 0.5:
            axis, ends, k = "가로", (x0, x1), round((y0 + y1) / 2.0, 1)
        else:
            continue
        for rc in rects:
            lo, hi, e0, e1 = (rc[0], rc[2], rc[1], rc[3]) if axis == "세로" else (rc[1], rc[3], rc[0], rc[2])
            if lo + 0.5 < k < hi - 0.5:
                for edge in (e0, e1):
                    if any(abs(e - edge) <= 1.0 for e in ends):
                        touch.setdefault((rc, axis), set()).add((k, edge))
    out = []
    for (rc, axis), kes in sorted(touch.items()):
        ks = {k for k, _e in kes}
        # 꿰인 상자 = 한 축이 마주 보는 두 변에 다 닿는다. 한 변만 닿는 끝 상자(탱크 옆구리로 든 관 · 일부러
        #   비켜 친 편심 충돌선)는 비켜 잇는 것이 뜻일 수 있어 뺀다(2차 측정 2건이 둘 다 그런 끝 상자였다).
        if len(ks) != 1 or len(kes) != 2:
            continue
        k = next(iter(ks))
        dev = [cx for cx, _cy in devices] if axis == "세로" else [cy for _cx, cy in devices]
        if not any(abs(k - c) <= 0.5 for c in dev):
            continue
        centre = (rc[0] + rc[2]) / 2.0 if axis == "세로" else (rc[1] + rc[3]) / 2.0
        if abs(centre - k) > tol:
            out.append((axis, k, centre, centre - k))
    return out


# 고른 값: 선도 기준선으로 볼 가로선의 최소 길이(px). 그림 폭 560 의 약 1/5 — 이보다 짧은 가로선은 받침 · 치수 끝 같은 부품이다.
DIAGRAM_BASE_MIN_LEN = 120.0
# 고른 값: 선도 선 끝이 기준선 「위」라고 볼 허용(px). 좌표가 정수 · 반 정수라 0.6 은 반올림 잡음보다 크고 결함(25px)보다 한참 작다.
DIAGRAM_END_TOL = 0.6
# 고른 값: 선도 선으로 볼 꼭짓점 수 상한. 계단 · 꺾은선 선도는 6~8 점이고, 처짐곡선 · 함수 곡선을 편 꺾은선은 수십 점이다.
DIAGRAM_MAX_POINTS = 12
# 고른 값: 선도 선이 기준선 길이를 덮는 최소 비율. 실측 결함 셋은 0.84~0.92 — 기준선 일부에만 걸친 짧은 꺾은선(화살 · 지시선)을 뺀다.
DIAGRAM_MIN_COVER = 0.6
# 고른 값: 선도 선의 모든 점이 기준선에서 떨어질 수 있는 최대 높이(px) — 칸 하나의 높이. 위 칸 부재 그림까지 닿으면 남의 선이다.
DIAGRAM_MAX_RISE = 140.0


def _grey(col):
    """무채색인가 — `#rrggbb` 의 세 채널 차가 0x20 이하. 기준선 · 부재 윤곽은 회색, 선도 선은 유채색이라는 리포 색 배정."""
    m = re.fullmatch(r"#([0-9a-fA-F]{6})", (col or "").strip())
    if not m:
        return False
    rgb = [int(m.group(1)[i:i + 2], 16) for i in (0, 2, 4)]
    return max(rgb) - min(rgb) <= 0x20


def diagram_open_end_hits(svg):
    """선도(축력 · 비틀림모멘트 · 전단력 · 응력 분포)의 선이 양 끝에서 0 기준선까지 안 내려온 자리 — `[(색, 시작점, 끝점, 기준선 y)]`. 순수 함수.

    재는 것: 회색 가로 실선(길이 ≥ DIAGRAM_BASE_MIN_LEN, 양 끝에 화살촉 없음 = 눈금축이 아닌 0 기준선) 위아래로,
      같은 유채색 곧은 선 조각(선 · 꺾은선 · M/L/H/V 경로)을 끝점 1.5px 안에서 이은 사슬이 x 가 한 방향으로만 가고
      꼭짓점 ≤ DIAGRAM_MAX_POINTS · 기준선 길이의 DIAGRAM_MIN_COVER 이상을 덮으면 선도 선으로 본다. 그 양 끝의 y 가
      기준선 y 와 DIAGRAM_END_TOL 넘게 다르면 낸다 — 선도는 0 에서 시작해 0 으로 닫혀야 한다.
    왜: 고체 ch09 fig-nonuniform-torsion 의 토크선도가 T 높이에서 시작해 T₂ 높이에서 끝나 양 끝이 떠 있었다(사용자
      2026-11-22 「이거 왜 양 끝에서 0으로 수직선 안내려오지 토크선도」). 같은 꼴이 ch06 전단력선도 · ch09 전단응력 분포에도
      있었는데 어느 자도 선도의 양 끝을 묻지 않았다.
    못 보는 것: 칠한 닫힌 조각(Z 로 닫혀 늘 0 에 닿는다 — 대신 비스듬히 닫힌 변은 못 본다) · 곡선(C/Q/A) 선도 ·
      변환 안의 도형 · 눈금축(화살촉 달린 축) 위의 선도 — 함수 그래프와 갈라지지 않아 뺐다.
    """
    d = _drawable(svg)
    # 화살촉(칠한 작은 삼각형 경로)의 꼭짓점 — 기준선 끝 근처에 있으면 그 가로선은 눈금축이다
    tips = []
    for m in re.finditer(r"<path([^>]*?)/?>", d):
        a = m.group(1)
        dd = _attr(a, "d", "") or ""
        if re.search(r"[Zz]", dd) and (_attr(a, "fill", "none") or "none") != "none":
            v = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", dd)]
            pts = list(zip(v[0::2], v[1::2]))
            if 3 <= len(pts) <= 4:
                xs, ys = [p[0] for p in pts], [p[1] for p in pts]
                if max(xs) - min(xs) <= 20 and max(ys) - min(ys) <= 20:
                    tips.extend(pts)
    # 축 이름(t · x · ω 처럼 세 글자 이하)이 가로선 오른끝 1.5em 안에 붙어 있으면 그 선은 함수 그래프의 눈금축이다
    axis_names = [t for t in _svg_texts(svg) if not t["rot"] and 0 < len(t["s"].strip()) <= 3]

    def is_axis(lo, hi, y):
        if any(abs(ty - y) <= 10 and (abs(tx - lo) <= 15 or abs(tx - hi) <= 15) for tx, ty in tips):
            return True
        return any(abs(t["y"] - y) <= t["fs"] and -2 <= _text_bbox(t)[0] - hi <= 1.5 * t["fs"] for t in axis_names)
    # 가로 변(부재 윗변 · 짧은 회색선) — 선 끝이 여기 앉으면 이 변이 그 선의 0 이다
    bases, pieces, edges = [], {}, []
    for m in re.finditer(r"<rect([^>]*?)/?>", d):
        a = m.group(1)
        if _effective(d, m.start(), a, "stroke") in (None, "none") or _attr(a, "transform"):
            continue
        try:
            x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
            w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        except ValueError:
            continue
        edges += [(x, x + w, y), (x, x + w, y + h)]
    for m in re.finditer(r"<(line|polyline|path)\b([^>]*?)/?>", d):
        tag, a = m.group(1), m.group(2)
        if (_attr(a, "stroke-dasharray") or "guide" in (_attr(a, "class", "") or "")
                or _attr(a, "transform") or _inherited_attr(d, m.start(), "transform")):
            continue
        col = (_effective(d, m.start(), a, "stroke", "") or "").strip().lower()
        if tag == "line":
            try:
                x1, y1, x2, y2 = (float(_attr(a, k, "0")) for k in ("x1", "y1", "x2", "y2"))
            except ValueError:
                continue
            pts = [(x1, y1), (x2, y2)]
            if _grey(col) and abs(y1 - y2) < 0.01:
                lo, hi = min(x1, x2), max(x1, x2)
                if hi - lo >= DIAGRAM_BASE_MIN_LEN and not is_axis(lo, hi, y1):
                    bases.append((lo, hi, y1))
                else:
                    edges.append((lo, hi, y1))
                continue
        elif tag == "polyline":
            if (_attr(a, "fill", "none") or "none") != "none":
                continue
            v = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", _attr(a, "points", "") or "")]
            pts = list(zip(v[0::2], v[1::2]))
        else:
            dd = _attr(a, "d", "") or ""
            if (_attr(a, "fill", "") or "") != "none" or re.search(r"[^MLHVmlhv0-9.,\s-]", dd) or re.search(r"[mlhv]", dd):
                continue
            pts, cur = [], None
            for cmd, args in re.findall(r"([MLHV])([^MLHV]*)", dd):
                v = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", args)]
                if cmd in "ML":
                    for i in range(0, len(v) - 1, 2):
                        cur = (v[i], v[i + 1])
                        pts.append(cur)
                elif cur is not None:
                    for val in v:
                        cur = (val, cur[1]) if cmd == "H" else (cur[0], val)
                        pts.append(cur)
        if col and not _grey(col) and col != "none" and len(pts) >= 2:
            pieces.setdefault(col, []).append(pts)
    if not bases or not pieces:
        return []
    marks = point_markers(svg)

    def on_edge(p):
        return any(lo - 0.5 <= p[0] <= hi + 0.5 and abs(p[1] - y) <= DIAGRAM_END_TOL for lo, hi, y in edges)

    def near(p, q):
        return abs(p[0] - q[0]) <= 1.5 and abs(p[1] - q[1]) <= 1.5
    out = []
    for col, group in sorted(pieces.items()):
        group = [list(p) for p in group]
        joined = True
        while joined:
            joined = False
            for i, a in enumerate(group):
                for j, b in enumerate(group):
                    if i == j or not a or not b:
                        continue
                    if near(a[-1], b[0]):
                        group[i], group[j] = a + b[1:], []
                    elif near(a[-1], b[-1]):
                        group[i], group[j] = a + b[::-1][1:], []
                    elif near(a[0], b[-1]):
                        group[i], group[j] = b + a[1:], []
                    else:
                        continue
                    joined = True
                    break
                if joined:
                    break
            group = [g for g in group if g]
        for chain in group:
            if chain[0][0] > chain[-1][0]:
                chain = chain[::-1]
            xs = [p[0] for p in chain]
            ys = [p[1] for p in chain]
            # 곧은 막대 한 줄(보 · 짝힘 팔)은 선도가 아니다 — 꼭짓점 셋 이상이고 높이가 바뀌어야 값이 그려진 선이다
            # x 가 거꾸로 가는 것은 이음 허용(1.5)만큼까지 — 세로 점프를 선 둘로 그리면 굵기 반만큼 비켜 이어진다
            if (len(chain) < 3 or len(chain) > DIAGRAM_MAX_POINTS or max(ys) - min(ys) < 1.0
                    or any(b - a < -1.5 for a, b in zip(xs, xs[1:]))):
                continue
            lo, hi = min(xs), max(xs)
            fits = [(abs(sum(ys) / len(ys) - by), by) for bx0, bx1, by in bases
                    if bx0 - 2 <= lo and hi <= bx1 + 2 and hi - lo >= DIAGRAM_MIN_COVER * (bx1 - bx0)
                    and max(abs(y - by) for y in ys) <= DIAGRAM_MAX_RISE]
            if not fits:
                continue
            by = min(fits)[1]      # 가장 가까운 기준선 — 전단력 · 굽힘모멘트 칸이 위아래로 쌓인 그림
            s, e = chain[0], chain[-1]
            if abs(s[1] - by) <= DIAGRAM_END_TOL and abs(e[1] - by) <= DIAGRAM_END_TOL:
                continue
            # 끝이 다른 가로 변(부재 윗변 · 다른 회색선) 위에 앉았으면 그 변이 0 이다 — 기준선은 강도 같은 문턱선
            #   (기계재료 ch13 fig-critical-length: 응력은 섬유 윗변에서 출발해 회색 강도선까지 오른다)
            if all(on_edge(p) for p in (s, e)):
                continue
            # 끝에 점 표식(열린 · 칠한 원)이 있으면 불연속을 밝힌 함수 그래프다(공수2 ch12 fig-12-q02-half-ramp)
            if any(math.hypot(p[0] - cx, p[1] - cy) <= r + 1.5 for p in (s, e) for cx, cy, r in marks):
                continue
            out.append((col, s, e, by))
    return out


def row_pair_gap_hits(svg):
    """한 줄에 나란한 글자 짝의 사이 간격이 같은 꼴 짝끼리 갈린 자리 — `[(사유, 미리보기)]`. 순수 함수. **후보**만 낸다.

    재는 것: 캡션·돌린 글자를 뺀 글자 가운데 같은 색·크기·굵기이고 baseline 이 0.25em 안인 이웃 둘(사이에 다른 글자
      없음, 간격 0~3em)을 짝으로 보고, 같은 꼴(정렬 꼴 포함) 짝이 둘 이상이면 가장 넓은 간격이 가장 좁은 간격
      (0.25em 아래는 0.25em 으로 본다)의 LABEL_PAIR_RATIO_MAX 배를 넘는지. 둘 다 가운데 정렬인 짝과, 한 줄에서
      묶음 사이로 보이는 간격(그 줄 최소의 GROUPING_MIN_RATIO 배 이상)은 뺀다.
    왜: 열역학 ch06 fig-carnot-pv 에서 「Q_H」↔「등온 팽창 (T_H)」은 약 24px, 「Q_L」↔「등온 압축 (T_L)」은 약 10px
      로 같은 묶음이 위아래에서 다르게 벌어져 있었다(사용자 2026-11-20 「QH랑 등온 팽창 이거 문구 사이 안가까운
      이유가 뭐지」). C21(색 묶음)은 **세로로 쌓인** 글줄만, C31(짝 라벨)은 **글자–도형** 거리만 재서, 가로로 나란한
      묶음 안 간격은 아무 자도 안 물었다.
    못 보는 것: 짝이 하나뿐인 그림(비교할 것이 없다) · 역할이 다른데 우연히 같은 꼴인 글자(C31 과 같은 한계라
      빌드 error 로 올리지 않는다).
    """
    texts = [t for t in _svg_texts(svg)
             if t["fs"] and t["s"].strip() and not t["rot"] and not _is_caption_text(t)]
    boxes = [(_text_bbox(t), t) for t in texts]

    def style(t):
        return (t["fill"], round(t["fs"], 2), t["weight"])
    groups = {}
    for b, t in boxes:
        right = None
        for b2, t2 in boxes:
            if t2 is t or style(t2) != style(t):
                continue
            if abs(t2["y"] - t["y"]) > 0.25 * t["fs"] or b2[0] < b[2]:
                continue
            if right is None or b2[0] < right[0][0]:
                right = (b2, t2)
        if right is None:
            continue
        b2, t2 = right
        gap = b2[0] - b[2]
        if not 0 <= gap <= 3 * t["fs"]:
            continue
        if any(b3[0] >= b[2] and b3[2] <= b2[0] and b3[1] < b[3] and b3[3] > b[1]
               for b3, t3 in boxes if t3 is not t and t3 is not t2):
            continue
        # 둘 다 가운데 정렬이면 각자 제 대상(칸·막대·눈금·부품) 밑에 선 이름표다 — 사이 간격은 글자 길이가
        #   정하는 것이지 묶음이 아니다(첫 측정 후보 13건 중 6건: 자리값 칸 · 막대 이름 · 눈금값 · 열 머리 · 부품 이름).
        if t["anchor"] == "middle" and t2["anchor"] == "middle":
            continue
        # 정렬 꼴(왼쪽·오른쪽 글자의 anchor)까지 같아야 같은 역할의 짝으로 본다 — 「상태 번호|상태 설명」과
        #   「부품 이름|문항 표지」가 우연히 같은 색·크기로 묶이던 자리(응용열 ch08 두 계통도)를 가른다.
        groups.setdefault(style(t) + (t["anchor"], t2["anchor"]), []).append((gap, t, t2, round(t["y"])))
    for key in list(groups):
        # 한 줄에 짝이 여럿이면 그 줄 가장 좁은 간격의 GROUPING_MIN_RATIO 배 이상인 간격은 묶음과 묶음 사이다
        #   (「2장 장부 세우기 · 3장 숫자 채우기」의 장 사이) — 묶음 안 간격만 남긴다. C21 의 블록 경계 문턱과 같은 값.
        rows = {}
        for p in groups[key]:
            rows.setdefault(p[3], []).append(p)
        kept = []
        for row in rows.values():
            low = min(p[0] for p in row)
            kept += [p for p in row if len(row) == 1 or p[0] < GROUPING_MIN_RATIO * max(low, 0.25 * p[1]["fs"])]
        groups[key] = kept
    hits = []
    for _key, pairs in sorted(groups.items(), key=lambda kv: str(kv[0])):
        if len(pairs) < 2:
            continue
        pairs.sort(key=lambda p: p[0])
        near, far = pairs[0], pairs[-1]
        if far[0] <= LABEL_PAIR_RATIO_MAX * max(near[0], 0.25 * far[1]["fs"]):
            continue
        hits.append((
            "한 줄 짝의 사이 간격이 갈렸다 — %.1fpx 대 %.1fpx (상한 %.1f배). 같은 꼴 묶음은 안 간격을 맞출 것"
            % (near[0], far[0], LABEL_PAIR_RATIO_MAX),
            "%s|%s  ↔  %s|%s" % (near[1]["s"].strip()[:12], near[2]["s"].strip()[:12],
                                 far[1]["s"].strip()[:12], far[2]["s"].strip()[:12])))
    return hits


# 고른 값: 벡터 합 닫힘 허용(px). 이 리포 화살 좌표는 정수·반 정수이고 화살촉 끝은 소수 둘째 자리라 4 는 반올림 잡음의 몇 배이고,
#   실측 결함(동역학 ch16 fig-relative-velocity-triangle, 합 화살이 20px 아래에서 시작)보다 한참 작다.
VECTOR_SUM_TOL = 4.0
# 고른 값: 「합 후보」로 볼 화살의 거리(px) — 첫 화살 꼬리와 마지막 화살 머리에서 둘 다 이 안이면 합을 그리려던 화살로 본다.
#   실측: 2026-11-22 전 과목 그림 2816장의 이은 화살 사슬 18 개 가운데 닫혔거나 후보 없음 17, 어긋난 것 1(위 결함).
VECTOR_SUM_NEAR = 60.0


def _head_arrows(svg):
    """`(꼬리, 끝, 색)` — 선(line) + 같은 색 삼각 화살촉(path/polygon)이 선 끝에 붙은 화살.

    끝은 화살촉 꼭짓점 가운데 꼬리에서 가장 먼 것. 못 보는 것: 곡선 화살 · marker-end · 변환 안 화살 · 다각 화살촉.
    """
    svg = _drawable(svg)
    heads = []
    for m in re.finditer(r"<(path|polygon)\b([^>]*?)/?>", svg):
        a = m.group(2)
        fill = (_attr(a, "fill", "none") or "none").strip().lower()
        raw = _attr(a, "points" if m.group(1) == "polygon" else "d", "") or ""
        if fill == "none" or re.search(r"[CcQqAaSs]", raw):
            continue
        nums = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", raw)]
        if len(nums) == 6:
            heads.append((fill, [(nums[0], nums[1]), (nums[2], nums[3]), (nums[4], nums[5])]))
    out = []
    for m in re.finditer(r"<line([^>]*?)/?>", svg):
        a = m.group(1)
        try:
            x1, y1, x2, y2 = (float(_attr(a, k)) for k in ("x1", "y1", "x2", "y2"))
        except (TypeError, ValueError):
            continue
        col = (_attr(a, "stroke", "") or "").strip().lower()
        if not col or math.hypot(x2 - x1, y2 - y1) < 20:
            continue
        for fill, vs in heads:
            cx, cy = sum(v[0] for v in vs) / 3, sum(v[1] for v in vs) / 3
            if fill != col or math.hypot(cx - x2, cy - y2) >= math.hypot(cx - x1, cy - y1) or \
                    min(math.hypot(v[0] - x2, v[1] - y2) for v in vs) > 16:
                continue
            out.append(((x1, y1), max(vs, key=lambda v: math.hypot(v[0] - x1, v[1] - y1)), col))
            break
    return out


def vector_sum_closure_hits(svg, tol=VECTOR_SUM_TOL, near=VECTOR_SUM_NEAR):
    """꼬리–머리로 이은 두 화살의 합 화살이 삼각형을 안 닫는 자리 — `[(첫 꼬리, 마지막 머리, 후보 꼬리, 후보 머리)]`. 순수 함수.

    재는 것: 색이 다른 두 화살 A·B 가 A 머리 ≈ B 꼬리(tol 안)로 이어졌을 때, 제3의 화살 C 가 A 꼬리와 B 머리
      양쪽에서 `near` 안에 있으면 C 는 합(A + B)을 그리려던 화살이다 — 그런데 C 꼬리가 A 꼬리에서, 또는 C 머리가 B 머리에서
      tol 을 넘게 떨어져 있으면 삼각형이 안 닫힌 것이다(합 = 첫 꼬리 → 마지막 머리).
    왜: 동역학 ch16 「병진 몫과 회전 몫을 이으면 삼각형이 닫힌다」 그림은 합 화살이 병진 몫 꼬리보다 20px 아래에서 시작해 회전 몫
      중간에서 끝났다(사용자 2026-11-22 「합 화살표 왜저래」). 길이·각 자는 있어도 «세 화살이 한 삼각형을 이룬다»는 자는 없었다.
    못 보는 것: 합 화살이 후보 거리 밖에 놓인 경우 · 화살 셋 미만 · 곡선·marker 화살 · 이은 사슬이 셋 이상인 다각형(양 끝 둘만 본다).
    """
    arrows = _head_arrows(svg)
    hits = []
    for i, a in enumerate(arrows):
        for j, b in enumerate(arrows):
            if i == j or a[2] == b[2] or math.hypot(a[1][0] - b[0][0], a[1][1] - b[0][1]) > tol:
                continue
            for k, c in enumerate(arrows):
                if k in (i, j) or c[2] in (a[2], b[2]):
                    continue
                dt = math.hypot(c[0][0] - a[0][0], c[0][1] - a[0][1])
                dh = math.hypot(c[1][0] - b[1][0], c[1][1] - b[1][1])
                if dt <= near and dh <= near and (dt > tol or dh > tol):
                    hits.append((a[0], b[1], c[0], c[1]))
    return hits
