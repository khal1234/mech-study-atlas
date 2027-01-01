"""Single canonical root reading order (`site/<과목>/chNN.html`), unified SR, and `종강판/` redirect stubs."""
import html
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path
from urllib.parse import quote, unquote, urljoin

ROOT = Path(__file__).resolve().parents[2]
MARK = '<meta name="semester-home" content="1">'
CONFIG = ROOT / 'data' / '학기말-통합.json'
TEMPLATE = ROOT / 'site' / 'template' / 'semester.template.html'
START = '<!--edition-pair:start-->'
END = '<!--edition-pair:end-->'
SEQ_START = '<!--sequence-nav:start-->'
SEQ_END = '<!--sequence-nav:end-->'
RESUME_START = '<!--seq-resume:start-->'
RESUME_END = '<!--seq-resume:end-->'
EXAM_ARCHIVE_START = '<!--exam-archive:start-->'
EXAM_ARCHIVE_END = '<!--exam-archive:end-->'

_LEGACY_PAIR_RE = re.compile(re.escape(START) + r'.*?' + re.escape(END), re.S)
_SEQ_NAV_RE = re.compile(re.escape(SEQ_START) + r'.*?' + re.escape(SEQ_END), re.S)
_RESUME_RE = re.compile(re.escape(RESUME_START) + r'.*?' + re.escape(RESUME_END), re.S)
_EXAM_ARCHIVE_RE = re.compile(re.escape(EXAM_ARCHIVE_START) + r'.*?' + re.escape(EXAM_ARCHIVE_END), re.S)
_PROGRESS_PREFIX_RE = re.compile(r'<script>\s*window\.JEONGRI_PROGRESS_PREFIX\s*=[^<]*</script>')
_REVIEW_LINK_EDITIONS_RE = re.compile(r'<script id="review-link-editions">[^\r\n]*?</script>\n?')

# 1-time lossless migration from retired dual-edition `jeongri:review:*` keys to unified root keys.
MIGRATE_SCRIPT = (
    '<script id="singleRootMigrate">(function(){try{'
    'var rs=localStorage.getItem("jeongri:review:sr:v1");'
    'if(rs!==null){var cs=localStorage.getItem("jeongri:sr:v1");'
    'if(cs===null){localStorage.setItem("jeongri:sr:v1",rs);}'
    'else{var a=JSON.parse(cs)||{},b=JSON.parse(rs)||{};'
    'if(b&&b.items&&typeof b.items==="object"){if(!a.items||typeof a.items!=="object")a.items={};'
    'var chg=false;Object.keys(b.items).forEach(function(k){'
    'if(!Object.prototype.hasOwnProperty.call(a.items,k)){a.items[k]=b.items[k];chg=true;}});'
    'if(chg)localStorage.setItem("jeongri:sr:v1",JSON.stringify(a));}}}'
    '["v1","v2"].forEach(function(sfx){var rp=localStorage.getItem("jeongri:review:progress:"+sfx);'
    'if(rp===null)return;var dk="jeongri:progress:"+sfx,cp=localStorage.getItem(dk);'
    'if(cp===null){localStorage.setItem(dk,rp);return;}'
    'var a=JSON.parse(cp)||{},b=JSON.parse(rp)||{},chg=false;'
    'Object.keys(b).forEach(function(sub){var val=b[sub];if(!a[sub]){a[sub]=val;chg=true;}'
    'else if(val&&typeof val==="object"){if(val.done&&typeof val.done==="object"){'
    'if(!a[sub].done||typeof a[sub].done!=="object")a[sub].done={};'
    'Object.keys(val.done).forEach(function(k){'
    'if(!Object.prototype.hasOwnProperty.call(a[sub].done,k)){a[sub].done[k]=val.done[k];chg=true;}});}'
    'if(val.last&&!a[sub].last){a[sub].last=val.last;chg=true;}}});'
    'if(chg)localStorage.setItem(dk,JSON.stringify(a));});'
    'for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);'
    'if(k&&k.indexOf("jeongri:sequence:")===0){var v=localStorage.getItem(k);'
    'if(v&&v.indexOf("종강판/")===0)localStorage.setItem(k,v.slice(4));}}'
    '}catch(e){}})();</script>'
)


def read(path):
    return path.read_text(encoding='utf8')


def write_atomic(path, text):
    if path.exists() and read(path) == text:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile('w', encoding='utf8', newline='\n', dir=path.parent, delete=False) as f:
        f.write(text)
    os.replace(f.name, path)


def strip_legacy_chrome(t):
    t = _LEGACY_PAIR_RE.sub('', t)
    t = _PROGRESS_PREFIX_RE.sub('', t)
    t = _REVIEW_LINK_EDITIONS_RE.sub('', t)
    return t


def redirect_stub(target_url, title, *, strip_summary=True):
    """Lightweight redirect stub preserving query/hash (stripping forced `#summary`) and migrating storage."""
    hash_expr = "(location.hash==='#summary'?'':location.hash)" if strip_summary else "location.hash"
    return (
        '<!doctype html><meta charset="utf-8"><title>' + html.escape(title) + '</title>'
        + '<p>단일 정본 주소로 이동합니다: <a href="' + html.escape(target_url, quote=True) + '">'
        + html.escape(title) + '</a></p>'
        + MIGRATE_SCRIPT
        + '<script>location.replace(' + json.dumps(target_url) + '+location.search+' + hash_expr + ');</script>'
    )


def shared_resource_stub(other, dest):
    """공통 자료로 이동하되, 상태량표의 물질·표 선택만 한 번씩 전달한다."""
    url = quote(Path(os.path.relpath(other, dest.parent)).as_posix())
    target = json.dumps(url)
    script = ''
    if other.name == 'tables.html':
        # 대상 경로는 빌드 시 확정한다. URL·다른 쿼리는 복사하지 않는다.
        # 첫 값을 읽는 규칙은 표 뷰어의 resolveTableRequest와 같다.
        script = r"""
var selected=new URLSearchParams(), requested=new URLSearchParams(location.search);
['substance','table'].forEach(function(key){
  var value=requested.get(key);
  if(value && /^[\p{L}\p{N} _().+-]+$/u.test(value)) selected.set(key,value);
});
var query=selected.toString();
"""
        target += "+(query?'?'+query:'')"
    return ('<!doctype html><meta charset="utf-8"><title>공통 자료</title><a href="'
            + url + '">공통 자료</a><script>' + script + 'location.replace(' + target + '+location.hash)</script>')


def chapters(root):
    return {f.relative_to(root): f for f in root.glob('*/ch*.html') if f.stem[2:].isdigit()}


def sources():
    files = {Path(f.parent.parent.name) / (f.stem + '.html'): f
             for f in (ROOT / 'data').glob('*/복습판/ch*.json') if f.stem[2:].isdigit()}
    for row in load(CONFIG).get('supplements', []):
        key = Path(row['subject']) / f"ch{row['n']:02}.html"
        files.setdefault(key, ROOT / 'data' / key.with_suffix('.json'))
    return files


def decode(t):
    return json.JSONDecoder().raw_decode(t.partition('var CH = ')[2])[0]


def is_v26_html(t):
    try:
        return str(decode(t).get('schemaVersion') or '').strip() == '2.6'
    except Exception:
        return False


