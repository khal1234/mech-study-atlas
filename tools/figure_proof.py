"""Bind raster evidence to its source chapter, SVG and PNG bytes."""
import hashlib
import json
from pathlib import Path


def source_key(chapter, root):
    path = Path(chapter)
    path = (Path(root) / path).resolve()
    try:
        return path.relative_to(Path(root).resolve()).as_posix()
    except ValueError:
        return "external/" + hashlib.sha256(str(path).encode()).hexdigest() + "/" + path.name


def proof_directory(chapter, root, output_root):
    return Path(output_root) / Path(source_key(chapter, root)).with_suffix("")


def proof_matches(chapter, figure_id, svg_hash, root, output_root):
    directory = proof_directory(chapter, root, output_root)
    try:
        proof = json.loads((directory / (figure_id + ".json")).read_text(encoding="utf-8"))
        png = directory / (figure_id + ".png")
        return (proof.get("source") == source_key(chapter, root)
                and proof.get("figure_id") == figure_id
                and proof.get("svg_sha256") == svg_hash
                and proof.get("png") == png.name
                and proof.get("png_sha256") == hashlib.sha256(png.read_bytes()).hexdigest())
    except (OSError, ValueError, TypeError, AttributeError):
        return False

# 2026-12-14. A changed SVG is only one way to alter a rendered page.
# This binds a declared sample to an impact inventory. It does not prove anyone saw it.
def screen_plan(root, changed, progress):
    import re
    root = Path(root).resolve()
    files = set(changed)
    files.update(re.findall(r"(?m)^시각 원천:\s*([^\r\n]+)", progress))
    files = {s.strip().strip(chr(96)).replace(chr(92), "/") for s in files}
    sources, pages, groups = set(), set(), {}
    def group(key, pattern, states):
        choices = sorted(p.relative_to(root).as_posix() for p in root.glob(pattern) if p.is_file())
        if choices:
            pages.update(choices)
            for state in states:
                groups.setdefault((key, state), set()).update(choices)
    states = ("PC 밝음", "PC 어두움", "모바일 밝음", "모바일 어두움")
    for f in sorted(files):
        if f.startswith("site/template/") or f == "tools/buildlib/render.py":
            sources.add(f)
            group("학습판", "data/*/ch[0-9][0-9].json", states)
            group("복습·종강판", "data/*/복습판/ch[0-9][0-9].json", states)
            if f == "tools/buildlib/render.py":
                group("첫 화면", "site/index.html", states)
        elif f == "tools/v2/doc_render.py":
            sources.add(f)
            group("단독 HTML", "data/*/**/*.html", states)
        elif re.fullmatch(r"data/[^/]+/(?:복습판/)?ch\d\d\.json", f):
            sources.add(f)
            subject, ch = f.split("/")[1], f.split("/")[-1]
            for prefix in ("", "복습판/"):
                name = f"data/{subject}/{prefix}{ch}"
                if (root/name).is_file():
                    pages.add(name)
                    groups[(name, "본문")] = {name}
        elif f.lower().endswith((".html", ".htm")):
            sources.add(f)
            pages.add(f)
            groups[(f, "본문")] = {f}
    claim = re.search(r"(?:육안|눈으로|실화면|실제 화면|화면을 직접|직접 보며|캡처)[^\n.]{0,20}?(?:확인했|확인함|확인 완료|검수 완료|검증 완료|검증함|통과|봤다|확인$|수용)", progress, re.M)
    required = bool(sources or claim or re.search(r"(?m)^시각 근거:",progress))
    digest = hashlib.sha256()
    for name in sorted(sources | pages):
        src = (root/name).resolve()
        if not src.is_relative_to(root) or not src.is_file():
            raise ValueError(f"시각 원천 누락 또는 프로젝트 밖: {name}")
        digest.update(name.encode()+b"\0")
        if name in sources or name.endswith(".json"):
            digest.update(hashlib.sha256(src.read_bytes()).digest())
    return required, digest.hexdigest(), sorted(pages), groups


