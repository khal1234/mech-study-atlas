// v2.6 pre-widgets bridge: lightweight globals expected by site/template/src/widgets.js
var IMG_PAIR_MIN_SCALE = 0.6;
var viewerSettings = { spotSlideMode: false, readerScale: 1 };
var kindLabel = {
  schematic: '계통·구조도',
  graph: '관계 그래프',
  fbd: '자유물체도',
  compare: '대조 도판',
  process: '단계 도판',
  geometry: '기하 작도'
};

function v26BraceEnd(s, at) {
  if (s.charAt(at) !== '{') return -1;
  for (var d = 0, k = at; k < s.length; k++) {
    var ch = s.charAt(k);
    if (ch === '\\') { k++; continue; }
    if (ch === '{') d++;
    else if (ch === '}') { d--; if (d === 0) return k; }
  }
  return -1;
}

function v26WrapBareHangulInTex(tex) {
  var s = String(tex == null ? '' : tex)
    .replace(/\u2202/g, '\\partial ')
    .replace(/\u222b/g, '\\int ')
    .replace(/\u222e/g, '\\oint ')
    .replace(/\u2032/g, "'")
    .replace(/\u2212/g, '-');
  // Convert \mathrm{...한글...} -> \text{...한글...} so KaTeX assigns .text class
  s = s.replace(/\\mathrm\s*\{([^{}]*[\uAC00-\uD7A3][^{}]*)\}/g, '\\text{$1}');
  // Protect existing \text{...}, \textbf{...}, \textrm{...}, \textit{...}, \mbox{...}
  var holds = [];
  var i = 0, masked = '';
  while (i < s.length) {
    var m = /^\\(text|textbf|textrm|textit|mbox)\s*\{/.exec(s.slice(i));
    if (m) {
      var bStart = i + m[0].length - 1;
      var bEnd = v26BraceEnd(s, bStart);
      if (bEnd > bStart) {
        var cmd = m[1];
        var innerTxt = s.slice(bStart + 1, bEnd);
        // KaTeX text-mode rejects U+00B7 (prints literal \cdotp) and math-mode \sim
        if (innerTxt.indexOf('\u00b7') >= 0) {
          innerTxt = innerTxt.split('\u00b7').join('}\\!\\cdot\\!\\' + cmd + '{');
        }
        innerTxt = innerTxt.replace(/\\sim\b\s*/g, '~');
        holds.push('\\' + cmd + '{' + innerTxt + '}');
        masked += '\uE010' + (holds.length - 1) + '\uE011';
        i = bEnd + 1;
        continue;
      }
    }
    masked += s.charAt(i);
    i++;
  }
  // Wrap any bare Hangul runs outside \text{...} into \text{...}
  masked = masked.replace(/[\uAC00-\uD7A3]+(?:[\s\u00b7,()0-9+-]+[\uAC00-\uD7A3]+)*/g, function(ko) {
    return '\\text{' + ko.split('\u00b7').join('}\\!\\cdot\\!\\text{') + '}';
  });
  return holds.length ? masked.replace(/\uE010(\d+)\uE011/g, function(_, k) { return holds[Number(k)]; }) : masked;
}

function v26HasTopLevelOp(expr, ops) {
  var d = 0;
  for (var i = 0; i < expr.length; i++) {
    var ch = expr.charAt(i);
    if (ch === '\\') { i++; continue; }
    if (ch === '{' || ch === '(' || ch === '[') d++;
    else if (ch === '}' || ch === ')' || ch === ']') d = Math.max(0, d - 1);
    else if (d === 0 && ops.indexOf(ch) >= 0 && i > 0) return true;
  }
  return false;
}

function v26FlattenScriptFracs(inner) {
  var out = '', i = 0;
  while (i < inner.length) {
    if (inner.slice(i, i + 5) === '\\frac' || inner.slice(i, i + 6) === '\\dfrac' || inner.slice(i, i + 6) === '\\tfrac') {
      var cmdLen = inner.charAt(i + 1) === 'f' ? 5 : 6;
      var p = i + cmdLen;
      while (p < inner.length && /\s/.test(inner.charAt(p))) p++;
      var aEnd = v26BraceEnd(inner, p);
      if (aEnd > p) {
        var q = aEnd + 1;
        while (q < inner.length && /\s/.test(inner.charAt(q))) q++;
        var bEnd = v26BraceEnd(inner, q);
        if (bEnd > q) {
          var num = inner.slice(p + 1, aEnd).trim();
          var den = inner.slice(q + 1, bEnd).trim();
          if (!/\\(?:frac|dfrac|tfrac|sum|int|begin)/.test(num + den)) {
            var nWrap = v26HasTopLevelOp(num, '+-') ? ('(' + num + ')') : num;
            var dNeedsParen = v26HasTopLevelOp(den, '+-') || /\\cdot|\\times|\s/.test(den) || (den.length >= 2 && /[A-Za-z]{2,}/.test(den.replace(/\\[A-Za-z]+/g, '')));
            var dWrap = dNeedsParen ? ('(' + den + ')') : den;
            var sepSp = (/\\[A-Za-z]+$/.test(out) && /^[A-Za-z]/.test(nWrap)) ? ' ' : '';
            out += sepSp + nWrap + '/' + dWrap;
            i = bEnd + 1;
            continue;
          }
          // Complex nested fraction inside script: promote numerator/denominator to \scriptstyle so glyphs stay >=12.2px
          out += '\\frac{\\scriptstyle ' + v26FlattenScriptFracs(num) + '}{\\scriptstyle ' + v26FlattenScriptFracs(den) + '}';
          i = bEnd + 1;
          continue;
        }
      }
    }
    out += inner.charAt(i);
    i++;
  }
  return out;
}

function v26NormalizeTex(tex) {
  var s = String(tex == null ? '' : tex);
  if (!s) return '';
  // 0. Fix spacing-command superscript (\,^\circ -> \,{}^\circ) which KaTeX rejects as .katex-error
  s = s.replace(/\\,\s*\^(\{\\circ\}|\\circ)/g, '\\,{}^\\circ');
  // 1. Short \vec{...} -> \overrightarrow{...} for multi-char or uppercase symbols
  s = s.replace(/\\vec\s*\{([^{}]+)\}/g, function(full, arg) {
    var clean = arg.replace(/\\(?:mathbf|mathrm|mathit|text)\{([^{}]+)\}/g, '$1').trim();
    return (clean.length >= 2 || /^[A-Z]/.test(clean)) ? ('\\overrightarrow{' + arg + '}') : full;
  });

  // 2. Scan with brace & matrix depth tracking:
  //    - Inside ^{...} or _{...}: flatten simple \frac{A}{B} -> A/B; complex e^{...} -> \exp\!\left(\displaystyle ...\right)
  //    - At top-level outside scripts and matrices: promote \frac -> \dfrac for crisp readable inline fractions
  var out = '', i = 0, braceDepth = 0, matrixDepth = 0;
  while (i < s.length) {
    if (s.slice(i, i + 7) === '\\begin{') {
      var envEnd = s.indexOf('}', i + 7);
      if (envEnd > i) {
        var envName = s.slice(i + 7, envEnd);
        if (/matrix|cases|array|aligned/.test(envName)) matrixDepth++;
        out += s.slice(i, envEnd + 1);
        i = envEnd + 1;
        continue;
      }
    }
    if (s.slice(i, i + 5) === '\\end{') {
      var eEnd = s.indexOf('}', i + 5);
      if (eEnd > i) {
        var eName = s.slice(i + 5, eEnd);
        if (/matrix|cases|array|aligned/.test(eName)) matrixDepth = Math.max(0, matrixDepth - 1);
        out += s.slice(i, eEnd + 1);
        i = eEnd + 1;
        continue;
      }
    }
    var ch = s.charAt(i);
    // Handle e^{...} with complex nested fraction -> \exp\!\left(\displaystyle ...\right)
    if ((ch === 'e' || s.slice(i, i + 10) === '\\mathrm{e}') && (i === 0 || !/[A-Za-z\\]/.test(s.charAt(i - 1)))) {
      var baseLen = ch === 'e' ? 1 : 10;
      var p = i + baseLen;
      while (p < s.length && s.charAt(p) === ' ') p++;
      if (s.charAt(p) === '^' && s.charAt(p + 1) === '{') {
        var expEnd = v26BraceEnd(s, p + 1);
        if (expEnd > p + 1) {
          var expBody = s.slice(p + 2, expEnd);
          var fracMatches = expBody.match(/\\(?:frac|dfrac|tfrac)\b/g);
          if (fracMatches && fracMatches.length >= 2) {
            out += '\\exp\\!\\left(\\displaystyle ' + v26NormalizeTex(expBody) + '\\right)';
            i = expEnd + 1;
            continue;
          }
        }
      }
    }
    // Handle ^{...} or _{...} scripts
    if ((ch === '^' || ch === '_') && s.charAt(i + 1) === '{') {
      var sEnd = v26BraceEnd(s, i + 1);
      if (sEnd > i + 1) {
        var inner = s.slice(i + 2, sEnd);
        var flat = v26FlattenScriptFracs(inner);
        out += ch + '{' + flat + '}';
        i = sEnd + 1;
        continue;
      }
    }
    // Promote \frac / \tfrac -> \dfrac and \binom / \tbinom -> \dbinom outside scripts so glyphs stay >=12.2px
    if ((s.slice(i, i + 5) === '\\frac' && !/[A-Za-z]/.test(s.charAt(i + 5) || '')) ||
        (s.slice(i, i + 6) === '\\tfrac' && !/[A-Za-z]/.test(s.charAt(i + 6) || ''))) {
      var fLen = s.charAt(i + 1) === 't' ? 6 : 5;
      out += '\\dfrac';
      i += fLen;
      continue;
    }
    if ((s.slice(i, i + 6) === '\\binom' && !/[A-Za-z]/.test(s.charAt(i + 6) || '')) ||
        (s.slice(i, i + 7) === '\\tbinom' && !/[A-Za-z]/.test(s.charAt(i + 7) || ''))) {
      var bLen = s.charAt(i + 1) === 't' ? 7 : 6;
      out += '\\dbinom';
      i += bLen;
      continue;
    }
    if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    out += ch;
    i++;
  }
  return out;
}

function v26WrapThinMathOps(katexHtml) {
  if (!katexHtml || katexHtml.indexOf('katex-html') < 0) return katexHtml || '';
  var idx = katexHtml.indexOf('<span class="katex-html"');
  if (idx < 0) return katexHtml;
  var head = katexHtml.slice(0, idx);
  var body = katexHtml.slice(idx);
  // Wrap thin horizontal-stroke math operators (−, ±, ∓, →, ←) in .k-thin-op so unary .mord minus gets identical stroke thickness as .frac-line
  body = body.replace(/>([^<]*[\u2212\u00b1\u2213\u2192\u2190][^<]*)</g, function(_, txt) {
    return '>' + txt.replace(/([\u2212\u00b1\u2213\u2192\u2190])/g, '<span class="k-thin-op">$1</span>') + '<';
  });
  return head + body;
}

function v26KatexToString(tex, isDisp) {
  if (!window.katex) return esc(tex);
  var clean = v26NormalizeTex(v26WrapBareHangulInTex(tex));
  try {
    return v26WrapThinMathOps(window.katex.renderToString(clean, {
      throwOnError: false,
      displayMode: !!isDisp,
      strict: 'ignore',
      trust: true,
      macros: window.__V2_MACROS || {}
    }));
  } catch (e) {
    return esc(tex);
  }
}

function v26HasBareTex(s) {
  return /\\[A-Za-z,; !$%]|[\^_]\s*[A-Za-z0-9{(+-]|[\u2202\u222b\u222e]|(?<![A-Za-z])d[yuxzvft]\/d[xtuvs](?![A-Za-z])/.test(s);
}

function v26RenderWholeMath(rawTex) {
  if (rawTex == null) return '';
  var s = String(rawTex).trim();
  if (!s) return '';
  if (s.indexOf(':::mx') === 0) {
    var mxRest = s.replace(/^:::mx\s*(?:\[[^\]]*\]\s*)?/, '').trim();
    return v26KatexToString('\\displaystyle ' + v26ConvertMxDslToTex(mxRest), false);
  }
  if (s.indexOf('\\(') !== -1 || s.indexOf('\\[') !== -1) {
    // Mixed inline delimiters + possible outer TeX
    var parts = [], last = 0, re = /\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g, m;
    while ((m = re.exec(s)) !== null) {
      if (m.index > last) {
        var pre = s.slice(last, m.index);
        parts.push(v26HasBareTex(pre) ? v26KatexToString(pre, false) : fmtOne(pre));
      }
      var isD = m[2] != null;
      parts.push(v26KatexToString(isD ? m[2] : m[1], isD));
      last = re.lastIndex;
    }
    if (last < s.length) {
      var tail = s.slice(last);
      parts.push(v26HasBareTex(tail) ? v26KatexToString(tail, false) : fmtOne(tail));
    }
    return parts.join('');
  }
  if (!v26HasBareTex(s)) return fmtOne(s);
  return v26KatexToString('\\displaystyle ' + s, false);
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function v26InlineLinks(html) {
  var out = String(html || '').replace(/\[\[table:([^:\[\]|]+):([A-Za-z_]+)\|([^\]]+)\]\]/g, function(full, substance, kind, label) {
    if (['saturation_T','saturation_P','superheated','compressed_liquid','ideal_gas','hs_chart'].indexOf(kind) < 0) return full;
    return '<a class="int-link xlink" href="tables.html?substance=' + encodeURIComponent(substance) + '&amp;table=' + encodeURIComponent(kind) + '">' + label + '</a>';
  });
  return out.replace(/\[\[(?:([^@\[\]|]+)@)?(ch\d{2}):([A-Za-z0-9_/-]+)\|([^\]]+)\]\]/g, function(_, subj, chap, target, label) {
    var frag = target.indexOf('fig-') === 0 ? target : (target.indexOf('f-') === 0 ? 'formula-' + target : 'theory-' + target);
    var href = '';
    var folderSubj = String((typeof CH !== 'undefined' && CH && CH.subject) ? CH.subject : (typeof CURRENT_SUBJECT !== 'undefined' ? CURRENT_SUBJECT : '') || '');
    var myChap = 'ch' + String(CH && CH.chapterNumber || 0).padStart(2, '0');
    if ((!subj || subj === folderSubj) && chap === myChap) {
      href = '#' + frag;
    } else if (!subj || subj === folderSubj) {
      href = chap + '.html#' + frag;
    } else {
      href = '../' + encodeURIComponent(subj) + '/' + chap + '.html#' + frag;
    }
    if (window.reviewLinkEditions) {
      var key = (subj || folderSubj) + '/' + chap + '.html#' + frag;
      if (window.reviewLinkEditions[key]) href = window.reviewLinkEditions[key][0];
    }
    return '<a class="int-link" href="' + esc(href) + '">' + label + '</a>';
  });
}

function v26ApplyProseTypography(str) {
  var s = String(str || '');
  // Narrow non-breaking space between number and SI unit (e.g., 50 MPa -> 50\u202FMPa)
  s = s.replace(/(\d)\s+(mm|cm|m|km|μm|µm|nm|kg|g|mg|N|kN|MN|Pa|kPa|MPa|GPa|J|kJ|MJ|W|kW|MW|Hz|kHz|MHz|rpm|s|ms|min|h|K|°C|eV|mol|L|mL|V|mV|A|mA|Ω|bar|atm|%)(?![A-Za-z0-9_])/g, '$1\u202F$2');
  // True Unicode minus for negative numbers in prose (not inside HTML tags/entities)
  s = s.replace(/(^|[\s(,\[])-(?=\d)/g, '$1\u2212');
  // Glossary parenthetical space removal: English term (한글) -> English term(한글)
  s = s.replace(/([A-Za-z]{3,}) \(([\uAC00-\uD7A3][^()]{1,18})\)/g, '$1($2)');
  return s;
}

function psText(v) {
  if (Array.isArray(v)) {
    return v.map(function(x) {
      if (x && typeof x === 'object') return String(x.text || x.title || x.label || '').trim();
      return String(x == null ? '' : x).trim();
    }).filter(Boolean).join('\n\n');
  }
  if (v && typeof v === 'object') return String(v.text || v.title || v.label || '');
  return String(v == null ? '' : v);
}

function stripAnsPrefix(s) {
  return String(s == null ? '' : s).replace(/^\s*(?:정답|답)\s*[:：]\s*/, '').trim();
}

function glossedPrompt(item) {
  var text = String((item && item.prompt) || '');
  ((item && item.glossary) || []).forEach(function(g) {
    if (!g || !g.term || !g.ko) return;
    var word = String(g.term).replace(/[.*+?^{}$()|[\]\\]/g, '\\$&');
    var re = new RegExp('(^|[^A-Za-z])(' + word + ')(?![A-Za-z])', 'i');
    text = text.replace(re, function(m, pre, hit) { return pre + hit + '(' + g.ko + ')'; });
  });
  return text;
}

var PROMPT_SUBQ_RE = /\s+\(([a-h])\)\s/g;
var PROMPT_GANA_RE = /\s+\(([가-하])\)\s/g;
function subqLines(text) {
  text = String(text == null ? '' : text);
  if (!text) return '';
  var math = [], token = '\uE000';
  while (text.indexOf(token) >= 0) token += '\uE000';
  text = text.replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, function(m) { math.push(m); return token; });
  var out = text;
  // Also catch leading (a)... followed by inline (b)...
  var rxAlphaAll = /(?:^|\s)\(([a-h])\)\s/g;
  if ((out.match(rxAlphaAll) || []).length >= 2) {
    out = out.replace(PROMPT_SUBQ_RE, function(_, k) { return '\n(' + k + ') '; });
  }
  var rxGanaAll = /(?:^|\s)\(([가-하])\)\s/g;
  if ((out.match(rxGanaAll) || []).length >= 2) {
    out = out.replace(PROMPT_GANA_RE, function(_, k) { return '\n(' + k + ') '; });
  }
  var rxCirc = /(?:^|\s)([\u2460-\u2469\u24F5-\u24FE\u2776-\u277F])(?!\s*[.,;:?!)]|\s*(?:은|는|이|가|을|를|의|와|과|에서|으로|로))\s*/g;
  if ((out.match(rxCirc) || []).length >= 2) {
    out = out.replace(/(^|[^\n])[ \t]+([\u2460-\u2469\u24F5-\u24FE\u2776-\u277F])(?!\s*[.,;:?!)]|\s*(?:은|는|이|가|을|를|의|와|과|에서|으로|로))\s*/g, '$1\n$2 ');
  }
  var rxParenCirc = /(?:^|\s)([\u2474-\u247D])\s*/g;
  if ((out.match(rxParenCirc) || []).length >= 2) {
    out = out.replace(/(^|[^\n])[ \t]+([\u2474-\u247D])\s*/g, '$1\n$2 ');
  }
  var rxNumP = /(?:^|\s)\(([1-9])\)\s+/g;
  if ((out.match(rxNumP) || []).length >= 2) {
    out = out.replace(/(^|[^\n])[ \t]+\(([1-9])\)\s+/g, '$1\n($2) ');
  }
  var rxNumR = /(?:^|\s)([1-9])\)\s+/g;
  if ((out.match(rxNumR) || []).length >= 2) {
    out = out.replace(/(^|[^\n])[ \t]+([1-9])\)\s+/g, '$1\n$2) ');
  }
  var rxRoman = /(?:^|\s)\((i{1,3}|iv|v)\)\s+/g;
  if (/\(i\)\s+/.test(out) && /\(ii\)\s+/.test(out) && (out.match(rxRoman) || []).length >= 2) {
    out = out.replace(/(^|[^\n])[ \t]+\((i{1,3}|iv|v)\)\s+/g, '$1\n($2) ');
  }
  var idx = 0;
  return out.replace(new RegExp(token, 'g'), function() { return math[idx++]; });
}