def project_pictures(v):
    from fix_figure_text_scale import plan_svg_cap
    from fix_figure_vertical_balance import plan_line
    from buildlib.checks_svg import figure_text_max_hits
    if isinstance(v, list):
        return [project_pictures(x) for x in v]
    if isinstance(v, dict):
        return {k: project_pictures(x) for k, x in v.items()}
    if isinstance(v, str) and v.lstrip().startswith('<svg') and figure_text_max_hits('figure', v):
        return plan_line(plan_svg_cap(v)[0], margin=6.5)[0]
    return v


def load(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))


def term(value):
    if not re.fullmatch(r'[1-9]\d*-[12]', value):
        raise ValueError('학기 형식 오류 ' + value)
    return tuple(map(int, value.split('-')))


def chapter_key(subject, n):
    return Path(subject) / f'ch{n:02}.html'


def chapters_for(idx):
    # Same display order as build_site.ordered_chapters, including explicit week order.
    entries = sorted(enumerate(idx['chapters']), key=lambda it: it[1].get('order', it[0]))
    return [r['chapterNumber'] for _, r in entries
            if 0 < r['chapterNumber'] < 90 and r['status'] != 'todo'
            and r['file'] not in idx.get('excludedChapters', {})]


def sequences(primary, reviews, decode, cfg=None, *, excluded=()):
    cfg = cfg or load(CONFIG)
    last = term(cfg['closedThrough'])
    current = term(load(ROOT / 'data' / '학기.json')['current'])
    indices = {f.parent.name: load(f) for f in sorted((ROOT / 'data').glob('*/index.json'))}
    for subject in excluded:
        indices.pop(subject, None)
    semesters = {s: term(idx['semester']) for s, idx in indices.items()}
    past = {s for s in indices if semesters[s] <= last}
    routes, lookup, books, pages = {}, {}, {}, []
    options = {(r['subject'], r['n']): r for r in cfg.get('supplements', [])}
    separate = {(r['subject'], n) for r in cfg.get('separate', []) for n in r['numbers']}
    tracks = {s: t for t in cfg['tracks'] for s in t['parts']}
    if len(tracks) != sum(len(t['parts']) for t in cfg['tracks']) or tracks.keys() - indices.keys() - set(excluded):
        raise ValueError('과목 중복 또는 알 수 없는 과목')
    for s, n in separate:
        if s in excluded:
            continue
        if f'ch{n:02}.json' not in indices[s].get('excludedChapters', {}):
            raise ValueError(f'별도 과목 기준 확인 {s} {n}')

    def order(s, track, closed):
        numbers = chapters_for(indices[s])
        if not closed:
            return numbers
        if s in track.get('reviewOnly', []):
            lo, hi = track['reviewRange'][s]
            numbers = list(range(lo, hi + 1))
            if sorted(int(k.stem[2:]) for k in reviews if k.parent.name == s) != numbers:
                raise ValueError('교재 전환 범위 불일치 ' + s)
        for (subject, n), r in options.items():
            if subject == s:
                if n in numbers or r['after'] not in numbers:
                    raise ValueError(f'보충 위치 확인 {s} {n}')
                numbers.insert(numbers.index(r['after']) + 1, n)
        return numbers

    def entry(s, n, closed, track):
        k = chapter_key(s, n)
        ed = closed and k in reviews
        if k not in primary and not ed:
            raise ValueError('학습 본문 없음 ' + str(k))
        if (s, n) in options and not ed:
            raise ValueError('보충 본문 없음 ' + str(k))
        title = reviews[k] if ed else decode(primary[k].read_text(encoding='utf8'))['chapterTitle']
        open_pub = os.environ.get('OPEN_PUBLIC', '').strip() == '1'
        if ed and not open_pub:
            book = track.get('reviewBook', {}).get(s, track.get('book'))
            if book:
                books[k] = book
        label = track.get('labels', {}).get(s, '')
        ref = '' if open_pub else track.get('references', {}).get(s, {}).get(str(n), '')
        text = '' if indices[s].get('sidebarHideChapterNumbers') else (label + ' ' + str(n) + '장').strip()
        return dict(subject=s, n=n, name=title, url=k.as_posix(),
                    label=label, text=text, ref=ref, review=ed,
                    hint=options.get((s, n), {}).get('why', ''))

    def add(track, parts, group, special=None):
        if not parts:
            return
        rows = []
        summaries = []
        for s in parts:
            sk = chapter_key(s, 90)
            if sk in primary:
                slbl = (track.get('labels', {}).get(s, '') or (s if len(parts) > 1 else '')).strip()
                summaries.append(dict(subject=s, url=sk.as_posix(),
                                      label=(slbl + ' 2축 총정리').strip()))
        open_pub = os.environ.get('OPEN_PUBLIC', '').strip() == '1'
        raw_note = track.get('note', '')
        if open_pub and 'Cengel' in raw_note:
            raw_note = '기초 8장 다음은 응용 7장 엑서지입니다. 강의 순서에 따라 기초 열역학과 응용 열역학 단원을 이어서 배치했습니다.'
        card = dict(title=track['title'], group=group, parts=parts, rows=rows,
                    summaries=summaries,
                    note=raw_note, book='' if open_pub else track.get('book', ''),
                    archive={} if open_pub else track.get('archive', {}), prep=[])
        closed = group in ('지난 학기', '별도 자료')
        for s in parts:
            track_cfg = tracks.get(s, track)
            for n in special or order(s, track, closed):
                if not special and n in track_cfg.get('merge', []):
                    prior = next((lookup[prev, n] for prev in track_cfg.get('parts', []) if prev != s and (prev, n) in lookup), None)
                    if prior and all(a is not prior for a in rows):
                        if 'replaces' in prior:
                            raise ValueError('중복 병합 구분 필요 ' + str(n))
                        prior['replaces'] = chapter_key(s, n).as_posix()
                        lookup[s, n] = prior
                        continue
                row = entry(s, n, closed, track_cfg if special else track)
                if (s, n) in lookup:
                    raise ValueError(f'중복 본문 {s} {n}')
                lookup[s, n] = row
                if n in track.get('merge', []):
                    earlier = next((a for a in rows if a['n'] == n), None)
                    if earlier:
                        if 'replaces' in earlier:
                            raise ValueError('중복 병합 구분 필요 ' + str(n))
                        rows.remove(earlier)
                        row['replaces'] = chapter_key(earlier['subject'], earlier['n']).as_posix()
                        lookup[earlier['subject'], n] = row
                rows.append(row)
        if not rows or any(c['title'] == card['title'] for c in pages):
            raise ValueError('빈 과목 또는 중복 이름 ' + track['title'])
        pages.append(card)

    for track in cfg['tracks']:
        add(track, [s for s in track['parts'] if s in past], '지난 학기')
    for s in sorted(indices.keys() - (past & tracks.keys()), key=lambda s: (semesters[s], s)):
        sem = semesters[s]
        group = '지난 학기' if s in past else '이번 학기' if sem == current else f'{sem[0]}-{sem[1]} 선행'
        add({'title': s}, [s], group)
    for part in cfg.get('separate', []):
        if part['subject'] not in excluded:
            add(part, [part['subject']], '별도 자료', part['numbers'])

    for card in pages:
        if card['group'] not in ('지난 학기', '별도 자료'):
            for s in card['parts']:
                for name, n, why in cfg['prerequisites'].get(s, []):
                    if name in excluded:
                        continue
                    src = lookup.get((name, n))
                    if not src or name not in past or (name, n) in separate:
                        raise ValueError(f'선수 단원 없음 {name} {n}')
                    card['prep'].append(dict(subject=tracks.get(name, {}).get('title', name),
                                             text=src['text'] or src['name'].split(' – ')[0],
                                             n=n, why=why, url=src['url']))
        for i, row in enumerate(card['rows']):
            routes[row['url']] = (card, i)
    for k in reviews:
        if k.parent.name in past and k.as_posix() not in routes:
            raise ValueError('미분류 복습 자료 ' + str(k))
    return pages, routes, books


