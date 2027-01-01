# -*- coding: utf-8 -*-
"""CLI entrypoint for the static thermodynamics site builder."""
import json
import os
import re
import shutil
import sys
import time

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

from buildlib.render import (  # noqa: E402
    ASSETS_DIRNAME,
    ROOT,
    TEMPLATE,
    assembled_template_v26,
    build_chapter,
    build_concept_index,
    build_home,
    appendices_of,
    build_appendix_page,
    copy_lab_pages,
    lint_viewer_css_comments,
    lint_viewer_setting_registry,
    out_root,
    prepare_viewer,
    viewer_rev,
)
from buildlib.viewer_src import assemble  # noqa: E402
from buildlib.sr_page import build_sr_page  # noqa: E402
from buildlib.review import (  # noqa: E402
    AUTO_UNSEEN_TAG,
    _head_sha as git_head,
    accept_review_baseline,
    baseline_move_findings,
    chapter_at_revision,
    enable_batch_git_cache,
    has_review_baseline,
    marks_from_built_html,
    read_build_record,
    record_build,
    unacknowledged_swallows,
    unseen_baseline_stale,
)
from buildlib.checks_content import lint_chapter, resolve_review_prerequisites  # noqa: E402
from agent_preflight import run_preflight  # noqa: E402


def _exc_last_line(exc):
    """실패 목록에 실을 예외 한 줄 — 메시지가 비면 splitlines()[-1] 이 IndexError 로 빌드를 멈춘다(batch_5 med)."""
    return (str(exc).strip().splitlines() or [type(exc).__name__])[-1]


def _relpath(path, start=None):
    try:
        return os.path.relpath(path, ROOT if start is None else start)
    except ValueError:
        return os.path.abspath(path)


def _say_ok(*parts):
    """통과한 장의 `[ok]` 줄. `--fail-only` 면 침묵한다.

    ★ 열린 날 2026-09-08. 실행 규율 12 는 *"감사·빌드는 `--fail-only`"* 라고 못 박아
    뒀는데 **빌드에는 그 깃발이 없었다.** 모르는 인자는 조용히 무시되므로 켰다고 믿는
    상태가 만들어진다 — 이 세션에서 실제로 한 번 속았다.

    실제 손해는 출력 길이다: 21과목 전 챕터를 돌면 `[ok]` 만 200줄이 넘고, 도구 결과가
    중간에서 잘리면 **실패 목록이 그 잘린 자리에 묻힌다**(실패를 보려고 빌드를 한 번 더
    돌리게 된다 — 전 과목 빌드는 이 리포에서 가장 비싼 명령 중 하나다).

    ★ **줄어드는 것은 「판정이 끝난 줄」뿐이다** — `[FAIL]`·`[warn/미해결]` 은 어떤
    깃발로도 안 줄어든다. 그 둘이 조용해지면 그건 완화이지 요약이 아니다(규칙 10 빨강).
    """
    if "--fail-only" not in sys.argv and "--quiet" not in sys.argv:
        print("[ok]", *parts)


# ★ 이 빌드가 아는 깃발 전부 — 모르는 깃발은 **거부한다**(열린 날 2026-09-25, 세션 1 보류·소).
#   `--help` 가 전체 빌드를 돌렸고(깃발을 안 받는 구조), `--quiet` 는 `_say_ok` 가 몰라 `[ok]` 가 그대로
#   나왔다 — 모르는 인자가 조용히 무시되면 「켰다고 믿는」 상태가 된다(위 `_say_ok` 독스트링의 실사고와
#   같은 부류). 값이 붙는 깃발은 `=` 앞까지만 견준다. 잠금 `test_build_site_help_does_not_build`.
KNOWN_FLAGS = ("--all", "--only", "--quiet", "--fail-only", "--accept-review", "--accept-review-head",
               "--accept-review-as-built", "--accept-review-rev", "--accept-review-only",
               "--accept-review-section", "--accept-review-formula", "--accept-review-chapter",
               "--accept-review-subject", "--accept-review-user-saw",
               "--preserve-review-baseline", "--jobs", "--prune-assets", "--engine")
USAGE = ("python tools/build_site.py [--all | --only=<과목>/chNN,…] [--quiet | --fail-only] [--accept-review… (buildlib/review.py 독스트링)]\n"
         "  깃발 없음: 기본 챕터 집합 빌드 · --all: 전 과목 전 챕터 · --only: 적은 장만(status 무관) + 홈·부록 — 나머지 장 HTML 은 그대로\n"
         "  --quiet/--fail-only: 판정이 끝난 줄을 줄인다\n"
         "  --preserve-review-baseline: reviewHold 기준선 자동 복구를 건너뛴다 — 안 본 장 HEAD 유지는 그대로 돈다(수락 깃발과 함께 사용 불가)\n"
         "  --jobs=N: 장이 넷 이상이면 lint 를 N 프로세스로 먼저 돌린다(기본 코어 수−1, 1 이면 끈다 · 쓰기는 차례로)\n"
         "  --prune-assets: site/**/*.html 전체 참조를 스캔해 미참조 구판 site/_assets/viewer.* 를 정리한다(빌드 성공 후에도 자동 실행)\n"
         "  기준선 수락 깃발은 스킬 `review-baseline` 이 정본이다 — `--accept-review-chapter=` 는 `--accept-review-subject=` 와 함께만")


_VIEWER_ASSET_FILE_RE = re.compile(r"^viewer\.[0-9a-f]{10}\.(css|js)$")
_VIEWER_ASSET_REF_RE = re.compile(r"_assets/(viewer\.[0-9a-f]{10}\.(?:css|js))")


def prune_unused_assets(root_out=None, keep_names=()):
    """`site/**/*.html`(template·_assets 제외) 전체 참조를 스캔해 어떤 HTML 도 쓰지 않는 구판 `viewer.*` 만 삭제한다.

    `--only` 부분 빌드 중에도 다른 과목/장 HTML 이 쓰는 해시를 살려 두고, 0회 참조된 죽은 해시만 정리한다.
    안전장치: HTML 파일이 0개이거나 참조가 0개이거나 읽기 오류가 나면 아무것도 지우지 않는다.
    """
    base = root_out or out_root()
    site_dir = os.path.join(base, "site")
    assets_dir = os.path.join(site_dir, ASSETS_DIRNAME)
    if not os.path.isdir(site_dir) or not os.path.isdir(assets_dir):
        return [], 0
    referenced = set(keep_names or ())
    html_seen = 0
    for dp, dirs, files in os.walk(site_dir):
        rel = os.path.relpath(dp, site_dir).replace("\\", "/")
        top = rel.split("/")[0]
        if top in ("template", ASSETS_DIRNAME):
            dirs[:] = []
            continue
        for fn in files:
            if not fn.endswith(".html"):
                continue
            html_seen += 1
            try:
                with open(os.path.join(dp, fn), encoding="utf-8", errors="replace") as fh:
                    referenced.update(_VIEWER_ASSET_REF_RE.findall(fh.read()))
            except OSError:
                return [], 0
    if html_seen == 0 or not referenced:
        return [], 0
    removed = []
    removed_bytes = 0
    for fn in sorted(os.listdir(assets_dir)):
        if not _VIEWER_ASSET_FILE_RE.fullmatch(fn) or fn in referenced:
            continue
        path = os.path.join(assets_dir, fn)
        if os.path.isfile(path):
            try:
                sz = os.path.getsize(path)
                os.remove(path)
                removed.append(fn)
                removed_bytes += sz
            except OSError:
                continue
    return removed, removed_bytes


def unknown_flags(argv):
    """지원하지 않는 옵션과 위치 인자. `--help`/`-h` 는 호출부가 먼저 가른다."""
    return [a for a in argv if a.split("=", 1)[0] not in KNOWN_FLAGS]


def parse_only(argv):
    """`--only=<과목>/chNN,<과목>/chNN` → {"과목/chNN", …} 또는 None(깃발 없음).

    재는 것: 장 하나 확인에 전체 232장(약 7분)을 돌리던 것을 그 장(약 1.7초)만으로 — 2026-09-26 SYS-20260926-BUILD-ONLY-FLAG.
    문턱: 값이 비거나 `과목/chNN` 꼴이 아니면 ValueError — 조용히 전체를 돌리면 「좁혔다고 믿는」 상태가 된다.
    못 보는 것: 과목·장이 실재하는지(main 이 index 목록과 견줘 거부한다) · 템플릿 변경 — 그때는 --all 이 맞다.
    """
    vals = [a.split("=", 1)[1] if "=" in a else "" for a in argv if a.split("=", 1)[0] == "--only"]
    if not vals:
        return None
    keys = set()
    for v in vals:
        for tok in v.split(","):
            tok = tok.strip().replace("\\", "/")
            if not re.fullmatch(r"[^/]+/ch\d{2}", tok):
                raise ValueError("--only 값은 `<과목>/chNN` 꼴이어야 한다: " + repr(tok or v))
            keys.add(tok)
    return keys


def only_covers(only, subject, entry_file):
    """--only 집합이 이 과목의 이 장 파일(`chNN.json`)을 가리키나. only 가 None 이면 전부 True."""
    if only is None:
        return True
    return subject + "/" + os.path.splitext(os.path.basename(entry_file))[0] in only


