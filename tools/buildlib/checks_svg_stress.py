# -*- coding: utf-8 -*-
"""응력 화살표 · 응력 이름표 · 가로지르는 좌표축 — 삽화 자 셋(열린 날 2026-11-22).

사용자(고체 ch11 · ch12 삽화 넷): 「전단응력 이거 모서리 붙이지 말라니까 화살표랑 외형선이랑 붙이는걸 왜캐
좋아하지」 · 「타우를 왜 도형 안에다 집어넣는건데 바깥에 두라니까」 · 「시그마를 화살표 바로 위나 옆으로 안두는건데」
· 「이거 왜 축선인데 화살표 머리를 축선 끝에 표현안해」. 앞의 둘은 2026-09-08 에 이미 한 번 지적됐는데 그때 만든
자(`audit_convention_drift --check=arrow-on-outline`)는 후보 목록이라 빌드가 안 막았고, 화살촉이 `<line>` 바로
뒤에 오는 짝만 셌으며, 안쪽에 나란히 붙은 화살은 안 봤다. 그래서 손으로 그린 장 JSON 삽화가 그대로 남았다.

checks_svg 의 화살표 기하(`arrow_geometry`)·글자 상자·속성 상속을 그대로 쓴다(같은 대상을 두 자로 재면 갈라진다).
"""
import math
import re

from .checks_svg import (POINT_MARKER_MAX_R, _attr, _drawable, _effective, _path_polyline, _svg_texts,
                         _tagged_group_spans, _text_bbox, arrow_geometry)

# 변과 나란한 것이 뜻인 선 — 치수선 · 기준선 · 좌표축 · 지시선. 묶음(`<g class>`)이나 화살 자루 자신에 붙인다.
#   목록은 audit_convention_drift.ARROW_ON_OUTLINE_SKIP_ROLES 에 지시선(leader)을 더한 것.
HUG_SKIP_ROLES = ("dim", "measure", "guide", "axis", "datum", "leader")

# 고른 값: 화살과 변이 「나란하다」고 볼 각(도). 전단 화살은 변과 0도, 수직응력 화살은 90도로 만난다.
HUG_ANGLE_DEG = 8.0
# 고른 값: 화살 축선이 변 바깥으로 이보다 가까우면 「얹힘」. 판정 표본 B(docs/삽화-규격.md 「여백 눈금」)에서 간격 0 은
#   결함, 바깥 8 은 합격이었다 — 그 사이. 처방(svg_tbfig.stress_element)은 촉 반폭 + 5 = 12.
HUG_OUTSIDE_MIN = 5.0
# 고른 값: 응력 화살(σ · τ 이름표가 붙은 화살)이 변 안쪽으로 이 거리 안에 나란히 붙으면 「도형 안에 넣은
#   응력 화살」. 표본 B 에서 안쪽은 물렸다. 1em 남짓(20). 이름 없는 화살은 안쪽을 HUG_ON_INSIDE 까지만 본다 — 관 속
#   유동 · 검사체적 안 흐름 화살이 벽과 나란히 8~20px 안에 있는 것이 정상이다(첫 전 과목 실행 110건이 거의 다 그것).
HUG_INSIDE_MAX = 20.0
# 고른 값: 이름 없는 화살을 「변 위」로 볼 안쪽 거리 — 선 굵기(2) + 반올림.
HUG_ON_INSIDE = 3.0
# 고른 값: 화살 길이의 이 비율 이상이 변 구간 위로 투영돼야 「그 변을 따라 놓였다」. 면을 따라 작용하는 화살(전단)은
#   그 면 구간 안에 통째로 든다 — 다른 데서 와서 모서리를 스치는 하중 화살(벽 면에 겹친 분포하중 첫 화살, 실측 응고
#   ch13 -sup 0.62)과 그래프 칠 아래변을 지나는 긴 축 화살(0.55)을 가른다.
HUG_OVERLAP_MIN = 0.9
# 고른 값: 변 위에 겹친 화살이 「얹혔다」고 볼 겹친 길이 하한(px) — 촉 길이(11~14) 남짓. 모서리에서 수직으로 나가는
#   화살의 선 굵기 겹침(≤ 3)과 가른다.
HUG_ON_OVERLAP_PX = 8.0
# 외형선으로 셀 변의 최소 길이(px) — 화살촉 삼각형(변 ≤ 40, arrow_geometry)과 둥근 모서리 조각을 뺀다.
OUTLINE_EDGE_MIN = 12.0       # 막대 끝면(높이 18~20, 고체 ch06)까지 — 촉 삼각형은 _closed_outlines 가 따로 뺀다