V26_HOME_TOKENS = ('radius', 'shadow', 'fs-micro', 'fs-small', 'fs-body', 'fs-head', 'fs-cover-title',
                   'ink-muted', 'accent', 'accent-soft')


def v26_tokens():
    """통합 목차가 장 화면(v2.6)과 같은 팔레트·자를 쓰도록 v26.css 밝은/어두운 :root 값을 옮긴다.

    무엇을 재나: v26.css 첫 `:root` 및 `:root[data-theme="dark"]` 블록의 --bg 와 V26_HOME_TOKENS.
    문턱과 근거: 값이 하나라도 없으면 빌드를 멈춘다 — 조용히 빠지면 목차만 옛 모양으로 돌아간다.
    --bg 는 study_theme 이 body 에서 --paper 로 덮어쓰므로 --page-bg 로 이름을 바꿔 html/body 에 건다.
    """
    from buildlib import study_theme
    raw_css = re.sub(r'/\*.*?\*/', '', study_theme.STYLE_V26.read_text(encoding='utf8'), flags=re.S)
    light_body = study_theme._extract_palette_block(raw_css, dark=False)
    dark_body = study_theme._extract_palette_block(raw_css, dark=True)
    values = dict(re.findall(r'--([\w-]+)\s*:\s*([^;]+);', light_body))
    dvals = dict(re.findall(r'--([\w-]+)\s*:\s*([^;]+);', dark_body))
    missing = [k for k in ('bg',) + V26_HOME_TOKENS if k not in values]
    if missing:
        raise ValueError('v26 토큰 누락: ' + ', '.join(missing))
    light_css = (':root{--page-bg:' + values['bg'].strip() + ';'
                 + ''.join('--%s:%s;' % (k, values[k].strip()) for k in V26_HOME_TOKENS) + '}')
    dark_keys = [k for k in ('ink-muted', 'accent', 'accent-soft', 'shadow') if k in dvals]
    dark_bg = dvals.get('bg', '#111519').strip()
    dark_css = ('html:root[data-study-theme="dark"],html:root[data-theme="dark"]:not([data-study-theme="light"]){--page-bg:' + dark_bg + ';'
                + ''.join('--%s:%s;' % (k, dvals[k].strip()) for k in dark_keys) + '}')
    return light_css + '\n' + dark_css


def public_cards(pages, semesters):
    """통합·중복 해소가 끝난 행만 학기별로 보여 주고 기존 이어보기 키를 보존한다."""
    cards = []
    for page in pages:
        if page['group'] == '별도 자료':
            cards.append(page)
            continue
        for subject in page['parts']:
            rows = [r for r in page['rows'] if r['subject'] == subject]
            if not rows:
                continue
            summaries = [dict(s, label='총정리') for s in page['summaries'] if s['subject'] == subject]
            cards.append(dict(page, title=subject, series=page['title'], parts=[subject],
                              group=semesters[subject], rows=rows, summaries=summaries))
    return sorted(cards, key=lambda c: term(c['group']) if c['group'] != '별도 자료' else (float('inf'), 0))


def home(pages, nested=False):
    from .viewer_src import assemble
    open_pub = os.environ.get('OPEN_PUBLIC', '').strip() == '1'
    if open_pub:
        pages = public_cards(pages, {s: load(ROOT / 'data' / s / 'index.json')['semester']
                                     for c in pages for s in c['parts']})
    return (assemble(path=str(TEMPLATE))
            .replace('{{PUBLIC_CLASS}}', ' class="jr-open-public"' if open_pub else '')
            .replace('{{V26_TOKENS}}', v26_tokens())
            .replace('{{ROOT}}', '../' if nested else '')
            .replace('{{SEQUENCES}}', json.dumps(pages, ensure_ascii=False).replace('</', r'<\/')))


def data_var(t, name):
    start = t.index('var ' + name + ' = ') + len('var ' + name + ' = ')
    return json.JSONDecoder().raw_decode(t, start)[0]


def viewer_tree(t, card, i, key, root='../'):
    # The existing viewer matches the current row by numeric CH.chapterNumber.
    # Qualify other subjects' numbers to disambiguate e.g. two different chapter 7s.
    nav, tree = [], []
    for pos, row in enumerate(card['rows']):
        href = root + quote(row['url'])
        number = row['n'] if Path(key).parent.name == row['subject'] else row['subject'] + '/' + str(row['n'])
        title = (row['text'] + '  ' + row['name']).strip()
        nav.append(dict(number=number, title=title, status='done', href=href))
        tree.append(dict(number=number, title=title, status='done', fname=href, built=True))
        if row.get('alternative'):
            tree[-1]['alternateFor'] = nav[-1]['alternateFor'] = root + quote(row['alternative'])
            tree[-1]['term'] = row['text'].split(' · ')[0]
    if root == '../' and 'var CH = ' in t:
        ch_obj = data_var(t, 'CH')
        t = re.sub(
            r'<title>[^<]*?</title>',
            lambda _: '<title>' + html.escape(card['title']) + ' ' + str(ch_obj['chapterNumber'])
                      + '장 · ' + html.escape(ch_obj['chapterTitle']) + '</title>',
            t,
            count=1,
        )
    for name, value in [('SUBJECT_NAV', nav), ('COURSE_TREE', [dict(name=card['title'], hideNo=True, chapters=tree)]),
                        ('CURRENT_SUBJECT', card['title'])]:
        start = t.index('var ' + name + ' = ') + len('var ' + name + ' = ')
        end = json.JSONDecoder().raw_decode(t, start)[1]
        t = t[:start] + json.dumps(value, ensure_ascii=False).replace('</', r'<\/') + t[end:]
    sums = card.get('summaries') or []
    if sums and '<div id="tocSectionList"></div>' in t and 'class="toc-summary-links"' not in t:
        sum_links = ''.join(
            '<a class="toc-summary-pill" href="' + root + quote(sm['url']) + '">'
            + html.escape(sm['label']) + '</a>'
            for sm in sums
        )
        t = t.replace(
            '<div id="tocSectionList"></div>',
            '<div class="toc-summary-links" style="display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px;border-top:1px solid var(--line);">'
            + sum_links + '</div><div id="tocSectionList"></div>',
            1,
        )
    return t


