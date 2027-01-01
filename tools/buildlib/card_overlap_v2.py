# -*- coding: utf-8 -*-
r"""card_overlap_v2 — 화면에 쌓이는 순서 그대로 한 절을 한 줄 스트림으로 세워 중복 · 스포일러를 잰다.

열린 날 2026-11-27. 원접수 SYS-20261125-CHECK-VS-PROBLEM-DUP(접수만 하고 구현 안 됨) · 재발 실례 기계공작법 ch16 16.7절
ch16-q28(영문 빈칸, 답 ① 펀치 지름) 바로 아래 0칸 cc-16-5-recall(「한계드로잉비(LDR)는 어떻게 정의되나요?」 → 블랭크 지름 / 펀치 지름).
옛 자 셋(`checks_content.card_overlap_rows` 글자 2-gram · `audit_convention_drift.check_near_repeat` 어간 · `audit_text_repeat`
삽화 글줄 3-gram)은 문제(problems) · 예제(practice) · 교재풀이 카드를 아예 안 봤고, 2-gram 은 한 · 영 교차 + 짧은 빈칸 답이라
그 쌍을 0.08~0.48 로 재 미탐했다(문턱을 낮추면 정상 수치 드릴 292건 오탐 — 제미나이 실측). 그래서 점수 대신 슬롯을 맞댄다.

스트림(뷰어 `theoryItemHtml` · `renderSectionFlows` · `renderTextbook` · `renderChapterProblems` · `orderFlowByLang`, 2026-11-27 1단계 판):
  본문(theory-c) → 잘 놓쳐요 → 떠올리기(recall) → .sec-flow[유도 → 예제(practice basic → 그 밖) → 문제 칸(첫 한글 덩어리 →
  남은 우리 문제 한글→영문 → 남은 교재 카드 한글→영문)] → 설명하기 · 연결하기. 떠올리기가 없는 절은 체크 전부가 흐름 뒤.

판정 넷(종류 이름은 TSV · 신고 첫머리와 같다):
  ⑴ 슬롯 겹침 `P↔CC` · `PR↔CC` · `TB↔CC` — 같은 절에서 이해도 체크의 답 핵심어(gradingKeywords, 없으면 20자 이하 답)가
     흐름 카드의 **답 칸**(문제 answer · 예제 blanks[].answer · 교재 카드 answer)에 있고, **그리고** 체크 지문의 개념어 하나가
     그 카드 **지문**에 있을 때. 개념어 = 장 안의 `**한글**(EN)` · `한글(EN)` · 문항 glossary 로 묶은 한 · 영 · 약어 무리
     (LDR ↔ 한계드로잉비 ↔ limiting drawing ratio). 둘 다 요구하는 이유: 답 칸만 보면 「주름」 같은 흔한 낱말이 다른 물음
     (cc-16-5-explain2 ↔ ch16-q28)에서도 맞고, 지문만 보면 같은 주제의 다른 물음이 다 걸린다. 불합격 대조 ch16-q28 ↔
     cc-16-5-recall(답 칸 「펀치 지름」 + 지문 LDR) · 품질 ch05-p01 ↔ cc-05-3-recall(빈칸 「약 370」 + 지문 「평균런길이」),
     합격 대조 cc-16-5-explain2(답 칸 「주름」만 맞고 개념어 블랭크홀더 · 디프드로잉이 q28 지문에 없다).
  ⑵ 본문 꼬리 0칸 `본문꼬리→CC` · 잘 놓쳐요 0칸 `PIT→CC` — 본문 바로 다음에 붙는 체크(떠올리기가 있으면 첫 떠올리기,
     없으면 흐름이 빈 절의 첫 체크)와 본문 사이에 잘 놓쳐요가 없으면 본문 마지막 산문 문단이, 잘 놓쳐요가 있으면 그 잘 놓쳐요가
     체크의 답 핵심어를 **전부** 이미 말할 때. 하나만 겹치는 것은 빈칸 회상의 정상 꼴이라(답은 본문 낱말) 안 센다.
  ⑶ 동일 답 복제 `P↔P` · `CC↔CC` — 같은 절 흐름 카드 둘(문제 · 예제 · 교재 카드)의 답이 겹친다:
     글 답(숫자 없음)은 짧은 쪽 정규화 글(6자 이상)이 긴 쪽에 통째로, 수치 답은 짧은 쪽 수치 전부가 긴 쪽에 있고 **지문의
     주어진 수(둘 이상)도 짧은 쪽 전부가 긴 쪽에 있을 때만**. ★ 정상 수치 계산 드릴 제외 기준이 이 둘째 조건이다 —
     같은 공식을 다른 값으로 돌리는 드릴은 주어진 수가 달라 답 수치가 우연히 같아도 안 걸리고, 같은 값을 옮겨 적은
     복제(응열 ch07-q19 ↔ q02 · 응고 ch12-q24 ↔ q04 — 주어진 수 3~5개가 같고 답 첫 줄이 같다)만 걸린다.
     체크끼리는 핵심어 집합이 같거나 정규화 답이 같을 때(기공 ch23 실측 2건 부류).
  ⑷ `dupOfTextbook` — 문제의 `dupOfTextbook` 이 그 장 교재풀이(`render.presolved_textbook_for_chapter` 가 모으는
     `data/<과목>/교재풀이/sol-chNN.pK.json`, `site-chapters.json` 대응 포함)에 없는 번호를 가리킨다. 뷰어는 교재풀이에 그 번호가
     있을 때만 문제를 흐름에서 빼므로, 없는 번호를 가리키면 「뺐다고 믿는」 복제가 화면에 그대로 남는다(응고 ch12-q24 실례).

못 보는 것: 낱말이 다른 같은 뜻(사전에 안 묶인 동의어) · 핵심어 없는 긴 서술 답의 겹침 · :::mx 절 예제 ↔ 체크(본문 안이라
`audit_text_repeat.mx_answer_in_block` 몫) · 진도 자 · 판 탭으로 숨는 카드(전부 보인다고 친다) · 교재 카드 언어 판정은 뷰어
`flowTextLang` 의 글자 셈을 given 글로 흉내 낸 것.

스위치: 아래 `GATE_ON`. 거짓이면 빌드 lint 가 후보를 경고로만 찍는다 — 지금 데이터로 켜면 전 과목 빌드가 깨져, 데이터 정리가
끝나면 켠다. 켜면 면제 장부(card-overlap-verdicts.json) · strictWaivers 없이 error 다(지시 2026-11-27 「직결 중복은 면제 없이」).
"""
import json
import os
import re

# 빌드 lint 를 error 로 올리는 스위치 — 데이터 정리 뒤 메인이 켠다(위 독스트링 「스위치」).
GATE_ON = True   # 2026-11-27 켬 — 데이터 정리 뒤 drift 실측 21과목 0건(기공 39 · 기공 밖 53 을 정리)

APPLIED_MIN_LEVEL = 6          # 뷰어 APPLIED_MIN_LEVEL — 눈금 6 이상(눈금 없으면 advanced)은 응용 탭 몫
APPLIED_TAB_MIN = 3            # 뷰어 APPLIED_TAB_MIN — 응용 탭 몫이 이보다 적으면 탭 없이 이론 흐름에 선다
PS_CORE_MAX = 6                # 뷰어 renderTextbook PS_CORE_MAX — 절 흐름 교재 카드 상한
SHORT_ANSWER_MAX = 20          # 핵심어 없는 체크의 답을 통째 핵심어로 쓸 길이 상한(정규화 글자) — 넘으면 서술이라 슬롯이 아니다
WORD_ANSWER_MIN = 6            # 글 답 통째 포함으로 셀 하한 — 「증가」 같은 두 글자 답은 어디에나 들어간다
GIVEN_NUMS_MIN = 2             # 수치 답 복제로 셀 때 짧은 쪽 지문의 주어진 수 하한 — 하나면 우연이 많다
LIST_ANSWER_MIN = 3            # 목록 답 복제(⓪ⓓ)로 셀 핵심어 개수 하한 — 둘이면 흔한 짝이 우연히 맞는다(고른 값)

