//@section esc
function esc(s){
  return String(s).replace(/[&<>]/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c];
  });
}
//@section core
// ★★ **첨자 뒤에 밑글자가 바로 이어질 때만 얇은 여백을 넣는다** (신설 2026-08-13).
//   사용자(ch01 유도 7 `P_{gas}A - P_{atm}A - mg = 0`): *"1장 `gas` 의 `s` 랑 `A` 끝이랑 약간
//   달라붙는 느낌이라 진짜 조금만 여백 둘 수 있나 저 사이에."* 근거·실측은 `.subgap` CSS 주석이 정본.
//
//   ★ **판정을 CSS 가 아니라 여기서 하는 이유:** 다음 밑글자는 **텍스트 노드**라 CSS 인접
//     선택자가 못 본다. 첨자 뒤가 공백·문장부호·줄 끝이면 여백이 없어야 하므로(넣으면 오히려
//     벌어져 보인다) *"뒤에 글자가 오는가"* 를 문자열 단계에서 가른다.
//   ★ **닫는 꼴을 두 가지로 나눠 받는다 — `.intop` 을 건드리지 않기 위해서다.**
//     renderMath 는 `</sub>`·`</sup>` 바로 뒤만 본다. 적분 구간은
//     `<span class="intop">∫<sub>…</sub><sup>…</sup></span>` 이라 닫는 태그 뒤가 항상 `<` 이고,
//     그래서 이 규칙에 걸리지 않는다(그 자리의 간격은 잉크 실측으로 잠근 `padding-right` 의
//     몫이다 — `test_integral_limits_clear_the_glyph`). fmtOne 의 산문 첨자는
//     `<span class="sym">P<sub>gas</sub></span>` 라 닫는 꼴이 `</sub></span>` 이므로 그쪽에서만
//     SYM 판을 쓴다. **fmtOne 은 인라인 수식을 되돌리기 전에** 부르므로 `.intop` 이 섞이지 않는다.
//   ★ **밑글자로 치는 것:** 라틴·숫자·그리스와 이 렌더러가 만드는 수학 글리프(ℓ·∂·∞·수학
//     알파벳의 대리쌍 앞머리 `\uD835`). **한글은 넣지 않는다** — `E_{in}이` 처럼 붙는 조사는
//     기호끼리 부딪히는 자리가 아니고, 넣으면 아무도 요청하지 않은 산문까지 흔든다.
var SCRIPT_TAIL_BASE = '[A-Za-z0-9\\u0370-\\u03FF\\u2113\\u2202\\u221E\\uD835]';
var SCRIPT_TAIL_MATH = new RegExp('(<\\/su[bp]>)(?=' + SCRIPT_TAIL_BASE + ')', 'g');
var SCRIPT_TAIL_SYM  = new RegExp('(<\\/su[bp]><\\/span>)(?=' + SCRIPT_TAIL_BASE + ')', 'g');
function scriptTailGap(t, re){
  return t.replace(re, '$1<span class="subgap"></span>');
}

function protectMathNumbers(html){
  // Preserve markup and entities verbatim; wrap only complete numeric text tokens.
  return html.split(/(<[^>]*>|&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);)/gi).map(function(part, index, parts){
    if(part.charAt(0) === '<' || part.charAt(0) === '&') return part;
    return part.replace(/[+−-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+−-]?\d+)?/g, function(value, at){
      var before = part.charAt(at - 1), after = part.charAt(at + value.length);
      var signed = /^[+−-]/.test(value), bare = signed ? value.slice(1) : value;
      if((!signed && /[A-Za-z0-9_.]/.test(before)) || /[0-9_.]/.test(after)) return value;
      var unary = signed && ((!before && !/^<\//.test(parts[index-1] || '')) || /[\s=(,:\[]/.test(before));
      return (signed && !unary ? value.charAt(0) : '') + '<span class="math-num">'
        + (unary ? value : bare) + '</span>';
    });
  }).join('');
}

function protectTableLinks(source, links){
  return source.replace(/\[\[table:([^:[\]|]+):([A-Za-z_]+)\|([^\]]+)\]\]/g, function(full, substance, kind, label){
    if(['saturation_T','saturation_P','superheated','compressed_liquid','ideal_gas','hs_chart'].indexOf(kind) < 0) return full;
    links.push('<a class="xlink" href="tables.html?substance=' + encodeURIComponent(substance) + '&amp;table=' + encodeURIComponent(kind) + '">' + esc(label) + '</a>');
    // 자리표 안의 번호 글자도 사용자 영역 문자라 수식 숫자 서식이 색인을 못 바꾼다.
    return '\uE002' + String.fromCharCode(0xE100 + links.length - 1) + '\uE003';
  });
}
function restoreTableLinks(html, links){
  return html.replace(/\uE002([\uE100-\uF8FF])\uE003/g, function(_, code){ return links[code.charCodeAt(0)-0xE100]; });
}