# 고른 값: 응력 이름표가 「그 화살의 이름」이라고 볼 거리 상한(em) — 이보다 멀면 화살과 무관한 글(점 이름 · 축 이름)이다.
LABEL_OWN_ARROW_EM = 2.5
# 고른 값: 응력 이름표와 자기 화살 바깥 끝(인장이면 머리 밑변 중앙 ~ 끝점, 압축이면 꼬리 끝) 사이 상한(em).
#   근접성 위계 「라벨–대상 0.5~1.0em」의 상한에 상자 어림 여유 0.25em — 사용자가 「이런거는 잘 가면서」라 한
#   svg_tbfig.stress_element 의 전단 값(모서리 촉 곁)이 상자 어림으로 1.15em 으로 재진다.
LABEL_HEAD_MAX_EM = 1.25
_STRESS_NAME = re.compile(r"^\s*[στ]")
# 고른 값: 이름표 주인 후보로 볼 화살 길이 상한(px) — 큰 응력 요소의 전단 화살(응고 ch12 122)까지 넣고, 모어원 · 선도
#   좌표축(300 이상)은 뺀다. 축선 곁 글자는 축 위 한 점(모어원 σ2 · 응력-변형률 σY)의 이름이다.
LABEL_ARROW_MAX_LEN = 200.0

# 고른 값: 좌표축으로 볼 선의 최소 길이(px). 모어원 · 선도 축은 150 이상, 화살 자루 · 치수 보조선은 그보다 짧다.
AXIS_MIN_LEN = 120.0
# 고른 값: 축 이름 글자가 축 끝에서 이 거리(em) 안에 있어야 「그 끝이 양의 방향」. 축 이름 규격(화살촉 끝 0.5~1.0em) + 촉 길이.
AXIS_END_LABEL_EM = 2.0
# 고른 값: 축 끝과 화살촉 밑변 · 끝점이 이만큼 안이면 「그 축의 촉」(px) — 좌표 반올림 + 선 굵기.
AXIS_HEAD_TOUCH = 3.0
# 고른 값: 반력과 하중 축선 높이 차 허용(px) — 좌표 반올림 + 선 굵기. 실측 결함(고체 ch08 양단 고정)은 50.
AXIAL_LINE_TOL = 3.0
_AXIS_NAME = re.compile(r"^[στεγ](?:\s*\(.{0,16}\))?$")     # 첨자 붙은 σ1 · σ3 은 축 위 점 이름이라 뺀다


def _role_spans(svg, roles):
    return [(s, e) for s, e, _b in _tagged_group_spans(svg, roles)]


def _color(v):
    return re.sub(r"\s+", "", str(v or "")).lower()