_HANGUL = re.compile(r"[가-힣]")
_BOLD_PAIR = re.compile(r"\*\*([^*\n]{1,30})\*\*\s*\(([^()\n]{1,60})\)")
_KO_PAIR = re.compile(r"((?:[가-힣]{1,15} )?[가-힣]{2,15})\s*\(([A-Za-z][A-Za-z0-9 ,\-/]{0,50})\)")
_ABBR = re.compile(r"(?<![A-Za-z])([A-Z][A-Z0-9]{1,5})(?![A-Za-z])")
_KO_TAIL = (r"(?:은|는|이|가|을|를|의|에|와|과|도|로|으로|만|보다|처럼|란|이란|이며|이고|이다|입니다|에서|까지|부터"
            r"|이나|나|라|하|한|할|된|되|해)(?![가-힣])")
_NUM = re.compile(r"-?\d+(?:\.\d+)?")
_DIFF_RANK = {"basic": 0, "intermediate": 1, "advanced": 2}
_ROMAN = {"II", "III", "IV", "VI", "VII", "VIII", "IX", "XI", "XII"}


def norm(text):
    """비교용 정규화 — 수식 구분자 · 공백 · 문장부호를 걷고 소문자. 한글 · 라틴 · 숫자 · 소수점만 남긴다."""
    s = str(text or "")
    s = re.sub(r"\\[()\[\]]", " ", s)
    s = re.sub(r"\\[A-Za-z]+", " ", s)
    s = s.lower()
    return "".join(re.findall(r"[가-힣a-z0-9.%]+", s))


def flow_lang(text):
    """뷰어 flowTextLang — 한글 글자 수가 라틴 3자 이상 낱말 수보다 많으면 ko."""
    s = re.sub(r"\\[A-Za-z]+", "", str(text or ""))
    h = len(_HANGUL.findall(s))
    w = len(re.findall(r"[A-Za-z]{3,}", s))
    return "ko" if h > w else ("en" if w else "ko")


def _flat(v):
    if isinstance(v, str):
        return v
    if isinstance(v, list):
        return "\n".join(_flat(x) for x in v)
    if isinstance(v, dict):
        return "\n".join(_flat(x) for x in v.values())
    return "" if v is None else str(v)


def answer_numbers(text):
    """답 · 지문의 수치 집합 — 아래첨자 · 위첨자 표기(σ_1 · x^{2})의 숫자는 수치가 아니라 걷는다."""
    s = re.sub(r"[_^]\{[^{}]*\}|[_^][A-Za-z0-9]", " ", str(text or ""))
    s = re.sub(r"(?<=\d),(?=\d{3}\b)", "", s)
    return {float(m) for m in _NUM.findall(s)}


# ── 한 · 영 · 약어 개념어 사전 ────────────────────────────────────────────────────────────────

def _forms_of(ko, en_part):
    forms = set()
    k = norm(ko)
    if len(k) >= 2 and _HANGUL.search(k):
        forms.add(("ko", k))
    for piece in re.split(r"[,/;]| 또는 | or ", str(en_part or "")):
        p = piece.strip()
        if not p:
            continue
        if re.fullmatch(r"[A-Z][A-Z0-9]{1,5}", p) and p not in _ROMAN:
            forms.add(("abbr", p))
        elif re.fullmatch(r"[A-Za-z][A-Za-z \-]{2,48}", p):
            forms.add(("en", re.sub(r"\s+", " ", p.lower().replace("-", " ")).strip()))
    return forms


def _chapter_texts(ch):
    out = []

    def walk(v):
        if isinstance(v, str):
            out.append(v)
        elif isinstance(v, list):
            for x in v:
                walk(x)
        elif isinstance(v, dict):
            for k, x in v.items():
                if k in ("svg", "changeNote", "sourceRef", "image"):
                    continue
                walk(x)
    walk(ch.get("theory"))
    walk(ch.get("problems"))
    walk(ch.get("practice"))
    return out


def term_groups(ch, extra_texts=()):
    """장 안의 개념어 무리 — 형태 하나라도 겹치면 한 무리로 묶는다. 순수 함수."""
    raw = []
    for t in list(_chapter_texts(ch)) + list(extra_texts):
        for ko, en in _BOLD_PAIR.findall(t):
            raw.append(_forms_of(ko, en))
        for ko, en in _KO_PAIR.findall(t):
            # 괄호 바로 앞 낱말이 두 글자(모형 · 주조 · 주형)면 앞 낱말까지 붙인다 — 머리 명사 하나로 묶으면
            #   「매치플레이트 모형(match plate pattern)」 이 「모형」 이 나오는 모든 글과 한 무리가 됐다(기공 ch11 첫 실행).
            words = ko.split()
            raw.append(_forms_of(words[-1] if len(words[-1]) >= 3 or len(words) == 1 else "".join(words), en))
    for it in (ch.get("problems") or []) + (ch.get("practice") or []):
        for g in (it.get("glossary") or []) if isinstance(it, dict) else []:
            if isinstance(g, dict):
                raw.append(_forms_of(g.get("ko") or "", g.get("term") or ""))
    groups = []
    for fs in raw:
        if len(fs) < 2:
            continue
        fs = set(fs)
        keep = []
        for g in groups:
            if g & fs:
                fs |= g
            else:
                keep.append(g)
        keep.append(fs)
        groups = keep
    return groups


def form_in(form, text, ntext=None):
    """형태 하나가 글에 있나 — 한글은 정규화 포함, 영문은 낱말 경계(복수 s · es 허용), 약어는 대소문자 그대로."""
    kind, f = form
    if kind == "ko":
        if f not in (ntext if ntext is not None else norm(text)):
            return False
        # 낱말 경계 — 앞은 한글이 아니고, 뒤는 한글이 아니거나 조사 · 서술 꼬리. 「블랭크홀더」 안의 「블랭크」 ·
        #   「한계드로잉비」 안의 「드로잉」 을 따로 세지 않는다(기공 ch16 cc-16-5-explain2 ↔ q28 첫 실행 오탐).
        body = r"\s?".join(re.escape(ch) for ch in f)
        return re.search(r"(?<![가-힣])" + body + r"(?![가-힣])|(?<![가-힣])" + body + _KO_TAIL,
                         str(text or "")) is not None
    if kind == "abbr":
        return re.search(r"(?<![A-Za-z])" + re.escape(f) + r"(?![A-Za-z])", str(text or "")) is not None
    pat = r"(?<![a-z])" + r"[\s\-]+".join(re.escape(w) for w in f.split()) + r"(?:s|es)?(?![a-z])"
    return re.search(pat, str(text or "").lower()) is not None


def concept_groups(text, groups):
    """글에 나오는 개념어 무리 + 사전에 없는 단독 약어(LDR 등)."""
    nt = norm(text)
    hit = [g for g in groups if any(form_in(f, text, nt) for f in g)]
    known = {f for g in hit for k, f in g if k == "abbr"}
    for a in _ABBR.findall(str(text or "")):
        if a not in known and a not in _ROMAN:
            hit.append({("abbr", a)})
            known.add(a)
    return hit