SUBJECT_CONFIG = {
    "열역학": {
        "coverSub": "상태량 · 제1·2법칙 · 엔트로피 · 밀폐·개방계 에너지 해석 통합 정본.",
        # ★★ **2026-08-18 다시 켰다** — 사용자: *"상태표 별도 링크 만든거 거기로 이어져서
        #   설명하는거 말하는거였어"*. 그 화면에 표 읽는 법 튜토리얼을 두라는 요청이라,
        #   꺼 두면 **아무도 못 가는 자리에 설명을 두는 꼴**이 된다.
        #   · 옛 판정(2026-08-06 *"수증기 표도"* — 문풀·연습문제와 함께 숨김)의 근거는
        #     «검수 안 한 것을 내보내지 않는다» 였다. 그 근거는 2026-08-14 에 다른 과목들에서
        #     이미 뒤집혔다(*"검수 안했는데도 배포할거라 일단 같이 배포하자"*).
        #   · **되돌리는 법은 이 한 줄을 `False` 로** — 링크와 `tables.html` 생성이 함께 꺼진다.
        #   한 플래그가 두 자리를 모두 가리는 것이 요점이다 — 2026-07-28 에 링크만 게이트
        #   밖에 있어 공학수학 화면에 수증기 표가 떴던 사고가 그 반대 사례다.
        #   (2026-09-24 E18: 옛 플래그 steamTables → 부록 선언 첫 항목. 끄는 법은 이 항목을 지우는 것.)
        "appendices": [{"id": "tables", "file": "tables/steam.json"}],
    },
    "공학수학 1": {
        "coverSub": "상미분방정식 · 급수해 · 라플라스 변환 · 선형대수 통합 정본.",
    },
    "동역학": {
        "coverSub": "질점·강체 운동학 · 힘-가속도 · 일-에너지 · 충격량-운동량 통합 정본.",
    },
    # ★ 2026-08-14 사용자 판정으로 **다시 연다** — *"기계재료 고체역학 검수는 안하긴 했는데
    #   다른 과목도 대부분 검수 안했는데도 배포할거라 일단 같이 배포하자"*.
    #   숨기던 근거(2026-08-06, *"검수 안한 상태라 숨겨서 나가게 해줘 내부 보는 용말고"*)가
    #   **다른 과목에도 똑같이 해당**하게 되면서 둘만 가리는 것이 기준이 아니게 됐다.
    #   게이트 자체는 그대로 살아 있다 — 다시 숨길 과목이 생기면 `"publish": False` 한 줄이면 된다.
    #   `publish` 는 **배포 번들(`deploy_all.py`)에서만** 본다 — 이 파일의 단독 빌드와
    #   로컬 사이드바(`deploy_all.local_course_tree`)는 애초에 영향을 안 받는다.
    #   `steamTables` 와 같은 자리다 — 과목별 표시 토글의 정본은 이 사전 하나다.
    "기계재료": {
        "coverSub": "원자 결합 · 결정 구조 · 결함 · 상변태 · 기계적 거동 통합 정본.",
    },
    "고체역학": {
        "coverSub": "정역학 평형 · 단면 내력 · 축하중·비틀림·굽힘 · 조합응력 통합 정본.",
    },
    "기계공작법": {
        "coverSub": "주조 · 소성가공 · 절삭 · 연삭 · 접합 · 비전통·적층가공 통합 정본.",
    },
    "유체역학": {
        "coverSub": "유체정역학 · 베르누이 · 검사체적 보존 · 차원해석 · 관내 유동 통합 정본.",
    },
    "응용열역학": {
        "coverSub": "엑서지 · 증기·가스 동력 및 냉동 사이클 · 습공기 · 화학평형 통합 정본.",
        # 복습 본문은 과목 index.json이 지정한 계산 표를 쓴다.
        # 시험판의 인쇄표는 해당 장의 로컬 화면에만 연결한다.
        "appendices": [
            {"id": "tables", "file": "tables/steam.json"},
        ],
    },
    "응용고체역학": {
        "coverSub": "보의 처짐 · 부정정 보 · 에너지법 · 기둥 좌굴 · 탄성 안정성 통합 정본.",
    },
    "전기전자공학기초 및 실험": {
        "coverSub": "직류·교류 회로 해석 · 과도응답 · 연산증폭기 · 반도체·디지털 통합 정본.",
        # 2026-09-24 E18 사용자 판정 — 뒤로 자주 가서 보는 두 표. 저항률 표는 교재 표 복제라 뺐다(규칙 3).
        "appendices": [
            {"id": "symbols", "title": "소자 기호표", "file": "tables/symbols.json"},
            {"id": "si-units", "title": "SI 접두어·단위", "file": "tables/si-units.json"},
            # 2026-09-28 사용자 「랩을 상태량 표마냥 별도 아이콘 · 직접 회로 테스트 · 짜진 건 주차별 선택」
            {"id": "lab", "title": "회로 랩", "page": "lab/index.html"},
        ],
    },
    "공학수학 2": {
        "coverSub": "벡터미적분 · 푸리에 해석 · 편미분방정식 · 복소해석 통합 정본.",
    },
    "행복한 삶과 가족": {
        "openPublic": False,
        "coverSub": "행복 심리 · 관계·가족 역동 · 생애 발달 · 일-가정 균형 통합 정본.",
    },
    "기계요소설계": {
        "coverSub": "정적·피로 파손 기준 · 축 · 볼트 · 스프링 · 베어링 · 기어 통합 정본.",
    },
    "시스템제어": {
        "coverSub": "전달함수 · 상태공간 · 시간응답 · 안정도 · 근궤적 · 주파수응답 통합 정본.",
    },
    "계측공학": {
        "coverSub": "신호 해석 · 동적 계측 거동 · 통계·불확도 · 브리지 · 데이터 수집 통합 정본.",
    },
    "수치해석": {
        "coverSub": "오차 분석 · 근 찾기 · 선형연립 · 곡선적합 · 수치미적분 · ODE 통합 정본.",
    },
    "열전달": {
        "coverSub": "전도 · 핀 · 비정상 열전달 · 강제·자연대류 · 열교환기 · 복사 통합 정본.",
    },
    "응용유체역학": {
        "coverSub": "미분 유동 해석 · 포텐셜 유동 · 외부 경계층 · 압축성 · 개수로 통합 정본.",
    },
    "진동공학": {
        "coverSub": "자유·강제진동 · 감쇠·공진 · 다자유도 모드 해석 · 진동 절연 통합 정본.",
    },
    "스마트생산시스템": {
        "coverSub": "생산 지표 · 자동화 라인 · CNC·로봇 · 공정계획 · 스마트 공장 통합 정본.",
    },
    "품질 및 신뢰성공학개론": {
        "coverSub": "통계적 공정관리 · 공정능력 · 실험계획 · 신뢰성·수명 분석 통합 정본.",
    },
    "미적분학": {
        "coverSub": "극한 · 미적분 · 급수 · 편미분 · 다중적분 · 벡터적분 통합 정본.",
    },
    "유한요소해석 및 최적설계": {
        "coverSub": "트러스·보·2D 요소 강성행렬 · 형상함수 · 경계조건 · 수렴·최적설계 통합 정본.",
    },
    "항공역학": {
        "coverSub": "비점성 비압축성 유동 · 얇은 익형 · 유한날개 양력선 · 압축성·충격파 통합 정본.",
    },
    "공학응용인공지능": {
        "coverSub": "지도·비지도 학습 · 회귀·분류 · 신경망 · 모델 검증 · 공학 적용 통합 정본.",
    },
    "피로파괴 및 소성역학": {
        "coverSub": "항복조건 · 소성변형 · 파괴역학 · 응력-수명·변형률-수명 피로 통합 정본.",
    },
    "메카트로닉스": {
        "coverSub": "센서 · 신호조절 · 디지털 논리 · 마이크로컨트롤러 · 구동기 통합 정본.",
    },
    "연소 및 에너지변환공학": {
        "coverSub": "화학열역학 · 반응속도 · 예혼합·확산화염 · 배출물 · 에너지변환 통합 정본.",
    },
}

# ── 학기·분류 — 홈이 묶는 축 (신설 2026-08-15, 사용자 지시) ──────────────────
#
# *"교양은 따로 빼자 행복한 삶과 가족 같은거"* · *"학기 미정 저거 2-2로 하고"*
#
# ★ **왜 여기인가.** 이건 «그 과목을 화면에서 어떻게 묶어 보여줄까» 라는 **표시 판정**이고,
#   이 리포에서 그 정본은 `SUBJECT_CONFIG` 하나다(`steamTables`·`publish` 와 같은 자리).
#   과목 `index.json` 의 `semester` 는 **집필 규칙**(앞 학기 개념은 가볍게 되짚는다)의 것이라
#   소비자가 다르다 — 둘 다 두되 **어긋나면 회귀가 잡는다.**
# ★ **표 하나로 적고 위 사전에 합친다.** 항목마다 두 줄씩 흩뿌리면 새 과목이 생긴 날
#   한쪽만 적히고, 그게 이 리포가 반복해 겪은 부류다.
# ★★ **교양 판정의 근거는 강의계획서의 이수구분이고, 실물로 확인했다** (2026-08-15).
#   읽는 법은 `python tools/extract_textbook.py --pdf <경로> --pages 1-1`.
# ★★★ **처음에 «리포에 없어 확인 불가» 라고 적었다가 정정했다.** 리포만 훑고 «0건» 을 냈는데
#   교재 폴더는 **읽기 허용 범위 안**이었다 — 규칙 11 이 말하는 *«범위를 확인하지 않은 0건은
#   「없다」가 아니라 「거기까지는 없다」»* 를 그대로 저질렀다. 사용자가 *"교재마다 내가 그
#   폴더 내에 강의계획서 넣어놨었는데?"* 로 짚어 줬다. **0건을 낼 때는 어디까지 봤는지 먼저 적는다.**
#   교과구분과 공개 여부는 별개다. 전공 기초로 쓰이는 교양도 있다.
_TAXONOMY = {
    "미적분학": ("1-1", "교양"),
    "열역학": ("2-1", "전공"), "공학수학 1": ("2-1", "전공"), "동역학": ("2-1", "전공"),
    "기계재료": ("2-1", "전공"), "고체역학": ("2-1", "전공"),
    "기계공작법": ("2-2", "전공"), "유체역학": ("2-2", "전공"),
    "응용열역학": ("2-2", "전공"), "응용고체역학": ("2-2", "전공"),
    "전기전자공학기초 및 실험": ("2-2", "전공"), "공학수학 2": ("2-2", "전공"),
    "행복한 삶과 가족": ("2-2", "교양"),
    "기계요소설계": ("3-1", "전공"), "수치해석": ("3-1", "전공"),
    "진동공학": ("3-1", "전공"),
    "계측공학": ("3-1", "전공"),
    # 2026-09-07 — 합치자마자 드러난 미선언 5개. 학기는 짐작하지 않고 그 과목
    # `data/<과목>/index.json` 의 `semester` 를 그대로 옮겼다(어긋나면 회귀가 잡는다).
    "시스템제어": ("3-1", "전공"), "열전달": ("3-1", "전공"),
    "응용유체역학": ("3-1", "전공"),
    "메카트로닉스": ("3-2", "전공"),
    "스마트생산시스템": ("4-1", "전공"),
    "항공역학": ("4-1", "전공"),
    "공학응용인공지능": ("4-1", "전공"),
    "피로파괴 및 소성역학": ("4-1", "전공"),
    "연소 및 에너지변환공학": ("4-1", "전공"),
    "품질 및 신뢰성공학개론": ("4-2", "전공"),
    "유한요소해석 및 최적설계": ("4-2", "전공"),
}
for _name, (_sem, _cat) in _TAXONOMY.items():
    SUBJECT_CONFIG.setdefault(_name, {}).update(semester=_sem, category=_cat)

# ── 「과목→로컬 포트」 — 이제 **홈 한 장**만 쓴다 ──────────────────────────
#
# 로컬에서 과목은 **워크트리마다 다른 포트**로 뜬다(thermo 8801 · math 8802 …). 그래서
# `열역학/ch01.html` 같은 상대 주소는 **자기 과목에서만** 맞고 남의 과목은 폴더가 아예 없다.
# **포트의 정본은 `tools/serve_site.vbs` 하나다** — 여기서 사본을 만들지 않고 그것을 읽는다.
#
# ★★ **소비자가 바뀐 자리다 (2026-08-15).** 이 배선은 원래 **사이드바**가 남의 과목으로
#   링크하려고 있었고, 사이드바를 «이 과목만» 으로 좁히면서 그날 함께 걷어냈다.
#   그런데 같은 날 사용자가 *"로컬이여도 과목 전부 나왔음 좋겠는데"* 라고 **홈**을 짚었다 —
#   필요가 사라진 것이 아니라 **자리가 옮겨진 것**이었다.
#   ★ 그래서 되살리되 **범위가 완전히 다르다:** 예전엔 **장마다**(300장) 포트 맵이 실렸고
#     지금은 **홈 한 장**의 링크에만 박힌다. 즉 «기능이 죽으면 배선도 죽인다» 는 그대로 옳았고,
#     되살아난 것은 죽은 기능이 아니라 **다른 기능의 필요**다.
# ★ 배포 번들의 홈은 이것을 안 쓴다 — 거기서는 한 사이트에 전 과목이 있어 상대 주소가 맞다.
SERVE_VBS = os.path.join(ROOT, "tools", "serve_site.vbs")
SUBJECT_BY_BRANCH = {}  # Clean-room public mirror (single unified tree)