def _closed_outlines(svg):
    """테두리가 있는 닫힌 도형의 (변 목록, 무게중심, 소스 위치, 테두리 색). rect · polygon · `Z` 로 닫힌 path(화살촉 크기
    삼각형 제외). 파선 테두리 · 역할(guide · dim …) 도형은 물체 외형이 아니다 — 검사체적 경계(열역학 ch05 열교환기 안쪽
    경계 파선 곁 유동 화살, 2026-11-22 오탐)를 뺀다."""
    svg = _drawable(svg)
    out = []
    role_spans = _role_spans(svg, HUG_SKIP_ROLES)

    def stroked(pos, a):
        if _effective(svg, pos, a, "stroke-dasharray") not in (None, "none", ""):
            return False
        if any(r in (_attr(a, "class", "") or "").split() for r in HUG_SKIP_ROLES):
            return False
        if any(s <= pos < e for s, e in role_spans):
            return False
        return _effective(svg, pos, a, "stroke") not in (None, "none", "")

    for m in re.finditer(r"<rect\b([^>]*?)/?>", svg):
        a = m.group(1)
        if not stroked(m.start(), a):
            continue
        try:
            x, y = float(_attr(a, "x", "0")), float(_attr(a, "y", "0"))
            w, h = float(_attr(a, "width", "0")), float(_attr(a, "height", "0"))
        except ValueError:
            continue
        if w <= 0 or h <= 0 or "transform" in a:
            continue
        pts = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
        out.append((pts, m.start()))
    for m in re.finditer(r"<polygon\b([^>]*?)/?>", svg):
        a = m.group(1)
        if not stroked(m.start(), a) or "transform" in a:
            continue
        nums = [float(t) for t in re.findall(r"-?(?:\d+(?:\.\d*)?|\.\d+)", _attr(a, "points", "") or "")]
        pts = list(zip(nums[0::2], nums[1::2]))
        if len(pts) >= 3:
            out.append((pts, m.start()))
    for m in re.finditer(r"<path\b([^>]*?)/?>", svg):
        a = m.group(1)
        d = _attr(a, "d", "") or ""
        if not re.search(r"[Zz]\s*$", d) or len(re.findall(r"[Mm]", d)) != 1 or "transform" in a:
            continue
        if not stroked(m.start(), a):
            continue
        segs = _path_polyline(d)
        pts = [(s[0], s[1]) for s in segs]
        if len(pts) < 3:
            continue
        if len(pts) == 3 and max(math.dist(pts[i], pts[(i + 1) % 3]) for i in range(3)) <= 40:
            continue                                  # 화살촉
        out.append((pts, m.start()))
    shapes = []
    for pts, pos in out:
        cx = sum(p[0] for p in pts) / len(pts)
        cy = sum(p[1] for p in pts) / len(pts)
        edges = [(pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts))]
        edges = [e for e in edges if math.dist(*e) >= OUTLINE_EDGE_MIN]
        if edges:
            a = re.match(r"<\w+\b([^>]*)", svg[pos:]).group(1)
            shapes.append((edges, (cx, cy), pos, _color(_effective(svg, pos, a, "stroke"))))
    return shapes


def _arrow_color(svg, ar):
    """화살촉 path 의 채움 색(없으면 테두리 색)."""
    start = svg.rfind("<", 0, ar["pos"])
    m = re.match(r"<\w+\b([^>]*)", svg[start:]) if start >= 0 else None
    if not m:
        return ""
    fill = _effective(svg, start, m.group(1), "fill")
    if fill in (None, "none", ""):
        fill = _effective(svg, start, m.group(1), "stroke")
    return _color(fill)


def _arrow_segment(ar):
    """화살 전체 (꼬리 시작, 끝점). 자루가 없으면 촉 밑변 중앙 ~ 끝점."""
    tip, base = ar["tip"], ar["base"]
    L = ar["length"] or 1.0
    ux, uy = (base[0] - tip[0]) / L, (base[1] - tip[1]) / L
    tail = ar["tail"] or 0.0
    return (base[0] + ux * tail, base[1] + uy * tail), tip