def _num_kw(nk):
    m = re.fullmatch(r"(?:약|about)?(-?\d+(?:\.\d+)?)[a-z%]*", nk)
    return m.group(1) if m else None


def keyword_in(kw, text, groups, ntext=None):
    """핵심어 하나가 답 칸에 있나 — 수치 핵심어는 수 경계(370 이 3700 에 안 걸림), 한글 핵심어는 사전의 영문 형태도 본다."""
    nk = norm(kw)
    if len(nk) < 2:
        return False
    nt = ntext if ntext is not None else norm(text)
    num = _num_kw(nk)
    if num is not None:
        return re.search(r"(?<![\d.])" + re.escape(num) + r"(?![\d])", nt) is not None
    if nk in nt:
        return True
    # 명사형 꼬리(붙잡음 · 감소함 · 보존됨)는 떼고 본다 — 지문은 「붙잡으므로」 처럼 활용해 적는다.
    stem = re.sub(r"(음|함|됨|임|기)$", "", nk)
    if stem != nk and len(stem) >= 3 and _HANGUL.search(stem[-1:]) and stem in nt:
        return True
    for g in groups:
        if ("ko", nk) in g and any(form_in(f, text, nt) for f in g if f[0] != "ko"):
            return True
    return False


def check_keywords(c):
    """체크의 답 핵심어 — gradingKeywords, 없으면 짧은 답 통째(「입니다.」 꼬리를 걷고 정규화 20자 이하)."""
    kws = [k for k in (c.get("gradingKeywords") or []) if isinstance(k, str) and len(norm(k)) >= 2]
    if kws:
        return kws
    a = re.sub(r"(입니다|합니다|됩니다|습니다)?[.。]?\s*$", "", str(c.get("answer") or "").strip())
    return [a] if 2 <= len(norm(a)) <= SHORT_ANSWER_MAX else []


# ── 스트림 세우기 ───────────────────────────────────────────────────────────────────────────

def _card(kind, cid, prompt, answer):
    return {"kind": kind, "id": str(cid), "prompt": prompt or "", "answer": answer or ""}


def _practice_answer(p):
    parts = [str(b.get("answer") or "") for b in (p.get("blanks") or []) if isinstance(b, dict)]
    if p.get("answer"):
        parts.append(_flat(p.get("answer")))
    return "\n".join(x for x in parts if x)


def _tb_prompt(it):
    return "\n".join(_flat(it.get(k)) for k in ("given", "find", "prompt") if it.get(k))


def _presolved(ch, ch_path):
    if not ch_path:
        return None
    try:
        from .render import presolved_textbook_for_chapter
        return presolved_textbook_for_chapter(ch_path, ch.get("chapterNumber"))
    except Exception:                                                   # noqa: BLE001 — 교재풀이가 깨졌으면 그 검사 몫
        return None


def _views(ch):
    sets = ch.get("examSets")
    if isinstance(sets, list) and len(sets) > 1:
        return [str(s.get("id") if isinstance(s, dict) else s) for s in sets]
    return [None]


