"""영상 루프 블록 — 대장(`private/<과목>/media/media.json`) 검사와 장에 붙이기.

무엇을 재나: 대장 항목마다 ⑴ 필수 칸(id · file · poster · chapter · section · anchorText · title · rationale · source ·
  author · license · sha1) ⑵ 라이선스 — 자유 라이선스(CC0 · Public domain · CC BY · CC BY-SA)면 source 가 https 주소이고
  author 가 있다, 로컬 전용(강의 영상 · 절대 규칙 3) · 자체 제작(시뮬레이션 · 생성기)은 source 에 원본 파일 이름이나 생성기 경로
  ⑶ 파일 — 확장자 닫힌 목록(.webm · .mp4 · .gif / 포스터 .jpg · .png) · 파일 머리(매직 바이트) · 용량 상한 · sha1 이 대장과 같다
  ⑷ 자리 — 그 장 · 절이 있고 anchorText 가 단락 하나에 맞는다 ⑸ rationale 이 「글만으로는」으로 시작한다(무엇이 안 보였나)
  ⑹ media/ 폴더에 대장이 안 부르는 파일이 없다(대장 밖 파일).
문턱과 근거: 영상 4 MB · 포스터 400 KB 는 고른 값 — import_lecture_figures.MAX_ANIM_BYTES(4 MB) 와 같은 급, 480p 무음 VP9 3~8 초
  루프가 1 MB 안팎이라 넉넉하고 원본 영상을 통째로 넣는 것은 막는다. 사용자 2026-11-22 「저런 애들(영상 · 움짤) 필요하면 넣으라」 ·
  인박스 SYS-20261118-COMPARE-MAP 「출처 없는 영상은 빌드가 막는 검사와 라이선스 대장이 같이 필요」.
못 보는 것: 라이선스 표기가 원본 페이지와 실제로 같은지(사람이 원본 페이지를 열어 적는다) · 영상 내용이 본문과 맞는지 · 길이(초).
"""
import hashlib
import json
import os
import re

from .checks_content import resolve_anchor_text, split_paragraphs

MAX_VIDEO_BYTES = 4 * 1024 * 1024    # 고른 값 — 모듈 독스트링
MAX_POSTER_BYTES = 400 * 1024        # 고른 값 — 640 px JPEG 첫 프레임이 100 KB 안팎
VIDEO_MAGIC = {".webm": (b"\x1a\x45\xdf\xa3",), ".gif": (b"GIF87a", b"GIF89a")}   # .mp4 는 4번째 바이트부터 ftyp
POSTER_MAGIC = {".jpg": (b"\xff\xd8\xff",), ".jpeg": (b"\xff\xd8\xff",), ".png": (b"\x89PNG\r\n\x1a\n",)}
REQUIRED_BASE = ("id", "file", "poster", "chapter", "section", "anchorText", "title", "rationale", "sha1")
PUBLIC_REQUIRED = ("source", "author", "license")
REQUIRED = REQUIRED_BASE + PUBLIC_REQUIRED
FREE_LICENSE_RE = re.compile(r"^(CC0( 1\.0)?|Public domain|CC BY(-SA)? \d\.\d( [A-Za-z]{2})?)$")
LOCAL_LICENSES = ("로컬 전용", "자체 제작")
ID_RE = re.compile(r"^vid-[a-z0-9-]+$")
LEDGER_NAME = "media.json"


def media_dir(root, subject):
    return os.path.join(root, "private", subject, "media")


def is_public_track():
    return os.environ.get("SITE_TRACK", "").strip().lower() == "public"


def load_ledger(root, subject):
    """대장 항목 목록 — 대장이 없으면 빈 목록. 형식이 틀리면 ValueError."""
    path = os.path.join(media_dir(root, subject), LEDGER_NAME)
    if not os.path.isfile(path):
        return []
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    items = data.get("items") if isinstance(data, dict) else None
    if not isinstance(items, list):
        raise ValueError(path + ": 대장은 {\"items\": [...]} 꼴이어야 한다")
    return items


def file_sha1(path):
    h = hashlib.sha1()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _head_ok(path, ext, table):
    with open(path, "rb") as fh:
        head = fh.read(16)
    if ext == ".mp4":
        return head[4:8] == b"ftyp"
    return any(head.startswith(m) for m in table.get(ext, ()))


def license_issue(item):
    """라이선스 · 출처 칸의 결함 한 줄(없으면 ""). 비공개 기본 트랙에선 출처·라이선스 제한 없이 통과."""
    if not is_public_track():
        return ""
    lic = str(item.get("license") or "").strip()
    src = str(item.get("source") or "").strip()
    if FREE_LICENSE_RE.match(lic):
        if not src.startswith("https://"):
            return "자유 라이선스 항목의 source 가 https 원본 페이지 주소가 아니다: %r" % src[:60]
        if not str(item.get("author") or "").strip():
            return "자유 라이선스 항목에 author 가 없다(표기 조건)"
        return ""
    if lic in LOCAL_LICENSES:
        return "" if src else "%s 항목에 source(원본 파일 이름 · 생성기 경로)가 없다" % lic
    return "license 가 닫힌 목록 밖이다: %r — CC0 · Public domain · CC BY x.y · CC BY-SA x.y · 로컬 전용 · 자체 제작" % lic