def _skipped_arrows(svg, arrows):
    """역할(치수 · 기준 · 축 · 지시선) 묶음 안이거나 자루 자신에 역할이 붙은 화살의 소스 위치."""
    spans = _role_spans(svg, HUG_SKIP_ROLES)
    skip = {a["pos"] for a in arrows if any(s <= a["pos"] < e for s, e in spans)}
    role_lines = []
    for m in re.finditer(r"<line\b([^>]*?)/?>", svg):
        cls = (_attr(m.group(1), "class", "") or "").split()
        if any(r in cls for r in HUG_SKIP_ROLES):
            try:
                role_lines.append(tuple(float(_attr(m.group(1), k, "0")) for k in ("x1", "y1", "x2", "y2")))
            except ValueError:
                continue
    for a in arrows:
        for x1, y1, x2, y2 in role_lines:
            if min(math.dist(a["base"], (x1, y1)), math.dist(a["base"], (x2, y2))) <= 1.5:
                skip.add(a["pos"])
    return skip


def _stress_named_arrows(svg, arrows):
    """σ · τ 이름표가 자기 것으로 붙은 화살의 소스 위치 — 이름표마다 가장 가까운 화살(2.5em 안).
    못 보는 것: 값만 적힌 응력 화살(「40」) — 안쪽에 넣어도 이 자는 「변 위」(HUG_ON_INSIDE)까지만 본다."""
    named = set()
    if not arrows:
        return named
    for it in _svg_texts(svg):
        s = (it.get("s") or "").strip()
        # 값 라벨(「40 MPa」)은 안 센다 — 관 속 압력 값(유체 ch02 「0.1 MPa」 곁 흐름 화살)과 못 가른다
        if not _STRESS_NAME.match(s) or len(s) > 16:
            continue
        box = _text_bbox(it)
        near = min(arrows, key=lambda a: _box_seg_gap(box, *_arrow_segment(a)))
        if _box_seg_gap(box, *_arrow_segment(near)) <= LABEL_OWN_ARROW_EM * float(it.get("fs") or 16):
            named.add(near["pos"])
    return named


