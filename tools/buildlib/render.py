# -*- coding: utf-8 -*-
"""Template injection, output writing, and viewer-template checks."""
import base64
import hashlib
import html as _htmlmod
import json
import os
import re
import subprocess
from urllib.parse import quote

from .study_theme import apply_theme
from .checks_content import lint_chapter, resolve_review_prerequisites
from .review import (add_review_changes, marks_from_built_html, pending_review_count,
                     review_note_gate, viewer_changes_for)
from .textutil import BAD_CHARS

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_REPO_ROOT = ROOT
_PUBLIC_HOLDS_CACHE = None


def review_set_from_map(ch_path):
    """대응표(`chNN.objective-map.json`)가 `reviewSet` 이름을 선언하면 목표별 문항 번호를 묶어 낸다.
    분모가 문제 묶음일 때만 뜻이 있다 — 교재 학습목표 목록이 분모인 대응표는 선언하지 않는다.
    번호는 ref 의 앞 글자(R)를 뗀 것. 못 보는 것: 번호가 교재 번호와 실제로 맞는가(대응표를 쓸 때 사람이 본다).
    """
    from .checks_content import objective_map_path
    # 대응표 분모가 교재 학습목표인 장은 반복용 묶음을 따로 둔다 — 같은 꼴(reviewSet·items)의 `chNN.review-set.json`
    # (2026-10-10 사용자 「반복용 왜 공수2만 하고 딴과목들은 안넣지」).
    side = re.sub(r"\.json$", ".review-set.json", ch_path)
    mp = side if os.path.exists(side) else objective_map_path(ch_path)
    if not os.path.exists(mp):
        return None
    with open(mp, encoding="utf-8") as f:
        m = json.load(f)
    label = m.get("reviewSet")
    if not label:
        return None
    items = m.get("items") or []
    by_lo, excluded, cards = {}, [], {}
    for it in items:
        num = re.sub(r"^[A-Za-z]+", "", it.get("ref", ""))
        if it.get("excluded"):
            excluded.append({"num": num, "why": it["excluded"]})
            continue
        for lo in it.get("objectives") or []:
            by_lo.setdefault(lo, []).append(num)
        # 답·풀이가 적힌 번호는 카드로 그린다(2026-10-11 사용자 「반복용 표시는 해놓고 정답 풀이 펼치기는 왜 안나타내냐
        #   완료 체크랑」 M207-TB-REVIEW-SET) — 교재 카드와 같은 펼침·완료 체크
        if it.get("answer"):
            cards[num] = {"answer": it["answer"], "outline": it.get("outline") or []}
    return {"label": label, "total": len(items), "byObjective": by_lo, "excluded": excluded, "cards": cards}


def _shared_site_root():
    """main 워크트리의 경로를 찾는다 — **템플릿은 여기서 산다** (2026-09-02, 사용자 요청:
    *"공통으로 뭔가 코드가 짜져서 그대로 가져다 쓰기만 하는거면 과목별로 들어갈 필요가
    있나"*). `site/template/**`는 과목마다 사실이 다르지 않은 순수 공통이라, main 에서
    고치면 **머지 없이** 모든 과목이 다음 빌드부터 그 내용을 그대로 쓴다.
    `tools/**` 는 여기 대상이 아니다 — 그건 실행되는 코드 자체라 각 워크트리가 실제로
    갖고 있어야 돈다(그래서 스크립트 로직을 고칠 때는 여전히 머지가 필요하다).
    main 브랜치를 못 찾으면(단독 클론·git 실패 등) 자기 워크트리의 사본으로 되돌아간다 —
    그때는 지금까지처럼 이 워크트리에 커밋된 사본이 쓰인다. 이 조회는 모듈을 import 할 때
    **한 번만** 돈다(빌드마다 다시 묻지 않는다).
    """
    try:
        out = subprocess.run(["git", "-C", ROOT, "worktree", "list", "--porcelain"],
                              capture_output=True, text=True, encoding="utf-8", errors="replace",
                              timeout=5).stdout
    except Exception:
        return ROOT
    cur_path = None
    for ln in out.splitlines():
        if ln.startswith("worktree "):
            cur_path = ln[len("worktree "):].strip()
        elif ln.startswith("branch ") and cur_path:
            ref = ln[len("branch "):].strip()
            branch = ref[len("refs/heads/"):] if ref.startswith("refs/heads/") else ref
            if branch == "main" and os.path.isdir(os.path.join(cur_path, "site", "template")):
                return cur_path
    return ROOT


def _template_root():
    """템플릿 정본 경로. 격리 검증은 main 폴백 대신 명시한 사본을 쓴다.

    평소에는 main의 공통 템플릿을 계속 공유한다. 다만 공통 템플릿을 고치는 브랜치에서
    그 사본을 검증할 때는 ``JEONGRI_TEMPLATE_ROOT``를 준다. 이 스위치가 없으면
    수정 전 main을 읽어 테스트가 초록이어도 산출물에는 수정이 없는 거짓 통과가 된다.
    """
    forced = os.environ.get("JEONGRI_TEMPLATE_ROOT")
    if not forced:
        return _shared_site_root()
    root = os.path.abspath(forced)
    required = os.path.join(root, "site", "template")
    if not os.path.isdir(required):
        raise ValueError("JEONGRI_TEMPLATE_ROOT에 site/template가 없다: " + root)
    return root


SHARED_ROOT = _template_root()


def _shared_or_local(*parts):
    shared = os.path.join(SHARED_ROOT, *parts)
    return shared if os.path.isfile(shared) else os.path.join(ROOT, *parts)


TEMPLATE = _shared_or_local("site", "template", "viewer.template.html")
TEMPLATE_V26 = _shared_or_local("site", "template", "viewer_v26.template.html")
TABLES_TEMPLATE = _shared_or_local("site", "template", "tables.template.html")

_ASSEMBLED_V26_CACHE = {}


def assembled_template_v26():
    """Stage 3 v2.6 조립 뷰어 템플릿 텍스트를 돌려준다."""
    from .viewer_src import assemble as _assemble
    p = _shared_or_local("site", "template", "viewer_v26.template.html")
    mtime = os.path.getmtime(p) if os.path.isfile(p) else 0
    hit = _ASSEMBLED_V26_CACHE.get((p, mtime))
    if hit is None:
        hit = _assemble(path=p)
        _ASSEMBLED_V26_CACHE.clear()
        _ASSEMBLED_V26_CACHE[(p, mtime)] = hit
    return hit


_V26_DROP_KEYS = {"sourceRef", "baseTextbook", "supplementTextbook", "textbookProblems"}
_OPEN_PUBLIC_DROP_KEYS = {
    "sourceRef", "baseTextbook", "supplementTextbook", "textbookProblems",
    "sourcePages", "supplementNotes", "presolvedTextbook", "reviewSet",
    "changeNote", "reviewNote",
}


def _open_public():
    return os.environ.get("OPEN_PUBLIC", "").strip() == "1"


def _load_public_holds():
    global _PUBLIC_HOLDS_CACHE
    if _PUBLIC_HOLDS_CACHE is None:
        holds_path = os.path.join(_REPO_ROOT, "data", "공개-제한.json")
        if os.path.isfile(holds_path):
            with open(holds_path, encoding="utf-8") as source:
                raw = json.load(source)
            _PUBLIC_HOLDS_CACHE = {k: set(v) for k, v in raw.items() if isinstance(v, list)}
        else:
            _PUBLIC_HOLDS_CACHE = {}
    return _PUBLIC_HOLDS_CACHE


def _apply_public_holds(chapter, subject):
    """공개 전용 투영에서만 제외한다. 원고·학습 키·다른 과목의 동명 ID는 보존한다."""
    holds = _load_public_holds().get(subject)
    if not holds:
        return
    for group in (chapter, chapter.get("finalPrep") or {}):
        for col in ("problems", "practice"):
            if isinstance(group.get(col), list):
                group[col] = [
                    item for item in group[col]
                    if not (isinstance(item, dict) and item.get("id") in holds)
                ]


def strip_open_public(node):
    """완전 공개 배포본(`OPEN_PUBLIC=1`) 클린룸 정화 — 모든 장(ch00·ch91·ch92 포함)에서 교재·저자·풀이집 메타를 제거한다."""
    if isinstance(node, dict):
        out = {}
        for k, v in node.items():
            if k in _OPEN_PUBLIC_DROP_KEYS:
                continue
            if k in ("pitfalls", "problems") and isinstance(v, list):
                out[k] = [{pk: strip_open_public(pv) for pk, pv in p.items()
                           if pk != "source" and pk not in _OPEN_PUBLIC_DROP_KEYS}
                          if isinstance(p, dict) else strip_open_public(p) for p in v]
            else:
                out[k] = strip_open_public(v)
        return out
    if isinstance(node, list):
        return [strip_open_public(x) for x in node]
    return node


def strip_v26_public(node):
    """Stage 3 v2.6 공개판 클린룸 정화 — 교재·저자·쪽수 메타 키를 발행 JSON 에서 제거한다."""
    if isinstance(node, dict):
        out = {}
        for k, v in node.items():
            if k in _V26_DROP_KEYS:
                continue
            if k == "pitfalls" and isinstance(v, list):
                out[k] = [{pk: strip_v26_public(pv) for pk, pv in p.items() if pk != "source"}
                          if isinstance(p, dict) else strip_v26_public(p) for p in v]
            elif k == "presolvedTextbook" and isinstance(v, dict):
                items = []
                for it in (v.get("items") or []):
                    if isinstance(it, dict):
                        items.append({ik: strip_v26_public(iv) for ik, iv in it.items()
                                      if ik not in ("page", "textbook")})
                    else:
                        items.append(strip_v26_public(it))
                out[k] = {"textbook": "", "count": len(items), "items": items}
            else:
                out[k] = strip_v26_public(v)
        return out
    if isinstance(node, list):
        return [strip_v26_public(x) for x in node]
    return node


def public_subject(subject, subjects_cfg):
    """교과 구분과 무관하게 공개 발행 대상으로 지정된 과목만 남긴다."""
    cfg = subjects_cfg.get(subject, {})
    return bool(cfg.get('publish', True) and cfg.get('openPublic', True))