def chapter_terms(chapters):
    """같은 과목도 학기가 갈릴 수 있어 각 장의 학기를 먼저 읽는다."""
    defaults, result = {}, {}
    for key, body in chapters.items():
        label = (body.get('semesterLabel') or '').strip()
        if not label:
            if key.parent not in defaults:
                defaults[key.parent] = load(ROOT / 'data' / key.parent / 'index.json')['semester']
            label = defaults[key.parent]
        result[key] = term(re.sub(r'^(\d+)학년\s*([12])학기$', r'\1-\2', label))
    return result


def course_maps(chapters, routes, superseded=None):
    """Recount links from the selected bodies. A chapter number has no meaning across editions."""
    from buildlib.render import prereq_links
    from collections import Counter
    superseded = superseded or {}
    terms = chapter_terms(chapters)
    out = {}
    for k, body in chapters.items():
        raw_links = (Path(s or k.parent.name) / (stem + '.html') for s, stem in prereq_links(body))
        links = (superseded.get(dest, dest) for dest in raw_links)
        out[k] = Counter(key for key in links if key in chapters and key != k)
    result = {}
    for k, body in chapters.items():
        card, i = routes[k.as_posix()]
        chips = {'back': [], 'fwd': []}
        for dst in sorted(out):
            count = out[k][dst] + out[dst][k]
            if not count:
                continue
            target, j = routes[dst.as_posix()]
            if target is card and i == j or target is not card and target['group'] == '별도 자료':
                continue
            # 본문에서 언급한 횟수는 정렬에만 사용한다. 응용 예시도 링크로 쓰인다.
            if card is target and k.parent == dst.parent:
                side = 'back' if j < i else 'fwd'
            elif terms[k] == terms[dst]:
                side = 'related'
            else:
                side = 'back' if terms[dst] < terms[k] else 'fwd'
            other = chapters[dst]
            label = other['chapterTitle'].split(' (')[0]
            prefix = '' if card is target else target['title'] + ' '
            target_row = target['rows'][j]
            label = prefix + (target_row['text'] + ' ' if target_row['text'] else '') + (label[:13] + '…' if len(label) > 14 else label)
            chips.setdefault(side, []).append(
                dict(label=label, href='../' + quote(dst.as_posix()), n=count))
        for side in chips.values():
            side.sort(key=lambda link: -link['n'])
        result[k] = chips
    return result


def project_chapter(t, k, card, i, chips, cfg):
    """Only reading aids differ. Keep every learning key and assessed item unchanged."""
    body = data_var(t, 'CH')
    body['prereqMap'] = chips
    intro = body.get('chapterIntro')
    rows = card['rows']
    if intro:
        if i + 1 < len(rows) and rows[i + 1]['subject'] != k.parent.name:
            nxt = rows[i + 1]
            intro['nextLink'] = '이어서 공부할 단원은 **' + nxt['text'] + ' ' + nxt['name'].split(' (')[0] + '**입니다.'
            if intro.get('summary', '').startswith('마지막 장의 주제는'):
                intro['summary'] = intro['summary'].replace('마지막 장의 주제는', '이 장의 주제는', 1)
        elif i + 1 == len(rows):
            if card['group'] == '별도 자료':
                intro['nextLink'] = card['title'] + ' 보충 자료의 마지막 단원입니다.'
            else:
                for part in cfg.get('separate', []):
                    if part['subject'] == k.parent.name:
                        intro['nextLink'] = part['note']
    start = t.index('var CH = ') + len('var CH = ')
    end = t.index(';\n', start)
    return t[:start] + json.dumps(body, ensure_ascii=False).replace('</', r'<\/') + t[end:]


def connect(t, k, review, routes, books):
    key = k.as_posix()
    if not review or key not in routes:
        return t
    card, i = routes[key]
    rows = card['rows']
    esc = html.escape
    t = strip_legacy_chrome(t)
    t = _SEQ_NAV_RE.sub('', t)
    t = _RESUME_RE.sub('', t)
    resume = json.dumps([card['title'], key], ensure_ascii=False).replace('</', r'<\/')
    script = """<script>addEventListener('pageshow',function(){try{
      var pair=RESUME;
      localStorage.setItem('jeongri:sequence:v1:'+pair[0],pair[1]);
      localStorage.setItem('jeongri:sequence:latest:v1',pair[1]);
    }catch(e){}});</script>""".replace('RESUME', resume)
    aliases = load(CONFIG).get('fragmentAliases', {}).get(k.as_posix(), {})
    if aliases:
        script += """<script>(function(){
          var ids=ALIASES, id=location.hash.slice(1);
          if(Object.hasOwn(ids,id))history.replaceState(history.state,'','#'+ids[id]);
        })();</script>""".replace('ALIASES', json.dumps(aliases, ensure_ascii=False))
    if is_v26_html(t):
        t = viewer_tree(t, card, i, key, root='../')
        payload = RESUME_START + script + RESUME_END
        return t.replace('</html>', payload + '\n</html>', 1) if '</html>' in t else (t + payload)

    def link(n, txt):
        if not 0 <= n < len(rows):
            return ''
        a = rows[n]
        return f'<a href="../{quote(a["url"])}" title="{esc(a["name"])}">{txt}</a>'

    top = '../index.html#' + quote(card['title'])
    bar = (f'<nav class="sequence-nav" aria-label="통합 학습 순서"><a href="{top}">{esc(card["title"])} 목차</a>'
           + f'<span>{i+1} / {len(rows)}</span>' + link(i - 1, '← 이전 장') + link(i + 1, '다음 장 →') + '</nav>')
    css = (
        '<style>.sequence-nav{display:flex;align-items:center;gap:8px 15px;flex-wrap:wrap;'
        'margin:0 0 12px;padding:8px 12px;border-bottom:1px solid var(--line);font-size:14px}'
        '.sequence-nav a{color:var(--ink);font-weight:650}'
        '.sequence-nav span{margin-right:auto;color:var(--sub)}'
        '@media print{.sequence-nav{display:none}}</style>'
    )
    t = t.replace(' · ' + esc(k.parent.name) + ' 학습 데이터</div>',
                  ' · ' + esc(card['title']) + ' 학습 데이터</div>', 1)
    if k in books:
        t = re.sub(r'<p class="cover-sub">[^<]*</p>', lambda _:
                   '<p class="cover-sub">' + esc(books[k]) + ' · 통합 정본</p>', t, count=1)
    t = viewer_tree(t, card, i, key, root='../')
    payload = SEQ_START + css + bar + script + SEQ_END
    if '<div class="shell">' in t:
        return t.replace('<div class="shell">', '<div class="shell">' + payload, 1)
    if END in t:
        return t.replace(END, payload, 1)
    if '</html>' in t:
        return t.replace('</html>', payload + '\n</html>', 1)
    return t + payload


def _prelint_review_worker(args):
    k_str, ch_path_str, src_path_str = args
    os.environ["BUILD_EDITION"] = "복습판"
    tools_dir = str(ROOT / 'tools')
    if tools_dir not in sys.path:
        sys.path.insert(0, tools_dir)
    from buildlib import render as _render
    ch = project_pictures(json.loads(Path(src_path_str).read_text(encoding='utf-8-sig')))
    return k_str, ch_path_str, ch, _render.prelint_one(ch_path_str, ch_override=ch)


