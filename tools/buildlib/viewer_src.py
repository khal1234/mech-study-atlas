# -*- coding: utf-8 -*-
r"""뷰어 템플릿 조립 — `site/template/viewer.template.html`(껍데기) + `site/template/src/*`(조각) → 한 벌 텍스트.

재는 것: 껍데기의 `/*@include src/<파일>[#구간]*/` 줄 하나를 그 파일(또는 파일 안 `//@section <구간>` 한 구간)의
  내용으로 갈아끼운다. 조각은 쪼개기 전 템플릿의 연속한 줄 범위라서 **조립 결과 = 쪼개기 전 템플릿**(바이트 같음)이다.
  껍데기 맨 윗줄 `<!--@shell …-->` 한 줄은 설명이라 결과에 안 남는다.
왜 이 모듈 하나인가: 템플릿 본문을 글로 읽는 자(빌드·검사·테스트·훅)가 껍데기 파일을 직접 열면 조각 안의 내용을 못 본다.
  읽는 자리는 전부 `assemble()` 로만 읽는다 — 껍데기 경로를 `open` 하는 자리를 새로 만들지 않는다.
구간(`#`)을 두는 이유: 수식 함수(`esc`·`renderMath` 계열·`splitTopEquals` 계열)가 원래 스크립트 곳곳에 흩어져 있어
  코드 순서를 안 바꾸고 `math.js` 한 파일로 모으려면 한 파일이 여러 자리에 들어가야 한다. 구간 줄은 JS 주석이라
  `math.js` 를 통째로 node 에 먹여도 그대로 돈다(`checks_render_output.viewer_render_js`).
못 보는 것: 조각 파일 안의 `{{…}}` 자리표 위치(자리표는 껍데기의 첫 `<script>` 에만 둔다 — `.claude/rules/viewer.md`).
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHELL_REL = ("site", "template", "viewer.template.html")
V26_SHELL_REL = ("site", "template", "viewer_v26.template.html")

_INCLUDE_RE = re.compile(r"^/\*@include ([\w./-]+?)(?:#(\w+))?\*/\r?\n", re.M)
_SECTION_RE = re.compile(r"^//@section (\w+)\r?\n", re.M)
_SHELL_RE = re.compile(r"\A<!--@shell[^\n]*\n")


def template_dir(root=None):
    return os.path.join(root or ROOT, "site", "template")


def source_files(root=None):
    """껍데기와 조각 파일 경로 목록 — 템플릿이 바뀌었나 보는 자리(해시·mtime)가 쓴다."""
    tdir = template_dir(root)
    src = os.path.join(tdir, "src")
    files = [os.path.join(tdir, SHELL_REL[-1])]
    if os.path.isdir(src):
        files += sorted(os.path.join(src, f) for f in os.listdir(src) if os.path.isfile(os.path.join(src, f)))
    return files


def v26_source_files(root=None):
    """v2.6 정본 뷰어 껍데기(`viewer_v26.template.html`)와 조각(`src_v26/*`) 경로 목록."""
    tdir = template_dir(root)
    src = os.path.join(tdir, "src_v26")
    files = [os.path.join(tdir, V26_SHELL_REL[-1])]
    if os.path.isdir(src):
        files += sorted(os.path.join(src, f) for f in os.listdir(src) if os.path.isfile(os.path.join(src, f)))
    return files


def assemble_v26(root=None, keep_eol=False):
    """v2.6 정본 뷰어 템플릿 조립 텍스트(`viewer_v26.template.html` + `src_v26/*` + 공유 `widgets.js`)."""
    shell_path = os.path.join(root or ROOT, *V26_SHELL_REL)
    return assemble(root=root, path=shell_path, keep_eol=keep_eol)


def _read(path):
    with open(path, encoding="utf-8", newline="") as fh:
        return fh.read()


def _section(text, name, path):
    marks = list(_SECTION_RE.finditer(text))
    for i, m in enumerate(marks):
        if m.group(1) == name:
            end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
            return text[m.end():end]
    raise ValueError(path + ": 구간 " + name + " 이 없다")


def assemble(root=None, path=None, keep_eol=False):
    """조립한 뷰어 템플릿 텍스트. `path` 는 껍데기 경로(없으면 `root`/site/template/viewer.template.html).

    기본은 `open(..., encoding='utf-8').read()` 와 같이 줄바꿈을 `\n` 으로 통일해 돌려준다(예전 읽기와 같은 값 —
    해시·판본이 안 바뀐다). `keep_eol=True` 는 파일 바이트의 줄바꿈 그대로(바이트 동일 검증용).
    """
    shell_path = path or os.path.join(root or ROOT, *SHELL_REL)
    base = os.path.dirname(shell_path)
    shell = _SHELL_RE.sub("", _read(shell_path), count=1)

    def sub(m):
        rel, name = m.group(1), m.group(2)
        frag = os.path.join(base, *rel.split("/"))
        if not os.path.isfile(frag):
            raise ValueError(shell_path + ": include 대상이 없다 — " + rel)
        text = _read(frag)
        return _section(text, name, frag) if name else text

    out = _INCLUDE_RE.sub(sub, shell)
    return out if keep_eol else out.replace("\r\n", "\n")
