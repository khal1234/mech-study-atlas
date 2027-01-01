"""Content and SVG quality checks backed by edition- and content-hash-scoped baselines."""
from pathlib import Path
from functools import lru_cache
import hashlib
import json
import os
import re
import subprocess
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
DENSITY_JSON = Path(__file__).resolve().with_name('detail_density_baseline.json')
POLICY = 'detailContent.2026-12-21.v1'
_cache = {}


def digest(x):
    return hashlib.sha256(x if isinstance(x, bytes) else x.encode('utf-8')).hexdigest()


def _density_data():
    stamp = (DENSITY_JSON.stat().st_mtime_ns, DENSITY_JSON.stat().st_size)
    if stamp not in _cache:
        _cache.clear()
        _cache[stamp] = json.loads(DENSITY_JSON.read_text(encoding='utf-8'))
    return _cache[stamp]


def source_key(ch_path):
    if not ch_path:
        return ''
    f = Path(ch_path).resolve()
    if not f.is_relative_to(ROOT):
        return ''
    if os.environ.get('BUILD_EDITION') == '복습판' and f.parent.name != '복습판':
        ed = f.parent / '복습판' / f.name
        if ed.is_file():
            f = ed
    return f.relative_to(ROOT).as_posix()


def unchanged(rel, section, text, policy=None):
    if not rel or not section:
        return False
    data = _density_data()
    deferred = data.get('deferred') or {}
    key = rel + '::' + section
    entry = deferred.get(key)
    if not entry:
        return False
    pol = policy or data.get('policy') or POLICY
    return entry == digest(pol + '\0' + key + '\0detailContent\0' + text)


def prose(s):
    s = re.sub(r'\\\(.*?\\\)|\\\[.*?\\\]|\$\$.*?\$\$', ' ', s, flags=re.S)
    return re.sub(r'(?m)^\s*:::detail[^\n]*|[|*#>\-\x60_\s]', '', s)


def row_walls(content):
    """A single dense item or an uninterrupted series. Blank separators do not reset adjacent lists."""
    run = 0
    for block in re.split(r'\n\s*\n', content):
        if not block.strip():
            continue
        if block.startswith(':::detail'):
            block = block.partition('\n')[2]
        for line in block.splitlines():
            if not re.match(r'^\s*(?:\||[-*]\s+|\d+[.)]\s+)', line):
                run = 0
                continue
            size = len(prose(line))
            run += size
            if size > 220 or run > 660:
                return True
    return False


def inline_walls(content):
    """Join adjacent folds. Count prose inside tables and list items, excluding formula markup."""
    run = 0
    for block in re.split(r'\n\s*\n', content):
        if not block.strip():
            continue
        if not block.strip().startswith(':::detail'):
            if re.match(r'^\s*:::|^\s*\*\*\d+\.', block):
                run = 0
            continue
        plain = prose(block)
        run += len(plain)
        if len(plain) > 220 or run > 660:
            return True
    return False


def possible_tex_damage(node, path=''):
    """Diagnostic only. Ordinary membership and code samples are not integrals."""
    if isinstance(node, list):
        for n, x in enumerate(node):
            yield from possible_tex_damage(x, path + '/' + str(n))
    elif isinstance(node, dict):
        for name, x in node.items():
            if name not in ('image', 'svg'):
                yield from possible_tex_damage(x, path + '/' + name)
    elif isinstance(node, str) and '∈' in node:
        for m in re.finditer(r'∈(?:fty(?![A-Za-z])|t_\{[^{}]{1,24}\}\^\{[^{}]{1,24}\})', node):
            if m[0] == '∈fty':
                if not re.search(r'(?:^|\\\(|\\\[|[=<>+\-]|\\approx|\\to)\s*$', node[:m.start()]):
                    continue
            else:
                tail = re.split(r'\\[)\]]|\n', node[m.end():m.end() + 180])[0]
                if not re.search(r'(?<![a-zA-Z])d(?:\\[a-zA-Z]+|[a-zA-Z])\b', tail):
                    continue
            yield (path, m.start(), m[0])


def normal(s):
    return re.sub(r'\s+', '', s)


