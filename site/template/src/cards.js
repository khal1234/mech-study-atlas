// A filled blank stays on one line whenever it fits inside its container (measuring rendered width, not raw
//   textContent which double-counts stacked fractions' num+den and any hidden MathML annotation — 2026-12-02
//   SYS-20261202-BLANK-FRAC-WRAP). If a math blank slightly exceeds narrow mobile width, step down to 0.7em
//   (matching v2Fit) so frac = value stays unbroken; only genuinely multi-line answers wrap and switch to
//   .blank-multiline box styling instead of an orphaned bottom-only underline.
function isProseBlankText(raw){
  var s = String(raw == null ? '' : raw).replace(/\\(?:text|mathrm|textrm|operatorname)\s*\{[^{}]*\}/g, '');
  return /[\uAC00-\uD7A3]{2,}/.test(s);
}
function normSetupSym(s){
  var t = String(s == null ? '' : s);
  t = t.replace(/\\\(|\\\)|\\\[|\\\]/g, '');
  t = t.replace(/^\s*(?:\([a-z0-9가-힣]+\)\s*)+/i, '');
  t = t.replace(/\\\[[^\]]*\]|\[[^\]]*\]/g, '');
  t = t.replace(/\\(?:mathrm|text|textrm|mathbf|boldsymbol|operatorname)\s*\{([^{}]*)\}/g, '$1');
  t = t.replace(/\\varphi\b/g, '\\phi').replace(/\\varepsilon\b/g, '\\epsilon').replace(/\\vartheta\b/g, '\\theta');
  t = t.replace(/[\uAC00-\uD7A3]+/g, '').replace(/\\[,;:! ]|\\q?quad\b/g, '').replace(/[{}\s]/g, '');
  return t;
}
function resolveGoalBlankMap(p){
  var st = String((p && p.solutionTemplate) || '');
  var blanks = (p && p.blanks) || [];
  if(!st || !blanks.length || typeof renderSolSetupBoard !== 'function') return [];
  var sp = renderSolSetupBoard(st);
  if(!sp.boardHtml) return [];
  var setupRe = /^\s*(구할 것|주어진 조건|주어진 것|조건|가정|표|기호)\s*:\s*(.*)$/;
  var splitRe = /\s+·\s+(?=(?:구할 것|주어진 조건|주어진 것|조건|가정|표|기호)\s?:)/g;
  var goals = [];
  st.split('\n').some(function(line){
    if(!line.trim()) return goals.length > 0;
    if(/^\s*(?:표\s*:|\|)/.test(line)) return false;
    var subs = line.replace(splitRe, '\n').split('\n');
    if(!subs.every(function(sl){ return setupRe.test(sl); })) return true;
    subs.forEach(function(sl){
      var m = sl.match(setupRe);
      if(m && m[1] === '구할 것' && m[2].trim()) goals = goals.concat(splitSolSetupItems(m[2].trim()));
    });
    return false;
  });
  if(!goals.length) return [];
  var bodyLines = sp.rest.split('\n'), symToBlank = {}, mirrored = {};
  var mm;
  var mirRe = /___@([A-Z0-9_]+)___/g;
  while((mm = mirRe.exec(sp.rest))) mirrored[mm[1]] = 1;
  var prevEqLhs = '';
  bodyLines.forEach(function(line){
    var trimmed = line.trim();
    if(!trimmed || /^\s*➜/.test(trimmed)){ prevEqLhs = ''; return; }
    var bare = trimmed.replace(/^\\\(|\\\)$/g, '').trim();
    var eqIdx = bare.indexOf('=');
    var lhs = '';
    if(eqIdx === 0){
      lhs = prevEqLhs;
    } else if(eqIdx > 0 && '<>!='.indexOf(bare.charAt(eqIdx - 1)) < 0 && bare.charAt(eqIdx + 1) !== '='){
      lhs = bare.slice(0, eqIdx).trim();
      if(lhs && !/___BLANK_/.test(lhs)) prevEqLhs = lhs;
    }
    var bm = line.match(/___(BLANK_\d+)___/g);
    if(bm && lhs){
      var key = normSetupSym(lhs);
      if(key) bm.forEach(function(tok){
        symToBlank[key] = tok.slice(3, -3);
      });
    }
  });
  blanks.forEach(function(b){
    if(b && b.id && b.label){
      var lk = normSetupSym(b.label);
      if(lk && !symToBlank[lk]) symToBlank[lk] = b.id;
    }
  });
  var out = new Array(goals.length), used = {};
  goals.forEach(function(g, i){
    var gk = normSetupSym(g);
    if(gk && symToBlank[gk]){ out[i] = symToBlank[gk]; used[out[i]] = 1; }
  });
  var unmappedIdx = [];
  for(var gi = 0; gi < goals.length; gi++){ if(!out[gi]) unmappedIdx.push(gi); }
  if(unmappedIdx.length){
    var finalCands = blanks.map(function(b){ return b.id; }).filter(function(id){ return !used[id] && !mirrored[id]; });
    var allCands = blanks.map(function(b){ return b.id; }).filter(function(id){ return !used[id]; });
    var pool = (finalCands.length >= unmappedIdx.length && finalCands.length <= unmappedIdx.length + 1) ? finalCands
      : (allCands.length === unmappedIdx.length ? allCands : null);
    if(pool){
      var offset = pool.length - unmappedIdx.length;
      unmappedIdx.forEach(function(gi, k){ out[gi] = pool[k + offset]; });
    }
  }
  return out;
}
function syncSetupBoardGoals(root, p, blankById, isOpenFn){
  if(!root || !p) return;
  var map = resolveGoalBlankMap(p);
  if(!map.length) return;
  root.querySelectorAll('.sol-sb-goal-chip[data-goal-idx]').forEach(function(chip){
    var idx = Number(chip.getAttribute('data-goal-idx'));
    var bid = map[idx];
    if(!bid || !blankById[bid]) return;
    var qEl = chip.querySelector('.sol-sb-q');
    if(!qEl) return;
    var addQ = chip.getAttribute('data-goal-addq') === '1';
    var open = !!isOpenFn(bid);
    if(open){
      var ansRaw = inlineAnswer(p.solutionTemplate, bid, blankById);
      var ansHtml = renderMath(ansRaw);
      qEl.innerHTML = (addQ ? ' = ' : ': ') + ansHtml;
      qEl.classList.add('filled');
      chip.classList.add('goal-filled');
    } else {
      qEl.textContent = addQ ? ' = ?' : '';
      qEl.classList.remove('filled');
      chip.classList.remove('goal-filled');
    }
  });
}
function markShortBlank(btn, open){
  if(!open){
    btn.classList.remove('blank-short', 'blank-multiline', 'blank-prose');
    btn.style.fontSize = '';
    return;
  }
  var vis = btn.querySelector('.katex-html') || btn;
  var visLen = vis.textContent.replace(/\s+/g, ' ').trim().length;
  var isProse = btn.classList.contains('blank-prose');
  var box = btn.closest('.soltpl') || btn.parentElement;
  if(!box || !box.clientWidth){
    btn.classList.remove('blank-multiline');
    btn.classList.toggle('blank-short', !isProse && visLen <= 24);
    return;
  }
  var cs = getComputedStyle(box);
  var avail = box.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - 2;
  var eq = btn.closest('.eqchain');
  var eqL = eq && !eq.classList.contains('eqchain-flat') ? eq.querySelector('.eqchain-l') : null;
  if(eqL) avail -= eqL.getBoundingClientRect().width + 4;
  var isMath = !!btn.querySelector('.katex, .frac, .imath');
  btn.style.fontSize = '';
  btn.classList.remove('blank-multiline');
  if(!isProse && (isMath || visLen <= 24)){
    btn.classList.add('blank-short');
    var w = btn.getBoundingClientRect().width;
    if(w > avail && avail > 0){
      for(var k = 19; k >= 14; k--){
        btn.style.fontSize = (k / 20) + 'em';
        if(btn.getBoundingClientRect().width <= avail){ w = btn.getBoundingClientRect().width; break; }
      }
    }
    if(w <= avail || avail <= 0){
      return;
    }
    btn.style.fontSize = '';
    btn.classList.remove('blank-short');
  } else {
    btn.classList.remove('blank-short');
  }
  if(isProse) return;
  var wrapped = false;
  var bases = btn.querySelectorAll('.katex-html > .base');
  if(bases.length > 1){
    for(var i = 1; i < bases.length; i++){
      if(bases[i].getBoundingClientRect().left < bases[i - 1].getBoundingClientRect().right - 2){ wrapped = true; break; }
    }
  } else {
    var lh = parseFloat(getComputedStyle(btn).lineHeight) || 24;
    if(btn.getBoundingClientRect().height > lh * 1.55) wrapped = true;
  }
  btn.classList.toggle('blank-multiline', wrapped);
}
// 여러 줄 글(빈칸 풀이 틀)은 줄마다 본다 — 첫머리 설정 줄은 실전 시험 메모판(.sol-setup-board)으로, 연쇄식 줄은 등호 정렬로, 나머지는 renderMath.
function renderMathChained(raw){
  var prefix = '';
  if(typeof renderSolSetupBoard === 'function'){
    var sp = renderSolSetupBoard(raw);
    if(sp.boardHtml){ prefix = sp.boardHtml; raw = sp.rest; }
  }
  if(raw === '' || raw === null || raw === undefined) return prefix;
  var lines = String(raw).split('\n'), out = [], buf = [];
  var flush = function(){ if (buf.length) { out.push(renderMath(buf.join('\n'))); buf = []; } };
  lines.forEach(function(l){
    var parts = splitTopEquals(l);
    var h = parts.length >= 3 ? chainEqHtml(l) : null;
    if (h && h.indexOf('eqchain-fit') > 0) { flush(); out.push(h); } else buf.push(l);
  });
  flush();
  return prefix + out.join('');
}
// 묶음 나눔 표지 — latex 배열 안 빈 문자열("") 줄. 그 자리에서 묶음을 끊고 사이에 틈만 둔다(구분선 없이). 사용자 2026-11-24
//   「주요 공식 그룹핑해서 약간 그룹 다른건 띄워 · 펌프 모터 얘네랑 정체압이랑은 약간 그룹핑이 다르잖아」. 묶음마다 등호 맞춤을 따로 잰다.
var FMATH_GROUP_MARK = '';
function renderMathLines(latex){
  var lines = Array.isArray(latex) ? latex : [latex];
  if (lines.length > 1 && lines.some(function(l){ return typeof l === 'string' && l.trim() === FMATH_GROUP_MARK; })) {
    var groups = [[]];
    lines.forEach(function(l){
      if (typeof l === 'string' && l.trim() === FMATH_GROUP_MARK) { if (groups[groups.length - 1].length) groups.push([]); }
      else groups[groups.length - 1].push(l);
    });
    return groups.filter(function(g){ return g.length; }).map(function(g){ return '<div class="fmath-group">' + renderMathLines(g) + '</div>'; }).join('');
  }
  // 두 줄 이상이고 **모든 줄이 최상위 등호를 가질 때만** 맞춘다. 한 줄이라도 못 가르면
  // 종전 배치로 둔다 — 반만 맞춘 격자가 안 맞춘 것보다 나쁘다.
  var parts = lines.map(function(l){ return Array.isArray(l) ? null : splitRelation(l); });
  if (lines.length > 1 && parts.every(function(p){ return p; })) {
    return '<div class="fmath-lines aligned">' + parts.map(function(p){
      return '<div class="fmath-line">'
        + '<span class="eq-lhs">' + renderMath(p.lhs) + '</span>'
        + '<span class="eq-rel">=</span>'
        + '<span class="eq-rhs">' + renderMath(p.rhs) + '</span></div>';
    }).join('') + '</div>';
  }
  return lines.map(function(l){
    if(Array.isArray(l)){
      return '<div class="fmath-line fmath-cols">' + l.map(function(c){
        return '<div class="fmath-col">' + renderMath(c) + '</div>';
      }).join('') + '</div>';
    }
    var qp = qquadEqParts(l);
    if (qp) return '<div class="fmath-line fmath-multi">' + qp.map(function(p){ return '<span class="fm-part">' + renderMath(p) + '</span>'; }).join('') + '</div>';
    return '<div class="fmath-line">' + (chainEqHtml(l) || renderMath(l)) + '</div>';
  }).join('');
}

// 유도·풀이 한 단계. 문자열이면 설명만, {text, equations}면 **설명 아래에 식을 독립 줄로**.
// 산문 안에 식을 이어 붙이던 것이 "가로로 쭉 나열만 한다"는 지적의 원인이었다.
// 소문제 키 — `(a)`~`(e)` 와 소문제에 속하지 않는 마무리 단계(`종합`·`공통`·`정리`).
// 여는 괄호 **앞**에서 자르므로 키 자체는 조각에 남는다(뒤에서 다시 떼어 라벨로 쓴다).
// ★ 2026-08-01(2차) — 키를 **객체 단계의 text 에서도** 찾는다. 식이 붙는 단계는 전부
//   `{text, equations}` 라, 문자열만 보던 처음 구현은 그 단계들을 그룹으로 갈라 주지 못했다
//   (ch01 q06 실측: `**(a)**` 를 적어 뒀는데 평면 나열로 남았다). 굵게 감싼 형태도 받는다.
// ★ 로마숫자 키도 받는다 (2026-08-07). 사용자: *"2장 Q16은 저리 (a) (b) (c)로 세로로 잘
//   정리해놨으면서 왜 Q17은 가로로 하냐"* — **데이터는 맞았다.** 그 문항은 지문이
//   *"(i) the water alone … (ii) the water and the coil"* 라 답·풀이도 `(i)`·`(ii)` 로 적혀 있는데,
//   가르는 자가 `[a-e]` 만 알아서 **한 줄로 뭉쳐 나왔다.** 즉 저자가 지문에 맞춰 적을수록
//   화면이 나빠지는 구조였다. `iv` 를 `i{1,3}` 보다 먼저 둔다(그래야 `(iv)` 가 `(i)` 로 안 잘린다).
// (선언은 renderTextbook 위로 옮겼다 — 2026-09-18 호이스팅 결함)

// ★ 교재 문제처럼 한 칸에 **다른 문항 둘**(`#7: … #9: …`)을 적은 답도 문항마다 줄을 가른다
//   (2026-09-19 공수2 ch09 9.2 #7·#9 — 사용자 「#7이랑 #9는 다른 문항이잖아 … 세로로 둬야지」).
// (ANS_NUM_KEY · ANS_NUM_SPLIT 선언은 `ui.js#c` `reviewSet` IIFE 위로 올렸다 — 2026-12-08 호이스팅 결함)
// 한 문항 안의 값 나열(「, 」·「 · 」)을 괄호·꺾쇠·수식 밖에서만 가른다 — 〈1, 2, 3〉 의 쉼표는 값의 일부다.
function splitAnswerItems(s){
  var out = [], buf = '', depth = 0, math = false;
  for(var i = 0; i < s.length; i++){
    var c = s[i];
    if(c === '\\' && (s[i+1] === '(' || s[i+1] === ')')){ math = s[i+1] === '('; buf += c + s[i+1]; i++; continue; }
    if(!math){
      if('(〈⟨[{'.indexOf(c) >= 0) depth++;
      else if(')〉⟩]}'.indexOf(c) >= 0) depth = Math.max(0, depth - 1);
      else if(depth === 0 && (s.substr(i, 2) === ', ' || s.substr(i, 3) === ' · ')){
        if(buf.trim()) out.push(buf.trim());
        buf = ''; i += (s[i] === ',' ? 1 : 2); continue;
      }
    }
    buf += c;
  }
  if(buf.trim()) out.push(buf.trim());
  return out;
}
function renderAnswerNumbered(parts){
  return parts.map(function(p){
    var m = p.match(ANS_NUM_KEY);
    var body = m ? p.slice(m[0].length) : p;
    var items = splitAnswerItems(body);
    return '<div class="ans-part ans-num"><span class="ans-key">' + (m ? '#' + esc(m[1]) : '') + '</span>'
      + '<span class="ans-items">' + items.map(function(x){ return '<span class="ans-item">' + fmtText(x) + '</span>'; }).join('')
      + '</span></div>';
  }).join('');
}
// 문단 머리의 「라벨: 」(어긋나는 항:·판정:·이유:)만 굵게 감싼다. 라벨은 수식·태그 없는 24자 이하.
// 못 보는 것: 문단 중간의 라벨 · 콜론 없이 쓴 라벨.
function boldAnswerLabels(html){
  return html.replace(/(^\s*|<p[^>]*>\s*)([^<>:\\\n]{1,24}):\s/g, function(_, head, lbl){
    return head + '<strong class="ans-lbl">' + lbl + ':</strong> ';
  });
}
// 「이름표: 내용 · 이름표: 내용」 가로 나열을 세로 줄로 — 사용자 2026-11-28 「a: ~~ 형태로 … 대표: 내용 형태로 세로 병기 해야할때가 있는데
//   죄다 가로 병기에 중간점 쳐넣네」. 재는 것: 글 머리가 이름표(콜론 앞 1~16자, 수식 · 마침표 · 쉼표 · 괄호 없음)이고 「 · 이름표: 」 로 이은
//   조각이 둘 이상인가. 조각 안의 「금속 · 세라믹」 같은 가운데점은 뒤가 이름표가 아니라 안 끊는다. 못 보는 것: 이름표 없는 가운데점 나열(산문 나열이라 그대로).
// (KV_LABEL · KV_SPLIT · KV_HEAD 선언은 `ui.js#c` `reviewSet` IIFE 위로 올렸다 — 2026-12-08 호이스팅 결함)
function kvFmt(s, bold){
  s = String(s == null ? '' : s);
  var lbl = KV_LABEL || '[^\\s:：·.,()\\\\$<>][^:：·.,()\\\\$<>\\n]{0,15}?';
  var headRe = KV_HEAD || new RegExp('^\\s*' + lbl + ': ');
  var splitRe = KV_SPLIT || new RegExp(' · (?=' + lbl + ': )');
  var segs = headRe.test(s) ? s.split(splitRe) : [s];
  if(segs.length < 2) return bold ? boldAnswerLabels(fmtText(s)) : fmtText(s);
  return segs.map(function(x){ return '<div class="ans-kv">' + boldAnswerLabels(fmtText(x)) + '</div>'; }).join('');
}
// \text{(a)}와 f(a)는 소문항이 아니다. 수식을 하나의 토큰으로 둔 채 산문만 분리한다.
function splitAnswerText(text, sep){
  var math = [], token = '\uE000';
  while(text.indexOf(token) >= 0) token += '\uE000';
  var safe = text.replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, function(m){
    math.push(m);
    return token;
  });
  var i = 0;
  return safe.split(sep).filter(function(p){ return p.trim(); }).map(function(p){
    return p.replace(new RegExp(token, 'g'), function(){ return math[i++]; });
  });
}
function ansNestedSubqBody(body){
  var subs = splitAnswerText(String(body || ''), SUBQ_SPLIT);
  var keyed = subs.filter(function(x){ return SUBQ_KEY.test(x); });
  if(keyed.length < 2) return kvFmt(body, true);
  var out = '';
  if(!SUBQ_KEY.test(subs[0])){
    out += '<div class="ans-subhead">' + kvFmt(subs.shift().trim(), true) + '</div>';
  }
  out += '<div class="ans-subparts">' + subs.map(function(sp){
    var sm = sp.match(SUBQ_KEY);
    if(!sm) return '<div class="ans-subpart">' + kvFmt(sp, true) + '</div>';
    var subBody = sp.slice(sm[0].length).replace(/,\s*$/, '').trim();
    return '<div class="ans-subpart ans-part-grid"><span class="ans-key">(' + esc(sm[1]) + ')</span><div class="ans-part-body">' +
      kvFmt(subBody, true) + '</div></div>';
  }).join('') + '</div>';
  return out;
}
function renderAnswer(text){
  var s = String(text == null ? '' : text);
  var numbered = splitAnswerText(s, ANS_NUM_SPLIT);
  if(numbered.length >= 2 && ANS_NUM_KEY.test(numbered[0])) return renderAnswerNumbered(numbered);
  // (가)~(하) 대문항-하위소문항 계층 우선 분해(2026-12-08 SYS-20261208-SUBQ-HIERARCHY-INDENT)
  var ganaKey = /^\*{0,2}\(([가-하])\)\*{0,2}(?![\uAC00-\uD7A3])[\s:\uFF1A]*/;
  var ganaSplit = /(?:^|\n+|\s+)(?=\*{0,2}\([가-하]\)\*{0,2}(?![\uAC00-\uD7A3])(?:\s|[:\uFF1A]))/;
  var ganaParts = splitAnswerText(s, ganaSplit);
  if(ganaParts.filter(function(p){ return ganaKey.test(p); }).length >= 2){
    return ganaParts.map(function(p){
      var gm = p.match(ganaKey);
      if(!gm) return '<div class="ans-part">' + kvFmt(p, true) + '</div>';
      return '<div class="ans-part ans-part-grid"><span class="ans-key">(' + esc(gm[1]) + ')</span><div class="ans-part-body">' +
        ansNestedSubqBody(p.slice(gm[0].length)) + '</div></div>';
    }).join('');
  }
  var parts = splitAnswerText(s, SUBQ_SPLIT);
  if(parts.length < 2) return kvFmt(s, true);
  return parts.map(function(p){
    var m = p.match(SUBQ_KEY);
    if(!m) return '<div class="ans-part">' + kvFmt(p, true) + '</div>';
    var hasNested = typeof ansNestedSubqBody === 'function';
    return '<div class="ans-part ans-part-grid"><span class="ans-key">(' + esc(m[1]) + ')</span><div class="ans-part-body">' +
           (hasNested ? ansNestedSubqBody(p.slice(m[0].length)) : kvFmt(p.slice(m[0].length), true)) + '</div></div>';
  }).join('');
}