def section_streams(ch, ch_path=None, presolved=None, view=None):
    """{절 id: [카드, …]} — 화면에 쌓이는 순서 그대로. `''` 는 「이 장 전체」 칸(체크 없음). 순수 함수(presolved 주입 가능).

    카드 kind: BODY(본문 마지막 산문 문단) · PIT · CC · DERIV · PR(예제) · TB(교재 카드) · P(우리 문제).
    """
    if presolved is None:
        presolved = _presolved(ch, ch_path)
    hidden = set(ch.get("hiddenTabs") or [])
    secs = [s for s in ((ch.get("theory") or {}).get("sections") or [])
            if isinstance(s, dict) and not s.get("chapterSummary")]
    order = {s.get("id"): i for i, s in enumerate(secs)}
    sids = set(order)

    # 유도 카드의 절 — 뷰어 derivSectionOf · formulaSectionIdx.
    fsec = {}
    for it in (ch.get("practice") or []) + (ch.get("problems") or []):
        if isinstance(it, dict) and it.get("section") in sids:
            for fid in it.get("relatedFormulas") or []:
                if fid not in fsec or order[it["section"]] < order[fsec[fid]]:
                    fsec[fid] = it["section"]
    from_lo = {}
    for lo in ch.get("learningObjectives") or []:
        idx = [order[x] for x in (lo.get("relatedSections") or []) if x in order] if isinstance(lo, dict) else []
        if not idx:
            continue
        first = secs[min(idx)].get("id")
        for fid in lo.get("relatedFormulas") or []:
            if fid not in from_lo or order[first] < order[from_lo[fid]]:
                from_lo[fid] = first
    for fid, sid in from_lo.items():
        fsec.setdefault(fid, sid)
    flow = {sid: [] for sid in list(sids) + [""]}
    if "derivation" not in hidden:
        for f in ((ch.get("derivation") or {}).get("formulas") or []):
            if not isinstance(f, dict) or f.get("kind") == "summary":
                continue
            sec = next((s for s in secs if s.get("id") == f.get("sectionRef")), None)
            if sec is not None and isinstance(f.get("afterParagraph"), int):
                from .checks_content import section_prose_text
                if 1 <= f["afterParagraph"] <= len(section_prose_text(sec, ch).split("\n\n")):
                    continue                     # 본문 단락 뒤에 끼운 유도 — theory-c 안이다
            sid = f.get("sectionRef") if f.get("sectionRef") in sids else fsec.get(f.get("id"), "")
            flow[sid].append(_card("DERIV", f.get("id"), "", ""))
    # 예제 → 빈칸 풀이(뷰어 renderSectionFlows — basicExamples 다음 blanksPrac).
    prac = [p for p in (ch.get("practice") or []) if isinstance(p, dict)]
    ex = [] if "example" in hidden else [p for p in prac if p.get("difficulty") == "basic"]
    for p in ex + [p for p in prac if p.get("difficulty") != "basic"]:
        sid = p.get("section") if p.get("section") in sids else ""
        flow[sid].append(_card("PR", p.get("id"), p.get("prompt"), _practice_answer(p)))
    # 문제 칸 — 교재 카드(renderTextbook) + 우리 문제(renderChapterProblems) → orderFlowByLang.
    ps_items = [it for it in ((presolved or {}).get("items") or []) if isinstance(it, dict)]
    ps_ids = {str(it.get("id") or "").strip() for it in ps_items}
    tb = {sid: [] for sid in flow}
    if not ps_items and "textbook" not in hidden:
        los = {lo.get("id"): lo for lo in ch.get("learningObjectives") or [] if isinstance(lo, dict)}
        for it in ((ch.get("textbookProblems") or {}).get("items") or []):
            if not isinstance(it, dict):
                continue
            cands = [it.get("section")] + [x for o in it.get("objectives") or []
                                           for x in (los.get(o) or {}).get("relatedSections") or []]
            sid = next((x for x in cands if x in sids), "")
            tb[sid].append(_card("TB", it.get("ref") or it.get("id"), _tb_prompt(it), _flat(it.get("answer"))))
    flagged = any(it.get("core") is True for it in ps_items)
    seen, count = set(), {}
    for it in ps_items:
        cands = [it.get("section")] + list(it.get("flowSections") or [])
        sid = next((x for x in cands if x in sids), "")
        key = (sid, str(it.get("method") or it.get("id") or "").strip())
        core = (it.get("core") is True) if flagged else key not in seen
        if sid and core and count.get(sid, 0) < PS_CORE_MAX:
            seen.add(key)
            count[sid] = count.get(sid, 0) + 1
            tb[sid].append(_card("TB", "ps-" + str(it.get("id")), _tb_prompt(it), _flat(it.get("answer"))))
    probs = [] if ("problems" in hidden or ch.get("examMode")) else [q for q in (ch.get("problems") or [])
                                                                       if isinstance(q, dict)]
    if view is not None:
        probs = [q for q in probs if str(q.get("examSet")) == view]
    applied_only = view is None
    own = {sid: [] for sid in flow}

    def _tab_tier(q):   # 뷰어 tabTier — 눈금 6 이상(변별 6~7 · 심화 8~10), 눈금 없으면 advanced
        lv = q.get("level")
        if isinstance(lv, (int, float)) and not isinstance(lv, bool):
            return lv >= APPLIED_MIN_LEVEL
        return q.get("difficulty") == "advanced"
    is_v26 = str(ch.get("schemaVersion") or "").strip() == "2.6"
    applied_tab = (not is_v26) and (sum(1 for q in probs if _tab_tier(q)) >= APPLIED_TAB_MIN)
    for i, q in enumerate(probs):
        if applied_only and applied_tab and _tab_tier(q):
            continue
        if q.get("dupOfTextbook") and str(q["dupOfTextbook"]).strip() in ps_ids and not (applied_only and _tab_tier(q)):
            continue
        sid = q.get("section") if q.get("section") in sids else ""
        own[sid].append((i, q))
    for sid in flow:
        qs = sorted(own[sid], key=lambda iq: (1 if flow_lang(iq[1].get("prompt")) == "en" else 0,
                                              _DIFF_RANK.get(iq[1].get("difficulty"), 1),
                                              len(str(iq[1].get("prompt") or "")), iq[0]))
        cards = {lang: [_card("P", q.get("id"), q.get("prompt"), _flat(q.get("answer")))
                        for _, q in qs if (flow_lang(q.get("prompt")) == "en") == (lang == "en")]
                 for lang in ("ko", "en")}
        if tb[sid]:
            tbl = {lang: [c for c in tb[sid] if (flow_lang(c["prompt"]) == "en") == (lang == "en")]
                   for lang in ("ko", "en")}
            # 첫 덩어리 = 우리 한글 문제 감싸개(없으면 첫 한글 교재 카드) → 우리 영문 → 남은 교재 한글 → 교재 영문.
            if cards["ko"]:
                lead = cards["ko"]
            else:
                lead, tbl["ko"] = tbl["ko"][:1], tbl["ko"][1:]
            flow[sid] += lead + cards["en"] + tbl["ko"] + tbl["en"]
        else:
            flow[sid] += cards["ko"] + cards["en"]

    from .checks_content import iter_section_prose_blocks
    streams = {}
    for s in secs:
        sid = s.get("id")
        out = []
        body_parts = [txt for sub, txt in iter_section_prose_blocks(s, ch)
                      if sub != "detailContent" and ".chunks[" not in sub and not sub.startswith("stageAssets[")]
        tail = body_tail("\n\n".join(body_parts))
        if tail:
            out.append(_card("BODY", "본문 꼬리", tail, ""))
        for p in s.get("pitfalls") or []:
            if isinstance(p, dict):
                out.append(_card("PIT", p.get("id"), _flat(p.get("note")), ""))
        if is_v26:
            for wi, wu in enumerate(s.get("warmups") or []):
                if isinstance(wu, dict):
                    out.append(_card("WU", wu.get("id") or ("wu-" + str(wi)),
                                     _flat(wu.get("prompt")), _flat(wu.get("answer"))))
            fm_raw = s.get("firstMove")
            fms = fm_raw if isinstance(fm_raw, list) else ([fm_raw] if isinstance(fm_raw, dict) else [])
            for fi, fm in enumerate(fms):
                if isinstance(fm, dict):
                    out.append(_card("FM", fm.get("id") or ("fm-" + str(fi)),
                                     _flat(fm.get("title")) + "\n" + _flat(fm.get("prompt")),
                                     _v26_fm_answer_text(fm)))
            wes = list(s.get("workedExamples") or []) + ([s["workedExample"]] if isinstance(s.get("workedExample"), dict) else [])
            for wei, we in enumerate(wes):
                if isinstance(we, dict):
                    out.append(_card("WE", we.get("id") or ("we-" + str(wei)),
                                     _flat(we.get("given") or we.get("prompt")),
                                     _v26_we_answer_text(we)))
        cks = [c for c in s.get("comprehensionChecks") or [] if isinstance(c, dict)]
        recall = [c for c in cks if c.get("stage") == "recall"]
        later = [c for c in cks if c.get("stage") != "recall"]
        mk = lambda c: dict(_card("CC", c.get("id"), _flat(c.get("prompt")), _flat(c.get("answer"))), check=c)
        out += [mk(c) for c in recall]
        out += flow.get(sid, [])
        out += [mk(c) for c in later]
        streams[sid] = out
    streams[""] = flow[""]
    return streams


def body_tail(content):
    """본문 마지막 산문 문단 — 식 한 줄 · :::블록 표지 · 절 예제(> · ??) · 표 · 굵은 소제목 한 줄은 건너뛴다."""
    for para in reversed(str(content or "").split("\n\n")):
        p = para.strip()
        if not p or p.startswith(":::") or p.startswith(">") or p.startswith("??") or p.startswith("|"):
            continue
        if re.fullmatch(r"\\[(\[].*\\[)\]]", p, re.S) or re.fullmatch(r"\*\*[^*]+\*\*", p):
            continue
        if len(_HANGUL.findall(p)) < 10:
            continue
        return p
    return ""


# ── 판정 ────────────────────────────────────────────────────────────────────────────────────

def _pos(stream, card):
    return next(i for i, c in enumerate(stream) if c is card)


