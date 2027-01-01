# -*- coding: utf-8 -*-
"""**규칙 한 벌로 장을 잰다** — 규칙 등록부(`docs/규칙-등록부.json`) × 장 × 판정 (열린 날 2026-09-18).

    python tools/rules.py status [--only=<과목>,…]          # 장마다 「아직 판정 안 된 것」 수
    python tools/rules.py show "data/<과목>/chNN.json"       # 그 장의 미판정 목록
    python tools/rules.py verdict "data/<과목>/chNN.json" --rule <id> [--item <항목>] --say "고침: …|해당없음: …" --apply
    python tools/rules.py gate "data/<과목>/chNN.json" …    # HEAD 보다 미판정이 늘었으면 exit 1

재는 것: 장마다 미판정 = ⑴ machine 규칙의 후보 중 판정이 안 붙은 항목 ⑵ render·read 규칙 중 그 장에
`*` 판정이 없는 규칙. 판정은 `data/<과목>/rules-verdicts.json`(`{chNN: {규칙: {항목|*: 문장}}}`).
문턱: gate 는 HEAD 의 같은 장보다 미판정이 **하나라도 늘면** 막는다 — 새 장은 HEAD 가 0 이라 전부 판정해야 들어간다.
못 보는 것: 판정 문장이 맞는지(「해당없음」이 정말 해당 없는지)는 사람 몫이다. machine 규칙의 자가 못 보는 결함도 못 본다.
"""
import argparse
import json
import os
import re
import subprocess
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")

TOOLS = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(TOOLS)
sys.path.insert(0, TOOLS)
REGISTRY = os.path.join(ROOT, "docs", "규칙-등록부.json")
VERDICT_PREFIXES = ("고침:", "해당없음:", "보류:")
# 「해당없음」은 «이 규칙이 이 항목에 안 걸린다»는 판정이다. 미룸 · 미확인 뉘앙스면 판정이 아니라 「보류: … 재개=날짜」다.
# 2026-11-29 사용자 「차후 · 후속 · 별도 작업 문구도 차단」 — 「후속 과목 · 후속 문장 · 후속 작업을(묻는다)」은 미룸이 아니라 뺀다
#   (실데이터 13건이 그 뜻이었다 — 응용유체역학 후속 과목 · 앞 문장의 후속 문장이 아니다).
NA_DEFER_WORDS = re.compile(r"보류|미확인|추후|차후|재설계|나중에|확인 필요|다음 배치|별도\s*작업(?!을)|(?<!\S)후속(?!\s*(?:과목|문장|작업을))")
HOLD_FORM = re.compile(r"^보류:.*재개=\d{4}-\d{2}-\d{2}")
HARD_RULE_TOKENS = (
    "formula", "math", "numeric", "unit", "answer",
    "blank-leaks", "template-leaks", "dim-", "svg",
    "overlap", "clipped", "xref", "link", "source",
    "escape", "private", "schematic", "iso-3d", "given",
)


def rule_tier(rule):
    """규칙을 hard/soft 티어로 분류한다."""
    rid = (rule.get("id") or "").lower()
    measure = (rule.get("measure") or "").lower()
    if any(tok in rid or tok in measure for tok in HARD_RULE_TOKENS):
        return "hard"
    return "soft"


def registry_version_issue(reg):
    """등록부 version 이 규칙들의 since 최댓값보다 작으면 사유(같거나 크면 None)."""
    sinces = [int(r["since"]) for r in reg.get("rules", []) if str(r.get("since", "")).isdigit()]
    if sinces and int(reg.get("version", 0)) < max(sinces):
        return "규칙-등록부 version %s < 규칙 since 최댓값 %d — version 을 올린다" % (reg.get("version"), max(sinces))
    return None


def load_registry():
    with open(REGISTRY, encoding="utf-8") as fh:
        reg = json.load(fh)
    why = registry_version_issue(reg)
    if why:
        raise SystemExit("[거부] " + why)
    return reg