// ★ 과제 채점 절차의 네 칸(주어진 조건 → 가정 → 지배 방정식 → 해석)으로 풀이를 가른다 (2026-10-02, 사용자 「유체 과제할 때
//   5단계 … 마지막 고찰은 빼고 4단계만」 — 과제 안내가 이 절차로 채점한다). 걸음에 `stage` 를 단 문항만 머리가 붙고,
//   안 단 문항은 종전 그대로다. 해석 안의 (a)(b) 묶음은 아래 renderOutlineSteps 가 그대로 맡는다.
// (`SOL_STAGE_*` · `solStagesHtml` 는 위 `reviewSet` IIFE 도 쓰므로 그 바로 위로 올렸다.)
// 교재풀이 첫 걸음이 「원리 이름: 식」 한 줄이면 지배 방정식 칸으로 뗀다. 문턱: 이름 2~24자(숫자 · 괄호 · = 없음) · 콜론 뒤가 수식 하나뿐 ·
//   첨자를 뺀 식에 소수나 두 자리 이상 수가 없다(대입한 계산 줄이 아니다) · 「=」 가 있다 · 걸음이 둘 이상. 실측 2026-11-24 교재풀이 7880문항 중 124.
//   못 보는 것: 이름 없이 식만 쓴 원리 줄 · 둘째 줄 이하의 원리 줄 — 그 문항은 전부 해석 칸이다.
function tbGoverningSplit(list){
  var first = list && list.length > 1 && typeof list[0] === 'string' ? list[0].trim() : '';
  var m = /^([^:：\\$()0-9=]{2,24}?)\s*[:：]\s*(\\\([^]+\\\))\s*\.?$/.exec(first);
  if(!m || m[2].split('\\(').length !== 2) return null;
  var t = m[2].replace(/[_^]\{[^{}]*\}|[_^][0-9A-Za-z]/g, '').replace(/\\[A-Za-z]+/g, '');
  if(/\d\.\d|\d{2,}/.test(t) || t.indexOf('=') < 0) return null;
  return {governing: [list[0]], rest: list.slice(1)};
}
function renderOutline(steps){
  steps = steps || [];
  var staged = steps.some(function(st){ return st && typeof st === 'object' && st.stage; });
  if(!staged) return renderOutlineSteps(steps);
  var parts = [], cur = null;
  steps.forEach(function(st){
    var stage = (st && typeof st === 'object' && st.stage) || (cur ? cur.stage : 'analysis');
    if(!cur || cur.stage !== stage){ cur = {stage: stage, items: []}; parts.push(cur); }
    cur.items.push(st);
  });
  // 식이 하나도 없는 「지배 방정식」 칸은 해석으로 접는다 — 식 없는 과목(기공 등)의 방법 문장이 「지배 방정식」 머리를 달았다
  //   (사용자 2026-11-28 「기공은 지배 방정식이란게 존재 안하면 이런건 빼야지」). 재는 것: 칸 걸음 글에 \( · $ · = 가 있나.
  //   못 보는 것: 식 없이 원리 이름만 쓴 걸음(예: 「연속 방정식을 쓴다」) — 그것도 해석으로 간다.
  parts.forEach(function(p){
    if(p.stage !== 'governing') return;
    var hasMath = p.items.some(function(st){
      var t = typeof st === 'string' ? st : String((st && st.text) || '');
      return /\\\(|\$|=/.test(t);
    });
    if(!hasMath) p.stage = 'analysis';
  });
  parts = parts.reduce(function(acc, p){
    var last = acc[acc.length - 1];
    if(last && last.stage === p.stage) last.items = last.items.concat(p.items); else acc.push(p);
    return acc;
  }, []);
  return parts.map(function(p){
    return '<div class="sol-stage"><div class="sol-stage-head">' + esc(OUTLINE_STAGE_LABEL[p.stage] || p.stage) + '</div>'
      + renderOutlineSteps(p.items, true) + '</div>';
  }).join('');
}
function renderOutlineSteps(steps, stageGroup){
  var groups = [], cur = null;
  (steps || []).forEach(function(st){
    var body = st, key = null;
    var isObj = st && typeof st === 'object' && !Array.isArray(st);
    var head = typeof st === 'string' ? st : (isObj ? String(st.text || '') : '');
    var m = head.match(SUBQ_KEY);
    if(m){
      key = m[1];
      if(isObj){
        // 얕은 사본 — 원본 데이터를 건드리면 리뷰 하이라이트·재렌더가 어긋난다.
        var cp = {};
        for(var k in st){ if(Object.prototype.hasOwnProperty.call(st, k)) cp[k] = st[k]; }
        cp.text = head.slice(m[0].length);
        body = cp;
      } else {
        body = st.slice(m[0].length);
      }
    }
    // ★ 같은 소문항 접두가 걸음마다 붙어 있으면 한 묶음이다 (2026-09-25, 전전 ch01 E58 — 사용자 「(a) 1. / (a) 1. …
    //   그냥 1. 2. 로」). 데이터는 걸음마다 「(a)」 를 소문항 분류 키로 달아 두는데(세션 4 판정), 키가 보일 때마다
    //   새 묶음을 열면 머리와 번호가 걸음마다 다시 시작했다. 키가 **바뀔 때만** 새 묶음.
    if(!cur || (key !== null && key !== cur.key)){ cur = { key: key, items: [] }; groups.push(cur); }
    cur.items.push(body);
  });
  // ★ 「풀이 해설」 접힘은 없다 — 산문 단계도 식 단계와 한 목록에 편다 (2026-09-20, 사용자 「풀이 해설 이거
  //   접는거 빼라니까 그 풀이가 필요하면 내부로 나타내라 했는데」). 09-13 에 접었고 09-18 에 교재문제에서만
  //   뺐다(공수2 ch07 M12) — 문항 탭에 남아 재지적. 필요한 설명은 단계 안에 쓰고, 긴 산문은 데이터에서 줄인다.
  var lis = function(items){
    return items.length
      ? '<ol class="q-outline' + (stageGroup && items.length === 1 ? ' single' : '') + '">' + items.map(function(st){ return '<li>' + renderStep(st) + '</li>'; }).join('') + '</ol>'
      : '';
  };
  // 키가 하나도 없으면 종전과 똑같이 단일 목록으로 — 소문제가 없는 문제는 달라지지 않는다.
  if(groups.length === 1 && groups[0].key === null) return lis(groups[0].items);
  return groups.map(function(g){
    return (g.key === null ? '' : '<div class="sub-head">(' + esc(g.key) + ')</div>') + lis(g.items);
  }).join('');
}

// 위 .steq-chain CSS 참고 — 체인식은 첫 '=' 에서만 쪼갠다(그 뒤 '=' 는 우변에 남는다).
function splitChainEq(raw){
  var s = String(raw == null ? '' : raw);
  var idx = s.indexOf('=');
  if(idx < 0) return null;
  // 좌변 끝 공백은 renderMath 가 &nbsp; 로 살려 등호 앞이 벌어진다(2026-09-19 「ΔE_e 뒤에 왤캐 띄우는거야」, 실측 9px) — 잘라 낸다.
  return {lhs: s.slice(0, idx).trim(), rhs: s.slice(idx).trim()};
}
// 등호를 맞출 묶음인가 — 좌변 꼴(숫자·부호·공백을 뺀 뼈대)이 모든 줄에서 같거나, 「= …」로 이어 쓰는 줄이 있을 때만.
// 서로 다른 양(κ 줄 다음 Δρ/ρ 줄)은 맞추지 않는다(2026-10-08 「k 저런건 안맞춰도 되잖아」 SYS-20261008-EQ-ALIGN-PARALLEL-ONLY).
function eqGroupAligns(eqs){
  var skel = null, cont = false, same = true;
  eqs.forEach(function(e){
    var sp = splitChainEq(e);
    if(!sp){ same = false; return; }
    if(sp.lhs === ''){ cont = true; return; }
    var k = sp.lhs.replace(/[0-9.,+\-−\s]|\\[,;!]/g, '');
    if(skel === null) skel = k; else if(k !== skel) same = false;
  });
  return cont || (same && skel !== null);
}
// 식이 하나이거나 맞출 묶음이 아니면 종전 그대로(.steq) 한 줄씩 쌓는다.
// 맞출 묶음이면 좌변/등호 두 칸 grid(.steq-chain)로 묶어 등호를 세로로 맞춘다.
function renderEqGroup(list){
  var raw = list || [], eqs = [];
  raw.forEach(function(e){
    var sp = typeof splitQuadCalcEqs === 'function' ? splitQuadCalcEqs(e) : null;
    if(sp) eqs = eqs.concat(sp); else eqs.push(e);
  });
  if(eqs.length < 2 || !eqGroupAligns(eqs)){
    return eqs.map(function(e){ return '<div class="steq mono">' + renderMathChained(e) + '</div>'; }).join('');
  }
  var cells = eqs.map(function(e){
    var sp = splitChainEq(e);
    if(!sp) return '<div class="steq steq-full mono">' + renderMath(e) + '</div>';
    return '<div class="steq steq-lhs mono">' + renderMath(sp.lhs) + '</div>' +
           '<div class="steq steq-rhs mono">' + renderMath(sp.rhs) + '</div>';
  }).join('');
  return '<div class="steq-chain">' + cells + '</div>';
}
// ★ 문단 수와 식 수가 같으면 문단마다 자기 식을 바로 붙인다 (신설 2026-09-05).
//   사용자: *"저렇게 식만 주루룩 나열하면 어케 내가 이해해 처음볼 때"* — 문장 셋을 다
//   읽은 뒤에야 식 셋이 몰려 나오면, 어느 문장이 어느 식을 말하는지 되짚어야 한다.
//   ★ `derivationSteps` 를 여러 개로 쪼개는 것으로 고치지 않는다 — 그러면 인쇄용
//   outline(`.fsteps li`)의 점(bullet)이 그만큼 늘어난다(같은 세션, 사용자 재지적:
//   *"3, 4단계는 왜 또 나뉘었냐 이거 하나로 합치라고 했잖아"*). 데이터는 한 단계 그대로
//   두고(`text`의 문단 구분 `\n\n` · `equations`의 줄 수), **렌더러만** 정확히 그 개수가
//   같을 때 짝지어 보여준다 — 개수가 안 맞는(문장 하나에 식 여럿, 또는 그 반대) 기존 단계는
//   전과 똑같이 문단 전체 다음에 식 전체를 보여준다(하위호환, 데이터를 안 건드린다).
function renderStep(st){
  if(st && typeof st === 'object' && !Array.isArray(st)){
    var eqs = st.equations || [];
    var paras = st.text != null ? String(st.text).split(/\n{2,}/) : [];
    if(paras.length > 1 && paras.length === eqs.length){
      return paras.map(function(p, i){
        return '<div class="sttext">' + fmtText(p) + '</div>' + renderEqGroup([eqs[i]]);
      }).join('');
    }
    var eqsHtml = renderEqGroup(eqs);
    return (st.text ? '<div class="sttext">' + kvFmt(st.text) + '</div>' : '') + eqsHtml;
  }
  return kvFmt(st);
}

/* ★★ 유도 슬라이드 모드 (신설 2026-08-18) — 사양 `docs/2026-08-18-슬라이드모드-튜토리얼-사양.md`.
   사용자: *"유도가 두가지로 바뀌면 어떨까 … 하나의 삽화와 문구로 슬라이드로 하면 거기서 먼가
   빌드업되고"* · 판정 *"유도슬라이드는 ㅇㅋ"*.

   ★ **자리를 뷰어에 안 박는다** — 어느 카드가 슬라이드인지는 데이터가 선언한다
     (`figure` 한 벌 + 단계의 `show`). 선언이 없으면 이 코드는 DOM 을 하나도 안 만든다.
     스키마 계약은 빌드 C50(`checks_content.derivation_slide_issues`)이 지킨다.
   ★ **감추는 대상은 「단계들이 이름을 부른 것의 합집합」뿐이다.** 삽화 안의 모든 `id` 를
     대상으로 삼으면 `defs`·`marker` 처럼 **이름만 있고 그릴 것이 없는 것**까지 감춰 그림이
     통째로 깨진다. 부르지 않은 것은 손대지 않는다.
   ★ **글은 감추지 않고 「지금 것만 보인다」** — 단계 `<li>` 는 전부 DOM 에 남고 인쇄에서는
     `@media print` 가 다시 펼친다(검색·인쇄가 죽지 않게 한다는 사양 조항).
   ★ **못 찾은 그룹을 조용히 넘기지 않는다** — 콘솔에 남긴다. 「없다」와 「못 찾았다」가 같아
     보이면 슬라이드가 반쪽만 돈 채 통과로 읽힌다(규칙 11).
   ★ 카드가 이론 절 흐름에 여러 장 펼쳐지므로(2026-11-20) 단계 번호는 전역이 아니라 **카드 자리 요소**에 든다
     (`host._slide` · `host._slideStep`) — 한 카드를 넘겨도 다른 카드의 단계가 안 움직인다. */
// ★ 런타임 상태를 안 들고 **데이터만 본다** — 「그 단계의 새것」은 앞 단계 `show` 와의 차집합이라
//   어느 방향으로 움직여도 같은 값이 나온다(앞서 «직전에 보던 것» 을 들었더니 뒤로 갈 때 꺼졌다).
function derivSlideSpec(f){
  var fig = f && f.figure;
  var steps = (f && f.derivationSteps) || [];
  if(!fig || !fig.svg || !steps.some(function(st){ return st && typeof st === 'object' && st.show; })) return null;
  var ids = [];
  steps.forEach(function(st){
    ((st && st.show) || []).forEach(function(gid){ if(ids.indexOf(gid) === -1) ids.push(gid); });
  });
  // ★ 삽화가 안 바뀌는 여러 단계는 한 슬라이드로 묶는다 (2026-09-05, 사용자: *"삽화가 변경되는
  //   지점을 기준으로 슬라이드를 나누는게 어떤가 … 잘게 쪼갠 것 같기도 하고"* — 대입 전/후처럼
  //   설명이 이어지는 단계가 그림은 그대로인데 슬라이드만 넘어가 위 맥락이 사라졌다). 판정은
  //   `show` 목록이 **직전 단계와 집합으로 같은가** 하나다 — 같으면 같은 슬라이드에 쌓인다.
  var groups = [];
  steps.forEach(function(st, i){
    var show = (st && st.show) || ids;
    var key = show.slice().sort().join('');
    var last = groups[groups.length - 1];
    if(last && last.key === key) last.indices.push(i); else groups.push({key: key, show: show, indices: [i]});
  });
  return { fig: fig, steps: steps, ids: ids, groups: groups };
}
function applyDerivSlide(card){
  var slide = card && card._slide;
  if(!slide) return;
  var on = !!viewerSettings.derivSlideMode;
  var groups = slide.groups;
  if(card._slideStep >= groups.length) card._slideStep = groups.length - 1;
  if(!(card._slideStep >= 0)) card._slideStep = 0;
  var derivSlideStep = card._slideStep;
  // ★★★ **감춤은 속성으로 건다 — `el.hidden = true` 는 SVG 에서 아무 일도 안 한다**
  //   (열린 날 2026-08-18, 사용자: *"슬라이드는 괜찮은데 삽화가 안달라지는데"*).
  //   `hidden` 은 **HTMLElement 의 프로퍼티**라 `SVGGElement` 에 대입하면 그냥 JS 값 하나가
  //   붙을 뿐 **속성이 안 생기고**, 그래서 `[hidden]{display:none!important}` 가드가 안 걸린다.
  //   ★ 더 나쁜 것은 **읽기도 같은 프로퍼티로 하면 「감춰졌다」로 보인다**는 것이다 —
  //     내 확인 코드가 정확히 그렇게 통과했다(규칙 11 「미검증과 검증이 겉모습이 같다」).
  //   → `setAttribute`/`removeAttribute` 로 건다. HTML·SVG 어느 쪽에서나 같은 뜻이다.
  function setHidden(el, want){
    // Standalone SVG has no HTML [hidden] stylesheet.
    if(el instanceof SVGElement){
      if(want&&!el.hasAttribute('hidden'))el._slideDisplay=el.getAttribute('display');
      if(want)el.setAttribute('display','none');
      else if(el.hasAttribute('hidden')){
        if(el._slideDisplay==null)el.removeAttribute('display');
        else el.setAttribute('display',el._slideDisplay);
      }
    }
    if(want) el.setAttribute('hidden', ''); else el.removeAttribute('hidden');
  }
  var lis = card.querySelectorAll('.fsteps > li');
  var curGroup = groups[derivSlideStep] || { indices: [] };
  for(var i = 0; i < lis.length; i++) setHidden(lis[i], on && curGroup.indices.indexOf(i) === -1);
  var cur = { show: curGroup.show };
  // ★★ **꺼짐(펼친 글) 상태에서는 「마지막 단계의 그림」을 보여준다** (고침 2026-08-18,
  //   사용자: *"첫 화면 경로 B 화살표 서로 반대방향으로 2개가 겹쳤어"*).
  //   처음엔 모든 그룹을 켰는데, 빌드업 삽화에는 **서로 배타인 조각**이 있다 — 같은 선의
  //   진행 방향을 뒤집는 표시 둘이 대표적이고, 합집합으로 켜면 그 둘이 겹쳐서 그려진다.
  //   마지막 단계가 곧 **다 쌓인 완성본**이라 그것을 기본 그림으로 삼는다.
  //   ★ `show` 가 없는 단계는 삽화 전체를 보여준다 — 무엇을 감출지는 저자가 적은 만큼만이다.
  var last = slide.steps[slide.steps.length - 1] || {};
  var showing = on ? (cur.show || slide.ids) : (last.show || slide.ids);
  var fig = card.querySelector('.fslide-fig');
  // ★★ **이번 단계에서 새로 나온 조각**을 그림 안에서 짚는다(위 `.fslide-old` 주석이 정본).
  //   판정은 «지금 보이는 것 − 직전에 보이던 것» 하나다 — 화살표가 뒤집히면 옛 표시가 빠지고
  //   새 표시가 들어오므로 그 새것이 곧 «바뀐 자리» 다. 처음 그릴 때는 아무것도 안 짚는다
  //   (전부 새것으로 칠하면 아무것도 안 짚은 것과 같다).
  // ★★ 기준은 **«그 단계의 새것»** 이다 — 직전 화면과의 차이가 아니다 (고침 2026-08-19, 사용자:
  //   *"다음 단계 후 이전 단계로 누르면 이전 단계 색 있는 상태 유지되어야 하는데 꺼지네"*).
  //   런타임에 «직전에 보던 것» 을 들고 비교했더니 뒤로 갈 때 차이가 0 이라 전부 연해졌다.
  //   데이터의 **앞 단계 show 목록**과 비교하면 어느 방향으로 움직여도 같은 그림이 나온다(멱등).
  var prevShow = derivSlideStep > 0 ? groups[derivSlideStep - 1].show : null;
  var entering = (on && prevShow)
    ? showing.filter(function(gid){ return prevShow.indexOf(gid) === -1; }) : [];
  var carried = on && !!prevShow;               // 첫 단계에는 «앞 단계» 가 없다 — 아무것도 안 연하게 한다
  slide.ids.forEach(function(gid){
    var el = svgGroupById(fig, gid);
    if(!el){ console.warn('[슬라이드] 삽화에서 그룹을 못 찾았다 — ' + gid); return; }
    setHidden(el, showing.indexOf(gid) === -1);
    // 앞 단계부터 있던 것은 연하게 · 이번에 더해진 것만 진하게(위 `.fslide-old` 주석이 정본).
    el.classList.toggle('fslide-old', !!carried && showing.indexOf(gid) !== -1
                                      && entering.indexOf(gid) === -1);
  });
  // ★ 기준선 대비 바뀐 조각 — 검수색으로 따로 짚는다(단계 강조와 뜻이 다르므로 색을 가른다).
  //   목록은 데이터가 준다(`review.py` 가 그룹 단위로 대조한다) — 뷰어는 칠하기만 한다.
  (slide.fig._reviewChangedGroups || []).forEach(function(gid){
    var el = svgGroupById(fig, gid);
    if(!el) return;
    el.classList.add('fslide-changed');
    // ★ 배경 틴트용 rect 를 뒤에 한 번만 깐다(단계를 넘나들 때마다 이 함수가 다시 돌므로
    //   이미 있으면 새로 안 만든다). 숨은 그룹은 bbox 가 0 이라 자동으로 안 그려진다.
    if(!el.querySelector(':scope > rect.fslide-changed-bg')){
      try{
        var bb = el.getBBox();
        if(bb.width > 0 && bb.height > 0){
          var pad = 4;
          var rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
          rect.setAttribute('class', 'fslide-changed-bg');
          // 검수 모드 CSS가 없을 때 SVG의 기본 검정으로 내용을 가리지 않는다.
          rect.setAttribute('fill', 'none');
          rect.setAttribute('pointer-events', 'none');
          rect.setAttribute('x', bb.x - pad);
          rect.setAttribute('y', bb.y - pad);
          rect.setAttribute('width', bb.width + pad * 2);
          rect.setAttribute('height', bb.height + pad * 2);
          rect.setAttribute('rx', 4);
          el.insertBefore(rect, el.firstChild);
        }
      }catch(e){}
    }
  });
  var toggle = card.querySelector('[data-slide-toggle]');
  var count = card.querySelector('.fslide-count');
  var nav = card.querySelector('.fslide-nav');
  if(toggle){
    toggle.textContent = '슬라이드: ' + (on ? '켜짐' : '꺼짐');
    toggle.classList.toggle('on', on);
  }
  if(count){
    setHidden(count, !on);          // HTML 이라 프로퍼티도 되지만 한 자리에서 한 방식만 쓴다
    count.textContent = '단계 ' + (derivSlideStep + 1) + ' / ' + groups.length;
  }
  if(nav){
    setHidden(nav, !on);
    // ★★ **양 끝에서는 끈다 — 순환하지 않는다** (고침 2026-08-19, 사용자: *"1/6단계에서
    //   이전단계 누르면 6/6단계로 가지면 안되는데"*). 빌드업은 **선형**이라 1단계의 「이전」은
    //   갈 곳이 없고, 거기서 마지막 단계로 튀면 「처음으로 돌아왔다」가 아니라 «결론이 먼저
    //   나오는» 화면이 된다. 검수 이동은 찾은 것들 사이를 **도는** 자라 순환이 맞았지만
    //   그 판정을 여기로 옮긴 것이 잘못이었다 — 같은 자료의 표 뷰어도 압력 블록 이동을
    //   양 끝에서 끈다(선례).
    var prev = nav.querySelector('[data-slide-prev]'), next = nav.querySelector('[data-slide-next]');
    if(prev) prev.disabled = derivSlideStep === 0;
    if(next) next.disabled = derivSlideStep >= groups.length - 1;
  }
}
// 유도 카드 한 장을 자리 요소(host — 이론 절 흐름의 `.deriv-host`)에 그린다(2026-11-20 — 덱 한 장씩에서 절마다 펼침으로).
// 유도 0건 장은 자리 자체가 안 생기므로 빈 컬렉션 가드가 필요 없다(renderSectionFlows 가 카드가 있을 때만 부른다).
function renderDerivCard(host, f){
  if(!host || !f) return;
  var varsHtml = Object.keys(f.variables).map(function(k){
    // ★ 구분자는 **짧은 줄표(–)** 다 (2026-08-07 사용자 결정: *"작대기가 너무 긴 것 같은데
    //   약간 짧은 것 못하나"* → *"짧은 것. 전부다"*). 데이터의 줄표를 전부 바꿔 놓고 이 한 줄을
    //   두면 **같은 화면에 두 길이가 섞인다** — 실제로 그렇게 남아 있던 자리다.
    //   ★ 이건 공통 뷰어라 다른 과목 화면에도 적용된다. 순수 조판 변경이라 뜻은 안 바뀐다.
    //   ★★ 기호에 `imath` 를 붙인다 (2026-08-13, 회귀 케이스가 잡은 자리).
    //   변수표는 `.fvars`(본문 글꼴 13.5px) 안이라 **여기만 수식이 본문 글꼴로 그려지고 있었다** —
    //   바로 위 헤드라인의 같은 글자는 등폭이다(실측 15px 기준 `m` 폭 12.51 vs 8.79).
    //   사용자가 *"같은 글자가 자리마다 달라 보인다"* 고 한 부류의 한 자리다.
    return '<div><b class="imath">' + renderMath(k) + '</b> – ' + fmtText(f.variables[k]) + '</div>';
  }).join('');
  // ★ 이해도 체크는 **카드 끝에만** 둔다 (2026-08-01 — 이론 절과 같은 부류로 함께 되돌림).
  //   사용자 지적은 이론 화면에서 나왔지만, 유도 단계 사이에 끼우는 것도 **같은 기제·같은 증상**이라
  //   한쪽만 고치면 화면마다 규칙이 갈린다(AGENTS 규칙 7 — 인스턴스가 아니라 부류로 고친다).
  var slide = derivSlideSpec(f);
  host._slide = slide;
  host._slideStep = 0;                    // 첫 단계부터 — 남의 단계 번호를 물려받지 않는다
  var stepsHtml = f.derivationSteps.map(function(st){
    return '<li>' + renderStep(st) + '</li>';
  }).join('');
  // ★★ 유도 슬라이드 — 삽화는 **카드에 한 벌**이고 단계는 그 위에서 무엇을 보일지만 고른다.
  //   선언(`figure` + 단계의 `show`)이 없으면 아래 두 조각이 통째로 안 만들어진다.
  // ★★★ **전체-박스 배지를 쓰지 않는다** (2026-08-29 뒤집음, 사용자: *"그 강조 표시 얘기한건
  //   삽화 내에서도 일부만 바뀌었거나 했을 때 그것만 나타내던가 하라는거였어 … 계속 그냥 삽화
  //   전체에 대해서만 하이라이트 걸잖아"* · *"변경점 표시는 꺼지면 꺼져야지"*).
  //   슬라이드 삽화는 **조각 단위 표시**(`.fslide-changed`, 아래 `applyDerivSlide`)가 이미 있으므로
  //   `diagrams`(배열)용 전체-박스 `.review-diagram`/`.review-badge`(2026-08-19 신설)를 여기서는
  //   안 쓴다 — 그 둘을 같이 걸면 «바뀐 조각만» 요청이 «전체가 바뀜»으로 덮인다.
  //   `.fslide-changed` 는 `.review-mode` 를 따른다(토글이 꺼지면 꺼진다) — 전체-박스 쪽이
  //   토글 밖이었던 것은 그 조각이 «전체 다시 그림»이라 가릴 대상이 없었기 때문이고, 조각
  //   단위는 가릴 대상(그 그룹)이 있으므로 다른 하이라이트와 같은 토글을 쓴다.
  // ★ 그림과 이동 막대(토글·단계·이전/다음)를 **분리**해 이동 막대를 설명(fsteps) 아래로
  //   내린다(2026-09-03 사용자 지적: *"지금은 삽화만 보고 다음 누르게 되네 내용보기보단"*) —
  //   시선 순서를 삽화 → 설명 → 다음 단계로 맞춘다. 조회는 전부 `card.querySelector` 로
  //   카드 범위만 보므로(위 `applyDerivSlide`) DOM 위치를 옮겨도 동작은 그대로다.
  // A static derivation figure is still part of the explanation without a show sequence.
  var slideFigHtml = !slide ? (f.figure && f.figure.svg ?
    '<div class="fslide-fig" data-static-formula>' + f.figure.svg + '</div>' : '') :
    '<div class="fslide-fig">' + slide.fig.svg + '</div>';
  // ★ 넘길 장이 하나뿐이면 슬라이드 막대를 안 그린다 — 그림은 위에서 그대로 보인다
  //   (2026-10-17 사용자 「슬라이드 1장만 만들거면 왜 슬라이드 표시를 하지」).
  var slideBarHtml = (!slide || slide.groups.length < 2) ? '' :
    '<div class="fslide-bar">' +
      '<button class="tool-toggle" type="button" data-setting-keys="derivSlideMode" data-slide-toggle>슬라이드: 꺼짐</button>' +
      '<span class="fslide-count" hidden></span>' +
      '<span class="fslide-nav" hidden>' +
        '<button class="fslide-btn" type="button" data-slide-prev>← 이전 단계</button>' +
        '<button class="fslide-btn" type="button" data-slide-next>다음 단계 →</button>' +
      '</span>' +
    '</div>';
  // appliesTo(신설) — "이런 형태이니 이 공식으로 접근한다"를 **공식보다 위**에 둔다.
  // 형태를 알아보는 것이 곧 방법 선택 능력(문제 설계 축 C)인데, 종전에는 결과 공식이 먼저 나오고
  // 적용 조건이 아래 설명에 묻혀 있어 순서가 뒤집혀 있었다(사용자 지적).
  var appliesHtml = f.appliesTo
    ? '<div class="fapplies"><span class="fapplies-k">이런 형태일 때</span>'
      + '<span>' + fmtText(f.appliesTo) + '</span></div>'
    : '';
  var tagsHtml = f.assumptions.map(function(a){ return '<span class="ftag">' + fmtText(a) + '</span>'; }).join('');
  // 2026-07-26: 출처는 화면에 띄우지 않는다 — 이론 절(아래 theoryList)에는 이미 적용돼 있었는데
  // 유도·연습문제에는 안 되어 있어 `출처 표기 형식 예시
  // **내부 도구 경로까지** 독자 화면에 샜다(사용자 지적). 제작·감사용 근거이지 독자용 정보가 아니다.
  // 데이터에는 그대로 남긴다 — audit_content 5a가 sourceRef를 세고 규칙 2의 근거가 된다.
  var srcHtml = '';
  var nSteps = f.derivationSteps.length;
  var noteHtml = '<div class="fnote' + reviewClass(f, 'notes') + '">' + fmtText(f.notes) + srcHtml + '</div>';
  var derivFoldHtml = nSteps
    ? '<details class="deriv-more"><summary>유도 과정 펼치기 (' + nSteps + '단계)</summary>' +
        slideFigHtml +
        '<ol class="fsteps' + reviewClass(f, 'derivationSteps') + '">' + stepsHtml + '</ol>' +
        slideBarHtml +
        noteHtml +
      '</details>'
    : (slideFigHtml + slideBarHtml + noteHtml);
  host.innerHTML =
    // 진도 밖 접기는 카드가 아니라 그 카드가 든 **이론 절**이 맡는다(2026-11-20) — 카드에 따로 걸면 절 판정과 카드 판정이 갈린다.
    '<div class="fcard">' +
      // topic 에도 \( … \) 식이 온다(수치해석 ch19 「심슨의 1/3 공식」 · 응용열역학 ch11) — esc 로 찍으면 역슬래시째 보였다(2026-11-22 1층 스캔)
      '<div class="ftopic">' + fmtText(f.topic) + bookSecHtml(f.sourceRef) + '</div>' +
      '<div class="fcard-name serif">' + fmtText(f.name) + '</div>' +
      appliesHtml +
      '<div class="fmath mono' + reviewClass(f, 'latex') + '">' + renderMathLines(f.latex) + '</div>' +
      renderDiagrams(f.diagrams, f) +
      '<div class="fvars' + reviewClass(f, 'variables') + '">' + varsHtml + '</div>' +
      '<div class="ftag-row">' + tagsHtml + '</div>' +
      derivFoldHtml +
      renderPitfalls(f.pitfalls, f) +
      // 2026-08-01: 전부 여기(카드 끝)에 모은다 — `afterStep` 으로 거르면 화면에서 사라진다.
      renderComprehensionChecks(f.comprehensionChecks || [], f) +
    '</div>';
  applyDerivSlide(host);                  // 선언이 없으면(host._slide === null) 아무것도 안 한다
}
// 슬라이드 토글·단계 넘김 — 이론 목록에 **위임 하나**다. 버튼마다 걸면 카드를 다시 그릴 때마다
// 새로 걸어야 하고, 한 번 빠뜨리면 「눌러도 아무 일 없는」 자리가 생긴다. 상태는 누른 카드의 자리 요소에 든다.
document.getElementById('theoryList').addEventListener('click', function(e){
  var t = e.target.closest ? e.target.closest('button') : null;
  var host = t && t.closest('.deriv-host');
  if(!host || !host._slide) return;
  if(t.hasAttribute('data-slide-toggle')){
    updateViewerSettings({derivSlideMode: !viewerSettings.derivSlideMode});
    // 설정은 전역(모든 슬라이드 카드가 함께 켜진다)이라 펼쳐진 카드를 전부 첫 단계부터 다시 맞춘다 —
    //   꺼져 있던 동안의 번호는 뜻이 없다.
    document.querySelectorAll('#theoryList .deriv-host').forEach(function(h){
      if(!h._slide) return;
      h._slideStep = 0;
      applyDerivSlide(h);
    });
    return;
  }
  // 선형이라 끝에서 멈춘다(위 `applyDerivSlide` 의 주석이 정본) — 끝의 버튼은 꺼져 있으므로
  // 여기 오지도 않지만, 상태를 만지는 쪽에서도 범위를 지킨다.
  var n = host._slide.groups.length;
  if(t.hasAttribute('data-slide-prev')){ host._slideStep = Math.max(0, host._slideStep - 1); applyDerivSlide(host); return; }
  if(t.hasAttribute('data-slide-next')){ host._slideStep = Math.min(n - 1, host._slideStep + 1); applyDerivSlide(host); }
});

/* ★★ 절 흐름 — 이론 절 → 유도 → 예제 (2026-11-20, 사용자 「제안대로 예제·유도만 합쳐」).
   배경: 같은 절 내용이 이론·유도·예제 탭으로 흩어져 탭 전환이 「벽」이 됐다 — 「절 하나 = 이론 → 「왜 이 식이
   나오나」(유도) → 그 절 예제, 한 흐름으로 내려간다」. 카드는 덱 한 장씩이 아니라 **절 끝에 전부 펼친다.**
   유도 카드의 절 — 새 필드를 안 만든다: ⑴ `sectionRef`(선언한 과목만) ⑵ `formulaSectionIdx`(문항 relatedFormulas →
   section, 없으면 학습목표 relatedSections). 예제는 문항 `section`. 어느 쪽도 이론 절을 못 대면 「이 장 전체」 블록으로 간다.
   요약 카드(`kind: "summary"`)는 공식 탭 몫이라 여기 없다. `hiddenTabs` 의 `example`·`derivation` 선언은 그 블록을 뺀다. */
function derivSectionOf(f){
  var secs = progressSections();
  if(f && f.sectionRef && secs.some(function(s){ return s.id === f.sectionRef; })) return f.sectionRef;
  if(f && Object.prototype.hasOwnProperty.call(formulaSectionIdx, f.id)){
    var s = secs[formulaSectionIdx[f.id]];
    if(s) return s.id;
  }
  return '';
}
// 예제(basic) 전부 — 진도로 거르지 않는다(진도 밖 절의 예제는 그 절과 함께 접힌다). 작성 순서 그대로.
function basicExamples(){
  return (CH.practice || []).filter(function(p){ return p && p.difficulty === 'basic'; });
}
function exampleSectionOf(p){
  var sid = p && p.section;
  return (sid && progressSections().some(function(s){ return s.id === sid; })) ? sid : '';
}
// 좌우로 놓은 납작한 삽화(fig-eq-pair)는 viewBox 를 그림 내용 둘레(여백 12)로 좁혀 글자를 키운다 — 내용보다 넓은 viewBox 의 빈 좌우가
//   좌우 배치에서 글자를 9.4px 까지 줄였다(2026-11-23 실측, 하한 12px — .cancel-note 주석의 삽화 글자 하한). 좁혀도 가장 작은 글자가
//   12px 밑이면 짝을 풀어 위아래 배치로 되돌린다. 좁은 화면(그리드가 아닐 때)은 손대지 않는다.
function fitFigEqPairs(){
  document.querySelectorAll('#theoryList .fig-eq-pair, #theoryList .fig-text-pair').forEach(function(pair){
    if(pair.classList.contains('fig-eq-fit')) return;               // 한 번 맞춘 짝은 다시 재지 않는다
    // 글 짝은 감싸개가 display:contents(떠 있는 그림 — CSS .fig-text-pair 주석)라 상자가 없다 — 그림 상자로 보임을 잰다.
    var isText = pair.classList.contains('fig-text-pair');
    var probe = isText ? pair.querySelector(':scope > :not(.fig-text-side)') : pair;
    if(getComputedStyle(pair).display !== (isText ? 'contents' : 'grid') || !probe || !probe.getClientRects().length) return;   // 숨은 탭에서는 getBBox 가 0 — 보일 때 다시 부른다
    var lf = pair.querySelector('.lecfig-pair');
    if(lf){ if(fitImagePair(pair, lf)) pair.classList.add('fig-eq-fit'); return; }
    var svg = pair.querySelector('.diagram-box svg');
    if(!svg || !svg.viewBox || !svg.viewBox.baseVal) return;
    // baseVal 은 살아 있는 객체라 setAttribute 뒤에 좁힌 값으로 바뀐다 — 원래 값을 data-vb0 에 떠 두고 그것으로 되돌린다
    //   (2026-11-24 실측: 되돌림이 좁힌 값을 다시 써서 짝을 푼 그림이 1.26배로 커지고 선 · 화살이 굵어졌다).
    if(!svg.getAttribute('data-vb0')) svg.setAttribute('data-vb0', svg.getAttribute('viewBox'));
    var v0 = svg.getAttribute('data-vb0').trim().split(/[\s,]+/).map(Number), vb = {x: v0[0], y: v0[1], width: v0[2], height: v0[3]}, bb;
    svg.setAttribute('viewBox', svg.getAttribute('data-vb0'));
    svg.style.width = '';
    if(isText) probe.style.removeProperty('--side-w');             // 다시 잴 때 옛 폭에 끌려가지 않게
    try { bb = svg.getBBox(); } catch(e){ return; }
    if(!bb || !bb.width) return;
    // 좁혀서 키우되 가장 큰 글자가 산문 본문 px 를 넘게 키우지는 않는다(원래부터 넘던 그림은 원래 배율에서 멈춘다) —
    //   사용자 2026-11-24 「삽화 내 주요 글자 크기가 산문의 일반크기보다 커야할 이유가 없는데」 · 「평균속도 정의 삽화만 확대당한게 아닌거같은데」.
    var s0 = svg.getBoundingClientRect().width / vb.width, maxFs = 0;
    svg.querySelectorAll('text').forEach(function(t){ var fs = parseFloat(t.getAttribute('font-size')); if(fs > maxFs) maxFs = fs; });
    var bodyPx = parseFloat(getComputedStyle(pair.closest('.theory-c') || document.body).fontSize) || 15.5;
    var sMax = maxFs ? Math.max(s0, bodyPx / maxFs) : Infinity;
    var x0 = Math.max(vb.x, bb.x - 12), x1 = Math.min(vb.x + vb.width, bb.x + bb.width + 12);
    if(x1 - x0 < vb.width) svg.setAttribute('viewBox', x0 + ' ' + vb.y + ' ' + (x1 - x0) + ' ' + vb.height);
    // 곁 그림은 배율 1.0 폭(좁힌 viewBox 폭 + 상자 테두리·여백)까지만 — 상한은 CSS 의 본문 50 %. 글자 검사(checks_svg.side_figure_render_width)와 같은 규칙.
    if(isText) probe.style.setProperty('--side-w', (svg.viewBox.baseVal.width + (probe.getBoundingClientRect().width - svg.getBoundingClientRect().width)) + 'px');
    if(svg.getBoundingClientRect().width / svg.viewBox.baseVal.width > sMax + 1e-3) svg.style.width = (svg.viewBox.baseVal.width * sMax) + 'px';
    var w = svg.getBoundingClientRect().width, vw = svg.viewBox.baseVal.width, small = Infinity;
    svg.querySelectorAll('text').forEach(function(t){ var fs = parseFloat(t.getAttribute('font-size')); if(fs) small = Math.min(small, fs * w / vw); });
    pair.classList.add('fig-eq-fit');
    if(small < 12){                                   // 그래도 작으면 짝을 푼다
      pair.style.width = '';
      svg.style.width = '';
      svg.setAttribute('viewBox', svg.getAttribute('data-vb0'));
      pair.classList.add('fig-eq-unpaired');
    }
  });
  queueXScroll();   // 짝을 맞추거나 푼 뒤 떠 있는 그림의 곁을 다시 잰다(arrangeLecFigs)
}
// 이미지 글 짝 판정 — 표시 폭이 원래 화면 폭(displayWidth, 없으면 naturalWidth)의 IMG_PAIR_MIN_SCALE 밑이거나 가로/세로 ≥ 3 이면
//   짝을 풀어 위아래로 되돌린다. 0.6 은 고른 값: 교재 그림은 displayWidth 에서 라벨이 본문 작은 글자(약 12px)쯤이라 60% 면 7px 남짓,
//   그 밑은 그림 안 글자를 못 읽는다. 크기를 못 재면(이미지 로드 전, 데이터에 화소 크기 없음) 로드 뒤 다시 부른다 — 돌려준 값 false.
//   못 보는 것: 그림 안 실제 글자 크기(이미지라 잴 수 없다 — 비율로만 본다).
var IMG_PAIR_MIN_SCALE = 0.6;
function imgPairVerdict(shown, orig, nw, nh){
  if(nw && nh && nw / nh >= 3) return 'unpair';
  return (orig && shown < IMG_PAIR_MIN_SCALE * orig) ? 'unpair' : 'pair';
}
function fitImagePair(pair, fig){
  var img = fig.querySelector('img');
  if(!img) return true;
  var nw = img.naturalWidth || +img.getAttribute('width') || 0, nh = img.naturalHeight || +img.getAttribute('height') || 0;
  var orig = +fig.getAttribute('data-orig-w') || nw;
  if(!orig || !nh){
    if(!img.complete) img.addEventListener('load', function(){ fitFigEqPairs(); }, {once: true});
    return false;
  }
  if(!fig.style.maxWidth) fig.style.maxWidth = (orig + 18) + 'px';
  if(imgPairVerdict(img.getBoundingClientRect().width, orig, nw, nh) === 'unpair'){
    pair.style.width = '';
    fig.style.width = (orig + 18) + 'px';
    pair.classList.add('fig-eq-unpaired');
  }
  return true;
}
function renderSectionFlows(){
  var derivs =hiddenPages.indexOf('derivation') >= 0 ? []
    : ((CH.derivation && CH.derivation.formulas) || []).filter(isDerivCard);
  var examples = hiddenPages.indexOf('example') >= 0 ? [] : basicExamples();
  // 빈칸 풀이(기초 아닌 연습) — 예제 다음 칸(2026-11-23 「응용 제안대로」). 예제와 같은 카드(renderExampleCard)라 빈칸 답 · 최종 답 잠금이 같다.
  var blanksPrac = (CH.practice || []).filter(function(p){ return p && p.difficulty !== 'basic'; });
  document.querySelectorAll('#theoryList .sec-flow[data-flow-sec]').forEach(function(box){
    var sid = box.getAttribute('data-flow-sec');
    var ds = derivs.filter(function(f){ return derivSectionOf(f) === sid && !document.querySelector('.deriv-inline [data-fid="' + f.id + '"]'); });
    var es = examples.filter(function(p){ return exampleSectionOf(p) === sid; });
    var bs = blanksPrac.filter(function(p){ return exampleSectionOf(p) === sid; });
    if(!ds.length && !es.length && !bs.length){ box.innerHTML = ''; box.hidden = true; return; }
    var html = sid ? '' : '<div class="sec-flow-title">이 장 전체</div>';
    if(ds.length){
      html += '<div class="sec-flow-part sec-flow-deriv"><div class="sec-flow-head">' + esc(DERIV_LABEL) + '</div>' +
        ds.map(function(f){ return '<div class="deriv-host" id="formula-' + esc(f.id) + '" data-fid="' + esc(f.id) + '"></div>'; }).join('') + '</div>';
    }
    // 예제와 빈칸 풀이는 한 칸이다(2026-11-23, 사용자 「예제랑 빈칸 풀이랑 왜 따로냐 · 옛날 잔재」). 데이터의 차이(예제 = 소문항마다 한 걸음,
    //   빈칸 풀이 = 2~3 걸음을 풀이틀로 잇는다)는 그대로 두고, 화면에서는 한 걸음짜리 → 이어지는 것 순으로 한 목록에 놓는다.
    if(es.length || bs.length){
      html += '<div class="sec-flow-part sec-flow-example"><div class="sec-flow-head">예제</div>' +
        es.map(function(p, i){
          var pid = p.id || (sid + '-' + i);
          return '<div class="ex-host" id="example-' + esc(pid) + '" data-pid="' + esc(pid) + '"></div>';
        }).join('') +
        bs.map(function(p, i){
          var pid = p.id || (sid + '-b' + i);
          return '<div class="ex-host blank-host" id="blank-' + esc(pid) + '" data-pid="' + esc(pid) + '"></div>';
        }).join('') + '</div>';
    }
    box.innerHTML = html;
    box.hidden = false;
    box.querySelectorAll('.blank-host').forEach(function(h, i){
      try { renderExampleCard(h, bs[i]); }
      catch(err){ console.error('[viewer] 빈칸 풀이 카드 실패: ' + bs[i].id, err); }
    });
    // 심화 문항이라도 작도부터 시작하는 절에서는 역산 예제보다 먼저 둔다.
    box.querySelectorAll('.blank-host').forEach(function(h,i){
      if(bs[i].mohrConstruction){
        var first=h.parentElement.querySelector('.ex-host:not(.blank-host)');
        if(first) first.before(h);
      }
    });
    var dh = box.querySelectorAll('.deriv-host');
    ds.forEach(function(f, i){
      try { renderDerivCard(dh[i], f); }
      catch(err){ console.error('[viewer] 유도 카드 실패: ' + f.id, err); }
    });
    var eh = box.querySelectorAll('.ex-host:not(.blank-host)');
    es.forEach(function(p, i){
      try { renderExampleCard(eh[i], p); }
      catch(err){ console.error('[viewer] 예제 카드 실패: ' + p.id, err); }
    });
  });
  fitFigEqPairs();
  // 단락 뒤에 끼운 유도 카드(deriv-inline)를 그린다 — 절 끝 칸에서는 위에서 뺐다.
  document.querySelectorAll('#theoryList .deriv-inline .deriv-host').forEach(function(h){
    var f = derivs.filter(function(x){ return x.id === h.getAttribute('data-fid'); })[0];
    if(!f){ h.parentNode.hidden = true; return; }
    try { renderDerivCard(h, f); }
    catch(err){ console.error('[viewer] 유도 카드 실패: ' + f.id, err); }
  });
  // 그 절의 교재 문제(2026-11-20) — 유도 → 예제 다음 칸. 안에서 syncChapterFlow·syncKindFilter 까지 부른다.
  try { renderTextbook(); }
  catch(err){ console.error('[viewer] 교재 문제 칸 실패', err); syncChapterFlow(); }
}
// 「이 장 전체」 블록 — 어느 절에도 안 묶인 카드라, 진도가 끝까지일 때만 보인다(itemInRange 의 ⑶과 같은 규칙).
//   문제 칸(.sec-flow-problems)만은 진도와 상관없이 보인다 — 문제는 이미 itemInRange 로 걸러 실었다.
function syncChapterFlow(){
  var box = document.querySelector('#theoryList .sec-flow-chapter');
  if(!box) return;
  var full = progressIsFull();
  var probs = box.querySelector('.sec-flow-problems');
  Array.prototype.forEach.call(box.children, function(c){
    if(c.classList.contains('sec-flow-part') && !c.classList.contains('sec-flow-problems')) c.hidden = !full;
  });
  box.hidden = !box.children.length || (!full && !probs);
}
// ---- 공식 탭 (신설 2026-09-19) — 요약 카드를 목록으로. 유도 카드와 같은 클래스(fcard)를 쓴다 ----
// 시안 layoutPilot:"focus" — 식 줄 아래 고정 자리 「이렇게 틀린다」. 그 식 카드의 pitfalls 첫 항목(source 있는 것)만 옮긴다 —
//   새 글을 짓지 않는다(절대 규칙 2). 유도 카드가 요약 줄에 묶여 따로 안 실리면 그 카드의 pitfalls 도 본다.
function formulaTrapLine(f){
  if(CH.layoutPilot !== 'focus') return '';
  var fs = (CH.derivation && CH.derivation.formulas) || [];
  var cands = [f].concat([].concat(f.latexRefs || []).filter(Boolean).map(function(id){
    return fs.filter(function(g){ return g.id === id; })[0];
  }).filter(Boolean));
  var p = null;
  cands.some(function(c){ p = (c.pitfalls || []).filter(function(x){ return x && x.trap && x.source; })[0]; return !!p; });
  if(!p) return '';
  // 손으로 쓴 한 줄(pitfalls[].trap)만 싣는다 — 첫 문장 자동 자르기는 「부호 결정이 계산보다 중요합니다」처럼 무엇을 조심하는지
  //   빠진 줄을 냈다(사용자 2026-11-22 「제안대로」 → 공식마다 한 줄을 데이터에 쓴다). 나머지는 유도 카드의 「잘 놓쳐요」에 있다.
  return '<div class="formula-trap"><b>이렇게 틀린다</b>' + fmtText(p.trap) + '</div>';
}
function renderFormulaList(){
  var box = document.getElementById('formulaList');
  if(!box) return;
  var coll = document.getElementById('formulaCollection');
  if(coll) coll.hidden = hiddenPages.indexOf('formula') >= 0;
  if(coll && coll.hidden){ box.innerHTML = ''; return; }
  // ★ 공식 모음집 — 유도 카드의 결과식과 요약 카드의 식을 **식만** 한 줄씩 모은다(2026-09-19 사용자
  //   「공식은 이론이랑 유도 공식 모음집으로 해야 하지 않나 … 공식은 공식만 그냥 모아놔야 하는데」).
  //   설명·단계는 유도 탭 몫이라 여기 싣지 않는다. 유도 카드 줄에는 그 카드로 가는 단추를 단다.
  // ★ 요약 줄이 유도 카드의 결과식이면 그 줄 옆에 「유도 보기」를 달고, 그 유도 카드 행은 따로 싣지 않는다
  //   (2026-09-20 사용자 「공식 모은거에 각각의 옆으로 넣던가 … 위에 개별로 유도 있는거 넣고 아래에서 묶음으로
  //   주[는] 중복은 별론데」 · 제안 승인 「제안은 오키」). 짝은 요약 카드의 `latexRefs`(줄마다 카드 id 또는 null)가
  //   정본이고, 없으면 식 글자(공백·`\,` 제거)가 같은 유도 카드로 맞춘다.
  var fs = (CH.derivation && CH.derivation.formulas) || [];
  // 한 글자 첨자의 중괄호 유무(`\sigma_f` · `\sigma_{f}`)는 같은 식이다 — 안 맞추면 같은 식이 공식 탭에 두 번 실린다
  //   (2026-10-17 첫 실측: 기공 ch14 · ch19 · 전전 ch06 · ch07 등이 이 차이뿐이었다).
  var normTex = function(s){ return String(s || '').replace(/\\[,;!:]|\s+/g, '').replace(/,$/, '').replace(/([_^])(\\[A-Za-z]+|[A-Za-z0-9])/g, '$1{$2}'); };
  var byTex = {};
  fs.forEach(function(f){
    if(!isDerivCard(f)) return;
    [].concat(f.latex || []).forEach(function(lx){
      if(typeof lx === 'string' && lx.trim()) byTex[normTex(lx)] = f.id;
    });
  });
  // 요약 카드의 한 줄이 배열(["F_H = F_x", "F_V = F_y \\pm W"])이면 그 원소가 조각이다 — String() 으로 펴면
  //   쉼표로 붙어 「F_H=F_x,F_V=F_y±W」 한 식으로 그려지고 유도 카드와 짝도 못 짓는다(2026-10-17 유체 ch03 정수압 중복).
  var pieces = function(l){
    if(Array.isArray(l)) return l.map(String).filter(function(x){ return x.trim(); });
    return String(l).split(/,?\s*\\qquad|,?\s*\\quad/).filter(function(x){ return x.trim(); });
  };
  var sep = '<span class="formula-sep" aria-hidden="true"></span>';
  var refsOf = function(f){
    return [].concat(f.latex || []).map(function(l, i){
      var r = Array.isArray(f.latexRefs) ? f.latexRefs[i] : undefined;
      if(r !== undefined) return r;
      // 줄 전체가 유도 카드 식과 같으면(카드 식 자체가 `\quad` 로 두 식을 잇는 경우) 그 카드다 — 조각으로 쪼개면 못 맞춘다
      //   (2026-10-17 공수2 ch17 코시-리만 · 응고 ch12 원통 응력).
      if(!Array.isArray(l) && byTex[normTex(l)]) return byTex[normTex(l)];
      var hit = pieces(l).map(function(p){ return byTex[normTex(p)]; }).filter(Boolean);
      return hit.length ? hit[0] : null;
    });
  };
  // 조각마다 짝 — `latexRefs` 가 없는 줄에서 둘째 조각 이후의 유도 카드도 짝으로 센다. 첫 조각만 세면 나머지 카드가
  //   공식 탭에 따로 또 실린다(2026-09-25 전전 ch04 「W_C = ½Cv² 카드가 따로 있고 묶음 카드에 같은 식이 또」 재발).
  var pieceRefsOf = function(f, i, l){
    if(Array.isArray(f.latexRefs)) return [];
    return pieces(l).map(function(p){ return byTex[normTex(p)] || null; });
  };
  var covered = {};
  fs.forEach(function(f){
    if(isDerivCard(f)) return;
    refsOf(f).forEach(function(r){ if(r) covered[r] = true; });
    [].concat(f.latex || []).forEach(function(l, i){
      pieceRefsOf(f, i, l).forEach(function(r){ if(r) covered[r] = true; });
    });
  });
  var goBtn = function(fid){ return ' <button class="formula-row-go" type="button" data-fid="' + esc(fid) + '">유도 보기</button>'; };
  // 「참고 –」 카드는 맨 뒤 — 데이터 순서 그대로 두면 요약에 안 묶인 참고 식이 맨 위로 올라온다
  //   (2026-10-07 유체 ch02 점도계 · 사용자 「참고면 덜중요한건데 공식 맨 위에 있는 저의가 뭐지」).
  var isRef = function(f){ return /^참고\s*[–-]/.test(String(f.name || '')); };
  var listed = fs.filter(function(f){ return !(isDerivCard(f) && covered[f.id]); });
  listed = listed.filter(function(f){ return !isRef(f); }).concat(listed.filter(isRef));
  box.innerHTML = listed.map(function(f){
    var refs = isDerivCard(f) ? [] : refsOf(f);
    var entries = [].concat(f.latex || []);
    // ★ 줄의 모양을 **하나로 고정한다** (2026-09-20 사용자 「이렇게 한줄로 하니까 안이쁜데 … 유도도 너무
    //   일관되게 안 있으니까 보기가 난잡하고»). 규칙 둘뿐이다:
    //   ⑴ 조각이 셋 이상이면 **첫 식이 주식**이고 나머지는 「여기서」 아래에 한 줄씩 — 한 줄에 몰면
    //      어디까지가 한 식인지 안 보인다(그 화면이 이 지적의 자리다).
    //   ⑵ 조각이 둘이면 짧은 짝이라 한 줄에 나란히 둔다(2026-09-20 「ε=η au/as · a=1−T0/T … 같은 줄에」).
    //   「유도 보기」는 언제나 **이름 줄 오른쪽** 한 자리다 — 식 옆에 붙으면 줄마다 단추 자리가 달라진다.
    var body = entries.map(function(l, i){
      if(typeof l === 'string' && l.trim() === FMATH_GROUP_MARK) return '<div class="formula-group-gap" aria-hidden="true"></div>';   // 묶음 나눔 표지(renderMathLines 주석)
      var ps = pieces(l).map(function(p){ return p.trim(); });
      var mono = function(p){ return '<span class="formula-piece mono">' + renderMath(p) + '</span>'; };
      // 단추는 **그 식 줄의 오른쪽 끝** 한 자리다 — 이름 줄에 몰면 요약 카드 하나에 단추 다섯이 붙는다(실측).
      var go = refs[i] ? goBtn(refs[i]) : '';
      // 짝이 둘 이상인 두 조각 줄 — 조각마다 제 단추(첫 조각 단추는 go 와 같아 한 번만).
      var pr = isDerivCard(f) ? [] : pieceRefsOf(f, i, l);
      if(ps.length === 2 && pr.filter(Boolean).length > 1){
        return '<div class="fmath-line formula-line">' + ps.map(function(p, k){
          return mono(p) + (pr[k] ? goBtn(pr[k]) : '');
        }).join(sep) + '</div>';
      }
      if(ps.length < 3) return '<div class="fmath-line formula-line">' + ps.map(mono).join(sep) + go + '</div>';
      return '<div class="fmath-line formula-line">' + mono(ps[0]) + go + '</div>' +
        '<div class="formula-where"><span class="formula-where-tag">여기서</span><span class="formula-where-list">' +
          ps.slice(1).map(function(p){ return '<span class="formula-where-item">' + mono(p) + '</span>'; }).join('') +
        '</span></div>';
    }).join('');
    return '<div class="formula-row' + (formulaInRange(f) ? '' : ' out-of-range') + '" id="formula-card-' + esc(f.id) + '">' +
      '<div class="formula-row-name">' + fmtText(f.name) + (isDerivCard(f) ? goBtn(f.id) : '') + '</div>' +
      '<div class="fmath mono formula-row-math' + reviewClass(f, 'latex') + '">' + body + '</div>' +
      formulaTrapLine(f) +
    '</div>';
  }).join('');
  syncFormulaSeps();
}
// 구분선이 줄 끝(다음 요소가 아랫줄) 이나 줄 머리(앞 요소가 윗줄)에 놓이면 감춘다 — 같은 줄 가운데 요소 둘 사이에서만 보인다.
//   세로 중심으로 견준다(flex 가 가운데 맞춤이라 같은 줄이면 중심이 같다 · 4px 은 반올림 여유). 숨은 탭에서는 크기가 0 이라
//   전부 같은 줄로 읽히므로, 탭이 열려 크기가 생길 때(ResizeObserver) · 폭이 바뀔 때 다시 잰다.
function syncFormulaSeps(){
  var box = document.getElementById('formulaList');
  if(!box) return;
  Array.prototype.forEach.call(box.querySelectorAll('.formula-sep'), function(sep){
    var prev = sep.previousElementSibling, next = sep.nextElementSibling;
    if(!prev || !next) return;
    var mid = function(el){ var r = el.getBoundingClientRect(); return r.top + r.height / 2; };
    var edge = Math.abs(mid(prev) - mid(sep)) > 4 || Math.abs(mid(next) - mid(sep)) > 4;
    sep.classList.toggle('edge', edge);
  });
}
if(window.ResizeObserver && document.getElementById('formulaList')) new ResizeObserver(syncFormulaSeps).observe(document.getElementById('formulaList'));
// 목록 상자 폭이 안 변해도 안쪽 줄바꿈이 바뀌는 경우(창 폭 · 글꼴 적재 · 글자 크기 ±)를 위해 창 크기 변화와 글꼴 적재 뒤에도 다시 잰다.
window.addEventListener('resize', syncFormulaSeps);
if(document.fonts && document.fonts.ready) document.fonts.ready.then(syncFormulaSeps);
document.getElementById('formulaList').addEventListener('click', function(e){
  var b = e.target.closest ? e.target.closest('.formula-row-go') : null;
  if(b) gotoFormula(b.getAttribute('data-fid'));
});

// ---- practice stepper (one problem at a time) ----
/* 문풀 덱 — 회차 덱(2026-09-10)은 2026-09-13 에 폐지했다. 이름은 검수 목록(`reviewPlan`·`reviewEntryNote`)과
   위치 복원이 같이 읽으므로 남긴다. 저자가 쓴 배열 순서 그대로이되 basic(예제)은 뺀다 — 예제는 이론 절 흐름에만
   있다(2026-09-14 사용자 *"예제와 연습을 분리했으니 예제가 연습에 나타날 필요는 없어"*). */
function pracDeck(){
  // 진도 자(2026-09-18)가 범위 밖 절의 문항을 덱에서 뺀다 — 카운터의 분모도 함께 줄어야
  // 「3 / 7」이 지금 볼 것의 수가 된다.
  return (CH.practice || []).filter(function(p){ return p.difficulty !== 'basic' && itemInRange(p); });
}
var pracIndex = 0;
// 풀이가 둔 가정 — `assumptions: [한 줄, …]`(SYS-20260924-ASSUMPTIONS · P-20261112-ASSUMPTIONS). 없으면 아무것도 안 그린다.
// ★ 접힘 상자(`details.assume`)가 아니라 **풀이틀의 「가정」 칸**으로 그린다(SYS-20261203-ASSUMPTIONS-CONSISTENCY · 사용자 12-03 「가정 칸이
//   극히 일부에만 드문드문 떠서 일관성이 없음」 → 「제안대로」). 문제 카드는 가정을 `solutionOutline` 의 `stage: "assume"` 걸음으로 두므로(renderOutline
//   이 같은 `.sol-stage` 머리 + `.q-outline` 으로 그린다), 연습·예제 카드도 같은 머리(SOL_STAGE_NAME.assume) · 같은 목록 꼴(renderOutlineSteps 의
//   stageGroup 판)로 풀이틀 맨 위에 둔다 — 두 원천이 한 모양이다.
// 중복 규칙: 한 카드는 한 원천만 그린다. 이 함수는 연습·예제 카드(`pcard`, 풀이틀 = solutionTemplate)만 부르고 그 카드는 `solutionOutline` 을 안 그리므로
//   `assumptions` 가 곧 그 카드의 가정 칸이다 · 문제 카드(qcard)는 `stage: "assume"` 걸음만 그린다(`assumptions` 배열을 읽지 않는다).
//   재는 것: 2026-12-03 전 과목 시험판·복습판 JSON — `assumptions` 있는 문항 16(practice 만), `stage: "assume"` 있는 문항 198(problems 만), 둘 다 0.
//   못 보는 것: problems 문항에 `assumptions` 배열을 달면 그린 자리가 없다(지금 0건 · 빌드 검사도 practice 만 본다) — 두 원천이 한 문항에 같이 오는 날 이 규칙을 다시 본다.
function renderAssumptions(p){
  var a = (p.assumptions || []).filter(function(s){ return s; });
  if(!a.length) return '';
  return '<div class="sol-stage sol-assume' + reviewClass(p, 'assumptions') + '"><div class="sol-stage-head">' + SOL_STAGE_NAME.assume + '</div>' +
    renderOutlineSteps(a, true) + '</div>';
}
// 예제 사슬(같은 설비를 이어 푸는 연습, 정본 docs/예제-사슬-규격.md · SYS-20261007-FADED-EXAMPLES).
// `chain:{name, step, of}` 는 머리 배지, `givenSubResults[].from` 이 있으면 「앞에서 이어받은 값」 상자.
// `symbol` 은 W-44(ⓐ)로 신설한 필드다. 라벨의 마지막 토큰을 기호로 **추측**하지 않는다.
function renderSubResults(p){
  if(!p.givenSubResults || !p.givenSubResults.length) return '';
  var carried = p.givenSubResults.some(function(sr){ return sr.from; });
  var rows = p.givenSubResults.map(function(sr){
    return '<div class="sr-row"><span class="sr-label">' + fmtText(sr.label)
      + (sr.from ? ' <span class="sr-from">(' + esc(sr.from) + ')</span>' : '') + '</span>'
      + (sr.symbol ? '<span class="sr-sym">' + fmtText(sr.symbol) + '</span>' : '')
      + '<span class="sr-val mono">' + fmtText(sr.value) + '</span></div>';
  }).join('');
  var head = carried ? '앞 예제에서 이어받은 값 – 이번엔 새로 붙는 부분만 풉니다'
                     : '이미 계산된 값 – 조합 구조만 완성하면 됩니다';
  return '<div class="subresults' + (carried ? ' sr-carried' : '') + '"><div class="sr-h">' + head + '</div>' + rows + '</div>';
}
// 사이클 짓기(`cycleBuilder`, 정본 docs/예제-사슬-규격.md 「사이클 짓기」 · SYS-20261007-CYCLE-BUILDER).
// 독자가 상태를 하나씩 정하면 배경 T-s 선도에 점을 찍고, 양 끝이 정해진 구간을 잇는다. needs 가 덜 찼으면
// why 로 막는다. 점 좌표는 데이터의 s·T(gen_cycle_builder 가 상태표에서 채움)를 map 으로 바꾼 것이다.
// cbMissing·cbAvailable·cbOverlay 는 회귀가 node 로 직접 부른다.
function cbMissing(cb, done, n){
  var st = cb.states.filter(function(s){ return s.n === n; })[0];
  return st ? (st.needs || []).filter(function(k){ return !done[k]; }) : [];
}
function cbAvailable(cb, done){
  return cb.states.filter(function(s){ return !done[s.n] && !cbMissing(cb, done, s.n).length; })
    .map(function(s){ return s.n; });
}
var CB_LABEL_OFFSET = {right:[12, 6, 'start'], left:[-12, 6, 'end'], above:[0, -12, 'middle'], below:[0, 24, 'middle']};
function cbOverlay(cb, done){
  var m = cb.map, by = {}, out = '';
  function X(s){ return (m.x0 + m.sx * s).toFixed(1); }
  function Y(t){ return (m.y0 - m.ty * t).toFixed(1); }
  cb.states.forEach(function(s){ by[s.n] = s; });
  (cb.edges || []).forEach(function(e){
    if(!done[e.from] || !done[e.to]) return;
    var a = by[e.from], b = by[e.to];
    var pts = [[a.s, a.T]].concat(e.pts || []).concat([[b.s, b.T]]);
    out += '<polyline points="' + pts.map(function(p){ return X(p[0]) + ',' + Y(p[1]); }).join(' ') +
      '" fill="none" stroke="#345a70" stroke-width="2.5" stroke-linejoin="round"/>';
  });
  cb.states.forEach(function(s){
    if(!done[s.n]) return;
    var o = CB_LABEL_OFFSET[s.side] || CB_LABEL_OFFSET.right, x = Number(X(s.s)), y = Number(Y(s.T));
    out += '<circle cx="' + x + '" cy="' + y + '" r="5" fill="#ae672f"/>' +
      '<text x="' + (x + o[0]) + '" y="' + (y + o[1]) + '" font-size="17" fill="#ae672f" text-anchor="' + o[2] + '">' +
      esc(String(s.n)) + '</text>';
  });
  return '<g class="cb-overlay">' + out + '</g>';
}
function findDiagramSvg(id){
  var hit = '';
  ['practice', 'problems'].forEach(function(k){
    (CH[k] || []).forEach(function(it){
      (it.diagrams || []).forEach(function(d){ if(d.id === id) hit = d.svg; });
    });
  });
  return hit;
}
function cbDeviceDiagram(p){
  var setup = p.cycleBuilder && p.cycleBuilder.schematic;
  return setup && (p.diagrams || []).find(function(d){ return d.id === setup.diagram; });
}
function renderPracticeDiagrams(p){
  var deviceDiagram = cbDeviceDiagram(p);
  var diagrams = deviceDiagram ? p.diagrams.filter(function(d){ return d !== deviceDiagram; }) : p.diagrams;
  return renderDiagrams(diagrams, p);
}
function renderCycleDevices(p){
  var diagram = cbDeviceDiagram(p);
  if(!diagram) return '';
  var setup = p.cycleBuilder.schematic;
  return '<div class="cb-device-board">' +
    '<p class="cb-intro">유로를 따라 장치를 놓으세요. 끌어 놓거나 장치를 누른 뒤 칸을 누를 수 있습니다.</p>' +
    '<div class="cb-device-bank" role="group" aria-label="배치할 장치">' +
    setup.devices.map(function(device){
      return '<button type="button" class="cb-device" data-device="' + esc(device.id) +
        '" aria-pressed="false">' + esc(device.label) + '</button>';
    }).join('') + '</div>' +
    '<div class="cb-device-fig">' + diagram.svg + '</div>' +
    '<div class="cb-device-msg" role="status"></div></div>';
}
function wireCycleDevices(box, p, onChange){
  var board = box.querySelector('.cb-device-board');
  if(!board) return {complete:function(){ return true; }, reset:function(){}};
  var devices = p.cycleBuilder.schematic.devices, placed = {}, selected = null;
  var slots = Array.from(board.querySelectorAll('[data-cb-slot]'));
  var labels = Array.from(board.querySelectorAll('[data-cb-label]'));
  var bank = Array.from(board.querySelectorAll('[data-device]'));
  var status = board.querySelector('.cb-device-msg');
  var drag = null, ghost = null, draggedButton = null;
  function complete(){ return devices.every(function(device){ return placed[device.id]; }); }
  function syncDevices(){
    slots.forEach(function(slot){
      var id = slot.getAttribute('data-cb-slot');
      slot.classList.toggle('placed', !!placed[id]);
      slot.setAttribute('aria-disabled', String(!!placed[id]));
      var device = devices.find(function(d){ return d.id === id; });
      slot.setAttribute('aria-label', '상태 ' + device.from + ' → ' + device.to + (placed[id] ? ' · ' + device.label : ' 장치 칸'));
    });
    labels.forEach(function(label){
      var device = devices.find(function(d){ return d.id === label.getAttribute('data-cb-label'); });
      label.textContent = placed[device.id] ? device.label : device.from + ' → ' + device.to;
    });
    bank.forEach(function(button){
      var id = button.getAttribute('data-device');
      button.disabled = !!placed[id];
      button.setAttribute('aria-pressed', String(selected === id));
    });
  }
  function place(id, slot){
    if(!id || !slot || placed[id]) return;
    var target = slot.getAttribute('data-cb-slot');
    if(placed[target] || id !== target){
      status.textContent = '이 칸의 앞뒤 상태를 다시 살펴보세요.';
      return;
    }
    placed[id] = true;
    selected = null;
    syncDevices();
    status.textContent = complete() ? '배치를 마쳤습니다. 이제 상태를 정해 보세요.' : '장치를 놓았습니다.';
    onChange();
    if(complete()) box.querySelector('.cb-state.ready')?.focus();
    else bank.find(function(button){ return !button.disabled; })?.focus();
  }
  function hit(event){
    var node = document.elementFromPoint(event.clientX, event.clientY);
    var slot = node && node.closest('[data-cb-slot]');
    return slots.indexOf(slot) >= 0 ? slot : null;
  }
  function stopDrag(){
    drag = null;
    if(ghost){ ghost.remove(); ghost = null; }
    slots.forEach(function(slot){ slot.classList.remove('hovered'); });
  }
  slots.forEach(function(slot){
    slot.addEventListener('click', function(){ place(selected, slot); });
    slot.addEventListener('keydown', function(event){
      if(event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      place(selected, slot);
    });
  });
  bank.forEach(function(button){
    var id = button.getAttribute('data-device');
    button.addEventListener('pointerdown', function(event){
      if(!event.isPrimary || event.button !== 0) return;
      button.setPointerCapture(event.pointerId);
      draggedButton = null;
      drag = {pointer:event.pointerId, x:event.clientX, y:event.clientY};
    });
    button.addEventListener('pointermove', function(event){
      if(!drag || drag.pointer !== event.pointerId) return;
      if(!ghost && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
      if(!ghost){
        ghost = document.createElement('span');
        ghost.className = 'cb-device cb-drag-ghost';
        ghost.textContent = button.textContent;
        board.appendChild(ghost);
      }
      ghost.style.transform = 'translate(' + (event.clientX + 12) + 'px,' + (event.clientY + 12) + 'px)';
      var over = hit(event);
      slots.forEach(function(slot){ slot.classList.toggle('hovered', slot === over); });
    });
    button.addEventListener('pointerup', function(event){
      if(!drag || drag.pointer !== event.pointerId) return;
      var target = ghost ? hit(event) : null;
      if(ghost) draggedButton = button;
      stopDrag();
      if(target) place(id, target);
    });
    button.addEventListener('pointercancel', stopDrag);
    button.addEventListener('lostpointercapture', stopDrag);
    button.addEventListener('click', function(event){
      if(draggedButton === button && event.detail){ draggedButton = null; return; }
      selected = selected === id ? null : id;
      syncDevices();
      if(selected) status.textContent = '놓을 칸을 고르세요.';
    });
  });
  syncDevices();
  return {complete:complete, reset:function(){
    stopDrag();
    placed = {};
    selected = null;
    draggedButton = null;
    status.textContent = '';
    syncDevices();
  }};
}
function renderCycleBuilder(p){
  var cb = p.cycleBuilder;
  if(!cb || !cb.states) return '';
  return '<div class="cycle-builder" data-cb>' +
    '<div class="cb-h">사이클 짓기</div>' +
    (cb.intro ? '<div class="cb-intro">' + fmtText(cb.intro) + '</div>' : '') +
    renderCycleDevices(p) +
    '<div class="cb-fig">' + findDiagramSvg(cb.background) + '</div>' +
    '<div class="cb-states">' + cb.states.map(function(s){
      return '<button type="button" class="cb-state" data-n="' + esc(String(s.n)) + '">' +
        esc(String(s.n)) + ' · ' + fmtText(s.label) + '</button>';
    }).join('') + '</div>' +
    '<div class="cb-msg" aria-live="polite"></div>' +
    '<ol class="cb-log"></ol>' +
    '<div class="cb-done" hidden>' + fmtText(cb.done || '') + '</div>' +
    '<button type="button" class="cb-reset">처음부터</button>' +
  '</div>';
}
function wireCycleBuilder(root, p){
  var box = root && root.querySelector('[data-cb]');
  if(!box) return;
  var cb = p.cycleBuilder, done = {}, by = {};
  var svg = box.querySelector('.cb-fig svg');
  (cb.hide || []).forEach(function(id){
    var g = svgGroupById(svg, id);
    if(g) g.parentNode.removeChild(g);
  });
  cb.states.forEach(function(s){ by[s.n] = s; });
  var msg = box.querySelector('.cb-msg'), log = box.querySelector('.cb-log');
  var devices = wireCycleDevices(box, p, sync);
  function sync(){
    if(svg){
      var old = svg.querySelector('.cb-overlay');
      if(old) old.parentNode.removeChild(old);
      svg.insertAdjacentHTML('beforeend', cbOverlay(cb, done));
    }
    var avail = cbAvailable(cb, done);
    box.querySelectorAll('.cb-state').forEach(function(b){
      var n = Number(b.getAttribute('data-n'));
      b.classList.toggle('done', !!done[n]);
      b.disabled = !devices.complete();
      b.classList.toggle('ready', !b.disabled && avail.indexOf(n) >= 0);
    });
    box.querySelector('.cb-done').hidden = !cb.states.every(function(s){ return done[s.n]; });
  }
  box.addEventListener('click', function(e){
    if(e.target.closest('.cb-reset')){
      devices.reset(); done = {}; log.innerHTML = ''; msg.innerHTML = ''; msg.className = 'cb-msg'; sync(); return;
    }
    var b = e.target.closest('.cb-state');
    if(!b) return;
    var n = Number(b.getAttribute('data-n')), s = by[n];
    if(done[n]) return;
    var miss = cbMissing(cb, done, n);
    if(miss.length){
      msg.className = 'cb-msg cb-blocked';
      msg.innerHTML = '아직 못 정합니다 — 먼저 상태 ' + miss.join(', ') + ' · ' + fmtText(s.why || '');
      return;
    }
    done[n] = true;
    msg.className = 'cb-msg'; msg.innerHTML = '';
    log.insertAdjacentHTML('beforeend', '<li><b>상태 ' + n + ' · ' + fmtText(s.label) + '</b> — 아는 것: ' +
      fmtText(s.knowns) + ' → ' + fmtText(s.how) + ' → ' + fmtText(s.show) + '</li>');
    sync();
  });
  sync();
}
function chainBadge(p){
  var c = p.chain;
  if(!c || !c.name) return '';
  return '<span class="badge chain-badge">' + esc(c.name) + (c.step && c.of ? ' ' + esc(String(c.step)) + '/' + esc(String(c.of)) : '') + '</span>';
}
function renderPracCard(){
  // 빈 컬렉션 가드 — renderDerivCard와 같은 부류(2026-07-26). practice가 0건이면
  // practice[0]이 undefined라 p.stage에서 TypeError가 나고, 초기화가 showPage 전에
  // 끊겨 화면이 비었다. 제작 중 챕터에서 문풀이 아직 없는 것은 정상 상태다.
  var deck = pracDeck();
  // 문제 탭 머리의 빈칸 풀이 묶음 — 볼 카드가 없으면 묶음째 숨긴다(2026-09-19 합침).
  var pracBlock = document.getElementById('pracBlock');
  // 「심화」 거르기(2026-11-20)에서는 빈칸 풀이를 접는다 — 심화 문항만 모아 보는 자리다.
  if(pracBlock) pracBlock.hidden = true;   // 빈칸 풀이는 이론 탭 절 흐름으로 옮겼다(2026-11-23 「응용 제안대로」) — 응용 탭 머리에는 안 둔다
  if(!deck.length){
    document.getElementById('pracCard').innerHTML =
      '<article class="pcard"><div class="prompt">연습 카드 준비 중</div>' +
      '<div class="expected-lock">이 챕터의 연습은 아직 만들어지지 않았습니다. 먼저 이론 탭을 보세요.</div></article>';
    document.getElementById('pracCounter').textContent = '준비 중';
    document.getElementById('pracDots').innerHTML = '';
    document.getElementById('pracNextBtn').textContent =
      lastCardLabel('practice', 'problems', '응용으로 →');
    return;
  }
  if(pracIndex < 0 || pracIndex >= deck.length) pracIndex = 0;
  var p = deck[pracIndex];
  // 모르는 stage가 와도 카드가 죽지 않게 한다(2026-07-26). 정상 경로는 빌드 검사가
  // 막으므로 여기 걸리는 일은 없어야 하지만, 한 값 때문에 문풀 전체가 안 열리는 것보다는
  // 이름 없는 배지로라도 읽히는 편이 낫다 — initStep과 같은 방어선.
  var sm = stageMeta[p.stage] || {cls:'stage1', label:'연습'};
  var blankById = {};
  p.blanks.forEach(function(b){ blankById[b.id] = b; });
  var sub = renderSubResults(p);
  // ★ 빈칸이 하나면 번호를 붙이지 않는다 (사용자 2026-07-30).
  //   *"빈칸이 1개면 빈칸1 이거 만들 이유가 있나? … 빈칸 여러개일땐 필요하다 해도."*
  //   번호는 **여러 개를 서로 가리키기 위한 것**이라, 하나뿐이면 가리킬 대상이 없어
  //   읽는 사람에게 '어딘가 2번도 있나' 하는 헛수고만 시킨다.
  var singleBlank = p.blanks.length === 1;
  var solDiag = renderDiagrams(p.solutionDiagrams, p);
  // ★ 힌트를 헤딩에 다시 적지 않는다 (2026-09-06, 사용자: "이거 빈칸 이렇게 나오는게 크게
  //   의미 없다고 빼라 했었는데"). solutionTemplate 에 이미 같은 계산이 그대로 보이는 상태에서
  //   여는 요약(summary)에 힌트 문장을 그대로 반복하면 같은 말을 두 번 읽게 된다.
  var answers = p.blanks.map(function(b){
    var head = singleBlank ? '정답' : '빈칸 ' + esc(b.id.replace('BLANK_',''));
    return '<details id="ans-' + esc(b.id) + '">' +
        '<summary><span class="tick">●</span> ' + head + '</summary>' +
        '<div class="ans-body">' +
          '<div class="ans-answer mono">' + renderMath(b.answer) + '</div>' +
          '<div class="ans-expl">' + fmtText(b.explanation) + '</div>' +
        '</div>' +
      '</details>';
  }).join('');
  document.getElementById('pracCard').innerHTML =
    // ★ W-45: '읽는 쪽(문제·삽화)' 과 '푸는 쪽(주어진 값·템플릿·빈칸)' 을 래퍼로 가른다.
    // 래퍼 없이 자식에 `grid-column` 만 주면 **각 자식이 새 행**으로 내려가 높이가 그대로다
    // (2026-07-30 실측: 2열로 폈는데 카드가 1490px 로 오히려 옆으로만 넓어졌다).
    // 세로 배치에서는 두 래퍼가 그냥 위아래로 쌓여 예전과 같다.
    '<article class="pcard" data-layout="' + esc(p.layout || '') + '">' +
      '<div class="pcard-read">' +
        '<div class="pcard-top">' +
          '<span class="badge ' + sm.cls + '">' + sm.label + '</span>' +
          diffBadge(p.difficulty) + chainBadge(p) + doneBtn('pr', p.id) +
        '</div>' +
        '<div class="prompt' + reviewClass(p, 'prompt') + '">' + fmtText(subqLines(glossedPrompt(p))) + '</div>' +
        renderPracticeDiagrams(p) +
      '</div>' +
      '<div class="pcard-work">' +
        sub + renderCycleBuilder(p) + renderAssumptions(p) +
        '<div class="soltpl mono' + reviewClass(p, 'solutionTemplate') + '">' + renderMathChained(p.solutionTemplate) + '</div>' +
        fadeBarHtml(p.blanks.length) +
        '<div class="answers' + reviewClass(p, 'blanks') + '">' + answers + '</div>' +
        // ★ 풀이 그림(`solutionDiagrams`)은 빈칸 답 아래, 답을 다 펼친 뒤에만 — 지문 옆에 두면 라벨이 빈칸 답을
        //   먼저 준다(2026-09-25 공수2 ch08 M208-SPOIL-01 「λ=5, 〈1, 1〉」). 문제 탭의 풀이 접기와 같은 판정.
        (solDiag ? '<div class="q-fig-solution pcard-sol-fig" hidden>' + solDiag + '</div>' : '') +
        // 빈칸이 곧 답인 짧은 문항은 `expectedOutput` 을 비워 둔다 — 「최종 답」 줄이 빈칸을 되읊기만 했다
        // (2026-09-14 여섯째 지적 5). 비었으면 잠금 문구와 최종 답 칸을 둘 다 안 그린다.
        (p.expectedOutput ?
          '<div class="expected-lock">' + (singleBlank ? '빈칸 답을 펼치면' : '빈칸 답을 모두 펼치면') + ' 최종 답이 표시됩니다.</div>' +
          '<div class="expected' + reviewClass(p, 'expectedOutput') + '" hidden><span>최종 답</span><b class="mono">' + fmtText(p.expectedOutput) + '</b></div>' : '') +
      '</div>' +
    '</article>';
  wireCycleBuilder(document.getElementById('pracCard'), p);
  var answerDetails = document.querySelectorAll('#pracCard .answers details');
  var expected = document.querySelector('#pracCard .expected');
  var lock = document.querySelector('#pracCard .expected-lock');
  var solFig = document.querySelector('#pracCard .pcard-sol-fig');
  function syncExpected(){
    var done = Array.prototype.every.call(answerDetails, function(d){ return d.open; });
    if(solFig) solFig.hidden = !done;
    if(done && answerDetails.length) autoDone('pr', p.id, '#pracCard');   // 예제와 같은 규칙(2026-10-10 사용자 「빈칸 풀이도」)
    if(!expected || !lock) return;
    expected.hidden = !done;
    lock.hidden = done;
  }
  function isOpenBlank(bid){
    var d = document.getElementById('ans-' + bid);
    return !!(d && d.open);
  }
  function syncInlineBlank(detail){
    var id = detail.id.replace('ans-', '');
    var blank = blankById[id];
    if(!blank) return;
    var ansStr = inlineAnswer(p.solutionTemplate, id, blankById);
    var isProse = isProseBlankText(ansStr);
    document.querySelectorAll('#pracCard .blankbtn[data-blank-id="' + id + '"]').forEach(function(btn){
      btn.classList.toggle('filled', detail.open);
      btn.classList.toggle('blank-prose', detail.open && isProse);
      // 채운 빈칸에 tabindex="0" 이 남아 있으면 Chromium 이 mousedown 에서 포커스를 잡아 텍스트 드래그 선택을 막는다(2026-12-08).
      if(detail.open) btn.removeAttribute('tabindex');
      else btn.setAttribute('tabindex', '0');
      btn.title = detail.open ? '정답 숨기기' : '정답 보기';
      btn.innerHTML = detail.open ? renderMath(ansStr) : '___';
      markShortBlank(btn, detail.open);
      var eq = btn.closest('.eqchain-fit');
      if(eq && typeof fitEqChain === 'function'){ fitEqChain(eq); if(detail.open) markShortBlank(btn, true); }
    });
    fillFigureSlot(document.getElementById('pracCard'), blank, detail.open);
    syncMirrors(document.getElementById('pracCard'), id, blank, detail.open);
    if(typeof fitEqChain === 'function'){ document.querySelectorAll('#pracCard .eqchain-fit').forEach(fitEqChain); }
    syncSetupBoardGoals(document.getElementById('pracCard'), p, blankById, isOpenBlank);
    if(detail.open) revealConditionsIn(document.getElementById('pracCard'));   // W-36
  }
  answerDetails.forEach(function(d){
    d.addEventListener('toggle', function(){
      syncInlineBlank(d);
      syncExpected();
    });
  });
  syncSetupBoardGoals(document.getElementById('pracCard'), p, blankById, isOpenBlank);
  syncExpected();
  document.getElementById('pracCounter').textContent = (pracIndex + 1) + ' / ' + deck.length;
  document.getElementById('pracDots').innerHTML = sectionDotGroups(deck, pracIndex, '문제');
  syncDoneDots('pracDots', deck, 'pr');
  var nextBtn = document.getElementById('pracNextBtn');
  // 마지막 칸 아래에 문제가 이어지면 단추를 안 둔다 — 같은 탭이라 스크롤이면 된다
  // (2026-09-20 사용자 「아래 문제로 나올 필요가 없어보이는데 걍 스크롤 내림 되잖아」).
  var problemsBelow = pracIndex === deck.length - 1 && (CH.problems || []).some(itemInRange);
  nextBtn.hidden = problemsBelow;
  nextBtn.textContent = (pracIndex === deck.length - 1)
    ? (problemsBelow ? '' : lastCardLabel('problems', 'summary', '다음: 요약 →')) : '다음 →';
}
document.getElementById('pracDots').addEventListener('click', function(e){
  var dot = e.target.closest('.stepper-dot');
  if(!dot) return;
  pracIndex = Number(dot.getAttribute('data-i'));
  renderPracCard();
  scrollCardToReadingPosition(document.querySelector('#pracCard .pcard'));
});
document.getElementById('pracPrevBtn').addEventListener('click', function(){
  if(pracIndex === 0){
    // 앞 탭은 숨김에 따라 달라진다(2026-09-13, previousVisiblePage 로 일반화) — 유도·예제는 이론 안이다(2026-11-20).
    showPage(previousVisiblePage('practice'));
    return;
  }
  pracIndex -= 1;
  renderPracCard();
  scrollCardToReadingPosition(document.querySelector('#pracCard .pcard'));
});
document.getElementById('pracNextBtn').addEventListener('click', function(){
  // >= : 문풀 0건이면 -1이라 ===로는 안 걸린다. startFromTop 을 지나야 연습문제 맨 위에서 시작한다.
  if(pracIndex >= pracDeck().length - 1){
    // 빈칸 풀이가 문제 탭 머리에 있으므로(2026-09-19) 마지막 카드 다음은 같은 탭의 문제 목록이다.
    var probList = document.getElementById('probList');
    if((CH.problems || []).some(itemInRange) && probList){ probList.scrollIntoView({block:'start', behavior:scrollMotion()}); return; }
    var afterPrac = nextVisiblePage('problems');
    startFromTop(afterPrac); showPage(afterPrac); return;
  }
  pracIndex += 1;
  renderPracCard();
  scrollCardToReadingPosition(document.querySelector('#pracCard .pcard'));
});

// ---- 거꾸로 지우기(backward fading, 2026-12-03 · 조사 sr_project 9 · 상위 1) ----
// 빈칸이 둘 이상인 카드에 「뒤에서부터 직접」 단추 줄을 단다 — k 를 고르면 앞 (N − k) 칸 답을 펼쳐 풀이 앞부분을 예제처럼 보이고,
//   뒤 k 칸만 직접 채우게 한다(Renkl 외: 뒤에서부터 지우는 쪽이 앞에서부터보다 전이에 낫다). 「전부」 = 처음 상태(모두 닫힘).
//   적어도 한 칸은 늘 닫혀 있어 autoDone(빈칸을 다 펼치면 완료로 셈)을 건드리지 않는다. 저장소를 안 쓴다 — 카드를 다시 그리면 처음 상태.
//   펼침은 기존 <details> 의 open 을 바꿀 뿐이라 빈칸 채우기 · 최종 답 잠금은 각 카드의 toggle 처리 그대로 돈다.
function fadeBarHtml(n){
  if(!(n >= 2)) return '';
  var b = [];
  for(var k = 1; k <= n; k++){
    b.push('<button type="button" class="fade-b" data-fade="' + k + '" aria-pressed="' + (k === n ? 'true' : 'false') + '">' + (k === n ? '전부' : '뒤 ' + k + '칸') + '</button>');
  }
  return '<div class="fade-bar" role="group" aria-label="거꾸로 지우기 — 풀이 앞부분을 보고 뒤에서부터 직접"><span class="fade-l">뒤에서부터 직접</span>' + b.join('') + '</div>';
}
document.addEventListener('click', function(e){
  var btn = e.target.closest && e.target.closest('.fade-b'); if(!btn) return;
  var bar = btn.closest('.fade-bar'), work = bar && bar.parentNode; if(!work) return;
  var ds = work.querySelectorAll('.answers details'), k = Number(btn.getAttribute('data-fade')), n = ds.length;
  Array.prototype.forEach.call(ds, function(d, i){ var want = i < n - k; if(d.open !== want) d.open = want; });
  Array.prototype.forEach.call(bar.querySelectorAll('.fade-b'), function(x){ x.setAttribute('aria-pressed', x === btn ? 'true' : 'false'); });
});

// ---- 예제 카드 (신설 2026-09-13 예제 탭 · 2026-11-20 이론 절 흐름으로) ----
// «이론 나오고 절별로 예제 1문제 푸는 것마냥»(사용자 2026-09-10 원문). `pracCard`와 같은 카드 마크업을
// 그대로 쓴다 — 별도 카드 레이아웃을 만들면 두 자리가 갈라질 자리가 생긴다(문풀 쪽 renderPracCard 와 나란히 두고 비교할 것).
// 자리 요소(host — 이론 절 흐름의 `.ex-host`) 하나에 문항 하나를 그린다. 조회는 전부 host 안으로 좁힌다 —
//   한 화면에 예제 카드가 여러 장이고 빈칸 이름(BLANK_1)이 겹친다.
// 작도의 좌표는 물리량 그대로 저장한다. 화면에서도 전단축의 아래가 양이다.
function wireConstruction(host, p){
  var entry = p.entryTask, spec = p.mohrConstruction;
  if(!entry && !spec) return;
  var card = host.querySelector('.pcard'), read = card.querySelector('.pcard-read');
  var prompt = read.querySelector('.prompt'), box = document.createElement('section');
  box.className = 'example-start';
  prompt.after(box);
  var work = card.querySelector('.pcard-work'), unlock = document.createElement('button');
  unlock.type = 'button';
  unlock.className = 'start-work';
  unlock.textContent = '내 풀이와 비교하기';
  unlock.setAttribute('aria-expanded','false');
  work.hidden = true;
  read.after(unlock);
  function openWork(){
    work.hidden = false;
    unlock.hidden = true;
    unlock.setAttribute('aria-expanded','true');
    card.classList.remove('drawing-first');
    requestAnimationFrame(function(){ fitAllEqChains(); fitFigEqPairs(); });
  }
  unlock.onclick = openWork;
  if(entry && entry.task){
    var action=document.createElement('section');
    action.className='do-task';action.id='try-'+p.id;
    var heading=document.createElement('h4');
    heading.textContent=entry.title;
    var reveal=document.createElement('div');reveal.hidden=true;
    box.append(heading,action,reveal);
    action._task=entry.task;
    action._complete=function(){
      reveal.innerHTML='<p>'+fmtText(entry.check)+'</p><p>'+fmtText(entry.why)+'</p>';
      reveal.hidden=false;unlock.hidden=false;unlock.disabled=false;
    };
    action._clear=function(){
      unlock.hidden=true;unlock.disabled=true;work.hidden=true;reveal.hidden=true;reveal.replaceChildren();
      unlock.setAttribute('aria-expanded','false');
      if(entry.hideDrawing)card.classList.add('drawing-first');
    };
    action._clear();
    if(window.IntersectionObserver){
      var io=new IntersectionObserver(function(es){
        if(es.some(function(e){return e.isIntersecting;})){io.disconnect();buildTask(action);}
      },{rootMargin:'450px 0px'});
      io.observe(action);
    } else buildTask(action);
    return;
  }
  if(entry){
    box.innerHTML = '<h4>'+esc(entry.title)+'</h4><p>'+fmtText(entry.ask)+'</p>'+
      '<details><summary>첫 단계 확인</summary><p>'+fmtText(entry.check)+'</p><p>'+fmtText(entry.why)+'</p></details>';
    return;
  }
  card.classList.add('drawing-first');
  var sx = spec[0], sy = spec[1], shear = spec[2], step = spec[3];
  var c = (sx+sy)/2, r = Math.hypot(sx-c,shear);
  var hi = c+r, lo = c-r, scale = 24/step;
  var start = Math.floor(Math.min(lo,0)/step)-2, end = Math.ceil(Math.max(hi,0)/step)+2;
  var extent = Math.ceil(r/step)+2, mid = extent*24+18;
  var X = function(x){return 32+(x/step-start)*24;}, Y = function(y){return mid+y*scale;};
  var W = X(end*step)+45, H = mid*2+6;
  var tasks = [
    [sx,shear,'A','x면의 점 A를 찍으세요.','가로는 x면의 수직응력, 세로는 주어진 전단응력입니다. 아래가 양입니다.'],
    [sy,-shear,'B','y면의 점 B를 찍으세요.','두 면은 서로 직각입니다. 모어원에서는 지름 반대편에 오므로 세로 좌표의 부호를 바꿉니다.'],
    [c,0,'C','지름 AB의 중점 C를 찍으세요.','A와 B에서 같은 거리이고 가로축 위에 있는 점입니다.'],
    [sx,shear,'','C에 컴퍼스를 고정했습니다. 원이 지나갈 A 또는 B를 눌러 그리세요.','중심에서 지름의 한 끝까지가 반지름입니다.'],
    [hi,0,'σ₁','큰 주응력이 있는 점을 찍으세요.','전단응력이 0인 두 점 중 오른쪽입니다.'],
    [lo,0,'σ₂','작은 주응력이 있는 점을 찍으세요.','가로축과 원의 왼쪽 교점을 찾으세요.'],
    [c,r,'T','양의 면내 최대 전단응력이 있는 점을 찍으세요.','가로축에서 아래로 가장 멀리 떨어진 원 위의 점입니다.']
  ];
  if(spec.length===5){
    var phi=spec[4]*Math.PI/90, dx=(sx-sy)/2;
    var normal=c+dx*Math.cos(phi)+shear*Math.sin(phi);
    var tangent=-dx*Math.sin(phi)+shear*Math.cos(phi);
    tasks.splice(4,3,[normal,tangent,'D','A에서 반시계로 '+(2*spec[4])+'° 회전한 점을 원 위에 찍으세요. 격자는 가장 가까운 눈금으로 찍어도 됩니다.','요소가 도는 각의 두 배만큼 중심을 기준으로 돌립니다. 양의 전단축은 아래입니다.'],
      [2*c-normal,-tangent,'E','D의 반대편에 수직인 면을 표시하세요.','중심을 지나 반대쪽까지 지름을 이으세요.']);
  }
  var stage = 0, found = [], col = ['#2368cc','#c45724','#6651b3','#6651b3','#087969','#087969','#a64a19'];
  var display = function(v){return String(Math.round(v*100)/100).replace('-','−');};
  box.classList.add('mohr-board');
  box.innerHTML = '<h4>두 면에서 시작하는 모어원</h4><div class="mohr-body"><div><svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="모어원 작도 격자. 전단축은 아래쪽이 양입니다. 좌표 입력으로도 작도할 수 있습니다."></svg>'+
    '<div class="grid-note">한 칸 '+step+' MPa · 오른쪽 +σ · 아래쪽 +τ</div></div>'+
    '<div class="mohr-panel"><b class="plot-n"></b><p class="plot-task"></p><div class="plot-fields"><label>σ <input type="number" step="any" inputmode="decimal" aria-label="수직응력 MPa"></label><label>τ <input type="number" step="any" inputmode="decimal" aria-label="전단응력 MPa"></label><button type="button">찍기</button></div>'+
    '<p class="plot-note" role="status"></p><div class="plot-list"></div><div class="plot-buttons"><button type="button">힌트</button><button type="button">한 단계 취소</button><button type="button">처음부터</button></div></div></div>';
  var $ = function(sel){return box.querySelector(sel);}, svg = $('svg'), fields = box.querySelectorAll('input');
  var buttons = box.querySelectorAll('.plot-buttons button'), note = $('.plot-note');
  function line(x,y,u,v,color,width,dash){
    return '<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+color+'" stroke-width="'+width+'"'+(dash?' stroke-dasharray="5 4"':'')+'/>';
  }
  function tag(x,y,label,color,anchor){
    return '<text x="'+x+'" y="'+y+'" font-size="15" font-weight="600" fill="'+color+'" stroke="#fff" stroke-width="3" paint-order="stroke" text-anchor="'+(anchor||'middle')+'">'+label+'</text>';
  }
  var grid = '', axis = '#475b75', g = '#dce5ef';
  for(var i=start;i<=end;i++){
    var gx=X(i*step);
    grid+=line(gx,18,gx,H-24,i===0?axis:g,i===0?1.6:1);
    if(i%2===0) grid+=tag(gx,H-6,display(i*step),axis);
  }
  for(var j=-extent;j<=extent;j++){
    var gy=Y(j*step);
    grid+=line(32,gy,W-21,gy,j===0?axis:g,j===0?1.6:1);
    if(j%2===0) grid+=tag(25,gy+4,display(j*step),axis,'end');
  }
  grid+=tag(W-12,mid+4,'σ',axis)+tag(X(0)+13,13,'τ↓',axis);
  function draw(){
    var h=grid;
    if(stage>=4) h+='<circle cx="'+X(c)+'" cy="'+mid+'" r="'+r*scale+'" stroke="#2368cc" stroke-width="2.4" fill="#4387df" fill-opacity=".07"/>';
    if(stage>=2) h+=line(X(sx),Y(shear),X(sy),Y(-shear),'#6c79a0',2,true);
    if(stage>=4) h+=line(X(c),mid,X(found[3][0]),Y(found[3][1]),col[3],2.6);
    if(spec.length===5 && stage>=5)h+=line(X(c),Y(0),X(normal),Y(tangent),'#087969',2.4);
    if(spec.length===5 && stage>=6)h+=line(X(c),Y(0),X(2*c-normal),Y(-tangent),'#087969',2.4);
    if(stage>=7) h+=line(X(c),mid,X(c),Y(r),col[6],2.5,true);
    var rows=[];
    found.forEach(function(pt,i){
      if(i===3){rows.push('R = '+display(r));return;}
      var px=X(pt[0]),py=Y(pt[1]),label=tasks[i][2];
      h+='<circle cx="'+px+'" cy="'+py+'" r="5.5" fill="'+col[i]+'" stroke="#fff" stroke-width="1.6"/>';
      h+=tag(px+(i===0||i===6?14:i===1?-14:0),py+(i===0?14:-10),label,col[i]);
      rows.push(label+'  '+(i===4||i===5?'= '+display(pt[0]):'('+display(pt[0])+', '+display(pt[1])+')'));
    });
    svg.innerHTML=h;
    var done=stage===tasks.length;
    $('.plot-n').textContent=done?'작도 완료 · MPa':(stage+1)+' / '+tasks.length+'  ·  MPa';
    $('.plot-task').textContent=done?'두 주응력은 '+display(hi)+', '+display(lo)+' MPa입니다. 면내 최대 전단응력은 '+display(r)+' MPa입니다.':tasks[stage][3];
    if(done && spec.length===5)$('.plot-task').textContent='회전면의 수직응력 '+display(normal)+' MPa, 전단응력 '+display(tangent)+' MPa입니다. 두 면의 수직응력 합을 확인하세요.';
    $('.plot-list').innerHTML=rows.map(function(x){return '<span>'+x+'</span>';}).join('');
    $('.plot-fields').hidden=buttons[0].hidden=buttons[1].hidden=done;
    note.textContent=done?'T의 세로 좌표가 반지름과 같습니다. 면 밖 주응력 0이 두 교점 사이에 있는지도 확인하세요.':'격자를 누르거나 좌표를 입력하세요.';
    if(done && spec.length===5)note.textContent='요소의 회전각과 모어원 위의 회전각은 두 배 차이가 납니다.';
    fields[0].value=fields[1].value='';
    unlock.textContent='작도와 계산 비교하기';
    unlock.hidden=unlock.disabled=!done;
    buttons[1].disabled=!stage;
  }
  function mark(x,y){
    var t=tasks[stage];
    if(!t) return;
    if(!Number.isFinite(x)||!Number.isFinite(y)){ note.textContent='두 좌표를 모두 입력하세요.';return; }
    if(spec.length===5 && stage>=4 && Math.abs(x-t[0])<=step/2 && Math.abs(y-t[1])<=step/2){ x=t[0];y=t[1]; }
    if((x!==t[0]||y!==t[1]) && !(stage===3 && x===sy && y===-shear)){
      note.textContent='('+display(x)+', '+display(y)+')  ·  '+(x===t[0]?'세로 좌표의 크기와 방향을 확인하세요.':'가로축의 눈금과 점의 위치를 확인하세요.');
      return;
    }
    found.push([x,y]);stage++;draw();
  }
  svg.addEventListener('click',function(ev){
    var point=svg.createSVGPoint();point.x=ev.clientX;point.y=ev.clientY;
    var pnt=point.matrixTransform(svg.getScreenCTM().inverse());
    mark(Math.round((pnt.x-X(0))/24)*step,Math.round((pnt.y-mid)/24)*step);
  });
  function submit(){mark(fields[0].valueAsNumber,fields[1].valueAsNumber);}
  $('.plot-fields button').onclick=submit;
  $('.plot-fields').onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();e.stopPropagation();submit();fields[0].focus();}};
  buttons[0].onclick=function(){if(tasks[stage])note.textContent=tasks[stage][4];};
  buttons[1].onclick=function(){if(stage){stage--;found.pop();draw();}};
  buttons[2].onclick=function(){stage=0;found=[];work.hidden=true;unlock.hidden=false;unlock.setAttribute('aria-expanded','false');card.classList.add('drawing-first');draw();};
  draw();
}

function renderExampleCard(host, p){
  if(!host || !p) return;
  var sm = stageMeta[p.stage] || {cls:'stage1', label:'연습'};
  var blankById = {};
  p.blanks.forEach(function(b){ blankById[b.id] = b; });
  var sub = renderSubResults(p);
  var singleBlank = p.blanks.length === 1;
  var solDiag = renderDiagrams(p.solutionDiagrams, p);
  var answers = p.blanks.map(function(b){
    var head = singleBlank ? '정답' : '빈칸 ' + esc(b.id.replace('BLANK_',''));
    // 빈칸 이름은 카드끼리 겹친다 — 찾기는 `data-ans`(카드 안으로 좁혀), id 는 문항 id 를 붙여 문서 안에서 하나로.
    return '<details class="ex-ans" data-ans="' + esc(b.id) + '" id="ex-ans-' + esc((p.id || '') + '-' + b.id) + '">' +
        '<summary><span class="tick">●</span> ' + head + '</summary>' +
        '<div class="ans-body">' +
          '<div class="ans-answer mono">' + renderMath(b.answer) + '</div>' +
          '<div class="ans-expl">' + fmtText(b.explanation) + '</div>' +
        '</div>' +
      '</details>';
  }).join('');
  host.innerHTML =
    '<article class="pcard" data-layout="' + esc(p.layout || '') + '">' +
      '<div class="pcard-read">' +
        '<div class="pcard-top">' +
          '<span class="badge ' + sm.cls + '">' + sm.label + '</span>' +
          diffBadge(p.difficulty) + chainBadge(p) + doneBtn('ex', p.id) +
        '</div>' +
        '<div class="prompt' + reviewClass(p, 'prompt') + '">' + fmtText(subqLines(glossedPrompt(p))) + '</div>' +
        renderPracticeDiagrams(p) +
      '</div>' +
      '<div class="pcard-work">' +
        sub + renderCycleBuilder(p) + renderAssumptions(p) +
        '<div class="soltpl mono' + reviewClass(p, 'solutionTemplate') + '">' + renderMathChained(p.solutionTemplate) + '</div>' +
        fadeBarHtml(p.blanks.length) +
        '<div class="answers' + reviewClass(p, 'blanks') + '">' + answers + '</div>' +
        // 풀이 그림은 연습 카드와 같은 자리·같은 판정(답을 다 펼친 뒤) — 한쪽만 고치면 두 탭이 갈라진다
        (solDiag ? '<div class="q-fig-solution pcard-sol-fig" hidden>' + solDiag + '</div>' : '') +
        // 예제 덱 쪽도 문풀 쪽과 같이 — 비었으면 잠금 문구·최종 답 칸을 안 그린다(2026-09-14 재지적: 한쪽만 고쳐
        // 예제 카드에 빈 「최종 답」 줄과 「빈칸 답을 모두 펼치면」이 남았다)
        (p.expectedOutput ?
          '<div class="expected-lock">' + (singleBlank ? '빈칸 답을 펼치면' : '빈칸 답을 모두 펼치면') + ' 최종 답이 표시됩니다.</div>' +
          '<div class="expected' + reviewClass(p, 'expectedOutput') + '" hidden><span>최종 답</span><b class="mono">' + fmtText(p.expectedOutput) + '</b></div>' : '') +
      '</div>' +
    '</article>';
  wireCycleBuilder(host, p);
  wireConstruction(host, p);
  var answerDetails = host.querySelectorAll('.answers details');
  var expected = host.querySelector('.expected');
  var lock = host.querySelector('.expected-lock');
  var solFig = host.querySelector('.pcard-sol-fig');
  function syncExpected(){
    var done = Array.prototype.every.call(answerDetails, function(d){ return d.open; });
    if(solFig) solFig.hidden = !done;
    if(expected) expected.hidden = !done;      // 최종 답이 빈 문항은 두 칸이 아예 없다
    if(lock) lock.hidden = done;
    // 빈칸 답을 다 펼치면 단추를 안 눌러도 완료로 센다(사용자 2026-10-10 「예제 답 다 열면 완료 표시 안 눌러도」).
    if(done && answerDetails.length) autoDone('ex', p.id, host);
  }
  function isOpenBlank(bid){
    var d = host.querySelector('.ex-ans[data-ans="' + bid + '"]');
    return !!(d && d.open);
  }
  function syncInlineBlank(detail){
    var id = detail.getAttribute('data-ans');
    var blank = blankById[id];
    if(!blank) return;
    var ansStr = inlineAnswer(p.solutionTemplate, id, blankById);
    var isProse = isProseBlankText(ansStr);
    host.querySelectorAll('.blankbtn[data-blank-id="' + id + '"]').forEach(function(btn){
      btn.classList.toggle('filled', detail.open);
      btn.classList.toggle('blank-prose', detail.open && isProse);
      // 채운 빈칸에 tabindex="0" 이 남아 있으면 Chromium 이 mousedown 에서 포커스를 잡아 텍스트 드래그 선택을 막는다(2026-12-08).
      if(detail.open) btn.removeAttribute('tabindex');
      else btn.setAttribute('tabindex', '0');
      btn.title = detail.open ? '정답 숨기기' : '정답 보기';
      btn.innerHTML = detail.open ? renderMath(ansStr) : '___';
      markShortBlank(btn, detail.open);
      var eq = btn.closest('.eqchain-fit');
      if(eq && typeof fitEqChain === 'function'){ fitEqChain(eq); if(detail.open) markShortBlank(btn, true); }
    });
    syncMirrors(host, id, blank, detail.open);
    if(typeof fitEqChain === 'function'){ host.querySelectorAll('.eqchain-fit').forEach(fitEqChain); }
    fillFigureSlot(host, blank, detail.open);
    syncSetupBoardGoals(host, p, blankById, isOpenBlank);
  }
  answerDetails.forEach(function(d){
    d.addEventListener('toggle', function(){
      syncInlineBlank(d);
      syncExpected();
    });
  });
  syncSetupBoardGoals(host, p, blankById, isOpenBlank);
  syncExpected();
}
// 연습 점을 이어진 같은 절끼리 묶고 묶음 위에 그 절의 키워드(recallSkeleton 첫 키워드, 없으면 절 제목의
//   「–」 뒤)를 단다 — 점만 있으면 어디로 가는지 모른다(2026-10-17 유체 ch03 「점으로만 두지 말고 주요 키워드로」).
function sectionKeyword(secId){
  var rs = (CH.recallSkeleton || []).filter(function(r){ return r.section === secId; })[0];
  if(rs && rs.keywords && rs.keywords.length) return rs.keywords[0];
  var sec = passSections().filter(function(s){ return s.id === secId; })[0];
  var t = String((sec && (sec.topic || sec.title)) || '');
  return t.indexOf('–') >= 0 ? t.split('–').pop().trim() : t;
}
function sectionDotGroups(deck, cur, word){
  var groups = [];
  deck.forEach(function(p, i){
    var key = p.section || '';
    var last = groups[groups.length - 1];
    if(!last || last.key !== key) groups.push(last = {key: key, items: []});
    last.items.push('<button class="stepper-dot' + (i === cur ? ' current' : '') + '" data-i="' + i + '" title="' + word + ' ' + (i+1) + '"></button>');
  });
  return groups.map(function(g){
    return '<span class="dot-group"><span class="dot-topic">' + esc(g.key ? sectionKeyword(g.key) : '') + '</span>'
      + '<span class="dot-row">' + g.items.join('') + '</span></span>';
  }).join('');
}
function syncDoneDots(dotsId, deck, kind){
  document.querySelectorAll('#' + dotsId + ' .stepper-dot').forEach(function(dot, i){
    dot.classList.toggle('done', !!(deck[i] && deck[i].id && doneMarks[kind + ':' + deck[i].id]));
  });
}
// 빈칸 답을 다 펼친 카드를 완료로 — 거꾸로는 안 한다(다시 접었다고 지우면 복습하려 접을 때마다 풀린다).
// `card` 는 선택자 글자(연습 `#pracCard`) 또는 카드 자리 요소(예제 `.ex-host`) — 그 안에서만 검수 이동이 연 접힘을 본다.
function autoDone(kind, id, card){
  if(!id) return;
  var scope = typeof card === 'string' ? document.querySelector(card) : card;
  if(scope && scope.querySelector('details[data-review-opened]')) return;   // 검수 이동이 연 것

  var key = kind + ':' + id, wasDone = !!doneMarks[key];
  doneMarks[key] = 1;
  syncDoneButtons(key);
  if(!wasDone) saveChapterLearning();
  if(kind === 'pr') syncDoneDots('pracDots', pracDeck(), 'pr');
}
// 교재 문제·문제도 펼칠 것을 다 펼치면 완료(사용자 2026-10-10 「교재 문제나 문제도 저거 펼치기 다 했으면 완료 되게」).
// toggle 은 거품이 안 올라와 잡기(capture)로 받는다. 교재 문제는 카드 안 접힘 전부, 문제는 정답·풀이 접힘 하나.
document.addEventListener('toggle', function(e){
  var d = e.target;
  if(!d || d.tagName !== 'DETAILS') return;
  var reviewOpened = function(x){ return !!(x.hasAttribute && x.hasAttribute('data-review-opened')); };
  if(!d.open){ if(d.removeAttribute) d.removeAttribute('data-review-opened'); return; }
  var tb = d.closest('.tb-card');
  if(tb){
    var all = tb.querySelectorAll('details:not(.ps-table)');   // 표 값 접힘은 완료 조건이 아니다
    if(Array.prototype.some.call(all, reviewOpened)) return;   // 검수 이동이 연 것
    var db = tb.querySelector('.done-btn[data-done]');
    var key = db && db.getAttribute('data-done');
    if(key && /^(tb|rv):/.test(key)){
      var colon = key.indexOf(':');
      if(all.length && Array.prototype.every.call(all, function(x){ return x.open; })) autoDone(key.slice(0, colon), key.slice(colon + 1));
    }
    return;
  }
  // 응용 탭(#probList)과 이론 탭 장 끝 문제 칸이 같은 카드라 `data-qid` 로 받고, 두 칸을 함께 완료로 맞춘다.
  var qc = d.closest('.qcard[data-qid]');
  if(qc && d.classList.contains('q-answer') && !reviewOpened(d)){
    var qid = qc.getAttribute('data-qid');
    if(!doneMarks['q:' + qid]){ doneMarks['q:' + qid] = 1; saveChapterLearning(); }
    // 기록만 하고 단추는 안 칠해 「완료 체크」가 그대로였다(사용자 2026-11-24 유체 ch05-q19 「답 펼쳤는데 이거 왜 완료체크안뜨지」).
    //   syncProblemState 는 응용 탭 칸 상태만 맞춘다 — 단추는 autoDone 과 같은 syncDoneButtons 로.
    syncDoneButtons('q:' + qid);
    syncProblemState(qid);
  }
}, true);

// ---- problems (chapter-end, no scaffolding: solve first, then compare) ----
// 보기 방식은 전 챕터 공통, 채점과 섞인 순서는 챕터별로 저장한다.
var probMarks = chapterLearning.probMarks && typeof chapterLearning.probMarks === 'object'
  ? chapterLearning.probMarks : {};  // qid -> 'o' | 'tri' | 'x'
var oxPicks = chapterLearning.oxPicks && typeof chapterLearning.oxPicks === 'object'
  ? chapterLearning.oxPicks : {};  // qid -> true(O) | false(X), OX형 문항 전용(2026-09-05)
var mcqPicks = chapterLearning.mcqPicks && typeof chapterLearning.mcqPicks === 'object'
  ? chapterLearning.mcqPicks : {}; // qid -> 0..4 (①~⑤ 선택 인덱스, PROP-20261211-VIEWER-MCQ-CLICK-AUTOGRADE)
var shuffleOn = viewerSettings.shuffleProblems === true;
var wrongOnly = viewerSettings.wrongOnlyProblems === true;
var probOrder = Array.isArray(chapterLearning.probOrder) ? chapterLearning.probOrder : null;

function fisherYates(n){
  var a = [];
  for(var i = 0; i < n; i++) a.push(i);
  for(var i = n - 1; i > 0; i--){
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function validProblemOrder(order, n){
  if(!Array.isArray(order) || order.length !== n) return false;
  var seen = {};
  for(var i = 0; i < order.length; i++){
    if(!Number.isInteger(order[i]) || order[i] < 0 || order[i] >= n || seen[order[i]]) return false;
    seen[order[i]] = true;
  }
  return true;
}
if(shuffleOn){
  if(!validProblemOrder(probOrder, (CH.problems || []).length)) probOrder = fisherYates((CH.problems || []).length);
} else {
  probOrder = null;
}
var checkpointOnly = false;
function setCheckpointOnly(on){
  checkpointOnly = !!on;
  document.documentElement.classList.toggle('cp-only', checkpointOnly);
  syncProbTools();
  renderProblems();
  readerSync();
}
function syncCheckpointTools(){
  var hasCp = typeof chapterHasCheckpoints === 'function' && chapterHasCheckpoints();
  var btn = document.getElementById('cpOnlyBtn');
  var tBox = document.getElementById('theoryCpTools');
  var tBtn = document.getElementById('theoryCpOnlyBtn');
  var label = '복습 체크포인트만 보기: ' + (checkpointOnly ? '켜짐' : '꺼짐');
  if(btn){
    btn.hidden = !hasCp || (typeof hiddenPages !== 'undefined' && hiddenPages.indexOf('problems') >= 0);
    btn.classList.toggle('on', checkpointOnly);
    btn.setAttribute('aria-pressed', checkpointOnly ? 'true' : 'false');
    btn.textContent = label;
  }
  var tHasCp = hasCp && !!document.querySelector('#theoryList .checkpoint-card');
  if(tBox) tBox.hidden = !tHasCp;
  if(tBtn){
    tBtn.hidden = !tHasCp;
    tBtn.classList.toggle('on', checkpointOnly);
    tBtn.setAttribute('aria-pressed', checkpointOnly ? 'true' : 'false');
    tBtn.textContent = label;
  }
}
function checkpointBannerHtml(q){
  if(typeof isCheckpointProblem !== 'function' || !isCheckpointProblem(q)) return '';
  var cp = q.checkpoint;
  var rangeStr = String(cp.range || '').trim();
  var mins = cp.minutes;
  var meta = '복습 체크포인트' + (rangeStr ? ' · ' + rangeStr + ' 누적 점검' : '') + (mins ? ' · 약 ' + mins + '분' : '');
  var cleanSec = function(rawVal, fallback){
    var raw = String(rawVal || '').trim();
    raw = raw.replace(/\\\([^)]*\\\)|\\\[[^\]]*\\\]|\$[^$]*\$/g, '')
      .replace(/\*\*|__|\x60|==/g, '')
      .replace(/^\d+(?:\.\d+(?:[.~–—-]\d+(?:\.\d+)*)?)?\s*[–—.-]?\s*/, '')
      .replace(/\s+/g, ' ').trim();
    if(!raw) raw = String(fallback || '');
    if(raw.length > 24) raw = raw.slice(0, 23).trim() + '…';
    return raw;
  };
  var secs = ((CH.theory && CH.theory.sections) || []).filter(function(s){ return s && !s.chapterSummary; });
  var secMap = {};
  secs.forEach(function(s, idx){
    secMap[s.id] = {num: idx + 1, title: cleanSec((s && (s.heading || s.title)) || '', s && s.id)};
  });
  var extMap = (q.fromSectionTitles && typeof q.fromSectionTitles === 'object') ? q.fromSectionTitles : null;
  var fromCh = q.fromChapter;
  var chips = (cp.sections || []).map(function(sid){
    var info = secMap[sid];
    if(info){
      return '<button type="button" class="cp-chip" data-cp-sec="' + esc(sid) + '">' + esc(info.num + '절 · ' + info.title) + '</button>';
    }
    if(fromCh && extMap && extMap[sid]){
      var ext = extMap[sid];
      var t = cleanSec(ext.title, '');
      if(!t) return '';
      var ch2 = Number(fromCh) < 10 ? ('0' + Number(fromCh)) : String(fromCh);
      return '<a class="cp-chip cp-chip-ext" href="ch' + esc(ch2) + '.html#theory-' + esc(sid) + '">' + esc(fromCh + '장 ' + ext.num + '절 · ' + t) + '</a>';
    }
    return '';
  }).filter(Boolean).join('');
  return '<div class="cp-banner">' +
    '<div class="cp-title">' + esc(meta) + '</div>' +
    (chips ? '<div class="cp-chips" role="navigation" aria-label="관련 이론 절 바로가기">' + chips + '</div>' : '') +
  '</div>';
}
function syncProbTools(){
  var sh = document.getElementById('shuffleBtn'), wr = document.getElementById('wrongOnlyBtn');
  sh.hidden = wr.hidden = !!CH.examMode;
  if(CH.examMode){ sh.style.display = wr.style.display = 'none'; return; }
  sh.classList.toggle('on', shuffleOn);
  sh.textContent = '섞기: ' + (shuffleOn ? '켜짐' : '꺼짐');
  wr.classList.toggle('on', wrongOnly);
  wr.textContent = '△·X만 보기: ' + (wrongOnly ? '켜짐' : '꺼짐');
  syncCheckpointTools();
}
// ===== 시험 모드 =====
// ★ 왜 별도 렌더러인가 — 이 뷰어는 **열세 갈래가 함께 쓴다.** 기존 `renderProblems` 를 고치면
//   시험 모드를 안 쓰는 챕터 전부가 그 위험을 나눠 진다. 챕터가 `examMode` 를 선언한 자리에서만
//   이쪽으로 갈라진다(선언이 곧 opt-in — AGENTS 「새로 만드는 검사는 선언해야 켜진다」와 같은 규약).
// ★ 배점 규약은 사용자가 옮겨 준 담당 교수의 기준이다 (2026-08-26):
//   *"4점짜리 문제라 하면 답은 틀렸어도 풀이는 다 맞았다면 3점은 줬거든 … 답은 계산기가 하면
//   되는거니 학생한테 중요한건 이걸 어떤 시각으로 바라보고 어떤 조건인지 이해하고 어떤 공식을
//   이용해야 할지 인지하는거다"* → **한 문항을 시각·조건·식·답 네 칸으로 쪼개고 배점을 고르게 준다.**
//   그러면 답만 틀렸을 때 자동으로 4분의 3 이 남는다.
// ★ **자유 서술 칸은 안 만든다** (사용자 판정 2026-08-26 *"자유 풀이 칸은 닫자"*).
//   뷰어는 네트워크 없는 정적 페이지라 서술을 채점할 수 없고, 문자열 매칭으로 흉내 내면
//   「같은 뜻 다른 문장」이 전부 오답이 된다. 손풀이는 캡처해서 채팅 AI 에게 맡기는 흐름이고,
//   그쪽을 위해 **채점 의뢰문 복사**와 **답지 시트** 둘을 둔다.
// ★ 시험 시간은 **전 과목 기본값 75분**이다 (사용자 판정 2026-08-26:
//   *"시험 시간은 1시간 15분 나오게 해줘 **뭔 과목이든 따로 언급하지 않는 한**"*).
//   과목 사실이 아니라 프로젝트 기본값이라 공통에 두는 것이 맞다 — 다른 시간을 쓰는 장은
//   `chNN.json` 의 `examMinutes` 로 스스로 선언한다(공통은 그 선언을 읽기만 한다).
//   ★ 재는 시계는 두지 않았다 — 요청은 «나오게» 였고, 카운트다운은 시키지 않은 기능이다.
var EXAM_DEFAULT_MINUTES = 75;
// ★ 한 문항의 배점 — 사용자가 옮겨 준 담당 교수의 기준에서 온 값이다 (2026-08-26):
//   *"**4점짜리 문제**라 하면 답은 틀렸어도 풀이는 다 맞았다면 3점은 줬거든"*.
//   화면은 이 눈금으로 안 매긴다(답 칸만 센다) — 이 수는 **채점 의뢰문과 답지에만** 나간다.
var EXAM_POINTS_PER_PROBLEM = 4;
function examMinutesText(){
  var m = Number(CH.examMinutes) || EXAM_DEFAULT_MINUTES;
  var h = Math.floor(m / 60), r = m % 60;
  return (h ? h + '시간' : '') + (h && r ? ' ' : '') + (r ? r + '분' : '');
}
var examAnswers = {};
var examGraded = false;
try { examAnswers = JSON.parse(localStorage.getItem(chapterStoragePrefix + ':exam') || '{}'); }
catch(ignore) { examAnswers = {}; }
function examSave(){
  try { localStorage.setItem(chapterStoragePrefix + ':exam', JSON.stringify(examAnswers)); }
  catch(ignore) {}
}
// ★ 판 전환 (2026-11-20, 동역학 — 사용자 「이거 중간 모의고사 하나로만 남기고 안에 1판 2판 탭을 2개로 만들어」).
//   장이 `examSets: [{id, label}, …]` 를 두 벌 이상 선언하고 문항마다 `examSet` 으로 제 판을 대면
//   시험지 머리에 판 탭이 서고 **고른 판의 문항만** 시험지가 된다. 선언이 없으면 종전 그대로 한 벌이다.
//   채점 상태는 판마다 따로다 — 1판을 채점해도 2판은 아직 푸는 중일 수 있다.
//   답은 문항 id 로 저장하므로 한 저장소를 같이 쓴다(id 는 장 안에서 겹치지 않는다).
function examSetList(){
  var sets = CH.examSets;   // 선택 필드 — 이름에 담아 가드한 뒤에만 역참조한다(test_viewer_guards 「최상위 선택 필드」)
  return (Array.isArray(sets) && sets.length > 1) ? sets : null;
}
var examSetCur = null, examGradedBy = {};
// 지금 판 — 처음 부를 때 저장값(없으면 첫 판)으로 정한다. 시험 모드가 아닌 장의 문제 칸은 이 줄보다 먼저 그려질 수 있어
//   위 `var` 의 null 초기화를 기다리지 않고 여기서 잰다(늦게 돌아도 같은 저장값이라 결과가 같다).
function examSetNow(){
  var sets = examSetList();
  if(!sets) return null;
  if(examSetCur === null || examSetCur === undefined){
    var saved = null;
    try { saved = localStorage.getItem(chapterStoragePrefix + ':examSet'); } catch(ignore) {}
    examSetCur = sets.some(function(s){ return String(s.id) === saved; }) ? saved : String(sets[0].id);
  }
  return examSetCur;
}
examSetNow();
function examProblems(){
  var all = CH.problems || [];
  if(!examSetList()) return all;
  var cur = examSetNow();
  return all.filter(function(q){ return String(q.examSet) === cur; });
}
// ★ 시험 모드가 아닌 장의 판 (2026-11-22, 사용자 「모의고사 왜 1판이지 이거 2판 만들라 하지 않았나」 → 판 탭 방식 「제안대로」).
//   2-2 모의고사 일곱 장은 examMode 가 없어 판 탭이 시험지 화면(renderExam)에만 있었다 — 2판을 넣으면 두 판이 한 목록에 섞인다.
//   그래서 응용 탭 문제 목록과 이론 탭 「이 장 전체」 문제 칸도 같은 판 탭으로 거른다. 번호는 판 안에서 1부터 센다.
function problemSetOn(q){
  return !examSetList() || String((q || {}).examSet) === examSetNow();
}
// 응용 탭 번호는 응용 탭에 실리는 문항(appliedProblem)끼리 1부터 잇는다 — 이론 절 흐름으로 간 문항은 번호를 차지하지 않는다
//   (사용자 2026-11-28 기공 ch20 「응용은 또 왜 Q4가 없냐 … 넘버링만 좀 맞게 따라가」 — Q1 Q2 Q3 Q5 였다).
//   △·X · 변별만 거르기는 번호를 안 바꾼다(번호는 거르기 전 응용 목록 자리).
//   심화 묶음(눈금 8~10)은 변별 묶음 뒤에 서므로 번호도 변별 묶음 다음부터 잇는다(2026-12-04).
function problemNumInSet(i){
  var probs = CH.problems || [];
  var sets = examSetList(), tag = String((probs[i] || {}).examSet), n = 0, hardI = deepProblem(probs[i]);
  for(var k = 0; k < probs.length; k++){
    if(sets && String((probs[k] || {}).examSet) !== tag) continue;
    if(!appliedProblem(probs[k])) continue;
    var hardK = deepProblem(probs[k]);
    if(hardK === hardI ? k <= i : !hardK) n++;
  }
  return n;
}
// 난이도 묶음 배지 — 묶음 배지가 서면 difficulty 배지는 안 단다(같은 「변별」이 두 번 서지 않게)
function tierBadge(q){
  if(deepProblem(q)) return '<span class="badge diff tier tier-deep">심화 · 눈금 ' + esc(String(q.level)) + '</span>';
  if(appliedTier(q)) return '<span class="badge diff diff-advanced tier tier-applied">변별' + (hasLevel(q) ? ' · 눈금 ' + esc(String(q.level)) : '') + '</span>';
  return diffBadge(q.difficulty);
}
document.addEventListener('click', function(e){
  if(CH.examMode) return;                      // 시험 모드는 시험지 쪽 처리기가 맡는다
  var b = e.target.closest && e.target.closest('.exam-set-btn');
  if(!b) return;
  examSwitchSet(b.getAttribute('data-exam-set'));
  renderProblems();
  renderChapterProblems();
  if(b.closest('#kindFilter')){ showPage('problems'); window.scrollTo(0, tabTopScroll()); }
  syncKindFilter();
});
function examSwitchSet(id){
  examGradedBy[examSetCur] = examGraded;
  examSetCur = String(id);
  examGraded = !!examGradedBy[examSetCur];
  try { localStorage.setItem(chapterStoragePrefix + ':examSet', examSetCur); } catch(ignore) {}
}
function examSetTabs(){
  var sets = examSetList();
  if(!sets) return '';
  var cur = examSetNow();
  return '<div class="exam-sets" role="tablist">' + sets.map(function(s){
    var on = String(s.id) === cur;
    return '<button type="button" role="tab" class="exam-set-btn' + (on ? ' on' : '') + '"' +
      ' aria-selected="' + on + '" data-exam-set="' + esc(String(s.id)) + '">' + esc(s.label || String(s.id)) + '</button>';
  }).join('') + '</div>';
}
function examSteps(q){ return (q.exam && q.exam.steps) || []; }
// ★ `written` — **화면이 채점하지 않는 칸** (신설 2026-08-26, 사용자 지적: *"(a)는 왜 적는 란
//   없어?"*). 지문이 서술을 물으면 화면에는 적을 자리가 없는데, 아무것도 안 두면 그 소문제가
//   **통째로 사라진 것처럼** 보인다. 자유 서술 칸은 안 만들기로 했으므로(2026-08-26) 대신
//   **「여기는 손풀이에 적는 자리」라고 화면이 말한다.** 점수에도 안 들어간다 — 화면이 재는
//   것은 답 칸이고 서술은 채점 의뢰문의 배점이 매긴다.
function examIsGraded(st){ return st.type !== 'written'; }
function examPoints(q){
  return examSteps(q).filter(examIsGraded)
                     .reduce(function(s, st){ return s + (st.points || 1); }, 0);
}
function examGet(qid, sid){
  return (examAnswers[qid] || {})[sid];
}
function examSet(qid, sid, v){
  if(!examAnswers[qid]) examAnswers[qid] = {};
  examAnswers[qid][sid] = v;
  examSave();
}
// 한 칸의 채점 — {got, max, ok, shown} 을 낸다. `got` 은 부분점수라 정수가 아닐 수 있다.
// ★ 순서·짝짓기는 **칸별로 맞은 개수만큼** 준다. 하나만 어긋나도 0 을 주면
//   「네 개 중 셋을 맞힌 것」과 「하나도 모르는 것」이 같은 점수가 된다.
// 입력칸 외부에 단위를 표시한다. 숫자 일부만 잘라 채점하지 않는다.
function examNumericValue(value){
  var raw = String(value == null ? '' : value).trim().replace(/−/g, '-');
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) return NaN;
  var n = Number(raw);
  return Number.isFinite(n) && !(n === 0 && /[1-9]/.test(raw.split(/[eE]/)[0])) ? n : NaN;
}
function examGradeStep(q, st){
  var max = st.points || 1, v = examGet(q.id, st.id), got = 0, shown = '';
  if(st.type === 'written'){
    return {got:0, max:0, ok:true, shown:'', written:true};
  }
  if(st.type === 'choice'){
    got = (v === st.answer) ? max : 0;
    shown = st.options[st.answer];
  } else if(st.type === 'ox'){
    got = (v === st.answer) ? max : 0;
    shown = st.answer ? 'O (맞다)' : 'X (틀리다)';
  } else if(st.type === 'number'){
    var want = examNumericValue(st.answer), tol = (typeof st.tol === 'number') ? st.tol : Math.abs(want) * 0.005;
    var num = examNumericValue(v);
    var rounding = Number.EPSILON * Math.max(Math.abs(num), Math.abs(want)) * 2;
    got = (Number.isFinite(num) && Number.isFinite(want) && Math.abs(num - want) <= tol + (tol > 0 ? rounding : 0)) ? max : 0;
    shown = st.answer + (st.unit ? ' ' + st.unit : '');
  } else if(st.type === 'order' || st.type === 'match'){
    var n = st.answer.length, hit = 0;
    for(var i = 0; i < n; i++){ if(v && v[i] === st.answer[i]) hit++; }
    got = max * hit / n;
    shown = st.answer.map(function(a, i){
      var left = st.type === 'order' ? (i + 1) + '번째' : st.left[i];
      var right = st.type === 'order' ? st.options[a] : st.right[a];
      return left + ' → ' + right;
    }).join(' · ');
  }
  return {got:got, max:max, ok:(got >= max - 1e-9), shown:shown};
}
function examStepBody(q, st){
  var v = examGet(q.id, st.id), qid = esc(q.id), sid = esc(st.id), h = '';
  if(st.type === 'written'){
    return '<div class="exam-written">이 소문제는 <b>손풀이에 적습니다.</b> ' +
      '화면은 채점하지 않고, 채점 뒤 답지의 배점으로 매깁니다.</div>';
  }
  if(st.type === 'choice'){
    h = '<div class="exam-opts">' + st.options.map(function(o, i){
      return '<label class="exam-opt' + (v === i ? ' picked' : '') + '">' +
        '<input type="radio" name="ex-' + qid + '-' + sid + '" value="' + i + '"' +
        (v === i ? ' checked' : '') + (examGraded ? ' disabled' : '') +
        ' data-ex-q="' + qid + '" data-ex-s="' + sid + '" data-ex-kind="choice">' +
        '<span>' + fmtText(o) + '</span></label>';
    }).join('') + '</div>';
  } else if(st.type === 'ox'){
    h = examOxButtons(q, st);
  } else if(st.type === 'number'){
    h = '<input class="exam-num" type="text" inputmode="decimal" autocomplete="off"' +
      ' value="' + esc(v == null ? '' : String(v)) + '"' + (examGraded ? ' disabled' : '') +
      ' data-ex-q="' + qid + '" data-ex-s="' + sid + '" data-ex-kind="number" placeholder="값만">' +
      (st.unit ? '<span class="exam-num-unit">' + fmtText(st.unit) + '</span>' : '');
  } else if(st.type === 'order'){
    h = '<div class="exam-rows">' + st.options.map(function(o, i){
      var picked = (v && typeof v.indexOf === 'function') ? v.indexOf(i) : -1;
      return '<div class="exam-row"><select' + (examGraded ? ' disabled' : '') +
        ' data-ex-q="' + qid + '" data-ex-s="' + sid + '" data-ex-kind="order" data-ex-i="' + i + '">' +
        '<option value="">순서</option>' +
        st.options.map(function(_, k){
          return '<option value="' + k + '"' + (picked === k ? ' selected' : '') + '>' + (k + 1) + '</option>';
        }).join('') + '</select><span class="exam-row-text">' + fmtText(o) + '</span></div>';
    }).join('') + '</div>';
  } else if(st.type === 'match'){
    h = '<div class="exam-rows">' + st.left.map(function(L, i){
      var picked = (v && v[i] != null) ? v[i] : '';
      return '<div class="exam-row"><span class="exam-row-text">' + fmtText(L) + '</span><select' +
        (examGraded ? ' disabled' : '') +
        ' data-ex-q="' + qid + '" data-ex-s="' + sid + '" data-ex-kind="match" data-ex-i="' + i + '">' +
        '<option value="">고르기</option>' +
        st.right.map(function(R, k){
          return '<option value="' + k + '"' + (picked === k ? ' selected' : '') + '>' + esc(R) + '</option>';
        }).join('') + '</select></div>';
    }).join('') + '</div>';
  }
  return h + examVerdictHtml(q, st);
}
// ★ 판정 줄을 따로 뗀 이유 — O/X 는 진술과 버튼이 **한 줄**이라 버튼만 그 줄에 넣고
//   판정은 그 아래로 내려야 한다(오른쪽 좁은 칸에 들어가면 글이 세로로 뭉갠다).
function examVerdictHtml(q, st){
  if(!examGraded) return '';
  var g = examGradeStep(q, st);
  if(g.written) return '';
  // ★★ 식 사슬은 **채점 뒤에만** 편다 (신설 2026-08-26). 풀기 전에 보이면 그것이 곧
  //   「떠먹이기」이고, 그건 같은 날 걷어낸 것이다. 채점 뒤에는 반대로 **건너뛰면 불친절**하다 —
  //   사용자: *"a=dv/dt, v=∫a dt=∫2t dt 머 이런 식으로 좀 더 친절할필요가 있지 않을까"*.
  //   ★ 재발이다 — 나루 원장 2026-08-19(열역학 유도) *"자꾸 원래 식을 보여준 후 거기서
  //     대입한 식으로 보여주면 좋을걸 생략하네"*. 그때는 데이터만 고쳤고 자를 안 만들어,
  //     **새 필드(`exam.steps[].why`)가 생기자마자 같은 결함이 다시 났다.** 이번에는 빌드
  //     C51 이 「number 칸은 식 두 줄 이상」을 막는다.
  return '<div class="exam-verdict ' + (g.ok ? 'ok' : 'no') + '">' +
    (g.ok ? 'O · ' : 'X · ') + '<b>' + fmtNum(g.got) + ' / ' + fmtNum(g.max) + '칸</b> · 정답 ' + fmtText(g.shown) +
    (st.why ? ' — ' + fmtText(st.why) : '') + '</div>' +
    ((st.equations || []).length ? '<div class="exam-eq">' + renderMathLines(st.equations) + '</div>' : '');
}
// O/X 한 줄에 들어가는 것은 **버튼만**이다 — 판정은 위 함수가 그 줄 아래에 붙인다.
function examOxButtons(q, st){
  var v = examGet(q.id, st.id), qid = esc(q.id), sid = esc(st.id);
  return '<div class="exam-ox">' + ['O', 'X'].map(function(lab, k){
    var val = (k === 0);
    return '<button type="button" class="exam-ox-btn' + (v === val ? ' picked' : '') + '"' +
      (examGraded ? ' disabled' : '') +
      ' data-ex-q="' + qid + '" data-ex-s="' + sid + '" data-ex-kind="ox" data-ex-v="' + val + '">' +
      lab + '</button>';
  }).join('') + '</div>';
}
function fmtNum(x){ return (Math.round(x * 10) / 10).toString(); }
function examSheetText(){
  var probs = examProblems();
  var lines = [
    '아래 기준으로 내 손풀이를 채점해줘. 풀이는 사진으로 함께 보낸다.',
    '',
    '[채점 규칙]',
    '· 문항마다 O / △ / X 로 표시하고, 틀린 것만 이유를 자세히 적는다',
    '· 한 문항 ' + EXAM_POINTS_PER_PROBLEM + '점 — 어떤 시각으로 봤나 1점 · 조건을 맞게 짚었나 1점 · 식을 맞게 세웠나 1점 · 최종답 1점',
    '· 최종답 1점은 화면이 이미 매겼다. 나머지 3점을 손풀이에서 매겨 달라 — 답이 틀려도 앞의 셋이 맞으면 3점이다',
    '· 표를 잘못 읽었으면 절반, 접근만 맞으면 4분의 1',
    '· 점수는 관대하게, 틀린 자리는 빠짐없이',
    ''
  ];
  probs.forEach(function(q, i){
    // ★ 여기서는 배점을 안 적는다 — 문항 배점은 위 [채점 규칙] 의 4점 하나뿐이고,
    //   화면이 센 「답 칸 수」를 여기 적으면 채점자가 그것을 배점으로 읽는다(2026-08-26).
    lines.push('[' + (i + 1) + '번] ' + plain(q.prompt));
    lines.push('  정답: ' + plain(renderAnswer(q.answer)));
    examSteps(q).forEach(function(st){
      var g = examGradeStep(q, st);
      // 서술 칸은 화면이 안 매겼으므로 채점자에게 **그 자리를 매겨 달라**고 말한다.
      lines.push('  ' + plain(st.label) + ' → ' +
        (g.written ? '(손풀이에서 매겨 달라) ' : plain(g.shown) + ' ') +
        (st.why ? '(' + plain(st.why) + ')' : ''));
      // 식 사슬도 함께 보낸다 — 채점자가 「어느 줄에서 갈렸나」를 짚을 수 있어야 한다.
      (st.equations || []).forEach(function(eq){
        (Array.isArray(eq) ? eq : [eq]).forEach(function(line){
          lines.push('      ' + plain(line));
        });
      });
    });
    lines.push('');
  });
  return lines.join('\n');
}
// 채점 의뢰문은 **채팅 창에 붙여넣는 생글**이라 마크업이 남으면 그대로 읽힌다.
// ★ 분수를 먼저 편다 — `\frac{5}{7}` 를 그냥 지우면 「5 7」이 되어 뜻이 바뀐다.
function plain(s){
  return String(s == null ? '' : s)
    .replace(/<[^>]*>/g, '')
    // ★ 분자·분모에 **첨자 중괄호가 한 겹 들어가는** 것을 받는다 (2026-08-26).
    //   `[^{}]*` 만 쓰면 `\frac{t^{3}}{3}` 이 안 걸리고, 그 뒤 중괄호 제거가 붙어
    //   화면에 **`t^33`** 이 나온다 — 채팅 AI 가 읽는 글이라 뜻이 바뀐다.
    .replace(/\\d?frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/g, '($1)/($2)')
    .replace(/\\[a-zA-Z]+/g, '')
    .replace(/\\\(|\\\)|[{}]/g, '')
    .replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
}
function renderExam(){
  var probs = examProblems();
  if(!probs.length){
    document.getElementById('probList').innerHTML = examSetTabs() + '<div class="prob-empty">문항이 없습니다.</div>';
    return;
  }
  var total = 0, got = 0, wrong = [];
  probs.forEach(function(q){
    total += examPoints(q);
    examSteps(q).forEach(function(st){
      var g = examGradeStep(q, st);
      got += g.got;
      if(examGraded && !g.ok) wrong.push({q:q, st:st, g:g});
    });
  });
  var head = '<div class="exam-bar">' +
    '<span class="exam-time">시험 시간 ' + examMinutesText() + '</span>' +
    // 답 칸이 하나도 없는 판(손풀이 전용)은 점수를 안 낸다 — 「0 / 0칸 · NaN%」 가 떴다(2층 QA 2026-11-23 공수2 ch91 · ch92).
    '<span class="exam-bar-note">' + (!total
      ? '<b>손으로 푸는 판입니다.</b> 다 풀고 맨 아래 「답지 보기」를 누르면 답과 배점(시각 1 · 조건 1 · 식 1 · 답 1)이 열립니다.'
      : examGraded
      ? '<b>답만 매긴 점수입니다.</b> 풀이 점수는 아래 답지의 배점으로 손풀이를 채점받습니다.'
      : '<b>답만 적습니다.</b> 풀이는 손으로 풀고, 채점 뒤 답지의 배점(시각 1 · 조건 1 · 식 1 · 답 1)으로 그 손풀이를 매깁니다.') +
    '</span>' +
    // ★ 채점 단추는 **맨 아래**에 있다 (2026-08-26, 사용자: *"이거 채점 왜 위에 있냐 아래에서
    //   채점 누르고 맨 위로 화면 이동시키게 해야 하지 않냐"*). 위에 두면 문항을 다 풀기 전에
    //   손이 닿는다 — 시험지에서 답안을 내는 자리는 마지막 문항 다음이다. 「다시 풀기」만
    //   여기 남는다(그건 채점을 되돌리는 것이라 점수 옆이 맞는 자리다).
    (examGraded ? '<button class="exam-btn" id="examReset">다시 풀기</button>' : '') +
    '</div>';
  var score = (!examGraded || !total) ? '' :
    // ★ 「답 기준」을 점수 옆에 박는다 — 이 수는 **답 칸만** 잰 것이고 풀이 배점은 아직
    //   안 매겨졌다. 그냥 「43 / 43점 · 100%」로 두면 «다 맞았다» 로 읽히는데, 교수 기준으로는
    //   그 문항의 4분의 1을 맞힌 것일 수도 있다(사용자 판정 A, 2026-08-26).
    '<div class="exam-score"><div class="exam-score-big">' + fmtNum(got) + ' / ' + total + '칸 · ' +
      Math.round(got / total * 100) + '% <span class="exam-score-tag">답 기준</span></div>' +
      (wrong.length
        ? '<div class="exam-wrong"><b>틀린 자리 ' + wrong.length + '개</b><ul>' + wrong.map(function(w){
            // ★ O/X 는 라벨이 번호뿐이라 그것만으로는 오답노트가 안 된다 — 진술을 함께 싣는다
            //   (2026-08-26, 라벨을 「1.」 로 줄인 배치의 뒷면).
            // 머리는 화면 번호(Q1…) — 내부 id(ch92-e01)를 찍었다(2층 QA 2026-11-23).
            return '<li>Q' + (probs.indexOf(w.q) + 1) + ' · ' + fmtText(w.st.label) +
              (w.st.type === 'ox' && w.st.prompt ? ' ' + fmtText(w.st.prompt) : '') +
              ' — 정답 ' + fmtText(w.g.shown) + '</li>';
          }).join('') + '</ul></div>'
        : '<div class="exam-wrong">틀린 자리가 없습니다.</div>') +
    '</div>';
  var cards = probs.map(function(q, i){
    var diagramHtml = renderDiagrams(q.diagrams, q);
    var qGot = examSteps(q).reduce(function(s, st){ return s + examGradeStep(q, st).got; }, 0);
    return '<article class="qcard' + reviewClass(q, 'new') + '" id="q-' + esc(q.id) + '">' +
      '<div class="q-meta">' +
        '<span class="lo-num serif" style="width:auto;">Q' + (i + 1) + '</span>' +
        diffBadge(q.difficulty) +
        // ★ 단위가 「점」이 아니라 **「칸」**이다 (2026-08-26). 화면이 재는 것은 답 칸이고
        //   점수는 채점 의뢰문의 4점 배점으로 사람·AI 가 매긴다 — 같은 화면에 두 눈금을 「점」
        //   하나로 쓰면 «이 문항은 1점짜리» 로 읽힌다(실제로는 4점 중 답 1점 자리다).
        (examPoints(q) ? '<span class="exam-pts">' + (examGraded ? fmtNum(qGot) + ' / ' : '답 ') + examPoints(q) + '칸</span>' : '') +
      '</div>' +
      '<div class="prompt' + reviewClass(q, 'prompt') + '">' + fmtText(glossedPrompt(q)) + '</div>' +
      diagramHtml +
      examSteps(q).map(function(st){
        // ★ O/X 는 **한 줄**이다 (2026-08-26, 사용자: *"true or false 저거 하나하나 넣지 말고
        //   1. The relation ~~ 일케 시작하면 되잖아"*). 「N · True or false」 라벨 줄을 따로
        //   두면 여섯 진술이 열여덟 줄이 된다 — 번호는 진술 앞에 붙이고 버튼은 오른쪽에 세운다.
        //   판정 줄은 그 아래로 그대로 간다(채점 뒤에만 생긴다).
        if(st.type === 'ox'){
          return '<div class="exam-step">' +
            '<div class="exam-ox-line">' +
              '<div class="exam-ox-text">' +
                (st.label ? '<b>' + fmtText(st.label) + '</b> ' : '') +
                (st.prompt ? fmtText(st.prompt) : '') +
              '</div>' +
              examOxButtons(q, st) +
            '</div>' +
            examVerdictHtml(q, st) +
          '</div>';
        }
        return '<div class="exam-step">' +
          '<div class="exam-step-label">' + fmtText(st.label) + '</div>' +
          (st.prompt ? '<div class="exam-step-prompt">' + fmtText(st.prompt) + '</div>' : '') +
          examStepBody(q, st) +
        '</div>';
      }).join('') +
    '</article>';
  }).join('');
  var sheet = !examGraded ? '' :
    '<details class="exam-sheet" id="examSheet"><summary>답지 시트 — 손풀이를 채점하려면 펼칩니다</summary>' +
    '<div class="exam-sheet-body">' +
      '<p>화면 밖에서 푼 풀이는 <b>이 시트를 캡처해 채팅 AI 에게 함께 보내면</b> 채점받을 수 있습니다. ' +
      '복사가 되는 자리에서는 아래 버튼이 더 정확합니다 — 글자를 그대로 옮기므로 사진을 잘못 읽을 일이 없습니다.</p>' +
      '<button class="exam-btn" id="examCopy">채점 의뢰문 복사</button>' +
      probs.map(function(q, i){
        // Solution figures belong to the graded answer sheet, never to the prompt.
        var figures = renderDiagrams(q.solutionDiagrams, q);
        return '<div class="exam-sheet-q" data-solution-for="' + esc(q.id) + '"><b>' + (i + 1) + '번 · ' + EXAM_POINTS_PER_PROBLEM + '점</b>' +
          '<div class="q-ans-val">' + renderAnswer(q.answer) + '</div>' +
          (figures ? '<div class="q-fig-solution">' + figures + '</div>' : '') +
          '<div class="q-outline-wrap">' + renderOutline(q.solutionOutline) + '</div></div>';
      }).join('') +
    '</div></details>';
  // 마지막 문항 다음 — 답안을 내는 자리. 채점 전에만 있고, 누르면 점수가 있는 맨 위로 간다.
  // ★ 단추는 **오른쪽**이다 (2026-08-26, 사용자: *"채점버튼은 우측으로 해줘 동선상 그게
  //   자연스럽잖아"*). 읽는 방향이 왼쪽에서 오른쪽이라 «무엇을 하면 되는지»가 먼저 오고
  //   «누르는 것»이 뒤에 온다 — 이 화면의 다른 「다음 →」 단추와도 같은 쪽이다.
  var submit = examGraded ? '' :
    '<div class="exam-submit">' +
      '<span class="exam-submit-note">' + (total ? '채점하면 점수가 맨 위에 뜨고' : '답지를 열면') + ' <b>자가점검 탭이 열립니다.</b></span>' +
      '<button class="exam-btn primary" id="examGrade">' + (total ? '채점' : '답지 보기') + '</button>' +
    '</div>';
  document.getElementById('probList').innerHTML = examSetTabs() + head + score + cards + submit + sheet;
  wireProblemFigureSlots(probs);
  syncExamGates();
}
// ★ 채점 전에는 자가점검으로 못 간다 (2026-08-26, 사용자: *"채점전에 자가점검으로 이동할 수
//   있게 하면 안되지"*). 자가점검은 **답을 낸 뒤 스스로 되짚는 자리**라, 채점 전에 열면
//   시험이 끝나기 전에 답을 보는 길이 된다.
//   ★ 숨기지 않고 **잠근다** — 숨기면 「원래 없는 장」과 구별이 안 된다(0장 선례).
function examLocksRecap(){ return !!CH.examMode && !examGraded; }
/* 이론 절 목록(요약 절 포함). 절 끝 「이 절 예제 풀기 →」 단추(2026-09-10 신설 · 2026-09-13 예제 탭으로 재배선)는
   2026-11-20 에 걷었다 — 그 절의 예제가 이제 단추 바로 그 자리(절 흐름 블록)에 펼쳐져 있어 갈 곳이 없다. */