def screen_evidence(root, changed, progress, preview=False):
    """--scope prints a template. Relative paths in a proof start at the project root."""
    import re
    root = Path(root).resolve()
    def local(path, suffix):
        target = (root/path).resolve()
        if not target.is_relative_to(root) or target.suffix.lower() not in suffix or not target.is_file():
            raise ValueError(f"증거 파일 없음 또는 형식·경로 오류: {path}")
        return target
    def hash_ok(path, expected):
        return hashlib.sha256(path.read_bytes()).hexdigest() == expected
    try:
        required, scope, pages, groups = screen_plan(root, changed, progress)
        if preview:
            print("영향 원천/후보", len(pages), "개 · 최소 표본",len(groups),"개. 표본을 전수 육안으로 보고하지 않는다.")
            print("\n".join(pages))
            print("진행 기록에 '시각 근거: review-artifacts/작업명.json' 한 줄. 양식의 원천을 실제 표본으로 바꾼 뒤 HTML, PNG 경로와 sha256, 본 위치와 관찰을 채운다.")
            print(json.dumps(dict(scope=scope, samples=[dict(group=g,state=s,source=sorted(v)[0],
                  html="",html_sha256="",png="",png_sha256="",observed="") for (g,s),v in groups.items()]),
                  ensure_ascii=False,indent=2))
            return []
        if not required:
            return []
        if not groups:
            return ["화면 확인 주장에 대응하는 원천 없음. 진행 기록에 시각 원천: <경로> 기재 후 --scope"]
        if re.search(r"(?:전수|전부|모두|전체).{0,10}(?:육안|눈으로).{0,10}(?:완료|확인함|통과|확인했)|(?:육안|눈으로).{0,10}(?:전수|전부|모두|전체).{0,10}(?:완료|확인함|통과|확인했)",progress):
            return ["표본 근거로 전수 육안 판정 불가. 확인한 화면과 미확인 범위를 구별할 것"]
        match = re.search(r"(?m)^시각 근거:[ \t]*(.+)$",progress)
        if not match:
            return [f"시각 근거 없음 · 영향 후보 {len(pages)}개, 표본 {len(groups)}개. --scope 로 양식 확인"]
        proof = json.loads(local(match[1].strip(), {".json"}).read_text(encoding="utf-8-sig"))
        if proof.get("scope") != scope:
            return ["시각 근거 생성 후 변경 원천 또는 영향 목록이 달라짐. --scope 재대조"]
        errors, seen, hashes = [], set(), set()
        from PIL import Image
        for row in proof["samples"]:
            key = row["group"], row["state"]
            if key not in groups or key in seen or row["source"] not in groups[key]:
                errors.append(f"표본 범위 중복·불일치 {key}")
                continue
            seen.add(key)
            html = local(row["html"],{".html",".htm"})
            png = local(row["png"],{".png"})
            src = Path(row["source"])
            if ((src.suffix == ".json" and (html.stem != src.stem or src.parts[1] not in html.parts))
                or (src.suffix.lower() in {".html",".htm"} and (root/src).resolve() != html)):
                errors.append(f"선택한 원천과 HTML 불일치 {key}")
            if not hash_ok(html,row["html_sha256"]) or not hash_ok(png,row["png_sha256"]):
                errors.append(f"오래된 HTML 또는 PNG {key}")
            if row["png_sha256"] in hashes:
                errors.append(f"동일 PNG 재사용 {key}")
            hashes.add(row["png_sha256"])
            with Image.open(png,formats=["PNG"]) as im:
                if im.width < 200 or im.height < 80 or (key[1].startswith("PC ") and im.width<900) or (key[1].startswith("모바일 ") and im.width>600):
                    errors.append(f"화면 크기 불일치 {key} · 1배율로 캡처")
                im.verify()
            if len(row["observed"].strip()) < 12:
                errors.append(f"관찰한 위치·판정 근거 부족 {key}")
        errors.extend(f"확인하지 않은 화면 {key}" for key in sorted(groups.keys()-seen))
        return errors
    except (ValueError, OSError, KeyError, TypeError, AttributeError, ImportError, SyntaxError) as e:
        return [f"시각 근거 검증 불가: {e}"]


