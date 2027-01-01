# -*- coding: utf-8 -*-
r"""약점 간격 반복 복습 대시보드(`site/sr.html`) 빌드 — 지은 장 산출물에서 「채점할 수 있는 문항 목록」을 뽑아 페이지에 싣는다.

재는 것: `site/<과목>/chNN.html` 마다 심긴 `var CH = …`(화면의 정본, `review.marks_from_built_html`)에서
  ⑴ 우리 문제(`problems[]`, 저장소 칸 probMarks) ⑵ 교재 문제(`textbookProblems.items[]` · `presolvedTextbook.items[]`,
  저장소 칸 tbMarks)의 id · 짧은 지문 · 착지 앵커를 모은다. 자가 채점 O/△/X 는 뷰어가 브라우저
  `localStorage['<과목>:chNN:learning:v1']` 에 둔다 — 그 값을 읽는 쪽은 템플릿 `site/template/sr.template.html` 의 스크립트다.
왜 빌드가 목록을 싣나: 저장소에는 문항 id 와 채점 값뿐이라(시각도 지문도 없다) 어느 문항을 어디서 다시 열지는
  빌드가 아는 목록이 있어야 한다. 장 데이터를 읽는 판정(숨긴 탭 · 시험 모드 · 응용 탭 몫)은 뷰어와 같은 규칙으로 여기서 한 번만 센다.
문턱과 근거(고른 값): 지문 조각 길이 `SNIPPET_MAX`=40자 — 한 줄 목록에서 문항을 알아볼 최소 길이로 고른 값(잰 값 아님).
  응용 탭 몫 판정(`TAB_MIN_LEVEL`=6 · `DEEP_MIN_LEVEL`=8 · `APPLIED_TAB_MIN`=3)은 `ui.js` 의 같은 이름 상수를 베낀 것이라
  뷰어가 바뀌면 같이 고친다(회귀 `test_sr_index_mirrors_viewer_anchor_rules_2026_12_04` 가 한 쪽만 바뀐 것을 못 잡는 한계 아래 참조).
못 보는 것: ⑴ 문항 카드가 화면에 실제로 서는지(진도 범위 · `dupOfTextbook` 접기 · 교재 문제 core 거르기는 런타임 값이라
  앵커가 없는 채로 장만 열릴 수 있다) ⑵ 복습판(`BUILD_EDITION`) 장 ⑶ 지문 속 수식(기호만 걷어 낸 글자로 보인다)
  ⑷ 기말 대비 모음(`fp-`)에서 매긴 채점은 그 장 저장소에 남아 이 목록이 안 읽는다.
"""
import json
import os
import re

SNIPPET_MAX = 40         # 고른 값: 한 줄 목록에서 문항을 알아볼 최소 길이(잰 값 아님)
TAB_MIN_LEVEL = 6        # ui.js APPLIED_MIN_LEVEL
DEEP_MIN_LEVEL = 8       # ui.js DEEP_MIN_LEVEL
APPLIED_TAB_MIN = 3      # ui.js APPLIED_TAB_MIN
SR_PAGE = "sr.html"
INDEX_MARK = "{{SR_INDEX}}"
_CH_PREFIX = "var CH = "
_DIFF_TAG = {"basic": "기초", "intermediate": "중급", "advanced": "변별"}


def plain_snippet(text, limit=SNIPPET_MAX):
    """지문 앞부분을 한 줄 글자로 — 수식 기호(`\\(` · `\\frac` · `$`)와 마크다운 강조를 걷고 공백을 접는다."""
    s = re.sub(r"\\[()\[\]]|\$", "", str(text or ""))
    s = re.sub(r"\\[A-Za-z]+", "", s)
    s = re.sub(r"[{}^_*`|\\]", "", s)   # 명령 이름을 걷은 뒤 남은 역슬래시(쉼표 간격 같은 기호 명령)까지
    s = re.sub(r"\s+", " ", s).strip()
    return s if len(s) <= limit else s[:limit - 1] + "…"


def _has_level(q):
    return isinstance(q.get("level"), (int, float)) and not isinstance(q.get("level"), bool)


def _applied_only(ch):
    return not ch.get("examMode") and not (isinstance(ch.get("examSets"), list) and len(ch["examSets"]) > 1)


def _deep(q, applied_only):
    return applied_only and _has_level(q) and q["level"] >= DEEP_MIN_LEVEL


def _tab_tier(q, applied_only):
    """ui.js `tabTier` 와 같은 판정 — 변별(눈금 6~7 · 눈금 없으면 advanced) 또는 심화(눈금 8~10)."""
    if not applied_only:
        return False
    if _deep(q, applied_only):
        return True
    return q["level"] >= TAB_MIN_LEVEL if _has_level(q) else q.get("difficulty") == "advanced"


def problem_tag(q, applied_only=True):
    if _deep(q, applied_only):
        return "심화"
    if _tab_tier(q, applied_only):
        return "변별"
    return _DIFF_TAG.get(q.get("difficulty"), "")