def _slot_pair(cc, card, groups, cc_below=False):
    """⑴ 판정 — (맞은 핵심어, 맞은 개념어) 또는 None.

    핵심어 쪽은 둘 중 하나: ⓐ 카드 **답 칸**에 핵심어 하나 이상(카드가 체크와 같은 것을 묻는다) ⓑ 체크가 카드 **아래**에 있고
    카드 지문 · 답을 합쳐 핵심어 절반 이상(둘 이상)이 이미 나온다(카드가 아래 체크의 답을 먼저 보여 준다).
    """
    kws = check_keywords(cc["check"])
    if not kws or not (card["answer"] or card["prompt"]):
        return None
    na = norm(card["answer"])
    slot = [k for k in kws if card["answer"] and keyword_in(k, card["answer"], groups, na)]
    if not slot and cc_below and len(kws) >= 2:
        both = card["prompt"] + "\n" + card["answer"]
        nboth = norm(both)
        seen = [k for k in kws if keyword_in(k, both, groups, nboth)]
        if len(seen) >= 2 and 2 * len(seen) >= len(kws):
            slot = seen
    if not slot:
        return None
    nslot = {norm(k) for k in slot}
    concept = []
    for g in concept_groups(cc["prompt"], groups):
        if any(f[0] == "ko" and (f[1] in nslot or any(f[1] in s or s in f[1] for s in nslot)) for f in g):
            continue
        np_ = norm(card["prompt"])
        got = [f[1] for f in sorted(g) if form_in(f, card["prompt"], np_)]
        if got:
            concept.append(got[0])
    if not concept:
        # ⓒ 개념어 사전에 없는 물음이라도, 체크의 핵심어 **전부**가 카드 답 칸에 있고 하나하나가 흔한 낱말이 아니면
        #   (한글 세 글자 이상 · 10 넘는 수) 같은 답을 두 번 묻는 것이다 — 첫 실행에서 사전 누락으로 빠진 실례:
        #   공수2 ch12 cc-m212-3-recall ↔ ch12-p09 「코사인 급수」 · 응유 ch09 cc-09-4-recall ↔ ch09-p07 「역압력구배」.
        #   두 글자 낱말(벡터 · 중심 · 밀도)은 다른 물음의 답에도 흔히 끼어 이 길로는 안 센다.
        if card["answer"] and slot == kws and all(_specific(k) for k in kws):
            return slot, ["답 전부"]
        # ⓓ 목록 답 — 핵심어 셋 이상이 **전부** 카드 답 칸에 있고 과반이 흔한 낱말이 아니면 같은 목록을 두 번 묻는 것이다.
        #   두 글자 낱말 하나(「인성」)가 ⓒ 를 통째로 꺼 기공 ch22 cc-22-1-recall ↔ 교재 22.1 「공구 재료 다섯 성질」이
        #   연달아 나왔다(2026-11-29 사용자 「똑같은거 2번 나오는거 연달아 · 전에 몇차례 지적했던거」). 문턱 셋: 둘이면
        #   「벡터 · 크기」 같은 흔한 짝이 우연히 맞는다(ⓒ 주석의 두 글자 낱말 오탐).
        if card["answer"] and slot == kws and len(kws) >= LIST_ANSWER_MIN and 2 * sum(map(_specific, kws)) > len(kws):
            return slot, ["목록 답 전부"]
        return None
    return slot, concept


def _specific(kw):
    nk = norm(kw)
    num = _num_kw(nk)
    if num is not None:
        return not _trivial(float(num))
    return len(re.sub(r"[^가-힣a-z]", "", nk)) >= 3


def _trivial(v):
    """10 이하 정수 — 계수 · 차수 · 소문항 번호 · 행렬 칸으로 어디에나 나와 같은 수로 셀 근거가 못 된다.

    첫 실행(2026-11-27)에서 공학수학 장들이 「답 2 · 주어진 수 0,1,2 같음」 으로 21건 걸렸다 — 다른 식에서 우연히 같은 작은 정수다.
    """
    return float(v).is_integer() and abs(v) <= 10


def _same_answer(a, b):
    """⑶ 판정 — 겹친 근거 글 또는 None. a · b 는 카드."""
    small, large = sorted((a, b), key=lambda c: len(norm(c["answer"])))
    ns, nl = norm(small["answer"]), norm(large["answer"])
    if not ns:
        return None
    if not re.search(r"\d", ns):
        return ("글 답 「%s」" % small["answer"].strip()[:30]) if len(ns) >= WORD_ANSWER_MIN and ns in nl else None
    vs, vl = answer_numbers(small["answer"]), answer_numbers(large["answer"])
    vs = {v for v in vs if not _trivial(v)}
    if not vs or not vs <= vl:
        return None
    gs, gl = answer_numbers(small["prompt"]), answer_numbers(large["prompt"])
    gs = {v for v in gs if not _trivial(v)}
    if len(gs) < GIVEN_NUMS_MIN or not gs <= gl:
        return None                          # 정상 수치 드릴 — 주어진 수가 다르다(독스트링 ⑶)
    return "수치 답 %s · 주어진 수 %s 같음" % (",".join("%g" % v for v in sorted(vs)[:4]),
                                         ",".join("%g" % v for v in sorted(gs)[:5]))


def overlap_rows(ch, ch_path=None, presolved=None):
    """[(종류, 절, 위 카드 id, 아래 카드 id, 근거)] — 판정 넷. 순수 함수(presolved 주입 가능)."""
    if presolved is None:
        presolved = _presolved(ch, ch_path)
    extra = [_tb_prompt(it) for it in ((presolved or {}).get("items") or []) if isinstance(it, dict)]
    groups = term_groups(ch, extra)
    rows, seen = [], set()

    def add(row):
        if row[:4] not in seen:
            seen.add(row[:4])
            rows.append(row)
    for view in _views(ch):
        for sid, st in section_streams(ch, ch_path, presolved, view).items():
            ccs = [c for c in st if c["kind"] == "CC"]
            fl = [c for c in st if c["kind"] in ("P", "PR", "TB")]
            for cc in ccs:
                for card in fl:
                    up, lo = sorted((cc, card), key=lambda c: _pos(st, c))
                    hit = _slot_pair(cc, card, groups, cc_below=lo is cc)
                    if hit:
                        add(("%s↔CC" % card["kind"], sid, up["id"], lo["id"],
                             "답 칸 「%s」 + 지문 개념어 「%s」" % (" / ".join(hit[0]), " / ".join(hit[1]))))
            # ⑵ 본문 바로 다음 체크 · 잘 놓쳐요 바로 다음 체크(PIT→CC).
            body = [c for c in st if c["kind"] == "BODY"]
            pits = [c for c in st if c["kind"] == "PIT"]
            recall = [c for c in ccs if c["check"].get("stage") == "recall"]
            first = recall[0] if recall else (ccs[0] if ccs and not [c for c in st if c["kind"] in
                                                                     ("P", "PR", "TB", "DERIV")] else None)
            if first is not None:
                kws = check_keywords(first["check"])
                if kws:
                    if body and not pits:
                        nb = norm(body[0]["prompt"])
                        if all(keyword_in(k, body[0]["prompt"], groups, nb) for k in kws):
                            add(("본문꼬리→CC", sid, "본문 꼬리", first["id"],
                                 "핵심어 「%s」 를 본문 마지막 문단이 먼저 말함" % " / ".join(kws)))
                    for pit in pits:
                        np_ = norm(pit["prompt"])
                        if all(keyword_in(k, pit["prompt"], groups, np_) for k in kws):
                            add(("PIT→CC", sid, pit["id"], first["id"],
                                 "핵심어 「%s」 를 잘 놓쳐요가 먼저 말함" % " / ".join(kws)))
            # ⑶ 흐름 카드끼리 · 체크끼리.
            for i, a in enumerate(fl):
                for b in fl[i + 1:]:
                    why = _same_answer(a, b)
                    if why:
                        add(("P↔P", sid, a["id"], b["id"], "%s↔%s %s" % (a["kind"], b["kind"], why)))
            for i, a in enumerate(ccs):
                for b in ccs[i + 1:]:
                    ka = sorted(norm(k) for k in a["check"].get("gradingKeywords") or [] if norm(k))
                    kb = sorted(norm(k) for k in b["check"].get("gradingKeywords") or [] if norm(k))
                    na, nb2 = norm(a["answer"]), norm(b["answer"])
                    if (ka and ka == kb) or (len(na) >= 4 and na == nb2):
                        add(("CC↔CC", sid, a["id"], b["id"], "핵심어 「%s」" % " / ".join(
                            a["check"].get("gradingKeywords") or [a["answer"][:30]])))
    # ⑷ dupOfTextbook.
    if presolved is not None or ch_path is None:
        have = {str(it.get("id") or "").strip() for it in ((presolved or {}).get("items") or [])
                if isinstance(it, dict)}
        for q in ch.get("problems") or []:
            if isinstance(q, dict) and q.get("dupOfTextbook") and str(q["dupOfTextbook"]).strip() not in have:
                add(("dupOfTextbook", q.get("section") or "", q.get("id"), str(q["dupOfTextbook"]),
                     "교재풀이에 없는 번호 — 뷰어가 흐름에서 못 빼 복제가 그대로 보임"))
    # ⑸ v2.6 비계 진행 · 중복 · 쌍둥이 태그(WU↔PR · FM↔PR · WE↔PR · TWIN-R).
    if str(ch.get("schemaVersion") or "").strip() == "2.6":
        for row in v26_scaffolding_rows(ch):
            add(row)
    return rows


