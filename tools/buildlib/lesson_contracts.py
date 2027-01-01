"""등록된 학습 물리·기하 계약의 3단 검증기(원고 · render 출력 · 최종 HTML).

무엇을 재나:
- `shaft-pair`: 양 끝 분리 단면도(`<g data-torque='end-view'>`)의 관찰 방향, 호 진행(sweep),
  화살촉 접선 외적 부호, `구동 +T`/`저항 −T` 대칭, 숨김·transform 우회, 미등록 도판 유입을 차단한다.
- `plane-shear`: 평면응력 최대/절대 최대 전단응력 일치 조건(`σ₁σ₂ ≤ 0` 또는 `\\sigma_1\\sigma_2 \\le 0`)을
  `(-2..2) × (-2..2)` 25조합 반례로 기계 대조하고, 검토된 식·설명 해시 변동을 감지한다.
- `dynamics-moment`: 동역학 임의점 모멘트 식에서 거짓 함의(`P ≠ G ⇒ ΣM_P ≠ I_G α`) 재유입을 막고,
  외적 0 조건(`r_{G/P} × m a_G`)과 FBD=KD 도판의 수직 평형(`W`, `N`)을 함께 검증한다.
못 보는 것: `data/lesson-contracts.json` 에 등록되지 않은 일반 문장·그림의 물리적 타당성.
"""
from pathlib import Path
from xml.etree import ElementTree as ET
import hashlib
import json
import math
import re

REGISTRY = Path(__file__).resolve().parents[2] / "data" / "lesson-contracts.json"


def registry():
    def unique(items):
        if len(dict(items)) != len(items):
            raise ValueError("중복된 학습 검증 키")
        return dict(items)
    if not REGISTRY.is_file():
        return {}
    spec = json.loads(REGISTRY.read_text("utf8"), object_pairs_hook=unique)
    if not isinstance(spec, dict) or not spec or not all(isinstance(v, dict) and v for v in spec.values()):
        raise ValueError("학습 검증 등록표가 비었습니다.")
    return spec


def require(condition, error):
    if not condition:
        raise ValueError(error)


def one(rows):
    value, = rows
    return value


def _xy(d, x, y):
    return float(d.get(x)), float(d.get(y))


def _pair(svg):
    root = ET.fromstring(svg)
    arcs = root.findall(".//*[@data-torque='end-view']")
    require(not any(e.get("display") == "none" or e.get("visibility") == "hidden"
                    or e.get("opacity") == "0" for face in arcs for e in face.iter()),
            "숨겨진 토크 표시")
    require(len(arcs) == 2, "축 측면과 구분된 끝 단면도 두 개가 필요합니다.")
    require(not any("transform" in e.attrib for e in root.iter() if "}" in e.tag and
                    e.tag.endswith(("}g", "}path", "}circle", "}rect", "}svg"))),
            "변환이 있는 도판은 좌표계를 직접 확인하세요.")
    bodies = root.findall(".//{*}rect[@data-group='body']")
    lo = min(float(x.get("x")) for x in bodies)
    hi = max(float(x.get("x")) + float(x.get("width")) for x in bodies)
    desc = root.get("aria-label", "")
    require("오른쪽 끝에서 본" in "".join(root.itertext()) and
            "오른쪽 끝에서 볼 때 구동 토크는 반시계 방향, 저항 토크는 시계 방향" in desc,
            "관찰 방향·대체 설명 확인 필요")
    for face in arcs:
        disc = one(face.findall("{*}circle"))
        x, y = _xy(disc, "cx", "cy")
        sign = 1 if x < lo else -1
        edge, head = face.findall("{*}path")
        values = edge.get("d").replace("M", " ").replace("A", " ").split()
        sx, sy, rx, ry, angle, large, sweep, ex, ey = map(float, values)
        require(large == 1 and angle == 0 and sweep in (0, 1) and rx == ry and
                0 < float(disc.get("r")) < rx and (x + rx < lo or x - rx > hi),
                "끝 단면과 축 측면이 분리되지 않았습니다.")
        require(max(abs(math.hypot(u - x, v - y) - rx) for u, v in [(sx, sy), (ex, ey)]) < 0.06,
                "원호와 단면 중심 불일치")
        require(sign * ((sx - x) * (ey - y) - (sy - y) * (ex - x)) > 0, "큰 호 중심·진행 방향 불일치")
        require(head.get("fill") not in (None, "none", "transparent") and
                edge.get("stroke") == head.get("fill"), "회전 호와 화살촉 연결 확인 필요")
        tx, ty, ax, ay, bx, by = map(float, re.sub("[MLZ]", " ", head.get("d")).split())
        dx, dy = tx - ex, ty - ey
        cross = (ey - y) * dx - (ex - x) * dy
        require((1 - 2 * sweep) == sign and math.hypot((ax + bx) / 2 - ex, (ay + by) / 2 - ey) < 0.12 and
                sign * cross > 0.90 * rx * math.hypot(dx, dy), "호 진행·촉 접선·부호 불일치")
        label = one(face.findall("{*}text"))
        require("".join(label.itertext()) == ("구동 +T" if sign > 0 else "저항 −T") and
                abs(float(label.get("x")) - x) < 1 and 0 < float(label.get("y")) - y - rx < 36,
                "단면 부호와 표기 또는 배치 불일치")
    require(sum(float(one(g.findall("{*}circle")).get("cx")) < lo for g in arcs) == 1,
            "한쪽 끝에 두 토크가 몰렸습니다.")