function passSections(){ return (CH.theory && CH.theory.sections) || []; }
syncTheoryNext();
function syncExamGates(){
  var tab = document.querySelector('.tabbtn[data-tab="recap"]');
  if(tab){
    tab.classList.toggle('locked', examLocksRecap());
    tab.setAttribute('aria-disabled', String(examLocksRecap()));
    if(examLocksRecap()) tab.setAttribute('title', '채점한 뒤에 열립니다');
    else tab.removeAttribute('title');
  }
  // 연습문제 탭 아래의 '다음' 은 채점 단추가 대신한다 — 둘이 나란히 서면 어느 것이
  // 답안을 내는 자리인지 흐려진다.
  var next = document.getElementById('probNextBtn');
  if(next && CH.examMode) next.hidden = !examGraded;
}
document.getElementById('probList').addEventListener('click', function(e){
  var b = e.target.closest('button');
  if(!b) return;
  // ★ 착지점은 `tabTopScroll()` 이다 — 0 으로 보내면 커버가 화면을 채워 점수가 스크롤 밖으로
  //   밀린다(2026-07-23 회귀와 같은 자리).
  if(b.id === 'examGrade'){
    var fields = document.querySelectorAll('#probList input.exam-num');
    for(var i = 0; i < fields.length; i++){
      var field = fields[i];
      if(field.value.trim() && !Number.isFinite(examNumericValue(field.value))){
        field.setCustomValidity('숫자만 입력해 주세요. 단위나 식은 빼고, 지수는 1.2e-3처럼 씁니다.');
        field.addEventListener('input', function(){ this.setCustomValidity(''); }, {once:true});
        field.focus(); field.reportValidity(); return;
      }
    }
    examGraded = true; renderExam(); window.scrollTo({top:tabTopScroll(), behavior:scrollMotion()}); return; }
  // 다시 풀기는 **지금 판의 답만** 지운다 — 판이 여럿이면 다른 판의 답은 그대로 둔다.
  if(b.id === 'examReset'){
    examGraded = false;
    if(examSetList()) examProblems().forEach(function(q){ delete examAnswers[q.id]; });
    else examAnswers = {};
    examSave(); renderExam(); return;
  }
  if(b.hasAttribute('data-exam-set')){
    examSwitchSet(b.getAttribute('data-exam-set'));
    renderExam();
    window.scrollTo({top:tabTopScroll()});
    return;
  }
  if(b.id === 'examCopy'){
    var txt = examSheetText();
    try {
      navigator.clipboard.writeText(txt).then(function(){ b.textContent = '복사했습니다'; },
        function(){ b.textContent = '복사가 막혔습니다 — 시트를 캡처해 주세요'; });
    } catch(ignore) { b.textContent = '복사가 막혔습니다 — 시트를 캡처해 주세요'; }
    return;
  }
  if(b.classList.contains('exam-ox-btn')){
    var oxY = window.scrollY;
    examSet(b.getAttribute('data-ex-q'), b.getAttribute('data-ex-s'), b.getAttribute('data-ex-v') === 'true');
    renderExam();
    window.scrollTo(0, oxY);
  }
});
document.getElementById('probList').addEventListener('change', function(e){
  var el = e.target, kind = el.getAttribute && el.getAttribute('data-ex-kind');
  if(!kind) return;
  var qid = el.getAttribute('data-ex-q'), sid = el.getAttribute('data-ex-s');
  if(kind === 'choice'){ examSet(qid, sid, parseInt(el.value, 10)); renderExam(); }
  else if(kind === 'order' || kind === 'match'){
    var i = parseInt(el.getAttribute('data-ex-i'), 10);
    var cur = examGet(qid, sid);
    cur = Array.isArray(cur) ? cur.slice() : [];
    if(kind === 'order'){
      // 「i 번 보기가 몇 번째냐」를 고르게 하고, 저장은 「몇 번째 자리에 어느 보기냐」로 뒤집는다.
      var pos = el.value === '' ? -1 : parseInt(el.value, 10);
      for(var k = 0; k < cur.length; k++) if(cur[k] === i) cur[k] = undefined;
      if(pos >= 0) cur[pos] = i;
    } else {
      cur[i] = el.value === '' ? undefined : parseInt(el.value, 10);
    }
    examSet(qid, sid, cur);
  }
});
document.getElementById('probList').addEventListener('input', function(e){
  var el = e.target;
  if(el.getAttribute && el.getAttribute('data-ex-kind') === 'number'){
    examSet(el.getAttribute('data-ex-q'), el.getAttribute('data-ex-s'), el.value);
  }
});