def stress_arrow_hug_hits(svg):
    """화살이 도형 변에 얹혔거나 변 안쪽에 나란히 붙은 자리 — `[(바깥 +/안 − 간격 px, 화살 끝점)]`. 순수 함수.

    재는 것: 화살(꼬리 ~ 끝점)마다, 테두리 있는 닫힌 도형의 변 중 ⑴ 각이 HUG_ANGLE_DEG 안으로 나란하고 ⑵ 화살 길이의
      HUG_OVERLAP_MIN 이상이 그 변 구간 위로 투영되며 ⑶ 화살 가운데의 변까지 부호 거리(무게중심 반대쪽이 +)가
      −HUG_INSIDE_MAX 이상 HUG_OUTSIDE_MIN 미만인 것.
    처방: 변에서 바깥으로 평행하게 띄운다(촉 반폭 + 5, `svg_tbfig.Fig.stress_element`).
    못 보는 것: 곡선 외형(원 · 호) 위의 화살 · transform 안의 도형 · 도형이 아닌 선(보 윗선을 `<line>` 하나로 그린 것)
      위에 얹힌 화살 · 역할(dim · guide · axis · datum · leader)을 붙여 면제한 화살 · 외형선과 같은 색으로 그린 하중 화살 ·
      파선 테두리 도형 위의 화살.
    """
    svg = _drawable(svg or "")
    arrows = arrow_geometry(svg)
    if not arrows:
        return []
    shapes = _closed_outlines(svg)
    if not shapes:
        return []
    skip = _skipped_arrows(svg, arrows)
    named = _stress_named_arrows(svg, [a for a in arrows if a["pos"] not in skip])
    out = []
    for ar in arrows:
        if ar["pos"] in skip:
            continue
        inside_max = HUG_INSIDE_MAX if ar["pos"] in named else HUG_ON_INSIDE
        p, q = _arrow_segment(ar)
        alen = math.dist(p, q)
        if alen < 1.0:
            continue
        mx, my = (p[0] + q[0]) / 2.0, (p[1] + q[1]) / 2.0
        acol = _arrow_color(svg, ar)
        best = None
        for edges, (cx, cy), _pos, ecol in shapes:
            # 외형선과 같은 색 화살은 그 곡선 자신의 방향 표시다(공수2 ch09 그린 정리 정사각형 경계의 돌림 방향 촉) —
            #   하중 · 응력 화살은 외형선과 다른 색으로 그린다(svg_tbfig 성분 색)
            if acol and acol == ecol:
                continue
            for a, b in edges:
                ex, ey = b[0] - a[0], b[1] - a[1]
                el = math.hypot(ex, ey)
                ux, uy = ex / el, ey / el
                cosang = abs((q[0] - p[0]) * ux + (q[1] - p[1]) * uy) / alen
                if math.degrees(math.acos(min(1.0, cosang))) > HUG_ANGLE_DEG:
                    continue
                t0 = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy
                t1 = (q[0] - a[0]) * ux + (q[1] - a[1]) * uy
                lo, hi = max(min(t0, t1), 0.0), min(max(t0, t1), el)
                nx, ny = -uy, ux
                d = (mx - a[0]) * nx + (my - a[1]) * ny
                side = (cx - a[0]) * nx + (cy - a[1]) * ny
                signed = -d if side > 0 else d            # 바깥 +, 안 −
                on_line = -HUG_ON_INSIDE <= signed < HUG_OUTSIDE_MIN
                # 변 위에 겹친 화살은 겹친 길이만 본다(면 끝에서 나와 변을 타고 가는 V 화살 — 고체 ch06 부호 규약 그림);
                #   안쪽에 나란히 든 응력 화살은 통째로 그 면 구간 안이어야 한다(HUG_OVERLAP_MIN)
                # 부분 겹침은 꼬리가 그 변 구간 위에서 출발할 때만 — 촉만 변 끝에 닿은 하중 화살(벽 면 곁 분포하중 첫 화살,
                #   응고 ch13 -sup)은 작용점 표시라 뺀다
                partial_ok = hi - lo >= HUG_OVERLAP_MIN * alen or -1.0 <= t0 <= el + 1.0
                # 변 하나를 통째로 덮고 넘어가는 화살은 그 변이 얹힌 축이다(응고 ch13 변형에너지 M–θ 선도의 칠한 삼각형
                #   아래변 위 θ 축) — 변 위에 얹힌 하중이 아니다
                covers = lo <= 1.0 and hi >= el - 1.0 and alen > el + 1.0
                if on_line and (hi - lo < HUG_ON_OVERLAP_PX or alen >= AXIS_MIN_LEN or not partial_ok or covers):
                    continue
                if not on_line and hi - lo < HUG_OVERLAP_MIN * alen:
                    continue
                if -inside_max <= signed < HUG_OUTSIDE_MIN:
                    if best is None or abs(signed) < abs(best):
                        best = signed
        if best is not None:
            out.append((best, ar["tip"]))
    return out


def _point_markers(svg):
    pts = []
    for m in re.finditer(r"<circle\b([^>]*?)/?>", svg):
        a = m.group(1)
        try:
            r = float(_attr(a, "r", "0"))
            if 0 < r <= POINT_MARKER_MAX_R:
                pts.append((float(_attr(a, "cx", "0")), float(_attr(a, "cy", "0")), r))
        except ValueError:
            continue
    return pts


def _in_box(bb, p):
    return bb[0] < p[0] < bb[2] and bb[1] < p[1] < bb[3]


def _box_seg_gap(box, a, b):
    """축 정렬 상자와 선분 사이 최단 거리(선분 위 스물한 점으로 어림 — 응력 화살 ≤ 200px 라 오차 < 5px)."""
    x0, y0, x1, y1 = box
    best = None
    for k in range(21):
        px, py = a[0] + (b[0] - a[0]) * k / 20, a[1] + (b[1] - a[1]) * k / 20
        d = math.hypot(max(x0 - px, 0, px - x1), max(y0 - py, 0, py - y1))
        best = d if best is None else min(best, d)
    return best