_PLANE_SHEAR_PAT = re.compile(
    r"(?:σ[₁₂]\s*[·×]?\s*σ[₁₂]|\\sigma_\{?[12]\}?\s*(?:\\cdot|\\times)?\s*\\sigma_\{?[12]\}?)"
    r"\s*(?:<=|>=|[≤≥<>]|\\le(?![a-zA-Z])|\\ge(?![a-zA-Z])|\\leq(?![a-zA-Z])|\\geq(?![a-zA-Z]))\s*0(?![\d.])"
)


def _parse_plane_shear_relation(expr):
    norm = (expr.replace("\\sigma_{1}", "σ₁").replace("\\sigma_{2}", "σ₂")
            .replace("\\sigma_1", "σ₁").replace("\\sigma_2", "σ₂")
            .replace("\\cdot", "").replace("\\times", "")
            .replace("\\leq", "<=").replace("\\geq", ">=")
            .replace("\\le", "<=").replace("\\ge", ">=")
            .replace("≤", "<=").replace("≥", ">="))
    norm = re.sub(r"[\s·×]", "", norm)
    require(norm[:4] in ("σ₁σ₂", "σ₂σ₁"), "두 인자 확인 필요")
    return norm[4:-1]


def _check_plane_shear(ch, rule):
    state = one(s for s in ch["stageAssets"][rule["asset"]]["states"] if s["btn"] == rule["state"])
    note = state["note"]
    terms = _PLANE_SHEAR_PAT.findall(note)
    if len(terms) != 1:
        raise ValueError("명시적 부호 조건 미확인 · 문장 직접 검토 필요")
    relation = _parse_plane_shear_relation(terms[0])
    for x in (-2, -1, 0, 1, 2):
        for y in (-2, -1, 0, 1, 2):
            same = abs(x - y) == max(x, y, 0) - min(x, y, 0)
            predicted = {"<=": x * y <= 0, "<": x * y < 0, ">": x * y > 0, ">=": x * y >= 0}[relation]
            require(same == predicted, f"경계 반례 ({x}, {y}) · 전단응력 범위 불일치")
    payload = json.dumps([state["chain"], state["chunks"], state["note"]], ensure_ascii=False)
    require(hashlib.sha256(payload.encode()).hexdigest() == rule["reviewed"],
            "식·설명과 검토한 조건의 연결이 달라졌습니다. 동치 여부 재판정 필요")


def _check_dynamics_moment(ch, rule):
    beat = one(b for s in (ch.get("theory") or {}).get("sections") or []
               for b in (s.get("beats") or []) if b.get("id") == rule["beat"])
    chunks_txt = " ".join(beat.get("rigor", {}).get("chunks") or [])
    require(not re.search(r"P\s*\\neq\s*G\s*\\implies\s*\\sum\s*M_P\s*\\neq\s*I_G", chunks_txt),
            "P≠G이면 무조건 ΣM_P≠I_Gα라는 거짓 함의 검출")
    require("r}_{G/P}" in chunks_txt and "m\\mathbf{a}_G" in chunks_txt,
            "임의점 P 모멘트 외적 조건(r_{G/P} × m a_G) 누락")
    diagram = one(g for s in (ch.get("theory") or {}).get("sections") or []
                  for g in (s.get("diagrams") or []) if g.get("id") == rule["diagram"])
    root = ET.fromstring(diagram["svg"])
    labels = ["".join(t.itertext()).strip() for t in root.findall(".//{*}text")]
    require("W" in labels and "N" in labels and any("N = W" in t for t in labels),
            "FBD=KD 수직 평형(W·N) 표시 누락")
    payload = json.dumps([beat["rigor"]["chunks"], beat["prose"]], ensure_ascii=False)
    require(hashlib.sha256(payload.encode()).hexdigest() == rule["reviewed"],
            "동역학 임의점 모멘트 식·설명과 검토 조건의 연결이 달라졌습니다. 동치 여부 재판정 필요")


def check_case(ch, rule):
    kind = rule["kind"]
    if kind == "shaft-pair":
        row = one(p for p in ch[rule["group"]] if p.get("id") == rule["item"])
        diagram = one(g for g in row["diagrams"] if g.get("id") == rule["diagram"])
        _pair(diagram["svg"])
        return
    if kind == "plane-shear":
        _check_plane_shear(ch, rule)
        return
    if kind == "dynamics-moment":
        _check_dynamics_moment(ch, rule)
        return
    raise ValueError("지원하지 않는 검증 종류")


def evaluate(ch, rules):
    failures = []
    for name, rule in rules.items():
        try:
            check_case(ch, rule)
        except (KeyError, IndexError, AttributeError, ValueError, TypeError, ET.ParseError) as exc:
            failures.append((name, str(exc)[:128]))
    return failures


def issues(ch, rel, stage):
    rules = registry().get(rel, {})
    declared = {v["diagram"] for v in rules.values() if v["kind"] == "shaft-pair"}
    uncatalogued = {g.get("id", "?") for group in ("practice", "problems")
                    for q in (ch.get(group) or []) if isinstance(q, dict)
                    for g in (q.get("diagrams") or []) if isinstance(g, dict)
                    and "data-torque=" in (g.get("svg") or "")} - declared
    return ([f"[학습 조건/{stage}] {rel} {k} · 새 단면도 등록 필요" for k in sorted(uncatalogued)]
            + [f"[학습 조건/{stage}] {rel} {key} — {why}" for key, why in evaluate(ch, rules)])
