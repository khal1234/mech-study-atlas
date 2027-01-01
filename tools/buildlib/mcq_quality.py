# -*- coding: utf-8 -*-
"""단독 퀴즈 HTML·문항 JSON의 고변별력 객관식·<보기>·O/X·서술형 품질 불변식을 검사한다.

무엇을 재나:
  1. <보기> 5지선다 조합 매트릭스의 죽은 보기(0/N)·공짜 보기(N/N)·4:1 빈도 노출·1개 조기 확정·2보기 경합 생존율·세트 다수결 찍기 누설.
  2. 구인 무관 메타·공부 조언투 진술 및 거짓 명제 자기폭로 단정어·태만 갈음어, 참/거짓 양방향 어조(완곡어 vs 한정·단절어) 온도차 편중.
  3. 선지 앞머리 접두 라벨 비대칭, 발문 정답 개수 스포일러, 문항/보기 내부 정반대 대칭 진술 쌍(A vs ¬A) 노출.
  4. 복수 판별 정답 개수 획일화 및 단일 선택 정답 선지의 길이비·최장/최단 순위 편중, 5지선다 번호 분포·동적 셔플 누락.
  5. 단독 O/X 진위형의 정답 비율 쏠림(>70%)·동일 답 5연속·전 구간 교대(OXOX…)·구간 분리 및 평균 길이비 편향·8자 상투 문형·이중 부정.
  6. 단독 서술형·서답형의 무제약 독심술 발문·모범답안 누락·서술어/방향성 없는 1어절 명사 가방 루브릭(gradingKeywords 단어 나열).
문턱과 근거:
  각 상수 위 주석에 조합론 증명(5지선다 내시 균형 정리), 문헌 조사 정본(77+72건), 실전 세트 대조에서 확정한 잰 값·고른 값을 적는다.
못 보는 것:
  개별 진술이나 모범답안이 강의 원전 사실과 의미상 일치하는지, 서로 다른 어휘로 패러프레이징된 심층 의미론적 교차 힌트.
"""
from __future__ import annotations

from itertools import combinations
import json
import re
from typing import Any

# 고른 값 — 객관식 선지로 인정하는 최소 보기 수(3지선다 이상만 다지선다 객관식 배열로 판정)
MIN_CHOICE_COUNT = 3
# 고른 값 — 표준 5지선다 번호 균형·내시 균형 매트릭스 검사를 적용하는 선지 수
FIVE_CHOICE_COUNT = 5
# 고른 값 — 2보기 경합 생존율 및 4:1 빈도 대칭 검사를 적용할 최소 보기 항목 수
MIN_BOGI_FOR_MATRIX = 4
# 잰 값 — 5지선다 합답형 불가능성 정리에 따라 역다수결 매트릭스에서 달성 가능한 최대 전역 필수 판별 수(1보기 즉사 전면 차단)
MIN_REQUIRED_BOGI_CHECKS = 2
# 잰 값 — 4보기(4/6=0.667, 5/6=0.833) 및 5보기(8/10=0.80, 9/10=0.90) 내시 균형 해에서 2보기 판별 후 2파전 이상이 남는 최소 쌍 비율
MIN_PAIR_SURVIVAL_RATE = 0.65
# 고른 값 — 임의 2개 보기 판별 뒤 살아남는 평균 후보 선지 수 하한(1.0이면 사실상 즉시 단수 확정)
MIN_AVG_REMAINING_AFTER_TWO = 1.35
# 고른 값 — 세트 단위 <보기> 기호 빈도 다수결 누설을 검사할 최소 5지선다 합답형 문항 수
MIN_BOGI_ITEMS_FOR_MAJ_CHECK = 6
# 잰 값 — 무작위 기대치(0.20) 대비 무독해 다수결 찍기 이득을 봉쇄하는 세트 다수결 일치율 상한(구 해밍-1 세트는 20/20=1.00)
MAX_BOGI_MAJ_HIT_RATE = 0.35
# 고른 값 — 역다수결 메타 소거(최빈 조합 무조건 제외)를 막기 위해 0% 일변도를 경고할 최소 합답형 문항 수
MIN_BOGI_ITEMS_FOR_ZERO_MAJ_CHECK = 10
# 고른 값 — 세트 단위 어조 편중을 판정할 최소 진술 분모(소규모 샘플 오탐 방지)
MIN_STATEMENTS_FOR_SKEW = 20
# 고른 값 — 거짓 명제 한정·단절어 편중 판정 최소 적중 건수
MIN_FALSE_RESTRICTIVE_HITS = 5
# 고른 값 — 거짓 명제 안의 한정·단절어 등장 비율 하한
MIN_FALSE_RESTRICTIVE_RATE = 0.18
# 고른 값 — 참 명제 대비 거짓 명제 한정·단절어 비율 배수 문턱(2.6배 이상 쏠리면 말투 소거 단서로 판정)
RESTRICTIVE_SKEW_RATIO = 2.6
# 고른 값 — 참 명제 완곡·포괄어 편중 판정 최소 적중 건수
MIN_TRUE_HEDGING_HITS = 6
# 고른 값 — 참 명제 안의 완곡·포괄어 등장 비율 하한
MIN_TRUE_HEDGING_RATE = 0.18
# 잰 값 — 결함 세트('함께' 8:1, '~수 있다' 5:1)와 평탄화 세트(1:1~1.5:1)를 가르는 참 완곡어 편중 배수 문턱
HEDGING_SKEW_RATIO = 2.6
# 고른 값 — 복수 판별 정답 개수 분산을 검사할 최소 복수형 문항 수
MIN_MULTI_ITEMS_FOR_SPREAD = 6
# 고른 값 — 복수 판별 문항 세트가 가져야 할 서로 다른 정답 개수 최소 종류 수(예: 1개·2개·3개)
MIN_DISTINCT_MULTI_COUNTS = 3
# 잰 값 — 복수형 5문항 중 3문항(0.60)이 '오답 1개 빼고 전부 정답'이던 쏠림을 막는 상한
MAX_ALL_BUT_ONE_SHARE = 0.55
# 고른 값 — 단일 문항 길이 단서 검사를 적용할 오답 평균 최소 글자 수(단답 기호 선지 오탐 제외)
MIN_PROSE_CHOICE_CHARS = 25
# 잰 값 — 정상 문항 실측 최대 길이비(1.338)와 해설성 장문 정답 단서를 가르는 단일 문항 상한
MAX_SINGLE_ITEM_LEN_RATIO = 1.85
# 잰 값 — 정상 문항 실측 최소 길이비(0.927)와 단답 축약 단서를 가르는 단일 문항 하한
MIN_SINGLE_ITEM_LEN_RATIO = 0.45
# 고른 값 — 세트 평균 길이 편향을 검사할 최소 단일 선택 문항 수
MIN_SINGLE_ITEMS_FOR_LEN_BIAS = 8
# 잰 값 — 기존 O/X 길이 단서(1.30)와 실측 정상 세트 평균(1.113)을 반영한 세트 평균 상한
MAX_MEAN_LEN_RATIO = 1.38
# 잰 값 — 기존 O/X 길이 단서(0.70)와 대칭으로 맞춘 세트 평균 하한
MIN_MEAN_LEN_RATIO = 0.70
# 고른 값 — 단일 선택 5지선다 최장 선지 정답 쏠림을 검사할 최소 문항 수
MIN_SINGLE_ITEMS_FOR_RANK_CHECK = 10
# 잰 값 — 무작위 기대치(0.20)와 결함 세트(14/22=0.636) 사이를 가르는 단독 최장 선지 정답 비율 상한
MAX_SOLE_LONGEST_ANS_SHARE = 0.35
# 고른 값 — 짧은 하위권(길이 4~5위) 정답 배제 편향을 검사할 최소 5지선다 단일 선택 문항 수
MIN_SINGLE_ITEMS_FOR_SHORT_CHECK = 12
# 잰 값 — 하위 2개 순위 무작위 기대치(0.40) 대비 결함 세트(0/22=0.00)를 가르는 짧은 선지 정답 비율 하한
MIN_SHORTER_HALF_ANS_SHARE = 0.15
# 고른 값 — 동일 문항/보기 내 정반대 대칭 진술(A vs ¬A) 판정을 위한 내용 토큰 최소 자카드 유사도
MIN_OPPOSITE_PAIR_JACCARD = 0.52
# 고른 값 — 정반대 대칭 진술 판정을 위한 공통 핵심 어절 최소 개수
MIN_OPPOSITE_SHARED_TOKENS = 5
# 고른 값 — 5지선다 번호 분포(미등장·가운데 번호 쏠림)를 검사할 최소 문항 수
# (못 보는 것: ETS 관행은 5지선다 약 15문항 창마다 전 위치 1회 이상이라(Attali & Bar-Hillel 2003) 10~14문항 세트의 번호 미등장 1개는 오탐일 수 있다)
MIN_ITEMS_FOR_DIST_CHECK = 10
# 잰 값 — 균등 분포(0.60)와 초기 결함 세트(17/19 = 0.895) 사이를 가르는 가운데(②·③·④) 비율 상한
MAX_MIDDLE_CHOICE_SHARE = 0.75
# 문헌 관행 값 — 동일 정답 번호 연속 등장 허용 상한(4연속 이상이면 번호 배열 편중으로 차단).
# 근거: ETS 키 균형 관행 「같은 위치 정답 3회 초과 연속 금지」(Attali & Bar-Hillel 2003, JEM 40(2)).
# 못 보는 것: 저자들은 과잉 균형도 단서가 된다며 무작위 셔플을 권한다 — 셔플 없는 고정 배열에서만 뜻이 있다.
MAX_CONSECUTIVE_SAME_ANSWER = 3
# 고른 값 — 동적 선지·보기 셔플 내장을 요구하는 인터랙티브 다지선다 퀴즈 최소 문항 수
MIN_INTERACTIVE_QUIZ_ITEMS = 5
# 고른 값 — 단독 O/X 구간 분리 및 8자 문형 단서를 검사할 최소 O/X 문항 수(drift_common 정본과 일치)
MIN_OX_ITEMS_FOR_TELL_CHECK = 4
# 고른 값 — 단독 O/X 세트의 정답 비율·연속 배열·평균 길이비를 검사할 최소 O/X 문항 수
MIN_OX_ITEMS_FOR_SET_CHECK = 6
# 고른 값 — 단독 O/X 한쪽 답 비율 상한. 문헌 수치 아님.
# 이 값에서 +1/-1 채점으로 한쪽만 몰아 찍으면 기대득점은 0.70-0.30 = 만점의 40%다(기대득점 절반 경계는 0.75).
MAX_OX_MAJORITY_SHARE = 0.70
# 고른 값 — 단독 O/X 퀴즈에서 동일 답(O 또는 X) 연속 등장 허용 상한(5연속 이상 차단)
MAX_OX_CONSECUTIVE_SAME = 4
# 고른 값 — 단독 O/X 퀴즈에서 전 구간 기계적 교대(OXOXOXOX) 배열을 차단할 최소 문항 수
MIN_OX_ITEMS_FOR_ALT_CHECK = 8
# 잰 값 — 정상 모의고사 O/X 평균 길이비(0.98~1.09)와 참 방어 수식어 장문 편향(1.35+)을 가르는 상한
MAX_OX_MEAN_LEN_RATIO = 1.33
# 잰 값 — MAX_OX_MEAN_LEN_RATIO(4/3)의 역수 대칭으로 맞춘 참/거짓 평균 길이비 하한(3/4)
MIN_OX_MEAN_LEN_RATIO = 0.75
# 고른 값 — O/X 상투 문형 단서(phrase-tell)를 추출할 부분 문자열 글자 길이
OX_PHRASE_TELL_GRAM_LEN = 8
# 고른 값 — O/X 상투 문형 단서로 판정할 동일 조각 최소 공유 문항 수
MIN_OX_PHRASE_TELL_OWNERS = 3
# 고른 값 — 단답형(VSAQ)이 아닌 다문장 서술형으로 보아 명제형 루브릭을 요구할 모범답안 최소 글자 수
MIN_DESCRIPTIVE_ANSWER_CHARS = 45
# 고른 값 — 서술형 채점 항목이 서술어 없는 짧은 단어(명사 가방)인지 가르는 항목당 최대 글자 수
MAX_BARE_NOUN_RUBRIC_CHARS = 14
# 고른 값 — 명사 가방 루브릭(단답 명사 나열) 여부를 판정할 최소 채점 키워드/항목 수
MIN_RUBRIC_ITEMS_FOR_NOUN_BAG = 2