def stress_label_head_hits(svg):
    """응력 이름표(σ · τ 로 시작)가 자기 화살 머리에서 먼 자리 — `[(글, 머리까지 px, 글자 크기)]`. 순수 함수.

    재는 것: 이름표 글자 상자에서 가장 가까운 화살(꼬리 ~ 끝점)이 LABEL_OWN_ARROW_EM 안이면 그 화살의 이름표로 보고,
      그 화살 머리(밑변 중앙 ~ 끝점)까지 거리가 LABEL_HEAD_MAX_EM 을 넘으면 신고. 점 표식(r ≤ 6)이 화살보다 가까운
      이름표(모어원의 σ1 · τmax 점 이름)와 축 이름(`class='axis-name'`)은 뺀다.
    왜: 사용자 「시그마를 화살표 바로 위나 옆으로 안두는건데 화살표 뽑는 선분 맞춰서 가라니까」 — 자루 옆 먼 자리
      (화살 끝에서 비켜난 대각 자리)에 둔 이름표는 기존 자(audit `arrow-label-far`, 화살 전체까지 1em)에 안 걸렸다.
    못 보는 것: 남의 화살 머리 곁에 붙은 이름표 · 자루가 곡선 path 인 화살 · 돌린 묶음.
    """
    svg = _drawable(svg or "")
    arrows = arrow_geometry(svg)
    if not arrows:
        return []
    skip = _skipped_arrows(svg, arrows)
    # 긴 화살(좌표축)은 주인 후보에서 뺀다 — 축선 곁 글자는 축 위 한 점(모어원 σ2 · 응력-변형률 σY)의 이름이다.
    arrows = [a for a in arrows if a["pos"] not in skip and math.dist(*_arrow_segment(a)) < LABEL_ARROW_MAX_LEN]
    if not arrows:
        return []
    marks = _point_markers(svg)
    boxes = [(min(p[0] for e in edges for p in e), min(p[1] for e in edges for p in e),
              max(p[0] for e in edges for p in e), max(p[1] for e in edges for p in e))
             for edges, _c, _pos, _col in _closed_outlines(svg)]
    attrs_at = {m.start(): m.group(1) for m in re.finditer(r"<text([^>]*)>", svg)}
    out = []
    for it in _svg_texts(svg):
        s = (it.get("s") or "").strip()
        if not _STRESS_NAME.match(s) or len(s) > 16 or it.get("rot"):
            continue
        if re.search(r"=\s*0\s*$", s):
            continue              # 「σy = 0」 — 화살이 없다는 알림이지 화살 이름이 아니다
        cls = str(_effective(svg, it["pos"], attrs_at.get(it["pos"], ""), "class", "") or "")
        if "axis-name" in cls:
            continue
        fs = float(it.get("fs") or 16)
        box = _text_bbox(it)
        near = min(arrows, key=lambda a: _box_seg_gap(box, *_arrow_segment(a)))
        gap_arrow = _box_seg_gap(box, *_arrow_segment(near))
        if gap_arrow > LABEL_OWN_ARROW_EM * fs:
            continue
        if any(math.hypot(max(box[0] - x, 0, x - box[2]), max(box[1] - y, 0, y - box[3])) - r < gap_arrow
               for x, y, r in marks):
            continue
        tail = _arrow_segment(near)[0]
        # 도형 안에 든 글자인데 화살은 그 도형 밖이면 그 화살의 이름이 아니다 — 응용열 ch13 반응기 상자 안 엔트로피 생성 σ
        #   (상자 밑변으로 들어오는 열 화살 Q 가 가장 가까웠다, 2026-11-22 오탐)
        mid = ((tail[0] + near["tip"][0]) / 2.0, (tail[1] + near["tip"][1]) / 2.0)
        cxy = ((box[0] + box[2]) / 2.0, (box[1] + box[3]) / 2.0)
        if any(_in_box(bb, cxy) and not _in_box(bb, mid) for bb in boxes):
            continue
        head = min(_box_seg_gap(box, near["base"], near["tip"]), _box_seg_gap(box, tail, tail))
        if head > LABEL_HEAD_MAX_EM * fs:
            out.append((s, head, fs))
    return out


