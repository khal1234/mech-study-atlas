// 본문 칸 안쪽 폭 — 본문 칸 640(실측, `.lecfig-side` 633px 문턱 주석) − 상자 안쪽 여백 8 x 2 − 테두리 1 x 2.
var LECFIG_COL = 622;
var LECFIG_SIDE_MAX_H = 360, LECFIG_WIDE_MAX_H = 460;   // 단일 세로 사진 높이 상한(2026-12-07 SYS-20261207-LECFIG-HEIGHT-CAP)
// 곁 글 칸 하한 270px — 15.5px 한글 20자 실측 268px(`.lecfig-side` 633px 문턱 주석과 같은 값). 이보다 좁은 칸에 글을 흘리면 한 줄에 몇 글자씩
//   세로 기둥이 된다(2026-11-27 기공 ch16 그림 16.59 · 16.61 — 폭 578 그림 곁 40px, 사용자 「이거이렇게하면 어케보라는거냐 좌측에 텍스트」).
//   그림 상자 + 사이 20 + 이 하한이 본문 칸 640 안에 들어야 띄운다 — 표시 폭 332px(본문 칸의 55%) 까지.
var LECFIG_LINE_MIN = 270, LECFIG_GAP = 20;
// 앞 산문을 거슬러 오르는 글자 합 상한 — 글 짝(textPara)과 같은 고른 값 420(삽화 칸 높이를 크게 넘지 않는 분량).
var LECFIG_PULL_CHARS = 420;
function lecfigSideFits(w){ return w > 0 && w + 18 + LECFIG_GAP + LECFIG_LINE_MIN <= LECFIG_COL + 18; }
// 옆에 띄울 때 그림 표시 폭 — 곁 글 칸을 남기는 최대 폭(332)까지 줄인다. 원래 폭의 IMG_PAIR_MIN_SCALE(60%) 밑으로 줄여야 하면 0(못 띄움) —
//   글 짝(fitImagePair)과 같은 문턱이다(교재 그림 라벨이 60% 밑에서 안 읽힌다). IMG_PAIR_MIN_SCALE 은 이론 렌더보다 뒤에서 정의돼
//   렌더 때 undefined 라 여기 값을 따로 둔다 — 둘이 같은지는 회귀 test_lone_float_figure_fills_or_centers 가 본다.
var LECFIG_SCALE_MIN = 0.6;
// mw = 덧그림의 minWidth(가장 작은 글자가 11px 에 닿는 폭, import_lecture_figures) — 있으면 그 밑으로는 안 줄인다(2026-12-04 기공 그림 23.20
//   524 → 332 로 줄여 글자 7px, 사용자 「삽화 배치해보고 나서 글자 크기 실제 어느정도 되는지 체크를 안하나?」). 못 줄이면 0 — 전체 폭으로 남는다.
function lecfigSideWidth(w, mw){
  var cap = LECFIG_COL - LECFIG_GAP - LECFIG_LINE_MIN;
  if(!(w > 0)) return 0;
  return w <= cap ? w : (cap >= Math.max(LECFIG_SCALE_MIN * w, Number(mw) || 0) ? cap : 0);
}
// 오른쪽에 띄울 수 있는 교재 그림 — 한 장 · 영상 · 위젯 · 짚어 보기 · 움직임 아님 · 곁 글 칸을 남기는 폭으로 줄일 수 있음(lecfigSideWidth).
function lecfigPullable(d){
  if(!d || !d.image || d.video || d.widget || d.spotlight || d.motion || (d.panels || []).length > 1) return false;
  var dw = Math.round(Number(d.displayWidth) || 0);
  if(Number(d.width) > 0 && Number(d.height) > 0){
    var capW = Math.round(LECFIG_SIDE_MAX_H * Number(d.width) / Number(d.height));
    if(dw > capW && capW > 0) dw = capW;
  }
  return lecfigSideFits(lecfigSideWidth(dw, d.minWidth));
}
// 그림이 단락 a(1부터) 뒤에 매여 있을 때 그 앞으로 이어진 산문 단락을 거슬러 올라 그림을 띄울 첫 단락 번호(0부터)를 돌려준다(못 올리면 -1).
//   머리말(굵은 한 줄) · 식 · 표 · 블록 단락과 ok(j) 가 거짓인 단락(짚어 보기가 가져간 것 · 바로 앞에 다른 그림 · 유도)에서 멈추고,
//   글자 합이 LECFIG_PULL_CHARS 를 넘으면 그 앞으로는 안 오른다.
function lecfigPullStart(paras, a, ok){
  var start = -1, chars = 0;
  for(var j = a - 1; j >= 0; j--){
    var ls = String(paras[j] || '').split('\n').filter(function(l){ return l.trim(); });
    if(!ls.length || !ok(j)) break;
    if(ls.length === 1 && /^\s*\*\*[^*]+\*\*\s*$/.test(ls[0])) break;
    if(ls.some(function(l){ return /^\s*(:::|\||!\[|#|\$\$|\\\[)/.test(l) || /^\s*\\\((?:(?!\\\)).)*\\\)\s*$/.test(l); })) break;
    chars += ls.join(' ').replace(/\\\((?:(?!\\\)).)*\\\)/g, 'xxxx').length;
    if(chars > LECFIG_PULL_CHARS) break;
    start = j;
  }
  return start;
}
// 영상 루프 하나(2026-11-22 SYS-20261118-COMPARE-MAP) — 빌드 `checks_media.attach_videos` 가 대장 항목을 이 꼴로 붙인다.
//   HTML 속성 자동재생은 쓰지 않는다(재생 여부는 VIDLOOP_IO 가 스크롤 위치로 정한다) · 무음 · 반복 · 쉬는 상태는 첫 프레임 포스터. 영상(.webm · .mp4)은 <video>, 움짤(.gif)은 포스터 <img> 와 src 를 갈아 낀다.
//   출처 줄은 작성자 · 라이선스 · 손본 것이고 원본 페이지가 https 면 링크한다.
var VIDLOOP_PORTRAIT_H = 480;   // 세로 영상의 화면 높이 — 기계재료 ch07 원본이 270x480 이라 그 높이를 그대로 둔 고른 값
function renderVideoLoop(d){
  var w = Math.max(0, Math.round(Number(d.width) || 0));
  var cap = esc(d.title || '') + (d.credit ? ' — ' + esc(d.credit) : '') +
    (d.creditUrl ? ' · <a href="' + esc(d.creditUrl) + '" target="_blank" rel="noopener">원본</a>' : '');
  var media = d.mediaKind === 'gif'
    ? '<img class="vidloop-gif" src="' + esc(d.poster) + '" data-gif="' + esc(d.video) + '" data-poster="' + esc(d.poster) + '" alt="' + esc(d.title || '') + '" decoding="async">'
    : '<video src="' + esc(d.video) + '" poster="' + esc(d.poster) + '" muted loop playsinline preload="none" disablepictureinpicture' +
      (d.width ? ' width="' + esc(d.width) + '" height="' + esc(d.height || '') + '"' : '') + '></video>';
  var pts = (d.points || []).filter(Boolean);
  // 영상 폭은 원본 크기가 아니라 자리 하나로 통일한다 — 넓은 영상 640 · 옆 영상 420(2층 QA 2026-11-23: 320x240 · 400x300 · 225x300 · 622 가 제각각).
  //   세로 영상(높이 > 폭)은 옆으로 띄우지 않고 넓은 자리에 높이 VIDLOOP_PORTRAIT_H 로 맞춘 폭을 준다 — 270x480 이 옆에 떠 문단을 폭 330px 로 눌렀다.
  var ph = Math.round(Number(d.height) || 0), portrait = !!(w && ph && ph > w);
  var layout = portrait ? 'wide' : d.layout;
  var mw = portrait ? Math.round(VIDLOOP_PORTRAIT_H * w / ph) : (layout === 'side' ? 420 : 640);
  var ptsHtml = pts.length ? '<div class="lecfig-pts-wrap"><div class="lecfig-pts-head">영상에서 볼 곳</div><ul class="tlist lecfig-points">' + pts.map(function(p){ return '<li>' + fmtOne(p) + '</li>'; }).join('') + '</ul></div>' : '';
  var body = media + '<div class="vidloop-bar"><button type="button" class="motion-play vidloop-play" aria-pressed="false">재생</button><figcaption>' + cap + '</figcaption></div>';
  // 넓은 영상의 「볼 곳」 목록은 영상 오른쪽 — 본문 칸에 자리가 남으면 옆에, 모자라면 아래로 접힌다(사용자 2026-11-22
  //   「영상에서 볼 곳 옆으로 붙이면 안되나 설명이 · 옆에 공간 있는데 왜 밑으로 넣지」). 옆 그림(side)은 곁을 산문이 쓰므로 그대로 아래.
  if(ptsHtml && layout !== 'side'){
    return '<figure id="' + esc(d.id) + '" class="lecfig vidloop vidloop-pts lecfig-wide">' +
      '<div class="vidloop-main" style="width:' + mw + 'px">' + body + '</div>' + ptsHtml + '</figure>';
  }
  return '<figure id="' + esc(d.id) + '" class="lecfig vidloop ' + (layout === 'side' ? 'lecfig-side' : 'lecfig-wide') + '"' +
      // 그림 상자는 내용 폭으로 줄어드는 꼴이라 폭을 안 주면 영상(width:100%)이 0 으로 접힌다 — 원본 폭(옆 그림 420 · 넓은 그림 640 상한)을 준다
      ' style="width:' + (mw + 18) + 'px"' + '>' + body + ptsHtml +
    '</figure>';
}
function setVideoLoop(fig, on){
  var btn = fig.querySelector('.vidloop-play');
  var v = fig.querySelector('video'), g = fig.querySelector('.vidloop-gif');
  if(v){ if(on){ var p = v.play(); if(p && p.catch) p.catch(function(){}); } else v.pause(); }
  if(g){ g.src = on ? g.getAttribute('data-gif') : g.getAttribute('data-poster'); }
  fig.setAttribute('data-playing', on ? '1' : '0');
  if(btn){ btn.textContent = on ? '멈춤' : '재생'; btn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
}
document.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('.vidloop-play, .vidloop video, .vidloop .vidloop-gif') : null;
  if(!t) return;
  var fig = t.closest('.vidloop');
  if(!fig) return;
  var next = fig.getAttribute('data-playing') !== '1';
  fig._vidManual = !next;   // 사용자가 눌러 멈추면 다시 화면에 들어와도 자동 재생하지 않는다 · 다시 누르면 재생
  setVideoLoop(fig, next);
});
// 영상 루프(2026-12-25 기본 일시정지 정책) — 페이지 진입·스크롤 진입 시 자동 재생하지 않고,
//   사용자가 재생을 켜 둔 채 화면 밖으로 벗어났을 때만 자동으로 멈춰 자원을 아낀다.
//   움직임 상자(initMotionBoxes)와 상태가 따로다 — `.vidloop` 만 건다.
var VIDLOOP_SEEN = 0.75;
var VIDLOOP_IO = window.IntersectionObserver && new IntersectionObserver(function(entries){
  entries.forEach(function(en){
    var fig = en.target, playing = fig.getAttribute('data-playing') === '1';
    var seen = !!en.isIntersecting && (en.intersectionRatio >= VIDLOOP_SEEN || (en.rootBounds && en.intersectionRect.height >= VIDLOOP_SEEN * en.rootBounds.height));
    if(!seen && playing) setVideoLoop(fig, false);
  });
}, {threshold: [0, 0.25, 0.5, VIDLOOP_SEEN, 1]});
function initVidLoops(scope){
  if(!VIDLOOP_IO || window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches || !scope || !scope.querySelectorAll) return;
  Array.prototype.forEach.call(scope.querySelectorAll('.vidloop'), function(fig){
    if(fig._vidIO) return;
    fig._vidIO = true;
    VIDLOOP_IO.observe(fig);
  });
}
(function(){
  var box = document.getElementById('lecfigZoom');
  var imgEl = document.getElementById('lecfigZoomImg');
  var capEl = document.getElementById('lecfigZoomCap');
  if(!box || !imgEl || !capEl) return;
  // 닫기 단추 · 열린 동안 뒤 페이지 스크롤 잠금 — 터치 기기에는 ESC 가 없고, 휠이 뒤 페이지를 500~600px 굴렸다(2층 QA 2026-11-23).
  function closeLecfigZoom(){
    document.documentElement.classList.remove('lecfig-zoom-open');
    box.hidden = true;
    imgEl.removeAttribute('src');
    imgEl.alt = '';
    capEl.textContent = '';
  }
  document.addEventListener('click', function(e){
    var img = e.target && e.target.closest ? e.target.closest('.lecfig:not(.vidloop) img') : null;
    if(!img) return;
    var fig = img.closest('.lecfig');
    var figCap = fig ? fig.querySelector('figcaption') : null;
    imgEl.src = img.currentSrc || img.src || '';
    imgEl.alt = img.alt || '';
    capEl.textContent = figCap ? figCap.textContent : (img.alt || '');
    box.hidden = false;
    document.documentElement.classList.add('lecfig-zoom-open');
  });
  box.addEventListener('click', function(e){
    if(e.target === box || (e.target.closest && e.target.closest('#lecfigZoomClose'))) closeLecfigZoom();
  });
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && !box.hidden) closeLecfigZoom();
  });
})();
// 삽화 상자가 그림 크기에 맞게 서도록 viewBox 가로/세로 비를 --fig-ar 로 싣는다(2026-12-04, 사용자 「삽화 크기에 맞게 상하좌우 여백은 그대로 두고
//   다만 높이 제한을 좀 걸고」 · 「좌측여백이랑 우측여백은 동일하게」 · 「삽화 확대하지 말라고 글자 크기 적절한지 보라고」). CSS 가 상자 폭 = min(넓은 폭, viewBox 폭, 화면 높이 60% × 비) 를 낸다.
//   못 보는 것: viewBox 가 없는 svg — 비를 안 실어 CSS 기본값(1.6)을 쓴다.
function figAspectStyle(svg){
  var m = /viewBox\s*=\s*["']\s*[-\d.eE]+[\s,]+[-\d.eE]+[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)/.exec(svg || '');
  if(!m || !(Number(m[2]) > 0)) return '';
  var vw = Number(m[1]), vh = Number(m[2]), fw = vw;
  // 좁은 viewBox 삽화(372·420px 등)는 1:1 고정 폭에서 <text> 글자가 9~10px로 쪼그라드므로,
  // <text>(<tspan> 첨자 제외) 중앙값이 14.5px 미만이면 본문 기준 15.5px가 되도록 표시 폭만 최대 640px까지 보정한다.
  var fs = [], re = /<text\b[^>]*\bfont-size\s*[:=]\s*["']?\s*([\d.]+)/gi, fm;
  while((fm = re.exec(svg || ''))){ fs.push(Number(fm[1])); }
  if(fs.length && vw < 640){
    fs.sort(function(a, b){ return a - b; });
    var med = fs[Math.floor(fs.length / 2)];
    if(med >= 4 && med < 14.5) fw = Math.min(640, Math.max(vw, vw * (15.5 / med)));
  }
  return ' style="--fig-ar:' + (vw / vh).toFixed(4) + '; --fig-w:' + Math.round(fw) + 'px"';   // --fig-w = 규격 글자(15.5px) 기준 보정 폭(상한 640px)
}
function renderDiagrams(diagrams, owner){
  if(arguments.length < 2) console.error('renderDiagrams: 주인(owner) 인자가 빠졌다 — 그 자리 삽화만 사유가 빈손이 된다');
  if(!diagrams || !diagrams.length) return '';
  // 같은 자리의 옆 그림(side)은 맨 뒤로 — 전체 폭 그림이 뒤에 오면 떠 있는 그림 밑으로 내려가 옆 글이 끊긴다
  var isSide = function(d){ return !!((d.image || d.panels || d.video) && d.layout === 'side'); };
  diagrams = diagrams.filter(function(d){ return !isSide(d); }).concat(diagrams.filter(isSide));
  return diagrams.map(function(d){
    if(d.widget) return renderWidget(d);
    if(d.video) return renderVideoLoop(d);
    if(d.image || d.panels) return renderLecFigure(d);
    return '<div id="' + esc(d.id) + '" class="diagram-box' + (d.verticalPadding === 'compact' ? ' diagram-compact' : '') + (d._reviewChanged ? ' review-diagram' + reviewLevelClass(d._reviewChangeLevel) : '') + '"' +
      (d.revealMode ? ' data-reveal-mode="' + esc(d.revealMode) + '"' : '') +
      (d.follow ? ' data-follow="' + esc(d.follow === true ? '1' : String(d.follow)) + '" data-follow-title="' + esc(d.title || '') + '"' : '') + figAspectStyle(d.svg) + (d._reviewChanged ? diagramNote(d, owner) : '') + '>' +
      (d._reviewChanged ? '<span class="review-badge">' + (d._reviewChangeLevel === 'minor' ? '일부 수정' : '전면 수정') + '</span>' : '') +
      // 기본값(illustrative)·미지정에는 딱지가 없다 — 위 kindLabel 주석이 정본.
      (kindLabel[d.kind] ? '<div class="diagram-kind">' + esc(kindLabel[d.kind]) + '</div>' : '') +
      displayMathZero(d.svg) +
      revealBar(d) +
      motionBar(d) +
      spotlightBar(d) +
    '</div>';
  }).join('');
}

// ★★ 조작형 위젯 `diagrams[].widget = {kind, params, caption?}` (신설 2026-11-22, 사용자 「적은 시간으로도 많은 내용을
//   잘 이해시키는게 목적」). 슬라이더 · 수 칸을 바꾸면 그림과 결과 칸이 그 자리에서 다시 그려진다 — 조작할 때만 움직이고
//   전환 효과는 없다(정적 강조 취향). kind 는 닫힌 목록이고 빌드 `buildlib/widgets.py` 의 WIDGET_SPECS 와 같아야 한다
//   (회귀 `test_widget_block_is_declared_and_checked`). 같은 식의 파이썬 판도 거기 있다 — 결과 칸의 `data-raw` 를 그 값과 견준다.
//   못 보는 것: 위젯 SVG 는 빌드 삽화 검사(check_svg)를 안 탄다 — 좌표를 JS 가 매번 새로 내기 때문이다.
var WIDGET_BY_ID = {};
var WIDGET_PLAY_MS = 7000;   // 재생 한 번 왕복(끝 → 끝 → 처음)의 길이 — 결과 칸 숫자를 눈으로 따라갈 수 있는 빠르기(고른 값)
// 음수는 하이픈(-)이 아니라 마이너스 기호(−)로 — 설명문의 「−96 MPa」와 결과 칸이 같은 글자여야 한다(2층 QA 2026-11-23: 「σ = -120.0 MPa」).
//   결과 칸의 data-raw 는 따로 숫자로 실리므로 이 표시 글자는 값 대조에 안 쓰인다.
function wgN(x, d){ if(!isFinite(x)) return '—'; var s = Number(x).toFixed(d == null ? 1 : d); if(/^-0(\.0+)?$/.test(s)) s = s.slice(1); return s.charAt(0) === '-' ? '−' + s.slice(1) : s; }
function wgSub(base, sub){ return base + '<tspan dy="4" font-size="70%">' + sub + '</tspan>'; }
function wgBalanceDy(html){
  var s = String(html == null ? '' : html).replace(/<tspan\b[^>]*>\s*<\/tspan>/g, '');
  if(s.indexOf('dy=') < 0) return s;
  var out = '', cum = 0, inSpan = 0, re = /(<tspan\b[^>]*>|<\/tspan>|[^<]+)/g, m;
  while((m = re.exec(s)) !== null){
    var tok = m[1];
    if(tok.indexOf('<tspan') === 0){
      inSpan++;
      var dm = /\bdy\s*=\s*["']\s*([+-]?\d+(?:\.\d+)?)/.exec(tok);
      if(dm){
        cum += parseFloat(dm[1]);
        out += tok;
      } else if(Math.abs(cum) >= 0.5){
        var rdy = (-cum).toFixed(1).replace(/\.0$/, '');
        cum = 0;
        out += tok.replace(/^<tspan\b/, '<tspan dy="' + rdy + '"');
      } else {
        out += tok;
      }
    } else if(tok === '</tspan>'){
      if(inSpan > 0) inSpan--;
      out += tok;
    } else {
      if(inSpan === 0 && tok.length && Math.abs(cum) >= 0.5 && tok.trim().length > 0){
        var rdy2 = (-cum).toFixed(1).replace(/\.0$/, '');
        cum = 0;
        out += '<tspan dy="' + rdy2 + '">' + tok + '</tspan>';
      } else {
        out += tok;
      }
    }
  }
  return out;
}
function wgRunW(html, fs){
  var total = 0, scale = 1, stack = [], re = /<[^>]+>|[^<]+/g, m;
  while((m = re.exec(String(html == null ? '' : html))) !== null){
    var tok = m[0];
    if(tok.charAt(0) !== '<'){
      var plain = tok.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
      for(var i = 0; i < plain.length; i++){
        var ch = plain.charAt(i), code = ch.charCodeAt(0);
        if(code >= 0x3000) total += 0.96 * fs * scale;
        else if(' ilItfrj1.,:;|!()[]'.indexOf(ch) >= 0) total += 0.34 * fs * scale;
        else if('WMm@%'.indexOf(ch) >= 0) total += 0.78 * fs * scale;
        else total += 0.56 * fs * scale;
      }
    } else if(tok.indexOf('</') === 0){
      scale = stack.length ? stack.pop() : 1;
    } else if(tok.slice(-2) !== '/>'){
      stack.push(scale);
      var pm = /font-size\s*=\s*["']\s*(\d+(?:\.\d+)?)%/.exec(tok);
      if(pm) scale = parseFloat(pm[1]) / 100;
    }
  }
  return total;
}
function wgFracWidth(numHtml, denHtml, fs){
  return Math.max(wgRunW(numHtml, fs), wgRunW(denHtml, fs)) + fs * 0.44;
}
function wgFrac(x, y, numHtml, denHtml, cls, opt){
  opt = opt || {};
  var small = !!(opt.small || /(?:^|\s)wg-s(?:\s|$)/.test(cls || ''));
  // CSS .wg-t와 .wg-s가 SVG font-size 속성보다 우선한다. 실제 글자 크기로 폭과 행간을 잰다.
  var fs = Math.max(opt.fs || 0, small ? 13 : 15.5);
  var axisY = opt.isAxis ? y : (y - fs * 0.34);
  var num = wgBalanceDy(numHtml), den = wgBalanceDy(denHtml);
  var w = wgFracWidth(num, den, fs);
  var anchor = opt.anchor || 'middle';
  var cx = anchor === 'start' ? x + w / 2 : (anchor === 'end' ? x - w / 2 : x);
  var tCls = 'wg-t' + (cls ? ' ' + cls : '');
  var barCls = (cls && cls.indexOf('wg-hit') >= 0) ? 'wg-hi' : (cls && cls.indexOf('wg-sub') >= 0) ? 'wg-ax' : 'wg-ln';
  var barW = Math.max(1.1, fs * 0.085);
  var numHasSub = /dy\s*=\s*["']\s*[1-9]/.test(num);
  var numY = axisY - fs * (numHasSub ? 0.56 : 0.39);
  var denY = axisY + fs * 1.10;
  return '<g class="frac">' +
    '<text x="' + cx.toFixed(1) + '" y="' + numY.toFixed(1) + '" class="' + tCls + '" font-size="' + fs.toFixed(1) + '" text-anchor="middle">' + num + '</text>' +
    '<line x1="' + (cx - w / 2).toFixed(1) + '" y1="' + axisY.toFixed(1) + '" x2="' + (cx + w / 2).toFixed(1) + '" y2="' + axisY.toFixed(1) + '" class="' + barCls + '" stroke-width="' + barW.toFixed(2) + '" stroke-linecap="butt"/>' +
    '<text x="' + cx.toFixed(1) + '" y="' + denY.toFixed(1) + '" class="' + tCls + '" font-size="' + fs.toFixed(1) + '" text-anchor="middle">' + den + '</text>' +
  '</g>';
}
function wgMathLine(x, y, parts, cls, anchor, opt){
  opt = opt || {};
  var small = !!(opt.small || /(?:^|\s)wg-s(?:\s|$)/.test(cls || ''));
  var baseFs = opt.baseFs || (small ? 13 : 15.5);
  var fracFs = Math.max(opt.fs || 0, small ? 13 : 15.5);
  var gap = opt.gap != null ? opt.gap : 5;
  var items = parts.map(function(it){
    if(Array.isArray(it)){
      var fw = wgFracWidth(it[0], it[1], fracFs);
      return {f: true, num: it[0], den: it[1], w: fw + gap * 2, fw: fw};
    }
    var str = String(it == null ? '' : it);
    var plain = str.replace(/<[^>]+>/g, '');
    var leadSp = plain.length - plain.replace(/^\s+/, '').length;
    var lead = leadSp ? wgRunW(plain.slice(0, leadSp), baseFs) : 0;
    return {f: false, html: str, w: wgRunW(str, baseFs), lead: lead};
  });
  var total = 0;
  items.forEach(function(it){ total += it.w; });
  var anc = anchor || 'middle';
  var cur = anc === 'middle' ? x - total / 2 : (anc === 'end' ? x - total : x);
  var axisY = y - baseFs * 0.34;
  var out = '';
  items.forEach(function(it){
    if(it.f){
      out += wgFrac(cur + it.w / 2, axisY, it.num, it.den, cls, {fs: fracFs, isAxis: true, anchor: 'middle'});
    } else if(it.html.replace(/<[^>]+>/g, '').trim().length){
      out += wgText(cur + it.lead, y, it.html.replace(/^\s+|\s+$/g, ''), cls, 'start');
    }
    cur += it.w;
  });
  return out;
}
function wgText(x, y, html, cls, anchor){ return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" class="wg-t' + (cls ? ' ' + cls : '') + '" text-anchor="' + (anchor || 'middle') + '">' + wgBalanceDy(html) + '</text>'; }
function wgLine(x1, y1, x2, y2, cls){ return '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" class="' + cls + '"/>'; }
function wgPoly(pts, cls){ return '<polyline points="' + pts.map(function(q){ return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" class="' + cls + '"/>'; }
function wgDot(x, y, r, cls){ return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r + '" class="' + cls + '"/>'; }
// 화살표 — 끝(x2,y2)에 채운 삼각 촉
function wgArrow(x1, y1, x2, y2, cls){
  var dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / L, uy = dy / L, h = Math.min(9, L * 0.6), w = h / 2;
  var bx = x2 - ux * h, by = y2 - uy * h;
  return wgLine(x1, y1, bx, by, cls) + '<path d="M' + x2.toFixed(1) + ' ' + y2.toFixed(1) + ' L' + (bx - uy * w).toFixed(1) + ' ' + (by + ux * w).toFixed(1) +
    ' L' + (bx + uy * w).toFixed(1) + ' ' + (by - ux * w).toFixed(1) + ' Z" class="' + cls + ' wg-head"/>';
}
function wgFracHtml(num, den){
  return '<span class="wg-frac" style="display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;line-height:1.06;margin:0 0.14em;font-size:0.9em"><span class="wg-fnum" style="display:block;padding:0 0.2em 0.08em;border-bottom:1.25px solid currentColor;text-align:center">' + num + '</span><span class="wg-fden" style="display:block;padding:0.08em 0.2em 0;text-align:center">' + den + '</span></span>';
}
function isV26Viewer(){
  return (typeof window !== 'undefined' && !!window.__V26_VIEWER) ||
    (typeof document !== 'undefined' && typeof document.getElementById === 'function' && !!document.getElementById('chapterMain'));
}
function wgOut(rows){
  return rows.map(function(r){
    return '<span class="wg-o"><span class="wg-ok">' + r[0] + '</span> <b data-v="' + r[1] + '" data-raw="' + r[2] + '">' + r[3] + '</b>' + (r[4] ? ' ' + r[4] : '') + '</span>';
  }).join('');
}
// ── 모어원: 요소를 θ 만큼 돌리면 원 위 점이 2θ 만큼 같은 방향(반시계)으로 돈다. τ 축은 아래가 양(표준 역학 부호 규약).
//   요소의 화살 길이는 응력 크기에 비례한다(가장 큰 주응력 크기 · 반지름 중 큰 값이 36 px).
function wgMohr(p){
  var avg = (p.sx + p.sy) / 2, half = (p.sx - p.sy) / 2, R = Math.sqrt(half * half + p.txy * p.txy);
  var t2 = p.theta * Math.PI / 90, sx1 = avg + half * Math.cos(t2) + p.txy * Math.sin(t2), txy1 = -half * Math.sin(t2) + p.txy * Math.cos(t2);
  var sy1 = p.sx + p.sy - sx1, thp = R > 1e-9 ? ((Math.atan2(p.txy, half) * 90 / Math.PI) % 180 + 180) % 180 : NaN;
  var smax = Math.max(Math.abs(avg) + R, R, 1e-9);
  function len(v){ return 36 * Math.abs(v) / smax; }
  // 요소(왼쪽) — 화면 y 가 아래라 반시계 θ 는 rotate(-θ)
  var ex = 130, ey = 150, hs = 34, th = -p.theta * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
  function rot(u, v){ return [ex + u * c - v * s, ey + u * s + v * c]; }   // u: x1 쪽, v: 화면 아래(= −y1)
  var sq = [rot(-hs, -hs), rot(hs, -hs), rot(hs, hs), rot(-hs, hs)];
  var g = wgLine(ex - 110, ey, ex + 110, ey, 'wg-ax wg-dash') + wgLine(ex, ey + 110, ex, ey - 110, 'wg-ax wg-dash') +
    wgText(ex + 116, ey + 5, 'x', 'wg-sub', 'start') + wgText(ex, ey - 116, 'y', 'wg-sub');
  g += '<path d="M' + sq.map(function(q){ return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' L') + ' Z" class="wg-el"/>';
  // 네 면의 응력: x1 면(±u) 은 σx1 · τ, y1 면(±v) 은 σy1 · τ — 인장이면 밖으로, 양의 전단은 양의 면에서 양의 축 쪽
  function face(nu, nv, sig, tau){
    var out = '', base = hs + 4, n0 = rot(nu * base, nv * base), n1 = rot(nu * (base + len(sig)), nv * (base + len(sig)));
    if(len(sig) > 1.5) out += sig >= 0 ? wgArrow(n0[0], n0[1], n1[0], n1[1], 'wg-ink') : wgArrow(n1[0], n1[1], n0[0], n0[1], 'wg-ink');
    // 전단: 면 위(면에서 6 px 밖)에 면을 따라. x1 면의 +τ 는 +y1(= −v), y1 면의 +τ 는 +x1(= +u). 음의 면은 반대
    //   면 가운데에서 6 px 비켜 시작해 촉이 만나는 모서리 쪽 반에만 둔다 — 가운데를 걸치면 수직응력 화살과 겹친다(사용자 2026-11-22
    //   「주응력 쪽이랑 전단이랑 겹쳐놨냐 여태 전단은 모서리 끝점에 가깝게」, 정지 그림 svg_tbfig.stress_element 와 같은 꼴).
    //   길이는 τ_max(= R) 대비 26 px — 수직응력 눈금(σ 최대 기준)을 쓰면 τ 40 이 7 px 라 촉만 보였다. 최대 26 + 6 = 32 < 반폭 34.
    //   못 보는 것: 전단과 수직 화살의 길이 눈금이 다르다(둘 사이 크기 비교는 아래 수치 칸으로).
    var off = hs + 6, sgn = (nu > 0 || nv < 0) ? 1 : -1, L = R > 0 ? 26 * Math.abs(tau) / R : 0, d;   // 양의 면: +x1 면(nu > 0) · +y1 면(화면 위, nv < 0)
    if(L > 3){
      var a0, a1;
      if(nu !== 0){ d = -sgn * (tau >= 0 ? 1 : -1); a0 = rot(nu * off, d * 6); a1 = rot(nu * off, d * (6 + L)); }
      else { d = sgn * (tau >= 0 ? 1 : -1); a0 = rot(d * 6, nv * off); a1 = rot(d * (6 + L), nv * off); }
      out += wgArrow(a0[0], a0[1], a1[0], a1[1], 'wg-hi');
    }
    return out;
  }
  g += face(1, 0, sx1, txy1) + face(-1, 0, sx1, txy1) + face(0, -1, sy1, txy1) + face(0, 1, sy1, txy1);
  // x₁ 축은 +x₁ 면 수직응력 화살 끝(38 + 36 = 74 px) 바깥에서만 — 가운데부터 그으면 그 화살과 겹쳤다(제미나이 G2C-CRIT-017).
  //   글자는 축에서 요소 위쪽(v = −14)으로 비켜 θ = 0 의 x · θ = 90° 의 y 글자와 안 붙게
  var ax0 = rot(78, 0), ax1 = rot(100, 0), lx1 = rot(104, -14);
  g += wgArrow(ax0[0], ax0[1], ax1[0], ax1[1], 'wg-ax') + wgText(lx1[0], lx1[1] + 5, wgSub('x', '1'), 'wg-sub');
  g += wgText(ex, 290, 'θ = ' + wgN(p.theta, 0) + '°', 'wg-hit');
  // 원(오른쪽)
  var lo = Math.min(avg - R, 0), hi = Math.max(avg + R, 0), span = (hi - lo) || 1, rr = R || 1;
  var k = Math.min(290 / span, 110 / rr), ox = 305 + (310 - span * k) / 2, oy = 150;
  function X(sig){ return ox + (sig - lo) * k; } function Y(tau){ return oy + tau * k; }
  g += wgArrow(290, oy, 632, oy, 'wg-ax') + wgText(628, oy - 10, 'σ', 'wg-sub');
  if(lo <= 0 && 0 <= hi) g += wgArrow(X(0), 30, X(0), 278, 'wg-ax') + wgText(X(0) + 12, 280, 'τ', 'wg-sub', 'start');
  g += '<circle cx="' + X(avg).toFixed(1) + '" cy="' + oy + '" r="' + (R * k).toFixed(1) + '" class="wg-ln wg-nofill"/>';
  var pA = [X(p.sx), Y(p.txy)], pP = [X(sx1), Y(txy1)], pQ = [X(sy1), Y(-txy1)];
  g += wgLine(pQ[0], pQ[1], pP[0], pP[1], 'wg-hi');
  var a0 = Math.atan2(-(pA[1] - oy), pA[0] - X(avg)), ar = Math.max(14, R * k * 0.35);
  if(p.theta > 0.5 && R > 0){
    var a1 = a0 + t2, big = t2 > Math.PI ? 1 : 0;
    // θ = 180° 면 2θ = 360° — 시작점 = 끝점인 호는 SVG 가 안 그린다(제미나이 G2C-CRIT-017) → 온 원으로
    if(t2 > 2 * Math.PI - 0.02) g += '<circle cx="' + X(avg).toFixed(1) + '" cy="' + oy + '" r="' + ar.toFixed(1) + '" class="wg-hi wg-nofill"/>';
    else g += '<path d="M' + (X(avg) + ar * Math.cos(a0)).toFixed(1) + ' ' + (oy - ar * Math.sin(a0)).toFixed(1) + ' A' + ar.toFixed(1) + ' ' + ar.toFixed(1) +
      ' 0 ' + big + ' 0 ' + (X(avg) + ar * Math.cos(a1)).toFixed(1) + ' ' + (oy - ar * Math.sin(a1)).toFixed(1) + '" class="wg-hi wg-nofill"/>';
    var am = a0 + t2 / 2;
    // 2θ 글자가 P–Q 선(지름 꼴) 위에 얹히면(θ = 180° 에서 A 의 반대쪽) 선의 수직 방향으로 16 px 비킨다
    var lx = X(avg) + (ar + 16) * Math.cos(am), ly = oy - (ar + 16) * Math.sin(am), dxl = pP[0] - pQ[0], dyl = pP[1] - pQ[1], dl = Math.sqrt(dxl * dxl + dyl * dyl);
    if(dl > 1){
      var nx = -dyl / dl, ny = dxl / dl, sd = (lx - pQ[0]) * nx + (ly - pQ[1]) * ny;
      if(Math.abs(sd) < 16){ var sg = sd >= 0 ? 1 : -1; lx += nx * sg * (16 - Math.abs(sd)); ly += ny * sg * (16 - Math.abs(sd)); }
    }
    g += wgText(lx, ly + 5, '2θ', 'wg-hit');
  }
  // 점 이름은 중심에서 바깥쪽(반지름 방향)으로 16 px — 가로축 끝의 σ 글자와 안 겹치게
  function rad(q, dist){
    var ux = q[0] - X(avg), uy = q[1] - oy, n = Math.sqrt(ux * ux + uy * uy);
    if(n < 1e-6) return [Math.min(614, q[0]), q[1] - 14];
    return [Math.min(616, Math.max(296, q[0] + ux / n * dist)), q[1] + uy / n * dist + 5];
  }
  var lA = rad(pA, 16), lP = rad(pP, 18);
  // P 가 A 자리(θ = 0 · 180°)면 두 이름이 겹친다 — 「A = P」 하나로(제미나이 G2C-CRIT-017)
  var same = Math.hypot(pP[0] - pA[0], pP[1] - pA[1]) < 14;
  g += wgDot(pA[0], pA[1], 4, 'wg-dot') + (same ? '' : wgText(lA[0], lA[1], 'A', 'wg-sub'));
  g += wgDot(pP[0], pP[1], 5.5, 'wg-dothi') + wgText(lP[0], lP[1], same ? 'A = P' : 'P', 'wg-hit');
  g += wgDot(X(avg), oy, 3, 'wg-dot') + wgText(X(avg), oy + 20, 'C', 'wg-sub');
  return {svg: '<svg viewBox="0 0 640 300" role="img" aria-label="왼쪽은 θ 만큼 돌린 응력 요소, 오른쪽은 모어원과 그 면의 점 P">' + g + '</svg>',
    out: wgOut([
      ['σ<sub>x1</sub>', 'sx1', sx1, wgN(sx1), 'MPa'], ['τ<sub>x1y1</sub>', 'txy1', txy1, wgN(txy1), 'MPa'], ['σ<sub>y1</sub>', 'sy1', sy1, wgN(sy1), 'MPa'],
      ['σ<sub>1</sub>', 's1', avg + R, wgN(avg + R), 'MPa'], ['σ<sub>2</sub>', 's2', avg - R, wgN(avg - R), 'MPa'], ['τ<sub>max</sub>', 'tmax', R, wgN(R), 'MPa'],
      ['θ<sub>p1</sub>', 'thp', thp, isFinite(thp) ? wgN(thp) : '모든 각', isFinite(thp) ? '°' : '']])};
}
// ── 보 위 집중하중: 핀 A(x = 0) · 롤러 B(x = L) · B 너머 내민 길이 c. 하중 자리 a 를 옮기면 반력 · 전단력 · 굽힘모멘트
//   (· 처짐곡선) 이 함께 바뀐다. 처짐은 맥컬리 꼴 EI·v = R_A x³/6 − P⟨x−a⟩³/6 + R_B⟨x−L⟩³/6 + C₁x, v(0) = v(L) = 0.
//   세 선도의 세로 축척은 a 와 무관하게 고정한다 — 하중이 받침 쪽으로 갈수록 줄어드는 것이 보인다.
function wgBeam(p){
  var L = p.L, c = p.c, LT = L + c, P = p.P, a = p.a, EI = p.EI, RB = P * a / L, RA = P - RB, defl = !!p.deflection;
  function mac(x, x0){ return x > x0 ? x - x0 : 0; }
  function V(x){ return RA - (x > a ? P : 0) + (x > L ? RB : 0); }
  function M(x){ return RA * x - P * mac(x, a) + RB * mac(x, L); }
  var C1 = -(RA * L * L * L / 6 - P * Math.pow(mac(L, a), 3) / 6) / L;
  function d(x){ return -(RA * x * x * x / 6 - P * Math.pow(mac(x, a), 3) / 6 + RB * Math.pow(mac(x, L), 3) / 6 + C1 * x) / EI * 1000; }   // 아래 양수, mm
  var N = 600, xs = [], i;
  for(i = 0; i <= N; i++) xs.push(LT * i / N);
  [a, L].forEach(function(x){ xs.push(x); }); xs.sort(function(u, v){ return u - v; });
  var Mx = 0, xM = 0, dx = 0, xd = 0;
  xs.forEach(function(x){ var m = M(x); if(Math.abs(m) > Math.abs(Mx) + 1e-12){ Mx = m; xM = x; } var dd = d(x); if(Math.abs(dd) > Math.abs(dx) + 1e-12){ dx = dd; xd = x; } });
  var x0 = 70, x1 = 590, W = x1 - x0, H = defl ? 364 : 290;   // 처짐 최저 290 + 40, 그 아래 δ_max 글자 +22 → 352 < 364 · 처짐 없으면 음모멘트 바닥 230 + 50 = 280 < 290
  function X(x){ return x0 + x / LT * W; }
  var g = '<rect x="' + x0 + '" y="56" width="' + W + '" height="10" class="wg-beam"/>' +
    '<path d="M' + x0 + ' 66 L' + (x0 - 9) + ' 80 L' + (x0 + 9) + ' 80 Z" class="wg-ln wg-nofill"/>' +
    '<circle cx="' + X(L).toFixed(1) + '" cy="73" r="6.5" class="wg-ln wg-nofill"/>' + wgText(x0 - 18, 64, 'A', 'wg-sub') + wgText(X(L) + (c > 0 ? 0 : 18), c > 0 ? 98 : 64, 'B', 'wg-sub');
  g += wgArrow(X(a), 12, X(a), 54, 'wg-hi') + wgText(X(a) + (a > LT * 0.8 ? -10 : 10), 28, 'P', 'wg-hit', a > LT * 0.8 ? 'end' : 'start');
  // 전단력 선도(양을 위로)
  //   |V| 최대는 P 또는 (내민 끝 하중일 때) |R_A| = P·c/L — c > L 이면 28/P 눈금이 선도를 밖으로 밀었다(제미나이 G2C-CRIT-017)
  var vy = 136, vk = 28 / (P * Math.max(1, c / L)), vp = [];
  xs.forEach(function(x, j){ if(j) vp.push([X(x), vy - V(x - 1e-9) * vk]); vp.push([X(x), vy - V(x + 1e-9) * vk]); });
  vp[0] = [X(0), vy - V(1e-9) * vk]; vp.push([X(LT), vy]);
  g += wgLine(x0, vy, x1, vy, 'wg-ax') + wgText(x0 - 14, vy + 5, 'V', 'wg-sub', 'end') +
    '<path d="M' + x0 + ' ' + vy + ' L' + vp.map(function(q){ return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' L') + ' Z" class="wg-area"/>';
  // 굽힘모멘트 선도(양을 위로) — 축척은 내민 길이를 넣은 최대 가능 크기 max(PL/4, Pc)
  var my = 230, mk = 50 / Math.max(P * L / 4, P * c), mp = [];
  xs.forEach(function(x){ mp.push([X(x), my - M(x) * mk]); });
  g += wgLine(x0, my, x1, my, 'wg-ax') + wgText(x0 - 14, my + 5, 'M', 'wg-sub', 'end') +
    '<path d="M' + x0 + ' ' + my + ' L' + mp.map(function(q){ return q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' L') + ' Z" class="wg-area"/>' +
    wgText(Math.min(Math.max(X(xM), x0 + 4), x1 - 4), Mx >= 0 ? my - Mx * mk - 8 : my - 8, wgN(Mx, 2) + ' kN·m', 'wg-hit', X(xM) < x0 + 60 ? 'start' : X(xM) > x1 - 60 ? 'end' : 'middle');   // 음모멘트는 축 위에 — 아래 끝 +20 이면 270 밖 · 처짐 축과 겹쳤다
  if(defl){
    var dy = 290, dref = Math.max(P * L * L * L / (48 * EI), P * c * c * LT / (3 * EI)) * 1000, dk = 40 / dref;
    g += wgLine(x0, dy, x1, dy, 'wg-ax wg-dash') + wgText(x0 - 14, dy + 5, 'δ', 'wg-sub', 'end') +
      wgPoly(xs.map(function(x){ return [X(x), dy + d(x) * dk]; }), 'wg-ln wg-nofill wg-thick') +
      wgDot(X(xd), dy + dx * dk, 4.5, 'wg-dothi') + wgText(X(xd), dy + dx * dk + (dx >= 0 ? 22 : -10), wgSub('δ', 'max'), 'wg-hit');
  }
  var rows = [['R<sub>A</sub>', 'RA', RA, wgN(RA, 2), 'kN'], ['R<sub>B</sub>', 'RB', RB, wgN(RB, 2), 'kN'],
    ['|M| 최대', 'Mext', Mx, wgN(Mx, 2), 'kN·m'], ['그 자리 x', 'xM', xM, wgN(xM, 2), 'm']];
  if(defl) rows = rows.concat([['δ<sub>D</sub>(하중점)', 'dD', d(a), wgN(d(a), 2), 'mm'], ['δ<sub>max</sub>', 'dmax', dx, wgN(dx, 2), 'mm'], ['그 자리 x', 'xmax', xd, wgN(xd, 2), 'm']]);
  return {svg: '<svg viewBox="0 0 640 ' + H + '" role="img" aria-label="보에 걸린 집중하중과 그에 따른 전단력 선도, 굽힘모멘트 선도' + (defl ? ', 처짐곡선' : '') + '">' + g + '</svg>',
    out: wgOut(rows) + (defl ? '<span class="wg-o wg-ok">δ 는 아래가 양</span>' : '')};
}
// ── 직렬 RLC 계단 응답: 저항을 바꾸면 감쇠비 ζ = (R/2)√(C/L) 와 커패시터 전압 응답 · 극점 자리가 함께 바뀐다.
function wgRlcBase(p){ var L = p.L * 1e-3, C = p.C * 1e-6; return {wn: 1 / Math.sqrt(L * C), z: p.R / 2 * Math.sqrt(C / L), Rc: 2 * Math.sqrt(L / C)}; }
function wgRlc(p){
  var b = wgRlcBase(p), wn = b.wn, z = b.z, crit = Math.abs(z - 1) < 1e-9, undamped = z < 1e-9, under = !crit && z < 1;
  function y(t){
    if(crit) return 1 - Math.exp(-wn * t) * (1 + wn * t);
    if(under){ var wd = wn * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * wn * t) * (Math.cos(wd * t) + z / Math.sqrt(1 - z * z) * Math.sin(wd * t)); }
    var q = Math.sqrt(z * z - 1), p1 = -wn * (z - q), p2 = -wn * (z + q);
    return 1 + (p2 * Math.exp(p1 * t) - p1 * Math.exp(p2 * t)) / (p1 - p2);
  }
  var T = 4 * 2 * Math.PI / wn, x0 = 60, x1 = 400, y0 = 250, yk = 100;   // 가로: 고유 주기 4개 · 세로 2 가 위 끝(초과 100%)
  function X(t){ return x0 + t / T * (x1 - x0); } function Y(v){ return y0 - v * yk; }
  var g = wgArrow(x0, y0, x1 + 18, y0, 'wg-ax') + wgArrow(x0, y0 + 6, x0, 26, 'wg-ax') + wgText(x1 + 12, y0 + 22, 't', 'wg-sub') +
    wgFrac(x0 + 18, 34, wgSub('v', 'C'), 'V', 'wg-sub', {anchor: 'start'}) + wgLine(x0, Y(1), x1, Y(1), 'wg-ax wg-dash') + wgText(x0 - 8, Y(1) + 5, '1', 'wg-sub', 'end') +
    wgText(x0 - 8, Y(2) + 5, '2', 'wg-sub', 'end') + wgLine(x0 - 4, Y(2), x0 + 4, Y(2), 'wg-ax');
  var pts = [];
  for(var i = 0; i <= 240; i++){ var t = T * i / 240; pts.push([X(t), Y(y(t))]); }
  g += wgPoly(pts, 'wg-hi wg-nofill wg-thick');
  var kind = crit ? '임계감쇠' : (undamped ? '무감쇠' : (under ? '부족감쇠' : '과감쇠'));
  var os = under ? (undamped ? 100 : 100 * Math.exp(-Math.PI * z / Math.sqrt(1 - z * z))) : 0;
  var tp = under ? Math.PI / (wn * Math.sqrt(1 - z * z)) * 1000 : NaN;
  if(under && tp / 1000 <= T) g += wgDot(X(tp / 1000), Y(1 + os / 100), 4.5, 'wg-dothi');
  // 극점(오른쪽) — ω_n 으로 나눈 s 평면. 부족감쇠면 단위원 위 짝, 과감쇠면 실수축 위 둘
  var cx = 590, cy = 140, pk = 34, re0 = 445;
  function PX(re){ return Math.max(re0, cx + re * pk); } function PY(im){ return cy - im * pk; }
  g += wgArrow(re0, cy, 632, cy, 'wg-ax') + wgArrow(cx, cy + 62, cx, cy - 66, 'wg-ax') + wgText(628, cy + 20, 'Re', 'wg-sub', 'end') + wgText(cx + 6, cy - 54, 'Im', 'wg-sub', 'start') +
    '<path d="M' + cx + ' ' + (cy - pk) + ' A' + pk + ' ' + pk + ' 0 0 0 ' + cx + ' ' + (cy + pk) + '" class="wg-ax wg-dash wg-nofill"/>' + wgText(cx - pk - 4, cy + 18, '−1', 'wg-sub', 'end') +
    wgMathLine(538, 64, ['극점 ', ['s', wgSub('ω', 'n')]], 'wg-sub', 'middle');
  var poles = crit ? [[-1, 0], [-1, 0]] : (under ? [[-z, Math.sqrt(1 - z * z)], [-z, -Math.sqrt(1 - z * z)]] : [[-z + Math.sqrt(z * z - 1), 0], [-z - Math.sqrt(z * z - 1), 0]]);
  var clampedPole = null;
  poles.forEach(function(q){
    if(cx + q[0] * pk < re0){ clampedPole = q[0]; return; }
    var X0 = PX(q[0]), Y0 = PY(q[1]);
    g += wgLine(X0 - 5, Y0 - 5, X0 + 5, Y0 + 5, 'wg-hi wg-thick') + wgLine(X0 - 5, Y0 + 5, X0 + 5, Y0 - 5, 'wg-hi wg-thick');
  });
  if(clampedPole !== null) g += wgText(re0 + 4, cy - 12, '← ' + wgN(clampedPole, 2), 'wg-hit wg-s', 'start');
  g += wgText(400, 44, 'ζ = ' + wgN(z, 3) + ', ' + kind, 'wg-hit', 'end');
  return {svg: '<svg viewBox="0 0 640 280" role="img" aria-label="직렬 RLC 회로에 계단 전압을 넣었을 때 커패시터 전압의 시간 응답과 극점 자리">' + g + '</svg>',
    out: wgOut([
      ['ζ', 'zeta', z, wgN(z, 3), ''], ['갈래', 'kind', kind, kind, ''], ['ω<sub>n</sub>', 'wn', wn, wgN(wn, 0), 'rad/s'], ['임계 저항 R<sub>c</sub>', 'Rc', b.Rc, wgN(b.Rc, 1), 'Ω'],
      ['초과', 'overshoot', os, wgN(os, 1), '%'], ['첫 봉우리', 'tpeak', tp, under ? wgN(tp, 3) : '없음', under ? 'ms' : '']])};
}
// ── 직렬 RLC 주파수 응답: 입력 주파수 비 r = ω/ω_n 을 옮기면 크기 곡선 위 점과 정상상태 출력 파형(진폭 |H| · 위상 ∠H)이 함께 바뀐다.
//   H(jω) = 1/(1 − r² + j2ζr) — 본문 전달함수를 ω_n · ζ 로 쓴 꼴.
function wgRlcFreq(p){ var b = wgRlcBase(p); return wgFreqDraw(b.z, b.wn, p.w, p.wmax, 'H', []); }
// 질량–스프링–댐퍼(2026-11-23, 전기전자 ch16 5절): 같은 전달함수 꼴 1/(1 − r² + j2ζr) 에 ω_n = √(k/M) · ζ = c/(2√(Mk)). 그림 · 결과 칸은 직렬 RLC 와 한 함수(wgFreqDraw)를 쓴다.
function wgMsdFreq(p){
  var wn = Math.sqrt(p.k / p.M), z = p.c / (2 * Math.sqrt(p.M * p.k));
  return wgFreqDraw(z, wn, p.w, p.wmax, 'G', [['ω<sub>n</sub>', 'wn', wn, wgN(wn, 1), 'rad/s']]);
}
function wgFreqStep(wmax){
  var step = wgStep(wmax), ticks = wmax / (100 * step);
  return Math.abs(ticks - Math.round(ticks)) < 1e-9 ? step : step / 10;
}
function wgFreqDraw(z, wn, r, wmax, nm, extra){
  function mag(rr){ return 1 / Math.sqrt(Math.pow(1 - rr * rr, 2) + Math.pow(2 * z * rr, 2)); }
  var M = mag(r), ph = -Math.atan2(2 * z * r, 1 - r * r) * 180 / Math.PI;
  var pk = z < Math.SQRT1_2 ? 1 / (2 * z * Math.sqrt(1 - z * z)) : 1, rpk = z < Math.SQRT1_2 ? Math.sqrt(1 - 2 * z * z) : 0;
  var top = Math.max(pk, 1) * 1.15, x0 = 70, x1 = 600, y0 = 150, yk = 110 / top;
  function X(rr){ return x0 + rr / wmax * (x1 - x0); } function Y(m){ return y0 - Math.min(m, top) * yk; }
  var g = wgArrow(x0, y0, x1 + 22, y0, 'wg-ax') + wgArrow(x0, y0 + 4, x0, 22, 'wg-ax') + wgFrac(x1 + 16, y0 + 22, 'ω', wgSub('ω', 'n'), 'wg-sub', {anchor: 'end'}) +
    wgText(x0 + 8, 30, '|' + nm + '|', 'wg-sub', 'start') + wgLine(x0, Y(1), x1, Y(1), 'wg-ax wg-dash') + wgText(x0 - 8, Y(1) + 5, '1', 'wg-sub', 'end') +
    (wmax >= 1 ? wgLine(X(1), y0 - 4, X(1), y0 + 4, 'wg-ax') + wgText(X(1), y0 + 20, '1', 'wg-sub') : '');
  // 높은 공진 봉우리에서도 현재점과 실제 극대점을 표본에 포함한다.
  var grid = [r], i;
  for(i = 0; i <= 300; i++) grid.push(wmax * i / 300);
  if(rpk > 0 && rpk <= wmax){
    grid.push(rpk);
    if(z < 0.08) for(i = -48; i <= 48; i++){
      var rr = rpk + z * i / 8;
      if(rr > 0 && rr < wmax) grid.push(rr);
    }
  }
  var pts = grid.sort(function(a, b){ return a - b; }).map(function(rr){ return [X(rr), Y(mag(rr))]; });
  if(top > 12) g += wgText(x1, 30, '봉우리 ' + wgN(pk, 2) + '배 · 세로축 자동 조절', 'wg-sub', 'end');
  g += wgPoly(pts, 'wg-ln wg-nofill wg-thick') + wgLine(X(r), y0, X(r), Y(M), 'wg-hi wg-dash') + wgDot(X(r), Y(M), 5.5, 'wg-dothi');
  // 아래: 입력 sin(ωt)(옅게) 과 정상상태 출력 |H| sin(ωt + ∠H) — 가로는 입력 주기 2개
  //   아래 파형은 둘 중 큰 진폭이 48 px이 되도록 같은 비율로 그린다.
  var by = 260, bk = 48 / Math.max(1, M), inp = [], outp = [];
  for(i = 0; i <= 240; i++){ var u = 2 * i / 240; inp.push([x0 + u / 2 * (x1 - x0), by - Math.sin(2 * Math.PI * u) * bk]); outp.push([x0 + u / 2 * (x1 - x0), by - M * Math.sin(2 * Math.PI * u + ph * Math.PI / 180) * bk]); }
  g += wgLine(x0, by, x1, by, 'wg-ax') + wgPoly(inp, 'wg-ax wg-dash') + wgPoly(outp, 'wg-hi wg-nofill wg-thick') +
    wgText(x0, by - 58, '입력(점선), 출력', 'wg-sub', 'start');
  return {svg: '<svg viewBox="0 0 640 316" role="img" aria-label="크기 곡선 위의 현재 주파수 점과, 그 주파수의 입력 · 출력 파형">' + g + '</svg>',
    out: wgOut([
      [wgFracHtml('ω', 'ω<sub>n</sub>'), 'r', r, wgN(r, Math.abs(r * 100 - Math.round(r * 100)) < 1e-9 ? 2 : 3), ''], ['ω', 'w', r * wn, Number((r * wn).toPrecision(4)).toString(), 'rad/s'], ['|' + nm + '|', 'mag', M, wgN(M, 3), ''], ['∠' + nm, 'phase', ph, wgN(ph, 1), '°'],
      ['ζ', 'zeta', z, wgN(z, 3), ''], ['봉우리 |' + nm + '|', 'peak', pk, wgN(pk, 3), ''], ['그 자리 ' + wgFracHtml('ω', 'ω<sub>n</sub>'), 'rpeak', rpk, wgN(rpk, 3), '']].concat(extra))};
}
// ── 온도 변화 봉: ΔT 를 올리면 한쪽 고정 봉은 δ = αΔT·L 만큼 자유롭게 늘고(σ = 0), 양 끝 고정 봉은 늘지 못해 σ = −EαΔT 가 쌓인다.
//   늘음은 슬라이더 끝(ΔT_max)에서 봉 길이의 10 % 로 보이게 과장한다(배율 글은 안 띄움 — 사용자 2026-11-22 「누가봐도 당연히 과장」). 양 끝 봉의 진하기는 |σ| 에 비례한다.
function wgThermal(p){
  var a = p.alpha * 1e-6, d = a * p.dT * p.L, sg = -p.E * 1e3 * a * p.dT, sgMax = p.E * 1e3 * a * p.dTmax || 1e-9;
  var exag = 0.1 / (a * p.dTmax), Lb = 300, gx = d / p.L * Lb * exag, x0 = 40;
  var g = wgText(x0, 24, '정정 — 한쪽만 고정', 'wg-hit', 'start') +
    '<rect x="30" y="40" width="10" height="60" class="wg-beam"/>' +
    '<rect x="' + x0 + '" y="55" width="' + (Lb + gx).toFixed(1) + '" height="30" class="wg-area"/>' +
    wgLine(x0 + Lb, 48, x0 + Lb, 92, 'wg-ax wg-dash') +
    wgText(x0, 120, 'δ = ' + wgN(d, 2) + ' mm,  σ = 0', 'wg-t', 'start');
  g += wgText(x0, 164, '부정정 — 양 끝 고정', 'wg-hit', 'start') +
    '<rect x="30" y="180" width="10" height="60" class="wg-beam"/><rect x="' + (x0 + Lb) + '" y="180" width="10" height="60" class="wg-beam"/>' +
    '<rect x="' + x0 + '" y="195" width="' + Lb + '" height="30" class="wg-comp" style="fill-opacity:' + (0.12 + 0.88 * Math.abs(sg) / sgMax).toFixed(3) + '"/>';
  // 벽이 봉을 미는 힘 — 벽에서 봉 안쪽으로(압축). 바깥을 향하면 인장으로 읽혔다(제미나이 G2C-CRIT-017)
  if(p.dT > 0){ g += wgArrow(x0 + 8, 210, x0 + 40, 210, 'wg-hi') + wgArrow(x0 + Lb - 8, 210, x0 + Lb - 40, 210, 'wg-hi'); }
  g += wgText(x0, 262, 'δ = 0,  σ = ' + wgN(sg, 1) + ' MPa', 'wg-t', 'start') +
    wgText(x0, 288, 'ΔT = ' + wgN(p.dT, 1) + ' °C', 'wg-sub', 'start');
  function panel(top, title, yval, ymax){
    var gx0 = 450, gx1 = 620, gy1 = top + 80;
    function X(t){ return gx0 + t / p.dTmax * (gx1 - gx0); } function Y(v){ return gy1 - v / ymax * 80; }
    return wgText(gx0, top - 8, title, 'wg-sub', 'start') + wgArrow(gx0, gy1, gx1 + 10, gy1, 'wg-ax') + wgLine(gx0, gy1, gx0, top, 'wg-ax') +
      wgLine(gx0, gy1, gx1, Y(yval(p.dTmax)), 'wg-ln wg-thick') + wgLine(X(p.dT), gy1, X(p.dT), Y(yval(p.dT)), 'wg-hi wg-dash') + wgDot(X(p.dT), Y(yval(p.dT)), 5, 'wg-dothi') +
      wgText(gx1, gy1 + 18, 'ΔT', 'wg-sub', 'end');
  }
  g += panel(48, '정정: 늘음 δ (mm)', function(t){ return a * t * p.L; }, a * p.dTmax * p.L || 1e-9);
  g += panel(188, '부정정: 압축응력 |σ| (MPa)', function(t){ return p.E * 1e3 * a * t; }, sgMax);
  return {svg: '<svg viewBox="0 0 640 300" role="img" aria-label="온도를 올릴 때 한쪽 고정 봉은 늘어나고 양 끝 고정 봉은 압축응력이 쌓이며, 오른쪽 두 그래프가 같은 온도에서 늘음과 응력을 준다">' + g + '</svg>',
    out: wgOut([['ΔT', 'dT', p.dT, wgN(p.dT, 1), '°C'], ['δ(정정)', 'delta', d, wgN(d, 2), 'mm'], ['σ(양 끝 고정)', 'sigma', sg, wgN(sg, 1), 'MPa']])};
}
// ── 냉공기표준 브레이턴: 압력비 r 을 올리면 η = 1 − r^(−(k−1)/k) 는 계속 오르지만, 터빈 입구 T₃ 가 묶여 있으면 정미 일(c_p 로 나눈 값)은
//   w = (T₃ − T₄) − (T₂ − T₁) 로 꼭짓점이 있다. 꼭짓점은 T₂ = T₄ = √(T₁T₃), r_opt = (T₃/T₁)^(k/(2(k−1))) (본문 식).
function wgBraytonAt(p, r){ var e = (p.k - 1) / p.k, t2 = p.T1 * Math.pow(r, e), t4 = p.T3 / Math.pow(r, e); return {eta: 1 - Math.pow(r, -e), t2: t2, t4: t4, w: (p.T3 - t4) - (t2 - p.T1)}; }
function wgBrayton(p){
  var s = wgBraytonAt(p, p.r), ropt = Math.pow(p.T3 / p.T1, p.k / (2 * (p.k - 1))), rlim = Math.pow(p.T3 / p.T1, p.k / (p.k - 1)), bwr = s.t2 / p.T3;
  var x0 = 70, x1 = 600, N = 240, etaTop = wgBraytonAt(p, p.rmax).eta * 1.1 || 1, wTop = 0, wMin = 0, i, rr;
  for(i = 0; i <= N; i++){ rr = 1 + (p.rmax - 1) * i / N; var wv = wgBraytonAt(p, rr).w; wTop = Math.max(wTop, wv); wMin = Math.min(wMin, wv); }
  wTop = (wTop * 1.15) || 1;
  var wSpan = Math.max(wTop - Math.min(0, wMin), 1);
  function X(r){ return x0 + (r - 1) / (p.rmax - 1) * (x1 - x0); }
  var ey = 130, ek = 100 / etaTop, wy = 270 - (-Math.min(0, wMin) / wSpan * 100), wk = 100 / wSpan;
  var g = wgArrow(x0, ey, x1 + 20, ey, 'wg-ax') + wgLine(x0, ey, x0, ey - 108, 'wg-ax') + wgText(x0 + 8, ey - 100, 'η', 'wg-sub', 'start') +
    wgArrow(x0, wy, x1 + 20, wy, 'wg-ax') + wgLine(x0, 270, x0, 162, 'wg-ax') + wgMathLine(x0 + 8, 174, [[wgSub('w', 'net'), wgSub('c', 'p')], ' (K)'], 'wg-sub', 'start') +
    wgText(x1 + 22, wy + 20, wgSub('r', 'p'), 'wg-sub', 'start');
  var pe = [], pw = [];
  for(i = 0; i <= N; i++){ rr = 1 + (p.rmax - 1) * i / N; var q = wgBraytonAt(p, rr); if(rr <= rlim) pe.push([X(rr), ey - q.eta * ek]); pw.push([X(rr), wy - q.w * wk]); }
  g += wgPoly(pe, 'wg-ln wg-nofill wg-thick') + wgPoly(pw, 'wg-ln wg-nofill wg-thick');
  if(s.t2 > p.T3) g += wgText(x1, ey - 100, 'T₂ > T₃ (열기관 성립 불가 구간)', 'wg-hit wg-s', 'end');
  if(ropt <= p.rmax){
    var wo = wgBraytonAt(p, ropt).w;
    g += wgLine(X(ropt), ey, X(ropt), wy, 'wg-ax wg-dash') + wgDot(X(ropt), wy - wo * wk, 4.5, 'wg-dot') + wgText(X(ropt) + 8, wy - wo * wk - 8, '꼭짓점 ' + wgN(ropt, 1), 'wg-sub', 'start');
  }
  g += wgLine(X(p.r), ey, X(p.r), wy, 'wg-hi wg-dash') + wgDot(X(p.r), ey - s.eta * ek, 5.5, 'wg-dothi') + wgDot(X(p.r), wy - Math.max(0, s.w) * wk, 5.5, 'wg-dothi') +
    wgText(X(p.r), wy + 20, wgN(p.r, 1), 'wg-hit');
  return {svg: '<svg viewBox="0 0 640 296" role="img" aria-label="브레이턴 사이클의 압력비에 따른 열효율 곡선과 정미 일 곡선 — 효율은 계속 오르고 정미 일은 꼭짓점이 있다">' + g + '</svg>',
    out: wgOut([['r<sub>p</sub>', 'r', p.r, wgN(p.r, 2), ''], ['η', 'eta', s.eta, wgN(s.eta, 3), ''], ['T<sub>2</sub>', 'T2', s.t2, wgN(s.t2, 1), 'K'], ['T<sub>4</sub>', 'T4', s.t4, wgN(s.t4, 1), 'K'],
      ['bwr', 'bwr', bwr, wgN(bwr, 3), ''], [wgFracHtml('w<sub>net</sub>', 'c<sub>p</sub>'), 'wnet', s.w, wgN(s.w, 1), 'K'], ['꼭짓점 r<sub>p</sub>', 'ropt', ropt, wgN(ropt, 1), '']])};
}
// ── 냉공기표준 오토: 압축비 r 을 올리면 η = 1 − r^(1−k) 가 오르고 압축 끝 온도 T₂ = T₁ r^(k−1) 도 함께 오른다(노킹의 벽).
function wgOtto(p){
  var eta = 1 - Math.pow(p.r, 1 - p.k), t2 = p.T1 * Math.pow(p.r, p.k - 1), x0 = 70, x1 = 600, y0 = 200, yk = 160, N = 240, i;
  function X(r){ return x0 + (r - 1) / (p.rmax - 1) * (x1 - x0); } function Y(e){ return y0 - e * yk; }
  var g = wgArrow(x0, y0, x1 + 20, y0, 'wg-ax') + wgLine(x0, y0, x0, Y(1) - 8, 'wg-ax') + wgText(x0 + 8, Y(1) - 4, 'η', 'wg-sub', 'start') + wgText(x1 + 22, y0 + 20, 'r', 'wg-sub', 'start') +
    wgLine(x0, Y(1), x1, Y(1), 'wg-ax wg-dash') + wgText(x0 - 8, Y(1) + 5, '1', 'wg-sub', 'end') + wgText(x0 - 8, Y(0.5) + 5, '0.5', 'wg-sub', 'end') + wgLine(x0 - 4, Y(0.5), x0, Y(0.5), 'wg-ax');
  var pts = [];
  for(i = 0; i <= N; i++){ var rr = 1 + (p.rmax - 1) * i / N; pts.push([X(rr), Y(1 - Math.pow(rr, 1 - p.k))]); }
  g += wgPoly(pts, 'wg-ln wg-nofill wg-thick') + wgLine(X(p.r), y0, X(p.r), Y(eta), 'wg-hi wg-dash') + wgDot(X(p.r), Y(eta), 5.5, 'wg-dothi') +
    // 현재 η 읽음값은 그림 위 오른쪽 고정 칸 — 곡선 · 점선 · 축과 안 겹친다
    wgText(X(p.r), y0 + 20, wgN(p.r, 1), 'wg-hit') + wgText(x1, 20, 'η = ' + wgN(eta, 3), 'wg-hit', 'end');
  return {svg: '<svg viewBox="0 0 640 232" role="img" aria-label="오토 사이클의 압축비에 따른 열효율 곡선과 현재 압축비의 점">' + g + '</svg>',
    out: wgOut([['r', 'r', p.r, wgN(p.r, 2), ''], ['η', 'eta', eta, wgN(eta, 3), ''], [wgFracHtml('T<sub>2</sub>', 'T<sub>1</sub>'), 'T2T1', Math.pow(p.r, p.k - 1), wgN(Math.pow(p.r, p.k - 1), 3), ''],
      ['T<sub>2</sub>', 'T2', t2, wgN(t2, 1), 'K']])};
}
// ── 관 마찰계수: 층류 f = 64/Re(조도 무관), 난류는 Colebrook(f 가 양변에 있어 반복) · Haaland(외재 근사) — 둘 다 교재가 주는 식이다.
//   Re 2300 ~ 4000 은 교재가 식을 주지 않는 전이 구간이라 곡선을 긋지 않고 띠로만 둔다(식을 지어내지 않는다).
function wgColebrook(eD, Re){ var x = 1 / Math.sqrt(0.02), i; for(i = 0; i < 200; i++) x = -2 * Math.log10(eD / 3.7 + 2.51 * x / Re); return 1 / (x * x); }
function wgHaaland(eD, Re){ var x = -1.8 * Math.log10(Math.pow(eD / 3.7, 1.11) + 6.9 / Re); return 1 / (x * x); }
function wgMoody(p){
  // ε/D 는 사양 범위 [0, 0.05] 로 — 음수 · ≥ 3.7 이면 log10 이 NaN 이 되어 그림이 무너진다(제미나이 G2C-CRIT-017).
  //   2026-12-07 보강: 위쪽 레이놀즈 염료 3영역 스트립 + 속도 분포 u(r) 미니 단면(조사 sr_fluids 항목 17),
  //   「먼저 예측 → 공개」 가림(rev = 0 일 때 거친 관 곡선 · 점 · f 수치 숨김), x 축 끌기 손잡이.
  var eD = Math.min(0.05, Math.max(0, isFinite(p.eD) ? p.eD : 0));
  var lre = Math.min(8, Math.max(2.5, isFinite(p.lre) ? p.lre : 5));
  var Re = Math.pow(10, lre), LAM = Math.log10(2300), TUR = Math.log10(4000), lam = lre <= LAM, tur = lre >= TUR, rev = !!p.rev;
  var f = lam ? 64 / Re : (tur ? wgColebrook(eD, Re) : NaN), fh = tur ? wgHaaland(eD, Re) : NaN;
  var finf = eD > 0 ? Math.pow(-2 * Math.log10(eD / 3.7), -2) : NaN;
  var x0 = 70, x1 = 595, yT = 88, yB = 300, l0 = 2.5, l1 = 8, fLo = Math.log10(0.006), fHi = Math.log10(0.3), i;
  var kx = (x1 - x0) / (l1 - l0);
  function X(l){ return x0 + (l - l0) * kx; }
  function Y(v){ return yB - (Math.log10(v) - fLo) / (fHi - fLo) * (yB - yT); }
  var g = '';
  // ── 위쪽: 레이놀즈 염료 3영역 관 스트립(x0..465) + 평균속도 V 로 맞춘 속도 분포 u(r)(492..595)
  var px0 = x0, px1 = 465, py0 = 22, py1 = 54, pyc = 38;
  g += '<rect x="' + px0 + '" y="' + py0 + '" width="' + (px1 - px0) + '" height="' + (py1 - py0) + '" class="wg-band" style="fill-opacity:0.45"/>';
  g += wgLine(px0, py0, px1, py0, 'wg-ln') + wgLine(px0, py1, px1, py1, 'wg-ln');
  if(eD > 0){
    // 벽 거칠기 톱니(시각 과장 — ε/D 크기에 비례, 1 ~ 4.2 px)
    var rh = 1 + 3.2 * Math.pow(eD / 0.05, 0.55), topR = [], botR = [], nr = 36;
    for(i = 0; i <= nr; i++){
      var rx = px0 + (px1 - px0) * i / nr, dy = i % 2 ? rh : 0;
      topR.push([rx, py0 + dy]); botR.push([rx, py1 - dy]);
    }
    g += wgPoly(topR, 'wg-ax wg-thin wg-nofill') + wgPoly(botR, 'wg-ax wg-thin wg-nofill');
  }
  var dye = [], envU = [], envD = [], nd = 90;
  for(i = 0; i <= nd; i++){
    var u = i / nd, dx = px0 + 8 + (px1 - px0 - 16) * u, yOff = 0;
    if(!lam && !tur){
      var frac = (lre - LAM) / (TUR - LAM), burst = u > 0.25 ? Math.sin((u - 0.25) * Math.PI * 1.33) : 0;
      yOff = (3 + 5 * frac) * Math.max(0, burst) * Math.sin(u * 34);
    } else if(tur){
      var spread = Math.min(11.5, 1.5 + 10.5 * Math.pow(u, 0.65));
      yOff = spread * (0.62 * Math.sin(u * 48) + 0.38 * Math.sin(u * 107 + 1.1));
      envU.push([dx, pyc - spread]); envD.push([dx, pyc + spread]);
    }
    dye.push([dx, pyc + yOff]);
  }
  if(tur) g += wgPoly(envU, 'wg-hi wg-thin wg-dash wg-nofill') + wgPoly(envD, 'wg-hi wg-thin wg-dash wg-nofill');
  g += wgDot(px0 + 8, pyc, 2.5, 'wg-dothi') + wgPoly(dye, 'wg-hi wg-nofill' + (lam ? ' wg-thick' : ''));
  var regTxt = lam ? '층류 · 염료 일직선' : (tur ? '난류 · 염료 빠르게 혼합' : '전이 · 간헐적 요동');
  g += wgS(px0, 14, '레이놀즈 염료 관', 'start') + (rev ? wgSH(px1, 14, regTxt, 'end') : wgS(px1, 14, 'Re = ' + wgN(Re, 0), 'end'));
  // 속도 분포 미니 단면(평균속도 V = 42 px 고정 — 층류 최대 2V = 84 px, 난류 1/7법칙 60/49 V ≈ 51.4 px)
  var ux0 = 492, ux1 = 595, vMean = 42, uProf = [];
  g += wgLine(ux0, py0, ux1, py0, 'wg-ln') + wgLine(ux0, py1, ux1, py1, 'wg-ln') + wgLine(ux0, py0, ux0, py1, 'wg-ax');
  g += wgLine(ux0 + vMean, py0 + 1, ux0 + vMean, py1 - 1, 'wg-ax wg-dash wg-thin');
  if(lam || tur){
    for(i = 0; i <= 32; i++){
      var eta = -1 + 2 * i / 32, rr = Math.abs(eta);
      var ratio = lam ? 2 * (1 - rr * rr) : (60 / 49) * Math.pow(Math.max(0, 1 - rr), 1 / 7);
      uProf.push([ux0 + vMean * ratio, pyc + eta * (pyc - py0)]);
    }
    g += wgPoly(uProf, (lam ? 'wg-bl' : 'wg-hi') + ' wg-nofill wg-thick');
  } else {
    g += wgS((ux0 + ux1) / 2, pyc + 4, '?');
  }
  g += wgS((ux0 + ux1) / 2, 14, '속도 분포 u(r)');
  // ── 아래쪽: Moody 선도
  g += '<rect x="' + X(LAM).toFixed(1) + '" y="' + yT + '" width="' + (X(TUR) - X(LAM)).toFixed(1) + '" height="' + (yB - yT) + '" class="wg-band"/>' + wgS((X(LAM) + X(TUR)) / 2, yT + 14, '전이');
  g += wgArrow(x0, yB, x1 + 20, yB, 'wg-ax') + wgLine(x0, yB, x0, yT - 6, 'wg-ax') + wgText(x0 + 8, yT - 5, 'f', 'wg-sub', 'start') + wgText(x1 + 23, yB + 5, 'Re', 'wg-sub', 'start');
  [3, 4, 5, 6, 7, 8].forEach(function(e){ g += wgLine(X(e), yB - 4, X(e), yB + 4, 'wg-ax') + wgText(X(e), yB + 26, '10<tspan dy="-6" font-size="72%">' + e + '</tspan>', 'wg-sub'); });
  [0.01, 0.02, 0.05, 0.1, 0.2].forEach(function(v){ g += wgLine(x0 - 4, Y(v), x0, Y(v), 'wg-ax') + wgText(x0 - 11, Y(v) + 5, String(v), 'wg-sub', 'end'); });
  var pl = [], ps = [], pt = [];
  for(i = 0; i <= 40; i++){ var l = l0 + (LAM - l0) * i / 40; pl.push([X(l), Y(64 / Math.pow(10, l))]); }
  for(i = 0; i <= 120; i++){ var m = TUR + (l1 - TUR) * i / 120, R2 = Math.pow(10, m); ps.push([X(m), Y(wgColebrook(0, R2))]); pt.push([X(m), Y(wgColebrook(eD, R2))]); }
  g += wgPoly(pl, 'wg-ln wg-nofill wg-thick') + wgPoly(ps, 'wg-ax wg-dash wg-nofill');
  g += wgMathLine(X(3.9), yT - 5, ['점선 = 매끈한 관(', ['ε', 'D'], ' = 0)'], 'wg-sub wg-s', 'start');
  g += wgFrac(X(2.92), Y(64 / Math.pow(10, 2.92)) - 13, '64', 'Re', 'wg-sub wg-s', {anchor: 'start'});
  if(rev){
    if(eD > 0 && isFinite(finf)) g += wgLine(X(6.6), Y(finf), x1, Y(finf), 'wg-bl wg-dash wg-thin');
    g += wgPoly(pt, 'wg-ln wg-nofill wg-thick');
    g += wgLine(X(lre), yB, X(lre), tur || lam ? Y(f) : yT, 'wg-hi wg-dash');
    if(tur || lam) g += wgDot(X(lre), Y(f), 5.5, 'wg-dothi') + wgText(x1, yT - 5, 'f = ' + wgN(f, 4), 'wg-hit', 'end');
    else g += wgText(x1, yT - 5, '전이 (식 없음)', 'wg-hit', 'end');
  } else {
    g += wgLine(X(lre), yB, X(lre), yT + 20, 'wg-hi wg-dash');
    g += wgSH(x1, yT - 5, '예측 후 거친 관 곡선, f 공개', 'end');
  }
  // 가로축 끌기 손잡이(눈금 숫자는 yB + 26 이라 고리 r = 9 와 겹치지 않음)
  g += wgDragH(X(lre), yB, {dx: 'lre', ox: X(0), oy: yB, sx: kx});
  var kind = lam ? '층류' : (tur ? '난류' : '전이(식 없음)');
  return {svg: '<svg viewBox="0 0 640 340" role="img" aria-label="위쪽은 레이놀즈 염료 흐름과 속도 분포, 아래쪽은 Reynolds 수에 따른 Moody 마찰계수 선도">' + g + '</svg>',
    out: wgOut([['Re', 're', Re, wgN(Re, 0), ''], ['영역', 'kind', kind, kind, ''], [wgFracHtml('ε', 'D'), 'eD', eD, String(eD), '']].concat(
      lam || tur ? [['f', 'f', f, wgN(f, 4), lam ? '(' + wgFracHtml('64', 'Re') + ')' : '(Colebrook)']] : [['f', 'f', f, '식 없음', '']],
      tur ? [['f', 'fh', fh, wgN(fh, 4), '(Haaland)']] : [],
      tur && eD > 0 ? [['완전 거친 극한', 'finf', finf, wgN(finf, 4), '']] : []))};
}
// ── 푸리에 부분합: f(x) = 1 + x (−1 < x < 1, 주기 2) 의 S_N(x) = 1 + Σ b_n sin(nπx), b_n = 2(−1)^(n+1)/(nπ) (본문 일반항).
//   N 을 키우면 부분합이 연속점에서 f 에 붙지만 뛰는 점 옆의 튐 꼭대기는 줄지 않는다. 꼭대기는 0 < x < 1 을 1999 점으로 잰 최댓값이다.
function wgFourierAt(N, x){ var s = 1, n; for(n = 1; n <= N; n++) s += 2 * (n % 2 ? 1 : -1) / (n * Math.PI) * Math.sin(n * Math.PI * x); return s; }
function wgFourierPeak(N){ var n = Math.max(1, Math.round(N)), xp = n / (n + 1); return [wgFourierAt(n, xp), xp]; }
function wgFourier(p){
  var N = Math.round(p.N), x0 = 70, W = 530;
  function X(x){ return x0 + (x + 2) / 4 * W; } function Y(v){ return 250 - (v + 0.3) / 2.8 * 220; }
  var g = wgArrow(x0, Y(0), x0 + W + 20, Y(0), 'wg-ax') + wgLine(X(0), Y(0) + 4, X(0), Y(2.45), 'wg-ax') + wgText(x0 + W + 16, Y(0) + 20, 'x', 'wg-sub', 'end') +
    wgText(x0 - 8, Y(2) + 5, '2', 'wg-sub', 'end') + wgText(x0 - 8, Y(1) + 5, '1', 'wg-sub', 'end') + wgLine(x0 - 4, Y(1), x0, Y(1), 'wg-ax') + wgLine(x0 - 4, Y(2), x0, Y(2), 'wg-ax');
  // 눈금 숫자는 가장 깊은 되튐(−0.3) 아래 — 축 바로 아래(+20)는 N 이 크면 곡선의 음의 되튐이 글자를 지났다
  [-1, 1].forEach(function(t){ g += wgLine(X(t), Y(0) - 4, X(t), Y(0) + 4, 'wg-ax') + wgText(X(t), 272, String(t), 'wg-sub'); });
  [[-2, 1, -1, 2], [-1, 0, 1, 2], [1, 0, 2, 1]].forEach(function(q){ g += wgLine(X(q[0]), Y(q[1]), X(q[2]), Y(q[3]), 'wg-ax wg-dash'); });
  var pk = wgFourierPeak(N), s05 = wgFourierAt(N, 0.5), xs = [], i, K = Math.min(2400, Math.max(900, N * 12));
  for(i = 0; i <= K; i++) xs.push(-2 + 4 * i / K);
  [-1 - 1 / (N + 1), -1 + 1 / (N + 1), pk[1], 1 + 1 / (N + 1)].forEach(function(v){ if(v > -2 && v < 2) xs.push(v); });
  xs.sort(function(a, b){ return a - b; });
  var pts = xs.map(function(x){ return [X(x), Y(wgFourierAt(N, x))]; });
  g += wgPoly(pts, 'wg-hi wg-nofill wg-thick') + wgLine(X(0.5), Y(0), X(0.5), Y(s05), 'wg-ax wg-dash') + wgDot(X(0.5), Y(s05), 4.5, 'wg-dot') + wgText(X(0.5) - 8, Y(s05) - 10, 'S(0.5)', 'wg-sub', 'end') +
    wgDot(X(pk[1]), Y(pk[0]), 5, 'wg-dothi') + wgText(x0 + W, 28, '꼭대기 ' + wgN(pk[0], 3), 'wg-hit', 'end') + wgDot(X(1), Y(1), 4, 'wg-dot') +
    wgText(X(-1.95), 28, 'N = ' + N, 'wg-hit', 'start');
  return {svg: '<svg viewBox="0 0 640 290" role="img" aria-label="f(x) = 1 + x 의 푸리에 부분합 곡선과 원래 함수(점선), 뛰는 점 옆의 튐 꼭대기">' + g + '</svg>',
    out: wgOut([['N', 'N', N, String(N), ''], ['S<sub>N</sub>(0.5)', 's05', s05, wgN(s05, 4), '(f(0.5) = 1.5)'], ['꼭대기', 'peak', pk[0], wgN(pk[0], 3), '(0 < x < 1)'], ['그 자리 x', 'peakx', pk[1], wgN(pk[1], 4), ''],
      ['S<sub>N</sub>(1)', 's1', wgFourierAt(N, 1), wgN(wgFourierAt(N, 1), 3), '(뛰는 점의 평균)']])};
}
// ── 해의 존재 구간: 직사각형 R(|x − x₀| ≤ a, |y − y₀| ≤ b) 에서 |f| ≤ K 이면 해곡선은 초기점에서 기울기 ±K 인 원뿔 안에 갇히고,
//   원뿔이 R 의 변을 떠나는 자리까지가 보장 구간 α = min(a, b/K) 이다(본문).
function wgCone(p){
  var s = Math.min(480 / (2 * p.a), 140 / p.b), halfW = p.a * s;
  var vbW = Math.max(260, Math.round(halfW * 2 + 76)), cx = Math.round(vbW / 2), cy = 155, t = Math.min(p.a, p.b / p.K), alpha = t;
  function X(x){ return cx + x * s; } function Y(y){ return cy - y * s; }
  var g = '<rect x="' + X(-p.a).toFixed(1) + '" y="' + Y(p.b).toFixed(1) + '" width="' + (2 * p.a * s).toFixed(1) + '" height="' + (2 * p.b * s).toFixed(1) + '" class="wg-ln wg-nofill"/>' +
    wgLine(X(-p.a) - 10, cy, X(p.a) + 10, cy, 'wg-ax wg-dash') +
    '<path d="M' + X(0).toFixed(1) + ' ' + cy + ' L' + X(t).toFixed(1) + ' ' + Y(p.K * t).toFixed(1) + ' L' + X(t).toFixed(1) + ' ' + Y(-p.K * t).toFixed(1) + ' Z M' + X(0).toFixed(1) + ' ' + cy +
    ' L' + X(-t).toFixed(1) + ' ' + Y(p.K * t).toFixed(1) + ' L' + X(-t).toFixed(1) + ' ' + Y(-p.K * t).toFixed(1) + ' Z" class="wg-area"/>' +
    wgLine(X(-t), cy, X(t), cy, 'wg-hi wg-thick') + wgDot(X(t), cy, 4.5, 'wg-dothi') + wgDot(X(-t), cy, 4.5, 'wg-dothi') + wgDot(cx, cy, 4, 'wg-dot');
  // x₀ 는 한 줄 아래, ±α 는 점에서 바깥쪽 — 직사각형이 좁거나 납작하면 겹치지 않게 간격을 넓힌다
  var botY = Math.max(Y(-p.b) + 20, cy + 38), tightX = halfW < 62;
  g += wgText(cx, botY, wgSub('x', '0'), 'wg-sub') + wgText(X(t) + 4, cy + 20, '+α', 'wg-hit', 'start') + wgText(X(-t) - 4, cy + 20, '−α', 'wg-hit', 'end') +
    wgText(X(p.a) + 6, Y(p.b) + 14, 'R', 'wg-sub', 'start') + wgText(X(p.a) + (tightX ? 8 : 0), botY, 'x₀ + a', 'wg-sub', tightX ? 'start' : 'end') + wgText(X(-p.a) - (tightX ? 8 : 0), botY, 'x₀ − a', 'wg-sub', tightX ? 'end' : 'start');
  var side = p.a <= p.b / p.K;
  return {svg: '<svg viewBox="0 0 ' + vbW + ' 335" role="img" aria-label="직사각형 R 안에서 초기점을 지나는 기울기 ±K 의 원뿔과 해가 보장되는 구간 α">' + g + '</svg>',
    out: wgOut([['K', 'K', p.K, wgN(p.K, 2), ''], ['a', 'a', p.a, wgN(p.a, 2), ''], [wgFracHtml('b', 'K'), 'bK', p.b / p.K, wgN(p.b / p.K, 3), ''], ['α = min(a, ' + wgFracHtml('b', 'K') + ')', 'alpha', alpha, wgN(alpha, 3), ''],
      ['끊는 변', 'edge', side ? 'side' : 'topbottom', side ? '옆변 (a)' : '위아래 변 (' + wgFracHtml('b', 'K') + ')', '']])};
}
// ── 이차형식의 주축 변환: Q = x^T A x = q 의 곡선을 두고, 새 축 y 를 φ 만큼 돌리면 계수 행렬이 R^T A R 로 바뀐다.
//   c11 = a11 cos² + 2 a12 sin cos + a22 sin², c22 = a11 sin² − 2 a12 sin cos + a22 cos², c12 = (a22 − a11) sin cos + a12 (cos² − sin²).
//   φ 가 큰 고유값 쪽 주축각이면 교차항 2·c12 = 0 이고 c11, c22 가 고유값이다(양의 정부호 — 타원 — 만 받는다).
function wgQuad(p){
  var ph = p.phi * Math.PI / 180, c = Math.cos(ph), s = Math.sin(ph);
  var c11 = p.a11 * c * c + 2 * p.a12 * s * c + p.a22 * s * s, c22 = p.a11 * s * s - 2 * p.a12 * s * c + p.a22 * c * c, c12 = (p.a22 - p.a11) * s * c + p.a12 * (c * c - s * s);
  var avg = (p.a11 + p.a22) / 2, rr = Math.hypot((p.a11 - p.a22) / 2, p.a12), l1 = avg + rr, l2 = avg - rr, thp = (0.5 * Math.atan2(2 * p.a12, p.a11 - p.a22) * 180 / Math.PI + 180) % 180;
  var tp = thp * Math.PI / 180, ra = Math.sqrt(p.q / l2), rb = Math.sqrt(p.q / l1), k = 105 / ra, ex = 190, ey = 150, pts = [], i;
  for(i = 0; i <= 120; i++){ var v = 2 * Math.PI * i / 120, major = ra * Math.cos(v), minor = rb * Math.sin(v);   // 긴 반축은 λ2(작은 고유값) 쪽 주축
    var ang = tp + Math.PI / 2; pts.push([ex + (major * Math.cos(ang) - minor * Math.sin(ang)) * k, ey - (major * Math.sin(ang) + minor * Math.cos(ang)) * k]); }
  var g = wgLine(ex - 150, ey, ex + 150, ey, 'wg-ax wg-dash') + wgLine(ex, ey + 130, ex, ey - 130, 'wg-ax wg-dash') + wgText(ex + 150, ey + 22, wgSub('x', '1'), 'wg-sub', 'end') + wgText(ex - 10, ey - 118, wgSub('x', '2'), 'wg-sub', 'end') +
    wgPoly(pts, 'wg-ln wg-nofill wg-thick') + wgArrow(ex, ey, ex + 120 * c, ey - 120 * s, 'wg-hi') + wgArrow(ex, ey, ex - 120 * s, ey - 120 * c, 'wg-hi') +
    (function(){   // y 이름: 점선 축 · 곡선 · 화살 · x 이름을 피하는 자리를 화살 끝 둘레에서 고른다(φ 에 따라 축이 이름 밑을 지났다). 폭 20 은 getBBox 어림
      var av = [wgBox(ex + 150 - 9, ey + 22 - 5, 18), wgBox(ex - 10 - 9, ey - 118 - 5, 18)].concat(wgSegBoxes([[ex - 150, ey, ex + 150, ey], [ex, ey + 130, ex, ey - 130], [ex, ey, ex + 120 * c, ey - 120 * s], [ex, ey, ex - 120 * s, ey - 120 * c]], 2), wgPolyBoxes(pts, 2));
      var l1 = wgSpot(ex + 120 * c, ey - 120 * s, 20, wgRingCands(20, [[12 * c, -12 * s]]), av, [ex - 175, ey - 140, ex + 175, ey + 140]);
      var l2 = wgSpot(ex - 120 * s, ey - 120 * c, 20, wgRingCands(20, [[-12 * s, -12 * c]]), av.concat([l1.box]), [ex - 175, ey - 140, ex + 175, ey + 140]);
      return wgText(l1.x, l1.y, wgSub('y', '1'), 'wg-hit') + wgText(l2.x, l2.y, wgSub('y', '2'), 'wg-hit');
    })();
  // x 축 이름은 축 아래 · 왼쪽으로 비켜 φ = 0 · 90° 에서 y 축 이름과 안 겹치게, y 축은 132 px 라 φ = 0 의 y₂ 가 위로 안 잘린다(제미나이 G2C-CRIT-017)
  function term(v, base){ return (v < 0 ? '− ' : '+ ') + wgN(Math.abs(v), 2) + ' ' + base; }
  var cross = 2 * c12, dAng = Math.min(Math.abs(((p.phi - thp) % 90 + 90) % 90), 90 - Math.abs(((p.phi - thp) % 90 + 90) % 90)), zero = Math.abs(cross) < 0.005 || dAng <= 0.5;
  // 식은 세 줄로 — 한 줄이면 x ≈ 670 까지 가서 viewBox 640 밖으로 잘렸다
  g += wgText(380, 92, 'Q = ' + wgN(c11, 2) + ' y₁²', 'wg-t', 'start') + wgText(400, 118, term(cross, 'y₁y₂'), 'wg-t', 'start') + wgText(400, 144, term(c22, 'y₂²'), 'wg-t', 'start') +
    wgText(380, 178, 'φ = ' + wgN(p.phi, 0) + '°', 'wg-hit', 'start') + (zero ? wgText(380, 206, Math.abs(cross) < 0.005 ? '교차항이 0 — 주축' : '주축 근처 (θ_p = ' + wgN(thp, 1) + '°)', 'wg-hit', 'start') : '');
  return {svg: '<svg viewBox="0 0 640 300" role="img" aria-label="이차형식 Q = q 의 곡선과, φ 만큼 돌린 새 좌표축에서의 계수">' + g + '</svg>',
    out: wgOut([['φ', 'phi', p.phi, wgN(p.phi, 0), '°'], ['c<sub>11</sub>', 'c11', c11, wgN(c11, 3), ''], ['2c<sub>12</sub>', 'c12x2', cross, wgN(cross, 3), ''], ['c<sub>22</sub>', 'c22', c22, wgN(c22, 3), ''],
      ['λ<sub>1</sub>', 'l1', l1, wgN(l1, 3), ''], ['λ<sub>2</sub>', 'l2', l2, wgN(l2, 3), ''], ['주축각', 'thp', thp, wgN(thp, 1), '°']])};
}
// ── 복소 사상: w = f(z) 를 두 평면으로 본다. 왼쪽 z 평면의 점(끌 수 있다)과 도형이 오른쪽 w 평면의 어디로 가는지 같은 표본점으로 그린다.
//   f 는 0 = z², 1 = z 의 켤레, 2 = e^z. z²: u = x² − y², v = 2xy (본문 표 z = 1 + 2i → −3 + 4i). 도형은 모두 표본점을 wgCmap 에 넣어
//   그리므로 식 하나(wgCmap)가 두 평면의 정본이다. 창은 z 평면 ±3.2, w 평면은 f 마다 따로(z² ±9.6 · 켤레 ±3.2 · e^z ±10) — 창 밖은 잘린다.
//   못 보는 것: z² 의 w 창(±9.6)은 |z| ≤ 3.1 만 담아 모서리 근처 점의 상은 창 밖일 수 있다(그때는 「w 가 창 밖」 표시).
function wgCmap(f, x, y){
  if(f === 1) return [x, y === 0 ? 0 : -y];
  if(f === 2){ var e = Math.exp(x); return [e * Math.cos(y), e * Math.sin(y)]; }
  return [x * x - y * y, 2 * x * y];
}
var WG_CM_ZR = 3.2, WG_CM_WR = [9.6, 3.2, 10], WG_CM_TICK = [2, 1, 2], WG_CM_Q = 3;   // 창 반폭 · w 눈금 간격 · 4분원 반지름(고른 값, z 창 안)
var WG_CM_OPTS = ['z²', 'z의 켤레', 'exp z'];   // <option> can't hold KaTeX and the webfont lacks a superscript z — 12-01 「e^z」 raw on screen
var WG_CM_TITLE = ['w = z<tspan dy="-6" font-size="72%">2</tspan>', 'w = z의 켤레', 'w = e<tspan dy="-6" font-size="72%">z</tspan>'];
function wgCx(u, v, d){ var vr = Number(Math.abs(v).toFixed(d)); return wgN(u, d) + (v < 0 && vr > 0 ? ' − ' : ' + ') + wgN(Math.abs(v), d) + 'i'; }
function wgArcAt(cx, cy, r, a){   // 가로축(0)에서 a(라디안, 반시계가 양) 까지의 호
  if(Math.abs(a) < 0.02) return '';
  if(Math.abs(a) > 2 * Math.PI - 0.02) return '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r + '" class="wg-hi wg-nofill"/>';
  return '<path d="M' + (cx + r).toFixed(1) + ' ' + cy.toFixed(1) + ' A' + r + ' ' + r + ' 0 ' + (Math.abs(a) > Math.PI ? 1 : 0) + ' ' + (a > 0 ? 0 : 1) + ' ' +
    (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy - r * Math.sin(a)).toFixed(1) + '" class="wg-hi wg-nofill"/>';
}
function wgComplexMap(p){
  var f = Math.round(p.f), S = WG_CM_WR[f], H = 130, kz = H / WG_CM_ZR, kw = H / S, zc = 160, wc = 480, cy = 175;
  function ZX(x){ return zc + x * kz; } function ZY(y){ return cy - y * kz; } function WX(u){ return wc + u * kw; } function WY(v){ return cy - v * kw; }
  var m = wgCmap(f, p.x, p.y), u = m[0], v = m[1], R = WG_CM_Q, i, t;
  function line(fn, n, a, b){ var o = []; for(i = 0; i <= n; i++) o.push(fn(a + (b - a) * i / n)); return o; }
  function zPoly(pts, cls){ return wgPoly(pts.map(function(q){ return [ZX(q[0]), ZY(q[1])]; }), cls); }
  // w 쪽 곡선은 창 사각형으로 미리 자른다(중첩 svg 로 가려도 감사 자는 가려진 기하까지 센다). 채움(wg-area)은 자르면 모양이 바뀌어 그대로 둔다
  function wPoly(pts, cls){
    var q2 = pts.map(function(q){ var r = wgCmap(f, q[0], q[1]); return [WX(r[0]), WY(r[1])]; }), o = '';
    if(cls.indexOf('wg-area') >= 0) return wgPoly(q2, cls);
    wgClipRect(q2, wc - H, cy - H, wc + H, cy + H).forEach(function(r){ o += wgPoly(r, cls); });
    return o;
  }
  function both(pts, cls){ return [zPoly(pts, cls), wPoly(pts, cls)]; }
  var zin = '', win = '', pair;
  // 제1사분면 4분원(반지름 R): 둘레(가로 변 → 호 → 세로 변)를 채우고, 30° · 60° 반직선과 반지름 1 · 2 호를 점선으로 — 상에서 각이 두 배로 펴지는 것이 보인다
  if(p.arcs){
    var rim = line(function(s){ return [R * s, 0]; }, 24, 0, 1).concat(line(function(a){ return [R * Math.cos(a), R * Math.sin(a)]; }, 48, 0, Math.PI / 2), line(function(s){ return [0, R * s]; }, 24, 1, 0));
    pair = both(rim, 'wg-area'); zin += pair[0]; win += pair[1];
    [30, 60].forEach(function(d){ var a = d * Math.PI / 180; pair = both(line(function(r){ return [r * Math.cos(a), r * Math.sin(a)]; }, 24, 0, R), 'wg-ax wg-dash'); zin += pair[0]; win += pair[1]; });
    [1, 2].forEach(function(r){ pair = both(line(function(a){ return [r * Math.cos(a), r * Math.sin(a)]; }, 48, 0, Math.PI / 2), 'wg-ax wg-dash'); zin += pair[0]; win += pair[1]; });
  }
  // 격자선: x = 정수(구리색) · y = 정수(파랑) — 두 평면에서 색이 같다. z² 에서는 포물선 두 가족으로 휘고 서로 직각으로 만난다
  if(p.grid){
    for(t = -3; t <= 3; t++){
      pair = both(line(function(s){ return [t, s]; }, 64, -WG_CM_ZR, WG_CM_ZR), 'wg-gx'); zin += pair[0]; win += pair[1];
      pair = both(line(function(s){ return [s, t]; }, 64, -WG_CM_ZR, WG_CM_ZR), 'wg-gy'); zin += pair[0]; win += pair[1];
    }
  }
  var g = '';
  [zc, wc].forEach(function(c){
    g += '<rect x="' + (c - H) + '" y="' + (cy - H) + '" width="' + 2 * H + '" height="' + 2 * H + '" class="wg-ax"/>' +
      wgLine(c - H, cy, c + H, cy, 'wg-ax wg-dash') + wgLine(c, cy + H, c, cy - H, 'wg-ax wg-dash');
  });
  // 눈금 숫자는 틀 바깥(아래 · 왼쪽)에 두어 격자선(wg-gx/wg-gy) · 화살 · 고리 · 호와 절대 겹치지 않게 한다(2026-12-07 wid-m217-exp-map wgoverlap 67 → 0).
  function tickSide(dx, dy){ return [dy > -0.5 ? 23 : -9, dx >= -0.05 ? -11 : 11]; }
  var zs = tickSide(p.x, p.y), ws = tickSide(u, v);
  for(t = 1; t <= 3; t++){
    g += wgLine(ZX(t), cy - 4, ZX(t), cy + 4, 'wg-ax') + wgLine(ZX(-t), cy - 4, ZX(-t), cy + 4, 'wg-ax') + wgLine(zc - 4, ZY(t), zc + 4, ZY(t), 'wg-ax') + wgLine(zc - 4, ZY(-t), zc + 4, ZY(-t), 'wg-ax') +
      wgLine(ZX(t), cy + H, ZX(t), cy + H + 4, 'wg-ax') + wgLine(zc - H - 4, ZY(t), zc - H, ZY(t), 'wg-ax') +
      wgText(ZX(t), cy + H + 16, String(t), 'wg-sub') + wgText(zc - H - 7, ZY(t) + 4, String(t), 'wg-sub', 'end');
  }
  for(t = WG_CM_TICK[f]; t < S; t += WG_CM_TICK[f]){
    g += wgLine(WX(t), cy - 4, WX(t), cy + 4, 'wg-ax') + wgLine(WX(-t), cy - 4, WX(-t), cy + 4, 'wg-ax') + wgLine(wc - 4, WY(t), wc + 4, WY(t), 'wg-ax') + wgLine(wc - 4, WY(-t), wc + 4, WY(-t), 'wg-ax') +
      wgLine(WX(t), cy + H, WX(t), cy + H + 4, 'wg-ax') + wgLine(wc - H - 4, WY(t), wc - H, WY(t), 'wg-ax') +
      wgText(WX(t), cy + H + 16, String(t), 'wg-sub') + wgText(wc - H - 7, WY(t) + 4, String(t), 'wg-sub', 'end');
  }
  // 축 이름은 틀 밖(오른쪽 끝 · 위쪽) — 틀 안에 두면 눈금 숫자가 축 위로 올 때 닿는다
  g += wgText(zc + H + 6, cy + 4, 'x', 'wg-sub', 'start') + wgText(zc + 8, cy - H - 5, 'y', 'wg-sub', 'start') + wgText(wc + H + 6, cy + 4, 'u', 'wg-sub', 'start') + wgText(wc + 8, cy - H - 5, 'v', 'wg-sub', 'start') +
    wgText(zc, 22, 'z 평면', 'wg-hit') + wgText(wc, 22, 'w 평면: ' + WG_CM_TITLE[f], 'wg-hit');
  // 표의 점 z = 1 + 2i (본문 표): 속 빈 고리와 이름 — 지금 점이 거기 있지 않아도 어디로 가는지 늘 보인다
  var rf = wgCmap(f, 1, 2), d0 = f === 0 ? 0 : 2;
  // 표의 점 이름은 그림 밖 아래 줄 — 점 옆에 두면 화살 · 호 · 눈금과 상황마다 겹쳤다
  zin += '<circle cx="' + ZX(1).toFixed(1) + '" cy="' + ZY(2).toFixed(1) + '" r="6.5" class="wg-ln wg-nofill" style="stroke-width:1.4"/>';
  win += '<circle cx="' + WX(rf[0]).toFixed(1) + '" cy="' + WY(rf[1]).toFixed(1) + '" r="6.5" class="wg-ln wg-nofill" style="stroke-width:1.4"/>';
  var tabRow = wgText(zc, cy + H + 62, '○ 표의 점 z = ' + wgCx(1, 2, 0), 'wg-sub') + wgText(wc, cy + H + 62, '○ 표의 점 w = ' + wgCx(rf[0], rf[1], d0), 'wg-sub');
  // 지금 점: 원점에서의 벡터 + 각(f 가 z² · 켤레일 때 θ 와 2θ · −θ)
  var zp = [ZX(p.x), ZY(p.y)], wp = [WX(u), WY(v)], az = Math.atan2(p.y, p.x), far = Math.hypot(p.x, p.y) < 0.25;
  if(!far){
    // w 가 창 밖이면 화살을 창 가장자리에서 끊는다(잘려 안 보이는 부분의 상자가 창 밖 글자와 겹쳐 잡히던 것)
    var sc = Math.min(1, S * 0.98 / (Math.abs(u) || 1e-9), S * 0.98 / (Math.abs(v) || 1e-9));
    zin += wgArrow(zc, cy, zp[0], zp[1], 'wg-hi'); win += wgArrow(wc, cy, WX(u * sc), WY(v * sc), 'wg-hi');
    if(f < 2){
      var aw = f === 0 ? 2 * az : -az, lz = az / 2, lw = aw / 2;
      // 호는 반지름 16(눈금 숫자 2 가 원점에서 27 px 라 24 면 걸렸다) · 이름은 가로 · 세로 점선 축 위에 안 얹히게 축에서 22 · 16 px 이상 띄운다
      var labOff = function(a){ var lx = 38 * Math.cos(a), ly = -38 * Math.sin(a); if(Math.abs(ly) < 22) ly = -22; if(Math.abs(lx) < 16) lx = 16; return [lx, ly]; };
      // 이름은 처음 자리 둘레에서 화살 · 점선 축 · 호 · 눈금 숫자를 피해 고른다(각이 작을 때 처음 자리가 화살에 얹혔다)
      var labPlace = function(c, tip, a, ang, Xf, Yf, ts, w, sd){
        var av = wgSegBoxes([[c, cy, tip[0], tip[1]], [c - H, cy, c + H, cy], [c, cy - H, c, cy + H]], 2), k, b;
        for(k = 0; k <= 12; k++){ b = a * k / 12; av.push([c + 16 * Math.cos(b) - 2, cy - 16 * Math.sin(b) - 2, c + 16 * Math.cos(b) + 2, cy - 16 * Math.sin(b) + 2]); }
        ts.forEach(function(t){ av.push(wgBox(Xf(t), cy + (sd[0] > 0 ? 17 : -14), 14), wgBox(c + (sd[1] < 0 ? -20 : 20), Yf(t) - 1, 14)); });
        return wgSpot(c, cy, w, wgRingCands(w, [labOff(ang)]), av, [c - H + 2, cy - H + 2, c + H - 2, cy + H - 2]);
      };
      var wts = []; for(t = WG_CM_TICK[f]; t < S; t += WG_CM_TICK[f]) wts.push(t);
      var lzp = labPlace(zc, zp, az, lz, ZX, ZY, [1, 2, 3], 14, zs), lwp = labPlace(wc, [WX(u * sc), WY(v * sc)], aw, lw, WX, WY, wts, f === 0 ? 24 : 26, ws);
      zin += wgArcAt(zc, cy, 16, az) + wgText(lzp.x, lzp.y, 'θ', 'wg-hit');
      win += wgArcAt(wc, cy, 16, aw) + wgText(lwp.x, lwp.y, f === 0 ? '2θ' : '−θ', 'wg-hit');
    }
  }
  zin += wgDot(zp[0], zp[1], 5, 'wg-dothi'); if(Math.abs(u) <= S && Math.abs(v) <= S) win += wgDot(wp[0], wp[1], 5, 'wg-dothi');
  function nested(c, body){ return '<svg x="' + (c - H) + '" y="' + (cy - H) + '" width="' + 2 * H + '" height="' + 2 * H + '" viewBox="' + (c - H) + ' ' + (cy - H) + ' ' + 2 * H + ' ' + 2 * H + '">' + body + '</svg>'; }
  g += nested(zc, zin) + nested(wc, win);
  if(Math.abs(u) > S || Math.abs(v) > S) g += wgText(wc + H, cy - H - 5, 'w 가 창 밖', 'wg-hit', 'end');   // 틀 밖 오른쪽 위(격자선 · v 축 이름과 안 겹침)
  // 끌 손잡이 — 고리 + 투명한 큰 원(손가락 폭). 맨 위에 그려 다른 그림 위에서도 잡힌다
  g += '<circle cx="' + zp[0].toFixed(1) + '" cy="' + zp[1].toFixed(1) + '" r="10" class="wg-hi wg-nofill"/><circle cx="' + zp[0].toFixed(1) + '" cy="' + zp[1].toFixed(1) + '" r="19" class="wg-drag"/>';
  g += wgText(zc, cy + H + 40, 'z = ' + wgCx(p.x, p.y, 2), 'wg-t') + wgText(wc, cy + H + 40, 'w = ' + wgCx(u, v, 2), 'wg-t') + tabRow;
  var zZero = Math.hypot(p.x, p.y) < 1e-9, wZero = Math.hypot(u, v) < 1e-9;
  var azDeg = zZero ? NaN : az * 180 / Math.PI, awDeg = wZero ? NaN : Math.atan2(v, u) * 180 / Math.PI;
  return {svg: '<svg viewBox="0 0 640 ' + (cy + H + 74) + '" data-drag-cx="' + zc + '" data-drag-cy="' + cy + '" data-drag-k="' + kz.toFixed(4) + '" role="img" aria-label="z 평면의 점과 도형이 w = f(z) 평면에서 어디로 가는지 보여 주는 사상 그림">' + g + '</svg>',
    out: wgOut([['x', 'x', p.x, wgN(p.x, 2), ''], ['y', 'y', p.y, wgN(p.y, 2), ''], ['u', 'u', u, wgN(u, 2), ''], ['v', 'v', v, wgN(v, 2), ''],
      ['|w|', 'mod', Math.hypot(u, v), wgN(Math.hypot(u, v), 2), ''], ['arg z', 'az', azDeg, zZero ? '미정' : wgN(azDeg, 1), zZero ? '' : '°'], ['arg w', 'aw', awDeg, wZero ? '미정' : wgN(awDeg, 1), wZero ? '' : '°']])};
}
// ── 열 공급의 엑서지 효율(응용열역학 ch07 6절): ε = η · a_u / a_s, a = 1 − T₀/T. 막대 넷은 이 곱의 네 칸이고 아래 곡선은 T_u 를 T_s 까지 올릴 때의 ε 다(T_u = T_s 에서 ε = η).
//   T_u 슬라이더가 T_s 를 넘으면 T_s 로 셈 — 열은 공급원보다 뜨거운 사용처로 못 간다.
function wgExHeatEps(p, Tu){ return p.eta * (1 - p.T0 / Tu) / (1 - p.T0 / p.Ts); }
function wgExHeat(p){
  var T0 = p.T0, Ts = p.Ts, capped = p.Tu > Ts, Tu = Math.max(T0 + 1, Math.min(p.Tu, Ts));
  var as = 1 - T0 / Ts, au = 1 - T0 / Tu, eps = wgExHeatEps(p, Tu), bx = 190, bw = 340, x0 = 70, x1 = 570, y0 = 305, i;
  var rows = [['η', '에너지 효율', p.eta, 'wg-comp'], [wgSub('a', 's'), '공급열 몫', as, 'wg-comp'], [wgSub('a', 'u'), '사용열 몫', au, 'wg-comp'], ['ε', '엑서지 효율', eps, 'wg-area']];
  var g = wgLine(bx, 20, bx, 150, 'wg-ax') + wgLine(bx + bw, 20, bx + bw, 150, 'wg-ax wg-dash') + wgText(bx + bw, 17, '1', 'wg-sub');   // 「1」 글자 상자(높이 ~19)가 위로 안 잘리고 점선 머리(20)와 안 겹치게
  rows.forEach(function(r, j){
    var y = 22 + j * 34, w = Math.max(0, Math.min(1, r[2])) * bw, hot = j === 3 ? 'wg-hit' : 'wg-t';
    // 값 글자(폭 ~40)가 「1」 점선을 넘으면 점선 오른쪽으로 — 막대 끝 바로 뒤에 두면 η 0.9 에서 점선이 숫자를 가른다
    g += '<rect x="' + bx + '" y="' + y + '" width="' + w.toFixed(1) + '" height="22" class="' + r[3] + '"/>' + wgText(20, y + 16, r[0], hot, 'start') + wgText(54, y + 16, r[1], 'wg-sub', 'start') + wgText((w > bw - 44 ? bx + bw : bx + w) + 8, y + 16, wgN(r[2], 3), hot, 'start');
  });
  g += wgMathLine(bx, 180, ['ε = η × ', [wgSub('a', 'u'), wgSub('a', 's')]], 'wg-sub', 'start');
  function X(t){ return x0 + (t - T0) / (Ts - T0) * (x1 - x0); } function Y(e){ return y0 - e * 100; }
  var pts = [];
  for(i = 0; i <= 100; i++){ var t = T0 + (Ts - T0) * i / 100; pts.push([X(t), Y(wgExHeatEps(p, t))]); }
  g += wgArrow(x0, y0, x1 + 40, y0, 'wg-ax') + wgLine(x0, y0, x0, Y(1) - 8, 'wg-ax') + wgText(x0 + 8, Y(1) - 4, 'ε', 'wg-sub', 'start') + wgText(x0 - 8, Y(1) + 5, '1', 'wg-sub', 'end') + wgText(x0 - 8, y0 + 5, '0', 'wg-sub', 'end') +
    // 가로축 이름은 축 아래 한 줄 — 축 위에 두면 T_u = T_s 일 때 내림 점선이 글자를 가른다
    wgText(x1 + 40, y0 + 48, '가로축: 사용처 온도 ' + wgSub('T', 'u') + ' (K)', 'wg-sub', 'end') + wgLine(x0, Y(p.eta), x1, Y(p.eta), 'wg-ax wg-dash') + wgText(x1 + 8, Y(p.eta) + 5, 'η', 'wg-sub', 'start') +
    wgText(x0, y0 + 23, wgSub('T', '0') + ' = ' + wgN(T0, 0), 'wg-sub') + wgText(x1, y0 + 23, wgSub('T', 's') + ' = ' + wgN(Ts, 0), 'wg-sub') + wgPoly(pts, 'wg-ln wg-nofill wg-thick') +
    wgLine(X(Tu), y0, X(Tu), Y(eps), 'wg-hi wg-dash') + wgDot(X(Tu), Y(eps), 5.5, 'wg-dothi') +
    // 지금 점의 값은 그림 틀 위 오른쪽 고정 칸에 — 점을 따라다니는 이름은 오르는 곡선 · η 점선 · 가로축 이름 가운데 어딘가를 늘 가로질렀다
    //   (2026-11-23 사용자 지적: 점 옆 글자가 곡선에 가림). 점은 같은 색 점 + 내림 점선으로 이 칸과 짝을 이룬다.
    //   T_u 가 T_s 를 넘으면 T_s 로 셈한다는 표시도 이 칸 끝에 붙인다(따로 줄을 두면 왼쪽 식 · η 이름과 닿았다).
    wgText(x1 + 40, Y(1) - 22, '● ' + wgSub('T', 'u') + ' = ' + wgN(Tu, 0) + ' K → ε = ' + wgN(eps, 3) + (capped ? ' (' + wgSub('T', 's') + ' 로 셈)' : ''), 'wg-hit', 'end');
  return {svg: '<svg viewBox="0 0 640 362" role="img" aria-label="공급원과 사용처의 온도에 따른 에너지 효율과 엑서지 효율의 막대와, 사용처 온도에 따른 엑서지 효율 곡선">' + g + '</svg>',
    out: wgOut([['T<sub>s</sub>', 'Ts', p.Ts, wgN(p.Ts, 0), 'K'], ['T<sub>u</sub>', 'Tu', Tu, wgN(Tu, 0), 'K'], ['η', 'eta', p.eta, wgN(p.eta, 2), ''], ['a<sub>s</sub>', 'as', as, wgN(as, 3), ''],
      ['a<sub>u</sub>', 'au', au, wgN(au, 3), ''], ['ε', 'eps', eps, wgN(eps, 3), ''], [wgFracHtml('ε', 'η'), 'ratio', eps / p.eta, wgN(eps / p.eta, 3), '']])};
}
// ── 습공기선도(응용열역학 ch12 6절 · 7절): 1 bar(1 bar 표준 습공기선도). 포화압은 Hyland-Wexler 물 위 식(증기표와 0.02 % 안, 2026-11-26 검산),
//   ω = 0.622 p_v/(p − p_v) · h = 1.005T + ω(2501 + 1.82T) kJ/kg 건공기 · v = R_a T/(p − p_v) · 습구온도 = 단열 포화 온도(본문 식, T 에 대해 1차식이라 습구선이 곧은 선).
//   파이썬 짝 buildlib/widgets.psychro_state — 둘이 같은 값인지 test_psychro_chart_widget_2026_11_26 이 node 로 잰다.
//   못 보는 것: 1 bar 밖 압력 · 0 °C 아래 얼음 위 포화.
var WG_PSY_P = 100, WG_PSY_TMAX = 50, WG_PSY_WMAX = 0.03;   // kPa · 선도 창(건구 0 ~ 50 °C, ω 0 ~ 0.030 — 교재 선도 범위와 같게 고른 값)
var WG_PSY_PROC = ['상태만', '가열', '냉각 제습', '증발 냉각', '외기와 1:1 혼합'];
function wgPsyPg(T){ var K = T + 273.15; return Math.exp(-5.8002206e3 / K + 1.3914993 - 4.8640239e-2 * K + 4.1764768e-5 * K * K - 1.4452093e-8 * K * K * K + 6.5459673 * Math.log(K)) / 1000; }
function wgPsyW(T, phi){ var pv = phi * wgPsyPg(T); return 0.622 * pv / (WG_PSY_P - pv); }
// 선도 창 위(ω > 0.030)는 열역학 상태량은 그대로 두고 그림 좌표만 자른다.
function wgPsyWin(T, phi){ return wgPsyW(T, phi); }
function wgPsyPv(w){ return WG_PSY_P * w / (0.622 + w); }
function wgPsyBisect(f, lo, hi){ for(var i = 0; i < 80; i++){ var m = (lo + hi) / 2; if(f(m) < 0) lo = m; else hi = m; } return (lo + hi) / 2; }   // f 는 늘어나는 함수
// 습구온도 tw 의 습구선 위, 습도비 w 인 점의 건구온도 — 단열 포화 식 ω(h_g(T) − h_f) = c_pa(T_wb − T) + ω' h_fg 를 T 로 푼 1차식.
function wgPsyTonWb(tw, w){ var ws = wgPsyW(tw, 1), hf = 4.186 * tw, hfg = 2501 + 1.82 * tw - hf; return (1.005 * tw + ws * hfg - w * (2501 - hf)) / (1.005 + 1.82 * w); }
function wgPsyState(T, w){
  return {T: T, w: w, phi: wgPsyPv(w) / wgPsyPg(T), h: 1.005 * T + w * (2501 + 1.82 * T), v: 0.287 * (T + 273.15) / (WG_PSY_P - wgPsyPv(w)),
    tdp: wgPsyBisect(function(t){ return wgPsyPg(t) - wgPsyPv(w); }, -80, 80), twb: wgPsyBisect(function(t){ return wgPsyTonWb(t, w) - T; }, -25, T)};
}
// 공정 끝 상태와 선도 위 길 — 가열은 ω 일정, 냉각 제습은 이슬점까지 ω 일정 → 포화선 따라 코일 출구 온도까지, 증발 냉각은 습구선 따라 φ 90 %,
//   혼합은 두 흐름의 ω · h 를 질량비(1:1)로 평균한 점(두 상태를 잇는 선분 위).
function wgPsyProc(p, s1){
  var k = Math.round(p.proc), path = [[s1.T, s1.w]], T2 = s1.T, w2 = s1.w, t, o = null, clip = false;
  if(k === 1){ T2 = Math.min(s1.T + p.dT, WG_PSY_TMAX); path.push([T2, w2]); }
  else if(k === 2){
    T2 = Math.min(p.Tc, s1.T);
    if(s1.tdp > T2){ path.push([s1.tdp, s1.w]); for(t = s1.tdp - 0.5; t > T2; t -= 0.5) path.push([t, wgPsyW(t, 1)]); w2 = wgPsyW(T2, 1); }
    path.push([T2, w2]);
  }
  else if(k === 3 && s1.phi < 0.9 && p.phi < 90){
    w2 = wgPsyBisect(function(w){ var tt = wgPsyTonWb(s1.twb, w); return wgPsyPv(w) / wgPsyPg(tt) - 0.9; }, s1.w, wgPsyW(s1.twb, 1));
    T2 = wgPsyTonWb(s1.twb, w2);
    if(T2 < 0){ var ws0 = wgPsyW(s1.twb, 1), hf0 = 4.186 * s1.twb; w2 = (1.005 * s1.twb + ws0 * (2501 + 1.82 * s1.twb - hf0)) / (2501 - hf0); T2 = 0; clip = true; }
    if(w2 > WG_PSY_WMAX) clip = true;
    path.push([T2, w2]);
  }
  else if(k === 4){
    o = wgPsyState(p.To, wgPsyW(p.To, p.phio / 100));
    w2 = (s1.w + o.w) / 2; T2 = ((s1.h + o.h) / 2 - 2501 * w2) / (1.005 + 1.82 * w2); path.push([T2, w2]);
  }
  return {s2: k === 0 ? null : wgPsyState(T2, w2), path: path, out: o, clip: clip};
}
function wgPsychro(p){
  var x0 = 70, x1 = 560, y0 = 340, yt = 44, i, t, tw, phi, w;
  function X(T){ return x0 + T / WG_PSY_TMAX * (x1 - x0); } function Y(v){ return y0 - v / WG_PSY_WMAX * (y0 - yt); }
  function P(q){ return [X(q[0]), Y(q[1])]; }
  var s1 = wgPsyState(p.T, wgPsyW(p.T, p.phi / 100)), pr = wgPsyProc(p, s1), s2 = pr.s2;
  var g = wgLine(x0, y0, x1, y0, 'wg-ax') + wgLine(x0, y0, x0, yt, 'wg-ax') + wgLine(x0, yt, x1, yt, 'wg-ax wg-thin') + wgLine(x1, yt, x1, y0, 'wg-ax wg-thin');
  for(t = 0; t <= WG_PSY_TMAX; t += 5) g += wgLine(X(t), y0, X(t), y0 + 4, 'wg-ax') + wgText(X(t), y0 + 19, String(t), 'wg-sub');
  for(w = 0.005; w <= WG_PSY_WMAX + 1e-9; w += 0.005) g += wgLine(x0 - 4, Y(w), x0, Y(w), 'wg-ax') + wgText(x0 - 8, Y(w) + 5, w.toFixed(3), 'wg-sub', 'end');
  g += wgText(x0 - 8, y0 + 5, '0', 'wg-sub', 'end') + wgText(x1, y0 + 40, '건구온도 T (°C)', 'wg-sub', 'end') + wgText(x0 - 56, yt - 22, '습도비 ω (kg/kg 건공기)', 'wg-sub', 'start');
  // 습구선(점선) — 포화선 위 점 (T_wb, ω_s) 에서 ω = 0 까지, 창 오른쪽 끝에서 자른다
  for(tw = 0; tw <= 30; tw += 5){
    var ws = wgPsyW(tw, 1), hf = 4.186 * tw, hfg = 2501 + 1.82 * tw - hf, tEnd = wgPsyTonWb(tw, 0), wEnd = 0;
    if(tEnd > WG_PSY_TMAX){ tEnd = WG_PSY_TMAX; wEnd = (1.005 * tw + ws * hfg - 1.005 * tEnd) / (1.82 * tEnd + 2501 - hf); }
    g += wgLine(X(tw), Y(ws), X(tEnd), Y(wEnd), 'wg-ax wg-dash');
  }
  // 상대습도 곡선 10 ~ 100 % — 창 위로 나가는 곡선은 위 변에서, 오른쪽으로 나가는 곡선은 오른쪽 변에서 이름을 단다(창 안에는 글자를 두지 않는다)
  for(phi = 0.1; phi <= 1.0001; phi += 0.1){
    var pts = [], top = null;
    for(t = 0; t <= WG_PSY_TMAX + 1e-9; t += 0.5){ w = wgPsyW(t, phi); if(w > WG_PSY_WMAX){ top = wgPsyBisect(function(tt){ return wgPsyW(tt, phi) - WG_PSY_WMAX; }, t - 0.5, t); pts.push(P([top, WG_PSY_WMAX])); break; } pts.push(P([t, w])); }
    g += wgPoly(pts, 'wg-ln wg-nofill' + (phi > 0.99 ? ' wg-thick' : ' wg-thin'));
    var pc = Math.round(phi * 100);
    if(top !== null && (pc === 100 || pc === 70 || pc === 50)) g += wgText(X(top), yt - 7, pc + '%', 'wg-sub');
    if(top === null && pc <= 30) g += wgText(x1 + 7, Y(wgPsyW(WG_PSY_TMAX, phi)) + 5, pc + '%', 'wg-sub', 'start');
  }
  g += wgText(x1 + 7, yt + 5, 'φ', 'wg-sub', 'start');
  var wsb = wgPsyW(s1.twb, 1), w1c = Math.min(s1.w, WG_PSY_WMAX), pBody = '';
  // 지금 상태: 건구온도로 내림 · 이슬점까지 수평(→ ω 축) · 습구선 따라 포화선까지 (선도 창 [x0,yt,x1,y0] 안으로 클리핑)
  if(s1.w <= WG_PSY_WMAX){
    pBody += wgLine(X(s1.T), Y(s1.w), X(s1.T), y0, 'wg-hi wg-dash') + wgLine(X(s1.T), Y(s1.w), x0, Y(s1.w), 'wg-hi wg-dash') +
      (s1.twb < 0 ? '' : wsb <= WG_PSY_WMAX ? wgLine(X(s1.T), Y(s1.w), X(s1.twb), Y(wsb), 'wg-hi') + wgDot(X(s1.twb), Y(wsb), 4, 'wg-dot') : wgLine(X(s1.T), Y(s1.w), X(wgPsyTonWb(s1.twb, WG_PSY_WMAX)), Y(WG_PSY_WMAX), 'wg-hi')) +
      (s1.tdp < 0 ? '' : wgDot(X(s1.tdp), Y(s1.w), 4, 'wg-dot'));
  } else {
    pBody += wgLine(X(s1.T), yt, X(s1.T), y0, 'wg-hi wg-dash');
  }
  if(pr.out){
    wgClipRect([P([s1.T, s1.w]), P([pr.out.T, pr.out.w])], x0, yt, x1, y0).forEach(function(r){ pBody += wgPoly(r, 'wg-ln wg-dash'); });
    if(pr.out.w <= WG_PSY_WMAX) pBody += wgDot(X(pr.out.T), Y(pr.out.w), 4.5, 'wg-dot');
  }
  if(s2){
    wgClipRect(pr.path.map(P), x0, yt, x1, y0).forEach(function(r){ pBody += wgPoly(r, 'wg-hi wg-nofill wg-thick'); });
    if(s2.w <= WG_PSY_WMAX) pBody += wgDot(X(s2.T), Y(s2.w), 5.5, 'wg-dot');
  }
  pBody += wgDot(X(s1.T), Y(w1c), 5.5, 'wg-dothi');
  g += wgClipBox(x0 - 6, yt - 6, x1 - x0 + 12, y0 - yt + 12, pBody);
  var outAbove = s1.w > WG_PSY_WMAX || (s2 && s2.w > WG_PSY_WMAX) || (pr.out && pr.out.w > WG_PSY_WMAX);
  var note = (outAbove ? ['ω > 0.030 (그림 위쪽 밖 · 수치는 정확값)'] : []).concat(pr.clip && (!s2 || s2.T <= 0.01) ? ['증발 냉각 끝 = 0 °C 경계'] : []);
  if(note.length) g += wgText(x0 - 56, y0 + 40, note.join(', '), 'wg-sub', 'start');
  var rows = [['T', 'T', s1.T, wgN(s1.T, 1), '°C'], ['φ', 'phi', s1.phi * 100, wgN(s1.phi * 100, 0), '%'], ['ω', 'w', s1.w, wgN(s1.w, 4), 'kg/kg'],
    ['T<sub>dp</sub>', 'tdp', s1.tdp, wgN(s1.tdp, 1), '°C'], ['T<sub>wb</sub>', 'twb', s1.twb, wgN(s1.twb, 1), '°C'], ['h', 'h', s1.h, wgN(s1.h, 1), 'kJ/kg'], ['v', 'v', s1.v, wgN(s1.v, 3), 'm³/kg']];
  if(s2) rows = rows.concat([['T<sub>2</sub>', 'T2', s2.T, wgN(s2.T, 1), '°C'], ['φ<sub>2</sub>', 'phi2', s2.phi * 100, wgN(s2.phi * 100, 0), '%'], ['ω<sub>2</sub>', 'w2', s2.w, wgN(s2.w, 4), 'kg/kg'],
    ['h<sub>2</sub>', 'h2', s2.h, wgN(s2.h, 1), 'kJ/kg'], ['h<sub>2</sub> − h', 'dh', s2.h - s1.h, wgN(s2.h - s1.h, 1), 'kJ/kg'], ['ω − ω<sub>2</sub>', 'dw', s1.w - s2.w, wgN(s1.w - s2.w, 4), 'kg/kg']]);
  return {svg: '<svg viewBox="0 0 640 392" role="img" aria-label="1 bar 습공기선도 — 건구온도와 습도비 축, 상대습도 곡선과 습구선, 지금 상태점과 공정 끝 상태점">' + g + '</svg>', out: wgOut(rows)};
}
// ── 반데르발스 등온선(응용열역학 ch11 1절): 환산 좌표 p_R = 8T_R/(3v_R−1) − 3/v_R². v_R = 1 에서 기울기 6(1−T_R) · 휨 18(T_R−1) 이 둘 다 0 인 것은 T_R = 1(임계등온선)뿐이다.
//   T_R < 1 이면 (∂p/∂v)_T = 0 ⇔ 4T_R v_R³ = (3v_R−1)² 의 근 둘(극소 · 극대)이 생겨 S 자로 꺾이고, T_R ≥ 1 이면 늘 내리막이다. 이상기체선은 Z_c = 3/8 이라 p_R = (8/3)T_R/v_R.
function wgVdwP(T, v){ return 8 * T / (3 * v - 1) - 3 / (v * v); }
function wgVdwExtrema(T){
  var f = function(v){ return 4 * T * v * v * v - (3 * v - 1) * (3 * v - 1); }, out = [], n = 4000, i, k, lo, hi, m;
  for(i = 0; i < n; i++){
    lo = 0.34 + 5.66 * i / n; hi = 0.34 + 5.66 * (i + 1) / n;
    if(f(lo) * f(hi) < 0){ for(k = 0; k < 50; k++){ m = (lo + hi) / 2; if(f(lo) * f(m) <= 0) hi = m; else lo = m; } out.push((lo + hi) / 2); }
  }
  return out;
}
// 화면 y 가 [ymin, ymax] 밖인 부분을 선분 단위로 잘라 낸 폴리라인 묶음(바깥으로 치솟는 곡선을 그림 틀에서 끊는다)
function wgClipRuns(pts, ymin, ymax){
  var runs = [], cur = null, i, a, b, d, t0, t1, ta, tb;
  for(i = 0; i < pts.length - 1; i++){
    a = pts[i]; b = pts[i + 1]; d = b[1] - a[1]; t0 = 0; t1 = 1;
    if(d === 0){ if(a[1] < ymin || a[1] > ymax){ cur = null; continue; } }
    else { ta = (ymin - a[1]) / d; tb = (ymax - a[1]) / d; t0 = Math.max(0, Math.min(ta, tb)); t1 = Math.min(1, Math.max(ta, tb)); }
    if(t0 >= t1){ cur = null; continue; }
    if(!cur || t0 > 0){ cur = [[a[0] + (b[0] - a[0]) * t0, a[1] + d * t0]]; runs.push(cur); }
    cur.push([a[0] + (b[0] - a[0]) * t1, a[1] + d * t1]);
    if(t1 < 1) cur = null;
  }
  return runs;
}
// 창 사각형으로 꺾은선을 자른 조각들 — 중첩 svg 로 가려도 감사 자는 가려진 기하까지 세므로 처음부터 안 그린다(wgClipRuns 는 y 만 자른다)
function wgClipRect(pts, x0, y0, x1, y1){
  var runs = [], cur = null, i, a, b, dx, dy, t0, t1, ok, k, pp, qq, r;
  for(i = 0; i < pts.length - 1; i++){
    a = pts[i]; b = pts[i + 1]; dx = b[0] - a[0]; dy = b[1] - a[1]; t0 = 0; t1 = 1; ok = true;
    pp = [-dx, dx, -dy, dy]; qq = [a[0] - x0, x1 - a[0], a[1] - y0, y1 - a[1]];
    for(k = 0; k < 4 && ok; k++){
      if(pp[k] === 0){ if(qq[k] < 0) ok = false; }
      else { r = qq[k] / pp[k]; if(pp[k] < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); }
    }
    if(!ok || t0 >= t1){ cur = null; continue; }
    if(!cur || t0 > 0){ cur = [[a[0] + dx * t0, a[1] + dy * t0]]; runs.push(cur); }
    cur.push([a[0] + dx * t1, a[1] + dy * t1]);
    if(t1 < 1) cur = null;
  }
  return runs;
}
function wgVdw(p){
  var T = p.Tr, X0 = 70, X1 = 600, V0 = 0.4, V1 = 3, Y0 = 248, Y1 = 30, YBOT = 278, PM = 3, PBOT = -0.5, N = 360, ext = wgVdwExtrema(T), p1 = wgVdwP(T, 1), s1 = 6 * (1 - T);
  function X(v){ return X0 + (v - V0) / (V1 - V0) * (X1 - X0); } function Y(q){ return Y0 - q / PM * (Y0 - Y1); }
  function curve(fn){ var pts = [], k, v; for(k = 0; k <= N; k++){ v = V0 + (V1 - V0) * k / N; pts.push([X(v), Y(fn(v))]); } return pts; }
  function draw(pts, cls){ return wgClipRuns(pts, Y1, YBOT).map(function(r){ return wgPoly(r, cls); }).join(''); }
  var g = wgArrow(X0, Y0, X1 + 20, Y0, 'wg-ax') + wgLine(X0, YBOT, X0, Y1 - 12, 'wg-ax') + wgText(X0 + 8, Y1 - 6, wgSub('p', 'R'), 'wg-sub', 'start') + wgText(X1 + 20, Y0 - 16, wgSub('v', 'R'), 'wg-sub', 'end') +
    wgLine(X(1), Y0, X(1), Y(1), 'wg-ax wg-dash') + wgLine(X0, Y(1), X(1), Y(1), 'wg-ax wg-dash');
  [1, 2, 3].forEach(function(t){ g += wgLine(X(t), Y0 - 4, X(t), Y0 + 4, 'wg-ax') + wgText(X(t), Y0 + 18, String(t), 'wg-sub') + wgLine(X0 - 4, Y(t), X0, Y(t), 'wg-ax') + wgText(X0 - 8, Y(t) + 5, String(t), 'wg-sub', 'end'); });
  var ly = 40, leg = function(cls, html){ var r = wgLine(380, ly, 412, ly, cls) + wgText(420, ly + 5, html, 'wg-sub', 'start'); ly += 22; return r; };
  g += leg('wg-hi wg-thick', wgSub('T', 'R') + ' = ' + wgN(T, 2));
  if(p.crit){ g += draw(curve(function(v){ return wgVdwP(1, v); }), 'wg-ln wg-nofill') + wgDot(X(1), Y(1), 4.5, 'wg-dot') + wgText(X(1) + 8, Y(1) - 10, '임계점', 'wg-sub', 'start') + leg('wg-ln', '임계등온선 ' + wgSub('T', 'R') + ' = 1'); }
  if(p.ideal){ g += draw(curve(function(v){ return 8 / 3 * T / v; }), 'wg-ax wg-dash') + leg('wg-ax wg-dash', '이상기체 같은 T'); }
  g += draw(curve(function(v){ return wgVdwP(T, v); }), 'wg-hi wg-nofill wg-thick') + draw([[X(0.7), Y(p1 - 0.3 * s1)], [X(1.3), Y(p1 + 0.3 * s1)]], 'wg-hi wg-dash') + leg('wg-hi wg-dash', wgSub('v', 'R') + ' = 1 의 접선');
  if(p1 >= PBOT && p1 <= PM) g += wgDot(X(1), Y(p1), 5.5, 'wg-dothi');
  ext.forEach(function(v, j){ var q = wgVdwP(T, v); if(q >= PBOT && q <= PM){ var nearCrit = Math.hypot(X(v) - X(1), Y(q) - Y(1)) < 26; g += wgDot(X(v), Y(q), 4.5, 'wg-dot') + wgText(X(v) + (nearCrit ? -8 : 8), Y(q) + (j ? -8 : 16), j ? '극대' : '극소', 'wg-sub', nearCrit ? 'end' : 'start'); } });
  return {svg: '<svg viewBox="0 0 640 300" role="img" aria-label="반데르발스 등온선을 환산 압력과 환산 비체적 평면에 그린 그림 — 임계온도에서 변곡점의 기울기가 0이고 그보다 낮으면 S자로 꺾인다">' + g + '</svg>',
    out: wgOut([['T<sub>R</sub>', 'Tr', T, wgN(T, 2), ''], ['v<sub>R</sub> = 1 에서 p<sub>R</sub>', 'p1', p1, wgN(p1, 3), ''], ['v<sub>R</sub> = 1 에서 기울기', 's1', s1, wgN(s1, 3), ''],
      ['v<sub>R</sub> = 1 에서 휨(2계 미분)', 'c1', 18 * (T - 1), wgN(18 * (T - 1), 3), ''], ['극값 개수', 'ne', ext.length, String(ext.length), '']])};
}
// ── RC 완전응답 v(t) = V∞ + (V0 − V∞)e^(−t/τ) (전기전자 ch04 7절, 2026-11-23 visual-audit): R · C 슬라이더가 τ 를, V0 · V∞ 가 출발 · 도착을 바꾼다.
//   가로축은 0 ~ tmax 로 고정이다 — τ 가 바뀌면 곡선이 실제로 빨라지고 느려진다(축을 5τ 에 맞추면 모양이 늘 같아 보인다). R kΩ · C µF → τ = R·C·10⁻³ s.
function wgRcTau(p){ return p.R * p.C * 1e-3; }
function wgRcAt(p, t){ return p.Vinf + (p.V0 - p.Vinf) * Math.exp(-t / wgRcTau(p)); }
function wgRcResp(p){
  var tau = wgRcTau(p), vmax = 12, x0 = 70, x1 = 590, y0 = 250, y1 = 30, i;
  function X(t){ return x0 + t / p.tmax * (x1 - x0); } function Y(v){ return y0 - v / vmax * (y0 - y1); }
  var g = wgArrow(x0, y0, x1 + 20, y0, 'wg-ax') + wgArrow(x0, y0 + 4, x0, y1 - 6, 'wg-ax') + wgText(638, y0 + 20, 't (s)', 'wg-sub', 'end') +
    wgText(x0 + 8, y1 + 2, wgSub('v', 'C') + ' (V)', 'wg-sub', 'start') + wgText(x0, y0 + 20, '0', 'wg-sub') + wgText(x1, y0 + 20, wgN(p.tmax, p.tmax < 10 ? 1 : 0), 'wg-sub');
  [0, 5, 10].forEach(function(v){ g += wgLine(x0 - 4, Y(v), x0, Y(v), 'wg-ax') + wgText(x0 - 8, Y(v) + 5, String(v), 'wg-sub', 'end'); });
  g += wgLine(x0, Y(p.Vinf), x1, Y(p.Vinf), 'wg-ax wg-dash') + wgText(x1 + 6, Math.min(Y(p.Vinf) + 5, y0 - 14), wgSub('V', '∞'), 'wg-sub', 'start');
  if(Math.abs(p.V0 - p.Vinf) > 1e-9){   // 출발점에서 최종값 수평선까지 가는 접선 — τ 에서 만난다(그림 오른쪽 끝에서 자른다)
    var tt = Math.min(tau, p.tmax), vt = p.V0 + (p.Vinf - p.V0) * tt / tau;
    g += wgLine(X(0), Y(p.V0), X(tt), Y(vt), 'wg-ax wg-dash');
  }
  function trace(end, tx, vy){
    var times = [0, end], dt = Math.min(end / 240, tau / 20);
    for(var j = 1; j <= 240 && j * dt < end; j++) times.push(j * dt);
    if(tau < end) times.push(tau);
    return times.sort(function(a, b){ return a - b; }).map(function(t){ return [tx(t), vy(wgRcAt(p, t))]; });
  }
  var pts = trace(p.tmax, X, Y);
  g += wgPoly(pts, 'wg-hi wg-nofill wg-thick') + wgDot(X(0), Y(p.V0), 4.5, 'wg-dot') + wgText(x0 + 10, Y(p.V0) + (p.V0 > p.Vinf ? -10 : 18), wgSub('V', '0') + ' = ' + wgN(p.V0, 1), 'wg-sub', 'start');
  var vtau = wgRcAt(p, tau);
  if(tau <= p.tmax){
    g += wgLine(X(tau), y0, X(tau), Y(vtau), 'wg-ln wg-dash') + wgDot(X(tau), Y(vtau), 5.5, 'wg-dothi') + wgText(X(tau), y0 + 38, 'τ', 'wg-hit') +
      wgText(x1, y1 + 22, 't = τ 에서 ' + wgN(vtau, 2) + (p.V0 === p.Vinf ? ' V (변화 없음)' : ' V (변화량의 63 %)'), 'wg-hit', 'end');   // 곡선 · 접선과 안 겹치게 위 가장자리 고정
  }
  // τ · 5τ 이름은 눈금 숫자 줄(0 · 끝값) 아래 줄 — 한 줄에 두면 τ 가 작을 때 0 · τ · 5τ 가 겹쳤다. 5τ 이름은 τ 와 30 px 이상 떨어질 때만
  if(5 * tau <= p.tmax) g += wgLine(X(5 * tau), y0 - 5, X(5 * tau), y0 + 5, 'wg-ax') + (X(5 * tau) - X(tau) >= 30 ? wgText(X(5 * tau), y0 + 38, '5τ', 'wg-sub') : '');
  else g += wgText(x1, y1 + 2, '5τ = ' + wgN(5 * tau, 1) + ' s 는 이 가로축 밖', 'wg-sub', 'end');
  var dir = p.Vinf > p.V0 + 1e-9 ? '충전' : (p.Vinf < p.V0 - 1e-9 ? '방전' : '변화 없음');
  // 가로축은 공통으로 유지하고, 응답이 왼쪽 끝에 몰리면 시작 부분을 따로 확대한다.
  var end = p.tmax, height = 298;
  function ms(t){ return Number((t * 1000).toPrecision(6)).toString(); }
  function seconds(name, key, t){
    return t < 0.1 ? [name, key, t, ms(t), 'ms'] : [name, key, t, Number(t.toPrecision(6)).toString(), 's'];
  }
  while(tau > 0 && end >= tau * 50) end /= 10;
  if(end < p.tmax && p.V0 !== p.Vinf){
    height = 488;
    var tx = function(t){ return x0 + t / end * (x1 - x0); };
    var vy = function(v){ return 452 - v / vmax * 121; };
    g += wgText(x0, 319, '초기 구간 확대 · 가로축 ' + Math.round(p.tmax / end) + '배', 'wg-sub', 'start') +
      wgText(x1, 319, 'τ = ' + ms(tau) + ' ms', 'wg-hit', 'end') +
      wgLine(x0, 331, x0, 452, 'wg-ax') + wgLine(x0, 452, x1, 452, 'wg-ax') +
      wgText(x0 - 8, 457, '0', 'wg-sub', 'end') + wgText(x0 - 8, vy(10) + 5, '10 V', 'wg-sub', 'end') +
      wgLine(x0, vy(p.Vinf), x1, vy(p.Vinf), 'wg-ax wg-dash') +
      wgPoly(trace(end, tx, vy), 'wg-hi wg-nofill wg-thick') +
      wgLine(tx(tau), 452, tx(tau), vy(vtau), 'wg-ln wg-dash') + wgDot(tx(tau), vy(vtau), 5, 'wg-dothi') +
      wgText(tx(tau), 476, 'τ', 'wg-hit') + wgText(x1, 476, ms(end) + ' ms', 'wg-sub', 'end');
  }
  return {svg: '<svg viewBox="0 0 640 ' + height + '" role="img" aria-label="RC 회로 커패시터 전압의 시간 곡선과 시정수 표시' + (height > 298 ? ', 초기 ' + ms(end) + ' ms 확대' : '') + '">' + g + '</svg>',
    out: wgOut([seconds('τ', 'tau', tau), seconds('5τ', 't5', 5 * tau), ['v<sub>C</sub>(τ)', 'vtau', vtau, wgN(vtau, 2), 'V'], ['갈래', 'dir', dir, dir, ''],
      ['V<sub>0</sub>', 'V0', p.V0, wgN(p.V0, 1), 'V'], ['V<sub>∞</sub>', 'Vinf', p.Vinf, wgN(p.Vinf, 1), 'V']])};
}
// ── BJT 스위치(전기전자 ch07 3절): v_in → i_B = (v_in − Vγ)/R_B → 활성 i_C = β i_B, 포화 i_C = (V_CC − V_CE(sat))/R_C. 이상화한 출력 곡선군과 부하선의 교점 Q.
//   전류는 mA(V 를 kΩ 으로 나눈 값). 곡선은 (0,0) → (V_CE(sat), 0) → 위로 수직 → 수평(활성 구간 i_C = β i_B)으로 그린다 — 포화 쪽 Q 가 그 수직 변 위에 놓인다.
function wgBjtState(p, vin){
  var ib = Math.max(0, (vin - p.Vg) / p.Rb), icsat = (p.Vcc - p.Vsat) / p.Rc, ic, vce, mode;
  if(ib <= 0){ ic = 0; vce = p.Vcc; mode = '차단'; }
  else if(p.beta * ib < icsat){ ic = p.beta * ib; vce = p.Vcc - ic * p.Rc; mode = '활성'; }
  else { ic = icsat; vce = p.Vsat; mode = '포화'; }
  return {ib: ib, ic: ic, vce: vce, mode: mode, icsat: icsat, ibmin: icsat / p.beta};
}
function wgBjt(p){
  var s = wgBjtState(p, p.vin), x0 = 310, x1 = 560, y0 = 250, y1 = 34, icmax = p.Vcc / p.Rc * 1.1, g = '';
  function X(v){ return x0 + v / p.Vcc * (x1 - x0); } function Y(i){ return y0 - Math.min(i, icmax) / icmax * (y0 - y1); }
  // 왼쪽: 스위치 회로
  g += wgText(110, 22, wgSub('V', 'CC') + ' = ' + wgN(p.Vcc, 1) + ' V', 'wg-sub') + wgLine(70, 30, 150, 30, 'wg-ax') + wgLine(110, 30, 110, 66, 'wg-ln') +
    '<rect x="102" y="66" width="16" height="44" class="wg-el"/>' + wgText(96, 94, wgSub('R', 'C'), 'wg-t', 'end') + wgLine(110, 110, 110, 128, 'wg-ln') + wgDot(110, 128, 3.5, 'wg-dot') +
    wgLine(110, 128, 110, 158, 'wg-ln') + wgLine(110, 158, 88, 170, 'wg-ln') + wgLine(88, 190, 110, 202, 'wg-ln') + wgLine(110, 202, 110, 232, 'wg-ln') + wgArrow(96, 195, 110, 202, 'wg-ink') +
    wgLine(88, 156, 88, 204, 'wg-ink') + wgLine(88, 180, 60, 180, 'wg-ln') + '<rect x="30" y="172" width="30" height="16" class="wg-el"/>' + wgLine(30, 180, 12, 180, 'wg-ln') +
    wgText(45, 166, wgSub('R', 'B'), 'wg-t') + wgText(12, 202, wgSub('v', 'in') + ' = ' + wgN(p.vin, 1) + ' V', 'wg-hit', 'start') +
    wgLine(94, 232, 126, 232, 'wg-ax') + wgLine(100, 238, 120, 238, 'wg-ax') + wgLine(106, 244, 114, 244, 'wg-ax') +
    wgLine(110, 128, 168, 128, 'wg-ln') + wgText(172, 132, wgSub('v', 'CE') + ' = ' + wgN(s.vce, 2) + ' V', 'wg-hit', 'start') +
    wgText(172, 153, wgSub('i', 'C') + ' = ' + wgN(s.ic, 2) + ' mA', 'wg-sub', 'start') + wgText(172, 175, s.mode + ' 모드', 'wg-hit', 'start');   // 줄 간격 21 · 22 — 15px 글자 상자(높이 ~19)가 안 겹친다
  // 오른쪽: i_C – v_CE 평면
  g += wgArrow(x0, y0, x1 + 18, y0, 'wg-ax') + wgArrow(x0, y0 + 4, x0, y1 - 8, 'wg-ax') + wgText(x1 + 24, y0 + 5, wgSub('v', 'CE'), 'wg-sub', 'start') + wgText(x0 + 8, y1 - 14, wgSub('i', 'C') + ' (mA)', 'wg-sub', 'start') + wgText(x0, y0 + 40, '점선 부하선 · 굵은 선 지금의 ' + wgSub('i', 'B'), 'wg-sub', 'start') +
    wgText(X(p.Vcc), y0 + 20, wgSub('V', 'CC'), 'wg-sub') + wgText(x0, y0 + 20, '0', 'wg-sub') + wgText(x0 - 6, Y(p.Vcc / p.Rc) + 5, wgN(p.Vcc / p.Rc, 1), 'wg-sub', 'end');
  [0.2, 0.4, 0.6, 0.8, 1].forEach(function(m){   // 이상화한 출력 곡선군 — i_B 는 포화에 딱 맞는 값(i_B(min))의 배수
    var lv = m * s.icsat;
    g += wgPoly([[X(0), Y(0)], [X(p.Vsat), Y(0)], [X(p.Vsat), Y(lv)], [X(p.Vcc), Y(lv)]], 'wg-ax wg-nofill');
    g += wgText(X(p.Vcc) + 4, Y(lv) + 4, wgN(m * s.ibmin * 1000, 0), 'wg-sub', 'start');
  });
  g += wgText(X(p.Vcc) + 4, Y(s.icsat) - 22, wgSub('i', 'B') + ' (µA)', 'wg-sub', 'start');   // 맨 위 곡선 숫자(Y+4)와 한 줄(~19) 넘게 띄운다
  var lvq = p.beta * s.ib;
  g += wgPoly([[X(0), Y(0)], [X(p.Vsat), Y(0)], [X(p.Vsat), Y(lvq)], [X(p.Vcc), Y(lvq)]], 'wg-hi wg-nofill wg-thick') +
    wgLine(X(0), Y(p.Vcc / p.Rc), X(p.Vcc), Y(0), 'wg-ln wg-dash') +
    wgLine(X(s.vce), y0, X(s.vce), Y(s.ic), 'wg-hi wg-dash') + wgDot(X(s.vce), Y(s.ic), 5.5, 'wg-dothi');
  // Q 이름: 출력 곡선군 · 부하선 · 점선 · 축 · 곡선 옆 숫자 글자를 피하는 자리(처음 자리는 아래 규칙, 막히면 둘레)
  var qAv = [wgBox(x1 + 24 + 15, y0, 30), wgBox(x0 + 8 + 27, y1 - 19, 54), wgBox(X(s.vce), Y(s.ic), 12),wgBox(X(p.Vcc) + 4 + 18, Y(s.icsat) - 27, 50), wgBox(X(p.Vcc), y0 + 15, 30), wgBox(x0, y0 + 15, 14), wgBox(x0 - 21, Y(p.Vcc / p.Rc), 30)];
  [0.2, 0.4, 0.6, 0.8, 1].forEach(function(m){
    var lv = m * s.icsat;
    qAv = qAv.concat(wgPolyBoxes([[X(0), Y(0)], [X(p.Vsat), Y(0)], [X(p.Vsat), Y(lv)], [X(p.Vcc), Y(lv)]], 2), [wgBox(X(p.Vcc) + 4 + 18, Y(lv) - 1, 36)]);
  });
  qAv = qAv.concat(wgPolyBoxes([[X(0), Y(0)], [X(p.Vsat), Y(0)], [X(p.Vsat), Y(lvq)], [X(p.Vcc), Y(lvq)]], 2),
    wgSegBoxes([[X(0), Y(p.Vcc / p.Rc), X(p.Vcc), Y(0)], [X(s.vce), y0, X(s.vce), Y(s.ic)], [x0, y0, x1 + 18, y0], [x0, y0 + 4, x0, y1 - 8]], 2));
  var qPre = X(s.vce) > x1 - 30 ? [[0, -19]] : Y(s.ic) < y1 + 30 ? [[-15, 11]] : [[13, -17]];
  var qS = wgSpot(X(s.vce), Y(s.ic), 14, wgRingCands(14, qPre), qAv, [x0 + 2, y1 - 10, x1 + 14, y0 - 2]);
  g += wgText(qS.x, qS.y, 'Q', 'wg-hit');
  // Q 자리: 차단(오른쪽 끝)은 부하선이 왼쪽 위에서 내려오니 점 바로 위 · 포화(위 가장자리)는 부하선이 왼쪽 위 · 곡선이 오른쪽이라 왼쪽 아래 · 활성은 오른쪽 위
  var margin = s.ib > 0 ? s.ib / s.ibmin : 0;
  return {svg: '<svg viewBox="0 0 640 304" role="img" aria-label="BJT 스위치 회로와, 출력 곡선군 위에서 부하선과 만나는 동작점 Q">' + g + '</svg>',
    out: wgOut([['i<sub>B</sub>', 'ib', s.ib * 1000, wgN(s.ib * 1000, 1), 'µA'], ['i<sub>B(min)</sub>', 'ibmin', s.ibmin * 1000, wgN(s.ibmin * 1000, 1), 'µA'], ['i<sub>C</sub>', 'ic', s.ic, wgN(s.ic, 2), 'mA'],
      ['v<sub>CE</sub>', 'vce', s.vce, wgN(s.vce, 2), 'V'], ['모드', 'mode', s.mode, s.mode, ''], [wgFracHtml('i<sub>B</sub>', 'i<sub>B(min)</sub>'), 'margin', margin, wgN(margin, 1), '배']])};
}
// ── PWM → RC 저역통과(전기전자 ch10 2절): 시간을 주기 T = 1 로 두고, 켜짐 D 동안 V_OH 로 · 나머지 동안 0 으로 충방전한다. ratio = τ/T.
//   n 주기를 0 V 에서 출발해 그대로 그린다(차오르는 과도가 보인다). 정상 상태 값은 닫힌 식: a = e^(−D/ratio), b = e^(−(1−D)/ratio), v_max = V_OH (1 − a)/(1 − ab), v_min = b v_max.
function wgPwmSteady(D, ratio){ var a = Math.exp(-D / ratio), b = Math.exp(-(1 - D) / ratio), hi = (1 - a) / (1 - a * b); return {hi: hi, lo: hi * b}; }
function wgPwm(p){
  var D = p.D, ratio = p.ratio, n = Math.round(p.n), x0 = 70, x1 = 600, i, j, m = 14;
  function X(t){ return x0 + t / n * (x1 - x0); } var yh0 = 118, yh1 = 40, yb0 = 276, yb1 = 160;
  function Yq(v){ return yh0 - v * (yh0 - yh1); } function Yo(v){ return yb0 - v * (yb0 - yb1); }
  var sq = [[X(0), Yq(D >= 1 ? 1 : 0)]], out = [[X(0), Yo(0)]], v = 0, t0, vh;
  if(D <= 0) sq.push([X(n), Yq(0)]);
  else if(D >= 1) sq.push([X(n), Yq(1)]);
  for(i = 0; i < n; i++){
    if(D > 0 && D < 1) sq.push([X(i), Yq(1)], [X(i + D), Yq(1)], [X(i + D), Yq(0)], [X(i + 1), Yq(0)]);
    for(j = 1; j <= m; j++){ out.push([X(i + D * j / m), Yo(1 + (v - 1) * Math.exp(-D * j / m / ratio))]); }
    vh = 1 + (v - 1) * Math.exp(-D / ratio);
    for(j = 1; j <= m; j++){ out.push([X(i + D + (1 - D) * j / m), Yo(vh * Math.exp(-(1 - D) * j / m / ratio))]); }
    v = vh * Math.exp(-(1 - D) / ratio);
  }
  var st = wgPwmSteady(D, ratio);
  var g = wgLine(x0, yh0, x1, yh0, 'wg-ax') + wgPoly(sq, 'wg-ln wg-nofill wg-thick') + wgText(x0 - 8, yh1 + 5, wgSub('V', 'OH'), 'wg-sub', 'end') + wgText(x0 - 8, yh0 + 5, '0', 'wg-sub', 'end') +
    wgText(x0, yh1 - 14, 'PWM 신호 (켜짐 ' + wgN(D * 100, 0) + ' %)', 'wg-sub', 'start') +
    wgLine(x0, yb0, x1, yb0, 'wg-ax') + wgText(x0 - 8, yb0 + 5, '0', 'wg-sub', 'end') + wgText(x0 - 8, yb1 + 5, wgSub('V', 'OH'), 'wg-sub', 'end') +
    wgLine(x0, Yo(D), x1, Yo(D), 'wg-ax wg-dash') + wgText(x1 + 4, Math.min(Yo(D) + 5, yb0 - 12), '평균', 'wg-sub', 'start') +
    wgPoly(out, 'wg-hi wg-nofill wg-thick') + wgText(x0, yb1 - 14, 'RC 필터 출력 (τ = ' + wgN(ratio, 1) + ' 주기)', 'wg-sub', 'start');
  for(i = 0; i <= n; i += (n > 16 ? 5 : 2)) g += wgLine(X(i), yb0, X(i), yb0 + 4, 'wg-ax') + wgText(X(i), yb0 + 20, String(i), 'wg-sub');
  g += wgText(x1, yb0 + 38, '시간 (주기 T 단위)', 'wg-sub', 'end');
  return {svg: '<svg viewBox="0 0 640 324" role="img" aria-label="PWM 네모 파형과, RC 저역통과 필터를 지난 출력 파형 및 평균선">' + g + '</svg>',
    out: wgOut([['D', 'D', D, wgN(D, 2), ''], [wgFracHtml('τ', 'T'), 'ratio', ratio, wgN(ratio, 1), ''], ['평균 D V<sub>OH</sub>', 'avg', D * p.Voh, wgN(D * p.Voh, 2), 'V'],
      ['정상 v<sub>max</sub>', 'vmax', st.hi * p.Voh, wgN(st.hi * p.Voh, 3), 'V'], ['정상 v<sub>min</sub>', 'vmin', st.lo * p.Voh, wgN(st.lo * p.Voh, 3), 'V'],
      ['잔물결', 'ripple', (st.hi - st.lo) * p.Voh, wgN((st.hi - st.lo) * p.Voh, 3), 'V'], ['정착 약 5τ', 'settle', 5 * ratio, wgN(5 * ratio, 1), '주기']])};
}
// ── 1차 저역통과 필터(전기전자 ch16 2절): G = ω0/(ω0 + jω) = 1/(1 + j r), r = ω/ω0 — r 은 로그 슬라이더(lr = log10 r). 위: 입력 · 출력 파형(입력 두 주기)과 봉우리 사이 지연, 아래: |G| 와 ∠G 곡선 위 현재 점.
function wgLpfG(r){ return {m: 1 / Math.sqrt(1 + r * r), ph: -Math.atan(r) * 180 / Math.PI}; }
function wgLpf(p){
  var r = Math.pow(10, p.lr), gg = wgLpfG(r), w = r * p.w0, x0 = 70, x1 = 600, yc = 90, kA = 52, i, g = '';
  function XU(u){ return x0 + u / 2 * (x1 - x0); }
  var inp = [], outp = [];
  for(i = 0; i <= 240; i++){ var u = 2 * i / 240; inp.push([XU(u), yc - Math.sin(2 * Math.PI * u) * kA]); outp.push([XU(u), yc - gg.m * Math.sin(2 * Math.PI * u + gg.ph * Math.PI / 180) * kA]); }
  g += wgLine(x0, yc, x1, yc, 'wg-ax') + wgPoly(inp, 'wg-ax wg-dash') + wgPoly(outp, 'wg-hi wg-nofill wg-thick') + wgText(x0, yc + kA + 22, '입력(점선) 진폭 ' + wgN(p.A, 1) + ' V, 출력 진폭 ' + wgN(p.A * gg.m, 2) + ' V', 'wg-sub', 'start');
  var uin = 0.25, uout = 0.25 - gg.ph / 360;
  if(Math.abs(gg.ph) > 1){
    g += wgLine(XU(uin), yc - kA - 4, XU(uin), yc - kA - 16, 'wg-ax') + wgLine(XU(uout), yc - gg.m * kA - 4, XU(uout), yc - kA - 16, 'wg-ax') + wgArrow(XU(uin), yc - kA - 12, XU(uout), yc - kA - 12, 'wg-hi') +
      wgText((XU(uin) + XU(uout)) / 2, yc - kA - 22, 'Δt = ' + wgN(-gg.ph * Math.PI / 180 / w * 1000, 2) + ' ms', 'wg-hit');
  }
  // 아래 둘: 크기(왼쪽) · 위상(오른쪽) — 가로는 log10(ω/ω0) = −1 ~ 1
  var ax0 = 70, ax1 = 290, bx0 = 380, bx1 = 600, ty0 = 300, ty1 = 200;
  function GX(l, a, b){ return a + (l + 1) / 2 * (b - a); } function GM(m){ return ty0 - m * (ty0 - ty1); } function GP(ph){ return ty1 - ph / 90 * (ty0 - ty1); }
  var mp = [], pp = [];
  for(i = 0; i <= 120; i++){ var l = -1 + 2 * i / 120, q = wgLpfG(Math.pow(10, l)); mp.push([GX(l, ax0, ax1), GM(q.m)]); pp.push([GX(l, bx0, bx1), GP(q.ph)]); }
  g += wgLine(ax0, ty0, ax1, ty0, 'wg-ax') + wgLine(ax0, ty0, ax0, ty1 - 6, 'wg-ax') + wgPoly(mp, 'wg-ln wg-nofill wg-thick') + wgLine(ax0, GM(Math.SQRT1_2), ax1, GM(Math.SQRT1_2), 'wg-ax wg-dash') +
    wgText(ax0 - 6, GM(1) + 5, '1', 'wg-sub', 'end') + wgText(ax0 - 6, GM(0) + 5, '0', 'wg-sub', 'end') + wgText(ax0 + 6, ty1 - 12, '|G|', 'wg-sub', 'start') +
    wgLine(bx0, ty1, bx1, ty1, 'wg-ax') + wgLine(bx0, ty1, bx0, ty0 + 6, 'wg-ax') + wgPoly(pp, 'wg-ln wg-nofill wg-thick') + wgLine(bx0, GP(-45), bx1, GP(-45), 'wg-ax wg-dash') +
    wgText(bx0 - 6, GP(0) + 5, '0°', 'wg-sub', 'end') + wgText(bx0 - 6, GP(-90) + 5, '−90°', 'wg-sub', 'end') + wgText(bx0 + 6, ty0 + 20, '∠G', 'wg-sub', 'start');
  [[-1, '0.1'], [0, '1'], [1, '10']].forEach(function(tk){
    g += wgLine(GX(tk[0], ax0, ax1), ty0, GX(tk[0], ax0, ax1), ty0 + 4, 'wg-ax') + wgText(GX(tk[0], ax0, ax1) - (tk[0] < 0 ? 2 : 0), ty0 + 20, tk[1], 'wg-sub', tk[0] < 0 ? 'start' : 'middle') +
      wgLine(GX(tk[0], bx0, bx1), ty1, GX(tk[0], bx0, bx1), ty1 - 4, 'wg-ax') + wgText(GX(tk[0], bx0, bx1) - (tk[0] < 0 ? 2 : 0), ty1 - 8, tk[1], 'wg-sub', tk[0] < 0 ? 'start' : 'middle');
  });
  g += wgFrac((ax0 + ax1) / 2 + 43, ty0 + 38, 'ω', wgSub('ω', '0'), 'wg-sub') +
    wgLine(GX(p.lr, ax0, ax1), ty0, GX(p.lr, ax0, ax1), GM(gg.m), 'wg-hi wg-dash') + wgDot(GX(p.lr, ax0, ax1), GM(gg.m), 5.5, 'wg-dothi') +
    wgLine(GX(p.lr, bx0, bx1), ty1, GX(p.lr, bx0, bx1), GP(gg.ph), 'wg-hi wg-dash') + wgDot(GX(p.lr, bx0, bx1), GP(gg.ph), 5.5, 'wg-dothi');
  var delay = -gg.ph * Math.PI / 180 / w * 1000;
  return {svg: '<svg viewBox="0 0 640 360" role="img" aria-label="저역통과 필터의 입력 · 출력 파형과, 크기 · 위상 곡선 위의 현재 주파수 점">' + g + '</svg>',
    out: wgOut([[wgFracHtml('ω', 'ω<sub>0</sub>'), 'r', r, wgN(r, 2), ''], ['ω', 'w', w, wgN(w, 0), 'rad/s'], ['f', 'f', w / (2 * Math.PI), wgN(w / (2 * Math.PI), 1), 'Hz'], ['|G|', 'mag', gg.m, wgN(gg.m, 3), ''],
      ['∠G', 'phase', gg.ph, wgN(gg.ph, 1), '°'], ['출력 진폭', 'vout', p.A * gg.m, wgN(p.A * gg.m, 2), 'V'], ['지연 Δt', 'delay', delay, wgN(delay, 2), 'ms']])};
}
// ── 회전 포물면과 세 국면(유체역학 ch03 6절): 반지름 R · 처음 깊이 h0 · 통 높이 H 인 원통이 ω 로 돈다. z_s(r) = h_c + ω²r²/(2g).
//   ① 부피 보존 h_c = h0 − ω²R²/(4g) (가장자리 ≤ H) → ② 넘침(수면이 테두리 H 에 걸림) h_c = H − ω²R²/(2g) → ③ h_c < 0 이면 바닥이 드러나 r0 = √(−h_c / k), k = ω²/(2g).
//   넘치기 전에 바닥이 먼저 드러나는 통(H > 2h0)은 V0 = (πω²/4g)(R² − r0²)² 로 r0 를 낸다(phase 3).
var WG_G = 9.81;
function wgRotState(p, w){
  var k = w * w / (2 * WG_G), hv = p.h0 - k * p.R * p.R / 2, edge, hc;
  if(hv >= 0){
    edge = hv + k * p.R * p.R;
    if(edge <= p.H) return {phase: 0, hc: hv, edge: edge, r0: 0, k: k};
    hc = p.H - k * p.R * p.R;
    return hc >= 0 ? {phase: 1, hc: hc, edge: p.H, r0: 0, k: k} : {phase: 2, hc: hc, edge: p.H, r0: Math.sqrt(-hc / k), k: k};
  }
  var d = 2 * p.R * Math.sqrt(WG_G * p.h0) / w;   // R² − r0²
  edge = k * d;
  if(edge <= p.H) return {phase: 3, hc: -k * (p.R * p.R - d), edge: edge, r0: Math.sqrt(p.R * p.R - d), k: k};
  hc = p.H - k * p.R * p.R;
  return {phase: 2, hc: hc, edge: p.H, r0: Math.sqrt(-hc / k), k: k};
}
var WG_ROT_NAMES = ['① 부피 보존', '② 넘침 — 수면이 테두리에 걸림', '③ 바닥이 드러남', '③ 바닥이 드러남'];
function wgRotating(p){
  var s = wgRotState(p, p.w), cx = 210, hw = 120, yb = 250, sz = 180 / p.H, i, g = '';
  function X(r){ return cx + r / p.R * hw; } function Z(z){ return yb - z * sz; }
  var N = 60, top = [], r;
  for(i = 0; i <= N; i++){ r = s.r0 + (p.R - s.r0) * i / N; top.push([r, Math.max(0, s.hc + s.k * r * r)]); }
  var left = top.slice().reverse().map(function(q){ return [-q[0], q[1]]; });
  var poly = [[-p.R, 0]].concat(left).concat(top).concat([[p.R, 0]]);   // 바닥이 드러나면 top 이 (r0, 0) 에서 시작해 같은 식으로 닫힌다
  g += '<polygon points="' + poly.map(function(q){ return X(q[0]).toFixed(1) + ',' + Z(q[1]).toFixed(1); }).join(' ') + '" class="wg-band"/>';
  g += wgLine(cx - hw, Z(p.H), cx - hw, yb, 'wg-ink') + wgLine(cx + hw, Z(p.H), cx + hw, yb, 'wg-ink') + wgLine(cx - hw, yb, cx + hw, yb, 'wg-ink') + wgLine(cx, Z(p.H) - 10, cx, yb + 6, 'wg-ax wg-dash') +
    (s.r0 > 0 ? [left, top] : [left.concat(top)]).map(function(side){
      return wgPoly(side.map(function(q){ return [X(q[0]), Z(q[1])]; }), 'wg-hi wg-nofill wg-thick');
    }).join('') + wgLine(cx - hw - 6, Z(p.h0), cx - hw, Z(p.h0), 'wg-ax') + wgText(cx - hw - 10, Z(p.h0) + 5, wgSub('h', '0'), 'wg-sub', 'end') +
    wgLine(cx + hw, Z(p.H), cx + hw + 8, Z(p.H), 'wg-ax') + wgText(cx + hw + 12, Z(p.H) + 5, 'H', 'wg-sub', 'start') + wgText(cx, yb + 24, 'R = ' + wgN(p.R, 2) + ' m', 'wg-sub');
  // 이름 자리: 수면 곡선 · 벽 · 바닥 · 점선 축 · 점을 피하는 곳을 처음 자리 둘레에서 고른다(수면 모양이 ω 따라 바뀌어 고정 자리는 겹쳤다). 못 보는 것: 글자 폭 어림(110 · 100)
  var rAv = wgPolyBoxes(left.concat(top).map(function(q){ return [X(q[0]), Z(q[1])]; }), 2).concat(wgSegBoxes([[cx - hw, Z(p.H), cx - hw, yb], [cx + hw, Z(p.H), cx + hw, yb], [cx - hw, yb, cx + hw, yb], [cx, Z(p.H) - 10, cx, yb + 6]], 2), wgSegBoxes([[366, 60, 630, 60], [366, 86, 630, 86], [366, 112, 630, 112], [366, 146, 630, 146], [366, 172, 630, 172], [366, 198, 630, 198], [366, 220, 630, 220]], 12), [wgBox(cx, s.hc > 0 ? Z(s.hc) : yb, 12), [366, 36, 640, 232], wgBox(cx - hw - 10 - 9, Z(p.h0), 18)]), rLim = [cx - hw + 2, Z(p.H), cx + hw - 2, yb - 2];
  if(s.hc > 0){
    var hl = wgSpot(cx, Z(s.hc), 110, wgRingCands(110, [[60, 28], [-60, 28], [60, -28], [-60, -28], [0, Z(p.H) - 32 - Z(s.hc)], [63, -13]]), rAv, rLim, [4, 4, 636, 292]);
    g += wgDot(cx, Z(s.hc), 4.5, 'wg-dothi') + wgText(hl.x, hl.y, wgSub('h', 'c') + ' = ' + wgN(s.hc, 3) + ' m', 'wg-hit');
  } else {
    var rl = wgSpot(cx, yb, 100, wgRingCands(100, [[0, -65], [56, -28], [-56, -28], [0, Z(p.H) - 32 - yb]]), rAv, rLim, [4, 4, 636, 292]);
    g += wgDot(X(s.r0), yb, 4, 'wg-dothi') + wgText(rl.x, rl.y, wgSub('r', '0') + ' = ' + wgN(s.r0, 3) + ' m', 'wg-hit');
  }
  var names = ['① 부피 보존', '② 넘침 — 수면이 테두리 H 에 걸림', '③ 바닥이 드러남 — r<tspan dy="4" font-size="72%">0</tspan> 등장'], on = s.phase === 3 ? 2 : s.phase;
  names.forEach(function(nm, j){ g += wgText(370, 60 + j * 26, nm, j === on ? 'wg-hit' : 'wg-sub', 'start'); });
  var fParts = [
    [wgSub('h', 'c') + ' = ' + wgSub('h', '0') + ' − ', ['ω²R²', '4g']],
    [wgSub('h', 'c') + ' = H − ', ['ω²R²', '2g']],
    s.phase === 3
      ? ['R² − ' + wgSub('r', '0') + '² = ', ['2R√(g' + wgSub('h', '0') + ')', 'ω']]
      : [wgSub('r', '0') + ' = ', ['√(−2g' + wgSub('h', 'c') + ')', 'ω']]
  ][on];
  g += wgText(370, 60 + 3 * 26 + 8, '쓰는 식', 'wg-sub', 'start') + wgMathLine(370, 60 + 4 * 26 + 10, fParts, 'wg-t', 'start') + wgMathLine(370, 60 + 5 * 26 + 30, [wgSub('z', 's') + '(r) = ' + wgSub('h', 'c') + ' + ', ['ω²r²', '2g']], 'wg-sub', 'start');
  // 바닥에서 두 액체 지점의 정압을 비교한다. 축이 마른 뒤의 기준은 젖은 바닥의 안쪽 경계다.
  var dp = s.r0 > 0 ? 1000 * WG_G * s.edge : 0.5 * 1000 * p.w * p.w * p.R * p.R;
  return {svg: '<svg viewBox="0 0 640 296" role="img" aria-label="회전하는 원통 속 물의 자유표면 단면과, 지금 쓰는 국면의 식">' + g + '</svg>',
    out: wgOut([['ω', 'w', p.w, wgN(p.w, 1), 'rad/s'], ['국면', 'phase', WG_ROT_NAMES[s.phase], WG_ROT_NAMES[s.phase], ''], [s.r0 > 0 ? '연장선 h<sub>c</sub>' : 'h<sub>c</sub>', 'hc', s.hc, wgN(s.hc, 3), 'm'], ['가장자리 높이', 'edge', s.edge, wgN(s.edge, 3), 'm'],
      ['r<sub>0</sub>', 'r0', s.r0, s.r0 > 0 ? wgN(s.r0, 3) : '없음', s.r0 > 0 ? 'm' : ''], [s.r0 > 0 ? '바닥 ΔP 벽 − 젖은 경계' : '바닥 ΔP 벽 − 축', 'dp', dp, wgN(dp, 1), 'Pa']])};
}
// ── 직선 가속 탱크(유체역학 ch03 6절): tanθ = a_x/(g + a_z), 길이 b · 깊이 h · 높이 H. 수면이 기울어 높은 쪽 벽이 h + (b/2)tanθ 까지 오른다(a_x > 0 이면 뒤쪽 = 왼쪽이 높다).
//   넘치면 높은 쪽 벽 높이가 H 에 걸리고, 낮은 쪽이 바닥에 닿으면 쐐기 꼴이다(부피 보존 쐐기: 높은 쪽 높이 √(2 b h tanθ)).
function wgAccelState(p, ax, az){
  var t = Math.abs(ax) / (WG_G + az), hi, wet, spill = false, mean = p.h, area;
  if(t * p.b / 2 <= p.h){ hi = p.h + t * p.b / 2; wet = p.b; } else { hi = Math.sqrt(2 * p.b * p.h * t); wet = hi / t; }
  if(hi > p.H){ spill = true; hi = p.H; wet = Math.min(p.b, p.H / t); area = p.H * wet - t * wet * wet / 2; mean = area / p.b; }
  var dry = wet < p.b - 1e-9, low = dry ? 0 : hi - t * p.b;
  return {t: t, theta: Math.atan(t) * 180 / Math.PI, hi: hi, wet: wet, low: low, dry: dry, spill: spill, spilled: Math.max(0, p.h - mean)};
}
function wgAccelTank(p){
  var s = wgAccelState(p, p.ax, p.az), sc = Math.min(260 / p.b, 190 / p.H), W = sc * p.b, H = sc * p.H, xl = 60, yb = 244, g = '', leftHigh = p.ax >= 0;
  function PX(u){ return leftHigh ? xl + u * sc : xl + W - u * sc; } function PZ(z){ return yb - z * sc; }
  var poly = [[PX(0), PZ(0)], [PX(0), PZ(s.hi)], [PX(s.wet), PZ(s.dry ? 0 : s.hi - s.t * p.b)], [PX(s.wet), PZ(0)]];
  g += '<polygon points="' + poly.map(function(q){ return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" class="wg-band"/>' +
    wgLine(xl, yb - H, xl, yb, 'wg-ink') + wgLine(xl + W, yb - H, xl + W, yb, 'wg-ink') + wgLine(xl, yb, xl + W, yb, 'wg-ink') +
    wgLine(poly[1][0], poly[1][1], poly[2][0], poly[2][1], 'wg-hi wg-thick') + wgLine(xl - 6, PZ(p.h), xl, PZ(p.h), 'wg-ax') + wgLine(xl, PZ(p.h), xl + W, PZ(p.h), 'wg-ax wg-dash') +
    wgText(xl - 10, PZ(p.h) + 5, 'h', 'wg-sub', 'end') + wgLine(xl + W, yb - H, xl + W + 8, yb - H, 'wg-ax') + wgText(xl + W + 12, yb - H + 5, 'H', 'wg-sub', 'start') + wgText(xl + W / 2, yb + 22, 'b = ' + wgN(p.b, 2) + ' m', 'wg-sub');
  // 가속도 화살표 — 탱크 밑에: a_x 는 가로(경계 클램프), a_z 는 오른쪽 옆에 세로
  var ax0 = Math.max(92, xl + W / 2), ay = yb + 42, axLen = Math.min(80, 8 * Math.abs(p.ax));
  if(Math.abs(p.ax) > 0.05) g += wgArrow(ax0, ay, Math.max(12, ax0 + (p.ax > 0 ? 1 : -1) * axLen), ay, 'wg-hi') + wgText(Math.max(76, ax0), ay + 16, wgSub('a', 'x') + ' = ' + wgN(p.ax, 1) + ' m/s²', 'wg-hit');
  else g += wgText(ax0, ay + 4, wgSub('a', 'x') + ' = 0', 'wg-sub');
  if(Math.abs(p.az) > 0.05){
    var azx = xl + W + 32, azy = yb - H / 2, azLen = Math.min(48, 6 * Math.abs(p.az));
    g += wgArrow(azx, azy, azx, azy + (p.az > 0 ? -azLen : azLen), 'wg-bl') + wgS(azx + 6, azy + 4, wgSub('a', 'z') + '=' + wgN(p.az, 1), 'start');
  }
  g += wgMathLine(380, 60, ['tanθ = ', ['|' + wgSub('a', 'x') + '|', 'g + ' + wgSub('a', 'z')]], 'wg-t', 'start') +
    wgMathLine(380, 94, ['= ', [wgN(Math.abs(p.ax), 1), wgN(WG_G + p.az, 2)], ' = ' + wgN(s.t, 3)], 'wg-sub', 'start') + wgText(380, 126, 'θ = ' + wgN(s.theta, 1) + '°', 'wg-hit', 'start') +
    wgText(380, 156, s.spill ? '넘칩니다' : (s.dry ? '앞쪽 바닥이 드러납니다' : '넘치지 않습니다'), s.spill || s.dry ? 'wg-hit' : 'wg-sub', 'start');
  var state = s.spill ? (s.dry ? '넘침 · 바닥 드러남' : '넘침') : (s.dry ? '바닥 드러남' : '안 넘침');
  return {svg: '<svg viewBox="0 0 640 319" role="img" aria-label="가속하는 탱크 속 물의 단면과 기운 수면">' + g + '</svg>',
    out: wgOut([['θ', 'theta', s.theta, wgN(s.theta, 1), '°'], ['tanθ', 'tan', s.t, wgN(s.t, 3), ''], ['g + a<sub>z</sub>', 'geff', WG_G + p.az, wgN(WG_G + p.az, 2), 'm/s²'], ['높은 쪽 수면', 'hi', s.hi, wgN(s.hi, 3), 'm'],
      ['수면 높이차', 'dz', s.hi - s.low, wgN(s.hi - s.low, 3), 'm'], ['상태', 'state', state, state, ''], ['넘친 깊이', 'spilled', s.spilled, wgN(s.spilled, 3), 'm']])};
}
// ── 응력 변환 곡선(응용고체역학 ch11 3절): θ 0 ~ 180° 에서 σx1 = σ_aver + 절반차·cos2θ + τxy·sin2θ, τx1y1 = −절반차·sin2θ + τxy·cos2θ.
//   σx1 의 극값(θp1 · θp1 + 90°)에서 τx1y1 = 0 이고, τx1y1 의 극값(θp1 ± 45°)에서 σx1 = σ_aver — 극값과 0 이 같은 θ 에 겹치는 것을 한 화면에 본다.
//   세로 축척은 σ 와 τ 두 곡선이 함께 들어가게 잡는다(고르는 값 아님: 두 곡선의 최솟값 · 최댓값에 8 % 여백).
function wgStressAt(p, th){
  var t2 = th * Math.PI / 90, avg = (p.sx + p.sy) / 2, half = (p.sx - p.sy) / 2;
  return {s: avg + half * Math.cos(t2) + p.txy * Math.sin(t2), t: -half * Math.sin(t2) + p.txy * Math.cos(t2)};
}
function wgStressSweep(p){
  var avg = (p.sx + p.sy) / 2, half = (p.sx - p.sy) / 2, R = Math.sqrt(half * half + p.txy * p.txy), i, g = '';
  var thp = ((Math.atan2(p.txy, half) * 90 / Math.PI) % 180 + 180) % 180, ths = (thp + 45) % 180, cur = wgStressAt(p, p.theta);
  var x0 = 70, x1 = 610, yT = 56, yB = 256, lo = Math.min(avg - R, -R), hi = Math.max(avg + R, R);
  if(hi - lo < 1e-9){ lo = -1; hi = 1; }
  var pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  function X(th){ return x0 + th / 180 * (x1 - x0); }
  function Y(v){ return yB - (v - lo) / (hi - lo) * (yB - yT); }
  var sp = [], tp = [];
  for(i = 0; i <= 180; i++){ var q = wgStressAt(p, i); sp.push([X(i), Y(q.s)]); tp.push([X(i), Y(q.t)]); }
  g += wgLine(x0, Y(0), x1, Y(0), 'wg-ax') + wgLine(x0, yT - 8, x0, yB, 'wg-ax') + wgLine(x0, yB, x1, yB, 'wg-ax');
  if(Math.abs(Y(avg) - Y(0)) >= 14) g += wgLine(x0, Y(avg), x1, Y(avg), 'wg-ax wg-dash');
  [0, 45, 90, 135, 180].forEach(function(th){ g += wgLine(X(th), yB, X(th), yB + 4, 'wg-ax') + wgText(X(th), yB + 18, th + '°', 'wg-sub'); });
  g += wgText(x0 - 30, yB + 18, 'θ', 'wg-sub', 'end');
  // 왼쪽 눈금 숫자 — σ1 · σ2 · ±R · 0 · σ_aver 를 위에서부터 놓되 앞 글자와 13 px 안이면 건너뛴다
  var placed = [];
  [[avg + R, ''], [avg - R, ''], [0, ''], [R, ''], [-R, ''], [avg, 'aver']].forEach(function(lv){
    var y = Y(lv[0]);
    if(placed.some(function(o){ return Math.abs(o - y) < 13; })) return;
    placed.push(y);
    g += wgLine(x0 - 4, y, x0, y, 'wg-ax') + wgText(x0 - 8, y + 5, wgN(lv[0], 0), 'wg-sub', 'end');
  });
  // 세로 점선: θp1 · θp2 = θp1 + 90°(σx1 의 극값) 와 θs 두 곳(τx1y1 의 극값)
  var lines = [[thp, wgSub('θ', 'p1')], [(thp + 90) % 180, wgSub('θ', 'p2')], [ths, wgSub('θ', 's')], [(ths + 90) % 180, wgSub('θ', 's')]];
  if(R > 1e-9) lines.forEach(function(ln){
    var q = wgStressAt(p, ln[0]);
    g += wgLine(X(ln[0]), yT - 6, X(ln[0]), yB, 'wg-ax wg-dash') + wgText(X(ln[0]), yT - 14, ln[1], 'wg-sub') +
      wgDot(X(ln[0]), Y(q.s), 4, 'wg-dot') + wgDot(X(ln[0]), Y(q.t), 4, 'wg-dot');
  });
  g += wgPoly(sp, 'wg-ln wg-nofill wg-thick') + wgPoly(tp, 'wg-hi wg-nofill wg-thick');
  g += wgLine(X(p.theta), yT - 6, X(p.theta), yB, 'wg-hi wg-dash') + wgDot(X(p.theta), Y(cur.s), 5.5, 'wg-dothi') + wgDot(X(p.theta), Y(cur.t), 5.5, 'wg-dothi') +
    wgText(Math.min(X(p.theta), 596), yB + 36, 'θ = ' + wgN(p.theta, p.theta % 1 ? 1 : 0) + '°', 'wg-hit');
  g += wgLine(x0, 310, x0 + 26, 310, 'wg-ln wg-thick') + wgText(x0 + 32, 315, wgSub('σ', 'x1'), 'wg-sub', 'start') +
    wgLine(x0 + 90, 310, x0 + 116, 310, 'wg-hi wg-thick') + wgText(x0 + 122, 315, wgSub('τ', 'x1y1'), 'wg-sub', 'start') + wgText(x0 + 190, 315, 'MPa', 'wg-sub', 'start');
  return {svg: '<svg viewBox="0 0 640 324" role="img" aria-label="요소를 돌린 각에 따른 수직응력과 전단응력 곡선, 주응력각과 최대 전단각의 세로 점선">' + g + '</svg>',
    out: wgOut([['σ<sub>x1</sub>', 'sx1', cur.s, wgN(cur.s), 'MPa'], ['τ<sub>x1y1</sub>', 'txy1', cur.t, wgN(cur.t), 'MPa'], ['σ<sub>1</sub>', 's1', avg + R, wgN(avg + R), 'MPa'],
      ['σ<sub>2</sub>', 's2', avg - R, wgN(avg - R), 'MPa'], ['τ<sub>max</sub>', 'tmax', R, wgN(R), 'MPa'], ['θ<sub>p1</sub>', 'thp', thp, wgN(thp), '°'], ['θ<sub>s</sub>', 'ths', ths, wgN(ths), '°']])};
}
// ── 이상 기둥의 휜 모양(응용고체역학 ch14 3절): 핀지지 양 끝, k² = P/EI, 시험 곡선 v = sin kx. v(L) = sin kL = 0 이어야 위쪽 핀에 닿는다 → kL = nπ → P = n² P_cr.
//   p = P / P_cr 이면 kL = π√p. 닿는다고 보는 문턱 |sin kL| < 0.02 는 곡선 끝이 핀에서 진폭의 2 % 안에 들어 눈으로 안 갈리는 값(고른 값, 결과 칸에는 sin kL 을 그대로 보인다).
//   곡선 진폭 44 px 은 모양만 보이려는 값이다 — 임계하중에서 진폭은 정해지지 않는다(본문). 못 보는 것: 임계하중 위의 실제 후좌굴 거동.
function wgColState(p){
  var kL = Math.PI * Math.sqrt(p.p), s = Math.sin(kL), n = Math.round(Math.sqrt(p.p));
  return {kL: kL, s: s, n: n, ok: n >= 1 && Math.abs(s) < 0.02};
}
function wgColumnModes(p){
  var Pcr = Math.PI * Math.PI * p.EI / (p.L * p.L), st = wgColState(p), i, g = '';
  var cx = 150, yb = 280, yt = 56, A = 44;
  var pts = [];
  for(i = 0; i <= 200; i++){ var u = i / 200; pts.push([cx + A * Math.sin(st.kL * u), yb - u * (yb - yt)]); }
  var endX = cx + A * st.s;
  g += wgLine(cx, yb, cx, yt - 6, 'wg-ax wg-dash');
  g += '<path d="M' + cx + ' ' + yb + ' l-11 17 h22 Z" class="wg-el"/><path d="M' + cx + ' ' + yt + ' l-11 -17 h22 Z" class="wg-el"/>' + wgArrow(cx, yt - 44, cx, yt - 19, 'wg-ink') + wgText(cx + 14, yt - 28, 'P', 'wg-t', 'start');
  g += wgPoly(pts, 'wg-hi wg-nofill wg-thick');
  if(st.ok) g += wgDot(cx, yt, 5.5, 'wg-dothi') + wgText(cx + 66, yt + 44, '양 끝이 핀에 닿음', 'wg-hit', 'start');
  else if(p.p <= 1e-9) g += wgDot(cx, yt, 4.5, 'wg-dot') + wgText(cx + 66, yt + 44, '하중 0 (곧은 기둥)', 'wg-sub', 'start');
  else g += wgLine(endX, yt, cx, yt, 'wg-ink') + wgDot(endX, yt, 5.5, 'wg-dothi') + wgText(cx + 66, yt + 44, '위쪽 핀에 안 닿음', 'wg-sub', 'start');
  g += wgText(cx, yb + 38, '시험 곡선 v = sin kx', 'wg-sub');
  // 오른쪽: sin kL 대 P / P_cr — 영점이 1, 4, 9 배
  var px0 = 360, px1 = 610, py1 = 96, py0 = 256, pz = (py0 + py1) / 2, yax = 276;
  function PX(v){ return px0 + v / p.pmax * (px1 - px0); }
  function PY(v){ return pz - v * (py0 - py1) / 2; }
  var cv = [];
  for(i = 0; i <= 300; i++){ var v = p.pmax * i / 300; cv.push([PX(v), PY(Math.sin(Math.PI * Math.sqrt(v)))]); }
  g += wgLine(px0, py1 - 8, px0, yax, 'wg-ax') + wgLine(px0, yax, px1, yax, 'wg-ax') + wgLine(px0, pz, px1, pz, 'wg-ax wg-dash');
  [[1, '1'], [0, '0'], [-1, '−1']].forEach(function(tk){ g += wgLine(px0 - 4, PY(tk[0]), px0, PY(tk[0]), 'wg-ax') + wgText(px0 - 8, PY(tk[0]) + 5, tk[1], 'wg-sub', 'end'); });
  for(i = 0; i <= Math.floor(p.pmax + 1e-9); i++) g += wgLine(PX(i), yax, PX(i), yax + 4, 'wg-ax') + wgText(PX(i), yax + 18, String(i), 'wg-sub');
  g += wgFrac((px0 + px1) / 2, yax + 40, 'P', wgSub('P', 'cr'), 'wg-sub') + wgText(px0 + 4, py1 - 36, 'sin kL', 'wg-sub', 'start');
  for(i = 1; i * i <= p.pmax + 1e-9; i++)
    g += wgLine(PX(i * i), py1 - 8, PX(i * i), yax, 'wg-ax wg-dash') + wgDot(PX(i * i), pz, 4, 'wg-dot') + wgText(PX(i * i), py1 - 14, (i === 1 ? '' : i * i + ' ') + 'P<tspan dy="4" font-size="72%">cr</tspan>', 'wg-sub');
  g += wgPoly(cv, 'wg-ln wg-nofill wg-thick') + wgLine(PX(p.p), py1 - 8, PX(p.p), yax, 'wg-hi wg-dash') + wgDot(PX(p.p), PY(st.s), 5.5, 'wg-dothi');
  var state = st.ok ? '휜 평형 가능 · 모드 ' + st.n : '곧은 평형만';
  return {svg: '<svg viewBox="0 0 640 339" role="img" aria-label="핀지지 기둥의 시험 곡선 v = sin kx 와 위쪽 핀에 닿는지, 그리고 sin kL 을 하중비에 대해 그린 곡선">' + g + '</svg>',
    out: wgOut([['P<sub>cr</sub>', 'Pcr', Pcr, wgN(Pcr, 1), 'kN'], ['P', 'P', p.p * Pcr, wgN(p.p * Pcr, 1), 'kN'], ['kL', 'kl', st.kL, wgN(st.kL, 3), ''], ['sin kL', 'sin', st.s, wgN(st.s, 3), ''], ['상태', 'state', state, state, '']])};
}
// ── 공학수학 2 위젯 아홉(2026-11-23 visual-audit 공수2 강추 · 뷰어 몫). 아래 *State 함수는 그림 없이 값만 내는 순수 식이라 파이썬 판(widgets.py)과 node 로 대조한다.
//   못 보는 것: 화면 배치(브라우저 판정) · 창 밖으로 나간 점은 그리지 않고 글로만 알린다.
function wgT(v){
  if(v !== 0 && Math.abs(v) < 0.005){
    var e = Math.floor(Math.log10(Math.abs(v)) + 1e-12);
    var m = v / Math.pow(10, e);
    if(Math.abs(Math.abs(m) - 1) < 1e-6) return (v < 0 ? '−' : '') + '10<tspan dy="-5" font-size="72%">' + wgN(e, 0) + '</tspan>';
    return wgN(m, 1).replace(/\.?0+$/, '') + '×10<tspan dy="-5" font-size="72%">' + wgN(e, 0) + '</tspan>';
  }
  return wgN(v, 2).replace(/\.?0+$/, '');
}   // 끝 0 을 걷은 짧은 표시(wgN 이 −0 을 0 으로 바꾼 뒤)
// 옆 칸 설명글은 13 px — 한글 한 자가 글자 폭만큼 먹어(15 px 에서 약 15 px) 250 px 칸에 16 자가 못 들어간다. 한 줄 18 자 안쪽으로 끊어 쓴다.
function wgS(x, y, html, anchor){ return wgText(x, y, html, 'wg-sub wg-s', anchor); }
function wgSH(x, y, html, anchor){ return wgText(x, y, html, 'wg-hit wg-s', anchor); }
function wgClipBox(x, y, w, h, body){ return '<svg x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" viewBox="' + x + ' ' + y + ' ' + w + ' ' + h + '">' + body + '</svg>'; }
function wgPolygon(pts, cls, st){ return '<polygon points="' + pts.map(function(q){ return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" class="' + cls + '"' + (st ? ' style="' + st + '"' : '') + '/>'; }
function wgFrame(cx, cy, H, k, tickMax){   // 정사각 창 + 점선 축 + 정수 눈금(짝수에만 숫자)
  var g = '<rect x="' + (cx - H) + '" y="' + (cy - H) + '" width="' + 2 * H + '" height="' + 2 * H + '" class="wg-ax"/>' + wgLine(cx - H, cy, cx + H, cy, 'wg-ax wg-dash') + wgLine(cx, cy + H, cx, cy - H, 'wg-ax wg-dash'), i;
  for(i = -tickMax; i <= tickMax; i++){
    if(!i) continue;
    g += wgLine(cx + i * k, cy - 3, cx + i * k, cy + 3, 'wg-ax') + wgLine(cx - 3, cy - i * k, cx + 3, cy - i * k, 'wg-ax');
    // 눈금 숫자는 창 밖 — 축 위에 두면 그 축을 가로지르는 벡터 · 호 · 점선과 상황마다 겹쳤다
    if(i % 2 === 0) g += wgText(cx + i * k, cy + H + 18, wgN(i, 0), 'wg-sub') + wgText(cx + H + 8, cy - i * k + 4, wgN(i, 0), 'wg-sub', 'start');
  }
  return g;
}
// ── 그림 안 글자 자리 고르기: 점 둘레 후보 가운데 눈금 숫자 · 다른 글자 · 한계 상자와 안 겹치는 첫 자리. 글자 가운데 y 기준 위 11, 아래 13 은 15 px 글자 getBBox 실측(기준선 위 15 · 첨자까지 아래 8)에 여유 1~2.
//   폭 w 는 실어 둔 웹폰트의 getBBox 실측(숫자 한 자 18 · 마이너스 10 · Ae1 33 · 여유 포함해 부르는 쪽이 값을 정한다).
//   못 보는 것: 어림 폭과 실제 폭의 차(브라우저 getBBox 로 따로 잰다) · 후보가 다 막히면 가장 덜 겹치는 자리를 쓴다(hits 가 0 이 아니다) · 화살과 글자의 겹침은 안 잰다.
function wgBox(cx, cy, w){ return [cx - w / 2 - 2, cy - 11, cx + w / 2 + 2, cy + 13]; }
function wgRingCands(w, pre){   // pre(먼저 써 볼 자리) 뒤에 여덟 방향 × 네 거리(눈금 숫자 줄이 한 줄 폭을 막는 자리가 있어 멀리까지). 오프셋은 글자 가운데 기준
  var c = (pre || []).slice(), ds = [[0.7, -0.7], [-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7], [1, 0], [-1, 0], [0, -1], [0, 1]], sc = [1, 1.9, 2.8, 3.7], i, j;
  for(i = 0; i < sc.length; i++) for(j = 0; j < ds.length; j++) c.push([ds[j][0] * sc[i] * (10 + w / 2), ds[j][1] * sc[i] * 18]);
  return c;
}
function wgSpot(px, py, w, cands, avoid, lim, bounds){
  var best = null, bh = 1e9;
  cands.forEach(function(c){
    var x = px + c[0], y = py + c[1], b = wgBox(x, y, w), h = 0;
    avoid.forEach(function(a){ if(b[0] < a[2] && b[2] > a[0] && b[1] < a[3] && b[3] > a[1]) h += 1; });
    if(bounds && (b[0] < bounds[0] || b[2] > bounds[2] || b[1] < bounds[1] || b[3] > bounds[3])) h += 50;
    if(lim && (b[0] < lim[0] || b[2] > lim[2] || b[1] < lim[1] || b[3] > lim[3])) h += (bounds ? 3 : 0.5);
    if(h < bh){ bh = h; best = {x: x, y: y + 5, box: b, hits: h}; }
  });
  return best;
}
// 선분 · 꺾은선을 약 3 px 간격 작은 상자로 — wgSpot 의 avoid 에 넣어 글자가 선 위에 안 얹히게 한다(감사 자는 선 위의 표본점이 글자 상자 안이면 겹침으로 센다)
//   못 보는 것: 선 굵기(r 은 선 반폭 + 여유로 부르는 쪽이 정한다) · 화살촉 폴리곤
function wgSegBoxes(segs, r){
  var b = [];
  segs.forEach(function(q){
    var n = Math.max(1, Math.ceil(Math.hypot(q[2] - q[0], q[3] - q[1]) / 3)), i;
    for(i = 0; i <= n; i++){ var x = q[0] + (q[2] - q[0]) * i / n, y = q[1] + (q[3] - q[1]) * i / n; b.push([x - r, y - r, x + r, y + r]); }
  });
  return b;
}
function wgPolyBoxes(pts, r, closed){
  var segs = [], i;
  for(i = 0; i + 1 < pts.length; i++) segs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
  if(closed && pts.length > 2) segs.push([pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]]);
  return wgSegBoxes(segs, r);
}
function wgTickBoxes(cx, cy, tickMax, k, H){   // wgFrame 이 쓰는 눈금 숫자(짝수, 0 제외)의 상자: x 축은 아래 가운데, y 축은 오른쪽 start
  var b = [], i, w;
  for(i = -tickMax; i <= tickMax; i++){
    if(!i || i % 2) continue;
    w = (i < 0 ? 10 : 0) + (Math.abs(i) >= 10 ? 25 : 18);   // 숫자 한 자 18 · 두 자 25 · 마이너스 10 (getBBox 실측)
    b.push(wgBox(cx + i * k + 1, cy + H + 13, w), wgBox(cx + H + 4 + w / 2, cy - i * k - 1, w));   // 눈금 숫자는 창 밖: x 축은 창 아래 · y 축은 창 오른쪽(start 앵커 x + 8 인데 실측 상자가 x + 4 부터)
  }
  return b;
}
// ── 내적의 부호와 사이각(공학수학 2 ch07 3절): a·b = ‖a‖‖b‖cosθ, comp_b a = a·b/‖b‖, proj = comp·b/‖b‖. 직각으로 읽는 문턱 |θ − 90°| < 0.5° 는 화면에서 90° 와 안 갈리는 폭(고른 값).
function wgDotState(p){
  var d = p.x * p.bx + p.y * p.by, na = Math.hypot(p.x, p.y), nb = Math.hypot(p.bx, p.by), c = na > 1e-9 ? d / (na * nb) : NaN;
  var th = isFinite(c) ? Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI : NaN, comp = d / nb;
  return {dot: d, th: th, comp: comp, px: comp * p.bx / nb, py: comp * p.by / nb, right: isFinite(th) && Math.abs(th - 90) < 0.5};
}
function wgDotAngle(p){
  var s = wgDotState(p), cx = 190, cy = 165, k = 34, g = wgFrame(cx, cy, 150, k, 4), nb = Math.hypot(p.bx, p.by), ux = p.bx / nb, uy = p.by / nb, i;
  function X(u){ return cx + u * k; } function Y(v){ return cy - v * k; }
  g += wgLine(X(-4.3 * ux), Y(-4.3 * uy), X(4.3 * ux), Y(4.3 * uy), 'wg-bl wg-dash wg-thin');
  g += wgLine(X(p.x), Y(p.y), X(s.px), Y(s.py), 'wg-ax wg-dash');
  if(Math.hypot(s.px, s.py) > 0.02) g += wgArrow(cx, cy, X(s.px), Y(s.py), 'wg-bl wg-thick' + (s.comp < 0 ? ' wg-dash' : ''));
  g += wgArrow(cx, cy, X(p.bx), Y(p.by), 'wg-ink');
  var na = Math.hypot(p.x, p.y), arcP = [], thM = null;
  if(na > 0.05){
    g += wgArrow(cx, cy, X(p.x), Y(p.y), 'wg-hi');
    if(isFinite(s.th) && s.th > 1){
      var ab = Math.atan2(p.by, p.bx), aa = Math.atan2(p.y, p.x), df = aa - ab; while(df > Math.PI) df -= 2 * Math.PI; while(df < -Math.PI) df += 2 * Math.PI;
      var arc = []; for(i = 0; i <= 24; i++){ var al = ab + df * i / 24; arc.push([cx + 26 * Math.cos(al), cy - 26 * Math.sin(al)]); }
      arcP = arc; thM = [cx + 44 * Math.cos(ab + df / 2), cy - 44 * Math.sin(ab + df / 2)];
      g += wgPoly(arc, 'wg-hi wg-nofill');
    }
  }
  g += wgDot(cx, cy, 3, 'wg-dot');
  // 이름 b · a · θ 는 그림이 다 그려진 뒤 둘레에서 자리를 고른다 — 벡터 끝 바깥에 고정하면 점선 · 축 · 호와 상황마다 겹쳤다
  var lb = [], lim = [cx - 150, cy - 150, cx + 150, cy + 150];
  var lav = wgTickBoxes(cx, cy, 4, k, 150).concat([wgBox(cx, cy, 6)], wgPolyBoxes(arcP, 2), wgSegBoxes([
    [X(-4.3 * ux), Y(-4.3 * uy), X(4.3 * ux), Y(4.3 * uy)], [X(p.x), Y(p.y), X(s.px), Y(s.py)], [cx - 150, cy, cx + 150, cy], [cx, cy - 150, cx, cy + 150],
    [cx, cy, X(p.bx), Y(p.by)], [cx, cy, X(p.x), Y(p.y)], [cx, cy, X(s.px), Y(s.py)]], 2));
  function putLab(px, py, pre, txt, cls){
    var r = wgSpot(px, py, 14, wgRingCands(14, pre), lav.concat(lb), lim);
    lb.push(r.box); g += wgText(r.x, r.y, txt, cls);
  }
  putLab(X(p.bx), Y(p.by), [[13 * ux, -13 * uy]], 'b', 'wg-t');
  if(na > 0.05) putLab(X(p.x), Y(p.y), [[13 * p.x / na, -13 * p.y / na]], 'a', 'wg-hit');
  if(thM) putLab(thM[0], thM[1], [[0, 0]], 'θ', 'wg-hit');
  // 오른쪽: θ 0~180° 띠 — 왼쪽 반(예각)은 a·b > 0, 오른쪽 반(둔각)은 a·b < 0
  var bx0 = 395, bw = 210, by0 = 74;
  g += wgText(bx0 + bw / 2, 38, 'θ 와 내적의 부호', 'wg-t') + '<rect x="' + bx0 + '" y="' + by0 + '" width="' + bw / 2 + '" height="24" class="wg-band"/>' +
    '<rect x="' + (bx0 + bw / 2) + '" y="' + by0 + '" width="' + bw / 2 + '" height="24" class="wg-area"/>' +
    wgS(bx0, by0 + 42, '0°') + wgS(bx0 + bw / 2, by0 + 42, '90°') + wgS(bx0 + bw, by0 + 42, '180°') +
    wgS(bx0 + bw / 4, by0 + 66, '예각') + wgS(bx0 + bw / 4, by0 + 86, 'a·b > 0') + wgS(bx0 + 3 * bw / 4, by0 + 66, '둔각') + wgS(bx0 + 3 * bw / 4, by0 + 86, 'a·b < 0');
  if(isFinite(s.th)){
    var mx = bx0 + s.th / 180 * bw;
    g += wgLine(mx, by0 - 4, mx, by0 + 28, 'wg-hi wg-thick') + wgText(mx, by0 - 10, 'θ = ' + wgN(s.th, 1) + '°', 'wg-hit');
  } else g += wgSH(bx0 + bw / 2, by0 - 10, 'a = 0 이라 θ 가 없다');
  var verdict = !isFinite(s.th) ? '' : s.right ? '직각: 그림자 길이 0' : s.comp > 0 ? '그림자가 b 와 같은 쪽' : '그림자가 b 의 반대쪽';
  g += wgSH(bx0 + bw / 2, by0 + 124, verdict);
  g += wgText(bx0 + bw / 2, by0 + 156, 'a·b = ' + wgT(s.dot), 'wg-t') + wgS(bx0 + bw / 2, by0 + 178, 'comp = ' + wgT(s.comp) + ' (파랑 길이)');
  g += wgDrag(p.x, p.y, X, Y);
  return {svg: '<svg viewBox="0 0 640 348" data-drag-cx="' + cx + '" data-drag-cy="' + cy + '" data-drag-k="' + k + '" role="img" aria-label="벡터 a 를 돌려 b 와의 사이각에 따라 내적의 부호와 b 위의 그림자가 바뀌는 그림">' + g + '</svg>',
    out: wgOut([['a·b', 'dot', s.dot, wgN(s.dot, 2), ''], ['θ', 'th', s.th, wgN(s.th, 1), isFinite(s.th) ? '°' : ''], ['comp<sub>b</sub>a', 'comp', s.comp, wgN(s.comp, 2), ''],
      ['proj<sub>b</sub>a', 'proj', s.comp, '〈' + wgN(s.px, 2) + ', ' + wgN(s.py, 2) + '〉', ''], ['판정', 'kind', s.right ? 0 : s.dot > 0 ? 1 : -1, !isFinite(s.th) ? '—' : s.right ? '직각' : s.dot > 0 ? '예각' : '둔각', '']])};
}
function wgDrag(x, y, X, Y){   // 끌 손잡이 — 고리 + 투명한 큰 원(손가락 폭). 맨 위에 그려 다른 그림 위에서도 잡힌다
  return '<circle cx="' + X(x).toFixed(1) + '" cy="' + Y(y).toFixed(1) + '" r="10" class="wg-hi wg-nofill"/><circle cx="' + X(x).toFixed(1) + '" cy="' + Y(y).toFixed(1) + '" r="19" class="wg-drag"/>';
}
// ── 행렬식 = 단위정사각형이 변한 평행사변형의 부호 있는 넓이(ch08 3절): 열 (a, c) · (b, d), det = ad − bc. 납작함의 문턱 |det| < 1e-6 은 부동소수 잔차 위의 값(슬라이더 눈금 0.05 의 곱은 0 을 정확히 밟을 수 있다).
function wgDetState(p){ var det = p.a * p.d - p.b * p.c; return {ad: p.a * p.d, bc: p.b * p.c, det: det, area: Math.abs(det), flat: Math.abs(det) < 1e-6}; }
var WG_DET_NAMEW = 36;   // Ae1 · Ae2 이름 폭(getBBox 실측 33 + 여유)
function wgDetLabels(p){   // 벡터 끝 이름 둘: 처음 자리는 끝 오른쪽 위, 눈금 숫자나 앞 이름과 겹치면 둘레로 옮긴다
  var cx = 190, cy = 175, k = 15, H = 160, w = WG_DET_NAMEW, av = wgTickBoxes(cx, cy, 10, k, H), r = [];
  function P(u, v){ return [cx + u * k, cy - v * k]; }
  // 축 · 두 화살 · 평행사변형 변 · 단위정사각형 변(납작할 때의 대각선은 평행사변형 변이 겹친다)
  av = av.concat(wgSegBoxes([[cx - H, cy, cx + H, cy], [cx, cy - H, cx, cy + H], [cx, cy].concat(P(p.a, p.c)), [cx, cy].concat(P(p.b, p.d))], 2),
    wgPolyBoxes([P(0, 0), P(p.a, p.c), P(p.a + p.b, p.c + p.d), P(p.b, p.d)], 2, true), wgPolyBoxes([P(0, 0), P(1, 0), P(1, 1), P(0, 1)], 2, true));
  [[p.a, p.c], [p.b, p.d]].forEach(function(q){
    r.push(wgSpot(cx + q[0] * k, cy - q[1] * k, w, wgRingCands(w, [[6 + w / 2, -13]]), av.concat(r.map(function(s){ return s.box; })), [cx - H, cy - H, cx + H, cy + H]));
  });
  return r;
}
function wgDetArea(p){
  var s = wgDetState(p), cx = 190, cy = 175, k = 15, g = wgFrame(cx, cy, 160, k, 10);   // 성분 ±5 → 꼭짓점 a + b 가 ±10 까지 간다
  function X(u){ return cx + u * k; } function Y(v){ return cy - v * k; }
  var par = [[0, 0], [p.a, p.c], [p.a + p.b, p.c + p.d], [p.b, p.d]].map(function(q){ return [X(q[0]), Y(q[1])]; });
  g += wgPolygon([[0, 0], [1, 0], [1, 1], [0, 1]].map(function(q){ return [X(q[0]), Y(q[1])]; }), 'wg-sq');
  if(s.flat) g += wgPoly([par[0], par[2]], 'wg-hi wg-thick'); else g += wgPolygon(par, s.det > 0 ? 'wg-area' : 'wg-blarea');
  var dl = wgDetLabels(p);
  g += wgArrow(cx, cy, X(p.a), Y(p.c), 'wg-ink') + wgText(dl[0].x, dl[0].y, wgSub('Ae', '1'), 'wg-t') +
    wgArrow(cx, cy, X(p.b), Y(p.d), 'wg-bl') + wgText(dl[1].x, dl[1].y, wgSub('Ae', '2'), 'wg-t') + wgDot(cx, cy, 3, 'wg-dot');
  g += wgDragH(X(p.a), Y(p.c), {dx: 'a', dy: 'c', ox: cx, oy: cy, sx: k, sy: k}) + wgDragH(X(p.b), Y(p.d), {dx: 'b', dy: 'd', ox: cx, oy: cy, sx: k, sy: k});
  var rx = 390;
  g += wgText(rx, 44, 'A = [[' + wgT(p.a) + ', ' + wgT(p.b) + '], [' + wgT(p.c) + ', ' + wgT(p.d) + ']]', 'wg-t', 'start') +
    wgS(rx, 82, 'det A = ad − bc', 'start') +
    wgS(rx, 108, '= (' + wgT(p.a) + ')(' + wgT(p.d) + ') − (' + wgT(p.b) + ')(' + wgT(p.c) + ')', 'start') +
    wgText(rx, 134, '= ' + wgT(s.det), 'wg-t', 'start') +
    wgSH(rx, 176, s.flat ? '넓이 0: 두 열이 한 직선' : s.det > 0 ? '넓이 = det A (구리색)' : '넓이 = |det A| (파란색)', 'start') +
    wgSH(rx, 198, s.flat ? '평면이 선분으로 납작' : s.det > 0 ? '방향이 그대로' : 'det < 0: 방향이 뒤집힘', 'start') +
    wgS(rx, 244, '점선 정사각형: 넓이 1', 'start');
  return {svg: '<svg viewBox="0 0 640 366" role="img" aria-label="행렬의 두 열이 만드는 평행사변형과 그 부호 있는 넓이 det">' + g + '</svg>',
    out: wgOut([['ad', 'ad', s.ad, wgN(s.ad, 2), ''], ['bc', 'bc', s.bc, wgN(s.bc, 2), ''], ['det A', 'det', s.det, wgN(s.det, 2), ''], ['넓이', 'area', s.area, wgN(s.area, 2), ''],
      ['방향', 'orient', s.flat ? 0 : s.det > 0 ? 1 : -1, s.flat ? '납작(0)' : s.det > 0 ? '그대로' : '뒤집힘', '']])};
}
// ── Ax 와 x 가 한 직선이 되는 방향(ch08 5절): 단위벡터 x = (cos φ, sin φ), 한 직선의 문턱은 x 와 Ax 의 사이각 사인 |sin| < 0.02(≈1.1°, 눈으로 겹쳐 보이는 폭 · 고른 값).
//   그때 Ax = λx 의 λ 는 x·Ax. 고유방향은 (A − λI)v = 0 의 해(b ≠ 0 이면 (b, λ − a), 아니면 (λ − d, c)).
function wgEigDir(p, lam){
  var v = Math.abs(p.b) > 1e-9 ? [p.b, lam - p.a] : Math.abs(p.c) > 1e-9 ? [lam - p.d, p.c] : (Math.abs(lam - p.a) < Math.abs(lam - p.d) ? [1, 0] : [0, 1]);
  return ((Math.atan2(v[1], v[0]) * 180 / Math.PI) % 180 + 180) % 180;
}
function wgEigState(p){
  var t = p.phi * Math.PI / 180, ux = Math.cos(t), uy = Math.sin(t), ax = p.a * ux + p.b * uy, ay = p.c * ux + p.d * uy, n = Math.hypot(ax, ay);
  var sn = n > 1e-9 ? (ux * ay - uy * ax) / n : 0, dt = ux * ax + uy * ay, par = n < 1e-9 || Math.abs(sn) < 0.02;
  var tr = p.a + p.d, det = p.a * p.d - p.b * p.c, disc = tr * tr / 4 - det, real = disc >= -1e-12, sq = real ? Math.sqrt(Math.max(disc, 0)) : 0;
  var l1 = tr / 2 + sq, l2 = tr / 2 - sq, iso = Math.abs(p.b) <= 1e-9 && Math.abs(p.c) <= 1e-9 && Math.abs(p.a - p.d) <= 1e-9;
  return {ax: ax, ay: ay, n: n, sn: sn, ang: Math.asin(Math.max(-1, Math.min(1, sn))) * 180 / Math.PI, par: par, lam: par ? (n < 1e-9 ? 0 : dt) : NaN, real: real, iso: iso, l1: l1, l2: l2,
    d1: real && !iso ? wgEigDir(p, l1) : NaN, d2: real && !iso ? wgEigDir(p, l2) : NaN, same: real && sq < 1e-9};
}
function wgEigLabels(s, ux, uy, k, cx, cy, extra){   // x 와 Ax 이름: 처음 자리는 화살 끝 바깥 12 px, 서로 겹치면(Ax = λx) Ax 를 둘레로 옮긴다
  var av = [[376, 20, 640, 300]].concat(extra || []), lim = [cx - 150, cy - 150, cx + 150, cy + 150], r = {};
  function pre(dx, dy){ return [[12 * dx, -12 * dy], [30 * dx, -30 * dy]]; }
  r.x = wgSpot(cx + ux * k, cy - uy * k, 20, wgRingCands(20, pre(ux, uy)), av, lim);   // 폭 20 · 32 는 getBBox 실측 18 · 29 + 여유
  r.ax = s.n > 1e-9 && s.n * k < 140 ? wgSpot(cx + s.ax * k, cy - s.ay * k, 32, wgRingCands(32, pre(s.ax / s.n, s.ay / s.n)), av.concat([r.x.box]), lim) : null;
  return r;
}
function wgEigenDir(p){
  var s = wgEigState(p), cx = 200, cy = 170, i, g = '', Rm = 0, e = [];
  for(i = 0; i <= 180; i++){ var t = i * 2 * Math.PI / 180, qx = p.a * Math.cos(t) + p.b * Math.sin(t), qy = p.c * Math.cos(t) + p.d * Math.sin(t); e.push([qx, qy]); Rm = Math.max(Rm, Math.hypot(qx, qy)); }
  var Rw = Math.max(1.3, Rm * 1.08), k = 150 / Rw;
  function X(u){ return cx + u * k; } function Y(v){ return cy - v * k; }
  g += '<rect x="' + (cx - 150) + '" y="' + (cy - 150) + '" width="300" height="300" class="wg-ax"/>' + wgLine(cx - 150, cy, cx + 150, cy, 'wg-ax wg-dash') + wgLine(cx, cy + 150, cx, cy - 150, 'wg-ax wg-dash');
  var body = '<circle cx="' + cx + '" cy="' + cy + '" r="' + k.toFixed(1) + '" class="wg-ax wg-nofill"/>' + wgPoly(e.map(function(q){ return [X(q[0]), Y(q[1])]; }), 'wg-gy');
  [[s.d1, s.l1], [s.d2, s.l2]].forEach(function(q, j){
    if(!s.real || s.iso || (j === 1 && s.same)) return;
    var a = q[0] * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    body += wgLine(X(-Rw * dx), Y(-Rw * dy), X(Rw * dx), Y(Rw * dy), 'wg-ax wg-dash') + wgDot(X(dx), Y(dy), 3.5, 'wg-dot') + wgDot(X(-dx), Y(-dy), 3.5, 'wg-dot');
  });
  var t0 = p.phi * Math.PI / 180, ux = Math.cos(t0), uy = Math.sin(t0);
  body += wgArrow(cx, cy, X(ux), Y(uy), 'wg-ink') + (s.n > 1e-9 ? wgArrow(cx, cy, X(s.ax), Y(s.ay), 'wg-hi' + (s.par ? ' wg-thick' : '')) : '') + wgDot(X(ux), Y(uy), 4.5, 'wg-dot');
  if(s.par) body += '<circle cx="' + X(ux).toFixed(1) + '" cy="' + Y(uy).toFixed(1) + '" r="9" class="wg-hi wg-nofill"/>';
  g += wgClipBox(cx - 150, cy - 150, 300, 300, body);
  // 이름 자리에서 피할 선: 축 · 두 화살 · 타원(Ax 궤적) · 점선 고유방향
  var uc = []; for(i = 0; i <= 120; i++) uc.push([cx + k * Math.cos(i * Math.PI / 60), cy - k * Math.sin(i * Math.PI / 60)]);   // 단위원(wg-ax)도 피할 선
  var eAv = wgSegBoxes([[cx - 150, cy, cx + 150, cy], [cx, cy - 150, cx, cy + 150], [cx, cy, X(ux), Y(uy)], [cx, cy, X(s.ax), Y(s.ay)]], 2).concat(wgPolyBoxes(e.map(function(q){ return [X(q[0]), Y(q[1])]; }), 2), wgPolyBoxes(uc, 2));
  [s.d1, s.d2].forEach(function(d, j){
    if(!s.real || s.iso || (j === 1 && s.same)) return;
    var a = d * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    eAv = eAv.concat(wgSegBoxes([[X(-Rw * dx), Y(-Rw * dy), X(Rw * dx), Y(Rw * dy)]], 2));
  });
  var el = wgEigLabels(s, ux, uy, k, cx, cy, eAv);
  g += wgText(el.x.x, el.x.y, 'x', 'wg-t');
  if(el.ax) g += wgText(el.ax.x, el.ax.y, 'Ax', 'wg-hit');
  var rx = 380, y0 = 44;
  g += wgText(rx, y0, 'A = [[' + wgT(p.a) + ', ' + wgT(p.b) + '], [' + wgT(p.c) + ', ' + wgT(p.d) + ']]', 'wg-t', 'start') +
    wgS(rx, y0 + 30, 'x = (' + wgN(ux, 2) + ', ' + wgN(uy, 2) + ')', 'start') + wgS(rx, y0 + 54, 'Ax = (' + wgN(s.ax, 2) + ', ' + wgN(s.ay, 2) + ')', 'start') +
    wgSH(rx, y0 + 90, s.par ? 'x ∥ Ax: Ax = λx, λ = ' + wgT(s.lam) : 'x 와 Ax 가 ' + wgN(Math.abs(s.ang), 0) + '° 어긋남', 'start') +
    wgS(rx, y0 + 134, s.real ? '고윳값 ' + wgT(s.l1) + (s.same ? ' (겹침)' : ', ' + wgT(s.l2)) : '고윳값이 복소수', 'start') +
    wgS(rx, y0 + 158, s.iso ? '모든 방향 (스칼라 행렬 λI)' : (s.real ? '고유방향 ' + wgN(s.d1, 1) + '°' + (s.same ? '' : ', ' + wgN(s.d2, 1) + '°') : '그런 방향이 없다'), 'start') +
    wgS(rx, y0 + 196, '파랑 곡선: 단위원의 상', 'start') + wgS(rx, y0 + 218, '점선: 고유방향', 'start');
  return {svg: '<svg viewBox="0 0 640 340" role="img" aria-label="단위원 위 벡터 x 를 돌리며 Ax 와 한 직선이 되는 방향 찾기">' + g + '</svg>',
    out: wgOut([['φ', 'phi', p.phi, wgN(p.phi, 0), '°'], ['|Ax|', 'n', s.n, wgN(s.n, 2), ''], ['직선에서 벗어난 각', 'ang', s.ang, wgN(Math.abs(s.ang), 1), '°'],
      ['한 직선', 'par', s.par ? 1 : 0, s.par ? '예' : '아니오', ''], ['λ', 'lam', s.lam, s.par ? wgN(s.lam, 2) : '—', ''], ['λ<sub>1</sub>', 'l1', s.l1, s.real ? wgN(s.l1, 2) : '복소수', ''], ['λ<sub>2</sub>', 'l2', s.l2, s.real ? wgN(s.l2, 2) : '복소수', '']])};
}
// ── 최소제곱 직선(ch08 7절): 점 (0,1) (1,2) (2,2) (3,4) 고정, E(a, b) = Σ(y − ax − b)². 최소는 정규방정식 (nΣxy − ΣxΣy)/(nΣx² − (Σx)²) 와 (Σy − aΣx)/n.
var WG_LSQ = [[0, 1], [1, 2], [2, 2], [3, 4]];
function wgLsqState(p){
  var n = WG_LSQ.length, sx = 0, sy = 0, sxx = 0, sxy = 0, E = 0, res = [];
  WG_LSQ.forEach(function(q){ sx += q[0]; sy += q[1]; sxx += q[0] * q[0]; sxy += q[0] * q[1]; var r = q[1] - p.a * q[0] - p.b; res.push(r); E += r * r; });
  var as = (n * sxy - sx * sy) / (n * sxx - sx * sx), bs = (sy - as * sx) / n, Em = 0;
  WG_LSQ.forEach(function(q){ var r = q[1] - as * q[0] - bs; Em += r * r; });
  return {E: E, res: res, as: as, bs: bs, Emin: Em};
}
function wgLsqLine(p){
  var s = wgLsqState(p), k = 44, X0 = 40, Y0 = 306, g = '', i;
  function X(u){ return X0 + (u + 0.7) * k; } function Y(v){ return Y0 - (v + 1) * k; }
  g += '<rect x="40" y="20" width="286" height="286" class="wg-ax"/>';
  for(i = 0; i <= 5; i++) g += wgLine(X(i), 306, X(i), 310, 'wg-ax') + wgText(X(i), 324, String(i), 'wg-sub');
  for(i = -1; i <= 5; i++) g += wgLine(36, Y(i), 40, Y(i), 'wg-ax') + wgText(32, Y(i) + 4, wgN(i, 0), 'wg-sub', 'end');
  var body = wgLine(X(0), 20, X(0), 306, 'wg-ax wg-dash') + wgLine(40, Y(0), 326, Y(0), 'wg-ax wg-dash');
  if(p.best) body += wgClipRect([[X(-0.7), Y(s.as * -0.7 + s.bs)], [X(5.8), Y(s.as * 5.8 + s.bs)]], 40, 20, 326, 306).map(function(r){ return wgPoly(r, 'wg-bl wg-dash'); }).join('');
  WG_LSQ.forEach(function(q, j){
    var r = s.res[j], yl = p.a * q[0] + p.b, sd = Math.abs(r) * k, top = Math.min(Y(q[1]), Y(yl));
    var rx0 = Math.max(40, X(q[0])), ry0 = Math.max(20, top), rx1 = Math.min(326, X(q[0]) + sd), ry1 = Math.min(306, top + sd);
    if(rx1 > rx0 && ry1 > ry0) body += '<rect x="' + rx0.toFixed(1) + '" y="' + ry0.toFixed(1) + '" width="' + (rx1 - rx0).toFixed(1) + '" height="' + (ry1 - ry0).toFixed(1) + '" class="wg-area" style="fill-opacity:.55"/>';
    body += wgClipRect([[X(q[0]), Y(q[1])], [X(q[0]), Y(yl)]], 40, 20, 326, 306).map(function(r){ return wgPoly(r, 'wg-ln'); }).join('');
  });
  body += wgClipRect([[X(-0.7), Y(-0.7 * p.a + p.b)], [X(5.8), Y(5.8 * p.a + p.b)]], 40, 20, 326, 306).map(function(r){ return wgPoly(r, 'wg-hi wg-thick'); }).join('');
  WG_LSQ.forEach(function(q){ body += wgDot(X(q[0]), Y(q[1]), 5, 'wg-dot'); });
  g += wgClipBox(40, 20, 286, 286, body);
  var rx = 350;
  g += wgS(rx, 34, 'x', 'start') + wgS(rx + 34, 34, 'y', 'start') + wgS(rx + 78, 34, 'ax+b', 'start') + wgS(rx + 150, 34, '어긋남 r', 'start') + wgS(rx + 232, 34, 'r²', 'start');
  WG_LSQ.forEach(function(q, j){
    var yy = 62 + j * 26;
    g += wgText(rx, yy, wgN(q[0], 0), 'wg-t', 'start') + wgText(rx + 34, yy, wgN(q[1], 0), 'wg-t', 'start') + wgText(rx + 78, yy, wgN(p.a * q[0] + p.b, 2), 'wg-t', 'start') +
      wgText(rx + 150, yy, wgN(s.res[j], 2), 'wg-t', 'start') + wgText(rx + 232, yy, wgN(s.res[j] * s.res[j], 2), 'wg-t', 'start');
  });
  g += wgLine(rx, 172, rx + 270, 172, 'wg-ax') + wgText(rx, 196, 'E = Σr² = ' + wgN(s.E, 2), 'wg-hit', 'start') +
    wgS(rx, 222, 'E 의 최솟값 ' + wgN(s.Emin, 2) + ' (a = ' + wgT(s.as) + ', b = ' + wgT(s.bs) + ')', 'start') +
    wgS(rx, 246, s.E - s.Emin < 0.005 ? '이보다 작은 직선은 없다' : '최솟값보다 ' + wgN(s.E - s.Emin, 2) + ' 크다', 'start') +
    wgS(rx, 280, '정사각형: 한 변 |r|, 넓이 r²', 'start');
  return {svg: '<svg viewBox="0 0 640 332" role="img" aria-label="직선의 기울기와 절편을 바꾸며 세로 어긋남의 제곱합 E 를 줄여 보는 그림">' + g + '</svg>',
    out: wgOut([['E', 'E', s.E, wgN(s.E, 2), ''], ['E<sub>min</sub>', 'Emin', s.Emin, wgN(s.Emin, 2), ''], ['E − E<sub>min</sub>', 'gap', s.E - s.Emin, wgN(s.E - s.Emin, 2), ''],
      ['a*', 'as', s.as, wgN(s.as, 2), ''], ['b*', 'bs', s.bs, wgN(s.bs, 2), '']])};
}
// ── 방향도함수(ch09 2절): f = x²y + y, f_x = 2xy, f_y = x² + 1, G = 〈f_x, f_y〉, D_u f = G·u = ‖G‖cos(θ − θ_G). f_y = x² + 1 > 0 이라 G 는 영벡터가 안 된다.
function wgDirState(p){
  var fx = 2 * p.x0 * p.y0, fy = p.x0 * p.x0 + 1, gn = Math.hypot(fx, fy), thg = ((Math.atan2(fy, fx) * 180 / Math.PI) % 360 + 360) % 360, t = p.th * Math.PI / 180;
  return {fx: fx, fy: fy, gn: gn, thg: thg, D: fx * Math.cos(t) + fy * Math.sin(t), f0: p.y0 * (p.x0 * p.x0 + 1)};
}
function wgDirDeriv(p){
  var s = wgDirState(p), cx = 170, cy = 165, k = 70, H = 140, i, g = '';
  function X(x){ return cx + (x - p.x0) * k; } function Y(y){ return cy - (y - p.y0) * k; }
  g += '<rect x="' + (cx - H) + '" y="' + (cy - H) + '" width="' + 2 * H + '" height="' + 2 * H + '" class="wg-ax"/>';
  // 등고선 f = c: y = c/(x² + 1). 간격은 창 안 f 의 폭을 12 칸 안으로 맞추는 1 · 2 · 5 꼴(고른 값)
  var fmin = 1e9, fmax = -1e9, j;
  for(i = 0; i <= 20; i++) for(j = 0; j <= 20; j++){ var xx = p.x0 - 2 + i / 5, yy = p.y0 - 2 + j / 5, ff = yy * (xx * xx + 1); fmin = Math.min(fmin, ff); fmax = Math.max(fmax, ff); }
  var step = [0.5, 1, 2, 5, 10, 20, 50].filter(function(st){ return (fmax - fmin) / st <= 12; })[0] || 50, body = '', c, cAv = [];
  for(c = Math.ceil(fmin / step) * step; c <= fmax; c += step){
    var pts = [], same = Math.abs(c - s.f0) < 1e-9;
    for(i = 0; i <= 80; i++){ var x = p.x0 - 2.2 + 4.4 * i / 80; pts.push([X(x), Y(c / (x * x + 1))]); }
    if(!same) wgClipRect(pts, cx - H, cy - H, cx + H, cy + H).forEach(function(r){ body += wgPoly(r, 'wg-gy'); cAv = cAv.concat(wgPolyBoxes(r, 2)); });
  }
  var ptsf = []; for(i = 0; i <= 80; i++){ var x1 = p.x0 - 2.2 + 4.4 * i / 80; ptsf.push([X(x1), Y(s.f0 / (x1 * x1 + 1))]); }
  wgClipRect(ptsf, cx - H, cy - H, cx + H, cy + H).forEach(function(r){ body += wgPoly(r, 'wg-ln wg-nofill wg-dash'); cAv = cAv.concat(wgPolyBoxes(r, 2)); });
  body += '<circle cx="' + cx + '" cy="' + cy + '" r="' + k + '" class="wg-ax wg-dash wg-nofill"/>';
  var gu = [s.fx / s.gn, s.fy / s.gn], t = p.th * Math.PI / 180, ux = Math.cos(t), uy = Math.sin(t);
  body += wgArrow(cx, cy, cx + gu[0] * 1.3 * k, cy - gu[1] * 1.3 * k, 'wg-bl wg-thick') + wgArrow(cx, cy, cx + ux * k, cy - uy * k, 'wg-hi') + wgDot(cx, cy, 4, 'wg-dot');
  g += wgClipBox(cx - H, cy - H, 2 * H, 2 * H, body);
  // G · u 이름은 등고선 · 화살과 안 겹치는 자리를 둘레에서 고른다
  var dAv = cAv.concat(wgSegBoxes([[cx, cy, cx + gu[0] * 1.3 * k, cy - gu[1] * 1.3 * k], [cx, cy, cx + ux * k, cy - uy * k]], 2), [wgBox(cx, cy, 8)]), dLim = [cx - H, cy - H, cx + H, cy + H];
  var gL = wgSpot(cx + gu[0] * 1.3 * k, cy - gu[1] * 1.3 * k, 14, wgRingCands(14, [[10 * gu[0], -10 * gu[1]]]), dAv, dLim);
  var uL = wgSpot(cx + ux * k, cy - uy * k, 14, wgRingCands(14, [[12 * ux, -12 * uy]]), dAv.concat([gL.box]), dLim);
  g += wgText(gL.x, gL.y, 'G', 'wg-t') + wgText(uL.x, uL.y, 'u', 'wg-hit') +
    wgS(cx, 17, 'f = x²y + y 의 등고선, 점 (' + wgT(p.x0) + ', ' + wgT(p.y0) + ')') + wgS(cx, cy + H + 18, '점선 등고선: f = ' + wgT(s.f0)) + wgS(cx, cy + H + 36, '파랑 G: 방향만 그림(길이 비례 아님)');
  // 오른쪽: D_u f 를 θ 에 대해 — 최대 ‖G‖ 는 θ_G, 0 은 θ_G ± 90°(등고선 방향), 최소 −‖G‖
  var fx0 = 380, fw = 230, fy0 = 78, fh = 160, yz = fy0 + fh / 2;
  function PX(a){ return fx0 + a / 360 * fw; } function PY(v){ return yz - v / s.gn * (fh / 2 - 6); }
  g += wgText(fx0 + fw / 2, 40, 'D' + '<tspan dy="4" font-size="72%">u</tspan>' + 'f 를 θ 에 대해', 'wg-t') +
    '<rect x="' + fx0 + '" y="' + fy0 + '" width="' + fw + '" height="' + fh + '" class="wg-ax"/>' + wgLine(fx0, yz, fx0 + fw, yz, 'wg-ax wg-dash');
  [0, 90, 180, 270, 360].forEach(function(a){ g += wgLine(PX(a), fy0 + fh, PX(a), fy0 + fh + 4, 'wg-ax') + wgText(PX(a), fy0 + fh + 18, a + '°', 'wg-sub'); });
  g += wgText(fx0 - 6, PY(s.gn) + 4, wgN(s.gn, 2), 'wg-sub', 'end') + wgText(fx0 - 6, yz + 4, '0', 'wg-sub', 'end') + wgText(fx0 - 6, PY(-s.gn) + 4, wgN(-s.gn, 2), 'wg-sub', 'end');
  var cv = []; for(i = 0; i <= 360; i++) cv.push([PX(i), PY(s.gn * Math.cos((i - s.thg) * Math.PI / 180))]);
  g += wgPoly(cv, 'wg-ln wg-nofill wg-thick');
  [[s.thg, s.gn], [(s.thg + 90) % 360, 0], [(s.thg + 270) % 360, 0], [(s.thg + 180) % 360, -s.gn]].forEach(function(q){ g += wgLine(PX(q[0]), fy0, PX(q[0]), fy0 + fh, 'wg-ax wg-dash') + wgDot(PX(q[0]), PY(q[1]), 4, 'wg-dot'); });
  g += wgLine(PX(p.th), fy0 - 4, PX(p.th), fy0 + fh, 'wg-hi wg-dash') + wgDot(PX(p.th), PY(s.D), 5.5, 'wg-dothi') + wgText(Math.min(PX(p.th), 598), fy0 + fh + 38, 'θ = ' + wgN(p.th, 0) + '°', 'wg-hit');
  g += wgS(fx0 + fw / 2, fy0 + fh + 62, '점선: ' + wgSubThen('θ', 'G', ' 최대, ') + wgSubThen('θ', 'G', ' ± 90° 에서 0')) + wgS(fx0 + fw / 2, fy0 + fh + 80, '(등고선 방향), ' + wgSubThen('θ', 'G', ' + 180° 최소'));
  return {svg: '<svg viewBox="0 0 640 380" role="img" aria-label="방향 단위벡터 u 를 돌릴 때 방향도함수가 기울기와 나란하면 최대, 등고선 방향이면 0 이 되는 그림">' + g + '</svg>',
    out: wgOut([['θ', 'th', p.th, wgN(p.th, 0), '°'], ['D<sub>u</sub>f', 'D', s.D, wgN(s.D, 2), ''], ['‖G‖', 'gn', s.gn, wgN(s.gn, 2), ''], ['θ<sub>G</sub>', 'thg', s.thg, wgN(s.thg, 1), '°'],
      ['f<sub>x</sub>', 'fx', s.fx, wgN(s.fx, 2), ''], ['f<sub>y</sub>', 'fy', s.fy, wgN(s.fy, 2), '']])};
}
// ── 2차원 벡터장의 발산 · 회전(ch09 3절): J = ∂F/∂(x, y), div = J11 + J22, curl(z 성분) = J21 − J12. 0 으로 읽는 문턱 0.005 는 눈금 0.01 의 반(고른 값).
//   상자 · 바람개비는 작은 시간 τ 만큼 선형 흐름 (I + gτJ) 으로 변한 모양이다 — g 는 보이게 키운 배율(시간 단위 아님).
var WG_FIELD_TITLE = ['〈x, y〉', '〈−y, x〉', '〈y, 0〉', '〈x², xy〉'];
var WG_FIELD_DIV = ['1 + 1 = 2', '0 + 0 = 0', '0 + 0 = 0', '2x + x = 3x'], WG_FIELD_CURL = ['0 − 0 = 0', '1 − (−1) = 2', '0 − 1 = −1', 'y − 0 = y'];
function wgFieldF(f, x, y){ return f === 0 ? [x, y] : f === 1 ? [-y, x] : f === 2 ? [y, 0] : [x * x, x * y]; }
function wgFieldState(p){
  var f = Math.round(p.f), x = p.x, y = p.y, F = wgFieldF(f, x, y);
  var J = f === 0 ? [1, 0, 0, 1] : f === 1 ? [0, -1, 1, 0] : f === 2 ? [0, 1, 0, 0] : [2 * x, 0, y, x];
  return {F: F, J: J, div: J[0] + J[3], curl: J[2] - J[1]};
}
function wgFieldDivCurl(p){
  var s = wgFieldState(p), f = Math.round(p.f), cx = 190, cy = 170, k = 52, H = 135, g = '', i, j, Fm = 1e-9;
  function X(u){ return cx + u * k; } function Y(v){ return cy - v * k; }
  for(i = -2; i <= 2; i++) for(j = -2; j <= 2; j++) Fm = Math.max(Fm, Math.hypot.apply(null, wgFieldF(f, i, j)));
  g += '<rect x="' + (cx - H) + '" y="' + (cy - H) + '" width="' + 2 * H + '" height="' + 2 * H + '" class="wg-ax"/>';
  var body = '';
  for(i = -2; i <= 2; i++) for(j = -2; j <= 2; j++){
    var F = wgFieldF(f, i, j), m = Math.hypot(F[0], F[1]); if(m < 1e-9) continue;
    var L = 0.8 * k * m / Fm; body += wgArrow(X(i), Y(j), X(i) + F[0] / m * L, Y(j) - F[1] / m * L, 'wg-ax');
  }
  var gs = 0.55 / Math.max(1, Math.max.apply(null, s.J.map(Math.abs))), tg = gs * p.tau, h = 0.36;
  // 행렬 지수 exp(tg·J)로 유한 변형 계산 — div F = 0 에서 det(exp(tg·J)) = 1 정확히 보존(1차 오일러 팽창 제거)
  var M;
  if(f === 0){ var ee = Math.exp(tg); M = [ee, 0, 0, ee]; }
  else if(f === 1){ var cc = Math.cos(tg), ss = Math.sin(tg); M = [cc, -ss, ss, cc]; }
  else if(f === 2){ M = [1, tg, 0, 1]; }
  else {
    var a0 = tg * s.J[0], b0 = tg * s.J[1], c0 = tg * s.J[2], d0 = tg * s.J[3];
    // 2x2 exp(A) via 6-term Taylor series (|A| <= 0.55 => error < 1e-6)
    M = [1, 0, 0, 1];
    var P = [1, 0, 0, 1], fk = 1;
    for(var tk = 1; tk <= 8; tk++){
      fk *= tk;
      P = [P[0] * a0 + P[1] * c0, P[0] * b0 + P[1] * d0, P[2] * a0 + P[3] * c0, P[2] * b0 + P[3] * d0];
      M = [M[0] + P[0] / fk, M[1] + P[1] / fk, M[2] + P[2] / fk, M[3] + P[3] / fk];
    }
  }
  var corners = [[-h, -h], [h, -h], [h, h], [-h, h]];
  body += wgPolygon(corners.map(function(c){ return [X(p.x + c[0]), Y(p.y + c[1])]; }), 'wg-sq') +
    wgPolygon(corners.map(function(c){ return [X(p.x + M[0] * c[0] + M[1] * c[1]), Y(p.y + M[2] * c[0] + M[3] * c[1])]; }), 'wg-area');
  var al = tg * s.curl / 2, sp = 0.3;   // 바람개비: 두 지름 + 한 끝의 점(어느 쪽으로 돌았는지)
  for(i = 0; i < 2; i++){ var a = al + i * Math.PI / 2; body += wgLine(X(p.x - sp * Math.cos(a)), Y(p.y - sp * Math.sin(a)), X(p.x + sp * Math.cos(a)), Y(p.y + sp * Math.sin(a)), 'wg-ink'); }
  body += wgDot(X(p.x + sp * Math.cos(al)), Y(p.y + sp * Math.sin(al)), 3.5, 'wg-dothi') + wgDot(X(p.x), Y(p.y), 2.5, 'wg-dot');
  g += wgClipBox(cx - H, cy - H, 2 * H, 2 * H, body) + wgDrag(p.x, p.y, X, Y);
  g += wgS(cx, 20, 'F = ' + WG_FIELD_TITLE[f] + ' (z 성분은 뺀 2차원 단면)');
  var rx = 360, nz = function(v){ return Math.abs(v) < 0.005; };
  g += wgText(rx, 56, '점 (' + wgT(p.x) + ', ' + wgT(p.y) + ')', 'wg-t', 'start') +
    wgMathLine(rx, 92, ['div F = ', ['∂F₁', '∂x'], ' + ', ['∂F₂', '∂y']], 'wg-sub wg-s', 'start') + wgText(rx, 123, '= ' + WG_FIELD_DIV[f] + ' → ' + wgN(s.div, 2), 'wg-t', 'start') +
    wgSH(rx, 144, nz(s.div) ? (f === 1 ? '넓이·모양 그대로(순수 회전)' : '넓이 그대로(모양만 바뀜)') : s.div > 0 ? '퍼짐: 상자가 부푼다' : '모임: 상자가 줄어든다', 'start') +
    wgMathLine(rx, 186, ['curl F(z) = ', ['∂F₂', '∂x'], ' − ', ['∂F₁', '∂y']], 'wg-sub wg-s', 'start') + wgText(rx, 217, '= ' + WG_FIELD_CURL[f] + ' → ' + wgN(s.curl, 2), 'wg-t', 'start') +
    wgSH(rx, 242, nz(s.curl) ? '안 돎: 바람개비 제자리' : s.curl > 0 ? '반시계로 돈다' : '시계로 돈다', 'start') +
    wgS(rx, 276, '네모: 작은 상자 · 십자: 바람개비', 'start') + wgS(rx, 298, 'τ 를 올리면 움직인다', 'start');
  return {svg: '<svg viewBox="0 0 640 330" data-drag-cx="' + cx + '" data-drag-cy="' + cy + '" data-drag-k="' + k + '" role="img" aria-label="벡터장 위 한 점의 작은 상자와 바람개비로 발산과 회전을 읽는 그림">' + g + '</svg>',
    out: wgOut([['F<sub>1</sub>', 'F1', s.F[0], wgN(s.F[0], 2), ''], ['F<sub>2</sub>', 'F2', s.F[1], wgN(s.F[1], 2), ''], ['div F', 'div', s.div, wgN(s.div, 2), ''], ['curl F', 'curl', s.curl, wgN(s.curl, 2), '']])};
}
// ── 주기 힘의 공진(ch12 5절): x″ + ω²x = f(t), f = 네모파(p = 1, b_n = 4/(nπ) n 홀수, ω_n = nπ), B_n = b_n/(ω² − ω_n²). 슬라이더는 r = ω/π(정수에서 항이 겹친다).
//   겹친다고 읽는 문턱 |r − n| < 0.02 는 슬라이더 눈금 몇 칸 안(고른 값). 응답은 n = 9 까지만 더하고 t ∈ [0, 4](두 주기)에서 표본 401 개의 최대 크기를 잰다.
function wgResState(p){
  var w = Math.PI * p.r, b = [], B = [], n, i, xm = 0, near = Math.max(1, Math.min(9, Math.round(p.r))), resN = 0;
  for(n = 1; n <= 9; n++){
    var bn = n % 2 ? 4 / (n * Math.PI) : 0;
    b.push(bn);
    if(bn === 0){ B.push(0); }
    else if(Math.abs(p.r - n) < 1e-6){ B.push(Infinity); resN = n; }
    else { B.push(bn / ((p.r - n) * (p.r + n) * Math.PI * Math.PI)); }
  }
  for(i = 0; i <= 400; i++){
    var x = 0, t = 4 * i / 400;
    for(n = 1; n <= 9; n++){
      if(n === resN) x += -(b[n - 1] / (2 * n * Math.PI)) * t * Math.cos(n * Math.PI * t);
      else if(B[n - 1] !== 0 && isFinite(B[n - 1])) x += B[n - 1] * Math.sin(n * Math.PI * t);
    }
    xm = Math.max(xm, Math.abs(x));
  }
  return {w: w, b: b, B: B, near: near, gap: Math.abs(p.r - near), xmax: xm, resN: resN};
}
function wgResonance(p){
  var s = wgResState(p), g = '', n, i;
  var bx0 = 54, bw = 250, by0 = 56, bh = 130, step = 26;
  // r 점선이 막대 이름 상자(가로 ±11)에 걸리면 이름을 점선 옆 12 px 로 비킨다 (r < 0.461 도 왼쪽 경계 안으로 클램프)
  function xrOf(F){ var xr = F(1) + (p.r - 1) * step; return Math.max(F(1) - 12, Math.min(F(9) + 12, xr)); }
  function zx(F, nn){ var x = F(nn), xr = xrOf(F); if(xr !== null && Math.abs(xr - x) < 12) x = xr + (x >= xr ? 1 : -1) * 12; return x; }
  function BX(nn){ return bx0 + 14 + (nn - 1) * step; }
  function LY(v){ return by0 + bh - (Math.log10(Math.max(v, 1e-3)) + 3) / 6 * bh; }
  g += wgText(bx0 + bw / 2, 30, 'b' + '<tspan dy="4" font-size="72%">n</tspan>' + ' (힘의 항, 선형)', 'wg-t') + '<rect x="' + bx0 + '" y="' + by0 + '" width="' + bw + '" height="' + bh + '" class="wg-ax"/>';
  var rx0 = 350;
  function CX(nn){ return rx0 + 14 + (nn - 1) * step; }
  g += wgText(rx0 + bw / 2, 30, '|B' + '<tspan dy="4" font-size="72%">n</tspan>' + '| (응답의 항, 로그)', 'wg-t') + '<rect x="' + rx0 + '" y="' + by0 + '" width="' + bw + '" height="' + bh + '" class="wg-ax"/>';
  for(n = 1; n <= 9; n++){
    var hb = s.b[n - 1] / 1.3 * (bh - 8), nr = n === s.near;
    if(hb > 0) g += '<rect x="' + (BX(n) - 9) + '" y="' + (by0 + bh - hb).toFixed(1) + '" width="18" height="' + hb.toFixed(1) + '" class="wg-area"/>';
    else g += wgText(zx(BX, n), by0 + bh - 5, '0', 'wg-sub');
    g += wgText(BX(n), by0 + bh + 17, String(n), nr ? 'wg-hit' : 'wg-sub');
    var Bv = s.B[n - 1];
    if(Bv === 0) g += wgText(zx(CX, n), by0 + bh - 5, '0', 'wg-sub');
    else {
      // SVG에서는 y가 작을수록 위다. 축 상단보다 위로 나가는 값만 상단으로 제한한다.
      var top = isFinite(Bv) ? Math.max(by0, LY(Math.abs(Bv))) : by0, hh = by0 + bh - top;
      g += '<rect x="' + (CX(n) - 9) + '" y="' + top.toFixed(1) + '" width="18" height="' + hh.toFixed(1) + '" class="' + (Bv > 0 ? 'wg-area' : 'wg-blarea') + '"/>';
      if(!isFinite(Bv) || Math.abs(Bv) >= 1e3) g += wgText(zx(CX, n), by0 - 5, '▲', 'wg-hit');
    }
    g += wgText(CX(n), by0 + bh + 17, String(n), nr ? 'wg-hit' : 'wg-sub');
  }
  [[-3, '10⁻³'], [0, '1'], [3, '10³']].forEach(function(q){ var y = LY(Math.pow(10, q[0])); g += wgLine(rx0 - 4, y, rx0, y, 'wg-ax') + wgText(rx0 - 8, y + 4, q[1], 'wg-sub', 'end') + (q[0] === 0 ? wgLine(rx0, y, rx0 + bw, y, 'wg-ax wg-dash') : ''); });
  // 점은 틀 선 위(막대 아래 번호 상자의 위 끝 +5 와 안 닿게). 고유진동수 r 의 위치(막대 n 은 ω_n = nπ 의 자리, 그 사이에서 r 이 어디인지)
  [BX, CX].forEach(function(F){ var xr = xrOf(F); g += wgLine(xr, by0, xr, by0 + bh, 'wg-hi wg-dash') + wgDot(xr, by0 + bh, 4, 'wg-dothi'); });
  g += wgMathLine(bx0 + bw / 2, by0 + bh + 40, ['항 번호 n, 점선: ', ['ω', 'π'], ' 의 자리'], 'wg-sub wg-s', 'middle') + wgS(rx0 + bw / 2, by0 + bh + 40, '항 번호 n');
  // 아래: 응답 x_p(t) (정확 공진 r = 홀수 n 일 때는 영년항 −(b_n/(2nπ))·t·cos(nπt) 포함)
  var wy0 = 270, wh = 100, wx0 = 74, ww = 526, pts = [], ym = Math.max(s.xmax * 1.1, 1e-9);
  for(i = 0; i <= 400; i++){
    var x = 0, t = 4 * i / 400;
    for(n = 1; n <= 9; n++){
      if(n === s.resN) x += -(s.b[n - 1] / (2 * n * Math.PI)) * t * Math.cos(n * Math.PI * t);
      else if(s.B[n - 1] !== 0 && isFinite(s.B[n - 1])) x += s.B[n - 1] * Math.sin(n * Math.PI * t);
    }
    pts.push([wx0 + ww * t / 4, wy0 + wh / 2 - x / ym * (wh / 2)]);
  }
  var wTitle = s.resN
    ? '정확 공진(n = ' + s.resN + '): 영년항 −(bₙ/2ω) t cos(ωt)로 진폭이 시간에 비례해 발산'
    : 'x<tspan dy="4" font-size="72%">p</tspan>(t) = ΣB<tspan dy="4" font-size="72%">n</tspan> sin nπt (n = 9 까지)';
  g += wgText(wx0 + ww / 2, wy0 - 14, wTitle, 'wg-t') +
    '<rect x="' + wx0 + '" y="' + wy0 + '" width="' + ww + '" height="' + wh + '" class="wg-ax"/>' + wgLine(wx0, wy0 + wh / 2, wx0 + ww, wy0 + wh / 2, 'wg-ax wg-dash') + wgPoly(pts, 'wg-hi wg-nofill wg-thick');
  for(i = 0; i <= 4; i++) g += wgLine(wx0 + ww * i / 4, wy0 + wh, wx0 + ww * i / 4, wy0 + wh + 4, 'wg-ax') + wgText(wx0 + ww * i / 4, wy0 + wh + 18, String(i), 'wg-sub');
  var ymStr = ym >= 1e4 ? wgSciSvg(ym) : wgN(ym, 2);
  g += wgText(wx0 - 8, wy0 + 5, '+' + ymStr, 'wg-sub', 'end') + wgText(wx0 - 8, wy0 + wh - 2, '−' + ymStr, 'wg-sub', 'end') + wgText(wx0 + ww + 8, wy0 + wh + 4, 't', 'wg-sub', 'start');
  var near = s.near, bn = s.b[near - 1], Bn = s.B[near - 1], touching = s.gap < 0.02;
  var state = s.resN ? ('n = ' + s.resN + ' 정확 공진: 영년항으로 진폭 ∞ 발산') : (touching ? (bn === 0 ? 'n = ' + near + ' 은 b_n = 0 이라 겹쳐도 안 흔들린다' : 'n = ' + near + ' 항과 겹침: B_n 이 치솟는다') : '겹치는 항 없음');
  return {svg: '<svg viewBox="0 0 640 400" role="img" aria-label="계의 고유진동수를 옮길 때 네모파 힘의 항마다 응답 계수가 커지거나 커지지 않는 그림과 응답 파형">' + g + '</svg>',
    out: wgOut([['ω', 'w', s.w, wgN(s.w, 3), 'rad/s'], [wgFracHtml('ω', 'π'), 'r', p.r, wgN(p.r, 3), ''], ['가까운 항 n', 'n', near, String(near), ''], ['ω<sub>n</sub>', 'wn', near * Math.PI, wgN(near * Math.PI, 3), 'rad/s'],
      ['B<sub>n</sub>', 'Bn', Bn, isFinite(Bn) ? wgN(Bn, 3) : '∞', ''], ['|x<sub>p</sub>| 최대', 'xmax', s.resN ? Infinity : s.xmax, s.resN ? '∞ (t=4에서 ' + wgN(s.xmax, 2) + ')' : wgN(s.xmax, 2), ''], ['상태', 'state', touching ? (bn === 0 ? 0 : 1) : -1, state.replace('b_n', 'bₙ').replace('B_n', 'Bₙ'), '']])};
}
// ── 기하급수 부분합(ch19 1절): S_N = Σ_{k=0}^{N−1} z^k, |z| < 1 이면 1/(1 − z) 로 수렴. 그리는 창은 ±2.2, 창 밖 점은 클립(글로 알린다).
function wgGeomState(p){
  var zr = p.x, zi = p.y, sr = 0, si = 0, tr = 1, ti = 0, pts = [], k, N = Math.round(p.N), mod = Math.hypot(zr, zi);
  for(k = 0; k < N; k++){ sr += tr; si += ti; pts.push([sr, si]); var nr = tr * zr - ti * zi, ni = tr * zi + ti * zr; tr = nr; ti = ni; }
  var conv = mod < 1, d = (1 - zr) * (1 - zr) + zi * zi, L = conv ? [(1 - zr) / d, zi / d] : null;
  return {S: [sr, si], pts: pts, mod: mod, conv: conv, L: L, err: L ? Math.hypot(sr - L[0], si - L[1]) : NaN};
}
function wgGeomPartial(p){
  var s = wgGeomState(p), cx = 200, cy = 178, H = 150, k = H / 2.2, g = '', i;
  function X(u){ return cx + u * k; } function Y(v){ return cy - v * k; }
  g += '<rect x="' + (cx - H) + '" y="' + (cy - H) + '" width="' + 2 * H + '" height="' + 2 * H + '" class="wg-ax"/>' + wgLine(cx - H, cy, cx + H, cy, 'wg-ax wg-dash') + wgLine(cx, cy + H, cx, cy - H, 'wg-ax wg-dash');
  // ±1 눈금은 단위원(점선) 위에 놓이므로 숫자를 원 바깥으로 비킨다: 실수축 1 은 오른쪽 · −1 은 왼쪽, 허수축 i 는 위 · −i 는 아래
  for(i = -2; i <= 2; i++) if(i){
    var tx = X(i) + (i === 1 ? 10 : i === -1 ? -14 : 0), ty = Y(i) + 4, tq = 'start', tyy = ty;
    if(i === 1) tyy = ty - 12; else if(i === -1) tyy = ty + 12;
    g += wgLine(X(i), cy - 3, X(i), cy + 3, 'wg-ax') + wgText(tx, cy + 16, wgN(i, 0), 'wg-sub') + wgLine(cx - 3, Y(i), cx + 3, Y(i), 'wg-ax') + wgText(cx + 8, tyy, wgN(i, 0) + 'i', 'wg-sub', tq);
  }
  var body = '<circle cx="' + cx + '" cy="' + cy + '" r="' + k.toFixed(1) + '" class="wg-ln wg-nofill wg-dash"/>', last = s.pts[s.pts.length - 1];
  // 발산 시 SVG 좌표 폭주(-403M px) 방지: wgClipRect 로 박스 [cx-H, cy-H, cx+H, cy+H] 안 선분·점만 생성
  var gPts = s.pts.map(function(q){ return [X(q[0]), Y(q[1])]; });
  wgClipRect(gPts, cx - H, cy - H, cx + H, cy + H).forEach(function(r){ body += wgPoly(r, 'wg-gy'); });
  s.pts.forEach(function(q, j){ if(j < s.pts.length - 1 && Math.abs(q[0]) <= 2.25 && Math.abs(q[1]) <= 2.25) body += wgDot(X(q[0]), Y(q[1]), 2.6, 'wg-dot'); });
  if(s.L && Math.abs(s.L[0]) <= 2.25 && Math.abs(s.L[1]) <= 2.25) body += '<circle cx="' + X(s.L[0]).toFixed(1) + '" cy="' + Y(s.L[1]).toFixed(1) + '" r="7" class="wg-ln wg-nofill" style="stroke-width:1.5"/>';
  if(Math.abs(last[0]) <= 2.25 && Math.abs(last[1]) <= 2.25) body += wgDot(X(last[0]), Y(last[1]), 5, 'wg-dothi');
  g += wgClipBox(cx - H, cy - H, 2 * H, 2 * H, body) + wgDrag(p.x, p.y, X, Y) + wgS(cx, cy - H - 8, '복소평면: 단위원(점선)과 S₁ … S<tspan dy="4" font-size="72%">N</tspan>');
  var outside = Math.abs(last[0]) > 2.2 || Math.abs(last[1]) > 2.2, rx = 372;
  g += wgText(rx, 52, 'z = ' + wgCx(p.x, p.y, 2) + ', |z| = ' + wgN(s.mod, 2), 'wg-t', 'start') +
    wgSH(rx, 88, s.conv ? '|z| < 1: 한 점으로 감긴다' : '|z| ≥ 1: 발산한다', 'start') +
    wgS(rx, 126, 'S' + '<tspan dy="4" font-size="72%">N</tspan>' + ' = ' + (outside ? '창 밖' : wgCx(last[0], last[1], 3)), 'start') +
    (s.conv ? wgMathLine(rx, 161, ['극한 ', ['1', '1 − z'], ' = ' + wgCx(s.L[0], s.L[1], 3)], 'wg-sub wg-s', 'start') : wgS(rx, 152, '극한 없음', 'start')) +
    wgS(rx, 195, s.conv ? '남은 거리 ' + (s.err < 0.0005 ? '0.000' : wgN(s.err, 3)) : '', 'start') +
    wgS(rx, 222, '구리 점: 지금의 S<tspan dy="4" font-size="72%">N</tspan>', 'start') + wgS(rx, 244, '속 빈 원: 극한', 'start') + wgS(rx, 266, 'z(구리 고리)를 끌어 보세요', 'start');
  return {svg: '<svg viewBox="0 0 640 345" data-drag-cx="' + cx + '" data-drag-cy="' + cy + '" data-drag-k="' + k.toFixed(4) + '" role="img" aria-label="공비 z 를 끌 때 복소 기하급수의 부분합이 극한으로 감겨 들거나 풀려 나가는 그림">' + g + '</svg>',
    out: wgOut([['|z|', 'mod', s.mod, wgN(s.mod, 3), ''], ['Re S<sub>N</sub>', 'sre', s.S[0], Math.abs(s.S[0]) < 1e5 ? wgN(s.S[0], 3) : s.S[0].toExponential(2), ''], ['Im S<sub>N</sub>', 'sim', s.S[1], Math.abs(s.S[1]) < 1e5 ? wgN(s.S[1], 3) : s.S[1].toExponential(2), ''],
      ['극한 Re', 'lre', s.L ? s.L[0] : NaN, s.L ? wgN(s.L[0], 3) : '없음', ''], ['극한 Im', 'lim', s.L ? s.L[1] : NaN, s.L ? wgN(s.L[1], 3) : '없음', ''], ['남은 거리', 'err', s.err, s.L ? wgN(s.err, 3) : '—', '']])};
}
// ── 1/(1 + x²) 의 z₀ 중심 테일러 급수(ch19 2절): 1/(1 + x²) = Im(1/(x − i)), 1/(x − i) = Σ (−1)^k (x − z₀)^k / (z₀ − i)^(k+1) → a_k = Im((−1)^k w^(k+1)), w = 1/(z₀ − i).
//   수렴반지름 R = |z₀ − i| = √(1 + z₀²). 구간 밖 점 z₀ + 1.2R 은 구간 끝에서 20 % 밖(고른 값)이라 부분합이 어긋나는 모습이 보인다.
function wgTaylorCoefs(z0, N){
  var d = z0 * z0 + 1, wr = z0 / d, wi = 1 / d, cr = wr, ci = wi, a = [], k;
  for(k = 0; k <= N; k++){ a.push(ci); var nr = -(cr * wr - ci * wi), ni = -(cr * wi + ci * wr); cr = nr; ci = ni; }
  return a;
}
function wgTaylorAt(a, z0, x){ var s = 0, k, u = x - z0, pw = 1; for(k = 0; k < a.length; k++){ s += a[k] * pw; pw *= u; } return s; }
function wgTaylorState(p){
  var N = Math.round(p.N), R = Math.sqrt(1 + p.z0 * p.z0), a = wgTaylorCoefs(p.z0, N), xo = p.z0 + 1.2 * R;
  return {R: R, lo: p.z0 - R, hi: p.z0 + R, a: a, xo: xo, fo: 1 / (1 + xo * xo), to: wgTaylorAt(a, p.z0, xo)};
}
function wgTaylorRadius(p){
  var s = wgTaylorState(p), g = '', i, N = Math.round(p.N);
  var k = 44, fy0 = 64, fh = 212, lx0 = 20, rx0 = 356, fw = 264;
  function PX(u){ return lx0 + (u + 1.5) * k; } function PY(v){ return fy0 + fh / 2 - v * k; }
  function GX(u){ return rx0 + (u + 1.5) * k; } function GY(v){ return fy0 + fh - (v + 0.6) * 96; }
  g += wgText(lx0 + fw / 2, 44, 'z 평면', 'wg-t') + '<rect x="' + lx0 + '" y="' + fy0 + '" width="' + fw + '" height="' + fh + '" class="wg-ax"/>' + wgLine(lx0, PY(0), lx0 + fw, PY(0), 'wg-ax wg-dash') + wgLine(PX(0), fy0, PX(0), fy0 + fh, 'wg-ax wg-dash');
  for(i = -1; i <= 4; i++) if(i){ g += wgLine(PX(i), PY(0) - 3, PX(i), PY(0) + 3, 'wg-ax'); }
  var pb = '<circle cx="' + PX(p.z0).toFixed(1) + '" cy="' + PY(0).toFixed(1) + '" r="' + (s.R * k).toFixed(1) + '" class="wg-hi wg-nofill"/>' +
    wgLine(PX(p.z0), PY(0), PX(0), PY(1), 'wg-ax wg-dash') + wgLine(PX(p.z0), PY(0), PX(0), PY(-1), 'wg-ax wg-dash') + wgLine(PX(s.lo), PY(0), PX(s.hi), PY(0), 'wg-hi wg-thick') +
    wgDot(PX(0), PY(1), 5, 'wg-dot') + wgDot(PX(0), PY(-1), 5, 'wg-dot') + wgDot(PX(p.z0), PY(0), 4.5, 'wg-dothi');
  g += wgClipBox(lx0, fy0, fw, fh, pb);
  // 눈금 숫자 · ±i · z0 이름은 수렴원(± i 를 늘 지난다) · ±i 로 가는 점선 · 두 축 · 점 위에서 비켜 wgSpot 으로 고른다. 처음 자리는 예전 자리(눈금 아래 · 점 오른쪽 위)
  var tcp = [], tav, tput;
  for(i = 0; i <= 120; i++) tcp.push([PX(p.z0) + s.R * k * Math.cos(i * Math.PI / 60), PY(0) - s.R * k * Math.sin(i * Math.PI / 60)]);
  tav = wgPolyBoxes(tcp, 2).concat(wgSegBoxes([[PX(p.z0), PY(0), PX(0), PY(1)], [PX(p.z0), PY(0), PX(0), PY(-1)], [PX(s.lo), PY(0), PX(s.hi), PY(0)], [PX(0), fy0, PX(0), fy0 + fh], [lx0, PY(0), lx0 + fw, PY(0)]], 2),
    [[PX(0) - 6, PY(1) - 6, PX(0) + 6, PY(1) + 6], [PX(0) - 6, PY(-1) - 6, PX(0) + 6, PY(-1) + 6], [PX(p.z0) - 5, PY(0) - 5, PX(p.z0) + 5, PY(0) + 5]]);
  tput = function(cx0, cy0, w, html, cls, pre){ var sp = wgSpot(cx0, cy0, w, wgRingCands(w, pre), tav, [lx0, fy0, lx0 + fw, fy0 + fh]); tav.push(sp.box); return wgText(sp.x, sp.y, html, cls); };
  g += tput(PX(0) + 13, PY(1) - 11, 8, 'i', 'wg-t', [[0, 0]]) + tput(PX(0) + 17, PY(-1) + 11, 18, '−i', 'wg-t', [[0, 0]]) + tput(PX(p.z0) + 17, PY(0) - 15, 18, wgSub('z', '0'), 'wg-hit', [[0, 0]]);   // 처음 자리: 점 오른쪽 위(왼쪽에는 세로 점선 축과 ±i 로 가는 점선이 지난다)
  for(i = -1; i <= 4; i++) if(i) g += tput(PX(i), PY(0) + 14, i < 0 ? 22 : 12, String(i), 'wg-sub', [[0, 0], [-12, 0], [12, 0], [-20, 0], [20, 0]]);
  g += wgText(rx0 + fw / 2, 44, '실수축 위 그래프', 'wg-t') + '<rect x="' + rx0 + '" y="' + fy0 + '" width="' + fw + '" height="' + fh + '" class="wg-ax"/>';
  var xl = Math.max(s.lo, -1.5), xr = Math.min(s.hi, 4.5), pts = [], tps = [], x;
  for(i = 0; i <= 220; i++){ x = -1.5 + 6 * i / 220; pts.push([GX(x), GY(1 / (1 + x * x))]); tps.push([GX(x), GY(wgTaylorAt(s.a, p.z0, x))]); }
  var gb = '<rect x="' + GX(xl).toFixed(1) + '" y="' + fy0 + '" width="' + Math.max(0, GX(xr) - GX(xl)).toFixed(1) + '" height="' + fh + '" class="wg-band"/>' + wgLine(GX(-1.5), GY(0), GX(4.5), GY(0), 'wg-ax wg-dash') +
    wgPoly(pts, 'wg-ln wg-nofill wg-thick') + wgClipRect(tps, rx0, fy0, rx0 + fw, fy0 + fh).map(function(r){ return wgPoly(r, 'wg-hi wg-nofill wg-thick'); }).join('') + wgDot(GX(p.z0), GY(1 / (1 + p.z0 * p.z0)), 4.5, 'wg-dot');
  [s.lo, s.hi].forEach(function(e){ gb += wgLine(GX(e), fy0, GX(e), fy0 + fh, 'wg-ax wg-dash'); });
  g += wgClipBox(rx0, fy0, fw, fh, gb);
  for(i = -1; i <= 4; i++) if(i) g += wgLine(GX(i), fy0 + fh, GX(i), fy0 + fh + 4, 'wg-ax') + wgText(GX(i), fy0 + fh + 18, String(i), 'wg-sub');
  g += wgLine(rx0 + 8, 316, rx0 + 32, 316, 'wg-ln wg-thick') + wgFrac(rx0 + 38, 321, '1', '1 + x²', 'wg-sub wg-s', {anchor: 'start'}) + wgLine(rx0 + 120, 316, rx0 + 144, 316, 'wg-hi wg-thick') + wgText(rx0 + 150, 321, wgSub('T', 'N') + '(x)', 'wg-sub', 'start') +
    '<rect x="' + (lx0) + '" y="308" width="22" height="12" class="wg-band"/>' + wgS(lx0 + 28, 319, '수렴 구간', 'start');
  return {svg: '<svg viewBox="0 0 640 341" role="img" aria-label="중심을 옮길 때 허수축 위의 두 특이점 ±i 가 정하는 수렴원과, 실수 그래프에서 테일러 부분합이 맞는 구간">' + g + '</svg>',
    out: wgOut([['z<sub>0</sub>', 'z0', p.z0, wgN(p.z0, 2), ''], ['R', 'R', s.R, wgN(s.R, 3), ''], ['구간 왼끝', 'lo', s.lo, wgN(s.lo, 2), ''], ['구간 오른끝', 'hi', s.hi, wgN(s.hi, 2), ''], ['N', 'N', N, String(N), ''],
      ['밖의 한 점 x', 'xo', s.xo, wgN(s.xo, 2), ''], [wgFracHtml('1', '1 + x²'), 'fo', s.fo, wgN(s.fo, 3), ''], ['T<sub>N</sub>(x)', 'to', s.to, Math.abs(s.to) >= 1e6 ? wgN(s.to, 0) : wgN(s.to, 3), '']])};
}
// ── 자유단조 마찰언덕(기계공작법 ch14 2절): p(r) = σ_f·exp(2μ(r_o − r)/h), 부피 일정이라 r_o = r0·√(h0/h). F 는 p 를 원판 면에 적분한 값.
//   적분 정확값 F = σ_f·πr_o²·2(e^x − 1 − x)/x², x = 2μr_o/h · 교재 근사 F = σ_f·πr_o²(1 + x/3) 는 e^x 를 1차까지 편 것(x 가 작을 때만 가깝다).
//   슬라이더 끝 μ ≤ 0.3, h ≥ 0.4h0 는 고른 값(widgets.py FH_MU_MAX · FH_H_MIN): 그 밖에서는 e^x 가 수십 배라 곡선이 한 줄로 눌린다.
//   축은 슬라이더 끝(μ = 0.3, h = 0.4h0)에서 한 번 재서 고정한다 — 그래야 μ · h 를 움직일 때 언덕이 실제로 솟는 것이 보인다.
//   못 보는 것: 고착 마찰(마찰 응력이 전단 항복 k 를 넘지 못하는 구간) — 교재 식에 없어 그리지 않는다.
var WG_FH_MU = 0.3, WG_FH_HMIN = 0.4;
function wgFhState(p){
  var ro = p.r0 * Math.sqrt(p.h0 / p.h), x = 2 * p.mu * ro / p.h, f0 = p.sf * Math.PI * ro * ro / 1e3, k = x < 1e-6 ? 1 : 2 * (Math.exp(x) - 1 - x) / (x * x);
  return {ro: ro, x: x, p0: p.sf * Math.exp(x), pavg: p.sf * k, F0: f0, Fa: f0 * (1 + x / 3), Fe: f0 * k, s: p.h0 - p.h};
}
function wgFhNice(v){ var e = Math.pow(10, Math.floor(Math.log10(v))), m = v / e, o = [1, 2, 2.5, 5, 10], i = 0; while(o[i] < m - 1e-9) i++; return o[i] * e; }
function wgFrictionHill(p){
  var s = wgFhState(p), g = '', i, n = 40;
  var cx = 170, px0 = 50, pw = 240, py0 = 52, ph = 94, yb = py0 + ph;
  var romax = p.r0 / Math.sqrt(WG_FH_HMIN), kx = pw / 2 / romax;
  var worst = wgFhState({r0: p.r0, h0: p.h0, h: WG_FH_HMIN * p.h0, mu: WG_FH_MU, sf: p.sf});
  var pPeak = Math.exp(Math.min(s.x, 50));
  var vmax = (isFinite(worst.x) && worst.x < 12) ? Math.exp(worst.x) * 1.25 : Math.max(pPeak * 1.35, 3);
  function Y(v){ return yb - Math.min(v, vmax) / vmax * ph; }
  g += wgText(cx, 28, '다이 압력 ' + 'p(r) — 마찰언덕', 'wg-t');
  var pts = [];
  for(i = 0; i <= n; i++){ var r = -s.ro + 2 * s.ro * i / n; pts.push([cx + r * kx, Y(Math.exp(Math.min(2 * p.mu * (s.ro - Math.abs(r)) / p.h, 50)))]); }
  g += wgPolygon(pts.concat([[cx + s.ro * kx, yb], [cx - s.ro * kx, yb]]), 'wg-area') + wgLine(px0, yb, px0 + pw, yb, 'wg-ax');
  g += wgLine(px0, Y(1), px0 + pw, Y(1), 'wg-ax wg-dash') + wgLine(px0, Y(s.pavg / p.sf), px0 + pw, Y(s.pavg / p.sf), 'wg-hi wg-dash');
  g += wgS(px0 + pw + 6, Y(1) + 4, 'σ' + '<tspan dy="4" font-size="72%">f</tspan>', 'start') + wgSH(px0 + pw + 6, Math.min(Y(s.pavg / p.sf) + 4, Y(1) - 13), '평균 압력', 'start');
  g += wgDot(cx, Y(pPeak), 4, 'wg-dothi') + wgSH(cx, Y(pPeak) - 8, 'p(0) = ' + (s.p0 >= 1e5 ? wgSciSvg(s.p0) : wgN(s.p0, 0)) + ' MPa');
  var ydie = 270, kh = Math.max(20, p.h * kx), kr = s.ro * kx;
  g += '<rect x="' + px0 + '" y="' + ydie + '" width="' + pw + '" height="10" class="wg-blarea"/>' +
    '<rect x="' + px0 + '" y="' + (ydie - kh - 10).toFixed(1) + '" width="' + pw + '" height="10" class="wg-blarea"/>' +
    '<rect x="' + (cx - kr).toFixed(1) + '" y="' + (ydie - kh).toFixed(1) + '" width="' + (2 * kr).toFixed(1) + '" height="' + kh.toFixed(1) + '" class="wg-area"/>';
  g += wgS(cx, ydie - kh / 2 + 4, 'h = ' + wgN(p.h, 1) + ' mm') + wgS(cx, 298, '원판 지름 2' + wgSub('r', 'o') + ' = ' + wgN(2 * s.ro, 1) + ' mm');
  var bx0 = 412, bw = 198, by0 = 52, bh = 168, smax = (1 - WG_FH_HMIN) * p.h0;
  var curEndF = wgFhState({r0: p.r0, h0: p.h0, h: WG_FH_HMIN * p.h0, mu: p.mu, sf: p.sf}).Fe;
  var fTopRef = (isFinite(worst.Fe) && worst.Fe < Math.max(s.Fe, curEndF) * 20) ? worst.Fe : Math.max(s.Fe, curEndF, 1);
  if(!isFinite(fTopRef) || fTopRef <= 0) fTopRef = Math.max(s.Fe, 1);
  var step = wgFhNice(fTopRef / 5), ymax = Math.ceil(fTopRef / step - 1e-9) * step;
  function FX(v){ return bx0 + bw * v / smax; }
  function FY(F){ return by0 + bh - Math.min(F, ymax) / ymax * bh; }
  g += wgText(bx0 + bw / 2, 28, '단조력 F — 행정 s', 'wg-t') + '<rect x="' + bx0 + '" y="' + by0 + '" width="' + bw + '" height="' + bh + '" class="wg-ax"/>';
  for(i = 0; i * step <= ymax + 1e-9; i++) g += wgLine(bx0 - 4, FY(i * step), bx0, FY(i * step), 'wg-ax') + (i ? wgText(bx0 - 7, FY(i * step) + 4, i * step >= 1e5 ? wgSciSvg(i * step) : wgN(i * step, 0), 'wg-sub', 'end') : '');   // 0 은 가로축 눈금 0 이 대신한다
  for(i = 0; i <= 3; i++) g += wgLine(FX(smax * i / 3), by0 + bh, FX(smax * i / 3), by0 + bh + 4, 'wg-ax') + wgText(FX(smax * i / 3), by0 + bh + 18, wgT(smax * i / 3), 'wg-sub');
  var cur = [], flat = [];
  for(i = 0; i <= 60; i++){ var sv = smax * i / 60, hh = p.h0 - sv; cur.push([FX(sv), FY(wgFhState({r0: p.r0, h0: p.h0, h: hh, mu: p.mu, sf: p.sf}).Fe)]); flat.push([FX(sv), FY(wgFhState({r0: p.r0, h0: p.h0, h: hh, mu: 0, sf: p.sf}).Fe)]); }
  g += wgPoly(flat, 'wg-ax wg-dash') + wgPoly(cur, 'wg-hi wg-nofill wg-thick') +
    wgLine(FX(s.s), FY(s.Fe), FX(s.s), by0 + bh, 'wg-ax wg-dash wg-thin') + wgDot(FX(s.s), FY(s.Fe), 5, 'wg-dothi');
  g += wgS(bx0 - 40, by0 - 18, 'F (kN)', 'start') + wgS(bx0 + bw / 2, by0 + bh + 38, '행정 s = ' + wgSub('h', '0') + ' − h (mm)') + wgS(bx0 - 40, by0 + bh + 58, '실선: μ 로 적분 · 점선: μ = 0', 'start');
  var err = (s.Fa / s.Fe - 1) * 100;
  return {svg: '<svg viewBox="0 0 640 310" role="img" aria-label="업세팅에서 마찰계수와 높이에 따라 다이 압력 분포(마찰언덕)와 행정에 따른 단조력 곡선이 변하는 그림">' + g + '</svg>',
    out: wgOut([['h', 'h', p.h, wgN(p.h, 1), 'mm'], ['r<sub>o</sub>', 'ro', s.ro, wgN(s.ro, 1), 'mm'], ['p(0)', 'p0', s.p0, wgN(s.p0, 1), 'MPa'], ['평균 압력', 'pavg', s.pavg, wgN(s.pavg, 1), 'MPa'],
      ['F 적분', 'Fe', s.Fe, wgN(s.Fe, 1), 'kN'], ['F 교재 근사', 'Fa', s.Fa, wgN(s.Fa, 1), 'kN'], ['F(μ = 0)', 'F0', s.F0, wgN(s.F0, 1), 'kN'], ['근사 오차', 'err', err, wgN(err, 1), '%']])};
}
// ── 위젯 2배치 15건(2026-11-23, visual-audit 고체역학 · 동역학 · 공학수학 1 위젯 줄). *State 함수는 그림 없이 값만 내는 순수 식이라 파이썬 판(widgets.py)과 node 로 대조한다.
//   못 보는 것: 화면 배치(브라우저 판정). 끌기 손잡이 wgDragH 는 칸마다 키 · 원점 · 눈금을 달아 한 그림에 여러 개를 둘 수 있다(옛 wgDrag 의 x · y 한 쌍과 따로).
function wgDragH(x, y, o){   // 손잡이 하나 — o = {dx, dy, ox, oy, sx, sy}: 끄는 칸 키(없으면 그 방향은 고정) · 그림 원점(px) · px 당 값
  var at = (o.dx ? ' data-dx="' + o.dx + '"' : '') + (o.dy ? ' data-dy="' + o.dy + '"' : '') + ' data-ox="' + o.ox + '" data-oy="' + o.oy + '" data-sx="' + o.sx + '" data-sy="' + (o.sy || o.sx) + '"';
  return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="9" class="wg-hi wg-nofill"/><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="18" class="wg-drag"' + at + '/>';
}
// ── 두 힘의 합력(고체역학 ch02 2절): R = √(F1² + F2² + 2F1F2cosθ), α = F1 과 R 의 사이각 = atan2(F2 sinθ, F1 + F2 cosθ). R 의 범위는 |F1 − F2| ~ F1 + F2.
function wgVecR(F1, F2, deg){ var t = deg * Math.PI / 180; return Math.sqrt(F1 * F1 + F2 * F2 + 2 * F1 * F2 * Math.cos(t)); }
function wgVecState(p){
  var t = p.theta * Math.PI / 180, R = wgVecR(p.F1, p.F2, p.theta), rx = p.F1 + p.F2 * Math.cos(t), ry = p.F2 * Math.sin(t);
  return {R: R, alpha: R > 1e-9 ? Math.atan2(ry, rx) * 180 / Math.PI : NaN, rx: rx, ry: ry, lo: Math.abs(p.F1 - p.F2), hi: p.F1 + p.F2};
}
function wgVecSum(p){
  var s = wgVecState(p), k = Math.min(320 / (p.F1 + 2 * p.F2), 190 / p.F2), ox = 30 + p.F2 * k, oy = 268, g = '', i, t = p.theta * Math.PI / 180;
  function X(u){ return ox + u * k; } function Y(v){ return oy - v * k; }
  var f2x = p.F2 * Math.cos(t), f2y = p.F2 * Math.sin(t);
  g += wgPolygon([[0, 0], [p.F1, 0], [s.rx, s.ry], [f2x, f2y]].map(function(q){ return [X(q[0]), Y(q[1])]; }), 'wg-sq');
  g += wgArrow(X(0), Y(0), X(p.F1), Y(0), 'wg-ink') + wgArrow(X(0), Y(0), X(f2x), Y(f2y), 'wg-bl') + wgArrow(X(0), Y(0), X(s.rx), Y(s.ry), 'wg-hi wg-thick') + wgDot(X(0), Y(0), 3, 'wg-dot');
  g += wgText(X(p.F1 / 2), Y(0) + 20, wgSub('F', '1'), 'wg-t') + wgText(X(f2x / 2) - 16 * Math.sin(t), Y(f2y / 2) - 16 * Math.cos(t) + 5, wgSub('F', '2'), 'wg-t');
  if(s.R > 1e-9){ var ra = Math.atan2(s.ry, s.rx); g += wgText(Math.min(392, Math.max(14, X(s.rx) + 16 * Math.cos(ra))), Math.max(18, Y(s.ry) - 16 * Math.sin(ra) - 5), 'R', 'wg-hit'); }
  function arc(r, a0, a1){ var pts = [], n = 20; for(i = 0; i <= n; i++){ var al = a0 + (a1 - a0) * i / n; pts.push([X(0) + r * Math.cos(al), Y(0) - r * Math.sin(al)]); } return wgPoly(pts, 'wg-ax wg-nofill'); }
  if(p.theta > 12){   // θ 는 평행사변형 변 · 합력 화살과 안 겹치는 자리(wgSpot)
    var thAv = wgPolyBoxes([[0, 0], [p.F1, 0], [s.rx, s.ry], [f2x, f2y]].map(function(q){ return [X(q[0]), Y(q[1])]; }), 2, true).concat(wgSegBoxes([[X(0), Y(0), X(s.rx), Y(s.ry)]], 3)),
      thSp = wgSpot(X(0) + 70 * Math.cos(t / 2), Y(0) - 70 * Math.sin(t / 2), 12, wgRingCands(12, [[0, 0]]), thAv);
    g += arc(52, 0, t) + wgText(thSp.x, thSp.y, 'θ', 'wg-sub');
  }
  if(s.alpha > 6 && p.theta > 12 && s.alpha < p.theta - 4) g += arc(30, 0, s.alpha * Math.PI / 180);
  // 오른쪽: R 대 θ — 나란하면(0°) 합, 반대면(180°) 차
  var x0 = 410, x1 = 610, yb = 250, yt = 88;
  function PX(d){ return x0 + d / 180 * (x1 - x0); } function PY(v){ return yb - v / s.hi * (yb - yt); }
  g += wgText(x0, 56, 'R 대 θ', 'wg-sub', 'start') + wgLine(x0, yt - 10, x0, yb, 'wg-ax') + wgLine(x0, yb, x1, yb, 'wg-ax');
  [0, 90, 180].forEach(function(d){ g += wgLine(PX(d), yb, PX(d), yb + 4, 'wg-ax') + wgText(PX(d), yb + 26, d + '°', 'wg-sub'); });
  g += wgLine(x0, PY(s.hi), x1, PY(s.hi), 'wg-ax wg-dash') + wgText(x0 - 6, PY(s.hi) + 5, wgN(s.hi, 0), 'wg-sub', 'end');
  if(Math.abs(PY(s.lo) - PY(s.hi)) > 20) g += wgLine(x0, PY(s.lo), x1, PY(s.lo), 'wg-ax wg-dash') + wgText(x0 - 6, PY(s.lo) + 5, wgN(s.lo, 0), 'wg-sub', 'end');
  var cv = []; for(i = 0; i <= 180; i++) cv.push([PX(i), PY(wgVecR(p.F1, p.F2, i))]);
  g += wgPoly(cv, 'wg-ln wg-nofill wg-thick') + wgLine(PX(p.theta), yb, PX(p.theta), PY(s.R), 'wg-hi wg-dash') + wgDot(PX(p.theta), PY(s.R), 5.5, 'wg-dothi');
  return {svg: '<svg viewBox="0 0 640 300" role="img" aria-label="두 힘이 이루는 각 θ 에 따라 평행사변형의 대각선인 합력과 그 크기 곡선이 바뀌는 그림">' + g + '</svg>',
    out: wgOut([['R', 'R', s.R, wgN(s.R, 2), 'N'], ['α', 'alpha', s.alpha, wgN(s.alpha, 1), isFinite(s.alpha) ? '°' : ''], ['R<sub>x</sub>', 'rx', s.rx, wgN(s.rx, 2), 'N'], ['R<sub>y</sub>', 'ry', s.ry, wgN(s.ry, 2), 'N'],
      ['R 최소(θ = 180°)', 'lo', s.lo, wgN(s.lo, 2), 'N'], ['R 최대(θ = 0°)', 'hi', s.hi, wgN(s.hi, 2), 'N']])};
}
// ── 축을 돌린 단면 2차 모멘트(고체역학 ch05 7절): Ix1 = 평균 + 절반차·cos2θ − Ixy·sin2θ, Iy1 = Ix + Iy − Ix1, Ix1y1 = 절반차·sin2θ + Ixy·cos2θ, tan2θp = −2Ixy/(Ix − Iy).
//   θp 에서 Ix1 이 최대(평균 + R, R = √(절반차² + Ixy²))이고 Ix1y1 = 0. 단위는 선언의 단위(10⁶ mm⁴)를 그대로 쓴다.
function wgInertState(p, th){
  var t2 = th * Math.PI / 90, avg = (p.Ix + p.Iy) / 2, half = (p.Ix - p.Iy) / 2, R = Math.sqrt(half * half + p.Ixy * p.Ixy);
  var ix1 = avg + half * Math.cos(t2) - p.Ixy * Math.sin(t2);
  return {ix1: ix1, iy1: p.Ix + p.Iy - ix1, ixy1: half * Math.sin(t2) + p.Ixy * Math.cos(t2), avg: avg, R: R, imax: avg + R, imin: avg - R,
    thp: ((Math.atan2(-p.Ixy, half) * 90 / Math.PI) % 180 + 180) % 180};
}
function wgInertiaRotate(p){
  var s = wgInertState(p, p.theta), g = '', i, th = p.theta * Math.PI / 180;
  // 왼쪽: 처음 축 x · y(회색)와 돌린 축 x1 · y1(구리), 주축(파랑 점선)
  var cx = 120, cy = 150, L = 92;
  function ln(a, len, cls){ return wgLine(cx - len * Math.cos(a), cy + len * Math.sin(a), cx + len * Math.cos(a), cy - len * Math.sin(a), cls); }
  var thp = s.thp * Math.PI / 180;
  if(s.R > 1e-9) g += ln(thp, L + 8, 'wg-bl wg-dash wg-thin') + ln(thp + Math.PI / 2, L + 8, 'wg-bl wg-dash wg-thin');
  g += wgArrow(cx, cy, cx + L, cy, 'wg-ax') + wgArrow(cx, cy, cx, cy - L, 'wg-ax') + wgText(cx + L + 8, cy + 28, 'x', 'wg-sub') + wgText(cx + 18, cy - L - 4, 'y', 'wg-sub', 'start');
  g += wgArrow(cx, cy, cx + L * Math.cos(th), cy - L * Math.sin(th), 'wg-hi wg-thick') + wgArrow(cx, cy, cx - L * Math.sin(th), cy - L * Math.cos(th), 'wg-hi');
  g += wgText(cx + (L + 14) * Math.cos(th), cy - (L + 14) * Math.sin(th) + 5, wgSub('x', '1'), 'wg-hit') + wgText(cx - (L + 14) * Math.sin(th), cy - (L + 14) * Math.cos(th) + 5, wgSub('y', '1'), 'wg-hit');
  if(p.theta > 8){ var ap = []; for(i = 0; i <= 16; i++){ var al = th * i / 16; ap.push([cx + 40 * Math.cos(al), cy - 40 * Math.sin(al)]); } g += wgPoly(ap, 'wg-hi wg-nofill wg-thin'); }
  g += wgS(20, 26, s.imin < -1e-9 ? '주의: I_xy² > I_x I_y (비물리적 단면)' : '파랑 점선: 주축', 'start') + wgText(cx, cy + 150, 'θ = ' + wgN(p.theta, p.theta % 1 ? 1 : 0) + '°', 'wg-hit');
  // 오른쪽: 세 곡선
  var x0 = 300, x1 = 610, yT = 56, yB = 236, lo = Math.min(s.imin, -s.R, 0), hi = Math.max(s.imax, s.R, 0);
  if(hi - lo < 1e-9){ lo = -1; hi = 1; }
  var pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  function X(d){ return x0 + d / 180 * (x1 - x0); } function Y(v){ return yB - (v - lo) / (hi - lo) * (yB - yT); }
  g += wgLine(x0, Y(0), x1, Y(0), 'wg-ax') + wgLine(x0, yT - 8, x0, yB, 'wg-ax') + wgLine(x0, yB, x1, yB, 'wg-ax');
  [0, 45, 90, 135, 180].forEach(function(d){ g += wgLine(X(d), yB, X(d), yB + 4, 'wg-ax') + wgText(X(d), yB + 18, d + '°', 'wg-sub'); });
  g += wgText((x0 + x1) / 2, yB + 36, 'θ', 'wg-sub');
  var placed = [];
  [s.imax, s.imin, 0].forEach(function(v){ var y = Y(v); if(placed.some(function(o){ return Math.abs(o - y) < 14; })) return; placed.push(y); g += wgLine(x0 - 4, y, x0, y, 'wg-ax') + wgText(x0 - 8, y + 5, wgN(v, 1), 'wg-sub', 'end'); });
  if(s.R > 1e-9) [s.thp, (s.thp + 90) % 180].forEach(function(d, j){
    g += wgLine(X(d), yT - 4, X(d), yB, 'wg-ax wg-dash') + wgText(X(d), yT - 18, wgSub('θ', 'p' + (j + 1)), 'wg-sub');
  });
  var c1 = [], c2 = [], c3 = [];
  for(i = 0; i <= 180; i++){ var q = wgInertState(p, i); c1.push([X(i), Y(q.ix1)]); c2.push([X(i), Y(q.iy1)]); c3.push([X(i), Y(q.ixy1)]); }
  g += wgPoly(c1, 'wg-ln wg-nofill wg-thick') + wgPoly(c2, 'wg-bl wg-nofill wg-thick') + wgPoly(c3, 'wg-hi wg-nofill wg-thick');
  g += wgLine(X(p.theta), yT - 4, X(p.theta), yB, 'wg-hi wg-dash') + wgDot(X(p.theta), Y(s.ix1), 5, 'wg-dot') + wgDot(X(p.theta), Y(s.iy1), 5, 'wg-dot') + wgDot(X(p.theta), Y(s.ixy1), 5.5, 'wg-dothi');
  g += wgLine(x0, 292, x0 + 24, 292, 'wg-ln wg-thick') + wgText(x0 + 30, 297, wgSub('I', 'x1'), 'wg-sub', 'start') + wgLine(x0 + 84, 292, x0 + 108, 292, 'wg-bl wg-thick') + wgText(x0 + 114, 297, wgSub('I', 'y1'), 'wg-sub', 'start') +
    wgLine(x0 + 168, 292, x0 + 192, 292, 'wg-hi wg-thick') + wgText(x0 + 198, 297, wgSub('I', 'x1y1'), 'wg-sub', 'start');
  return {svg: '<svg viewBox="0 0 640 312" role="img" aria-label="축을 돌린 각에 따라 두 관성모멘트와 관성상승모멘트가 바뀌는 세 곡선과 주축의 자리">' + g + '</svg>',
    out: wgOut([['I<sub>x1</sub>', 'ix1', s.ix1, wgN(s.ix1, 3), ''], ['I<sub>y1</sub>', 'iy1', s.iy1, wgN(s.iy1, 3), ''], ['I<sub>x1y1</sub>', 'ixy1', s.ixy1, wgN(s.ixy1, 3), ''],
      ['I<sub>max</sub>', 'imax', s.imax, wgN(s.imax, 3), ''], ['I<sub>min</sub>', 'imin', s.imin, wgN(s.imin, 3), ''], ['θ<sub>p1</sub>', 'thp', s.thp, wgN(s.thp, 1), '°'],
      ['I<sub>x1</sub> + I<sub>y1</sub>', 'sum', s.ix1 + s.iy1, wgN(s.ix1 + s.iy1, 3), '']])};
}
// ── 단순지지보의 세 가지 하중(고체역학 ch06 7절): 핀 A(x = 0) · 롤러 B(x = L). type 0 = 아래 집중하중 P(x = a), 1 = 등분포 w 가 a 부터 B 까지, 2 = 집중 모멘트 M0(시계 방향, x = a).
//   V · M 은 왼쪽에서 훑는 규칙 그대로(V = RA − 하중, M = RA·x − …). 하중점에서 right 로 오른쪽 값을 고른다.
var WG_BLT_NAMES = ['집중 하중 P', '분포 하중 w (a 부터 B 까지)', '집중 모멘트 M₀ (시계 방향)'];
function wgBltReact(p){
  if(p.type === 0){ var rb0 = p.P * p.a / p.L; return {RA: p.P - rb0, RB: rb0}; }
  if(p.type === 1){ var W = p.w * (p.L - p.a), rb1 = W * (p.a + p.L) / 2 / p.L; return {RA: W - rb1, RB: rb1}; }
  return {RA: -p.M0 / p.L, RB: p.M0 / p.L};
}
function wgBltVM(p, x, right){
  var r = wgBltReact(p), past = x > p.a || (x === p.a && right), V = r.RA, M = r.RA * x;
  if(past){
    if(p.type === 0){ V -= p.P; M -= p.P * (x - p.a); }
    else if(p.type === 1){ V -= p.w * (x - p.a); M -= p.w * (x - p.a) * (x - p.a) / 2; }
    else { M += p.M0; }
  }
  return {V: V, M: M};
}
function wgBltState(p){
  // V 는 구간마다 직선, M 은 직선 · 포물선이라 극값은 매듭(0 · a 의 양쪽 · L)과 V = 0 인 자리(분포하중이면 x = a + RA/w)에만 있다 — 표본 훑기 없이 정확히 잰다.
  var r = wgBltReact(p), mx = 0, xm = 0, vmax = 0, vl = wgBltVM(p, p.a, false), vr = wgBltVM(p, p.a, true);
  var cand = [[0, true], [p.a, false], [p.a, true], [p.L, false]];
  if(p.type === 1 && p.w > 0) cand.push([p.a + r.RA / p.w, true]);
  cand.forEach(function(c){
    var z = wgBltVM(p, c[0], c[1]);
    if(Math.abs(z.M) > mx + 1e-12){ mx = Math.abs(z.M); xm = c[0]; }
    if(Math.abs(z.V) > vmax) vmax = Math.abs(z.V);
  });
  return {RA: r.RA, RB: r.RB, dV: vr.V - vl.V, dM: vr.M - vl.M, Mmax: mx, xM: xm, Vmax: vmax, M0end: wgBltVM(p, p.L, false).M};
}
function wgBeamLoadTypes(p){
  var s = wgBltState(p), g = '', i, bx0 = 70, bx1 = 570, by = 74, k = (bx1 - bx0) / p.L;
  function X(x){ return bx0 + x * k; }
  g += wgLine(bx0, by, bx1, by, 'wg-ink wg-thick') + '<path d="M' + bx0 + ' ' + by + ' l-9 16 h18 Z" class="wg-el"/><circle cx="' + bx1 + '" cy="' + (by + 8) + '" r="7" class="wg-el"/>' + wgLine(bx1 - 11, by + 16, bx1 + 11, by + 16, 'wg-ax');
  g += wgText(bx0, by + 38, 'A', 'wg-sub') + wgText(bx1, by + 38, 'B', 'wg-sub');
  var xa = X(p.a);
  if(p.type === 0) g += wgArrow(xa, 24, xa, by - 3, 'wg-hi wg-thick') + wgText(xa + 12, 36, 'P', 'wg-hit', 'start');
  else if(p.type === 1){
    g += wgLine(xa, 40, bx1, 40, 'wg-hi');
    var nA = Math.max(2, Math.floor((bx1 - xa) / 26));
    for(i = 0; i <= nA; i++){ var xx = xa + (bx1 - xa) * i / nA; g += wgArrow(xx, 40, xx, by - 3, 'wg-hi'); }
    g += wgText(xa, 30, 'w', 'wg-hit', 'start');
  } else {
    g += '<path d="M' + (xa - 16).toFixed(1) + ' 46 A16 16 0 0 1 ' + (xa + 16).toFixed(1) + ' 46" class="wg-hi wg-nofill wg-thick"/>' + wgArrow(xa + 16, 38, xa + 16, 52, 'wg-hi') + wgText(xa, 20, wgSub('M', '0'), 'wg-hit');
  }
  g += wgLine(xa, by + 20, xa, 300, 'wg-ax wg-dash');
  // 하중 위치 a 와 무관한 고정 세로 축척 — a 를 옮길 때 |M| 최대 감소 및 집중 모멘트 도약 불변이 그대로 보인다
  var refV = p.type === 0 ? p.P : (p.type === 1 ? p.w * p.L : Math.abs(p.M0) / p.L);
  var refM = p.type === 0 ? p.P * p.L / 4 : (p.type === 1 ? p.w * p.L * p.L / 8 : Math.abs(p.M0));
  var vb = 178, mb = 272, amp = 36, vk = amp / (Math.max(refV, s.Vmax) || 1e-9), mk = amp / (Math.max(refM, s.Mmax) || 1e-9);
  function curve(fn, key){
    var pts = [], n = 80, x;
    for(i = 0; i <= n; i++){ x = p.a * i / n; pts.push([x, fn(p, x, false)[key]]); }
    for(i = 0; i <= n; i++){ x = p.a + (p.L - p.a) * i / n; pts.push([x, fn(p, x, true)[key]]); }
    return pts;
  }
  function panel(base, kk, key, cls, nm){
    var pts = curve(wgBltVM, key).map(function(q){ return [X(q[0]), base - q[1] * kk]; });
    var poly = [[bx0, base]].concat(pts).concat([[bx1, base]]);
    return wgPolygon(poly, cls) + wgLine(bx0, base, bx1, base, 'wg-ax') + wgPoly(pts, 'wg-ln wg-nofill wg-thick') + wgText(bx0 - 10, base + 5, nm, 'wg-sub', 'end');
  }
  g += panel(vb, vk, 'V', 'wg-area', 'V') + panel(mb, mk, 'M', 'wg-blarea', 'M');
  g += wgText(xa, 314, 'a = ' + wgN(p.a, 2) + ' m', 'wg-hit') + wgDragH(xa, p.type === 1 ? 40 : 46, {dx: 'a', ox: bx0, oy: 0, sx: k});
  return {svg: '<svg viewBox="0 0 640 322" role="img" aria-label="단순지지보에 집중하중, 분포하중, 집중 모멘트를 걸었을 때 전단력 선도와 굽힘모멘트 선도가 끊기는 자리">' + g + '</svg>',
    out: wgOut([['R<sub>A</sub>', 'RA', s.RA, wgN(s.RA, 2), 'kN'], ['R<sub>B</sub>', 'RB', s.RB, wgN(s.RB, 2), 'kN'], ['V 의 도약(a)', 'dV', s.dV, wgN(s.dV, 2), 'kN'], ['M 의 도약(a)', 'dM', s.dM, wgN(s.dM, 2), 'kN·m'],
      ['|M| 최대', 'Mmax', s.Mmax, wgN(s.Mmax, 2), 'kN·m'], ['그 자리 x', 'xM', s.xM, wgN(s.xM, 2), 'm'], ['하중 종류', 'type', p.type, WG_BLT_NAMES[p.type], '']])};
}
// ── 동역학 위젯 넷(2026-11-23). 순수 식은 *State 함수 — 파이썬 판과 node 로 대조한다.
// 눈금 라벨이 서로 14 px 안에 몰리면 뒤의 것을 건너뛴다(눈금 숫자 겹침 방지).
function wgTickLabels(items, x, minGap){
  var placed = [], g = '';
  items.forEach(function(it){
    if(placed.some(function(y){ return Math.abs(y - it[0]) < (minGap || 14); })) return;
    placed.push(it[0]); g += wgText(x, it[0] + 5, it[1], 'wg-sub', 'end');
  });
  return g;
}
// 아래첨자 다음에 글이 이어지면 내려간 기준선(dy)을 되돌린다 — wgSub 의 dy 는 뒤따르는 글자까지 끌고 내려간다.
function wgSubThen(base, sub, rest){ return wgSub(base, sub) + '<tspan dy="-4">' + rest + '</tspan>'; }
// ── a–t 막대(동역학 ch12 4절): 시간 T 를 4 등분한 구간마다 가속도가 일정한 막대 넷. v = v0 + 면적(a–t), s = 면적(v–t). 막대 머리를 끌면 a 가 바뀌고 v–t · s–t 가 다시 만들어진다.
//   이동거리는 v 가 0 을 가로지르는 구간을 둘로 쪼개 절댓값 면적을 더한다(변위와 다른 값).
function wgAtState(p){
  var a = [p.a1, p.a2, p.a3, p.a4], dt = p.T / 4, v = [p.v0], s = [0], i, path = 0;
  for(i = 0; i < 4; i++){
    var v0 = v[i], v1 = v0 + a[i] * dt;
    v.push(v1); s.push(s[i] + v0 * dt + a[i] * dt * dt / 2);
    if(v0 * v1 >= 0) path += Math.abs(v0 + v1) / 2 * dt;
    else { var t0 = dt * Math.abs(v0) / (Math.abs(v0) + Math.abs(v1)); path += (Math.abs(v0) * t0 + Math.abs(v1) * (dt - t0)) / 2; }
  }
  var vmax = Math.max.apply(null, v), vmin = Math.min.apply(null, v);
  return {a: a, v: v, s: s, dt: dt, vend: v[4], send: s[4], path: path, vmax: vmax, tvmax: dt * v.indexOf(vmax), vmin: vmin};
}
function wgAtBars(p){
  var st = wgAtState(p), g = '', i, x0 = 84, x1 = 600, ya = 70, sa = 4;   // ya 70: a = +10 의 손잡이 고리(반지름 9)가 제목(상자 아래 끝 약 18)에 안 닿고, a = −10 의 고리 아래 끝 119 가 v–t 제목(상자 121~)에 안 닿는 자리
  function X(t){ return x0 + t / p.T * (x1 - x0); }
  // 세로 안내선은 v–t 제목(기준선 vt − 12 = 136, 상자 121~144)을 비켜 118 에서 끊고 148 에서 다시 잇는다
  for(i = 0; i <= 4; i++) g += wgLine(X(st.dt * i), 22, X(st.dt * i), 118, 'wg-ax wg-dash wg-thin') + wgLine(X(st.dt * i), 148, X(st.dt * i), 318, 'wg-ax wg-dash wg-thin') + wgText(X(st.dt * i), 346, wgT(st.dt * i), 'wg-sub');
  g += wgText(x0 - 24, 346, 't (s)', 'wg-sub', 'end') + wgText(x0 + 8, 16, 'a – t (m/s²), 막대 머리를 끌어 보세요', 'wg-sub', 'start');
  g += wgLine(x0, ya, x1, ya, 'wg-ax') + wgTickLabels([[ya - 10 * sa, '10'], [ya, '0'], [ya + 10 * sa, '−10']], x0 - 8, 20);
  for(i = 0; i < 4; i++){
    var a = st.a[i], hh = a * sa, bx = X(st.dt * i), bw = X(st.dt * (i + 1)) - bx;
    g += '<rect x="' + bx.toFixed(1) + '" y="' + Math.min(ya, ya - hh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.abs(hh).toFixed(1) + '" class="' + (a >= 0 ? 'wg-area' : 'wg-blarea') + '"/>';
  }
  var vlo = Math.min(0, st.vmin), vhi = Math.max(0, st.vmax);
  if(vhi - vlo < 1e-9){ vlo = -1; vhi = 1; }
  var vt = 148, vb = 222;
  function Yv(v){ return vb - (v - vlo) / (vhi - vlo) * (vb - vt); }
  var vp = st.v.map(function(v, j){ return [X(st.dt * j), Yv(v)]; });
  g += wgText(x0 + 8, vt - 12, 'v – t (m/s), 넓이 = 변위', 'wg-sub', 'start') + wgLine(x0, Yv(0), x1, Yv(0), 'wg-ax');
  g += wgPolygon([[x0, Yv(0)]].concat(vp).concat([[x1, Yv(0)]]), 'wg-area', 'fill-opacity:.45') + wgPoly(vp, 'wg-ln wg-nofill wg-thick');
  vp.forEach(function(q){ g += wgDot(q[0], q[1], 3.5, 'wg-dot'); });
  g += wgTickLabels([[Yv(0), '0'], [Yv(vhi), wgT(vhi)], [Yv(vlo), wgT(vlo)]], x0 - 8, 20);
  var slo = 0, shi = 0, sv = [], k, n = 24;
  for(i = 0; i < 4; i++) for(k = (i ? 1 : 0); k <= n; k++){ var tau = st.dt * k / n; sv.push([st.dt * i + tau, st.s[i] + st.v[i] * tau + st.a[i] * tau * tau / 2]); }
  sv.forEach(function(q){ slo = Math.min(slo, q[1]); shi = Math.max(shi, q[1]); });
  if(shi - slo < 1e-9){ slo = -1; shi = 1; }
  var sT = 262, sB = 318;
  function Ys(v){ return sB - (v - slo) / (shi - slo) * (sB - sT); }
  g += wgText(x0 + 8, sT - 12, 's – t (m)', 'wg-sub', 'start') + wgLine(x0, Ys(0), x1, Ys(0), 'wg-ax') + wgPoly(sv.map(function(q){ return [X(q[0]), Ys(q[1])]; }), 'wg-hi wg-nofill wg-thick');
  g += wgTickLabels([[Ys(0), '0'], [Ys(shi), wgT(shi)], [Ys(slo), wgT(slo)]], x0 - 8, 20) + wgDot(X(p.T), Ys(st.send), 5, 'wg-dothi');
  for(i = 0; i < 4; i++) g += wgDragH(X(st.dt * (i + 0.5)), ya - st.a[i] * sa, {dy: 'a' + (i + 1), ox: 0, oy: ya, sx: 1, sy: sa});
  return {svg: '<svg viewBox="0 0 640 350" role="img" aria-label="구간마다 일정한 가속도 막대 넷을 끌면 그 면적으로 속도 그래프가, 다시 그 면적으로 위치 그래프가 만들어지는 그림">' + g + '</svg>',
    out: wgOut([['v(T)', 'vend', st.vend, wgN(st.vend, 2), 'm/s'], ['Δs = s(T)', 'send', st.send, wgN(st.send, 2), 'm'], ['이동거리', 'path', st.path, wgN(st.path, 2), 'm'],
      ['v 최댓값', 'vmax', st.vmax, wgN(st.vmax, 2), 'm/s'], ['그 시각', 'tvmax', st.tvmax, wgN(st.tvmax, 1), 's']])};
}
// ── 접선 · 법선 가속도(동역학 ch12 8절): a_t = dv/dt(부호 있음), a_n = v²/ρ(항상 곡률 중심 쪽, 음수 불가), 크기 √(a_t² + a_n²), a 가 t 축과 이루는 각 atan2(a_n, a_t).
function wgNtState(p){
  var an = p.v * p.v / p.rho, at = p.at, a = Math.hypot(at, an);
  return {an: an, at: at, a: a, beta: a > 1e-9 ? Math.atan2(an, at) * 180 / Math.PI : NaN};
}
function wgNtAccel(p){
  var s = wgNtState(p), g = '', Rd = 24 + 0.55 * p.rho, px = 175, py = 232, cy = py - Rd;
  g += wgClipBox(20, 30, 310, 202, '<circle cx="' + px + '" cy="' + cy.toFixed(1) + '" r="' + Rd.toFixed(1) + '" class="wg-gy"/>' + wgDot(px, cy, 3, 'wg-dot') + wgLine(px, py, px, cy, 'wg-ax wg-dash wg-thin'));
  g += wgLine(px - 60, py, px + 150, py, 'wg-ax wg-dash') + wgText(px + 156, py + 5, 't', 'wg-sub', 'start') + wgLine(px, py, px, 50, 'wg-ax wg-dash wg-thin') + wgText(px + 8, 56, 'n', 'wg-sub', 'start');
  g += wgS(20, 44, 'ρ = ' + wgN(p.rho, 0) + ' m (곡률 중심은 점)', 'start');
  if(p.v > 1e-9){
    var kv = Math.min(100, 8 + p.v * 1.6);
    g += wgArrow(px, py + 42, px + kv, py + 42, 'wg-ink') + wgText(px + kv + 8, py + 47, 'v', 'wg-t', 'start');
  } else {
    g += wgS(px, py + 47, 'v = 0 (정지)', 'start');
  }
  var m = Math.max(Math.abs(s.at), s.an, 1e-9), ka = 90 / m, ex = px + s.at * ka, ey = py - s.an * ka, sg = s.at >= 0 ? 1 : -1;
  if(Math.abs(s.at) * ka > 3) g += wgArrow(px, py, ex, py, 'wg-bl wg-thick') + wgText(ex + sg * 8, py + 18, wgSub('a', 't'), 'wg-t', sg > 0 ? 'start' : 'end');
  if(s.an * ka > 3) g += wgArrow(px, py, px, ey, 'wg-ink wg-thick') + wgText(px - sg * 8, ey + 4, wgSub('a', 'n'), 'wg-t', sg > 0 ? 'end' : 'start');
  if(Math.hypot(s.at, s.an) * ka > 3) g += wgArrow(px, py, ex, ey, 'wg-hi wg-thick') + wgText(ex + sg * 8, ey - 6, 'a', 'wg-hit', sg > 0 ? 'start' : 'end');
  g += wgDot(px, py, 4.5, 'wg-dot');
  var bz = 160, bk = 70 / m, bxs = [[430, s.at, wgSub('a', 't'), 'wg-blarea'], [500, s.an, wgSub('a', 'n'), 'wg-area'], [570, s.a, 'a', 'wg-area']];
  g += wgText(400, 42, '가속도 (m/s²)', 'wg-sub', 'start') + wgLine(400, bz, 610, bz, 'wg-ax');
  bxs.forEach(function(b){
    var h = b[1] * bk;
    g += '<rect x="' + (b[0] - 18) + '" y="' + Math.min(bz, bz - h).toFixed(1) + '" width="36" height="' + Math.abs(h).toFixed(1) + '" class="' + b[3] + '"/>' + wgText(b[0], 268, b[2], 'wg-t') +
      wgText(b[0], b[1] >= 0 ? bz - h - 8 : bz - h + 18, wgN(b[1], 2), 'wg-sub');
  });
  return {svg: '<svg viewBox="0 0 640 300" role="img" aria-label="속력과 속력 변화율, 곡률반지름에 따라 접선 가속도와 법선 가속도 막대가 바뀌는 그림">' + g + '</svg>',
    out: wgOut([['a<sub>t</sub>', 'at', s.at, wgN(s.at, 2), 'm/s²'], ['a<sub>n</sub>', 'an', s.an, wgN(s.an, 2), 'm/s²'], ['|a|', 'a', s.a, wgN(s.a, 2), 'm/s²'], ['t 축과의 각', 'beta', s.beta, isFinite(s.beta) ? wgN(s.beta, 1) : '—', isFinite(s.beta) ? '°' : '']])};
}
// ── 극좌표 가속도의 항별 막대(동역학 ch12 9절): a_r = d2r/dt2 - r*w^2, a_t = r*dw/dt + 2*(dr/dt)*w (w = 각속도). 낯선 두 항이 어느 입력에서 켜지는지를 본다. 점 두 개 글자는 실어 둔 웹폰트에 없어 d²r/dt² 꼴로 쓴다.
var WG_PD = {rd: 'r\u0307', rdd: wgFracHtml('d²r', 'dt²'), wd: 'θ\u0307', wdd: wgFracHtml('d²θ', 'dt²')};
function wgPolarState(p){
  var t = {ar1: p.rdd, ar2: -p.r * p.wd * p.wd, at1: p.r * p.wdd, at2: 2 * p.rd * p.wd};
  t.ar = t.ar1 + t.ar2; t.at = t.at1 + t.at2; t.vr = p.rd; t.vt = p.r * p.wd;
  return t;
}
function wgPolarGeom(p){
  var s = wgPolarState(p), ox = 50, oy = 232, ang = 40 * Math.PI / 180, rk = 56, rp = p.r * rk, m = Math.max(Math.abs(s.ar), Math.abs(s.at), 1e-9);
  return {s: s, ox: ox, oy: oy, ang: ang, qx: ox + rp * Math.cos(ang), qy: oy - rp * Math.sin(ang), ur: [Math.cos(ang), -Math.sin(ang)], ut: [-Math.sin(ang), -Math.cos(ang)], ka: 80 / m};
}
function wgPolarLabels(p){   // a_r · a_θ 이름: 처음 자리는 화살 끝 바깥 14 px, θ 이름 · 왼쪽 위 r 글자 · 아래 범례 · 앞 이름과 겹치거나 그림 밖이면 둘레로 옮긴다
  var G = wgPolarGeom(p), av = [[14, 30, 90, 50], [14, 294, 114, 318]], lim = [2, 2, 372, 316], r = {};   // 상자는 θ · r = 0.80 m · 범례의 getBBox 실측, 이름 폭 26 은 실측 23 + 여유
  var segs = [[G.ox, G.oy, G.ox + 240, G.oy], [G.ox, G.oy, G.qx, G.qy]], arc = [], j;   // 점선 축 · 반지름 선 · θ 호 · 두 화살 줄기도 글자가 피할 선
  for(j = 0; j <= 12; j++) arc.push([G.ox + 34 * Math.cos(G.ang * j / 12), G.oy - 34 * Math.sin(G.ang * j / 12)]);
  av = av.concat(wgPolyBoxes(arc, 2));
  [[G.s.ar, G.ur], [G.s.at, G.ut]].forEach(function(a){ if(Math.abs(a[0]) * G.ka > 3) segs.push([G.qx, G.qy, G.qx + a[0] * G.ka * a[1][0], G.qy + a[0] * G.ka * a[1][1]]); });
  av = av.concat(wgSegBoxes(segs, 2));
  // θ 이름: 호 오른쪽 위가 처음 자리, 화살 줄기가 지나면 축 아래 · 더 오른쪽으로 옮긴다(a_θ 화살이 θ 위를 지났다). 상자 폭 14 는 getBBox 어림
  var thC = [[G.ox + 52, G.oy - 6], [G.ox + 46, G.oy + 22], [G.ox + 74, G.oy - 6], [G.ox + 74, G.oy + 22]], ab = wgSegBoxes(segs.slice(2), 3);
  r.th = thC.filter(function(c){ var b = [c[0] - 2, c[1] - 15, c[0] + 16, c[1] + 3]; return ab.every(function(a){ return b[2] < a[0] || b[0] > a[2] || b[3] < a[1] || b[1] > a[3]; }); })[0] || thC[0];
  av = av.concat([[r.th[0] - 2, r.th[1] - 16, r.th[0] + 16, r.th[1] + 8]]);
  [['ar', G.s.ar, G.ur], ['at', G.s.at, G.ut]].forEach(function(a){
    var val = a[1], u = a[2];
    if(Math.abs(val) * G.ka <= 3){ r[a[0]] = null; return; }
    var sgn = val >= 0 ? 1 : -1, tx = G.qx + val * G.ka * u[0], ty = G.qy + val * G.ka * u[1];
    r[a[0]] = wgSpot(tx, ty, 26, wgRingCands(26, [[sgn * 14 * u[0], sgn * 14 * u[1]]]), av.concat(['ar', 'at'].map(function(k){ return r[k] ? r[k].box : [0, 0, 0, 0]; })), lim);
  });
  return r;
}
function wgPolarTerms(p){
  var G = wgPolarGeom(p), s = G.s, g = '', ox = G.ox, oy = G.oy, ang = G.ang, qx = G.qx, qy = G.qy, i, ur = G.ur, ut = G.ut, L = wgPolarLabels(p);
  g += wgLine(ox, oy, ox + 240, oy, 'wg-ax wg-dash') + wgLine(ox, oy, qx, qy, 'wg-ink wg-thick') + wgDot(ox, oy, 3.5, 'wg-dot');
  var ar = []; for(i = 0; i <= 12; i++){ var al = ang * i / 12; ar.push([ox + 34 * Math.cos(al), oy - 34 * Math.sin(al)]); }
  g += wgPoly(ar, 'wg-ax wg-nofill') + wgText(L.th[0], L.th[1], 'θ', 'wg-sub', 'start');
  var ka = G.ka, labs = [];
  function arrow(val, u, cls, name, key){
    if(Math.abs(val) * ka <= 3) return '';
    var tx = qx + val * ka * u[0], ty = qy + val * ka * u[1];
    labs.push([L[key].x, L[key].y]);
    return wgArrow(qx, qy, tx, ty, cls + ' wg-thick') + wgText(L[key].x, L[key].y, name, 'wg-t');
  }
  g += arrow(s.ar, ur, 'wg-ink', wgSub('a', 'r'), 'ar') + arrow(s.at, ut, 'wg-bl', wgSub('a', 'θ'), 'at');
  // 점 O 의 글자는 화살표 이름이 O 근처(30 px 안)로 오면 뺀다 — 점은 남는다.
  if(labs.every(function(l){ return Math.hypot(l[0] - (ox + 4), l[1] - (oy + 16)) > 30; })) g += wgText(ox + 4, oy + 20, 'O', 'wg-sub');
  g += wgDot(qx, qy, 4.5, 'wg-dot') + wgS(20, 44, 'r = ' + wgN(p.r, 2) + ' m', 'start') + wgS(20, 308, wgSubThen('a', 'r', ' 검정, ') + wgSubThen('a', 'θ', ' 파랑'), 'start');
  function labEl(x, y, name, v){
    if(Array.isArray(name)) return wgMathLine(x, y, name.concat([' = ' + wgN(v, 2)]), 'wg-sub wg-s', 'start');
    return wgText(x, y, name + ' = ' + wgN(v, 2), 'wg-sub', 'start');
  }
  var rowsR = [[[['d²r', 'dt²']], s.ar1, 'wg-blarea'], ['−r(' + WG_PD.wd + ')²', s.ar2, 'wg-blarea'], [wgSub('a', 'r'), s.ar, 'wg-area']];
  var rowsT = [[['r', ['d²θ', 'dt²']], s.at1, 'wg-blarea'], ['2' + WG_PD.rd + WG_PD.wd, s.at2, 'wg-blarea'], [wgSub('a', 'θ'), s.at, 'wg-area']];
  var big = Math.max(1e-9, Math.abs(s.ar1), Math.abs(s.ar2), Math.abs(s.ar), Math.abs(s.at1), Math.abs(s.at2), Math.abs(s.at)), bk = 100 / big, zx = 500;
  g += wgText(380, 44, wgSubThen('u', 'r', ' 방향 (m/s²)'), 'wg-sub', 'start') + wgText(380, 186, wgSubThen('u', 'θ', ' 방향 (m/s²)'), 'wg-sub', 'start');
  g += wgLine(zx, 56, zx, 304, 'wg-ax wg-dash');
  rowsR.concat(rowsT).forEach(function(t, j){
    var y = [88, 126, 162, 226, 262, 296][j], w = t[1] * bk, dyLab = Array.isArray(t[0]) ? 18 : 12;
    g += '<rect x="' + Math.min(zx, zx + w).toFixed(1) + '" y="' + (y - 8) + '" width="' + Math.abs(w).toFixed(1) + '" height="16" class="' + t[2] + '"/>' + labEl(380, y - dyLab, t[0], t[1]);
  });
  return {svg: '<svg viewBox="0 0 640 316" role="img" aria-label="극좌표 가속도의 반지름 방향과 각 방향 항을 하나씩 막대로 보이는 그림">' + g + '</svg>',
    out: wgOut([['a<sub>r</sub>', 'ar', s.ar, wgN(s.ar, 2), 'm/s²'], ['a<sub>θ</sub>', 'at', s.at, wgN(s.at, 2), 'm/s²'], ['v<sub>r</sub>', 'vr', s.vr, wgN(s.vr, 2), 'm/s'], ['v<sub>θ</sub>', 'vt', s.vt, wgN(s.vt, 2), 'm/s'],
      ['−r(' + WG_PD.wd + ')²', 'ar2', s.ar2, wgN(s.ar2, 2), 'm/s²'], ['2' + WG_PD.rd + WG_PD.wd, 'at2', s.at2, wgN(s.at2, 2), 'm/s²']])};
}
// ── 급제동하는 대차(동역학 ch17 6절): 병진이라 ΣM_G = 0. 진행 방향이 오른쪽(B 가 앞)이고 감속도 a, 마찰의 합 F = m·a 가 바닥에서 왼쪽, G 는 바닥 위 h.
//   ΣFy: N_A + N_B = mg, ΣM_G: N_B·d_B − N_A·d_A − F·h = 0 → N_B = m(g·d_A + a·h)/(d_A + d_B), N_A = m(g·d_B − a·h)/(d_A + d_B). N_A = 0 이 되는 a_tip = g·d_B/h.
//   N_A < 0 이면 뒷바퀴가 뜬다 — 식은 뒷바퀴가 바닥을 누른다는 전제라 거기서부터는 값이 무효다.
function wgBrakeState(p){
  var L = p.dA + p.dB, NB = p.m * (WG_G * p.dA + p.a * p.h) / L, NA = p.m * (WG_G * p.dB - p.a * p.h) / L;
  return {NA: NA, NB: NB, F: p.m * p.a, atip: WG_G * p.dB / p.h, W: p.m * WG_G, lift: NA < 0};
}
function wgBrakeAt(p, a){ return wgBrakeState({m: p.m, dA: p.dA, dB: p.dB, h: p.h, a: a}); }
function wgBrakeCart(p){
  var s = wgBrakeState(p), g = '', L = p.dA + p.dB, ks = Math.min(220 / (L + 0.5), 76 / p.h), fy = 190, xg = 50 + 0.25 * ks + p.dA * ks, xa = xg - p.dA * ks, xb = xg + p.dB * ks, gy = fy - p.h * ks;
  g += wgLine(20, fy, 390, fy, 'wg-ink');
  g += '<rect x="' + (xa - 0.1 * ks).toFixed(1) + '" y="' + (fy - 2 * p.h * ks).toFixed(1) + '" width="' + ((L + 0.2) * ks).toFixed(1) + '" height="' + (2 * p.h * ks - 12).toFixed(1) + '" class="wg-beam"/>';
  [xa, xb].forEach(function(x){ g += '<circle cx="' + x.toFixed(1) + '" cy="' + (fy - 7) + '" r="7" class="wg-el"/>'; });
  g += wgDot(xg, gy, 4.5, 'wg-dot') + wgText(xg + 9, gy - 8, 'G', 'wg-t', 'start') + wgText(xa, fy + 90, 'A', 'wg-sub') + wgText(xb, fy + 90, 'B', 'wg-sub');   // 바퀴 이름은 반력 화살(최대 fy + 72)보다 아래
  var m = Math.max(s.W, Math.abs(s.NA), s.NB, s.F), kn = 60 / m;
  [[xa, s.NA, wgSub('N', 'A')], [xb, s.NB, wgSub('N', 'B')]].forEach(function(q){
    if(q[1] < 0){
      g += wgS(q[0], fy + 26, q[2] + '<tspan dy="-4"> = 0 (뜸)</tspan>', 'middle');
      return;
    }
    var len = q[1] * kn;
    if(len > 3) g += wgArrow(q[0], fy + 12 + len, q[0], fy + 12, 'wg-hi wg-thick') + wgText(q[0] + 12, fy + 22 + len / 2, q[2], 'wg-hit', 'start');
  });
  var fl = Math.max(0, s.F * kn);
  if(fl > 3) g += wgArrow(xb, fy - 2, Math.max(24, xb - fl), fy - 2, 'wg-bl wg-thick') + wgText(Math.max(26, xb - fl - 6), fy - 8, 'F = ma', 'wg-sub', 'end');
  var topY = Math.max(24, fy - 2 * p.h * ks - 14);
  g += wgArrow(xa - 0.1 * ks, topY, xa - 0.1 * ks + 40, topY, 'wg-ink') + wgText(xa - 0.1 * ks + 46, topY + 5, '진행', 'wg-sub', 'start');
  g += wgLine(xa - 0.1 * ks - 14, fy, xa - 0.1 * ks - 14, gy, 'wg-ax') + wgText(xa - 0.1 * ks - 22, (fy + gy) / 2 + 5, 'h', 'wg-sub', 'end');
  var x0 = 440, x1 = 610, yb = 230, yt = 66, amax = p.amax, e = wgBrakeAt(p, amax), e0 = wgBrakeAt(p, 0), hi = Math.max(s.W, e.NB), lo = Math.min(0, e.NA);
  function X(a){ return x0 + a / amax * (x1 - x0); } function Y(n){ return yb - (n - lo) / (hi - lo) * (yb - yt); }
  if(s.atip < amax) g += '<rect x="' + X(s.atip).toFixed(1) + '" y="' + yt + '" width="' + (x1 - X(s.atip)).toFixed(1) + '" height="' + (yb - yt) + '" class="wg-band"/>';
  g += wgLine(x0, yt - 6, x0, yb, 'wg-ax') + wgLine(x0, Y(0), x1, Y(0), 'wg-ax') + wgLine(x0, Y(s.W), x1, Y(s.W), 'wg-ax wg-dash') + wgTickLabels([[Y(s.W), 'mg'], [Y(0), '0']], x0 - 6);
  g += wgLine(X(0), Y(e0.NB), X(amax), Y(e.NB), 'wg-ln wg-thick') + wgLine(X(0), Y(e0.NA), X(amax), Y(e.NA), 'wg-bl wg-thick');
  g += wgLine(X(p.a), yt - 6, X(p.a), yb, 'wg-hi wg-dash') + wgDot(X(p.a), Y(s.NB), 5, 'wg-dothi') + wgDot(X(p.a), Y(s.NA), 5, 'wg-dothi');
  g += wgText(x0, 40, '바퀴 반력 대 감속도 a', 'wg-sub', 'start') + wgText(x0, yb + 20, '0', 'wg-sub') + wgText(x1, yb + 20, wgN(amax, 0), 'wg-sub') + wgText(x1, yb + 38, 'a (m/s²)', 'wg-sub', 'end');
  // 선 이름은 두 직선 · 축 · mg 점선 · 현재 a 선을 피하는 자리를 고른다(고정 자리는 기울기에 따라 선과 겹쳤다)
  var bAv = wgSegBoxes([[X(0), Y(e0.NB), X(amax), Y(e.NB)], [X(0), Y(e0.NA), X(amax), Y(e.NA)], [x0, yt - 6, x0, yb], [x0, Y(0), x1, Y(0)], [x0, Y(s.W), x1, Y(s.W)], [X(p.a), yt - 6, X(p.a), yb]], 2), bLim = [x0, yt, x1, yb];
  var nbL = wgSpot(x0 + 24, Y(e0.NB), 22, wgRingCands(22, [[0, -16], [0, 18]]), bAv, bLim);
  var naL = wgSpot(x0 + 24, Y(e0.NA), 22, wgRingCands(22, [[0, 18], [0, -16]]), bAv.concat([nbL.box]), bLim);
  g += wgText(nbL.x, nbL.y, wgSub('N', 'B'), 'wg-sub') + wgText(naL.x, naL.y, wgSub('N', 'A'), 'wg-sub');
  if(s.atip < amax) g += wgLine(X(s.atip), Y(0) - 4, X(s.atip), Y(0) + 4, 'wg-ax') + wgText(X(s.atip), yb + 56, '뜸 ' + wgN(s.atip, 1), 'wg-sub');
  return {svg: '<svg viewBox="0 0 640 300" role="img" aria-label="급제동하는 대차의 바퀴 반력이 감속도에 따라 앞바퀴 쪽으로 쏠리다 뒷바퀴 반력이 0 이 되는 그림">' + g + '</svg>',
    out: wgOut([['N<sub>A</sub>(뒤)', 'NA', s.NA, wgN(s.NA, 1), 'N'], ['N<sub>B</sub>(앞)', 'NB', s.NB, wgN(s.NB, 1), 'N'], ['F = ma', 'F', s.F, wgN(s.F, 1), 'N'], ['뜨기 시작하는 a', 'atip', s.atip, wgN(s.atip, 2), 'm/s²'],
      ['상태', 'state', s.lift ? 1 : 0, s.lift ? '뒷바퀴 뜸(값 무효)' : '4 바퀴 접지', '']])};
}
// ── 공학수학 1 위젯 새 종류 넷(2026-11-23): 오일러 꺾은선 · 상수계수 근과 해곡선 · p-q 평면 · 합성곱 미끄러짐. *State 함수는 그림 없이 값만 내는 순수 식 — 파이썬 판과 node 로 대조한다.
// ── 오일러 꺾은선(공학수학 1 ch01 2절): y' = x + y, y(0) = 1 을 보폭 h 로 x_end 까지 걸어간다. 정확해 y = 2e^x − x − 1. 마지막 걸음은 x_end 를 넘지 않게 남은 길이만큼만 간다.
function wgEulerPts(p){
  var pts = [[0, 1]], x = 0, y = 1, n = Math.floor(p.xend / p.h + 1e-9), i, rest;
  for(i = 0; i < n; i++){ y += p.h * (x + y); x += p.h; pts.push([x, y]); }
  rest = p.xend - n * p.h;
  if(rest > 1e-9){ y += rest * (x + y); x = p.xend; pts.push([x, y]); }
  return pts;
}
function wgEulerState(p){
  var pts = wgEulerPts(p), yN = pts[pts.length - 1][1], ex = 2 * Math.exp(p.xend) - p.xend - 1;
  return {n: pts.length - 1, yN: yN, exact: ex, err: ex - yN, ratio: (ex - yN) / p.h};
}
function wgEulerSteps(p){
  var s = wgEulerState(p), pts = wgEulerPts(p), g = '', x0 = 70, x1 = 550, yB = 286, yT = 40, top = 1, i, j;
  pts.forEach(function(q){ top = Math.max(top, q[1]); });
  top = Math.max(top, s.exact) * 1.1;
  function X(x){ return x0 + x / p.xend * (x1 - x0); } function Y(y){ return yB - y / top * (yB - yT); }
  g += wgArrow(x0, yB, x1 + 24, yB, 'wg-ax') + wgArrow(x0, yB, x0, yT - 10, 'wg-ax') + wgText(x1 + 24, yB + 20, 'x', 'wg-sub', 'end') + wgText(x0 + 8, yT - 6, 'y', 'wg-sub', 'start');
  // 방향장(§6-3): 8×5 = 40개 저대비 선분(opacity 0.25, stroke-width 1.1)으로 격자 눈부심 완화
  for(i = 0; i <= 7; i++) for(j = 1; j <= 5; j++){
    var xx = p.xend * i / 7, yy = top * j / 5.5, pm = (xx + yy) * ((yB - yT) / top) * p.xend / (x1 - x0), L = Math.sqrt(1 + pm * pm), ux = 6.5 / L, uy = -6.5 * pm / L;
    g += '<line x1="' + (X(xx) - ux).toFixed(1) + '" y1="' + (Y(yy) - uy).toFixed(1) + '" x2="' + (X(xx) + ux).toFixed(1) + '" y2="' + (Y(yy) + uy).toFixed(1) + '" class="wg-ax" opacity="0.25" stroke-width="1.1"/>';
  }
  var ex = [];
  for(i = 0; i <= 160; i++){ var x = p.xend * i / 160; ex.push([X(x), Y(2 * Math.exp(x) - x - 1)]); }
  g += wgPoly(ex, 'wg-ln wg-nofill wg-thick') + wgPoly(pts.map(function(q){ return [X(q[0]), Y(q[1])]; }), 'wg-hi wg-nofill wg-thick');
  if(pts.length <= 31) pts.forEach(function(q){ g += wgDot(X(q[0]), Y(q[1]), 3.5, 'wg-dot'); });
  // 곡선 직접 라벨(정확한 해 / 오일러 꺾은선): 볼록 곡선이라 정확한 해는 좌상단, 오일러 꺾은선은 우하단 여백에 배치
  var xLabEx = p.xend * 0.56, yLabEx = 2 * Math.exp(xLabEx) - xLabEx - 1;
  g += wgText(X(xLabEx) - 18, Math.max(yT + 12, Y(yLabEx) - 14), '정확한 해', 'wg-s', 'end');
  var xLabEu = p.xend * 0.64, yLabEu = pts[pts.length - 1][1];
  for(i = 0; i < pts.length - 1; i++){
    if(pts[i][0] <= xLabEu && xLabEu <= pts[i + 1][0] + 1e-9){
      var segSpan = (pts[i + 1][0] - pts[i][0]) || 1;
      yLabEu = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * ((xLabEu - pts[i][0]) / segSpan);
      break;
    }
  }
  g += wgText(Math.min(x1 - 92, X(xLabEu) + 12), Math.min(yB - 14, Y(yLabEu) + 26), '오일러 꺾은선', 'wg-hit wg-s', 'start');
  g += wgLine(X(p.xend), Y(s.yN), X(p.xend), Y(s.exact), 'wg-hi wg-dash') + wgText(X(p.xend) + 8, (Y(s.yN) + Y(s.exact)) / 2 + 5, '오차 ' + wgN(s.err, 2), 'wg-hit', 'start');
  [0, p.xend / 2, p.xend].forEach(function(v){ g += wgLine(X(v), yB - 3, X(v), yB + 3, 'wg-ax') + wgText(X(v), yB + 20, wgT(v), 'wg-sub'); });
  g += wgTickLabels([[Y(1), '1'], [Y(s.exact), wgT(s.exact)]], x0 - 8);
  return {svg: '<svg viewBox="0 0 640 320" role="img" aria-label="보폭 h 로 걸어간 오일러 꺾은선과 정확한 해곡선, 방향장을 함께 그린 그림">' + g + '</svg>',
    out: wgOut([['h', 'h', p.h, wgN(p.h, 2), ''], ['걸음 수', 'n', s.n, wgN(s.n, 0), ''], ['오일러 y(x<sub>end</sub>)', 'yN', s.yN, wgN(s.yN, 3), ''], ['정확한 y(x<sub>end</sub>)', 'exact', s.exact, wgN(s.exact, 3), ''],
      ['오차', 'err', s.err, wgN(s.err, 3), ''], [wgFracHtml('오차', 'h'), 'ratio', s.ratio, wgN(s.ratio, 2), '']])};
}
// ── 상수계수 제차 ODE y'' + ay' + by = 0 (공학수학 1 ch02 3절): 특성근의 자리와 y(0) = 1, y'(0) = 0 의 해곡선. 케이스 갈림의 문턱 |a² − 4b| < 1e-9 는 슬라이더 눈금 0.1 의 곱이 부동소수 잔차 위에서 0 을 밟는 폭이다.
function wgConstState(p){
  var d = p.a * p.a - 4 * p.b, cs = Math.abs(d) < 1e-9 ? 1 : d > 0 ? 0 : 2, r = {disc: d, cs: cs};
  if(cs === 0){ var s = Math.sqrt(d); r.l1 = (-p.a + s) / 2; r.l2 = (-p.a - s) / 2; r.c1 = -r.l2 / (r.l1 - r.l2); r.c2 = r.l1 / (r.l1 - r.l2); }
  else if(cs === 1){ r.l1 = r.l2 = -p.a / 2; r.c1 = 1; r.c2 = -r.l1; }
  else { r.re = -p.a / 2; r.w = Math.sqrt(p.b - p.a * p.a / 4); r.B = (p.a / 2) / r.w; r.amp = Math.hypot(1, r.B); }
  return r;
}
function wgConstY(r, x){
  if(r.cs === 0) return r.c1 * Math.exp(r.l1 * x) + r.c2 * Math.exp(r.l2 * x);
  if(r.cs === 1) return (r.c1 + r.c2 * x) * Math.exp(r.l1 * x);
  return Math.exp(r.re * x) * (Math.cos(r.w * x) + r.B * Math.sin(r.w * x));
}
var WG_CONST_NAMES = ['I 서로 다른 실근', 'II 중근', 'III 복소근'];
function wgConstRoots(p){
  var r = wgConstState(p), g = '', i, cx = 140, cy = 150, k = 19, hw = 6.5 * k, hh = 4 * k;
  g += '<rect x="' + (cx - hw) + '" y="' + (cy - hh) + '" width="' + 2 * hw + '" height="' + 2 * hh + '" class="wg-ax"/>' + wgLine(cx - hw, cy, cx + hw, cy, 'wg-ax wg-dash') + wgLine(cx, cy - hh, cx, cy + hh, 'wg-ax wg-dash');
  // 눈금 숫자는 창 밖 — 축 위에 두면 근 표시(십자)와 겹쳤다
  [-4, 4].forEach(function(v){ g += wgText(cx + v * k, cy + hh + 16, wgN(v, 0), 'wg-sub'); });
  [-2, 2].forEach(function(v){ g += wgText(cx + hw + 8, cy - v * k + 4, wgN(v, 0), 'wg-sub', 'start'); });
  function cross(x, y){ var X0 = cx + x * k, Y0 = cy - y * k; return wgLine(X0 - 5, Y0 - 5, X0 + 5, Y0 + 5, 'wg-hi wg-thick') + wgLine(X0 - 5, Y0 + 5, X0 + 5, Y0 - 5, 'wg-hi wg-thick'); }
  if(r.cs === 2) g += cross(r.re, r.w) + cross(r.re, -r.w);
  else { g += cross(r.l1, 0); if(r.cs === 0) g += cross(r.l2, 0); else g += '<circle cx="' + (cx + r.l1 * k).toFixed(1) + '" cy="' + cy + '" r="9" class="wg-hi wg-nofill"/>'; }
  g += wgText(16, 62, 'λ 평면, 특성근 (Re 가로, Im 세로)', 'wg-sub', 'start');
  var bx0 = 330, bw = 280, X0r = function(x){ return bx0 + x / 6 * bw; }, n = 240, ys = [], M = 0, top;
  for(i = 0; i <= n; i++){ var xx = 6 * i / n, yy = wgConstY(r, xx); ys.push(yy); M = Math.max(M, Math.abs(yy)); }
  top = Math.min(Math.max(M, 1.2), 6) * 1.08;
  function Yr(v){ return cy - v / top * hh; }
  var body = wgLine(bx0, Yr(0), bx0 + bw, Yr(0), 'wg-ax') + wgLine(bx0, Yr(1), bx0 + bw, Yr(1), 'wg-ax wg-dash wg-thin');
  if(r.cs === 2){
    var up = [], dn = [];
    for(i = 0; i <= n; i += 4){ var xe = 6 * i / n, ev = r.amp * Math.exp(r.re * xe); up.push([X0r(xe), Yr(ev)]); dn.push([X0r(xe), Yr(-ev)]); }
    [up, dn].forEach(function(pl){ wgClipRuns(pl, cy - hh, cy + hh).forEach(function(r){ body += wgPoly(r, 'wg-ax wg-dash wg-nofill'); }); });
  }
  wgClipRuns(ys.map(function(v, j){ return [X0r(6 * j / n), Yr(v)]; }), cy - hh, cy + hh).forEach(function(r){ body += wgPoly(r, 'wg-hi wg-nofill wg-thick'); });
  g += wgClipBox(bx0, cy - hh, bw, 2 * hh, body) + '<rect x="' + bx0 + '" y="' + (cy - hh) + '" width="' + bw + '" height="' + 2 * hh + '" class="wg-ax"/>';
  [0, 2, 4, 6].forEach(function(v){ g += wgText(X0r(v), cy + hh + 16, wgN(v, 0), 'wg-sub'); });
  g += wgText(bx0 + bw + 12, cy + hh + 16, 'x', 'wg-sub', 'start') + wgText(bx0 - 8, Yr(1) + 5, '1', 'wg-sub', 'end') + wgText(bx0, 62, 'y(x): y(0) = 1, y\'(0) = 0', 'wg-sub', 'start');
  g += wgSH(cx, cy + hh + 44, WG_CONST_NAMES[r.cs] + (r.cs === 2 ? (r.re > 1e-9 ? ' — 커지는 진동' : r.re < -1e-9 ? ' — 줄어드는 진동' : ' — 일정한 진동') : ''), 'middle');
  if(M > 6) g += wgS(bx0 + bw, cy + hh + 44, '위쪽이 잘렸습니다(커지는 해)', 'end');
  var rows = [['a² − 4b', 'disc', r.disc, wgN(r.disc, 2), ''], ['케이스', 'cs', r.cs, WG_CONST_NAMES[r.cs], '']];
  if(r.cs < 2) rows.push(['λ<sub>1</sub>', 'l1', r.l1, wgN(r.l1, 3), ''], ['λ<sub>2</sub>', 'l2', r.l2, wgN(r.l2, 3), '']);
  else rows.push(['실수부 −' + wgFracHtml('a', '2'), 're', r.re, wgN(r.re, 3), ''], ['ω', 'w', r.w, wgN(r.w, 3), '']);
  return {svg: '<svg viewBox="0 0 640 280" role="img" aria-label="계수 a, b 에 따라 특성방정식의 근이 복소평면에서 움직이고 그에 맞는 해곡선이 바뀌는 그림">' + g + '</svg>', out: wgOut(rows)};
}
// ── p-q 평면(공학수학 1 ch04 5절): 눕힌 계 A = [[0, 1], [−q, p]] 의 임계점 유형과 안정성. 경계 판정의 문턱 1e-9 는 슬라이더 눈금 0.1 의 곱이 부동소수 잔차 위에서 0 을 밟는 폭이다.
var WG_PQ_NAMES = ['안장점', '선 위의 임계점(q = 0)', '중심', '나선점', '마디'], WG_PQ_STAB = ['불안정', '안정', '안정하고 끌어당김'];
function wgPqState(p){
  function z(v){ return Math.abs(v) < 1e-9; }
  var d = p.p * p.p - 4 * p.q, t, deg = false, stab;
  if(z(p.q)) t = 1; else if(p.q < 0) t = 0; else if(z(p.p)) t = 2; else if(d < -1e-9) t = 3; else { t = 4; deg = z(d); }
  stab = z(p.q) ? -1 : (p.p > 1e-9 || p.q < 0) ? 0 : (p.p < -1e-9 ? 2 : 1);
  var real = d >= -1e-9, sq = real ? Math.sqrt(Math.max(d, 0)) : 0;
  return {disc: d, t: t, deg: deg, stab: stab, real: real, l1: p.p / 2 + sq / 2, l2: p.p / 2 - sq / 2, re: p.p / 2, im: real ? 0 : Math.sqrt(-d) / 2};
}
// 상평면의 궤도: y1' = y2, y2' = −q·y1 + p·y2 를 네제곱(RK4) 보폭 0.03 으로 최대 n 걸음, 창 밖(|y| ≥ 5)으로 나가면 멈춘다.
function wgPqOrbit(p, q, x0, y0, sgn, n){
  var pts = [[x0, y0]], x = x0, y = y0, h = 0.03 * sgn, i;
  function f(a, b){ return [b, -q * a + p * b]; }
  for(i = 0; i < n; i++){
    var k1 = f(x, y), k2 = f(x + h / 2 * k1[0], y + h / 2 * k1[1]), k3 = f(x + h / 2 * k2[0], y + h / 2 * k2[1]), k4 = f(x + h * k3[0], y + h * k3[1]);
    x += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); y += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    if(!(Math.abs(x) < 5 && Math.abs(y) < 5)) break;
    pts.push([x, y]);
  }
  return pts;
}
function wgPqPlane(p){
  var s = wgPqState(p), g = '', i, ox = 160, oy = 184, sx = 26, sy = 18;
  function X(v){ return ox + v * sx; } function Y(v){ return oy - v * sy; }
  g += '<rect x="30" y="40" width="260" height="216" class="wg-ax"/>' + wgLine(30, Y(0), 290, Y(0), 'wg-ax wg-dash') + wgLine(X(0), 40, X(0), 256, 'wg-ax wg-dash');
  var pb = []; for(i = 0; i <= 100; i++){ var pv = -5 + i / 10; pb.push([X(pv), Y(pv * pv / 4)]); }
  g += wgPoly(pb, 'wg-bl wg-nofill wg-thick') + wgText(172, 232, '안장점', 'wg-sub', 'start') + wgText(95, 72, '나선점', 'wg-sub') + wgText(225, 72, '나선점', 'wg-sub') + wgText(62, 168, '마디', 'wg-sub') + wgText(258, 168, '마디', 'wg-sub') + wgText(172, 54, '중심(p = 0)', 'wg-sub', 'start');
  g += wgText(30, 18, 'p–q 평면 · 점을 끌어 보세요', 'wg-sub', 'start') + wgTickLabels([[Y(8), '8'], [Y(4), '4'], [Y(0), '0'], [Y(-4), '−4']], 19);   // 손잡이 고리(반지름 9)가 p = −5 에서 x = 21 까지 와서 눈금 숫자는 그 왼쪽 19 에서 끝낸다
  [-4, 0, 4].forEach(function(v){ g += wgText(X(v), 274, wgN(v, 0), 'wg-sub'); });
  g += wgMathLine(160, 292, ['p 가로, q 세로, 파란 포물선은 q = ', ['p²', '4'], ' (Δ = 0)'], 'wg-sub wg-s', 'middle');
  var cx = 480, cy = 148, k = 36, body = wgLine(350, cy, 610, cy, 'wg-ax wg-dash') + wgLine(cx, 40, cx, 256, 'wg-ax wg-dash');
  if(s.real) [s.l1, s.l2].forEach(function(lam, j){
    if(j === 1 && Math.abs(s.l1 - s.l2) < 1e-9) return;
    var L = Math.hypot(1, lam);
    // 창 밖 기하는 감사 자가 센다 — 창 사각형으로 미리 자른다
    wgClipRect([[cx - 300 / L, cy + 300 * lam / L], [cx + 300 / L, cy - 300 * lam / L]], 350, 40, 610, 256).forEach(function(r){ body += wgPoly(r, 'wg-hi wg-dash'); });
  });
  var starts = []; for(i = 0; i < 8; i++) starts.push([2.2, (22.5 + 45 * i) * Math.PI / 180]); for(i = 0; i < 4; i++) starts.push([1, (45 + 90 * i) * Math.PI / 180]);
  starts.forEach(function(sa){
    var x0 = sa[0] * Math.cos(sa[1]), y0 = sa[0] * Math.sin(sa[1]);
    [1, -1].forEach(function(sg){
      var o = wgPqOrbit(p.p, p.q, x0, y0, sg, 250), pl = [];
      o.forEach(function(q, j){ if(j % 2 === 0 || j === o.length - 1) pl.push([cx + q[0] * k, cy - q[1] * k]); });
      if(pl.length > 1) wgClipRect(pl, 350, 40, 610, 256).forEach(function(r){ body += wgPoly(r, 'wg-ln wg-nofill'); });
    });
    var vx = y0, vy = -p.q * x0 + p.p * y0, vn = Math.hypot(vx, vy);
    if(vn > 1e-9) body += wgArrow(cx + x0 * k, cy - y0 * k, cx + x0 * k + 12 * vx / vn, cy - y0 * k - 12 * vy / vn, 'wg-ink');
  });
  body += wgDot(cx, cy, 3.5, 'wg-dot');
  g += wgMathLine(350, 24, ['상평면 · 가로 y, 세로 ', ['dy', 'dx']], 'wg-sub wg-s', 'start') + wgClipBox(350, 40, 260, 216, body) + '<rect x="350" y="40" width="260" height="216" class="wg-ax"/>';
  g += wgDragH(X(p.p), Y(p.q), {dx: 'p', dy: 'q', ox: ox, oy: oy, sx: sx, sy: sy});
  var rows = [['p', 'p', p.p, wgN(p.p, 2), ''], ['q', 'q', p.q, wgN(p.q, 2), ''], ['Δ = p² − 4q', 'disc', s.disc, wgN(s.disc, 2), ''], ['유형', 't', s.t, WG_PQ_NAMES[s.t] + (s.deg ? '(퇴화)' : ''), ''], ['안정성', 'stab', s.stab, s.stab < 0 ? '표 밖(q = 0)' : WG_PQ_STAB[s.stab], '']];
  if(s.real) rows.push(['λ<sub>1</sub>', 'l1', s.l1, wgN(s.l1, 3), ''], ['λ<sub>2</sub>', 'l2', s.l2, wgN(s.l2, 3), '']);
  else rows.push(['실수부 ' + wgFracHtml('p', '2'), 're', s.re, wgN(s.re, 3), ''], ['허수부', 'im', s.im, wgN(s.im, 3), '']);
  return {svg: '<svg viewBox="0 0 640 309" role="img" aria-label="p-q 평면에서 점을 끌면 임계점 유형과 상평면 궤도가 함께 바뀌는 그림">' + g + '</svg>', out: wgOut(rows)};
}
// ── 합성곱 미끄러짐(공학수학 1 ch06 5절): (f * g)(t) = ∫0^t f(τ) g(t − τ) dτ. 짝 셋의 닫힌 식과 심프슨(400 구간) 수치 적분을 둘 다 낸다. 음수 판정 문턱 1e-9 는 부동소수 잔차 위의 값.
var WG_CONV_NAMES = ['sin τ * sin τ', '1 * sin τ', 'exp(−τ) * sin τ'];
function wgConvF(pair, s){ return pair === 0 ? Math.sin(s) : pair === 1 ? 1 : Math.exp(-s); }
function wgConvG(pair, s){ return Math.sin(s); }
function wgConvClosed(pair, t){ return pair === 0 ? (Math.sin(t) - t * Math.cos(t)) / 2 : pair === 1 ? 1 - Math.cos(t) : (Math.sin(t) - Math.cos(t) + Math.exp(-t)) / 2; }
function wgConvNum(pair, t){
  var n = 400, h = t / n, s = 0, i;
  if(t <= 0) return 0;
  for(i = 0; i <= n; i++) s += (i === 0 || i === n ? 1 : (i % 2 ? 4 : 2)) * wgConvF(pair, i * h) * wgConvG(pair, t - i * h);
  return s * h / 3;
}
function wgConvState(p){ var v = wgConvClosed(p.pair, p.t); return {val: v, num: wgConvNum(p.pair, p.t), neg: v < -1e-9}; }
function wgConvSlide(p){
  var s = wgConvState(p), g = '', i, x0 = 70, x1 = 610, cyT = 95, kT = 48, i0 = 205, i1 = 300, lo = 0, hi = 0;
  function X(v){ return x0 + v / 10 * (x1 - x0); } function YT(v){ return cyT - v * kT; }
  for(i = 0; i <= 200; i++){ var cv = wgConvClosed(p.pair, 10 * i / 200); lo = Math.min(lo, cv); hi = Math.max(hi, cv); }
  var pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  function YB(v){ return i1 - (v - lo) / (hi - lo) * (i1 - i0); }
  g += '<rect x="' + x0 + '" y="' + (cyT - 52) + '" width="' + (x1 - x0) + '" height="104" class="wg-ax"/>' + wgLine(x0, cyT, x1, cyT, 'wg-ax wg-dash');
  var fp = [], gp = [], pos = [[X(0), cyT]], neg = [[X(0), cyT]], n = Math.max(2, Math.round(p.t * 20)), prod = [];
  for(i = 0; i <= 200; i++) fp.push([X(10 * i / 200), YT(wgConvF(p.pair, 10 * i / 200))]);
  for(i = 0; i <= n; i++){ var tau = p.t * i / n, f = wgConvF(p.pair, tau), gg = wgConvG(p.pair, p.t - tau), pr = f * gg; gp.push([X(tau), YT(gg)]); pos.push([X(tau), YT(Math.max(pr, 0))]); neg.push([X(tau), YT(Math.min(pr, 0))]); prod.push([X(tau), YT(pr)]); }
  pos.push([X(p.t), cyT]); neg.push([X(p.t), cyT]);
  if(p.t > 1e-9) g += wgPolygon(pos, 'wg-area', 'fill-opacity:.45') + wgPolygon(neg, 'wg-blarea', 'fill-opacity:.45') + wgPoly(gp, 'wg-bl wg-nofill wg-thick');
  g += wgPoly(fp, 'wg-ln wg-nofill') + wgLine(X(p.t), cyT - 52, X(p.t), cyT + 52, 'wg-hi wg-dash wg-thin') + wgLine(X(p.t), i0, X(p.t), i1, 'wg-hi wg-dash wg-thin');
  g += wgTickLabels([[cyT - kT, '1'], [cyT, '0'], [cyT + kT, '−1']], x0 - 8) + wgText(x0, cyT - 58, 'f(τ) 검정, g(t − τ) 파랑(뒤집어 t 만큼 민 것), 곱의 넓이 = (f * g)(t)', 'wg-sub', 'start');
  [0, 5, 10].forEach(function(v){ g += wgText(X(v), cyT + 70, wgN(v, 0), 'wg-sub'); });
  g += '<rect x="' + x0 + '" y="' + i0 + '" width="' + (x1 - x0) + '" height="' + (i1 - i0) + '" class="wg-ax"/>' + wgLine(x0, YB(0), x1, YB(0), 'wg-ax wg-dash');
  var full = [], part = [];
  for(i = 0; i <= 200; i++){ var sv = 10 * i / 200; full.push([X(sv), YB(wgConvClosed(p.pair, sv))]); if(sv <= p.t + 1e-9) part.push([X(sv), YB(wgConvClosed(p.pair, sv))]); }
  g += wgPoly(full, 'wg-ax wg-nofill') + (part.length > 1 ? wgPoly(part, 'wg-hi wg-nofill wg-thick') : '') + wgDot(X(p.t), YB(s.val), 5.5, 'wg-dothi');
  g += wgTickLabels([[YB(0), '0'], [YB(hi - pad), wgT(hi - pad)], [YB(lo + pad), wgT(lo + pad)]], x0 - 8) + wgText(x0, i0 - 12, '(f * g)(s), 구리색 점이 현재 t', 'wg-sub', 'start');
  [0, 5, 10].forEach(function(v){ g += wgText(X(v), i1 + 18, wgN(v, 0), 'wg-sub'); });
  return {svg: '<svg viewBox="0 0 640 330" role="img" aria-label="g 를 뒤집어 t 만큼 밀어 f 와 곱한 넓이가 합성곱이 되는 과정을 t 에 따라 보이는 그림">' + g + '</svg>',
    out: wgOut([['t', 't', p.t, wgN(p.t, 1), ''], ['(f * g)(t)', 'val', s.val, wgN(s.val, 3), ''], ['수치 적분', 'num', s.num, wgN(s.num, 3), ''], ['부호', 'neg', s.neg ? 1 : 0, s.neg ? '음수' : '0 이상', '']])};
}
// ── 2026-11-23 위젯 둘(열역학 ch03 상변화 가열 · 응용열역학 ch08 랭킨 T-s) — 증기표 마디 WG_STEAM 을 같이 쓴다.
//   WG_STEAM 은 IAPWS-95 상태식 계산표 에서 뽑은 값(파이썬 tools/buildlib/widget_steam.py 와 같아야 하고 회귀가 표 원본과 대조한다).
//   sat = 포화압력표(P kPa 마디별 T · v · h · s), dome = 포화온도표(T °C 별 s_f · s_g), sh = 과열증기표(압력 kPa 별 [T, v, h, s] 행, 첫 행은 포화 증기).
//   못 보는 것: 마디 사이 값(아래 보간) · 압축액표 A-7 은 안 쓰고 포화액 값으로 근사한다.
var WG_STEAM = {"sat":{"P":[10.0,50.0,100.0,200.0,500.0,1000.0,2000.0,4000.0,5000.0,6000.0,8000.0,10000.0,20000.0,22064.0],"T":[45.81,81.32,99.61,120.21,151.83,179.88,212.38,250.35,263.94,275.59,295.01,311.0,365.75,373.95],"vf":[0.00101,0.00103,0.001043,0.001061,0.001093,0.001127,0.001177,0.001252,0.001286,0.001319,0.001384,0.001452,0.002038,0.003106],"vg":[14.67,3.2403,1.6941,0.88578,0.37483,0.19436,0.099587,0.049779,0.039448,0.032449,0.023525,0.018028,0.005862,0.003106],"hf":[191.81,340.54,417.51,504.71,640.09,762.51,908.47,1087.4,1154.5,1213.8,1317.1,1407.8,1826.6,2084.3],"hg":[2583.9,2645.2,2675.0,2706.3,2748.1,2777.1,2798.3,2800.8,2794.2,2784.6,2758.7,2725.5,2412.1,2084.3],"sf":[0.6492,1.0912,1.3028,1.5302,1.8604,2.1381,2.4467,2.7966,2.9207,3.0275,3.2077,3.3603,4.0146,4.407],"sg":[8.1488,7.5931,7.3589,7.127,6.8207,6.585,6.339,6.0696,5.9737,5.8902,5.745,5.6159,4.931,4.407]},"dome":{"T":[0.01,10.0,20.0,40.0,60.0,80.0,100.0,120.0,140.0,160.0,180.0,200.0,220.0,240.0,260.0,280.0,300.0,320.0,340.0,360.0,370.0,373.95],"sf":[0.0,0.1511,0.2965,0.5724,0.8313,1.0756,1.3072,1.5279,1.7392,1.9426,2.1392,2.3305,2.5176,2.7018,2.8847,3.0681,3.2548,3.4491,3.6602,3.9165,4.1119,4.407],"sg":[9.1556,8.8999,8.6661,8.2556,7.9082,7.6111,7.3542,7.1292,6.9294,6.7492,6.5841,6.4302,6.284,6.1424,6.0017,5.8579,5.7059,5.5372,5.3358,5.0537,4.8009,4.407]},"sh":{"10":[[45.81,14.67,2583.9,8.1488],[50.0,14.867,2592.0,8.1741],[100.0,17.196,2687.5,8.4489],[150.0,19.513,2783.0,8.6893],[200.0,21.826,2879.6,8.9049],[250.0,24.136,2977.5,9.1015],[300.0,26.446,3076.7,9.2827],[400.0,31.063,3280.0,9.6094],[500.0,35.68,3489.7,9.8998],[600.0,40.296,3706.3,10.1631]],"50":[[81.32,3.2403,2645.2,7.5931],[100.0,3.4187,2682.4,7.6953],[150.0,3.8897,2780.2,7.9413],[200.0,4.3562,2877.8,8.1592],[250.0,4.8206,2976.2,8.3568],[300.0,5.2841,3075.8,8.5387],[400.0,6.2094,3279.3,8.8659],[500.0,7.1338,3489.3,9.1566],[600.0,8.0577,3706.0,9.4201]],"100":[[99.61,1.6941,2675.0,7.3589],[100.0,1.6959,2675.8,7.3611],[150.0,1.9367,2776.6,7.6148],[200.0,2.1724,2875.5,7.8356],[250.0,2.4062,2974.5,8.0346],[300.0,2.6389,3074.5,8.2172],[400.0,3.1027,3278.6,8.5452],[500.0,3.5655,3488.7,8.8362],[600.0,4.0279,3705.6,9.0999]],"200":[[120.21,0.88578,2706.3,7.127],[150.0,0.95986,2769.1,7.281],[200.0,1.08049,2870.7,7.5081],[250.0,1.1989,2971.2,7.71],[300.0,1.31623,3072.1,7.8941],[400.0,1.54934,3277.0,8.2236],[500.0,1.78142,3487.7,8.5153],[600.0,2.01302,3704.8,8.7793]],"500":[[151.83,0.37483,2748.1,6.8207],[200.0,0.42503,2855.8,7.061],[250.0,0.47443,2961.0,7.2725],[300.0,0.52261,3064.6,7.4614],[350.0,0.57015,3168.1,7.6346],[400.0,0.61731,3272.4,7.7956],[500.0,0.71095,3484.5,8.0893],[600.0,0.80409,3702.5,8.3544]],"1000":[[179.88,0.19437,2777.1,6.585],[200.0,0.20602,2828.3,6.6956],[250.0,0.23275,2943.1,6.9265],[300.0,0.25799,3051.6,7.1246],[350.0,0.2825,3158.2,7.3029],[400.0,0.30661,3264.5,7.467],[500.0,0.35411,3479.1,7.7642],[600.0,0.40111,3698.6,8.0311]],"2000":[[212.38,0.09959,2798.3,6.339],[225.0,0.10381,2836.1,6.416],[250.0,0.1115,2903.3,6.5475],[300.0,0.12551,3024.2,6.7684],[350.0,0.1386,3137.7,6.9583],[400.0,0.15122,3248.4,7.1292],[500.0,0.17568,3468.3,7.4337],[600.0,0.19962,3690.7,7.7043]],"4000":[[250.35,0.04978,2800.8,6.0696],[275.0,0.05461,2887.3,6.2312],[300.0,0.05887,2961.7,6.3639],[350.0,0.06647,3093.3,6.5843],[400.0,0.07343,3214.5,6.7714],[450.0,0.08004,3331.2,6.9386],[500.0,0.08644,3446.0,7.0922],[600.0,0.09886,3674.9,7.3706]],"5000":[[263.94,0.03945,2794.2,5.9737],[275.0,0.04144,2839.5,6.0571],[300.0,0.04535,2925.7,6.2111],[350.0,0.05197,3069.3,6.4516],[400.0,0.05784,3196.7,6.6483],[450.0,0.06332,3317.2,6.821],[500.0,0.06858,3434.7,6.9781],[600.0,0.0787,3666.9,7.2605]],"6000":[[275.59,0.03245,2784.6,5.8902],[300.0,0.03619,2885.6,6.0703],[350.0,0.04225,3043.9,6.3357],[400.0,0.04742,3178.3,6.5432],[450.0,0.05217,3302.9,6.7219],[500.0,0.05667,3423.1,6.8826],[550.0,0.06102,3541.3,7.0308],[600.0,0.06527,3658.8,7.1693]],"8000":[[295.01,0.023525,2758.7,5.745],[300.0,0.024279,2786.5,5.7937],[350.0,0.029975,2988.1,6.1321],[400.0,0.034344,3139.4,6.3658],[450.0,0.038194,3273.3,6.5579],[500.0,0.041767,3399.5,6.7266],[550.0,0.045172,3521.8,6.88],[600.0,0.048463,3642.4,7.0221]],"10000":[[311.0,0.018028,2725.5,5.6159],[325.0,0.019877,2810.3,5.7596],[350.0,0.02244,2924.0,5.946],[400.0,0.026436,3097.5,6.2141],[450.0,0.029782,3242.4,6.4219],[500.0,0.032811,3375.1,6.5995],[550.0,0.035655,3502.0,6.7585],[600.0,0.038378,3625.8,6.9045]]}};
function wgInterp(xs, ys, x){   // 마디 직선 보간(xs 는 증가) — 끝 밖은 끝값
  var n = xs.length, i;
  if(x <= xs[0]) return ys[0];
  if(x >= xs[n - 1]) return ys[n - 1];
  for(i = 1; i < n; i++) if(x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[n - 1];
}
function wgShCol(P, c){ return WG_STEAM.sh[String(P)].map(function(r){ return r[c]; }); }   // c: 0 T · 1 v · 2 h · 3 s
function wgV(v){ return v >= 1 ? wgN(v, 2) : v >= 0.01 ? wgN(v, 4) : wgN(v, 6); }
function wgSat(P){ var S = WG_STEAM.sat, i = S.P.indexOf(P); return {i: i, P: P, T: S.T[i], vf: S.vf[i], vg: S.vg[i], hf: S.hf[i], hg: S.hg[i], sf: S.sf[i], sg: S.sg[i]}; }
// ── 정압 가열(열역학 ch03 3절): 20 °C 포화액 엔탈피 h0 에서 q 만큼 넣고 압력 P 에서 상태를 읽는다. 압축액은 포화액 (h_f, T_sat) 마디를 직선으로 이어 T 를 구하고 v 는 T 로 직선,
//   혼합물은 건도로, 과열증기는 과열증기표 행 사이를 h 로 보간. 경계 이름(포화액 · 포화증기)은 q 눈금 1 kJ/kg 의 절반(0.5)이내.
var WG_PH_P = [10, 50, 100, 200, 500, 1000, 2000, 5000, 10000], WG_PH_H0 = 83.915, WG_PH_V0 = 0.001002, WG_PH_EPS = 0.5;
var WG_PH_NAMES = ['압축액', '포화액', '포화 혼합물', '포화증기', '과열증기'];
function wgPhaseState(p){
  var S = WG_STEAM.sat, P = WG_PH_P[Math.round(p.ip)], s = wgSat(P), h = WG_PH_H0 + p.q, r = {P: P, h: h, hf: s.hf, hg: s.hg, Ts: s.T, qf: s.hf - WG_PH_H0, qg: s.hg - WG_PH_H0, x: NaN}, e = WG_PH_EPS, rows;
  if(h < s.hf - e){
    r.reg = 0; r.T = wgInterp([WG_PH_H0].concat(S.hf), [20].concat(S.T), h); r.v = WG_PH_V0 + (s.vf - WG_PH_V0) * (r.T - 20) / (s.T - 20); r.vl = r.v;
  } else if(h <= s.hf + e){ r.reg = 1; r.T = s.T; r.v = s.vf; r.x = 0; r.vl = s.vf; }
  else if(h < s.hg - e){ r.reg = 2; r.x = (h - s.hf) / (s.hg - s.hf); r.T = s.T; r.v = s.vf + r.x * (s.vg - s.vf); r.vl = (1 - r.x) * s.vf; }
  else if(h <= s.hg + e){ r.reg = 3; r.T = s.T; r.v = s.vg; r.x = 1; r.vl = 0; }
  else { r.reg = 4; r.T = wgInterp(wgShCol(P, 2), wgShCol(P, 0), h); r.v = wgInterp(wgShCol(P, 2), wgShCol(P, 1), h); r.vl = 0; }
  r.name = WG_PH_NAMES[r.reg];
  return r;
}
function wgPhaseHeating(p){
  var s = wgPhaseState(p), S = WG_STEAM.sat, P = s.P, sh = wgSat(P), g = '', i;
  var ax0 = 185, ax1 = 375, bx0 = 455, bx1 = 625, ay0 = 34, ay1 = 222;
  function XL(v){ return Math.log(v) / Math.LN10; }
  function XT(v){ return ax0 + (XL(v) + 3) / 4.5 * (ax1 - ax0); } function YT(T){ return ay1 - T / 450 * (ay1 - ay0); }
  function XP(v){ return bx0 + (XL(v) + 3) / 4.5 * (bx1 - bx0); } function YP(Pr){ return ay1 - (XL(Pr) - 0.7) / 3.8 * (ay1 - ay0); }
  // 피스톤 · 실린더 — 부피는 로그 눈금(1000 배 범위)이라 피스톤 높이도 log v
  var f = Math.max(0, Math.min(1, (XL(s.v) + 3) / 4.5)), yb = 200, yp = yb - 8 - f * 148, hl = s.vl > 0 ? Math.max(4, (yb - yp) * s.vl / s.v) : 0;
  if(hl > yb - yp) hl = yb - yp;
  g += '<rect x="31" y="' + yp.toFixed(1) + '" width="78" height="' + (yb - yp - hl).toFixed(1) + '" class="wg-area" style="stroke:none"/>';
  if(hl > 0) g += '<rect x="31" y="' + (yb - hl).toFixed(1) + '" width="78" height="' + hl.toFixed(1) + '" class="wg-blarea" style="stroke:none"/>';
  g += wgPoly([[30, 40], [30, yb], [110, yb], [110, 40]], 'wg-ink wg-nofill') + '<rect x="30" y="' + (yp - 8).toFixed(1) + '" width="80" height="8" class="wg-el"/>' + wgLine(70, yp - 8, 70, 26, 'wg-ln');
  g += wgText(70, 17, 'P = ' + wgN(s.P, 0) + ' kPa', 'wg-hit');
  if(p.q > 0){ [50, 70, 90].forEach(function(x){ g += wgArrow(x, 226, x, 208, 'wg-hi'); }); }
  g += wgText(70, 246, '가열 q', 'wg-sub');
  g += wgText(70, 268, s.name, 'wg-hit') + (isFinite(s.x) ? wgText(70, 288, 'x = ' + wgN(s.x, 2), 'wg-hit') : '');
  // T-v · P-v 두 그림 — 돔은 포화표의 (v_f, v_g) 마디, 점선은 이 압력의 전체 가열선, 굵은 선은 지금까지 간 길
  [[ax0, ax1, XT, YT, 'T (°C)', 0], [bx0, bx1, XP, YP, 'P (kPa)', 1]].forEach(function(a){
    var X = a[2], Y = a[3], dome = [], k;
    for(k = 0; k < S.P.length; k++) dome.push([X(S.vf[k]), Y(a[5] ? S.P[k] : S.T[k])]);
    for(k = S.P.length - 1; k >= 0; k--) dome.push([X(S.vg[k]), Y(a[5] ? S.P[k] : S.T[k])]);
    g += wgPolygon(dome, 'wg-band wg-ax') + '<rect x="' + a[0] + '" y="' + ay0 + '" width="' + (a[1] - a[0]) + '" height="' + (ay1 - ay0) + '" class="wg-ax"/>';
    var full = [[WG_PH_V0, a[5] ? P : 20, WG_PH_H0], [sh.vf, a[5] ? P : sh.T, sh.hf], [sh.vg, a[5] ? P : sh.T, sh.hg]];
    wgShCol(P, 2).forEach(function(hh, j){ if(j > 0 && wgShCol(P, 0)[j] <= 450) full.push([wgShCol(P, 1)[j], a[5] ? P : wgShCol(P, 0)[j], hh]); });
    g += wgPoly(full.map(function(q){ return [X(q[0]), Y(q[1])]; }), 'wg-ax wg-dash');
    var done = full.filter(function(q){ return q[2] < s.h; }).map(function(q){ return [X(q[0]), Y(q[1])]; });
    done.push([X(s.v), Y(a[5] ? P : s.T)]);
    g += wgPoly(done, 'wg-hi wg-nofill wg-thick') + wgDot(X(s.v), Y(a[5] ? P : s.T), 5, 'wg-dothi');
    g += wgText(a[0], 26, a[4], 'wg-sub', 'start') + wgText((a[0] + a[1]) / 2, ay1 + 41, 'v (m³/kg, 로그)', 'wg-sub');
    [-3, -1, 1].forEach(function(e){ g += wgLine(X(Math.pow(10, e)), ay1, X(Math.pow(10, e)), ay1 + 4, 'wg-ax') + wgText(X(Math.pow(10, e)) + (e === -3 ? 4 : 0), ay1 + 19, wgT(Math.pow(10, e)), 'wg-sub', e === -3 ? 'start' : 'middle'); });
  });
  g += wgTickLabels([[YT(0), '0'], [YT(200), '200'], [YT(400), '400']], ax0 - 10) + wgTickLabels([[YP(10), '10'], [YP(100), '100'], [YP(1000), '1000'], [YP(10000), '10000']], bx0 - 10);
  // 가열량 막대 — 압축액(현열) · 혼합물(잠열) · 과열증기
  var qx0 = 185, qx1 = 612, qy = 292, qh = 14;
  function XQ(q){ return qx0 + Math.max(0, Math.min(3000, q)) / 3000 * (qx1 - qx0); }
  g += wgText(qx0, 285, '가열량 q (kJ/kg)', 'wg-sub', 'start');
  [[0, s.qf, 'wg-blarea'], [s.qf, s.qg, 'wg-area'], [s.qg, 3000, 'wg-band']].forEach(function(z){
    g += '<rect x="' + XQ(z[0]).toFixed(1) + '" y="' + qy + '" width="' + (XQ(z[1]) - XQ(z[0])).toFixed(1) + '" height="' + qh + '" class="' + z[2] + '"/>';
  });
  g += wgLine(XQ(p.q), qy - 5, XQ(p.q), qy + qh + 5, 'wg-hi wg-thick');
  [0, 1000, 2000, 3000].forEach(function(q){ g += wgLine(XQ(q), qy + qh, XQ(q), qy + qh + 4, 'wg-ax') + wgText(XQ(q), qy + qh + 20, wgN(q, 0), 'wg-sub'); });
  [[185, '압축액', 'wg-blarea'], [275, '포화 혼합물(잠열)', 'wg-area'], [455, '과열증기', 'wg-band']].forEach(function(l){
    g += '<rect x="' + l[0] + '" y="338" width="12" height="12" class="' + l[2] + '"/>' + wgText(l[0] + 18, 349, l[1], 'wg-sub', 'start');
  });
  return {svg: '<svg viewBox="0 0 640 358" role="img" aria-label="압력을 정해 두고 열을 넣을 때 피스톤 실린더의 물 상태와 T-v · P-v 선도의 상태점이 함께 움직이는 그림">' + g + '</svg>',
    out: wgOut([['P', 'P', s.P, wgN(s.P, 0), 'kPa'], ['T', 'T', s.T, wgN(s.T, 1), '°C'], ['v', 'v', s.v, wgV(s.v), 'm³/kg'], ['건도 x', 'x', s.x, isFinite(s.x) ? wgN(s.x, 3) : '—', ''],
      ['상태', 'reg', s.reg, s.name, ''], ['h', 'h', s.h, wgN(s.h, 1), 'kJ/kg'], ['q<sub>f</sub>', 'qf', s.qf, wgN(s.qf, 1), 'kJ/kg'], ['q<sub>g</sub>', 'qg', s.qg, wgN(s.qg, 1), 'kJ/kg']])};
}
// ── 이상 랭킨 사이클(응용열역학 ch08 3절): 터빈 입구 1(P_b, T1 — T1 이 포화 온도 이하면 포화증기) → 등엔트로피 팽창 2(P_c) → 포화액 3 → 펌프 4(h4 = h3 + v_f(P_b − P_c), s4 ≈ s3 · T4 ≈ T3).
//   η = (w_t − w_p) / q_in, 평균 흡열 온도 (h1 − h4) / (s1 − s4). 출구가 습하면 η = 1 − T_out / T̄_in 이 그대로 선다. 건도 하한 0.90 은 본문 기준.
var WG_RK_PB = [1000, 2000, 4000, 6000, 8000, 10000], WG_RK_PC = [10, 50, 100, 200], WG_RK_XMIN = 0.90;
function wgRankState(p){
  var b = wgSat(WG_RK_PB[Math.round(p.ib)]), c = wgSat(WG_RK_PC[Math.round(p.ic)]), T1 = Math.max(p.T1, b.T), r = {Pb: b.P, Pc: c.P, Tsb: b.T, Tsc: c.T, T1: T1}, h1, s1, h2, s2, x2 = NaN, T2, h4;
  if(T1 <= b.T){ h1 = b.hg; s1 = b.sg; r.sat1 = true; }
  else { h1 = wgInterp(wgShCol(b.P, 0), wgShCol(b.P, 2), T1); s1 = wgInterp(wgShCol(b.P, 0), wgShCol(b.P, 3), T1); r.sat1 = false; }
  s2 = s1;
  if(s1 <= c.sg){ x2 = (s1 - c.sf) / (c.sg - c.sf); h2 = c.hf + x2 * (c.hg - c.hf); T2 = c.T; }
  else { T2 = wgInterp(wgShCol(c.P, 3), wgShCol(c.P, 0), s1); h2 = wgInterp(wgShCol(c.P, 3), wgShCol(c.P, 2), s1); }
  h4 = c.hf + c.vf * (b.P - c.P);
  r.h1 = h1; r.s1 = s1; r.h2 = h2; r.x2 = x2; r.T2 = T2; r.h3 = c.hf; r.s3 = c.sf; r.h4 = h4;
  r.wt = h1 - h2; r.wp = h4 - c.hf; r.qin = h1 - h4; r.wnet = r.wt - r.wp; r.eta = r.wnet / r.qin; r.bwr = r.wp / r.wt;
  r.Tbar = r.qin / (s1 - c.sf);
  r.xok = isFinite(x2) ? x2 >= WG_RK_XMIN : true;
  return r;
}
function wgRankPath(p, s){   // 닫힌 사이클 꼭짓점: 4 → (포화액선) → 증발 → 과열 → 1 → 2 → (응축) → 3
  var b = wgSat(s.Pb), c = wgSat(s.Pc), D = WG_STEAM.dome, pts = [[c.sf, c.T]], k;
  for(k = 0; k < D.T.length; k++) if(D.T[k] > c.T && D.T[k] < b.T) pts.push([D.sf[k], D.T[k]]);
  pts.push([b.sf, b.T], [b.sg, b.T]);
  wgShCol(b.P, 0).forEach(function(T, j){ if(j > 0 && T < s.T1) pts.push([wgShCol(b.P, 3)[j], T]); });
  if(s.T1 > b.T) pts.push([s.s1, s.T1]);
  pts.push([s.s1, s.T2]);
  if(!isFinite(s.x2)){ var ss = wgShCol(c.P, 3), tt = wgShCol(c.P, 0); for(k = ss.length - 1; k >= 0; k--) if(ss[k] < s.s1) pts.push([ss[k], tt[k]]); }
  pts.push([c.sf, c.T]);
  return pts;
}
function wgRankLabels(s, X, Y, avoid, lim){   // 상태 번호 1 · 2 · 3,4 의 자리 — 점 둘레 후보 가운데 눈금 · 앞 번호와 안 겹치는 첫 자리
  var spots = [[s.s1, s.T1, '1', 14], [s.s1, s.T2, '2', 14], [s.s3, s.Tsc, '3, 4', 30]], out = [], boxes = avoid.slice();
  spots.forEach(function(q){
    var w = q[3], sp = wgSpot(X(q[0]), Y(q[1]), w, wgRingCands(w, [[w / 2 + 10, 0], [-(w / 2 + 10), 0]]), boxes, lim);
    boxes.push(sp.box); out.push({x: sp.x, y: sp.y, t: q[2], hits: sp.hits, box: sp.box});
  });
  return out;
}
function wgRankineTs(p){
  var s = wgRankState(p), D = WG_STEAM.dome, g = '', x0 = 70, x1 = 590, y0 = 34, y1 = 300, k;
  function X(sv){ return x0 + sv / 9 * (x1 - x0); } function Y(T){ return y1 - T / 650 * (y1 - y0); }
  var dome = []; for(k = 0; k < D.T.length; k++) dome.push([X(D.sf[k]), Y(D.T[k])]); for(k = D.T.length - 1; k >= 0; k--) dome.push([Math.min(x1, X(D.sg[k])), Y(D.T[k])]);
  g += wgPolygon(dome, 'wg-band wg-ax') + '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  var path = wgRankPath(p, s).map(function(q){ return [X(q[0]), Y(q[1])]; });
  g += wgPolygon(path, 'wg-area') + wgPoly(path.concat([path[0]]), 'wg-hi wg-nofill wg-thick');
  g += wgLine(X(s.s3), Y(s.Tbar - 273.15), X(s.s1), Y(s.Tbar - 273.15), 'wg-bl wg-dash') + wgLine(X(s.s3), Y(s.Tsc), X(s.s1), Y(s.Tsc), 'wg-bl wg-dash');
  var ticks = [], tb = [];
  [0, 2, 4, 6, 8].forEach(function(v){ g += wgLine(X(v), y1, X(v), y1 + 4, 'wg-ax') + wgText(X(v), y1 + 20, wgN(v, 0), 'wg-sub'); tb.push(wgBox(X(v), y1 + 15, 18)); });
  [0, 200, 400, 600].forEach(function(T){ ticks.push([Y(T), wgN(T, 0)]); tb.push(wgBox(x0 - 6 - (T ? 15 : 7), Y(T), T ? 30 : 14)); });
  g += wgTickLabels(ticks, x0 - 6);
  g += wgText(x0, 22, 'T (°C)', 'wg-sub', 'start') + wgText(x1, y1 + 42, 's (kJ/(kg·K))', 'wg-sub', 'end');
  g += wgS(x0 + 10, y0 + 18, '파랑 점선 = 평균 흡열 온도 · 응축 온도 / 칠한 넓이 = 정미 일', 'start');
  tb.push([x0 + 4, y0 + 4, x0 + 400, y0 + 26]);
  tb = tb.concat(wgPolyBoxes(path, 2, true), wgSegBoxes([[X(s.s3), Y(s.Tbar - 273.15), X(s.s1), Y(s.Tbar - 273.15)], [X(s.s3), Y(s.Tsc), X(s.s1), Y(s.Tsc)]], 2));
  var L = wgRankLabels(s, X, Y, tb, [x0 + 2, y0 + 2, x1 - 2, y1 - 2]);
  L.forEach(function(l){ g += wgText(l.x, l.y, l.t, 'wg-hit'); });
  [[s.s1, s.T1], [s.s1, s.T2], [s.s3, s.Tsc]].forEach(function(q){ g += wgDot(X(q[0]), Y(q[1]), 4.5, 'wg-dothi'); });
  return {svg: '<svg viewBox="0 0 640 350" role="img" aria-label="보일러 압력 · 응축기 압력 · 터빈 입구 온도에 따라 이상 랭킨 사이클의 T-s 선도와 효율이 바뀌는 그림">' + g + '</svg>',
    out: wgOut([['η', 'eta', s.eta, wgN(s.eta * 100, 1), '%'], ['w<sub>net</sub>', 'wnet', s.wnet, wgN(s.wnet, 1), 'kJ/kg'], ['q<sub>in</sub>', 'qin', s.qin, wgN(s.qin, 1), 'kJ/kg'],
      ['평균 흡열 온도', 'Tbar', s.Tbar, wgN(s.Tbar, 1), 'K'], ['x<sub>2</sub>', 'x2', s.x2, isFinite(s.x2) ? wgN(s.x2, 3) : '과열(건도 없음)', ''], ['터빈 출구 건도 0.90 기준', 'xok', s.xok ? 1 : 0, s.xok ? '지킴' : '못 지킴', ''],
      ['T<sub>1</sub>', 'T1', s.T1, wgN(s.T1, 0), '°C'], ['T<sub>2</sub>', 'T2', s.T2, wgN(s.T2, 1), '°C'], ['역일비', 'bwr', s.bwr, wgN(s.bwr, 4), '']])};
}
// ── 폴리트로픽 경계일(열역학 ch04 1절): P V^n = 상수로 처음 상태 (V1, P1) 에서 V2 까지. W_b = (P2 V2 − P1 V1) / (1 − n), n = 1 이면 P1 V1 ln(V2/V1). kPa·m³ = kJ.
//   처음 상태는 그림 눈금이 깨지지 않게 V1 = 0.1 m³ · P1 = 500 kPa 로 고정(고른 값).
var WG_PW = {V1: 0.1, P1: 500, Vmax: 0.5, Vmin: 0.02};
function wgNice(v){ var e = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)), m = v / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; }
function wgPolyWorkState(p){
  var V1 = WG_PW.V1, P1 = WG_PW.P1, V2 = p.V2, P2 = P1 * Math.pow(V1 / V2, p.n), iso = Math.abs(p.n - 1) < 1e-6;
  return {P1: P1, P2: P2, W: iso ? P1 * V1 * Math.log(V2 / V1) : (P2 * V2 - P1 * V1) / (1 - p.n), Wiso: P1 * V1 * Math.log(V2 / V1), P2iso: P1 * V1 / V2, iso: iso};
}
function wgPolyWork(p){
  var s = wgPolyWorkState(p), g = '', x0 = 70, x1 = 600, y0 = 40, y1 = 270, V1 = WG_PW.V1, V2 = p.V2, ymax = wgNice(1.08 * Math.max(s.P1, s.P2, s.P2iso)), i;
  function X(V){ return x0 + V / WG_PW.Vmax * (x1 - x0); } function Y(P){ return y1 - P / ymax * (y1 - y0); }
  function cv(n, a, b){ var o = [], V, N = 80; for(i = 0; i <= N; i++){ V = a + (b - a) * i / N; o.push([X(V), Y(WG_PW.P1 * Math.pow(V1 / V, n))]); } return o; }
  g += wgLine(x0, y1, x1, y1, 'wg-ax') + wgLine(x0, y1, x0, y0 - 6, 'wg-ax');
  // 곡선은 창 높이로 미리 자른다(중첩 svg 로 가려도 감사 자는 가려진 기하까지 센다)
  function pwRuns(pts, cls){ var o = ''; wgClipRuns(pts, y0 - 6, y1).forEach(function(r){ o += wgPoly(r, cls); }); return o; }
  g += wgClipBox(x0, y0 - 6, x1 - x0, y1 - y0 + 6, pwRuns(cv(p.n, WG_PW.Vmin, WG_PW.Vmax), 'wg-ax wg-nofill') + (s.iso ? '' : pwRuns(cv(1, WG_PW.Vmin, WG_PW.Vmax), 'wg-ax wg-dash wg-nofill')));
  var path = cv(p.n, V1, V2);
  g += wgPolygon([[X(V1), Y(0)]].concat(path, [[X(V2), Y(0)]]), V2 >= V1 ? 'wg-area' : 'wg-blarea') + wgPoly(path, 'wg-hi wg-nofill wg-thick');
  g += wgLine(X(V1), Y(s.P1), X(V1), y1, 'wg-ax wg-dash') + wgLine(X(V2), Y(s.P2), X(V2), y1, 'wg-ax wg-dash') + wgDot(X(V1), Y(s.P1), 5, 'wg-dothi') + wgDot(X(V2), Y(s.P2), 5, 'wg-dothi');
  var tb = [], yt = [];
  [0, 0.1, 0.2, 0.3, 0.4, 0.5].forEach(function(v){ g += wgLine(X(v), y1, X(v), y1 + 4, 'wg-ax') + wgText(X(v), y1 + 20, wgT(v), 'wg-sub'); tb.push(wgBox(X(v), y1 + 15, 11 + 7 * wgT(v).length)); });
  [0, ymax / 2, ymax].forEach(function(P){ yt.push([Y(P), wgT(P)]); tb.push(wgBox(x0 - 6 - 22, Y(P), 44)); });
  g += wgTickLabels(yt, x0 - 6) + wgText(x0, 26, 'P (kPa)', 'wg-sub', 'start') + wgText(x1, y1 + 40, 'V (m³)', 'wg-sub', 'end');
  g += wgS(x1, 26, s.iso ? '굵은 선 = 이 과정(등온)' : '굵은 선 = 이 과정, 점선 = 등온', 'end');
  tb.push([x1 - 200, 12, x1 + 2, 34]);
  tb = tb.concat(wgPolyBoxes(cv(p.n, WG_PW.Vmin, WG_PW.Vmax), 2), s.iso ? [] : wgPolyBoxes(cv(1, WG_PW.Vmin, WG_PW.Vmax), 2), wgSegBoxes([[X(V1), Y(s.P1), X(V1), y1], [X(V2), Y(s.P2), X(V2), y1]], 2));
  var lim = [x0 + 2, y0 - 8, x1 - 2, y1 - 2], b1 = wgSpot(X(V1), Y(s.P1), 14, wgRingCands(14, [[-16, -10], [16, -10]]), tb, lim), b2 = wgSpot(X(V2), Y(s.P2), 14, wgRingCands(14, [[16, -10], [-16, -10]]), tb.concat([b1.box]), lim);
  g += wgText(b1.x, b1.y, '1', 'wg-hit') + wgText(b2.x, b2.y, '2', 'wg-hit');
  return {svg: '<svg viewBox="0 0 640 316" role="img" aria-label="폴리트로픽 지수와 나중 부피를 바꾸며 P-V 곡선 아래 넓이인 경계일이 변하는 그림">' + g + '</svg>',
    out: wgOut([['n', 'n', p.n, wgN(p.n, 2), ''], ['P<sub>2</sub>', 'P2', s.P2, wgN(s.P2, 1), 'kPa'], ['W<sub>b</sub>', 'W', s.W, wgN(s.W, 2), 'kJ'], ['등온일', 'Wiso', s.Wiso, wgN(s.Wiso, 2), 'kJ']])};
}
// ── 두 단 압축 중간압력(열역학 ch08 2절): w_total = (k R T1 / (k − 1)) [ (Px/P1)^((k−1)/k) + (P2/Px)^((k−1)/k) − 2 ], 최소는 Px = √(P1 P2). 본문 예제 P1 = 100 kPa, P2 = 900 kPa, 공기 k = 1.4, R = 0.287, T1 = 300 K.
var WG_TS = {P1: 100, P2: 900, k: 1.4, R: 0.287, T1: 300};
function wgTwoStageState(p){
  var T = WG_TS, c = T.k * T.R * T.T1 / (T.k - 1), e = (T.k - 1) / T.k, w1 = c * (Math.pow(p.Px / T.P1, e) - 1), w2 = c * (Math.pow(T.P2 / p.Px, e) - 1), ws = c * (Math.pow(T.P2 / T.P1, e) - 1), Ps = Math.sqrt(T.P1 * T.P2);
  return {w1: w1, w2: w2, w: w1 + w2, ws: ws, Ps: Ps, wo: c * (Math.pow(Ps / T.P1, e) + Math.pow(T.P2 / Ps, e) - 2), save: 1 - (w1 + w2) / ws, r1: p.Px / T.P1, r2: T.P2 / p.Px};
}
function wgTwoStage(p){
  var s = wgTwoStageState(p), T = WG_TS, g = '', x0 = 70, x1 = 400, y0 = 40, y1 = 270, wlo = 210, whi = 270, i;
  function X(P){ return x0 + (P - T.P1) / (T.P2 - T.P1) * (x1 - x0); } function Y(w){ return y1 - (w - wlo) / (whi - wlo) * (y1 - y0); }
  var cv = []; for(i = 0; i <= 160; i++){ var P = T.P1 + (T.P2 - T.P1) * i / 160; cv.push([X(P), Y(wgTwoStageState({Px: P}).w)]); }
  g += wgLine(x0, y1, x1, y1, 'wg-ax') + wgLine(x0, y1, x0, y0 - 6, 'wg-ax') + wgLine(x0, Y(s.ws), x1, Y(s.ws), 'wg-ax wg-dash') + wgLine(X(s.Ps), Y(s.wo), X(s.Ps), y1, 'wg-bl wg-dash');
  g += wgPoly(cv, 'wg-ln wg-nofill wg-thick') + wgLine(X(p.Px), Y(s.w), X(p.Px), y1, 'wg-hi wg-dash') + wgDot(X(p.Px), Y(s.w), 5, 'wg-dothi') + wgDot(X(s.Ps), Y(s.wo), 4, 'wg-dot');
  [100, 300, 500, 700, 900].forEach(function(v){ g += wgLine(X(v), y1, X(v), y1 + 4, 'wg-ax') + wgText(X(v), y1 + 20, wgN(v, 0), 'wg-sub'); });
  g += wgTickLabels([[Y(220), '220'], [Y(240), '240'], [Y(260), '260']], x0 - 6) + wgText(x0, 26, 'w (kJ/kg), 세로축 210 ~ 270', 'wg-sub', 'start') + wgText(x1, y1 + 40, wgSubThen('P', 'x', ' (kPa)'), 'wg-sub', 'end');
  g += wgS(x0, y1 + 62, '위 점선 = 한 단 압축(중간냉각 없음), 파랑 점선 = 최솟값', 'start');
  var bx = 450, bw = 130, k;
  [['1단 압축일', s.w1, 80], ['2단 압축일', s.w2, 140]].forEach(function(r){
    g += wgS(bx, r[2] - 6, r[0], 'start') + '<rect x="' + bx + '" y="' + r[2] + '" width="' + (r[1] / s.ws * bw).toFixed(1) + '" height="22" class="' + (r[2] === 80 ? 'wg-blarea' : 'wg-area') + '"/>' + wgS(bx + r[1] / s.ws * bw + 6, r[2] + 16, wgN(r[1], 1), 'start');
  });
  g += wgText(bx, 214, '합 ' + wgN(s.w, 1) + ' kJ/kg', 'wg-hit', 'start') + wgS(bx, 240, '한 단 대비 ' + wgN(-s.save * 100, 1) + ' %', 'start');
  return {svg: '<svg viewBox="0 0 640 346" role="img" aria-label="두 단 압축의 중간 압력을 바꾸며 총 압축일 곡선과 단별 일 막대가 변하는 그림">' + g + '</svg>',
    out: wgOut([['P<sub>x</sub>', 'Px', p.Px, wgN(p.Px, 0), 'kPa'], ['1단 압력비', 'r1', s.r1, wgN(s.r1, 2), ''], ['2단 압력비', 'r2', s.r2, wgN(s.r2, 2), ''], ['w<sub>total</sub>', 'w', s.w, wgN(s.w, 2), 'kJ/kg'],
      ['최솟값', 'wo', s.wo, wgN(s.wo, 2), 'kJ/kg'], ['한 단 압축', 'ws', s.ws, wgN(s.ws, 2), 'kJ/kg']])};
}
// ── 밀러지수(기계재료 ch03 11절): 단위정육면체 [0,1]³ 안에서 면 hx + ky + lz = m 의 단면. m 은 m = 1 이 정육면체 안쪽을 지나면 1, 아니면 (최솟값 + 최댓값) / 2 를 반올림한 정수(그 면이 정육면체를 지나게).
//   입방정계라 면 간격 d = a / √(h² + k² + l²), 면의 법선은 방향 [h k l]. 못 보는 것: 면 하나만 그린다(같은 지수의 평행면 족은 m 을 바꿔 얻는다).
function wgMillerState(p){
  var h = Math.round(p.h), k = Math.round(p.k), l = Math.round(p.l), n = Math.sqrt(h * h + k * k + l * l), i;
  if(n === 0) return {ok: false};
  function f(c){ return h * c[0] + k * c[1] + l * c[2]; }
  var C = [], mn = Infinity, mx = -Infinity;
  for(i = 0; i < 8; i++){ C.push([i & 1, (i >> 1) & 1, (i >> 2) & 1]); mn = Math.min(mn, f(C[i])); mx = Math.max(mx, f(C[i])); }
  var m = 1 + mn, pts = [];
  function add(q){ if(!pts.some(function(r){ return Math.abs(r[0] - q[0]) + Math.abs(r[1] - q[1]) + Math.abs(r[2] - q[2]) < 1e-9; })) pts.push(q); }
  for(i = 0; i < 8; i++) [1, 2, 4].forEach(function(b){
    if(i & b) return;
    var A = C[i], B = C[i | b], fa = f(A) - m, fb = f(B) - m;
    if(Math.abs(fa) < 1e-9) add(A); if(Math.abs(fb) < 1e-9) add(B);
    if(fa * fb < 0) add([A[0] + (B[0] - A[0]) * fa / (fa - fb), A[1] + (B[1] - A[1]) * fa / (fa - fb), A[2] + (B[2] - A[2]) * fa / (fa - fb)]);
  });
  var cen = [0, 0, 0]; pts.forEach(function(q){ for(i = 0; i < 3; i++) cen[i] += q[i] / pts.length; });
  var nn = [h / n, k / n, l / n], ax = Math.abs(nn[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  function cross(a, b){ return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b){ return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  var u = cross(nn, ax), ul = Math.sqrt(dot(u, u)); u = [u[0] / ul, u[1] / ul, u[2] / ul]; var v = cross(nn, u);
  pts.sort(function(a, b){
    var da = [a[0] - cen[0], a[1] - cen[1], a[2] - cen[2]], db = [b[0] - cen[0], b[1] - cen[1], b[2] - cen[2]];
    return Math.atan2(dot(da, v), dot(da, u)) - Math.atan2(dot(db, v), dot(db, u));
  });
  var S = [0, 0, 0]; for(i = 0; i < pts.length; i++){ var cr = cross(pts[i], pts[(i + 1) % pts.length]); S[0] += cr[0]; S[1] += cr[1]; S[2] += cr[2]; }
  return {ok: true, h: h, k: k, l: l, n: n, d: 1 / n, m: m, pts: pts, cen: cen, nn: nn, nv: pts.length, area: Math.sqrt(dot(S, S)) / 2};
}
function wgMillerIcept(i){ return i === 0 ? '∞' : wgT(1 / i); }
function wgMillerPlane(p){
  var s = wgMillerState(p), g = '', sc = 120, ox = 70, oy = 250, i;
  function P3(x, y, z){ return [ox + sc * (x + 0.5 * y), oy - sc * (z + 0.35 * y)]; }
  if(!s.ok){ p = {h: 0, k: 0, l: 0}; return {svg: '<svg viewBox="0 0 640 300" role="img" aria-label="밀러지수 h, k, l 이 모두 0 이라 면이 없음">' + wgText(320, 150, 'h, k, l 이 모두 0 이면 면이 없습니다', 'wg-sub') + '</svg>',
    out: wgOut([['h', 'h', p.h, wgN(p.h, 0), ''], ['k', 'k', p.k, wgN(p.k, 0), ''], ['l', 'l', p.l, wgN(p.l, 0), ''], ['상태', 'ok', 0, '면 없음', '']])}; }
  var E = [], mSegs = [];
  function cor(m){ return [m & 1, (m >> 1) & 1, (m >> 2) & 1]; }
  function back(q){ return q[0] === 0 && q[1] === 1 && q[2] === 0; }   // 안 보이는 꼭짓점 (0, 1, 0) 에 닿는 세 모서리는 점선
  for(i = 0; i < 8; i++) [1, 2, 4].forEach(function(b){ if(!(i & b)) E.push([cor(i), cor(i | b), back(cor(i)) || back(cor(i | b)) ? 1 : 0]); });
  E.forEach(function(e){ var a = P3(e[0][0], e[0][1], e[0][2]), b = P3(e[1][0], e[1][1], e[1][2]); mSegs.push([a[0], a[1], b[0], b[1]]); g += wgLine(a[0], a[1], b[0], b[1], 'wg-ax' + (e[2] ? ' wg-dash' : '')); });
  var poly = s.pts.map(function(q){ return P3(q[0], q[1], q[2]); });
  if(poly.length >= 3) g += wgPolygon(poly, 'wg-area') + wgPoly(poly.concat([poly[0]]), 'wg-hi wg-nofill wg-thick');
  var axL = [];
  [[1.3, 0, 0, 'x', 12, 6], [0, 1.3, 0, 'y', 10, -6], [0, 0, 1.3, 'z', 0, -8]].forEach(function(a){
    var q = P3(a[0], a[1], a[2]), o = P3(0, 0, 0); g += wgArrow(o[0], o[1], q[0], q[1], 'wg-ink'); mSegs.push([o[0], o[1], q[0], q[1]]); axL.push([q[0], q[1], a[3], a[4], a[5]]);
  });
  g += wgText(ox - 14, oy + 18, 'O', 'wg-sub');
  var c0 = P3(s.cen[0], s.cen[1], s.cen[2]), c1 = P3(s.cen[0] + 0.45 * s.nn[0], s.cen[1] + 0.45 * s.nn[1], s.cen[2] + 0.45 * s.nn[2]);
  g += wgArrow(c0[0], c0[1], c1[0], c1[1], 'wg-bl wg-thick') + wgDot(c0[0], c0[1], 3, 'wg-dot');
  // 축 이름은 그림이 다 놓인 뒤(모서리 · 단면 변 · 법선 · 축 화살 · 원점 O 를 피해) 처음 자리 둘레에서 고른다
  mSegs.push([c0[0], c0[1], c1[0], c1[1]]);
  var mAv = wgSegBoxes(mSegs, 2).concat(wgPolyBoxes(poly, 2, true), [wgBox(ox - 14, oy + 13, 14)]), mLb = [];
  axL.forEach(function(a){
    var r = wgSpot(a[0], a[1], 14, wgRingCands(14, [[a[3], a[4] - 5]]), mAv.concat(mLb), [2, 2, 296, 288]);
    mLb.push(r.box); g += wgText(r.x, r.y, a[2], 'wg-t');
  });
  var oxS = s.h < 0 ? 1 : 0, oyS = s.k < 0 ? 1 : 0, ozS = s.l < 0 ? 1 : 0;
  var shifted = oxS || oyS || ozS;
  if(shifted){ var oP = P3(oxS, oyS, ozS); g += wgDot(oP[0], oP[1], 4, 'wg-dot') + wgS(oP[0] + 10, oP[1] - 6, "O'", 'start'); }
  [[0, s.h], [1, s.k], [2, s.l]].forEach(function(a){
    if(!a[1]) return;
    var q = [oxS, oyS, ozS];
    q[a[0]] = q[a[0]] + 1 / a[1];
    if(q[a[0]] < -1e-9 || q[a[0]] > 1 + 1e-9) return;
    var z = P3(q[0], q[1], q[2]); g += wgDot(z[0], z[1], 4, 'wg-dothi');
  });
  var px = 300;
  g += wgText(px, 52, '(' + wgN(s.h, 0) + ' ' + wgN(s.k, 0) + ' ' + wgN(s.l, 0) + ')', 'wg-hit', 'start');
  g += wgS(px, 88, '절편(a 단위' + (shifted ? ", 원점 O' 기준" : '') + ') x, y, z = ' + wgMillerIcept(s.h) + ', ' + wgMillerIcept(s.k) + ', ' + wgMillerIcept(s.l), 'start');
  g += wgMathLine(px, 116, ['면 간격 d = ' + wgN(s.d, 3) + ' a (= ', ['a', '√(h² + k² + l²)'], ')'], 'wg-sub wg-s', 'start');
  g += wgS(px, 144, '그린 면 hx + ky + lz = ' + wgN(s.m, 0) + ' (정육면체를 지나는 면)', 'start');
  g += wgS(px, 172, '파랑 화살표 = 면의 법선, 방향 [h k l]', 'start');
  g += wgS(px, 200, '구리색 점 = 그 면이 축을 자르는 자리', 'start');
  g += wgS(px, 228, '단면 넓이 = ' + wgN(s.area, 3) + ' a², 꼭짓점 ' + s.nv + '개', 'start');
  return {svg: '<svg viewBox="0 0 640 290" role="img" aria-label="밀러지수 h, k, l 을 넣으면 단위정육면체 안의 결정면과 법선, 절편이 나타나는 그림">' + g + '</svg>',
    out: wgOut([['h', 'h', s.h, wgN(s.h, 0), ''], ['k', 'k', s.k, wgN(s.k, 0), ''], ['l', 'l', s.l, wgN(s.l, 0), ''], ['면 간격 ' + wgFracHtml('d', 'a'), 'd', s.d, wgN(s.d, 4), ''], ['m', 'm', s.m, wgN(s.m, 0), ''], ['단면 넓이', 'area', s.area, wgN(s.area, 3), 'a²']])};
}
// ── 평형 공공 분율(기계재료 ch05 3절): N_v / N = exp(−Q_v / kT), k = 8.62×10⁻⁵ eV/K. 본문 예제 1.0 eV · 1100 K → 2.6×10⁻⁵.
var WG_VAC_K = 8.62e-5;
function wgVacState(p){ var ex = p.Qv / (WG_VAC_K * p.T), fr = Math.exp(-ex); return {ex: ex, fr: fr, lg: Math.log(fr) / Math.LN10, inv: 1 / fr}; }
function wgSci(v){ var e = Math.floor(Math.log(v) / Math.LN10 + 1e-12), m = v / Math.pow(10, e); if(m >= 9.995){ m /= 10; e += 1; } return wgN(m, 2) + '×10<sup>' + wgN(e, 0) + '</sup>'; }
function wgSciSvg(v){ var e = Math.floor(Math.log(v) / Math.LN10 + 1e-12), m = v / Math.pow(10, e); if(m >= 9.995){ m /= 10; e += 1; } return wgN(m, 2) + '×10<tspan dy="-5" font-size="72%">' + wgN(e, 0) + '</tspan><tspan dy="5"></tspan>'; }
function wgVacancy(p){
  var s = wgVacState(p), g = '', x0 = 70, x1 = 540, y0 = 40, y1 = 270, i;
  function X(T){ return x0 + (T - 300) / 1000 * (x1 - x0); } function Y(lg){ return y1 - (lg + 26) / 26 * (y1 - y0); }
  function cv(Q){ var o = []; for(i = 0; i <= 100; i++){ var T = 300 + 10 * i; o.push([X(T), Y(-Q / (WG_VAC_K * T) / Math.LN10)]); } return o; }
  g += wgLine(x0, y1, x1, y1, 'wg-ax') + wgLine(x0, y1, x0, y0 - 6, 'wg-ax');
  [0.5, 1, 1.5].forEach(function(Q){ g += wgPoly(cv(Q), 'wg-ax wg-dash wg-nofill') + wgS(x1 + 8, Y(-Q / (WG_VAC_K * 1300) / Math.LN10) + 5, wgN(Q, 1) + ' eV', 'start'); });
  g += wgPoly(cv(p.Qv), 'wg-hi wg-nofill wg-thick') + wgLine(X(p.T), Y(s.lg), X(p.T), y1, 'wg-ax wg-dash') + wgLine(x0, Y(s.lg), X(p.T), Y(s.lg), 'wg-ax wg-dash') + wgDot(X(p.T), Y(s.lg), 5, 'wg-dothi');
  [300, 500, 700, 900, 1100, 1300].forEach(function(T){ g += wgLine(X(T), y1, X(T), y1 + 4, 'wg-ax') + wgText(X(T), y1 + 20, wgN(T, 0), 'wg-sub'); });
  var yt = []; [0, -5, -10, -15, -20, -25].forEach(function(e){ yt.push([Y(e), e === 0 ? '1' : '10<tspan dy="-6" font-size="72%">' + wgN(e, 0) + '</tspan>']); });
  g += wgTickLabels(yt, x0 - 6) + wgMathLine(x0, 34, [[wgSub('N', 'v'), 'N'], ' (로그 눈금)'], 'wg-sub', 'start') + wgText(x1, y1 + 40, 'T (K)', 'wg-sub', 'end');
  return {svg: '<svg viewBox="0 0 640 316" role="img" aria-label="공공 형성 에너지와 온도에 따른 평형 공공 분율의 지수 의존을 로그 눈금으로 보인 그림">' + g + '</svg>',
    out: wgOut([['T', 'T', p.T, wgN(p.T, 0), 'K'], ['Q<sub>v</sub>', 'Qv', p.Qv, wgN(p.Qv, 2), 'eV'], [wgFracHtml('Q<sub>v</sub>', 'kT'), 'ex', s.ex, wgN(s.ex, 2), ''], [wgFracHtml('N<sub>v</sub>', 'N'), 'fr', s.fr, wgSci(s.fr), ''], ['격자점 몇 개에 하나', 'inv', s.inv, s.inv >= 1e6 ? wgSci(s.inv) : wgN(s.inv, 0), '개']])};
}
// ── 분해 전단 응력(기계재료 ch08 5절): τ_R = σ cosλ cosφ. 슬립면 법선과 슬립 방향이 수직이므로 φ + λ ≥ 90° 인 조합만 존재(그 밖은 값만 내고 불가능을 알린다). 슐미트 인자 cosφ cosλ 의 최댓값은 0.5(φ = λ = 45°).
function wgShearState(p){ var m = Math.cos(p.phi * Math.PI / 180) * Math.cos(p.lam * Math.PI / 180); return {m: m, tau: p.sig * m, ok: p.phi + p.lam >= 90 - 1e-9}; }
function wgResolvedShear(p){
  var s = wgShearState(p), g = '', x0 = 70, x1 = 290, y1 = 268, y0 = 48, i, c;
  function X(a){ return x0 + a / 90 * (x1 - x0); } function Y(a){ return y1 - a / 90 * (y1 - y0); }
  g += wgPolygon([[x0, y1], [X(90), y1], [x0, Y(90)]], 'wg-band') + '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>' + wgLine(x0, Y(90), X(90), y1, 'wg-ax wg-dash');
  g += wgText(110, 236, '해당 없음', 'wg-sub');
  // 등치선 이름: 선 위에 얹되 그 자리만큼 자기 선을 끊는다. 자리는 다른 등치선 · 점선 · '해당 없음' · 앞서 놓은 이름과 안 겹치는 곳 가운데 꼭대기(φ = λ)에 가장 가까운 곳.
  //   이름은 13 px(15 px 는 선 간격 13~20 px 안에 안 들어간다). 가장 빽빽한 0.4 부터 놓는다. 못 보는 것: 13 px 글자의 실제 폭(상자 30 px 로 어림 — 브라우저 감사 자가 잰다)
  var rsC = [0.1, 0.2, 0.3, 0.4], rsP = rsC.map(function(cc){
    var pts = [], a;
    for(a = 0; a <= 90; a += 0.5){ var ca = Math.cos(a * Math.PI / 180); if(ca > cc){ var lam = Math.acos(cc / ca) * 180 / Math.PI; if(a + lam >= 90) pts.push([X(a), Y(lam)]); } }
    return pts;
  }), rsBase = wgSegBoxes([[x0, Y(90), X(90), y1]], 2).concat([wgBox(110, 231, 64)]), rsLab = [];
  for(c = rsC.length - 1; c >= 0; c--){
    var pts = rsP[c], ad = Math.acos(Math.sqrt(rsC[c])) * 180 / Math.PI, avoid = rsBase.concat(rsLab.map(function(l){ return l.box; })), best = null, bd = 1e9;
    rsP.forEach(function(o, k){ if(k !== c) avoid = avoid.concat(wgPolyBoxes(o, 1.5)); });
    pts.forEach(function(q, i){
      if(i % 2) return;
      var bb = [q[0] - 15, q[1] - 10, q[0] + 15, q[1] + 11], d = Math.hypot(q[0] - X(ad), q[1] - Y(ad));
      if(bb[0] < x0 + 1 || bb[2] > x1 - 1 || bb[1] < y0 + 1 || bb[3] > y1 - 1 || d >= bd) return;
      if(avoid.some(function(m){ return bb[0] < m[2] && bb[2] > m[0] && bb[1] < m[3] && bb[3] > m[1]; })) return;
      bd = d; best = {x: q[0], y: q[1], box: bb};
    });
    if(!best){ var q0 = pts[Math.floor(pts.length / 2)]; best = {x: q0[0], y: q0[1], box: [q0[0] - 15, q0[1] - 10, q0[0] + 15, q0[1] + 11]}; }
    rsLab[c] = best;
  }
  rsC.forEach(function(cc, ci){
    var bb = rsLab[ci].box, run = [];
    rsP[ci].forEach(function(q){
      if(q[0] > bb[0] - 1 && q[0] < bb[2] + 1 && q[1] > bb[1] - 1 && q[1] < bb[3] + 1){ if(run.length > 1) g += wgPoly(run, 'wg-ax wg-nofill'); run = []; }
      else run.push(q);
    });
    if(run.length > 1) g += wgPoly(run, 'wg-ax wg-nofill');
    g += wgText(rsLab[ci].x, rsLab[ci].y + 3, wgN(cc, 1), 'wg-sub wg-s');
  });
  [0, 45, 90].forEach(function(a){ g += wgLine(X(a), y1, X(a), y1 + 4, 'wg-ax') + wgText(X(a), y1 + 20, wgN(a, 0), 'wg-sub') + wgLine(x0 - 4, Y(a), x0, Y(a), 'wg-ax') + wgText(x0 - 8, Y(a) + 5, wgN(a, 0), 'wg-sub', 'end'); });
  g += wgText(x1, y1 + 40, 'φ (°)', 'wg-sub', 'end') + wgText(x0, 36, 'λ (°)', 'wg-sub', 'start') + wgS(x0, y1 + 62, '선 = cosφ cosλ (슈미트 인자), 점을 끌어도 됩니다', 'start');
  g += wgDot(X(p.phi), Y(p.lam), 5, 'wg-dothi') + wgDragH(X(p.phi), Y(p.lam), {dx: 'phi', dy: 'lam', ox: x0, oy: y1, sx: (x1 - x0) / 90, sy: (y1 - y0) / 90});
  var bx = 390, bw = 190;
  [['인장 응력 σ (MPa)', p.sig, 78, 'wg-blarea'], [s.ok ? '분해 전단 응력 τ (MPa)' : '가상 계산값 (MPa)', s.tau, 138, 'wg-area']].forEach(function(r){
    g += wgS(bx, r[2] - 8, r[0], 'start') + '<rect x="' + bx + '" y="' + r[2] + '" width="' + Math.max(0, r[1] / 200 * bw).toFixed(1) + '" height="22" class="' + r[3] + '"/>' + wgS(bx + Math.max(0, r[1] / 200 * bw) + 6, r[2] + 16, wgN(r[1], 1), 'start');
  });
  g += (s.ok ? wgMathLine(bx, 214, [['τ', 'σ'], ' = ' + wgN(s.m, 3)], 'wg-hit', 'start') : wgSH(bx, 214, '슬립계 구성 불가', 'start')) + (s.ok ? '' : wgS(bx, 246, 'φ + λ < 90° 는 있을 수 없는 조합', 'start'));
  return {svg: '<svg viewBox="0 0 640 346" role="img" aria-label="슬립면 법선각과 슬립 방향각에 따른 슐미트 인자 지도와 분해 전단 응력 막대">' + g + '</svg>',
    out: wgOut([['φ', 'phi', p.phi, wgN(p.phi, 0), '°'], ['λ', 'lam', p.lam, wgN(p.lam, 0), '°'], ['σ', 'sig', p.sig, wgN(p.sig, 0), 'MPa'], [s.ok ? 'cosφ cosλ' : '가상 곱', 'm', s.m, wgN(s.m, 3), ''], [s.ok ? 'τ<sub>R</sub>' : '가상 계산값', 'tau', s.tau, wgN(s.tau, 1), 'MPa'],
      ['조합', 'ok', s.ok ? 1 : 0, s.ok ? '가능' : '불가능(φ + λ < 90°)', '']])};
}
// ── 핵생성 ΔG – r(기계재료 ch11 3절): ΔG = 4πr²γ + (4/3)πr³ΔG_v, ΔG_v ∝ −ΔT. 본문이 값을 안 주어 기준점만 골랐다 — 과냉 100 K 에서 r* = 10 nm(본문 「보통의 과냉에서 임계 반지름은 10 nm 정도」), 그때의 장벽 ΔG* 를 1 로 잡은 상대값.
//   r* = 10 nm × (100 / ΔT), ΔG* = (100 / ΔT)²(비례만 쓴다 — 본문 「과냉에 반비례, 과냉 제곱에 반비례」).
function wgNucState(p){ var q = 100 / p.dT; return {rs: 10 * q, Gs: q * q}; }
function wgNucG(dT, r, part){ var x = r / 10, surf = 3 * x * x, vol = -2 * (dT / 100) * x * x * x; return part === 1 ? surf : part === 2 ? vol : surf + vol; }
function wgNucleation(p){
  var s = wgNucState(p), g = '', x0 = 70, x1 = 560, y0 = 40, y1 = 270, i, glo = -3, ghi = 4.5;
  function X(r){ return x0 + r / 40 * (x1 - x0); } function Y(G){ return y1 - (G - glo) / (ghi - glo) * (y1 - y0); }
  function cv(part){ var o = []; for(i = 0; i <= 160; i++){ var r = 40 * i / 160; o.push([X(r), Y(wgNucG(p.dT, r, part))]); } return o; }
  g += wgLine(x0, y1, x1, y1, 'wg-ax') + wgLine(x0, y1, x0, y0 - 6, 'wg-ax') + wgLine(x0, Y(0), x1, Y(0), 'wg-ax wg-dash');
  // 곡선은 창 높이로 미리 자른다(중첩 svg 로 가려도 감사 자는 가려진 기하까지 센다) · 자른 조각은 r* 이름의 피할 자리로도 쓴다
  var nuB = '', nuAv = [];
  [[cv(1), 'wg-ax wg-dash wg-nofill'], [cv(2), 'wg-bl wg-dash wg-nofill'], [cv(0), 'wg-hi wg-nofill wg-thick']].forEach(function(q){
    wgClipRuns(q[0], y0 - 6, y1).forEach(function(r){ nuB += wgPoly(r, q[1]); nuAv = nuAv.concat(wgPolyBoxes(r, 2)); });
  });
  g += wgClipBox(x0, y0 - 6, x1 - x0, y1 - y0 + 6, nuB);
  g += wgLine(X(s.rs), Y(s.Gs), X(s.rs), Y(0), 'wg-ax wg-dash') + wgDot(X(s.rs), Y(s.Gs), 5, 'wg-dothi');
  var tb = [], yt = [];
  [0, 10, 20, 30, 40].forEach(function(r){ g += wgLine(X(r), y1, X(r), y1 + 4, 'wg-ax') + wgText(X(r), y1 + 20, wgN(r, 0), 'wg-sub'); tb.push(wgBox(X(r), y1 + 15, 26)); });
  [-2, 0, 2, 4].forEach(function(G){ yt.push([Y(G), wgN(G, 0)]); tb.push(wgBox(x0 - 6 - 12, Y(G), 24)); });
  g += wgTickLabels(yt, x0 - 6) + wgText(x0, 26, 'ΔG (상대값)', 'wg-sub', 'start') + wgText(x1, y1 + 40, 'r (nm)', 'wg-sub', 'end');
  g += wgS(x0, y1 + 62, '굵은 선 = 합, 회색 점선 = 표면항(+), 파랑 점선 = 부피항(−), ΔG 는 ΔT = 100 K 장벽 기준', 'start');
  var sp = wgSpot(X(s.rs), Y(s.Gs), 90, wgRingCands(90, [[0, -22], [70, -4], [-70, -4]]), tb.concat(nuAv, wgSegBoxes([[X(s.rs), Y(s.Gs), X(s.rs), Y(0)], [x0, Y(0), x1, Y(0)], [x0, y1, x1, y1], [x0, y1, x0, y0 - 6]], 2), [wgBox(X(s.rs), Y(s.Gs), 12)]), [x0 + 2, y0 - 8, x1 - 2, y1 - 2]);
  g += wgText(sp.x, sp.y, 'r* = ' + wgN(s.rs, 1) + ' nm', 'wg-hit');
  return {svg: '<svg viewBox="0 0 640 346" role="img" aria-label="과냉도에 따라 핵생성 자유에너지 곡선의 봉우리 위치와 높이가 변하는 그림">' + g + '</svg>',
    out: wgOut([['ΔT', 'dT', p.dT, wgN(p.dT, 0), 'K'], ['r*', 'rs', s.rs, wgN(s.rs, 2), 'nm'], ['ΔG*(ΔT = 100 K 의 장벽 = 1)', 'Gs', s.Gs, wgN(s.Gs, 3), '']])};
}
// ── 상태도 · 냉각 곡선 위젯 셋의 공통 도구. 곡선은 data/기계재료/ch10-visual-audit-figures.py 가 교재 그림에서 읽은 점을 Fritsch–Carlson 단조 3차 에르미트로 이은 것과 같다(파이썬 판 widgets.py 도 같은 식).
//   못 보는 것: 읽은 점 사이의 실제 곡선 모양(보간이 정한다) · 교재 그림 자체와의 겹침(그림 생성기와 같은 점이라 따로 안 잰다).
function wgPchip(xs, ys){
  var n = xs.length, h = [], d = [], m = [], i, w1, w2;
  for(i = 0; i < n - 1; i++){ h.push(xs[i + 1] - xs[i]); d.push((ys[i + 1] - ys[i]) / h[i]); }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for(i = 1; i < n - 1; i++){
    if(d[i - 1] * d[i] <= 0) m[i] = 0;
    else { w1 = 2 * h[i] + h[i - 1]; w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
  }
  return function(x){
    if(x <= xs[0]) return ys[0];
    if(x >= xs[n - 1]) return ys[n - 1];
    var k = 0, t, t2, t3, j;
    for(j = 0; j < n - 1; j++) if(xs[j] <= x) k = j;
    t = (x - xs[k]) / h[k]; t2 = t * t; t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[k] + (t3 - 2 * t2 + t) * h[k] * m[k] + (-2 * t3 + 3 * t2) * ys[k + 1] + (t3 - t2) * h[k] * m[k + 1];
  };
}
function wgSolve(f, lo, hi, target){   // f 가 [lo, hi] 에서 단조일 때 f(x) = target 의 이분법(80 번, 끝점 일치 즉시 반환)
  var flo = f(lo) - target, i, mid, fm;
  if(Math.abs(flo) <= 1e-12) return lo;
  var fhi = f(hi) - target;
  if(Math.abs(fhi) <= 1e-12) return hi;
  for(i = 0; i < 80; i++){ mid = (lo + hi) / 2; fm = f(mid) - target; if((fm < 0) === (flo < 0)){ lo = mid; flo = fm; } else hi = mid; }
  return (lo + hi) / 2;
}
var WG_CUNI_L = wgPchip([0, 24, 32, 35, 50, 60, 80, 100], [1085, 1220, 1250, 1260, 1320, 1347, 1402, 1455]), WG_CUNI_S = wgPchip([0, 20, 35, 43, 46, 60, 80, 100], [1085, 1154, 1220, 1250, 1260, 1302, 1373, 1455]);
var WG_PB_LIQ_L = wgPchip([0, 10, 20, 30, 40, 50, 61.9], [327, 302, 280, 262, 240, 218, 183]), WG_PB_LIQ_R = wgPchip([61.9, 100], [183, 232]), WG_PB_SOL_A = wgPchip([0, 5, 10, 15, 18.3], [327, 310, 280, 232, 183]);
var WG_PB_SOLV_A = wgPchip([2, 2.7, 5, 10, 15, 18.3], [20, 50, 102, 150, 170, 183]), WG_PB_SOL_B = wgPchip([97.8, 99, 100], [183, 215, 232]);
var WG_PB_BT = [20, 100, 150, 183], WG_PB_BC = [99.5, 99.4, 99.2, 97.8], WG_PB_TE = 183, WG_PB_CA = 18.3, WG_PB_CE = 61.9, WG_PB_CB = 97.8;
var WG_CCT_S = wgPchip([445, 508, 567, 612, 667, 700], [2.3, 2, 3.2, 10, 100, 1e4].map(function(v){ return Math.log10(v); })), WG_CCT_F = wgPchip([482, 525, 583, 633, 678], [14, 13, 28, 150, 1e4].map(function(v){ return Math.log10(v); }));
var WG_CCT_A = 760, WG_CCT_R = 25, WG_CCT_COARSE = 600;
// ── Cu–Ni 지렛대(기계재료 ch10 8절): 점 (C₀, T) 가 액상선 위면 L, 고상선 아래면 α, 사이면 두 상. 공액선의 끝 C_L · C_α 는 그 온도에서 액상선 · 고상선의 조성을 이분법으로 구하고,
//   W_L = (C_α − C₀) / (C_α − C_L), W_α = (C₀ − C_L) / (C_α − C_L) — 먼 쪽 팔의 길이가 그 상의 몫. 순금속(C₀ = 0, 100)은 두 곡선이 한 점이라 한 상으로만 읽는다.
var WG_CU_NAMES = ['액상 L 한 상 구역', 'L + α 두 상 구역', '고상 α 한 상 구역'];
function wgCuniState(p){
  var TL = WG_CUNI_L(p.c0), TS = WG_CUNI_S(p.c0), r = {TL: TL, TS: TS, CL: NaN, Ca: NaN};
  if(p.T >= TL){ r.reg = 0; r.WL = 1; r.Wa = 0; r.CL = p.c0; }
  else if(p.T <= TS){ r.reg = 2; r.WL = 0; r.Wa = 1; r.Ca = p.c0; }
  else {
    r.reg = 1; r.CL = wgSolve(WG_CUNI_L, 0, 100, p.T); r.Ca = wgSolve(WG_CUNI_S, 0, 100, p.T);
    r.WL = (r.Ca - p.c0) / (r.Ca - r.CL); r.Wa = (p.c0 - r.CL) / (r.Ca - r.CL);
  }
  r.name = WG_CU_NAMES[r.reg];
  return r;
}
function wgCuniLever(p){
  var s = wgCuniState(p), g = '', x0 = 70, x1 = 380, y0 = 40, y1 = 270, k = (y1 - y0) / 500, i;
  function X(c){ return x0 + c / 100 * (x1 - x0); } function Y(T){ return y1 - (T - 1000) * k; }
  function cv(f){ var o = []; for(i = 0; i <= 100; i++) o.push([X(i), Y(f(i))]); return o; }
  var Lc = cv(WG_CUNI_L), Sc = cv(WG_CUNI_S);
  g += wgPolygon(Lc.concat(Sc.slice().reverse()), 'wg-band') + '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  g += wgPoly(Lc, 'wg-hi wg-nofill wg-thick') + wgPoly(Sc, 'wg-bl wg-nofill wg-thick');
  g += wgText(X(25), Y(1450), 'L', 'wg-sub') + wgText(X(80), Y(1115), 'α', 'wg-sub');
  if(s.reg === 1){
    // 지렛대 법칙(반대팔 비례): 파랑 W_L 막대 ↔ 파랑 반대팔 [C0, C_α], 구리 W_α 막대 ↔ 구리 반대팔 [C_L, C0]
    g += wgLine(X(s.CL), Y(p.T), X(p.c0), Y(p.T), 'wg-hi wg-thick') + wgLine(X(p.c0), Y(p.T), X(s.Ca), Y(p.T), 'wg-bl wg-thick');
    g += wgDot(X(s.CL), Y(p.T), 4, 'wg-dot') + wgDot(X(s.Ca), Y(p.T), 4, 'wg-dot');
    g += wgLine(X(s.CL), Y(p.T), X(s.CL), y1, 'wg-ax wg-dash') + wgLine(X(s.Ca), Y(p.T), X(s.Ca), y1, 'wg-ax wg-dash');
  } else g += wgLine(X(p.c0), Y(p.T), X(p.c0), y1, 'wg-ax wg-dash');
  // 'L + α' 이름: 띠 가운데(C = 55) 둘레에서 두 곡선 · 공액선 · 점과 안 겹치는 자리. 띠 밖으로 밀리면 점선으로 띠와 이어 준다
  var lAv = wgPolyBoxes(Lc, 2).concat(wgPolyBoxes(Sc, 2), [wgBox(X(25), Y(1450) - 5, 14), wgBox(X(80), Y(1115) - 5, 14), wgBox(X(p.c0), Y(p.T), 12)]);
  if(s.reg === 1) lAv = lAv.concat(wgSegBoxes([[X(s.CL), Y(p.T), X(s.Ca), Y(p.T)], [X(s.CL), Y(p.T), X(s.CL), y1], [X(s.Ca), Y(p.T), X(s.Ca), y1]], 2));
  else lAv = lAv.concat(wgSegBoxes([[X(p.c0), Y(p.T), X(p.c0), y1]], 2));
  var lax = X(55), lay = Y((WG_CUNI_L(55) + WG_CUNI_S(55)) / 2), lsp = wgSpot(lax, lay, 44, wgRingCands(44, [[0, 0]]), lAv, [x0 + 2, y0 + 2, x1 - 2, y1 - 2]);
  var ldx = lax - lsp.x, ldy = lay - (lsp.y - 5);
  if(Math.hypot(ldx, ldy) > 14){ var lt = Math.min(26 / Math.abs(ldx || 1e-9), 15 / Math.abs(ldy || 1e-9), 1); g += wgLine(lax, lay, lsp.x + ldx * lt, lsp.y - 5 + ldy * lt, 'wg-ax wg-thin'); }
  g += wgText(lsp.x, lsp.y, 'L + α', 'wg-sub');
  g += wgDot(X(p.c0), Y(p.T), 5, 'wg-dothi') + wgDragH(X(p.c0), Y(p.T), {dx: 'c0', dy: 'T', ox: x0, oy: y1 + 1000 * k, sx: (x1 - x0) / 100, sy: k});
  [0, 20, 40, 60, 80, 100].forEach(function(c){ g += wgLine(X(c), y1, X(c), y1 + 4, 'wg-ax') + wgText(X(c), y1 + 20, wgN(c, 0), 'wg-sub'); });
  g += wgTickLabels([1000, 1100, 1200, 1300, 1400, 1500].map(function(T){ return [Y(T), wgN(T, 0)]; }), x0 - 11) + wgText(x0, 26, 'T (°C)', 'wg-sub', 'start') + wgText(x1, y1 + 40, 'Ni (wt%)', 'wg-sub', 'end');
  g += wgS(x0, y1 + 62, '점을 끌어 놓아도 됩니다 · 파랑 반대팔 = W_L 비례, 구리 반대팔 = W_α 비례', 'start');
  var px = 420;
  g += wgText(px, 48, s.name, 'wg-hit', 'start') + wgS(px, 80, wgSubThen('C', '0', ' = ' + wgN(p.c0, 0) + ' wt% Ni, T = ' + wgN(p.T, 0) + ' °C'), 'start');
  g += wgS(px, 110, wgSubThen('C', 'L', ' = ' + (s.reg === 1 ? wgN(s.CL, 1) + ' wt% Ni' : '—')), 'start') + wgS(px, 134, wgSubThen('C', 'α', ' = ' + (s.reg === 1 ? wgN(s.Ca, 1) + ' wt% Ni' : '—')), 'start');
  g += wgS(px, 164, wgSubThen('W', 'L', ' ∝ C') + wgSubThen('', 'α', ' − C') + wgSubThen('', '0', ' = ' + (s.reg === 1 ? wgN(s.Ca - p.c0, 1) : '—')), 'start');
  g += wgS(px, 188, wgSubThen('W', 'α', ' ∝ C') + wgSubThen('', '0', ' − C') + wgSubThen('', 'L', ' = ' + (s.reg === 1 ? wgN(p.c0 - s.CL, 1) : '—')), 'start');
  [['L', s.WL, 212, 'wg-blarea'], ['α', s.Wa, 244, 'wg-area']].forEach(function(r){
    g += wgS(px, r[2] + 15, wgSub('W', r[0]), 'start') + '<rect x="' + (px + 50) + '" y="' + r[2] + '" width="' + (r[1] * 110).toFixed(1) + '" height="20" class="' + r[3] + '"/>' + wgS(px + 50 + r[1] * 110 + 6, r[2] + 15, wgN(r[1], 3), 'start');
  });
  return {svg: '<svg viewBox="0 0 640 346" role="img" aria-label="Cu-Ni 상태도 위에서 점을 끌어 구역 이름과 공액선, 두 상의 조성, 지렛대 분율이 바뀌는 그림">' + g + '</svg>',
    out: wgOut([['C<sub>0</sub>', 'c0', p.c0, wgN(p.c0, 0), 'wt% Ni'], ['T', 'T', p.T, wgN(p.T, 0), '°C'], ['구역', 'reg', s.reg, s.name, ''], ['C<sub>L</sub>', 'CL', s.CL, wgN(s.CL, 2), 'wt% Ni'], ['C<sub>α</sub>', 'Ca', s.Ca, wgN(s.Ca, 2), 'wt% Ni'],
      ['W<sub>L</sub>', 'WL', s.WL, wgN(s.WL, 3), ''], ['W<sub>α</sub>', 'Wa', s.Wa, wgN(s.Wa, 3), ''], ['액상선 T(C<sub>0</sub>)', 'TL', s.TL, wgN(s.TL, 1), '°C'], ['고상선 T(C<sub>0</sub>)', 'TS', s.TS, wgN(s.TS, 1), '°C']])};
}
// ── Pb–Sn 조성 · 온도(기계재료 ch10 12절): 구역 L · α · β · L + α · L + β · α + β. 183 °C 위는 액상선(좌 · 우)과 고상선으로, 183 °C 이하는 α 솔버스 · β 솔버스로 두 상의 조성을 읽고 지렛대로 분율을 낸다.
//   초정 · 공정은 183 °C 이하이고 18.3 < C0 < 97.8 일 때만 — 초정 = 공정 온도에서 지렛대(C0 < 61.9 는 α, 그 위는 β), 공정 = 나머지. 183 °C 위의 두 상 구역은 고체 몫을 초정으로 센다.
//   못 보는 것: 솔버스 · 고상선 곡선은 교재 그림에서 읽은 점의 보간이다(삽화 생성기 ch10-visual-audit-figures.py 와 같은 점).
var WG_PB_NAMES = ['액상 L', 'α', 'β', 'L + α', 'L + β', 'α + β'];
function wgPbState(p){
  var c = p.c, T = p.T, Te = WG_PB_TE, CA = WG_PB_CA, CE = WG_PB_CE, CB = WG_PB_CB, r = {WL: 0, Wa: 0, Wb: 0, Wp: NaN, We: NaN, lo: NaN, hi: NaN, prim: ''}, lo = NaN, hi = NaN, TLq = c <= CE ? WG_PB_LIQ_L(c) : WG_PB_LIQ_R(c), ca, cb;
  r.TLq = TLq;
  if(T > Te){
    if(T >= TLq) r.reg = 0;
    else if(c <= CE){
      if(c < CA && T <= WG_PB_SOL_A(c)) r.reg = 1;
      else { r.reg = 3; hi = wgSolve(WG_PB_LIQ_L, 0, CE, T); lo = wgSolve(WG_PB_SOL_A, 0, CA, T); }
    } else {
      if(c > CB && T <= WG_PB_SOL_B(c)) r.reg = 2;
      else { r.reg = 4; lo = wgSolve(WG_PB_LIQ_R, CE, 100, T); hi = wgSolve(WG_PB_SOL_B, CB, 100, T); }
    }
  } else {
    ca = wgSolve(WG_PB_SOLV_A, 2, CA, T); cb = wgInterp(WG_PB_BT, WG_PB_BC, T);
    if(c <= ca) r.reg = 1; else if(c >= cb) r.reg = 2; else { r.reg = 5; lo = ca; hi = cb; }
  }
  var wh = isFinite(lo) ? (c - lo) / (hi - lo) : NaN, wl = 1 - wh;
  if(r.reg === 0) r.WL = 1; else if(r.reg === 1) r.Wa = 1; else if(r.reg === 2) r.Wb = 1;
  else if(r.reg === 3){ r.Wa = wl; r.WL = wh; } else if(r.reg === 4){ r.WL = wl; r.Wb = wh; } else { r.Wa = wl; r.Wb = wh; }
  r.lo = lo; r.hi = hi;
  if(r.reg === 3){ r.Wp = r.Wa; r.prim = 'α'; } else if(r.reg === 4){ r.Wp = r.Wb; r.prim = 'β'; }
  else if(r.reg === 5 && c > CA && c < CB){
    r.prim = c <= CE ? 'α' : 'β'; r.Wp = c <= CE ? (CE - c) / (CE - CA) : (c - CE) / (CB - CE); r.We = 1 - r.Wp;
  }
  r.name = WG_PB_NAMES[r.reg];
  return r;
}
var WG_PB_ELL = [[-0.45, -0.30, 0.30, 0.18], [0.15, -0.55, 0.25, 0.15], [0.50, -0.05, 0.28, 0.17], [-0.15, 0.30, 0.30, 0.18], [0.45, 0.50, 0.22, 0.14], [-0.55, 0.45, 0.20, 0.12]];
var WG_PB_FILL = {L: 'fill:var(--sub);fill-opacity:.2', a: 'fill:var(--copper-soft)', b: 'fill:var(--blue-soft)', e: 'fill:url(#wg-pb-stripe)'};
function wgPbMicro(cx, cy, R, s){   // 기지(큰 쪽 구성) 위에 작은 쪽을 타원들로 — 타원 넓이의 합이 작은 쪽 몫이 되게 비율을 맞춘다(원 밖은 잘림)
  var g = '', A0 = 0, parts, big, small, i;
  WG_PB_ELL.forEach(function(e){ A0 += Math.PI * e[2] * e[3]; });
  if(s.reg === 0) parts = [['L', 1]]; else if(s.reg === 1) parts = [['a', 1]]; else if(s.reg === 2) parts = [['b', 1]];
  else if(s.reg === 3) parts = [['a', s.Wa], ['L', s.WL]]; else if(s.reg === 4) parts = [['b', s.Wb], ['L', s.WL]];
  else if(isFinite(s.We)) parts = [[s.prim === 'α' ? 'a' : 'b', s.Wp], ['e', s.We]];
  else parts = [['a', s.Wa], ['b', s.Wb]];
  parts.sort(function(a, b){ return b[1] - a[1]; });
  big = parts[0]; small = parts[1];
  g += '<defs><pattern id="wg-pb-stripe" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="4" height="8" style="' + WG_PB_FILL.a + '"/><rect x="4" width="4" height="8" style="' + WG_PB_FILL.b + '"/></pattern><clipPath id="wg-pb-clip"><circle cx="' + cx + '" cy="' + cy + '" r="' + R + '"/></clipPath></defs>';
  g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" style="' + WG_PB_FILL[big[0]] + '"/>';
  if(small && small[1] > 1e-6){
    var sc = Math.sqrt(small[1] * Math.PI / A0) * R / 1;
    g += '<g clip-path="url(#wg-pb-clip)">';
    for(i = 0; i < WG_PB_ELL.length; i++){ var e = WG_PB_ELL[i]; g += '<ellipse cx="' + (cx + e[0] * R).toFixed(1) + '" cy="' + (cy + e[1] * R).toFixed(1) + '" rx="' + (e[2] * sc).toFixed(1) + '" ry="' + (e[3] * sc).toFixed(1) + '" style="' + WG_PB_FILL[small[0]] + ';stroke:var(--sub);stroke-width:1"/>'; }
    g += '</g>';
  }
  return g + '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" class="wg-ax"/>';
}
function wgPbMicroName(s, c){
  if(s.reg === 0) return '액상 한 상'; if(s.reg === 1) return 'α 한 상'; if(s.reg === 2) return 'β 한 상';
  if(s.reg === 3) return '초정 α + 액상'; if(s.reg === 4) return '초정 β + 액상';
  if(isFinite(s.We)) return s.Wp < 1e-9 ? '공정 조직' : '초정 ' + s.prim + ' + 공정';
  return c < 50 ? 'α 기지 + β 석출' : 'β 기지 + α 석출';
}
function wgPbSnEutectic(p){
  var s = wgPbState(p), g = '', x0 = 60, x1 = 320, y0 = 40, y1 = 270, k = (y1 - y0) / 350, i;
  function X(c){ return x0 + c / 100 * (x1 - x0); } function Y(T){ return y1 - T * k; }
  function cv(f, a, b){ var o = [], n = 60; for(i = 0; i <= n; i++){ var c = a + (b - a) * i / n; o.push([X(c), Y(f(c))]); } return o; }
  g += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  g += wgPoly(cv(WG_PB_LIQ_L, 0, WG_PB_CE).concat(cv(WG_PB_LIQ_R, WG_PB_CE, 100)), 'wg-hi wg-nofill wg-thick');
  g += wgPoly(cv(WG_PB_SOL_A, 0, WG_PB_CA), 'wg-bl wg-nofill wg-thick') + wgPoly(cv(WG_PB_SOLV_A, 2, WG_PB_CA), 'wg-bl wg-nofill wg-thick') + wgPoly(cv(WG_PB_SOL_B, WG_PB_CB, 100), 'wg-bl wg-nofill wg-thick');
  g += wgPoly(WG_PB_BT.map(function(T, j){ return [X(WG_PB_BC[j]), Y(T)]; }), 'wg-bl wg-nofill wg-thick') + wgLine(X(WG_PB_CA), Y(WG_PB_TE), X(WG_PB_CB), Y(WG_PB_TE), 'wg-bl wg-thick');
  g += wgText(X(45), Y(310), 'L', 'wg-sub') + wgText(X(36), Y(212) + 5, 'L + α', 'wg-sub') + wgText(X(7), Y(250), 'α', 'wg-sub');
  g += wgS(x1 + 8, Y(260) + 5, 'L + β', 'start') + wgLine(x1 + 6, Y(260), X(88), Y(200), 'wg-ax wg-thin') + wgText(x1 + 10, Y(120) + 5, 'β', 'wg-sub', 'start');
  if(s.reg >= 3){ g += wgLine(X(s.lo), Y(p.T), X(s.hi), Y(p.T), 'wg-hi wg-thick') + wgDot(X(s.lo), Y(p.T), 4, 'wg-dot') + wgDot(X(s.hi), Y(p.T), 4, 'wg-dot'); }
  // 'α + β' 이름: 183 °C 선 · 공액선 · 점 · 솔버스 곡선을 피하는 자리(공액선 높이가 바뀌어 고정 자리는 겹쳤다)
  var pbAv = wgSegBoxes([[X(WG_PB_CA), Y(WG_PB_TE), X(WG_PB_CB), Y(WG_PB_TE)]], 2).concat([wgBox(X(p.c), Y(p.T), 12)], wgPolyBoxes(cv(WG_PB_SOLV_A, 2, WG_PB_CA), 2), wgPolyBoxes(WG_PB_BT.map(function(T, j){ return [X(WG_PB_BC[j]), Y(T)]; }), 2));
  if(s.reg >= 3) pbAv = pbAv.concat(wgSegBoxes([[X(s.lo), Y(p.T), X(s.hi), Y(p.T)]], 2));
  var pbS = wgSpot(X(50), Y(90) - 5, 50, wgRingCands(50, [[0, 0]]), pbAv, [x0 + 2, y0 + 2, x1 - 2, y1 - 2]);
  g += wgText(pbS.x, pbS.y, 'α + β', 'wg-sub');
  g += wgDot(X(p.c), Y(p.T), 5, 'wg-dothi') + wgDragH(X(p.c), Y(p.T), {dx: 'c', dy: 'T', ox: x0, oy: y1, sx: (x1 - x0) / 100, sy: k});
  [0, 20, 40, 60, 80, 100].forEach(function(c){ g += wgLine(X(c), y1, X(c), y1 + 4, 'wg-ax') + wgText(X(c), y1 + 20, wgN(c, 0), 'wg-sub'); });
  g += wgTickLabels([0, 100, 200, 300].map(function(T){ return [Y(T), wgN(T, 0)]; }), x0 - 11) + wgText(x0, 26, 'T (°C)', 'wg-sub', 'start') + wgText(x1, y1 + 40, 'Sn (wt%)', 'wg-sub', 'end');
  g += wgS(x0, y1 + 62, '점을 끌어 놓아도 됩니다 · 구리색 선 = 공액선', 'start');
  var px = 372, cx = 480, cy = 92, R = 50;
  g += wgText(px, 26, s.name, 'wg-hit', 'start') + wgPbMicro(cx, cy, R, s) + wgS(cx, cy + R + 22, wgPbMicroName(s, p.c), 'middle');
  var primLbl = s.reg === 5 && isFinite(s.Wp) ? '초정(183°C⁻)' : '초정';
  var rows = [['액상 L', s.WL, 'fill:var(--sub);fill-opacity:.2'], [primLbl, s.Wp, isFinite(s.Wp) ? (s.prim === 'α' ? WG_PB_FILL.a : WG_PB_FILL.b) : WG_PB_FILL.L], ['공정(183°C⁻)', s.We, WG_PB_FILL.e], ['전체 α(현재 T)', s.Wa, WG_PB_FILL.a], ['전체 β(현재 T)', s.Wb, WG_PB_FILL.b]];
  rows.forEach(function(r, j){
    var y = 176 + j * 30, w = isFinite(r[1]) ? r[1] * 100 : 0;
    g += wgS(px, y + 15, r[0], 'start') + '<rect x="462" y="' + y + '" width="' + w.toFixed(1) + '" height="20" style="' + r[2] + ';stroke:var(--sub);stroke-width:1"/>' + wgS(462 + w + 6, y + 15, isFinite(r[1]) ? wgN(r[1] * 100, 1) + ' %' : '—', 'start');
  });
  return {svg: '<svg viewBox="0 0 640 346" role="img" aria-label="Pb-Sn 상태도에서 조성과 온도를 정하면 구역 이름, 원형 조직 그림, 초정 · 공정 · 전체 α · 전체 β 분율 막대가 바뀌는 그림">' + g + '</svg>',
    out: wgOut([['Sn', 'c', p.c, wgN(p.c, 1), 'wt%'], ['T', 'T', p.T, wgN(p.T, 0), '°C'], ['구역', 'reg', s.reg, s.name, ''], ['액상선 T(C)', 'TLq', s.TLq, wgN(s.TLq, 1), '°C'], ['액상 L', 'WL', s.WL, wgN(s.WL, 3), ''],
      ['초정', 'Wp', s.Wp, wgN(s.Wp, 3), ''], ['공정', 'We', s.We, wgN(s.We, 3), ''], ['전체 α', 'Wa', s.Wa, wgN(s.Wa, 3), ''], ['전체 β', 'Wb', s.Wb, wgN(s.Wb, 3), '']])};
}
// ── 연속 냉각(기계재료 ch11 12절): 뉴턴 냉각 T(t) = 25 + 735 e^(−t/τ) 로 760 °C 에서 식히는 선을 CCT(공석강 시작 · 완료 곡선, 교재 그림 10.28 에서 읽은 점) 위에 놓는다.
//   조절값은 727 °C → 450 °C 평균 냉각 속도 r = 277 / (τ ln(702 / 425)) (임계 속도가 본문 그림 설명의 약 140 °C/s 와 같은 자리가 되는 정의). 임계 τ_c 는 시작 곡선을 스치는 가장 느린 냉각(2 % 여유).
//   시작 곡선과 못 만나면 마텐자이트, 만나되 완료 곡선과 못 만나면 펄라이트 + 마텐자이트, 완료까지 만나면 펄라이트 — 완료선을 지나는 온도가 600 °C 보다 높으면 조대, 아니면 미세(그림의 공랭 560 °C · 노냉 655 °C 사이에 고른 값).
//   못 보는 것: 베이나이트(공석강 연속 냉각엔 없다고 본문이 말함) · 곡선 밖(445 °C 아래 · 700 °C 위)의 변태.
var WG_CCT_NAMES = ['마텐자이트', '펄라이트 + 마텐자이트', '미세 펄라이트', '조대 펄라이트'], WG_CCT_RCONV = Math.log(702 / 425);
function wgCctT(tau, T){ return tau * Math.log((WG_CCT_A - WG_CCT_R) / (T - WG_CCT_R)); }
function wgCctCross(tau, f, lo, hi){   // hi 에서 0.5 °C 씩 내려가며 처음으로 log t ≥ f(T) 가 되는 온도(없으면 NaN)
  var i, T, n = Math.round((hi - lo) / 0.5);
  for(i = 0; i <= n; i++){ T = hi - 0.5 * i; if(Math.log10(wgCctT(tau, T)) >= f(T)) return T; }
  return NaN;
}
function wgCctTauCrit(){ var T, m = Infinity, i; for(i = 0; i <= 255; i++){ T = 445 + i; m = Math.min(m, Math.pow(10, WG_CCT_S(T)) / Math.log((WG_CCT_A - WG_CCT_R) / (T - WG_CCT_R))); } return m; }
function wgCctState(p){
  var r = Math.pow(10, p.lr), tau = 277 / (r * WG_CCT_RCONV), tc = wgCctTauCrit(), Ts = wgCctCross(tau, WG_CCT_S, 445, 700), Tf = isFinite(Ts) ? wgCctCross(tau, WG_CCT_F, 482, 678) : NaN, o = {r: r, tau: tau, tauc: tc, rc: 277 / (tc * WG_CCT_RCONV), Ts: Ts, Tf: Tf};
  o.reg = !isFinite(Ts) ? 0 : !isFinite(Tf) ? 1 : Tf > WG_CCT_COARSE ? 3 : 2;
  o.ts = isFinite(Ts) ? wgCctT(tau, Ts) : NaN; o.tf = isFinite(Tf) ? wgCctT(tau, Tf) : NaN; o.name = WG_CCT_NAMES[o.reg];
  return o;
}
function wgCctCooling(p){
  var s = wgCctState(p), g = '', x0 = 80, x1 = 560, y0 = 40, y1 = 270, i;
  function X(t){ return x0 + (Math.log10(t) + 1) * (x1 - x0) / 6; } function Y(T){ return y1 - T / 800 * (y1 - y0); }
  g += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  function cc(f, a, b){ var o = [], n = 60; for(i = 0; i <= n; i++){ var T = a + (b - a) * i / n; o.push([X(Math.pow(10, f(T))), Y(T)]); } return o; }
  g += wgPoly(cc(WG_CCT_S, 445, 700), 'wg-ln wg-nofill wg-thick') + wgPoly(cc(WG_CCT_F, 482, 678), 'wg-ln wg-nofill wg-thick');
  g += wgLine(x0, Y(727), x1, Y(727), 'wg-ax wg-dash') + wgLine(x0, Y(220), x1, Y(220), 'wg-ax wg-dash') + wgS(x1 + 6, Y(727) + 5, '727 °C', 'start') + wgS(x1 + 6, Y(220) + 5, wgSub('M', 's'), 'start');
  function cool(tau){ var o = [], t; for(i = 0; i <= 150; i++){ t = Math.pow(10, -1 + i * 0.04); o.push([X(t), Y(WG_CCT_R + (WG_CCT_A - WG_CCT_R) * Math.exp(-t / tau))]); } return o; }
  g += wgPoly(cool(s.tauc), 'wg-ax wg-dash wg-nofill') + wgPoly(cool(s.tau), 'wg-hi wg-nofill wg-thick');
  if(isFinite(s.Ts)) g += wgDot(X(s.ts), Y(s.Ts), 5, 'wg-dothi');
  if(isFinite(s.Tf)) g += wgDot(X(s.tf), Y(s.Tf), 5, 'wg-dot');
  // 시작 · 완료 이름: 두 변태 곡선 · 냉각 곡선 둘 · 점선 · 점을 피하는 자리를 곡선 위 점 둘레에서 고른다(두 곡선이 가까워 고정 자리는 서로 · 곡선과 겹쳤다). 못 보는 것: 글자 폭 어림 34
  var cAv = wgPolyBoxes(cc(WG_CCT_S, 445, 700), 2).concat(wgPolyBoxes(cc(WG_CCT_F, 482, 678), 2), wgPolyBoxes(cool(s.tauc), 2), wgPolyBoxes(cool(s.tau), 2), wgSegBoxes([[x0, Y(727), x1, Y(727)], [x0, Y(220), x1, Y(220)]], 2));
  if(isFinite(s.Ts)) cAv.push(wgBox(X(s.ts), Y(s.Ts), 12));
  if(isFinite(s.Tf)) cAv.push(wgBox(X(s.tf), Y(s.Tf), 12));
  var cLim = [x0 + 2, y0, x1 - 2, y1 - 2], sx = X(Math.pow(10, WG_CCT_S(690))), fx = X(Math.pow(10, WG_CCT_F(650)));
  var cs = wgSpot(sx, Y(690), 34, wgRingCands(34, [[-26, 0], [-26, -14]]), cAv, cLim), cf = wgSpot(fx, Y(650), 34, wgRingCands(34, [[26, 0], [26, 12]]), cAv.concat([cs.box]), cLim);
  g += wgS(cs.x, cs.y, '시작', 'middle') + wgS(cf.x, cf.y, '완료', 'middle');
  for(i = -1; i <= 5; i++) g += wgLine(X(Math.pow(10, i)), y1, X(Math.pow(10, i)), y1 + 4, 'wg-ax') + wgText(X(Math.pow(10, i)) + (i === -1 ? 3 : 0), y1 + 20, i === -1 ? '0.1' : i === 0 ? '1' : i === 1 ? '10' : '10<tspan dy="-6" font-size="72%">' + i + '</tspan>', 'wg-sub', i === -1 ? 'start' : 'middle');   // 0.1 은 왼쪽 세로축의 「0」 눈금 숫자와 모서리에서 겹쳐 오른쪽으로 민다
  g += wgTickLabels([0, 200, 400, 600, 800].map(function(T){ return [Y(T), wgN(T, 0)]; }), x0 - 6) + wgText(x0, 26, 'T (°C)', 'wg-sub', 'start') + wgText(x1, y1 + 40, 't (s, 로그 눈금)', 'wg-sub', 'end');
  g += wgText(x1, 26, s.name, 'wg-hit', 'end') + wgS(x0, y1 + 62, '굵은 선 = 이 냉각, 점선 = 임계 냉각 · 점 = 시작 · 완료 곡선과 만나는 자리', 'start');
  return {svg: '<svg viewBox="0 0 640 346" role="img" aria-label="냉각 속도를 바꾸며 연속 냉각 변태도 위의 냉각 곡선과 변태 결과가 달라지는 그림">' + g + '</svg>',
    out: wgOut([['평균 냉각 속도(727 → 450 °C)', 'r', s.r, wgN(s.r, s.r < 10 ? 2 : s.r < 100 ? 1 : 0), '°C/s'], ['τ', 'tau', s.tau, wgN(s.tau, s.tau < 10 ? 2 : 1), 's'], ['결과', 'reg', s.reg, s.name, ''],
      ['시작 곡선과 만나는 온도', 'Ts', s.Ts, isFinite(s.Ts) ? wgN(s.Ts, 1) : '안 만남', '°C'], ['완료 곡선과 만나는 온도', 'Tf', s.Tf, isFinite(s.Tf) ? wgN(s.Tf, 1) : '안 만남', '°C'], ['임계 냉각 속도', 'rc', s.rc, wgN(s.rc, 0), '°C/s']])};
}
// ── 공석강 등온 변태도 위의 유지(기계재료 ch11 7절): 급히 T 로 내려 t 초 유지한 뒤 담금질한 결과. 곡선 점은 교재 그림 판독(±10 °C · 로그 시간 반 칸) — 읽은 값 · 출처 · 방법은 data/기계재료/ch11-ttt-curve-readings.json.
//   곡선은 T 가 오르는 순서의 (log t, T) 점이라 T 를 넣으면 log t 가 한 값이다(코는 log t 가 가장 작은 T). 변태한 몫 f = 시작 0 · 50 % · 완료 1 을 지나는 PCHIP(log t 에 대해).
//   Ms 아래는 유지 시간과 무관한 마텐자이트 몫만(Ms 221 → 0 · 166 → 0.5 · 129 → 0.9). 540 °C(코) 이상은 펄라이트, 아래는 베이나이트로 센다. 담금질하면 남은 오스테나이트는 마텐자이트가 된다.
//   못 보는 것: 그림에 없는 곳 — 50 % 곡선의 675 °C 위 · 130 °C 아래 마텐자이트 몫 · Ms 아래 베이나이트(교재 그림에 없다).
var WG_TTT_S = [[2.25, 230], [2.21, 250], [2.1, 270], [1.93, 290], [1.72, 310], [1.47, 330], [1.22, 350], [0.96, 370], [0.72, 390], [0.49, 410], [0.31, 430], [0.16, 450], [0.05, 470], [-0.04, 490], [-0.09, 510], [-0.11, 530], [-0.11, 540], [-0.1, 550], [-0.07, 560], [-0.0, 580], [0.13, 600], [0.33, 620], [0.6, 639], [0.85, 652], [1.1, 663], [1.35, 672], [1.6, 679], [1.85, 686], [2.1, 691], [2.35, 696], [2.6, 700], [2.85, 703], [3.1, 706], [3.35, 709], [3.6, 711], [3.85, 712], [4.1, 713], [4.35, 714], [4.6, 715], [4.85, 715], [4.95, 715]];
var WG_TTT_H = [[3.23, 225], [3.03, 255], [2.93, 265], [2.86, 275], [2.75, 285], [2.69, 295], [2.58, 305], [2.19, 345], [2.06, 355], [2.02, 365], [1.49, 405], [1.43, 415], [1.08, 445], [0.95, 455], [0.78, 475], [0.71, 485], [0.61, 495], [0.56, 505], [0.48, 515], [0.41, 530], [0.39, 540], [0.37, 550], [0.38, 560], [0.5, 593], [0.8, 621], [1.0, 636], [1.1, 640], [1.2, 646], [1.3, 651], [1.4, 655], [1.5, 659], [1.6, 664], [1.7, 665], [1.8, 668], [1.9, 671], [2.0, 673], [2.03, 674]];
var WG_TTT_F = [[4.75, 200], [4.56, 210], [4.28, 230], [3.99, 250], [3.69, 270], [3.41, 290], [3.13, 310], [2.86, 330], [2.61, 350], [2.35, 370], [2.11, 390], [1.87, 410], [1.64, 430], [1.43, 450], [1.24, 470], [1.06, 490], [0.91, 510], [0.79, 530], [0.75, 540], [0.72, 550], [0.72, 560], [0.78, 580], [0.92, 600], [1.1, 615], [1.35, 630], [1.6, 642], [1.85, 652], [2.1, 660], [2.35, 667], [2.6, 673], [2.85, 678], [3.1, 682], [3.35, 686], [3.6, 689], [3.85, 691], [4.1, 693], [4.35, 694], [4.6, 694], [4.95, 694]];
var WG_TTT_MS = 221, WG_TTT_M50 = 166, WG_TTT_M90 = 129, WG_TTT_NOSE = 540, WG_TTT_MF = [0.9, 0.5, 0], WG_TTT_NAMES = ['아직 오스테나이트', '변태 진행 중', '변태 완료', '마텐자이트 구역'], WG_TTT_PROD = ['펄라이트', '베이나이트'];
function wgTttInv(pts){   // (log t, T) 점 → T 오름차순(같은 T 는 첫 점만)의 {xs: T, ys: log t}
  var xs = [], ys = [];
  pts.forEach(function(q){ if(!xs.length || q[1] > xs[xs.length - 1]){ xs.push(q[1]); ys.push(q[0]); } });
  return {xs: xs, ys: ys};
}
var WG_TTT_INV = {s: wgTttInv(WG_TTT_S), h: wgTttInv(WG_TTT_H), f: wgTttInv(WG_TTT_F)};
function wgTttLt(k, T){ var c = WG_TTT_INV[k]; return wgInterp(c.xs, c.ys, T); }
function wgTttState(p){
  var T = p.Th, o = {ls: NaN, l5: NaN, lf: NaN, ts: NaN, t5: NaN, tf: NaN, f: 0, fM: 0, Mq: 1, prod: -1};
  if(T <= WG_TTT_MS){ o.reg = 3; o.fM = wgInterp([WG_TTT_M90, WG_TTT_M50, WG_TTT_MS], WG_TTT_MF, T); }
  else {
    o.ls = wgTttLt('s', T); o.l5 = wgTttLt('h', T); o.lf = wgTttLt('f', T);
    o.ts = Math.pow(10, o.ls); o.t5 = Math.pow(10, o.l5); o.tf = Math.pow(10, o.lf);
    o.f = p.lt <= o.ls ? 0 : p.lt >= o.lf ? 1 : wgPchip([o.ls, o.l5, o.lf], [0, 0.5, 1])(p.lt);
    o.reg = o.f <= 0 ? 0 : o.f >= 1 ? 2 : 1; o.Mq = 1 - o.f; o.prod = T >= WG_TTT_NOSE ? 0 : 1;
  }
  o.name = WG_TTT_NAMES[o.reg];
  return o;
}
function wgTSec(t){   // 초 → 글자: 1000 미만은 유효 세 자리 안쪽, 이상은 m × 10ⁿ
  if(!isFinite(t)) return '—';
  if(t < 1000) return wgN(t, t < 10 ? 2 : t < 100 ? 1 : 0);
  var e = Math.floor(Math.log10(t)), m = Math.round(t / Math.pow(10, e) * 10) / 10;
  if(m >= 10){ m = 1; e += 1; }
  return wgN(m, 1) + '×10' + String(e).split('').map(function(c){ return '⁰¹²³⁴⁵⁶⁷⁸⁹'.charAt(+c); }).join('');
}
function wgTttHold(p){
  var s = wgTttState(p), g = '', x0 = 70, x1 = 380, y0 = 40, y1 = 270, k = (y1 - y0) / 650, px = 450, i;
  function X(lt){ return x0 + (lt + 1) * (x1 - x0) / 6; } function Y(T){ return y1 - (T - 100) * k; }
  function pt(q){ return [X(q[0]), Y(q[1])]; }
  g += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  g += wgPoly(WG_TTT_S.map(pt), 'wg-ln wg-nofill wg-thick') + wgPoly(WG_TTT_F.map(pt), 'wg-ln wg-nofill wg-thick') + wgPoly(WG_TTT_H.map(pt), 'wg-bl wg-nofill wg-thin wg-dash');
  g += wgLine(x0, Y(727), x1, Y(727), 'wg-ax wg-dash') + wgLine(x0, Y(WG_TTT_MS), x1, Y(WG_TTT_MS), 'wg-ax wg-dash') + wgLine(x0, Y(WG_TTT_M50), x1, Y(WG_TTT_M50), 'wg-ax wg-thin wg-dash') + wgLine(x0, Y(WG_TTT_M90), x1, Y(WG_TTT_M90), 'wg-ax wg-thin wg-dash');
  g += wgS(x1 + 6, Y(727) + 5, '727 °C', 'start') + wgS(x1 + 6, Y(WG_TTT_MS) + 5, wgSub('M', 's'), 'start');
  g += wgPoly([[x0 + 2, Y(727)], [x0 + 2, Y(p.Th)], [X(p.lt), Y(p.Th)]], 'wg-hi wg-nofill wg-thick');
  if(s.reg !== 3) g += wgDot(X(s.ls), Y(p.Th), 4, 'wg-dot') + wgDot(X(s.lf), Y(p.Th), 4, 'wg-dot');
  // 곡선 이름(시작 · 완료 · A · P · B)은 곡선 · 점선 · 유지 경로 · 점을 피하는 자리를 둘레에서 고른다(점이 움직여 고정 자리는 겹쳤다)
  var tAv = wgPolyBoxes(WG_TTT_S.map(pt), 2).concat(wgPolyBoxes(WG_TTT_F.map(pt), 2), wgPolyBoxes(WG_TTT_H.map(pt), 2),
    wgSegBoxes([[x0, Y(727), x1, Y(727)], [x0, Y(WG_TTT_MS), x1, Y(WG_TTT_MS)], [x0, Y(WG_TTT_M50), x1, Y(WG_TTT_M50)], [x0, Y(WG_TTT_M90), x1, Y(WG_TTT_M90)]], 2),
    wgPolyBoxes([[x0 + 2, Y(727)], [x0 + 2, Y(p.Th)], [X(p.lt), Y(p.Th)]], 2), [wgBox(X(p.lt), Y(p.Th), 12)]), tLb = [], tLim = [x0 + 2, y0 + 2, x1 - 2, y1 - 2];
  if(s.reg !== 3) tAv.push(wgBox(X(s.ls), Y(p.Th), 8), wgBox(X(s.lf), Y(p.Th), 8));
  [[X(wgTttLt('s', 680)), Y(680), 36, [[-26, 0]], '시작', 'wg-sub wg-s'], [X(wgTttLt('f', 650)), Y(650), 36, [[26, 0]], '완료', 'wg-sub wg-s'],
   [X(0.3), Y(330), 14, [[0, 0]], 'A', 'wg-sub'], [X(3.6), Y(600), 14, [[0, 0]], 'P', 'wg-sub'], [X(3.9), Y(380), 14, [[0, 0]], 'B', 'wg-sub']].forEach(function(q){
    var r = wgSpot(q[0], q[1], q[2], wgRingCands(q[2], q[3]), tAv.concat(tLb), tLim);
    tLb.push(r.box); g += wgText(r.x, r.y, q[4], q[5]);
  });
  g += wgDot(X(p.lt), Y(p.Th), 5, 'wg-dothi') + wgDragH(X(p.lt), Y(p.Th), {dx: 'lt', dy: 'Th', ox: x0 + (x1 - x0) / 6, oy: y1 + 100 * k, sx: (x1 - x0) / 6, sy: k});
  for(i = -1; i <= 5; i++) g += wgLine(X(i), y1, X(i), y1 + 4, 'wg-ax') + wgText(X(i), y1 + 20, i === -1 ? '0.1' : i === 0 ? '1' : i === 1 ? '10' : '10<tspan dy="-6" font-size="72%">' + i + '</tspan>', 'wg-sub');
  g += wgTickLabels([200, 300, 400, 500, 600, 700].map(function(T){ return [Y(T), wgN(T, 0)]; }), x0 - 6) + wgText(x0, 26, 'T (°C)', 'wg-sub', 'start') + wgText(x1, y1 + 40, 't (s, 로그 눈금)', 'wg-sub', 'end');
  g += wgS(x0, y1 + 62, '점을 끌어 놓아도 됩니다 · 굵은 선 = 시작 · 완료, 파랑 점선 = 50 %', 'start');
  g += wgText(px, 36, s.name, 'wg-hit', 'start') + wgS(px, 66, 'T = ' + wgN(p.Th, 0) + ' °C, t = ' + wgTSec(Math.pow(10, p.lt)) + ' s', 'start');
  g += wgS(px, 92, '시작 ' + wgTSec(s.ts) + ' s', 'start') + wgS(px, 112, '50 % ' + wgTSec(s.t5) + ' s', 'start') + wgS(px, 132, '완료 ' + wgTSec(s.tf) + ' s', 'start');
  g += wgS(px, 162, s.reg === 3 ? '닿는 즉시 M ' + wgN(s.fM, 2) + ' (시간 무관)' : '변태한 몫 f = ' + wgN(s.f, 2), 'start') + wgS(px, 192, '담금질하면', 'start');
  [[s.prod < 0 ? '—' : WG_TTT_PROD[s.prod], s.f, 204, 'wg-area'], ['마텐자이트', s.Mq, 232, 'wg-blarea']].forEach(function(r){
    g += wgS(px, r[2] + 15, r[0], 'start') + '<rect x="' + (px + 78) + '" y="' + r[2] + '" width="' + (r[1] * 54).toFixed(1) + '" height="20" class="' + r[3] + '"/>' + wgS(px + 78 + r[1] * 54 + 6, r[2] + 15, wgN(r[1], 2), 'start');
  });
  return {svg: '<svg viewBox="0 0 640 346" role="img" aria-label="공석강 등온 변태도 위에서 유지 온도와 유지 시간을 정하면 변태 구역과 변태한 몫, 담금질 뒤 조직 몫이 바뀌는 그림">' + g + '</svg>',
    out: wgOut([['유지 온도', 'Th', p.Th, wgN(p.Th, 0), '°C'], ['유지 시간', 't', Math.pow(10, p.lt), wgTSec(Math.pow(10, p.lt)), 's'], ['구역', 'reg', s.reg, s.name, ''],
      ['시작 시각', 'ts', s.ts, wgTSec(s.ts), 's'], ['50 % 시각', 't5', s.t5, wgTSec(s.t5), 's'], ['완료 시각', 'tf', s.tf, wgTSec(s.tf), 's'],
      ['변태한 몫 f', 'f', s.f, wgN(s.f, 3), ''], ['담금질 뒤 마텐자이트', 'Mq', s.Mq, wgN(s.Mq, 3), '']])};
}
// ── 위젯 3배치 12종(2026-12-03, 조사 작업자의 동작 원형 vizres/try 를 옮김 — 사용자 「최소한의 노력으로 이해가 쉽게 · 인지부하 최소」).
//   *State 함수는 그림 없이 값만 내는 순수 식이라 파이썬 판(widgets.py)과 node 로 대조한다. 「먼저 예측」 단추는 선언 spec.predict 를 renderWidget 이 단다.
//   못 보는 것: 화면 배치 · 글자 겹침(브라우저 판정) · 사람 손 끌기 감각.
// 극점 끌기 — 표준 2차계 G(s) = ωn²/(s² + 2ζωn s + ωn²), 위쪽 극점 p = −σ + jωd. jω 점까지 긋는 두 벡터 길이 d₁ · d₂ 와 각 θ₁ · θ₂ 가 |G| = ωn²/(d₁d₂), ∠G = −(θ₁ + θ₂).
//   ω ≥ 0 이면 θ₁ + θ₂ ∈ [0°, 180°) 라 위상을 감아 돌릴 일이 없다. σ · ωd > 0 이라 ζ < 1(복소극점)만 다룬다.
function wgPoleState(p){
  var wn = Math.sqrt(p.sigma * p.sigma + p.wd * p.wd), z = p.sigma / wn;
  var d1 = Math.sqrt(p.sigma * p.sigma + (p.w - p.wd) * (p.w - p.wd)), d2 = Math.sqrt(p.sigma * p.sigma + (p.w + p.wd) * (p.w + p.wd));
  var a1 = Math.atan2(p.w - p.wd, p.sigma) * 180 / Math.PI, a2 = Math.atan2(p.w + p.wd, p.sigma) * 180 / Math.PI, mag = wn * wn / (d1 * d2);
  return {wn: wn, z: z, os: 100 * Math.exp(-z * Math.PI / Math.sqrt(1 - z * z)), tp: Math.PI / p.wd, ts: 4 / p.sigma, d1: d1, d2: d2, a1: a1, a2: a2, mag: mag, db: 20 * Math.log10(mag), ph: -(a1 + a2)};
}
function wgPoleDrag(p){
  var s = wgPoleState(p), g = '', i, P = p.pmax, k = 140 / P, cx = 30 + P * k, cy = 164;   // s 평면: Re −P ~ 0.25P, Im ±P 를 같은 축척으로(ζ 선의 각이 그대로 보이게)
  function X(re){ return cx + re * k; } function Y(im){ return cy - im * k; }
  var xl = X(-P), xr = X(0.25 * P), px = X(-p.sigma), py = Y(p.wd);
  g += '<rect x="' + xl.toFixed(1) + '" y="' + Y(P).toFixed(1) + '" width="' + (xr - xl).toFixed(1) + '" height="' + (2 * P * k).toFixed(1) + '" class="wg-ax"/>' + wgLine(xl, cy, xr, cy, 'wg-ax') + wgLine(cx, Y(P), cx, Y(-P), 'wg-ax');
  g += wgS(xl + 4, Y(P) + 16, 's 평면', 'start') + wgS(xr - 3, Y(-P) - 6, '불안정', 'end') + wgText(xl, Y(-P) + 20, wgT(-P), 'wg-sub', 'start') + wgText(cx, Y(-P) + 20, '0', 'wg-sub') + wgText(cx + 4, Y(P) + 16, 'j' + wgT(P), 'wg-sub', 'start');
  g += wgLine(cx, cy, px, py, 'wg-ax wg-dash') + wgLine(cx, cy, px, Y(-p.wd), 'wg-ax wg-dash');
  if(p.w <= P){
    // jω 이름은 고리 · 두 벡터 · 틀 위아래 변 · 실축과 안 겹치는 자리(wgSpot) — 오른쪽 9 px 고정이면 w = P 에서 틀 윗변, σ 가 작으면 고리에 얹혔다(2026-12-04 G2C-CRIT-028 wgoverlap 12)
    var jy = Y(p.w), jAv = wgSegBoxes([[px, py, cx, jy], [px, Y(-p.wd), cx, jy], [xl, Y(P), xr, Y(P)], [xl, Y(-P), xr, Y(-P)], [xl, cy, xr, cy], [cx, Y(P), cx, Y(-P)], [xr, Y(P), xr, Y(-P)]], 2).concat([[cx - 7, jy - 7, cx + 7, jy + 7], [cx + 2, Y(P) + 2, cx + 6 + 9 * ('j' + wgT(P)).length, Y(P) + 21], [xr - 46, Y(-P) - 19, xr - 1, Y(-P) - 2]]);   // 고리 · 윗변 jP 눈금 이름 · 「불안정」
    var jl = wgSpot(cx, jy, 18, wgRingCands(18, [[22, 0], [22, 16], [22, -16], [-22, -16], [-22, 16]]), jAv, null, [xl + 2, Y(P) + 2, xr - 2, Y(-P) - 2]);
    g += wgLine(px, py, cx, jy, 'wg-hi') + wgLine(px, Y(-p.wd), cx, jy, 'wg-hi') + '<circle cx="' + cx.toFixed(1) + '" cy="' + jy.toFixed(1) + '" r="5" class="wg-hi wg-nofill"/>' + wgText(jl.x, jl.y, 'jω', 'wg-hit');
  }
  g += '<circle cx="' + px.toFixed(1) + '" cy="' + Y(-p.wd).toFixed(1) + '" r="5" class="wg-bl wg-nofill"/>' + wgDot(px, py, 5, 'wg-comp');
  g += wgS(Math.max(xl + 4, px - 4), Math.max(Y(P) + 34, py - 14), 'p = −' + wgT(p.sigma) + ' + j' + wgT(p.wd), 'start');
  // 계단응답(오른쪽 위) — 가로는 정착시간의 1.8 배와 첫 봉우리의 1.6 배 가운데 긴 쪽(ω_d→0 폭주 방지 상한 4.5 T_s)
  var tx0 = 290, tx1 = 620, ty0 = 150, tyt = 46, tmax = Math.max(1.8 * s.ts, Math.min(1.6 * s.tp, 4.5 * s.ts)), ymx = 1.15 + Math.max(0.1, s.os / 100), yp = [], eu = [], el = [];
  function TX(t){ return tx0 + t / tmax * (tx1 - tx0); } function TY(v){ return ty0 - v / ymx * (ty0 - tyt); }
  for(i = 0; i <= 240; i++){
    var t = tmax * i / 240, e = Math.exp(-p.sigma * t), ev = e / Math.sqrt(1 - s.z * s.z);
    yp.push([TX(t), TY(1 - e * (Math.cos(p.wd * t) + p.sigma / p.wd * Math.sin(p.wd * t)))]); eu.push([TX(t), TY(Math.min(ymx, 1 + ev))]); el.push([TX(t), TY(Math.max(0, 1 - ev))]);
  }
  g += wgArrow(tx0, ty0, tx1 + 10, ty0, 'wg-ax') + wgArrow(tx0, ty0, tx0, tyt - 10, 'wg-ax') + wgLine(tx0, TY(1), tx1, TY(1), 'wg-ax wg-dash') + wgText(tx0 - 6, TY(1) + 5, '1', 'wg-sub', 'end');
  // 제목은 그림 윗변(tyt) 위 24 px 에 따로 — 포락선이 ymx 에서 잘려 윗변에 붙고, 봉우리 Tp 이름이 그 아래 6 px 까지 올라와 겹쳤다. t (s) 는 축 끝 위로 — 아래에 두면 마지막 눈금 숫자와 겹쳤다(2026-12-04)
  g += wgS(tx0 + 8, tyt - 24, '계단응답 y(t), 점선 = 포락선', 'start') + wgS(tx1 + 10, ty0 - 7, 't (s)', 'end');
  var tk = wgNice(tmax / 4);
  for(i = 1; i * tk <= tmax * 1.001; i++) g += wgLine(TX(i * tk), ty0, TX(i * tk), ty0 + 4, 'wg-ax') + wgS(TX(i * tk), ty0 + 18, wgT(i * tk));
  g += wgPoly(eu, 'wg-ax wg-dash') + wgPoly(el, 'wg-ax wg-dash') + wgPoly(yp, 'wg-bl wg-nofill wg-thick');
  g += wgLine(TX(s.ts), ty0, TX(s.ts), TY(1), 'wg-hi wg-dash') + wgSH(TX(s.ts) + 4, TY(1) + 18, wgSub('T', 's'), 'start');
  if(s.tp <= tmax) g += wgDot(TX(s.tp), TY(1 + s.os / 100), 4.5, 'wg-dothi') + wgSH(TX(s.tp) + 7, TY(1 + s.os / 100) - 6, wgSub('T', 'p'), 'start');
  // Bode 크기 · 위상(오른쪽 아래) — 가로 ω 는 P/24 ~ 8P 로그, 세로 dB 상한은 공진 봉우리에 맞춰 확장
  var lw0 = Math.log10(P / 24), lw1 = Math.log10(8 * P), my0 = 182, my1 = 262, py0 = 292, py1 = 370;
  var peakDb = s.z < Math.SQRT1_2 ? 20 * Math.log10(1 / (2 * s.z * Math.sqrt(1 - s.z * s.z))) : 0;
  var dbTop = Math.max(20, Math.ceil((Math.max(peakDb, s.db) + 4) / 20) * 20), dbBot = -60;
  function BX(w){ return tx0 + (Math.log10(w) - lw0) / (lw1 - lw0) * (tx1 - tx0); }
  function MY(db){ return my1 - (Math.max(dbBot, Math.min(dbTop, db)) - dbBot) / (dbTop - dbBot) * (my1 - my0); } function PY(d){ return py0 - d / 180 * (py1 - py0); }
  function G(w){ var a = Math.sqrt(p.sigma * p.sigma + (w - p.wd) * (w - p.wd)), b = Math.sqrt(p.sigma * p.sigma + (w + p.wd) * (w + p.wd)); return [20 * Math.log10(s.wn * s.wn / (a * b)), -(Math.atan2(w - p.wd, p.sigma) + Math.atan2(w + p.wd, p.sigma)) * 180 / Math.PI]; }
  g += '<rect x="' + tx0 + '" y="' + my0 + '" width="' + (tx1 - tx0) + '" height="' + (my1 - my0) + '" class="wg-ax"/><rect x="' + tx0 + '" y="' + py0 + '" width="' + (tx1 - tx0) + '" height="' + (py1 - py0) + '" class="wg-ax"/>';
  for(i = Math.ceil(lw0); i <= Math.floor(lw1); i++) g += wgLine(BX(Math.pow(10, i)), my0, BX(Math.pow(10, i)), my1, 'wg-ax wg-dash wg-thin') + wgLine(BX(Math.pow(10, i)), py0, BX(Math.pow(10, i)), py1, 'wg-ax wg-dash wg-thin') + wgS(BX(Math.pow(10, i)), py1 + 16, wgT(Math.pow(10, i)));
  var dbStep = dbTop > 20 ? 40 : 20;
  for(i = dbBot; i <= dbTop; i += dbStep) g += wgS(tx0 - 5, MY(i) + 4, wgN(i, 0), 'end');
  [0, -90, -180].forEach(function(d){ g += wgS(tx0 - 5, PY(d) + 4, wgN(d, 0), 'end'); });
  g += wgLine(tx0, MY(0), tx1, MY(0), 'wg-ax wg-thin') + wgLine(tx0, PY(-90), tx1, PY(-90), 'wg-ax wg-thin');
  var bm = [], bp = [];
  for(i = 0; i <= 240; i++){ var ww = Math.pow(10, lw0 + (lw1 - lw0) * i / 240), gv = G(ww); bm.push([BX(ww), MY(gv[0])]); bp.push([BX(ww), PY(gv[1])]); }
  var asy = wgClipRect([[tx0, MY(0)], [BX(s.wn), MY(0)], [tx1, MY(-40 * Math.log10(8 * P / s.wn))]], tx0, my0, tx1, my1).map(function(r){ return wgPoly(r, 'wg-ax wg-dash'); }).join('');
  g += wgClipBox(tx0, my0, tx1 - tx0, my1 - my0, asy + wgPoly(bm, 'wg-bl wg-nofill wg-thick')) + wgPoly(bp, 'wg-bl wg-nofill wg-thick');
  g += wgS(tx0 + 6, my0 + 15, '|G(jω)| dB, 점선 = 점근선', 'start') + wgS(tx0 + 6, py0 + 15, '∠G(jω) °', 'start') + wgS(tx1, py1 + 35, 'ω (rad/s, 로그)', 'end');
  if(p.w >= P / 24 && p.w <= 8 * P) g += wgLine(BX(p.w), my0, BX(p.w), py1, 'wg-hi wg-dash') + wgDot(BX(p.w), MY(s.db), 4.5, 'wg-dothi') + wgDot(BX(p.w), PY(s.ph), 4.5, 'wg-dothi');
  g += wgMathLine(30, 352, ['|G| = ', [wgSub('ω', 'n') + '²', 'd₁d₂']], 'wg-sub wg-s', 'start') + wgS(30, 378, '∠G = −(θ₁ + θ₂)', 'start');
  g += wgDragH(px, py, {dx: 'sigma', dy: 'wd', ox: cx, oy: cy, sx: -k, sy: k});
  return {svg: '<svg viewBox="0 0 640 409" role="img" aria-label="s 평면의 켤레 극점과 jω 점까지의 벡터, 같은 극점의 계단응답과 보드 선도">' + g + '</svg>',
    out: wgOut([['ω<sub>n</sub>', 'wn', s.wn, wgN(s.wn, 2), 'rad/s'], ['ζ', 'zeta', s.z, wgN(s.z, 3), ''], ['%OS', 'os', s.os, wgN(s.os, 1), '%'], ['T<sub>p</sub>', 'tp', s.tp, wgN(s.tp, 3), 's'],
      ['T<sub>s</sub>(2 %)', 'ts', s.ts, wgN(s.ts, 2), 's'], ['d<sub>1</sub>', 'd1', s.d1, wgN(s.d1, 2), ''], ['d<sub>2</sub>', 'd2', s.d2, wgN(s.d2, 2), ''], ['|G(jω)|', 'db', s.db, wgN(s.db, 1), 'dB'], ['∠G(jω)', 'ph', s.ph, wgN(s.ph, 1), '°']])};
}
// 2자유도 진동 모드와 맥놀이 — 벽–k–m₁–k₂–m₂–k–벽, 두 질량 같음. ω₁ = √(k/m) (같은 방향, 가운데 스프링 안 늘어남), ω₂ = √((k + 2k₂)/m) (반대 방향).
//   x₁(0) = 1, x₂(0) = 0 의 실제 운동은 두 모드의 합이고, 에너지는 π/Δω 마다 한 질량에서 다른 질량으로 넘어간다.
//   가로 창은 4π/Δω(한 번 갔다 돌아오는 시간), 너무 길면 1차 모드 40 주기(80π/ω₁)에서 자른다 — 곡선이 뭉개지지 않는 길이(고른 값).
function wgModesState(p){
  var w1 = Math.sqrt(p.k / p.m), w2 = Math.sqrt((p.k + 2 * p.k2) / p.m), dw = w2 - w1, Tw = Math.min(4 * Math.PI / dw, 80 * Math.PI / w1), t = p.t * Tw;
  return {w1: w1, w2: w2, dw: dw, Tw: Tw, t: t, x1: 0.5 * (Math.cos(w1 * t) + Math.cos(w2 * t)), x2: 0.5 * (Math.cos(w1 * t) - Math.cos(w2 * t)), tx: Math.PI / dw, tb: 2 * Math.PI / dw};
}
function wgZig(x1, x2, y, cls){ var n = 10, pts = [[x1, y], [x1 + 5, y]], dx = (x2 - x1 - 10) / n, i; for(i = 0; i < n; i++) pts.push([x1 + 5 + dx * (i + 0.5), y + (i % 2 ? 6 : -6)]); pts.push([x2 - 5, y], [x2, y]); return wgPoly(pts, cls + ' wg-nofill'); }
function wgTwoMassModes(p){
  var s = wgModesState(p), g = '', mw = 24, SC = 34, wl = 24, wr = 300, e1 = 112, e2 = 212, tx0 = 330, tx1 = 625, i;
  function f1(t){ var v = 0.5 * Math.cos(s.w1 * t); return [v, v]; } function f2(t){ var v = 0.5 * Math.cos(s.w2 * t); return [v, -v]; }
  function f3(t){ return [0.5 * (Math.cos(s.w1 * t) + Math.cos(s.w2 * t)), 0.5 * (Math.cos(s.w1 * t) - Math.cos(s.w2 * t))]; }
  [[f1, '① 1차 모드만, ω₁ = ' + wgN(s.w1, 2) + ' rad/s', '같은 방향, 가운데 스프링 안 늘어남'], [f2, '② 2차 모드만, ω₂ = ' + wgN(s.w2, 2) + ' rad/s', '반대 방향, 가운데가 마디'],
   [f3, '③ ① + ② = 실제 운동', 'x₁(0) = 1, x₂(0) = 0, 에너지가 오간다']].forEach(function(r, j){
    var yc = 70 + j * 118, v = r[0](s.t), X1 = e1 + v[0] * SC, X2 = e2 + v[1] * SC, tr1 = [], tr2 = [], eu = [], ed = [];
    g += wgText(wl, yc - 42, r[1], 'wg-t wg-s', 'start') + wgS(wl, yc - 24, r[2], 'start');
    g += wgLine(wl, yc - 16, wl, yc + 16, 'wg-ink wg-thick') + wgLine(wr, yc - 16, wr, yc + 16, 'wg-ink wg-thick');
    g += wgZig(wl, X1 - mw / 2, yc, 'wg-ln') + wgZig(X1 + mw / 2, X2 - mw / 2, yc, 'wg-hi') + wgZig(X2 + mw / 2, wr, yc, 'wg-ln');
    g += '<rect x="' + (X1 - mw / 2).toFixed(1) + '" y="' + (yc - mw / 2) + '" width="' + mw + '" height="' + mw + '" class="wg-beam"/><rect x="' + (X2 - mw / 2).toFixed(1) + '" y="' + (yc - mw / 2) + '" width="' + mw + '" height="' + mw + '" class="wg-beam"/>';
    g += wgS(X1, yc + 5, wgSub('m', '1')) + wgS(X2, yc + 5, wgSub('m', '2')) + wgLine(e1, yc + 16, e1, yc + 24, 'wg-ax') + wgLine(e2, yc + 16, e2, yc + 24, 'wg-ax');
    g += wgSH((X1 + X2) / 2, yc + 38, '가운데 늘음 ' + wgN(v[1] - v[0], 2));
    function TX(t){ return tx0 + t / s.Tw * (tx1 - tx0); } function TY(u){ return yc - u * 38; }
    for(i = 0; i <= 300; i++){ var t = s.Tw * i / 300, q = r[0](t); tr1.push([TX(t), TY(q[0])]); tr2.push([TX(t), TY(q[1])]); if(j === 2){ var en = Math.abs(Math.cos(s.dw * t / 2)); eu.push([TX(t), TY(en)]); ed.push([TX(t), TY(-en)]); } }
    g += wgLine(tx0, yc, tx1, yc, 'wg-ax wg-thin') + (j === 2 ? wgPoly(eu, 'wg-ax wg-dash') + wgPoly(ed, 'wg-ax wg-dash') : '') + wgPoly(tr1, 'wg-hi wg-nofill') + wgPoly(tr2, 'wg-bl wg-nofill wg-dash');
    g += wgLine(TX(s.t), yc - 44, TX(s.t), yc + 44, 'wg-ink wg-thin') + wgDot(TX(s.t), TY(v[0]), 4, 'wg-dothi') + '<circle cx="' + TX(s.t).toFixed(1) + '" cy="' + TY(v[1]).toFixed(1) + '" r="4" class="wg-bl wg-nofill"/>';
  });
  g += wgS(tx1, 392, '실선 = x₁, 점선 = x₂, x₁(0) = 1 기준', 'end') + wgS(tx1, 26, '0 ~ ' + wgN(s.Tw, 2) + ' s', 'end');
  return {svg: '<svg viewBox="0 0 640 400" role="img" aria-label="두 질량 세 스프링 계의 1차 모드, 2차 모드, 둘을 더한 실제 운동과 그 시간 곡선">' + g + '</svg>',
    out: wgOut([['ω<sub>1</sub>', 'w1', s.w1, wgN(s.w1, 2), 'rad/s'], ['ω<sub>2</sub>', 'w2', s.w2, wgN(s.w2, 2), 'rad/s'], ['Δω', 'dw', s.dw, wgN(s.dw, 3), 'rad/s'], ['에너지가 넘어가는 시간 ' + wgFracHtml('π', 'Δω'), 'tx', s.tx, wgN(s.tx, 3), 's'],
      ['맥놀이 주기 ' + wgFracHtml('2π', 'Δω'), 'tb', s.tb, wgN(s.tb, 3), 's'], ['t', 't', s.t, wgN(s.t, 3), 's'], ['x<sub>1</sub>', 'x1', s.x1, wgN(s.x1, 3), ''], ['x<sub>2</sub>', 'x2', s.x2, wgN(s.x2, 3), '']])};
}
// 미끄러지며 구르는 바퀴의 순간중심 — 미끄럼 비율 s 로 ω = v_C(1 − s)/R. s = 0 이면 순수 구름(IC = 접점), s > 0 이면 접점이 앞으로 미끄러지고(v_P = s·v_C)
//   IC 가 바닥 아래로, s < 0 이면 헛돌아 IC 가 바퀴 안으로 올라온다. 접점 가속도 a_P = ω²R 는 a_C = 0 · α = 0 가정(중심 쪽).
var WG_SLIP_IC = ['접점', '바닥 아래', '접점 위(바퀴 안)', '없음(순수 병진)'];
function wgSlipState(p){
  var om = p.vC * (1 - p.s) / p.R, yic = om > 1e-9 ? p.vC / om : NaN;
  return {om: om, yic: yic, vtop: p.vC + om * p.R, vP: p.vC - om * p.R, aP: om * om * p.R, side: !isFinite(yic) ? 3 : Math.abs(yic - p.R) < 1e-9 ? 0 : yic > p.R ? 1 : 2};
}
function wgRollingSlip(p){
  var s = wgSlipState(p), g = '', Rp = 80, k = Rp / p.R, cx = 160, Y0 = 250, cy = Y0 - Rp, vk = 40 / p.vC, i, tx = 360;
  g += wgLine(20, Y0, 330, Y0, 'wg-ink wg-thick');
  for(i = 0; i < 16; i++) g += wgLine(28 + i * 19, Y0, 20 + i * 19, Y0 + 9, 'wg-ax wg-thin');
  g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + Rp + '" class="wg-beam"/>' + wgLine(cx - Rp, cy, cx + Rp, cy, 'wg-ax wg-thin') + wgLine(cx, cy - Rp, cx, cy + Rp, 'wg-ax wg-thin');
  var pts = [['맨 위', 0, -1], ['앞', 1, 0], ['뒤', -1, 0], ['접점', 0, 1]].map(function(q){ var rx = q[1] * p.R, ry = -q[2] * p.R; return {n: q[0], sx: cx + q[1] * Rp, sy: cy + q[2] * Rp, vx: p.vC + s.om * ry, vy: -s.om * rx}; });
  var icY = isFinite(s.yic) ? cy + s.yic * k : NaN, body = '';
  if(isFinite(icY)) pts.forEach(function(q){ body += wgLine(cx, icY, q.sx, q.sy, 'wg-sq'); });
  if(isFinite(icY) && icY < 318){
    var icLabY = icY < Y0 - 16 ? Math.max(22, icY + 5) : Math.max(icY + 5, Y0 + 26);
    body += wgPolygon([[cx, icY - 8], [cx + 8, icY], [cx, icY + 8], [cx - 8, icY]], 'wg-dot') + wgS(cx - 12, icLabY, '순간중심 IC', 'end');
  }
  g += wgClipBox(0, 0, 340, 330, body);
  pts.forEach(function(q){
    var ex = q.sx + q.vx * vk, ey = q.sy - q.vy * vk, L = Math.sqrt(q.vx * q.vx + q.vy * q.vy), cls = q.n === '접점' ? 'wg-hi wg-thick' : 'wg-bl';
    g += L * vk > 4 ? wgArrow(q.sx, q.sy, ex, ey, cls) : '';
    g += wgDot(q.sx, q.sy, 3.5, 'wg-dot');
    var lx = q.n === '뒤' ? q.sx - 8 : Math.max(ex, q.sx) + 8, ly = q.n === '맨 위' ? ey - 10 : q.n === '접점' ? Y0 + 22 : q.n === '앞' ? ey + 18 : q.sy - 10;
    g += (q.n === '접점' ? wgSH : wgS)(lx, ly, q.n + ' ' + wgN(L, 2), q.n === '뒤' ? 'end' : 'start');
  });
  g += wgArrow(cx, cy, cx + p.vC * vk, cy, 'wg-ink') + wgS(cx + 6, cy - 8, wgSub('v', 'C'), 'start');
  if(p.acc){ var amax = Math.pow(1.6 * p.vC / p.R, 2) * p.R, ak = 70 / amax; g += wgArrow(cx, Y0, cx, Y0 - s.aP * ak, 'wg-ink wg-thick') + wgS(cx - 10, Y0 - s.aP * ak / 2, wgSub('a', 'P') + '<tspan dy="-4"> = ω²R</tspan>', 'end'); }
  g += wgS(tx, 34, '굵은 화살 = 접점 속도(0 이면 구름)', 'start') + wgS(tx, 56, '가는 화살 = 다른 점 속도 (m/s)', 'start') + wgS(tx, 78, '점선 = IC 에서 그은 선', 'start') + wgS(tx, 100, '속도는 그 점선에 수직', 'start');
  g += wgMathLine(tx, 140, ['ω = ', [wgSub('v', 'C') + '(1 − s)', 'R'], ' = ' + wgN(s.om, 2)], 'wg-hit wg-s', 'start') + wgS(tx, 168, '접점 = s' + wgSub('v', 'C') + '<tspan dy="-4"> = ' + wgN(s.vP, 2) + '</tspan>', 'start');
  g += wgS(tx, 188, '맨 위 = ' + wgSub('v', 'C') + '<tspan dy="-4"> + ωR = ' + wgN(s.vtop, 2) + '</tspan>', 'start') + wgS(tx, 212, 'IC: ' + WG_SLIP_IC[s.side], 'start') + (isFinite(s.yic) ? wgS(tx, 232, '중심 아래 ' + wgN(s.yic, 3) + ' m', 'start') : '');
  return {svg: '<svg viewBox="0 0 640 330" role="img" aria-label="미끄럼 비율에 따라 바퀴 네 점의 속도와 순간중심 자리가 바뀌는 그림">' + g + '</svg>',
    out: wgOut([['ω', 'om', s.om, wgN(s.om, 2), 'rad/s'], ['IC 자리', 'side', s.side, WG_SLIP_IC[s.side], ''], ['중심에서 IC 까지', 'yic', s.yic, isFinite(s.yic) ? wgN(s.yic, 3) : '—', isFinite(s.yic) ? 'm' : ''],
      ['접점 속도', 'vP', s.vP, wgN(s.vP, 2), 'm/s'], ['맨 위 속도', 'vtop', s.vtop, wgN(s.vtop, 2), 'm/s'], ['접점 가속도', 'aP', s.aP, wgN(s.aP, 2), 'm/s²']])};
}
// 세 겹 평면 벽 — 정상 1차원 · 접촉저항 없음. R″ᵢ = Lᵢ/kᵢ, q″ = (T₁ − T₄)/ΣR″, 층마다 ΔTᵢ = q″R″ᵢ — 온도가 떨어진 몫 = 저항이 차지한 몫. 두께 L 은 mm.
function wgWallState(p){
  var L = [p.L1, p.L2, p.L3].map(function(v){ return v / 1000; }), kk = [p.k1, p.k2, p.k3], R = L.map(function(l, i){ return l / kk[i]; }), Rt = R[0] + R[1] + R[2], q = (p.Th - p.Tc) / Rt, T = [p.Th], i, big = 0;
  for(i = 0; i < 3; i++){ T.push(T[i] - q * R[i]); if(R[i] > R[big] * (1 + 1e-9)) big = i; }
  return {R: R, Rt: Rt, q: q, T: T, big: big, dT: [T[0] - T[1], T[1] - T[2], T[2] - T[3]]};
}
function wgWallBig(p){ var s = wgWallState(p), m = Math.max(s.R[0], s.R[1], s.R[2]); return [0, 1, 2].filter(function(i){ return s.R[i] >= m * (1 - 1e-9); }); }   // 저항이 가장 큰 층(같으면 모두)
function wgCompositeWall(p){
  var s = wgWallState(p), g = '', x0 = 70, x1 = 610, Lt = p.L1 + p.L2 + p.L3, xs = [x0], i, rev = !!p.rev, big = wgWallBig(p), cls = ['wg-el', 'wg-beam', 'wg-el'];
  [p.L1, p.L2, p.L3].forEach(function(l){ xs.push(xs[xs.length - 1] + (x1 - x0) * l / Lt); });
  var lo = Math.min(p.Th, p.Tc), hi = Math.max(p.Th, p.Tc), pad = Math.max(5, (hi - lo) * 0.08), ya = 76, yb = 226;
  function TY(T){ return yb - (T - lo + pad) / (hi - lo + 2 * pad) * (yb - ya); }
  for(i = 0; i < 3; i++){
    g += '<rect x="' + xs[i].toFixed(1) + '" y="20" width="' + (xs[i + 1] - xs[i]).toFixed(1) + '" height="30" class="' + cls[i] + '"/>';
    g += wgS((xs[i] + xs[i + 1]) / 2, 40, xs[i + 1] - xs[i] > 70 ? (i + 1) + '층 ' + wgT([p.L1, p.L2, p.L3][i]) + ' mm' : String(i + 1));
  }
  xs.forEach(function(x){ g += wgLine(x, 50, x, yb, 'wg-sq'); });
  var st = wgNice((hi - lo + 2 * pad) / 4), tv;
  for(tv = Math.ceil((lo - pad) / st) * st; tv <= hi + pad; tv += st) g += wgS(x0 - 6, TY(tv) + 4, wgN(tv, 0), 'end');
  g += wgS(x0 - 6, ya - 10, 'T (°C)', 'end') + wgLine(x0, yb, x1, yb, 'wg-ax');
  for(i = 0; i < 3; i++) g += wgLine(xs[i], TY(s.T[i]), xs[i + 1], TY(s.T[i + 1]), 'wg-ln wg-thick');
  // T₁~T₄ 이름은 온도선 · 경계선 · 점 · 앞서 놓은 이름 · ΔT 줄과 안 겹치는 자리(wgSpot) — 점 옆 고정이면 얇은 층(10 mm 단열재)에서
  //   T₁ · T₂ 가, T₄ 가 T₁ 보다 높으면 T₃ · T₄ 가 겹쳤다(2026-12-04 G2C-CRIT-028 wgoverlap). 폭은 13 px 글자 숫자 한 자 7.5 + T₁ 머리 16 어림.
  var tAv = wgSegBoxes(xs.map(function(x){ return [x, 50, x, yb]; }), 1.5), dts = [];
  for(i = 0; i < 3; i++) tAv = tAv.concat(wgSegBoxes([[xs[i], TY(s.T[i]), xs[i + 1], TY(s.T[i + 1])]], 2.5));
  s.T.forEach(function(T, j){ tAv.push([xs[j] - 6, TY(T) - 6, xs[j] + 6, TY(T) + 6]); });
  if(rev) for(i = 0; i < 3; i++){ dts.push('ΔT ' + wgN(s.dT[i], 1)); tAv.push(wgBox((xs[i] + xs[i + 1]) / 2, yb - 13, dts[i].length * 7.5)); }
  s.T.forEach(function(T, j){
    var txt = wgN(T, 1), w = 16 + txt.length * 7.5, sd = j === 3 ? -1 : 1, d = w / 2 + 8, pre = [];
    // 먼저 써 볼 자리: 점 옆 위 · 아래를 가까운 쪽부터, 그다음 같은 쪽으로 40 · 80 px 더, 가까운 순 — 얇은 층 둘이 붙으면 둘레 고리만으로는 빈자리가 없었다(L₁ 300 mm 에서 T₃ · T₄)
    [-14, 18, -32, 36, -50, 54, -68].forEach(function(dy){ [sd * d, -sd * d, sd * (d + 40), sd * (d + 80)].forEach(function(dx){ pre.push([dx, dy]); }); }); pre.sort(function(u, v){ return Math.hypot(u[0], u[1]) - Math.hypot(v[0], v[1]); });
    var sp = wgSpot(xs[j], TY(T), w, wgRingCands(w, pre), tAv, null, [x0 + 1, 54, 638, yb - 1]);
    tAv.push(sp.box);
    g += wgDot(xs[j], TY(T), 4.5, 'wg-dot') + wgText(sp.x, sp.y, wgSub('T', String(j + 1)) + '<tspan dy="-4"> ' + txt + '</tspan>', 'wg-t wg-s');
  });
  if(rev) for(i = 0; i < 3; i++) g += (big.indexOf(i) >= 0 ? wgSH : wgS)((xs[i] + xs[i + 1]) / 2, yb - 8, dts[i]);
  var acc = x0;
  g += wgMathLine(x0, 254, ['열저항 R″ = ', ['L', 'k'], ' — 막대 폭 ∝ 저항(직렬 회로)'], 'wg-sub wg-s', 'start');
  for(i = 0; i < 3; i++){ var w = (x1 - x0) * s.R[i] / s.Rt; g += '<rect x="' + acc.toFixed(1) + '" y="262" width="' + w.toFixed(1) + '" height="26" class="' + cls[i] + '"/>' + (w > 90 ? wgS(acc + w / 2, 280, (i + 1) + '층 ' + wgN(s.R[i], 3)) : ''); acc += w; }
  if(rev) g += wgS(x0, 310, 'ΣR″ = ' + wgN(s.Rt, 3) + ' m²·K/W', 'start') + wgS(x1, 310, 'q″ = ' + wgN(s.q, 1) + ' W/m²', 'end');
  return {svg: '<svg viewBox="0 0 640 320" role="img" aria-label="세 겹 벽의 실제 두께, 온도 분포, 층별 열저항 막대">' + g + '</svg>',
    out: wgOut([['q″', 'q', s.q, wgN(s.q, 1), 'W/m²'], ['ΣR″', 'Rt', s.Rt, wgN(s.Rt, 4), 'm²·K/W'], ['T<sub>2</sub>', 'T2', s.T[1], wgN(s.T[1], 1), '°C'], ['T<sub>3</sub>', 'T3', s.T[2], wgN(s.T[2], 1), '°C'],
      ['ΔT<sub>1</sub>', 'dT1', s.dT[0], wgN(s.dT[0], 1), 'K'], ['ΔT<sub>2</sub>', 'dT2', s.dT[1], wgN(s.dT[1], 1), 'K'], ['ΔT<sub>3</sub>', 'dT3', s.dT[2], wgN(s.dT[2], 1), 'K']])};
}
// 증기표를 펴기 전에 — P · v 로 영역 고르기. 포화 v_f · v_g 는 증기표 A-5 마디(WG_STEAM.sat) 사이를 log P–log v 직선으로, T_sat 은 log P 에 직선으로 잇는다.
//   v < v_f 면 압축액, v_f ≤ v ≤ v_g 면 포화 혼합물(x = (v − v_f)/(v_g − v_f)), v > v_g 면 과열증기. P 끝 20 MPa 는 임계압 22.064 MPa 아래라 돔이 늘 있다.
var WG_STEAM_REG = ['압축액', '포화 혼합물', '과열증기'];
function wgSatLog(P){
  var S = WG_STEAM.sat, n = S.P.length, i = 1;
  while(i < n - 1 && P > S.P[i]) i++;
  var a = i - 1, t = (Math.log(P) - Math.log(S.P[a])) / (Math.log(S.P[i]) - Math.log(S.P[a]));
  function g(c){ return Math.exp(Math.log(S[c][a]) + (Math.log(S[c][i]) - Math.log(S[c][a])) * t); }
  return {vf: g('vf'), vg: g('vg'), T: S.T[a] + (S.T[i] - S.T[a]) * t};
}
function wgSteamState(p){ var P = Math.pow(10, p.lp), v = Math.pow(10, p.lv), s = wgSatLog(P), reg = v < s.vf ? 0 : v > s.vg ? 2 : 1; return {P: P, v: v, T: s.T, vf: s.vf, vg: s.vg, reg: reg, x: reg === 1 ? (v - s.vf) / (s.vg - s.vf) : NaN}; }
function wgSteamRegion(p){
  var s = wgSteamState(p), g = '', x0 = 70, x1 = 620, y0 = 20, y1 = 286, v0 = -3.4, v1 = 2.5, p0 = 0.7, p1 = 4.5, S = WG_STEAM.sat, kx = (x1 - x0) / (v1 - v0), ky = (y1 - y0) / (p1 - p0);
  function X(lv){ return x0 + (lv - v0) * kx; } function Y(lp){ return y1 - (lp - p0) * ky; }
  var liq = S.P.map(function(P, i){ return [X(Math.log10(S.vf[i])), Y(Math.log10(P))]; }), vap = S.P.map(function(P, i){ return [X(Math.log10(S.vg[i])), Y(Math.log10(P))]; });
  g += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  [[1, '10 kPa'], [2, '100 kPa'], [3, '1 MPa'], [4, '10 MPa']].forEach(function(q){ g += wgLine(x0, Y(q[0]), x1, Y(q[0]), 'wg-ax wg-dash wg-thin') + wgS(x0 - 5, Y(q[0]) + 4, q[1], 'end'); });
  [-3, -2, -1, 0, 1, 2].forEach(function(e){ g += wgLine(X(e), y0, X(e), y1, 'wg-ax wg-dash wg-thin') + wgS(X(e), y1 + 16, e === 0 ? '1' : e === 1 ? '10' : '10<tspan dy="-6" font-size="72%">' + wgN(e, 0) + '</tspan>'); });
  g += wgS(x1, y1 + 34, 'v (m³/kg, 로그)', 'end') + wgS(x0 - 5, y0 - 4, 'P (로그)', 'end');
  g += wgPolygon(liq.concat(vap.slice().reverse()), 'wg-band') + wgPoly(liq, 'wg-bl wg-nofill wg-thick') + wgPoly(vap, 'wg-hi wg-nofill wg-thick');
  var c = liq[liq.length - 1];
  g += wgDot(c[0], c[1], 3.5, 'wg-dot') + wgS(c[0], y0 - 5, '임계점');
  g += wgS(X(-3.38), Y(3.55), '압축액', 'start') + wgS(X(-1.9), Y(2.6), '포화 혼합물') + wgS(X(1.6), Y(1.3), '과열증기') + wgS(liq[3][0] + 6, liq[3][1] + 16, '포화액선', 'start') + wgS(vap[5][0] + 6, vap[5][1] - 6, '포화증기선', 'start');
  if(p.rev){
    var vfy = Y(p.lp) < y0 + 28 ? Y(p.lp) + 20 : Y(p.lp) - 10;
    var vfx = X(Math.log10(s.vf)) - (Y(p.lp) < y0 + 28 ? 16 : 10), vgx = X(Math.log10(s.vg)) + (Y(p.lp) < y0 + 28 ? 16 : 10);
    g += wgLine(x0, Y(p.lp), x1, Y(p.lp), 'wg-ax wg-dash') + '<circle cx="' + X(Math.log10(s.vf)).toFixed(1) + '" cy="' + Y(p.lp).toFixed(1) + '" r="5" class="wg-bl wg-nofill"/><circle cx="' + X(Math.log10(s.vg)).toFixed(1) + '" cy="' + Y(p.lp).toFixed(1) + '" r="5" class="wg-hi wg-nofill"/>';
    g += wgText(vfx, vfy, wgSub('v', 'f'), 'wg-t wg-s', 'end') + wgText(vgx, vfy, wgSub('v', 'g'), 'wg-hit wg-s', 'start');
  }
  g += wgDot(X(p.lv), Y(p.lp), 6, 'wg-dothi') + wgDragH(X(p.lv), Y(p.lp), {dx: 'lv', dy: 'lp', ox: X(0), oy: Y(0), sx: kx, sy: ky});
  return {svg: '<svg viewBox="0 0 640 330" role="img" aria-label="물의 P-v 선도(로그)의 포화 돔과 고른 상태점">' + g + '</svg>',
    out: wgOut([['P', 'P', s.P, s.P >= 100 ? wgN(s.P, 0) : wgN(s.P, 1), 'kPa'], ['v', 'v', s.v, wgV(s.v), 'm³/kg'], ['T<sub>sat</sub>', 'T', s.T, wgN(s.T, 2), '°C'], ['v<sub>f</sub>', 'vf', s.vf, wgV(s.vf), 'm³/kg'],
      ['v<sub>g</sub>', 'vg', s.vg, wgV(s.vg), 'm³/kg'], ['영역', 'reg', s.reg, WG_STEAM_REG[s.reg], ''], ['건도 x', 'x', s.x, s.reg === 1 ? wgN(s.x, 4) : '—', '']])};
}
// 아인슈타인 고체 두 개의 에너지 나누기 — 진동자 N_A · N_B 개가 알갱이 q 개를 나눈다. 한 고체의 미시상태 수 Ω(N, q) = C(q + N − 1, q),
//   거시상태 q_A 의 몫 Ω_A·Ω_B/Ω_총. 큰 수는 ln 으로 셈(N ≤ 60 · q ≤ 80 에서 Ω 는 10⁵⁰ 아래라 배정밀도로 충분). 원형의 무작위 옮기기는 뺐다 — 위젯은 같은 값이면 같은 그림이어야 한다.
function wgLnC(n, k){ var s = 0, i; if(k < 0 || k > n) return -Infinity; k = Math.min(k, n - k); for(i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i); return s; }
function wgEinState(p){
  var lnTot = wgLnC(p.q + p.NA + p.NB - 1, p.q), pr = [], ln = [], a, peak = 0, qa = Math.min(p.qA, p.q);
  for(a = 0; a <= p.q; a++){ ln.push(wgLnC(a + p.NA - 1, a) + wgLnC(p.q - a + p.NB - 1, p.q - a)); pr.push(Math.exp(ln[a] - lnTot)); if(pr[a] > pr[peak] * (1 + 1e-12)) peak = a; }
  return {tot: Math.exp(lnTot), pr: pr, peak: peak, pAll: pr[p.q], qa: qa, cur: pr[qa], om: Math.exp(ln[qa]), lnom: ln[qa]};
}
function wgEinsteinSolid(p){
  var s = wgEinState(p), g = '', x0 = 60, x1 = 620, y0 = 30, y1 = 250, bw = (x1 - x0) / (p.q + 1), pm = s.pr[s.peak], a, lab = Math.ceil((p.q + 1) / 16);
  function Y(v){ return y1 - v / pm * (y1 - y0); }
  g += wgLine(x0, y1, x1, y1, 'wg-ax');
  for(a = 0; a <= p.q; a++){
    var x = x0 + a * bw;
    g += '<rect x="' + (x + bw * 0.12).toFixed(1) + '" y="' + Y(s.pr[a]).toFixed(1) + '" width="' + (bw * 0.76).toFixed(1) + '" height="' + (y1 - Y(s.pr[a])).toFixed(1) + '" class="' + (a === s.qa ? 'wg-area' : 'wg-beam') + '"/>';
    if((a % lab === 0 && (p.q - a) >= Math.ceil(lab * 0.65)) || a === p.q) g += wgS(x + bw / 2, y1 + 16, String(a));
  }
  var spanIdx = Math.ceil(22 / Math.max(bw, 1)), topNb = Y(s.cur);
  for(a = Math.max(0, s.qa - spanIdx); a <= Math.min(p.q, s.qa + spanIdx); a++) topNb = Math.min(topNb, Y(s.pr[a]));
  var curX = Math.min(x1 - 18, Math.max(x0 + 18, x0 + (s.qa + 0.5) * bw));
  var curY = topNb - 8;
  if(curY < y0 - 2 && curX < x0 + 190){ curX = Math.min(x1 - 18, x0 + (s.qa + 1) * bw + 20); curY = y0 + 14; }
  g += wgSH(curX, Math.max(16, curY), '지금');
  g += wgS((x0 + x1) / 2, y1 + 36, 'A 가 가진 알갱이 ' + wgSubThen('q', 'A', ' (오른쪽일수록 A 가 뜨겁다)')) + wgS(x0, y0 - 12, '확률(최대 막대 기준)', 'start');
  return {svg: '<svg viewBox="0 0 640 296" role="img" aria-label="A 가 가진 에너지 알갱이 수마다의 미시상태 수 몫 막대와 지금 상태">' + g + '</svg>',
    out: wgOut([['Ω<sub>총</sub>', 'tot', s.tot, s.tot < 1e6 ? wgN(s.tot, 0) : wgSci(s.tot), ''], ['지금 Ω<sub>A</sub>Ω<sub>B</sub>', 'om', s.om, s.om < 1e6 ? wgN(s.om, 0) : wgSci(s.om), ''], ['지금 확률', 'cur', s.cur, wgN(100 * s.cur, 2), '%'],
      ['ln Ω (= ' + wgFracHtml('S', 'k') + ')', 'lnom', s.lnom, wgN(s.lnom, 2), ''], ['전부 A 일 확률', 'pAll', s.pAll, s.pAll < 1e-3 ? wgSci(s.pAll) : wgN(s.pAll, 4), ''], ['가장 흔한 q<sub>A</sub>', 'peak', s.peak, wgN(s.peak, 0), '']])};
}
// 연립 일차식 두 개를 직선 두 개로 — 야코비(옛 두 값으로 대각선 한 번) · 가우스-자이델(가로 x₁ 갱신 → 방금 값으로 세로 x₂ 갱신). 출발 (0, 0).
//   order 1 은 두 식을 맞바꿔 첫 식으로 x₁ 을 푼다. 2×2 반복 행렬의 스펙트럼 반지름: r = |a₁₂a₂₁/(a₁₁a₂₂)|(맞바꾸면 1/r), 가우스-자이델 ρ = r · 야코비 ρ = √r — ρ < 1 이면 수렴.
function wgIterPath(p){
  var A = p.order === 1 ? [p.a21, p.a22, p.b2, p.a11, p.a12, p.b1] : [p.a11, p.a12, p.b1, p.a21, p.a22, p.b2], pts = [[0, 0]], segs = [], x = 0, y = 0, i, nx, ny;
  function f1(yy){ return (A[2] - A[1] * yy) / A[0]; } function f2(xx){ return (A[5] - A[3] * xx) / A[4]; }
  for(i = 0; i < p.k; i++){
    if(p.method === 0){ nx = f1(y); ny = f2(nx); segs.push([x, y, nx, y, i + 1], [nx, y, nx, ny, i + 1]); }
    else { nx = f1(y); ny = f2(x); segs.push([x, y, nx, ny, i + 1]); }
    x = nx; y = ny; pts.push([x, y]);
  }
  return {pts: pts, segs: segs};
}
function wgIterState(p){
  var det = p.a11 * p.a22 - p.a12 * p.a21, tx = (p.b1 * p.a22 - p.a12 * p.b2) / det, ty = (p.a11 * p.b2 - p.b1 * p.a21) / det, r = Math.abs(p.a12 * p.a21 / (p.a11 * p.a22));
  if(p.order === 1) r = 1 / r;
  var path = wgIterPath(p), last = path.pts[path.pts.length - 1], rho = p.method === 0 ? r : Math.sqrt(r);
  return {tx: tx, ty: ty, rho: rho, conv: rho < 1, path: path, x: last[0], y: last[1], err: Math.max(Math.abs(last[0] - tx), Math.abs(last[1] - ty))};
}
var WG_ITER_M = ['가우스-자이델', '야코비'], WG_ITER_O = ['대각 원소가 큰 순서', '두 식을 맞바꿈'];
function wgEqLabel(a, b, c){ function t(v, first){ var s = Math.abs(v) === 1 ? '' : wgT(Math.abs(v)); return (v < 0 ? (first ? '−' : ' − ') : (first ? '' : ' + ')) + s; } return t(a, true) + wgSubThen('x', '1', t(b, false)) + wgSubThen('x', '2', ' = ' + wgT(c)); }
function wgIterLines(p){
  var s = wgIterState(p), g = '', x0 = 60, x1 = 620, y0 = 16, y1 = 316, i;
  var xs = [0, s.tx], ys = [0, s.ty];
  s.path.segs.forEach(function(q){ xs.push(q[2]); ys.push(q[3]); });
  var xa = Math.min.apply(null, xs), xb = Math.max.apply(null, xs), ya = Math.min.apply(null, ys), yb = Math.max.apply(null, ys), px = Math.max(0.5, (xb - xa) * 0.15), py = Math.max(0.5, (yb - ya) * 0.15);
  xa -= px; xb += px; ya -= py; yb += py;
  function X(v){ return x0 + (v - xa) / (xb - xa) * (x1 - x0); } function Y(v){ return y1 - (v - ya) / (yb - ya) * (y1 - y0); }
  g += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  var sx = wgNice((xb - xa) / 5), sy = wgNice((yb - ya) / 5), v;
  function fmtTk(n){ return Math.abs(n) >= 1e5 ? (n < 0 ? '−' : '') + wgSciSvg(Math.abs(n)) : wgT(n); }
  for(v = Math.ceil(xa / sx) * sx; v <= xb; v += sx) g += wgS(X(v), y1 + 16, fmtTk(v));
  for(v = Math.ceil(ya / sy) * sy; v <= yb; v += sy) g += wgS(x0 - 5, Y(v) + 4, fmtTk(v), 'end');
  if(xa < 0 && xb > 0) g += wgLine(X(0), y0, X(0), y1, 'wg-ax wg-thin');
  if(ya < 0 && yb > 0) g += wgLine(x0, Y(0), x1, Y(0), 'wg-ax wg-thin');
  g += wgText(x1, y1 + 29, wgSub('x', '1'), 'wg-sub', 'end') + wgText(x0 + 6, y0 + 18, wgSub('x', '2'), 'wg-sub', 'start');
  var l1 = [[X(xa), Y((p.b1 - p.a11 * xa) / p.a12)], [X(xb), Y((p.b1 - p.a11 * xb) / p.a12)]], l2 = [[X(xa), Y((p.b2 - p.a21 * xa) / p.a22)], [X(xb), Y((p.b2 - p.a21 * xb) / p.a22)]], body = '';
  body += wgClipRect(l1, x0, y0, x1, y1).map(function(r){ return wgPoly(r, 'wg-bl wg-thick'); }).join('') +
    wgClipRect(l2, x0, y0, x1, y1).map(function(r){ return wgPoly(r, 'wg-hi wg-thick wg-dash'); }).join('');
  s.path.segs.forEach(function(q){ var last = q[4] === p.k; body += last ? wgArrow(X(q[0]), Y(q[1]), X(q[2]), Y(q[3]), 'wg-ink wg-thick') : wgLine(X(q[0]), Y(q[1]), X(q[2]), Y(q[3]), 'wg-ax' + (p.method === 1 ? ' wg-dash' : '')); });
  s.path.pts.forEach(function(q, j){ body += wgDot(X(q[0]), Y(q[1]), j === p.k ? 4.5 : 2.5, j === p.k ? 'wg-dothi' : 'wg-dot'); });
  body += '<circle cx="' + X(s.tx).toFixed(1) + '" cy="' + Y(s.ty).toFixed(1) + '" r="6" class="wg-ln wg-nofill"/>';
  g += wgClipBox(x0, y0, x1 - x0, y1 - y0, body) + wgS(X(s.tx) - 10, Y(s.ty) + 22, '참값', 'end');
  function lineDistCorner(cx, cy, seg){
    var dx = seg[1][0] - seg[0][0], dy = seg[1][1] - seg[0][1], L = Math.hypot(dx, dy) || 1;
    return Math.abs((cx - seg[0][0]) * dy - (cy - seg[0][1]) * dx) / L;
  }
  var eqCands = [
    {x: x1 - 8, y: y0 + 20, a: 'end', mx: x1 - 72, my: y0 + 28},
    {x: x0 + 28, y: y0 + 20, a: 'start', mx: x0 + 92, my: y0 + 28},
    {x: x1 - 8, y: y1 - 30, a: 'end', mx: x1 - 72, my: y1 - 22}
  ];
  eqCands.sort(function(u, v){
    var du = Math.min(lineDistCorner(u.mx, u.my, l1), lineDistCorner(u.mx, u.my, l2));
    var dv = Math.min(lineDistCorner(v.mx, v.my, l1), lineDistCorner(v.mx, v.my, l2));
    return dv - du;
  });
  var eqP = eqCands[0];
  g += wgText(eqP.x, eqP.y, wgEqLabel(p.a11, p.a12, p.b1) + ' (실선)', 'wg-t wg-s', eqP.a) + wgText(eqP.x, eqP.y + 20, wgEqLabel(p.a21, p.a22, p.b2) + ' (점선)', 'wg-hit wg-s', eqP.a);
  g += wgS(x0, y1 + 35, WG_ITER_M[p.method] + ', ' + WG_ITER_O[p.order] + ', k = ' + p.k, 'start');
  function fmtOut(n){ return Math.abs(n) >= 1e5 ? (n < 0 ? '−' : '') + wgSci(Math.abs(n)) : wgN(n, 4); }
  return {svg: '<svg viewBox="0 0 640 356" role="img" aria-label="두 일차식의 직선과 반복법이 출발점에서 참값 쪽으로 옮겨 가는 경로">' + g + '</svg>',
    out: wgOut([['k', 'k', p.k, wgN(p.k, 0), ''], ['x<sub>1</sub>', 'x', s.x, fmtOut(s.x), ''], ['x<sub>2</sub>', 'y', s.y, fmtOut(s.y), ''],
      ['참값과의 차(큰 쪽)', 'err', s.err, s.err >= 1e5 ? wgSci(s.err) : wgN(s.err, 4), ''], ['ρ(반복 행렬)', 'rho', s.rho, wgN(s.rho, 3), ''], ['판정', 'conv', s.conv ? 1 : 0, s.conv ? '수렴(ρ < 1)' : '발산(ρ ≥ 1)', '']])};
}
// 표본화와 앨리어싱 — 표본화율 f_s 로 f 를 재면 보이는 주파수 f_a = |f − n·f_s| (n = f/f_s 를 반올림). f < f_N = f_s/2 면 그대로.
function wgAliasState(p){ var n = Math.round(p.f / p.fs), fa = Math.abs(p.f - n * p.fs); return {n: n, fa: fa, fN: p.fs / 2, same: Math.abs(fa - p.f) < 1e-9}; }
function wgAliasFold(p){
  var s = wgAliasState(p), g = '', x0 = 56, x1 = 620, i, Tw = 10 / p.fs, ms = p.fs >= 100, un = ms ? 1000 : 1, ya = 14, yb = 134, sig = [], al = [];
  function X(t){ return x0 + t / Tw * (x1 - x0); } function Y(v){ return ya + (1 - v) / 2 * (yb - ya); }
  var cycles = p.f * Tw, dense = cycles > 60;
  if(!dense){
    var M = Math.min(3000, Math.max(300, Math.ceil(cycles * 24)));
    for(i = 0; i <= M; i++){ var t = Tw * i / M; sig.push([X(t), Y(Math.cos(2 * Math.PI * p.f * t))]); }
  }
  for(i = 0; i <= 400; i++){ var t2 = Tw * i / 400; al.push([X(t2), Y(Math.cos(2 * Math.PI * s.fa * t2))]); }
  g += wgLine(x0, Y(0), x1, Y(0), 'wg-ax') + wgLine(x0, ya, x0, yb, 'wg-ax') + wgS(x0 - 5, Y(1) + 4, '1', 'end') + wgS(x0 - 5, Y(-1) + 4, '−1', 'end');
  g += (dense ? '<rect x="' + x0 + '" y="' + ya + '" width="' + (x1 - x0) + '" height="' + (yb - ya) + '" class="wg-blarea" style="fill-opacity:.22"/>' : wgPoly(sig, 'wg-bl wg-nofill wg-thin')) + (s.same ? '' : wgPoly(al, 'wg-hi wg-nofill wg-thick wg-dash'));
  for(i = 0; i <= 10; i++){ var ts = i / p.fs, v = Math.cos(2 * Math.PI * p.f * ts); g += wgLine(X(ts), Y(0), X(ts), Y(v), 'wg-ink wg-thin') + wgDot(X(ts), Y(v), 3.5, 'wg-dot'); }
  g += wgS(x1, yb + 18, 't (' + (ms ? 'ms' : 's') + '), 0 ~ ' + wgT(Tw * un), 'end') + wgS(x0 + 4, yb + 18, (dense ? '파랑 띠 = 고주파 실제 신호(' + wgN(cycles, 0) + '주기), 점 = 표본' : '가는 실선 = 실제 신호, 점 = 표본') + (s.same ? '' : ', 굵은 점선 = 표본이 그리는 가짜'), 'start');
  // 접힘 도표 — 가로 실제 f, 세로 보이는 f_a 의 톱니
  var fm = Math.max(p.fmax, p.f * 1.05), fy0 = 178, fy1 = 316, ff = [];
  function FX(f){ return x0 + f / fm * (x1 - x0); } function FY(f){ return fy1 - f / (s.fN * 1.15) * (fy1 - fy0); }
  g += '<rect x="' + x0 + '" y="' + fy0 + '" width="' + (FX(s.fN) - x0).toFixed(1) + '" height="' + (fy1 - fy0) + '" class="wg-band"/>' + wgS(x0 + 6, fy0 + 15, 'f < ' + wgSubThen('f', 'N', ' 은 그대로'), 'start');
  for(i = 0; i <= 900; i++){ var f = fm * i / 900; ff.push([FX(f), FY(wgAliasState({f: f, fs: p.fs}).fa)]); }
  g += wgLine(x0, fy1, x1, fy1, 'wg-ax') + wgLine(x0, fy0, x0, fy1, 'wg-ax') + wgPoly(ff, 'wg-ln wg-nofill') + wgLine(x0, FY(s.fN), x1, FY(s.fN), 'wg-ax wg-dash') + wgMathLine(x1, FY(s.fN) - 8, [wgSub('f', 'N') + ' = ', [wgSub('f', 's'), '2'], ' = ' + wgT(s.fN) + ' Hz'], 'wg-sub wg-s', 'end');
  var tk = wgNice(fm / 6), f2;
  for(f2 = 0; f2 <= fm; f2 += tk) g += wgS(FX(f2), fy1 + 16, wgT(f2));
  g += wgLine(FX(p.f), FY(s.fa), FX(p.f), fy1, 'wg-hi wg-dash') + wgLine(x0, FY(s.fa), FX(p.f), FY(s.fa), 'wg-hi wg-dash') + wgDot(FX(p.f), FY(s.fa), 5.5, 'wg-dothi');
  g += wgSH(Math.min(FX(p.f) + 8, x1 - 120), Math.max(fy0 + 32, FY(s.fa) - 8), wgSubThen('f', 'a', ' = ' + wgT(s.fa) + ' Hz'), 'start') + wgS(x1, fy1 + 32, '실제 주파수 f (Hz)', 'end');
  return {svg: '<svg viewBox="0 0 640 350" role="img" aria-label="표본화한 신호와 표본이 그리는 가짜 사인파, 실제 주파수와 보이는 주파수의 접힘 도표">' + g + '</svg>',
    out: wgOut([['f', 'f', p.f, wgT(p.f), 'Hz'], ['f<sub>s</sub>', 'fs', p.fs, wgT(p.fs), 'Hz'], ['f<sub>N</sub>', 'fN', s.fN, wgT(s.fN), 'Hz'], ['f<sub>a</sub>', 'fa', s.fa, wgT(s.fa), 'Hz'], ['n', 'n', s.n, wgN(s.n, 0), '']])};
}
// 수치미분의 h — f(x) = x³, x = 1 (참값 3). 앞차분 (f(1 + h) − f(1))/h, 중앙차분 (f(1 + h) − f(1 − h))/(2h) 를 이 브라우저의 배정밀도로 직접 잰다.
//   h 가 크면 절단오차(앞 ∝ h, 중앙 ∝ h²), 작으면 반올림오차(가까운 두 수의 뺄셈을 h 로 나눔)가 이긴다. 곡선은 log h 400 등분(−16 ~ 0)을 한 번만 재 둔다.
function wgDiffAt(h){ var f = function(x){ return x * x * x; }, fw = (f(1 + h) - f(1)) / h, ce = (f(1 + h) - f(1 - h)) / (2 * h); return {fw: fw, ce: ce, efw: Math.abs(fw - 3), ece: Math.abs(ce - 3)}; }
function wgDiffState(p){ var h = Math.pow(10, p.le), d = wgDiffAt(h); d.h = h; return d; }
var WG_DIFF_C = null;
function wgDiffCurves(){
  if(WG_DIFF_C) return WG_DIFF_C;
  var a = [], i, mf = {e: Infinity, le: 0}, mc = {e: Infinity, le: 0};
  for(i = 0; i <= 400; i++){ var le = -16 + 16 * i / 400, d = wgDiffAt(Math.pow(10, le)); a.push([le, d.efw, d.ece]); if(d.efw > 0 && d.efw < mf.e) mf = {e: d.efw, le: le}; if(d.ece > 0 && d.ece < mc.e) mc = {e: d.ece, le: le}; }
  WG_DIFF_C = {a: a, mf: mf, mc: mc};
  return WG_DIFF_C;
}
function wgDiffSci(v){ return v > 0 ? wgSci(v) : '0'; }
function wgDiffStep(p){
  var s = wgDiffState(p), c = wgDiffCurves(), g = '', x0 = 70, x1 = 620, y0 = 20, y1 = 290, i;
  function X(le){ return x0 + (le + 16) / 16 * (x1 - x0); } function LY(e){ return Math.max(-16, Math.log10(Math.max(e, 1e-300))); } function Y(e){ return y0 + (1 - LY(e)) / 17 * (y1 - y0); }
  g += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (X(c.mf.le) - x0).toFixed(1) + '" height="' + (y1 - y0) + '" class="wg-band"/><rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  g += wgS(x0 + 6, y0 + 16, '반올림오차가 이김', 'start') + wgS(x1 - 6, y1 - 8, '절단오차가 이김', 'end');
  for(i = -16; i <= 0; i += 2) g += wgS(X(i) + (i === -16 ? 4 : 0), y1 + 17, i ? '10<tspan dy="-6" font-size="72%">' + wgN(i, 0) + '</tspan>' : '1', i === -16 ? 'start' : 'middle');
  for(i = -16; i <= 0; i += 4) g += wgLine(x0, Y(Math.pow(10, i)), x1, Y(Math.pow(10, i)), 'wg-ax wg-dash wg-thin') + wgS(x0 - 10, Y(Math.pow(10, i)) + 4, i ? '10<tspan dy="-6" font-size="72%">' + wgN(i, 0) + '</tspan>' : '1', 'end');
  g += wgS(x1, y1 + 34, 'h (로그)', 'end') + wgS(x0 + 4, y0 - 6, '|근삿값 − 3|', 'start');
  g += wgPoly(c.a.map(function(q){ return [X(q[0]), Y(q[1])]; }), 'wg-hi wg-nofill wg-thick') + wgPoly(c.a.map(function(q){ return [X(q[0]), Y(q[2])]; }), 'wg-bl wg-nofill wg-thick wg-dash');
  var ceLeft = p.le > -5.6 && p.le < -0.4;
  g += wgSH(X(-4), Y(3e-4) - 14, '앞차분 · 기울기 1', 'end') + wgText(ceLeft ? X(-5.6) : X(-5.0), ceLeft ? Y(1e-13) : Y(1e-12), '중앙차분 · 기울기 2', 'wg-t wg-s', ceLeft ? 'end' : 'start');
  g += '<circle cx="' + X(c.mf.le).toFixed(1) + '" cy="' + Y(c.mf.e).toFixed(1) + '" r="4" class="wg-hi wg-nofill"/><circle cx="' + X(c.mc.le).toFixed(1) + '" cy="' + Y(c.mc.e).toFixed(1) + '" r="4" class="wg-bl wg-nofill"/>';
  g += wgLine(X(p.le), y0, X(p.le), y1, 'wg-ink wg-thin') + wgDot(X(p.le), Y(s.efw), 5, 'wg-dothi') + wgDot(X(p.le), Y(s.ece), 5, 'wg-comp');
  return {svg: '<svg viewBox="0 0 640 330" role="img" aria-label="h 에 대한 앞차분 · 중앙차분 오차의 로그-로그 곡선과 지금 h">' + g + '</svg>',
    out: wgOut([['h', 'h', s.h, s.h >= 0.01 ? wgT(s.h) : wgSci(s.h), ''], ['앞차분', 'fw', s.fw, wgN(s.fw, 10), ''], ['앞차분 오차', 'efw', s.efw, wgDiffSci(s.efw), ''],
      ['중앙차분', 'ce', s.ce, wgN(s.ce, 10), ''], ['중앙차분 오차', 'ece', s.ece, wgDiffSci(s.ece), ''], ['앞차분 최적 h', 'hf', Math.pow(10, c.mf.le), wgSci(Math.pow(10, c.mf.le)), ''], ['중앙차분 최적 h', 'hc', Math.pow(10, c.mc.le), wgSci(Math.pow(10, c.mc.le)), '']])};
}
// 공정능력 — Cp = (USL − LSL)/6σ 는 폭만, Cpk = min(USL − μ, μ − LSL)/3σ 는 위치까지 잰다. 규격 밖 몫은 정규분포 꼬리(Φ 는 A&S 7.1.26 erf, 오차 1.5×10⁻⁷).
function wgErf(x){ var sg = x < 0 ? -1 : 1, t; x = Math.abs(x); t = 1 / (1 + 0.3275911 * x); return sg * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); }
function wgPhi(z){ return 0.5 * (1 + wgErf(z / Math.SQRT2)); }
function wgCpkState(p){ var cp = (p.usl - p.lsl) / (6 * p.sg), cpu = (p.usl - p.mu) / (3 * p.sg), cpl = (p.mu - p.lsl) / (3 * p.sg); return {cp: cp, cpk: Math.min(cpu, cpl), near: cpl < cpu ? p.lsl : p.usl, far: cpl < cpu ? p.usl : p.lsl, ppm: (wgPhi((p.lsl - p.mu) / p.sg) + 1 - wgPhi((p.usl - p.mu) / p.sg)) * 1e6}; }
function wgCpkCentering(p){
  var s = wgCpkState(p), g = '', w = p.usl - p.lsl, xa = p.lsl - 0.5 * w, xb = p.usl + 0.5 * w, x0 = 30, x1 = 620, ya = 40, yb = 250, dmax = 1.08 / (w / 20 * Math.sqrt(2 * Math.PI));
  function X(v){ return x0 + (v - xa) / (xb - xa) * (x1 - x0); } function Y(d){ return yb - Math.min(d, dmax) / dmax * (yb - ya); }
  function pdf(x, m){ return Math.exp(-0.5 * Math.pow((x - m) / p.sg, 2)) / (p.sg * Math.sqrt(2 * Math.PI)); }
  function curve(m, a, b, close){ var pts = [], i; for(i = 0; i <= 160; i++){ var x = a + (b - a) * i / 160; pts.push([X(x), Y(pdf(x, m))]); } if(close) pts.push([X(b), yb], [X(a), yb]); return pts; }
  var mid = (p.lsl + p.usl) / 2, yr = ya + 6;   // 거리 막대는 곡선 위 빈 띠에(곡선 봉우리는 σ 최솟값에서도 ya + 16 아래)
  g += wgPolygon(curve(p.mu, p.lsl, p.usl, true), 'wg-band') + wgPolygon(curve(p.mu, xa, p.lsl, true), 'wg-area') + wgPolygon(curve(p.mu, p.usl, xb, true), 'wg-area');
  g += wgPoly(curve(mid, xa, xb, false), 'wg-ax wg-dash') + wgPoly(curve(p.mu, xa, xb, false), 'wg-bl wg-nofill wg-thick') + wgLine(x0, yb, x1, yb, 'wg-ax');
  [[p.lsl, 'LSL ' + wgT(p.lsl)], [p.usl, 'USL ' + wgT(p.usl)]].forEach(function(q){ g += wgLine(X(q[0]), ya - 10, X(q[0]), yb, 'wg-ink wg-thick') + wgText(X(q[0]), ya - 16, q[1], 'wg-t wg-s'); });
  var zNear = Math.min(p.usl - p.mu, p.mu - p.lsl) / p.sg;
  var nxL = Math.max(x0 + 62, Math.min(x1 - 62, (X(p.mu) + X(s.near)) / 2));
  var fxL = Math.max(x0 + 56, Math.min(x1 - 56, (X(p.mu) + X(s.far)) / 2));
  g += wgLine(X(p.mu), ya, X(p.mu), yb, 'wg-bl') + wgLine(X(p.mu), yr, X(s.near), yr, 'wg-hi wg-thick') + wgSH(nxL, yr - 7, (zNear < 0 ? '규격 밖 ' : '가까운 쪽 ') + wgN(zNear, 2) + 'σ');
  g += wgLine(X(p.mu), yr + 12, X(s.far), yr + 12, 'wg-ax wg-dash') + wgS(fxL, yr + 26, '먼 쪽 ' + wgN(Math.abs(s.far - p.mu) / p.sg, 2) + 'σ');
  var tk = wgNice(w / 4), v;
  for(v = Math.ceil(xa / tk) * tk; v <= xb + 1e-9; v += tk) g += wgS(X(v), yb + 16, wgT(v));
  g += wgS(x1, yb + 34, '점선 = 같은 σ 로 평균만 한가운데에 둔 곡선 · 짙은 꼬리 = 규격 밖', 'end');
  return {svg: '<svg viewBox="0 0 640 296" role="img" aria-label="규격 한계 사이의 공정 분포와 평균에서 가까운 규격까지의 거리">' + g + '</svg>',
    out: wgOut([['C<sub>p</sub>', 'cp', s.cp, wgN(s.cp, 3), ''], ['C<sub>pk</sub>', 'cpk', s.cpk, wgN(s.cpk, 3), ''], ['규격 밖', 'ppm', s.ppm, s.ppm < 1 ? wgN(s.ppm, 3) : wgN(s.ppm, 0), 'ppm'], ['C<sub>p</sub> − C<sub>pk</sub>', 'gap', s.cp - s.cpk, wgN(s.cp - s.cpk, 3), '']])};
}
// 네킹 시작(Considère) — 진응력 σ_T = Kε_Tⁿ, 공학 σ = σ_T/(1 + ε), ε_T = ln(1 + ε). dσ_T/dε_T = σ_T 인 ε_T = n 에서 하중이 최대(인장 강도 K nⁿ e^(−n)).
function wgNeckState(p){ var eT = Math.log(1 + p.e), sT = p.K * Math.pow(eT, p.n); return {eT: eT, sT: sT, s: sT / (1 + p.e), slope: p.K * p.n * Math.pow(eT, p.n - 1), eN: Math.exp(p.n) - 1, uts: p.K * Math.pow(p.n, p.n) * Math.exp(-p.n), necked: eT >= p.n - 1e-12}; }
function wgNeckingConsidere(p){
  var s = wgNeckState(p), g = '', emax = 0.8, i, ya = 24, yb = 262;
  function sT(eT){ return p.K * Math.pow(eT, p.n); } function sE(e){ return sT(Math.log(1 + e)) / (1 + e); }
  var ym = Math.ceil(sT(Math.log(1 + emax)) / 200) * 200, ax0 = 56, ax1 = 300;
  function X(e){ return ax0 + e / emax * (ax1 - ax0); } function Y(v){ return yb - v / ym * (yb - ya); }
  var pe1 = [], pe2 = [], pt1 = [], pt2 = [];
  for(i = 1; i <= 100; i++){ var e = emax * i / 100, a = [X(e), Y(sE(e))], b = [X(e), Y(sT(Math.log(1 + e)))]; (e <= s.eN ? pe1 : pe2).push(a); (e <= s.eN ? pt1 : pt2).push(b); }
  if(pe2.length){ pe2.unshift(pe1[pe1.length - 1] || pe2[0]); pt2.unshift(pt1[pt1.length - 1] || pt2[0]); }
  g += wgLine(ax0, yb, ax1, yb, 'wg-ax') + wgLine(ax0, ya, ax0, yb, 'wg-ax') + wgS(ax1, yb + 32, '공학 변형률 ε', 'end') + wgS(ax0 + 4, ya - 6, '응력 (MPa)', 'start');
  for(i = 0; i <= 4; i++) g += wgS(X(emax * i / 4), yb + 16, wgT(emax * i / 4));
  for(i = 0; i <= ym; i += ym / 4) g += wgS(ax0 - 5, Y(i) + 4, wgN(i, 0), 'end');
  g += '<rect x="' + X(s.eN).toFixed(1) + '" y="' + ya + '" width="' + (ax1 - X(s.eN)).toFixed(1) + '" height="' + (yb - ya) + '" class="wg-band"/>';
  g += wgPoly(pe1, 'wg-bl wg-nofill wg-thick') + wgPoly(pe2, 'wg-bl wg-nofill wg-thick wg-dash') + wgPoly(pt1, 'wg-hi wg-nofill wg-thick') + wgPoly(pt2, 'wg-hi wg-nofill wg-thick wg-dash');
  var nLeft = X(s.eN) > ax1 - 92;
  g += wgLine(X(s.eN), ya, X(s.eN), yb, 'wg-ink wg-thin') + wgDot(X(s.eN), Y(s.uts), 4.5, 'wg-comp') + wgS(X(s.eN) + (nLeft ? -6 : 6), ya + 14, '네킹 ε = ' + wgN(s.eN, 3), nLeft ? 'end' : 'start');
  g += wgText(ax1 - 4, Y(sE(emax)) + 18, '공학', 'wg-t wg-s', 'end') + wgSH(ax1 - 4, Y(sT(Math.log(1 + emax))) - 8, '진응력', 'end');
  g += wgLine(X(p.e), Y(s.s), X(p.e), Y(s.sT), 'wg-ax wg-dash') + '<circle cx="' + X(p.e).toFixed(1) + '" cy="' + Y(s.s).toFixed(1) + '" r="4.5" class="wg-bl wg-nofill"/>' + wgDot(X(p.e), Y(s.sT), 4.5, 'wg-dothi');
  // 오른쪽: 진변형률 축 — σ_T 와 그 기울기가 만나는 ε_T = n
  var tmax = 0.6, ym2 = Math.ceil(sT(tmax) * 1.5 / 200) * 200, bx0 = 376, bx1 = 620, sl = [], tt = [];
  function X2(e){ return bx0 + e / tmax * (bx1 - bx0); } function Y2(v){ return yb - Math.min(v, ym2) / ym2 * (yb - ya); }
  for(i = 1; i <= 120; i++){ var et = tmax * i / 120; tt.push([X2(et), Y2(sT(et))]); if(p.K * p.n * Math.pow(et, p.n - 1) <= ym2) sl.push([X2(et), Y2(p.K * p.n * Math.pow(et, p.n - 1))]); }
  g += wgLine(bx0, yb, bx1, yb, 'wg-ax') + wgLine(bx0, ya, bx0, yb, 'wg-ax') + wgS(bx1, yb + 32, '진변형률 ' + wgSub('ε', 'T'), 'end') + wgS(bx0 + 4, ya - 6, 'MPa', 'start');
  for(i = 0; i <= 3; i++) g += wgS(X2(tmax * i / 3), yb + 16, wgT(tmax * i / 3));
  for(i = 0; i <= ym2; i += ym2 / 4) g += wgS(bx0 - 5, Y2(i) + 4, wgN(i, 0), 'end');
  g += wgPoly(tt, 'wg-hi wg-nofill wg-thick') + wgPoly(sl, 'wg-ink wg-nofill wg-dash') + wgLine(X2(p.n), ya, X2(p.n), yb, 'wg-ink wg-thin') + wgDot(X2(p.n), Y2(sT(p.n)), 5, 'wg-dot');
  var n2Left = X2(p.n) > bx1 - 96 || (X2(s.eT) > X2(p.n) && X2(s.eT) < X2(p.n) + 96 && X2(p.n) > bx0 + 96);
  var n2Y = (Math.abs(X2(s.eT) - X2(p.n)) < 96 && n2Left === (X2(s.eT) < X2(p.n))) ? yb - 24 : yb - 8;
  g += wgS(X2(p.n) + (n2Left ? -6 : 6), n2Y, wgSubThen('ε', 'T', ' = n = ' + wgN(p.n, 2)), n2Left ? 'end' : 'start') + wgSH(bx1 - 4, Y2(sT(tmax)) - 8, wgSub('σ', 'T'), 'end') + wgMathLine(bx1, 28, ['기울기 ', ['d' + wgSub('σ', 'T'), 'd' + wgSub('ε', 'T')], ' (점선)'], 'wg-t wg-s', 'end', {fs: 10.2});
  g += wgLine(X2(s.eT), ya, X2(s.eT), yb, 'wg-ax wg-dash wg-thin') + wgDot(X2(s.eT), Y2(s.sT), 4.5, 'wg-dothi');
  return {svg: '<svg viewBox="0 0 640 300" role="img" aria-label="공학 응력과 진응력 곡선, 그리고 진응력과 그 기울기가 만나는 네킹 시작점">' + g + '</svg>',
    out: wgOut([['공학 응력 σ', 's', s.s, wgN(s.s, 0), 'MPa'], ['σ<sub>T</sub>', 'sT', s.sT, wgN(s.sT, 0), 'MPa'], ['ε<sub>T</sub>', 'eT', s.eT, wgN(s.eT, 3), ''], ['기울기 ' + wgFracHtml('dσ<sub>T</sub>', 'dε<sub>T</sub>'), 'slope', s.slope, wgN(s.slope, 0), 'MPa'],
      ['인장 강도', 'uts', s.uts, wgN(s.uts, 0), 'MPa'], ['네킹 시작 ε', 'eN', s.eN, wgN(s.eN, 3), '']])};
}
// 테일러 공구수명 V·Tⁿ = C — T = (C/V)^(1/n), 공구 하나로 깎는 거리 V·T = C^(1/n)·V^(1 − 1/n). n < 1 이면 지수가 음수라 속도를 올릴수록 거리가 준다.
function wgTaylorToolState(p){ var T = Math.pow(p.C / p.V, 1 / p.n), T0 = Math.pow(p.C / p.Vref, 1 / p.n); return {T: T, D: p.V * T, T0: T0, D0: p.Vref * T0, rT: T / T0, rD: p.V * T / (p.Vref * T0), dbl: Math.pow(2, -1 / p.n)}; }
function wgTaylorTool(p){
  var s = wgTaylorToolState(p), g = '', x0 = 60, x1 = 380, y0 = 37, y1 = 262, lv0 = Math.log10(p.Vmax / 10), lv1 = Math.log10(p.Vmax), i;
  var tA = Math.pow(p.C / p.Vmax, 1 / p.n), tB = Math.pow(p.C / (p.Vmax / 10), 1 / p.n), lt0 = Math.floor(Math.log10(Math.min(tA, s.T0, s.T)) - 0.06), lt1 = Math.ceil(Math.log10(Math.max(tB, s.T0, s.T)) + 0.06);
  // 변화하는 수명 범위 전체와 두 값을 포함한다. 막대는 길이 비교를 위해 선형을 유지한다.
  function sig(v, digits){
    var n = Number(v.toPrecision(digits || 4));
    if(n === 0 || (n >= 0.01 && n < 10000)) return String(n);
    return n.toExponential().replace('e+', 'e');
  }
  function X(V){ return x0 + (Math.log10(V) - lv0) / (lv1 - lv0) * (x1 - x0); } function Y(T){ return y1 - (Math.log10(T) - lt0) / (lt1 - lt0) * (y1 - y0); }
  g += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  [1, 2, 5, 10].forEach(function(m){ var V = p.Vmax / 10 * m; g += wgLine(X(V), y0, X(V), y1, 'wg-ax wg-dash wg-thin') + wgS(X(V), y1 + 16, wgT(V)); });
  for(i = lt0; i <= lt1; i++){
    var tLab = i < -2 || i >= 4 ? '10<tspan dy="-5" font-size="72%">' + i + '</tspan>' : String(Math.pow(10, i));
    g += wgLine(x0, Y(Math.pow(10, i)), x1, Y(Math.pow(10, i)), 'wg-ax wg-dash wg-thin') + wgS(x0 - 10, Y(Math.pow(10, i)) + 4, tLab, 'end');
  }
  g += wgS(x1, y1 + 34, '절삭속도 V (m/min, 로그)', 'end') + wgS(x0, 18, '수명 T (min)', 'start');
  var cv = [];
  for(i = 0; i <= 80; i++){ var V = Math.pow(10, lv0 + (lv1 - lv0) * i / 80), T = Math.pow(p.C / V, 1 / p.n); if(T >= Math.pow(10, lt0) && T <= Math.pow(10, lt1)) cv.push([X(V), Y(T)]); }
  g += wgPoly(cv, 'wg-bl wg-nofill wg-thick');
  if(p.Vref >= p.Vmax / 10 && p.Vref <= p.Vmax && s.T0 >= Math.pow(10, lt0) && s.T0 <= Math.pow(10, lt1)){
    var rY0 = Y(s.T0), rLabY = rY0 + 19;
    g += '<circle cx="' + X(p.Vref).toFixed(1) + '" cy="' + rY0.toFixed(1) + '" r="8" class="wg-ln wg-nofill"/>' + wgS(X(p.Vref) - 11, rLabY, '기준 ' + wgT(p.Vref), 'end');
  }
  if(s.T >= Math.pow(10, lt0) && s.T <= Math.pow(10, lt1)) g += wgLine(X(p.V), Y(s.T), X(p.V), y1, 'wg-hi wg-dash') + wgLine(x0, Y(s.T), X(p.V), Y(s.T), 'wg-hi wg-dash') + wgDot(X(p.V), Y(s.T), 5.5, 'wg-dothi');
  g += wgSH(x1, 18, '속도 2배 → 수명 ' + sig(s.dbl, 3) + '배', 'end');
  // 오른쪽: 공구 하나로 깎는 거리 V·T 막대 둘(기준 · 지금)
  var mx = Math.max(s.D, s.D0) * 1.15, by = 262, bh = 200;
  [[440, s.D0, 'wg-beam', '기준', wgT(p.Vref) + ' m/min'], [540, s.D, 'wg-area', '지금', wgT(p.V) + ' m/min']].forEach(function(b){
    var h = b[1] / mx * bh;
    g += '<rect x="' + b[0] + '" y="' + (by - h) + '" width="70" height="' + h + '" class="' + b[2] + '"/>' + wgText(b[0] + 35, by - h - 6, sig(b[1], 3), 'wg-t wg-s') + wgS(b[0] + 35, by + 16, b[3]) + wgS(b[0] + 35, by + 32, b[4]);
  });
  g += wgLine(420, by, 630, by, 'wg-ax') + wgS(420, 18, 'VT (m, 공구 하나)', 'start');
  return {svg: '<svg viewBox="0 0 640 300" role="img" aria-label="로그-로그 테일러 직선 위의 지금 절삭속도와, 공구 하나로 깎는 거리 막대">' + g + '</svg>',
    out: wgOut([['공구수명 T', 'T', s.T, sig(s.T), 'min'], ['VT', 'D', s.D, sig(s.D), 'm'], ['기준 대비 수명', 'rT', s.rT, '×' + sig(s.rT), ''], ['기준 대비 거리', 'rD', s.rD, '×' + sig(s.rD), ''], ['속도 2배 → 수명', 'dbl', s.dbl, '×' + sig(s.dbl, 3), '']])};
}
// 파손 경계 + 모어원(평면응력) — 주응력 σ_A ≥ σ_B 와 0 을 정렬해 σ₁ ≥ σ₂ ≥ σ₃. 최대전단응력(MSS) n = S_y/(σ₁ − σ₃), 변형에너지(DE) n = S_y/σ′, σ′ = √(σ_A² − σ_Aσ_B + σ_B²).
//   왼쪽 σ_A–σ_B 평면의 육각형(MSS) · 타원(DE) 과 원점 → 응력점 광선이 경계에 닿는 배율이 안전계수다. 오른쪽은 세 모어원과 항복 반지름 S_y/2.
function wgFailState(p){
  var avg = (p.sx + p.sy) / 2, R = Math.sqrt(Math.pow((p.sx - p.sy) / 2, 2) + p.txy * p.txy), a = avg + R, b = avg - R, q = [a, b, 0].sort(function(u, v){ return v - u; });
  var vm = Math.sqrt(a * a - a * b + b * b);
  return {a: a, b: b, s1: q[0], s2: q[1], s3: q[2], vm: vm, nMSS: q[0] - q[2] > 0 ? p.Sy / (q[0] - q[2]) : Infinity, nDE: vm > 0 ? p.Sy / vm : Infinity, tmax: (q[0] - q[2]) / 2};
}
function wgFailureEnvelope(p){
  var s = wgFailState(p), g = '', cx = 170, cy = 170, H = 145, Sy = p.Sy, k = H / (1.5 * Sy), i;
  function X(v){ return cx + v * k; } function Y(v){ return cy - v * k; }
  g += '<rect x="' + (cx - H) + '" y="' + (cy - H) + '" width="' + 2 * H + '" height="' + 2 * H + '" class="wg-ax"/>' + wgLine(cx - H, cy, cx + H, cy, 'wg-ax') + wgLine(cx, cy - H, cx, cy + H, 'wg-ax');
  g += wgText(cx + H - 4, cy - 8, wgSub('σ', 'A'), 'wg-sub', 'end') + wgText(cx + 8, cy - H + 18, wgSub('σ', 'B'), 'wg-sub', 'start') + wgS(cx + Sy * k + 6, cy + 18, wgT(Sy), 'start') + wgS(cx - 8, cy - Sy * k - 6, wgT(Sy), 'end');
  var envBody = wgPolygon([[Sy, 0], [Sy, Sy], [0, Sy], [-Sy, 0], [-Sy, -Sy], [0, -Sy]].map(function(q){ return [X(q[0]), Y(q[1])]; }), 'wg-hi wg-nofill wg-thick');
  var el = [];
  for(i = 0; i <= 180; i++){ var th = i * Math.PI / 90, u = Math.cos(th) * Math.SQRT2 * Sy, w = Math.sin(th) * Math.sqrt(2 / 3) * Sy; el.push([X((u + w) / Math.SQRT2), Y((u - w) / Math.SQRT2)]); }
  envBody += wgPolygon(el, 'wg-bl wg-nofill wg-thick wg-dash');
  var nm = isFinite(s.nMSS) ? s.nMSS : 0, nd = isFinite(s.nDE) ? s.nDE : 0, ext = Math.min(Math.max(nm, nd), 6);
  if(ext > 0) envBody += wgClipRect([[X(0), Y(0)], [X(s.a * ext), Y(s.b * ext)]], cx - H, cy - H, cx + H, cy + H).map(function(r){ return wgPoly(r, 'wg-sq'); }).join('');
  if(nm > 0 && nm <= 6) envBody += '<rect x="' + (X(s.a * nm) - 5).toFixed(1) + '" y="' + (Y(s.b * nm) - 5).toFixed(1) + '" width="10" height="10" class="wg-hi wg-nofill"/>';
  if(nd > 0 && nd <= 6) envBody += '<circle cx="' + X(s.a * nd).toFixed(1) + '" cy="' + Y(s.b * nd).toFixed(1) + '" r="5.5" class="wg-bl wg-nofill"/>';
  envBody += wgDot(X(s.a), Y(s.b), 5.5, 'wg-dot');
  g += wgClipBox(cx - H, cy - H, 2 * H, 2 * H, envBody);
  g += wgS(cx - H + 4, cy - H - 6, wgSub('τ', 'xy') + '<tspan dy="-4"> = ' + wgT(p.txy) + ' MPa</tspan>', 'start');
  g += wgSH(cx - H + 4, cy + H + 20, '실선 육각형 = MSS, 네모', 'start') + wgText(cx + H, cy + H + 20, '점선 타원 = DE, 동그라미', 'wg-t wg-s', 'end');
  // 오른쪽 세 모어원
  var mx = 480, my = 170, W = Math.max(Math.abs(s.s1), Math.abs(s.s3), Sy / 2) * 1.15, mk = 140 / W;
  function MX(v){ return mx + v * mk; }
  function circ(c, r, cls){ return '<circle cx="' + MX(c).toFixed(1) + '" cy="' + my + '" r="' + Math.max(0, r * mk).toFixed(1) + '" class="' + cls + '"/>'; }
  g += wgLine(mx - 150, my, mx + 150, my, 'wg-ax') + wgLine(MX(0), my - 108, MX(0), my + 144, 'wg-ax wg-thin') + wgText(mx + 150, my + 20, 'σ', 'wg-sub', 'end') + wgText(MX(0) + 6, my - 94, 'τ', 'wg-sub', 'start');
  g += circ((s.s1 + s.s2) / 2, (s.s1 - s.s2) / 2, 'wg-ax wg-nofill') + circ((s.s2 + s.s3) / 2, (s.s2 - s.s3) / 2, 'wg-ax wg-nofill') + circ((s.s1 + s.s3) / 2, s.tmax, 'wg-ln wg-nofill wg-thick') + circ((s.s1 + s.s3) / 2, Sy / 2, 'wg-hi wg-nofill wg-dash');
  // 세 주응력 점 이름 — 모어원 수직 접선과 겹치지 않게 σ₁ 은 오른쪽 밖, σ₃ 은 왼쪽 밖, σ₂ 는 축 아래/위 빈 틈에 배치
  g += wgDot(MX(s.s1), my, 3.5, 'wg-dot') + wgDot(MX(s.s2), my, 3.5, 'wg-dot') + wgDot(MX(s.s3), my, 3.5, 'wg-dot');
  var r12 = Math.max(0, (s.s1 - s.s2) / 2 * mk), r23 = Math.max(0, (s.s2 - s.s3) / 2 * mk), r13 = Math.max(0, s.tmax * mk);
  var s1x = Math.min(626, MX(s.s1) + 7), s3x = Math.max(336, MX(s.s3) - 7);
  var same12 = r12 < 6, same23 = r23 < 6;
  if(same12 && same23){
    g += wgS(MX(s.s1) + 7, my - 8, wgSub('σ', '1,2,3'), 'start');
  } else if(same12){
    g += wgS(s1x, my - 8, wgSub('σ', '1,2'), 'start') + wgS(s3x, my - 8, wgSub('σ', '3'), 'end');
  } else if(same23){
    g += wgS(s1x, my - 8, wgSub('σ', '1'), 'start') + wgS(s3x, my - 8, wgSub('σ', '2,3'), 'end');
  } else {
    g += wgS(s1x, my - 8, wgSub('σ', '1'), 'start') + wgS(s3x, my - 8, wgSub('σ', '3'), 'end');
    var s2OnAxis = Math.abs(MX(s.s2) - MX(0)) < 14;
    var s2y = Math.min(334, my + r13 + 16);
    g += wgS(MX(s.s2) + (s2OnAxis ? 6 : 0), s2y, wgSub('σ', '2'), s2OnAxis ? 'start' : 'middle');
  }
  g += wgMathLine(mx, 22, ['굵은 원 반지름 = ' + wgSub('τ', 'max') + ' = ', ['σ₁ − σ₃', '2']], 'wg-sub wg-s', 'middle', {fs: 10.2}) + wgSH(mx, 50, '점선 원의 항복 반지름 = 0.5 ' + wgSub('S', 'y'));
  return {svg: '<svg viewBox="0 0 640 344" role="img" aria-label="주응력 평면의 최대전단응력 육각형과 변형에너지 타원 위의 응력점, 그리고 세 모어원">' + g + '</svg>',
    out: wgOut([['σ<sub>A</sub>', 'a', s.a, wgN(s.a, 1), 'MPa'], ['σ<sub>B</sub>', 'b', s.b, wgN(s.b, 1), 'MPa'], ['σ′', 'vm', s.vm, wgN(s.vm, 1), 'MPa'], ['τ<sub>max</sub>', 'tmax', s.tmax, wgN(s.tmax, 1), 'MPa'],
      ['n<sub>MSS</sub>', 'nMSS', s.nMSS, isFinite(s.nMSS) ? wgN(s.nMSS, 3) : '—', ''], ['n<sub>DE</sub>', 'nDE', s.nDE, isFinite(s.nDE) ? wgN(s.nDE, 3) : '—', '']])};
}
// 볼트 이음 하중 분담 — 강성비 C = k_b/(k_b + k_m), 분리 전 F_b = F_i + CP · F_m = −F_i + (1 − C)P, 분리 하중 P₀ = F_i/(1 − C), 분리 뒤 F_b = P · F_m = 0.
//   분리에 대한 안전계수 n₀ = P₀/P(교재 식).
function wgBoltState(p){ var C = p.kb / (p.kb + p.km), P0 = p.Fi / (1 - C), sep = p.P >= P0; return {C: C, P0: P0, sep: sep, Fb: sep ? p.P : p.Fi + C * p.P, Fm: sep ? 0 : -p.Fi + (1 - C) * p.P, n0: p.P > 0 ? P0 / p.P : Infinity}; }
function wgBoltJoint(p){
  var s = wgBoltState(p), g = '', x0 = 70, x1 = 610, y0 = 24, y1 = 280, Fmax = Math.max(p.Pmax, p.Fi + s.C * p.Pmax) * 1.08, Fmin = -Math.max(p.Fi, 1) * 1.25, i;
  function X(P){ return x0 + P / p.Pmax * (x1 - x0); } function Y(F){ return y1 - (F - Fmin) / (Fmax - Fmin) * (y1 - y0); }
  g += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>' + wgLine(x0, Y(0), x1, Y(0), 'wg-ax');
  var tk = wgNice(p.Pmax / 5), tf = wgNice((Fmax - Fmin) / 6), v;
  for(v = 0; v <= p.Pmax + 1e-9; v += tk) g += wgS(X(v), y1 + 16, wgT(v));
  for(v = Math.ceil(Fmin / tf) * tf; v <= Fmax; v += tf) g += wgS(x0 - 5, Y(v) + 4, wgT(v), 'end');
  g += wgS(x1, y1 + 34, '외력 P (kN)', 'end') + wgS(x0, y0 - 6, '하중 (kN)', 'start');
  g += wgSH(x1 - 118, y0 - 6, '볼트 ' + wgSub('F', 'b') + '<tspan dy="-4">(실선)</tspan>', 'end') + wgText(x1, y0 - 6, '부재 ' + wgSub('F', 'm') + '<tspan dy="-4">(점선)</tspan>', 'wg-t wg-s', 'end');
  var b = [], m = [];
  for(i = 0; i <= 200; i++){ var P = p.Pmax * i / 200, sp = P >= s.P0; b.push([X(P), Y(sp ? P : p.Fi + s.C * P)]); m.push([X(P), Y(sp ? 0 : -p.Fi + (1 - s.C) * P)]); }
  g += wgPoly(b, 'wg-hi wg-nofill wg-thick') + wgPoly(m, 'wg-bl wg-nofill wg-thick wg-dash');
  if(s.P0 <= p.Pmax){
    var p0Flip = X(s.P0) > x1 - 110;
    var p0X = p.Fi === 0 ? X(p.Pmax * 0.5) : X(s.P0) + (p0Flip ? -6 : 6);
    var p0A = p.Fi === 0 ? 'middle' : (p0Flip ? 'end' : 'start');
    var p0Y = (p.Fi === 0 || p0Flip) ? y1 - 8 : Math.min(y1 - 8, Y(0) + 20);
    g += wgLine(X(s.P0), y0, X(s.P0), y1, 'wg-ax wg-dash') + '<rect x="' + (X(s.P0) - 4).toFixed(1) + '" y="' + (Y(0) - 4).toFixed(1) + '" width="8" height="8" class="wg-ln wg-nofill"/>' + wgS(p0X, p0Y, '분리 ' + wgSub('P', '0') + '<tspan dy="-4"> = ' + wgN(s.P0, 1) + '</tspan>', p0A);
  }
  else g += wgS(x1 - 6, y0 + 18, '분리 P₀ = ' + wgN(s.P0, 1) + ' kN (오른쪽 밖)', 'end');
  g += wgLine(X(p.P), y0, X(p.P), y1, 'wg-ink wg-thin') + wgDot(X(p.P), Y(s.Fb), 5, 'wg-dothi') + wgDot(X(p.P), Y(s.Fm), 5, 'wg-comp');
  return {svg: '<svg viewBox="0 0 640 320" role="img" aria-label="외력에 따라 볼트 하중과 부재 하중이 갈리는 직선 두 개와 분리점">' + g + '</svg>',
    out: wgOut([['C', 'C', s.C, wgN(s.C, 3), ''], ['F<sub>b</sub>', 'Fb', s.Fb, wgN(s.Fb, 2), 'kN'], ['F<sub>m</sub>', 'Fm', s.Fm, wgN(s.Fm, 2), 'kN'], ['P<sub>0</sub>', 'P0', s.P0, wgN(s.P0, 2), 'kN'],
      ['n<sub>0</sub> = ' + wgFracHtml('P<sub>0</sub>', 'P'), 'n0', s.n0, isFinite(s.n0) ? wgN(s.n0, 3) : '—', ''], ['분리', 'sep', s.sep ? 1 : 0, s.sep ? '분리됨' : '붙어 있음', '']])};
}
// 얇은 원통 압력용기 — 가로로 자르면 σ_h = pr/t, 끝막이로 자르면 σ_L = pr/(2t). 바깥 면은 σ₃ = 0 이라 면 내 τ = (σ_h − σ_L)/2 = σ_h/4, 절대 τ_max = σ_h/2.
//   r/t < 10 이면 얇은 벽 가정이 흔들린다(교재 기준) — 글로만 알린다.
function wgVesselState(p){ var sh = p.p * p.r / p.t, sL = sh / 2; return {sh: sh, sL: sL, tin: (sh - sL) / 2, tabs: sh / 2, rt: p.r / p.t, nIn: p.ta / ((sh - sL) / 2), nAbs: p.ta / (sh / 2)}; }
function wgPressureVessel(p){
  var s = wgVesselState(p), g = '', cx = 150, cy = 150, Ro = 96, tp = Math.max(3, Math.min(28, Ro * p.t / (p.r + p.t))), Ri = Ro - tp;
  function ring(r){ return 'M' + (cx - r).toFixed(1) + ' ' + cy + ' A' + r.toFixed(1) + ' ' + r.toFixed(1) + ' 0 1 0 ' + (cx + r).toFixed(1) + ' ' + cy + ' A' + r.toFixed(1) + ' ' + r.toFixed(1) + ' 0 1 0 ' + (cx - r).toFixed(1) + ' ' + cy + ' Z'; }
  g += '<path d="' + ring(Ro) + ' ' + ring(Ri) + '" fill-rule="evenodd" class="wg-el"/>';   // 벽 두께는 r/t 를 따른다(3 ~ 28 px 로 묶음)
  for(var i = 0; i < 8; i++){ var th = i * Math.PI / 4; g += wgArrow(cx + Math.cos(th) * (Ri - 34), cy - Math.sin(th) * (Ri - 34), cx + Math.cos(th) * (Ri - 6), cy - Math.sin(th) * (Ri - 6), 'wg-bl'); }
  g += wgS(cx, cy + 5, 'p = ' + wgT(p.p) + ' MPa') + wgArrow(cx - 12, cy - Ro - 14, cx - 46, cy - Ro - 14, 'wg-hi wg-thick') + wgArrow(cx + 12, cy - Ro - 14, cx + 46, cy - Ro - 14, 'wg-hi wg-thick');
  g += wgMathLine(cx, cy - Ro - 24, [wgSub('σ', 'h') + ' = ', ['pr', 't'], ' (원주)'], 'wg-hit wg-s', 'middle') + wgMathLine(cx, cy + Ro + 26, [['r', 't'], ' = ' + wgN(s.rt, 1) + (s.rt < 10 ? ' (10 미만, 얇은 벽 주의)' : '')], 'wg-sub wg-s', 'middle');
  g += wgMathLine(cx, cy + Ro + 52, [wgSub('σ', 'L') + ' = ', ['pr', '2t'], ' (길이, 종이 면에 수직)'], 'wg-sub wg-s', 'middle');
  var mx = 344, x1 = 598, my = 158, mk = Math.min((x1 - mx) / (s.sh * 1.12), 96 / (s.sh / 2));   // 큰 원 반지름 96 px — 위 절대 τmax · 아래 면 내 τ · 바닥 줄(308) 전부 원 밖
  function MX(v){ return mx + v * mk; }
  function circ(c, r, cls){ return '<circle cx="' + MX(c).toFixed(1) + '" cy="' + my + '" r="' + (r * mk).toFixed(1) + '" class="' + cls + '"/>'; }
  g += wgLine(mx, my, x1 + 18, my, 'wg-ax') + wgText(x1 + 22, my + 5, 'σ', 'wg-sub', 'start') + wgLine(mx, my - 122, mx, my + 40, 'wg-ax wg-thin') + wgText(mx + 6, my - 112, 'τ', 'wg-sub', 'start');
  g += circ(s.sh / 4 * 3, s.sh / 4, 'wg-ln wg-nofill') + circ(s.sh / 4, s.sh / 4, 'wg-ax wg-nofill') + circ(s.sh / 2, s.sh / 2, 'wg-hi wg-nofill wg-thick');
  g += wgDot(MX(0), my, 3.5, 'wg-dot') + wgDot(MX(s.sL), my, 3.5, 'wg-dot') + wgDot(MX(s.sh), my, 3.5, 'wg-dot');
  var rSmall = s.sh / 4 * mk, rBig = s.sh / 2 * mk;
  g += wgS(MX(0) - 6, my + 16, '0', 'end') + wgS(MX(s.sL), my + Math.max(38, rSmall * 0.85), wgSub('σ', 'L')) + wgS(MX(s.sh) + 6, my - 8, wgSub('σ', 'h'), 'start');
  g += wgLine(MX(s.sh * 0.75), my, MX(s.sh * 0.75), my - rSmall, 'wg-ink wg-dash') + wgS(MX(s.sh * 0.5), my + rBig + 20, '면 내 τ = ' + wgN(s.tin, 1));
  g += wgLine(MX(s.sh / 2), my, MX(s.sh / 2), my - rBig, 'wg-hi wg-dash') + wgSH(MX(s.sh / 2), my - rBig - 10, '절대 ' + wgSubThen('τ', 'max', ' = ' + wgN(s.tabs, 1)));
  g += wgS(620, 308, '바깥 면 σ₃ = 0 → 가장 큰 원이 ' + wgSub('τ', 'max'), 'end');
  return {svg: '<svg viewBox="0 0 640 316" role="img" aria-label="원통 압력용기 단면의 내압과 원주 응력, 바깥 면의 세 모어원">' + g + '</svg>',
    out: wgOut([['σ<sub>h</sub>', 'sh', s.sh, wgN(s.sh, 1), 'MPa'], ['σ<sub>L</sub>', 'sL', s.sL, wgN(s.sL, 1), 'MPa'], ['면 내 τ', 'tin', s.tin, wgN(s.tin, 1), 'MPa'], ['절대 τ<sub>max</sub>', 'tabs', s.tabs, wgN(s.tabs, 1), 'MPa'],
      [wgFracHtml('r', 't'), 'rt', s.rt, wgN(s.rt, 1), ''], [wgFracHtml('τ<sub>allow</sub>', '절대 τ<sub>max</sub>'), 'nAbs', s.nAbs, wgN(s.nAbs, 3), '']])};
}
// ── 4배치(2026-12-03 fa_template2) — 그림 작업자들이 「필요 위젯」 으로 올린 아홉 종. 식은 각 장 본문 식, 파이썬 판은 buildlib/widgets.py 4배치 ──
// 유선 · 유적선 · 유맥선(유체역학 ch04, 조사 원형 sr_fluids t1). 속도장 u = 2 m/s, v = A·sin(2π(x/6 − t/4)) m/s, 출발점 (1, 0).
//   유선 = 지금 t 에 고정한 장의 dy/dx = v/u · 유적선 = t = 0 에 떠난 입자 하나의 자취 · 유맥선 = 0 ~ t 에 떠난 입자들의 지금 자리(0.05 s 간격).
//   적분은 RK4(입자 0.02 s, 유선 0.05 m) — v 가 y 에 안 기대므로 k2 = k3 이다. A = 0 이면 정상이라 셋이 겹친다.
var WG_TL = {U: 2, XS: 1, XMAX: 16, DT: 0.02, H: 0.05};
function wgTlV(A, x, t){ return A * Math.sin(2 * Math.PI * (x / 6 - t / 4)); }
function wgTlAdv(A, x, y, ta, tb){
  var n = Math.max(1, Math.ceil((tb - ta) / WG_TL.DT - 1e-9)), dt = (tb - ta) / n, t = ta, U = WG_TL.U, i, k1, k2, k4;
  for(i = 0; i < n; i++){ k1 = wgTlV(A, x, t); k2 = wgTlV(A, x + U * dt / 2, t + dt / 2); k4 = wgTlV(A, x + U * dt, t + dt); y += dt * (k1 + 4 * k2 + k4) / 6; x += U * dt; t += dt; }
  return [x, y];
}
function wgTlState(p){
  var pts = [[WG_TL.XS, 0]], q = [WG_TL.XS, 0], tt = 0, d;
  while(tt < p.t - 1e-9){ d = Math.min(WG_TL.H, p.t - tt); q = wgTlAdv(p.A, q[0], q[1], tt, tt + d); tt += d;
    // 선은 표시 구간까지만 저장하되 입자 상태와 현재 위치의 속도는 끝 시각까지 적분한다.
    if(q[0] <= WG_TL.XMAX + 1e-9) pts.push(q);
  }
  return {path: pts, xp: q[0], yp: q[1], s0: wgTlV(p.A, WG_TL.XS, p.t) / WG_TL.U, sp: wgTlV(p.A, q[0], p.t) / WG_TL.U};
}
function wgTlStreak(p){
  var out = [], tau, lo = Math.max(0, p.t - (WG_TL.XMAX - WG_TL.XS) / WG_TL.U), n = Math.round((p.t - lo) / WG_TL.H), i;
  for(i = 0; i <= n; i++){ tau = p.t - i * WG_TL.H; if(tau < -1e-9) break; out.push(wgTlAdv(p.A, WG_TL.XS, 0, Math.max(0, tau), p.t)); }
  return out;
}
function wgTlStream(p){
  var h = WG_TL.H, f = function(x){ return wgTlV(p.A, x, p.t) / WG_TL.U; }, fw = [], bw = [], x, y = 0;
  for(x = WG_TL.XS; x < WG_TL.XMAX; x += h){ fw.push([x, y]); y += h * (f(x) + 4 * f(x + h / 2) + f(x + h)) / 6; }
  y = 0;
  for(x = WG_TL.XS; x > 0; x -= h){ bw.push([x, y]); y -= h * (f(x) + 4 * f(x - h / 2) + f(x - h)) / 6; }
  return bw.reverse().concat(fw);
}
function wgThreeLines(p){
  var s = wgTlState(p), g = '', i, j, X = function(x){ return 34 + 36 * x; }, Y = function(y){ return 160 - 36 * y; };
  var P = function(a){ return a.map(function(q){ return [X(q[0]), Y(q[1])]; }); };
  for(i = 0; i <= 16; i += 2) g += wgLine(X(i), 16, X(i), 304, 'wg-ax wg-thin wg-dash') + wgS(X(i), 320, String(i));
  g += wgLine(X(0), Y(0), X(16), Y(0), 'wg-ax') + wgS(X(16), 338, 'x (m)', 'end') + wgS(X(0) + 4, 30, 'y (m), ±4', 'start');
  for(i = 1; i <= 15; i += 2) for(j = -3; j <= 3; j++){ var vv = wgTlV(p.A, i, p.t), L = 13, nn = Math.sqrt(WG_TL.U * WG_TL.U + vv * vv); g += wgArrow(X(i) - L / 2 * WG_TL.U / nn, Y(j) + L / 2 * vv / nn, X(i) + L / 2 * WG_TL.U / nn, Y(j) - L / 2 * vv / nn, 'wg-ax wg-thin'); }
  var body = wgPoly(P(wgTlStream(p)), 'wg-ink wg-nofill wg-thick') + wgPoly(P(s.path), 'wg-bl wg-nofill wg-thick wg-dash');
  var sk = P(wgTlStreak(p));
  body += wgPoly(sk, 'wg-hi wg-nofill');
  for(i = 0; i < sk.length; i += Math.max(1, Math.floor(sk.length / 14))) body += wgDot(sk[i][0], sk[i][1], 3.2, 'wg-dothi');
  var xInPlot = s.xp <= WG_TL.XMAX + 1e-9, yInPlot = Math.abs(s.yp) <= 4 + 1e-9;
  if(xInPlot && yInPlot) body += wgDot(X(s.xp), Y(s.yp), 6, 'wg-comp');
  g += wgClipBox(X(0), 16, X(16) - X(0), 288, body);
  g += '<circle cx="' + X(1).toFixed(1) + '" cy="' + Y(0).toFixed(1) + '" r="5" class="wg-ln" style="fill:var(--paper)"/>' + wgS(X(1), Y(0) + 22, '출발점');
  g += wgLine(40, 356, 70, 356, 'wg-ink wg-thick') + wgS(76, 361, '유선(지금 한 순간)', 'start') + wgLine(230, 356, 260, 356, 'wg-bl wg-thick wg-dash') + wgS(266, 361, '유적선(입자 하나 · 파란 점)', 'start') +
    wgLine(450, 356, 480, 356, 'wg-hi') + wgDot(465, 356, 3.2, 'wg-dothi') + wgS(486, 361, '유맥선(점 = 입자)', 'start');
  return {svg: '<svg viewBox="0 0 640 372" role="img" aria-label="같은 비정상 속도장에서 출발점을 지나는 유선, 유적선, 유맥선과 이 순간의 속도 화살표">' + g + '</svg>',
    out: wgOut([['유선 기울기(출발점)', 's0', s.s0, wgN(s.s0, 3), ''], [xInPlot ? '입자 x' : '입자 x (화면 밖)', 'xp', s.xp, wgN(s.xp, 2), 'm'], [yInPlot ? '입자 y' : '입자 y (화면 밖)', 'yp', s.yp, wgN(s.yp, 3), 'm'], ['입자 자리 유선 기울기', 'sp', s.sp, wgN(s.sp, 3), '']])};
}
// 수렴-발산 노즐의 막힘(응용유체 ch11, 조사 원형 sr_fluids t2) — k = 1.4, A/A_t: 입구 3 · 목 1(x/L = 0.4) · 출구 Ae, 두 구간 포물선 단면.
//   등엔트로피 A/A* · p/p₀ 와 수직 충격파 관계(p₂/p₁, M₂, p₀₂/p₀₁)로 배압 p_b/p₀ 하나에서 영역을 고른다:
//   첫째 임계(목 막힘 시작) PB1 · 출구 충격파 PB2 · 설계 PB3. 질량유량은 막힘 유량에 대한 비 = 가상의 A*/A_t.
var WG_NZ = {k: 1.4, XT: 0.4, AIN: 3}, WG_NZ_REG = ['목에서도 아음속', '목 막힘 + 발산부 안 충격파', '출구까지 초음속(과팽창)', '설계 근처', '출구까지 초음속(부족팽창)'];
function wgNzA(x, Ae){ var T = WG_NZ.XT; return x < T ? 1 + (WG_NZ.AIN - 1) / (T * T) * (x - T) * (x - T) : 1 + (Ae - 1) / ((1 - T) * (1 - T)) * (x - T) * (x - T); }
function wgNzAR(M){ var g = WG_NZ.k; return 1 / M * Math.pow(2 / (g + 1) * (1 + (g - 1) / 2 * M * M), (g + 1) / (2 * (g - 1))); }
function wgNzPr(M){ var g = WG_NZ.k; return Math.pow(1 + (g - 1) / 2 * M * M, -g / (g - 1)); }
function wgNzM(ar, sup){ var lo = sup ? 1 : 1e-6, hi = sup ? 12 : 1, i, m; for(i = 0; i < 80; i++){ m = (lo + hi) / 2; if((wgNzAR(m) < ar) === sup) lo = m; else hi = m; } return (lo + hi) / 2; }
function wgNzP21(M){ var g = WG_NZ.k; return 1 + 2 * g / (g + 1) * (M * M - 1); }
function wgNzM2(M){ var g = WG_NZ.k; return Math.sqrt((1 + (g - 1) / 2 * M * M) / (g * M * M - (g - 1) / 2)); }
function wgNzP0r(M){ var g = WG_NZ.k, m2 = wgNzM2(M); return wgNzP21(M) * Math.pow((1 + (g - 1) / 2 * m2 * m2) / (1 + (g - 1) / 2 * M * M), g / (g - 1)); }
function wgNzShockAt(xs, Ae){ var M1 = wgNzM(wgNzA(xs, Ae), true), p02 = wgNzP0r(M1), As = wgNzA(xs, Ae) / wgNzAR(wgNzM2(M1)); return {M1: M1, p02: p02, As: As, pe: p02 * wgNzPr(wgNzM(Ae / As, false))}; }
function wgNzState(p){
  var g = WG_NZ.k, Ae = p.Ae, Mes = wgNzM(Ae, false), Mep = wgNzM(Ae, true), PB1 = wgNzPr(Mes), PB3 = wgNzPr(Mep), PB2 = PB3 * wgNzP21(Mep), s = {PB1: PB1, PB2: PB2, PB3: PB3, Mep: Mep, xs: NaN, M1: NaN, p02: 1, mdot: 1, Mt: 1};
  if(p.pb >= PB1){ var Me = Math.sqrt(2 / (g - 1) * (Math.pow(p.pb, -(g - 1) / g) - 1)); s.mdot = Ae / wgNzAR(Me); s.Mt = wgNzM(1 / s.mdot, false); s.reg = 0; }
  else if(p.pb > PB2){
    var lo = WG_NZ.XT + 1e-6, hi = 1, i, mid;
    for(i = 0; i < 60; i++){ mid = (lo + hi) / 2; if(wgNzShockAt(mid, Ae).pe > p.pb) lo = mid; else hi = mid; }
    var sh = wgNzShockAt((lo + hi) / 2, Ae); s.xs = (lo + hi) / 2; s.M1 = sh.M1; s.p02 = sh.p02; s.As = sh.As; s.reg = 1;
  } else {
    // 배압비 조절 간격은 0.001이다. 인접 눈금 두 개를 모두 설계값으로 표시하지 않는다.
    var designTick = Math.round(PB3 * 1000) / 1000;
    s.reg = Math.abs(p.pb - designTick) < 1e-9 || Math.abs(p.pb - PB3) < 1e-12 ? 3 : p.pb > PB3 ? 2 : 4;
  }
  return s;
}
function wgNzProfile(p, s){
  var out = [], i, x, M, pr;
  for(i = 0; i <= 160; i++){
    x = i / 160;
    if(s.reg === 0){ M = wgNzM(wgNzA(x, p.Ae) / s.mdot, false); pr = wgNzPr(M); }
    else if(x <= WG_NZ.XT){ M = wgNzM(wgNzA(x, p.Ae), false); pr = wgNzPr(M); }
    else if(s.reg === 1 && x > s.xs){ M = wgNzM(wgNzA(x, p.Ae) / s.As, false); pr = s.p02 * wgNzPr(M); }
    else { M = wgNzM(wgNzA(x, p.Ae), true); pr = wgNzPr(M); }
    out.push([x, pr, M]);
  }
  return out;
}
function wgNzMdot(pb, Ae){ var g = WG_NZ.k, PB1 = wgNzPr(wgNzM(Ae, false)); if(pb < PB1) return 1; var Me = Math.sqrt(2 / (g - 1) * (Math.pow(pb, -(g - 1) / g) - 1)); return Ae / wgNzAR(Me); }
function wgChokedNozzle(p){
  var s = wgNzState(p), pr = wgNzProfile(p, s), g = '', x0 = 56, x1 = 420, i, PX = function(x){ return x0 + x * (x1 - x0); };
  var amax = Math.max(WG_NZ.AIN, p.Ae), cy = 50, sc = 28 / amax, up = [], dn = [];
  for(i = 0; i <= 100; i++){ var x = i / 100, a = wgNzA(x, p.Ae) * sc; up.push([PX(x), cy - a]); dn.push([PX(x), cy + a]); }
  g += wgPolygon(up.concat(dn.reverse()), 'wg-beam') + wgS(PX(WG_NZ.XT), cy + 5, '목') + wgS(x0, 14, '입구 p₀', 'start') + wgS(x1, 14, '출구 ' + wgSub('p', 'b'), 'end');
  if(s.reg === 1) g += wgLine(PX(s.xs), cy - wgNzA(s.xs, p.Ae) * sc, PX(s.xs), cy + wgNzA(s.xs, p.Ae) * sc, 'wg-hi wg-thick') + wgSH(PX(s.xs), 96, '충격파');
  var py0 = 108, py1 = 218, my0 = 248, my1 = 358, PY = function(v){ return py1 - v * (py1 - py0); }, MY = function(m){ return my1 - Math.min(m, 3) / 3 * (my1 - my0); };
  g += '<rect x="' + x0 + '" y="' + py0 + '" width="' + (x1 - x0) + '" height="' + (py1 - py0) + '" class="wg-ax"/><rect x="' + x0 + '" y="' + my0 + '" width="' + (x1 - x0) + '" height="' + (my1 - my0) + '" class="wg-ax"/>';
  [0, 0.5, 1].forEach(function(v){ g += wgS(x0 - 5, PY(v) + 4, wgT(v), 'end'); });
  [0, 1, 2, 3].forEach(function(v){ g += wgS(x0 - 5, MY(v) + 4, String(v), 'end'); });
  g += wgFrac(x0 - 34, py0 - 20, 'p', 'p₀', 'wg-sub wg-s', {anchor: 'start'}) + wgS(x0 + 6, my0 + 15, '마하수 M', 'start') + wgLine(x0, MY(1), x1, MY(1), 'wg-ax wg-dash') + wgS(x1 - 4, MY(1) - 5, 'M = 1', 'end');
  g += wgLine(x0, PY(p.pb), x1, PY(p.pb), 'wg-hi wg-dash') + wgSH(x1 - 4, PY(p.pb) + (p.pb > 0.8 ? 15 : -5), '배압', 'end') + wgLine(PX(WG_NZ.XT), py0, PX(WG_NZ.XT), my1, 'wg-ax wg-thin wg-dash');
  g += wgPoly(pr.map(function(q){ return [PX(q[0]), PY(q[1])]; }), 'wg-bl wg-nofill wg-thick') + wgPoly(pr.map(function(q){ return [PX(q[0]), MY(q[2])]; }), 'wg-ink wg-nofill wg-thick');
  [0, 0.5, 1].forEach(function(v){ g += wgS(PX(v), my1 + 16, wgT(v)); }); g += wgMathLine(x1, my1 + 34, ['노즐 축 ', ['x', 'L']], 'wg-sub wg-s', 'end');
  var rl = 470, rr = 620, rt = 108, rb = 218, BX = function(b){ return rl + Math.max(0, Math.min(1, (1 - b) / 0.98)) * (rr - rl); }, RY = function(m){ return rb - m * (rb - rt); }, cur = [[BX(1), RY(0)]];
  for(i = 0; i <= 120; i++){ var b = 0.999 - (0.999 - 0.02) * i / 120; cur.push([BX(b), RY(wgNzMdot(b, p.Ae))]); }
  g += '<rect x="' + rl + '" y="' + rt + '" width="' + (rr - rl) + '" height="' + (rb - rt) + '" class="wg-ax"/>' + wgPoly(cur, 'wg-ln wg-nofill wg-thick') + wgLine(BX(s.PB1), rt, BX(s.PB1), rb, 'wg-ax wg-dash');
  g += wgS(rl - 4, RY(1) + 4, '1', 'end') + wgS(rl - 4, RY(0) + 4, '0', 'end') + wgFrac(rl, rt - 14, '질량유량', '막힘 유량', 'wg-sub wg-s', {anchor: 'start', fs: 10.2}) + wgS(BX(s.PB1), rb + 16, wgT(Math.round(s.PB1 * 1000) / 1000)) + wgMathLine(rr, rb + 50, [[wgSub('p', 'b'), 'p₀'], ' (선형, 오른쪽이 낮음)'], 'wg-sub wg-s', 'end');
  g += wgDot(BX(p.pb), RY(s.mdot), 5.5, 'wg-dothi') + wgSH(440, 307, WG_NZ_REG[s.reg], 'start');
  return {svg: '<svg viewBox="0 0 640 409" role="img" aria-label="수렴-발산 노즐의 단면, 축을 따른 압력비와 마하수, 배압에 따른 질량유량 곡선">' + g + '</svg>',
    out: wgOut([['영역', 'reg', s.reg, WG_NZ_REG[s.reg], ''], ['질량유량 비', 'mdot', s.mdot, wgN(s.mdot, 4), ''], ['목 마하수', 'Mt', s.Mt, wgN(s.Mt, 3), ''], ['충격파 ' + wgFracHtml('x', 'L'), 'xs', s.xs, wgN(s.xs, 3), ''],
      ['충격파 앞 M', 'M1', s.M1, wgN(s.M1, 3), ''], [wgFracHtml('p<sub>02</sub>', 'p<sub>01</sub>'), 'p02', s.p02, wgN(s.p02, 4), ''], ['막힘 시작', 'PB1', s.PB1, wgN(s.PB1, 4), ''], ['출구 충격파', 'PB2', s.PB2, wgN(s.PB2, 4), ''], ['설계', 'PB3', s.PB3, wgN(s.PB3, 4), '']])};
}
// 구의 항력 위기(응용유체 ch09, 조사 원형 sr_fluids t3). C_D 는 식이 아니라 표준 매끄러운/거친 구 항력계수 곡선
//   곡선을 2026-12-03 래스터 픽셀로 읽은 점열을 log Re 에 직선 보간한다 — 예제 9.12 의 Re = 1.79×10⁵ 매끈한 공 0.51 · 골프공 0.25 와 Re = 10⁶ 매끈한 구 0.10 을 그대로 넣었다.
//   읽기 오차는 C_D ±0.01 · Re 반 칸 정도(눈금 간격 실측). 골프공 곡선은 그림이 Re 2.8×10⁵ 에서 끝나 그 밖은 값을 안 낸다.
//   박리점은 층류 박리(C_D > 0.3 인 구간) 약 80° · 난류 박리 약 120°(교재 그림 9.17(c) 원기둥 압력 판독, 응용유체 figapply 와 같은 자리) — 그림에는 숫자 없이 자리만.
var WG_SPH_S = [[2.26e4, 0.477], [2.61e4, 0.48], [4e4, 0.492], [6.19e4, 0.504], [1e5, 0.512], [1.52e5, 0.513], [1.79e5, 0.51], [2.43e5, 0.505], [2.8e5, 0.492], [3.07e5, 0.47], [3.2e5, 0.452], [3.36e5, 0.428],
  [3.45e5, 0.403], [3.79e5, 0.13], [3.88e5, 0.107], [4e5, 0.09], [4.18e5, 0.074], [4.45e5, 0.064], [5.3e5, 0.064], [6.06e5, 0.07], [7.6e5, 0.084], [1e6, 0.1], [1.31e6, 0.124], [1.92e6, 0.148], [2.8e6, 0.168], [4e6, 0.181]];
var WG_SPH_G = [[2.26e4, 0.477], [2.61e4, 0.48], [4e4, 0.477], [4.12e4, 0.468], [4.32e4, 0.446], [4.53e4, 0.404], [4.75e4, 0.36], [4.9e4, 0.335], [5.1e4, 0.294], [5.6e4, 0.258], [6.2e4, 0.247], [6.8e4, 0.24],
  [8.2e4, 0.233], [9.1e4, 0.233], [1.32e5, 0.241], [1.68e5, 0.247], [1.79e5, 0.25], [2.43e5, 0.254], [2.8e5, 0.257]];
var WG_SPH_BALL = ['매끈한 구', '골프공'];
function wgSphCd(tb, Re){
  var l = Math.log10(Re), i;
  if(l < Math.log10(tb[0][0]) - 1e-9 || l > Math.log10(tb[tb.length - 1][0]) + 1e-9) return NaN;
  for(i = 1; i < tb.length; i++){ var a = Math.log10(tb[i - 1][0]), b = Math.log10(tb[i][0]); if(l <= b + 1e-12) return tb[i - 1][1] + (tb[i][1] - tb[i - 1][1]) * (l - a) / (b - a); }
  return tb[tb.length - 1][1];
}
function wgSphState(p){ var Re = Math.pow(10, p.lr), cs = wgSphCd(WG_SPH_S, Re), cg = wgSphCd(WG_SPH_G, Re), c = p.golf ? cg : cs; return {Re: Re, cs: cs, cg: cg, cd: c, turb: isFinite(c) ? (c < 0.3 ? 1 : 0) : NaN}; }
function wgSphereDrag(p){
  var s = wgSphState(p), g = '', x0 = 56, x1 = 380, y0 = 40, y1 = 290, l0 = 4.3, l1 = 6.65, i;
  var X = function(re){ return x0 + (Math.log10(re) - l0) / (l1 - l0) * (x1 - x0); }, Y = function(c){ return y1 - c / 0.6 * (y1 - y0); };
  g += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6].forEach(function(c){ g += wgS(x0 - 5, Y(c) + 4, wgT(c), 'end') + (c > 0 && c < 0.6 ? wgLine(x0, Y(c), x1, Y(c), 'wg-ax wg-thin wg-dash') : ''); });
  [[1e5, '10⁵'], [1e6, '10⁶'], [4e4, '4×10⁴'], [4e5, '4×10⁵'], [4e6, '4×10⁶']].forEach(function(t){ g += wgLine(X(t[0]), y1, X(t[0]), y1 + 4, 'wg-ax') + wgS(X(t[0]), y1 + 18, t[1]); });
  g += wgMathLine(x1, y1 + 38, ['Re = ', ['UD', 'ν'], ' (로그)'], 'wg-sub wg-s', 'end') + wgS(x0 + 6, y0 + 16, wgSub('C', 'D'), 'start');
  var cs = [], cg = [];
  for(i = 0; i <= 300; i++){ var r = Math.pow(10, l0 + (l1 - l0) * i / 300), a = wgSphCd(WG_SPH_S, r), b = wgSphCd(WG_SPH_G, r); if(isFinite(a)) cs.push([X(r), Y(a)]); if(isFinite(b)) cg.push([X(r), Y(b)]); }
  g += wgPoly(cs, 'wg-ink wg-nofill wg-thick') + wgPoly(cg, 'wg-bl wg-nofill wg-thick wg-dash') + wgS(X(1.3e6), Y(0.05), '매끈한 구', 'start') + wgS(X(6.2e4), Y(0.21) + 4, '골프공', 'start');
  g += wgLine(X(s.Re), y0, X(s.Re), y1, 'wg-hi wg-dash');
  if(isFinite(s.cs)) g += wgDot(X(s.Re), Y(s.cs), p.golf ? 4 : 6, p.golf ? 'wg-dot' : 'wg-dothi');
  if(isFinite(s.cg)) g += wgDot(X(s.Re), Y(s.cg), p.golf ? 6 : 4, p.golf ? 'wg-dothi' : 'wg-dot');
  // 오른쪽: 고른 공의 박리점 · 후류(정성)
  var cx = 470, cy = 160, R = 34;
  for(i = -1; i <= 1; i++) g += wgArrow(398, cy + i * 44, 426, cy + i * 44, 'wg-ax');
  if(isFinite(s.turb)){
    var th = (s.turb ? 120 : 80) * Math.PI / 180, sx = cx - R * Math.cos(th), sy = R * Math.sin(th), wh = s.turb ? 0.55 * R : 0.98 * R, xe = 630;
    g += '<path d="M' + sx.toFixed(1) + ' ' + (cy - sy).toFixed(1) + ' C' + (sx + 40).toFixed(1) + ' ' + (cy - sy - 10).toFixed(1) + ' ' + (xe - 40) + ' ' + (cy - wh).toFixed(1) + ' ' + xe + ' ' + (cy - wh * 0.9).toFixed(1) +
      ' L' + xe + ' ' + (cy + wh * 0.9).toFixed(1) + ' C' + (xe - 40) + ' ' + (cy + wh).toFixed(1) + ' ' + (sx + 40).toFixed(1) + ' ' + (cy + sy + 10).toFixed(1) + ' ' + sx.toFixed(1) + ' ' + (cy + sy).toFixed(1) + ' Z" class="wg-band" style="stroke:var(--sub);stroke-width:1.2"/>';
    g += wgDot(sx, cy - sy, 4.5, 'wg-dothi') + wgDot(sx, cy + sy, 4.5, 'wg-dothi') + wgSH(cx, cy - R - 32, '박리점: ' + (s.turb ? '난류 경계층(뒤쪽)' : '층류 경계층(앞쪽)'));
    g += wgS(540, cy + R + 52, '후류 ' + (s.turb ? '좁음' : '넓음'));
  } else g += wgS(cx, cy + R + 52, '그림 9.27 범위 밖');
  g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" class="wg-ln" style="fill:var(--paper)' + (p.golf ? ';stroke-dasharray:3 3' : '') + '"/>' + wgS(cx, cy + 5, p.golf ? '딤플' : '');
  g += wgS(408, 300, WG_SPH_BALL[p.golf ? 1 : 0] + ', 굵은 점 = 고른 공', 'start');
  return {svg: '<svg viewBox="0 0 640 345" role="img" aria-label="교재 그림 9.27 을 읽은 매끈한 구와 골프공의 항력계수 곡선, 고른 공의 박리점과 후류 폭">' + g + '</svg>',
    out: wgOut([['Re', 'Re', s.Re, wgSci(s.Re), ''], ['C<sub>D</sub>(고른 공)', 'cd', s.cd, wgN(s.cd, 3), ''], ['C<sub>D</sub> 매끈한 구', 'cs', s.cs, wgN(s.cs, 3), ''], ['C<sub>D</sub> 골프공', 'cg', s.cg, wgN(s.cg, 3), '']])};
}
// 압력구배가 있는 쿠에트 유동(응용유체 ch06 6.9.2) — 아래판 고정 · 위판 U, 틈 b. 본문 식을 무차원으로 쓴 꼴 u/U = η + Pη(1 − η), η = y/b,
//   P = −(b²/(2μU))·dp/dx. 벽 전단 τ(아래) = μU(1 + P)/b · τ(위) = μU(1 − P)/b, 단위 폭 유량 q = Ub(1/2 + P/6). P < −1 이면 아래판 근처 역류.
function wgCouState(p){
  var b = p.b / 1000, P = -(b * b / (2 * p.mu * p.U)) * p.dpdx * 1000, f = function(e){ return e + P * e * (1 - e); }, mn = Math.min(0, f(1)), mx = Math.max(f(0), f(1)), es = P !== 0 ? (1 + P) / (2 * P) : -1;
  if(es > 0 && es < 1){ mn = Math.min(mn, f(es)); mx = Math.max(mx, f(es)); }
  return {P: P, q: p.U * b * (0.5 + P / 6), t0: p.mu * p.U * (1 + P) / b, t1: p.mu * p.U * (1 - P) / b, umin: p.U * mn, umax: p.U * mx, back: P < -1, dpc: 2 * p.mu * p.U / (b * b) / 1000};
}
function wgCouette(p){
  var s = wgCouState(p), g = '', ya = 50, yb = 250, xL = 60, xR = 600, i, pts = [], lin = [], par = [];
  var uPos = Math.max(p.U, s.umax, 0.25 * p.Umax), uNeg = Math.max(0, -s.umin), spanU = Math.max(p.Umax, uPos + uNeg * 1.15);
  var x0 = xL + 40 + (uNeg > 0 ? Math.min(220, (uNeg / spanU) * (xR - xL - 80)) : 120);
  var k = Math.min((xR - x0 - 16) / Math.max(uPos, 1e-6), (x0 - xL - 16) / Math.max(uNeg, 1e-6), 200 / p.Umax);
  var U = function(e){ return p.U * (e + s.P * e * (1 - e)); }, Yy = function(e){ return yb - e * (yb - ya); }, Xu = function(u){ return Math.max(xL + 4, Math.min(xR - 4, x0 + u * k)); };
  g += '<rect x="' + xL + '" y="' + (ya - 10) + '" width="' + (xR - xL) + '" height="10" class="wg-beam"/><rect x="' + xL + '" y="' + yb + '" width="' + (xR - xL) + '" height="10" class="wg-el"/>';
  g += wgArrow(xR - 120, ya - 22, xR - 120 + Math.min(90, p.U / p.Umax * 80) + 14, ya - 22, 'wg-ink') + wgS(xR - 124, ya - 18, '위판 U', 'end') + wgS(xL, yb + 28, '아래판 고정', 'start') + wgLine(x0, ya, x0, yb, 'wg-ax');
  for(i = 1; i < 10; i++){ var e = i / 10; if(Math.abs(U(e) * k) > 3) g += wgArrow(x0, Yy(e), Xu(U(e)), Yy(e), 'wg-bl wg-thin'); }
  for(i = 0; i <= 60; i++){ var e2 = i / 60; pts.push([Xu(U(e2)), Yy(e2)]); lin.push([Xu(p.U * e2), Yy(e2)]); par.push([Xu(p.U * s.P * e2 * (1 - e2)), Yy(e2)]); }
  g += wgPoly(lin, 'wg-ax wg-dash') + wgPoly(par, 'wg-ax wg-thin wg-dash') + wgPoly(pts, 'wg-bl wg-nofill wg-thick');
  g += wgS(Xu(p.U) + 6, ya + 18, '전단 몫(직선)', 'start') + wgS(xR - 4, yb + 28, '굵은 선 = u(y), 가는 점선 = 압력 몫', 'end');
  if(s.back) g += wgSH(x0 - 8, yb - 14, '역류', 'end');
  g += wgS(xL, 304, 'P = ' + wgN(s.P, 2) + (s.P < -1 ? ' < −1 → 아래판 근처 역류' : s.P < 0 ? ' (역압력구배)' : s.P > 0 ? ' (순압력구배)' : ' (압력구배 없음)'), 'start');
  return {svg: '<svg viewBox="0 0 640 314" role="img" aria-label="두 평판 사이 쿠에트 유동의 속도분포와 전단 몫, 압력 몫">' + g + '</svg>',
    out: wgOut([['P', 'P', s.P, wgN(s.P, 3), ''], ['q', 'q', s.q, wgN(s.q * 1000, 4), '×10⁻³ m²/s'], ['τ(아래판)', 't0', s.t0, wgN(s.t0, 2), 'Pa'], ['τ(위판)', 't1', s.t1, wgN(s.t1, 2), 'Pa'],
      ['u 최솟값', 'umin', s.umin, wgN(s.umin, 3), 'm/s'], ['역류 시작 ' + wgFracHtml('dp', 'dx'), 'dpc', s.dpc, wgN(s.dpc, 2), 'kPa/m']])};
}
// 마하콘(응용유체 ch11) — 음원이 Ma 로 오른쪽으로 가며 같은 시간 간격마다 압력파를 낸다(음속 = 1, 원 여섯 개). Ma ≥ 1 이면 sin α = 1/Ma(교재 식 11.39).
var WG_MACH_REG = ['아음속', '음속', '초음속'];
function wgMachState(p){ var reg = Math.abs(p.Ma - 1) < 0.005 ? 1 : p.Ma < 1 ? 0 : 2; return {reg: reg, al: reg === 1 ? 90 : reg === 2 ? Math.asin(Math.min(1, 1 / p.Ma)) * 180 / Math.PI : NaN, sa: reg === 1 ? 1 : reg === 2 ? 1 / p.Ma : NaN}; }
function wgMachCone(p){
  var s = wgMachState(p), g = '', xs = 470, cy = 160, N = 6, d = Math.min(22, (xs - 30) / (N * (p.Ma + 1))), k;
  g += wgLine(30, cy, 620, cy, 'wg-ax wg-thin wg-dash');
  for(k = 1; k <= N; k++){ var cx = xs - p.Ma * k * d; g += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy + '" r="' + (k * d).toFixed(1) + '" class="wg-ax' + (k === N ? '' : ' wg-thin') + '"/>' + wgDot(cx, cy, 2.2, 'wg-dot'); }
  if(s.reg >= 1){
    var isSonic = s.reg === 1;
    var a = isSonic ? Math.PI / 2 : Math.asin(Math.min(1, 1 / p.Ma)), L = (p.Ma * N * d) * Math.cos(a);
    // 음속에서는 원의 공통 접선을 그린다. 초음속에서는 마지막 파면 접점까지 연장하고 그림 틀 안으로 자른다.
    if (isSonic) g += wgLine(xs, cy - 108, xs, cy + 108, 'wg-hi wg-thick');
    else g += wgClipRect([[xs, cy], [xs - L * Math.cos(a), cy - L * Math.sin(a)]], 20, 14, 620, 304).map(function(r){ return wgPoly(r, 'wg-hi wg-thick'); }).join('') +
      wgClipRect([[xs, cy], [xs - L * Math.cos(a), cy + L * Math.sin(a)]], 20, 14, 620, 304).map(function(r){ return wgPoly(r, 'wg-hi wg-thick'); }).join('');
    var ar = 60, ax = xs - (ar + 14) * Math.cos(a * 0.48), ay = cy - (ar + 14) * Math.sin(a * 0.48);
    // α 이름이 파면 원에 닿지 않게 음원 위쪽 빈 틈(또는 호 바깥)을 고른다
    var aHit = false;
    for(k = 1; k <= N; k++){ var wx = xs - p.Ma * k * d; if(Math.abs(Math.hypot(ax - wx, ay - cy) - k * d) < 12) aHit = true; }
    if(p.Ma < 1.07){ ax = xs + 18; ay = cy - ar; }
    else if(aHit){ ax = xs - 28; ay = cy - Math.max(16, 28 * Math.tan(a) + 14); }
    ay = Math.max(24, ay);
    g += '<path d="M' + (xs - ar).toFixed(1) + ' ' + cy + ' A' + ar + ' ' + ar + ' 0 0 1 ' + (xs - ar * Math.cos(a)).toFixed(1) + ' ' + (cy - ar * Math.sin(a)).toFixed(1) + '" class="wg-hi wg-nofill"/>' + wgSH(ax, ay + 4, 'α');
  }
  var vLabY = s.reg === 0 ? Math.max(22, cy - N * d - 12) : cy - 12;
  g += wgDot(xs, cy, 6, 'wg-comp') + wgArrow(xs + 8, cy, xs + 8 + Math.min(110, 30 * p.Ma), cy, 'wg-bl') + wgS(s.reg === 0 ? xs : xs + 12, vLabY, '음원 V = Ma c', s.reg === 0 ? 'middle' : 'start');
  g += wgS(30, 318, '점 = 파 발생 자리, 원 = 지금 파면, ' + WG_MACH_REG[s.reg] + (s.reg === 2 ? ' (원뿔 밖 무음)' : s.reg === 1 ? ' (접선 · 한계각 90°)' : ''), 'start');
  return {svg: '<svg viewBox="0 0 640 330" role="img" aria-label="움직이는 음원이 같은 간격으로 낸 압력파와 초음속일 때의 마하콘">' + g + '</svg>',
    out: wgOut([['Ma', 'Ma', p.Ma, wgN(p.Ma, 2), ''], ['영역', 'reg', s.reg, WG_MACH_REG[s.reg], ''], ['sin α = ' + wgFracHtml('1', 'Ma'), 'sa', s.sa, wgN(s.sa, 3), ''], ['α', 'al', s.al, wgN(s.al, 1), '°']])};
}
// 단열 끝단 핀(열전달 ch03 3.6, 원형 핀) — m = √(hP/kA_c) = √(4h/(kD)), θ/θ_b = cosh m(L − x)/cosh mL, q_f = √(hPkA_c)·θ_b·tanh mL,
//   핀 효율 η_f = tanh mL / mL (표준 열전달 상관식 — 단면 고른 곧은 핀 · 단열 끝).
function wgFinRatio(mL, u){
  // cosh(mL(1 - u)) / cosh(mL) = (e^{-mL u} + e^{-mL(2 - u)}) / (1 + e^{-2 mL}) — mL > 709 에서도 NaN/Overflow 없음
  return (Math.exp(-mL * u) + Math.exp(-mL * (2 - u))) / (1 + Math.exp(-2 * mL));
}
function wgFinState(p){
  var D = p.D / 1000, L = p.L / 1000, m = Math.sqrt(4 * p.h / (p.k * D)), mL = m * L, P = Math.PI * D, Ac = Math.PI * D * D / 4;
  return {m: m, mL: mL, thL: p.tb * wgFinRatio(mL, 1), eta: Math.tanh(mL) / mL, qf: Math.sqrt(p.h * P * p.k * Ac) * p.tb * Math.tanh(mL)};
}
function wgFinProfile(p){
  var s = wgFinState(p), g = '', x0 = 56, x1 = 320, y0 = 40, y1 = 250, i, pts = [], X = function(xm){ return x0 + xm / p.Lmax * (x1 - x0); }, Y = function(v){ return y1 - v * (y1 - y0); };
  g += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  [0, 0.5, 1].forEach(function(v){ g += wgS(x0 - 5, Y(v) + 4, wgT(v), 'end'); });
  [0, 0.5, 1].forEach(function(f){ g += wgS(X(f * p.Lmax), y1 + 16, wgT(f * p.Lmax)); });
  g += wgS(x1, y1 + 32, 'x (mm)', 'end') + wgMathLine(x0, y0 - 12, [['θ', wgSub('θ', 'b')], ' (밑동 대비 초과온도)'], 'wg-sub wg-s', 'start');
  for(i = 0; i <= 80; i++){ var xm = p.L * i / 80; pts.push([X(xm), Y(wgFinRatio(s.mL, i / 80))]); }
  var endRatio = wgFinRatio(s.mL, 1);
  g += '<rect x="' + x0 + '" y="' + (y1 - 8) + '" width="' + (X(p.L) - x0).toFixed(1) + '" height="8" class="wg-el"/>' + wgPoly(pts, 'wg-bl wg-nofill wg-thick') + wgDot(X(p.L), Y(endRatio), 5, 'wg-dothi');
  // 끝 이름은 점 위 8 px — 짧은 핀(끝값 ≈ 1)이면 틀 윗변 위 제목까지 올라가 겹쳐서(2026-12-04 G2C-CRIT-028) 윗변 16 px 안쪽이면 점 아래로 내린다(곡선은 밑동 쪽이 더 높아 아래가 빈다)
  var ty = Y(endRatio);
  g += wgSH(Math.min(X(p.L) + 6, x1 - 60), ty - 8 < y0 + 16 ? ty + 20 : ty - 8, '끝 ' + wgN(s.thL, 1) + ' K', 'start');
  var ex0 = 380, ex1 = 620, mm = Math.max(5, s.mL * 1.1), EX = function(v){ return ex0 + v / mm * (ex1 - ex0); }, ec = [];
  for(i = 1; i <= 120; i++){ var v = mm * i / 120; ec.push([EX(v), Y(Math.tanh(v) / v)]); }
  g += '<rect x="' + ex0 + '" y="' + y0 + '" width="' + (ex1 - ex0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>' + wgPoly([[EX(0), Y(1)]].concat(ec), 'wg-ln wg-nofill wg-thick');
  [0, 0.5, 1].forEach(function(v){ g += wgS(ex0 - 5, Y(v) + 4, wgT(v), 'end'); });
  var tk = wgNice(mm / 4), t;
  for(t = 0; t <= mm + 1e-9; t += tk) g += wgS(EX(t), y1 + 16, wgT(t));
  g += wgS(ex1, y1 + 32, 'mL', 'end') + wgMathLine(ex0, y0 - 12, ['핀 효율 ' + wgSub('η', 'f') + ' = ', ['tanh mL', 'mL']], 'wg-sub wg-s', 'start') + wgDot(EX(s.mL), Y(s.eta), 5.5, 'wg-dothi') + wgLine(EX(s.mL), Y(s.eta), EX(s.mL), y1, 'wg-hi wg-dash');
  return {svg: '<svg viewBox="0 0 640 290" role="img" aria-label="단열 끝단 핀의 온도 분포와 mL 에 따른 핀 효율 곡선">' + g + '</svg>',
    out: wgOut([['m', 'm', s.m, wgN(s.m, 2), 'm⁻¹'], ['mL', 'mL', s.mL, wgN(s.mL, 3), ''], ['θ(L)', 'thL', s.thL, wgN(s.thL, 1), 'K'], ['η<sub>f</sub>', 'eta', s.eta, wgN(s.eta, 3), ''], ['q<sub>f</sub>', 'qf', s.qf, wgN(s.qf, 2), 'W']])};
}
// Pr 과 두 경계층(열전달 ch06 6.4 · ch07 층류 평판) — δ/δ_t ≈ Pr^(1/3)(표준 열전달 상관식, Pr ≥ 약 0.6, 예 Pr = 7 → 1.91). δ(x) 는 √x 꼴 고정,
//   단면의 속도 · 온도 분포는 같은 3차 꼴(1.5η − 0.5η³)로 두께만 다르게 — 모양을 보이는 정성 꼴이고 값은 두께 비만 쓴다.
function wgPrState(p){ var Pr = Math.pow(10, p.lpr), r = Math.pow(Pr, 1 / 3); return {Pr: Pr, r: r, inv: 1 / r, ok: Pr >= 0.6 ? 1 : 0}; }
function wgPrLayers(p){
  var s = wgPrState(p), g = '', x0 = 60, x1 = 600, yb = 250, D = 70, i, dv = [], dt = [], top = 34;
  var dl = function(x){ return D * Math.sqrt(Math.max(0, x - x0) / (x1 - x0)); };
  g += '<rect x="' + x0 + '" y="' + yb + '" width="' + (x1 - x0) + '" height="10" class="wg-el"/>' + (D * s.inv > yb - top ? wgS(x1, top - 8, wgSub('δ', 't') + '<tspan dy="-4"> 는 그림 위로 이어짐</tspan>', 'end') : '');
  for(i = 0; i <= 100; i++){ var x = x0 + (x1 - x0) * i / 100; dv.push([x, yb - dl(x)]); dt.push([x, yb - dl(x) * s.inv]); }
  g += wgClipRect(dt, x0, top, x1, yb).map(function(r){ return wgPoly(r, 'wg-hi wg-nofill wg-thick wg-dash'); }).join('') + wgPoly(dv, 'wg-bl wg-nofill wg-thick');
  var xc = 470, dvc = dl(xc), dtc = dvc * s.inv, A = 90, vp = [], tp = [];
  for(i = 0; i <= 40; i++){ var e = i / 40, f = 1.5 * e - 0.5 * e * e * e; vp.push([xc + A * f, yb - e * dvc]); tp.push([xc + A * f, yb - e * dtc]); }
  if(yb - dtc >= top) tp.push([xc + A, top]);
  g += wgLine(xc, yb, xc, top, 'wg-ax wg-thin') + wgPoly(vp.concat([[xc + A, top]]), 'wg-bl wg-nofill') + wgClipRect(tp, xc - 2, top, xc + A + 2, yb).map(function(r){ return wgPoly(r, 'wg-hi wg-nofill'); }).join('');
  g += wgS(xc + A + 6, yb - dvc + 4, 'δ', 'start') + wgSH(xc - 6, Math.max(top + 12, yb - dtc + 4), wgSub('δ', 't'), 'end');
  g += wgS(x0, 292, '평판 위: 실선 = 속도 경계층 δ, 점선 = 열 경계층 ' + wgSub('δ', 't') + (s.ok ? '' : '<tspan>, Pr < 0.6 은 식 7.24 범위 밖(경향만)</tspan>'), 'start');
  return {svg: '<svg viewBox="0 0 640 300" role="img" aria-label="평판 위 속도 경계층과 열 경계층의 두께, 한 단면의 속도와 온도 분포">' + g + '</svg>',
    out: wgOut([['Pr', 'Pr', s.Pr, s.Pr < 1 ? wgN(s.Pr, 3) : wgN(s.Pr, 1), ''], [wgFracHtml('δ', 'δ<sub>t</sub>'), 'r', s.r, wgN(s.r, 3), ''], [wgFracHtml('δ<sub>t</sub>', 'δ'), 'inv', s.inv, wgN(s.inv, 3), '']])};
}
// 페이저 회전과 그림자(전기전자 ch03 페이저 절) — A cos(ωt + θ) = Re{A e^{j(ωt + θ)}}: 화살표가 ωt 만큼 돌고 실수축 그림자가 순간값.
//   같은 주파수 둘의 합은 복소수 합 C∠φ = A∠θ₁ + B∠θ₂(본문 예 5∠0 + 12∠90° = 13∠67.4°).
function wgPhState(p){
  var r = Math.PI / 180, re = p.A * Math.cos(p.th1 * r) + p.B * Math.cos(p.th2 * r), im = p.A * Math.sin(p.th1 * r) + p.B * Math.sin(p.th2 * r), C = Math.hypot(re, im);
  // 같은 크기의 반대 방향 벡터는 반올림 잔차까지 없앤다. 각도가 정의되지 않는 점이다.
  if(C <= 1e-9) C = 0;
  var ph = C ? Math.atan2(im, re) / r : null;
  return {C: C, ph: ph, v1: p.A * Math.cos((p.wt + p.th1) * r), v2: p.B * Math.cos((p.wt + p.th2) * r), vs: C ? C * Math.cos((p.wt + ph) * r) : 0};
}
function wgPhasorRotate(p){
  var s = wgPhState(p), g = '', r = Math.PI / 180, cx = 160, cy = 170, M = Math.max(1, p.A + p.B), k = 130 / M, i;
  var tip = function(a, th){ return [a * Math.cos((p.wt + th) * r), a * Math.sin((p.wt + th) * r)]; }, a1 = tip(p.A, p.th1), a2 = tip(p.B, p.th2), sm = [a1[0] + a2[0], a1[1] + a2[1]];
  g += wgLine(cx - 140, cy, cx + 140, cy, 'wg-ax') + wgLine(cx, cy - 140, cx, cy + 140, 'wg-ax') + wgS(cx + 146, cy + 5, 'Re', 'start') + wgS(cx, cy - 146, 'Im');
  // 축 이름은 축 끝 바깥 — 합 원의 반지름이 최대 130(= 130/M × (A + B))이라 축 안쪽(140 안)에 두면 큰 합에서 점선 원이 글자를 가른다(2026-12-04 Edge wgoverlap 4/162)
  g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (s.C * k).toFixed(1) + '" class="wg-ax wg-thin wg-dash"/>';
  if(p.A > 0) g += wgArrow(cx, cy, cx + a1[0] * k, cy - a1[1] * k, 'wg-bl wg-thin');
  if(p.B > 0) g += wgArrow(cx + a1[0] * k, cy - a1[1] * k, cx + sm[0] * k, cy - sm[1] * k, 'wg-bl wg-dash');
  if(s.C) g += wgArrow(cx, cy, cx + sm[0] * k, cy - sm[1] * k, 'wg-hi wg-thick');
  g += wgLine(cx + sm[0] * k, cy - sm[1] * k, cx + sm[0] * k, cy, 'wg-hi wg-thin wg-dash') + wgDot(cx + sm[0] * k, cy, 5, 'wg-dothi') + wgS(cx - 136, cy + 150, s.C ? '굵은 화살 = 합, 그림자(주황 점) = 순간값' : '합이 0이므로 위상이 정해지지 않습니다', 'start');
  var x0 = 340, x1 = 620, ky = 130 / M, X = function(d){ return x0 + d / 360 * (x1 - x0); }, Y = function(v){ return cy - v * ky; }, w1 = [], w2 = [], ws = [];
  for(i = 0; i <= 180; i++){ var d = i * 2; w1.push([X(d), Y(p.A * Math.cos((d + p.th1) * r))]); w2.push([X(d), Y(p.B * Math.cos((d + p.th2) * r))]); ws.push([X(d), Y(s.C ? s.C * Math.cos((d + s.ph) * r) : 0)]); }
  g += wgLine(x0, cy, x1, cy, 'wg-ax') + wgLine(x0, cy - 140, x0, cy + 140, 'wg-ax') + wgPoly(w1, 'wg-bl wg-nofill wg-thin') + wgPoly(w2, 'wg-bl wg-nofill wg-dash') + wgPoly(ws, 'wg-hi wg-nofill wg-thick');
  [0, 90, 180, 270, 360].forEach(function(d){ g += wgS(X(d), cy + 156, d + '°'); });
  g += wgLine(X(p.wt), cy - 140, X(p.wt), cy + 140, 'wg-hi wg-dash') + wgDot(X(p.wt), Y(s.vs), 5, 'wg-dothi') + wgS(x1, cy + 172, 'ωt, 가는 실선 첫째, 점선 둘째, 굵은 선 합', 'end');
  return {svg: '<svg viewBox="0 0 640 350" role="img" aria-label="복소평면에서 도는 두 페이저와 합, 실수축 그림자와 같은 순간의 파형">' + g + '</svg>',
    out: wgOut([['합 C', 'C', s.C, wgN(s.C, 2), ''], s.C ? ['합 φ', 'ph', s.ph, wgN(s.ph, 1), '°'] : ['합 φ', 'ph', '', '미정', ''], ['v₁(t)', 'v1', s.v1, wgN(s.v1, 2), ''], ['v₂(t)', 'v2', s.v2, wgN(s.v2, 2), ''], ['합(t)', 'vs', s.vs, wgN(s.vs, 2), '']])};
}
// 테브난 등가와 부하(전기전자 ch04 「테브난 등가」 문단 + ch02 전압 분배 + ch01 전력) — I = V_th/(R_th + R_L), V_L = I·R_L, P_L = I²R_L.
//   P_L 은 R_L = R_th 에서 가장 크고 그 값은 V_th²/(4R_th) — 위 세 식을 R_L 로 미분한 결과(본문 밖 새 사실 아님). 효율 η = R_L/(R_th + R_L).
function wgThState(p){ var I = p.Vth / (p.Rth + p.RL); return {I: I, VL: I * p.RL, PL: I * I * p.RL, eta: p.RL / (p.Rth + p.RL), Pm: p.Vth * p.Vth / (4 * p.Rth)}; }
function wgZigV(x, y1, y2, cls){ var n = 8, pts = [[x, y1], [x, y1 + 5]], dy = (y2 - y1 - 10) / n, i; for(i = 0; i < n; i++) pts.push([x + (i % 2 ? 6 : -6), y1 + 5 + dy * (i + 0.5)]); pts.push([x, y2 - 5], [x, y2]); return wgPoly(pts, cls + ' wg-nofill'); }
function wgTheveninLoad(p){
  var s = wgThState(p), g = '', i;
  g += wgLine(70, 60, 120, 60, 'wg-ln') + wgZig(120, 210, 60, 'wg-ln') + wgLine(210, 60, 260, 60, 'wg-ln') + wgLine(260, 60, 260, 110, 'wg-ln') + wgZigV(260, 110, 190, 'wg-ln') + wgLine(260, 190, 260, 240, 'wg-ln') + wgLine(260, 240, 70, 240, 'wg-ln');
  g += wgLine(70, 60, 70, 125, 'wg-ln') + '<circle cx="70" cy="150" r="25" class="wg-ln" style="fill:var(--paper)"/>' + wgLine(70, 175, 70, 240, 'wg-ln') + wgS(70, 145, '+') + wgS(70, 165, '−');
  g += wgS(40, 154, wgSub('V', 'th'), 'end') + wgS(165, 44, wgSub('R', 'th') + '<tspan dy="-4"> = ' + wgT(p.Rth) + ' Ω</tspan>') + wgS(274, 154, wgSub('R', 'L') + '<tspan dy="-4"> = ' + wgT(p.RL) + ' Ω</tspan>', 'start');
  g += wgArrow(215, 76, 250, 76, 'wg-hi') + wgSH(232, 96, 'I') + wgS(160, 272, '단자 왼쪽 = 테브난 등가, 오른쪽 = 부하', 'middle');
  var x0 = 390, x1 = 620, y0 = 40, y1 = 250, Pt = Math.max(s.Pm, s.PL) * 1.1, X = function(R){ return x0 + R / p.RLmax * (x1 - x0); }, Y = function(P){ return y1 - P / Pt * (y1 - y0); }, cv = [];
  for(i = 0; i <= 160; i++){ var R = p.RLmax * i / 160; cv.push([X(R), Y(p.Vth * p.Vth * R / ((p.Rth + R) * (p.Rth + R)))]); }
  g += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>' + wgPoly(cv, 'wg-ln wg-nofill wg-thick') + wgLine(X(p.Rth), y0, X(p.Rth), y1, 'wg-ax wg-dash');
  g += wgS(X(p.Rth), y1 + 16, wgSub('R', 'th')) + wgS(x1, y1 + 32, wgSub('R', 'L') + '<tspan dy="-4"> (Ω, 0 ~ ' + wgT(p.RLmax) + ')</tspan>', 'end') + wgS(x0, y0 - 10, wgSub('P', 'L') + '<tspan dy="-4"> (W), 점선 = 최대</tspan>', 'start');
  g += wgS(x0 - 5, Y(s.Pm) + 4, wgT(Math.round(s.Pm * 100) / 100), 'end') + wgLine(x0, Y(s.Pm), x1, Y(s.Pm), 'wg-ax wg-thin wg-dash') + wgDot(X(p.RL), Y(s.PL), 5.5, 'wg-dothi');
  return {svg: '<svg viewBox="0 0 640 290" role="img" aria-label="테브난 등가 전원과 부하 저항 회로, 부하 저항에 따른 부하 전력 곡선">' + g + '</svg>',
    out: wgOut([['I', 'I', s.I, wgN(s.I, 3), 'A'], ['V<sub>L</sub>', 'VL', s.VL, wgN(s.VL, 2), 'V'], ['P<sub>L</sub>', 'PL', s.PL, wgN(s.PL, 2), 'W'], ['η', 'eta', s.eta, wgN(100 * s.eta, 1), '%'], ['P<sub>L</sub> 최대', 'Pm', s.Pm, wgN(s.Pm, 2), 'W']])};
}
// ── 구멍을 넘는 경로 변형(공학수학 2 ch18 sec-deform, 2026-12-03): 닫힌 경로 = 타원 a = 2.6s, b = 1.7s(원점 중심, 반시계), 구멍 z0 = x + iy.
//   ∮ dz/(z − z0) 를 사다리꼴 720 점으로 직접 더한다(주기 함수라 경로 밖 점에서 오차가 지수적으로 작다). 줄여도 구멍을 감싼 동안 2πi, 넘는 순간 0 으로 뛴다.
//   ρ = √((x/a)² + (y/b)²) — ρ < 1 안 · > 1 밖. |ρ − 1| < 0.02 는 「경로 위」로 보고 값을 안 낸다(그 근처에선 720 점 합이 참값에서 벗어난다 — 고른 문턱).
//   넘는 축척 s* = √((x/2.6)² + (y/1.7)²). 못 보는 것: 다른 피적분함수(1/(z − z0)² 등)는 다루지 않는다.
var WG_HOLE = {A: 2.6, B: 1.7, N: 720, ON: 0.02};
function wgHoleState(p){
  var a = WG_HOLE.A * p.s, b = WG_HOLE.B * p.s, rho = Math.sqrt(p.x * p.x / (a * a) + p.y * p.y / (b * b)), on = Math.abs(rho - 1) < WG_HOLE.ON, re = 0, im = 0, i, t, zr, zi, dr, di, wr, wi, m;
  for(i = 0; i < WG_HOLE.N; i++){
    t = 2 * Math.PI * i / WG_HOLE.N; zr = a * Math.cos(t) - p.x; zi = b * Math.sin(t) - p.y; dr = -a * Math.sin(t); di = b * Math.cos(t);
    m = zr * zr + zi * zi; wr = (dr * zr + di * zi) / m; wi = (di * zr - dr * zi) / m; re += wr; im += wi;
  }
  re *= 2 * Math.PI / WG_HOLE.N; im *= 2 * Math.PI / WG_HOLE.N;
  return {rho: rho, on: on ? 1 : 0, inside: rho < 1 ? 1 : 0, re: on ? NaN : re, im: on ? NaN : im, n: on ? NaN : Math.round(im / (2 * Math.PI)), sc: Math.sqrt(p.x * p.x / (WG_HOLE.A * WG_HOLE.A) + p.y * p.y / (WG_HOLE.B * WG_HOLE.B))};
}
function wgMovingHole(p){
  var s = wgHoleState(p), cx = 170, cy = 172, k = 48, H = 150, g = '', i, pts = [], ref = [];
  function X(x){ return cx + x * k; } function Y(y){ return cy - y * k; }
  g += wgFrame(cx, cy, H, k, 3);
  for(i = 0; i <= 120; i++){ var t = 2 * Math.PI * i / 120; ref.push([X(WG_HOLE.A * Math.cos(t)), Y(WG_HOLE.B * Math.sin(t))]); pts.push([X(WG_HOLE.A * p.s * Math.cos(t)), Y(WG_HOLE.B * p.s * Math.sin(t))]); }
  g += wgPoly(ref, 'wg-ax wg-thin wg-dash') + wgS(cx, cy + H + 40, '가는 점선 = 처음 경로(s = 1)');
  // 경로: 구멍을 감싸면 파랑 실선, 밖이면 주황 점선(색 + 선 모양) · 위 꼭대기에 반시계 화살
  var cls = s.on ? 'wg-ink wg-nofill wg-thick' : s.inside ? 'wg-bl wg-nofill wg-thick' : 'wg-hi wg-nofill wg-thick wg-dash', ya = Y(WG_HOLE.B * p.s);
  g += wgPoly(pts, cls) + wgArrow(cx + 6, ya, cx - 8, ya, s.inside && !s.on ? 'wg-bl' : s.on ? 'wg-ink' : 'wg-hi') + wgS(cx - 24, ya - 6, 'C');
  g += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="6" class="wg-ln" style="fill:var(--paper)"/>' + wgS(X(p.x) + (p.x >= 0 ? -12 : 12), Y(p.y) + (p.y >= 0 ? 22 : -14), wgSub('z', '0') + '<tspan dy="-4"> 구멍</tspan>', p.x >= 0 ? 'end' : 'start');
  g += wgDragH(X(p.x), Y(p.y), {dx: 'x', dy: 'y', ox: cx, oy: cy, sx: k});
  // 오른쪽: 축척 s 에 따른 ∮/(2πi) — 계단 하나, 뛰는 자리 = s*
  var x0 = 370, x1 = 620, y0 = 70, y1 = 220, SX = function(v){ return x0 + (v - 0.15) / 0.85 * (x1 - x0); }, NY = function(n){ return y1 - 15 - n * (y1 - y0 - 40); };
  g += wgMathLine((x0 + x1) / 2, 28, [['1', '2πi'], ' ∮ ', ['dz', 'z − ' + wgSub('z', '0')]], 'wg-t wg-s', 'middle') + '<rect x="' + x0 + '" y="' + y0 + '" width="' + (x1 - x0) + '" height="' + (y1 - y0) + '" class="wg-ax"/>';
  g += wgS(x0 - 6, NY(1) + 4, '1', 'end') + wgS(x0 - 6, NY(0) + 4, '0', 'end') + wgS(x0, y1 + 18, '0.15', 'start') + wgS(x1, y1 + 18, '1', 'end') + wgS((x0 + x1) / 2, y1 + 36, '경로 축척 s (줄일수록 왼쪽)');
  var sc = s.sc;
  if(sc > 0.15 && sc < 1){
    g += wgLine(SX(0.15), NY(0), SX(sc), NY(0), 'wg-hi wg-thick wg-dash') + wgLine(SX(sc), NY(1), SX(1), NY(1), 'wg-bl wg-thick') + wgLine(SX(sc), y0, SX(sc), y1, 'wg-ax wg-thin wg-dash') +
      '<circle cx="' + SX(sc).toFixed(1) + '" cy="' + NY(0).toFixed(1) + '" r="4" class="wg-hi" style="fill:var(--paper)"/>' + '<circle cx="' + SX(sc).toFixed(1) + '" cy="' + NY(1).toFixed(1) + '" r="4" class="wg-bl" style="fill:var(--paper)"/>' +
      wgS(Math.max(x0 + 68, Math.min(x1 - 68, SX(sc))), y0 - 8, 's* = ' + wgN(sc, 2) + ' (경로가 구멍 위)');
  } else {
    g += sc <= 0.15 ? wgLine(SX(0.15), NY(1), SX(1), NY(1), 'wg-bl wg-thick') + wgS((x0 + x1) / 2, y0 - 8, '어느 축척에서도 구멍을 감싼다') :
      wgLine(SX(0.15), NY(0), SX(1), NY(0), 'wg-hi wg-thick wg-dash') + wgS((x0 + x1) / 2, y0 - 8, '어느 축척에서도 구멍이 밖이다');
  }
  if(!s.on) g += wgDot(SX(p.s), NY(s.n), 6, s.n ? 'wg-comp' : 'wg-dothi');
  g += wgSH((x0 + x1) / 2, y1 + 66, s.on ? '경로가 구멍 위 — 적분 미정의' : s.n ? '구멍을 감쌈 → ∮ = 2πi' : '구멍이 밖 → ∮ = 0');
  g += wgS((x0 + x1) / 2, y1 + 88, '줄여도 구멍을 넘기 전에는 값이 그대로') + wgS((x0 + x1) / 2, y1 + 106, '— 중간값 없이 넘는 순간에만 뛴다');
  return {svg: '<svg viewBox="0 0 640 372" role="img" aria-label="구멍 z0 를 감싼 닫힌 경로를 줄이거나 구멍을 끌어 옮길 때 경로가 구멍을 넘는 순간에만 적분값이 2πi 와 0 사이를 뛰는 그림">' + g + '</svg>',
    out: wgOut([['Re ∮', 're', s.re, wgN(s.re, 3), ''], ['Im ∮', 'im', s.im, wgN(s.im, 3), ''], ['감은 수 n', 'n', s.n, wgN(s.n, 0), ''], ['ρ', 'rho', s.rho, wgN(s.rho, 3), ''], ['s*', 'sc', s.sc, wgN(s.sc, 3), '']])};
}
// 조작 칸 — 슬라이더(range)는 끝값을 선언에서, 수 칸(number)은 그대로 받는다. `play` 는 「재생」이 왕복시킬 슬라이더.
//   눈금(step)은 끝값 / 100 아래의 10 거듭제곱 — 끝값을 200 등분하면 0.03 처럼 떨어져 a = 1 m 같은 값에 못 선다(2026-11-22 실측).
// ── Phase 0-B 신규 「먼저 예측 → 공개」 위젯 3종(2026-12-07) — 유체역학 ch08 · 기계공작법 ch24 ──
//   1) parallel-pipes: 병렬 두 배관의 유량 분배 · 손실수두 동일(h_L,1 = h_L,2) · 유량 저항 R = 8(fL/D + K_L)/(π²gD⁴) · 밸브 조임 K₁.
//   2) milling-mode: 평밀링 상향(up) vs 하향(down) 절삭 — 칩 두께 t(θ) = f·sinθ, 수직분력 들림/누름, 리드스크루 백래시 틈새 δ.
//   3) milling-approach: 평밀링 · 정면밀링(중심 통과 / 단측 편심) 커터 진입 거리 l_c 기하 삼각형 · √(Dd) 근사 오차 · 절삭시간 t.
//   주의: SVG <text> 안에 유니코드 필기체 'ℓ' 을 쓰지 않고 세리프 이탤릭 l(wgEll)을 쓴다(bare_ell 규약 일치).
function wgEll(sub, rest){
  var base = '<tspan font-family="Times New Roman, serif" font-style="italic">l</tspan>';
  if(sub) base += '<tspan dy="4" font-size="72%">' + sub + '</tspan>';
  if(rest != null && rest !== '') base += (sub ? '<tspan dy="-4">' : '<tspan>') + rest + '</tspan>';
  return base;
}

// 1) 병렬 배관 유량 분배 (유체역학 ch08 8.7절, 병렬 관로 유량 분배식 + 저항 속산 h_L = R·Q²)
//    D1 · D2 cm, L1 · L2 m, f1 · f2 Darcy 마찰계수, K1 가지 1 밸브 손실계수, Q 총 유량 L/s.
function wgParallelState(p){
  var D1 = p.D1 / 100, D2 = p.D2 / 100, Q = p.Q / 1000, c = 8 / (Math.PI * Math.PI * WG_G);
  var R1 = c * (p.f1 * p.L1 / D1 + p.K1) / Math.pow(D1, 4);
  var R2 = c * (p.f2 * p.L2 / D2) / Math.pow(D2, 4);
  var r21 = Math.sqrt(R1 / R2);   // Q₂ / Q₁ = √(R₁ / R₂)
  var s1 = 1 / (1 + r21), s2 = 1 - s1;
  var Q1 = Q * s1, Q2 = Q * s2;
  var A1 = Math.PI * D1 * D1 / 4, A2 = Math.PI * D2 * D2 / 4;
  var V1 = Q1 / A1, V2 = Q2 / A2;
  var Req = 1 / Math.pow(1 / Math.sqrt(R1) + 1 / Math.sqrt(R2), 2);
  var hL = Req * Q * Q;
  var a1 = A1 / (A1 + A2), a2 = 1 - a1;
  return {R1: R1, R2: R2, Req: Req, r21: r21, s1: s1, s2: s2, Q1: Q1 * 1000, Q2: Q2 * 1000, V1: V1, V2: V2, hL: hL, a1: a1, a2: a2};
}
function wgParallelPipes(p){
  var s = wgParallelState(p), rev = !!p.rev, g = '';
  // 왼쪽: 실제 길이비(L₁:L₂) · 지름비(D₁:D₂) 이중벽 평행 배관 도식(A → B)
  var xA = 46, xP = 74, xB = 342, maxW = 240, Lm = Math.max(p.L1, p.L2, 1), Dm = Math.max(p.D1, p.D2, 1);
  var w1 = Math.max(30, maxW * p.L1 / Lm), w2 = Math.max(30, maxW * p.L2 / Lm);
  var h1 = Math.max(10, 36 * p.D1 / Dm), h2 = Math.max(10, 36 * p.D2 / Dm);
  var y1 = 104, y2 = 210, ym = (y1 + y2) / 2;
  g += wgS(20, 20, '실제 길이 · 지름 비례 (A → B)', 'start');
  // 입구 · 출구 헤더 + 접합점 A · B
  g += wgArrow(10, ym, xA - 6, ym, 'wg-ink') + wgLine(xA, y1, xA, y2, 'wg-ax') + wgLine(xA, y1, xP, y1, 'wg-ax');
  g += wgLine(xA, y2, xP, y2, 'wg-ax') + wgLine(xP + w1, y1, xB, y1, 'wg-ax wg-dash') + wgLine(xP + w2, y2, xB, y2, 'wg-ax wg-dash');
  g += wgLine(xB, y1, xB, y2, 'wg-ax') + wgArrow(xB + 4, ym, xB + 28, ym, 'wg-ink');
  g += wgDot(xA, ym, 4, 'wg-dot') + wgS(xA - 10, ym - 10, 'A', 'end') + wgDot(xB, ym, 4, 'wg-dot') + wgS(xB + 10, ym - 10, 'B', 'start');
  g += wgS(12, ym + 20, 'Q=' + wgT(p.Q), 'start');
  // 가지 1(위, 구리색 강조) · 가지 2(아래, 파랑 강조)
  g += '<rect x="' + xP + '" y="' + (y1 - h1 / 2).toFixed(1) + '" width="' + w1.toFixed(1) + '" height="' + h1.toFixed(1) + '" class="wg-area"/>';
  g += wgLine(xP, y1 - h1 / 2, xP + w1, y1 - h1 / 2, 'wg-ln') + wgLine(xP, y1 + h1 / 2, xP + w1, y1 + h1 / 2, 'wg-ln');
  g += '<rect x="' + xP + '" y="' + (y2 - h2 / 2).toFixed(1) + '" width="' + w2.toFixed(1) + '" height="' + h2.toFixed(1) + '" class="wg-blarea"/>';
  g += wgLine(xP, y2 - h2 / 2, xP + w2, y2 - h2 / 2, 'wg-ln') + wgLine(xP, y2 + h2 / 2, xP + w2, y2 + h2 / 2, 'wg-ln');
  // 밸브 기호(가지 1, K₁ > 0 일 때)
  if(p.K1 > 0){
    var vx = xP + w1 * 0.5, vr = Math.min(10, Math.max(6, h1 * 0.45));
    g += '<polygon points="' + (vx - vr).toFixed(1) + ',' + (y1 - vr).toFixed(1) + ' ' + (vx - vr).toFixed(1) + ',' + (y1 + vr).toFixed(1) + ' ' + vx.toFixed(1) + ',' + y1 + '" class="wg-dot"/>';
    g += '<polygon points="' + (vx + vr).toFixed(1) + ',' + (y1 - vr).toFixed(1) + ' ' + (vx + vr).toFixed(1) + ',' + (y1 + vr).toFixed(1) + ' ' + vx.toFixed(1) + ',' + y1 + '" class="wg-dot"/>';
    g += wgSH(xP, y1 + h1 / 2 + 34, '밸브 K₁=' + wgN(p.K1, 0), 'start');
  }
  // 관 위 직접 라벨(길이가 짧아도 시작점 xP 정렬이라 겹치지 않음)
  g += wgSH(xP, y1 - h1 / 2 - 10, '가지 1: D₁=' + wgT(p.D1) + ' cm, L₁=' + wgN(p.L1, 0) + ' m', 'start');
  g += wgS(xP, y2 - h2 / 2 - 10, '가지 2: D₂=' + wgT(p.D2) + ' cm, L₂=' + wgN(p.L2, 0) + ' m', 'start');
  // 공개 시 속도 비례 화살표(관 아래 여백에 그려 밸브/벽과 안 겹침)
  if(rev){
    var vm = Math.max(s.V1, s.V2, 1e-9), aL1 = Math.max(12, 64 * s.V1 / vm), aL2 = Math.max(12, 64 * s.V2 / vm);
    g += wgArrow(xP, y1 + h1 / 2 + 14, xP + aL1, y1 + h1 / 2 + 14, 'wg-hi');
    g += wgS(xP + aL1 + 6, y1 + h1 / 2 + 18, 'V₁=' + wgN(s.V1, 2) + ' m/s', 'start');
    g += wgArrow(xP, y2 + h2 / 2 + 14, xP + aL2, y2 + h2 / 2 + 14, 'wg-bl');
    g += wgS(xP + aL2 + 6, y2 + h2 / 2 + 18, 'V₂=' + wgN(s.V2, 2) + ' m/s', 'start');
  } else {
    g += wgS(xP, y1 + h1 / 2 + 18, 'V₁ = ? (예측 후 공개)', 'start');
    g += wgS(xP, y2 + h2 / 2 + 18, 'V₂ = ? (예측 후 공개)', 'start');
  }
  g += wgS(20, 294, '점선 = 등압 연결, 길이비 ' + wgN(p.L1 / p.L2, 2) + ' : 1, 지름비 ' + wgN(p.D1 / p.D2, 2) + ' : 1', 'start');
  // 오른쪽 위: 유량 몫(%) vs 단면적 몫(점선 눈금)
  var bx = 414, bw = 160, by1 = 56, by2 = 104, bh = 22;
  g += wgS(bx, 20, '유량 분배 몫 (%)', 'start') + wgS(bx, 38, '세로 점선 = 단면적 비 D²', 'start');
  g += wgLine(bx, by1 - 4, bx, by2 + bh + 4, 'wg-ax') + wgLine(bx, by2 + bh + 4, bx + bw, by2 + bh + 4, 'wg-ax');
  if(rev){
    g += '<rect x="' + bx + '" y="' + by1 + '" width="' + Math.max(2, bw * s.s1).toFixed(1) + '" height="' + bh + '" class="wg-area"/>';
    g += '<rect x="' + bx + '" y="' + by2 + '" width="' + Math.max(2, bw * s.s2).toFixed(1) + '" height="' + bh + '" class="wg-blarea"/>';
    g += wgLine(bx + bw * s.a1, by1 - 3, bx + bw * s.a1, by1 + bh + 3, 'wg-ink wg-dash wg-thin');
    g += wgLine(bx + bw * s.a2, by2 - 3, bx + bw * s.a2, by2 + bh + 3, 'wg-ink wg-dash wg-thin');
    g += wgSH(bx + bw + 4, by1 + 15, wgN(s.s1 * 100, 1) + '%', 'start');
    g += wgS(bx + bw + 4, by2 + 15, wgN(s.s2 * 100, 1) + '%', 'start');
    g += wgS(bx - 5, by1 + 15, 'Q₁', 'end') + wgS(bx - 5, by2 + 15, 'Q₂', 'end');
    g += wgMathLine(bx, by2 + bh + 22, [['Q₂', 'Q₁'], ' = ' + wgN(s.r21, 2) + '배 (면적비 ' + wgN(s.a2 / s.a1, 2) + '배)'], 'wg-sub wg-s', 'start');
  } else {
    g += '<rect x="' + bx + '" y="' + by1 + '" width="' + bw + '" height="' + bh + '" class="wg-sq"/>';
    g += '<rect x="' + bx + '" y="' + by2 + '" width="' + bw + '" height="' + bh + '" class="wg-sq"/>';
    g += wgS(bx - 5, by1 + 15, 'Q₁', 'end') + wgS(bx - 5, by2 + 15, 'Q₂', 'end');
    g += wgSH(bx + bw / 2, by1 + 15, '?') + wgSH(bx + bw / 2, by2 + 15, '?');
    g += wgS(bx, by2 + bh + 20, '예측 후 유량 몫 공개', 'start');
  }
  // 오른쪽 아래: 손실수두 비교 (항상 h_L,1 = h_L,2!)
  var hy1 = 198, hy2 = 236, hw = 140;
  g += wgS(bx, 182, '손실수두 (m) — 두 가지 동일', 'start');
  g += wgLine(bx, hy1 - 4, bx, hy2 + bh + 4, 'wg-ax');
  g += wgS(bx - 5, hy1 + 15, 'h₁', 'end') + wgS(bx - 5, hy2 + 15, 'h₂', 'end');
  if(rev){
    g += '<rect x="' + bx + '" y="' + hy1 + '" width="' + hw + '" height="' + bh + '" class="wg-area"/>';
    g += '<rect x="' + bx + '" y="' + hy2 + '" width="' + hw + '" height="' + bh + '" class="wg-blarea"/>';
    g += wgLine(bx + hw, hy1 - 4, bx + hw, hy2 + bh + 4, 'wg-hi wg-dash wg-thin');
    var hTxt = s.hL >= 1000 ? wgSciSvg(s.hL) : wgN(s.hL, s.hL < 10 ? 2 : 1);
    g += wgSH(bx + hw + 6, hy1 + 15, hTxt, 'start') + wgS(bx + hw + 6, hy2 + 15, hTxt, 'start');
    g += wgS(bx, hy2 + bh + 20, 'h₁ = h₂ = ' + wgSubThen('R', 'eq', 'Q² (같은 접합압)'), 'start');
  } else {
    g += '<rect x="' + bx + '" y="' + hy1 + '" width="' + hw + '" height="' + bh + '" class="wg-sq"/>';
    g += '<rect x="' + bx + '" y="' + hy2 + '" width="' + hw + '" height="' + bh + '" class="wg-sq"/>';
    g += wgSH(bx + hw / 2, hy1 + 15, '?') + wgSH(bx + hw / 2, hy2 + 15, '?');
  }
  return {svg: '<svg viewBox="0 0 640 310" role="img" aria-label="두 병렬 배관의 실제 지름과 길이 비례, 유량 분배 몫과 동일한 손실수두 막대">' + g + '</svg>',
    out: wgOut([
      ['Q<sub>1</sub>', 'Q1', s.Q1, wgN(s.Q1, 2), 'L/s'], ['Q<sub>2</sub>', 'Q2', s.Q2, wgN(s.Q2, 2), 'L/s'],
      [wgFracHtml('Q<sub>2</sub>', 'Q<sub>1</sub>'), 'r21', s.r21, wgN(s.r21, 3), '배'],
      ['V<sub>1</sub>', 'V1', s.V1, wgN(s.V1, 2), 'm/s'], ['V<sub>2</sub>', 'V2', s.V2, wgN(s.V2, 2), 'm/s'],
      ['h<sub>L</sub>', 'hL', s.hL, s.hL >= 1000 ? wgSci(s.hL) : wgN(s.hL, 3), 'm'],
      ['R<sub>1</sub>', 'R1', s.R1, wgSci(s.R1), 's²/m⁵'], ['R<sub>2</sub>', 'R2', s.R2, wgSci(s.R2), 's²/m⁵']])};
}

// 2) 평밀링 상향(up) vs 하향(down) 절삭 (기계공작법 ch24 24.2.1절, 평밀링 기하 관계식)
//    mode: 0 상향절삭(CCW, 바닥→위 진입), 1 하향절삭(CW, 위→바닥 진입). 공작물 이송은 왼쪽(←).
//    D 커터 지름 mm, d 절삭깊이 mm(≤ D/2), f 이당 이송 mm, u 활성 날 진행률 0(진입) ~ 1(이탈).
var WG_MILL_MODE = ['상향절삭 (up)', '하향절삭 (down)'];
function wgMillModeState(p){
  var mode = Math.round(p.mode) ? 1 : 0, R = p.D / 2, de = Math.min(Math.max(p.d, 0.1), R);
  var phic = Math.acos(Math.max(-1, Math.min(1, 1 - de / R)));
  var u = Math.min(1, Math.max(0, p.u));
  var theta = mode === 0 ? u * phic : (1 - u) * phic;
  var tcur = p.f * Math.sin(theta);
  var tcex = p.f * Math.sin(phic);   // = 2 f √((d/D)(1 − d/D))
  var tc = 2 * p.f * Math.sqrt(de / p.D);   // 평밀링 칩 두께 근사식 (d ≪ D 근사)
  var lc = Math.sqrt(de * (p.D - de));
  return {mode: mode, de: de, phic: phic, phicDeg: phic * 180 / Math.PI, theta: theta, thetaDeg: theta * 180 / Math.PI,
    tcur: tcur, tcex: tcex, tc: tc, lc: lc, fySign: mode === 0 ? 1 : -1, backlash: mode === 0 ? 0 : 1};
}
function wgMillingMode(p){
  var s = wgMillModeState(p), rev = !!p.rev, g = '', i;
  // 왼쪽: 커터 + 공작물 측면도 (공작물 이송 ←, 가공면 왼쪽 yBot, 미가공면 오른쪽 yTop)
  var Rp = 82, cx = 176, yBot = 204, cy = yBot - Rp, rFrac = s.de / (p.D / 2);
  var dPx = Math.max(12, Rp * rFrac), phVis = Math.acos(Math.max(0, 1 - dPx / Rp)), yTop = yBot - dPx;
  var xExit = cx + Rp * Math.sin(phVis);
  var wpL = 24, wpR = 342, wpB = 236;
  g += wgS(20, 20, WG_MILL_MODE[s.mode] + ' — 측면도', 'start');
  // 공작물(오른쪽 미가공 높은 면, 접촉 원호, 왼쪽 가공 낮은 면)
  var arcPts = [];
  for(i = 0; i <= 28; i++){
    var a = phVis * i / 28;
    arcPts.push([cx + Rp * Math.sin(a), cy + Rp * Math.cos(a)]);
  }
  var wpPoly = [[wpL, wpB], [wpR, wpB], [wpR, yTop]].concat(arcPts.slice().reverse(), [[wpL, yBot]]);
  g += wgPolygon(wpPoly, 'wg-beam');
  // 공개 시 초승달 칩(앞 날 원호와 현재 날 원호 사이 — 보이도록 과장)
  if(rev){
    var df = Math.max(7, Math.min(18, 6 + 15 * p.f)), cIn = [], cOut = [];
    for(i = 0; i <= 28; i++){
      var th = phVis * i / 28;
      cIn.push([cx + Rp * Math.sin(th), cy + Rp * Math.cos(th)]);
      cOut.push([cx + df + Rp * Math.sin(th), Math.max(yTop, cy + Rp * Math.cos(th))]);
    }
    g += wgPolygon(cIn.concat(cOut.reverse()), 'wg-area');
  }
  // 커터 원 + 절삭날 눈금 10개
  g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + Rp + '" class="wg-ln wg-nofill"/>' + wgDot(cx, cy, 3, 'wg-dot');
  for(i = 0; i < 10; i++){
    var ta = i * Math.PI / 5 + (s.mode === 0 ? -0.35 : 0.35) * p.u;
    g += wgLine(cx + (Rp - 9) * Math.cos(ta), cy + (Rp - 9) * Math.sin(ta), cx + Rp * Math.cos(ta), cy + Rp * Math.sin(ta), 'wg-ax');
  }
  // 커터 회전 화살표: 상향 = CCW(반시계, 아래쪽 날이 오른쪽 →), 하향 = CW(시계, 아래쪽 날이 왼쪽 ←)
  var rr = 34;
  if(s.mode === 0){
    g += '<path d="M' + (cx - rr) + ' ' + cy + ' A' + rr + ' ' + rr + ' 0 0 0 ' + (cx + rr) + ' ' + cy + '" class="wg-hi wg-thick wg-nofill"/>';
    g += wgArrow(cx + rr - 1, cy + 4, cx + rr, cy - 5, 'wg-hi wg-thick');
    g += wgSH(cx, cy - 12, 'CCW (하단 →)');
  } else {
    g += '<path d="M' + (cx + rr) + ' ' + cy + ' A' + rr + ' ' + rr + ' 0 0 1 ' + (cx - rr) + ' ' + cy + '" class="wg-hi wg-thick wg-nofill"/>';
    g += wgArrow(cx - rr + 1, cy + 4, cx - rr, cy - 5, 'wg-hi wg-thick');
    g += wgSH(cx, cy - 12, 'CW (하단 ←)');
  }
  // 공작물 이송 화살표(←)
  g += wgArrow(116, wpB - 14, 46, wpB - 14, 'wg-bl wg-thick') + wgS(82, yBot - 10, '이송 ←');
  // 활성 날 점(u = 0 진입 → u = 1 이탈)
  var thV = s.mode === 0 ? p.u * phVis : (1 - p.u) * phVis;
  var tx = cx + Rp * Math.sin(thV), ty = cy + Rp * Math.cos(thV);
  g += wgDot(tx, ty, 5.5, 'wg-dothi');
  // 진입/이탈 라벨(바닥과 미가공면 위쪽 우측 빈 자리에 고정 — 커터 원 · 힘 화살과 겹치지 않음)
  g += wgS(cx - 6, yBot + 17, s.mode === 0 ? '진입(0)' : '이탈(0)', 'end');
  var exLabX = Math.max(cx + Rp + 10, xExit + 20), exLabY = Math.max(yTop + 16, 134);
  if(exLabX > 286) exLabX = 286;
  g += wgS(wpR - 4, Math.min(wpB - 8, yTop + 17), s.mode === 0 ? '이탈(최대)' : '진입(최대)', 'end');
  // 공개 시 공작물에 걸리는 접선 분력 방향(F_v 들림/누름) — 커터 오른쪽 위 고정 영역(y = 38..104)
  var fyX = 310, fyY = 58;
  if(rev){
    if(s.mode === 0){
      g += wgArrow(fyX, fyY + 26, fyX, fyY - 4, 'wg-hi wg-thick') + wgSH(fyX, fyY - 12, '들림 (+' + wgSubThen('F', 'y', ')'));
      g += wgArrow(fyX - 18, fyY + 26, fyX + 18, fyY + 26, 'wg-ink') + wgS(fyX, fyY + 42, '이송 반대');
    } else {
      g += wgArrow(fyX, fyY - 4, fyX, fyY + 26, 'wg-bl wg-thick') + wgS(fyX, fyY - 12, '누름 (−' + wgSubThen('F', 'y', ')'));
      g += wgArrow(fyX + 18, fyY + 26, fyX - 18, fyY + 26, 'wg-hi') + wgSH(fyX, fyY + 42, '이송쪽 끌림');
    }
    // 리드스크루–너트 틈새(백래시 δ) 미니 바
    var sy = 266;
    g += '<rect x="30" y="' + sy + '" width="128" height="18" class="wg-ax wg-nofill"/>';
    // 너트 홈 + 나사산(상향: 오른쪽 면 밀착 · 왼쪽 틈, 하향: 왼쪽으로 끌려 틈새 급이동)
    g += '<rect x="74" y="' + (sy + 2) + '" width="40" height="14" class="wg-beam"/>';
    if(s.mode === 0){
      g += '<rect x="94" y="' + (sy + 4) + '" width="18" height="10" class="wg-dot"/>';
      g += wgS(168, sy + 13, '나사면 밀착 · 백래시 안전', 'start');
    } else {
      g += '<rect x="76" y="' + (sy + 4) + '" width="18" height="10" class="wg-dothi"/>';
      g += wgSH(168, sy + 13, '틈 δ 급진입, 백래시 제거 필수', 'start');
    }
    g += wgS(30, sy - 6, '이송 나사 틈새(δ)', 'start');
  } else {
    g += wgS(30, 274, '예측 후 절삭력 방향 · 나사 틈새(백래시) 공개', 'start');
  }
  g += wgS(20, 308, '칩 두께는 과장 표시, ' + wgEll('c', ' = ' + wgN(s.lc, 1) + ' mm') + ', 접촉각 ' + wgN(s.phicDeg, 1) + '°', 'start');
  // 오른쪽: 변형 전 칩 두께 t(θ) vs 날 진행 u (0 진입 → 1 이탈)
  var gx0 = 414, gx1 = 616, gy0 = 56, gy1 = 224, tTop = Math.max(s.tcex, s.tc, 0.05) * 1.18;
  function GX(u){ return gx0 + u * (gx1 - gx0); }
  function GY(t){ return gy1 - t / tTop * (gy1 - gy0); }
  g += wgS(gx0, 20, '변형 전 칩 두께 t(u)', 'start') + wgS(gx0, 38, 't = f sinθ (mm)', 'start');
  g += '<rect x="' + gx0 + '" y="' + gy0 + '" width="' + (gx1 - gx0) + '" height="' + (gy1 - gy0) + '" class="wg-ax"/>';
  g += wgS(gx0 + 4, gy1 + 16, '0 (진입)', 'start') + wgS(gx1, gy1 + 16, '1 (이탈)', 'end');
  g += wgS(gx0 - 6, gy1 + 4, '0', 'end') + wgS(gx0 - 6, GY(s.tcex) + 4, wgN(s.tcex, 2), 'end');
  if(rev){
    var cv = [];
    for(i = 0; i <= 80; i++){
      var uu = i / 80, th2 = s.mode === 0 ? uu * s.phic : (1 - uu) * s.phic;
      cv.push([GX(uu), GY(p.f * Math.sin(th2))]);
    }
    g += wgLine(gx0, GY(s.tcex), gx1, GY(s.tcex), 'wg-ax wg-dash wg-thin');
    g += wgPoly(cv, (s.mode === 0 ? 'wg-hi' : 'wg-bl') + ' wg-nofill wg-thick');
    g += wgLine(GX(p.u), gy1, GX(p.u), GY(s.tcur), 'wg-hi wg-dash wg-thin') + wgDot(GX(p.u), GY(s.tcur), 5, 'wg-dothi');
    g += wgS(gx0, gy1 + 40, s.mode === 0 ? '흑피·범용기: 유리 (안쪽→겉)' : '흑피·범용기: 불리 (겉면 충격)', 'start');
    g += wgS(gx0, gy1 + 58, s.mode === 0 ? '박판 고정: 들림 주의' : '박판/CNC: 유리 (눌러 고정)', 'start');
  } else {
    g += wgSH((gx0 + gx1) / 2, (gy0 + gy1) / 2, '?');
    g += wgS((gx0 + gx1) / 2, (gy0 + gy1) / 2 + 22, '예측 후 곡선 공개');
  }
  return {svg: '<svg viewBox="0 0 640 322" role="img" aria-label="평밀링 상향절삭과 하향절삭의 회전 방향, 초승달 칩 두께, 수직 분력, 리드스크루 백래시">' + g + '</svg>',
    out: wgOut([
      ['방식', 'mode', s.mode, s.mode === 0 ? '상향' : '하향', ''],
      ['접촉각 φ<sub>c</sub>', 'phicDeg', s.phicDeg, wgN(s.phicDeg, 1), '°'],
      ['현재 t', 'tcur', s.tcur, wgN(s.tcur, 3), 'mm'],
      ['최대 t<sub>c</sub>(정확)', 'tcex', s.tcex, wgN(s.tcex, 3), 'mm'],
      ['t<sub>c</sub>(근사)', 'tc', s.tc, wgN(s.tc, 3), 'mm'],
      ['진입 <i>l</i><sub>c</sub>', 'lc', s.lc, wgN(s.lc, 2), 'mm'],
      ['수직 힘', 'fySign', s.fySign, s.mode === 0 ? '들림 경향' : '아래 누름', ''],
      ['백래시', 'backlash', s.backlash, s.mode === 0 ? '밀착(안전)' : '끌림 위험', '']])};
}

// 3) 밀링 진입 거리 l_c (접근거리 A) 기하와 절삭시간 (기계공작법 ch24 24.2.1~24.2.2절, 평밀링 기하 관계식)
//    mode: 0 평밀링(측면도, d ≤ D/2), 1 정면밀링 중심통과(평면도, w ≤ D), 2 정면밀링 단측 편심(평면도, w ≤ D).
//    D 커터 지름 mm, cut 절삭깊이 d(평밀링) 또는 절삭폭 w(정면밀링) mm, L 공작물 길이 mm, vf 이송속도 mm/min.
var WG_APP_MODE = ['평밀링 (슬랩)', '정면밀링 (중심 통과)', '정면밀링 (단측 편심)'];
function wgMillApproachState(p){
  var mode = Math.max(0, Math.min(2, Math.round(p.mode))), R = p.D / 2;
  var eff = mode === 0 ? Math.min(p.cut, R) : Math.min(p.cut, p.D);
  var clamped = p.cut > eff + 1e-9;
  var lc, lo, lcApp = NaN, errPct = NaN, tApp = NaN;
  if(mode === 0){
    lc = Math.sqrt(Math.max(0, eff * (p.D - eff)));
    lo = 0;
    lcApp = Math.sqrt(p.D * eff);
    errPct = lc > 1e-9 ? (lcApp / lc - 1) * 100 : 0;
    tApp = (p.L + lcApp) / p.vf;
  } else if(mode === 1){
    lc = R; lo = R;
  } else {
    lc = eff < R ? Math.sqrt(Math.max(0, eff * (p.D - eff))) : R;
    lo = lc;
  }
  var totalL = p.L + lc + lo, tCut = totalL / p.vf;
  var sharePct = (lc + lo) / totalL * 100;
  return {mode: mode, R: R, eff: eff, clamped: clamped, lc: lc, lo: lo, lcApp: lcApp, errPct: errPct,
    totalL: totalL, tCut: tCut, tApp: tApp, sharePct: sharePct};
}
function wgMillingApproach(p){
  var s = wgMillApproachState(p), rev = !!p.rev, g = '', i;
  var Rp = 78, cx = 148, cy = 142, sc = Rp / s.R;
  var cutName = s.mode === 0 ? 'd' : 'w';
  g += wgS(20, 20, WG_APP_MODE[s.mode] + (s.mode === 0 ? ' — 측면도' : ' — 평면도'), 'start');
  if(s.clamped) g += wgSH(356, 20, cutName + ' 상한 ' + wgT(s.eff) + ' mm 적용', 'end');
  // 공작물 + 커터 초기 접촉 위치(직각삼각형 기하)
  if(s.mode === 0){
    var dPx = s.eff * sc, yBot = cy + Rp, yTop = yBot - dPx, lcPx = s.lc * sc;
    var xHit = cx + lcPx;
    g += '<rect x="' + xHit.toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="' + Math.max(40, 344 - xHit).toFixed(1) + '" height="' + (yBot - yTop + 10).toFixed(1) + '" class="wg-beam"/>';
    g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + Rp + '" class="wg-ln wg-nofill"/>' + wgDot(cx, cy, 3, 'wg-dot');
    g += wgLine(cx, cy - Rp - 6, cx, yBot + 8, 'wg-ax wg-dash wg-thin');
    // 직각삼각형: 중심(cx,cy) → (cx,yTop) → 접촉점(xHit,yTop)
    g += wgLine(cx, cy, xHit, yTop, 'wg-ink') + wgLine(cx, cy, cx, yTop, 'wg-bl wg-thick');
    g += wgLine(cx, yTop, xHit, yTop, rev ? 'wg-hi wg-thick' : 'wg-ax wg-dash');
    g += wgDot(xHit, yTop, 4.5, 'wg-dothi');
    g += wgS(cx - 8, (cy + yTop) / 2 + 4, 'R−d', 'end');
    g += wgS((cx + xHit) / 2 + 6, (cy + yTop) / 2 - 8, 'R', 'start');
    if(rev){
      var appPx = s.lcApp * sc;
      g += wgLine(cx, yBot + 16, cx + lcPx, yBot + 16, 'wg-hi wg-thick');
      g += wgLine(cx, yBot + 28, Math.min(352, cx + appPx), yBot + 28, 'wg-bl wg-dash wg-thick');
      g += wgSH(cx - 6, yBot + 20, wgEll('c'), 'end') + wgS(cx - 6, yBot + 32, '근사', 'end');
      g += wgLine(cx + Rp, yBot + 10, cx + Rp, yBot + 34, 'wg-ax wg-thin');
      g += wgMathLine(cx + Rp + 4, yBot + 44, ['R = ', ['D', '2']], 'wg-sub wg-s', 'middle');
    } else {
      g += wgLine(cx, yBot + 20, cx + lcPx, yBot + 20, 'wg-ax wg-dash');
      g += wgSH(cx, yBot + 42, wgEll('c', ' = ?'), 'start');
    }
  } else if(s.mode === 1){
    // 정면밀링 중심 통과(평면도): 커터 중심선 = 공작물 중심선, 첫 접촉은 앞 끝 (cx + Rp, cy)
    var wPx = Math.max(10, s.eff * sc), xStart = cx + Rp;
    g += '<rect x="' + xStart.toFixed(1) + '" y="' + (cy - wPx / 2).toFixed(1) + '" width="' + (344 - xStart).toFixed(1) + '" height="' + wPx.toFixed(1) + '" class="wg-beam"/>';
    g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + Rp + '" class="wg-ln wg-nofill"/>' + wgDot(cx, cy, 3, 'wg-dot');
    g += wgLine(cx - Rp - 8, cy, 348, cy, 'wg-ax wg-dash wg-thin');
    g += wgLine(cx, cy, xStart, cy, rev ? 'wg-hi wg-thick' : 'wg-ax wg-dash') + wgDot(xStart, cy, 4.5, 'wg-dothi');
    g += rev ? wgMathLine(cx + Rp / 2, cy - 14, [wgEll('c', ' = '), ['D', '2']], 'wg-hit wg-s', 'middle') : wgSH(cx + Rp / 2, cy - 12, wgEll('c', ' = ?'));
    g += wgS(285, cy + wPx / 2 + 16, '폭 w=' + wgT(s.eff) + ' mm');
  } else {
    // 정면밀링 단측 편심(평면도): 커터 아래끝 y = cy + Rp 에 공작물 아래끝을 맞추어 폭 w 겹침
    var wPx2 = Math.max(10, s.eff * sc), yEdge = cy + Rp, yIn = yEdge - wPx2;
    var lcPx2 = s.lc * sc, xHit2 = cx + lcPx2, yHit2 = s.eff < s.R ? yIn : cy;
    g += '<rect x="' + xHit2.toFixed(1) + '" y="' + yIn.toFixed(1) + '" width="' + Math.max(40, 344 - xHit2).toFixed(1) + '" height="' + wPx2.toFixed(1) + '" class="wg-beam"/>';
    g += '<circle cx="' + cx + '" cy="' + cy + '" r="' + Rp + '" class="wg-ln wg-nofill"/>' + wgDot(cx, cy, 3, 'wg-dot');
    g += wgLine(cx, cy, xHit2, yHit2, 'wg-ink');
    if(s.eff < s.R){
      g += wgLine(cx, cy, cx, yHit2, 'wg-bl wg-thick') + wgS(cx - 8, (cy + yHit2) / 2 + 4, 'R−w', 'end');
    }
    g += wgLine(cx, yHit2, xHit2, yHit2, rev ? 'wg-hi wg-thick' : 'wg-ax wg-dash') + wgDot(xHit2, yHit2, 4.5, 'wg-dothi');
    g += rev ? wgSH(cx, yEdge + 20, wgEll('c', ' = ' + wgN(s.lc, 1) + ' mm'), 'start') : wgSH(cx, yEdge + 20, wgEll('c', ' = ?'), 'start');
    g += wgS(344, yEdge + 20, 'w=' + wgT(s.eff) + ' mm', 'end');
  }
  g += wgS(20, 296, 'D = ' + wgT(p.D) + ' mm (R = ' + wgT(s.R) + ' mm), ' + wgEll('', ' = ' + wgN(p.L, 0) + ' mm') + ', V' + '<tspan dy="4" font-size="72%">f</tspan><tspan dy="-4"> = ' + wgN(p.vf, 0) + ' mm/min</tspan>', 'start');
  // 오른쪽: l_c / R 무차원 곡선 vs cut / D (평밀링: 0~0.5, √(Dd)/R 점선 비교)
  var gx0 = 414, gx1 = 616, gy0 = 56, gy1 = 236, xMax = s.mode === 0 ? 0.5 : 1.0, yMax = s.mode === 0 ? 1.5 : 1.25;
  function GX(r){ return gx0 + r / xMax * (gx1 - gx0); }
  function GY(v){ return gy1 - v / yMax * (gy1 - gy0); }
  g += wgMathLine(gx0, 28, [[wgEll('c'), 'R'], ' 비율 곡선'], 'wg-sub wg-s', 'start') + wgMathLine(gx1, 28, ['가로 = ', [cutName, 'D']], 'wg-sub wg-s', 'end');
  g += '<rect x="' + gx0 + '" y="' + gy0 + '" width="' + (gx1 - gx0) + '" height="' + (gy1 - gy0) + '" class="wg-ax"/>';
  g += wgLine(gx0, GY(1), gx1, GY(1), 'wg-ax wg-dash wg-thin') + wgS(gx0 - 6, GY(1) + 4, '1.0', 'end') + wgS(gx0 - 6, gy1 + 4, '0', 'end');
  if(s.mode === 0) g += wgS(gx0 - 6, GY(1.4142) + 4, '1.41', 'end');
  g += wgS(gx0 + 3, gy1 + 16, '0', 'start') + wgS(GX(xMax / 2), gy1 + 16, wgT(xMax / 2)) + wgS(gx1, gy1 + 16, wgT(xMax), 'end');
  if(rev){
    var ex = [], ap = [];
    for(i = 0; i <= 80; i++){
      var r = xMax * i / 80;
      var vr = s.mode === 1 ? 1 : (r < 0.5 ? 2 * Math.sqrt(r * (1 - r)) : 1);
      ex.push([GX(r), GY(vr)]);
      if(s.mode === 0) ap.push([GX(r), GY(2 * Math.sqrt(r))]);
    }
    if(s.mode === 0) g += wgPoly(ap, 'wg-bl wg-dash wg-nofill wg-thick') + wgS(gx1, gy0 - 8, '점선: 근사 √(Dd)', 'end');
    g += wgPoly(ex, 'wg-hi wg-nofill wg-thick');
    var curR = s.eff / p.D;
    g += wgLine(GX(curR), gy1, GX(curR), GY(s.lc / s.R), 'wg-hi wg-dash wg-thin') + wgDot(GX(curR), GY(s.lc / s.R), 5, 'wg-dothi');
    if(s.mode === 0) g += wgS(gx0, gy1 + 38, '근사 오차: +' + wgN(s.errPct, 1) + '%', 'start');
    else g += wgS(gx0, gy1 + 38, '완전 통과 = ' + wgEll('', ' + 2') + wgEll('c'), 'start');
    g += wgS(gx0, gy1 + 56, '비절삭 비중 ' + wgN(s.sharePct, 1) + '%, t = ' + wgN(s.tCut, 3) + ' min', 'start');
  } else {
    g += wgSH((gx0 + gx1) / 2, (gy0 + gy1) / 2, '?');
    g += wgS((gx0 + gx1) / 2, (gy0 + gy1) / 2 + 22, '예측 후 곡선 공개');
  }
  return {svg: '<svg viewBox="0 0 640 310" role="img" aria-label="밀링 커터의 진입 거리 직각삼각형 기하와 반지름 대비 비율 곡선">' + g + '</svg>',
    out: wgOut([
      ['정확 <i>l</i><sub>c</sub>', 'lc', s.lc, wgN(s.lc, 2), 'mm'],
      ['과주 <i>l</i><sub>o</sub>', 'lo', s.lo, wgN(s.lo, 2), 'mm'],
      ['반지름 ' + wgFracHtml('D', '2'), 'R', s.R, wgN(s.R, 1), 'mm'],
      ['총 이동거리', 'totalL', s.totalL, wgN(s.totalL, 2), 'mm'],
      ['절삭시간 t', 'tCut', s.tCut, wgN(s.tCut, 4), 'min'],
      ['진입·과주 비중', 'sharePct', s.sharePct, wgN(s.sharePct, 1), '%']].concat(
      s.mode === 0 ? [['근사 √(Dd)', 'lcApp', s.lcApp, wgN(s.lcApp, 2), 'mm'], ['근사 오차', 'errPct', s.errPct, '+' + wgN(s.errPct, 1), '%']] : []))};
}

function wgStep(span){ return Math.pow(10, Math.floor(Math.log10(span / 100))); }
function wgFixed(items){
  return items.filter(Boolean).map(function(s){
    return '<span class="wg-eq-chip">' + s + '</span>';
  }).join(' ');
}
var WIDGET_KINDS = {
  'mohr-circle': {draw: wgMohr, play: 'theta', ctl: [
    {k: 'sx', label: 'σ<sub>x</sub>', type: 'number', unit: 'MPa'}, {k: 'sy', label: 'σ<sub>y</sub>', type: 'number', unit: 'MPa'},
    {k: 'txy', label: 'τ<sub>xy</sub>', type: 'number', unit: 'MPa'}, {k: 'theta', label: 'θ', type: 'range', min: 0, max: 180, step: 1, unit: '°'}]},
  'beam-point-load': {draw: wgBeam, play: 'a', ctl: [
    {k: 'a', label: 'a', type: 'range', min: 0, max: function(p){ return p.L + p.c; }, step: function(p){ return wgStep(p.L + p.c); }, unit: 'm'}],
    fixed: function(p){ return wgFixed(['L = ' + p.L + ' m', p.c > 0 ? '내민 길이 ' + p.c + ' m' : '', 'P = ' + p.P + ' kN', p.deflection ? 'EI = ' + String(p.EI).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' kN·m²' : '']); }},
  'rlc-step': {draw: wgRlc, play: 'R', ctl: [
    {k: 'R', label: 'R', type: 'range', min: 0, max: function(p){ return p.Rmax; }, step: function(p){ return wgStep(p.Rmax); }, unit: 'Ω'}],
    fixed: function(p){ return wgFixed(['L = ' + p.L + ' mH', 'C = ' + p.C + ' µF']); }},
  'rlc-freq': {draw: wgRlcFreq, play: 'w', ctl: [
    {k: 'w', label: wgFracHtml('ω', 'ω<sub>n</sub>'), type: 'range', min: function(p){ return p.wmax / 100; }, max: function(p){ return p.wmax; }, step: function(p){ return wgFreqStep(p.wmax); }, unit: ''}],
    fixed: function(p){ return wgFixed(['R = ' + p.R + ' Ω', 'L = ' + p.L + ' mH', 'C = ' + p.C + ' µF']); }},
  'thermal-bar': {draw: wgThermal, play: 'dT', ctl: [
    {k: 'dT', label: 'ΔT', type: 'range', min: 0, max: function(p){ return p.dTmax; }, step: function(p){ return wgStep(p.dTmax); }, unit: '°C'}],
    fixed: function(p){ return wgFixed(['α = ' + p.alpha + '×10⁻⁶ /°C', 'L = ' + p.L + ' mm', 'E = ' + p.E + ' GPa']); }},
  'brayton-pr': {draw: wgBrayton, play: 'r', ctl: [
    {k: 'r', label: 'r<sub>p</sub>', type: 'range', min: 1, max: function(p){ return p.rmax; }, step: function(p){ return wgStep(p.rmax - 1); }, unit: ''}],
    fixed: function(p){ return wgFixed(['k = ' + p.k, 'T₁ = ' + p.T1 + ' K', 'T₃ = ' + p.T3 + ' K']); }},
  'otto-ratio': {draw: wgOtto, play: 'r', ctl: [
    {k: 'r', label: 'r', type: 'range', min: 1, max: function(p){ return p.rmax; }, step: function(p){ return wgStep(p.rmax - 1); }, unit: ''}],
    fixed: function(p){ return wgFixed(['k = ' + p.k, 'T₁ = ' + p.T1 + ' K']); }},
  'moody-friction': {draw: wgMoody, play: 'lre', ctl: [
    {k: 'eD', label: wgFracHtml('ε', 'D'), type: 'number', min: 0, max: 0.05, unit: ''},   // 끝값 = widgets.WIDGET_SPECS 의 eD 범위
    {k: 'lre', label: 'log Re', type: 'range', min: 2.5, max: 8, step: 0.01, unit: ''}],
    fixed: function(){ return wgFixed(['층류 f = ' + wgFracHtml('64', 'Re'), '전이 2300~4000', '난류 Colebrook, Haaland', '아래 축 고리를 끌어도 됩니다']); },
    predict: {q: '이 Re 에서 상대조도 ' + wgFracHtml('ε', 'D') + ' 를 키우면 마찰계수 f 는?', opts: ['그대로(조도 무관)', '커진다', '전이(식 없음)'], reset: true,
      ans: function(p){ var LAM = Math.log10(2300), TUR = Math.log10(4000); return p.lre <= LAM ? 0 : (p.lre >= TUR ? 1 : 2); },
      why: function(p){
        var eD = Math.min(0.05, Math.max(0, isFinite(p.eD) ? p.eD : 0));
        var Re = Math.pow(10, p.lre), LAM = Math.log10(2300), TUR = Math.log10(4000);
        if(p.lre <= LAM) return '층류(Re = ' + wgN(Re, 0) + ' ≤ 2300)에서는 벽 거칠기가 점성 흐름에 묻혀 f = ' + wgFracHtml('64', 'Re') + ' = ' + wgN(64 / Re, 4) + ' 로 상대조도와 무관합니다.';
        if(p.lre < TUR) return '전이 구간(2300 < Re = ' + wgN(Re, 0) + ' < 4000)은 층류와 난류가 번갈아 나타나 교재가 단일 f 식을 주지 않습니다.';
        var fs = wgColebrook(0, Re), fc = wgColebrook(eD, Re), fr = eD > 0 ? Math.pow(-2 * Math.log10(eD / 3.7), -2) : NaN;
        return '난류(Re = ' + wgN(Re, 0) + ' ≥ 4000)에서는 거칠기가 점성저층 밖으로 돌출해 ' + wgFracHtml('ε', 'D') + ' 가 클수록 f 가 커집니다(매끈한 관 ' + wgN(fs, 4) + (eD > 0 ? ', 지금 ' + wgN(fc, 4) + ', 완전 거친 극한 ' + wgN(fr, 4) : ', ' + wgFracHtml('ε', 'D') + ' = 0.002 → ' + wgN(wgColebrook(0.002, Re), 4)) + ').';
      }}},
  'fourier-partial': {draw: wgFourier, play: 'N', ctl: [
    {k: 'N', label: 'N', type: 'range', min: function(p){ return Math.min(5, p.N); }, max: function(p){ return p.Nmax; }, step: 1, unit: ''}],   // 깁스가 목적이라 5 부터(사용자 12-03 「약 5~30」) · 시작값 N 이 5 보다 작으면 그 값까지 열어 둔다
    fixed: function(){ return 'f(x) = 1 + x (−1 < x < 1), 주기 2'; }},
  'existence-cone': {draw: wgCone, play: 'K', ctl: [
    {k: 'K', label: 'K', type: 'range', min: 0.1, max: function(p){ return p.Kmax; }, step: function(p){ return wgStep(p.Kmax); }, unit: ''}],
    fixed: function(p){ return wgFixed(['a = ' + p.a, 'b = ' + p.b]); }},
  'quad-axes': {draw: wgQuad, play: 'phi', ctl: [
    {k: 'phi', label: 'φ', type: 'range', min: 0, max: 180, step: 1, unit: '°'}],
    fixed: function(p){ return wgFixed(['A = [[' + p.a11 + ', ' + p.a12 + '], [' + p.a12 + ', ' + p.a22 + ']]', 'Q = ' + p.q]); }},
  'complex-map': {draw: wgComplexMap, play: 'x', ctl: [
    {k: 'f', label: 'f(z)', type: 'select', options: WG_CM_OPTS},
    {k: 'x', label: 'x', type: 'range', min: -3, max: 3, step: 0.05, unit: ''}, {k: 'y', label: 'y', type: 'range', min: -3, max: 3, step: 0.05, unit: ''},
    {k: 'grid', label: '격자선', type: 'check'}, {k: 'arcs', label: '제1사분면 4분원', type: 'check'}],
    fixed: function(){ return 'z 평면의 점(고리)을 끌어 보세요'; }},
  'exergy-heat': {draw: wgExHeat, play: 'Tu', ctl: [
    {k: 'Ts', label: 'T<sub>s</sub>', type: 'range', min: 400, max: 1800, step: 10, unit: 'K'}, {k: 'Tu', label: 'T<sub>u</sub>', type: 'range', min: 300, max: 600, step: 1, unit: 'K'},
    {k: 'eta', label: 'η', type: 'range', min: 0.5, max: 1, step: 0.01, unit: ''}],
    fixed: function(p){ return 'T₀ = ' + p.T0 + ' K (환경)'; }},
  'vdw-isotherm': {draw: wgVdw, play: 'Tr', ctl: [
    {k: 'Tr', label: 'T<sub>R</sub>', type: 'range', min: 0.8, max: 1.5, step: 0.01, unit: ''},
    {k: 'ideal', label: '이상기체 등온선', type: 'check'}, {k: 'crit', label: '임계등온선', type: 'check'}],
    fixed: function(){ return wgFixed(['T<sub>R</sub> = ' + wgFracHtml('T', 'T<sub>c</sub>'), 'v<sub>R</sub> = ' + wgFracHtml('v', 'v<sub>c</sub>'), 'p<sub>R</sub> = ' + wgFracHtml('p', 'p<sub>c</sub>')]); }},
  'psychro-chart': {draw: wgPsychro, play: 'T', ctl: [
    {k: 'T', label: 'T', type: 'range', min: 0, max: 45, step: 0.5, unit: '°C'}, {k: 'phi', label: 'φ', type: 'range', min: 5, max: 100, step: 1, unit: '%'},
    {k: 'proc', label: '공정', type: 'select', options: WG_PSY_PROC}],
    fixed: function(p){ return wgFixed(['1 bar', '가열 +' + p.dT + ' °C', '냉각 코일 출구 ' + p.Tc + ' °C', '외기 ' + p.To + ' °C, ' + p.phio + ' %']); }},
  'rc-response': {draw: wgRcResp, play: 'R', ctl: [
    {k: 'R', label: 'R', type: 'range', min: function(p){ return p.Rmax / 100; }, max: function(p){ return p.Rmax; }, step: function(p){ return wgStep(p.Rmax); }, unit: 'kΩ'},
    {k: 'C', label: 'C', type: 'range', min: function(p){ return p.Cmax / 100; }, max: function(p){ return p.Cmax; }, step: function(p){ return wgStep(p.Cmax); }, unit: 'µF'},
    {k: 'V0', label: 'V<sub>0</sub>', type: 'range', min: 0, max: 10, step: 0.1, unit: 'V'}, {k: 'Vinf', label: 'V<sub>∞</sub>', type: 'range', min: 0, max: 10, step: 0.1, unit: 'V'}],
    fixed: function(p){ return '가로축 0 ~ ' + p.tmax + ' s 고정'; }},
  'bjt-switch': {draw: wgBjt, play: 'vin', ctl: [
    {k: 'vin', label: 'v<sub>in</sub>', type: 'range', min: 0, max: function(p){ return p.vmax; }, step: 0.05, unit: 'V'},
    {k: 'Rb', label: 'R<sub>B</sub>', type: 'number', min: 0.1, max: 1000, unit: 'kΩ'}],
    fixed: function(p){ return wgFixed(['V<sub>CC</sub> = ' + p.Vcc + ' V', 'R<sub>C</sub> = ' + p.Rc + ' kΩ', 'β = ' + p.beta, 'V<sub>γ</sub> = ' + p.Vg + ' V', 'V<sub>CE(sat)</sub> = ' + p.Vsat + ' V']); }},
  'pwm-rc': {draw: wgPwm, play: 'ratio', ctl: [
    {k: 'D', label: 'D', type: 'range', min: 0, max: 1, step: 0.01, unit: ''},
    {k: 'ratio', label: wgFracHtml('τ', 'T'), type: 'range', min: 0.1, max: function(p){ return p.ratiomax; }, step: 0.1, unit: ''}],
    fixed: function(p){ return wgFixed(['V<sub>OH</sub> = ' + p.Voh + ' V', '그린 주기 ' + p.n + '개']); }},
  'lpf-response': {draw: wgLpf, play: 'lr', ctl: [
    {k: 'lr', label: 'log r', type: 'range', min: -1, max: 1, step: 0.01, unit: ''}],
    fixed: function(p){ return wgFixed(['r = ' + wgFracHtml('ω', 'ω<sub>0</sub>'), 'ω<sub>0</sub> = ' + p.w0 + ' rad/s', '입력 진폭 ' + p.A + ' V']); }},
  'msd-freq': {draw: wgMsdFreq, play: 'w', ctl: [
    {k: 'w', label: wgFracHtml('ω', 'ω<sub>n</sub>'), type: 'range', min: function(p){ return p.wmax / 100; }, max: function(p){ return p.wmax; }, step: function(p){ return wgFreqStep(p.wmax); }, unit: ''},
    {k: 'c', label: 'c', type: 'range', min: function(p){ return p.cmax / 100; }, max: function(p){ return p.cmax; }, step: function(p){ return wgStep(p.cmax); }, unit: 'N·s/m'}],
    fixed: function(p){ return wgFixed(['M = ' + p.M + ' kg', 'k = ' + p.k + ' N/m']); }},
  'rotating-paraboloid': {draw: wgRotating, play: 'w', ctl: [
    {k: 'w', label: 'ω', type: 'range', min: 0, max: function(p){ return p.wmax; }, step: function(p){ return wgStep(p.wmax); }, unit: 'rad/s'}],
    fixed: function(p){ return wgFixed(['R = ' + p.R + ' m', 'h<sub>0</sub> = ' + p.h0 + ' m', 'H = ' + p.H + ' m']); }},
  'accel-tank': {draw: wgAccelTank, play: 'ax', ctl: [
    {k: 'ax', label: 'a<sub>x</sub>', type: 'range', min: function(p){ return -p.axmax; }, max: function(p){ return p.axmax; }, step: function(p){ return wgStep(2 * p.axmax); }, unit: 'm/s²'},
    {k: 'az', label: 'a<sub>z</sub>', type: 'range', min: -9, max: function(p){ return p.azmax; }, step: function(p){ return wgStep(p.azmax + 9); }, unit: 'm/s²'}],
    fixed: function(p){ return wgFixed(['b = ' + p.b + ' m', 'h = ' + p.h + ' m', 'H = ' + p.H + ' m']); }},
  'stress-sweep': {draw: wgStressSweep, play: 'theta', ctl: [
    {k: 'sx', label: 'σ<sub>x</sub>', type: 'number', unit: 'MPa'}, {k: 'sy', label: 'σ<sub>y</sub>', type: 'number', unit: 'MPa'},
    {k: 'txy', label: 'τ<sub>xy</sub>', type: 'number', unit: 'MPa'}, {k: 'theta', label: 'θ', type: 'range', min: 0, max: 180, step: 1, unit: '°'}]},
  'column-modes': {draw: wgColumnModes, play: 'p', ctl: [
    {k: 'p', label: wgFracHtml('P', 'P<sub>cr</sub>'), type: 'range', min: 0, max: function(p){ return p.pmax; }, step: function(p){ return wgStep(p.pmax); }, unit: ''}],
    fixed: function(p){ return wgFixed(['EI = ' + p.EI + ' kN·m²', 'L = ' + p.L + ' m', '양 끝 핀지지']); }},
  'dot-angle': {draw: wgDotAngle, play: 'x', ctl: [
    {k: 'x', label: 'a<sub>x</sub>', type: 'range', min: -4, max: 4, step: 0.05, unit: ''}, {k: 'y', label: 'a<sub>y</sub>', type: 'range', min: -4, max: 4, step: 0.05, unit: ''}],
    fixed: function(p){ return wgFixed(['b = 〈' + p.bx + ', ' + p.by + '〉 고정', 'a 의 끝점(고리)을 끌어도 됩니다']); }},
  'det-area': {draw: wgDetArea, play: 'a', ctl: [
    {k: 'a', label: 'a', type: 'range', min: -5, max: 5, step: 0.05, unit: ''}, {k: 'b', label: 'b', type: 'range', min: -5, max: 5, step: 0.05, unit: ''},
    {k: 'c', label: 'c', type: 'range', min: -5, max: 5, step: 0.05, unit: ''}, {k: 'd', label: 'd', type: 'range', min: -5, max: 5, step: 0.05, unit: ''}],
    fixed: function(){ return wgFixed(['A = [[a, b], [c, d]]', '열벡터 〈a, c〉, 〈b, d〉', '두 화살표 끝(고리)을 끌어도 됩니다']); }},
  'eigen-dir': {draw: wgEigenDir, play: 'phi', ctl: [
    {k: 'a', label: 'a', type: 'number', min: -5, max: 5}, {k: 'b', label: 'b', type: 'number', min: -5, max: 5},
    {k: 'c', label: 'c', type: 'number', min: -5, max: 5}, {k: 'd', label: 'd', type: 'number', min: -5, max: 5},
    {k: 'phi', label: 'φ', type: 'range', min: 0, max: 360, step: 1, unit: '°'}],
    fixed: function(){ return wgFixed(['A = [[a, b], [c, d]]', 'x = 〈cos φ, sin φ〉']); }},
  'lsq-line': {draw: wgLsqLine, play: 'a', ctl: [
    {k: 'a', label: '기울기 a', type: 'range', min: -1, max: 3, step: 0.01, unit: ''}, {k: 'b', label: '절편 b', type: 'range', min: -2, max: 4, step: 0.01, unit: ''},
    {k: 'best', label: '최소제곱 직선', type: 'check'}],
    fixed: function(){ return '점 (0, 1), (1, 2), (2, 2), (3, 4)'; }},
  'dir-deriv': {draw: wgDirDeriv, play: 'th', ctl: [
    {k: 'th', label: 'θ', type: 'range', min: 0, max: 360, step: 1, unit: '°'}],
    fixed: function(p){ return wgFixed(['f = x²y + y', '점 (' + p.x0 + ', ' + p.y0 + ')', 'u = 〈cos θ, sin θ〉']); }},
  'field-div-curl': {draw: wgFieldDivCurl, play: 'tau', ctl: [
    {k: 'f', label: 'F', type: 'select', options: WG_FIELD_TITLE},
    {k: 'x', label: 'x', type: 'range', min: -2, max: 2, step: 0.05, unit: ''}, {k: 'y', label: 'y', type: 'range', min: -2, max: 2, step: 0.05, unit: ''},
    {k: 'tau', label: 'τ', type: 'range', min: 0, max: 1, step: 0.01, unit: ''}],
    fixed: function(){ return wgFixed(['상자·바람개비 중심은 (x, y)']); }},
  'forced-resonance': {draw: wgResonance, play: 'r', ctl: [
    {k: 'r', label: wgFracHtml('ω', 'π'), type: 'range', min: 0, max: 9, step: 0.001, unit: ''}],
    fixed: function(){ return 'x″ + ω²x = f(t), f 는 주기 2 의 사각파(진폭 1)'; }},
  'geom-partial': {draw: wgGeomPartial, play: 'N', ctl: [
    {k: 'x', label: 'Re z', type: 'range', min: -1.6, max: 1.6, step: 0.05, unit: ''}, {k: 'y', label: 'Im z', type: 'range', min: -1.6, max: 1.6, step: 0.05, unit: ''},
    {k: 'N', label: 'N', type: 'range', min: 1, max: 30, step: 1, unit: ''}],
    fixed: function(){ return wgFixed(['S<sub>N</sub> = 1 + z + … + z<sup>N−1</sup>', 'z 의 고리를 끌어도 됩니다']); }},
  'taylor-radius': {draw: wgTaylorRadius, play: 'N', ctl: [
    {k: 'z0', label: 'z<sub>0</sub>', type: 'range', min: 0, max: 2, step: 0.01, unit: ''},
    {k: 'N', label: 'N', type: 'range', min: 0, max: 40, step: 1, unit: ''}],
    fixed: function(){ return wgFixed(['f(x) = ' + wgFracHtml('1', '1 + x²'), 'z₀ 를 중심으로 N 차 테일러']); }},
  'friction-hill': {draw: wgFrictionHill, play: 'h', ctl: [
    {k: 'h', label: 'h', type: 'range', min: function(p){ return WG_FH_HMIN * p.h0; }, max: function(p){ return p.h0; }, step: 0.1, unit: 'mm'},
    {k: 'mu', label: '마찰계수 μ', type: 'range', min: 0, max: 0.3, step: 0.005, unit: ''}],
    fixed: function(p){ return wgFixed(['σ<sub>f</sub> = ' + p.sf + ' MPa', '처음 r<sub>0</sub> = ' + wgT(p.r0) + ' mm, h<sub>0</sub> = ' + p.h0 + ' mm', '부피 일정']); }},
  'vector-sum': {draw: wgVecSum, play: 'theta', ctl: [
    {k: 'F1', label: 'F<sub>1</sub>', type: 'number', min: 1, max: 1000, unit: 'N'}, {k: 'F2', label: 'F<sub>2</sub>', type: 'number', min: 1, max: 1000, unit: 'N'},
    {k: 'theta', label: 'θ', type: 'range', min: 0, max: 180, step: 1, unit: '°'}],
    fixed: function(){ return wgFixed(['θ = 두 힘 사이의 각', 'α = F₁ 과 R 의 사이각']); }},
  'inertia-rotate': {draw: wgInertiaRotate, play: 'theta', ctl: [
    {k: 'Ix', label: 'I<sub>x</sub>', type: 'number', min: 0.01, max: 10000}, {k: 'Iy', label: 'I<sub>y</sub>', type: 'number', min: 0.01, max: 10000},
    {k: 'Ixy', label: 'I<sub>xy</sub>', type: 'number', min: -10000, max: 10000},
    {k: 'theta', label: 'θ', type: 'range', min: 0, max: 180, step: 0.5, unit: '°'}],
    fixed: function(){ return wgFixed(['I 의 단위 10⁶ mm⁴', 'θ 는 x 축에서 반시계']); }},
  'beam-load-types': {draw: wgBeamLoadTypes, play: 'a', ctl: [
    {k: 'type', label: '하중', type: 'select', options: WG_BLT_NAMES},
    {k: 'a', label: 'a', type: 'range', min: function(p){ return 0.1 * p.L; }, max: function(p){ return 0.9 * p.L; }, step: function(p){ return wgStep(p.L); }, unit: 'm'}],
    fixed: function(p){ return wgFixed(['단순지지 L = ' + p.L + ' m', 'P = ' + p.P + ' kN', 'w = ' + p.w + ' kN/m', 'M₀ = ' + p.M0 + ' kN·m', '점선 고리를 끌어도 됩니다']); }},
  'at-bars': {draw: wgAtBars, play: 'a2', ctl: [
    {k: 'a1', label: 'a<sub>1</sub>', type: 'range', min: -10, max: 10, step: 0.5, unit: 'm/s²'}, {k: 'a2', label: 'a<sub>2</sub>', type: 'range', min: -10, max: 10, step: 0.5, unit: 'm/s²'},
    {k: 'a3', label: 'a<sub>3</sub>', type: 'range', min: -10, max: 10, step: 0.5, unit: 'm/s²'}, {k: 'a4', label: 'a<sub>4</sub>', type: 'range', min: -10, max: 10, step: 0.5, unit: 'm/s²'}],
    fixed: function(p){ return wgFixed(['T = ' + p.T + ' s 를 네 구간으로', 'v₀ = ' + p.v0 + ' m/s', '구간 안에서 a 는 일정', '막대 머리를 끌어도 됩니다']); }},
  'nt-accel': {draw: wgNtAccel, play: 'at', ctl: [
    {k: 'v', label: 'v', type: 'range', min: 0, max: 30, step: 0.5, unit: 'm/s'}, {k: 'at', label: wgFracHtml('dv', 'dt'), type: 'range', min: -10, max: 10, step: 0.1, unit: 'm/s²'},
    {k: 'rho', label: 'ρ', type: 'range', min: 2, max: 100, step: 1, unit: 'm'}],
    fixed: function(){ return wgFixed(['a<sub>t</sub> = ' + wgFracHtml('dv', 'dt') + ' (부호 있음)', 'a<sub>n</sub> = ' + wgFracHtml('v²', 'ρ') + ' (곡률 중심 쪽, 음수 불가)']); }},
  'polar-terms': {draw: wgPolarTerms, play: 'wd', ctl: [
    {k: 'r', label: 'r', type: 'range', min: 0.2, max: 3, step: 0.05, unit: 'm'}, {k: 'rd', label: WG_PD.rd, type: 'range', min: -3, max: 3, step: 0.1, unit: 'm/s'},
    {k: 'rdd', label: WG_PD.rdd, type: 'range', min: -5, max: 5, step: 0.1, unit: 'm/s²'},
    {k: 'wd', label: WG_PD.wd, type: 'range', min: -5, max: 5, step: 0.1, unit: 'rad/s'}, {k: 'wdd', label: WG_PD.wdd, type: 'range', min: -5, max: 5, step: 0.1, unit: 'rad/s²'}],
    fixed: function(){ return wgFixed(['a<sub>r</sub> = ' + WG_PD.rdd + ' − r' + WG_PD.wd + '²', 'a<sub>θ</sub> = r' + WG_PD.wdd + ' + 2' + WG_PD.rd + WG_PD.wd]); }},
  'brake-cart': {draw: wgBrakeCart, play: 'a', ctl: [
    {k: 'a', label: '감속도 a', type: 'range', min: 0, max: function(p){ return p.amax; }, step: 0.1, unit: 'm/s²'}],
    fixed: function(p){ return wgFixed(['m = ' + p.m + ' kg', 'G 에서 A 까지 ' + p.dA + ' m', 'B 까지 ' + p.dB + ' m', 'G 높이 h = ' + p.h + ' m', '병진이라 ΣM<sub>G</sub> = 0']); }},
  'euler-steps': {draw: wgEulerSteps, play: 'h', ctl: [
    {k: 'h', label: 'h', type: 'range', min: 0.05, max: 1, step: 0.05, unit: ''}],
    fixed: function(p){ return wgFixed(['y\' = x + y', 'y(0) = 1', 'x = 0 부터 ' + p.xend + ' 까지']); }},
  'const-roots': {draw: wgConstRoots, play: 'a', ctl: [
    {k: 'a', label: 'a', type: 'range', min: -5, max: 5, step: 0.1, unit: ''}, {k: 'b', label: 'b', type: 'range', min: -5, max: 10, step: 0.1, unit: ''}],
    fixed: function(){ return wgFixed(['y\'\' + a y\' + b y = 0', 'y(0) = 1, y\'(0) = 0']); }},
  'pq-plane': {draw: wgPqPlane, play: 'p', ctl: [
    {k: 'p', label: 'p', type: 'range', min: -5, max: 5, step: 0.1, unit: ''}, {k: 'q', label: 'q', type: 'range', min: -4, max: 8, step: 0.1, unit: ''}],
    fixed: function(){ return wgFixed(['A = [[0, 1], [−q, p]]', '점 (p, q) 를 끌어도 됩니다']); }},
  'convolution-slide': {draw: wgConvSlide, play: 't', ctl: [
    {k: 'pair', label: '짝', type: 'select', options: WG_CONV_NAMES},
    {k: 't', label: 't', type: 'range', min: 0, max: 10, step: 0.1, unit: ''}],
    fixed: function(){ return wgFixed(['τ 는 0 부터 t 까지', 'g 를 뒤집어 t 만큼 밀어 f 와 곱한 넓이']); }},
  'phase-heating': {draw: wgPhaseHeating, play: 'q', ctl: [
    {k: 'ip', label: '압력 P', type: 'select', options: WG_PH_P.map(function(P){ return P + ' kPa'; })},
    {k: 'q', label: '가열량 q', type: 'range', min: 0, max: 3000, step: 1, unit: 'kJ/kg'}],
    fixed: function(){ return wgFixed(['20 °C 포화액(h = 83.9 kJ/kg)에서 같은 압력으로 가열', '증기표 A-4, A-5, A-6 의 마디 사이는 직선']); }},
  'rankine-ts': {draw: wgRankineTs, play: 'T1', ctl: [
    {k: 'ib', label: '보일러 압력', type: 'select', options: WG_RK_PB.map(function(P){ return (P / 1000) + ' MPa'; })},
    {k: 'ic', label: '응축기 압력', type: 'select', options: WG_RK_PC.map(function(P){ return P + ' kPa'; })},
    {k: 'T1', label: 'T<sub>1</sub>', type: 'range', min: 200, max: 600, step: 10, unit: '°C'}],
    fixed: function(){ return wgFixed(['터빈·펌프는 등엔트로피', '응축기 출구는 포화액', 'T₁ 이 포화 온도 이하면 포화증기로 들어간다']); }},
  'poly-work': {draw: wgPolyWork, play: 'V2', ctl: [
    {k: 'n', label: 'n', type: 'range', min: 0, max: 2, step: 0.05, unit: ''}, {k: 'V2', label: 'V<sub>2</sub>', type: 'range', min: 0.02, max: 0.5, step: 0.01, unit: 'm³'}],
    fixed: function(){ return wgFixed(['P₁ = 500 kPa', 'V₁ = 0.1 m³', 'PV<sup>n</sup> = 상수', '넓이가 경계일']); }},
  'two-stage-work': {draw: wgTwoStage, play: 'Px', ctl: [
    {k: 'Px', label: 'P<sub>x</sub>', type: 'range', min: 100, max: 900, step: 5, unit: 'kPa'}],
    fixed: function(){ return wgFixed(['P₁ = 100 kPa', 'P₂ = 900 kPa', '공기 k = 1.4', '중간냉각으로 T₁ = 300 K 로 되돌린다']); }},
  'miller-plane': {draw: wgMillerPlane, ctl: [
    {k: 'h', label: 'h', type: 'number', min: -2, max: 2}, {k: 'k', label: 'k', type: 'number', min: -2, max: 2}, {k: 'l', label: 'l', type: 'number', min: -2, max: 2}],
    fixed: function(){ return wgFixed(['정수만', '단위정육면체 한 모서리 = a', '입방정계']); }},
  'vacancy-arrhenius': {draw: wgVacancy, play: 'T', ctl: [
    {k: 'T', label: 'T', type: 'range', min: 300, max: 1300, step: 10, unit: 'K'}, {k: 'Qv', label: 'Q<sub>v</sub>', type: 'range', min: 0.5, max: 1.5, step: 0.05, unit: 'eV'}],
    fixed: function(){ return wgFixed([wgFracHtml('N<sub>v</sub>', 'N') + ' = exp(−' + wgFracHtml('Q<sub>v</sub>', 'kT') + ')', 'k = 8.62×10⁻⁵ eV/K']); }},
  'resolved-shear': {draw: wgResolvedShear, play: 'phi', ctl: [
    {k: 'phi', label: 'φ', type: 'range', min: 0, max: 90, step: 1, unit: '°'}, {k: 'lam', label: 'λ', type: 'range', min: 0, max: 90, step: 1, unit: '°'},
    {k: 'sig', label: 'σ', type: 'range', min: 0, max: 200, step: 5, unit: 'MPa'}],
    fixed: function(){ return wgFixed(['τ<sub>R</sub> = σ cosφ cosλ', '슬립면 법선과 슬립 방향이 수직이라 φ + λ ≥ 90° 만 있다', '점을 끌어도 됩니다']); }},
  'cuni-lever': {draw: wgCuniLever, ctl: [
    {k: 'c0', label: 'C<sub>0</sub>', type: 'range', min: 0, max: 100, step: 1, unit: 'wt% Ni'}, {k: 'T', label: 'T', type: 'range', min: 1000, max: 1500, step: 5, unit: '°C'}],
    fixed: function(){ return wgFixed(['W<sub>L</sub> = ' + wgFracHtml('C<sub>α</sub> − C<sub>0</sub>', 'C<sub>α</sub> − C<sub>L</sub>'), '먼 쪽 팔이 그 상의 몫']); }},
  'pbsn-eutectic': {draw: wgPbSnEutectic, ctl: [
    {k: 'c', label: 'Sn', type: 'range', min: 0, max: 100, step: 1, unit: 'wt%'}, {k: 'T', label: 'T', type: 'range', min: 20, max: 350, step: 1, unit: '°C'}],
    fixed: function(){ return wgFixed(['공정 183 °C, 61.9 wt% Sn', 'α 최대 고용 18.3', 'β 최대 고용 97.8']); }},
  'nucleation': {draw: wgNucleation, play: 'dT', ctl: [
    {k: 'dT', label: 'ΔT', type: 'range', min: 50, max: 200, step: 5, unit: 'K'}],
    fixed: function(){ return wgFixed(['ΔT = 100 K 에서 r* = 10 nm 를 기준으로 비례만 쓴 상대값', '장벽은 ΔT = 100 K 의 값을 1 로']); }},
  'cct-cooling': {draw: wgCctCooling, play: 'lr', ctl: [
    {k: 'lr', label: 'log<sub>10</sub> r', type: 'range', min: -1.2, max: 3, step: 0.05, unit: '(r 은 °C/s)'}],
    fixed: function(){ return wgFixed(['r = 727 → 450 °C 평균 냉각 속도', '760 °C 에서 뉴턴 냉각']); }},
  'ttt-hold': {draw: wgTttHold, play: 'lt', ctl: [
    {k: 'Th', label: 'T<sub>유지</sub>', type: 'range', min: 130, max: 670, step: 5, unit: '°C'},
    {k: 'lt', label: 'log<sub>10</sub> t', type: 'range', min: -0.9, max: 5, step: 0.05, unit: '(t 는 s)'}],
    fixed: function(){ return wgFixed(['공석강 0.76 wt% C', '교재 그림 판독(±10 °C, 로그 시간 반 칸)', 'M<sub>s</sub> 221, M<sub>50</sub> 166, M<sub>90</sub> 129 °C', '540 °C 위는 펄라이트, 아래는 베이나이트']); }},
  // 3배치(2026-12-03) — predict: {q, opts, ans(p) → 번호 또는 번호 목록, why(p), reset(값을 바꾸면 다시 묻기)}
  'pole-drag': {draw: wgPoleDrag, play: 'w', ctl: [
    {k: 'sigma', label: 'σ', type: 'range', min: function(p){ return wgStep(p.pmax) / 2; }, max: function(p){ return p.pmax; }, step: function(p){ return wgStep(p.pmax) / 10; }, unit: 'rad/s'},
    {k: 'wd', label: 'ω<sub>d</sub>', type: 'range', min: function(p){ return wgStep(p.pmax) / 2; }, max: function(p){ return p.pmax; }, step: function(p){ return wgStep(p.pmax) / 10; }, unit: 'rad/s'},
    {k: 'w', label: '시험 ω', type: 'range', min: 0, max: function(p){ return p.wmax; }, step: function(p){ return wgStep(p.wmax); }, unit: 'rad/s'}],
    fixed: function(){ return wgFixed(['G(s) = ' + wgFracHtml('ω<sub>n</sub>²', 's² + 2ζω<sub>n</sub>s + ω<sub>n</sub>²'), '위쪽 극점(고리)을 끌면 켤레극점이 따라온다']); },
    predict: {q: '극점을 허수축 쪽(오른쪽)으로 옮기면 %OS 는?', opts: ['커진다', '그대로', '작아진다'], ans: function(){ return 0; },
      why: function(){ return 'σ 가 줄어 ζ = ' + wgFracHtml('σ', 'ω<sub>n</sub>') + ' 이 작아지고, %OS = exp(−' + wgFracHtml('ζπ', '√(1−ζ²)') + ') 이 커집니다.'; }}},
  'two-mass-modes': {draw: wgTwoMassModes, play: 't', ctl: [
    {k: 'k2', label: 'k<sub>2</sub>', type: 'range', min: function(p){ return p.k2max / 100; }, max: function(p){ return p.k2max; }, step: function(p){ return wgStep(p.k2max); }, unit: 'N/m'},
    {k: 't', label: wgFracHtml('t', '창'), type: 'range', min: 0, max: 1, step: 0.001, unit: ''}],
    fixed: function(p){ return wgFixed(['m₁ = m₂ = ' + p.m + ' kg', '바깥 스프링 k = ' + p.k + ' N/m', 'x₁(0) = 1, x₂(0) = 0']); },
    predict: {q: '가운데 스프링 k₂ 를 약하게 하면, 에너지가 m₁ 에서 m₂ 로 넘어가는 시간은?', opts: ['길어진다', '그대로', '짧아진다'], ans: function(){ return 0; },
      why: function(){ return 'ω₂ − ω₁ = Δω 가 작아져 ' + wgFracHtml('π', 'Δω') + ' 가 길어집니다. 약한 결합일수록 맥놀이가 느립니다.'; }}},
  'rolling-slip-ic': {draw: wgRollingSlip, play: 's', ctl: [
    {k: 's', label: '미끄럼 비율 s', type: 'range', min: -0.6, max: 1, step: 0.01, unit: ''}, {k: 'acc', label: '접점 가속도', type: 'check'}],
    fixed: function(p){ return wgFixed(['R = ' + p.R + ' m', 'v<sub>C</sub> = ' + p.vC + ' m/s', 's = 0 이 구름, s = 1 이 안 도는 미끄럼', 'a<sub>C</sub> = 0, α = 0']); },
    predict: {q: 's 를 0 에서 키우면(바퀴가 덜 돌며 미끄러지면) 순간중심은?', opts: ['바닥 아래로 내려간다', '접점에 그대로', '중심 쪽으로 올라간다'], ans: function(){ return 0; },
      why: function(){ return 'ω = ' + wgFracHtml('v<sub>C</sub>(1 − s)', 'R') + ' 가 줄어 중심에서 IC 까지 ' + wgFracHtml('v<sub>C</sub>', 'ω') + ' 가 R 보다 길어집니다.'; }}},
  'composite-wall': {draw: wgCompositeWall, ctl: [
    {k: 'L1', label: 'L<sub>1</sub>', type: 'range', min: 5, max: 300, step: 1, unit: 'mm'}, {k: 'k1', label: 'k<sub>1</sub>', type: 'range', min: 0.02, max: 5, step: 0.01, unit: 'W/m·K'},
    {k: 'L2', label: 'L<sub>2</sub>', type: 'range', min: 5, max: 300, step: 1, unit: 'mm'}, {k: 'k2', label: 'k<sub>2</sub>', type: 'range', min: 0.02, max: 5, step: 0.01, unit: 'W/m·K'},
    {k: 'L3', label: 'L<sub>3</sub>', type: 'range', min: 5, max: 300, step: 1, unit: 'mm'}, {k: 'k3', label: 'k<sub>3</sub>', type: 'range', min: 0.02, max: 5, step: 0.01, unit: 'W/m·K'},
    {k: 'Th', label: 'T<sub>1</sub>', type: 'number', min: -100, max: 1500, unit: '°C'}, {k: 'Tc', label: 'T<sub>4</sub>', type: 'number', min: -100, max: 1500, unit: '°C'}],
    fixed: function(){ return wgFixed(['정상', '1차원', '접촉저항 없음', 'R″ = ' + wgFracHtml('L', 'k')]); },
    predict: {q: '어느 층에서 온도가 가장 많이 떨어질까?', opts: ['1층', '2층', '3층'], reset: true, ans: wgWallBig,
      why: function(p){ var b = wgWallBig(p); return '가장 두꺼운 층이 아니라 R″ = ' + wgFracHtml('L', 'k') + ' 가 가장 큰 ' + b.map(function(i){ return (i + 1) + '층'; }).join(', ') + '입니다. 같은 q″ 가 지나가니 ΔT = q″R″ 입니다.'; }}},
  'steam-region': {draw: wgSteamRegion, ctl: [
    {k: 'lp', label: 'log<sub>10</sub> P', type: 'range', min: 1, max: 4.3, step: 0.01, unit: '(P 는 kPa)'}, {k: 'lv', label: 'log<sub>10</sub> v', type: 'range', min: -3.3, max: 2.3, step: 0.01, unit: '(v 는 m³/kg)'}],
    fixed: function(){ return wgFixed(['증기표 A-5 의 v<sub>f</sub>, v<sub>g</sub> 와 견준다', '점을 끌어도 됩니다']); },
    predict: {q: '이 점은 어느 영역일까?', opts: WG_STEAM_REG, reset: true, ans: function(p){ return wgSteamState(p).reg; },
      why: function(p){ var s = wgSteamState(p); return ['v < v<sub>f</sub> — 같은 압력의 포화액보다 부피가 작습니다. 압축액 표(없으면 같은 T 의 v<sub>f</sub>)로 갑니다.', 'v<sub>f</sub> ≤ v ≤ v<sub>g</sub> — 포화표 A-5 에서 건도 x = ' + wgN(s.x, 4) + ' 부터 구하고, T 는 T<sub>sat</sub> = ' + wgN(s.T, 2) + ' °C 에 묶입니다.', 'v > v<sub>g</sub> — 포화증기보다 부피가 큽니다. 과열증기표 A-6 으로 갑니다.'][s.reg]; }}},
  'einstein-solid': {draw: wgEinsteinSolid, play: 'qA', ctl: [
    {k: 'NA', label: 'N<sub>A</sub>', type: 'range', min: 1, max: 60, step: 1, unit: ''}, {k: 'NB', label: 'N<sub>B</sub>', type: 'range', min: 1, max: 60, step: 1, unit: ''},
    {k: 'q', label: 'q', type: 'range', min: 1, max: 80, step: 1, unit: ''}, {k: 'qA', label: 'q<sub>A</sub>', type: 'range', min: 0, max: function(p){ return p.q; }, step: 1, unit: ''}],
    fixed: function(){ return wgFixed(['Ω(N, q) = C(q + N − 1, q)', '거시상태 몫 = ' + wgFracHtml('Ω<sub>A</sub>Ω<sub>B</sub>', 'Ω<sub>총</sub>')]); },
    predict: {q: '처음에 알갱이가 전부 A 에 있었다. 가장 흔한 거시상태는?', opts: ['전부 A', '고르게 나뉜 근처', '전부 B'], reset: true, ans: function(p){ var k = wgEinState(p).peak; return k === p.q ? 0 : k === 0 ? 2 : 1; },
      why: function(p){ var s = wgEinState(p); return '가짓수가 가장 많은 q<sub>A</sub> = ' + s.peak + ' 입니다. 전부 A 일 확률은 ' + (s.pAll < 1e-3 ? wgSci(s.pAll) : wgN(s.pAll, 4)) + ' — 금지가 아니라 드물 뿐입니다.'; }}},
  'jacobi-gs-lines': {draw: wgIterLines, play: 'k', ctl: [
    {k: 'method', label: '방법', type: 'select', options: WG_ITER_M}, {k: 'order', label: '식 순서', type: 'select', options: WG_ITER_O},
    {k: 'k', label: '반복 k', type: 'range', min: 0, max: 12, step: 1, unit: ''}],
    fixed: function(){ return wgFixed(['출발 (0, 0)', '가로 = x₁ 갱신, 세로 = x₂ 갱신(가우스-자이델), 대각선 = 둘 다 옛 값(야코비)']); },
    predict: {q: '지금 설정으로 반복하면 참값에 다가갈까?', opts: ['다가간다(수렴)', '멀어진다(발산)'], reset: true, ans: function(p){ return wgIterState(p).conv ? 0 : 1; },
      why: function(p){ var s = wgIterState(p); return '반복 행렬의 ρ = ' + wgN(s.rho, 3) + (s.conv ? ' < 1 이라 한 걸음마다 오차가 그 배로 줄어듭니다.' : ' ≥ 1 이라 오차가 커집니다. 같은 두 직선인데 어느 식으로 어느 미지수를 푸느냐만 바뀌었습니다.'); }}},
  'aliasing-fold': {draw: wgAliasFold, play: 'f', ctl: [
    {k: 'fs', label: 'f<sub>s</sub>', type: 'range', min: function(p){ return p.fsmax / 200; }, max: function(p){ return p.fsmax; }, step: function(p){ return wgStep(p.fsmax) / 10; }, unit: 'Hz'},
    {k: 'f', label: 'f', type: 'range', min: function(p){ return wgStep(p.fmax) / 10; }, max: function(p){ return p.fmax; }, step: function(p){ return wgStep(p.fmax) / 10; }, unit: 'Hz'}],
    fixed: function(){ return wgFixed(['f<sub>a</sub> = |f − n f<sub>s</sub>| (n 은 ' + wgFracHtml('f', 'f<sub>s</sub>') + ' 를 반올림)', '표본 10 개 구간']); },
    predict: {q: '표본만 보면 이 신호는 몇 Hz 로 보일까?', opts: ['f 그대로', 'f 보다 낮은 다른 주파수'], reset: true, ans: function(p){ return wgAliasState(p).same ? 0 : 1; },
      why: function(p){ var s = wgAliasState(p); return s.same ? (Math.abs(p.f - s.fN) < 1e-9 ? 'f = f<sub>N</sub> = ' + wgT(s.fN) + ' Hz 경계라 접히지 않지만(f<sub>a</sub> = f), 위상에 따라 표본이 0 에만 찍힐 수 있습니다.' : 'f 가 f<sub>N</sub> = ' + wgT(s.fN) + ' Hz 아래라 표본이 모양을 따라갑니다.') : 'f 가 f<sub>N</sub> = ' + wgT(s.fN) + ' Hz 를 넘어 |' + wgT(p.f) + ' − ' + s.n + '×' + wgT(p.fs) + '| = ' + wgT(s.fa) + ' Hz 로 접혀 보입니다.'; }}},
  'diff-step-h': {draw: wgDiffStep, play: 'le', ctl: [
    {k: 'le', label: 'log<sub>10</sub> h', type: 'range', min: -16, max: 0, step: 0.02, unit: ''}],
    fixed: function(){ return wgFixed(['f(x) = x³, x = 1, 참값 f′(1) = 3', '이 브라우저의 배정밀도 계산']); },
    predict: {q: 'h 를 10⁻¹² 까지 줄이면 중앙차분의 오차는?', opts: ['계속 줄어든다', '오히려 커진다'], ans: function(){ return 1; },
      why: function(){ var c = wgDiffCurves(); return '오차가 가장 작은 h 는 중앙차분 ' + wgSci(Math.pow(10, c.mc.le)) + ' 근처입니다. 그보다 작으면 거의 같은 두 수의 뺄셈을 작은 h 로 나눠 반올림오차가 커집니다.'; }}},
  'cpk-centering': {draw: wgCpkCentering, play: 'mu', ctl: [
    {k: 'mu', label: '평균 μ', type: 'range', min: function(p){ return p.lsl - 0.2 * (p.usl - p.lsl); }, max: function(p){ return p.usl + 0.2 * (p.usl - p.lsl); }, step: function(p){ return wgStep(p.usl - p.lsl); }, unit: ''},
    {k: 'sg', label: 'σ', type: 'range', min: function(p){ return (p.usl - p.lsl) / 20; }, max: function(p){ return (p.usl - p.lsl) / 3; }, step: function(p){ return wgStep(p.usl - p.lsl) / 10; }, unit: ''}],
    fixed: function(p){ return wgFixed(['LSL ' + p.lsl, 'USL ' + p.usl, 'C<sub>p</sub> = ' + wgFracHtml('USL − LSL', '6σ'), 'C<sub>pk</sub> = ' + wgFracHtml('min(USL − μ, μ − LSL)', '3σ')]); },
    predict: {q: 'σ 는 두고 평균만 규격 밖으로 밀면 C<sub>p</sub> 는?', opts: ['그대로', '줄어든다', '늘어난다'], ans: function(){ return 0; },
      why: function(){ return 'C<sub>p</sub> 의 식에는 σ 만 있고 평균이 없습니다. 위치는 C<sub>pk</sub> 만 잽니다.'; }}},
  'necking-considere': {draw: wgNeckingConsidere, play: 'e', ctl: [
    {k: 'n', label: '경화 지수 n', type: 'range', min: 0.05, max: 0.5, step: 0.01, unit: ''}, {k: 'K', label: 'K', type: 'range', min: 100, max: 2000, step: 10, unit: 'MPa'},
    {k: 'e', label: '공학 변형률 ε', type: 'range', min: 0.005, max: 0.5, step: 0.005, unit: ''}],
    fixed: function(){ return wgFixed(['σ<sub>T</sub> = Kε<sub>T</sub><sup>n</sup>', 'σ<sub>T</sub> = σ(1 + ε)', 'ε<sub>T</sub> = ln(1 + ε)', '점선 구간은 목 뒤(평균값 가정이 깨짐)']); },
    predict: {q: '경화 지수 n 을 키우면 네킹이 시작하는 변형률은?', opts: ['커진다', '그대로', '작아진다'], ans: function(){ return 0; },
      why: function(){ return wgFracHtml('dσ<sub>T</sub>', 'dε<sub>T</sub>') + ' = σ<sub>T</sub> 를 풀면 ε<sub>T</sub> = n 입니다. 가공 경화가 셀수록 목이 늦게 섭니다.'; }}},
  'taylor-tool-life': {draw: wgTaylorTool, play: 'V', ctl: [
    {k: 'V', label: 'V', type: 'range', min: function(p){ return p.Vmax / 10; }, max: function(p){ return p.Vmax; }, step: function(p){ return wgStep(p.Vmax); }, unit: 'm/min'},
    {k: 'n', label: 'n', type: 'range', min: 0.1, max: 0.9, step: 0.01, unit: ''}, {k: 'C', label: 'C', type: 'range', min: function(p){ return p.Vmax / 4; }, max: function(p){ return p.Vmax * 4; }, step: function(p){ return wgStep(p.Vmax); }, unit: ''}],
    fixed: function(p){ return wgFixed(['VT<sup>n</sup> = C', '기준 속도 ' + p.Vref + ' m/min']); },
    predict: {q: '절삭속도를 2배로 올리면 공구 하나로 깎는 거리 VT 는?', opts: ['줄어든다', '그대로', '늘어난다'], ans: function(p){ return p.n < 1 ? 0 : 1; },
      why: function(p){ return 'VT = C<sup>1/n</sup> V<sup>1 − 1/n</sup> 이고 n = ' + wgT(p.n) + ' 이면 지수 ' + wgN(1 - 1 / p.n, 2) + ' 가 음수라 거리가 ×' + Number(Math.pow(2, 1 - 1 / p.n).toPrecision(4)) + ' 로 줍니다.'; }}},
  'failure-envelope': {draw: wgFailureEnvelope, play: 'txy', ctl: [
    {k: 'sx', label: 'σ<sub>x</sub>', type: 'range', min: function(p){ return -p.smax; }, max: function(p){ return p.smax; }, step: 1, unit: 'MPa'}, {k: 'sy', label: 'σ<sub>y</sub>', type: 'range', min: function(p){ return -p.smax; }, max: function(p){ return p.smax; }, step: 1, unit: 'MPa'},
    {k: 'txy', label: 'τ<sub>xy</sub>', type: 'range', min: function(p){ return -p.smax; }, max: function(p){ return p.smax; }, step: 1, unit: 'MPa'}, {k: 'Sy', label: 'S<sub>y</sub>', type: 'number', min: 10, max: 3000, unit: 'MPa'}],
    fixed: function(){ return wgFixed(['평면응력', 'σ₃ 자리에 0 을 넣어 정렬', '광선이 경계에 닿는 배율 = 안전계수']); },
    predict: {q: '이 응력에서 안전계수가 더 작게(보수적으로) 나오는 이론은?', opts: ['최대전단응력(MSS)', '변형에너지(DE)', '같다'], reset: true,
      ans: function(p){ var s = wgFailState(p); if(!isFinite(s.nMSS) && !isFinite(s.nDE)) return 2; return Math.abs(s.nMSS - s.nDE) < 1e-6 * Math.max(1, s.nDE) ? 2 : 0; },
      why: function(p){ var s = wgFailState(p); if(!isFinite(s.nMSS) && !isFinite(s.nDE)) return '응력이 0 이므로 두 이론 모두 안전계수가 무한대(항복까지 무한 배)로 같습니다.'; return '육각형이 타원 안에 들어 있어 MSS 가 늘 같거나 작습니다. 지금 n<sub>MSS</sub> = ' + wgN(s.nMSS, 3) + ', n<sub>DE</sub> = ' + wgN(s.nDE, 3) + ' — 꼭짓점(일축 · 같은 이축)에서만 같습니다.'; }}},
  'bolt-joint': {draw: wgBoltJoint, play: 'P', ctl: [
    {k: 'kb', label: 'k<sub>b</sub>', type: 'range', min: function(p){ return p.kmax / 60; }, max: function(p){ return p.kmax; }, step: function(p){ return wgStep(p.kmax); }, unit: 'MN/m'},
    {k: 'km', label: 'k<sub>m</sub>', type: 'range', min: function(p){ return p.kmax / 60; }, max: function(p){ return p.kmax; }, step: function(p){ return wgStep(p.kmax); }, unit: 'MN/m'},
    {k: 'Fi', label: 'F<sub>i</sub>', type: 'range', min: 0, max: function(p){ return p.Pmax / 2; }, step: function(p){ return wgStep(p.Pmax) * 5; }, unit: 'kN'},
    {k: 'P', label: 'P', type: 'range', min: 0, max: function(p){ return p.Pmax; }, step: function(p){ return wgStep(p.Pmax) * 5; }, unit: 'kN'}],
    fixed: function(){ return wgFixed(['C = ' + wgFracHtml('k<sub>b</sub>', 'k<sub>b</sub> + k<sub>m</sub>'), '분리 전 F<sub>b</sub> = F<sub>i</sub> + CP', 'F<sub>m</sub> = −F<sub>i</sub> + (1 − C)P']); },
    predict: {q: '부재가 볼트보다 훨씬 단단하면(k<sub>m</sub> ≫ k<sub>b</sub>) 외력 P 의 대부분은 누가 받나?', opts: ['볼트', '부재(죔이 풀림)', '반반'], ans: function(){ return 1; },
      why: function(p){ var s = wgBoltState(p); return 'C = ' + wgFracHtml('k<sub>b</sub>', 'k<sub>b</sub> + k<sub>m</sub>') + ' 가 작아 볼트 몫 CP 가 작고, 나머지 (1 − C)P 는 부재의 압축을 푸는 데 씁니다. 지금 C = ' + wgN(s.C, 3) + '.'; }}},
  'pressure-vessel': {draw: wgPressureVessel, play: 'p', ctl: [
    {k: 'r', label: '안 반지름 r', type: 'range', min: 10, max: 1000, step: 1, unit: 'mm'}, {k: 't', label: '두께 t', type: 'range', min: 0.5, max: 100, step: 0.5, unit: 'mm'},
    {k: 'p', label: '내압 p', type: 'range', min: 0.5, max: 50, step: 0.5, unit: 'MPa'}, {k: 'ta', label: 'τ<sub>allow</sub>', type: 'number', min: 1, max: 2000, unit: 'MPa'}],
    fixed: function(){ return wgFixed(['얇은 벽(' + wgFracHtml('r', 't') + ' ≥ 10)', '바깥 면 σ₃ = 0']); },
    predict: {q: '바깥 면의 최대 전단응력은 면 내 τ = ' + wgFracHtml('σ<sub>h</sub> − σ<sub>L</sub>', '2') + ' 와 같을까?', opts: ['같다', '그 두 배다'], ans: function(){ return 1; },
      why: function(p){ var s = wgVesselState(p); return 'σ₃ = 0 까지 넣은 가장 큰 원의 반지름 ' + wgFracHtml('σ<sub>h</sub>', '2') + ' = ' + wgN(s.tabs, 1) + ' MPa 가 τ<sub>max</sub> 입니다. 면 내 값 ' + wgN(s.tin, 1) + ' MPa 의 두 배입니다.'; }}},
  // 4배치(2026-12-03 fa_template2) — 빌드 WIDGET_SPECS 와 같은 목록 · 끝값도 같다
  'three-lines': {draw: wgThreeLines, play: 't', ctl: [
    {k: 'A', label: '진폭 A', type: 'range', min: 0, max: 1.4, step: 0.01, unit: 'm/s'}, {k: 't', label: '시각 t', type: 'range', min: 0, max: 12, step: 0.05, unit: 's'}],
    fixed: function(){ return wgFixed(['u = 2 m/s, v = A sin(2π(' + wgFracHtml('x', '6') + ' − ' + wgFracHtml('t', '4') + '))', '출발점 (1, 0) 에서 염료를 계속 내보냄', '회색 화살 = 이 순간의 속도 방향']); },
    predict: {q: '지금 장에서 출발점을 지나는 유선 · 유적선 · 유맥선은?', opts: ['같은 선 위에 놓인다', '세 선의 모양이 다르다', '두 이력은 아직 한 점이다'], reset: true, ans: function(p){ return p.t < 1e-9 ? 2 : (p.A < 1e-9 ? 0 : 1); },
      why: function(p){ if(p.t < 1e-9) return '시작 순간에는 유선만 그릴 수 있고 유적선과 유맥선은 둘 다 출발점 하나입니다.'; return p.A < 1e-9 ? '정상(A = 0)이므로 세 선은 같은 직선 위에 놓입니다. 입자가 지나온 구간만큼만 이력이 생깁니다.' : '장이 시간에 따라 바뀌어 유선은 지금 한 순간, 유적선은 입자 하나의 과거, 유맥선은 여러 입자의 지금 자리를 그립니다. 시간이 흐른 뒤 A를 0으로 내리면 세 선이 같은 직선 위에 놓입니다.'; }}},
  'choked-nozzle': {draw: wgChokedNozzle, play: 'pb', ctl: [
    {k: 'pb', label: '배압 ' + wgFracHtml('p<sub>b</sub>', 'p<sub>0</sub>'), type: 'range', min: 0.02, max: 0.999, step: 0.001, unit: ''}, {k: 'Ae', label: '출구 ' + wgFracHtml('A<sub>e</sub>', 'A<sub>t</sub>'), type: 'range', min: 1.2, max: 4, step: 0.1, unit: ''}],
    fixed: function(){ return wgFixed(['k = 1.4', '입구 ' + wgFracHtml('A', 'A<sub>t</sub>') + ' = 3', '등엔트로피 + 발산부 수직 충격파', '질량유량은 막힘 유량에 대한 비']); },
    predict: {q: '목이 막힌 뒤 배압을 더 낮추면 질량유량은?', opts: ['더 는다', '그대로', '준다'], ans: function(){ return 1; },
      why: function(p){ var s = wgNzState(p); return wgFracHtml('p<sub>b</sub>', 'p<sub>0</sub>') + ' 가 ' + wgN(s.PB1, 3) + ' 아래면 목이 M = 1 로 막혀, 배압의 변화가 목 위쪽으로 전해지지 않습니다. 유량은 막힘 유량에 머물고 바뀌는 것은 발산부의 충격파 자리입니다.'; }}},
  'sphere-drag': {draw: wgSphereDrag, play: 'lr', ctl: [
    {k: 'lr', label: 'log<sub>10</sub> Re', type: 'range', min: 4.36, max: 6.6, step: 0.01, unit: ''}, {k: 'golf', label: '공', type: 'select', options: WG_SPH_BALL}],
    fixed: function(){ return wgFixed(['C<sub>D</sub> 는 교재 그림 9.27(8판 p.528)을 읽은 점 사이 보간', '예제 9.12 의 0.51, 0.25 와 맞춤', '골프공 곡선은 Re 2.8×10⁵ 까지']); },
    predict: {q: 'Re 를 2×10⁵ 에서 5×10⁵ 로 올리면 매끈한 구의 C<sub>D</sub> 는?', opts: ['조금 오른다', '크게 떨어진다', '거의 그대로'], ans: function(){ return 1; },
      why: function(){ return '그림 9.27 에서 ' + wgN(wgSphCd(WG_SPH_S, 2e5), 2) + ' 에서 ' + wgN(wgSphCd(WG_SPH_S, 5e5), 2) + ' 로 떨어집니다. 경계층이 난류가 되어 박리점이 뒤로 가고 후류가 좁아지는 항력 위기입니다. 골프공은 딤플 덕에 같은 일이 약 5×10⁴ 에서 일어납니다.'; }}},
  'couette-flow': {draw: wgCouette, play: 'dpdx', ctl: [
    {k: 'U', label: '위판 U', type: 'range', min: function(p){ return p.Umax / 20; }, max: function(p){ return p.Umax; }, step: function(p){ return wgStep(p.Umax); }, unit: 'm/s'},
    {k: 'dpdx', label: wgFracHtml('dp', 'dx'), type: 'range', min: function(p){ return -p.dpmax; }, max: function(p){ return p.dpmax; }, step: function(p){ return wgStep(2 * p.dpmax); }, unit: 'kPa/m'}],
    fixed: function(p){ return wgFixed(['b = ' + p.b + ' mm', 'μ = ' + p.mu + ' Pa·s', wgFracHtml('u', 'U') + ' = η + Pη(1 − η)', 'P = −' + wgFracHtml('b²', '2μU') + wgFracHtml('dp', 'dx')]); },
    predict: {q: '역압력구배(' + wgFracHtml('dp', 'dx') + ' > 0)를 키우면 아래판 근처 속도는?', opts: ['줄다가 음수(역류)가 된다', '줄지만 0 아래로는 안 간다', '커진다'], ans: function(){ return 0; },
      why: function(p){ var s = wgCouState(p); return '아래판 기울기 ' + wgFracHtml('du', 'dy') + ' = ' + wgFracHtml('U', 'b') + '(1 + P) 이고 P = −' + wgFracHtml('b²', '2μU') + wgFracHtml('dp', 'dx') + ' 라 ' + wgFracHtml('dp', 'dx') + ' 가 ' + wgFracHtml('2μU', 'b²') + ' = ' + wgN(s.dpc, 2) + ' kPa/m 를 넘으면 P < −1 이 되어 벽 근처가 거꾸로 흐릅니다.'; }}},
  'mach-cone': {draw: wgMachCone, play: 'Ma', ctl: [
    {k: 'Ma', label: '마하수 Ma', type: 'range', min: 0.2, max: 4, step: 0.01, unit: ''}],
    fixed: function(){ return wgFixed(['sin α = ' + wgFracHtml('1', 'Ma') + ' (Ma ≥ 1, 교재 식 11.39)', '음속 c 는 고정']); },
    predict: {q: 'Ma 를 2 에서 4 로 올리면 마하각 α 는?', opts: ['커진다', '작아진다', '그대로'], ans: function(){ return 1; },
      why: function(){ return 'sin α = ' + wgFracHtml('1', 'Ma') + ' 라 Ma 2 의 30° 가 Ma 4 에서 ' + wgN(Math.asin(0.25) * 180 / Math.PI, 1) + '° 로 좁아집니다. 음원이 빠를수록 자기가 낸 파를 더 멀리 앞지릅니다.'; }}},
  'fin-profile': {draw: wgFinProfile, play: 'L', ctl: [
    {k: 'L', label: '길이 L', type: 'range', min: function(p){ return p.Lmax / 20; }, max: function(p){ return p.Lmax; }, step: function(p){ return wgStep(p.Lmax); }, unit: 'mm'},
    {k: 'h', label: 'h', type: 'range', min: 5, max: 500, step: 1, unit: 'W/m²·K'}, {k: 'k', label: 'k', type: 'range', min: 10, max: 400, step: 1, unit: 'W/m·K'}],
    fixed: function(p){ return wgFixed(['원형 핀 D = ' + p.D + ' mm', 'θ<sub>b</sub> = ' + p.tb + ' K', '단열 끝단', 'm = √(' + wgFracHtml('hP', 'kA<sub>c</sub>') + ')']); },
    predict: {q: '핀 길이를 두 배로 늘리면 핀 효율 η<sub>f</sub> 는?', opts: ['오른다', '그대로', '떨어진다'], ans: function(){ return 2; },
      why: function(p){ var a = wgFinState(p), b = wgFinState({D: p.D, L: 2 * p.L, h: p.h, k: p.k, tb: p.tb}); return 'mL 이 두 배가 되어 η<sub>f</sub> = ' + wgFracHtml('tanh mL', 'mL') + ' 이 ' + wgN(a.eta, 3) + ' 에서 ' + wgN(b.eta, 3) + ' 로 떨어집니다. 끝으로 갈수록 핀이 차가워져 늘린 몫이 덜 일합니다(q<sub>f</sub> 는 ' + wgN(a.qf, 2) + ' → ' + wgN(b.qf, 2) + ' W).'; }}},
  'prandtl-layers': {draw: wgPrLayers, play: 'lpr', ctl: [
    {k: 'lpr', label: 'log<sub>10</sub> Pr', type: 'range', min: -2, max: 3, step: 0.01, unit: ''}],
    fixed: function(){ return wgFixed([wgFracHtml('δ', 'δ<sub>t</sub>') + ' ≈ Pr<sup>1/3</sup>(층류 평판, 교재 식 7.24 — Pr ≥ 약 0.6)', 'Pr = ' + wgFracHtml('ν', 'α')]); },
    predict: {q: '이 Pr 에서 열 경계층은 속도 경계층보다?', opts: ['두껍다', '비슷하다', '얇다'], reset: true, ans: function(p){ var r = wgPrState(p).r; return Math.abs(r - 1) < 0.08 ? 1 : r < 1 ? 0 : 2; },
      why: function(p){ var s = wgPrState(p); return 'Pr = ' + wgFracHtml('ν', 'α') + ' = ' + (s.Pr < 1 ? wgN(s.Pr, 3) : wgN(s.Pr, 1)) + ' — ' + (s.Pr < 1 ? '열이 운동량보다 빨리 퍼져 열 경계층이 두껍습니다' : '운동량이 열보다 빨리 퍼져 속도 경계층이 두껍습니다') + '. ' + wgFracHtml('δ<sub>t</sub>', 'δ') + ' ≈ ' + wgN(s.inv, 2) + (s.ok ? '' : ' (Pr < 0.6 이라 식은 경향만)') + '.'; }}},
  'phasor-rotate': {draw: wgPhasorRotate, play: 'wt', ctl: [
    {k: 'A', label: 'A', type: 'range', min: 0, max: 20, step: 0.5, unit: ''}, {k: 'th1', label: 'θ<sub>1</sub>', type: 'range', min: -180, max: 180, step: 5, unit: '°'},
    {k: 'B', label: 'B', type: 'range', min: 0, max: 20, step: 0.5, unit: ''}, {k: 'th2', label: 'θ<sub>2</sub>', type: 'range', min: -180, max: 180, step: 5, unit: '°'},
    {k: 'wt', label: 'ωt', type: 'range', min: 0, max: 360, step: 1, unit: '°'}],
    fixed: function(){ return 'A cos(ωt + θ<sub>1</sub>) + B cos(ωt + θ<sub>2</sub>) = C cos(ωt + φ), C∠φ = A∠θ<sub>1</sub> + B∠θ<sub>2</sub>'; },
    predict: {q: '같은 주파수 두 정현파를 더한 진폭 C 는 A + B 일까?', opts: ['A + B 와 같다', 'A + B 보다 작다'], reset: true, ans: function(p){ return wgPhState(p).C >= p.A + p.B - 1e-9 ? 0 : 1; },
      why: function(p){ var s = wgPhState(p); return '진폭은 복소수로 더합니다 — 지금 C = ' + wgN(s.C, 2) + ', A + B = ' + wgT(p.A + p.B) + '. 한쪽 진폭이 0이거나 두 화살표의 방향이 같으면 합의 크기는 A + B입니다. −180°와 180°도 같은 방향입니다.'; }}},
  'thevenin-load': {draw: wgTheveninLoad, play: 'RL', ctl: [
    {k: 'RL', label: 'R<sub>L</sub>', type: 'range', min: function(p){ return p.RLmax / 100; }, max: function(p){ return p.RLmax; }, step: function(p){ return wgStep(p.RLmax) / 10; }, unit: 'Ω'},
    {k: 'Rth', label: 'R<sub>th</sub>', type: 'range', min: function(p){ return p.RLmax / 40; }, max: function(p){ return p.RLmax / 2; }, step: function(p){ return wgStep(p.RLmax) / 10; }, unit: 'Ω'}],
    fixed: function(p){ return wgFixed(['V<sub>th</sub> = ' + p.Vth + ' V', 'I = ' + wgFracHtml('V<sub>th</sub>', 'R<sub>th</sub> + R<sub>L</sub>'), 'P<sub>L</sub> = I²R<sub>L</sub>']); },
    predict: {q: '부하 R<sub>L</sub> 을 작게서 크게 키우면 부하 전력 P<sub>L</sub> 은?', opts: ['계속 커진다', 'R<sub>L</sub> = R<sub>th</sub> 에서 가장 크다', '계속 줄어든다'], ans: function(){ return 1; },
      why: function(p){ var s = wgThState(p); return 'R<sub>L</sub> 이 작으면 전압이, 크면 전류가 작아 곱 P<sub>L</sub> = ' + wgFracHtml('V<sub>th</sub>²R<sub>L</sub>', '(R<sub>th</sub> + R<sub>L</sub>)²') + ' 은 R<sub>L</sub> = R<sub>th</sub> 에서 가장 큰 ' + wgN(s.Pm, 2) + ' W 입니다. 그때 효율은 50 % 뿐입니다.'; }}},
  'moving-hole': {draw: wgMovingHole, play: 's', ctl: [
    {k: 's', label: '경로 축척 s', type: 'range', min: 0.15, max: 1, step: 0.01, unit: ''},
    {k: 'x', label: 'Re z<sub>0</sub>', type: 'range', min: -3, max: 3, step: 0.05, unit: ''}, {k: 'y', label: 'Im z<sub>0</sub>', type: 'range', min: -3, max: 3, step: 0.05, unit: ''}],
    fixed: function(){ return wgFixed(['경로 C = 타원(반축 2.6s, 1.7s, 반시계)', '피적분함수 ' + wgFracHtml('1', 'z − z<sub>0</sub>'), '구멍은 끌어서 옮긴다']); },
    predict: {q: '구멍을 감싼 채 경로를 줄여 가면(구멍을 넘기 전까지) <span class="math">∮ ' + wgFracHtml('dz', 'z − z<sub>0</sub>') + '</span> 는?', opts: ['그대로 2πi', '경로가 짧아지는 만큼 준다', '곧바로 0'], ans: function(){ return 0; },
      why: function(p){ var s = wgHoleState(p); return '경로와 구멍 사이 고리에서 ' + wgFracHtml('1', 'z − z<sub>0</sub>') + ' 가 해석적이라, 그 안에서 경로를 바꿔도 값이 같습니다(경로 변형). 값이 바뀌는 것은 경로가 구멍을 넘는 s* = ' + wgN(s.sc, 2) + ' 에서뿐이고, 2πi 에서 0 으로 중간값 없이 뜁니다.'; }}},
  'parallel-pipes': {draw: wgParallelPipes, play: 'D2', ctl: [
    {k: 'D1', label: 'D<sub>1</sub>', type: 'range', min: 1, max: 50, step: 0.5, unit: 'cm'},
    {k: 'D2', label: 'D<sub>2</sub>', type: 'range', min: 1, max: 50, step: 0.5, unit: 'cm'},
    {k: 'L1', label: 'L<sub>1</sub>', type: 'range', min: 10, max: 500, step: 10, unit: 'm'},
    {k: 'L2', label: 'L<sub>2</sub>', type: 'range', min: 10, max: 500, step: 10, unit: 'm'},
    {k: 'K1', label: '밸브 K<sub>1</sub>', type: 'range', min: 0, max: 50, step: 1, unit: ''}],
    fixed: function(p){ return wgFixed(['f₁ = ' + p.f1, 'f₂ = ' + p.f2, '총 유량 Q = ' + p.Q + ' L/s', 'h<sub>L</sub> = RQ²']); },
    predict: {q: '길이와 f 가 같은 두 병렬 관에서 아래 관 지름만 2배(D₂ = 2D₁)로 키우면(h<sub>L,1</sub> = h<sub>L,2</sub>), 아래 관 유량은 위 관의 몇 배일까요?',
      opts: ['2배 (지름 비)', '4배 (단면적 비 D²)', '약 5.7배 (2<sup>2.5</sup> 비)'], ans: function(){ return 2; },
      why: function(p){ var s = wgParallelState(p); return 'h<sub>L,1</sub> = h<sub>L,2</sub> 에서 저항 R = ' + wgFracHtml('8(f ' + wgFracHtml('L', 'D') + ' + K<sub>L</sub>)', 'π²gD⁴') + ' 이므로 f, L 이 같고 밸브가 열리면 R ∝ D<sup>−5</sup>, Q ∝ D<sup>2.5</sup> 입니다. 단면적(4배)뿐 아니라 속도도 √2배 빨라져 2<sup>2.5</sup> = √32 ≈ 5.66배가 됩니다. 지금 설정: ' + wgFracHtml('Q<sub>2</sub>', 'Q<sub>1</sub>') + ' = ' + wgN(s.r21, 2) + '배(가지 1 ' + wgN(s.s1 * 100, 1) + ' %, 가지 2 ' + wgN(s.s2 * 100, 1) + ' %, h<sub>L</sub> = ' + wgN(s.hL, 2) + ' m).'; }}},
  'milling-mode': {draw: wgMillingMode, play: 'u', ctl: [
    {k: 'mode', label: '방식', type: 'select', options: WG_MILL_MODE},
    {k: 'u', label: '날 진행 u', type: 'range', min: 0, max: 1, step: 0.01, unit: ''},
    {k: 'd', label: 'd', type: 'range', min: 1, max: function(p){ return p.D / 2; }, step: 1, unit: 'mm'},
    {k: 'f', label: 'f', type: 'range', min: 0.05, max: 0.8, step: 0.05, unit: 'mm'}],
    fixed: function(p){ return wgFixed(['커터 D = ' + p.D + ' mm', '공작물 이송 ←', 't(θ) = f sinθ', '근사 t<sub>c</sub> = 2f√(' + wgFracHtml('d', 'D') + ')']); },
    predict: {q: '지금 절삭 방식에서 날이 처음 닿는 순간의 칩 두께 · 공작물 수직 힘 · 나사산 틈(백래시)은?',
      opts: ['0→최대, 들림 경향, 나사 밀착 (흑피·범용기 유리)', '최대→0, 아래 누름, 끌림 위험 (박판, CNC 유리)'], reset: true,
      ans: function(p){ return Math.round(p.mode) ? 1 : 0; },
      why: function(p){ var s = wgMillModeState(p); return s.mode === 0 ? '상향절삭(날 하단 →, 이송 ← 반대)은 바닥에서 0 으로 얇게 들어가 마찰하며 시작하고, 위쪽에서 t<sub>c</sub> = ' + wgN(s.tcex, 3) + ' mm(근사 ' + wgN(s.tc, 3) + ' mm)로 나갑니다. 흑피 단조품·리드스크루 범용기(나사 밀착)에 유리하지만 공작물이 들뜨려 해 견고히 고정해야 합니다.' : '하향절삭(날 하단 ←, 이송 ← 동일)은 겉면에서 최대 두께 ' + wgN(s.tcex, 3) + ' mm 로 물고 들어가 충격이 크고 흑피에 불리합니다. 대신 수직 분력이 아래로 눌러 박판에 유리하며, 이송 방향 끌림 때문에 볼스크루·백래시 제거가 필수입니다.'; }}},
  'milling-approach': {draw: wgMillingApproach, play: 'cut', ctl: [
    {k: 'mode', label: '배치', type: 'select', options: WG_APP_MODE},
    {k: 'D', label: 'D', type: 'range', min: 20, max: 200, step: 2, unit: 'mm'},
    {k: 'cut', label: 'd 또는 w', type: 'range', min: 1, max: 200, step: 1, unit: 'mm'},
    {k: 'L', label: '길이 <i>l</i>', type: 'range', min: 50, max: 500, step: 10, unit: 'mm'},
    {k: 'vf', label: 'V<sub>f</sub>', type: 'range', min: 50, max: 1200, step: 10, unit: 'mm/min'}],
    fixed: function(){ return wgFixed(['평밀링 <i>l</i><sub>c</sub> = √(d(D−d)) ≈ √(Dd)', '정면 중심 ' + wgFracHtml('D', '2'), '단측 편심 √(w(D−w)) (w < ' + wgFracHtml('D', '2') + ')']); },
    predict: {q: '지금 배치에서 정확한 진입 거리 <i>l</i><sub>c</sub> 는 커터 반지름 ' + wgFracHtml('D', '2') + ' 와 견주면?',
      opts: [wgFracHtml('D', '2') + ' 보다 작다 (현의 반쪽)', wgFracHtml('D', '2') + ' 와 같다', wgFracHtml('D', '2') + ' 보다 크다'], reset: true,
      ans: function(p){ var m = Math.max(0, Math.min(2, Math.round(p.mode))); return (m === 1 || p.cut >= p.D / 2 - 1e-9) ? 1 : 0; },
      why: function(p){ var s = wgMillApproachState(p); if(s.mode === 0) return '직각삼각형 빗변이 R = ' + wgT(s.R) + ' mm 라 정확한 <i>l</i><sub>c</sub> = √(d(D−d)) = ' + wgN(s.lc, 2) + ' mm 는 절대 ' + wgFracHtml('D', '2') + ' 를 넘지 못합니다. 근사식 √(Dd) = ' + wgN(s.lcApp, 2) + ' mm(+' + wgN(s.errPct, 1) + ' %)는 d ≪ D 에서만 쓰며, d → ' + wgFracHtml('D', '2') + ' 일 때 √2 R 까지 과대평가합니다(t = ' + wgN(s.tCut, 4) + ' min).'; if(s.mode === 1) return '정면밀링 중심 통과는 커터 중심선이 공작물 앞 끝을 먼저 만나므로 폭 w 와 무관하게 <i>l</i><sub>c</sub> = <i>l</i><sub>o</sub> = ' + wgFracHtml('D', '2') + ' = ' + wgN(s.lc, 1) + ' mm 입니다(완전 통과 t = ' + wgFracHtml(p.L + ' + ' + wgN(2 * s.lc, 1), String(p.vf)) + ' = ' + wgN(s.tCut, 4) + ' min).'; return s.eff < s.R ? '단측 편심에서 w = ' + wgT(s.eff) + ' < ' + wgFracHtml('D', '2') + ' = ' + wgT(s.R) + ' mm 이면 모서리가 먼저 닿아 <i>l</i><sub>c</sub> = √(w(D−w)) = ' + wgN(s.lc, 2) + ' mm < ' + wgFracHtml('D', '2') + ' 입니다(평밀링과 같은 피타고라스 삼각형).' : 'w = ' + wgT(s.eff) + ' ≥ ' + wgFracHtml('D', '2') + ' = ' + wgT(s.R) + ' mm 이면 커터 중심선이 공작물 안에 들어와 앞 끝이 먼저 닿으므로 <i>l</i><sub>c</sub> = ' + wgFracHtml('D', '2') + ' = ' + wgN(s.lc, 1) + ' mm 입니다.'; }}},
  'fracture-snap-compare': {draw: wgFractureSnapDraw, play: 'u', oneShot: 5200, ctl: [
    {k: 'mode', label: '재료군', type: 'select', options: ['열가소성 잔금 (섬유 순차 파단)', '열경화성·세라믹 (단칼 취성 파단)', '연성 금속 (네킹 및 45° 전단)']},
    {k: 'u', label: '인장 진행도', type: 'range', min: 0, max: 1, step: 0.005}
  ]},
  'tensile-necking-sync': {draw: function(){ return {svg: '', out: ''}; }, ctl: []},
};
function renderWidget(d){
  var w = d.widget || {};
  if(w.kind === 'tensile-necking-sync') return renderTensileNeckingSync(d);
  var spec = WIDGET_KINDS[w.kind];
  if(!spec){ console.error('[위젯] 모르는 kind — ' + w.kind + ' (' + d.id + ')'); return ''; }
  var p = {}; Object.keys(w.params || {}).forEach(function(k){ p[k] = Number(w.params[k]); });
  if(w.kind === 'euler-steps' && !(isFinite(p.h) && p.h > 0)) p.h = 0.25;
  WIDGET_BY_ID[d.id] = {kind: w.kind, p: p, play: null, wantPlay: false, userPaused: true};
  function val(f){ return typeof f === 'function' ? f(p) : f; }
  var ctl = spec.ctl.map(function(c){
    if(c.type === 'select') return '<label class="wg-ctl"><span class="wg-cl">' + c.label + '</span><select data-k="' + c.k + '">' + c.options.map(function(o, j){ return '<option value="' + j + '"' + (j === p[c.k] ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></label>';
    if(c.type === 'check') return '<label class="wg-ctl"><input type="checkbox" data-k="' + c.k + '"' + (p[c.k] ? ' checked' : '') + '><span class="wg-cl">' + c.label + '</span></label>';
    var attrs = c.type === 'range' ? ' min="' + val(c.min) + '" max="' + val(c.max) + '" step="' + val(c.step) + '"' :
      ' step="any"' + (c.min != null ? ' min="' + val(c.min) + '" max="' + val(c.max) + '"' : '');
    return '<label class="wg-ctl"><span class="wg-cl">' + c.label + '</span><input type="' + c.type + '" data-k="' + c.k + '"' + attrs + ' value="' + p[c.k] + '">' +
      (c.type === 'range' ? '<output class="wg-val" data-k="' + c.k + '">' + p[c.k] + '</output>' : '') + (c.unit ? '<span class="wg-u">' + c.unit + '</span>' : '') + '</label>';
  }).join('');
  setTimeout(function(){ var box = document.getElementById(d.id); if(box) wgUpdate(box); }, 0);
  var pr = spec.predict;
  if(pr) p.rev = 0;   // 예측을 고르기 전(0) · 뒤(1) — 선언 param 이 아니라 그리는 쪽만 읽는 내부 값
  return '<div id="' + esc(d.id) + '" class="diagram-box wg wg-host" data-widget="' + esc(w.kind) + '"' + (pr ? ' data-pred-rev="0"' : '') + '>' +
    '<div class="diagram-kind">만져 보기</div>' +
    (pr ? '<div class="wg-pred" role="group" aria-label="먼저 예측"><span class="wg-pq">먼저 예측 — ' + pr.q + '</span>' +
      pr.opts.map(function(o, j){ return '<button type="button" class="wg-pick" data-pick="' + j + '" aria-pressed="false">' + o + '</button>'; }).join('') + '</div>' +
      '<div class="wg-pa" role="status" hidden></div>' : '') +
    '<div class="wg-ctls">' + (spec.play ? '<button type="button" class="motion-play wg-play" aria-pressed="false">재생</button>' : '') + ctl + (spec.fixed ? '<span class="wg-fixed">' + spec.fixed(p) + '</span>' : '') + '</div>' +
    '<div class="wg-note" role="status" hidden></div>' +
    '<div class="wg-fig"></div><div class="wg-outs"></div>' +
    (w.caption ? '<div class="wg-cap"' + (pr ? ' hidden' : '') + '>' + wgCaptionSubs(fmtText(w.caption), spec, p) + '</div>' : '') + '</div>';
}
// 설명문이 결과 칸 이름을 평문으로 부르면(「RA」「θp1」) 결과 칸의 첨자 꼴(R_A · θ_p1)로 바꿔 쓴다 — 칸 이름 표(결과 라벨)가 정본이라
//   위젯마다 데이터를 고치지 않아도 같은 글자로 읽힌다(2층 QA 2026-11-23). 영문자 · 숫자에 붙은 부분 일치는 건드리지 않는다.
function wgCaptionSubs(html, spec, p){
  var labels = [];
  try {
    (spec.draw(p).out.match(/<span class="wg-ok">(.*?)<\/span>/g) || []).forEach(function(m){
      var lab = m.replace(/^<span class="wg-ok">/, '').replace(/<\/span>$/, '');
      if(lab.indexOf('wg-frac') >= 0) return;
      var plain = lab.replace(/<[^>]+>/g, '');
      if(lab.indexOf('<sub>') >= 0 && /^[^\s<>]{2,}$/.test(plain)) labels.push({plain: plain, lab: lab});
    });
  } catch(err) { return html; }
  labels.sort(function(a, b){ return b.plain.length - a.plain.length; });
  labels.forEach(function(l){
    var rx = new RegExp('(^|[^A-Za-z0-9_>\\u03B1-\\u03C9])' + l.plain.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9_\\u03B1-\\u03C9])', 'g');
    html = html.replace(rx, function(m0, pre){ return pre + l.lab; });
  });
  return html;
}
// 입력이 비었거나 숫자가 아니면 이전 결과를 지우고 이유를 보인다 · 선언한 끝값을 넘으면 끝값으로 맞추고 알린다(2층 QA 2026-11-23:
//   칸을 비워도 앞 결과가 남고, ε/D −5 가 말없이 0 으로 고정됐다). 끝값 없는 수 칸의 절댓값 한도 1e6 은 재료 응력 MPa · 각도에서
//   실제로 나올 수 없는 크기라 고른 값이다(잰 값 아님).
var WG_ABS_LIMIT = 1e6;
function wgNote(box, text){
  var n = box.querySelector('.wg-note'); if(!n) return;
  n.textContent = text || ''; n.hidden = !text;
}
function wgInputHandle(box, inp){
  var st = WIDGET_BY_ID[box.id]; if(!st) return;
  st.bad = st.bad || {};
  var k = inp.getAttribute('data-k'), lab = inp.closest('label'), name = lab && lab.querySelector('.wg-cl') ? lab.querySelector('.wg-cl').textContent : k;
  var raw = inp.type === 'checkbox' ? (inp.checked ? '1' : '0') : inp.value, v = Number(raw);   // 체크칸은 0 / 1
  if(raw === '' || !isFinite(v)){
    st.bad[k] = (inp.validity && inp.validity.badInput) ? name + ' 에는 숫자만 쓸 수 있습니다' : name + ' 값을 입력하세요';
    wgUpdate(box);
    return;
  }
  delete st.bad[k];
  var note = '';
  var lo = inp.min ? Number(inp.min) : -WG_ABS_LIMIT, hi = inp.max ? Number(inp.max) : WG_ABS_LIMIT;   // 선택 · 체크칸은 min · max 가 없다
  if(v < lo || v > hi){
    v = Math.max(lo, Math.min(hi, v));
    inp.value = v;
    note = name + ' 은 ' + wgN(lo, lo % 1 ? 2 : 0) + ' ~ ' + wgN(hi, hi % 1 ? 2 : 0) + ' 안에서만 계산해 값을 맞췄습니다';
  }
  st.p[k] = v;
  wgUpdate(box);
  if(note && !Object.keys(st.bad).length) wgNote(box, note);
}
function wgUpdate(box){
  var st = WIDGET_BY_ID[box.id]; if(!st) return;
  if(st.kind === 'einstein-solid' && st.p.qA > st.p.q) st.p.qA = st.p.q;
  var r = WIDGET_KINDS[st.kind].draw(st.p), fig = box.querySelector('.wg-fig');
  var ae = document.activeElement, focusAt = ae && fig.contains(ae) && ae.classList && ae.classList.contains('wg-drag') ? Array.prototype.indexOf.call(fig.querySelectorAll('.wg-drag'), ae) : -1;
  fig.innerHTML = r.svg;
  wgDragA11y(box, st, focusAt);   // 그림을 통째로 다시 그리므로 손잡이 접근성 속성 · 포커스는 그릴 때마다 다시 단다
  if(typeof markSvgMath === 'function') markSvgMath(fig);
  var vm = /viewBox\s*=\s*["']\s*[-\d.eE]+[\s,]+[-\d.eE]+[\s,]+([\d.eE]+)/.exec(r.svg || '');
  if(vm && Number(vm[1]) > 0) box.style.setProperty('--wg-fig-w', Math.min(640, Math.round(Number(vm[1]))) + 'px');
  var badMsgs = Object.keys(st.bad || {}).map(function(k){ return st.bad[k]; });
  var hide = WIDGET_KINDS[st.kind].predict && !st.p.rev;   // 「먼저 예측」 위젯은 고르기 전에 결과 칸과 하단 해설을 닫아 둔다(답을 먼저 보면 예측이 안 된다)
  if(WIDGET_KINDS[st.kind].predict){
    if(box.setAttribute) box.setAttribute('data-pred-rev', hide ? '0' : '1');
    var capEl = box.querySelector('.wg-cap');
    if(capEl) capEl.hidden = !!hide;
  }
  box.querySelector('.wg-outs').innerHTML = badMsgs.length ? '' : hide ? '<span class="wg-o wg-ok">위에서 예측을 고르면 값이 열립니다</span>' : r.out;   // 입력이 틀린 동안은 앞 결과를 남기지 않는다
  if(st.kind === 'einstein-solid'){ var qInp = box.querySelector('input[type=range][data-k="qA"]'); if(qInp) qInp.max = String(st.p.q); }
  wgNote(box, badMsgs.join('; '));
  box.querySelectorAll('input[type=range][data-k], select[data-k], input[type=checkbox][data-k]').forEach(function(i){   // 끌기 · 재생으로 바뀐 값을 칸에 맞춘다(손으로 만지는 칸은 건드리지 않는다)
    var pv = st.p[i.getAttribute('data-k')];
    if(pv == null || document.activeElement === i) return;
    if(i.type === 'checkbox') i.checked = !!pv; else i.value = pv;
  });
  box.querySelectorAll('output.wg-val').forEach(function(o){ var v = st.p[o.getAttribute('data-k')]; o.textContent = Math.abs(v) >= 100 ? wgN(v, 0) : wgN(v, 2).replace(/\.?0+$/, ''); });
}
// 「재생」 — 그 위젯의 슬라이더 하나를 끝에서 끝으로 왕복시킨다. 다시 누르거나 슬라이더를 손으로 잡으면 멈추고, 그 뒤로는 저절로 다시 돌지 않는다.
function wgStop(box){
  var st = WIDGET_BY_ID[box.id]; if(!st || !st.play) return;
  cancelAnimationFrame(st.play.raf); st.play = null;
  var b = box.querySelector('.wg-play'); if(b){ b.textContent = '재생'; b.setAttribute('aria-pressed', 'false'); }
}
function wgStart(box){
  var st = WIDGET_BY_ID[box.id], spec = st && WIDGET_KINDS[st.kind], k = spec && spec.play, inp = k && box.querySelector('input[data-k="' + k + '"]');
  if(!inp) return;
  st.wantPlay = true; st.userPaused = false;
  var lo = Number(inp.min), hi = Number(inp.max), step = Number(inp.step) || 0, span = hi - lo || 1;
  var oneShotMs = Number(spec.oneShot) || 0;
  if(oneShotMs > 0 && st.p[k] >= hi - (step > 0 ? step : 0.01)){
    st.p[k] = lo; inp.value = lo;
  }
  var dur = oneShotMs > 0 ? oneShotMs : (WIDGET_PLAY_MS / 2);
  var start = performance.now() - (st.p[k] - lo) / span * dur;   // 지금 값에서 이어 간다(비가역 oneShot 끝이면 위에서 lo로 되감음)
  st.play = {raf: 0};
  var b = box.querySelector('.wg-play'); b.textContent = '멈춤'; b.setAttribute('aria-pressed', 'true');
  function tick(now){
    if(!st.play) return;
    if(!document.body.contains(box)){ st.play = null; return; }
    if(oneShotMs > 0){
      var f1 = (now - start) / dur;
      if(f1 >= 1){
        inp.value = hi; st.p[k] = Number(hi);
        wgUpdate(box);
        st.wantPlay = false;
        wgStop(box);
        return;
      }
      var v1 = lo + span * Math.max(0, f1);
      if(step > 0) v1 = lo + Math.round((v1 - lo) / step) * step;
      v1 = Math.min(hi, Math.max(lo, v1));
      inp.value = v1; st.p[k] = Number(inp.value);
      wgUpdate(box);
      st.play.raf = requestAnimationFrame(tick);
      return;
    }
    var ph = ((now - start) / dur) % 2, f = ph < 1 ? ph : 2 - ph, v = lo + span * f;
    if(step > 0) v = lo + Math.round((v - lo) / step) * step;
    v = Math.min(hi, Math.max(lo, v));
    inp.value = v; st.p[k] = Number(inp.value);
    wgUpdate(box);
    st.play.raf = requestAnimationFrame(tick);
  }
  st.play.raf = requestAnimationFrame(tick);
}

// Beat 스크롤 연동용 위젯 프리셋 진입점(명세 20절)
var _FRAC_SNAP_PRESETS = {
  crazing: {mode: 0, u: 0.54},
  brittle: {mode: 1, u: 0.34},
  ductile: {mode: 2, u: 0.74}
};
window.setWidgetPreset = function(box, preset){
  if(!box || !preset) return;
  var st = WIDGET_BY_ID[box.id];
  if(!st || st.play) return;
  var map = (st.kind === 'fracture-snap-compare') ? _FRAC_SNAP_PRESETS[String(preset)] : null;
  if(!map && typeof preset === 'object') map = preset;
  if(!map) return;
  var changed = false;
  Object.keys(map).forEach(function(k){
    if(st.p[k] !== map[k]){ st.p[k] = map[k]; changed = true; }
  });
  if(changed) wgUpdate(box);
};

// ── 파단 동역학 3종 실시간 대조 위젯 (`fracture-snap-compare`, 기계재료 ch09 9.1절, 명세 20절) ──
//   등속 왕복 슬라이더가 아니라 재료군별 시간 속도 대비(잔금 섬유 뚜두둑 계단 파단 vs 취성 u=0.30 즉각 벽개 낙하 vs 연성 네킹·동공·45° 전단)와
//   흡수 변형 에너지 면적(∫ σ du)을 좌우 동기화로 보여 준다.
var _CRAZE_SNAP_U = [0.89, 0.83, 0.76, 0.68, 0.59, 0.50, 0.41, 0.32];

function wgFractureStressAt(mode, u){
  var x = Math.max(0, Math.min(1, Number(u) || 0));
  if(mode === 1){
    // 고가교 열경화성·세라믹 취성: 예고 변형 없이 가파르게 치솟다가 u = 0.30 한 순간에 0으로 절벽 낙하
    if(x < 0.30) return (x / 0.30) * 92;
    if(x < 0.312) return 92 * (1 - (x - 0.30) / 0.012);
    return 0;
  }
  if(mode === 2){
    // 연성 금속: 탄성(0~0.07) -> 가공경화 TS(0.36, 82 MPa) -> 국부 네킹·동공 합체 완만 하강(0.36~0.70) -> 45° 전단 입술 파단(0.86)
    if(x <= 0.07) return (x / 0.07) * 54;
    if(x <= 0.36){
      var s = (x - 0.07) / 0.29;
      return 54 + 28 * (1 - Math.pow(1 - s, 2.2));
    }
    if(x <= 0.70){
      var sn = (x - 0.36) / 0.34;
      return 82 - 20 * Math.pow(sn, 1.55);
    }
    if(x < 0.86){
      var sf = (x - 0.70) / 0.16;
      return 62 * (1 - Math.pow(sf, 1.8));
    }
    return 0;
  }
  // mode === 0: 유리질 열가소성 잔금(PMMA / PC) — 탄성 상승 후 u = 0.18 에서 연속 전환하여 8가닥 섬유 가교가 균열 끝부터 순차 톱니 하강
  if(x <= 0.18) return (x / 0.18) * 64;
  var intact = 0, justStretch = 0;
  for(var i = 0; i < 8; i++){
    if(x < _CRAZE_SNAP_U[i]){
      intact++;
      justStretch += (x - 0.18) / (_CRAZE_SNAP_U[i] - 0.16);
    }
  }
  if(!intact) return 0;
  var basePerFib = 8.0;
  var sawPull = Math.min(1.18, 1.00 + 0.18 * (justStretch / intact));
  return Math.min(68, intact * basePerFib * sawPull);
}

function wgFractureEnergyAt(mode, u){
  var lim = Math.max(0, Math.min(1, Number(u) || 0));
  if(lim <= 0) return 0;
  var du = 0.002, n = Math.floor(lim / du), area = 0;
  for(var i = 0; i < n; i++){
    var u0 = i * du, u1 = (i + 1) * du;
    area += 0.5 * (wgFractureStressAt(mode, u0) + wgFractureStressAt(mode, u1)) * du;
  }
  var rem = lim - n * du;
  if(rem > 1e-12) area += 0.5 * (wgFractureStressAt(mode, n * du) + wgFractureStressAt(mode, lim)) * rem;
  return area / 14.352; // 세라믹(mode 1) 완전 파단 면적(= 14.352) 대비 상대 인성 지수(정규화, 취성 완파 = 1.00×)
}

function wgFractureSnapDraw(p){
  var mode = Math.max(0, Math.min(2, Math.round(Number(p.mode) || 0)));
  var u = Math.max(0, Math.min(1, isFinite(Number(p.u)) ? Number(p.u) : 0.54));
  var sig = wgFractureStressAt(mode, u);
  var energy = wgFractureEnergyAt(mode, u);
  var out = [];
  out.push('<svg viewBox="0 0 680 316" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="재료군별 파단 동역학과 응력-변위 에너지 면적 실시간 대조">');

  // 좌측 시편 무대 배경 (x: 14..338, y: 14..302) — 테마 변수로 다크모드 대응
  out.push('<rect x="14" y="14" width="324" height="288" rx="10" fill="var(--paper-alt)" stroke="var(--line)" stroke-width="1.3"/>');

  var phaseTitle = '', subNote = '', statusBadge = '';
  if(mode === 0){
    // ── Mode 0: 열가소성 잔금(섬유 가교 8가닥 우측 균열선단부터 뚜두둑 순차 파단) ──
    var brokenCnt = 0, lastSnapIdx = -1;
    for(var fi = 7; fi >= 0; fi--){
      if(u >= _CRAZE_SNAP_U[fi]){
        brokenCnt++;
        if(u - _CRAZE_SNAP_U[fi] < 0.055) lastSnapIdx = fi;
      }
    }
    var intactCnt = 8 - brokenCnt;
    var crazeHalfGap = u < 0.18 ? (1.5 + u * 16) : (intactCnt > 0 ? (4.4 + (u - 0.18) * 34) : (29 + (u - 0.89) * 95));
    var topY = Math.round((132 - crazeHalfGap * 0.55) * 10) / 10;
    var botY = Math.round((168 + crazeHalfGap * 0.55) * 10) / 10;
    phaseTitle = '열가소성 잔금 — 섬유 가교 순차 파단';
    statusBadge = intactCnt === 8 ? (u < 0.18 ? '탄성 변형' : '잔금 섬유 8가닥 지탱') : (intactCnt > 0 ? ('뚜두둑 순차 파단 (' + intactCnt + '가닥 지탱)') : '전 섬유 파단 완료');
    subNote = intactCnt > 0 ? '섬유 가교가 양 벽을 붙들어 에너지를 흡수합니다' : '섬유가 차례로 끊어진 뒤에야 완전 파단됩니다';

    out.push('<text x="176" y="36" text-anchor="middle" font-size="14.5" font-weight="700" fill="var(--ink)">' + phaseTitle + '</text>');
    // 상·하 벌크 블록
    out.push('<rect x="44" y="' + (topY - 38).toFixed(1) + '" width="260" height="38" rx="3" fill="var(--tok-p-bg)" stroke="var(--ink)" stroke-width="1.8"/>');
    out.push('<rect x="44" y="' + botY.toFixed(1) + '" width="260" height="38" rx="3" fill="var(--tok-p-bg)" stroke="var(--ink)" stroke-width="1.8"/>');

    // 인장 화살표 (하중 살아 있는 동안만 크게)
    if(sig > 1){
      var aLen = 12 + (sig / 92) * 16;
      var ty0 = topY - 43, ty1 = ty0 - aLen;
      var by0 = botY + 43, by1 = by0 + aLen;
      out.push('<line x1="174" y1="' + ty0.toFixed(1) + '" x2="174" y2="' + (ty1 + 7).toFixed(1) + '" stroke="var(--tok-r)" stroke-width="2.3"/>');
      out.push('<path d="M174 ' + ty1.toFixed(1) + ' L169.5 ' + (ty1 + 7.5).toFixed(1) + ' L178.5 ' + (ty1 + 7.5).toFixed(1) + ' Z" fill="var(--tok-r)"/>');
      out.push('<line x1="174" y1="' + by0.toFixed(1) + '" x2="174" y2="' + (by1 - 7).toFixed(1) + '" stroke="var(--tok-r)" stroke-width="2.3"/>');
      out.push('<path d="M174 ' + by1.toFixed(1) + ' L169.5 ' + (by1 - 7.5).toFixed(1) + ' L178.5 ' + (by1 - 7.5).toFixed(1) + ' Z" fill="var(--tok-r)"/>');
    }

    // 8가닥 섬유 가교(x = 58 .. 212) + 우측 초기 노치/열린 균열(x = 224 .. 304)
    for(var k = 0; k < 8; k++){
      var fx = 58 + k * 22;
      var isBroken = u >= _CRAZE_SNAP_U[k];
      if(!isBroken){
        var sw = Math.max(1.3, 3.3 - (u * 1.7));
        if(u >= 0.18){
          out.push('<line x1="' + fx + '" y1="' + topY.toFixed(1) + '" x2="' + fx + '" y2="' + botY.toFixed(1) + '" stroke="var(--tok-p)" stroke-width="' + sw.toFixed(2) + '" stroke-linecap="round"/>');
          if(k < 7 && u < _CRAZE_SNAP_U[k + 1]){
            var midY = 0.5 * (topY + botY), ry = Math.max(2.5, Math.min(11, (botY - topY) * 0.28));
            out.push('<ellipse cx="' + (fx + 11) + '" cy="' + midY.toFixed(1) + '" rx="3.8" ry="' + ry.toFixed(1) + '" fill="var(--paper)" stroke="var(--sub)" stroke-width="1"/>');
          }
        } else {
          out.push('<line x1="' + fx + '" y1="' + topY.toFixed(1) + '" x2="' + fx + '" y2="' + botY.toFixed(1) + '" stroke="var(--line-strong)" stroke-width="3.2"/>');
        }
      } else {
        // 끊어져 위아래 벽으로 탄성 수축한 그루터기(recoil stubs)
        var dt = Math.min(1, (u - _CRAZE_SNAP_U[k]) / 0.06);
        var stubLen = Math.max(3.5, (1 - 0.62 * dt) * 10);
        out.push('<line x1="' + fx + '" y1="' + topY.toFixed(1) + '" x2="' + fx + '" y2="' + (topY + stubLen).toFixed(1) + '" stroke="var(--sub)" stroke-width="2.1" stroke-linecap="round"/>');
        out.push('<line x1="' + fx + '" y1="' + botY.toFixed(1) + '" x2="' + fx + '" y2="' + (botY - stubLen).toFixed(1) + '" stroke="var(--sub)" stroke-width="2.1" stroke-linecap="round"/>');
        if(k === lastSnapIdx){
          var pulseR = 5 + dt * 11, midYp = 0.5 * (topY + botY);
          out.push('<circle cx="' + fx + '" cy="' + midYp.toFixed(1) + '" r="' + pulseR.toFixed(1) + '" fill="none" stroke="var(--tok-lam)" stroke-width="2" stroke-opacity="' + (1 - 0.7 * dt).toFixed(2) + '"/>');
          out.push('<text x="' + fx + '" y="' + (midYp + 4).toFixed(1) + '" text-anchor="middle" font-size="13" font-weight="700" fill="var(--tok-lam)">툭!</text>');
        }
      }
    }
    // 균열 선단 표시 점선
    var crackTipX = intactCnt > 0 ? (58 + (intactCnt - 1) * 22 + 12) : 44;
    if(intactCnt > 0 && u >= 0.18){
      out.push('<line x1="' + crackTipX + '" y1="' + (topY + 2).toFixed(1) + '" x2="' + crackTipX + '" y2="' + (botY - 2).toFixed(1) + '" stroke="var(--tok-lam)" stroke-width="1.3" stroke-dasharray="3 3"/>');
    }
    out.push('<text x="176" y="268" text-anchor="middle" font-size="13.5" font-weight="700" fill="var(--accent)">' + statusBadge + '</text>');
    out.push('<text x="176" y="290" text-anchor="middle" font-size="13" fill="var(--sub)">' + subNote + '</text>');
  } else if(mode === 1){
    // ── Mode 1: 고가교 열경화성·세라믹 취성 (변형 예고 0 -> u=0.30 즉각 벽개 단칼 파단 + 탄성 반동) ──
    var snapped = u >= 0.30;
    var recoil = !snapped ? (u * 3.2) : (26 + Math.min(24, (u - 0.30) * 52));
    var bTopY = 148 - recoil * 0.5, bBotY = 152 + recoil * 0.5;
    phaseTitle = '열경화성·세라믹 — 예고 없는 취성 파단';
    statusBadge = !snapped ? '탄성 응력 집중 (소성 예고 없음)' : '임계 도달 즉시 전체 단면 벽개 파단!';
    subNote = !snapped ? '사슬 가교가 뻣뻣해 잔금 섬유가 전혀 안 생깁니다' : '한 순간에 두 동강 나며 하중이 0으로 수직 낙하합니다';

    out.push('<text x="176" y="36" text-anchor="middle" font-size="14.5" font-weight="700" fill="var(--ink)">' + phaseTitle + '</text>');
    if(!snapped){
      // 하나로 붙어 있는 시편 + 우측 예리한 노치 + 붉은 응력 집중원
      out.push('<path d="M54 ' + (bTopY - 40).toFixed(1) + ' L296 ' + (bTopY - 40).toFixed(1) + ' L296 ' + (bTopY - 3).toFixed(1) + ' L258 150 L296 ' + (bBotY + 3).toFixed(1) + ' L296 ' + (bBotY + 40).toFixed(1) + ' L54 ' + (bBotY + 40).toFixed(1) + ' Z" fill="var(--tok-p-bg)" stroke="var(--ink)" stroke-width="1.8"/>');
      var glowR = 4 + (u / 0.30) * 14;
      out.push('<circle cx="258" cy="150" r="' + glowR.toFixed(1) + '" fill="var(--tok-lam)" fill-opacity="' + (0.14 + 0.34 * (u / 0.30)).toFixed(2) + '" stroke="var(--tok-lam)" stroke-width="1.4"/>');
      var aL = 12 + (sig / 92) * 18;
      out.push('<line x1="174" y1="' + (bTopY - 45).toFixed(1) + '" x2="174" y2="' + (bTopY - 45 - aL + 7).toFixed(1) + '" stroke="var(--tok-lam)" stroke-width="2.5"/>');
      out.push('<path d="M174 ' + (bTopY - 45 - aL).toFixed(1) + ' L169.5 ' + (bTopY - 37.5 - aL).toFixed(1) + ' L178.5 ' + (bTopY - 37.5 - aL).toFixed(1) + ' Z" fill="var(--tok-lam)"/>');
      out.push('<line x1="174" y1="' + (bBotY + 45).toFixed(1) + '" x2="174" y2="' + (bBotY + 45 + aL - 7).toFixed(1) + '" stroke="var(--tok-lam)" stroke-width="2.5"/>');
      out.push('<path d="M174 ' + (bBotY + 45 + aL).toFixed(1) + ' L169.5 ' + (bBotY + 37.5 + aL).toFixed(1) + ' L178.5 ' + (bBotY + 37.5 + aL).toFixed(1) + ' Z" fill="var(--tok-lam)"/>');
    } else {
      // 평탄 벽개면으로 완전히 두 동강 난 상·하 블록
      out.push('<rect x="54" y="' + (bTopY - 40).toFixed(1) + '" width="242" height="40" rx="2" fill="var(--tok-p-bg)" stroke="var(--ink)" stroke-width="1.8"/>');
      out.push('<rect x="54" y="' + bBotY.toFixed(1) + '" width="242" height="40" rx="2" fill="var(--tok-p-bg)" stroke="var(--ink)" stroke-width="1.8"/>');
      if(u - 0.30 < 0.06){
        out.push('<line x1="50" y1="150" x2="88" y2="150" stroke="var(--tok-lam)" stroke-width="2.4" stroke-dasharray="5 3"/>');
        out.push('<line x1="264" y1="150" x2="300" y2="150" stroke="var(--tok-lam)" stroke-width="2.4" stroke-dasharray="5 3"/>');
        out.push('<text x="176" y="155" text-anchor="middle" font-size="14" font-weight="700" fill="var(--tok-lam)">쩍! 순식간에 전 단면 벽개</text>');
      } else {
        out.push('<text x="176" y="154" text-anchor="middle" font-size="13" font-weight="700" fill="var(--tok-lam)">평탄 벽개 파면 (소성 변형 0)</text>');
      }
    }
    out.push('<text x="176" y="268" text-anchor="middle" font-size="13.5" font-weight="700" fill="var(--tok-lam)">' + statusBadge + '</text>');
    out.push('<text x="176" y="290" text-anchor="middle" font-size="13" fill="var(--sub)">' + subNote + '</text>');
  } else {
    // ── Mode 2: 연성 금속 (균일 연신 -> 국부 네킹 -> 동공 합체 -> 45° 전단 입술 컵-원뿔 파단) ──
    var dFrac = u >= 0.86;
    var elong = Math.min(0.86, u) * 24;
    var neckIn = u <= 0.36 ? (u * 5) : (1.8 + Math.pow((Math.min(0.86, u) - 0.36) / 0.50, 1.25) * 18);
    var xL = 138, xR = 214, yTop = 76 - elong * 0.45, yBot = 224 + elong * 0.45;
    phaseTitle = '연성 금속 — 네킹, 동공 합체 및 45° 전단';
    statusBadge = u <= 0.36 ? '균일 소성 연신 (가공 경화)' : (!dFrac ? (u < 0.68 ? '국부 네킹 및 미세 동공 합체' : '바깥 테두리 45° 전단 입술 진행') : '컵-원뿔 파단 완료');
    subNote = '잘록해지는 긴 예고 뒤에 큰 에너지를 흡수하며 끊어집니다';

    out.push('<text x="176" y="36" text-anchor="middle" font-size="14.5" font-weight="700" fill="var(--ink)">' + phaseTitle + '</text>');
    if(!dFrac){
      var wL = xL + neckIn, wR = xR - neckIn;
      out.push('<path d="M' + xL + ' ' + yTop.toFixed(1) + ' L' + xR + ' ' + yTop.toFixed(1) + ' L' + xR + ' 118 Q' + wR.toFixed(1) + ' 150 ' + xR + ' 182 L' + xR + ' ' + yBot.toFixed(1) + ' L' + xL + ' ' + yBot.toFixed(1) + ' L' + xL + ' 182 Q' + wL.toFixed(1) + ' 150 ' + xL + ' 118 Z" fill="var(--tok-p-bg)" stroke="var(--ink)" stroke-width="1.8"/>');
      if(u > 0.38 && u < 0.60){
        var vr = 2.2 + ((u - 0.38) / 0.22) * 3.8;
        out.push('<circle cx="164" cy="150" r="' + vr.toFixed(1) + '" fill="var(--paper)" stroke="var(--tok-r)" stroke-width="1.4"/>');
        out.push('<circle cx="176" cy="148" r="' + (vr * 1.15).toFixed(1) + '" fill="var(--paper)" stroke="var(--tok-r)" stroke-width="1.4"/>');
        out.push('<circle cx="188" cy="151" r="' + vr.toFixed(1) + '" fill="var(--paper)" stroke="var(--tok-r)" stroke-width="1.4"/>');
      } else if(u >= 0.60){
        var rxC = 11 + ((u - 0.60) / 0.26) * ((wR - wL) * 0.42 - 11);
        out.push('<ellipse cx="176" cy="150" rx="' + Math.max(8, rxC).toFixed(1) + '" ry="4.8" fill="var(--paper)" stroke="var(--tok-r)" stroke-width="1.7"/>');
      }
      var aLd = 10 + (sig / 92) * 15;
      out.push('<line x1="176" y1="' + (yTop - 4).toFixed(1) + '" x2="176" y2="' + (yTop - 4 - aLd + 7).toFixed(1) + '" stroke="var(--accent)" stroke-width="2.3"/>');
      out.push('<path d="M176 ' + (yTop - 4 - aLd).toFixed(1) + ' L171.5 ' + (yTop + 3.5 - aLd).toFixed(1) + ' L180.5 ' + (yTop + 3.5 - aLd).toFixed(1) + ' Z" fill="var(--accent)"/>');
      out.push('<line x1="176" y1="' + (yBot + 4).toFixed(1) + '" x2="176" y2="' + (yBot + 4 + aLd - 7).toFixed(1) + '" stroke="var(--accent)" stroke-width="2.3"/>');
      out.push('<path d="M176 ' + (yBot + 4 + aLd).toFixed(1) + ' L171.5 ' + (yBot - 3.5 + aLd).toFixed(1) + ' L180.5 ' + (yBot - 3.5 + aLd).toFixed(1) + ' Z" fill="var(--accent)"/>');
    } else {
      // 정확한 45° 전단 입술(dx = 13, dy = 13)을 가진 컵-원뿔 분리 형상
      var sep = 6 + (u - 0.86) * 65;
      var wL2 = xL + 15, wR2 = xR - 15, lip = 13;
      var cTopY = 142 - sep * 0.5, cBotY = 158 + sep * 0.5;
      out.push('<path d="M' + xL + ' 66 L' + xR + ' 66 L' + xR + ' 112 L' + wR2 + ' ' + (cTopY - lip).toFixed(1) + ' L' + (wR2 - lip) + ' ' + cTopY.toFixed(1) + ' L' + (wL2 + lip) + ' ' + cTopY.toFixed(1) + ' L' + wL2 + ' ' + (cTopY - lip).toFixed(1) + ' L' + xL + ' 112 Z" fill="var(--tok-p-bg)" stroke="var(--ink)" stroke-width="1.8"/>');
      out.push('<path d="M' + wL2 + ' ' + (cBotY - lip).toFixed(1) + ' L' + (wL2 + lip) + ' ' + cBotY.toFixed(1) + ' L' + (wR2 - lip) + ' ' + cBotY.toFixed(1) + ' L' + wR2 + ' ' + (cBotY - lip).toFixed(1) + ' L' + xR + ' 188 L' + xR + ' 234 L' + xL + ' 234 L' + xL + ' 188 Z" fill="var(--tok-p-bg)" stroke="var(--ink)" stroke-width="1.8"/>');
      out.push('<text x="' + (wR2 + 12) + '" y="' + cTopY.toFixed(1) + '" font-size="13" font-weight="700" fill="var(--tok-r)">45° 전단 입술</text>');
    }
    out.push('<text x="176" y="268" text-anchor="middle" font-size="13.5" font-weight="700" fill="var(--accent)">' + statusBadge + '</text>');
    out.push('<text x="176" y="290" text-anchor="middle" font-size="13" fill="var(--sub)">' + subNote + '</text>');
  }

  // 우측 응력-변위 곡선 및 흡수 에너지 면적(정규화 상대 인성) 패널 (x: 352..666, y: 14..302)
  out.push('<rect x="352" y="14" width="314" height="288" rx="10" fill="var(--paper)" stroke="var(--line)" stroke-width="1.3"/>');
  out.push('<text x="509" y="36" text-anchor="middle" font-size="14.5" font-weight="700" fill="var(--ink)">응력-진행도 곡선과 상대 흡수 에너지</text>');

  var gx0 = 398, gx1 = 646, gy0 = 246, gy1 = 62, gw = gx1 - gx0, gh = gy0 - gy1;
  var ghostColors = ['var(--tok-p)', 'var(--tok-lam)', 'var(--accent)'];
  for(var gm = 0; gm < 3; gm++){
    if(gm === mode) continue;
    var gPts = [];
    for(var gi = 0; gi <= 100; gi++){
      var gu = gi / 100, gs = wgFractureStressAt(gm, gu);
      gPts.push((gx0 + gu * gw).toFixed(1) + ',' + (gy0 - (gs / 100) * gh).toFixed(1));
    }
    out.push('<polyline points="' + gPts.join(' ') + '" fill="none" stroke="' + ghostColors[gm] + '" stroke-width="1.3" stroke-opacity="0.34" stroke-dasharray="4 3"/>');
  }

  var activeCol = ghostColors[mode];
  var livePts = [], areaPts = [gx0.toFixed(1) + ',' + gy0.toFixed(1)];
  var nSeg = Math.max(2, Math.round(u * 120));
  for(var si = 0; si <= nSeg; si++){
    var su = (u * si) / nSeg;
    var ss = wgFractureStressAt(mode, su);
    var px = (gx0 + su * gw).toFixed(1), py = (gy0 - (ss / 100) * gh).toFixed(1);
    livePts.push(px + ',' + py);
    areaPts.push(px + ',' + py);
  }
  areaPts.push((gx0 + u * gw).toFixed(1) + ',' + gy0.toFixed(1));
  if(u > 0.005){
    out.push('<polygon points="' + areaPts.join(' ') + '" fill="' + activeCol + '" fill-opacity="0.18"/>');
    out.push('<polyline points="' + livePts.join(' ') + '" fill="none" stroke="' + activeCol + '" stroke-width="2.6" stroke-linejoin="round"/>');
  }
  out.push('<line x1="' + gx0 + '" y1="' + gy0 + '" x2="' + gx1 + '" y2="' + gy0 + '" stroke="var(--ink)" stroke-width="1.6"/>');
  out.push('<line x1="' + gx0 + '" y1="' + gy0 + '" x2="' + gx0 + '" y2="' + gy1 + '" stroke="var(--ink)" stroke-width="1.6"/>');
  var curX = gx0 + u * gw, curY = gy0 - (sig / 100) * gh;
  out.push('<circle cx="' + curX.toFixed(1) + '" cy="' + curY.toFixed(1) + '" r="5" fill="' + activeCol + '" stroke="var(--paper)" stroke-width="1.8"/>');

  out.push('<text x="' + gx0 + '" y="55" font-size="13" font-weight="700" fill="var(--sub)">상대 응력 σ (MPa, 모식)</text>');
  out.push('<text x="' + ((gx0 + gx1) / 2) + '" y="270" text-anchor="middle" font-size="13" font-weight="700" fill="var(--sub)">인장 진행도 u (무차원 척도)</text>');
  out.push('<text x="509" y="291" text-anchor="middle" font-size="13.5" font-weight="700" fill="' + activeCol + '">색칠된 면적 = 취성 완파(1.00×) 대비 상대 에너지</text>');
  out.push('</svg>');

  var modeShort = mode === 0 ? '열가소성 잔금' : (mode === 1 ? '열경화성·세라믹 취성' : '연성 금속');
  return {
    svg: out.join(''),
    out: wgOut([
      ['기구', 'modeName', mode, modeShort, ''],
      ['현재 응력 σ', 'sig', sig, wgN(sig, 1), 'MPa'],
      ['상대 흡수 에너지 ' + (typeof katex !== 'undefined' ? katex.renderToString('\\int \\sigma\\,\\mathrm{d}u', {throwOnError:false}) : '(정규화 면적)'), 'energy', energy, wgN(energy, 2), '×(취성 기준)']
    ])
  };
}
document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('.wg-play'); if(!b) return;
  var box = b.closest('.wg'), st = box && WIDGET_BY_ID[box.id]; if(!st) return;
  if(st.play){ st.userPaused = true; st.wantPlay = false; wgStop(box); animPausedSet(box.id, true); } else { st.userPaused = false; wgStart(box); animPausedSet(box.id, false); }
});
// 「먼저 예측 → 공개」(2026-12-03, 조사 sr_thermal · sr_eecs 원형) — 고르면 맞음/다름과 까닭을 한 줄로 보이고 결과 칸 · 그림의 답 표시를 연다.
//   선언 predict.reset 이면 값을 바꿀 때마다 다시 닫아 새 상태를 또 묻는다(영역 고르기처럼 매번 예측할 거리가 바뀌는 위젯).
//   못 보는 것: 고르기 전에 그림 자체가 답을 얼마나 흘리는지(위젯마다 rev 로 가린 것만 가려진다).
function wgPick(box, j){
  var st = WIDGET_BY_ID[box.id], pr = st && WIDGET_KINDS[st.kind].predict; if(!pr) return;
  var a = pr.ans(st.p), ansList = Array.isArray(a) ? a : [a];
  var ok = ansList.indexOf(j) >= 0, pa = box.querySelector('.wg-pa');
  st.p.rev = 1;
  box.querySelectorAll('.wg-pick').forEach(function(b){
    var idx = Number(b.getAttribute('data-pick'));
    b.setAttribute('aria-pressed', idx === j ? 'true' : 'false');
    b.classList.remove('wg-pick-ok', 'wg-pick-ng', 'wg-pick-ans');
    if(idx === j) b.classList.add(ok ? 'wg-pick-ok' : 'wg-pick-ng');
    else if(!ok && ansList.indexOf(idx) >= 0) b.classList.add('wg-pick-ans');
  });
  if(pa){
    pa.classList.remove('wg-pa-ok', 'wg-pa-ng');
    pa.classList.add(ok ? 'wg-pa-ok' : 'wg-pa-ng');
    if(ok){
      pa.innerHTML = '<span class="wg-verdict-ok">정답</span> ' + pr.why(st.p);
    } else {
      var ansText = ansList.map(function(k){ return pr.opts[k]; }).filter(function(x){ return x != null; }).join(' / ');
      pa.innerHTML = '<span class="wg-verdict-ng">오답</span> ' + (ansText ? '<b>정답: ' + ansText + '</b> — ' : '') + pr.why(st.p);
    }
    pa.hidden = false;
  }
  wgUpdate(box);
  if(pa) wgAnnounce(pa.textContent);
}
function wgPredictReset(box){
  var st = WIDGET_BY_ID[box.id], pr = st && WIDGET_KINDS[st.kind].predict; if(!pr || !pr.reset || !st.p.rev) return;
  st.p.rev = 0;
  if(box.setAttribute) box.setAttribute('data-pred-rev', '0');
  var capEl = box.querySelector('.wg-cap');
  if(capEl) capEl.hidden = true;
  box.querySelectorAll('.wg-pick').forEach(function(b){
    b.setAttribute('aria-pressed', 'false');
    b.classList.remove('wg-pick-ok', 'wg-pick-ng', 'wg-pick-ans');
  });
  var pa = box.querySelector('.wg-pa');
  if(pa){ pa.innerHTML = ''; pa.classList.remove('wg-pa-ok', 'wg-pa-ng'); pa.hidden = true; }
}
document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('.wg-pick'); if(!b) return;
  var box = b.closest('.wg'); if(box) wgPick(box, Number(b.getAttribute('data-pick')));
});
// 점 끌기 — 위젯 그림은 조작마다 통째로 다시 그려지므로 포인터 붙잡기는 바뀌지 않는 .wg-fig 에 건다. 잡는 자리는 .wg-drag(손잡이) 뿐이라
//   그림 위 나머지에서는 폰 세로 스크롤이 그대로 된다(touch-action 은 .wg-drag 에만). 값은 슬라이더 끝값 안으로 맞추고 0.01 단위로 둔다.
var WG_DRAG = null;
// 위젯 자동 재생 — 화면에 절반 이상 들어오면 재생, 벗어나면 멈춘다(사용자 2026-12-03 「내려올 때 재생되고 스크롤 더 내려서 안 보일 때쯤 멈추게」).
//   사용자가 멈추거나 슬라이더 · 손잡이를 만졌으면(userPaused) 다시 들어와도 안 돈다. 움직임 줄이기 설정이면 걸지 않는다.
//   못 보는 것: 실제 IntersectionObserver 발화 시점(브라우저 판정 몫) · 화면보다 큰 위젯은 화면 높이의 절반을 채우면 보인 것으로 센다.
var WIDGET_SEEN = 0.5;
// 「멈춤」을 누른 그림은 장마다 기억한다(localStorage, 새로고침 · 빌드 · 다른 장에 갔다 와도) — 다시 「재생」을 누르면 지운다.
//   대상은 위젯(.wg)과 움직이는 삽화(.diagram-box) 둘 다 상자 id 로. 슬라이더 · 손잡이를 만져 멈춘 것은 그 화면에서만(기억 안 함).
//   못 보는 것: 상자 id 가 바뀐 그림은 다시 저절로 돈다.
function animPausedIds(){ try { return JSON.parse(localStorage.getItem(chapterStoragePrefix + ':pausedAnim') || '[]') || []; } catch(e){ return []; } }
function animPaused(id){ return !!id && animPausedIds().indexOf(id) >= 0; }
function animPausedSet(id, on){
  if(!id) return;
  var ids = animPausedIds().filter(function(x){ return x !== id; });
  if(on) ids.push(id);
  try { localStorage.setItem(chapterStoragePrefix + ':pausedAnim', JSON.stringify(ids)); } catch(e){}
}
function wgVisibility(box, seen){
  if(!seen && box && box.getAttribute && box.getAttribute('data-tensile-sync') === '1'){
    tensileSyncStop(box);
  }
  var st = WIDGET_BY_ID[box.id]; if(!st) return;
  // 기본 일시정지 정책(2026-12-25): 초기 진입 자동 재생 금지(wantPlay=false, userPaused=true) · 이탈 시 자동 일시정지 ·
  // 사용자가 명시적으로 재생 버튼을 눌러 켠 경우(wantPlay && !userPaused)에 한해 재진입 시 이어 재생.
  if(!seen && st.play) wgStop(box);
  else if(seen && st.wantPlay && !st.userPaused && !st.play) wgStart(box);
}
var WIDGET_IO = window.IntersectionObserver && new IntersectionObserver(function(entries){
  entries.forEach(function(en){
    var seen = !!en.isIntersecting && (en.intersectionRatio >= WIDGET_SEEN || (en.rootBounds && en.intersectionRect.height >= WIDGET_SEEN * en.rootBounds.height));
    wgVisibility(en.target, seen);
  });
}, {threshold: [0, 0.25, 0.5, 0.75, 1]});
function initWidgetPlay(scope){
  if(!WIDGET_IO || window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches || !scope || !scope.querySelectorAll) return;
  Array.prototype.forEach.call(scope.querySelectorAll('.wg'), function(box){
    if(box._wgIO || (!WIDGET_BY_ID[box.id] && box.getAttribute('data-tensile-sync') !== '1')) return;
    box._wgIO = true;
    WIDGET_IO.observe(box);
  });
}

// ── 인장 시험기 ↔ σ–ε 곡선 · 네킹 · 파단 실시간 연동 위젯 (`tensile-necking-sync`, 기계재료 ch07, 2026-12-25) ──
//   기본 일시정지 정책: 초기 상태는 ε = 0.16(TS) 완성 상태(또는 params.initialStrain)로 정지해 있고,
//   [▶ 인장 시험 재생] 클릭 시 0.000 → 0.250(파단) 1회 재생 후 깔끔하게 멈춘다(무한 루프 없음).
//   외부 API: window.setTensileSyncPreset(container, preset) ('machine'|'elastic'|'yield'|'ts'|'necking'|'fracture').
var TENSILE_SYNC_BY_ID = {};
var TENSILE_SYNC_DUR_MS = 7500;
var TENSILE_SYNC_PRESETS = {
  machine:  {eps: 0.000, focus: 'machine'},
  elastic:  {eps: 0.003, focus: 'elastic'},
  yield:    {eps: 0.006, focus: 'yield'},
  ts:       {eps: 0.160, focus: 'ts'},
  necking:  {eps: 0.215, focus: 'necking'},
  fracture: {eps: 0.250, focus: 'fracture'}
};
function tensileSyncClampEps(e){
  var v = Number(e);
  if(!isFinite(v)) return 0.160;
  return Math.max(0, Math.min(0.250, v));
}
// 물리 상태 계산: A₀ = 100 mm² (F[kN] = σ[MPa] / 10), L₀ = 50.0 mm, E = 75 GPa, σ_Y = 300 MPa(ε=0.006, 0.2% 오프셋), TS = 460 MPa(ε=0.160), 파단 ε = 0.245 (σ = 390 MPa, σ_T = 620 MPa).
function tensileSyncPhysics(eps){
  var e = tensileSyncClampEps(eps);
  var fractured = e >= 0.245;
  var eCurve = fractured ? 0.245 : e;
  var sig = 0;
  if(eCurve <= 0.0032){
    sig = 75000 * eCurve;
  } else if(eCurve <= 0.008){
    var u = (eCurve - 0.0032) / 0.0048;
    var b = 101 / 49;
    var a = 74 * (1 + b);
    sig = 240 + (a * u) / (1 + b * u);
  } else if(eCurve <= 0.160){
    var s = (eCurve - 0.008) / 0.152;
    sig = 314 + 146 * (1 - Math.pow(1 - s, 2.35));
  } else {
    var t = (eCurve - 0.160) / 0.085;
    sig = 460 - 70 * Math.pow(t, 1.7);
  }
  var areaRatio;
  if(eCurve <= 0.008){
    var blend = Math.max(0, (eCurve - 0.0032) / (0.008 - 0.0032));
    areaRatio = (1 - blend) * Math.pow(1 - 0.33 * eCurve, 2) + blend / (1 + eCurve);
  } else if(eCurve <= 0.160){
    areaRatio = 1 / (1 + eCurve);
  } else {
    var tn = (eCurve - 0.160) / 0.085;
    var aTS = 1 / 1.16;
    var aFrac = 390 / 620;
    areaRatio = aTS - (aTS - aFrac) * Math.pow(tn, 1.35);
  }
  var sigT = sig / areaRatio;
  var liveSig = fractured ? 0 : sig;
  var loadKN = liveSig / 10;   // A₀ = 100 mm² → 1 MPa = 0.1 kN
  var L0 = 50.0, L = L0 * (1 + eCurve), deltaMM = L0 * e;
  var phase, phaseLabel, phaseShort, color, note;
  if(fractured){
    phase = 'fracture';
    phaseLabel = '⑤ 파단 완료';
    phaseShort = '컵-앤-콘 파단';
    color = 'var(--tok-lam)';
    note = '파단 직전 ε = 24.5%, σ = 390 MPa, 단면 감소율 37.1%입니다. 파단 후 하중은 0이고 슬라이더의 추가 이동은 파단면 사이의 간격을 늘립니다.';
  } else if(e > 0.160){
    phase = 'necking';
    phaseLabel = '④ 국부 네킹';
    phaseShort = '국부 네킹 진행';
    color = 'var(--tok-lam)';
    note = '중앙 목 부위 단면 A가 급감해 하중 F와 공학응력 σ는 떨어지지만, 실제 목 단면의 진응력 σ<sub>T</sub> = ' + wgFracHtml('F', 'A') + '는 계속 상승';
  } else if(e > 0.008){
    phase = e === 0.160 ? 'ts' : 'hardening';
    phaseLabel = e === 0.160 ? '③ 인장강도 TS' : '③ 균일 경화';
    phaseShort = e === 0.160 ? '최대 하중 TS' : '균일 소성 경화';
    color = 'var(--tok-p)';
    note = e === 0.160
      ? '최대 하중(TS = 460 MPa) 도달 — 가공경화와 단면 감소가 균형을 이루며 직후 국부 네킹 시작'
      : '균일 소성 변형·가공경화 — 부피 보존(AL = A₀L₀)으로 표점 전체가 고르게 가늘어지며 하중 증가';
  } else if(e >= 0.006){
    phase = 'yield';
    phaseLabel = '② 0.2% 항복';
    phaseShort = '0.2% 오프셋 항복';
    color = 'var(--tok-r)';
    note = '0.2% 오프셋선과 응력 곡선의 교점(ε = 0.6%, σ<sub>Y</sub> = 300 MPa)에 ' + (e === 0.006 ? '도달했습니다.' : '이미 도달했습니다.');
  } else if(e > 0.0032){
    phase = 'transition';
    phaseLabel = '② 비선형 구간';
    phaseShort = '오프셋 항복 전';
    color = 'var(--tok-r)';
    note = '초기 직선에서 벗어났습니다. 아직 0.2% 오프셋선과의 교점(ε = 0.6%, 300 MPa)에 이르지 않았습니다.';
  } else {
    phase = 'elastic';
    phaseLabel = e < 0.0005 ? '① 하중 인가 전' : '① 탄성 구간';
    phaseShort = e < 0.0005 ? '시험기 대기' : '선형 탄성 신장';
    color = 'var(--accent)';
    note = e < 0.0005
      ? '상부 로드셀(하중 F), 하부 이동 크로스헤드, 표점 신율계(L₀ = 50 mm) 정렬 완료 — 재생 또는 슬라이더로 인장 시작'
      : '후크의 법칙(σ = Eε, E = 75 GPa) — 원자 결합만 미세하게 늘어나며 하중을 빼면 원상태로 복원';
  }
  return {
    eps: e, eCurve: eCurve, fractured: fractured,
    sig: sig, liveSig: liveSig, sigT: sigT, loadKN: loadKN,
    areaRatio: areaRatio, L0: L0, L: L, deltaMM: deltaMM,
    phase: phase, phaseLabel: phaseLabel, phaseShort: phaseShort, color: color, note: note
  };
}
// 재생 시간 u ∈ [0, 1] ↔ 변형률 ε ∈ [0, 0.250] 구간별 완급 매핑(탄성·항복 구간을 눈으로 따라갈 수 있게 배분)
function tensileSyncTimeToEps(u){
  u = Math.max(0, Math.min(1, u));
  if(u <= 0.16) return (u / 0.16) * 0.008;
  if(u <= 0.62) return 0.008 + ((u - 0.16) / 0.46) * (0.160 - 0.008);
  if(u <= 0.94) return 0.160 + ((u - 0.62) / 0.32) * (0.245 - 0.160);
  return 0.245 + ((u - 0.94) / 0.06) * (0.250 - 0.245);
}
function tensileSyncEpsToTime(e){
  e = tensileSyncClampEps(e);
  if(e <= 0.008) return (e / 0.008) * 0.16;
  if(e <= 0.160) return 0.16 + ((e - 0.008) / (0.160 - 0.008)) * 0.46;
  if(e <= 0.245) return 0.62 + ((e - 0.160) / (0.245 - 0.160)) * 0.32;
  return 0.94 + ((e - 0.245) / (0.250 - 0.245)) * 0.06;
}
function tensileSyncBuildSvg(st){
  var ph = tensileSyncPhysics(st.eps);
  var e = ph.eps, focus = st.focus || ph.phase;
  var g = '';
  // 패널 중앙 구분선
  g += '<line x1="294" y1="16" x2="294" y2="316" stroke="var(--line)" stroke-width="1.2" stroke-dasharray="4 4"/>';

  // ── 좌측 패널: 인장 시험기 + 시편 변형 (x = 14..282) ──
  g += '<text x="146" y="22" text-anchor="middle" font-size="15.5" font-weight="700" fill="var(--ink)">인장 시험기 · 시편 변형</text>';
  // 프레임 상·하부 보 및 좌·우 리드스크루 기둥
  g += '<rect x="18" y="34" width="256" height="12" rx="3" fill="var(--paper-alt)" stroke="var(--line-strong)" stroke-width="1.5"/>';
  g += '<rect x="18" y="294" width="256" height="12" rx="3" fill="var(--paper-alt)" stroke="var(--line-strong)" stroke-width="1.5"/>';
  g += '<rect x="24" y="46" width="10" height="248" fill="var(--paper-alt)" stroke="var(--line-strong)" stroke-width="1.3"/>';
  g += '<rect x="258" y="46" width="10" height="248" fill="var(--paper-alt)" stroke="var(--line-strong)" stroke-width="1.3"/>';
  var ty;
  for(ty = 56; ty <= 284; ty += 14){
    g += '<line x1="25" y1="' + ty + '" x2="33" y2="' + ty + '" stroke="var(--line)" stroke-width="0.9"/>';
    g += '<line x1="259" y1="' + ty + '" x2="267" y2="' + ty + '" stroke="var(--line)" stroke-width="0.9"/>';
  }

  // 시편 중심 x = 114, 표점 구간 yG0..yG1
  var cx = 114, yG0 = 104, L0px = 92, dy = e * 150, yG1 = yG0 + L0px + dy;
  var yMid = (yG0 + yG1) / 2;
  var w0 = 12.5, hwTab = 15;
  var loadRatio = Math.max(0, Math.min(1, ph.loadKN / 46.0));
  var lcStroke = focus === 'machine' ? 'var(--tok-r)' : 'var(--tok-p)';

  // 상부 고정 로드셀 + 실시간 하중 바 + F 판독
  g += '<rect x="92" y="46" width="44" height="20" rx="4" fill="var(--paper)" stroke="' + lcStroke + '" stroke-width="1.8"/>';
  if(loadRatio > 0.01){
    g += '<rect x="95" y="51" width="' + (38 * loadRatio).toFixed(1) + '" height="10" rx="2" fill="var(--tok-p-bg)" stroke="none"/>';
  }
  g += '<line x1="136" y1="56" x2="149" y2="56" stroke="' + lcStroke + '" stroke-width="1.3"/>';
  g += '<text x="153" y="61" text-anchor="start" font-size="14.5" font-weight="700" fill="' + (ph.fractured ? 'var(--tok-lam)' : 'var(--tok-p)') + '">F = ' + ph.loadKN.toFixed(1) + ' kN</text>';

  // 상부 고정 그립
  g += '<path d="M90 66 L138 66 L132 90 L96 90 Z" fill="var(--paper-alt)" stroke="var(--ink)" stroke-width="1.5"/>';
  g += '<line x1="99" y1="73" x2="129" y2="73" stroke="var(--line-strong)" stroke-width="1.1"/>';
  g += '<line x1="98" y1="81" x2="130" y2="81" stroke="var(--line-strong)" stroke-width="1.1"/>';

  // 하부 이동 크로스헤드(하부 그립과 함께 dy 만큼 하강)
  var yCh = yG1 + 26;
  g += '<rect x="34" y="' + yCh.toFixed(1) + '" width="224" height="12" rx="2" fill="var(--paper-alt)" stroke="' + (focus === 'machine' ? 'var(--tok-r)' : 'var(--ink)') + '" stroke-width="1.5"/>';
  g += '<path d="M96 ' + (yG1 + 14).toFixed(1) + ' L132 ' + (yG1 + 14).toFixed(1) + ' L138 ' + (yG1 + 38).toFixed(1) + ' L90 ' + (yG1 + 38).toFixed(1) + ' Z" fill="var(--paper-alt)" stroke="var(--ink)" stroke-width="1.5"/>';
  // 하부 인장 화살표 + 변위 δ 판독
  var arrY0 = yG1 + 40, arrY1 = Math.min(289, yG1 + 54);
  if(arrY1 - arrY0 >= 6){
    var arrCol = ph.fractured ? 'var(--line-strong)' : 'var(--tok-r)';
    g += '<line x1="' + cx + '" y1="' + arrY0.toFixed(1) + '" x2="' + cx + '" y2="' + (arrY1 - 5).toFixed(1) + '" stroke="' + arrCol + '" stroke-width="2.2"/>';
    g += '<polygon points="' + cx + ',' + arrY1.toFixed(1) + ' ' + (cx - 4.5).toFixed(1) + ',' + (arrY1 - 6).toFixed(1) + ' ' + (cx + 4.5).toFixed(1) + ',' + (arrY1 - 6).toFixed(1) + '" fill="' + arrCol + '"/>';
  }
  g += '<text x="153" y="' + Math.min(285, yG1 + 52).toFixed(1) + '" text-anchor="start" font-size="14.5" font-weight="600" fill="var(--ink)">δ = ' + ph.deltaMM.toFixed(2) + ' mm</text>';

  // 원래 표점 폭 기준 점선(ε > 0.02 일 때 단면 수축 체감)
  if(e > 0.02){
    g += '<line x1="' + (cx - w0).toFixed(1) + '" y1="' + yG0 + '" x2="' + (cx - w0).toFixed(1) + '" y2="' + yG1.toFixed(1) + '" stroke="var(--line-strong)" stroke-width="1" stroke-dasharray="3 3"/>';
    g += '<line x1="' + (cx + w0).toFixed(1) + '" y1="' + yG0 + '" x2="' + (cx + w0).toFixed(1) + '" y2="' + yG1.toFixed(1) + '" stroke="var(--line-strong)" stroke-width="1" stroke-dasharray="3 3"/>';
  }

  // 시편 반폭 함수 hw(u), u ∈ [0, 1]
  function specHalfW(u){
    var eUse = ph.fractured ? 0.245 : e;
    var hwU;
    if(eUse <= 0.008){
      hwU = w0 * (1 - 0.33 * eUse);
    } else if(eUse <= 0.160){
      hwU = w0 / Math.pow(1 + eUse, 0.72);
    } else {
      hwU = w0 / Math.pow(1.16, 0.72);
      var tn = Math.min(1, (eUse - 0.160) / 0.085);
      var pinch = 0.56 * Math.pow(tn, 1.15) * Math.exp(-Math.pow((u - 0.5) / 0.15, 2));
      return hwU * (1 - pinch);
    }
    return hwU;
  }

  var specFill = ph.fractured ? 'var(--tok-lam-bg)' : (e > 0.160 ? 'var(--tok-r-bg)' : 'var(--tok-p-bg)');
  var N = 28, i, u, y, hw;
  if(!ph.fractured){
    var rightPts = [], leftPts = [];
    for(i = 0; i <= N; i++){
      u = i / N;
      y = yG0 + u * (yG1 - yG0);
      hw = specHalfW(u);
      rightPts.push((cx + hw).toFixed(1) + ' ' + y.toFixed(1));
      leftPts.push((cx - hw).toFixed(1) + ' ' + y.toFixed(1));
    }
    var hw0 = specHalfW(0), hw1 = specHalfW(1);
    var dSpec = 'M' + (cx - hwTab) + ' 90 L' + (cx + hwTab) + ' 90 ' +
      'C' + (cx + hwTab) + ' 97 ' + (cx + hw0).toFixed(1) + ' 98 ' + (cx + hw0).toFixed(1) + ' ' + yG0 + ' L' +
      rightPts.join(' L') + ' ' +
      'C' + (cx + hw1).toFixed(1) + ' ' + (yG1 + 6).toFixed(1) + ' ' + (cx + hwTab) + ' ' + (yG1 + 7).toFixed(1) + ' ' + (cx + hwTab) + ' ' + (yG1 + 14).toFixed(1) + ' ' +
      'L' + (cx - hwTab) + ' ' + (yG1 + 14).toFixed(1) + ' ' +
      'C' + (cx - hwTab) + ' ' + (yG1 + 7).toFixed(1) + ' ' + (cx - hw1).toFixed(1) + ' ' + (yG1 + 6).toFixed(1) + ' ' + (cx - hw1).toFixed(1) + ' ' + yG1.toFixed(1) + ' L' +
      leftPts.reverse().join(' L') + ' ' +
      'C' + (cx - hw0).toFixed(1) + ' 98 ' + (cx - hwTab) + ' 97 ' + (cx - hwTab) + ' 90 Z';
    g += '<path d="' + dSpec + '" fill="' + specFill + '" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round"/>';
    // 네킹 목 부위 응력 집중 강조 띠
    if(e > 0.160){
      var hwNeck = specHalfW(0.5);
      g += '<rect x="' + (cx - hwNeck).toFixed(1) + '" y="' + (yMid - 8).toFixed(1) + '" width="' + (hwNeck * 2).toFixed(1) + '" height="16" rx="3" fill="var(--tok-lam)" opacity="0.28"/>';
    }
  } else {
    // 컵-앤-콘 파단: 상부(오목 컵) + 하부(볼록 콘) 분리
    var gap = 9 + Math.min(0.005, e - 0.245) * 1400;
    var yCup = yMid - gap / 2, yCone = yMid + gap / 2;
    var hwN = specHalfW(0.5);
    var upR = [], upL = [], dnR = [], dnL = [];
    for(i = 0; i <= 12; i++){
      u = (i / 12) * 0.46;
      y = yG0 + (i / 12) * (yCup - yG0);
      hw = specHalfW(u);
      upR.push((cx + hw).toFixed(1) + ' ' + y.toFixed(1));
      upL.push((cx - hw).toFixed(1) + ' ' + y.toFixed(1));
    }
    var hw0f = specHalfW(0), hw1f = specHalfW(1);
    var cupLip = 3.6;
    var dUp = 'M' + (cx - hwTab) + ' 90 L' + (cx + hwTab) + ' 90 ' +
      'C' + (cx + hwTab) + ' 97 ' + (cx + hw0f).toFixed(1) + ' 98 ' + (cx + hw0f).toFixed(1) + ' ' + yG0 + ' L' +
      upR.join(' L') + ' ' +
      'L' + (cx + hwN).toFixed(1) + ' ' + (yCup + cupLip).toFixed(1) + ' ' +
      'L' + (cx + hwN * 0.55).toFixed(1) + ' ' + (yCup - 0.5).toFixed(1) + ' ' +
      'L' + (cx - hwN * 0.55).toFixed(1) + ' ' + (yCup - 0.5).toFixed(1) + ' ' +
      'L' + (cx - hwN).toFixed(1) + ' ' + (yCup + cupLip).toFixed(1) + ' L' +
      upL.reverse().join(' L') + ' ' +
      'C' + (cx - hw0f).toFixed(1) + ' 98 ' + (cx - hwTab) + ' 97 ' + (cx - hwTab) + ' 90 Z';
    g += '<path d="' + dUp + '" fill="' + specFill + '" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round"/>';

    for(i = 0; i <= 12; i++){
      u = 0.54 + (i / 12) * 0.46;
      y = yCone + (i / 12) * (yG1 - yCone);
      hw = specHalfW(u);
      dnR.push((cx + hw).toFixed(1) + ' ' + y.toFixed(1));
      dnL.push((cx - hw).toFixed(1) + ' ' + y.toFixed(1));
    }
    var dDn = 'M' + (cx - hwN).toFixed(1) + ' ' + (yCone + cupLip).toFixed(1) + ' ' +
      'L' + (cx - hwN * 0.55).toFixed(1) + ' ' + (yCone - 0.5).toFixed(1) + ' ' +
      'L' + (cx + hwN * 0.55).toFixed(1) + ' ' + (yCone - 0.5).toFixed(1) + ' ' +
      'L' + (cx + hwN).toFixed(1) + ' ' + (yCone + cupLip).toFixed(1) + ' L' +
      dnR.join(' L') + ' ' +
      'C' + (cx + hw1f).toFixed(1) + ' ' + (yG1 + 6).toFixed(1) + ' ' + (cx + hwTab) + ' ' + (yG1 + 7).toFixed(1) + ' ' + (cx + hwTab) + ' ' + (yG1 + 14).toFixed(1) + ' ' +
      'L' + (cx - hwTab) + ' ' + (yG1 + 14).toFixed(1) + ' ' +
      'C' + (cx - hwTab) + ' ' + (yG1 + 7).toFixed(1) + ' ' + (cx - hw1f).toFixed(1) + ' ' + (yG1 + 6).toFixed(1) + ' ' + (cx - hw1f).toFixed(1) + ' ' + yG1.toFixed(1) + ' L' +
      dnL.reverse().join(' L') + ' Z';
    g += '<path d="' + dDn + '" fill="' + specFill + '" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round"/>';
    // 파단 순간 강조 틱
    g += '<line x1="' + (cx - 19) + '" y1="' + (yMid - 4).toFixed(1) + '" x2="' + (cx - 12) + '" y2="' + yMid.toFixed(1) + '" stroke="var(--tok-lam)" stroke-width="2"/>';
    g += '<line x1="' + (cx - 19) + '" y1="' + (yMid + 4).toFixed(1) + '" x2="' + (cx - 12) + '" y2="' + yMid.toFixed(1) + '" stroke="var(--tok-lam)" stroke-width="2"/>';
    g += '<line x1="' + (cx + 12) + '" y1="' + yMid.toFixed(1) + '" x2="' + (cx + 19) + '" y2="' + (yMid - 4).toFixed(1) + '" stroke="var(--tok-lam)" stroke-width="2"/>';
    g += '<line x1="' + (cx + 12) + '" y1="' + yMid.toFixed(1) + '" x2="' + (cx + 19) + '" y2="' + (yMid + 4).toFixed(1) + '" stroke="var(--tok-lam)" stroke-width="2"/>';
  }

  // 신율계(Extensometer) 클립 암 — 시편 좌측(x = 76)
  var yE0 = yG0 + 10, yE1 = yG1 - 10, xE = 76;
  var hwE0 = specHalfW(0.11), hwE1 = specHalfW(0.89);
  var extCol = focus === 'machine' ? 'var(--tok-r)' : 'var(--accent)';
  g += '<line x1="' + xE + '" y1="' + yE0.toFixed(1) + '" x2="' + (cx - hwE0 - 1).toFixed(1) + '" y2="' + yE0.toFixed(1) + '" stroke="' + extCol + '" stroke-width="1.8"/>';
  g += '<line x1="' + xE + '" y1="' + yE1.toFixed(1) + '" x2="' + (cx - hwE1 - 1).toFixed(1) + '" y2="' + yE1.toFixed(1) + '" stroke="' + extCol + '" stroke-width="1.8"/>';
  g += '<line x1="' + xE + '" y1="' + (yE0 + 3).toFixed(1) + '" x2="' + xE + '" y2="' + (yE1 - 3).toFixed(1) + '" stroke="' + extCol + '" stroke-width="1.6"/>';
  g += '<polygon points="' + xE + ',' + yE0.toFixed(1) + ' ' + (xE - 3.5) + ',' + (yE0 + 6).toFixed(1) + ' ' + (xE + 3.5) + ',' + (yE0 + 6).toFixed(1) + '" fill="' + extCol + '"/>';
  g += '<polygon points="' + xE + ',' + yE1.toFixed(1) + ' ' + (xE - 3.5) + ',' + (yE1 - 6).toFixed(1) + ' ' + (xE + 3.5) + ',' + (yE1 - 6).toFixed(1) + '" fill="' + extCol + '"/>';
  g += '<text x="70" y="' + ((yE0 + yE1) / 2 - 4).toFixed(1) + '" text-anchor="end" font-size="14.5" font-weight="700" fill="' + extCol + '">' + (ph.fractured ? '파단 전 L' : 'L') + '</text>';
  g += '<text x="70" y="' + ((yE0 + yE1) / 2 + 14).toFixed(1) + '" text-anchor="end" font-size="14.5" font-weight="600" fill="var(--ink)">' + ph.L.toFixed(2) + '</text>';

  // 시편 우측 단면·상태 판독(x = 153..254, 빈 여백)
  g += '<line x1="' + (cx + specHalfW(0.5) + 4).toFixed(1) + '" y1="' + yMid.toFixed(1) + '" x2="149" y2="152" stroke="var(--line-strong)" stroke-width="1.1" stroke-dasharray="3 2"/>';
  g += wgMathLine(153, 144, [['A', wgSub('A', '0')], ' ' + (ph.areaRatio * 100).toFixed(1) + '%'], 'wg-t wg-s', 'start');
  g += '<text x="153" y="178" text-anchor="start" font-size="14.5" font-weight="700" fill="' + ph.color + '">' + ph.phaseShort + '</text>';

  // ── 우측 패널: 실시간 σ–ε 선도 트레이서 (x = 308..668) ──
  var px0 = 362, px1 = 656, py0 = 46, py1 = 278, sigMax = 650;
  function SX(ev){
    var v = Math.max(0, Math.min(0.26, ev));
    if(v <= 0.008) return px0 + (v / 0.008) * 48;
    return px0 + 48 + (px1 - px0 - 48) * Math.pow((v - 0.008) / 0.252, 0.88);
  }
  function SY(sv){
    return py1 - (Math.max(0, Math.min(sigMax, sv)) / sigMax) * (py1 - py0);
  }
  g += '<text x="488" y="22" text-anchor="middle" font-size="15.5" font-weight="700" fill="var(--ink)">응력–변형률 선도 (σ–ε)</text>';
  g += '<text x="312" y="39" text-anchor="start" font-size="14.5" font-weight="600" fill="var(--sub)">σ [MPa]</text>';

  // 구간 음영(균일 경화 · 네킹)
  var xYieldEnd = SX(0.008), xTS = SX(0.160), xFrac = SX(0.245);
  g += '<rect x="' + xYieldEnd.toFixed(1) + '" y="' + py0 + '" width="' + (xTS - xYieldEnd).toFixed(1) + '" height="' + (py1 - py0) + '" fill="var(--tok-p)" opacity="0.055"/>';
  g += '<rect x="' + xTS.toFixed(1) + '" y="' + py0 + '" width="' + (xFrac - xTS).toFixed(1) + '" height="' + (py1 - py0) + '" fill="var(--tok-lam)" opacity="0.075"/>';

  // 수평 격자선 및 Y 눈금
  [200, 400, 600].forEach(function(sv){
    var gy = SY(sv);
    g += '<line x1="' + px0 + '" y1="' + gy.toFixed(1) + '" x2="' + px1 + '" y2="' + gy.toFixed(1) + '" stroke="var(--line)" stroke-width="0.9"/>';
    g += '<text x="' + (px0 - 7) + '" y="' + (gy + 5).toFixed(1) + '" text-anchor="end" font-size="14.5" fill="var(--sub)">' + sv + '</text>';
  });
  g += '<text x="' + (px0 - 7) + '" y="' + (py1 + 5) + '" text-anchor="end" font-size="14.5" fill="var(--sub)">0</text>';
  // TS · 파단 수직 보조선
  g += '<line x1="' + xTS.toFixed(1) + '" y1="' + SY(460).toFixed(1) + '" x2="' + xTS.toFixed(1) + '" y2="' + py1 + '" stroke="var(--line-strong)" stroke-width="1" stroke-dasharray="3 3"/>';

  // 좌표축
  g += '<line x1="' + px0 + '" y1="' + py0 + '" x2="' + px0 + '" y2="' + py1 + '" stroke="var(--ink)" stroke-width="1.6"/>';
  g += '<line x1="' + px0 + '" y1="' + py1 + '" x2="' + px1 + '" y2="' + py1 + '" stroke="var(--ink)" stroke-width="1.6"/>';
  // X 눈금
  [[0, '0'], [0.05, '5'], [0.10, '10'], [0.16, '16'], [0.245, '24.5']].forEach(function(tk){
    var tx = SX(tk[0]);
    g += '<line x1="' + tx.toFixed(1) + '" y1="' + py1 + '" x2="' + tx.toFixed(1) + '" y2="' + (py1 + 5) + '" stroke="var(--ink)" stroke-width="1.2"/>';
    g += '<text x="' + tx.toFixed(1) + '" y="' + (py1 + 20) + '" text-anchor="middle" font-size="14.5" fill="var(--sub)">' + tk[1] + '</text>';
  });
  g += '<text x="509" y="322" text-anchor="middle" font-size="14.5" font-weight="600" fill="var(--sub)">ε [%] (0~0.8% 확대, 이후 비선형 눈금)</text>';

  // 구간 라벨(곡선 아래 여유 공간 y = 264)
  g += '<text x="' + ((xYieldEnd + xTS) / 2).toFixed(1) + '" y="264" text-anchor="middle" font-size="14.5" font-weight="600" fill="var(--sub)">균일 경화</text>';
  g += '<text x="' + ((xTS + xFrac) / 2).toFixed(1) + '" y="264" text-anchor="middle" font-size="14.5" font-weight="600" fill="var(--tok-lam)">네킹</text>';

  // 0.2% 오프셋 평행 점선: (0.002, 0) → (0.006, 300) → (0.007, 375)
  var offCol = (focus === 'yield' || ph.phase === 'yield') ? 'var(--tok-r)' : 'var(--sub)';
  g += '<line x1="' + SX(0.002).toFixed(1) + '" y1="' + SY(0).toFixed(1) + '" x2="' + SX(0.007).toFixed(1) + '" y2="' + SY(375).toFixed(1) + '" stroke="' + offCol + '" stroke-width="' + (focus === 'yield' ? '2.2' : '1.4') + '" stroke-dasharray="5 4"/>';

  // 전체 곡선 표본점(공학응력 + 진응력)
  var epsSamples = [0, 0.001, 0.002, 0.0032, 0.004, 0.005, 0.006, 0.007, 0.008];
  for(i = 1; i <= 50; i++) epsSamples.push(0.008 + (0.245 - 0.008) * (i / 50));
  var fullEng = [], actEng = [], fullTrue = [], actTrue = [];
  epsSamples.forEach(function(es){
    var pS = tensileSyncPhysics(es);
    var ptE = [SX(es).toFixed(1), SY(pS.sig).toFixed(1)];
    var ptT = [SX(es).toFixed(1), SY(pS.sigT).toFixed(1)];
    fullEng.push(ptE.join(','));
    fullTrue.push(ptT.join(','));
    if(es <= ph.eCurve + 1e-6){
      actEng.push(ptE.join(','));
      actTrue.push(ptT.join(','));
    }
  });
  var curPtE = SX(ph.eCurve).toFixed(1) + ',' + SY(ph.sig).toFixed(1);
  var curPtT = SX(ph.eCurve).toFixed(1) + ',' + SY(ph.sigT).toFixed(1);
  actEng.push(curPtE);
  actTrue.push(curPtT);

  // 전체 공학 σ–ε 곡선(완성 가이드 + 현재까지 진한 트레이스)
  g += '<polyline points="' + fullEng.join(' ') + '" fill="none" stroke="var(--line-strong)" stroke-width="2" opacity="0.6"/>';
  if(actEng.length >= 2){
    g += '<polyline points="' + actEng.join(' ') + '" fill="none" stroke="var(--tok-p)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  // 진응력 σ_T = F/A 겹쳐 보기
  if(st.showTrue){
    g += '<polyline points="' + fullTrue.join(' ') + '" fill="none" stroke="var(--tok-lam)" stroke-width="1.6" stroke-dasharray="5 4" opacity="0.5"/>';
    if(actTrue.length >= 2){
      g += '<polyline points="' + actTrue.join(' ') + '" fill="none" stroke="var(--tok-lam)" stroke-width="2.5" stroke-dasharray="6 3" stroke-linecap="round"/>';
    }
    g += '<text x="556" y="63" text-anchor="middle" font-size="14.5" font-weight="700" fill="var(--tok-lam)">σ<tspan dy="3" font-size="12">T</tspan><tspan dy="-3"> (진응력)</tspan></text>';
  }

  // 핵심 기준점 마커 (σ_Y · TS · 파단 ×)
  var xY = SX(0.006), yY = SY(300), yTS = SY(460), yF = SY(390);
  g += '<circle cx="' + xY.toFixed(1) + '" cy="' + yY.toFixed(1) + '" r="4" fill="var(--paper)" stroke="var(--tok-r)" stroke-width="2"/>';
  g += '<text x="' + (xY + 13).toFixed(1) + '" y="' + (yY + 19).toFixed(1) + '" text-anchor="start" font-size="14.5" font-weight="700" fill="var(--tok-r)">σ<tspan dy="3" font-size="12">Y</tspan></text>';

  g += '<circle cx="' + xTS.toFixed(1) + '" cy="' + yTS.toFixed(1) + '" r="4" fill="var(--paper)" stroke="var(--tok-p)" stroke-width="2"/>';
  g += '<text x="' + (xTS - 2).toFixed(1) + '" y="' + (yTS + 24).toFixed(1) + '" text-anchor="middle" font-size="14.5" font-weight="700" fill="var(--tok-p)">TS</text>';

  // 파단 × 마커
  g += '<line x1="' + (xFrac - 5).toFixed(1) + '" y1="' + (yF - 5).toFixed(1) + '" x2="' + (xFrac + 5).toFixed(1) + '" y2="' + (yF + 5).toFixed(1) + '" stroke="var(--tok-lam)" stroke-width="2.3"/>';
  g += '<line x1="' + (xFrac + 5).toFixed(1) + '" y1="' + (yF - 5).toFixed(1) + '" x2="' + (xFrac - 5).toFixed(1) + '" y2="' + (yF + 5).toFixed(1) + '" stroke="var(--tok-lam)" stroke-width="2.3"/>';
  g += '<text x="' + (xFrac - 2).toFixed(1) + '" y="' + (yF + 24).toFixed(1) + '" text-anchor="middle" font-size="14.5" font-weight="700" fill="var(--tok-lam)">파단</text>';

  // 현재 상태 트레이서 점 + 드롭 라인
  var curX = SX(ph.eCurve), curY = SY(ph.sig), curTY = SY(ph.sigT);
  if(ph.fractured){
    g += '<line x1="' + xFrac.toFixed(1) + '" y1="' + yF.toFixed(1) + '" x2="' + xFrac.toFixed(1) + '" y2="' + py1 + '" stroke="var(--tok-lam)" stroke-width="1.6" stroke-dasharray="4 3"/>';
    g += '<circle cx="' + xFrac.toFixed(1) + '" cy="' + yF.toFixed(1) + '" r="8.5" fill="none" stroke="var(--tok-lam)" stroke-width="2"/>';
    if(st.showTrue){
      g += '<circle cx="' + xFrac.toFixed(1) + '" cy="' + SY(620).toFixed(1) + '" r="4.8" fill="var(--tok-lam)" stroke="var(--paper)" stroke-width="1.8"/>';
    }
  } else {
    g += '<line x1="' + px0 + '" y1="' + curY.toFixed(1) + '" x2="' + curX.toFixed(1) + '" y2="' + curY.toFixed(1) + '" stroke="' + ph.color + '" stroke-width="1.3" stroke-dasharray="4 3"/>';
    g += '<line x1="' + curX.toFixed(1) + '" y1="' + curY.toFixed(1) + '" x2="' + curX.toFixed(1) + '" y2="' + py1 + '" stroke="' + ph.color + '" stroke-width="1.3" stroke-dasharray="4 3"/>';
    if(st.showTrue && e > 0.004){
      g += '<line x1="' + curX.toFixed(1) + '" y1="' + curTY.toFixed(1) + '" x2="' + curX.toFixed(1) + '" y2="' + curY.toFixed(1) + '" stroke="var(--tok-lam)" stroke-width="1.2" stroke-dasharray="2 2"/>';
      g += '<circle cx="' + curX.toFixed(1) + '" cy="' + curTY.toFixed(1) + '" r="4.8" fill="var(--tok-lam)" stroke="var(--paper)" stroke-width="1.8"/>';
    }
    g += '<circle cx="' + curX.toFixed(1) + '" cy="' + curY.toFixed(1) + '" r="5.5" fill="' + ph.color + '" stroke="var(--paper)" stroke-width="2"/>';
  }

  // 현재 구간 배지(좌상단 빈 공간 x = 372..498, y = 48..72)
  g += '<rect x="372" y="48" width="128" height="24" rx="12" fill="var(--paper-alt)" stroke="' + ph.color + '" stroke-width="1.4"/>';
  g += '<text x="436" y="65" text-anchor="middle" font-size="14.5" font-weight="700" fill="' + ph.color + '">' + ph.phaseLabel + '</text>';

  return '<svg viewBox="0 0 680 330" role="img" aria-label="인장 시험기 시편 변형과 공학 및 진응력-변형률 선도 실시간 연동">' + g + '</svg>';
}
function tensileSyncBuildTelemetry(st){
  var ph = tensileSyncPhysics(st.eps);
  var items = [
    [ph.fractured ? '파단 직전 ε' : 'ε', (ph.eCurve * 100).toFixed(1) + '%'],
    ['σ', Math.round(ph.liveSig) + ' MPa'],
    [ph.fractured ? '파단 직전 σ<sub>T</sub>' : 'σ<sub>T</sub>', Math.round(ph.sigT) + ' MPa'],
    [(ph.fractured ? '파단 직전 ' : '') + wgFracHtml('A', 'A<sub>0</sub>'), (ph.areaRatio * 100).toFixed(1) + '%'],
    ['F', ph.loadKN.toFixed(1) + ' kN']
  ];
  var strip = items.map(function(it){
    return '<span class="wg-o"><span class="wg-ok">' + it[0] + '</span> <b>' + it[1] + '</b></span>';
  }).join('');
  return '<div class="wg-outs">' + strip + '</div>' +
    '<div class="ts-mech-note" style="margin-top:6px;padding:6px 10px;border-left:3px solid ' + ph.color + ';background:var(--paper-alt);border-radius:0 6px 6px 0;font-size:var(--fs-small);color:var(--ink);">' +
    ph.note + '</div>';
}
function tensileSyncRender(box){
  var st = TENSILE_SYNC_BY_ID[box.id];
  if(!st) return;
  var ph = tensileSyncPhysics(st.eps);
  var fig = box.querySelector('.wg-fig');
  if(fig){ fig.innerHTML = tensileSyncBuildSvg(st); if(typeof markSvgMath === 'function') markSvgMath(fig); }
  var tel = box.querySelector('.ts-telemetry');
  if(tel) tel.innerHTML = tensileSyncBuildTelemetry(st);
  var slider = box.querySelector('input[data-ts-slider="1"]');
  var sVal = Math.round(st.eps * 1000);
  if(slider && document.activeElement !== slider) slider.value = String(sVal);
  var out = box.querySelector('output.ts-eps-val');
  if(out) out.textContent = (st.eps * 100).toFixed(1) + '%';
  var playBtn = box.querySelector('[data-ts-action="play"]');
  if(playBtn){
    playBtn.textContent = st.playing ? '⏸ 일시정지' : '▶ 인장 시험 재생';
    playBtn.setAttribute('aria-pressed', st.playing ? 'true' : 'false');
  }
  var trueBtn = box.querySelector('[data-ts-action="toggle-true"]');
  if(trueBtn){
    trueBtn.setAttribute('aria-pressed', st.showTrue ? 'true' : 'false');
    trueBtn.classList.toggle('active', !!st.showTrue);
  }
  box.querySelectorAll('[data-ts-preset]').forEach(function(btn){
    var key = btn.getAttribute('data-ts-preset');
    var act = key === ph.phase;
    btn.classList.toggle('active', act);
    btn.setAttribute('aria-pressed', act ? 'true' : 'false');
  });
}
function tensileSyncStop(box){
  var st = box && TENSILE_SYNC_BY_ID[box.id];
  if(!st || !st.playing) return;
  cancelAnimationFrame(st.raf);
  st.raf = 0;
  st.playing = false;
  st.midPaused = st.eps > 0 && st.eps < 0.250;
  tensileSyncRender(box);
}
function tensileSyncStart(box){
  var st = box && TENSILE_SYNC_BY_ID[box.id];
  if(!st) return;
  if(st.playing){ tensileSyncStop(box); return; }
  var startU = (st.midPaused && st.eps < 0.249) ? tensileSyncEpsToTime(st.eps) : 0;
  if(startU === 0){ st.eps = 0; st.focus = null; }
  st.playing = true;
  st.midPaused = false;
  var t0 = performance.now() - startU * TENSILE_SYNC_DUR_MS;
  tensileSyncRender(box);
  function tick(now){
    if(!st.playing) return;
    if(!document.body.contains(box)){ st.playing = false; st.raf = 0; return; }
    var u = (now - t0) / TENSILE_SYNC_DUR_MS;
    if(u >= 1){
      st.eps = 0.250;
      st.playing = false;
      st.midPaused = false;
      st.raf = 0;
      tensileSyncRender(box);
      return;
    }
    st.eps = tensileSyncTimeToEps(u);
    tensileSyncRender(box);
    st.raf = requestAnimationFrame(tick);
  }
  st.raf = requestAnimationFrame(tick);
}
function tensileSyncApplyPreset(box, preset){
  var st = box && TENSILE_SYNC_BY_ID[box.id];
  if(!st) return;
  if(st.playing){ cancelAnimationFrame(st.raf); st.raf = 0; st.playing = false; }
  st.midPaused = false;
  var cfg = TENSILE_SYNC_PRESETS[String(preset || 'ts').toLowerCase()] || TENSILE_SYNC_PRESETS.ts;
  st.eps = cfg.eps;
  st.focus = cfg.focus;
  tensileSyncRender(box);
}
function renderTensileNeckingSync(d){
  var w = d.widget || {}, params = w.params || {};
  // §6-5①: 인장 시험기 연동 위젯은 하중 인가 전(0% 프리로드, 전체 기준 곡선 배경 노출) 일시정지 상태로 시작한다.
  var initEps = 0.000;
  var st = {
    id: d.id,
    eps: initEps,
    defaultEps: initEps,
    showTrue: !!params.showTrue,
    playing: false,
    midPaused: false,
    raf: 0,
    focus: params.preset || 'machine'
  };
  if(params.preset && TENSILE_SYNC_PRESETS[params.preset]){
    st.eps = TENSILE_SYNC_PRESETS[params.preset].eps;
    st.defaultEps = st.eps;
  }
  TENSILE_SYNC_BY_ID[d.id] = st;
  var ph = tensileSyncPhysics(st.eps);
  var phaseBtns = [
    ['elastic', '탄성'],
    ['yield', '0.2% 항복'],
    ['ts', '인장강도 TS'],
    ['necking', '네킹'],
    ['fracture', '파단']
  ].map(function(item){
    var act = item[0] === ph.phase;
    return '<button type="button" class="pill-btn ts-phase' + (act ? ' active' : '') + '" data-ts-preset="' + item[0] + '" aria-pressed="' + (act ? 'true' : 'false') + '">' + item[1] + '</button>';
  }).join('');
  return '<div id="' + esc(d.id) + '" class="diagram-box wg wg-tensile-sync" data-widget="tensile-necking-sync" data-tensile-sync="1" style="--wg-fig-w:680px">' +
    '<div class="diagram-kind">만져 보기</div>' +
    '<div class="wg-fig">' + tensileSyncBuildSvg(st) + '</div>' +
    '<div class="wg-ctls ts-ctls" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:8px;">' +
      '<button type="button" class="motion-play wg-play ts-play" data-ts-action="play" aria-pressed="false">▶ 인장 시험 재생</button>' +
      '<button type="button" class="motion-reset ts-reset" data-ts-action="reset">⏹ 초기화</button>' +
      '<button type="button" class="pill-btn ts-true-toggle' + (st.showTrue ? ' active' : '') + '" data-ts-action="toggle-true" aria-pressed="' + (st.showTrue ? 'true' : 'false') + '">진응력 σ<sub>T</sub> 겹쳐 보기</button>' +
    '</div>' +
    '<div class="ts-slider-row" style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px;">' +
      '<label class="slider-inline" style="display:flex;align-items:center;gap:7px;flex:1;min-width:170px;font-size:var(--fs-small);color:var(--ink);">' +
        '<span style="font-weight:700;white-space:nowrap;">이동량 δ/L₀</span>' +
        '<input type="range" class="ts-slider" data-ts-slider="1" min="0" max="250" step="1" value="' + Math.round(st.eps * 1000) + '" aria-label="크로스헤드 이동량을 초기 표점 거리로 나눈 비율">' +
        '<output class="ts-eps-val" style="min-width:44px;text-align:right;font-weight:700;">' + (st.eps * 100).toFixed(1) + '%</output>' +
      '</label>' +
      '<div class="ts-phases" style="display:flex;flex-wrap:wrap;gap:4px;">' + phaseBtns + '</div>' +
    '</div>' +
    '<div class="ts-telemetry" style="margin-top:6px;">' + tensileSyncBuildTelemetry(st) + '</div>' +
    (w.caption ? '<div class="wg-cap">' + fmtText(w.caption) + '</div>' : '') +
  '</div>';
}
document.addEventListener('click', function(e){
  var actBtn = e.target && e.target.closest ? e.target.closest('[data-ts-action], [data-ts-preset]') : null;
  if(!actBtn) return;
  var box = actBtn.closest('[data-tensile-sync="1"]');
  if(!box || !TENSILE_SYNC_BY_ID[box.id]) return;
  var st = TENSILE_SYNC_BY_ID[box.id];
  var action = actBtn.getAttribute('data-ts-action');
  var preset = actBtn.getAttribute('data-ts-preset');
  if(action === 'play'){
    tensileSyncStart(box);
  } else if(action === 'reset'){
    if(st.playing){ cancelAnimationFrame(st.raf); st.raf = 0; st.playing = false; }
    st.midPaused = false;
    st.eps = st.defaultEps;
    st.focus = null;
    tensileSyncRender(box);
  } else if(action === 'toggle-true'){
    st.showTrue = !st.showTrue;
    tensileSyncRender(box);
  } else if(preset){
    tensileSyncApplyPreset(box, preset);
  }
});
document.addEventListener('input', function(e){
  var inp = e.target;
  if(!inp || !inp.getAttribute || inp.getAttribute('data-ts-slider') !== '1') return;
  var box = inp.closest('[data-tensile-sync="1"]');
  if(!box || !TENSILE_SYNC_BY_ID[box.id]) return;
  var st = TENSILE_SYNC_BY_ID[box.id];
  if(st.playing){ cancelAnimationFrame(st.raf); st.raf = 0; st.playing = false; }
  st.midPaused = false;
  st.focus = null;
  st.eps = tensileSyncClampEps(Number(inp.value) / 1000);
  tensileSyncRender(box);
});
window.setTensileSyncPreset = function(container, preset){
  var root = null;
  if(typeof container === 'string'){
    root = document.getElementById(container) || document.querySelector(container);
  } else if(container && container.getAttribute){
    root = container.getAttribute('data-tensile-sync') === '1' ? container :
      (container.querySelector ? container.querySelector('[data-tensile-sync="1"]') : null);
  }
  if(!root) root = document.querySelector('[data-tensile-sync="1"]');
  if(!root || !TENSILE_SYNC_BY_ID[root.id]) return false;
  tensileSyncApplyPreset(root, preset);
  return true;
};
// 손잡이마다 키 · 원점 · 눈금을 단 끌기(wgDragH) — 값은 그 칸 슬라이더의 끝값 안으로 맞추고 슬라이더 눈금(step)에 붙인다.
function wgDragSet(st, box, h, sx, sy){
  function put(key, v){
    var inp = box.querySelector('input[data-k="' + key + '"]'), lo = inp && inp.min !== '' ? Number(inp.min) : -1e6, hi = inp && inp.max !== '' ? Number(inp.max) : 1e6, step = inp ? Number(inp.step) : NaN;
    v = Math.max(lo, Math.min(hi, v));
    if(isFinite(step) && step > 0) v = Math.max(lo, Math.min(hi, Math.round((v - lo) / step) * step + lo));
    st.p[key] = Number(v.toFixed(6));
  }
  if(h.dx) put(h.dx, (sx - h.ox) / h.sx);
  if(h.dy) put(h.dy, (h.oy - sy) / h.sy);
}
function wgDragTo(e){
  var d = WG_DRAG, svg = d && d.fig.querySelector(d.h ? 'svg' : 'svg[data-drag-k]'); if(!svg) return;
  var st = WIDGET_BY_ID[d.box.id], r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal; if(!st || !r.width) return;
  var sx = vb.x + (e.clientX - r.left) / r.width * vb.width, sy = vb.y + (e.clientY - r.top) / r.height * vb.height;
  if(d.h){ wgDragSet(st, d.box, d.h, sx, sy); wgUpdate(d.box); return; }
  var cx = Number(svg.getAttribute('data-drag-cx')), cy = Number(svg.getAttribute('data-drag-cy')), k = Number(svg.getAttribute('data-drag-k'));
  function clamp(v, key){ var inp = d.box.querySelector('input[data-k="' + key + '"]'), lo = inp && inp.min !== '' ? Number(inp.min) : -3, hi = inp && inp.max !== '' ? Number(inp.max) : 3; return Math.round(Math.max(lo, Math.min(hi, v)) * 100) / 100; }
  st.p.x = clamp((sx - cx) / k, 'x'); st.p.y = clamp((cy - sy) / k, 'y');
  wgUpdate(d.box);
}
// ★ 끌 점의 키보드 조작 · 읽어 주기 (2026-12-03, 조사 vr_explorable 상위 1 · 2 — 손잡이 tabindex 0건이라 키보드 · 화면낭독 독자에게 위젯이 없었다).
//   점 끌기 3종(사상 그림 인라인 손잡이 · wgDrag · wgDragH)을 생성기마다 고치지 않고 wgUpdate 가 그린 직후 여기서 한 번에 단다.
//   키: 화살표 = 그 칸 슬라이더 눈금 1칸(눈금 없으면 범위의 1/100, 범위도 없으면 0.1) · Shift = 10배. 한 방향만 끄는 손잡이는 네 화살표가 다 그 칸을 움직인다.
//   터치 판정: 거친 포인터에서 손잡이 판정 원을 화면 지름 44px(WCAG 2.5.5) 이상으로 키운다 — 보이는 고리는 그대로. 못 보는 것: 낭독기별 실제 읽는 문장(낭독기 몫).
var WG_TOUCH_PX = 44;
function wgDragKeys(h){   // 손잡이가 움직이는 칸 키 — wgDragH 는 data-dx/dy, 옛 손잡이 둘은 x · y 한 쌍
  if(h.hasAttribute('data-dx') || h.hasAttribute('data-dy')) return {x: h.getAttribute('data-dx') || '', y: h.getAttribute('data-dy') || ''};
  return {x: 'x', y: 'y'};
}
function wgDragKeyDelta(key, shift, hasX, hasY){   // 키 하나 → 눈금 몇 칸 {x, y} · 화살표가 아니면 null
  var m = shift ? 10 : 1, d = {ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[key];
  if(!d) return null;
  if(!hasX) d = [0, d[0] + d[1]];
  else if(!hasY) d = [d[0] + d[1], 0];
  return {x: d[0] * m, y: d[1] * m};
}
function wgKeyName(box, k){ var i = box.querySelector('input[data-k="' + k + '"]'), l = i && i.closest('label'), c = l && l.querySelector('.wg-cl'); return c ? c.textContent : k; }
function wgKeyVal(v){ return Math.abs(v) >= 100 ? wgN(v, 0) : wgN(v, 2).replace(/\.?0+$/, ''); }
function wgDragText(box, st, h){
  var ks = wgDragKeys(h);
  return [ks.x, ks.y].filter(Boolean).map(function(k){ return wgKeyName(box, k) + ' = ' + wgKeyVal(st.p[k]); }).join(', ');
}
function wgDragA11y(box, st, focusAt){
  var fig = box.querySelector('.wg-fig'), hs = fig.querySelectorAll('.wg-drag'); if(!hs.length) return;
  var svg = fig.querySelector('svg'), vb = svg && svg.viewBox && svg.viewBox.baseVal, w = svg ? svg.getBoundingClientRect().width : 0;
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches, minR = coarse && vb && w ? WG_TOUCH_PX / 2 * vb.width / w : 0;
  Array.prototype.forEach.call(hs, function(h, i){
    h.setAttribute('tabindex', '0'); h.setAttribute('role', 'slider'); h.setAttribute('aria-roledescription', '끌 수 있는 점');
    var ks = wgDragKeys(h), main = ks.x || ks.y;
    h.setAttribute('aria-label', '끌 점 ' + (hs.length > 1 ? (i + 1) + ' ' : '') + '— 화살표로 옮기고 Shift 로 크게');
    h.setAttribute('aria-valuenow', String(st.p[main])); h.setAttribute('aria-valuetext', wgDragText(box, st, h));
    var inp = box.querySelector('input[data-k="' + main + '"]');
    if(inp && inp.min !== '') h.setAttribute('aria-valuemin', inp.min);
    if(inp && inp.max !== '') h.setAttribute('aria-valuemax', inp.max);
    if(minR > Number(h.getAttribute('r'))) h.setAttribute('r', minR.toFixed(1));
  });
  if(focusAt >= 0 && hs[focusAt]) hs[focusAt].focus({preventScroll: true});
}
// 조작값 읽어 주기 — 페이지에 aria-live="polite" 줄 하나를 두고 모든 위젯이 같이 쓴다. 연달아 바뀌면 마지막 값만 읽게 잠깐(고른 값 250ms) 모았다 쓴다.
var WG_LIVE_MS = 250, wgLiveTimer = 0;
function wgAnnounce(text){
  var el = document.getElementById('wgLive');
  if(!el){ el = document.createElement('div'); el.id = 'wgLive'; el.className = 'sr-only'; el.setAttribute('aria-live', 'polite'); el.setAttribute('role', 'status'); document.body.appendChild(el); }
  clearTimeout(wgLiveTimer);
  wgLiveTimer = setTimeout(function(){ el.textContent = text; }, WG_LIVE_MS);
}
function wgStepOf(box, k){
  var inp = box.querySelector('input[data-k="' + k + '"]'), step = inp ? Number(inp.step) : NaN;
  if(isFinite(step) && step > 0) return step;
  var lo = inp && inp.min !== '' ? Number(inp.min) : NaN, hi = inp && inp.max !== '' ? Number(inp.max) : NaN;
  return isFinite(hi - lo) && hi > lo ? (hi - lo) / 100 : 0.1;
}
document.addEventListener('keydown', function(e){
  var h = e.target.closest && e.target.closest('.wg-drag'); if(!h) return;
  var box = h.closest('.wg'), st = box && WIDGET_BY_ID[box.id]; if(!st) return;
  var ks = wgDragKeys(h), d = wgDragKeyDelta(e.key, e.shiftKey, !!ks.x, !!ks.y); if(!d) return;
  e.preventDefault();
  st.userPaused = true; st.wantPlay = false; wgStop(box); wgPredictReset(box);
  [['x', ks.x], ['y', ks.y]].forEach(function(a){
    var k = a[1]; if(!k || !d[a[0]]) return;
    var inp = box.querySelector('input[data-k="' + k + '"]'), lo = inp && inp.min !== '' ? Number(inp.min) : -1e6, hi = inp && inp.max !== '' ? Number(inp.max) : 1e6;
    st.p[k] = Number(Math.max(lo, Math.min(hi, st.p[k] + d[a[0]] * wgStepOf(box, k))).toFixed(6));
  });
  wgUpdate(box);
  wgAnnounce(wgDragText(box, st, h));
});
document.addEventListener('pointerdown', function(e){
  var h = e.target.closest && e.target.closest('.wg-drag'); if(!h) return;
  var fig = h.closest('.wg-fig'), box = fig && fig.closest('.wg'); if(!box || !WIDGET_BY_ID[box.id]) return;
  WIDGET_BY_ID[box.id].userPaused = true;
  WIDGET_BY_ID[box.id].wantPlay = false;
  wgStop(box); wgPredictReset(box);
  var hh = null;
  if(h.hasAttribute('data-dx') || h.hasAttribute('data-dy')) hh = {dx: h.getAttribute('data-dx'), dy: h.getAttribute('data-dy'), ox: Number(h.getAttribute('data-ox')), oy: Number(h.getAttribute('data-oy')), sx: Number(h.getAttribute('data-sx')), sy: Number(h.getAttribute('data-sy'))};
  WG_DRAG = {box: box, fig: fig, id: e.pointerId, h: hh, el: h};
  try { fig.setPointerCapture(e.pointerId); } catch(err) { /* 캡처 못 해도 문서 수준 move 로 이어진다 */ }
  e.preventDefault();
  wgDragTo(e);
});
document.addEventListener('pointermove', function(e){ if(WG_DRAG && e.pointerId === WG_DRAG.id) wgDragTo(e); });
['pointerup', 'pointercancel'].forEach(function(n){ document.addEventListener(n, function(e){
  if(!WG_DRAG || e.pointerId !== WG_DRAG.id) return;
  var st = WIDGET_BY_ID[WG_DRAG.box.id]; if(st) wgAnnounce(wgDragText(WG_DRAG.box, st, WG_DRAG.el));   // 끌기를 놓은 자리의 값을 읽어 준다
  WG_DRAG = null;
}); });
document.addEventListener('input', function(e){
  var inp = e.target, box = inp && inp.closest && inp.closest('.wg');
  if(!box || !inp.hasAttribute('data-k')) return;
  // 재생을 멈추는 것은 재생이 움직이는 그 칸을 손으로 잡았을 때뿐이다 — 체크칸 · 선택 · 다른 슬라이더는 보기만 바꾸므로 재생을 잇는다
  //   (사용자 2026-12-04 반데르발스 위젯 「이상기체 등온선 체크 누렀더니 재생 풀리네」).
  var stI = WIDGET_BY_ID[box.id];
  if(stI && inp.getAttribute('data-k') === WIDGET_KINDS[stI.kind].play){ stI.userPaused = true; stI.wantPlay = false; wgStop(box); }
  wgPredictReset(box);
  // 수 칸도 선언한 끝값 안으로 — 사양 밖 값(예: ε/D 음수)은 계산을 NaN 으로 무너뜨린다(제미나이 G2C-CRIT-017). 빈 칸 · 숫자 아님은 wgInputHandle 이 맡는다.
  wgInputHandle(box, inp);
});

// ★ 삽화 짚어 보기 — 한 삽화 위의 여러 대상을 **하나씩** 진하게 두고 나머지를 흐린다
//   (2026-09-14 사용자 *"하나의 삽화에 대해 순차적인 설명이잖아 … 얘네만 색 살리고 나머진 흐리게"*).
//   선언 `diagrams[].spotlight = [{focus:[그룹 id…], caption}]`.
//   ★ 기본은 슬라이드 켜짐 · 첫 장(1 / N)이다 — 유도 슬라이드와 같다(2026-09-14 사용자 *"전체 보기 말고 1장을
//     디폴트로 … 슬라이드 끄기를 버튼 하나 만들어서 해제하면 전체 보기로"*). 넘김은 1 → N 한 방향, 양 끝에서 그쪽
//     버튼이 꺼진다. 슬라이드를 끄면 전체 보기(흐림 없음 · 모든 단계 본문 · 전체 캡션)이고 넘김 버튼이 숨는다.
//   켜짐/꺼짐은 보기 설정 레지스트리(`viewerSettings.spotSlideMode`)에 둔다 — 유도 슬라이드와 같은 저장 경로.
//   SVG 안 `class='spot-overview'` 는 전체 보기에서만 보인다 — 전체 캡션이 단계 설명과 함께 뜨지 않게(지적 18).
var SPOTLIGHT_BY_FIG = {};
var SPOTLIGHT_DIM = 0.22;   // 흐린 대상의 불투명도 — 윤곽은 남고 색은 물러나는 값(렌더에서 고름)
//   단계마다 `rest: "dim"`(기본 · 생략) 또는 `"hide"` — hide 는 focus 밖 그룹을 흐리지 않고 감춘다(visibility). 빌드 spotlight_rest_issues 가 값을 막는다.
function spotlightOn(){ return !(typeof isV26Viewer === 'function' && isV26Viewer()) && !!viewerSettings.spotSlideMode; }
function spotlightBar(d){
  // §6-1: v2.6 뷰어에서는 구판 spotSlideMode([슬라이드: 꺼짐] / 전체 보기) 막대와 반투명 디밍을 생성하지 않는다.
  if(typeof isV26Viewer === 'function' && isV26Viewer()) return '';
  var s = d && d.spotlight;
  if(!s || !s.length) return '';
  // 한 장뿐이면 넘길 것이 없다 — 단계 본문만 두고 막대는 안 그린다(유도 슬라이드와 같은 판정)
  if(s.length < 2) return (d._spotHtml || []).filter(Boolean).map(function(h){ return '<div class="spot-body">' + h + '</div>'; }).join('');
  var spec = SPOTLIGHT_BY_FIG[d.id] = {steps: s, at: 0};
  // 단계가 맡은 본문(`renderTheoryBody` 가 `_spotHtml` 로 옮겨 둔다)은 삽화 바로 아래에 두고 단계와 함께 넘긴다
  var parts = d._spotHtml || [];
  var body = parts.some(Boolean) ? '<div class="spot-body">' + s.map(function(st, k){
    return parts[k] ? '<div class="spot-step" data-step="' + k + '">' + parts[k] + '</div>' : '';
  }).join('') + '</div>' : '';
  // 상자가 문서에 붙은 뒤 첫 상태(켜짐이면 1 장)를 입힌다 — SVG 그룹 흐림은 DOM 이 있어야 걸린다
  setTimeout(function(){ var box = document.getElementById(d.id); if(box) applySpotlight(box, spec); }, 0);
  return body + '<div class="spot-bar" data-spot="' + esc(d.id) + '">' +
    '<button type="button" class="tool-toggle spot-toggle" data-setting-keys="spotSlideMode">슬라이드: 켜짐</button>' +
    '<span class="spot-caption"></span>' +
    '<span class="spot-nav">' +
      '<button type="button" class="motion-play spot-btn" data-dir="-1">← 이전</button>' +
      '<button type="button" class="motion-play spot-btn" data-dir="1">다음 →</button>' +
    '</span>' +
  '</div>';
}
function applySpotlight(box, spec){
  if(!box || !spec) return;
  var ids = [];
  spec.steps.forEach(function(st){ (st.focus || []).forEach(function(g){ if(ids.indexOf(g) === -1) ids.push(g); }); });
  if((typeof isV26Viewer === 'function' && isV26Viewer()) || (box.closest && box.closest('.sec-stage'))){
    ids.forEach(function(gid){
      var el = box.querySelector('svg [id="' + String(gid).replace(/"/g, '\\"') + '"]');
      if(el){ el.style.opacity = ''; el.style.visibility = ''; }
    });
    return;
  }
  var on = spotlightOn();
  var cur = on ? spec.steps[spec.at] : null;
  var toggle = box.querySelector('.spot-toggle');
  if(toggle) toggle.textContent = '슬라이드: ' + (on ? '켜짐' : '꺼짐');
  var nav = box.querySelector('.spot-nav');
  if(nav) nav.hidden = !on;
  ids.forEach(function(gid){
    var el = box.querySelector('svg [id="' + String(gid).replace(/"/g, '\\"') + '"]');
    if(!el){ console.warn('[짚어 보기] 삽화에서 그룹을 못 찾았다 — ' + gid); return; }
    var lit = !cur || (cur.focus || []).indexOf(gid) !== -1, hide = !lit && cur.rest === 'hide';
    el.style.opacity = lit || hide ? '' : String(SPOTLIGHT_DIM);
    el.style.visibility = hide ? 'hidden' : '';   // 단계 `rest: "hide"` — 예측 단계에서 흐린 답이 비쳐 보이지 않게(계측 ch07 alias-rows, 2026-12-03). 없으면 흐림
  });
  box.querySelectorAll('svg .spot-overview').forEach(function(el){ el.style.display = cur ? 'none' : ''; });
  // 전체 보기에서는 모든 단계의 본문을, 단계에서는 그 단계 것만 — 유도 슬라이드의 켜짐/꺼짐과 같다
  box.querySelectorAll('.spot-step').forEach(function(el){
    el.hidden = !!cur && Number(el.getAttribute('data-step')) !== spec.at;
  });
  var cap = box.querySelector('.spot-caption');
  // 단계 캡션도 산문이라 \( \) 수식을 담는다 — textContent 로 넣으면 날것 LaTeX 가 찍혔다(2026-12-04 G2C-CRIT-028, 시스템제어 ch06 · ch10 · 전전 ch01 5곳).
  //   fmtOne 이 esc 를 먼저 거쳐 HTML 을 내므로 innerHTML 로 넣는다(회귀 test_spotlight_caption_renders_math_2026_12_04).
  if(cap) cap.innerHTML = cur ? (spec.at + 1) + ' / ' + spec.steps.length + ' — ' + fmtOne(cur.caption || '')
                              : '전체 보기';
  box.querySelectorAll('.spot-btn').forEach(function(b){
    b.disabled = Number(b.getAttribute('data-dir')) < 0 ? spec.at <= 0 : spec.at >= spec.steps.length - 1;
  });
}
document.addEventListener('click', function(e){
  var t = e.target.closest && e.target.closest('.spot-btn, .spot-toggle');
  if(!t || t.disabled) return;
  var bar = t.closest('.spot-bar');
  var spec = bar && SPOTLIGHT_BY_FIG[bar.getAttribute('data-spot')];
  if(!spec) return;
  if(t.classList.contains('spot-toggle')){
    updateViewerSettings({spotSlideMode: !viewerSettings.spotSlideMode});
    // 켜짐/꺼짐은 모든 짚어 보기 삽화에 같이 걸린다 — 한 장에 여럿이면 하나만 바뀌면 설정이 둘로 갈린다
    Object.keys(SPOTLIGHT_BY_FIG).forEach(function(id){
      var box = document.getElementById(id);
      if(box) applySpotlight(box, SPOTLIGHT_BY_FIG[id]);
    });
    return;
  }
  spec.at = Math.max(0, Math.min(spec.steps.length - 1, spec.at + Number(t.getAttribute('data-dir'))));
  applySpotlight(bar.closest('.diagram-box'), spec);
});

// ★ 삽화 동작 — 선언(`diagrams[].motion`)을 **읽는 쪽**. 정본 설계는
//   `docs/2026-09-07-삽화-동작-사양.md`, 재는 쪽은 `tools/buildlib/motion.py` 다.
//
// **화면에 절반 이상 보이면 저절로 재생하고 되풀이한다 · 나가면 멈춘다 · 「일시정지」「정지」로 끈다.**
//   사용자 2026-11-22 「이전에 자동 재생을 막은 이유는 따로 있었을 듯 하고 지금 와서는 그럴 이유가 없어보이는데
//   기본 재생으로 하고 대신 일시정지나 중지 누르면 …」. 옛 규약(2026-08-19 글로우·페이드 물림 근거의
//   자동 재생 금지)을 뒤집었다. 움직임 줄이기 설정은 자동 재생 없음 · 막대도 숨김(기존 그대로).
//
// ★★ 사양이 적은 `@keyframes` 생성 대신 **Web Animations API** 를 쓴다. 뜻은 같다 —
//   «선언 하나에서 나온다» — 이고, 두 가지가 낫다: ⑴ 삽화마다 CSS 규칙을 공유 자산에
//   찍어 넣지 않는다(장마다 다시 실리는 것을 막으려고 뷰어를 갈라 놓은 그 이유) ⑵ `grow`
//   의 대시 길이가 `getTotalLength()` 로 **런타임 실측**이라 빌드가 길이를 미리 못 재는
//   자리가 없다. 사양 문서에 정정으로 적어 둔다.
var MOTION_FRAME_MS = 250;   // 12프레임 상한에서 3초. 한 번 보고 따라갈 수 있는 길이다.
// 삽화 id → 선언. HTML 문자열에 선언을 실어 나르면 따옴표 이스케이프가 한 겹 더 생기고,
// 그 자리는 이 뷰어가 이미 여러 번 다친 곳이다. 그릴 때 등록하고 누를 때 찾는다.
var MOTION_BY_FIG = {};
// 조작 상태는 선언(id) 하나가 아니라 **화면의 삽화 상자 하나**에 붙인다. 같은 선언을
// 미리보기·본문이 함께 쓸 때 서로의 일시정지가 섞이지 않게 하려는 것이다.
var MOTION_STATE_BY_FIG = {};

// 같은 삽화의 다른 글(캡션 · 그림 속 글자)이 이미 「모식」이라고 알렸으면 재생 줄 캡션의 「(… 모식 …)」 꼬리는 뺀다 —
//   「곡선 모양은 모식입니다」 와 「(곡선 모양은 모식)」 이 한 그림에 두 번 떴다(2층 QA 2026-11-23: 기재 ch08 · ch11 · 열역학 ch06 등).
//   재생 줄 캡션만 「모식」을 말하면(다른 곳에 없으면) 그대로 둔다 — 안내가 사라지면 안 된다. 쉼표 뒤 꼬리도 같이 뺀다.
function motionCaptionOnce(d, m){
  var cap = String(m.caption || '');
  if(cap.indexOf('모식') < 0) return cap;
  // 화면에 실리는 글만 본다(svg · 제목 · 캡션) — 저자 전용 제작 기록에 「모식」이 있어도 독자에게는 안 보인다.
  var other = [d.svg, d.title, d.caption, d.note].join(' ');
  if(other.indexOf('모식') < 0) return cap;
  return cap.replace(/\s*[(][^()]*모식[^()]*[)]/g, '').replace(/[,\uFF0C]\s*[^,\uFF0C()]*모식[^,\uFF0C()]*$/, '').trim();
}
function motionBar(d){
  var m = d && d.motion;
  if(!m || !m.tracks || !m.tracks.length) return '';
  MOTION_BY_FIG[d.id] = m;
  return '<div class="motion-bar">' +
    '<span class="motion-caption">' + fmtText(motionCaptionOnce(d, m)) + '</span>' +
    '<span class="motion-status" aria-live="polite"></span>' +
    '<span class="motion-controls">' +
      // 「동작 보기」 는 이전·다음 사이가 아니라 옆에 — 한 쌍인 이전·다음을 가르지 않는다(전전 ch01 E23)
      '<button type="button" class="motion-play" data-motion-action="play">재생</button>' +
      '<button type="button" class="motion-step" data-motion-action="prev" aria-label="이전 단계">← 이전</button>' +
      '<button type="button" class="motion-step" data-motion-action="next" aria-label="다음 단계">다음 →</button>' +
      '<button type="button" class="motion-reset" data-motion-action="reset">정지</button>' +
    '</span>' +
  '</div>';
}

// ★ `rotate`·`morph`·`spotlight`(2026-09-24, 사양 둘째 확장·무대 조명). 재는 쪽과 같은 규칙:
//   변환은 이동 → 회전 순서(목록에서 translate 가 앞) · 회전 중심은 저자가 준 pivot(viewBox 좌표) ·
//   morph 는 점 짝 보간 · 조명은 최상위 자식 단위로 0.25 까지 어둡게 하고 구간 끝에서 돌아온다.
//   morph 와 조명은 속성·여러 요소를 건드려 Web Animations 로 못 적으므로 requestAnimationFrame 으로 민다.
var MOTION_SPOT_DIM = 0.25, MOTION_SPOT_RAMP = 0.15;
var MOTION_MORPH_ATTRS = ['x1', 'y1', 'x2', 'y2', 'points'];
function motionTrackKeyframes(track, el){
  var from = Number(track.from), to = Number(track.to);
  if(track.attr === 'opacity') return [{opacity: from}, {opacity: to}];
  if(track.attr === 'rotate' && track.pivot){
    el.style.transformBox = 'view-box';
    el.style.transformOrigin = Number(track.pivot[0]) + 'px ' + Number(track.pivot[1]) + 'px';
    return [{transform: 'rotate(' + from + 'deg)'}, {transform: 'rotate(' + to + 'deg)'}];
  }
  if(track.attr === 'dx') return [{transform: 'translate(' + from + 'px,0)'},
                                  {transform: 'translate(' + to + 'px,0)'}];
  if(track.attr === 'dy') return [{transform: 'translate(0,' + from + 'px)'},
                                  {transform: 'translate(0,' + to + 'px)'}];
  if(track.attr === 'grow'){
    var len = el.getTotalLength ? el.getTotalLength() : 0;
    if(!len) return null;
    el.style.strokeDasharray = len;
    return [{strokeDashoffset: len * (1 - from)}, {strokeDashoffset: len * (1 - to)}];
  }
  return null;
}

function motionFrameCount(motion){
  return Math.max(2, Math.round(Number(motion.frames) || 2));
}
function totalMotionDuration(motion){
  var duration = motion.durationMs;
  return typeof duration === 'number' && Number.isFinite(duration)
    && Number.isInteger(duration) && duration >= 1000 && duration <= 30000
    ? duration : motionFrameCount(motion) * MOTION_FRAME_MS;
}
// 다단계 동작의 중간 정지 — 어떤 트랙도 움직이지 않는 경계(중간 형태)마다 이만큼 멈춘다.
// 1100ms 는 전전 ch02 네 그림에서 사용자가 고른 중간 대기다(2026-10-03 「2.1초 → 1.1초」).
// 유효한 durationMs 를 준 선언은 저자가 at 간격으로 대기를 이미 짠 것이라 더하지 않는다.
var MOTION_STAGE_HOLD_MS = 1100;
function motionRestPoints(motion){
  var spans = (motion.tracks || []).filter(function(t){ return t && t.at; }).map(motionBounds);
  var rests = [];
  spans.forEach(function(s){
    var r = s[1];
    if(r <= 0 || r >= 1 || rests.indexOf(r) >= 0) return;
    if(spans.some(function(o){ return o[0] < r && r < o[1]; })) return;
    if(spans.some(function(o){ return o[0] >= r && o[1] > o[0]; })) rests.push(r);
  });
  return rests.sort(function(a, b){ return a - b; });
}
// 진행도(0~1) ↔ 경과 시간(ms). 중간 정지점 r 에서 시작하는 트랙은 정지 뒤에, 끝나는 트랙은 정지 전에 놓인다.
function motionTimeline(motion){
  var base = totalMotionDuration(motion);
  var hold = base === motion.durationMs ? 0 : MOTION_STAGE_HOLD_MS;
  var rests = hold ? motionRestPoints(motion) : [];
  function count(p, inclusive){
    return rests.filter(function(r){ return inclusive ? r <= p : r < p; }).length;
  }
  return {
    total: base + hold * rests.length,
    start: function(p){ return p * base + hold * count(p, true); },
    end: function(p){ return p * base + hold * count(p, false); },
    progress: function(t){
      var shift = 0;
      for(var i = 0; i < rests.length; i++){
        var arrive = rests[i] * base + shift;
        if(t <= arrive) break;
        if(t <= arrive + hold) return rests[i];
        shift += hold;
      }
      return Math.max(0, Math.min(1, (t - shift) / base));
    }
  };
}
function motionBounds(track){
  var at = track.at || [0, 1];
  var a = Math.max(0, Math.min(1, Number(at[0])));
  return [a, Math.max(a, Math.min(1, Number(at[1])))];
}
function motionValue(track, progress){
  var bounds = motionBounds(track), a = bounds[0], b = bounds[1];
  var t = b === a ? (progress >= b ? 1 : 0) : Math.max(0, Math.min(1, (progress - a) / (b - a)));
  // `easeInOut`은 정지 단계에도 같은 완만한 방향감을 남긴다. 재생은 아래 Web Animations
  // API의 표준 ease-in-out으로 맡겨 브라우저마다의 실제 보간을 보존한다.
  if(track.ease === 'easeInOut') t = t * t * (3 - 2 * t);
  return Number(track.from) + (Number(track.to) - Number(track.from)) * t;
}
function rememberMotionStyle(state, el){
  for(var i = 0; i < state.styles.length; i++) if(state.styles[i].el === el) return;
  var attrs = {};
  MOTION_MORPH_ATTRS.forEach(function(name){ attrs[name] = el.getAttribute(name); });
  state.styles.push({el: el, opacity: el.style.opacity, transform: el.style.transform,
                     transformBox: el.style.transformBox, transformOrigin: el.style.transformOrigin,
                     strokeDasharray: el.style.strokeDasharray, strokeDashoffset: el.style.strokeDashoffset,
                     attrs: attrs});
}
function restoreMotionStyles(state){
  state.styles.forEach(function(saved){
    saved.el.style.opacity = saved.opacity;
    saved.el.style.transform = saved.transform;
    saved.el.style.transformBox = saved.transformBox;
    saved.el.style.transformOrigin = saved.transformOrigin;
    saved.el.style.strokeDasharray = saved.strokeDasharray;
    saved.el.style.strokeDashoffset = saved.strokeDashoffset;
    MOTION_MORPH_ATTRS.forEach(function(name){
      var v = saved.attrs[name];
      if(v === null) saved.el.removeAttribute(name); else saved.el.setAttribute(name, v);
    });
  });
}
function motionTopLevel(state){
  var svg = state.box.querySelector('svg');
  return svg ? Array.prototype.slice.call(svg.children) : [];
}
function spotlightLevel(track, progress){
  var bounds = motionBounds(track), a = bounds[0], b = bounds[1];
  if(progress <= a || progress >= b) return 0;
  var ramp = MOTION_SPOT_RAMP * (b - a);
  return ramp > 0 ? Math.min(1, Math.min(progress - a, b - progress) / ramp) : 1;
}
// morph 점과 조명 — 정지 단계와 재생 루프가 같은 함수를 부른다.
function applyDrivenMotion(state, progress){
  var active = [], lit = {};
  (state.motion.tracks || []).forEach(function(track){
    if(!track || !track.at) return;
    if(track.attr === 'morph' && track.points_from && track.points_to){
      var el = state.box.querySelector('[id="' + track.target + '"]');
      var r = motionValue({at: track.at, ease: track.ease, from: 0, to: 1}, progress);
      var pts = track.points_from.map(function(p, i){
        var q = track.points_to[i] || p;
        return [Number(p[0]) + (Number(q[0]) - Number(p[0])) * r, Number(p[1]) + (Number(q[1]) - Number(p[1])) * r];
      });
      if(el && el.tagName.toLowerCase() === 'line' && pts.length === 2){
        el.setAttribute('x1', pts[0][0]); el.setAttribute('y1', pts[0][1]);
        el.setAttribute('x2', pts[1][0]); el.setAttribute('y2', pts[1][1]);
      } else if(el){
        el.setAttribute('points', pts.map(function(p){ return p[0] + ',' + p[1]; }).join(' '));
      }
    }
    if(track.spotlight && spotlightLevel(track, progress) > 0){
      active.push(track);
      track.spotlight.forEach(function(id){ lit[id] = true; });
    }
  });
  var level = 0;
  active.forEach(function(track){ level = Math.max(level, spotlightLevel(track, progress)); });
  var factor = 1 - (1 - MOTION_SPOT_DIM) * level;
  motionTopLevel(state).forEach(function(child){
    var keep = Object.keys(lit).some(function(id){
      return child.id === id || !!child.querySelector('[id="' + id + '"]');
    });
    if(keep || !active.length) return;
    var base = Number(child.getAttribute('opacity'));
    child.style.opacity = (isNaN(base) || child.getAttribute('opacity') === null ? 1 : base) * factor;
  });
}
function motionLoop(state, run){
  if(state.run !== run || !state.playing) return;
  var progress = motionTimeline(state.motion).progress(state.elapsed + Math.max(0, Date.now() - state.startedAt));
  applyDrivenMotion(state, progress);
  if(progress < 1) requestAnimationFrame(function(){ motionLoop(state, run); });
}
// 「이전·다음」의 단계는 선언 프레임이 아니라 **뜻 있는 구간**이다 — 시작 · 중간 정지점(어떤 트랙도 움직이지 않는 경계) · 완료.
//   사용자 2026-10-08 「12단계 걸쳐서 작동한다는건 전혀 중요하지 않아 … 다음 누르면 확실히 다음 동작으로 넘어가게 · 변경된것만 색」
//   (SYS-20261008-MOTION-STAGE-STEPS). 정지점이 없는 한 동작은 시작·완료 두 단계다.
function motionStages(motion){
  return [0].concat(motionRestPoints(motion), [1]);
}
// 한 구간에서 움직인 대상만 남기고 나머지 최상위 그룹을 이만큼 흐린다(정지된 진하기 — 깜빡임·글로우 없음).
var MOTION_CHANGE_DIM = 0.3;
function motionChangedTargets(motion, a, b){
  var ids = {};
  (motion.tracks || []).forEach(function(t){
    if(!t || !t.target || !t.at) return;
    var s = motionBounds(t);
    if((s[1] > s[0] && s[0] < b && s[1] > a) || (s[1] === s[0] && s[0] > a && s[0] <= b)) ids[t.target] = true;
  });
  return Object.keys(ids);
}
function highlightMotionChange(state, span){
  if(!span) return;
  var ids = motionChangedTargets(state.motion, span[0], span[1]);
  if(!ids.length) return;
  motionTopLevel(state).forEach(function(child){
    var tag = child.tagName.toLowerCase();
    if(tag === 'defs' || tag === 'style' || tag === 'title' || tag === 'desc') return;
    var keep = ids.some(function(id){ return child.id === id || !!child.querySelector('[id="' + id + '"]'); });
    if(keep) return;
    var cur = child.style.opacity === '' ? 1 : Number(child.style.opacity);
    child.style.opacity = (isNaN(cur) ? 1 : cur) * MOTION_CHANGE_DIM;
  });
}
function motionState(box, motion){
  if(box._motionState) return box._motionState;
  var state = {box: box, motion: motion, frame: motionStages(motion).length - 1,
               animations: [], styles: [], playing: false, paused: false, timer: 0, run: 0,
               elapsed: 0, startedAt: 0, stepping: false};
  (motion.tracks || []).forEach(function(track){
    if(!track || !track.target) return;
    var el = box.querySelector('[id="' + track.target + '"]');
    if(el) rememberMotionStyle(state, el);
  });
  // 조명·변경 강조가 최상위 그룹의 opacity 를 쓰므로 언제나 기억해 둔다.
  motionTopLevel(state).forEach(function(child){ rememberMotionStyle(state, child); });
  box._motionState = state;
  MOTION_STATE_BY_FIG[box.id] = state;
  return state;
}
function motionBarFor(state){
  return state.box.querySelector('.motion-bar');
}
function syncMotionControls(state){
  var bar = motionBarFor(state);
  if(!bar) return;
  var count = motionStages(state.motion).length, play = bar.querySelector('.motion-play');
  var prev = bar.querySelector('[data-motion-action="prev"]');
  var next = bar.querySelector('[data-motion-action="next"]');
  var reset = bar.querySelector('[data-motion-action="reset"]');
  var status = bar.querySelector('.motion-status');
  var busy = state.playing || state.stepping;
  if(play){ play.textContent = state.playing ? '일시정지' : '재생'; play.setAttribute('aria-pressed', state.playing ? 'true' : 'false'); }
  if(play) play.disabled = state.stepping;
  if(prev) prev.disabled = busy || state.frame <= 0;
  if(next) next.disabled = busy || state.frame >= count - 1;
  if(reset) reset.disabled = !busy && !state.paused && state.frame >= count - 1;
  if(status) status.textContent = state.playing ? '재생 중' : (state.paused ? '일시정지' : state.stepping ? '단계 ' + (state.frame + 2) + ' / ' + count :
    (state.frame === 0 ? '시작 · 단계 1 / ' + count :
     (state.frame === count - 1 ? '완료 · 단계 ' + count + ' / ' + count :
      '단계 ' + (state.frame + 1) + ' / ' + count)));
}
function cancelMotion(state){
  clearTimeout(state.timer);
  state.timer = 0;
  state.run += 1;
  state.animations.forEach(function(anim){ anim.cancel(); });
  state.animations = [];
  state.playing = false;
  state.paused = false;
  state.stepping = false;
  state.elapsed = 0;
  state.startedAt = 0;
}
// 단계 frame(뜻 있는 구간의 경계 번호)에 정지한다. span 을 주면 그 구간에서 움직인 것만 남기고 나머지를 흐린다.
function applyMotionFrame(state, frame, span){
  cancelMotion(state);
  var stages = motionStages(state.motion), count = stages.length;
  state.frame = Math.max(0, Math.min(count - 1, frame));
  restoreMotionStyles(state);
  // 마지막은 저자가 정적으로 그린 완료 그림이다. inline style을 비워야 reduced-motion과
  // 정지 화면도 같은 완료 상태를 공유한다.
  if(state.frame < count - 1) applyMotionProgress(state, stages[state.frame]);
  highlightMotionChange(state, span);
  syncMotionControls(state);
}
// 「다음」 — 지금 단계에서 다음 단계까지 그 구간만 매끄럽게 움직이고 멈춘다(정지 단계와 같은 함수로 민다).
function stepMotion(state, dir){
  var stages = motionStages(state.motion), from = state.frame;
  var to = Math.max(0, Math.min(stages.length - 1, from + dir));
  if(to === from) return;
  if(dir < 0){ applyMotionFrame(state, to, to > 0 ? [stages[to - 1], stages[to]] : null); return; }
  cancelMotion(state);
  var p0 = stages[from], p1 = stages[to], run = state.run, t0 = Date.now();
  var dur = Math.max(300, (p1 - p0) * totalMotionDuration(state.motion));
  state.stepping = true;
  syncMotionControls(state);
  // 도착은 타이머가 정한다 — 숨은 탭에서는 requestAnimationFrame 이 멈춰 단계가 끝나지 않는다(2026-10-08 실측).
  state.timer = setTimeout(function(){ if(state.run === run) applyMotionFrame(state, to, [p0, p1]); }, dur + 34);
  (function tick(){
    if(state.run !== run) return;
    var k = Math.min(1, (Date.now() - t0) / dur);
    restoreMotionStyles(state);
    applyMotionProgress(state, p0 + (p1 - p0) * k);
    if(k < 1) requestAnimationFrame(tick);
  })();
}
function applyMotionProgress(state, progress){
  var moves = [];
    (state.motion.tracks || []).forEach(function(track){
      if(!track || !track.target || !track.at) return;
      var el = state.box.querySelector('[id="' + track.target + '"]');
      if(!el) return;
      var value = motionValue(track, progress);
      if(track.attr === 'opacity') el.style.opacity = value;
      if(track.attr === 'dx' || track.attr === 'dy' || track.attr === 'rotate'){
        var mv = null;
        moves.forEach(function(m){ if(m.el === el) mv = m; });
        if(!mv){ mv = {el: el, tx: 0, ty: 0, rot: null, pivot: null}; moves.push(mv); }
        if(track.attr === 'dx') mv.tx = value;
        if(track.attr === 'dy') mv.ty = value;
        if(track.attr === 'rotate'){ mv.rot = value; mv.pivot = track.pivot; }
      }
      if(track.attr === 'grow'){
        var len = el.getTotalLength ? el.getTotalLength() : 0;
        if(len){ el.style.strokeDasharray = len; el.style.strokeDashoffset = len * (1 - value); }
      }
    });
    // 이동 → 회전: 목록에서 translate 가 앞이라 점은 pivot 둘레로 먼저 돌고 그다음 옮겨진다.
    // 단일 규약 = 「저자 transform 속성 위에 트랙을 더한다」(재생 composite 'add' · 빌드 motion.apply_track 과 같다).
    //   inline style.transform 은 SVG transform 속성을 덮어쓰므로, 속성 행렬을 앞에 다시 붙여 둘이 같은 자리를 그린다
    //   (2026-11-27 기공 ch19 사출 금형 — 정지는 덮어쓰기 · 재생은 더하기라 100 열린 채 시작해 200 으로 튐). 새 그림은 빌드
    //   motion_issues 가 트랙 대상의 transform 속성을 막는다 — 이 줄은 옛 그림 · 놓친 그림의 두 번째 방어선.
    moves.forEach(function(mv){
      var base = '';
      try {
        var bv = mv.el.transform && mv.el.transform.baseVal;
        if(bv && bv.numberOfItems){ var m = bv.consolidate().matrix; base = 'matrix(' + [m.a, m.b, m.c, m.d, m.e, m.f].join(',') + ') '; }
      } catch(e){}
      var t = base + 'translate(' + mv.tx + 'px,' + mv.ty + 'px)';
      if(mv.rot !== null && mv.pivot){
        mv.el.style.transformBox = 'view-box';
        mv.el.style.transformOrigin = Number(mv.pivot[0]) + 'px ' + Number(mv.pivot[1]) + 'px';
        t += ' rotate(' + mv.rot + 'deg)';
      }
      mv.el.style.transform = t;
    });
    applyDrivenMotion(state, progress);
}
function finishMotion(state, run){
  if(state.run !== run || state.paused) return;
  // `fill: both` 효과는 Animation 객체가 살아 있는 동안 inline style보다 위에서 합성된다.
  // 배열만 비우면 다음 초기화에도 마지막 키프레임이 남으므로, 완료 시에도 취소한 뒤 저자의
  // 정적 완료 그림으로 되돌린다. 1회 재생 완료 후 무한 루프 없이 100% 완성 상태에서 멈춘다(2026-12-25).
  state.animations.forEach(function(anim){ anim.cancel(); });
  state.animations = [];
  state.playing = false;
  state.paused = false;
  state.elapsed = 0;
  state.startedAt = 0;
  state.frame = motionStages(state.motion).length - 1;
  restoreMotionStyles(state);
  syncMotionControls(state);
}
function startMotion(state){
  if(state.paused){
    state.paused = false;
    state.playing = true;
    state.animations.forEach(function(anim){ anim.play(); });
    state.startedAt = Date.now();
    state.timer = setTimeout(function(){ finishMotion(state, state.run); },
      Math.max(1, motionTimeline(state.motion).total - state.elapsed) + 34);
    motionLoop(state, state.run);
    syncMotionControls(state);
    return;
  }
  applyMotionFrame(state, 0);
  // 첫 단계 정지 그림이 inline transform 에 이동·회전을 이미 넣어 둔다. 재생 트랙은 composite 'add' 라
  // 그 위에 한 번 더 쌓이면 이동·회전이 두 배가 된다 — 재생 전에 inline transform 을 비운다(fill 'both' 가 시작값을 잡는다).
  state.styles.forEach(function(saved){ saved.el.style.transform = saved.transform; });
  var run = state.run, timeline = motionTimeline(state.motion), total = timeline.total;
  state.playing = true;
  state.elapsed = 0;
  state.startedAt = Date.now();
  // 변환 트랙은 composite 'add' 로 쌓인다 — 이동을 먼저 만들고 회전을 뒤에 둬야 목록이 이동 → 회전이다.
  var order = {dx: 0, dy: 0, rotate: 1};
  (state.motion.tracks || []).slice().sort(function(p, q){
    return (order[p && p.attr] || 0) - (order[q && q.attr] || 0);
  }).forEach(function(track){
    if(!track || !track.target || !track.at) return;
    var el = state.box.querySelector('[id="' + track.target + '"]');
    if(!el) return;
    var bounds = motionBounds(track), frames = motionTrackKeyframes(track, el);
    if(!frames) return;
    var isMove = track.attr === 'dx' || track.attr === 'dy' || track.attr === 'rotate';
    var anim = el.animate(frames, {duration: Math.max(1, timeline.end(bounds[1]) - timeline.start(bounds[0])),
      delay: timeline.start(bounds[0]), fill: 'both', composite: isMove ? 'add' : 'replace',
      easing: track.ease === 'easeInOut' ? 'ease-in-out' : 'linear'});
    state.animations.push(anim);
  });
  state.timer = setTimeout(function(){ finishMotion(state, run); }, total + 34);
  motionLoop(state, run);
  syncMotionControls(state);
}
function pauseMotion(state){
  if(!state.playing) return;
  clearTimeout(state.timer);
  state.timer = 0;
  var timeline = motionTimeline(state.motion);
  state.elapsed = Math.min(timeline.total,
    state.elapsed + Math.max(0, Date.now() - state.startedAt));
  state.startedAt = 0;
  state.animations.forEach(function(anim){ anim.pause(); });
  state.playing = false;
  state.paused = true;
  // 멈춘 곳보다 앞선 단계로 «다음»이 되돌아가지 않게, 현재 경과 시간에 이미 지난 마지막
  // 선언 프레임을 상태에 남긴다. 다음은 그 프레임의 바로 다음에서 시작한다.
  var reached = timeline.progress(state.elapsed), stages = motionStages(state.motion);
  state.frame = 0;
  stages.forEach(function(p, i){ if(p <= reached && i < stages.length - 1) state.frame = i; });
  syncMotionControls(state);
}
function playMotion(box, motion){
  var state = motionState(box, motion);
  if(state.playing){ state.userPaused = true; pauseMotion(state); animPausedSet(box.id, true); }
  else { state.userPaused = false; state.stopped = false; startMotion(state); animPausedSet(box.id, false); }
}
// 화면에 보이는 동안 저절로 돌고 되풀이한다. 끝 → 이 간격만큼 쉬고 처음부터.
// 1200ms 는 완료 그림을 한 박자 읽을 고른 값이다(잰 값 아님 · 사용자 2026-11-22 이 간격은 안 정함).
var MOTION_LOOP_GAP_MS = 1200;
function motionLoopable(state){
  return !MOTION_REDUCED && !state.stopped && !state.userPaused && state.visible !== false;
}
function motionScheduleRestart(state){
  if(!motionLoopable(state)) return;
  var run = state.run;
  state.timer = setTimeout(function(){
    if(state.run === run && !state.playing && !state.paused && motionLoopable(state)) startMotion(state);
  }, MOTION_LOOP_GAP_MS);
}
// 화면 안/밖 전환(2026-12-25 기본 일시정지 정책) — 화면 진입 시 자동 재생하지 않으며,
//   사용자가 재생 중인 상태로 화면 밖으로 벗어날 때만 자동으로 일시정지한다.
function motionVisibility(state, visible){
  state.visible = visible;
  if(!visible){
    clearTimeout(state.timer);
    if(state.playing) pauseMotion(state);
    return;
  }
}
var MOTION_IO = window.IntersectionObserver && new IntersectionObserver(function(entries){
  entries.forEach(function(en){
    var box = en.target, st = box._motionState;
    if(!st) return;
    // 삽화가 화면보다 커서 절반이 못 보이는 경우도 «화면의 절반 이상을 채우면» 보인 것으로 센다.
    var seen = en.intersectionRatio >= 0.5 ||
      (en.rootBounds && en.intersectionRect.height >= 0.5 * en.rootBounds.height);
    motionVisibility(st, !!en.isIntersecting && seen);
  });
}, {threshold: [0, 0.25, 0.5, 0.75, 1]});

document.addEventListener('click', function(ev){
  var btn = ev.target.closest && ev.target.closest('[data-motion-action]');
  if(!btn) return;
  var box = btn.closest('.diagram-box');
  if(!box || !box.id) return;
  var motion = MOTION_BY_FIG[box.id];
  if(!motion) return;
  var state = motionState(box, motion), action = btn.getAttribute('data-motion-action');
  if(action === 'play') playMotion(box, motion);
  // 이전·다음은 사용자가 직접 넘기는 것이라 저절로 다시 돌지 않는다(정지와 같이 «재생»을 눌러야 돈다).
  if(action === 'prev'){ state.userPaused = true; stepMotion(state, -1); }
  if(action === 'next'){ state.userPaused = true; stepMotion(state, 1); }
  if(action === 'reset'){
    cancelMotion(state);
    state.playing = false;
    state.paused = false;
    state.stopped = true;
    state.userPaused = true;
    state.frame = motionStages(state.motion).length - 1;
    restoreMotionStyles(state);
    syncMotionControls(state);
  }
});

// 동작 삽화는 페이지 진입 시 100% 다 그려진 완성 정적 도판 상태(마지막 프레임)로 일시정지해 둔다(2026-12-25 사용자 확정).
//   사용자가 [재생]을 눌렀을 때만 0 → 1 애니메이션을 1회 재생하고, 화면 밖으로 스크롤하면 자동 일시정지한다.
var MOTION_REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function initMotionBoxes(scope){
  if(MOTION_REDUCED || !scope || !scope.querySelectorAll) return;
  Array.prototype.forEach.call(scope.querySelectorAll('.diagram-box'), function(box){
    if(box._motionInit || !box.id || !MOTION_BY_FIG[box.id] || !box.querySelector('.motion-bar')) return;
    box._motionInit = true;
    var mst = motionState(box, MOTION_BY_FIG[box.id]);
    mst.frame = motionStages(mst.motion).length - 1;
    mst.stopped = false;
    mst.userPaused = true;
    restoreMotionStyles(mst);
    syncMotionControls(mst);
    if(MOTION_IO) MOTION_IO.observe(box);
  });
}
// 같은 그림을 두 탭에 넣으면 SVG 안쪽 id(화살촉 marker · 무늬 · g-note-1 …)가 한 쪽에 겹친다 — `url(#a)` 가 첫 것을 잡아
//   숨은 탭의 정의를 가리키면 화살촉이 안 그려진다(2층 QA 2026-11-23 · 약 100쪽). 뒤에 온 SVG 의 안쪽 id 와 그 SVG 안의 참조만
//   고쳐 쓴다. 바깥 상자 id(fig-…)는 위젯 · 움직임 · 앵커가 키로 쓰므로 두고, 조건 수치 단추는 자기 상자를 closest 로 찾는다.
//   ★ 바꾸는 것은 그 SVG 안에서 url(#…) · href="#…" 로 **참조되는 id 뿐**이다(2026-12-03 C1133 남은 위험) — 짚어 보기 · 움직임
//     조회 일곱 자리가 상자 안에서 원래 그룹 id(g-note-1 …)로 찾는데, 참조 없는 그룹 id 까지 「id__sN」 으로 바꾸면 겹친 그림의
//     뒤 판에서 못 찾았다. 참조 없는 id 는 겹쳐도 그리기가 안 깨지고, 조회는 전부 자기 상자 안(box.querySelector)이다.
var SVG_ID_SEQ = 0;
function svgReferencedIds(svg){
  var refs = {};
  Array.prototype.forEach.call(svg.querySelectorAll('*'), function(el){
    Array.prototype.forEach.call(el.attributes, function(a){
      var v = a.value, m, re = /url\(#([^)]+)\)/g;
      if(v.indexOf('#') < 0) return;
      while((m = re.exec(v))) refs[m[1]] = true;
      if(v.charAt(0) === '#' && /href$/.test(a.name)) refs[v.slice(1)] = true;
    });
  });
  return refs;
}
function scopeSvgIds(scope){
  if(!scope || !scope.querySelectorAll) return;
  Array.prototype.forEach.call(scope.querySelectorAll('svg:not([data-ids-scoped])'), function(svg){
    svg.setAttribute('data-ids-scoped', '');
    var map = {}, refs = null;
    Array.prototype.forEach.call(svg.querySelectorAll('[id]'), function(el){
      var id = el.id;
      if(document.querySelectorAll('[id="' + id.replace(/"/g, '\\"') + '"]')[0] === el) return;   // 문서에서 첫 것이면 그대로
      if(!refs) refs = svgReferencedIds(svg);
      if(!refs[id]) return;                                                                           // 참조 없는 id 는 그대로(위 ★)
      map[id] = id + '__s' + (++SVG_ID_SEQ);
      el.id = map[id];
    });
    var ids = Object.keys(map);
    if(!ids.length) return;
    Array.prototype.forEach.call(svg.querySelectorAll('*'), function(el){
      Array.prototype.forEach.call(el.attributes, function(a){
        var v = a.value, nv = v;
        if(v.indexOf('#') < 0) return;
        ids.forEach(function(id){
          nv = nv.split('url(#' + id + ')').join('url(#' + map[id] + ')');
          if(nv === '#' + id) nv = '#' + map[id];
        });
        if(nv !== v) el.setAttribute(a.name, nv);
      });
    });
  });
}
new MutationObserver(function(){ initMotionBoxes(document); initVidLoops(document); initWidgetPlay(document); scopeSvgIds(document); })
  .observe(document.documentElement, {childList:true, subtree:true});

// ★ W-36 (2026-07-30, 결함). 답을 펼치면 그 카드의 **가려진 조건 수치도 함께** 드러낸다.
//
// 사용자: *"답 눌렀을 때 만약 조건 수치 보기 안눌러놨으면 뜨게 해야 하지 않니 왜 연계가 안되니"*
//
// 가림의 목적은 *"문제를 먼저 읽게 한다"* 인데 **답을 본 순간 그 목적이 끝난다.**
// 그 뒤의 가림은 기능이 아니라 사고다 — 삽화가 `P_abs = 100.8 kPa` 는 보여주면서
// `SG = 0.81`·`48 cm` 는 계속 감추는, 답만 있고 주어진 값이 없는 그림이 된다.
//
// **단방향이다.** 조건을 열었다고 답까지 열지는 않는다 — 그건 문제를 없애는 것이다.
// ★★ '주어진 조건값' 칩을 **런타임에** 깐다 (열린 날 2026-08-02, 1차 구현 반려 후).
//
// 사용자: *"1장에 이거 하이라이트 왤캐 지저분해보이지."*
// 1차는 CSS `paint-order:stroke` 워시였다 — 글자 윤곽을 두르는 방식이라 **글자 사이가 파여**
// 구름 같은 테두리가 됐다. 칩은 *칸*이지 *후광*이 아니다.
//
// 왜 데이터에 사각형을 못 박나: 글자 상자 크기는 폰트·글자수에 따라 달라지고, 빌드의
// `run_width` 는 라틴을 일괄 0.6em 으로 세는 **추정치**라 칩이 글자보다 넓거나 좁아진다.
// → 브라우저가 실제로 잰 `getBBox()` 를 쓴다. 자를 댈 필요가 없어지고 폰트가 바뀌어도 맞는다.
//
// ★ 호출 지점을 흩지 않는다 — R-7(카운터)이 정확히 그 구조로 새어나갔다. 삽화 HTML 은
//   이론·유도·문풀·연습문제 네 곳에서 주입되므로, 각 렌더러에 한 줄씩 넣으면 **다음 렌더러가
//   생길 때 빠진다.** DOM 변경을 한 곳에서 감시한다. 다만 `display:none` 페이지는 getBBox 가
//   0을 돌려주므로(치수가 없다) 탭을 열 때 한 번 더 부른다 — 그건 DOM 변경이 아니라서
//   감시자가 못 보는 **다른 종류의 신호**다.
// ★★ **표기(칩)와 기능(가림)을 갈랐다** (2026-08-05, 인박스 R-36 · 사용자 승인).
//   사용자: *"Q11 여기 삽화도 힌트 나오는 기호, 값에 대해 규칙이 안지켜졌어. 문풀때 고친것들"*
//   합의: **표기는 통일하고 가림 기능은 연습문제에 안 넣는다**(연습문제는 조건을 보고 스스로
//   푸는 것이라 가릴 이유가 없다).
//   ★ 그런데 착수해 보니 **그 합의를 데이터만으로는 실행할 수 없었다** — 칩을 까는 이 함수가
//     `[data-reveal-mode]` 안에서만 돌아서, `revealMode` 없이 `data-reveal` 만 붙이면
//     **아무 일도 일어나지 않고**, 붙이면 가림까지 딸려 온다. 즉 표기와 기능이 한 덩어리였다.
//     빠뜨린 게 아니라 **갈라 본 적이 없는 구조**다(R-14 가 문풀에서만 필요했기 때문).
//   → 칩은 `data-reveal` **하나**만 보고 깐다. 가리는 것은 CSS `[data-reveal-mode]` 와
//     `조건 수치 보기` 버튼이 계속 맡으므로, `revealMode` 를 안 준 삽화는 **칩만** 얻는다.
//   잠금: test_checks.py::test_given_chip_is_independent_of_reveal_mode
function paintGivenChips(scope){
  var boxes = (scope || document).querySelectorAll('.diagram-box:not(.wg) svg');
  Array.prototype.forEach.call(boxes, function(svg){
    Array.prototype.forEach.call(svg.querySelectorAll('text[data-reveal]'), function(t){
      var prev = t.previousElementSibling;
      if(prev && prev.classList && prev.classList.contains('given-chip')) return;  // 이미 깔림
      var b;
      try { b = t.getBBox(); } catch(e) { return; }
      if(!b || b.width < 1 || b.height < 1) return;   // 숨은 페이지는 0 — 열릴 때 다시 깐다
      var r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('class', 'given-chip');
      r.setAttribute('fill','#e9dfc7');r.setAttribute('stroke','none');
      // 가림(`조건 수치 보기`)과 **같은 속성**을 달아 둔다 — 그래야 기존 CSS·토글이 칩까지
      // 그대로 여닫는다. 칩만 남고 글자가 사라지면 '여기 뭔가 있었다'가 새어 버린다.
      r.setAttribute('data-reveal', t.getAttribute('data-reveal') || '1');
      // getBBox()는 글자 자체의 좌표계다. 같은 부모 아래의 배경도 글자와 함께 회전·이동한다.
      if(t.hasAttribute('transform')) r.setAttribute('transform', t.getAttribute('transform'));
      r.setAttribute('x', (b.x - 4).toFixed(2));
      r.setAttribute('y', (b.y - 1.5).toFixed(2));
      r.setAttribute('width', (b.width + 8).toFixed(2));
      r.setAttribute('height', (b.height + 3).toFixed(2));
      r.setAttribute('rx', '3.5');
      if(t.classList.contains('shown')) r.classList.add('shown');
      if(t.closest('[data-reveal-mode]')&&!t.classList.contains('shown')){
        r.setAttribute('visibility','hidden');t.setAttribute('visibility','hidden');
      }
      t.parentNode.insertBefore(r, t);           // 글자 **앞**에 = 뒤에 깔린다
    });
  });
}
// 선 위에 앉은 그림 글자에 바탕 칸을 깔고 글자를 맨 위 층으로 올린다 — 사용자 2026-11-28(기공 ch21 직교절삭 그림
//   「t_o」 · 「φ」 가 격자선에 겹침) 「배경색 하나 띄우고 텍스트 가장 위쪽 레이어로 둬서 저런 선들에 의해 안겹치게도 가능하잖아」.
//   재는 것: 글자 getBBox 상자가 같은 svg 의 선(line · polyline · M/L/H/V 만 쓴 path, 채움 없음)의 선분과 만나거나
//   무늬 채움(fill=url(…)) 도형 상자와 겹치나. 만나면 글자 바로 뒤에 흰 칸(rect.text-back)을 넣고, 글자와 칸을 부모의 끝으로 옮긴다.
//   못 보는 것: 곡선 path(C · Q · A) 와의 교차 · transform 이 걸린 묶음 사이의 좌표 차이(같은 부모 안 도형만 견준다) ·
//   부모 밖(다른 g) 에서 뒤에 그려진 선 — 그 선은 여전히 위에 온다.
function segHitsBox(x1, y1, x2, y2, b){
  if(Math.max(x1, x2) < b.x || Math.min(x1, x2) > b.x + b.width || Math.max(y1, y2) < b.y || Math.min(y1, y2) > b.y + b.height) return false;
  var dx = x2 - x1, dy = y2 - y1, t0 = 0, t1 = 1;
  var p = [-dx, dx, -dy, dy], q = [x1 - b.x, b.x + b.width - x1, y1 - b.y, b.y + b.height - y1];
  for(var i = 0; i < 4; i++){
    if(p[i] === 0){ if(q[i] < 0) return false; continue; }
    var r = q[i] / p[i];
    if(p[i] < 0){ if(r > t1) return false; if(r > t0) t0 = r; }
    else { if(r < t0) return false; if(r < t1) t1 = r; }
  }
  return true;
}
function lineSegs(el){
  var tag = el.tagName.toLowerCase(), n = function(a){ return parseFloat(el.getAttribute(a)) || 0; };
  if(tag === 'line') return [[n('x1'), n('y1'), n('x2'), n('y2')]];
  var pts = [];
  if(tag === 'polyline' || tag === 'polygon'){
    var v = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(parseFloat);
    for(var i = 0; i + 1 < v.length; i += 2) pts.push([v[i], v[i + 1]]);
    if(tag === 'polygon' && pts.length) pts.push(pts[0]);
  } else if(tag === 'path'){
    var d = el.getAttribute('d') || '';
    if(/[CcQqSsTtAa]/.test(d)) return [];
    var toks = d.match(/[MmLlHhVvZz]|-?\d*\.?\d+(?:e-?\d+)?/g) || [], cmd = 'M', x = 0, y = 0, sx = 0, sy = 0, k = 0;
    while(k < toks.length){
      if(/[A-Za-z]/.test(toks[k])){ cmd = toks[k++]; if(/[Zz]/.test(cmd)){ x = sx; y = sy; pts.push([x, y]); } continue; }
      var a = parseFloat(toks[k++]), rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      if(C === 'H'){ x = rel ? x + a : a; }
      else if(C === 'V'){ y = rel ? y + a : a; }
      else { var b2 = parseFloat(toks[k++]); x = rel ? x + a : a; y = rel ? y + b2 : b2; }
      if(C === 'M' && (!pts.length || cmd === 'M' || cmd === 'm')){ pts.push(null); sx = x; sy = y; if(cmd === 'M') cmd = 'L'; else if(cmd === 'm') cmd = 'l'; }
      pts.push([x, y]);
    }
  }
  var segs = [];
  for(var j = 1; j < pts.length; j++) if(pts[j - 1] && pts[j]) segs.push([pts[j - 1][0], pts[j - 1][1], pts[j][0], pts[j][1]]);
  return segs;
}
function paintTextBacks(scope){
  Array.prototype.forEach.call((scope || document).querySelectorAll('.diagram-box:not(.wg) svg'), function(svg){
    if(svg.getAttribute('data-text-backs') === '1') return;
    var texts = svg.querySelectorAll('text'), done = 0, measured = 0;
    Array.prototype.forEach.call(texts, function(t){
      if(t.hasAttribute('data-reveal') || /rotate\(/i.test(t.getAttribute('transform') || '') || t.closest('defs,pattern,marker,clipPath,.math-radical-print')) return;
      var b; try { b = t.getBBox(); } catch(e){ return; }
      if(!b || b.width < 1) return;
      measured++;
      var pad = 2, box = {x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad, height: b.height + 2 * pad};
      var parent = t.parentNode, hit = false;
      // 분수 묶음(g.frac, svg_fraction)의 분수선은 제 분자 · 분모와 닿는 게 정상 — 견주지 않는다(2026-12-04 기공 그림 πD²/4 에서 분자에만 흰 칸이
      //   깔려 분모와 따로 놀았다, 사용자 「이거 4랑 pid^2이 왜 따로놀지」)
      var inFrac = parent.classList && parent.classList.contains('frac');
      Array.prototype.some.call(parent.children, function(el){
        if(el === t || el.tagName.toLowerCase() === 'text' || el.classList.contains('text-back')) return false;
        if(inFrac && el.tagName.toLowerCase() === 'line') return false;
        var fill = (el.getAttribute('fill') || '').trim(), tag = el.tagName.toLowerCase();
        if(/^url\(/.test(fill)){
          var eb; try { eb = el.getBBox(); } catch(e){ return false; }
          hit = eb.x < box.x + box.width && eb.x + eb.width > box.x && eb.y < box.y + box.height && eb.y + eb.height > box.y;
          return hit;
        }
        if(!(tag === 'line' || tag === 'polyline' || ((tag === 'path' || tag === 'polygon') && (fill === 'none' || fill === '')))) return false;
        hit = lineSegs(el).some(function(s){ return segHitsBox(s[0], s[1], s[2], s[3], box); });
        return hit;
      });
      if(!hit) return;
      var r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('class', 'text-back');
      // Inline SVG and a separately opened SVG must have the same text backing.
      r.setAttribute('fill','#fff');r.setAttribute('fill-opacity','.92');r.setAttribute('stroke','none');
      r.setAttribute('x', box.x.toFixed(2)); r.setAttribute('y', box.y.toFixed(2));
      r.setAttribute('width', box.width.toFixed(2)); r.setAttribute('height', box.height.toFixed(2));
      r.setAttribute('rx', '2');
      parent.appendChild(r);
      var companions=[],next=t.nextElementSibling;
      while(next && next.hasAttribute('data-root-owner')){companions.push(next);next=next.nextElementSibling;}
      parent.appendChild(t);
      companions.forEach(function(companion){parent.appendChild(companion);});
      done++;
    });
    if(measured) svg.setAttribute('data-text-backs', '1');   // 숨은 탭(getBBox 0)은 열릴 때 다시 잰다
  });
}