// ── 행렬 조작 줄 `:::mx` / `mat(...)` / `det(...)` (V2 KaTeX 칸 렌더, 2026-12-07 SYS-20261201-TWO-RENDERERS 2단계) ──
//   문법 정본: docs/콘텐츠-표기-규약.md 「행렬 조작 줄」, 빌드 검사: checks_content.matrix_block_issues.
//   옛 V1 정규식 엔진을 은퇴시키고 각 칸 · 행 라벨 · 연산자 · 축 이름은 v2MxCell(v2Katex / v2Prose)로 그린다.
function mxClose(s, at){
  for(var d = 0, k = at; k < s.length; k++){
    var ch = s.charAt(k);
    if(ch === '(' || ch === '{') d++;
    else if(ch === ')' || ch === '}'){ d--; if(d === 0) return ch === ')' ? k : -1; }
  }
  return -1;
}
function mxSplit(s, sep){
  var out = [], d = 0, cur = '';
  for(var k = 0; k < s.length; k++){
    var ch = s.charAt(k);
    if(ch === '{' || ch === '(') d++; else if(ch === '}' || ch === ')') d--;
    if(d === 0 && (sep === ' ' ? /\s/.test(ch) : ch === sep)){ out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map(function(x){ return x.trim(); }).filter(function(x){ return x.length; });
}
function mxTakeLabel(body, name, axes){
  var at = body.indexOf('@' + name + '(');
  if(at < 0) return body;
  var end = mxClose(body, at + name.length + 1);
  if(end < 0) return body;
  axes[name] = body.slice(at + name.length + 2, end).trim();
  return body.slice(0, at) + body.slice(end + 1);
}
function v2MxCell(raw){
  var s = String(raw == null ? '' : raw).trim();
  if(!s) return '';
  if(v2HasProseHangul(s) || /\[\[table:|\*\*[^*\n]+?\*\*/.test(s)){
    // 행렬 사슬 꼬리 `= 3 - 8 = -5 \quad (부호만 반대)` 꼴: 앞 식은 KaTeX, 뒤 한글 메모는 v2Prose.
    var tail = /^([\s\S]*?)\s*(?:\\q?quad\s*)+(\([^()]*[\uAC00-\uD7A3][^()]*\))$/.exec(s);
    if(tail && tail[1].trim() && !v2HasProseHangul(tail[1])){
      return v2Katex(tail[1].trim()) + '\u2001' + v2Prose(tail[2]);
    }
    return v2ProseLine(s.replace(/\\q?quad(?![A-Za-z])/g, '\u2001'));
  }
  return v2Katex(s);
}
function mxMatrix(kind, body){
  var strike = {r: {}, c: {}}, axes = {};
  body = mxTakeLabel(mxTakeLabel(mxTakeLabel(body, 'rowlab', axes), 'collab', axes), 'diag', axes);
  strike.diag = !!axes.diag;
  body = body.replace(/@([rc])(\d+)\s*/g, function(_m, k, n){ strike[k][n] = 1; return ''; });
  var labels = [];
  var grid = mxSplit(body, ';').map(function(r){
    var li = r.indexOf('::');
    labels.push(li < 0 ? '' : r.slice(li + 2).trim());
    var cells = [], bar = false;
    mxSplit(li < 0 ? r : r.slice(0, li), ' ').forEach(function(tk){
      if(tk === '|'){ bar = true; return; }
      cells.push({v: tk, bar: bar}); bar = false;
    });
    return cells;
  });
  strike.axr = !!axes.rowlab; strike.axc = !!axes.collab;
  var core = mxHtml(kind, grid, labels, strike);
  if(axes.diag) core = '<span class="mxdg">' + core + '<span class="mxdgl">↖ ' + v2MxCell(axes.diag) + '</span></span>';
  if(!axes.rowlab && !axes.collab) return core;
  return '<span class="mxax"><span></span><span class="mxaxc">' + (axes.collab ? '<span class="mxaxt">' + v2MxCell(axes.collab) +
    '</span><span class="mxaxa">↓</span>' : '') + '</span><span class="mxaxr">' + (axes.rowlab ? v2MxCell(axes.rowlab) + ' →' : '') +
    '</span>' + core + '</span>';
}
function mxHtml(kind, grid, labels, strike){
  var n = Math.max.apply(null, grid.map(function(r){ return r.length; }).concat([1]));
  var lab = labels.some(Boolean);
  var edge = kind !== 'bare';
  var html = '<span class="mx mx-' + (kind === 'det' ? 'v' : kind === 'bare' ? 'n' : 'b') + ' mxn' + n + (lab ? ' mx-lab' : '') +
    (strike.diag ? ' mxdiag' : '') + '">';
  grid.forEach(function(cells, ri){
    for(var ci = 0; ci < n; ci++){
      var c = cells[ci] || {v: '', bar: false}, v = c.v, cls = ['mxc'], fm;
      while((fm = /^(\*|\^|!|~|[abc]:)(.+)$/.exec(v))){
        cls.push({'*': 'mxpiv', '^': 'mxchg', '!': 'mxkeep', '~': 'mxgone', 'a:': 'mxa', 'b:': 'mxb', 'c:': 'mxg'}[fm[1]]);
        v = fm[2];
      }
      if(ci === 0 && edge) cls.push('mxel');
      if(ci === n - 1 && edge) cls.push('mxer');
      if(ri === 0) cls.push('mxet');
      if(ri === grid.length - 1) cls.push('mxeb');
      if(c.bar) cls.push('mxbar');
      if(strike.r[ri + 1]) cls.push('mxxr');
      if(strike.c[ci + 1]) cls.push('mxxc');
      if(strike.axr && ri === 0) cls.push('mxax-r');
      if(strike.axc && ci === 0) cls.push('mxax-c');
      if(strike.diag && ri === ci) cls.push('mxdgc');
      html += '<span class="' + cls.join(' ') + '"><span class="mxi">' + v2MxCell(v) + '</span></span>';
    }
    if(lab) html += '<span class="mxlab">' + v2MxCell(labels[ri]) + '</span>';
  });
  return html + '</span>';
}
function mxChain(src){
  var out = [], text = '', k = 0;
  function flush(){ if(text.trim()) out.push('<span class="mxt">' + v2MxCell(text.trim()) + '</span>'); text = ''; }
  while(k < src.length){
    var rest = src.slice(k), mm = /^(mat|det)\(/.exec(rest);
    if(mm && !/[A-Za-z\\]/.test(src.charAt(k - 1) || '')){
      var end = mxClose(src, k + mm[1].length);
      if(end > 0){ flush(); out.push(mxMatrix(mm[1], src.slice(k + mm[0].length, end))); k = end + 1; continue; }
    }
    var arwLen = rest.indexOf('->') === 0 ? 2 : (rest.indexOf('-&gt;') === 0 ? 5 : 0);
    if(arwLen){
      flush(); k += arwLen;
      var ops = [];
      if(src.charAt(k) === '('){
        var e2 = mxClose(src, k);
        if(e2 > 0){ ops = mxSplit(src.slice(k + 1, e2), ';'); k = e2 + 1; }
      }
      out.push('<span class="mxarw">' + ops.map(function(o){ return '<span class="mxop">' + v2MxCell(o) + '</span>'; }).join('') +
        '<span class="mxarr">→</span></span>');
      continue;
    }
    text += src.charAt(k); k++;
  }
  flush();
  // 화살표는 다음 행렬(앞에 붙은 계수 글까지)과 한 덩이로 묶는다 — 줄이 꺾일 때 화살표만 줄 끝에 남지 않게.
  var merged = [];
  for(var q = 0; q < out.length; q++){
    if(out[q].indexOf('<span class="mxarw">') === 0 && q + 1 < out.length){
      var grp = out[q] + out[q + 1]; q++;
      if(out[q].indexOf('<span class="mxt">') === 0 && q + 1 < out.length && out[q + 1].indexOf('<span class="mx ') === 0){ grp += out[q + 1]; q++; }
      merged.push('<span class="mxstep">' + grp + '</span>');
    } else merged.push(out[q]);
  }
  return '<span class="mxrow">' + merged.join('') + '</span>';
}

// ── V2 단일 수식·풀이틀 렌더러 (2026-12-07 SYS-20261201-TWO-RENDERERS 2단계 · 옛 V1 정규식 엔진 은퇴) ──
//   식 줄은 전부 v2Katex(KaTeX) 로, 한글 해설 줄은 v2Prose(이스케이프 · 숫자/단위 간격 · 굵게 · 빈칸 · 표 링크만)로,
//   한글+수식 혼합 줄은 mathc.compile_soltpl 이 뽑은 \(…\)/\[…\] 조각만 v2Katex 로 그린다.
function v2HasProseHangul(x){
  var s = String(x).replace(/\\(?:text|textrm|mathrm|mbox|operatorname)\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
  return /[\uAC00-\uD7A3]/.test(s);
}
function v2Prose(raw){
  var tableLinks = [];
  var src = String(raw == null ? '' : raw);
  var codeSpans = [];
  src = src.replace(/(?<![\\\x60])(\x60+)(?!\x60)([^\n]+?)(?<![\\\x60])\1(?!\x60)/g, function(_, ticks, literal){
    return '\uE112'+(codeSpans.push(literal)-1)+'\uE113';
  });
  var guide = /^\s*➜/.test(src);
  var t = protectTableLinks(src, tableLinks);
  t = esc(t);
  t = proseNumSpacing(t);
  t = proseMinusSign(t);
  t = t.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, function(s){
    var map = {'⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁻':'−','⁺':'+'};
    return '<sup>' + s.split('').map(function(c){ return map[c]; }).join('') + '</sup>';
  });
  t = t.replace(/\\%/g, '%').replace(/\\\$/g, '$');
  t = t.replace(/\*\*([^*\n]+?)\*\*/g, '<b>$1</b>');
  t = t.replace(/___@([A-Z0-9_]+)___/g, function(_m, id){
    return '<span class="blankmirror" data-mirror-id="' + id + '">빈칸 ' + id.replace('BLANK_', '') + ' 값</span>';
  });
  t = t.replace(/___([A-Z0-9_]+)___/g, function(_m, id){
    return '<span role="button" tabindex="0" class="blankbtn" data-blank-id="' + id + '" onclick="openBlank(this,\'' + id + '\')" title="정답 보기">___</span>';
  });
  t = restoreTableLinks(t, tableLinks);
  t = t.replace(/\uE112(\d+)\uE113/g,function(raw,i){
    return i<codeSpans.length ? '<code>'+esc(codeSpans[i])+'</code>' : raw;
  });
  return guide ? '<span class="solguide">' + t + '</span>' : t;
}
function v2ProseLine(l){
  if(!/\\[\(\)\[\]]/.test(l)) return v2Prose(l);
  // 바깥 \( \) 만 벗겨 넘어온 「식 \) 산문 \( 식」 덩이(mxAnsLine 등)도 짝을 맞춰 복원한다(v2Katex 와 같은 규칙).
  var first = l.search(/\\[()]/), lastO = l.lastIndexOf('\\('), lastC = l.lastIndexOf('\\)');
  var s = (first >= 0 && l.charAt(first + 1) === ')' ? '\\(' : '') + l + (lastO > lastC ? '\\)' : '');
  var spans = [], masked = s.replace(/\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g, function(_, im, dm){
    spans.push(im !== undefined ? im : dm);
    return '\uE004' + String.fromCharCode(0xE200 + spans.length - 1) + '\uE005';
  });
  return v2Prose(masked).replace(/\uE004([\uE200-\uF8FF])\uE005/g, function(_, ch){
    var inner = spans[ch.charCodeAt(0) - 0xE200];
    return '<span class="imath">' + (v2HasProseHangul(inner) ? v2Prose(inner) : v2Katex(inner)) + '</span>';
  });
}
function v2MathLines(raw){
  var src = String(raw);
  var isMx = function(l){ return /^\s*:::mx\s+\S/.test(l) || /(^|[^A-Za-z\\])(mat|det)\(/.test(l); };
  var isProse = function(l){ return v2HasProseHangul(l) || /\[\[table:|\*\*[^*\n]+?\*\*|^\s*➜/.test(l); };
  var multi = src.indexOf('\n') >= 0;
  if(!multi){
    if(!src.trim()) return '';
    if(isMx(src)) return mxChain(src.replace(/^\s*:::mx\s+/, ''));
    if(!isProse(src)) return v2Katex(src);
    if(/^\s*\[\[table:[^\]]+\]\]\s*$/.test(src)) return v2Prose(src);
    var one = v2ProseLine(src);
    return /^\s*➜/.test(src) ? one : '<span class="v2prose mono">' + one + '</span>';
  }
  return src.split('\n').map(function(l){
    if(!l.trim()) return '';
    if(isMx(l)) return mxChain(l.replace(/^\s*:::mx\s+/, ''));
    if(!isProse(l)) return '<span class="v2eq mono">' + v2Katex(l) + '</span>';
    return '<span class="v2prose mono">' + v2ProseLine(l) + '</span>';
  }).join('\n');
}
// 「구할 것: … · 조건: …」 처럼 이름표 둘을 가운데점으로 한 줄에 잇지 않는다 — 이름표마다 줄을 가른다(SYS-20261010-LABEL-DOT-JOIN).
function renderMath(raw){
  if(raw === null || raw === undefined) return '';
  var src = String(raw).replace(/\s+·\s+(?=(?:구할 것|주어진 조건|주어진 것|조건|가정)\s?:)/g, '\n');
  return v2MathLines(src);
}

// 이론·유도 본문(plain text) 전용 제한 서식기 — 아래첨자(γ_s, P_abs), **용어 볼드**,
// 빈 줄(\n\n) 단락과 \( ... \) 인라인 수식을 다룬다.
// 산문의 숫자 띄어쓰기(2026-12-03 사용자 「0.8 과 사이에 여백 있어야 할 이유가 있나 · 단위는 반여백」) — 맞춤법대로 숫자 뒤 조사는 붙이고,
//   숫자 뒤 단위는 좁은 칸(U+202F, 줄이 안 갈림)으로. 수식 칸(\( \))은 이미 뽑혀 나간 뒤라 건드리지 않는다.
//   조사로 보는 것: 아래 목록이 낱말 끝일 때만. 「이 · 가」 는 「0.5 이 값」 같은 관형어와 갈리지 않아 뺐다. 단위 어휘는 V2_UNIT_HEAD 와 같다.
var PROSE_PARTICLE_RE = /(\d) (과|와|을|를|은|는|의|에|에서|으로|로|까지|부터|보다|이며|이고|이다|입니다|이므로|이라|이면|이나|씩|만큼)(?=[\s,.)\u300D\u300F\u00B7]|$)/g;
var PROSE_UNIT_RE = null;
function proseNumSpacing(t){
  if(!PROSE_UNIT_RE) PROSE_UNIT_RE = new RegExp('(\\d) (' + V2_UNIT_HEAD + '(?:[\\/\u00B7\u22C5^\u00B2\u00B3\u207B\u00B90-9()\\-]|[A-Za-z\u03A9\u00B0])*)(?![A-Za-z\uAC00-\uD7A3])', 'g');
  return t.replace(PROSE_PARTICLE_RE, '$1$2').replace(PROSE_UNIT_RE, '$1 $2');
}
// 산문의 음수 부호는 U+2212(−)로 그린다(2026-12-03, 조판 표준 · 데이터엔 하이픈 `-9.84` 867곳과 `−9.84` 760곳이 섞여 있다).
//   부호로 보는 때만: 앞이 줄 처음·공백·( [ { = , : ; + * / × · ± 이고 뒤가 숫자(또는 .숫자)인 하이픈.
//   `3-4` · `p.12-13` · `2026-12-03` · `T-s` · `12.3-18` 은 앞이 글자·숫자라 그대로다. 수식 칸(\( \))은 이미 뽑혀 나간 뒤라 KaTeX 몫이다.
//   못 보는 것: 공백 앞 구간 표기 「5 -3」 은 부호로 읽는다.
function proseMinusSign(t){
  return t.replace(/(^|[\s(\[{=,:;+*\/×·±])-(?=\.?\d)/g, '$1−');
}
function fmtOne(raw){
  var mathSpans = [];
  var codeSpans = [];
  var tableLinks = [];
  var source = raw === null || raw === undefined ? '' : String(raw);
  source = source.replace(/(?<![\\\x60])(\x60+)(?!\x60)([^\n]+?)(?<![\\\x60])\1(?!\x60)/g, function(_, ticks, literal){
    return '\uE112'+(codeSpans.push(literal)-1)+'\uE113';
  });
  // `\[ … \]`(KaTeX 꼴 교재 지문의 따로 선 식)도 같은 수식 칸으로 받는다 — 안 받으면 「[ V = \frac…」 가 날것으로 찍혔다(2026-11-22 1층 스캔, 응열 ch11 외 9곳).
  source = source.replace(/\\\((.+?)\\\)|\\\[([\s\S]+?)\\\]/g, function(_, inlineMath, displayMath){
    var math = inlineMath !== undefined ? inlineMath : displayMath;
    mathSpans.push(math);
    // 글자 토큰은 아래첨자 등 중간 정규식에 먹힌다. PUA 경계는 사용자 글자와 겹치지 않는다.
    return '\uE000' + (mathSpans.length - 1) + '\uE001';
  });
  source = protectTableLinks(source, tableLinks);
  // 수식과 표 링크를 보관한 뒤 산문 속 응력·변형률과 회전각의 축 이름만 처리한다.
  source = source.replace(/(^|[^A-Za-z_\\])([στεγ])((?:[xyz][12]?){1,2}|[abn]|[123]|max|min|avg|aver|allow|cr)(?![A-Za-z0-9_])/g, '$1$2_{$3}')
    .replace(/(^|[^A-Za-z_\\])θ([12]|[ps][12]?)(?![A-Za-z0-9_])/g, '$1θ_{$2}');
  if(typeof CH!=='undefined' && /^(?:응용)?고체역학$|^(?:동역학|기계요소설계)$/.test(CH.subject || '')){
    source=source.replace(/(^|[^A-Za-z_\\])([RM])([AB])(?![A-Za-z0-9_])/g,'$1$2_{$3}')
      .replace(/(^|[^A-Za-z_\\])([FP])([1-9]\d?)(?![A-Za-z0-9_])/g,'$1$2_{$3}');
  }
  var t = esc(source);
  t = proseNumSpacing(t);
  t = proseMinusSign(t);
  t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  // 산문 속 줄표( — )가 시선 흐름을 끊으므로 문맥에 맞는 마침표·쌍점·쉼표로 바꾼다(fmtOne 단독 추출 호환을 위해 인라인 유지).
  if(t.indexOf('\u2014') >= 0){
    t = t.replace(/(이렇습니다|같습니다|하나입니다|둘입니다|셋입니다|넷입니다|다음과 같다|아래와 같다)(<\/b>)?\s+\u2014\s+/g, '$1$2: ')
      .replace(/([.?!])(<\/b>)?\s+\u2014\s+/g, '$1$2 ')
      .replace(/(습니다|니다|어요|아요|해요|세요|예요|에요|는다|인다|된다|한다|이다|있다|없다|같다)(<\/b>)?\s+\u2014\s+/g, '$1$2. ')
      .replace(/\s+\u2014\s+(?=(?:곧|즉)\s)/g, ', ')
      .replace(/\s+\u2014\s+/g, function(_, offset, str){
        return str.slice(str.lastIndexOf('\n', offset) + 1, offset).indexOf(':') >= 0 ? ' \u00B7 ' : ': ';
      });
  }
  // 「==구절==」 = 강의 PDF 가 색 글자 · 색 상자로 강조한 구절(출제 우선) — 형광펜 칠 하나로만 그린다(사용자 2026-11-27 「형광펜 칠한거같은거」).
  //   여는 == 뒤 · 닫는 == 앞이 공백이면 안 잡는다 — 표 칸 「| == |」 · 코드 「x == 4」 를 피하려고.
  t = t.replace(/==(?=\S)([^=\n]+?)(?<=\S)==/g, '<mark class="lec-hl">$1</mark>');
  // 이전 장 딥링크: [[ch01:sec-process-cycle|과정과 사이클]] → 해당 절로 이동
  // (본문 안에서 곧바로 복습하러 갈 수 있게. 대상 존재 여부는 빌드가 검사한다.)
  // 과목 간 딥링크: [[고체역학@ch09:sec-bending|9장 굽힘응력]] → 다른 과목의 그 장으로 이동
  // (2026-08-29 — 1학기 개념을 되짚는 자리에서 쓴다. `@` 앞이 과목 폴더 이름이다. 대상 존재
  // 여부는 이 빌드가 검사하지 못한다 — 다른 git 브랜치에 있어서다. 저자가 git show 로 확인한다.)
  t = t.replace(/\[\[(?:([^@\[\]]+)@)?(ch\d{2}):([A-Za-z0-9_-]+)(?:\/([A-Za-z0-9_-]+))?\|([^\]]+)\]\]/g,
    function(_, subjectFolder, chapter, target, child, label){
      var fragment = target.indexOf('fig-') === 0 ? target :
        (target.indexOf('f-') === 0 && !child ? 'formula-' + target :
          (child ? target + '-' + child : 'theory-' + target));
      // 두 판의 실제 절·도판·공식을 대조한 빌드 결과만 쓴다. CH와 진도 키는 그대로 둔다.
      var editions = typeof window !== 'undefined' && window.reviewLinkEditions;
      var alternate = editions && editions[(subjectFolder || CH.subject) + '/' + chapter + '.html#' + fragment];
      if(alternate){
        return '<a class="xlink xlink-cross" href="' + esc(alternate[0]) + '">' + label +
          ' <span class="xlink-edition">(' + esc(alternate[1]) + ')</span></a>';
      }
      if(!subjectFolder){
        return '<a class="xlink" href="' + chapter + '.html#' + fragment + '">' + label + '</a>';
      }
      var href = '../' + encodeURIComponent(subjectFolder) + '/' + chapter + '.html#' + fragment;
      return '<a class="xlink xlink-cross" href="' + href + '">' + label + '</a>';
    });
  // 아래첨자: 콤마·점이 들어간 복합 첨자(W_{net,out}, E_mass,in)까지 받는다.
  // 기호와 첨자는 .sym(nowrap)으로 묶어 overflow-wrap:anywhere 아래에서도 줄이 갈리지 않게 한다.
  // ★ 첨자에 **그리스 문자**를 받는다 (2026-08-02). 평문 필드의 `v_θ`(실측 `expectedOutput`)가
  //    `[A-Za-z0-9]` 에 안 걸려 화면에 밑줄째 나왔다 — 기호 쪽 클래스도 함께 넓힌다.
  t = t.replace(/([Δ∆]?[A-Za-zα-ωΑ-Ω])_\{([A-Za-z0-9α-ωΑ-Ω]+(?:[,.][A-Za-z0-9α-ωΑ-Ω]+)*)\}/g, '<span class="sym">$1<sub>$2</sub></span>');
  t = t.replace(/([Δ∆]?[A-Za-zα-ωΑ-Ω])_([A-Za-z0-9α-ωΑ-Ω]+(?:,[a-z]+)*)/g, '<span class="sym">$1<sub>$2</sub></span>');
  // 첨자 뒤 얇은 여백 — renderMath 와 **같은 자**를 쓴다(그 함수 위 주석이 정본).
  // 반드시 인라인 수식을 되돌리기 **전**이어야 한다: 되돌린 뒤면 `.intop` 의 `</sup></span>` 가
  // 섞여 들어와 적분 구간 뒤에도 여백이 붙는다.
  t = scriptTailGap(t, SCRIPT_TAIL_SYM);
  t = restoreTableLinks(t, tableLinks);
  // 식 여럿을 쉼표로 이은 한 덩이(\( a = 1,\ b = 2 \))는 식마다 따로 감싼다 — imath 가 nowrap 이라 한 덩이면 카드 밖으로
  //   넘쳤다(사용자 2026-11-20 교재풀이 8.2-22 연립식 세 줄 「이런거 칸 넘어가는건 뭐냐」). 괄호 밖 쉼표에서, 조각마다 = 가 있을 때만 가른다
  //   (좌표 (2, 1)·값 나열은 그대로). 얇은 여백 `\,` 의 쉼표는 가르는 자리가 아니다 — 가르면 `\` 가 조각 끝에 날것으로 남았다
  //   (2026-11-20 공수2 12장 교재 문제 outline `\int x\,dx = …` 8건).
  function eqParts(src){
    var s = String(src), out = [], cur = '', d = 0;
    for(var k = 0; k < s.length; k++){
      var ch = s.charAt(k);
      if(ch === '\\' && k + 1 < s.length){ cur += ch + s.charAt(k + 1); k++; continue; }
      if('{(['.indexOf(ch) >= 0) d++; else if('})]'.indexOf(ch) >= 0) d--;
      if(ch === ',' && d === 0){ out.push(cur); cur = ''; continue; }
      cur += ch;
    }
    out.push(cur);
    out = out.map(function(p){ return p.replace(/^(?:\s|\\[ ,;!]|\\quad|\\qquad)+|(?:\s|\\[ ,;!]|\\quad|\\qquad)+$/g, ''); });
    return out.length > 1 && out.every(function(p){ return /=/.test(p) && !/\\begin|&/.test(p); }) ? out : null;
  }
  function eqWrapped(parts){
    return parts.map(function(p, k){ return '<span class="imath">' + renderMath(p) + (k < parts.length - 1 ? ',' : '') + '</span>'; }).join(' ');
  }
  t = t.replace(/\uE000(\d+)\uE001/g, function(_, idx){
    // 감싸는 자리가 여기 하나뿐이라야 한다 — 인라인 수식을 뽑아 되돌리는 지점이 여기이므로
    // 이 한 줄이 본문 전체(이론·이해도·문항·학습목표·키워드)를 한꺼번에 덮는다.
    return eqParts(mathSpans[Number(idx)]) ? eqWrapped(eqParts(mathSpans[Number(idx)])) : '<span class="imath">' + renderMath(mathSpans[Number(idx)]) + '</span>';
  });
  t = t.replace(/\uE112(\d+)\uE113/g,function(raw,i){
    return i<codeSpans.length ? '<code>'+esc(codeSpans[i])+'</code>' : raw;
  });
  return t;
}
// 한 단락 블록 → <p> 또는 불릿 목록.
// 블록의 모든 줄이 "- "로 시작하면 목록으로 렌더한다(항목: 설명 형태를 스캔하기 쉽게).
// 기존 본문에는 그런 블록이 없으므로 렌더 결과가 바뀌지 않는다.
// 파이프 표: | 머리 | 머리 |  /  |---|---|  /  | 값 | 값 |
// 본문에 표 문법을 써 놓고 렌더를 안 하면 화면에 파이프가 그대로 나온다(2026-07-22 지적).
// 18열 주기율표 위 전기음성도 배치(원소·전기음성도 쌍 열로 이뤄진 표를 자동 시각화).
var PT_EN_POS = {
  H:[1,1], He:[1,18],
  Li:[2,1], Be:[2,2], B:[2,13], C:[2,14], N:[2,15], O:[2,16], F:[2,17], Ne:[2,18],
  Na:[3,1], Mg:[3,2], Al:[3,13], Si:[3,14], P:[3,15], S:[3,16], Cl:[3,17], Ar:[3,18],
  K:[4,1], Ca:[4,2], Sc:[4,3], Ti:[4,4], V:[4,5], Cr:[4,6], Mn:[4,7], Fe:[4,8], Co:[4,9], Ni:[4,10], Cu:[4,11], Zn:[4,12], Ga:[4,13], Ge:[4,14], As:[4,15], Se:[4,16], Br:[4,17], Kr:[4,18],
  Rb:[5,1], Sr:[5,2], Y:[5,3], Zr:[5,4], Nb:[5,5], Mo:[5,6], Tc:[5,7], Ru:[5,8], Rh:[5,9], Pd:[5,10], Ag:[5,11], Cd:[5,12], In:[5,13], Sn:[5,14], Sb:[5,15], Te:[5,16], I:[5,17], Xe:[5,18],
  Cs:[6,1], Ba:[6,2], La:[6,3], Hf:[6,4], Ta:[6,5], W:[6,6], Re:[6,7], Os:[6,8], Ir:[6,9], Pt:[6,10], Au:[6,11], Hg:[6,12], Tl:[6,13], Pb:[6,14], Bi:[6,15], Po:[6,16], At:[6,17], Rn:[6,18]
};
function fmtEnPeriodicTable(head, body){
  if(head.length < 2 || head.length % 2 !== 0) return '';
  for(var k = 0; k < head.length; k += 2){
    if(head[k].trim() !== '원소' || head[k + 1].trim().indexOf('전기음성도') !== 0) return '';
  }
  var byPos = {}, activeG = {}, parsed = 0;
  for(var ri = 0; ri < body.length; ri++){
    var row = body[ri];
    for(var ci = 0; ci + 1 < row.length && ci + 1 < head.length; ci += 2){
      var sym = String(row[ci] || '').trim();
      var raw = String(row[ci + 1] || '').trim();
      if(!sym && !raw) continue;
      var pos = PT_EN_POS[sym];
      var v = parseFloat(raw.replace(/\u2212/g, '-'));
      if(!pos || !isFinite(v)) return '';
      byPos[pos[0] + ':' + pos[1]] = {sym: sym, raw: raw, val: v};
      activeG[pos[1]] = true;
      parsed++;
    }
  }
  if(parsed < 4) return '';
  var out = '<div class="pt-en-wrap"><div class="pt-en-grid" role="img" aria-label="18열 주기율표 위 전기음성도 분포">';
  out += '<div class="pt-gap"></div>';
  for(var gh = 1; gh <= 18; gh++){
    out += '<div class="pt-gh' + (activeG[gh] ? ' pt-gh-on' : '') + '">' + gh + '</div>';
  }
  for(var p = 1; p <= 6; p++){
    out += '<div class="pt-ph">' + p + '</div>';
    for(var g = 1; g <= 18; g++){
      var valid = (p === 1 && (g === 1 || g === 18)) || ((p === 2 || p === 3) && (g <= 2 || g >= 13)) || (p >= 4);
      if(!valid){ out += '<div class="pt-gap"></div>'; continue; }
      var item = byPos[p + ':' + g];
      if(!item){ out += '<div class="pt-cell pt-ghost" aria-hidden="true"></div>'; continue; }
      var t = Math.max(0, Math.min(1, (item.val - 0.7) / 3.3));
      var r = Math.round(231 + (18 - 231) * t);
      var gr = Math.round(242 + (103 - 242) * t);
      var b = Math.round(239 + (93 - 239) * t);
      var tc = t >= 0.56 ? '#fff' : 'var(--ink)';
      out += '<div class="pt-cell pt-hit" style="background:rgb(' + r + ',' + gr + ',' + b + ');color:' + tc + '" title="' + esc(item.sym) + ' \u00B7 전기음성도 ' + esc(item.raw) + '"><span class="pt-sym">' + esc(item.sym) + '</span><span class="pt-val">' + esc(item.raw) + '</span></div>';
    }
  }
  out += '</div><div class="pt-en-legend"><span>낮음 (금속 \u00B7 0.9 Na)</span><span class="pt-en-bar" aria-hidden="true"></span><span>높음 (비금속 \u00B7 4.0 F) \u00B7 우상향 증가</span></div></div>';
  return out;
}
// 수치 비교 열 자동 막대·음영 메타 계산(인덱스·식 표 제외).
function parseTblHeatVal(raw){
  var s = String(raw || '').replace(/\u2212/g, '-').replace(/,/g, '').trim();
  var m = /^\s*[<>~\u2264\u2265\u2248]?\s*([+-]?\d+(?:\.\d+)?)\s*(?:%|°C|K)?\s*$/.exec(s);
  return m ? parseFloat(m[1]) : NaN;
}
function tblHeatCols(head, body, eqTbl){
  if(eqTbl || body.length < 4) return {};
  var skipRe = /^(번호|No\.?|#|장|절|차수|연도|년도|주기|족|단계|순서|횟수|학년|학기|기호|원소)$/i;
  var out = {};
  for(var ci = 1; ci < head.length; ci++){
    if(skipRe.test(String(head[ci] || '').trim())) continue;
    var vals = [], nonEmpty = 0;
    for(var ri = 0; ri < body.length; ri++){
      var cell = String((body[ri] && body[ri][ci]) || '').trim();
      if(!cell) continue;
      nonEmpty++;
      var v = parseTblHeatVal(cell);
      if(isFinite(v)) vals.push(v);
    }
    if(vals.length < 4 || !nonEmpty || vals.length / nonEmpty < 0.75) continue;
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    if(!(max > min)) continue;
    var isSeq = vals.length === body.length && (vals[0] === 0 || vals[0] === 1) && vals.every(function(v, i){ return v === vals[0] + i; });
    if(isSeq) continue;
    out[ci] = {min: min, max: max, hasNeg: min < 0 && max > 0};
  }
  return out;
}
// A pipe is a column separator only outside a complete inline construct.
// An unmatched opener cannot consume the rest of the row.
function tableColumns(line){
  var columns=[],cell='',start=0;
  var token=/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\[\[[^\]\n]*\]\]|(`+)[^`\n]+?\1|\\\||\|/g;
  var match;
  while((match=token.exec(line))){
    cell+=line.slice(start,match.index);
    if(match[0]==='|'){columns.push(cell.trim());cell='';}
    else cell+=match[0]==='\\|'?'|':match[0];
    start=token.lastIndex;
  }
  columns.push((cell+line.slice(start)).trim());
  return columns;
}
function fmtTable(lines, cls){
  var cells = function(l){
    return tableColumns(l.replace(/^\s*\|/, '').replace(/\|\s*$/, ''));
  };
  var head = cells(lines[0]);
  var body = lines.slice(2).map(cells);
  var ptHtml = fmtEnPeriodicTable(head, body);
  if(ptHtml) return ptHtml;
  // 첫 열에서 위아래로 이어진 같은 값은 한 칸으로 합친다(rowspan) — 「대내적 · 대내적 …」처럼 묶음 이름이
  // 되풀이되는 표. 첫 열만 본다: 다른 열의 우연한 같은 값까지 합치면 행의 짝이 흐려진다.
  var span = body.map(function(){ return 1; });
  for(var i = body.length - 1; i > 0; i--){
    if(body[i][0] !== '' && body[i][0] === body[i - 1][0]){ span[i - 1] += span[i]; span[i] = 0; }
  }
  // 왼쪽 위 칸이 비어 있으면 교차표다 — 첫 열은 결과가 아니라 행 분류이므로 머리 칸(th)으로 그린다
  // (2026-10-22 가족 ch90 정체감 2×2 「탐색함 안함은 … 분류로 나온 결과가 아니라 분류잖아」).
  // 왼쪽 위 칸이 「행축 \ 열축」 꼴이면 사선 칸으로 그린다 — 사선 아래 왼쪽이 행축, 위 오른쪽이 열축(전형적인 교차표 머리).
  var diag = /^(.+?)\s+\\\s+(.+)$/.exec(head[0]);
  var rowHead = head[0] === '' || !!diag;
  var cell =function(c, attr){ return rowHead ? '<th scope="row"' + attr + '>' + fmtOne(c) + '</th>' : '<td' + attr + '>' + fmtOne(c) + '</td>'; };
  // 첫 머리가 「식」 · 「공식」 인 식 표(요약 「이 장의 식 | 언제 꺼내나요」 등, 2026-11-24 실측 88개)는 칸을 위로 맞춘다 — tbl-eq 주석.
  var eqTbl = /^(공식|식)$/.test(head[0]);
  var heat = tblHeatCols(head, body, eqTbl);
  return '<table class="tbl' + (eqTbl ? ' tbl-eq' : '') + (cls || '') + '"><thead><tr>' +
    head.map(function(c, ci){
      if(ci === 0 && diag) return '<th class="tbl-diag"><span class="tbl-diag-col">' + fmtOne(diag[2]) + '</span><span class="tbl-diag-row">' + fmtOne(diag[1]) + '</span></th>';
      return '<th>' + fmtOne(c) + '</th>';
    }).join('') +
    '</tr></thead><tbody>' +
    body.map(function(r, ri){
      return '<tr>' + r.map(function(c, ci){
        if(ci === 0 && span[ri] === 0) return '';
        if(ci === 0 && span[ri] > 1) return rowHead ? cell(c, ' rowspan="' + span[ri] + '" class="tbl-group"') : '<td rowspan="' + span[ri] + '" class="tbl-group">' + fmtOne(c) + '</td>';
        if(ci === 0) return rowHead ? cell(c, '') : '<td>' + (eqTbl ? eqTblCell(c) : fmtOne(c)) + '</td>';
        var h = heat[ci];
        if(h){
          var v = parseTblHeatVal(c);
          if(isFinite(v)){
            if(h.hasNeg && v < 0) return '<td class="tbl-heat tbl-heat-neg">' + tblNumCell(c) + '</td>';
            var t = Math.max(0, Math.min(1, (v - h.min) / (h.max - h.min)));
            var pct = t === 0 ? 0 : Math.max(4, Math.round(t * 100));
            var alpha = (0.08 + 0.18 * t).toFixed(3);
            return '<td class="tbl-heat' + (t >= 0.65 ? ' tbl-heat-hi' : '') + '" style="--hm-p:' + pct + '%;--hm-c:rgba(18,103,93,' + alpha + ')">' + tblNumCell(c) + '</td>';
          }
        }
        return '<td>' + tblArrowCell(c, head[ci]) + '</td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody></table>';
}
// 머리말에 「→」가 든 칸(예: 조건 → 근)은 수식 밖 첫 화살표에서 두 줄로 쌓아 가로 압축을 줄인다.
function tblArrowCell(c, headText){
  if(String(headText || '').indexOf('\u2192') < 0) return tblNumCell(c);
  var raw = String(c || ''), spans = [];
  var masked = raw.replace(/\\\((?:(?!\\\)).)*\\\)/g, function(m){ spans.push(m); return '\uE002' + (spans.length - 1) + '\uE003'; });
  var hit = /\s+\u2192\s+/.exec(masked);
  if(!hit) return tblNumCell(c);
  var restore = function(s){ return s.replace(/\uE002(\d+)\uE003/g, function(_, k){ return spans[+k]; }); };
  var left = restore(masked.slice(0, hit.index)).trim();
  var right = restore(masked.slice(hit.index + hit[0].length)).trim();
  if(!left || !right) return tblNumCell(c);
  return fmtOne(left) + '<br><span class="tbl-arrow-sub">\u2192 ' + fmtOne(right) + '</span>';
}
// 숫자 하나뿐인 칸(「0.30」 · 「−1836」)은 한 덩이로 — 칸 overflow-wrap:anywhere 가 좁은 열에서 「0.3 / 0」 으로 숫자를 쪼갰다
//   (응열 12.3 성분 표 x 열, 사용자 2026-12-06 화면 검수). 글 칸은 그대로 anywhere.
function tblNumCell(c){
  return /^\s*[−+-]?\d[\d.,]*\s*$/.test(String(c || '')) ? '<span class="tbl-num">' + fmtOne(c) + '</span>' : fmtOne(c);
}
// 식 표의 식 칸 — 칸 폭은 내용에 맞추고(CSS .tbl-eq), 식 하나가 EQ_TBL_STACK_CHARS 를 넘으면 등호 앞에서 「= …」 줄로 쌓아 그 식 하나가
//   칸 폭을 다 먹지 않게 한다(사용자 2026-11-24 「얘네는 두줄로 하는게 맞아보여 · 언제 꺼내나요를 좀 더 좌측으로 붙여도 되잖아 유동적으로」).
//   30 은 고른 값: 실측 2026-11-24 식 표 식 칸 543개 중 중앙 12 · 90% 25 · 최대 50(eqDisplayWidth) — 90% 위만 쌓는다.
//   못 보는 것: 수식이 둘 이상 든 칸(「\(a\), \(b\)」) — 한 식이 아니라 그대로 둔다.
var EQ_TBL_STACK_CHARS = 30;
function eqTblCell(c){
  var m = /^\\\(((?:(?!\\\(|\\\)).)*)\\\)$/.exec(String(c || '').trim());
  if(!m || eqDisplayWidth(m[1]) <= EQ_TBL_STACK_CHARS) return fmtOne(c);
  var parts = splitTopEquals(m[1]);
  if(parts.length < 2 || parts.some(function(p){ return !p.trim(); })) return fmtOne(c);
  return '<span class="eqtbl-stack">' + fmtOne('\\(' + parts[0].trim() + '\\)') + parts.slice(1).map(function(p){
    return '<span class="eqtbl-cont">' + fmtOne('\\(= ' + p.trim() + '\\)') + '</span>';
  }).join('') + '</span>';
}
// ★★ 비교 지도 `:::cmp` (신설 2026-11-22, G2C-002 ② · SYS-20261118-COMPARE-MAP) — 항목(열) × 견줄 축(행) 격자.
//   문법: 첫 줄 `:::cmp` · `> ` 줄은 캡션 · 캡션 아닌 첫 줄은 머리(`모서리 이름 | 항목 | 항목 …`) · 나머지 줄은 축(`축 | 칸 | 칸 …`).
//   칸 머리 `+:` 는 그 축에서 유리(초록 바탕 · 굵게), `-:` 는 불리(붉은 바탕). 값 칸이 하나뿐인 축은 항목 전체에 걸친다(공통점).
//   표(`| … |`)와 가르는 것은 줄 양끝 `|` 가 없다는 것이다. 칸 자르기는 `\( \)` · `[[ ]]` 안의 `|` 를 건너뛴다
//   (파이썬 짝 checks_content.compare_cells · 문법 검사 compare_block_issues).
function fmtCmp(lines, cls){
  var cut = tableColumns;
  var cap = [], rows = [], marked = false;
  lines.slice(1).forEach(function(l){
    if(/^\s*>/.test(l)) cap.push(l.replace(/^\s*>\s?/, ''));
    else rows.push(cut(l));
  });
  var head = rows.shift() || [''], n = head.length - 1;
  var cell = function(c){
    var m = /^([+-]):\s*([\s\S]*)$/.exec(c);
    if(!m){
      if(/(?:^|\s)[+-]:\s+/.test(c)){
        marked = true;
        return '<td>' + fmtOne(c).replace(/(^|[\s,(])([+-]):\s+([^),;|<]+)/g, function(_, pre, sgn, body){
          return pre + '<span class="' + (sgn === '+' ? 'cmp-up' : 'cmp-dn') + '">' + body.trim() + '</span>';
        }) + '</td>';
      }
      return '<td>' + fmtOne(c) + '</td>';
    }
    marked = true;
    return '<td class="' + (m[1] === '+' ? 'cmp-up' : 'cmp-dn') + '">' + fmtOne(m[2]) + '</td>';
  };
  var body = rows.map(function(r){
    return '<tr><th scope="row" class="cmpax">' + fmtOne(r[0]) + '</th>' + (r.length === 2 && n > 1 ?
      '<td class="cmp-all" colspan="' + n + '">' + fmtOne(r[1]) + '</td>' : r.slice(1).map(cell).join('')) + '</tr>';
  }).join('');
  return '<div class="cmpv' + (cls || '') + '">' + cap.map(function(c){ return '<div class="mxcap">' + fmtOne(c) + '</div>'; }).join('') +
    '<div class="cmpw"><table class="cmp"><thead><tr><th scope="col" class="cmpk">' + fmtOne(head[0]) + '</th>' +
    head.slice(1).map(function(h){ return '<th scope="col" class="cmpi">' + fmtOne(h) + '</th>'; }).join('') +
    '</tr></thead><tbody>' + body + '</tbody></table></div>' +
    (marked ? '<div class="cmpleg"><span class="cmp-up">유리</span><span class="cmp-dn">불리</span>그 축에서 견줄 때</div>' : '') + '</div>';
}
// `cls` 는 **단락 단위 변경 표시**용이다(빌드의 `_changedParas`). 안 주면 종전과 완전히 같다.
// 디스플레이 식 한 줄 — 끝의 \tag{5-34} 는 떼어 오른쪽 번호로 둔다(2026-11-23 EQ-TEXTBOOK-TAG, 교재 식 번호와 같은 식에만 붙인다).
// 식 줄 div 하나 — `\qquad` 로 나란히 둔 별개 식이면 조각마다 덩이(fm-part)로 둬서, 좁으면 식 중간이 아니라 조각 경계에서
//   다음 줄로 통째 내려간다. 공식 카드(renderMathLines)에만 있던 것을 본문 식 상자 · 전개 줄 · 예제 답 줄에도(사용자 2026-11-28
//   기공 ch21 「…sin φ, r = 」 에서 꺾임 「이런거 좀 안끊기게좀 하라고 … 맨 밑으로 내려서 r= ~ 이렇게 하라니까」).
function fmathLineDiv(tex, cls){
  var qp = /\\tag\{/.test(tex) ? null : qquadEqParts(tex);
  if(qp) return '<div class="' + cls + ' fmath-multi">' + qp.map(function(p){ return '<span class="fm-part">' + renderMath(p) + '</span>'; }).join('') + '</div>';
  return '<div class="' + cls + '">' + fmathLine(tex) + '</div>';
}
function fmathLine(tex){
  var m = /\\tag\{([^{}]*)\}\s*$/.exec(tex);
  if(!m){
    var ch = (typeof chainEqHtml === 'function' && typeof splitTopEquals === 'function' && splitTopEquals(tex).length >= 3) ? chainEqHtml(tex) : null;
    return ch || renderMath(tex);
  }
  return '<span class="feq">' + renderMath(tex.slice(0, m.index)) + '</span><span class="ftag">(' + esc(m[1]) + ')</span>';
}
function fmtDetail(lines, cls){
  var title = lines[0].replace(/^\s*:::detail\s*/, '').trim() || '자세한 설명';
  var rest = lines.slice(1);
  var parts = [], buf = [], mode = '';
  var flush = function(){
    if(!buf.length) return;
    if(mode === 'ul'){
      parts.push('<ul>' + buf.map(function(x){ return '<li>' + fmtOne(x.replace(/^\s*-\s+/, '')) + '</li>'; }).join('') + '</ul>');
    }else if(mode === 'tbl'){
      parts.push(fmtBlock(buf.join('\n'), ''));
    }else{
      parts.push(buf.map(function(x){ return '<p>' + fmtOne(x) + '</p>'; }).join(''));
    }
    buf = []; mode = '';
  };
  rest.forEach(function(l){
    var m = /^\s*-\s+/.test(l) ? 'ul' : (/^\s*\|/.test(l) ? 'tbl' : 'p');
    if(mode && mode !== m) flush();
    mode = m; buf.push(l);
  });
  flush();
  return '<details data-detail-source="' + encodeURIComponent(parts.join('')) + '" class="inline-detail' + (cls || '') + '"><summary class="inline-detail-sum"><span class="inline-detail-tag">자세한 설명</span><span class="inline-detail-title">' + fmtOne(title) + '</span></summary><div class="inline-detail-body">' + parts.join('') + '</div></details>';
}
function fmtBlock(raw, cls){
  var lines = String(raw).split('\n').filter(function(l){ return l.trim() !== ''; });
  if(lines.length && /^\s*:::detail(?:\s|$)/.test(lines[0])) return fmtDetail(lines, cls);
  if(lines.length && /^\s*:::cmp(?:\s|$)/.test(lines[0])) return fmtCmp(lines, cls);
  // 전개 줄 「:::chain」(2026-11-23, 사용자 「위에 2줄은 파란색 테두리 없이 그냥 일반색으로 · 주요 식만 파란 테두리」) — 앞 식에서 결과로
  //   가는 걸음을 상자 없이 보인다. 식 줄과 「> 」 설명 줄. 결과 식은 다음 단락(디스플레이 수식 상자)이 맡는다.
  if(lines.length && /^\s*:::chain(?:\s|$)/.test(lines[0])){
    return '<div class="fchain' + (cls || '') + '">' + lines.map(function(l){
      var body = l.replace(/^\s*:::chain\s*/, '').trim();
      if(!body) return '';
      // 설명 줄의 「 — 」 는 「앞 줄 설명 — 다음 걸음 예고」 두 몫의 경계라 줄을 바꾸고 줄표는 지운다(사용자 2026-11-24 유체 ch05 Bernoulli
      //   유도 「이렇게 두줄이 좀 더 낫지 않나」). 데이터는 그대로 둔다 — 전 과목 전개 줄이 함께 바뀐다. 수식 안의 줄표는 건드리지 않는다.
      var cap = function(t){
        var ms = [], masked = t.replace(/\\\((?:(?!\\\)).)*\\\)/g, function(x){ ms.push(x); return '' + (ms.length - 1) + ''; });
        return masked.split(/\s+—\s+/).map(function(p){
          return fmtOne(p.replace(/(\d+)/g, function(_, k){ return ms[+k]; }));
        }).join('<br>');
      };
      if(/^(&gt;|>)/.test(body)) return '<div class="fchain-cap">' + cap(body.replace(/^(&gt;|>)\s?/, '')) + '</div>';
      var m = /^\\\(([\s\S]*)\\\)$/.exec(body);
      return m ? fmathLineDiv(m[1], 'fchain-line mono') :'<div class="fchain-cap">' + cap(body) + '</div>';
    }).join('') + '</div>';
  }
  // 행렬 조작 상자(2026-11-20) — 첫 줄이 `:::mx` 인 단락. `> ` 줄은 설명, 나머지 줄은 사슬 하나씩(renderMath 의 `:::mx` 주석이 문법 정본).
  //   `?? 답` 줄이 있으면 개념 바로 뒤에 붙는 짧은 예제다 — 머리에 「예제」, 답은 접어 둔다(사용자 2026-11-20 「절 중에서도
  //   중요한 개념 단위는 각각으로 예제 하나씩 붙여 · A23의 성분 뭐냐 같은거 간단한 예제」). 답 줄에 mat( 가 있으면 사슬로 그린다.
  if(lines.length && /^\s*:::mx(?:\s|$)/.test(lines[0])){
    // ★ `??` 줄부터 상자 끝까지가 답이다(2026-11-24) — 풀이를 식 한 줄씩 적는다. 줄 전체가 \( … \) 면 식 줄,
    //   mat( · det( 면 행렬 사슬, 나머지는 말 줄. 옛 꼴(답 한 줄)도 그대로 된다.
    //   사용자 「이런거 산문으로하지마 · 수학과목인데 왜 풀이를 안적지 · 간단한 예제여도 연습용인데」(SYS-20261124-MX-ANSWER-PROSE).
    var ansAt = -1;
    lines.some(function(l, k){ if(/^\s*\?\?\s/.test(l.replace(/^\s*:::mx\s*/, ''))){ ansAt = k; return true; } return false; });
    var isTry = ansAt >= 0;
    var mxAnsLine = function(a){
      if(/(^|[^A-Za-z\\])(mat|det)\(/.test(a)) return '<div class="mxline mono">' + renderMath(':::mx ' + a) + '</div>';
      var fm = /^\s*\\\(([\s\S]*)\\\)\s*$/.exec(a);
      if(fm){
        var qsplit = typeof splitQuadCalcEqs === 'function' ? splitQuadCalcEqs(fm[1]) : null;
        if(qsplit) return qsplit.map(function(p){ return fmathLineDiv(p, 'fmath-line mxstep'); }).join('');
        return fmathLineDiv(fm[1], 'fmath-line mxstep');
      }
      return '<div class="mxcap">' + fmtOne(a) + '</div>';
    };
    var mxAnsMathInner = function(a){
      if(/(^|[^A-Za-z\\])(mat|det)\(/.test(a)) return null;
      var fm = /^\s*\\\(([\s\S]*)\\\)\s*$/.exec(a);
      if(!fm) return null;
      var inner = fm[1].trim();
      if(!inner || /\\tag\{/.test(inner) || qquadEqParts(inner)) return null;
      return inner;
    };
    var splitFirstRel = function(src){
      var depth = 0;
      for(var i = 0; i < src.length; i++){
        var c = src.charAt(i);
        if(c === '\\'){
          if(depth === 0){
            var mRel = /^\\(?:approx|equiv|neq|le|ge)(?![A-Za-z])/.exec(src.slice(i));
            if(mRel){
              var lhs = src.slice(0, i).trim(), rhs = src.slice(i).trim();
              if(lhs && rhs) return {lhs: lhs, rhs: rhs};
            }
          }
          i++;
          continue;
        }
        if(c === '{' || c === '(' || c === '[') depth++;
        else if(c === '}' || c === ')' || c === ']'){ if(depth > 0) depth--; }
        else if(depth === 0 && (c === '=' || c === '<' || c === '>')){
          var prev = i > 0 ? src.charAt(i - 1) : '', next = src.charAt(i + 1);
          if(c === '=' && (prev === '<' || prev === '>' || prev === '!' || prev === '=' || next === '=')) continue;
          if((c === '<' || c === '>') && next === '=') continue;
          var lhs2 = src.slice(0, i).trim(), rhs2 = src.slice(i).trim();
          if(lhs2 && rhs2) return {lhs: lhs2, rhs: rhs2};
        }
      }
      return null;
    };
    // 답 보기 줄을 공식 · 실제 계산 · 설명 세 무리로 가르고 무리가 바뀌는 자리만 띄운다(사용자 2026-12-04 「공식 / 실제 계산 / 설명
    //   이런 순으로 좀 띄워있어야지」 · 「Tc랑 268이랑 약간 붙어있는게 불편해」).
    // 무엇을 재나: 줄에 수식이 없으면 설명, 수식 안(\mathrm · 첨자 · 지수 걷은 뒤)에 숫자가 있으면 계산, 없으면 공식.
    // 못 보는 것: 기호만으로 쓴 대입 줄(숫자 없는 계산)은 공식으로 센다. 「공식 = 대입 = 값」 사슬 한 줄은 계산으로 센다(사슬 전체를 본다 —
    //   12-04 사용자 「TH와 베타 중간에 위아래 여백」: 머리 식만 보고 공식으로 세어 다음 공식 글 줄과 간격이 안 났다).
    var mxGrp = function(a){
      var maths = String(a).match(/\\\([\s\S]*?\\\)/g);
      if(!maths) return 't';
      var t = maths.join(' ').replace(/\\(?:mathrm|text|operatorname)\{[^}]*\}/g, '').replace(/[_^]\{[^}]*\}/g, '').replace(/[_^]\w/g, '');
      return /\d/.test(t) ? 'c' : 'f';
    };
    var mxPush = function(out, grp, step, html){ out.push(html); grp.push(mxGrp(step)); };
    var mxAnsStepsHtml = function(steps){
      var out = [], grp = [];
      for(var i = 0; i < steps.length; i++){
        var head = mxAnsMathInner(steps[i]);
        if(head && !/^\s*=/.test(head)){
          var cont = [], j = i + 1;
          while(j < steps.length){
            var nxt = mxAnsMathInner(steps[j]);
            if(!nxt || !/^\s*=/.test(nxt)) break;
            cont.push(nxt);
            j++;
          }
          if(cont.length){
            // ★ 가로 · 세로 기준은 하나다(2026-12-03 사용자 「어떨때 세로 병기 해야하고 어떨때 가로병기 해야할지를 기준을 명확히」 ·
            //   SYS-20261203-MX-CHAIN-ONE-LINE): 사슬은 한 줄로 그리고, 상자 폭을 넘칠 때만 「=」 앞에서 세로로 쌓는다(chainEqHtml · fitEqChain).
            //   데이터가 원식 줄과 「= 대입」 줄로 미리 갈라 두었어도 한 사슬로 이어 같은 자로 잰다 — 옛 꼴은 줄 수와 상관없이 늘 세로였다.
            //   한 사슬로 못 읽는 것(쉼표 나열 · 산문)만 아래 옛 세로 칸으로 간다.
            var joined = typeof chainEqHtml === 'function' ? chainEqHtml(head + ' ' + cont.join(' ')) : null;
            if(joined && joined.indexOf('eqchain-fit') > 0){
              mxPush(out, grp, steps.slice(i, j).join(' '), '<div class="fmath-line mxstep">' + joined + '</div>');
              i = j - 1;
              continue;
            }
            var rel = splitFirstRel(head);
            var rows = rel ? [{l: rel.lhs, r: rel.rhs}].concat(cont.map(function(c){ return {l: '', r: c}; }))
              : [{l: head, r: cont[0]}].concat(cont.slice(1).map(function(c){ return {l: '', r: c}; }));
            mxPush(out, grp, steps.slice(i, j).join(' '), '<div class="fmath-line mxstep"><div class="eqchain">' + rows.map(function(row){
              return '<span class="eqchain-l">' + (row.l ? renderMath(row.l) : '') + '</span>'
                + '<span class="eqchain-r">' + renderMath(row.r) + '</span>';
            }).join('') + '</div></div>');
            i = j - 1;
            continue;
          }
        }
        mxPush(out, grp, steps[i], mxAnsLine(steps[i]));
      }
      return out.map(function(h, k){ return k && grp[k] !== grp[k - 1] ? h.replace('class="', 'class="mxg-gap ') : h; }).join('');
    };
    return '<div class="mxv' + (isTry ? ' mxtry' : '') + (cls || '') + '">' + (isTry ? '<span class="mxtryh">예제</span>' : '') + lines.map(function(l, k){
      var body = l.replace(/^\s*:::mx\s*/, '');
      if(isTry && k > ansAt) return '';
      if(!body.trim()) return '';
      if(k === ansAt){
        var steps = [body.replace(/^\s*\?\?\s*/, '')].concat(lines.slice(ansAt + 1)).filter(function(a){ return a.trim(); });
        return '<details class="mxans"><summary>답 보기</summary>' + mxAnsStepsHtml(steps) + '</details>';
      }
      if(/^\s*&gt;|^\s*>/.test(body)) return '<div class="mxcap">' + fmtOne(body.replace(/^\s*>\s?/, '')) + '</div>';
      return '<div class="mxline mono">' + renderMath(':::mx ' + body) + '</div>';
    }).join('') + '</div>';
  }
  var isTable = lines.length > 2 &&
    lines.every(function(l){ return /^\s*\|.*\|\s*$/.test(l); }) &&
    /^\s*\|[\s:|-]+\|\s*$/.test(lines[1]);
  if(isTable) return fmtTable(lines, cls);
  var isList = lines.length > 1 && lines.every(function(l){ return /^\s*-\s+/.test(l); });
  // 두 칸 이상 들여쓴 `- ` 줄은 바로 위 머리 항목의 하위 항목이다(한 단계만, 2026-10-22 가족 ch90 「돈과 행복 ─ 기여 / ㅣ─ 한계」).
  if(isList){
    var items = [];
    lines.forEach(function(l){
      var body = fmtOne(l.replace(/^\s*-\s+/, ''));
      if(/^\s{2,}-/.test(l) && items.length) items[items.length - 1].sub.push(body);
      else items.push({head: body, sub: []});
    });
    return '<ul class="tlist' + (cls || '') + '">' + items.map(function(it){
      return '<li>' + it.head + (it.sub.length ? '<ul class="tlist-sub">' + it.sub.map(function(b){
        return '<li>' + b + '</li>'; }).join('') + '</ul>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  // 번호 목록 (신설 2026-08-06) — 순서가 뜻을 갖는 절차. 불릿으로 쓰면 순서가 선언되지
  // 않아 본문에 '압축액 → 포화액 → …' 같은 줄을 따로 붙여야 했다(ch03 §2 실측).
  var isOList = lines.length > 1 && lines.every(function(l){ return /^\s*\d+\.\s+/.test(l); });
  if(isOList) return '<ol class="tlist' + (cls || '') + '">' + lines.map(function(l){
    return '<li>' + fmtOne(l.replace(/^\s*\d+\.\s+/, '')) + '</li>';
  }).join('') + '</ol>';
  // 본문 안의 디스플레이 수식 (신설 2026-08-06) — 줄 전체가 인라인 수식뿐인 블록.
  // 그동안 본문에는 식을 띄워 놓을 수단이 아예 없어서(단일 \n 은 <p> 안에서 접힌다)
  // AGENTS 표기 규약의 '수식 계산 예시 → 줄바꿈 정렬된 단계' 를 지킬 방법이 없었다.
  // 조판은 유도 카드와 같은 `.fmath` 를 쓴다 — 같은 식이 자리마다 달라 보이면 안 된다.
  // 줄 전체가 **수식 하나**일 때만 — `\(εz\): \(값\)` 처럼 두 식 사이에 글이 낀 「이름: 값」 줄을 식 상자로
  // 감싸 배경이 들어갔다(2026-10-10 응고 ch11 q06 「뭔 수식마냥 배경 넣었냐 그냥 수치인데」).
  var isMath = lines.length > 0 && lines.every(function(l){ return /^\s*\\\((?:(?!\\\)).)*\\\)\s*$/.test(l); });
  if(isMath) return '<div class="fmath mono' + (cls || '') + '">' + lines.map(function(l){
    return fmathLineDiv(l.trim().replace(/^\\\(/, '').replace(/\\\)$/, ''), 'fmath-line');
  }).join('') + '</div>';
  // 굵은 글 한 줄뿐인 단락은 아래 묶음의 머리말이다 — 아래와 붙고 위 묶음과는 벌어진다(.lead-label CSS,
  // 2026-10-08 유체 ch02 요약 「남는 것 셋 … 사이는 여백이 좀 적어야 하고 · 판정선은 내용이 달라지잖아 여백이 더」).
  var lead = lines.length === 1 && /^\s*\*\*[^*]+\*\*\s*$/.test(lines[0]);
  var pcls = (lead ? 'lead-label' : '') + (cls ? (lead ? ' ' : '') + String(cls).replace(/^\s+/, '') : '');
  return '<p' + (pcls ? ' class="' + pcls + '"' : '') + '>' + fmtOne(raw) + '</p>';
}
// ★ V2 수식 그리기(빌드 --engine=v2 일 때만 window.__V2) — docs/2026-11-26-V2-브리핑.md.
//   수식 정규화(슬래시 분수 · KaTeX 어휘)는 빌드의 tools/v2/mathc.py 가 이미 끝냈고, 여기서는 KaTeX 로 그리기만 한다.
//   빈칸 자리표만 화면 기능이라 여기서 바꾼다: `___BLANK_n___` → 정답 보기 단추, `___@BLANK_n___` → 앞 칸 값 거울.
//   행렬 DSL(mat( · det()은 KaTeX 에 없는 화면 기능(피벗 · 줄 긋기 · 축 이름)이라 옛 renderMath 가 그대로 그린다.
// 단위 조판(2026-12-03 사용자 「단위간의 곱은 중간점 · 숫자랑 단위 사이에 반여백」) — KaTeX 는 수식 모드라 빈칸 답 「30.0 kg/kmol」 의
//   띄어쓰기를 먹어 「30.0kg/kmol」 로 붙였고, \mathrm{kJ/(kg\,K)} 는 곱을 얇은 칸으로만 그렸다(같은 화면 kJ/(kg·K) 와 어긋남).
//   ⑴ 숫자 뒤 「공백 · \  · \;」 + 단위(맨 \text{…} 포함)는 숫자 + 반 칸(\,) + 곧은 글자 단위로 ⑵ 단위 안의 곱(\, · · · ⋅)은 \cdot 으로.
//   단위로 보는 것: 아래 UNIT 어휘로 시작하는 낱말. 한 글자 단위(m · s · K · N · J · W · V · A · L · g)는 식 끝이나 쉼표 · 괄호 앞일 때만 —
//   「2 m g」 처럼 변수 곱이 단위로 읽히지 않게. 못 보는 것: 어휘 밖 단위(그대로 둔다) · 숫자 없이 홀로 쓴 단위.
var V2_UNIT_HEAD = '(?:k?mol|kmol|[kMGm]?Pa|bar|atm|[kM]?J|[kM]?W|[kmcμ]?m|[km]?g|kg|kN|N|°C|°F|K|R|s|min|h|Hz|rpm|L|mL|V|kV|mA|A|Ω|kΩ|lbf|lbm|ft|in|psi|Btu|kWh|cal|kcal)';
var V2_UNIT_RE = new RegExp('(\\d)(?:\\s+|\\\\ |\\\\;|\\\\quad)(?:\\\\text\\{(' + V2_UNIT_HEAD + '[^{}]*)\\}|\\\\mathrm\\{(' + V2_UNIT_HEAD + '[^{}]*)\\}|(' + V2_UNIT_HEAD + '(?:\\^(?:\\{-?\\d+\\}|-?\\d+)|[\\/\u00B7\u22C50-9()\\-]|[A-Za-z\u03A9\u00B0])*))(?![A-Za-z{^_])', 'g');
var V2_UNIT_ONLY_RE = new RegExp('^' + V2_UNIT_HEAD + '(?:[\\s\\/\u00B7\u22C5^0-9()\\-]|\\\\,|[A-Za-z\u03A9\u00B0])*$');
function v2UnitBody(u){
  return u.replace(/([A-Za-z)])\s+([A-Za-z(])/g, '$1\u00B7$2').replace(/(?:\s*(?:\\,|\\cdot(?![A-Za-z])|\u00B7|\u22C5)\s*)+/g, '\\cdot ');
}
function v2Units(t){
  // 문장형 \text{…}(한글 포함 또는 단독 단위가 아닌 글)은 마스킹해 내부 숫자+단위에 \mathrm 이 끼어들지 않게 한다(2026-12-07).
  var textHold = [];
  t = t.replace(/\\text\{([^{}]*)\}/g, function(m, body){
    if(/[\uAC00-\uD7A3]/.test(body) || !V2_UNIT_ONLY_RE.test(body.trim())){
      textHold.push(m);
      return '\uE006' + (textHold.length - 1) + '\uE007';
    }
    return m;
  });
  t = t.replace(V2_UNIT_RE, function(m, d, inText, inRm, bare, off, all){
    if(off > 0 && all.charAt(off - 1) === '_') return m;   // 첨자 숫자(p_0 A^*)는 수치가 아니라 변수 첨자다
    var u = inText || inRm || bare;
    if(bare && /^(?:m|s|K|N|J|W|V|A|L|g|R|h)$/.test(u) && !/^\s*(?:$|[,)\]}]|\\\))/.test(all.slice(off + m.length))) return m;
    return d + '\\,\\mathrm{' + v2UnitBody(u) + '}';
  });
  t = t.replace(/\\mathrm\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, function(m, body){
    return /\\,|\u00B7|\u22C5/.test(body) ? '\\mathrm{' + v2UnitBody(body) + '}' : m;
  });
  return textHold.length ? t.replace(/\uE006(\d+)\uE007/g, function(_, i){ return textHold[Number(i)]; }) : t;
}
// KaTeX 기본 글리프 둘을 바꾼다(2026-12-03 Playwright 렌더 대조).
//   ⑴ \ne · \neq · ≠ — KaTeX 는 「=」 위에 \not 사선을 겹쳐 그려 첨자 크기(Σ 아래 n≠0)에서 사선이 비껴 「대충 그은」 꼴이 됐다
//      (공수2 ch12 사용자 12-01). KaTeX 글꼴엔 U+2260 이 없어 \char 로 부르면 시스템 수학 글꼴의 한 글자 ≠ 가 나온다.
//   ⑵ \vec — KaTeX 화살표는 글자 폭보다 짧은 악센트라 V · F 위에서 반쯤만 덮고, \vec{AB} 같은 두 글자 위에선 더 짧다
//      (유체 ch04 사용자 11-02 「벡터 화살표는 길이가 작지」). \overrightarrow 는 인자 폭만큼 늘어난다.
//   못 보는 것: 시스템에 수학 기호 글꼴이 없는 기기의 ≠ 모양.
var V2_GLYPH_MACROS = {'\\neq': '\\mathrel{\\char"2260}', '\\ne': '\\mathrel{\\char"2260}', '\\vec': '\\overrightarrow{#1}'};
function v2BraceEnd(s, at){
  if(s.charAt(at) !== '{') return -1;
  for(var d = 0, k = at; k < s.length; k++){
    var ch = s.charAt(k);
    if(ch === '\\'){ k++; continue; }
    if(ch === '{') d++;
    else if(ch === '}'){ d--; if(d === 0) return k; }
  }
  return -1;
}
function v2ReplaceOuterBlanks(escaped){
  return String(escaped).replace(/___(@?)([A-Z0-9_]+)___/g, function(m, at, id){
    return at
      ? '<span class="blankmirror" data-mirror-id="' + id + '">빈칸 ' + id.replace('BLANK_', '') + ' 값</span>'
      : '<span role="button" tabindex="0" class="blankbtn" data-blank-id="' + id + '" onclick="openBlank(this,\'' + id + '\')" title="정답 보기">___</span>';
  });
}
function v2Katex(tex, flat){
  // 부르는 자리 몇 곳은 바깥 \( \) 만 벗긴 「식, 산문, 식」 덩이를 넘긴다(옛 renderMath 는 구분자를 지우고 통째로 그렸다).
  //   첫 구분자가 \) 면 식으로 시작한 것, 마지막이 \( 면 식으로 끝난 것 — 짝을 맞춰 식만 KaTeX, 산문은 글자로.
  //   닫는 \) 뒤 꼬리 산문 등에 놓인 ___BLANK_n___ / ___@BLANK_n___ 자리표도 누락 없이 빈칸 단추·거울로 치환한다.
  if(/\\[()]/.test(tex)){
    var first = tex.search(/\\[()]/), lastO = tex.lastIndexOf('\\('), lastC = tex.lastIndexOf('\\)');
    var s = (tex.charAt(first + 1) === ')' ? '\\(' : '') + tex + (lastO > lastC ? '\\)' : '');
    var out = '', pos = 0, re = /\\\(([\s\S]*?)\\\)/g, m;
    while((m = re.exec(s))){
      out += v2ReplaceOuterBlanks(esc(s.slice(pos, m.index))) + v2Katex(m[1], flat);
      pos = re.lastIndex;
    }
    return out + v2ReplaceOuterBlanks(esc(s.slice(pos)));
  }
  if(!flat && typeof document!=='undefined' && document.readyState==='loading' &&
      (typeof currentPage==='undefined' || !currentPage) && !window.fillingMath && !tex.includes('___') &&
      document.getElementById('theoryList') && window.IntersectionObserver){
    return '<span class="deferred-eq" data-eq="'+esc(tex)+'">'+esc(tex)+'</span>';
  }
  var slots = [];
  var t = tex.replace(/___(@?)([A-Z0-9_]+)___/g, function(m, at, id){
    slots.push({mirror: !!at, id: id});
    return '\\htmlId{v2slot-' + (slots.length - 1) + '}{\\square}';
  });
  t = t.replace(/\\'/g, "'");
  while(t.indexOf('\\cancelto{') >= 0){
    var ci = t.indexOf('\\cancelto{'), ca1 = v2BraceEnd(t, ci + 9);
    if(ca1 < 0 || t.charAt(ca1 + 1) !== '{') break;
    var cb1 = v2BraceEnd(t, ca1 + 1);
    if(cb1 < 0) break;
    t = t.slice(0, ci) + '\\underbrace{\\cancel{' + t.slice(ca1 + 2, cb1) + '}}_{' + t.slice(ci + 10, ca1) + '}' + t.slice(cb1 + 1);
  }
  // 납작 모드(flat): \left … \right 는 KaTeX 에서 한 덩이라 그 안에서는 줄이 안 접힌다 — 글자를 0.7em 까지 줄여도 넘친 식만
  //   v2Fit 이 고정 크기 괄호(\bigl · \bigr)로 바꿔 다시 그린다. 그러면 괄호 안 + · = 자리에서 접힌다(2026-11-26 V2 전수 375px 잔여 16건).
  // 첨자 안 분수(2026-11-29 사용자 「지수너무작아지네」, 기공 복습판 22장 L = C^{1/n} V^{(n-1)/n}): KaTeX 는 첨자(scriptstyle) 안
  //   \frac 의 분자 · 분모를 scriptscriptstyle(밑글자의 50 %)로 한 단계 더 줄인다. 분자 · 분모를 \scriptstyle 로 올려
  //   첨자 글자와 같은 크기(70 %)로 둔다. 지수 앞 단항 −(e^{-in\pi x/2} · e^{-\frac{...}{...}}, 공수2 ch12 12-01)는
  //   scriptstyle 에서 획이 흐려져 v2-exp-minus 로 보강한다. 못 보는 것: 첨자 안 첨자 안 분수(두 겹)는 그대로.
  t = t.replace(/([\^_])\{((?:[^{}]|\{[^{}]*\})*)\}/g, function(m, op, body){
    var b = body.replace(/\\(?:d|t)?frac\{([^{}]*)\}\{([^{}]*)\}/g, function(_f, a, d){
      var aa = a.trim(), dd = d.trim();
      var na = /[+\-−]/.test(aa) && !/^\(.*\)$/.test(aa) ? '(' + aa + ')' : aa;
      var nd = /[+\-−\s]/.test(dd) && !/^\(.*\)$/.test(dd) ? '(' + dd + ')' : dd;
      return na + '/' + nd;
    });
    if(op === '^'){
      b = b.replace(/(^|[({=+\s,])-/g, '$1\\htmlClass{v2-exp-minus}{-}');
    }
    return op + '{' + b + '}';
  });
  t = v2Units(t);
  t = t.replace(/(\\[,;:! ])\s*([\^_])/g, '$1{}$2');
  t = t.replace(/((?:^|[^\\])(?:\\\\)*)%/g, '$1\\%').replace(/((?:^|[^\\])(?:\\\\)*)\$/g, '$1\\$');
  var lr = /\\(left|right)(?![A-Za-z])/.test(t);
  if(flat && lr){
    t = t.replace(/\\(left|right)\s*\.(?![A-Za-z])/g, '').replace(/\\left(?![A-Za-z])/g, '\\bigl').replace(/\\right(?![A-Za-z])/g, '\\bigr');
  }
  var K = (typeof katex !== 'undefined' && katex) || (typeof window !== 'undefined' && window.katex);
  if(!K) return '<span class="v2err">' + esc(tex) + '</span>';
  var html;
  try {
    // \displaystyle — 옛 뷰어는 글줄 안 분수도 위아래 크게 그렸다(사용자 「분수 위아래」 · 메모리 「어떤 산출물이든 리포 조판」).
    //   KaTeX 기본(글줄 안 = textstyle)은 분수를 작게 접어 2026-11-26 대조에서 읽기 어려웠다.
    html = K.renderToString('\\displaystyle ' + t, {throwOnError: false, strict: 'ignore', trust: true, output: 'html',
                                    macros: Object.assign({}, V2_GLYPH_MACROS, window.__V2_MACROS || {})});
  } catch(e){
    return '<span class="v2err">' + esc(tex) + '</span>';
  }
  var wrapOpen = (lr && !flat) ? '<span class="v2lr" data-v2tex="' + esc(tex) + '">' : '';
  html = html.replace(/>([^<]*[\u2212\u00b1\u2213\u2192\u2190][^<]*)</g, function(_, txt){
    return '>' + txt.replace(/([\u2212\u00b1\u2213\u2192\u2190])/g, '<span class="k-thin-op">$1</span>') + '<';
  });
  return wrapOpen + html.replace(/(<span[^>]*)id="v2slot-(\d+)"([^>]*>)<span class="mord amsrm">□<\/span>/g, function(m, a, k, b){
    var s = slots[Number(k)];
    if(!s) return m;
    return a + b + (s.mirror
      ? '<span class="blankmirror" data-mirror-id="' + s.id + '">빈칸 ' + s.id.replace('BLANK_', '') + ' 값</span>'
      : '<span role="button" tabindex="0" class="blankbtn" data-blank-id="' + s.id + '" onclick="openBlank(this,\'' + s.id + '\')" title="정답 보기">___</span>');
  }) + (wrapOpen ? '</span>' : '');
}

// v2Fit 의 마지막 수단 — 상자 안 \left … \right 식을 납작 모드로 다시 그린다(한 번만).
function v2Flatten(el){
  var lrs = el.querySelectorAll('.v2lr[data-v2tex]');
  for(var i = 0; i < lrs.length; i++){
    var span = document.createElement('span');
    span.innerHTML = v2Katex(lrs[i].dataset.v2tex, true);
    lrs[i].replaceWith.apply(lrs[i], Array.prototype.slice.call(span.childNodes));
  }
  return lrs.length > 0;
}

function fmtText(raw){
  // 널 가드 — 없으면 String(undefined) 가 화면에 그대로 'undefined' 로 찍힌다.
  // 열린 날 2026-08-06: 동역학 유도 카드 제목이 그렇게 나갔다(데이터가 name 대신 title).
  // renderMath 는 같은 자리에 이 가드가 있었는데 여기만 없어 한 파일 안에서 갈려 있었다.
  // ★ 이건 두 번째 방어선일 뿐이다 — 필드 누락 자체는 빌드 C38(derivation_shape_issues)이 막는다.
  //   가드만 두면 빈 화면이 조용해질 뿐이라 둘을 함께 둔다.
  if(raw === null || raw === undefined) return '';
  // 이름표 둘을 가운데점으로 잇던 줄은 문단으로 가른다(renderMath 의 LABEL_DOT_SPLIT 과 같은 식 — 회귀 렌더러가 이 함수만 떼어 돌려 여기 다시 적는다).
  var parts = String(raw).replace(/\s+·\s+(?=(?:구할 것|주어진 조건|주어진 것|조건|가정)\s?:)/g, '\n\n').split(/\n{2,}/);
  if(parts.length === 1 && !/^\s*-\s+/.test(parts[0]) && !/^\s*:::mx(?:\s|$)/.test(parts[0]) && !/^\s*:::cmp(?:\s|$)/.test(parts[0]) && !/^\s*:::chain(?:\s|$)/.test(parts[0]) && !/^\s*\|[^\n]*\|\s*\n/.test(parts[0])) return fmtOne(parts[0]);
  // ★ map 에 fmtBlock 을 **바로 넘기지 않는다** — map 은 두 번째 인자로 인덱스를 주므로
  //   `cls` 자리에 숫자가 들어간다(단락 표시를 붙이면서 생긴 함정. 회귀가 이 형태를 막는다).
  return parts.map(function(p){ return fmtBlock(p); }).join('');
}

//@section eq1
// ★ 긴 연쇄식은 등호에서 줄을 바꿔 세로로 맞춘다 (2026-11-23, 유체 ch06 — 사용자 「식 애매하게 넘어가면 다음 줄로 보내던가 ·
//   F = ρw … / = ρw … / = 1000 × … / = ~~ 이렇게 해도 되잖아」 · 공식 카드 「얘는 또 왜 한줄이 아니고 2줄로」).
//   재는 것: 최상위(중괄호 · 괄호 밖) 등호로 가른 조각 수 · 그린 뒤의 실제 폭. 조각 3개 이상(등호 둘 이상)은 일단 한 줄
//   (eqchain-flat)로 그리고, 그 줄이 상자 폭을 넘칠 때(scrollWidth > clientWidth)만 fitEqChain 이 「= …」 줄로 쌓는다 — 폭이 바뀌면 다시 잰다.
//   옛 자는 글자 수 40 문턱이라 상자의 60% 만 쓰는 식도 쌓거나(사용자 2026-11-24 「아 얜 또 왜 두줄이야」) 좁은 화면의 짧은 식은 못 쌓았다.
//   조각 2개(등호 하나)는 쌓지 않고 좌변 | 우변 두 칸으로 두어, 꺾이더라도 우변 칸 안에서 꺾인다(이어지는 줄이 등호 뒤에서 시작).
//   못 보는 것: 숨은 탭 안 식(폭 0) — 보이게 되어 크기가 바뀔 때 ResizeObserver 가 다시 잰다.
function splitTopEquals(src){
  var parts = [], depth = 0, last = 0;
  for (var i = 0; i < src.length; i++) {
    var c = src.charAt(i);
    if (c === '\\') { i++; continue; }
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') depth--;
    else if (c === '=' && depth === 0 && '<>!='.indexOf(src.charAt(i - 1)) < 0 && src.charAt(i + 1) !== '=') {
      parts.push(src.slice(last, i)); last = i + 1;
    }
  }
  parts.push(src.slice(last));
  return parts;
}
// 쉼표로 늘어놓은 주어진 값 줄(「𝒱̇ = 0.0165 m³/s, D₁ = 0.100 m, …」)은 연쇄식이 아니다 — 등호마다 쪼개면 값과 다음 기호가
//   한 줄에 엉킨다(2026-11-23 사용자 「D1 = 0.100m, D2 이거 맞아? · 한 줄로 끼리끼리 모을건 모으라니까」). 최상위 쉼표(숫자 사이 천 단위 쉼표는 뺀다)가
//   있는 줄은 쌓지 않는다.
function hasTopListComma(src){
  var depth = 0;
  for (var i = 0; i < src.length; i++) {
    var c = src.charAt(i);
    if (c === '\\') { i++; continue; }
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0 && !(/\d/.test(src.charAt(i - 1)) && /\d/.test(src.charAt(i + 1)))) return true;
  }
  return false;
}
// 식의 가로 표시 폭(글자 수 어림) — \frac{a}{b} 는 max(a, b), 제어열 · 중괄호 · ^_ · 공백은 뺀다.
function eqDisplayWidth(src){
  var t = String(src), guard = 0, m;
  var re = /\\frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/;
  while ((m = re.exec(t)) && guard++ < 50) {
    var a = m[1].replace(/\\[a-zA-Z]+|[{}^_\s]/g, ''), b = m[2].replace(/\\[a-zA-Z]+|[{}^_\s]/g, '');
    t = t.slice(0, m.index) + new Array(Math.max(a.length, b.length) + 1).join('x') + t.slice(m.index + m[0].length);
  }
  return t.replace(/\\[a-zA-Z]+|[{}^_\s]/g, '').length;
}
//@section eq2
// 한 줄에 `\qquad` 로 나란히 둔 **별개 식**(조각마다 등호) → 조각 목록, 아니면 null. 괄호 밖 `\qquad` 만 가른다.
//   왜: 그림 곁 좁은 칸에서 줄이 꺾이면 둘째 식이 `.fmath-line` 의 행걸이 들여쓰기(「= …」 이어짐 표시)를 받아
//   엇나가 보였다(사용자 2026-11-24 유체 5장 「전동기효율 … , 발전기효율 …」 「이거 왜 엇나가게 하지」). 조각을 각자 덩이로 두면
//   넓으면 한 줄, 좁으면 둘 다 왼쪽 끝에서 시작한다.
function qquadEqParts(src){
  var s = String(src == null ? '' : src), out = [], cur = '', d = 0;
  for (var k = 0; k < s.length; k++) {
    var ch = s.charAt(k);
    if (d === 0 && s.substr(k, 6) === '\\qquad' && !/[A-Za-z]/.test(s.charAt(k + 6))) { out.push(cur); cur = ''; k += 5; continue; }
    if (ch === '\\' && k + 1 < s.length) { cur += ch + s.charAt(k + 1); k++; continue; }
    if ('{(['.indexOf(ch) >= 0) d++; else if ('})]'.indexOf(ch) >= 0) d--;
    cur += ch;
  }
  out.push(cur);
  out = out.map(function(p){ return p.replace(/^(?:\s|\\[ ,;!])+|(?:\s|,|\\[ ,;!])+$/g, ''); }).filter(function(p){ return p; });
  return out.length > 1 && out.every(function(p){ return /=/.test(p) && !/\\begin|&/.test(p); }) ? out : null;
}
// 한 줄에 `,\quad` / `,\qquad` 로 이어 적은 **계산식 둘 이상**을 세로 1줄 1식으로 가른다(2026-12-08 SYS-20261208-UNIFIED-SOL-LAYOUT-TABLE 형제 ③).
//   값만 늘어놓은 `h_2 = 260.11,\quad s_2 = 0.8790` 은 연산자가 없어 그대로 한 줄에 두고,
//   `=` 가 있는 조각 둘 이상 중 하나라도 사칙·분수·함수 연산을 품으면 세로로 나눈다(등호 뒤 줄깨짐 원천 차단).
function splitQuadCalcEqs(src){
  var s = String(src == null ? '' : src);
  if(/\\begin|&|\\tag\{/.test(s) || !/\\q?quad(?![A-Za-z])/.test(s)) return null;
  var out = [], cur = '', d = 0;
  for(var k = 0; k < s.length; k++){
    var ch = s.charAt(k);
    if(d === 0){
      var mq = /^\\q?quad(?![A-Za-z])/.exec(s.slice(k));
      if(mq){ out.push(cur); cur = ''; k += mq[0].length - 1; continue; }
    }
    if(ch === '\\' && k + 1 < s.length){ cur += ch + s.charAt(k + 1); k++; continue; }
    if('{(['.indexOf(ch) >= 0) d++; else if('})]'.indexOf(ch) >= 0){ if(d > 0) d--; }
    cur += ch;
  }
  out.push(cur);
  out = out.map(function(p){ return p.replace(/^(?:\s|,|\\[ ,;!])+|(?:\s|,|\\[ ,;!])+$/g, ''); }).filter(Boolean);
  if(out.length < 2) return null;
  if(!out.every(function(p){ return splitTopEquals(p).length >= 2; })) return null;
  var hasCalc = out.some(function(p){
    var rhs = p.slice(p.indexOf('=') + 1);
    return /[+−×\/]|(?:^|[^eE\d])-|\b\\(?:times|cdot|frac|dfrac|tfrac|sqrt|ln|log|sin|cos|tan|exp)(?![A-Za-z])|\\(?:times|cdot|frac|dfrac|tfrac|sqrt|ln|log|sin|cos|tan|exp)(?![A-Za-z])/.test(rhs) || splitTopEquals(p).length >= 3;
  });
  return hasCalc ? out : null;
}

// ★ 실전 시험 메모판(.sol-setup-board, 2026-12-07 SYS-20261207-EXAM-SCRATCHPAD-SETUP · 2026-12-08 다성분 표:/기호: 확장)
//   `.soltpl`·문제 풀이 첫머리의 `구할 것:` / `조건:`(`주어진 조건:`·`주어진 것:`·`가정:` 포함) / `표:`(다성분 미니 도표) / `기호:`(하단 범례)
//   줄을 구조화된 메모판으로 그린다. 괄호 `(...)`·중괄호 `{...}`·인라인 수식 `\(...\)` 내부 쉼표·파이프는 보호하고,
//   상태 1/2 쌍(`_1`/`_2`, `₁`/`₂`)이 1쌍 이상이면 [1] → [2] 2열, `표:` 가 있으면 행×기호 미니 도표, 그 밖엔 조건 칩 격자로 그린다.
function splitSolTableCells(row){
  var out = [], cur = '', depth = 0, mathOpen = false;
  var s = String(row == null ? '' : row).replace(/^\s*\|/, '').replace(/\|\s*$/, '');
  for(var i = 0; i < s.length; i++){
    var c = s.charAt(i);
    if(c === '\\' && i + 1 < s.length){
      var nx = s.charAt(i + 1);
      if(nx === '(' || nx === '[') mathOpen = true;
      else if(nx === ')' || nx === ']') mathOpen = false;
      cur += c + nx; i++; continue;
    }
    if(c === '{' || c === '(' || c === '['){ depth++; cur += c; continue; }
    if(c === '}' || c === ')' || c === ']'){ if(depth > 0) depth--; cur += c; continue; }
    if(c === '|' && depth === 0 && !mathOpen){ out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  out.push(cur.trim());
  return out;
}
function parseSolTableRows(body){
  return String(body == null ? '' : body).split(/\s*\/\/\s*/).map(function(r){ return r.trim(); }).filter(function(r){
    return r && !/^\|?[\s:|-]+\|?$/.test(r);
  }).map(splitSolTableCells).filter(function(r){ return r.length >= 2; });
}
function splitSolSetupItems(src){
  var s = String(src == null ? '' : src).trim();
  if(!s) return [];
  var out = [], cur = '', depth = 0, mathOpen = false;
  for(var i = 0; i < s.length; i++){
    var c = s.charAt(i);
    if(c === '\\' && i + 1 < s.length){
      var nx = s.charAt(i + 1);
      if(nx === '(' || nx === '['){ mathOpen = true; cur += c + nx; i++; continue; }
      if(nx === ')' || nx === ']'){ mathOpen = false; cur += c + nx; i++; continue; }
      cur += c + nx; i++; continue;
    }
    if(c === '(' || c === '[' || c === '{'){ depth++; cur += c; continue; }
    if(c === ')' || c === ']' || c === '}'){ if(depth > 0) depth--; cur += c; continue; }
    if(c === ',' && depth === 0 && !mathOpen && !(/\d/.test(s.charAt(i - 1)) && /\d/.test(s.charAt(i + 1)))){
      out.push(cur); cur = ''; continue;
    }
    cur += c;
  }
  out.push(cur);
  return out.map(function(p){ return p.replace(/^(?:\s|\\[ ,;!])+|(?:\s|\\[ ,;!])+$/g, ''); }).filter(Boolean);
}
function solSetupStateTag(item){
  var lhs = String(item || '').split('=')[0];
  var clean = lhs.replace(/\\\(|\\\)|\\(?:text|textrm|mathrm|mathcal|mathbf|boldsymbol)\s*\{([^{}]*)\}/g, '$1');
  // 화학식(CO₂, H₂O, O₂, N₂, SiO₂, Al₂O₃ 등)의 첨자는 상태 번호가 아니다
  clean = clean.replace(/\b(?:CO|NO|SO|SiO|Al|Fe|Ti|CH|NH|H|O|N)(?:_\{?[234]\}?|[₂₃₄])/g, '');
  var has1 = /(?:_\{?[A-Za-z]*1\}?|₁)(?![0-9])/.test(clean);
  var has2 = /(?:_\{?[A-Za-z]*2\}?|₂)(?![0-9])/.test(clean);
  var has3p = /(?:_\{?[A-Za-z]*[3-9]\}?|[₃₄₅₆₇₈₉])(?![0-9])/.test(clean);
  if(has3p) return '3+';
  if(has1 && has2) return 'meta';
  if(has1) return '1';
  if(has2) return '2';
  return 'meta';
}
function renderSolSetupBoard(raw, opts){
  var src = String(raw == null ? '' : raw);
  var rawLines = src.split('\n');
  var setupRe = /^\s*(구할 것|주어진 조건|주어진 것|조건|가정|표|기호)\s*:\s*(.*)$/;
  var splitRe = /\s+·\s+(?=(?:구할 것|주어진 조건|주어진 것|조건|가정|표|기호)\s?:)/g;
  var consumed = 0, goals = [], conds = [], assumes = [], tables = [], legends = [];
  var activeTable = null;
  for(var i = 0; i < rawLines.length; i++){
    var line = rawLines[i];
    if(!line.trim()){
      if(consumed > 0) break;
      consumed = i + 1;
      continue;
    }
    if(activeTable && /^\s*\|.*\|\s*$/.test(line)){
      if(!/^\s*\|[\s:|-]+\|\s*$/.test(line)){
        var pr = splitSolTableCells(line);
        if(pr.length >= 2) activeTable.push(pr);
      }
      consumed = i + 1;
      continue;
    }
    activeTable = null;
    var subLines = /^\s*(?:표|기호)\s*:/.test(line) ? [line] : line.replace(splitRe, '\n').split('\n');
    if(!subLines.every(function(sl){ return setupRe.test(sl); })) break;
    subLines.forEach(function(sl){
      var m = sl.match(setupRe);
      if(!m) return;
      var kind = m[1], body = m[2].trim();
      if(kind === '표'){
        var rows = body ? parseSolTableRows(body) : [];
        tables.push(rows);
        activeTable = rows;
        return;
      }
      if(!body) return;
      if(kind === '구할 것') goals = goals.concat(splitSolSetupItems(body));
      else if(kind === '가정'){
        if(/(?:다|음|함|됨)\.?\s*$/.test(body) || (body.length > 24 && !/=/.test(body))) assumes.push(body);
        else assumes = assumes.concat(splitSolSetupItems(body));
      }
      else if(kind === '기호') legends = legends.concat(body.split(/\s+·\s+/).map(function(x){ return x.trim(); }).filter(Boolean));
      else conds = conds.concat(splitSolSetupItems(body));
    });
    consumed = i + 1;
  }
  tables = tables.filter(function(r){ return r.length > 0; });
  if(!goals.length && !conds.length && !assumes.length && !tables.length && !legends.length) return {boardHtml: '', rest: src};
  var rest = rawLines.slice(consumed).join('\n').replace(/^\n+/, '');
  var subList = (opts && Array.isArray(opts.subKeys) && opts.subKeys.length) ? opts.subKeys
    : (goals.length >= 2 && /\(a\)/i.test(rest) && /\(b\)/i.test(rest)) ? ['a','b','c','d','e','f'] : null;
  var s1 = [], s2 = [], meta = [], has3p = false;
  conds.forEach(function(it){
    var tag = solSetupStateTag(it);
    if(tag === '1') s1.push(it);
    else if(tag === '2') s2.push(it);
    else if(tag === '3+'){ has3p = true; meta.push(it); }
    else meta.push(it);
  });
  var transition = s1.length >= 1 && s2.length >= 1 && !has3p;
  var hasFmt = typeof fmtOne === 'function';
  var hasProse = typeof v2HasProseHangul === 'function';
  var sbVal = function(x){ if(hasFmt && /\\[\(\[]/.test(x)) return fmtOne(x); var isMath = !(hasProse ? v2HasProseHangul(x) : /[가-힣]/.test(x)) && (/[\\_^=<>≤≥≈≠±×÷]|___BLANK_/.test(x) || /^[A-Za-z]\d*$/.test(String(x || '').trim())); return (isMath || !hasFmt) ? renderMath(x) : fmtOne(x); };
  var sbCell = function(x){
    if(hasFmt && /\\[\(\[]/.test(x)) return fmtOne(x);
    if(!(hasProse ? v2HasProseHangul(x) : /[가-힣]/.test(x)) && /[\\_^=]/.test(x)) return renderMath(x);
    return hasFmt ? fmtOne(x) : renderMath(x);
  };
  var chipHtml = function(it){ return '<span class="sol-sb-chip mono">' + sbVal(it) + '</span>'; };
  var assumeHtml = function(list){
    return list.length ? '<div class="sol-sb-assume">' + list.map(function(a){ return '<span class="sol-sb-assume-item">' + sbVal(a) + '</span>'; }).join(' ') + '</div>' : '';
  };
  var goalChipHtml = function(it, idx){
    var addQ = !/[?=]|___BLANK_/.test(it) && !/(?:판정|비교|관계|이유|여부|쪽|개수|설명|유무|종류|방향|분포|과정)$/.test(it.trim());
    var pre = (!/^\s*\([a-z0-9가-힣]+\)/i.test(it) && subList && idx < subList.length) ? '<span class="sol-sb-subk">(' + esc(subList[idx]) + ')</span> ' : '';
    return '<span class="sol-sb-chip sol-sb-goal-chip mono" data-goal-idx="' + idx + '" data-goal-addq="' + (addQ ? '1' : '0') + '">' + pre + ((hasFmt && /\\[\(\[]/.test(it)) ? fmtOne(it) : renderMath(it)) + '<span class="sol-sb-q">' + (addQ ? ' = ?' : '') + '</span></span>';
  };
  var mode = transition ? 'transition' : (tables.length ? 'table' : 'grid');
  var html = '<div class="sol-setup-board" data-mode="' + mode + '">';
  if(transition){
    if(meta.length || assumes.length){
      html += '<div class="sol-sb-meta"><span class="sol-sb-tag">계 · 조건</span><div class="sol-sb-chips">' + meta.map(chipHtml).join('') + assumeHtml(assumes) + '</div></div>';
    }
    html += '<div class="sol-sb-trans">' +
      '<div class="sol-sb-col" data-state="1"><div class="sol-sb-col-h">[1]</div><div class="sol-sb-list">' +
        s1.map(function(it){ return '<div class="sol-sb-item mono">' + sbVal(it) + '</div>'; }).join('') +
      '</div></div>' +
      '<div class="sol-sb-arrow" aria-hidden="true">→</div>' +
      '<div class="sol-sb-col" data-state="2"><div class="sol-sb-col-h">[2]</div><div class="sol-sb-list">' +
        s2.map(function(it){ return '<div class="sol-sb-item mono">' + sbVal(it) + '</div>'; }).join('') +
      '</div></div>' +
    '</div>';
  } else if(conds.length || assumes.length){
    var tag = (conds.length && assumes.length) ? '계 · 조건' : (conds.length ? '조건' : '가정');
    html += '<div class="' + (conds.length ? 'sol-sb-grid' : 'sol-sb-meta') + '"><span class="sol-sb-tag">' + tag + '</span><div class="sol-sb-chips">' + conds.map(chipHtml).join('') + assumeHtml(assumes) + '</div></div>';
  }
  if(tables.length){
    html += tables.map(function(rows){
      var head = rows[0], bodyRows = rows.slice(1);
      return '<div class="sol-sb-table-wrap"><table class="sol-sb-table"><thead><tr>' +
        head.map(function(c){ return '<th>' + sbCell(c) + '</th>'; }).join('') +
        '</tr></thead>' + (bodyRows.length ? '<tbody>' + bodyRows.map(function(r){
          return '<tr>' + r.map(function(c, ci){ return '<td' + (ci === 0 ? ' class="sol-sb-rowk"' : '') + '>' + sbCell(c) + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody>' : '') + '</table></div>';
    }).join('');
  }
  if(goals.length){
    html += '<div class="sol-sb-goal"><span class="sol-sb-tag">구할 것</span><div class="sol-sb-chips">' + goals.map(goalChipHtml).join('') + '</div></div>';
  }
  if(legends.length){
    html += '<div class="sol-sb-legend"><span class="sol-sb-leg-tag">기호</span><div class="sol-sb-leg-list">' +
      legends.map(function(it){ return '<span class="sol-sb-leg-item">' + (hasFmt ? fmtOne(it) : renderMath(it)) + '</span>'; }).join('') +
      '</div></div>';
  }
  html += '</div>';
  return {boardHtml: html, rest: rest};
}