_JS_QUIZ_VAR_RE = re.compile(
    r"\b(?:const|let|var)\s+(BASE_QUESTIONS|QUIZ_QUESTIONS|QUIZ_DATA|MCQ_QUESTIONS|MCQ_DATA)\s*=\s*(\[)",
)
_SCRIPT_QUIZ_TAG_RE = re.compile(
    r"""<script\b(?=[^>]*\sid\s*=\s*["'](?:quiz-data|doc-data)["'])[^>]*>(.*?)</script\s*>""",
    re.I | re.S,
)
_BOGI_SYMBOL_RE = re.compile(r"[ㄱㄴㄷㄹㅁㅂㅅㅇ]")
_NEG_POLARITY_RE = re.compile(r"(?:옳지\s*않은|틀린|부적절한|적절하지\s*않은|거리가\s*먼|아닌\s*것)")
_MULTI_STEM_RE = re.compile(r"모두\s*고르")
_STEM_COUNT_SPOILER_RE = re.compile(
    r"(?:\d+\s*(?:요소|가지|원칙|단계|층위|축|항목|특징|조건)[을를]?\s*(?:바르게\s*|옳게\s*)?(?:모두\s*)?고르"
    r"|\(\s*\d+\s*개\s*\)\s*고르)"
)
_PREFIX_LABEL_RE = re.compile(r"^([가-힣A-Za-z0-9·/()\s]{2,14}):\s+\S")

_OX_CHOICE_PAIR_SETS: tuple[frozenset[str], ...] = (
    frozenset({"o", "x"}),
    frozenset({"참", "거짓"}),
    frozenset({"true", "false"}),
    frozenset({"맞다", "틀리다"}),
    frozenset({"○", "×"}),
)
_OX_TRUE_TOKENS = frozenset({"o", "참", "true", "t", "yes", "맞다", "○"})
_OX_FALSE_TOKENS = frozenset({"x", "거짓", "false", "f", "no", "틀리다", "×"})
_OX_TYPE_TOKENS = frozenset({"ox", "o/x", "tf", "t/f", "true-false", "true_false", "진위", "진위형"})
_OX_BOILERPLATE_RE = re.compile(
    r"(?:참입니까,?\s*거짓입니까\??|\(\s*O\s*/\s*X\s*\)|\[\s*O\s*/\s*X\s*\]|맞으면\s*O,?\s*틀리면\s*X[를을]?\s*(?:고르|표시하)시오\.?)",
    re.I,
)
_OX_DOUBLE_NEG_RE = re.compile(
    r"(?:아닌\s*것이\s*아니|않지\s*않|없지\s*않|불가능하지\s*않|지\s*않을\s*수\s*없|수\s*없지\s*않)"
)