def exact_echo(q):
    answer = q.get('answer')
    lines = q.get('solutionOutline')
    if not isinstance(answer, str) or not normal(answer) or not isinstance(lines, list) or not lines:
        return False
    text = []
    for x in lines:
        if isinstance(x, str):
            text.append(x)
        elif isinstance(x, dict) and set(x) <= {'text', 'equations'} and not x.get('equations'):
            text.append(str(x.get('text', '')))
        else:
            return False
    return normal(''.join(text)) == normal(answer)


def svg_key(s):
    return digest(re.sub(r'\sdata-alt=(?:"[^"]*"|\'[^\']*\')', '', s, count=1))


def diagrams(node, section=''):
    if isinstance(node, list):
        for v in node:
            yield from diagrams(v, section)
    elif isinstance(node, dict):
        if 'heading' in node and node.get('id'):
            section = node['id']
        if isinstance(node.get('svg'), str) and node['svg'].lstrip().startswith('<svg'):
            yield section, node.get('id', ''), node['svg']
        for key, v in node.items():
            if key != 'reviewPrerequisites':
                yield from diagrams(v, section)


def centered_dimensions(svg):
    """Comparable only for interior, centered labels on an unrotated horizontal shaft."""
    if 'text-anchor' not in svg:
        return {}
    try:
        tree = ET.fromstring(svg)
    except ET.ParseError:
        return {}
    result = {}
    for group in tree.iter():
        if group.get('transform'):
            continue
        lines = [e for e in group if e.tag.endswith('}line') and not e.get('transform') and e.get('y1') == e.get('y2')]
        if not lines:
            continue
        for text in group:
            if not text.tag.endswith('}text') or not text.text or len(text.text) > 3 or text.get('transform') or text.get('text-anchor') != 'middle':
                continue
            try:
                x, y, fs = (float(text.get(k)) for k in ['x', 'y', 'font-size'])
                if fs <= 0:
                    continue
                for ln in lines:
                    a, b, h = (float(ln.get(k)) for k in ['x1', 'x2', 'y1'])
                    if abs(x - (a + b) / 2) > .08 * fs or abs(b - a) < 4 * fs or h <= y:
                        continue
                    result[f'{text.text}:{a}:{b}:{h}'] = (h - y) / fs
            except (TypeError, ValueError):
                continue
    return result


def declared_math_issues(svg, *, existing=False):
    from .radical import automatic, valid_operand, spans_ok
    if 'data-math-parts' not in svg and ('√' not in svg or existing):
        return []
    try:
        for t in ET.fromstring(svg).iter():
            kind = t.tag.split('}')[-1]
            if kind.lower() in ('script', 'foreignobject') or any(
                    a.split('}')[-1].lower().startswith('on') for a in t.attrib):
                raise ValueError()
            if 'data-math-parts' not in t.attrib:
                if kind == 'text' and not existing:
                    label = ''.join(t.itertext())
                    if '√' in label and (not automatic(label) or not spans_ok(t)):
                        return ['근호 범위·단위 확인 필요 · data-math-parts']
                continue
            if not spans_ok(t):
                raise ValueError()
            raw = t.get('data-math-parts')
            if len(raw) > 2048 or kind != 'text' or not (t.get('aria-label') or '').strip():
                raise ValueError()
            parts = json.loads(raw)
            if not isinstance(parts, list) or not 1 <= len(parts) <= 48:
                raise ValueError()
            result = ''
            count = 0
            for p in parts:
                if isinstance(p, str) and not re.search(r'[√\\<>\x00-\x1f]', p):
                    result += p
                    continue
                if not isinstance(p, list) or len(p) != 2 or not all(isinstance(e, str) for e in p):
                    raise ValueError()
                text, arg = p
                if not valid_operand(text, arg):
                    raise ValueError()
                count += 1
                result += text
            if not count or result != ''.join(t.itertext()):
                raise ValueError()
    except (ValueError, TypeError, ET.ParseError, RecursionError):
        return ['명시적 근호 범위·대체 문자·읽기 이름 확인 필요']
    return []