function renderProblems(){
  if(CH.examMode){ renderExam(); return; }
  var probs = CH.problems || [];
  var idxs = [];
  if(shuffleOn && probOrder){ idxs = probOrder.slice(); }
  else { for(var i = 0; i < probs.length; i++) idxs.push(i); }
  // 진도 자(2026-09-18) — 범위 밖 절의 문제는 목록에서 뺀다. 섞기·틀린 것만 보기보다 **먼저**
  // 거른다: 순서를 바꾸는 것과 볼 것을 정하는 것은 다른 층이고, 진도가 바깥에 있다.
  idxs = idxs.filter(function(i){ return itemInRange(probs[i]) && problemSetOn(probs[i]); });
  idxs = idxs.filter(function(i){ return appliedProblem(probs[i]) || isCheckpointProblem(probs[i]); });   // 응용 + 누적 복습 체크포인트
  if(checkpointOnly){
    idxs = idxs.filter(function(i){ return isCheckpointProblem(probs[i]); });
  }
  if(wrongOnly){
    idxs = idxs.filter(function(i){
      var m = probMarks[probs[i].id];
      return m === 'tri' || m === 'x';
    });
  }
  if(!idxs.length){
    document.getElementById('probList').innerHTML =
      '<div class="prob-empty">' + (checkpointOnly ? '이 범위에는 복습 체크포인트 문항이 없습니다.'
        : wrongOnly ? '△·X로 표시한 문제가 없습니다. 자가 채점을 먼저 해보세요.'
        : (appliedOnlyMode() ? '이 범위에는 응용 문제가 없습니다. 기초 · 보통 문제는 이론 탭의 절마다 있습니다.' : '문제가 없습니다.')) + '</div>';
    return;
  }
  // ★ 소문제 (a)(b)(c) 를 줄로 가른다 (2026-08-01 사용자 지적).
  //   *"Q17이 (a) 탱크 A ≈ 55.7 kPa, 탱크 B ≈ 145.7 kPa (b) h ≈ 0.675 m … (c) 바뀌지 않는다 —
  //     이리 나오면 왜이리 지저분해보이는걸까"*, *"풀이에 대해 1~7로 단순히 나열하는게 아니라
  //     소문제별로 좀 구분되게 못하려나"*
  //   데이터에는 이미 `(a)`·`(b)` 표기가 있었다 — **한 줄에 이어 붙어서** 구조가 안 보였을 뿐이다.
  //   그래서 데이터 구조를 바꾸지 않고 **표시 단계에서** 가른다(전 챕터 마이그레이션 0).
  //   `종합`·`공통`·`정리`도 키로 받는다 — 소문제에 속하지 않는 마무리 단계가 실제로 있고
  //   (Q18 의 *"두 오류의 공통점"*), 그것이 마지막 소문제에 딸려 붙으면 뜻이 어긋난다.
  // 판 단추는 종류 거르기 줄(#kfSets)에 있다 — 목록 위에 또 두지 않는다
  // 체크포인트 묶음 + 변별 묶음 + 심화 묶음 — 심화가 있을 때만 변별/심화 묶음 머리를 단다
  var cps = idxs.filter(function(i){ return isCheckpointProblem(probs[i]); });
  var rest = idxs.filter(function(i){ return !isCheckpointProblem(probs[i]); });
  var easy = rest.filter(function(i){ return !deepProblem(probs[i]); }), hard = rest.filter(function(i){ return deepProblem(probs[i]); });
  var cardsOf = function(list){ return list.map(function(i){ return problemCardHtml(probs[i], problemNumInSet(i), 'q-'); }).join(''); };
  var cpCardsOf = function(list){ return list.map(function(i){ return problemCardHtml(probs[i], null, 'q-'); }).join(''); };
  var cpHtml = !cps.length ? '' : (rest.length ? '<h3 class="prob-tier-head tier-checkpoint">복습 체크포인트</h3>' : '') + cpCardsOf(cps);
  var restHtml = !rest.length ? '' : (!hard.length ? cardsOf(easy)
    : (easy.length ? '<h3 class="prob-tier-head tier-applied">변별</h3>' + cardsOf(easy) : '') +
      '<h3 class="prob-tier-head tier-deep">심화</h3>' + cardsOf(hard));
  document.getElementById('probList').innerHTML = cpHtml + restHtml;
  idxs = cps.concat(easy, hard);
  wireProblemFigureSlots(idxs.map(function(i){ return probs[i]; }), 'q-');
}
/* 문제 카드 한 장 — 응용 탭(`#probList`, id 접두 `q-`)과 이론 탭 장 끝 「이 장 전체」(id 접두 `tq-`)가 같이 쓴다
   (2026-11-20 사용자 「밑에는 문제가 있어야지 … 문제 번호도 없고」). 번호 num 은 CH.problems 의 원래 순서라 두 곳이 같은
   문제를 같은 번호로 부른다. 채점·O/X·완료 상태는 probMarks·oxPicks·doneMarks 한 벌을 두 곳이 같이 읽고(`data-qid`),
   바뀌면 syncProblemState 가 두 곳을 함께 맞춘다 — 두 벌로 두면 한쪽만 완료로 보이는 날이 온다. */