_CR_SHORT_TYPES = frozenset({"short", "vsaq", "short-answer", "short_answer", "단답", "단답형", "기입형", "초단답"})
_CR_ESSAY_TYPES = frozenset({
    "essay", "cr", "constructed", "constructed-response", "constructed_response",
    "descriptive", "frq", "서술", "서술형", "서답", "서답형", "약술", "약술형", "논술", "논술형",
})
_EXPLICIT_VAGUE_CR_RE = re.compile(
    r"(?:자유롭게\s*(?:서술|설명|논|기술|쓰)|아는\s*대로\s*(?:서술|설명|기술|쓰))"
)
_VAGUE_CR_TAIL_RE = re.compile(
    r"(?:에\s*대해|에\s*대하여|에\s*관해|에\s*관하여|의\s*(?:특징|특성|의의|중요성|개념|전망)[을를]?)\s*"
    r"(?:간략히\s*|간단히\s*)?(?:설명|서술|논|기술|약술|쓰)(?:하시오|하여라|하라|시오)[.?!]?$"
)
_CR_DIMENSION_CUE_RE = re.compile(
    r"(?:기준으로|관점에서|측면에서|포함하여|연결하여|바탕으로|비교|대조|차이|구별|인과|매개|기제|메커니즘"
    r"|단계|조건|가정|원인|이유|근거|한계|오류|진단|교정|수정|부호|방향|극한|유도|식별|명시"
    r"|\d+\s*(?:가지|축|요소|단계|문장|줄|어절))"
)
_PROPOSITION_CUE_RE = re.compile(
    r"(?:→|↔|=>|>=|<=|>|<|=|증가|감소|유지|보존|차단|발생|유발|역전|비례|반비례|성립|불성립|위반|누락|소거"
    r"|전환|분해|파괴|풀리|묶여|미끄러|연결|귀속|면제|불가|가능|다르|같|크다|작다|높다|낮다|먼저|이후"
    r"|때문|의해|통해|하므로|이므로|해야|한다|된다|이다|있다|없다|함\.?$|됨\.?$|임\.?$)"
)
_NEGATIVE_CONSTRAINT_CUE_RE = re.compile(
    r"(?:감점|0\s*점|역전|혼동|양다리|모순|누락\s*시|인정하지\s*않|불인정)"
)

_CONSTRUCT_IRRELEVANT_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("주차 배치 메타('N주차에/의', '본 주차')", re.compile(r"(?:(?<!\d)\d{1,2}\s*주차(?:에|의|에서는|부터|와|과)|\b본\s*주차)")),
    (
        "수업 운영·자료 표기 대조 메타('권장실습', '학기 도달 목표', '교재 대 슬라이드')",
        re.compile(
            r"(?:권장\s*실습|학기\s*도달\s*목표|기말\s*에세이|교재\s*\d+\s*절\s*표|슬라이드\s*p\.\s*\d+"
            r"|교재(?:는|에서는)\s*[^.]{2,45}슬라이드(?:는|에서는))"
        ),
    ),
    (
        "과목 홍보·개요 메타('본 과목은 ~ 교양 과목/출발선')",
        re.compile(r"본\s*과목(?:은|이\s*제시하는\s*한\s*줄\s*정의)[^.]{3,95}(?:교양\s*과목|출발선\s*역할)"),
    ),
    (
        "공부 조언·총평투('암기하기보다 ~ 파악/이해하는 것이 핵심')",
        re.compile(r"(?:암기하기보다|외우기보다)[^.]{3,65}(?:파악|이해)하는\s*것이\s*(?:핵심|중요)"),
    ),
)

_HARD_FALSE_TELL_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("과장 단정('전면 대체/금지/차단/배제')", re.compile(r"전면\s*(?:대체|금지|차단|배제|폐지)")),
    ("과장 단정('완전히 사라짐/해결/제거/삭제')", re.compile(r"완전히\s*(?:사라|소멸|해결|제거|삭제|해소)")),
    ("과장 단정('오류/환각 가능성 차단')", re.compile(r"(?:오류|환각)\s*가능성[은이]?\s*차단|차단되므로")),
    ("과장 단정('확정적 증거')", re.compile(r"확정적\s*증거")),
    ("상식 밖 보장('검증 없이 무사고 보장')", re.compile(r"무사고\s*성능을\s*보장|검증\s*없이\s*[^.]{0,25}보장")),
    (
        "상식 밖 면책('고지/허가만 하면 책임 해소/면제/분리')",
        re.compile(r"(?:과실|배상|법적|운전자[의\s]*|배포자[의\s]*|병원[의\s]*|검토\s*)책임[이은]\s*(?:자동으로\s*|분리되어\s*)?(?:해소|면제|소멸|개발사에만\s*귀속)"),
    ),
    ("상식 밖 사후 방치('민원 접수 시 점검 개시')", re.compile(r"민원이\s*접수될\s*때\s*개시")),
    (
        "상식 밖 역순 실험('현장/현실에서 먼저 수천 회 동작·파손 후 가상 이전')",
        re.compile(r"(?:현장에서\s*먼저\s*수천\s*회[^.]{0,30}파손|현실\s*현장에서\s*수천\s*회[^.]{0,35}가상\s*환경으로)"),
    ),
    ("시대착오·과장('영구 중단'/'하루아침에'/'수작업으로 추출')", re.compile(r"영구\s*중단|하루아침에|수작업으로\s*(?:추출|입력|코딩)")),
    (
        "상식 밖 종결('분쟁/논란/불균형/불투명성이 종결·완결·해소')",
        re.compile(r"(?:분쟁|논란|쟁점|불균형|불투명성)[이은]\s*(?:통계적으로\s*|기술적으로\s*|이미\s*|사전\s*차단이\s*)?(?:종결|완결|해소)(?:되었|된다|한다)"),
    ),
    (
        "태만·면책성 갈음/생략('~로 갈음한다/갈음된다', '대조/검수/측정을 생략')",
        re.compile(r"(?:갈음한다|갈음된다|(?:대조|검수|검증|측정|점검)[을를]\s*생략(?:한\s*채|해도|할\s*수\s*있다))"),
    ),
    (
        "억지 부정 사족('~방식이며, ~은 활용/고려하지 않는다')",
        re.compile(r"(?:방식|기법|원칙|모델|체계)이며,\s*[^.]{4,70}(?:활용하지|고려하지|반영하지|사용하지)\s*않는다"),
    ),
)

_RESTRICTIVE_RE = re.compile(
    r"(?:[가-힣A-Za-z0-9]+만(?:을|이|은|으로|에|의)?(?=\s|[,.)])|오직\s|전적으로\s|유일하게\s"
    r"|(?<=\s)없이\s|충분하(?:다|며|므로)|한정된(?:다|다는)|국한된(?:다|다는))"
)
_HEDGING_RE = re.compile(
    r"(?:수\s*있(?:다|으며|고)|경향이\s*있|대체로\s|함께\s)"
)
_NEG_MARKER_RE = re.compile(
    r"(?:아닌|않는|않다|않고|없이|무관|배제|대신|불가|제외|반면)"
)
_TOKEN_SPLIT_RE = re.compile(r"[가-힣A-Za-z0-9]{2,}")
_STOP_TOKENS = frozenset({
    "대한", "설명으로", "가장", "적절한", "옳은", "옳지", "않은", "것은", "통해", "위해",
    "따라", "경우", "단계", "기준", "방식", "구조", "모델", "시스템", "기술", "과정", "결과",
})


def _js_array_to_json_like(src: str) -> str:
    """주석·홑따옴표·비인용 식별자 키가 섞인 JS 배열 리터럴을 JSON 파싱 가능 문자열로 정규화한다."""
    out: list[str] = []
    i, n = 0, len(src)
    depth = 0
    started = False
    while i < n:
        ch = src[i]
        if ch == "/" and i + 1 < n and src[i + 1] == "/":
            nl = src.find("\n", i + 2)
            i = n if nl < 0 else nl + 1
            continue
        if ch == "/" and i + 1 < n and src[i + 1] == "*":
            end = src.find("*/", i + 2)
            i = n if end < 0 else end + 2
            continue
        if ch in ('"', "'"):
            quote = ch
            out.append('"')
            i += 1
            while i < n:
                c = src[i]
                if c == "\\" and i + 1 < n:
                    nxt = src[i + 1]
                    if nxt == "'":
                        out.append("'")
                    elif nxt == '"':
                        out.append('\\"')
                    else:
                        out.append("\\" + nxt)
                    i += 2
                    continue
                if c == quote:
                    i += 1
                    break
                if c == '"':
                    out.append('\\"')
                elif c == "\n":
                    out.append("\\n")
                elif c == "\r":
                    pass
                else:
                    out.append(c)
                i += 1
            out.append('"')
            continue
        if ch == "[":
            depth += 1
            started = True
        elif ch == "]":
            depth -= 1
            out.append(ch)
            i += 1
            if started and depth == 0:
                break
            continue
        out.append(ch)
        i += 1
    body = "".join(out)
    body = re.sub(r"([{,]\s*)([A-Za-z_$][A-Za-z0-9_$]*)(\s*:)", r'\1"\2"\3', body)
    body = re.sub(r",\s*([}\]])", r"\1", body)
    return body