_CAP_MATH = re.compile(r"\\\(.+?\\\)")
_CAP_RAW_TEX = re.compile(r"[\^_]\{|\\[A-Za-z]+")
_CAP_SLASH = re.compile(r"(?<![\w/.])\(?(?:\d+|[πθωλ]|[a-zA-Z])\)?\s*/\s*\(?(?:\d+|[πθωλ√]|[a-zA-Z])[a-zA-Z0-9²]*\)?(?![\w/])")
_CAP_UNIT = re.compile(r"\b(?:m|s|N|kg|Pa|J|W|K|h|mm|kN|MPa|rad|kPa|V|A|Hz)\s*/\s*(?:m|s|N|kg|K|h|s²|m²|m³|V|A)\b")


def caption_math_issues(item):
    """Media title/points render through fmtOne, which only typesets math inside \\( \\). Flags raw TeX (^{ _{ \\cmd)
    and slash fractions (2/π, (a/b)) outside \\( \\). Unit slashes (m/s …) are skipped.
    Opened 2026-12-01: ch12 phasor video points showed 「c₁e^{iπx}」 and 「(2/π)」 raw — media.json had no math check.
    Blind spot: text baked into the video frames themselves (generator titles/ticks) — the generator must use mathtext."""
    out = []
    fields = [("title", item.get("title"))] + [("points[%d]" % i, p) for i, p in enumerate(item.get("points") or [])]
    for name, s in fields:
        plain = _CAP_MATH.sub("", str(s or ""))
        if _CAP_RAW_TEX.search(plain):
            out.append("%s 에 \\( \\) 밖 날것 TeX — 수식은 \\(…\\) 로 감쌀 것: %r" % (name, str(s)[:60]))
        m = _CAP_SLASH.search(plain)
        if m and not _CAP_UNIT.search(plain[max(0, m.start() - 3):m.end() + 3]):
            out.append("%s 에 슬래시 분수 %r — \\(\\frac{…}{…}\\) 로: %r" % (name, m.group(0), str(s)[:60]))
    return out


def item_issues(item, folder, chapters):
    """대장 항목 하나의 결함 목록. `chapters` = {"chNN": 장 JSON} — 자리 검사에 쓴다(없는 장은 결함)."""
    iid = str(item.get("id") or "?")
    where = "영상 " + iid
    out = []
    req = REQUIRED if is_public_track() else REQUIRED_BASE
    missing = [k for k in req if not str(item.get(k) or "").strip()]
    if missing:
        out.append(where + ": 필수 칸이 비었다 — " + ", ".join(missing))
    if item.get("id") and not ID_RE.match(str(item["id"])):
        out.append(where + ": id 는 vid-소문자-숫자 꼴")
    why = license_issue(item)
    if why:
        out.append(where + ": " + why)
    if item.get("rationale") and not str(item["rationale"]).startswith("글만으로는"):
        out.append(where + ": rationale 은 「글만으로는 …」 — 글로는 무엇이 안 보였나 한 줄로 시작한다")
    out.extend(where + ": " + m for m in caption_math_issues(item))
    for key, table, cap in (("file", VIDEO_MAGIC, MAX_VIDEO_BYTES), ("poster", POSTER_MAGIC, MAX_POSTER_BYTES)):
        name = str(item.get(key) or "")
        if not name:
            continue
        ext = os.path.splitext(name)[1].lower()
        allowed = tuple(table) + ((".mp4",) if key == "file" else ())
        if os.path.basename(name) != name or ext not in allowed:
            out.append(where + ": %s 는 media/ 바로 아래 %s 파일이어야 한다: %r" % (key, "·".join(allowed), name))
            continue
        path = os.path.join(folder, name)
        if not os.path.isfile(path):
            out.append(where + ": %s 파일이 없다: %s" % (key, name))
            continue
        size = os.path.getsize(path)
        if size > cap:
            out.append(where + ": %s 용량 %d B 가 상한 %d B 를 넘는다 — 더 짧게 자르거나 해상도를 낮출 것" % (key, size, cap))
        if not _head_ok(path, ext, table):
            out.append(where + ": %s 파일 머리가 %s 가 아니다(이름만 바꾼 파일)" % (key, ext))
        if key == "file" and item.get("sha1") and file_sha1(path) != item["sha1"]:
            out.append(where + ": 파일 sha1 이 대장과 다르다 — 파일을 바꿨으면 `python tools/media_clip.py stamp <과목>` 으로 대장을 고칠 것")
    ch = chapters.get(str(item.get("chapter") or ""))
    if item.get("chapter") and ch is None:
        out.append(where + ": chapter 가 그 과목에 없다: %r" % item["chapter"])
    elif ch is not None and item.get("section"):
        is_v26 = str(ch.get("schemaVersion") or "") == "2.6"
        sec = next((s for s in ch["theory"]["sections"]
                    if s.get("id") == item["section"]
                    or (is_v26 and item["section"] in (s.get("legacyAnchors") or []))), None)
        if sec is None:
            out.append(where + ": section 이 %s 에 없다: %r" % (item["chapter"], item["section"]))
        elif item.get("anchorText") and not is_v26:
            _idx, bad = resolve_anchor_text(split_paragraphs(sec.get("content") or ""), item["anchorText"])
            if bad:
                out.append(where + ": " + bad)
    return out


