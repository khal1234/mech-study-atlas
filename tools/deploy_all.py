#!/usr/bin/env python
"""통합 배포 번들러 — 과목별 워크트리의 빌드를 한 사이트로 모은다 (2026-07-27 신설).

과목 = 브랜치 + worktree라 각 워크트리의 site/는 자기 과목만 담는다(deploy_prebuilt는 자기 site/만
올린다 → 한 과목만 게시되고 서로 덮어씀). 배포는 통합이어야 하므로 이 도구가:
  ⑴ 각 워크트리를 빌드하고
  ⑵ 각 site/<과목>/을 dist/site/ 하나로 모으고
  ⑶ 전 과목을 나열하는 통합 홈(dist/site/index.html)을 build_home으로 생성한다.
**배포는 하지 않는다(사용자 명시 동작).** 결과를 `vercel deploy --cwd=dist`(outputDirectory가
`site`를 가리킨다)로 올린다 — Netlify → Vercel 전환(2026-09-01, GitHub 연동 없이 수동 CLI만).

과목이 여러 워크트리에 있으면(열역학은 main·thermo 둘 다) **과목 자기 브랜치 것**을 쓴다 —
main은 공통 정본일 뿐 과목 데이터는 낡을 수 있으므로 main 워크트리를 맨 나중에 처리해 중복을 버린다.

해결됨(2026-07-26): 예전에는 각 챕터 페이지의 좌측 사이드바(course_tree)가 그 과목이 빌드된
워크트리 기준이라 **자기 과목만** 나열했다(v1 한계로 적혀 있던 것). 사용자 지적 — 과목에 들어가면
⑴ 홈으로 돌아갈 방법이 없고 ⑵ 과목별로 접어 다른 과목의 장으로 넘어갈 수 없다.
지금은 **빌드 전에 모든 워크트리를 훑어(merged_course_tree) 전 과목 트리를 만들고**, 그것을
`MERGED_COURSE_TREE` 환경변수로 각 워크트리 빌드에 넘긴다. 뷰어의 과목별 접기·타 과목 링크는
이미 구현돼 있었으므로, 트리만 채워지면 그대로 동작한다.

사용: python tools/deploy_all.py [--with-review-highlights]
  기본은 검수 표시를 **끄고** 만든다(게시본). 태블릿 등에서 수정본을 검수할 때만 깃발을 준다.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import build_site  # noqa: E402  — SUBJECT_CONFIG(coverSub)
from buildlib import render, viewer_src  # noqa: E402  — build_home · viewer templates

sys.stdout.reconfigure(encoding="utf-8", errors="replace")


def worktrees():
    """(path, branch) 목록. 순수 파싱 — git worktree list --porcelain 출력."""
    out = subprocess.run(["git", "-C", ROOT, "worktree", "list", "--porcelain"],
                         capture_output=True, text=True, encoding="utf-8", errors="replace").stdout
    res, cur = [], None
    for ln in out.splitlines():
        if ln.startswith("worktree "):
            cur = {"path": ln[len("worktree "):].strip(), "branch": None}
            res.append(cur)
        elif ln.startswith("branch ") and cur is not None:
            ref = ln[len("branch "):].strip()
            cur["branch"] = ref[len("refs/heads/"):] if ref.startswith("refs/heads/") else ref
    return res


AGENT_WORKTREE_MARK = os.path.join(".claude", "worktrees")

# 프로덕션 Vercel 프로젝트 — **이름과 id를 여기 못 박는다** (Netlify 시절 2026-07-28 실사고,
# 아래 참조 — 부류는 그대로 옮겨 왔다). 비밀이 아니다(대시보드 URL에 그대로 나온다).
# Netlify → Vercel 전환(2026-09-01, 사용자 판정: "지금처럼 수동 CLI 배포만" — GitHub 연동
# 자동배포는 안 씀. 그러면 과목 세션의 자유로운 커밋·push가 배포를 트리거하지 않는다).
PROD_PROJECT = "major-study-project"
PROD_PROJECT_ID = os.environ.get("VERCEL_PROJECT_ID", "")
PROD_ORG_ID = os.environ.get("VERCEL_ORG_ID", "")


def linked_project_id(root):
    """이 워크트리가 연결된 Vercel 프로젝트 id (링크가 없으면 None).

    `.vercel/project.json` 은 **gitignore되는 워크트리 로컬 상태**다 — Netlify 시절
    `.netlify/state.json` 과 같은 함정(워크트리마다 다른 프로젝트를 가리킬 수 있다)이라
    같은 방어(명령에 대상을 못 박기)를 그대로 쓴다.
    """
    try:
        with open(os.path.join(root, ".vercel", "project.json"), encoding="utf-8") as fh:
            return json.load(fh).get("projectId")
    except (OSError, ValueError):
        return None


REVIEW_FLAG = "--with-review-highlights"


def review_env_value(argv):
    """게시본의 검수 표시 기본값은 **끔**이다 — 켜려면 명시한다(순수 함수).

    ★ 열린 날 2026-08-14. `deploy_prebuilt.ps1` 은 `REVIEW_HIGHLIGHTS=0` 을 **박아 넣고**
    빌드하는데(켜려면 `-WithReviewHighlights`), 이 도구는 그 처리가 아예 없어서
    `build_site` 의 기본값(**켬**)이 그대로 통과했다. 실측: 그 상태로 만든 번들에
    **변경점 배지 115건**(공학수학 ch01 33 · ch02 42 · 동역학 ch12 11 …)이 실려 있었다.

    **새어나간 것: 같은 「게시본」을 만드는 도구 둘의 기본값이 서로 반대였다.** 한쪽에만
    안전한 기본값을 두면 다른 경로로 나갈 때 아무도 안 막는다 — 「폴백으로 하나만 넣어
    두기」와 같은 부류다. 검수 표시는 *저자용* 이라 독자 화면에 남으면 잡음이고,
    그것이 새는 것을 **사람이 눈으로 발견해야** 했다(이번에도 그렇게 걸렸다).

    켜는 쪽에 깃발을 두는 이유: 태블릿 등 다른 기기에서 수정본을 검수할 때는 켠 채로
    올려야 한다(`deploy_prebuilt` 와 같은 이유). 기본이 안전한 쪽이면 잊어도 사고가 안 난다.
    """
    return "1" if REVIEW_FLAG in (argv or []) else "0"


def deploy_commands(bundle_dir, linked_id=None):
    """배포 명령과 경고를 만든다 — **대상 프로젝트를 명령에 못 박는다**(순수 함수).

    **열린 날 2026-07-28(Netlify 시절) — 프로덕션을 엉뚱한 사이트에 올렸다.** 대상은 명령
    어디에도 없이 **"지금 어느 워크트리에 있느냐"**(로컬 링크 상태)가 정했고, 링크가 어긋난
    워크트리에서 배포해 CLI가 "성공"을 찍었는데 정작 진짜 사이트는 낡은 채로 남았다.
    → 고친 형태를 Vercel 전환(2026-09-01)에도 그대로 옮긴다: 명령에 프로젝트를 **환경변수로
    못 박는다**(`VERCEL_ORG_ID`·`VERCEL_PROJECT_ID`, 링크 상태를 덮는다). 링크가 어긋나 있으면
    경고도 낸다.

    `bundle_dir`(=`dist/`)에는 `vercel.json`(outputDirectory: site)과 `middleware.js`(접근
    제한)가 **같이 있어야** 한다 — `main()`이 배포 직전에 복사해 둔다. 배포 대상은 `bundle_dir`
    자체이지 `bundle_dir/site`가 아니다(outputDirectory가 그 안쪽을 가리키게 한다) — middleware는
    사이트 콘텐츠 폴더가 아니라 **프로젝트 루트**에 있어야 Vercel이 인식한다.
    """
    warn = []
    if linked_id is None:
        warn.append("이 워크트리에는 Vercel 링크가 없다 — 아래 환경변수가 대상을 정한다.")
    elif linked_id != PROD_PROJECT_ID:
        warn.append("이 워크트리는 다른 프로젝트(" + linked_id + ")에 연결돼 있다 "
                    "— 아래 환경변수가 그것을 덮는다. 링크만 믿고 배포하지 말 것.")
    # ★ **PowerShell 꼴로 찍는다** (2026-09-09). 이 리포는 Windows 에서 돌고 사용자의
    #   터미널은 PowerShell 인데, 여기서 찍던 `VAR=값 명령` 은 POSIX 셸 문법이라
    #   *"'VERCEL_ORG_ID=…' is not recognized as the name of a cmdlet"* 로 튕겼다.
    #   붙여넣어 쓰라고 찍는 줄이 그 터미널에서 안 돌면 안 찍는 것과 같다.
    env = ('$env:VERCEL_ORG_ID="' + PROD_ORG_ID + '"; '
           '$env:VERCEL_PROJECT_ID="' + PROD_PROJECT_ID + '"; ')
    base = env + 'vercel deploy --cwd="' + bundle_dir + '" --yes'
    return warn, [base + "                 # 프리뷰(무료)",
                  base + " --prod   # 프로덕션"]


def deployable_worktrees(wts, has_data=None):
    """번들에 넣을 워크트리만 골라 '과목 자기 브랜치가 이기는' 순서로 돌려준다.

    `has_data(경로)` 를 주면 그 판정을 쓴다 — 안 주면 파일 시스템을 본다. 회귀가 합성
    입력으로 이 함수를 부를 수 있어야 하므로 파일 접근을 인자로 뺀다.

    **열린 날 2026-07-28 — 이틀 낡은 과목이 번들에 담겼다.**
    예전 정렬 키는 `(branch == "main", branch or "")` 였다. 브랜치가 없는 워크트리는
    `branch or ""` 가 **빈 문자열이라 맨 앞으로 정렬**되고, 아래 `main()` 의 중복 제거가
    '먼저 온 것이 이긴다' 이므로 **선점**한다. 실측: 에이전트용 임시 워크트리
    (`.claude/worktrees/cool-allen-2975ca`, HEAD 2026-07-26 17:48)가 `math` 브랜치
    (HEAD 2026-07-28 18:36)를 이겨 공학수학이 이틀 낡은 채로 들어갔다.

    **새어나간 것:** 이 도구는 '어느 워크트리가 정본인가'를 브랜치 이름의 **사전순**으로
    정했지 *정본인지 여부*로 정하지 않았다. 그래서 정본이 아닌 체크아웃이 섞이면 조용히 이긴다.
    배포 로그의 `← None` 한 줄을 사람이 알아봐야만 걸리는 구조였다.

    규칙 둘:
      ⑴ **브랜치 없는(detached) 워크트리는 버린다.** 과목 데이터의 정본은 그 과목 브랜치다.
      ⑵ **`.claude/worktrees/` 아래는 버린다.** 하네스가 만드는 에이전트 작업용 사본이라
         언제든 낡고, 배포 정본이 될 수 없다(브랜치가 붙어 있어도 마찬가지다).
      ⑶ **`data/` 가 없는 경로는 버린다** (2026-09-09). 구조 평탄화(2026-09-07) 뒤로는
         워크트리가 하나뿐인데 git 이 그 자리로 `.bare` 를 보고한다 — 거기에는 과목 폴더가
         없으므로 이 도구가 *"모은 과목이 없다"* 로 조용히 멈췄다(배포가 통째로 막혀 있었다).
         버린 결과가 비면 `trees_to_build` 가 리포 루트 하나로 돌린다.
    main은 공통 정본일 뿐 과목 데이터는 낡을 수 있으므로 맨 나중에 둔다(중복은 버림).
    """
    if has_data is None:
        def has_data(p):
            return os.path.isdir(os.path.join(p, "data"))
    keep = [w for w in wts
            if w.get("branch") and AGENT_WORKTREE_MARK not in os.path.normpath(w.get("path", ""))
            and has_data(w.get("path", ""))]
    return sorted(keep, key=lambda w: (w["branch"] == "main", w["branch"]))


def trees_to_build(wts, has_data=None, root=None):
    """실제로 빌드할 트리 — 평탄화된 리포에서는 **리포 루트 하나**다.

    워크트리 분리가 없어진 뒤로 과목은 전부 한 트리에 있다. git 이 보고하는 자리가
    `.bare` 라 위 걸러내기를 통과하지 못하므로, 걸러낸 결과가 비면 루트로 갈음한다.

    ★ 리포 루트 밖 워크트리는 버린다(열린 날 2026-09-17). GPT(Codex)가 `Documents/Codex/…` 에
      워크트리 일곱을 걸었고, 평탄화 뒤 main 이 `.bare` 로 빠지자 그중 `codex/ee03-lab`(09-15)이
      21과목 전부를 선점했다 — 이틀 전 갈래가 배포 번들이 될 뻔했다. 과목 정본은 이 리포 트리뿐이다.
    """
    if root is None:
        root = ROOT
    base = os.path.normcase(os.path.normpath(root))
    inside = [w for w in wts
              if os.path.normcase(os.path.normpath(w.get("path", ""))).startswith(base)]
    kept = deployable_worktrees(inside, has_data)
    if kept:
        return kept
    return [{"path": root, "branch": "main"}]


def private_leaks(site_dir):
    """배포 묶음에서 로컬 전용 자료(`render.PRIVATE_TRACK_MARK`, `_local` 폴더, `lec-*` 이미지) 누출을 막는다.

    못 보는 것: 표식을 안 달고 `_local`·`lec-*` 규칙에도 없는 로컬 전용 자료.
    """
    hits = []
    for root, _dirs, files in os.walk(site_dir):
        for name in files:
            path = os.path.join(root, name)
            rel = os.path.relpath(path, site_dir)
            parts = rel.replace("\\", "/").split("/")
            if "_local" in parts[:-1]:
                hits.append(rel)
                continue
            if name.startswith("lec-") and name.lower().endswith((".jpg", ".jpeg", ".png", ".webp", ".gif")):
                hits.append(rel)
                continue
            if not name.endswith((".html", ".json", ".js")):
                continue
            with open(path, encoding="utf-8", errors="replace") as fh:
                if render.PRIVATE_TRACK_MARK in fh.read():
                    hits.append(rel)
    return hits


def is_published(subject, config=None):
    """배포 번들에 넣을 과목인가 — `SUBJECT_CONFIG` 의 `publish` (기본 True). 순수 함수.

    ★ 열린 날 2026-08-06. 사용자: *"기계재료, 고체역학은 검수 안한 상태라 숨겨서 나가게 해줘
      **내부 보는 용말고**"* — 그래서 게이트를 **배포 번들에만** 둔다.

    ★★ **로컬(내부)에는 손대지 않는다.** `build_site.py` 단독 빌드와
      `local_course_tree`(로컬 사이드바)는 이 함수를 부르지 않는다 — 워크트리 로컬 서버
      (`serve_site.vbs`)에서는 숨긴 과목도 전과 똑같이 보이고 링크도 살아 있다.
      그게 이 요청의 요점이다: *게시본에서만 감춘다.*

    ★ 게이트가 **세 곳을 함께** 가려야 한다(하나라도 새면 숨긴 것이 아니다):
      ⑴ `merged_course_tree` — 다른 과목 페이지의 사이드바에 이름이 남는다
      ⑵ `main()` 의 `copytree` — 파일이 올라가면 **직접 URL 로 그대로 읽힌다**
      ⑶ `home_subjects` — 통합 홈의 카드
      선례가 바로 옆에 있다: `steamTables` 플래그 하나가 링크와 `tables.html` 생성을 함께
      가르도록 만든 것(2026-07-28 에 링크만 게이트 밖이라 공학수학 화면에 표가 떴던 사고).
    """
    cfg = build_site.SUBJECT_CONFIG if config is None else config
    return bool((cfg.get(subject) or {}).get("publish", True))


def subjects_in(wt):
    """워크트리의 data/<과목>/index.json 을 (과목, index) 로."""
    droot = os.path.join(wt, "data")
    res = []
    if os.path.isdir(droot):
        for sub in sorted(os.listdir(droot)):
            idx = os.path.join(droot, sub, "index.json")
            if os.path.isfile(idx):
                res.append((sub, json.load(open(idx, encoding="utf-8"))))
    return res


def course_tree_entry(subject, idx, has_data, is_built=None):
    """한 과목의 사이드바 트리 항목. `has_data(파일명)`으로 데이터 존재를 판정한다(순수 함수).

    build_site.py의 course_tree와 **같은 모양**이어야 뷰어가 그대로 렌더한다:
    {name, chapters:[{number, title, status, fname, built}]}.
    통합 배포는 각 워크트리를 `--all`로 빌드하므로 페이지가 전부 생성된다 → 기본 built=True.

    `is_built(html파일명)` 을 주면 그 판정을 쓴다 — **로컬**은 과목마다 자기 리듬으로 빌드해서
    페이지가 없을 수 있고, 없는 것을 링크하면 404다(2026-07-28 사용자 지적의 절반).
    """
    chaps = []
    for entry in build_site.ordered_chapters(idx.get("chapters")):   # 표시 순서(`order`) — build_site 와 같은 함수
        if not has_data(entry["file"]):
            continue
        num = entry["chapterNumber"]
        fname = "ch" + str(num).zfill(2) + ".html"
        chaps.append({
            "number": num,
            "title": entry["chapterTitle"],
            "status": entry.get("status", "todo"),
            "fname": fname,
            "built": True if is_built is None else bool(is_built(fname)),
        })
    # 학기는 홈이 묶는 데 쓴다 — 선언은 그 과목 `index.json` 이 한다(공통은 읽기만).
    return {"name": subject, "semester": idx.get("semester", ""), "chapters": chaps,
            "hideNo": bool(idx.get("sidebarHideChapterNumbers"))}


def merged_course_tree(wts, *, open_public=False):
    """전 과목 사이드바 트리 — 빌드 전에 모든 워크트리를 먼저 훑는다 (2026-07-26 신설).

    왜 필요한가: 과목 = 브랜치 = worktree라 각 워크트리의 data/ 에는 자기 과목만 있다.
    그래서 각 과목 페이지가 자기 과목만 담긴 사이드바로 빌드됐고, 뷰어에 이미 구현돼 있던
    '과목별 접기 + 다른 과목의 장으로 이동'이 화면에 나타날 수 없었다(v1 한계로 기록돼 있던 것).
    wts는 main이 마지막이 되도록 정렬돼 들어오므로 같은 과목은 자기 브랜치 것이 이긴다.
    """
    tree, seen = [], set()
    for w in wts:
        wt = w["path"]
        for sub, idx in subjects_in(wt):
            if sub in seen or not is_published(sub):
                continue                       # 게시 안 하는 과목은 사이드바에도 없어야 한다
            if open_public and not render.public_subject(sub, build_site.SUBJECT_CONFIG):
                continue
            subject_dir = os.path.join(wt, "data", sub)
            tree.append(course_tree_entry(
                sub, idx, lambda f, d=subject_dir: os.path.isfile(os.path.join(d, f))))
            seen.add(sub)
    return tree


def local_course_tree(wts):
    """로컬 개발 서버용 트리 — **실제로 빌드돼 있는 페이지만** 링크한다 (2026-07-28 신설).

    사용자 지적: *"로컬호스트인데 다른 과목 왜 보이지, 눌러도 어차피 에러 뜰 텐데."*
    실측하니 그 페이지는 `deploy_all` 이 만든 **번들 산출물**이었고 거기 박힌 트리는
    `../<과목>/chNN.html` 을 가리켰다 — 배포 사이트에선 맞지만 로컬 워크트리엔 그 폴더가 없다.

    로컬에서 과목은 **워크트리마다 다른 포트**로 뜬다(serve_site.vbs). 그래서 트리는 여기서
    만들고, 링크를 포트로 돌리는 것은 뷰어가 런타임에 한다(`LOCAL_PORTS`) — 한 산출물이
    로컬·배포 양쪽에서 맞아야 하기 때문이다.
    """
    tree, seen = [], set()
    for w in wts:
        wt = w["path"]
        for sub, idx in subjects_in(wt):
            if sub in seen:
                continue
            ddir = os.path.join(wt, "data", sub)
            sdir = os.path.join(wt, "site", sub)
            tree.append(course_tree_entry(
                sub, idx,
                lambda f, d=ddir: os.path.isfile(os.path.join(d, f)),
                lambda f, d=sdir: os.path.isfile(os.path.join(d, f))))
            seen.add(sub)
    return tree


def merge_assets(src_dir, dst_dir, skip_names=()):
    """워크트리의 `site/_assets/` 를 번들로 **합친다**. 새로 복사한 파일 수를 돌려준다.

    ★ **덮지 않는 것이 요점이다.** 파일 이름이 내용 해시라(`render.prepare_viewer`) 같은
      이름이면 내용이 같고 다르면 이름이 다르다. 그래서 아직 `git merge main` 을 안 한
      과목이 **옛 뷰어로 빌드된 채** 번들에 섞여도 자기 자산을 그대로 들고 온다.
      이름이 하나(`viewer.js`)였다면 마지막에 복사한 것이 남의 페이지까지 갈아치워
      «markup 은 옛것인데 JS 는 새것» 인 화면이 됐을 것이다 — 조용히 틀린 화면은
      이 리포에서 가장 비싼 실패다(`inject_course_tree` 가 워크트리 신선도에 안 기대는 것과 같은 자리).
    """
    if not os.path.isdir(src_dir):
        return 0
    os.makedirs(dst_dir, exist_ok=True)
    copied = 0
    for name in sorted(os.listdir(src_dir)):
        if name in skip_names:
            continue
        src = os.path.join(src_dir, name)
        dst = os.path.join(dst_dir, name)
        # 하위 폴더(V2 의 katex/ · img/)는 같은 규칙으로 파고든다 — 파일 하나로 열면 PermissionError.
        if os.path.isdir(src):
            copied += merge_assets(src, dst)
            continue
        if os.path.exists(dst):
            continue
        shutil.copy2(src, dst)
        copied += 1
    return copied


COURSE_TREE_LINE = re.compile(r"^var COURSE_TREE = .*;$", re.M)

# 새 배포가 나가면 열려 있던 구판 페이지가 스스로 새로고침한다(2026-11-24 사용자 「배포 새로되면 구판인경우
# 강제 새로고침되게」 — 태블릿에 탭을 열어 둔 채 복습해서 새 판이 안 보였다).
# 무엇을 재나: 페이지에 박힌 판 id 와 `/version.json` 의 판 id 가 다른가 — 탭이 다시 보일 때 · 창 초점 ·
#   뒤로가기 캐시 복귀 · 5분마다 · 연 지 3초 뒤.
# 문턱과 근거: 5분 = 고른 값(시험 전 복습 중 판이 바뀌는 일은 드물고, 요청 하나라 비용이 작다).
#   같은 새 판으로는 탭당 한 번만 새로고침한다(sessionStorage) — CDN 이 잠깐 옛 HTML 을 주면 무한 새로고침이 된다.
# 못 보는 것: 이 장치가 없던 옛 배포본은 스스로 못 바뀐다(첫 한 번은 손으로 새로고침) · 입력은 새로고침에서 사라진다.
#   펼친 답은 새로고침 직전 표지 keep-open 을 남겨 다시 펼친다(뷰어 ui.js KEEP_OPEN_KEY — F5 · 장 이동은 접힌다).
BUILD_CHECK_MARK = "/* site-build-check */"
BUILD_CHECK_JS = (
    "<script>" + BUILD_CHECK_MARK + "(function(){var B=%s,K='site-build-reload';"
    "function chk(){if(document.visibilityState==='hidden')return;"
    "fetch('/version.json?t='+Date.now(),{cache:'no-store',credentials:'same-origin'})"
    ".then(function(r){return r.ok?r.json():null}).then(function(v){"
    "if(!v||!v.build||v.build===B)return;"
    "try{if(sessionStorage.getItem(K)===v.build)return;sessionStorage.setItem(K,v.build);"
    "sessionStorage.setItem('keep-open:'+location.pathname,'1')}catch(e){}"
    "location.reload()}).catch(function(){})}"
    "document.addEventListener('visibilitychange',chk);window.addEventListener('focus',chk);"
    "window.addEventListener('pageshow',function(e){if(e.persisted)chk()});"
    "setInterval(chk,300000);setTimeout(chk,3000)})();</script>"
)


def build_id():
    """이번 묶음의 판 id — HEAD 짧은 sha + UTC 시각. 같은 커밋을 두 번 배포해도 갈린다."""
    import datetime
    sha = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True,
                         text=True, encoding="utf-8").stdout.strip() or "nogit"
    return sha + "-" + datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def assembled_templates(root=None):
    """구판(`viewer.template.html`)과 현행 v2.6(`viewer_v26.template.html` + `src_v26/*`) 조립본을 함께 검증·반환한다."""
    base = root or ROOT
    legacy_tpl = viewer_src.assemble(root=base)
    v26_tpl = viewer_src.assemble_v26(root=base)
    return legacy_tpl, v26_tpl


def inject_build_check(site_dir, bid):
    """번들의 모든 HTML 의 `</body>`(v2.6 등 `</body>` 생략 페이지는 `</html>`) 앞에 판 확인 스크립트를 넣고 `site/version.json` 을 쓴다. 패치한 파일 수를 돌려준다."""
    tag = BUILD_CHECK_JS % json.dumps(bid)
    patched = 0
    for root, _dirs, files in os.walk(site_dir):
        for name in files:
            if not name.endswith(".html"):
                continue
            path = os.path.join(root, name)
            with open(path, encoding="utf-8") as fh:
                src = fh.read()
            if BUILD_CHECK_MARK in src:
                continue
            if "</body>" in src:
                i = src.rfind("</body>")
            elif "</html>" in src:
                i = src.rfind("</html>")
            else:
                continue
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(src[:i] + tag + src[i:])
            patched += 1
    with open(os.path.join(site_dir, "version.json"), "w", encoding="utf-8") as fh:
        json.dump({"build": bid}, fh)
    return patched


def inject_course_tree(site_dir, tree):
    """번들의 모든 페이지에 전 과목 트리를 확정 주입한다(빌드 산출물 후처리). 패치한 파일 수를 돌려준다.

    왜 후처리까지 하는가 — 실측 2026-07-26: deploy_all은 각 워크트리의 `tools/build_site.py`를
    **그 워크트리에서** 실행한다. 그 워크트리가 main을 아직 merge하지 않았으면 새 공통 코드를
    모르므로(math가 그 상태였다) 그 과목 페이지만 사이드바가 자기 과목뿐인 채로 번들에 섞인다.
    번들은 이 도구의 산출물이므로 여기서 못 박는다 — 워크트리 신선도에 기대지 않는다.
    """
    # ★★ **그 페이지의 과목 것만 넣는다** (2026-08-15). 사이드바가 «지금 보고 있는 과목» 만
    #   보여주게 되면서(사용자 지시) 전 과목 트리를 넣을 이유가 사라졌다 — 넣으면 화면에는
    #   안 나오면서 **장마다 7.1KB**만 무겁게 한다(30과목이면 25KB × 300장 ≈ 7.5MB).
    #   이 후처리가 남아 있는 이유는 그대로다: 낡은 워크트리가 **자기 과목의 챕터 상태**를
    #   옛것으로 빌드했어도 번들에서 확정한다.
    by_subject = {s.get("name"): s for s in tree}
    patched = 0
    for root, _dirs, files in os.walk(site_dir):
        subject = os.path.basename(root)
        mine = by_subject.get(subject)
        if mine is None:
            continue                 # site/ 바로 아래(홈)·_assets·fonts — 과목 폴더가 아니다
        payload = "var COURSE_TREE = " + json.dumps([mine], ensure_ascii=False) + ";"
        for name in files:
            if not name.endswith(".html"):
                continue
            path = os.path.join(root, name)
            with open(path, encoding="utf-8") as fh:
                src = fh.read()
            new, hits = COURSE_TREE_LINE.subn(lambda _m: payload, src)
            if hits:
                with open(path, "w", encoding="utf-8") as fh:
                    fh.write(new)
                patched += 1
    return patched


OPEN_PUBLIC_FLAG = "--open-public"


def _review_metadata_present(text):
    """공개 HTML은 빈 검수 이력만 허용한다. 메모 원문은 오류에도 싣지 않는다."""
    for match in re.finditer(r"\b(?:var|let|const)\s+(REVIEW_NOTE_SEEN|VIEWER_CHANGES)\s*=\s*", text):
        try:
            value, end = json.JSONDecoder().raw_decode(text, match.end())
        except ValueError:
            return True
        expected = {} if match[1] == "REVIEW_NOTE_SEEN" else []
        if value != expected or not re.match(r"\s*;", text[end:]):
            return True
    return False


def _public_dashboard_issues(site_dir):
    """복습 화면의 채점 키와 승계 목록이 같은 묶음의 학습 화면과 일치해야 한다."""
    from pathlib import Path
    from buildlib.semester_home import decode
    root = Path(site_dir).resolve()
    dash = root / "복습대시보드.html"
    if not dash.is_file():
        # 대시보드 저작 도구를 포함하지 않는 공개 소스 미러에서는 만들지 않는다.
        if (Path(ROOT) / "scratch" / "winter_study_2026" / "build_dashboard.py").is_file():
            return ["missing public review dashboard"]
        return []
    try:
        data = json.JSONDecoder().raw_decode(dash.read_text("utf-8").partition("const DATA = ")[2].lstrip())[0]
        if data.get("statePatches"):
            return ["personal state patches in public dashboard"]
        checked = set()
        keys = set()
        bad = 0
        for group in data["subjects"]:
            for row in group["chapters"]:
                target = (root / row["reviewHref"]).resolve()
                if not target.is_relative_to(root) or target in checked or row["key"] in keys:
                    return ["invalid public chapter reference"]
                checked.add(target)
                keys.add(row["key"])
                ch = decode(target.read_text("utf-8"))
                if (not row.get("learningRevision")
                        or row["learningRevision"] != ch.get("learningRevision")
                        or row.get("carry") != ch.get("learningCarry")):
                    bad += 1
        if not checked or keys != set(data["chapterPlans"]) or bad:
            return [f"public dashboard mismatches: {bad}, chapters: {len(checked)}"]
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return ["invalid public dashboard or chapter data"]
    return []


def open_public_leaks(site_dir):
    """완전 공개 배포본(`--open-public`) 저작권·개인정보 클린룸 최종 차단 검사."""
    issues = []
    # 1. Raster images in _assets/img/ must be 0
    img_dir = os.path.join(site_dir, render.ASSETS_DIRNAME, "img")
    if os.path.isdir(img_dir):
        rasters = [f for f in os.listdir(img_dir) if f.lower().endswith((".jpg", ".jpeg", ".png", ".webp", ".gif"))]
        if rasters:
            issues.append(f"raster images in _assets/img/: {len(rasters)} ({rasters[:3]})")
    # 2. Required license & robots files
    for req in ("robots.txt", "LICENSES.txt",
                os.path.join("fonts", "OFL-Pretendard.txt"),
                os.path.join("fonts", "OFL-NanumMyeongjo.txt"),
                os.path.join(render.ASSETS_DIRNAME, "katex", "LICENSE")):
        if not os.path.isfile(os.path.join(site_dir, req)):
            issues.append(f"missing required public file: {req}")
    # 3. Zero presolvedTextbook, zero textbook brands, zero KNU/personal identifiers
    brand_re = re.compile(
        r"(?i)(?:\b(?:gere|goodno|hibbeler|cengel|çengel|moran|shapiro|callister|rethwisch|"
        r"kalpakjian|shigley|budynas|nisbett|incropera|dewitt|bergman|kreyszig|"
        r"zill|munson|okiishi|chapra|canale|rizzoni|figliola|beasley|nise|groover|"
        r"montgomery|stewart|logan|alpaydin|dowling|alciatore|histand|mcgraw[\-\s]?hill|"
        r"wiley|cengage|elsevier|springer|chegg|slader|meriam|kraige)\b"
        r"|\bRao\s*(?:\d|진동|6판)|\bTurns\s*(?:\d|연소)|\bAnderson\s*(?:\d|항공)"
        r"|히블러|센겔|칼리스터|칼팍지안|시글리|인크로페라|크라이직|먼슨|차프라|"
        r"리조니|피글리올라|그루버|몽고메리|다울링|맥그로힐|와일리|센게이지|엘스비어|스프링거|"
        r"\uacbd\ubd81\ub300|MECH0\d{3}|CLTR0\d{3}|\uae40\uc6a9\uc12d)"
    )
    ps_hits, brand_hits, review_hits = [], [], 0
    for root_d, _dirs, files in os.walk(site_dir):
        for name in files:
            if not name.endswith((".html", ".js")):
                continue
            path = os.path.join(root_d, name)
            rel = os.path.relpath(path, site_dir).replace("\\", "/")
            txt = open(path, encoding="utf-8", errors="replace").read()
            if name.endswith(".html") and _review_metadata_present(txt):
                review_hits += 1
            if rel.startswith("종강판/"):
                continue
            if name.endswith(".html") and '"presolvedTextbook":' in txt:
                ps_hits.append(rel)
            if name.endswith(".html") or name == "concept-index.js":
                for m in brand_re.finditer(txt):
                    ctx = txt[max(0, m.start() - 25):min(len(txt), m.end() + 30)]
                    if m.group(0).lower() == "schmid" and ("factor" in ctx.lower() or "인자" in ctx or "슬립" in ctx):
                        continue
                    brand_hits.append(f"{rel}:{m.group(0)}")
                    break
    if review_hits:
        issues.append(f"internal review metadata in {review_hits} HTML files")
    issues.extend(_public_dashboard_issues(site_dir))
    if ps_hits:
        issues.append(f"presolvedTextbook leaked in {len(ps_hits)} pages ({ps_hits[:3]})")
    if brand_hits:
        issues.append(f"brand/KNU strings in {len(brand_hits)} files ({brand_hits[:8]})")
    # 4. Public copyright hold enforcement (0 held IDs in built subject HTMLs & sr.html)
    holds_path = os.path.join(ROOT, "data", "공개-제한.json")
    if os.path.isfile(holds_path):
        holds_map = json.load(open(holds_path, encoding="utf-8"))
        held_leaks = []
        for subj, ids in holds_map.items():
            if not isinstance(ids, list) or not ids:
                continue
            subj_dir = os.path.join(site_dir, subj)
            if os.path.isdir(subj_dir):
                for fn in sorted(os.listdir(subj_dir)):
                    if not fn.endswith(".html"):
                        continue
                    txt = open(os.path.join(subj_dir, fn), encoding="utf-8", errors="replace").read()
                    for hid in ids:
                        if f'"id": "{hid}"' in txt or f'"id":"{hid}"' in txt or f'q:{hid}' in txt:
                            held_leaks.append(f"{subj}/{fn}:{hid}")
        sr_path = os.path.join(site_dir, "sr.html")
        if os.path.isfile(sr_path):
            sr_txt = open(sr_path, encoding="utf-8", errors="replace").read()
            m_sr = re.search(r"var SR_INDEX = (\{.*?\});", sr_txt, re.S)
            if m_sr:
                try:
                    sr_idx = json.loads(m_sr.group(1))
                    for subj, ids in holds_map.items():
                        idset = set(ids) if isinstance(ids, list) else set()
                        for ch_row in sr_idx.get(subj) or []:
                            for qrow in ch_row.get("q") or []:
                                if qrow and qrow[0] in idset:
                                    held_leaks.append(f"sr.html:{subj}/{ch_row.get('f')}:{qrow[0]}")
                except ValueError:
                    held_leaks.append("sr.html:unparseable-SR_INDEX")
        if held_leaks:
            issues.append(f"copyright-held IDs leaked in {len(held_leaks)} spots ({held_leaks[:8]})")
    # 5. Accurate public license notice verification
    lic_path = os.path.join(site_dir, "LICENSES.txt")
    if os.path.isfile(lic_path):
        lic_txt = open(lic_path, encoding="utf-8", errors="replace").read()
        if "권리관계가 확인되지 않은" not in lic_txt or "## 1. " not in lic_txt:
            issues.append("LICENSES.txt missing corrected open-public third-party distinction notice")
    return issues


def _local_tools_page(text):
    """브라우저 도구를 켠 뒤에만 공개판의 진도 스크립트를 실행한다."""
    from pathlib import Path
    if 'id="publicToolsGate"' in text:
        return text
    start, end = (Path(ROOT) / 'site/template/public-local-tools.html').read_text(
        encoding='utf-8').split('<!-- local-tools-init -->')
    head, body = text.split('<body>')
    body, tail = body.split('</body>')
    # 외부 색인 스크립트는 읽기 전용이다. 진도를 다루는 본문 인라인 스크립트만 보류한다.
    body, n = re.subn(r'<script(?=[ >])(?![^>]*\bsrc=)', '<script type="application/x-jr-local"', body)
    if not n or '<script type="application/x-jr-local" type=' in body:
        raise ValueError("공개 학습 도구의 스크립트 구성을 확인하세요.")
    return head + '<body>' + start + body + end + '</body>' + tail


def public_catalog_labels(site_dir):
    """공개판 노출을 장의 저장 키 산출 뒤, 판 확인 스크립트 삽입 전에 조정한다."""
    from pathlib import Path
    root = Path(site_dir)
    index = root / render.ASSETS_DIRNAME / 'concept-index.js'
    # 구판 색인이 브라우저에 1년간 남을 수 있으므로 내용이 바뀌면 새 주소로 읽는다.
    version = hashlib.sha256(index.read_bytes()).hexdigest()[:16]
    labels = {
        '2축 총정리': '총정리',
        '겨울방학 복습 대시보드': '복습 대시보드',
        '학기 미수강 · 첫 학습 장': '첫 학습 장',
        '학기 미수강 · 첫 학습': '첫 학습',
        '첫 학습 단원 (학기 미수강)': '첫 학습 단원',
        '학기 미수강 절': '첫 학습 절',
        '겨울방학_복습_백업_': '복습_백업_',
        '개인 학습 정리용입니다. ': '',
        '개인 학습 도구': '학습 도구',
        '개인 학습 코드': '학습 도구 코드',
        '_assets/concept-index.js"': f'_assets/concept-index.js?v={version}"',
    }
    for path in root.rglob('*.html'):
        if path == root / '3d-atlas.html':
            continue
        original = path.read_text(encoding='utf-8')
        text = original
        for old, new in labels.items():
            text = text.replace(old, new)
        if path.relative_to(root).as_posix() in ('복습대시보드.html', '시험판.html', 'sr.html'):
            text = _local_tools_page(text)
        elif path == root / '종강판/sr.html':
            # 목적지 sr.html에 동일한 이관 코드가 있다. 이곳은 주소만 넘긴다.
            text = re.sub(r'<script id="singleRootMigrate">.*?</script>', '', text, flags=re.S)
        if text != original:
            path.write_text(text, encoding='utf-8', newline='\n')


def main(*, public_output=None):
    open_public = OPEN_PUBLIC_FLAG in sys.argv
    if public_output is not None:
        if not open_public or os.path.lexists(public_output):
            raise ValueError("공개 후보는 새 폴더에만 생성할 수 있습니다")
        bundle = os.path.abspath(public_output)
    else:
        bundle = os.path.join(ROOT, "dist-public" if open_public else "dist")
        shutil.rmtree(bundle, ignore_errors=True)
    site_dir = os.path.join(bundle, "site")
    os.makedirs(site_dir)

    # 정본 워크트리만 고른다(detached·에이전트 사본 제외, main은 맨 나중). 사유는 그 함수의 독스트링.
    wts = trees_to_build(worktrees())

    # 1패스: 빌드 전에 전 과목 트리를 만들어 파일로 둔다. site/ 밖(dist/)에 둬서 배포에 안 섞인다.
    tree_path = os.path.join(bundle, "course-tree.json")
    course_tree = merged_course_tree(wts, open_public=open_public)
    published = {entry['name'] for entry in course_tree}
    with open(tree_path, "w", encoding="utf-8") as fh:
        json.dump(course_tree, fh, ensure_ascii=False, indent=2)
    # 검수 표시는 **끄고** 빌드한다(켜려면 --with-review-highlights). 사유는 review_env_value.
    build_env = dict(os.environ, MERGED_COURSE_TREE=tree_path,
                     REVIEW_HIGHLIGHTS=review_env_value(sys.argv))
    if open_public:
        build_env["OPEN_PUBLIC"] = "1"
    # ★★ **번들 빌드는 그 워크트리의 `site/` 를 건드리지 않는다** (2026-08-15).
    #   여기 빌드는 **검수 표시 꺼짐**으로 도는데, 예전에는 그 산출물이 워크트리 자기 자리에
    #   덮여서 **배포 한 번이 다른 과목 세션의 변경점 표시를 지웠다.** 그 세션은 자기가 안
    #   건드린 화면이 바뀐 줄 모른다 — AGENTS 「기준선」 절이 막아 온 부류를 배포 도구가
    #   뒷문으로 하고 있었던 셈이다. 이제 워크트리마다 **딴 자리**(dist/_build/<갈래>)에 쓴다.
    stage_root = os.path.join(bundle, "_build")

    # 2패스: 각 워크트리를 그 트리로 빌드한다 → 모든 페이지가 전 과목 사이드바를 갖는다.
    home_subjects, seen = [], set()
    for w in wts:
        wt = w["path"]
        # 게시 과목만 남긴다 — **`dist/` 로 복사되는 길을 여기서 끊는다.**
        # (워크트리에 게시 과목이 하나도 없으면 빌드 자체를 건너뛴다. 섞여 있으면 빌드는 하되
        #  아래 복사 루프가 `subs` 만 돌므로 숨긴 과목의 HTML 은 번들에 들어가지 않는다.)
        found = subjects_in(wt)
        hidden = [s for s, _i in found if s not in published]
        if hidden:
            print("[hidden]", ", ".join(hidden), "← 배포 제외")
        subs = [(s, i) for s, i in found if s in published]
        if not subs:
            continue
        stage = os.path.join(stage_root, os.path.basename(os.path.normpath(wt)))
        args = [sys.executable, os.path.join(wt, "tools", "build_site.py"), "--all"]
        if open_public:
            args.append("--preserve-review-baseline")
        r = subprocess.run(args,
                           cwd=wt, env=dict(build_env, BUILD_OUT_ROOT=stage, SITE_TRACK="public"),
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode != 0:
            print("[skip] 빌드 실패:", w.get("branch"), wt)
            print((r.stdout or "")[-400:]); print((r.stderr or "")[-400:])
            continue
        for sub, idx in subs:
            if sub in seen:
                continue
            src = os.path.join(stage, "site", sub)
            if not os.path.isdir(src):
                continue
            shutil.copytree(src, os.path.join(site_dir, sub))
            seen.add(sub)
            cfg = build_site.SUBJECT_CONFIG.get(sub, {})
            home_subjects.append({
                "name": sub,
                "coverSub": cfg.get("coverSub", ""),
                # 홈이 묶는 축(학기·분류)은 **표시 판정**이라 `SUBJECT_CONFIG` 가 정본이다.
                "semester": cfg.get("semester", ""),
                "category": "" if open_public else cfg.get("category", ""),
                "chapters": [{"number": c["chapterNumber"], "title": c["chapterTitle"],
                              "status": c.get("status", "todo")} for c in idx.get("chapters", [])],
            })
            print("[+]", sub, "←", w.get("branch"))

        # 뷰어 자산은 과목이 아니라 **워크트리**에 딸린다 — 과목 복사 루프 밖에서 한 번 합친다.
        got = merge_assets(os.path.join(stage, "site", render.ASSETS_DIRNAME),
                           os.path.join(site_dir, render.ASSETS_DIRNAME))
        if got:
            print("[assets]", got, "개 ←", w.get("branch"))
        # ★★ **글꼴도 번들에 넣는다** (2026-08-15, `scan_private` 을 돌리다 드러났다).
        #   페이지는 `../fonts/…`, 홈은 `fonts/…` 를 가리키는데 **번들에는 그 폴더가 없었다** —
        #   즉 배포본은 웹폰트 4개가 전부 404 였다. 오늘 로컬에서 고친 바로 그 결함이
        #   배포 쪽에만 남아 있었던 것이다(로컬은 워크트리에 폴더가 있어 안 보였다).
        #   ★ 글꼴은 **공통 한 벌**이라 어느 갈래에서 와도 같다 — `merge_assets` 가 덮지 않고 합친다.
        #   ★ 산출물이 아니라 **커밋된 원본**에서 가져온다(`stage` 에는 글꼴이 안 생긴다).
        #   ★ `README.md` 는 **제작용 문서**라 발행 표면에 둘 이유가 없다(어디서 원본을 받고
        #     왜 이름을 바꿨는지는 만드는 사람이 읽는 글이다). `OFL-*.txt` 는 **빼면 안 된다** —
        #     라이선스 전문 동봉이 OFL 의 필수 조건이다.
        fonts = merge_assets(os.path.join(wt, "site", "fonts"),
                             os.path.join(site_dir, "fonts"), skip_names=("README.md", "corpus.json") if open_public else ("README.md",))
        if fonts:
            print("[fonts]", fonts, "개 ←", w.get("branch"))

    if not seen:
        print("[bundle] 모은 과목이 없다 — 중단.")
        return 1

    # 워크트리가 낡아 자기 과목만 담긴 사이드바로 빌드됐어도 여기서 전 과목으로 확정한다.
    print("[bundle] 전 과목 사이드바 주입:", inject_course_tree(site_dir, course_tree), "페이지")

    render.ROOT = bundle  # build_home이 bundle/site/에 쓰고 bundle/site/<과목>/ 존재를 검사
    from buildlib.sr_page import build_sr_page   # 홈의 약점 복습 링크가 가리키는 페이지 — render.ROOT 가 번들이라 번들 site/ 에 쓴다
    sr_out, sr_subjects, sr_items = build_sr_page()
    print("[bundle] 약점 복습:", os.path.relpath(sr_out, ROOT), "과목", sr_subjects, "문항", sr_items)
    atlas_src = os.path.join(ROOT, "기계공학-3D-도감", "기계공학-3D-도감-통합판.html")
    if os.path.isfile(atlas_src):
        shutil.copy2(atlas_src, os.path.join(site_dir, "3d-atlas.html"))
        print("[bundle] 3D 원리 도감:", os.path.relpath(os.path.join(site_dir, "3d-atlas.html"), ROOT))

    # 학기말 통합(종강판 + 시험판.html + 통합 홈 + 겨울방학 복습 대시보드)을 공개 트랙 그대로 번들에 조립한다.
    integrated = os.path.isfile(os.path.join(ROOT, "data", "학기말-통합.json"))
    if integrated:
        out_exam = render.build_home(home_subjects, filename="시험판.html")
        print("[bundle] 시험판 홈:", os.path.relpath(out_exam, ROOT))
        from pathlib import Path as _Path
        from buildlib import semester_home as _sh
        _orig_track = os.environ.get("SITE_TRACK")
        _orig_rev = os.environ.get("REVIEW_HIGHLIGHTS")
        _orig_open = os.environ.get("OPEN_PUBLIC")
        os.environ["SITE_TRACK"] = "public"
        os.environ["REVIEW_HIGHLIGHTS"] = review_env_value(sys.argv)
        if open_public:
            os.environ["OPEN_PUBLIC"] = "1"
        try:
            tpl, _tpl_v26 = assembled_templates(ROOT)
            _sh.build_integrated(_Path(site_dir), template=tpl, subjects_cfg=build_site.SUBJECT_CONFIG, fresh_home=True)
            merge_assets(os.path.join(ROOT, "site", render.ASSETS_DIRNAME),
                         os.path.join(site_dir, render.ASSETS_DIRNAME),
                         skip_names=("img", "concept-index.js") if open_public else ())
            if not open_public:
                merge_assets(os.path.join(site_dir, render.ASSETS_DIRNAME, "img"),
                             os.path.join(site_dir, "종강판", render.ASSETS_DIRNAME, "img"))
        finally:
            if _orig_track is None:
                os.environ.pop("SITE_TRACK", None)
            else:
                os.environ["SITE_TRACK"] = _orig_track
            if _orig_rev is None:
                os.environ.pop("REVIEW_HIGHLIGHTS", None)
            else:
                os.environ["REVIEW_HIGHLIGHTS"] = _orig_rev
            if _orig_open is None:
                os.environ.pop("OPEN_PUBLIC", None)
            else:
                os.environ["OPEN_PUBLIC"] = _orig_open
        print("[bundle] 통합 홈·종강판 조립 완료:", os.path.relpath(os.path.join(site_dir, "index.html"), ROOT))
    else:
        out = render.build_home(home_subjects)
        print("[bundle] 통합 홈:", os.path.relpath(out, ROOT))

    # 겨울방학 복습 대시보드(site/복습대시보드.html)를 번들에도 포함(태블릿·외부 접속 시 localStorage 진도 유지).
    dash_script = os.path.join(ROOT, "scratch", "winter_study_2026", "build_dashboard.py")
    dash_src = os.path.join(ROOT, "site", "복습대시보드.html")
    dash_dst = os.path.join(site_dir, "복습대시보드.html")
    if os.path.isfile(dash_script):
        dash_env = dict(os.environ)
        if open_public:
            dash_env["OPEN_PUBLIC"] = "1"
            dash_env["DASHBOARD_OUT"] = dash_dst
        dr = subprocess.run([sys.executable, dash_script], cwd=ROOT, env=dash_env,
                            capture_output=True, text=True, encoding="utf-8", errors="replace")
        if dr.returncode == 0 and os.path.isfile(dash_dst if open_public else dash_src):
            if not open_public:
                shutil.copy2(dash_src, dash_dst)
            print("[bundle] 겨울방학 복습 대시보드 포함:", os.path.relpath(dash_dst, ROOT))
        else:
            print("[bundle] ⚠ 복습대시보드 빌드 실패:", (dr.stderr or dr.stdout or "")[-300:])
    elif not open_public and os.path.isfile(dash_src):
        shutil.copy2(dash_src, dash_dst)
        print("[bundle] 겨울방학 복습 대시보드 복사:", os.path.relpath(dash_dst, ROOT))

    # 공개 라이선스·robots.txt 동봉
    lic_src = os.path.join(ROOT, "site", "LICENSES.txt")
    if os.path.isfile(lic_src):
        lic_dst = os.path.join(site_dir, "LICENSES.txt")
        if open_public:
            from pathlib import Path
            notice = Path(ROOT, "site/template/open-public-notice.txt").read_text(encoding="utf-8")
            original = Path(lic_src).read_text(encoding="utf-8")
            # 외부 글꼴·라이브러리 고지는 원래 문서에서 그대로 이어 붙인다.
            Path(lic_dst).write_text(
                notice + original[original.index("## 1. "):],
                encoding="utf-8",
                newline="\n",
            )
        else:
            shutil.copy2(lic_src, lic_dst)
    katex_lic = os.path.join(ROOT, "site", "template", "katex-LICENSE.txt")
    if not os.path.isfile(katex_lic):
        katex_lic = os.path.join(ROOT, "site", render.ASSETS_DIRNAME, "katex", "LICENSE")
    if os.path.isfile(katex_lic):
        os.makedirs(os.path.join(site_dir, render.ASSETS_DIRNAME, "katex"), exist_ok=True)
        shutil.copy2(katex_lic, os.path.join(site_dir, render.ASSETS_DIRNAME, "katex", "LICENSE"))
    if open_public:
        with open(os.path.join(site_dir, "robots.txt"), "w", encoding="utf-8", newline="\n") as fh:
            fh.write("User-agent: *\nDisallow: /\n")
        public_catalog_labels(site_dir)
        if integrated:
            _sh.verify_public_course_links(_Path(site_dir))

    leaks = private_leaks(site_dir)
    if leaks:
        print("[bundle] 로컬 전용 자료가 묶음에 섞였다 — 중단:", ", ".join(leaks[:5]))
        return 1
    if open_public:
        op_issues = open_public_leaks(site_dir)
        if op_issues:
            print("[bundle] 공개 클린룸 게이트 실패 — 중단:")
            for iss in op_issues:
                print("  -", iss)
            return 1
        print("[bundle] 공개 클린룸 게이트 통과 (0 raster · 0 presolved · 0 brand/KNU · licenses+robots OK)")
    bid = build_id()
    print("[bundle] 판 확인 스크립트:", inject_build_check(site_dir, bid), "페이지 · 판", bid)
    print("[bundle] 과목", len(seen), "개:", ", ".join(sorted(seen)))

    # vercel.json·middleware.js는 site/ 안이 아니라 **bundle(dist/) 루트**에 있어야 Vercel이
    # 인식한다(outputDirectory가 site/를 가리키고, middleware는 프로젝트 루트 전용).
    if open_public:
        vcfg = {
            "outputDirectory": "site",
            "headers": [
                {
                    "source": "/(.*)",
                    "headers": [{"key": "X-Robots-Tag", "value": "noindex, nofollow, noarchive"}],
                },
                {
                    "source": "/_assets/(.*)",
                    "headers": [{"key": "Cache-Control", "value": "public, max-age=31536000, immutable"}],
                },
                {
                    "source": "/fonts/(.*)",
                    "headers": [{"key": "Cache-Control", "value": "public, max-age=2592000"}],
                },
            ],
        }
        with open(os.path.join(bundle, "vercel.json"), "w", encoding="utf-8", newline="\n") as fh:
            json.dump(vcfg, fh, indent=2)
            fh.write("\n")
        with open(os.path.join(bundle, ".vercelignore"), "w", encoding="utf-8", newline="\n") as fh:
            fh.write("_build/\ncourse-tree.json\n")
        print("[bundle] 공개 배포용 vercel.json + .vercelignore 생성 (middleware.js 미포함 · X-Robots-Tag 적용)")
        return 0
    build_site.write_robots_txt(bundle)
    with open(os.path.join(bundle, ".vercelignore"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("_build/\ncourse-tree.json\n")
    for cfg_name in ("vercel.json", "middleware.js"):
        src = os.path.join(ROOT, cfg_name)
        if os.path.isfile(src):
            shutil.copy2(src, os.path.join(bundle, cfg_name))

    warn, cmds = deploy_commands(bundle, linked_project_id(ROOT))
    for w in warn:
        print("[bundle] ⚠", w)
    print("[bundle] 배포(사용자 명시 동작) — 대상 프로젝트는 환경변수로 못 박혀 있다:")
    for c in cmds:
        print("  " + c)
    return 0


if __name__ == "__main__":
    sys.exit(main())