def _straight_lines(svg):
    """(x1, y1, x2, y2, 소스 위치) — `<line>` 과 두 점 path. 파선 · 역할선은 뺀다."""
    out = []
    spans = _role_spans(svg, ("dim", "measure", "guide", "datum", "leader", "center"))
    for m in re.finditer(r"<(line|path)\b([^>]*?)/?>", svg):
        tag, a = m.group(1), m.group(2)
        if any(s <= m.start() < e for s, e in spans):
            continue
        if _effective(svg, m.start(), a, "stroke-dasharray") not in (None, "none", ""):
            continue
        cls = (_attr(a, "class", "") or "").split()
        if any(r in cls for r in ("dim", "measure", "guide", "datum", "leader", "center", "hidden")):
            continue
        try:
            if tag == "line":
                seg = tuple(float(_attr(a, k, "0")) for k in ("x1", "y1", "x2", "y2"))
            else:
                segs = _path_polyline(_attr(a, "d", "") or "")
                if len(segs) != 1 or re.search(r"[Zz]", _attr(a, "d", "") or ""):
                    continue
                seg = segs[0]
        except ValueError:
            continue
        out.append(seg + (m.start(),))
    return out


def _nearest_label(texts, ar, fs_em):
    """화살(꼬리 ~ 끝점)에서 fs_em 안의 가장 가까운 글자 — (글, 거리) 또는 None."""
    best = None
    seg = _arrow_segment(ar)
    for it, box in texts:
        g = _box_seg_gap(box, *seg)
        if g <= fs_em * float(it.get("fs") or 16) and (best is None or g < best[1]):
            best = ((it.get("s") or "").strip(), g)
    return best


def axial_reaction_offset_hits(svg):
    """축하중 그림에서 반력 화살(R…)이 하중 화살(P · F)과 다른 높이에 놓인 자리 — `[(반력 글, 반력 y, 하중 y)]`. 순수 함수.

    재는 것: 가로 화살만 있는 그림(세로 화살이 없음 — 보 · 지지 그림을 뺀다)에서 이름이 R 로 시작하는 화살의 축선 y 가
      P · F 로 시작하는 화살의 축선 y 어느 것과도 AXIAL_LINE_TOL 넘게 다르면 신고.
    왜: 사용자 「이렇게 Ra Rb두면 모멘트 작용하는것처럼 보이잖아 P축과 나란하게 가야지」(고체 ch08 양단 고정 막대 —
      반력이 막대 아래 벽 모서리에서 나갔다). 축하중의 반력은 하중 작용선(막대 중심선) 위에 있어야 짝힘이 안 생긴다.
    못 보는 것: 세로 축하중(기둥) · 이름 없는 반력 화살 · 여러 막대가 다른 높이에 있는 그림(높이별로 가르지 않는다).
    """
    svg = _drawable(svg or "")
    arrows = arrow_geometry(svg)
    if not arrows:
        return []
    skip = _skipped_arrows(svg, arrows)
    arrows = [a for a in arrows if a["pos"] not in skip]
    horiz = [a for a in arrows if abs(a["tip"][1] - a["base"][1]) < 0.5 and abs(a["tip"][0] - a["base"][0]) > 0.5]
    vert = [a for a in arrows if abs(a["tip"][0] - a["base"][0]) < 0.5 and abs(a["tip"][1] - a["base"][1]) > 0.5]
    if vert or len(horiz) < 2:
        return []
    texts = [(it, _text_bbox(it)) for it in _svg_texts(svg) if not it.get("rot") and 0 < len((it.get("s") or "").strip()) <= 12]
    loads, reacts = [], []
    for a in horiz:
        lab = _nearest_label(texts, a, LABEL_OWN_ARROW_EM)
        if not lab:
            continue
        if lab[0][:1] == "R":
            reacts.append((lab[0], a["tip"][1]))
        elif lab[0][:1] in ("P", "F"):
            loads.append(a["tip"][1])
    if not loads:
        return []
    return [(s, y, min(loads, key=lambda v: abs(v - y))) for s, y in reacts
            if min(abs(v - y) for v in loads) > AXIAL_LINE_TOL]