def _is_mcq_dict(item: Any) -> bool:
    if not isinstance(item, dict):
        return False
    choices = item.get("choices") or item.get("options")
    if not isinstance(choices, list) or len(choices) < MIN_CHOICE_COUNT:
        return False
    return any(k in item for k in ("answer", "answerIndex", "answers", "correctIndices", "bogiCorrect"))


def _is_ox_dict(item: Any) -> bool:
    if not isinstance(item, dict) or _is_mcq_dict(item):
        return False
    if isinstance(item.get("oxCorrect"), bool) or isinstance(item.get("isTrue"), bool):
        return True
    if isinstance(item.get("answer"), bool):
        return True
    qtype = str(item.get("type") or item.get("qtype") or "").strip().lower()
    if qtype in _OX_TYPE_TOKENS and any(k in item for k in ("answer", "answerIndex", "oxCorrect", "isTrue")):
        return True
    choices = item.get("choices") or item.get("options")
    if isinstance(choices, list) and len(choices) == 2:
        norm_pair = frozenset(str(c).strip().lower() for c in choices)
        if norm_pair in _OX_CHOICE_PAIR_SETS and any(k in item for k in ("answer", "answerIndex", "oxCorrect", "isTrue")):
            return True
    return False


def _resolve_ox_truth(item: dict[str, Any]) -> bool | None:
    for key in ("oxCorrect", "isTrue"):
        val = item.get(key)
        if isinstance(val, bool):
            return val
    ans = item.get("answerIndex", item.get("answer"))
    if isinstance(ans, bool):
        return ans
    choices = [str(c).strip().lower() for c in (item.get("choices") or item.get("options") or [])]
    if isinstance(ans, str):
        tok = ans.strip().lower()
        if tok in _OX_TRUE_TOKENS:
            return True
        if tok in _OX_FALSE_TOKENS:
            return False
        if tok.isdigit() and len(choices) == 2:
            ans = int(tok)
    if isinstance(ans, int) and not isinstance(ans, bool):
        if len(choices) == 2:
            idx = ans if 0 <= ans < 2 else (ans - 1 if ans in (1, 2) else -1)
            if 0 <= idx < 2:
                if choices[idx] in _OX_TRUE_TOKENS:
                    return True
                if choices[idx] in _OX_FALSE_TOKENS:
                    return False
        elif ans in (0, 1):
            return ans == 0
    return None


def _clean_ox_body(stem: str) -> str:
    return _OX_BOILERPLATE_RE.sub("", stem or "").strip()


def _is_cr_dict(item: Any) -> bool:
    if not isinstance(item, dict) or _is_mcq_dict(item) or _is_ox_dict(item):
        return False
    qtype = str(item.get("type") or item.get("qtype") or "").strip().lower()
    if qtype in (_CR_SHORT_TYPES | _CR_ESSAY_TYPES):
        return True
    choices = item.get("choices") or item.get("options")
    if not choices and any(k in item for k in ("stem", "claim", "prompt", "question", "q")):
        if any(k in item for k in ("rubric", "atomicCriteria", "criteria", "gradingKeywords", "modelAnswer", "sampleAnswer")):
            return True
    return False


def _is_quiz_item_dict(item: Any) -> bool:
    return _is_mcq_dict(item) or _is_ox_dict(item) or _is_cr_dict(item)


def _extract_rubric_entries(item: dict[str, Any]) -> list[str]:
    raw = item.get("atomicCriteria")
    if raw is None:
        raw = item.get("rubric")
    if raw is None:
        raw = item.get("criteria")
    if raw is None:
        raw = item.get("gradingKeywords")
    out: list[str] = []
    if isinstance(raw, list):
        for entry in raw:
            if isinstance(entry, str) and entry.strip():
                out.append(entry.strip())
            elif isinstance(entry, dict):
                for k in ("criterion", "proposition", "claim", "text", "desc", "item"):
                    v = entry.get(k)
                    if isinstance(v, str) and v.strip():
                        out.append(v.strip())
                        break
    elif isinstance(raw, str) and raw.strip():
        out.extend(line.strip() for line in raw.splitlines() if line.strip())
    return out


def _has_negative_constraints(item: dict[str, Any], rubric_entries: list[str]) -> bool:
    for key in ("negativeConstraints", "deductions", "zeroIf", "penalties"):
        val = item.get(key)
        if isinstance(val, list) and any(str(x).strip() for x in val):
            return True
        if isinstance(val, str) and val.strip():
            return True
    return any(_NEGATIVE_CONSTRAINT_CUE_RE.search(entry) for entry in rubric_entries)


def _is_bare_noun_criterion(entry: str) -> bool:
    cleaned = re.sub(r"^[\-\*\d.)\s]+", "", entry).strip()
    if not cleaned:
        return True
    if _PROPOSITION_CUE_RE.search(cleaned):
        return False
    return len(cleaned) <= MAX_BARE_NOUN_RUBRIC_CHARS and cleaned.count(" ") <= 1


def _extract_payload(text: str) -> tuple[list[dict[str, Any]], str, list[str]]:
    """(문항 목록, 출처 종류['json'|'js'|'script'|'none'], 파싱 오류 목록)을 돌려준다."""
    stripped = (text or "").strip()
    if not stripped:
        return [], "none", []
    if stripped[0] in "[{":
        try:
            parsed = json.loads(stripped)
            if isinstance(parsed, list):
                arr = parsed
            elif isinstance(parsed, dict):
                asm = parsed.get("assessments")
                if isinstance(asm, dict) and any(asm.get(k) for k in ("ox", "bogi", "mcq", "essay")):
                    arr = list(asm.get("ox") or []) + list(asm.get("bogi") or []) + list(asm.get("mcq") or []) + list(asm.get("essay") or [])
                else:
                    arr = parsed.get("questions") or parsed.get("items") or parsed.get("problems") or []
            else:
                arr = []
            items = [x for x in arr if _is_quiz_item_dict(x)]
            return items, "json", []
        except ValueError as exc:
            return [], "json", [f"문항 JSON 파싱 실패: {exc}"]

    parse_errors: list[str] = []
    decoder = json.JSONDecoder()
    for m in _JS_QUIZ_VAR_RE.finditer(text):
        var_name = m.group(1)
        tail = text[m.start(2):]
        try:
            arr, _ = decoder.raw_decode(tail)
        except ValueError:
            try:
                arr = json.loads(_js_array_to_json_like(tail))
            except ValueError as exc:
                parse_errors.append(f"스크립트 문항 배열({var_name}) 파싱 실패 — JSON 호환 배열로 작성할 것 ({exc})")
                continue
        if isinstance(arr, list):
            items = [x for x in arr if _is_quiz_item_dict(x)]
            if items:
                return items, "js", parse_errors

    for m in _SCRIPT_QUIZ_TAG_RE.finditer(text):
        raw = (m.group(1) or "").strip()
        if not raw:
            continue
        try:
            parsed = json.loads(raw)
        except ValueError:
            continue
        arr = parsed if isinstance(parsed, list) else (
            parsed.get("questions") or parsed.get("items") or parsed.get("problems") or []
        )
        if isinstance(arr, list):
            items = [x for x in arr if _is_quiz_item_dict(x)]
            if items:
                return items, "script", parse_errors

    return [], "none", parse_errors


def _normalize_bogi(raw_bogi: Any) -> list[tuple[str, str]]:
    if isinstance(raw_bogi, dict):
        return [(str(k).strip(), str(v).strip()) for k, v in raw_bogi.items()]
    if not isinstance(raw_bogi, list):
        return []
    out: list[tuple[str, str]] = []
    letters = "ㄱㄴㄷㄹㅁㅂㅅㅇ"
    for idx, entry in enumerate(raw_bogi):
        if isinstance(entry, dict) and "k" in entry and "t" in entry:
            out.append((str(entry["k"]).strip(), str(entry["t"]).strip()))
        elif isinstance(entry, str):
            m = re.match(r"^\s*([ㄱㄴㄷㄹㅁㅂㅅㅇ])[.)\s]+(.*)$", entry)
            if m:
                out.append((m.group(1), m.group(2).strip()))
            elif idx < len(letters):
                out.append((letters[idx], entry.strip()))
    return out