def build_concept_index(root_out=None, *, subjects_cfg=None):
    """전 과목 개념·공식 검색 색인(`site/_assets/concept-index.js`)을 생성한다."""
    base_out = root_out or out_root()
    data_dir = os.path.join(ROOT, "data")
    entries = []
    brand_re = re.compile(r"(?i)\b(?:kreyszig|callister|rethwisch|hibbeler|cengel|çengel|incropera|shigley|kalpakjian|munson|zill|chapra|rizzoni|gere|goodno|beer|moran|figliola|nise)\b")
    if os.path.isdir(data_dir):
        for subj in sorted(os.listdir(data_dir)):
            if subj.startswith("_"):
                continue
            if _open_public() and not public_subject(subj, subjects_cfg or {}):
                continue
            ip = os.path.join(data_dir, subj, "index.json")
            if not os.path.isfile(ip):
                continue
            try:
                idx = json.load(open(ip, encoding="utf-8"))
            except (OSError, ValueError):
                continue
            excluded = set((idx.get("excludedChapters") or {}).keys())
            for row in (idx.get("chapters") or []):
                fn = row.get("file") or ""
                if not fn.endswith(".json") or fn in excluded or row.get("status") == "todo":
                    continue
                cnum = row.get("chapterNumber") or 0
                if cnum <= 0 or cnum >= 90:
                    continue
                rev_p = os.path.join(data_dir, subj, "복습판", fn)
                base_p = os.path.join(data_dir, subj, fn)
                has_rev = os.path.isfile(rev_p)
                use_p = rev_p if has_rev else base_p
                if not os.path.isfile(use_p):
                    continue
                try:
                    ch = json.load(open(use_p, encoding="utf-8"))
                except (OSError, ValueError):
                    continue
                if ch.get("placeholder"):
                    continue
                ch_title = brand_re.sub("", str(ch.get("chapterTitle") or "")).strip()
                html_fn = os.path.splitext(fn)[0] + ".html"
                sec_formula_names = {}
                for fm in ((ch.get("derivation") or {}).get("formulas") or []):
                    if isinstance(fm, dict) and fm.get("sectionRef") and fm.get("name"):
                        sec_formula_names.setdefault(fm["sectionRef"], []).append(str(fm["name"]))
                for sec in ((ch.get("theory") or {}).get("sections") or []):
                    if not isinstance(sec, dict) or sec.get("chapterSummary") or not sec.get("id"):
                        continue
                    heading = brand_re.sub("", str(sec.get("heading") or sec.get("title") or "")).strip()
                    beats = sec.get("beats") or []
                    summary = ""
                    eq_tex = ""
                    extra_terms = list(sec_formula_names.get(sec["id"], []))
                    if beats and isinstance(beats[0], dict):
                        summary = str(beats[0].get("anchor") or "").strip()
                        for b in beats:
                            if not isinstance(b, dict):
                                continue
                            if b.get("anchor"):
                                extra_terms.append(str(b["anchor"]))
                            rig = b.get("rigor") or {}
                            if rig.get("title"):
                                extra_terms.append(str(rig["title"]))
                            if not eq_tex and isinstance(rig.get("chunks"), list) and rig["chunks"]:
                                eq_tex = str(rig["chunks"][0])
                            for m_bold in re.findall(r"\*\*([^*\n]{2,50})\*\*", str(b.get("prose") or "")):
                                extra_terms.append(m_bold)
                            for m_ko in re.findall(r"[가-힣]{2,10}\s*(?:함수|정리|방정식|법칙|조건|지수|결함|전위|공식)", str(b.get("prose") or "")):
                                extra_terms.append(m_ko)
                    else:
                        raw_c = str(sec.get("content") or "").strip()
                        raw_d = str(sec.get("detailContent") or "").strip()
                        first_ln = next((ln.strip() for ln in raw_c.splitlines()
                                         if ln.strip() and not ln.strip().startswith((":::", "|", "\\[", "$$"))), "")
                        first_ln = re.sub(r"\[\[[^\]|]*\|([^\]]*)\]\]", r"\1", first_ln)
                        first_ln = re.sub(r"[*`]", "", first_ln)
                        summary = brand_re.sub("", first_ln)[:120].strip()
                        for m_bold in re.findall(r"\*\*([^*\n]{2,50})\*\*", raw_c + "\n" + raw_d):
                            extra_terms.append(m_bold)
                    dedup_extra = " ".join(dict.fromkeys(t.strip() for t in extra_terms if t.strip()))[:600]
                    kw = brand_re.sub("", " ".join([
                        str(sec.get("topicTag") or ""),
                        " ".join(str(k) for k in (ch.get("keywords") or [])),
                        dedup_extra,
                    ])).strip()
                    entries.append({
                        "subject": subj,
                        "chapterNumber": int(cnum),
                        "chapterTitle": ch_title,
                        "file": html_fn,
                        "hasReview": has_rev,
                        "secId": sec["id"],
                        "heading": heading,
                        "summary": summary,
                        "eqTex": eq_tex,
                        "keywords": kw,
                    })
    asset_dir = os.path.join(base_out, "site", ASSETS_DIRNAME)
    os.makedirs(asset_dir, exist_ok=True)
    out_path = os.path.join(asset_dir, "concept-index.js")
    payload = "window.__JEONGRI_CONCEPT_INDEX = " + json.dumps(entries, ensure_ascii=False) + ";\n"
    with open(out_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(payload)
    return out_path, len(entries)
# 과목 사이 한 벌인 표(물질 무관 격자). `_` 로 시작하는 폴더는 chNN.json 이 없어 과목으로 안 잡힌다
#   (`audit_content.subject_dirs`).
COMMON_TABLES = os.path.join(ROOT, "data", "_공통표")
COMMON_COMPRESSIBILITY = os.path.join(COMMON_TABLES, "compressibility.json")
# ★★ **두 화면이 함께 쓰는 조각** (신설 2026-08-18). 스포트라이트 튜토리얼은 챕터 뷰어와
#   별책 표 뷰어 **둘 다**에서 돈다 — 두 템플릿에 같은 코드를 두면 그 순간 두 벌이 되고
#   한쪽만 고쳐진다(이 리포가 «재사용 = 복제 = 갈라짐» 으로 여러 번 닫은 자리).
#   → 정본은 `site/template/<이름>.part.html` 하나이고, 각 템플릿은 `<!--@part 이름-->` 로
#     **자리만** 선언한다. 뷰어 쪽은 그 뒤 자산 분리를 그대로 타므로 페이지는 안 커진다.
PART_DIR = os.path.join(ROOT, "site", "template")
_PART_RE = re.compile(r"<!--@part\s+([a-z0-9_-]+)\s*-->")


def include_parts(html):
    """`<!--@part 이름-->` 를 `site/template/이름.part.html` 로 바꾼다. 순수에 가깝게.

    ★ **없는 조각은 조용히 지나가지 않는다** — 자리만 남고 코드가 안 실리면 그 화면에서
      기능이 통째로 사라지는데 빌드는 통과한다(규칙 11 의 그 침묵). 그래서 예외를 던진다.
    """
    def sub(m):
        path = os.path.join(PART_DIR, m.group(1) + ".part.html")
        if not os.path.isfile(path):
            raise ValueError(path + ": 없는 조각을 `<!--@part " + m.group(1) + "-->` 가 가리킨다")
        with open(path, encoding="utf-8") as fh:
            return fh.read()
    return _PART_RE.sub(sub, html)


NOTE_KEY_RE = re.compile(r"^지적\([^)]*\)")

# ── 발행 페이지에서 개발 주석을 걷어낸다 ──────────────────────────────────────
#
# 열린 날 2026-08-14 (고체역학 세션이 「공개-전-점검」을 도입하다 발견 · 사용자 지시로 여기서 고침).
#
# **무엇이 새어나갔나.** 빌드는 `viewer.template.html` 을 **통째로 인라인**한다. 그 템플릿은
# 이 리포의 다른 모든 파일과 같은 규율로 쓰여 있어서 — *왜 이 규칙이 열렸나* 를 실사고와 함께
# 적는다 — **사용자 발언이 1인칭 그대로** 들어 있다. 그 전부가 발행 페이지에 실린다.
# 실측(2026-08-14, `site/동역학/ch19.html`): 주석 줄 **1,161개** · 「사용자 지적/실사고/열린 날」
# 이 들어간 줄 **133개**. 공개-전-점검 §1 의 ⑴자기 과실 기록 ⑶활동 로그가 그대로 나가는 자리다.
#
# ★ **왜 템플릿에서 주석을 빼는 쪽으로 안 고치나.** 그 주석이 이 리포에서 가장 값나가는 기록이다
#   (AGENTS 「이 문서는 쪼개지 않는다」와 같은 근거 — 규칙이 왜 열렸는지가 없으면 다음 세션이
#   규칙을 무시한다). 없앨 것은 *기록*이 아니라 *발행본에 실리는 것*이라, **빌드가 걷어낸다.**
#
# ★ **줄 단위로만 걷는다** — 문자열 안의 `//`·`/*` 를 건드리지 않기 위해서다. 뒤에 붙은 주석
#   (`x = 1;  // 왜`)은 남는다. 그건 새는 양이 아니라 **안전**을 산 값이다:
#   실측으로 이 템플릿에는 **여러 줄에 걸친 문자열이 없고**(백틱이 홀수인 줄 0개) 빌드가 `${`
#   를 이미 금지하므로, 줄 첫머리의 주석 표식은 문자열 안일 수 없다.
#
# 잠금 `test_checks.py::test_published_page_has_no_dev_comments`.

_LINE_COMMENT = re.compile(r"^\s*//")
_BLOCK_OPEN = re.compile(r"^\s*/\*")
_HTML_OPEN = re.compile(r"^\s*<!--")


def strip_dev_comments(template):
    """템플릿의 **한 줄을 통째로 차지하는 주석**을 걷어낸다. 순수 함수 — 테스트가 직접 부른다.

    걷는 것: `//` 로 시작하는 줄 · 줄 첫머리에서 열린 `/* … */` 블록 · 같은 형태의 `<!-- … -->`.
    남기는 것: 코드 뒤에 붙은 주석 · 조건부 주석(`<!--[if`) · 한 줄 안에서 열고 닫히는 것 중
    **코드가 함께 있는 줄**.
    """
    out, mode = [], None
    for line in template.split("\n"):
        if mode == "block":
            if "*/" in line:
                mode = None
            continue
        if mode == "html":
            if "-->" in line:
                mode = None
            continue
        if _HTML_OPEN.match(line) and not line.lstrip().startswith("<!--["):
            if "-->" not in line:
                mode = "html"
            continue
        if _BLOCK_OPEN.match(line):
            if "*/" not in line:
                mode = "block"
            continue
        if _LINE_COMMENT.match(line):
            continue
        out.append(line)
    # 주석만 있던 자리에 남은 빈 줄이 세 줄 넘게 이어지면 하나로 줄인다(발행본 부피).
    return re.sub(r"\n{4,}", "\n\n", "\n".join(out))


# ── 뷰어를 페이지에서 떼어 전 과목이 공유한다 ────────────────────────────────
#
# 열린 날 2026-08-15. **실측이 근거다** — 페이지 335KB = 데이터 192KB + **뷰어 143KB**.
# 뷰어는 장마다 글자 하나 다르지 않은데 장마다 다시 실렸다: 54장에 중복만 7.5MB,
# 30과목 300장이면 **~42MB**. 나중에 할수록 비싸다(300장 재빌드 + 검수 동선).
#
# ★ **판정선은 자리표 하나다.** `{{…}}` 가 든 `<style>`·`<script>` 는 페이지에 남고,
#   없는 블록은 자산으로 뽑힌다. 경계 표식(`/* SPLIT */` 류)을 두지 않은 이유는 —
#   **표식과 실제 자리는 갈라지기 때문이다.** 자리표가 있는 블록은 «장마다 값이 다른 것»
#   이라는 뜻이고, 그것이 곧 «페이지에 남아야 하는 것»의 정의다. 정의로 판정하면 갈라질 자리가 없다.
#
# ★★ **파일 이름이 내용 해시다** — `viewer.<sha10>.js`. 이유가 둘이다:
#   ⑴ 캐시. 뷰어를 고치면 이름이 바뀌므로 브라우저가 낡은 것을 쥐고 있을 수 없다.
#   ⑵ **낡은 갈래가 안 깨진다.** 과목 12개가 각자 `git merge main` 하는 구조라, 어떤 과목은
#      옛 뷰어로 빌드된 채 배포에 섞인다. 이름이 하나(`viewer.js`)면 마지막에 복사한 것이
#      남의 페이지까지 갈아치워 **markup 은 옛것인데 JS 는 새것**인 화면이 된다 — 조용히
#      틀린 화면이 이 리포에서 가장 비싼 실패다. 해시 이름은 둘이 그냥 공존한다.
#
# ★ `deploy_all` 이 워크트리마다 `site/_assets/` 를 번들로 **합친다**(덮지 않는다).
#   같은 이름이면 내용이 같다는 것이 해시의 뜻이므로 충돌이 성립하지 않는다.
#
# 잠금 `test_checks.py::test_viewer_is_split_into_shared_assets`.

def out_root():
    """산출물을 쓸 뿌리. **입력은 언제나 `ROOT`** 이고 이것은 «어디에 쓰나»만 가른다.

    ★★ 왜 열렸나 (2026-08-15). `deploy_all` 은 번들을 만들려고 워크트리마다
      `build_site --all` 을 **검수 표시 꺼짐**으로 돌리는데, 그 빌드가 **그 워크트리의
      `site/` 를 그대로 덮어썼다.** 즉 **배포 한 번이 다른 과목 세션의 화면에서 변경점 표시를
      지운다** — 그 세션은 자기가 안 건드린 화면이 바뀐 줄 모른다. AGENTS 「기준선」 절이
      *"검수 동선이 끊긴다"* 며 막아 온 바로 그 부류를, 배포 도구가 뒷문으로 하고 있었다.
    ★ 그래서 이 세션은 번들 확인을 **일부러 안 돌리고** 회귀로 대신했다(2026-08-15) —
      «확인하려고 돌렸더니 남의 화면이 바뀌는» 자를 쓸 수는 없다.
    → 번들 빌드는 `BUILD_OUT_ROOT` 로 **딴 데다 쓴다.** 안 주면 지금까지와 똑같다.
    """
    return os.environ.get("BUILD_OUT_ROOT") or ROOT


ASSETS_DIRNAME = "_assets"
ASSETS_HREF = "../" + ASSETS_DIRNAME + "/"

IMG_DIRNAME = "img"
_DATA_IMG_RE = re.compile(r"^data:image/(jpeg|png|gif|webp);base64,([A-Za-z0-9+/=]+)$")


def externalize_data_images(obj):
    """장 데이터 속 `data:image/…;base64,…` 문자열을 `site/_assets/img/<sha1 앞 16>.<확장자>` 파일로 빼고 상대 경로로 바꾼다.

    재는 것: 값 전체가 data URI 인 문자열만(교재 문제 그림 `textbookFigures` · 강의 그림 `image`). 이름이 내용 해시라
      같은 그림은 한 파일이고, 이미 있으면 다시 안 쓴다.
    왜: 응용고체역학 ch14 가 그림 72장(1.96 MB)을 base64 로 페이지에 박아 2.8 MB 가 됐다 — 열 때마다 72장을 다
      읽었다(사용자 2026-11-22 「72장이 모두 열려야해? 내가 실제 접속할 때마다 볼게 달라질텐데」). 파일로 빼면 뷰어의
      `loading="lazy"` 로 펼친 자리 것만 받는다.
    못 보는 것: SVG 문자열 안에 박힌 data URI(`<image href=…>`) — 값 전체가 아니라 안 바꾼다.
    """
    if isinstance(obj, dict):
        return {k: externalize_data_images(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [externalize_data_images(v) for v in obj]
    if isinstance(obj, str) and obj.startswith("data:image/"):
        m = _DATA_IMG_RE.match(obj)
        if not m:
            return obj
        blob = base64.b64decode(m.group(2))
        ext = "jpg" if m.group(1) == "jpeg" else m.group(1)
        name = hashlib.sha1(blob).hexdigest()[:16] + "." + ext
        img_dir = os.path.join(out_root(), "site", ASSETS_DIRNAME, IMG_DIRNAME)
        path = os.path.join(img_dir, name)
        if not os.path.exists(path):
            os.makedirs(img_dir, exist_ok=True)
            with open(path, "wb") as fh:
                fh.write(blob)
        return ASSETS_HREF + IMG_DIRNAME + "/" + name
    return obj


_TAG_RE = re.compile(r"(?s)<(style|script)\b([^>]*)>(.*?)</\1\s*>")
_ASSET_RE = re.compile(r"^viewer\.[0-9a-f]{10}\.(css|js)$")
_VIEWER_CACHE = {}


def split_viewer_assets(html):
    """자리표가 없는 `<style>`·`<script>` 를 뽑아 `(껍데기, {파일명: 본문})` 로 돌려준다.

    순수 함수 — 파일을 쓰지 않는다(테스트가 직접 부른다).
    """
    assets, out, pos = {}, [], 0
    for m in _TAG_RE.finditer(html):
        tag, attrs, body = m.group(1), m.group(2), m.group(3)
        if "{{" in body or "src=" in attrs or "href=" in attrs:
            continue
        kind = "css" if tag == "style" else "js"
        name = "viewer." + hashlib.sha256(body.encode("utf-8")).hexdigest()[:10] + "." + kind
        assets[name] = body
        ref = ('<link rel="stylesheet" href="' + ASSETS_HREF + name + '">') if kind == "css" \
            else ('<script src="' + ASSETS_HREF + name + '"></script>')
        out.append(html[pos:m.start()])
        out.append(ref)
        pos = m.end()
    out.append(html[pos:])
    return "".join(out), assets


def viewer_rev(template):
    """뷰어 **판본** — 템플릿 sha256 의 앞 12자. 순수 함수 — 테스트가 직접 부른다.

    ★ 왜 자산 파일 이름이 아니라 템플릿인가: 자산은 CSS·JS 여럿으로 갈리고 자리표가 든
      블록은 자산이 아니라 페이지에 남는다. **화면을 만드는 것은 템플릿 하나**라 그것이 판본이다.
      쓰는 자리는 `review.viewer_changes_for` — «수락한 뒤 화면이 바뀌었나» 를 이 값으로 판정한다.
    """
    return hashlib.sha256(template.encode("utf-8")).hexdigest()[:12]


def prepare_viewer(template):
    """뷰어 템플릿 → `(껍데기, {파일명: 본문})`. 자산 파일을 `site/_assets/` 에 쓴다.

    한 프로세스에서 한 번만 쓴다. 이전 해시 자산은 유지한다. 빌드 도중 아직 갱신되지
    않은 HTML과 열려 있는 독자 탭이 참조할 수 있으므로 여기서 지우면 CSS/JS가 404가 된다.
    """
    key = (os.path.realpath(out_root()), _open_public(), hashlib.sha256(template.encode("utf-8")).hexdigest())
    hit = _VIEWER_CACHE.get(key)
    if hit:
        return hit

    source = strip_dev_comments(include_parts(template))
    if _open_public():
        if '<html lang="ko" data-theme=' in source:
            source = source.replace('<html lang="ko" data-theme=', '<html lang="ko" class="jr-open-public" data-theme=', 1)
        elif '<!DOCTYPE html>\n<meta charset=' in source:
            # 개요·모의고사 뷰어는 시작 html 태그를 생략한다.
            source = source.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<html lang="ko" class="jr-open-public">', 1)
        source = source.replace('겨울방학 복습 대시보드', '복습 대시보드').replace('학기 미수강 · 첫 학습', '첫 학습')
    shell, assets = split_viewer_assets(source)
    # ★ 내장 검사의 **범위가 줄지 않게** 자산 본문에도 같은 자를 댄다. 예전에는 이 셋이
    #   «통째로 인라인된 HTML» 하나만 봤다 — 뽑아낸 뒤 여기 안 대면 뷰어 코드는 아무도
    #   안 보게 된다(규칙 11: 범위를 확인 안 한 0건은 «없다»가 아니다).
    for name, body in assets.items():
        if "${" in body:
            raise ValueError(TEMPLATE + ": '${' found in " + name)
        for c in BAD_CHARS:
            if c in body:
                raise ValueError(TEMPLATE + ": control char " + hex(ord(c)) + " in " + name)
    if not assets:
        raise ValueError(TEMPLATE + ": 뽑아낼 공용 자산이 없다 — 자리표가 든 블록만 남았나?")

    asset_dir = os.path.join(out_root(), "site", ASSETS_DIRNAME)
    os.makedirs(asset_dir, exist_ok=True)
    for name, body in assets.items():
        path = os.path.join(asset_dir, name)
        if not os.path.exists(path):
            with open(path, "w", encoding="utf-8", newline="\n") as fh:
                fh.write(body)

    _VIEWER_CACHE[key] = (shell, assets)
    return shell, assets


def note_keys(node):
    """이 챕터 데이터에 든 `changeNote` 의 **부류 머리**(`지적(…)`)를 흘린다.

    ★ 왜 머리만 보나: 카드마다 «조치» 문장이 달라서 사유 글 전체를 키로 쓰면 같은 부류가
      갈린다 — 뷰어의 `reviewNoteKey` 가 이미 그렇게 판정하고, **여기도 같은 규칙을 쓴다**
      (두 곳이 다른 키를 쓰면 전역 카운트가 화면과 어긋난다).
    """
    if isinstance(node, dict):
        for key, value in node.items():
            if key == "changeNote" and isinstance(value, str):
                m = NOTE_KEY_RE.match(value.strip())
                if m:
                    yield m.group(0)
            else:
                for hit in note_keys(value):
                    yield hit
    elif isinstance(node, list):
        for value in node:
            for hit in note_keys(value):
                yield hit


# ── 저자 전용 필드는 발행 JSON 에 싣지 않는다 (2026-08-14) ────────────────────
#
# 열린 날 2026-08-14. 다른 세션이 「발행 HTML 에 개발 주석 표식이 없다」 검사를 넣자
# `ch00.html` 이 걸렸는데, 그 문자열이 있던 자리는 **`rationale`** — 저자가 *왜 이렇게 만들었나*
# 를 적어 두는, **화면이 한 번도 안 읽는 필드**였다. 빌드가 챕터 JSON 을 통째로 주입하니
# 저자 메모가 그대로 발행물에 실려 나가고 있었다.
#
# ★ **낱말을 고치는 것은 인스턴스 처방이다**(그날 실제로 한 낱말을 바꿔 게이트를 통과시켰다).
#   부류는 «화면이 안 읽는 필드가 발행물에 실린다» 이고, 그러면 저자가 사유를 성실히 적을수록
#   더 많이 새어 나간다 — 기록을 권하는 이 리포에서는 **정확히 거꾸로 가는 구조**다.
# ★ 목록에 아무거나 넣으면 화면이 죽으므로, 회귀가 **«뷰어가 이 키를 정말 안 읽는가»** 를 함께
#   본다(`test_author_only_fields_never_ship`). `changeNote`·`reviewNote` 는 변경점 사유를
#   화면에 띄우는 데 쓰이므로 **여기 넣으면 안 된다.**
# ★ 2026-09-09 재발 — `noTheoryDiagramReason`(2026-09-09 신설)이 같은 길로 새어 나갔다.
#   *"이 절에는 왜 삽화를 안 그렸나"* 를 적는 판정 필드라 사용자 발화 인용이 그대로 들어 있고,
#   뷰어는 이 키를 한 번도 안 읽는다(템플릿 조회 0건). 문항 층의 `noDiagramReason` 도 같다.
#   **부류가 같으므로 낱말이 아니라 목록을 고친다** — 새 판정 필드를 만들 때 여기에 올린다.
# ★ 2026-09-10 — `lintWaivers` 도 같은 부류다. 「이 경고를 왜 닫았나」를 적는 **판정 필드**이고
#   뷰어는 이 키를 한 번도 안 읽는다(템플릿 조회 0건). 사유에 사용자 발화가 들어가는 것도 같다.
#   검사·감사는 발행본이 아니라 **원본**을 읽으므로 여기 올려도 면제는 그대로 돈다.
AUTHOR_ONLY_KEYS = ("rationale", "noTheoryDiagramReason", "noDiagramReason", "lintWaivers", "groundClass")
REVIEW_ONLY_KEYS = ("changeNote", "reviewNote", "reviewChanges", "questionLog")


# 선수 지도(2026-12-03, 조사 sr_project 25 · 상위 3) — 장 JSON 의 내부 링크 `[[chNN:…]]` · `[[과목@chNN:…]]` 를 세어
#   「이 장이 기대는 장 → 이 장 → 이 장을 쓰는 장」 을 CH.prereqMap 으로 넣는다. 같은 과목은 장 번호로 앞/뒤를 가르고(앞 장을 미리
#   가리키는 링크도 앞 장 쪽으로), 다른 과목은 이 장이 건 링크 = 기대는 쪽, 이 장으로 오는 링크 = 쓰는 쪽이다.
#   대상은 각 과목 index.json 에서 status 가 done 인 시험판 장뿐이다(기본 빌드가 만드는 장 — 안 만든 장으로 가는 칩이 없게).
#   작성자 전용 키(changeNote 등) 안의 링크는 안 센다. 못 보는 것: 링크가 곧 엄밀한 선수 관계는 아니다.
_PREREQ_LINK_RE = re.compile(r"\[\[(?:([^@\[\]|]+)@)?(ch\d{2}):[A-Za-z0-9_-]+")
_PREREQ_CACHE = {}


def prereq_links(node, skip=AUTHOR_ONLY_KEYS + REVIEW_ONLY_KEYS):
    """장 JSON 안 독자 글의 장 링크 목록 [(과목 또는 None, 'chNN'), …] — 순수 함수."""
    out = []
    if isinstance(node, dict):
        for k, v in node.items():
            if k not in skip:
                out += prereq_links(v, skip)
    elif isinstance(node, list):
        for v in node:
            out += prereq_links(v, skip)
    elif isinstance(node, str) and "[[" in node:
        out += [(m.group(1), m.group(2)) for m in _PREREQ_LINK_RE.finditer(node)]
    return out


def prereq_index(data_root):
    """{(과목, 'chNN'): {'title', 'num', 'sem', 'out': {(과목, 'chNN'): 수}}} — done 장만(0장 · 90장 이상 · 시험 모드 장 뺌). data_root 마다 한 번 읽는다."""
    if data_root in _PREREQ_CACHE:
        return _PREREQ_CACHE[data_root]
    idx = {}
    for subj in sorted(os.listdir(data_root)) if os.path.isdir(data_root) else []:
        ip = os.path.join(data_root, subj, "index.json")
        if not os.path.isfile(ip):
            continue
        try:
            index = json.load(open(ip, encoding="utf-8"))
            entries = (index.get("chapters") or []) + index.get("referenceChapters", [])
        except (OSError, ValueError):
            continue
        try:
            sem = str(json.load(open(ip, encoding="utf-8")).get("semester") or "").strip()
        except (OSError, ValueError):
            sem = ""
        for e in entries:
            f = e.get("file") or ""
            # 개요(0장) · 요약 · 모의고사(90장 이상)는 개념을 새로 세우는 장이 아니라 지도에서 뺀다(drift_text 와 같은 문턱)
            if e.get("status") != "done" or not re.fullmatch(r"ch\d{2}\.json", f) or int(f[2:4]) == 0 or int(f[2:4]) >= 90:
                continue
            try:
                ch = json.load(open(os.path.join(data_root, subj, f), encoding="utf-8"))
            except (OSError, ValueError):
                continue
            out = {}
            for s, c in prereq_links(ch):
                key = (s or subj, c)
                if key != (subj, f[:-5]):
                    out[key] = out.get(key, 0) + 1
            if ch.get("examMode"):
                continue
            idx[(subj, f[:-5])] = {"title": str(ch.get("chapterTitle") or ""), "num": ch.get("chapterNumber"), "out": out, "sem": sem}
    _PREREQ_CACHE[data_root] = idx
    return idx


def _prereq_label(subject, key, info):
    short = re.split(r"\s*\(", info["title"])[0].strip()
    short = short if len(short) <= 14 else short[:13] + "…"
    n = int(key[1][2:])
    return ("%d장 %s" % (n, short)).strip() if key[0] == subject else "%s %d장" % (key[0], n)


def prereq_map(subject, chap, data_root=None):
    """한 장의 선수 지도 {'back': [...], 'fwd': [...]} — 칩 = {label, href, n}, 링크 수 많은 순 · 같으면 장 순. 둘 다 비면 None."""
    idx = prereq_index(data_root or os.path.join(ROOT, "data"))
    me = (subject, chap)
    pair = {}
    for key, n in (idx.get(me) or {}).get("out", {}).items():
        if key in idx:
            pair.setdefault(key, [0, 0])[0] += n
    for key, info in idx.items():
        n = info["out"].get(me)
        if n and key != me:
            pair.setdefault(key, [0, 0])[1] += n
    back, fwd = [], []
    for key, (n_out, n_in) in pair.items():
        if key[0] == subject:
            side = back if key[1] < chap else fwd
        else:
            # 다른 과목: index.json 학기(「2-1」 꼴)가 앞이면 기대는 쪽, 뒤면 쓰는 쪽 — 학기를 모르거나 같으면 링크 방향으로
            mine_sem, other_sem = (idx.get(me) or {}).get("sem", ""), idx[key].get("sem", "")
            if mine_sem and other_sem and mine_sem != other_sem:
                side = back if other_sem < mine_sem else fwd
            else:
                side = back if n_out else fwd
        href = key[1] + ".html" if key[0] == subject else "../" + quote(key[0], safe="") + "/" + key[1] + ".html"
        side.append({"label": _prereq_label(subject, key, idx[key]), "href": href, "n": n_out + n_in, "_k": key})
    for side in (back, fwd):
        side.sort(key=lambda c: (-c["n"], c["_k"]))
        for c in side:
            del c["_k"]
    return {"back": back, "fwd": fwd} if back or fwd else None


def question_log_for_chapter(ch_path, num):
    """과목 `질문-기록.md` 의 `## 기록` 절에서 이 장의 줄을 뽑아 화면용 목록으로 돌려준다 — 순수 읽기.

    줄 꼴: `날짜 · 장 · 출처 · 물은 것 · 판정 · 요지 · 근거 · □/☑` — 요지 안에도 ` · ` 가 있어 앞 다섯 칸과
    뒤 두 칸만 자리로 읽고 가운데를 요지로 붙인다. 장 칸은 `ch13` · `21장` 꼴을 같은 장으로 본다.
    못 보는 것: 장 칸에 장 번호가 여럿 있는 줄(첫 번호만 본다) · 칸이 일곱보다 적은 줄(건너뛴다).
    """
    path = os.path.join(os.path.dirname(ch_path), "질문-기록.md")
    if not os.path.isfile(path):
        return []
    out, in_log = [], False
    for line in open(path, encoding="utf-8"):
        line = line.strip()
        if line.startswith("## "):
            in_log = line[3:].strip().startswith("기록")
            continue
        if not in_log or not re.match(r"\d{4}-\d{2}-\d{2} · ", line):
            continue
        parts = line.split(" · ")
        if len(parts) < 7:
            continue
        m = re.search(r"(?:ch)?0*(\d+)", parts[1])
        if not m or int(m.group(1)) != int(num):
            continue
        tail = parts[-1]
        mid = parts[5:-2] if len(parts) >= 8 else parts[5:-1]
        out.append({
            "date": parts[0], "source": parts[2], "question": parts[3], "verdict": parts[4],
            "gist": " · ".join(mid), "done": tail.startswith("☑"),
        })
    return out


def strip_author_only(node, review_enabled=True):
    """저자 전용 키(비검수 빌드 시 검수 메모 포함)를 재귀로 걷어낸 **사본**을 돌려준다. 원본은 안 건드린다(감사·검사가 읽는다)."""
    drop = AUTHOR_ONLY_KEYS if review_enabled else AUTHOR_ONLY_KEYS + REVIEW_ONLY_KEYS
    if isinstance(node, dict):
        return {k: strip_author_only(v, review_enabled) for k, v in node.items() if k not in drop}
    if isinstance(node, list):
        return [strip_author_only(v, review_enabled) for v in node]
    return node


# ── 장 lint 를 여러 프로세스로 먼저 돌려 두기 (2026-10-23) ─────────────────────
# 무엇을 재나: 빌드 대상 장이 많을 때 lint(빌드 시간의 대부분)를 코어 수만큼 동시에 돌리고, 아래 build_chapter 는
#   그 결과(찍은 출력 · lint 가 정규화한 장 데이터 · 실패 문구)를 받아 쓴다. 쓰기(HTML·기준선)는 지금처럼 차례로.
# 문턱: 미리 돌린 입력과 지금 입력의 해시가 다르면 버리고 그 자리에서 다시 lint 한다.
# 못 보는 것: lint 가 모듈 전역에 남기는 상태 — 단위 표기 방식은 받아 쓸 때 다시 정하고, 결과가 같은지는
#   순차 빌드와 병렬 빌드의 HTML 을 통째로 견줘 확인한다.
PRELINT = {}


def _lint_input_key(ch):
    return hashlib.sha1(json.dumps(ch, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()


def prelint_one(ch_path, ch_override=None):
    import contextlib
    import io
    ch = json.loads(json.dumps(ch_override, ensure_ascii=False)) if ch_override is not None else json.load(open(ch_path, encoding="utf-8"))
    ch = resolve_review_prerequisites(ch, ch_path)
    key = _lint_input_key(ch)
    buf, err = io.StringIO(), None
    with contextlib.redirect_stdout(buf):
        try:
            lint_chapter(ch, ch_path)
        except ValueError as exc:
            err = str(exc)
    return ch_path, key, buf.getvalue(), err, json.dumps(ch, ensure_ascii=False)


def _lint_or_reuse(ch, ch_path):
    hit = PRELINT.pop(ch_path, None)
    if hit is None or hit[0] != _lint_input_key(ch):
        lint_chapter(ch, ch_path)
        return ch
    import sys as _sys
    from .checks_content import set_unit_notation, unit_notation_of
    set_unit_notation(unit_notation_of(ch_path))
    _sys.stdout.write(hit[1])
    if hit[2]:
        raise ValueError(hit[2])
    return json.loads(hit[3])


# ── V2 엔진(--engine=v2) — docs/2026-11-26-V2-브리핑.md ─────────────────────────────
# 무엇을 하나: ⑴ 장 데이터의 모든 수식을 tools/v2/mathc.compile_doc 로 정규화(데이터 파일은 그대로) ⑵ KaTeX 0.16.11
#   (tools/v2/node_modules/katex/dist) 를 site/_assets/katex/ 로 한 번 복사하고 페이지에 링크 + window.__V2=1.
# 못 보는 것: KaTeX 가 없으면(npm 설치 전) 빌드를 멈춘다 — 조용히 v1 로 떨어지면 「켰다고 믿는」 상태가 된다.
_V2_KATEX_COPIED = []


def v2_compile(ch):
    import sys as _sys
    tools_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if tools_dir not in _sys.path:
        _sys.path.insert(0, tools_dir)
    from v2.mathc import compile_doc
    return compile_doc(ch)


def v2_inject_katex(html):
    import shutil
    tools_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    src = os.path.join(tools_dir, "v2", "node_modules", "katex", "dist")
    if not os.path.isfile(os.path.join(src, "katex.min.js")):
        raise ValueError("--engine=v2 인데 KaTeX 가 없다: " + src + " — `cd tools/v2 && npm install` 먼저")
    if not _V2_KATEX_COPIED:
        dst = os.path.join(out_root(), "site", ASSETS_DIRNAME, "katex")
        os.makedirs(os.path.join(dst, "fonts"), exist_ok=True)
        for name in ("katex.min.js", "katex.min.css"):
            shutil.copyfile(os.path.join(src, name), os.path.join(dst, name))
        for f in os.listdir(os.path.join(src, "fonts")):
            if f.endswith(".woff2"):
                shutil.copyfile(os.path.join(src, "fonts", f), os.path.join(dst, "fonts", f))
        macros = open(os.path.join(tools_dir, "v2", "macros.json"), encoding="utf-8").read()
        with open(os.path.join(dst, "v2-macros.js"), "w", encoding="utf-8", newline="\n") as fh:
            fh.write("window.__V2=1;window.__V2_MACROS=" + macros.strip() + ";"
                     "document.documentElement.classList.add('v2');\n")
        _V2_KATEX_COPIED.append(dst)
    head = ('<link rel="stylesheet" href="' + ASSETS_HREF + 'katex/katex.min.css">'
            '<script src="' + ASSETS_HREF + 'katex/katex.min.js"></script>'
            '<script src="' + ASSETS_HREF + 'katex/v2-macros.js"></script>')
    # 템플릿은 <head> 태그를 생략한다 — </title> 바로 뒤(뷰어 CSS · JS 보다 앞)에 싣는다.
    if "</title>" not in html:
        raise ValueError("--engine=v2: </title> 가 없어 KaTeX 를 못 싣는다")
    return html.replace("</title>", "</title>" + head, 1)


def apply_exam_fold(ch, ch_path, edition=None):
    """과목 index.json 의 `examFold` = {"chNN.json": {"절 id": "사유", ...}} 를 그 절의 `examFold` 칸으로 붙인다 — 뷰어가 접는다.

    시험 범위 밖 절을 지우지 않고 접어 두는 자리(2026-11-29 사용자 「범위 밖 절은 접어 두기」, 기공 22장). 장 JSON 을 안 고치고
    index 한 곳에 두므로 판 교체 날 `switch_edition --drop-index-key examFold` 한 번으로 걷힌다. 딴 판 미리 보기(BUILD_EDITION)에는
    안 붙인다. 없는 절 id 는 이름을 찍고 건너뛴다. 못 보는 것: 접힌 절 안의 문제가 모의고사 등 다른 장에서 불려 나오는 것.
    """
    if edition:
        return ch
    ip = os.path.join(os.path.dirname(ch_path), "index.json")
    try:
        folds = (json.load(open(ip, encoding="utf-8")).get("examFold") or {}).get(os.path.basename(ch_path)) or {}
    except (OSError, ValueError):
        return ch
    if not folds:
        return ch
    secs = (ch.get("theory") or {}).get("sections") or []
    have = {s.get("id") for s in secs}
    for sid in sorted(set(folds) - have):
        print("  [접기 건너뜀] " + os.path.basename(ch_path) + " " + sid + ": 그 id 의 절이 없다")
    new_secs = [dict(s, examFold=folds[s["id"]]) if s.get("id") in folds else s for s in secs]
    return dict(ch, theory=dict(ch["theory"], sections=new_secs))


_FIRST_LEARN_EXPLICIT = {
    ("유체역학", 8): {"sec-flow-measurement": "학기 미수강 절"},
    ("응용열역학", 9): {"sec-combined": "학기 미수강 절"},
    ("응용열역학", 11): {
        "sec-gas-mixture-pvt": "학기 미수강 절",
        "sec-multicomponent": "학기 미수강 절",
    },
}
_FIRST_LEARN_WHOLE_CH = {
    ("공학수학 2", 12): "학기 미수강 장",
    ("공학수학 2", 15): "학기 미수강 장",
    ("공학수학 2", 16): "학기 미수강 장",
    ("공학수학 2", 17): "학기 미수강 장",
    ("공학수학 2", 18): "학기 미수강 장",
}


def _mark_first_learn_sections(public, subject, ch_path, num):
    """복습판 전용: 학기 중 미수강·시험 제외였던 장/절에 firstLearn 사유를 붙인다.

    학습판 원본(edition != '복습판')은 건드리지 않아 semester_home 의 original==ch 불변식을 지킨다.
    못 보는 것: index.json examFold 외에 수업에서 구두로만 생략된 절.
    """
    secs = (public.get("theory") or {}).get("sections") or []
    if not secs:
        return public
    ch_dir = os.path.dirname(ch_path)
    base_name = os.path.basename(ch_path)
    subj_dir = os.path.dirname(ch_dir) if os.path.basename(ch_dir) == "복습판" else ch_dir
    review_dir = os.path.join(subj_dir, "복습판")
    reasons = {}

    whole_reason = _FIRST_LEARN_WHOLE_CH.get((subject, num))
    if whole_reason:
        for s in secs:
            if not s.get("chapterSummary") and s.get("id"):
                reasons[s["id"]] = whole_reason
    elif (subject, num) == ("공학수학 2", 11):
        for s in secs:
            sid = s.get("id")
            if not s.get("chapterSummary") and sid and sid != "sec-fourier-series":
                reasons[sid] = "학기 미수강 절"

    # index.json examFold (기계공작법 ch22 등 시험 범위 밖 절)
    ip = os.path.join(subj_dir, "index.json")
    if os.path.isfile(ip):
        try:
            folds = (json.load(open(ip, encoding="utf-8")).get("examFold") or {}).get(base_name) or {}
            for sid, why in folds.items():
                reasons.setdefault(sid, "시험 범위 밖 · " + str(why))
        except (OSError, ValueError):
            pass

    # 명시 미수강 절
    for sid, why in (_FIRST_LEARN_EXPLICIT.get((subject, num)) or {}).items():
        reasons.setdefault(sid, why)

    # 그 밖의 과목: 복습판에만 새로 들어 있고 학습판 본문·section-map 대상에 없는 절
    if subject != "공학수학 2":
        learn_path = os.path.join(subj_dir, base_name)
        rev_path = os.path.join(review_dir, base_name)
        if os.path.isfile(learn_path) and os.path.isfile(rev_path):
            try:
                learn_secs = (json.load(open(learn_path, encoding="utf-8")).get("theory") or {}).get("sections") or []
                learn_ids = {s.get("id") for s in learn_secs if s.get("id")}
                smap = _edition_section_map(learn_path, "복습판")
                # 신설 절도 자기 자신으로 매핑될 수 있으므로 실제 학습판 출발 절만 센다.
                mapped_targets = {dst for src, dst in smap.items() if src in learn_ids and isinstance(dst, str)}
                for s in secs:
                    sid = s.get("id")
                    if s.get("chapterSummary") or not sid:
                        continue
                    if sid not in learn_ids and sid not in mapped_targets:
                        reasons.setdefault(sid, "학습판 미포함 · 첫 학습 절")
            except (OSError, ValueError):
                pass

    if not reasons:
        return public
    new_secs = [dict(s, firstLearn=reasons[s["id"]]) if s.get("id") in reasons else s for s in secs]
    return dict(public, theory=dict(public["theory"], sections=new_secs))


# ── 장 JSON 삽화 svg 접근성 (2026-12-03) ─────────────────────────────────────────
# 무엇을 하나: 장 데이터 안 모든 `{"svg": "<svg…"}` 의 여는 태그에 role="img" 와 aria-label(캡션 → title → id)을 붙인다.
#   뷰어의 삽화 출력 자리가 여럿(renderDiagrams · 슬라이드 · 장치 칸 · 교재풀이 그림)이라 화면 쪽 한 곳이 없고,
#   모두 이 데이터 문자열을 그대로 싣는다 — 그래서 데이터를 페이지에 심기 직전 한 곳에서 붙인다.
# lint 는 이보다 먼저 원본 장 데이터로 돈다 — 붙인 aria-label 은 글자 크기 · 라벨 붐빔 검사에 안 들어간다.
# 이미 그 속성이 있는 여는 태그는 그 속성을 건드리지 않는다. 못 보는 것: 위젯 svg(뷰어 widgets.js 가 스스로 단다).
_SVG_OPEN = re.compile(r"<svg\b[^>]*>", re.I)
_LINK_SYNTAX = re.compile(r"\[\[[^\]|]*\|([^\]]*)\]\]")


def _figure_label(node):
    for key in ("caption", "title", "id"):
        val = node.get(key)
        if isinstance(val, str) and val.strip():
            return " ".join(_LINK_SYNTAX.sub(r"\1", val).split())
    return ""


_SVG_CANVAS_BG_FILLS = {
    "#f2f5ee", "#faf9f5", "#f8f6f0", "#f8fafc", "#f7f4ec", "#fdfcf9",
    "#fbfaf6", "#f5f3ec", "#fcfbf8", "#fefdfb", "#f6f4ee", "#f9f8f4",
    "#ffffff", "#fff", "white", "#f6e3d6", "#dbe6f1",
}
_SVG_VB_RE = re.compile(r'viewBox\s*=\s*["\']([^"\']+)["\']', re.I)
_SVG_RECT_RE = re.compile(r"<rect\b[^>]*>", re.I)
_SVG_FONT_ATTR_RE = re.compile(r'''(font-family\s*=\s*)(["'])([^"']+)\2''', re.I)
_SVG_FONT_CSS_RE = re.compile(r"(font-family\s*:\s*)([^;\"'}]+)", re.I)


def _norm_svg_font_token(raw_family):
    low = str(raw_family or "").lower()
    if "var(--font-mono)" in low or any(k in low for k in ("mono", "consolas", "courier", "jetbrains", "menlo", "fira code")):
        return "var(--font-mono)"
    if any(k in low for k in ("katex", "cambria", "times", "georgia")) or ("serif" in low and "sans-serif" not in low):
        return "KaTeX_Main, 'Jeongri Sans', sans-serif"
    return "'Jeongri Sans', 'Pretendard', sans-serif"


def normalize_svg_design_tokens(svg):
    """9-C/E: 전체 캔버스 배경 <rect> 색을 var(--fig-bg, #f7f4ec)로, font-family를 3종 표준 토큰으로 정규화한다."""
    if not isinstance(svg, str) or "<svg" not in svg:
        return svg
    vb_m = _SVG_VB_RE.search(svg)
    vw, vh = 0.0, 0.0
    if vb_m:
        parts = re.split(r"[\s,]+", vb_m.group(1).strip())
        if len(parts) == 4:
            try:
                vw, vh = float(parts[2]), float(parts[3])
            except ValueError:
                pass

    def _fix_bg_rect(m):
        tag = m.group(0)
        fm = re.search(r'''\bfill\s*=\s*["']([^"']+)["']''', tag, re.I)
        if not fm:
            return tag
        fill_val = fm.group(1).strip().lower()
        if fill_val not in _SVG_CANVAS_BG_FILLS:
            return tag
        wm = re.search(r'''\bwidth\s*=\s*["']([^"']+)["']''', tag, re.I)
        hm = re.search(r'''\bheight\s*=\s*["']([^"']+)["']''', tag, re.I)
        if not wm or not hm:
            return tag
        w_s, h_s = wm.group(1).strip(), hm.group(1).strip()
        is_full = (w_s == "100%" and h_s == "100%")
        if not is_full and vw > 0 and vh > 0:
            try:
                rw = float(re.sub(r"px$", "", w_s))
                rh = float(re.sub(r"px$", "", h_s))
                xm = re.search(r'''\bx\s*=\s*["']([^"']+)["']''', tag, re.I)
                ym = re.search(r'''\by\s*=\s*["']([^"']+)["']''', tag, re.I)
                rx = float(re.sub(r"px$", "", xm.group(1).strip())) if xm else 0.0
                ry = float(re.sub(r"px$", "", ym.group(1).strip())) if ym else 0.0
                if rx <= 4.0 and ry <= 4.0 and rw >= vw * 0.92 and rh >= vh * 0.92:
                    is_full = True
            except ValueError:
                pass
        if not is_full:
            return tag
        out_tag = tag[:fm.start()] + 'fill="var(--fig-bg, #f7f4ec)"' + tag[fm.end():]
        # 9-C: 전체 캔버스 배경 <rect>에 이중 테두리 stroke가 남아 있으면 제거한다
        out_tag = re.sub(r'''\s*\bstroke\s*=\s*["'][^"']+["']''', ' stroke="none"', out_tag, flags=re.I)
        return out_tag

    out = _SVG_RECT_RE.sub(_fix_bg_rect, svg)
    out = _SVG_FONT_ATTR_RE.sub(lambda m: m.group(1) + '"' + _norm_svg_font_token(m.group(3)) + '"', out)
    out = _SVG_FONT_CSS_RE.sub(lambda m: m.group(1) + _norm_svg_font_token(m.group(2)), out)
    return out


def label_figure_svg(svg, label):
    svg = normalize_svg_design_tokens(svg)
    m = _SVG_OPEN.match(svg.lstrip())
    if not m:
        return svg
    lead = svg[:len(svg) - len(svg.lstrip())]
    tag = m.group(0)
    end = len(tag) - (2 if tag.endswith("/>") else 1)
    add = ""
    if not re.search(r"\srole\s*=", tag):
        add += ' role="img"'
    if label and not re.search(r"\saria-label\s*=", tag):
        add += ' aria-label="' + _htmlmod.escape(label, quote=True) + '"'
    if not add:
        return svg
    return lead + tag[:end] + add + tag[end:] + svg.lstrip()[len(tag):]


def label_figure_svgs(node):
    """장 데이터 사본을 돌려준다 — `svg` 칸이 「<svg」 로 시작하는 사전마다 여는 태그에 role · aria-label."""
    if isinstance(node, dict):
        out = {k: label_figure_svgs(v) for k, v in node.items()}
        svg = node.get("svg")
        if isinstance(svg, str) and svg.lstrip().startswith("<svg"):
            out["svg"] = label_figure_svg(svg, _figure_label(node))
        return out
    if isinstance(node, list):
        return [label_figure_svgs(v) for v in node]
    return node


def chapter_source_hash(raw_hash, review_set, overlay, anchors, presolved, textbook_figures, source_path,
                        *, skip_basis=False):
    """장 파일과 함께 읽어 온 카드·교재풀이·도판 원본도 검사 대상으로 삼는다."""
    inputs = [raw_hash, review_set, overlay, anchors, presolved, textbook_figures]
    if not skip_basis:
        chapter_dir = os.path.dirname(source_path)
        if os.path.basename(chapter_dir) == "복습판":
            chapter_dir = os.path.dirname(chapter_dir)
        path = textbook_basis_path(source_path)
        if os.path.isfile(path) and table_data_path(os.path.basename(chapter_dir)).startswith(os.path.join(ROOT, "private")):
            with open(path, encoding="utf-8") as stream:
                inputs.append(json.load(stream))
    return _lint_input_key(inputs)


def chapter_body_hash(ch):
    """두 판의 목차·진도·선수 링크를 제외하고 학습 본문을 비교한다."""
    keys = ("theory", "practice", "problems", "reviewSet", "textbookProblems", "presolvedTextbook",
            "textbookFigures", "finalPrep", "assessments", "referenceVault", "stageAssets")
    return _lint_input_key({key: ch[key] for key in keys if key in ch})


_PREVIOUS_LEARNING = None
_CARRY_ALIASES = None


def _carry_aliases():
    global _CARRY_ALIASES
    if _CARRY_ALIASES is None:
        p = os.path.join(os.path.dirname(__file__), "learning_carry_aliases.json")
        if os.path.isfile(p):
            with open(p, encoding="utf8") as fp:
                _CARRY_ALIASES = (json.load(fp) or {}).get("chapters") or {}
        else:
            _CARRY_ALIASES = {}
    return _CARRY_ALIASES


def _carry_identical_items(chapter, *, semester_review=False):
    """Match the frozen edition by subject, chapter, item type, ID and exact public JSON.

    learning_previous.json contains only the previous build's revision IDs and
    sorted-JSON SHA-256 per gradable item. Verified pure-visual diagram redraws
    (exact prior→current hash pairs in learning_carry_aliases.json) also carry
    so learners do not lose progress on unchanged questions. No learner data enters the build.
    """
    global _PREVIOUS_LEARNING
    if _PREVIOUS_LEARNING is None:
        with open(os.path.join(os.path.dirname(__file__), "learning_previous.json"), encoding="utf8") as fp:
            _PREVIOUS_LEARNING = json.load(fp)["chapters"]
    ident = str(chapter.get("subject") or "") + ":ch" + str(chapter.get("chapterNumber")).zfill(2)
    prior = _PREVIOUS_LEARNING.get(ident)
    rev = chapter["learningRevision"]
    if semester_review:
        rev = hashlib.sha256(("semester-review:" + rev).encode()).hexdigest()[:20]
    if not prior or prior["rev"] == rev:
        return
    aliases = _carry_aliases().get(ident) or {}
    rows = [(group, obj["id"], obj) for group, entries in (
        ("p", chapter.get("practice")), ("q", chapter.get("problems")),
        ("tb", (chapter.get("presolvedTextbook") or {}).get("items")))
        for obj in entries or [] if obj.get("id")]
    # Practice and general questions share probMarks. Ambiguous IDs cannot migrate.
    from collections import Counter
    occurrences = Counter((g == "tb", ident) for g, ident, _ in rows)
    same = []
    for g, item_id, obj in rows:
        if occurrences[g == "tb", item_id] != 1:
            continue
        key = g + ":" + item_id
        raw = json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        cur_hash = hashlib.sha256(raw.encode()).hexdigest()
        prev_hash = prior["marks"].get(key)
        alias = aliases.get(key)
        if prev_hash == cur_hash or (
            isinstance(alias, dict) and prev_hash == alias.get("prior") and cur_hash == alias.get("current")
        ):
            same.append(key)
    if same:
        chapter["learningCarry"] = {"source": "edition:" + prior["rev"] + ":" + ident, "ids": same}


def render_chapter_html(template, subject, cfg, ch_path, chapter_nav, review_enabled, course_tree,
                        note_seen=None, *, ch_override=None, edition=None):
    edition = edition if edition is not None else os.environ.get("BUILD_EDITION")
    ed_path = os.path.join(os.path.dirname(ch_path), edition, os.path.basename(ch_path)) if edition else ""
    source_path = ed_path if ed_path and os.path.isfile(ed_path) else ch_path
    if ch_override is not None:
        ch = json.loads(json.dumps(ch_override, ensure_ascii=False))
    else:
        ch = json.load(open(source_path, encoding="utf-8"))
    source_hash = _lint_input_key(ch)
    ch = resolve_review_prerequisites(ch, ch_path)
    ch = _lint_or_reuse(ch, ch_path)
    ch = apply_exam_fold(ch, ch_path, edition)
    from .widgets import widget_issues, attach_widgets
    from .checks_content import is_strict_chapter
    w_issues = widget_issues(ch)
    if w_issues:
        if is_strict_chapter(ch_path, (), "widget_block"):
            raise ValueError(ch_path + ": " + " / ".join(w_issues))
        for why in w_issues:
            print("[warn] " + why)
    ch = attach_widgets(ch) if not w_issues else ch
    num = ch["chapterNumber"]
    title = ch["chapterTitle"]
    qlog = question_log_for_chapter(ch_path, num)
    if qlog:
        ch = dict(ch, questionLog=qlog)
    # 공개판은 검수 표시 옵션과 관계없이 별도 스크립트에서도 내부 이력을 뺀다.
    public_export = _open_public()
    review_enabled = review_enabled and not public_export
    ch = add_review_changes(ch, ch_path, review_enabled)
    note_block = review_note_gate(ch, ch_path)
    if note_block:
        raise ValueError(ch_path + ": " + note_block)
    review_set = review_set_from_map(ch_path)
    if review_set:
        from .checks_content import inline_math_issues, nested_frac_issues, plain_fraction_issues
        cards_json = json.dumps(review_set["cards"], ensure_ascii=False)
        rs_issues = inline_math_issues(review_set["cards"], "reviewSet.cards") + \
            plain_fraction_issues(review_set["cards"]) + \
            nested_frac_issues(review_set["cards"], "reviewSet.cards") + \
            (["reviewSet.cards: \\sqrt[n] 은 renderMath 가 못 그린다 — ( … )^{1/n} 로"] if "\\\\sqrt[" in cards_json else [])
        if rs_issues:
            raise ValueError(ch_path + ": 반복용 대응표 카드 " + str(len(rs_issues)) + "건 — " + "; ".join(rs_issues[:5]))
        ch = dict(ch, reviewSet=review_set)
    is_v26 = str(ch.get("schemaVersion") or "").strip() == "2.6"
    overlay = None if is_v26 else private_overlay(subject, ch_path, edition=edition)
    anchors = recipe_anchors(ch_path, edition) if overlay else None
    if overlay:
        ch = apply_private_overlay(ch, overlay, anchors, strict=True)
    # 같은 번호라도 판마다 지문과 표를 읽는 조건이 다를 수 있다. v2.6 공개판은 private 교재 기준 판을 차단한다.
    if not is_v26:
        ch = apply_textbook_basis(ch, subject, source_path)
    ch, media_used = chapter_videos(ch, subject, ch_path, edition=edition)
    presolved = presolved_textbook_for_chapter(ch_path, num, edition=edition, v2=is_v26)
    if presolved:
        ch = dict(ch, presolvedTextbook=presolved)
        if not is_v26 and _separate_textbook(ch_path, edition):
            ch = _edition_textbook_prompts(ch)
    tb_figs = None if is_v26 else textbook_problem_figures(subject, ch_path, edition=edition)
    source_hash = chapter_source_hash(source_hash, review_set, overlay, anchors, presolved, tb_figs, source_path,
                                      skip_basis=is_v26)
    from .textbook_figures import textbook_figure_issues
    figure_errors = [] if is_v26 else textbook_figure_issues(ROOT, subject, os.path.splitext(os.path.basename(ch_path))[0], tb_figs)
    if figure_errors:
        raise ValueError(ch_path + ": " + " / ".join(figure_errors))
    if tb_figs:
        ch = dict(ch, textbookFigures=tb_figs, track="private")
    base = None if is_v26 else (subject_base_textbook(source_path) or subject_base_textbook(ch_path))
    if base:
        ch = dict(ch, baseTextbook=base)
    final_prep = final_prep_for_chapter(ch, ch_path)
    if final_prep:
        ch = dict(ch, finalPrep=final_prep)
    pmap = prereq_map(subject, os.path.basename(ch_path)[:-5], os.path.dirname(os.path.dirname(ch_path)))
    if pmap:
        ch = dict(ch, prereqMap=pmap)
    ch = externalize_data_images(ch)
    ch = label_figure_svgs(ch)
    v2 = is_v26 or (os.environ.get("MAJOR_VIEWER_ENGINE") == "v2")
    if v2:
        ch = v2_compile(ch)
    import hashlib as _hashlib
    public = strip_author_only(ch, review_enabled=(False if (is_v26 or _open_public()) else review_enabled))
    if _open_public():
        public = strip_open_public(public)
    elif is_v26:
        public = strip_v26_public(public)
    if edition == "복습판":
        # 종강판에서 제외하는 검수 강조 표지는 본문 지문을 찍기 전에 정리한다.
        for section in public.get("theory", {}).get("sections", []):
            if isinstance(section.get("detailContent"), str) and section["detailContent"]:
                section["detailContent"] = re.sub(r"==(?=\S)([^=\n]+?)(?<=\S)==", r"\1", section["detailContent"])
            for dg in section.get("diagrams", []):
                if dg.get("anchorText"):
                    dg["anchorText"] = re.sub(r"==(?=\S)([^=\n]+?)(?<=\S)==", r"\1", dg["anchorText"])
        public = _mark_first_learn_sections(public, subject, ch_path, num)
    if _open_public():
        # 공개용 사유를 본문 지문 계산 전에 정한다. 수강 이력은 내보내지 않는다.
        for section in (public.get("theory") or {}).get("sections", []):
            reason = section.get("firstLearn")
            if isinstance(reason, str) and reason:
                section["firstLearn"] = "첫 학습 장" if reason.endswith("장") else "첫 학습 절"
    content = {k: public.get(k) for k in ("practice", "problems", "textbookProblems",
               "presolvedTextbook", "examMode", "finalPrep", "hiddenTabs")}
    from .radical import progress_content
    fingerprint = json.dumps(progress_content(content), sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    public = dict(public, learningRevision=_hashlib.sha256(fingerprint.encode()).hexdigest()[:20])
    if _open_public():
        _apply_public_holds(public, subject)
    if is_v26:
        _carry_identical_items(public, semester_review=edition == "복습판")
        # The tab survives a live reload even when an assessment or a first
        # choice has changed independently of the chapter learning key.
        def view_stamp(item):
            raw = json.dumps(item, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
            return _hashlib.sha256(raw.encode()).hexdigest()[:24]

        assessment = public.get("assessments") or {}
        revisions = {kind: {q["id"]: view_stamp(q) for q in (assessment.get(kind) or []) if q.get("id")}
                     for kind in ("ox", "bogi", "essay")}
        revisions.update(firstMove={}, worked={})
        for sec in (public.get("theory") or {}).get("sections") or []:
            if sec.get("id") and sec.get("firstMove"):
                revisions["firstMove"][sec["id"]] = view_stamp(sec["firstMove"])
            examples = sec.get("workedExamples")
            if not isinstance(examples, list):
                examples = [sec.get("workedExample")]
            for example in examples:
                if example and example.get("id"):
                    revisions["worked"][example["id"]] = view_stamp(example)
        public["viewRevisions"] = revisions
    from . import book_quality, lesson_contracts
    _lc_key = book_quality.source_key(source_path)
    if _lc_key:
        _lc_violations = lesson_contracts.issues(public, _lc_key, "출력")
        if _lc_violations:
            raise ValueError(" / ".join(_lc_violations))
    ch_json = json.dumps(public, ensure_ascii=False)
    if "</script" in ch_json.lower():
        raise ValueError(ch_path + ": data contains '</script' — cannot inject safely")

    use_template = assembled_template_v26() if is_v26 else template
    html, _assets = prepare_viewer(use_template)
    html = html.replace("{{PAGE_TITLE}}", subject + " " + str(num) + "장 · " + title)
    html = html.replace("{{SUBJECT}}", subject)
    html = html.replace("{{CH_NUM2}}", str(num).zfill(2))
    html = html.replace("{{CH_TITLE}}", title)
    html = html.replace("{{COVER_SUB}}", cfg.get("coverSub", ""))
    html = html.replace("{{STEAM_LINK}}", appendix_links(subject, cfg, num))
    nav_for_html = chapter_nav
    mine = [s for s in (course_tree or []) if s.get("name") == subject]
    if is_v26:
        def _clean_nav_titles(obj):
            if isinstance(obj, str):
                return obj.replace("강의노트 ", "단원 ").replace("강의노트", "단원")
            if isinstance(obj, list):
                return [_clean_nav_titles(x) for x in obj]
            if isinstance(obj, dict):
                return {k: (_clean_nav_titles(v) if k in ("title", "chapterTitle", "label") else _clean_nav_titles(v))
                        for k, v in obj.items()}
            return obj
        nav_for_html = _clean_nav_titles(chapter_nav)
        mine = _clean_nav_titles(mine)
    html = html.replace("{{CHAPTER_NAV_JSON}}", json.dumps(nav_for_html, ensure_ascii=False))
    html = html.replace("{{COURSE_TREE_JSON}}", json.dumps(mine, ensure_ascii=False))
    html = html.replace("{{SUBJECT_JSON}}", json.dumps(subject, ensure_ascii=False))
    html = html.replace("{{REVIEW_NOTE_SEEN_JSON}}",
                        json.dumps({} if public_export else dict(note_seen or {}), ensure_ascii=False))
    if not public_export and note_seen is not None:
        for key in note_keys(ch):
            note_seen[key] = note_seen.get(key, 0) + 1
    html = html.replace("{{VIEWER_CHANGES_JSON}}", json.dumps(
        viewer_changes_for(ch_path, viewer_rev(template)) if review_enabled else [],
        ensure_ascii=False))
    html = html.replace("{{CHAPTER_JSON}}", ch_json)
    stamp = '<meta name="chapter-content" content="' + source_hash + ':' + chapter_body_hash(public) + '">'
    # 뷰어 셸에서는 HTML5의 head 종료 태그를 생략한다.
    html, inserted = re.subn(r'<meta charset="utf-8">', lambda m: m[0] + "\n" + stamp, html, count=1)
    if not inserted:
        raise ValueError(ch_path + ": 뷰어 문자 인코딩 선언 누락")
    if v2:
        html = v2_inject_katex(html)

    if "{{" in html:
        raise ValueError(ch_path + ": unfilled template marker remains")
    if "${" in html:
        raise ValueError(ch_path + ": '${' found (template-literal corruption risk)")
    for c in BAD_CHARS:
        if c in html:
            raise ValueError(ch_path + ": control char " + hex(ord(c)) + " found")
    if not re.search(r"(?m)^var CH = ", html):
        raise ValueError(ch_path + ": reinjection marker broken (줄 첫머리 'var CH = ')")
    if ASSETS_HREF not in html:
        raise ValueError(ch_path + ": 뷰어 자산 참조가 없다 — 화면이 빈 채로 나간다")
    return (html if is_v26 else apply_theme(html)), num, media_used


def build_chapter(template, subject, cfg, ch_path, chapter_nav, review_enabled, course_tree,
                  note_seen=None, local_ports=None):
    rendered, num, media_used = render_chapter_html(
        template, subject, cfg, ch_path, chapter_nav, review_enabled, course_tree,
        note_seen=note_seen)
    out_dir = os.path.join(out_root(), "site", subject)
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "ch" + str(num).zfill(2) + ".html")
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(rendered)
    publish_media(subject, media_used, out_dir)

    mirror = cfg.get("mirrors", {}).get(num)
    if mirror:
        os.makedirs(os.path.dirname(mirror), exist_ok=True)
        with open(mirror, "w", encoding="utf-8", newline="\n") as f:
            f.write(rendered)
    return out_path, mirror

_TABLES_LABEL_CACHE = {}


def tables_label(subject):
    """물성표 화면의 이름 — 물만 싣는 표는 「수증기 표」, 다른 물질(냉매·공기)도 싣는 표는 「상태량 표」.

    재는 것: `data/<과목>/tables/steam.json` 에 `substances` 가 있는가(데이터가 정한다 — 과목 이름을 모른다).
    왜: 사용자(2026-09-20) 「이제 수증기 표만 하는거 아니잖아 적절한 이름으로 바꿀 필요가 있어보이고」.
    """
    if subject not in _TABLES_LABEL_CACHE:
        path = os.path.join(ROOT, "data", subject, "tables", "steam.json")
        try:
            with open(path, encoding="utf-8") as fh:
                many = bool(json.load(fh).get("substances"))
        except OSError:
            many = False
        _TABLES_LABEL_CACHE[subject] = "상태량 표" if many else "수증기 표"
    return _TABLES_LABEL_CACHE[subject]


# ── 부록 — 과목이 선언한 참조표 페이지 (신설 2026-09-24, 설계도 E18) ─────────────
#
# 사용자(전전 ch01 인박스 E18): *"어펜딕스 별도 뺄거는 다 빼줘 예를들면 열역학 테이블마냥 /
# 자주 뒤로 가서 봐야하는데 없으니까 불편하네"*. 판정(2026-09-24 *"1, 2는 그렇게 해"*):
# 틀은 전 과목, 내용은 과목 선언.
#
# ★ 선언 = `SUBJECT_CONFIG[과목]["appendices"] = [{id, title, file}]`. `file` 은 `data/<과목>/`
#   기준 경로이고 페이지는 `site/<과목>/<id>.html` 에 나온다. **링크와 페이지가 같은 목록을 본다** —
#   2026-07-28 에 링크만 게이트 밖이라 공학수학 화면에 수증기 표가 떴던 부류를 구조로 막는다.
# ★ 종류는 파일이 정한다: `steam.json` 이면 기존 물성표 뷰어(`build_tables_page`, 이름은
#   `tables_label` 이 데이터로 정하므로 `title` 을 안 적는다). `localTableChapters`는 해당 장에만
#   연결하는 교재별 로컬 물성표(공개 빌드에서 생성·링크하지 않는다). 그 밖은 범용 표
#   (`{sections:[{heading, note?, columns, rows}]}`, 칸은 글자 또는 `{"svg": …}`).
# 잠금 `test_checks.py::test_appendices_are_one_declaration`.

APPENDIX_TEMPLATE = _shared_or_local("site", "template", "appendix.template.html")
_APPENDIX_ID_RE = re.compile(r"^[a-z][a-z0-9-]*$")
_APPENDIX_PAGE_RE = re.compile(r"^lab/[a-z0-9-]+\.html$")   # 정적 페이지는 copy_lab_pages 가 옮기는 lab/ 안만


def appendices_of(cfg):
    """과목 설정의 부록 선언 목록(없으면 빈 목록). 형식이 틀리면 조용히 넘기지 않고 던진다."""
    items = list((cfg or {}).get("appendices") or [])
    seen = set()
    local_chapters = set()
    for it in items:
        aid = it.get("id", "")
        if not _APPENDIX_ID_RE.match(aid) or aid in seen:
            raise ValueError("appendices: id 가 비었거나 겹치거나 형식 밖이다: %r" % aid)
        seen.add(aid)
        if "localTableChapters" in it:
            chapters = it["localTableChapters"]
            if (not isinstance(chapters, list) or not chapters or
                    not all(type(n) is int and n >= 0 for n in chapters) or
                    len(set(chapters)) != len(chapters) or local_chapters.intersection(chapters) or
                    not re.fullmatch(r"tables/[a-z0-9-]+\.json", it.get("file", "")) or
                    is_steam_appendix(it)):
                raise ValueError("appendices[%s]: 로컬 물성표 파일 또는 대상 장 선언 오류" % aid)
            local_chapters.update(chapters)
        if it.get("page"):
            # 정적 페이지(회로 랩 등) — `data/<과목>/` 기준 경로, 빌드가 만들지 않고 그 자리로 건다
            # (사용자 2026-09-28 「전전실 랩을 상태량 표마냥 별도 아이콘」 SYS-20260928-EE-LAB-ICON)
            if it.get("file") or not it.get("title") or not _APPENDIX_PAGE_RE.match(it["page"]):
                raise ValueError("appendices[%s]: page 는 title 과 함께, file 없이, lab/<이름>.html 꼴로" % aid)
            continue
        if not it.get("file"):
            raise ValueError("appendices[%s]: file 이 없다" % aid)
        if not is_steam_appendix(it) and not it.get("title"):
            raise ValueError("appendices[%s]: 범용 표는 title 이 있어야 한다" % aid)
    if _public_tables():
        return [it for it in items if not it.get("localTableChapters")]
    return items


def is_steam_appendix(item):
    return os.path.basename(item.get("file", "")) == "steam.json"


def appendix_title(subject, item):
    return tables_label(subject) if is_steam_appendix(item) else item["title"]


def appendix_links(subject, cfg, chapter=None):
    """이 장에서 사용한 물성표만 연결한다. 로컬 표가 없는 공개판에 다른 판의 표를 대신 달지 않는다."""
    items = appendices_of(cfg)
    specialized = any(chapter in it.get("localTableChapters", []) for it in (cfg or {}).get("appendices", []))
    return "".join(
        '<a class="steam-table-link" href="' + (it.get("page") or it["id"] + ".html") + '" target="_blank"'
        ' rel="noopener">' + _htmlmod.escape(appendix_title(subject, it), quote=False) + '</a>'
        for it in items
        if not (specialized and is_steam_appendix(it))
        and ("localTableChapters" not in it or chapter in it["localTableChapters"]))


def render_appendix_body(data):
    """범용 부록 JSON → 본문 HTML. 순수 함수 — 테스트가 직접 부른다.

    글자 칸은 이스케이프한다. `{"svg": …}` 칸만 그대로 싣는다(생성기 산출물 — 손으로 쓰지 않는다).
    """
    out = []
    for sec in data.get("sections") or []:
        cols = sec.get("columns") or []
        out.append('<section class="appx-section">')
        out.append("<h2>" + _htmlmod.escape(sec.get("heading", ""), quote=False) + "</h2>")
        if sec.get("note"):
            out.append('<p class="appx-note">' + _htmlmod.escape(sec["note"], quote=False) + "</p>")
        out.append('<div class="appx-wrap"><table><thead><tr>')
        out.extend("<th>" + _htmlmod.escape(c, quote=False) + "</th>" for c in cols)
        out.append("</tr></thead><tbody>")
        for row in sec.get("rows") or []:
            if len(row) != len(cols):
                raise ValueError("부록 표 %r: 칸 수 %d ≠ 머리 %d — %r"
                                 % (sec.get("heading"), len(row), len(cols), row))
            out.append("<tr>")
            for cell in row:
                if isinstance(cell, dict):
                    if not str(cell.get("svg", "")).lstrip().startswith("<svg"):
                        raise ValueError("부록 표 %r: 사전 칸은 {\"svg\": \"<svg…\"} 만 된다"
                                         % sec.get("heading"))
                    out.append('<td class="appx-sym">' + cell["svg"] + "</td>")
                else:
                    out.append("<td>" + _htmlmod.escape(str(cell), quote=False) + "</td>")
            out.append("</tr>")
        out.append("</tbody></table></div></section>")
    if not out:
        raise ValueError("부록 JSON 에 sections 가 없다")
    return "\n".join(out)


def build_appendix_page(subject, item):
    """선언 하나 → `site/<과목>/<id>.html`. 물성표는 기존 뷰어로 보낸다."""
    if item.get("localTableChapters"):
        return build_tables_page(subject, page_id=item["id"], local_table=item)
    if is_steam_appendix(item):
        return build_tables_page(subject, page_id=item["id"])
    src = os.path.join(ROOT, "data", subject, item["file"])
    with open(src, encoding="utf-8") as fh:
        data = json.load(fh)
    body = render_appendix_body(data)
    template = open(APPENDIX_TEMPLATE, encoding="utf-8").read()
    html = (strip_dev_comments(template)
            .replace("{{SUBJECT}}", _htmlmod.escape(subject, quote=False))
            .replace("{{TITLE}}", _htmlmod.escape(item["title"], quote=False))
            .replace("{{SOURCE}}", _htmlmod.escape(data.get("source", ""), quote=False))
            .replace("{{BODY}}", body))
    if "{{" in html:
        raise ValueError(APPENDIX_TEMPLATE + ": unfilled template marker remains")
    for c in BAD_CHARS:
        if c in html:
            raise ValueError(src + ": control char " + hex(ord(c)) + " found")
    out_path = os.path.join(out_root(), "site", subject, item["id"] + ".html")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(apply_theme(html))
    return out_path


PRIVATE_TRACK_MARK = '"track": "private"'


def _public_tables():
    return os.environ.get("SITE_TRACK", "").strip().lower() == "public"


def table_data_path(subject, rel=os.path.join("tables", "steam.json")):
    """기본 상태량표 경로. 공개판과 `index.json`의 `tableSource: data`는 항상 과목 계산 표를 쓴다.

    기본(auto)은 기존처럼 로컬 교재표가 있으면 그 표와 그에 맞춘 문항을 함께 쓴다.
    과목의 기준 교재가 바뀌어도 이전 표의 파일 존재만으로 문항을 다시 덮어쓰지 않는다.

    못 보는 것: 로컬 전용 판의 내용(교재 기준 값이 맞는지는 `import_textbook_tables.py` 의 몫).
    배포는 `deploy_all` 이 `SITE_TRACK=public` 으로 빌드하고 묶음에서 `PRIVATE_TRACK_MARK` 를 다시 찾는다.
    """
    private = os.path.join(ROOT, "private", subject, rel)
    folder = os.path.join(ROOT, "data", subject)
    if not _public_tables() and os.path.isfile(private):
        index = os.path.join(folder, "index.json")
        if os.path.isfile(index):
            with open(index, encoding="utf-8") as fh:
                source = json.load(fh).get("tableSource", "auto")
            if source not in ("auto", "data"):
                raise ValueError(index + ": tableSource는 auto 또는 data")
            if source == "data":
                return os.path.join(folder, rel)
        return private
    return os.path.join(folder, rel)


def _separate_textbook(ch_path, edition=None):
    """다른 주교재를 쓰는 판은 같은 장·문항 번호라도 원래 판의 지문·그림·풀이를 물려받지 않는다."""
    edition = edition if edition is not None else os.environ.get("BUILD_EDITION")
    if not edition:
        return None
    path = os.path.join(os.path.dirname(ch_path), edition, os.path.basename(ch_path))
    book = subject_base_textbook(path)
    if book and book != subject_base_textbook(ch_path):
        return edition
    return None


def _edition_textbook_prompts(ch):
    """해당 판의 교재풀이에 있는 지문만 연결한다. 번호 묶음은 같은 절의 모든 항목을 찾았을 때만 쓴다."""
    tb = ch.get("textbookProblems") or {}
    if not tb.get("items") or os.environ.get("SITE_TRACK", "").strip().lower() == "public":
        return ch
    given = {it["id"]: it["given"] for it in ch["presolvedTextbook"]["items"]
             if it.get("id") and isinstance(it.get("given"), str) and it["given"].strip()}
    items = []
    for item in tb["items"]:
        match = re.fullmatch(r"(\d+(?:\.\d+)+)\s+(?:Exercises\s+)?(#\d+(?:\s*·\s*#\d+)*)", item.get("ref") or "")
        if match and not item.get("prompts"):
            section, group = match.groups()
            prompts = {"#" + n: given.get(section + "-" + n) for n in re.findall(r"#(\d+)", group)}
            if all(prompts.values()):
                item = dict(item, prompts=prompts)
        items.append(item)
    return dict(ch, textbookProblems=dict(tb, items=items))


def _review_figure_routes(subject, ch_path, overlay):
    """같은 개념이 다른 장으로 옮겨간 판에는 레시피가 지정한 그림만 전달한다."""
    from pathlib import Path
    current = Path(ch_path).stem
    for path in Path(ch_path).parent.glob("ch[0-9][0-9].lecture-figures.recipe.json"):
        raw = path.read_text(encoding="utf-8")
        if '"reviewTarget"' not in raw:
            continue
        origin = path.name.split(".")[0]
        for entry in json.loads(raw)["figures"]:
            target = entry.get("reviewTarget")
            if not target or current not in (origin, target["chapter"]):
                continue
            dest = target["chapter"]
            if not re.fullmatch(r"ch\d{2}", dest) or not (path.parent / "복습판" / (dest + ".json")).is_file():
                raise ValueError(f"{entry['id']}: 복습판 덧그림 대상 장 오류")
            src = Path(ROOT) / "private" / subject / (origin + ".overlay.json")
            if not src.is_file():
                continue
            sections = json.loads(src.read_text(encoding="utf-8")).get("sections", {})
            matches = [d for group in sections.values() for d in group if d.get("id") == entry["id"]]
            if len(matches) != 1:
                raise ValueError(f"{entry['id']}: 옮길 덧그림 {len(matches)}건")
            overlay = overlay or {}
            groups = overlay.setdefault("sections", {})
            for sid, group in groups.items():
                groups[sid] = [d for d in group if d.get("id") != entry["id"]]
            if current == dest:
                groups.setdefault(target["section"], []).append(dict(matches[0], anchorText=target["anchorText"]))
    return overlay


def private_overlay(subject, ch_path, *, edition=None):
    """그 장의 덧그림(`private/<과목>/chNN.overlay.json`, 강의 · 교재 PDF 에서 잘라 낸 그림) — 없으면 None.

    배포판(`SITE_TRACK=public`)에도 덧그림 그림은 싣는다(사용자 2026-11-27 「제안대로」 — 배포판에서 강의 그림이 빠져
    본문이 「그림 (a)」만 가리키던 절이 332 중 203). 교재 지문(`textbookPrompts`)은 그림이 아니라 배포판에 안 싣는다.
    """
    if _open_public():
        return None
    stem = os.path.splitext(os.path.basename(ch_path))[0]
    path = os.path.join(ROOT, "private", subject, stem + ".overlay.json")
    # 교재 지문은 따로 둔다(`chNN.textbook-prompts.json` = {문항id: {"#1": 지문}}) — 덧그림 파일은
    #   import_lecture_figures.py --write 가 통째로 다시 써서 같은 파일에 두면 지문이 지워진다.
    separate = _separate_textbook(ch_path, edition)
    prompts_path = os.path.join(ROOT, "private", subject, separate or "", stem + ".textbook-prompts.json")
    public = os.environ.get("SITE_TRACK", "").strip().lower() == "public"
    overlay = None
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as fh:
            overlay = json.load(fh)
    if (edition or os.environ.get("BUILD_EDITION")) == "복습판":
        overlay = _review_figure_routes(subject, ch_path, overlay)
    if public:
        return {k: v for k, v in overlay.items() if k in ("sections", "hideDiagrams", "problemDiagrams")} if overlay else None
    if separate and overlay:
        overlay.pop("textbookPrompts", None)
    if os.path.isfile(prompts_path):
        with open(prompts_path, encoding="utf-8") as fh:
            overlay = dict(overlay or {}, textbookPrompts=json.load(fh))
    return overlay


def subject_base_textbook(ch_path):
    """그 과목 index.json 의 `baseTextbook`(주교재 원서 이름). 없으면 None."""
    path = os.path.join(os.path.dirname(ch_path), "index.json")
    try:
        with open(path, encoding="utf-8") as fh:
            return (json.load(fh).get("baseTextbook") or "").strip() or None
    except (OSError, ValueError):
        return None


def textbook_problem_figures(subject, ch_path, *, edition=None):
    """그 장의 교재 문제 그림(`private/<과목>/chNN.textbook-figures.json` = {"figures": {키: 그림}, "ids": {번호: 키}}).

    `import_textbook_problem_figures.py --write` 가 만든다. 없거나 `SITE_TRACK=public` 이면 None — 교재 그림은 깃 · 배포 밖이다.
    뷰어 `tbFigHtml` 이 교재풀이 카드와 교재 지문 자리표에 그린다.
    """
    if os.environ.get("SITE_TRACK", "").strip().lower() == "public":
        return None
    stem = os.path.splitext(os.path.basename(ch_path))[0]
    # 카드를 싣는 `presolved_textbook_for_chapter` 와 같은 대응을 따른다 — 사이트 장이 교재 장과 엇갈린 과목
    #   (`교재풀이/site-chapters.json` siteToBook)은 옮겨 온 교재 장의 그림 파일(chBB.*)도 읽는다. 안 그러면 카드는
    #   사이트 장에 오고 그림은 교재 장 파일에 남아 지문이 가리키는 그림이 안 붙는다(전기전자 site ch06 ← 교재 8장, 2026-11-27).
    separate = _separate_textbook(ch_path, edition) or ""
    folder = os.path.join(ROOT, "private", subject, separate)
    stems = [stem]
    m = re.search(r"(\d+)$", stem)
    if m:
        sol_dir = os.path.join(os.path.dirname(ch_path), separate, "교재풀이")
        stems += ["ch%02d" % b for b in site_chapter_books(sol_dir, m.group(1)) if "ch%02d" % b != stem]
    data = {"figures": {}, "ids": {}}
    for st in stems:
        path = os.path.join(folder, st + ".textbook-figures.json")
        if os.path.isfile(path):
            with open(path, encoding="utf-8") as fh:
                got = json.load(fh)
            for k, v in (got.get("figures") or {}).items():
                data["figures"].setdefault(k, v)
            for k, v in (got.get("ids") or {}).items():
                data["ids"].setdefault(k, v)
    # 다시 그린 그림(`chNN.textbook-figures-redraw.json` = {"figures": {문항번호: {"svg": …}}}) 이 잘라 낸 그림보다 먼저다 —
    #   보 · 축 · 하중도는 사이트 시각 문법으로 다시 그린다(사용자 2026-11-21 「보라던가 … 우리 식대로 svg」). 교재 구도를
    #   따르므로 깃 밖(private)에 둔다.
    for st in reversed(stems):
        redraw = os.path.join(folder, st + ".textbook-figures-redraw.json")
        if os.path.isfile(redraw):
            with open(redraw, encoding="utf-8") as fh:
                for pid, fig in (json.load(fh).get("figures") or {}).items():
                    if isinstance(fig, dict) and fig.get("svg"):
                        key = "redraw:" + pid
                        data["figures"][key] = {"svg": fig["svg"]}
                        data["ids"][pid] = key
    return data if data.get("ids") else None


def _edition_section_map(ch_path, edition=None):
    """`BUILD_EDITION` 설정 시 `<과목>/<판>/chNN.section-map.json` 을 읽는다(없으면 빈 사전)."""
    ed = edition if edition is not None else os.environ.get("BUILD_EDITION")
    if not ed:
        return {}
    stem = os.path.splitext(os.path.basename(ch_path))[0]
    path = os.path.join(os.path.dirname(ch_path), ed, stem + ".section-map.json")
    if not os.path.isfile(path):
        return {}
    try:
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def chapter_videos(ch, subject, ch_path, edition=None):
    """영상 루프 대장(`private/<과목>/media/media.json`)을 재고 이 장 항목을 절 삽화로 붙인다 — (새 장, 붙인 항목).

    대장 결함은 전 과목 기본 error 다(검사 정본 `checks_media` 독스트링). `SITE_TRACK=public` 이거나 Stage 3 v2.6 공개판 클린룸 장이면 대장을 안 본다.
    못 보는 것: 영상 내용이 본문과 맞는지.
    """
    from . import checks_media as cm
    if cm.is_public_track() or str(ch.get("schemaVersion") or "").strip() == "2.6":
        return ch, []
    items = cm.load_ledger(ROOT, subject)
    if not items:
        # 대장이 없어도 media/ 에 파일이 있으면 대장 밖 파일이다 — 대장을 안 만들고 파일만 꽂는 자리를 막는다
        stray = cm.ledger_issues([], cm.media_dir(ROOT, subject), {})
        if stray:
            raise ValueError(ch_path + ": 영상 대장 " + str(len(stray)) + "건 — " + "; ".join(stray[:8]))
        return ch, []
    stems = {str(it.get("chapter")) for it in items if isinstance(it, dict)}
    issues = cm.ledger_issues(items, cm.media_dir(ROOT, subject), cm.subject_chapters(ROOT, subject, stems))
    if issues:
        raise ValueError(ch_path + ": 영상 대장 " + str(len(issues)) + "건 — " + "; ".join(issues[:8]))
    stem = os.path.splitext(os.path.basename(ch_path))[0]
    sec_map = _edition_section_map(ch_path, edition)
    ch, used = cm.attach_videos(ch, items, stem, section_map=sec_map)
    # 비공개 기본 트랙에서는 자체 제작 여부와 무관하게 모든 영상 블록의 화면 출처 줄을 숨긴다(대장 media.json 메타 보존).
    #   SITE_TRACK=public 일 때만 외부 출처를 표기한다.
    if not cm.is_public_track():
        vid_ids = {it["id"] for it in used}
        if vid_ids:
            secs = [dict(s, diagrams=[dict(d, credit="", creditUrl="") if d.get("id") in vid_ids and d.get("video") else d
                                      for d in s.get("diagrams") or []]) if s.get("diagrams") else s
                    for s in ch["theory"]["sections"]]
            ch = dict(ch, theory=dict(ch["theory"], sections=secs))
    return ch, used


def publish_media(subject, used, out_dir):
    """붙인 영상 · 포스터를 `site/<과목>/media/` 로 복사한다(크기 · 수정 시각이 같으면 건너뛴다)."""
    if not used:
        return
    import shutil
    from . import checks_media as cm
    src_dir = cm.media_dir(ROOT, subject)
    dst_dir = os.path.join(out_dir, "media")
    os.makedirs(dst_dir, exist_ok=True)
    for it in used:
        for name in (it["file"], it["poster"]):
            src, dst = os.path.join(src_dir, name), os.path.join(dst_dir, name)
            if os.path.isfile(dst) and os.path.getsize(dst) == os.path.getsize(src) \
                    and int(os.path.getmtime(dst)) == int(os.path.getmtime(src)):
                continue
            shutil.copy2(src, dst)


def recipe_anchors(ch_path, edition=None):
    """그 장 레시피(`chNN.lecture-figures.recipe.json`, 깃 안)의 덧그림 id → anchorText.

    왜: 덧그림(`private/`, 깃 밖)은 레시피를 `import_lecture_figures.py --write` 로 다시 뽑을 때만
    앵커를 받는다. 레시피 앵커만 고치고 재추출을 안 하면 낡은 앵커가 어느 단락과도 안 맞아 그림이
    빠지는데 빌드는 통과한다 — 2026-11-19 두 번 났다(기공 20~22장 21장, 13장 관압연 1장).
    복습판에서 절·단락이 바뀐 경우 reviewAnchorText를 명시한다.
    """
    path = os.path.splitext(ch_path)[0] + ".lecture-figures.recipe.json"
    if not os.path.isfile(path):
        return {}
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    found = {}

    def walk(node):
        if isinstance(node, dict):
            if isinstance(node.get("id"), str) and isinstance(node.get("anchorText"), str):
                found[node["id"]] = (node.get("reviewAnchorText") if edition == "복습판" else None) or node["anchorText"]
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)
    walk(data)
    return found


def apply_private_overlay(ch, overlay, recipe_anchor=None, *, strict=False):
    """덧그림을 절의 삽화 목록 뒤에 붙인 새 장을 돌려준다 — 원본 장 JSON 과 lint, 변경점 비교는 덧그림을 모른다.

    빌드·검증은 strict로 활성 절의 앵커 유실을 차단한다. 단독 진단에서는 누락을 기록한다.
    못 보는 것: 덧그림 SVG 의 내용 — 삽화 검사를 타지 않는다(로컬 전용이라 `import_lecture_figures.py` 가 만든 그대로).
    붙인 장에는 `track: private` 표식이 실려 `deploy_all.private_leaks` 가 묶음에서 잡는다 — 배포판(`SITE_TRACK=public`)은
    그림만 붙이고 표식을 안 단다(2026-11-27 사용자 「제안대로」 · `private_overlay` 독스트링).
    """
    from .checks_content import resolve_anchor_text, split_paragraphs
    hide_ids = set(overlay.get("hideDiagrams") or [])
    extra = {k: list(v or []) for k, v in (overlay.get("sections") or {}).items()}
    # 판이 절을 옮긴 덧그림 — 덧그림 파일은 시험판 · 복습판이 하나를 같이 쓴다(private_overlay 는 장 번호만 본다).
    #   복습판이 단락을 다른 절로 옮기면(유체 복습판 ch07 「불완전 상사」 · 「자유 표면」 → sec-experimental-testing)
    #   가리킨 절에서 앵커가 안 맞아 그림이 조용히 빠졌다(2026-12-03 fa_fluids2 실측 3건). 가리킨 절에 없고 다른 절
    #   딱 하나에서만 맞으면 그 절로 옮긴다. 명확한 목적지를 못 찾으면 빌드를 막는다.
    by_id = {s.get("id"): s for s in ch["theory"]["sections"]}
    for sid in list(extra):
        stay = []
        for dg in extra[sid]:
            anchor = dg.get("anchorText")
            home = by_id.get(sid)
            fresh = (recipe_anchor or {}).get(dg.get("id"))
            if not anchor or (home is not None and any(resolve_anchor_text(split_paragraphs(home["content"]), a)[0] is not None
                                                       for a in (anchor, fresh) if a)):
                stay.append(dg)
                continue
            hits = [s["id"] for s in ch["theory"]["sections"] if s.get("id") != sid
                    and any(resolve_anchor_text(split_paragraphs(s["content"]), a)[0] is not None
                            for a in (fresh, anchor) if a)]
            if len(hits) == 1:
                extra.setdefault(hits[0], []).append(dg)
                print("  [덧그림 절 옮김] " + dg.get("id", "?") + ": " + str(sid) + " → " + hits[0])
            else:
                stay.append(dg)
        extra[sid] = stay
    if strict:
        orphans = [dg.get("id", "?") for sid, group in extra.items() if sid not in by_id for dg in group]
        if orphans:
            raise ValueError("덧그림 대상 절 없음 — " + ", ".join(orphans))
    sections = []
    for s in ch["theory"]["sections"]:
        orig = list(s.get("diagrams") or [])
        kept = [d for d in orig if d.get("id") not in hide_ids] if hide_ids else orig
        added = []
        for dg in extra.get(s.get("id")) or []:
            dg = dict(dg)
            if dg.get("anchorText"):
                paras = split_paragraphs(s["content"])
                idx, why = resolve_anchor_text(paras, dg["anchorText"])
                fresh = (recipe_anchor or {}).get(dg.get("id"))
                if idx is None and fresh and fresh != dg["anchorText"]:
                    # 낡은 덧그림 앵커 — 깃 안 레시피 앵커가 정본이다(recipe_anchors 독스트링).
                    idx, _ = resolve_anchor_text(paras, fresh)
                    if idx is not None:
                        dg["anchorText"] = fresh
                        print("  [덧그림 앵커 레시피로 대체] " + dg.get("id", "?"))
                if idx is None:
                    if strict:
                        raise ValueError("덧그림 앵커 불일치 " + dg.get("id", "?") + ": " + why)
                    print("  [덧그림 건너뜀] " + dg.get("id", "?") + ": " + why)
                    continue
                dg["afterParagraph"] = idx
            added.append(dg)
        if added or len(kept) != len(orig):
            sections.append(dict(s, diagrams=kept + added))
        else:
            sections.append(s)
    out = dict(ch, theory=dict(ch["theory"], sections=sections))
    # 문항 덧그림 — `problemDiagrams: {문항id: [그림]}` 을 그 문항 삽화 뒤에 붙인다(모의고사 그림 식별 문항이
    #   강의 PDF 그림을 그대로 보여 주게, 2026-11-29 사용자 「교수스타일 얘기하지 않았나」). 없는 문항 id 는 찍고 건너뛴다.
    prob_figs = overlay.get("problemDiagrams") or {}
    if prob_figs and ch.get("problems"):
        pids = {p.get("id") for p in ch["problems"]}
        for pid in sorted(set(prob_figs) - pids):
            print("  [문항 덧그림 건너뜀] " + pid + ": 그 id 의 문항이 없다")
        out["problems"] = [dict(p, diagrams=list(p.get("diagrams") or []) + [dict(d) for d in prob_figs[p["id"]]],
                                figureMode=p.get("figureMode") or "given")
                           if p.get("id") in prob_figs else p for p in ch["problems"]]
    if os.environ.get("SITE_TRACK", "").strip().lower() != "public":
        out["track"] = "private"
    # 교재 문항 지문 — `textbookPrompts: {문항id: {"#1": 지문, …}}`. 비공개판만 교재 지문을 싣는다
    #   (사용자 2026-11-20 「로컬이라니까 · 책 문제를 그대로 보여줘야지」). 없는 문항 id 는 건너뛰고 찍는다.
    prompts = overlay.get("textbookPrompts") or {}
    tb = ch.get("textbookProblems") or {}
    if prompts and tb.get("items"):
        ids = {it.get("id") for it in tb["items"]}
        for pid in sorted(set(prompts) - ids):
            print("  [교재 지문 건너뜀] " + pid + ": 그 id 의 교재 문항이 없다")
        out["textbookProblems"] = dict(tb, items=[dict(it, prompts=prompts[it["id"]]) if it.get("id") in prompts else it
                                                  for it in tb["items"]])
    return out


def object_hash(obj):
    """장 객체의 해시 — 교재 기준 판(`chNN.textbook-basis.json`)의 `baseHash` 와 견준다."""
    import hashlib
    return hashlib.sha1(json.dumps(obj, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()


def textbook_basis_path(ch_path):
    """그 장의 교재 기준 판 경로(`data/<과목>/chNN.textbook-basis.json`) — 있든 없든 돌려준다."""
    return os.path.splitext(ch_path)[0] + ".textbook-basis.json"


def objects_by_id(node, out=None):
    """장 JSON 안의 `id` 가 있는 사전을 id → 사전으로. 같은 id 가 둘이면 처음 것."""
    out = {} if out is None else out
    if isinstance(node, dict):
        if isinstance(node.get("id"), str):
            out.setdefault(node["id"], node)
        for v in node.values():
            objects_by_id(v, out)
    elif isinstance(node, list):
        for v in node:
            objects_by_id(v, out)
    return out


def apply_textbook_basis(ch, subject, ch_path):
    """교재 기준 표를 쓰는 빌드에서만 같은 id 객체를 교재 기준 판으로 갈아 끼운 새 장을 돌려준다.

    조건: `table_data_path(subject)` 가 `private/` 쪽일 때(= `SITE_TRACK=public` 이 아니고 로컬 전용 표가 있을 때)와
      판 파일이 있을 때. 그 밖에는 `ch` 를 그대로 돌려준다.
    재는 것: 판의 `baseHash` 가 지금 원본(장 JSON 파일에서 읽은 그 객체)의 해시와 같은가 — 다르면 그 객체는 원본을 두고
      한 줄 경고를 찍는다(공개 문항이 그 뒤 바뀌었다는 뜻, `textbook_basis.py status` 가 같은 것을 센다).
    갈아 끼우는 법: 판의 객체 통째. 단 빌드가 붙인 키(변경점 표식 등, 원본에 없던 키)는 남기고, 판과 원본이 같은 칸은
      빌드가 다듬은 값을 둔다 — 숫자가 바뀐 칸만 판의 것이 된다.
    하나라도 갈아 끼웠으면 `track: private` 표식을 실어 `deploy_all.private_leaks` 가 묶음에서 잡는다.
    못 보는 것: 판의 숫자가 교재 표와 맞는지(조회 도구 `table_lookup.py` 와 사람의 몫).
    """
    path = textbook_basis_path(ch_path)
    if not os.path.isfile(path) or not table_data_path(subject).startswith(os.path.join(ROOT, "private")):
        return ch
    with open(path, encoding="utf-8") as fh:
        basis = json.load(fh)
    with open(ch_path, encoding="utf-8") as fh:
        raw = objects_by_id(json.load(fh))
    swap = {}
    for oid, ent in (basis.get("items") or {}).items():
        if oid not in raw:
            print("  [교재 기준 판 건너뜀] %s: 원본 장에 이 id 가 없다" % oid)
        elif ent.get("baseHash") != object_hash(raw[oid]):
            print("  [교재 기준 판 건너뜀] %s: 원본이 판을 만든 뒤 바뀌었다(baseHash 불일치) — "
                  "python tools/textbook_basis.py diff 로 보고 다시 stamp" % oid)
        else:
            swap[oid] = ent["item"]
    if not swap:
        return ch

    def walk(node):
        if isinstance(node, list):
            return [walk(v) for v in node]
        if not isinstance(node, dict):
            return node
        if node.get("id") in swap:
            item, orig = swap[node["id"]], raw[node["id"]]
            out = {}
            for k, v in item.items():
                out[k] = node[k] if (k in orig and orig[k] == v and k in node) else v
            for k, v in node.items():
                if k not in orig:
                    out[k] = v
            return out
        return {k: walk(v) for k, v in node.items()}

    return dict(walk(ch), track="private")


# 중괄호 없는 TeX 인자(`\frac12`·`\frac1\sqrt3`·`\bar K`)를 중괄호로 감쌀 명령과 인자 수.
_BRACE_ARG_CMDS = {"frac": 2, "sqrt": 1, "bar": 1, "mathbf": 1, "mathrm": 1, "text": 1, "overline": 1,
                   "dot": 1, "ddot": 1, "vec": 1}
_DOUBLE_STRUCK = {"R": "ℝ", "C": "ℂ", "N": "ℕ", "Z": "ℤ", "Q": "ℚ"}
# `\mathcal{L}` 라플라스 변환 등 — 유니코드 필기체 대문자(없는 글자는 그대로 둔다).
_SCRIPT_CAPS = {"V": "𝒱", "L": "ℒ", "F": "ℱ", "H": "ℋ", "B": "ℬ", "E": "ℰ", "M": "ℳ", "R": "ℛ", "I": "ℐ"}


def _tex_arg(s, i):
    """s[i:] 에서 TeX 인자 하나를 읽어 (인자 본문, 다음 위치) — 중괄호 묶음 · 제어어(+그 인자) · 한 글자."""
    while i < len(s) and s[i] == " ":
        i += 1
    if i >= len(s):
        return None, i
    if s[i] == "{":
        d = 0
        for k in range(i, len(s)):
            d += {"{": 1, "}": -1}.get(s[k], 0)
            if d == 0:
                return s[i + 1:k], k + 1
        return None, i
    if s[i] == "\\":
        m = re.match(r"\\([A-Za-z]+)", s[i:])
        if not m:
            return s[i:i + 2], i + 2
        j = i + m.end()
        parts = [m.group(0)]
        for _ in range(_BRACE_ARG_CMDS.get(m.group(1), 0)):
            a, j = _tex_arg(s, j)
            if a is None:
                break
            parts.append("{" + a + "}")
        return "".join(parts), j
    if s[i] in "}^_&[":
        return None, i
    return s[i], i + 1


def _brace_tex_args(s):
    """`\\frac12` → `\\frac{1}{2}` 처럼 renderMath 가 요구하는 중괄호를 채운다(이미 있으면 그대로)."""
    out, i = [], 0
    for m in re.finditer(r"\\(" + "|".join(_BRACE_ARG_CMDS) + r")(?![A-Za-z])", s):
        if m.start() < i:
            continue
        out.append(s[i:m.end()])
        j = m.end()
        for _ in range(_BRACE_ARG_CMDS[m.group(1)]):
            a, j2 = _tex_arg(s, j)
            if a is None:
                break
            out.append("{" + _brace_tex_args(a) + "}")
            j = j2
        i = j
    out.append(s[i:])
    return "".join(out)


def _norm_presolved_str(s, *, v2=False):
    """교재풀이 문자열의 renderMath 미지원 LaTeX 를 뷰어가 그리는 꼴로 치환한다.

    교재풀이는 다른 세션이 KaTeX 꼴로 쓴 원고라 장 lint 를 안 거친다 — 2026-11-20 8장 실측에서 168 카드 중
    중괄호 없는 `\\tfrac12`·`\\sqrt3`, `\\langle`, `\\Big|`, `\\mathbb R`, `\\dots` 로 418 곳이 날것으로 찍혔다.
    못 보는 것: 여기 없는 새 명령 — 화면 실측(브라우저)으로만 드러난다.
    """
    if not isinstance(s, str):
        return s
    # V2 는 원고를 KaTeX 로 그대로 그린다 — 이 낮춤(`\$`→`$` · `\langle`→〈 등)은 옛 renderMath 몫이라 V2 에선 깨뜨린다
    #   (2026-11-26 v2 전수: `\text{ \$/kW h}` 가 `$` 로 바뀌어 KaTeX 오류 1건).
    if v2 or os.environ.get("MAJOR_VIEWER_ENGINE") == "v2":
        return s
    s = (s.replace("\\begin{pmatrix}", "\\begin{bmatrix}")
          .replace("\\end{pmatrix}", "\\end{bmatrix}")
          .replace("\\dfrac", "\\frac")
          .replace("\\tfrac", "\\frac"))
    s = re.sub(r"\\mathbb\s*(?:\{([RCNZQ])\}|([RCNZQ]))", lambda m: _DOUBLE_STRUCK[m.group(1) or m.group(2)], s)
    s = re.sub(r"\\[Bb]igg?[lr]?(?![A-Za-z])\s*", "", s)
    s = re.sub(r"\\langle(?![A-Za-z])\s*", "〈", s)
    s = re.sub(r"\s*\\rangle(?![A-Za-z])", "〉", s)
    s = re.sub(r"\\l?dots(?![A-Za-z])", "…", s)
    # 2026-11-20 출력 검사가 교재풀이를 훑게 되자 드러난 미지원 명령(전 과목 149건 중 대부분) — 글자 하나로 옮기거나 걷는다.
    s = re.sub(r"\\angle(?![A-Za-z])\s*", "∠", s)
    #   중괄호는 짝일 때만 먹는다 — `\dot{\mathcal V}` 의 닫는 괄호는 `\dot` 의 것이다(첫 판이 먹어 유체 7장 10곳이 깨졌다).
    s = re.sub(r"\\mathcal\s*(?:\{([A-Z])\}|([A-Z]))",
               lambda m: _SCRIPT_CAPS.get(m.group(1) or m.group(2), m.group(1) or m.group(2)), s)
    s = re.sub(r"\\displaystyle(?![A-Za-z])\s*", "", s)
    s = re.sub(r"\\(arg|gtrsim|lesssim)(?![A-Za-z])",
               lambda m: {"arg": "\\mathrm{arg}", "gtrsim": "≳", "lesssim": "≲"}[m.group(1)], s)
    s = s.replace("\\$", "$")
    s = re.sub(r"\\operatorname\s*\{([^{}]*)\}", r"\\mathrm{\1}", s)
    # `\cdot\mathrm{diag}` 의 껍데기를 벗기면 `\cdotdiag` 로 붙는다 — 제어어와 글꼴 명령 사이에 공백을 둔다.
    s = re.sub(r"(\\[A-Za-z]+)(?=\\(?:mathrm|text)\{)", r"\1 ", s)
    return _brace_tex_args(s)


_MAP_SEC = re.compile(r"\bsec-[A-Za-z0-9][A-Za-z0-9-]*")
_BOOK_SEC_OF_ID = re.compile(r"^(\d+(?:\.\d+)+)-")
# 교재 절 번호 — `§8.4`·`8.4`·Cengel 꼴 `§4-2`(하이픈은 § 가 붙을 때만: 맨 `4-2` 는 문항 번호와 못 가른다). 열쇠는 점 꼴로 통일.
_BOOK_SEC_REF = re.compile(r"§\s*(\d+)[.-](\d+)|(?<![\d.\-])(\d+)\.(\d+)(?![\d])")


def book_section_refs(text, chapter=None):
    """글에 든 교재 절 번호 ['8.4', …](적힌 순서, 겹침 없음). chapter 를 주면 그 장 번호인 것만."""
    out = []
    for m in _BOOK_SEC_REF.finditer(text or ""):
        a, b = (m.group(1), m.group(2)) if m.group(1) else (m.group(3), m.group(4))
        if chapter is not None and int(a) != int(chapter):
            continue
        key = "%d.%d" % (int(a), int(b))
        if key not in out:
            out.append(key)
    return out


def textbook_section_map(ch_path):
    """장 대조 지도 `chNN.textbook-map.md` 의 표와 이론 절 `sourceRef` 에서 {교재 절 번호: [우리 절 id…]} 를 읽는다.

    재는 것: ⑴ 첫 칸에 교재 절 번호(§8.4 · §11.1 후반·§11.2 · §1-3)가 든 표 줄의 **둘째 칸부터** 적힌 `sec-…` id 들
      (적힌 순서). 칸이 「〃」뿐이면 윗줄의 id 를 잇는다. ⑵ 지도에 없는 절은 이론 절(요약 제외)의 `sourceRef` 가
      인용한 그 장 교재 절 번호로 채운다(절 순서).
    왜 ⑴ 이 둘째 칸부터인가: 2026-11-20 전 과목 실측에서 교재풀이 3684문항 중 3068 이 절 흐름에 안 붙었다 — 지도의
      「우리 절」 칸이 마지막이 아닌 꼴(고체·응용고체 「조치」 칸)과 「〃」 를 못 읽었고, 「우리 절」 칸이 없는 지도
      (공수2 17장·동역학)는 sourceRef 말고는 대응이 없었다(사용자 「안에 접힌 10.1이랑 안접힌 10.47이 뭔차이지?」).
    못 보는 것: id 가 그 장에 실제로 있는지 — 뷰어가 이론 절 흐름 자리가 있는 절만 고른다.
    지도·sourceRef 가 없으면 빈 사전(교재 문제는 「이 장 전체」 블록으로 간다).
    """
    out = {}
    path = re.sub(r"\.json$", ".textbook-map.md", ch_path)
    if os.path.isfile(path):
        prev = []
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line.startswith("|"):
                    continue
                cells = [c.strip() for c in line.strip("|").split("|")]
                keys = book_section_refs(cells[0])
                if not keys or not re.match(r"^§?\s*\d", cells[0]):
                    continue
                secs = [s for c in cells[1:] for s in _MAP_SEC.findall(c)]
                if not secs and "〃" in cells[1:]:
                    secs = prev
                prev = secs
                for k in keys:
                    if secs and k not in out:
                        out[k] = list(dict.fromkeys(secs))
    m = re.search(r"ch(\d+)\.json$", ch_path)
    try:
        with open(ch_path, encoding="utf-8") as fh:
            ch = json.load(fh)
    except (OSError, ValueError):
        ch = {}
    from_ref = {}
    for s in ((ch.get("theory") or {}).get("sections") or []) if m else []:
        if s.get("chapterSummary") or not s.get("id"):
            continue
        for k in book_section_refs(str(s.get("sourceRef") or ""), int(m.group(1))):
            from_ref.setdefault(k, []).append(s["id"])
    for k, v in from_ref.items():
        out.setdefault(k, v)
    return out


FINAL_PREP_LEVELS = (6, 8)   # 눈금 6~8 — content.md 문제 설계 ⑵ 「기말 대비 = 기말 범위 장의 눈금 6~8」(사용자 2026-11-24)
_RANGE_NUM = re.compile(r"(\d+)(?:\.(\d+))?")


def final_range_from_title(title):
    """기말 모의고사 장 제목 끝 괄호 「(Ch.6–Ch.8)」 · 「(13.5–Ch.14)」 · 「(6, 8, 13, 14장)」 → [(장, 첫 절|None, 끝 절|None), …].

    재는 것: 괄호 안을 쉼표로 가르고 조각마다 숫자 둘(물결 · 줄표 사이)이면 범위, 하나면 그 장. 「13.5」 처럼 절이 붙은 쪽은
      그 장을 절 경계로 자른다(첫 장은 첫 절부터, 끝 장은 끝 절까지).
    왜 제목인가: 범위 선언은 SUBJECT.md 「시험범위(기계)」 줄이 정본이지만 과목 절반만 있고, 그 줄이 있으면
      `audit_convention_drift --check=exam-range-sync` 가 같은 꼬리를 장 제목에 강제한다 — 제목은 전 과목에 있는 같은 선언이다.
    못 보는 것: 숫자 없는 범위(「행렬, 푸리에 급수」) — 빈 목록이라 기말 대비 칸이 안 선다.
    """
    m = re.search(r"\(([^()]*)\)\s*$", str(title or ""))
    if not m:
        return []
    out = []
    for part in re.split(r"[,，·]", m.group(1)):
        nums = _RANGE_NUM.findall(part)
        if len(nums) >= 2 and re.search(r"[–~\-]", part):
            (a, asec), (b, bsec) = nums[0], nums[1]
            a, b = int(a), int(b)
            for n in range(a, b + 1):
                out.append((n, int(asec) if (n == a and asec) else None, int(bsec) if (n == b and bsec) else None))
        elif nums:
            out.append((int(nums[0][0]), None, None))
    return out


def _sections_outside(ch_path, chapter, first, last):
    """절이 잘린 장에서 범위 밖 우리 절 id — 그 장 교재 절 번호를 하나 이상 대고, 대는 번호가 전부 범위 밖인 절.

    다른 교재 · 다른 장 번호만 대는 절(응고 13장의 §9.8 변형 에너지 등)과 번호를 못 대는 절은 범위 안으로 둔다(빼면 기말 범위가 빈다).
    """
    per = {}
    for key, secs in textbook_section_map(ch_path).items():
        c, s = (int(x) for x in key.split("."))
        if c != chapter:
            continue
        inside = (first is None or s >= first) and (last is None or s <= last)
        for sid in secs:
            per.setdefault(sid, []).append(inside)
    return {sid for sid, flags in per.items() if not any(flags)}


def final_prep_for_chapter(ch, ch_path):
    """기말 모의고사 장(제목이 「기말」 로 시작)에 싣는 기말 대비 세트 — 범위 장들의 눈금 6~8 문항, 장 순 · 원래 순.

    재는 것: 제목 괄호 범위(final_range_from_title)의 장 JSON 을 날것으로 읽어 `level` 이 6~8 인 문항에 `fromChapter` 를 붙인다.
      섞기는 뷰어가 한다(고정 씨앗 + 「다시 섞기」). 문항이 하나도 없으면 None(칸이 안 선다 — 눈금을 아직 안 단 과목).
    못 보는 것: 그 장 빌드 때의 덧씌움(비공개판 지문 · 교재 근거) — 우리 문제(problems)는 그 층을 안 거친다.
    """
    title = str(ch.get("chapterTitle") or "")
    if not title.startswith("기말"):
        return None
    rng = final_range_from_title(title)
    folder = os.path.dirname(ch_path)
    lo, hi = FINAL_PREP_LEVELS
    probs = []
    for num, first, last in rng:
        if num >= 90:
            continue
        path = os.path.join(folder, "ch%02d.json" % num)
        if not os.path.isfile(path):
            continue
        with open(path, encoding="utf-8") as fh:
            src = json.load(fh)
        outside = _sections_outside(path, num, first, last) if (first or last) else set()
        src_secs = [
            s for s in ((src.get("theory") or {}).get("sections") or [])
            if isinstance(s, dict) and s.get("id") and not s.get("chapterSummary")
        ]
        src_sec_map = {
            s["id"]: {"num": i + 1, "title": s.get("heading") or s.get("title") or ""}
            for i, s in enumerate(src_secs)
        }
        for q in src.get("problems") or []:
            if not isinstance(q, dict) or not isinstance(q.get("level"), int) or not (lo <= q["level"] <= hi):
                continue
            if q.get("section") in outside:
                continue
            q2 = dict(q, fromChapter=num)
            cp = q.get("checkpoint")
            if isinstance(cp, dict) and isinstance(cp.get("sections"), list):
                q2["fromSectionTitles"] = {
                    sid: src_sec_map[sid] for sid in cp["sections"] if sid in src_sec_map
                }
            probs.append(q2)
    if not probs:
        return None
    label = re.search(r"\(([^()]*)\)\s*$", title)
    return {"range": label.group(1) if label else "", "problems": probs}


def site_chapter_books(sol_dir, num):
    """사이트 장 번호 → 그 장에 실을 교재풀이 장 번호 목록. 기본은 같은 번호 하나.

    과목이 `교재풀이/site-chapters.json` 의 `siteToBook`({"6": [8], "8": []})으로 바꿔 적으면 그대로 따른다 —
    사이트 장이 주차 주제라 교재 장 번호와 엇갈린 과목(사용자 2026-11-23 「그렇게 해」: 다이오드 문항이 연산증폭기
    자리에 붙던 것). 빈 목록이면 그 장에는 안 싣는다.
    못 보는 것: 옮긴 교재 장의 내용이 실제로 그 사이트 장과 맞는지 — 선언하는 과목 파일이 책임진다.
    """
    path = os.path.join(sol_dir, "site-chapters.json")
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as fh:
            m = (json.load(fh).get("siteToBook") or {})
        key = str(int(num))
        if key in m:
            return [int(x) for x in m[key]]
    return [int(num)]


def presolved_textbook_for_chapter(ch_path, num, edition=None, *, v2=False):
    """그 장의 교재풀이(`data/<과목>/교재풀이/sol-chNN.pK.json`)를 모아 돌려준다 — 배포판(`SITE_TRACK=public`)에도 싣는다.

    2026-12-01 배포판 차단을 걷었다: 사용자가 실제로 보는 것은 배포 사이트(태블릿)인데 지문 있는 교재풀이 카드가 로컬에만 실려
    배포판엔 지문 없는 옛 안내 카드(「17.2 Exercises #7」)가 남았다 — 사용자 「내가 볼 배포 사이트용인데 안실는다는게 말이돼?」.
    교재풀이 JSON 은 이미 깃에 있고 배포는 비공개(보호된 주소)라 규칙 3(로컬 자유) 범위다. 교재 그림 · private/ 지문은 그대로 로컬만.
    문항마다 `flowSections`(이론 절 흐름에 놓을 후보 절 id) — 문항 id 머리의 교재 절 번호(「8.4-17」 → 8.4)를
    `textbook_section_map` 으로 옮긴 것. 번호 꼴이 다르거나 지도에 없으면 안 붙는다(뷰어가 「이 장 전체」로).
    """
    if _open_public():
        return None
    base_sol_dir = os.path.join(os.path.dirname(ch_path), "교재풀이")
    edition = edition if edition is not None else os.environ.get("BUILD_EDITION")
    ed_sol_dir = os.path.join(os.path.dirname(ch_path), edition, "교재풀이") if edition else ""
    sol_dir = None
    files = []
    separate = _separate_textbook(ch_path, edition)
    for cand_dir in ([ed_sol_dir] if separate else [ed_sol_dir, base_sol_dir]):
        if not os.path.isdir(cand_dir):
            continue
        books_dir = cand_dir if separate or os.path.isfile(os.path.join(cand_dir, "site-chapters.json")) else base_sol_dir
        books = site_chapter_books(books_dir, num)
        cand_files = []
        for bi, bnum in enumerate(books):
            pat = re.compile(r"sol-ch0*%d(?:\.p([a-z]*)(\d+))?\.json" % bnum)
            for fn in os.listdir(cand_dir):
                m = pat.fullmatch(fn)
                if m:
                    suf = m.group(1) or ""
                    pnum = int(m.group(2)) if m.group(2) is not None else 0
                    cand_files.append((bi, 0 if not suf else 1, suf, pnum, fn))
        if cand_files:
            sol_dir = cand_dir
            files = cand_files
            break
    if not files or not sol_dir:
        return None
    files.sort()
    sec_map = textbook_section_map(ch_path)
    ed_smap = _edition_section_map(ch_path, edition)
    if ed_smap:
        sec_map = {k: list(dict.fromkeys(ed_smap.get(sid, sid) for sid in v)) for k, v in sec_map.items()}
    textbook = ""
    items = []
    seen = set()
    for _, _, _, _, fn in files:
        with open(os.path.join(sol_dir, fn), encoding="utf-8") as fh:
            doc = json.load(fh)
        if not textbook and doc.get("textbook"):
            textbook = doc["textbook"]
        for raw_p in doc.get("problems") or []:
            pid = raw_p.get("id")
            if pid is not None and pid in seen:
                continue
            if pid is not None:
                seen.add(pid)
            p = dict(raw_p)
            for k in ("given", "find", "answer", "method", "pitfall", "solution", "prepSteps"):
                v = p.get(k)
                if isinstance(v, str):
                    p[k] = _norm_presolved_str(v, v2=v2)
                elif isinstance(v, list):
                    p[k] = [_norm_presolved_str(x, v2=v2) for x in v]
            chk = p.get("check")
            if isinstance(chk, dict) and isinstance(chk.get("detail"), str):
                p["check"] = dict(chk, detail=_norm_presolved_str(chk["detail"], v2=v2))
            bm = _BOOK_SEC_OF_ID.match(str(pid or ""))
            if bm and bm.group(1) in sec_map:
                p["flowSections"] = sec_map[bm.group(1)]
            items.append(p)
    if not items:
        return None
    return {"textbook": textbook, "count": len(items), "items": items}


def build_tables_page(subject, page_id="tables", *, local_table=None):
    """과목별 물성표 페이지(site/<과목>/tables.html) 생성. `subject`는 `data/<과목>/` 폴더 이름.

    ★ **과목 이름을 하드코딩하지 않는다** (2026-09-03 결함 수정 — AGENTS 「공통 도구에 과목별
    사실을 박지 않는다」의 그 폴백 함정 그대로였다). 예전엔 `STEAM_TABLE_DATA`·출력 경로 둘 다
    "열역학"이 문자열로 박혀 있어, 다른 과목이 `steamTables: True`를 켜도 `data/열역학/…`를
    찾다가 FileNotFoundError로 죽었다 — 열역학이 아닌 워크트리에는 그 폴더 자체가 없다.
    호출자(`build_site.py`)가 `subjects_meta`에서 실제 과목 이름을 넘긴다.
    """
    public_table_data = os.path.join(ROOT, "data", subject, "tables", "steam.json")
    if local_table:
        if _public_tables():
            raise ValueError("로컬 교재표를 공개 빌드에 넣을 수 없다")
        steam_table_data = os.path.join(ROOT, "data", subject, local_table["file"])
        label = local_table["title"]
    else:
        steam_table_data = table_data_path(subject)
        label = tables_label(subject)
    with open(TABLES_TEMPLATE, encoding="utf-8") as fh:
        template = fh.read()
    with open(steam_table_data, encoding="utf-8") as fh:
        steam = json.load(fh)
    if local_table:
        steam["track"] = "private"  # deploy_all.private_leaks에서도 차단
    if _public_tables() and steam.get("track") == "private":
        raise ValueError("공개판 원본에 로컬 교재표가 포함되어 있다")
    if _open_public():
        if isinstance(steam.get("description"), str):
            steam["description"] = "수증기 상태량표 — IAPWS-95 상태식 직접 계산값(유효숫자 5자리)."
        if isinstance(steam.get("source"), str):
            steam["source"] = "IAPWS-95 / CoolProp 상태식 직접 계산값."
        for sub_name, sub_val in (steam.get("substances") or {}).items():
            if isinstance(sub_val, dict) and isinstance(sub_val.get("source"), str):
                if sub_name == "공기 (이상기체)":
                    sub_val["source"] = "이상기체 정압비열 상태식 적분 계산값 (v_r = 10·R·T/p_r)."
                elif sub_name == "기체 비열":
                    sub_val["source"] = "이상기체 극한 상태식 계산값 (c_v = c_p − R, k = c_p/c_v)."
                elif sub_name == "기체 상수 (M·R)":
                    sub_val["source"] = "보편기체상수 R_u = 8.31446 kJ/(kmol·K) 및 이상기체 극한(T = 300 K) CoolProp 상태식 계산값."
                else:
                    sub_val["source"] = "상태식 직접 계산값 (기준상태 ASHRAE: −40 °C 포화액 h = 0)."
    steam_json = json.dumps(steam, ensure_ascii=False)
    if "</script" in steam_json.lower():
        raise ValueError(steam_table_data + ": data contains '</script' — cannot inject safely")

    # ★ 튜토리얼 선언은 **표 데이터 옆**에 산다(`tutorial.json`) — 이 화면이 어느 과목의 것인지는
    #   `steam_table_data` 하나가 이미 정하고 있으므로 그 폴더를 따라간다. 파일이 없으면 `null`
    #   이고 튜토리얼은 **아무것도 안 만든다**(선언이 곧 opt-in — 없는 것은 실패가 아니다).
    tut_path = os.path.join(os.path.dirname(public_table_data), "tutorial.json")
    tut_json = "null"
    if os.path.isfile(tut_path):
        with open(tut_path, encoding="utf-8") as fh:
            tut_json = json.dumps(json.load(fh), ensure_ascii=False)
        if "</script" in tut_json.lower():
            raise ValueError(tut_path + ": data contains '</script' — cannot inject safely")

    # 압축성 선도 격자는 물질과 무관해 과목 사이 한 벌(`data/_공통표/`, `gen_compressibility.py`)이다 —
    #   표 페이지를 여는 과목은 전부 같은 격자를 받는다. 파일이 없으면 `null` 이고 그 탭이 안 뜬다.
    z_path = COMMON_COMPRESSIBILITY
    z_json = "null"
    if os.path.isfile(z_path):
        with open(z_path, encoding="utf-8") as fh:
            z_json = json.dumps(json.load(fh), ensure_ascii=False)

    # 습공기선도는 과목이 선언할 때만(`data/<과목>/tables/psychro.json` — 압력 · 출처 줄). 없으면 `null` 이고 탭이 안 뜬다.
    psy_path = os.path.join(os.path.dirname(public_table_data), "psychro.json")
    psy_json = "null"
    if os.path.isfile(psy_path):
        with open(psy_path, encoding="utf-8") as fh:
            psy_data = json.load(fh)
        if _open_public() and isinstance(psy_data, dict):
            psy_data["source"] = "습공기선도 — 1 atm 기준 Hyland-Wexler 포화증기압식과 단열 포화 온도 관계식 직접 계산값."
        psy_json = json.dumps(psy_data, ensure_ascii=False)
        if "</script" in psy_json.lower():
            raise ValueError(psy_path + ": data contains '</script' — cannot inject safely")

    html = (strip_dev_comments(include_parts(template))
            .replace("{{COMPRESS_JSON}}", z_json)
            .replace("{{PSYCHRO_JSON}}", psy_json)
            .replace("{{SUBJECT}}", subject)
            .replace("{{TABLES_LABEL}}", _htmlmod.escape(label, quote=False))
            .replace("{{STEAM_JSON}}", steam_json)
            .replace("{{TUTORIAL_JSON}}", tut_json))
    if "{{" in html:
        raise ValueError(TABLES_TEMPLATE + ": unfilled template marker remains")
    if "${" in html:
        raise ValueError(TABLES_TEMPLATE + ": '${' found (template-literal corruption risk)")
    for c in BAD_CHARS:
        if c in html:
            raise ValueError(TABLES_TEMPLATE + ": control char " + hex(ord(c)) + " found")
    if "var STEAM = " not in html:
        raise ValueError(TABLES_TEMPLATE + ": reinjection marker broken")

    out_path = os.path.join(out_root(), "site", subject, page_id + ".html")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(apply_theme(html))
    return out_path


LAB_DIRNAME = "lab"


def lab_pages(subject):
    """`data/<과목>/lab/*.html` — 손으로 쓴 실험 페이지의 원본 목록(정렬, 없으면 빈 목록).

    잰다: 그 폴더의 `.html` 만. 못 본다: 페이지가 참조하는 상대 경로가 실제로 있는지.
    """
    src_dir = os.path.join(ROOT, "data", subject, LAB_DIRNAME)
    if not os.path.isdir(src_dir):
        return []
    return sorted(os.path.join(src_dir, n) for n in os.listdir(src_dir) if n.endswith(".html"))


def copy_lab_pages(subject):
    """실험 페이지를 `site/<과목>/lab/` 로 복사한다. 원본은 `data/` 쪽 하나뿐이다(절대 규칙 1).

    돌려주는 것: 쓴 산출물 경로 목록. 문턱 없음 — 있는 만큼 복사한다.
    """
    pages = lab_pages(subject)
    if not pages:
        return []
    out_dir = os.path.join(out_root(), "site", subject, LAB_DIRNAME)
    os.makedirs(out_dir, exist_ok=True)
    written = []
    for src in pages:
        with open(src, encoding="utf-8") as fh:
            html = fh.read()
        out_path = os.path.join(out_dir, os.path.basename(src))
        with open(out_path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(apply_theme(html))
        written.append(out_path)
    return written


HOME_TEMPLATE = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<title>전공 정리 · 과목 선택</title>{{STUDY_THEME_HEAD}}
<style>
/* 글꼴은 챕터 화면과 **같은 한 벌**이다 — 경로만 다르다(이 파일은 site/ 바로 아래에 있다).
   왜 싣는지와 왜 이름이 다른지는 `site/fonts/README.md` 가 정본. */
@font-face{font-family:"Jeongri Sans"; font-weight:400; font-style:normal; font-display:swap;
  src:url("fonts/JeongriSans-Regular.woff2") format("woff2");}
@font-face{font-family:"Jeongri Sans"; font-weight:700; font-style:normal; font-display:swap;
  src:url("fonts/JeongriSans-Bold.woff2") format("woff2");}
@font-face{font-family:"Jeongri Serif"; font-weight:700; font-style:normal; font-display:swap;
  src:url("fonts/JeongriSerif-Bold.woff2") format("woff2");}
/* ★★★ 이 페이지의 팔레트·글꼴·크기 사다리는 **뷰어(`site/template/viewer.template.html`)의
   `:root` 가 정본이고 여기는 그 짝이다.** 값을 고칠 일이 생기면 두 곳을 함께 고친다.
   ★ 왜 이 주석이 필요한가 (2026-08-13): 챕터 화면이 「AI 냄새」 배치로 종이(회녹)·강조(청록)·
     모서리(3px)·글꼴(Pretendard/명조)·글자 사다리를 전부 바꾸는 동안, **이 페이지는 그중
     하나도 못 받고 크림 종이 + 구리 강조 + 14px 모서리로 남아 있었다.** 배치가 챕터만 돌았고
     아무도 이 화면을 열어 보지 않았기 때문이다 — 그런데 **방문자는 여기서 시작한다.**
     한쪽만 바뀌면 목록에서 챕터로 들어가는 순간 색이 갈려 «같은 자료»로 안 읽힌다.
   ★ 잠금 `test_checks.py::test_home_page_shares_the_viewer_palette` — 두 파일의 토큰을 대조한다.
     주석으로만 적으면 다음 배치가 또 한쪽만 고친다(이 결함이 정확히 그렇게 생겼다). */
:root{
  --page-bg:#f4f6fb; --paper:#ffffff; --paper-raised:#f8fafc; --ink:#17243d; --sub:#41526d;
  --blue:#2c4a66; --accent:#394cc2; --accent-soft:#eaeefe; --copper:#304caa; --copper-soft:#e9effe; --line:#dce3ef;
  --radius:13px; --shadow:0 4px 16px rgba(23,55,96,0.05);
  /* 글자 크기 사다리 — 뷰어와 같은 네 단(+표지). 근거는 그쪽 토큰 주석이 정본. */
  --fs-micro:11.5px; --fs-small:13px; --fs-body:15.5px; --fs-head:19px; --fs-cover-title:28px;
}
html:root[data-study-theme="dark"],html:root[data-theme="dark"]:not([data-study-theme="light"]){
  --page-bg:#111519; --accent:#afbfff; --accent-soft:#293863; --shadow:0 10px 30px rgba(0,0,0,0.38);
}
@media (prefers-color-scheme: dark){
  :root:not([data-study-theme="light"]){ --page-bg:#111519; --paper:#181e24; --paper-raised:#1e262e; --ink:#ece9e1; --sub:#a8b5c4;
    --blue:#8fb3d1; --accent:#afbfff; --accent-soft:#293863; --copper:#bbcbff; --copper-soft:#263456; --line:#2e3843; --shadow:0 10px 30px rgba(0,0,0,0.38); }
}
*{box-sizing:border-box;}
html{background:var(--page-bg);}
html[data-study-theme] body,body{margin:0; background-color:var(--page-bg); color:var(--ink);
  font-family:"Jeongri Sans","Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  font-size:var(--fs-body); line-height:1.65;}
.jr-topbar{position:sticky;top:0;z-index:40;background:var(--paper);border-bottom:1px solid var(--line);}
.jr-topbar-in{max-width:1240px;margin:0 auto;padding:0 20px;min-height:58px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.jr-brand{font-size:15.5px;font-weight:800;letter-spacing:-.02em;color:var(--ink);text-decoration:none;white-space:nowrap;}
.jr-nav{display:flex;align-items:stretch;gap:2px;margin:0 auto;}
.jr-nav a{display:inline-flex;align-items:center;padding:0 14px;min-height:58px;font-size:14.5px;font-weight:700;color:var(--sub);text-decoration:none;position:relative;white-space:nowrap;}
.jr-nav a:hover{color:var(--accent);background:var(--accent-soft);}
.jr-nav a.active{color:var(--accent);}
.jr-nav a.active::after{content:'';position:absolute;left:10px;right:10px;bottom:-1px;height:3px;border-radius:3px 3px 0 0;background:var(--accent);}
html[data-study-theme] #studyTheme.jr-theme-btn,.jr-theme-btn{border-radius:8px;padding:6px 11px;font:700 var(--fs-small)/1.2 inherit;background:var(--accent-soft);color:var(--accent);border:1px solid var(--line);cursor:pointer;white-space:nowrap;min-height:0;}
.jr-theme-btn:hover{border-color:var(--accent);}
.wrap{max-width:1120px; margin:0 auto; padding:28px 20px 80px;}
.home-head{margin-bottom:28px;}
.home-sub,.home-title{max-width:760px;}
.home-title{font-family:"Jeongri Sans","Pretendard","Malgun Gothic",sans-serif;
  font-size:var(--fs-cover-title); font-weight:800; letter-spacing:-.035em; margin:0 0 8px; line-height:1.28;}
.home-sub{color:var(--sub); font-size:var(--fs-small); margin:0;}
/* 면책 문구 — 개인 정리 자료임을 첫 화면에서 밝힌다 (사용자 요청 2026-07-28). */
.home-note{margin:14px 0 0; padding:11px 16px; border:1px solid var(--line); border-left:4px solid var(--accent);
  background:var(--paper); color:var(--sub); font-size:var(--fs-small); border-radius:var(--radius); box-shadow:var(--shadow);}
/* 학기 묶음 — 제목은 «어디를 볼지»를 줄이는 장치라 눈에 띄되 카드보다 조용해야 한다. */
.sem{margin:0 0 30px;}
.sem-title{display:flex; align-items:baseline; gap:10px; margin:0 0 14px;
  font-size:15px; font-weight:800; color:var(--ink);
  letter-spacing:-.01em; text-transform:none;}
.sem-title::after{content:""; flex:1; height:1px; background:var(--line);}
.sem-count{font-weight:600; font-size:var(--fs-micro); color:var(--sub);}
/* ★ `auto-fill`+`minmax` 라 폭이 좁으면 저절로 1열이 된다 — 모바일에 따로 규칙을 두지 않는다.
   카드는 펼침 없는 링크 하나라(2026-10-09) 같은 줄은 가장 높은 카드에 높이를 맞춘다 — 부제가 두 줄인 카드만
   126px 로 늘어 107px 카드와 들쭉날쭉했다(2층 QA 2026-11-23). */
.subject-grid{display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));
  gap:12px; align-items:stretch;}
.subject{background:var(--paper); border:1px solid var(--line);
  border-radius:var(--radius); box-shadow:var(--shadow); overflow:hidden; display:flex; flex-direction:column;}
.subject:hover{border-color:var(--accent);}
.subject > .sc-head{flex:1;}
.subject-grid:has(details[open]){align-items:start}
.subject,.chapter-link span{min-width:0;overflow-wrap:anywhere}
.chapter-list summary,.chapter-link,.exam-link{cursor:pointer;padding:10px 18px;border-top:1px solid var(--line);color:var(--accent);font-size:var(--fs-small);font-weight:700}
.chapter-link,.exam-link{display:flex;gap:12px;text-decoration:none}
.chapter-link b{flex:0 0 2ch;white-space:nowrap;font-variant-numeric:tabular-nums} .chapter-link span{color:var(--ink);font-weight:400}
.chapter-link:hover,.exam-link:hover,summary:hover{background:var(--accent-soft)}
.sc-head:focus-visible,.chapter-link:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:-3px}
.subject:has(details[open]){border-color:var(--accent)}
@media(max-width:720px){.jr-topbar-in{padding:8px 14px;min-height:0;gap:6px}.jr-nav{order:3;width:100%;margin:0;overflow-x:auto}.jr-nav a{min-height:40px;padding:0 10px;font-size:13.5px}.jr-theme-btn{margin-left:auto}}
@media(max-width:520px){.wrap{padding:20px 14px 44px}}
.sc-head{display:flex; align-items:center; gap:14px; padding:15px 18px; cursor:pointer;
  list-style:none; user-select:none;}
.sc-head::-webkit-details-marker{display:none;}
.sc-head:hover{background:var(--paper-raised);}
.sc-headtext{flex:1; min-width:0;}
.sc-name{display:block; font-family:"Jeongri Sans","Pretendard","Malgun Gothic",sans-serif;
  font-size:16.5px; font-weight:800; letter-spacing:-.02em; line-height:1.38;}
.sc-sub{display:block; color:var(--sub); font-size:var(--fs-micro); margin-top:4px;}
.sc-chev{flex:none; color:var(--accent); font-size:var(--fs-small); font-weight:700;}
/* 카드 = 링크 하나(2026-10-09 사용자 「과목 밑에 목차는 필요없을 것 같아」) — 장 목록 없이 마지막으로 본 장으로 간다. */
a.sc-head{text-decoration:none; color:var(--ink);}
.sc-head.disabled{opacity:.5; cursor:default;}
.sc-head.disabled:hover{background:none;}
/* 완료율 — 분모는 빌드가 data-totals 로 박고 분자는 뷰어가 남긴 localStorage 에서 아래 스크립트가 채운다. */
.sc-meta{display:flex; align-items:center; gap:8px; margin-top:10px; font-size:var(--fs-micro); color:var(--sub);}
.sc-bar{flex:1; max-width:140px; height:5px; background:var(--line); border-radius:999px; overflow:hidden;}
.sc-bar i{display:block; height:100%; width:0; background:var(--accent);}
.sc-resume{color:var(--accent); font-weight:700;}
/* 카드 밑 줄(장 목록 · LAB 줄)은 없다 — 2026-10-09 장 목록, 2026-11-20 LAB 줄(사용자 「목차 느낌으로 밑에 달지 말라니까」). */
/* 아직 볼 변경점 수(2026-10-07) — 테두리만 쓴다. */
.sc-review{flex:none; font-family:"Jeongri Sans","Pretendard","Malgun Gothic",sans-serif;
  font-size:var(--fs-micro); font-weight:700; color:var(--accent); background:var(--accent-soft); border:1px solid var(--line);
  padding:1px 8px; border-radius:100px; white-space:nowrap;}
.sc-review{margin-left:8px; vertical-align:middle;}
.home-sr{margin:12px 0 0; font-size:var(--fs-small); color:var(--sub);}
.home-sr a{color:var(--accent); font-weight:700; text-decoration:none; border-bottom:1px solid var(--line);}
.home-sr a:hover{border-bottom-color:var(--accent);}
.home-foot{color:var(--sub); font-size:var(--fs-micro); text-align:center; margin-top:36px;}
.home-guide{margin:14px 0 0; padding:12px 16px; border:1px solid var(--line);
  background:var(--paper); color:var(--ink); font-size:var(--fs-small); border-radius:var(--radius); box-shadow:var(--shadow);}
.home-guide-btn{width:100%; display:flex; align-items:center; justify-content:space-between; gap:8px;
  padding:0; border:0; background:none; font:inherit; font-weight:700; color:var(--accent);
  cursor:pointer; text-align:left;}
.home-guide-btn::after{content:"▸"; color:var(--sub); font-size:var(--fs-small);}
.home-guide-btn[aria-expanded="true"]::after{content:"▾";}
.home-guide-list{margin:8px 0 0; padding-left:18px; color:var(--sub); line-height:1.65;}
</style>
</head>
<body>
<div class="jr-topbar"><div class="jr-topbar-in">
  <a class="jr-brand" href="index.html">전공 정리</a>
  <nav class="jr-nav" aria-label="주요 화면"><a href="index.html">통합 목차</a><a href="복습대시보드.html">겨울방학 복습 대시보드</a><a href="sr.html">약점 복습</a><a class="active" href="시험판.html">시험판 · 기출과 진도</a><a href="3d-atlas.html">3D 원리 도감</a></nav>
  <button type="button" class="jr-theme-btn" id="studyTheme" aria-label="화면 테마 전환">다크 모드</button>
</div></div>
<div class="wrap">
<header class="home-head">
<h1 class="home-title">시험판 · 기출과 진도</h1>
<p class="home-sub">과목을 눌러 이어 보거나 목차에서 원하는 장을 바로 열어 보세요.</p>
<p class="home-note">개인 학습 정리용입니다. 교재·수업 내용과 다르거나 틀린 곳이 있을 수 있습니다.</p>
<p class="home-sr"><a href="sr.html">약점 복습</a> — 자가 채점 O · △ · X 로 틀린 문제를 날짜에 맞춰 다시 꺼냅니다.</p>
<div class="home-guide" id="homeGuide">
<button class="home-guide-btn" id="homeGuideToggle" type="button" aria-expanded="false" aria-controls="homeGuideBody">처음 보는 분을 위한 학습 안내</button>
<div id="homeGuideBody" hidden>
<ol class="home-guide-list">
<li><b>학습 순서:</b> 개념을 처음 배울 때는 이론과 예제부터, 복습할 때는 문제를 먼저 풀고 막힌 부분의 이론으로 돌아갑니다. 장마다 제공하는 탭이 다릅니다.</li>
<li><b>빈칸과 자가채점:</b> 예제 · 연습의 풀이 빈칸을 직접 채우며 식 전개 흐름을 익히고, 응용 탭에서는 스스로 푼 뒤 자가채점으로 완료율을 기록합니다.</li>
<li><b>기록 저장:</b> 학습 진행률과 빈칸 기록은 이 브라우저(<code>localStorage</code>)에만 저장됩니다. 파일로 열면 화면 간 기록이 공유되지 않을 수 있습니다. 문항 구성이 바뀌면 해당 장의 진도를 새로 기록하며 이전 기록은 자동으로 옮기지 않습니다.</li>
</ol>
</div>
</div>
</header>
{{CARDS}}
<p class="home-foot">전공 학습 자료 뷰어</p>
</div>
<script>
// ★★ **로컬에서는 과목마다 포트가 다르다 — 주소를 런타임에 고른다** (2026-08-15).
//   사용자: *"수정 전꺼엔 누르면 다 하이퍼링크 이동 잘 됐잖아 로컬호스트만 교체해서"* ·
//   *"로컬이여도 과목 전부 나왔음 좋겠는데"*.
//   ★ **빌드 시점에 박지 않는 이유:** 같은 `index.html` 이 로컬(포트별)과 배포 번들(한 사이트)
//     양쪽에서 맞아야 한다. 빌드가 절대 주소를 박으면 배포본이 로컬을 가리키게 된다.
//   ★ 예전에는 이 판정이 **장마다**(300장) 실렸다. 사이드바를 «이 과목만» 으로 좁히면서
//     그 자리는 사라졌고, 지금 남은 소비자는 **이 홈 한 장**뿐이다.
// 이어 보기·완료율 — 뷰어 saveSubjectProgress 가 남긴 {<과목>: {last, done:{NN:수}}} 를 읽는다.
// 장마다 분자를 분모(data-totals)로 자른다: 장 데이터에서 문항이 빠지면 저장된 수가 더 클 수 있다.
// 못 보는 것: 다른 기기·브라우저에서 푼 것(저장소가 그 브라우저 것뿐이다).
(function(){
  var all = {};
  try { all = JSON.parse(localStorage.getItem('jeongri:progress:v2') || '{}') || {}; } catch(e) {}
  var previous = {};
  try { previous = JSON.parse(localStorage.getItem('jeongri:progress:v1') || '{}') || {}; } catch(e) {}
  var cards = document.querySelectorAll('.subject[data-subject]');
  for(var i=0;i<cards.length;i++){
    var card = cards[i], name = card.getAttribute('data-subject');
    var s = (all[name] && typeof all[name] === 'object') ? all[name] : {};
    var doneBy = (s.done && typeof s.done === 'object') ? s.done : {};
    var totals = {};
    try { totals = JSON.parse(card.getAttribute('data-totals') || '{}') || {}; } catch(e) {}
    var prior = previous[name] || {};
    var earlier = prior.done || {};
    var revisions = JSON.parse(card.dataset.revisions || '{}');
    var total = 0, done = 0;
    for(var k in totals){
      total += totals[k];
      var count = revisions[k] ? doneBy[k + ':' + revisions[k]] : earlier[k];
      done += Math.min(totals[k], Number(count) || 0);
    }
    // 하나라도 끝냈으면 0% 로 안 보인다 — 1/263 은 반올림하면 0 이라 «한 장도 안 한 것» 처럼 읽혔다(2층 QA 2026-11-23).
    //   0.5% 미만은 「1% 미만」, 막대는 최소 1% 폭.
    var raw = total ? done * 100 / total : 0, pct = Math.round(raw);
    var pctText = (done > 0 && pct < 1) ? '1% 미만' : pct + '%';
    var bar = card.querySelector('.sc-bar i'), lab = card.querySelector('.sc-pct');
    if(bar) bar.style.width = (done > 0 ? Math.max(1, raw) : 0) + '%';
    if(lab) lab.textContent = '완료 ' + pctText + ' (' + done + '/' + total + ')';
    // 판별 문항 ID를 추정하지 않고, 이전 기록은 별도로 열람하게 한다.
    var old = Object.keys(earlier).filter(function(k){return revisions[k] && Number(earlier[k])>0;});
    if(old.length){
      var history = document.createElement('details');
      history.className='chapter-list';
      var summary = document.createElement('summary');
      summary.textContent='이전 진도 · '+old.length+'개 장';
      history.appendChild(summary);
      old.sort().forEach(function(k){
        var item=document.createElement('span');
        item.className='chapter-link';
        item.textContent=Number(k)+'장 · 완료 '+Number(earlier[k])+'개';
        history.appendChild(item);
      });
      card.appendChild(history);
    }
    var head = card.querySelector('a.sc-head');
    var m = /^ch([0-9]+)[.]html$/.exec(s.last || '');
    if(head && m && Object.prototype.hasOwnProperty.call(totals, m[1])){
      head.setAttribute('href', encodeURIComponent(name) + '/' + s.last);
      var r = card.querySelector('.sc-resume');
      if(r) r.textContent = Number(m[1]) + '장 이어 보기';
    }
  }
})();
(function(){
  var tog = document.getElementById('homeGuideToggle');
  var body = document.getElementById('homeGuideBody');
  if(tog && body){
    tog.addEventListener('click', function(){
      var open = body.hidden;
      body.hidden = !open;
      tog.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
})();
</script>
</body>
</html>"""


def checkable_count(chapter):
    """홈 완료율의 분모 — 그 장에서 「다 풀었다」를 표시할 수 있는 문항 수.

    재는 것: 예제(`practice` 중 difficulty basic) + 연습(나머지 practice) + 문제(`problems`) + 교재 문제(`textbookProblems.items`),
    id 있는 것만. 숨긴 탭(`hiddenTabs`)은 빼고, 시험 모드 장의 문제도 뺀다(그 화면엔 자가 채점이 없다).
    뷰어 `chapterDoneCount` 와 같은 규칙이어야 한다 — 한쪽만 바꾸면 100% 가 안 되거나 넘는다.
    못 보는 것: 진도 자(범위 밖 절)는 반영하지 않는다 — 진도는 브라우저마다 다른 런타임 설정이다.
    """
    hidden = set(chapter.get("hiddenTabs") or [])
    n = 0
    if "example" not in hidden:
        n += sum(1 for p in chapter.get("practice") or []
                 if p.get("difficulty") == "basic" and p.get("id"))
    if "practice" not in hidden:      # 연습(빈칸 풀이) — 예제가 아닌 나머지 practice(2026-10-10 「빈칸 풀이도」)
        n += sum(1 for p in chapter.get("practice") or []
                 if p.get("difficulty") != "basic" and p.get("id"))
    if "problems" not in hidden and not chapter.get("examMode"):
        n += sum(1 for q in chapter.get("problems") or [] if q.get("id"))
    if "textbook" not in hidden:
        solved = (chapter.get("presolvedTextbook") or {}).get("items") or []
        if not any(item.get("core") is True for item in solved):
            ids = {str(item.get("id") or "").strip() for item in solved}
            for item in (chapter.get("textbookProblems") or {}).get("items") or []:
                refs = {v.strip() for v in re.sub(r"\([^()]*\)", "", str(item.get("ref") or "")).split("·") if v.strip()}
                if item.get("id") and not (refs and refs <= ids):
                    n += 1
    return n


def build_home(subjects, ports=None, *, filename="index.html"):
    """과목 랜딩 페이지(site/index.html) 생성 — 빌드된 챕터만 링크, 나머지는 회색 표시.

    subjects: [{"name": 과목명, "coverSub": 부제, "chapters": [{number,title,status}]}]
    카드 밑에는 줄을 달지 않는다 — 입력에 `labs` 가 있어도 안 그린다(2026-11-20).
    """
    def esc(s):
        return _htmlmod.escape(str(s))

    # ★★ **학기로 묶는다** (2026-08-15). 선언은 각 과목 `index.json` 의 `semester` 이고
    #   공통 코드는 **읽기만** 한다 — 여기에 학기·과목 이름을 적으면 새 과목이 생긴 날
    #   이 파일만 옛 세상을 말한다(AGENTS 「공통 도구에 과목별 사실을 박지 않는다」).
    #   ★ 선언이 없는 과목은 **「학기 미정」으로 맨 뒤**에 둔다. 조용히 섞으면 «아직 안 적었다»가
    #     화면에서 안 보이고, 그러면 영영 안 적힌다(2-2 일곱 과목이 지금 그 상태다).
    # ★★ **교양은 학기가 아니라 분류로 뺀다** (2026-08-15, 사용자 지시: *"교양은 따로 빼자
    #   행복한 삶과 가족 같은거"*). 학기 축에 섞으면 «2-2 전공 여섯 + 교양 하나» 가 한 덩이가
    #   되는데, 찾는 사람 머릿속에서 그 둘은 다른 서랍이다. 그래서 **묶는 축을 하나 더** 둔다.
    #   교양은 학기와 무관하게 **맨 뒤**다 — 전공을 찾으러 오는 자리이기 때문이다.
    groups = {}
    for s in subjects:
        cat = (s.get("category") or "").strip()
        key = "교양" if cat == "교양" else (s.get("semester") or "").strip()
        groups.setdefault(key, []).append(s)
    tail = [k for k in ("", "교양") if k in groups]      # 학기 미정 → 교양 순으로 뒤에
    ordered = ([(k, groups[k]) for k in sorted(k for k in groups if k and k != "교양")]
               + [(k, groups[k]) for k in tail])

    def review_badge(cls, count):
        # 0 이면 아무것도 안 낸다 — 볼 것이 없다는 뜻이다(사용자 2026-10-07).
        if not count:
            return ""
        return ('<span class="' + cls + '" title="아직 볼 변경점 ' + str(count) + '개">'
                '변경 ' + str(count) + '</span>')

    def card(s):
        rows = ""
        subject_review = 0
        first_href = None
        totals, revisions = {}, {}
        for ch in s["chapters"]:
            num = str(ch["number"]).zfill(2)
            fname = "ch" + num + ".html"
            # ★ **남의 과목은 이 워크트리에 파일이 없다** — 그래서 파일 존재로만 판정하면
            #   전 과목 홈에서 남의 장이 전부 «작성 예정» 으로 회색이 된다(2026-08-15).
            #   그 과목 트리가 `built` 를 말해 주면 그것을 믿는다(그쪽 워크트리가 재 본 값이다).
            exists = ch.get("built")
            if exists is None:
                exists = os.path.isfile(os.path.join(out_root(), "site", s["name"], fname))
            if not exists:
                continue
            path = os.path.join(out_root(), "site", s["name"], fname)
            # 장 화면이 띄우는 그 수를 산출물에서 읽는다 — `--only` 로 안 다시 지은 장도 화면과 같다.
            subject_review += pending_review_count(path)
            chapter, _ = marks_from_built_html(path)
            totals[num] = checkable_count(chapter) if chapter else 0
            label = (chapter or {}).get("chapterTitle") or ch.get("title") or fname
            revisions[num] = (chapter or {}).get("learningRevision", "")
            rows += ('<a class="chapter-link" href="' + quote(s["name"] + "/" + fname, safe="/")
                     + '"><b>' + num + '</b><span>' + esc(label) + '</span></a>')
            if first_href is None:
                first_href = quote(s["name"] + "/" + fname, safe="/")
        meta = ('<span class="sc-meta"><span class="sc-bar"><i></i></span>'
                '<span class="sc-pct">완료 0%</span><span class="sc-resume"></span></span>'
                if sum(totals.values()) else '')
        head_inner = ('<span class="sc-headtext">'
                      '<span class="sc-name">' + esc(s["name"])
                      + review_badge("sc-review", subject_review) + '</span>'
                      '<span class="sc-sub">' + s.get("coverSub", "") + '</span>'
                      + meta + '</span>'
                      '<span class="sc-chev">→</span>')
        head = ('<a class="sc-head" href="' + first_href + '">' + head_inner + '</a>' if first_href
                else '<div class="sc-head disabled" title="작성 예정">' + head_inner + '</div>')
        if rows:
            rows = ('<details class="chapter-list"><summary>목차 · ' + str(len(totals)) + '개</summary>' + rows + '</details>')
        return ('<div class="subject" data-revisions="' + esc(json.dumps(revisions)) + '" data-subject="' + esc(s["name"]) + '" data-totals="'
                + esc(json.dumps(totals, sort_keys=True)) + '">' + head + rows + '</div>')

    cards = ""
    for sem, members in ordered:
        label = "교양" if sem == "교양" else ((sem + " 학기") if sem else "학기 미정")
        cards += ('<section class="sem">'
                  '<h2 class="sem-title">' + esc(label)
                  + '<span class="sem-count">' + str(len(members)) + '과목</span></h2>'
                  '<div class="subject-grid">'
                  + "".join(card(s) for s in members)
                  + '</div></section>')

    out = strip_dev_comments(HOME_TEMPLATE).replace("{{CARDS}}", cards)
    out_path = os.path.join(out_root(), "site", filename)
    # ★ 폴더를 **여기서 만든다** (2026-08-15). 예전에는 챕터 빌드가 `site/<과목>/` 을 만들면서
    #   `site/` 도 함께 생겨 우연히 돌았다 — 그런데 ⑴ 챕터가 0개인 과목 ⑵ 출력 뿌리가 새 폴더인
    #   번들 빌드에서는 그 우연이 성립하지 않는다. 둘이 겹친 날 일곱 갈래가 통째로 죽었다.
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(apply_theme(out))
    return out_path


def lint_viewer_css_comments(template):
    r"""뷰어 `<style>` 의 주석이 균형을 이루는가 (열린 날 2026-08-07).

    **무엇이 새어나갔나.** 주석 블록 끝의 `*/` 를 남겨 둔 채 그 아래에 설명을 덧붙였더니
    `… 않는다 */` + 산문 + `*/` 가 되어 **CSS 가 그 자리에서 깨졌다.** 브라우저는 조용히
    회복하면서 뒤따르는 규칙(`.imath .frac` 등)을 통째로 버렸고, 화면은 *"고쳤는데 안 고쳐진"*
    상태가 됐다. **빌드는 전부 통과했다** — HTML 로서는 아무 문제가 없기 때문이다.

    ★ 이 부류가 위험한 이유: 실패가 **화면에만** 나타나고 도구는 전부 초록이다. DOM 을 재
      보지 않았다면 규격을 고쳤다고 보고했을 것이다(실제로 재 봐서 잡았다 — 폰트가
      13.95px 여야 하는데 15.5px 이었다).
    ★ 왜 정규식 하나로 충분한가: `/*`·`*/` 는 CSS 에서 중첩되지 않는다. 그래서 여는 것과
      닫는 것을 **순서대로** 세면 어긋남이 반드시 드러난다.
    """
    style = re.search(r"<style>(.*?)</style>", template, re.S)
    if not style:
        raise ValueError(TEMPLATE + ": <style> block missing")
    body = style.group(1)
    depth, line = 0, 1
    for tok in re.finditer(r"/\*|\*/|\n", body):
        text = tok.group(0)
        if text == "\n":
            line += 1
            continue
        if text == "/*":
            if depth:                      # CSS 주석은 중첩되지 않는다 — 안쪽 `/*` 는 그냥 글자다
                continue
            depth = 1
        else:
            if not depth:
                raise ValueError(TEMPLATE + ": <style> line %d — 열리지 않은 주석을 `*/` 로 "
                                            "닫았다. 그 뒤 CSS 규칙이 통째로 무시된다" % line)
            depth = 0
    if depth:
        raise ValueError(TEMPLATE + ": <style> 의 주석이 닫히지 않았다 (`*/` 누락)")


def lint_viewer_setting_registry(template):
    """보기 설정 컨트롤이 저장 레지스트리에서 빠지는 재발을 빌드 단계에서 막는다."""
    match = re.search(r"var viewerSettingDefaults = \{(.*?)\n\};", template, re.S)
    if not match:
        raise ValueError(TEMPLATE + ": viewerSettingDefaults registry missing")
    registered = set(re.findall(r"(?m)^\s*([A-Za-z][A-Za-z0-9_]*)\s*:", match.group(1)))
    if not registered:
        raise ValueError(TEMPLATE + ": viewerSettingDefaults registry is empty")

    errors = []
    used = set()
    for tag in re.findall(r"<button\b[^>]*>", template):
        class_match = re.search(r'class="([^"]*)"', tag)
        classes = set(class_match.group(1).split()) if class_match else set()
        if not ({"tool-toggle", "view-tool"} & classes):
            continue
        id_match = re.search(r'id="([^"]+)"', tag)
        control_id = id_match.group(1) if id_match else "(id 없음)"
        keys_match = re.search(r'data-setting-keys="([^"]+)"', tag)
        if not keys_match:
            errors.append(control_id + ": data-setting-keys 누락")
            continue
        keys = set(keys_match.group(1).split())
        used.update(keys)
        missing = sorted(keys - registered)
        if missing:
            errors.append(control_id + ": 미등록 설정 키 " + ", ".join(missing))

    orphaned = sorted(registered - used)
    if orphaned:
        errors.append("컨트롤과 연결되지 않은 설정 키: " + ", ".join(orphaned))
    if errors:
        raise ValueError(TEMPLATE + ": viewer setting registry lint failed — " + " / ".join(errors))