def verdict_say_issue(say, chname, verdicts):
    """판정 문장이 받을 수 없는 꼴이면 사유, 받으면 None. 순수 함수.

    재는 것: ⑴ 접두사 셋(고침 · 해당없음 · 보류) ⑵ 보류는 「재개=YYYY-MM-DD」 필수 ⑶ 해당없음에 미룸 뉘앙스 낱말 금지
      ⑷ 해당없음 사유가 같은 과목 **다른 장**에 이미 글자 그대로 있으면 거부(타 장 사유 복붙).
    못 보는 것: 사유가 사실인지 · 같은 장 안의 복붙.
    """
    say = say.strip()
    if not say.startswith(VERDICT_PREFIXES):
        return "--say 는 「고침: …」 · 「해당없음: …」 · 「보류: … 재개=YYYY-MM-DD」로 시작한다"
    if say.startswith("보류:") and not HOLD_FORM.match(say):
        return "보류는 「보류: <사유> 재개=YYYY-MM-DD」 꼴만 받는다(만료 뒤 미판정으로 센다)"
    if say.startswith("해당없음:"):
        if NA_DEFER_WORDS.search(say):
            return "해당없음에 미룸 · 미확인 뉘앙스(%s) — 판정이 아니면 「보류: … 재개=YYYY-MM-DD」" % NA_DEFER_WORDS.search(say).group(0)
        for ch, per in (verdicts or {}).items():
            if ch == chname or not isinstance(per, dict):
                continue
            for items in per.values():
                if isinstance(items, dict) and say in items.values():
                    return "해당없음 사유가 %s 에 글자 그대로 있다 — 타 장 사유 복붙 금지, 이 장 항목에 맞는 사유를 쓴다" % ch
    return None


def verdicts_file_issues(verdicts):
    """판정 파일 전체를 verdict_say_issue 의 꼴 검사로 잰다 — [(장, 규칙, 항목, 사유)]. 순수 함수.

    재는 것: CLI(verdict · verdicts-from · verdicts-batch)를 안 거치고 rules-verdicts.json 을 손으로 고친 줄까지
      — 접두사 셋 · 보류 재개 날짜 · 해당없음 미룸 낱말. gate 와 test_checks 가 부른다(2026-11-29 사용자 「CLI 뿐 아니라
      rules-verdicts.json 파일 전체를 직접 검사」 — 실측 7,988줄 중 약 170줄이 CLI 밖에서 들어온 꼴이었다).
    못 보는 것: 타 장 복붙(과거 판정끼리 겹칠 수 있어 새 판정에만 CLI 가 본다) · 사유가 사실인지."""
    out = []
    for ch, per in (verdicts or {}).items():
        if not isinstance(per, dict):
            continue
        for rid, items in per.items():
            if not isinstance(items, dict):
                continue
            for item, say in items.items():
                if not isinstance(say, str):
                    # null · 숫자 판정값은 CLI 가 못 만드는 꼴 — 건너뛰면 손으로 넣은 빈 판정이 통과한다(batch_5 med)
                    out.append((ch, rid, item, "판정값이 문자열이 아니다(%s)" % type(say).__name__))
                    continue
                why = verdict_say_issue(say, ch, {})
                if why:
                    out.append((ch, rid, item, why))
    return out


def verdicts_path(subject_dir):
    return os.path.join(subject_dir, "rules-verdicts.json")


def load_verdicts(subject_dir):
    path = verdicts_path(subject_dir)
    if not os.path.isfile(path):
        return {}
    with open(path, encoding="utf-8") as fh:
        return json.load(fh, object_pairs_hook=_no_dup_keys(path))


def _no_dup_keys(path):
    """같은 객체 안 중복 키를 잡는다 — json.load 는 뒤 값으로 조용히 덮어 앞 판정이 사라진다
    (2026-10-10 응고 ch13 repeated-variable-explanation 두 블록, SYS-20261010-VERDICTS-DUP-KEY)."""
    def hook(pairs):
        seen = set()
        for k, _ in pairs:
            if k in seen:
                raise SystemExit("판정 파일에 같은 키가 한 객체 안에 두 번 있다 — %s: %r · 한 블록으로 합칠 것" % (path, k))
            seen.add(k)
        return dict(pairs)
    return hook


# 삽화 안 위·아래 빈 띠의 목표 4.5px — 2026-09-09 전전 「맨 위, 맨 아래 여백도 좀 줄여봐」로 9 가 됐고,
# 2026-09-26 유체 ch00 「그러면 더 줄여」로 그 절반. 허용 +6 은 세로 균형 자의 BALANCE_TOL_PX 와 같은 눈금.
MARGIN_TARGET_PX = 4.5
import audit_figure_balance as _fb  # noqa: E402
MARGIN_TOL_PX = _fb.BALANCE_TOL_PX