def _normalize_bogi_correct(raw: Any, bogi: list[tuple[str, str]]) -> list[str] | None:
    """bogiCorrect가 기호 배열(['ㄱ','ㄷ'])이든 0-기반 인덱스 배열([0, 2])이든 보기 기호 목록으로 정규화한다."""
    if not isinstance(raw, list):
        return None
    out: list[str] = []
    for item in raw:
        if isinstance(item, int) and not isinstance(item, bool):
            if 0 <= item < len(bogi):
                out.append(bogi[item][0])
            else:
                out.append(str(item))
        else:
            s = str(item).strip()
            if s.isdigit() and 0 <= int(s) < len(bogi):
                out.append(bogi[int(s)][0])
            else:
                out.append(s)
    return out


def _infer_negative_polarity(q: dict[str, Any], stem: str) -> bool:
    pol = str(q.get("polarity") or "").strip().lower()
    if pol in ("wrong", "false", "incorrect", "negative", "틀린", "틀린것"):
        return True
    if pol in ("correct", "true", "positive", "옳은", "옳은것"):
        return False
    qtype = str(q.get("qtype") or q.get("type") or "")
    if "틀린" in qtype or "옳지" in qtype:
        return True
    if "옳은" in qtype:
        return False
    return bool(_NEG_POLARITY_RE.search(stem))


def _resolve_answer_indices(questions: list[dict[str, Any]]) -> list[int | None]:
    raw_vals: list[int | None] = []
    mcq_flags: list[bool] = []
    for q in questions:
        is_mcq = _is_mcq_dict(q)
        mcq_flags.append(is_mcq)
        if not is_mcq:
            raw_vals.append(None)
            continue
        v = q.get("answerIndex", q.get("answer"))
        raw_vals.append(v if isinstance(v, int) and not isinstance(v, bool) else None)
    non_none = [v for v in raw_vals if v is not None]
    shift = 0
    if non_none and 0 not in non_none:
        max_len = max(
            (len(q.get("choices") or q.get("options") or []) for q, fl in zip(questions, mcq_flags) if fl),
            default=0,
        )
        if min(non_none) >= 1 and max_len > 0 and max(non_none) == max_len:
            shift = -1
    out: list[int | None] = []
    for q, v in zip(questions, raw_vals):
        if v is None:
            out.append(None)
            continue
        choices = q.get("choices") or q.get("options") or []
        adj = v + shift
        out.append(adj if 0 <= adj < len(choices) else None)
    return out


def _content_tokens(stmt: str) -> set[str]:
    out: set[str] = set()
    for raw in _TOKEN_SPLIT_RE.findall(stmt):
        tok = re.sub(r"(?:은|는|이|가|을|를|의|에|에서|으로|로|과|와|도|만|까지|부터)$", "", raw)
        if len(tok) >= 2 and tok not in _STOP_TOKENS:
            out.add(tok)
    return out


def _check_opposite_statement_pairs(qid: str, labeled_stmts: list[tuple[str, str]]) -> list[str]:
    """같은 문항이나 <보기> 안에서 핵심 어휘 대부분을 공유한 채 긍정 대 부정(A vs ¬A)으로 정면충돌하는 대칭 쌍을 잡는다."""
    errs: list[str] = []
    tokenized = [(lbl, txt, _content_tokens(txt), bool(_NEG_MARKER_RE.search(txt))) for lbl, txt in labeled_stmts]
    for i in range(len(tokenized)):
        lbl_a, _, tok_a, neg_a = tokenized[i]
        if len(tok_a) < MIN_OPPOSITE_SHARED_TOKENS:
            continue
        for j in range(i + 1, len(tokenized)):
            lbl_b, _, tok_b, neg_b = tokenized[j]
            if neg_a == neg_b or len(tok_b) < MIN_OPPOSITE_SHARED_TOKENS:
                continue
            inter = tok_a & tok_b
            if len(inter) < MIN_OPPOSITE_SHARED_TOKENS:
                continue
            jacc = len(inter) / len(tok_a | tok_b)
            if jacc >= MIN_OPPOSITE_PAIR_JACCARD:
                errs.append(
                    f"{qid}: 문항 내 정반대 대칭 쌍(A vs ¬A) 노출 의심({lbl_a} ↔ {lbl_b}, 어휘 유사도 {jacc:.0%}) "
                    f"— 대칭 선지 밖 나머지가 자동 소거됨"
                )
    return errs


def _check_bogi_matrix(
    qid: str,
    bogi: list[tuple[str, str]],
    choices: list[str],
    ans_idx: int | None,
    bogi_correct: list[str] | None,
    hard_bogi: list[str] | None = None,
) -> tuple[list[str], bool | None]:
    """(개별 <보기> 매트릭스 오류 목록, 5지선다 다수결 최빈 조합 일치 여부)를 돌려준다."""
    errs: list[str] = []
    letters = [k for k, _ in bogi]
    letter_set = set(letters)
    choice_sets = [set(_BOGI_SYMBOL_RE.findall(str(c))) & letter_set for c in choices]
    if any(len(s) == 0 for s in choice_sets):
        return errs, None
    if len({frozenset(s) for s in choice_sets}) != len(choices):
        errs.append(f"{qid}: <보기> 조합 선지에 중복 조합이 있음")
    if ans_idx is None:
        return errs, None
    target = choice_sets[ans_idx]
    if bogi_correct is not None and set(bogi_correct) != target:
        errs.append(f"{qid}: 정답 선지({sorted(target)})와 bogiCorrect({sorted(bogi_correct)}) 불일치")

    freqs = {k: sum(1 for s in choice_sets if k in s) for k in letters}
    for k, freq in freqs.items():
        if freq == 0:
            errs.append(f"{qid}: 보기 '{k}'가 선지에 한 번도 등장하지 않음(죽은 보기 0/{len(choices)})")
        elif freq == len(choices):
            errs.append(f"{qid}: 보기 '{k}'가 모든 선지에 포함됨(읽지 않고 확정되는 공짜 보기 {freq}/{len(choices)})")

    maj_hit: bool | None = None
    if len(choices) == FIVE_CHOICE_COUNT and len(letters) >= 3:
        maj_set = {k for k, f in freqs.items() if f >= 3}
        scores = [sum(freqs[k] if k in s else (FIVE_CHOICE_COUNT - freqs[k]) for k in letters) for s in choice_sets]
        max_sc = max(scores)
        top_indices = [i for i, sc in enumerate(scores) if sc == max_sc]
        maj_hit = (maj_set == target) or (top_indices == [ans_idx])

    if len(letters) >= MIN_BOGI_FOR_MATRIX and len(choices) >= FIVE_CHOICE_COUNT:
        if all(f in (1, len(choices) - 1) for f in freqs.values()):
            errs.append(
                f"{qid}: <보기> 4:1 대칭 빈도 노출({freqs}) — 한글을 읽지 않고 다수결 기호만 세어 정답 확정 가능(2~3회 빈도로 평탄화할 것)"
            )
        min_needed = len(letters)
        leaking_subset: tuple[str, ...] = ()
        for r in range(1, len(letters) + 1):
            found = False
            for sub in combinations(letters, r):
                sub_set = set(sub)
                rem = [s for s in choice_sets if (s & sub_set) == (target & sub_set)]
                if len(rem) == 1:
                    min_needed = r
                    leaking_subset = sub
                    found = True
                    break
            if found:
                break
        if min_needed < MIN_REQUIRED_BOGI_CHECKS:
            joined = "·".join(leaking_subset)
            errs.append(
                f"{qid}: <보기> 소거법 구멍(1개 조기 확정) — 보기 ({joined}) 1개만 판별해도 정답이 즉시 확정됨"
            )
        pairs = list(combinations(letters, 2))
        pair_rems = [sum(1 for s in choice_sets if (s & set(p)) == (target & set(p))) for p in pairs]
        surviving_pairs = sum(1 for c in pair_rems if c >= 2)
        survival_rate = surviving_pairs / len(pairs)
        avg_rem = sum(pair_rems) / len(pairs)
        if survival_rate < MIN_PAIR_SURVIVAL_RATE:
            errs.append(
                f"{qid}: <보기> 소거법 구멍 — 2보기 경합 생존율이 {surviving_pairs}/{len(pairs)}({survival_rate:.0%})로 낮음"
                f"(최소 {MIN_PAIR_SURVIVAL_RATE:.0%} 이상의 쌍에서 2파전 유지 필수)"
            )
        if avg_rem < MIN_AVG_REMAINING_AFTER_TWO:
            errs.append(
                f"{qid}: <보기> 2개 소거 후 평균 잔여 선지가 {avg_rem:.2f}개로 낮음"
                f"(하한 {MIN_AVG_REMAINING_AFTER_TWO:.2f})"
            )
        if hard_bogi:
            hard_set = set(hard_bogi) & letter_set
            isolating_pairs = [p for p, c in zip(pairs, pair_rems) if c == 1]
            for iso in isolating_pairs:
                if not (set(iso) <= hard_set):
                    errs.append(
                        f"{qid}: 쉬운 보기 조합({iso})만으로 정답이 확정됨 — 결정 쌍은 hardBogi({sorted(hard_set)})에만 잠글 것"
                    )
                    break
    return errs, maj_hit