// ★ 문제 카드(problems) 안 A 단일 베이지 풀이판 — solutionOutline 에 실제 given/assume 단계나 첫머리 메모판 헤더(구할 것:/조건:/표:/기호:)가
//   있을 때만 .sol-setup-board 를 만들고, given 없는 문항은 억지 빈 보드 없이 본문 풀이로 직결한다(2026-12-08 SYS-20261208-UNIFIED-SOL-LAYOUT-TABLE 형제 ⑥).
function renderProblemSetupAndOutline(steps, q){
  var list = steps || [];
  if(!list.length || typeof renderSolSetupBoard !== 'function') return {boardHtml: '', outlineHtml: renderOutline(list)};
  var setupHeadRe = /^\s*(?:구할 것|주어진 조건|주어진 것|조건|가정|표|기호)\s*:/;
  var pipeRowRe = /^\s*\|.*\|\s*$/;
  var setupLines = [], rest = [];
  var leading = true;
  var pushSetupText = function(txt, defaultKind){
    var rawLines = String(txt || '').split('\n');
    var inPipe = false;
    rawLines.forEach(function(ln){
      var t = ln.trim();
      if(!t){ inPipe = false; return; }
      if(pipeRowRe.test(t)){
        if(!inPipe){
          if(!setupLines.length || !/^\s*표\s*:/.test(setupLines[setupLines.length - 1])) setupLines.push('표:');
          inPipe = true;
        }
        setupLines.push(t);
        return;
      }
      inPipe = false;
      if(setupHeadRe.test(t)){
        setupLines.push(t);
        if(/^\s*표\s*:/.test(t)) inPipe = true;
      } else {
        setupLines.push(defaultKind + ': ' + t);
      }
    });
  };
  list.forEach(function(st){
    var isObj = st && typeof st === 'object' && !Array.isArray(st);
    var stage = isObj ? st.stage : '';
    var txt = isObj ? String(st.text || '').trim() : String(st || '').trim();
    var hasEqs = isObj && Array.isArray(st.equations) && st.equations.length > 0;
    if(stage === 'given' && txt && !hasEqs){
      pushSetupText(txt, '조건');
      return;
    }
    if(stage === 'assume' && txt && !hasEqs){
      pushSetupText(txt, '가정');
      return;
    }
    if(leading && !stage && !hasEqs && setupHeadRe.test(txt)){
      pushSetupText(txt, '조건');
      return;
    }
    leading = false;
    rest.push(st);
  });
  if(!setupLines.length) return {boardHtml: '', outlineHtml: renderOutline(list)};
  var hintTxt = [q && q.prompt, q && q.answer].concat(rest.map(function(st){ return typeof st === 'string' ? st : String((st && st.text) || ''); })).join('\n');
  var hasSubq = /\(a\)/i.test(hintTxt) && /\(b\)/i.test(hintTxt);
  var sp = renderSolSetupBoard(setupLines.join('\n'), hasSubq ? {subKeys: ['a','b','c','d','e','f']} : undefined);
  if(!sp.boardHtml) return {boardHtml: '', outlineHtml: renderOutline(list)};
  if(sp.rest && sp.rest.trim()){
    rest = [{stage: 'given', text: sp.rest.trim()}].concat(rest);
  }
  return {boardHtml: sp.boardHtml, outlineHtml: renderOutline(rest)};
}
var MCQ_CIRCLES = ['①', '②', '③', '④', '⑤'];
function parseMcqChoice(q){
  if(!q || typeof q.oxCorrect === 'boolean') return null;
  var ansFirst = String(q.answer || '').replace(/^\s*정답\s*:\s*/, '정답: ').split(/\r?\n/)[0] || '';
  var am = ansFirst.match(/(?:정답\s*:\s*|^\s*)([①②③④⑤])/);
  if(!am) return null;
  // 복수정답(예: 「정답: ②, ③」)은 단일 클릭 채점 시 오채점이 되므로 제외한다
  if((ansFirst.match(/[①②③④⑤]/g) || []).length !== 1 ||
     /[①②③④⑤]\s*[,·및와과]\s*\r?\n\s*[①②③④⑤]/.test(String(q.answer || ''))) return null;
  var correctIdx = MCQ_CIRCLES.indexOf(am[1]);
  if(correctIdx < 0) return null;
  var raw = String(glossedPrompt(q) || '');
  var lines = raw.split(/\r?\n/);
  var stemLines = [], opts = [], cur = null;
  for(var i = 0; i < lines.length; i++){
    var ln = lines[i];
    var om = ln.match(/^\s*([①②③④⑤])\s*(.*)$/);
    if(om){
      var idx = MCQ_CIRCLES.indexOf(om[1]);
      if(idx === opts.length){
        cur = {num: om[1], idx: idx, text: om[2]};
        opts.push(cur);
        continue;
      }
    }
    if(cur){
      if(ln.trim()) cur.text += '\n' + ln.trim();
    } else {
      stemLines.push(ln);
    }
  }
  if(opts.length < 3 || correctIdx >= opts.length) return null;
  return {stem: stemLines.join('\n').trim(), options: opts, correctIdx: correctIdx};
}
function problemCardHtml(q, num, idPrefix){
    var solBuilt = renderProblemSetupAndOutline(q.solutionOutline, q);
    var setupBoardHtml = solBuilt.boardHtml;
    var outline = solBuilt.outlineHtml;
    var qBoardHtml = (typeof renderStateTableHtml === 'function' && q.stateTable && Array.isArray(q.stateTable.rows) && q.stateTable.rows.length)
      ? renderStateTableHtml(q.stateTable, q.schematic)
      : ((typeof renderSchematicSvg === 'function' && q.schematic) ? '<div class="ps-board">' + renderSchematicSvg(q.schematic) + '</div>' : '');
    var qPrepList = Array.isArray(q.prepSteps) ? q.prepSteps : [];
    var qPrepHtml = qPrepList.length
      ? '<aside class="ps-prep"><div class="ps-prep-head">// 표 채우기 계산</div>' + qPrepList.map(function(s){
          return '<div class="tb-step">' + (typeof psStepHtml === 'function' ? psStepHtml(String(s)) : fmtText(String(s))) + '</div>';
        }).join('') + '</aside>'
      : '';
    var diagramHtml = renderDiagrams(q.diagrams, q);
    // `solutionDiagrams` 는 지문에 필요한 그림은 남기면서 답을 드러내는 작도·선도를 풀이 접기 안에 둔다.
    // 기존 figureMode: solution은 모든 그림을 풀이로 보내는 하위 호환 경로로 유지한다.
    var solutionDiagramHtml = renderDiagrams(q.solutionDiagrams, q);
    /* ★ `figureMode: "solution"` — 삽화를 **풀이 안**에 둔다 (2026-09-20 사용자 「열역학이나 응용열은 pv, ts,
       hs 뭐 이런 선도 그려가면서 파악하고 해야 하는 문제가 있지 않나 … 문제로 말고 풀이로」).
       지문 옆에 두면 상태점 배치가 답을 먼저 알려 준다 — 사이클 선도가 특히 그렇다. */
    var solutionFigure = diagramHtml && q.figureMode === 'solution';
    var figureBlock = (!diagramHtml || solutionFigure) ? '' : q.figureMode === 'given' ? diagramHtml
      : '<details class="q-fig-hint"><summary>삽화 힌트 – 모델링이 안 세워지면 펼치기</summary>' + diagramHtml + '</details>';
    var solutionFigureHtml = (solutionFigure ? '<div class="q-fig-solution">' + diagramHtml + '</div>' : '') +
      (solutionDiagramHtml ? '<div class="q-fig-solution">' + solutionDiagramHtml + '</div>' : '');
    var hasSolutionFigure = !!solutionFigureHtml;
    var mk = probMarks[q.id];
    // ★ OX형 문항(2026-09-05, 사용자 요청) — `oxCorrect` 가 있는 문항은 참/거짓 판정 그 자체가
    //   풀이라 "스스로 푼 다음 펼치기" 흐름이 안 맞는다. O/X 버튼을 누르는 순간이 곧 응답이므로
    //   버튼 클릭 = 채점 + 정답 펼치기를 한 동작으로 묶는다(일반 문제의 selfmark 와는 다른 결).
    var isOx = typeof q.oxCorrect === 'boolean';
    var mcq = isOx ? null : parseMcqChoice(q);
    var answerBlock;
    if(isOx){
      var oxPicked = oxPicks[q.id];   // true(O) | false(X) | undefined(안 누름)
      var oxJudged = typeof oxPicked === 'boolean';
      answerBlock = '<div class="exam-ox" style="margin-top:12px;">' + ['O', 'X'].map(function(lab, k){
        var val = (k === 0);
        return '<button type="button" class="exam-ox-btn' + (oxPicked === val ? ' picked' : '') + '"' +
          ' data-oxq="' + esc(q.id) + '" data-oxok="' + q.oxCorrect + '" data-oxv="' + val + '">' + lab + '</button>';
      }).join('') + (oxJudged ? '<button type="button" class="exam-ox-btn" data-oxq="' + esc(q.id) + '" data-clear="1">채점 취소</button>' : '') + '</div>' +
      (!oxJudged ? '' :
        '<div class="exam-verdict ' + (oxPicked === q.oxCorrect ? 'ok' : 'no') + '">' +
          (oxPicked === q.oxCorrect ? '정답입니다.' : '오답입니다.') +
        '</div>' +
        '<div class="q-ans-val' + reviewClass(q, 'answer') + '">' + renderAnswer(q.answer) + '</div>' +
        solutionFigureHtml +
        '<div class="q-outline-wrap' + reviewClass(q, 'solutionOutline') + '">' + outline + '</div>');
    } else if(mcq){
      var mcqPicked = mcqPicks[q.id];
      var mcqJudged = typeof mcqPicked === 'number';
      var mcqOk = mcqJudged && mcqPicked === mcq.correctIdx;
      var optsHtml = '<div class="mcq-opts">' + mcq.options.map(function(o){
        var cls = 'mcq-opt';
        if(mcqJudged){
          if(o.idx === mcq.correctIdx) cls += ' ok';
          else if(o.idx === mcqPicked) cls += ' no';
          if(o.idx === mcqPicked) cls += ' picked';
        }
        return '<button type="button" class="' + cls + '" data-mcqq="' + esc(q.id) + '" data-mcqi="' + o.idx + '" data-mcqok="' + mcq.correctIdx + '" aria-pressed="' + (mcqPicked === o.idx ? 'true' : 'false') + '">' +
          '<span class="mcq-num">' + o.num + '</span><span class="mcq-txt">' + fmtText(o.text) + '</span></button>';
      }).join('') + '</div>';
      var mcqExplain = '<div class="q-ans-bar">' +
          '<div class="sol-stage-head q-ans-badge">' + SOL_STAGE_NAME.answer + '</div>' +
          '<div class="q-ans-val' + reviewClass(q, 'answer') + '">' + renderAnswer(q.answer) + '</div>' +
        '</div>' +
        setupBoardHtml + qBoardHtml + solutionFigureHtml +
        '<div class="q-outline-wrap' + reviewClass(q, 'solutionOutline') + '">' + outline + '</div>';
      answerBlock = optsHtml + (mcqJudged
        ? '<button type="button" class="exam-ox-btn" data-mcqq="' + esc(q.id) + '" data-clear="1">채점 취소</button><div class="exam-verdict ' + (mcqOk ? 'ok' : 'no') + '">' + (mcqOk ? '정답입니다.' : '오답입니다 — 정답은 ' + MCQ_CIRCLES[mcq.correctIdx]) + '</div>' + mcqExplain
        : '<details class="q-answer"><summary>' + SOL_ANSWER_SUMMARY + '</summary>' + mcqExplain + '</details>');
    } else {
      answerBlock = '<details class="q-answer">' +
        '<summary>' + SOL_ANSWER_SUMMARY + '</summary>' +
        // 안 A 단일 베이지 풀이판: 상단 답 요약 바(.q-ans-bar) → .sol-setup-board(실제 given/표가 있을 때만) → ➜ 길잡이 + 1줄 1식 본문
        '<div class="q-ans-bar">' +
          '<div class="sol-stage-head q-ans-badge">' + SOL_STAGE_NAME.answer + '</div>' +
          '<div class="q-ans-val' + reviewClass(q, 'answer') + '">' + renderAnswer(q.answer) + '</div>' +
        '</div>' +
        setupBoardHtml +
        qBoardHtml +
        solutionFigureHtml +
        (qPrepHtml
          ? '<div class="ps-sol-grid">' + qPrepHtml + '<div class="q-outline-wrap ps-main-sol' + reviewClass(q, 'solutionOutline') + '"><div class="ps-main-head">본 풀이 (표 값 대입)</div>' + outline + '</div></div>'
          : '<div class="q-outline-wrap' + reviewClass(q, 'solutionOutline') + '">' + outline + '</div>') +
      '</details>' +
      selfmarkHtml('data-q', q.id, mk, idPrefix === 'q-' ? 'applied' : idPrefix === 'fp-' ? 'final' : 'theory');
    }
    // 출처(q.sourceRef)는 렌더하지 않는다 (2026-07-26) — derivCard의 srcHtml 주석과 같은 이유.
    var qDone = !!mk || typeof oxPicks[q.id] === 'boolean' || typeof mcqPicks[q.id] === 'number' || !!doneMarks['q:' + q.id];
    var isCp = typeof isCheckpointProblem === 'function' && isCheckpointProblem(q);
    return '<article class="qcard' + (isCp ? ' checkpoint-card' : '') + (hasSolutionFigure ? ' has-solution-figure' : '') + (qDone ? ' is-done' : '') + (isRedoMark(mk) ? ' mk-redo' : '') + reviewClass(q, 'new') + '" id="' + idPrefix + esc(q.id) + '" data-qid="' + esc(q.id) + '">' +
      (isCp ? checkpointBannerHtml(q) : '') +
      '<div class="q-meta">' +
        // 이론 탭 절 흐름(num 없음)에서는 Q 번호를 안 단다 — 교재 문제와 섞여 번호가 뜻을 잃는다(사용자 2026-11-21 「Q2 이런건 왜 계속 붙는것이며」)
        (num ? '<span class="lo-num serif" style="width:auto;">Q' + num + '</span>' : '') +
        // 난이도 묶음 배지(2026-12-04) — 변별(눈금 6~7 · 눈금 없으면 advanced) · 심화(눈금 8~10). 응용 탭이 안 선 장에서 이론 흐름에 설 때도 같은 배지.
        tierBadge(q) +
        (isOx ? '<span class="badge ox-kind">O, X 문제</span>' : '') +
        // 문제 카드도 다른 카드(예제 · 교재 문제)와 같은 완료 단추를 단다(2026-11-23 사용자 「중급 변별 얘네들은 왜 완료 체크가 없지」).
        //   자가 채점 · 정답 펼치기도 그대로 완료로 센다 — 그때는 단추가 켜진 채로 그린다.
        (qDone && !doneMarks['q:' + q.id] ? doneBtn('q', q.id).replace('class="done-btn"', 'class="done-btn on"').replace('aria-pressed="false">완료 체크', 'aria-pressed="true">완료') : doneBtn('q', q.id)) +
      '</div>' +
      '<div class="prompt' + reviewClass(q, 'prompt') + '">' + fmtText(subqLines(mcq ? mcq.stem : glossedPrompt(q))) + '</div>' +
      figureBlock +
      answerBlock +
    '</article>';
}
// 이론 탭 절 흐름의 문제 칸 — 응용 탭과 같은 카드(problemCardHtml)를 원래 번호로, 문항 `section` 의 절에 싣는다. 접지 않는다.
//   한 절 = 이론 → 유도 → 예제 → 문제(한글) → 교재 문제(영문) — 문제 칸은 그 절의 교재 문제 칸 바로 앞에 끼운다(사용자 2026-11-21
//   「교재 문제와 문제를 따로 격리하지말고 절 별로 배치해 합쳐서」, 「이 장 전체 교재 문제의 앞쪽에 영어문제를 배치하는 저의가 뭐야? 한글 영어 얘기했잖아」).
//   절을 못 대는 문항만 「이 장 전체」로 간다. 진도 자는 응용 탭과 같은 itemInRange. 섞기 · 틀린 것만 · 심화만은 응용 탭 도구라 여기는 원래 순서 전부다.
function renderChapterProblems(){
  var boxes = {};
  document.querySelectorAll('#theoryList .sec-flow[data-flow-sec]').forEach(function(b){ boxes[b.getAttribute('data-flow-sec')] = b; });
  var chBox = document.querySelector('#theoryList .sec-flow-chapter');
  if(chBox) boxes[''] = chBox;
  document.querySelectorAll('#theoryList .sec-flow-problems').forEach(function(o){ o.parentNode.removeChild(o); });
  var probs = (hiddenPages.indexOf('problems') >= 0 || CH.examMode) ? [] : (CH.problems || []);
  var groups = {};
  for(var i = 0; i < probs.length; i++){
    if(!probs[i] || !itemInRange(probs[i]) || !problemSetOn(probs[i]) || (!theoryFlowProblem(probs[i]) && !isCheckpointProblem(probs[i]))) continue;
    var sid = (probs[i].section && boxes[probs[i].section]) ? probs[i].section : '';
    if(!boxes[sid]) continue;
    (groups[sid] = groups[sid] || []).push(i);
  }
  var placed = [];
  // ★ 절 흐름의 문제는 한 칸 「문제」 — 칸 안 자리는 orderFlowByLang(첫 덩어리 한글), 우리 문제끼리는 언어 → 난이도 · 지문 길이 순
  //   (사용자 2026-11-21 「교재 문제와 문제를 섞어서 두라니까 · 한글로 가다가 영문으로 · 영어로 나와도 초반엔 좀 짤막해야 하는데
  //   긴거는 응용쪽으로」). 지문이 교재 문제와 겹치는 우리 문제(`dupOfTextbook` 이 그 장 교재풀이에 있는 번호)는 절 흐름에서 뺀다 —
  //   응용 탭에는 그대로 남는다(「거의 같은거같은데 왜 중복되는거같지」).
  var DIFF_RANK = {basic: 0, intermediate: 1, advanced: 2};
  // 교재 풀이가 실제로 표시된 경우에만 같은 내용의 자습 카드를 접는다.
  // 기존 q: 완료 키와 교재 풀이의 tb: 키는 서로 바꾸지 않는다.
  function ownProblemCard(i){
    var q = probs[i], html = problemCardHtml(q, null, 'tq-');
    if(tabTier(q) || !q.dupOfTextbook || !document.getElementById('ps-' + String(q.dupOfTextbook).trim())) return html;
    return '<details class="own-repeat"><summary>같은 문제 직접 풀기 · ' + esc(q.dupOfTextbook) + '</summary>' + html + '</details>';
  }
  Object.keys(groups).forEach(function(sid){
    groups[sid].sort(function(a, b){
      var ka = flowTextLang(probs[a].prompt) === 'en' ? 1 : 0, kb = flowTextLang(probs[b].prompt) === 'en' ? 1 : 0;
      if(ka !== kb) return ka - kb;
      var da = DIFF_RANK[probs[a].difficulty], db = DIFF_RANK[probs[b].difficulty];
      da = da === undefined ? 1 : da; db = db === undefined ? 1 : db;
      if(da !== db) return da - db;
      var la = String(probs[a].prompt || '').length, lb = String(probs[b].prompt || '').length;
      return la !== lb ? la - lb : a - b;
    });
  });
  document.querySelectorAll('#theoryList .theory-item.has-cp').forEach(function(el){ el.classList.remove('has-cp'); });
  Object.keys(boxes).forEach(function(sid){
    var box = boxes[sid], idxs = groups[sid] || [];
    var cpIdxs = idxs.filter(function(i){ return isCheckpointProblem(probs[i]); });
    var regIdxs = idxs.filter(function(i){ return !isCheckpointProblem(probs[i]); });
    if(regIdxs.length){
      if(!sid && !box.querySelector('.sec-flow-title')) box.insertAdjacentHTML('afterbegin', '<div class="sec-flow-title">이 장 전체</div>');
      var cards = regIdxs.map(ownProblemCard).join('');
      var tbPart = box.querySelector('.sec-flow-textbook');
      if(tbPart){
        var head = tbPart.querySelector('.sec-flow-head');
        if(head) head.textContent = '문제';
        ['ko', 'en'].forEach(function(lang){
          var sub = regIdxs.filter(function(i){ return (flowTextLang(probs[i].prompt) === 'en' ? 'en' : 'ko') === lang; });
          if(sub.length) tbPart.insertAdjacentHTML('beforeend', '<div class="sec-flow-problems sec-flow-own" data-lang="' + lang + '">' +
            sub.map(ownProblemCard).join('') + '</div>');
        });
      } else {
        box.insertAdjacentHTML('beforeend', '<div class="sec-flow-part sec-flow-problems"><div class="sec-flow-head">문제</div>' + cards + '</div>');
      }
      regIdxs.forEach(function(i){ placed.push(probs[i]); });
    }
    if(cpIdxs.length){
      if(!sid && !box.querySelector('.sec-flow-title')) box.insertAdjacentHTML('afterbegin', '<div class="sec-flow-title">이 장 전체</div>');
      box.insertAdjacentHTML('beforeend', '<div class="sec-flow-part sec-flow-problems sec-flow-checkpoints">' +
        cpIdxs.map(function(i){ return problemCardHtml(probs[i], null, 'tq-'); }).join('') + '</div>');
      cpIdxs.forEach(function(i){ placed.push(probs[i]); });
      var secEl = box.closest('.theory-item');
      if(secEl) secEl.classList.add('has-cp');
    }
    if(!regIdxs.length && !cpIdxs.length && !sid && !box.querySelector('.sec-flow-part')){
      box.innerHTML = '';
    }
    if(sid) box.hidden = !box.children.length;
  });
  document.querySelectorAll('#theoryList .sec-flow .sec-flow-textbook').forEach(orderFlowByLang);
  if(placed.length) wireProblemFigureSlots(placed, 'tq-');
  syncChapterFlow();
  syncRedoTool();
  syncCheckpointTools();
}
// 지문 언어 — 한글 글자 수가 영문 낱말(라틴 3자 이상) 수보다 많으면 한글. LaTeX 명령 이름(\frac 등)은 낱말로 안 센다.
//   못 보는 것: 한글 풀이말이 지문보다 긴 영문 카드 — 그래서 카드는 지문 칸만 잰다(cardLang).
function flowTextLang(s){
  s = String(s || '').replace(/\\[A-Za-z]+/g, '');
  var hg = new RegExp('[' + String.fromCharCode(0xAC00) + '-' + String.fromCharCode(0xD7A3) + ']', 'g');
  var h = (s.match(hg) || []).length, w = (s.match(/[A-Za-z]{3,}/g) || []).length;
  return h > w ? 'ko' : (w ? 'en' : 'ko');
}
function cardLang(card){
  var p = card.querySelector('.prompt, .tb-prompt, .ps-given');
  return flowTextLang(p ? p.textContent : card.textContent);
}
// 한 칸(교재 문제 + 문제) 안의 순서 — 한글 지문 묶음이 먼저, 영문 지문 묶음이 뒤(사용자 2026-11-22 「진짜 인스턴스로 보나
//   어케 문제 처음에 영어부터 시작하냐 · 처음에 지적했잖아 근데 왜 전체로 확대안해?」). 머리(.sec-flow-head · .tb-head)는 맨 위에 둔다.
//   한 덩어리 = 카드 하나 · 우리 문제 감싸개(data-lang) · 반복용 묶음(.tb-rest — 안 카드의 다수 언어). 같은 언어 안의 원래 순서는 지킨다.
//   ★ 「한글 먼저」는 첫 덩어리에만 건다(2026-11-27) — 옛 판은 영문 덩어리를 전부 칸 맨 끝으로 밀어, 짧은 영문 개념 · 빈칸 문항
//   (우리 문제 감싸개)이 긴 한글 교재 카드 뒤 · 떠올리기 바로 위에 0칸으로 붙었다(기공 ch16 16.7절 ch16-q28 ↔ cc-16-5-recall).
//   순서 = 머리 → 첫 한글 덩어리(우리 한글 문제, 없으면 첫 한글 교재 카드) → 남은 우리 문제(한글 → 영문) → 남은 교재 카드(한글 → 영문).
//   두 지적(「처음에 영어부터 시작하냐」 · 「교재 문제의 앞쪽에 영어문제」)은 둘 다 칸의 첫머리 얘기라 첫 덩어리 규칙으로 지킨다.
//   ★ 2026-12-01 다시 바꿈: 한글 덩어리 전부 → 영문 덩어리 전부(우리 문제 → 교재 카드 순은 언어 안에서만). 교재풀이 지문이 한글 문장이
//   되자 「첫 덩어리만 한글」 판이 영문 우리 문제를 한글 교재 카드 사이에 끼웠다(공수2 ch17 2절, 사용자 「한글 다 나오기 전에 영어
//   나오는거 맞아?」). 11-27 의 「영문이 떠올리기 위에 0칸으로 붙음」은 순서가 아니라 간격 문제라 순서로 막지 않는다.
function orderFlowByLang(part){
  var head = [], own = {ko: [], en: []}, tb = {ko: [], en: []};
  Array.prototype.forEach.call(part.children, function(c){
    if(c.classList.contains('sec-flow-head') || c.classList.contains('tb-head')){ head.push(c); return; }
    var lang = c.getAttribute('data-lang');
    if(lang){ own[lang === 'en' ? 'en' : 'ko'].push(c); return; }
    if(c.classList.contains('tb-rest')){
      var n = 0;
      c.querySelectorAll('.qcard').forEach(function(q){ n += cardLang(q) === 'en' ? 1 : -1; });
      lang = n > 0 ? 'en' : 'ko';
    }
    if(!lang) lang = c.classList.contains('qcard') ? cardLang(c) : 'ko';
    tb[lang === 'en' ? 'en' : 'ko'].push(c);
  });
  head.concat(own.ko, tb.ko, own.en, tb.en).forEach(function(c){ part.appendChild(c); });
}
// 한 문제의 채점 · 완료 표시를 두 칸(응용 탭 · 이론 탭 장 끝)에 함께 맞춘다 — 상태는 probMarks·oxPicks·doneMarks 한 벌.
function syncProblemState(qid){
  var m = probMarks[qid];
  var done = !!m || typeof oxPicks[qid] === 'boolean' || !!doneMarks['q:' + qid];
  var cards = [];
  document.querySelectorAll('.qcard[data-qid="' + qid.replace(/"/g, '\\"') + '"]').forEach(function(card){
    card.classList.toggle('is-done', done);
    cards.push(card);
  });
  syncMarkCards(cards, m);
}
// 빈칸 하나의 `figureSlot` 을 그 카드 안에서만 채운다 — 예제(#exampleCard)와 연습(#pracCard)이 같이 쓴다.
// 2026-10-07 응고 ch11 p08: 예제 카드 쪽 빈칸 함수에 이 배선이 없어 C·R 을 펼쳐도 그림의 ? 가 그대로였다.
// HTML 수식의 위/아래첨자를 SVG tspan으로 보존한다. 두 답 공개 경로가 함께 사용한다.
function setFigureSlotValue(slot, raw, open){
  while(slot.firstChild) slot.removeChild(slot.firstChild);
  if(!open){ slot.textContent = '?'; return; }
  var tmp = document.createElement('div');
  tmp.innerHTML = renderMath(raw);
  function append(node, parent){
    if(node.nodeType === 3){ parent.appendChild(document.createTextNode(node.nodeValue)); return; }
    if(node.nodeType !== 1) return;
    if(node.classList.contains('frac')){
      var num = node.querySelector('.frac-num'), den = node.querySelector('.frac-den');
      if(num && den){
        parent.appendChild(document.createTextNode('('));
        Array.prototype.forEach.call(num.childNodes, function(n){ append(n, parent); });
        parent.appendChild(document.createTextNode(')/('));
        Array.prototype.forEach.call(den.childNodes, function(n){ append(n, parent); });
        parent.appendChild(document.createTextNode(')'));
        return;
      }
    }
    var target = parent;
    if(node.tagName === 'SUP' || node.tagName === 'SUB'){
      target = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
      target.setAttribute('baseline-shift', node.tagName === 'SUP' ? 'super' : 'sub');
      target.setAttribute('font-size', '75%');
      parent.appendChild(target);
    }
    if(node.tagName === 'BR') parent.appendChild(document.createTextNode(' '));
    Array.prototype.forEach.call(node.childNodes, function(n){ append(n, target); });
  }
  Array.prototype.forEach.call(tmp.childNodes, function(n){ append(n, slot); });
}
function fillFigureSlot(card, blank, open){
  if(!card || !blank || !blank.figureSlot) return;
  card.querySelectorAll('[id="' + blank.figureSlot + '"]').forEach(function(slot){
    setFigureSlotValue(slot, blank.figureAnswer || blank.answer, open);
    slot.classList.toggle('filled-answer-slot', open);
  });
}
// 정답을 펼치면 삽화의 '?' 자리에 답을 채운다 (문풀 figureSlot과 같은 규약).
// 슬롯 조회는 카드 안으로 한정 — 같은 문서에 문풀 삽화도 떠 있어 id 충돌 시 엉뚱한 곳이 바뀐다.
function wireProblemFigureSlots(shown, idPrefix){
  shown.forEach(function(q){
    var slots = q.figureSlots || [];
    if(!slots.length) return;
    var card = document.getElementById((idPrefix || 'q-') + q.id);
    if(!card) return;
    var det = card.querySelector('.q-answer');
    if(!det) return;
    function sync(){
      slots.forEach(function(s){
        var el = card.querySelector('[id="' + s.slot + '"]');
        if(!el) return;
        setFigureSlotValue(el, s.value, det.open);
        el.classList.toggle('filled-answer-slot', det.open);
      });
      if(det.open) revealConditionsIn(card);                                   // W-36
    }
    det.addEventListener('toggle', function(){
      // 답이 채워지는 걸 보려면 삽화 힌트가 펼쳐져 있어야 한다
      if(det.open){
        var hint = card.querySelector('.q-fig-hint');
        if(hint) hint.open = true;
      }
      sync();
    });
    sync();
  });
}
// 응용 탭과 이론 탭 장 끝 문제 칸이 같은 처리기를 쓴다 — 상태 한 벌, 그리기는 두 곳(renderProblems · renderChapterProblems).
function onProblemCardClick(e){
  var qb = e.target.closest('.qcard [data-mcqq]');
  if(qb){
    var mqid = qb.getAttribute('data-mcqq');
    var mi = parseInt(qb.getAttribute('data-mcqi'), 10);
    var mok = parseInt(qb.getAttribute('data-mcqok'), 10);
    var mCard = qb.closest('.qcard');
    var mBeforeTop = mCard ? mCard.getBoundingClientRect().top : null;
    if(qb.getAttribute('data-clear')){
      delete mcqPicks[mqid];
      delete probMarks[mqid];
    } else {
      mcqPicks[mqid] = mi;
      probMarks[mqid] = (mi === mok) ? 'o' : 'x';
    }
    stampMark('q:' + mqid, !!probMarks[mqid]);
    saveChapterLearning();
    var mCardId = mCard ? mCard.id : 'q-' + mqid;
    renderProblems();
    renderChapterProblems();
    renderFinalPrep();
    var mreanchor = function(){
      var card = document.getElementById(mCardId);
      if(!card || mBeforeTop === null) return;
      var diff = card.getBoundingClientRect().top - mBeforeTop;
      if(Math.abs(diff) > 0.5) window.scrollBy(0, diff);
    };
    mreanchor();
    setTimeout(mreanchor, 0);
    return;
  }
  var ob = e.target.closest('.qcard [data-oxq]');
  if(ob){
    var oxq = ob.getAttribute('data-oxq');
    var oxv = (ob.getAttribute('data-oxv') === 'true');
    // ★ 절대 픽셀(scrollY) 복원은 재렌더로 카드 높이가 바뀌면 틀린다 — 답이 펼쳐지며
    //   그 카드 자체가 길어지는 것은 물론, 리뷰 표시 접힘(reviewScheduleNoteFold)이
    //   한 틱 뒤에 다른 곳의 높이를 또 바꾼다. 그래서 **카드의 화면 위치**를 기준으로
    //   삼아, 같은 카드가 다시 그 자리에 오도록 두 번(즉시 + 한 틱 뒤) 맞춘다.
    //   `requestAnimationFrame`은 안 쓴다 — 위 queueXScroll 주석과 같은 이유로 백그라운드
    //   탭에서는 아예 안 불려 보정이 영영 안 걸린다.
    var oxCard = ob.closest('.qcard');
    var beforeTop = oxCard ? oxCard.getBoundingClientRect().top : null;
    if(ob.getAttribute('data-clear')){
      delete oxPicks[oxq];
      delete probMarks[oxq];
    } else {
      oxPicks[oxq] = oxv;
      probMarks[oxq] = oxv === (ob.getAttribute('data-oxok') === 'true') ? 'o' : 'x';
    }
    stampMark('q:' + oxq, !!probMarks[oxq]);
    saveChapterLearning();
    var oxCardId = oxCard ? oxCard.id : 'q-' + oxq;
    renderProblems();
    renderChapterProblems();
    renderFinalPrep();
    var reanchor = function(){
      var card = document.getElementById(oxCardId);
      if(!card || beforeTop === null) return;
      var diff = card.getBoundingClientRect().top - beforeTop;
      if(Math.abs(diff) > 0.5) window.scrollBy(0, diff);
    };
    reanchor();
    setTimeout(reanchor, 0);
    return;
  }
  var mb = e.target.closest('.qcard .mark-btn');
  if(!mb) return;
  var tbid = mb.getAttribute('data-tb');
  if(tbid){
    tbMarks[tbid] = mb.getAttribute('data-clear') ? undefined : mb.getAttribute('data-m');
    stampMark('tb:' + tbid, !!tbMarks[tbid]);
    saveChapterLearning();
    syncTextbookMark(tbid);
    return;
  }
  var qid = mb.getAttribute('data-q'), m = mb.getAttribute('data-m');
  probMarks[qid] = mb.getAttribute('data-clear') ? undefined : m;
  stampMark('q:' + qid, !!probMarks[qid]);
  saveChapterLearning();
  // 카드 재렌더 없이 상태만 갱신 — 정답 펼침이 닫히지 않게 한다. 두 칸의 같은 문제를 함께 맞춘다.
  syncProblemState(qid);
}
document.getElementById('probList').addEventListener('click', onProblemCardClick);
document.getElementById('theoryList').addEventListener('click', onProblemCardClick);
// ★ 기말 대비 (2026-11-24 사용자 「이것들과 비슷하게 모은게 기말 대비용으로 · 좀 고득점 대비용으로」 → 「일단 제안대로 해」).
//   빌드가 기말 모의고사 장에 `finalPrep` = 제목 괄호 범위 장들의 눈금 6~8 문항(`fromChapter` 붙임)을 싣는다(render.final_prep_for_chapter).
//   이 장 이론 탭 끝 #finalPrepBox 에 장을 가로질러 섞어 보인다. 선언이 없으면(눈금을 아직 안 단 과목) 칸이 안 선다.
//   섞기는 고정 씨앗 + 「다시 섞기」 — 매번 바뀌면 「Q3 다시」를 못 찾고 풀던 자리를 잃는다. 씨앗은 장 저장소에 남는다.
var finalPrepSeed = 1;
try { finalPrepSeed = parseInt(localStorage.getItem(chapterStoragePrefix + ':finalPrepSeed'), 10) || 1; } catch(ignore) {}
function finalPrepProblems(){
  var fp = CH.finalPrep;   // 선택 필드
  return (fp && Array.isArray(fp.problems)) ? fp.problems.filter(Boolean) : [];
}
// 씨앗 하나로 정해지는 섞기(mulberry32 + Fisher–Yates) — 같은 씨앗이면 언제 열어도 같은 순서다.
function seededOrder(n, seed){
  var t = seed >>> 0, a = [];
  function rnd(){ t = (t + 0x6D2B79F5) >>> 0; var r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }
  for(var i = 0; i < n; i++) a.push(i);
  for(var j = n - 1; j > 0; j--){ var k = Math.floor(rnd() * (j + 1)); var x = a[j]; a[j] = a[k]; a[k] = x; }
  return a;
}
function renderFinalPrep(){
  var box = document.getElementById('finalPrepBox');
  if(!box) return;
  var probs = finalPrepProblems();
  box.hidden = !probs.length;
  if(!probs.length) return;
  var order = seededOrder(probs.length, finalPrepSeed);
  document.getElementById('finalPrepMeta').textContent = probs.length + '문항 · ' + ((CH.finalPrep || {}).range || '');
  document.getElementById('finalPrepList').innerHTML = order.map(function(i, k){
    var q = probs[i];
    return '<div class="fp-src">' + esc(String(q.fromChapter)) + '장 · 눈금 ' + esc(String(q.level)) + '</div>' + problemCardHtml(q, k + 1, 'fp-');
  }).join('');
  wireProblemFigureSlots(order.map(function(i){ return probs[i]; }), 'fp-');
}
if(document.getElementById('finalPrepBox')){
  document.getElementById('finalPrepBox').addEventListener('click', onProblemCardClick);
  document.getElementById('finalPrepShuffle').addEventListener('click', function(){
    finalPrepSeed = (finalPrepSeed % 2147483646) + 1;
    try { localStorage.setItem(chapterStoragePrefix + ':finalPrepSeed', String(finalPrepSeed)); } catch(ignore) {}
    renderFinalPrep();
  });
  try { renderFinalPrep(); } catch(err){ console.error('[viewer] 기말 대비 칸 실패', err); }
}
document.getElementById('shuffleBtn').addEventListener('click', function(){
  shuffleOn = !shuffleOn;
  probOrder = shuffleOn ? fisherYates((CH.problems || []).length) : null;  // 켤 때마다 새로 섞는다
  updateViewerSettings({shuffleProblems:shuffleOn});
  saveChapterLearning();
  syncProbTools();
  renderProblems();
});
document.getElementById('wrongOnlyBtn').addEventListener('click', function(){
  wrongOnly = !wrongOnly;
  updateViewerSettings({wrongOnlyProblems:wrongOnly});
  syncProbTools();
  renderProblems();
});
['cpOnlyBtn', 'theoryCpOnlyBtn'].forEach(function(id){
  var el = document.getElementById(id);
  if(el) el.addEventListener('click', function(){ setCheckpointOnly(!checkpointOnly); });
});

