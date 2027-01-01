# -*- coding: utf-8 -*-
"""데이터 필드 속 자백(「아직 안 그렸다」·「보류」·「나중에」…)을 찾는 순수 함수 묶음.

부르는 쪽 둘: 감사 `tools/audit_stale.py`(전수 재고) · 빌드 래칫 `checks_content.data_confession_issues`.
같은 자를 두 벌 두면 갈린다 — 낱말 목록과 필드 종류 판정은 여기 한 곳에만 둔다.

열린 날 2026-11-20 — 기계요소설계 ch10 `noTheoryDiagramReason` 이 「☞ 아직 안 그렸다는 뜻」이라고 스스로
적었는데 검사는 사유 칸이 비었나만 봐서 2026-09-09 부터 방치됐다(사용자 「방치된거 없는지」).

재는 것: JSON 의 모든 문자열 값에서 미룸 낱말. 필드 종류는 열쇠 경로로 가른다 — 제작 메모(사유·면제·노트·판정)와
  독자 본문을 따로 센다. 독자 본문의 「아직 안 배운」 같은 일상어는 미룸이 아니라서 래칫은 메모 칸만 본다.
문턱: 「대기」는 대기압·대기 중과 겹쳐 「판정 대기 · 사용자 대기 · 대기열」 꼴만 센다.
못 보는 것: 낱말 없이 미룬 문장(「다음 배치에서 그린다」) · 낱말이 있으나 이미 끝난 일을 회고하는 문장(사람 판정).
"""
import re

# (표시 이름, 정규식) — 표시 이름이 기준선 열쇠에 들어가므로 바꾸면 기준선도 같이 바뀐다.
CONFESSION_WORDS = (
    ("아직 안", r"아직\s*안(?=\s|[가-힣])"),
    ("아직 못", r"아직\s*못"),
    ("안 그렸", r"안\s*그렸"),
    ("미이행", r"미이행"),
    ("나중에", r"나중에"),
    ("TODO", r"\bTODO\b|\bFIXME\b"),
    ("보류", r"보류"),
    ("추후", r"추후"),
    ("손으로", r"손으로"),
    ("미작성", r"미작성"),
    ("미구현", r"미구현"),
    ("미착수", r"미착수"),
    ("대기", r"(?:판정|사용자|승인|확인|검수|회신|응답|외부)\s*대기|대기열"),
)
_WORD_RES = tuple((name, re.compile(pat)) for name, pat in CONFESSION_WORDS)
# 독자 본문에서도 미룸으로 읽는 낱말 — 일상어로 쓸 일이 없다.
STRONG_WORDS = frozenset(("안 그렸", "TODO", "미구현", "미작성", "미이행", "미착수"))

# 제작 메모로 읽는 열쇠 — 경로 가운데 하나라도 맞으면 메모 칸이다.
# 맨 `note` 는 뺀다 — pitfalls[].note 는 뷰어가 「잘 놓쳐요」 본문으로 그린다(첫 실행에서 메모로 잘못 셌다).
_MEMO_KEY = re.compile(
    r"(?i)(reason|waiver|memo|todo|status|verdict|judg|hold|pending|basis|sourceRef|source$|"
    r"설명|판정|사유|면제)|[a-z]Note$|^_")
# 장 JSON 이 아닌 data 파일(판정표·레시피·교재 기준판)은 통째로 제작 파일이다.
_CHAPTER_FILE = re.compile(r"^(?:retired-)?ch\d{2}\.json$|^sol-ch\d{2}")
DATE_RE = re.compile(r"(20\d\d)-(\d\d)-(\d\d)")


def confession_words(text):
    """문자열 하나에서 걸린 [(표시 이름, 시작 위치)]. 순수 함수."""
    out = []
    for name, rx in _WORD_RES:
        m = rx.search(text or "")
        if m:
            out.append((name, m.start()))
    return out


def field_kind(path_keys, file_name):
    """'메모' 또는 '본문'. path_keys 는 dict 열쇠만(목록 번호 제외). 순수 함수."""
    if not _CHAPTER_FILE.search(file_name or ""):
        return "메모"
    return "메모" if any(_MEMO_KEY.search(k) for k in path_keys) else "본문"


def walk_strings(node, path="", keys=()):
    """(경로 글자, 열쇠 튜플, 문자열) 을 낸다. 경로 꼴 `theory.sections[3].noDiagramReason`."""
    if isinstance(node, dict):
        for k, v in node.items():
            p = (path + "." + k) if path else k
            yield from walk_strings(v, p, keys + (k,))
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from walk_strings(v, "%s[%d]" % (path, i), keys)
    elif isinstance(node, str):
        yield path, keys, node


def first_date(text):
    m = DATE_RE.search(text or "")
    return m.group(0) if m else ""


def snippet(text, at, width=40):
    s = max(0, at - width)
    out = (text[s:at + width]).replace("\n", " ")
    return ("…" if s else "") + out + ("…" if at + width < len(text) else "")


def confession_hits(data, file_name):
    """JSON 하나의 자백 [dict(path, kind, word, date, text, at)]. 한 문자열에 낱말이 여럿이면 낱말마다 한 줄."""
    out = []
    for path, keys, text in walk_strings(data):
        for word, at in confession_words(text):
            out.append({"path": path, "kind": field_kind(keys, file_name), "word": word,
                        "date": first_date(text), "text": text, "at": at})
    return out


def baseline_key(subject_file, hit):
    """기준선 한 줄 — `<과목>/<파일>\\t<경로>\\t<낱말>`."""
    return subject_file + "\t" + hit["path"] + "\t" + hit["word"]