def _check_ox_set_quality(ox_records: list[tuple[str, str, bool]]) -> list[str]:
    """단독 O/X 문항 묶음의 비율·연속/교대 배열·구간 및 평균 길이비·8자 상투 문형 단서를 검사한다."""
    errs: list[str] = []
    n_total = len(ox_records)
    if n_total < MIN_OX_ITEMS_FOR_TELL_CHECK:
        return errs

    n_true = sum(1 for _, _, ok in ox_records if ok)
    n_false = n_total - n_true
    if n_total >= MIN_OX_ITEMS_FOR_SET_CHECK:
        maj_share = max(n_true, n_false) / n_total
        if maj_share > MAX_OX_MAJORITY_SHARE:
            errs.append(
                f"O/X 정답 비율 쏠림: 참 {n_true}·거짓 {n_false}({maj_share:.0%}, 상한 {MAX_OX_MAJORITY_SHARE:.0%}) "
                f"— 한쪽 답 몰아 찍기가 이득이 됨"
            )
        if n_true > 0 and n_false > 0:
            streak = 1
            for i in range(1, n_total):
                streak = streak + 1 if ox_records[i][2] == ox_records[i - 1][2] else 1
                if streak > MAX_OX_CONSECUTIVE_SAME:
                    lbl = "O(참)" if ox_records[i][2] else "X(거짓)"
                    errs.append(
                        f"O/X 동일 정답({lbl})이 {streak}문항 연속 등장함(상한 {MAX_OX_CONSECUTIVE_SAME}연속)"
                    )
                    break
            if n_total >= MIN_OX_ITEMS_FOR_ALT_CHECK and all(
                ox_records[i][2] != ox_records[i - 1][2] for i in range(1, n_total)
            ):
                errs.append(
                    f"O/X 정답 배열({n_total}문항)이 전 구간 기계적 교대(O-X-O-X…) 패턴임 — 리듬 찍기 단서를 제거할 것"
                )

    if n_true == 0 or n_false == 0:
        return errs

    yes_lens = sorted(len(body) for _, body, ok in ox_records if ok and body)
    no_lens = sorted(len(body) for _, body, ok in ox_records if (not ok) and body)
    if yes_lens and no_lens:
        if min(yes_lens) > max(no_lens) or min(no_lens) > max(yes_lens):
            longer = "참(O)" if min(yes_lens) > max(no_lens) else "거짓(X)"
            errs.append(
                f"O/X 길이 구간 완전 분리 단서: {longer} 쪽이 통째로 김"
                f"(참 {yes_lens[0]}~{yes_lens[-1]}자 vs 거짓 {no_lens[0]}~{no_lens[-1]}자)"
            )
        elif n_total >= MIN_OX_ITEMS_FOR_SET_CHECK:
            mean_yes = sum(yes_lens) / len(yes_lens)
            mean_no = sum(no_lens) / len(no_lens)
            if min(mean_yes, mean_no) >= MIN_PROSE_CHOICE_CHARS:
                ratio = mean_yes / mean_no
                if ratio > MAX_OX_MEAN_LEN_RATIO or ratio < MIN_OX_MEAN_LEN_RATIO:
                    errs.append(
                        f"O/X 참/거짓 평균 길이비 편향: 참 {mean_yes:.1f}자 vs 거짓 {mean_no:.1f}자({ratio:.2f}배, "
                        f"허용 {MIN_OX_MEAN_LEN_RATIO:.2f}~{MAX_OX_MEAN_LEN_RATIO:.2f}배)"
                    )

    ans_by_id = {qid: ok for qid, _, ok in ox_records}
    grams: dict[str, set[str]] = {}
    k_len = OX_PHRASE_TELL_GRAM_LEN
    for qid, body, _ in ox_records:
        for g in {body[i:i + k_len] for i in range(max(0, len(body) - (k_len - 1)))}:
            grams.setdefault(g, set()).add(qid)
    phrase_hits: list[tuple[int, str, bool]] = []
    for g, owners in grams.items():
        if len(owners) < MIN_OX_PHRASE_TELL_OWNERS or len(owners) == n_total:
            continue
        inside = {ans_by_id[i] for i in owners}
        if len(inside) == 1:
            only_val = next(iter(inside))
            phrase_hits.append((len(owners), g, only_val))
    if phrase_hits:
        phrase_hits.sort(reverse=True)
        cnt, frag, val = phrase_hits[0]
        lbl = "O(참)" if val else "X(거짓)"
        errs.append(
            f"O/X 상투 문형 단서(phrase-tell): 8자 조각 {frag!r}이 포함된 {cnt}문항이 전부 {lbl}임 "
            f"— 문장 틀만 보고 찍을 수 있음"
        )
    return errs


def _check_cr_item_quality(qid: str, q: dict[str, Any], stem: str) -> tuple[list[str], list[tuple[str, str]]]:
    """단독 서답형·서술형 문항의 독심술 모호 발문·모범답안 누락·명사 가방 루브릭을 검사한다."""
    errs: list[str] = []
    surfaces: list[tuple[str, str]] = []
    qtype = str(q.get("type") or q.get("qtype") or "").strip().lower()
    model_ans = str(q.get("modelAnswer") or q.get("sampleAnswer") or q.get("answer") or "").strip()
    rubric_entries = _extract_rubric_entries(q)

    if model_ans:
        surfaces.append((f"{qid} 모범답안", model_ans))
    for r_i, entry in enumerate(rubric_entries):
        surfaces.append((f"{qid} 루브릭 {r_i + 1}", entry))

    if stem:
        if _EXPLICIT_VAGUE_CR_RE.search(stem):
            errs.append(
                f"{qid}: 서술형 독심술 모호 발문('자유롭게/아는 대로 서술') 금지 — 판단·비교 축과 행동 동사를 명시할 것"
            )
        elif _VAGUE_CR_TAIL_RE.search(stem) and not _CR_DIMENSION_CUE_RE.search(stem):
            errs.append(
                f"{qid}: 서술형 독심술 모호 발문({stem[:60]!r}) — 채점할 판단·비교 기준축과 요구 논리 고리를 발문에 명시할 것"
            )

    if not model_ans:
        errs.append(f"{qid}: 서답형·서술형 문항에 기준 모범답안(modelAnswer/answer)이 누락됨")

    is_descriptive = (qtype in _CR_ESSAY_TYPES) or (
        qtype not in _CR_SHORT_TYPES and len(model_ans) >= MIN_DESCRIPTIVE_ANSWER_CHARS
    )
    if is_descriptive:
        if not rubric_entries:
            errs.append(
                f"{qid}: 서술형 문항에 분석적 채점 루브릭(rubric/atomicCriteria)이 누락됨 "
                f"— '[주체/조건] → [작동 기제/방향]' 원자 명제 체크리스트를 작성할 것"
            )
        elif len(rubric_entries) >= MIN_RUBRIC_ITEMS_FOR_NOUN_BAG:
            bare_hits = [e for e in rubric_entries if _is_bare_noun_criterion(e)]
            if len(bare_hits) == len(rubric_entries):
                errs.append(
                    f"{qid}: 서술형 채점표가 서술어·방향성 없는 명사 가방({bare_hits[:4]!r})으로만 작성됨 "
                    f"— 인과 역전 오답에도 만점이 나가므로 방향성 원자 명제 루브릭으로 교정할 것"
                )
    return errs, surfaces