def reference_list(prefix, subject=None, *, excluded=()):
    refs = {chapter_key(idx['subject'], row['chapterNumber']): row['chapterTitle']
            for file in (ROOT / 'data').glob('*/index.json') for idx in [load(file)]
            for row in idx.get('referenceChapters', [])}
    links = [f'<a href="{prefix}{quote(k.as_posix())}">{html.escape(k.parent.name)} {k.stem[2:]}장 · {html.escape(title)}</a>'
             for k, title in sorted(refs.items()) if k.parent.name not in excluded
             and (subject is None or subject == k.parent.name)]
    return ('<details class="reference-chapters"><summary>참고 · 이관 자료 (수강 진도 제외)</summary>'
            + '<br>'.join(links) + '</details>') if links else ''


def build_integrated(base, *, template=None, subjects_cfg=None, fresh_home=True, jobs=None, only_keys=None):
    """Build single canonical root edition (`site/<과목>/chNN.html`), unified SR, and `site/종강판/` redirect stubs."""
    from concurrent.futures import ProcessPoolExecutor
    from buildlib import render as _render, sr_page, study_theme
    base = Path(base).resolve()
    src = sources()
    primary = chapters(base)
    folder = base / '종강판'
    if not src or not primary or not any((base / f).is_file() for f in ('index.html', '시험판.html')):
        raise ValueError('두 판의 목차가 필요합니다')

    # Clean legacy copied asset/media trees in site/종강판 so site/종강판 holds only lightweight redirect stubs.
    for old_dir in (folder / 'fonts', folder / '_assets'):
        if old_dir.is_dir():
            shutil.rmtree(old_dir, ignore_errors=True)
    if folder.is_dir():
        for media_dir in folder.glob('*/media'):
            if media_dir.is_dir():
                shutil.rmtree(media_dir, ignore_errors=True)

    if template is None:
        from buildlib.viewer_src import assemble as _assemble
        template = _assemble(str(ROOT))
    subjects_cfg = subjects_cfg or {}
    excluded = {s for s in subjects_cfg if not _render.public_subject(s, subjects_cfg)} if _render._open_public() else set()
    src = {k: f for k, f in src.items() if k.parent.name not in excluded}

    # Precompute projected chapter objects + parallel lint for review sources when full build runs.
    proj_map = {}
    work_items = []
    for k, f in src.items():
        ch_path = str(ROOT / 'data' / k.with_suffix('.json'))
        if only_keys is not None and k.with_suffix('').as_posix() not in only_keys:
            continue
        work_items.append((k.as_posix(), ch_path, str(f)))

    if jobs != 1 and len(work_items) >= 4:
        workers = min(max(1, (jobs or max(1, (os.cpu_count() or 2) - 1))), len(work_items))
        with ProcessPoolExecutor(max_workers=workers) as pool:
            for k_str, ch_path_str, ch_obj, (_p, key, buf, err, ch_json_str) in pool.map(_prelint_review_worker, work_items):
                proj_map[Path(k_str)] = ch_obj
                _render.PRELINT[ch_path_str] = (key, buf, err, ch_json_str)

    prepared, labels = {}, {}
    prev_ed = os.environ.get('BUILD_EDITION')
    os.environ['BUILD_EDITION'] = '복습판'
    try:
        for k, f in src.items():
            subject = k.parent.name
            cfg = subjects_cfg.get(subject, {})
            ch_path = str(ROOT / 'data' / k.with_suffix('.json'))
            if (only_keys is not None and k.with_suffix('').as_posix() not in only_keys
                    and (base / k).is_file()):
                existing = read(base / k)
                if ('var CH = ' in existing and '../_assets/viewer.' in existing
                        and 'jeongri:sequence:v1:' in existing
                        and 'class="edition-choice"' not in existing
                        and 'JEONGRI_PROGRESS_PREFIX' not in existing):
                    c = decode(existing)
                    labels[k] = c['chapterTitle']
                    prepared[k] = existing
                    continue
            original = proj_map.get(k) or project_pictures(load(f))
            t, _num, media_used = _render.render_chapter_html(
                template, subject, cfg, ch_path, [], False, [], ch_override=original, edition='복습판')
            _render.publish_media(subject, media_used, str(base / subject))
            c = decode(t)
            if c['chapterTitle'] != original['chapterTitle'] or c['chapterNumber'] != original['chapterNumber']:
                raise ValueError(str(k) + ' 정본 불일치')
            for section in c['theory']['sections']:
                for diagram in section.get('diagrams', []):
                    anchor = diagram.get('anchorText', '')
                    clean = re.sub(r'==(?=\S)([^=\n]+?)(?<=\S)==', r'\1', anchor)
                    if clean != anchor:
                        t = t.replace(json.dumps(anchor, ensure_ascii=False), json.dumps(clean, ensure_ascii=False))
                        diagram['anchorText'] = clean
            if re.search(r'==(?=\S)([^=\n]+?)(?<=\S)==', json.dumps(c['theory'], ensure_ascii=False)):
                raise ValueError(str(k) + ' 정본 형광펜 유입')
            old = c['learningRevision']
            rev = hashlib.sha256(('semester-review:' + old).encode()).hexdigest()[:20]
            if t.count('"learningRevision": "' + old + '"') != 1:
                raise ValueError(str(k) + ' 진도 키 확인')
            t = t.replace('"learningRevision": "' + old + '"', '"learningRevision": "' + rev + '"')
            labels[k] = c['chapterTitle']
            prepared[k] = t if is_v26_html(t) else study_theme.apply_theme(t)
    finally:
        if prev_ed is None:
            os.environ.pop('BUILD_EDITION', None)
        else:
            os.environ['BUILD_EDITION'] = prev_ed

    cards, routes, books = sequences(primary, labels, decode, excluded=excluded)
    integrated_keys = {Path(url) for url in routes}
    chosen, bodies, superseded = {}, {}, {}
    cfg = load(CONFIG)
    for url, (card, i) in routes.items():
        row = card['rows'][i]
        k = Path(url)
        if 'replaces' in row:
            superseded[Path(row['replaces'])] = k
        chosen[k] = row
        text = prepared[k] if row['review'] else read(primary[k])
        bodies[k] = decode(text)
        row['revision'] = bodies[k].get('learningRevision', '')
        if bodies[k].get('learningCarry'):
            row['carry'] = bodies[k]['learningCarry']
        if row['review'] and not row['revision']:
            raise ValueError('진도 식별자 없음 ' + url)
    maps = course_maps(bodies, routes, superseded)

    refs = {chapter_key(idx['subject'], row['chapterNumber']): row['chapterTitle']
            for file in (ROOT / 'data').glob('*/index.json') for idx in [load(file)]
            for row in idx.get('referenceChapters', [])}

    # Build legacy archival exam-home helper if `시험판.html` is retained.
    exam_tracks = []
    present = {p.parent.name for p in (primary.keys() | integrated_keys)}
    for track in cfg['tracks']:
        parts = [part for part in track['parts'] if part in present]
        if len(parts) > 1:
            exam_tracks.append(dict(title=track['title'], parts=parts))

    def wrap_home(t):
        t = strip_legacy_chrome(t)
        t = _EXAM_ARCHIVE_RE.sub('', t)
        for subject in sorted({k.parent.name for k in primary}):
            key = 'data-subject="' + html.escape(subject) + '"'
            if 'id="ed-' + html.escape(subject) + '"' not in t:
                t = t.replace(key, key + ' id="ed-' + html.escape(subject) + '"', 1)

            def archive(m):
                if 'class="chapter-list"' in m[0]:
                    return m[0]
                links = []
                for k in sorted(primary):
                    if k.parent.name == subject and k not in refs:
                        title = html.escape(decode(read(primary[k]))['chapterTitle'])
                        links.append(f'<a class="chapter-link" href="{quote(k.as_posix())}"><b>{k.stem[2:]}</b> {title}</a>')
                return m[0][:-6] + '<details class="chapter-list"><summary>목차 · ' + str(len(links)) + '개</summary>' + ''.join(links) + '</details></div>'

            t = re.sub(r'<div class="subject" [^>]*' + re.escape(key) + r'[^>]*>.*?</div>', archive, t, count=1, flags=re.S)
        groups = [dict(title=c['title'], parts=c['parts'], alternatives=[
            dict(old=old.as_posix(), main=main.as_posix()) for old, main in superseded.items()
            if old.parent.name in c['parts'] and main.parent.name in c['parts']
        ]) for c in exam_tracks]
        reveal = (EXAM_ARCHIVE_START + """<style>
[id^="ed-"]:target{outline:2px solid var(--copper);outline-offset:3px}
.chapter-list summary,.chapter-link{display:block;cursor:pointer;padding:9px 14px;border-top:1px solid var(--line);color:var(--ink)}
.exam-series > summary{cursor:pointer;padding:18px;font-weight:700;color:var(--ink)}
.exam-series > summary small{display:block;margin-top:5px;color:var(--sub);font-weight:400}
.chapter-list a.chapter-link{display:flex;gap:12px;align-items:baseline}
.chapter-list a.chapter-link b{flex:0 0 2ch}
.exam-part{border-top:1px solid var(--line);scroll-margin-top:12px}
.exam-part .sc-sub{font-size:.84em}
.exam-versions{display:flex;align-items:center;gap:6px}
.exam-versions .chapter-link{flex:1}
.term-variant{color:var(--copper);font-size:.82em;padding:8px;line-height:1.5;text-decoration:underline}
</style><script id="editionSubject">
function revealEditionSubject(){
  if(!location.hash.startsWith('#ed-'))return;
  var group=document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if(!group)return;
  var series=group.closest('.exam-series'), list=group.querySelector('details');
  if(series)series.open=true;
  if(list)list.open=true;
  group.scrollIntoView({block:'start'});
}
window.addEventListener('hashchange',revealEditionSubject);
window.addEventListener('DOMContentLoaded',function(){
  var courses=EXAM_GROUPS, shared;
  courses.forEach(function(course){
    var parts=course.parts.map(function(name){return document.getElementById('ed-'+name);});
    if(parts.some(function(part){return !part;}))return;
    if(!shared){
      var section=document.createElement('section');
      section.className='sem';
      section.innerHTML='<h2 class="sem-title">통합 과목<span class="sem-count"></span></h2><div class="subject-grid"></div>';
      parts[0].closest('.sem').before(section);
      shared=section.querySelector('.subject-grid');
    }
    var card=document.createElement('div');
    card.className='subject';
    card.innerHTML='<details class="exam-series"><summary><span class="sc-name"></span><small></small></summary></details>';
    card.querySelector('.sc-name').textContent=course.title;
    var terms=[];
    parts.forEach(function(part){
      var term=part.closest('.sem').querySelector('.sem-title').firstChild.textContent.trim();
      terms.push(term);
      part.className='exam-part';
      var name=part.querySelector('.sc-name');
      name.className='sc-term';
      name.textContent=term+' · 이어 보기';
      var list=part.querySelector('details.chapter-list');
      if(list){
        var flat=document.createElement('div');
        flat.className='chapter-list';
        Array.from(list.children).forEach(function(el){if(el.tagName!=='SUMMARY')flat.append(el);});
        list.replaceWith(flat);
      }
      card.querySelector('details').append(part);
    });
    card.querySelector('small').textContent=terms.join(' / ')+' · 진도와 시험 목차';
    course.alternatives.forEach(function(pair){
      var links=Array.from(card.querySelectorAll('a.chapter-link'));
      function target(path){return links.find(function(el){return decodeURIComponent(el.getAttribute('href'))===path;});}
      var old=target(pair.old), main=target(pair.main);
      if(!old || !main)return;
      var term=old.closest('.exam-part').querySelector('.sc-term').textContent.split(' · ')[0];
      var row=document.createElement('div');
      row.className='exam-versions';
      main.before(row);row.append(main,old);
      old.className='term-variant';old.textContent=term+' 자료';
    });
    shared.append(card);
  });
  document.querySelectorAll('.sem').forEach(function(el){
    var n=el.querySelectorAll('.subject-grid > .subject').length;
    if(!n)el.hidden=true;
    else el.querySelector('.sem-count').textContent=n+'과목';
  });
  revealEditionSubject();
});
</script>""" + EXAM_ARCHIVE_END).replace('EXAM_GROUPS', json.dumps(groups, ensure_ascii=False).replace('</', r'<\/'))
        if 'id="editionSubject"' not in t:
            t = t.replace('</body>', reveal + '</body>', 1) if '</body>' in t else (t + reveal)
        return t

    exam_home_src = ''
    if (base / 'index.html').is_file():
        idx_raw = read(base / 'index.html')
        if not fresh_home and MARK not in idx_raw:
            exam_home_src = idx_raw
    if not exam_home_src and (base / '시험판.html').is_file():
        exam_home_src = read(base / '시험판.html')
    elif not exam_home_src and (base / 'index.html').is_file() and MARK not in read(base / 'index.html'):
        exam_home_src = read(base / 'index.html')

    # Write every canonical integrated chapter directly to `site/<과목>/chNN.html`.
    for k in sorted(integrated_keys):
        if (only_keys is not None and (base / k).is_file()
                and k.with_suffix('').as_posix() not in only_keys):
            existing = read(base / k)
            if ('jeongri:sequence:v1:' in existing
                    and 'class="edition-choice"' not in existing
                    and 'JEONGRI_PROGRESS_PREFIX' not in existing
                    and '../../_assets/' not in existing):
                continue
        row = chosen[k]
        card, pos = routes[row['url']]
        t = prepared[k] if row['review'] else read(primary[k])
        t = strip_legacy_chrome(t)
        t = project_chapter(t, k, card, pos, maps[k], cfg)
        t = connect(t, k, True, routes, books)
        write_atomic(base / k, t)

    # Clean non-integrated chapters in `site/<과목>/ch*.html` (ch00, ch90-92, archived 표준 규약, superseded, refs).
    for k in sorted(primary.keys() - integrated_keys):
        t = strip_legacy_chrome(read(primary[k]))
        if k in refs and 'class="reference-chapters"' not in t and '<div class="shell">' in t:
            t = t.replace('<div class="shell">', reference_list('../', k.parent.name) + '<div class="shell">', 1)
        write_atomic(base / k, t)

    # Build unified single-root `site/sr.html` from ALL integrated bodies with lossless migration.
    sr_index = {}
    for k in sorted(chosen):
        entry = sr_page.chapter_entry(bodies[k], k.name)
        if entry:
            sr_index.setdefault(k.parent.name, []).append(entry)
    from .viewer_src import assemble as _assemble
    sr_tpl = _render.strip_dev_comments(_assemble(path=str(ROOT / 'site/template/sr.template.html')))
    sr_html = sr_page.render_page(sr_index, sr_tpl)
    if 'id="singleRootMigrate"' not in sr_html:
        if '<script src="_assets/concept-index.js"></script>' in sr_html:
            sr_html = sr_html.replace('<script src="_assets/concept-index.js"></script>',
                                      '<script src="_assets/concept-index.js"></script>\n' + MIGRATE_SCRIPT, 1)
        elif '<script>\nvar SR_INDEX' in sr_html:
            sr_html = sr_html.replace('<script>\nvar SR_INDEX', MIGRATE_SCRIPT + '\n<script>\nvar SR_INDEX', 1)
        elif 'var SR_INDEX' in sr_html:
            sr_html = sr_html.replace('<script>', MIGRATE_SCRIPT + '\n<script>', 1)
    write_atomic(base / 'sr.html', sr_html)

    # Build lightweight `site/종강판/` redirect stubs (zero broken bookmarks/open tabs).
    write_atomic(folder / 'index.html', redirect_stub('../index.html', '전공 정리 · 통합 목차', strip_summary=True))
    write_atomic(folder / 'sr.html', redirect_stub('../sr.html', '약점 복습 · 전공 정리', strip_summary=False))
    all_chapter_keys = sorted(integrated_keys | primary.keys())
    for k in all_chapter_keys:
        target = superseded.get(k, k)
        url = '../../' + quote(target.as_posix())
        title = '통합 단원' if k in superseded else '정본 단원'
        write_atomic(folder / k, redirect_stub(url, title, strip_summary=True))
    for sub in sorted({k.parent.name for k in all_chapter_keys}):
        sub_dir = base / sub
        if not sub_dir.is_dir():
            continue
        for other in sub_dir.rglob('*.html'):
            rel = other.relative_to(base)
            if rel not in primary and rel not in integrated_keys:
                dest = folder / rel
                write_atomic(dest, shared_resource_stub(other, dest))

    def append_references(t, prefix):
        ref_html = reference_list(prefix, excluded=excluded)
        if not ref_html or 'class="reference-chapters"' in t:
            return t
        return t.replace('</body>', ref_html + '</body>', 1)

    integrated_home = append_references(study_theme.apply_theme(home(cards, nested=False)), '')
    write_atomic(base / 'index.html', integrated_home)
    if exam_home_src:
        exam_out = append_references(wrap_home(exam_home_src), '')
        write_atomic(base / '시험판.html', exam_out)
    print('단일 정본', len(integrated_keys), '복습판 소스', len(src), '리다이렉트 스텁', len(all_chapter_keys))