def ledger_issues(items, folder, chapters):
    """대장 전체의 결함 — 항목마다 + id 겹침 + 대장 밖 파일."""
    out, seen, used = [], set(), {LEDGER_NAME}
    for it in items:
        if not isinstance(it, dict):
            out.append("영상 대장: 항목이 객체가 아니다")
            continue
        if it.get("id") in seen:
            out.append("영상 %s: id 가 겹친다" % it.get("id"))
        seen.add(it.get("id"))
        used.update(str(it.get(k) or "") for k in ("file", "poster"))
        out.extend(item_issues(it, folder, chapters))
    if os.path.isdir(folder):
        for name in sorted(os.listdir(folder)):
            if os.path.isfile(os.path.join(folder, name)) and name not in used:
                out.append("영상 대장 밖 파일: media/%s — 대장(media.json)에 출처 · 라이선스와 함께 올리거나 휴지통으로" % name)
    return out


def subject_chapters(root, subject, stems=None):
    """{"chNN": 장 JSON} — 그 과목 data 폴더의 장 파일(`stems` 를 주면 그 장만 — 대장이 부르는 장만 읽는다)."""
    folder = os.path.join(root, "data", subject)
    out = {}
    for name in sorted(os.listdir(folder)):
        if re.match(r"^ch\d+\.json$", name) and (stems is None or name[:-5] in stems):
            with open(os.path.join(folder, name), encoding="utf-8") as fh:
                ch = json.load(fh)
            if isinstance(ch, dict) and isinstance(ch.get("theory"), dict):
                out[name[:-5]] = ch
    return out


def credit_text(item):
    """화면 캡션의 출처 줄 — 작성자 · 라이선스 (· 손본 것)."""
    parts = [str(item.get("author") or "").strip(), str(item.get("license") or "").strip()]
    if item.get("edit"):
        parts.append(str(item["edit"]).strip())
    return " · ".join(p for p in parts if p)


def attach_videos(ch, items, stem, section_map=None):
    """그 장(`stem` = "chNN") 항목을 절 삽화 목록에 영상 삽화로 붙인 새 장과 붙인 항목 목록을 돌려준다.

    붙인 장에는 `track: private` 표식이 실린다(덧그림과 같은 길 — deploy_all.private_leaks 가 잡는다).
    `BUILD_EDITION=복습판` 등으로 절이 병합된 경우 `section_map`(chNN.section-map.json)을 먼저 조회하고,
    그래도 대상 절이 없으면 `anchorText`가 유일하게 일치하는 절로 폴백한다.
    """
    if str(ch.get("schemaVersion") or "") == "2.6":
        return ch, []
    mine = [it for it in items if it.get("chapter") == stem]
    if not mine:
        return ch, []
    by_sec = {}
    sec_ids = {s.get("id") for s in ch["theory"]["sections"]}
    smap = section_map if isinstance(section_map, dict) else {}
    for it in mine:
        sec_id = it["section"]
        if sec_id not in sec_ids:
            mapped = smap.get(sec_id)
            if mapped in sec_ids:
                sec_id = mapped
            elif it.get("anchorText"):
                hits = [s.get("id") for s in ch["theory"]["sections"]
                        if resolve_anchor_text(split_paragraphs(s.get("content") or ""), it["anchorText"])[1] is None]
                if len(hits) == 1:
                    sec_id = hits[0]
        by_sec.setdefault(sec_id, []).append(it)
    sections = []
    for s in ch["theory"]["sections"]:
        add = []
        for it in by_sec.get(s.get("id"), []):
            idx, _bad = resolve_anchor_text(split_paragraphs(s["content"]), it["anchorText"])
            ext = os.path.splitext(it["file"])[1].lower()
            src_url = str(it.get("source") or "")
            pub = is_public_track()
            add.append({
                "id": it["id"], "afterParagraph": idx, "title": it["title"],
                "video": "media/" + it["file"], "poster": "media/" + it["poster"],
                "mediaKind": "gif" if ext == ".gif" else "video",
                "credit": credit_text(it) if pub else "",
                "creditUrl": (src_url if src_url.startswith("https://") else "") if pub else "",
                "points": list(it.get("points") or []), "layout": it.get("layout") or "wide",
                "width": it.get("width") or "", "height": it.get("height") or "",
            })
        sections.append(dict(s, diagrams=list(s.get("diagrams") or []) + add) if add else s)
    return dict(ch, theory=dict(ch["theory"], sections=sections), track="private"), mine