def mcq_quality_issues(text: str) -> list[str]:
    """HTML 문서 또는 JSON 문자열 안의 객관식·<보기>·O/X·서술형 문항 배열에서 품질 결함 목록을 돌려준다."""
    questions, source_kind, parse_errors = _extract_payload(text)
    if parse_errors:
        return parse_errors
    if not questions:
        return []

    issues: list[str] = []
    ans_indices = _resolve_answer_indices(questions)
    true_statements: list[tuple[str, str]] = []
    false_statements: list[tuple[str, str]] = []
    all_surfaces: list[tuple[str, str]] = []
    multi_counts: list[tuple[int, int]] = []
    single_len_ratios: list[float] = []
    single_5c_sole_longest_hits = 0
    single_5c_shorter_half_hits = 0
    single_5c_prose_count = 0
    bogi_5c_maj_flags: list[bool] = []
    five_choice_answers: list[int] = []
    ox_records: list[tuple[str, str, bool]] = []
    mcq_item_count = 0
    has_bogi_items = False

    for idx, q in enumerate(questions):
        qid = str(q.get("id") or f"Q{idx + 1}")
        stem = str(q.get("stem") or q.get("claim") or q.get("prompt") or q.get("question") or q.get("q") or "").strip()

        if _is_ox_dict(q):
            ox_val = _resolve_ox_truth(q)
            body = _clean_ox_body(stem)
            if body:
                all_surfaces.append((f"{qid} O/X 진술", body))
            if _OX_DOUBLE_NEG_RE.search(body):
                issues.append(f"{qid}: O/X 이중 부정 구문 금지({body[:60]!r}) — 단일 평서문으로 진술할 것")
            if ox_val is None:
                issues.append(f"{qid}: O/X 문항의 정답(oxCorrect 또는 O/X answer)을 판독할 수 없음")
            else:
                ox_records.append((qid, body, ox_val))
                (true_statements if ox_val else false_statements).append((f"{qid} O/X 진술", body))
            continue

        if _is_cr_dict(q):
            if stem:
                all_surfaces.append((f"{qid} 서답형 발문", stem))
            cr_errs, cr_surfs = _check_cr_item_quality(qid, q, stem)
            issues.extend(cr_errs)
            all_surfaces.extend(cr_surfs)
            continue

        mcq_item_count += 1
        choices = [str(c).strip() for c in (q.get("choices") or q.get("options") or [])]
        ans_idx = ans_indices[idx]
        is_neg = _infer_negative_polarity(q, stem)
        bogi = _normalize_bogi(q.get("bogi"))
        bogi_correct = _normalize_bogi_correct(q.get("bogiCorrect"), bogi)
        hard_bogi_raw = q.get("hardBogi")
        hard_bogi = [str(x).strip() for x in hard_bogi_raw] if isinstance(hard_bogi_raw, list) else None
        multi_ans_raw = q.get("answers") or q.get("correctIndices")
        multi_ans = [int(x) for x in multi_ans_raw if isinstance(x, int)] if isinstance(multi_ans_raw, list) else None
        is_multi = bool(bogi) or bool(multi_ans) or str(q.get("mode") or "") == "multi" or bool(_MULTI_STEM_RE.search(stem))

        if stem:
            all_surfaces.append((f"{qid} 발문", stem))

        if is_multi and _STEM_COUNT_SPOILER_RE.search(stem):
            issues.append(f"{qid}: 복수선택 발문이 정답 개수를 직접 암시함({stem[:60]!r})")

        if len(choices) == FIVE_CHOICE_COUNT and ans_idx is not None:
            five_choice_answers.append(ans_idx)

        if bogi:
            has_bogi_items = True
            b_errs, maj_hit = _check_bogi_matrix(qid, bogi, choices, ans_idx, bogi_correct, hard_bogi=hard_bogi)
            issues.extend(b_errs)
            if maj_hit is not None:
                bogi_5c_maj_flags.append(maj_hit)
            issues.extend(_check_opposite_statement_pairs(qid, [(f"보기 {k}", t) for k, t in bogi]))
            selected_keys: set[str] = set(bogi_correct) if bogi_correct is not None else (
                set(_BOGI_SYMBOL_RE.findall(choices[ans_idx])) if ans_idx is not None else set()
            )
            if selected_keys:
                multi_counts.append((len(selected_keys), len(bogi)))
            for k, stmt in bogi:
                all_surfaces.append((f"{qid} 보기 {k}", stmt))
                picked = k in selected_keys
                is_true = (not picked) if is_neg else picked
                (true_statements if is_true else false_statements).append((f"{qid} 보기 {k}", stmt))
        else:
            tagged = [m.group(1).strip() for c in choices if (m := _PREFIX_LABEL_RE.match(c)) and c.count(":") == 1]
            if 1 <= len(tagged) < len(choices):
                issues.append(
                    f"{qid}: 일부 선지({len(tagged)}/{len(choices)})에만 앞머리 '라벨: 설명' 형식이 붙어 표면 단서가 됨"
                )
            elif len(tagged) == len(choices) and len(set(tagged)) == len(choices):
                issues.append(
                    f"{qid}: 전 선지 앞머리에 '항목명: 설명' 이름표({tagged[0]!r} 등) 부착 금지 — 평서문으로 통일할 것"
                )

            issues.extend(_check_opposite_statement_pairs(qid, [(f"선지 {i + 1}번", c) for i, c in enumerate(choices)]))

            selected_idx_set = set(multi_ans) if multi_ans is not None else ({ans_idx} if ans_idx is not None else set())
            if multi_ans is not None:
                multi_counts.append((len(selected_idx_set), len(choices)))
            for c_i, c_text in enumerate(choices):
                all_surfaces.append((f"{qid} 선지 {c_i + 1}번", c_text))
                picked = c_i in selected_idx_set
                is_true = (not picked) if is_neg else picked
                (true_statements if is_true else false_statements).append((f"{qid} 선지 {c_i + 1}번", c_text))

            if ans_idx is not None and multi_ans is None and len(choices) >= 4:
                lens = [len(c) for c in choices]
                ans_len = lens[ans_idx]
                others = [lens[i] for i in range(len(choices)) if i != ans_idx]
                mean_other = sum(others) / len(others)
                if mean_other >= MIN_PROSE_CHOICE_CHARS:
                    ratio = ans_len / mean_other
                    single_len_ratios.append(ratio)
                    if ratio > MAX_SINGLE_ITEM_LEN_RATIO or ratio < MIN_SINGLE_ITEM_LEN_RATIO:
                        issues.append(
                            f"{qid}: 정답 선지 길이({ans_len}자)가 나머지 평균({mean_other:.1f}자) 대비 {ratio:.2f}배로 튀어 길이 단서가 됨"
                        )
                    if len(choices) == FIVE_CHOICE_COUNT:
                        single_5c_prose_count += 1
                        if ans_len == max(lens) and lens.count(ans_len) == 1:
                            single_5c_sole_longest_hits += 1
                        longer_count = sum(1 for l in lens if l > ans_len)
                        if longer_count >= 3:
                            single_5c_shorter_half_hits += 1

    issues.extend(_check_ox_set_quality(ox_records))

    for where, surf in all_surfaces:
        for label, pat in _CONSTRUCT_IRRELEVANT_PATTERNS:
            if pat.search(surf):
                issues.append(f"{where}: 구인 무관 메타·공부 조언투({label}) — {surf[:65]!r}")
                break

    for where, stmt in false_statements:
        for label, pat in _HARD_FALSE_TELL_PATTERNS:
            if pat.search(stmt):
                issues.append(f"{where}: 오답 자기폭로({label}) — {stmt[:65]!r}")
                break

    if len(bogi_5c_maj_flags) >= MIN_BOGI_ITEMS_FOR_MAJ_CHECK:
        maj_hits = sum(1 for x in bogi_5c_maj_flags if x)
        maj_rate = maj_hits / len(bogi_5c_maj_flags)
        if maj_rate > MAX_BOGI_MAJ_HIT_RATE:
            issues.append(
                f"<보기> 5지선다 다수결 찍기 누설: {maj_hits}/{len(bogi_5c_maj_flags)}({maj_rate:.0%})문항이 "
                f"기호 빈도 최빈 조합과 일치함(상한 {MAX_BOGI_MAJ_HIT_RATE:.0%})"
            )
        elif len(bogi_5c_maj_flags) >= MIN_BOGI_ITEMS_FOR_ZERO_MAJ_CHECK and maj_hits == 0:
            issues.append(
                f"<보기> 5지선다 역다수결 일변도: 최빈 기호 조합 일치 문항이 0/{len(bogi_5c_maj_flags)}(0%)여서 "
                f"최빈 조합 무조건 소거 요령이 통함(10~35% 내시 균형 혼합 필요)"
            )

    total_stmts = len(true_statements) + len(false_statements)
    if total_stmts >= MIN_STATEMENTS_FOR_SKEW and false_statements and true_statements:
        f_hits = sum(1 for _, s in false_statements if _RESTRICTIVE_RE.search(s))
        t_hits = sum(1 for _, s in true_statements if _RESTRICTIVE_RE.search(s))
        f_rate = f_hits / len(false_statements)
        t_rate = t_hits / len(true_statements)
        if (
            f_hits >= MIN_FALSE_RESTRICTIVE_HITS
            and f_rate >= MIN_FALSE_RESTRICTIVE_RATE
            and (t_rate == 0 or (f_rate / t_rate) >= RESTRICTIVE_SKEW_RATIO)
        ):
            issues.append(
                f"한정·단절어('~만·없이·충분하·한정된') 오답 편중: 거짓 명제 {f_hits}/{len(false_statements)}({f_rate:.0%}) "
                f"vs 참 명제 {t_hits}/{len(true_statements)}({t_rate:.0%}) — 말투 소거 단서를 제거할 것"
            )

        th_hits = sum(1 for _, s in true_statements if _HEDGING_RE.search(s))
        fh_hits = sum(1 for _, s in false_statements if _HEDGING_RE.search(s))
        th_rate = th_hits / len(true_statements)
        fh_rate = fh_hits / len(false_statements)
        if (
            th_hits >= MIN_TRUE_HEDGING_HITS
            and th_rate >= MIN_TRUE_HEDGING_RATE
            and (fh_rate == 0 or (th_rate / fh_rate) >= HEDGING_SKEW_RATIO)
        ):
            issues.append(
                f"완곡·포괄어('~수 있다·경향·대체로·함께') 정답 편중: 참 명제 {th_hits}/{len(true_statements)}({th_rate:.0%}) "
                f"vs 거짓 명제 {fh_hits}/{len(false_statements)}({fh_rate:.0%}) — 오답에도 완곡 어조를 대칭 배치할 것"
            )

    if len(multi_counts) >= MIN_MULTI_ITEMS_FOR_SPREAD:
        distinct_k = {k for k, _ in multi_counts}
        if len(distinct_k) < MIN_DISTINCT_MULTI_COUNTS:
            issues.append(
                f"복수 판별 문항({len(multi_counts)}개)의 정답 개수 종류가 {sorted(distinct_k)}뿐임"
                f"(최소 {MIN_DISTINCT_MULTI_COUNTS}종 이상 분산 필수)"
            )
        all_but_one = sum(1 for k, total_k in multi_counts if k == total_k - 1)
        if (all_but_one / len(multi_counts)) > MAX_ALL_BUT_ONE_SHARE:
            issues.append(
                f"복수 판별 문항 중 '오답 1개 빼고 전부 정답' 비율이 {all_but_one}/{len(multi_counts)}로 과다함"
            )

    if len(single_len_ratios) >= MIN_SINGLE_ITEMS_FOR_LEN_BIAS:
        mean_ratio = sum(single_len_ratios) / len(single_len_ratios)
        if mean_ratio > MAX_MEAN_LEN_RATIO or mean_ratio < MIN_MEAN_LEN_RATIO:
            issues.append(
                f"단일 선택 세트({len(single_len_ratios)}문항) 정답/오답 평균 길이비가 {mean_ratio:.2f}배로 치우침"
                f"(허용 {MIN_MEAN_LEN_RATIO:.2f}~{MAX_MEAN_LEN_RATIO:.2f})"
            )

    if single_5c_prose_count >= MIN_SINGLE_ITEMS_FOR_RANK_CHECK:
        longest_share = single_5c_sole_longest_hits / single_5c_prose_count
        if longest_share > MAX_SOLE_LONGEST_ANS_SHARE:
            issues.append(
                f"단일 선택 최장 선지 정답 쏠림: {single_5c_sole_longest_hits}/{single_5c_prose_count}({longest_share:.0%})문항에서 "
                f"가장 긴 선지가 정답임(상한 {MAX_SOLE_LONGEST_ANS_SHARE:.0%})"
            )
    if single_5c_prose_count >= MIN_SINGLE_ITEMS_FOR_SHORT_CHECK:
        short_share = single_5c_shorter_half_hits / single_5c_prose_count
        if short_share < MIN_SHORTER_HALF_ANS_SHARE:
            issues.append(
                f"단일 선택 짧은 선지(길이 4~5위) 정답 배제 편향: {single_5c_shorter_half_hits}/{single_5c_prose_count}({short_share:.0%})로 "
                f"짧은 선지 무조건 소거 요령이 통함(하한 {MIN_SHORTER_HALF_ANS_SHARE:.0%})"
            )

    if len(five_choice_answers) >= MIN_ITEMS_FOR_DIST_CHECK:
        counts = [five_choice_answers.count(i) for i in range(FIVE_CHOICE_COUNT)]
        missing = [str(i + 1) + "번" for i, c in enumerate(counts) if c == 0]
        if missing:
            issues.append(f"5지선다 정답 번호 미등장({', '.join(missing)} 0개, 분포 {counts})")
        mid_share = sum(counts[1:4]) / len(five_choice_answers)
        if mid_share > MAX_MIDDLE_CHOICE_SHARE:
            issues.append(
                f"5지선다 가운데 번호(2·3·4번) 정답 쏠림: {sum(counts[1:4])}/{len(five_choice_answers)}({mid_share:.1%})"
            )
        streak = 1
        for i in range(1, len(five_choice_answers)):
            streak = streak + 1 if five_choice_answers[i] == five_choice_answers[i - 1] else 1
            if streak > MAX_CONSECUTIVE_SAME_ANSWER:
                issues.append(
                    f"5지선다 동일 정답 번호({five_choice_answers[i] + 1}번)가 {streak}문항 연속 등장함"
                )
                break

    is_html_doc = bool(re.search(r"<!doctype\s+html|<html\b", text or "", re.I))
    if is_html_doc and source_kind == "js" and mcq_item_count >= MIN_INTERACTIVE_QUIZ_ITEMS:
        has_choice_shuffle = bool(
            re.search(r"\b(?:choicePerms|choiceOrder|shuffledChoices|shuffleChoices|optionPerms)\b", text)
        )
        if not has_choice_shuffle:
            issues.append("인터랙티브 퀴즈 HTML에 선지 순서 셔플(choicePerms 등)이 없어 다회독 위치 암기가 발생함")
        has_direct_bogi_ui = has_bogi_items and bool(re.search(r"""['"]direct['"]|data-bogi""", text))
        has_bogi_shuffle = bool(
            re.search(r"\b(?:bogiPerms|bogiOrder|shuffledBogi|shuffleBogi)\b", text)
        )
        if (has_bogi_items or has_direct_bogi_ui) and not has_bogi_shuffle:
            issues.append("<보기> 문항이 포함된 인터랙티브 퀴즈 HTML에 보기 기호 셔플(bogiPerms 등)이 누락됨")

    return issues