# ── v2.6 비계 진행(Scaffolding Progression) · 중복 · 쌍둥이 태그 ──────────────────────────────

_V26_CALC_ASK_RE = re.compile(
    r"(얼마|구하|계산하|구해|어림하|산정하|값은|값[을를]\s*구"
    r"|몇\s*(?:%|°C|K|mm|cm|m|MPa|GPa|kPa|Pa|N|kN|MN|J|kJ|W|s|min|h|rpm|g|kg|개|도|rad|L|cc|달러|원)"
    r"|(?:응력|계수|힘|길이|시간|속도|수명|진동수|변형률|면적|부피|질량|온도|압력|하중|토크|동력|비|반지름|반경|지름|여유|개수|비용|원자량|분자량|분율|중합도|밀도|저항|저항률|비저항|두께|폭|깊이|각|율|해|근|값)[은는]\s*\?)"
)
_V26_NUM_UNIT_RE = re.compile(
    r"\d+(?:\.\d+)?\s*(?:\\,)?\s*(?:\\mathrm\{)?(?:mm|cm|m|μm|nm|MPa|GPa|kPa|Pa|N|kN|MN|kg|g|°C|K|%|rpm|min|h|s|rad|°|J|kJ|W|Hz|V|A|Ω|mol|amu|g/mol|L/min|cc/h|m/s|m/min|mm/min|mm/s|mm/rev|kg/m|g/cm|wt%|달러)"
)
_V26_YESNO_END_RE = re.compile(r"(?:맞나요|되나요|있나요|벌어지나요|걸리나요|파괴하나요|쪽은|어느\s*쪽|어디인가요)\s*\??\s*$")
_V26_KO_TAIL_RE = re.compile(r"(?:에서|으로|까지|부터|이란|이며|이고|이다|입니다|합니다|됩니다|시오|세요|나요|은|는|이|가|을|를|의|에|와|과|도|로|만|들)$")
_V26_WU_STOP = frozenset({
    "때문", "가장", "먼저", "경우", "다음", "구하", "고르", "단계", "방법", "사용", "계산", "문제", "대한",
    "에서", "으로", "입니다", "합니다", "됩니다", "있는", "없는", "하는", "때는", "이유", "조건", "선택",
    "판단", "각각", "아래", "칸을", "채우", "쓰시", "답하", "구하시오", "구하세요", "쓰세요", "고르시오",
    "얼마", "어느", "어떤", "무엇", "값은", "같은", "다른", "하나", "모두", "가지", "사이", "이상", "이하",
    "보다", "위해", "통해", "따라", "대해", "결과", "일때", "하면", "때의", "구한", "주어진", "단위", "크기",
    "최대", "최소", "처음", "최종", "전체", "평균", "고유", "일반", "특수", "기준", "약", "곧", "때",
    "금속", "합금", "재료", "시편", "부품", "계수", "온도", "시간", "비례", "놓여", "반복", "단위당",
    "응력", "변형률", "판", "원", "선", "두", "한", "세", "네", "몇", "수",
})
_V26_WU_PHYS = frozenset({
    "응력", "변형률", "계수", "온도", "시간", "저항", "저항률", "비저항", "전단", "인장", "압축",
    "연신율", "푸아송비", "항복", "인발", "균열", "크리프", "공액선", "분율", "중합도", "분자량",
    "원자량", "동위원소", "단위정", "펀칭", "펀치력", "압출", "연삭", "재료제거율", "고유값",
    "특성방정식", "행렬", "행렬식", "역행렬", "초기조건", "일반해", "수렴반지름", "고유진동수",
    "공진", "완성", "건조", "소성", "벽돌", "공중합체", "인서트", "생산개수", "공구비", "절삭유",
    "스프루", "단면적", "유효", "반경비", "임계", "이완", "탄력", "안전", "허용", "고무",
})
_V26_WU_WEAK_PAIRS = frozenset({
    frozenset({"응력", "계수"}),
    frozenset({"시간", "온도"}),
    frozenset({"응력", "변형률"}),
    frozenset({"변형률", "계수"}),
    frozenset({"온도", "계수"}),
})
_V26_FM_STOP = frozenset({
    "때문", "가장", "먼저", "경우", "다음", "구하", "고르", "단계", "방법", "사용", "계산", "문제", "대한",
    "에서", "으로", "입니다", "합니다", "됩니다", "있는", "없는", "하는", "때는", "이유", "조건", "선택",
    "판단", "각각", "아래", "칸을", "채우", "쓰시", "답하", "구하시오", "구하세요", "쓰세요", "고르시오",
    "판정", "사슬", "얼마", "어느", "어떤", "무엇", "크기", "같은", "다른", "하나", "모두", "가지",
    "사이", "이상", "이하", "보다", "위해", "통해", "따라", "대해", "결과", "성질", "전략", "대책",
    "기준", "방향", "변경", "없이", "제안", "거의", "바로", "함께", "때", "두", "한", "세", "네",
    "부품", "공정", "재료", "합금", "금속", "시편", "작은", "큰", "높은", "낮은", "조합",
})


def _v26_ko_toks(text, stop):
    s = re.sub(r"\\[A-Za-z]+", " ", str(text or ""))
    out = set()
    for w in re.findall(r"[가-힣]{2,}", s):
        w = _V26_KO_TAIL_RE.sub("", w)
        if len(w) >= 2 and w not in stop:
            out.add(w)
    return out


def _v26_phys_toks(text):
    s = re.sub(r"\\[A-Za-z]+", " ", str(text or ""))
    out = set()
    for w in re.findall(r"[가-힣]{2,}", s):
        w = _V26_KO_TAIL_RE.sub("", w)
        if w in _V26_WU_PHYS:
            out.add(w)
    return out


def _v26_formula_syms(text):
    t = str(text or "")
    for uni, tex in (("ε", r"\varepsilon"), ("ρ", r"\rho"), ("ν", r"\nu"), ("ω", r"\omega")):
        t = t.replace(uni, " " + tex + " ")
    syms = set()
    for m in re.findall(r"\\(?:varepsilon|epsilon|rho|nu|omega_0|omega_\{0\})\b", t):
        syms.add(m.replace("{0}", "0").replace("epsilon", "varepsilon"))
    for m in re.findall(r"\b(?:DP|MRR|LDR|TS|EL|RA|K_t|K_\{t\}|K_Ic|K_\{Ic\}|S_\{ut\}|S_ut|T_m|T_\{m\}|M_n|M_w|W_L|L_b|U_r|U_\{r\}|r_0)\b", t):
        syms.add(m.replace("{", "").replace("}", ""))
    return syms


