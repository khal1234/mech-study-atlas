#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""공개 클린룸 미러 오프라인 무결성·저작권·개인정보·스키마 검증기."""
from __future__ import annotations

import json
import os
import py_compile
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

FORBIDDEN_PATH_PARTS = ("교재풀이", "private", ".review-snapshot", ".textbook-fingerprint")
FORBIDDEN_SUFFIXES = (".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf", ".docx", ".pptx")
FORBIDDEN_FILENAMES = ("moran.json", "middleware.js", "SUBJECT.md")

DATA_BRAND_RE = re.compile(
    r"(?i)(?:\b(?:gere|goodno|hibbeler|cengel|çengel|moran|shapiro|callister|rethwisch|"
    r"kalpakjian|shigley|budynas|nisbett|incropera|dewitt|bergman|kreyszig|"
    r"zill|munson|okiishi|chapra|canale|rizzoni|figliola|beasley|nise|groover|"
    r"montgomery|stewart|logan|alpaydin|dowling|alciatore|histand|mcgraw[\-\s]?hill|"
    r"wiley|cengage|elsevier|springer|chegg|slader|meriam|kraige)\b"
    r"|히블러|센겔|칼리스터|칼팍지안|시글리|인크로페라|크라이직|먼슨|차프라|"
    r"리조니|피글리올라|그루버|몽고메리|다울링|맥그로힐|와일리|센게이지|엘스비어|스프링거|"
    r"\uacbd\ubd81\ub300|MECH0\d{3}|CLTR0\d{3}|\uae40\uc6a9\uc12d|prj_stkMQMSov|team_f7J0d8|s-bbff097f)"
)

FORBIDDEN_JSON_KEYS = {
    "presolvedTextbook",
    "sourceRef",
    "baseTextbook",
    "supplementTextbook",
    "textbookProblems",
    "sourcePages",
    "supplementNotes",
    "basis",
}


def walk_forbidden_keys(node, hits: list[str], path: str = "") -> None:
    if isinstance(node, dict):
        for k, v in node.items():
            if k in FORBIDDEN_JSON_KEYS:
                hits.append(f"{path}.{k}")
            else:
                walk_forbidden_keys(v, hits, f"{path}.{k}")
    elif isinstance(node, list):
        for i, item in enumerate(node):
            walk_forbidden_keys(item, hits, f"{path}[{i}]")


def main() -> int:
    issues: list[str] = []
    skip_dirs = {".git", "__pycache__", "node_modules", "dist", "dist-public", "_build"}

    # 1. File-level forbidden path/binary checks
    all_files = []
    for dp, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in skip_dirs]
        for fn in files:
            p = Path(dp) / fn
            rel = p.relative_to(ROOT).as_posix()
            all_files.append((p, rel))
            parts = rel.split("/")
            if any(fp in parts for fp in FORBIDDEN_PATH_PARTS):
                issues.append(f"forbidden path: {rel}")
            if fn in FORBIDDEN_FILENAMES or fn.startswith("sol-ch") or fn.startswith("verify_") and fn.endswith("_answer.py"):
                issues.append(f"forbidden filename: {rel}")
            if p.suffix.lower() in FORBIDDEN_SUFFIXES:
                issues.append(f"forbidden binary/raster asset: {rel}")

    # 2. Required license files & accurate third-party distinction notice
    for req in (
        "LICENSE",
        "LICENSES.txt",
        "site/LICENSES.txt",
        "site/fonts/OFL-Pretendard.txt",
        "site/fonts/OFL-NanumMyeongjo.txt",
        "site/template/katex-LICENSE.txt",
    ):
        if not (ROOT / req).is_file():
            issues.append(f"missing required license file: {req}")
    for lic_rel in ("LICENSES.txt", "site/LICENSES.txt"):
        lp = ROOT / lic_rel
        if lp.is_file():
            ltxt = lp.read_text(encoding="utf-8", errors="replace")
            if "권리관계가 확인되지 않은" not in ltxt or "## 1. " not in ltxt:
                issues.append(f"{lic_rel} missing open-public third-party distinction notice")

    # 3. Data & template clean-room JSON/brand check
    json_checked = 0
    for p, rel in all_files:
        if rel.startswith("data/") and p.suffix == ".json":
            txt = p.read_text(encoding="utf-8")
            try:
                obj = json.loads(txt)
            except Exception as exc:
                issues.append(f"invalid JSON {rel}: {exc}")
                continue
            json_checked += 1
            key_hits: list[str] = []
            walk_forbidden_keys(obj, key_hits)
            if key_hits:
                issues.append(f"forbidden metadata keys in {rel}: {key_hits[:4]}")
            m = DATA_BRAND_RE.search(txt)
            if m:
                issues.append(f"brand/private hit in {rel}: {m.group(0)}")
        elif rel.startswith("site/template/") and p.suffix in (".html", ".js", ".css"):
            txt = p.read_text(encoding="utf-8")
            m = DATA_BRAND_RE.search(txt)
            if m:
                issues.append(f"brand/private hit in {rel}: {m.group(0)}")

    # 4. Python syntax compilation check
    py_checked = 0
    for p, rel in all_files:
        if p.suffix == ".py":
            try:
                py_compile.compile(str(p), doraise=True)
                py_checked += 1
            except py_compile.PyCompileError as exc:
                issues.append(f"py_compile failed {rel}: {exc}")

    # 5. Private/PII scan via scan_private.py (uses private_allow.txt for documented public URLs / academic names)
    import scan_private
    priv_hits = scan_private.scan(ROOT)
    for hp, ln, rule, _fix, samp in priv_hits:
        issues.append(f"scan_private {hp.relative_to(ROOT).as_posix()}:{ln} [{rule}] {samp}")

    print(
        f"[verify_cleanroom] files={len(all_files)} · data_json={json_checked} · "
        f"py_compiled={py_checked} · issues={len(issues)}"
    )
    for iss in issues[:30]:
        print("  [FAIL]", iss)
    return 1 if issues else 0


if __name__ == "__main__":
    raise SystemExit(main())