def verify_course_links(bodies, routes):
    """최종 본문의 전체 링크를 검사한다. 화면에 먼저 보이는 네 개로 한정하지 않는다."""
    terms = chapter_terms(bodies)
    if not bodies or {k.as_posix() for k in bodies} != set(routes):
        raise ValueError('선수 지도 검사 범위 불일치')
    for k, body in bodies.items():
        card, i = routes[k.as_posix()]
        seen = set()
        for side, chips in body['prereqMap'].items():
            for chip in chips:
                target = Path(urljoin(k.as_posix(), unquote(chip['href'])))
                if target not in bodies or bodies[target]['chapterTitle'].split(' (')[0][:13] not in chip['label']:
                    raise ValueError(f'선수 지도 교재 불일치 {k} {target}')
                other, j = routes[target.as_posix()]
                if k == target or target in seen:
                    raise ValueError(f'선수 지도 자기 참조 또는 중복 {k} {target}')
                seen.add(target)
                a, b = (i, j) if k.parent == target.parent and card is other else (terms[k], terms[target])
                if not {'back': b < a, 'fwd': b > a, 'related': b == a}.get(side, False):
                    raise ValueError(f'선수 지도 방향 오류 {k} {side} {target} ({a} → {b})')


def verify_public_course_links(base):
    """공개 목차의 실제 경로와 순서로 묶음에 기록된 CH를 다시 읽는다."""
    cards = json.JSONDecoder().raw_decode(read(base / 'index.html').split('const courses=', 1)[1].lstrip())[0]
    routes = {row['url']: (card, i) for card in cards for i, row in enumerate(card['rows'])}
    if len(routes) != sum(len(card['rows']) for card in cards):
        raise ValueError('공개 목차에 중복된 단원 경로')
    bodies = {Path(url): data_var(read(base / url), 'CH') for url in routes}
    verify_course_links(bodies, routes)