def _v26_fm_answer_text(fm):
    parts = []
    if not isinstance(fm, dict):
        return ""
    for k in ("okMsg", "why", "explain", "answer", "conclusion"):
        if fm.get(k):
            parts.append(str(fm[k]))
    for sk, ak in (("slot1", "ans1"), ("slot2", "ans2")):
        if isinstance(fm.get(sk), list):
            for opt in fm[sk]:
                if isinstance(opt, dict) and (opt.get("id") == fm.get(ak) or opt.get("correct")):
                    parts.append(str(opt.get("label") or opt.get("text") or ""))
                elif isinstance(opt, str) and opt == fm.get(ak):
                    parts.append(opt)
    if isinstance(fm.get("steps"), list):
        for st in fm["steps"]:
            parts.append(_flat(st))
    return "\n".join(p for p in parts if p)


def _v26_we_answer_text(we):
    parts = []
    if not isinstance(we, dict):
        return ""
    for st in we.get("steps") or []:
        if isinstance(st, dict):
            a = st.get("ans") or st.get("answer")
            if a:
                parts.append(_flat(a))
    if we.get("answer"):
        parts.append(_flat(we.get("answer")))
    return "\n".join(p for p in parts if p)


_V26_MATH_SPAN_RE = re.compile(r"\\\((.+?)\\\)|\\\[(.+?)\\\]|\$\$(.+?)\$\$", re.S)


def _v26_norm_eq(eq):
    s = str(eq or "")
    s = re.sub(r"\\(?:left|right|displaystyle|mathrm|text|operatorname)\b", "", s)
    s = s.replace(r"\dfrac", r"\frac").replace(r"\tfrac", r"\frac")
    s = re.sub(r"\\[,;! ]|\s+", "", s)
    return s


def _v26_extract_eqs(obj):
    raw = []
    if isinstance(obj, dict):
        for k in ("eq", "equation", "latex"):
            if isinstance(obj.get(k), str) and obj[k].strip():
                raw.append(obj[k])
        if isinstance(obj.get("equations"), list):
            for e in obj["equations"]:
                if isinstance(e, str) and e.strip():
                    raw.append(e)
        for st in obj.get("steps") or []:
            if isinstance(st, dict):
                for k in ("eq", "equation", "latex"):
                    if isinstance(st.get(k), str) and st[k].strip():
                        raw.append(st[k])
                if isinstance(st.get("equations"), list):
                    for e in st["equations"]:
                        if isinstance(e, str) and e.strip():
                            raw.append(e)
    for m in _V26_MATH_SPAN_RE.finditer(_flat(obj)):
        raw.append(m.group(1) or m.group(2) or m.group(3) or "")
    out = set()
    for r in raw:
        n = _v26_norm_eq(r)
        if len(n) >= 8 and ("=" in n or r"\frac" in n):
            out.add(n)
    return out


def _v26_wg_we_overlap(wg, we):
    """같은 절의 workedGuide 와 workedExample 간 제목·수치·수식 중복을 판정한다. 순수 함수."""
    t1, t2 = norm(wg.get("title") or ""), norm(we.get("title") or "")
    if t1 and t2:
        if min(len(t1), len(t2)) >= 6 and (t1 == t2 or t1 in t2 or t2 in t1):
            return "제목 겹침 「%s」" % str(wg.get("title") or "")[:36]
        tk1 = _v26_ko_toks(wg.get("title"), _V26_WU_STOP)
        tk2 = _v26_ko_toks(we.get("title"), _V26_WU_STOP)
        if tk1 and tk2:
            shared = tk1 & tk2
            if len(shared) >= 3 or (len(shared) >= 2 and len(shared) >= 0.6 * min(len(tk1), len(tk2))):
                return "제목 핵심어 겹침(%s)" % ", ".join(sorted(shared)[:4])

    wg_card = _card("WG", wg.get("id") or "wg",
                    _flat(wg.get("given") or wg.get("prompt") or wg.get("problem") or wg.get("title")),
                    _v26_we_answer_text(wg))
    we_card = _card("WE", we.get("id") or "we",
                    _flat(we.get("given") or we.get("prompt") or we.get("title")),
                    _v26_we_answer_text(we))
    why = _same_answer(wg_card, we_card)
    if why:
        return why
    wg_nums = {v for v in answer_numbers(_flat(wg)) if not _trivial(v)}
    we_nums = {v for v in answer_numbers(_flat(we)) if not _trivial(v)}
    shared_nums = wg_nums & we_nums
    if len(shared_nums) >= GIVEN_NUMS_MIN:
        return "동일 수치 %s 중복" % ",".join("%g" % v for v in sorted(shared_nums)[:5])

    shared_eqs = _v26_extract_eqs(wg) & _v26_extract_eqs(we)
    if shared_eqs:
        return "동일 수식 중복(%s)" % sorted(shared_eqs)[0][:36]
    return None


def _v26_is_single_blank_pr(pr):
    blanks = pr.get("blanks") or []
    return len(blanks) == 1 or str(pr.get("stage") or "") == "single_blank"


def _v26_is_numeric_plugin_warmup(wu):
    p = str(wu.get("prompt") or "").strip()
    a = str(wu.get("answer") or "").strip()
    if _V26_YESNO_END_RE.search(p):
        return False
    if not _V26_CALC_ASK_RE.search(p):
        return False
    if re.search(r"몇\s*배(?:가|로|인|차이)?", p) and not _V26_NUM_UNIT_RE.search(p):
        return False
    p_nums = answer_numbers(p)
    a_nums = answer_numbers(a)
    if not p_nums or not a_nums:
        return False
    has_unit = bool(_V26_NUM_UNIT_RE.search(p))
    has_eq_ans = ("=" in a) or ("×" in a) or ("/" in a) or ("\\frac" in a)
    non_triv_a = [v for v in a_nums if not (float(v).is_integer() and abs(v) <= 3)]
    if has_unit and (has_eq_ans or non_triv_a or len(p_nums) >= 2):
        return True
    if len(p_nums) >= 2 and has_eq_ans and non_triv_a:
        return True
    return False


def _v26_wu_matches_sb_pr(wu, pr):
    wt = _flat(wu.get("title")) + " " + _flat(wu.get("prompt")) + " " + _flat(wu.get("answer"))
    pt = _flat(pr.get("prompt")) + " " + " ".join(
        _flat(b.get("hint")) + " " + _flat(b.get("answer"))
        for b in (pr.get("blanks") or []) if isinstance(b, dict)
    )
    shared_ko = (_v26_ko_toks(wt, _V26_WU_STOP) & _v26_ko_toks(pt, _V26_WU_STOP)) | (
        _v26_phys_toks(wt) & _v26_phys_toks(pt)
    )
    s_w, s_p = _v26_formula_syms(wt), _v26_formula_syms(pt)
    if len(shared_ko) >= 2 and frozenset(shared_ko) not in _V26_WU_WEAK_PAIRS:
        return sorted(shared_ko)[:6]
    if len(shared_ko) >= 1 and (s_w & s_p):
        return sorted(shared_ko | (s_w & s_p))[:6]
    return []


def _v26_is_qualitative_pr(pr):
    blanks = pr.get("blanks") or []
    if not blanks:
        return False
    ans_all = " ".join(str(b.get("answer") or "") for b in blanks if isinstance(b, dict))
    ko_chars = len(_HANGUL.findall(ans_all))
    # 서술·판정 빈칸만 대상 — 수치 답(분수·소수·실수 포함)이 들어 있는 빈칸은 계산 문항으로 본다
    has_math_num = any(not _HANGUL.search(str(b.get("answer") or "")) and re.search(r"\d", str(b.get("answer") or ""))
                       for b in blanks if isinstance(b, dict))
    nums = [v for v in answer_numbers(ans_all) if not _trivial(v)]
    return ko_chars >= 6 and not nums and not has_math_num