def _margin_hits(chapter, chname):
    import audit_figure_balance as fb
    hits = []
    for diagram in fb.iter_diagrams(chapter):
        svg = diagram.get("svg") or ""
        vb = fb._viewbox(svg) if svg else None
        if not vb:
            continue
        top, bottom = fb._content_extent(svg, vb)
        if top is None:
            continue
        pad_top, pad_bottom = top - vb[1], (vb[1] + vb[3]) - bottom
        if max(pad_top, pad_bottom) > MARGIN_TARGET_PX + MARGIN_TOL_PX:
            hits.append((chname, diagram.get("id") or "?", "위 %.1f / 아래 %.1f — 목표 %g"
                         % (pad_top, pad_bottom, MARGIN_TARGET_PX)))
    return hits


SKIP_KEYS = {"svg", "sourceRef", "changeNote", "rationale", "id", "anchorText"}


def _regex_hits(chapter, chname, pattern):
    """독자에게 보이는 글 필드에서 패턴을 찾는다 — 항목은 가장 가까운 id. 저자 전용 필드·SVG 는 안 본다."""
    rx = re.compile(pattern, re.M)
    hits = []

    def walk(node, owner):
        if isinstance(node, dict):
            owner = node.get("id") or owner
            for k, v in node.items():
                if k not in SKIP_KEYS:
                    walk(v, owner)
        elif isinstance(node, list):
            for v in node:
                walk(v, owner)
        elif isinstance(node, str):
            # 행렬 조작 줄(`:::mx` 단락·줄)은 뷰어가 문법으로 그린다 — 피벗 표지 `*1` 이 별표 강조로 오인됐다
            #   (2026-11-20 공수2 8장 · 공수1 7장 raw-markup 두 번). 단락 첫 줄이 `:::mx` 면 단락째, 아니면 그 줄만 뺀다.
            text = "\n\n".join("" if b.lstrip().startswith(":::mx") else b for b in node.split("\n\n"))
            text = "\n".join(ln for ln in text.split("\n") if not ln.lstrip().startswith(":::mx "))
            m = rx.search(text)
            if m:
                hits.append((chname, owner, "«%s»" % m.group(0).strip()[:40]))

    walk(chapter, chname)
    seen, out = set(), []
    for h in hits:
        if h[1] not in seen:
            seen.add(h[1])
            out.append(h)
    return out


def machine_hits(rule, chapter, chname, subject_dir):
    """machine 규칙 하나의 후보 — [(항목, 사유)]."""
    kind, _, key = (rule.get("measure") or "").partition(":")
    if kind == "drift":
        import audit_convention_drift as drift
        drift.CURRENT_FOLDER[:] = [subject_dir]
        rows = drift.CHECKS[key](chapter, chname)
    elif kind == "balance" and key == "margin":
        rows = _margin_hits(chapter, chname)
    elif kind == "regex":
        rows = _regex_hits(chapter, chname, key)
    elif kind == "test":
        # 뷰어(템플릿) 규칙 — 자는 장 데이터가 아니라 `test_checks.py::<key>` 가 템플릿을 읽는다.
        # 장마다 낼 후보가 없다(장이 아니라 뷰어 한 벌의 성질). 인박스 게이트가 닫을 때 요구하는
        # 등록부 id 를 뷰어 지적에도 줄 수 있게 열었다(2026-09-25 전전 ch01 E49·E50·E51·E58).
        rows = []
    else:
        raise SystemExit("모르는 measure: %s (규칙 %s)" % (rule.get("measure"), rule["id"]))
    return [(str(item), why) for _ch, item, why in rows]


_UPRIGHT = re.compile(r"\\(?:mathrm|text|operatorname)\{([^{}]*)\}")


def key_norm(item):
    """판정 열쇠를 정자체 감싸기와 무관하게 읽는다 — `V_{\\mathrm{avg}}` 와 `V_{avg}` 는 같은 항목이다.

    열린 날 2026-12-03: 서술 하첨자 정자체 일괄 정리(사용자 「하첨자는 표준대로」)로 식이 든 항목 열쇠가 전부 바뀌어
    옛 판정이 안 맞고 커밋 게이트가 「미판정이 늘었다 11 → 36」으로 막았다. 표기만 바뀐 것은 새 빚이 아니다.
    못 보는 것: 정자체 말고 다른 표기 변경(÷ → 분수, m3 → m³)으로 바뀐 열쇠."""
    prev = None
    while prev != item:
        prev, item = item, _UPRIGHT.sub(r"\1", item)
    return item