def verify(base):
    """Verify single-root canonical edition, unified SR, and `종강판/` redirect stubs."""
    from buildlib import study_theme
    base = base.resolve()
    cfg = load(CONFIG)
    primary = chapters(base)
    files = sources()
    labels = {k: load(f)['chapterTitle'] for k, f in files.items()}

    root_home = read(base / 'index.html')
    if root_home.count(MARK) != 1:
        raise ValueError('루트 index.html 통합 목차 메타 누락')
    pages, routes, books = sequences(primary, labels, decode, cfg)
    actual = json.JSONDecoder().raw_decode(root_home.partition('const courses=')[2])[0]

    # Verify redirect stubs for 종강판/index.html and 종강판/sr.html.
    stub_home = read(base / '종강판' / 'index.html')
    if 'location.replace' not in stub_home or '../index.html' not in stub_home or '#summary' not in stub_home or 'jeongri:review:sr:v1' not in stub_home:
        raise ValueError('종강판/index.html 리다이렉트 스텁 오류')
    stub_sr = read(base / '종강판' / 'sr.html')
    if 'location.replace' not in stub_sr or '../sr.html' not in stub_sr or 'jeongri:review:sr:v1' not in stub_sr:
        raise ValueError('종강판/sr.html 리다이렉트 스텁 오류')

    # Verify single root site/sr.html.
    sr = read(base / 'sr.html')
    if 'jeongri:sr:v1' not in sr or 'jeongri:review:sr:v1' not in sr or 'class="edition-choice"' in sr:
        raise ValueError('루트 sr.html 단일 저장소·이관 확인 필요')

    if (base / '시험판.html').is_file():
        exam = read(base / '시험판.html')
        if 'class="edition-choice"' in exam or 'jeongri:review:progress:' in exam:
            raise ValueError('시험판.html 구판 배너 또는 구 진도 키 잔존')
    else:
        exam = ''

    # Independent denominator from data/*/index.json.
    want = set()
    moved = {s for tr in cfg['tracks'] for s in tr.get('reviewOnly', [])}
    extra = {chapter_key(o['subject'], o['n']) for o in cfg.get('supplements', [])}
    for path in (ROOT / 'data').glob('*/index.json'):
        s, idx = path.parent.name, load(path)
        closed = term(idx['semester']) <= term(cfg['closedThrough'])
        for ref in idx.get('referenceChapters', []):
            k = chapter_key(s, ref['chapterNumber'])
            if k not in primary or not (base / '종강판' / k).is_file():
                raise ValueError('참고 장 또는 이동 없음 ' + str(k))
            if exam and quote(k.as_posix()) not in exam:
                raise ValueError('참고 링크 누락 ' + str(k))
            if 'location.replace' not in read(base / '종강판' / k):
                raise ValueError('참고 장 리다이렉트 스텁 누락 ' + str(k))
        registered = {c['file'] for c in idx['chapters']}
        for f in path.parent.glob('ch*.json'):
            if not f.stem[2:].isdigit() or not 0 < int(f.stem[2:]) < 90:
                continue
            k = Path(s) / f.with_suffix('.html').name
            if f.name not in registered and f.name not in idx.get('excludedChapters', {}) and k not in extra:
                raise ValueError('분류되지 않은 본문 ' + str(k))
        for item in idx['chapters']:
            name = item['file']
            if item['status'] == 'todo' or name in idx.get('excludedChapters', {}):
                continue
            key = Path(s) / Path(name).with_suffix('.html')
            if 0 < item['chapterNumber'] < 90 and not (closed and s in moved):
                if key not in primary:
                    raise ValueError('정본 미생성 ' + str(key))
                want.add(key)
        if closed:
            want.update(k for k in files if k.parent.name == s)

    seen, bodies, replaced = set(), {}, {}
    for c in actual:
        rows = c['rows']
        chain = [a['url'] for a in rows]
        for i, r in enumerate(rows):
            if 'extra' in r:
                raise ValueError('보충 분리 잔존 ' + r['url'])
            url = r['url']
            k = chapter_key(r['subject'], r['n'])
            if 'replaces' in r:
                replaced[Path(r['replaces'])] = k
            if k in seen or url != k.as_posix() or url.startswith('종강판/'):
                raise ValueError('경로 중복·오류 ' + url)
            seen.add(k)
            t = read(base / url)
            if 'class="edition-choice"' in t:
                raise ValueError('판 선택 배너 잔존 ' + url)
            if 'JEONGRI_PROGRESS_PREFIX' in t:
                raise ValueError('구판 진도 프리픽스 잔존 ' + url)
            if '../../_assets/' in t:
                raise ValueError('잘못된 이중 깊이 자산 경로 ' + url)
            for path in set(re.findall(r'(?:\.\./)+_assets/[\w./-]+', t)):
                if not (base / url).parent.joinpath(path).is_file():
                    raise ValueError(f'본문 자산 없음 {url} {path}')
            v26_row = is_v26_html(t)
            if v26_row:
                if 'class="sequence-nav"' in t or 'id="studyThemeInit"' in t:
                    raise ValueError('v2.6 단일 헤더 위반 ' + url)
            elif t.count('class="sequence-nav"') != 1:
                raise ValueError('통합 장 이동 누락 ' + url)
            ch = decode(t)
            bodies[k] = ch
            if (ch['chapterNumber'], ch['chapterTitle'], ch.get('learningRevision', '')) != (
                    r['n'], r['name'], r['revision']):
                raise ValueError('본문·진도 불일치 ' + url)
            if r['review'] and (not r['revision'] or labels[k] != r['name']):
                raise ValueError('복습판 내용·진도 불일치 ' + url)
            if i + 1 < len(rows) and rows[i + 1]['subject'] != r['subject'] and ch.get('chapterIntro'):
                if rows[i + 1]['name'].split(' (')[0] not in ch['chapterIntro']['nextLink']:
                    raise ValueError('단원 경계 안내 오류 ' + url)
            if not v26_row and k in books and '<p class="cover-sub">' + html.escape(books[k]) not in t:
                raise ValueError('교재 표지 확인 ' + url)
            menu = data_var(t, 'COURSE_TREE')
            nav = data_var(t, 'SUBJECT_NAV')
            if len(menu) != 1 or menu[0]['name'] != c['title'] or data_var(t, 'CURRENT_SUBJECT') != c['title']:
                raise ValueError('본문 과목명 불일치 ' + url)
            for items, attr in [(menu[0]['chapters'], 'fname'), (nav, 'href')]:
                if ([unquote(a[attr]) for a in items] != ['../' + v for v in chain]
                        or [j for j, a in enumerate(items) if a['number'] == r['n']] != [i]
                        or any(not a.get('built', True) for a in items)):
                    raise ValueError('본문 목차·자가점검 순서 오류 ' + url)
            if not v26_row:
                bar = t.partition('<nav class="sequence-nav"')[2].partition('</nav>')[0]
                links = {label: unquote(href) for href, label in re.findall(r'<a href="([^"]+)"[^>]*>([^<]+)</a>', bar)}
                if links.get(html.escape(c['title']) + ' 목차') != '../index.html#' + c['title']:
                    raise ValueError('홈 복귀 오류 ' + url)
                for j, txt in [(i - 1, '← 이전 장'), (i + 1, '다음 장 →')]:
                    target = '../' + chain[j] if 0 <= j < len(chain) else None
                    if links.get(txt) != target:
                        raise ValueError('실제 이웃 불일치 ' + url)
            if 'jeongri:sequence:v1:' not in t or 'jeongri:sequence:latest:v1' not in t:
                raise ValueError('이어보기 누락 ' + url)
            stub_path = base / '종강판' / k
            if not stub_path.is_file():
                raise ValueError('리다이렉트 스텁 누락 ' + str(k))
            stub_txt = read(stub_path)
            if 'location.replace' not in stub_txt or ('../../' + quote(k.as_posix())) not in stub_txt:
                raise ValueError('리다이렉트 스텁 대상 오류 ' + str(k))

    for old_k, dst_k in replaced.items():
        stub_path = base / '종강판' / old_k
        if not stub_path.is_file():
            raise ValueError('통합 스텁 누락 ' + str(old_k))
        stub_txt = read(stub_path)
        if 'location.replace' not in stub_txt or ('../../' + quote(dst_k.as_posix())) not in stub_txt:
            raise ValueError('통합 스텁 대상 오류 ' + str(old_k))

    for k, f in primary.items():
        if 'class="edition-choice"' in read(f):
            raise ValueError('판 선택 배너 잔존 ' + str(k))
        if not (base / '종강판' / k).is_file():
            raise ValueError('리다이렉트 스텁 누락 ' + str(k))

    want = {k for k in want if k not in replaced}
    if want != seen:
        raise ValueError(f'원본 대비 누락 {want - seen}, 범위 초과 {seen - want}')

    verify_course_links(bodies, routes)

    for card in pages:
        for row in card['rows']:
            body = bodies[chapter_key(row['subject'], row['n'])]
            row['revision'] = body.get('learningRevision', '')
            if body.get('learningCarry'):
                row['carry'] = body['learningCarry']
    expected_home = study_theme.apply_theme(home(pages, nested=False))
    ref_html = reference_list('')
    if ref_html:
        expected_home = expected_home.replace('</body>', ref_html + '</body>', 1)
    if root_home != expected_home:
        raise ValueError('루트 통합 홈과 설정 불일치')

    print('단일 루트 정본', len(actual), '과목 · 단원', sum(len(c['rows']) for c in actual),
          '본문', len(seen), '선수 연결', sum(len(c['prep']) for c in actual))
