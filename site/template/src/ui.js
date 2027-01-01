//@section a

var viewerSettingsKey = 'thermo:viewer-settings:v1';
var viewerSettingDefaults = {
  reviewHighlights:false,
  // ★★ 문풀·연습문제를 검수에서 뺀다. **기본 true(숨김)** (신설 2026-08-06, 사용자 요청).
  //   *"연습문제, 문풀은 지금 안본다 했잖아. 그러면 변경점 표시로 이동도 안되게 해줘야지
  //   총 개수 뜨는 것도"* · *"얘네들은 글고 변경점 표시 안해놔도 돼 문풀, 연습문제 리뷰
  //   안했어 3장 이후껀 한번도"*
  //   ★ 왜 기본이 숨김인가: 검수는 **본 적 있는 것**과 대조하는 일이다. 한 번도 검수하지 않은
  //     컬렉션의 하이라이트는 대조할 기억이 없어 잡음일 뿐이고, 카운터의 분모를 부풀려
  //     *"12/24 까지 봤다"* 가 실제로 무엇을 뜻하는지도 흐린다(실측: 3장 24건 중 12건이 문풀·연습).
  //   ★ 지우는 것이 아니다 — 기준선은 그대로 쌓이므로, 나중에 문풀을 검수할 때 이 버튼만
  //     끄면 그동안의 변경이 전부 되살아난다.
  reviewHideDrill:true,
  readerScale:1,
  shuffleProblems:false,
  wrongOnlyProblems:false,
  // 문제 먼저 복습(2026-12-04 SYS-20261201-PROBLEM-FIRST-REVIEW) — 이론 탭에서 이론을 접고 문제만 풀게 하는 모드. 기본 꺼짐(= 배운 순서 그대로).
  problemFirst:false,
  // ★ 유도 슬라이드는 **기본이 켜짐** 이다 (2026-08-29, 사용자: *"슬라이드 켜짐을 디폴트로
  //   하고 꺼짐이 오히려 눌러야 되게 해"*). 끄면 펼친 글(2번 상태 = 옛 기본형)로 돌아간다.
  //   옛 기본값(꺼짐)의 근거였던 "검수 동선을 안 바꾼다"는 이 판정으로 대체됐다.
  derivSlideMode:true,
  // 삽화 짚어 보기도 기본 켜짐(첫 장) — 끄면 전체 보기(2026-09-14 사용자 *"유도처럼 슬라이드 끄기를 버튼 하나"*)
  spotSlideMode:true
};
var chapterStoragePrefix = (CH.subject || 'thermo') + ':ch' + String(CH.chapterNumber).padStart(2, '0');
// 장 번호를 바꾼 장(`storageRenumber: {at, map: {옛: 새}}`)은 옛 번호로 쌓인 진도를 새 번호로 한 번 옮긴다.
//   맞바꿈(91 ↔ 92)에서 한쪽이 덮이지 않게 과목의 순열 전체를 한 번에 읽고 쓴다 · 값 속 문항 id(ch91-q01)도 같이 바꾼다.
//   표식 `<과목>:storage-renumber:<at>` 이 있으면 다시 안 한다. 못 보는 것: 순열에 든 장을 한 번도 안 열면 안 옮겨진다.
(function migrateRenumberedStorage(){
  if(CH.learningRevision){
    chapterStoragePrefix = 'edition:' + CH.learningRevision + ':' + chapterStoragePrefix;
    return;
  }
  var r = CH.storageRenumber, subj = CH.subject || 'thermo';
  if(!r || !r.at || !r.map) return;
  try {
    var flag = subj + ':storage-renumber:' + r.at;
    if(localStorage.getItem(flag)) return;
    var olds = Object.keys(r.map);
    var rx = new RegExp('(^|[^0-9A-Za-z])(' + olds.join('|') + ')(?![0-9])', 'g');
    var swap = function(s){ return s.replace(rx, function(m, pre, old){ return pre + r.map[old]; }); };
    var moved = {}, drop = [];
    for(var i = 0; i < localStorage.length; i++){
      var k = localStorage.key(i);
      olds.forEach(function(old){
        var p = subj + ':' + old, at = k.indexOf(p), rest = k.slice(at + p.length);
        if(at < 0 || (at > 0 && k.slice(0, at) !== 'progress:') || (rest && rest.charAt(0) !== ':')) return;
        // `ids: false` — 문항 id 는 옛 번호 그대로 둔 장(동역학 ch93 → ch92: ch92-e… 가 이미 ch91 2판 id 다)이라 값은 안 바꾼다
        var val = localStorage.getItem(k) || '';
        moved[k.slice(0, at) + subj + ':' + r.map[old] + rest] = r.ids === false ? val : swap(val);
        drop.push(k);
      });
    }
    drop.forEach(function(k){ if(!Object.prototype.hasOwnProperty.call(moved, k)) localStorage.removeItem(k); });
    Object.keys(moved).forEach(function(k){ localStorage.setItem(k, moved[k]); });
    var store = ((typeof window !== 'undefined' && window.JEONGRI_PROGRESS_PREFIX) || 'jeongri:progress:') + 'v1', all = readStoredJson(store, {}), s = all[subjectFolder()];
    if(s && typeof s === 'object'){
      if(s.done && typeof s.done === 'object'){
        var done = {};
        Object.keys(s.done).forEach(function(n){ var to = r.map['ch' + n]; done[to ? to.slice(2) : n] = s.done[n]; });
        s.done = done;
      }
      if(typeof s.last === 'string') s.last = swap(s.last);
      writeStoredJson(store, all);
    }
    localStorage.setItem(flag, '1');
  } catch(ignore) {}
})();
function readStoredJson(key, fallback){
  try {
    var value = JSON.parse(localStorage.getItem(key) || 'null');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
  } catch(ignore) { return fallback; }
}
function writeStoredJson(key, value){
  try { localStorage.setItem(key, JSON.stringify(value)); } catch(ignore) {}
}
var storedViewerSettings = readStoredJson(viewerSettingsKey, {});
var viewerSettings = {};
Object.keys(viewerSettingDefaults).forEach(function(key){
  viewerSettings[key] = Object.prototype.hasOwnProperty.call(storedViewerSettings, key)
    ? storedViewerSettings[key] : viewerSettingDefaults[key];
});
var chapterLearningKey = chapterStoragePrefix + ':learning:v1';
var chapterLearning = readStoredJson(chapterLearningKey, {});
// 로드된 객체를 그대로 쓰는 카드가 있어 편집 전 사본과 구별한다.
var learningBaseline = JSON.parse(JSON.stringify(chapterLearning));
// 예제·연습(빈칸 풀이)·교재 문제의 「다 풀었다」 — 키 'ex:<id>'·'pr:<id>'·'tb:<id>'. 문제는 자가 채점(probMarks·oxPicks)이 곧 완료다.
var doneMarks = (chapterLearning.done && typeof chapterLearning.done === 'object') ? chapterLearning.done : {};
// 교재 문제 자가 채점 — 교재 문항 id -> 'o' | 'tri' | 'x'. 우리 문제의 probMarks 와 번호 공간이 달라 따로 둔다.
var tbMarks = (chapterLearning.tbMarks && typeof chapterLearning.tbMarks === 'object') ? chapterLearning.tbMarks : {};
// 자가 채점을 매긴 시각(ms) — 키 'q:<문항 id>' | 'tb:<교재 문항 id>'. probMarks · tbMarks 값은 옛 문자열 그대로 두고 시각만 옆 칸에 얹어
//   옛 저장값이 그대로 읽힌다(시각 없는 옛 채점은 칸이 비어 있다). 읽는 쪽은 약점 복습(sr.html) — 간격 반복의 기준일이다.
var markAt = (chapterLearning.markAt && typeof chapterLearning.markAt === 'object') ? chapterLearning.markAt : {};
var markReset = chapterLearning.markReset || {};
function stampMark(key, on){
  if(on) markAt[key] = Math.max(Date.now(), (Number(markAt[key]) || 0) + 1);
  else {
    delete markAt[key];
    // 복습 창이 닫힌 사이 취소하고 다시 채점해도 이전 상자를 이어받지 않는다.
    markReset[key] = (Number(markReset[key]) || 0) + 1;
  }
}
// 저자가 문항에 `doneResetAt`(날짜)을 적으면 그 날짜마다 한 번 그 문항의 완료를 지운다 — 검수 이동이 답을 펼쳐
//   잘못 센 완료를 되돌리는 자리(2026-10-18 유체 ch03 Q4). 지운 날짜를 'reset:' 키로 남겨 다시 지우지 않는다.
(CH.problems || []).forEach(function(q){
  if(!q || !q.id || !q.doneResetAt) return;
  var key = 'q:' + q.id, mark = 'reset:' + key;
  if(doneMarks[mark] === q.doneResetAt) return;
  delete doneMarks[key];
  doneMarks[mark] = q.doneResetAt;
});
// 백지 뼈대에서 「막힘」을 누른 소주제 — 키는 recallSkeleton[].id. 다음에 그 소주제만 모아 본다.
var blankStuck = (chapterLearning.blankStuck && typeof chapterLearning.blankStuck === 'object') ? chapterLearning.blankStuck : {};
var pfForgot = (chapterLearning.forgot && typeof chapterLearning.forgot === 'object') ? chapterLearning.forgot : {};
function saveViewerSettings(){ writeStoredJson(viewerSettingsKey, viewerSettings); }
function updateViewerSettings(patch){
  Object.keys(patch).forEach(function(key){
    if(!Object.prototype.hasOwnProperty.call(viewerSettingDefaults, key)) throw new Error('등록되지 않은 보기 설정: ' + key);
    viewerSettings[key] = patch[key];
  });
  saveViewerSettings();
}
function learningNotice(text, retry){
  var box = document.getElementById('learningSaveNotice');
  if(!text){ if(box) box.remove(); return; }
  if(!box){
    box = document.createElement('div');
    box.id = 'learningSaveNotice';
    box.setAttribute('role', 'alert');
    box.style.cssText = 'position:fixed;bottom:12px;left:12px;right:12px;max-width:38em;margin:auto;padding:12px;z-index:10000;background:#fff4d4;color:#432f08;border:1px solid #875715;border-radius:6px';
    document.body.appendChild(box);
  }
  box.textContent = text + ' ';
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = retry ? '다시 저장' : '확인';
  btn.onclick = retry ? saveChapterLearning : function(){ box.remove(); };
  box.appendChild(btn);
}
function readLearningObject(key){
  var raw = localStorage.getItem(key);
  if(raw === null) return {};
  var obj = JSON.parse(raw);
  if(!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('알 수 없는 저장 형식');
  return obj;
}
function saveChapterLearning(){
  var next = JSON.parse(JSON.stringify({
    probMarks: probMarks || {},
    tbMarks: tbMarks,
    markAt: markAt, markReset: markReset,
    oxPicks: oxPicks || {},
    mcqPicks: (typeof mcqPicks !== 'undefined' && mcqPicks) ? mcqPicks : {},
    recapPicks: recapPicks || {},
    probOrder: probOrder || null,
    // 검수 커서 — 새 저장소를 만들지 않고 **챕터별 학습 상태**에 얹는다(2026-08-13).
    reviewCursor: reviewCursor || null,
    done: doneMarks,
    blankStuck: blankStuck,
    // 「잊은 것」 한 줄 메모 — 키 'q:<문항 id>' | 'tb:<교재 문항 id>'. 문제 먼저 복습의 목록 복사에 실린다.
    forgot: pfForgot
  }));
  function commit(){
    var latest = readLearningObject(chapterLearningKey);
    var patches = [], conflicts = [], groups = new Set();
    function different(a,b){ return JSON.stringify(a) !== JSON.stringify(b); }
    function edit(field, id, before, after, stored){
      if(!different(before, after)) return;
      if(field === 'markAt' || field === 'markReset'){ groups.add(id); return; }
      if(field === 'probMarks' || field === 'oxPicks' || field === 'mcqPicks'){ groups.add('q:' + id); return; }
      if(field === 'tbMarks'){ groups.add('tb:' + id); return; }
      var dest = different(stored, before) && different(stored, after) ? conflicts : patches;
      dest.push({field:field, id:id, value:after, removed:after === undefined});
    }
    Object.keys(next).forEach(function(field){
      var before = learningBaseline[field], after = next[field], stored = latest[field];
      if(field === 'probOrder' || field === 'reviewCursor'){
        edit(field, null, before === undefined ? null : before, after, stored === undefined ? null : stored);
        return;
      }
      [before, after, stored].forEach(function(value){
        if(value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value))) throw new Error('호환되지 않는 학습 항목');
      });
      before = before || {};
      stored = stored || {};
      new Set(Object.keys(before).concat(Object.keys(after))).forEach(function(id){
        edit(field, id, before[id], after[id], stored[id]);
      });
    });
    // 같은 문항의 선택·결과·시각·취소 횟수는 한 묶음으로 비교한다.
    groups.forEach(function(key){
      var tb = key.indexOf('tb:') === 0, id = key.slice(tb ? 3 : 2);
      var fields = tb ? [['tbMarks', id]] : [['probMarks', id], ['oxPicks', id], ['mcqPicks', id]];
      fields.push(['markAt', key], ['markReset', key]);
      function values(state){ return fields.map(function(f){ return (state[f[0]] || {})[f[1]]; }); }
      var before = values(learningBaseline), stored = values(latest), after = values(next);
      var dest = different(stored, before) && different(stored, after) ? conflicts : patches;
      fields.forEach(function(f,i){
        if(dest === conflicts || different(before[i], after[i]))
          dest.push({field:f[0], id:f[1], value:after[i], removed:after[i] === undefined});
      });
    });
    if(!patches.length && !conflicts.length){ learningNotice(''); return; }
    if(conflicts.length){
      if(latest.parallelEdits === undefined) latest.parallelEdits = [];
      if(!Array.isArray(latest.parallelEdits)) throw new Error('동시 기록 형식 확인 필요');
      latest.parallelEdits.push({at:Date.now(), edits:conflicts});
    }
    patches.forEach(function(patch){
      if(patch.id === null){ latest[patch.field] = patch.value; return; }
      var map = latest[patch.field] || (latest[patch.field] = {});
      if(patch.removed) delete map[patch.id]; else map[patch.id] = patch.value;
    });
    localStorage.setItem(chapterLearningKey, JSON.stringify(latest));
    learningBaseline = next;
    if(conflicts.length) learningNotice('다른 탭과 변경이 겹쳤어요. 먼저 저장한 값을 유지하고 이번 변경도 별도로 기록했어요. 새로고침해 확인해 주세요.');
    else learningNotice('');
    saveSubjectProgress(latest);
  }
  function failed(){ learningNotice('화면의 변경을 저장하지 못했어요. 창을 닫기 전에 다시 저장해 주세요.', true); }
  if(typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request){
    navigator.locks.request(chapterLearningKey, commit).catch(failed);
  } else {
    try { commit(); } catch(err){ failed(); }
  }
}
// 홈이 읽는 과목 요약 {<과목 폴더>: {last:'chNN.html', done:{NN:수}}}. 홈은 폴더 이름만 알아 키를 경로에서 뽑는다.
// 키 이름은 홈(buildlib/render.HOME_TEMPLATE)과 같아야 한다 — 잠금 test_home_resumes_last_chapter_with_progress.
// 셈의 대상은 render.checkable_counts 와 같은 규칙: 숨긴 탭 제외 · 시험 모드 장의 문제 제외 · 예제 = basic 연습.
var PROGRESS_STORE = 'jeongri:progress:v2';
if(typeof window !== 'undefined' && window.JEONGRI_PROGRESS_PREFIX) PROGRESS_STORE = window.JEONGRI_PROGRESS_PREFIX + 'v2';
function subjectFolder(){
  var parts = location.pathname.split('/').filter(Boolean);
  try { return parts.length >= 2 ? decodeURIComponent(parts[parts.length - 2]) : ''; } catch(ignore) { return ''; }
}
// 교재 풀이가 대신하는 안내 카드에는 별도의 완료 단추가 없다.
function checkableTextbookItems(){
  if((CH.hiddenTabs || []).indexOf('textbook') >= 0) return [];
  var items = (CH.textbookProblems || {}).items || [];
  var solved = (CH.presolvedTextbook || {}).items || [];
  if(!solved.length) return items;
  if(solved.some(function(it){ return it.core === true; })) return [];
  var ids = new Set(solved.map(function(it){ return String(it.id || '').trim(); }));
  return items.filter(function(it){
    var refs = String(it.ref || '').replace(/\([^()]*\)/g, '').split('·').map(function(s){ return s.trim(); }).filter(Boolean);
    return !refs.length || !refs.every(function(r){ return ids.has(r); });
  });
}
function chapterDoneCount(doneMarks, probMarks, oxPicks, tbMarks){
  var hidden = CH.hiddenTabs || [], n = 0;
  if(hidden.indexOf('example') < 0) (CH.practice || []).forEach(function(p){
    if(p.difficulty === 'basic' && p.id && doneMarks['ex:' + p.id]) n++; });
  if(hidden.indexOf('practice') < 0) (CH.practice || []).forEach(function(p){
    if(p.difficulty !== 'basic' && p.id && doneMarks['pr:' + p.id]) n++; });
  if(hidden.indexOf('problems') < 0 && !CH.examMode) (CH.problems || []).forEach(function(q){
    if(q.id && (probMarks[q.id] || typeof oxPicks[q.id] === 'boolean' || doneMarks['q:' + q.id])) n++; });
  checkableTextbookItems().forEach(function(it){
    if(it.id && (doneMarks['tb:' + it.id] || tbMarks[it.id])) n++; });
  return n;
}
function saveSubjectProgress(snapshot){
  var folder = subjectFolder();
  if(!folder) return;
  try {
    var state = snapshot || readLearningObject(chapterLearningKey);
    var all = readLearningObject(PROGRESS_STORE);
    var s = all[folder] || {};
    if(typeof s !== 'object' || Array.isArray(s)) throw new Error('과목 요약 형식 확인 필요');
    var num = String(CH.chapterNumber).padStart(2, '0');
    s.last = 'ch' + num + '.html';
    if(s.done === undefined) s.done = {};
    if(!s.done || typeof s.done !== 'object' || Array.isArray(s.done)) throw new Error('진도 형식 확인 필요');
    s.done[num + (CH.learningRevision ? ':' + CH.learningRevision : '')] = chapterDoneCount(state.done || {}, state.probMarks || {}, state.oxPicks || {}, state.tbMarks || {});
    all[folder] = s;
    localStorage.setItem(PROGRESS_STORE, JSON.stringify(all));
    // 겨울방학 복습 대시보드(knu_winter_hub_v1)가 이미 열려 있으면 문제 자가 채점(O/X)을 대시보드 체크·막힌 절과 자동 동기화한다.
    var rawHub = localStorage.getItem('knu_winter_hub_v1');
    if(rawHub){
      try {
        var hub = JSON.parse(rawHub);
        if(hub && typeof hub === 'object' && !Array.isArray(hub)){
          var hubChKey = (CH.subject || folder) + '|ch' + num;
          if(!hub.checks || typeof hub.checks !== 'object' || Array.isArray(hub.checks)) hub.checks = {};
          if(!hub.stuck || typeof hub.stuck !== 'object' || Array.isArray(hub.stuck)) hub.stuck = {};
          var pMarks = state.probMarks || {}, changedHub = false;
          (CH.problems || []).forEach(function(q){
            if(!q || !q.id) return;
            var mk = pMarks[q.id];
            var ckKey = hubChKey + '|' + q.id;
            if(mk === 'o' && !hub.checks[ckKey]){ hub.checks[ckKey] = true; changedHub = true; }
            else if(mk === 'x' && q.section){
              var stArr = Array.isArray(hub.stuck[hubChKey]) ? hub.stuck[hubChKey] : [];
              if(stArr.indexOf(q.section) < 0){ stArr.push(q.section); hub.stuck[hubChKey] = stArr; changedHub = true; }
            }
          });
          if(changedHub) localStorage.setItem('knu_winter_hub_v1', JSON.stringify(hub));
        }
      } catch(ignoreHub) {}
    }
  } catch(err){
    learningNotice('홈에 표시할 진도 요약을 갱신하지 못했어요. 장별 기록과 다를 수 있어요.');
  }
}
function doneBtn(kind, id){
  if(!id) return '';
  var on = !!doneMarks[kind + ':' + id];
  return '<button type="button" class="done-btn' + (on ? ' on' : '') + '" data-done="' + esc(kind + ':' + id) +
    '" aria-pressed="' + on + '">' + (on ? '완료' : '완료 체크') + '</button>';
}
// 자가 채점 줄 — 우리 문제 카드(attr 'data-q', probMarks)와 교재 카드(attr 'data-tb', tbMarks)가 같이 쓴다.
//   △·X 면 그 표시가 어디에 모이는지 한 줄을 붙인다(where: 'theory' 이론 흐름 · 'applied' 응용 탭) — 사용자 2026-11-24
//   「저거 누르면 뭘 위해 누르는거지? 그 다음 스텝에 관한게 전혀 없이」. 같은 문항이 두 탭에 그려지면 기록은 한 벌, 문구는 칸마다 다르다.
var MARK_NEXT = {theory: '다시 볼 것에 넣음 — 이론 탭 위 「다시 볼 것」에서 모아 봅니다', applied: '응용 탭 「△·X만 보기」에 모입니다',
                 final: '이 모음에 표시가 남습니다 — 다시 섞어도 그대로입니다'};
function isRedoMark(m){ return m === 'tri' || m === 'x'; }
function selfmarkHtml(attr, id, mk, where){
  return '<div class="selfmark" style="flex-wrap:wrap"><span class="selfmark-label">자가 채점</span>' +
    [['o', 'sel-o', '맞음', 'O'], ['tri', 'sel-tri', '찝찝함', '△'], ['x', 'sel-x', '틀림', 'X']].map(function(b){
      return '<button class="mark-btn' + (mk === b[0] ? ' ' + b[1] : '') + '" ' + attr + '="' + esc(id) + '" data-m="' + b[0] + '" title="' + b[2] + '">' + b[3] + '</button>';
    }).join('') + '<button type="button" class="mark-btn" style="width:auto" ' + attr + '="' + esc(id) + '" data-clear="1"' + (mk ? '' : ' hidden') + '>채점 취소</button></div>' +
    '<div class="mark-next"' + (isRedoMark(mk) ? '' : ' hidden') + '>' + MARK_NEXT[where] + '</div>';
}
// 채점 한 번을 그 문항의 모든 카드에 맞춘다 — 단추 선택 · 다음 걸음 줄 · 모아 보기 표시(.mk-redo).
function syncMarkCards(cards, m){
  cards.forEach(function(card){
    card.classList.toggle('mk-redo', isRedoMark(m));
    card.querySelectorAll('.mark-btn').forEach(function(b){
      if(b.getAttribute('data-clear')){ b.hidden = !m; return; }
      b.classList.remove('sel-o', 'sel-tri', 'sel-x');
      if(m && b.getAttribute('data-m') === m) b.classList.add({o:'sel-o', tri:'sel-tri', x:'sel-x'}[m]);
    });
    var nx = card.querySelector('.mark-next');
    if(nx) nx.hidden = !isRedoMark(m);
  });
  syncRedoTool();
}
// 교재 카드 완료 단추 — 문제 카드와 같은 규칙: 자가 채점을 했으면 완료로 그린다.
function tbDoneBtn(id){
  if(!id) return '';
  return (tbMarks[id] && !doneMarks['tb:' + id]) ? doneBtn('tb', id).replace('class="done-btn"', 'class="done-btn on"').replace('aria-pressed="false">완료 체크', 'aria-pressed="true">완료') : doneBtn('tb', id);
}
function syncTextbookMark(id){
  var cards = [];
  document.querySelectorAll('.tb-card[data-tbid]').forEach(function(c){ if(c.getAttribute('data-tbid') === id) cards.push(c); });
  cards.forEach(function(c){
    var b = c.querySelector('.done-btn'), on = !!doneMarks['tb:' + id] || !!tbMarks[id];
    if(!b) return;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '완료' : '완료 체크';
  });
  syncMarkCards(cards, tbMarks[id]);
}
// 이론 탭 「다시 볼 것 N」 — N = 이론 흐름(#theoryList) 카드 중 △·X 수. 응용 탭 「△·X만 보기」는 응용 목록만 거른다(섞지 않는다).
//   켜면 .page[data-redo] 로 CSS 가 이론 본문을 접고, △·X 카드가 없는 절은 redo-off 로 통째 접는다. N 이 0 이 되면 저절로 끈다.
var redoOnly = false;
//   단추는 탭 맨 위와 맨 아래 둘(2026-11-24 사용자 「맨 위 말고도 맨 아래에서도 볼 수 있게 해」) — 같은 상태를 함께 그린다.
function syncRedoTool(){
  var page = document.querySelector('.page[data-page="theory"]');
  if(!page) return;
  var n = document.querySelectorAll('#theoryList .qcard.mk-redo').length;
  if(!n) redoOnly = false;
  ['redoTools', 'redoToolsBottom'].forEach(function(id){ var t = document.getElementById(id); if(t) t.hidden = !n; });
  document.querySelectorAll('[data-redo-btn]').forEach(function(btn){
    btn.innerHTML = '다시 볼 것<span class="redo-n">' + n + '</span>' + (redoOnly ? ' — 모아 보는 중(누르면 원래대로)' : '');
    btn.classList.toggle('on', redoOnly);
    btn.setAttribute('aria-pressed', String(redoOnly));
  });
  if(redoOnly) page.setAttribute('data-redo', 'on'); else page.removeAttribute('data-redo');
  document.querySelectorAll('#theoryList .theory-item, #theoryList .sec-flow-chapter').forEach(function(el){
    el.classList.toggle('redo-off', !el.querySelector('.qcard.mk-redo'));
  });
  syncPf();
}
document.querySelectorAll('[data-redo-btn]').forEach(function(b){ b.addEventListener('click', function(){
  redoOnly = !redoOnly;
  syncRedoTool();
  window.scrollTo(0, tabTopScroll());
}); });
// ===== 문제 먼저 복습 (2026-12-04 SYS-20261201-PROBLEM-FIRST-REVIEW) =====
// 쓰임: 막판 · 방학 복습 — 이론을 접고 문제부터 풀어 O/△/X 로 표시 → 틀린 문항의 이론 절만 열어 보고 → 「잊은 것」 목록을 복사해 Claude 에 넘긴다.
// 켜면 이론 탭 `.page[data-pf]` 가 «solve»(이론 · 유도 · 예제 접힘 · 문제만) 또는 «review»(△·X 가 있는 절의 이론만) 가 된다. 꺼짐(기본)은 배운 순서 그대로.
// 새 채점 저장소는 없다 — 자가 채점(probMarks · tbMarks)을 그대로 읽고, 새로 쌓는 것은 한 줄 메모(pfForgot)뿐이다.
// 재는 것: 이론 탭 카드(`#theoryList .qcard.mk-redo`) + 응용 탭에만 서는 △·X 문제. 절 대기는 pfAssign — 절을 못 댄 문항은 흐름에서 앞선 가장 가까운 절.
// 못 보는 것: 이론 탭이 안 서는 장(시험 모드 등)의 문항 · 응용 탭 문항이 절을 못 댈 때의 절은 문제 배열 순서로 짐작한 것.
var pfOn = viewerSettings.problemFirst === true;
var pfReview = false;   // 이론 확인 단계 — 저장 안 한다(새로고침은 늘 «문제 풀이» 단계부터)
// entries = 이론 탭을 문서 순서로 훑은 줄: {t:'sec'} 절 머리 · {t:'rs'} 「남은 교재 문제」 절 머리 · {t:'q'|'tb'} 카드. 카드에 sec 를 채워 돌려준다.
//   우리 문제(q)는 가장 가까운 앞 절, 교재 카드(tb)는 앞의 「남은 교재 문제」 절 머리가 있으면 그것. 앞 절이 없으면 firstSec.
function pfAssign(entries, firstSec){
  var cur = '', rest = '';
  entries.forEach(function(e){
    if(e.t === 'sec'){ cur = e.sec; rest = ''; }
    else if(e.t === 'rs'){ rest = e.sec; }
    else e.sec = (e.t === 'tb' && rest) || cur || firstSec || '';
  });
  return entries;
}
function pfClip(s, n){
  s = String(s == null ? '' : s).replace(/[\u200b\s]+/g, ' ').trim();
  return s.length > n ? s.slice(0, n) + '…' : s;
}
function pfPlain(html){
  var d = document.createElement('div');
  d.innerHTML = html;
  return d.textContent.replace(/[\u200b\s]+/g, ' ').trim();
}
// 복사할 글 — rows: [{mark:'X'|'△', label, sec, text, note}]. 필드는 이름표로 가른다(지문에 구분자가 들어 있어도 안 섞이게).
function pfCopyText(head, rows){
  var out = [head];
  rows.forEach(function(r, i){
    out.push((i + 1) + '. [' + r.mark + '] ' + r.label + (r.sec ? ' — ' + r.sec : '') + (r.text ? ' — "' + r.text + '"' : '') +
      (r.note ? ' — 잊은 것: ' + r.note : ''));
  });
  return out.join('\n');
}
function pfWrongItems(){
  var body = theoryBodySections(), firstSec = body.length ? body[0].id : '';
  var entries = [];
  document.querySelectorAll('#theoryList .theory-item[data-sec], #theoryList .tb-rest-sec[data-sec], #theoryList .qcard.mk-redo').forEach(function(el){
    if(el.classList.contains('theory-item')) entries.push({t:'sec', sec:el.getAttribute('data-sec')});
    else if(el.classList.contains('tb-rest-sec')) entries.push({t:'rs', sec:el.getAttribute('data-sec')});
    else {
      var tb = el.getAttribute('data-tbid');
      entries.push({t:tb ? 'tb' : 'q', id:tb || el.getAttribute('data-qid'), card:el});
    }
  });
  pfAssign(entries, firstSec);
  var probs = CH.problems || [], items = [], seen = {};
  entries.forEach(function(e){
    if(!e.card || !e.id) return;
    var key = e.t + ':' + e.id, mark = e.t === 'tb' ? tbMarks[e.id] : probMarks[e.id];
    if(seen[key] || !isRedoMark(mark)) return;
    seen[key] = true;
    var at = -1;
    if(e.t === 'q') probs.forEach(function(q, i){ if(q && q.id === e.id) at = i; });
    var pr = e.card.querySelector('.prompt, .ps-given, .tb-prompt');
    items.push({key:key, id:e.id, mark:mark, sec:e.sec, label:e.t === 'tb' ? '교재 ' + e.id : (at >= 0 ? 'Q' + (at + 1) : e.id),
      text:pfClip(pr ? pr.textContent : '', 70)});
  });
  // 응용 탭에만 서는 문제(이론 흐름에 안 실린 변별 · 심화) — 절이 없으면 문제 배열에서 앞선 가장 가까운 문항의 절
  var validSec = function(id){ return !!(id && sectionById[id] && !isChapterSummary(sectionById[id])); };
  probs.forEach(function(q, i){
    if(!q || !q.id || !isRedoMark(probMarks[q.id]) || seen['q:' + q.id]) return;
    var sec = validSec(q.section) ? q.section : '';
    for(var j = i - 1; !sec && j >= 0; j--) if(probs[j] && validSec(probs[j].section)) sec = probs[j].section;
    items.push({key:'q:' + q.id, id:q.id, mark:probMarks[q.id], sec:sec || firstSec, label:'Q' + (i + 1), text:pfClip(String(q.prompt || '').replace(/\\[()]|\$/g, ''), 70)});
  });
  return items;
}
function pfSecLabel(sid){
  var s = sectionById[sid];
  return s ? pfPlain(theoryHeadingHtml(s)) : '';
}
function pfRows(items){
  return items.map(function(it){
    return {mark:it.mark === 'x' ? 'X' : '△', label:it.label, sec:pfSecLabel(it.sec), text:it.text, note:pfForgot[it.key] || ''};
  });
}
function pfRender(items){
  var box = document.getElementById('pfPanel');
  if(!box) return;
  box.hidden = !pfOn;
  if(!pfOn){ box.innerHTML = ''; return; }
  var n = items.length;
  var head = '<div class="pf-head"><b>잊은 것</b><span class="redo-n">' + n + '</span>' +
    (n ? '<button type="button" class="redo-btn' + (pfReview ? ' on' : '') + '" data-pf-review aria-pressed="' + pfReview + '">' +
      (pfReview ? '문제 풀이로 돌아가기' : '틀린 것의 이론 보기') + '</button>' +
      '<button type="button" class="redo-btn" data-pf-copy>목록 복사</button>' : '') + '</div>';
  var body = n ? '<ol class="pf-list">' + items.map(function(it){
    var s = sectionById[it.sec];
    return '<li class="pf-row"><span class="pf-mark ' + (it.mark === 'x' ? 'pf-x' : 'pf-tri') + '">' + (it.mark === 'x' ? 'X' : '△') + '</span>' +
      '<span class="pf-label">' + esc(it.label) + '</span><span class="pf-text">' + esc(it.text) + '</span>' +
      (s ? '<button type="button" class="pf-jump" data-sec="' + esc(it.sec) + '">' + theoryHeadingHtml(s) + ' ↗</button>' : '') +
      '<input type="text" class="pf-note" data-pf-note="' + esc(it.key) + '" value="' + esc(pfForgot[it.key] || '') +
      '" maxlength="200" placeholder="잊은 것 한 줄(선택)" aria-label="잊은 것 메모"></li>';
  }).join('') + '</ol><textarea class="pf-fallback" readonly hidden aria-label="복사할 목록"></textarea>'
    : '<div class="pf-help">문제를 풀고 O / △ / X 로 표시하세요. △·X 는 여기에 모이고, 그 문항의 이론 절로 바로 갈 수 있습니다.</div>';
  box.innerHTML = head + body;
}
function pfClearPeek(){
  document.querySelectorAll('#theoryList .theory-item.pf-peek').forEach(function(el){ el.classList.remove('pf-peek'); });
}
function syncPf(){
  var page = document.querySelector('.page[data-page="theory"]'), btn = document.getElementById('pfToggleBtn');
  if(!page || !btn) return;
  document.getElementById('pfTools').hidden = !document.querySelector('#theoryList .qcard') && !(CH.problems || []).length;
  btn.classList.toggle('on', pfOn);
  btn.setAttribute('aria-pressed', String(pfOn));
  btn.textContent = '문제 먼저: ' + (pfOn ? '켜짐' : '꺼짐');
  var items = pfOn ? pfWrongItems() : [];
  if(!items.length) pfReview = false;
  if(pfOn) page.setAttribute('data-pf', pfReview ? 'review' : 'solve'); else page.removeAttribute('data-pf');
  var keep = {};
  items.forEach(function(it){ keep[it.sec] = true; });
  document.querySelectorAll('#theoryList .theory-item[data-sec]').forEach(function(el){
    el.classList.toggle('pf-keep', !!keep[el.getAttribute('data-sec')]);
    el.classList.toggle('pf-empty', !el.querySelector('.qcard'));
  });
  var cb = document.querySelector('#theoryList .sec-flow-chapter');
  if(cb) cb.classList.toggle('pf-keep', !!cb.querySelector('.qcard.mk-redo'));
  pfRender(items);
  if(currentPage === "theory") readerSync();
}
// 낡은 산출물(단추 · 상자 마크업이 아직 없는 페이지)에 새 공유 스크립트가 붙어도 끝까지 돈다 — 그 페이지에서는 이 모드만 빠진다.
var pfToggle = document.getElementById('pfToggleBtn'), pfBox = document.getElementById('pfPanel');
if(pfToggle && pfBox) pfToggle.addEventListener('click', function(){
  pfOn = !pfOn;
  pfReview = false;
  pfClearPeek();
  if(pfOn) redoOnly = false;   // 두 모아 보기를 겹치지 않는다
  updateViewerSettings({problemFirst:pfOn});
  syncRedoTool();
  window.scrollTo(0, tabTopScroll());
});
var DETAIL_ALL_KEY = 'jeongri:detailAll';
var detailAllOn = false;
// v2 is per edition and chapter. Preserve old preferences and unrelated learning keys.
function _inlineDetailKey(){ return 'jeongri:inlineDetail:' + (window.location.pathname || ''); }
function detailStoreKey(){
  var edition = decodeURIComponent(location.pathname).split('/').indexOf('종강판')>=0 ? 'review' : 'study';
  return 'jeongri:details:v2:' + edition + ':' + chapterStoragePrefix;
}
function detailNodes(){
  return Array.from(document.querySelectorAll('#theoryList .sec-detail-box, #theoryList details.inline-detail'));
}
function detailIdentity(el){
  if(el.dataset.detailBox) return 'box:'+el.dataset.detailBox;
  var section = el.closest('.theory-item');
  var title = el.querySelector('.inline-detail-title') || el.querySelector('summary');
  var name = title.textContent.trim().replace(/\s+/g,' ');
  var key = 'inline:'+section.dataset.sec+':'+(el.dataset.detailId || name);
  if(el.dataset.detailId) return key;
  var peers = Array.from(section.querySelectorAll('details.inline-detail')).filter(function(x){
    return (x.querySelector('.inline-detail-title') || x.querySelector('summary')).textContent.trim().replace(/\s+/g,' ')===name;
  });
  if(peers.length<2) return key;
  var body = el.dataset.detailSource || el.textContent;
  var identical = peers.filter(function(x){return (x.dataset.detailSource || x.textContent)===body;});
  return 'inline-duplicate:'+JSON.stringify([section.dataset.sec,name,body,identical.indexOf(el)]);

}
function detailOpen(el){return el.matches('details') ? el.open : !el.hidden;}
function getDetailPrefs(){
  try{
    var prefs = JSON.parse(localStorage.getItem(detailStoreKey()) || 'null');
    if(prefs && prefs.items && typeof prefs.items==='object') return prefs;
  }catch(ignore){}
  return null;
}
function saveDetailChoices(){
  var prefs=getDetailPrefs() || {items:{}};
  detailNodes().forEach(function(el){prefs.items[detailIdentity(el)]=detailOpen(el);});
  try{localStorage.setItem(detailStoreKey(),JSON.stringify(prefs));}catch(ignore){}
}
function syncDetailAllBtn(){
  var nodes=detailNodes(), n=nodes.filter(detailOpen).length;
  detailAllOn=!!n && n===nodes.length;
  var state=detailAllOn ? 'true' : (n ? 'mixed' : 'false');
  var db=document.getElementById('detailToggleBtn');
  if(db){
    db.classList.toggle('on',detailAllOn);
    db.setAttribute('aria-pressed',state);
    db.textContent='자세한 설명: '+(detailAllOn ? '켜짐' : (n ? '일부 펼침' : '꺼짐'));
  }
}
function restoreDetailChoices(boxes,inlines){
  var prefs=getDetailPrefs(), saved=null, legacy=null;
  try{
    saved=localStorage.getItem(DETAIL_ALL_KEY);
    legacy=JSON.parse(localStorage.getItem(_inlineDetailKey()) || 'null');
  }catch(ignore){}
  var requested=/[?&]detail=1(?:&|$)/.test(location.search) && !prefs;
  var first=new Set(theoryBodySections().filter(firstLearnReason).map(function(s){return s.id;}));
  var usedLegacy=false;
  detailNodes().forEach(function(el){
    var key=detailIdentity(el), on=requested || saved==='1';
    if(prefs && typeof prefs.items[key]==='boolean') on=prefs.items[key];
    else if(!requested){
      if(el.dataset.detailBox){
        if(saved===null) on=first.has(el.dataset.detailBox);
      }else if(Array.isArray(legacy) && !prefs){
        on=legacy.indexOf(Array.prototype.indexOf.call(inlines,el))>=0;
        usedLegacy=true;
      }
    }
    if(el.dataset.detailBox) applySectionDetail(el,on);
    else el.open=on;
  });
  var orphanOn = requested || saved==='1' || (!!prefs && detailNodes().every(detailOpen) && detailNodes().length>0);
  if(orphanOn || saved==='0'){
    document.querySelectorAll('#theoryList .theory-item').forEach(function(item){
      if(!item.querySelector('.sec-detail-box')) syncDetailMoreIn(item, orphanOn);
    });
  }
  if(usedLegacy) saveDetailChoices();
  syncDetailAllBtn();
}

function syncDetailMoreIn(scope, next){
  if(!scope) return;
  scope.querySelectorAll('details.pit-more, details.deriv-more').forEach(function(d){
    if(next && !d.open){
      d.dataset.openedByDetail = '1';
      d.open = true;
    } else if(!next && d.dataset.openedByDetail){
      d.open = false;
      delete d.dataset.openedByDetail;
    }
  });
}

function applySectionDetail(box, next){
  var item = box.closest('.theory-item');
  var fold = box.closest('details.exam-fold');
  if(next && fold) fold.open = true;
  box.hidden = !next;
  var btn = item && item.querySelector('[data-detail-btn]');
  if(btn){
    btn.classList.toggle('on', next);
    btn.setAttribute('aria-expanded', String(next));
    btn.textContent = next ? '자세한 설명 접기' : '자세히 이해하기';
  }
  syncDetailMoreIn(item, next);
}
function toggleSectionDetail(secId, forceOpen){
  var box = secId && document.getElementById('detail-' + secId);
  if(!box) return false;
  applySectionDetail(box, typeof forceOpen === 'boolean' ? forceOpen : box.hidden);
  syncDetailAllBtn();
  return true;
}
function setDetailAllMode(on, skipSave){
  var target = !!on;
  var boxes = document.querySelectorAll('#theoryList .sec-detail-box');
  boxes.forEach(function(b){ applySectionDetail(b, target); });
  document.querySelectorAll('#theoryList .theory-item').forEach(function(item){
    if(!item.querySelector('.sec-detail-box')) syncDetailMoreIn(item, target);
  });
  var inlines = document.querySelectorAll('#theoryList details.inline-detail');
  inlines.forEach(function(d){ d.open = target; });
  syncDetailAllBtn();
  if(!skipSave){
    try{ localStorage.setItem(DETAIL_ALL_KEY, target ? '1' : '0'); }catch(_){}
    saveDetailChoices();
  }
  if(detailAllOn && typeof pfOn !== 'undefined' && pfOn){
    pfOn = false;
    if(typeof syncPf === 'function') syncPf();
  }
}
if(pfBox) pfBox.addEventListener('click', function(e){
  var jump = e.target.closest('.pf-jump');
  if(jump){
    samePageReturn = captureJumpSnap(jump);
    var sid = jump.getAttribute('data-sec'), el = document.getElementById('theory-' + sid);
    if(el) el.classList.add('pf-peek');   // 문제 풀이 단계에서도 그 절의 이론만 연다
    gotoSection(sid);
    var jb = document.getElementById('jumpBack');
    if(jb){ jb.setAttribute('data-origin', '__same-chapter'); jb.textContent = '← 보던 자리로 돌아가기'; jb.hidden = false; }
    return;
  }
  if(e.target.closest('[data-pf-review]')){
    pfReview = !pfReview;
    pfClearPeek();
    syncPf();
    window.scrollTo(0, tabTopScroll());
    return;
  }
  var copy = e.target.closest('[data-pf-copy]');
  if(!copy) return;
  var txt = pfCopyText('[잊은 것 목록] ' + CH.subject + ' ' + CH.chapterNumber + '장 ' + pfPlain(fmtText(CH.chapterTitle || '')) +
    ' — 문제를 먼저 풀고 △·X 로 표시한 문항입니다. 문항마다 이론 절과 내가 적은 메모를 붙였으니, 잊은 개념 · 공식을 절 단위로 정리해 주세요.', pfRows(pfWrongItems()));
  var fallback = function(){
    var ta = document.querySelector('#pfPanel .pf-fallback');
    copy.textContent = '복사가 막혔습니다 — 아래 글을 직접 복사하세요';
    if(ta){ ta.value = txt; ta.hidden = false; ta.select(); }
  };
  try { navigator.clipboard.writeText(txt).then(function(){ copy.textContent = '복사했습니다'; }, fallback); }
  catch(ignore) { fallback(); }
});
if(pfBox) pfBox.addEventListener('change', function(e){
  var inp = e.target.closest('.pf-note');
  if(!inp) return;
  var k = inp.getAttribute('data-pf-note'), v = inp.value.trim();
  if(v) pfForgot[k] = v; else delete pfForgot[k];
  saveChapterLearning();
});
// 같은 완료키가 여러 목표에 그려져도 버튼 상태는 함께 바뀐다.
function syncDoneButtons(key){
  var on = !!doneMarks[key];
  document.querySelectorAll('.done-btn[data-done]').forEach(function(b){
    if(b.getAttribute('data-done') !== key) return;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? '완료' : '완료 체크';
  });
}
document.addEventListener('click', function(e){
  var b = e.target.closest('.done-btn');
  if(!b) return;
  var key = b.getAttribute('data-done');
  if(doneMarks[key]) delete doneMarks[key]; else doneMarks[key] = 1;
  syncDoneButtons(key);
  saveChapterLearning();
  if(key.indexOf('pr:') === 0) syncDoneDots('pracDots', pracDeck(), 'pr');
});
// 복사 — 선택이 접힌 details(예제 상자 「답 보기」 등)나 화면 단추 · 표지에 닿으면 클립보드 text/html 을 선택 범위의 DOM 조각으로만 채운다.
//   재는 것: 선택 범위가 닫힌 details 나 COPY_SKIP(단추 · 펼침 머리 · 자가 채점 줄)과 겹치나. 겹치면 plain = 보이는 선택 글(표지는 CSS user-select:none 이 뺀다),
//   html = 범위 조각에서 닫힌 details 의 내용과 COPY_SKIP 을 뺀 것. 채운 빈칸(.blankbtn.filled)은 글이라 남긴다.
//   근거: 2026-11-30 사용자 — 「답 보기 · 자가 채점 O△X · 완료 체크 · 정답 · 풀이 펼치기 · 교재 표에서 찾는 값」이 같이 붙음(SYS-20261130-COPY-UI-CHROME).
//   근거: 2026-11-25 사용자 — 예제 상자를 「답 보기」까지 끌어 복사하면 Claude 입력창(text/html 을 읽음)에 장 전체가 붙고
//   메모장(text/plain)에는 고른 만큼만 붙었다(SYS-20261125-COPY-MX-PASTE).
//   못 보는 것: 브라우저 기본 직렬화가 왜 커졌는지(내장 브라우저 창이 클립보드를 막아 기본 출력은 못 쟀다) · 닫힌 details 에 안 닿는 선택은 기본 동작 그대로.
var COPY_SKIP = 'button:not(.blankbtn), summary, .selfmark';
document.addEventListener('copy', function(e){
  var sel = window.getSelection();
  if(!e.clipboardData || !sel || !sel.rangeCount || sel.isCollapsed) return;
  var r = sel.getRangeAt(0);
  var touches = Array.prototype.some.call(document.querySelectorAll('details:not([open]), ' + COPY_SKIP), function(d){ return r.intersectsNode(d); });
  if(!touches) return;
  var box = document.createElement('div');
  box.appendChild(r.cloneContents());
  box.querySelectorAll('details:not([open])').forEach(function(d){
    Array.prototype.slice.call(d.children).forEach(function(c){ if(c.tagName !== 'SUMMARY') c.remove(); });
  });
  box.querySelectorAll(COPY_SKIP).forEach(function(c){ c.remove(); });
  e.clipboardData.setData('text/plain', sel.toString());
  e.clipboardData.setData('text/html', box.innerHTML);
  e.preventDefault();
});
// 선택이 있는 동안 닫힌 details 의 summary 밖 내용을 DOM 에서 떼어 둔다 — 복사 경로가 위 copy 처리기를 안 거쳐도
//   (2026-11-28 사용자 붙여넣기: 처리기가 있는 판인데 접힌 문제 답이 빈 「1.」 7줄로 붙음 — 브라우저 기본 직렬화가
//   안 보이는 ol/li 의 껍데기를 싣는다) 닫힌 답의 껍데기가 클립보드에 못 들어간다.
//   재는 것: selectionchange 의 선택이 비었나. 비면 · 왼쪽 단추 누름 · Ctrl/⌘ 없는 키 · 펼침(toggle)에서 되붙인다 —
//   사용자 동작으로 도는 코드가 닫힌 details 속을 찾기 전에 돌아와 있게. 오른쪽 단추는 되붙이지 않는다(메뉴 「복사」 경로).
//   못 보는 것: 선택이 남은 채 스크립트가 사용자 동작 없이 details 속을 찾는 경우(현재 그런 코드는 없다고 가정 — 타이머 구동 렌더).
var foldStore = new WeakMap(), foldDetached = [];
function foldDetach(){
  document.querySelectorAll('details:not([open])').forEach(function(d){
    if(foldStore.has(d)) return;
    var f = document.createDocumentFragment();
    Array.prototype.slice.call(d.childNodes).forEach(function(c){
      if(c.nodeType === 1 && c.tagName === 'SUMMARY') return;
      f.appendChild(c);
    });
    if(!f.childNodes.length) return;
    foldStore.set(d, f);
    foldDetached.push(d);
  });
}
function foldRestore(d){
  var f = foldStore.get(d);
  if(!f) return;
  d.appendChild(f);
  foldStore.delete(d);
}
function foldRestoreAll(){
  if(!foldDetached.length) return;
  foldDetached.forEach(foldRestore);
  foldDetached = [];
}
document.addEventListener('selectionchange', function(){
  var s = window.getSelection();
  if(s && s.rangeCount && !s.isCollapsed) foldDetach(); else foldRestoreAll();
});
document.addEventListener('pointerdown', function(e){ if(e.button === 0) foldRestoreAll(); }, true);
document.addEventListener('keydown', function(e){ if(!e.ctrlKey && !e.metaKey) foldRestoreAll(); }, true);
document.addEventListener('toggle', function(e){ if(e.target.open) foldRestore(e.target); }, true);
// {i:인덱스, fp:목록 지문}. 지문이 다르면 버린다 — `reviewPlanFingerprint` 주석이 정본.
var reviewCursor = (chapterLearning.reviewCursor && typeof chapterLearning.reviewCursor === 'object')
  ? chapterLearning.reviewCursor : null;

function renderCourseTree(){
  var current = Number(CH.chapterNumber);
  // ★★ **사이드바는 «지금 보고 있는 과목» 만 보여준다** (2026-08-15, 사용자 지시:
  //   *"사이드바는 이제는 지금 보고 있는 것만 나오게 하자. 나머진 그냥 목록 가서 보게 하고"*).
  //   예전에는 전 과목을 싣고 «이 과목만» 이라는 **설정**으로 접을 수 있게 했는데, 설정이면
  //   ⑴ 기본값을 본 사람과 안 본 사람의 화면이 갈리고 ⑵ **데이터는 어차피 전 과목이 실린다.**
  //   실측(ch02): 전 과목 트리가 장마다 7.1KB — 30과목이면 25KB × 300장 ≈ 7.5MB 중복이다.
  //   화면 판단으로 좁히니 그 중복이 **따라서** 사라졌다(뷰어 분리와 같은 자리).
  //   다른 과목으로 가는 길은 위의 «← 전공 정리 홈» 하나다 — 그래서 `subjectHref`·`LOCAL_PORTS`
  //   (로컬은 과목마다 포트가 달라 런타임에 골라야 했던 배선)도 **함께 죽었다.**
  //   ★ 빌드가 이미 이 과목만 넣지만 여기서도 거른다 — 낡은 산출물이 섞여도 화면이 안 흔들린다.
  var visibleSubjects = COURSE_TREE.filter(function(s){ return s.name === CURRENT_SUBJECT; });
  document.getElementById('courseTree').innerHTML = visibleSubjects.map(function(subj){
    var isCur = true;
    // 장 번호 숨김은 과목 선언(`hideNo` ← index.json `sidebarHideChapterNumbers`)만 따른다. 주차순 배치(전전 ch16 이 9주차)는
    //   「16 다음 09」로 헷갈렸고(사용자 2026-11-22 「09 앞에 16이 있는게 맞나」), 수업 순서(공수2 7→9→8)는 번호가 뜻을 가져
    //   오름차순 자동 판정이 그것까지 지웠다(사용자 같은 날 「이거왜 9장 사라졌지」).
    var showNo = !subj.hideNo;
    var chaps = subj.chapters.filter(function(ch){return !ch.alternateFor;}).map(function(ch){
      var num = String(ch.number).padStart(2, '0');
      var inner = (showNo ? '<span class="chapter-no">' + num + '</span>' : '') +
        '<span class="chapter-title">' + esc(ch.title) +
        (ch.status === 'reviewing' ? '<span class="chapter-status">검수 중</span>' : '') + '</span>';
      if(!ch.built){
        return '<div class="chapter-link disabled">' + inner + '</div>';
      }
      var href = esc(ch.fname);
      var cls = 'chapter-link' + (isCur && ch.number === current ? ' current' : '') +
        (ch.status === 'reviewing' ? ' reviewing' : '');
      var primary='<a class="' + cls + '" href="' + href + '">' + inner + '</a>';
      var variant=subj.chapters.find(function(z){return z.alternateFor===ch.fname;});
      if(!variant)return primary;
      return '<div class="chapter-versions">'+primary+'<a class="term-variant'+(variant.number===current?' current':'')+'" href="'+esc(variant.fname)+'">'+esc(variant.term)+' 자료</a></div>';
    }).join('');
    return '<details class="ct-subj"' + (isCur ? ' open' : '') + '>' +
      '<summary class="ct-head"><span class="ct-name">' + esc(subj.name) +
      '</span><span class="ct-chev">▸</span></summary>' +
      '<div class="ct-chaps">' + chaps + '</div></details>';
  }).join('');
}
function setCoursePane(open){
  var pane = document.getElementById('coursePane');
  pane.classList.toggle('open', open);
  document.getElementById('courseScrim').classList.toggle('open', open);
  // 열 때 지금 장을 창 위쪽 1/3 에 놓는다 — 다음 장이 스크롤 없이 바로 아래 보이게(2026-11-27 사용자
  //   「목차 펼치면 지금 보고 있는 장으로 스크롤 조정 … 다음장 이론 가려고 스크롤 한번 내려야하는게 불편」).
  //   scrollIntoView 는 바깥 문서까지 움직이므로 창의 scrollTop 만 바꾼다.
  if (open) {
    var cur = pane.querySelector('.chapter-link.current,.term-variant.current');
    if (cur) {
      var top = cur.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop;
      pane.scrollTop = Math.max(0, top - pane.clientHeight / 3);
    }
  }
  // ★ 「챕터」 버튼이 하나가 아니다 — 탭마다 좌하단에 떠 있는 것이 하나씩 있다.
  //   id 하나만 갱신하면 화면에 열려 있는데 `aria-expanded` 가 false 인 버튼이 남는다.
  document.querySelectorAll('[data-course-menu]').forEach(function(b){
    b.setAttribute('aria-expanded', String(open));
  });
}
renderCourseTree();
// 같은 장의 다른 학기 자료는 직접 열 수 있다. 다음 장 순회는 대표 장 하나만 지난다.
if(Array.isArray(SUBJECT_NAV) && SUBJECT_NAV.some(function(ch){return ch.alternateFor;})){
  var selectedVariant=SUBJECT_NAV.find(function(ch){return ch.alternateFor && ch.number===Number(CH.chapterNumber);});
  SUBJECT_NAV=SUBJECT_NAV.filter(function(ch){return !ch.alternateFor;}).map(function(ch){
    return selectedVariant && ch.href===selectedVariant.alternateFor ? selectedVariant : ch;
  });
}
// 「전공 정리 홈」은 정적 `../index.html` 하나로 간다 — 로컬에서 고정 포트로 바꿔 끼우던 실행 코드는 2026-11-23 에 걷었다.
//   워크트리마다 포트가 갈리던 때의 잔재라, 다른 포트로 띄운 zip 에서 홈이 안 열렸다(2층 QA 284쪽 · zip 검사 ⑦ 이 리터럴을 막는다).
// 「모두 접기」 버튼은 2026-09-07 에 없앴다 — 과목 이름 옆 화살표(details/summary)가
// 이미 같은 일을 한다는 사용자 지적. 접힘 상태를 저장하던 courseTreeCollapsed 설정도
// 함께 걷어냈다(컨트롤 없는 설정 키는 빌드가 「고아 키」로 막는다).
// 사이드바 전체 접기 버튼(sidebarCollapsed)도 2026-09-17 에 없앴다 — 저장소에 남은 옛 값은
// 위 기본값 루프가 등록 키만 복사하므로 읽히지 않는다(접힌 채 고착되는 경로가 없다).
document.querySelectorAll('[data-course-menu]').forEach(function(btn){
  btn.addEventListener('click', function(){
    setCoursePane(!document.getElementById('coursePane').classList.contains('open'));
  });
});
document.getElementById('courseScrim').addEventListener('click', function(){ setCoursePane(false); });
var persistentCoursePane = window.matchMedia('(min-width:1320px)');
function syncCoursePaneMode(e){
  document.getElementById('coursePane').classList.toggle('drawer-mode', !e.matches);
  setCoursePane(false);
}
syncCoursePaneMode(persistentCoursePane);
if(persistentCoursePane.addEventListener) persistentCoursePane.addEventListener('change', syncCoursePaneMode);
else persistentCoursePane.addListener(syncCoursePaneMode);

var review = CH._reviewChanges || {summary:{added:0, modified:0, deleted:0}};
var reviewEnabled = viewerSettings.reviewHighlights === true;
// 기본 숨김 — 근거는 위 `reviewHideDrill` 선언의 주석이 정본이다.
var reviewHideDrill = viewerSettings.reviewHideDrill !== false;
// 검수에서 빼는 컬렉션. 이름을 여기 한 곳에만 둔다 — 목록·화면·CSS 가 각자 적으면 갈라진다.
var REVIEW_DRILL_PAGES = ['practice', 'problems'];
function reviewHasChanges(){
  var s = review.summary || {};
  return Boolean(s.added || s.modified || s.deleted);
}
function reviewChanged(item, field){
  var changed = item && item._changed;
  return Boolean(changed && (changed.indexOf('new') >= 0 || changed.indexOf(field) >= 0));
}
// 변경 규모 클래스 — 빌드가 넣어준 `_changeLevel`(major/minor)을 색으로 바꾼다.
// 값이 없으면(옛 스냅샷) major 로 본다 — 규모를 모를 때 약하게 칠하면 놓친다.
// ★ 셋째 등급 'cosmetic' 은 2026-08-13 에 없앴다 — 볼 것이 아니면 빌드가 표시를 아예 안 만든다.
function reviewLevelClass(level){
  return level === 'minor' ? ' rv-minor' : '';
}
// ★ 배열 필드가 **원소 단위**로 표시됐으면(빌드가 넣어준 `_granular`) 부모는 칠하지 않는다.
// 사용자 지적 2026-07-29: *"설명하기만 수정했을텐데 왜 떠올리기까지 영역이 전체로 잡혀있지.
// 실제 수정한것만 잡아."* — 배열은 한 필드라 원소 하나만 고쳐도 필드 전체가 변경으로 잡히고,
// 그 배열을 통째로 감싸면 손대지 않은 항목까지 하이라이트된다.
// 명단은 buildlib/review.py 의 GRANULAR_FIELDS 가 정본이다. 거기 필드를 추가하면
// **여기 렌더러도 원소마다 reviewClass 를 붙여야 한다** — 안 그러면 표시가 통째로 사라진다.
function reviewGranular(item, field){
  var granular = item && item._granular;
  return Boolean(granular && granular.indexOf(field) >= 0);
}
// ★★ **마크를 붙이는 자리와 사유를 붙이는 자리는 한 함수다** (통합 2026-08-13, 4회째 지적).
//
//   사용자: *"수정된거 하이라이트 갖다대면 뭘 수정했는지 나타내라고 지금 한 4번은 얘기한것같은데"*
//   ★ 실측하니 **기능은 있는데 자리가 갈려 있었다** — `reviewNote()` 호출부가 넷(삽화·이해도
//     체크·함정·연습문제 카드)뿐이라 **이론 절 · 유도 카드 · 문풀 항목은 `changeNote` 를 채워도
//     화면에 안 떴다.** 데이터를 채우는 것만으로는 그 지적이 안 닫히는 구조였다.
//   ★ 그래서 **두 목록을 하나로 합친다.** 이 함수가 돌려주는 것은 이제 클래스 조각이 아니라
//     **`class="…"` 를 닫고 `data-change-note="…"` 를 여는 조각**이다 — 호출부가 이미 갖고 있는
//     닫는 따옴표가 그 사유를 닫는다. 그래서 **호출부 18곳을 하나도 안 고치고** 마크가 붙는
//     모든 자리에 사유가 따라붙는다(따로 적으면 반드시 갈라진다 — 이 리포가 여러 번 겪었다).
//     호출 형태는 `'<div class="theory-c' + reviewClass(s,'content') + '">'` 그대로다.
function reviewClass(item, field){
  if(reviewGranular(item, field)) return '';
  if(!reviewChanged(item, field)) return '';
  return ' review-mark' + reviewLevelClass(item && item._changeLevel)
    + '" data-change-note="' + reviewNoteText(item);
}
// ★ 긴 글의 **단락 단위** 표시 (2026-08-05). 빌드가 `_changedParas = {필드: [인덱스…]}` 를 넣는다.
//   사용자: *"일부 문구만 수정한거면 거기 관련된 단락 단위로 하면 안돼? 왜 절 단위로 하는거지"*
//   인덱스는 뷰어와 빌드가 **같은 규칙**(`\n{2,}`)으로 잘라야 맞는다 —
//   정본은 buildlib/review.py 의 `paragraphs_of`.
function reviewParaClass(item, field, index){
  var paras = item && item._changedParas && item._changedParas[field];
  if(!(paras && paras.indexOf(index) >= 0)) return '';
  // 위 reviewClass 와 **같은 형태**를 돌려준다 — 마크와 사유는 한 자리에서 나온다.
  return ' review-mark' + reviewLevelClass(item && item._changeLevel)
    + '" data-change-note="' + reviewNoteText(item);
}
// ★ 단락 안 **바뀐 낱말만** 칠한다 (2026-11-24, 사용자 유체 ch05 「이거 전면 수정 실제 수정한 내용이 있는 영역만 나타나게 해 전체 줄 말고」).
//   빌드가 `_changedSpans = {필드: {단락 인덱스: [[시작, 끝], …]}}`(원문 글자 범위, buildlib/review.py changed_word_spans)를 넣는다.
//   원문의 그 자리에 표식 문자 둘(REVIEW_W_ON/OFF)을 끼워 렌더한 뒤, 표식 사이 글을 span.rv-word 로 감싼다 — 수식 · 링크는
//   빌드가 통째 낱말로 잡아 표식이 그 바깥에만 선다(수식 안은 수식 단위). 단락은 마크(배지 · 사유 · ◀▶)를 그대로 갖고 칠만 뗀다(.rv-words).
//   표식 때문에 렌더 꼴이 바뀌면(목록 · 표 · 식 상자 판정) 단락 통째 표시로 되돌린다 — 표시가 사라지느니 넓은 편이 낫다(이진 판정 그대로).
var REVIEW_W_ON = String.fromCharCode(0xE010), REVIEW_W_OFF = String.fromCharCode(0xE011);
function reviewParaBlock(item, field, index, raw){
  var cls = reviewParaClass(item, field, index);
  var spans = cls && item._changedSpans && item._changedSpans[field] && item._changedSpans[field][String(index)];
  if(!spans || !spans.length || typeof document === 'undefined') return fmtBlock(raw, cls);
  var wcls = cls.replace(' review-mark', ' review-mark rv-words'), src = String(raw);
  spans.slice().sort(function(a, b){ return b[0] - a[0]; }).forEach(function(sp){
    src = src.slice(0, sp[0]) + REVIEW_W_ON + src.slice(sp[0], sp[1]) + REVIEW_W_OFF + src.slice(sp[1]);
  });
  // 줄 통째가 바뀐 낱말 하나(전개 줄 · 식 상자의 식 한 줄)면 표식을 빼고 그 줄 상자에 칠을 단다 — 표식이 줄 앞뒤에 서면
  //   「줄 전체가 식 하나」 판정이 깨져 식이 글로 렌더된다(2026-11-24 유체 ch05 전개 줄 4곳이 단락 통째로 되돌아갔다).
  var wholeLines = [], lineNo = -1;
  src = src.split('\n').map(function(l){
    if(!l.trim() || !l.replace(/^\s*:::\w+\s*/, '').trim()) return l;
    lineNo++;
    var m = new RegExp('^(\\s*(?::::\\w+\\s*)?)' + REVIEW_W_ON + '([^' + REVIEW_W_ON + REVIEW_W_OFF + ']*)' + REVIEW_W_OFF + '\\s*$').exec(l);
    if(!m || !/^\\\(/.test(m[2])) return l;
    wholeLines.push(lineNo);
    return m[1] + m[2];
  }).join('\n');
  var html = fmtBlock(src, wcls), strip = new RegExp('[' + REVIEW_W_ON + REVIEW_W_OFF + ']', 'g');
  if(html.replace(strip, '') !== fmtBlock(raw, wcls)) return fmtBlock(raw, cls);
  var box = document.createElement('div'), on = false;
  box.innerHTML = html;
  (function walk(node){
    Array.prototype.slice.call(node.childNodes).forEach(function(c){
      if(c.nodeType === 3){
        var parts = c.nodeValue.split(new RegExp('([' + REVIEW_W_ON + REVIEW_W_OFF + '])')), frag = document.createDocumentFragment();
        parts.forEach(function(t){
          if(t === REVIEW_W_ON){ on = true; return; }
          if(t === REVIEW_W_OFF){ on = false; return; }
          if(!t) return;
          if(on){ var sp = document.createElement('span'); sp.className = 'rv-word'; sp.textContent = t; frag.appendChild(sp); }
          else frag.appendChild(document.createTextNode(t));
        });
        node.replaceChild(frag, c);
      } else if(c.nodeType === 1){
        if(!strip.test(c.textContent)){ strip.lastIndex = 0; if(on) c.classList.add('rv-word'); }
        else { strip.lastIndex = 0; walk(c); }
      }
    });
  })(box);
  if(wholeLines.length){
    var lineEls = box.firstElementChild ? box.firstElementChild.querySelectorAll(':scope > .fchain-line, :scope > .fchain-cap, :scope > .fmath-line') : [];
    if(lineEls.length !== lineNo + 1) return fmtBlock(raw, cls);
    wholeLines.forEach(function(k){ lineEls[k].classList.add('rv-word'); });
  }
  var out = box.innerHTML;
  return strip.test(out) ? fmtBlock(raw, cls) : out;
}
// ★ 변경 사유 툴팁 (2026-07-28 사용자 요청: "머때매 수정 요청했는지 나타나게").
// **문구를 뷰어가 지어내지 않는다** — 데이터의 `changeNote`를 그대로 띄운다.
// 사유는 검수 인박스·워크오더에 남은 **사용자 지적 문장**을 옮겨 적는 것이 원칙이다
// (없는 요약을 만들면 규칙 2 no-fabrication에 걸린다).
// ★ 사유는 **속성값**으로 들어간다. `esc()` 는 따옴표를 안 바꾸므로 여기서 더 조인다 —
//   `esc` 자체를 고치면 본문 렌더 전체가 함께 바뀌므로 이 자리에만 둔다.
function reviewNoteText(item){
  var note = item && item.changeNote;
  // 사유 조각(지적( · 판정( · 소급( · 날짜로 시작)마다 줄을 바꾼다 — 한 덩어리로 이어 붙이면 못 읽는다
  //   (사용자 2026-11-24 「저렇게 지적 사안들 나오면 읽기 힘들어 · 단락 구분이나 줄 엔터키를 넣던가」). 툴팁은 white-space:pre-line.
  return note ? esc(String(note)).replace(/"/g, '&quot;')
    .replace(/ · (?=(?:판정|지적|소급|재판정|보강|근접성 규격|근접성)\(|20\d\d-\d\d-\d\d)/g, '&#10;&#10;') : '';
}
// ★★ **중첩 항목은 주인의 사유를 물려받는다** (열린 날 2026-08-13, 사용자: *"여기서 「잘 놓쳐요」에
//   갖다 대도 뭐 때매 변경 요청한 건지 안 뜨네. 「떠올리기」·「연결하기」도 그렇고"* — 삽화와 **같은
//   부류의 다섯 번째 지적**).
//   ★ 사유는 **절·유도 카드 단위로 한 줄**만 적는다는 판정이라(사용자: *"한 줄씩만 남겨도 돼"*)
//     함정 항목·체크 항목은 자기 `changeNote` 를 갖지 않는 것이 정상이다 → 언제나 빈손이었다.
//   ★ **reviewClass 를 베끼지 않는다.** 그 함수가 돌려주는 조각은 `… data-change-note="<사유>` 로
//     **열린 채** 끝나므로(닫는 따옴표는 호출부가 갖고 있다), 사유가 비었을 때 주인 것을 **이어
//     붙이면** 된다. 판정하는 자를 두 벌로 만들면 반드시 갈라진다 — 이 결함이 그렇게 났다.
function reviewClassOwned(item, field, owner){
  var frag = reviewClass(item, field);
  return (frag && !reviewNoteText(item)) ? frag + reviewNoteText(owner) : frag;
}
// 마크 없이 요소 전체에 사유만 다는 자리(삽화 상자)용. 본문·카드 쪽은 reviewClass 가 겸한다.
function reviewNote(item){
  var note = reviewNoteText(item);
  return note ? ' data-change-note="' + note + '"' : '';
}
// ★★ 뷰어(화면 자체)가 바뀐 것을 알리는 배너 (신설 2026-08-23 — 위 markup 주석이 정본).
//   ★ 데이터 변경점과 **같은 스위치**에 묶는다: 검수 모드를 껐을 때 이것만 남으면
//     «검수 화면» 이라는 상태가 두 개로 갈린다.
//   ★ 닫음은 **판본별**로 기억한다 — 다음에 뷰어를 또 고치면 목록이 달라지므로 다시 뜬다.
//     챕터 단위로만 기억하면 «한 번 닫으면 영영 안 뜬다» 가 되어 이 장치가 스스로 죽는다.
function viewerChangesKey(){
  // 목록 자체가 곧 판본이다 — 한 줄이라도 바뀌면 다른 키가 되어 배너가 다시 뜬다.
  return chapterStoragePrefix + ':viewer-seen:'
       + (VIEWER_CHANGES || []).map(function(c){ return c.at + '|' + c.what; }).join('~');
}
// 아직 「확인했습니다」를 안 누른 뷰어 변경 안내 수. 누른 뒤에는 0 — 장에 본문 변경이 없으면 토글도 숨는다
// (사용자 2026-10-07 「변경할게 없는데 변경 켜짐 저거 자체 아이콘이 뜨면 안되지」, 재발).
function viewerChangesUnseen(){
  var list = VIEWER_CHANGES || [];
  var seen = false;
  try { seen = localStorage.getItem(viewerChangesKey()) === '1'; } catch(ignore) {}
  return seen ? 0 : list.length;
}
function syncViewerChanges(){
  var box = document.getElementById('viewerChanges');
  if(!box) return;
  var list = VIEWER_CHANGES || [];
  // 화면에 띄우지 않는다(사용자 2026-10-07 「공통 화면 변경 안내 이거 안뜨게 해」 SYS-20261007-VIEWER-NOTICE-OFF).
  //   기록 docs/viewer-change-log.txt 와 판본 수락은 그대로 — 상자만 끈다. 되살리려면 이 상수를 true 로.
  var VIEWER_NOTICE_ON = false;
  box.hidden = !(VIEWER_NOTICE_ON && viewerChangesUnseen() && (reviewEnabled || !reviewHasChanges()));
  if(box.hidden) return;
  document.getElementById('viewerChangesList').innerHTML = list.map(function(c){
    return '<li>' + esc(c.what)
      + (c.where ? ' <span class="vc-where">— ' + esc(c.where) + '</span>' : '') + '</li>';
  }).join('');
}
document.addEventListener('click', function(ev){
  if(!ev.target || ev.target.id !== 'viewerChangesOk') return;
  try { localStorage.setItem(viewerChangesKey(), '1'); } catch(ignore) {}
  document.getElementById('viewerChanges').hidden = true;
  syncReviewTools();
});
function reviewToggleLabel(contentChanges, viewerChanges, enabled){
  if(!contentChanges && !viewerChanges) return '변경점 없음';
  return (contentChanges ? '변경점 표시: ' : '화면 변경 안내: ') + (enabled ? '켜짐' : '꺼짐');
}
function syncReviewTools(){
  var summary = review.summary || {};
  var tools = document.getElementById('reviewTools');
  var toggle = document.getElementById('reviewToggle');
  syncViewerChanges();
  // ★★ **뷰어만 바뀐 장에서도 도구를 띄운다** — 안 그러면 배너를 켤 스위치가 화면에 없다.
  //   실제로 이 기능이 필요해진 자리(ch12·ch13)가 «데이터 변경 0 · 뷰어 변경 있음» 이었다:
  //   `reviewHasChanges()` 만 보면 도구가 숨고, 도구가 숨으면 검수 모드를 못 켜고,
  //   못 켜면 배너도 안 뜬다 — **장치가 자기가 알리려던 경우에서만 죽는** 꼴이 된다.
  var visiblePlan = reviewPlan();
  var contentChanges = Boolean(summary.added || summary.modified || visiblePlan.length || summary.deleted);
  // 토글은 본문 변경이 있을 때만(사용자 2026-10-07 재지적) — 뷰어 변경 안내는 상자가 스스로 뜬다.
  var viewerChanges = 0;
  tools.hidden = !contentChanges;
  toggle.classList.toggle('on', reviewEnabled);
  toggle.textContent = reviewToggleLabel(contentChanges, viewerChanges, reviewEnabled);
  // ★ 0인 항목은 적지 않는다 (2026-07-30). 세 항목을 늘 찍으면 `추가 0 · 삭제 0` 처럼
  // **아무 정보도 없는 글자가 폭을 먹는다.** 읽기 열이 640 인 탭에서는 그 폭 때문에
  // `.review-tools` 가 탭바의 **세 번째 줄**로 밀렸고, 탭바는 sticky 라 그만큼 본문 위쪽을
  // 더 덮는다 — 유도·연습문제처럼 **카드 제목이 맨 위에 있는 탭**에서 제목이 잘려 보였다
  // (사용자 지적: *"유도, 연습문제 화면 위치는 좀 위로 끌어가지네"*). 실측 125px → 90px.
  // ★★ **라벨은 «보이는 것»을 센다** (2026-08-13, 사용자: *"4장은 변경점 표시는 뜨는데
  //   화살표가 안 뜨네"*). 그 화면은 `수정 1` 이라고 적혀 있는데 ◀▶ 는 숨어 있었다 —
  //   그 하나가 **전 장 통틀어 3개** 규칙에 걸려 접혔기 때문이다. 요약은 원본 수를 읽고
  //   목록·화면은 접은 뒤를 읽어서 **셋이 갈렸다.**
  //   ★ 이 파일이 반복해 겪은 부류다: 요약·목록·화면은 **같은 판정 하나**를 읽어야 한다.
  //   ★ 접은 건수는 라벨에 남긴다 — 접은 사실이 화면에서 사라지면 '다 봤다'가 거짓이 된다.
  var foldedAway = visiblePlan.foldedAway || 0;
  var parts = [];
  if(summary.added) parts.push('추가 ' + summary.added);
  if(visiblePlan.length) parts.push('수정 ' + visiblePlan.length);
  if(summary.deleted) parts.push('삭제 ' + summary.deleted);
  if(foldedAway) parts.push('같은 사유 ' + foldedAway + ' 접힘');
  var summaryEl = document.getElementById('reviewSummary');
  // `이번 변경: ` 접두어는 폭만 먹는다 — 바로 왼쪽 버튼이 이미 '변경점 표시'라고 말하고 있다.
  // 전체 문구는 title 로 남긴다(정보를 버리는 게 아니라 옮기는 것이다).
  summaryEl.textContent = parts.join(' · ');
  summaryEl.title = parts.length ? '이번 변경: ' + parts.join(' · ') : '';
  document.documentElement.classList.toggle('review-mode', reviewEnabled);
  document.documentElement.classList.toggle('review-hide-drill', reviewHideDrill);
  // 라벨에 **숨긴 건수**를 박는다 — 접은 사실이 화면에서 사라지면 '다 봤다'가 거짓이 된다.
  // (2026-08-13: 같은 장치를 갖고 있던 '표기만 숨김' 버튼이 없어져, 이 규율을 잠그는 회귀는
  //  `test_review_drill_fold_label` 로 옮겼다.)
  var drillBtn = document.getElementById('reviewDrill');
  var drillHidden = reviewHideDrill
    ? (function(){ reviewHideDrill = false; var all = reviewPlan().length;
                   reviewHideDrill = true; return all - reviewPlan().length; })()
    : 0;
  // ★ 버튼을 **항상 내린다** — `reviewPlan` 이 더는 이 값을 읽지 않는다(위 hiddenPages 주석).
  //   판정이 `hiddenTabs` 하나로 정리되어 사람이 끌 스위치가 남지 않았다. 눌러도 아무 일이
  //   없는 버튼을 남기면 *"내가 뭘 안 보고 있나"* 를 잘못 읽게 된다.
  drillBtn.hidden = true;
  drillBtn.classList.toggle('on', reviewHideDrill);
  drillBtn.textContent = reviewHideDrill
    ? '연습·문제 ' + drillHidden + ' 숨김' : '연습·문제 표시 중';
  drillBtn.setAttribute('aria-pressed', reviewHideDrill ? 'true' : 'false');
  syncReviewNavigation();
}
var reviewNavIndex = -1;
// ★ 중첩된 변경점은 **바깥 하나로 센다** (2026-07-28 사용자 실측).
// 한 덩어리(카드 하나) 안에 변경점 요소가 여러 개 중첩돼 있으면 카운터가 그만큼 부풀고,
// 화면상 같은 자리라 이동해도 제자리처럼 보인다. 사용자가 겪은 증상: *"1/58 에서 뒤로 가니까
// 51/58 이 되었어 — 하나의 뭉텅이에 대해 51~58 이 누적이라 그런것같은데."* 정확한 진단이었다.
// 조상이 이미 대상이면 그 자손은 별도 대상으로 세지 않는다.
function reviewOutermost(list){
  return list.filter(function(el){
    return !list.some(function(other){ return other !== el && other.contains(el); });
  });
}
function reviewTargets(){
  return reviewOutermost(Array.from(document.querySelectorAll('.review-mark, .review-diagram')));
}
// ★★ '표기만' 접기 판정(reviewElCosmeticOnly·reviewItemCosmeticOnly)은 **없앴다** (2026-08-13).
//   그 두 함수는 *접어도 되는가* 를 물었는데, 이제 판정이 하나로 앞당겨졌다 —
//   **볼 것이 아니면 빌드가 표시를 아예 안 만든다**(buildlib/review.py 의 판정선이 정본).
//   그래서 목록·화면이 물어야 할 것은 '변경이 있는가' 하나뿐이고, 접기 층이 통째로 사라졌다.
// ★★ 변경점 목록을 **DOM에서 만들면 안 된다** (신설 2026-07-30, 사용자 검수 중 발견).
//
// 문풀·유도는 스테퍼가 카드를 **한 장만** 렌더한다(renderPracCard·renderDerivCard).
// 그래서 DOM 기반 목록에는 지금 펼친 카드의 변경점만 들어가고 나머지는 **없는 것처럼 빠진다**
// — ◀▶ 로 도달할 방법이 아예 없다. 실측(ch01, 2026-07-30):
//   문풀 8문항 중 변경 7 → 목록엔 1 · 유도 13공식 중 변경 7 → 목록엔 1 · 화면 62 vs 실제 74.
// 검수자가 **12건을 못 본 채로 '다 봤다'고 끝내는** 결함이다. 사용자가 본 증상
// (*"24에서 25 갈 때 … 26은 또 왜 연습문제로 가"*)은 결과일 뿐 원인이 아니었다.
//
// 재발 구조: 2026-07-25에 **똑같은 부류**(숨은 것은 목록에서 사라진다)를 *페이지* 경계에서
// 고쳤는데 **스테퍼 경계는 잠그지 않았다** — 축 하나를 남겨 둔 것이다(AGENTS 규칙 7-⑷).
// → 목록을 화면이 아니라 **데이터**에서 만든다. 무엇이 펼쳐져 있든 개수가 변하지 않는다.
function reviewCardHasChange(item){
  if(!item) return false;
  if(item._changed && item._changed.length) return true;
  return (item.diagrams || []).some(function(d){ return d._reviewChanged; });
}
// 계획의 각 원소: {page, el} = 이미 화면에 있는 것 · {page, index} = 스테퍼로 펼쳐야 보이는 것.
// ★ 목록과 화면과 요약이 **같은 판정**을 써야 한다. 셋 중 하나만 달라도 ◀▶ 가 아무것도 없는
//   자리에 멈추거나 도달 불가가 된다. 2026-08-13 부터 그 판정은 **빌드가 표시를 만들었는가**
//   하나로 통일됐다 — 뷰어에는 걸러낼 층이 남아 있지 않다.
function reviewPlan(){
  var plan = [];
  Array.from(document.querySelectorAll('.page[data-page]')).forEach(function(page){
    var name = page.getAttribute('data-page');
    // 문풀·연습문제를 뺀다 — **목록에서** 빼야 카운터의 분모와 ◀▶ 가 함께 맞는다.
    // 화면 하이라이트만 지우고 목록에 남기면 ◀▶ 가 아무것도 없는 자리에 멈춘다
    // (2026-07-30 주석이 적어 둔 '목록과 화면이 같은 판정을 써야 한다'가 그 뜻이다).
    // ★ **그 장에서 그 탭을 숨겼을 때만** 뺀다 (좁힘 2026-08-07).
    //   사용자: *"1~2장은 문풀, 연습 표시 숨기지마. 얘넨 다 봤던거잖아."*
    //   처음 구현은 컬렉션 이름만 보고 **전 챕터에서** 뺐는데, 안 보기로 한 것은
    //   *컬렉션*이 아니라 **ch03 이후의 그 컬렉션**이었다. ch01·ch02 는 문풀·연습까지 검수를
    //   마쳤으므로 그 표식은 대조할 기억이 있다 — 빼면 오히려 본 것을 못 세게 된다.
    //   판정은 `hiddenTabs`(챕터가 스스로 선언한 숨김)에 얹는다 — **화면에 없는 탭만** 뺀다는
    //   뜻이라, 화면과 목록이 한 선언을 함께 읽는다(같은 판정을 두 곳이 따로 하면 갈라진다).
    // ★★ **숨긴 탭의 표식은 언제나 뺀다 — 토글과 무관하다** (2026-08-07, 사용자 재지적:
    //   *"3장 이후는 문풀 연습 변경점 표기하지마. 아니 검수 자체를 시작 안한 애들인데
    //   왜 뜨는건데"*).
    //   앞선 판(같은 날)은 `reviewHideDrill && … && hiddenPages` 로 **셋을 모두** 요구했다.
    //   그래서 사용자가 ch01 을 보려고 토글을 끄자 **ch03 이후의 숨긴 탭까지 함께 열렸다** —
    //   화면에 없는 콘텐츠의 표식이 목록에 들어와 카운터를 부풀리고 ◀▶ 가 빈 자리에 섰다.
    //   ★ 판정은 하나면 된다: **화면에 없는 것은 검수할 수 없다.** 사람이 끌 수 있는 스위치를
    //     그 위에 얹으면, 스위치 하나가 두 가지 뜻(내 장의 문풀 / 남의 장의 숨긴 탭)을 겸하게 된다.
    // ★ 연습 덱은 문제 탭 머리에 산다(2026-09-19 합침) — 빈 `practice` 섹션은 건너뛰고 문제 갈래가 덱을 센다.
    //   옛 판은 `practice` 를 늘 숨긴 탭으로 빼고 문제 탭 DOM 만 셌다 — 지금 펼친 빈칸 카드 하나만 목록에 들어가
    //   카드를 넘길 때마다 목록이 바뀌었다(사용자 2026-10-02 「2에서 3으로 안 가지고 3에서 여러 번 눌러야 4번」).
    if(name === 'practice') return;
    if(hiddenPages.indexOf(name) >= 0) return;
    // 유도·예제 카드는 이론 탭의 절 흐름 블록에 **전부** 펼쳐진다(2026-11-20) — 아래 일반 갈래가 이론 DOM 의
    //   표식으로 센다. 덱 번호로 셀 스테퍼가 이제 연습(빈칸 풀이) 하나뿐이다.
    if(name === 'problems'){
      pracDeck().forEach(function(item, i){
        if(reviewCardHasChange(item)) plan.push({page:'practice', index:i});
      });
      var pracBlockEl = document.getElementById('pracBlock');
      reviewOutermost(Array.from(page.querySelectorAll('.review-mark, .review-diagram')))
        .forEach(function(el){
          if(!(pracBlockEl && pracBlockEl.contains(el))) plan.push({page:name, el:el});
        });
      return;
    }
    reviewOutermost(Array.from(page.querySelectorAll('.review-mark, .review-diagram')))
      .forEach(function(el){ plan.push({page:name, el:el}); });
  });
  // ★ 부류 접기는 **목록을 만드는 이 자리 하나**에서 한다 — 카운터·◀▶·되추론이 전부 이 함수를
  //   부르므로, 접힌 목록을 여기서 돌려주면 셋이 자동으로 같은 것을 본다. 접기를 소비자마다
  //   따로 하면 ◀▶ 가 목록에 없는 자리에 서게 된다(위 「목록과 화면과 요약이 같은 판정을」).
  return reviewFoldPlan(plan);
}
// ★★ 착지하기 **전에** 접힌 것을 펼친다 (열린 날 2026-08-06, 사용자 지적 두 줄).
//
//   *"변경점 표시로 이동할 때 연습문제의 경우 일단 화면 위치 자체가 나오는 거 대비 좀 아래에 있어"*
//   *"그리고 삽화나 정답 풀이면 펼쳐져서 나에게 보여야 하는데 내가 일일이 누르는게 불편해"*
//
// ★ 두 증상은 **한 원인**이다. 연습문제의 변경점은 거의 전부 닫힌 `<details>` 안에 산다 —
//   `.q-answer`(정답·풀이 뼈대)와 `.q-fig-hint`(삽화 힌트), 이론의 `.cc-item`(이해도 체크)도 같다.
//   ★★ **정정 2026-08-07 — 원인을 정확히 적는다.** 처음엔 *"닫힌 details 의 자손은 display:none 이라
//   rect 가 0"* 이라고 적었는데 **틀렸다.** 지금 브라우저는 닫힌 `<details>` 를 `content-visibility`
//   로 건너뛰고, 그 서브트리의 `getBoundingClientRect()` 는 0 이 아니라 **직전 레이아웃의 낡은 값**을
//   돌려준다(실측: 닫힌 채 `checkVisibility() === false` 인데 rect 높이는 44 로 남아 있었다).
//   그래서 `scrollElementBelowBar` 는 *그럴듯하지만 어긋난* y 로 스크롤했고, 증상이
//   '완전히 엉뚱한 자리'가 아니라 사용자가 말한 **"나오는 거 대비 좀 아래"** 였던 것이다.
//   ⑵ 서고 나서도 무엇이 바뀌었는지 보이지 않아 사용자가 직접 펼쳐야 했다.
//   ※ 이 서브트리를 잴 때 `offsetHeight`·`getBoundingClientRect` 는 판정 근거가 못 된다 —
//     보이는지는 `checkVisibility()` 로 묻는다.
//   → **펼치고 나서 잰다.** 순서를 바꾸는 것이 고침의 전부이고, 그러면 두 증상이 함께 사라진다.
//
// ★ 왜 '펼치기'가 검수 모드에서 정답을 미리 보여도 되는가: 이 버튼은 **검수자**의 도구다.
//   스스로 풀어 보는 흐름(먼저 스스로 푼 다음에 펼치기)은 검수 모드를 껐을 때의 이야기이고,
//   여기서 접힌 채 두면 *바뀐 것을 확인할 수 없다* 는 목적 자체가 무너진다.
//
// ★ 범위: **조상은 전부**, **자손은 변경점을 품은 것만** 편다. 카드 하나를 열자고 그 페이지의
//   details 를 통째로 열면 검수 화면이 통째로 펼쳐져 무엇이 바뀐 자리인지 되레 안 보인다.
//   단 대상 자신이 통째로 새 카드(`review-mark`)면 그 안은 전부 새것이므로 전부 편다.
// 검수 이동이 연 접힘은 「풀었다」가 아니다 — 표시를 달아 두고 완료 자동 체크가 건너뛴다(2026-10-18 유체 ch03 Q4,
//   사용자 「변경점 표시로 이동하면서 본건데 이걸 완료로 처리하면 안되지」). 사용자가 접으면 표시가 지워진다.
function reviewOpenDetails(d){
  d.setAttribute('data-review-opened', '1');
  d.open = true;
}
function reviewRevealTarget(el){
  if(!el || !el.parentElement) return el;
  for(var n = el.parentElement; n && n !== document.body; n = n.parentElement){
    if(n.tagName === 'DETAILS' && !n.open) reviewOpenDetails(n);
  }
  var wholeCardIsNew = el.classList && el.classList.contains('review-mark');
  Array.prototype.forEach.call(el.querySelectorAll ? el.querySelectorAll('details') : [],
    function(d){
      if(d.open) return;
      if(wholeCardIsNew || d.querySelector('.review-mark, .review-diagram')) reviewOpenDetails(d);
    });
  return el;
}
// 계획 한 항목을 실제로 띄우고 스크롤할 요소를 돌려준다. 스테퍼 항목은 **카드를 먼저 펼친다.**
function reviewShowPlanEntry(entry){
  readerReveal(entry.el);
  if(entry.el && entry.el.closest('.pcard-work[hidden], .drawing-first .diagram-box')){
    var reveal = entry.el.closest('.pcard').querySelector('.start-work');
    if(reveal) reveal.click();
  }
  showPage(entry.page);
  if(entry.index === undefined){
    // 이론 절 흐름의 예제 카드도 풀이 그림·최종답은 빈칸 답을 다 펼쳐야 보인다 — 연습 카드와 같은 처리.
    var exHost = entry.el && entry.el.closest && entry.el.closest('.ex-host');
    if(exHost && entry.el.closest('.pcard-sol-fig, .expected')){
      Array.from(exHost.querySelectorAll('.answers details')).forEach(function(d){
        reviewOpenDetails(d);
        d.dispatchEvent(new Event('toggle'));
      });
    }
    return reviewRevealTarget(entry.el);
  }
  pracIndex = entry.index; renderPracCard();
  var page = document.getElementById('pracCard');
  if(!page) return null;
  var found = reviewOutermost(Array.from(page.querySelectorAll('.review-mark, .review-diagram')));
  var target = found[0] || page;
  // 풀이 그림/최종답은 sibling answers 전체가 열려야 보인다. toggle 동기화 후 잰다.
  if(entry.page === 'practice' && target.closest('.pcard-sol-fig, .expected')){
    Array.from(page.querySelectorAll('.answers details')).forEach(function(d){
      reviewOpenDetails(d);
      d.dispatchEvent(new Event('toggle'));
    });
  }
  return reviewRevealTarget(target);
}
// 중첩되어 빠진 자손들의 사유를 바깥 대상 하나로 합쳐 보여 준다(사유가 흩어지면 못 읽는다).
function reviewNoteFor(el){
  var notes = [];
  var self = el.getAttribute('data-change-note');
  if(self) notes.push(self);
  el.querySelectorAll('[data-change-note]').forEach(function(n){
    var v = n.getAttribute('data-change-note');
    if(v && notes.indexOf(v) < 0) notes.push(v);
  });
  return notes.join('\n· ');
}
// ★★ **같은 사유는 한 부류다** — 툴팁도 ◀▶ 도 이 판정 하나를 쓴다 (신설 2026-08-13).
//
//   사용자: *"저런 거 지적 한 개인데 `E/m`, `U/m` 2번 했다고 두 번 나타날 필요는 없어 보이는데."* ·
//   *"이런 거는 지적 하나이고 되게 간단한 수정 사항이고, **초반에 몇 개만 타당하면 굳이 더 볼
//   필요는 없어 보이는데.**"* (그 표기 부류는 ch01~ch06 에 445곳이다.)
//
//   ★ 기계적으로 한 부류를 N번 적용한 것은 **앞 몇 개가 맞으면 나머지도 맞다** — 같은 코드가
//     같은 규칙으로 찍었기 때문이다. 그런데 ◀▶ 는 그 N곳을 하나씩 세워 검수가 노동이 됐다.
//   ★ **감추지는 않는다.** 같은 날 사용자는 정반대도 지적했다(*"V 수정한 게 뭐가 수정된 건지
//     표시가 안 되어 있네"*). 그래서 **칠은 전부 남기고**, 접은 건수를 카운터 옆에 박는다
//     (`문풀·연습 N 숨김` 라벨과 같은 규율 — 접은 사실이 화면에서 사라지면 '다 봤다'가 거짓이 된다).
//   ★ **부류의 이름은 사유 문자열 그 자체다.** 새 분류 축을 만들지 않는다.
//   ★ **사유가 없는 마크는 묶지 않는다** — 부류를 알 수 없으니 하나씩 서는 것이 맞다.
//   ★ 3 인 이유: 사용자가 *"초반에 몇 개만"* 이라 했고, 1 이면 **그 부류가 한 자리에서만 맞는지
//     확인할 수 없다**(자리마다 문맥이 다르다). 2 는 우연을 못 가른다. 3 이면 서로 다른 탭·카드에
//     걸릴 가능성이 높아 '같은 규칙이 여러 문맥에서 맞다'를 볼 수 있다. 부류가 3건 이하면
//     **아무것도 달라지지 않는다**(대부분의 지적이 그렇다).
var REVIEW_CLASS_STOPS = 3;
// 항목(카드·절)의 경계. 이 안에서 같은 사유가 되풀이되면 툴팁을 접는다.
var REVIEW_ITEM_SEL = '.fcard, .qcard, .pcard, .q-card, [id^="theory-sec-"]';
// ★★ 묶는 단위는 **사유 글 전체가 아니라 그 머리의 부류 선언**이다 (고침 2026-08-13).
//   옛 주석은 *"부류의 이름은 사유 문자열 그 자체다"* 였는데, 실측하면 **카드마다 조치 문장이
//   달라** 같은 부류 12곳이 12개의 부류로 갈렸다(ch01: 접힌 것이 2곳뿐이었다).
//   사유 글의 머리 `지적(날짜, 부류 …)` 가 **저자가 선언한 부류**다 — 그걸 키로 쓴다.
//   새 분류 축을 만드는 것이 아니라, **이미 글에 적혀 있는 선언을 읽는** 것이다.
function reviewNoteKey(note){
  var m = /^지적\([^)]*\)/.exec(note || '');
  return m ? m[0] : (note || '');
}
function reviewEntryNote(entry){
  if(entry.el) return reviewNoteFor(entry.el) || '';
  var item = pracDeck()[entry.index];   // 덱 번호 항목은 이제 연습뿐이다(유도·예제는 이론 DOM 표식으로 센다, 2026-11-20)
  return (item && item.changeNote) ? String(item.changeNote) : '';
}
// 목록을 부류별로 접는다. 각 항목에 `note·groupRank·groupTotal` 을 달아 카운터가 읽게 한다.
//
// ★★★ **목록과 화면은 같은 판정을 쓴다** (2026-08-13, 사용자 3회째: *"변경점 표시로
//   하이라이트 안 나타나는데 정작 위치는 옮겨지는 애가 있네."*).
//   갈라진 이유: 화면(`reviewFoldDuplicateNotes`)은 ⑴겹친 마크 ⑵같은 카드 안 중복 ⑶부류 3개
//   **셋**으로 껐는데, 목록은 ⑶ 만 봤다. 그래서 ⑴⑵ 로 꺼진 것이 목록에 남아 **칠이 없는 자리로
//   커서가 갔다.** → 목록은 이제 **화면이 껐는가**(`data-note-quiet`)를 그대로 읽는다.
//   판정을 두 번 적지 않는 것이 이 리포가 같은 부류를 세 번 겪고 얻은 규율이다.
//
// ★★ **부류 카운트는 전 장을 통틀어 센다** (2026-08-13, 사용자: *"모든 장에 대해 수정 돌리는
//   거는 다 합쳐서 3개에 대해서만 나타내 — 굳이 모든 장마다 하나씩 보여줄 필요 없잖아."*).
//   맞는 말이다: 전 장 공통 수정(종이색 등)은 **한 번 이해하면 나머지 20번이 정보 0** 이다.
//   챕터 HTML 은 서로 독립이라 화면에 전역 상태가 없으므로, **빌드가** 앞 장들에서 그 부류가
//   몇 번 나왔는지를 세어 `REVIEW_NOTE_SEEN` 으로 넣어 준다. 여기서는 그 수를 **시작값**으로 쓴다.
function reviewNoteSeenBefore(key){
  return (typeof REVIEW_NOTE_SEEN === 'object' && REVIEW_NOTE_SEEN && REVIEW_NOTE_SEEN[key]) || 0;
}
function reviewFoldPlan(plan){
  var total = {}, seen = {}, out = [];
  plan.forEach(function(e){
    e.note = reviewEntryNote(e);
    e.noteKey = reviewNoteKey(e.note);
    if(e.note) total[e.noteKey] = (total[e.noteKey] || 0) + 1;
  });
  plan.forEach(function(e){
    // 화면이 끈 것은 목록에서도 뺀다 — 보이지 않는 자리로 커서를 보내지 않는다.
    if(e.el && e.el.hasAttribute && e.el.hasAttribute('data-note-quiet')) return;
    if(!e.note){ e.groupRank = 1; e.groupTotal = 1; out.push(e); return; }
    if(seen[e.noteKey] === undefined) seen[e.noteKey] = reviewNoteSeenBefore(e.noteKey);
    var rank = seen[e.noteKey] = seen[e.noteKey] + 1;
    e.groupRank = rank;
    e.groupTotal = total[e.noteKey] + reviewNoteSeenBefore(e.noteKey);
    if(rank <= REVIEW_CLASS_STOPS) out.push(e);
  });
  out.foldedAway = plan.length - out.length;
  return out;
}
// ★★ **표시는 하나뿐이다 — `data-note-quiet`.** 붙으면 칠·배지·툴팁이 **함께** 꺼진다.
//   (2026-08-13 통합. 전에는 `data-note-folded`(툴팁만 끔)와 둘이었는데, 그 조합이 곧
//   **"칠은 보이는데 갖다 대도 사유가 안 뜬다"** 였다 — 같은 지적을 다섯 번 받은 자리다.
//   불변조건을 하나로 못 박는다: **보이는 마크에는 반드시 사유가 뜬다.**)
//   ⑴ 조상이 같은 사유를 달고 있으면 끈다(겹친 마크. `reviewOutermost` 와 같은 판정 —
//      CSS `:hover` 는 조상까지 함께 걸려 검은 상자가 두 겹으로 뜨고, 칠도 두 겹이 된다).
//   ⑵ 같은 항목(카드·절) 안에서 같은 사유가 `REVIEW_CLASS_STOPS` 번 넘게 나오면 끈다
//      (2026-08-29 정정 — 전에는 두 번째부터 껐는데, 그러면 한 절 안에 서로 다른 자리
//      셋(삽화 하나·pitfall 둘)이 우연히 같은 사유를 달았을 뿐인데 둘이 안 보였다.
//      「한 장만 보는 자리」에서는 접을 이유가 없다 — 접는 근거는 ⑶ 과 같아야 한다).
//      **사유가 다르면 각각 남는다.**
//   ⑶ 같은 부류가 챕터를 넘나들며 `REVIEW_CLASS_STOPS` 번 나온 뒤로도 끈다(아래).
//   ★ 사유 **속성 자체는 지우지 않는다** — ◀▶ 의 `reviewNoteFor` 가 계속 읽어야 한다.
function reviewFoldDuplicateNotes(){
  var owners = [], sets = [];
  Array.prototype.forEach.call(document.querySelectorAll('[data-change-note]'), function(el){
    el.removeAttribute('data-note-quiet');
    // 실제 바뀐 그림은 사유의 반복 횟수로 숨기지 않는다(사용자 2026-09-15).
    if(el.classList.contains('review-diagram')) return;
    var note = el.getAttribute('data-change-note');
    if(!note) return;
    for(var p = el.parentElement; p; p = p.parentElement){
      if(p.getAttribute && p.getAttribute('data-change-note') === note){
        el.setAttribute('data-note-quiet', ''); return;
      }
    }
    var owner = (el.parentElement && el.parentElement.closest(REVIEW_ITEM_SEL))
      || el.parentElement || document.body;
    var at = owners.indexOf(owner);
    if(at < 0){ at = owners.push(owner) - 1; sets.push({}); }
    sets[at][note] = (sets[at][note] || 0) + 1;
    if(sets[at][note] > REVIEW_CLASS_STOPS){ el.setAttribute('data-note-quiet', ''); return; }
  });
  // ⑶ ★★★ **같은 사유가 REVIEW_CLASS_STOPS 번 나온 뒤로는 칠도 하지 않는다** (2026-08-13).
  //   ◀▶ 목록은 이미 앞 3개에서만 섰는데 화면은 전부 칠해져 있어 **둘이 갈려 있었다** —
  //   "굳이 안 봐도 되는 건 넘기고 봐야 하는 것만" 이라는 요구가 목록에만 반영돼 있던 셈이다.
  //   세는 단위를 목록과 같게 **바깥 마크**로 잡는다(안쪽 겹친 마크는 위 ⑴⑵ 가 이미 접었다).
  //   ★ 시작값은 **앞 장들에서 이미 보여 준 수**다 — 전 장 공통 수정을 장마다 3개씩
  //     보여 주면 7장에서 21번이고, 그건 «한 번 이해하면 나머지는 정보 0» 인 것을 21번 보는 것이다.
  var shown = {};
  Array.prototype.forEach.call(
    document.querySelectorAll('.review-mark[data-change-note], .review-diagram[data-change-note]'),
    function(el){
      if(el.classList.contains('review-diagram')) return;
      if(el.hasAttribute('data-note-quiet')) return;
      var key = reviewNoteKey(el.getAttribute('data-change-note'));
      if(!key) return;
      if(shown[key] === undefined) shown[key] = reviewNoteSeenBefore(key);
      shown[key] = shown[key] + 1;
      if(shown[key] > REVIEW_CLASS_STOPS) el.setAttribute('data-note-quiet', '');
    });
  reviewJoinAdjacentMarks();
}
// ★ 트리거는 **DOM 이 바뀌는 것** 이다 — 스테퍼가 카드를 다시 그리는 자리가 여럿이라
//   호출을 손으로 심으면 한 군데를 빠뜨린다(AGENTS 「방지장치의 트리거는 내가 반드시 하는 일에」).
//   `childList` 만 본다 — 이 함수가 쓰는 것은 **속성**이라 자기 변경으로 다시 깨어나지 않는다.
var reviewNoteFoldPending = false;
function reviewScheduleNoteFold(){
  if(reviewNoteFoldPending) return;
  reviewNoteFoldPending = true;
  requestAnimationFrame(function(){
    reviewNoteFoldPending = false;
    reviewFoldDuplicateNotes();
  });
}
// ★★ **검수 커서는 새로고침을 넘어 산다** (신설 2026-08-13, 사용자: *"이거 새로고침하면 수정
//   보고 있던 위치는 그대로였음 하는데 **1/21 로 돌아가네.**"*). 검수는 여러 번 나눠 하므로
//   처음으로 돌아가면 본 것을 다시 지나가야 한다.
//   ★ **목록이 달라지면 커서를 버린다** — 기준선이 밀리거나 데이터가 바뀌면 *"11번째"* 가 다른
//     것을 가리켜 복원이 거짓말이 된다. 지문은 **건수 + 첫·끝 항목의 신원**이다: 앞뒤가 그대로고
//     수도 같으면 같은 목록으로 본다. 커밋 sha 를 쓰지 않는 이유는 **커서가 목록에 대한 것**이라,
//     목록이 안 바뀐 재빌드까지 커서를 버릴 이유가 없기 때문이다.
//   ★ **스크롤은 건드리지 않는다** — 이 뷰어에는 이미 페이지별 스크롤 복원이 있고(savedReaderPosition),
//     둘 다 움직이면 복원끼리 싸운다. 커서만 되살리면 스크롤 복원이 세운 그 자리에서 ▶ 가 이어진다.
function reviewPlanFingerprint(plan){
  function id(e){
    if(!e) return '';
    return e.page + ':' + (e.index !== undefined ? '#' + e.index : (e.note || '').slice(0, 24));
  }
  return plan.length + '|' + id(plan[0]) + '|' + id(plan[plan.length - 1]);
}
var reviewCursorSaved = '';
function saveReviewCursor(plan){
  if(!reviewNavLanded || !plan.length) return;
  var payload = JSON.stringify({i:reviewNavIndex, fp:reviewPlanFingerprint(plan)});
  if(payload === reviewCursorSaved) return;
  reviewCursorSaved = payload;
  reviewCursor = JSON.parse(payload);
  saveChapterLearning();
}
function restoreReviewCursor(){
  if(!reviewCursor || typeof reviewCursor.i !== 'number') return;
  var plan = reviewPlan();
  if(!plan.length) return;
  // 지문이 다르면 **버린다** — 그 번호는 이제 다른 것을 가리킨다.
  if(reviewPlanFingerprint(plan) !== reviewCursor.fp || reviewCursor.i < 0
     || reviewCursor.i >= plan.length){ reviewCursor = null; return; }
  reviewNavIndex = reviewCursor.i;
  reviewNavLanded = true;   // 이어서 ▶ 를 누르면 **다음** 것으로 간다(다시 착지하게 하지 않는다)
  syncReviewNavigation();
}
function startReviewNoteFold(){
  reviewFoldDuplicateNotes();
  if(window.MutationObserver){
    new MutationObserver(reviewScheduleNoteFold).observe(document.body, {childList:true, subtree:true});
  }
}
function syncReviewNavigation(){
  var nav = document.getElementById('reviewNav');
  var plan = reviewPlan();
  nav.hidden = !reviewEnabled || !plan.length;
  if(!plan.length){
    reviewNavIndex = -1;
    document.getElementById('reviewNavCount').textContent = '0 / 0';
    return;
  }
  if(reviewNavIndex < 0 || reviewNavIndex >= plan.length) reviewNavIndex = 0;
  // ★ 접은 건수를 **화면에** 박는다 — 접은 사실이 사라지면 '다 봤다'가 거짓이 된다.
  //   한 항목의 「이 부류 N건 중 k번째」는 폭을 먹으므로 title 로 내린다(요약 라벨과 같은 처리).
  var countEl = document.getElementById('reviewNavCount');
  var here = plan[reviewNavIndex] || {};
  countEl.textContent = (reviewNavIndex + 1) + ' / ' + plan.length
    + (plan.foldedAway ? ' · 같은 사유 ' + plan.foldedAway + ' 접힘' : '');
  countEl.title = (here.groupTotal > 1)
    ? '이 부류 ' + here.groupTotal + '건 중 ' + here.groupRank + '번째'
      + (here.groupTotal > REVIEW_CLASS_STOPS
         ? ' — 같은 사유는 앞 ' + REVIEW_CLASS_STOPS + '개만 표시합니다' : '')
    : '';
  saveReviewCursor(plan);
  // ★ 끝에서 순환한다 (2026-07-28 사용자 요청: "1/41 에서 41/41 로도 가게 하고 싶은데").
  // 예전에는 첫·마지막에서 비활성화했다 — 41개를 훑고 처음으로 돌아가려면 41번 눌러야 했다.
  //
  // ★★ **변경점이 1건이어도 끄지 않는다** (열린 날 2026-08-04, 사용자: *"수정 1/1은 화살표
  //   비활성화 되는구나 이러면 내가 확인을 못하는데"*).
  //   `plan.length < 2` 는 *더 갈 곳이 없다* 는 뜻으로 쓴 조건인데, 이 뷰어에서 카운터의
  //   `1 / N` 은 **아직 착지하지 않은 인덱스의 초기값**이다(`reviewNavLanded`, 2026-07-30).
  //   즉 **첫 누름은 이동이 아니라 착지**다. 그걸 끄면 하나뿐인 변경점에 **영영 못 간다** —
  //   숫자는 `1 / 1` 이라고 알려주면서 거기로 가는 길만 막혀 있는 상태였다.
  //   ★ 왜 이제야 드러났나: N ≥ 2 에서는 같은 구멍을 '첫 누름 = 착지'가 덮어 주고 있어서,
  //     **버튼을 끄는 조건만 그 규칙을 모른 채** 남아 있었다. 2026-07-30 처방이 이동 함수에는
  //     들어갔고 활성화 조건에는 안 들어간 것이다(한 결함의 처방이 반쪽만 퍼진 형태).
  //   → nav 가 보이는 동안 버튼은 늘 살아 있다. N == 1 이면 다시 눌러도 그 자리로 **재착지**한다
  //     (같은 곳으로 다시 스크롤하는 것은 '확인'이라는 목적 그대로라 해로울 것이 없다).
  document.getElementById('reviewPrev').disabled = false;
  document.getElementById('reviewNext').disabled = false;
  // ★ 양 끝에서 **더 넘어갈 장이 없으면** 끈다 (2026-10-02, 사용자 「1번일때 맨 왼쪽 화살표 비활성화하라니까 더
  //   넘어갈게 없으면」). 끝의 ◀▶ 는 순환이 아니라 앞·뒤 장으로 넘기는 자리라(moveReviewTarget) 갈 장이 없으면
  //   선형 경계와 같다. ▶ 는 착지한 뒤에만 끈다 — 1/1 착지 전에 끄면 하나뿐인 변경점에 못 간다(2026-08-04).
  reviewHopCheck(plan.length);
  // ★ 「처음으로」는 **이미 첫 변경점에 서 있으면** 흐려진다 (2026-08-13) — 갈 곳이 없다는 표시다.
  //   ★ 판정선이 `reviewNavIndex === 0` **하나가 아닌** 이유: 열자마자도 인덱스는 0 이지만
  //     그건 *초기값*이지 그 자리에 **선 것**이 아니다(아래 reviewNavLanded 주석이 정본).
  //     그 상태에서 흐리게 만들면 첫 변경점으로 가는 길이 막힌다 — 2026-08-04 에 ◀▶ 를 껐다가
  //     겪은 결함과 같은 모양이다. 그래서 **착지했고 그 자리가 0 일 때만** 끈다.
  //   ★ `disabled` 속성을 쓰지 않는 이유: 바로 위 두 줄이 말하듯 이 뷰어에서 그 속성을 대입하는
  //     자리는 **이동 버튼 둘뿐이고 둘 다 거짓** 이라는 것이 계약이다. 상태는 클래스로 말하고,
  //     **보이는 흐림은 :disabled 와 같은 한 규칙**이 그린다(.review-nav-btn:disabled 선택자에
  //     .is-home 을 붙여 뒀다).
  var atFirst = reviewNavLanded && reviewNavIndex === 0;
  var homeBtn = document.getElementById('reviewHome');
  homeBtn.classList.toggle('is-home', atFirst);
  homeBtn.setAttribute('aria-disabled', atFirst ? 'true' : 'false');
}
// ★ 현재 화면 기준으로 카운터를 맞춘다 (2026-07-28, 사용자 재요청 — 이전 요청이 미반영이었다).
//
// 카운터를 이동의 단일 기준으로 두는 것은 **그대로 유지한다** — 그게 페이지 경계 버그
// (숨은 컬렉션은 display:none이라 치수 0)의 해법이었다. 대신 **보이는 페이지 안에서는
// 스크롤을 따라 카운터를 옮겨** 둔다. 그러면 '다음'이 화면 기준 다음 변경점으로 간다.
// 숨은 페이지의 대상은 치수가 0이므로 후보에서 뺀다 — 예전 구현이 깨진 지점이 정확히 여기다.
// ★★ 이동 중 잠금은 **시간이 아니라 스크롤이 멎는 것**으로 푼다 (열린 날 2026-08-01).
//
// 사용자: *"오자마자 10/27이고 왼쪽이나 오른쪽 누르면 9/27로 이동하네. 예전 세션에서
// 고쳤던 부분이고 1, 2장은 잘되는데 3장은 왜 안되지."*
// 옛 잠금은 `Date.now() + 700` 짜리 시각 하나였다. smooth 스크롤에 걸리는 시간은
// **거리에 비례**하는데 700 은 고정이라, 먼 곳으로 이동하면 잠금이 **도착 전에** 풀린다.
// 그 순간 아래 syncReviewIndexToViewport 가 *지나가는 중인 화면*으로 인덱스를 다시 추론해
// 방금 누른 방향과 **반대로 되돌린다.** 장·항목마다 거리가 달라 결과가 갈렸다 —
// 그게 "1·2장은 되는데 3장은 안 된다"의 정체다(같은 코드, 다른 거리).
// → 스크롤 이벤트가 올 때마다 타이머를 다시 걸고, **멎은 뒤에야** 잠금을 푼다.
//   상수 180 은 '스크롤이 멈췄다'는 판정값이지 '스크롤에 걸리는 시간'이 아니다.
var reviewMoveInFlight = false, reviewSettleTimer = 0, reviewSyncPending = false;
function reviewArmScrollSettle(){
  clearTimeout(reviewSettleTimer);
  reviewSettleTimer = setTimeout(function(){ reviewMoveInFlight = false; }, 180);
}
// ★★ **문서 끝 한 화면은 화면으로 위치를 알 수 없다** (열린 날 2026-08-02, 사용자 지적:
//   *"88 89 90 88 변경됨 표시 먼가 버그 있다?"*).
//
//   되추론은 '어느 표식이 sticky 바에 가장 가까운가'로 위치를 정한다. 그런데 마지막 한 화면
//   안의 표식은 **브라우저가 바까지 끌어올릴 수 없다** — 스크롤이 문서 끝에서 멈추기 때문이다.
//   그래서 여러 항목이 **같은 스크롤 위치에 착지**하고, 되추론은 그중 늘 같은 하나를 집는다.
//   실측(ch01, 90개): 87·88·89·90 이 전부 6831 에 착지하고 되추론은 항상 87 →
//   ▶ 를 눌러도 88 → 89 → 90 → **88** 로 되돌아온다. 끝의 네 개는 영영 지나갈 수 없다.
//
//   ★ 고치는 자리는 되추론의 **자**가 아니라 **적용 조건**이다. 되추론 자체는 옳다
//     (마우스로 굴리거나 탭을 바꾸면 인덱스가 낡는다 — 그게 2026-08-02 에 넣은 이유다).
//     틀린 것은 *우리가 방금 데려다 놓은 자리*까지 되추론이 덮어쓴다는 점이다.
//     그래서 **착지한 자리를 기억**하고, 화면이 그 자리에 그대로 있으면 기억을 믿는다.
//     사용자가 스크롤을 움직이면 위치가 달라지므로 종전대로 되추론이 돈다.
var reviewLandedEl = null, reviewLandedScroll = -1;
function syncReviewIndexToViewport(){
  if(reviewMoveInFlight) return;   // 이동이 만든 스크롤 도중에는 화면으로 되추론하지 않는다
  var plan = reviewPlan();
  if(!plan.length) return;
  var best = -1;
  // 방금 데려다 놓은 자리에 화면이 그대로 있으면, 기하로 다시 추론하지 않는다.
  if(reviewLandedEl && Math.abs(window.scrollY - reviewLandedScroll) <= 2){
    var lr = reviewLandedEl.getBoundingClientRect();
    if(lr.height || lr.width){                     // 탭이 바뀌어 숨었으면 기억을 버린다
      var pracCardEl = document.getElementById('pracCard');
      for(var m = 0; m < plan.length; m++){
        if(plan[m].el === reviewLandedEl){ best = m; break; }
        // 빈칸 카드 항목은 좌표 대신 「지금 펼친 카드」로 맞춘다 — 착지한 표식이 그 카드 안에 있으면 그 항목이다.
        if(plan[m].page === 'practice' && plan[m].index === pracIndex
           && pracCardEl && pracCardEl.contains(reviewLandedEl)){ best = m; break; }
      }
    }
  }
  // 스테퍼 페이지에서는 **지금 펼친 카드가 곧 현재 위치**다 — 스크롤로 추론할 것이 없다.
  var stepperIndex = (currentPage === 'practice') ? pracIndex : null;
  if(best < 0 && stepperIndex !== null){
    for(var k = 0; k < plan.length; k++){
      if(plan[k].page === currentPage && plan[k].index === stepperIndex){ best = k; break; }
    }
  }
  if(best < 0){
    var anchor = reviewBarOffset(), bestDist = Infinity;
    for(var i = 0; i < plan.length; i++){
      var target = plan[i].el;
      // 문제 탭 머리의 빈칸 카드는 펼친 한 장만 좌표가 있다 — 그 카드 자리로 잰다.
      if(!target && plan[i].page === 'practice' && plan[i].index === pracIndex) target = document.getElementById('pracCard');
      if(!target) continue;                           // 스테퍼 항목은 좌표가 없다
      var r = target.getBoundingClientRect();
      if(!r.height && !r.width) continue;             // 숨은 페이지는 치수가 0이다
      var d = Math.abs(r.top - anchor);
      if(d < bestDist){ bestDist = d; best = i; }
    }
  }
  if(best >= 0 && best !== reviewNavIndex){
    reviewNavIndex = best;
    syncReviewNavigation();
  }
}
window.addEventListener('scroll', function(){
  if(!reviewEnabled) return;
  if(reviewMoveInFlight){ reviewArmScrollSettle(); return; }  // 버튼이 만든 스크롤과 싸우지 않는다
  if(reviewSyncPending) return;
  reviewSyncPending = true;
  requestAnimationFrame(function(){ reviewSyncPending = false; syncReviewIndexToViewport(); });
}, {passive:true});
// 착지·기준선을 sticky 탭바 아래로 맞춘다(딥링크·복습 링크와 같은 규칙).
function reviewBarOffset(){
  var bar = document.getElementById('tabbar'), tools = document.getElementById('stickyTools');
  var toolsH = (tools && getComputedStyle(tools).position === 'sticky') ? tools.getBoundingClientRect().height : 0;
  return stickyBarH(bar) + toolsH + 8;
}
// 탭 줄이 고정(sticky)일 때만 그 높이를 가린 몫으로 센다 — 2026-11-27 고정을 풀었다.
function stickyBarH(bar){
  return (bar && getComputedStyle(bar).position === 'sticky') ? bar.getBoundingClientRect().height : 0;
}
// 같은 장/딥링크의 scrollIntoView도 실제 줄바꿈된 탭바 높이를 사용한다.
var ANCHOR_LEAD_PX = 16;
function syncAnchorScrollOffset(){
  var bar = document.getElementById('tabbar');
  document.documentElement.style.setProperty('--tabbar-h', stickyBarH(bar) + 'px');
  // 점프한 제목이 sticky 묶음 바로 밑에 붙지 않게 여유를 더 둔다(2층 QA 2026-11-23: 목차 점프 · 「다시 보기」 뒤 제목 위 여유 0~9px).
  //   16px 은 본문 줄 간격 한 줄 남짓 — 고른 값. 검수 착지(reviewBarOffset 직접 사용)는 그대로 둔다.
  document.documentElement.style.setProperty('--anchor-scroll-offset', (reviewBarOffset() + ANCHOR_LEAD_PX) + 'px');
}
syncAnchorScrollOffset();
var anchorScrollOffsetBar = document.getElementById('tabbar');
var anchorScrollOffsetObserver = window.ResizeObserver ? new ResizeObserver(syncAnchorScrollOffset) : null;
if(anchorScrollOffsetObserver && anchorScrollOffsetBar) anchorScrollOffsetObserver.observe(anchorScrollOffsetBar);
if(anchorScrollOffsetObserver && document.getElementById('stickyTools')) anchorScrollOffsetObserver.observe(document.getElementById('stickyTools'));
window.addEventListener('resize', syncAnchorScrollOffset, {passive:true});
if(document.fonts && document.fonts.ready) document.fonts.ready.then(syncAnchorScrollOffset);
// 부드러운 스크롤은 움직임 줄이기 설정이면 즉시 이동으로 바꾼다(조사 lr_korean_access 상위 8) — 'smooth' 를 직접 쓰지 말고 이것을 부른다.
function scrollMotion(){ return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'; }
function scrollElementBelowBar(el, behavior){
  var y = window.scrollY + el.getBoundingClientRect().top - reviewBarOffset();
  window.scrollTo({top: Math.max(0, y), behavior: behavior || 'auto'});
}
// 착지는 **변경점이 아니라 그것이 든 카드**를 기준으로 잡는다 (열린 날 2026-08-07).
// 사용자: *"연습문제 스크롤 위치 좀더 올려. 사진처럼 Q7까지 다 나오게"* ·
// *"유도 쪽도 마찬가지. 에너지 수지 이렇게 보일 정도의 스크롤 위치라면 거기까진 올려.
//  수정에 대해서만 보여주면 뭔 내용인지 바로 안와닿아서 내가 올려야해"*
// ★ 변경점만 화면에 올리면 **무엇이 바뀌었는지는 보이는데 무엇에 대한 것인지가 안 보인다.**
//   검수는 대조하는 일이라 문항 지문·유도 이름이 함께 있어야 판정할 수 있다. 그래서 기준을
//   '표식이 보이게' 에서 **'표식이 든 카드가 머리부터 보이게'** 로 올린다.
// ★★ 다만 카드가 화면보다 크면 카드 머리에 서는 순간 **표식이 화면 밖으로 밀린다** —
//   그건 지금보다 나쁘다. 그래서 *둘 다 들어갈 때만* 카드로 올리고, 안 들어가면 표식에 선다.
var REVIEW_CARD_SELECTOR = '.fcard, .qcard, .pcard, .theory-item';
var REVIEW_CARD_LEAD_MAX = 1 / 3;   // 카드 머리 → 표식 거리 상한(화면 높이 비) — 고른 값: 표식이 화면 위 1/3 안에 든다
function reviewLandingAnchor(el){
  var card = el.closest ? el.closest(REVIEW_CARD_SELECTOR) : null;
  if(!card || card === el) return el;
  var room = window.innerHeight - reviewBarOffset();
  var span = el.getBoundingClientRect().bottom - card.getBoundingClientRect().top;
  // ★ 바뀐 것이 화면 위쪽에 오게 — 카드 머리에서 표식까지가 화면의 1/3 을 넘으면 표식에 선다(2026-10-02 사용자
  //   「변경된 게 맨 위로 올라오게 · 응용고체 3번이 왜 맨 아래로」 — 긴 이론 절은 카드 머리에 서면 그림이 화면 바닥에 깔렸다).
  var lead = el.getBoundingClientRect().top - card.getBoundingClientRect().top;
  return (span <= room && lead <= room * REVIEW_CARD_LEAD_MAX) ? card : el;
}
function scrollReviewTargetIntoView(el){
  reviewMoveInFlight = true;
  // ★ **브라우저가 실제로 멈출 자리**를 기억한다 — 요청한 y 가 아니라 문서 끝으로 잘린 값이다.
  //   문서 마지막 한 화면의 표식은 바까지 못 올라오므로 여럿이 같은 자리에 선다. 그 자리에서
  //   기하로 되추론하면 늘 같은 하나가 잡혀 카운터가 되돌아간다(위 주석의 88·89·90·88).
  var anchor = reviewLandingAnchor(el);
  var wanted = window.scrollY + anchor.getBoundingClientRect().top - reviewBarOffset();
  var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  reviewLandedEl = el;                 // 착지 판정은 표식으로 — 카드로 바꾸면 카운터가 갈린다
  reviewLandedScroll = Math.min(Math.max(0, wanted), max);
  // 즉시 이동한다 — 부드러운 스크롤은 도중에 끊기면(창이 가려짐·다음 클릭) 화면이 제자리에 남고, 되추론이 커서를
  // 앞 항목으로 되돌려 ▶ 를 여러 번 눌러야 했다(사용자 2026-10-01 「2번 → 3번 화면이 안 움직이고 3번에서 여러 번」 재발).
  scrollElementBelowBar(anchor, 'auto');
  reviewArmScrollSettle();          // 스크롤이 한 번도 안 일어나도(제자리) 잠금이 풀리도록
}
// 카운터의 현재 인덱스를 단일 기준으로 쓴다. 예전 구현은 현재 페이지에서 보이는 요소의
// getBoundingClientRect()로 다음 대상을 다시 추론했다. 다음 컬렉션은 display:none이라 치수가 0이므로
// 이론→유도 같은 페이지 경계에서 이동이 현재 화면 상태에 의존했다(2026-07-25 재현: 13/29).
// ★ '아직 어디에도 착지하지 않았다' 를 기억한다 (열린 날 2026-07-30, 사용자 지적:
//   *"처음 2장 딱 가면 1/21을 확인을 못해. 2/21 간 후 1/21로 가야 해"*).
//   카운터는 열자마자 `1 / N` 을 보여주는데 그건 **인덱스의 초기값**일 뿐 실제로 그 변경점으로
//   간 것이 아니다. 그 상태에서 ▶ 를 누르면 `0 → 1` 이 되어 **1번이 통째로 건너뛰어진다.**
//   첫 이동은 이동이 아니라 **착지**로 다룬다.
var reviewNavLanded = false;
// 앞·뒤 장의 주소. 없으면 null(첫 장의 ◀ · 마지막 장의 ▶)이라 호출부가 순환으로 되돌아간다.
function reviewAdjacentChapter(step){
  if(!Array.isArray(SUBJECT_NAV)) return null;
  var i = SUBJECT_NAV.findIndex(function(ch){ return ch.number === Number(CH.chapterNumber); });
  if(i < 0) return null;
  var nb = SUBJECT_NAV[i + (step > 0 ? 1 : -1)];
  return nb && nb.href ? nb.href : null;
}
// ★ 볼 것이 없는 장은 **아예 들르지 않는다** (신설 2026-09-05, 사용자: *"7장에서 변경점
//   표시로 1보다 더 뒤로 가려고 하면 더 뒤가 없으면 안 가져야 하는데 ch.00으로 이동하네"*).
//   옛 동작은 인접 장으로 먼저 **넘어간 뒤** 그 장이 스스로 "비었다"고 판정해 한 칸 더
//   넘기거나 멈췄다(위 `?review=first|last` 진입 분기) — 그 사이에 화면이 실제로 바뀌어
//   "더 볼 게 없다"와 "다른 장으로 갔다"가 구별되지 않았다. 여기서는 옮기기 **전에**
//   `fetch` 로 그 장의 빌드 산출물(`var CH = …`)을 미리 읽어 `_changed`·`_reviewChanged`
//   표식이 하나라도 있는지 보고, 있는 장을 찾을 때까지(또는 더 없을 때까지) 화면을 안 옮긴다.
function chapterDataHasChange(node){
  if(!node || typeof node !== 'object') return false;
  if(node._reviewChanged) return true;
  if(node._changed && (!Array.isArray(node._changed) || node._changed.length)) return true;
  if(Array.isArray(node)){
    for(var i = 0; i < node.length; i++){ if(chapterDataHasChange(node[i])) return true; }
    return false;
  }
  for(var k in node){
    if(Object.prototype.hasOwnProperty.call(node, k) && chapterDataHasChange(node[k])) return true;
  }
  return false;
}
// ★ file:// 에서는 다른 장 html 을 fetch 할 수 없다(브라우저가 origin null 로 막고 콘솔에 CORS 오류를 장마다 여섯 줄씩 찍는다 —
//   2026-11-22 1층 브라우저 스캔, 동역학 ch16 12줄). 막힌 fetch 의 결과는 어차피 「없다」(아래 catch)였으므로 부르지 않고 같은 값을 준다.
//   file:// 로 연 곳(zip 받은 사람)에서 빠지는 것은 하나뿐이다: 변경점 표식이 있는 앞 · 뒤 장으로 건너뛰는 ◀ ▶ (표식 자체가 없는 배포본은 영향 없다).
function fetchHrefHasChange(href){
  if(location.protocol === 'file:') return Promise.resolve(false);
  return fetch(href).then(function(res){ return res.text(); }).then(function(html){
    var line = html.split('\n').find(function(ln){ return ln.indexOf('var CH = ') === 0; });
    if(!line) return false;
    var body = line.slice('var CH = '.length).replace(/;\s*$/, '');
    var data;
    try{ data = JSON.parse(body); } catch(e){ return false; }
    return chapterDataHasChange(data);
  }).catch(function(){ return false; });        // 못 읽었으면 «없다» 쪽으로 — 조용히 넘어간다
}
function subjectNavIndexByHref(href){
  return Array.isArray(SUBJECT_NAV) ? SUBJECT_NAV.findIndex(function(ch){ return ch.href === href; }) : -1;
}
var reviewHopCache = {};
function reviewHopAvailable(step, done){
  if(reviewHopCache[step] !== undefined){ done(reviewHopCache[step]); return; }
  findReviewableChapter(step).then(function(hop){ reviewHopCache[step] = !!hop; done(!!hop); });
}
function reviewHopCheck(n){
  if(reviewNavIndex === 0) reviewHopAvailable(-1, function(ok){
    if(reviewNavIndex === 0) document.getElementById('reviewPrev').disabled = !ok;
  });
  if(reviewNavLanded && reviewNavIndex === n - 1) reviewHopAvailable(1, function(ok){
    if(reviewNavLanded && reviewNavIndex === n - 1) document.getElementById('reviewNext').disabled = !ok;
  });
}
function findReviewableChapter(step){
  function tryHref(href){
    if(!href) return Promise.resolve(null);
    return fetchHrefHasChange(href).then(function(has){
      if(has) return href;
      var i = subjectNavIndexByHref(href);
      var nb = i < 0 ? null : SUBJECT_NAV[i + (step > 0 ? 1 : -1)];
      return tryHref(nb && nb.href ? nb.href : null);
    });
  }
  return tryHref(reviewAdjacentChapter(step));
}
// ★ 검수 알림 — 카운터 자리에 잠깐 띄운다. 새 UI 를 만들지 않는 이유는 **눈이 이미 거기**
//   있기 때문이다(방금 ▶ 를 누른 자리다). 3초 뒤 원래 숫자로 돌아간다.
var reviewAnnounceTimer = null;
function reviewAnnounce(text){
  var el = document.getElementById('reviewNavCount');
  if(!el) return;
  el.textContent = text;
  el.setAttribute('role', 'status');
  if(reviewAnnounceTimer) clearTimeout(reviewAnnounceTimer);
  reviewAnnounceTimer = setTimeout(function(){ syncReviewNavigation(); }, 3000);
}
function moveReviewTarget(step){
  var plan = reviewPlan();
  if(!plan.length) return;
  // ★★ 누르는 **그 순간** 화면을 다시 읽는다 (열린 날 2026-08-02, 사용자 재지적:
  //   *"헤더 변경하고 마우스로 막 움직이고 난 뒤 변경점 화살표 누르면 13/33 에서 그냥
  //     12나 14로 가네 흠 저번에 수정했던 것 같은데"*).
  //   재앵커는 있었는데 **`scroll` 이벤트에만** 걸려 있었다. 탭 전환·스테퍼 이동처럼
  //   스크롤 없이 위치가 바뀌면 인덱스가 낡은 채 남고, 버튼은 그 낡은 값에 ±1 을 한다.
  //   → 동기화를 **이벤트가 아니라 사용 시점**에 건다. 이벤트는 놓칠 수 있어도
  //     버튼을 누르는 순간은 놓칠 수 없다(같은 부류의 처방을 반복하지 않으려면 이쪽이다).
  syncReviewIndexToViewport();
  if(reviewNavIndex < 0 || reviewNavIndex >= plan.length) reviewNavIndex = 0;
  var n = plan.length;
  var first = !reviewNavLanded;
  reviewNavLanded = true;
  // ★★ 마지막에서 한 번 더 누르면 **다음 장의 첫 변경점**으로 간다 (신설 2026-08-06).
  //
  //   사용자: *"2장에서 변경점 표시로 8/8같이 끝까지 다 확인했잖아. 그 상태에서 다음 화살표
  //   누르면 처음 위치가 아니라 다음 장의 처음으로 이동되게 하면 좋을 것 같은데"*
  //
  //   ★ 왜 옳은가: 순환(`% n`)은 *한 장 안을 훑는* 장치다. **다 본 뒤에** 같은 장의 1번으로
  //     되돌아가는 것은 검수자에게 '이미 본 것'이고, 정작 하려던 일(다음 장 검수)은
  //     좌측 목차로 나가서 다시 켜야 한다. 검수는 장이 아니라 **과목 단위로 이어지는 일**이다.
  //   ★ 순환을 없애지는 않는다 — `SUBJECT_NAV` 에 다음 장이 없는 마지막 장에서는 그대로 돈다.
  //     ◀ 도 같은 규칙으로 **이전 장의 마지막 변경점**으로 넘어간다(대칭이 아니면 되돌아올 길이 없다).
  //   ★ 넘어간 장에서 어디에 서는지는 쿼리가 정한다(`?review=first|last`) — 아래 진입 분기가
  //     검수 모드를 켜고 그 자리에 착지시킨다. 저장된 읽기 위치는 무시한다(`start=lo` 와 같은 이유).
  if(!first && ((step > 0 && reviewNavIndex === n - 1) || (step < 0 && reviewNavIndex === 0))){
    // ★ 옮기기 전에 fetch 로 미리 살핀다 — 위 `findReviewableChapter` 주석이 정본이다.
    findReviewableChapter(step).then(function(hop){
      if(hop){ window.location.href = hop + '?review=' + (step > 0 ? 'first' : 'last'); return; }
      reviewAnnounce(step > 0 ? '더 볼 변경점이 없습니다 — 마지막 장입니다.'
                              : '앞쪽에 더 볼 변경점이 없습니다 — 첫 장입니다.');
    });
    return;
  }
  var chosen = first ? reviewNavIndex                    // 첫 누름 = 지금 번호에 착지
                     : ((reviewNavIndex + step) % n + n) % n;   // 그 뒤부터 순환
  reviewNavIndex = chosen;
  // ★★ 표시 갱신은 **여기 한 곳에서, 스크롤보다 먼저** 한다 (열린 날 2026-08-01).
  //   예전에는 requestAnimationFrame 안에서 `scrollReviewTargetIntoView` **뒤에** 불렀다.
  //   그러면 ⑴ 프레임이 오지 않는 상태(백그라운드 탭 — 실측 `document.hidden === true` 면
  //   rAF 는 한 번도 안 돈다)나 ⑵ 앞줄이 던지는 경우에 **위치는 움직였는데 숫자만 옛것**이 된다.
  //   경로가 갈릴 수 없게 이동 함수 자신이 즉시 갱신한다(인박스 R-7 제안 ⑵).
  syncReviewNavigation();
  // 앞 변경점 때문에 검수 이동이 연 접힘(data-review-opened)은 다음으로 넘어가면 다시 접는다 — 새 대상을 품은 것만 둔다.
  //   사용자 2026-11-24 「변경점 이동할 때 정답 풀이 펼치기 수정되면 펼쳐서 보여지는건 오케인데 다음 변경점 이동하면 다시 접어줬음」.
  //   사용자가 손으로 연 접힘은 표시가 없어 안 건드린다. 스크롤보다 먼저 접어야 착지 y 가 안 어긋난다.
  var prevOpened = Array.prototype.slice.call(document.querySelectorAll('details[data-review-opened]'));
  // 소유 페이지를 열고, 스테퍼 항목이면 그 카드까지 펼친 뒤 스크롤한다.
  var target = reviewShowPlanEntry(plan[chosen]);
  prevOpened.forEach(function(d){
    if(target && (d.contains(target) || target.contains(d))) return;
    d.removeAttribute('data-review-opened');
    d.open = false;
  });
  if(target) scrollReviewTargetIntoView(target);
}
// ★ 「처음으로」 — 변경점 이동을 **첫 변경점으로 되돌린다** (열린 날 2026-08-13, 사용자:
//   *"이거 변경점 표시 위치 초기화 아이콘도 하나 넣어줘. 우측으로 가기 옆에 초기화마냥
//   동글이 하나 만들면 될 것 같은데."*)
//
//   ★★ **판정이 한 번 뒤집혔다 — 되돌리려는 사람은 이걸 먼저 읽을 것.**
//     처음 구현은 *커서만 되돌리고 화면은 안 움직인다*(카운터 `0 / N`)였다. 근거는
//     *"스크롤까지 옮기면 ▶ 와 겹친다"* 였는데 **사용자 판정이 그 반대였다:**
//     *"초기화 버튼은 숫자만 초기화 되는 게 아니라 **1/45 로 하고 1의 위치로 화면도 옮기게**
//     해줘."* → 이 버튼은 음악 재생기의 ⏮ 자리다. ▶ 는 *다음*으로, 이건 *맨 처음*으로 간다 —
//     가는 곳이 다르므로 겹치지 않는다. 그래서 카운터도 `1 / N` 이다.
//   ★ **이동 경로를 새로 짜지 않는다.** ▶ 가 쓰는 `reviewShowPlanEntry` + `scrollReviewTargetIntoView`
//     를 그대로 탄다 — 착지 보정(sticky 탭바 높이·카드 머리 기준·문서 끝 잘림 기억)이 거기 다
//     들어 있어서, 여기서 window.scrollTo 를 직접 부르면 그 보정이 **두 벌로 갈라진다.**
function resetReviewNav(){
  var plan = reviewPlan();
  if(!plan.length) return;                    // 변경점 0건이면 묶음이 통째로 숨어 눌릴 일이 없다
  if(reviewNavLanded && reviewNavIndex === 0) return;   // 이미 첫 변경점에 서 있다(흐리게 보인다)
  reviewNavIndex = 0;
  reviewNavLanded = true;                     // 이 버튼을 누른 것 자체가 착지다
  syncReviewNavigation();                     // 숫자를 스크롤보다 **먼저** 갱신한다(2026-08-01 규칙)
  var target = reviewShowPlanEntry(plan[0]);  // 소유 페이지를 열고 스테퍼 카드까지 펼친 뒤
  if(target) scrollReviewTargetIntoView(target);
}
document.getElementById('reviewHome').addEventListener('click', resetReviewNav);
document.getElementById('reviewPrev').addEventListener('click', function(){ moveReviewTarget(-1); });
document.getElementById('reviewNext').addEventListener('click', function(){ moveReviewTarget(1); });
document.getElementById('reviewNav').addEventListener('keydown', function(e){
  if(e.key === 'ArrowLeft') moveReviewTarget(-1);
  if(e.key === 'ArrowRight') moveReviewTarget(1);
});
document.getElementById('reviewToggle').addEventListener('click', function(){
  reviewEnabled = !reviewEnabled;
  updateViewerSettings({reviewHighlights:reviewEnabled});
  syncReviewTools();
});
document.getElementById('reviewDrill').addEventListener('click', function(){
  reviewHideDrill = !reviewHideDrill;
  updateViewerSettings({reviewHideDrill:reviewHideDrill});
  reviewNavIndex = -1;          // 목록이 바뀐다 — 옛 인덱스는 다른 항목을 가리킨다
  reviewNavLanded = false;
  syncReviewTools();
});

//@section b
// 「빈칸 1 값」 — 앞 칸 답을 미리 안 보이려는 자리라 이름표를 남기되, 식 속 낱말로 안 읽히게 「값」을 붙인다(2층 QA 2026-11-23).
function mirrorLabel(id){ return '빈칸 ' + String(id).replace('BLANK_', '') + ' 값'; }
// 이어 쓰는 자리에는 답의 앞 수만 넣는다(「8.06 kJ/kg」 → 8.06) — 단위는 그 줄 식이 이미 정한다. 수가 없으면 답 전체.
// 답이 「식 = 값 = 바꾼 값」 꼴이면 첫 「=」 뒤의 값(계산한 그 단위)을 쓴다 — 맨 앞 수를 집으면 식의 첫 인수가 들어간다
//   (2026-10-08 유체 ch02 pr02 「1.52 × 0.45/… = 2280 Pa = 2.28 kPa」 에서 τ 자리에 1.52 가 찍혔다, 사용자 「타우 2.28 아니야?」).
// ★ 「식 = 대입 = 값」 답에서 첫 「=」 뒤의 **첫 수**를 집으면 대입의 첫 인수가 들어간다 — 그래서 값만 있는
//   첫 조각(수 + 단위)을 찾고, 없으면 마지막 조각을 통째로 쓴다(벡터·기호 답). SYS-20261102-BLANK-CHAIN-ECHO.
//   파이썬 `checks_content.blank_lone_value`·`blank_mirror_value` 와 같은 규칙이다 — 함께 고친다.
var LONE_VALUE = /^([-−]?\d[\d.,]*(?:\\times10\^\{?[-−]?\d+\}?)?)[A-Za-z°%/·ΩμΩ]*\.?$/;
function loneValue(seg){
  var t = String(seg).replace(/\\(?:text|mathrm)\{[^{}]*\}(?:\^\{[^{}]*\}|\^[-−]?\d)?/g, '');
  t = t.replace(/\\(?:Omega|mu)(?![A-Za-z])/g, 'Ω').replace(/\^\{\\circ\}|\\%|\\[,;:! ]|~|\s/g, '');
  t = t.replace(/([A-Za-z°ΩμΩ])\^\{?[-−]?\d+\}?/g, '$1');
  var m = t.match(LONE_VALUE);
  return m ? m[1] : null;
}
function mirrorRaw(answer){
  var segs = String(answer || '').split('=');
  var tail = segs.length > 1 ? segs.slice(1) : segs;
  for(var i = 0; i < tail.length; i++){ var v = loneValue(tail[i]); if(v !== null) return v; }
  return segs[segs.length - 1].trim();
}
function mirrorValue(answer){ return renderMath(mirrorRaw(answer)); }
// 빈칸을 채울 때 그 줄에서 빈칸 앞에 이미 보이는 조각으로 시작하는 답은 그 조각을 걷고 보인다 —
//   「a_x = 0 + 6.40×8.00 = ___」 칸 답 「0 + 6.40×8.00 = 51.2」 가 같은 식을 두 번 찍었다. 「정답」 펼침은 답 전체 그대로.
function normSeg(s){ return String(s).replace(/\\left|\\right|\\[,;:! ]|[\s{}]/g, ''); }
function inlineAnswer(template, id, blankById){
  var ans = String((blankById[id] || {}).answer || '');
  var marker = '___' + id + '___';
  var line = String(template || '').split('\n').filter(function(l){ return l.indexOf(marker) >= 0; })[0];
  if(!line) return ans;
  var before = line.slice(0, line.indexOf(marker)).replace(/___@([A-Z0-9_]+)___/g, function(m, r){
    return blankById[r] ? mirrorRaw(blankById[r].answer) : m;
  });
  var shown = {};
  before.split('=').forEach(function(s){ var k = normSeg(s); if(k) shown[k] = 1; });
  var segs = ans.split('=');
  while(segs.length > 1 && shown[normSeg(segs[0])]) segs.shift();
  return segs.join('=').trim();
}
function syncMirrors(scope, id, blank, open){
  if(!scope) return;
  scope.querySelectorAll('.blankmirror[data-mirror-id="' + id + '"]').forEach(function(el){
    el.classList.toggle('filled', open);
    el.innerHTML = open ? mirrorValue(blank.answer) : mirrorLabel(id);
  });
}
function openBlank(btn, id){
  var sel = typeof window !== 'undefined' && window.getSelection ? window.getSelection() : null;
  if(sel && !sel.isCollapsed && String(sel).trim() && (typeof sel.containsNode !== 'function' || sel.containsNode(btn, true))) return;
  // ★ 예제(이론 절 흐름의 .ex-host, data-ans="<id>")와 연습(#pracCard, id="ans-<id>")은 같은
  //   blankIds 를 쓸 수 있고 예제 카드끼리도 같은 빈칸 이름(BLANK_1)을 쓴다 — 전역 getElementById
  //   로 찾으면 먼저 나오는 쪽이 걸려 남의 답을 연다(2026-09-13 실사고). 그래서 클릭된 버튼이 속한 카드 안에서만 찾는다.
  var scope = btn.closest('#pracCard, .ex-host') || document;
  var el = scope.querySelector('[id="ans-' + id + '"], .ex-ans[data-ans="' + id + '"]');
  if(!el) return;
  el.open = !el.open;
  // ★ 빈칸을 열면 그 앞 빈칸(과정)도 함께 연다 — 뒤 빈칸은 앞 빈칸 값을 받아 이어지는 결과라, 결과만 열고 과정이
  //   닫혀 있으면 어디서 온 값인지 다시 하나씩 눌러야 한다(2026-10-17 사용자 유체 「결과에 대해 누르면 과정에 대한
  //   답도 한번에 열리게」). 닫을 때는 그 빈칸만 닫는다.
  if(el.open && scope !== document){
    var all = Array.prototype.slice.call(scope.querySelectorAll('.blankbtn[data-blank-id]'));
    var at = all.indexOf(btn);
    all.slice(0, at < 0 ? 0 : at).forEach(function(b){
      var bid = b.getAttribute('data-blank-id');
      var prev = scope.querySelector('[id="ans-' + bid + '"], .ex-ans[data-ans="' + bid + '"]');
      if(prev && !prev.open) prev.open = true;
    });
  }
  // 스크롤 이동 없음: 정답은 빈칸 자리에 인라인으로 채워지므로 화면을 옮길 이유가 없다.
  // (아래 '빈칸N' 항목을 직접 여는 경로와 동작을 일치시킨다)
}
document.addEventListener('keydown', function(e){
  if(e.key !== 'Enter' && e.key !== ' ') return;
  var btn = e.target && e.target.closest && e.target.closest('.blankbtn[data-blank-id]');
  if(!btn) return;
  e.preventDefault();
  openBlank(btn, btn.getAttribute('data-blank-id'));
});

// ★★ `illustrative` 에는 딱지를 **붙이지 않는다** (2026-08-02, 사용자 지적으로 개편).
//
//   실측: 전 챕터 삽화 136개 중 **117개(86%)가 `illustrative`** 다. 그래서 `핵심을 그림으로`
//   가 거의 모든 삽화 위에 똑같이 붙었고, ch03 이론 탭 **한 화면에만 9번** 나왔다.
//   **86% 가 같은 말이면 그건 분류가 아니라 잡음이다** — 정보가 없는 글자가 자리를 먹고
//   (예전엔 주황 굵은 글씨라) 정작 봐야 할 그림보다 먼저 시선을 가져갔다.
//
//   반대로 나머지 3종(19건, 14%)은 **독자가 읽는 방식을 실제로 바꾼다** — '차이 비교' 는
//   좌우를 나란히 보라는 뜻이다. 그래서 통째로 없애지 않고 **기본값만 지운다.**
//   데이터의 `kind` 는 그대로 둔다(표시만 바꾼다) — 감사·검사가 그 값을 쓰고, 되돌리기도 쉽다.
var kindLabel = {
  comparative:'차이 비교',
  derivational:'식이 나오는 과정',
  sequential:'시간에 따른 변화'
};
// ★ 삽화가 문제를 대신 풀어 주는 것을 막는다 (2026-07-30, 사용자 채택).
//   *"삽화에 정보 다 들어가니까 문제 안읽고 삽화만으로 풀리면 문제를 안읽는다"* /
//   *"도형이 한 눈에 보이길 원하고 텍스트가 바로 보이지 않길 원하는거니"*
//   **도형은 그대로 두고 조건 텍스트만** 가렸다가 버튼 한 번에 드러낸다.
//
//   ★ 단계별 노출(B안)은 **폐기**했다. 두 안을 만들어 비교한 결과 사용자가 A안을 골랐다:
//   *"여러번 누르는게 좀 번거로울 순 있겠다 그래도 A안이 나을 듯."*
//   덧붙여 내가 B안을 **잘못 만들었다** — 사용자가 말한 단계는 *조건 → 그 조건으로 중간 계산*
//   이었는데 나는 *조건을 하나씩*으로 구현했다. 되살릴 일이 있으면 그 정의부터 다시 잡을 것.
function revealBar(d){
  if(!d.revealMode) return '';
  return '<div class="fig-reveal-bar">' +
    '<span>문제를 먼저 읽고 누르세요</span>' +
    '<button class="fig-reveal-btn" data-reveal-all="' + esc(d.id) + '">조건 수치 보기</button></div>';
}

// ★★ 삽화 사유는 **주인(절·카드)의 것을 물려받는다** (열린 날 2026-08-13, 사용자:
//   *"텍스트는 갖다대면 이력 나오는데 삽화는 안 나오네 왜지?"*).
//   ★ **사유는 절 단위로 한 줄만 적는다는 판정(2026-08-13) 때문에 삽화는 자기 사유를 갖지 않는
//     것이 정상이다** — 그래서 삽화 dict 의 changeNote 만 보던 옛 경로는 언제나 빈손이었다.
//     배지는 붙는데 툴팁만 안 뜨던 것이 이것이다(데이터를 채워서 닫을 수 있는 결함이 아니다).
//   ★ 이건 어제 닫은 「마크와 사유는 한 함수」(reviewClass)의 **남은 반쪽**이다 — 본문 쪽은
//     합쳤는데 삽화 쪽만 옛 경로에 남아 있었다. 같은 부류로 네 번 지적받았다.
function diagramNote(d, owner){
  return reviewNoteText(d) ? reviewNote(d) : reviewNote(owner);
}
// ★ `owner` 는 **필수 인자**다. 선택으로 두면 빠뜨린 호출부가 *그 자리만 조용히 빈손*으로 남고,
//   그게 바로 이 결함의 정체다. 호출부가 전부 주인을 넘기는지는 소스 계약으로 잠근다
//   (test_diagram_note_falls_back_to_its_owner ⑶) — 여기서는 콘솔로도 알린다.
// ★ 영문 지문 낱말 풀이 — 문항의 `glossary: [{term, ko}]` 를 지문에서 그 낱말이 **처음** 나오는 자리 뒤에
//   「term (ko)」로 붙여 보인다(2026-09-14 사용자 *"연습이랑 문제에서 영단어 모를만한 건 괄호로 한글 좀 …
//   slab, hydraulic manifold block 이런 거 전혀 모르겠는데"*). 데이터의 지문은 영문 그대로 둔다 — 지문 언어
//   검사(C15)·램프(C54)가 원문을 재기 때문이다. 낱말이 지문에 실제로 있는지는 빌드 C59 가 막는다.
// 교재풀이 카드의 answer · given · find 는 배열(소문항 · 사실 하나씩)일 수 있다 — String(배열) 은 쉼표로 이어 붙여
//   「(a) ….,(b) …」 한 줄이 됐다(2026-11-27 사용자 기공 19장 「(a) (b) 이렇게 하라니까 좀」). 항목마다 문단으로 나눈다.
function psText(v){ return Array.isArray(v) ? v.map(function(x){ return String(x == null ? '' : x).trim(); }).filter(Boolean).join('\n\n') : String(v == null ? '' : v); }
function glossedPrompt(item){
  var text = String((item && item.prompt) || '');
  ((item && item.glossary) || []).forEach(function(g){
    if(!g || !g.term || !g.ko) return;
    var word = String(g.term).replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
    var re = new RegExp('(^|[^A-Za-z])(' + word + ')(?![A-Za-z])', 'i');
    // 2026-09-25 사용자 「allowances(여유) 붙이면 안 돼?」 — 낱말과 괄호 사이 공백을 뺀다(SYS-20260925-GLOSSARY-SPACE).
    text = text.replace(re, function(m, pre, hit){ return pre + hit + '(' + g.ko + ')'; });
  });
  return text;
}
// ★ 연습·문제 지문의 소문항 (a)(b)(c) 를 줄마다 나눠 보인다 — 데이터는 한 문단 그대로(지문 언어·램프 검사가 원문을 잰다).
//   2026-10-07 사용자 「연습용이니 html 내에서 (a) … (b) … (c) … 이렇게 나눠줬음 … 답 찾아야 할 것들은」
//   (SYS-20261007-PROMPT-SUBQ-LINES). 모의고사(시험지 꼴)는 부르지 않는다. 표지가 둘 이상일 때만 나눈다.
var PROMPT_SUBQ = /\s+\(([a-h])\)\s/g;
var PROMPT_GANA = /\s+\(([가-하])\)\s/g;
function subqLines(text){
  text = String(text || '');
  var math = [], token = '\uE000';
  while(text.indexOf(token) >= 0) token += '\uE000';
  text = text.replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, function(m){ math.push(m); return token; });
  var n = (text.match(PROMPT_SUBQ) || []).length;
  // 한 줄 바꿈 — 문단(\n\n)으로 가르면 소문항마다 문단 여백이 붙어 빈 줄 하나씩 넣은 것처럼 벌어졌다(2026-10-17 유체 ch03).
  //   저자가 지문에 \n\n 을 적은 자리만 문단이 된다.
  var out = n >= 2 ? text.replace(PROMPT_SUBQ, function(m, k){ return '\n(' + k + ') '; }) : text;
  var ng = (out.match(PROMPT_GANA) || []).length;
  if(ng >= 2) out = out.replace(PROMPT_GANA, function(m, k){ return '\n(' + k + ') '; });
  // 통합 나열 세로 병기(SYS-20261211-INLINE-ENUM-WALL-NO-LINT): ①~⑩ · ⓵~⓾ · ❶~❿ · ⑴~⑽ · (1)(2)... · 1) 2)... · (i)(ii)... 2개 이상 한 줄 병기 시 줄바꿈
  // 문장 속 참조("solve ⓷.", "③은 …")는 제외하기 위해 구두점·조사 앞은 분할하지 않는다. (정규식은 웹폰트 결손 방지를 위해 유니코드 이스케이프 사용)
  var rxCirc = /(?:^|\s)([\u2460-\u2469\u24F5-\u24FE\u2776-\u277F])(?!\s*[.,;:?!)]|\s*(?:은|는|이|가|을|를|의|와|과|에서|으로|로))\s*/g;
  if((out.match(rxCirc) || []).length >= 2) out = out.replace(/(^|[^\n])[ \t]+([\u2460-\u2469\u24F5-\u24FE\u2776-\u277F])(?!\s*[.,;:?!)]|\s*(?:은|는|이|가|을|를|의|와|과|에서|으로|로))\s*/g, '$1\n$2 ');
  var rxParenCirc = /(?:^|\s)([\u2474-\u247D])\s*/g;
  if((out.match(rxParenCirc) || []).length >= 2) out = out.replace(/(^|[^\n])[ \t]+([\u2474-\u247D])\s*/g, '$1\n$2 ');
  var rxNumP = /(?:^|\s)\(([1-9])\)\s+/g;
  if((out.match(rxNumP) || []).length >= 2) out = out.replace(/(^|[^\n])[ \t]+\(([1-9])\)\s+/g, '$1\n($2) ');
  var rxNumR = /(?:^|\s)([1-9])\)\s+/g;
  if((out.match(rxNumR) || []).length >= 2) out = out.replace(/(^|[^\n])[ \t]+([1-9])\)\s+/g, '$1\n$2) ');
  var rxRoman = /(?:^|\s)\((i{1,3}|iv|v)\)\s+/g;
  if(/\(i\)\s+/.test(out) && /\(ii\)\s+/.test(out) && (out.match(rxRoman) || []).length >= 2) out = out.replace(/(^|[^\n])[ \t]+\((i{1,3}|iv|v)\)\s+/g, '$1\n($2) ');
  var i = 0;
  return out.replace(new RegExp(token, 'g'), function(){ return math[i++]; });
}
// A radius partition is transferable only if the drawn circle and both contact points agree.
function alignRadiusPartition(svg){
  if(svg.hasAttribute('data-contact-layout')) return;
  var elements=Array.from(svg.children), lines=elements.filter(function(n){return n.localName==='line';});
  var labels=elements.filter(function(n){return n.localName==='text' && /^(R|2R)$/.test(n.textContent.trim());});
  if(labels.length!==6 || labels.map(function(t){return t.textContent;}).join(' ')!=='R 2R R R 2R R') return;
  function value(el,key){return Number(el.getAttribute(key));}
  function xy(el,i){return [value(el,'x'+i),value(el,'y'+i)];}
  function dist(a,b){return Math.hypot(a[0]-b[0],a[1]-b[1]);}
  function move(el,k,p){el.setAttribute('x'+k,p[0].toFixed(2));el.setAttribute('y'+k,p[1].toFixed(2));}
  var jobs=[];
  lines.forEach(function(l){
    var a=xy(l,1), b=xy(l,2), len=dist(a,b), dx=b[0]-a[0], dy=b[1]-a[1];
    if(dx<=0 || dy>=0 || !len) return;
    var at=function(t,n){return [a[0]+dx*t+dy*n/len,a[1]+dy*t-dx*n/len];};
    var center=at(.5,0);
    var ball=elements.find(function(e){return e.localName==='circle' &&
      dist([value(e,'cx'),value(e,'cy')],center)<.4 && Math.abs(4*value(e,'r')-len)<.4;});
    if(!ball) return;
    var bar=lines.find(function(e){return value(e,'y1')===value(e,'y2') && value(e,'y1')>a[1] &&
       Math.abs(value(e,'x2')-value(e,'x1')-len)<.4 &&
       Math.abs((value(e,'x2')+value(e,'x1'))/2-center[0])<.4;});
    if(!bar) return;
    var x=value(bar,'x1'), y=value(bar,'y1');
    var ticks=[0,.25,.75,1].map(function(t){
      return lines.find(function(e){return Math.abs(value(e,'x1')-x-len*t)<.4 &&
        value(e,'x1')===value(e,'x2') && value(e,'y1')<y && value(e,'y2')>y;});
    });
    var lab=[.125,.5,.875].map(function(t){
      return labels.find(function(e){return Math.abs(value(e,'x')-x-len*t)<.4 && value(e,'y')<y && value(e,'y')>a[1];});
    });
    if(!ticks.every(Boolean) || !lab.every(Boolean)) return;
    jobs.push(function(){
      move(bar,1,a);move(bar,2,b);bar.setAttribute('stroke','#172f46');
      ticks.forEach(function(e,i){
        var fraction=[0,.25,.75,1][i];
        move(e,1,at(fraction,-6));move(e,2,at(fraction,6));
        e.setAttribute('data-contact-at',String(fraction));
        e.setAttribute('stroke','#142c40');e.setAttribute('stroke-width','3');
      });
      lab.forEach(function(e,i){
        var fs=value(e,'font-size'), pos=at([.125,.5,.875][i],fs*(i===2 ? -.86 : .88));
        pos[1]+=.3*fs;move(e,'',pos);
        e.setAttribute('paint-order','stroke');e.setAttribute('stroke','#fff');
        e.setAttribute('stroke-width','4');e.setAttribute('stroke-linejoin','round');
      });
    });
  });
  if(jobs.length===2){
    jobs.forEach(function(job){job();});
    svg.setAttribute('data-contact-layout','diagonal');
  }
}

// Measure each operand in the text's own coordinate system, including tspan runs.
// Only accept an isolated decimal, a separated factor, or an explicitly grouped product.
// No TeX is taken from the document. Keep Korean as text and preserve original SVG for export.
function svgRadicalPlan(value){
  var parts=/^√(\d+(?:\.\d+)?)(?: +([a-zA-Z]))?(?: += +(\d+(?:\.\d+)?)([a-zA-Z]))?( +\([가-힣 ]+\))?$/.exec(value);
  if(parts) return {tex:'\\sqrt{'+parts[1]+'}'+(parts[2]?'\\,'+parts[2]:'')+
          (parts[3]?' = '+parts[3]+parts[4]:''),suffix:parts[5]||''};
  var group=/^√\((\d+(?:\.\d+)?)([A-Za-z])\)$/.exec(value);
  if(group) return {tex:'\\sqrt{'+group[1]+group[2]+'}',suffix:''};
  return null;
}
// The grammar is shared with buildlib/radical.py. No raw TeX comes from a label.
function radicalOperand(text,arg){
  if(typeof arg!=='string'||!arg||arg.length>80||arg!==arg.trim())return null;
  if(/^(?:[0-9]+(?:\.[0-9]+)?[a-zA-Z]?|[a-zA-Z](?:_[a-zA-Z0-9])?)$/.test(arg)){
    const flat=arg.replace('_','');
    return ['√'+flat,'√('+flat+')','√'+arg,'√('+arg+')'].includes(text)?
      arg.replace(/_(.)/,'_{$1}'):null;
  }
  if(/^@[A-Za-z]{1,6}$/.test(arg)&&text==='√'+arg.slice(1))return '\\mathrm{'+arg.slice(1)+'}';
  if(text!=='√('+arg.replace(/[_{}]/g,'')+')')return null;
  const symbols={'Δ':'\\Delta ','π':'\\pi ','κ':'\\kappa ','ρ':'\\rho ','ζ':'\\zeta ',
    '²':'^{2}','⁻¹':'^{-1}','−':'-','·':'\\cdot ',':':'\\mathbin{:}',
    '₁':'_{1}','₂':'_{2}','∞':'_{\\infty}'};
  const token=/([0-9]+(?:\.[0-9]+)?|[a-zA-ZΔπκρζ])(_[a-zA-Z0-9]|_\{[a-zA-Z]{2,8}\}|₁|₂|∞)?(²|⁻¹)?|([-−+·:])|( )/y;
  let tex='',want=true;
  while(token.lastIndex<arg.length){
    const m=token.exec(arg);
    if(!m)return null;
    if(m[5]){tex+=' ';continue;}
    if(m[4]){
      if(want)return null;
      tex+=symbols[m[4]]||m[4];want=true;continue;
    }
    want=false;
    tex+=symbols[m[1]]||m[1];
    if(m[2])tex+=symbols[m[2]]||(m[2].length===2?'_{'+m[2][1]+'}':'_{\\mathrm{'+m[2].slice(2,-1)+'}}');
    if(m[3])tex+=symbols[m[3]];
  }
  return want?null:tex;
}
function automaticRootParts(text){
  const runs=[], pattern=/√(?:\(([^()]*)\)|([0-9]+(?:\.[0-9]+)?))/g;
  let end=0;
  for(const match of text.matchAll(pattern)){
    const arg=match[1]||match[2],right=match.index+match[0].length;
    if(!radicalOperand(match[0],arg)||text.slice(end,match.index).includes('√')||
        (match[2]&&/^[.0-9a-zA-Z_²³₀-₉⁻/]/.test(text.slice(right)))||
        (match[1]&&/[a-zA-Z]{2}|[_{}:∞]|[0-9][A-Za-z]/.test(arg)))return null;
    if(end<match.index)runs.push(text.slice(end,match.index));
    runs.push([match[0],arg]);end=right;
  }
  if(!end||text.slice(end).includes('√'))return null;
  if(end<text.length)runs.push(text.slice(end));
  return runs.length<=48?runs:null;
}
function radicalSpans(label){
  const spans=[];
  let offset=0,shift=0;
  for(const node of label.childNodes){
    const end=offset+node.textContent.length;
    if(node.nodeType===1){
      if(node.localName!=='tspan'||node.childElementCount||node.hasAttribute('rotate')||
         node.hasAttribute('textLength'))return null;
      const dy=node.getAttribute('dy')||'0',base=node.getAttribute('baseline-shift');
      if(!/^-?[0-9]+(?:\.[0-9]+)?$/.test(dy)||(base!==null&&base!=='sub'))return null;
      const delta=Number(dy);
      let sub=false;
      if(delta<0){
        if(!shift||Math.abs(delta+shift)>.01||base)return null;
        shift=0;
      }else if(delta>0||base==='sub'){
        if(shift||delta>6||!/^[A-Za-z0-9]{1,8}$/.test(node.textContent))return null;
        sub=true;shift=delta;
      }
      const italic=getComputedStyle(node).fontStyle==='italic';
      if(sub||italic)spans.push({offset,end,sub,italic});
    }
    offset=end;
  }
  return spans;
}
function appendRadicalText(row,text,offset,spans){
  let index=0;
  for(const s of spans){
    if(s.offset<offset||s.end>offset+text.length)continue;
    const el=document.createElement('span');
    if(s.sub){
      el.setAttribute('data-rad-sub','');
      el.style.cssText='font-size:80%;vertical-align:sub';
    }
    if(s.italic)el.style.fontStyle='italic';
    el.textContent=text.slice(s.offset-offset,s.end-offset);
    row.append(document.createTextNode(text.slice(index,s.offset-offset)),el);
    index=s.end-offset;
  }
  row.append(document.createTextNode(text.slice(index)));
}
function syncRadicalVisibility(label,layer,portable){
  const masked=label.hasAttribute('data-reveal');
  const hidden=masked&&label.closest('[data-reveal-mode]')&&!label.classList.contains('shown');
  for(const node of [layer,portable]){
    if(masked)node.setAttribute('data-reveal',label.getAttribute('data-reveal'));
    else node.removeAttribute('data-reveal');
    node.classList.toggle('shown',masked&&label.classList.contains('shown'));
    const visibility=hidden?'hidden':getComputedStyle(label).visibility;
    if(node.getAttribute('visibility')!==visibility)node.setAttribute('visibility',visibility);
  }
  // An exported SVG has no access to the host page's CSS.
  const chip=label.previousElementSibling;
  if(chip?.classList.contains('given-chip'))chip.setAttribute('visibility',hidden?'hidden':'visible');
}

// An explicit span binds the fallback characters to one operand. No free-form TeX or HTML.
function svgDeclaredMath(label){
  var raw=label.getAttribute('data-math-parts');
  if(raw===null){
    const simple=svgRadicalPlan(label.textContent.trim());
    if(simple)return simple;
  }
  try{
    var parts=raw===null?automaticRootParts(label.textContent):JSON.parse(raw),flat='',runs=[],formulas=[];
    if(!Array.isArray(parts)||!parts.length||parts.length>48||
       (raw!==null&&(raw.length>2048||!(label.getAttribute('aria-label')||'').trim())))return null;
    for(var p of parts){
      if(typeof p==='string'){
        if(/[√\\<>\x00-\x1f]/.test(p))return null;
        flat+=p;runs.push(p);continue;
      }
      if(!Array.isArray(p)||p.length!==2||!p.every(x=>typeof x==='string'))return null;
      var txt=p[0],arg=p[1];
      var body=radicalOperand(txt,arg);
      if(!body)return null;
      flat+=txt;
      var tex='\\sqrt{'+body+'}';
      runs.push({tex:tex,sourceLength:txt.length});formulas.push(tex);
    }
    if(flat!==label.textContent||!formulas.length)return null;
    return {tex:formulas.join(' '),runs:runs};
  }catch(err){return null;}
}
var svgRadicalLayers=new WeakMap(), svgRadicalEpoch=0;
function typesetSvgRadical(label){
  var raw=label.textContent.trim(), spec=svgDeclaredMath(label), old=svgRadicalLayers.get(label);
  var css=getComputedStyle(label), size=parseFloat(css.fontSize);
  var x=Number(label.getAttribute('x')),y=Number(label.getAttribute('y')),anchor=css.textAnchor;
  var key=[raw,label.getAttribute('data-math-parts'),label.getAttribute('aria-label'),size,x,y,css.fill,anchor,label.getAttribute('transform'),svgRadicalEpoch].join('|');
  if(old&&old.key===key&&old.layer.parentNode===label.parentNode&&old.portable.parentNode===label.parentNode){
    syncRadicalVisibility(label,old.layer,old.portable);return true;
  }
  if(old){old.layer.remove();old.portable.remove();label.removeAttribute('opacity');label.removeAttribute('data-math-source');svgRadicalLayers.delete(label);}
  if(!spec || !window.katex || !Number.isFinite(x+y+size) || !size ||
      !label.hasAttribute('x') || !label.hasAttribute('y') || label.hasAttribute('dx') ||
      label.hasAttribute('opacity') || label.hasAttribute('dy') || label.hasAttribute('rotate') || label.hasAttribute('textLength') ||
      label.querySelector(':not(tspan),tspan[x],tspan[y],tspan[dx]') ||
      label.closest('defs,marker,mask,clipPath') || css.writingMode!=='horizontal-tb')return false;
  var spans=radicalSpans(label);if(!spans)return false;
  var original=label.getBBox();
  if(original.width<=0||!label.getScreenCTM())return false;
  var layer=document.createElementNS('http://www.w3.org/2000/svg','foreignObject');
  layer.setAttribute('class','math-radical-layer');layer.setAttribute('data-root-owner','math');
  layer.setAttribute('display','none');
  layer.setAttribute('aria-hidden','true');
  layer.setAttribute('data-tex',spec.tex);
  layer.setAttribute('width','1200');layer.setAttribute('height','100');
  if(label.hasAttribute('transform'))layer.setAttribute('transform',label.getAttribute('transform'));
  var row=document.createElement('div'),math=document.createElement('span'),base=document.createElement('span');
  row.style.cssText='display:inline-block;line-height:1.3;white-space:pre;vertical-align:baseline;padding:0;margin:0';
  row.style.fontSize=size+'px';row.style.fontFamily=css.fontFamily;
  row.style.fontWeight=css.fontWeight;row.style.color=css.fill;
  base.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline';
  layer.append(row);
  try{
    var offset=0;
    (spec.runs||[{tex:spec.tex},spec.suffix]).forEach(function(run){
      if(typeof run==='string'){appendRadicalText(row,run,offset,spans);offset+=run.length;return;}
      offset+=run.sourceLength||0;
      var box=document.createElement('span');
      window.katex.render(run.tex,box,{output:'html',throwOnError:true,trust:false,strict:'error'});
      box.firstElementChild.style.fontSize='1em';
      row.append(box);
    });
    row.append(base);
    label.parentNode.insertBefore(layer,label.nextSibling);
    var radicals=Array.from(row.querySelectorAll('.sqrt svg path'));
    if(!radicals.length||radicals.some(p=>p.getBoundingClientRect().height<1)||!row.offsetWidth)throw Error('unavailable');
    var m=layer.getScreenCTM(), scale=Math.hypot(m.a,m.b),rise=Math.hypot(m.c,m.d);
    if(!scale||!rise||Math.abs(m.b)+Math.abs(m.c)>0.0001)throw Error('transformed');
    var rect=row.getBoundingClientRect(), width=rect.width/scale, height=rect.height/rise;
    var baseline=(base.getBoundingClientRect().top-rect.top)/rise;
    var left=x-(anchor==='middle'?width/2:anchor==='end'?width:0);
    var top=y-baseline, vb=label.ownerSVGElement.viewBox.baseVal;
    if(width>original.width*1.16||baseline<=0||!Number.isFinite(left+top+width+height))throw Error('layout');
    if(vb.width && (left<vb.x||left+width>vb.x+vb.width||top<vb.y||top+height>vb.y+vb.height))throw Error('bounds');
    layer.setAttribute('width',width+1);layer.setAttribute('height',height+1);
    layer.setAttribute('x',left);layer.setAttribute('y',top);
    var portable=portableRadical(row,label,left,y,scale,rise,baseline,size,css.fill);
    syncRadicalVisibility(label,layer,portable);
    layer.after(portable);
    label.setAttribute('opacity','0');
    label.setAttribute('data-math-source','katex');
    svgRadicalLayers.set(label,{key:key,layer:layer,portable:portable});return true;
  }catch(err){
    layer.remove();return false;
  }
}

// Serialized standalone SVG cannot load the reader stylesheet. Retain the KaTeX
// radical outline, clipping and measured advances in native SVG units for that case.
function portableRadical(row,label,left,y,scale,rise,baseline,size,fill){
  var n='http://www.w3.org/2000/svg';
  var group=document.createElementNS(n,'g');
  group.setAttribute('data-root-owner','portable');
  group.setAttribute('class','math-radical-print');
  if(label.hasAttribute('transform'))group.setAttribute('transform',label.getAttribute('transform'));
  group.setAttribute('aria-hidden','true');
  group.setAttribute('fill',fill);
  var origin=row.getBoundingClientRect();
  row.querySelectorAll('.sqrt .hide-tail').forEach(function(tail){
  var hook=tail.querySelector('svg');
  var outline=hook.cloneNode(true), box=tail.getBoundingClientRect();
  var width=box.width/scale,height=box.height/rise;
  var view=hook.viewBox.baseVal;
  if(!width||!height||view.height<=0)throw Error('invalid root');
  outline.setAttribute('x',left+(box.left-origin.left)/scale);
  outline.setAttribute('y',y-baseline+(box.top-origin.top)/rise);
  outline.setAttribute('height',height);outline.setAttribute('width',width);
  outline.setAttribute('viewBox','0 0 '+(view.height*width/height)+' '+view.height);
  outline.setAttribute('preserveAspectRatio','none');
  outline.setAttribute('overflow','hidden');
  outline.setAttribute('fill',fill);
  group.append(outline);
  });
  var walker=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);
  for(var q=walker.nextNode();q;q=walker.nextNode()){
    if(!q.nodeValue.replace(/[\s\u200b]/g,'')||q.parentElement.closest('.katex svg'))continue;
    var range=document.createRange();range.selectNodeContents(q);
    var loc=range.getBoundingClientRect();
    if(!loc.width)continue;
    var t=document.createElementNS(n,'text');
    t.setAttribute('x',left+(loc.left-origin.left)/scale);
    var subscript=q.parentElement.closest('.msupsub,[data-rad-sub]');
    var fs=subscript?parseFloat(getComputedStyle(q.parentElement).fontSize):size;
    var shift=subscript?(loc.bottom-origin.top)/rise-baseline-.2*fs:0;
    t.setAttribute('y',y+shift);
    t.setAttribute('font-size',fs);
    t.setAttribute('font-family',/[가-힣]/.test(q.nodeValue)?'sans-serif':'serif');
    t.setAttribute('text-anchor','start');
    t.setAttribute('textLength',loc.width/scale);
    t.setAttribute('lengthAdjust','spacingAndGlyphs');
    if(q.parentElement.closest('.mathnormal')||getComputedStyle(q.parentElement).fontStyle==='italic')t.setAttribute('font-style','italic');
    t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
    t.textContent=q.nodeValue;
    group.append(t);
  }
  if(!group.querySelector('text'))throw Error('empty root');
  return group;
}

function paintSvgRoots(label){
  // Cloned labels have no WeakMap entry. Rebuild their layers from the text.
  const old = svgRadicalLayers.get(label);
  if(!old){
    let next=label.nextElementSibling;
    while(next && ['prev','math','portable'].includes(next.getAttribute('data-root-owner'))){
      const stale=next;next=next.nextElementSibling;stale.remove();
    }
    if(label.getAttribute('data-math-source')==='katex'){
      label.removeAttribute('opacity');label.removeAttribute('data-math-source');
    }
  }
  label.removeAttribute('data-rad-fixed');
  const needed=label.textContent.includes('√')||label.hasAttribute('data-math-parts');
  // Labels created after DOMContentLoaded need the same font as initial SVGs.
  if(needed && label.textContent.includes('√') && !/[가-힣]/.test(label.textContent) &&
      !label.classList.contains('svg-math'))label.classList.add('svg-math');
  if(!needed || !svgDeclaredMath(label)){
    if(old){
      old.layer.remove();old.portable.remove();svgRadicalLayers.delete(label);
      label.removeAttribute('opacity');label.removeAttribute('data-math-source');
    }
    if(needed)label.setAttribute('data-math-pending','scope');
    else label.removeAttribute('data-math-pending');
    return;
  }
  if(!label.isConnected || !label.getClientRects().length || !label.getBoundingClientRect().height)return;
  if(typesetSvgRadical(label))label.removeAttribute('data-math-pending');
  else label.setAttribute('data-math-pending','layout');
}
function markSvgMath(root){
  root.querySelectorAll('svg').forEach(alignRadiusPartition);
  root.querySelectorAll('svg text').forEach(function(label){
    var value = label.textContent.trim();
    if(/[=√\u2211∫∂πθστ αβωλΔ±≤≥≠∞²³₁₂₃]/.test(value.replace(/\s/g,'')) && !/[가-힣]/.test(value)){
      label.classList.add('svg-math');
    }
    if(value.indexOf('√')>=0 || label.hasAttribute('data-rad-fixed') || label.hasAttribute('data-math-parts')) paintSvgRoots(label);
  });
}
(function(){
  var frame = 0, roots = new Set();
  function refresh(){
    frame = 0;
    roots.forEach(function(t){
      if(!t.isConnected){
        var old=svgRadicalLayers.get(t);
        if(old){old.layer.remove();old.portable.remove();svgRadicalLayers.delete(t);}
        roots.delete(t); return;
      }
      paintSvgRoots(t);
      if(!t.textContent.includes('√')&&!t.hasAttribute('data-math-parts')) roots.delete(t);
    });
  }
  function schedule(){ if(!frame && roots.size) frame = requestAnimationFrame(refresh); }
  function collect(el){
    if(!el || el.nodeType!==1 || el.closest('[data-root-owner]')) return;
    if(el.matches('svg')) alignRadiusPartition(el);
    if(el.childElementCount) el.querySelectorAll('svg').forEach(alignRadiusPartition);
    if(el.matches('svg text') && (el.textContent.includes('√')||el.hasAttribute('data-math-parts'))) roots.add(el);
    if(el.childElementCount) el.querySelectorAll('svg text').forEach(function(t){
      if(!t.closest('[data-root-owner]') && (t.textContent.includes('√')||t.hasAttribute('data-math-parts'))) roots.add(t);
    });
  }
  document.addEventListener('DOMContentLoaded',function(){
    markSvgMath(document);
    collect(document.documentElement);
    new MutationObserver(function(changes){
      var dirty = false;
      changes.forEach(function(change){
        var t = change.target.nodeType===1 ? change.target : change.target.parentElement;
        if(!t || t.closest('[data-root-owner]')) return;
        var label = t.closest('svg text');
        if(label){ roots.add(label); dirty=true; }
        if(change.type==='attributes'){ dirty=true; return; }
        change.addedNodes.forEach(function(node){
          if(node.nodeType===1 && !node.hasAttribute('data-root-owner')){collect(node);dirty=true;}
        });
      });
      if(dirty) schedule();
    }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,
      attributeFilter:['hidden','open','class','style','transform','font-size','x','y','viewBox','data-math-parts','aria-label']});
    if(document.fonts){
      document.fonts.ready.then(schedule);
      document.fonts.addEventListener('loadingdone',function(){svgRadicalEpoch++;schedule();});
    }
    window.addEventListener('resize',schedule);
    window.addEventListener('pageshow',schedule);
    document.addEventListener('toggle',schedule,true);
    document.addEventListener('transitionend',schedule,true);
    schedule();
  });
})();

function displayMathZero(svg){
  // ★ 2026-09-18 — **아무것도 바꾸지 않는다.** 0 만 본문 글꼴로 갈아끼우던 장치를 걷어냈기
  //   때문이다(위 `.mono,.imath` 주석이 실측과 근거의 정본). 삽화도 본문과 같은 등폭으로 둔다 —
  //   화면의 두 자리에서 0 의 글꼴이 갈리면 같은 지적이 삽화 쪽에서 다시 올라온다.
  //   호출부는 그대로 두었다: 다시 글리프를 손볼 일이 생기면 이 함수 하나만 고치면 된다.
  return String(svg || '');
}
// 로컬 전용 래스터 덧그림 하나 — 그림 폭만큼의 상자, 아래 작은 제목·출처 줄, 그 뒤에 그림에서 볼 곳을 짚는 줄(`points`).
// `points` 는 레시피의 그림 항목에 딸려 그림과 함께만 나온다 — 그림이 없는 공개판 본문은 이 줄 없이 성립한다.
// 조각 여러 장(`panels` — import_lecture_figures 가 레시피 panels 를 낱장으로 싣는다)은 가로 한 줄에 나란히, 칸이 모자라면 줄을 바꾼다
//   (사용자 2026-11-22 「가로로 다 나타났으면 · 가로로는 한눈에 비교하기 좋은데 세로로는 … 산문으로 된 부가 설명까지 같이 보면서」).
//   낱장마다 폭 = 도구가 잰 화면 폭(displayWidth)까지 늘고 minWidth(글자가 읽히는 하한 — 도구가 잼)까지 준다. 한 줄에 다 못 서면
//   그 하한에서 접힌다. 못 보는 것: 조각끼리 높이가 다를 때 위 맞춤이 어색한지.
// 레시피가 위아래로 쌓은 그림(`stack: true` — 가로로 이으면 글자가 너무 작아진다)은 처음부터 한 열로 쌓는다. 낱장 칸을 흘려 두면
//   (a)(b) 가 한 줄에 서고 (c) 만 둘째 줄에 남았다(2026-11-23 유체 ch06 그림 6-4, 사용자 「약간씩 축소해서 한줄로 하면 글자 크기가
//   영 아니어서 두줄로 만든건가」 — VIEWER-TB-FIG-GRID). stack 표지는 덧그림에 안 실리므로 도구가 잰 전체 폭으로 가른다:
//   쌓은 그림의 전체 폭(displayWidth)은 가장 넓은 낱장 폭과 같고, 가로로 이은 그림은 낱장 폭의 합이다. 문턱 1.15 = 반올림 여유
//   (2026-12-03 빌드 페이지 44개 실측: 쌓음 14개 ≤ 1.00배 · 가로 30개 ≥ 1.6배, 레시피 stack 표지와 14/14 일치).
function lecPanelsStacked(d){
  var whole = Number(d.displayWidth) || 0, widest = 0;
  d.panels.forEach(function(p){ widest = Math.max(widest, Number(p.displayWidth) || 0); });
  return whole > 0 && widest > 0 && whole <= widest * 1.15;
}
function lecPanelsHtml(d){
  var gap = 8, total = 0, widest = 0, stack = lecPanelsStacked(d);
  var imgs = d.panels.map(function(p, k){
    var dw = Math.max(1, Math.round(Number(p.displayWidth) || 0)), mw = Math.min(dw, Math.round(Number(p.minWidth) || dw));
    total += dw + (k ? gap : 0);
    widest = Math.max(widest, dw);
    return '<img src="' + esc(p.image) + '" alt="' + esc((d.title || '') + ' ' + (k + 1)) + '" title="클릭하면 크게 봅니다" width="' + esc(p.width || '') + '" height="' + esc(p.height || '') +
      '" style="' + (stack ? 'width:' + dw + 'px; max-width:100%' : 'flex:' + dw + ' 1 ' + mw + 'px; max-width:' + dw + 'px') + '" decoding="async" loading="lazy">';
  });
  return {html: '<div class="lecfig-panels' + (stack ? ' lecfig-panels-stack' : '') + '">' + imgs.join('') + '</div>', width: stack ? widest : total};
}
function renderLecFigure(d){
  var w = Math.max(0, Math.round(Number(d.displayWidth) || 0));
  var cap = esc(d.title || '') + (d.credit ? ' — ' + esc(d.credit) : '');
  var pts = (d.points || []).filter(Boolean);
  var panels = (d.panels || []).length > 1 ? lecPanelsHtml(d) : null;
  if(panels) w = panels.width;
  var layout = d.layout;
  if(panels && layout !== 'side' && !pts.length && lecPanelsStacked(d) && typeof lecfigSideFits === 'function' && lecfigSideFits(w)) layout = 'side';
  // 단일 세로 사진 높이 상한(2026-12-07 SYS-20261207-LECFIG-HEIGHT-CAP) — side 360px · wide 460px · 56vh 비율 상한
  var arProp = '';
  var wideW = d._wideW ? Math.round(Number(d._wideW) || 0) : 0;
  if(!panels && Number(d.width) > 0 && Number(d.height) > 0){
    var ar = Number(d.width) / Number(d.height);
    var sMaxH = typeof LECFIG_SIDE_MAX_H === 'number' ? LECFIG_SIDE_MAX_H : 360;
    var wMaxH = typeof LECFIG_WIDE_MAX_H === 'number' ? LECFIG_WIDE_MAX_H : 460;
    var capW = Math.round((layout === 'side' ? sMaxH : wMaxH) * ar);
    if(w > capW && capW > 0) w = capW;
    if(wideW > 0) wideW = Math.min(wideW, Math.round(wMaxH * ar));
    arProp = ';--lec-ar:' + ar.toFixed(4);
  }
  var media = (panels ? panels.html :
      '<img src="' + esc(d.image) + '" alt="' + esc(d.title || '') + '" title="클릭하면 크게 봅니다" width="' + esc(d.width || '') + '" height="' + esc(d.height || '') + '" decoding="async" loading="lazy">') +
      '<figcaption>' + cap + '</figcaption>';
  var ptsHtml = pts.length ? '<div class="lecfig-pts-wrap"><div class="lecfig-pts-head">그림에서 볼 곳</div><ul class="tlist lecfig-points">' + pts.map(function(p){ return '<li>' + fmtOne(p) + '</li>'; }).join('') + '</ul></div>' : '';
  if(d._pair){
    return '<figure id="' + esc(d.id) + '" class="lecfig lecfig-wide lecfig-pair" data-orig-w="' + w + '"' +
      (w ? ' style="max-width:' + (w + 18) + 'px' + arProp + '"' : (arProp ? ' style="' + arProp.slice(1) + '"' : '')) + '>' + media + '</figure>';
  }
  if(ptsHtml && w && d.layout !== 'side' && w + 16 + 200 <= LECFIG_COL){
    return '<figure id="' + esc(d.id) + '" class="lecfig lecfig-wide lecfig-pts-row">' +
      '<div class="lecfig-main" style="width:' + w + 'px">' + media + '</div>' + ptsHtml + '</figure>';
  }
  // data-wide-w = 옆에 띄우려 줄이기 전 폭 — 곁이 비어 가운데로 거둘 때(arrangeLecFigs) 그 폭으로 되돌린다(2026-12-04 기공 건드릴 그림이 332 로 준 채 홀로 섰다).
  return '<figure id="' + esc(d.id) + '" class="lecfig ' + (layout === 'side' ? 'lecfig-side' : 'lecfig-wide') + '"' +
      (wideW && w && wideW > w ? ' data-wide-w="' + (wideW + 18) + '" data-side-w="' + (w + 18) + '"' : '') +
      (d.minWidth && !panels ? ' data-min-w="' + (Math.round(d.minWidth) + 18) + '"' : '') +
      (w ? ' style="width:' + (w + 18) + 'px' + arProp + '"' : (arProp ? ' style="' + arProp.slice(1) + '"' : '')) + '>' + media + ptsHtml +
    '</figure>';
}
//@section c
var chipPainting = false;
new MutationObserver(function(){
  if(chipPainting) return;                       // 칩을 넣는 것 자체가 DOM 변경이다(재귀 방지)
  chipPainting = true;
  try { paintGivenChips(document); paintTextBacks(document); } finally { chipPainting = false; }
}).observe(document.documentElement, {childList:true, subtree:true});

function syncConditionDrawing(scope){
  scope.querySelectorAll('svg [data-reveal]').forEach(function(node){
    const hide=!!node.closest('[data-reveal-mode]')&&!node.classList.contains('shown');
    if(hide)node.setAttribute('visibility','hidden');
    else if(node.hasAttribute('visibility'))node.removeAttribute('visibility');
  });
}
function revealConditionsIn(scope){
  if(!scope) return;
  Array.prototype.forEach.call(scope.querySelectorAll('.diagram-box[data-reveal-mode]'), function(box){
    Array.prototype.forEach.call(box.querySelectorAll('[data-reveal]'), function(n){ n.classList.add('shown'); });
    syncConditionDrawing(box);
    var btn = box.querySelector('.fig-reveal-btn');
    if(btn) btn.textContent = '조건 수치 숨기기';
  });
}

document.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target : null;
  if(!t) return;
  var all = t.closest('[data-reveal-all]');
  if(!all) return;
  // 같은 그림이 두 탭에 있으면 id 로 찾은 상자가 다른 탭 것이다 — 단추가 든 상자를 먼저 본다.
  var box = all.closest('.diagram-box') || document.getElementById(all.getAttribute('data-reveal-all'));
  if(!box) return;
  var hidden = box.querySelectorAll('[data-reveal]:not(.shown)');
  if(hidden.length){
    Array.prototype.forEach.call(hidden, function(n){ n.classList.add('shown'); });
    all.textContent = '조건 수치 숨기기';
  } else {
    Array.prototype.forEach.call(box.querySelectorAll('[data-reveal]'), function(n){ n.classList.remove('shown'); });
    all.textContent = '조건 수치 보기';
  }
  syncConditionDrawing(box);
}, false);

// 열람 기록 — 사용자가 답·풀이·빈칸을 연 자리를 미리보기 서버 접속 로그에 남긴다(2026-11-23 VIEWER-ANSWER-OPEN-LOG).
// 무엇을 재나: 사람이 직접 누른(isTrusted) 클릭 중 닫힌 <details> 의 summary · 빈칸 단추 · 조건 수치 단추.
//   GET /_log/open?… 은 404 지만 http.server 가 요청 줄을 tools/serve_site-8800.log 에 찍는다 — 서버를 안 고친다.
//   읽기는 tools/review_log.py.
// 문턱: http: 에서만 보낸다 — 배포판(https)·zip(file:)에서는 아무것도 안 나간다.
// 못 보는 것: 스크롤로 읽기만 한 자리, 다른 브라우저·기기에서 본 것.
document.addEventListener('click', function(e){
  if(!e.isTrusted || location.protocol !== 'http:') return;
  var t = e.target && e.target.closest ? e.target : null;
  if(!t) return;
  var kind = '', el = null;
  var sm = t.closest('summary');
  if(sm && sm.parentElement && sm.parentElement.tagName === 'DETAILS' && !sm.parentElement.open){ kind = 'details'; el = sm.parentElement; }
  else if(t.closest('.blankbtn')){ kind = 'blank'; el = t.closest('.blankbtn'); }
  else if(t.closest('[data-reveal-all]')){ kind = 'reveal'; el = t.closest('[data-reveal-all]'); }
  if(!el) return;
  var host = el.closest('[id]');
  var label = (kind === 'details' ? sm.textContent : (el.getAttribute('data-blank-id') || el.textContent || '')).replace(/\s+/g, ' ').trim().slice(0, 40);
  var q = 'p=' + encodeURIComponent(decodeURIComponent(location.pathname)) + '&k=' + kind + '&id=' + encodeURIComponent(host ? host.id : '') + '&t=' + encodeURIComponent(label);
  try { fetch('/_log/open?' + q, {cache: 'no-store', keepalive: true}).catch(function(){}); } catch(_){ }
}, true);

var ccStageLabel = {recall:'떠올리기', explain:'설명하기', connect:'연결하기'};
var ccIdSeq = 0;
// 설명하기 머리말 「처음 배우는 친구에게 가르치듯 답해 보세요 — 」는 화면에서 뺀다(사용자 2026-12-04 「이거 문구 빼 굳이 왜 적지」).
//   장 JSON 약 1000곳의 글자는 그대로다 — 데이터 걷기는 인박스 SYS-20261204-CC-TEACH-PREFIX(대량 수정 멈춤). 못 보는 것: 다른 꼴로 쓴 머리말.
function ccPromptText(p){
  return String(p == null ? '' : p).replace(/^처음 배우는 친구에게 가르치듯 답해 보세요\s*[—–-]\s*/, '');
}
// 이해도 체크 물음 글은 끌어 고를 수 있게 — summary 전체 user-select:none(복사 표지 걷기) 예외. 끌어 고른 뒤 손을 떼면
//   details 가 열리고 닫히던 것도 막는다(사용자 2026-12-04 「이거 설명하기 왜 드래그가 안되지」).
document.addEventListener('click', function(e){
  var q = e.target.closest && e.target.closest('summary.cc-head');
  if(!q) return;
  var sel = window.getSelection && window.getSelection();
  if(sel && !sel.isCollapsed && q.contains(sel.anchorNode)) e.preventDefault();
}, true);
// owner = 이 체크를 품은 **절 또는 유도 카드**. 사유는 그 단위로 적으므로 물려받는다
// (위 reviewClassOwned 주석이 정본). 인자는 **필수**다 — 빠진 호출부가 드러나야 한다.
function renderComprehensionChecks(checks, owner){
  if(arguments.length < 2) console.error('renderComprehensionChecks: 주인(owner) 인자가 빠졌다 — 그 자리 체크만 사유가 빈손이 된다');
  if(!checks || !checks.length) return '';
  var items = checks.map(function(c){
    ccIdSeq += 1;
    var domId = 'cc-' + ccIdSeq;
    if(c.options && c.options.length) return renderChoiceCheck(c, owner, domId);
    // 원소 단위 변경 표시 — 바뀐 체크에만 붙는다(GRANULAR_FIELDS).
    return '<details class="cc-item' + reviewClassOwned(c, 'item', owner) + '" id="' + domId + '">' +
      // 프롬프트는 반드시 하나의 요소로 감싼다. .cc-head가 display:flex라서 감싸지 않으면
      // 안의 <span class="sym">이 **별도 flex 아이템**이 되어 앞뒤 글자와 따로 줄바꿈된다
      // ('돌' / '면 ΔEsystem'). word-break로는 고쳐지지 않는다(2026-07-22, 4회 반복).
      '<summary class="cc-head"><span class="cc-stage ' + esc(c.stage) + '">' + esc(ccStageLabel[c.stage] || c.stage) + '</span>' +
      '<span class="cc-q">' + fmtText(ccPromptText(c.prompt)) + '</span></summary>' +
      // ★★ **카드 한 번 = 답.** 그 위에 아무것도 얹지 않는다 (되돌림 2026-08-07).
      //   사용자: *"모범답안 보기는 왜 생긴거야 이미 떠올리기 문제 보고 누르면서 답안 1회 버튼
      //   누르는 것만으로도 귀찮은데 2회 누르라고? / 그리고 전에 채점 키워드 크게 의미
      //   없어보인다고 지우라 했던 것 같은데"*
      //   ★ 원래 요구는 **선택지 둘 중 하나**였다(*"채점 키워드가 크게 의미가 있나 싶네 답만 보고
      //     넘길 것 같은데"*) — ⓐ 없애기 / ⓑ 키워드 먼저·답은 접기. 에이전트가 ⓑ 를 골랐는데,
      //     **그 판단이 틀렸다.** 근거로 든 것은 *"키워드가 있어야 스스로 채점한다"* 였지만
      //     실제로 쓰는 사람은 답을 보러 오는 것이고, 접힘을 하나 더 두는 값이 그보다 컸다.
      //   ★ 부류: **읽는 사람이 '쓸모없다' 고 한 것을 살리려고 그 앞에 단계를 더 놓았다.**
      //     쓸모를 늘리는 대신 **비용만** 늘렸다. 선택지를 받았을 때 '없애기' 를 고르는 것이
      //     기본값이어야 한다 — 남기는 쪽이 언제나 더 그럴듯해 보이기 때문이다.
      //   ☞ 데이터의 `gradingKeywords` 는 **지우지 않았다**(콘텐츠 삭제는 빨강). 화면에서만 뺀다 —
      //     되살릴 일이 생기면 이 한 줄을 되돌리면 된다.
      '<div class="cc-body">' +
        '<div class="cc-answer">' + fmtText(c.answer) + '</div>' +
        (c.explanation ? '<div class="cc-expl">' + fmtText(c.explanation) + '</div>' : '') +
        // ★ `followUp` 은 답과 **같이** 나온다(2026-08-14). 답을 펼친 뒤 한 번 더 눌러야 하면
        //   그 지연이 곧 이 칸이 없애려던 것이다 — 자료를 떠나 AI 에 묻게 만드는 왕복.
        (c.followUp ? '<div class="cc-followup"><span class="cc-followup-tag">한 걸음 더</span>'
           + fmtText(c.followUp) + '</div>' : '') +
      '</div>' +
    '</details>';
  }).join('');
  return '<div class="cc-wrap">' + items + '</div>';
}
// 선택형 체크(2026-12-03, 조사 lr_concept #1 · #17 · #19 · #20 · lr_practice #4 · #6) — `options: [{text, why}]` + `answerIndex`.
//   ★ 「카드 한 번 = 답」(위 2026-08-07 되돌림)을 지킨다: 카드를 처음부터 펼쳐 두고 **보기를 누르는 한 번**이 답을 연다.
//     접힘을 하나 더 두지 않는다. 확신도 3칸(확신 · 반반 · 모름)은 고르기 전에 눌러도 되고 안 눌러도 된다 — 누르면 공개 줄에
//     「확신했는데 다름」(오개념 신호, lr_concept #20)을 따로 적는다. 저장은 안 한다(그 화면 안에서만).
//   보기마다의 해설(why)은 미리 DOM 에 넣어 두고 숨겼다가 고른 보기 것과 정답 것만 연다 — 상태를 JS 에 따로 두지 않는다.
//   못 보는 것: 독자가 실제로 확신도를 누르는가 · 보기 순서가 정답을 흘리는가(데이터 몫).
var CC_CONF = ['확신', '반반', '모름'];
function renderChoiceCheck(c, owner, domId){
  return '<details open class="cc-item cc-choice' + reviewClassOwned(c, 'item', owner) + '" id="' + domId + '" data-ans="' + Number(c.answerIndex) + '">' +
    '<summary class="cc-head"><span class="cc-stage ' + esc(c.stage) + '">' + esc(ccStageLabel[c.stage] || c.stage) + '</span>' +
    '<span class="cc-q">' + fmtText(c.prompt) + '</span></summary>' +
    '<div class="cc-body">' +
      '<div class="cc-conf" role="group" aria-label="확신도(선택)"><span class="cc-conf-q">고르기 전에 확신도</span>' +
        CC_CONF.map(function(t, j){ return '<button type="button" class="cc-conf-b" data-conf="' + j + '" aria-pressed="false">' + t + '</button>'; }).join('') + '</div>' +
      '<div class="cc-opts" role="group" aria-label="보기">' + c.options.map(function(o, j){
        return '<button type="button" class="cc-opt" data-opt="' + j + '" aria-pressed="false"><span class="cc-opt-n">' + '①②③④⑤'.charAt(j) + '</span><span>' + fmtText(o.text) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="cc-reveal" role="status" hidden><div class="cc-verdict"></div>' +
        c.options.map(function(o, j){ return '<div class="cc-why" data-why="' + j + '" hidden><b>' + '①②③④⑤'.charAt(j) + '</b> ' + fmtText(o.why) + '</div>'; }).join('') +
        '<div class="cc-answer">' + fmtText(c.answer) + '</div>' +
        (c.followUp ? '<div class="cc-followup"><span class="cc-followup-tag">한 걸음 더</span>' + fmtText(c.followUp) + '</div>' : '') +
      '</div>' +
    '</div></details>';
}
function ccChoicePick(card, j){
  var ans = Number(card.getAttribute('data-ans')), ok = j === ans, cb = card.querySelector('.cc-conf-b[aria-pressed="true"]'), conf = cb ? Number(cb.getAttribute('data-conf')) : -1;
  card.querySelectorAll('.cc-opt').forEach(function(b){
    var k = Number(b.getAttribute('data-opt'));
    b.setAttribute('aria-pressed', k === j ? 'true' : 'false');
    b.classList.toggle('cc-opt-right', k === ans); b.classList.toggle('cc-opt-wrong', k === j && !ok);
  });
  // 정답 보기의 해설(why)은 열지 않는다 — 바로 아래 답 줄(cc-answer)이 같은 풀이를 한다(사용자 2026-12-04 6.58 카드 「이게 왜 같은 내용이
  //   위 아래로 똑같이 있지 이것도 짧은 구간 내 중복이잖아」 · 선택형 571 중 무작위 22 손 표본이 모두 같은 풀이). 고른 오답의 해설만 연다.
  card.querySelectorAll('.cc-why').forEach(function(w){ var k = Number(w.getAttribute('data-why')); w.hidden = !(k === j && k !== ans); });
  var v = card.querySelector('.cc-verdict');
  v.innerHTML = '<b>' + (ok ? '맞습니다' : '다릅니다 — 정답은 ' + '①②③④⑤'.charAt(ans)) + '</b>' +
    (conf === 0 && !ok ? ' · 확신했는데 다름 — 그 믿음이 오개념일 수 있으니 아래 해설부터 보세요' : conf === 2 && ok ? ' · 모른 채 맞힘 — 해설로 까닭을 확인해 두세요' : '');
  card.querySelector('.cc-reveal').hidden = false;
}
document.addEventListener('click', function(e){
  var t = e.target.closest && e.target.closest('.cc-opt, .cc-conf-b'); if(!t) return;
  var card = t.closest('.cc-choice'); if(!card) return;
  if(t.classList.contains('cc-conf-b')){ card.querySelectorAll('.cc-conf-b').forEach(function(b){ b.setAttribute('aria-pressed', b === t ? 'true' : 'false'); }); return; }
  ccChoicePick(card, Number(t.getAttribute('data-opt')));
});

// ---- pitfalls — 출처 있는 경고 콜아웃 (source 없는 항목은 데이터 검사가 막는다) ----
// 믿음 칸을 물음으로 — 상자마다 「…라고 믿기 쉽지만,」 상투구가 붙어 거슬렸다(사용자 2026-12-06 「모든게 라고 믿기 쉽지만, 얘가 붙어서 뭔가 불편한데」 → 제안 「물음표 꼴」 에 「ㄱ」).
//   존댓말 끝(입니다 · 습니다 · 됩니다 · 합니다 · 집니다)은 「…까요?」 로, 나머지(평서 「…다」 · 명사 끝)는 그대로 「?」 를 붙인다.
//   잰 값 2026-12-06: 4칸 함정 707개 끝 — 된다 89 · 입니다 47 · 습니다 39 · 됩니다 31 · 있다 24 · 것이다 23 …
//   못 보는 것: 「늘어납니다」 같은 다른 ㅂ니다 끝은 「늘어납니다?」 로 남는다(존댓말 물음으로 읽히긴 한다).
function pitBeliefAsk(b){
  var t = String(b || '').trim().replace(/[?？]\s*$/, '');
  var rules = [[/입니다$/, '일까요'], [/있습니다$/, '있을까요'], [/없습니다$/, '없을까요'], [/습니다$/, '을까요'], [/됩니다$/, '될까요'], [/합니다$/, '할까요'], [/집니다$/, '질까요']];
  for (var i = 0; i < rules.length; i++) { if (rules[i][0].test(t)) return t.replace(rules[i][0], rules[i][1]) + '?'; }
  return t + '?';
}
// owner = 이 함정을 품은 **절 또는 유도 카드** (위 renderComprehensionChecks 와 같은 규칙).
function renderPitfalls(pits, owner){
  if(arguments.length < 2) console.error('renderPitfalls: 주인(owner) 인자가 빠졌다 — 그 자리 함정만 사유가 빈손이 된다');
  if(!pits || !pits.length) return '';
  return '<div class="pitfall"><div class="pitfall-h">⚠ 여기서 잘 놓쳐요</div>' +
    pits.map(function(p){
      // 4칸(belief · refute · why · model, 2026-12-03 조사 lr_concept #27)이 넷 다 있으면 반박 구조 네 줄로, 없으면 지금처럼 note 한 덩어리.
      //   반박 칸 이름은 「실제로는」 — 「아니다」 이름 뒤에 데이터 첫 마디 「아닙니다.」가 겹쳐 읽혔다(12-04 「뭔가 왤캐 이상하지」, 966칸 중 98칸이 그 꼴). 겹친 첫 마디는 화면에서만 뗀다.
      // 함정 4칸을 이름표 없이 한 문단으로 잇는다(사용자 2026-12-04 「믿기 쉬운 말 이런거 자체가 뭔가 불편한거같아 문장이 아니라 왼쪽따로
      //   오른쪽 따로 느김이라 뭔가 매끄럽게 안흘러간다」). 「믿음을 물음으로?」 반박. (그렇게 믿는 건) 까닭. 바른 모형 — 12-06 상투구 「라고 믿기 쉽지만」 걷음.
      // 못 보는 것: 까닭이 「때문입니다」로 안 끝나면 머리말 없이 그대로 잇는다(965 중 101, 2026-12-04 잰 값).
      if(p.belief && p.refute && p.why && p.model){
        var pb = String(p.belief).trim().replace(/^「([\s\S]*)」$/, '$1').replace(/[.。]\s*$/, '');
        var pw = String(p.why).trim();
        return '<div class="pitfall-item pit4' + reviewClassOwned(p, 'item', owner) + '">'
          + '<p><b>「' + fmtText(pitBeliefAsk(pb)) + '」</b> ' + fmtText(String(p.refute)) + '</p>'
          + '<details class="pit-more"><summary>왜 그런지 · 자세히 보기</summary>'
          + '<p>' + fmtText(pw) + ' ' + fmtText(String(p.model)) + '</p></details></div>';
      }
      var noteRaw = String(p.note || '');
      var noteParts = noteRaw.split(/\n{2,}/);
      if(noteParts.length > 1){
        return '<div class="pitfall-item' + reviewClassOwned(p, 'item', owner) + '">'
          + '<p>' + fmtText(noteParts[0]) + '</p>'
          + '<details class="pit-more"><summary>자세히 보기</summary>'
          + noteParts.slice(1).map(function(part){ return '<p>' + fmtText(part) + '</p>'; }).join('')
          + '</details></div>';
      }
      return '<div class="pitfall-item' + reviewClassOwned(p, 'item', owner) + '">' + fmtText(p.note) + '</div>';
    }).join('') +
  '</div>';
}

// ---- lookup maps ----
var sectionById = {};
CH.theory.sections.forEach(function(s){ sectionById[s.id] = s; });
var formulaIndexById = {};
CH.derivation.formulas.forEach(function(f, i){ formulaIndexById[f.id] = i; });

// ---- (삭제됨 2026-08-01) 주제별 즉시 연결 칩 — 유도→문풀 / 문풀→연습문제 번호 링크 ----
//
// 사용자: *"유도에서 문풀 번호 눌러 이동하는 것, 문풀에서 연습문제 번호 눌러 이동하는 것이
// 크게 의미가 없는 것 같네. 일단 설계한 학습 절차는 순서대로 따라가는 거잖아 중간에 난입하는 게 아니라."*
//
// 설계된 순서가 **이론 → 유도 → 문풀 → 연습문제**라 이 칩들은 전부 **바로 다음 탭**을 가리켰다
// — 하단 `다음 →` 버튼과 중복이다. 내부 링크의 값은 **멀리 떨어진 것**으로 갈 때 생긴다
// (5장에서 3장 표로 되짚기). 인접 단계로 가는 링크는 잡음이고, 실측상 한 카드에 6개까지 늘어서
// (`Q1 Q3 Q7 Q8 Q12 Q14`) 어느 것도 눌리지 않았다.
//
// 반박(기록만): '주제별로 골라 푼다'는 동선은 실재한다. 다만 그것은 **연습문제 탭의 필터**가
// 할 일이지 문풀 카드가 링크로 할 일이 아니다. 필요해지면 필터로 되살린다 — 칩으로 되돌리지 말 것.
// 함께 지운 것: probsByFormula·practiceByFormula 역인덱스, gotoProblem·gotoPractice,
// `.rel-chip*` CSS, `.rel-chip` 클릭 핸들러 (모두 이 칩 전용이었다).

// ---- 점프 복귀 칩: 어디서 점프해 왔는지 기억했다가 한 번에 되돌아간다 ----
var jumpBackLabel = {recap:'자가점검', practice:'문제', example:'예제', derivation:'유도', formula:'공식', problems:'응용', textbook:'교재 문제', summary:'요약', theory:'이론', lo:'학습목표'};
function armJumpBack(fromPage){
  var btn = document.getElementById('jumpBack');
  btn.setAttribute('data-origin', fromPage);
  var lab = jumpBackLabel[fromPage] || '';
  // 조사는 마지막 글자의 받침으로 가른다 — 받침 없음 «로»(문풀·이론·문제·유도), 있음 «으로»(자가점검·요약·학습목표).
  var last = lab.charCodeAt(lab.length - 1);
  var batchim = last >= 0xAC00 && last <= 0xD7A3 && ((last - 0xAC00) % 28) !== 0;
  btn.textContent = '← ' + lab + (batchim ? '으로 돌아가기' : '로 돌아가기');
  btn.hidden = false;
}
// 점프 직전 뷰어 필터·탭·앵커 위치 스냅샷(2026-12-07 SYS-20261207-CP-BACK-RESTORE)
function captureJumpSnap(originEl){
  var anc = originEl && originEl.closest
    ? originEl.closest('.qcard[id], .checkpoint-card[id], #pfPanel, .recap-item[id], .theory-item[id], [id]')
    : null;
  var peeks = [];
  document.querySelectorAll('#theoryList .theory-item.pf-peek').forEach(function(el){
    var sid = el.getAttribute('data-sec');
    if(sid) peeks.push(sid);
  });
  return {
    page: currentPage,
    y: window.scrollY,
    anchorId: anc ? anc.id : '',
    anchorTop: anc ? Math.round(anc.getBoundingClientRect().top) : 120,
    checkpointOnly: typeof checkpointOnly !== 'undefined' && !!checkpointOnly,
    redoOnly: typeof redoOnly !== 'undefined' && !!redoOnly,
    pfOn: typeof pfOn !== 'undefined' && !!pfOn,
    pfReview: typeof pfReview !== 'undefined' && !!pfReview,
    pfPeeks: peeks
  };
}
function restoreJumpSnap(snap){
  if(!snap) return;
  if(typeof setCheckpointOnly === 'function'){
    setCheckpointOnly(!!snap.checkpointOnly);
  }
  if(typeof redoOnly !== 'undefined'){
    redoOnly = !!snap.redoOnly;
    if(typeof syncRedoTool === 'function') syncRedoTool();
  }
  if(typeof pfOn !== 'undefined' && snap.pfOn === pfOn){
    if(typeof pfReview !== 'undefined') pfReview = !!snap.pfReview;
    if(typeof pfClearPeek === 'function') pfClearPeek();
    (snap.pfPeeks || []).forEach(function(sid){
      var el = document.getElementById('theory-' + sid);
      if(el) el.classList.add('pf-peek');
    });
    if(typeof syncPf === 'function') syncPf();
  }
  if(snap.page && snap.page !== currentPage) showPage(snap.page);
  var anc = snap.anchorId ? document.getElementById(snap.anchorId) : null;
  readerReveal(anc);
  if(anc && anc.getBoundingClientRect().height > 0){
    var want = typeof snap.anchorTop === 'number' ? Math.max(40, Math.min((window.innerHeight || 800) - 60, snap.anchorTop)) : 120;
    window.scrollTo(0, Math.max(0, window.scrollY + anc.getBoundingClientRect().top - want));
    return true;
  }
  return false;
}
document.getElementById('jumpBack').addEventListener('click', function(){
  this.hidden = true;
  if(this.getAttribute('data-origin') === '__cross-chapter'){ window.history.back(); return; }
  if(samePageReturn){
    var snap = samePageReturn;
    if(!restoreJumpSnap(snap)) window.scrollTo(0, samePageReturn.y);
    samePageReturn = null;
    return;
  }
  showPage(this.getAttribute('data-origin') || 'recap');
});
// ---- 같은 장 안으로 점프해도 되돌아간다 (신설 2026-08-23, 사용자 지적) ----
// ★★ **왜 없었나 — 빠뜨린 인스턴스가 아니라 경로가 통째로 없었다.** 이 칩은 두 자리에서만
//   팔을 걷는다: 자가점검에서 탭을 옮길 때(`armJumpBack`)와 **다른 장**에서 딥링크로 들어와
//   페이지가 새로 뜰 때(`armCrossChapterBack`). 그런데 같은 장 링크(`[[ch13:sec-…]]`)의 href 는
//   **지금 이 문서**라 브라우저가 «문서 안 해시 이동» 으로 처리한다 — 로드가 없으니 둘 다 안 돈다.
// ★ 착지까지 여기서 한다. 대상이 **다른 탭**에 있으면 네이티브 해시 이동은 아무 일도 안 하기
//   때문이다(그 탭은 `.page` 가 안 켜져 레이아웃이 없다). 판정은 딥링크 진입과 같다 —
//   앵커 이름이 아니라 **DOM 위치**로 어느 탭인지 정한다.
var samePageReturn = null;
document.addEventListener('click', function(ev){
  var a = ev.target && ev.target.closest ? ev.target.closest('a.xlink') : null;
  if(!a) return;
  var url;
  try { url = new URL(a.getAttribute('href'), window.location.href); } catch(ignore) { return; }
  if(url.pathname !== window.location.pathname) return;   // 다른 장 — armCrossChapterBack 의 몫
  var target = url.hash ? document.getElementById(url.hash.slice(1)) : null;
  if(!target) return;                                     // 못 찾으면 브라우저에 맡긴다(빌드가 대상을 검사한다)
  ev.preventDefault();
  samePageReturn = captureJumpSnap(a);
  readerReveal(target);
  if(target.getBoundingClientRect().height === 0){
    if(typeof setCheckpointOnly === 'function' && typeof checkpointOnly !== 'undefined' && checkpointOnly) setCheckpointOnly(false);
    if(typeof redoOnly !== 'undefined' && redoOnly){ redoOnly = false; if(typeof syncRedoTool === 'function') syncRedoTool(); }
  }
  var host = target.closest('.page[data-page]');
  if(host && host.getAttribute('data-page') !== currentPage) showPage(host.getAttribute('data-page'));
  syncAnchorScrollOffset();
  target.scrollIntoView({block:'start'});
  var btn = document.getElementById('jumpBack');
  btn.setAttribute('data-origin', '__same-chapter');
  btn.textContent = '← 보던 자리로 돌아가기';
  btn.hidden = false;
});
// 체크포인트 카드 안의 절 역점프 칩 클릭 — 먼저 현재 필터·앵커를 스냅샷한 뒤 필터 해제 → 이론 탭 해당 절로 이동 + 돌아가기 무장.
document.addEventListener('click', function(ev){
  var chip = ev.target && ev.target.closest ? ev.target.closest('.cp-chip[data-cp-sec]') : null;
  if(!chip) return;
  var sid = chip.getAttribute('data-cp-sec');
  if(!sid) return;
  samePageReturn = captureJumpSnap(chip);
  if(typeof setCheckpointOnly === 'function' && typeof checkpointOnly !== 'undefined' && checkpointOnly){
    setCheckpointOnly(false);
  }
  if(typeof redoOnly !== 'undefined' && redoOnly){
    redoOnly = false;
    if(typeof syncRedoTool === 'function') syncRedoTool();
  }
  readerReveal(document.getElementById('theory-' + sid));
  if(currentPage !== 'theory') showPage('theory');
  var target = document.getElementById('theory-' + sid) || document.querySelector('#theoryList .theory-item[data-sec="' + sid + '"]');
  if(target){
    syncAnchorScrollOffset();
    target.scrollIntoView({block:'start'});
  }
  var btn = document.getElementById('jumpBack');
  if(btn){
    btn.setAttribute('data-origin', '__same-chapter');
    btn.textContent = '← 보던 자리로 돌아가기';
    btn.hidden = false;
  }
});
// 다른 챕터에서 복습 딥링크로 들어온 경우: 원래 챕터로 되돌아가는 칩을 띄운다.
function armCrossChapterBack(){
  var ref = document.referrer;
  if(!ref) return;
  var url; try { url = new URL(ref); } catch(ignore) { return; }
  if(url.origin !== window.location.origin) return;
  var m = /ch(\d{2})\.html$/.exec(url.pathname);
  var here = /ch(\d{2})\.html$/.exec(window.location.pathname);
  if(!m || (here && m[1] === here[1])) return;
  var btn = document.getElementById('jumpBack');
  btn.setAttribute('data-origin', '__cross-chapter');
  btn.textContent = '← ' + parseInt(m[1], 10) + '장으로 돌아가기';
  btn.hidden = false;
}

// ---- learning objectives (intro page) ----
// ★ `|| []` 를 지우지 말 것 (2026-07-28). keywords 는 선택 필드인데 여기만 가드가 없어서,
//   그 필드가 없는 챕터에서 TypeError 가 나고 **이 줄 아래 전부가 렌더되지 않았다** —
//   학습목표·이론·유도·문풀·연습문제가 통째로 빈 화면이 된다(동역학 ch12 실측).
//   바로 아래 learningObjectives 는 이미 가드돼 있었다. 회귀: test_viewer_survives_empty_collections.
// 키워드도 **저자가 쓴 텍스트**다 — esc() 로 그리면 `s_T` 같은 아래첨자가 날것으로 찍힌다
// (2026-07-28 동역학 ch12 실측). 등록부: test_authored_text_never_uses_esc 의 `kw`.
document.getElementById('kwRow').innerHTML = (CH.keywords || []).map(function(kw){
  return '<span class="kw">' + fmtText(kw) + '</span>';
}).join('');
// 시안 layoutPilot:"focus" — 용어 줄을 한 줄로 접고 「+N개」 단추로 편다(N = 첫 줄 밖으로 밀린 칩 수, 그린 뒤 잰다).
if(CH.layoutPilot === 'focus') (function(){
  var row = document.getElementById('kwRow');
  var chips = row.querySelectorAll('.kw');
  if(!chips.length) return;
  row.classList.add('kw-fold');
  var top0 = chips[0].offsetTop;
  var hidden = Array.prototype.filter.call(chips, function(c){ return c.offsetTop > top0 + 4; }).length;
  if(!hidden){ row.classList.remove('kw-fold'); return; }
  var btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'kw-more';
  btn.textContent = '+' + hidden + '개';
  btn.addEventListener('click', function(){
    var open = row.classList.toggle('open');
    btn.textContent = open ? '접기' : '+' + hidden + '개';
  });
  row.insertBefore(btn, chips[0]);
})();

// ---- 챕터 도입부 — 학습목표 앞에 큰 흐름을 먼저 준다 (2026-07-26 신설) ----
// 교재도 챕터 표지에 '이 장이 하는 일 / Prerequisite / 생략 가능한 절'을 준다(AGENTS 과목 개요 규칙).
// 데이터에 chapterIntro가 없으면 아무것도 그리지 않는다 — 기존 챕터가 깨지지 않게.
(function renderChapterIntro(){
  var el = document.getElementById('chIntro');
  var intro = CH.chapterIntro;
  if(!el || !intro) return;
  var rows = [
    ['이 장이 답하는 질문', intro.question],
    ['미리 알아야 할 것', intro.prerequisite],
    ['다음 장과의 연결', intro.nextLink]
  ].filter(function(r){ return r[1]; });
  if(!rows.length) return;
  // 「먼저 짚을 오해」(2026-12-03, 조사 lr_concept · sr_project) — 장을 열자마자 흔한 오해 한 줄을 정면으로 둔다.
  //   선택 칸이라 없으면 예전 그대로다. 한 줄 판정은 빌드 `chapter_intro_misconception_issues`.
  var mis = intro.misconception
    ? '<div class="ch-intro-row ch-intro-mis"><span class="ch-intro-k">먼저 짚을 오해</span>' +
      '<span class="ch-intro-v">' + fmtText(intro.misconception) + '</span></div>' : '';
  el.innerHTML = (intro.summary ? '<div class="ch-intro-sum">' + fmtText(intro.summary) + '</div>' : '') + mis +
    rows.map(function(r){
      return '<div class="ch-intro-row"><span class="ch-intro-k">' + esc(r[0]) + '</span>' +
             '<span class="ch-intro-v">' + fmtText(r[1]) + '</span></div>';
    }).join('') + prereqMapHtml(CH.prereqMap);
  el.hidden = false;
})();
// 선수 지도(2026-12-03, 조사 sr_project 25 · 상위 3) — 빌드가 장 JSON 의 내부 링크로 센 「이 장이 기대는 장 → 이 장 → 이 장을 쓰는 장」.
//   링크 수가 많은 순으로 앞 다섯만 보인다(한 줄에 읽히는 폭으로 고른 값). 저장소를 안 쓰는 정지 목록이라 「준비된 장」 판정은 없다.
//   못 보는 것: 링크가 곧 엄밀한 선수 관계는 아니다(본문 되짚기 링크도 센다).
function prereqMapHtml(m){
  var PREREQ_SHOW = 5;   // 함수 안에 둔다 — 위 도입부 IIFE 가 이 선언보다 먼저 돈다(var 는 끌어올려도 값은 아직 없다)
  if(!m || !((m.back || []).length || (m.fwd || []).length)) return '';
  function chips(list){
    return list.slice(0, PREREQ_SHOW).map(function(c){
      return '<a class="pq-chip" href="' + esc(c.href) + '">' + esc(c.label) + '<span class="pq-n" title="링크 수">' + c.n + '</span></a>';
    }).join('') + (list.length > PREREQ_SHOW ? '<span class="pq-more">외 ' + (list.length - PREREQ_SHOW) + '장</span>' : '');
  }
  return '<div class="ch-intro-row ch-prereq"><span class="ch-intro-k">선수 지도</span><span class="ch-intro-v pq-flow">' +
    ((m.back || []).length ? '<span class="pq-side">' + chips(m.back) + '</span>' : '<span class="pq-none">앞 장 링크 없음</span>') +
    '<span class="pq-arrow" aria-hidden="true">→</span><b class="pq-here">이 장</b><span class="pq-arrow" aria-hidden="true">→</span>' +
    ((m.fwd || []).length ? '<span class="pq-side">' + chips(m.fwd) + '</span>' : '<span class="pq-none">이 장을 쓰는 장 없음</span>') +
    '</span></div>';
}

document.getElementById('loList').innerHTML = (CH.learningObjectives || []).map(function(lo, i){
  return '<li class="lo-item"><span class="lo-num">' + (i+1) + '</span><span class="lo-text">' + fmtText(lo.statement) + '</span></li>';
}).join('');

// 내 질문 · 오답 기록 — 빌드가 과목 `질문-기록.md` 의 이 장 줄을 CH.questionLog 로 넣는다(검수 빌드에만).
(function(){
  var log = CH.questionLog || [];
  var box = document.getElementById('questionLog');
  if (!box || !log.length) return;
  document.getElementById('questionLogCount').textContent = '(' + log.length + ')';
  document.getElementById('questionLogList').innerHTML = log.map(function(q){
    var meta = [q.date, q.source, q.verdict].filter(Boolean).map(function(s){ return fmtText(s); }).join(' · ');
    return '<li class="ql-item"><div class="ql-meta">' + meta + (q.done ? ' · 다시 봄' : '') + '</div>' +
      '<div class="ql-q">' + fmtText(q.question || '') + '</div>' +
      (q.gist ? '<div class="ql-gist">' + fmtText(q.gist) + '</div>' : '') + '</li>';
  }).join('');
  box.hidden = false;
})();

// ---- theory (full list, own page; each section gets an anchor id) ----
// 삽화는 diagrams[].afterParagraph(1-based)가 가리키는 단락 바로 뒤에 끼워 넣는다.
// 앵커가 없거나 범위를 벗어나면 예전처럼 본문 끝에 붙는다.
// linked:false — 본문에 이미 같은 대상으로 가는 링크가 있는 경우. 링크만 죽이고
// 복습 삽화는 그대로 보여준다 (중복은 링크지 그림이 아니다).
// owner = 이 복습 항목을 품은 **절**. 복습 항목 자체는 사유를 적는 단위가 아니다
// (사유는 절 단위 한 줄 — 위 diagramNote 주석이 정본).
function renderReviewItem(ref, owner){
  // linked:false — 본문이 이미 같은 곳을 링크한 경우. 라벨 줄은 아예 그리지 않는다.
  // 라벨만 남기면 '계·주위·경계' 같은 이미 아는 용어가 반복되고, 링크가 아닌데 밑줄이 뜬다.
  var head = ref.linked === false
    ? ''
    : '<a class="review-prereq-link" href="' + esc(ref.href) + '">' +
        '<span>' + fmtText(ref.label) + '</span><span class="review-prereq-en">' + fmtText(ref.english) + '</span><span aria-hidden="true">→</span></a>';
  return '<div class="review-prereq-item">' + head + renderDiagrams(ref.diagrams, owner) + '</div>';
}
function renderReviewPrerequisites(refs, owner){
  if(!refs || !refs.length) return '';
  return '<div class="review-prereq"><div class="review-prereq-h">1장에서 먼저 복습</div>'
    + refs.map(function(ref){ return renderReviewItem(ref, owner); }).join('') + '</div>';
}
// ★ 절 번호는 **데이터가 아니라 순서**에서 온다 (2026-08-02, 사용자 결정).
//   지금까지 본문은 `§1.3의 발상이…` 처럼 **교재 절 번호**로 앞 절을 가리키면서
//   정작 절 제목에는 번호가 없었다 — 독자는 그 §1.3 이 화면 어디인지 알 수 없다
//   (사용자: *"소주제에 절 표현 안해놨으면서 §1.3의 발상이 … 이렇게 표현하는게 너무 꼴받는데"*).
//   heading 에 `3절` 을 **박아 두는** 길도 있지만, 절을 재배열할 때마다 전부 손으로 고쳐야 하고
//   한 번만 빠뜨리면 화면 번호와 실제 순서가 어긋난다. 그래서 렌더 시점에 index 로 매긴다 —
//   `reorder_sections.py` 로 순서를 바꿔도 자동으로 맞는다.
//   본문 링크 쪽 라벨(`[[ch01:sec-linear|4절 선형 ODE]]`)의 숫자는 빌드가 검사한다
//   (`theory_link_number_issues`) — 두 자가 갈라지는 것을 기계가 막는 자리다.
// `theory.sectionNumbers: false` 인 장은 절 번호를 안 붙인다 — 제목 자체가 순서를 말하는 장(「1주차 …」).
//   빌드 `theory_link_number_issues` 도 그 장으로 가는 `N절` 라벨을 막는다.
function theoryNumbered(){ return CH.theory.sectionNumbers !== false; }
function theorySectionNo(id){
  if(!theoryNumbered()) return null;
  for(var i = 0; i < CH.theory.sections.length; i++){
    if(CH.theory.sections[i].id === id) return i + 1;
  }
  return null;
}
// ★ 장별 요약 절은 **이론 절로 저장하고 화면만 「05 요약」 탭으로 보낸다** (2026-08-26).
//   왜 새 컬렉션을 안 만들었는지는 `data-page="summary"` 마크업 위 주석이 정본이다.
//   ★ 번호를 안 붙인다 — 절 번호는 이론 탭 안의 순서를 가리키는 말인데 이 절은 그 탭에 없다.
//     `theorySectionNo` 는 그대로 전체 순서로 센다(빌드 `theory_link_number_issues` 와 같은 셈법).
//     요약이 **맨 마지막**이라는 것을 빌드가 보장하므로 두 자가 갈라질 자리가 없다.
function isChapterSummary(s){ return !!(s && s.chapterSummary); }
function theoryBodySections(){
  return CH.theory.sections.filter(function(s){ return !isChapterSummary(s); });
}
function summarySections(){ return CH.theory.sections.filter(isChapterSummary); }
function theoryHeadingHtml(s){
  var n = isChapterSummary(s) ? null : theorySectionNo(s.id);
  return (n ? n + '절 ' : '') + fmtText(s.heading);
}
function renderDetailBody(s){
  return String(s.detailContent || '').split(/\n{2,}/).map(function(p){
    var t = p.trim();
    return t ? fmtBlock(t) : '';
  }).join('');
}
function renderTheoryBody(s){
  var paras = String(s.content).split(/\n{2,}/);
  var byAnchor = {}, defByAnchor = {}, tail = [];
  // 절 통합 뒤에도 기존 북마크는 원래 소주제 자리로 돌아온다.
  var legacyByAnchor = {};
  (s.legacyAnchors || []).forEach(function(a){
    if(a && typeof a.id === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(a.id) && a.afterParagraph >= 1 && a.afterParagraph <= paras.length){
      (legacyByAnchor[a.afterParagraph] = legacyByAnchor[a.afterParagraph] || []).push(a.id);
    }
  });
  (s.diagrams || []).forEach(function(dg){
    var a = dg.afterParagraph;
    if(a >= 1 && a <= paras.length){ (byAnchor[a] = byAnchor[a] || []).push(dg); }
    else { tail.push(dg); }
  });
  (s.definitions || []).forEach(function(def){
    var a = def.afterParagraph;
    if(a >= 1 && a <= paras.length){ (defByAnchor[a] = defByAnchor[a] || []).push(def); }
  });
  // 복습 링크: afterParagraph가 있으면 해당 단락 뒤에 인라인, 없으면 절 상단 블록(기존 동작).
  var reviewByAnchor = {}, reviewTop = [];
  (s.reviewPrerequisites || []).forEach(function(ref){
    var a = ref.afterParagraph;
    if(a >= 1 && a <= paras.length){ (reviewByAnchor[a] = reviewByAnchor[a] || []).push(ref); }
    else { reviewTop.push(ref); }
  });
  // ★ 이해도 체크는 **절 끝에만** 둔다 (2026-08-01 — 2026-07-28의 '흐름 안' 결정을 되돌림).
  //   사용자: *"떠올리기 맨 아래로 내리자. 열역학 보다보니까 느낀게 화면 중앙보단
  //   다 끝나고 복습 차원으로 다시 보는게 더 적절한 것 같네."*
  //
  //   되돌린 것이므로 **왜 넣었었는지**를 남긴다: 07-28의 근거는 *"카드 끝에 모아 두면
  //   바로 아래가 '다음' 버튼이라 「귀찮은데 걍 다음 가자」가 된다"* 였다. 그 걱정 자체는
  //   여전히 타당하지만, **읽는 흐름이 끊기는 비용이 더 크다는 것이 실사용에서 드러났다** —
  //   개념을 막 읽은 직후에는 아직 떠올릴 것이 쌓이지 않아 복습이 되지 않는다.
  //
  //   ※ 데이터의 `afterParagraph`·`afterStep` 필드는 **지우지 않는다.** 되돌릴 때 필요하고,
  //     콘텐츠 삭제는 빨강이다. 렌더에서 그 값을 안 볼 뿐이다.
  var html = renderReviewPrerequisites(reviewTop, s);
  var pieces = paras.map(function(p, i){
    var h = (legacyByAnchor[i + 1] || []).map(function(id){
      return '<span class="def-anchor section-legacy-anchor" id="theory-' + esc(id) + '"></span>';
    }).join('');
    if(defByAnchor[i + 1]){
      h += defByAnchor[i + 1].map(function(def){
        return '<span class="def-anchor" id="' + esc(s.id + '-' + def.id) + '"></span>';
      }).join('');
    }
    h += reviewParaBlock(s, 'content', i, p);
    if(reviewByAnchor[i + 1]) h += '<div class="review-prereq review-prereq-inline">' + reviewByAnchor[i + 1].map(function(ref){ return renderReviewItem(ref, s); }).join('') + '</div>';
    return h;
  });
  // 짚어 보기 단계가 맡은 단락(빌드가 `fromText`·`toText` 에서 푼 `_paragraphs`)은 본문 흐름에서 빼
  // 그 삽화 상자 안으로 옮긴다 — 그림과 설명이 한 몸으로 넘어가야 스크롤 왕복이 없다(2026-09-14 사용자).
  var claimed = {};
  (s.diagrams || []).forEach(function(dg){
    if(!dg.spotlight) return;
    dg._spotHtml = [];
    dg.spotlight.forEach(function(st, k){
      (st._paragraphs || []).forEach(function(n){
        if(n < 1 || n > paras.length || claimed[n]) return;
        claimed[n] = true;
        dg._spotHtml[k] = (dg._spotHtml[k] || '') + pieces[n - 1] + (byAnchor[n] ? renderDiagrams(byAnchor[n], s) : '');
      });
    });
  });
  // 유도 카드 끼우기(2026-11-23, 사용자 「유도가 저리 떨어져있으면 오히려 학습에 방해」 → 「제안대로」) — 빌드가 본문 조각(앵커 글)에서 푼
  //   afterParagraph 가 있는 유도는 그 단락 바로 뒤 자리표에 그린다(renderSectionFlows 가 채운다). 없으면 절 끝 유도 칸.
  var derivAt = {};
  if(typeof hiddenPages === 'undefined' || hiddenPages.indexOf('derivation') < 0) ((CH.derivation && CH.derivation.formulas) || []).forEach(function(f){
    if(f && f.sectionRef === s.id && f.afterParagraph >= 1 && f.afterParagraph <= paras.length && isDerivCard(f))
      (derivAt[f.afterParagraph] = derivAt[f.afterParagraph] || []).push(f);
  });
  // 납작한 삽화 + 바로 뒤 짧은 식 한 줄은 넓은 화면에서 좌우로 놓는다(2026-11-23 사용자 「굳이 2줄로 잡아먹어야 하려나 · 왼쪽 삽화 오른쪽 공식 ·
  //   쓸데없이 세로 늘어나게 하는 느낌이야 빈공간 만들고」). 문턱: 삽화 하나 · 짚어 보기/움직임 없음 · viewBox 가로/세로 ≥ 3(그 아래는
  //   좌우로 두면 그림이 너무 작아진다) · 다음 단락이 식 한 줄이고 가로 표시 폭 ≤ 28 글자. 좁은 화면(< 900px)은 CSS 가 위아래로 되돌린다.
  //   못 보는 것: 그림 안 빈 여백 — viewBox 가 내용보다 넓으면 좌우 배치에서 그림이 그만큼 작아진다.
  var pairSkip = {};
  function pairableFig(list){
    if(!list || list.length !== 1 || list[0].spotlight || list[0].motion) return false;
    var m = /viewBox=['"]\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(list[0].svg || '');
    return !!m && (+m[1]) / (+m[2]) >= 3;
  }
  function shortMathPara(p){
    var ls = String(p || '').split('\n').filter(function(l){ return l.trim(); });
    var m = ls.length === 1 && /^\s*\\\(((?:(?!\\\)).)*)\\\)\s*$/.exec(ls[0]);
    return !!m && eqDisplayWidth(m[1]) <= 28;
  }
  // 삽화 하나 + 바로 뒤 글 단락(식 · 표 · 블록 없이)은 넓은 화면에서 왼쪽 글 · 오른쪽 삽화로(2026-11-24 사용자 「이렇게 크게 그렸어야
  //   했나 · 좌측 설명 우측 삽화 공간 안됐나 · 크기 약간 줄이고」 · 「기존에 한 줄씩 차지하던거 따라가지마 · 일반 교재처럼 삽화+텍스트
  //   섞여도 상관없지」). 문턱: 삽화 하나 · 짚어 보기/움직임 없음 · 가로/세로 < 3(납작한 것은 위 fig-eq-pair 몫) · 글 단락 보이는 글자
  //   ≤ 420(고른 값 — 삽화 칸 높이를 크게 넘지 않는 분량). 그림 글자가 12px 밑이면 fitFigEqPairs 가 위아래로 되돌린다.
  //   이미지 삽화(교재 그림 · renderLecFigure)도 같은 짝에 든다(사용자 2026-11-24 「이거 이정도면 좌우로 했어도 되지 않았나」 — 유체 5장
  //   그림 5-15(a)). 한 장짜리만: 영상 · 여러 칸 panels · 옆 그림(side, 이미 산문 곁) · 「볼 곳」 목록(그림 곁 칸을 따로 쓴다)은 뺀다.
  //   화소 크기가 데이터에 있으면 가로/세로 < 3 을 여기서, 없으면 fitFigEqPairs 가 로드 뒤 naturalWidth/Height 로 잰다.
  function textFig(list){
    if(!list || list.length !== 1 || list[0].spotlight || list[0].motion) return false;
    var d = list[0];
    if(d.video || d.widget) return false;
    if(d.image || d.panels){
      if((d.panels || []).length > 1 || !d.image || d.layout === 'side' || (d.points || []).filter(Boolean).length) return false;
      var iw = +d.width || 0, ih = +d.height || 0;
      return !(iw && ih) || iw / ih < 3;
    }
    var m = /viewBox=['"]\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(list[0].svg || '');
    return !!m && (+m[1]) / (+m[2]) < 3;
  }
  function textPara(p){
    var ls = String(p || '').split('\n').filter(function(l){ return l.trim(); });
    if(!ls.length) return false;
    // 머리말 단락(굵은 한 줄 — lead-label)은 짝 글이 못 된다 — clear:both 라 떠 있는 그림 밑으로 내려가 곁이 통째로 빈다
    //   (2026-11-27 기공 ch19 그림 19.4 · 짝 글이 다음 소제목 「동심압출 — 층을 겹쳐 한 번에」 한 줄뿐이었다).
    if(ls.length === 1 && /^\s*\*\*[^*]+\*\*\s*$/.test(ls[0])) return false;
    if(ls.some(function(l){ return /^\s*(:::|\||!\[|#|\$\$|\\\[)/.test(l) || /^\s*\\\((?:(?!\\\)).)*\\\)\s*$/.test(l); })) return false;
    return ls.join(' ').replace(/\\\((?:(?!\\\)).)*\\\)/g, 'xxxx').length <= LECFIG_PULL_CHARS;
  }
  // 오른쪽에 띄울 교재 그림(lecfigPullable)은 앞 산문 단락의 첫머리로 끌어올려 띄운다 — 그 소제목의 산문이 왼쪽에서 그림 곁으로 흐르고
  //   「그림에서 볼 곳」은 그림 바로 아래(그림 폭 안)에 선다(2026-11-27 사용자 ch19 그림 19.5 「삽화 우측으로 밀고 볼 곳 아래로 설명 내리고
  //   위쪽의 산문 설명을 좌측으로 했어도되지 않았나」 · 그림 19.4 「중앙 빈공간으로 텍스트 밀어넣던」). 앞 산문이 없고 「볼 곳」이 있는 그림은
  //   뒤 단락이 산문일 때만 제자리에서 띄운다(볼 곳 옆 칸 꼴은 아래 칸이 비었다). 곁이 결국 비면 arrangeLecFigs 가 가운데로 거둔다.
  var pullAt = {}, sideAt = {}, pulled = {};
  Object.keys(byAnchor).forEach(function(k){
    var a = +k, list = byAnchor[a], d = list.length === 1 && list[0];
    if(!d || claimed[a] || !lecfigPullable(d)) return;
    var st = lecfigPullStart(paras, a, function(j){
      return !claimed[j + 1] && !byAnchor[j] && !derivAt[j] && (j === a - 1 || (!byAnchor[j + 1] && !derivAt[j + 1]));
    });
    var side = Object.assign({}, d, {layout: 'side', displayWidth: lecfigSideWidth(Math.round(Number(d.displayWidth) || 0), d.minWidth), _wideW: Math.round(Number(d.displayWidth) || 0)});
    if(st >= 0) pullAt[st] = renderDiagrams([side], s);
    else if((d.points || []).filter(Boolean).length && a < paras.length && !claimed[a + 1] && !byAnchor[a + 1] && !derivAt[a] && textPara(paras[a])) sideAt[a] = renderDiagrams([side], s);
    else return;
    pulled[a] = true;
  });
  paras.forEach(function(p, i){
    if(claimed[i + 1] || pairSkip[i + 1]) return;
    if(pullAt[i]) html += pullAt[i];
    html += pieces[i];
    if(pulled[i + 1]){
      if(sideAt[i + 1]) html += sideAt[i + 1];
    } else if(byAnchor[i + 1] && i + 1 < paras.length && !claimed[i + 2] && !byAnchor[i + 2] && !derivAt[i + 1] && !derivAt[i + 2] && textFig(byAnchor[i + 1]) && textPara(paras[i + 1])){
      var pf = byAnchor[i + 1][0].image ? [Object.assign({}, byAnchor[i + 1][0], {_pair: true})] : byAnchor[i + 1];
      // 그림이 앞이다 — 떠 있는 그림(CSS .fig-text-pair 주석)은 뒤 글이 곁으로 흐르려면 DOM 에서 먼저 와야 한다. 좁은 화면은 위아래 그대로.
      var vbm = !pf[0].image && /viewBox=['"]\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)/.exec(pf[0].svg || '');   // 좁은 화면 상한(CSS --vb-w 주석)
      html += '<div class="fig-text-pair"' + (vbm ? ' style="--vb-w:' + (Math.round(+vbm[1]) + 10) + 'px"' : '') + '>' + renderDiagrams(pf, s) + '<div class="fig-text-side">' + pieces[i + 1] + '</div></div>';
      pairSkip[i + 2] = true;
      return;
    }
    if(!pulled[i + 1] && byAnchor[i + 1] && i + 1 < paras.length && !claimed[i + 2] && !byAnchor[i + 2] && !derivAt[i + 1] && !derivAt[i + 2] && pairableFig(byAnchor[i + 1]) && shortMathPara(paras[i + 1])){
      // 식이 앞(왼쪽) · 그림이 뒤(오른쪽) — 글-그림 짝(글 왼쪽 · 그림 오른쪽)과 같은 방향. 사용자 2026-11-24 유체 6장 ΣF = d(mV)/dt 「주요 공식은 좌측이 맞을 듯」.
      html += '<div class="fig-eq-pair">' + pieces[i + 1] + renderDiagrams(byAnchor[i + 1], s) + '</div>';
      pairSkip[i + 2] = true;
      return;
    }
    if(!pulled[i + 1] && byAnchor[i + 1]) html += renderDiagrams(byAnchor[i + 1], s);
    if(derivAt[i + 1]) html += derivAt[i + 1].map(function(f){
      return '<div class="sec-flow-part sec-flow-deriv deriv-inline"><div class="deriv-host" id="formula-' + esc(f.id) + '" data-fid="' + esc(f.id) + '"></div></div>';
    }).join('');
  });
  return html + renderDiagrams(tail, s);
}
// 교재 절 표지 — sourceRef 에서 주교재(첫 인용의 책)의 「§N.M」만 뽑는다(SYS-20261103-BOOK-SECTION-MARKERS).
// 문장 · 쪽 · 도구 경로는 여전히 안 띄운다(2026-07-26 판정 유지) — 교재를 옆에 둔 독자가 따라갈 절 번호만.
// 주교재 이름 = 글 전체에서 첫 § 앞에 나온 로마자 낱말들(「표준 규약 · 표준 규약」처럼 저자가 여럿이어도 한 책).
// 조각(` · ` · `;`)마다 § 앞 첫 로마자 낱말이 그 이름에 있으면 주교재, 없으면 다른 책이다.
// 낱말이 없거나 Eq · Fig 같은 꼬리면 앞 조각의 책을 잇는다. 못 보는 것: 첫 인용이 부교재인 sourceRef.
var BOOK_SEC_TAILS = /^(Eq|Eqs|Fig|Figs|Example|Examples|Table|Problem|Problems|Theorem|Theorems|printed|p|pp|Ch|Chapter|Sec|Section|ed|th|and|Part|PDF)$/i;
function bookSecWords(text){
  return (text.replace(/\([^)]*\)/g, '').match(/[A-Za-z][A-Za-z'\-]+/g) || [])
    .filter(function(w){ return !BOOK_SEC_TAILS.test(w); });
}
function bookSectionMarks(ref){
  if(!ref || String(ref).indexOf('§') < 0) return [];
  var text = String(ref), last = true, out = [];
  var main = bookSecWords(text.slice(0, text.indexOf('§')));
  text.split(/\s+·\s+|;\s*/).forEach(function(seg){
    var i = seg.indexOf('§');
    var word = bookSecWords(i < 0 ? seg : seg.slice(0, i))[0] || null;
    var isMain;
    if(!word) isMain = last;
    else isMain = main.indexOf(word) >= 0;
    last = isMain;
    if(!isMain) return;
    (seg.match(/§\s*\d+(?:[.\-]\d+)*/g) || []).forEach(function(m){
      var n = m.replace(/§\s*/, '');
      if(out.indexOf(n) < 0) out.push(n);
    });
  });
  return bookSecMerge(out);
}
// 범위 표지 정리 — 「12.8.1-12.8.6」 을 시작 · 끝 절로 읽고, 그 범위 안에 드는 낱 절(12.8.1 · 12.8.2 …)과 다른 범위는 지운다.
//   범위 끝이 짧게 적혀도(12.8.1-6) 앞자리를 시작에서 빌려 온다. 결과는 교재를 넘기는 순서(오름차순)이고 범위는 「~」 로 적는다.
//   못 보는 것: 장이 다른 범위(12.8-13.2)는 장 단위 비교라 그대로 둔다 · 겹치기만 하는 두 범위는 합치지 않고 둘 다 남긴다.
function bookSecMerge(marks){
  function parts(t){ return t.split(/[.\-]/).map(Number); }
  function cmp(x, y){
    for(var k = 0; k < Math.max(x.length, y.length); k++){ var d = (x[k] || 0) - (y[k] || 0); if(d) return d; }
    return x.length - y.length;
  }
  var items = marks.map(function(m){
    var h = m.split('-');
    // 점이 있는 앞쪽 + 하이픈 = 범위(12.8.1-12.8.6 · 12.8.1-6). 점 없는 「7-5」 는 한글 판의 장-절 표기라 낱 절 그대로
    if(h.length !== 2 || h[0].indexOf('.') < 0) return {st: parts(m), en: parts(m), range: false, raw: m};
    var st = parts(h[0]), tail = parts(h[1]);
    // 끝이 짧아도 장 번호로 시작하면(12.5.5-12.7) 온 번호다 — 앞자리를 빌리는 건 12.8.1-6 처럼 장 번호와 다를 때만
    var en = tail.length < st.length && tail[0] !== st[0] ? st.slice(0, st.length - tail.length).concat(tail) : tail;
    return {st: st, en: en, range: cmp(st, en) !== 0, raw: m};
  });
  var uniq = [];
  items.forEach(function(a){ if(!uniq.some(function(u){ return cmp(u.st, a.st) === 0 && cmp(u.en, a.en) === 0; })) uniq.push(a); });
  var kept = uniq.filter(function(a){ return !uniq.some(function(r){ return r !== a && r.range && cmp(r.st, a.st) <= 0 && cmp(a.en, r.en) <= 0; }); });
  kept.sort(function(a, b){ return cmp(a.st, b.st) || cmp(a.en, b.en); });
  return kept.map(function(a){ return a.range ? a.st.join('.') + '~' + a.en.join('.') : a.raw; });
}
function bookSecHtml(ref){
  var marks = bookSectionMarks(ref);
  if(!marks.length) return '';
  var more = marks.length > 4 ? ' 외 ' + (marks.length - 4) + '곳' : '';
  return '<span class="book-sec">교재 ' + esc(marks.slice(0, 4).join(' · ')) + '절' + more + '</span>';
}
// 절별 수행 예제. 학생이 배치하고 확인하기 전에는 해설 노드를 만들지 않는다.
function taskHost(s){
  return s.activity ? '<section class="do-task" id="do-'+esc(s.id)+'" data-sid="'+esc(s.id)+'" aria-label="직접 해보기"></section>' : '';
}
function buildTask(host){
  var d=host._task || sectionById[host.dataset.sid].activity;
  if(!d || host.firstChild) return;
  var draw=d.kind==='G', order=d.kind==='S';
  var mode=draw?d.title:order?'순서 조립':d.kind==='C'?'판단과 근거 연결':'조건에 맞게 배치';
  host.innerHTML='<div class="do-h"><b>직접 해보기</b><span></span><strong></strong></div>'+
    '<p class="do-ask"></p><div class="do-desk"></div>'+
    '<div class="do-bottom"><button type="button" class="do-hint">힌트</button><button type="button" class="do-reset">다시 하기</button><button type="button" class="do-check">확인</button></div>'+
    '<div class="do-info" role="status" aria-live="polite"></div>';
  var q=function(sel){return host.querySelector(sel);}, desk=q('.do-desk'), score=q('.do-h strong'),info=q('.do-info');
  var check=q('.do-check'),hint=q('.do-hint'),again=q('.do-reset');
  q('.do-h span').textContent=mode;
  q('.do-ask').innerHTML=fmtOne(d.ask);
  var done=false, reset;
  function note(t,tone){info.innerHTML=fmtOne(t);info.dataset.tone=tone||'';}
  function finish(){
    done=true;
    host.classList.add('is-correct');
    score.textContent='완료 ✓';
    note(d.why,'ok');
    check.hidden=hint.hidden=true;
    again.focus({preventScroll:true});
    if(host._complete)host._complete();
  }
  function button(cls,txt){
    var b=document.createElement('button');
    b.type='button';b.className=cls;b.innerHTML=fmtOne(txt);return b;
  }
  function start(){
    done=false;
    host.classList.remove('is-correct');
    check.hidden=hint.hidden=false;
    if(host._clear)host._clear();
    note('');reset();
  }
  again.onclick=start;
  if(!draw){
    var labels=order?['첫 단계','두 번째','마지막']:d.slots;
    var n=labels.length, assigned, cursor, slots, bank, items, marked;
    hint.onclick=function(){note(d.hint);};
    var update=function(){
      var count=assigned.filter(function(x){return x!==null;}).length;
      score.textContent=count+' / '+n;
      check.disabled=count<n;
      slots.forEach(function(el,i){
        var val=assigned[i];
        el.classList.toggle('is-focus',!done && i===cursor);
        el.classList.toggle('is-set',val!==null);
        el.classList.toggle('is-miss',!!marked && marked[i]);
        el.lastChild.innerHTML=val===null?(i===cursor?'여기에 놓기':'선택'):fmtOne(d.tiles[val]);
        el.setAttribute('aria-pressed',String(!done && i===cursor));
        el.disabled=done;
      });
      items.forEach(function(el){
        el.disabled=done || assigned.includes(+el.dataset.piece);
        el.draggable=!el.disabled;
      });
    };
    function place(piece,i){
      if(done || i<0 || !Number.isInteger(piece) || !(piece in d.tiles))return;
      var prev=assigned.indexOf(piece);
      if(prev>=0)assigned[prev]=null;
      assigned[i]=piece;
      cursor=assigned.indexOf(null);marked=null;note('');
      update();
      if(cursor<0)check.focus({preventScroll:true});
    }
    check.onclick=function(){
      if(done||assigned.includes(null))return;
      marked=assigned.map(function(x,i){return x!==i;});
      if(d.exchange && assigned[0]===1 && assigned[1]===0)marked[0]=marked[1]=false;
      var wrong=marked.indexOf(true);
      if(wrong<0){finish();cursor=-1;update();return;}
      cursor=wrong;
      var msg=order?'앞 단계에서 준비한 것으로 다음 동작을 할 수 있는지 살펴보세요.':
        d.kind==='C'?(wrong?'판단을 뒷받침하는 근거를 다시 살펴보세요.':'주어진 조건에서 내린 판단을 다시 살펴보세요.'):
        '‘'+labels[wrong]+'’에 놓은 카드를 다시 살펴보세요.';
      note(msg+' '+d.hint,'retry');
      update();slots[wrong].focus({preventScroll:true});
    };
    reset=function(){
      desk.innerHTML='<p class="do-tip"></p><div class="do-slots"></div><div class="do-bank"></div>';
      q('.do-tip').textContent=(order?'동작을 차례로':'자리를 고르고 카드를')+' 누르거나 끌어 놓으세요. 놓은 카드를 누르면 돌아갑니다.';
      assigned=labels.map(function(){return null;});cursor=0;marked=null;
      bank=q('.do-bank');slots=labels.map(function(t,i){
        var el=button('do-slot',''),label=document.createElement('span');
        label.innerHTML=(i+1)+'  '+fmtOne(t);
        el.append(label,document.createElement('b'));
        el.onclick=function(){
          if(done)return;
          assigned[i]=null;cursor=i;marked=null;note('');update();
        };
        el.ondragover=function(ev){if(!done)ev.preventDefault();};
        el.ondrop=function(ev){
          ev.preventDefault();var key=ev.dataTransfer.getData('text/plain');
          if(key.startsWith(host.id+':'))place(Number(key.slice(host.id.length+1)),i);
        };
        q('.do-slots').append(el);return el;
      });
      var choices=d.tiles.map(function(_,j){return j;});
      for(var j=choices.length-1;j>0;j--){
        var k=Math.floor(Math.random()*(j+1)), tmp=choices[j];choices[j]=choices[k];choices[k]=tmp;
      }
      items=choices.map(function(j){
        var el=button('do-tile',d.tiles[j]);el.dataset.piece=j;
        el.onclick=function(){
          if(cursor<0){note('바꿀 자리를 먼저 눌러 주세요.');return;}
          place(j,cursor);
        };
        el.ondragstart=function(ev){ev.dataTransfer.setData('text/plain',host.id+':'+j);};
        bank.append(el);return el;
      });update();
    };
  } else {
    var i;
    reset=function(){
      i=0;
      // 도형은 격자 칸에 저장한다. 학생이 보는 값은 모두 표시 원점을 기준으로 한다.
      var ox=d.ox||0,oy=d.oy||0,top=d.height||5,dy=230/top;
      var axes=[d.x,d.y].map(function(t){return t.replace(/[→↑]/g,'').trim();});
      desk.innerHTML='<div class="do-grid"><svg viewBox="0 0 452 318" role="img"></svg></div><p class="do-step"></p><div class="do-input"></div>';
      var svg=q('svg'), inputs=axes.map(function(name,index){
        var label=document.createElement('label'),field=document.createElement('input');
        label.textContent=name+' ';
        field.type='number';field.step='1';
        field.min=index?-oy:-ox;field.max=index?top-oy:8-ox;
        if(+field.min>=0)field.inputMode='numeric';
        label.append(field);q('.do-input').append(label);return field;
      });
      function limits(){return axes.map(function(title,j){return title+' '+inputs[j].min+'부터 '+inputs[j].max+'까지';}).join(', ');}
      svg.setAttribute('aria-label',d.title+' · '+limits());
      function X(x){return 40+46*x;}
      function Y(y){return 266-dy*y;}
      function dot(x,y,c){return '<circle cx="'+X(x)+'" cy="'+Y(y)+'" r="6" fill="'+c+'" stroke="#fff" stroke-width="2"/>';}
      function txt(x,y,v){return '<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="#26415a" font-weight="600" font-size="14" stroke="#fff" stroke-width="3" paint-order="stroke">'+esc(String(v))+'</text>';}
      function line(x,y,u,v,c,w,dash){
        return '<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+c+'" stroke-width="'+w+'"'+(dash?' stroke-dasharray="5 4"':'')+'/>';
      }
      function seg(x,y,u,v,c,kind){
        var t=line(X(x),Y(y),X(u),Y(v),c,kind==='bar'?9:kind==='dash'?1.8:3,kind==='dash');
        if(kind==='arrow'){
          var deg=Math.atan2((y-v)*dy,(u-x)*46)*180/Math.PI;
          t+='<path fill="'+c+'" transform="translate('+X(u)+' '+Y(v)+') rotate('+deg+')" d="M 0 0 L -13 -6 L -13 6 Z"/>';
        }
        return t;
      }
      function repaint(){
        var t='',j;
        for(j=0;j<=8;j++)t+=line(X(j),22,X(j),274,j!==ox?'#d6e2ee':'#597187',1.2)+txt(X(j),293,j-ox);
        for(j=0;j<=top;j++)t+=line(32,Y(j),423,Y(j),j!==oy?'#d6e2ee':'#597187',1.2)+txt(17,Y(j)+5,j-oy);
        t+=txt(225,313,d.x)+txt(226,15,d.y);
        d.lines.forEach(function(z){t+=seg(z[0],z[1],z[2],z[3],z[5]||'#395771',z[4]);});
        d.labels.forEach(function(z){t+=txt(X(z[0]),Y(z[1])+4,z[2]);});
        for(j=0;j<i;j++){
          var v=d.steps[j],col=j%2?'#a9430a':'#006b62';
          if(v.length>4)t+=seg(v[4],v[5],v[0],v[1],col,v[6]);
          if(v[6]!=='arrow')t+=dot(v[0],v[1],col);
        }
        var step=!done && d.steps[i],arrow=step && step[6]==='arrow';
        if(arrow){
          t+='<circle class="do-tail" cx="'+X(step[4])+'" cy="'+Y(step[5])+'" r="8" fill="#fff" stroke="#087568" stroke-width="3"/>';
        }
        svg.innerHTML=t;
        q('.do-step').textContent=done?'작도 완료':step[2]+(arrow?' 빈 고리 ('+(step[4]-ox)+', '+(step[5]-oy)+')에서 출발합니다. 끝점만 찍으세요.':'');
        score.textContent=done?'완료 ✓':(i+1)+' / '+d.steps.length;
        q('.do-input').hidden=done;
        inputs[0].value=inputs[1].value='';
      }
      function attempt(x,y){
        if(done)return;
        if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>8||y<0||y>top){
          note(limits()+'. 범위 안의 정수 좌표를 입력하세요.','retry');return;
        }
        var z=d.steps[i];
        if(z[6]==='arrow' && x===z[4] && y===z[5]){
          note('여기가 출발점입니다. 화살표 끝이 닿을 곳을 찍으세요.');return;
        }
        if(z[0]!==x||z[1]!==y){
          note('('+(x-ox)+', '+(y-oy)+')  '+(x===z[0]?axes[1]+' 값을':y===z[1]?axes[0]+' 값을':'위치를')+' 다시 보세요. '+z[3],'retry');return;
        }
        i++;note('좋아요. 다음 위치를 표시하세요.','ok');
        if(i===d.steps.length)finish();
        repaint();
      }
      hint.onclick=function(){if(!done)note(d.steps[i][3]);};
      check.textContent='찍기';check.disabled=false;
      check.onclick=function(){attempt(inputs[0].valueAsNumber+ox,inputs[1].valueAsNumber+oy);};
      desk.onkeydown=function(ev){if(ev.key==='Enter' && ev.target.tagName==='INPUT'){ev.preventDefault();ev.stopPropagation();check.click();if(!done)inputs[0].focus();}};
      svg.onclick=function(ev){
        var p=svg.createSVGPoint();p.x=ev.clientX;p.y=ev.clientY;
        var z=p.matrixTransform(svg.getScreenCTM().inverse());
        attempt(Math.round((z.x-40)/46),Math.round((266-z.y)/dy));
      };
      repaint();
    };
  }
  start();
}
// 한 번에 한 문제만 제시한다. 방식 전환 중에도 이미 한 입력과 채점은 남긴다.
function bindPracticeModes(item,s,host){
  if(!host || !host.matches('.do-task'))return;
  var kind=s.activity.kind;
  var picks=Array.from(item.querySelectorAll('.cc-choice')).filter(function(el){
    return el.querySelector('.cc-stage.connect') && el.closest('.theory-item')===item;
  });
  var drills=String(s.content||'').split(/\n\s*\n/).filter(function(p){
    return /^\s*:::mx(?:\s|$)/.test(p) && /^\s*\?\?\s/m.test(p);
  }).length;
  var optional=(kind==='M'||kind==='C') && (drills>1 || (drills && picks.length));
  if(!picks.length && !optional)return;
  var rail=document.createElement('div');
  rail.className='exercise-modes';
  rail.setAttribute('role','group');rail.setAttribute('aria-label','연습 방식 선택');
  var tag=document.createElement('span');
  tag.textContent=optional?'선택 연습':'연습 방식';rail.append(tag);
  host.before(rail);
  var panes=[host].concat(picks);
  var controls=panes.map(function(el,i){
    var btn=document.createElement('button');
    btn.type='button';
    btn.textContent=i?('연결하기'+(picks.length>1?' '+i:'')):
      (kind==='G'?'작도':kind==='S'?'순서 조립':kind==='M'?'조건 배치':'판단과 근거');
    btn.setAttribute('aria-controls',el.id);
    btn.onclick=function(){choose(optional && !el.hidden?-1:i);};
    el._activate=function(){choose(i);};
    if(i){
      el.classList.add('mode-choice');
      panes[i-1].after(el);
    }
    rail.append(btn);return btn;
  });
  function choose(active){
    panes.forEach(function(el,i){
      el.hidden=i!==active;controls[i].setAttribute('aria-pressed',String(i===active));
    });
    if(active===0 && !host.firstChild && typeof currentPage!=='undefined' && currentPage)buildTask(host);
    if(active>0)panes[active].open=true;
  }
  choose(optional?-1:0);
}

function bindTasks(){
  document.querySelectorAll('#theoryList .theory-item,#summaryList .theory-item').forEach(function(item){
    var s=sectionById[item.dataset.sec],body=item.querySelector('.theory-c');
    if(!s||!body)return;
    body.insertAdjacentHTML('afterend',taskHost(s));
    if(s.activity) bindPracticeModes(item,s,body.nextElementSibling);
    else if(s.chapterSummary)body.id='do-'+s.id;
  });
  var observer=typeof IntersectionObserver==='function' ? new IntersectionObserver(function(entries){
    entries.forEach(function(item){if(item.isIntersecting){buildTask(item.target);observer.unobserve(item.target);}});
  },{rootMargin:'480px 0px'}) : null;
  document.querySelectorAll('.do-task').forEach(function(el){if(observer)observer.observe(el);else buildTask(el);});
}

function renderReviewCutline(){
  var el = document.getElementById('reviewCutlineSlot');
  if(!el) return;
  var rc = CH.reviewCutline;
  if(!rc || (!rc.keep && !rc.drop)){ el.hidden = true; el.innerHTML = ''; return; }
  var rows = '';
  if(rc.keep){
    rows += '<div class="rcut-row"><span class="rcut-badge keep">꼭 챙길 뼈대</span><span class="rcut-txt">' + fmtText(rc.keep) + '</span></div>';
  }
  if(rc.drop){
    rows += '<div class="rcut-row"><span class="rcut-badge drop">과감히 버릴 것</span><span class="rcut-txt">' + fmtText(rc.drop) + '</span></div>';
  }
  el.innerHTML = '<div class="rcut-title">종강 후 이것만 남긴다 — 장기 기억 컷라인</div>' + rows;
  el.hidden = false;
}
function renderThinkPrompts(list, owner){
  if(!Array.isArray(list) || !list.length) return '';
  var cards = list.map(function(tp, idx){
    if(!tp || !tp.q) return '';
    var id = tp.id ? ('think-' + esc(tp.id)) : ('think-' + esc((owner && owner.id) || 'sec') + '-' + (idx + 1));
    var tag = esc(tp.tag || '생각해 보기');
    var fig = tp.svg ? ('<figure class="think-fig">' + displayMathZero(tp.svg) + (tp.caption ? '<figcaption class="think-fig-cap">' + fmtText(tp.caption) + '</figcaption>' : '') + '</figure>') : '';
    return '<details class="think-card" id="' + id + '">' +
      '<summary class="think-q"><span class="think-tag">' + tag + '</span><span class="think-q-text">' + fmtText(tp.q) + '</span></summary>' +
      '<div class="think-a">' + fmtBlock(String(tp.a || '')) + fig + '</div>' +
    '</details>';
  }).join('');
  if(!cards) return '';
  return '<div class="think-box">' +
    '<div class="think-box-head"><span class="think-box-title">스스로 먼저 생각해 보기</span>' +
    '<span class="think-box-sub">질문을 읽고 잠깐 추론해 본 뒤 눌러서 확인하세요</span></div>' +
    '<div class="think-list">' + cards + '</div>' +
  '</div>';
}
function firstLearnReason(s){
  if(!s || isChapterSummary(s)) return '';
  if(s.firstLearn) return String(s.firstLearn);
  try{
    if(String(location.pathname || '').indexOf('종강판') >= 0 || decodeURIComponent(location.pathname || '').indexOf('종강판') >= 0){
      var edNote = document.querySelector('.edition-choice small');
      if(edNote && edNote.textContent.indexOf('시험 제외') >= 0) return '시험 제외 · 첫 학습 장';
    }
  }catch(_e){}
  return '';
}
function theoryItemHtml(s){
  var tag = s.processType ? ('<span class="ptag">' + esc(s.processType) + '</span>') : '';
  var fl = (typeof firstLearnReason === 'function') ? firstLearnReason(s) : (s && s.firstLearn ? String(s.firstLearn) : '');
  var flBadgeHtml = fl ? ('<span class="first-learn-badge" title="' + esc(fl) + '">학기 미수강 · 첫 학습</span>') : '';
  // 출처 문장은 화면에 띄우지 않는다 — 제작·감사용 근거다(tools/audit_content.py 5a가 sourceRef를 센다).
  // 교재 절 번호만 제목 아래 표지로 띄운다(bookSecHtml).
  var sourceRef = '';
  // 이해도 체크 자리 둘(2026-11-27) — 떠올리기(recall)는 본문 · 잘 놓쳐요 바로 뒤, 절 흐름(.sec-flow) 앞. 설명하기 · 연결하기는 절 맨 끝.
  //   떠올리기가 절 흐름 뒤에 서면 같은 개념을 묻는 기초 문제 바로 밑에 0칸으로 붙었다(기공 ch16 16.7절 ch16-q28 빈칸 ↔ cc-16-5-recall).
  //   못 보는 것: 떠올리기와 같은 것을 묻는 문제가 흐름 첫 카드면 이제 그 위아래로 붙는다 — 겹침 자체는 콘텐츠 검사(card_overlap) 몫.
  var cks = s.comprehensionChecks || [];
  var ccRecall = cks.filter(function(c){ return c && c.stage === 'recall'; });
  var ccLater = cks.filter(function(c){ return !(c && c.stage === 'recall'); });
  var ccSlot = function(list){ return '<div class="' + reviewClass(s, 'comprehensionChecks').trim() + '">' + renderComprehensionChecks(list, s) + '</div>'; };
  // `data-sec` — 진도 자가 이 절이 범위 안인지 판정할 때 읽는다(2026-09-18). `id` 는 딥링크가
  // 이미 쓰고 있어 접두사를 떼는 파싱이 필요했다 — 값 그대로 들고 있는 쪽이 갈릴 자리가 없다.
  // 시험 범위 밖 절 접기(2026-11-29 사용자 「범위 밖 절은 접어 두기」, 기공 22장) — examFold(사유 글)가 있는 절은 제목만 펼쳐 두고
  //   본문 · 잘 놓쳐요 · 체크 · 절 흐름(예제 · 문제)을 한 details 안에 접는다. 값은 빌드가 index.json 의 examFold 에서 붙인다.
  var foldOpen = s.examFold ? '<details class="exam-fold"><summary class="exam-fold-head">시험 범위 밖 — ' + esc(s.examFold) + ' · 눌러서 펼치기</summary>' : '';
  var foldClose = s.examFold ? '</details>' : '';
  var hasDetail = !isChapterSummary(s) && !!(s.detailContent && String(s.detailContent).trim());
  var detailBtnHtml = hasDetail
    ? '<button type="button" class="sec-detail-btn" data-detail-btn="' + esc(s.id) + '" aria-expanded="false" aria-controls="detail-' + esc(s.id) + '">자세히 이해하기</button>'
    : '';
  var detailBadgeLabel = fl ? ('학기 미수강 · 첫 학습 — 상세 원리 자동 펼침') : '원리 · 맥락 자세히 이해하기';
  var detailBoxHtml = hasDetail
    ? '<div class="sec-detail-box' + (fl ? ' fl-open' : '') + '" id="detail-' + esc(s.id) + '" data-detail-box="' + esc(s.id) + '" hidden>' +
        '<div class="sec-detail-head"><span class="sec-detail-badge">' + esc(detailBadgeLabel) + '</span>' +
          '<button type="button" class="sec-detail-close" data-detail-close="' + esc(s.id) + '">접기</button></div>' +
        '<div class="sec-detail-body">' + renderDetailBody(s) + '</div>' +
        '<div class="sec-detail-foot"><button type="button" class="sec-detail-close" data-detail-close="' + esc(s.id) + '">자세한 설명 접기 ↑</button></div>' +
      '</div>'
    : '';
  return '<div class="theory-item' + (s.examFold ? ' exam-folded' : '') + (fl ? ' first-learn-sec' : '') + '" id="theory-' + esc(s.id) + '" data-sec="' + esc(s.id) + '"><div class="theory-h">' + theoryHeadingHtml(s) + tag + flBadgeHtml + bookSecHtml(s.sourceRef) + detailBtnHtml + '</div>' + foldOpen + detailBoxHtml + '<div class="theory-c' + reviewClass(s, 'content') + '">' + renderTheoryBody(s) + '</div>' +
    sourceRef +
    '<div class="' + reviewClass(s, 'pitfalls').trim() + '">' + renderPitfalls(s.pitfalls, s) + '</div>' +
    ((!isChapterSummary(s) && typeof renderThinkPrompts === 'function') ? renderThinkPrompts(s.thinkPrompts, s) : '') +
    (ccRecall.length ? ccSlot(ccRecall) : '') +
    // 절 흐름 자리(2026-11-20) — 이 절의 유도 → 예제 → 문제 카드를 renderSectionFlows · renderChapterProblems 가 채운다.
    (isChapterSummary(s) ? '' : '<div class="sec-flow" data-flow-sec="' + esc(s.id) + '" hidden></div>') +
    // 2026-08-01: 체크는 본문 중간에 끼우지 않는다 — `afterParagraph` 로 거르면 그 체크들이 **화면에서 통째로 사라진다.**
    //   stage 로 가른 두 자리의 합이 전체다(ccRecall + ccLater) — 빠지는 체크가 없다. 둘 다 비면 옛 빈 자리 하나를 그대로 둔다.
    (ccLater.length || !ccRecall.length ? ccSlot(ccLater) : '') +
    foldClose + '</div>';
}
// 두 탭이 **같은 렌더러**를 쓴다 — 요약 절도 이론 절이라 잘 놓쳐요·이해도 체크·삽화·변경점
// 표시가 그대로 붙는다(두 벌로 그리면 한쪽만 고치는 날이 온다).
// 끝의 `.sec-flow-chapter` 는 어느 절에도 안 묶인 유도·예제의 자리다(「이 장 전체」).
renderReviewCutline();
document.getElementById('theoryList').innerHTML = theoryBodySections().map(theoryItemHtml).join('') +
  '<div class="sec-flow sec-flow-chapter" data-flow-sec="" hidden></div>';
document.getElementById('summaryList').innerHTML = summarySections().map(theoryItemHtml).join('');
if(!summarySections().length) renderAutoSummary();
bindTasks();
// 절별 유도 카드까지 생성한 뒤 한 번 호출한다.
function bindDetailToggles(){
  var boxes = document.querySelectorAll('#theoryList .sec-detail-box');
  var inlines = document.querySelectorAll('#theoryList details.inline-detail');
  var hasAny = boxes.length + inlines.length > 0;
  var tools = document.getElementById('detailTools');
  var allBtn = document.getElementById('detailToggleBtn');
  if(tools) tools.hidden = !hasAny;
  if(allBtn && hasAny){
    allBtn.addEventListener('click', function(){ setDetailAllMode(!detailAllOn); });
  }
  inlines.forEach(function(d){
    d.addEventListener('toggle', function(){
      if(d.open===d._initialChoice) return;
      d._initialChoice=d.open;
      saveDetailChoices();
      syncDetailAllBtn();
    });
  });
  var list = document.getElementById('theoryList');
  if(list && boxes.length){
    list.querySelectorAll('details.exam-fold').forEach(function(fold){
      fold.addEventListener('toggle', function(){
        var box = fold.querySelector('.sec-detail-box');
        if(!fold.open && box && !box.hidden){ toggleSectionDetail(box.dataset.detailBox, false); saveDetailChoices(); }
      });
    });
    list.addEventListener('click', function(e){
      var openBtn = e.target.closest('[data-detail-btn]');
      if(openBtn){
        e.stopPropagation();
        toggleSectionDetail(openBtn.getAttribute('data-detail-btn'));
        saveDetailChoices();
        return;
      }
      var closeBtn = e.target.closest('[data-detail-close]');
      if(closeBtn){
        e.stopPropagation();
        var sid = closeBtn.getAttribute('data-detail-close');
        toggleSectionDetail(sid, false);
        saveDetailChoices();
        var item = document.getElementById('theory-' + sid);
        if(item && item.getBoundingClientRect().top < 0){
          syncAnchorScrollOffset();
          item.scrollIntoView({block:'start'});
        }
      }
    });
  }
  restoreDetailChoices(boxes,inlines);
  inlines.forEach(function(d){ d._initialChoice=d.open; });
}

// 전용 요약 절(chapterSummary)이 없는 장은 본문 절에서 핵심 불릿·비교표·함정을 추려 요약 탭을 채운다.
function renderAutoSummary(){
  var host = document.getElementById('summaryList');
  if(!host) return;
  var secs = ((CH.theory && CH.theory.sections) || []).filter(function(s){ return s && !s.chapterSummary && !s.excludeFromSummary; });
  if(!secs.length) return;
  var firstSent = function(txt){
    var s = String(txt || '').replace(/\n+/g, ' ').trim();
    // Stop only at a sentence boundary outside math, links, emphasis and
    // inline code. Keep an indivisible introductory sentence intact.
    var atom=/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\[\[[\s\S]*?\]\]|\*\*[\s\S]*?\*\*|==[\s\S]*?==|(\x60+)[\s\S]*?\1|[.?!](?=\s|$)/g;
    var m;
    while((m=atom.exec(s))){
      if(m[0].length!==1 || m.index<12)continue;
      var head=s.slice(0,atom.lastIndex);
      if(m[0]==='.' && /(?:\b[A-Z]|\b(?:Fig|No|Dr|Prof|Mr|Mrs|St|e\.g|i\.e))\.$/.test(head))continue;
      return head;
    }
    return s;
  };
  var isHeadingOnly = function(p){
    var t = p.trim();
    return /^\*\*[^*\n]+\*\*$/.test(t) && t.indexOf('\n') < 0;
  };
  var introHtml = '';
  if(CH.chapterIntro && (CH.chapterIntro.summary || CH.chapterIntro.misconception)){
    introHtml = '<div class="asum-intro">' +
      (CH.chapterIntro.summary ? '<div class="asum-intro-body">' + fmtText(CH.chapterIntro.summary) + '</div>' : '') +
      (CH.chapterIntro.misconception ? '<div class="asum-mis"><b>핵심 주의:</b> ' + fmtText(CH.chapterIntro.misconception) + '</div>' : '') +
      '</div>';
  }
  var secCards = secs.map(function(s, idx){
    var blocks = String(s.content || '').split(/\n{2,}/);
    var bullets = [], proseFallback = [], tables = [];
    blocks.forEach(function(raw){
      var p = raw.trim();
      if(!p || /^\s*:::mx(?:\s|$)/.test(p)) return;
      var lines = p.split('\n').filter(function(l){ return l.trim(); });
      if(/^\s*:::cmp(?:\s|$)/.test(p) || (lines.length > 2 && lines.every(function(l){ return /^\s*\|.*\|\s*$/.test(l); }) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[1]))){
        tables.push(fmtBlock(p));
        return;
      }
      if(isHeadingOnly(p)) return;
      if(lines.every(function(l){ return /^\s*-\s+/.test(l); })){
        lines.forEach(function(l){
          var item = l.replace(/^\s*-\s+/, '').trim();
          if(item) bullets.push(item);
        });
        return;
      }
      if(lines.every(function(l){ return /^\s*\d+\.\s+/.test(l); })){
        lines.forEach(function(l){
          var item = l.replace(/^\s*\d+\.\s+/, '').trim();
          if(item) bullets.push(item);
        });
        return;
      }
      if(!/^\s*:::/.test(p) && !/^\\\([\s\S]*\\\)$/.test(p)){
        var sn = firstSent(p);
        if(sn) proseFallback.push(sn);
      }
    });
    var picked = bullets.length >= 2 ? bullets.slice(0, 5) : bullets.concat(proseFallback).slice(0, bullets.length ? 5 : 3);
    var listHtml = picked.length
      ? '<ul class="asum-list">' + picked.map(function(it){ return '<li>' + fmtOne(it) + '</li>'; }).join('') + '</ul>'
      : '';
    var svgs = (s.diagrams || []).filter(function(d){ return d && d.svg && !d.widget && !d.video && !d.image && !d.panels; });
    var chosen = [];
    if(Array.isArray(s.summaryDiagrams)){
      chosen = s.summaryDiagrams.map(function(id){ return svgs.find(function(d){ return d.id === id; }); }).filter(Boolean);
    } else if(!tables.length && svgs.length){
      chosen = [svgs[0]];
    }
    var figsHtml = '';
    if(chosen.length){
      var prefix = 'asum-' + idx + '-';
      figsHtml = '<div class="asum-figs">' + chosen.map(function(d){
        var safeSvg = String(d.svg || '')
          .replace(/(\sid=["'])([^"']+)(["'])/g, '$1' + prefix + '$2$3')
          .replace(/url\(#([^)]+)\)/g, 'url(#' + prefix + '$1)')
          .replace(/(\s(?:xlink:)?href=["'])#([^"']+)(["'])/g, '$1#' + prefix + '$2$3');
        return '<div class="asum-fig"' + figAspectStyle(d.svg) + '>' + displayMathZero(safeSvg) + '</div>';
      }).join('') + '</div>';
    }
    return '<div class="asum-sec">' +
      '<div class="asum-sec-head">' +
        '<h3 class="asum-sec-title">' + (idx + 1) + '절 ' + fmtText(s.heading || s.title || '') + '</h3>' +
        '<button type="button" class="asum-sec-go" data-asum-sec="' + esc(s.id) + '">본문 →</button>' +
      '</div>' +
      listHtml +
      figsHtml +
      (tables.length ? '<div class="asum-tables">' + tables.join('') + '</div>' : '') +
      '</div>';
  }).join('');
  var traps = [];
  secs.forEach(function(s){
    (s.pitfalls || []).forEach(function(pf){
      if(!pf) return;
      if(pf.belief && pf.refute) traps.push({belief: pf.belief, refute: pf.refute});
      else if(pf.note) traps.push({note: firstSent(pf.note)});
    });
  });
  var trapsHtml = traps.length
    ? '<div class="asum-traps"><h3 class="asum-subhead">자주 놓치는 함정</h3><ul class="asum-list">' +
      traps.map(function(t){
        return t.belief
          ? '<li>' + fmtOne(t.belief) + ' → ' + fmtOne(t.refute) + '</li>'
          : '<li>' + fmtOne(t.note) + '</li>';
      }).join('') + '</ul></div>'
    : '';
  host.innerHTML = '<div class="asum-wrap"><h2 class="asum-head">이 장의 핵심 요약</h2>' + introHtml + secCards + trapsHtml + '</div>';
  if(!host.dataset.asumBound){
    host.dataset.asumBound = '1';
    host.addEventListener('click', function(e){
      var btn = e.target.closest && e.target.closest('.asum-sec-go[data-asum-sec]');
      if(!btn) return;
      if(typeof gotoSection === 'function') gotoSection(btn.getAttribute('data-asum-sec'));
    });
  }
}

/* ★★ 진도 자 (신설 2026-09-18) — 「이론 여기까지」 하나로 뒤따르는 것이 함께 접힌다.

   왜 새 필드가 없나: `practice[].section`·`problems[].section` 이 **이미** 그 절을 가리킨다.
   자는 그 값을 읽기만 한다 — 21과목 데이터를 다시 만지지 않는다.

   범위 판정 셋:
     ⑴ 이론 절 — `data-sec` 의 인덱스가 한계보다 앞이면 범위 안
     ⑵ `section` 이 있는 예제·연습·문제 — 그 절의 판정을 그대로 따른다
     ⑶ `section` 이 없는 것(장 전체를 묻는 종합문제) — **한계가 끝까지 가야** 범위 안이다.
        진도 중간에 장 전체 문제를 내밀면 아직 안 배운 절을 묻게 된다.
   요약·자가점검 절(`chapterSummary`)은 이론 절 목록에 없어 자와 무관하다 — 원래 «다 배운 뒤»의 자리다.
   **학습목표·자가점검 탭도 대상이 아니다**(2026-09-18 판정): 그 단위는 절이 아니라 `learningObjectives`
   이고 `relatedSections` 가 여러 절에 걸쳐 있어, 어느 절을 기준으로 잘라도 목표 하나가 반쪽이 된다.
   「이 장에서 무엇을 할 수 있게 되나」는 진도와 무관하게 통째로 보여야 하는 정보다.
   **교재 문제 탭도 대상이 아니다** — 교재 번호에는 절 매핑이 없다. */
var PROGRESS_KEY = 'progress:' + chapterStoragePrefix;
function progressSections(){ return theoryBodySections(); }
function progressLimitStored(){
  var n = progressSections().length;
  // 진도 자를 걷어 늘 전체다(2026-11-23) — 예전에 저장한 값이 절을 접어 두지 않게 읽지 않는다.
  return n;
}
var progressLimit = progressLimitStored();
function progressIsFull(){ return progressLimit >= progressSections().length; }
function sectionInRange(id){
  var secs = progressSections();
  for(var i = 0; i < secs.length; i++){ if(secs[i].id === id) return i < progressLimit; }
  return true;                               // 이론 절에 없는 id(요약 등)는 자가 안 본다
}
function itemInRange(item){
  if(!item) return true;
  if(!item.section) return progressIsFull();
  return sectionInRange(item.section);
}
/* 유도 카드의 절 — **새 필드를 안 만든다.** 문항이 `relatedFormulas` 로 이미 공식을 가리키므로
   그 문항의 `section` 에서 거꾸로 잇는다. 한 공식을 여러 절이 쓰면 **가장 앞선 절**을 택한다 —
   그 절에서 처음 필요해지기 때문이고, 뒤쪽 절 기준으로 잡으면 정작 쓸 때 안 보인다.
   가리키는 문항이 하나도 없는 카드는 자가 판정하지 않는다(늘 보인다) — 모르는 것을 감추지 않는다. */
var formulaSectionIdx = (function(){
  var order = {}, map = {};
  progressSections().forEach(function(s, i){ order[s.id] = i; });
  (CH.practice || []).concat(CH.problems || []).forEach(function(it){
    if(!it || !it.section || !Object.prototype.hasOwnProperty.call(order, it.section)) return;
    (it.relatedFormulas || []).forEach(function(fid){
      if(!Object.prototype.hasOwnProperty.call(map, fid) || order[it.section] < map[fid]) map[fid] = order[it.section];
    });
  });
  // ★ 문항이 안 가리키는 카드(요약 카드 등)는 학습목표의 relatedFormulas → relatedSections 로 잇는다
  //   (2026-09-19 공수2 ch09 — 기울기·발산·회전 요약 카드가 진도 1절에서도 보였다. 사용자 「진도 1절까진데 왜 나오냐」).
  //   문항 쪽 절이 있으면 그것이 이긴다(실제로 쓰이는 자리가 더 정확하다).
  var fromLo = {};
  (CH.learningObjectives || []).forEach(function(lo){
    var idx = (lo.relatedSections || []).filter(function(sid){
      return Object.prototype.hasOwnProperty.call(order, sid);
    }).map(function(sid){ return order[sid]; });
    if(!idx.length) return;
    var first = Math.min.apply(null, idx);
    (lo.relatedFormulas || []).forEach(function(fid){
      if(!Object.prototype.hasOwnProperty.call(fromLo, fid) || first < fromLo[fid]) fromLo[fid] = first;
    });
  });
  Object.keys(fromLo).forEach(function(fid){
    if(!Object.prototype.hasOwnProperty.call(map, fid)) map[fid] = fromLo[fid];
  });
  return map;
})();
function formulaInRange(f){
  if(!f || !Object.prototype.hasOwnProperty.call(formulaSectionIdx, f.id)) return true;
  return formulaSectionIdx[f.id] < progressLimit;
}
function renderProgressBar(){
  var bar = document.getElementById('progressBar');
  if(!bar) return;
  var secs = progressSections();
  if(secs.length < 2 || Number(CH.chapterNumber) === 0){ bar.hidden = true; return; }   // 절이 하나면 조절할 것이 없고, 0장은 늘 전체다
  bar.hidden = false;
  // 선택지는 글자만 담는다 — 수식 구분자·굵게 표시는 걷어 낸다(<option> 은 조판을 못 한다).
  var sel = document.getElementById('progressSelect');
  sel.innerHTML = secs.map(function(s, i){
    var name = String(s.heading || '').replace(/\\[()\[\]]/g, '').replace(/\*\*/g, '');
    return '<option value="' + (i + 1) + '">' + (theoryNumbered() ? (i + 1) + '절까지 · ' + esc(name) : esc(name) + '까지')
      + (i === secs.length - 1 ? ' (전체)' : '') + '</option>';
  }).join('');
  sel.value = String(progressLimit);
}
function applyProgress(resetIndex){
  document.querySelectorAll('#theoryList .theory-item[data-sec]').forEach(function(el){
    var inRange = sectionInRange(el.getAttribute('data-sec'));
    el.classList.toggle('out-of-range', !inRange);
    if(inRange) el.classList.remove('peek');
  });
  document.querySelectorAll('.theory-toc-link[data-sec]').forEach(function(link){
    var inRange = sectionInRange(link.getAttribute('data-sec'));
    link.classList.toggle('out-of-range', !inRange);
    link.setAttribute('aria-label', (inRange ? '' : '진도 밖 · ') + link.textContent);
  });
  renderProgressBar();
  // 진도를 옮기면 카드형 탭의 덱이 줄므로 **맨 앞으로 되돌린다** — 안 그러면 사라진 카드의 번호에
  // 머문다. 첫 적용(`false`)만은 건드리지 않는다 — 그 직전에 저장된 읽던 위치를 복원했기 때문이다.
  // 유도·예제는 이론 절 안에 있어 그 절이 접히면 함께 접힌다 — 다시 그리지 않는다(펼쳐 둔 답을 지우지 않게).
  //   어느 절에도 안 묶인 「이 장 전체」 블록만 진도가 끝까지일 때 보인다(itemInRange 의 ⑶과 같은 규칙).
  if(resetIndex !== false){ pracIndex = 0; }
  // 장 끝 문제 칸은 진도로 거른 목록이라 다시 그린다(응용 탭의 renderProblems 와 같은 자) — 안에서 syncChapterFlow.
  try { renderChapterProblems(); }
  catch(err){ console.error('[viewer] 장 끝 문제 칸 실패', err); syncChapterFlow(); }
  //   교재 문제도 그 절 안이라(2026-11-20) 다시 그리지 않는다 — 안 묶인 것은 「이 장 전체」와 함께 접힌다.
  renderPracCard(); renderProblems();
  syncKindFilter();
  syncTheoryNext();
}
function setProgress(v){
  var n = progressSections().length;
  progressLimit = Math.max(1, Math.min(n, v));
  try { localStorage.setItem(PROGRESS_KEY, String(progressLimit)); } catch(ignore) {}
  applyProgress();
}
if(document.getElementById('progressSelect')) document.getElementById('progressSelect').addEventListener('change', function(){
  setProgress(parseInt(this.value, 10));
});
// 범위 밖 절의 제목을 누르면 그 절만 펴 본다(진도를 옮기지 않는다 — 훑어보는 것과 진도는 다르다).
document.getElementById('theoryList').addEventListener('click', function(e){
  var head = e.target.closest('.theory-h');
  if(!head) return;
  var item = head.parentElement;
  if(item && item.classList.contains('out-of-range')) item.classList.toggle('peek');
});

var activeTheoryId = null;
// 한 번에 한 절만 배치한다. 접어 둔 절의 입력값과 채점 상태는 DOM에 남긴다.
var readerKey = 'reader-section:' + location.pathname, readerId = '', readerSteps = [];
try { readerId = sessionStorage.getItem(readerKey) || ''; } catch(ignore) {}
function readerReveal(el){
  var exercise=el && el.closest('.do-task,.cc-choice');
  if(exercise && exercise._activate)exercise._activate();
  var box = el && el.closest('#theoryList > .theory-item, #theoryList > .sec-flow-chapter');
  if(box && box.classList.contains('out-of-range')) box.classList.add('peek');
  if(box) readerSync(box.dataset.sec || '@end');
  else if(el && el.closest('#reviewSetBox,#finalPrepBox')) readerSync('@last');
}
function readerSync(want){
  var list = document.getElementById('theoryList');
  if(!list || !readerSteps) return;
  var items = Array.from(list.children), bar = document.getElementById('sectionReader');
  if(!bar){
    bar = document.createElement('nav');
    bar.id = 'sectionReader';
    bar.setAttribute('aria-label','절 이동');
    bar.innerHTML = '<button type="button" aria-label="이전 절">← 이전</button><select aria-label="현재 절"></select><button type="button" aria-label="다음 절">다음 →</button>';
    list.before(bar);
    bar.firstChild.onclick = function(){ readerMove(-1); };
    bar.lastChild.onclick = function(){ readerMove(1); };
    bar.querySelector('select').onchange = function(){ readerGo(this.value); };
  }
  var collected = typeof checkpointOnly !== 'undefined' && checkpointOnly || typeof redoOnly !== 'undefined' && redoOnly || typeof pfOn !== 'undefined' && pfOn;
  var eligible = items.filter(function(el){ return !el.hidden && !el.classList.contains('kf-off'); });
  readerSteps = collected ? [] : eligible.map(function(el){return el.dataset.sec || '@end';});
  if(want === '@last') want = readerSteps[readerSteps.length-1];
  if(readerSteps.length){
    readerId = readerSteps.includes(want) ? want : readerSteps.includes(readerId) ? readerId : readerSteps[0];
    try { sessionStorage.setItem(readerKey,readerId); } catch(ignore) {}
    setTheoryTocActive(readerId);
  }
  var i = readerSteps.indexOf(readerId);
  items.forEach(function(el){el.classList.toggle('reader-away', i >= 0 && el !== eligible[i]);});
  ['reviewSetBox','finalPrepBox'].forEach(function(id){
    var el = document.getElementById(id);
    if(el) el.classList.toggle('reader-away', i >= 0 && i < readerSteps.length-1);
  });
  var prev=document.getElementById('theoryPrevBtn');
  var next=document.getElementById('theoryNextBtn');
  if(!prev && next){
    prev=document.createElement('button');prev.id='theoryPrevBtn';prev.type='button';
    prev.className=next.className;prev.textContent='← 이전 절';
    prev.onclick=function(){readerMove(-1);};next.before(prev);
  }
  if(prev)prev.hidden=i<=0;
  bar.hidden = readerSteps.length < 2;
  if(!bar.hidden){
    var sel = bar.querySelector('select');
    if(bar.dataset.steps !== readerSteps.join('|')){
      bar.dataset.steps = readerSteps.join('|');
      sel.replaceChildren();
      eligible.forEach(function(el,j){
        var head = el.querySelector('.theory-h');
        var title = head ? head.cloneNode(true) : null;
        if(title) title.querySelectorAll('.katex-mathml,.ptag,.book-sec,.first-learn-badge,.sec-detail-btn').forEach(function(x){x.remove();});
        sel.add(new Option((j+1)+' / '+eligible.length+'　'+(title ? title.textContent.trim() : '장 종합'),readerSteps[j]));
      });
    }
    sel.selectedIndex = i;
    bar.firstChild.disabled = i <= 0;
    bar.lastChild.disabled = i === readerSteps.length-1;
  }
  if(currentPage==='theory') fillPageMath('theory');
  syncTheoryNext();
}
function readerGo(id){
  if(!id) return;
  var el = id === '@end' ? document.querySelector('#theoryList > .sec-flow-chapter') : document.getElementById('theory-'+id);
  readerReveal(el);
  window.scrollTo(0,tabTopScroll());
  fitThWideCards();
  requestAnimationFrame(function(){ fitAllEqChains(); fitFigEqPairs(); saveReaderPosition(); });
}
function readerMove(dir){
  var i = readerSteps.indexOf(readerId);
  if(i < 0 || !readerSteps[i+dir]) return false;
  readerGo(readerSteps[i+dir]);
  return true;
}
function highlightDeepLinkTarget(el){
  document.querySelectorAll('.deeplink-focus').forEach(function(x){ x.classList.remove('deeplink-focus'); });
  document.querySelectorAll('.deeplink-badge').forEach(function(x){ x.remove(); });
  if(!el) return;
  var card = (el.matches && el.matches('.qcard')) ? el : (el.closest ? el.closest('.qcard') : null);
  if(!card) return;
  card.classList.add('deeplink-focus');
  var meta = card.querySelector(':scope > .q-meta');
  if(meta){
    var b = document.createElement('span');
    b.className = 'badge deeplink-badge';
    b.textContent = '선택한 문항';
    var doneBtn = meta.querySelector('.done-btn');
    if(doneBtn) meta.insertBefore(b, doneBtn);
    else meta.appendChild(b);
  }
}
window.addEventListener('hashchange',function(){
  if(window.location.hash === '#summary'){ showPage('summary'); window.scrollTo(0, 0); return; }
  var m = /^#([A-Za-z][A-Za-z0-9_.-]*)$/.exec(window.location.hash);
  if(!m) return;
  var id = m[1];
  var detailMatch = /^detail-(.+)$/.exec(id);
  if(detailMatch && typeof toggleSectionDetail === 'function'){
    toggleSectionDetail(detailMatch[1], true);
    id = 'theory-' + detailMatch[1];
  }
  var el = document.getElementById(id) || document.getElementById(m[1]);
  if(!el && /^(?:tq|q)-/.test(id) && typeof renderProblems === 'function'){
    var reqId = id.replace(/^(?:tq|q)-/, '');
    var reqProb = (CH.problems || []).find(function(q){ return q.id === reqId; });
    if(reqProb){
      if(!CH.examMode && typeof renderChapterProblems === 'function'){ wrongOnly = false; checkpointOnly = false; renderChapterProblems(); if(typeof syncProbTools === 'function') syncProbTools(); }
      renderProblems();
      el = document.getElementById(id);
    }
  }
  if(!el) return;
  var ownRepeat = el.closest('details.own-repeat');
  if(ownRepeat) ownRepeat.open = true;
  readerReveal(el);
  var host = el.closest('.page[data-page]');
  var targetPage = host ? host.getAttribute('data-page') : 'theory';
  if(currentPage !== targetPage) showPage(targetPage);
  var folded = el.closest('.theory-item.out-of-range');
  if(folded) folded.classList.add('peek');
  highlightDeepLinkTarget(el);
  syncAnchorScrollOffset();
  el.scrollIntoView({block:'start'});
});

function setTheoryTocActive(sectionId){
  activeTheoryId = sectionId;
  document.querySelectorAll('.theory-toc-link').forEach(function(link){
    link.classList.toggle('current', link.getAttribute('data-sec') === sectionId);
  });
}
// 풀이 칸 이름 · 순서 한 벌 — 아래 `reviewSet` IIFE 와 문제 카드(renderOutline) · 교재 카드(presolvedCardHtml · textbookCardHtml)가 같이 쓴다(사용자 2026-11-24
//   「계속해서 일관성이 없네 · 답 풀이 주의 순이고 · 답 조건 가정 방정식 해석 순이고」). 주의 칸 이름은 이론 탭 콜아웃 「여기서 잘 놓쳐요」와 같게.
var SOL_STAGE_ORDER = ['answer', 'given', 'assume', 'governing', 'analysis', 'pitfall'];
var SOL_STAGE_NAME = {answer:'답', given:'주어진 조건', assume:'가정', governing:'지배 방정식', analysis:'해석', pitfall:'잘 놓쳐요'};
var SOL_ANSWER_SUMMARY = '정답 · 풀이 펼치기';
var OUTLINE_STAGE_LABEL = {given:SOL_STAGE_NAME.given, assume:SOL_STAGE_NAME.assume, governing:SOL_STAGE_NAME.governing, analysis:SOL_STAGE_NAME.analysis};
function solStagesHtml(parts){
  return SOL_STAGE_ORDER.filter(function(k){ return parts[k]; }).map(function(k){
    return '<div class="sol-stage" data-stage="' + k + '"><div class="sol-stage-head">' + SOL_STAGE_NAME[k] + '</div>' + parts[k] + '</div>';
  }).join('');
}
// ★ 답·소문항 분할 정규식은 아래 `reviewSet` IIFE(`rvCard → renderAnswer`) 및 `renderTextbook()` 호출보다 위에 둔다(2026-09-18, 2026-12-08 호이스팅 결함).
var ANS_NUM_KEY = /^#(\d+)\s*[:：]\s*/;
var ANS_NUM_SPLIT = /\s*(?=#\d+\s*[:：])/;
var KV_LABEL = '[^\\s:：·.,()\\\\$<>][^:：·.,()\\\\$<>\\n]{0,15}?';
var KV_SPLIT = new RegExp(' · (?=' + KV_LABEL + ': )');
var KV_HEAD = new RegExp('^\\s*' + KV_LABEL + ': ');
var SUBQ_KEY = /^\*{0,2}\(([a-h]|vi{1,3}|iv|i{1,3}|v|종합|공통|정리)\)\*{0,2}(?![\uAC00-\uD7A3])\s*/;
var SUBQ_SPLIT = /\s*(?=\((?:[a-h]|vi{1,3}|iv|i{1,3}|v|종합|공통|정리)\))/;
function renderTheoryToc(){
  // 요약 절은 이 탭에 없으므로 목차에도 없다 — 눌러도 갈 곳이 없는 줄을 두지 않는다.
  var secs = theoryBodySections();
  // 단일 본문 절(예: 모의고사 ch92 · ch00)에서는 소주제 목차 레일(#theoryToc)과 모바일 목차 단추(#tocTrigger)를 숨긴다(SYS-20261208-SINGLE-SECTION-THEORY-TOC).
  var single = secs.length < 2;
  document.documentElement.classList.toggle('theory-single-sec', single);
  var tocEl = document.getElementById('theoryToc');
  var trigEl = document.getElementById('tocTrigger');
  if(tocEl) tocEl.hidden = single;
  if(trigEl) trigEl.hidden = single;
  if(single){
    setTheoryTocOpen(false);
    document.getElementById('theoryTocList').innerHTML = '';
    return;
  }
  document.getElementById('theoryTocList').innerHTML = secs.map(function(s){
    var flPill = firstLearnReason(s) ? ' <span class="toc-fl-pill">첫 학습</span>' : '';
    return '<button class="theory-toc-link" data-sec="' + esc(s.id) + '">' + theoryHeadingHtml(s) + flPill + '</button>';
  }).join('');
  if(secs.length) setTheoryTocActive(secs[0].id);
}
function setTheoryTocOpen(open){
  document.getElementById('theoryToc').classList.toggle('open', open);
  document.getElementById('tocTrigger').setAttribute('aria-expanded', String(open));
  document.getElementById('tocScrim').classList.toggle('open', open);
}
// 활성 절을 정하는 기준선 — **화면 맨 위가 아니라 읽기 영역의 한가운데**다.
// 열린 날 2026-08-07. 사용자 지적: *"화면이 다음 절의 한 절반 정도 넘어가면 이론 소주제도
// 다음 절로 넘어가야 하는데 지금 화면이 6절로 완전히 상단까지 차지해야만 넘어가네."*
// 옛 값은 상수 140(sticky 탭바 바로 아래)이었다. 그래서 다음 절은 **제목이 화면 꼭대기에
// 닿을 때까지**, 즉 화면을 거의 가득 채운 뒤에야 목차에 반영됐다 — 독자가 실제로 읽고 있는
// 것은 화면 가운데인데 자는 맨 위를 재고 있었던 것이다.
// ★ 상수를 버리고 `reviewBarOffset()` 에서 파생시킨다 — 탭바 높이가 바뀌면 함께 따라온다.
function theoryTocBaseline(){
  var top = reviewBarOffset();                       // 읽기 영역의 시작(탭바 아래)
  return top + Math.max(0, window.innerHeight - top) / 2;
}
function syncTheoryTocFromScroll(){
  if(readerSteps && readerSteps.length) return;
  if(currentPage !== 'theory') return;
  // ★ `#theoryList` 안으로 좁힌다 — 요약 탭도 같은 `.theory-item` 을 쓰는데 그 페이지는
  //   숨겨져 있어 `getBoundingClientRect().top` 이 0 이다. 좁히지 않으면 **DOM 순서상 마지막인
  //   요약 절이 언제나 기준선을 통과해** 목차가 늘 그 절에 붙는다(2026-08-26).
  var items = document.querySelectorAll('#theoryList .theory-item');
  if(!items.length) return;
  var line = theoryTocBaseline(), best = null;
  items.forEach(function(item){
    if(item.getBoundingClientRect().top <= line) best = item;
  });
  // 페이지 끝에서는 더 스크롤할 수 없다 — 마지막 절이 반쪽보다 짧으면 기준선을 **영영 못 넘어**
  // 앞 절이 켜진 채로 남는다. 같은 부류(기준선이 읽는 자리를 못 따라간다)라 함께 닫는다.
  if(window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2){
    items.forEach(function(item){
      if(item.getBoundingClientRect().top < window.innerHeight) best = item;
    });
  }
  setTheoryTocActive((best || items[0]).id.replace('theory-', ''));
}
renderTheoryToc();
document.getElementById('theoryTocList').addEventListener('click', function(e){
  var link = e.target.closest('.theory-toc-link');
  if(!link) return;
  gotoSection(link.getAttribute('data-sec'));
  setTheoryTocOpen(false);
});
document.getElementById('tocTrigger').addEventListener('click', function(){
  setTheoryTocOpen(!document.getElementById('theoryToc').classList.contains('open'));
});
document.getElementById('tocScrim').addEventListener('click', function(){ setTheoryTocOpen(false); });
window.addEventListener('scroll', syncTheoryTocFromScroll, {passive:true});


// ---- self-check recap (same learningObjectives, phrased as questions, with review links) ----
document.getElementById('recapList').innerHTML = (CH.learningObjectives || []).map(function(lo, i){
  var q = lo.statement.replace(/할 수 있다\.?$/, '할 수 있나요?');
  var links = '';
  (lo.relatedSections || []).forEach(function(sid){
    var s = sectionById[sid];
    if(s) links += '<button class="recap-link" data-sec="' + esc(sid) + '">' + esc(CH.theoryLabel || '이론') + ' · ' + theoryHeadingHtml(s) + '</button>';
  });
  (lo.relatedFormulas || []).forEach(function(fid){
    var idx = formulaIndexById[fid];
    if(idx !== undefined) links += '<button class="recap-link" data-fid="' + esc(fid) + '">공식 · ' + fmtText(CH.derivation.formulas[idx].name) + '</button>';
  });
  return '<div class="recap-item">' +
    // ★ esc(q) 였다 (2026-07-28 수정). 학습목표는 저자가 쓴 본문이라 인라인 수식을 담는데,
    //    esc() 로 넣으면 `\(u = y^{1-a}\)` 가 **구분자까지 통째로** 화면에 찍힌다(사용자 지적).
    //    AGENTS 함정 목록의 *"esc()로 렌더되는 필드에 넣으면 날것으로 나온다"* 가 바로 이것이다.
    //    저자가 쓴 텍스트는 fmtText, esc() 는 id·클래스·속성 값에만.
    '<div class="recap-q">' + (i+1) + '. ' + fmtText(q) + '</div>' +
    '<div class="recap-toggle">' +
      '<button class="recap-btn" data-lo="' + lo.id + '" data-val="yes">네, 설명할 수 있어요</button>' +
      '<button class="recap-btn" data-lo="' + lo.id + '" data-val="no">아직 헷갈려요</button>' +
    '</div>' +
    '<div class="recap-links" hidden><span>다시 보기 →</span>' + links + '</div>' +
  '</div>';
}).join('');
// ---- 반복용 교재 문항 — 빌드가 대응표에서 목표별 번호를 묶어 넣는다(`reviewSet`, render.review_set_from_map) ----
(function(){
  var rs = CH.reviewSet, box = document.getElementById('reviewSetBox');
  if(!rs || !box) return;
  var cards = rs.cards || {};
  // 답·풀이가 있는 번호는 교재 카드처럼 완료 체크 + 「정답 · 풀이 펼치기」(M207-TB-REVIEW-SET), 없는 번호는 종전대로 번호만
  function rvCard(num){
    var c = cards[num];
    return '<article class="qcard tb-card rv-card" id="rv-' + esc(num) + '">' +
      '<div class="tb-top"><div class="tb-ref">' + esc(rs.label) + ' #' + esc(num) + '</div>' + doneBtn('rv', num) + '</div>' +
      '<details class="q-answer"><summary>' + SOL_ANSWER_SUMMARY + '</summary>' +
        solStagesHtml({
          answer: '<div class="q-ans-val">' + renderAnswer(c.answer) + '</div>',
          analysis: c.outline.length ? '<div class="q-outline-wrap">' + tbStepsHtml(c.outline) + '</div>' : ''
        }) +
      '</details></article>';
  }
  var rows = (CH.learningObjectives || []).map(function(lo, i){
    var nums = (rs.byObjective || {})[lo.id] || [];
    if(!nums.length) return '';
    var withCard = nums.filter(function(n){ return cards[n]; });
    var bare = nums.filter(function(n){ return !cards[n]; });
    return '<div class="review-set-row"><b>목표 ' + (i+1) + '</b>' + esc(nums.join(', ')) + '</div>' +
      withCard.map(rvCard).join('') +
      (withCard.length && bare.length ? '<div class="review-set-row">답 아직 없음: ' + esc(bare.join(', ')) + '</div>' : '');
  }).join('');
  // 「빼 둔 것: 33(모델링 소재) …」 은 제작 판정이라 화면에 안 싣는다(사용자 2026-11-20 「이런 문구 빼」) — excluded 는 데이터에만 남는다.
  var ex = '';
  box.innerHTML = '<div class="recap-q">반복용 — ' + esc(rs.label) + ' ' + rs.total + '문항</div>' +
    '<div class="review-set-row">위 교재 문제와 이 장의 문항은 목표마다 한 번씩 연습시킵니다. 시험 전에 반복하려면 교재 장 끝의 아래 번호를 푸세요(목표 번호는 학습목표 탭 번호).</div>' +
    rows + (ex ? '<div class="review-set-row">빼 둔 것: ' + ex + '</div>' : '');
  box.hidden = false;
})();
// ---- 백지 뼈대 (2026-10-12) — 소주제(1층)만 보이고, 열쇠말(2층) · 잇기(3층)를 차례로 연다 ----
// 사용자 「단권화로 내가 백지 공부법으로 스스로 이론 내용을 내뱉을 수 있어야 · 빌드업으로 암기하는게 시간 꽤 걸리다보니 부담」.
// 데이터는 장 JSON 의 `recallSkeleton: [{id, section, topic, keywords[], chain[]}]` — 없는 장은 이 칸을 숨긴다.
var blankOnlyStuck = false;
// 백지 뼈대는 화면에서 끈다(사용자 2026-11-24 「백지 뼈대는 빼 안쓰더라 굳이 의미 없는거같아 지금 시점에」). 데이터(recallSkeleton)는
//   지우지 않는다 — 되살릴 때 이 값만 true 로. 연습 점 묶음 키워드(recallSkeleton 첫 키워드)는 그대로 읽는다.
var BLANK_RECALL_ON = false;
function renderBlankRecall(){
  var box = document.getElementById('blankRecall'), sk = CH.recallSkeleton || [];
  if(!box) return;
  if(!BLANK_RECALL_ON || !sk.length){ box.hidden = true; box.innerHTML = ''; return; }
  // 다시 그려도 펼친 층은 그대로 둔다 — 「막힘」을 누를 때마다 접히면 층을 처음부터 다시 열어야 한다
  var opened = {};
  box.querySelectorAll('details[data-key]').forEach(function(d){ if(d.open) opened[d.getAttribute('data-key')] = true; });
  var nStuck = sk.filter(function(t){ return blankStuck[t.id]; }).length;
  var items = sk.map(function(t, i){
    if(blankOnlyStuck && !blankStuck[t.id]) return '';
    var sec = t.section && sectionById[t.section];
    return '<div class="recap-item blank-item">' +
      '<div class="recap-q">' + (i+1) + '. ' + fmtText(t.topic) + '</div>' +
      '<details class="blank-layer" data-key="k-' + esc(t.id) + '"><summary>2층 · 열쇠말 보기</summary>' +
        '<div class="blank-keys">' + (t.keywords || []).map(function(k){ return '<span class="blank-key">' + fmtText(k) + '</span>'; }).join('') + '</div>' +
        '<details class="blank-layer" data-key="c-' + esc(t.id) + '"><summary>3층 · 잇기 보기</summary>' +
          '<ul class="blank-chain">' + (t.chain || []).map(function(c){ return '<li>' + fmtText(c) + '</li>'; }).join('') + '</ul>' +
          (sec ? '<button class="recap-link" data-sec="' + esc(t.section) + '">' + esc(CH.theoryLabel || '이론') + ' · ' + theoryHeadingHtml(sec) + '</button>' : '') +
        '</details>' +
      '</details>' +
      '<div class="recap-toggle"><button class="recap-btn blank-stuck' + (blankStuck[t.id] ? ' picked-no' : '') + '" data-blank="' + esc(t.id) + '">' +
        (blankStuck[t.id] ? '막힘 표시됨 · 풀기' : '막힘') + '</button></div>' +
    '</div>';
  }).join('');
  // 0층은 장 제목뿐이다 — 소주제(1층)도 접어 두고, 제목만 보고 먼저 떠올리게 한다
  //   (사용자 2026-10-12 「백지 뼈대 1층도 처음에 가려져야 맞지 않나 · 장 명 보고 소주제를 먼저 떠올리고」).
  var title = (CH.chapterNumber != null ? CH.chapterNumber + '장 ' : '') + (CH.chapterTitle || '');
  box.innerHTML = '<div class="recap-q">백지 뼈대 — ' + fmtText(title) + '</div>' +
    '<div class="review-set-row">장 제목만 보고 소주제를 먼저 적은 뒤 1층을 엽니다. 소주제마다 열쇠말을 적고 2층을, 화살표 사슬을 적고 3층을 열어 맞춰 봅니다. ' +
    '막힌 소주제는 「막힘」을 눌러 두면 다음에 그것만 모아 봅니다.</div>' +
    (nStuck || blankOnlyStuck ? '<div class="recap-toggle"><button class="recap-btn blank-only">' +
      (blankOnlyStuck ? '전부 보기' : '막힌 것만 보기 (' + nStuck + ')') + '</button></div>' : '') +
    '<details class="blank-layer" data-key="topics"><summary>1층 · 소주제 보기 (' + sk.length + ')</summary>' + items + '</details>';
  box.querySelectorAll('details[data-key]').forEach(function(d){
    // 「막힌 것만 보기」는 고른 것을 보려는 동작이라 1층을 열어 둔다
    if(opened[d.getAttribute('data-key')] || (blankOnlyStuck && d.getAttribute('data-key') === 'topics')) d.open = true;
  });
  box.hidden = false;
}
renderBlankRecall();
document.getElementById('blankRecall').addEventListener('click', function(e){
  var link = e.target.closest('.recap-link');
  if(link){ samePageReturn = captureJumpSnap(link); gotoSection(link.getAttribute('data-sec')); armJumpBack('recap'); return; }
  if(e.target.closest('.blank-only')){ blankOnlyStuck = !blankOnlyStuck; renderBlankRecall(); return; }
  var btn = e.target.closest('.blank-stuck');
  if(!btn) return;
  var id = btn.getAttribute('data-blank');
  if(blankStuck[id]) delete blankStuck[id]; else blankStuck[id] = true;
  saveChapterLearning();
  renderBlankRecall();
});
// ---- 자가점검 진행 현황 + 전부 '네'일 때 완료 액션 ----
var recapPicks = chapterLearning.recapPicks && typeof chapterLearning.recapPicks === 'object'
  ? chapterLearning.recapPicks : {};  // loId -> 'yes' | 'no'
function syncRecapPicks(){
  document.querySelectorAll('#recapList .recap-item').forEach(function(item){
    var yesBtn = item.querySelector('.recap-btn[data-val="yes"]');
    var noBtn = item.querySelector('.recap-btn[data-val="no"]');
    if(!yesBtn || !noBtn) return;
    var pick = recapPicks[yesBtn.getAttribute('data-lo')];
    yesBtn.classList.toggle('picked-yes', pick === 'yes');
    noBtn.classList.toggle('picked-no', pick === 'no');
    var linksEl = item.querySelector('.recap-links');
    if(linksEl) linksEl.hidden = pick !== 'no';
  });
}
function updateRecapStatus(){
  var los = CH.learningObjectives || [];
  var yes = 0, no = 0;
  los.forEach(function(lo){
    if(recapPicks[lo.id] === 'yes') yes += 1;
    else if(recapPicks[lo.id] === 'no') no += 1;
  });
  var html = '<div class="recap-status">' +
    '<span>점검 <b>' + (yes + no) + '</b> / ' + los.length + '</span>' +
    '<span>설명 가능 <b>' + yes + '</b></span>' +
    '<span>아직 헷갈림 <b>' + no + '</b></span>' +
  '</div>';
  // 완료 상자(섞어서 다시 풀기 · 다음 챕터)는 목록 **아래** #recapDone 에 둔다 — 마지막 항목을 체크한 자리에서
  //   이어지는 행동이라 위에 뜨면 스크롤을 거슬러 올라가야 한다(사용자 2026-10-07 「맨 아래에 … 떠야지 왜 맨 위에 뜨냐」).
  var doneHtml = '';
  if(los.length && yes === los.length){
    var currentChapterIndex = SUBJECT_NAV.findIndex(function(ch){ return ch.number === Number(CH.chapterNumber); });
    var nextChapter = currentChapterIndex >= 0 ? SUBJECT_NAV[currentChapterIndex + 1] : null;
    // ★ 다음 챕터는 **그 장의 첫 화면(학습목표)** 에서 시작한다 (사용자 2026-07-30).
    //   *"이전 장에서 다음 챕터로 가기 눌렀으면 다음 장에서 전에 뭔 위치로 있던간에
    //   [첫] 위치로 보내는게 맞아보여."* → 확인 결과 첫 화면은 이론이 아니라 **학습목표**다
    //   (*"아 이거 학습목표가 첫 화면이겠구나. 학습목표로 가야지"*).
    //   앞 장을 끝내고 넘어온 사람에게 그 장에서 예전에 멈췄던 자리를 복원하는 것은
    //   **읽는 흐름을 끊는다** — 복원은 '이어 읽기'의 장치이지 '새로 시작하기'의 장치가
    //   아니다. 두 진입을 쿼리로 구분한다. 값이 'lo'인 이유는 첫 화면의 page id 가 lo 라서다.
    var nextChapterAction = nextChapter
      ? '<a class="navbtn" href="' + esc(nextChapter.href) + '?start=lo">다음 챕터로 가기 →</a>'
      : '';
    // ★ 연습문제가 없는 장(개요 0장)에서는 '섞어서 다시 풀기'를 내지 않는다 (사용자 2026-07-30).
    //   *"자가점검에 지금 섞어서 다시 풀기는 이 경우는 제외해야 하지 않나. 연습문제 없잖아."*
    //   빈 탭을 숨기는 조치(test_overview_chapter_hides_empty_tabs)를 했으면서 **그 탭으로
    //   보내는 버튼은 그대로 뒀다** — 숨김과 진입점을 따로 고치면 이렇게 반쪽이 남는다.
    // ★ '숨긴 탭'도 여기서 함께 봐야 한다 — 숨김과 진입점은 같은 결함의 두 면이다(아래 선례).
    //   탭만 숨기고 이 버튼을 남기면 숨긴 연습문제로 보내는 문이 열린 채로 남는다.
    var hasProblems = (CH.problems || []).length > 0 && hiddenPages.indexOf('problems') === -1;
    // ★ **감춘 것과 원래 없는 것은 다른 상황이다** (2026-08-06 화면 검증에서 잡았다).
    //   둘을 한 문구로 묶으면 감춘 장에서 *"연습문제가 없습니다"* 라고 말하게 되는데,
    //   그 장에는 연습문제가 그대로 있다 — 화면이 독자에게 거짓을 말하는 셈이다.
    var problemsHidden = !hasProblems && (CH.problems || []).length > 0;
    // ★ 마지막 장에서는 '다음 장으로' 가 거짓말이 된다 (2026-08-12 지적: '8장까지 가면 수고하셨습니다류로 갈려야 한다').
    var goNext = nextChapter ? ' – 바로 다음 장으로 넘어가세요.' : ' – 여기가 이 과목의 마지막 장입니다. 수고하셨습니다.';
    var reviewLine = hasProblems
      ? '기억을 굳히려면 며칠 뒤 문제 탭을 섞어서 다시 풀어보세요.'
      : problemsHidden
        ? '이 장의 문제 탭은 지금 감춰 두었습니다' + goNext
        // 0장(과목 개요)과 요약·정리 장은 **원래** 연습문제를 만들 계획이 없다 — 지도·정리
        // 역할이라 절 단위 학습이 없고, 인출할 대상 자체가 없기 때문이다(AGENTS 「과목 개요와
        // 챕터 도입부」 절과 같은 논리). 그 둘을 '아직 없다'로 묶으면 화면이 독자에게 틀린
        // 말을 한다 — '아직'은 앞으로 채울 것이라는 약속인데 이 두 장은 채울 계획이 없다
        // (2026-08-06 0장에서 한 번 닫혔던 부류가 90장 신설로 재발했다, 2026-09-02).
        : (Number(CH.chapterNumber) === 0 || CH.theoryLabel === '정리')
          ? '이 장은 ' + (Number(CH.chapterNumber) === 0 ? '지도' : '정리') + ' 역할이라 문제가 없습니다' + goNext
          : '이 장에는 아직 문제가 없습니다' + goNext;
    // 응용 탭이 안 선 장(응용 몫 3개 미만 · 2026-12-04)에서는 숨은 탭으로 보내는 문을 열지 않는다
    var shuffleAction = hasProblems && (CH.problems || []).some(appliedProblem)
      ? '<button class="navbtn primary" id="recapShuffleBtn">지금 섞어서 다시 풀기 →</button>'
      : '';
    doneHtml = '<div class="recap-done">학습목표 ' + los.length + '개를 전부 스스로 설명할 수 있습니다 – 챕터 점검 완료!<br>' +
      reviewLine +
      '<div class="recap-actions">' + shuffleAction +
      nextChapterAction + '</div></div>';
  }
  document.getElementById('recapStatus').innerHTML = html;
  document.getElementById('recapDone').innerHTML = doneHtml;
  var b = document.getElementById('recapShuffleBtn');
  if(b) b.addEventListener('click', function(){
    shuffleOn = true;
    probOrder = fisherYates((CH.problems || []).length);
    wrongOnly = false;
    updateViewerSettings({shuffleProblems:true, wrongOnlyProblems:false});
    saveChapterLearning();
    syncProbTools();
    renderProblems();
    showPage('problems');
    window.scrollTo(0, 0);
  });
}

document.getElementById('recapList').addEventListener('click', function(e){
  var link = e.target.closest('.recap-link');
  if(link){
    samePageReturn = captureJumpSnap(link);
    if(link.hasAttribute('data-sec')){
      gotoSection(link.getAttribute('data-sec'));
    } else {
      gotoFormula(link.getAttribute('data-fid'));
    }
    armJumpBack('recap');  // 자가점검에서 점프해 온 동안만 복귀 칩 표시
    return;
  }
  var btn = e.target.closest('.recap-btn');
  if(!btn) return;
  var group = btn.closest('.recap-toggle');
  group.querySelectorAll('.recap-btn').forEach(function(b){ b.classList.remove('picked-yes', 'picked-no'); });
  var isYes = btn.getAttribute('data-val') === 'yes';
  btn.classList.add(isYes ? 'picked-yes' : 'picked-no');
  var linksEl = btn.closest('.recap-item').querySelector('.recap-links');
  if(linksEl) linksEl.hidden = isYes;
  recapPicks[btn.getAttribute('data-lo')] = isYes ? 'yes' : 'no';
  saveChapterLearning();
  updateRecapStatus();
});

function gotoSection(sid){
  readerReveal(document.getElementById('theory-' + sid));
  showPage('theory');
  var el = document.getElementById('theory-' + sid);
  if(el){ syncAnchorScrollOffset(); el.scrollIntoView({behavior:'auto', block:'start'}); }
}
function gotoFormula(fid){
  var idx = formulaIndexById[fid];
  if(idx === undefined) return;
  if(!isDerivCard(CH.derivation.formulas[idx])){
    // 요약 카드는 요약 탭 공식 모음에 있다(2026-11-24, 옛 공식 탭) — 그 탭을 열고 해당 카드로 내린다.
    showPage('summary');
    var el = document.getElementById('formula-card-' + fid);
    if(el){ syncAnchorScrollOffset(); el.scrollIntoView({block:'start'}); }
    return;
  }
  // 유도 카드는 이론 탭의 그 절 흐름 블록에 산다(2026-11-20) — 이론을 열고 그 카드(`#formula-<id>`)로 내린다.
  //   진도 밖 절에 있으면 그 절만 펴 본다(제목 줄 클릭과 같은 peek — 진도는 안 옮긴다).
  readerReveal(document.getElementById('formula-' + fid));
  showPage('theory');
  var host = document.getElementById('formula-' + fid);
  if(!host) return;
  var item = host.closest('.theory-item.out-of-range');
  if(item) item.classList.add('peek');
  syncAnchorScrollOffset();
  host.scrollIntoView({block:'start'});
}
// 이유가 달라도 연속된 전면 수정은 한 띠로 읽는다. 내용/개별 사유는 보존한다.
function reviewJoinAdjacentMarks(){
  Array.prototype.forEach.call(document.querySelectorAll('.review-mark'), function(el){
    el.removeAttribute('data-review-joined');
    el.removeAttribute('data-review-continues');
  });
  Array.prototype.forEach.call(document.querySelectorAll('.review-mark'), function(el){
    var prev = el.previousElementSibling;
    if(!prev || !prev.classList.contains('review-mark')) return;
    if(el.hasAttribute('data-note-quiet') || prev.hasAttribute('data-note-quiet')) return;
    if(el.classList.contains('rv-minor') || prev.classList.contains('rv-minor')) return;
    el.setAttribute('data-review-joined', '');
    prev.setAttribute('data-review-continues', '');
  });
}
// 유도 카드는 선택한 것만 DOM에 있으므로 id 요소 검색 전에 카드를 선택한다.
function openFormulaHash(hash){
  var match = /^#formula-(f-[A-Za-z0-9_-]+)$/.exec(hash || '');
  if(!match || formulaIndexById[match[1]] === undefined) return false;
  gotoFormula(match[1]);
  return true;
}
document.addEventListener('click', function(e){
  if(e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  var link = e.target.closest && e.target.closest('a.xlink');
  if(!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
  var url = new URL(link.href, window.location.href);
  if(url.origin !== window.location.origin || url.pathname !== window.location.pathname) return;
  // 같은 장에서는 기존 자가점검 링크처럼 카드만 전환한다. 새 탭 열기는 브라우저에 맡긴다.
  if(openFormulaHash(url.hash)) e.preventDefault();
});
window.addEventListener('hashchange', function(){ openFormulaHash(window.location.hash); });
function scrollCardToReadingPosition(el, topRatio){
  if(!el) return;
  // 유도 공식 카드(.fcard)는 스테퍼(공식 N/M 카운터)를 sticky 탭바 바로 아래에 앉힌다
  // → 위 히어로의 키워드는 스크롤로 숨기고, 카운터와 공식은 보이게 한다.
  // (카드 자체를 탭바 밑에 올리면 공식이 탭바에 가려서, 스테퍼를 기준점으로 삼는다.)
  // 문풀 카드(.pcard)도 같은 기준을 쓴다 — 23% 비율 착지는 카드 높이가 문항마다 달라 번호를 누를
  // 때마다 화면이 흔들렸다(2026-09-11 사용자 지적, 연습문제·유도처럼 위쪽 고정).
  if(el.classList.contains('fcard') || el.classList.contains('pcard')){
    var sec = el.closest('.page');
    var anchor = (sec && sec.querySelector('.stepper-bar')) || el;
    var tb = document.getElementById('tabbar');
    var foff = (tb ? tb.offsetHeight : 56) + 10;
    var ftop = anchor.getBoundingClientRect().top + window.scrollY - foff;
    window.scrollTo(0, Math.max(0, ftop));
    return;
  }
  var ratio = topRatio === undefined ? 0.23 : topRatio;
  var top = el.getBoundingClientRect().top + window.scrollY - Math.round(window.innerHeight * ratio);
  window.scrollTo(0, Math.max(0, top));
}

// ---- tab / page switching (remembers per-page scroll position within this session) ----
var currentPage = null;
var pageScroll = {};
/* 커버가 스크롤 밖으로 밀려 sticky 탭바가 화면 맨 위에 붙는 스크롤 위치.

   ★ **sticky 요소의 `offsetTop` 은 정적 위치가 아니라 '지금 붙어 있는 자리'다** (열린 날 2026-07-31,
   사용자 지적: *"이론 → 유도 같이 다음 버튼 눌러 넘어갈 때 첫 페이지 상단으로 이동시키라 했는데 안됐네"*).
   브라우저는 sticky 로 밀려난 박스를 기준으로 `offsetTop` 을 돌려주므로, 탭바가 화면 맨 위에 붙어 있는
   동안 이 값은 **그때의 scrollY** 와 같아진다. 실측(ch01, 이론 탭 맨 아래):
     `scrollY 16719 / tabbar.offsetTop 16719` → `scrollTo(0, 16719)` = **제자리**.
     유도 탭으로 바뀐 뒤 문서가 짧아지면(1806) 그 값이 최대 스크롤로 잘려 **첫 화면이 아니라 맨 아래**에 착지한다.
   즉 `startFromTop()` 은 제대로 돌고 있었고(저장 스크롤도 지웠다), **착지 좌표를 재는 자가 틀렸다.**
   그래서 2026-07-30·31 에 '다음' 동선을 두 번 고치고도 증상이 남았다 —
   맨 위 근처에서 누르면 값이 맞아 고쳐진 것처럼 보였기 때문이다.

   고친 형태: 잴 때만 sticky 를 풀어 **정적 위치**를 읽는다. `offsetTop`(= offsetParent 기준) 대신
   `rect.top + scrollY` 를 쓰는 이유는 위 조상에 `position:relative` 가 생겨도 문서 좌표를 유지하기 위함이다.
   잠금장치: `test_checks.py::test_next_button_starts_from_top` 의 「착지 좌표」 절. */
function tabTopScroll(){
  var tb = document.getElementById('tabbar');
  if(!tb) return 0;
  var prev = tb.style.position;
  tb.style.position = 'static';
  var top = tb.getBoundingClientRect().top + window.scrollY;   // 읽는 순간 리플로우가 강제된다
  tb.style.position = prev;
  return Math.max(0, Math.round(top));
}
var readerScale = Number(viewerSettings.readerScale) || 1;
// 하한 .7 — 폰(375px)에서 한 줄에 더 담으려 줄여 보는 쓰임(2026-11-27 사용자 「모바일로 보려는디 왜 90%까지밖에 축소안되지」).
//   옛 .9 는 근거 없이 clamp 에 박혀 있던 값. .7 이면 본문 15.5px → 약 10.9px, 그 아래는 폰에서 읽기 어렵다고 고른 값.
var READER_SCALE_MIN = .7, READER_SCALE_MAX = 2;
// 너비맞춤(fit-width)·초기화는 2026-09-13 에 뺐다 — 저장돼 있던 `readerFitMode` 는 등록부에서도 빼서 그냥 무시된다.
function setReaderScale(scale){
  readerScale = Math.max(READER_SCALE_MIN, Math.min(READER_SCALE_MAX, Math.round(scale * 100) / 100));
  document.documentElement.style.setProperty('--reader-scale', String(readerScale));
  updateViewerSettings({readerScale:readerScale});
  syncReaderScaleControls();
}
// 한계에 닿으면 그쪽 단추를 흐리고(aria-disabled — `.disabled =` 대입은 이 뷰어에서 정해진 자리뿐이다) 배율을 % 로 보인다
//   (2층 QA 2026-11-23: 한계에서도 단추가 그대로고 지금 배율이 안 보였다).
function syncReaderScaleControls(){
  var out = document.getElementById('zoomOut'), inn = document.getElementById('zoomIn'), lab = document.getElementById('zoomLabel');
  if(out) out.setAttribute('aria-disabled', readerScale <= READER_SCALE_MIN + 0.001 ? 'true' : 'false');
  if(inn) inn.setAttribute('aria-disabled', readerScale >= READER_SCALE_MAX - 0.001 ? 'true' : 'false');
  if(lab) lab.textContent = Math.round(readerScale * 100) + '%';
}
// 읽던 자리는 「절대 y」가 아니라 「화면 위쪽에 걸린 블록(id) + 그 블록 안 오프셋」으로 둔다 — 위쪽 내용이 바뀌거나 그림 · 글꼴이
//   늦게 그려져 높이가 달라져도 같은 줄로 돌아온다(사용자 2026-12-04 「새로고침하면 내가 있는 화면의 위치는 보존이 되어야 하는데
//   절대위치로 그냥 변경되나 자꾸 아래쪽으로 끌어당겨져서 불편해」). y 는 블록을 못 찾을 때의 대비로 같이 둔다.
// 재는 것: 화면 가운데 x · 위에서 READER_ANCHOR_Y px 지점의 요소에서 올라가며 처음 만나는 id 있는 요소(활성 페이지 안).
// 못 보는 것: id 가 바뀐(옮긴 · 지운) 블록 — 그때는 y 로 간다.
var READER_ANCHOR_Y = 120;   // 고른 값: 탭 줄 아래 첫 읽는 줄 높이
//   id 있는 조상(절 · 카드)만 잡으면 절 하나가 수천 px 라 그 안이 바뀌면 또 밀린다 — 조상에서 짚은 요소까지 자식 순번 길(path)을 같이 둔다.
function readerAnchor(){
  var page = document.querySelector('.page.active');
  var hit = document.elementFromPoint(Math.round(window.innerWidth / 2), READER_ANCHOR_Y);
  // 단락 사이 틈을 짚으면 큰 그릇(절 본문)이 잡힌다 — 그 아래로 내려가 그 높이를 지나는(또는 바로 다음) 자식 블록을 고른다.
  while(hit && hit.children && hit.children.length){
    var nx = null;
    for(var ci = 0; ci < hit.children.length; ci++){ var cr = hit.children[ci].getBoundingClientRect(); if(cr.height && cr.bottom > READER_ANCHOR_Y){ nx = hit.children[ci]; break; } }
    if(!nx || nx.getBoundingClientRect().top > READER_ANCHOR_Y + 400) break;
    hit = nx;
    if(hit.getBoundingClientRect().height < 200) break;
  }
  var el = hit, path = [];
  while(el && el !== document.body){
    if(el.id && page && page.contains(el) && !el.classList.contains('page')) return {id: el.id, path: path, off: Math.round(hit.getBoundingClientRect().top)};
    var par = el.parentElement;
    if(par) path.unshift(Array.prototype.indexOf.call(par.children, el));
    el = par;
  }
  return null;
}
// 저장한 길을 따라 내려가 그 요소를 찾는다 — 길이 끊기면 끊긴 데까지 간 요소를 돌려준다.
function readerAnchorEl(id, path){
  var el = id && document.getElementById(id);
  if(!el) return null;
  (path || []).forEach(function(i){ if(el && el.children[i]) el = el.children[i]; });
  return el;
}
function saveReaderPosition(){
  if(!currentPage) return;
  var a = readerAnchor();
  try { localStorage.setItem(chapterStoragePrefix + ':scroll', JSON.stringify({page:currentPage, y:window.scrollY, prac:pracIndex, aid:a ? a.id : null, apath:a ? a.path : null, aoff:a ? a.off : 0})); } catch(ignore) {}
}
try {
  if(!Number(viewerSettings.readerScale)){
    var legacyStoredScale = Number(localStorage.getItem(chapterStoragePrefix + ':zoom'));
    if(legacyStoredScale) readerScale = legacyStoredScale;
  }
} catch(ignore) {}
setReaderScale(readerScale);
document.getElementById('zoomIn').addEventListener('click', function(){ setReaderScale(readerScale + .1); });
document.getElementById('zoomOut').addEventListener('click', function(){ setReaderScale(readerScale - .1); });
// 맨 위로 — 한 화면 넘게 내려왔을 때만 보인다(문턱 = 창 높이). 움직임 없이 바로 간다(정지된 UI 규약).
(function(){
  var btn = document.getElementById('toTop');
  if(!btn) return;
  function sync(){ btn.hidden = window.scrollY < window.innerHeight; }
  window.addEventListener('scroll', sync, {passive:true});
  window.addEventListener('resize', sync);
  btn.addEventListener('click', function(){ window.scrollTo(0, 0); });
  sync();
})();
window.addEventListener('pagehide', saveReaderPosition);
// 펼친 정답 · 풀이 기억(사용자 2026-12-04 「너가 업뎃하는거때매 내가 보던거 다시 펼치고 하는게 합당하진 않잖아」) — 열쇠 = 가장 가까운
//   id 있는 조상 + 그 안의 q-answer 순번. 읽던 자리 복원(cards.js land)보다 먼저 다시 펼쳐 높이가 맞게 한다.
// 무엇을 재나: 판 확인 자동 새로고침이 직전에 남긴 표지(sessionStorage KEEP_OPEN_KEY)가 있나 — 있으면 다시 펼치고, 없으면
//   (F5 · 다른 장에 갔다 옴 · 새로 엶) 기억을 지워 접힌 채로 연다(사용자 2026-12-06 「너가 업데이트할때는 안닫히길 원하는데
//   내가 뭔가 할 때는 닫히길 원해 · 그래야 복습하기 용이하지」). 표지를 남기는 쪽은 cards.js 로컬 판 확인과 deploy_all BUILD_CHECK_JS.
// 대상은 정답 · 풀이(q-answer)만이 아니라 모든 details — 교재 표 값 · 예제 답 · 미니 문항 답 · 확인 문항이 빠져 업데이트 때 닫혔다
//   (사용자 2026-12-06 「업데이트 하면 펼친거 안닫히게 하라 했잖아 내가 안눌렀는데도 왜 자꾸 닫히게해」, 잰 값: ch12 details 136 중 q-answer 35).
// 못 보는 것: id 가 바뀐 카드는 접힌 채로 돌아온다 · 같은 id 조상 안에서 details 가 새로 끼면 순번이 밀려 엉뚱한 것이 펼쳐질 수 있다 ·
//   자동 새로고침 직후 사용자가 곧바로 F5 를 치면 표지는 이미 쓰여 접힌다.
var KEEP_OPEN_KEY = 'keep-open:' + location.pathname;
function openAnswerKey(d){
  if(d.matches("details.inline-detail")) return null;
  var host = d.parentElement && d.parentElement.closest('[id]');
  if(!host) return null;
  return host.id + '#' + Array.prototype.indexOf.call(host.querySelectorAll('details'), d);
}
function saveOpenAnswers(){
  var keys = [];
  document.querySelectorAll('details[open]').forEach(function(d){ var k = openAnswerKey(d); if(k) keys.push(k); });
  try { localStorage.setItem(chapterStoragePrefix + ':openDetails', JSON.stringify(keys)); } catch(ignore) {}
}
function restoreOpenAnswers(){
  var keys = [], keep = false;
  try { keep = sessionStorage.getItem(KEEP_OPEN_KEY) === '1'; sessionStorage.removeItem(KEEP_OPEN_KEY); } catch(ignore) {}
  try { localStorage.removeItem(chapterStoragePrefix + ':openAns'); } catch(ignore) {}   // 옛 열쇠(q-answer 순번) — 순번 기준이 바뀌어 버린다
  if(!keep){ try { localStorage.removeItem(chapterStoragePrefix + ':openDetails'); } catch(ignore) {} return; }
  try { keys = JSON.parse(localStorage.getItem(chapterStoragePrefix + ':openDetails') || '[]') || []; } catch(ignore) {}
  keys.forEach(function(k){
    var cut = k.lastIndexOf('#'), host = document.getElementById(k.slice(0, cut));
    var d = host && host.querySelectorAll('details')[Number(k.slice(cut + 1))];
    if(d && !d.open && !d.matches('details.inline-detail')) d.open = true;
  });
  if(typeof syncThWideFromDom === 'function') syncThWideFromDom();
}
document.addEventListener('toggle', function(e){ if(e.target && e.target.matches && e.target.matches('details')) saveOpenAnswers(); }, true);
window.addEventListener('scroll', saveReaderPosition, {passive:true});
// ---- 개요 장(0장)에서 원래 없는 탭은 숨긴다 ----
// 열린 날 2026-07-30 (열역학 ch00 렌더 검수). 0장은 **과목 지도**라 유도·문풀·연습문제가
// 처음부터 없다. 그런데 빈 컬렉션 안내가 *"아직 만들어지지 않았습니다"* 여서, 의도한 구성이
// 화면에서는 **미완성으로** 읽혔다. 안내 문구가 틀린 게 아니라 그 문구가 전제하는 상황
// ('나중에 채울 것')이 0장에는 해당하지 않는다 — 일반 챕터에서는 그 안내가 여전히 옳다.
// 그래서 문구를 고치지 않고 **0장에서만 탭 자체를 숨긴다.**
// 이 리포의 다른 과목도 0장을 쓰므로 공통 뷰어에서 처리한다.
// 예제·유도는 탭이 아니라 이론 절 안의 블록이다(2026-11-20) — 순서에서 뺐다. 옛 이름은 showPage 가 이론으로 돌린다.
// 교재 문제도 이론 절 흐름으로 옮겼다(2026-11-20) — 순서에서 뺐다.
var PAGE_ORDER = ['lo', 'theory', 'practice', 'problems', 'summary', 'recap'];   // 공식 탭은 요약 안 공식 모음으로(2026-11-24)
// 유도 탭의 카드인가 — 요약 카드(`kind: "summary"`)는 공식 탭이 맡는다(2026-09-19).
function isDerivCard(f){ return !!f && f.kind !== 'summary'; }
function formulaCards(){ return ((CH.derivation && CH.derivation.formulas) || []).filter(function(f){ return !isDerivCard(f); }); }
// ★ 숨길 수 있는 탭은 이 셋뿐이다 — 이론·학습목표·자가점검까지 숨기면 챕터가 빈 껍데기가 된다.
//   ★ 요약은 여기 안 넣는다 — 「선언 숨김」은 *내용이 있는데 지금 안 볼 때* 쓰는 것이고,
//     요약 탭은 그 장에 요약 절이 있으면 늘 보여야 한다(없으면 ⑵ 가 알아서 숨긴다).
//   ★ `example`·`derivation` 은 탭이 없어진 뒤(2026-11-20)에도 선언으로 받는다 — 그 장의 이론 절 흐름에서 예제·유도 블록을 뺀다.
var HIDEABLE_PAGES = ['example', 'derivation', 'formula', 'practice', 'problems'];
var PAGE_LABEL = {lo:'학습목표', theory:'이론', example:'예제', derivation:'유도', formula:'공식',
                  practice:'연습', problems:'응용', textbook:'교재 문제', summary:'요약', recap:'자가점검'};

// ★★ 이론 탭의 이름을 **장이 선언한다** (2026-08-27, 사용자 지적).
//
//   *"중간고사, 기말고사 모의고사에도 이거 이론보다는 요약? 정리? 그게 적절하지 않나"*
//
//   모의고사 장(91·92·93)과 과목 요약 장(90)의 이론 탭에 든 것은 이론이 아니라
//   **범위 요약과 푸는 법과 채점 뒤 할 일**이다. 그런데 탭 이름이 「01 이론」으로 박혀 있어
//   독자는 그 탭을 이론으로 읽고 지나친다 — 정작 시험 직전에 볼 자리가 거기다.
//
//   ★ **공통 뷰어가 과목·장을 알면 안 되므로 데이터가 선언한다**(AGENTS 「공통 도구에 과목별
//     사실을 박지 않는다」). 선언이 없으면 그대로 「이론」이다 — 다른 과목은 아무 영향이 없다.
//   ★ 이름이 한 곳에만 박히면 갈라진다. 탭 단추·「다음」 문구·되돌아가기 칩·소주제 목차·
//     자가점검의 절 링크가 **같은 변수 하나**를 읽게 한다.
var THEORY_LABEL = (CH.theoryLabel || '이론');
PAGE_LABEL.theory = THEORY_LABEL;
jumpBackLabel.theory = THEORY_LABEL;
(function(){
  var tab = document.querySelector('.tabbtn[data-tab="theory"]');
  if(tab) tab.textContent = THEORY_LABEL;
  var loNext = document.getElementById('loNextBtn');
  if(loNext) loNext.textContent = '다음: ' + THEORY_LABEL + ' →';
  var tocTitle = document.querySelector('.theory-toc-title');
  if(tocTitle) tocTitle.textContent = THEORY_LABEL + ' 소주제';
  var toc = document.getElementById('theoryToc');
  if(toc) toc.setAttribute('aria-label', THEORY_LABEL + ' 소주제');
  var tocList = document.getElementById('theoryTocList');
  if(tocList) tocList.setAttribute('aria-label', THEORY_LABEL + ' 소주제 목록');
})();
// ★★ 유도 탭의 이름은 **그 탭에 든 카드가 정한다** (2026-09-08, 사용자 재지적).
//
//   *"유도는 02 유도 탭 이것도 다른 과목에서 이렇게 안쓴다 지적했는데"*
//
//   이 탭에는 두 종류가 들어온다 — **유도**(앞에서 얻은 식을 받아 다음 식을 만든다)와
//   **공식 정리**(「A는 B로 정의한다」의 나열). 데이터가 `kind` 로 이미 가르고 있고
//   빌드도 그 선언으로 조판을 달리한다(원장 2026-08-12). 그런데 **탭 이름만 「유도」로
//   박혀 있었다.** 전 과목 실측(2026-09-08): 유도 503장 · 공식 정리 49장인데,
//   **계측공학은 18장 전부가 공식 정리**다 — 그 과목의 탭은 한 장도 유도가 아니면서
//   「02 유도」라고 적혀 있었다. 사용자가 본 것이 그것이다.
//
//   ★ **선언을 새로 만들지 않는다.** 이론 탭은 `CH.theoryLabel` 로 선언받지만(위) 그쪽은
//     기계가 알 수 없는 판단이고(모의고사의 「이론」이 요약인지), 이쪽은 **카드가 이미
//     스스로 말한다.** 선언을 늘리면 새 장마다 사람이 기억해야 하고, 그 망각이 바로
//     빈 탭 결함이 열린 경위다(아래 ⑵ 주석). 기계가 아는 것은 기계가 읽는다.
//   ★ 판정선은 **「유도가 한 장이라도 있으면 유도」**다. 섞여 있으면 더 무거운 쪽을 적는다 —
//     유도를 「공식 정리」로 부르면 독자가 그 탭을 넘긴다(잃는 쪽이 더 크다).
var DERIV_LABEL = (function(){
  var cards = ((CH.derivation && CH.derivation.formulas) || []);
  if(!cards.length) return '유도';
  var hasDerivation = cards.some(function(c){
    return (c && c.kind ? c.kind : 'derivation') === 'derivation';   // 미선언은 유도가 기본
  });
  return hasDerivation ? '유도' : '공식 정리';
})();
PAGE_LABEL.derivation = DERIV_LABEL;
jumpBackLabel.derivation = DERIV_LABEL;
// 탭은 없어졌다(2026-11-20) — 이 이름은 이론 절 흐름 블록의 머리(`renderSectionFlows`)가 읽는다.
var hiddenPages = (function(){
  var out = [];
  function push(name){ if(out.indexOf(name) === -1) out.push(name); }
  // ⑴ ★ 챕터가 **스스로 선언한** 숨김 (신설 2026-08-06).
  //   사용자: *"3~5장 문풀, 연습문제는 지우진 말고 숨겨만 놔줘 어차피 지금 안볼거니."*
  //   진도 모드(당분간 이론·유도만 본다)에서 안 볼 탭이 화면을 채우는 것을 막는다.
  //   **지우는 것과 다르다** — 데이터는 그대로 있고 `chNN.json` 의 `hiddenTabs` 한 줄을
  //   빼면 그대로 돌아온다. 그래서 검사·감사도 숨긴 콘텐츠를 계속 본다(품질이 안 썩는다).
  //   ★ 판단은 **데이터가 선언하고 공통 뷰어는 읽기만 한다** — 공통 파일은 어느 과목의
  //     몇 장인지 몰라야 한다(AGENTS 「공통 도구에 과목별 사실을 박지 않는다」).
  (CH.hiddenTabs || []).forEach(function(name){
    if(HIDEABLE_PAGES.indexOf(name) !== -1) push(name);
  });
  // ⑵ **비어 있는 탭은 어느 장에서든 숨긴다** (넓힘 2026-08-07).
  //   ⑴과 뜻이 다르다 — 이쪽은 '보여줄 것이 아직 없다', ⑴은 '있는데 지금 안 본다'.
  //   ★ 예전에는 `Number(CH.chapterNumber) === 0` 일 때만 봤다(2026-07-30). 근거는
  //     *"일반 챕터의 '준비 중' 안내는 옳은 정보다"* 였는데, **진도 모드**(이번 달은 이론·유도만
  //     만든다)에서는 그 안내가 옳은 정보가 아니라 **빈 탭 두 개**다. 사용자 지적:
  //     *"이번달은 분명 문풀, 연습문제 안한다고 숨겨두라고 이론, 유도만 다 끝내는게 목표라
  //     했는데? 왜 만든거야?"* — 실측 ch13·ch14 에 `03 문풀`·`04 연습문제` 탭이 떠 있었다.
  //   ★★ **왜 선언(`hiddenTabs`)을 늘리지 않고 「비어 있음」으로 판정하나.** 선언은 새 장을
  //     만들 때마다 사람이 기억해야 하고 **이번 결함이 정확히 그 망각이다** — ch12 에만 선언이
  //     있고 뒤에 만든 두 장에는 없었다. 비었는지는 기계가 늘 안다(AGENTS 규칙 7⑷:
  //     방지장치는 성실성이 아니라 기계여야 한다). 선언은 **내용이 있는데 감출 때**만 쓴다.
  if(!((CH.derivation && CH.derivation.formulas) || []).length) push('formula');
  push('practice');   // 문제 탭 머리로 합쳤다(2026-09-19) — 탭 단추는 늘 숨는다
  if(!(CH.problems || []).length) push('problems');
  push('textbook');   // 교재 문제는 이론 절 흐름으로 옮겼다(2026-11-20) — 탭은 늘 없다
  // 요약 절을 선언하지 않은 장(0장·모의고사·요약 장)에서는 이 탭이 아예 없다.
  //   공식 모음(옛 공식 탭)도 요약 탭에 산다 — 요약 절이 없어도 공식이 있으면 탭을 둔다.
  if(!summarySections().length && out.indexOf('formula') >= 0) push('summary');
  return out;
})();
hiddenPages.forEach(function(name){
  var btn = document.querySelector('.tabbtn[data-tab="' + name + '"]');
  if(btn) btn.hidden = true;
});
// ★ 응용 탭 = 변별(3~4단계)만 (2026-11-23 사용자 「응용은 이제 좀 심화 단계로 3~4단계 인거 모아두는거 아닌가 · 왜 응용에 기초가 있고
//   빈칸이 있지 이런건 이론에 있어야」 → 「응용 제안대로」). 기초 · 중급 문제는 이론 탭 절 흐름에 이미 있고(renderChapterProblems),
//   빈칸 풀이(기초 아닌 연습)는 절 흐름의 예제 다음 칸으로 옮겼다(renderSectionFlows). 판이 있는 장(모의고사)은 판 전체가 응용이라 그대로.
//   hiddenPages 에 'problems' 를 넣지 않는다 — 넣으면 이론 탭 절 흐름의 문제 칸까지 빠진다. 탭 단추만 숨긴다.
function appliedOnlyMode(){ return !CH.examMode && !examSetList() && !(Number(CH.chapterNumber) >= 90); }
// ★ 눈금(`level`)이 있는 문항은 눈금으로 가른다 (2026-11-24 사용자 「이론은 이론대로 모아볼 수 있게 하고 응용은 응용대로」 ·
//   「어려움과 약간 어려움 정도가 응용으로 가야하지 않나 · 공식 딸깍이 아니라 고민 좀 해야하는게 응용으로」 → 「일단 제안대로 해」).
//   눈금 6 이상 = 응용 탭만, 5 이하 = 이론 탭 절 흐름만(content.md 문제 설계 ⑵ 눈금표). 눈금이 없는 문항은 위 변별 규칙 그대로 —
//   과목마다 눈금을 다는 중이라 한 장 안에도 섞인다. 판이 있는 장(모의고사)은 눈금과 무관하게 판 전체.
var APPLIED_MIN_LEVEL = 6;
// ★ 문항은 한 자리에만 선다 · 응용 탭 안에서 변별(눈금 6~7 · 눈금 없으면 advanced)과 심화(눈금 8~10)를 묶음으로 가른다 ·
//   탭에 설 문항이 3개 미만이면 탭 없이 이론 흐름에 (2026-12-04 사용자 동역학 15장 「이론에 심화 2개 … 응용 탭 2개랑 겹치는거 아닌가」 ·
//   「기존의 응용과는 별개로 심화를 만들라 하지 않았나 8~10 난이도의」 · 「응용 탭 저렇게 2개 정도만 있을거면 차라리 이론 탭에」 →
//   「응용과 심화를 한 탭으로 엮어서 … 다만 난이도 구분은 가게 해야해」). 옛 판은 눈금 없는 변별을 응용 탭과 이론 흐름 「이 장 전체」
//   양쪽에 세웠고, 눈금 9~10 이 6~7 과 구분 없이 섞였다. theoryFlowProblem 은 appliedProblem 의 정확한 여집합이다
//   (판이 있는 장은 옛 동작 그대로 — 양쪽 전부).
var DEEP_MIN_LEVEL = 8;
var APPLIED_TAB_MIN = 3;   // 응용 탭을 세우는 최소 문항 수 — 2개짜리 탭은 이론 흐름에 두는 편이 낫다(위 사용자 판정)
function hasLevel(q){ return !!q && typeof q.level === 'number'; }
function deepProblem(q){ return !!q && appliedOnlyMode() && hasLevel(q) && q.level >= DEEP_MIN_LEVEL; }
// 변별 몫(탭에 설지와 무관) — 눈금 6~7, 눈금 없으면 advanced
function appliedTier(q){
  if(!q || !appliedOnlyMode() || deepProblem(q)) return false;
  return hasLevel(q) ? q.level >= APPLIED_MIN_LEVEL : q.difficulty === 'advanced';
}
function tabTier(q){ return appliedTier(q) || deepProblem(q); }
var appliedTabOn = null;
function appliedProblem(q){
  if(!q) return false;
  if(!appliedOnlyMode()) return true;
  if(appliedTabOn === null) appliedTabOn = (CH.problems || []).filter(tabTier).length >= APPLIED_TAB_MIN;
  return appliedTabOn && tabTier(q);
}
function isCheckpointProblem(q){ return !!(q && q.checkpoint && typeof q.checkpoint === 'object'); }
function chapterHasCheckpoints(){ return (CH.problems || []).some(isCheckpointProblem); }
function theoryFlowProblem(q){ return !appliedOnlyMode() || (!!q && !appliedProblem(q)); }
(function(){
  var btn = document.querySelector('.tabbtn[data-tab="problems"]');
  if(btn && appliedOnlyMode() && !(CH.problems || []).some(function(q){ return appliedProblem(q) || isCheckpointProblem(q); })) btn.hidden = true;
})();
// 진도 자(2026-09-18) 안에서 볼 것이 없는 탭 — 탭 단추는 남기되(훑어보기는 된다) 「다음·이전」
// 착지점에서는 건너뛴다. hiddenPages 는 로드 때 한 번 재므로 진도를 옮긴 뒤를 못 본다 — 그래서 매번 잰다.
// (사용자 2026-09-18 *"유도 볼게 없다면 그 다음인 문제로로 가야하고"*)
function pageEmptyInRange(name){
  if(name === 'formula') return !((CH.derivation && CH.derivation.formulas) || []).some(formulaInRange);
  if(name === 'practice') return true;
  if(name === 'problems') return !(CH.problems || []).some(function(q){ return itemInRange(q) && (appliedProblem(q) || isCheckpointProblem(q)); });
  if(name === 'textbook') return true;
  return false;
}
function nextVisiblePage(from){
  for(var i = PAGE_ORDER.indexOf(from) + 1; i < PAGE_ORDER.length; i++){
    var name = PAGE_ORDER[i];
    if(hiddenPages.indexOf(name) >= 0 || pageEmptyInRange(name)) continue;
    return name;
  }
  return 'recap';
}
// 뒤로 가기용 대칭 함수 (신설 2026-09-13, 예제 탭 도입과 함께) — derivPrevBtn·pracPrevBtn 이
// 「바로 앞 탭」을 하드코딩하고 있었는데, 예제 탭처럼 비어서 숨는 탭이 그 사이에 끼면 숨은
// 탭으로 되돌아가는 죽은 자리가 된다(nextVisiblePage 가 앞에서 이미 푼 것과 같은 문제).
function previousVisiblePage(from){
  for(var i = PAGE_ORDER.indexOf(from) - 1; i >= 0; i--){
    var name = PAGE_ORDER[i];
    if(hiddenPages.indexOf(name) >= 0 || pageEmptyInRange(name)) continue;
    return name;
  }
  return 'lo';
}
// 카드 마지막 장의 '다음' 문구 — 착지점이 숨김 때문에 달라지면 **문구도 그 자리를 말해야 한다**
// (2026-07-30 선례: 문구와 동작이 어긋나면 그 자체가 결함이다).
function lastCardLabel(from, normalNext, normalText){
  var to = nextVisiblePage(from);
  return to === normalNext ? normalText : '다음: ' + PAGE_LABEL[to] + ' →';
}

/* ★ 브라우저 뒤로가기가 **탭 이력**을 따라간다 (2026-09-18, 사용자: *"뒤로가는게 이게 이론에서
   예제 풀기 후 뒤로 가면 다시 이론으로 가야 하는데 그전에 다른 과목 봣음 글로 가네"*).

   왜 이런 꼴인가 — **URL 은 건드리지 않는다.** `#앵커` 는 이미 딥링크(`openFormulaHash` ·
   `DEEP_LINK_HASH`)가 쓰고 있어 탭 이름을 hash 에 넣으면 그 둘이 서로 덮는다. `pushState` 를
   URL 없이 부르면 주소는 그대로이고 **이력 항목만** 쌓인다.

   첫 항목은 `replaceState` 로 잡는다 — 안 잡으면 «이론 → 예제 → 뒤로»가 이력의 바닥을 넘어
   이전에 보던 다른 과목으로 나간다(그게 이 지적의 증상이다). 초기 진입에서 showPage 가 불리지
   않는 경로도 있어 `load` 에서 한 번 더 받친다. */
var tabHistoryStarted = false, restoringTab = false;
function syncTabHistory(name){
  if(restoringTab || !name) return;
  try {
    if(!tabHistoryStarted){ history.replaceState({vtab:name}, ''); tabHistoryStarted = true; }
    else if(!(history.state && history.state.vtab === name)){ history.pushState({vtab:name}, ''); }
  } catch(ignore) {}
}
window.addEventListener('popstate', function(e){
  var name = e.state && e.state.vtab;
  if(!name || name === currentPage) return;
  restoringTab = true;
  try { showPage(name); } finally { restoringTab = false; }
});
window.addEventListener('load', function(){
  if(tabHistoryStarted || !currentPage) return;
  try { history.replaceState({vtab:currentPage}, ''); tabHistoryStarted = true; } catch(ignore) {}
});
var workFiguresMemo = null;
function workHasFigures(){
  // 예제·문제 데이터 어딘가에 SVG 삽화가 있나 — 넓은 작업 화면을 켤지 정한다.
  if(workFiguresMemo === null){
    try{ workFiguresMemo = /<svg/i.test(JSON.stringify([CH.practice || [], CH.problems || []])); }
    catch(e){ workFiguresMemo = true; }
  }
  return workFiguresMemo;
}
// 숨은 탭에서 그려진 짝은 보일 때 맞춘다 — 탭을 바꾼 뒤 · 창 크기를 바꾼 뒤.
window.addEventListener('resize', function(){ clearTimeout(window.__figEqT); window.__figEqT = setTimeout(function(){
  document.querySelectorAll('#theoryList .fig-eq-fit').forEach(function(p){ p.classList.remove('fig-eq-fit', 'fig-eq-unpaired'); p.style.width = ''; });   // 창이 바뀌면 다시 잰다
  // 짝을 풀 때 그림에 박은 원래 폭(fitImagePair)도 걷는다 — 남겨 두면 다시 잴 때 넓은 폭으로 재 「짝」 판정이 나 폭 578 그림이 떠서 곁 글이 40px 기둥이 됐다
  //   (2026-11-27 기공 ch16 그림 16.59 · 16.61, 창 크기를 바꾼 뒤 재현).
  document.querySelectorAll('#theoryList .fig-text-pair > .lecfig-pair').forEach(function(f){ f.style.width = ''; });
  fitFigEqPairs();
}, 200); });
window.addEventListener('load', function(){ setTimeout(fitFigEqPairs, 300); });
// 수식의 앵커와 빈칸 단추는 처음부터 둔다. 무거운 수식 트리는 열린 쪽에서만 만든다.
function fillPageMath(name){
  var root=document.querySelector('.page[data-page="'+name+'"]');
  if(!root)return;
  if(!window.mathWatch && window.IntersectionObserver){
    window.mathWatch=new IntersectionObserver(function(entries){
      entries.forEach(function(e){if(e.isIntersecting){window.mathWatch.unobserve(e.target);fillEq(e.target);}});
    },{rootMargin:'320px 0px'});
    document.querySelectorAll('.deferred-eq').forEach(function(n){window.mathWatch.observe(n);});
    document.addEventListener('toggle',function(e){
      if(e.target.tagName==='DETAILS' && e.target.open)fillOpen(e.target);
    },true);
    window.addEventListener('beforeprint',function(){document.querySelectorAll('.deferred-eq').forEach(fillEq);});
  }
  function fillEq(n){
    if(!n.isConnected)return;
    window.fillingMath=true;
    try{n.outerHTML=v2Katex(n.dataset.eq);}finally{window.fillingMath=false;}
  }
  function fillOpen(el){
    el.querySelectorAll('.deferred-eq').forEach(function(n){

      if(window.mathWatch)window.mathWatch.unobserve(n);
      fillEq(n);
    });
  }
  if(name==='theory'){
    root.querySelectorAll('#theoryList > :not(.reader-away):not([hidden])').forEach(fillOpen);
  } else fillOpen(root);
}

function showPage(name, practiceEntryRatio){
  // ★ 시험 장에서는 채점 전에 자가점검으로 못 간다 — 답을 내기 전에 되짚기를 여는 길이다.
  //   막기만 하지 않고 **답안을 내는 자리로 데려간다**(막힌 이유가 화면에 보여야 한다).
  if(name === 'recap' && examLocksRecap()){
    var submit = document.querySelector('.exam-submit');
    if(submit) submit.scrollIntoView({block:'center', behavior:scrollMotion()});
    return;
  }
  // 연습은 문제 탭 머리로 합쳤다(2026-09-19) — 옛 이름으로 오는 이동(변경점 목록·되돌아가기)은 문제 탭으로.
  if(name === 'practice') name = 'problems';
  // 예제·유도 탭은 이론 절 안으로 합쳤다(2026-11-20) — 옛 이름(이력·저장 위치·되돌아가기)으로 오면 이론으로.
  if(name === 'example' || name === 'derivation') name = 'theory';
  // 교재 문제 탭도 이론 절 흐름으로 합쳤다(2026-11-20).
  if(name === 'textbook') name = 'theory';
  // 공식 탭은 요약 탭 「공식 모음」으로 옮겼다(2026-11-24) — 옛 이름으로 오면 요약을 열고 그 칸으로 내린다.
  var toFormulas = name === 'formula';
  if(toFormulas) name = 'summary';
  if(currentPage) pageScroll[currentPage] = window.scrollY;
  if(name === 'theory') readerSync();
  if(name === 'summary') renderFormulaList();
  var firstPracticeEntry = name === 'practice' && !Object.prototype.hasOwnProperty.call(pageScroll, name);
  document.querySelectorAll('.page').forEach(function(el){
    el.classList.toggle('active', el.getAttribute('data-page') === name);
  });
  document.querySelectorAll('.tabbtn').forEach(function(el){
    el.classList.toggle('active', el.getAttribute('data-tab') === name);
  });
  currentPage = name;
  fillPageMath(name);
  if(toFormulas) setTimeout(function(){ var fc = document.getElementById('formulaCollection'); if(fc && !fc.hidden){ syncAnchorScrollOffset(); fc.scrollIntoView({block:'start'}); } }, 0);
  setTimeout(fitAllEqChains, 0);                                 // 숨은 탭에서 그려진 연쇄식은 보일 때 잰다(fitEqChain)
  if(name === 'theory') setTimeout(fitFigEqPairs, 0);        // 좌우 배치 그림은 보일 때 맞춘다(fitFigEqPairs)
  syncTabHistory(name);
  document.getElementById('tabbar').setAttribute('data-theory-active', String(name === 'theory'));
  document.documentElement.classList.toggle('theory-active', name === 'theory');
  // 문풀 탭만 **작업 화면**이라 읽기 폭(640) 규칙에서 빠진다 — 가로 화면에서 2열로 펼치기 위해서다
  // (W-45. 640 은 *읽는 텍스트*의 폭이고 문풀 카드는 풀면서 보는 화면이다).
  // ★ 예제 탭(2026-09-13)은 같은 `.pcard` 마크업을 그대로 재사용하므로 이 클래스도 함께 쓴다 —
  //   전용 CSS를 새로 만들면 두 탭이 갈라질 자리가 생긴다.
  // ★ 넓힌 까닭이 「삽화(좌) · 답(우)」 2열이므로, 장의 예제·문제에 삽화가 하나도 없으면 넓히지 않고 읽기 폭에 둔다
  //   (2026-10-23 사용자 「삽화가 있을 때여야 가로가 길어져야 하는거 아닌가 · 가족은 삽화 넣을 일 없지 않았나」).
  //   카드는 한 장씩 그려지기도 해서 DOM 이 아니라 데이터로 본다 — 카드를 넘길 때 폭이 튀지 않는다.
  var wide = workHasFigures();
  document.documentElement.classList.toggle('practice-active', wide && name === 'practice');
  // 연습문제 탭도 같은 이유로 읽기 폭에서 뺀다 — 삽화(좌)와 정답(우)을 나란히 놓는 **작업 화면**이다.
  // 2026-08-01 사용자 요청. 실측 근거는 위 `html.problems-active` CSS 주석에 있다.
  document.documentElement.classList.toggle('problems-active', wide && name === 'problems');
  if(name === 'theory') fitThWideCards();
  if(name !== 'theory') setTheoryTocOpen(false);
  // 처음 여는 탭은 커버(챕터 표지) 아래, 즉 탭바가 화면 맨 위에 오도록 착지시킨다.
  // scrollTo(0,0)이면 커버가 화면을 채워 '01 이론…' 탭이 스크롤 밖으로 밀린다(2026-07-23 회귀).
  // 이미 본 탭이면 그 세션에서 보던 위치를 복원한다.
  if(Object.prototype.hasOwnProperty.call(pageScroll, name)) window.scrollTo(0, pageScroll[name]);
  else window.scrollTo(0, tabTopScroll());
  saveReaderPosition();  // 탭 전환도 즉시 저장 — 스크롤 안 해도 마지막 화면이 새로고침 후 유지된다 (2026-07-27)
  if(firstPracticeEntry){
    var entryCardSel = '#pracCard .pcard';
    requestAnimationFrame(function(){
      scrollCardToReadingPosition(document.querySelector(entryCardSel), practiceEntryRatio === undefined ? 0.16 : practiceEntryRatio);
    });
  }
  if(name === 'theory') syncTheoryTocFromScroll();
  syncKindFilter();
  // 숨은 페이지에서는 getBBox 가 0이라 칩이 안 깔린다 — 탭이 열리는 이 순간이 유일한 기회다.
  paintGivenChips(document);
  paintTextBacks(document);
}
// 떠 있는 탭 목록(사용자 2026-12-04 「학습목표 이론 응용 요약 자가점검 얘네들 스크롤 내리면 우측에 챕터 뜨는 쪽에 나타나게 하자 챕터 목차처럼
//   약간 흐릿하게」) — 탭 줄 아래끝이 화면 위로 지나가면 뜬다. 숨은 탭(장이 선언한 hiddenTabs · 0장)은 원본 단추가 안 보이면 뺀다.
//   누르면 원본 탭 단추를 누른 것과 같다(showPage · 점프 칩 닫기). 못 보는 것: 폰 폭(600 미만)에서는 띄우지 않는다 — 떠 있는 단추가 화면을 덮는다.
(function(){
  var bar = document.getElementById('tabbar');
  if(!bar) return;
  var rail = document.createElement('nav');
  rail.id = 'tabRail'; rail.setAttribute('aria-label', '탭'); rail.hidden = true;
  document.body.appendChild(rail);
  function build(){
    rail.innerHTML = '';
    bar.querySelectorAll('.tabbtn').forEach(function(b){
      if(b.hidden || b.offsetParent === null) return;
      var c = document.createElement('button');
      c.type = 'button'; c.textContent = b.textContent; c.setAttribute('data-tab', b.getAttribute('data-tab'));
      c.classList.toggle('active', b.classList.contains('active'));
      rail.appendChild(c);
    });
  }
  function sync(){
    var gone = bar.getBoundingClientRect().bottom < 0;
    if(gone && rail.hidden) build();
    rail.hidden = !gone;
    if(gone) rail.querySelectorAll('button').forEach(function(c){
      var b = bar.querySelector('.tabbtn[data-tab="' + c.getAttribute('data-tab') + '"]');
      c.classList.toggle('active', !!(b && b.classList.contains('active')));
    });
  }
  rail.addEventListener('click', function(e){
    var c = e.target.closest('button[data-tab]');
    var b = c && bar.querySelector('.tabbtn[data-tab="' + c.getAttribute('data-tab') + '"]');
    if(b) b.click();
    setTimeout(sync, 0);
  });
  window.addEventListener('scroll', sync, {passive:true});
  window.addEventListener('resize', sync);
  sync();
})();
document.getElementById('tabbar').addEventListener('click', function(e){
  var btn = e.target.closest('.tabbtn');
  if(!btn) return;
  document.getElementById('jumpBack').hidden = true;  // 직접 탭 이동 = 점프 흐름 종료
  showPage(btn.getAttribute('data-tab'));
});
/* ★ 하단 '다음: …' 버튼은 **처음부터 보는 동선**이라 그 탭의 맨 위에서 시작한다.
   (마지막에 보던 위치로 돌아가려면 헤더 탭으로 이동 — 그쪽은 이어보기를 유지한다.)

   ★ 카드형 탭(유도·문풀)에는 이 정책이 `derivIndex = 0` 형태로 이미 있었지만
   **스크롤형 탭(이론·자가점검)에는 빠져 있었다** — `showPage()` 가 `pageScroll[name]` 을
   복원하기 때문이다. 2026-07-30 사용자 지적: *"학습목표에서 다음: 이론 눌렀는데
   이론 첫 화면이 아니라 기존에 있던 페이지로 이동하네."*
   원인은 '빠뜨렸다'가 아니라 **정책이 카드 인덱스로만 표현돼 있어 스크롤형에는 적용될 자리가
   없었다는 것**이다. 그래서 두 형태를 `startFromTop()` 하나로 합친다. */
/* ★ 2026-07-31 재발 — **한 전이만 고쳤더니 나머지 넷이 그대로였다.**
   사용자: *"이론 → 유도, 유도 → 문풀, 문풀 → 연습문제, 연습문제 → 자가점검,
   자가점검 → 학습목표 다 똑같아 … 저번에 학습목표 → 이론만 지적했더니 딱 그것만 수정한 것 같음."*

   원인은 이 함수가 **탭 종류마다 절반씩만** 처리한 것이다:
     · 카드형(`derivation`)은 카드 인덱스만 0으로 돌리고 `pageScroll` 은 **안 지웠다**
       → `showPage` 가 옛 스크롤을 복원해 첫 카드의 위쪽이 잘린 채 착지한다.
     · 문풀(`practice`)·연습문제(`problems`) 로 가는 버튼은 이 함수를 **거치지도 않았다**.
   그래서 '맨 위에서 시작한다'는 정책이 다섯 전이 중 둘에만 살아 있었다.

   고친 형태: **스크롤 버리기는 모든 탭 공통**으로 하고, 카드형은 그 위에 인덱스 초기화를 더한다.
   그리고 모든 '다음' 버튼이 이 함수를 지나가게 한다 —
   잠금장치는 `test_checks.py::test_next_button_starts_from_top`(소스에서 직접 확인). */
function startFromTop(name){
  delete pageScroll[name];        // 스크롤형·카드형 공통 — 저장 위치를 버려야 탭 맨 위로 착지한다
  if(name === 'practice' || name === 'problems'){ pracIndex = 0; renderPracCard(); }
}
document.getElementById('loNextBtn').addEventListener('click', function(){
  startFromTop('theory'); showPage('theory');
});
document.getElementById('theoryNextBtn').addEventListener('click', function(){
  if(readerMove(1)) return;
  var target = nextVisiblePage('theory');
  startFromTop(target);
  showPage(target);
});
// 이론 탭 끝 「다음」 — 유도·예제가 절 안에 있으므로(2026-11-20) 이론 다음 보이는 탭(보통 공식·문제)으로 간다.
// 숨긴 탭이 있으면 문구도 실제 착지점을 말해야 한다 — 진도를 옮기면 비는 탭이 바뀌므로 다시 잰다.
function syncTheoryNext(){
  var btn = document.getElementById('theoryNextBtn');
  if(readerSteps && readerSteps.indexOf(readerId) >= 0 && readerSteps.indexOf(readerId) < readerSteps.length-1){
    btn.textContent = readerSteps[readerSteps.indexOf(readerId)+1] === '@end' ? '장 종합 →' : '다음 절 →';
    return;
  }
  btn.textContent = '다음: ' + PAGE_LABEL[nextVisiblePage('theory')] + ' →';
}
// 연습문제 다음은 **요약**이지만 그 장에 요약 절이 없으면 자가점검이다 — 착지점을 물어서 간다.
document.getElementById('probNextBtn').addEventListener('click', function(){
  var target = nextVisiblePage('problems');
  startFromTop(target); showPage(target);     // 요약·자가점검 둘 다 스크롤형이라 같은 부류다
});
document.getElementById('probNextBtn').textContent =
  lastCardLabel('problems', 'summary', '다음: 요약 →');
document.getElementById('summaryNextBtn').addEventListener('click', function(){
  startFromTop('recap'); showPage('recap');
});
// (SUBQ_KEY · SUBQ_SPLIT 선언은 위 `reviewSet` IIFE 직전 `ui.js#c` 로 올렸다 — 2026-09-18 / 2026-12-08 호이스팅 결함)
var GANA_KEY = /^\*{0,2}\(([가-하])\)\*{0,2}(?![\uAC00-\uD7A3])[\s:\uFF1A]*/;
var GANA_SPLIT = /(?:^|\n+|\s+)(?=\*{0,2}\([가-하]\)\*{0,2}(?![\uAC00-\uD7A3])(?:\s|[:\uFF1A]))/;
// ---- 교재 문제 (2026-09-13 탭 신설 → 2026-11-20 이론 절 흐름으로) ----
// 절 하나 = 이론 → 유도 → 예제 → 그 절의 교재 문제(사용자 「절별로 이론 ~ 문제 한 사이클로 가는게 더 문제 푸는거에 있어 유리」).
// 교재 문제가 놓일 절 — 진도 판정도 이 자리가 맡는다(그 절이 접히면 함께 접히고, 안 묶인 것은 「이 장 전체」와 같은 규칙).
//   textbookProblems: ⑴ 문항 `section` ⑵ 학습목표 연결(`objectives`)의 `relatedSections` 중 흐름 자리가 있는 첫 절.
//   presolvedTextbook: ⑴ 문항 `section` ⑵ 빌드가 붙인 `flowSections` 중 마지막 유효 절.
//   어느 쪽도 못 대면 '' — 「이 장 전체」 블록 끝.
function textbookFlowSection(it, boxes, ps){
  var cands = [];
  if(it && it.section) cands.push(it.section);
  if(ps){
    var fs = ((it && it.flowSections) || []).filter(function(s){ return s && boxes[s]; });
    if(fs.length) cands.push(fs[fs.length - 1]);
  }
  else {
    var los = {};
    (CH.learningObjectives || []).forEach(function(lo){ if(lo && lo.id) los[lo.id] = lo; });
    ((it && it.objectives) || []).forEach(function(o){ cands = cands.concat((los[o] && los[o].relatedSections) || []); });
  }
  for(var i = 0; i < cands.length; i++) if(cands[i] && boxes[cands[i]]) return cands[i];
  return '';
}
// 번호 여럿을 묶은 카드의 답을 번호마다 가른다 — 「1–9C: …」 문단이 한 번호의 답, 「묶어 보기: …」 는 맨 뒤.
// 사용자 2026-10-07 「답 뜨는건 1-9 한번 1-10 한번 각각 뜨게 하고 그다음 묶어보기 · 답만 맞춰보려는거야」
// (FLU01-TB-MULTI-REF-ANSWER). 번호가 둘 미만이거나 답에 「번호:」 문단이 둘 미만이면 null — 종전 한 덩어리.
function textbookAnswerParts(it){
  var ref = String(it.ref || '').replace(/\([^()]*\)/g, '');
  var toks = [];
  ref.split('·').forEach(function(p){
    p = p.trim();
    if(!p) return;
    var sharp = p.match(/#\d+/g);
    if(sharp){ toks = toks.concat(sharp); return; }
    if(/^[a-z]$/.test(p) || /\s[a-z]$/.test(p)) return;
    toks.push(p);
  });
  if(toks.length < 2) return null;
  var parts = [], rest = [], cur = null;
  (Array.isArray(it.answer) ? it.answer.join('\n\n') : String(it.answer || '')).split(/\n\s*\n/).forEach(function(para){
    var t = para.trim();
    if(!t) return;
    var hit = toks.filter(function(k){ return t.indexOf(k + ':') === 0; })[0];
    if(hit){ cur = {ref: hit, text: t.slice(hit.length + 1).trim()}; parts.push(cur); return; }
    if(t.indexOf('묶어 보기:') === 0){ cur = null; rest.push(t); return; }
    if(cur) cur.text += '\n\n' + t; else rest.push(t);
  });
  return parts.length >= 2 ? {parts: parts, rest: rest.join('\n\n')} : null;
}
// 이론 절 흐름의 「교재 문제」 칸을 채운다 — renderSectionFlows 가 흐름 자리를 다시 그린 뒤 부른다.
// 출처 머리(textbookProblems.source·note)는 그 문항이 처음 놓인 칸에 한 번만 단다.
// 표지 「… 기준.」 의 책과 같은 책인가 — 판(7ed)·장 꼬리(— Chapter 8 in Review)를 떼고 앞머리로 견준다.
// 앞머리 견주기는 표지가 저자부터(「표준 규약·표준 규약, Manufacturing …」), 출처가 제목부터(「Manufacturing … 8th ed. (표준 규약, 표준 규약)」)
//   쓰면 갈렸다 — 기공 10장에서 교재명이 표지 아래 또 찍혔다(사용자 2026-11-20 「교재는 맨 위에 적혀져있는데 왜 또 적히냐니까 아까 지적했었잖아」).
//   그래서 순서를 안 보고 네 글자 이상 낱말(저자·제목)의 겹침으로 잰다: 셋 이상 겹치고 작은 쪽의 60% 이상이면 같은 책.
//   문턱 근거: 같은 책 실측 5/5 겹침, 다른 책(같은 저자 다른 제목)은 저자 1~2 낱말만 겹친다. 잠금 test_tb_same_as_cover_ignores_word_order.
function tbBookWords(s){
  var w = {};
  String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').forEach(function(t){
    if(t.length >= 4 && !/^\d/.test(t) && ['units', 'edition', 'chapter', 'review'].indexOf(t) < 0) w[t] = 1;
  });
  return Object.keys(w);
}
function tbSameAsCover(src){
  var book = tbBookWords(String(src || '').split(' — ')[0]);
  if(!book.length) return false;
  // 표지가 한글 책 이름이면 원서 이름(CH.baseTextbook — 과목 index.json)과도 견준다(2026-11-21 고체역학, 같은 부류 세 번째)
  var refs = [((document.querySelector('.cover-sub') || {}).textContent || '').replace(/\s*기준\.?\s*$/, ''), CH.baseTextbook || ''];
  return refs.some(function(r){
    var cover = tbBookWords(r);
    if(!cover.length) return false;
    var shared = book.filter(function(t){ return cover.indexOf(t) >= 0; }).length;
    return shared >= 3 && shared >= 0.6 * Math.min(cover.length, book.length);
  });
}
// 교재 문항 지문(비공개판 덧그림 `textbookPrompts` 가 실어 준다 — render.apply_private_overlay). 번호 머리 + 지문.
function tbPromptHtml(it, ref){
  var p = it.prompts && it.prompts[ref];
  if(!p) return '';
  // 그림이 있으면 지문의 「(그림: 교재 …)」 자리표를 그림으로 바꾼다
  var fig = tbFigHtml(ref);
  if(fig) p = String(p).replace(/\s*\(그림: 교재[^)]*\)/g, '');
  return '<div class="tb-prompt"><span class="tb-prompt-n">' + fmtText(ref) + '</span>' + fmtBlockText(p) + fig + '</div>';
}
// 교재 문제 그림(비공개판 — render.textbook_problem_figures). 화면 폭 = 자른 화소 × 0.64: 자를 때 pt 당 2.5px 이고
//   교재 본문 9.5pt 가 화면 본문 15.5px 이 되는 비(약 1.6 css px / pt)로 놓아 그림 속 글자가 본문과 비슷하게 읽힌다.
function tbFigHtml(id){
  var tf = CH.textbookFigures;
  if(!tf) return '';
  var key = (tf.ids || {})[String(id || '').trim()];
  var f = key && (tf.figures || {})[key];
  if(!f) return '';
  if(f.svg) return '<figure class="ps-fig ps-fig-svg">' + f.svg + '</figure>';
  return '<figure class="ps-fig"><img src="' + f.image + '" alt="교재 문제 ' + esc(String(id)) + ' 그림" width="' +
    Math.round(f.w * 0.64) + '" loading="lazy"></figure>';
}
function fmtBlockText(s){ return String(s).split(/\n{2,}/).map(function(b){ return '<div class="tb-prompt-p">' + fmtText(b) + '</div>'; }).join(''); }
function renderTextbook(){
  var boxes = {};
  document.querySelectorAll('#theoryList .sec-flow[data-flow-sec]').forEach(function(b){ boxes[b.getAttribute('data-flow-sec')] = b; });
  var tb = CH.textbookProblems || {};
  var groups = {}, order = [];
  function add(sid, html){ if(!groups[sid]){ groups[sid] = []; order.push(sid); } groups[sid].push(html); }
  var headDone = false;
  // 미리 푼 교재풀이가 절 흐름을 맡는 장이면 옛 안내 카드(textbookProblems — 장 끝 복습 묶음)는 절 흐름에 끼우지 않고
  //   장 끝 반복용 칸으로 모은다 — 사용자 2026-11-20 「예제 밑에 교재 문제를 그냥 갖다 붙이면 어떡하냐 · 처음에 영어가 나오는게 맞아? ·
  //   문제 난이도 순서」, 「이전에 만든걸 그냥 생각없이 그대로 재활용하면」. 절 흐름 = 소개념 핵심, 장 끝 = 반복.
  var psOwnsFlow = ((CH.presolvedTextbook || {}).items || []).length > 0;
  var reviewHtml = '', reviewN = 0;
  checkableTextbookItems().forEach(function(it){
    if(psOwnsFlow){ reviewHtml += textbookCardHtml(it); reviewN++; return; }
    var sid = textbookFlowSection(it, boxes, false);
    var head = '';
    // 출처 머리는 표지의 주교재와 다른 책(부교재)일 때만 단다 — 같은 책이면 표지가 이미 말했다
    //   (사용자 2026-11-20 「교재가 달라지는 부교재같은걸 쓸 경우에 나타내는게 합당하지 않아?」). 제작 메모(note)는 독자 몫이 아니라 안 단다.
    if(!headDone && tb.source && !tbSameAsCover(tb.source)){
      headDone = true;
      head = '<div class="tb-head">' + fmtText(tb.source) + '</div>';
    }
    add(sid, head + textbookCardHtml(it));
  });
  // 반복용 칸은 접지 않는다 — 접으면 있는지도 모른다(사용자 2026-11-20 「반복용 저렇게 접혀져있으면 있는지도 모르겠다 왜 접어놓은거지」).
  if(reviewHtml) add('', '<div class="tb-rest"><div class="tb-rest-title">반복용 — 장 끝 복습 문제 ' + reviewN + '묶음</div>' + reviewHtml + '</div>');
  var ps = CH.presolvedTextbook;
  // 절 흐름에는 소개념마다 대표 한 문제만, 나머지는 장 끝 「반복용」 으로 — 사용자 2026-11-20 「8.2에 대해 그냥 1~22로
  //   쑤셔넣은건 좀 너무 · 절마다 핵심 2~3문제는 너무 적은거같은데 하나의 절에 대해서도 소 개념이 좀 있지 않나 · 반복용은 맨 마지막」.
  //   소개념 = 문항 `method` 글 그대로(교재풀이가 문항마다 적은 방법). 데이터가 `core: true` 를 하나라도 달았으면 그 표시가 우선한다.
  //   절마다 최대 PS_CORE_MAX 개 — 고른 값: 실측 8.2절 방법 종류 7, 한 화면에 카드 6장이면 절 흐름이 이론보다 길어지지 않는다.
  var PS_CORE_MAX = 6;
  var psItems = (ps && ps.items) || [];
  var psFlagged = psItems.some(function(it){ return it.core === true; });
  var psSeen = {}, psCount = {}, psRest = [];
  psItems.forEach(function(it){
    var sid = textbookFlowSection(it, boxes, true);
    var key = sid + '|' + String(it.method || it.id || '').trim();
    var core = psFlagged ? it.core === true : !psSeen[key];
    if(sid && core && (psCount[sid] || 0) < PS_CORE_MAX){
      psSeen[key] = 1; psCount[sid] = (psCount[sid] || 0) + 1;
      add(sid, presolvedCardHtml(it));
    } else if(psFlagged) return;
    else if(sid) psRest.push({sid: sid, it: it});
    else add('', presolvedCardHtml(it));
  });
  // `core: true` 를 단 장은 고른 문항만 싣고 나머지는 화면에서 뺀다(데이터는 교재풀이에 그대로) — 사용자 2026-11-22
  //   「문제가 적절하게 필요한것만 핵심 위주로 체화할 수 있게 가기보단 그냥 문제양으로 압도하는 느낌」(유체 5장 133문항 · 6장 104문항).
  if(psRest.length){
    var restHtml = '', lastSid = null;
    psRest.forEach(function(r){
      if(r.sid !== lastSid){
        lastSid = r.sid;
        var s = sectionById[r.sid];
        restHtml += '<div class="tb-rest-sec" data-sec="' + esc(r.sid) + '">' + (s ? theoryHeadingHtml(s) : esc(r.sid)) + '</div>';
      }
      restHtml += presolvedCardHtml(r.it);
    });
    add('', '<div class="tb-rest"><div class="tb-rest-title">반복용 — 절마다 남은 교재 문제 ' + psRest.length + '개</div>' + restHtml + '</div>');
  }
  Object.keys(boxes).forEach(function(sid){
    var box = boxes[sid];
    var old = box.querySelector('.sec-flow-textbook');
    if(old) old.parentNode.removeChild(old);
    var list = groups[sid] || [];
    if(list.length){
      if(!sid && !box.querySelector('.sec-flow-title')) box.insertAdjacentHTML('afterbegin', '<div class="sec-flow-title">이 장 전체</div>');
      box.insertAdjacentHTML('beforeend', '<div class="sec-flow-part sec-flow-textbook"><div class="sec-flow-head">교재 문제' +
        (ps && ps.textbook && !tbSameAsCover(ps.textbook) ? ' — ' + fmtText(ps.textbook) : '') + '</div>' + list.join('') + '</div>');
    } else if(!sid && !box.querySelector('.sec-flow-part')){
      box.innerHTML = '';
    }
    if(sid) box.hidden = !box.children.length;
  });
  // 장 끝 문제 칸은 교재 문제 다음, 맨 끝 — 안에서 syncChapterFlow 를 부른다. 칸마다 한글 지문 → 영문 지문 순서도
  //   거기서 한 번에 세운다(orderFlowByLang — 교재 카드 · 반복용 묶음 · 우리 문제를 함께 잰다).
  try { renderChapterProblems(); }
  catch(err){ console.error('[viewer] 장 끝 문제 칸 실패', err); syncChapterFlow(); }
  applyPresolvedFilter();
  syncKindFilter();
}
// 교재 문제 검색 색인 — 화면에 보이는 글자만 담는다: 태그 · LaTeX 명령(\frac · \sigma …) · 기호 글자(\ { } $ ^ _)를 뺀 것.
//   색인에 마크업 원문이 들어 있어 「\」 한 글자가 유체역학 ch03 182장 중 176장을 잡았다(2층 QA 2026-11-23). 속성에 넣으려 이스케이프도 여기서.
function plainSearchKey(raw){
  var s = String(raw == null ? '' : raw).replace(/<[^>]*>/g, ' ').replace(/\\[A-Za-z]+/g, ' ').replace(/\\[,;:! ]/g, ' ')
    .replace(/[\\{}$^_~]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function textbookCardHtml(it){
    // ★ 교재문제는 「풀이 해설」 접힘을 쓰지 않는다 (2026-09-18, 사용자: *"풀이 해설은 필요없어보여 …
    //   문제에서 풀이는 핵심 위주에 간략하게"*). 접힘은 문풀·연습문제 쪽 판정(2026-09-13)이고,
    //   여기는 답 바로 아래 한두 줄이라 접으면 여는 품만 든다.
    var tbGov = tbGoverningSplit(it.outline || []);
    var outline = tbStepsHtml(tbGov ? tbGov.rest : (it.outline || []));
    var split = textbookAnswerParts(it);
    var keyStage = (it.why || it.topic) ? '<div class="sol-stage"><div class="sol-stage-head">핵심' + (it.topic ? ' · ' + fmtText(it.topic) : '') + '</div>' +
      (it.why ? '<div class="tb-why' + reviewClass(it, 'why') + '">' + fmtText(it.why) + '</div>' : '') + '</div>' : '';
    // 교재가 「Graph …」 를 묻는 문항의 풀이 그림 — 답을 펼친 뒤에만 보이게 해설 칸에 둔다
    //   (2026-10-11 사용자 「7.1 #16은 graph문제잖아 왜 안그려?」 M207-TB-GRAPH-MISSING).
    var solDiag = renderDiagrams(it.solutionDiagrams, it);
    var tbKey = plainSearchKey([it.id || '', it.ref || '', it.topic || '', it.answer || ''].join(' '));
    // 교재 카드도 우리 문제 카드와 같은 자가 채점을 단다(사용자 2026-11-24 「같은 이론인데 어떤건 자가채점이 있고 어떤건 없네」).
    var tbMk = tbMarks[it.id];
    return '<article class="qcard tb-card' + (isRedoMark(tbMk) ? ' mk-redo' : '') + reviewClass(it, 'answer') + '" id="tb-' + esc(it.id) + '" data-tbid="' + esc(it.id || '') + '" data-ps-key="' + tbKey + '">' +
      // 번호 뒤 「 — 」 부터는 덧붙인 설명이라 작은 글자로(2026-09-19 사용자 「얘넨 글자 작아도 됐잖아 엑서사이즈만 크게」).
      '<div class="tb-top"><div class="tb-ref">' + (function(r){
        var s = String(r || ''), k = s.indexOf(' — ');
        return k < 0 ? fmtText(s) : fmtText(s.slice(0, k)) + ' <span class="tb-ref-note">— ' + fmtText(s.slice(k + 3)) + '</span>';
      // 주제(topic)는 접힘 밖에 두지 않는다 — 「시스템, 주위, 경계와 검사체적」이 그 자체로 힌트다(2026-10-07 사용자
      //   「답 공개한 후에 나타나는게 맞지 않나 · 저거 자체가 힌트잖아 · 이론~문제를 거친 뒤 시험 대비로 푸는 건데」 SYS-20261007-TEXTBOOK-TOPIC-HINT).
      })(it.ref) + '</div>' + tbDoneBtn(it.id) + '</div>' +
      // ★ 「왜 이 문항인가」는 접힘 **안**에 둔다 (2026-09-18, 사용자: *"얘네들은 보이는거자체가 좀
      //   힌튼데 문제 바로 보게 해야하는데 이거에 시선 끌리는게 아니라"*). 밖에 두면 교재를 펴기 전에
      //   방법이 먼저 읽힌다 — 이 카드의 목적은 번호를 주고 스스로 풀게 하는 것이다.
      // ★ 펼친 안을 핵심 · 답 · 해설 세 칸으로 가른다 — 문제 탭의 네 칸 머리(sol-stage)와 같은 꼴(2026-10-07 사용자
      //   「처음에 핵심 · 밑에가 답 · 그 밑에가 해설 아닌가? 시선이 그냥 답에만 쏠리는데 · 문제에 있는것마냥」 SYS-20261007-TEXTBOOK-CARD-STAGES).
      // 번호마다 답을 따로 펼친다 — 답만 하나씩 맞춰 보게(위 textbookAnswerParts). 묶어 보기·핵심·해설은 아래 접힘.
      (split ? textbookSplitHtml(it, split, keyStage, solDiag) :
      Object.keys(it.prompts || {}).map(function(r){ return tbPromptHtml(it, r); }).join('') +
      // 핵심 칸은 맨 앞에 남긴다(2026-10-07 판정 「처음에 핵심 · 밑에가 답」) — 그 뒤는 문제 카드와 같은 칸 · 같은 순서(solStagesHtml).
      '<details class="q-answer"><summary>' + SOL_ANSWER_SUMMARY + '</summary>' +
        keyStage +
        solStagesHtml({
          answer: '<div class="q-ans-val' + reviewClass(it, 'answer') + '">' + renderAnswer(it.answer || '') + '</div>',
          governing: tbGov ? '<div class="q-outline-wrap' + reviewClass(it, 'outline') + '">' + tbStepsHtml(tbGov.governing) + '</div>' : '',
          analysis: (outline || solDiag) ? '<div class="q-outline-wrap' + reviewClass(it, 'outline') + '">' + outline + '</div>' + solDiag : ''
        }) +
        textbookReviewLinks(it) +
      '</details>') + (it.id ? selfmarkHtml('data-tb', it.id, tbMk, 'theory') : '') + '</article>';
}
// 교재풀이 풀이 한 걸음을 예제 풀이틀과 같은 조판으로 — 한글 든 조각은 글 줄, 한글 없는 식 조각은 TeX 로 바꿔 KaTeX 식 줄(연쇄식은 eqchain).
//   왜: 줄만 갈라도 식이 글자 렌더러로 남아 「h_1 = 244.09」 가 본문 글꼴 · 분수만 KaTeX 로 들쭉날쭉했다(사용자 2026-12-04 「예제는 되게 nice하게
//   풀이가 깔끔하니 보기 좋은데 왜 문제 풀이는 저모양일까」 — 같은 날 두 번째 지적).
//   바꾸는 것(식 조각의 \( \) 밖만): × → \times · 두 글자 이상 첨자 → _{\mathrm{…}} · 낱말(COP · max) → \mathrm · 숫자 뒤 단위는 v2Units 몫.
//   못 보는 것: 바꾼 TeX 가 KaTeX 에서 오류면 옛 글 줄로 되돌린다(psTexOk) — 화면이 깨지지는 않지만 그 줄은 옛 꼴로 남는다.
var PS_FN_WORDS = {sin: 1, cos: 1, tan: 1, ln: 1, log: 1, exp: 1, sinh: 1, cosh: 1, tanh: 1, max: 0, min: 0};
function psPlainToTex(seg){
  var keep = [];
  var t = seg.replace(/\\\(([\s\S]*?)\\\)/g, function(_, m){ keep.push(m); return '\u0000' + (keep.length - 1) + '\u0000'; });
  // 글 속 % 는 KaTeX 주석 문자라 그 뒤가 통째로 사라졌다(응열 12.39 「= 52.5 %).」 → 「= 52.5」, 사용자 2026-12-06 화면 검수) — \% 로.
  t = t.replace(/(^|[^\\])%/g, '$1\\%');
  t = t.replace(/[.。]\s*$/, '').replace(/×/g, ' \\times ').replace(/÷/g, ' \\div ').replace(/−/g, '-').replace(/≈/g, ' \\approx ');
  t = t.replace(/_([A-Za-z]{2,}|[0-9]{2,})/g, '_{\\mathrm{$1}}');
  t = t.replace(/,\s+/g, ',\\quad ');   // 값 나열 쉼표 — KaTeX 는 쉼표 뒤를 붙여 그린다
  t = t.replace(/(^|[^\\A-Za-z_{])([A-Za-z]{2,})(?![A-Za-z}])/g, function(m, pre, w){
    if (PS_FN_WORDS[w] === 1) return pre + '\\' + w + ' ';
    return pre + '\\mathrm{' + w + '}';
  });
  t = t.replace(/(\d)\s+\\mathrm\{/g, '$1\\,\\mathrm{');   // 숫자 뒤 낱말 단위(ton · rpm) — v2Units 가 모르는 것도 띄운다
  // 「kg/s」 · 「kJ/s」 의 한 글자 분모가 기울임 s 로 남았다 — 앞 단위와 한 \mathrm 으로(응열 12.70, 사용자 2026-12-06 화면 검수).
  t = t.replace(/\\mathrm\{([A-Za-z]+)\}\/([A-Za-z])(?![A-Za-z}])/g, '\\mathrm{$1/$2}');
  // 「°C」 의 C 는 기울임 변수 C 로 그려졌다(식 안 · 꼬리 둘 다) — 똑바른 C 와 위 첨자 도로.
  return t.replace(/\u0000(\d+)\u0000/g, function(_, i){ return keep[+i]; }).replace(/°\s*C(?![A-Za-z])/g, '{}^{\\circ}\\mathrm{C}');
}
function psTexOk(tex){
  if (typeof window === 'undefined' || !window.__V2 || !window.katex) return false;
  try { katex.renderToString(tex, {throwOnError: true, strict: 'ignore', trust: true}); return true; } catch(e){ return false; }
}
function psStepHtml(s){
  // 파이프 표 걸음(머리 줄 + |---| 줄)은 표로 — 식 줄로 보내면 「|Ar|0.30|39.94|…」 한 줄로 늘어져 가로 스크롤이 생겼다
  //   (응열 12.2~12.6, 사용자 2026-12-06 화면 검수).
  if (/^\s*\|.*\|\s*$/m.test(s) && /^\s*\|[\s:|-]+\|\s*$/m.test(s)) return '<div class="tb-line tbl">' + fmtText(s) + '</div>';
  var keep = [];
  var t = s.replace(/\\\([\s\S]*?\\\)/g, function(m){ keep.push(m); return '\u0000' + (keep.length - 1) + '\u0000'; });
  // 가르는 자리: 수식 밖 문장 끝(마침표 + 공백) · 수식 밖 「, 기호 = … 연산 …」 앞(값만 늘어놓은 「h_2 = 260.11, s_2 = 0.8790」 은 한 줄).
  //   마침표 뒤가 수식 덩이(\u0000)여도 가른다 — 안 가르면 「… = 8.68\). \(\Delta S = …\)」 두 식을 한 등호 사슬로 이어
  //   「8.68.ΔS」로 그렸다(사용자 2026-12-06 응열 12.15 「8.68.델S 이건 뭐냐」).
  var parts = t.split(/(?<=\.)\s+(?=[가-힣A-Za-z(0-9\u0000])|,\s+(?=[A-Za-zα-ωΔ][A-Za-z0-9_{}^]*\s*(?:\([^)]*\))?\s*=\s[^,]*[+\-−×(\u0000][^,]*$|[A-Za-zα-ωΔ][A-Za-z0-9_{}^]*\s*(?:\([^)]*\))?\s*=\s[^,]*[+\-−×(\u0000][^,]*,)/);
  // 식 끝에 붙은 한글 괄호 메모(「… = 198.80×10⁶ mm⁴ (x 축, y 축 모두 같다)」)는 떼어 식 줄 아래 보통 글 줄로 — 안 떼면 줄 전체가 글 줄로 남았다.
  var one = function(p){
    // 소문항 표지 「(a) \(식\)」 — 표지를 식에 넣으면 「(a)Q̇ = …」 로 붙어 그렸다(응열 ch12 카드 35장 47줄, 사용자 2026-12-06 화면 검수).
    var lm = p.match(/^\s*(\([a-z]\))\s+(?=\u0000|[A-Za-zα-ωΔ]\S*\s*=)/);
    if (lm) {
      var lr = one(p.slice(lm[0].length));
      if (lr.indexOf('<div class="tb-line eq') === 0) return '<div class="tb-line tx">' + lm[1] + '</div>' + lr;
    }
    var nm = p.match(/\s*\(([^()]*[가-힣][^()]*)\)\s*\.?\s*$/);
    if (nm && nm.index > 0 && /=/.test(p.slice(0, nm.index).replace(/\u0000(\d+)\u0000/g, function(_, i){ return keep[+i]; }))) {
      var h = oneLine(p.slice(0, nm.index));
      if (h.indexOf('tb-line eq') >= 0) return h + '<div class="tb-line nt">(' + fmtText(nm[1]) + ')</div>';
    }
    return oneLine(p);
  };
  var oneLine = function(p){
    var back = p.replace(/\u0000(\d+)\u0000/g, function(_, i){ return keep[+i]; });
    var plain = p.replace(/\u0000\d+\u0000/g, '');
    var eqOne = function(src){
      var tex = psPlainToTex(src.trim());
      return psTexOk(tex) ? '<div class="tb-line eq mono">' + (chainEqHtml(tex) || renderMath(tex)) + '</div>' : null;
    };
    // 계산 식 둘 이상을 맨 바깥 쉼표로 이은 줄(「\(식1\), \(식2\)」 · 「\( h_1 = …, h_2 = … \)」)은 세로로 한 줄에 하나씩 — 한 줄로 두면 폭에서
    //   애매하게 꺾였다(응열 12.20 「s°_mix(1000) = …, s°_mix(T_2s) = …」, 사용자 2026-12-06 「세로병렬하라니까?」).
    //   값만 늘어놓은 「h_2 = 260.11, s_2 = 0.8790」 은 등호 뒤에 연산이 없어 그대로 한 줄. 괄호 · 중괄호 안 쉼표는 안 가른다.
    var topCommaSplit = function(src){
      var out = [], cur = '', depth = 0;
      for (var i = 0; i < src.length; i++) {
        var ch = src.charAt(i);
        if (ch === '\\' && (src.charAt(i + 1) === '(' || src.charAt(i + 1) === ')')) { cur += ch + src.charAt(i + 1); i++; continue; }
        if ('([{'.indexOf(ch) >= 0) depth++;
        else if (')]}'.indexOf(ch) >= 0) depth--;
        if (ch === ',' && depth === 0 && /\s/.test(src.charAt(i + 1))) { out.push(cur); cur = ''; continue; }
        cur += ch;
      }
      out.push(cur);
      return out.map(function(x){ return x.trim(); }).filter(Boolean);   // \( \) 는 그대로 — psPlainToTex 가 덩이 밖 단위(「\) bar」)까지 조판한다
    };
    var topArrowSplit = function(src){
      var out = [], cur = '', depth = 0, didSplit = false;
      var RE_ARW = /^(?:\u2192|\u21D2|\\(?:longrightarrow|Longrightarrow|rightarrow|Rightarrow|implies|to(?![A-Za-z])))/;
      for (var i = 0; i < src.length; i++) {
        var ch = src.charAt(i), nx = src.charAt(i + 1);
        if (ch === '\\' && (nx === '(' || nx === ')')) { cur += ch + nx; i++; continue; }
        if (depth === 0) {
          var ma = RE_ARW.exec(src.slice(i));
          if (ma) { out.push(cur); cur = ''; i += ma[0].length - 1; didSplit = true; continue; }
        }
        if (ch === '\\' && nx) { cur += ch + nx; i++; continue; }
        if ('([{'.indexOf(ch) >= 0) depth++;
        else if (')]}'.indexOf(ch) >= 0 && depth > 0) depth--;
        cur += ch;
      }
      out.push(cur);
      out = out.map(function(x){
        // 화살표 양옆의 LaTeX 강제 공백(`\ `)·얇은 공백(`\,`·`\;`·`\:`·`\!`)을 먼저 걷어 단독 trailing `\` 잔존을 막는다(2026-12-08).
        return x.replace(/^(?:\s|,|;|\\[,;:! ])+|(?:\s|,|;|\\[,;:! ])+$/g, '').replace(/^\\\)\s*$/, '');
      }).filter(Boolean);
      return (didSplit && out.length > 1 && out.every(function(g){ return /=/.test(g); })) ? out : null;
    };
    var eqLine = function(src){
      var rawPcs = topCommaSplit(src), pcs = [], didArrow = false;
      rawPcs.forEach(function(g){
        var sp = topArrowSplit(g);
        if (sp) { sp.forEach(function(sg){ pcs.push(sg); }); didArrow = true; }
        else pcs.push(g);
      });
      if ((didArrow && pcs.length > 1) || (pcs.length > 1 && pcs.every(function(g){ return /=/.test(g); }) &&
          pcs.some(function(g){ return /[+\-−×(]|\\frac|\\ln/.test(g.slice(g.indexOf('=') + 1)); }))) {
        var rows = pcs.map(eqOne);
        if (rows.every(Boolean)) return rows.join('');
      }
      return eqOne(src);
    };
    if (!/[가-힣]/.test(plain) && /=/.test(back)) {
      var whole = eqLine(back);
      if (whole) return whole;
    }
    // 「상태 1: 2.4 bar 포화증기, h_1 = 244.09, s_1 = 0.9222」 — 한글 머리 뒤에 한글 없는 식 꼬리가 붙은 조각은 머리(글 줄) + 꼬리(식 줄)로.
    //   꼬리는 마지막 한글 뒤 첫 기호(또는 \( \) 덩이)부터 — 식이 \( … \) 하나로 감싸여 있어도 잡는다(고체 5.7 「선분 길이 \( L = … \)」).
    var unmask = function(x){ return x.replace(/\u0000(\d+)\u0000/g, function(_, i){ return keep[+i]; }); };
    var lastH = -1;
    for (var k = p.length - 1; k >= 0; k--) { if (/[가-힣]/.test(p.charAt(k))) { lastH = k; break; } }
    if (lastH >= 0) {
      var rest = p.slice(lastH + 1), mm = rest.match(/[\s,:(]+(?=[A-Za-zα-ωΔ\\\u0000])/);
      if (mm) {
        var at = lastH + 1 + mm.index + mm[0].length - (mm[0].slice(-1) === '(' ? 1 : 0);
        var tail = p.slice(at), head = p.slice(0, at).replace(/[\s,:]+$/, '');
        // 꼬리는 「기호 =」 또는 \( \) 덩이로 시작해야 식이다 — 「h 238.17, s 0.9665」 같은 표 값 나열은 글 줄로 둔다
        //   (KaTeX 가 기호와 숫자를 붙여 「h238.17」 로 그렸다 · 사용자 12-04 「왜 h s 를 옆에 숫자랑 딱 붙이지」).
        if (/^(?:[A-Za-zα-ωΔ\\][A-Za-z0-9_{}^\\]*\s*(?:\([^)]*\))?\s*=|\u0000)/.test(tail) && /=/.test(unmask(tail))) {
          var eqh = eqLine(unmask(tail));
          if (eqh) return '<div class="tb-line tx">' + fmtText(unmask(head)) + '</div>' + eqh;
        }
      }
    }
    return '<div class="tb-line tx">' + fmtText(back) + '</div>';
  };
  return parts.map(one).join('');
}
// 교재풀이 「교재 표에서 찾는 값」 줄을 교재 부표 꼴 표로 — 표 이름마다 한 표, 줄 = 조건(압력 · 온도), 칸 = 기호(h · s · v_f …).
//   왜: 「표 A-12, 0.6 bar: −20 °C h 237.98 s 1.0062, −10 °C …」 한 줄 나열은 읽기 나빴다(사용자 2026-12-04 「영 안이쁜데 … 표로 주면 안돼? 교재마냥?」).
//   읽는 꼴: 「표 X[,] 조건…: [조건] 기호 값 [기호 값] , …」 — 조건은 숫자 + °C · K · kPa · MPa · bar(「12 | 14 bar」 는 두 줄로 편다) · sat/포화.
//   기호 없이 값만 오면 앞 기호를 잇는다. 못 읽는 토막(보간 메모 · 괄호 · 표 이름 없는 줄)이 하나라도 있으면 그 덩이는 옛 글 줄로 둔다.
//   못 보는 것: 두 표가 같은 조건 칸을 다르게 부르는 경우(사용자가 보는 칸 이름은 데이터 기호 그대로).
function psParseTvBlock(b){
  var m = b.match(/^\s*(표\s*[A-Z]?-?\d+[A-Za-z]?)\s*,?\s*/) || ['', ''];   // 표 이름 없는 줄도 끝까지 읽히면 표로(이름 칸 비움)
  var name = m[1].replace(/\s+/g, ' '), rawBody = b.slice(m[0].length).replace(/[.。]\s*$/, '');
  // 형제 ④(2026-12-08 SYS-20261208-UNIFIED-SOL-LAYOUT-TABLE): 괄호 각주((보간)·(포화)·(근사) 등 한글 메모)를 먼저 분리해 표 아래 비고로 빼고 나머지 조건-값 쌍은 .tv-table 로 정상 파싱한다.
  var notes = [];
  var s = rawBody.replace(/\s*[(\uFF08]([^()\uFF08\uFF09]*[\uAC00-\uD7A3][^()\uFF08\uFF09]*)[)\uFF09]/g, function(_m, note){
    var t = note.trim();
    if(t && notes.indexOf(t) < 0) notes.push(t);
    return ' ';
  });
  var pos = 0;
  var NUM = '[−-]?\\d+(?:\\.\\d+)?(?:[eE][−-]?\\d+)?';
  var reSep = /^[\s,:;]+/, reCond = new RegExp('^(' + NUM + '(?:\\s*\\|\\s*' + NUM + ')*)\\s*(°C|K|kPa|MPa|bar)(?![A-Za-z])'),
      reSat = /^(sat|포화)(?![A-Za-z가-힣])/, rePair = new RegExp('^([A-Za-z][A-Za-z]*(?:_\\{?[A-Za-z0-9,]+\\}?)?)\\s+(' + NUM + '(?:\\s*\\|\\s*' + NUM + ')*)(?:\\s*(bar|kPa|MPa|°C|K)(?![A-Za-z]))?(?![\\d.])'),
      reBare = new RegExp('^(' + NUM + ')(?![\\d.\\s]*(?:°C|K|kPa|MPa|bar))');
  var ctx = {P: [''], T: ['']}, rows = [], lastSym = null;
  var rowFor = function(p, t){
    for (var i = 0; i < rows.length; i++) if (rows[i].P === p && rows[i].T === t) return rows[i];
    var r = {P: p, T: t, v: {}}; rows.push(r); return r;
  };
  var put = function(sym, vals){
    var Ps = ctx.P, Ts = ctx.T;
    if (vals.length > 1 && Ps.length === vals.length) vals.forEach(function(v, i){ rowFor(Ps[i], Ts[0]).v[sym] = v; });
    else if (vals.length > 1 && Ts.length === vals.length) vals.forEach(function(v, i){ rowFor(Ps[0], Ts[i]).v[sym] = v; });
    else if (vals.length === 1 && Ps.length === 1 && Ts.length === 1) rowFor(Ps[0], Ts[0]).v[sym] = vals[0];
    else return false;
    lastSym = sym; return true;
  };
  var split = function(x){ return x.split(/\s*\|\s*/).map(function(v){ return v.replace(/^-/, '−'); }); };
  while (pos < s.length) {
    var t = s.slice(pos), mm;
    if ((mm = t.match(reSep))) { pos += mm[0].length; continue; }
    if ((mm = t.match(reCond))) {
      var unit = mm[2], kind = /°C|K/.test(unit) ? 'T' : 'P';
      ctx[kind] = split(mm[1]).map(function(v){ return v + (unit === '°C' ? ' °C' : ' ' + unit); });
      pos += mm[0].length; continue;
    }
    if ((mm = t.match(reSat))) { ctx.T = ['포화']; pos += mm[0].length; continue; }
    if ((mm = t.match(rePair))) {
      var u3 = mm[3] ? ' ' + mm[3] : '';   // 「P 13.897 bar」 — 값 뒤 단위는 칸 값에 붙인다
      if (!put(mm[1], split(mm[2]).map(function(v){ return v + u3; }))) return null;
      pos += mm[0].length; continue;
    }
    if (lastSym && (mm = t.match(reBare))) { if (!put(lastSym, split(mm[1]))) return null; pos += mm[0].length; continue; }
    return null;
  }
  rows = rows.filter(function(r){ return Object.keys(r.v).length; });
  return rows.length ? {name: name, rows: rows, notes: notes} : null;
}
function psTableValuesHtml(lines){
  var tables = [], byName = {}, loose = [];
  lines.forEach(function(line){
    var blocks = String(line).split(/[.;]\s+(?=표\s*[A-Z]?-?\d)/), got = blocks.map(psParseTvBlock);
    if (got.some(function(g){ return !g; })) { loose.push(line); return; }
    got.forEach(function(g){
      var tb = byName[g.name];
      if (!tb) { tb = byName[g.name] = {name: g.name, rows: [], notes: []}; tables.push(tb); }
      (g.notes || []).forEach(function(n){ if (tb.notes.indexOf(n) < 0) tb.notes.push(n); });
      g.rows.forEach(function(r){
        var hit = tb.rows.filter(function(x){ return x.P === r.P && x.T === r.T; })[0];
        if (hit) Object.keys(r.v).forEach(function(k){ hit.v[k] = r.v[k]; }); else tb.rows.push(r);
      });
    });
  });
  var html = tables.map(function(tb){
    var cols = [];
    tb.rows.forEach(function(r){ Object.keys(r.v).forEach(function(k){ if (cols.indexOf(k) < 0) cols.push(k); }); });
    var hasP = tb.rows.some(function(r){ return r.P; }), hasT = tb.rows.some(function(r){ return r.T; });
    var head = (hasP ? '<th>P</th>' : '') + (hasT ? '<th>T</th>' : '') + cols.map(function(k){ return '<th>' + fmtText(k) + '</th>'; }).join('');
    var lastP = null;
    var body = tb.rows.map(function(r){
      var pCell = hasP ? '<td class="tv-cond">' + (r.P === lastP ? '' : esc(r.P)) + '</td>' : '';
      lastP = r.P;
      return '<tr>' + pCell + (hasT ? '<td class="tv-cond">' + esc(r.T) + '</td>' : '') +
        cols.map(function(k){ return '<td>' + (r.v[k] != null ? esc(r.v[k]) : '') + '</td>'; }).join('') + '</tr>';
    }).join('');
    var noteHtml = (tb.notes && tb.notes.length) ? '<div class="tv-note">' + tb.notes.map(function(n){ return esc(n); }).join(' · ') + '</div>' : '';
    return '<div class="tv-wrap">' + (tb.name ? '<div class="tv-cap">' + esc(tb.name) + '</div>' : '') + '<table class="tv-table"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table>' + noteHtml + '</div>';
  }).join('');
  return html + loose.map(function(x){ return '<div class="tb-step">' + fmtText(x) + '</div>'; }).join('');
}
function renderSchematicSvg(spec){
  if(!spec || typeof spec !== 'object') return '';
  if(spec.svg) return '<div class="ps-schem">' + spec.svg + '</div>';
  var kind = spec.kind || 'process';
  var mid = 'ps-ah-' + kind;
  var defs = '<defs><marker id="' + mid + '" viewBox="0 0 10 8" refX="8.5" refY="4" markerWidth="7" markerHeight="5.6" orient="auto">' +
    '<path d="M0,0.6 L9,4 L0,7.4 L2.1,4 Z" fill="#0e7490"/></marker></defs>';
  var body = '', w = 680, h = 128;
  var t = function(x, y, txt, anc, cls, maxWidth){
    var s = String(txt || '');
    var col = (cls === 'b' ? '#164e63' : cls === 'm' ? '#0f766e' : '#334155');
    var fw = (cls === 'b' ? ' font-weight="700"' : '');
    // 구간과 공정 상자의 실제 여유 폭에 맞춘다. 한글·숫자를 같은 글자 수로 재지 않는다.
    var limit = maxWidth || (anc === 'start' ? w - x - 6 : anc === 'end' ? x - 6 : 0);
    var units = function(str){ return Array.from(str).reduce(function(n,c){
      return n + (/\s/.test(c) ? 4 : /[A-Za-z0-9]/.test(c) ? 8.8 : /[.,:;()=]/.test(c) ? 6.5 : 14);
    }, 0); };
    if(limit && units(s) > limit){
      var best = Infinity, cut = 0;
      for(var i = 1; i < s.length - 1; i++){
        if(!/\s/.test(s[i]) && s[i-1] !== ',') continue;
        var score = Math.max(units(s.slice(0,i).trim()), units(s.slice(i).trim()));
        if(score < best){ best = score; cut = i; }
      }
      if(cut) return '<text x="' + x + '" y="' + (y - 7) + '" font-size="12.5" text-anchor="' + anc + '" fill="' + col + '"' + fw + '>' +
        '<tspan x="' + x + '" dy="0">' + esc(s.slice(0,cut).trim()) + '</tspan>' +
        '<tspan x="' + x + '" dy="15">' + esc(s.slice(cut).trim()) + '</tspan></text>';
    }
    var fs = s.length > 22 ? '12' : '13';
    return '<text x="' + x + '" y="' + y + '" font-size="' + fs + '" text-anchor="' + (anc || 'middle') + '" fill="' + col + '"' + fw + '>' + esc(s) + '</text>';
  };
  if(kind === 'mix'){
    var ins = Array.isArray(spec['in']) ? spec['in'] : (spec.inLabel ? [spec.inLabel] : []);
    var outs = Array.isArray(spec.out) ? spec.out : (spec.outLabel ? [spec.outLabel] : []);
    var nIn = Math.max(ins.length, 1), nOut = Math.max(outs.length, 1);
    h = (nIn >= 3 || spec.bottom) ? 156 : 136;
    var bx = 272, bw = 136, by = spec.top ? 36 : 24, bh = (nIn >= 3 ? 84 : 70);
    var cy = by + bh / 2;
    body += '<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" rx="8" fill="#f8fafc" stroke="#356278" stroke-width="1.8"/>';
    body += t(bx + bw / 2, cy + 5, spec.box || '단열 혼합', 'middle', 'b');
    for(var i = 0; i < ins.length; i++){
      var yy = (nIn === 1) ? cy : (by + 16 + i * ((bh - 32) / Math.max(nIn - 1, 1)));
      body += '<line x1="214" y1="' + yy + '" x2="' + (bx - 4) + '" y2="' + yy + '" stroke="#0e7490" stroke-width="2" marker-end="url(#' + mid + ')"/>';
      body += t(206, yy + 4.5, ins[i], 'end', '');
    }
    for(var j = 0; j < outs.length; j++){
      var oy = (nOut === 1) ? cy : (by + 16 + j * ((bh - 32) / Math.max(nOut - 1, 1)));
      body += '<line x1="' + (bx + bw) + '" y1="' + oy + '" x2="466" y2="' + oy + '" stroke="#0e7490" stroke-width="2" marker-end="url(#' + mid + ')"/>';
      body += t(474, oy + 4.5, outs[j], 'start', 'b');
    }
    if(spec.top){
      body += '<line x1="' + (bx + bw / 2) + '" y1="16" x2="' + (bx + bw / 2) + '" y2="' + (by - 4) + '" stroke="#0e7490" stroke-width="1.8" marker-end="url(#' + mid + ')"/>';
      body += t(bx + bw / 2, 13, spec.top, 'middle', 'm');
    }
    if(spec.bottom){
      var bIn = String(spec.bottom).indexOf('↑') === 0;
      if(bIn){
        body += '<line x1="' + (bx + bw / 2) + '" y1="' + (by + bh + 24) + '" x2="' + (bx + bw / 2) + '" y2="' + (by + bh + 4) + '" stroke="#0e7490" stroke-width="1.8" marker-end="url(#' + mid + ')"/>';
      } else {
        body += '<line x1="' + (bx + bw / 2) + '" y1="' + (by + bh) + '" x2="' + (bx + bw / 2) + '" y2="' + (by + bh + 22) + '" stroke="#0e7490" stroke-width="1.8" marker-end="url(#' + mid + ')"/>';
      }
      body += t(bx + bw / 2, by + bh + 38, spec.bottom, 'middle', 'm');
    }
  } else if(kind === 'cycle'){
    h = 148;
    var pts = [[205, 36], [475, 36], [475, 110], [205, 110]];
    var nodes = Array.isArray(spec.nodes) ? spec.nodes : ['①', '②', '③', '④'];
    var legs = Array.isArray(spec.legs) ? spec.legs : ['기기 1', '기기 2', '기기 3', '기기 4'];
    body += '<rect x="205" y="36" width="270" height="74" rx="12" fill="none" stroke="#356278" stroke-width="2"/>';
    for(var k = 0; k < 4; k++){
      var p = pts[k];
      body += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="13" fill="#e0f2fe" stroke="#0e7490" stroke-width="1.6"/>';
      body += t(p[0], p[1] + 4.5, nodes[k] || String(k + 1), 'middle', 'b');
    }
    body += t(340, 22, legs[0] || '', 'middle', '');
    body += t(495, 77, legs[1] || '', 'start', '');
    body += t(340, 132, legs[2] || '', 'middle', '');
    body += t(185, 77, legs[3] || '', 'end', '');
  } else if(kind === 'network'){
    var br = Array.isArray(spec.branches) ? spec.branches : ['가지 1', '가지 2'];
    h = 44 + br.length * 40;
    var cyN = h / 2;
    body += '<line x1="40" y1="' + cyN + '" x2="156" y2="' + cyN + '" stroke="#0e7490" stroke-width="2" marker-end="url(#' + mid + ')"/>';
    body += t(90, cyN - 19, spec['in'] || '① 입구', 'middle', 'b', 164);
    body += '<line x1="518" y1="' + cyN + '" x2="634" y2="' + cyN + '" stroke="#0e7490" stroke-width="2" marker-end="url(#' + mid + ')"/>';
    body += t(590, cyN - 19, spec.out || '출구', 'middle', 'b', 164);
    for(var b = 0; b < br.length; b++){
      var byN = 28 + b * 40;
      body += '<path d="M162,' + cyN + ' L210,' + byN + ' L468,' + byN + ' L516,' + cyN + '" fill="none" stroke="#356278" stroke-width="1.8"/>';
      body += '<rect x="269" y="' + (byN - 14) + '" width="140" height="28" rx="6" fill="#f8fafc" stroke="#356278" stroke-width="1.5"/>';
      body += t(339, byN + 4.5, br[b], 'middle', 'b');
    }
  } else if(kind === 'sections'){
    var segs = Array.isArray(spec.segments) ? spec.segments : ['구간 1', '구간 2'];
    h = 98;
    var sw = Math.min(255, Math.floor(646 / Math.max(segs.length, 1)));
    var sx0 = Math.round((w - sw * segs.length) / 2);
    for(var s = 0; s < segs.length; s++){
      var sx = sx0 + s * sw;
      body += '<rect x="' + sx + '" y="30" width="' + sw + '" height="42" fill="' + (s % 2 ? '#e0f2fe' : '#f8fafc') + '" stroke="#356278" stroke-width="1.8"/>';
      body += t(sx + sw / 2, 56, segs[s], 'middle', 'b', sw - 14);
    }
    if(spec.top) body += t(w / 2, 20, spec.top, 'middle', 'm');
    if(spec.bottom) body += t(w / 2, 90, spec.bottom, 'middle', '');
  } else {
    // 'process': 1~2단 공정 도식
    var stgs = Array.isArray(spec.stages) && spec.stages.length ? spec.stages : [{box: spec.box || '장치', top: spec.top, bottom: spec.bottom}];
    var two = stgs.length >= 2;
    h = stgs.some(function(x){ return x.top || x.bottom; }) ? 148 : 114;
    var py = h / 2 - 4;
    if(!two){
      var s0 = stgs[0], pbx = 264, pbw = 152;
      body += '<line x1="210" y1="' + py + '" x2="' + (pbx - 4) + '" y2="' + py + '" stroke="#0e7490" stroke-width="2" marker-end="url(#' + mid + ')"/>';
      body += t(202, py + 4.5, spec['in'] || '① 입구', 'end', 'b');
      body += '<rect x="' + pbx + '" y="' + (py - 26) + '" width="' + pbw + '" height="52" rx="8" fill="#f8fafc" stroke="#356278" stroke-width="1.8"/>';
      body += t(pbx + pbw / 2, py + 5, s0.box || '', 'middle', 'b', pbw - 12);
      body += '<line x1="' + (pbx + pbw) + '" y1="' + py + '" x2="470" y2="' + py + '" stroke="#0e7490" stroke-width="2" marker-end="url(#' + mid + ')"/>';
      body += t(478, py + 4.5, spec.out || '② 출구', 'start', 'b');
      var cxP = pbx + pbw / 2;
      if(s0.top){
        body += '<line x1="' + cxP + '" y1="20" x2="' + cxP + '" y2="' + (py - 30) + '" stroke="#0e7490" stroke-width="1.8" marker-end="url(#' + mid + ')"/>';
        body += t(cxP, 15, s0.top, 'middle', 'm');
      }
      if(s0.bottom){
        var pBIn = String(s0.bottom).indexOf('↑') === 0;
        if(pBIn){
          body += '<line x1="' + cxP + '" y1="' + (py + 52) + '" x2="' + cxP + '" y2="' + (py + 30) + '" stroke="#0e7490" stroke-width="1.8" marker-end="url(#' + mid + ')"/>';
        } else {
          body += '<line x1="' + cxP + '" y1="' + (py + 26) + '" x2="' + cxP + '" y2="' + (py + 50) + '" stroke="#0e7490" stroke-width="1.8" marker-end="url(#' + mid + ')"/>';
        }
        body += t(cxP, py + 66, s0.bottom, 'middle', 'm');
      }
    } else {
      var a = stgs[0], b2 = stgs[1];
      body += '<line x1="146" y1="' + py + '" x2="188" y2="' + py + '" stroke="#0e7490" stroke-width="2" marker-end="url(#' + mid + ')"/>';
      body += t(138, py + 4.5, spec['in'] || '①', 'end', 'b');
      body += '<rect x="192" y="' + (py - 24) + '" width="106" height="48" rx="8" fill="#f8fafc" stroke="#356278" stroke-width="1.8"/>';
      body += t(245, py + 5, a.box || '', 'middle', 'b', 94);
      body += '<line x1="298" y1="' + py + '" x2="366" y2="' + py + '" stroke="#0e7490" stroke-width="2" marker-end="url(#' + mid + ')"/>';
      body += t(334, py - 36, spec.mid || '②', 'middle', 'b');
      body += '<rect x="370" y="' + (py - 24) + '" width="106" height="48" rx="8" fill="#f8fafc" stroke="#356278" stroke-width="1.8"/>';
      body += t(423, py + 5, b2.box || '', 'middle', 'b', 94);
      body += '<line x1="476" y1="' + py + '" x2="520" y2="' + py + '" stroke="#0e7490" stroke-width="2" marker-end="url(#' + mid + ')"/>';
      body += t(528, py + 4.5, spec.out || '③', 'start', 'b');
      if(a.top) body += t(245, 16, a.top, 'middle', 'm');
      if(a.bottom){
        var aBIn = String(a.bottom).indexOf('↑') === 0;
        if(aBIn){
          body += '<line x1="245" y1="' + (py + 48) + '" x2="245" y2="' + (py + 28) + '" stroke="#0e7490" stroke-width="1.8" marker-end="url(#' + mid + ')"/>';
        } else {
          body += '<line x1="245" y1="' + (py + 24) + '" x2="245" y2="' + (py + 46) + '" stroke="#0e7490" stroke-width="1.8" marker-end="url(#' + mid + ')"/>';
        }
        body += t(245, py + 62, a.bottom, 'middle', 'm');
      }
      if(b2.top){
        body += '<line x1="423" y1="18" x2="423" y2="' + (py - 28) + '" stroke="#0e7490" stroke-width="1.8" marker-end="url(#' + mid + ')"/>';
        body += t(423, 14, b2.top, 'middle', 'm');
      }
      if(b2.bottom){
        var bBIn = String(b2.bottom).indexOf('↑') === 0;
        if(bBIn){
          body += '<line x1="423" y1="' + (py + 48) + '" x2="423" y2="' + (py + 28) + '" stroke="#0e7490" stroke-width="1.8" marker-end="url(#' + mid + ')"/>';
        } else {
          body += '<line x1="423" y1="' + (py + 24) + '" x2="423" y2="' + (py + 46) + '" stroke="#0e7490" stroke-width="1.8" marker-end="url(#' + mid + ')"/>';
        }
        body += t(423, py + 62, b2.bottom, 'middle', 'm');
      }
    }
  }
  return '<div class="ps-schem"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' +
    esc(spec.title || '풀이 상태 개략도') + '">' + defs + body + '</svg></div>';
}
function solutionRowCells(row){
  if(Array.isArray(row)) return row;
  if(row && Array.isArray(row.cells)) return row.cells;
  return ['표 행 형식 확인 필요'];
}
function renderStateTableHtml(st, schematic){
  var cols = (st && Array.isArray(st.cols)) ? st.cols : [];
  var rows = (st && Array.isArray(st.rows)) ? st.rows.map(solutionRowCells) : [];
  var schemHtml = schematic ? renderSchematicSvg(schematic) : '';
  var tblHtml = '<div class="ps-table ps-states' + (st && st.layout === 'cols' ? ' ps-states-cols' : '') + '"><table class="tv-table"><thead><tr>' +
    cols.map(function(c){ return '<th>' + fmtText(String(c)) + '</th>'; }).join('') +
    '</tr></thead><tbody>' + rows.map(function(r){
      if(r.length === 1){
        var raw = String(r[0]);
        if(raw.indexOf('구분:') === 0){
          return '<tr class="st-band"><th colspan="' + cols.length + '">' + fmtText(raw.slice(3).trim()) + '</th></tr>';
        }
        return '<tr class="st-grp"><th colspan="' + cols.length + '">' + fmtText(raw) + '</th></tr>';
      }
      return '<tr>' + r.map(function(c){
        if(c && typeof c === 'object' && !Array.isArray(c)){
          var k = c.k ? ' class="st-c-' + esc(String(c.k)) + '"' : '';
          return '<td' + k + '>' + fmtText(String(c.v == null ? '' : c.v)) + '</td>';
        }
        return '<td>' + fmtText(String(c == null ? '' : c)) + '</td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody></table></div>';
  return '<div class="ps-board">' + schemHtml + tblHtml + '</div>';
}
// 미리 푼 주교재 문항 카드(비공개판에만 실린다 — render.presolved_textbook_for_chapter 가 public 에서 None).
// 지문·구할 것은 밖에, 답·풀이·주의·검산은 접힘 안. `data-ps-key` 는 검색 칸이 읽는다.
function presolvedCardHtml(it){
    var stRowsText = (it.stateTable && Array.isArray(it.stateTable.rows))
      ? it.stateTable.rows.map(function(r){
          return solutionRowCells(r).map(function(c){ var v = (c && typeof c === 'object') ? c.v : c; return v == null ? '' : v; }).join(' ');
        }).join(' ')
      : '';
    var safeKey = plainSearchKey([
      it.id || '',
      it.method || '',
      it.given || '',
      it.find || '',
      it.answer || '',
      stRowsText,
      (it.prepSteps || []).join(' '),
      (it.solution || []).join(' '),
      it.pitfall || ''
    ].join(' '));
    var stepDivs = function(list){ return list.map(function(s){ return '<div class="tb-step">' + psStepHtml(String(s)) + '</div>'; }).join(''); };
    var gov = tbGoverningSplit(it.solution || []);
    var solHtml = stepDivs(gov ? gov.rest : (it.solution || []));
    // 상태표(`stateTable` = {layout?:'cols'|'rows', cols:[…], rows:[[…]]}) + 개략도(`schematic`) — 통합 상태 보드를 맨 위에, 보조 표 채우기는 `prepSteps` 로 분리.
    var stHtml = (it.stateTable && Array.isArray(it.stateTable.rows) && it.stateTable.rows.length)
      ? renderStateTableHtml(it.stateTable, it.schematic)
      : (it.schematic ? '<div class="ps-board">' + renderSchematicSvg(it.schematic) + '</div>' : '');
    var prepList = Array.isArray(it.prepSteps) ? it.prepSteps : [];
    var prepHtml = prepList.length
      ? '<aside class="ps-prep"><div class="ps-prep-head">// 표 채우기 계산</div>' + stepDivs(prepList) + '</aside>'
      : '';
    // 검산(check.detail)은 제작 기록이라 화면에 안 싣는다 — 「numpy 로 독립 계산 · 1e-9 이내」 같은 메모가 학생 화면에 떴다
    //   (2층 QA 2026-11-23 · 2학년 1543 / 8294문항). 데이터는 그대로 두고 신뢰도 판정에만 쓴다.
    var checkHtml = '';
    // 구할 것이 선도 · 그래프인 문항의 풀이 그림(문항 `solutionDiagrams`, 장 카드와 같은 꼴) — 답을 펼친 뒤 풀이 칸 아래.
    //   사용자 2026-11-22 「선도 구하라매 근데 정작 답에 선도가 없냐 · 텍스트로만 남겨놓지 말라니까」(응고 10.3-14).
    var solDiag = renderDiagrams(it.solutionDiagrams, it);
    // 교재 부록 표에서 찾는 값(물성 · 포화압 등) — 지문엔 표 지칭만 있어 화면만으로는 못 푼다(사용자 2026-11-23 「고도 3000m 표준대기
    //   공기 밀도가 저거라는거 어케알지」 · 「Psat 20도 저런걸 외우나」). 표 찾기 연습을 빼앗지 않게 접어 둔다.
    //   괄호 속 제작 메모(「표 미확인」 · 「기억에서 옮김」 꼴, 2026-11-23 실측 15줄)는 지운다.
    //   「표 없음 · 표 불필요 · 문제에 주어짐」 꼴은 표를 안 찾아도 된다는 제작 메모라 화면에서 뺀다(사용자 2026-12-03). 기본 상수표(분자량 · R ·
    //   이상기체 비열 상수 — `tableLevel: "basic"`)는 쉬운 조회라 접지 않고 「교재 표 값」 한 줄로 바로 보인다 · 물성표 조회(중급)는 접힘 그대로.
    var TV_NONE = /^\s*(표\s*(없음|없이|불필요)|문제(가|에|의)\s*(값|주어|비열|그림)|문항(에|이)\s*(주어|제공)|비열은 문항|지문의 표 값|문제 그림의 표)/;
    var tvAll = (Array.isArray(it.tableValues) ? it.tableValues : (it.tableValues ? [it.tableValues] : []));
    // 표 객체({name, cols, rows}) — 성분 × 온도처럼 조건 줄 표로 못 읽는 값(사용자 2026-12-06 「CO2 29124 → 13372 … 전혀 못 알아먹겠어」).
    //   칸은 fmtText 라 \( \) 식이 된다. 못 보는 것: 객체 안 값과 풀이 줄이 다른 것.
    var tvObjs = tvAll.filter(function(x){ return x && typeof x === 'object' && Array.isArray(x.rows); });
    var tvList = tvAll.filter(function(x){ return !(x && typeof x === 'object') && !TV_NONE.test(String(x)); });
    var tvObjHtml = tvObjs.map(function(tb){
      return '<div class="tv-wrap">' + (tb.name ? '<div class="tv-cap">' + fmtText(String(tb.name)) + '</div>' : '') +
        '<table class="tv-table"><thead><tr>' + (tb.cols || []).map(function(c){ return '<th>' + fmtText(String(c)) + '</th>'; }).join('') +
        '</tr></thead><tbody>' + tb.rows.map(function(r){
          return '<tr>' + solutionRowCells(r).map(function(c){ if(c && typeof c === 'object') c = c.v; return '<td>' + fmtText(String(c == null ? '' : c)) + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>';
    }).join('');
    var tvRows = tvObjHtml + psTableValuesHtml(tvList.map(function(x){
      return String(x).replace(/\s*[(\uFF08][^()\uFF08\uFF09]*(옮김|확인|기억|추정|calc|스크립트)[^()\uFF08\uFF09]*[)\uFF09]/g, '');
    }));
    var tableHtml = !(tvList.length || tvObjs.length) ? ''
      : (it.tableLevel === 'basic'
          ? '<div class="ps-table ps-table-basic"><b>교재 표 값</b>' + tvRows + '</div>'
          : '<details class="ps-table"><summary>교재 표에서 찾는 값</summary>' + tvRows + '</details>');
    var psMk = it.id ? tbMarks[it.id] : undefined;
    return '<article class="qcard tb-card ps-card' + (isRedoMark(psMk) ? ' mk-redo' : '') + '" id="ps-' + esc(it.id || '') + '" data-tbid="' + esc(it.id || '') + '" data-ps-key="' + safeKey + '">' +
      // 교재 문항을 학습에 맞게 고친 카드(`variant` = 무엇을 바꿨나) — 번호 뒤 「변형」, 지문 위에 바꾼 것 한 줄(사용자 2026-12-04
      //   「교재 번호는 적되 거기서 적당히 가공한건 10.1 - 변형 뭐 이런식으로 · 굳이 교재 따라갈 필요가 없잖아」). 못 보는 것: variant 없이 고친 카드.
      '<div class="tb-top"><div class="tb-ref">' + esc(it.id || '') + (it.variant ? ' 변형' : '') +
        (it.method ? ' <span class="tb-ref-note">— ' + fmtText(String(it.method)) + '</span>' : '') +
      // 완료 단추 — 장 카드(tbCard)와 같은 'tb:<id>' 키라 펼침 자동 완료 · 진행 수 세기가 그대로 붙는다
      //   (사용자 2026-11-23 「교재문제엔 왜 완료 표시 안넣지」 — 교재풀이 카드만 단추가 빠져 있었다).
      '</div>' + tbDoneBtn(it.id) + '</div>' +
      '<div class="ps-given">' +
        (it.variant ? '<div class="ps-find"><b>교재에서 바꾼 것:</b> ' + fmtText(psText(String(it.variant))) + '</div>' : '') +
        (it.given ? fmtText(psText(it.given)) : '') +
        (it.find ? '<div class="ps-find"><b>구할 것:</b> ' + fmtText(psText(it.find)) + '</div>' : '') +
      '</div>' + tbFigHtml(it.id) + tableHtml +
      // 펼친 안은 문제 카드와 같은 칸 · 같은 순서(solStagesHtml) — 지문(given)은 위에 이미 보이니 주어진 조건 칸은 지문 밖 값(표 값)만.
      '<details class="q-answer"><summary>' + SOL_ANSWER_SUMMARY + '</summary>' +
        solStagesHtml({
          answer: '<div class="q-ans-val">' + renderAnswer(psText(it.answer)) + '</div>',
          // basic 은 위에 「교재 표 값」 줄로 이미 보인다 — 안에 다시 싣지 않는다(사용자 2026-12-03 12.3 「표 값이 두 번」).
          // 표 값은 위 「교재 표에서 찾는 값」 접힘에 이미 있다 — 안에 또 「주어진 조건」으로 같은 줄을 싣지 않는다(12-04 10.1 화면에서 두 번 보임).
          given: '',
          governing: gov ? '<div class="q-outline tb-steps">' + stepDivs(gov.governing) + '</div>' : '',
          analysis: (solHtml || solDiag || stHtml || prepHtml)
            ? (prepHtml
                ? (stHtml + '<div class="ps-sol-grid">' + prepHtml + '<div class="q-outline tb-steps ps-main-sol"><div class="ps-main-head">본 풀이 (표 값 대입)</div>' + solHtml + '</div></div>')
                : (stHtml + '<div class="q-outline tb-steps">' + solHtml + '</div>')) + solDiag
            : '',
          pitfall: it.pitfall ? '<div class="tb-why">' + fmtText(String(it.pitfall)) + '</div>' : ''
        }) +
        checkHtml +
      '</details>' +
      (it.id ? selfmarkHtml('data-tb', it.id, psMk, 'theory') : '') +
    '</article>';
}
// 교재 문제 검색 — 「교재 문제만」일 때 보이는 칸. 이론 탭 안 교재 카드(`data-ps-key`)를 낱말이 다 든 것만 남긴다.
// 다른 종류를 고르면 거름을 풀어 둔다(숨긴 카드가 「전체」에서 사라져 보이지 않게).
function applyPresolvedFilter(){
  var searchEl = document.getElementById('presolvedSearchInput');
  var countEl = document.getElementById('presolvedCount');
  var cards = document.querySelectorAll('#theoryList .sec-flow-textbook .tb-card');
  var on = (typeof theoryKind !== 'undefined' && theoryKind === 'textbook');
  var q = (on && searchEl) ? (searchEl.value || '').trim().toLowerCase() : '';
  var tokens = q ? q.split(/\s+/) : [];
  var shown = 0;
  for(var i = 0; i < cards.length; i++){
    var hay = cards[i].getAttribute('data-ps-key') || '';
    var match = !tokens.length || tokens.every(function(tok){ return hay.indexOf(tok) >= 0; });
    cards[i].hidden = !match;
    if(match) shown++;
  }
  // 0건이면 숫자만 두지 않고 말로 알린다(2층 QA 2026-11-23: 「0 / 93문항」 만 떠 고장으로 읽혔다).
  if(countEl) countEl.textContent = tokens.length ? (shown ? shown + ' / ' + cards.length + '문항' : '결과 없음 (0 / ' + cards.length + '문항) — 다른 낱말로 찾아 보세요') : ('총 ' + cards.length + '문항');
}
if(document.getElementById('presolvedSearchInput')) document.getElementById('presolvedSearchInput').addEventListener('input', function(){ applyPresolvedFilter(); syncKindFilter(); });

/* ★★ 종류 거르기 (신설 2026-11-20, 사용자 「버튼 하나 누르면 이론만 예제만 문제만 이렇게 필터링으로 모아서 볼 수 있게」).
   이론 탭: all · theory(본문·잘 놓쳐요·유도·이해도 체크) · example · textbook — 이론 탭 `<section>` 의 `data-kf` 로 CSS 가 숨기고,
   고른 종류가 하나도 없는 절은 통째로 접는다(`kf-off`). 절 머리는 남는다. 응용 탭: applied(전부).
   「심화만」(advanced) 단추는 걷었다(2026-12-04) — 응용 탭이 변별 · 심화 묶음으로 늘 갈라 보인다. */
var theoryKind = 'all';
function kindAvailable(k){
  var probs = (typeof hiddenPages === 'undefined' || hiddenPages.indexOf('problems') >= 0 || CH.examMode) ? [] : (CH.problems || []);
  if(k === 'example') return !!document.querySelector('#theoryList .sec-flow-example');
  if(k === 'textbook') return !!document.querySelector('#theoryList .sec-flow-textbook');
  if(k === 'applied') return probs.some(appliedProblem);
  return true;
}
function syncKindFilter(){
  var bar = document.getElementById('kindFilter');
  var page = document.querySelector('.page[data-page="theory"]');
  if(!bar || !page) return;
  var kind = theoryKind || 'all';
  if(kind !== 'all' && !kindAvailable(kind)) kind = theoryKind = 'all';
  page.setAttribute('data-kf', kind);
  var part = {example: '.sec-flow-example', textbook: '.sec-flow-textbook'}[kind];
  document.querySelectorAll('#theoryList .theory-item').forEach(function(item){
    item.classList.toggle('kf-off', !!part && !item.querySelector('.sec-flow:not([hidden]) ' + part));
  });
  var chap = document.querySelector('#theoryList .sec-flow-chapter');
  if(chap){
    var sel = kind === 'theory' ? '.sec-flow-deriv' : part;
    chap.classList.toggle('kf-off', !!sel && !chap.querySelector(sel));
  }
  if(currentPage === 'theory') readerSync();
  var onPage = currentPage === 'theory' || currentPage === 'problems';
  bar.hidden = true;
  var active = currentPage === 'problems' ? 'applied' : kind;
  bar.querySelectorAll('.kf-btn').forEach(function(b){
    var k = b.getAttribute('data-kf');
    b.hidden = !kindAvailable(k);
    b.classList.toggle('on', k === active);
    b.setAttribute('aria-pressed', String(k === active));
  });
  // 판이 있는 장(시험 모드 아님): 응용 · 심화 대신 판 단추 — 누르면 응용 탭의 그 판 문항으로 간다
  var kfSets = document.getElementById('kfSets');
  var setsHere = !CH.examMode && examSetList();
  if(setsHere) bar.hidden = !onPage;              // 판 단추만 남은 줄 — 판이 있는 장에서만 보인다
  if(kfSets) kfSets.innerHTML = setsHere ? examSetTabs().replace(/class="exam-set-btn on"/,
      currentPage === 'problems' ? 'class="exam-set-btn on"' : 'class="exam-set-btn"') : '';
  if(setsHere) bar.querySelectorAll('.kf-btn[data-kf="applied"]').forEach(function(b){ b.hidden = true; });
  var showSearch = currentPage === 'theory' && kind === 'textbook';
  if(document.getElementById('presolvedSearchInput')) document.getElementById('presolvedSearchInput').hidden = !showSearch;
  if(document.getElementById('presolvedCount')) document.getElementById('presolvedCount').hidden = !showSearch;
}
document.getElementById('kindFilter').addEventListener('click', function(e){
  var b = e.target.closest('.kf-btn');
  if(!b) return;
  var k = b.getAttribute('data-kf');
  if(k === 'applied'){
    renderProblems();
    renderPracCard();
    showPage('problems');
  } else {
    theoryKind = k;
    showPage('theory');
    applyPresolvedFilter();
  }
  syncKindFilter();
  window.scrollTo(0, tabTopScroll());
});
// 교재 카드 풀이 줄 — 번호 없이 줄만 쌓고, 「=」 로 시작하는 줄은 앞 줄의 등호에 맞춰 아래로 전개한다
//   (2026-10-11 사용자 「의미없는 2. 3. 은 왜 붙이는데 · = 등호 라인 맞춰서 밑으로 쭉 전개하면 되는걸」 M207-TB-EQ-CHAIN).
//   사슬 첫 줄이 수식 하나(\(좌변 = 우변\))이면 첫 「=」 에서 갈라 왼쪽 칸에 좌변을 두고, 뒤 줄의 「= …」 을 오른쪽 칸에 세운다.
//   첫 줄에 글이 섞여 가를 수 없으면 뒤 줄을 들여 쓴다.
function tbStepText(st){ return String((st && typeof st === 'object') ? (st.text || '') : (st || '')).trim(); }
function tbIsCont(st){ return /^(\\\(\s*)?=/.test(tbStepText(st)); }
function tbSplitEq(t){
  var m = /^\\\(([\s\S]*)\\\)$/.exec(t);
  if(!m || m[1].indexOf('\\(') >= 0) return null;
  var s = m[1], depth = 0;
  for(var i = 0; i < s.length; i++){
    var c = s.charAt(i);
    if(c === '{') depth++; else if(c === '}') depth--;
    else if(c === '=' && depth === 0) return ['\\(' + s.slice(0, i).trim() + '\\)', '\\(' + s.slice(i).trim() + '\\)'];
  }
  return null;
}
function tbStepsHtml(list){
  if(!list || !list.length) return '';
  var out = [], i = 0;
  while(i < list.length){
    var j = i + 1;
    while(j < list.length && tbIsCont(list[j])) j++;
    if(j - i === 1 || typeof list[i] === 'object'){
      out.push('<div class="tb-step">' + renderStep(list[i]) + '</div>');
      for(var k = i + 1; k < j; k++) out.push('<div class="tb-step tb-cont">' + renderStep(list[k]) + '</div>');
    } else {
      var t0 = tbStepText(list[i]);
      var head = tbSplitEq(t0);
      // 첫 줄이 「=」 없는 수식 하나(\(k × (2i − j)\))면 그 전체가 좌변이고 첫 「= …」 줄이 같은 행에 선다
      if(!head && /^\\\([^]*\\\)$/.test(t0) && t0.slice(2).indexOf('\\(') < 0) head = [t0, null];
      if(head){
        var conts = list.slice(i + 1, j).map(tbStepText);
        if(head[1] === null) head[1] = conts.shift();
        var rows = '<div class="tb-lhs">' + fmtText(head[0]) + '</div><div>' + fmtText(head[1]) + '</div>';
        conts.forEach(function(c){ rows += '<div></div><div>' + fmtText(c) + '</div>'; });
        out.push('<div class="tb-step tb-chain">' + rows + '</div>');
      } else {
        out.push('<div class="tb-step">' + renderStep(list[i]) + '</div>');
        for(var k3 = i + 1; k3 < j; k3++) out.push('<div class="tb-step tb-cont">' + renderStep(list[k3]) + '</div>');
      }
    }
    i = j;
  }
  return '<div class="q-outline tb-steps">' + out.join('') + '</div>';
}
// 번호별 카드 — 번호마다 펼치면 그 번호의 답과 풀이가 함께 나오고, 핵심은 첫 번호에만 둔다
//   (2026-10-11 사용자 「핵심은 하나만 나타나도 되는거니까 각각 첫번째에 · 각각에 대해 답만 하는게 아니라 그 밑에 풀이 나오게」
//   M207-TB-SPLIT). 풀이 줄은 머리의 번호(「#3 …」)로 그 번호에 붙고, 번호 없는 뒷줄은 앞 번호를 잇는다.
//   첫 번호 앞의 번호 없는 줄(공통 준비: 주어진 벡터·쓰는 공식)은 번호마다 맨 앞에 되풀이한다 — 한 번호만 펼쳐도 풀이가 선다.
//   번호가 붙은 줄이 하나도 없으면 풀이 전체를 맨 아래 「해설 펼치기」 칸에 둔다(번호별로 가를 근거가 없다).
function textbookSplitHtml(it, split, keyStage, solDiag){
  var steps = it.outline || [];
  var refs = split.parts.map(function(pt){ return pt.ref; });
  var common = [], byRef = {}, loose = [], cur = null;
  steps.forEach(function(st){
    var t = String((st && st.text) || st || '').trim();
    var hit = refs.filter(function(r){
      return t.indexOf(r) === 0 && !/[0-9A-Za-z]/.test(t.charAt(r.length));
    })[0];
    // 제 번호 칸 안에서는 머리의 「#3 」 을 뗀다 — 칸 제목이 이미 번호다
    if(hit){
      var rest = t.slice(hit.length).replace(/^[\s:]+/, '');
      var own = typeof st === 'string' ? rest : Object.assign({}, st, {text: rest});
      cur = hit; (byRef[hit] = byRef[hit] || []).push(own); return;
    }
    if(cur) byRef[cur].push(st); else common.push(st);
  });
  var anyRef = refs.some(function(r){ return byRef[r]; });
  if(!anyRef){ loose = common; common = []; }
  var ol = tbStepsHtml;
  var html = split.parts.map(function(pt, k){
    var mine = anyRef ? common.concat(byRef[pt.ref] || []) : [];
    return tbPromptHtml(it, pt.ref) + '<details class="q-answer tb-ans-one"><summary>' + fmtText(pt.ref) + ' 답 · 풀이 펼치기</summary>' +
      (k === 0 ? keyStage : '') +
      '<div class="sol-stage"><div class="sol-stage-head">답</div><div class="q-ans-val' + reviewClass(it, 'answer') + '">' + renderAnswer(pt.text) + '</div></div>' +
      (mine.length ? '<div class="sol-stage"><div class="sol-stage-head">' + SOL_STAGE_NAME.analysis + '</div><div class="q-outline-wrap' + reviewClass(it, 'outline') + '">' + ol(mine) + '</div></div>' : '') +
      '</details>';
  }).join('');
  // 「묶어 보기」 문단은 그리지 않는다(2026-10-11 사용자 「묶어 보기 이런거 없애」) — 데이터에 남아 있어도 화면 밖이다.
  var bundle = '';
  var tail = (loose.length || solDiag) ? '<div class="sol-stage"><div class="sol-stage-head">' + SOL_STAGE_NAME.analysis + '</div><div class="q-outline-wrap' + reviewClass(it, 'outline') + '">' + ol(loose) + '</div>' + solDiag + '</div>' : '';
  var links = textbookReviewLinks(it);
  if(bundle || tail) html += '<details class="q-answer"><summary>해설 펼치기</summary>' + bundle + tail + links + '</details>';
  else html += links;
  return html;
}
// 막히면 돌아갈 자리 — 문항의 학습목표가 가리키는 이론 절·공식(자가점검 「다시 보기」와 같은 출처).
// 사용자 2026-10-07 「이해 못한 경우 이론이든 뭐든 그거 설명하는 쪽으로 하이퍼링크」(SYS-20261007-TEXTBOOK-REVIEW-LINKS).
// 같은 장 xlink 라 착지·「보던 자리로 돌아가기」 칩은 같은 장 링크 처리기가 맡는다.
// 공식은 문항 자신의 relatedFormulas 만 건다 — 학습목표의 공식 목록은 목표 전체 몫이라 문항과 무관한 공식이 붙었다
// (2026-10-07 질량·무게 문항에 「동압의 꼴」, 사용자 「왜 넣는거지」 SYS-20261007-TB-REVIEW-LINK-MISMATCH).
function textbookReviewLinks(it){
  var los = {}, seen = {}, links = [];
  (CH.learningObjectives || []).forEach(function(lo){ if(lo && lo.id) los[lo.id] = lo; });
  (it.objectives || []).forEach(function(oid){
    var lo = los[oid];
    if(!lo) return;
    (lo.relatedSections || []).forEach(function(sid){
      var s = sectionById[sid];
      if(!s || seen['s' + sid]) return;
      seen['s' + sid] = 1;
      links.push('<a class="xlink recap-link" href="#theory-' + esc(sid) + '">' + esc(CH.theoryLabel || '이론') + ' · ' + theoryHeadingHtml(s) + '</a>');
    });
  });
  (it.relatedFormulas || []).forEach(function(fid){
    var idx = formulaIndexById[fid];
    if(idx === undefined || seen['f' + fid]) return;
    seen['f' + fid] = 1;
    links.push('<a class="xlink recap-link" href="#formula-' + esc(fid) + '">공식 · ' + fmtText(CH.derivation.formulas[idx].name) + '</a>');
  });
  return links.length ? '<div class="recap-links tb-review"><span>막히면 다시 보기 →</span>' + links.join('') + '</div>' : '';
}
// renderTextbook 은 renderSectionFlows 끝에서 부른다(흐름 자리를 다시 그리면 교재 칸도 지워지므로).

// ---- derivation stepper (one formula at a time) ----
var stageMeta = {
  single_blank: {cls:'stage1', label:'1단계 · 빈칸 채우기'},
  // multi_blank는 ch03이 실제로 쓰고 있었는데 이 표에 없었다(2026-07-26 실측).
  // 그 결과 ch03 문풀 5개 중 3개가 열리는 순간 TypeError로 죽었다 — stageMeta[stage]가
  // undefined라 sm.cls에서 터진다. 빈 컬렉션 결함과 같은 부류(데이터 값이 조회표에 없음)다.
  multi_blank: {cls:'stage1', label:'1단계 · 빈칸 여러 개'},
  process_fill: {cls:'stage2', label:'2단계 · 풀이 통째로 쓰기'},
  assembly: {cls:'stage3', label:'3단계 · 구조 조립'}
};
// 난이도 어휘 — **빌드의 DIFFICULTY_TIERS와 반드시 일치해야 한다**(tools/test_checks.py가 감시).
// 열린 날 2026-07-26: ch04가 'advanced'를 쓰는데 이 표에는 'discriminating'만 있어서
// 배지에 영문 'advanced'가 그대로 나갔고 `.diff-advanced` CSS도 없어 무스타일로 렌더됐다.
// 문풀 stage 사고(같은 날)와 **같은 부류**(데이터 값이 뷰어 조회표에 없음)인데 그때
// difficulty까지 쓸지 않아 재발했다. 어휘는 AGENTS 문제 설계 규칙의 basic/intermediate/advanced로 통일.
// advanced 는 「변별」 → 「심화」(2026-11-20) → 다시 「변별」(2026-12-04) — 「심화」는 이제 눈금 8 이상 묶음 이름이다.
var diffLabel = {basic:'기초', intermediate:'중급', advanced:'변별'};   // 「심화」는 눈금 8 이상 묶음 이름이라 변별 배지에 안 쓴다(2026-12-04)
function diffBadge(d){
  var known = Object.prototype.hasOwnProperty.call(diffLabel, d);
  return '<span class="badge diff diff-' + esc(known ? d : 'unknown') + '"' + (d === 'advanced' ? ' title="변별 문항"' : '') + '>' +
         esc(known ? diffLabel[d] : '난이도 미표기') + '</span>';
}

// ★ 스키마 확장 2026-07-26 — 식을 가로로 붙이지 않고 **세로로 세운다**.
// 사용자 지적: "수학 식이니까 식이 메인이 되어야 하지 않나. 텍스트는 부이고."
// `latex`가 문자열이면 종전대로 한 줄, **배열이면 각 줄을 독립 행으로** 쌓는다.
// 열역학 기존 데이터는 전부 문자열이라 렌더가 바뀌지 않는다(선택 확장).
// 2026-07-28 확장 — 한 줄이 **배열이면 그 줄을 병렬 열**로 그린다(점선 구분).
// 사용자: "R(x) 우측 쪽에 점점점 경계 그어놓고 R*(y)로 나타내면 안 되나? 병렬 느낌으로.
//          중간에 텍스트 나오는 건 1줄로 냅두고 수식 부분만 병렬로."
// 그래서 설명(appliesTo)은 건드리지 않고 `latex`의 행 구조만 확장한다 —
// 새 필드를 만들면 형식이 또 갈린다(인박스 17의 교훈).
// 2026-09-09 확장 — **여러 줄이면 등호를 세로로 맞춘다**(사용자: *"= 기준으로 = 좌측에
// 있는 요소들은 그냥 우측정렬로 둔 것 같은데 흠.. 뭔가 보기가 좋진 않네"*). 줄마다 따로
// 배치하면 좌변 길이가 다를 때 등호가 들쭉날쭉해 두 줄이 한 식으로 안 읽힌다. LaTeX 의
// `align` 이 하는 일과 같다.
//
// ★ **렌더된 HTML 을 쪼개지 않는다 — latex 원문에서 가른다.** HTML 문자열에서 `=` 를 찾으면
//   `&equals;`·태그 속성·이미 렌더된 분수 안까지 걸린다. 원문은 중괄호 깊이만 세면 된다.
function splitRelation(src){
  if (typeof src !== 'string') return null;
  var depth = 0;
  for (var i = 0; i < src.length; i++) {
    var c = src.charAt(i);
    if (c === '\\') { i++; continue; }          // 제어열 다음 글자는 구조가 아니다
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '=' && depth === 0) {
      var lhs = src.slice(0, i).trim(), rhs = src.slice(i + 1).trim();
      // 한쪽이 비면 등호가 아니라 꾸밈이다(`= a` 같은 이어짓기) — 손대지 않는다
      return (lhs && rhs) ? {lhs: lhs, rhs: rhs} : null;
    }
  }
  return null;
}
//@section d
function chainEqHtml(line){
  var s = String(line == null ? '' : line);
  // 화살표(→ · \rightarrow · \Rightarrow · \implies 등)로 이은 두 독립 등식을 한 연쇄식으로 합치지 않고 각각 가른다(2026-12-08 SYS-20261208-EQCHAIN-ARROW-SPLIT-AND-GREEDY-PACK).
  var arrowSegs = [], curA = '', depthA = 0, hitArrow = false;
  var RE_ARW = /^(?:\u2192|\u21D2|\\(?:longrightarrow|Longrightarrow|rightarrow|Rightarrow|implies|to(?![A-Za-z])))/;
  for (var ai = 0; ai < s.length; ai++) {
    var ac = s.charAt(ai);
    if (depthA === 0) {
      var am = RE_ARW.exec(s.slice(ai));
      if (am) {
        var seg = curA.replace(/^(?:\\[,;:! ]|\s)+|(?:\\[,;:! ]|\s)+$/g, '');
        if (seg) arrowSegs.push(seg);
        curA = ''; ai += am[0].length - 1; hitArrow = true; continue;
      }
    }
    if (ac === '\\' && ai + 1 < s.length) { curA += ac + s.charAt(ai + 1); ai++; continue; }
    if (ac === '{' || ac === '(' || ac === '[') depthA++;
    else if ((ac === '}' || ac === ')' || ac === ']') && depthA > 0) depthA--;
    curA += ac;
  }
  arrowSegs.push(curA.trim());
  // 먼저 `\` 를 한 덩이씩 읽은 뒤 화살표 앞뒤 공백·LaTeX 강제 공백(`\ ` 등)을 걷어야 `x\ \Rightarrow` 에서 단독 `\` 가 남지 않는다(2026-12-08).
  arrowSegs = arrowSegs.map(function(x){
    return x.replace(/^(?:\\[,;:! ]|\s)+|(?:\\[,;:! ]|\s)+$/g, '');
  }).filter(Boolean);
  if (hitArrow && arrowSegs.length > 1 && arrowSegs.every(function(seg){ return splitTopEquals(seg).length >= 2; })) {
    var subChains = arrowSegs.map(function(seg){ return chainEqHtml(seg); });
    if (subChains.every(Boolean)) return subChains.join('');
  }
  var parts = splitTopEquals(s);
  if (parts.length < 2 || !parts[0].trim() || parts.slice(1).some(function(p){ return !p.trim(); })) return null;
  if (parts.length >= 3 && hasTopListComma(s)) return null;
  // Not an equation chain: a Hangul prose sentence (「➜ 확인 — x = 1 의 … = 3 으로 맞습니다」 was stacked at every =) or a
  //   line whose left side is a blank token (「___@BLANK_7___ = …」 floated above the right side). 2026-12-01 공수2 ch12.
  //   Text inside \text{…} does not count as prose.
  if (/[가-힣]/.test(s.replace(/\\(?:text|textrm|mathrm|mbox)\s*\{[^{}]*\}/g, '')) || /BLANK/.test(parts[0])) return null;
  // 쌓을지는 그린 뒤 실제 폭으로 정한다(2026-11-23 사용자 「η 는 왜 세로로 · 공식 짧잖아 · 세로는 공식이 길어 가로로 이으면 줄이 넘어갈 때」).
  var fit = parts.length >= 3;
  var rows = fit ? parts.slice(1) : [parts.slice(1).join('=')];
  return '<div class="eqchain' + (fit ? ' eqchain-fit eqchain-flat' : '') + '">' + rows.map(function(r, i){
    return '<span class="eqchain-l">' + (i === 0 ? renderMath(parts[0].trim()) : '') + '</span>'
      + '<span class="eqchain-r">' + renderMath('= ' + r.trim()) + '</span>';
  }).join('') + '</div>';
}
// 한 줄로 그린 연쇄식이 상자를 넘치면 쌓되, 짧은 '= ...' 조각들은 한 줄에 들어가는 만큼 탐욕적으로 묶어 등호 열에 맞춘다(2026-12-08 SYS-20261208-EQCHAIN-ARROW-SPLIT-AND-GREEDY-PACK).
//   잴 때마다 원래 쌍으로 복원해 한 줄로 되돌려 재므로 창이 넓어지면 다시 한 줄이 되고, 폭 0(숨은 탭)은 건너뛴다.
function fitEqChain(el){
  if(!el.clientWidth) return;
  if(typeof el.querySelectorAll === 'function' && el.__eqOrig){
    while(el.firstChild) el.removeChild(el.firstChild);
    el.__eqOrig.forEach(function(o){
      o.children.forEach(function(c){ o.r.appendChild(c); });
      el.appendChild(o.l);
      el.appendChild(o.r);
    });
  }
  el.classList.add('eqchain-flat');
  if(el.scrollWidth <= el.clientWidth + 1) return;
  if(typeof el.querySelectorAll !== 'function'){ el.classList.remove('eqchain-flat'); return; }
  var ls = el.querySelectorAll(':scope > .eqchain-l'), rs = el.querySelectorAll(':scope > .eqchain-r');
  if(!el.__eqOrig && ls.length === rs.length && rs.length >= 2){
    var orig = [];
    for(var oi = 0; oi < rs.length; oi++) orig.push({l: ls[oi], r: rs[oi], children: Array.prototype.slice.call(rs[oi].childNodes)});
    el.__eqOrig = orig;
  }
  var lhsW = ls[0] ? ls[0].getBoundingClientRect().width : 0;
  var segWs = [];
  for(var si = 0; si < rs.length; si++) segWs.push(rs[si].getBoundingClientRect().width);
  el.classList.remove('eqchain-flat');
  if(segWs.length >= 2 && el.__eqOrig && lhsW + segWs[0] < el.clientWidth){
    var avail = el.clientWidth - lhsW - 10;
    var groups = [[0]], curW = segWs[0];
    for(var gi = 1; gi < segWs.length; gi++){
      if(curW + 8 + segWs[gi] <= avail){ groups[groups.length - 1].push(gi); curW += 8 + segWs[gi]; }
      else { groups.push([gi]); curW = segWs[gi]; }
    }
    if(groups.length >= 2 && groups.length < segWs.length){
      var pairs = el.__eqOrig;
      while(el.firstChild) el.removeChild(el.firstChild);
      groups.forEach(function(g, rowIdx){
        var lEl;
        if(rowIdx === 0) lEl = pairs[0].l;
        else { lEl = document.createElement('span'); lEl.className = 'eqchain-l'; }
        var rEl = document.createElement('span');
        rEl.className = 'eqchain-r' + (g.length > 1 ? ' eqchain-packed' : '');
        g.forEach(function(idx){
          if(g.length > 1){
            var seg = document.createElement('span');
            seg.className = 'eqchain-seg';
            pairs[idx].children.forEach(function(c){ seg.appendChild(c); });
            rEl.appendChild(seg);
          }else{
            pairs[idx].children.forEach(function(c){ rEl.appendChild(c); });
          }
        });
        el.appendChild(lEl);
        el.appendChild(rEl);
      });
    }
  }
}
var EQCHAIN_RO = typeof ResizeObserver === 'function' ? new ResizeObserver(function(es){
  es.forEach(function(e){ fitEqChain(e.target); });
}) : null;
// 연쇄식은 여러 렌더러가 innerHTML 로 넣는다 — 새로 붙은 것을 한곳에서 잡아 크기 감시에 건다(폭이 바뀌면 다시 잰다).
if(EQCHAIN_RO && typeof MutationObserver === 'function') new MutationObserver(function(ms){
  ms.forEach(function(m){ m.addedNodes.forEach(function(n){
    if(n.nodeType !== 1) return;
    if(n.classList.contains('eqchain-fit')) EQCHAIN_RO.observe(n);
    n.querySelectorAll('.eqchain-fit').forEach(function(c){ EQCHAIN_RO.observe(c); });
  }); });
}).observe(document.documentElement, {childList: true, subtree: true});
// 이 줄보다 먼저 그려진 것(이론 본문 첫 렌더)도 건다 — 감시자를 늦게 세워 첫 렌더 식이 한 번도 안 재졌다(2026-11-24 실측 420px 에서 넘침 24개).
if(EQCHAIN_RO) document.querySelectorAll('.eqchain-fit').forEach(function(c){ EQCHAIN_RO.observe(c); });
// ResizeObserver 가 안 도는 환경(배경 창 · 옛 브라우저)도 있어 탭 전환 · 창 크기 · 접기 열림 때 한 번 더 전부 잰다(68개 안팎이라 싸다).
function fitAllEqChains(){ document.querySelectorAll('.eqchain-fit').forEach(fitEqChain); }
window.addEventListener('resize', function(){ clearTimeout(window.__eqChainT); window.__eqChainT = setTimeout(fitAllEqChains, 150); });
document.addEventListener('toggle', function(e){ if(e.target.open && e.target.querySelector && e.target.querySelector('.eqchain-fit')) e.target.querySelectorAll('.eqchain-fit').forEach(fitEqChain); }, true);
window.addEventListener('load', fitAllEqChains);
if(document.fonts && document.fonts.ready) document.fonts.ready.then(fitAllEqChains);
// 글꼴은 그 글자가 처음 보일 때(탭을 연 뒤) 늦게 내려받힌다 — fonts.ready 는 그 전에 이미 끝나 있고 크기 감시자는 상자 크기가 안 변하면 안 깬다.
//   표준 모드(doctype, 2026-12-03)에서 전전 ch02 390px 의 연쇄식 4개가 늦게 넓어진 채 한 줄로 남아 넘쳤다(재측정: fitAll 한 번이면 0).
if(document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function(){ clearTimeout(window.__eqChainF); window.__eqChainF = setTimeout(fitAllEqChains, 50); });
function syncThWideFromDom(){
  var anyWide = false;
  document.querySelectorAll('.theory-item .qcard > details.q-answer[open]').forEach(function(d){
    var card = d.parentElement;
    if(card && card.querySelector(':scope > .diagram-box, :scope > .q-fig-hint')){
      card.classList.add('th-wide');
      anyWide = true;
    }
  });
  if(anyWide && typeof fitThWideCards === 'function') fitThWideCards();
}
// 이론 탭 안 문제 카드 — 정답 접기(.q-answer)를 연 동안만 th-wide(2열로 넓힘, CSS 주석이 정본). 삽화 있는 카드만.
//   click 시점에 동기적으로 th-wide 와 --th-wide-w 를 함께 적용해 1열 펼침 → 2열 이동 구분동작을 막는다(2026-12-08).
document.addEventListener('click', function(e){
  var sum = e.target && e.target.closest && e.target.closest('.theory-item .qcard > details.q-answer > summary');
  if(!sum) return;
  if(e.target.closest('a, button, input, select, textarea')) return;
  var d = sum.parentElement, card = d && d.parentElement;
  if(!d || !card) return;
  e.preventDefault();
  var nextOpen = !d.open;
  var hasFig = !!card.querySelector(':scope > .diagram-box, :scope > .q-fig-hint');
  card.classList.toggle('th-wide', nextOpen && hasFig);
  if(!nextOpen || !hasFig) card.style.removeProperty('--th-wide-w');
  else fitThWideCards();
  d.open = nextOpen;
  fitThWideCards();
}, false);
document.addEventListener('toggle', function(e){
  var d = e.target;
  if(!d || !d.matches || !d.matches('.theory-item .qcard > details.q-answer')) return;
  var card = d.parentElement;
  card.classList.toggle('th-wide', d.open && !!card.querySelector(':scope > .diagram-box, :scope > .q-fig-hint'));
  if(!card.classList.contains('th-wide')){
    card.style.removeProperty('--th-wide-w');
    card.classList.remove('th-stack');
  }
  if(!thFitFrame) thFitFrame = requestAnimationFrame(function(){ thFitFrame = 0; fitThWideCards(); });
}, true);
var thFitFrame = 0;
// 넓힐 폭 = 카드 왼쪽 ~ 창 오른쪽 #tabRail 비킨 여백, 문풀 폭이 상한(응용 탭과 같은 2열). 목차 레일은 겹칠 때만 비킨다.
//   창 크기가 바뀌면 다시 잰다(2026-11-27 제미나이 실측 — 펼칠 때 한 번만 재 1440 → 960 전환 때 오른쪽 밖으로 나감).
function fitThWideCards(){
  var pw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--practice-w')) || 1180;
  var tocEl = document.getElementById('theoryToc');
  var singleSec = document.documentElement.classList.contains('theory-single-sec');
  var tocLeft = (tocEl && !singleSec && window.innerWidth >= 1320 && getComputedStyle(tocEl).display !== 'none')
    ? tocEl.getBoundingClientRect().left : 0;
  var railEl = document.getElementById('tabRail');
  var railVisible = !!(railEl && !railEl.hidden && getComputedStyle(railEl).display !== 'none');
  var rightPad = railVisible ? Math.max(96, Math.ceil(window.innerWidth - railEl.getBoundingClientRect().left + 14)) : 24;
  var needHideToc = false;
  document.querySelectorAll('.theory-item .qcard.th-wide').forEach(function(card){
    if(!card.getClientRects().length) return;
    var left = card.getBoundingClientRect().left;
    var availToToc = tocLeft > left ? Math.floor(tocLeft - left - 20) : 0;
    var maxToRight = Math.max(0, Math.floor(window.innerWidth - left - rightPad));
    var maxW;
    if(availToToc >= 960){
      maxW = Math.min(pw, availToToc, maxToRight);
    } else {
      needHideToc = true;
      maxW = Math.min(pw, maxToRight);
    }
    card.style.setProperty('--th-wide-w', maxW + 'px');
    card.classList.toggle('th-stack', maxW < 1150);
    if(typeof fitEqChain === 'function'){ card.querySelectorAll('.eqchain-fit').forEach(fitEqChain); }
  });
  document.documentElement.classList.toggle('th-card-open', needHideToc);
}
// 표 열 폭 수치 균형(PROP-20261211-TABLE-COL-OUTLIER-WRAP):
//   ① 이상치 열(행≥3, median≥4, max/median≥1.8, max-median≥15)은 maxCh 상한으로 이상치 행만 2줄 접기
//   ② 짧은 열(max≤12)은 가로 여유가 있을 때 nowrap 으로 외톨이 1~2글자 줄바꿈 방지(넘치면 즉시 해제)
function classifyTableCols(colLensList){
  return colLensList.map(function(lens){
    if(!lens || !lens.length) return {mode: 'normal'};
    var sorted = lens.slice().sort(function(a, b){ return a - b; });
    var n = sorted.length;
    var med = (n % 2 === 1) ? sorted[(n - 1) >> 1] : (sorted[(n >> 1) - 1] + sorted[n >> 1]) / 2;
    var mx = sorted[n - 1];
    if(n >= 3 && med >= 4 && (mx / med) >= 1.8 && (mx - med) >= 15){
      return {mode: 'outlier', maxCh: Math.max(18, Math.min(34, Math.ceil(med * 1.65)))};
    }
    if(mx > 0 && mx <= 12){
      return {mode: 'short'};
    }
    return {mode: 'normal'};
  });
}
function balanceTableCols(root){
  if(typeof document === 'undefined') return;
  var wide = (typeof window !== 'undefined') ? window.innerWidth >= 640 : true;
  (root || document).querySelectorAll('table.tbl, table.cmp').forEach(function(tbl){
    var tbodyRows = tbl.tBodies && tbl.tBodies[0] ? [].slice.call(tbl.tBodies[0].rows) : [];
    var allRows = [].slice.call(tbl.rows || []);
    if(!wide || tbodyRows.length < 2){
      allRows.forEach(function(tr){ [].slice.call(tr.cells).forEach(function(td){
        if(td.dataset.tbal){ td.style.maxWidth = ''; td.style.whiteSpace = ''; delete td.dataset.tbal; }
      }); });
      return;
    }
    var ncols = tbodyRows[0].cells.length;
    if(!ncols) return;
    var colLens = [];
    for(var c = 0; c < ncols; c++){
      var arr = [];
      for(var r = 0; r < tbodyRows.length; r++){
        var cell = tbodyRows[r].cells[c];
        if(!cell || cell.colSpan > 1) continue;
        arr.push((cell.textContent || '').replace(/\s+/g, ' ').trim().length);
      }
      colLens.push(arr);
    }
    var plan = classifyTableCols(colLens);
    var shortCells = [];
    allRows.forEach(function(tr){
      for(var c = 0; c < Math.min(ncols, tr.cells.length); c++){
        var td = tr.cells[c];
        if(td.colSpan > 1) continue;
        var p = plan[c];
        if(p.mode === 'outlier'){
          td.style.maxWidth = p.maxCh + 'ch';
          td.style.whiteSpace = 'normal';
          td.dataset.tbal = 'out';
        } else if(p.mode === 'short'){
          td.style.whiteSpace = 'nowrap';
          td.dataset.tbal = 'short';
          shortCells.push(td);
        } else if(td.dataset.tbal){
          td.style.maxWidth = '';
          td.style.whiteSpace = '';
          delete td.dataset.tbal;
        }
      }
    });
    // 가로 넘침 안전 가드 — nowrap 적용 후 부모 폭을 넘으면 즉시 해제한다
    var lim = (tbl.parentElement && tbl.parentElement.clientWidth) ? tbl.parentElement.clientWidth : window.innerWidth;
    if(shortCells.length && tbl.scrollWidth > lim + 2){
      shortCells.forEach(function(td){ td.style.whiteSpace = ''; delete td.dataset.tbal; });
    }
  });
}
window.addEventListener('resize', function(){ clearTimeout(window.__thWideT); window.__thWideT = setTimeout(function(){ fitThWideCards(); balanceTableCols(document); }, 120); });
if(typeof document !== 'undefined'){
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ setTimeout(function(){ balanceTableCols(document); }, 0); });
  else setTimeout(function(){ balanceTableCols(document); }, 0);
}
// 로컬(file:// · localhost · 127.0.0.1)에서 build_site.py 재빌드 시 열려 있는 탭 자동 새로고침(2026-12-03).
//   공개 배포 호스트 및 자동화(navigator.webdriver) 에서는 동작하지 않는다.
(function(){
  if(typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if(!isLocal || (typeof navigator !== 'undefined' && navigator.webdriver)) return;
  // http 로컬은 cards.js 판 확인(이 페이지 Last-Modified)이 맡는다 — 도장은 사이트 전체 하나라 다른 장만 빌드해도 이 장을 새로고침했다(2026-12-06).
  if(location.protocol !== 'file:' && window.fetch) return;
  var refEl = document.querySelector('script[src*="_assets/viewer."], link[href*="_assets/viewer."]');
  var refAttr = refEl ? (refEl.getAttribute('src') || refEl.getAttribute('href') || '') : '';
  var stampBase = (/_assets\//.test(refAttr) ? refAttr.replace(/_assets\/.*$/, '') : '../') + '_build_stamp.js';
  var prevTs = null, busy = false;
  var stampArm = quietReloadPending(function(){ try { sessionStorage.setItem(KEEP_OPEN_KEY, '1'); } catch(ignore) {} softReload(); });
  function pollBuildStamp(){
    if(busy) return;
    busy = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = stampBase + '?t=' + Date.now();
    var done = function(ok){
      if(s.parentNode) s.parentNode.removeChild(s);
      busy = false;
      var ts = window.__SITE_BUILD_TS;
      if(ok && typeof ts === 'number'){
        // 연 지 60초 안이면 미룬다(prevTs 를 안 바꿔 다음 감시 때 다시 걸린다) — 새로고침은 1분에 한 번까지.
        //   60초 = 고른 값(사용자 2026-12-04 「1분에 1번 정도로 제한을 걸어」).
        // 표지(keep-open)를 남기고 새로고침한다 — 안 남기면 restoreOpenAnswers 가 F5 로 읽어 펼친 예제 · 풀이를 다 접는다
        //   (사용자 2026-12-06 「너가 업데이트 하는데 예제 자꾸 닫히는데」 — cards.js HEAD 갈래만 표지를 남기고 이 갈래는 안 남겼다).
        //   보고 있는 동안엔 미루고 창이 초점을 잃거나 가려질 때 바꾼다(cards.js quietReloadPending, 사용자 2026-12-06 「번쩍번쩍 거슬리는데」).
        if(prevTs !== null && ts !== prevTs){ if(performance.now() < 60000) return; stampArm(); return; }
        prevTs = ts;
      }
    };
    s.onload = function(){ done(true); };
    s.onerror = function(){ done(false); };
    (document.head || document.documentElement).appendChild(s);
  }
  pollBuildStamp();
  setInterval(pollBuildStamp, 2000);
  document.addEventListener('visibilitychange', function(){ if(!document.hidden) pollBuildStamp(); });
})();
// 따라다니는 삽화 — `diagrams[].follow` 가 있는 그림이 화면 위로 지나가면 오른쪽 구석에 작은 사본이 뜨고, 끝 자리(true = 그 절
//   본문 끝 · 글 = 그 글이 든 단락)가 화면 가운데까지 올라오면 사라진다(사용자 2026-12-04 「하나의 장 내에서 계속해서 인지하고 있어야
//   할 부분은 그걸 알아야 하는 부분까지 스크롤 내려도 사진이 따라다닐 수 있게」 · 「스크롤 내렸는데 삽화 없이 상태 번호는 … 이런거
//   크게 와닿을까?」). 전환 효과는 없다(정적 강조 취향). × 는 그 그림만 이 페이지에서 끈다 · 제목 줄을 끌어 옮기고 왼쪽 · 오른쪽 아래 모서리를 끌어 크기를 바꾼다(둘 다 기억).
// 문턱: 원본 아래끝이 화면 위 40px 위로 지나갔을 때 뜬다 · 끝 자리 위끝이 화면 높이 55% 위로 오면 진다(고른 값 — 끝 단락을 읽기 시작할 무렵).
// 못 보는 것: 사본은 SVG 복제라 그림 안 조작(짚어 보기 · 재생)은 원본에서만 된다.
(function(){
  if(typeof document === 'undefined') return;
  var box = null, cur = null, off = {}, raf = 0;
  function endOf(fig){
    var body = fig.closest('.theory-c') || fig.parentElement, key = fig.getAttribute('data-follow');
    if(key && key !== '1'){
      var els = body.querySelectorAll('p, li, h3, h4, .theory-sub, div');
      for(var i = 0; i < els.length; i++){
        var e = els[i];
        if(!(fig.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) || e.contains(fig)) continue;
        if(e.children.length > 3) continue;
        if(e.textContent.replace(/\s+/g, ' ').indexOf(key.replace(/\*\*/g, '').replace(/\s+/g, ' ')) >= 0) return {top: e.getBoundingClientRect().top};
      }
    }
    return {top: body.getBoundingClientRect().bottom};
  }
  function pick(){
    raf = 0;
    var figs = document.querySelectorAll('.page.active .diagram-box[data-follow]'), hit = null;
    for(var i = 0; i < figs.length; i++){
      var f = figs[i];
      if(off[f.id] || !f.offsetParent) continue;
      var r = f.getBoundingClientRect();
      if(r.bottom < 40 && endOf(f).top > window.innerHeight * 0.55) hit = f;
    }
    show(hit);
  }
  function show(f){
    if(f === cur) return;
    cur = f;
    if(!f){ if(box) box.hidden = true; return; }
    if(!box){
      box = document.createElement('div');
      box.className = 'fig-follow';
      box.innerHTML = '<div class="fig-follow-h"><span class="fig-follow-t"></span><button type="button" class="fig-follow-x" aria-label="따라다니는 그림 끄기">×</button></div><div class="fig-follow-b"></div><div class="fig-follow-gl" title="끌어서 크기 바꾸기"></div>';
      document.body.appendChild(box);
      box.querySelector('.fig-follow-x').addEventListener('click', function(e){ e.stopPropagation(); if(cur) off[cur.id] = true; show(null); });
      // 크기는 오른쪽 아래 모서리를 끌어 정한다(CSS resize) · 놓은 폭을 기억한다(사용자 2026-12-04 「크기도 내가 조정하게 했음 좋겠는데 땡기든가 해서」).
      try{ var sw = parseFloat(localStorage.getItem('figFollowW')); if(sw > 0) box.style.width = sw + 'px'; }catch(e){}
      // 왼쪽 아래 손잡이 — 오른쪽 끝은 두고 왼쪽 끝을 끈다(상자가 화면 오른쪽에 붙어 오른쪽 아래 모서리는 잡기 어렵다 ·
      //   사용자 2026-12-04 「왼쪽 아래도 가능하게 해주면 안되나」).
      var gl = box.querySelector('.fig-follow-gl'), gd = null;
      gl.addEventListener('pointerdown', function(e){ var r = box.getBoundingClientRect(); gd = {x: e.clientX, w: r.width, right: r.right}; gl.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); });
      gl.addEventListener('pointermove', function(e){ if(!gd) return; var w = Math.max(160, Math.min(window.innerWidth * 0.92, gd.w + (gd.x - e.clientX))); box.style.width = w + 'px'; box.style.left = (gd.right - w) + 'px'; box.style.right = 'auto'; });
      gl.addEventListener('pointerup', function(){ if(!gd) return; gd = null; try{ localStorage.setItem('figFollowPos', JSON.stringify({x: parseFloat(box.style.left), y: box.getBoundingClientRect().top})); }catch(e){} });
      if(window.ResizeObserver) new ResizeObserver(function(){ if(!box.hidden && box.offsetWidth) try{ localStorage.setItem('figFollowW', String(box.offsetWidth)); }catch(e){} }).observe(box);
      // 제목 줄을 끌어 옮긴다 · 놓은 자리(left/top px)를 localStorage 에 둔다 · 다시 뜰 때 창 안으로 당겨 놓는다.
      var h = box.querySelector('.fig-follow-h'), drag = null;
      try{ var sp = JSON.parse(localStorage.getItem('figFollowPos') || 'null'); if(sp) place(sp.x, sp.y); }catch(e){}
      h.addEventListener('pointerdown', function(e){ if(e.target.closest('.fig-follow-x')) return; var r = box.getBoundingClientRect(); drag = {dx: e.clientX - r.left, dy: e.clientY - r.top}; h.setPointerCapture(e.pointerId); e.preventDefault(); });
      h.addEventListener('pointermove', function(e){ if(drag) place(e.clientX - drag.dx, e.clientY - drag.dy); });
      h.addEventListener('pointerup', function(){ if(!drag) return; drag = null; try{ localStorage.setItem('figFollowPos', JSON.stringify({x: parseFloat(box.style.left), y: parseFloat(box.style.top)})); }catch(e){} });
    }
    var svg = f.querySelector('svg');
    box.querySelector('.fig-follow-t').textContent = f.getAttribute('data-follow-title') || '그림';
    var b = box.querySelector('.fig-follow-b');
    b.innerHTML = '';
    if(svg){ var c = svg.cloneNode(true); c.removeAttribute('id'); c.querySelectorAll('[id]').forEach(function(n){ n.removeAttribute('id'); }); b.appendChild(c); }
    box.hidden = false;
  }
  function place(x, y){
    var w = box.offsetWidth || 300, hh = box.offsetHeight || 200;
    box.style.left = Math.max(4, Math.min(window.innerWidth - w - 4, x)) + 'px';
    box.style.top = Math.max(4, Math.min(window.innerHeight - 40, y)) + 'px';
    box.style.right = 'auto';
  }
  function onScroll(){ if(!raf) raf = setTimeout(pick, 60); }
  window.addEventListener('scroll', onScroll, {passive: true});
  window.addEventListener('resize', onScroll);
  document.addEventListener('click', function(e){ if(e.target.closest && e.target.closest('.tab, [data-page-link]')) setTimeout(pick, 50); });
})();

(function mountDashboardReturnPill(){
  try {
    var ref = document.referrer ? decodeURIComponent(document.referrer) : '';
    var fromDash = ref.indexOf('복습대시보드.html') >= 0 || location.search.indexOf('from=dash') >= 0;
    if(!fromDash) return;
    var inRev = decodeURIComponent(location.pathname).indexOf('/종강판/') >= 0;
    var dashHref = (inRev ? '../../' : '../') + '복습대시보드.html';
    var bar = document.createElement('a');
    bar.href = dashHref;
    bar.className = 'dash-return-pill';
    bar.textContent = '← 복습 대시보드로 돌아가기';
    if (document.documentElement.classList.contains('jr-open-public')) {
      var syncPill = function() {
        try { bar.hidden = localStorage.getItem('jeongri:personal-tools:v1') !== '1'; }
        catch (_) { bar.hidden = true; }
      };
      bar.textContent = '← 이 브라우저의 복습 대시보드';
      syncPill();
      window.addEventListener('storage',syncPill);
      window.addEventListener('pageshow',syncPill);
    }
    bar.style.cssText = 'position:fixed;bottom:16px;left:16px;z-index:940;padding:7px 13px;border-radius:999px;background:var(--paper-raised,#fff);color:var(--ink,#1f2937);border:1.5px solid var(--copper,#0f5e54);box-shadow:0 4px 14px rgba(0,0,0,.12);font-size:12.5px;font-weight:700;text-decoration:none;';
    document.body.appendChild(bar);
  } catch(ignore) {}
})();