def _key_seen(item, norms):
    """정규화한 열쇠가 norms 에 있나 — 식 앞머리를 잘라 만든 열쇠(`…=\\frac`)는 정자체를 벗기면 길이가 달라져
    한쪽이 다른 쪽의 앞머리가 된다. 앞머리 일치는 8자 이상일 때만 같은 항목으로 본다."""
    n = key_norm(item)
    if n in norms:
        return True
    if "[" not in n:           # 식 조각이 든 열쇠만 — 맨 id(sec-a · sec-ab)는 앞머리로 묶지 않는다
        return False
    head, _, body = n.rstrip("]").partition("[")
    for m in norms:
        mh, _, mb = m.rstrip("]").partition("[")
        if mh == head and len(body) >= 8 and len(mb) >= 8 and (body.startswith(mb) or mb.startswith(body)):
            return True
    return False


def open_items(chapter, chname, subject_dir, registry=None, verdicts=None):
    """미판정 목록 — [(규칙 id, 항목, 사유)]. render·read 는 항목 `*` 하나."""
    registry = registry or load_registry()
    verdicts = load_verdicts(subject_dir) if verdicts is None else verdicts
    done = verdicts.get(chname) or {}
    out = []
    for rule in registry["rules"]:
        # 「보류…」는 판정이 아니라 미룸이다 — 열쇠가 있어도 미판정으로 센다(2026-11-20 방치 점검: 보류 74건이
        #   «판정 끝»으로 보여 status·gate 셈에서 사라졌다). 판정 문장 꼴은 drift 자 `is_hold_verdict` 와 같다.
        judged = {k: v for k, v in (done.get(rule["id"]) or {}).items()
                  if not (isinstance(v, str) and (v.strip().startswith("보류") or
                                                  (v.strip().startswith("해당없음") and NA_DEFER_WORDS.search(v))))}
        if rule["how"] == "machine":
            for item, why in machine_hits(rule, chapter, chname, subject_dir):
                # 판정 열쇠는 drift 자(`drop_judged`)와 같게 읽는다 — `derivation[f-x]` 꼴은 `f-x` 로도 찾는다
                #   (SYS-20261007-VERDICT-KEY-SPLIT: 같은 판정을 두 열쇠로 적어야 커밋이 통과했다).
                m = re.fullmatch(r"\w+\[(.+)\]", item)
                bare = m.group(1) if m else item
                judged_norm = {key_norm(k) for k in judged}
                if (item not in judged and bare not in judged and "*" not in judged
                        and not _key_seen(item, judged_norm) and not _key_seen(bare, judged_norm)):
                    out.append((rule["id"], item, why))
        elif "*" not in judged:
            out.append((rule["id"], "*", rule["what"]))
    return out


def head_read_outcome(returncode, stderr):
    """git show 결과를 셋으로 가른다: ok · new(HEAD 에 없는 새 장 — 기준 0 이 맞다) · fail(읽기 실패).
    fail 을 new 처럼 0 으로 두면 게이트가 원인을 숨긴 채 「미판정이 늘었다」로 막는다(2026-10-12 응열 보고)."""
    if returncode == 0:
        return "ok"
    if "does not exist in 'HEAD'" in stderr or "exists on disk, but not in 'HEAD'" in stderr:
        return "new"
    return "fail"