def problem_prefix_flags(ch):
    """문항마다 착지 앵커 접두 — 0 이면 응용 탭 카드(`q-`), 1 이면 이론 절 흐름 카드(`tq-`).

    ui.js 규칙을 베낀다: 판이 있거나 시험 모드면 응용 탭이 전부 맡고(`appliedProblem` 참), 아니면
    탭 몫(변별 · 심화)이 3개 이상일 때만 그 문항들이 응용 탭이며 나머지는 이론 흐름이다.
    """
    problems = ch.get("problems") or []
    applied_only = _applied_only(ch)
    tab_on = sum(1 for q in problems if _tab_tier(q, applied_only)) >= APPLIED_TAB_MIN
    return [0 if (not applied_only or (tab_on and _tab_tier(q, applied_only))) else 1 for q in problems]


def chapter_entry(ch, file_name):
    """한 장 → `{f, t, p, q, b, s}` 또는 채점할 문항이 없으면 None. 필드는 페이지 크기 때문에 한 글자다."""
    hidden = set(ch.get("hiddenTabs") or [])
    num = ch.get("chapterNumber")
    prefix = "%s:ch%s" % (ch.get("subject") or "thermo", str(num).zfill(2))
    if ch.get("learningRevision"):
        prefix = "edition:" + ch["learningRevision"] + ":" + prefix
    q_items, b_items, s_items = [], [], []
    if "problems" not in hidden and not ch.get("examMode"):
        applied_only = _applied_only(ch)
        flags = problem_prefix_flags(ch)
        for i, q in enumerate(ch.get("problems") or []):
            if q.get("id"):
                q_items.append([q["id"], problem_tag(q, applied_only), plain_snippet(q.get("prompt")), flags[i]])
    ps_ids = set()
    for it in (ch.get("presolvedTextbook") or {}).get("items") or []:
        if it.get("id"):
            ps_ids.add(str(it["id"]).strip())
            s_items.append([it["id"], plain_snippet(it.get("find") or it.get("given"))])
    if "textbook" not in hidden:
        for it in (ch.get("textbookProblems") or {}).get("items") or []:
            if it.get("id") and str(it["id"]).strip() not in ps_ids:
                b_items.append([it["id"], plain_snippet(it.get("topic") or it.get("ref"))])
    if not (q_items or b_items or s_items):
        return None
    row = {"f": file_name, "t": ch.get("chapterTitle") or "", "p": prefix, "q": q_items, "b": b_items, "s": s_items}
    if ch.get("learningCarry"):
        row["carry"] = ch["learningCarry"]
    return row


def _read_ch(path):
    try:
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                if line.startswith(_CH_PREFIX):
                    return json.loads(line[len(_CH_PREFIX):].strip().rstrip(";"))
    except (OSError, json.JSONDecodeError):
        return None
    return None


def collect_index(site_dir):
    """`site_dir/<과목>/chNN.html` 전부 → `{과목: [장 항목…]}`(장 번호 순, 빈 과목은 뺀다). 반환 `(index, 읽은 장 수, 못 읽은 장 수)`."""
    index, read, bad = {}, 0, 0
    for subject in sorted(os.listdir(site_dir)):
        folder = os.path.join(site_dir, subject)
        if not os.path.isdir(folder) or subject.startswith(("_", ".")):
            continue
        rows = []
        for name in sorted(os.listdir(folder)):
            if not re.fullmatch(r"ch\d\d\.html", name):
                continue
            ch = _read_ch(os.path.join(folder, name))
            if ch is None:
                bad += 1
                continue
            read += 1
            entry = chapter_entry(ch, name)
            if entry:
                rows.append(entry)
        if rows:
            index[subject] = rows
    return index, read, bad


def render_page(index, template_text):
    """템플릿의 자리표를 목록 JSON 으로 갈아 끼운다. `</` 는 `<\\/` 로 — 지문 글자가 `<script>` 를 닫지 못하게."""
    blob = json.dumps(index, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    if INDEX_MARK not in template_text:
        raise ValueError("sr 템플릿에 자리표 " + INDEX_MARK + " 가 없다")
    from .study_theme import apply_theme, colors, STYLE
    palette = colors(STYLE.read_text(encoding="utf-8"))
    template_text = template_text.replace("{{STUDY_LIGHT}}", palette["light"]).replace("{{STUDY_DARK}}", palette["dark"])
    return apply_theme(template_text.replace(INDEX_MARK, blob))


def build_sr_page():
    """`site/sr.html` 을 쓴다(렌더 뿌리 `render.out_root()`). 반환 `(경로, 과목 수, 문항 수)`."""
    from . import render
    site_dir = os.path.join(render.out_root(), "site")
    index, _read, _bad = collect_index(site_dir)
    tpl_path = render._shared_or_local("site", "template", "sr.template.html")
    from .viewer_src import assemble
    text = render.strip_dev_comments(assemble(path=tpl_path))
    out_path = os.path.join(site_dir, SR_PAGE)
    with open(out_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(render_page(index, text))
    n = sum(len(c["q"]) + len(c["b"]) + len(c["s"]) for rows in index.values() for c in rows)
    return out_path, len(index), n