def v26_scaffolding_rows(ch):
    """v2.6 비계 진행 · 중복 · 쌍둥이 태그 판정 4종 — [(종류, 절, 위 id, 아래 id, 근거)]. 순수 함수.

    재는 것:
      (a) WU↔PR: 같은 절에 1칸 빈칸(single_blank) practice 가 이미 있는데 같은 공식·물리량의 수치 대입 계산을 묻는 warmup.
      (b) FM↔PR: 같은 절 firstMove 전략 판정과 정성적 process_fill/practice 가 같은 판정 규칙을 중복 출제.
      (c) WE↔PR: 같은 절 workedExample(s) 와 practice 가 동일한 주어진 수(2개 이상)와 답을 중복 사용.
      (d) TWIN-R: 장 내 practice 에 X 와 X-r 이 함께 있는데 X-r 에 reserveTwin: true 가 누락.
    """
    if str(ch.get("schemaVersion") or "").strip() != "2.6":
        return []
    rows = []
    secs = [s for s in ((ch.get("theory") or {}).get("sections") or [])
            if isinstance(s, dict) and not s.get("chapterSummary")]
    pr_list = [p for p in (ch.get("practice") or []) if isinstance(p, dict)]
    pr_by_sec = {}
    pr_ids = set()
    for p in pr_list:
        pid = str(p.get("id") or "")
        if pid:
            pr_ids.add(pid)
        pr_by_sec.setdefault(str(p.get("section") or ""), []).append(p)

    # (d) TWIN-R: X 와 X-r 쌍둥이 중 reserveTwin: true 미태그
    for p in pr_list:
        pid = str(p.get("id") or "")
        if pid.endswith("-r") and pid[:-2] in pr_ids and p.get("reserveTwin") is not True:
            rows.append((
                "TWIN-R", str(p.get("section") or ""), pid[:-2], pid,
                "[쌍둥이 미태그 TWIN-R] 2회독 변형 문항 '" + pid + "' 에 reserveTwin: true 필수"
            ))

    for s in secs:
        sid = str(s.get("id") or "")
        # (e) WG↔WE: 1 📖 강의·이해 workedGuide 와 2 ⚡ 문제 훈련 workedExample 중복 차단
        wg_raw = s.get("workedGuide")
        wgs = wg_raw if isinstance(wg_raw, list) else ([wg_raw] if isinstance(wg_raw, dict) else [])
        wes_all = list(s.get("workedExamples") or []) + ([s["workedExample"]] if isinstance(s.get("workedExample"), dict) else [])
        for wgi, wg in enumerate(wgs):
            if not isinstance(wg, dict):
                continue
            wg_id = str(wg.get("id") or ("wg-" + str(wgi)))
            for wei, we in enumerate(wes_all):
                if not isinstance(we, dict):
                    continue
                we_id = str(we.get("id") or ("we-" + str(wei)))
                why = _v26_wg_we_overlap(wg, we)
                if why:
                    rows.append((
                        "WG↔WE", sid, wg_id, we_id,
                        "[대표예제 중복 WG↔WE] workedGuide와 workedExample 중복 — " + why
                    ))
        prs = pr_by_sec.get(sid, [])
        if not prs:
            continue

        # (a) WU↔PR: 비계 역전
        sbs = [p for p in prs if _v26_is_single_blank_pr(p)]
        if sbs:
            for wi, wu in enumerate(s.get("warmups") or []):
                if not isinstance(wu, dict) or not _v26_is_numeric_plugin_warmup(wu):
                    continue
                for pr in sbs:
                    matched = _v26_wu_matches_sb_pr(wu, pr)
                    if matched:
                        rows.append((
                            "WU↔PR", sid, str(wu.get("id") or ("wu-" + str(wi))), str(pr.get("id") or ""),
                            "[비계 역전 WU↔PR] 같은 절 1칸 연습과 동일 공식 수치 대입 워밍업(" + ", ".join(matched[:4]) + ") — 무계산 개념·부호·극한 직관 문답으로 전환할 것"
                        ))
                        break

        # (b) FM↔PR: 전략 중복
        fm_raw = s.get("firstMove")
        fms = fm_raw if isinstance(fm_raw, list) else ([fm_raw] if isinstance(fm_raw, dict) else [])
        for fi, fm in enumerate(fms):
            if not isinstance(fm, dict):
                continue
            fm_ans_txt = _v26_fm_answer_text(fm)
            fm_all_txt = _flat(fm.get("title")) + " " + _flat(fm.get("prompt")) + " " + fm_ans_txt
            fm_all_toks = _v26_ko_toks(fm_all_txt, _V26_FM_STOP)
            fm_ans_toks = _v26_ko_toks(fm_ans_txt, _V26_FM_STOP)
            if len(fm_all_toks) < 3:
                continue
            for pr in prs:
                if not _v26_is_qualitative_pr(pr):
                    continue
                pr_ans_txt = " ".join(str(b.get("answer") or "") for b in (pr.get("blanks") or []) if isinstance(b, dict))
                pr_all_txt = _flat(pr.get("prompt")) + " " + pr_ans_txt
                shared_all = fm_all_toks & _v26_ko_toks(pr_all_txt, _V26_FM_STOP)
                shared_ans = fm_ans_toks & _v26_ko_toks(pr_ans_txt, _V26_FM_STOP)
                if len(shared_all) >= 4 and len(shared_ans) >= 2:
                    rows.append((
                        "FM↔PR", sid, str(fm.get("id") or ("fm-" + str(fi))), str(pr.get("id") or ""),
                        "[전략 중복 FM↔PR] 첫 수 잡기와 동일 정성 판정 반복(" + ", ".join(sorted(shared_ans)[:5]) + ") — 중복 해소 또는 정량 트레이드오프 승격 필요"
                    ))

        # (c) WE↔PR: 예제 중복
        wes = list(s.get("workedExamples") or []) + ([s["workedExample"]] if isinstance(s.get("workedExample"), dict) else [])
        for wei, we in enumerate(wes):
            if not isinstance(we, dict):
                continue
            we_card = _card("WE", we.get("id") or ("we-" + str(wei)),
                            _flat(we.get("given") or we.get("prompt")), _v26_we_answer_text(we))
            for pr in prs:
                pr_card = _card("PR", pr.get("id"), pr.get("prompt"), _practice_answer(pr))
                why = _same_answer(we_card, pr_card)
                if why:
                    rows.append((
                        "WE↔PR", sid, we_card["id"], pr_card["id"],
                        "[예제 중복 WE↔PR] 같은 절 예제와 동일 수치·답 복제 — " + why
                    ))
    return rows


def v26_scaffolding_issues(ch):
    """v2.6 비계 진행 · 중복 · 쌍둥이 태그 신고 문구 — checks_content.v26_chapter_issues 에서 호출 가능."""
    return ["[card_overlap_v2 %s] %s: %s ↔ %s — %s" % (k, sid or "이 장 전체", up, lo, why)
            for k, sid, up, lo, why in v26_scaffolding_rows(ch)]


def lint_issues(ch, ch_path, presolved=None):
    """빌드 lint 신고 문구 — `GATE_ON` 이면 error, 아니면 경고(후보). 면제 장부를 읽지 않는다."""
    return ["[card_overlap_v2 %s] %s: %s ↔ %s — %s" % (k, sid or "이 장 전체", up, lo, why)
            for k, sid, up, lo, why in overlap_rows(ch, ch_path, presolved)]