VBS_PORT_RE = re.compile(r'Case\s+"([a-z0-9]+)"\s*\r?\n\s*port\s*=\s*(\d+)')


def ordered_chapters(chapters):
    """`index.json` chapters 를 **표시 순서**로 — `order` 가 있으면 그 값, 없으면 파일에 적힌 자리.

    재는 것: 사이드바·「다음 챕터」(SUBJECT_NAV 배열 순서)·홈 목록이 모두 이 순서를 따른다.
    장 번호·파일명은 안 바꾼다 — 강의 주차가 교재 장 순서와 다를 때 표시만 주차대로 둔다(2026-09-24 EE-W4 ⓑ).
    `order` 가 없는 장은 제 파일 자리를 order 로 쓴다(안정 정렬) — 선언 안 한 과목은 그대로다.
    """
    chapters = list(chapters or [])
    return [e for _, _, e in sorted(
        ((e.get("order", i) if isinstance(e, dict) else i), i, e) for i, e in enumerate(chapters))]


def _read_text(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return fh.read()
    except OSError:
        return ""


def local_ports(vbs_text, subject_by_branch, subject_names):
    """**언제나 빈 맵** — 과목마다 다른 포트가 없어졌다 (2026-09-06 구조 이전).

    옛 뜻: `serve_site.vbs` 의 브랜치→포트 표를 「과목 폴더 이름→포트」로 옮겨, 로컬에서
    다른 과목으로 가는 링크를 `http://localhost:<그 과목 포트>/…` 로 바꿔치기했다.
    그 치환이 필요했던 이유는 **과목마다 워크트리가 따로여서 서로의 파일이 없었기** 때문이다.

    21개 브랜치를 main 하나로 합친 뒤에는 `site/` 안에 전 과목이 함께 있어 **상대경로가
    그대로 맞는다** — 치환할 것이 없다. 빈 맵을 주면 호출부(링크 렌더)가 상대경로를 그대로
    쓰므로 로컬·배포가 같은 경로로 동작한다. 함수를 남겨 둔 것은 호출부와 회귀가 이 이름을
    쓰기 때문이고, 여기서 «이제는 안 바꾼다» 를 한 자리에 못 박아 둔다.
    """
    return {}


def is_placeholder(ch):
    """아직 안 쓴 장인가 — `{"placeholder": true}`. **순수 함수, 테스트가 직접 부른다.**

    표식은 `data/품질 및 신뢰성공학개론/ch08.json` 이 2026 여름에 이미 쓰고 있었는데
    **읽는 자가 하나도 없었다**(2026-09-07 실측: `tools/` 전수 grep 0건). 표식만 있고
    읽는 자가 없으면 그건 사람에게만 보이는 주석이다 — 이 리포가 여러 번 닫은 부류다.
    """
    return isinstance(ch, dict) and ch.get("placeholder") is True


def _is_placeholder(ch_path):
    try:
        with open(ch_path, encoding="utf-8") as fh:
            return is_placeholder(json.load(fh))
    except Exception:                                                   # noqa: BLE001
        return False                       # 못 읽는 것은 자리표가 아니라 결함이다


def planned_chapter(subject, entry, build_all, only_set):
    """이번 작업에서 만들 장. 목차와 실제 빌드가 같은 범위를 사용한다."""
    return (only_covers(only_set, subject, entry["file"])
            and (build_all or only_set is not None or entry.get("status") == "done"))


def local_navigation(local_tree, planned_tree):
    """다른 트리의 과목만 보충하고 이번 트리의 생성 예정 링크는 보존한다."""
    names = {row["name"] for row in planned_tree}
    return planned_tree + [row for row in local_tree if row["name"] not in names]


def lint_baseline(baseline, ch_path, rev):
    """리뷰 기준선(과거 시점 스냅샷)의 lint — **실패해도 빌드를 멈추지 않는다.**

    열린 날 2026-07-27. `--accept-review-rev=<과거 sha>`로 기준선을 옮기려 했더니
    **그 과거 데이터가 오늘 규칙에 걸려** 빌드가 죽었다(유니코드 첨자 24건 — 방금 우리가 고친 바로 그것들).

    구조적 모순이다: 검사를 새로 하나 추가할 때마다 **그보다 오래된 기준선은 영영 못 잡게 된다.**
    그런데 이 플래그의 존재 이유가 정확히 *"이번 개편 **직전** 대비 하이라이트"* 다 —
    기준선이 낡을수록 필요하고, 낡을수록 못 잡히는 셈이었다. 사용자 지적:
    *"변경점 예전에 했던것들 아직도 보이네"* 가 이 구조 때문이다.

    기준선은 **텍스트 비교용 참조일 뿐 화면에 나가지 않는다**(HTML로 빌드되는 것은 현재 파일이다).
    그러니 과거 데이터의 위반은 고칠 수도 없고 고칠 필요도 없다. 알리되 막지 않는다.
    현재 파일은 아래에서 `lint_chapter`가 그대로 strict하게 본다 — 그 경로는 손대지 않았다.
    """
    try:
        lint_chapter(baseline, ch_path)
    except ValueError as exc:
        print("[review baseline lint 무시]", rev, os.path.relpath(ch_path, ROOT),
              "— 과거 시점 데이터라 오늘 규칙에 걸릴 수 있다(비교용 참조일 뿐 화면에 안 나감):",
              str(exc).rsplit(": ", 1)[-1])


def review_hold(idx, accepting):
    """기준선을 밀려는데 그 과목이 **검수 보류**를 선언했으면 그 선언을 돌려준다 (2026-08-13).

    판정을 `main()` 이 아니라 여기 두는 이유는 `guard_bash.deny_reason` 과 같다 —
    **테스트가 볼 수 있어야** 규칙이 잠긴다. 잠금 `test_review_hold_blocks_baseline_move`.
    """
    return (idx.get("reviewHold") or None) if accepting else None


def review_display_enabled(idx, enabled=True):
    """Subject opt-out hides content and viewer changes without acknowledging them."""
    return enabled and idx.get("reviewHighlights") is not False


def review_unseen(idx, chapter_file):
    """사용자가 **아직 안 본 장**인가 — 그렇다면 빌드가 기준선을 HEAD 로 유지한다 (2026-09-18).

    `reviewSeen` = `{"chNN": "<근거: 날짜 · 사용자 지적/「봤다」>"}`. 선언 밖 장은 안 본 장이다.
    판정선: 사용자 *"아예 보지도 않은 과목을 왜 변경점 표시를 하는거야 … 지적을 했으니까 봤으니
    표시 하는게 맞는데"* — 변경점은 본 장에만 뜬다. 보류(`reviewHold`)가 있으면 보류가 이긴다.
    선언이 없는 과목은 `None` — 잠금 `test_review_marks_only_on_seen_chapters` 가 선언을 강제한다.
    """
    seen = idx.get("reviewSeen")
    if not isinstance(seen, dict):
        return None
    if idx.get("reviewHold") or "*" in seen:
        return False
    return os.path.splitext(chapter_file)[0] not in seen


def accept_target(ch_path, as_built, rev, head):
    """이 챕터의 기준선을 **어느 커밋에서** 뜰 것인가 — `(rev, 작업트리인가)` (2026-08-13).

    `--accept-review` 는 **작업 트리**를 그대로 기준선으로 삼는다(내용 = HEAD + 미커밋 변경).
    그래서 창의 끝은 HEAD 이고, 미커밋 변경이 있으면 그 자체가 삼킴이다(`uncommitted`).
    """
    if as_built:
        return (read_build_record(ch_path).get("rev") or ""), False
    if rev:
        return rev, False
    if head:
        return "HEAD", False
    return "HEAD", True


def print_swallow_block(unacked):
    """거부 출력 — **무엇을 삼키는지와 푸는 법**을 화면에 낸다 (2026-08-13).

    출력만 하고 넘어가면 다음 세션이 그 줄을 안 읽는다. 그래서 `main()` 은 이 출력을 낸 뒤
    **아무것도 밀지 않고 exit 1** 한다 — 되돌리기가 비싸기 때문이다(스냅샷은 git 밖이라
    삼킨 것을 되살리려면 과거 sha 를 찾아 다시 수락하는 수밖에 없다).
    """
    print("[기준선 이동 거부] 사용자가 못 본 것이 삼켜진다 — 아무 기준선도 밀지 않았다.")
    by_chapter = {}
    for rel, kind, sha, note in unacked:
        by_chapter.setdefault(rel, []).append((kind, sha, note))
    for rel, rows in sorted(by_chapter.items()):
        record = read_build_record(os.path.join(ROOT, rel))
        built = str(record.get("rev") or "(기록 없음)")
        commits = [row for row in rows if row[0] == "commit"]
        print("  %s — 마지막 빌드 %s%s%s"
              % (rel, built[:7], (" (" + str(record.get("at")) + ")") if record.get("at") else "",
                 (" 이후 이 챕터로 들어온 커밋 %d개" % len(commits)) if commits else ""))
        for kind, sha, note in rows:
            print("      " + (sha[:7] + "  " if sha else "[" + kind + "] ") + note)
        if commits:
            print("      → 이 수정들은 사용자 화면에 **변경점 표시 없이** 반영된다.")
            print("      푸는 법 ⑴ 사용자가 본 화면 시점으로 민다: --accept-review-as-built")
            print("      푸는 법 ⑵ 사용자가 이미 봤으면 명시한다: --accept-review-user-saw="
                  + ",".join(sha for _k, sha, _n in commits))
            history = record.get("history") or []
            if history:
                print("      (그보다 옛 화면이었으면 그 sha 로 민다 — 최근 빌드: "
                      + ", ".join(str(h.get("rev"))[:7] for h in history[:5]) + ")")
        if any(kind == "unbuilt" for kind, _s, _n in rows):
            print("      → 먼저 python tools/build_site.py --all --quiet 로 빌드한 뒤 민다"
                  " — 승인 플래그로는 못 푼다(무엇을 봤는지 관측이 없다).")
        if any(kind in ("dirty", "uncommitted") for kind, _s, _n in rows):
            print("      → python tools/commit.py 로 커밋하고 다시 빌드한 뒤 민다"
                  " — 승인 플래그로는 못 푼다(화면이 어느 커밋과도 같지 않다).")


#: 전 장을 통틀어 «같은 부류» 가 몇 번 나왔는지 — 챕터 순서대로 쌓인다.
#  화면에는 전역 상태가 없어서(챕터 HTML 은 서로 독립) 빌드가 세어 넣는다.
#  `render.build_chapter` 가 읽고(앞 장까지의 수) 쓴다(이 장의 수를 더한다).
REVIEW_NOTE_SEEN = {}


def index_number_mismatch(entry, source_path):
    """index.json 장 항목의 `chapterNumber` 가 그 장 파일의 `chapterNumber` 와 다르면 사유, 같으면 None. 순수에 가깝다(파일 하나 읽음).

    열린 날 2026-11-20 — 동역학 사이드바가 「93 중간고사 모의고사 2판」을 띄우고 요약 장이 빠졌다(사용자 「얘는 왜 90장이 없어?」).
    사이드바 링크는 index 번호로 `chNN.html` 을 만드는데, 번호를 갈아 끼운 뒤 index 만 옛 번호(ch92.json → 93 · ch93.json → 92 ·
    ch95.json → 90)로 남아 링크가 엉뚱한 장으로 가거나 없는 장을 가리켰다. 파일과 index 를 같은 수로 묶는다.
    """
    try:
        with open(source_path, encoding="utf-8") as fh:
            num = json.load(fh).get("chapterNumber")
    except (OSError, ValueError):
        return None
    if num is None or num == entry.get("chapterNumber"):
        return None
    return ("chapters[" + str(entry.get("file")) + "] 의 chapterNumber " + str(entry.get("chapterNumber"))
            + " 이 장 파일의 " + str(num) + " 과 다르다 — 사이드바 링크가 ch" + str(entry.get("chapterNumber")).zfill(2)
            + ".html 로 간다. 한쪽을 맞출 것")


def build_and_record(template, subject, cfg, ch_path, chapter_nav, review_enabled,
                     course_tree, local_ports=None):
    """챕터를 빌드하고 **그 빌드가 어느 커밋 시점인지** 남긴다 (2026-08-13).

    기록을 이 한 곳에서만 하는 이유: 호출부가 둘(수락 대상 / 그 밖)이라 각자 적으면 한쪽이
    빠지고, 빠진 챕터는 *"사용자가 본 화면이 어느 커밋인지 모른다"* 가 되어 그 다음 수락이
    통째로 막힌다. 트리거를 **반드시 하는 일**(빌드)에 건다 — AGENTS 「방지장치의 트리거」.
    """
    out, mirror = build_chapter(template, subject, cfg, ch_path, chapter_nav, review_enabled,
                                course_tree, note_seen=REVIEW_NOTE_SEEN, local_ports=local_ports)
    if not os.environ.get("BUILD_OUT_ROOT"):
        record_build(ch_path)
    return out, mirror


def _accept_scope(only, sections, formulas):
    """수락 **범위**를 출력에 적는다 (2026-08-07).

    예전 출력은 `only=` 만 찍었다 — `--accept-review-section` 으로 좁혀 수락해도 화면에는
    범위가 **한 글자도 안 나왔다.** 부분 수락은 되돌리기 어려운데(스냅샷은 git 밖이다)
    무엇을 수락했는지 로그에 남지 않으면 나중에 대조할 근거가 없다.
    """
    for label, value in (("only", only), ("section", sections), ("formula", formulas)):
        if value:
            return " " + label + "=" + ",".join(value)
    return ""


def accept_review_chapter_needs_subject(argv):
    """기준선 수락에 장만 한정하고 과목을 안 한정했는가 — 그러면 전 과목의 같은 이름 장이 함께 밀린다."""
    has_chapter = any(a.startswith("--accept-review-chapter=") for a in argv)
    has_subject = any(a.startswith("--accept-review-subject=") for a in argv)
    return has_chapter and not has_subject


def main():
    if "--help" in sys.argv[1:] or "-h" in sys.argv[1:]:
        print(USAGE)
        return 0
    bad = unknown_flags(sys.argv[1:])
    if bad:
        print("[거부] 모르는 깃발 " + " ".join(bad) + " — 조용히 무시하면 「켰다고 믿는」 상태가 된다\n" + USAGE)
        return 2
    if any(a.startswith("--preserve-review-baseline=") for a in sys.argv[1:]):
        print("[거부] --preserve-review-baseline 은 값 없이 쓴다")
        return 2
    # --engine=v2: V2 단일 파이프라인(수식 컴파일러 tools/v2/mathc.py + KaTeX 렌더) — docs/2026-11-26-V2-브리핑.md.
    #   2026-11-26 전환: 기본 v2(전 과목 site/ 빌드 · audit_zip_browser 13검사 × 375/768/1440 결함 0 · 근거 review-artifacts/2026-11-26-v2-전환-전수.md).
    #   --engine=v1 은 되돌림 비상구로만 남긴다. 값은 환경변수로 넘겨 병렬 lint 프로세스도 같은 엔진을 본다.
    engine = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--engine=")), "v2")
    if engine not in ("v1", "v2"):
        print("[거부] --engine 은 v1 또는 v2")
        return 2
    os.environ["MAJOR_VIEWER_ENGINE"] = engine
    preserve_review_baseline = "--preserve-review-baseline" in sys.argv[1:]
    if preserve_review_baseline and any(a.startswith("--accept-review") for a in sys.argv[1:]):
        print("[거부] --preserve-review-baseline 과 --accept-review* 는 함께 못 쓴다 — 기준선 보존과 수락이 충돌한다")
        return 2
    try:
        only_set = parse_only(sys.argv[1:])
    except ValueError as exc:
        print("[거부]", exc, "\n" + USAGE)
        return 2
    if only_set is not None and "--all" in sys.argv:
        print("[거부] --all 과 --only 는 함께 못 쓴다 — 어느 쪽이 이겼는지 화면으로 알 수 없다\n" + USAGE)
        return 2
    if any(a.startswith("--prune-assets=") for a in sys.argv[1:]):
        print("[거부] --prune-assets 는 값 없이 쓴다")
        return 2
    prune_assets = "--prune-assets" in sys.argv[1:]
    if run_preflight() != 0:
        return 1
    if prune_assets and only_set is None and "--all" not in sys.argv[1:] and not any(
        a.startswith("--accept-review") for a in sys.argv[1:]
    ):
        removed, removed_bytes = prune_unused_assets(out_root())
        print("[자산 정리] 미참조 구판 viewer.* %d개 제거 (%.2f MB)" % (len(removed), removed_bytes / 1048576.0))
        return 0
    build_all = "--all" in sys.argv
    accept_review = "--accept-review" in sys.argv
    accept_review_head = "--accept-review-head" in sys.argv
    # --accept-review-rev=<sha>: 기준선을 임의 커밋으로 잡는다 (2026-07-27 신설 —
    # "이번 개편 직전 대비 하이라이트"처럼 HEAD도 현재 파일도 아닌 시점이 필요할 때).
    accept_review_rev = next((a.split("=", 1)[1] for a in sys.argv
                              if a.startswith("--accept-review-rev=")), None)
    # --accept-review-only=theory,derivation,practice: **본 데까지만** 기준선을 수락한다
    # (2026-07-30 신설). 전체 수락은 아직 안 본 뒷부분의 변경 표시까지 지워 버린다 —
    # 자세한 경위는 buildlib/review.accept_review_baseline 독스트링.
    accept_review_only = next((a.split("=", 1)[1] for a in sys.argv
                               if a.startswith("--accept-review-only=")), None)
    accept_review_only = ([s.strip() for s in accept_review_only.split(",") if s.strip()]
                          if accept_review_only else None)
    if accept_review_only:
        accept_review = True
    # --accept-review-section=sec-a,sec-b: 수락 단위를 **이론 절**까지 좁힌다 (2026-08-06).
    # 사용자: *"3.4절 이 정도까지만 변경점 표시하고 그 이후는 표시하지 말아줘. 내가 순식간에
    # 다 읽는 상황이 아니라 표기해도 차이를 못 느껴서 의미가 없으니까."* — 아직 도달하지 않은
    # 절의 표시는 대조할 기억이 없어 잡음이다. 컬렉션 단위(`--accept-review-only`)로는 못 한다:
    # theory 를 통째로 수락하면 **이미 본 앞 절의 표시까지 지워진다**.
    accept_review_section = next((a.split("=", 1)[1] for a in sys.argv
                                  if a.startswith("--accept-review-section=")), None)
    accept_review_section = ([s.strip() for s in accept_review_section.split(",") if s.strip()]
                             if accept_review_section else None)
    if accept_review_section:
        accept_review = True
    # --accept-review-formula=f-a,f-b: 수락 단위를 **유도 카드**까지 좁힌다 (2026-08-07).
    # 사용자: *"12장 공식 2까지 봤어 … 확인했어 하는 의미는 변경점 옮겨달라는거야."*
    # 유도는 카드를 한 장씩 넘기며 보는데 수락 단위가 컬렉션까지밖에 없어서, 앞 두 장을
    # 봤다고 말해도 **전부 수락(뒷 카드 표시까지 소실)이냐 아무것도 안 하느냐** 둘뿐이었다.
    # 2026-08-06 에 이론에서 닫은 것과 같은 부류다 — 그때 단위를 **이론에만** 내려서 다시 열렸다.
    accept_review_formula = next((a.split("=", 1)[1] for a in sys.argv
                                  if a.startswith("--accept-review-formula=")), None)
    accept_review_formula = ([s.strip() for s in accept_review_formula.split(",") if s.strip()]
                             if accept_review_formula else None)
    if accept_review_formula:
        accept_review = True
    # --accept-review-chapter=ch01: 기준선 수락을 **그 챕터에만** 적용한다 (2026-07-30 신설).
    # 이게 없으면 `--accept-review` 가 전 챕터의 검수 상태를 한 번에 날린다 — 아직 안 본
    # 다른 챕터의 변경 표시까지 사라지고, 스냅샷은 git 밖이라 되돌릴 방법도 마땅치 않다.
    # 빌드 자체는 계속 전 챕터를 돈다(사이트가 갈라지면 안 된다) — 수락 범위만 좁힌다.
    accept_review_chapter = next((a.split("=", 1)[1] for a in sys.argv
                                  if a.startswith("--accept-review-chapter=")), None)
    # --accept-review-subject=<과목 폴더>: 수락을 **그 과목**에만 적용한다 (2026-09-13 신설).
    #   평탄화 뒤 한 트리에 21과목이 있어 `ch07` 은 열 과목에 있다 — 챕터 이름만으로는 한 과목을
    #   못 고르고, 다른 과목의 `reviewHold` 가 이 과목의 수락을 막는다(실측: 공학수학 2 ch07 복구를
    #   기계공작법·수치해석 보류가 차례로 막았다). 없으면 옛날처럼 전 과목의 그 챕터가 대상이다.
    accept_review_subject = next((a.split("=", 1)[1] for a in sys.argv
                                  if a.startswith("--accept-review-subject=")), None)
    # ★ 챕터만 주고 과목을 안 주면 거부한다(2026-09-19). `ch07` 하나로 공수2 를 밀려다 응용열·열역학 등
    #   다른 과목 ch07 여덟 장의 기준선이 함께 as-built 로 밀렸다 — 스냅샷은 git 밖이라 되돌릴 기록이 없다.
    #   잠금 test_accept_chapter_requires_subject.
    if accept_review_chapter_needs_subject(sys.argv):
        print("[거부] --accept-review-chapter= 는 --accept-review-subject=<과목 폴더> 와 함께만 쓴다 — "
              "장 이름은 여러 과목에 있다")
        sys.exit(1)

    def accept_covers(subject, entry_file):
        """이번 수락이 (과목, 챕터 파일)을 덮는가 — 보류 게이트·삼킴 게이트·수락 루프가 같은 자를 쓴다."""
        if accept_review_subject and subject != accept_review_subject:
            return False
        # 쉼표 목록(ch01,ch02)도 받는다 — 2026-10-07 「ch01,ch02,ch03」 을 한 이름으로 보고 아무 장도 안 밀린 채
        #   「all checks passed」 만 찍었다(사용자 「유체 1장 변경점 밀어」 뒤 홈에 변경 8 그대로).
        if accept_review_chapter and os.path.splitext(entry_file)[0] not in accept_review_chapter.split(","):
            return False
        return True
    # ★★ --accept-review-as-built: 기준선을 **사용자가 마지막으로 본 화면**의 커밋으로 잡는다
    #   (2026-08-13 신설). *"다 봤어"* 의 기준은 **시각이 아니라 커밋**이다 — 검수 중에 들어온
    #   수정은 그 사람 화면의 변경점 목록에 애초에 없다. 그 sha 는 빌드가 남긴다
    #   (`.review-snapshot/chNN.built.json` · buildlib/review.py 「빌드 시점 기록」이 정본).
    #   그 사이 커밋이 없으면 HEAD == 빌드 sha 라 `--accept-review-head` 와 결과가 같다.
    accept_review_as_built = "--accept-review-as-built" in sys.argv
    # --accept-review-user-saw=<sha,…>: 삼켜질 커밋을 **사람이 명시로** 승인한다.
    #   플래그 없이 조용히 넘어가는 길은 만들지 않는다 — 경고는 경고 더미에 묻히고, 이 건은
    #   사용자가 **신뢰의 문제**로 말했다(*"변경해놓고 자꾸 누락하면"*).
    accept_review_user_saw = next((a.split("=", 1)[1] for a in sys.argv
                                   if a.startswith("--accept-review-user-saw=")), None)
    accept_review_user_saw = ([s.strip() for s in accept_review_user_saw.split(",") if s.strip()]
                              if accept_review_user_saw else None)
    review_enabled = os.environ.get("REVIEW_HIGHLIGHTS", "1") != "0"
    template = assemble(path=TEMPLATE)
    lint_viewer_css_comments(template)
    lint_viewer_setting_registry(template)
    data_root = os.path.join(ROOT, "data")
    # ★ 과목이 없는 워크트리(main = 공통 정본)에서는 **실패가 아니라 「해당 없음」이다**
    #   (신설 2026-08-16). 예전에는 `os.listdir` 이 FileNotFoundError 로 죽어서 exit 1 이 났고,
    #   그러면 배치와 사람 둘 다 **«빌드가 깨졌다»** 로 읽는다 — 실제로는 잴 콘텐츠가 없을 뿐이다.
    #   AGENTS 「알려진 함정」의 *"「대상이 아닌 과목」은 실패가 아니다"* 와 같은 자리이고,
    #   `test_checks.py --fail-only` 가 같은 상황에서 이미 `[해당 없음]` 을 찍고 exit 0 이다.
    #   ★ 조용히 넘어가지 않는다 — **한 줄로 찍는다.** 안 찍으면 «안 돈 것»과 «통과한 것»이 같아진다.
    if not os.path.isdir(data_root):
        print("[해당 없음] 이 워크트리에는 data/ 가 없다(공통 정본) — 빌드할 과목 0개")
        print("            콘텐츠 빌드는 각 과목 워크트리에서 돈다.")
        return 0
    built = []
    build_failures = []          # (챕터 상대경로, 마지막 오류 줄) — 끝까지 돌고 한 번에 낸다
    # ★ 기본 빌드가 **건너뛴** 챕터 (신설 2026-08-12). 아래 마지막에 한 줄로 알린다 —
    #   왜 필요한지는 그 자리 주석이 정본이다.
    skipped_todo = []
    home_subjects = []
    subjects_meta = []
    for subject in sorted(os.listdir(data_root)):
        idx_path = os.path.join(data_root, subject, "index.json")
        if not os.path.isfile(idx_path):
            continue
        cfg = SUBJECT_CONFIG.get(subject)
        if cfg is None:
            print("[skip] subject not in SUBJECT_CONFIG:", subject)
            continue
        idx = json.load(open(idx_path, encoding="utf-8"))
        idx["chapters"] = ordered_chapters(idx.get("chapters"))   # 표시 순서 — 아래 nav·트리·홈이 같은 순서를 쓴다
        chapter_nav = []
        for entry in idx.get("chapters", []):
            # 장별 실험 단추(`labs`)는 걷었다 — 실험은 과목 머리 「회로 랩」 한 곳에서 다 고른다
            # (2026-11-20 사용자 「실험 회로랩가면 다 있어야지 왜 별도로 나타내게 하지」 · 홈 카드 밑
            # LAB 줄은 「목차 느낌으로 밑에 달지 말라니까」). 선언이 남아 있으면 조용히 무시하지 않고 막는다.
            if entry.get("labs"):
                raise ValueError(idx_path + ": ch" + str(entry["chapterNumber"]).zfill(2)
                                 + " 의 labs 는 폐지됐다 — 실험 회로는 lab/index.html 의 PRESETS 에 더한다")
            source_path = os.path.join(data_root, subject, entry["file"])
            if os.path.isfile(source_path):
                bad = index_number_mismatch(entry, source_path)
                if bad:
                    raise ValueError(idx_path + ": " + bad)
                chapter_nav.append({
                    "number": entry["chapterNumber"],
                    "title": entry["chapterTitle"],
                    "status": entry.get("status", "todo"),
                    "href": "ch" + str(entry["chapterNumber"]).zfill(2) + ".html",
                })
        home_subjects.append({
            "name": subject,
            "coverSub": cfg.get("coverSub", ""),
            # 홈이 묶는 축은 **표시 판정**이라 `SUBJECT_CONFIG` 가 정본이다(위 `_TAXONOMY`).
            "semester": cfg.get("semester", ""),
            "category": cfg.get("category", ""),
            "chapters": chapter_nav,
        })
        subjects_meta.append((subject, cfg, idx, chapter_nav))

    # 사이드바 아코디언용 전체 과목 트리 — 모든 챕터 페이지에 동일하게 주입한다.
    course_tree = []
    for subject, cfg, idx, chapter_nav in subjects_meta:
        chaps = []
        for entry in idx.get("chapters", []):
            source_path = os.path.join(data_root, subject, entry["file"])
            if not os.path.isfile(source_path) or _is_placeholder(source_path):
                continue
            num = entry["chapterNumber"]
            fname = "ch" + str(num).zfill(2) + ".html"
            already = os.path.isfile(os.path.join(out_root(), "site", subject, fname))
            chaps.append({
                "number": num,
                "title": entry["chapterTitle"],
                "status": entry.get("status", "todo"),
                "fname": fname,
                "built": already or planned_chapter(subject, entry, build_all, only_set),
            })
        # 사이드바 장 번호 숨김은 과목이 선언한다(`index.json` `sidebarHideChapterNumbers`) — 번호가 뒤섞여도
        # 수업 순서(공수2 7→9→8)면 번호가 뜻을 갖고, 주차순 배치(전전 ch16 이 9주차)면 헷갈린다. 기계는 둘을 못 가른다.
        course_tree.append({"name": subject, "chapters": chaps,
                            "hideNo": bool(idx.get("sidebarHideChapterNumbers"))})

    # ★ 통합 배포에서는 전 과목 트리를 주입받는다 (2026-07-26).
    # 과목 = 브랜치 = worktree라 이 워크트리의 data/ 에는 자기 과목뿐이다. 그래서 위 루프만으로는
    # 사이드바에 과목이 하나만 들어가고, 뷰어가 이미 구현해 둔 '과목별 접기 + 다른 과목으로 이동'이
    # 화면에 나타날 수 없었다(사용자 지적: 요구사항인데 실현이 안 돼 있다).
    # deploy_all.py가 모든 워크트리를 먼저 훑어 만든 트리를 이 환경변수로 넘긴다.
    # 로컬 단일 워크트리 빌드에서는 설정하지 않는다 — 다른 과목 HTML이 없어 링크가 404가 되기 때문.
    merged_tree = os.environ.get("MERGED_COURSE_TREE")
    if merged_tree and os.path.isfile(merged_tree):
        with open(merged_tree, encoding="utf-8") as fh:
            course_tree = json.load(fh)
    else:
        # ★ 로컬 빌드도 전 과목 트리를 쓴다 (2026-07-28, 사용자 지적으로 방침 전환).
        # 예전 주석은 *"로컬에서는 설정하지 않는다 — 다른 과목 HTML이 없어 404가 된다"* 였다.
        # 그런데 로컬에서 과목은 **워크트리마다 다른 포트**로 이미 떠 있다(serve_site.vbs).
        # 그러니 없는 것이 아니라 **주소가 다른 것**이고, 뷰어가 포트로 보내면 링크가 산다.
        # 실패해도 빌드를 막지 않는다 — 자기 과목만 담긴 트리로 조용히 되돌아간다.
        try:
            import deploy_all                       # 지연 임포트: deploy_all 이 이 모듈을 import 한다
            # trees_to_build — 리포 밖(Codex) 워크트리가 사이드바 제목을 선점하지 않게(2026-09-17).
            local_tree = deploy_all.local_course_tree(
                deploy_all.trees_to_build(deploy_all.worktrees()))
            if local_tree:
                course_tree = local_navigation(local_tree, course_tree)
        except Exception as exc:                    # noqa: BLE001 — 어떤 이유든 빌드는 계속한다
            print("[warn] 전 과목 트리 수집 실패, 자기 과목만 넣는다:", exc)

    # ★★ **홈은 로컬에서도 전 과목을 보여준다** (2026-08-15, 사용자 지적:
    #   *"로컬이여도 과목 전부 나왔음 좋겠는데"*). 사이드바는 «이 과목만» 으로 좁혔지만
    #   **홈은 반대다** — 거기가 «나머지를 보러 가는 자리» 이기 때문이다(그래서 좁힐 수 있었다).
    #   위에서 이미 전 과목 트리를 모아 뒀으니 홈도 그것을 쓴다. 없으면 자기 과목만 남는다.
    #   ★ 링크는 **런타임에** 포트로 바뀐다(`build_home` 이 심는 스크립트) — 빌드 시점에 박으면
    #     같은 산출물이 배포에서 못 쓰인다. 사용자 확인: *"로컬호스트만 교체해서"*.
    # ★ 「이 워크트리에 챕터가 있나」는 **남의 과목을 붙이기 전에** 센다 — 붙인 뒤에 세면
    #   전 과목 홈 때문에 언제나 참이 되어, 챕터 0개인 과목이 다시 «nothing to build» 로
    #   넘어진다(실측 2026-08-15: 붙이자마자 일곱 갈래가 그대로 빨간불로 돌아갔다).
    own_has_chapters = any(s.get("chapters") for s in home_subjects)
    if len(course_tree) > len(home_subjects):
        known = {s["name"] for s in home_subjects}
        for entry in course_tree:
            if entry["name"] in known:
                continue
            home_subjects.append({
                "name": entry["name"],
                "coverSub": SUBJECT_CONFIG.get(entry["name"], {}).get("coverSub", ""),
                "semester": SUBJECT_CONFIG.get(entry["name"], {}).get("semester", ""),
                "category": SUBJECT_CONFIG.get(entry["name"], {}).get("category", ""),
                "chapters": [dict(c, href=c.get("fname")) for c in entry.get("chapters", [])],
            })
        home_subjects.sort(key=lambda s: (s.get("semester") or "~", s["name"]))

    # 과목 간 딥링크·홈 카드가 함께 쓰는 「과목 폴더 이름 → 로컬 포트」 표. 한 번만 잰다 —
    # 소비자가 늘었다고(홈 → 챕터 본문) 계산까지 소비자 수만큼 반복할 이유는 없다.
    chapter_ports = local_ports(_read_text(SERVE_VBS), SUBJECT_BY_BRANCH,
                                [s["name"] for s in home_subjects])

    # ★★ 검수 보류 — 사용자가 *"옮기지마"* 라고 한 동안은 기준선을 못 민다 (신설 2026-08-13).
    #
    # 실사고: 2026-08-12 검수 배치에서 사용자가 *"변경점 표시 옮기지마 판정할거 내가 채팅
    # 보내기 전에 지금 검수한거 보고 있어"* 라고 못 박았는데, 인박스의 「남은 순서」 7번에
    # *"마지막에 기준선 이동"* 이 **대기**로 적혀 있었고 세션을 닫으며 그것을 실행했다.
    # 그 결과 회차 1~12 의 수정 **84항목**이 화면에서 통째로 사라졌다(ch01 24·ch02 33·ch03 3·
    # ch04 5·ch05 17·ch06 2). 사용자가 다음 세션에 *"변경점 표시 어디갔어"* 로 발견했다.
    #
    # 구조가 원인이다 — **보류는 채팅에만 있고 계획은 파일에 있었다.** 파일이 이긴다.
    # 그래서 보류를 **파일에 적고 기계가 읽게** 한다. 푸는 방법은 우회 플래그가 아니라
    # `index.json` 에서 `reviewHold` 를 **지우는 것**이다 — 그게 곧 사용자의 *"다 봤어"* 이고,
    # 지운 사실이 커밋 diff 에 남아 *왜 밀었나* 가 기록된다.
    accepting = bool(accept_review or accept_review_head or accept_review_rev
                     or accept_review_as_built)
    if accepting:
        for subject, cfg, idx, chapter_nav in subjects_meta:
            # `--accept-review-chapter=chNN` 이면 그 장이 없는 과목은 이번 수락과 무관하다 —
            # 그 과목의 보류로 다른 과목의 수락을 막으면 「과목 = 폴더」(2026-09-06 평탄화)에서
            # 어느 과목도 못 민다(실측 2026-09-13: 기계공작법 보류가 공학수학 2 ch07 복구를 막았다).
            if not any(accept_covers(subject, e["file"]) for e in idx.get("chapters", [])):
                continue
            hold = review_hold(idx, accepting)
            if hold:
                print("[기준선 보류]", subject, "— 기준선을 밀지 않았다.")
                print("  선언:", json.dumps(hold, ensure_ascii=False))
                print("  푸는 법: 사용자가 «다 봤어» 라고 하면 data/%s/index.json 의"
                      " reviewHold 를 지우고 다시 돌린다." % subject)
                return 1

    # ★★ 삼킴 게이트 — **사용자가 못 본 커밋**을 기준선이 조용히 먹지 못하게 막는다 (2026-08-13).
    #
    #   실사고: 사용자가 *"5장은 다 봤어"* 라고 한 **시각**의 HEAD 를 잡았는데, 그 10분 전에
    #   ch05 커밋 둘(4870d24·7408c6d)이 들어와 있었다. 둘 다 사용자가 요청해 고친 것인데
    #   기준선이 그 뒤로 잡혀 **변경점 표시가 아예 안 붙었다.**
    #   사용자: *"이러면 내가 신뢰를 못 하는데 변경해놓고 자꾸 누락하면."*
    #
    #   ★ 원인은 부주의가 아니라 **관측의 부재**다 — 기준선을 밀 때 무엇이 삼켜지는지 아무도
    #     세지 않았다. 그래서 ⑴ 빌드가 자기 시점을 남기고(`build_and_record`) ⑵ 그 시점과
    #     밀려는 시점 사이의 커밋을 **세어 출력하고** ⑶ 사람이 명시로 승인하지 않으면 **거부**한다.
    #   ★ 판정은 `unacknowledged_swallows` **한 곳**이다 — 여기 조건을 다시 적지 않는다.
    #   ★ 전수 판정을 **먼저** 돌리고 하나라도 걸리면 아무 챕터도 안 민다 — 부분 적용은
    #     되돌리기가 더 비싸다(스냅샷은 git 밖이다).
    swallow_by_chapter = {}
    if accepting:
        findings = []
        for subject, cfg, idx, chapter_nav in subjects_meta:
            for entry in idx.get("chapters", []):
                ch_path = os.path.join(data_root, subject, entry["file"])
                if not os.path.isfile(ch_path):
                    continue
                if not accept_covers(subject, entry["file"]):
                    continue
                target, working_tree = accept_target(ch_path, accept_review_as_built,
                                                     accept_review_rev, accept_review_head)
                rel = os.path.relpath(ch_path, ROOT).replace(os.sep, "/")
                rows = baseline_move_findings(ch_path, target, working_tree=working_tree)
                swallow_by_chapter[rel] = rows
                findings.extend((rel,) + row for row in rows)
        unacked = unacknowledged_swallows(findings, accept_review_user_saw)
        if unacked:
            print_swallow_block(unacked)
            return 1

    # 참고 장(referenceChapters)은 정규 진도/네비게이션에는 넣지 않되 빌드·검증 대상에는 포함한다.
    from buildlib.checks_content import excluded_chapters_in
    for s, _cfg, idx, _nav in subjects_meta:
        _, invalid = excluded_chapters_in(idx)
        if invalid:
            raise ValueError(s + str(invalid))
        for ref in idx.get("referenceChapters", []):
            path = os.path.join(data_root, s, ref["file"])
            if not os.path.isfile(path) or index_number_mismatch(ref, path) or _is_placeholder(path):
                raise ValueError("참고 장 원본 확인 " + path)
            idx["chapters"].append(ref)

    # 로컬 학습판에서만 통합한다. 복습판 임시 빌드와 배포·별도 출력은 독립이다.
    paired = (not os.environ.get("BUILD_EDITION") and not os.environ.get("BUILD_OUT_ROOT")
              and os.environ.get("SITE_TRACK", "").strip().lower() != "public"
              and os.path.isfile(os.path.join(ROOT, "data", "학기말-통합.json")))
    review_only = set()
    if only_set is not None:
        # ★ 적은 장이 실재하는지 먼저 — 오타면 「0장 빌드 · 통과」로 보인다(모르는 깃발 거부와 같은 부류).
        known = {s + "/" + os.path.splitext(e["file"])[0]
                 for s, _c, i, _n in subjects_meta for e in i.get("chapters", [])}
        # 통합판에는 구판 index에 없는 복습판 전용 장도 있다. 실제 원고만 인정한다.
        if paired:
            from buildlib import semester_home as _sh
            review_keys = {k.with_suffix('').as_posix() for k, f in _sh.sources().items()
                           if f.parent.name == "복습판" and f.is_file()}
            review_only = (only_set & review_keys) - known
        missing = sorted(only_set - known - review_only)
        if missing:
            print("[거부] --only 에 없는 장: " + ", ".join(missing) + " — index.json 의 과목/장 이름으로 적을 것")
            return 2
    # 장이 넷 이상이면 lint 를 여러 프로세스로 먼저 돌려 둔다(render.PRELINT 독스트링) — `--jobs=1` 이면 끈다.
    _jobs = int(next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--jobs=")),
                     max(1, (os.cpu_count() or 2) - 1)))
    _targets = [os.path.join(data_root, s, e["file"])
                for s, _c, i, _n in subjects_meta for e in i.get("chapters", [])
                if os.path.isfile(os.path.join(data_root, s, e["file"]))
                and planned_chapter(s, e, build_all, only_set)
                and not _is_placeholder(os.path.join(data_root, s, e["file"]))]
    if _jobs > 1 and len(_targets) >= 4 and not accepting:
        from multiprocessing import Pool
        from buildlib import render as _render
        with Pool(min(_jobs, len(_targets))) as _pool:
            for _p, _key, _out, _err, _chjson in _pool.imap_unordered(_render.prelint_one, _targets):
                _render.PRELINT[_p] = (_key, _out, _err, _chjson)
    enable_batch_git_cache(True)
    for subject, cfg, idx, chapter_nav in subjects_meta:
        # Explicit subject display opt-out preserves seen history and review snapshots.
        subject_review_enabled = review_display_enabled(idx, review_enabled)
        for entry in idx.get("chapters", []):
            ch_path = os.path.join(data_root, subject, entry["file"])
            if not os.path.isfile(ch_path):
                continue
            if not only_covers(only_set, subject, entry["file"]):
                continue
            rel = os.path.relpath(ch_path, ROOT).replace(os.sep, "/")
            # ★ 기준선 복구 — `reviewHold` 가 기준선 sha 를 선언했는데 스냅샷 파일이 없으면 그 커밋에서
            #   되살린다(2026-09-13 신설). `.review-snapshot/` 은 git 밖이라 폴더 이동(2026-09-06
            #   평탄화)으로 통째로 사라졌고, 없으면 변경점 0건으로 **조용히** 렌더된다. 보류가 적어 둔
            #   sha 가 곧 사용자가 마지막으로 인정한 기준선이므로 그것을 쓴다 — 밀기가 아니라 복원이다.
            hold_rev = (idx.get("reviewHold") or {}).get("baseline")
            if not preserve_review_baseline and hold_rev and not has_review_baseline(ch_path):
                base = chapter_at_revision(ch_path, hold_rev)
                if base is None:
                    print("[기준선 복구 건너뜀]", rel, "—", hold_rev, "에 이 장이 없다")
                else:
                    accept_review_baseline(ch_path, resolve_review_prerequisites(base, ch_path),
                                           only=None, baseline_rev=hold_rev,
                                           viewer_rev=viewer_rev(template))
                    print("[기준선 복구]", rel, "←", hold_rev,
                          "(reviewHold 가 선언한 기준선인데 스냅샷이 없었다)")
            # ★ 안 본 장은 기준선을 HEAD 로 유지한다(`review_unseen` 독스트링). 이번 호출이 이 장을
            #   명시로 수락하는 중이면 그 수락이 맡는다. 보존 모드에서도 돈다 — 안 본 장의 HEAD 유지는
            #   기준선 이동이 아니라 「변경점을 안 띄운다」는 규칙 그 자체다(사용자 2026-09-28 「애초에
            #   변경점이 있으면 안되는데」 · 보존 모드가 이걸 끄자 안 본 19장에 변경점이 떴다).
            if (subject_review_enabled
                    and review_unseen(idx, entry["file"])
                    and not (accepting and accept_covers(subject, entry["file"]))
                    and unseen_baseline_stale(ch_path, viewer_rev(template))):
                head_base = chapter_at_revision(ch_path, "HEAD")
                if head_base is not None:
                    # lint 가 기준선을 정규화한다 — 빼면 삽화가 전부 바뀐 것으로 잡힌다(2026-09-18 실측)
                    head_base = resolve_review_prerequisites(head_base, ch_path)
                    lint_baseline(head_base, ch_path, "HEAD")
                    accept_review_baseline(ch_path, head_base, only=None,
                                           baseline_rev=AUTO_UNSEEN_TAG + (git_head() or "?"),
                                           viewer_rev=viewer_rev(template))
                    print("  [안 본 장 — 기준선 HEAD]", rel)
            # 안 본 장은 표시 자체를 끈다 — HEAD 기준선은 미커밋 편집(배포 빌드 시점 포함)을 변경점으로 띄운다
            # (사용자 2026-10-01 「안 본 과목·장에 변경점이 뜬다 · 한두 번이 아닌데」, 응용열 ch09 이후).
            chapter_review = subject_review_enabled and review_unseen(idx, entry["file"]) is not True
            if accepting and not accept_covers(subject, entry["file"]):
                # 이 챕터는 수락 대상이 아니다 — 기준선을 그대로 두고 빌드만 한다.
                if not build_all and only_set is None and entry.get("status") != "done":
                    continue
                # 아래 본 경로와 같은 「실패를 모으고 계속 돈다」 — 없으면 앞 과목 기준선만 밀린 채 멈춘다
                try:
                    out, mirror = build_and_record(template, subject, cfg, ch_path, chapter_nav,
                                                   chapter_review, course_tree,
                                                   local_ports=chapter_ports)
                except Exception as exc:                                # noqa: BLE001
                    rel_bad = os.path.relpath(ch_path, ROOT)
                    build_failures.append((rel_bad, _exc_last_line(exc)))
                    print("[FAIL]", rel_bad, "—", str(exc).strip() or type(exc).__name__, "(계속 진행한다)")
                    continue
                built.append(out)
                _say_ok(os.path.relpath(out, ROOT), ("(+mirror)" if mirror else ""))
                continue
            # ★ 기준선을 뜰 커밋. `--accept-review-as-built` 면 **빌드가 남긴 시점**(= 사용자가
            #   본 화면)이고, 아니면 `--accept-review-rev=` 가 지정한 sha 다. 위 삼킴 게이트가
            #   이미 통과시킨 값이라 여기서 다시 판정하지 않는다.
            accepted_here = False
            this_rev = accept_review_rev
            if accept_review_as_built:
                this_rev = read_build_record(ch_path).get("rev")
            if this_rev:
                baseline = chapter_at_revision(ch_path, this_rev)
                if baseline is None:
                    print("[review baseline skipped]", this_rev, "has no",
                          os.path.relpath(ch_path, ROOT))
                else:
                    baseline = resolve_review_prerequisites(baseline, ch_path)
                    lint_baseline(baseline, ch_path, this_rev)
                    snapshot = accept_review_baseline(ch_path, baseline,
                                                     only=accept_review_only,
                                                     sections=accept_review_section,
                                                     formulas=accept_review_formula,
                                                     baseline_rev=this_rev,
                                                     viewer_rev=viewer_rev(template))
                    accepted_here = True
                    print("[review baseline", this_rev
                          + (" as-built" if accept_review_as_built else "") + "]",
                          os.path.relpath(snapshot, ROOT))
            elif accept_review_head:
                baseline = chapter_at_revision(ch_path, "HEAD")
                if baseline is None:
                    print("[review baseline skipped] HEAD has no", os.path.relpath(ch_path, ROOT))
                else:
                    baseline = resolve_review_prerequisites(baseline, ch_path)
                    lint_baseline(baseline, ch_path, "HEAD")
                    # ★ `only` 를 **여기에도** 넘긴다 (열린 날 2026-08-02, 실사고).
                    #   `--accept-review-head --accept-review-only=theory,derivation` 을 주면
                    #   `only` 가 조용히 무시돼 **아직 안 본 문풀·연습문제의 기준선까지** 통째로
                    #   수락됐다(실측: ch02 하이라이트 31/16 → 0/0). 기준선은 git 밖이라
                    #   되돌릴 길이 백업뿐이었다 — 실제로 백업에서 복원해야 했다.
                    #   플래그 조합이 **조용히 한쪽을 버리는 것**이 결함의 형태다.
                    snapshot = accept_review_baseline(ch_path, baseline,
                                                     only=accept_review_only,
                                                     sections=accept_review_section,
                                                     formulas=accept_review_formula,
                                                     viewer_rev=viewer_rev(template))
                    accepted_here = True
                    print("[review baseline HEAD" + _accept_scope(accept_review_only,
                                                                  accept_review_section,
                                                                  accept_review_formula) + "]",
                          os.path.relpath(snapshot, ROOT))
            elif accept_review:
                baseline = json.load(open(ch_path, encoding="utf-8"))
                baseline = resolve_review_prerequisites(baseline, ch_path)
                lint_chapter(baseline, ch_path)
                snapshot = accept_review_baseline(ch_path, baseline, only=accept_review_only,
                                                     sections=accept_review_section,
                                                     formulas=accept_review_formula,
                                                     viewer_rev=viewer_rev(template))
                accepted_here = True
                print("[review baseline" + _accept_scope(accept_review_only,
                                                         accept_review_section,
                                                         accept_review_formula) + "]",
                      os.path.relpath(snapshot, ROOT))
            # ★ 수락이 **무엇을 하는지**를 화면에 낸다 (2026-08-13). 예전 출력은 경로 한 줄뿐이라
            #   삼킨 커밋도, 앞으로 보일 변경도 화면에 안 나왔다 — 그 눈멂이 이 사고의 자리다.
            if accepted_here:
                eaten = [row for row in (swallow_by_chapter.get(rel) or []) if row[0] == "commit"]
                tail = (" — " + ", ".join(sha for _k, sha, _n in eaten)
                        + " (사용자가 봤다고 명시함)") if eaten else ""
                print("  [삼키는 커밋] %d개%s" % (len(eaten), tail))
            # ★ **자리표 파일은 「아직 안 쓴 장」이지 결함이 아니다** (2026-09-07).
            #   `{"placeholder": true, …}` 는 세션이 «여기에 장이 온다» 고 적어 둔 표식인데
            #   **아무 도구도 그 표식을 읽지 않아서** `--all` 빌드가 `KeyError: 'theory'` 로
            #   걸린 장으로 셌다. 그건 미완성이지 고칠 결함이 아니다 — 「대상이 아닌 것은
            #   실패가 아니다」(AGENTS 알려진 함정). 내용을 지어내 채우는 것은 빨강이다.
            if _is_placeholder(ch_path):
                skipped_todo.append(os.path.relpath(ch_path, ROOT))
                print("  [자리표] %s — 아직 안 쓴 장이다(placeholder). 건너뛴다."
                      % os.path.relpath(ch_path, ROOT))
                continue
            # --only 로 이름을 적은 장은 status 와 무관하게 돈다 — 적었다는 것이 「보고 싶다」다.
            if not build_all and only_set is None and entry.get("status") != "done":
                skipped_todo.append(os.path.relpath(ch_path, ROOT))
                if accepted_here:
                    print("  [앞으로 보이는 변경] 셀 수 없다 — 이 챕터는 빌드를 건너뛰었다"
                          " (--all 로 다시 돌릴 것).")
                continue
            # ★★ **한 장이 걸려도 끝까지 돈다** (2026-09-06, 구조 이전).
            #   과목이 브랜치로 갈려 있던 동안에는 빌드가 그 과목 것만 돌아, 첫 실패에서
            #   멈춰도 잃는 것이 자기 과목뿐이었다. 한 트리로 합친 뒤에는 **한 과목의 밀린
            #   결함이 전 과목의 빌드를 막는다** — 실측(2026-09-06): 합친 직후 8과목 15장이
            #   걸렸고, 계측공학 한 장 때문에 나머지 20과목이 한 장도 안 나왔다.
            #   그래서 실패를 모아 두고 계속 돈다. **게이트는 그대로다** — 아래에서 하나라도
            #   있으면 exit 1 이고, 목록을 한 번에 낸다(고치고 다시 돌리기를 21번 하지 않는다).
            try:
                out, mirror = build_and_record(template, subject, cfg, ch_path, chapter_nav,
                                               chapter_review, course_tree,
                                               local_ports=chapter_ports)
            except Exception as exc:                                    # noqa: BLE001
                rel_bad = os.path.relpath(ch_path, ROOT)
                build_failures.append((rel_bad, _exc_last_line(exc)))
                print("[FAIL]", rel_bad, "—", str(exc).strip() or type(exc).__name__, "(계속 진행한다)")
                continue
            built.append(out)
            _say_ok(os.path.relpath(out, ROOT), ("(+mirror)" if mirror else ""))
            if accepted_here:
                # ★ 세는 쪽은 **빌드가 내놓은 것을 읽기만 한다**(marks_from_built_html) —
                #   여기서 다시 계산하면 화면과 갈라진다(review.marks_by_collection 주석).
                _built_ch, marks = marks_from_built_html(out)
                total = sum(len(ids) for ids in marks.values())
                print("  [앞으로 보이는 변경] %d항목%s"
                      % (total, "" if total else " — 밀었는데 볼 게 없다"))
    for _s, cfg, _i, _n in subjects_meta:
        for item in appendices_of(cfg):
            if item.get("page"):
                # 정적 페이지는 아래 copy_lab_pages 가 옮긴다 — 원본이 없으면 머리 아이콘이 깨진 링크가 된다
                if not os.path.isfile(os.path.join(ROOT, "data", _s, item["page"])):
                    print("[거부] appendices[%s] page 원본이 없다: data/%s/%s" % (item["id"], _s, item["page"]))
                    enable_batch_git_cache(False)
                    return 1
                continue
            _say_ok(_relpath(build_appendix_page(_s, item), ROOT))
        for lab_out in copy_lab_pages(_s):
            _say_ok(_relpath(lab_out, ROOT))
    # 포트 맵은 위에서 한 번 잰 chapter_ports 를 그대로 쓴다(배포 번들 홈은 `deploy_all` 이
    # 따로 만들고 안 넘긴다).
    if paired:
        home_out = build_home(home_subjects, chapter_ports, filename="시험판.html")
    else:
        home_out = build_home(home_subjects, chapter_ports)
    _say_ok(_relpath(home_out, ROOT))
    # 약점 복습 대시보드 — 지은 장 산출물 전체에서 목록을 뽑는다(--only 빌드여도 안 지은 장의 이전 산출물까지 포함).
    sr_out, sr_subjects, sr_items = build_sr_page()
    _say_ok(_relpath(sr_out, ROOT) + " (과목 %d · 문항 %d)" % (sr_subjects, sr_items))
    cidx_out, cidx_items = build_concept_index(out_root(), subjects_cfg=SUBJECT_CONFIG)
    _say_ok(_relpath(cidx_out, ROOT) + " (개념 %d)" % cidx_items)
    atlas_src = os.path.join(ROOT, "기계공학-3D-도감", "기계공학-3D-도감-통합판.html")
    if os.path.isfile(atlas_src):
        atlas_dst = os.path.join(out_root(), "site", "3d-atlas.html")
        shutil.copy2(atlas_src, atlas_dst)
        _say_ok(_relpath(atlas_dst, ROOT))
    if not built and not review_only:
        # ★★ **챕터가 아직 없는 과목은 실패가 아니다** (고침 2026-08-15, `verify_all` 첫 실행이
        #   잡았다). 2-2 일곱 과목은 뼈대만 개설된 상태라 챕터가 0개인데, 그 빌드가 exit 1 을
        #   내고 있었다 — 전 갈래를 한 번에 재기 전까지 **아무도 그 빨간불을 본 적이 없다.**
        #   AGENTS 「대상이 아닌 과목은 실패가 아니다」가 바로 이 형태다: 대상이 없으면
        #   `[해당 없음]` 을 찍고 exit 0 이다(조용히 넘어가지 않되, 실패로 세지도 않는다).
        #   ★ **챕터가 있는데 하나도 안 빌드된 것**과는 다르다 — 그건 위의 필터가 걸러서
        #     이 자리에 오지 않는다(`--all` 없이 todo 만 남은 경우는 그 위에서 이미 알린다).
        if not own_has_chapters:
            print("[해당 없음] 이 과목에는 아직 챕터가 없다 — 빌드할 것이 0개다.")
            enable_batch_git_cache(False)
            return 0
        print("nothing to build")
        enable_batch_git_cache(False)
        return 1
    # ★★ 「all checks passed」 가 **안 본 챕터**를 감추지 않게 한다 (신설 2026-08-12).
    #   열린 날의 사고: `status: todo` 인 ch06 을 고친 뒤 기본 빌드를 돌리자
    #   `built 6 chapter(s), all checks passed` 가 나왔다. 그런데 `--all` 로는 3 error 로
    #   죽는다 — 기본 빌드가 그 챕터를 **아예 안 돌기 때문**이다. 회귀 2886케이스도 못 봤다
    #   (데이터 결함이라 테스트 대상이 아니다). 즉 **작업 중 확인 경로가 통째로 비어 있었다.**
    #   `close_report` 는 `--all` 을 쓰므로 세션을 닫을 때는 잡히지만, 그건 몇 시간 뒤다.
    #   ★ 트리거를 **반드시 하는 일**(빌드)에 건다 — *"todo 챕터를 건드렸으면 --all 을 쓴다"*
    #     같은 규칙은 사람의 성실성에 기대는 것이고, 그 형태가 실패한 것이 이 사고다
    #     (AGENTS 「방지장치의 트리거는 내가 반드시 하는 일에 건다」).
    if skipped_todo:
        print("[주의] status 가 done 이 아니라 **건너뛴** 챕터 %d개 — %s"
              % (len(skipped_todo), ", ".join(skipped_todo)))
        print("       그 파일을 고쳤다면 `python tools/build_site.py --all` 로 확인할 것 —"
              " 아래 '통과' 는 이 챕터를 보지 않은 결과다.")
    # ★★ 실어 둔 웹폰트는 **부분집합**이라 «오늘 내용»에 묶여 있다 (신설 2026-08-13).
    #   새 낱말이 들어오면 그 글자만 두부가 되는데, **화면을 열어 보기 전에는 안 보인다** —
    #   빌드도 회귀도 통과한다. *"내용을 고쳤으면 폰트를 다시 만들라"* 를 규칙으로 적어 두는
    #   형태는 사람의 성실성에 기대는 것이고, 이 리포가 여러 번 실패한 꼴이다.
    #   그래서 트리거를 **반드시 하는 일**(빌드)에 건다(AGENTS 「방지장치의 트리거」).
    #   ★ 웹폰트를 안 싣는 과목은 `site/fonts/corpus.json` 이 없어 조용히 지나간다 —
    #     선언이 곧 opt-in 이고, 「대상이 아닌 과목은 실패가 아니다」.
    try:
        from font_subset import missing_from_shipped_fonts          # noqa: E402
        gaps = missing_from_shipped_fonts()
    except Exception as exc:                                        # noqa: BLE001
        gaps = []
        print("[주의] 실어 둔 글꼴의 말뭉치를 대조하지 못했다:", exc)
    #   ★ 2026-10-07 경고 → 게이트(SYS-20261007-FONT-GLYPH-GAP · 사용자 「ㄱ」): [주의] 만 찍던
    #     동안 「곰」이 경고를 단 채 커밋·마감됐다. 세기만 하는 자는 막는 자가 아니다.
    if gaps:
        build_failures.append((
            "site/fonts",
            "실어 둔 웹폰트에 없는 글자 %d개 — %s · 폴백 글꼴로 그려진다 → "
            "`python tools/refresh_fonts.py` 또는 `font_subset.py build … --all-subjects` 로 다시 만들 것"
            " (site/fonts/README.md)"
            % (len(gaps), "".join(gaps[:40]) + ("…" if len(gaps) > 40 else ""))))
    if build_failures:
        print("\n**걸린 장 %d개 — 나머지 %d장은 만들었다.**" % (len(build_failures), len(built)))
        for rel_bad, why in build_failures:
            print("  · %-46s %s" % (rel_bad, why[:120]))
        print("\n한 장씩 고치려면: python tools/lint_chapter.py <그 경로>")
        enable_batch_git_cache(False)
        return 1
    _cur_assets = ()
    if built and os.path.isdir(os.path.join(out_root(), "site", ASSETS_DIRNAME)):
        try:
            _cur_assets = tuple(prepare_viewer(template)[1]) + tuple(prepare_viewer(assembled_template_v26())[1])
        except ValueError:
            _cur_assets = ()
    removed, removed_bytes = (0, 0) if only_set is not None else prune_unused_assets(out_root(), keep_names=_cur_assets)
    if removed or prune_assets:
        print("[자산 정리] 미참조 구판 viewer.* %d개 제거 (%.2f MB)" % (len(removed), removed_bytes / 1048576.0))
    sync_out_fonts(out_root())
    if paired:
        from pathlib import Path as _Path
        from buildlib import semester_home as _sh
        _sh.build_integrated(
            _Path(out_root()) / "site",
            template=template,
            subjects_cfg=SUBJECT_CONFIG,
            fresh_home=True,
            jobs=_jobs,
            only_keys=only_set if (only_set is not None and (_Path(out_root()) / "site" / "종강판" / "index.html").is_file()) else None,
        )
        _dash_script = _Path(ROOT) / "scratch" / "winter_study_2026" / "build_dashboard.py"
        if _dash_script.is_file() and os.path.normcase(os.path.abspath(out_root())) == os.path.normcase(os.path.abspath(ROOT)):
            import subprocess as _sp
            _sp.run([sys.executable, str(_dash_script)], cwd=ROOT, check=True)
    write_robots_txt()
    write_build_stamp()
    print("built", len(built) + len(review_only), "chapter(s), all checks passed")
    enable_batch_git_cache(False)
    return 0