# 근거: 390px 모바일 최소 폭 미만 썸네일 오용 차단
VISUAL_MIN_WIDTH = 300
# 근거: 본문·캔버스 최소 가시 높이
VISUAL_MIN_HEIGHT = 180
# 근거: '정상'·'OK' 같은 형식 도장 차단
VISUAL_MIN_OBSERVED_LEN = 20
# 근거: 단색 빈 캔버스·검은 화면 캡처 차단
VISUAL_MIN_PIXEL_STD = 2.0
# 근거: 3개 이상 항목에 동일 문구 복붙 도장 차단
VISUAL_MAX_IDENTICAL_OBS = 2
# 근거: SVG 단독 확대 크롭 PNG는 세로로 지나치게 긴 전체 페이지/카드(예: 600x1800)로 퉁치는 것을 차단한다(2026-12-21)
VISUAL_SVG_MAX_ASPECT = 2.5


def _count_html_svgs(html_text):
    """script/style 밖의 실제 정적 <svg> 개수를 센다."""
    import re
    cleaned = re.sub(r"<(?:script|style)\b[^>]*>.*?</(?:script|style)>", "", html_text, flags=re.I | re.S)
    return len(re.findall(r"<svg\b", cleaned, flags=re.I))


def chapter_svg_inventory(html_text):
    """완성된 HTML의 장 데이터를 독립 파싱한다. 중첩 도판과 중복 ID도 누락하지 않는다."""
    import re
    start = re.search(r"<script\b[^>]*>\s*var\s+CH\s*=\s*", html_text, re.I)
    if not start:
        if re.search(r"\bvar\s+CH\s*=", html_text):
            raise ValueError("장 데이터 시작 태그를 판독할 수 없음")
        return {}
    chapter, _ = json.JSONDecoder().raw_decode(html_text, start.end())
    if not isinstance(chapter, dict):
        raise ValueError("장 데이터가 객체가 아님")
    found = {}

    def visit(node, path):
        if isinstance(node, dict):
            for key, value in node.items():
                child = path + (str(key),)
                if isinstance(value, str) and re.match(r'\s*<svg\b', value, re.I):
                    name = node.get("id") if key == "svg" else None
                    item = "svg:" + str(name or "/".join(child))
                    if item in found:
                        item += "@" + "/".join(child)
                    if item in found:
                        raise ValueError("도판 항목 식별 불가 " + item)
                    found[item] = value
                else:
                    visit(value, child)
        elif isinstance(node, list):
            for idx, value in enumerate(node):
                visit(value, path + (str(idx),))
    visit(chapter, ())
    return found


def chapter_viewer_hashes(html_file, html_text, root):
    """HTML에 참조된 실제 뷰어도 판정 시점과 일치해야 한다."""
    import re
    result = {}
    for name in re.findall(r"""(?:src|href)=["']([^"']*?/viewer(?:\.[\w-]+)?\.(?:js|css))["']""", html_text):
        asset = (html_file.parent / name).resolve()
        if not asset.is_relative_to(root) or not asset.is_file():
            raise ValueError("뷰어 파일 확인 불가 " + name)
        result[name] = hashlib.sha256(asset.read_bytes()).hexdigest()
    return result


def svg_review_reasons(item_id, svg):
    from buildlib.checks_content import dimension_review_reasons
    from buildlib.checks_svg import label_proximity_issues
    reasons = list(dimension_review_reasons(svg))
    if "data-torque=" in svg:
        reasons.append("shaft-view-and-reaction")
    if label_proximity_issues(item_id, svg):
        reasons.append("label-proximity")
    return reasons