def cross_axis_head_hits(svg):
    """서로 가로지르는 가로 · 세로 좌표축의 양의 끝(이름 글자가 붙은 끝)에 화살촉이 없는 자리. 순수 함수.

    돌려줌: `[(축 이름, 끝점)]`.
    재는 것: 길이 AXIS_MIN_LEN 이상의 실선 가로선 · 세로선 짝이 서로의 안쪽(두 끝에서 10px 넘게 안)에서 만나면 좌표축 짝으로
      보고, 각 축의 끝 중 AXIS_END_LABEL_EM 안에 짧은 글자(4자 이하)가 있는 끝에 화살촉(밑변 중앙이나 끝점이
      AXIS_HEAD_TOUCH 안)이 있는지.
    왜: 사용자 「이거 왜 축선인데 화살표 머리를 축선 끝에 표현안해」(고체 ch11 모어원). 기존 축 화살 자
      (`checks_svg.axis_arrow_issues`)는 `class='axis-name'` 을 선언한 그림만 봐서, 선언 없는 손 그림 모어원이 빠졌다.
    못 보는 것: L 자(원점에서 만나는) 축 — 선도 자(plot)가 맡는다 · 기울어진 축 · 이름 글자가 없는 축.
    """
    svg = _drawable(svg or "")
    lines = _straight_lines(svg)
    horiz = [l for l in lines if abs(l[1] - l[3]) < 0.5 and abs(l[2] - l[0]) >= AXIS_MIN_LEN]
    vert = [l for l in lines if abs(l[0] - l[2]) < 0.5 and abs(l[3] - l[1]) >= AXIS_MIN_LEN]
    axes = set()
    for h in horiz:
        hx0, hx1 = sorted((h[0], h[2]))
        for v in vert:
            vy0, vy1 = sorted((v[1], v[3]))
            if hx0 + 10 < v[0] < hx1 - 10 and vy0 + 10 < h[1] < vy1 - 10:
                axes.add(h)
                axes.add(v)
    if not axes:
        return []
    heads = arrow_geometry(svg)
    # 축 이름은 응력 · 변형률 기호만 — 아무 짧은 글이나 받으면 표(상태표 칸 · 번호)와 복소평면(Re · −2i 눈금)이
    #   126건 걸렸다(첫 전 과목 실행). 응력 평면(모어원)의 축이 이 자의 대상이다.
    texts = [(it, _text_bbox(it)) for it in _svg_texts(svg)
             if _AXIS_NAME.match((it.get("s") or "").strip()) and not it.get("rot")]
    out = []
    for ax in axes:
        for end in ((ax[0], ax[1]), (ax[2], ax[3])):
            names = [it for it, box in texts
                     if math.hypot(max(box[0] - end[0], 0, end[0] - box[2]),
                                   max(box[1] - end[1], 0, end[1] - box[3])) <= AXIS_END_LABEL_EM * float(it.get("fs") or 16)]
            if not names:
                continue
            if any(min(math.dist(end, h["base"]), math.dist(end, h["tip"])) <= AXIS_HEAD_TOUCH for h in heads):
                continue
            out.append((names[0]["s"].strip(), end))
    return out