def sync_out_fonts(root_out=None):
    """`BUILD_OUT_ROOT != ROOT` 일 때 `site/fonts/*.woff2` 를 출력 루트 `site/fonts/` 로 복사한다(2026-12-07).
    복습판·번들 미리보기 HTML 이 `../fonts/*.woff2` 를 불러오다 `ERR_FILE_NOT_FOUND`(콘솔 4건)가 나지 않게 한다."""
    base = os.path.abspath(root_out or out_root())
    if os.path.normcase(base) == os.path.normcase(os.path.abspath(ROOT)):
        return 0
    src_dir = os.path.join(ROOT, "site", "fonts")
    if not os.path.isdir(src_dir):
        return 0
    dst_dir = os.path.join(base, "site", "fonts")
    os.makedirs(dst_dir, exist_ok=True)
    copied = 0
    for fn in sorted(os.listdir(src_dir)):
        if not fn.endswith(".woff2"):
            continue
        src = os.path.join(src_dir, fn)
        dst = os.path.join(dst_dir, fn)
        if (not os.path.isfile(dst)
                or os.path.getsize(dst) != os.path.getsize(src)
                or os.path.getmtime(dst) < os.path.getmtime(src)):
            shutil.copy2(src, dst)
            copied += 1
    return copied


ROBOTS_TXT_CONTENT = "User-agent: *\nDisallow: /\n"