// ---- init ----
// 저장값을 먼저 읽어 카드 번호까지 되돌린 다음 렌더한다.
// (렌더를 먼저 하면 문풀이 항상 1/N 로 그려져 새로고침 때 첫 문제로 튄다)
var savedReaderPosition = null;
// 브라우저 자체 스크롤 복원과 우리 복원이 경합하면 초기 화면으로 튈 수 있다 → 우리가 주도권을 갖는다.
try { if('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch(ignore) {}
try { savedReaderPosition = JSON.parse(localStorage.getItem(chapterStoragePrefix + ':scroll') || 'null'); } catch(ignore) {}
if(savedReaderPosition){
  if(Number.isInteger(savedReaderPosition.prac) && savedReaderPosition.prac >= 0 && savedReaderPosition.prac < pracDeck().length){
    pracIndex = savedReaderPosition.prac;
  }
  // 옛 저장값의 `deriv`·`example`(카드 번호)는 읽지 않는다 — 두 덱이 이론 절 흐름으로 펼쳐졌다(2026-11-20).
  //   그 탭에 머물던 저장 위치(`page`)는 showPage 가 이론으로 돌린다.
}
// 진도 자 첫 적용 — 읽던 위치를 복원한 **뒤**라 카드 번호는 건드리지 않는다(2026-09-18).
applyProgress(false);
// 홈의 「이어 보기」 — 이 장을 연 것만으로 마지막 장이 된다.
saveSubjectProgress();
// ★ 초기화 단계는 서로를 죽이지 않는다 (2026-07-26 신설).
// 이 블록은 showPage()보다 먼저 돈다. 그래서 여기서 예외가 하나라도 나면 나머지 초기화가
// 통째로 끊기고 **탭이 하나도 안 켜져 화면이 빈다** — 사용자가 ch04와 공학수학 신규 챕터에서
// 겪은 증상이 정확히 이것이다. 원인(빈 컬렉션)은 위 가드로 고쳤지만, '한 렌더러의 예외가
// 페이지 전체를 날린다'는 구조 자체가 결함이므로 그 구조를 여기서 끊는다.
// 예외를 삼키지 않고 console.error로 크게 남긴다 — 조용한 실패로 만들지 않는다.
// ---- 가로 스크롤 여지 동기화 ----
// 열린 날 2026-08-04 (사용자: *"2장 유도 7번인데 스크롤 뜨는건 에바같은데"*).
// `overflow-x:auto` 를 늘 걸어 두면 **스크롤바를 항상 보이게 설정한 환경**에서
// 넘치지 않는 상자에도 빈 막대가 그려진다. 그렇다고 `hidden` 으로 못박으면
// 진짜 넘치는 식이 **잘려서 읽을 수 없게** 된다 — 내 화면에서 안 넘친다고 자르면
// 글꼴·확대율이 다른 쪽에서 잘린다. 그래서 **읽는 사람의 브라우저에서 직접 재고**
// 넘칠 때만 스크롤 컨텍스트를 준다. (`scrollWidth` 는 `overflow:hidden` 에서도 참값이다.)
var XSCROLL_SEL = '.fmath,.fmath-col,.steq,.steq-chain,.imath:has(.eqline)';
// 표(본문 파이프 표 · 비교 지도)도 같은 방식 — 줄바꿈을 다 허용하고도 넘칠 때만 `.has-xscroll`. 식 접기(breakBeforeEquals)는 표에 걸지 않으므로 XSCROLL_SEL 과 따로 둔다.
var TBLSCROLL_SEL = '.tbl,.cmpw';
// ★ **글꼴이 바뀌면 폭이 바뀐다.** 첫 측정만으로는 안 된다 — 웹폰트가 적용되기 전에 재면
//   좁게 나와 `.has-xscroll` 이 안 붙고, 그 뒤로는 DOM 변경이 없어 영영 다시 재지 않는다
//   (실측: 유도 1번이 17px 넘치는데 막대가 안 생겼다). 그래서 요소마다 ResizeObserver 를 건다.
var xscrollRO = window.ResizeObserver ? new ResizeObserver(function(){ queueXScroll(); }) : null;
// 떠 있는 그림(혼자인 옆 그림 · 글 짝 그림)의 곁을 잰다. 문턱 0.6 은 고른 값 — 그림 높이의 60% 를 글이 못 채우면 빈 칸으로 읽힌다(유체 ch06, 기공 ch19 화면).
//   ⑴ 곁 글 칸이 LECFIG_LINE_MIN 밑이면 띄우지 않는다(글 기둥) ⑵ 덮임이 문턱 밑이면 다음 머리말을 곁으로 흘린다(lead-noclear)
//   ⑶ 그래도 곁에 글이 한 줄도 없으면 가운데로 거둔다(lecfig-unfloat). 덮임이 0 보다 크면 띄운 채 둔다 — 소제목 산문이 짧아도 그 곁이
//   그림 자리다(2026-11-27 사용자 그림 19.5 「위쪽의 산문 설명을 좌측으로」). 매번 표지를 걷고 처음부터 다시 잰다 — 창 폭 · 글꼴이 바뀌어도 낡은 판정이 안 남는다.
// 못 보는 것: 곁으로 흘러든 다음 머리말의 글이 그림과 주제가 다른지.
var LECFIG_COVER_MIN = 0.6;
function lecfigVerdict(free, h, cover, opened){
  if(free < LECFIG_LINE_MIN) return 'unfloat';
  if(cover >= h * LECFIG_COVER_MIN) return 'keep';
  if(!opened) return 'open';
  return cover < 1 ? 'unfloat' : 'keep';
}
// 그림 곁(그림 위아래 사이)에 놓인 흐름 글의 세로 길이 합과, 흐름을 끊은 요소(clear · float · 다음 글 짝)를 돌려준다.
//   글 짝 그림이면 짝 글 칸의 자식부터, 그다음 짝 뒤 형제를 본다.
function lecfigCover(fig){
  var r = fig.getBoundingClientRect(), cover = 0, list = [];
  var pair = fig.parentElement && fig.parentElement.classList.contains('fig-text-pair') ? fig.parentElement : null;
  for(var e = fig.nextElementSibling; e; e = e.nextElementSibling){
    if(e.classList.contains('fig-text-side')) list = list.concat(Array.prototype.slice.call(e.children)); else list.push(e);
  }
  if(pair) for(var e2 = pair.nextElementSibling; e2; e2 = e2.nextElementSibling) list.push(e2);
  for(var i = 0; i < list.length; i++){
    var n = list[i], cs = getComputedStyle(n);
    if(cs.display === 'none') continue;
    if(cs.display === 'contents' || cs.clear !== 'none' || cs.float !== 'none') return {cover: cover, stop: n};
    var nr = n.getBoundingClientRect();
    if(nr.top >= r.bottom) break;
    cover += Math.max(0, Math.min(r.bottom, nr.bottom) - Math.max(r.top, nr.top));
  }
  return {cover: cover, stop: null};
}
// 이어 붙은 넓은 그림 둘이 본문 칸(LECFIG_COL + 18)에 나란히 들면 한 줄로 — 홀로 선 넓은 그림 둘이 위아래로 쌓여 오른쪽이 비던 것
//   (2026-12-04 기공 ch24 진입 · 방출 그림, 사용자 「얘는 왜 삽화 위아래 배치지 좌우로 해도 다 들어올텐데」). 「볼 곳」 옆 칸 꼴 · 글 짝은 뺀다.
function pairWideLecFigs(){
  var figs = document.querySelectorAll('.theory-c > .lecfig-wide:not(.lecfig-pts-row):not(.lecfig-pair)');
  for(var i = 0; i < figs.length; i++){
    var a = figs[i], b = a.nextElementSibling;
    if(!a.parentElement || !b || !b.matches('.lecfig-wide:not(.lecfig-pts-row):not(.lecfig-pair)')) continue;
    var wa = parseFloat(a.style.width) || 0, wb = parseFloat(b.style.width) || 0;
    if(!wa || !wb) continue;
    // 넘치면 둘을 같은 비율로 줄이되 가장 작은 글자 11px 폭(data-min-w, import_lecture_figures minWidth) 밑으로는 안 줄인다 — 그 값이 없는 그림은 줄이지 않는다
    var k = Math.min(1, (LECFIG_COL + 18 - 20) / (wa + wb));
    var ma = parseFloat(a.dataset.minW) || (k < 1 ? Infinity : 0), mb = parseFloat(b.dataset.minW) || (k < 1 ? Infinity : 0);
    if(wa * k < ma || wb * k < mb) continue;
    var row = document.createElement('div');
    row.className = 'lecfig-row';
    a.parentElement.insertBefore(row, a);
    row.appendChild(a); row.appendChild(b);
    if(k < 1){ a.style.width = Math.floor(wa * k) + 'px'; b.style.width = Math.floor(wb * k) + 'px'; }
  }
}
// 컴팩트 자체 삽화(.diagram-box:not(.wg))가 옆 그림 곁 여유 폭(free)에 1:1 축소 없이 들어오는지 재어 필요한 상자 폭(px)을 돌려준다.
//   못 들어오면 0 — 1:1 폭을 깨뜨리며 억지로 밀어 넣지 않는다(2026-12-07 SYS-20261207-COMPACT-FIG-BESIDE-SIDE).
function compactBesideWidth(el, free){
  if(!el || !el.matches || !el.matches('.diagram-box:not(.wg)')) return 0;
  var fw = parseFloat(el.style.getPropertyValue('--fig-w')) || 0;
  if(!(fw > 0)){
    var svg = el.querySelector(':scope > svg');
    var vb = svg && svg.getAttribute('viewBox');
    if(vb){ var ps = vb.trim().split(/[\s,]+/); if(ps.length >= 4) fw = parseFloat(ps[2]) || 0; }
  }
  if(!(fw > 0)) return 0;
  var cs = getComputedStyle(el);
  var pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0)
          + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
  var need = fw + pad;
  return need <= free + 0.5 ? Math.min(free, need) : 0;
}
function arrangeLecFigs(){
  pairWideLecFigs();
  var figs = document.querySelectorAll('.theory-c > .lecfig-side');
  for(var i = 0; i < figs.length; i++){
    var f = figs[i], next = f.nextElementSibling;
    if(!f.parentElement || !next || !next.classList.contains('lecfig-side')) continue;
    var row = document.createElement('div');
    row.className = 'lecfig-row';
    f.parentElement.insertBefore(row, f);
    while(f && f.classList.contains('lecfig-side')){
      var after = f.nextElementSibling;
      row.appendChild(f);
      f = after;
    }
  }
  document.querySelectorAll('.theory-c .lead-noclear').forEach(function(l){ l.classList.remove('lead-noclear'); });
  document.querySelectorAll('.theory-c .diagram-noclear').forEach(function(d){
    d.classList.remove('diagram-noclear');
    d.style.removeProperty('--beside-w');
  });
  document.querySelectorAll('.theory-c .lecfig-unfloat').forEach(function(u){
    u.classList.remove('lecfig-unfloat');
    if(u.dataset.sideW) u.style.width = u.dataset.sideW + 'px';
  });
  var lone = document.querySelectorAll('.theory-c > .lecfig-side, .theory-c .fig-text-pair > .lecfig-pair');
  for(var j = 0; j < lone.length; j++){
    var fig = lone[j], h = fig.offsetHeight;
    if(xscrollRO && !fig.dataset.xro){ fig.dataset.xro = '1'; xscrollRO.observe(fig); }
    if(!h || getComputedStyle(fig).float !== 'right') continue;
    var pair = fig.classList.contains('lecfig-pair') ? fig.parentElement : null;
    var col = fig.closest('.theory-c').getBoundingClientRect();
    var free = fig.getBoundingClientRect().left - (parseFloat(getComputedStyle(fig).marginLeft) || 0) - col.left;
    var m = lecfigCover(fig), opened = [];
    var canLead = function(st){ return !!(st && st.matches && st.matches('p.lead-label')); };
    var canDiag = function(st){ return compactBesideWidth(st, free); };
    var v = lecfigVerdict(free, h, m.cover, !(canLead(m.stop) || canDiag(m.stop) > 0));
    // 흐름을 멈춘 요소가 소제목(p.lead-label) 또는 1:1 폭이 들어오는 컴팩트 .diagram-box:not(.wg) 이면 좌측 빈칸으로 흘린다.
    for(var step = 0; step < 4 && m.stop; step++){
      var needW = canDiag(m.stop);
      if(v === 'open' && canLead(m.stop)){
        var label = m.stop;
        label.classList.add('lead-noclear');
        opened.push({el: label, cls: 'lead-noclear'});
      }else if(needW > 0 && (v === 'open' || m.cover < h - 40)){
        m.stop.classList.add('diagram-noclear');
        m.stop.style.setProperty('--beside-w', Math.floor(needW) + 'px');
        opened.push({el: m.stop, cls: 'diagram-noclear'});
      }else{
        break;
      }
      m = lecfigCover(fig);
      v = lecfigVerdict(free, h, m.cover, !(canLead(m.stop) || canDiag(m.stop) > 0));
    }
    if(v === 'unfloat'){
      opened.forEach(function(o){
        o.el.classList.remove(o.cls);
        if(o.cls === 'diagram-noclear') o.el.style.removeProperty('--beside-w');
      });
      (pair || fig).classList.add('lecfig-unfloat');
      // 가운데로 거두면 곁 글 칸을 남길 까닭이 없다 — 줄이기 전 폭으로(글자가 다시 커진다)
      if(fig.dataset.wideW) fig.style.width = fig.dataset.wideW + 'px';
    }
  }
}
// V2: 넘치는 식 · 표 상자는 막대 대신 글자를 0.05em 씩 0.7em 까지 줄여 맞춘다(행렬 줄 .mxline 포함 — 옛 렌더 길이라도 em 이라 같이 준다).
//   문턱 0.7 = 첨자가 읽히는 하한(첨자 0.7 배 × 0.7 ≈ 본문의 절반). 그래도 넘치면 막대가 남고 자 audit_zip_browser tblscroll 이 잡는다.
//   정수 걸음(k/20) — 소수 걸음은 0.7 을 0.70000001 로 비껴 마지막 한 칸을 건너뛰었다(2026-11-26 실측 0.75em 에서 멈춤).
function v2Fit(el){
  if(!document.documentElement.classList.contains('v2')) return;
  // 같은 폭이면 다시 재지 않는다 — 글자를 줄이면 높이가 바뀌어 ResizeObserver 가 또 부르고, 매번 풀었다 줄이면 끝없이 돈다.
  var w = String(el.clientWidth);
  if(el.dataset.v2w === w) return;
  el.dataset.v2w = w;
  if(el.dataset.v2fit){ el.style.fontSize = ''; }
  for(var k = 19; k >= 14 && el.clientWidth > 0 && el.scrollWidth - el.clientWidth > 1; k--){ el.style.fontSize = (k / 20) + 'em'; el.dataset.v2fit = '1'; }
  if(el.clientWidth > 0 && el.scrollWidth - el.clientWidth > 1 && v2Flatten(el)){
    el.style.fontSize = '';
    for(var k3 = 19; k3 >= 14 && el.scrollWidth - el.clientWidth > 1; k3--){ el.style.fontSize = (k3 / 20) + 'em'; }
  }
  // 표는 마지막에 카드로 쌓는다 — 칸마다 머리글(data-label)을 달고 글자 크기는 되돌린다. 한 번 쌓으면 안 푼다.
  if(el.tagName === 'TABLE' && !el.classList.contains('tbl-stack') && el.clientWidth > 0 && el.scrollWidth - el.clientWidth > 1){
    var heads = Array.prototype.map.call(el.querySelectorAll('thead th'), function(h){ return h.textContent.trim(); });
    el.querySelectorAll('tbody tr').forEach(function(tr){
      Array.prototype.forEach.call(tr.children, function(td, i){ if(heads[i]) td.setAttribute('data-label', heads[i]); });
    });
    el.classList.add('tbl-stack');
    el.style.fontSize = '';
    for(var k5 = 19; k5 >= 14 && el.scrollWidth - el.clientWidth > 1; k5--){ el.style.fontSize = (k5 / 20) + 'em'; }
  }
}
// V2: 디스플레이 식 상자 안 KaTeX 덩이가 이항 기호에서 꺾여 마지막 줄에 항 하나만 떨어지면(고아 줄) 글자를 0.05em 씩 0.8em 까지
//   줄여 한 줄로 되돌린다(2026-11-23 유체 ch06 사용자 「ΣF_x = β_out ṁ_out V_x,out − β_in ṁ_in V_x,in 둘째 줄에 − β_in … 만 떨어진다 ·
//   분명히 지적했는데 또 누락」 — FLU6-SUMF-ORPHAN-BREAK). 넘침이 아니라 꺾임이라 v2Fit(scrollWidth 판정)이 못 봤다.
//   재는 것: .katex-html 의 .base 조각 왼쪽 끝이 앞 조각 오른쪽보다 왼쪽이면 새 줄, 마지막 줄 폭 / 첫 줄 폭 < 0.4 면 고아.
//   문턱 0.4 · 0.8em 은 고른 값 — 0.8 밑은 첨자가 본문의 절반 남짓이라 읽기 어렵고, 그래도 꺾이면 원래 크기로 되돌려 접힌 채 둔다
//   (긴 식은 접히는 것이 맞다). 2026-12-03 빌드 유체 8장 · 900px 실측: 꺾인 식 7 · 고아 3 / 식 덩이 2093.
//   못 보는 것: 등호 사슬(eqchain-fit — fitEqChain 몫) · 글줄 안 식(.imath).
function katexOrphanLine(el){
  var ks = el.querySelectorAll('.katex-html');
  for(var i = 0; i < ks.length; i++){
    var lines = [[]], prevR = -1e9;
    Array.prototype.forEach.call(ks[i].querySelectorAll(':scope > .base'), function(b){
      var r = b.getBoundingClientRect();
      if(!r.width) return;
      if(r.left < prevR - 2) lines.push([]);
      lines[lines.length - 1].push(r);
      prevR = r.right;
    });
    if(lines.length < 2) continue;
    var w = function(L){ return Math.max.apply(null, L.map(function(r){ return r.right; })) - Math.min.apply(null, L.map(function(r){ return r.left; })); };
    if(w(lines[lines.length - 1]) < 0.4 * w(lines[0])) return true;
  }
  return false;
}
function v2FitOrphan(el){
  if(!document.documentElement.classList.contains('v2') || !el.clientWidth) return;
  var w = String(el.clientWidth);
  if(el.dataset.orphanw === w) return;
  el.dataset.orphanw = w;
  // 폭이 바뀌면 지난번에 줄인 크기를 풀고 다시 잰다 — 풀어서 넘치면 v2Fit 에 다시 맡긴다(같은 폭 표지를 지워야 다시 잰다).
  if(el.dataset.orphanfit){
    delete el.dataset.orphanfit;
    el.style.fontSize = '';
    if(el.scrollWidth - el.clientWidth > 1){ delete el.dataset.v2w; v2Fit(el); }
  }
  if(el.style.fontSize || !katexOrphanLine(el)) return;   // v2Fit 이 넘침으로 이미 줄였으면 손대지 않는다
  for(var k = 19; k >= 16; k--){
    el.style.fontSize = (k / 20) + 'em';
    if(!katexOrphanLine(el)){ el.dataset.orphanfit = '1'; return; }
  }
  el.style.fontSize = '';
}
// 삽화 안 그룹을 데이터 id 로 찾는다 — 같은 id 가 문서에 둘 이상이면 scopeSvgIds 가 뒤 것을 「id__sN」 으로 바꿔 쓰므로 그 꼴도 받는다.
//   (2026-12-03 실측: 열역학 ch07 슬라이드 유도 카드가 이론 탭에 여럿 모여 g-note-1 · g-axes 같은 그룹 id 가 겹치자 둘째 덱부터
//   「[슬라이드] 삽화에서 그룹을 못 찾았다」 40건 — 단계마다 그림이 안 바뀌었다. SYS-20261120-DUP-FIG-ID.)
//   「__s」 바로 앞까지 같아야 하므로 g-note-1 이 g-note-10__s3 을 잡지 않는다. 못 보는 것: root 밖(다른 삽화)의 같은 id — 일부러 안 본다.
function svgGroupById(root, gid){
  if(!root) return null;
  var q = String(gid).replace(/"/g, '\\"');
  return root.querySelector('[id="' + q + '"]') || root.querySelector('[id^="' + q + '__s"]');
}
function syncXScroll(){
// ★ 긴 식을 **등호 앞에서만** 접는다 (신설 2026-08-12).
//   실측(ch05, 폭 640px): `.fmath` 3개가 전부 접히는데 **공백이면 어디서나** 접혀
//   `+ gz)` 같은 조각으로 잘렸다. 식의 구조가 줄바꿈에 지워지는 셈이다.
//   방법: 텍스트 노드의 공백을 전부 NBSP 로 묶고 **관계기호 앞의 공백만 되살린다.**
//   그러면 줄바꿈 기회가 등호 앞에만 남는다 — CSS 에는 '어디서 접을지' 속성이 없다.
//   ★ 관계기호가 **자기 텍스트 노드**로 떨어져 있을 수 있다(renderMath 가 span 을 끼운다).
//     그래서 노드 경계도 함께 본다 — 앞 노드의 끝 NBSP 를 되살린다.
//   ★ NBSP 를 **소스에 직접 붙여 넣지 않는다.** 보통 공백과 눈으로 구별이 안 돼서
//     아무 일도 안 하는 코드가 되기 쉽다(이 함수의 첫 판본이 실제로 그랬다).
//     그래서 `String.fromCharCode(160)` 으로 만든다 — 소스가 전부 ASCII 라 오독되지 않는다.
//   ★ **쉼표 뒤 공백도 끊는 자리다** (2026-09-25, 응고 ch11 APPSOLIDS11-HSCROLL 재발 — 사용자 *"분명 저번에
//     지적했는데 스크롤 생긴다니까 가로가?"*). `σx1 = …, \quad τx1y1 = …` 처럼 식 둘을 쉼표로 이은 줄은 등호 앞만
//     끊어서는 `… sin 2θ, τx1y1` 이 한 덩어리(실측 282px)로 남아 폰 폭 카드(241px)를 넘겼다. 쉼표는 식과 식,
//     항과 항의 경계라 거기서 접혀도 구조가 안 지워진다 — 첨자 안 `σ_{1,2}` 는 쉼표 뒤에 공백이 없어 안 걸린다.
//     데이터 쪽 자는 빌드 C75 `formula_line_wide`(같은 끊는 자리를 가정해 남는 조각 폭을 잰다).
var EQ_REL = /[=<>≤≥≈≅]/;
var EQ_NBSP = String.fromCharCode(160);
function breakBeforeEquals(root){
  var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  var nodes = [], n;
  while((n = w.nextNode())) nodes.push(n);
  var relAfter = new RegExp(EQ_NBSP + '(?=[=<>≤≥≈≅])', 'g');
  var commaAfter = new RegExp(',' + EQ_NBSP, 'g');
  // 이항 +·− 앞 공백(양옆이 공백인 연산자)도 끊는 자리 — 긴 전개식을 항마다 세로로 쌓지 않고 한 줄로 쓰게(2026-09-26 응고 ch11)
  var opAfter = new RegExp(EQ_NBSP + '(?=[+\\-−]' + EQ_NBSP + ')', 'g');
  for(var i = 0; i < nodes.length; i++){
    var v = nodes[i].nodeValue;
    if(v.indexOf(' ') < 0) continue;
    v = v.split(' ').join(EQ_NBSP);
    v = v.replace(relAfter, ' ');
    v = v.replace(opAfter, ' ');
    v = v.replace(commaAfter, ', ');
    nodes[i].nodeValue = v;
  }
  for(var j = 0; j + 1 < nodes.length; j++){
    var next = nodes[j + 1].nodeValue;
    if(EQ_REL.test(next.charAt(0)) && nodes[j].nodeValue.slice(-1) === EQ_NBSP){
      nodes[j].nodeValue = nodes[j].nodeValue.slice(0, -1) + ' ';
    }
  }
}
  arrangeLecFigs();
  placeMxDiag();
  var nodes = document.querySelectorAll(XSCROLL_SEL);
  for(var i = 0; i < nodes.length; i++){
    var el = nodes[i];
    if(!el.dataset.eqbrk){ el.dataset.eqbrk = '1'; breakBeforeEquals(el); }
    // 떠 있는 그림 곁에서 넘치는 식 상자는 그림 밑으로 — 매번 떼고 다시 잰다: 곁 그림 폭은 fitFigEqPairs 가 뒤에 좁히므로(--side-w)
    //   첫 측정(50 % 폭)에 붙은 것이 남으면 곁에 들어갈 식이 그림 밑으로 밀렸다(2026-12-03 응열 ch12 분압 막대, 곁 465px 에 식 433px).
    if(el.matches('.theory-c .fmath')){ el.classList.remove('fmath-clear'); if(el.scrollWidth - el.clientWidth > 1) el.classList.add('fmath-clear'); }
    // 넘치는 교재풀이 식 줄은 막대 대신 등호 앞에서 접는다 — 한 번 붙이면 안 뗀다(떼면 다시 넘쳐 붙였다 뗐다 돈다).
    //   넘칠 때만 붙이는 까닭: 늘 접게 두면 표 칸이 최소 폭을 줄여 안 넘치던 식까지 접힌다(2026-11-26 응열 ch12 실측 3건).
    if(el.matches('.imath') && !el.classList.contains('eq-wrap') && el.scrollWidth - el.clientWidth > 1){ el.classList.add('eq-wrap'); }
    // V2(KaTeX): 접을 자리(관계·이항 기호) 없이 넘치는 식 덩이는 막대 대신 글자를 줄여 맞춘다 — 0.05em 씩 0.7em 까지.
    //   문턱 0.7 = 아래첨자가 읽히는 하한(첨자 0.7 배 × 0.7 ≈ 본문의 절반). 그래도 넘치면 막대가 남는다(자 tblscroll 이 잡는다).
    // 체인의 우변 칸이 넘치면(좌변이 칸을 다 먹음) 먼저 쌓기로 바꾼다 — 한 번 붙이면 안 뗀다(eq-wrap 과 같은 까닭).
    if(el.matches('.steq-chain') && !el.classList.contains('chain-stack')){
      var rh = el.querySelectorAll('.steq-rhs');
      for(var r = 0; r < rh.length; r++){ if(rh[r].clientWidth > 0 && rh[r].scrollWidth - rh[r].clientWidth > 1){ el.classList.add('chain-stack'); break; } }
    }
    if(document.documentElement.classList.contains('v2') && el.clientWidth > 0){
      if(typeof fitEqChain === 'function') el.querySelectorAll('.eqchain-fit').forEach(fitEqChain);
      if(el.scrollWidth - el.clientWidth > 1){
        var als = el.querySelectorAll('.fmath-lines.aligned:not(.aligned-stack)');
        for(var a2 = 0; a2 < als.length; a2++) als[a2].classList.add('aligned-stack');
        var ecs = el.querySelectorAll('.eqchain:not(.eqchain-stack)');
        for(var a3 = 0; a3 < ecs.length; a3++) ecs[a3].classList.add('eqchain-stack');
      }
    }
    v2Fit(el);
    if(el.matches('.fmath,.fmath-col')) v2FitOrphan(el);
    // 1px 여유 — 소수점 반올림으로 생기는 헛신호를 막는다.
    el.classList.toggle('has-xscroll', el.scrollWidth - el.clientWidth > 1);
    if(xscrollRO && !el.dataset.xro){ el.dataset.xro = '1'; xscrollRO.observe(el); }
  }
  // :::mx 답 칸의 식 줄(.mxstep)은 XSCROLL_SEL 밖이라 고아 줄 맞춤이 안 걸렸다(2026-12-03 유체 ch04 · ch07 각 1건 — 둘째 줄에 항 하나).
  //   디스플레이 식 상자 안에 든 것은 그 상자가 이미 맞추므로 뺀다.
  var mxs = document.querySelectorAll('.mxv .mxstep');
  for(var mx = 0; mx < mxs.length; mx++){ if(!mxs[mx].closest('.fmath,.fmath-col')) v2FitOrphan(mxs[mx]); }
  // V2: 글줄 안 식(.imath)이 부모 칸보다 넓으면(\left[ … \right] 처럼 접을 자리 없는 덩이) 같은 문턱으로 글자를 줄인다.
  if(document.documentElement.classList.contains('v2')){
    var ims = document.querySelectorAll('.imath');
    for(var m = 0; m < ims.length; m++){
      var im = ims[m], par = im.parentElement;
      if(!par || !par.clientWidth) continue;
      var pr = par.getBoundingClientRect(), ir = im.getBoundingClientRect();
      if(ir.width === 0 || ir.right <= pr.right + 1) continue;
      for(var k2 = 19; k2 >= 14 && im.getBoundingClientRect().right > pr.right + 1; k2--){ im.style.fontSize = (k2 / 20) + 'em'; }
      if(im.getBoundingClientRect().right > pr.right + 1 && v2Flatten(im)){
        im.style.fontSize = '';
        for(var k4 = 19; k4 >= 14 && im.getBoundingClientRect().right > pr.right + 1; k4--){ im.style.fontSize = (k4 / 20) + 'em'; }
      }
    }
  }
  var mxl = document.querySelectorAll('.mxline');
  for(var q = 0; q < mxl.length; q++){ v2Fit(mxl[q]); if(xscrollRO && !mxl[q].dataset.xro){ mxl[q].dataset.xro = '1'; xscrollRO.observe(mxl[q]); } }
  var tbls = document.querySelectorAll(TBLSCROLL_SEL);
  for(var t = 0; t < tbls.length; t++){
    var tb = tbls[t];
    v2Fit(tb);
    tb.classList.toggle('has-xscroll', tb.scrollWidth - tb.clientWidth > 1);
    if(xscrollRO && !tb.dataset.xro){ tb.dataset.xro = '1'; xscrollRO.observe(tb); }
  }
  var fblanks = document.querySelectorAll('.blankbtn.filled');
  for(var fb = 0; fb < fblanks.length; fb++){
    if(fblanks[fb].offsetWidth > 0) markShortBlank(fblanks[fb], true);
  }
}
// ★ `requestAnimationFrame` 을 쓰지 않는다 — **화면을 그리지 않는 상태**(백그라운드 탭·
//   숨긴 창)에서는 rAF 가 아예 안 불린다. 그러면 `xscrollQueued` 가 true 로 굳어
//   **그 뒤로 영영 재지 않는다.** 실측에서 정확히 그 상태를 만났다(넘침 16px인데 막대 없음).
//   `scrollWidth` 를 읽는 순간 레이아웃은 어차피 최신화되므로 타이머로 충분하다.
// `@diag` 행렬의 주대각 타원 — 첫 · 끝 대각 칸 가운데를 잇는 선을 따라 칸 하나 두께의 알약을 돌려 얹는다.
//   재는 것: 두 칸의 화면 위치. 못 보는 것: 숨은 행렬(크기 0) — 펼쳐질 때 syncXScroll 이 다시 부른다.
function placeMxDiag(){
  var ms = document.querySelectorAll('.mxdiag');
  for(var i = 0; i < ms.length; i++){
    var m = ms[i], cells = m.querySelectorAll('.mxdgc > .mxi');
    if(cells.length < 2) continue;
    var mr = m.getBoundingClientRect(), a = cells[0].getBoundingClientRect(), b = cells[cells.length - 1].getBoundingClientRect();
    if(!mr.width) continue;
    var x1 = a.left + a.width / 2 - mr.left, y1 = a.top + a.height / 2 - mr.top;
    var x2 = b.left + b.width / 2 - mr.left, y2 = b.top + b.height / 2 - mr.top;
    var thick = Math.max(a.height, b.height) * 1.25, len = Math.hypot(x2 - x1, y2 - y1) + Math.max(a.width, b.width) * 1.1;
    var p = m.querySelector('.mxdgp');
    if(!p){ p = document.createElement('span'); p.className = 'mxdgp'; m.appendChild(p); }
    p.style.width = len + 'px'; p.style.height = thick + 'px';
    p.style.left = ((x1 + x2) / 2 - len / 2) + 'px'; p.style.top = ((y1 + y2) / 2 - thick / 2) + 'px';
    p.style.transform = 'rotate(' + Math.atan2(y2 - y1, x2 - x1) + 'rad)';
  }
}
var xscrollQueued = false;
function queueXScroll(){
  if(xscrollQueued) return;
  xscrollQueued = true;
  setTimeout(function(){ xscrollQueued = false; syncXScroll(); }, 0);
}
window.addEventListener('resize', queueXScroll, {passive:true});
window.addEventListener('load', queueXScroll);
// 글꼴이 늦게 오면 글자 폭이 바뀐다 — v2Fit 의 「같은 폭이면 건너뜀」 표지를 지우고 다시 잰다.
function refreshMathWidths(){
  // 글꼴 교체는 상자 폭이 같아도 줄바꿈을 바꾼다. 넘침과 마지막 줄의 폭 캐시를 함께 무효화한다.
  document.querySelectorAll('[data-v2w],[data-orphanw]').forEach(function(el){
    delete el.dataset.v2w;
    delete el.dataset.orphanw;
  });
  queueXScroll();
}
if(document.fonts){
  document.fonts.ready.then(refreshMathWidths);
  document.fonts.addEventListener('loadingdone', refreshMathWidths);
}
// ★ 카드가 **다시 그려질 때마다** 재야 한다 — 유도·문풀은 스테퍼로 넘길 때 DOM 이 통째로
//   갈린다. 최초 1회만 재면 넘긴 카드는 영영 측정되지 않는다. 렌더 함수마다 호출을 심는 대신
//   관찰자를 두는 이유: 새 렌더 경로가 생겨도 **자동으로 따라온다**(호출을 빠뜨려도 안 샌다).
if(window.MutationObserver){
  new MutationObserver(queueXScroll).observe(document.body, {childList:true, subtree:true});
}

function initStep(label, fn){
  try { fn(); }
  catch(err){ console.error('[viewer] 초기화 실패: ' + label + ' — 나머지 화면은 계속 그립니다', err); }
}
initStep('section flow', renderSectionFlows);
initStep('section details', bindDetailToggles);
initStep('practice', renderPracCard);
initStep('problems tools', syncProbTools);
initStep('problems', renderProblems);
initStep('recap picks', syncRecapPicks);
initStep('recap status', updateRecapStatus);
initStep('review tools', syncReviewTools);
// 검수 커서 복원은 **도구가 그려진 뒤**여야 한다(카운터가 이미 있어야 숫자를 고쳐 쓴다).
initStep('review cursor', restoreReviewCursor);
initStep('review note fold', startReviewNoteFold);
initStep('save learning', saveChapterLearning);
// [deep-link-pattern] 딥링크 해시 형식. 빌드(checks_content.py)가 이 정규식을 읽어
// 데이터가 만들어내는 앵커(theory-*, fig-*)를 전부 받는지 대조한다. 형식을 늘릴 때
// 여기만 고치면 되도록 앵커 접두어를 하드코딩하지 않는다 —
// 'theory-'만 알던 탓에 ch02의 fig- 딥링크 4건이 착지도 복귀 칩도 잃었다(2026-07-23).
// ★ 새로고침하면 매번 학습목표로 튕긴다는 지적(2026-09-02) — `start=lo`·`review=…`는
//   **그 순간의 전이 한 번**만을 위한 표시인데 소비한 뒤 URL에서 안 지워, 새로고침이 같은
//   URL을 다시 열 때마다 전이가 재발동했다. 두 자리(아래 review 분기·start=lo 분기)에서
//   각자 소비하기 **직전**에 이걸 불러 지운다 — 새로고침 자체는 막지 않고 재발동만 막는다.
function stripOneTimeNavParams(){
  try {
    var url = new URL(window.location.href);
    url.searchParams.delete('start');
    url.searchParams.delete('review');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  } catch(ignore) {}
}
// 점(.)도 받는다 — 교재 문항 카드 id 가 ps-1.2-1 꼴(교재 번호)이다. 값은 getElementById 에만 넘겨 따로 이스케이프가 필요 없다
//   (querySelector 에 넘기면 . 이 클래스 선택자가 된다 — 그쪽으로는 쓰지 않는다). 허용 글자 밖(#·%·공백 등)은 여전히 안 받는다.
var DEEP_LINK_HASH = /^#([A-Za-z][A-Za-z0-9_.-]*)$/;
var deepLink = DEEP_LINK_HASH.exec(window.location.hash);
// 복습 주소가 다른 시험판을 가리키면 그 판을 먼저 연다. 전역 필터 설정은 바꾸지 않는다.
if(deepLink && /^(?:tq|q)-/.test(deepLink[1]) && !document.getElementById(deepLink[1])){
  var requestedId = deepLink[1].replace(/^(?:tq|q)-/, '');
  var requestedProblem = (CH.problems || []).find(function(q){ return q.id === requestedId; });
  if(requestedProblem){
    if(examSetList() && examSetList().some(function(set){ return String(set.id) === String(requestedProblem.examSet); })
        && !problemSetOn(requestedProblem)) examSwitchSet(requestedProblem.examSet);
    if(!CH.examMode){ wrongOnly = false; checkpointOnly = false; renderChapterProblems(); syncProbTools(); }
    renderProblems();
  }
}
var deepLinkTarget = deepLink && document.getElementById(deepLink[1]);
if(deepLinkTarget){
  var ownRepeat = deepLinkTarget.closest('details.own-repeat');
  if(ownRepeat) ownRepeat.open = true;
}
// 유도 카드 딥링크(`#formula-f-…`)도 이제 이론 탭 안의 실제 요소라(2026-11-20) 아래 일반 갈래가 받는다 — 폰트·삽화로
//   밀리는 긴 이론 탭에서는 그 갈래의 「다시 착지」가 필요하다. 요소가 없는 요약 카드만 openFormulaHash(공식 탭)로 간다.
if(deepLink && /^detail-(.+)$/.test(deepLink[1]) && typeof toggleSectionDetail === 'function'){
  var dSid = /^detail-(.+)$/.exec(deepLink[1])[1];
  toggleSectionDetail(dSid, true);
  deepLinkTarget = document.getElementById('theory-' + dSid) || deepLinkTarget;
}
if(deepLinkTarget){
  // 대상이 어느 탭에 있든 그 탭을 연다 — 앵커 이름이 아니라 DOM 위치로 판정한다.
  readerReveal(deepLinkTarget);
  var host = deepLinkTarget.closest('.page[data-page]');
  showPage(host ? host.getAttribute('data-page') : 'theory');
  var deepLinkFolded = deepLinkTarget.closest('.theory-item.out-of-range');
  if(deepLinkFolded) deepLinkFolded.classList.add('peek');   // 진도 밖 절의 앵커는 그 절만 펴 본다
  armCrossChapterBack();
  if(typeof highlightDeepLinkTarget === 'function') highlightDeepLinkTarget(deepLinkTarget);
  // 폰트·삽화가 로드되며 레이아웃이 밀리므로, 한 프레임 뒤 한 번으로는 위치가 어긋난다.
  // 리플로우가 끝나는 시점(fonts.ready·window load)마다 다시 착지시킨다.
  // 단 사용자가 스스로 스크롤하면 더는 강제로 끌어오지 않는다.
  var deepLinkUserScrolled = false;
  var onUserScroll = function(){ deepLinkUserScrolled = true; window.removeEventListener('wheel', onUserScroll); window.removeEventListener('touchmove', onUserScroll); window.removeEventListener('keydown', onUserScroll); };
  window.addEventListener('wheel', onUserScroll, {passive:true});
  window.addEventListener('touchmove', onUserScroll, {passive:true});
  window.addEventListener('keydown', onUserScroll);
  // scroll-margin-top(대상 요소에 지정)을 존중하는 scrollIntoView로 착지 —
  // 브라우저의 네이티브 해시 스크롤과 같은 규칙이라 서로 덮어써도 위치가 일치한다.
  var landDeepLink = function(){ if(!deepLinkUserScrolled){ syncAnchorScrollOffset(); deepLinkTarget.scrollIntoView({block:'start'}); } };
  requestAnimationFrame(landDeepLink);
  if(document.fonts && document.fonts.ready){ document.fonts.ready.then(landDeepLink); }
  window.addEventListener('load', function(){ requestAnimationFrame(landDeepLink); });
} else if(window.location.hash === '#formula'){
  showPage('formula');   // 옛 공식 탭 주소 — showPage 가 요약 탭 공식 모음으로 보낸다(2026-11-24)
} else if(window.location.hash === '#summary'){
  showPage('summary'); window.scrollTo(0, 0);
} else if(openFormulaHash(window.location.hash)){
  armCrossChapterBack();
} else if(/[?&]review=(first|last)(?:&|$)/.test(window.location.search)){
  // ★ 앞·뒤 장에서 검수 화살표로 넘어온 경우 (신설 2026-08-06, 사용자 요청).
  //   *"2장에서 8/8같이 끝까지 다 확인했잖아 … 다음 화살표 누르면 다음 장의 처음으로"*
  //   저장된 읽기 위치는 무시한다 — 지금 하려는 일은 '이어 읽기'가 아니라 **검수 잇기**다
  //   (`start=lo` 와 같은 논리이고, 그쪽 주석이 그 판단의 정본이다).
  //   ★ 검수 모드를 **켜 준다.** 안 켜면 넘어오자마자 하이라이트도 화살표도 없는 화면이라
  //     사용자가 매 장마다 토글을 다시 눌러야 한다 — 그게 이 요청이 없애려는 수고 그 자체다.
  (function(){
    var wantLast = /[?&]review=last(?:&|$)/.test(window.location.search);
    stripOneTimeNavParams();
    if(!reviewEnabled){
      reviewEnabled = true;
      updateViewerSettings({reviewHighlights:reviewEnabled});
      syncReviewTools();
    }
    var plan = reviewPlan();
    // ★★ **볼 것이 없는 장에서 멈추지 않는다 — 이어서 넘어간다** (2026-08-13, 사용자:
    //   *"2장 수정된 거 1개고 변경된 거 다음 누르면 3장으로 이동하네. 실제로 변경된 다음 걸로
    //   이동해야 하는데"*). 그 장에 보이는 변경점이 0인데 거기 세우면, 검수자는 **아무것도 없는
    //   화면**을 보고 «다음»을 다시 눌러야 한다. 검수는 장이 아니라 과목 단위로 이어지는 일이다.
    //   ★ 판정을 **도착한 장이 스스로** 한다 — 앞 장이 «저기는 비었나» 를 알려면 다른 장의
    //     접기 결과까지 계산해야 하고, 그러면 판정이 두 곳에 생겨 갈라진다(이 파일이 여러 번
    //     겪은 부류). 비면 같은 방향으로 한 칸 더 넘기면 끝이다 — 마지막 장에서 멈춘다.
    if(!plan.length){
      var hop = reviewAdjacentChapter(wantLast ? -1 : 1);
      if(hop){ window.location.replace(hop + '?review=' + (wantLast ? 'last' : 'first')); return; }
      // ★ 마지막 장이면 **알린다.** 예전에는 순환해서 그 장의 처음으로 돌아갔는데, 그건
      //   *"더 볼 것이 없다"* 와 *"처음부터 다시 봐라"* 를 구별할 수 없게 만든다
      //   (사용자: *"마지막 장에서 더 변경된 거 없으면 없다고 알림이 뜨든 동작이 작동을 안 하든"*).
      showPage('lo'); window.scrollTo(0, 0);
      reviewAnnounce('더 볼 변경점이 없습니다 — 마지막 장입니다.');
      return;
    }
    reviewNavIndex = wantLast ? plan.length - 1 : 0;
    reviewNavLanded = true;                 // 넘어온 것 자체가 '착지'다 — 한 번 더 누르게 하지 않는다
    syncReviewNavigation();
    var target = reviewShowPlanEntry(plan[reviewNavIndex]);
    if(target) scrollReviewTargetIntoView(target);
  })();
} else if(/[?&]start=lo(?:&|$)/.test(window.location.search)){
  // ★ 앞 장의 '다음 챕터로 가기'로 들어온 경우 (신설 2026-07-30) — 저장된 위치를 **무시**하고
  //   그 장의 첫 화면(학습목표)에서 시작한다. 근거와 경위는 recap 쪽 `nextChapterAction` 주석이 정본이다.
  //   저장 위치 자체는 지우지 않는다 — 좌측 목차로 다시 들어오면 그대로 이어 읽는다.
  stripOneTimeNavParams();
  showPage('lo');
  // ★★ **챕터 진입은 페이지 맨 위**다 (2026-08-01 사용자 지적).
  //   *"다음 챕터로 가기 하면 지금 화면 말고 맨 위까지 화면 다 보이게 해줘.
  //   위에 과목 제목명이라던가 주요 키워드 이런건 봐야하니"*
  //
  //   ※ 이 줄은 직전까지 `tabTopScroll()` 이었고, 그건 2026-07-31 지적
  //   (*"0 은 챕터 표지가 화면을 채워 정작 학습목표 상단이 접혀 보인다"*)의 처방이었다.
  //   **두 지적은 충돌하지 않는다 — 서로 다른 동선이다.**
  //     · 탭 전환(학습목표→이론→…): 알고 싶은 것은 **방금 누른 탭의 내용** → 탭 맨 위 (07-31 유지)
  //     · 챕터 진입(다음 챕터로 가기): 알고 싶은 것은 **여기가 어느 장인가** → 페이지 맨 위
  //   07-31 규칙 자체는 맞았고 **챕터 진입에까지 과잉 적용**된 것이 이번 결함이다.
  //   같은 장 안에서 표지를 다시 볼 이유는 없지만, 장이 바뀌면 표지가 곧 '여기가 어디인지'다
  //   (과목명·챕터 번호·제목·요약·키워드가 전부 `.cover` 에 있다).
  //   잠금: `test_checks.py::test_next_button_starts_from_top` 의 「챕터 진입」 케이스.
  //
  //   ★ **동기 + rAF 두 번 건다** (2026-08-01 브라우저 실측에서 드러났다).
  //   rAF 만 걸면 **배경 탭에서 착지가 통째로 안 된다** — 렌더링되지 않는 탭에서는
  //   `requestAnimationFrame` 이 정지하기 때문이다(실측: `scrollTo` 호출이 showPage 의 1회뿐이고
  //   내 콜백은 실행조차 안 됐다. 그래서 화면은 `showPage` 가 잡은 탭 맨 위 그대로였다).
  //   독자가 '다음 챕터'를 새 탭으로 열어 두는 것은 흔한 동선이라 무시할 수 없다.
  //   동기 호출이 즉시 착지시키고, rAF 는 폰트·레이아웃이 자리잡은 뒤 한 번 더 확정한다.
  window.scrollTo(0, 0);
  requestAnimationFrame(function(){ window.scrollTo(0, 0); });
} else {
  // ★ 숨긴 탭에는 복원하지 않는다 — 페이지 요소는 그대로 있으므로(숨긴 것은 탭 버튼이다)
  //   존재 여부만 보면 **탭바에 없는 화면에 착지**한다. 숨김을 켜기 전에 문풀에서 멈췄던
  //   독자가 정확히 그 경우다.
  var restorePage = savedReaderPosition && savedReaderPosition.page;
  if(restorePage === 'example' || restorePage === 'derivation') restorePage = 'theory';   // 옛 탭 → 이론 절 흐름(2026-11-20)
  var canRestore = restorePage
    && document.querySelector('.page[data-page="' + restorePage + '"]')
    && hiddenPages.indexOf(restorePage) === -1;
  if(canRestore && restorePage === 'theory') readerReveal(readerAnchorEl(savedReaderPosition.aid, savedReaderPosition.apath));
  showPage(canRestore ? restorePage : 'lo');
  if(savedReaderPosition && Number.isFinite(savedReaderPosition.y)){
    // 블록 기준으로 되돌린다(ui.js readerAnchor 주석) · 그림 · 글꼴이 늦게 자리잡으며 높이가 바뀌므로 1.5초 안에 몇 번 더 맞춘다 —
    //   그사이 독자가 스크롤 · 키 · 터치를 하면 손을 뗀다(독자 위치를 빼앗지 않는다).
    if(typeof restoreOpenAnswers === 'function') restoreOpenAnswers();   // 펼친 풀이를 먼저(높이가 맞아야 블록 기준 복원이 맞다)
    var srp = savedReaderPosition, userMoved = false;
    var stopRe = function(){ userMoved = true; };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function(ev){ window.addEventListener(ev, stopRe, {once: true, passive: true}); });
    var land = function(){
      if(userMoved) return;
      var el = typeof readerAnchorEl === 'function' ? readerAnchorEl(srp.aid, srp.apath) : null;
      window.scrollTo({top: el ? el.getBoundingClientRect().top + window.scrollY - (srp.aoff || 0) : srp.y, behavior: 'instant'});
    };
    requestAnimationFrame(land);
    [150, 400, 800, 1500].forEach(function(ms){ setTimeout(land, ms); });
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(land);
  } else {
    // 첫 방문(복원할 위치 없음)에는 챕터 표지를 보여준다 — 탭 전환과 달리 여기선 커버가 인사말이다.
    requestAnimationFrame(function(){ window.scrollTo(0, 0); });
  }
}

/* ★ 표 튜토리얼은 **`site/template/tutorial.part.html` 로 옮겼다** (2026-08-18) — 사용자가
   가리킨 자리가 별책 표 뷰어(`tables.html`)라 두 화면이 같은 층을 쓰게 됐다. 두 템플릿에
   같은 코드를 두면 그 순간 두 벌이 되므로 정본을 파일 하나로 두고 빌드가 아래 「part 마커」
   자리에 끼운다. 이 화면이 하는 일은 **무엇을 가리킬지 선언하는 것**뿐이다(아래 `window.TUTORIAL`).
   ★ 이 글에 마커를 **글자 그대로 쓰지 않는다** — 빌드가 그 자리에도 조각을 끼워 넣는다
     (2026-08-18 실사고: JS 주석 안에 끼워졌고, 조각 안의 주석 닫기 기호가 이 주석을 끊어
     뷰어 JS 가 통째로 문법 오류가 됐다). */
(function(){
  var T = (typeof CH === 'object' && CH && CH.tutorial) || null;
  var steps = (T && T.steps) || [];
  if(!steps.length) return;
  window.TUTORIAL = {
    key: (CH.subject || '') + ':' + (CH.chapterNumber || '') + ':' + (T.id || 'x'),
    steps: steps
  };
})();
// 로컬 미리보기에서 다시 빌드된 장은 열려 있던 구판 탭이 스스로 새로고침한다(사용자 2026-11-27 「새 판이 올라갔는데 내가 보고있는게
//   구판이면 강제 새로고침하게 못하나? 로컬도」). 배포본은 deploy_all 의 판 확인 스크립트(/version.json)가 같은 일을 한다.
// 무엇을 재나: 이 페이지 주소를 HEAD(no-store)로 물어 Last-Modified 가 연 때의 document.lastModified 와 다른가 — 탭이 다시 보일 때 · 창 초점 · 10초마다.
// 문턱과 근거: 10초 = 고른 값(빌드 직후 곧 보이게, 로컬 요청이라 비용이 작다). 같은 새 판으로는 탭당 한 번만(sessionStorage) — 무한 새로고침 방지.
// 못 보는 것: localhost · 127.0.0.1 밖(배포본은 위 장치 몫) · 입력은 새로고침에서 사라진다. 펼친 답은 표지 keep-open 으로 남긴다(ui.js KEEP_OPEN_KEY).
// 새 판을 찾아도 **보고 있는 동안엔 새로고침하지 않는다** — 창이 초점을 잃거나(채팅 창 · 다른 앱을 누름) 탭이 가려질 때 조용히 바꾼다
//   (사용자 2026-12-06 「티안나게도 새로고침 못해? · 자꾸 화면 번쩍번쩍하는거 되게 거슬리는데」). 돌아오면 이미 새 판이고 펼친 것 · 읽던 자리는 그대로다.
//   못 보는 것: 이 탭만 계속 보고 있으면 새 판이 안 들어온다(다른 창을 한 번 누르거나 F5).
// 문서 사이 화면 전환(View Transition)을 타는 같은 주소 바꿔 열기 — 새 판이 다 그려질 때까지 옛 화면 사진을 들고 있다가 짧게 겹쳐 바꾼다.
//   location.reload() 는 「새로고침」 이라 전환 대상에서 빠져 빈 화면 · 수식 그리기 전 글자가 잠깐 보였다. 전환을 못 하는 브라우저는 그냥 새로고침.
//   못 보는 것: 새 판이 첫 그림 뒤에 늦게 바꾸는 것(글꼴 · 삽화 지연 로드)은 전환 뒤에 보일 수 있다.
function softReload(){ if('onpagereveal' in window) location.replace(location.href); else location.reload(); }
function quietReloadPending(go){
  var armed = false;
  function quiet(){ return document.visibilityState === 'hidden' || !document.hasFocus(); }
  function tryGo(){ if(armed && quiet()) go(); }
  window.addEventListener('blur', tryGo);
  document.addEventListener('visibilitychange', tryGo);
  return function(){ armed = true; tryGo(); };
}
(function(){
  if(!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || !window.fetch) return;
  var opened = Date.parse(document.lastModified), K = 'local-build-reload:' + location.pathname, found = false;
  var arm = quietReloadPending(function(){ try{ sessionStorage.setItem('keep-open:' + location.pathname, '1'); }catch(e){} softReload(); });
  function chk(){
    // 연 지 60초 안이면 건너뛴다 — 새로고침은 1분에 한 번까지(사용자 2026-12-04 「1분에 1번 정도로 제한을 걸어」, 60초 = 고른 값).
    //   가려진 탭도 잰다 — 가려진 사이에 바꿔 두는 것이 이 장치의 목적이다.
    if(found || performance.now() < 60000) return;
    fetch(location.pathname + '?t=' + Date.now(), {method: 'HEAD', cache: 'no-store'}).then(function(r){
      var lm = r.ok ? Date.parse(r.headers.get('Last-Modified') || '') : NaN;
      if(!lm || !opened || lm <= opened + 1000) return;
      try{ if(sessionStorage.getItem(K) === String(lm)) return; sessionStorage.setItem(K, String(lm)); }catch(e){}
      found = true;
      arm();
    }).catch(function(){});
  }
  setInterval(chk, 10000);
})();