def verify_visual_manifest(root, html_path, manifest_path, expected_ids=None):
    """HTML·SVG·3D 산출물의 전 항목 PNG 육안 검수 증적(manifest.json)을 검증한다.

    재는 것: html_sha256 일치 · expected_items 분모 전수 커버 · 고유 png_sha256 ·
      최소 크기/비단색 픽셀 표준편차 · verdict=='pass' · 관찰 문구 길이 및 복붙 차단.
    못 보는 것: 관찰 문구가 실제 이미지 내용과 의미상 일치하는지(판정 자체는 사람이 비전으로 한다).
    """
    import collections
    root_p = Path(root).resolve()

    def _resolve_in_root(val, base=None):
        q = Path(val)
        if not q.is_absolute():
            q = (base or root_p) / q
        q = q.resolve()
        if not q.is_relative_to(root_p):
            raise ValueError(f"프로젝트 밖 경로: {val}")
        if not q.is_file():
            raise ValueError(f"파일 없음: {val}")
        return q

    try:
        html_file = _resolve_in_root(html_path, root_p)
        manifest_file = _resolve_in_root(manifest_path, root_p)
        manifest = json.loads(manifest_file.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError, TypeError) as exc:
        return [f"시각 근거 파일 판독 실패: {exc}"]

    if not isinstance(manifest, dict):
        return ["시각 근거 형식이 JSON 객체가 아님"]

    errors = []
    actual_html_sha = hashlib.sha256(html_file.read_bytes()).hexdigest()
    if manifest.get("html_sha256") != actual_html_sha:
        errors.append("HTML 수정 후 시각 근거 미갱신 (html_sha256 불일치)")

    items = manifest.get("items")
    if not isinstance(items, list) or not items:
        return errors + ["시각 근거 items 목록이 비어 있음"]

    req_source = expected_ids if expected_ids is not None else manifest.get("expected_items")
    req_ids = {str(x).strip() for x in (req_source or []) if str(x).strip()}
    html_text = html_file.read_text(encoding="utf-8", errors="replace")
    try:
        embedded = chapter_svg_inventory(html_text)
        if embedded:
            viewers = chapter_viewer_hashes(html_file, html_text, root_p)
            if viewers and manifest.get("viewer_sha256") != viewers:
                errors.append("실제 뷰어 판본 불일치 또는 근거 누락")
    except (TypeError, ValueError, OSError) as exc:
        return errors + ["완성본 도판 목록 판독 실패: " + str(exc)]
    # 외부 목록이나 신고 목록으로 실물에서 찾은 분모를 축소할 수 없다.
    req_ids.update(embedded)
    if not req_ids:
        return errors + ["expected_items 분모가 비어 있음 (전수 대비 불가)"]

    try:
        from PIL import Image, ImageStat
    except ImportError as exc:
        return errors + [f"PIL 미설치로 PNG 픽셀 검사 불가: {exc}"]

    seen_ids = set()
    seen_png_hashes = set()
    obs_counts = collections.Counter()
    svg_checked = 0
    html_svg_count = _count_html_svgs(html_text)

    for idx, row in enumerate(items, 1):
        if not isinstance(row, dict):
            errors.append(f"items[{idx}] 형식이 객체가 아님")
            continue
        item_id = str(row.get("id") or "").strip()
        if not item_id:
            errors.append(f"items[{idx}] id 누락")
            continue
        if item_id in seen_ids:
            errors.append(f"중복 검수 항목 id: {item_id}")
            continue
        seen_ids.add(item_id)

        verdict = str(row.get("verdict") or "").strip()
        if verdict != "pass":
            errors.append(f"불합격 또는 미판정 항목 {item_id}: verdict={verdict!r}")

        obs = str(row.get("observed") or "").strip()
        if len(obs) < VISUAL_MIN_OBSERVED_LEN:
            errors.append(f"관찰 근거 부족 {item_id} ({len(obs)}자 < {VISUAL_MIN_OBSERVED_LEN}자)")
        else:
            obs_counts[obs] += 1

        if embedded and item_id.startswith("svg:") and item_id not in embedded:
            errors.append("완성본에 없는 도판 ID " + item_id)
        if item_id in embedded:
            svg = embedded[item_id]
            if row.get("scope") != "svg" or row.get("svg_sha256") != hashlib.sha256(svg.encode()).hexdigest():
                errors.append("단독 크롭 또는 해당 장 SVG 지문 불일치 " + item_id)
            manual = row.get("review", {})
            for reason in svg_review_reasons(item_id, svg):
                note = manual.get(reason) if isinstance(manual, dict) else None
                if not isinstance(note, str) or len(note.strip()) < VISUAL_MIN_OBSERVED_LEN or note.strip() == obs:
                    errors.append(f"개별 판정 누락 {item_id} · {reason}")
                else:
                    obs_counts[note.strip()] += 1

        png_val = str(row.get("png") or "").strip()
        if not png_val or not png_val.lower().endswith(".png"):
            errors.append(f"PNG 경로 누락 또는 형식 오류 {item_id}: {png_val!r}")
            continue
        try:
            cand_parent = manifest_file.parent / png_val
            png_path = _resolve_in_root(png_val, manifest_file.parent if cand_parent.is_file() else root_p)
        except ValueError as exc:
            errors.append(f"PNG 경로 오류 {item_id}: {exc}")
            continue

        png_bytes = png_path.read_bytes()
        actual_png_sha = hashlib.sha256(png_bytes).hexdigest()
        if row.get("png_sha256") != actual_png_sha:
            errors.append(f"PNG 해시 불일치 {item_id}")
        if actual_png_sha in seen_png_hashes:
            errors.append(f"동일 PNG 재사용 {item_id}")
        seen_png_hashes.add(actual_png_sha)

        try:
            with Image.open(png_path, formats=["PNG"]) as im:
                w, h = im.size
                im.verify()
            if w < VISUAL_MIN_WIDTH or h < VISUAL_MIN_HEIGHT:
                errors.append(f"PNG 해상도 미달 {item_id}: {w}x{h} (< {VISUAL_MIN_WIDTH}x{VISUAL_MIN_HEIGHT})")
            is_svg_crop = str(row.get("scope") or "").strip().lower() == "svg" or item_id.lower().startswith("svg:")
            if is_svg_crop:
                svg_checked += 1
                if w > 0 and (h / w) > VISUAL_SVG_MAX_ASPECT:
                    errors.append(
                        f"SVG 단독 크롭 과도한 세로 비율 {item_id}: {w}x{h} (h/w={h/w:.2f} > {VISUAL_SVG_MAX_ASPECT}) — 전체 카드 대신 SVG 단독 크롭 필요"
                    )
            with Image.open(png_path, formats=["PNG"]) as im2:
                thumb = im2.convert("RGB").resize((64, 64))
                std = max(ImageStat.Stat(thumb).stddev)
            if std < VISUAL_MIN_PIXEL_STD:
                errors.append(f"빈 화면 또는 단색 캡처 의심 {item_id} (stddev={std:.2f})")
        except (OSError, ValueError, TypeError) as exc:
            errors.append(f"PNG 판독 실패 {item_id}: {exc}")

    missing = sorted(req_ids - seen_ids)
    if missing:
        errors.append(f"미검수 항목 {len(missing)}/{len(req_ids)}건: {', '.join(missing[:8])}")

    for obs, cnt in obs_counts.items():
        if cnt > VISUAL_MAX_IDENTICAL_OBS:
            errors.append(f"동일 관찰 문구 복붙 반복 ({cnt}회 > {VISUAL_MAX_IDENTICAL_OBS}회): {obs[:40]}")

    if html_svg_count > 0 and svg_checked < html_svg_count:
        errors.append(
            f"HTML 내 SVG {html_svg_count}개 대비 SVG 단독 확대 크롭(scope='svg') 검수 부족 ({svg_checked}/{html_svg_count}) — 긴 전체 화면 1장으로 SVG 검수 대체 금지"
        )

    return errors