def write_robots_txt(root_dir=None):
    """검색·AI 크롤러 차단을 위해 출력 루트 site/robots.txt 를 유지·생성한다."""
    base = root_dir or out_root()
    site_dir = os.path.join(base, "site")
    os.makedirs(site_dir, exist_ok=True)
    robots_path = os.path.join(site_dir, "robots.txt")
    if os.path.isfile(robots_path):
        try:
            with open(robots_path, encoding="utf-8") as fh:
                if fh.read() == ROBOTS_TXT_CONTENT:
                    return robots_path
        except OSError:
            pass
    with open(robots_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(ROBOTS_TXT_CONTENT)
    return robots_path


def write_build_stamp(root_dir=None):
    """로컬 열람 탭이 재빌드 뒤 자동 새로고침할 수 있게 site/_build_stamp.js 를 원자적으로 갱신한다."""
    base = root_dir or out_root()
    site_dir = os.path.join(base, "site")
    os.makedirs(site_dir, exist_ok=True)
    stamp_path = os.path.join(site_dir, "_build_stamp.js")
    tmp_path = stamp_path + ".tmp." + str(os.getpid())
    ts = int(time.time() * 1000)
    with open(tmp_path, "w", encoding="utf-8") as fh:
        fh.write("window.__SITE_BUILD_TS = %d;\n" % ts)
    os.replace(tmp_path, stamp_path)
    return stamp_path


if __name__ == "__main__":
    sys.exit(main())