def chapter_at_head(path):
    rel = os.path.relpath(path, ROOT).replace(os.sep, "/")
    r = subprocess.run(["git", "-c", "core.quotepath=false", "show", "HEAD:" + rel], cwd=ROOT,
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    outcome = head_read_outcome(r.returncode, r.stderr)
    if outcome == "fail":
        raise SystemExit("[HEAD 못 읽음] %s — %s (기준선을 0 으로 두지 않고 멈춘다)" % (rel, r.stderr.strip()[:200]))
    if outcome == "new":
        return None
    try:
        return json.loads(r.stdout)
    except ValueError:
        return None


def _load(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def _chname(path):
    return os.path.splitext(os.path.basename(path))[0]


def cmd_status(only):
    import audit_content
    registry = load_registry()
    tier_of = {r["id"]: rule_tier(r) for r in registry["rules"]}
    print("규칙 등록부 판 %d · 규칙 %d개" % (registry["version"], len(registry["rules"])))
    seen = 0
    for folder in audit_content.subject_dirs():
        subject = os.path.basename(folder)
        if only and subject not in only:
            continue
        verdicts = load_verdicts(folder)
        rows = []
        for name in sorted(n for n in os.listdir(folder) if re.fullmatch(r"ch\d{2}\.json", n)):
            ch = _load(os.path.join(folder, name))
            if ch.get("placeholder") is True:
                continue
            seen += 1
            items = open_items(ch, name[:-5], folder, registry, verdicts)
            m = sum(1 for r, *_ in items if _how(registry, r) == "machine")
            hard_cnt = sum(1 for r, *_ in items if tier_of.get(r) == "hard")
            soft_cnt = len(items) - hard_cnt
            rows.append("%s 미판정 %d (hard %d · soft %d | machine %d · render/read %d)"
                        % (name[:-5], len(items), hard_cnt, soft_cnt, m, len(items) - m))
        print("-- %s --" % subject)
        for row in rows:
            print("   " + row)
    print("훑은 장 %d개" % seen)
    return 0 if seen else 1


def _how(registry, rule_id):
    return next(r["how"] for r in registry["rules"] if r["id"] == rule_id)


def cmd_show(path, tier="all"):
    folder = os.path.dirname(os.path.abspath(path))
    registry = load_registry()
    tier_of = {r["id"]: rule_tier(r) for r in registry["rules"]}
    items = open_items(_load(path), _chname(path), folder, registry)
    if tier in ("hard", "soft"):
        items = [(rule, item, why) for rule, item, why in items if tier_of.get(rule) == tier]
    for rule, item, why in items:
        print("%-28s %-36s %s" % (rule, item, why))
    print("미판정 %d건" % len(items))
    return 0


def cmd_verdict(path, rule_id, item, say, apply):
    registry = load_registry()
    if not any(r["id"] == rule_id for r in registry["rules"]):
        raise SystemExit("등록부에 없는 규칙: " + rule_id)
    if not os.path.isfile(path):  # `ch13` 만 주면 폴더가 cwd 가 되어 루트에 판정 파일을 썼다(2026-11-17)
        raise SystemExit("장 파일 경로를 준다 — data/<과목>/chNN.json (받은 것: %s)" % path)
    folder = os.path.dirname(os.path.abspath(path))
    verdicts = load_verdicts(folder)
    why = verdict_say_issue(say, _chname(path), verdicts)
    if why:
        raise SystemExit("[거부] %s %s %s — %s" % (_chname(path), rule_id, item or "*", why))
    verdicts.setdefault(_chname(path), {}).setdefault(rule_id, {})[item or "*"] = say
    print(("반영" if apply else "미리보기") + " — %s %s %s ← %s" % (_chname(path), rule_id, item or "*", say))
    if apply:
        with open(verdicts_path(folder), "w", encoding="utf-8", newline="\n") as fh:
            json.dump(verdicts, fh, ensure_ascii=False, indent=2, sort_keys=True)
            fh.write("\n")
    return 0


def cmd_verdicts_from(path, src, apply):
    """한 줄 = `규칙|항목(*)|고침: … 또는 해당없음: …` — 장 하나의 판정을 한 번에."""
    worst = 0
    with open(src, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            rule_id, item, say = (p.strip() for p in line.split("|", 2))
            worst = max(worst, cmd_verdict(path, rule_id, None if item == "*" else item, say, apply))
    return worst


def cmd_verdicts_batch(subject_dir, src, apply):
    """한 줄 = `chNN|규칙|항목(*)|고침: … 또는 해당없음: …` — 한 과목 여러 장의 판정을 한 번에(장마다 파일을 따로 안 만든다)."""
    worst = 0
    with open(src, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            ch, rule_id, item, say = (p.strip() for p in line.split("|", 3))
            path = os.path.join(subject_dir, ch + ".json")
            if not os.path.exists(path):
                raise SystemExit("장 파일이 없다: " + path)
            worst = max(worst, cmd_verdict(path, rule_id, None if item == "*" else item, say, apply))
    return worst


def merged_in_keys(path, folder, registry, verdicts):
    """HEAD 에는 있고 디스크에서 걷힌 같은 과목 장의 미판정 가운데 **이 장에 그 항목 id 가 들어온 것**의 (규칙, 항목).

    열린 날 2026-11-20 — 동역학 ch92 를 ch91 의 2판 탭으로 합치자(사용자 「이거 중간 모의고사 하나로만 남기고 안에 1판 2판
    탭을 2개로 만들어」) 게이트가 ch92 에 원래 있던 미판정 21건을 ch91 의 「늘어난 것」으로 셌다. 옮긴 빚은 새 빚이 아니다.
    못 보는 것: 항목이 `*`(장 전체) 인 미판정은 어느 장 몫인지 못 가르므로 넘기지 않는다 — 그건 합친 장에서 새로 판정한다.
    """
    rel = os.path.relpath(folder, ROOT).replace(os.sep, "/")
    r = subprocess.run(["git", "-c", "core.quotepath=false", "ls-tree", "--name-only", "HEAD", rel + "/"], cwd=ROOT,
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    gone = [os.path.basename(n) for n in r.stdout.split()
            if re.fullmatch(r"ch\d{2}\.json", os.path.basename(n)) and not os.path.isfile(os.path.join(folder, os.path.basename(n)))]
    if not gone:
        return set()
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    renamed = len(gone) == 1 and chapter_at_head(path) is None
    keys = set()
    for name in gone:
        head_ch = chapter_at_head(os.path.join(folder, name))
        if not head_ch:
            continue
        for rule, item, _w in open_items(head_ch, name[:-5], folder, registry, verdicts):
            # 항목은 `ch92-e03` 처럼 id 그대로이거나 `problems[ch92-e03]` 처럼 컬렉션[id] 꼴이다 — id 를 꺼내 본다
            inner = re.fullmatch(r"[\w-]+\[([^\]]+)\]", item)
            key = inner.group(1) if inner else item
            if item != "*" and ('"' + key + '"') in text:
                keys.add((rule, item))
            # 번호만 갈아 끼운 장(HEAD 에 없는 새 장 · 걷힌 장 하나)은 장 전체(`*`) 미판정도 그대로 넘긴다
            #   (2026-11-20 동역학 ch95 → ch90 — 사용자 「그리고 얘는 왜 90장이 없어?」). 장이 통째로 같은 것이라 몫을 가를 일이 없다.
            elif item == "*" and renamed:
                keys.add((rule, item))
    return keys


def verdicts_at_head(folder):
    """HEAD 의 rules-verdicts.json — 없으면 {}. gate 의 「전」은 장도 판정도 HEAD 로 잰다."""
    rel = os.path.relpath(folder, ROOT).replace(os.sep, "/")
    r = subprocess.run(["git", "-c", "core.quotepath=false", "show", "HEAD:" + rel + "/rules-verdicts.json"], cwd=ROOT,
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    return json.loads(r.stdout) if r.returncode == 0 else {}


def renumbered_before(cur, head_ch, name, folder, registry):
    """이 커밋에서 장 번호를 바꾼 장이면 HEAD 기준을 **옛 번호 장 · HEAD 판정**으로 내고 항목 id 를 새 번호로 옮긴 (규칙, 항목) 집합.

    열린 날 2026-11-22 — 유체 ch91 ↔ ch92 맞바꿈(사용자 「이거왜중간이랑 기말이랑 넘버링이 바겼지 91 92」): 같은 경로의 HEAD 는
    다른 장(옛 기말)이라 옮긴 미판정이 「늘어난 것」으로 잡혔다. 신호는 장의 `storageRenumber.map`(옛 → 새) 이고,
    HEAD 의 같은 경로 장에 같은 선언이 아직 없을 때(= 이 커밋이 번호를 바꿀 때)만 쓴다. 아니면 None.
    못 보는 것: 선언 없이 번호만 바꾼 장(그때는 종전대로 같은 경로 HEAD 와 견준다)."""
    ren = (cur.get("storageRenumber") or {}).get("map") or {}
    if not ren or (head_ch and (head_ch.get("storageRenumber") or {}).get("map") == ren):
        return None
    old = {v: k for k, v in ren.items()}.get(name)
    if not old:
        return None
    head_verdicts = verdicts_at_head(folder)
    old_ch = chapter_at_head(os.path.join(folder, old + ".json"))
    if not old_ch:
        return set()
    if (cur.get("storageRenumber") or {}).get("ids") is False:   # 문항 id 를 옛 번호 그대로 둔 장 — 항목은 안 옮긴다
        return {(rule, item) for rule, item, _w in open_items(old_ch, old, folder, registry, head_verdicts)}
    pat = re.compile(r"(?<![0-9A-Za-z])(" + "|".join(map(re.escape, ren)) + r")(?![0-9])")
    return {(rule, pat.sub(lambda m: ren[m.group(1)], item))
            for rule, item, _w in open_items(old_ch, old, folder, registry, head_verdicts)}


def cmd_gate(paths):
    registry = load_registry()
    worst = 0
    seen_folders = set()
    for path in paths:
        folder = os.path.dirname(os.path.abspath(path))
        name = _chname(path)
        verdicts = load_verdicts(folder)
        if folder not in seen_folders:
            seen_folders.add(folder)
            bad = verdicts_file_issues(verdicts)
            if bad:
                worst = 1
                print("[막음] %s — 판정 파일에 받을 수 없는 꼴 %d줄(CLI 밖에서 고친 줄)" % (os.path.relpath(verdicts_path(folder), ROOT), len(bad)))
                for ch, rid, item, why in bad[:10]:
                    print("   %s %s %s — %s" % (ch, rid, item, why))
        cur = _load(path)
        now = open_items(cur, name, folder, registry, verdicts)
        head_ch = chapter_at_head(path)
        renum = renumbered_before(cur, head_ch, name, folder, registry)
        if renum is not None:
            before_keys = renum
            before = [None] * len(renum)
        else:
            # 「전」은 HEAD 판정으로 — 작업 트리 판정으로 재면 판정을 지우거나 약화해도 전·후가 같이 늘어 통과한다(batch_5 high)
            before = open_items(head_ch, name, folder, registry, verdicts_at_head(folder)) if head_ch else []
            before_keys = None
        # (규칙, 항목) 으로 견준다 — 사유 문장(「3번 나온다」→「2번」)이 바뀐 것은 늘어난 것이 아니다
        if before_keys is None:
            before_keys = {(r, i) for r, i, _w in before}
        before_keys |= merged_in_keys(path, folder, registry, verdicts)
        before_norm = {(r, key_norm(i)) for r, i in before_keys}
        grew = [row for row in now if (row[0], row[1]) not in before_keys
                and not _key_seen(row[1], {i for r, i in before_norm if r == row[0]})]
        if grew:
            worst = 1
            print("[막음] %s — 미판정이 늘었다 %d → %d" % (os.path.relpath(path, ROOT), len(before), len(now)))
            for rule, item, why in sorted(grew)[:20]:
                print("   %s %s — %s" % (rule, item, why))
            print("   푸는 법: 고치거나 python tools/rules.py verdict … --say \"해당없음: <사유>\" --apply")
        else:
            print("[통과] %s — 미판정 %d (HEAD %d)" % (os.path.relpath(path, ROOT), len(now), len(before)))
    return worst


def main(argv=None):
    ap = argparse.ArgumentParser(description="규칙 등록부로 장을 잰다")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("status")
    p.add_argument("--only")
    p = sub.add_parser("show")
    p.add_argument("chapter")
    p.add_argument("--tier", choices=("all", "hard", "soft"), default="all")
    p = sub.add_parser("verdict")
    p.add_argument("chapter")
    p.add_argument("--rule", required=True)
    p.add_argument("--item")
    p.add_argument("--say", required=True)
    p.add_argument("--apply", action="store_true")
    p = sub.add_parser("verdicts")
    p.add_argument("chapter")
    p.add_argument("--from", dest="src", required=True)
    p.add_argument("--apply", action="store_true")
    p = sub.add_parser("gate")
    p.add_argument("chapters", nargs="+")
    p = sub.add_parser("verdicts-batch")
    p.add_argument("subject_dir")
    p.add_argument("--from", dest="src", required=True)
    p.add_argument("--apply", action="store_true")
    args = ap.parse_args(argv)
    if args.cmd == "verdicts-batch":
        return cmd_verdicts_batch(args.subject_dir, args.src, args.apply)
    if args.cmd == "verdicts":
        return cmd_verdicts_from(args.chapter, args.src, args.apply)
    if args.cmd == "status":
        return cmd_status({s.strip() for s in args.only.split(",")} if args.only else None)
    if args.cmd == "show":
        return cmd_show(args.chapter, args.tier)
    if args.cmd == "verdict":
        return cmd_verdict(args.chapter, args.rule, args.item, args.say, args.apply)
    return cmd_gate(args.chapters)


if __name__ == "__main__":
    raise SystemExit(main())