@lru_cache(maxsize=512)
def _head_figure_keys(rel):
    """Return {(section, fig_id, svg_key)} from HEAD for unchanged-SVG grandfathering."""
    if not rel or not rel.startswith('data/'):
        return None
    try:
        r = subprocess.run(
            ['git', '-C', str(ROOT), 'show', 'HEAD:' + rel],
            capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=10,
        )
        if r.returncode != 0 or not r.stdout:
            return None
        doc = json.loads(r.stdout)
        return {(sec, fid, svg_key(svg)) for sec, fid, svg in diagrams(doc)}
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def _is_v26(ch):
    return str((ch or {}).get('schemaVersion') or '').strip() == '2.6'


def audit_holds(ch, rel):
    if _is_v26(ch):
        return []
    out = []
    for section in (ch.get('theory') or {}).get('sections', []):
        for field in ('content', 'detailContent'):
            if row_walls(str(section.get(field, '') or '')):
                out.append(f"{rel}/{section['id']}/{field} 표·목록 장문")
    return out


def blank_issues(ch, rel):
    for item in ch.get('practice') or []:
        ids = [b.get('id') for b in item.get('blanks') or []]
        used = set(re.findall(r'___(BLANK_\d+)___', item.get('solutionTemplate') or ''))
        if not all(isinstance(k, str) for k in ids) or len(set(ids)) != len(ids) or set(ids) != used:
            yield f"{rel}/{item.get('id')} 빈칸 정의 중복 또는 풀이 표기 불일치"
    worked_items = list(ch.get('workedExamples') or [])
    for sec in (ch.get('theory') or {}).get('sections', []) or []:
        if not isinstance(sec, dict):
            continue
        worked_items.extend(sec.get('workedExamples') or [])
        if isinstance(sec.get('workedExample'), dict):
            worked_items.append(sec['workedExample'])
    for item in worked_items:
        if not isinstance(item, dict) or not item.get('blanks'):
            continue
        ids = [b.get('id') for b in item.get('blanks') or [] if isinstance(b, dict)]
        tpl = item.get('solutionTemplate') or '\n'.join(
            str(st.get('expr') or st.get('latex') or st.get('text') or '')
            for st in (item.get('steps') or []) if isinstance(st, dict)
        )
        used = set(re.findall(r'___(BLANK_\d+)___', tpl))
        if not all(isinstance(k, str) for k in ids) or len(set(ids)) != len(ids) or set(ids) != used:
            yield f"{rel}/{item.get('id')} workedExamples 빈칸 정의 중복 또는 풀이 표기 불일치"


def issues(ch, rel, *, raw=False):
    from .checks_content import iter_section_checks, iter_section_prose_blocks
    errors = list(blank_issues(ch, rel))
    original = json.loads((ROOT / rel).read_bytes()) if not raw and rel and (ROOT / rel).is_file() else ch
    head_figs = _head_figure_keys(rel) if rel else None
    for sec, fid, svg in diagrams(original):
        fp = svg_key(svg)
        existing = head_figs is not None and (sec, fid, fp) in head_figs
        errors.extend(f'{rel}/{fid} {e}' for e in declared_math_issues(svg, existing=existing))
    if not _is_v26(original):
        for sec in (original.get('theory') or {}).get('sections', []):
            if inline_walls(str(sec.get('content', ''))):
                errors.append(f"{rel}/{sec.get('id')}: 인라인 장문 · 펼친 화면 검토 필요")
    else:
        for sec in (original.get('theory') or {}).get('sections', []):
            for sub, txt in iter_section_prose_blocks(sec, original):
                if ':::detail' in txt and inline_walls(txt):
                    errors.append(f"{rel}/{sec.get('id')}/{sub}: 인라인 장문 · 펼친 화면 검토 필요")
    for sec in (original.get('theory') or {}).get('sections', []):
        for ck in iter_section_checks(sec):
            if exact_echo(ck):
                errors.append(f"{rel}/{sec.get('id')}/{ck.get('id')}: 답과 풀이 완전 복제")
    for group in ('practice', 'problems'):
        for q in original.get(group) or []:
            if exact_echo(q):
                errors.append(f"{rel}/{q.get('id')}: 답과 풀이 완전 복제")
    return errors