function fmtOne(s) {
  if (s == null) return '';
  if (typeof s === 'object') {
    if (typeof console !== 'undefined' && console.error) console.error('[v26-object-leak]', s);
    s = Array.isArray(s) ? psText(s) : (s.criterion || s.text || s.title || s.label || '');
  }
  var raw = String(s);
  // Protect \(...\) and \[...\] math spans, `...` code spans, and [[...]] internal/table links
  var mathSlots = [];
  var tokenized = raw.replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, function(m) {
    var idx = mathSlots.length;
    mathSlots.push(m);
    return '\x01M' + idx + '\x02';
  });
  var codeSlots = [];
  tokenized = tokenized.replace(/`([^`]+)`/g, function(_, c) {
    var idx = codeSlots.length;
    codeSlots.push('<code>' + esc(c) + '</code>');
    return '\x01C' + idx + '\x02';
  });
  var linkSlots = [];
  tokenized = tokenized.replace(/\[\[table:[^:\[\]|]+:[A-Za-z_]+\|[^\]]+\]\]|\[\[(?:[^@\[\]|]+@)?ch\d{2}:[A-Za-z0-9_/-]+\|[^\]]+\]\]/g, function(full) {
    var idx = linkSlots.length;
    linkSlots.push(v26InlineLinks(esc(full)));
    return '\x01L' + idx + '\x02';
  });
  var out = esc(tokenized);
  out = out.replace(/==(?=\S)([^=\n]+?)(?<=\S)==/g, '<mark class="lec-hl">$1</mark>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = v26ApplyProseTypography(out);
  // Typographic subscript & superscript in plain prose (e.g., F_N, M_w, ρ_c, Q_v, y_h, 10^5)
  out = out.replace(/(^|[^A-Za-z0-9_.\/\\-])([A-Za-z\u03b1-\u03c9\u0391-\u03a9])_(?:\{([^}]+)\}|([0-9]+|[A-Za-z]{1,3}))(?![A-Za-z0-9_])/g, function(_, pre, base, braced, bare) {
    return pre + base + '<sub>' + (braced || bare) + '</sub>';
  });
  out = out.replace(/(^|[^A-Za-z0-9_.\/\\-])([A-Za-z0-9)])\^(?:\{([^}]+)\}|([+-]?[0-9]+|[A-Za-z]))(?![A-Za-z0-9_])/g, function(_, pre, base, braced, bare) {
    return pre + base + '<sup>' + (braced || bare) + '</sup>';
  });
  out = out.replace(/\x01L(\d+)\x02/g, function(_, k) { return linkSlots[Number(k)] || ''; });
  out = out.replace(/\x01C(\d+)\x02/g, function(_, k) { return codeSlots[Number(k)] || ''; });
  out = out.replace(/\x01M(\d+)\x02/g, function(_, k) {
    var m = mathSlots[Number(k)] || '';
    if (window.katex) {
      var isDisp = m.slice(0, 2) === '\\[';
      var tex = m.slice(2, -2);
      return v26KatexToString(tex, isDisp);
    }
    return esc(m);
  });
  return out;
}

function fmtSubqPrompt(rawText) {
  var s = subqLines(String(rawText == null ? '' : rawText).replace(/\r\n/g, '\n')).trim();
  if (!s) return '';
  var lines = s.split('\n').map(function(x) { return x.trim(); }).filter(Boolean);
  if (lines.length <= 1) return fmtText(s);
  return lines.map(function(ln) {
    var isSub = /^(?:\([a-h가-하1-9]\)|\((?:i{1,3}|iv|v)\)|[1-9]\)|[\u2460-\u2469\u24F5-\u24FE\u2776-\u277F\u2474-\u247D])/.test(ln);
    return isSub
      ? '<div class="subq-line">' + fmtOne(ln) + '</div>'
      : '<div class="subq-stem">' + fmtOne(ln) + '</div>';
  }).join('');
}

function v26ParenEnd(s, at) {
  for (var d = 0, k = at; k < s.length; k++) {
    var ch = s.charAt(k);
    if (ch === '(' || ch === '{') d++;
    else if (ch === ')' || ch === '}') { d--; if (d === 0) return ch === ')' ? k : -1; }
  }
  return -1;
}

function v26SplitTopLevel(s, sep) {
  var out = [], d = 0, cur = '';
  for (var k = 0; k < s.length; k++) {
    var ch = s.charAt(k);
    if (ch === '{' || ch === '(') d++;
    else if (ch === '}' || ch === ')') d--;
    if (d === 0 && (sep === ' ' ? /\s/.test(ch) : ch === sep)) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function v26ConvertMxDslToTex(line) {
  var s = String(line || '').replace(/^:::mx\s*(?:\[[^\]]*\]\s*)?/, '');
  // Strip @rowlab(...), @collab(...), @diag(...) and @r1 / @c1 markers
  ['rowlab', 'collab', 'diag'].forEach(function(tag) {
    var idx;
    while ((idx = s.indexOf('@' + tag + '(')) >= 0) {
      var end = v26ParenEnd(s, idx + tag.length + 1);
      if (end < 0) break;
      s = s.slice(0, idx) + s.slice(end + 1);
    }
  });
  s = s.replace(/@[rc]\d+\s*/g, '');
  // Convert row-op arrow ->(op) -> \xrightarrow{op} and bare -> -> \to
  var arrIdx;
  while ((arrIdx = s.indexOf('->(')) >= 0) {
    var arrEnd = v26ParenEnd(s, arrIdx + 2);
    if (arrEnd < 0) break;
    var opLbl = s.slice(arrIdx + 3, arrEnd).trim();
    s = s.slice(0, arrIdx) + ' \\xrightarrow{' + opLbl + '} ' + s.slice(arrEnd + 1);
  }
  s = s.replace(/\s*->\s*/g, ' \\to ');
  var out = '', k = 0;
  while (k < s.length) {
    var rest = s.slice(k);
    var mm = /^(mat|det)\(/.exec(rest);
    if (mm && (k === 0 || !/[A-Za-z\\]/.test(s.charAt(k - 1)))) {
      var openAt = k + mm[1].length;
      var closeAt = v26ParenEnd(s, openAt);
      if (closeAt > openAt) {
        var env = mm[1] === 'det' ? 'vmatrix' : 'bmatrix';
        var inner = s.slice(openAt + 1, closeAt);
        var rows = v26SplitTopLevel(inner, ';').map(function(rowStr) {
          var li = rowStr.indexOf('::');
          var coreRow = li < 0 ? rowStr : rowStr.slice(0, li);
          var cells = v26SplitTopLevel(coreRow, ' ').filter(function(tk) { return tk !== '|'; }).map(function(tk) {
            return tk.replace(/^(?:\*|\^|!|~|[abc]:)+/, '');
          });
          return cells.join(' & ');
        });
        out += '\\begin{' + env + '} ' + rows.join(' \\\\ ') + ' \\end{' + env + '}';
        k = closeAt + 1;
        continue;
      }
    }
    out += s.charAt(k);
    k++;
  }
  return out;
}

function fmtText(s) {
  if (s == null) return '';
  if (typeof s === 'object') {
    if (Array.isArray(s)) s = psText(s);
    else {
      if (typeof console !== 'undefined' && console.error) console.error('[v26-object-leak]', s);
      s = s.text || s.title || s.label || '';
    }
  }
  var text = String(s).replace(/\r\n/g, '\n').trim();
  if (!text) return '';
  // If already contains rich HTML tags (<p>, <div, <table, <ul, <span class="tok-), preserve HTML & render math/links
  if (/<(?:p|div|ul|ol|table|article|strong|button|span)\b/i.test(text)) {
    return v26RenderRichHtmlString(text);
  }
  return v26FormatMarkdownBlocks(subqLines(text));
}

function v26RenderRichHtmlString(html) {
  var out = v26InlineLinks(String(html || ''));
  if (!window.katex) return out;
  out = out.replace(/\\\[([\s\S]*?)\\\]/g, function(_, tex) {
    return v26KatexToString(tex, true);
  });
  out = out.replace(/\\\(([\s\S]*?)\\\)/g, function(_, tex) {
    return v26KatexToString(tex, false);
  });
  return out;
}

function v26SplitPipesMathSafe(rowStr) {
  var s = String(rowStr == null ? '' : rowStr).trim().replace(/^\||\|$/g, '');
  var cells = [], cur = '', inParenMath = false, inBracketMath = false;
  for (var k = 0; k < s.length; k++) {
    var ch = s.charAt(k);
    if (ch === '\\' && k + 1 < s.length) {
      var nx = s.charAt(k + 1);
      if (nx === '(') inParenMath = true;
      else if (nx === ')') inParenMath = false;
      else if (nx === '[') inBracketMath = true;
      else if (nx === ']') inBracketMath = false;
      cur += ch + nx;
      k++;
      continue;
    }
    if (ch === '|' && !inParenMath && !inBracketMath) {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function v26RenderMarkdownTable(tblLines) {
  if (!tblLines || tblLines.length < 2) return '';
  var hdrCells = v26SplitPipesMathSafe(tblLines[0]);
  var startRow = /^\s*\|[\s:|-]+\|\s*$/.test(tblLines[1]) ? 2 : 1;
  var bodyRows = [];
  for (var r = startRow; r < tblLines.length; r++) {
    if (tblLines[r].trim().charAt(0) !== '|') continue;
    bodyRows.push(v26SplitPipesMathSafe(tblLines[r]).map(function(c) {
      return c.replace(/^\+:\s*/, '▲ ').replace(/^-:\s*/, '▼ ');
    }));
  }
  var thHtml = hdrCells.map(function(h) { return '<th>' + fmtOne(h) + '</th>'; }).join('');
  var plainTh = hdrCells.map(function(h) { return h.replace(/\\\([\s\S]*?\\\)/g, '').replace(/\*\*/g, '').trim(); });
  var tbHtml = bodyRows.map(function(r) {
    return '<tr>' + r.map(function(c, ci) {
      return '<td data-th="' + esc(plainTh[ci] || '') + '"><div class="vault-td-val">' + fmtOne(c) + '</div></td>';
    }).join('') + '</tr>';
  }).join('');
  return '<table class="data-table vault-table"><thead><tr>' + thHtml + '</tr></thead><tbody>' + tbHtml + '</tbody></table>';
}

function v26FormatMarkdownBlocks(text) {
  var lines = String(text || '').split('\n');
  var out = [];
  var i = 0;
  while (i < lines.length) {
    var ln = lines[i];
    var trimmed = ln.trim();
    if (!trimmed || trimmed === ':::') { i++; continue; }

    // :::mx / :::cmp / :::chain / :::detail block (ends at blank line or closing :::)
    if (trimmed.indexOf(':::') === 0) {
      var head = trimmed.slice(3).trim();
      i++;
      var bodyLines = [];
      while (i < lines.length && lines[i].trim() !== '' && lines[i].trim() !== ':::') {
        bodyLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim() === ':::') i++;

      if (head.indexOf('cmp') === 0) {
        var capLines = [], tblLines = [];
        bodyLines.forEach(function(bl) {
          var bt = bl.trim();
          if (bt.charAt(0) === '|') tblLines.push(bt);
          else if (bt) capLines.push('<div style="font-size:var(--fs-small);font-weight:700;color:var(--ink);margin-bottom:4px;">' + fmtOne(bt.replace(/^>\s*/, '')) + '</div>');
        });
        out.push('<div class="mx-warmup-box">' + capLines.join('') + v26RenderMarkdownTable(tblLines) + '</div>');
        continue;
      }
      if (head.indexOf('chain') === 0) {
        var chainHtml = bodyLines.map(function(bl) {
          var bt = bl.trim();
          if (!bt) return '';
          if (bt.charAt(0) === '>') return '<div style="font-size:var(--fs-body);color:var(--ink);margin-top:3px;">' + fmtOne(bt.replace(/^>\s*/, '')) + '</div>';
          return '<div style="margin:4px 0;">' + v26RenderWholeMath(bt) + '</div>';
        }).join('');
        out.push('<div class="mx-warmup-box">' + chainHtml + '</div>');
        continue;
      }
      if (head.indexOf('detail') === 0) {
        var dTitle = head.slice(6).trim() || '심화 원리 해설';
        out.push('<div class="mx-warmup-box"><div class="mx-warmup-head">🔎 ' + fmtOne(dTitle) + '</div><div>' + v26FormatMarkdownBlocks(bodyLines.join('\n')) + '</div></div>');
        continue;
      }
      // Default: :::mx warmup / matrix step block
      var boxTitle = '기초 워밍업 확인';
      if (head.indexOf('mx') === 0) {
        var rest = head.slice(2).trim();
        if (rest && rest.charAt(0) === '[') {
          var rb = rest.indexOf(']');
          if (rb > 0) boxTitle = rest.slice(1, rb);
        }
      } else if (head) {
        boxTitle = head;
      }
      var qParts = [], aParts = [], inAns = false;
      var renderMxLine = function(bt) {
        if (/(?:^|[^A-Za-z\\])(?:mat|det)\(/.test(bt)) {
          return v26RenderWholeMath(v26ConvertMxDslToTex(bt));
        }
        return fmtOne(bt);
      };
      bodyLines.forEach(function(bl) {
        var bt = bl.trim();
        if (!bt) return;
        if (bt.indexOf('??') === 0) {
          inAns = true;
          var firstAns = bt.slice(2).trim();
          if (firstAns) aParts.push('<div>' + renderMxLine(firstAns) + '</div>');
          return;
        }
        if (inAns) {
          aParts.push('<div>' + renderMxLine(bt) + '</div>');
        } else if (bt.charAt(0) === '>') {
          qParts.push('<div>' + renderMxLine(bt.replace(/^>\s*/, '')) + '</div>');
        } else {
          qParts.push('<div>' + renderMxLine(bt) + '</div>');
        }
      });
      var isLectureMode = (typeof APP !== 'undefined' && APP && APP.mode === 'lecture');
      var ansBlock = aParts.length
        ? (isLectureMode
          ? '<div style="margin-top:6px;background:var(--paper);padding:6px 10px;border-radius:7px;border:1px solid var(--line);display:flex;flex-direction:column;gap:4px;">' + aParts.join('') + '</div>'
          : '<details style="margin-top:6px;background:var(--paper);padding:6px 10px;border-radius:7px;border:1px solid var(--line);"><summary style="cursor:pointer;font-size:var(--fs-small);font-weight:800;color:var(--accent);">풀이 및 답 확인</summary><div style="margin-top:5px;display:flex;flex-direction:column;gap:4px;">' + aParts.join('') + '</div></details>')
        : '';
      out.push('<div class="mx-warmup-box"><div class="mx-warmup-head">⚡ ' + fmtOne(boxTitle) + '</div><div style="display:flex;flex-direction:column;gap:4px;">' + qParts.join('') + '</div>' + ansBlock + '</div>');
      continue;
    }

    // Display math block \[ ... \] or $$ ... $$
    if (trimmed.indexOf('\\[') === 0 || trimmed.indexOf('$$') === 0) {
      var endTok = trimmed.indexOf('\\[') === 0 ? '\\]' : '$$';
      var buf = [ln];
      while (i + 1 < lines.length && buf.join('\n').indexOf(endTok, 2) < 0) {
        i++;
        buf.push(lines[i]);
      }
      i++;
      var joined = buf.join('\n').trim();
      var innerTex = joined.slice(2, joined.length - 2).trim();
      out.push('<div class="eq-wrap">' + v26KatexToString(innerTex, false) + '</div>');
      continue;
    }

    // Markdown table
    if (trimmed.charAt(0) === '|' && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      var hdrCells = v26SplitPipesMathSafe(trimmed);
      i += 2;
      var bodyRows = [];
      while (i < lines.length && lines[i].trim().charAt(0) === '|') {
        var rCells = v26SplitPipesMathSafe(lines[i]);
        bodyRows.push(rCells);
        i++;
      }
      var thHtml = hdrCells.map(function(h) { return '<th>' + fmtOne(h) + '</th>'; }).join('');
      var plainTh = hdrCells.map(function(h) { return h.replace(/\\\([\s\S]*?\\\)/g, '').replace(/\*\*/g, '').trim(); });
      var tbHtml = bodyRows.map(function(r) {
        return '<tr>' + r.map(function(c, ci) {
          return '<td data-th="' + esc(plainTh[ci] || '') + '"><div class="vault-td-val">' + fmtOne(c) + '</div></td>';
        }).join('') + '</tr>';
      }).join('');
      out.push('<table class="data-table vault-table"><thead><tr>' + thHtml + '</tr></thead><tbody>' + tbHtml + '</tbody></table>');
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(ln)) {
      var ulItems = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        ulItems.push('<li>' + fmtOne(lines[i].replace(/^\s*[-*]\s+/, '')) + '</li>');
        i++;
      }
      out.push('<ul>' + ulItems.join('') + '</ul>');
      continue;
    }

    // Ordered list
    if (/^\s*\d+[.)]\s+/.test(ln)) {
      var olItems = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        olItems.push('<li>' + fmtOne(lines[i].replace(/^\s*\d+[.)]\s+/, '')) + '</li>');
        i++;
      }
      out.push('<ol>' + olItems.join('') + '</ol>');
      continue;
    }

    // Regular paragraph
    var paraLines = [];
    while (i < lines.length) {
      var cur = lines[i].trim();
      if (!cur || cur.indexOf(':::') === 0 || cur.indexOf('\\[') === 0 || cur.indexOf('$$') === 0 ||
          (cur.charAt(0) === '|' && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) ||
          /^\s*[-*]\s+/.test(lines[i]) || /^\s*\d+[.)]\s+/.test(lines[i])) {
        break;
      }
      paraLines.push(fmtOne(cur));
      i++;
    }
    if (paraLines.length) {
      out.push('<p>' + paraLines.join('<br>') + '</p>');
    }
  }
  return out.join('');
}

function displayMathZero(svg) { return String(svg || ''); }
function reviewLevelClass() { return ''; }
function diagramNote() { return ''; }
function renderLecFigure() { return ''; }
function updateViewerSettings(patch) {
  if (patch && typeof patch === 'object') {
    for (var k in patch) {
      if (Object.prototype.hasOwnProperty.call(patch, k)) viewerSettings[k] = patch[k];
    }
  }
}
function revealBar(d) {
  if (!d || !d.revealMode) return '';
  return '<div class="fig-reveal-bar"><span>주어진 조건 수치를 먼저 떠올려 본 뒤 확인하세요.</span>' +
    '<button type="button" class="fig-reveal-btn" onclick="v26ToggleFigReveal(this)">조건 수치 보기</button></div>';
}
function v26ToggleFigReveal(btn) {
  var box = btn && btn.closest ? btn.closest('.diagram-box') : null;
  if (!box) return;
  var targets = box.querySelectorAll('[data-reveal]');
  var anyHidden = false;
  Array.prototype.forEach.call(targets, function(el) {
    if (!el.classList.contains('shown')) anyHidden = true;
  });
  Array.prototype.forEach.call(targets, function(el) {
    el.classList.toggle('shown', anyHidden);
    el.setAttribute('visibility', anyHidden ? 'visible' : 'hidden');
  });
  btn.textContent = anyHidden ? '조건 수치 가리기' : '조건 수치 보기';
}