def main(argv=None):
    import argparse
    import sys
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="시각 근거 PNG 매니페스트 검증기")
    sub = ap.add_subparsers(dest="cmd", required=True)
    vp = sub.add_parser("verify", help="HTML + manifest.json 육안 검수 증적 검증")
    vp.add_argument("html_path", help="대상 HTML 파일 경로")
    vp.add_argument("manifest_path", help="육안 검수 증적 JSON 경로")
    vp.add_argument("--expect-ids", default="", help="쉼표로 구분된 필수 항목 ID 목록")
    vp.add_argument("--root", default=str(Path(__file__).resolve().parent.parent), help="프로젝트 루트 경로")
    args = ap.parse_args(argv)
    exp = [s.strip() for s in args.expect_ids.split(",") if s.strip()] if args.expect_ids else None
    errs = verify_visual_manifest(args.root, args.html_path, args.manifest_path, expected_ids=exp)
    if errs:
        print(f"[visual-proof FAIL] {len(errs)}건:")
        for e in errs:
            print("  - " + e)
        return 1
    data = json.loads((Path(args.root) / args.manifest_path).read_text(encoding="utf-8-sig"))
    n = len(data.get("items") or [])
    print(f"[visual-proof OK] {n}/{n} items verified")
    return 0


if __name__ == "__main__":
    import sys
    sys.exit(main())
