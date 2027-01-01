// Stage 3 v2.6 Production Learning Viewer Engine (Zero backticks / Zero template literals)

if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
  try { history.scrollRestoration = 'manual'; } catch (e) {}
}

if (typeof window !== 'undefined') window.__V26_VIEWER = true;

var LEGACY_LEDGER_STORAGE_KEY = 'jeongri:ledger:v3';
var RETURN_CRUMB_KEY = 'jeongri:returnCrumb:v26';
var CROSS_JUMP_BACK_KEY = 'v26:crossJumpBack';
var CROSS_JUMP_RESTORE_KEY = 'v26:crossJumpRestore';
var THEME_STORAGE_KEY = 'jeongri:theme:v26';
var READER_SCALE_KEY = 'jeongri:readerScale:v26';
var TRAINING_SCAFFOLD_KEY = 'jeongri:trainingScaffold:v26';
var KEEP_OPEN_KEY = 'keep-open:' + (typeof location !== 'undefined' ? location.pathname : '');

function loadTrainingScaffoldMode() {
  try {
    return localStorage.getItem(TRAINING_SCAFFOLD_KEY) === 'first-learn' ? 'first-learn' : 'review';
  } catch (e) {}
  return 'review';
}

var ERROR_CAUSE_TAGS = [
  { code: 'E1', label: 'E1 첫수·모델링' },
  { code: 'E2', label: 'E2 전제·가중치 누락' },
  { code: 'E3', label: 'E3 단위·치수 환산' },
  { code: 'E4', label: 'E4 부호·방향 오류' },
  { code: 'E5', label: 'E5 대수·적분 산수' },
  { code: 'E6', label: 'E6 물성표·조건 오독' }
];

var BOGI_DISP_LETTERS = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ'];
var DIFF_LABEL_MAP = { basic: '기초', intermediate: '중급', advanced: '변별' };

function v26TrueSubject() {
  return String((typeof CH !== 'undefined' && CH && CH.subject) || (typeof CURRENT_SUBJECT !== 'undefined' ? CURRENT_SUBJECT : '') || '');
}

function buildDefaultSrItems() {
  var items = [];
  var subj = String((typeof CH !== 'undefined' && CH && CH.subject) || (typeof CURRENT_SUBJECT !== 'undefined' ? CURRENT_SUBJECT : '') || '');
  var chNum = (CH && CH.chapterNumber) || 1;
  var secs = ((CH && CH.theory && CH.theory.sections) || []).filter(function(s) { return !s.chapterSummary; });
  secs.slice(0, 3).forEach(function(sec, idx) {
    var b0 = (sec.beats && sec.beats[0]) || null;
    if (!b0) return;
    items.push({
      hash: 'seed-' + subj + '-ch' + chNum + '-' + sec.id,
      subj: subj + ' ' + chNum + '장',
      q: '[' + (sec.num || ((idx + 1) + '절')) + '] ' + (sec.heading || sec.title || '') + '의 핵심 원리는?',
      a: b0.anchor || '',
      interval: 1,
      reps: 0,
      dueLabel: '오늘 점검'
    });
  });
  return items;
}

// The old v3 queue belongs to the entire origin. Leave it untouched and
// only restore records whose subject, chapter, ID and question agree.
function srChapterScope() {
  var chSubj = String((typeof CH !== 'undefined' && CH && CH.subject) || '');
  var curSubj = String(typeof CURRENT_SUBJECT !== 'undefined' ? CURRENT_SUBJECT : '');
  var scopeSubj = (chSubj && curSubj && chSubj !== curSubj) ? (chSubj + '|' + curSubj) : (chSubj || curSubj);
  return JSON.stringify([scopeSubj, String(CH.chapterNumber)]);
}

function srCardHash(hash) {
  return hash + '@' + srChapterScope();
}

function srLedgerKey() {
  return 'jeongri:ledger:v4:' + srChapterScope();
}

function restoreLegacySrItems(legacy, defaults) {
  var label = String((typeof CH !== 'undefined' && CH && CH.subject) || (typeof CURRENT_SUBJECT !== 'undefined' ? CURRENT_SUBJECT : '') || '') + ' ' + CH.chapterNumber + '장';
  var catalog = Object.create(null);
  function register(hash, question, qualified) {
    catalog[hash] = catalog[hash] === undefined ? { q: question, hash: qualified } : null;
  }
  defaults.forEach(function(seed) { register(seed.hash, seed.q, seed.hash); });
  var tests = CH.assessments || {};
  (tests.ox || []).forEach(function(ox) {
    var hash = 'cbm-' + ox.id;
    register(hash, '[O/X 개념 경계] ' + (ox.claim || ox.prompt || ''), srCardHash(hash));
  });
  (tests.bogi || []).forEach(function(q) {
    (Array.isArray(q.bogi) ? q.bogi : []).forEach(function(stmt) {
      var hash = 'mtf-' + q.id + '-' + (stmt.k || stmt.label);
      register(hash, '[MTF 진술 판별] ' + (stmt.t || stmt.text || ''), srCardHash(hash));
    });
  });
  var matches = Object.create(null);
  legacy.forEach(function(item) {
    if (!item || item.subj !== label || typeof item.hash !== 'string') return;
    var known = catalog[item.hash];
    if (!known || item.q !== known.q || typeof item.a !== 'string') return;
    matches[known.hash] = matches[known.hash] === undefined ? item : null;
  });
  var items = [];
  Object.keys(matches).forEach(function(hash) {
    var item = matches[hash];
    if (!item) return;
    item.hash = hash;
    // v3 had no review timestamp. An old relative label cannot date a review.
    if (item.reps || item.interval === 0.01 && item.dueLabel === '10분 뒤 재복습') {
      item.dueLabel = '이전 복습 기록 · 기한 미상';
    }
    items.push(item);
  });
  return items.concat(defaults.filter(function(seed) { return !matches[seed.hash]; }));
}

function srDueLabel(item, now) {
  if (!Number.isFinite(item.dueAt)) return item.dueLabel || '복습 대기';
  if (!item.reviewedAt) return item.dueLabel || '지금 복습';
  var due = new Date(item.dueAt);
  var dateText = due.getFullYear() + '.' + (due.getMonth() + 1) + '.' + due.getDate() +
    ' ' + String(due.getHours()).padStart(2, '0') + ':' + String(due.getMinutes()).padStart(2, '0');
  var delta = item.dueAt - now;
  if (delta <= 0) {
    var days = Math.floor(-delta / 86400000);
    return '지금 복습 (' + dateText + (days ? ', ' + days + '일 경과)' : ' 기한)');
  }
  var wait = delta >= 86400000 ? Math.ceil(delta / 86400000) + '일' :
    (delta >= 3600000 ? Math.ceil(delta / 3600000) + '시간' : Math.ceil(delta / 60000) + '분');
  return dateText + ' (' + wait + ' 뒤 복습)';
}

function sortSrItems(items) {
  var now = Date.now();
  items.forEach(function(item) { item.dueLabel = srDueLabel(item, now); });
  return items.sort(function(a, b) {
    var laterA = a.dueAt > now, laterB = b.dueAt > now;
    if (laterA !== laterB) return laterA ? 1 : -1;
    var byDue = (a.dueAt || now) - (b.dueAt || now);
    var byPriority = (a.priority || 9) - (b.priority || 9);
    return laterA ? byDue || byPriority : byPriority || byDue;
  });
}

function loadPreviousLedger() {
  var defaults = buildDefaultSrItems();
  try {
    var raw = localStorage.getItem(srLedgerKey());
    if (raw !== null) {
      var parsed = JSON.parse(raw);
      var label = String((typeof CH !== 'undefined' && CH && CH.subject) || (typeof CURRENT_SUBJECT !== 'undefined' ? CURRENT_SUBJECT : '') || '') + ' ' + CH.chapterNumber + '장';
      if (Array.isArray(parsed)) return sortSrItems(parsed.filter(function(item) {
        return item && item.subj === label && typeof item.hash === 'string';
      }));
    } else {
      var legacy = JSON.parse(localStorage.getItem(LEGACY_LEDGER_STORAGE_KEY) || '[]');
      if (Array.isArray(legacy) && legacy.length) return sortSrItems(restoreLegacySrItems(legacy, defaults));
    }
  } catch (e) {}
  return defaults;
}

// The v3/v4 arrays are import sources. A grade only writes its own card.
// A reset changes the namespace so old tabs cannot restore a deleted queue.
function srStoragePrefix() {
  return 'jeongri:ledger:v5:' + srChapterScope() + ':';
}

function srRevision() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

var srStorageWarning = '';
var srLocalOnly = false;
// Reusing a question ID after a rewrite must not silently reuse its review.
var oxReviewKeys = new Map();
var mtfReviewKeys = new Map();
function loadLedger() {
  var items = loadPreviousLedger();
  oxReviewKeys.clear();
  mtfReviewKeys.clear();
  try {
    var prefix = srStoragePrefix();
    var reset = localStorage.getItem(prefix + 'reset') || '';
    if (reset) items = buildDefaultSrItems();
    var hashes = new Set(items.map(function(it) { return it.hash; }));
    var tests = CH.assessments || {};
    (tests.ox || []).forEach(function(q) { hashes.add(srCardHash('cbm-' + q.id)); });
    (tests.bogi || []).forEach(function(q) {
      if (Array.isArray(q.bogi)) q.bogi.forEach(function(stmt) {
        hashes.add(srCardHash('mtf-' + q.id + '-' + (stmt.k || stmt.label)));
      });
    });
    var byHash = new Map(items.map(function(it) { return [it.hash, it]; }));
    var label = String((typeof CH !== 'undefined' && CH && CH.subject) || (typeof CURRENT_SUBJECT !== 'undefined' ? CURRENT_SUBJECT : '') || '') + ' ' + CH.chapterNumber + '장';
    function loadOne(hash) {
      var raw = localStorage.getItem(prefix + reset + ':' + hash);
      if (!raw) return;
      try {
        var entry = JSON.parse(raw);
        if (entry && entry.hash === hash && entry.subj === label) byHash.set(hash, entry);
      } catch (_) {}
    }
    hashes.forEach(loadOne);
    (tests.ox || []).forEach(function(ox) {
      var base = srCardHash('cbm-' + ox.id);
      var saved = byHash.get(base);
      var question = '[O/X 개념 경계] ' + (ox.claim || ox.prompt || '');
      if (!saved || saved.q === question) return;
      // Leave the old card in its own edition. Only fork on a real collision.
      byHash.delete(base);
      var alternate = base + ':question:' + question;
      oxReviewKeys.set(base, alternate);
      loadOne(alternate);
      var candidate = byHash.get(alternate);
      if (candidate && candidate.q !== question) byHash.delete(alternate);
    });
    (tests.bogi || []).forEach(function(q) {
      if (!Array.isArray(q.bogi)) return;
      q.bogi.forEach(function(stmt) {
        var base = srCardHash('mtf-' + q.id + '-' + (stmt.k || stmt.label));
        var saved = byHash.get(base);
        if (!saved || mtfCardMatches(saved, q, stmt)) return;
        // Preserve the earlier record at its original key. A new premise or
        // truth value starts a separate schedule, even if the ID was reused.
        byHash.delete(base);
        var alternate = base + ':statement:' + mtfOrigin(q, stmt);
        mtfReviewKeys.set(base, alternate);
        loadOne(alternate);
        var next = byHash.get(alternate);
        if (next && !mtfCardMatches(next, q, stmt)) byHash.delete(alternate);
      });
    });
    items = Array.from(byHash.values());
    items.forEach(function(it) { it.queueVersion = reset; });
  } catch (_) {}
  return sortSrItems(items);
}

function saveLedger(card, previous) {
  try {
    var prefix = srStoragePrefix();
    var reset = localStorage.getItem(prefix + 'reset') || '';
    var key = prefix + reset + ':' + card.hash;
    var stored = JSON.parse(localStorage.getItem(key) || 'null');
    if ((previous && (previous.queueVersion || '') !== reset) ||
        (stored && (!previous || previous.version !== stored.version)) ||
        (!stored && previous && previous.version)) {
      APP.srItems = loadLedger();
      srStorageWarning = '다른 탭에서 복습 기록이 바뀌어 최신 내용을 불러왔습니다. 카드를 다시 확인해 주세요.';
      return;
    }
    card.version = srRevision();
    card.queueVersion = reset;
    localStorage.setItem(key, JSON.stringify(card));
    APP.srItems = loadLedger();
    return;
  } catch (_) {
    srLocalOnly = true;
    srStorageWarning = '저장 공간을 사용할 수 없어 이 탭에서만 복습 기록을 유지합니다.';
  }
  APP.srItems = sortSrItems([card].concat(APP.srItems.filter(function(it) { return it.hash !== card.hash; })));
}

function getV26DashboardHref() {
  var inRev = false;
  try { inRev = decodeURIComponent(location.pathname).indexOf('/종강판/') >= 0; } catch (e) {}
  return (inRev ? '../../' : '../') + '복습대시보드.html';
}

function v26PublicPage() {
  return document.documentElement.classList.contains('jr-open-public');
}

function v26ShowLocalTools() {
  if (!v26PublicPage()) return true;
  try { return localStorage.getItem('jeongri:personal-tools:v1') === '1'; }
  catch (e) { return false; }
}

function getV26ChapterLearningKey() {
  var subj = String((CH && CH.subject) || CURRENT_SUBJECT || 'study');
  var num = String((CH && CH.chapterNumber) || 1).padStart(2, '0');
  var pref = subj + ':ch' + num;
  if (CH && CH.learningRevision) pref = 'edition:' + CH.learningRevision + ':' + pref;
  return pref + ':learning:v1';
}

function getV26ViewStateKey() {
  return getV26ChapterLearningKey() + ':view:v3';
}

function readChapterMarks() {
  var raw = localStorage.getItem(getV26ChapterLearningKey());
  var data = raw === null ? {} : JSON.parse(raw);
  function map(value) { return value && typeof value === 'object' && !Array.isArray(value); }
  if (!map(data)) throw new Error('저장된 장 기록 형식 확인 필요');
  ['probMarks','tbMarks','markAt','markReset'].forEach(function(k) {
    if (data[k] !== undefined && !map(data[k])) throw new Error('저장된 채점 기록 형식 확인 필요');
    if (!data[k]) data[k] = {};
  });
  return carryChapterMarks(data, CH.learningCarry);
}

function loadV26ChapterLearning() {
  try { return readChapterMarks(); } catch (e) { return {}; }
}

// Use the existing chapter key for both v2.6 and legacy browser writers.
// Reading is synchronous inside the lock, including the check for a stale tab.
function withChapterMarks(action) {
  var key = getV26ChapterLearningKey();
  function notifyProblem(text) {
    var el = document.getElementById('learningNotice');
    if (!el) {
      el = document.createElement('button');
      el.id = 'learningNotice';
      el.type = 'button';
      el.className = 'local-reload-pill';
      el.onclick = function() { el.remove(); };
      document.body.appendChild(el);
    }
    el.textContent = text + ' — 닫기';
  }
  function commit() {
    try {
      var latest = readChapterMarks();
      var conflict = action && !action(latest);
      if (!conflict && (action || CH.learningCarry)) {
        localStorage.setItem(key, JSON.stringify(latest));
      }
      APP.probMarks = latest.probMarks;
      APP.tbMarks = latest.tbMarks;
      APP.markAt = latest.markAt;
      APP.markReset = latest.markReset;
      syncV26ProgressStores();
      if (action) {
        saveV26ViewState();
        renderMain();
      }
      if (conflict) notifyProblem('다른 탭에서 이 문항의 평가가 바뀌었습니다. 최신 기록을 확인해 주세요.');
    } catch (_) {
      notifyProblem('기록을 저장할 수 없습니다. 브라우저의 저장 공간을 확인해 주세요.');
    }
  }
  if (navigator.locks && navigator.locks.request) return navigator.locks.request(key, commit);
  commit();
}

// Before v3 a tab snapshot carried only item IDs. Keep that record intact
// for the old edition, but never mark a different task from its answers.
function matchingViewResponses(view) {
  if (!view || typeof view !== 'object' || Array.isArray(view)) return {};
  var next = Object.assign({}, view);
  var old = view.viewRevisions || {}, current = CH.viewRevisions || {};
  function retain(group, fields) {
    var prev = old[group] || {}, now = current[group] || {};
    fields.forEach(function(field) {
      if (!view[field]) return;
      var kept = {};
      Object.keys(view[field]).forEach(function(id) {
        if (typeof now[id] === 'string' && now[id] && prev[id] === now[id]) kept[id] = view[field][id];
      });
      next[field] = kept;
    });
  }
  retain('ox', ['oxAnswers']);
  retain('bogi', ['mtfAnswers', 'choicePerms', 'choiceSets', 'bogiPerms',
                  'mcqChoiceKeys', 'mcqSelected', 'mcqSubmitted', 'mcqBookmarks']);
  retain('essay', ['crRevealed', 'crChecks', 'crNegFlag', 'crDrafts']);
  retain('firstMove', ['wbSelections']);
  retain('worked', ['workedBlanks']);
  if (!Object.keys(next.oxAnswers || {}).length) {
    next.oxOrder = null;
    next.oxIncomplete = false;
  }
  if (view.chapterKey !== getV26ChapterLearningKey()) {
    ['pracBlanks','deckRevealed','deckHintOpen','warmupOpen','warmupSlotOpen',
     'prescribedPracticeTwins','openDetailsKeys','deckOrder','deckIdx','deckPrescribed'].forEach(function(k) {
      delete next[k];
    });
  }
  return next;
}

function loadV26ViewState() {
  try {
    var raw = localStorage.getItem(getV26ViewStateKey());
    if (!raw) raw = localStorage.getItem(getV26ChapterLearningKey() + ':view:v2');
    if (raw) {
      var obj = JSON.parse(raw);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj;
    }
  } catch (e) {}
  return {};
}

var _INIT_LEARN = loadV26ChapterLearning();
var _INIT_VIEW = loadV26ViewState();
var _IS_KEEP_OPEN_RELOAD = false;
try {
  if (sessionStorage.getItem(KEEP_OPEN_KEY) === '1') {
    _IS_KEEP_OPEN_RELOAD = true;
    sessionStorage.removeItem(KEEP_OPEN_KEY);
    var savedTab = sessionStorage.getItem(KEEP_OPEN_KEY + ':tab');
    sessionStorage.removeItem(KEEP_OPEN_KEY + ':tab');
    if (savedTab) {
      var tabView = JSON.parse(savedTab);
      // A newer locally saved view takes precedence over an unversioned
      // snapshot from a previously open tab.
      if (tabView && (tabView.viewRevisions || !_INIT_VIEW.viewRevisions)) _INIT_VIEW = tabView;
    }
  }
} catch (e) {}

function loadSavedReaderScale() {
  try {
    var raw = localStorage.getItem(READER_SCALE_KEY);
    var v = parseFloat(raw);
    if (isFinite(v) && v >= 0.85 && v <= 1.20) return Math.round(v * 20) / 20;
  } catch (e) {}
  return 1;
}

function resolveCanonicalSecId(rawSid) {
  if (!rawSid) return null;
  var secs = ((CH && CH.theory && CH.theory.sections) || []).filter(function(s) { return s && !s.chapterSummary; });
  for (var i = 0; i < secs.length; i++) {
    if (secs[i].id === rawSid) return secs[i].id;
    var las = secs[i].legacyAnchors || [];
    if (las.indexOf(rawSid) >= 0) return secs[i].id;
  }
  return rawSid;
}

function syncV26ProgressStores() {
  try {
    var progKey = (typeof window !== 'undefined' && window.JEONGRI_PROGRESS_PREFIX)
      ? (window.JEONGRI_PROGRESS_PREFIX + 'v2')
      : 'jeongri:progress:v2';
    var parts = location.pathname.split('/').filter(Boolean);
    var folder = parts.length >= 2 ? decodeURIComponent(parts[parts.length - 2]) : String(CURRENT_SUBJECT || (CH && CH.subject) || '');
    if (folder) {
      var allProg = {};
      try { allProg = JSON.parse(localStorage.getItem(progKey) || '{}') || {}; } catch (e) { allProg = {}; }
      var s = (allProg[folder] && typeof allProg[folder] === 'object' && !Array.isArray(allProg[folder])) ? allProg[folder] : {};
      var num = String((CH && CH.chapterNumber) || 1).padStart(2, '0');
      s.last = 'ch' + num + '.html';
      if (!s.done || typeof s.done !== 'object' || Array.isArray(s.done)) s.done = {};
      var doneCnt = 0;
      ((CH && CH.problems) || []).forEach(function(q) { if (q && q.id && APP.probMarks[q.id]) doneCnt++; });
      var psItems = (CH && CH.presolvedTextbook && CH.presolvedTextbook.items) || [];
      psItems.forEach(function(it) { if (it && it.id && APP.tbMarks[it.id]) doneCnt++; });
      s.done[num + ((CH && CH.learningRevision) ? ':' + CH.learningRevision : '')] = doneCnt;
      allProg[folder] = s;
      localStorage.setItem(progKey, JSON.stringify(allProg));
    }

    // The dashboard listens to chapter records and owns its own checks and notes.
  } catch (e) {}
}

// Original statement keys retain their meaning when the two display orders change.
function bogiOrder(order, items) {
  var valid = Array.isArray(order) && order.length === items.length &&
    items.every(function(_, i) { return order.indexOf(i) >= 0; });
  return valid ? order : items.map(function(_, i) { return i; });
}

function bogiReferences(q, bPerm, cPerm) {
  var letters = {};
  bPerm.forEach(function(origIdx, idx) {
    var stmt = q.bogi[origIdx];
    letters[stmt.k || stmt.label] = BOGI_DISP_LETTERS[idx];
  });
  // One pass avoids cascading replacements in cycles. Only change choice
  // numbers with an explicit answer/choice marker, never e.g. "3번 점".
  return function(text) {
    return String(text || '').replace(/[ㄱㄴㄷㄹㅁ]/g, function(ch) {
      return letters[ch] || ch;
    }).replace(/((?:정답|선지|선택지)(?:은|는|이|가)?\s*[:：]?\s*)([1-5](?=\s*번)|[①②③④⑤])/g,
      function(all, prefix, label) {
        var circled = '①②③④⑤', idx = circled.indexOf(label);
        var disp = cPerm.indexOf(idx >= 0 ? idx : Number(label) - 1);
        return disp < 0 ? all : prefix + (idx >= 0 ? circled[disp] : String(disp + 1));
      });
  };
}

function trainingChoiceSet(q, prior) {
  var source = q.choices || [], correct = q.answerIndex;
  var keys = (q.bogi || []).map(function(b) { return b.k || b.label; });
  if (source.length !== 5 || keys.length < 4 || keys.length > 5 || !source[correct] ||
      !keys.every(function(k) { return BOGI_DISP_LETTERS.indexOf(k) >= 0; })) return source;
  function canonical(text) {
    return keys.filter(function(k) { return String(text).indexOf(k) !== -1; }).join(', ');
  }
  if (Array.isArray(prior) && prior.length === 5 && prior[correct] === source[correct] &&
      prior.every(function(v,i) { return typeof v === 'string' && canonical(v) &&
        prior.map(canonical).indexOf(canonical(v)) === i; })) return prior;
  var pool = {};
  for (var mask = 1; mask < (1 << keys.length); mask++) {
    var subset = keys.filter(function(k,i) { return mask & (1 << i); });
    if (subset.join(', ') === canonical(source[correct])) continue;
    (pool[subset.length] || (pool[subset.length] = [])).push(subset.join(', '));
  }
  // Draw near the observed number of true statements. Include uncommon
  // singleton and all-true sets as distractors too, regardless of the key.
  var sizes = keys.length === 4 ? [2, 2, 2, 3, 3] : [3, 3, 3, 3, 3];
  if (keys.length === 4) {
    if (Math.random() < 0.2) sizes[0] = 1;
    if (Math.random() < 0.05) sizes[1] = 4;
  } else if (Math.random() < 0.25) sizes[0] = 4;
  var size = canonical(source[correct]).split(', ').length;
  var remove = sizes.indexOf(size);
  sizes.splice(remove < 0 ? Math.floor(Math.random() * sizes.length) : remove, 1);
  sizes = shuffleArr(sizes);
  return source.map(function(label,i) {
    if (i === correct) return label;
    var group = pool[sizes.pop()];
    return group.splice(Math.floor(Math.random() * group.length), 1)[0];
  });
}

function savedBogiChoices() {
  var picks = {};
  ((CH.assessments && CH.assessments.bogi) || []).forEach(function(q) {
    var order = APP.choicePerms[q.id], pick = APP.mcqSelected[q.id];
    var choices = APP.choiceSets[q.id] || q.choices;
    if (order && Number.isInteger(pick) && choices && choices[order[pick]] !== undefined) {
      picks[q.id] = choices[order[pick]];
    }
  });
  return picks;
}

function restoreBogiView(view, keepOpen) {
  var state = { choices: {}, bogi: {}, selected: {}, submitted: {}, sets: {} };
  if (!keepOpen) return state;
  ((CH.assessments && CH.assessments.bogi) || []).forEach(function(q) {
    var id = q.id;
    var choices = trainingChoiceSet(q, view.choiceSets && view.choiceSets[id]);
    state.sets[id] = choices;
    var order = bogiOrder(view.choicePerms && view.choicePerms[id], choices);
    state.choices[id] = order;
    state.bogi[id] = bogiOrder(view.bogiPerms && view.bogiPerms[id], q.bogi || []);
    // A legacy display index alone cannot identify an answer after shuffling.
    var pick = view.mcqChoiceKeys && view.mcqChoiceKeys[id];
    var idx = typeof pick === 'string' ? choices.indexOf(pick) : -1;
    if (idx >= 0) {
      state.selected[id] = order.indexOf(idx);
      state.submitted[id] = !!(view.mcqSubmitted && view.mcqSubmitted[id]);
    }
  });
  return state;
}

function saveV26ViewState(reason) {
  try {
    var payload = {
      chapterKey: getV26ChapterLearningKey(),
      viewRevisions: CH.viewRevisions,
      mode: APP.mode,
      activeSecId: APP.activeSecId,
      tabScroll: APP.tabScroll,
      passMode: APP.passMode,
      redoFilter: APP.redoFilter,
      deckView: APP.deckView,
      deckIdx: APP.deckIdx,
      deckOrder: APP.deckOrder,
      deckPrescribed: APP.deckPrescribed,
      psFilterSec: APP.psFilterSec,
      psLimit: APP.psLimit,
      restoreMask: APP.restoreMask,
      restoreMaskMode: APP.restoreMaskMode,
      loCheckMarks: APP.loCheckMarks,
      srCheckMarks: APP.srCheckMarks,
      warmupOpen: APP.warmupOpen,
      warmupSlotOpen: APP.warmupSlotOpen || {},
      workedBlanks: APP.workedBlanks,
      pracBlanks: APP.pracBlanks,
      wbSelections: APP.wbSelections,
      oxStarted: APP.oxStarted || Object.keys(APP.oxAnswers).length > 0,
      oxAnswers: APP.oxAnswers,
      oxOrder: APP.oxOrder,
      oxIncomplete: Object.keys(APP.oxAnswers).length > 0 &&
        ((CH.assessments && CH.assessments.ox) || []).some(function(o) { return !APP.oxAnswers[o.id]; }),
      mtfAnswers: APP.mtfAnswers,
      mcqMode: APP.mcqMode,
      choicePerms: APP.choicePerms,
      choiceSets: APP.choiceSets,
      bogiPerms: APP.bogiPerms,
      mcqChoiceKeys: savedBogiChoices(),
      mcqSelected: APP.mcqSelected,
      mcqSubmitted: APP.mcqSubmitted,
      mcqBookmarks: APP.mcqBookmarks,
      crRevealed: APP.crRevealed,
      crChecks: APP.crChecks,
      crNegFlag: APP.crNegFlag,
      deckRevealed: APP.deckRevealed,
      deckHintOpen: APP.deckHintOpen,
      openDetailsKeys: APP.openDetailsKeys,
      showReserveTwins: !!APP.showReserveTwins,
      prescribedPracticeTwins: APP.prescribedPracticeTwins || {}
    };
    // 다른 탭에서 막 복원한 답을 아직 시작하지 않은 탭의 스크롤 저장으로 지우지 않는다.
    if (!payload.oxStarted) {
      var prior = loadV26ViewState();
      if (prior.chapterKey === payload.chapterKey && prior.oxStarted) {
        var recent = matchingViewResponses(prior);
        payload.oxStarted = true;
        payload.oxAnswers = recent.oxAnswers || {};
        payload.oxOrder = recent.oxOrder;
        payload.oxIncomplete = !!recent.oxIncomplete;
      }
    }
    localStorage.setItem(getV26ViewStateKey(), JSON.stringify(payload));
    if (reason === 'reload') {
      // A draft belongs to this tab and this particular local build reload.
      payload.crDrafts = APP.crDrafts;
      sessionStorage.setItem(KEEP_OPEN_KEY + ':tab', JSON.stringify(payload));
    }
  } catch (e) {}
}

_INIT_VIEW = matchingViewResponses(_INIT_VIEW);
var _INIT_BOGI = restoreBogiView(_INIT_VIEW, _IS_KEEP_OPEN_RELOAD);
var APP = {
  mode: (_INIT_VIEW.mode === 'training' || _INIT_VIEW.mode === 'restore') ? _INIT_VIEW.mode : 'lecture',
  openDrawerKind: null,
  readerScale: loadSavedReaderScale(),
  srItems: loadLedger(),
  srCheckMarks: _INIT_VIEW.srCheckMarks || {},
  loCheckMarks: _INIT_VIEW.loCheckMarks || {},
  probMarks: _INIT_LEARN.probMarks || {},
  tbMarks: _INIT_LEARN.tbMarks || {},
  markAt: _INIT_LEARN.markAt || {},
  markReset: _INIT_LEARN.markReset || {},
  selectedItemId: '',
  tabScroll: (_INIT_VIEW.tabScroll && typeof _INIT_VIEW.tabScroll === 'object') ? _INIT_VIEW.tabScroll : {},
  passMode: _INIT_VIEW.passMode === 'expand' ? 'expand' : 'core',
  trainingScaffoldMode: loadTrainingScaffoldMode(),
  redoFilter: (_INIT_VIEW.redoFilter === 'weak' || _INIT_VIEW.redoFilter === 'x') ? _INIT_VIEW.redoFilter : 'all',
  showReserveTwins: !!_INIT_VIEW.showReserveTwins,
  prescribedPracticeTwins: (_INIT_VIEW.prescribedPracticeTwins && typeof _INIT_VIEW.prescribedPracticeTwins === 'object' && !Array.isArray(_INIT_VIEW.prescribedPracticeTwins)) ? _INIT_VIEW.prescribedPracticeTwins : {},
  deckView: _INIT_VIEW.deckView === 'list' ? 'list' : 'deck',
  deckIdx: Math.max(0, Number(_INIT_VIEW.deckIdx) || 0),
  deckOrder: Array.isArray(_INIT_VIEW.deckOrder) ? _INIT_VIEW.deckOrder : [],
  deckPrescribed: Array.isArray(_INIT_VIEW.deckPrescribed) ? _INIT_VIEW.deckPrescribed : [],
  deckRevealed: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.deckRevealed || {}) : {},
  deckHintOpen: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.deckHintOpen || {}) : {},
  restoreMaskMode: (_INIT_VIEW.restoreMaskMode === 'cue' || _INIT_VIEW.restoreMaskMode === 'blank' || _INIT_VIEW.restoreMaskMode === 'all')
    ? _INIT_VIEW.restoreMaskMode
    : 'cue',
  restoreMask: (_INIT_VIEW.restoreMaskMode === 'all') ? false : true,
  restorePeeked: {},
  warmupOpen: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.warmupOpen || {}) : {},
  warmupSlotOpen: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.warmupSlotOpen || {}) : {},
  psFilterSec: _INIT_VIEW.psFilterSec || 'ALL',
  psQuery: '',
  psLimit: _IS_KEEP_OPEN_RELOAD ? Math.max(12, Number(_INIT_VIEW.psLimit) || 12) : 12,
  openDetailsKeys: _IS_KEEP_OPEN_RELOAD && Array.isArray(_INIT_VIEW.openDetailsKeys) ? _INIT_VIEW.openDetailsKeys : [],
  secStage: {},
  activeBeatBySec: {},
  wbSelections: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.wbSelections || {}) : {},
  workedBlanks: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.workedBlanks || {}) : {},
  pracBlanks: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.pracBlanks || {}) : {},
  probKoOpen: {},
  probTimers: {},
  probErrorTag: {},
  choicePerms: _INIT_BOGI.choices,
  choiceSets: _INIT_BOGI.sets,
  bogiPerms: _INIT_BOGI.bogi,
  mcqMode: (_INIT_VIEW.mcqMode === 'five') ? 'five' : 'mtf',
  mcqSelected: _INIT_BOGI.selected,
  mcqDirectSel: {},
  mcqSubmitted: _INIT_BOGI.submitted,
  mcqBookmarks: _INIT_VIEW.mcqBookmarks || {},
  oxOrder: (_IS_KEEP_OPEN_RELOAD || _INIT_VIEW.oxIncomplete) ? _INIT_VIEW.oxOrder : null,
  oxAnswers: (_IS_KEEP_OPEN_RELOAD || _INIT_VIEW.oxIncomplete) ? (_INIT_VIEW.oxAnswers || {}) : {},
  oxStarted: _INIT_VIEW.oxStarted === true || !!(_INIT_VIEW.chapterKey && _INIT_VIEW.oxStarted !== false) || Object.keys(_INIT_VIEW.oxAnswers || {}).length > 0,
  oxPending: {},
  mtfAnswers: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.mtfAnswers || {}) : {},
  mtfPending: {},
  mtfFullExplOpen: {},
  crRevealed: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.crRevealed || {}) : {},
  crChecks: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.crChecks || {}) : {},
  crNegFlag: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.crNegFlag || {}) : {},
  crDrafts: _IS_KEEP_OPEN_RELOAD ? (_INIT_VIEW.crDrafts || {}) : {},
  activeSecId: _INIT_VIEW.activeSecId || null,
  returnState: null,
  searchComposing: false,
  searchTimer: null,
  searchHoldTimer: null,
  lastSearchSig: '',
  scrollRaf: 0,
  saveScrollTimer: null,
  resizeObs: null,
  quietReloadPending: false,
  quietLastMod: '',
  quietLastCheckMs: 0,
  auditExpandAll: false,
  auditPrevMode: null,
  activeExamSet: 0,
  examAnswers: {},
  figSlotPick: {}
};

// Hangul IME Flicker-Free Matcher
var HANGUL_CHO = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
var HANGUL_JONG = ['','ㄱ','ㄲ','ㄳ','ㄴ','ㄵ','ㄶ','ㄷ','ㄹ','ㄺ','ㄻ','ㄼ','ㄽ','ㄾ','ㄿ','ㅀ','ㅁ','ㅂ','ㅄ','ㅅ','ㅆ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
var HANGUL_COMPOUND_JONG = {
  'ㄳ':['ㄱ','ㅅ'], 'ㄵ':['ㄴ','ㅈ'], 'ㄶ':['ㄴ','ㅎ'],
  'ㄺ':['ㄹ','ㄱ'], 'ㄻ':['ㄹ','ㅁ'], 'ㄼ':['ㄹ','ㅂ'], 'ㄽ':['ㄹ','ㅅ'],
  'ㄾ':['ㄹ','ㅌ'], 'ㄿ':['ㄹ','ㅍ'], 'ㅀ':['ㄹ','ㅎ'], 'ㅄ':['ㅂ','ㅅ']
};

function getSyllableCho(ch) {
  if (!ch) return '';
  var code = ch.charCodeAt(0);
  if (code >= 0xAC00 && code <= 0xD7A3) {
    return HANGUL_CHO[Math.floor((code - 0xAC00) / 588)] || '';
  }
  return ch;
}

function hasPrefixThenCho(hay, prefix, targetCho) {
  if (!targetCho) return hay.indexOf(prefix) !== -1;
  if (!prefix) {
    for (var i = 0; i < hay.length; i++) {
      if (getSyllableCho(hay.charAt(i)) === targetCho) return true;
    }
    return false;
  }
  var pos = 0;
  while (true) {
    var idx = hay.indexOf(prefix, pos);
    if (idx === -1) return false;
    var nextCh = hay.charAt(idx + prefix.length);
    if (nextCh && getSyllableCho(nextCh) === targetCho) return true;
    pos = idx + 1;
  }
}

function matchKoreanImeToken(hay, tok) {
  if (!tok) return true;
  if (hay.indexOf(tok) !== -1) return true;
  var lastCh = tok.charAt(tok.length - 1);
  var prefix = tok.slice(0, -1);
  if (HANGUL_CHO.indexOf(lastCh) !== -1) {
    if (hasPrefixThenCho(hay, prefix, lastCh)) return true;
  }
  var code = lastCh.charCodeAt(0);
  if (code >= 0xAC00 && code <= 0xD7A3) {
    var offset = code - 0xAC00;
    var choIdx = Math.floor(offset / 588);
    var jungIdx = Math.floor((offset % 588) / 28);
    var jongIdx = offset % 28;
    if (jongIdx === 0) {
      var pos = 0;
      while (true) {
        var idx = prefix ? hay.indexOf(prefix, pos) : pos;
        if (idx === -1 || idx >= hay.length) break;
        var nc = hay.charCodeAt(idx + prefix.length);
        if (nc >= code && nc <= code + 27) return true;
        pos = idx + 1;
      }
    }
    if (jongIdx > 0) {
      var jongChar = HANGUL_JONG[jongIdx];
      if (HANGUL_CHO.indexOf(jongChar) !== -1) {
        var baseSyl = String.fromCharCode(0xAC00 + (choIdx * 21 + jungIdx) * 28);
        if (hasPrefixThenCho(hay, prefix + baseSyl, jongChar)) return true;
      }
      var splitPair = HANGUL_COMPOUND_JONG[jongChar];
      if (splitPair) {
        var keepJongIdx = HANGUL_JONG.indexOf(splitPair[0]);
        if (keepJongIdx > 0) {
          var baseWithKeep = String.fromCharCode(0xAC00 + (choIdx * 21 + jungIdx) * 28 + keepJongIdx);
          if (hasPrefixThenCho(hay, prefix + baseWithKeep, splitPair[1])) return true;
        }
      }
    }
  }
  return false;
}

function v26NormCmp(str) {
  return String(str || '')
    .replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\([^()]{1,20}\)/g, '')
    .replace(/[⚡📘🎯🎛️📌🔍📑📚🌙☀️⭕🔺❌✓☆★🏆✍️⚖️🛡️📝💡👁🧠⏱📖·—–\-:|()\[\]{}「」『』<>.,?!'"\s]+/g, '')
    .toLowerCase();
}

function v26TextsOverlap(a, b) {
  var na = v26NormCmp(a), nb = v26NormCmp(b);
  if (!na || !nb || na.length < 5 || nb.length < 5) return false;
  if (na === nb) return true;
  var shorter = na.length <= nb.length ? na : nb;
  var longer = na.length <= nb.length ? nb : na;
  if (shorter.length >= 7 && longer.indexOf(shorter) >= 0 && (shorter.length / longer.length >= 0.72 || shorter.length >= 10)) return true;
  // Character bigram Dice similarity >= 0.78 catches minor inline symbol differences
  if (shorter.length >= 8) {
    var bgA = {}, totA = 0, hit = 0;
    for (var i = 0; i < shorter.length - 1; i++) {
      var k = shorter.slice(i, i + 2);
      bgA[k] = (bgA[k] || 0) + 1;
      totA++;
    }
    for (var j = 0; j < longer.length - 1; j++) {
      var k2 = longer.slice(j, j + 2);
      if (bgA[k2] > 0) { bgA[k2]--; hit++; }
    }
    if (totA > 0 && (hit / totA) >= 0.80) return true;
  }
  return false;
}

function v26SvgHasTopTitle(svgStr, titleStr) {
  if (!svgStr || !titleStr) return false;
  var mVb = /viewBox=["']([^"']+)["']/i.exec(svgStr);
  var vbH = 360;
  if (mVb) {
    var pts = mVb[1].trim().split(/[\s,]+/);
    if (pts.length >= 4 && isFinite(parseFloat(pts[3]))) vbH = parseFloat(pts[3]);
  }
  var topLim = (mVb && parseFloat(pts[1]) || 0) + vbH * 0.22;
  var re = /<text([^>]*)>([\s\S]*?)<\/text>/gi, m;
  while ((m = re.exec(svgStr)) !== null) {
    var attrs = m[1] || '';
    var ym = /\by=["']([0-9.+-]+)["']/i.exec(attrs);
    var yVal = ym ? parseFloat(ym[1]) : 999;
    if (yVal <= topLim) {
      var txt = m[2].replace(/<[^>]+>/g, '').trim();
      if (v26TextsOverlap(txt, titleStr)) return true;
    }
  }
  return false;
}

function v26SplitSentencesSafe(raw) {
  var s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return [];
  var out = [], cur = '', inMath = false, inBold = false, parenDepth = 0;
  for (var i = 0; i < s.length; i++) {
    var two = s.slice(i, i + 2);
    if (two === '\\(' || two === '\\[') { inMath = true; cur += two; i++; continue; }
    if (two === '\\)' || two === '\\]') { inMath = false; cur += two; i++; continue; }
    if (!inMath && two === '**') { inBold = !inBold; cur += two; i++; continue; }
    var ch = s.charAt(i);
    if (!inMath) {
      if (ch === '(' || ch === '[') parenDepth++;
      else if ((ch === ')' || ch === ']') && parenDepth > 0) parenDepth--;
    }
    cur += ch;
    var nextCh = i + 1 < s.length ? s.charAt(i + 1) : '';
    var prevCh = i > 0 ? s.charAt(i - 1) : '';
    var isDecimal = ch === '.' && /\d/.test(prevCh) && /\d/.test(nextCh);
    var isAbbrev = ch === '.' && /(?:et al|e\.g|i\.e|Fig|Eq|Sec|vs|No|Dr|Prof)\.$/i.test(cur);
    if (!inMath && !inBold && parenDepth === 0 && !isDecimal && !isAbbrev && (ch === '.' || ch === '!' || ch === '?') && (!nextCh || nextCh === ' ')) {
      var trimmed = cur.trim();
      if (trimmed.length >= 4) out.push(trimmed);
      cur = '';
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function v26StripDuplicateLead(proseStr, anchorStr) {
  if (!proseStr || !anchorStr) return proseStr || '';
  var s = String(proseStr).trim();
  // Strip any paragraph whose entire body or leading sentence repeats anchorStr (>= 75% overlap)
  var blocks = s.split(/\n{2,}/);
  var kept = [];
  for (var bi = 0; bi < blocks.length; bi++) {
    var blk = blocks[bi].trim();
    if (!blk) continue;
    if (v26TextsOverlap(blk, anchorStr)) continue;
    var lines = blk.split('\n');
    if (lines.length >= 2 && v26TextsOverlap(lines[0], anchorStr)) {
      blk = lines.slice(1).join('\n').trim();
      if (!blk) continue;
    } else {
      var sents = v26SplitSentencesSafe(blk);
      if (sents.length >= 2 && v26TextsOverlap(sents[0], anchorStr)) {
        blk = sents.slice(1).join(' ').trim();
        if (!blk) continue;
      }
    }
    kept.push(blk);
  }
  return kept.length ? kept.join('\n\n') : s;
}

function flattenChunkList(chunks) {
  var out = [];
  if (!chunks) return out;
  if (Array.isArray(chunks)) {
    chunks.forEach(function(c) { out = out.concat(flattenChunkList(c)); });
  } else {
    var s = String(chunks).trim();
    if (s) out.push(s);
  }
  return out;
}

function renderEqChunks(chunks) {
  var flat = flattenChunkList(chunks);
  if (!flat.length) return '';
  return '<div class="eq-wrap">' + flat.map(function(t) {
    if (t.indexOf('\\(') !== -1 || t.indexOf('\\[') !== -1) {
      return '<span>' + v26RenderWholeMath(t) + '</span>';
    }
    return '<span data-tex="' + esc(t) + '"></span>';
  }).join('') + '</div>';
}

function v26PrepTexForRender(rawTex) {
  var t = typeof v26WrapBareHangulInTex === 'function' ? v26WrapBareHangulInTex(rawTex) : String(rawTex || '');
  return typeof v26NormalizeTex === 'function' ? v26NormalizeTex(t) : t;
}

function renderMath(root) {
  if (!window.katex || !root) return;
  var macros = window.__V2_MACROS || {};
  Array.prototype.forEach.call(root.querySelectorAll('[data-tex]'), function(el) {
    try {
      var rawTex = el.getAttribute('data-tex') || '';
      var cleanTex = v26PrepTexForRender(rawTex);
      window.katex.render(cleanTex, el, {
        throwOnError: false,
        displayMode: el.hasAttribute('data-display'),
        strict: 'ignore',
        trust: true,
        macros: macros
      });
    } catch (e) {}
  });

  var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: function(node) {
      if (!node.nodeValue || (node.nodeValue.indexOf('\\(') === -1 && node.nodeValue.indexOf('\\[') === -1)) {
        return NodeFilter.FILTER_REJECT;
      }
      var p = node.parentElement;
      if (!p || p.closest('script,style,pre,code,textarea,svg,.katex')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  var textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);
  textNodes.forEach(function(tNode) {
    var raw = tNode.nodeValue;
    var frag = document.createDocumentFragment();
    var lastIdx = 0;
    var re = /\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g;
    var m;
    while ((m = re.exec(raw)) !== null) {
      if (m.index > lastIdx) frag.appendChild(document.createTextNode(raw.slice(lastIdx, m.index)));
      var span = document.createElement('span');
      var isDisp = m[2] != null;
      var tex = isDisp ? m[2] : m[1];
      var cleanTex = v26PrepTexForRender(tex);
      try {
        window.katex.render(cleanTex, span, { throwOnError: false, displayMode: isDisp, strict: 'ignore', trust: true, macros: macros });
      } catch (e) {
        span.textContent = tex;
      }
      frag.appendChild(span);
      lastIdx = re.lastIndex;
    }
    if (lastIdx < raw.length) frag.appendChild(document.createTextNode(raw.slice(lastIdx)));
    if (tNode.parentNode) tNode.parentNode.replaceChild(frag, tNode);
  });

  Array.prototype.forEach.call(root.querySelectorAll('.wg-fixed'), function(el) {
    if (el.getAttribute('data-v26-sub') === '1') return;
    el.setAttribute('data-v26-sub', '1');
    el.innerHTML = el.innerHTML
      .replace(/([A-Za-z\u03b1-\u03c9\u0391-\u03a9])_(?:\{([^}]+)\}|([0-9]+|[A-Za-z\u03b1-\u03c9\u0391-\u03a9]{1,3}))(?![A-Za-z0-9_])/g, function(_, b, br, ba) {
        return b + '<sub>' + (br || ba) + '</sub>';
      })
      .replace(/([A-Za-z0-9)])\^(?:\{([^}]+)\}|([+-]?[0-9]+|[A-Za-z]))(?![A-Za-z0-9_])/g, function(_, b, br, ba) {
        return b + '<sup>' + (br || ba) + '</sup>';
      });
  });

  // Tag all thin horizontal-stroke KaTeX glyphs (−, ±, ∓, →, ←) with .k-thin-op (covers katex.render & renderToString alike)
  Array.prototype.forEach.call(root.querySelectorAll('.katex-html span'), function(sp) {
    if (sp.childElementCount === 0 && /[\u2212\u00b1\u2213\u2192\u2190]/.test(sp.textContent || '')) {
      sp.classList.add('k-thin-op');
    }
  });

  fitEqChain(root);
  balanceTableCols(root);
  markSvgMath(root);
}

function classifyTableCols(colLensList) {
  return colLensList.map(function(lens) {
    if (!lens || !lens.length) return { mode: 'normal' };
    var sorted = lens.slice().sort(function(a, b) { return a - b; });
    var n = sorted.length;
    var med = (n % 2 === 1) ? sorted[(n - 1) >> 1] : (sorted[(n >> 1) - 1] + sorted[n >> 1]) / 2;
    var mx = sorted[n - 1];
    if (n >= 3 && med >= 4 && (mx / med) >= 1.8 && (mx - med) >= 15) {
      return { mode: 'outlier', maxCh: Math.max(18, Math.min(34, Math.ceil(med * 1.65))) };
    }
    if (mx > 0 && mx <= 12) return { mode: 'short' };
    return { mode: 'normal' };
  });
}

function balanceTableCols(root) {
  if (typeof document === 'undefined' || !root || !root.querySelectorAll) return;
  var wide = (typeof window !== 'undefined') ? window.innerWidth >= 640 : true;
  Array.prototype.forEach.call(root.querySelectorAll('table.data-table, table.tv-table'), function(tbl) {
    var tbodyRows = tbl.tBodies && tbl.tBodies[0] ? Array.prototype.slice.call(tbl.tBodies[0].rows) : [];
    var allRows = Array.prototype.slice.call(tbl.rows || []);
    var isStacked = !wide || tbodyRows.length < 2 || (tbl.classList.contains('vault-table') && (!!tbl.closest('.drawer-panel, .restore-sheet') || (typeof getComputedStyle === 'function' && getComputedStyle(tbl).display === 'block')));
    if (isStacked) {
      allRows.forEach(function(tr) {
        Array.prototype.forEach.call(tr.cells, function(td) {
          if (td.dataset.tbal) { td.style.maxWidth = ''; td.style.whiteSpace = ''; td.style.width = ''; delete td.dataset.tbal; }
        });
      });
      return;
    }
    var ncols = tbodyRows[0].cells.length;
    if (!ncols) return;
    var hdrRow = tbl.tHead && tbl.tHead.rows && tbl.tHead.rows[0] ? tbl.tHead.rows[0] : null;
    var colLens = [];
    for (var c = 0; c < ncols; c++) {
      var arr = [];
      if (hdrRow && hdrRow.cells[c] && hdrRow.cells[c].colSpan <= 1) {
        arr.push((hdrRow.cells[c].textContent || '').replace(/\s+/g, ' ').trim().length);
      }
      for (var r = 0; r < tbodyRows.length; r++) {
        var cell = tbodyRows[r].cells[c];
        if (!cell || cell.colSpan > 1) continue;
        arr.push((cell.textContent || '').replace(/\s+/g, ' ').trim().length);
      }
      colLens.push(arr);
    }
    var plan = classifyTableCols(colLens);
    var shortCount = 0;
    var normalCount = 0;
    var outlierCount = 0;
    plan.forEach(function(p) {
      if (p.mode === 'short') shortCount++;
      else if (p.mode === 'outlier') outlierCount++;
      else normalCount++;
    });
    var peerPct = (normalCount >= 2 && outlierCount === 0)
      ? (Math.floor((100 - shortCount) / normalCount) + '%')
      : '';
    var shortCells = [];
    allRows.forEach(function(tr) {
      for (var c = 0; c < Math.min(ncols, tr.cells.length); c++) {
        var td = tr.cells[c];
        if (td.colSpan > 1) continue;
        var p = plan[c];
        if (p.mode === 'outlier') {
          td.style.maxWidth = p.maxCh + 'ch';
          td.style.whiteSpace = 'normal';
          td.style.width = '';
          td.dataset.tbal = 'out';
        } else if (p.mode === 'short') {
          td.style.whiteSpace = 'nowrap';
          td.style.width = '1%';
          td.style.maxWidth = '';
          td.dataset.tbal = 'short';
          shortCells.push(td);
        } else if (peerPct) {
          td.style.width = peerPct;
          td.style.maxWidth = '';
          td.style.whiteSpace = '';
          td.dataset.tbal = 'peer';
        } else if (td.dataset.tbal) {
          td.style.maxWidth = '';
          td.style.whiteSpace = '';
          td.style.width = '';
          delete td.dataset.tbal;
        }
      }
    });
    var lim = (tbl.parentElement && tbl.parentElement.clientWidth) ? tbl.parentElement.clientWidth : window.innerWidth;
    var anyCellOverflow = shortCells.some(function(td) { return td.scrollWidth > td.clientWidth + 1; });
    if (shortCells.length && (tbl.scrollWidth > lim + 2 || anyCellOverflow)) {
      shortCells.forEach(function(td) { td.style.whiteSpace = ''; td.style.width = ''; delete td.dataset.tbal; });
    }
    allRows.forEach(function(tr) {
      Array.prototype.forEach.call(tr.cells, function(td) {
        if (td.scrollWidth > td.clientWidth + 1) {
          td.style.whiteSpace = '';
          td.style.maxWidth = '';
          td.style.width = '';
          delete td.dataset.tbal;
        }
      });
    });
  });
}

// §4-1: Ported SVG math, radius partition, and KaTeX radical post-processor (extended for Korean + √)
function alignRadiusPartition(svg) {
  if (!svg || svg.hasAttribute('data-contact-layout')) return;
  var elements = Array.prototype.slice.call(svg.children || []);
  var lines = elements.filter(function(n) { return n.localName === 'line'; });
  var labels = elements.filter(function(n) { return n.localName === 'text' && /^(R|2R)$/.test((n.textContent || '').trim()); });
  if (labels.length !== 6 || labels.map(function(t) { return t.textContent; }).join(' ') !== 'R 2R R R 2R R') return;
  function value(el, key) { return Number(el.getAttribute(key)); }
  function xy(el, i) { return [value(el, 'x' + i), value(el, 'y' + i)]; }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function move(el, k, p) { el.setAttribute('x' + k, p[0].toFixed(2)); el.setAttribute('y' + k, p[1].toFixed(2)); }
  var jobs = [];
  lines.forEach(function(l) {
    var a = xy(l, 1), b = xy(l, 2), len = dist(a, b), dx = b[0] - a[0], dy = b[1] - a[1];
    if (dx <= 0 || dy >= 0 || !len) return;
    var at = function(t, n) { return [a[0] + dx * t + dy * n / len, a[1] + dy * t - dx * n / len]; };
    var center = at(0.5, 0);
    var ball = elements.filter(function(e) {
      return e.localName === 'circle' && dist([value(e, 'cx'), value(e, 'cy')], center) < 0.4 && Math.abs(4 * value(e, 'r') - len) < 0.4;
    })[0];
    if (!ball) return;
    var bar = lines.filter(function(e) {
      return value(e, 'y1') === value(e, 'y2') && value(e, 'y1') > a[1] &&
        Math.abs(value(e, 'x2') - value(e, 'x1') - len) < 0.4 &&
        Math.abs((value(e, 'x2') + value(e, 'x1')) / 2 - center[0]) < 0.4;
    })[0];
    if (!bar) return;
    var x = value(bar, 'x1'), y = value(bar, 'y1');
    var ticks = [0, 0.25, 0.75, 1].map(function(t) {
      return lines.filter(function(e) {
        return Math.abs(value(e, 'x1') - x - len * t) < 0.4 &&
          value(e, 'x1') === value(e, 'x2') && value(e, 'y1') < y && value(e, 'y2') > y;
      })[0];
    });
    var lab = [0.125, 0.5, 0.875].map(function(t) {
      return labels.filter(function(e) {
        return Math.abs(value(e, 'x') - x - len * t) < 0.4 && value(e, 'y') < y && value(e, 'y') > a[1];
      })[0];
    });
    if (!ticks.every(Boolean) || !lab.every(Boolean)) return;
    jobs.push(function() {
      move(bar, 1, a); move(bar, 2, b); bar.setAttribute('stroke', '#172f46');
      ticks.forEach(function(e, i) {
        var fraction = [0, 0.25, 0.75, 1][i];
        move(e, 1, at(fraction, -6)); move(e, 2, at(fraction, 6));
        e.setAttribute('data-contact-at', String(fraction));
        e.setAttribute('stroke', '#142c40'); e.setAttribute('stroke-width', '3');
      });
      lab.forEach(function(e, i) {
        var fs = value(e, 'font-size'), pos = at([0.125, 0.5, 0.875][i], fs * (i === 2 ? -0.86 : 0.88));
        pos[1] += 0.3 * fs; move(e, '', pos);
        e.setAttribute('paint-order', 'stroke'); e.setAttribute('stroke', '#fff');
        e.setAttribute('stroke-width', '4'); e.setAttribute('stroke-linejoin', 'round');
      });
    });
  });
  if (jobs.length === 2) {
    jobs.forEach(function(job) { job(); });
    svg.setAttribute('data-contact-layout', 'diagonal');
  }
}

function svgRadicalPlan(value) {
  var parts = /^√(\d+(?:\.\d+)?)(?: +([a-zA-Z]))?(?: += +(\d+(?:\.\d+)?)([a-zA-Z]))?( +\([가-힣 ]+\))?$/.exec(value);
  if (parts) {
    return {
      tex: '\\sqrt{' + parts[1] + '}' + (parts[2] ? '\\,' + parts[2] : '') + (parts[3] ? ' = ' + parts[3] + parts[4] : ''),
      suffix: parts[5] || ''
    };
  }
  var group = /^√\((\d+(?:\.\d+)?)([A-Za-z])\)$/.exec(value);
  if (group) return { tex: '\\sqrt{' + group[1] + group[2] + '}', suffix: '' };
  return null;
}

function radicalOperand(text, arg) {
  if (typeof arg !== 'string' || !arg || arg.length > 80 || arg !== arg.trim()) return null;
  if (/^(?:[0-9]+(?:\.[0-9]+)?[a-zA-Z]?|[a-zA-Z](?:_[a-zA-Z0-9])?)$/.test(arg)) {
    var flat = arg.replace('_', '');
    if (['√' + flat, '√(' + flat + ')', '√' + arg, '√(' + arg + ')'].indexOf(text) >= 0) {
      return arg.replace(/_(.)/, '_{$1}');
    }
    return null;
  }
  if (/^@[A-Za-z]{1,6}$/.test(arg) && text === '√' + arg.slice(1)) return '\\mathrm{' + arg.slice(1) + '}';
  if (text !== '√(' + arg.replace(/[_{}]/g, '') + ')') return null;
  var symbols = {
    'Δ': '\\Delta ', 'π': '\\pi ', 'κ': '\\kappa ', 'ρ': '\\rho ', 'ζ': '\\zeta ',
    '²': '^{2}', '⁻¹': '^{-1}', '−': '-', '\u00b7': '\\cdot ', ':': '\\mathbin{:}',
    '₁': '_{1}', '₂': '_{2}', '∞': '_{\\infty}', '/': '/'
  };
  var token = /([0-9]+(?:\.[0-9]+)?|[a-zA-ZΔπκρζ])(_[a-zA-Z0-9]|_\{[a-zA-Z]{2,8}\}|₁|₂|∞)?(²|⁻¹)?|([-−+·:/])|( )/y;
  var tex = '', want = true, m;
  while (token.lastIndex < arg.length) {
    m = token.exec(arg);
    if (!m) return null;
    if (m[5]) { tex += ' '; continue; }
    if (m[4]) {
      if (want) return null;
      tex += symbols[m[4]] || m[4];
      want = true;
      continue;
    }
    want = false;
    tex += symbols[m[1]] || m[1];
    if (m[2]) tex += symbols[m[2]] || (m[2].length === 2 ? '_{' + m[2][1] + '}' : '_{\\mathrm{' + m[2].slice(2, -1) + '}}');
    if (m[3]) tex += symbols[m[3]];
  }
  return want ? null : tex;
}

function automaticRootParts(text) {
  // Extended for Korean + √ mixed labels (e.g. "(대각선 4R = a√2)", "√2 a", "√(2R)")
  var runs = [], pattern = /√(?:\(([^()]+)\)|([0-9]+(?:\.[0-9]+)?|[a-zA-Z](?:_[a-zA-Z0-9])?))/g;
  var end = 0, match;
  while ((match = pattern.exec(text)) !== null) {
    var arg = match[1] || match[2];
    var right = match.index + match[0].length;
    if (!radicalOperand(match[0], arg) || text.slice(end, match.index).indexOf('√') >= 0) return null;
    if (match[2] && /^[.0-9_²³₀-₉⁻]/.test(text.slice(right))) return null;
    if (end < match.index) runs.push(text.slice(end, match.index));
    runs.push([match[0], arg]);
    end = right;
  }
  if (!end || text.slice(end).indexOf('√') >= 0) return null;
  if (end < text.length) runs.push(text.slice(end));
  return runs.length <= 48 ? runs : null;
}

function radicalSpans(label) {
  var spans = [];
  var offset = 0, shift = 0;
  for (var i = 0; i < label.childNodes.length; i++) {
    var node = label.childNodes[i];
    var end = offset + (node.textContent || '').length;
    if (node.nodeType === 1) {
      if (node.localName !== 'tspan' || node.childElementCount || node.hasAttribute('rotate') || node.hasAttribute('textLength')) return null;
      var dy = node.getAttribute('dy') || '0', base = node.getAttribute('baseline-shift');
      if (!/^-?[0-9]+(?:\.[0-9]+)?$/.test(dy) || (base !== null && base !== 'sub')) return null;
      var delta = Number(dy);
      var sub = false;
      if (delta < 0) {
        if (!shift || Math.abs(delta + shift) > 0.01 || base) return null;
        shift = 0;
      } else if (delta > 0 || base === 'sub') {
        if (shift || delta > 6 || !/^[A-Za-z0-9]{1,8}$/.test(node.textContent || '')) return null;
        sub = true;
        shift = delta;
      }
      var italic = getComputedStyle(node).fontStyle === 'italic';
      if (sub || italic) spans.push({ offset: offset, end: end, sub: sub, italic: italic });
    }
    offset = end;
  }
  return spans;
}

function appendRadicalText(row, text, offset, spans) {
  var index = 0;
  for (var i = 0; i < spans.length; i++) {
    var s = spans[i];
    if (s.offset < offset || s.end > offset + text.length) continue;
    var el = document.createElement('span');
    if (s.sub) {
      el.setAttribute('data-rad-sub', '');
      el.style.cssText = 'font-size:80%;vertical-align:sub';
    }
    if (s.italic) el.style.fontStyle = 'italic';
    el.textContent = text.slice(s.offset - offset, s.end - offset);
    row.appendChild(document.createTextNode(text.slice(index, s.offset - offset)));
    row.appendChild(el);
    index = s.end - offset;
  }
  row.appendChild(document.createTextNode(text.slice(index)));
}

function syncRadicalVisibility(label, layer, portable) {
  var masked = label.hasAttribute('data-reveal');
  var hidden = masked && !!label.closest('[data-reveal-mode]') && !label.classList.contains('shown');
  [layer, portable].forEach(function(node) {
    if (!node) return;
    if (masked) node.setAttribute('data-reveal', label.getAttribute('data-reveal'));
    else node.removeAttribute('data-reveal');
    node.classList.toggle('shown', masked && label.classList.contains('shown'));
    var visibility = hidden ? 'hidden' : getComputedStyle(label).visibility;
    if (node.getAttribute('visibility') !== visibility) node.setAttribute('visibility', visibility);
  });
  var chip = label.previousElementSibling;
  if (chip && chip.classList && chip.classList.contains('given-chip')) {
    chip.setAttribute('visibility', hidden ? 'hidden' : 'visible');
  }
}

function svgDeclaredMath(label) {
  var raw = label.getAttribute('data-math-parts');
  if (raw === null) {
    var simple = svgRadicalPlan((label.textContent || '').trim());
    if (simple) return simple;
  }
  try {
    var parts = raw === null ? automaticRootParts(label.textContent || '') : JSON.parse(raw);
    var flat = '', runs = [], formulas = [];
    if (!Array.isArray(parts) || !parts.length || parts.length > 48 ||
      (raw !== null && (raw.length > 2048 || !(label.getAttribute('aria-label') || '').trim()))) return null;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (typeof p === 'string') {
        if (/[√\\<>\x00-\x1f]/.test(p)) return null;
        flat += p;
        runs.push(p);
        continue;
      }
      if (!Array.isArray(p) || p.length !== 2 || typeof p[0] !== 'string' || typeof p[1] !== 'string') return null;
      var txt = p[0], arg = p[1];
      var body = radicalOperand(txt, arg);
      if (!body) return null;
      flat += txt;
      var tex = '\\sqrt{' + body + '}';
      runs.push({ tex: tex, sourceLength: txt.length });
      formulas.push(tex);
    }
    if (flat !== (label.textContent || '') || !formulas.length) return null;
    return { tex: formulas.join(' '), runs: runs };
  } catch (err) { return null; }
}

var svgRadicalLayers = new WeakMap();
var svgRadicalEpoch = 0;

function portableRadical(row, label, left, y, scale, rise, baseline, size, fill) {
  var ns = 'http://www.w3.org/2000/svg';
  var group = document.createElementNS(ns, 'g');
  group.setAttribute('data-root-owner', 'portable');
  group.setAttribute('class', 'math-radical-print');
  if (label.hasAttribute('transform')) group.setAttribute('transform', label.getAttribute('transform'));
  group.setAttribute('aria-hidden', 'true');
  group.setAttribute('fill', fill);
  var origin = row.getBoundingClientRect();
  Array.prototype.forEach.call(row.querySelectorAll('.sqrt .hide-tail'), function(tail) {
    var hook = tail.querySelector('svg');
    if (!hook) throw Error('invalid root');
    var outline = hook.cloneNode(true), box = tail.getBoundingClientRect();
    var width = box.width / scale, height = box.height / rise;
    var view = hook.viewBox.baseVal;
    if (!width || !height || view.height <= 0) throw Error('invalid root');
    outline.setAttribute('x', left + (box.left - origin.left) / scale);
    outline.setAttribute('y', y - baseline + (box.top - origin.top) / rise);
    outline.setAttribute('height', height);
    outline.setAttribute('width', width);
    outline.setAttribute('viewBox', '0 0 ' + (view.height * width / height) + ' ' + view.height);
    outline.setAttribute('preserveAspectRatio', 'none');
    outline.setAttribute('overflow', 'hidden');
    outline.setAttribute('fill', fill);
    group.appendChild(outline);
  });
  var walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  for (var q = walker.nextNode(); q; q = walker.nextNode()) {
    if (!q.nodeValue.replace(/[\s\u200b]/g, '') || (q.parentElement && q.parentElement.closest('.katex svg'))) continue;
    var range = document.createRange();
    range.selectNodeContents(q);
    var loc = range.getBoundingClientRect();
    if (!loc.width) continue;
    var t = document.createElementNS(ns, 'text');
    t.setAttribute('x', left + (loc.left - origin.left) / scale);
    var subscript = q.parentElement && q.parentElement.closest('.msupsub,[data-rad-sub]');
    var fs = subscript ? parseFloat(getComputedStyle(q.parentElement).fontSize) : size;
    var shift = subscript ? (loc.bottom - origin.top) / rise - baseline - 0.2 * fs : 0;
    t.setAttribute('y', y + shift);
    t.setAttribute('font-size', fs);
    t.setAttribute('font-family', /[가-힣]/.test(q.nodeValue) ? 'sans-serif' : 'serif');
    t.setAttribute('text-anchor', 'start');
    t.setAttribute('textLength', loc.width / scale);
    t.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    if (q.parentElement && (q.parentElement.closest('.mathnormal') || getComputedStyle(q.parentElement).fontStyle === 'italic')) {
      t.setAttribute('font-style', 'italic');
    }
    t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
    t.textContent = q.nodeValue;
    group.appendChild(t);
  }
  if (!group.querySelector('text')) throw Error('empty root');
  return group;
}

function typesetSvgRadical(label) {
  var raw = (label.textContent || '').trim();
  var spec = svgDeclaredMath(label);
  var old = svgRadicalLayers.get(label);
  var css = getComputedStyle(label), size = parseFloat(css.fontSize);
  var x = Number(label.getAttribute('x')), y = Number(label.getAttribute('y')), anchor = css.textAnchor;
  var key = [raw, label.getAttribute('data-math-parts'), label.getAttribute('aria-label'), size, x, y, css.fill, anchor, label.getAttribute('transform'), svgRadicalEpoch].join('|');
  if (old && old.key === key && old.layer && old.layer.parentNode === label.parentNode && (!old.portable || old.portable.parentNode === label.parentNode)) {
    syncRadicalVisibility(label, old.layer, old.portable);
    return true;
  }
  if (old) {
    if (old.layer) old.layer.remove();
    if (old.portable) old.portable.remove();
    label.removeAttribute('opacity');
    label.removeAttribute('data-math-source');
    svgRadicalLayers.delete(label);
  }
  if (!spec || !window.katex || !Number.isFinite(x + y + size) || !size ||
    !label.hasAttribute('x') || !label.hasAttribute('y') || label.hasAttribute('dx') ||
    label.hasAttribute('opacity') || label.hasAttribute('dy') || label.hasAttribute('rotate') || label.hasAttribute('textLength') ||
    label.querySelector(':not(tspan),tspan[x],tspan[y],tspan[dx]') ||
    label.closest('defs,marker,mask,clipPath') || css.writingMode !== 'horizontal-tb') return false;
  var spans = radicalSpans(label);
  if (!spans) return false;
  var original;
  try { original = label.getBBox(); } catch (e) { return false; }
  if (!original || original.width <= 0 || !label.getScreenCTM()) return false;
  var layer = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
  layer.setAttribute('class', 'math-radical-layer');
  layer.setAttribute('data-root-owner', 'math');
  layer.setAttribute('display', 'none');
  layer.setAttribute('aria-hidden', 'true');
  layer.setAttribute('data-tex', spec.tex);
  layer.setAttribute('width', '1200');
  layer.setAttribute('height', '100');
  if (label.hasAttribute('transform')) layer.setAttribute('transform', label.getAttribute('transform'));
  var row = document.createElement('div'), base = document.createElement('span');
  row.style.cssText = 'display:inline-block;line-height:1.3;white-space:pre;vertical-align:baseline;padding:0;margin:0';
  row.style.fontSize = size + 'px';
  row.style.fontFamily = css.fontFamily;
  row.style.fontWeight = css.fontWeight;
  row.style.color = css.fill;
  base.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
  layer.appendChild(row);
  try {
    var offset = 0;
    (spec.runs || [{ tex: spec.tex }, spec.suffix]).forEach(function(run) {
      if (typeof run === 'string') { appendRadicalText(row, run, offset, spans); offset += run.length; return; }
      offset += run.sourceLength || 0;
      var box = document.createElement('span');
      window.katex.render(run.tex, box, { output: 'html', throwOnError: true, trust: false, strict: 'error' });
      if (box.firstElementChild) box.firstElementChild.style.fontSize = '1em';
      row.appendChild(box);
    });
    row.appendChild(base);
    label.parentNode.insertBefore(layer, label.nextSibling);
    var radicals = Array.prototype.slice.call(row.querySelectorAll('.sqrt svg path'));
    if (!radicals.length || radicals.some(function(p) { return p.getBoundingClientRect().height < 1; }) || !row.offsetWidth) throw Error('unavailable');
    var m = layer.getScreenCTM(), scale = Math.hypot(m.a, m.b), rise = Math.hypot(m.c, m.d);
    if (!scale || !rise || Math.abs(m.b) + Math.abs(m.c) > 0.0001) throw Error('transformed');
    var rect = row.getBoundingClientRect(), width = rect.width / scale, height = rect.height / rise;
    var baseline = (base.getBoundingClientRect().top - rect.top) / rise;
    var left = x - (anchor === 'middle' ? width / 2 : anchor === 'end' ? width : 0);
    var top = y - baseline, vb = label.ownerSVGElement && label.ownerSVGElement.viewBox && label.ownerSVGElement.viewBox.baseVal;
    var maxRatio = /[가-힣]/.test(raw) ? 1.45 : 1.24;
    if (width > original.width * maxRatio || baseline <= 0 || !Number.isFinite(left + top + width + height)) throw Error('layout');
    if (vb && vb.width) {
      if (left < vb.x - 10 || left + width > vb.x + vb.width + 10 || top < vb.y - 10 || top + height > vb.y + vb.height + 10) throw Error('bounds');
      if (left < vb.x) left = vb.x;
      if (left + width > vb.x + vb.width) left = Math.max(vb.x, vb.x + vb.width - width);
    }
    layer.setAttribute('width', width + 1);
    layer.setAttribute('height', height + 1);
    layer.setAttribute('x', left);
    layer.setAttribute('y', top);
    var portable = portableRadical(row, label, left, y, scale, rise, baseline, size, css.fill);
    syncRadicalVisibility(label, layer, portable);
    label.parentNode.insertBefore(portable, layer.nextSibling);
    label.setAttribute('opacity', '0');
    label.setAttribute('data-math-source', 'katex');
    svgRadicalLayers.set(label, { key: key, layer: layer, portable: portable });
    return true;
  } catch (err) {
    layer.remove();
    return false;
  }
}

function paintFallbackSvgRadical(label) {
  var raw = label.textContent || '';
  if (raw.indexOf('√') < 0 || !label.parentNode) return false;
  var bb;
  try { bb = label.getBBox(); } catch (e) { return false; }
  if (!bb || bb.width <= 3 || bb.height <= 3) return false;
  var re = /√(\([^()]*(?:\([^()]*\)[^()]*)*\)|[A-Za-z0-9._+-]+)/g, m, segs = [];
  while ((m = re.exec(raw)) !== null) {
    var radIdx = m.index;
    var endIdx = radIdx + m[0].length - 1;
    var x1 = null, x2 = null;
    try {
      if (typeof label.getExtentOfChar === 'function' && endIdx < raw.length) {
        var rStart = label.getExtentOfChar(Math.min(radIdx + 1, endIdx));
        var rEnd = label.getExtentOfChar(endIdx);
        if (rStart && rEnd && rEnd.x + rEnd.width > rStart.x) {
          x1 = rStart.x - 0.8;
          x2 = rEnd.x + rEnd.width + 0.8;
        }
      }
    } catch (e) {}
    if (x1 === null || x2 === null || x2 - x1 < 3) {
      var len = Math.max(1, raw.length);
      x1 = bb.x + bb.width * ((radIdx + 0.9) / len);
      x2 = bb.x + bb.width * Math.min(1, (endIdx + 1) / len);
    }
    if (x2 - x1 >= 3) segs.push([x1, x2]);
  }
  if (!segs.length) return false;
  var ns = 'http://www.w3.org/2000/svg';
  var g = document.createElementNS(ns, 'g');
  g.setAttribute('class', 'math-radical-layer math-radical-fallback');
  g.setAttribute('data-root-owner', 'math');
  g.setAttribute('aria-hidden', 'true');
  if (label.hasAttribute('transform')) g.setAttribute('transform', label.getAttribute('transform'));
  var cs = getComputedStyle(label);
  var fs = parseFloat(cs.fontSize) || 14;
  var yBar = bb.y + Math.max(1.2, fs * 0.14);
  var strokeCol = cs.fill || '#1e293b';
  segs.forEach(function(seg) {
    var bar = document.createElementNS(ns, 'line');
    bar.setAttribute('x1', seg[0].toFixed(1));
    bar.setAttribute('y1', yBar.toFixed(1));
    bar.setAttribute('x2', seg[1].toFixed(1));
    bar.setAttribute('y2', yBar.toFixed(1));
    bar.setAttribute('stroke', strokeCol);
    bar.setAttribute('stroke-width', Math.max(1.05, fs * 0.08).toFixed(2));
    bar.setAttribute('stroke-linecap', 'butt');
    bar.setAttribute('data-rad-bar', '1');
    g.appendChild(bar);
  });
  label.parentNode.insertBefore(g, label.nextSibling);
  syncRadicalVisibility(label, g, null);
  var key = ['fb', raw, label.getAttribute('x'), label.getAttribute('y'), fs, strokeCol, svgRadicalEpoch].join('|');
  svgRadicalLayers.set(label, { key: key, layer: g, portable: null });
  label.setAttribute('data-rad-fixed', '1');
  return true;
}

function paintSvgRoots(label) {
  if (!label || !label.ownerSVGElement) return;
  if (label.closest('[data-root-owner],defs,marker,symbol,clipPath,mask')) return;
  var old = svgRadicalLayers.get(label);
  if (!old) {
    var next = label.nextElementSibling;
    while (next && ['prev', 'math', 'portable'].indexOf(next.getAttribute('data-root-owner')) >= 0) {
      var stale = next;
      next = next.nextElementSibling;
      stale.remove();
    }
    if (label.getAttribute('data-math-source') === 'katex') {
      label.removeAttribute('opacity');
      label.removeAttribute('data-math-source');
    }
  }
  label.removeAttribute('data-rad-fixed');
  var txt = label.textContent || '';
  var needed = txt.indexOf('√') >= 0 || label.hasAttribute('data-math-parts');
  if (needed && txt.indexOf('√') >= 0 && !/[가-힣]/.test(txt) && !label.classList.contains('svg-math')) {
    label.classList.add('svg-math');
  }
  if (!needed) {
    if (old) {
      if (old.layer) old.layer.remove();
      if (old.portable) old.portable.remove();
      svgRadicalLayers.delete(label);
      label.removeAttribute('opacity');
      label.removeAttribute('data-math-source');
    }
    label.removeAttribute('data-math-pending');
    return;
  }
  if (!label.isConnected || !label.getClientRects().length || !label.getBoundingClientRect().height) return;
  if (typesetSvgRadical(label)) {
    label.removeAttribute('data-math-pending');
    return;
  }
  if (paintFallbackSvgRadical(label)) {
    label.removeAttribute('data-math-pending');
  } else {
    label.setAttribute('data-math-pending', 'layout');
  }
}

function markSvgMath(root) {
  if (!root || !root.querySelectorAll) return;
  Array.prototype.forEach.call(root.querySelectorAll('svg:not(.katex *)'), alignRadiusPartition);
  Array.prototype.forEach.call(root.querySelectorAll('svg:not(.katex *) text'), function(label) {
    if (label.closest('[data-root-owner],defs,marker,symbol,clipPath,mask')) return;
    var val = (label.textContent || '').trim();
    if (/[=√\u2211∫∂πθσταβωλΔ±≤≥≠∞²³₁₂₃]/.test(val.replace(/\s/g, '')) && !/[가-힣]/.test(val)) {
      label.classList.add('svg-math');
    }
    if (val.indexOf('√') >= 0 || label.hasAttribute('data-rad-fixed') || label.hasAttribute('data-math-parts')) {
      paintSvgRoots(label);
    }
  });
}

(function() {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  var frame = 0, roots = new Set();
  function refresh() {
    frame = 0;
    roots.forEach(function(t) {
      if (!t.isConnected) {
        var old = svgRadicalLayers.get(t);
        if (old) {
          if (old.layer) old.layer.remove();
          if (old.portable) old.portable.remove();
          svgRadicalLayers.delete(t);
        }
        roots.delete(t);
        return;
      }
      paintSvgRoots(t);
      if ((t.textContent || '').indexOf('√') < 0 && !t.hasAttribute('data-math-parts')) roots.delete(t);
    });
  }
  function schedule() { if (!frame && roots.size && typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(refresh); }
  function collect(el) {
    if (!el || el.nodeType !== 1 || (el.closest && el.closest('[data-root-owner], .katex'))) return;
    if (el.matches && el.matches('svg:not(.katex *)')) alignRadiusPartition(el);
    if (el.childElementCount && el.querySelectorAll) {
      Array.prototype.forEach.call(el.querySelectorAll('svg:not(.katex *)'), alignRadiusPartition);
    }
    if (el.matches && el.matches('svg:not(.katex *) text') && ((el.textContent || '').indexOf('√') >= 0 || el.hasAttribute('data-math-parts'))) {
      roots.add(el);
    }
    if (el.childElementCount && el.querySelectorAll) {
      Array.prototype.forEach.call(el.querySelectorAll('svg:not(.katex *) text'), function(t) {
        if (!t.closest('[data-root-owner], .katex') && ((t.textContent || '').indexOf('√') >= 0 || t.hasAttribute('data-math-parts'))) {
          roots.add(t);
        }
      });
    }
  }
  function startObserver() {
    markSvgMath(document);
    collect(document.documentElement);
    new MutationObserver(function(changes) {
      var dirty = false;
      changes.forEach(function(change) {
        var t = change.target.nodeType === 1 ? change.target : change.target.parentElement;
        if (!t || (t.closest && t.closest('[data-root-owner], .katex'))) return;
        var label = t.closest && t.closest('svg:not(.katex *) text');
        if (label) { roots.add(label); dirty = true; }
        if (change.type === 'attributes') { dirty = true; return; }
        Array.prototype.forEach.call(change.addedNodes || [], function(node) {
          if (node.nodeType === 1 && !node.hasAttribute('data-root-owner')) { collect(node); dirty = true; }
        });
      });
      if (dirty) schedule();
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'style', 'data-math-parts', 'aria-label'] });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function() {
        svgRadicalEpoch++;
        markSvgMath(document);
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObserver);
  else startObserver();
})();

function fitEqChain(root) {
  if (!root || !root.querySelectorAll) return;
  Array.prototype.forEach.call(root.querySelectorAll('.eqchain'), function(chain) {
    chain.classList.add('eqchain-flat');
    var avail = chain.clientWidth || 0;
    if (avail <= 0) return;
    var rows = chain.querySelectorAll(':scope > .eqchain-r');
    var totalW = 0;
    Array.prototype.forEach.call(rows, function(r) {
      totalW += r.scrollWidth + 10;
    });
    if (totalW > avail - 4) {
      chain.classList.remove('eqchain-flat');
    }
  });
}

function updateTopbarHeightVar() {
  var tb = document.getElementById('topbar');
  if (tb) document.documentElement.style.setProperty('--topbar-h', tb.offsetHeight + 'px');
}

function applyReaderScale(val) {
  var clamped = Math.min(1.20, Math.max(0.85, Math.round(val * 20) / 20));
  APP.readerScale = clamped;
  if (typeof viewerSettings === 'object') viewerSettings.readerScale = clamped;
  document.documentElement.style.setProperty('--reader-scale', String(clamped));
  var lbl = document.getElementById('scalePctLabel');
  if (lbl) lbl.textContent = Math.round(clamped * 100) + '%';
  try { localStorage.setItem(READER_SCALE_KEY, String(clamped)); } catch (e) {}
  updateTopbarHeightVar();
}

function stepReaderScale(delta) {
  applyReaderScale((APP.readerScale || 1) + delta);
}

function v26ConciseZoomCaption(rawCap, fallbackTitle) {
  var s = String(rawCap || '').replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return String(fallbackTitle || '').trim();
  var cur = '', inMath = false, firstSent = '';
  for (var i = 0; i < s.length; i++) {
    var two = s.slice(i, i + 2);
    if (two === '\\(' || two === '\\[') { inMath = true; cur += two; i++; continue; }
    if (two === '\\)' || two === '\\]') { inMath = false; cur += two; i++; continue; }
    cur += s.charAt(i);
    if (!inMath && (s.charAt(i) === '.' || s.charAt(i) === '!' || s.charAt(i) === '?') && (i + 1 >= s.length || s.charAt(i + 1) === ' ')) {
      firstSent = cur.trim();
      break;
    }
  }
  var out = firstSent || s;
  if (out.length > 180 && out.indexOf('\\(') < 0) out = out.slice(0, 177).trim() + '…';
  return out;
}

function v26LookupFigureZoomMeta(svgEl) {
  var dBox = svgEl && svgEl.closest ? svgEl.closest('.diagram-box') : null;
  var dTitleEl = dBox ? dBox.querySelector('.diagram-kind') : null;
  var titleTxt = dTitleEl ? dTitleEl.textContent.trim() : '';
  var capTxt = dBox ? (dBox.getAttribute('data-zoom-caption') || '').trim() : '';
  if (!capTxt && svgEl && svgEl.closest) {
    var thumbCol = svgEl.closest('.restore-thumb-col, .principle-recall-svg');
    var thumbCap = thumbCol ? thumbCol.querySelector('.restore-thumb-cap') : null;
    if (thumbCap) capTxt = thumbCap.textContent.trim();
  }
  if ((!capTxt || !titleTxt) && dBox && dBox.id) {
    var amap = getStageAssetMap();
    var aObj = amap[dBox.id];
    var diag = (aObj && aObj.diagram) || aObj || null;
    if (diag) {
      if (!titleTxt) titleTxt = diag.title || aObj.tabLabel || '';
      if (!capTxt) capTxt = v26ConciseZoomCaption(diag.caption || '', diag.title || '');
    }
  }
  if (!capTxt && svgEl) {
    var aria = (svgEl.getAttribute('aria-label') || '').trim();
    if (aria && aria.length >= 6) capTxt = v26ConciseZoomCaption(aria, '');
  }
  if (!titleTxt) titleTxt = '도판 확대 보기';
  if (capTxt && v26TextsOverlap(capTxt, titleTxt) && capTxt.length <= titleTxt.length + 4) {
    capTxt = titleTxt;
  }
  return { title: titleTxt, caption: capTxt || titleTxt };
}

// Only the diagram scrolls. Keep the same point in view through a scale change.
function scaleZoomFigure(step) {
  var body = document.getElementById('lecfigZoomBody');
  if (!body || !body.firstElementChild) return;
  var fig = body.firstElementChild;
  var scale = step ? Math.max(1, Math.min(3, (Number(body.dataset.scale) || 1) + step)) : 1;
  var before = fig.getBoundingClientRect(), port = body.getBoundingClientRect();
  var x = (port.left + body.clientWidth / 2 - before.left) / (before.width || 1);
  var y = (port.top + body.clientHeight / 2 - before.top) / (before.height || 1);
  var inner = body.parentElement, bar = inner.querySelector('.lecfig-zoom-bar');
  var cap = document.getElementById('lecfigZoomCap');
  var style = getComputedStyle(body), frame = getComputedStyle(inner);
  var availableWidth = body.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  var availableHeight = (parseFloat(frame.maxHeight) || window.innerHeight * 0.88)
    - parseFloat(frame.borderTopWidth) - parseFloat(frame.borderBottomWidth)
    - bar.getBoundingClientRect().height - (cap && !cap.hidden ? cap.getBoundingClientRect().height : 0)
    - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  var view = fig.viewBox && fig.viewBox.baseVal;
  var ratio = view && view.height > 0 ? view.width / view.height : before.width / (before.height || 1);
  var fit = Math.max(1, Math.floor(Math.min(availableWidth, availableHeight * ratio)));
  body.style.setProperty('--fig-width', (fit * scale) + 'px');
  if (scale === 1) {
    delete body.dataset.scale;
    body.scrollLeft = body.scrollTop = 0;
  } else {
    body.dataset.scale = String(scale);
    var after = fig.getBoundingClientRect();
    body.scrollLeft = body.scrollLeft + after.left - body.getBoundingClientRect().left + x * after.width - body.clientWidth / 2;
    body.scrollTop = body.scrollTop + after.top - body.getBoundingClientRect().top + y * after.height - body.clientHeight / 2;
  }
  document.getElementById('figScale').value = scale + '배';
  document.getElementById('figSmaller').disabled = scale === 1;
  document.getElementById('figFit').disabled = scale === 1;
  document.getElementById('figLarger').disabled = scale === 3;
}

function openFigureZoom(svgEl, titleText, captionText, tap) {
  var modal = document.getElementById('lecfigZoom');
  var body = document.getElementById('lecfigZoomBody');
  var titleEl = document.getElementById('lecfigZoomTitle');
  if (!modal || !body || !svgEl) return;
  var clone = svgEl.cloneNode(true);
  clone.style.cursor = 'default';
  var vb = (clone.getAttribute('viewBox') || '').trim().split(/[\s,]+/);
  var vw = vb.length >= 4 ? parseFloat(vb[2]) : 640;
  var vh = vb.length >= 4 ? parseFloat(vb[3]) : 360;
  if (!isFinite(vw) || vw <= 0) vw = 640;
  if (!isFinite(vh) || vh <= 0) vh = 360;
  var maxW = Math.min(900, Math.round(window.innerWidth * 0.84));
  var maxH = Math.round(window.innerHeight * 0.72);
  var fitW = Math.min(maxW, Math.round(maxH * (vw / vh)));
  clone.style.width = Math.max(320, fitW) + 'px';
  clone.style.height = 'auto';
  clone.style.maxWidth = '100%';
  clone.style.maxHeight = '74vh';
  body.innerHTML = '';
  body.appendChild(clone);
  if (titleEl) titleEl.textContent = titleText || '도판 확대 보기';
  var inner = modal.querySelector('.lecfig-zoom-inner') || body.parentElement;
  var capEl = document.getElementById('lecfigZoomCap');
  if (!capEl && inner) {
    capEl = document.createElement('div');
    capEl.id = 'lecfigZoomCap';
    capEl.className = 'lecfig-zoom-cap';
    inner.appendChild(capEl);
  }
  if (capEl) {
    var cleanCap = String(captionText || '').trim();
    if (cleanCap) {
      capEl.innerHTML = fmtOne(cleanCap);
      capEl.hidden = false;
      renderMath(capEl);
    } else {
      capEl.innerHTML = '';
      capEl.hidden = true;
    }
  }
  APP._zoomReturnFocus = svgEl;
  modal.hidden = false;
  if (document.getElementById('figScale')) {
    scaleZoomFigure(0);
    if (tap && tap.detail > 0 && window.matchMedia('(max-width:760px), (pointer:coarse)').matches) {
      var src = svgEl.getBoundingClientRect();
      var fit = clone.getBoundingClientRect();
      if (src.width && src.height && fit.width <= src.width * 1.25 && fit.width < vw) {
        var fx = Math.min(1, Math.max(0, (tap.clientX - src.left) / src.width));
        var fy = Math.min(1, Math.max(0, (tap.clientY - src.top) / src.height));
        scaleZoomFigure(1);
        var box = clone.getBoundingClientRect(), port = body.getBoundingClientRect();
        body.scrollLeft += box.left - port.left + fx * box.width - body.clientWidth / 2;
        body.scrollTop += box.top - port.top + fy * box.height - body.clientHeight / 2;
      }
    }
  }
  markSvgMath(body);
  var closeBtn = document.getElementById('btnCloseZoom');
  if (closeBtn && closeBtn.focus) {
    try { closeBtn.focus({ preventScroll: true }); } catch (e) {}
  }
}

function closeFigureZoom() {
  var modal = document.getElementById('lecfigZoom');
  if (modal) modal.hidden = true;
  if (APP._zoomReturnFocus && APP._zoomReturnFocus.focus && document.contains(APP._zoomReturnFocus)) {
    try { APP._zoomReturnFocus.focus({ preventScroll: true }); } catch (e) {}
  }
  APP._zoomReturnFocus = null;
}

function getSections() {
  var secs = ((CH && CH.theory && CH.theory.sections) || []).filter(function(s) {
    return s && !s.chapterSummary;
  });
  secs.forEach(function(s, idx) {
    if (!s.num) s.num = String(CH.chapterNumber || 1) + '.' + String(idx + 1) + '절';
    if (!s.heading) s.heading = s.title || s.num;
  });
  return secs;
}

function cleanCaptionTitle(cap) {
  var s = String(cap || '').replace(/\\\([\s\S]*?\\\)/g, '').replace(/\*\*/g, '').trim();
  if (!s) return '';
  var first = s.split(/[.!?。\n]/)[0].trim();
  return first.length >= 2 && first.length <= 26 ? first : '';
}

function v26StripDupSvgTopTitle(svgStr, compareList) {
  if (!svgStr || !compareList || !compareList.length) return svgStr || '';
  var refs = compareList.filter(Boolean);
  if (!refs.length) return svgStr;
  var mVb = /viewBox=["']([^"']+)["']/i.exec(svgStr);
  var vbH = 360, vbMinY = 0;
  if (mVb) {
    var pts = mVb[1].trim().split(/[\s,]+/);
    if (pts.length >= 4 && isFinite(parseFloat(pts[3]))) {
      vbMinY = parseFloat(pts[1]) || 0;
      vbH = parseFloat(pts[3]);
    }
  }
  var topLim = vbMinY + vbH * 0.16;
  var re = /<text([^>]*)>([\s\S]*?)<\/text>/gi, m;
  var nodes = [];
  while ((m = re.exec(svgStr)) !== null) {
    var ym = /\by=["']([0-9.+-]+)["']/i.exec(m[1] || '');
    var yVal = ym ? parseFloat(ym[1]) : 9999;
    var txt = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    nodes.push({ full: m[0], attrs: m[1] || '', inner: m[2], y: yVal, txt: txt, start: m.index, end: m.index + m[0].length });
  }
  var out = svgStr;
  for (var i = nodes.length - 1; i >= 0; i--) {
    var nd = nodes[i];
    if (nd.y > topLim || !nd.txt) continue;
    // Skip side-by-side subplot headers (another <text> shares y within +/- 6)
    var hasRowSibling = nodes.some(function(other, oi) {
      return oi !== i && other.txt && Math.abs(other.y - nd.y) <= 6;
    });
    if (hasRowSibling) continue;
    var isDup = refs.some(function(ref) { return v26TextsOverlap(nd.txt, ref); });
    if (isDup) {
      var repl = '<text' + nd.attrs + ' style="display:none">' + nd.inner + '</text>';
      out = out.slice(0, nd.start) + repl + out.slice(nd.end);
    }
  }
  return out;
}

function extractSvgLeadLabel(svgStr) {
  var s = String(svgStr || '');
  var re = /<text([^>]*)>([\s\S]*?)<\/text>/gi, m;
  var nodes = [];
  while ((m = re.exec(s)) !== null) {
    var ym = /\by=["']([0-9.+-]+)["']/i.exec(m[1] || '');
    var yVal = ym ? parseFloat(ym[1]) : 9999;
    var t = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    nodes.push({ y: yVal, t: t });
  }
  for (var i = 0; i < nodes.length; i++) {
    var t = nodes[i].t;
    if (!/[가-힣]{2,}/.test(t)) continue;
    if (/^[0-9.,+\-()=\s/]+$/.test(t)) continue;
    if (t.length < 2 || t.length > 24) continue;
    // Do not pick a side-by-side subplot header (two texts on the same top y row) as the whole diagram's tab label
    var hasRowSibling = nodes.some(function(other, oi) {
      return oi !== i && other.t && Math.abs(other.y - nodes[i].y) <= 6;
    });
    if (hasRowSibling) continue;
    return t;
  }
  return '';
}

function v26MakeShortTabLabel(rawLabel, fallback) {
  var s = String(rawLabel || '').replace(/\\\([\s\S]*?\\\)/g, '').replace(/\*\*/g, '').trim();
  if (!s) return fallback;
  if (s.length <= 18) return s;
  var head = s.split(/\s*[—–\-:,]\s*/)[0].trim();
  if (head.length >= 3 && head.length <= 18) return head;
  return s.slice(0, 16) + '…';
}

var WIDGET_TAB_LABELS = {
  'euler-steps': '🎛️ 오일러 걸음 실험',
  'fracture-snap-compare': '🎛️ 잔금·취성·연성 파단 동역학',
  'existence-cone': '🎛️ 피카드 원뿔 실험',
  'const-roots': '🎛️ 특성근·파형 실험',
  'msd-freq': '🎛️ 강제진동·공진 실험',
  'two-mass-modes': '🎛️ 2질량 고유모드',
  'pq-plane': '🎛️ (p,q) 상평면 실험',
  'miller-plane': '🎛️ 밀러 평면 3D',
  'vacancy-arrhenius': '🎛️ 공공 농도 실험',
  'nucleation': '🎛️ 핵생성 임계반경',
  'ttt-hold': '🎛️ TTT 등온변태'
};

function getStageAssetMap() {
  var map = {};
  var raw = (CH && CH.stageAssets) || {};
  if (Array.isArray(raw)) {
    raw.forEach(function(a) { if (a && a.id) map[a.id] = a; });
  } else if (raw && typeof raw === 'object') {
    Object.keys(raw).forEach(function(k) {
      var a = raw[k];
      if (a) {
        if (!a.id) a.id = k;
        map[k] = a;
      }
    });
  }
  getSections().forEach(function(sec) {
    (sec.diagrams || []).forEach(function(d, dIdx) {
      if (!d || !d.id) return;
      if (!map[d.id]) {
        var wKind = d.widget && d.widget.kind;
        var fullTitle = d.title || cleanCaptionTitle(d.caption) || extractSvgLeadLabel(d.svg) || ('도판 ' + (dIdx + 1));
        var tabLbl = d.tabLabel || (wKind && WIDGET_TAB_LABELS[wKind]) || v26MakeShortTabLabel(fullTitle, '도판 ' + (dIdx + 1));
        map[d.id] = {
          id: d.id,
          driver: d.widget ? 'widget' : 'svg',
          tabLabel: tabLbl,
          title: fullTitle,
          diagram: d,
          svg: d.svg || ''
        };
      } else if (!map[d.id].diagram && d.widget) {
        map[d.id].diagram = d;
      }
    });
    (sec.widgets || []).forEach(function(w, wIdx) {
      if (!w || !w.id) return;
      if (!map[w.id]) {
        var wKind = w.widget && w.widget.kind;
        var wTab = w.tabLabel || (wKind && WIDGET_TAB_LABELS[wKind]) || v26MakeShortTabLabel(w.title, '🎛️ 실험 ' + (wIdx + 1));
        map[w.id] = {
          id: w.id,
          driver: 'widget',
          tabLabel: wTab,
          title: w.title || wTab,
          diagram: w,
          svg: ''
        };
      } else if (!map[w.id].diagram && w.widget) {
        map[w.id].diagram = w;
      }
    });
  });
  return map;
}

function getSectionAssetIds(sec, assetMap) {
  var ids = [];
  if (Array.isArray(sec.assets)) {
    sec.assets.forEach(function(id) { if (assetMap[id] && ids.indexOf(id) < 0) ids.push(id); });
  }
  (sec.diagrams || []).forEach(function(d) {
    if (d && d.id && assetMap[d.id] && ids.indexOf(d.id) < 0) ids.push(d.id);
  });
  (sec.widgets || []).forEach(function(w) {
    if (w && w.id && assetMap[w.id] && ids.indexOf(w.id) < 0) ids.push(w.id);
  });
  // 다른 절에 등록한 도판도 이 절의 설명에서 쓰면 탭으로 다시 선택할 수 있어야 한다.
  (sec.beats || []).forEach(function(b) {
    var state = (b && b.stageState) || {};
    var id = state.assetId || state.activeAsset;
    if (id && assetMap[id] && ids.indexOf(id) < 0) ids.push(id);
  });
  return ids;
}

function initSectionStates() {
  var assetMap = getStageAssetMap();
  getSections().forEach(function(sec) {
    var ids = getSectionAssetIds(sec, assetMap);
    var b0 = (sec.beats && sec.beats[0]) || null;
    var b0State = (b0 && b0.stageState) || null;
    var b0Asset = b0State && (b0State.assetId || b0State.activeAsset);
    var defId = (b0Asset && assetMap[b0Asset]) ? b0Asset
      : ((sec.defaultAsset && assetMap[sec.defaultAsset]) ? sec.defaultAsset : (ids[0] || null));
    if (!APP.secStage[sec.id]) {
      APP.secStage[sec.id] = {
        activeAsset: defId,
        pinned: false,
        step: (b0State && b0State.step != null) ? b0State.step : 0,
        gate: (b0State && b0State.gate != null) ? b0State.gate : 0,
        paramVal: 0,
        focusLayers: (b0State && Array.isArray(b0State.focusLayers)) ? b0State.focusLayers.slice() : null,
        widgetPreset: (b0State && b0State.widgetPreset) ? b0State.widgetPreset : null,
        dimOthers: false,
        focusNote: (b0State && b0State.focusNote) ? b0State.focusNote : '',
        showAllLayers: false
      };
    }
    if (APP.activeBeatBySec[sec.id] == null) APP.activeBeatBySec[sec.id] = 0;
    if (!APP.wbSelections[sec.id]) {
      APP.wbSelections[sec.id] = { s1: null, s2: null };
    }
    var wes = getSectionWorkedExamples(sec);
    wes.forEach(function(we) {
      if (we && we.id && !APP.workedBlanks[we.id]) {
        var openMap = {};
        var steps = we.steps || [];
        var isFirstLearn = APP.trainingScaffoldMode === 'first-learn' && steps.length >= 2;
        var initFadeK = isFirstLearn ? 1 : steps.length;
        steps.forEach(function(st, idx) {
          if (st.blankId) openMap[st.blankId] = (idx < steps.length - initFadeK);
        });
        APP.workedBlanks[we.id] = {
          openMap: openMap,
          fadeK: initFadeK,
          touched: false,
          peekMode: false,
          completed: false,
          activeExplain: isFirstLearn
            ? '첫 학습 가이드 모드: 앞 단계 풀이 흐름을 참고해 마지막 핵심 빈칸을 직접 채워 보세요.'
            : '빈칸 버튼을 눌러 계산 값을 확인하거나 상단 빈칸 범위를 조절하세요.'
        };
      }
    });
  });

  ((CH && CH.practice) || []).forEach(function(pr) {
    if (!pr || !pr.id || APP.pracBlanks[pr.id]) return;
    var openMap = {};
    var blanks = pr.blanks || [];
    var isFirstLearn = APP.trainingScaffoldMode === 'first-learn' && blanks.length >= 2;
    var initFadeK = isFirstLearn ? 1 : blanks.length;
    blanks.forEach(function(b, idx) {
      openMap[b.id] = (idx < blanks.length - initFadeK);
    });
    APP.pracBlanks[pr.id] = {
      openMap: openMap,
      fadeK: initFadeK,
      touched: false,
      peekMode: false,
      activeExplain: isFirstLearn
        ? '첫 학습 가이드 모드: 앞 단계 풀이를 참고해 마지막 핵심 칸을 직접 채워 보세요.'
        : '손으로 값을 구한 뒤 빈칸을 눌러 이유와 함께 대조해 보세요.'
    };
  });
}

function getSectionWorkedExamples(sec) {
  var out = [];
  if (Array.isArray(sec.workedExamples)) {
    sec.workedExamples.forEach(function(w) { if (w) out.push(w); });
  } else if (sec.workedExample) {
    out.push(sec.workedExample);
  }
  return out;
}

function extractNumericChapterNo(numVal) {
  if (typeof numVal === 'number' && isFinite(numVal)) return numVal;
  var m = /(\d+)\s*$/.exec(String(numVal == null ? '' : numVal));
  return m ? parseInt(m[1], 10) : -1;
}

function cleanCourseChapterTitle(numVal, rawTitle) {
  var s = String(rawTitle || '').trim();
  s = s.replace(/^(?:\d+-\d+\s*[·.]\s*)?(?:제?\s*\d+\s*장\s*[·.:\-—]?\s*)+/, '').trim();
  var regNo = extractNumericChapterNo(numVal);
  var otherSubj = '';
  if (typeof numVal === 'string' && numVal.indexOf('/') > 0) {
    var candSubj = numVal.split('/')[0].trim();
    if (candSubj && candSubj !== String((CH && CH.subject) || '')) otherSubj = candSubj;
  }
  var prefix = regNo > 0 ? ('제' + regNo + '장. ') : (regNo === 0 ? '개요. ' : '');
  return prefix + (s || ('단원 ' + regNo)) + (otherSubj ? (' (' + otherSubj + ')') : '');
}

function getCourseList() {
  var curNo = (CH && typeof CH.chapterNumber === 'number') ? CH.chapterNumber : -1;
  var isCurRegular = (curNo > 0 && curNo < 90);
  var mySubjName = String(CURRENT_SUBJECT || (CH && CH.subject) || '');
  var matchedTree = null;
  if (Array.isArray(COURSE_TREE) && COURSE_TREE.length) {
    matchedTree = COURSE_TREE.filter(function(t) { return t && t.name === mySubjName; })[0] || (COURSE_TREE.length === 1 ? COURSE_TREE[0] : null);
  }
  var treeChs = (matchedTree && matchedTree.chapters) || [];
  var rawList = [];
  if (treeChs.length) {
    rawList = treeChs.map(function(c) {
      var regNo = extractNumericChapterNo(c.number);
      var isCur = (c.number === CH.chapterNumber);
      return {
        number: c.number,
        regNo: regNo,
        title: cleanCourseChapterTitle(c.number, c.title || ''),
        href: c.fname || c.href || '',
        current: isCur
      };
    });
  } else {
    var nav = SUBJECT_NAV || [];
    rawList = nav.map(function(c) {
      var num = c.number != null ? c.number : c.chapterNumber;
      var regNo = extractNumericChapterNo(num);
      return {
        number: num,
        regNo: regNo,
        title: cleanCourseChapterTitle(num, c.title || c.chapterTitle || ''),
        href: c.href || ('ch' + String(num).padStart(2, '0') + '.html'),
        current: num === CH.chapterNumber
      };
    });
  }
  if (isCurRegular) {
    rawList = rawList.filter(function(item) {
      return item.regNo > 0 && item.regNo < 90;
    });
  }
  return rawList;
}

function getNeighborChapters() {
  var list = getCourseList();
  var idx = -1;
  for (var i = 0; i < list.length; i++) {
    if (list[i].current) { idx = i; break; }
  }
  return {
    list: list,
    prev: idx > 0 ? list[idx - 1] : null,
    next: (idx >= 0 && idx < list.length - 1) ? list[idx + 1] : null
  };
}

function populateCourseTreeDom() {
  var navEl = document.getElementById('courseTree');
  if (!navEl) return;
  var list = getCourseList();
  var secs = getSections();
  var secTreeHtml = secs.length
    ? '<div class="toc-current-secs" aria-label="현재 장 절 목차">' +
        secs.map(function(sec) {
          var cls = APP.activeSecId === sec.id ? ' active' : '';
          return '<button type="button" class="toc-sec-btn' + cls + '" data-toc-sec="' + esc(sec.id) + '" onclick="jumpToSection(\'' + esc(sec.id) + '\')">' +
            '<span class="toc-sec-num">' + esc(sec.num) + '</span>' +
            '<span class="toc-sec-title">' + fmtOne(sec.heading) + '</span>' +
          '</button>';
        }).join('') +
      '</div>'
    : '';
  navEl.innerHTML = list.map(function(item) {
    var cls = item.current ? ' class="current"' : '';
    var linkHtml = '<a href="' + esc(item.href) + '"' + cls + '>' +
      '<span>' + esc(item.title) + '</span>' +
      '<span style="font-size:var(--fs-micro);opacity:0.78;flex-shrink:0;">' + (item.current ? '현재 장' : '이동 →') + '</span>' +
      '</a>';
    return item.current ? (linkHtml + secTreeHtml) : linkHtml;
  }).join('');
  renderMath(navEl);
}

/* paired layout v1. Keep native handlers and the same question / answer data. */
function pairedNav() {
  var bar = document.getElementById('topbar');
  if (!bar) return;
  function set(id, label, title) {
    var x = document.getElementById(id);
    if (!x) return;
    x.textContent = label;
    if (title) { x.title = title; x.setAttribute('aria-label',title); }
  }
  set('backHomeLink','← 과목','전체 과목');
  var toc = document.getElementById('btnOpenToc');
  if (toc) {
    var name = toc.textContent.replace(/^📑\s*/,'').trim();
    set('btnOpenToc',name,name.replace(/▾$/,'').trim()+' 목차');
  }
  set('tbPrevCh','‹');set('tbNextCh','›');
  set('btnOpenSearch','검색','개념·공식 검색 (Ctrl+K 또는 /)');
  set('btnOpenVault','공식·물성표');
  set('srBtnLabel','복습 '+APP.srItems.length,'복습 큐 '+APP.srItems.length+'개');
  set('toTop','↑','맨 위로 올라가기');
  var tabs = Array.from(bar.querySelectorAll('.mode-btn'));
  var labels = {lecture:'강의·이해',training:'문제 훈련',restore:'핵심 복원'};
  tabs.forEach(function(t,i) {
    t.textContent = labels[t.dataset.mode] || t.textContent;
    t.id = 'mode-tab-' + t.dataset.mode;
    t.setAttribute('role','tab');
    if (t.classList.contains('active')) {
      var panel = document.getElementById('chapterMain');
      if (panel) { panel.setAttribute('role','tabpanel'); panel.setAttribute('aria-labelledby',t.id); }
    }
    t.setAttribute('aria-selected',String(t.classList.contains('active')));
    t.setAttribute('aria-controls','chapterMain');
    t.tabIndex = t.classList.contains('active') ? 0 : -1;
    if (!t.dataset.pairedKey) {
      t.dataset.pairedKey = 'yes';
      t.addEventListener('keydown',function(e) {
        var idx = {ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length,Home:0,End:tabs.length-1}[e.key];
        if (idx == null || e.ctrlKey || e.altKey || e.metaKey) return;
        e.preventDefault();e.stopPropagation();tabs[idx].click();tabs[idx].focus({preventScroll:true});
      });
    }
  });
  updateTopbarHeightVar();
  if (!bar.dataset.sizeObserved && typeof ResizeObserver === 'function') {
    bar.dataset.sizeObserved = '1';
    new ResizeObserver(updateTopbarHeightVar).observe(bar);
  }
}
// At medium widths, consecutive choices can take several lines but still
// read better together. Compare the real sizes after math and fonts settle.
function layoutFirstMoves(main, force) {
  if (!main || APP.mode !== 'training') return;
  var width = main.clientWidth;
  if (!force && main._choiceWidth === width) return;
  main._choiceWidth = width;
  var cards = Array.from(main.querySelectorAll('[data-first-move]'));
  cards.forEach(function(card) { card.classList.remove('long-choices', 'wide-prompt'); });
  if (window.innerWidth < 900) return;
  function measure(card) {
    var lines = 0;
    var cuts = Array.from(card.querySelectorAll('.slot-chip,.slot-label,.first-prompt')).some(function(el) {
      var style = getComputedStyle(el);
      var h = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      if (!el.classList.contains('first-prompt')) lines = Math.max(lines, h / (parseFloat(style.lineHeight) || 20));
      return el.scrollWidth > el.clientWidth + 2;
    });
    return { card: card, height: card.offsetHeight, cuts: cuts, long: lines > 2.15 };
  }
  var tall = cards.map(measure).filter(function(x) { return x.cuts || x.long; });
  if (window.innerWidth >= 1121) {
    tall.forEach(function(x) { x.card.classList.add('wide-prompt'); });
    tall = tall.map(function(x) {
      var alt = measure(x.card);
      if (!alt.cuts && (x.cuts || alt.height < x.height)) return Object.assign(alt, { wide: true });
      return x;
    });
  }
  tall.forEach(function(x) { x.card.classList.add('long-choices'); });
  var keepColumns = tall.filter(function(x) {
    return !x.cuts && x.height <= x.card.offsetHeight;
  });
  keepColumns.forEach(function(x) {
    x.card.classList.remove('long-choices');
    x.card.classList.toggle('wide-prompt', !!x.wide);
  });
}

function pairedChoices(main) {
  main.querySelectorAll('.training-ctl-group,.restore-top-bar').forEach(function(g) {
    var label = g.querySelector('.training-ctl-lbl');
    if (label) {
      label.textContent = label.textContent.replace(/:$/,'');
      g.setAttribute('role','group'); g.setAttribute('aria-label',label.textContent);
    }
    g.querySelectorAll('.pill-btn').forEach(function(b) {
      var text = b.textContent.trim();
      var shortLabel = ({
        '🔺+❌ 약점만':'△ / × 약점만','❌ 오답만':'× 오답만',
        '🎯 1문제 집중 데크':'한 문제씩','📋 전체 목록 펼치기':'전체 목록',
        '🖼 그림만 보고 식·산문 떠올리기':'그림만 보기','🧠 그림·식 모두 가리기':'모두 가리기',
        '👁 전체 펼치기':'전체 펼치기','🎯 블라인드 진단 풀기 →':'블라인드 진단 풀기 →'
      })[text] || text;
      if (shortLabel !== text && !b.childElementCount) { b.title = text; b.textContent = shortLabel; b.setAttribute('aria-label', text); }
      if ((b.getAttribute('onclick') || '').indexOf('startBlind') < 0) b.setAttribute('aria-pressed',String(b.classList.contains('active')));
    });
  });
  if (APP.mode === 'training') {
    layoutFirstMoves(main, true);
    if (document.fonts && document.fonts.status === 'loading') {
      document.fonts.ready.then(function() { layoutFirstMoves(main, true); });
    }
    return;
  }
  // Separate the visibility control from the content so links and figure zoom
  // never toggle the card. Restore keyboard focus after the main view is redrawn.
  main.querySelectorAll('.restore-masked .restore-secret,.restore-mode-blank .restore-thumb-col').forEach(function(n) {
    var show = n.classList.contains('peeked');
    var pic = n.classList.contains('restore-thumb-col');
    var row = n.closest('.restore-beat-row');
    var section = n.closest('.restore-sec-card');
    var key = n.getAttribute('data-peek-key');
    if (!key) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'restore-peek-button';
    button.setAttribute('aria-expanded', String(show));
    var verb = show ? '가리기' : '확인하기';
    button.textContent = (pic ? '그림 ' : '내용 ') + verb;
    // Identify the section and cue without disclosing the masked answer.
    var position = section.getAttribute('data-section-num') + ' ' + row.firstElementChild.textContent;
    button.setAttribute('aria-label', button.textContent + ' (' + position + ')');
    var targets = Array.from(n.children).map(function(part, index) {
      if (!part.id) part.id = 'restore-part-' + key + '-' + index;
      return part.id;
    });
    if (targets.length) button.setAttribute('aria-controls', targets.join(' '));
    button.addEventListener('click',function() {
      toggleRestorePeek(key);
      var group = Array.from(main.querySelectorAll('[data-peek-key]')).find(function(el){
        return el.getAttribute('data-peek-key') === key;
      });
      var target = group && group.querySelector('.restore-peek-button');
      if (target) target.focus({preventScroll:true});
    });
    n.appendChild(button);
  });
}

function renderTopControls() {
  Array.prototype.forEach.call(document.querySelectorAll('#modeBar .mode-btn'), function(b) {
    b.classList.toggle('active', b.getAttribute('data-mode') === APP.mode);
  });
  var nb = getNeighborChapters();
  var prevEl = document.getElementById('tbPrevCh');
  if (prevEl) {
    if (nb.prev) {
      prevEl.href = nb.prev.href;
      prevEl.title = '이전 장: ' + nb.prev.title;
      prevEl.setAttribute('aria-label', '이전 장: ' + nb.prev.title);
      prevEl.hidden = false;
    } else {
      prevEl.removeAttribute('href');
      prevEl.hidden = true;
    }
  }
  var nextEl = document.getElementById('tbNextCh');
  if (nextEl) {
    if (nb.next) {
      nextEl.href = nb.next.href;
      nextEl.title = '다음 장: ' + nb.next.title;
      nextEl.setAttribute('aria-label', '다음 장: ' + nb.next.title);
      nextEl.hidden = false;
    } else {
      nextEl.removeAttribute('href');
      nextEl.hidden = true;
    }
  }
  var main = document.getElementById('chapterMain');
  if (main) {
    main.setAttribute('data-page', APP.mode === 'training' ? 'problems' : (APP.mode === 'restore' ? 'summary' : 'theory'));
  }
  pairedNav();
}

function renderHeroSection() {
  var hero = document.getElementById('heroSection');
  if (!hero) return;
  if (APP.mode !== 'lecture' && !APP.auditExpandAll) {
    hero.hidden = true;
    hero.innerHTML = '';
    return;
  }
  hero.hidden = false;
  var ci = (CH && CH.chapterIntro) || {};
  var summaryText = (CH && CH.summary) || ci.summary || '';
  var introRows = [];
  var addIntroRow = function(lbl, val) {
    if (!val) return;
    introRows.push(
      '<div class="ch-intro-row">' +
        '<span class="ch-intro-k">' + lbl + '<span class="ch-intro-sep">: </span></span>' +
        '<div class="ch-intro-v">' + fmtOne(val) + '</div>' +
      '</div>'
    );
  };
  addIntroRow('핵심 질문', ci.question || '');
  addIntroRow('선수 연결', ci.prerequisite || ci.prereq || '');
  addIntroRow('다음 연결', ci.nextLink || ci.next || '');
  var prereqs = (CH && (CH.prereqMap || CH.reviewPrerequisites)) || [];
  if (Array.isArray(prereqs.back)) {
    var addUnitLinks = function(title, items) {
      if (!Array.isArray(items)) return;
      var links = items.filter(function(pr) {
        return pr && pr.label && /^\.\.\/[^/\\?#]+\/ch[\w-]+\.html$/.test(pr.href);
      }).slice(0, 4).map(function(pr) {
        return '<a href="' + esc(pr.href) + '">' + esc(pr.label) + '</a>';
      });
      if (links.length) introRows.push(
        '<div class="ch-intro-row"><span class="ch-intro-k">' + esc(title) + '<span class="ch-intro-sep">: </span></span>' +
        '<div class="ch-intro-v">' + links.join(', ') + '</div></div>'
      );
    };
    addUnitLinks('관련 앞 단원', prereqs.back);
    addUnitLinks('같은 학기 참고', prereqs.related);
  } else if (Array.isArray(prereqs) && prereqs.length) {
    var prLabels = prereqs.slice(0, 4).map(function(pr) {
      if (!pr) return '';
      return typeof pr === 'string' ? pr : (pr.title || pr.label || pr.topic || pr.from || '');
    }).filter(Boolean);
    if (prLabels.length) addIntroRow('선수 단원', prLabels.join(', '));
  }
  // 상단 고정바에 이미 과목·장 번호가 떠 있으므로 hero-kicker에서는 되풀이하지 않고 학기만 표시하며 우측 통계 칩을 걷어낸다(명세 19-1).
  var semLabel = String((CH && CH.semesterLabel) || '').trim();
  hero.innerHTML =
    '<div class="hero-head">' +
      (semLabel ? '<div class="hero-kicker">' + esc(semLabel) + '</div>' : '') +
      '<h1 class="hero-title">' + fmtOne(CH.chapterTitle || '') + '</h1>' +
      (summaryText ? '<div class="hero-summary">' + fmtOne(summaryText) + '</div>' : '') +
      (introRows.length ? '<div class="ch-intro">' + introRows.join('') + '</div>' : '') +
    '</div>';
  renderMath(hero);
}

function closeSecDropdown() {
  var menu = document.getElementById('secDropMenu');
  var btn = document.getElementById('secDropBtn');
  if (menu) {
    menu.hidden = true;
    menu.style.left = '';
    menu.style.right = '';
  }
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function openSecDropdown() {
  var menu = document.getElementById('secDropMenu');
  var btn = document.getElementById('secDropBtn');
  if (!menu || !btn) return;
  menu.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  menu.style.left = '0px';
  menu.style.right = 'auto';
  var rect = menu.getBoundingClientRect();
  var vw = window.innerWidth || document.documentElement.clientWidth || 1280;
  if (rect.right > vw - 8) {
    var shift = Math.ceil(rect.right - (vw - 8));
    menu.style.left = Math.max(-rect.left + 8, -shift) + 'px';
  }
}

function toggleSecDropdown() {
  var menu = document.getElementById('secDropMenu');
  if (!menu) return;
  if (menu.hidden) openSecDropdown();
  else closeSecDropdown();
}

function renderSectionNavStrip() {
  var wrap = document.getElementById('secDropWrap');
  var menu = document.getElementById('secDropMenu');
  var secs = getSections();
  if (!secs.length) {
    if (wrap) wrap.hidden = true;
    return;
  }
  if (wrap) wrap.hidden = false;
  if (!APP.activeSecId || !secs.some(function(s) { return s.id === APP.activeSecId; })) {
    APP.activeSecId = secs[0] ? secs[0].id : null;
  }
  if (menu) {
    menu.innerHTML = secs.map(function(sec) {
      var act = APP.activeSecId === sec.id;
      return '<button type="button" class="sec-drop-item' + (act ? ' active' : '') + '" role="option" aria-selected="' + (act ? 'true' : 'false') + '" data-sec-drop="' + esc(sec.id) + '" onclick="selectSectionFromDrop(\'' + esc(sec.id) + '\')">' +
        '<span class="sec-drop-num">' + esc(sec.num) + '</span>' +
        '<span class="sec-drop-title">' + fmtOne(sec.heading) + '</span>' +
      '</button>';
    }).join('');
    renderMath(menu);
  }
  updateActiveSectionPill(APP.activeSecId);
}

function updateActiveSectionPill(secId) {
  if (!secId) return;
  APP.activeSecId = secId;
  var secs = getSections();
  var curSec = null;
  for (var i = 0; i < secs.length; i++) {
    if (secs[i].id === secId) { curSec = secs[i]; break; }
  }
  var lbl = document.getElementById('secDropLabel');
  if (lbl && curSec) {
    lbl.innerHTML = esc(curSec.num) + ' · ' + fmtOne(curSec.heading);
    renderMath(lbl);
  }
  Array.prototype.forEach.call(document.querySelectorAll('#secDropMenu [data-sec-drop]'), function(btn) {
    var on = btn.getAttribute('data-sec-drop') === secId;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  Array.prototype.forEach.call(document.querySelectorAll('#courseTree [data-toc-sec]'), function(btn) {
    btn.classList.toggle('active', btn.getAttribute('data-toc-sec') === secId);
  });
}

function setActiveSection(secId) {
  updateActiveSectionPill(secId);
}

function selectSectionFromDrop(secId) {
  closeSecDropdown();
  jumpToSection(secId);
}

function v26VisibleTopY() {
  var tb = document.getElementById('topbar');
  var y = tb ? tb.getBoundingClientRect().bottom : 58;
  if (!isFinite(y) || y < 20) y = tb ? (tb.offsetHeight || 58) : 58;
  var crumb = document.getElementById('returnCrumbBar');
  if (crumb && crumb.offsetParent !== null) {
    var cr = crumb.getBoundingClientRect();
    if (cr.height > 0 && cr.bottom > y) y = cr.bottom;
  }
  return Math.round(y);
}

// Per-tab scroll position capture & restore (leaf-first anchor + sub-element + width-aware clamp)
function captureCurrentTabScroll() {
  var visTop = v26VisibleTopY();
  var topBase = visTop + 8;
  var vh = window.innerHeight || 900;
  var readLineY = visTop + (vh - visTop) * 0.35;
  var anchorId = '';
  var offsetY = 0;
  var subSelector = '';

  // 1. In training mode, prefer the most recently graded/interacted card if still visible,
  //    anchoring to its action bar so collapsing details/prompts above never occludes buttons.
  if (APP.mode === 'training') {
    if (APP.deckView === 'deck') {
      var dk = document.getElementById('blindFocusDeck');
      if (dk) {
        var dr = dk.getBoundingClientRect();
        if (dr.bottom > visTop && dr.top < vh) {
          anchorId = 'blindFocusDeck';
          offsetY = Math.round(dr.top - topBase);
        }
      }
    }
    if (!anchorId && APP.lastGradedCardId) {
      var lastCard = document.getElementById(APP.lastGradedCardId);
      if (lastCard) {
        var bar = lastCard.querySelector('.prob-action-bar') || lastCard;
        var br = bar.getBoundingClientRect();
        if (br.height > 0 && br.bottom > visTop && br.top < vh) {
          anchorId = lastCard.id;
          subSelector = lastCard.querySelector('.prob-action-bar') ? '.prob-action-bar' : '';
          offsetY = Math.round(br.top - topBase);
        }
      }
    }
  }

  // 2. Leaf-first candidate matching (never let ancestor .sec-block / .train-sec-block shadow leaf cards)
  if (!anchorId) {
    var leafSel = APP.mode === 'lecture'
      ? '.beat-card[id], .worked-card[id]'
      : (APP.mode === 'training'
        ? '.worked-card[id]:not(#presolvedWorkbench), .presolved-item-card[id], #blindFocusDeck'
        : '.restore-beat-row[id], .restore-sec-card[id]');
    var leaves = document.querySelectorAll(leafSel);
    var bestEl = null, bestDist = Infinity;
    for (var i = 0; i < leaves.length; i++) {
      var el = leaves[i];
      if (!el.id) continue;
      var r = el.getBoundingClientRect();
      if (r.height <= 0 || r.bottom <= visTop || r.top >= vh) continue;
      var mid = r.top <= readLineY && r.bottom >= readLineY ? 0 : Math.min(Math.abs(r.top - readLineY), Math.abs(r.bottom - readLineY));
      if (mid < bestDist) {
        bestDist = mid;
        bestEl = el;
      }
    }
    if (bestEl) {
      anchorId = bestEl.id;
      var barEl = APP.mode === 'training' ? bestEl.querySelector('.prob-action-bar') : null;
      var barBox = barEl ? barEl.getBoundingClientRect() : null;
      if (barBox && barBox.height > 0 && barBox.top >= visTop && barBox.bottom <= vh) {
        subSelector = '.prob-action-bar';
        offsetY = Math.round(barBox.top - topBase);
      } else {
        offsetY = Math.round(bestEl.getBoundingClientRect().top - topBase);
      }
    }
  }

  // 3. Section-level fallback if no leaf card matched
  if (!anchorId) {
    var containers = document.querySelectorAll('.sec-block[id], .train-sec-block[id], .restore-sec-card[id], #blindFocusDeck');
    for (var ci = 0; ci < containers.length; ci++) {
      var cel = containers[ci];
      if (!cel.id) continue;
      var cr = cel.getBoundingClientRect();
      if (cr.bottom > visTop) {
        anchorId = cel.id;
        offsetY = Math.round(cr.top - topBase);
        break;
      }
    }
  }

  APP.tabScroll[APP.mode] = {
    anchorId: anchorId,
    subSelector: subSelector,
    offsetY: offsetY,
    vpWide: (window.innerWidth || 1280) >= 980,
    scrollY: Math.round(window.scrollY || document.documentElement.scrollTop || 0)
  };
}

function restoreCurrentTabScroll() {
  var saved = APP.tabScroll && APP.tabScroll[APP.mode];
  if (!saved) {
    window.scrollTo(0, 0);
    return;
  }
  var visTop = v26VisibleTopY();
  var topBase = visTop + 8;
  var vh = window.innerHeight || 900;
  var nowWide = (window.innerWidth || 1280) >= 980;
  var widthFlipped = saved.vpWide !== undefined && saved.vpWide !== nowWide;

  if (saved.anchorId) {
    var el = document.getElementById(saved.anchorId);
    if (el) {
      var subEl = (saved.subSelector && el.querySelector(saved.subSelector)) || el;
      var desiredOff = typeof saved.offsetY === 'number' ? saved.offsetY : 0;
      if (widthFlipped) {
        desiredOff = Math.max(0, Math.min(desiredOff, Math.max(0, vh - topBase - 110)));
      }
      var targetY = Math.max(0, window.scrollY + subEl.getBoundingClientRect().top - topBase - desiredOff);
      window.scrollTo(0, targetY);
      // Occlusion guard: ensure the active action bar / grading strip is never hidden behind sticky topbar
      if (APP.mode === 'training') {
        var guardBar = el.querySelector('.prob-action-bar') || subEl;
        var gr = guardBar ? guardBar.getBoundingClientRect() : null;
        if (gr && gr.height > 0 && gr.top < visTop + 4) {
          var adjY = Math.max(0, window.scrollY + gr.top - (visTop + 14));
          window.scrollTo(0, adjY);
        }
      }
      return;
    }
  }
  if (APP.mode === 'training' && APP.deckView === 'deck') {
    var dk = document.getElementById('blindFocusDeck');
    if (dk) { snapToElementInstant(dk); return; }
  }
  if (typeof saved.scrollY === 'number' && saved.scrollY > 0) {
    window.scrollTo(0, saved.scrollY);
  } else {
    window.scrollTo(0, 0);
  }
}

function snapToElementInstant(el) {
  if (!el) return;
  var topH = v26VisibleTopY() + 10;
  var y = Math.max(0, window.scrollY + el.getBoundingClientRect().top - topH);
  window.scrollTo(0, y);
}

function v26ClearSaveScrollTimer() {
  if (APP.saveScrollTimer) {
    clearTimeout(APP.saveScrollTimer);
    APP.saveScrollTimer = null;
  }
}

function jumpToSection(secId) {
  v26ClearSaveScrollTimer();
  closeDrawer();
  closeSecDropdown();
  captureCurrentTabScroll();
  updateActiveSectionPill(secId);
  saveV26ViewState();
  var targetId = APP.mode === 'training' ? ('trainsec-' + secId) : (APP.mode === 'restore' ? ('restore-' + secId) : ('theory-' + secId));
  var el = document.getElementById(targetId);
  if (!el && APP.mode === 'training') {
    el = document.getElementById('presolvedWorkbench') || document.getElementById('blindFocusDeck');
  }
  if (el) snapToElementInstant(el);
}

function jumpToSectionTraining(secId) {
  v26ClearSaveScrollTimer();
  captureCurrentTabScroll();
  if (APP.returnState && APP.returnState.local) {
    APP.returnState = null;
    renderReturnCrumb();
  }
  APP.activeSecId = secId;
  APP.mode = 'training';
  syncModeUrlHash('training');
  saveV26ViewState();
  renderMain();
  var el = document.getElementById('trainsec-' + secId);
  if (el) v26FlashAndScroll(el);
  else window.scrollTo(0, 0);
}

function jumpToSectionTheory(secId) {
  v26ClearSaveScrollTimer();
  captureCurrentTabScroll();
  if (APP.returnState && APP.returnState.local) {
    APP.returnState = null;
    renderReturnCrumb();
  }
  APP.activeSecId = secId;
  APP.mode = 'lecture';
  syncModeUrlHash('lecture');
  saveV26ViewState();
  renderMain();
  var el = document.getElementById('theory-' + secId);
  if (el) v26FlashAndScroll(el);
  else window.scrollTo(0, 0);
}

function syncModeUrlHash(nextMode) {
  try {
    var targetHash = nextMode === 'training' ? '#training' : (nextMode === 'restore' ? '#restore' : '');
    var curHash = location.hash || '';
    if (curHash !== targetHash) {
      history.replaceState(null, '', location.pathname + location.search + targetHash);
    }
  } catch (e) {}
}

function switchModeRestoreTab(nextMode) {
  v26ClearSaveScrollTimer();
  if (nextMode === APP.mode) {
    syncModeUrlHash(nextMode);
    return;
  }
  var fromSection = APP.activeSecId;
  var firstVisit = !(APP.tabScroll && APP.tabScroll[nextMode]);
  captureCurrentTabScroll();
  APP.mode = nextMode;
  syncModeUrlHash(nextMode);
  saveV26ViewState();
  renderMain();
  // 처음 여는 모드만 읽던 절을 따른다. 재방문은 각 모드의 읽던 위치를 우선한다.
  var ids = { lecture: 'theory-', training: 'trainsec-', restore: 'restore-' };
  var target = firstVisit && fromSection && fromSection !== (getSections()[0] || {}).id &&
    document.getElementById(ids[nextMode] + fromSection);
  if (target) snapToElementInstant(target);
  else restoreCurrentTabScroll();
  syncActiveBeatOnScroll();
}

function switchModeKeepSection(nextMode) {
  switchModeRestoreTab(nextMode);
}

function jumpToChapterDiagnosticDeck() {
  captureCurrentTabScroll();
  if (APP.mode !== 'training') {
    APP.mode = 'training';
    syncModeUrlHash('training');
  }
  if (APP.deckView !== 'deck') {
    APP.deckView = 'deck';
    saveV26ViewState();
    renderMain();
  }
  var dk = document.getElementById('blindFocusDeck') ||
    document.getElementById('presolvedWorkbench') ||
    document.getElementById('assessments');
  if (dk) v26FlashAndScroll(dk);
}

function startBlindDiagnosticFromRestore() {
  captureCurrentTabScroll();
  APP.mode = 'training';
  APP.deckView = 'deck';
  APP.passMode = 'core';
  APP.redoFilter = 'all';
  APP.deckIdx = 0;
  APP.deckOrder = [];
  APP.deckRevealed = {};
  APP.deckHintOpen = {};
  buildBlindDeckEntries(buildPresolvedDataset());
  syncModeUrlHash('training');
  saveV26ViewState();
  renderMain();
  var dk = document.getElementById('blindFocusDeck');
  if (dk) v26FlashAndScroll(dk);
  else window.scrollTo(0, 0);
}

// Stage Drivers: eq-stepper, causal-board, widget, svg + Semantic Layer Focus & Dim
function v26AssetMatchesFocusLayers(asset, st) {
  if (!asset || !st || st.dimOthers === false) return false;
  if (!Array.isArray(st.focusLayers) || !st.focusLayers.length) return false;
  var d = asset.diagram || asset;
  var svgStr = String((d && d.svg) || asset.svg || '');
  if (!svgStr) return false;
  var re = /\bdata-layer=(["'])([^"']+)\1/g, m;
  var matched = false, dimmed = false;
  while ((m = re.exec(svgStr)) !== null) {
    if (st.focusLayers.indexOf(m[2]) >= 0) matched = true;
    else dimmed = true;
  }
  return matched && dimmed;
}

function applyStageLayerFocus(stageEl, secId) {
  if (!stageEl) return;
  var st = APP.secStage[secId];
  if (!st) return;
  var tensileEl = stageEl.querySelector('[data-tensile-sync]');
  if (tensileEl && typeof window.setTensileSyncPreset === 'function') {
    var preset = st.widgetPreset || (Array.isArray(st.focusLayers) && st.focusLayers.length ? st.focusLayers[0] : null);
    if (preset) {
      try { window.setTensileSyncPreset(tensileEl, preset); } catch (e) {}
    }
  }
  var wgHost = stageEl.querySelector('.wg-host');
  if (wgHost && st.widgetPreset && typeof window.setWidgetPreset === 'function') {
    try { window.setWidgetPreset(wgHost, st.widgetPreset); } catch (e) {}
  }
  var svg = stageEl.querySelector('.diagram-box svg:not(.katex *), svg.stage-svg');
  var barHost = stageEl.querySelector('.stage-focus-bar-host');
  var hasDimConfig = Array.isArray(st.focusLayers) && st.focusLayers.length > 0 && st.dimOthers !== false;
  var matchedAny = false;
  var dimmedAny = false;
  if (svg) {
    var layerNodes = svg.querySelectorAll('[data-layer]');
    if (layerNodes.length && hasDimConfig) {
      Array.prototype.forEach.call(layerNodes, function(node) {
        if (st.focusLayers.indexOf(node.getAttribute('data-layer') || '') >= 0) matchedAny = true;
        else dimmedAny = true;
      });
    }
    var canDim = matchedAny && dimmedAny;
    var applyDim = canDim && !st.showAllLayers;
    svg.classList.toggle('stage-svg-dimmed', applyDim);
    Array.prototype.forEach.call(layerNodes, function(node) {
      var lName = node.getAttribute('data-layer') || '';
      var isHit = applyDim && st.focusLayers.indexOf(lName) >= 0;
      node.classList.toggle('layer-focus', isHit);
    });
    // §6-1: Ensure no legacy spotlight inline dimming leaves groups stuck at reduced opacity
    if (!applyDim) {
      Array.prototype.forEach.call(svg.querySelectorAll('[id][style*="opacity"]'), function(gNode) {
        if (!gNode.hasAttribute('data-math-source') && !gNode.closest('[data-root-owner]')) {
          gNode.style.opacity = '';
          gNode.style.visibility = '';
        }
      });
    }
    if (barHost) {
      barHost.innerHTML = renderStageFocusBarHtml(secId, st, canDim);
      if (barHost.innerHTML) renderMath(barHost);
    }
  } else if (barHost) {
    barHost.innerHTML = '';
  }
}

function toggleStageAllLayers(secId) {
  var st = APP.secStage[secId];
  if (!st) return;
  mutateStage(secId, { showAllLayers: !st.showAllLayers }, true);
}

function mutateStage(secId, patch, isUserAction) {
  var st = APP.secStage[secId];
  if (!st) return;
  var prevAsset = st.activeAsset;
  var prevStep = st.step;
  var prevGate = st.gate;
  var prevAll = st.showAllLayers;
  var prevPin = st.pinned;
  var prevFocusSig = JSON.stringify(st.focusLayers || []) + '|' + (st.widgetPreset || '') + '|' + (st.dimOthers ? '1' : '0') + '|' + (st.focusNote || '');

  Object.keys(patch).forEach(function(k) { st[k] = patch[k]; });
  if (isUserAction && patch.activeAsset && patch.pinned === undefined) {
    st.pinned = true;
  }

  var nextFocusSig = JSON.stringify(st.focusLayers || []) + '|' + (st.widgetPreset || '') + '|' + (st.dimOthers ? '1' : '0') + '|' + (st.focusNote || '');
  var assetChanged = st.activeAsset !== prevAsset || st.step !== prevStep || st.gate !== prevGate || st.pinned !== prevPin;

  var stageEl = document.getElementById('stage-' + secId);
  var sec = getSections().filter(function(s) { return s.id === secId; })[0];
  if (!stageEl || !sec) return;

  // Fast path: same asset, only focusLayers/focusNote/showAllLayers changed -> update CSS classes & focus bar without destroying SVG DOM
  if (!assetChanged && (nextFocusSig !== prevFocusSig || st.showAllLayers !== prevAll)) {
    applyStageLayerFocus(stageEl, secId);
    return;
  }

  if (!assetChanged && nextFocusSig === prevFocusSig && st.showAllLayers === prevAll) return;

  stageEl.innerHTML = buildSectionStageInner(sec);
  renderMath(stageEl);
  if (typeof initWidgetPlay === 'function') initWidgetPlay(stageEl);
  if (typeof initMotionBoxes === 'function') initMotionBoxes(stageEl);
  if (typeof paintGivenChips === 'function') paintGivenChips(stageEl);
  if (typeof paintTextBacks === 'function') paintTextBacks(stageEl);
  if (typeof applyAdaptiveSvgSizing === 'function') applyAdaptiveSvgSizing(stageEl);
  applyStageLayerFocus(stageEl, secId);
  if (typeof v26EnhanceSvgA11y === 'function') v26EnhanceSvgA11y(stageEl);
}

function renderStageFocusBarHtml(secId, st, matchedAny) {
  var canDim = !!(st && st.dimOthers !== false && Array.isArray(st.focusLayers) && st.focusLayers.length > 0 && matchedAny);
  if (!canDim) return '';
  return '<div class="stage-focus-bar">' +
    '<button type="button" class="pill-btn' + (st.showAllLayers ? ' active' : '') + '" onclick="toggleStageAllLayers(\'' + esc(secId) + '\')">' +
      (st.showAllLayers ? '포커스 강조로 돌아가기' : '전체 레이어 보기') + '</button>' +
  '</div>';
}

function buildSectionStageInner(sec) {
  var assetMap = getStageAssetMap();
  var ids = getSectionAssetIds(sec, assetMap);
  var st = APP.secStage[sec.id] || {};
  if (!st.activeAsset || !assetMap[st.activeAsset]) st.activeAsset = ids[0] || null;
  var activeAssetObj = assetMap[st.activeAsset];
  var activeTabLabel = '';

  var topBarHtml = '';
  if (ids.length >= 2) {
    var tabsHtml = ids.map(function(id, idx) {
      var a = assetMap[id];
      var lbl = a.tabLabel || v26MakeShortTabLabel(a.title, '도판 ' + (idx + 1));
      var act = st.activeAsset === id;
      if (act) activeTabLabel = lbl;
      return '<button type="button" class="stage-tab' + (act ? ' active' : '') + '" onclick="mutateStage(\'' + esc(sec.id) + '\',{activeAsset:\'' + esc(id) + '\',pinned:true},true)">' +
        fmtOne(lbl) + '</button>';
    }).join('');
    var beatSigs = {};
    (sec.beats || []).forEach(function(b) {
      var ss = (b && b.stageState) || {};
      var sig = String(ss.assetId || ss.activeAsset || ss.asset || sec.defaultAsset || ids[0] || '') + '|' +
        String(ss.step != null ? ss.step : '') + '|' +
        String(ss.gate != null ? ss.gate : '') + '|' +
        String(ss.widgetPreset || '') + '|' +
        JSON.stringify(ss.focusLayers || []);
      beatSigs[sig] = true;
    });
    var hasScrollSync = Object.keys(beatSigs).length >= 2;
    if (!hasScrollSync && (sec.beats || []).length >= 2 && activeAssetObj && (activeAssetObj.driver === 'eq-stepper' || activeAssetObj.driver === 'causal-board')) {
      var sArr = activeAssetObj.driver === 'eq-stepper' ? (activeAssetObj.steps || []) : (activeAssetObj.states || []);
      if (sArr.length >= 2) hasScrollSync = true;
    }
    var pinCls = st.pinned ? ' pinned' : '';
    var pinTxt = st.pinned ? '📌 도판 고정됨' : '📌 스크롤 연동';
    topBarHtml = '<div class="stage-top">' +
      '<div class="stage-tabs">' + tabsHtml + '</div>' +
      (hasScrollSync
        ? '<div class="stage-meta-right">' +
            '<button type="button" class="pin-btn' + pinCls + '" onclick="mutateStage(\'' + esc(sec.id) + '\',{pinned:' + (!st.pinned) + '},true)">' + pinTxt + '</button>' +
          '</div>'
        : '') +
    '</div>';
  }

  var matchedInitial = v26AssetMatchesFocusLayers(activeAssetObj, st);
  return topBarHtml +
    '<div class="stage-body">' +
      renderStageBodyHtml(sec, activeAssetObj, st, activeTabLabel) +
      '<div class="stage-focus-bar-host">' + renderStageFocusBarHtml(sec.id, st, matchedInitial) + '</div>' +
    '</div>';
}

function renderStageBodyHtml(sec, asset, st, activeTabLabel) {
  if (!asset) {
    return '<div class="eq-box"><div style="font-size:var(--fs-small);color:var(--ink);">' + fmtOne(sec.heading) + ' 핵심 구조</div></div>';
  }

  if (asset.driver === 'eq-stepper') {
    var steps = asset.steps || [];
    var sIdx = Math.min(Math.max(0, Number(st.step) || 0), Math.max(0, steps.length - 1));
    var stepObj = steps[sIdx] || { chunks: [], note: '' };
    var showEqTitle = asset.title && (!activeTabLabel || !v26TextsOverlap(activeTabLabel, asset.title));
    var gatesHtml = '';
    if (Array.isArray(asset.gates) && asset.gates.length) {
      var gIdx = 0;
      for (var gi = 0; gi < asset.gates.length; gi++) {
        if (asset.gates[gi].id === st.gate || gi === st.gate) { gIdx = gi; break; }
      }
      var gateObj = asset.gates[gIdx] || asset.gates[0];
      gatesHtml = '<div class="eq-box" style="margin-top:10px;">' +
        '<div style="font-size:var(--fs-small);font-weight:800;color:var(--ink-soft);margin-bottom:6px;">' + fmtOne(asset.gatesTitle || '경계·조건별 판별기') + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;">' +
          asset.gates.map(function(g, idx) {
            var act = idx === gIdx ? ' active' : '';
            return '<button type="button" class="pill-btn' + act + '" onclick="mutateStage(\'' + esc(sec.id) + '\',{gate:' + idx + '},true)">' + fmtOne(g.label) + '</button>';
          }).join('') +
        '</div>' +
        '<div style="background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:9px 11px;font-size:var(--fs-body);color:var(--ink);">' +
          '<div style="font-weight:700;color:var(--tok-p);">' + fmtOne(gateObj.eq || '') + '</div>' +
          '<div style="margin-top:4px;font-weight:700;color:var(--tok-ym);">' + fmtOne(gateObj.verdict || '') + '</div>' +
        '</div>' +
      '</div>';
    }
    return '<div class="eq-box">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">' +
        (showEqTitle ? '<span style="font-size:var(--fs-small);font-weight:800;color:var(--ink-soft);">' + fmtOne(asset.title) + '</span>' : '<span></span>') +
        '<div style="display:flex;gap:4px;flex-wrap:wrap;">' +
          steps.map(function(s, idx) {
            var act = idx === sIdx ? ' active' : '';
            return '<button type="button" class="pill-btn' + act + '" onclick="mutateStage(\'' + esc(sec.id) + '\',{step:' + idx + '},true)">' + fmtOne(s.btn || ('단계 ' + (idx + 1))) + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      renderEqChunks(stepObj.chunks || []) +
      (stepObj.note ? '<div style="font-size:var(--fs-body);color:var(--ink);background:var(--paper);padding:8px 10px;border-radius:7px;border:1px solid var(--line);margin-top:6px;">' + fmtOne(stepObj.note) + '</div>' : '') +
      (asset.svg ? '<div class="diagram-box" style="margin-top:8px;">' + asset.svg + '</div>' : '') +
    '</div>' + gatesHtml;
  }

  if (asset.driver === 'causal-board') {
    var states = asset.states || [];
    var cIdx = Math.min(Math.max(0, Number(st.step) || 0), Math.max(0, states.length - 1));
    var cur = states[cIdx] || {};
    var showCausalTitle = asset.title && (!activeTabLabel || !v26TextsOverlap(activeTabLabel, asset.title));
    var hasAnyFormula = states.some(function(s) {
      return s && s.chunks && flattenChunkList(s.chunks).length > 0;
    });
    var hasAnyStateSvg = states.some(function(s) { return s && !!s.svg; });
    // §3-3: Formula-less causal-board renders all rows as a compact 1-glance comparison stack
    if (!hasAnyFormula && !hasAnyStateSvg && states.length >= 2) {
      var rowsHtml = states.map(function(s, idx) {
        var actCls = idx === cIdx ? ' active' : '';
        return '<div class="causal-stack-row' + actCls + '" onclick="mutateStage(\'' + esc(sec.id) + '\',{step:' + idx + '},true)">' +
          '<div class="causal-stack-head">' + fmtOne(s.btn || ('상태 ' + (idx + 1))) + '</div>' +
          (s.chain ? '<div class="causal-stack-chain">' + fmtOne(s.chain) + '</div>' : '') +
          (s.note ? '<div class="causal-stack-note">' + fmtOne(s.note) + '</div>' : '') +
        '</div>';
      }).join('');
      return '<div class="eq-box">' +
        (showCausalTitle ? '<div style="font-size:var(--fs-small);font-weight:800;color:var(--ink-soft);margin-bottom:8px;">' + fmtOne(asset.title) + '</div>' : '') +
        (asset.svg ? '<div class="diagram-box" style="margin-bottom:8px;">' + asset.svg + '</div>' : '') +
        '<div class="causal-stack">' + rowsHtml + '</div>' +
      '</div>';
    }
    return '<div class="eq-box">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">' +
        (showCausalTitle ? '<span style="font-size:var(--fs-small);font-weight:800;color:var(--ink-soft);">' + fmtOne(asset.title) + '</span>' : '<span></span>') +
        '<div style="display:flex;gap:4px;flex-wrap:wrap;">' +
          states.map(function(s, idx) {
            var act = idx === cIdx ? ' active' : '';
            return '<button type="button" class="pill-btn' + act + '" onclick="mutateStage(\'' + esc(sec.id) + '\',{step:' + idx + '},true)">' + fmtOne(s.btn || ('상태 ' + (idx + 1))) + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      (cur.svg || asset.svg ? '<div class="diagram-box" style="margin-bottom:8px;">' + (cur.svg || asset.svg) + '</div>' : '') +
      (cur.chain ? '<div style="padding:8px 10px;background:var(--paper);border-left:3.5px solid var(--accent);border-radius:6px;font-size:var(--fs-body);color:var(--ink);font-weight:700;margin-bottom:6px;">' + fmtOne(cur.chain) + '</div>' : '') +
      (cur.chunks ? renderEqChunks(cur.chunks) : '') +
      (cur.note ? '<div style="font-size:var(--fs-body);color:var(--ink);background:var(--paper);padding:8px 10px;border-radius:7px;border:1px solid var(--line);">' + fmtOne(cur.note) + '</div>' : '') +
    '</div>';
  }

  if (asset.driver === 'widget' && asset.diagram && asset.diagram.widget && typeof renderWidget === 'function') {
    var wgHtml = renderWidget(asset.diagram);
    if (activeTabLabel && asset.diagram.title && v26TextsOverlap(activeTabLabel, asset.diagram.title)) {
      wgHtml = wgHtml.replace(/<div class="diagram-kind">[\s\S]*?<\/div>/, '');
    }
    return wgHtml;
  }

  var d = asset.diagram || asset;
  var svgHtml = d.svg || asset.svg || '';
  var titleStr = d.title || '';
  var zoomCap = v26ConciseZoomCaption(d.caption || asset.caption || '', titleStr || activeTabLabel || '');
  var dupWithTab = !!(activeTabLabel && titleStr && v26TextsOverlap(activeTabLabel, titleStr));
  var dupWithSvg = !!(titleStr && v26SvgHasTopTitle(svgHtml, titleStr));
  var showTitle = titleStr && !dupWithTab && !dupWithSvg;
  svgHtml = v26StripDupSvgTopTitle(svgHtml, [activeTabLabel, sec && sec.heading]);
  return '<div id="' + esc(d.id || asset.id || '') + '" class="diagram-box"' + (zoomCap ? ' data-zoom-caption="' + esc(zoomCap) + '"' : '') + (d.revealMode ? ' data-reveal-mode="' + esc(d.revealMode) + '"' : '') + '>' +
    (showTitle ? '<div class="diagram-kind">' + fmtOne(titleStr) + '</div>' : '') +
    svgHtml +
    revealBar(d) +
    (typeof motionBar === 'function' ? motionBar(d) : '') +
  '</div>';
}

function buildBeatCardHtml(sec, b, idx) {
  var rigorHtml = '';
  if (b.rigor) {
    rigorHtml = '<div class="rigor-box">' +
      '<div class="rigor-title">📐 ' + fmtOne(b.rigor.title || '성립 조건 및 핵심 정리') + '</div>' +
      (b.rigor.chunks ? renderEqChunks(b.rigor.chunks) : '') +
      ((b.rigor.items && b.rigor.items.length) ? '<ul class="rigor-list">' + b.rigor.items.map(function(it) {
        return '<li>' + fmtOne(it) + '</li>';
      }).join('') + '</ul>' : '') +
    '</div>';
  }
  var cleanProse = v26StripDuplicateLead(b.prose || '', b.anchor || '');
  var isAct = (APP.activeBeatBySec[sec.id] || 0) === idx;
  return '<article class="beat-card' + (isAct ? ' active' : '') + '" id="beat-' + esc(sec.id) + '-' + idx + '" data-sec-id="' + esc(sec.id) + '" data-beat-idx="' + idx + '" onclick="selectBeatImmediate(\'' + esc(sec.id) + '\',' + idx + ')">' +
    '<div class="beat-top"><span>핵심 원리 ' + (idx + 1) + '</span></div>' +
    (b.anchor ? '<h3 class="beat-anchor">' + fmtOne(b.anchor) + '</h3>' : '') +
    '<div class="beat-prose">' + fmtText(cleanProse) + '</div>' +
    rigorHtml +
  '</article>';
}

// 카드 안의 유도 도판은 단계별 show에 등장한 그룹만 전환한다.
// 다른 카드도 같은 그룹 id를 쓸 수 있으므로 항상 이 도판 안에서 찾는다.
function v26DerivFigureHtml(svg, steps) {
  var ids = new Set(), first = null;
  steps.forEach(function(step) {
    if (!step || !Array.isArray(step.show) || !step.show.length) return;
    if (!first) first = step.show;
    step.show.forEach(function(id) { ids.add(id); });
  });
  if (!first) return svg;
  var tpl = document.createElement('template');
  tpl.innerHTML = svg;
  var linked = false;
  tpl.content.querySelectorAll('g[id]').forEach(function(g) {
    if (!ids.has(g.id)) return;
    linked = true;
    g.setAttribute('data-deriv-group', g.id);
    g.toggleAttribute('hidden', first.indexOf(g.id) < 0);
  });
  return linked ? tpl.innerHTML : svg;
}

function renderSectionDerivationsHtml(sec) {
  var derivs = (CH && CH.derivation && Array.isArray(CH.derivation.formulas)) ? CH.derivation.formulas : [];
  if (!derivs.length) return '';
  var matched = derivs.filter(function(f) {
    if (!f) return false;
    var fSec = resolveCanonicalSecId(f.section || f.sectionRef || '');
    if (!sec) return !fSec || !getSections().some(function(s) { return s.id === fSec; });
    return fSec === sec.id;
  });
  if (!matched.length) return '';
  return matched.map(function(f) {
    var assump = Array.isArray(f.assumptions) ? f.assumptions : (f.assumptions ? [f.assumptions] : []);
    var applies = Array.isArray(f.appliesTo) ? f.appliesTo : (f.appliesTo ? [f.appliesTo] : []);
    var rawVars = f.variables;
    var vars = [];
    if (Array.isArray(rawVars)) {
      vars = rawVars;
    } else if (rawVars && typeof rawVars === 'object') {
      vars = Object.keys(rawVars).map(function(k) { return { sym: k, desc: rawVars[k] }; });
    }
    var notes = Array.isArray(f.notes) ? f.notes : (f.notes ? [f.notes] : []);
    var fPits = Array.isArray(f.pitfalls) ? f.pitfalls : [];
    var fCcs = Array.isArray(f.comprehensionChecks) ? f.comprehensionChecks : [];
    var steps = Array.isArray(f.derivationSteps) ? f.derivationSteps : (Array.isArray(f.steps) ? f.steps : []);
    var givenSubs = Array.isArray(f.givenSubResults) ? f.givenSubResults : [];
    var eqExpr = f.formula || f.latex || '';
    var figItems = [];
    if (f.figure && f.figure.svg) figItems.push(f.figure);
    if (Array.isArray(f.diagrams)) {
      f.diagrams.forEach(function(dg) { if (dg && dg.svg) figItems.push(dg); });
    }
    var figsHtml = figItems.map(function(dg) {
      return '<div' + (dg.id ? ' id="' + esc(dg.id) + '"' : '') + ' class="diagram-box" style="margin:8px 0;">' +
        (dg.title && !v26SvgHasTopTitle(dg.svg, dg.title) ? '<div class="diagram-kind">' + fmtOne(dg.title) + '</div>' : '') +
        v26DerivFigureHtml(dg.svg, steps) +
      '</div>';
    }).join('');
    var fPitsHtml = fPits.map(function(p) {
      if (!p || typeof p !== 'object') return '';
      var body = p.belief ? ('<strong>오해:</strong> ' + fmtOne(p.belief) + (p.refute ? ' → ' + fmtOne(p.refute) : '') + (p.model ? ' <strong>기준:</strong> ' + fmtOne(p.model) : '')) : fmtOne(p.note || '');
      return body ? '<div class="deriv-assump-box" style="border-left:3px solid var(--tok-lam);"><strong>⚠️ 공식 오용 주의:</strong> ' + body + '</div>' : '';
    }).join('');
    var fCcsHtml = fCcs.length ? '<div class="deriv-assump-box" style="flex-direction:column;align-items:stretch;"><strong>⚡ 유도 확인 질문:</strong>' + fCcs.map(function(cc, ci) {
      var qTxt = cc.question || cc.prompt || '';
      var aTxt = cc.answer || cc.explanation || '';
      return '<details class="prob-sol-details" style="margin-top:4px;"><summary>Q' + (ci + 1) + '. ' + fmtOne(qTxt) + '</summary><div style="margin-top:5px;">' + fmtText(aTxt) + '</div></details>';
    }).join('') + '</div>' : '';
    return '<div class="deriv-card" id="formula-' + esc(f.id || '') + '">' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
        '<span class="wb-badge" style="margin-bottom:0;background:var(--tok-p-bg);color:var(--tok-p);">' + (f.kind === 'summary' ? '📐 공식 정리' : '📐 핵심 공식 유도') + '</span>' +
        '<strong style="font-size:var(--fs-body);">' + fmtOne(f.name || f.title || '') + '</strong>' +
      '</div>' +
      (eqExpr ? '<div class="eq-wrap">' + v26RenderWholeMath(eqExpr) + '</div>' : '') +
      figsHtml +
      (applies.length ? '<div class="deriv-assump-box"><strong>적용 조건:</strong> <span class="deriv-assump-chips">' + applies.map(function(a) { return '<span class="deriv-assump-chip">' + fmtOne(a) + '</span>'; }).join('') + '</span></div>' : '') +
      (assump.length ? '<div class="deriv-assump-box"><strong>성립 가정:</strong> <span class="deriv-assump-chips">' + assump.map(function(a) { return '<span class="deriv-assump-chip">' + fmtOne(a) + '</span>'; }).join('') + '</span></div>' : '') +
      (vars.length ? '<div class="deriv-assump-box"><strong>기호 정의:</strong> <span class="deriv-assump-chips">' + vars.map(function(v) {
        // 변수 사전 키 4,325개 중 2,660개가 구분자 없는 TeX(`\tau_{R}`)다 — 글자로 찍히지 않게 여기서 감싼다(외부검증 명세 14-1).
        var symRaw = typeof v === 'string' ? '' : String(v.sym || v.symbol || '');
        var symHtml = (symRaw && symRaw.indexOf('\\(') < 0 && (/[\\_^]/.test(symRaw) || /^[A-Za-z]$/.test(symRaw)))
          ? fmtOne('\\(' + symRaw + '\\)') : fmtOne(symRaw);
        var txt = typeof v === 'string' ? fmtOne(v) : (symHtml + ': ' + fmtOne(v.desc || v.meaning || '') + (v.unit ? ' (' + fmtOne(v.unit) + ')' : ''));
        return '<span class="deriv-assump-chip">' + txt + '</span>';
      }).join('') + '</span></div>' : '') +
      (givenSubs.length ? '<div class="deriv-assump-box"><strong>앞 단계 결과 연결:</strong> ' + givenSubs.map(fmtOne).join(' / ') + '</div>' : '') +
      (steps.length ? '<ol class="deriv-step-list">' + steps.map(function(st) {
        if (typeof st === 'string') return '<li>' + fmtOne(st) + '</li>';
        var eqsHtml = '';
        if (st.eq) eqsHtml += '<div class="eq-wrap">' + v26RenderWholeMath(st.eq) + '</div>';
        if (Array.isArray(st.equations) && st.equations.length) {
          eqsHtml += st.equations.map(function(e) { return '<div class="eq-wrap">' + v26RenderWholeMath(e) + '</div>'; }).join('');
        }
        var showAttr = st.show ? (' data-deriv-show="' + esc(Array.isArray(st.show) ? st.show.join(',') : String(st.show)) + '" class="deriv-step-linked" tabindex="0" onfocus="this.click()" onmouseenter="applyDerivShow(\'' + esc(sec.id) + '\',this)" onclick="applyDerivShow(\'' + esc(sec.id) + '\',this)"') : '';
        return '<li' + showAttr + '>' + (st.note ? '<strong>' + fmtOne(st.note) + '</strong> ' : '') + (st.text ? fmtOne(st.text) : '') + eqsHtml + '</li>';
      }).join('') + '</ol>' : '') +
      (notes.length ? '<div class="deriv-assump-box"><strong>핵심 주석:</strong> ' + notes.map(function(nt) { return '<span class="deriv-note-item">' + fmtOne(nt) + '</span>'; }).join('<br>') + '</div>' : '') +
      fPitsHtml +
      fCcsHtml +
    '</div>';
  }).join('');
}

function renderSectionPitfallsHtml(sec) {
  var list = [];
  if (Array.isArray(sec.pitfalls)) list = sec.pitfalls;
  else if (sec.pitfall) list = [sec.pitfall];
  if (!list.length) return '';
  return list.map(function(p) {
    if (!p || typeof p !== 'object') return '';
    var belief = p.belief || p.misconception || '';
    var refute = p.refute || '';
    var why = (p.why && p.why !== refute) ? p.why : '';
    var model = p.model || p.fix || '';
    var note = p.note || '';
    if (!belief && !refute && !why && !model && !note) return '';
    return '<div class="pitfall-card">' +
      '<div style="font-weight:800;color:var(--tok-lam);margin-bottom:4px;">⚠️ 자주 틀리는 오개념 바로잡기</div>' +
      (belief ? '<div><strong>흔한 오해:</strong> ' + fmtOne(belief) + '</div>' : '') +
      (refute ? '<div style="margin-top:4px;"><strong>원리 반박:</strong> ' + fmtOne(refute) + '</div>' : '') +
      (why ? '<div style="margin-top:4px;"><strong>물리적 이유:</strong> ' + fmtOne(why) + '</div>' : '') +
      (model ? '<div style="margin-top:4px;color:var(--tok-ym);font-weight:700;"><strong>올바른 기준:</strong> ' + fmtOne(model) + '</div>' : '') +
      (!belief && !refute && !why && !model && note ? '<div>' + fmtOne(note) + '</div>' : '') +
    '</div>';
  }).join('');
}

// Mode 1: Unfolded Worked Guide (Zero blanks, zero required clicks; explicit sec.workedGuide only)
function renderWorkedGuideHtml(sec) {
  if (!sec || !sec.workedGuide) return '';
  var wg = sec.workedGuide;
  return '<div class="guide-card">' +
    '<span class="wb-badge" style="background:var(--tok-ym-bg);color:var(--tok-ym);">📘 대표 예제 풀이 가이드</span>' +
    '<div style="font-size:var(--fs-body);font-weight:800;margin:3px 0 6px;">' + fmtOne(wg.title || '') + '</div>' +
    (wg.given ? '<div style="font-size:var(--fs-body);color:var(--ink);background:var(--paper-alt);padding:8px 11px;border-radius:7px;margin-bottom:6px;">' + fmtOne(wg.given) + '</div>' : '') +
    '<div>' + (wg.steps || []).map(function(st) {
      return '<div class="guide-step">' +
        '<div>' + fmtOne(st.text || st) + '</div>' +
        (st.note ? '<div class="guide-step-note">' + fmtOne(st.note) + '</div>' : '') +
      '</div>';
    }).join('') + '</div>' +
  '</div>';
}

function renderComparisonMatrixHtml(sec) {
  var cm = sec.comparisonMatrix;
  if (!cm || !cm.headers || !cm.rows) return '';
  var plainHeaders = cm.headers.map(function(h) { return String(h).replace(/<[^>]+>/g, '').replace(/\\\([\s\S]*?\\\)/g, '').trim(); });
  return '<div class="worked-card">' +
    '<div style="font-size:var(--fs-body);font-weight:800;margin-bottom:6px;">' + fmtOne(cm.title || '비교 매트릭스') + '</div>' +
    '<table class="data-table vault-table">' +
      '<thead><tr>' + cm.headers.map(function(h) { return '<th>' + fmtOne(h) + '</th>'; }).join('') + '</tr></thead>' +
      '<tbody>' + cm.rows.map(function(r) {
        return '<tr>' + r.map(function(c, ci) {
          return '<td data-th="' + esc(plainHeaders[ci] || '') + '"><div class="vault-td-val">' + (ci === 0 ? '<strong>' + fmtOne(c) + '</strong>' : fmtOne(c)) + '</div></td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody>' +
    '</table>' +
  '</div>';
}

function renderBreakoutBandsHtml(sec) {
  var list = (sec && Array.isArray(sec.breakoutBands)) ? sec.breakoutBands : [];
  if (!list.length) return '';
  return list.map(function(bb) {
    if (!bb) return '';
    return '<div class="breakout-band">' +
      (bb.kicker ? '<div class="breakout-kicker">' + fmtOne(bb.kicker) + '</div>' : '') +
      (bb.title ? '<div style="font-size:var(--fs-body);font-weight:800;margin-bottom:6px;">' + fmtOne(bb.title) + '</div>' : '') +
      (bb.prose ? '<div class="beat-prose">' + fmtText(bb.prose) + '</div>' : '') +
      (bb.chunks ? renderEqChunks(bb.chunks) : '') +
      (bb.note ? '<div style="font-size:var(--fs-body);color:var(--ink);margin-top:6px;">' + fmtOne(bb.note) + '</div>' : '') +
    '</div>';
  }).join('');
}

// Mode 2: First Move Workbench
// Stable per card and slot. Keep the authored ID (or the complete legacy
// string) in the learner's state. Only a source index goes into the handler.
function firstMoveOptions(sec, n) {
  var items = sec.firstMove['slot' + n] || [];
  var seed = JSON.stringify([String((typeof CH !== 'undefined' && CH && CH.subject) || (typeof CURRENT_SUBJECT !== 'undefined' ? CURRENT_SUBJECT : '') || ''), CH.chapterNumber, sec.id, n]);
  var x = 2166136261;
  for (var i = 0; i < seed.length; i++) x = Math.imul(x ^ seed.charCodeAt(i), 16777619);
  var rows = items.map(function(opt, index) {
    return { index: index, id: typeof opt === 'string' ? opt : opt.id,
      label: typeof opt === 'string' ? opt : (opt.label || opt.text) };
  });
  for (var j = rows.length - 1; j > 0; j--) {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    var k = (x >>> 0) % (j + 1);
    var tmp = rows[j]; rows[j] = rows[k]; rows[k] = tmp;
  }
  return rows;
}

function pickFirstMove(btn, n, index) {
  var id = btn.closest('[data-first-move]').getAttribute('data-first-move');
  var sec = CH.theory.sections.find(function(s) { return s.id === id; });
  if (!sec || !sec.firstMove) return;
  var opt = sec.firstMove['slot' + n][index];
  if (!opt) return;
  var restoreFocus = btn === document.activeElement;
  pickWbSlot(id, n, typeof opt === 'string' ? opt : opt.id);
  if (restoreFocus) {
    var card = Array.from(document.querySelectorAll('[data-first-move]')).find(function(c) {
      return c.getAttribute('data-first-move') === id;
    });
    var active = card && card.querySelector('.first-move-slot-' + n + ' .slot-chip.selected');
    if (active) active.focus({preventScroll:true});
  }
}

function renderFirstMoveHtml(sec) {
  var fm = sec.firstMove;
  if (!fm) return '';
  var sel = APP.wbSelections[sec.id] || { s1: null, s2: null };
  var ready = !!(sel.s1 && sel.s2);
  var isOk = ready && sel.s1 === fm.ans1 && sel.s2 === fm.ans2;
  var secProbCnt = ((CH && CH.problems) || []).filter(function(p) {
    if (!p) return false;
    if (p.section === sec.id) return true;
    return (sec.legacyAnchors || []).indexOf(p.section) >= 0;
  }).length;
  var fmBasicCta = (isOk && secProbCnt > 0 && APP.deckView !== 'list')
    ? '<div style="margin-top:8px;"><button type="button" class="pill-btn pill-btn--accent" onclick="jumpToSectionProblems(\'' + esc(sec.id) + '\')">🎯 이 절 기초·실전 문제 바로 풀기 (' + secProbCnt + '문항) →</button></div>'
    : '';
  return '<div class="workbench-card" data-first-move="' + esc(sec.id) + '">' +
    '<div class="first-prompt">' +
    '<span class="wb-badge">🎯 1단계 · 첫 수 잡기 (풀이 전략 수립)</span>' +
    '<div style="font-size:var(--fs-body);font-weight:800;margin-bottom:4px;">' + fmtOne(fm.title || '') + '</div>' +
    '<div style="font-size:var(--fs-body);color:var(--ink);">' + fmtOne(fm.prompt || '') + '</div>' +
    '</div>' +
    [1, 2].map(function(n) {
      var title = fm['slot' + n + 'Label'] || (n === 1 ? '① 첫 판단' : '② 둘째 판단');
      var right = ready && sel['s' + n] === fm['ans' + n];
      var badge = ready ? '<span class="paired-result ' + (right ? 'is-right' : 'is-wrong') + '">' +
        (right ? '정답' : '다시 확인') + '</span>' : '';
      return '<div class="slot-row first-move-slot-' + n + '"><div class="slot-label">' + fmtOne(title) + badge + '</div><div class="slot-chips">' +
        firstMoveOptions(sec, n).map(function(o) {
          var picked = sel['s' + n] === o.id;
          return '<button type="button" class="slot-chip' + (picked ? ' selected' : '') +
            '" aria-pressed="' + picked + '" onclick="pickFirstMove(this,' + n + ',' + o.index + ')">' + fmtOne(o.label) + '</button>';
        }).join('') + '</div></div>';
    }).join('') +
    '<div role="status" class="fb-box' + (ready ? ' show ' + (isOk ? 'ok' : 'err') : '') + '">' +
      (ready ? (isOk ? '<strong>정답입니다!</strong> ' + fmtOne(String(fm.okMsg || '').replace(/^(?:정확합니다|맞습니다|정답입니다)[.!]\s*/, '')) + fmBasicCta : '<strong>다시 점검해 보세요:</strong> ' + fmtOne(fm.errMsg || '')) : '') +
    '</div>' +
  '</div>';
}

function jumpToSectionProblems(secId) {
  APP.mode = 'training';
  APP.deckView = 'list';
  saveV26ViewState();
  renderMain();
  setTimeout(function() {
    var secEl = document.getElementById('trainsec-' + secId);
    var firstProb = secEl && secEl.querySelector('.prob-card, [id^="prob-"], [id^="tq-"], [id^="q-"]');
    var target = firstProb || secEl;
    if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 40);
}

function pickWbSlot(secId, slotNum, val) {
  if (!APP.wbSelections[secId]) APP.wbSelections[secId] = { s1: null, s2: null };
  if (slotNum === 1) APP.wbSelections[secId].s1 = val;
  else APP.wbSelections[secId].s2 = val;
  saveV26ViewState();
  renderMain();
}

// Mode 2: Backward-Fading Worked Example & Section Practice Blank Drills
function isBlankAnswerProse(ans) {
  var s = String(ans == null ? '' : ans).trim();
  if (!s) return false;
  var textBlocks = s.match(/\\text\{[^{}]*\}/g) || [];
  var textHangul = textBlocks.join('').replace(/[^가-힣]/g, '').length;
  if (textHangul >= 6) return true;
  var nonMath = s.replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, '').replace(/\\[A-Za-z]+/g, ' ');
  var koLen = nonMath.replace(/[^가-힣]/g, '').length;
  if (koLen >= 6) return true;
  if (koLen >= 4 && /[가-힣]\s+[가-힣]/.test(nonMath)) return true;
  return false;
}

function v26RenderBlankAnswerHtml(rawAns) {
  var s = String(rawAns == null ? '' : rawAns).trim();
  if (!s) return '';
  var mPure = /^\\text\{([^{}]+)\}$/.exec(s);
  if (mPure) return fmtOne(mPure[1]);
  if (/^(?:\\text\{[^{}]+\}|\\(?:to|rightarrow|Rightarrow|leftarrow|;|,|\s)|[→⇒←\s])+$/.test(s) && /\\text\{/.test(s)) {
    var plain = s
      .replace(/\\text\{([^{}]+)\}/g, '$1')
      .replace(/\\(?:;|,)/g, ' ')
      .replace(/\\Rightarrow\b/g, '⇒')
      .replace(/\\(?:to|rightarrow)\b/g, '→')
      .replace(/\\leftarrow\b/g, '←')
      .replace(/\s+/g, ' ')
      .trim();
    return fmtOne(plain);
  }
  return typeof v26RenderWholeMath === 'function' ? v26RenderWholeMath(s) : fmtOne(s);
}

function v26IsEmptyFlowSeg(s) {
  var t = String(s || '').trim();
  if (!t) return true;
  if (/^\\\(\s*\\\)$/.test(t) || /^\\\[\s*\\\]$/.test(t)) return true;
  if (/^(?:\\[,;:! ]|\\quad|\\qquad|\s)+$/.test(t)) return true;
  return false;
}

function v26SplitFlowChainTokens(raw) {
  var s = String(raw == null ? '' : raw);
  var tokens = [];
  var buf = '';
  var braceDepth = 0;
  var leftDepth = 0;
  var envDepth = 0;
  var mathMode = '';
  var i = 0;
  var n = s.length;

  function flushSeg() {
    var seg = buf;
    if (mathMode === 'paren') seg += '\\)';
    else if (mathMode === 'bracket') seg += '\\]';
    seg = seg.replace(/\\\(\s*\\\)|\\\[\s*\\\]/g, '').trim();
    if (!v26IsEmptyFlowSeg(seg)) {
      tokens.push({ type: 'seg', text: seg });
    }
    buf = mathMode === 'paren' ? '\\(' : (mathMode === 'bracket' ? '\\[' : '');
  }

  while (i < n) {
    var rest = s.slice(i);
    if (rest.slice(0, 2) === '\\{' || rest.slice(0, 2) === '\\}') {
      buf += rest.slice(0, 2);
      i += 2;
      continue;
    }
    if (rest.slice(0, 2) === '\\(') {
      mathMode = 'paren';
      buf += '\\(';
      i += 2;
      continue;
    }
    if (rest.slice(0, 2) === '\\)') {
      buf += '\\)';
      mathMode = '';
      i += 2;
      continue;
    }
    if (rest.slice(0, 2) === '\\[') {
      mathMode = 'bracket';
      buf += '\\[';
      i += 2;
      continue;
    }
    if (rest.slice(0, 2) === '\\]') {
      buf += '\\]';
      mathMode = '';
      i += 2;
      continue;
    }
    var mEnv = /^\\(begin|end)\{([^{}]+)\}/.exec(rest);
    if (mEnv) {
      if (mEnv[1] === 'begin') envDepth++;
      else envDepth = Math.max(0, envDepth - 1);
      buf += mEnv[0];
      i += mEnv[0].length;
      continue;
    }
    if (/^\\left(?![A-Za-z])/.test(rest)) {
      leftDepth++;
      buf += '\\left';
      i += 5;
      continue;
    }
    if (/^\\right(?![A-Za-z])/.test(rest)) {
      leftDepth = Math.max(0, leftDepth - 1);
      buf += '\\right';
      i += 6;
      continue;
    }
    var ch = s.charAt(i);
    if (ch === '{') {
      braceDepth++;
      buf += ch;
      i++;
      continue;
    }
    if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      buf += ch;
      i++;
      continue;
    }
    if (braceDepth === 0 && leftDepth === 0 && envDepth === 0) {
      var mBlank = /^___(@?)([A-Za-z0-9_]+)___/.exec(rest);
      if (mBlank) {
        flushSeg();
        tokens.push({ type: 'blank', mirror: !!mBlank[1], id: mBlank[2] });
        i += mBlank[0].length;
        continue;
      }
      var mArr = /^(?:(?:\\[,;:! ]|\\quad|\\qquad|\s)*)(\\Rightarrow|\\rightarrow|\\leftarrow|\\to(?![A-Za-z])|[→⇒←])(?:(?:\\[,;:! ]|\\quad|\\qquad|\s)*)/.exec(rest);
      if (mArr) {
        flushSeg();
        var rawOp = mArr[1];
        var sym = (rawOp === '\\Rightarrow' || rawOp === '⇒') ? '⇒'
          : ((rawOp === '\\leftarrow' || rawOp === '←') ? '←' : '→');
        tokens.push({ type: 'op', sym: sym });
        i += mArr[0].length;
        continue;
      }
    }
    buf += ch;
    i++;
  }
  flushSeg();
  return tokens;
}

function v26RenderFlowSegHtml(segText, prId, st, bMap) {
  var s = String(segText == null ? '' : segText).trim();
  if (!s) return '';
  if (/___@?[A-Za-z0-9_]+___/.test(s)) {
    return renderPracticeInlineWithBlanks(s, prId, st, bMap);
  }
  var mPureTxt = /^(?:\\\()?\s*\\text\{([^{}]+)\}\s*(?:\\\))?$/.exec(s);
  if (mPureTxt) return fmtOne(mPureTxt[1]);
  return typeof v26RenderWholeMath === 'function' ? v26RenderWholeMath(s) : fmtOne(s);
}

function v26BlankPlaceholder(ans) {
  var raw = String(ans || '').trim();
  if (!raw) return '?';
  var plain = raw
    .replace(/\\\(|\\\)|\\\[|\\\]/g, '')
    .replace(/\\text\{([^{}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^{}]*)\}/g, '$1')
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^(?:[><=≥≤≫≪≠]|\\(?:gg|ll|ge|geq|le|leq|ne|neq|approx))$/.test(plain)) {
    return '? (> / = / <)';
  }
  // Numeric value + trailing unit (e.g. "120 MPa", "45.2 kJ/mol", "3.5 × 10^-3 m/s", "28%", "60°")
  var mUnit = /^[+-−]?(?:\d+(?:\.\d+)?)(?:\s*(?:\\times|×|·)\s*10\^\{?[+-−]?\d+\}?)?\s*([A-Za-z%°℃Ωμµ][A-Za-z0-9/·²³⁰¹⁴⁵⁶⁷⁸⁹^\-\(\)°℃Ωμµ]*)$/.exec(plain);
  if (mUnit) {
    var u = mUnit[1].replace(/\^\\circ/g, '°').replace(/\^\{\\circ\}/g, '°').replace(/\\circ/g, '°').replace(/\\%/g, '%').trim();
    if (u && u.length <= 14) return '? ' + u;
  }
  if (/^[+-−]?(?:\d+(?:\.\d+)?)(?:\s*(?:\\times|×)\s*10\^\{?[+-−]?\d+\}?)?$/.test(plain)) {
    return '? (수치)';
  }
  if (/^[+-−]?\d+\s*\\?%$/.test(plain)) return '? %';
  if (/\\[A-Za-z]+|[=^_{}]|\d\s*\/\s*\d/.test(plain) && !/[가-힣]{3,}/.test(plain)) {
    return '? (수식)';
  }
  return '? (용어)';
}

function v26IsQuantitativeCard(obj) {
  if (!obj) return true;
  var blob = '';
  if (Array.isArray(obj.steps)) {
    blob = obj.steps.map(function(s) { return String((s && s.text) || '') + ' ' + String((s && s.ans) || ''); }).join(' ');
  } else {
    blob = String(obj.template || '') + ' ' + (Array.isArray(obj.blanks) ? obj.blanks.map(function(b) { return String((b && b.answer) || ''); }).join(' ') : '');
  }
  // Quantitative if contains numeric calculation, LaTeX math equations/operators, or numeric answers
  if (/\\frac|\\dfrac|\\int|\\sum|\\sqrt|\d+(?:\.\d+)?\s*(?:MPa|GPa|kPa|Pa|kN|N|mm|cm|m|kg|g|kJ|J|W|kW|K|°C|Hz|rad|rpm|mol|s|h|%|V|A|Ω)/i.test(blob)) return true;
  if (/[=≈]\s*[^가-힣]*\d/.test(blob) || /___BLANK_[A-Za-z0-9_]+___/.test(blob) && /[=+\-×÷*/^]|\\frac|\\dfrac|\\sqrt/.test(blob.replace(/___BLANK_[A-Za-z0-9_]+___/g, ''))) {
    // Check if there are actual numeric answers or mathematical formulas in answers
    var ansBlob = Array.isArray(obj.steps)
      ? obj.steps.map(function(s) { return String((s && s.ans) || ''); }).join(' ')
      : (Array.isArray(obj.blanks) ? obj.blanks.map(function(b) { return String((b && b.answer) || ''); }).join(' ') : '');
    if (/\d|\\frac|\\dfrac|\\sqrt|\\int|\\sum|\\partial|=/.test(ansBlob)) return true;
  }
  return false;
}

function renderWorkedExampleHtml(we) {
  if (!we || !we.steps || !we.steps.length) return '';
  var st = APP.workedBlanks[we.id];
  if (!st) return '';
  var n = we.steps.length;
  var isQuant = v26IsQuantitativeCard(we);
  var stepsHtml = we.steps.map(function(step) {
    var isOpen = !!(st.openMap[step.blankId] || st.peekMode);
    var isProse = isBlankAnswerProse(step.ans);
    var ansHtml = v26RenderBlankAnswerHtml(step.ans);
    var placeholder = esc(v26BlankPlaceholder(step.ans));
    var btnHtml = '<button type="button" class="blank-btn blankbtn' + (isOpen ? ' revealed filled' : '') + (isProse ? ' blank-prose' : '') + '" onclick="clickWorkedBlank(\'' + esc(we.id) + '\',\'' + esc(step.blankId) + '\')">' +
      (isOpen ? ansHtml : placeholder) + '</button>';
    var rawTxt = String(step.text || '');
    var outsideInline = rawTxt.replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, '');
    var hasBareArrowChain = /___BLANK_[A-Za-z0-9_]+___/.test(rawTxt) && /\\(?:to|rightarrow|Rightarrow|leftarrow)\b|[→⇒←]/.test(outsideInline);
    if (hasBareArrowChain) {
      var tks = v26SplitFlowChainTokens(rawTxt);
      var flowInner = tks.map(function(tk) {
        if (tk.type === 'op') return '<span class="blank-flow-op">' + tk.sym + '</span>';
        if (tk.type === 'blank') return btnHtml;
        return '<span class="blank-flow-seg">' + v26RenderFlowSegHtml(tk.text, we.id, st, {}) + '</span>';
      }).join('');
      return '<div class="work-step"><div class="blank-flow-chain">' + flowInner + '</div></div>';
    }
    var lineHtml = fmtOne(rawTxt).replace(/___BLANK_[A-Za-z0-9_]+___/g, btnHtml);
    return '<div class="work-step">' + lineHtml + '</div>';
  }).join('');

  return '<div class="worked-card" id="we-' + esc(we.id) + '">' +
    '<div class="prob-single-col">' +
      '<div class="prob-card-head">' +
        '<span class="wb-badge" style="margin-bottom:0;background:var(--tok-ym-bg);color:var(--tok-ym);">' +
          (isQuant ? '✍️ 2단계 · 단계별 손계산 빈칸 훈련' : '✍️ 2단계 · 단계별 원리 판정 빈칸 훈련') +
        '</span>' +
        '<span style="font-size:var(--fs-small);font-weight:700;color:' + (st.completed ? 'var(--tok-ym)' : 'var(--ink-muted)') + ';">' +
          (st.completed ? '모든 단계 확인 완료' : (st.peekMode ? '전체 풀이 열람 중' : (isQuant ? '직접 계산 후 클릭해 대조하세요' : '직접 판정한 뒤 클릭해 대조하세요'))) +
        '</span>' +
      '</div>' +
      '<div style="font-size:var(--fs-body);font-weight:800;margin:3px 0 6px;">' + fmtOne(we.title || '') + '</div>' +
      (we.given ? '<div style="font-size:var(--fs-body);color:var(--ink);background:var(--paper-alt);padding:9px 12px;border-radius:7px;">' + fmtOne(we.given) + '</div>' : '') +
      '<div class="prob-action-bar" style="border-top:none;padding-top:2px;margin-top:8px;">' +
        '<span style="font-size:var(--fs-small);font-weight:800;color:var(--ink-muted);">빈칸 범위:</span>' +
        (n >= 2 ? '<button type="button" class="pill-btn' + (!st.peekMode && st.fadeK === 1 ? ' active' : '') + '" onclick="setWorkedFade(\'' + esc(we.id) + '\',1)">마지막 1단계</button>' : '') +
        (n >= 3 ? '<button type="button" class="pill-btn' + (!st.peekMode && st.fadeK === 2 ? ' active' : '') + '" onclick="setWorkedFade(\'' + esc(we.id) + '\',2)">뒤 2단계</button>' : '') +
        '<button type="button" class="pill-btn' + (!st.peekMode && st.fadeK === n ? ' active' : '') + '" onclick="setWorkedFade(\'' + esc(we.id) + '\',' + n + ')">전 단계 빈칸</button>' +
        '<button type="button" class="pill-btn' + (st.peekMode ? ' active' : '') + '" onclick="toggleWorkedPeek(\'' + esc(we.id) + '\')">' +
          (st.peekMode ? '풀이 가리기' : '전체 풀이 보기') +
        '</button>' +
      '</div>' +
      '<div style="margin-top:6px;">' + stepsHtml + '</div>' +
      '<div class="blank-explain-bar">' + fmtOne(st.activeExplain || '') + '</div>' +
    '</div>' +
  '</div>';
}

function findWorkedExample(weId) {
  var hit = null;
  getSections().forEach(function(sec) {
    getSectionWorkedExamples(sec).forEach(function(w) {
      if (w && w.id === weId) hit = w;
    });
  });
  return hit;
}

function clickWorkedBlank(weId, blankId) {
  var targetWe = findWorkedExample(weId);
  if (!targetWe) return;
  var st = APP.workedBlanks[weId];
  st.touched = true;
  st.peekMode = false;
  st.openMap[blankId] = !st.openMap[blankId];
  var stepObj = (targetWe.steps || []).filter(function(x) { return x.blankId === blankId; })[0];
  st.activeExplain = (st.openMap[blankId] && stepObj) ? (stepObj.explain || '') : '빈칸을 다시 가렸습니다.';
  st.completed = (targetWe.steps || []).every(function(x) { return st.openMap[x.blankId]; });
  saveV26ViewState();
  renderMain();
}

function setWorkedFade(weId, k) {
  var targetWe = findWorkedExample(weId);
  if (!targetWe) return;
  var st = APP.workedBlanks[weId];
  st.touched = true;
  st.peekMode = false;
  st.fadeK = k;
  var n = targetWe.steps.length;
  targetWe.steps.forEach(function(step, idx) { st.openMap[step.blankId] = (idx < n - k); });
  st.completed = false;
  st.activeExplain = k === n ? '전 단계를 빈칸으로 초기화했습니다.' : ('뒤에서부터 ' + k + '단계를 직접 계산해 채우도록 설정했습니다.');
  saveV26ViewState();
  renderMain();
}

function toggleWorkedPeek(weId) {
  var st = APP.workedBlanks[weId];
  if (!st) return;
  st.touched = true;
  st.peekMode = !st.peekMode;
  st.activeExplain = st.peekMode ? '전체 풀이를 표시하고 있습니다.' : '빈칸 연습 상태로 돌아왔습니다.';
  saveV26ViewState();
  renderMain();
}

function buildPracBlankBtnHtml(prId, bid, isMirror, st, bMap, asButton) {
  var bObj = bMap[bid] || { answer: '' };
  var ansRaw = bObj.answer || bObj.expected || '';
  var isOpen = !!(st.openMap[bid] || st.peekMode);
  var ansHtml = v26RenderBlankAnswerHtml(ansRaw);
  if (isMirror) {
    var numM = /(\d+)$/.exec(bid);
    var mirrorLbl = numM ? ('빈칸 ' + numM[1]) : '연동 빈칸';
    return '<span class="blankmirror' + (isOpen ? ' filled' : '') + '">' + (isOpen ? ansHtml : mirrorLbl) + '</span>';
  }
  var isProse = isBlankAnswerProse(ansRaw);
  var cls = 'blank-btn blankbtn' + (isOpen ? ' revealed filled' : '') + (isProse ? ' blank-prose' : '');
  var body = isOpen ? ansHtml : esc(v26BlankPlaceholder(ansRaw));
  if (asButton) {
    return '<button type="button" class="' + cls + '" onclick="clickPracBlank(\'' + esc(prId) + '\',\'' + esc(bid) + '\')">' + body + '</button>';
  }
  return '<span role="button" tabindex="0" class="' + cls + '" onclick="clickPracBlank(\'' + esc(prId) + '\',\'' + esc(bid) + '\')">' + body + '</span>';
}

function renderKatexWithBlankSlots(tex, prId, st, bMap) {
  var slots = [];
  var t = String(tex || '').replace(/___(@?)([A-Za-z0-9_]+)___/g, function(_, at, bid) {
    var k = slots.length;
    slots.push({ mirror: !!at, id: bid });
    return '\\htmlId{v26slot-' + k + '}{\\square}';
  });
  var html = typeof v26KatexToString === 'function' ? v26KatexToString('\\displaystyle ' + t, false) : esc(tex);
  if (!slots.length) return html;
  return html.replace(/(<span[^>]*)id="v26slot-(\d+)"([^>]*>)<span class="mord amsrm">□<\/span>/g, function(m, a, k, b) {
    var s = slots[Number(k)];
    if (!s) return m;
    return a + b + buildPracBlankBtnHtml(prId, s.id, s.mirror, st, bMap, false);
  });
}

function renderPracticeInlineWithBlanks(ln, prId, st, bMap) {
  if (ln.indexOf('\\(') !== -1 || ln.indexOf('\\[') !== -1) {
    var parts = [], last = 0, re = /\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g, m;
    while ((m = re.exec(ln)) !== null) {
      if (m.index > last) {
        var pre = ln.slice(last, m.index);
        var preHtml = (typeof v26HasBareTex === 'function' && v26HasBareTex(pre.replace(/___@?[A-Za-z0-9_]+___/g, '')))
          ? renderKatexWithBlankSlots(pre, prId, st, bMap)
          : fmtOne(pre).replace(/___(@?)([A-Za-z0-9_]+)___/g, function(_, at, bid) { return buildPracBlankBtnHtml(prId, bid, !!at, st, bMap, false); });
        parts.push(preHtml);
      }
      var inner = m[2] != null ? m[2] : m[1];
      parts.push(renderKatexWithBlankSlots(inner, prId, st, bMap));
      last = re.lastIndex;
    }
    if (last < ln.length) {
      var tail = ln.slice(last);
      var tailHtml = (typeof v26HasBareTex === 'function' && v26HasBareTex(tail.replace(/___@?[A-Za-z0-9_]+___/g, '')))
        ? renderKatexWithBlankSlots(tail, prId, st, bMap)
        : fmtOne(tail).replace(/___(@?)([A-Za-z0-9_]+)___/g, function(_, at, bid) { return buildPracBlankBtnHtml(prId, bid, !!at, st, bMap, false); });
      parts.push(tailHtml);
    }
    return parts.join('');
  }
  var stripped = ln.replace(/___@?[A-Za-z0-9_]+___/g, '');
  if (typeof v26HasBareTex === 'function' && v26HasBareTex(stripped)) {
    return renderKatexWithBlankSlots(ln, prId, st, bMap);
  }
  return fmtOne(ln).replace(/___(@?)([A-Za-z0-9_]+)___/g, function(_, at, bid) {
    return buildPracBlankBtnHtml(prId, bid, !!at, st, bMap, false);
  });
}

function renderPracticeFragmentHtml(rawFrag, prId, st, bMap) {
  var ln = String(rawFrag == null ? '' : rawFrag).trim();
  if (!ln) return '';
  if ((ln.indexOf(':::mx') === 0 || /(?:^|[^A-Za-z\\])(?:mat|det)\(/.test(ln)) && typeof v26ConvertMxDslToTex === 'function') {
    ln = v26ConvertMxDslToTex(ln);
  }
  if (/___@?[A-Za-z0-9_]+___/.test(ln)) {
    var tokens = v26SplitFlowChainTokens(ln);
    var hasArrowOp = tokens.some(function(tk) { return tk.type === 'op'; });
    var hasProseBlank = false;
    var reBid = /___@?([A-Za-z0-9_]+)___/g, mb;
    while ((mb = reBid.exec(ln)) !== null) {
      var bObj = bMap[mb[1]];
      if (bObj && isBlankAnswerProse(bObj.answer)) { hasProseBlank = true; break; }
    }
    if (hasArrowOp || hasProseBlank) {
      var flowHtml = tokens.map(function(tk) {
        if (tk.type === 'op') {
          return '<span class="blank-flow-op">' + tk.sym + '</span>';
        }
        if (tk.type === 'blank') {
          return buildPracBlankBtnHtml(prId, tk.id, tk.mirror, st, bMap, true);
        }
        return '<span class="blank-flow-seg">' + v26RenderFlowSegHtml(tk.text, prId, st, bMap) + '</span>';
      }).join('');
      return '<div class="blank-flow-chain">' + flowHtml + '</div>';
    }
  }
  return renderPracticeInlineWithBlanks(ln, prId, st, bMap);
}

function renderPracticeSolutionTemplate(pr, st, bMap) {
  var tpl = String(pr.solutionTemplate || '').replace(/\r\n/g, '\n').trim();
  if (!tpl) return '';
  var lines = tpl.split('\n');
  var out = [];
  var i = 0;
  while (i < lines.length) {
    var ln = lines[i].trim();
    if (!ln) { i++; continue; }
    if (/^표\s*:\s*.+\|/.test(ln)) {
      var restTbl = ln.replace(/^표\s*:\s*/, '');
      var inlineRows = restTbl.indexOf('//') >= 0 ? restTbl.split(/\s*\/\/\s*/) : [restTbl];
      var hdrs = typeof v26SplitPipesMathSafe === 'function'
        ? v26SplitPipesMathSafe(inlineRows[0])
        : inlineRows[0].split('|').map(function(c) { return c.trim(); });
      var rows = [];
      for (var ir = 1; ir < inlineRows.length; ir++) {
        if (inlineRows[ir].trim()) {
          rows.push(typeof v26SplitPipesMathSafe === 'function'
            ? v26SplitPipesMathSafe(inlineRows[ir])
            : inlineRows[ir].split('|').map(function(c) { return c.trim(); }));
        }
      }
      i++;
      while (i < lines.length) {
        var rln = lines[i].trim();
        if (!rln) { i++; continue; }
        if (rln.charAt(0) !== '|') break;
        if (!/^\|\s*[-:]+\s*(\|\s*[-:]+\s*)+\|?$/.test(rln)) {
          rows.push(typeof v26SplitPipesMathSafe === 'function'
            ? v26SplitPipesMathSafe(rln)
            : rln.replace(/^\||\|$/g, '').split('|').map(function(c) { return c.trim(); }));
        }
        i++;
      }
      var plainTh = hdrs.map(function(h) { return h.replace(/\\\([\s\S]*?\\\)/g, '').replace(/\*\*/g, '').trim(); });
      var thHtml = hdrs.map(function(h) { return '<th>' + renderPracticeFragmentHtml(h, pr.id, st, bMap) + '</th>'; }).join('');
      var tbHtml = rows.map(function(r) {
        return '<tr>' + r.map(function(c, ci) {
          return '<td data-th="' + esc(plainTh[ci] || '') + '"><div class="vault-td-val">' + renderPracticeFragmentHtml(c, pr.id, st, bMap) + '</div></td>';
        }).join('') + '</tr>';
      }).join('');
      out.push('<table class="data-table vault-table" style="margin:8px 0;"><thead><tr>' + thHtml + '</tr></thead><tbody>' + tbHtml + '</tbody></table>');
      continue;
    }
    if (ln.charAt(0) === '|' && i + 1 < lines.length && lines[i + 1].trim().charAt(0) === '|') {
      var mHdrs = typeof v26SplitPipesMathSafe === 'function'
        ? v26SplitPipesMathSafe(ln)
        : ln.replace(/^\||\|$/g, '').split('|').map(function(c) { return c.trim(); });
      i++;
      if (i < lines.length && /^\|\s*[-:]+\s*(\|\s*[-:]+\s*)+\|?$/.test(lines[i].trim())) i++;
      var mRows = [];
      while (i < lines.length && lines[i].trim().charAt(0) === '|') {
        mRows.push(typeof v26SplitPipesMathSafe === 'function'
          ? v26SplitPipesMathSafe(lines[i])
          : lines[i].trim().replace(/^\||\|$/g, '').split('|').map(function(c) { return c.trim(); }));
        i++;
      }
      var mPlainTh = mHdrs.map(function(h) { return h.replace(/\\\([\s\S]*?\\\)/g, '').replace(/\*\*/g, '').trim(); });
      var mThHtml = mHdrs.map(function(h) { return '<th>' + renderPracticeFragmentHtml(h, pr.id, st, bMap) + '</th>'; }).join('');
      var mTbHtml = mRows.map(function(r) {
        return '<tr>' + r.map(function(c, ci) {
          return '<td data-th="' + esc(mPlainTh[ci] || '') + '"><div class="vault-td-val">' + renderPracticeFragmentHtml(c, pr.id, st, bMap) + '</div></td>';
        }).join('') + '</tr>';
      }).join('');
      out.push('<table class="data-table vault-table" style="margin:8px 0;"><thead><tr>' + mThHtml + '</tr></thead><tbody>' + mTbHtml + '</tbody></table>');
      continue;
    }
    // Split dot-joined practice header meta labels (e.g. "구할 것: ... · 조건: ...") & inline (a)...(b)... sub-items onto clean lines
    var splitMeta = ln.split(/\s+·\s+(?=(?:구할\s*것|구할\s*값|조건|주어진\s*값|주어진\s*조건|전제|가정|단위|비고)\s*[:：])/);
    for (var smi = 0; smi < splitMeta.length; smi++) {
      var seg = splitMeta[smi].trim();
      if (!seg) continue;
      // Split inline (a) ... (b) ... or ⑴ ... ⑵ ... sub-items onto separate indented lines (preserving ___BLANK_ tokens)
      var subSplit = seg.replace(/([^\n])\s+(?=\([b-f]\)\s|⑵|⑶|⑷|⑸|\([2-5]\)\s)/g, '$1\n');
      if (subSplit.indexOf('\n') >= 0 && /\([a-f]\)\s|⑴|⑵|\(1\)\s/.test(subSplit)) {
        var subParts = subSplit.split('\n');
        var subHtml = subParts.map(function(sp, spi) {
          var tSp = sp.trim();
          if (!tSp) return '';
          var cls = spi === 0 && !/^(?:\([a-f]\)|[⑴-⑸]|\(1\))/.test(tSp) ? 'subq-stem' : 'subq-line';
          return '<div class="' + cls + '">' + renderPracticeFragmentHtml(tSp, pr.id, st, bMap) + '</div>';
        }).join('');
        out.push('<div class="work-step" data-step-idx="' + (out.length + 1) + '">' + subHtml + '</div>');
      } else {
        out.push('<div class="work-step" data-step-idx="' + (out.length + 1) + '">' + renderPracticeFragmentHtml(seg, pr.id, st, bMap) + '</div>');
      }
    }
    i++;
  }
  return out.join('');
}

// Completed boards are solution material. Only the authored problem diagrams and
// input data may be visible before the learner asks to see the solution.
function v26RenderSchematicSvg(spec) {
  if (!spec || typeof spec !== 'object') return '';
  if (spec.svg) return spec.svg;
  var w = 680, h = 0, body = '', gap = 30, pad = 12;
  var name = spec.title || '풀이 개략도';
  // Reserve the width of a full glyph for every code point. Numeric expressions
  // can use a tighter measure, while Hangul and symbols keep their natural size.
  function lines(value, width) {
    var rows = [];
    (Array.isArray(value) ? value : [value]).forEach(function(part) {
      if (part == null || part === '') return;
      var line = '', used = 0;
      // Use the same font as the SVG. Wrap on spaces, keeping decimal values,
      // units, signed numbers and variable names together whenever they fit.
      var ctx = v26RenderSchematicSvg.measure;
      if (!ctx) {
        ctx = document.createElement('canvas').getContext('2d');
        if (ctx) {
          ctx.font = '700 15px "Malgun Gothic", sans-serif';
          v26RenderSchematicSvg.measure = ctx;
        }
      }
      function widthOf(txt) {
        return ctx ? Math.ceil(ctx.measureText(txt).width * 1.08) : Array.from(txt).length * 16;
      }
      function add(token, space) {
        var sep = line && space ? ' ' : '';
        var size = widthOf(token);
        if (line && used + widthOf(sep) + size > width) {
          rows.push(line); line = ''; used = 0; sep = '';
        }
        used += widthOf(sep) + size;
        line += sep + token;
      }
      var tokens = String(part).trim().split(/\s+/);
      for (var t = 0; t < tokens.length; t++) {
        var token = tokens[t], next = tokens[t + 1];
        if (/[0-9]$/.test(token) && next && /^(?:[a-zA-Z°Ωμ\u2103%²³/·⁻]+|도)[),.]?$/.test(next) &&
            widthOf(token + ' ' + next) <= width) token += ' ' + tokens[++t];
        if (widthOf(token) <= width) add(token,true);
        else {
          var chunks = token.match(/[+\-−]?\d+(?:\.\d+)?(?:[eE][+\-]?\d+)?[°%]?|[a-zA-Zα-ωΑ-Ω₀-₉]+|./gu) || [];
          chunks.forEach(function(v,i) { add(v, i === 0); });
        }
      }
      if (line.trim()) rows.push(line.trim());
    });
    return rows;
  }
  function label(x, y, rows, bold) {
    rows.forEach(function(s, i) {
      var baseline = y + 5 + (i - (rows.length - 1) / 2) * 21;
      body += '<text x="' + x + '" y="' + baseline + '" text-anchor="middle" font-size="15" font-weight="' +
        (bold ? '700' : '500') + '" fill="' + (bold ? '#164e63' : '#334155') + '">' + esc(s) + '</text>';
    });
  }
  function box(x, y, width, height, rows, accent) {
    body += '<rect x="' + x + '" y="' + y + '" width="' + width + '" height="' + height +
      '" rx="8" fill="' + (accent ? '#e0f2fe' : '#f8fafc') + '" stroke="#356278" stroke-width="1.5"/>';
    label(x + width / 2, y + height / 2, rows, accent);
  }
  function arrow(x, y, dx, dy) {
    var angle = Math.atan2(dy, dx) * 180 / Math.PI, len = Math.hypot(dx, dy);
    body += '<g transform="translate(' + x + ' ' + y + ') rotate(' + angle + ')"><path d="M0 0H' +
      (len - 6) + '" stroke="#0e7490" stroke-width="2"/><path transform="translate(' + len +
      ' 0)" d="M0 0L-9 -5L-7 0L-9 5Z" fill="#0e7490"/></g>';
  }
  function band(value) {
    var rows = lines(value, w - pad * 2);
    if (!rows.length) return;
    label(w / 2, h + rows.length * 10.5 + 6, rows, false);
    h += rows.length * 21 + 12;
  }
  h = 6;
  if (spec.kind === 'cycle' && (spec.nodes || []).length === 3 && (spec.legs || []).length === 3) {
    // Close three processes on three states. Net work is a summary, not a fourth leg.
    var states = spec.nodes.map(function(v) { return lines(v, 126); });
    var steps = spec.legs.map(function(v, i) { return lines(v, i ? 184 : 318); });
    var sum = lines(spec.bottom, 154);
    var boxH = Math.max(48, 16 + 21 * Math.max(steps[0].length + 1, states[0].length, states[1].length, states[2].length));
    var middleH = Math.max(132, 80 + 21 * Math.max(steps[1].length, steps[2].length, sum.length));
    var upper = h + boxH, lower = upper + middleH;
    box(20, h, 152, boxH, states[0], true);
    box(508, h, 152, boxH, states[1], false);
    box(264, lower, 152, boxH, states[2], false);
    arrow(177, upper - 10, 326, 0);
    arrow(548, upper + 4, -171, middleH - 8);
    arrow(303, lower - 4, -171, 8 - middleH);
    label(340, upper - 26 - (steps[0].length - 1) * 10.5, steps[0], false);
    label(566, upper + middleH * .62, steps[1], false);
    label(114, upper + middleH * .62, steps[2], false);
    label(340, upper + middleH * .32, sum, true);
    h = lower + boxH + 8;
  } else if (spec.kind === 'cycle') {
    var nodes = spec.nodes || [], legs = spec.legs || [];
    while (legs.length < 4) legs = legs.concat([' ']);
    var nodeLines = nodes.map(function(s) { return lines(s, 130); });
    var legLines = legs.map(function(s,i) { return lines(s, i%2 ? 146 : 288); });
    var nh = Math.max.apply(null, [2, legLines[0].length + 1, legLines[2].length + 1].concat(nodeLines.map(function(s) { return s.length; }))) * 21 + 18;
    var dh = Math.max.apply(null, [1].concat(legLines.map(function(s) { return s.length; }))) * 21 + 40;
    var y0 = h + nh / 2, y1 = y0 + nh + dh;
    [[96,y0],[584,y0],[584,y1],[96,y1]].forEach(function(p, i) {
      box(p[0] - 76, p[1] - nh / 2, 152, nh, nodeLines[i] || [String(i + 1)], i % 2 === 0);
    });
    arrow(177,y0 + nh/2 - 9,326,0); arrow(584,y0+nh/2+4,0,dh-8);
    arrow(503,y1 - nh/2 + 9,-326,0); arrow(96,y1-nh/2-4,0,8-dh);
    label(340,y0 + nh/2 - 23 - (legLines[0].length - 1)*10.5,legLines[0],false);
    label(340,y1 - nh/2 + 23 + (legLines[2].length - 1)*10.5,legLines[2],false);
    label(490,(y0+y1)/2,legLines[1],false); label(190,(y0+y1)/2,legLines[3],false);
    h = y1 + nh / 2 + 8;
  } else if (spec.kind === 'sections') {
    band(spec.top);
    var segs = spec.segments || [];
    var sw = (w - pad * 2) / Math.max(1, segs.length);
    var parts = segs.map(function(s) { return lines(s, sw - 20); });
    var sh = Math.max.apply(null, [1].concat(parts.map(function(s) { return s.length; }))) * 21 + 24;
    parts.forEach(function(r,i) { box(pad + i*sw + 2, h, sw-4, sh, r, i%2===0); });
    h += sh + 6;
    band(spec.bottom);
  } else {
    // Each column contains one stage or a parallel set of branches.
    function group(val) { return Array.isArray(val) ? val : [val]; }
    var columns = [group(spec['in'] || spec.inLabel)];
    if (spec.kind === 'network') columns.push(spec.branches || []);
    else {
      var stages = spec.stages && spec.stages.length ? spec.stages : [spec];
      stages.forEach(function(stage, i) {
        if (i === 1 && spec.mid) columns.push([spec.mid]);
        // With one stage the intermediate value belongs in the same box.
        var mid = stages.length === 1 ? spec.mid : '';
        columns.push([[stage.top, mid, stage.box, stage.bottom].filter(Boolean)]);
      });
    }
    columns.push(group(spec.out || spec.outLabel));
    var cw = (w - pad * 2 + gap) / columns.length - gap;
    var cols = columns.map(function(col) {
      return col.map(function(x) { return lines(x, cw - 18); });
    });
    var heights = cols.map(function(col) {
      return col.reduce(function(sum,r) { return sum + Math.max(1,r.length)*21 + 32; },0) - 12;
    });
    var maxH = Math.max.apply(null,heights);
    var yc = h + maxH/2;
    cols.forEach(function(col,i) {
      var x = pad + (gap + cw)*i, y = yc - heights[i]/2;
      col.forEach(function(r) {
        var bh = Math.max(1,r.length)*21 + 20;
        box(x,y,cw,bh,r,i>0 && i<cols.length-1);
        y += bh + 12;
      });
      if (i) {
        var left = cols[i - 1], prevX = x - gap;
        var parallels = left.length > 1 ? left : col;
        var yy = yc - heights[left.length>1 ? i-1 : i]/2;
        parallels.forEach(function(r) {
          var bh = Math.max(1,r.length)*21 + 20;
          var fromY = left.length > 1 ? yy + bh/2 : yc;
          var toY = col.length > 1 ? yy + bh/2 : yc;
          var ax = x - 14;
          body += '<path d="M' + (prevX+2) + ' ' + fromY + 'H' + ax + 'V' + toY +
            '" stroke="#0e7490" stroke-width="2" fill="none"/>';
          arrow(ax,toY,12,0);
          yy += bh + 12;
        });
      }
    });
    h += maxH + 8;
    // A process-wide caption is separate from the individual stage labels.
    // Without a stages array the same text is already in the single box.
    if (spec.kind === 'process' && spec.stages && spec.stages.length) band(spec.bottom);
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h +
    '" role="img" aria-label="' + esc(name) + '">' + body + '</svg>';
}

function v26ExtractNumericTokens(text) {
  var set = Object.create(null);
  var s = String(text || '').replace(/\u2212/g, '-');
  var re = /(?:^|[^A-Za-z0-9_])([+-]?\d+(?:\.\d+)?)/g, m;
  while ((m = re.exec(s)) !== null) {
    var v = Math.abs(parseFloat(m[1]));
    if (isFinite(v)) set[String(Number(v.toPrecision(6)))] = true;
  }
  // Also index simple numeric fractions like \frac{1}{2}, \frac{b}{2} -> 0.5 so schematic givens like 0.5b are not masked
  var fr = /\\frac\{([^{}]+)\}\{([0-9.]+)\}/g, fm;
  while ((fm = fr.exec(s)) !== null) {
    var num = /^[+-]?\d+(?:\.\d+)?$/.test(fm[1].trim()) ? parseFloat(fm[1].trim()) : 1;
    var den = parseFloat(fm[2]);
    if (isFinite(num) && isFinite(den) && den !== 0) {
      var q = Math.abs(num / den);
      if (isFinite(q)) set[String(Number(q.toPrecision(6)))] = true;
    }
  }
  return set;
}

function v26MaskSchematicString(val, promptNums, ansNums, isOutputField) {
  if (val == null) return val;
  if (Array.isArray(val)) {
    return val.map(function(x) { return v26MaskSchematicString(x, promptNums, ansNums, isOutputField); });
  }
  var s = String(val);
  if (!s.trim()) return s;
  var hasAnsNums = ansNums && Object.keys(ansNums).length > 0;
  // Already explicitly masked
  if (/=\s*\?\s*$/.test(s) && !Object.keys(ansNums).some(function(k) { return parseFloat(k) >= 1 && s.indexOf(k) >= 0; })) {
    return s;
  }
  var numRe = /[+−\-]?\d+(?:\.\d+)?(?:[eE][+\-]?\d+)?/g;
  function isLeakedNum(tok) {
    var clean = tok.replace(/−/g, '-');
    var v = Math.abs(parseFloat(clean));
    if (!isFinite(v)) return false;
    var key = String(Number(v.toPrecision(6)));
    if (promptNums[key]) return false;
    if (ansNums[key]) return true;
    return !!isOutputField && !hasAnsNums;
  }
  // Mask coordinate pairs like (66.3, 41.3) if they contain leaked answer numbers
  var out = s.replace(/\(\s*([+−\-]?\d+(?:\.\d+)?)\s*,\s*([+−\-]?\d+(?:\.\d+)?)\s*\)/g, function(full, a, b) {
    return (isLeakedNum(a) || isLeakedNum(b)) ? '(?, ?)' : full;
  });
  // Mask "label = <num> [unit]" or "label: <num> [unit]" (including j<num> imaginary answers) when numeric value is leaked/computed
  out = out.replace(/([=≈:]\s*)([+−\-]?j?\d+(?:\.\d+)?(?:[eE][+\-]?\d+)?(?:\s*(?:→|,|\/|[+−\-]\s*j?)\s*[+−\-]?j?\d+(?:\.\d+)?)*)/g, function(full, sep, rhs) {
    var nums = rhs.match(numRe) || [];
    if (nums.some(isLeakedNum)) return sep + '?';
    return full;
  });
  // Mask remaining standalone leaked numbers (keep variable subscripts like R1, x2, K3 — allow imaginary prefix j23.16)
  out = out.replace(/([+−\-]?\d+(?:\.\d+)?(?:[eE][+\-]?\d+)?)/g, function(tok, _g, idx, fullStr) {
    var prev = idx > 0 ? fullStr.charAt(idx - 1) : '';
    var prev2 = idx > 1 ? fullStr.charAt(idx - 2) : '';
    var hasSign = /^[+−\-]/.test(tok);
    var isImagUnit = !hasSign && prev === 'j' && (!prev2 || !/[A-Za-z0-9_]/.test(prev2));
    if (!hasSign && !isImagUnit && /[A-Za-z_₀-₉]/.test(prev)) return tok;
    if (isLeakedNum(tok)) return hasSign ? (tok.charAt(0) + '?') : '?';
    return tok;
  });
  // Collapse redundant "? → ?" or "?, ?" noise while keeping readability
  out = out.replace(/\?\s*(?:배|%|°|kN·m|N·m|MPa|kPa|GPa|Pa|mm|cm|m|kN|N|kW|W|kJ|J|Hz|s|kg|K|°C|V|A|Ω)\b/g, '?');
  return out;
}

function v26MaskSchematicSpec(spec, item) {
  if (!spec || typeof spec !== 'object') return spec;
  // Explicit given/goal schematic structure takes precedence
  if (spec.givenSpec && typeof spec.givenSpec === 'object') {
    return spec.givenSpec;
  }
  var clone = {};
  Object.keys(spec).forEach(function(k) { clone[k] = spec[k]; });
  if (spec.given !== undefined || spec.goal !== undefined) {
    if (spec.given !== undefined) clone['in'] = spec.given;
    if (spec.goal !== undefined) clone.out = spec.goal;
    if (Array.isArray(spec.givenBranches)) clone.branches = spec.givenBranches;
    if (Array.isArray(spec.givenSegments)) clone.segments = spec.givenSegments;
    if (Array.isArray(spec.givenStages)) clone.stages = spec.givenStages;
    if (Array.isArray(spec.givenNodes)) clone.nodes = spec.givenNodes;
    if (Array.isArray(spec.givenLegs)) clone.legs = spec.givenLegs;
    if (spec.givenBottom !== undefined) clone.bottom = spec.givenBottom;
    if (spec.givenMid !== undefined) clone.mid = spec.givenMid;
    if (spec.givenTop !== undefined) clone.top = spec.givenTop;
    return clone;
  }
  // Defense-in-depth automatic pre-solve masking: keep problem prompt givens, mask computed answers to '?'
  var promptBlob = item ? [item.prompt || '', psText(item.given || ''), psText(item.find || ''), item.title || ''].join(' ') : '';
  var ansBlob = item ? [psText(item.answer || ''), JSON.stringify(item.solutionOutline || '')].join(' ') : '';
  var promptNums = v26ExtractNumericTokens(promptBlob);
  var ansNums = v26ExtractNumericTokens(ansBlob);

  if (clone['in'] != null) clone['in'] = v26MaskSchematicString(clone['in'], promptNums, ansNums, false);
  if (clone.inLabel != null) clone.inLabel = v26MaskSchematicString(clone.inLabel, promptNums, ansNums, false);
  if (clone.top != null) clone.top = v26MaskSchematicString(clone.top, promptNums, ansNums, false);
  if (clone.box != null) clone.box = v26MaskSchematicString(clone.box, promptNums, ansNums, false);
  if (clone.title != null) clone.title = v26MaskSchematicString(clone.title, promptNums, ansNums, false);
  if (clone.out != null) clone.out = v26MaskSchematicString(clone.out, promptNums, ansNums, true);
  if (clone.outLabel != null) clone.outLabel = v26MaskSchematicString(clone.outLabel, promptNums, ansNums, true);
  if (clone.bottom != null) clone.bottom = v26MaskSchematicString(clone.bottom, promptNums, ansNums, true);
  if (clone.mid != null) clone.mid = v26MaskSchematicString(clone.mid, promptNums, ansNums, false);
  if (Array.isArray(clone.segments)) {
    clone.segments = clone.segments.map(function(seg) { return v26MaskSchematicString(seg, promptNums, ansNums, true); });
  }
  if (Array.isArray(clone.branches)) {
    clone.branches = clone.branches.map(function(br) { return v26MaskSchematicString(br, promptNums, ansNums, false); });
  }
  if (Array.isArray(clone.stages)) {
    clone.stages = clone.stages.map(function(st) {
      if (!st || typeof st !== 'object') return v26MaskSchematicString(st, promptNums, ansNums, true);
      var sc = {};
      Object.keys(st).forEach(function(k) { sc[k] = v26MaskSchematicString(st[k], promptNums, ansNums, k === 'box' || k === 'bottom'); });
      return sc;
    });
  }
  if (Array.isArray(clone.nodes)) {
    clone.nodes = clone.nodes.map(function(nd) { return v26MaskSchematicString(nd, promptNums, ansNums, false); });
  }
  if (Array.isArray(clone.legs)) {
    clone.legs = clone.legs.map(function(lg) { return v26MaskSchematicString(lg, promptNums, ansNums, true); });
  }
  return clone;
}

function renderSolutionBoard(item, opts) {
  var skipSch = opts && opts.skipSchematic;
  var svg = (!skipSch && item.schematic) ? v26RenderSchematicSvg(item.schematic) : '';
  return (svg ? '<div class="diagram-box solution-schematic">' + svg + '</div>' : '') +
    (item.stateTable ? renderStateTableHtml(item.stateTable, true) : '');
}

function collectCardFigures(item) {
  var list = [];
  if (!item || typeof item !== 'object') return list;
  var figMode = String(item.figureMode || '').toLowerCase();
  var hideProbFigs = (figMode === 'hint' || figMode === 'solution');
  function pushFig(raw, isSpoiler, defLabel) {
    if (!raw) return;
    if (typeof raw === 'string') {
      if (raw.trim().indexOf('<svg') >= 0) {
        list.push({ svg: raw, label: defLabel, caption: '', spoiler: !!isSpoiler, spotlight: null });
      }
      return;
    }
    if (typeof raw === 'object' && raw.svg) {
      var rawCap = raw.caption || '';
      var lbl = raw.tabLabel || raw.title || defLabel;
      if (rawCap && v26TextsOverlap(rawCap, lbl)) rawCap = '';
      list.push({
        svg: raw.svg,
        motion: raw.motion || null,
        label: v26MakeShortTabLabel(lbl, defLabel),
        caption: rawCap,
        spoiler: !!isSpoiler,
        spotlight: Array.isArray(raw.spotlight) ? raw.spotlight : null
      });
    }
  }
  var pIdx = 0;
  if (Array.isArray(item.diagrams)) {
    item.diagrams.forEach(function(d) {
      pIdx++;
      pushFig(d, hideProbFigs, hideProbFigs ? ('② 도면 힌트 ' + (pIdx > 1 ? pIdx : '')).trim() : (pIdx === 1 ? '① 문제 도면' : ('① 문제 도면 ' + pIdx)));
    });
  }
  if (item.diagram) { pIdx++; pushFig(item.diagram, hideProbFigs, hideProbFigs ? '② 도면 힌트' : (pIdx === 1 ? '① 문제 도면' : ('① 문제 도면 ' + pIdx))); }
  if (item.svg) { pIdx++; pushFig(item.svg, hideProbFigs, hideProbFigs ? '② 도면 힌트' : (pIdx === 1 ? '① 문제 도면' : ('① 문제 도면 ' + pIdx))); }

  // Schematic split renderer: show given+goal('?') schematic BEFORE solving, reveal numeric overlay AFTER opening solution
  if (item.schematic && typeof item.schematic === 'object') {
    var maskedSpec = v26MaskSchematicSpec(item.schematic, item);
    var givenSvg = v26RenderSchematicSvg(maskedSpec);
    var solvedSvg = v26RenderSchematicSvg(item.schematic);
    if (givenSvg) {
      list.push({ svg: givenSvg, label: '① 문제 개략도', caption: '', spoiler: false, spotlight: null, isSchematicGiven: true });
    }
    if (solvedSvg && solvedSvg !== givenSvg) {
      list.push({ svg: solvedSvg, label: '② 풀이 수치 개략도', caption: '', spoiler: true, spotlight: null, isSchematicSolved: true });
    }
  }

  var sIdx = 0;
  if (Array.isArray(item.solutionDiagrams)) {
    item.solutionDiagrams.forEach(function(d) {
      sIdx++;
      pushFig(d, true, sIdx === 1 ? '② 풀이 도면 / FBD' : ('② 풀이 도면 ' + sIdx));
    });
  }
  if (item.hintSvg) {
    pushFig(item.hintSvg, true, '② 도면 힌트');
  }
  return list;
}

function renderStateTableHtml(st, showResults, item) {
  if (!st || !Array.isArray(st.rows) || !st.rows.length) return '';
  // Some boards contain solved column names, reaction balances or intermediate
  // values in row captions. They are a solution aid, not problem data.
  if (st.solutionOnly === true && !showResults) return '';
  var cols = Array.isArray(st.cols) ? st.cols : [];
  var stPromptNums = (!showResults && item) ? v26ExtractNumericTokens([item.prompt || '', psText(item.given || ''), psText(item.find || ''), item.title || ''].join(' ')) : null;
  var stAnsNums = (!showResults && item) ? v26ExtractNumericTokens(psText(item.answer || '')) : null;
  function cellLeaksFinalAnswer(valStr) {
    if (!stAnsNums || !Object.keys(stAnsNums).length) return false;
    var nums = v26ExtractNumericTokens(valStr);
    return Object.keys(nums).some(function(k) { return stAnsNums[k] && !stPromptNums[k]; });
  }
  var bodyRows = st.rows.map(function(r) {
    var cells = Array.isArray(r) ? r : (r && Array.isArray(r.cells) ? r.cells : [r]);
    if (cells.length === 1) {
      var raw = psText(cells[0]);
      if (!showResults && item && stAnsNums) {
        raw = v26MaskSchematicString(raw, stPromptNums, stAnsNums, false);
      }
      if (raw.indexOf('구분:') === 0) {
        return '<tr class="st-band"><th colspan="' + Math.max(1, cols.length) + '">' + fmtText(raw.slice(3).trim()) + '</th></tr>';
      }
      return '<tr class="st-grp"><th colspan="' + Math.max(1, cols.length) + '">' + fmtText(raw) + '</th></tr>';
    }
    return '<tr>' + cells.map(function(c, ci) {
      if (c && typeof c === 'object' && !Array.isArray(c)) {
        if (!showResults && (c.k === 'goal' || c.k === 'calc')) {
          return '<td class="st-unfilled" aria-label="풀이에서 확인">?</td>';
        }
        var rawV = String(c.v == null ? '' : c.v);
        if (!showResults && ci > 0 && c.k !== 'given' && cellLeaksFinalAnswer(rawV)) {
          return '<td class="st-unfilled" aria-label="풀이에서 확인">?</td>';
        }
        var k = c.k ? ' class="st-c-' + esc(String(c.k)) + '"' : '';
        return '<td' + k + '>' + fmtText(rawV) + '</td>';
      }
      var rawStr = String(c == null ? '' : c);
      if (!showResults && ci > 0 && cellLeaksFinalAnswer(rawStr)) {
        return '<td class="st-unfilled" aria-label="풀이에서 확인">?</td>';
      }
      return '<td>' + fmtText(rawStr) + '</td>';
    }).join('') + '</tr>';
  }).join('');
  return '<div class="ps-board"><table class="tv-table">' +
    (cols.length ? '<thead><tr>' + cols.map(function(c) { return '<th>' + fmtText(String(c)) + '</th>'; }).join('') + '</tr></thead>' : '') +
    '<tbody>' + bodyRows + '</tbody></table></div>';
}

var OUTLINE_STAGE_LABELS = {
  given: '주어진 조건',
  assume: '가정',
  governing: '지배 방정식',
  analysis: '풀이 과정',
  answer: '결론',
  check: '검산·확인'
};

function presolvedSteps(item) {
  if (Array.isArray(item.solution) && item.solution.length) return item.solution;
  if (item.solution && !Array.isArray(item.solution)) return [item.solution];
  return Array.isArray(item.steps) ? item.steps : [];
}

function renderSingleOutlineStepInner(st) {
  if (typeof st === 'string') return fmtText(st);
  if (!st || typeof st !== 'object') return '';
  var parts = [];
  if (st.text || st.say) parts.push('<div>' + fmtText(st.text || st.say) + '</div>');
  if (st.equation || st.eq) {
    var eq = st.equation || st.eq;
    var rawEq = !st.equation && typeof eq === 'string' && !/[가-힣]|\\[([]/.test(eq);
    parts.push('<div class="sol-step-eq">' + (rawEq ? v26KatexToString('\\displaystyle ' + eq, false) : v26RenderWholeMath(eq)) + '</div>');
  }
  if (Array.isArray(st.equations) && st.equations.length) {
    st.equations.forEach(function(eq) {
      if (eq) parts.push('<div class="sol-step-eq">' + v26RenderWholeMath(eq) + '</div>');
    });
  }
  return parts.join('');
}

function renderSolutionOutlineHtml(steps) {
  if (!Array.isArray(steps) || !steps.length) return '';
  var setupItems = [];
  var stageBuckets = [];
  var curBucket = null;
  var hasStage = steps.some(function(st) { return st && typeof st === 'object' && st.stage; });

  if (!hasStage) {
    return '<ol style="margin:8px 0 0 18px;font-size:0.95em;line-height:1.78;">' +
      steps.map(function(st, idx) {
        return '<li class="prob-outline-step" data-step-idx="' + (idx + 1) + '">' + renderSingleOutlineStepInner(st) + '</li>';
      }).join('') + '</ol>';
  }

  steps.forEach(function(st) {
    var isObj = st && typeof st === 'object' && !Array.isArray(st);
    var stage = (isObj && st.stage) || (curBucket ? curBucket.stage : 'analysis');
    if (stage === 'given' || stage === 'assume') {
      setupItems.push({ stage: stage, st: st });
      return;
    }
    if (!curBucket || curBucket.stage !== stage) {
      curBucket = { stage: stage, items: [] };
      stageBuckets.push(curBucket);
    }
    curBucket.items.push(st);
  });

  var html = '';
  if (setupItems.length) {
    html += '<div class="sol-setup-board">' + setupItems.map(function(x) {
      return '<div><strong>' + esc(OUTLINE_STAGE_LABELS[x.stage] || x.stage) + ':</strong> ' + renderSingleOutlineStepInner(x.st) + '</div>';
    }).join('') + '</div>';
  }
  var stepCounter = 0;
  html += stageBuckets.map(function(b) {
    return '<div class="sol-stage">' +
      '<div class="sol-stage-head">' + esc(OUTLINE_STAGE_LABELS[b.stage] || b.stage) + '</div>' +
      '<ol style="margin:4px 0 0 18px;font-size:0.95em;line-height:1.78;">' +
        b.items.map(function(st) {
          stepCounter++;
          return '<li class="prob-outline-step" data-step-idx="' + stepCounter + '">' + renderSingleOutlineStepInner(st) + '</li>';
        }).join('') +
      '</ol>' +
    '</div>';
  }).join('');
  return html;
}

function checkpointBannerHtml(q) {
  if (!q || !q.checkpoint || typeof q.checkpoint !== 'object') return '';
  var cp = q.checkpoint;
  var meta = '복습 체크포인트' + (cp.range ? ' · ' + cp.range + ' 누적 점검' : '') + (cp.minutes ? ' · 약 ' + cp.minutes + '분' : '');
  var secs = getSections();
  var secMap = {};
  secs.forEach(function(s) { secMap[s.id] = s; });
  var chips = (cp.sections || []).map(function(sid) {
    var canon = resolveCanonicalSecId(sid);
    var info = secMap[canon];
    if (!info) return '';
    return '<button type="button" class="cp-chip" data-cp-sec="' + esc(info.id) + '" onclick="jumpToSectionTheory(\'' + esc(info.id) + '\')">' + esc(info.num + ' · ' + info.heading) + '</button>';
  }).filter(Boolean).join('');
  return '<div class="cp-banner"><div class="cp-title">🧭 ' + esc(meta) + '</div>' +
    (chips ? '<div class="cp-chips">' + chips + '</div>' : '') + '</div>';
}

function renderRelatedFormulasHtml(item) {
  var rfs = (item && Array.isArray(item.relatedFormulas)) ? item.relatedFormulas : [];
  if (!rfs.length) return '';
  var fMap = {};
  ((CH && CH.derivation && CH.derivation.formulas) || []).forEach(function(f) {
    if (f && f.id) fMap[f.id] = f.name || f.title || f.id;
  });
  var chips = rfs.map(function(fid) {
    var label = fMap[fid] || fid;
    return '<a class="cp-chip int-link" href="#formula-' + esc(fid) + '">📐 ' + esc(label) + '</a>';
  }).join('');
  return '<div class="related-formulas-row"><span style="font-weight:800;color:var(--ink-muted);">관련 공식:</span>' + chips + '</div>';
}

function renderFigureSlotsHtml(p) {
  if (!p || !Array.isArray(p.figureSlots) || !p.figureSlots.length) return '';
  var picked = APP.figSlotPick[p.id] || {};
  var hasOpts = p.figureSlots.some(function(sl) { return sl && ((sl.options && sl.options.length) || (sl.choices && sl.choices.length)); });
  var hasVals = p.figureSlots.some(function(sl) { return sl && sl.value != null && String(sl.value).trim() !== ''; });
  if (!hasOpts && !hasVals) return '';
  return '<div style="margin:8px 0;padding:8px 11px;background:var(--paper-alt);border:1px solid var(--line);border-radius:8px;display:flex;flex-direction:column;gap:6px;">' +
    '<div style="font-size:var(--fs-small);font-weight:800;color:var(--accent);">📐 도면 조건 슬롯 확인</div>' +
    p.figureSlots.map(function(sl, idx) {
      var sid = sl.id || sl.slot || ('slot-' + idx);
      var cur = picked[sid] || '';
      var opts = sl.options || sl.choices || [];
      if (!opts.length && sl.value != null) {
        var rev = !!cur;
        var valStr = String(sl.value);
        return '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:var(--fs-body);">' +
          '<strong>' + fmtOne(sl.label || sl.prompt || ('도면 조건 ' + (idx + 1))) + ':</strong>' +
          '<button type="button" class="blank-btn blankbtn' + (rev ? ' revealed filled' : '') + '" onclick="pickFigureSlot(\'' + esc(p.id) + '\',\'' + esc(sid) + '\',\'' + (rev ? '' : '1') + '\')">' +
            (rev ? fmtOne(valStr) : esc(v26BlankPlaceholder(valStr))) +
          '</button>' +
        '</div>';
      }
      return '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:5px;font-size:var(--fs-small);">' +
        '<strong>' + fmtOne(sl.label || sl.prompt || ('조건 ' + (idx + 1))) + ':</strong>' +
        opts.map(function(o) {
          var ov = typeof o === 'string' ? o : (o.value || o.id || o.label || '');
          var ol = typeof o === 'string' ? o : (o.label || ov);
          var on = cur === ov;
          return '<button type="button" class="pill-btn' + (on ? ' active' : '') + '" onclick="pickFigureSlot(\'' + esc(p.id) + '\',\'' + esc(sid) + '\',\'' + esc(ov) + '\')">' + fmtOne(ol) + '</button>';
        }).join('') +
      '</div>';
    }).join('') +
  '</div>';
}

function pickFigureSlot(pid, sid, val) {
  if (!APP.figSlotPick[pid]) APP.figSlotPick[pid] = {};
  APP.figSlotPick[pid][sid] = val;
  renderMain();
}

function renderProbSplitBodyHtml(cardDomId, figs, rightHtml, opts) {
  opts = opts || {};
  if (!figs || !figs.length) return '<div class="prob-single-col">' + rightHtml + '</div>';
  var solOpen = !!opts.solOpen;
  var hasProblemFig = figs.some(function(f) { return !f.spoiler; });
  var collapsed = !hasProblemFig && !solOpen;
  var activeIdx = 0;
  var visibleTabCount = figs.filter(function(f) { return !f.spoiler || solOpen; }).length;
  var tabsHtml = figs.map(function(f, idx) {
    var hiddenAttr = (f.spoiler && !solOpen) ? ' hidden' : '';
    var actCls = idx === activeIdx ? ' active' : '';
    return '<button type="button" class="prob-fig-tab' + actCls + '" data-fig-idx="' + idx + '"' +
      (f.spoiler ? ' data-spoiler="1"' : '') + hiddenAttr +
      ' onclick="switchProbFigTab(this)">' + esc(f.label) + '</button>';
  }).join('');
  var panesHtml = figs.map(function(f, idx) {
    var actCls = idx === activeIdx ? ' active' : '';
    var spotAttr = '';
    if (f.spotlight && f.spotlight.length) {
      var groups = f.spotlight.map(function(sp) { return (sp && (sp.group || sp.id || sp.selector)) || ''; });
      spotAttr = ' data-spotlight-groups="' + esc(JSON.stringify(groups)) + '"';
    }
    // 같은 카드 내 SVG도 개별 조작 상태를 갖는다. 힌트·풀이 공개 여부는 기존 pane을 따른다.
    var motionId = 'train-motion-' + cardDomId + '-' + idx;
    var controls = f.motion && typeof motionBar === 'function'
      ? motionBar({ id: motionId, motion: f.motion, caption: f.caption }) : '';
    var motionAttr = controls ? ' id="' + esc(motionId) + '"' : '';
    return '<div class="prob-fig-pane' + actCls + '" data-fig-idx="' + idx + '"' + spotAttr + '>' +
      '<div class="diagram-box"' + motionAttr + '>' + f.svg + controls + '</div>' +
      (f.caption ? '<div class="prob-fig-caption">' + fmtOne(f.caption) + '</div>' : '') +
    '</div>';
  }).join('');
  var hintBtnHtml = !hasProblemFig
    ? '<div style="margin-top:6px;' + (solOpen ? 'display:none;' : '') + '"><button type="button" class="pill-btn prob-hint-open-btn" aria-expanded="false" onclick="revealProbSpoilerFig(\'' + esc(cardDomId) + '\')">📐 도면 힌트 보기</button></div>'
    : '';
  var figBarHtml = (figs.length >= 2)
    ? '<div class="prob-fig-bar"><div class="prob-fig-tabs">' + tabsHtml + '</div><span class="prob-fig-status">단계 호버·클릭 시 라벨 강조</span></div>'
    : '<div class="prob-fig-bar"><span class="prob-fig-status">단계 호버·클릭 시 라벨 강조</span></div>';
  return '<div class="prob-split-layout' + (collapsed ? ' prob-split-collapsed' : '') + '" data-split-card="' + esc(cardDomId) + '"' + (solOpen ? ' data-all-shown="1"' : '') + (!hasProblemFig ? ' data-spoiler-only="1"' : '') + '>' +
    '<div class="prob-split-fig">' +
      (visibleTabCount >= 1 || figs.length >= 1 ? figBarHtml : '') +
      panesHtml +
    '</div>' +
    '<div class="prob-split-steps">' + hintBtnHtml + rightHtml + '</div>' +
  '</div>';
}

function isReserveTwinPractice(pr, allPractice) {
  if (!pr) return false;
  if (pr.reserveTwin === true) return true;
  if (typeof pr.id === 'string' && /-r$/.test(pr.id)) {
    var baseId = pr.id.slice(0, -2);
    return (allPractice || []).some(function(x) { return x && x.id === baseId; });
  }
  return false;
}

function toggleReserveTwins() {
  APP.showReserveTwins = !APP.showReserveTwins;
  saveV26ViewState();
  renderMain();
}

function orderVisiblePracticesWithTwins(list, allPractice, auditAll) {
  var byId = {};
  (list || []).forEach(function(p) { if (p && p.id) byId[p.id] = p; });
  var emitted = {};
  var out = [];
  (list || []).forEach(function(pr) {
    if (!pr || !pr.id || emitted[pr.id]) return;
    var isTwin = isReserveTwinPractice(pr, allPractice);
    var visible = !isTwin || auditAll || APP.showReserveTwins || !!(APP.prescribedPracticeTwins && APP.prescribedPracticeTwins[pr.id]);
    if (!visible) return;
    if (isTwin && /-r$/.test(pr.id)) {
      var baseId = pr.id.slice(0, -2);
      if (byId[baseId] && !emitted[baseId]) return;
    }
    emitted[pr.id] = true;
    out.push(pr);
    var twinId = pr.id + '-r';
    var twin = byId[twinId];
    if (twin && !emitted[twinId] && (auditAll || APP.showReserveTwins || !!(APP.prescribedPracticeTwins && APP.prescribedPracticeTwins[twinId]))) {
      emitted[twinId] = true;
      out.push(twin);
    }
  });
  return out;
}

// 앞 단계의 설명에 뒤 빈칸의 답이 나오는 경우가 있다. 모두 연 뒤에만 근거를 모은다.
function practiceExplanationHtml(blanks, st, summary) {
  var full = st.peekMode || (st.touched && blanks.every(function(b) { return st.openMap[b.id]; }));
  if (!full) return fmtText(st.activeExplain || '');
  var lines = [], seen = new Set();
  blanks.forEach(function(b, i) {
    var pieces = [];
    [b.why, b.explanation].forEach(function(raw) {
      if (typeof raw !== 'string' || !raw.trim() || seen.has(raw.trim())) return;
      seen.add(raw.trim());
      pieces.push(fmtText(raw));
    });
    if (!pieces.length) return;
    var head = blanks.length > 1 ? '<strong>' + (i + 1) + '번 칸</strong> ' : '';
    lines.push('<div class="prac-reason">' + head + pieces.join(' ') + '</div>');
  });
  // 문항 전체의 해설도 모든 칸이 열린 뒤에만 표시한다.
  if (typeof summary === 'string' && summary.trim() && !seen.has(summary.trim())) {
    lines.push('<div class="prac-reason prac-summary">' + fmtText(summary.trim()) + '</div>');
  }
  return lines.join('') || fmtText(st.activeExplain || '');
}

function renderPracticeCardHtml(pr, forceOpen) {
  var st = APP.pracBlanks[pr.id];
  if (!st) return '';
  var viewSt = forceOpen ? { openMap: st.openMap, fadeK: st.fadeK, peekMode: true, activeExplain: st.activeExplain } : st;
  var blanks = pr.blanks || [];
  var bMap = {};
  blanks.forEach(function(b) { bMap[b.id] = b; });
  var renderedTpl = renderPracticeSolutionTemplate(pr, viewSt, bMap);
  var figs = collectCardFigures(pr);
  var assumpList = Array.isArray(pr.assumptions) ? pr.assumptions : (pr.assumptions ? [pr.assumptions] : []);
  var assumpHtml = assumpList.length
    ? '<div class="deriv-assump-box" style="margin-bottom:6px;"><strong>가정·조건:</strong> <span class="deriv-assump-chips">' + assumpList.map(function(a) { return '<span class="deriv-assump-chip">' + fmtOne(a) + '</span>'; }).join('') + '</span></div>'
    : '';
  var stTblHtml = viewSt.peekMode ? renderSolutionBoard(pr) : renderStateTableHtml(pr.stateTable, false, pr);
  var promptHtml = '<div style="font-size:var(--fs-body);color:var(--ink);background:var(--paper-alt);padding:9px 12px;border-radius:7px;margin-bottom:6px;line-height:1.74;">' + fmtSubqPrompt(glossedPrompt(pr)) + '</div>';
  var ctrlHtml = '<div class="prob-action-bar" style="border-top:none;padding-top:0;margin-top:4px;margin-bottom:6px;">' +
    (blanks.length > 1 ? '<button type="button" class="pill-btn' + (!viewSt.peekMode && viewSt.fadeK === 1 ? ' active' : '') + '" onclick="setPracFade(\'' + esc(pr.id) + '\',1)">마지막 1칸</button>' : '') +
    (blanks.length > 1 ? '<button type="button" class="pill-btn' + (!viewSt.peekMode && viewSt.fadeK === blanks.length ? ' active' : '') + '" onclick="setPracFade(\'' + esc(pr.id) + '\',' + blanks.length + ')">전체 빈칸</button>' : '') +
    '<button type="button" class="pill-btn' + (viewSt.peekMode ? ' active' : '') + '" onclick="togglePracPeek(\'' + esc(pr.id) + '\')">' + (viewSt.peekMode ? '풀이 가리기' : '전체 보기') + '</button>' +
  '</div>';
  var gradeBarHtml = '<div class="prob-action-bar">' +
    renderSelfGradeInlineBtns('prac', pr.id, false) +
  '</div>';
  var stepsHtml = assumpHtml + stTblHtml + '<div>' + renderedTpl + '</div>' +
    '<div class="blank-explain-bar">' + practiceExplanationHtml(blanks, viewSt, pr.explanation) + '</div>' +
    gradeBarHtml +
    renderRelatedFormulasHtml(pr);
  var bodyHtml = renderProbSplitBodyHtml('prac-' + pr.id, figs, promptHtml + ctrlHtml + stepsHtml, { solOpen: !!viewSt.peekMode });
  var isPrescribedTwin = !!(APP.prescribedPracticeTwins && APP.prescribedPracticeTwins[pr.id]);
  var isTwinCard = isReserveTwinPractice(pr, (CH && CH.practice) || []);
  var twinBadgeHtml = isPrescribedTwin
    ? '<span class="deck-prescribe-badge">💡 동형 약점 보강</span>'
    : (isTwinCard ? '<span class="wb-badge" style="margin-bottom:0;background:var(--tok-r-bg);color:var(--tok-r);">🔁 2회독 변형</span>' : '');
  var isQuantPrac = v26IsQuantitativeCard(pr);
  return '<div class="worked-card" id="prac-' + esc(pr.id) + '">' +
    '<div class="prob-card-head">' +
      '<span class="wb-badge" style="margin-bottom:0;background:var(--tok-p-bg);color:var(--tok-p);">' +
        (isQuantPrac ? '✏️ 손계산 빈칸 연습' : '✏️ 원리 판정 빈칸 연습') +
      '</span>' +
      twinBadgeHtml +
      (pr.title ? '<strong style="font-size:var(--fs-body);">' + fmtOne(pr.title) + '</strong>' : '') +
    '</div>' +
    bodyHtml +
  '</div>';
}

function clickPracBlank(prId, bid) {
  var pr = ((CH && CH.practice) || []).filter(function(x) { return x.id === prId; })[0];
  if (!pr) return;
  var st = APP.pracBlanks[prId];
  st.touched = true;
  st.peekMode = false;
  st.openMap[bid] = !st.openMap[bid];
  var bObj = (pr.blanks || []).filter(function(x) { return x.id === bid; })[0];
  st.activeExplain = (st.openMap[bid] && bObj) ? (bObj.why || bObj.hint || '이 칸의 값을 확인했습니다.') : '빈칸을 다시 가렸습니다.';
  saveV26ViewState();
  renderMain();
}

function setPracFade(prId, k) {
  var pr = ((CH && CH.practice) || []).filter(function(x) { return x.id === prId; })[0];
  if (!pr) return;
  var st = APP.pracBlanks[prId];
  st.touched = true;
  st.peekMode = false;
  st.fadeK = k;
  var blanks = pr.blanks || [];
  blanks.forEach(function(b, idx) { st.openMap[b.id] = (idx < blanks.length - k); });
  st.activeExplain = k === blanks.length ? '전 단계를 빈칸으로 두었습니다.' : '마지막 핵심 단계만 직접 채우도록 설정했습니다.';
  saveV26ViewState();
  renderMain();
}

function togglePracPeek(prId) {
  var st = APP.pracBlanks[prId];
  if (!st) return;
  st.touched = true;
  st.peekMode = !st.peekMode;
  st.activeExplain = st.peekMode ? '전체 정답을 펼쳐 두었습니다.' : '빈칸 연습 상태로 돌아왔습니다.';
  saveV26ViewState();
  renderMain();
}

function getDiffBadgeLabel(p) {
  if (!p) return '기초';
  if (typeof p.level === 'number' && p.level >= 8) return '심화 (Lv.' + p.level + ')';
  if (p.difficulty && DIFF_LABEL_MAP[p.difficulty]) return DIFF_LABEL_MAP[p.difficulty];
  if (p.level) return '난이도 ' + p.level;
  return '기초';
}

function passesRedoFilter(kind, id) {
  if (APP.redoFilter === 'all') return true;
  var mk = (kind === 'tb' ? APP.tbMarks : APP.probMarks)[id] || '';
  if (APP.redoFilter === 'x') return mk === 'x';
  return mk === 'x' || mk === 'tri';
}

function setV26ProblemGrade(kind, id, mark, fromDeck) {
  if (!id) return;
  var domId = (kind === 'tb' ? 'ps-' : (kind === 'prac' ? 'prac-' : 'prob-')) + id;
  APP.lastGradedCardId = domId;
  // Preserve open <details> state and viewport button offset across renderMain()
  var openDetailsCards = [];
  Array.prototype.forEach.call(document.querySelectorAll('[id] > .prob-split-layout details.prob-sol-details[open], [id] > .prob-single-col details.prob-sol-details[open], [id] details.prob-sol-details[open]'), function(det) {
    var host = det.closest('[id^="prob-"], [id^="prac-"], [id^="ps-"]');
    if (host && host.id && openDetailsCards.indexOf(host.id) < 0) openDetailsCards.push(host.id);
  });
  var anchorCard = document.getElementById(domId);
  var anchorBar = anchorCard ? (anchorCard.querySelector('.prob-action-bar') || anchorCard) : null;
  var prevBarTop = anchorBar ? anchorBar.getBoundingClientRect().top : null;

  var field = kind === 'tb' ? 'tbMarks' : 'probMarks';
  var tsKey = (kind === 'tb' ? 'tb:' : (kind === 'prac' ? 'p:' : 'q:')) + id;
  var res = withChapterMarks(function(latest) {
    var store = latest[field];
    if (store[id] !== APP[field][id] || latest.markAt[tsKey] !== APP.markAt[tsKey] ||
        latest.markReset[tsKey] !== APP.markReset[tsKey]) return false;
    var prev = store[id] || '';
    if (prev === mark) {
      delete store[id];
      delete latest.markAt[tsKey];
      latest.markReset[tsKey] = (Number(latest.markReset[tsKey]) || 0) + 1;
    } else {
      store[id] = mark;
      latest.markAt[tsKey] = Math.max(Date.now(), (Number(latest.markAt[tsKey]) || 0) + 1);
      if (mark === 'tri' || mark === 'x') {
        var allPracs = (CH && CH.practice) || [];
        var twinId = id + '-r';
        if (allPracs.some(function(x) { return x && x.id === twinId; })) {
          if (!APP.prescribedPracticeTwins) APP.prescribedPracticeTwins = {};
          APP.prescribedPracticeTwins[twinId] = true;
        }
        if (fromDeck) {
          APP.deckRevealed[kind + ':' + id] = true;
          prescribeIsomorphicForWeakness(kind, id);
        }
      } else if (fromDeck) {
        APP.deckRevealed[kind + ':' + id] = true;
      }
    }
    return true;
  });
  function restoreAfterGrade() {
    openDetailsCards.forEach(function(cid) {
      var host = document.getElementById(cid);
      var det = host && host.querySelector('details.prob-sol-details');
      if (det) {
        det.open = true;
        var sp = host.querySelector('.prob-split-layout');
        if (sp && typeof syncProbSpoilerFig === 'function') syncProbSpoilerFig(sp);
      }
    });
    if (prevBarTop != null) {
      var nextCard = document.getElementById(domId);
      var nextBar = nextCard ? (nextCard.querySelector('.prob-action-bar') || nextCard) : null;
      if (nextBar) {
        var visTop = v26VisibleTopY();
        var nextTop = nextBar.getBoundingClientRect().top;
        var desiredTop = Math.max(visTop + 14, prevBarTop);
        if (Math.abs(nextTop - desiredTop) > 4) {
          window.scrollTo(0, Math.max(0, window.scrollY + (nextTop - desiredTop)));
        }
      }
    }
    captureCurrentTabScroll();
    saveV26ViewState();
  }
  if (res && typeof res.then === 'function') {
    return res.then(function(v) { restoreAfterGrade(); return v; });
  }
  restoreAfterGrade();
  return res;
}

function renderSelfGradeInlineBtns(kind, id, fromDeck) {
  if (!id) return '';
  var cur = (kind === 'tb' ? APP.tbMarks : APP.probMarks)[id] || '';
  var dArg = fromDeck ? ',true' : ',false';
  return '<span class="grade-strip" style="display:inline-flex;flex-wrap:wrap;align-items:center;gap:5px;">' +
    '<button type="button" class="pill-btn' + (cur === 'o' ? ' active' : '') + '" onclick="setV26ProblemGrade(\'' + kind + '\',\'' + esc(id) + '\',\'o\'' + dArg + ')">⭕ 잘 풀림</button>' +
    '<button type="button" class="pill-btn' + (cur === 'tri' ? ' active' : '') + '" onclick="setV26ProblemGrade(\'' + kind + '\',\'' + esc(id) + '\',\'tri\'' + dArg + ')">🔺 애매·힌트</button>' +
    '<button type="button" class="pill-btn' + (cur === 'x' ? ' active' : '') + '" onclick="setV26ProblemGrade(\'' + kind + '\',\'' + esc(id) + '\',\'x\'' + dArg + ')">❌ 막힘</button>' +
  '</span>';
}

function renderProblemCardHtml(p, forceOpen) {
  var enOpen = !!forceOpen || !!APP.probKoOpen[p.id];
  var tState = APP.probTimers[p.id] || { running: false, elapsedSec: 0, done: false };
  var parSec = p.parTimeSec || (p.difficulty === 'advanced' ? 300 : 180);
  var speedBadge = '';
  if (tState.done) {
    var ratio = tState.elapsedSec / parSec;
    var tag = ratio < 0.7 ? '빠름' : (ratio <= 1.5 ? '적정 시간' : '시간 초과');
    speedBadge = '<span style="font-size:var(--fs-small);font-weight:800;color:var(--tok-ym);">소요 ' + tState.elapsedSec + '초 (' + tag + ')</span>';
  }
  var pickedErr = APP.probErrorTag[p.id] || '';
  var isPickedTarget = APP.selectedItemId === ('prob-' + p.id);
  var lvlLabel = getDiffBadgeLabel(p);
  var figs = collectCardFigures(p);
  var outlineHtml = renderSolutionOutlineHtml(p.solutionOutline);
  var stTblHtml = renderStateTableHtml(p.stateTable, false, p);
  var cpHtml = checkpointBannerHtml(p);
  var slotsHtml = renderFigureSlotsHtml(p);
  var cleanAns = stripAnsPrefix(psText(p.answer || ''));
  var errTagsHtml = ERROR_CAUSE_TAGS.map(function(et) {
    var act = pickedErr === et.code ? ' active' : '';
    var nextVal = pickedErr === et.code ? '' : et.code;
    return '<button type="button" class="pill-btn' + act + '" onclick="APP.probErrorTag[\'' + esc(p.id) + '\']=\'' + nextVal + '\';renderMain();">' + esc(et.label) + '</button>';
  }).join('');
  var actionBarHtml =
    '<div class="prob-action-bar">' +
      '<button type="button" class="pill-btn' + (tState.running ? ' active' : '') + '" onclick="toggleProbTimer(\'' + esc(p.id) + '\',' + parSec + ')">' +
        (tState.running ? '⏸ 완료 기록' : (tState.done ? '↺ 타이머 초기화' : ('▶ 풀이 타이머 (' + Math.max(1, Math.round(parSec / 60)) + '분)'))) +
      '</button>' +
      speedBadge +
      renderSelfGradeInlineBtns('q', p.id, false) +
      (p.promptEn ? '<button type="button" class="pill-btn' + (enOpen ? ' active' : '') + '" onclick="APP.probKoOpen[\'' + esc(p.id) + '\']=!APP.probKoOpen[\'' + esc(p.id) + '\'];renderMain();">' + (enOpen ? '영문 닫기' : '영문 병기') + '</button>' : '') +
    '</div>';
  var solOpen = !!forceOpen || !!tState.done;
  var solDetailsHtml =
    actionBarHtml +
    '<details class="prob-sol-details"' + (solOpen ? ' open' : '') + '>' +
      '<summary>정답 및 해설 확인</summary>' +
      (cleanAns ? '<div class="ps-stage-ans"><strong>정답:</strong> ' + fmtText(cleanAns) + '</div>' : '') +
      renderSolutionBoard(p, { skipSchematic: figs.length > 0 }) + outlineHtml +
      renderRelatedFormulasHtml(p) +
      renderPrincipleRecallBoxHtml(p.section, p, (APP.probMarks[p.id] === 'tri' || APP.probMarks[p.id] === 'x' || !!forceOpen)) +
      '<div style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--line);">' +
        '<div style="font-size:var(--fs-micro);font-weight:800;color:var(--ink-muted);margin-bottom:5px;">오답·실수 원인 기록 (선택):</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:5px;">' + errTagsHtml + '</div>' +
      '</div>' +
    '</details>';
  var probPromptBlock =
    cpHtml +
    '<div style="font-weight:600;line-height:1.76;">' + fmtSubqPrompt(glossedPrompt(p)) + '</div>' +
    ((p.promptEn && enOpen) ? '<div style="margin-top:8px;padding:9px 12px;background:var(--tok-p-bg);border-left:3px solid var(--tok-p);border-radius:6px;font-size:0.93em;">' + fmtText(p.promptEn) + '</div>' : '') +
    stTblHtml +
    slotsHtml;
  var probBodyHtml = renderProbSplitBodyHtml('prob-' + p.id, figs, probPromptBlock + solDetailsHtml, { solOpen: solOpen });
  return '<div class="worked-card"' + (isPickedTarget ? ' style="border:2px solid var(--accent);"' : '') + ' id="prob-' + esc(p.id) + '">' +
    '<div class="prob-card-head">' +
      '<span class="wb-badge" style="margin-bottom:0;">🏆 실전 연습문제 · ' + esc(lvlLabel) + (p.title ? ' — ' + fmtOne(p.title) : '') + (p.points ? ' (' + p.points + '점)' : '') + '</span>' +
      (isPickedTarget ? '<span class="wb-badge" style="margin-bottom:0;background:var(--accent-soft);color:var(--accent);">🎯 선택한 문항</span>' : '') +
    '</div>' +
    probBodyHtml +
  '</div>';
}

// Pillar 5: 2-Column Clickable Warmup Tiles (Structured inline blank slots + legacy toggle)
function renderSectionWarmupsHtml(sec, forceOpen) {
  var wus = (sec && sec.warmups && sec.warmups.length) ? sec.warmups : [];
  if (!wus.length && sec && Array.isArray(sec.comprehensionChecks) && sec.comprehensionChecks.length) {
    wus = sec.comprehensionChecks.map(function(cc, idx) {
      return {
        id: cc.id || (sec.id + '-cc-' + (idx + 1)),
        title: cc.title || '개념 이해 점검',
        prompt: cc.question || cc.prompt || '',
        answer: cc.answer || cc.explanation || ''
      };
    });
  }
  if (!wus.length) return '';
  if (!APP.warmupSlotOpen) APP.warmupSlotOpen = {};
  return '<div class="worked-card warmup-zone-card" style="background:var(--paper-alt);">' +
    '<div class="prob-card-head">' +
      '<span class="wb-badge" style="margin-bottom:0;background:var(--accent-soft);color:var(--accent);">⚡ 기초 워밍업 점검 (' + wus.length + '문항)</span>' +
      '<span style="font-size:var(--fs-small);font-weight:700;color:var(--ink-muted);">빈칸 슬롯이나 카드를 클릭해 1~2걸음 핵심 답을 바로 확인하세요</span>' +
    '</div>' +
    '<div class="warmup-grid">' +
      wus.map(function(wu, idx) {
        var wid = wu.id || (sec.id + '-wu-' + (idx + 1));
        var isOpen = !!forceOpen || !!APP.warmupOpen[wid];
        var titleTag = (wu.title && wu.title !== '기초 워밍업 확인') ? (' <strong style="color:var(--accent);">[' + fmtOne(wu.title) + ']</strong>') : '';
        if (Array.isArray(wu.items) && wu.items.length) {
          var allSlotsOpen = isOpen || wu.items.every(function(_it, si) { return !!APP.warmupSlotOpen[wid + ':' + si]; });
          var itemsHtml = '<ul class="warmup-slot-list">' + wu.items.map(function(it, si) {
            var sk = wid + ':' + si;
            var sOpen = !!forceOpen || isOpen || !!APP.warmupSlotOpen[sk];
            var ansTxt = it.blank || it.answer || '';
            var isProse = isBlankAnswerProse(ansTxt);
            var ansHtml = v26RenderBlankAnswerHtml(ansTxt);
            var ph = esc(v26BlankPlaceholder(ansTxt));
            return '<li class="warmup-slot-row">' +
              '<span class="warmup-slot-lbl">' + fmtOne(it.label || '') + '</span>' +
              '<button type="button" class="blank-btn blankbtn' + (sOpen ? ' revealed filled' : '') + (isProse ? ' blank-prose' : '') + '" onclick="event.stopPropagation();toggleWarmupSlot(\'' + esc(wid) + '\',' + si + ',' + wu.items.length + ')">' +
                (sOpen ? ansHtml : ph) +
              '</button>' +
              (sOpen && it.note ? '<span class="warmup-slot-note">' + fmtOne(it.note) + '</span>' : '') +
            '</li>';
          }).join('') + '</ul>';
          return '<div class="warmup-tile warmup-tile--slots' + (allSlotsOpen ? ' open' : '') + '" id="wu-' + esc(wid) + '">' +
            '<div class="warmup-tile-prompt"><strong>Q' + (idx + 1) + '.</strong>' + titleTag + ' ' + fmtText(wu.prompt || '') + '</div>' +
            itemsHtml +
            '<button type="button" class="warmup-tile-cue" onclick="toggleWarmupAllSlots(\'' + esc(wid) + '\',' + wu.items.length + ')">' +
              (allSlotsOpen ? '전체 답 가리기 ▴' : '전체 답 열기 ▾') +
            '</button>' +
            (allSlotsOpen && wu.answer ? '<div class="warmup-tile-ans">' + fmtText(stripAnsPrefix(psText(wu.answer))) + '</div>' : '') +
          '</div>';
        }
        return '<div class="warmup-tile' + (isOpen ? ' open' : '') + '" id="wu-' + esc(wid) + '" role="button" tabindex="0" onclick="toggleWarmupAns(\'' + esc(wid) + '\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();toggleWarmupAns(\'' + esc(wid) + '\');}">' +
          '<div class="warmup-tile-prompt"><strong>Q' + (idx + 1) + '.</strong>' + titleTag + ' ' + fmtText(wu.prompt || '') + '</div>' +
          '<span class="warmup-tile-cue">' + (isOpen ? '답 가리기 ▴' : '답·풀이 확인 ▾') + '</span>' +
          (isOpen ? '<div class="warmup-tile-ans">' + fmtText(stripAnsPrefix(psText(wu.answer || ''))) + '</div>' : '') +
        '</div>';
      }).join('') +
    '</div>' +
  '</div>';
}

function toggleWarmupSlot(wid, idx, count) {
  if (!APP.warmupSlotOpen) APP.warmupSlotOpen = {};
  if (APP.warmupOpen[wid]) {
    for (var i = 0; i < count; i++) APP.warmupSlotOpen[wid + ':' + i] = true;
  }
  var sk = wid + ':' + idx;
  APP.warmupSlotOpen[sk] = !APP.warmupSlotOpen[sk];
  if (!APP.warmupSlotOpen[sk]) APP.warmupOpen[wid] = false;
  saveV26ViewState();
  renderMain();
}

function toggleWarmupAllSlots(wid, count) {
  if (!APP.warmupSlotOpen) APP.warmupSlotOpen = {};
  var anyClosed = false;
  for (var i = 0; !APP.warmupOpen[wid] && i < count; i++) {
    if (!APP.warmupSlotOpen[wid + ':' + i]) anyClosed = true;
  }
  APP.warmupOpen[wid] = anyClosed;
  for (var j = 0; j < count; j++) {
    APP.warmupSlotOpen[wid + ':' + j] = anyClosed;
  }
  saveV26ViewState();
  renderMain();
}

function toggleWarmupAns(wid) {
  APP.warmupOpen[wid] = !APP.warmupOpen[wid];
  saveV26ViewState();
  renderMain();
}

function renderSectionPresolvedJumpHtml(sec, count) {
  if (!count) return '';
  return '<div class="sec-train-cta">' +
    '<span style="font-size:var(--fs-small);font-weight:700;color:var(--ink);">📚 <strong>' + esc(sec.num) + '</strong> 추가 실전 기풀이 <strong>' + count + '문항</strong>이 하단 문제은행·블라인드 데크에 수록되어 있습니다.</span>' +
    '<button type="button" class="pill-btn" onclick="jumpToPresolvedWorkbench(\'' + esc(sec.id) + '\')">이 절 기풀이 ' + count + '문항 보기 ↓</button>' +
  '</div>';
}

function jumpToPresolvedWorkbench(secId) {
  APP.psFilterSec = secId || 'ALL';
  APP.psQuery = '';
  APP.psLimit = Math.max(12, APP.psLimit || 12);
  APP.deckView = 'list';
  saveV26ViewState();
  renderMain();
  var wb = document.getElementById('presolvedWorkbench');
  if (wb) snapToElementInstant(wb);
}

function setPresolvedFilterSec(secId) {
  APP.psFilterSec = secId || 'ALL';
  APP.psLimit = 12;
  saveV26ViewState();
  refreshPresolvedWorkbenchDom();
}

function setPresolvedSearchQuery(q) {
  APP.psQuery = String(q || '');
  APP.psLimit = 12;
  refreshPresolvedWorkbenchDom();
}

function expandPresolvedMore(step) {
  APP.psLimit = (APP.psLimit || 12) + (step || 24);
  refreshPresolvedWorkbenchDom();
}

function expandPresolvedAll() {
  var items = (CH && CH.presolvedTextbook && CH.presolvedTextbook.items) || [];
  APP.psLimit = Math.max(items.length, 9999);
  refreshPresolvedWorkbenchDom();
}

function buildPresolvedDataset() {
  var secs = getSections();
  var secAliasMap = {};
  var secLabelMap = {};
  secs.forEach(function(s) {
    secAliasMap[s.id] = s.id;
    secLabelMap[s.id] = s.num;
    (s.legacyAnchors || []).forEach(function(a) {
      if (a && String(a).indexOf('sec-') === 0) secAliasMap[a] = s.id;
    });
  });
  var all = (CH && CH.presolvedTextbook && CH.presolvedTextbook.items) || [];
  var bySec = {};
  var orphans = [];
  var enriched = all.map(function(it, gIdx) {
    var rawSid = it.section || ((it.flowSections && it.flowSections[0]) || '');
    var sid = secAliasMap[rawSid] || '';
    if (!sid && Array.isArray(it.flowSections)) {
      for (var fi = 0; fi < it.flowSections.length; fi++) {
        if (secAliasMap[it.flowSections[fi]]) { sid = secAliasMap[it.flowSections[fi]]; break; }
      }
    }
    var bucket = sid || '__ORPHAN__';
    if (sid) {
      if (!bySec[sid]) bySec[sid] = [];
      bySec[sid].push(it);
    } else {
      orphans.push(it);
    }
    return {
      item: it,
      globalIdx: gIdx,
      secId: bucket,
      secLabel: sid ? (secLabelMap[sid] || sid) : '단원 종합'
    };
  });
  return { secs: secs, all: all, enriched: enriched, bySec: bySec, orphans: orphans };
}

// Blind 1-Problem Focus Deck Builder (Proposal A)
function newBlindDeck() {
  APP.deckOrder = [];
  APP.deckIdx = 0;
  APP.deckRevealed = {};
  APP.deckHintOpen = {};
  buildBlindDeckEntries(buildPresolvedDataset());
  saveV26ViewState();
  renderMain();
}

function interleaveDeck(base) {
  var byKey = new Map(base.map(function(e) { return [e.key,e]; }));
  var ordered = [];
  (APP.deckOrder || []).forEach(function(key) {
    if (byKey.has(key)) { ordered.push(byKey.get(key)); byKey.delete(key); }
  });
  var remaining = shuffleArr(Array.from(byKey.values()));
  while (remaining.length) {
    var prev = ordered.length ? ordered[ordered.length - 1].secId : null;
    var i = remaining.findIndex(function(e) { return e.secId !== prev; });
    ordered.push(remaining.splice(i === -1 ? 0 : i, 1)[0]);
  }
  APP.deckOrder = ordered.map(function(e) { return e.key; });
  return ordered;
}

function buildBlindDeckEntries(psDs) {
  var secs = getSections();
  var secLabelMap = {};
  secs.forEach(function(s) { secLabelMap[s.id] = s.num + ' ' + s.heading; });
  var base = [];
  var seenKey = {};

  function pushEntry(kind, obj, secId, secLabel, globalIdx, prescribed) {
    var id = (obj && obj.id) || (kind + '-' + globalIdx);
    var k = kind + ':' + id;
    if (seenKey[k]) return;
    if (!passesRedoFilter(kind, id)) return;
    seenKey[k] = true;
    base.push({
      key: k,
      kind: kind,
      id: id,
      obj: obj,
      secId: secId || '',
      secLabel: secLabel || '단원 종합',
      globalIdx: globalIdx,
      prescribed: !!prescribed
    });
  }

  // 1. Chapter problems (always in core & expand)
  ((CH && CH.problems) || []).forEach(function(p, idx) {
    if (!p) return;
    var sid = resolveCanonicalSecId(p.section || '');
    pushEntry('q', p, sid || '', sid ? (secLabelMap[sid] || sid) : '단원 종합', idx, false);
  });

  // 2. Presolved textbook items: core picks up to 2 per section; expand includes all
  if (psDs && psDs.enriched) {
    var secCount = {};
    psDs.enriched.forEach(function(e) {
      var sid = e.secId === '__ORPHAN__' ? '' : e.secId;
      if (APP.passMode === 'core') {
        var cKey = sid || '__ORPHAN__';
        secCount[cKey] = (secCount[cKey] || 0) + 1;
        if (secCount[cKey] > 2) return;
      }
      pushEntry('tb', e.item, sid, sid ? (secLabelMap[sid] || e.secLabel) : '단원 종합', e.globalIdx, false);
    });
  }

  base = interleaveDeck(base);

  // 3. Splice any prescribed isomorphic weakness items right after their trigger
  if (APP.deckPrescribed && APP.deckPrescribed.length) {
    var byIdLookup = {};
    if (psDs && psDs.enriched) {
      psDs.enriched.forEach(function(e) {
        var sid = e.secId === '__ORPHAN__' ? '' : e.secId;
        byIdLookup['tb:' + e.item.id] = { kind: 'tb', obj: e.item, secId: sid, secLabel: sid ? (secLabelMap[sid] || e.secLabel) : '단원 종합', globalIdx: e.globalIdx };
      });
    }
    ((CH && CH.problems) || []).forEach(function(p, idx) {
      if (!p) return;
      var sid = resolveCanonicalSecId(p.section || '');
      byIdLookup['q:' + p.id] = { kind: 'q', obj: p, secId: sid || '', secLabel: sid ? (secLabelMap[sid] || sid) : '단원 종합', globalIdx: idx };
    });
    APP.deckPrescribed.forEach(function(rec) {
      var info = byIdLookup[rec.targetKey];
      if (!info) return;
      var existIdx = -1;
      for (var i = 0; i < base.length; i++) {
        if (base[i].key === rec.targetKey) { existIdx = i; break; }
      }
      var insertEntry = {
        key: rec.targetKey,
        kind: info.kind,
        id: info.obj.id,
        obj: info.obj,
        secId: info.secId,
        secLabel: info.secLabel,
        globalIdx: info.globalIdx,
        prescribed: true
      };
      if (existIdx >= 0) {
        base[existIdx].prescribed = true;
        if (!base.some(function(e) { return e.key === rec.afterKey; })) return;
        insertEntry = base.splice(existIdx, 1)[0];
      }
      var afterPos = -1;
      for (var j = 0; j < base.length; j++) {
        if (base[j].key === rec.afterKey) { afterPos = j; break; }
      }
      if (afterPos >= 0) base.splice(afterPos + 1, 0, insertEntry);
      else base.push(insertEntry);
    });
  }
  return base;
}

function prescribeIsomorphicForWeakness(kind, id) {
  var psDs = buildPresolvedDataset();
  var srcSec = '';
  if (kind === 'q') {
    var hitQ = ((CH && CH.problems) || []).filter(function(p) { return p && p.id === id; })[0];
    srcSec = hitQ ? (resolveCanonicalSecId(hitQ.section || '') || '') : '';
  } else {
    var hitTb = psDs.enriched.filter(function(e) { return e.item && e.item.id === id; })[0];
    srcSec = hitTb && hitTb.secId !== '__ORPHAN__' ? hitTb.secId : '';
  }
  if (!srcSec) return;
  var curDeck = buildBlindDeckEntries(psDs);
  var inDeck = {};
  curDeck.forEach(function(d) { inDeck[d.key] = true; });
  var triggerKey = kind + ':' + id;
  var added = 0;
  var cands = psDs.enriched.filter(function(e) {
    return e.secId === srcSec && e.item && e.item.id && !APP.tbMarks[e.item.id] && !inDeck['tb:' + e.item.id];
  });
  for (var i = 0; i < cands.length && added < 2; i++) {
    APP.deckPrescribed.push({ afterKey: triggerKey, targetKey: 'tb:' + cands[i].item.id });
    inDeck['tb:' + cands[i].item.id] = true;
    added++;
  }
}

function stepBlindDeck(delta) {
  var psDs = buildPresolvedDataset();
  var entries = buildBlindDeckEntries(psDs);
  if (!entries.length) return;
  APP.deckIdx = (APP.deckIdx + delta + entries.length) % entries.length;
  saveV26ViewState();
  renderMain();
}

function toggleDeckReveal(key) {
  APP.deckRevealed[key] = !APP.deckRevealed[key];
  saveV26ViewState();
  renderMain();
}

function toggleDeckHint(key) {
  APP.deckHintOpen[key] = !APP.deckHintOpen[key];
  saveV26ViewState();
  renderMain();
}

function renderBlindFocusDeckHtml(psDs) {
  var entries = buildBlindDeckEntries(psDs);
  var totalPs = (psDs && psDs.all) ? psDs.all.length : 0;
  if (!entries.length) {
    return '<section class="blind-deck-wrap" id="blindFocusDeck">' +
      '<div class="deck-head-bar">' +
        '<div><span class="wb-badge" style="margin-bottom:0;">🎯 블라인드 1문제 집중 데크</span>' +
        '<div style="font-size:var(--fs-body);font-weight:800;margin-top:4px;">현재 필터 조건에 해당하는 문항이 없습니다.</div></div>' +
        '<button type="button" class="pill-btn" onclick="setTrainingFilter(\'all\')">전체 문항 보기</button>' +
      '</div>' +
      '<div id="presolvedWorkbench" data-presolved-total="' + totalPs + '"></div>' +
    '</section>';
  }
  if (APP.deckIdx >= entries.length) APP.deckIdx = 0;
  var cur = entries[APP.deckIdx];
  var isRev = !!APP.deckRevealed[cur.key];
  var isHint = !!APP.deckHintOpen[cur.key];
  var isGraded = !!(cur.kind === 'tb' ? APP.tbMarks[cur.id] : APP.probMarks[cur.id]);
  var showMeta = isRev || isHint || isGraded;
  var figs = collectCardFigures(cur.obj);

  var promptHtml = '';
  var solHtml = '';
  var methodTxt = '';

  if (cur.kind === 'q') {
    var p = cur.obj;
    methodTxt = p.title || getDiffBadgeLabel(p);
    promptHtml = checkpointBannerHtml(p) +
      '<div style="font-weight:600;line-height:1.78;">' + fmtSubqPrompt(glossedPrompt(p)) + '</div>' +
      (!isRev && p.stateTable ? renderStateTableHtml(p.stateTable, false, p) : '') +
      renderFigureSlotsHtml(p);
    var outlineHtml = renderSolutionOutlineHtml(p.solutionOutline);
    var cleanQAns = stripAnsPrefix(psText(p.answer || ''));
    var curMark = APP.probMarks[p.id] || '';
    solHtml = (cleanQAns ? '<div class="ps-stage-ans"><strong>정답:</strong> ' + fmtText(cleanQAns) + '</div>' : '') +
      outlineHtml + renderRelatedFormulasHtml(p) +
      renderPrincipleRecallBoxHtml(cur.secId || p.section, p, (curMark === 'tri' || curMark === 'x'));
  } else {
    var it = cur.obj;
    methodTxt = it.method || '';
    var givenHtml = fmtText(psText(it.given || ''));
    var findStr = psText(it.find || '');
    var ansStr = stripAnsPrefix(psText(it.answer || ''));
    var prepSteps = Array.isArray(it.prepSteps) ? it.prepSteps : [];
    var solSteps = presolvedSteps(it);
    promptHtml = '<div class="ps-meta-stack">' +
      '<div><strong>주어진 값·조건:</strong> ' + givenHtml + '</div>' +
      (findStr ? '<div><strong>구할 것:</strong> ' + fmtText(findStr) + '</div>' : '') +
    '</div>' + (!isRev && it.stateTable ? renderStateTableHtml(it.stateTable, false, it) : '');
    solHtml =
      (methodTxt ? '<div class="ps-stage-method">① 핵심 해법: ' + fmtOne(methodTxt) + '</div>' : '') +
      (ansStr ? '<div class="ps-stage-ans"><strong>② 최종 답:</strong> ' + fmtText(ansStr) + '</div>' : '') +
      (prepSteps.length ? '<div style="margin-top:6px;padding:7px 10px;background:var(--paper-alt);border-radius:7px;font-size:0.93em;"><strong>보조 계산:</strong><ul style="margin:4px 0 0 16px;">' + prepSteps.map(function(ps) { return '<li>' + fmtText(ps) + '</li>'; }).join('') + '</ul></div>' : '') +
      (solSteps.length ? '<ol style="margin:7px 0 0 18px;line-height:1.78;">' + solSteps.map(function(s, idx) { return '<li class="ps-sol-step" data-step-idx="' + (idx + 1) + '">' + renderSingleOutlineStepInner(s) + '</li>'; }).join('') + '</ol>' : '') +
      (it.pitfall ? '<div style="margin-top:7px;font-size:0.92em;color:var(--tok-lam);"><strong>주의:</strong> ' + fmtText(it.pitfall) + '</div>' : '') +
      renderRelatedFormulasHtml(it) +
      renderPrincipleRecallBoxHtml(cur.secId, it, (APP.tbMarks[it.id] === 'tri' || APP.tbMarks[it.id] === 'x'));
  }

  var actionBar = '<div class="prob-action-bar">' +
    renderSelfGradeInlineBtns(cur.kind, cur.id, true) +
    (methodTxt && !isRev ? '<button type="button" class="pill-btn' + (isHint ? ' active' : '') + '" onclick="toggleDeckHint(\'' + esc(cur.key) + '\')">' + (isHint ? '해법 힌트 숨기기' : '💡 애매·힌트 보기') + '</button>' : '') +
    '<button type="button" class="pill-btn' + (isRev ? ' active' : '') + '" id="btnDeckReveal" onclick="toggleDeckReveal(\'' + esc(cur.key) + '\')">' + (isRev ? '정답·해설 가리기' : '정답 및 해설 확인') + '</button>' +
  '</div>';

  var revealMeta = showMeta
    ? '<div class="deck-reveal-meta">' +
        '<span><strong>출처:</strong> ' + esc(cur.secLabel) + '</span>' +
        (methodTxt ? '<span><strong>핵심 해법:</strong> ' + fmtOne(methodTxt) + '</span>' : '') +
        (cur.secId ? '<button type="button" class="pill-btn" onclick="jumpToSectionTheory(\'' + esc(cur.secId) + '\')">📖 해당 절 이론 발췌독 ↗</button>' : '') +
      '</div>'
    : '';

  var solBox = isRev
    ? '<div style="margin-top:10px;padding:11px 13px;border-radius:9px;background:var(--paper-elev);border:1px solid var(--line);">' + solHtml + '</div>'
    : '';

  var rightBody = promptHtml + actionBar + revealMeta + (isRev ? renderSolutionBoard(cur.obj, { skipSchematic: figs.length > 0 }) : '') + solBox;
  var splitBody = renderProbSplitBodyHtml('deck-' + cur.id, figs, rightBody, { solOpen: isRev });

  return '<section class="blind-deck-wrap" id="blindFocusDeck" data-deck-key="' + esc(cur.key) + '">' +
    '<div class="deck-head-bar">' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
        '<span class="wb-badge" style="margin-bottom:0;">🎯 블라인드 실전 데크</span>' +
        '<span class="deck-counter">문항 ' + (APP.deckIdx + 1) + ' / ' + entries.length + '</span>' +
        '<button type="button" class="pill-btn" onclick="newBlindDeck()">새 진단</button>' +
        (cur.prescribed ? '<span class="deck-prescribe-badge">💡 약점 보강 추천</span>' : '') +
        (!showMeta ? '<span style="font-size:var(--fs-small);color:var(--ink-muted);">절·해법 비공개 (풀고 채점하면 출처 공개)</span>' : '') +
      '</div>' +
      '<button type="button" class="pill-btn" onclick="setTrainingDeckView(\'list\')">📋 전체 목록 펼치기 (' + totalPs + '문항)</button>' +
    '</div>' +
    splitBody +
    '<div class="deck-nav-bar">' +
      '<button type="button" class="pill-btn" onclick="stepBlindDeck(-1)">◀ 이전 문제</button>' +
      '<span class="deck-counter">' + (APP.deckIdx + 1) + ' / ' + entries.length + '</span>' +
      '<button type="button" class="pill-btn" onclick="stepBlindDeck(1)">다음 문제 ▶</button>' +
      '<span class="deck-kbd-hint">키보드 ←/→ 이동 / Space 정답 확인</span>' +
    '</div>' +
    '<div id="presolvedWorkbench" data-presolved-total="' + totalPs + '" style="display:none;"></div>' +
  '</section>';
}

function renderPresolvedCardItemHtml(entry, forceOpen) {
  var it = entry.item;
  var givenHtml = fmtText(psText(it.given || ''));
  var findStr = psText(it.find || '');
  var ansStr = stripAnsPrefix(psText(it.answer || ''));
  var prepSteps = Array.isArray(it.prepSteps) ? it.prepSteps : [];
  var solSteps = presolvedSteps(it);
  var figs = collectCardFigures(it);
  var isPicked = APP.selectedItemId === ('ps-' + (it.id || ''));
  var cardDomId = 'ps-' + (it.id || ('idx' + entry.globalIdx));
  var hasSec = entry.secId && entry.secId !== '__ORPHAN__';
  var rightHtml =
    '<div class="ps-meta-stack">' +
      '<div><strong>주어진 값·조건:</strong> ' + givenHtml + '</div>' +
      (findStr ? '<div><strong>구할 것:</strong> ' + fmtText(findStr) + '</div>' : '') +
    '</div>' +
    (it.stateTable ? renderStateTableHtml(it.stateTable, false, it) : '') +
    '<div class="prob-action-bar">' +
      renderSelfGradeInlineBtns('tb', it.id, false) +
    '</div>' +
    '<details class="prob-sol-details"' + (forceOpen ? ' open' : '') + '>' +
      '<summary>풀이 과정 및 정답 확인</summary>' +
      renderSolutionBoard(it, { skipSchematic: figs.length > 0 }) +
      (it.method ? '<div class="ps-stage-method">① 핵심 해법: ' + fmtOne(it.method) + '</div>' : '') +
      (ansStr ? '<div class="ps-stage-ans"><strong>② 최종 답:</strong> ' + fmtText(ansStr) + '</div>' : '') +
      (prepSteps.length ? '<div style="margin-top:6px;padding:6px 9px;background:var(--paper);border-radius:6px;font-size:0.92em;"><strong>보조 계산:</strong><ul style="margin:4px 0 0 16px;">' + prepSteps.map(function(ps) { return '<li>' + fmtText(ps) + '</li>'; }).join('') + '</ul></div>' : '') +
      (solSteps.length ? '<ol style="margin:6px 0 0 18px;line-height:1.78;">' + solSteps.map(function(s, idx) { return '<li class="ps-sol-step" data-step-idx="' + (idx + 1) + '">' + renderSingleOutlineStepInner(s) + '</li>'; }).join('') + '</ol>' : '') +
      (it.pitfall ? '<div style="margin-top:6px;font-size:0.92em;color:var(--tok-lam);"><strong>주의:</strong> ' + fmtText(it.pitfall) + '</div>' : '') +
      renderRelatedFormulasHtml(it) +
      (hasSec ? renderPrincipleRecallBoxHtml(entry.secId, it, (APP.tbMarks[it.id] === 'tri' || APP.tbMarks[it.id] === 'x' || !!forceOpen)) : '') +
      (hasSec ? '<div style="margin-top:8px;"><button type="button" class="pill-btn" onclick="jumpToSectionTheory(\'' + esc(entry.secId) + '\')">📖 ' + esc(entry.secLabel) + ' 이론 발췌독 ↗</button></div>' : '') +
    '</details>';
  return '<div class="eq-box presolved-item-card"' + (it.id ? ' id="ps-' + esc(it.id) + '"' : '') +
    ' style="background:var(--paper);' + (isPicked ? 'border:2px solid var(--accent);' : '') + '">' +
    '<div class="prob-card-head">' +
      '<span class="wb-badge" style="margin-bottom:0;">기풀이 #' + (entry.globalIdx + 1) + '</span>' +
      (it.id && /^[FR]?\d+(?:[.\-][A-Za-z0-9]+)+$/.test(it.id) ?
        '<span class="ps-source-no">교재 ' + esc(it.id) + '</span>' : '') +
      (isPicked ? '<span class="wb-badge" style="margin-bottom:0;background:var(--accent-soft);color:var(--accent);">🎯 선택한 문항</span>' : '') +
    '</div>' +
    renderProbSplitBodyHtml(cardDomId, figs, rightHtml, { solOpen: !!forceOpen }) +
  '</div>';
}

function buildPresolvedWorkbenchInnerHtml(ds) {
  var q = String(APP.psQuery || '').trim().toLowerCase();
  var fSec = APP.psFilterSec || 'ALL';
  var filtered = ds.enriched.filter(function(e) {
    if (fSec !== 'ALL' && e.secId !== fSec) return false;
    if (!passesRedoFilter('tb', e.item && e.item.id)) return false;
    if (!q) return true;
    var it = e.item;
    var blob = [
      it.id || '',
      it.method || '',
      Array.isArray(it.given) ? it.given.join(' ') : (it.given || ''),
      Array.isArray(it.find) ? it.find.join(' ') : (it.find || ''),
      Array.isArray(it.answer) ? it.answer.join(' ') : (it.answer || '')
    ].join(' ').toLowerCase();
    return blob.indexOf(q) >= 0 || matchKoreanImeToken(blob, q);
  });
  var lim = Math.max(12, APP.psLimit || 12);
  var shown = filtered.slice(0, lim);
  var rem = filtered.length - shown.length;

  var pills = [
    '<button type="button" class="pill-btn' + (fSec === 'ALL' ? ' active' : '') + '" onclick="setPresolvedFilterSec(\'ALL\')">전체 (' + ds.all.length + ')</button>'
  ];
  ds.secs.forEach(function(sec) {
    var cnt = (ds.bySec[sec.id] || []).length;
    if (!cnt) return;
    pills.push('<button type="button" class="pill-btn' + (fSec === sec.id ? ' active' : '') + '" onclick="setPresolvedFilterSec(\'' + esc(sec.id) + '\')">' + esc(sec.num) + ' (' + cnt + ')</button>');
  });
  if (ds.orphans.length) {
    pills.push('<button type="button" class="pill-btn' + (fSec === '__ORPHAN__' ? ' active' : '') + '" onclick="setPresolvedFilterSec(\'__ORPHAN__\')">단원 종합 (' + ds.orphans.length + ')</button>');
  }

  var moreBar = rem > 0
    ? '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:12px;padding-top:10px;border-top:1px dashed var(--line);">' +
        '<button type="button" class="pill-btn" onclick="expandPresolvedMore(24)">+ 24문항 더 펼치기 (현재 ' + shown.length + ' / ' + filtered.length + '문항)</button>' +
        '<button type="button" class="pill-btn" id="btnPsExpandAll" onclick="expandPresolvedAll()">필터 결과 ' + filtered.length + '문항 전체 펼치기</button>' +
      '</div>'
    : '';

  return '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">' +
      '<div>' +
        '<span class="wb-badge" style="background:var(--tok-p-bg);color:var(--tok-p);">📚 실전 기풀이 문제은행 워크벤치</span>' +
        '<h2 style="font-size:var(--fs-head);font-weight:800;margin-top:2px;">탈교재 클린룸 기풀이 훈련 (총 ' + ds.all.length + '문항 전량 수록)</h2>' +
      '</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
        '<button type="button" class="pill-btn" onclick="setTrainingDeckView(\'deck\')">🎯 1문제 집중 데크로 전환</button>' +
        '<input type="search" id="psSearchInput" value="' + esc(APP.psQuery || '') + '" oninput="setPresolvedSearchQuery(this.value)" placeholder="풀이법·식·조건 검색..." style="min-width:200px;padding:6px 10px;border:1px solid var(--line-strong);border-radius:8px;background:var(--paper);color:var(--ink);font-size:var(--fs-small);font-family:inherit;">' +
      '</div>' +
    '</div>' +
    '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">' + pills.join('') + '</div>' +
    '<div style="font-size:var(--fs-small);font-weight:700;color:var(--ink-muted);margin-bottom:8px;">표시 중: ' + shown.length + ' / ' + filtered.length + '문항 (전체 ' + ds.all.length + '문항 무손실 수록 · 해법 힌트는 해설 열람 시 공개)</div>' +
    (shown.length
      ? '<div style="display:flex;flex-direction:column;gap:10px;">' + shown.map(function(entry) { return renderPresolvedCardItemHtml(entry, false); }).join('') + '</div>'
      : '<div style="padding:14px;text-align:center;color:var(--ink-muted);font-size:var(--fs-small);">조건에 맞는 기풀이 문항이 없습니다.</div>') +
    moreBar;
}

function refreshPresolvedWorkbenchDom() {
  var wb = document.getElementById('presolvedWorkbench');
  if (!wb) return;
  var activeSearch = document.activeElement && document.activeElement.id === 'psSearchInput';
  var selStart = activeSearch ? document.activeElement.selectionStart : null;
  var ds = buildPresolvedDataset();
  wb.innerHTML = buildPresolvedWorkbenchInnerHtml(ds);
  renderMath(wb);
  if (typeof bindTrainingStepSync === 'function') bindTrainingStepSync(wb);
  if (typeof paintGivenChips === 'function') paintGivenChips(wb);
  if (typeof paintTextBacks === 'function') paintTextBacks(wb);
  if (typeof applyAdaptiveSvgSizing === 'function') applyAdaptiveSvgSizing(wb);
  if (activeSearch) {
    var inp = document.getElementById('psSearchInput');
    if (inp) {
      inp.focus();
      if (selStart != null) { try { inp.setSelectionRange(selStart, selStart); } catch (e) {} }
    }
  }
}

function renderPresolvedWorkbenchHtml(ds) {
  if (!ds || !ds.all.length) return '';
  return '<section class="worked-card presolved-workbench" id="presolvedWorkbench" data-presolved-total="' + ds.all.length + '" style="background:var(--paper-elev);border-color:var(--tok-p);">' +
    buildPresolvedWorkbenchInnerHtml(ds) +
  '</section>';
}

function setTrainingPassMode(m) {
  APP.passMode = m === 'expand' ? 'expand' : 'core';
  APP.deckIdx = 0;
  saveV26ViewState();
  renderMain();
}

function setTrainingScaffoldMode(mode) {
  var nextMode = mode === 'first-learn' ? 'first-learn' : 'review';
  APP.trainingScaffoldMode = nextMode;
  try { localStorage.setItem(TRAINING_SCAFFOLD_KEY, nextMode); } catch (e) {}
  getSections().forEach(function(sec) {
    getSectionWorkedExamples(sec).forEach(function(we) {
      var st = we && we.id && APP.workedBlanks[we.id];
      if (!st || st.touched) return;
      var steps = we.steps || [];
      if (!steps.length) return;
      var k = (nextMode === 'first-learn' && steps.length >= 2) ? 1 : steps.length;
      st.peekMode = false;
      st.fadeK = k;
      steps.forEach(function(step, idx) {
        if (step.blankId) st.openMap[step.blankId] = (idx < steps.length - k);
      });
      st.completed = false;
      st.activeExplain = nextMode === 'first-learn'
        ? '첫 학습 가이드 모드: 앞 단계 풀이 흐름을 참고해 마지막 핵심 빈칸을 직접 채워 보세요.'
        : '복습 모드: 전 단계를 빈칸으로 초기화했습니다.';
    });
  });
  ((CH && CH.practice) || []).forEach(function(pr) {
    var st = pr && pr.id && APP.pracBlanks[pr.id];
    if (!st || st.touched) return;
    var blanks = pr.blanks || [];
    if (blanks.length < 2) return;
    var k = nextMode === 'first-learn' ? 1 : blanks.length;
    st.peekMode = false;
    st.fadeK = k;
    blanks.forEach(function(b, idx) {
      st.openMap[b.id] = (idx < blanks.length - k);
    });
    st.activeExplain = nextMode === 'first-learn'
      ? '첫 학습 가이드 모드: 앞 단계 풀이를 참고해 마지막 핵심 칸을 직접 채워 보세요.'
      : '복습 모드: 전 단계를 빈칸으로 두었습니다.';
  });
  saveV26ViewState();
  renderMain();
}

function setTrainingFilter(f) {
  APP.redoFilter = (f === 'weak' || f === 'x') ? f : 'all';
  APP.deckIdx = 0;
  saveV26ViewState();
  renderMain();
}

function setTrainingDeckView(v) {
  v26ClearSaveScrollTimer();
  APP.deckView = v === 'list' ? 'list' : 'deck';
  if (APP.deckView === 'deck') {
    APP.tabScroll.training = {
      anchorId: 'blindFocusDeck',
      subSelector: '',
      offsetY: 0,
      vpWide: (window.innerWidth || 1280) >= 980,
      scrollY: 0
    };
  }
  saveV26ViewState();
  renderMain();
  if (APP.deckView === 'deck') {
    var dk = document.getElementById('blindFocusDeck');
    if (dk) snapToElementInstant(dk);
  }
}

function toggleProbTimer(pId, parSec) {
  var cur = APP.probTimers[pId] || { running: false, startMs: 0, elapsedSec: 0, done: false };
  if (!cur.running && !cur.done) {
    APP.probTimers[pId] = { running: true, startMs: Date.now(), elapsedSec: 0, done: false };
  } else if (cur.running) {
    var sec = Math.max(1, Math.round((Date.now() - cur.startMs) / 1000));
    APP.probTimers[pId] = { running: false, startMs: 0, elapsedSec: sec, done: true, parSec: parSec };
  } else {
    APP.probTimers[pId] = { running: false, startMs: 0, elapsedSec: 0, done: false };
  }
  renderMain();
}

// High-Discrimination 3-Format Chapter Assessments (2-step 3-level neutral confidence O/X, MTF default, 3-Tier Essay)
// 근거(docs/research/확신도-MTF-근거검증.md):
//   - 2단 분리 입력(O/X 선택 → 근거 수준 1·2·3 → 즉시 채점): 동시 입력 간섭 회피(Double & Birney 2024).
//   - 중립 표지 3단계(찍음/애매/근거 있음): '확신' 문구의 저효능감 역효과 회피(Double & Birney 2019; Gardner-Medwin 2006).
//   - 비점수 진단 + 고확신 오답 최우선 큐 + 7일 지연 재확인(Hendriks 2019; Butler et al. 2011; Metcalfe 2017).
//   - <보기> 합답형 → 진술별 O/X(MTF) 부분 채점 기본값(Hubbard, Potts & Couch 2017; Couch et al. 2018).
var CONF_LEVELS = [
  { level: 1, label: '1 찍음', shortLabel: '찍음' },
  { level: 2, label: '2 애매', shortLabel: '애매' },
  { level: 3, label: '3 근거 있음', shortLabel: '근거 있음' }
];

function normConfLevel(c) {
  if (c === 3 || c === '3' || c === 'high') return 3;
  if (c === 2 || c === '2' || c === 'mid') return 2;
  return 1;
}

function confShortLabel(c) {
  var lv = normConfLevel(c);
  return lv === 3 ? '근거 있음' : (lv === 2 ? '애매' : '찍음');
}

function upsertDiagnosticSrCard(card) {
  var previous = APP.srItems.find(function(it) { return it.hash === card.hash; });
  saveLedger(card, previous);
}

function buildDiagnosticSrCard(hash, prefixTag, questionText, answerText, isOk, confLevel) {
  var isHighMis = !isOk && confLevel === 3;
  var priority = isHighMis ? 1 : (!isOk ? 2 : 3);
  var dueLabel = isHighMis
    ? '[최우선] 오개념 / 즉시 + 7일 뒤 재확인'
    : (!isOk ? '오답 즉시 복습' : (confLevel === 1 ? '찍어 맞힘 복습' : '애매 정답 복습'));
  return {
    hash: srCardHash(hash),
    dueAt: Date.now(),
    subj: String((typeof CH !== 'undefined' && CH && CH.subject) || (typeof CURRENT_SUBJECT !== 'undefined' ? CURRENT_SUBJECT : '') || '') + ' ' + CH.chapterNumber + '장',
    q: prefixTag + ' ' + questionText,
    a: answerText,
    interval: 0.01,
    reps: 0,
    priority: priority,
    highConfError: isHighMis,
    recheckAfterDays: isHighMis ? 7 : 0,
    dueLabel: dueLabel
  };
}

function focusOxStep(qId, choosingConfidence) {
  var box = document.getElementById('ox-' + qId);
  var step = box && box.querySelector(choosingConfidence ? '.conf-step-bar button' : 'button.selected');
  if (step) step.focus({ preventScroll: true });
}
function pickOxChoice(qId, pickVal) {
  APP.oxStarted = true;
  APP.oxPending[qId] = !!pickVal;
  if (APP.oxAnswers[qId]) delete APP.oxAnswers[qId];
  renderMain();
  focusOxStep(qId, true);
}

function commitOxConfidence(qId, confLevel) {
  if (APP.oxPending[qId] === undefined) return;
  var pickVal = !!APP.oxPending[qId];
  delete APP.oxPending[qId];
  answerOxItem(qId, pickVal, normConfLevel(confLevel));
  focusOxStep(qId, false);
}

function oxReviewAnswer(ox) {
  var truth = ox.answer === 'O' || ox.oxCorrect === true || ox.answer === true;
  var reason = ox.explanation || ox.refutation || '';
  return (truth ? '참(O)' : '거짓(X)') + (reason ? ' — ' + reason : '');
}

function answerOxItem(qId, pickVal, confidence) {
  var lv = normConfLevel(confidence);
  var oxList = (CH && CH.assessments && CH.assessments.ox) || [];
  if (!oxList.some(function(ox) { return ox.id === qId; })) return;
  APP.oxStarted = true;
  APP.oxAnswers[qId] = { pick: !!pickVal, conf: lv, pendingReview: true };
  delete APP.oxPending[qId];
  if (oxList.every(function(ox) { return !!APP.oxAnswers[ox.id]; })) {
    oxList.forEach(function(ox) {
      var response = APP.oxAnswers[ox.id];
      if (!response.pendingReview) return;
      var corr = ox.answer === 'O' || ox.oxCorrect === true || ox.answer === true;
      var isOk = response.pick === corr;
      if (!isOk || response.conf < 3) {
        var card = buildDiagnosticSrCard('cbm-' + ox.id, '[O/X 개념 경계]', ox.claim || ox.prompt || '', oxReviewAnswer(ox), isOk, response.conf);
        card.hash = oxReviewKeys.get(card.hash) || card.hash;
        upsertDiagnosticSrCard(card);
      }
      delete response.pendingReview;
    });
  }
  saveV26ViewState();
  renderMain();
  renderTopControls();
}

function pickMtfChoice(qId, origKey, pickVal) {
  if (!APP.mtfPending[qId]) APP.mtfPending[qId] = {};
  APP.mtfPending[qId][origKey] = !!pickVal;
  if (APP.mtfAnswers[qId] && APP.mtfAnswers[qId][origKey]) delete APP.mtfAnswers[qId][origKey];
  renderMain();
}

function mtfReviewContent(q, stmt, order, choiceOrder) {
  var key = stmt.k || stmt.label;
  var labelText = bogiReferences(q, order, choiceOrder);
  var truth = q.bogiCorrect || (String((q.choices || [])[q.answerIndex] || '').match(/[ㄱㄴㄷㄹㅁ]/g) || []);
  var local = stmt.refutation || stmt.explanation || stmt.why || '';
  // References to another statement belong in the full explanation only.
  if ((String(local).match(/[ㄱㄴㄷㄹㅁ]/g) || []).some(function(k) { return k !== key; })) local = '';
  var context = labelText(q.stem || q.prompt || '');
  var row = labelText(key + '. ' + (stmt.t || stmt.text || ''));
  return {
    q: '[MTF 진술 판별] ' + (context ? context + '\n' : '') + row,
    a: (truth.indexOf(key) >= 0 ? '참(O)' : '거짓(X)') + (local ? ' — ' + labelText(local) : ''),
    fullExpl: labelText(q.explanation || '')
  };
}

function mtfOrigin(q, stmt) {
  var key = stmt.k || stmt.label;
  var truth = q.bogiCorrect || (String((q.choices || [])[q.answerIndex] || '').match(/[ㄱㄴㄷㄹㅁ]/g) || []);
  return JSON.stringify([q.stem || q.prompt || '', key, stmt.t || stmt.text || '', truth.indexOf(key) >= 0]);
}

function mtfCardMatches(card, q, stmt) {
  if (card.mtfSource) return card.mtfSource === mtfOrigin(q, stmt);
  var row = stmt.t || stmt.text || '';
  var saved = String(card.q || '');
  // The old ledger did not record the stem. Keep an identical legacy
  // statement available but do not attach a newly invented premise to it.
  if (typeof card.fullExpl !== 'string') return saved === '[MTF 진술 판별] ' + row;
  var index = q.bogi.indexOf(stmt);
  var order = bogiOrder(null, q.bogi);
  var choices = bogiOrder(null, q.choices || []);
  // Earlier v5 cards include the displayed letter but not the permutation.
  // Test just the possible label positions, never a fuzzy text match.
  return order.some(function(_, at) {
    var trial = order.slice();
    trial[index] = at;
    trial[at] = index;
    var value = mtfReviewContent(q, stmt, trial, choices);
    return value.q === saved && String(card.a || '').split(' — ')[0] === value.a.split(' — ')[0];
  });
}

function srDisplayContent(card) {
  if (String(card.hash).indexOf('cbm-') === 0) {
    var current = ((CH.assessments && CH.assessments.ox) || []).filter(function(ox) {
      var base = srCardHash('cbm-' + ox.id);
      return (oxReviewKeys.get(base) || base) === card.hash &&
        card.q === '[O/X 개념 경계] ' + (ox.claim || ox.prompt || '');
    });
    // Refresh the explanation for display only. Preserve grades and due dates.
    return current.length === 1 ? Object.assign({}, card, { a: oxReviewAnswer(current[0]) }) : card;
  }
  if (String(card.hash).indexOf('mtf-') !== 0) return card;
  var matches = [];
  ((CH.assessments && CH.assessments.bogi) || []).forEach(function(q) {
    if (!Array.isArray(q.bogi)) return;
    q.bogi.forEach(function(stmt) {
      var base = srCardHash('mtf-' + q.id + '-' + (stmt.k || stmt.label));
      if ((mtfReviewKeys.get(base) || base) !== card.hash || !mtfCardMatches(card, q, stmt)) return;
      if (!card.mtfSource && typeof card.fullExpl !== 'string') {
        matches.push({ q: '[이전 복습 · 발문 미저장] ' + (stmt.t || stmt.text || '') });
        return;
      }
      // Always refresh the question, truth and explanation as one set.
      var order = bogiOrder(card.mtfOrder, q.bogi);
      var choices = bogiOrder(card.mtfChoices, q.choices || []);
      matches.push(mtfReviewContent(q, stmt, order, choices));
    });
  });
  return matches.length === 1 ? Object.assign({}, card, matches[0]) : card;
}

function commitMtfConfidence(qId, origKey, confLevel) {
  if (!APP.mtfPending[qId] || APP.mtfPending[qId][origKey] === undefined) return;
  var pickVal = !!APP.mtfPending[qId][origKey];
  delete APP.mtfPending[qId][origKey];
  var lv = normConfLevel(confLevel);
  if (!APP.mtfAnswers[qId]) APP.mtfAnswers[qId] = {};
  APP.mtfAnswers[qId][origKey] = { pick: pickVal, conf: lv };
  var bogiList = (CH && CH.assessments && CH.assessments.bogi) || [];
  var q = bogiList.filter(function(x) { return x.id === qId; })[0];
  if (q) {
    var bogiArr = Array.isArray(q.bogi) ? q.bogi : [];
    var stmt = bogiArr.filter(function(b) { return (b.k || b.label) === origKey; })[0];
    var corrOrig = q.bogiCorrect || ((String((q.choices || [])[q.answerIndex] || '').match(/[ㄱㄴㄷㄹㅁ]/g)) || []);
    var corr = corrOrig.indexOf(origKey) >= 0;
    var isOk = pickVal === corr;
    if (stmt && (!isOk || lv < 3)) {
      var order = bogiOrder(APP.bogiPerms[qId], bogiArr);
      var content = mtfReviewContent(q, stmt, order, bogiOrder(APP.choicePerms[qId], q.choices || []));
      var card = buildDiagnosticSrCard('mtf-' + q.id + '-' + origKey, '', '', content.a, isOk, lv);
      card.hash = mtfReviewKeys.get(card.hash) || card.hash;
      card.mtfSource = mtfOrigin(q, stmt);
      card.mtfOrder = order.slice();
      card.mtfChoices = bogiOrder(APP.choicePerms[qId], q.choices || []).slice();
      card.q = content.q;
      card.fullExpl = content.fullExpl;
      upsertDiagnosticSrCard(card);
    }
  }
  saveV26ViewState();
  renderMain();
  renderTopControls();
}

function toggleMtfFullExpl(qId) {
  APP.mtfFullExplOpen[qId] = !APP.mtfFullExplOpen[qId];
  renderMain();
}

function renderConfFeedbackHeader(st, corr) {
  if (!st) return '정답: ' + (corr ? 'O (참)' : 'X (거짓)');
  var lv = normConfLevel(st.conf);
  var isOk = st.pick === corr;
  var tag = '선택: ' + (st.pick ? 'O' : 'X') + ' / ' + confShortLabel(lv);
  if (!isOk && lv === 3) {
    return '[최우선] 근거 있음으로 틀림 — 오개념 교정 대상 (복습 큐 맨 앞 / 7일 뒤 재확인 예약) [' + tag + ']';
  }
  if (!isOk) {
    return '오답입니다 — 복습 큐에 저장했습니다. (정답: ' + (corr ? 'O (참)' : 'X (거짓)') + ' / ' + tag + ')';
  }
  if (lv < 3) {
    return '정답이지만 근거 보강이 필요합니다(' + confShortLabel(lv) + ') — 복습 큐에 저장했습니다. [' + tag + ']';
  }
  return '정확한 판별입니다! [' + tag + ']';
}

function renderAssessmentsHtml(forceOpen) {
  var asmt = (CH && CH.assessments) || null;
  if (!asmt) return '';
  var parts = [];

  var oxList = asmt.ox || [];
  if (oxList.length) {
    var oxIds = oxList.map(function(o) { return o.id; });
    if (!Array.isArray(APP.oxOrder) || APP.oxOrder.length !== oxIds.length ||
        !oxIds.every(function(id) { return APP.oxOrder.indexOf(id) !== -1; })) {
      APP.oxOrder = shuffleArr(oxIds);
    }
    oxList = oxList.slice().sort(function(a,b) { return APP.oxOrder.indexOf(a.id) - APP.oxOrder.indexOf(b.id); });
    var oxDone = oxList.filter(function(o) { return !!APP.oxAnswers[o.id]; }).length;
    var showOxKey = !!forceOpen || oxDone === oxList.length;
    parts.push('<div class="workbench-card" style="border-color:var(--tok-r);">' +
      '<div class="prob-card-head">' +
        '<span class="wb-badge" style="margin-bottom:0;background:var(--tok-r-bg);color:var(--tok-r);">⚖️ 단원 종합 개념 경계 O/X 점검 (' + oxList.length + '문항)</span>' +
        '<span style="font-size:var(--fs-small);font-weight:700;color:var(--ink-muted);">모든 문항의 답과 근거 수준을 고르면 결과와 복습 카드가 열립니다. (' + oxDone + '/' + oxList.length + ')</span>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:12px;">' +
        oxList.map(function(ox, idx) {
          var st = APP.oxAnswers[ox.id];
          var pend = APP.oxPending[ox.id];
          var hasPend = pend !== undefined;
          var answered = showOxKey;
          var corr = ox.answer === 'O' || ox.oxCorrect === true || ox.answer === true;
          var lv = st ? normConfLevel(st.conf) : 3;
          var isOk = st ? (st.pick === corr) : true;
          var isUncertain = st && isOk && lv < 3;
          var isHighMis = st && !isOk && lv === 3;
          var fbCls = !st ? 'ok' : (isHighMis ? 'err fb-high-mis' : (!isOk ? 'err' : (isUncertain ? 'warn' : 'ok')));
          var curPick = hasPend ? pend : (st ? st.pick : null);
          return '<div class="eq-box prob-single-col" id="ox-' + esc(ox.id) + '" style="background:var(--paper);">' +
            '<div style="font-size:var(--fs-body);color:var(--ink);font-weight:700;line-height:1.72;margin-bottom:8px;"><strong>[O/X ' + (idx + 1) + ']</strong> ' + fmtText(ox.claim || ox.prompt || '') + '</div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
              '<button type="button" class="slot-chip' + (curPick === true ? ' selected' : '') + '" onclick="pickOxChoice(\'' + esc(ox.id) + '\',true)">⭕ O (참)</button>' +
              '<button type="button" class="slot-chip' + (curPick === false ? ' selected' : '') + '" onclick="pickOxChoice(\'' + esc(ox.id) + '\',false)">❌ X (거짓)</button>' +
            '</div>' +
            (hasPend && !st ? '<div class="conf-step-bar">' +
              '<span class="conf-step-label">근거 수준 선택:</span>' +
              CONF_LEVELS.map(function(cl) {
                return '<button type="button" class="slot-chip" onclick="commitOxConfidence(\'' + esc(ox.id) + '\',' + cl.level + ')">' + cl.label + '</button>';
              }).join('') +
            '</div>' : '') +
            (st && !answered ? '<div class="conf-step-bar">응답 기록됨 (' + esc(confShortLabel(st.conf)) + ')</div>' : '') +
            (answered ? '<div class="fb-box show ' + fbCls + '">' +
              '<strong>' + renderConfFeedbackHeader(st, corr) + '</strong>' +
              (isHighMis ? '<div style="margin-top:4px;font-size:var(--fs-small);font-weight:700;">정답: ' + (corr ? 'O (참)' : 'X (거짓)') + '</div>' : '') +
              (ox.misconception ? '<div style="margin-top:5px;padding:5px 8px;background:var(--paper);border-radius:6px;border:1px solid var(--tok-lam);font-size:var(--fs-body);color:var(--ink);"><strong>관련 오개념:</strong> ' + fmtText(ox.misconception) + '</div>' : '') +
              (ox.refutation ? '<div style="margin-top:5px;padding:5px 8px;background:var(--paper);border-radius:6px;border:1px solid var(--line);font-size:var(--fs-body);color:var(--ink);"><strong>오개념 반박:</strong> ' + fmtText(ox.refutation) + '</div>' : '') +
              (ox.targetAxis ? '<div style="margin-top:5px;padding:5px 8px;background:var(--paper);border-radius:6px;border:1px solid var(--line);font-size:var(--fs-body);color:var(--ink);"><strong>판단 축:</strong> ' + fmtText(ox.targetAxis) + '</div>' : '') +
              '<div style="margin-top:5px;font-size:var(--fs-body);color:var(--ink);">' + fmtText(ox.explanation || '') + '</div>' +
            '</div>' : '') +
          '</div>';
        }).join('') +
      '</div>' +
    '</div>');
  }

  var bogiList = asmt.bogi || [];
  bogiList.forEach(function(q) {
    var bogiArr = Array.isArray(q.bogi) ? q.bogi.map(function(b) {
      return {
        k: b.k || b.label,
        t: b.t || b.text,
        misconception: b.misconception || '',
        refutation: b.refutation || '',
        explanation: b.explanation || b.why || ''
      };
    }) : [];
    if (!bogiArr.length) return;
    if (!APP.choiceSets[q.id]) APP.choiceSets[q.id] = trainingChoiceSet(q);
    if (!APP.choicePerms[q.id]) APP.choicePerms[q.id] = shuffleArr((q.choices || []).map(function(_, i) { return i; }));
    if (!APP.bogiPerms[q.id]) APP.bogiPerms[q.id] = bogiArr.map(function(_, i) { return i; });
    var bPerm = APP.bogiPerms[q.id];
    var cPerm = APP.choicePerms[q.id];
    var labelText = bogiReferences(q, bPerm, cPerm);
    var origToDisp = {};
    bPerm.forEach(function(origIdx, dispIdx) {
      origToDisp[bogiArr[origIdx].k] = BOGI_DISP_LETTERS[dispIdx];
    });
    var remapChoiceStr = function(str) {
      var mapped = (String(str || '').match(/[ㄱㄴㄷㄹㅁ]/g) || []).map(function(ch) { return origToDisp[ch] || ch; });
      mapped.sort(function(a, b) { return BOGI_DISP_LETTERS.indexOf(a) - BOGI_DISP_LETTERS.indexOf(b); });
      return mapped.join(', ');
    };
    var corrOrig = q.bogiCorrect || ((String((q.choices || [])[q.answerIndex] || '').match(/[ㄱㄴㄷㄹㅁ]/g)) || []);
    var corrDisp = corrOrig.map(function(ch) { return origToDisp[ch] || ch; });
    corrDisp.sort(function(a, b) { return BOGI_DISP_LETTERS.indexOf(a) - BOGI_DISP_LETTERS.indexOf(b); });

    var starred = !!APP.mcqBookmarks[q.id];
    var isMtf = APP.mcqMode !== 'five';
    var bodyHtml = '';

    if (isMtf) {
      var ansMap = APP.mtfAnswers[q.id] || {};
      var pendMap = APP.mtfPending[q.id] || {};
      var answeredCnt = 0, okCnt = 0, highMisCnt = 0, uncertainOkCnt = 0;
      var stmtRowsHtml = bPerm.map(function(origIdx, dispIdx) {
        var b = bogiArr[origIdx];
        var origKey = b.k;
        var dispLetter = BOGI_DISP_LETTERS[dispIdx];
        var corr = corrOrig.indexOf(origKey) >= 0;
        var st = ansMap[origKey];
        var hasPend = pendMap[origKey] !== undefined;
        var pendVal = pendMap[origKey];
        var lv = st ? normConfLevel(st.conf) : 3;
        var isOk = st ? (st.pick === corr) : true;
        var isHighMis = st && !isOk && lv === 3;
        var isUncertain = st && isOk && lv < 3;
        if (st) {
          answeredCnt++;
          if (isOk) okCnt++;
          if (isHighMis) highMisCnt++;
          if (isUncertain) uncertainOkCnt++;
        }
        var curPick = hasPend ? pendVal : (st ? st.pick : null);
        var showFb = !!forceOpen || !!st;
        var fbCls = !st ? 'ok' : (isHighMis ? 'err fb-high-mis' : (!isOk ? 'err' : (isUncertain ? 'warn' : 'ok')));
        return '<div class="mtf-stmt-row" data-mtf-key="' + esc(origKey) + '">' +
          '<div class="mtf-stmt-text"><strong>' + dispLetter + '.</strong> ' + fmtOne(labelText(b.t)) + '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            '<button type="button" class="slot-chip' + (curPick === true ? ' selected' : '') + '" onclick="pickMtfChoice(\'' + esc(q.id) + '\',\'' + esc(origKey) + '\',true)">⭕ O (참)</button>' +
            '<button type="button" class="slot-chip' + (curPick === false ? ' selected' : '') + '" onclick="pickMtfChoice(\'' + esc(q.id) + '\',\'' + esc(origKey) + '\',false)">❌ X (거짓)</button>' +
          '</div>' +
          (hasPend && !st ? '<div class="conf-step-bar">' +
            '<span class="conf-step-label">근거 수준 선택 → 즉시 채점:</span>' +
            CONF_LEVELS.map(function(cl) {
              return '<button type="button" class="slot-chip" onclick="commitMtfConfidence(\'' + esc(q.id) + '\',\'' + esc(origKey) + '\',' + cl.level + ')">' + cl.label + '</button>';
            }).join('') +
          '</div>' : '') +
          (showFb ? '<div class="fb-box show ' + fbCls + '">' +
            '<strong>' + renderConfFeedbackHeader(st, corr) + '</strong>' +
            (isHighMis ? '<div style="margin-top:4px;font-size:var(--fs-small);font-weight:700;">정답: ' + (corr ? 'O (참)' : 'X (거짓)') + '</div>' : '') +
            (b.misconception ? '<div style="margin-top:5px;padding:5px 8px;background:var(--paper);border-radius:6px;border:1px solid var(--tok-lam);font-size:var(--fs-body);color:var(--ink);"><strong>관련 오개념:</strong> ' + fmtText(labelText(b.misconception)) + '</div>' : '') +
            (b.refutation ? '<div style="margin-top:5px;padding:5px 8px;background:var(--paper);border-radius:6px;border:1px solid var(--line);font-size:var(--fs-body);color:var(--ink);"><strong>오개념 반박:</strong> ' + fmtText(labelText(b.refutation)) + '</div>' : '') +
            (b.explanation ? '<div style="margin-top:5px;font-size:var(--fs-body);color:var(--ink);">' + fmtText(labelText(b.explanation)) + '</div>' : '') +
          '</div>' : '') +
        '</div>';
      }).join('');

      var allDone = answeredCnt === bogiArr.length;
      var showFullExpl = !!forceOpen || allDone || !!APP.mtfFullExplOpen[q.id];
      var pctStr = answeredCnt ? Math.round((okCnt / answeredCnt) * 100) + '%' : '—';
      bodyHtml =
        '<div class="mtf-stmt-list">' + stmtRowsHtml + '</div>' +
        '<div class="mtf-summary-bar">' +
          '<span>진술별 부분 집계: ' + answeredCnt + ' / ' + bogiArr.length + ' 판별, 정답 ' + okCnt + '개 (' + pctStr + ')' +
            (highMisCnt ? ' / <span style="color:var(--tok-lam);">근거 있음 오답 ' + highMisCnt + '건</span>' : '') +
            (uncertainOkCnt ? ' / <span style="color:var(--tok-r);">근거 보강 ' + uncertainOkCnt + '건</span>' : '') +
          '</span>' +
          (!allDone && !forceOpen ? '<button type="button" class="pill-btn" onclick="toggleMtfFullExpl(\'' + esc(q.id) + '\')">' + (APP.mtfFullExplOpen[q.id] ? '전체 해설 접기' : '전체 해설 보기') + '</button>' : '') +
        '</div>' +
        (showFullExpl ? '<div class="fb-box show ' + (allDone && okCnt === bogiArr.length && !uncertainOkCnt ? 'ok' : 'warn') + '">' +
          '<strong>전체 진술 해설</strong> (옳은 진술: <strong>' + corrDisp.join(', ') + '</strong>)<br>' +
          '<div style="margin-top:4px;font-size:var(--fs-body);color:var(--ink);">' + fmtText(labelText(q.explanation || '')) + '</div>' +
        '</div>' : '');
    } else {
      var submitted = !!forceOpen || !!APP.mcqSubmitted[q.id];
      var selDisp = APP.mcqSelected[q.id];
      var isCorrect = (selDisp === undefined && !!forceOpen) || (submitted && selDisp !== undefined && cPerm[selDisp] === q.answerIndex);
      bodyHtml =
        '<div style="background:var(--paper-alt);border:1px solid var(--line);border-radius:9px;padding:11px 13px;font-size:var(--fs-body);color:var(--ink);line-height:1.76;">' +
          '<div style="font-size:var(--fs-micro);font-weight:800;color:var(--ink-muted);margin-bottom:4px;">&lt;보 기&gt;</div>' +
          bPerm.map(function(origIdx, dispIdx) {
            return '<div><strong>' + BOGI_DISP_LETTERS[dispIdx] + '.</strong> ' + fmtOne(labelText(bogiArr[origIdx].t)) + '</div>';
          }).join('') +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-top:10px;">' +
          cPerm.map(function(origChoiceIdx, dispChoiceIdx) {
            var label = remapChoiceStr(APP.choiceSets[q.id][origChoiceIdx]);
            var picked = selDisp === dispChoiceIdx;
            var isAns = origChoiceIdx === q.answerIndex;
            var borderCol = picked ? 'var(--tok-p)' : 'var(--line-strong)';
            var bgCol = picked ? 'var(--tok-p-bg)' : 'var(--paper-alt)';
            if (submitted && isAns) { borderCol = 'var(--tok-ym)'; bgCol = 'var(--tok-ym-bg)'; }
            else if (submitted && picked && !isAns) { borderCol = 'var(--tok-lam)'; bgCol = 'var(--tok-lam-bg)'; }
            return '<button type="button" class="slot-chip" style="border-color:' + borderCol + ';background:' + bgCol + ';" onclick="APP.mcqSelected[\'' + esc(q.id) + '\']=' + dispChoiceIdx + ';APP.mcqSubmitted[\'' + esc(q.id) + '\']=true;saveV26ViewState();renderMain();">' +
              '<strong>' + ['①','②','③','④','⑤'][dispChoiceIdx] + '</strong> ' + esc(label) + '</button>';
          }).join('') +
        '</div>' +
        (submitted ? '<div class="fb-box show ' + (isCorrect ? 'ok' : 'err') + '">' +
          '<strong>' + (isCorrect ? '정답입니다!' : '오답입니다.') + '</strong> (옳은 보기: <strong>' + corrDisp.join(', ') + '</strong>)<br>' +
          '<div style="margin-top:4px;font-size:var(--fs-body);color:var(--ink);">' + fmtText(labelText(q.explanation || '')) + '</div>' +
        '</div>' : '');
    }

    parts.push('<div class="workbench-card" id="bogi-' + esc(q.id) + '" style="border-color:var(--tok-p);">' +
      '<div class="prob-single-col">' +
        '<div class="prob-card-head">' +
          '<span class="wb-badge" style="margin-bottom:0;background:var(--tok-p-bg);color:var(--tok-p);">' + (isMtf ? ('🛡️ 단원 종합 진술별 판별 (MTF, ' + bogiArr.length + '진술)') : '🛡️ 단원 종합 &lt;보기&gt; 판별 문항') + '</span>' +
          '<button type="button" class="pill-btn' + (isMtf ? ' active' : '') + '" onclick="APP.mcqMode=\'mtf\';saveV26ViewState();renderMain();">진술별 O/X</button>' +
          '<button type="button" class="pill-btn' + (!isMtf ? ' active' : '') + '" onclick="APP.mcqMode=\'five\';APP.mcqSubmitted[\'' + esc(q.id) + '\']=false;saveV26ViewState();renderMain();">5지선다</button>' +
          '<button type="button" class="pill-btn" onclick="shuffleMcqItem(\'' + esc(q.id) + '\',' + q.choices.length + ',' + bogiArr.length + ')">🔀 보기 섞기</button>' +
          '<button type="button" class="pill-btn' + (starred ? ' active' : '') + '" onclick="APP.mcqBookmarks[\'' + esc(q.id) + '\']=!APP.mcqBookmarks[\'' + esc(q.id) + '\'];saveV26ViewState();renderMain();">' + (starred ? '★ 복습 표시됨' : '☆ 복습 표시') + '</button>' +
        '</div>' +
        '<div style="font-size:var(--fs-body);color:var(--ink);font-weight:700;line-height:1.72;margin-bottom:10px;">' + fmtText(labelText(q.stem || q.prompt || '')) + '</div>' +
        bodyHtml +
      '</div>' +
    '</div>');
  });

  var essayList = asmt.essay || [];
  essayList.forEach(function(cr) {
    var open = !!forceOpen || !!APP.crRevealed[cr.id];
    var checks = APP.crChecks[cr.id] || {};
    var neg = APP.crNegFlag[cr.id] || {};
    var crits = (cr.atomicCriteria && cr.atomicCriteria.length) ? cr.atomicCriteria : (cr.rubric || []);
    var weights = crits.map(function(crit) {
      var pts = crit && typeof crit === 'object' ? crit.points : null;
      return typeof pts === 'number' && Number.isFinite(pts) && pts >= 0 ? pts : 1;
    });
    var totalPts = weights.reduce(function(n,pt) { return n + pt; }, 0);
    var finalPts = weights.reduce(function(n,pt,i) { return n + (checks[i] && !neg[i] ? pt : 0); }, 0);
    var negHit = Object.keys(neg).some(function(i) { return !!neg[i]; });
    var zeroAll = (cr.negativeConstraints || []).some(function(v) {
      return /(?:답안\s*전체|문항\s*전체|전체\s*(?:답안|문항|점수)?|총점)\s*(?:은|을|는|이|의|을\s*모두)?\s*0점/.test(String(v));
    });
    if (neg.all && zeroAll) finalPts = 0;
    var draftVal = APP.crDrafts[cr.id] || '';
    parts.push('<div class="workbench-card" id="essay-' + esc(cr.id) + '" style="border-color:var(--tok-ym);">' +
      '<div class="prob-single-col">' +
        '<div class="prob-card-head">' +
          '<span class="wb-badge" style="margin-bottom:0;background:var(--tok-ym-bg);color:var(--tok-ym);">📝 서술형 핵심 논리 자가채점</span>' +
          '<span style="font-size:var(--fs-small);font-weight:700;color:var(--ink-muted);">머릿속으로 정리한 뒤 채점 기준표를 펼쳐 자가채점하세요</span>' +
        '</div>' +
        '<div style="font-size:var(--fs-body);color:var(--ink);font-weight:700;line-height:1.72;margin-bottom:10px;">' + fmtText(cr.prompt || cr.question || '') + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">' +
          '<input type="text" value="' + esc(draftVal) + '" oninput="APP.crDrafts[\'' + esc(cr.id) + '\']=this.value" placeholder="(선택) 핵심 인과 요약 메모" style="flex:1;min-width:190px;padding:7px 10px;border:1px solid var(--line-strong);border-radius:8px;background:var(--paper-alt);color:var(--ink);font-size:var(--fs-small);font-family:inherit;">' +
          '<button type="button" class="pill-btn' + (open ? ' active' : '') + '" onclick="APP.crRevealed[\'' + esc(cr.id) + '\']=!APP.crRevealed[\'' + esc(cr.id) + '\'];saveV26ViewState();renderMain();">' +
            (open ? '채점 기준표 접기' : '채점 기준표 열기') +
          '</button>' +
        '</div>' +
        (open ? '<div style="margin-top:12px;display:flex;flex-direction:column;gap:9px;">' +
          '<div style="padding:10px 12px;background:var(--paper-alt);border:1px solid var(--line);border-radius:8px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">' +
              '<strong style="font-size:var(--fs-small);color:var(--tok-ym);">1층 필수 원자 명제 (내 답안에 포함된 항목 체크)</strong>' +
              '<span style="font-size:var(--fs-small);font-weight:800;color:' + (negHit ? 'var(--tok-lam)' : 'var(--tok-p)') + ';">점수: ' + finalPts + ' / ' + totalPts + '점' + (cr.carryForward ? ' (연쇄 감점 면제)' : '') + '</span>' +
            '</div>' +
            crits.map(function(crit, idx) {
              var critTxt = (crit && typeof crit === 'object') ? (crit.criterion || crit.text || crit.desc || '') : String(crit || '');
              return '<label style="display:flex;align-items:flex-start;gap:8px;padding:5px 0;cursor:pointer;font-size:var(--fs-body);color:var(--ink);line-height:1.65;">' +
                '<input type="checkbox"' + (checks[idx] ? ' checked' : '') + ' onchange="toggleCrCriterion(\'' + esc(cr.id) + '\',' + idx + ')" style="margin-top:4px;accent-color:var(--tok-ym);">' +
                '<span><strong>' + (idx + 1) + '번 (' + weights[idx] + '점)</strong> ' +
                  fmtOne(critTxt) + (neg[idx] ? ' (해당 항목 제외)' : '') + '</span>' +
              '</label>';
            }).join('') +
          '</div>' +
          ((cr.acceptedEquivalents && cr.acceptedEquivalents.length) ? '<div style="padding:8px 11px;background:var(--paper-elev);border:1px solid var(--line);border-radius:8px;font-size:var(--fs-body);color:var(--ink);"><strong style="color:var(--tok-p);">2층 인정 동치 표현:</strong> ' + fmtText(cr.acceptedEquivalents.join(' | ')) + '</div>' : '') +
          ((cr.negativeConstraints && cr.negativeConstraints.length) ? '<div style="padding:9px 11px;background:var(--tok-lam-bg);border:1px solid var(--tok-lam);border-radius:8px;font-size:var(--fs-body);color:var(--ink);">' +
            '<div style="font-weight:800;color:var(--tok-lam);margin-bottom:4px;">3층 인과 역전·양다리 감점 기준</div>' +
            cr.negativeConstraints.map(function(nc) { return '<div>• ' + fmtOne(nc) + '</div>'; }).join('') +
            '<div style="margin-top:8px;">아래에서 감점 기준에 해당하는 항목만 제외하세요. 부분 감점은 별도로 판단하세요.</div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:5px;">' +
            weights.map(function(pt, idx) {
              return '<label><input type="checkbox"' + (neg[idx] ? ' checked' : '') +
                ' onchange="toggleCrExclusion(\'' + esc(cr.id) + '\',' + idx + ')"> ' + (idx + 1) + '번 제외</label>';
            }).join('') +
            (zeroAll ? '<label><input type="checkbox"' + (neg.all ? ' checked' : '') +
              ' onchange="toggleCrExclusion(\'' + esc(cr.id) + '\',\'all\')"> 답안 전체 0점 적용</label>' : '') +
            '</div>' +
          '</div>' : '') +
          (cr.modelAnswer ? '<div style="padding:9px 11px;background:var(--paper);border:1px dashed var(--line-strong);border-radius:8px;font-size:var(--fs-body);color:var(--ink);"><strong>예시 답안:</strong> ' + fmtText(cr.modelAnswer) + '</div>' : '') +
        '</div>' : '') +
      '</div>' +
    '</div>');
  });

  return parts.length ? ('<div id="assessments" style="display:flex;flex-direction:column;gap:14px;">' + parts.join('') + '</div>') : '';
}

function renderTextbookProblemsHtml(forceOpen) {
  var list = (CH && Array.isArray(CH.textbookProblems)) ? CH.textbookProblems : [];
  if (!list.length) return '';
  return '<section class="worked-card" id="textbookProblemsSection" style="background:var(--paper-elev);">' +
    '<div class="prob-card-head">' +
      '<span class="wb-badge" style="margin-bottom:0;background:var(--tok-p-bg);color:var(--tok-p);">📖 단원 연습문제 모음 (' + list.length + '문항)</span>' +
    '</div>' +
    '<div style="display:flex;flex-direction:column;gap:10px;">' +
      list.map(function(tb, idx) {
        var ans = stripAnsPrefix(psText(tb.answer || ''));
        var solHtml = Array.isArray(tb.solutionOutline) ? renderSolutionOutlineHtml(tb.solutionOutline) : renderSolutionOutlineHtml(presolvedSteps(tb));
        return '<div class="eq-box prob-single-col" id="tb-' + esc(tb.id || ('tb' + idx)) + '" style="background:var(--paper);">' +
          '<div style="font-weight:700;line-height:1.74;"><strong>#' + (idx + 1) + '.</strong> ' + fmtSubqPrompt(glossedPrompt(tb)) + '</div>' +
          (tb.stateTable ? renderStateTableHtml(tb.stateTable) : '') +
          ((ans || solHtml) ? '<details class="prob-sol-details"' + (forceOpen ? ' open' : '') + '>' +
            '<summary>정답 및 해설 확인</summary>' +
            renderSolutionBoard(tb) +
            (ans ? '<div class="ps-stage-ans"><strong>정답:</strong> ' + fmtText(ans) + '</div>' : '') +
            solHtml +
          '</details>' : '') +
        '</div>';
      }).join('') +
    '</div>' +
  '</section>';
}

function renderExamModeHtml(forceOpen) {
  if (!CH || (!CH.examMode && !Array.isArray(CH.examSets))) return '';
  var sets = Array.isArray(CH.examSets) ? CH.examSets : [];
  var probs = (CH.problems || []).filter(function(p) { return p && (p.exam || p.examSet || CH.examMode); });
  if (!probs.length) return '';
  var curSet = sets.length ? sets[Math.min(APP.activeExamSet || 0, sets.length - 1)] : null;
  var shownProbs = (forceOpen || !curSet) ? probs : probs.filter(function(p) {
    return !p.examSet || p.examSet === (curSet.id || curSet.name || curSet);
  });
  var setBar = sets.length
    ? '<div class="exam-set-bar"><span style="font-size:var(--fs-small);font-weight:800;color:var(--accent);">시험 세트:</span>' +
        sets.map(function(s, i) {
          var lbl = typeof s === 'string' ? s : (s.label || s.title || s.name || ('세트 ' + (i + 1)));
          return '<button type="button" class="pill-btn' + (i === (APP.activeExamSet || 0) ? ' active' : '') + '" onclick="APP.activeExamSet=' + i + ';renderMain();">' + esc(lbl) + '</button>';
        }).join('') +
      '</div>'
    : '';
  return '<div id="examModeZone" style="display:flex;flex-direction:column;gap:14px;">' +
    setBar +
    shownProbs.map(function(p) { return renderProblemCardHtml(p, forceOpen); }).join('') +
  '</div>';
}

function renderActivityTileHtml(ac, badgeLbl) {
  if (!ac || typeof ac !== 'object') return '';
  var task = (ac.task && typeof ac.task === 'object') ? ac.task : ac;
  var askTxt = task.ask || task.prompt || task.question || ac.prompt || ac.question || '';
  var slots = Array.isArray(task.slots) ? task.slots : [];
  var tiles = Array.isArray(task.tiles) ? task.tiles : [];
  var hint = task.hint || ac.hint || '';
  var why = task.why || ac.why || ac.summary || '';
  if (!askTxt && !slots.length && !tiles.length && !ac.title) return '';
  return '<div class="worked-card" style="background:var(--paper-elev);">' +
    '<span class="wb-badge">' + badgeLbl + '</span>' +
    (ac.title ? '<div style="font-weight:800;margin:4px 0;">' + fmtOne(ac.title) + '</div>' : '') +
    (askTxt ? '<div style="font-weight:600;margin-top:4px;">' + fmtText(askTxt) + '</div>' : '') +
    (tiles.length ? '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">' + tiles.map(function(tl) {
      var lbl = typeof tl === 'string' ? tl : (tl.label || tl.text || tl.id || '');
      return '<span class="deriv-assump-chip">' + fmtOne(lbl) + '</span>';
    }).join('') + '</div>' : '') +
    (slots.length ? '<ul class="warmup-slot-list" style="margin-top:8px;">' + slots.map(function(sl, si) {
      var lbl = typeof sl === 'string' ? sl : (sl.label || sl.prompt || ('항목 ' + (si + 1)));
      var ans = typeof sl === 'object' ? (sl.answer || sl.expect || sl.match || '') : '';
      return '<li class="warmup-slot-row"><span class="warmup-slot-lbl">' + fmtOne(lbl) + '</span>' +
        (ans ? '<details class="prob-sol-details" style="margin-top:0;padding:3px 8px;"><summary>정답 확인</summary><div style="margin-top:3px;">' + fmtOne(ans) + '</div></details>' : '') +
      '</li>';
    }).join('') + '</ul>' : '') +
    (hint ? '<div style="margin-top:6px;font-size:var(--fs-small);color:var(--ink-soft);"><strong>힌트:</strong> ' + fmtOne(hint) + '</div>' : '') +
    (why ? '<div style="margin-top:6px;font-size:var(--fs-small);color:var(--ink-soft);">' + fmtText(why) + '</div>' : '') +
  '</div>';
}

function renderSectionLegacyActivityHtml(sec) {
  var parts = [];
  if (sec && Array.isArray(sec.reviewPrerequisites) && sec.reviewPrerequisites.length) {
    parts.push('<div class="deriv-assump-box" style="margin-bottom:4px;"><strong>선수 단원 연결:</strong> <span class="deriv-assump-chips">' +
      sec.reviewPrerequisites.map(function(rp) {
        var txt = typeof rp === 'string' ? rp : ((rp.chapter ? rp.chapter + ' ' : '') + (rp.topic || rp.label || rp.note || ''));
        return '<span class="deriv-assump-chip">' + fmtOne(txt) + '</span>';
      }).join('') + '</span></div>');
  }
  if (sec && sec.entryTask) {
    var et = sec.entryTask;
    parts.push(typeof et === 'object' ? renderActivityTileHtml(et, '🧭 도입 탐구 과제') : ('<div class="worked-card" style="background:var(--paper-elev);"><span class="wb-badge">🧭 도입 탐구 과제</span><div style="font-weight:700;margin-top:4px;">' + fmtText(et) + '</div></div>'));
  }
  if (sec && sec.activity && typeof sec.activity === 'object') {
    parts.push(renderActivityTileHtml(sec.activity, '🔬 절 개념 활동'));
  }
  if (sec && sec.mohrConstruction && typeof renderWidget === 'function') {
    parts.push('<div class="worked-card">' + renderWidget({ id: sec.id + '-mohr', widget: { kind: 'mohr-construction', params: sec.mohrConstruction } }) + '</div>');
  }
  return parts.join('');
}

function toggleDirectBogi(qId, letter) {
  if (!APP.mcqDirectSel[qId]) APP.mcqDirectSel[qId] = {};
  APP.mcqDirectSel[qId][letter] = !APP.mcqDirectSel[qId][letter];
  renderMain();
}

function shuffleArr(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function shuffleMcqItem(qId, nChoices, nBogi) {
  var cIdx = [], bIdx = [];
  for (var i = 0; i < nChoices; i++) cIdx.push(i);
  for (var j = 0; j < nBogi; j++) bIdx.push(j);
  APP.choicePerms[qId] = shuffleArr(cIdx);
  APP.bogiPerms[qId] = shuffleArr(bIdx);
  APP.mcqSelected[qId] = undefined;
  APP.mcqDirectSel[qId] = {};
  APP.mcqSubmitted[qId] = false;
  APP.mtfPending[qId] = {};
  APP.mtfAnswers[qId] = {};
  APP.mtfFullExplOpen[qId] = false;
  saveV26ViewState();
  renderMain();
}

function toggleCrExclusion(qId, target) {
  var neg = APP.crNegFlag[qId] || (APP.crNegFlag[qId] = {});
  neg[target] = !neg[target];
  saveV26ViewState();
  renderMain();
}

function toggleCrCriterion(qId, idx) {
  if (!APP.crChecks[qId]) APP.crChecks[qId] = {};
  APP.crChecks[qId][idx] = !APP.crChecks[qId][idx];
  saveV26ViewState();
  renderMain();
}

function setRestoreMaskMode(mode) {
  var next = (mode === 'cue' || mode === 'blank') ? mode : 'all';
  APP.restoreMaskMode = next;
  APP.restoreMask = (next !== 'all');
  APP.restorePeeked = {};
  saveV26ViewState();
  renderMain();
}

function toggleRestoreMask(on) {
  setRestoreMaskMode(on ? 'cue' : 'all');
}

function toggleRestorePeek(key) {
  if (!APP.restoreMask && APP.restoreMaskMode === 'all') return;
  APP.restorePeeked[key] = !APP.restorePeeked[key];
  renderMain();
}

function v26ApplySvgFocusHtml(svgHtml, stageState, idPrefix) {
  if (!svgHtml) return '';
  var out = String(svgHtml);
  // Prevent duplicate SVG internal id collisions across Mode 1 / Mode 2 / Mode 3 / SR drawer
  if (idPrefix) {
    out = out.replace(/\bid=(["'])([^"']+)\1/g, function(_, q, idv) {
      return 'id=' + q + idPrefix + '-' + idv + q;
    }).replace(/url\(#([^)]+)\)/g, function(_, idv) {
      return 'url(#' + idPrefix + '-' + idv + ')';
    }).replace(/href=(["'])#([^"']+)\1/g, function(_, q, idv) {
      return 'href=' + q + '#' + idPrefix + '-' + idv + q;
    });
  }
  var fl = (stageState && Array.isArray(stageState.focusLayers)) ? stageState.focusLayers : [];
  if (fl.length && stageState.dimOthers !== false) {
    var hasMatch = false;
    var reCheck = /\bdata-layer=(["'])([^"']+)\1/g, mc;
    while ((mc = reCheck.exec(out)) !== null) {
      if (fl.indexOf(mc[2]) >= 0) { hasMatch = true; break; }
    }
    if (hasMatch) {
      out = out.replace(/<svg\b([^>]*)>/i, function(full, attrs) {
        if (/\bclass=/.test(attrs)) {
          return '<svg' + attrs.replace(/\bclass=(["'])([^"']*)\1/, 'class=$1$2 stage-svg-dimmed$1') + '>';
        }
        return '<svg class="stage-svg-dimmed"' + attrs + '>';
      });
      out = out.replace(/<([a-zA-Z][\w:-]*)([^>]*\bdata-layer=(["'])([^"']+)\3[^>]*)>/g, function(full, tag, attrs, q, lName) {
        if (fl.indexOf(lName) < 0) return full;
        if (/\bclass=/.test(attrs)) {
          return '<' + tag + attrs.replace(/\bclass=(["'])([^"']*)\1/, 'class=$1$2 layer-focus$1') + '>';
        }
        return '<' + tag + ' class="layer-focus"' + attrs + '>';
      });
    }
  }
  return out;
}

var _RESTORE_DANGLE_RE = /(?:보겠습니다|살펴보겠습니다|알아보겠습니다|따져\s*보겠습니다|구해\s*보겠습니다|유도해\s*보겠습니다|계산해\s*보겠습니다|확인해\s*보겠습니다|추적해\s*보겠습니다|비교해\s*보겠습니다|적용해\s*보겠습니다|다음과\s*같습니다|아래와\s*같습니다|정리하면\s*다음과\s*같습니다|요약하면\s*다음과\s*같습니다|(?:다음|아래)\s*[^.!?]{0,20}(?:나타냅니다|표현됩니다|표현합니다|주어집니다|정의됩니다|정의합니다))[.!?]?$/;
var _RESTORE_ENUM_INTRO_RE = /(?:두\s*가지|2\s*가지|세\s*가지|3\s*가지|네\s*가지|4\s*가지)[^.!?]{0,35}(?:입니다|있습니다|나뉩니다|구분됩니다|분류됩니다|정리됩니다|판정합니다|요약됩니다)[.!?]$/;
var _RESTORE_EX_LEAD_RE = /^(?:예컨대|예를\s*들어|가령)\b/;

function v26SafeTruncate(str, maxLen) {
  var s = String(str || '');
  if (s.length <= maxLen) return s;
  var inMath = false, inBold = false, safeIdx = 0;
  for (var i = 0; i < s.length; i++) {
    var two = s.slice(i, i + 2);
    if (two === '\\(' || two === '\\[') { inMath = true; i++; continue; }
    if (two === '\\)' || two === '\\]') { inMath = false; i++; if (i + 1 <= maxLen) safeIdx = i + 1; continue; }
    if (!inMath && two === '**') { inBold = !inBold; i++; if (!inBold && i + 1 <= maxLen) safeIdx = i + 1; continue; }
    if (!inMath && !inBold && i + 1 <= maxLen && /[\s,;.)]/.test(s.charAt(i))) {
      safeIdx = i + 1;
    }
    if (i >= maxLen && !inMath && !inBold) break;
  }
  if (safeIdx < 24) return s;
  return s.slice(0, safeIdx).replace(/[\s,;]+$/, '') + '…';
}

function v26IsHeadingOnlyBlock(blk) {
  var t = String(blk || '').trim();
  if (!t || t.indexOf('\n') >= 0) return false;
  if (/^\*\*[^*]+\*\*$/.test(t) && t.length <= 90) return true;
  if (/^#{1,4}\s+/.test(t)) return true;
  return false;
}

function v26CompressBeatProse(proseStr, anchorStr) {
  var cleaned = v26StripDuplicateLead(proseStr || '', anchorStr || '');
  if (!cleaned) {
    var rawS = String(proseStr || '').trim();
    if (rawS && (/\\\(|\\\[/.test(rawS) && !/\\\(|\\\[/.test(String(anchorStr || '')))) return v26SafeTruncate(rawS.split(/\n{2,}/)[0].trim(), 260);
    return '';
  }
  var rawBlocks = cleaned.split(/\n{2,}/).map(function(p) { return p.trim(); }).filter(Boolean);
  var proseParas = [];
  var headingParas = [];
  var listParas = [];
  var tableParas = [];
  var eqParas = [];
  for (var bi = 0; bi < rawBlocks.length; bi++) {
    var blk = rawBlocks[bi];
    if (blk.indexOf(':::') === 0) continue;
    if (blk.charAt(0) === '|') {
      tableParas.push(blk);
      continue;
    }
    if (blk.indexOf('\\[') === 0 || blk.indexOf('$$') === 0) {
      eqParas.push(blk);
      continue;
    }
    if (/^(?:\d+\.|[-*•]\s)/.test(blk)) {
      listParas.push(blk);
      continue;
    }
    if (v26IsHeadingOnlyBlock(blk)) {
      headingParas.push(blk);
      continue;
    }
    // If previous prose paragraph introduced an enumeration or ends with '첫째', merge continuation
    if (proseParas.length && (
      (_RESTORE_ENUM_INTRO_RE.test(proseParas[proseParas.length - 1]) && /^(?:첫째|하나는)/.test(blk)) ||
      (proseParas[proseParas.length - 1].indexOf('첫째') >= 0 && proseParas[proseParas.length - 1].indexOf('둘째') < 0 && blk.indexOf('둘째') >= 0) ||
      (proseParas[proseParas.length - 1].indexOf('둘째') >= 0 && proseParas[proseParas.length - 1].indexOf('셋째') < 0 && blk.indexOf('셋째') >= 0)
    )) {
      proseParas[proseParas.length - 1] += ' ' + blk;
    } else {
      proseParas.push(blk);
    }
  }

  function compressCandidate(paraText) {
    var allSents = v26SplitSentencesSafe(paraText);
    if (!allSents.length) return '';
    var sents = [];
    for (var si = 0; si < allSents.length; si++) {
      var s = allSents[si];
      if (_RESTORE_DANGLE_RE.test(s)) {
        if (!sents.length) continue;
        break;
      }
      if (sents.length && _RESTORE_EX_LEAD_RE.test(s)) break;
      sents.push(s);
      var joined = sents.join(' ');
      var restJoined = allSents.slice(si + 1).join(' ');
      var needMoreEnum = false;
      if (joined.indexOf('첫째') >= 0 && joined.indexOf('둘째') < 0 && restJoined.indexOf('둘째') >= 0) {
        needMoreEnum = true;
      } else if ((/세\s*가지|3\s*가지|세\s*단/).test(joined) && joined.indexOf('둘째') >= 0 && joined.indexOf('셋째') < 0 && restJoined.indexOf('셋째') >= 0) {
        needMoreEnum = true;
      } else if (joined.indexOf('하나는') >= 0 && joined.indexOf('다른 하나는') < 0 && restJoined.indexOf('다른 하나는') >= 0) {
        needMoreEnum = true;
      } else if (_RESTORE_ENUM_INTRO_RE.test(s) && si + 1 < allSents.length && (allSents[si + 1].indexOf('첫째') >= 0 || allSents[si + 1].indexOf('하나는') >= 0)) {
        needMoreEnum = true;
      }
      if (!needMoreEnum && (sents.length >= 2 || joined.length >= 175)) break;
      if (joined.length >= 420) break;
    }

    if (sents.join(' ').indexOf('첫째') >= 0 && sents.join(' ').indexOf('둘째') < 0) {
      while (sents.length && sents.join(' ').indexOf('첫째') >= 0) sents.pop();
    }
    while (sents.length) {
      var last = sents[sents.length - 1];
      if (_RESTORE_DANGLE_RE.test(last) || _RESTORE_ENUM_INTRO_RE.test(last) || (sents.length > 1 && _RESTORE_EX_LEAD_RE.test(last))) {
        sents.pop();
        continue;
      }
      break;
    }
    if (!sents.length) return '';
    var res = sents.join(' ');
    return v26TextsOverlap(res, anchorStr || '') ? '' : res;
  }

  for (var pi = 0; pi < proseParas.length; pi++) {
    var got = compressCandidate(proseParas[pi]);
    if (got) return got;
  }
  // Fallback 1: bullet/numbered definition items (normalized into concise prose)
  if (listParas.length) {
    var items = [];
    listParas.forEach(function(lp) {
      lp.split('\n').forEach(function(ln) {
        var cleanLn = ln.replace(/^\s*(?:\d+\.|[-*•])\s+/, '').trim();
        if (cleanLn && !v26TextsOverlap(cleanLn, anchorStr || '')) items.push(cleanLn);
      });
    });
    if (items.length) {
      var picked = [];
      var len = 0;
      for (var ii = 0; ii < items.length && picked.length < 3; ii++) {
        if (picked.length && len + items[ii].length > 220) break;
        picked.push(items[ii]);
        len += items[ii].length + 3;
      }
      var listRes = picked.join(', ');
      if (listRes && !v26TextsOverlap(listRes, anchorStr || '')) return listRes;
    }
  }
  // Fallback 1b: Markdown comparison table rows (summarize key rows when beat prose is table-only)
  if (tableParas.length) {
    var tItems = [];
    tableParas.forEach(function(tp) {
      var rows = tp.split('\n').map(function(l) { return l.trim(); }).filter(function(l) {
        return l.charAt(0) === '|' && !/^\|[\s:|\-]+\|$/.test(l);
      });
      for (var ri = 1; ri < rows.length && tItems.length < 4; ri++) {
        var cells = rows[ri].replace(/^\||\|$/g, '').split('|').map(function(c) { return c.trim(); }).filter(Boolean);
        if (cells.length >= 2) tItems.push(cells[0] + ': ' + cells[1]);
        else if (cells.length === 1) tItems.push(cells[0]);
      }
    });
    if (tItems.length) {
      var tblPicked = [], tblLen = 0;
      for (var ti = 0; ti < tItems.length; ti++) {
        if (tblPicked.length && tblLen + tItems[ti].length + 2 > 220) break;
        tblPicked.push(tItems[ti]);
        tblLen += tItems[ti].length + 2;
      }
      var tblRes = v26SafeTruncate(tblPicked.join(', '), 240);
      if (!v26TextsOverlap(tblRes, anchorStr || '')) return tblRes;
    }
  }
  // Fallback 2: display equation or concise first clause if prose had only equations/intro
  for (var ei = 0; ei < eqParas.length; ei++) {
    var eqInline = eqParas[ei].replace(/^\\\[/, '\\(').replace(/\\\]$/, '\\)').replace(/^\$\$/, '\\(').replace(/\$\$$/, '\\)').trim();
    if (eqInline && !v26TextsOverlap(eqInline, anchorStr || '')) return eqInline;
  }
  for (var fi = 0; fi < proseParas.length; fi++) {
    var fallbackSents = v26SplitSentencesSafe(proseParas[fi]).filter(function(s) {
      return s && !_RESTORE_DANGLE_RE.test(s) && !v26TextsOverlap(s, anchorStr || '');
    });
    if (fallbackSents.length) return fallbackSents[0];
  }
  if (headingParas.length && !v26TextsOverlap(headingParas[0], anchorStr || '')) return headingParas[0];
  return '';
}

function v26ResolveBeatVisual(sec, beatIdx, idPrefix) {
  if (!sec) return null;
  var beats = sec.beats || [];
  var b = beats[beatIdx] || beats[0];
  if (!b) return null;
  var assetMap = getStageAssetMap();
  var st = b.stageState || {};
  var rawSvg = b.miniSvg || '';
  var title = '';
  if (!rawSvg) {
    var candId = st.assetId || sec.defaultAsset || (sec.assets && sec.assets[0]) || '';
    var aObj = candId ? assetMap[candId] : null;
    if (aObj && (aObj.svg || (aObj.diagram && aObj.diagram.svg))) {
      rawSvg = aObj.svg || aObj.diagram.svg || '';
      title = aObj.title || (aObj.diagram && aObj.diagram.title) || '';
    }
  }
  if (!rawSvg && Array.isArray(sec.diagrams)) {
    for (var di = 0; di < sec.diagrams.length; di++) {
      if (sec.diagrams[di] && sec.diagrams[di].svg) {
        rawSvg = sec.diagrams[di].svg;
        title = sec.diagrams[di].title || '';
        break;
      }
    }
  }
  var focusedSvg = rawSvg ? v26ApplySvgFocusHtml(rawSvg, st, idPrefix || ('vr-' + sec.id + '-' + beatIdx)) : '';
  return {
    secId: sec.id,
    secNum: sec.num || '',
    secHeading: sec.heading || '',
    beatIdx: beatIdx,
    anchor: b.anchor || '',
    proseSummary: v26CompressBeatProse(b.prose || '', b.anchor || ''),
    chunks: (b.rigor && Array.isArray(b.rigor.chunks)) ? b.rigor.chunks : [],
    rigorItems: (b.rigor && Array.isArray(b.rigor.items)) ? b.rigor.items.slice(0, 2) : [],
    svgHtml: focusedSvg,
    focusNote: st.focusNote || '',
    title: title
  };
}

function v26FindBestBeatForItem(secId, itemObj) {
  var secs = getSections();
  var sec = null;
  if (secId) {
    var canon = resolveCanonicalSecId(secId);
    for (var i = 0; i < secs.length; i++) {
      if (secs[i].id === canon || secs[i].id === secId) { sec = secs[i]; break; }
    }
  }
  if (!sec && itemObj && itemObj.section) {
    var c2 = resolveCanonicalSecId(itemObj.section);
    for (var j = 0; j < secs.length; j++) {
      if (secs[j].id === c2) { sec = secs[j]; break; }
    }
  }
  if (!sec || !sec.beats || !sec.beats.length) return null;
  if (itemObj && typeof itemObj.beatIndex === 'number' && sec.beats[itemObj.beatIndex]) {
    return { sec: sec, beatIdx: itemObj.beatIndex };
  }
  var txt = String(
    (itemObj && (itemObj.method || itemObj.title || itemObj.promptKo || itemObj.prompt || itemObj.q || '')) || ''
  ).toLowerCase();
  var bestIdx = 0, bestScore = -1;
  var tokens = txt.replace(/[^가-힣a-z0-9\s]/g, ' ').split(/\s+/).filter(function(w) { return w.length >= 2; });
  for (var bi = 0; bi < sec.beats.length; bi++) {
    var hay = (String(sec.beats[bi].anchor || '') + ' ' + String((sec.beats[bi].stageState && sec.beats[bi].stageState.focusNote) || '')).toLowerCase();
    var sc = 0;
    for (var ti = 0; ti < tokens.length; ti++) {
      if (hay.indexOf(tokens[ti]) >= 0) sc++;
    }
    if (sc > bestScore) { bestScore = sc; bestIdx = bi; }
  }
  return { sec: sec, beatIdx: bestIdx };
}

function renderPrincipleRecallBoxHtml(secId, itemObj, autoOpen) {
  var hit = v26FindBestBeatForItem(secId, itemObj);
  if (!hit) return '';
  var vis = v26ResolveBeatVisual(hit.sec, hit.beatIdx, 'pr-' + ((itemObj && itemObj.id) || hit.sec.id));
  if (!vis) return '';
  var hasThumb = !!vis.svgHtml;
  return '<details class="principle-recall-box"' + (autoOpen ? ' open' : '') + '>' +
    '<summary>📌 이 문제의 핵심 원리·도식 바로 보기 (' + esc(vis.secNum) + ')</summary>' +
    '<div class="principle-recall-body' + (hasThumb ? '' : ' no-thumb') + '">' +
      '<div>' +
        '<div style="font-weight:800;font-size:var(--fs-body);color:var(--ink);line-height:1.58;">' + fmtOne(vis.anchor) + '</div>' +
        (vis.proseSummary ? '<div class="restore-prose-summary">' + fmtOne(vis.proseSummary) + '</div>' : '') +
        (vis.chunks.length ? renderEqChunks(vis.chunks) : '') +
        '<div style="margin-top:6px;"><button type="button" class="pill-btn" onclick="jumpToSectionTheory(\'' + esc(vis.secId) + '\')">📖 ' + esc(vis.secNum) + ' 원리 전체 보기 ↗</button></div>' +
      '</div>' +
      (hasThumb ? '<div class="principle-recall-svg" title="클릭해 도판 크게 보기">' + vis.svgHtml + (vis.focusNote ? '<div class="restore-thumb-cap">' + fmtOne(vis.focusNote) + '</div>' : '') + '</div>' : '') +
    '</div>' +
  '</details>';
}

function renderChapterPagerHtml() {
  var nb = getNeighborChapters();
  var prevCard = nb.prev
    ? '<a class="pager-card" href="' + esc(nb.prev.href) + '">' +
        '<span style="font-size:var(--fs-micro);font-weight:800;color:var(--ink-muted);">◀ 이전 장</span>' +
        '<strong style="font-size:var(--fs-small);">' + esc(nb.prev.title) + '</strong>' +
      '</a>'
    : '';
  var midCard = '';
  if (APP.mode === 'lecture') {
    midCard = '<button type="button" class="pager-card primary-next" onclick="switchModeRestoreTab(\'training\')">' +
      '<span style="font-size:var(--fs-micro);font-weight:800;color:var(--accent);">⚡ 이 장의 문제 훈련으로 이동</span>' +
      '<strong style="font-size:var(--fs-small);">2 ⚡ 문제 훈련에서 손계산·블라인드 데크·종합 평가 풀기</strong>' +
    '</button>';
  } else if (APP.mode === 'training') {
    midCard = '<button type="button" class="pager-card primary-next" onclick="switchModeRestoreTab(\'restore\')">' +
      '<span style="font-size:var(--fs-micro);font-weight:800;color:var(--accent);">⏱ 핵심 복원 시트로 마무리</span>' +
      '<strong style="font-size:var(--fs-small);">3 ⏱ 핵심 복원 노트에서 2분 요약·백지 가리기 점검</strong>' +
    '</button>';
  } else {
    midCard = '<button type="button" class="pager-card" onclick="switchModeRestoreTab(\'lecture\')">' +
      '<span style="font-size:var(--fs-micro);font-weight:800;color:var(--ink-muted);">📖 본문 및 도판 다시 보기</span>' +
      '<strong style="font-size:var(--fs-small);">1 📖 강의·이해 탭으로 돌아가기</strong>' +
    '</button>';
  }
  var nextCard = nb.next
    ? '<a class="pager-card" href="' + esc(nb.next.href) + '">' +
        '<span style="font-size:var(--fs-micro);font-weight:800;color:var(--ink-muted);">다음 장 ▶</span>' +
        '<strong style="font-size:var(--fs-small);">' + esc(nb.next.title) + '</strong>' +
      '</a>'
    : '';
  return '<nav class="chapter-pager" aria-label="장 학습 흐름 이동">' + prevCard + midCard + nextCard + '</nav>';
}

function buildMode1Html(secs, isSeminar, auditAll) {
  var assetMap = getStageAssetMap();
  var formulaIds = new Set(((CH.derivation && CH.derivation.formulas) || []).map(function(f) { return 'formula-' + f.id; }));
  var unbound = renderSectionDerivationsHtml(null);
  var collection = unbound ? '<section class="seminar-sec" id="chapter-formula-collection">' +
      '<h2 class="sec-heading">이 장의 공식 모음</h2>' + unbound + '</section>' : '';
  return secs.map(function(sec) {
    var st = APP.secStage[sec.id] || {};
    var legacySpans = ((sec.legacyAnchors || []).map(function(aid) {
      var domId = aid.indexOf('f-') === 0 ? ('formula-' + aid) : (aid.indexOf('fig-') === 0 ? aid : ('theory-' + aid));
      if (formulaIds.has(domId) || (domId && domId === st.activeAsset)) return '';
      return '<span id="' + esc(domId) + '" class="legacy-anchor"></span>';
    })).join('');
    var beatsHtml = (sec.beats || []).map(function(b, i) { return buildBeatCardHtml(sec, b, i); }).join('');
    var secTrainCta = '<div class="sec-train-cta">' +
      '<button type="button" class="pill-btn" onclick="jumpToSectionTraining(\'' + esc(sec.id) + '\')">⚡ 이 절(' + esc(sec.num) + ') 문제 훈련 바로 풀기 →</button>' +
    '</div>';
    var stageHtml = '';
    if (auditAll) {
      var allIds = getSectionAssetIds(sec, assetMap);
      stageHtml = allIds.length
        ? allIds.map(function(aid) { return '<div style="margin-bottom:10px;">' + renderStageBodyHtml(sec, assetMap[aid], st, '') + '</div>'; }).join('')
        : buildSectionStageInner(sec);
    } else {
      stageHtml = buildSectionStageInner(sec);
    }
    if (isSeminar) {
      return '<section class="seminar-sec" id="theory-' + esc(sec.id) + '">' +
        legacySpans +
        '<div class="sec-header-band">' +
          '<div><span class="sec-num-badge">' + esc(sec.num) + '</span><span class="sec-heading">' + fmtOne(sec.heading) + '</span></div>' +
          renderSecTopicTagHtml(sec) +
        '</div>' +
        beatsHtml +
        renderSectionDerivationsHtml(sec) +
        renderSectionLegacyActivityHtml(sec) +
        renderComparisonMatrixHtml(sec) +
        renderSectionPitfallsHtml(sec) +
        renderWorkedGuideHtml(sec) +
        secTrainCta +
        renderBreakoutBandsHtml(sec) +
      '</section>';
    }
    return '<section class="sec-block" id="theory-' + esc(sec.id) + '">' +
      legacySpans +
      '<div class="sec-header-band">' +
        '<div><span class="sec-num-badge">' + esc(sec.num) + '</span><span class="sec-heading">' + fmtOne(sec.heading) + '</span></div>' +
        renderSecTopicTagHtml(sec) +
      '</div>' +
      '<aside class="sec-stage" id="stage-' + esc(sec.id) + '">' +
        stageHtml +
      '</aside>' +
      '<div class="sec-stream">' +
        beatsHtml +
        renderSectionDerivationsHtml(sec) +
        renderSectionLegacyActivityHtml(sec) +
        renderComparisonMatrixHtml(sec) +
        renderSectionPitfallsHtml(sec) +
        renderWorkedGuideHtml(sec) +
        secTrainCta +
      '</div>' +
      renderBreakoutBandsHtml(sec) +
    '</section>';
  }).join('') + collection;
}

function buildMode2Html(secs, auditAll) {
  var secAliasMap = {};
  secs.forEach(function(s) {
    secAliasMap[s.id] = s.id;
    (s.legacyAnchors || []).forEach(function(a) {
      if (a && String(a).indexOf('sec-') === 0) secAliasMap[a] = s.id;
    });
  });
  var allPractice = (CH && CH.practice) || [];
  var reserveTwinCount = allPractice.filter(function(pr) { return isReserveTwinPractice(pr, allPractice); }).length;
  var pracsBySec = {}, orphanPracs = [];
  allPractice.forEach(function(pr) {
    var sid = secAliasMap[pr.section || ''] || '';
    if (sid) {
      if (!pracsBySec[sid]) pracsBySec[sid] = [];
      pracsBySec[sid].push(pr);
    } else {
      orphanPracs.push(pr);
    }
  });
  var probsBySec = {}, orphanProbs = [];
  ((CH && CH.problems) || []).forEach(function(p) {
    if (!auditAll && !passesRedoFilter('q', p && p.id)) return;
    var sid = secAliasMap[p.section || ''] || '';
    if (sid) {
      if (!probsBySec[sid]) probsBySec[sid] = [];
      probsBySec[sid].push(p);
    } else {
      orphanProbs.push(p);
    }
  });
  var psDataset = buildPresolvedDataset();
  var listMode = auditAll || APP.deckView === 'list';

  var topTrainingStrip = '<div class="training-ctl-strip">' +
    '<div class="training-ctl-group">' +
      '<span class="training-ctl-lbl">회독 범위:</span>' +
      '<button type="button" class="pill-btn' + (APP.passMode === 'core' ? ' active' : '') + '" onclick="setTrainingPassMode(\'core\')">1회독 코어</button>' +
      '<button type="button" class="pill-btn' + (APP.passMode === 'expand' ? ' active' : '') + '" onclick="setTrainingPassMode(\'expand\')">2회독 약점·확장</button>' +
    '</div>' +
    '<div class="training-ctl-group">' +
      '<span class="training-ctl-lbl">빈칸 단계:</span>' +
      '<button type="button" class="pill-btn' + (APP.trainingScaffoldMode !== 'first-learn' ? ' active' : '') + '" onclick="setTrainingScaffoldMode(\'review\')">복습: 전 단계 빈칸</button>' +
      '<button type="button" class="pill-btn' + (APP.trainingScaffoldMode === 'first-learn' ? ' active' : '') + '" onclick="setTrainingScaffoldMode(\'first-learn\')">첫 학습: 앞 단계 가이드</button>' +
    '</div>' +
    '<div class="training-ctl-group">' +
      '<span class="training-ctl-lbl">약점 필터:</span>' +
      '<button type="button" class="pill-btn' + (APP.redoFilter === 'all' ? ' active' : '') + '" onclick="setTrainingFilter(\'all\')">전체</button>' +
      '<button type="button" class="pill-btn' + (APP.redoFilter === 'weak' ? ' active' : '') + '" onclick="setTrainingFilter(\'weak\')">🔺+❌ 약점만</button>' +
      '<button type="button" class="pill-btn' + (APP.redoFilter === 'x' ? ' active' : '') + '" onclick="setTrainingFilter(\'x\')">❌ 오답만</button>' +
    '</div>' +
    '<div class="training-ctl-group">' +
      '<span class="training-ctl-lbl">기풀이·종합 풀:</span>' +
      '<button type="button" class="pill-btn' + (APP.deckView === 'deck' ? ' active' : '') + '" onclick="setTrainingDeckView(\'deck\')">🎯 1문제 집중 데크</button>' +
      '<button type="button" class="pill-btn' + (APP.deckView === 'list' ? ' active' : '') + '" onclick="setTrainingDeckView(\'list\')">📋 전체 목록 펼치기</button>' +
    '</div>' +
    (reserveTwinCount > 0
      ? '<div class="training-ctl-group">' +
          '<button type="button" class="pill-btn' + (APP.showReserveTwins ? ' active' : '') + '" onclick="toggleReserveTwins()">🔁 2회독 변형 문항 포함 (' + reserveTwinCount + ')</button>' +
        '</div>'
      : '') +
  '</div>';

  var secTrainHtml = secs.map(function(sec, secIdx) {
    var wes = getSectionWorkedExamples(sec);
    var secPracs = orderVisiblePracticesWithTwins(pracsBySec[sec.id] || [], allPractice, auditAll);
    var secAllProbs = probsBySec[sec.id] || [];
    var secProbs = listMode ? secAllProbs : [];
    var secSolCnt = (psDataset.bySec[sec.id] || []).length;
    var hasAny = (sec.warmups && sec.warmups.length) || (sec.comprehensionChecks && sec.comprehensionChecks.length) || sec.firstMove || wes.length || secPracs.length || secAllProbs.length || secSolCnt;
    if (!hasAny) return '';
    var nextSec = secs[secIdx + 1] || null;
    var secProbCta = (!listMode && secAllProbs.length > 0)
      ? '<button type="button" class="pill-btn pill-btn--accent" onclick="jumpToSectionProblems(\'' + esc(sec.id) + '\')">🎯 이 절 실전 문제 풀기 (' + secAllProbs.length + '문항) →</button>'
      : '';
    var trainSecFooterCta = '<div class="sec-train-cta">' +
      secProbCta +
      (nextSec
        ? '<button type="button" class="pill-btn' + (secProbCta ? '' : ' pill-btn--accent') + '" onclick="jumpToSectionTheory(\'' + esc(nextSec.id) + '\')">📖 ' + esc(nextSec.num) + ' 강의·이해로 가기 →</button>' +
          '<button type="button" class="pill-btn" onclick="jumpToSectionTheory(\'' + esc(sec.id) + '\')">↩ ' + esc(sec.num) + ' 강의 다시 보기</button>'
        : '<button type="button" class="pill-btn' + (secProbCta ? '' : ' pill-btn--accent') + '" onclick="jumpToChapterDiagnosticDeck()">🎯 이 장 블라인드 종합 진단 데크 풀기 ↓</button>' +
          '<button type="button" class="pill-btn" onclick="jumpToSectionTheory(\'' + esc(sec.id) + '\')">↩ ' + esc(sec.num) + ' 강의 다시 보기</button>') +
    '</div>';
    return '<div class="train-sec-block" id="trainsec-' + esc(sec.id) + '" style="display:flex;flex-direction:column;gap:14px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;border-bottom:2px solid var(--line);padding-bottom:6px;">' +
        '<h2 style="font-size:var(--fs-head);font-weight:800;margin:0;">' + esc(sec.num) + ' — ' + fmtOne(sec.heading) + '</h2>' +
      '</div>' +
      renderSectionWarmupsHtml(sec, auditAll) +
      renderFirstMoveHtml(sec) +
      wes.map(function(we) {
        if (auditAll && APP.workedBlanks[we.id]) APP.workedBlanks[we.id].peekMode = true;
        return renderWorkedExampleHtml(we);
      }).join('') +
      secPracs.map(function(pr) { return renderPracticeCardHtml(pr, auditAll); }).join('') +
      secProbs.map(function(p) { return renderProblemCardHtml(p, auditAll); }).join('') +
      (!auditAll && listMode ? renderSectionPresolvedJumpHtml(sec, secSolCnt) : '') +
      trainSecFooterCta +
    '</div>';
  }).join('');

  var visibleOrphanPracs = orderVisiblePracticesWithTwins(orphanPracs, allPractice, auditAll);
  var orphanHtml = '';
  if (visibleOrphanPracs.length || (listMode && orphanProbs.length)) {
    orphanHtml = '<div class="train-sec-block" style="display:flex;flex-direction:column;gap:14px;">' +
      '<h2 style="font-size:var(--fs-head);font-weight:800;border-bottom:2px solid var(--line);padding-bottom:6px;">단원 통합 응용 및 심화 문제</h2>' +
      visibleOrphanPracs.map(function(pr) { return renderPracticeCardHtml(pr, auditAll); }).join('') +
      (listMode ? orphanProbs.map(function(p) { return renderProblemCardHtml(p, auditAll); }).join('') : '') +
    '</div>';
  }

  var poolHtml = '';
  if (auditAll) {
    var allPsHtml = psDataset.all.length
      ? '<section class="worked-card presolved-workbench" id="presolvedWorkbench" data-presolved-total="' + psDataset.all.length + '">' +
          '<h2 style="font-size:var(--fs-head);font-weight:800;margin-bottom:10px;">전수 검수 기풀이 전체 (' + psDataset.all.length + '문항)</h2>' +
          '<div style="display:flex;flex-direction:column;gap:10px;">' +
            psDataset.enriched.map(function(e) { return renderPresolvedCardItemHtml(e, true); }).join('') +
          '</div></section>'
      : '';
    poolHtml = allPsHtml;
  } else {
    poolHtml = (APP.deckView === 'deck')
      ? renderBlindFocusDeckHtml(psDataset)
      : renderPresolvedWorkbenchHtml(psDataset);
  }

  var examHtml = (CH && (CH.examMode || Array.isArray(CH.examSets))) ? renderExamModeHtml(auditAll) : '';
  return topTrainingStrip + examHtml + secTrainHtml + orphanHtml + poolHtml + renderTextbookProblemsHtml(auditAll) + renderAssessmentsHtml(auditAll);
}

function v26MaskCueFormulaSpoilerSvg(svgStr) {
  if (!svgStr) return '';
  // In Mode 3 cue mode, hide explicit equation answers inside SVG diagrams until the learner peeks the beat
  return String(svgStr).replace(/<text([^>]*)>([\s\S]*?)<\/text>/gi, function(full, attrs, inner) {
    var plain = inner.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (!plain || plain.length < 5) return full;
    // Allow simple coordinate/boundary/angle markers like "x = 0", "t = 0", "T = 300 K", "θ = 45°", "n = 1"
    if (/^[A-Za-zα-ωΑ-Ω₀-₉\s]{1,4}\s*=\s*[+−\-]?\d+(?:\.\d+)?\s*(?:°|K|°C|m|mm|s|Hz|Pa|kPa|MPa|N|V|A|Ω|%)?$/.test(plain)) {
      return full;
    }
    var hasEq = /[=≈∝]/.test(plain);
    var hasFormulaOp = /[+\-−×÷\/\^√∫∑∂∇]|(?:sin|cos|tan|ln|log|exp)\b|[α-ωΑ-ΩστυεηλμρΩΔΣ]/.test(plain);
    if (!hasEq || !hasFormulaOp) return full;
    if (/\bclass=["']([^"']*)["']/i.test(attrs)) {
      return '<text' + attrs.replace(/\bclass=["']([^"']*)["']/i, 'class="$1 cue-formula-spoiler"') + '>' + inner + '</text>';
    }
    return '<text class="cue-formula-spoiler"' + attrs + '>' + inner + '</text>';
  });
}

function v26SvgFormulaRatio(svgStr) {
  var re = /<text[^>]*>([\s\S]*?)<\/text>/gi, m, total = 0, eqs = 0;
  while ((m = re.exec(svgStr || '')) !== null) {
    var t = m[1].replace(/<[^>]+>/g, '').trim();
    if (!t) continue;
    total++;
    if (/[=≈∝]/.test(t) && t.length >= 6) eqs++;
  }
  return total ? (eqs / total) : 0;
}

var MODE3_GEOM_RE = /곡선|선도|도식|오프셋|네킹|면적|격자|슬립|단위정|방향|벡터|좌표|각도|단면|굽힘|전단|모어|상태도|경계층|등고선|위상|극점|주파수|파형|사이클|엔트로피|탄력|인성|전위|결정|좌굴|처짐|모멘트|응력|변형률|유선|마하|포물면|사면체|구조/;

function selectMode3ThumbKeys(secs) {
  var assetMap = getStageAssetMap();
  var maxThumbs = 5;
  var byAsset = {};
  var assetOrder = [];
  secs.forEach(function(sec, secIdx) {
    (sec.beats || []).forEach(function(b, bi) {
      var st = (b && b.stageState) || {};
      var rawSvg = (b && b.miniSvg) || '';
      var assetKey = '';
      var title = '';
      if (rawSvg) {
        assetKey = 'mini-' + sec.id + '-' + bi;
      } else {
        var candId = st.assetId || st.activeAsset || (bi === 0 ? (sec.defaultAsset || (sec.assets && sec.assets[0]) || '') : '');
        var aObj = candId ? assetMap[candId] : null;
        if (aObj && aObj.driver !== 'causal-board' && aObj.driver !== 'eq-stepper' && aObj.driver !== 'widget') {
          rawSvg = aObj.svg || (aObj.diagram && aObj.diagram.svg) || '';
          title = aObj.title || (aObj.diagram && aObj.diagram.title) || '';
          assetKey = aObj.id || candId;
        }
        if (!rawSvg && bi === 0 && Array.isArray(sec.diagrams)) {
          for (var di = 0; di < sec.diagrams.length; di++) {
            var dg = sec.diagrams[di];
            if (dg && dg.svg && !dg.widget) {
              rawSvg = dg.svg;
              title = dg.title || '';
              assetKey = dg.id || ('diag-' + sec.id + '-' + di);
              break;
            }
          }
        }
      }
      if (!rawSvg || !assetKey) return;
      // Skip text-only cards without real geometric primitives
      if (!/<(?:path|circle|ellipse|polygon|polyline|line)\b/i.test(rawSvg)) return;
      var hay = String((b && b.anchor) || '') + ' ' + String(title || '') + ' ' + String(st.focusNote || '');
      var score = 1;
      if (b && b.miniSvg) score += 4;
      if (st.assetId || st.activeAsset) score += 2;
      if (MODE3_GEOM_RE.test(hay)) score += 3;
      if (/<(?:path|circle|ellipse|polygon|polyline)\b/i.test(rawSvg)) score += 2;
      if (v26SvgFormulaRatio(rawSvg) > 0.45) score -= 3;
      var cand = {
        key: sec.id + '-' + bi,
        secId: sec.id,
        secIdx: secIdx,
        bi: bi,
        assetKey: assetKey,
        score: score
      };
      if (!byAsset[assetKey]) {
        byAsset[assetKey] = cand;
        assetOrder.push(assetKey);
      } else if (cand.score > byAsset[assetKey].score) {
        byAsset[assetKey] = cand;
      }
    });
  });

  var picked = {};
  var pickedCount = 0;
  var pickedSec = {};
  // Pass 1: pick the strongest geometric defining beat per distinct section (up to maxThumbs)
  var sortedAll = assetOrder.map(function(k) { return byAsset[k]; }).sort(function(a, b) {
    return (b.score - a.score) || (a.secIdx - b.secIdx) || (a.bi - b.bi);
  });
  secs.forEach(function(sec) {
    if (pickedCount >= maxThumbs) return;
    var bestInSec = sortedAll.filter(function(c) { return c.secId === sec.id && !picked[c.key]; })[0];
    if (bestInSec) {
      picked[bestInSec.key] = true;
      pickedSec[sec.id] = true;
      pickedCount++;
    }
  });
  // Pass 2: fill remaining slots (up to maxThumbs) by highest geometric score without repeating assets
  for (var i = 0; i < sortedAll.length && pickedCount < maxThumbs; i++) {
    var c = sortedAll[i];
    if (picked[c.key]) continue;
    if (c.score < 5 && pickedCount >= 3) continue;
    picked[c.key] = true;
    pickedCount++;
  }
  return picked;
}

function buildMode3Html(secs, auditAll) {
  var rMode = auditAll ? 'all' : (APP.restoreMaskMode || 'cue');
  var sheetCls = 'restore-sheet' + (rMode === 'cue' ? ' restore-masked restore-mode-cue' : (rMode === 'blank' ? ' restore-masked restore-mode-blank' : ''));
  var selectedThumbKeys = selectMode3ThumbKeys(secs);
  var secSheetsHtml = secs.map(function(sec) {
    var rowsHtml = (sec.beats || []).map(function(b, bi) {
      var rk = sec.id + '-' + bi;
      var rkThumb = rk + '-thumb';
      var peekCls = (auditAll || APP.restorePeeked[rk]) ? ' peeked' : '';
      var thumbPeekCls = (auditAll || APP.restorePeeked[rkThumb]) ? ' peeked' : '';
      var vis = v26ResolveBeatVisual(sec, bi, 'm3-' + sec.id + '-' + bi);
      var hasThumb = !!(selectedThumbKeys[rk] && vis && vis.svgHtml);
      var capTxt = vis && (vis.focusNote || (vis.title && !v26TextsOverlap(vis.title, b.anchor || '') ? vis.title : ''));
      var thumbSvgHtml = hasThumb ? (rMode === 'cue' ? v26MaskCueFormulaSpoilerSvg(vis.svgHtml) : vis.svgHtml) : '';
      var thumbHtml = hasThumb
        ? '<div class="restore-thumb-col' + thumbPeekCls + '"' + (rMode === 'blank' ? ' data-peek-key="' + esc(rkThumb) + '"' : '') + '>' +
            '<div class="restore-thumb-svg" title="클릭해 도판 크게 보기">' + thumbSvgHtml + '</div>' +
            (capTxt ? '<div class="restore-thumb-cap">' + fmtOne(capTxt) + '</div>' : '') +
          '</div>'
        : '';
      return '<div class="restore-beat-row' + (peekCls ? ' row-peeked' : '') + '" id="rbeat-' + esc(rk) + '">' +
        '<div style="font-size:var(--fs-micro);font-weight:800;color:var(--accent);">핵심 ' + (bi + 1) + '</div>' +
        '<div class="restore-visual-grid' + (hasThumb ? '' : ' no-thumb') + '">' +
          '<div class="restore-secret' + peekCls + '" data-peek-key="' + esc(rk) + '">' +
            '<div style="font-size:var(--fs-body);font-weight:800;color:var(--ink);line-height:1.58;">' + fmtOne(b.anchor || '') + '</div>' +
            ((vis && vis.proseSummary) ? '<div class="restore-prose-summary">' + fmtOne(vis.proseSummary) + '</div>' : '') +
            ((vis && vis.chunks.length) ? renderEqChunks(vis.chunks) : '') +
            ((vis && vis.rigorItems.length) ? '<ul style="margin:4px 0 0 18px;font-size:var(--fs-body);color:var(--ink);">' + vis.rigorItems.map(function(it) { return '<li>' + fmtOne(it) + '</li>'; }).join('') + '</ul>' : '') +
          '</div>' +
          thumbHtml +
        '</div>' +
      '</div>';
    }).join('');
    return '<section class="restore-sec-card" data-section-num="' + esc(String(sec.num || sec.id)) + '" id="restore-' + esc(sec.id) + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;border-bottom:1.5px solid var(--line);padding-bottom:6px;">' +
        '<h3 style="font-size:var(--fs-head);font-weight:800;">' + esc(sec.num) + ' — ' + fmtOne(sec.heading) + '</h3>' +
        '<button type="button" class="pill-btn" onclick="jumpToSectionTheory(\'' + esc(sec.id) + '\')">📖 본문 보기</button>' +
      '</div>' +
      rowsHtml +
    '</section>';
  }).join('');

  return '<div class="' + sheetCls + '">' +
    '<div class="restore-top-bar">' +
      '<div>' +
        '<h2 style="font-size:var(--fs-head);font-weight:800;">핵심 도식·공식 백지 인출</h2>' +
        (rMode === 'all' ? '' : '<div style="font-size:var(--fs-small);color:var(--ink-muted);">' +
          (rMode === 'cue' ? '그림이나 절 제목을 단서로 식과 설명을 떠올린 뒤 내용을 확인하세요.' :
            '먼저 떠올린 뒤 그림과 내용을 따로 확인하세요.') + '</div>') +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">' +
        '<button type="button" class="pill-btn' + (rMode === 'cue' ? ' active' : '') + '" onclick="setRestoreMaskMode(\'cue\')">🖼 그림만 보고 식·산문 떠올리기</button>' +
        '<button type="button" class="pill-btn' + (rMode === 'blank' ? ' active' : '') + '" onclick="setRestoreMaskMode(\'blank\')">🧠 그림·식 모두 가리기</button>' +
        '<button type="button" class="pill-btn' + (rMode === 'all' ? ' active' : '') + '" onclick="setRestoreMaskMode(\'all\')">👁 전체 펼치기</button>' +
        '<button type="button" class="pill-btn" onclick="startBlindDiagnosticFromRestore()">🎯 블라인드 진단 풀기 →</button>' +
      '</div>' +
    '</div>' +
    secSheetsHtml +
  '</div>';
}

function renderMain() {
  initSectionStates();
  populateCourseTreeDom();
  renderTopControls();
  renderHeroSection();
  renderSectionNavStrip();

  var main = document.getElementById('chapterMain');
  if (!main) return;
  var secs = getSections();
  var isSeminar = (CH && CH.stageLayout === 'seminar-essay');
  main.classList.toggle('seminar-layout', !!isSeminar && APP.mode === 'lecture' && !APP.auditExpandAll);

  // Built-in Full-Expansion Audit Mode (?__audit=1 / window.__v26AuditExpandAll() / Ctrl+Shift+A)
  if (APP.auditExpandAll) {
    hydrateAllDrawers();
    var vaultBody = (document.getElementById('drawer-vault') || {}).innerHTML || '';
    main.setAttribute('data-audit-expanded', '1');
    main.innerHTML =
      '<div class="audit-expand-banner">' +
        '<span>🔎 전수 펼침 검수 모드 활성 — 1/2/3모드 전 절·전 문항·전 해설·빈칸·루브릭·참조표를 생략 없이 100% 동시 마운트했습니다.</span>' +
        '<button type="button" class="pill-btn" onclick="window.__v26AuditRestore()">일반 학습 모드로 돌아가기</button>' +
      '</div>' +
      '<div class="audit-section-divider">1 📖 강의·이해 (전 절 + 복수 도판 동시 전개)</div>' +
      buildMode1Html(secs, isSeminar, true) +
      '<div class="audit-section-divider">2 ⚡ 문제 훈련 (전 문항 · 전 기풀이 · 전 해설 · 전 평가 동시 전개)</div>' +
      buildMode2Html(secs, true) +
      '<div class="audit-section-divider">3 ⏱ 핵심 복원 &amp; 참조표</div>' +
      buildMode3Html(secs, true) +
      (vaultBody ? '<section class="worked-card" id="auditVaultMirror">' + vaultBody + '</section>' : '');
    renderMath(main);
    if (typeof bindTrainingStepSync === 'function') bindTrainingStepSync(main);
    if (typeof initWidgetPlay === 'function') initWidgetPlay(main);
    if (typeof initMotionBoxes === 'function') initMotionBoxes(main);
    if (typeof paintGivenChips === 'function') paintGivenChips(main);
    if (typeof paintTextBacks === 'function') paintTextBacks(main);
    if (typeof applyAdaptiveSvgSizing === 'function') applyAdaptiveSvgSizing(main);
    return;
  }

  main.removeAttribute('data-audit-expanded');

  if (APP.mode === 'restore') {
    main.innerHTML = buildMode3Html(secs, false) + renderChapterPagerHtml();
    renderMath(main);
    pairedChoices(main);
    v26EnhanceSvgA11y(main);
    setupLayoutResizeObserver();
    return;
  }

  if (APP.mode === 'training') {
    main.innerHTML = buildMode2Html(secs, false) + renderChapterPagerHtml();
    renderMath(main);
    pairedChoices(main);
    if (typeof bindTrainingStepSync === 'function') bindTrainingStepSync(main);
    if (typeof initWidgetPlay === 'function') initWidgetPlay(main);
    if (typeof initMotionBoxes === 'function') initMotionBoxes(main);
    if (typeof paintGivenChips === 'function') paintGivenChips(main);
    if (typeof paintTextBacks === 'function') paintTextBacks(main);
    if (typeof applyAdaptiveSvgSizing === 'function') applyAdaptiveSvgSizing(main);
    v26EnhanceSvgA11y(main);
    setupLayoutResizeObserver();
    return;
  }

  main.innerHTML = buildMode1Html(secs, isSeminar, false) + renderChapterPagerHtml();
  renderMath(main);
  if (typeof initWidgetPlay === 'function') initWidgetPlay(main);
  if (typeof initMotionBoxes === 'function') initMotionBoxes(main);
  if (typeof paintGivenChips === 'function') paintGivenChips(main);
  if (typeof paintTextBacks === 'function') paintTextBacks(main);
  if (typeof applyAdaptiveSvgSizing === 'function') applyAdaptiveSvgSizing(main);
  v26EnhanceSvgA11y(main);
  secs.forEach(function(sec) {
    var stageEl = document.getElementById('stage-' + sec.id);
    if (stageEl) applyStageLayerFocus(stageEl, sec.id);
  });
  setupLayoutResizeObserver();
  syncActiveBeatOnScroll();
}

// 일부 정적 SVG는 원점이 이동한 viewBox에 종이를 직접 그렸다.
// 같은 색의 부분 채움·범례·변환된 도형은 덮어쓰지 않는다.
function v26MarkCanvasPaper(svg) {
  var paper = svg.firstElementChild;
  if (!paper || !paper.matches('rect[rx][width][height]:not([stroke]):not([transform]):not([style])')) return;
  if (!/^(#f2f5ee|#faf8f3|#f8f6f0)$/i.test(paper.getAttribute('fill'))) return;
  var vb = svg.viewBox.baseVal;
  var x = paper.x.baseVal.value, y = paper.y.baseVal.value;
  if (vb.width > 0 && vb.height > 0 && x <= vb.x && y <= vb.y &&
      x + paper.width.baseVal.value >= vb.x + vb.width &&
      y + paper.height.baseVal.value >= vb.y + vb.height) {
    paper.classList.add('v26-canvas-paper');
  }
}

function v26EnhanceSvgA11y(root) {
  if (!root || !root.querySelectorAll) return;
  Array.prototype.forEach.call(
    root.querySelectorAll('.diagram-box:not(.wg) svg:not(.katex *), .restore-thumb-svg svg:not(.katex *), .principle-recall-svg svg:not(.katex *), .sr-visual-svg svg:not(.katex *)'),
    function(svg) {
      if (svg.closest('#lecfigZoom')) return;
      if (!svg.matches('.stage-svg, .wg *, svg svg')) v26MarkCanvasPaper(svg);
      svg.setAttribute('tabindex', '0');
      svg.setAttribute('role', 'button');
      var curLabel = (svg.getAttribute('aria-label') || '').trim();
      if (!curLabel) {
        var meta = v26LookupFigureZoomMeta(svg);
        curLabel = (meta && meta.title) || '도판';
      }
      if (curLabel.indexOf('확대') < 0) {
        svg.setAttribute('aria-label', curLabel + ' (Enter 또는 Space로 확대)');
      }
    }
  );
}

window.__v26AuditExpandAll = function() {
  if (!APP.auditExpandAll) APP.auditPrevMode = APP.mode;
  APP.auditExpandAll = true;
  renderMain();
  return {
    expanded: true,
    sections: getSections().length,
    problems: ((CH && CH.problems) || []).length,
    presolved: ((CH && CH.presolvedTextbook && CH.presolvedTextbook.items) || []).length
  };
};

window.__v26AuditRestore = function() {
  APP.auditExpandAll = false;
  if (APP.auditPrevMode) APP.mode = APP.auditPrevMode;
  renderMain();
  return { expanded: false, mode: APP.mode };
};

function applyAdaptiveSvgSizing(root) {
  if (!root || !root.querySelectorAll) return;
  Array.prototype.forEach.call(root.querySelectorAll('.diagram-box:not(.wg)'), function(box) {
    var svg = box.querySelector('svg:not(.katex *)');
    if (!svg) return;
    var vb = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/);
    if (vb.length < 4) return;
    var vw = parseFloat(vb[2]);
    var vh = parseFloat(vb[3]);
    if (!isFinite(vw) || !isFinite(vh) || vw <= 40 || vh <= 20) return;
    var ratio = vh / vw;
    if (vw > 480 && ratio < 0.68) {
      box.style.maxWidth = '';
      return;
    }
    var minFs = Infinity;
    Array.prototype.forEach.call(svg.querySelectorAll('text'), function(tx) {
      var txt = (tx.textContent || '').trim();
      if (!txt) return;
      var fs = parseFloat(tx.getAttribute('font-size') || '');
      if (!isFinite(fs) || fs <= 0) {
        try { fs = parseFloat(window.getComputedStyle(tx).fontSize || ''); } catch (e) {}
      }
      if (isFinite(fs) && fs >= 8 && fs < minFs) minFs = fs;
    });
    var wFromH = Math.round(365 * (vw / vh));
    var wFromFs = (isFinite(minFs) && minFs > 0 && minFs < 48) ? Math.ceil(13.2 * vw / minFs) : 0;
    var optW = Math.min(620, Math.max(380, wFromFs, Math.min(500, wFromH)));
    if (vw > 480 && optW >= 580) {
      box.style.maxWidth = '';
      return;
    }
    box.style.maxWidth = 'min(100%, ' + optW + 'px)';
    box.style.marginInline = 'auto';
  });
}

function renderSecTopicTagHtml(sec) {
  var tag = String((sec && sec.topicTag) || '').trim();
  if (!tag) return '';
  if (v26TextsOverlap(tag, (sec && sec.heading) || '')) return '';
  return '<span class="sec-topic-tag">' + esc(tag) + '</span>';
}

function switchProbFigTab(btn) {
  if (!btn) return;
  var split = btn.closest ? btn.closest('.prob-split-layout') : null;
  if (!split) return;
  var idx = btn.getAttribute('data-fig-idx');
  if (btn.hasAttribute('hidden')) return;
  if (!btn.hasAttribute('data-spoiler')) split.dataset.lastProblemFig = idx;
  Array.prototype.forEach.call(split.querySelectorAll('.prob-fig-tab'), function(t) {
    t.classList.toggle('active', t.getAttribute('data-fig-idx') === idx);
  });
  Array.prototype.forEach.call(split.querySelectorAll('.prob-fig-pane'), function(p) {
    p.classList.toggle('active', p.getAttribute('data-fig-idx') === idx);
  });
  markSvgMath(split);
}

function syncProbSpoilerFig(split) {
  var only = split.dataset.spoilerOnly === '1';
  var details = split.querySelector('details.prob-sol-details');
  var open = !!(details && details.open);
  var manual = split.dataset.hintOpen === '1';
  var show = open || manual;
  var spTabs = split.querySelectorAll('.prob-fig-tab[data-spoiler="1"]');
  if (!only && !spTabs.length) return;
  // A single solution diagram has no tab. Its column still follows the solution.
  if (only) split.classList.toggle('prob-split-collapsed', !show);
  Array.prototype.forEach.call(spTabs, function(t) { t.hidden = !show; });
  if (open && !only && spTabs.length) {
    // Auto-switch to solved schematic overlay when user opens the solution details
    var solvedTab = Array.prototype.find.call(spTabs, function(t) {
      return (t.textContent || '').indexOf('풀이 수치 개략도') >= 0;
    });
    if (solvedTab) switchProbFigTab(solvedTab);
  } else if (!show && !only && split.querySelector('.prob-fig-tab.active[data-spoiler="1"]')) {
    var regular = split.querySelectorAll('.prob-fig-tab:not([data-spoiler])');
    switchProbFigTab(Array.prototype.find.call(regular, function(t) {
      return t.dataset.figIdx === split.dataset.lastProblemFig;
    }) || regular[0]);
  }
  var hintBtn = split.querySelector('.prob-hint-open-btn');
  if (hintBtn) {
    hintBtn.parentElement.style.display = open ? 'none' : '';
    hintBtn.setAttribute('aria-expanded', String(manual));
    hintBtn.textContent = manual ? '도면 다시 가리기' : '📐 도면 힌트 보기';
  }
  if (show) markSvgMath(split);
}

function revealProbSpoilerFig(cardDomId) {
  var split = document.querySelector('.prob-split-layout[data-split-card="' + cardDomId + '"]');
  if (!split) return;
  split.dataset.hintOpen = split.dataset.hintOpen === '1' ? '0' : '1';
  syncProbSpoilerFig(split);
}

var _PROB_STOP_KO = {
  '단계':1,'풀이':1,'정답':1,'대입':1,'계산':1,'정리':1,'따라서':1,'이므로':1,'하면':1,'구하면':1,
  '확인':1,'적용':1,'이용':1,'조건':1,'결과':1,'공식':1,'에서':1,'으로':1,'이다':1,'한다':1
};
var _TEX_GREEK_MAP = {
  'alpha':'α','beta':'β','gamma':'γ','delta':'δ','Delta':'Δ','epsilon':'ε','varepsilon':'ε',
  'theta':'θ','lambda':'λ','mu':'μ','nu':'ν','pi':'π','rho':'ρ','sigma':'σ','Sigma':'Σ',
  'tau':'τ','phi':'φ','varphi':'φ','omega':'ω','Omega':'Ω','eta':'η','zeta':'ζ','xi':'ξ'
};

function normSvgTokText(s) {
  return String(s || '')
    .replace(/[₀₁₂₃₄₅₆₇₈₉]/g, function(ch) { return String('₀₁₂₃₄₅₆₇₈₉'.indexOf(ch)); })
    .replace(/[−–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractStepTokens(stepEl) {
  var tokens = [];
  var seen = {};
  function addTok(t, exact) {
    var k = normSvgTokText(t);
    if (!k || seen[k]) return;
    seen[k] = true;
    tokens.push({ val: k, low: k.toLowerCase(), exact: !!exact });
  }
  var rawTxt = (stepEl && stepEl.textContent) || '';
  var texParts = [];
  if (stepEl && stepEl.querySelectorAll) {
    Array.prototype.forEach.call(stepEl.querySelectorAll('annotation[encoding="application/x-tex"]'), function(a) {
      texParts.push(a.textContent || '');
    });
  }
  var texAll = texParts.join(' ');
  var m;
  var reTexGr = /\\(alpha|beta|gamma|delta|Delta|epsilon|varepsilon|theta|lambda|mu|nu|pi|rho|sigma|Sigma|tau|phi|varphi|omega|Omega|eta|zeta|xi)\b/g;
  while ((m = reTexGr.exec(texAll))) {
    if (_TEX_GREEK_MAP[m[1]]) addTok(_TEX_GREEK_MAP[m[1]], true);
  }
  var reRawGr = /[α-ωΑ-ΩΔΣΩ]/g;
  while ((m = reRawGr.exec(rawTxt))) addTok(m[0], true);
  var reCoord = /\(\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\)/g;
  while ((m = reCoord.exec(rawTxt))) addTok(m[0], false);
  var reSub = /([A-Za-zα-ωΑ-Ω])_\{?([A-Za-z0-9]+)\}?/g;
  while ((m = reSub.exec(texAll))) {
    addTok(m[1] + m[2], false);
    addTok(m[1] + '_' + m[2], false);
  }
  var reVar = /\b([A-Za-z])\b/g;
  while ((m = reVar.exec(texAll.replace(/\\[A-Za-z]+/g, ' ')))) {
    addTok(m[1], true);
  }
  var reNum = /\b\d+(?:\.\d+)?\b/g;
  while ((m = reNum.exec(rawTxt))) {
    if (m[0].length >= 2 || m[0].indexOf('.') >= 0) addTok(m[0], true);
  }
  var reKo = /[가-힣]{2,}/g;
  while ((m = reKo.exec(rawTxt))) {
    var w = m[0];
    if (w.length >= 2 && !_PROB_STOP_KO[w]) addTok(w, false);
  }
  return tokens;
}

function matchSvgLabelToken(labelNorm, tok) {
  if (!labelNorm) return false;
  var lLow = labelNorm.toLowerCase();
  if (!tok.exact) return lLow.indexOf(tok.low) >= 0;
  var escRe = tok.low.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&');
  return new RegExp('(?:^|[^a-z0-9])' + escRe + '(?:$|[^a-z0-9])').test(lLow);
}

// 정답 표시는 다른 판본·다른 카드에 같은 id가 있어도 현재 그림 안에서만 갱신한다.
// SVG text에는 HTML을 넣지 않고 짧은 수식만 글자로 바꾼다. 장문 수식은 figureAnswer로 저작한다.
function diagramAnswerText(value) {
  return String(value == null ? '' : value)
    .replace(/\\[()]/g, '').replace(/\\[,; ]/g, ' ')
    .replace(/\\mathrm\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, '$1')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√$1')
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2')
    .replace(/\\pi\b/g, 'π').replace(/\\cdot(?![A-Za-z])\s*/g, '·').replace(/\\times(?![A-Za-z])/g, '×')
    .replace(/\^\{?(-?\d+)\}?/g, function(_, digits) {
      return Array.from(digits, function(c) { return c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]; }).join('');
    }).replace(/\s+/g, ' ').trim();
}
function syncTrainingFigureAnswers(split, open) {
  var key = split.getAttribute('data-split-card') || '';
  var kind = key.split('-')[0], id = key.slice(kind.length + 1);
  if (kind !== 'prob' && kind !== 'deck' && kind !== 'prac') return;
  var prac = kind === 'prac';
  var item = ((prac ? CH.practice : CH.problems) || []).find(function(p) { return p.id === id; });
  if (!item) return;
  var links = prac ? item.blanks : item.figureSlots;
  if (!links || !links.length) return;
  var state = prac && APP.pracBlanks[id];
  var picks = APP.figSlotPick[id] || {};
  var values = new Map();
  links.forEach(function(b) {
    var slot = prac ? b.figureSlot : (b.slot || b.id);
    if (!slot) return;
    var shown = open || (prac ? state && state.openMap && state.openMap[b.id] : picks[slot]);
    var answer = prac ? b.figureAnswer || b.answer : b.value;
    values.set(slot, shown ? diagramAnswerText(answer) : '');
  });
  if (!values.size) return;
  split.querySelectorAll('.prob-split-fig svg tspan[id]').forEach(function(t) {
    if (!values.has(t.id)) return;
    if (t.dataset.blankText === undefined) t.dataset.blankText = t.textContent;
    var value = values.get(t.id);
    t.textContent = value || t.dataset.blankText;
    t.classList.toggle('filled-answer-slot', !!value);
  });
}


function bindTrainingStepSync(root) {
  if (!root || !root.querySelectorAll) return;
  Array.prototype.forEach.call(root.querySelectorAll('.prob-split-layout'), function(split) {
    if (split.dataset.syncBound === '1') return;
    split.dataset.syncBound = '1';
    var figCol = split.querySelector('.prob-split-fig');
    var stepsCol = split.querySelector('.prob-split-steps');
    if (!figCol || !stepsCol) return;

    var statusEl = figCol.querySelector('.prob-fig-status');
    var pinnedIdx = 0;

    var solDet = stepsCol.querySelector('details.prob-sol-details');
    syncTrainingFigureAnswers(split, solDet ? solDet.open : split.dataset.allShown === '1');
    if (solDet) {
      solDet.addEventListener('toggle', function() {
        syncTrainingFigureAnswers(split, solDet.open);
        if (!solDet.open) {
          pinnedIdx = 0;
          Array.prototype.forEach.call(stepsCol.querySelectorAll('.step-active'), function(el) {
            el.classList.remove('step-active');
          });
          clearVisualSync();
        }
        syncProbSpoilerFig(split);
      });
    }

    function clearVisualSync() {
      Array.prototype.forEach.call(figCol.querySelectorAll('.svg-tok-hi'), function(el) {
        el.classList.remove('svg-tok-hi');
      });
      Array.prototype.forEach.call(figCol.querySelectorAll('.step-dim, .step-now, .prob-spot-dim, .prob-spot-now'), function(el) {
        el.classList.remove('step-dim', 'step-now', 'prob-spot-dim', 'prob-spot-now');
      });
      figCol.classList.remove('step-synced');
      if (statusEl) statusEl.textContent = '단계 호버·클릭 시 라벨 강조';
    }

    function applyStepSync(stepEl, idx, totalSteps) {
      clearVisualSync();
      var activePane = figCol.querySelector('.prob-fig-pane.active');
      var activeSvg = activePane && activePane.querySelector('svg:not(.katex *)');
      if (!activeSvg) return;

      var toks = extractStepTokens(stepEl);
      var hitCount = 0;
      if (toks.length) {
        Array.prototype.forEach.call(activeSvg.querySelectorAll('text'), function(tx) {
          var lNorm = normSvgTokText(tx.textContent);
          if (!lNorm) return;
          for (var ti = 0; ti < toks.length; ti++) {
            if (matchSvgLabelToken(lNorm, toks[ti])) {
              tx.classList.add('svg-tok-hi');
              hitCount++;
              break;
            }
          }
        });
      }

      var svgSteps = activeSvg.querySelectorAll('[data-step], [data-reveal]');
      if (svgSteps.length) {
        Array.prototype.forEach.call(svgSteps, function(g) {
          var rawS = g.getAttribute('data-step') || g.getAttribute('data-reveal');
          var gStep = parseInt(rawS, 10);
          if (!isFinite(gStep)) return;
          g.classList.toggle('step-dim', gStep > idx);
          g.classList.toggle('step-now', gStep === idx);
        });
      }
      var spotRaw = activePane.getAttribute('data-spotlight-groups');
      if (spotRaw) {
        try {
          var spotGroups = JSON.parse(spotRaw);
          var tgt = spotGroups[idx - 1];
          if (tgt) {
            Array.prototype.forEach.call(activeSvg.querySelectorAll('[data-group]'), function(g) {
              var gId = g.getAttribute('data-group') || g.id;
              g.classList.toggle('prob-spot-now', gId === tgt);
              g.classList.toggle('prob-spot-dim', gId !== tgt);
            });
          }
        } catch (e) {}
      }

      figCol.classList.add('step-synced');
      if (statusEl) {
        statusEl.textContent = hitCount > 0
          ? ('단계 ' + idx + ' / ' + totalSteps + ' — 라벨 ' + hitCount + '개 강조')
          : ('단계 ' + idx + ' / ' + totalSteps + ' 보는 중');
      }
    }

    var stepEls = stepsCol.querySelectorAll('.work-step[data-step-idx], .prob-outline-step[data-step-idx], .ps-sol-step[data-step-idx]');
    var totalSteps = stepEls.length;
    Array.prototype.forEach.call(stepEls, function(el) {
      var sIdx = parseInt(el.getAttribute('data-step-idx'), 10);
      if (!isFinite(sIdx)) return;
      el.addEventListener('mouseenter', function() {
        if (pinnedIdx) return;
        applyStepSync(el, sIdx, totalSteps);
      });
      el.addEventListener('mouseleave', function() {
        if (pinnedIdx) return;
        clearVisualSync();
      });
      el.addEventListener('click', function() {
        if (pinnedIdx === sIdx) {
          pinnedIdx = 0;
          el.classList.remove('step-active');
          clearVisualSync();
          return;
        }
        pinnedIdx = sIdx;
        Array.prototype.forEach.call(stepEls, function(other) {
          other.classList.toggle('step-active', parseInt(other.getAttribute('data-step-idx'), 10) === sIdx);
        });
        applyStepSync(el, sIdx, totalSteps);
      });
    });
  });
}

// Deterministic 2/3 (67%) Hysteresis Scroll Sync (Replaces premature IntersectionObserver)
function applyBeatToStage(secId, bIdx, isUserClick) {
  var secs = getSections();
  var sec = secs.filter(function(s) { return s.id === secId; })[0];
  if (!sec) return;
  APP.activeBeatBySec[secId] = bIdx;
  Array.prototype.forEach.call(document.querySelectorAll('.beat-card[data-sec-id="' + secId + '"]'), function(el, i) {
    el.classList.toggle('active', i === bIdx);
  });
  var st = APP.secStage[secId];
  if (!st) return;
  if (st.pinned && !isUserClick) return;
  if (isUserClick) st.pinned = false;
  var beat = sec.beats && sec.beats[bIdx];
  var patch = {
    focusLayers: null,
    widgetPreset: null,
    dimOthers: false,
    focusNote: '',
    showAllLayers: false
  };
  if (beat && beat.stageState) {
    Object.keys(beat.stageState).forEach(function(k) { patch[k] = beat.stageState[k]; });
    if (patch.assetId) { patch.activeAsset = patch.assetId; delete patch.assetId; }
  }
  // §3-3: Auto-sync st.step proportionally when scrolling beats over a multi-step eq-stepper or causal-board
  var targetAssetId = patch.activeAsset || st.activeAsset;
  var targetAsset = targetAssetId ? getStageAssetMap()[targetAssetId] : null;
  if (targetAsset && (targetAsset.driver === 'eq-stepper' || targetAsset.driver === 'causal-board') && patch.step == null) {
    var stepItems = targetAsset.driver === 'eq-stepper' ? (targetAsset.steps || []) : (targetAsset.states || []);
    if (stepItems.length >= 2) {
      var allBeats = sec.beats || [];
      var matchingIdxs = [];
      for (var bi = 0; bi < allBeats.length; bi++) {
        var bss = (allBeats[bi] && allBeats[bi].stageState) || null;
        var bAid = (bss && (bss.assetId || bss.activeAsset)) || '';
        if (bAid === targetAssetId || (!bAid && targetAssetId === (sec.defaultAsset || (sec.assets && sec.assets[0])))) {
          matchingIdxs.push(bi);
        }
      }
      if (!matchingIdxs.length) {
        for (var bj = 0; bj < allBeats.length; bj++) matchingIdxs.push(bj);
      }
      var localPos = matchingIdxs.indexOf(bIdx);
      if (localPos < 0) localPos = Math.min(bIdx, matchingIdxs.length - 1);
      var denom = Math.max(1, matchingIdxs.length - 1);
      patch.step = matchingIdxs.length <= 1 ? 0 : Math.min(stepItems.length - 1, Math.round(localPos * (stepItems.length - 1) / denom));
    }
  }
  mutateStage(secId, patch, false);
}

function selectBeatImmediate(secId, bIdx) {
  updateActiveSectionPill(secId);
  applyBeatToStage(secId, bIdx, true);
}

// 유도 단계 → 칠판 (명세 14-2): 단계에 올리거나 누르면 그 단계의 `show` 레이어를 가진 도판으로 칠판을 바꾸고 강조한다.
//   도판은 그 절 자산 중 첫 레이어를 가진 것을 고른다. 못 찾으면 지금 도판에서 강조만 시도한다.
function applyDerivShow(secId, el) {
  if (!el) return;
  var layers = String(el.getAttribute('data-deriv-show') || '').split(',').map(function(s) { return s.trim(); }).filter(Boolean);
  if (!layers.length) return;
  var card = el.closest('.deriv-card');
  var groups = card && card.querySelectorAll('svg g[data-deriv-group]');
  if (groups && groups.length) {
    groups.forEach(function(g) {
      g.toggleAttribute('hidden', layers.indexOf(g.getAttribute('data-deriv-group')) < 0);
    });
    card.querySelectorAll('li.deriv-step-linked').forEach(function(li) {
      li.classList.toggle('active', li === el);
    });
    return;
  }
  var sec = getSections().filter(function(s) { return s.id === secId; })[0];
  if (!sec) return;
  var assetMap = getStageAssetMap();
  var target = null;
  getSectionAssetIds(sec, assetMap).some(function(id) {
    var a = assetMap[id];
    var svg = String((a && ((a.diagram && a.diagram.svg) || a.svg)) || '');
    if (svg.indexOf('data-layer="' + layers[0] + '"') >= 0 || svg.indexOf("data-layer='" + layers[0] + "'") >= 0) { target = id; return true; }
    return false;
  });
  Array.prototype.forEach.call(document.querySelectorAll('li.deriv-step-linked.active'), function(x) { x.classList.remove('active'); });
  el.classList.add('active');
  var patch = { focusLayers: layers, dimOthers: true, showAllLayers: false, focusNote: '' };
  if (target) patch.activeAsset = target;
  mutateStage(secId, patch, false);
}

function syncActiveBeatOnScroll() {
  var tb = document.getElementById('topbar');
  var tbBottom = tb ? tb.getBoundingClientRect().bottom : 58;
  var crumb = document.getElementById('returnCrumbBar');
  var visibleTopY = tbBottom;
  if (crumb && crumb.offsetParent !== null) {
    var crRect = crumb.getBoundingClientRect();
    if (crRect.height > 0 && crRect.bottom > visibleTopY) {
      visibleTopY = crRect.bottom;
    }
  }
  var vh = window.innerHeight || 900;
  var secLineY = visibleTopY + Math.min(140, (vh - visibleTopY) * 0.22);
  var atDocBottom = (window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 20);
  var secs = getSections();

  if (APP.mode !== 'lecture') {
    var pref = APP.mode === 'training' ? 'trainsec-' : 'restore-';
    var activeOther = null;
    for (var oi = 0; oi < secs.length; oi++) {
      var el = document.getElementById(pref + secs[oi].id);
      if (!el) continue;
      var r = el.getBoundingClientRect();
      if (r.top <= secLineY && r.bottom >= visibleTopY) {
        activeOther = secs[oi].id;
      }
    }
    if (activeOther && activeOther !== APP.activeSecId) {
      updateActiveSectionPill(activeOther);
    }
    return;
  }

  var activeSec = null;
  for (var si = 0; si < secs.length; si++) {
    var sec = secs[si];
    var secEl = document.getElementById('theory-' + sec.id);
    if (!secEl) continue;
    var sr = secEl.getBoundingClientRect();
    if (sr.top <= secLineY && sr.bottom >= visibleTopY) {
      activeSec = sec.id;
    }
    var cards = secEl.querySelectorAll('.beat-card[data-sec-id="' + sec.id + '"]');
    if (!cards.length) continue;
    var curIdx = APP.activeBeatBySec[sec.id];
    if (curIdx == null || curIdx < 0 || curIdx >= cards.length) curIdx = 0;
    var nextIdx = curIdx;

    // 전진 규칙(2026-12-26 사용자 실측 「다음 걸 좀 읽어 가며 내리고 나니까 삽화가 바뀜」 → 명세 14-7): 다음 카드의 윗변(첫 문장)이
    // 보이는 영역 위에서 40% 선을 넘으면 바꾼다 — 새 카드를 읽기 시작할 때 칠판이 따라온다(시간적 근접성). 문서 끝이면 마지막까지.
    var readLineY = visibleTopY + (vh - visibleTopY) * 0.40;
    while (nextIdx < cards.length - 1) {
      var nr = cards[nextIdx + 1].getBoundingClientRect();
      if ((nr.height > 0 && nr.top <= readLineY) || (atDocBottom && sr.top < vh)) {
        nextIdx++;
      } else {
        break;
      }
    }
    // 후퇴 규칙(히스테리시스 15%): 지금 카드의 윗변이 55% 선 아래로 내려가면(위로 되감음) 앞 카드로.
    if (nextIdx === curIdx) {
      var backLineY = visibleTopY + (vh - visibleTopY) * 0.55;
      while (nextIdx > 0) {
        var curR = cards[nextIdx].getBoundingClientRect();
        if (curR.height > 0 && curR.top > backLineY) {
          nextIdx--;
        } else {
          break;
        }
      }
    }

    if (nextIdx !== curIdx) {
      applyBeatToStage(sec.id, nextIdx, false);
    }

    // 유도 단계 자동 전환(명세 14-2): 칠판과 연결된 유도 단계가 읽는 선(40%)을 넘으면 칠판을 그 단계 레이어로 바꾸고,
    // 유도 카드 아래끝이 읽는 선 위로 지나가거나 단계가 화면 위로 사라지면 지금 Beat 상태로 되돌린다.
    var linked = secEl.querySelectorAll('li.deriv-step-linked');
    if (linked.length) {
      APP.derivHitBySec = APP.derivHitBySec || {};
      var hit = null;
      for (var li = 0; li < linked.length; li++) {
        var lr = linked[li].getBoundingClientRect();
        if (lr.height > 0 && lr.top <= readLineY && lr.bottom >= visibleTopY) hit = linked[li];
      }
      if (hit) {
        var dcard = hit.closest('[id^="formula-"]');
        if (dcard && dcard.getBoundingClientRect().bottom < readLineY) hit = null;
      }
      var prevHit = APP.derivHitBySec[sec.id] || null;
      if (hit !== prevHit) {
        APP.derivHitBySec[sec.id] = hit;
        if (hit) {
          applyDerivShow(sec.id, hit);
        } else if (prevHit) {
          prevHit.classList.remove('active');
          applyBeatToStage(sec.id, nextIdx, false);
        }
      }
    }
  }
  if (activeSec && activeSec !== APP.activeSecId) {
    updateActiveSectionPill(activeSec);
  }
}

function setupLayoutResizeObserver() {
  if (APP.resizeObs) APP.resizeObs.disconnect();
  if (!('ResizeObserver' in window)) return;
  APP.resizeObs = new ResizeObserver(function() {
    updateTopbarHeightVar();
    var main = document.getElementById('chapterMain');
    fitEqChain(main);
    layoutFirstMoves(main, false);
  });
  APP.resizeObs.observe(document.body);
}

// Flicker-free local auto-reload (matches cards.js + Spec Section 9-2; opt into @view-transition only during same-page softReload so cross-page navigation never emits Chromium abort pageerror)
function _enableSamePageViewTransition() {
  if (document.getElementById('v26SoftVtStyle')) return;
  var st = document.createElement('style');
  st.id = 'v26SoftVtStyle';
  st.textContent = '@view-transition{navigation:auto;}';
  (document.head || document.documentElement).appendChild(st);
}
try {
  if (sessionStorage.getItem('v26:softReload') === '1') {
    sessionStorage.removeItem('v26:softReload');
    _enableSamePageViewTransition();
    window.addEventListener('pageshow', function() {
      var st = document.getElementById('v26SoftVtStyle');
      if (st) st.remove();
    }, { once: true });
  }
} catch (_) {}
function softReload() {
  saveV26ViewState('reload');
  try {
    sessionStorage.setItem(KEEP_OPEN_KEY, '1');
    sessionStorage.setItem('v26:softReload', '1');
  } catch (_) {}
  _enableSamePageViewTransition();
  location.reload();
}

function captureOpenDetailsKeys() {
  var keys = [];
  var main = document.getElementById('chapterMain');
  if (!main) return keys;
  Array.prototype.forEach.call(main.querySelectorAll('details[open]'), function(det) {
    var host = det.closest('[id]');
    if (!host || !host.id) return;
    var siblings = host.querySelectorAll('details');
    var idx = Array.prototype.indexOf.call(siblings, det);
    if (idx >= 0) keys.push(host.id + '::' + idx);
  });
  return keys;
}

function restoreOpenDetailsKeys() {
  if (!_IS_KEEP_OPEN_RELOAD || !Array.isArray(APP.openDetailsKeys) || !APP.openDetailsKeys.length) return;
  APP.openDetailsKeys.forEach(function(k) {
    var parts = String(k).split('::');
    if (parts.length !== 2) return;
    var host = document.getElementById(parts[0]);
    if (!host) return;
    var dets = host.querySelectorAll('details');
    var det = dets[Number(parts[1])];
    if (det) det.open = true;
  });
}

function showLocalReloadPill(onReload) {
  if (document.getElementById('localReloadPill')) return;
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'localReloadPill';
  btn.className = 'local-reload-pill';
  btn.textContent = '↻ 새 빌드 반영';
  btn.title = '로컬에서 새로 빌드된 페이지를 현재 위치 그대로 반영합니다';
  btn.addEventListener('click', function() { onReload(); });
  document.body.appendChild(btn);
}

function startQuietReloadWatcher() {
  if (typeof location === 'undefined' || !window.fetch) return;
  var host = location.hostname || '';
  var isLocalNet = /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(host);
  if (!isLocalNet) return;
  var opened = Date.parse(document.lastModified);
  var reloadDedupKey = 'local-build-reload:' + location.pathname;
  var found = false;
  var armed = false;
  var assetBaseline = {};

  function getWatchUrls() {
    var urls = [location.pathname];
    Array.prototype.forEach.call(document.querySelectorAll('script[src*="_assets/viewer"], link[rel="stylesheet"][href*="_assets/viewer"]'), function(el) {
      var u = el.getAttribute('src') || el.getAttribute('href') || '';
      if (u && urls.indexOf(u) < 0) urls.push(u);
    });
    return urls;
  }

  function isTyping() {
    var ae = document.activeElement;
    if (!ae) return false;
    var tag = (ae.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!ae.isContentEditable;
  }

  function doSoftReload() {
    if (!armed && !found) return;
    armed = false;
    captureCurrentTabScroll();
    APP.openDetailsKeys = captureOpenDetailsKeys();
    softReload();
  }

  function tryGoWhenReady() {
    if (armed && !isTyping()) doSoftReload();
  }

  window.addEventListener('blur', tryGoWhenReady);
  document.addEventListener('visibilitychange', tryGoWhenReady);

  function armReload(sig) {
    try {
      if (sessionStorage.getItem(reloadDedupKey) === String(sig)) return;
      sessionStorage.setItem(reloadDedupKey, String(sig));
    } catch (e) {}
    found = true;
    armed = true;
    if (!isTyping()) {
      doSoftReload();
    } else {
      showLocalReloadPill(doSoftReload);
    }
  }

  // Record baseline Last-Modified for linked _assets/viewer.* files and current HTML
  getWatchUrls().forEach(function(u, idx) {
    fetch(u, { method: 'HEAD', cache: 'no-store' }).then(function(r) {
      if (r && r.ok) {
        var lm = Date.parse(r.headers.get('Last-Modified') || '');
        if (lm) {
          if (idx === 0) opened = lm;
          else assetBaseline[u] = lm;
        }
      }
    }).catch(function() {});
  });

  function chk() {
    if (found) return;
    var urls = getWatchUrls();
    urls.forEach(function(u, idx) {
      var sep = u.indexOf('?') >= 0 ? '&' : '?';
      fetch(u + sep + 't=' + Date.now(), { method: 'HEAD', cache: 'no-store' }).then(function(r) {
        if (found || !r || !r.ok) return;
        var lm = Date.parse(r.headers.get('Last-Modified') || '');
        if (!lm) return;
        if (idx === 0) {
          if (opened && lm > opened + 1000) armReload('doc:' + lm);
        } else {
          var base = assetBaseline[u];
          if (!base) { assetBaseline[u] = lm; return; }
          if (lm > base + 1000) armReload('asset:' + u + ':' + lm);
        }
      }).catch(function() {});
    });
  }
  setInterval(chk, 3000);
}

// Drawers: #drawer-toc, #drawer-vault, #drawer-sr
function stripHeaderToPlain(h) {
  return String(h || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\\\([\s\S]*?\\\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hydrateAllDrawers() {
  populateCourseTreeDom();

  var tocHead = document.getElementById('tocDrawerHead');
  var tocSec = document.getElementById('tocSectionList');
  if (tocHead) {
    var isLocAudit = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    tocHead.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">' +
        '<div>' +
          '<div style="font-size:var(--fs-micro);font-weight:800;color:var(--accent);">' + esc(CURRENT_SUBJECT || CH.subject || '') + '</div>' +
          '<h2 style="font-size:var(--fs-head);font-weight:800;">과목 전체 장·절 목차</h2>' +
        '</div>' +
        '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">' +
          (v26ShowLocalTools() ? '<a class="pill-btn" href="' + esc(getV26DashboardHref()) + '">' +
            (v26PublicPage() ? '이 브라우저의 복습 대시보드' : '📅 복습 대시보드') + '</a>' : '') +
          (isLocAudit ? '<button type="button" class="pill-btn" onclick="closeDrawer();window.__v26AuditExpandAll()">🔎 전수 펼침 검수</button>' : '') +
          '<button type="button" class="pill-btn" onclick="closeDrawer()">닫기</button>' +
        '</div>' +
      '</div>';
  }
  if (tocSec) tocSec.innerHTML = '';

  var vaultEl = document.getElementById('drawer-vault');
  if (vaultEl) {
    var v = (CH && CH.referenceVault) || { title: '단원 핵심 공식·참조표', headers: ['구분', '핵심 관계식', '성립 조건·비고'], rows: [] };
    var tablesList = (Array.isArray(v.tables) && v.tables.length) ? v.tables : ((v.rows && v.rows.length) ? [v] : []);
    function renderOneVaultTable(tb, showSubTitle) {
      var ph = tb.headersPlain || (tb.headers || []).map(stripHeaderToPlain);
      var numCls = tb.numeric ? ' vault-table--numeric' : '';
      return (showSubTitle && tb.title ? '<h3 class="vault-sub-title">' + fmtOne(tb.title) + '</h3>' : '') +
        '<div class="vault-table-wrap">' +
          '<table class="data-table vault-table' + numCls + '">' +
            '<thead><tr>' + (tb.headers || []).map(function(h) { return '<th>' + fmtOne(h) + '</th>'; }).join('') + '</tr></thead>' +
            '<tbody>' + (tb.rows || []).map(function(r) {
              return '<tr>' + r.map(function(c, i) {
                var boldFirst = (!tb.numeric && i === 0);
                return '<td data-th="' + esc(ph[i] || '') + '"><div class="vault-td-val">' + (boldFirst ? '<strong>' + fmtOne(c) + '</strong>' : fmtOne(c)) + '</div></td>';
              }).join('') + '</tr>';
            }).join('') + '</tbody>' +
          '</table>' +
        '</div>' +
        (tb.footnote && tb !== v ? '<div style="margin:-6px 0 12px;padding:8px 10px;background:var(--paper-alt);border:1px solid var(--line);border-radius:8px;font-size:var(--fs-small);color:var(--ink);">' + fmtOne(tb.footnote) + '</div>' : '');
    }
    vaultEl.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">' +
        '<h2 style="font-size:var(--fs-head);font-weight:800;">' + fmtOne(v.title || '핵심 공식·물성표') + '</h2>' +
        '<button type="button" class="pill-btn" onclick="closeDrawer()">닫기</button>' +
      '</div>' +
      (tablesList.length
        ? tablesList.map(function(tb) { return renderOneVaultTable(tb, tablesList.length > 1); }).join('')
        : '<div style="font-size:var(--fs-small);color:var(--ink-soft);">수록된 참조표가 없습니다.</div>') +
      (v.footnote ? '<div style="margin-top:12px;padding:10px;background:var(--paper-alt);border:1px solid var(--line);border-radius:8px;font-size:var(--fs-small);color:var(--ink);">' + fmtOne(v.footnote) + '</div>' : '');
    renderMath(vaultEl);
  }

  var srEl = document.getElementById('drawer-sr');
  if (srEl) {
    sortSrItems(APP.srItems);
    srEl.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">' +
        '<h2 style="font-size:var(--fs-head);font-weight:800;">간격 복습 큐 (' + APP.srItems.length + '문항)</h2>' +
        '<div style="display:flex;gap:6px;flex-shrink:0;">' +
          '<button type="button" class="pill-btn" onclick="resetSrQueue()">초기화</button>' +
          '<button type="button" class="pill-btn" onclick="closeDrawer()">닫기</button>' +
        '</div>' +
      '</div>' +
      (v26PublicPage() ? '<p>이 장의 기본 카드와 이 브라우저에 저장한 복습 항목입니다. 첫 방문에도 기본 카드가 표시됩니다.</p>' : '') +
      (srStorageWarning ? '<p role="status">' + esc(srStorageWarning) + '</p>' : '') +
      APP.srItems.map(function(item, idx) {
        var it = srDisplayContent(item);
        var srHit = v26FindBestBeatForItem(it.secId || null, it);
        var srVis = srHit ? v26ResolveBeatVisual(srHit.sec, srHit.beatIdx, 'sr-' + idx) : null;
        var srCueHtml = srVis
          ? '<div class="sr-visual-cue' + (srVis.svgHtml ? '' : ' no-thumb') + '">' +
              '<div>' +
                '<div style="font-size:var(--fs-micro);font-weight:800;color:var(--accent);">' + esc(srVis.secNum) + ' 핵심 원리</div>' +
                '<div style="font-size:var(--fs-body);font-weight:700;color:var(--ink);line-height:1.52;margin-top:2px;">' + fmtOne(srVis.anchor) + '</div>' +
                (srVis.proseSummary ? '<div style="font-size:var(--fs-small);color:var(--ink);margin-top:3px;line-height:1.52;">' + fmtOne(srVis.proseSummary) + '</div>' : '') +
              '</div>' +
              (srVis.svgHtml ? '<div class="sr-visual-svg" title="클릭해 도판 크게 보기">' + srVis.svgHtml + '</div>' : '') +
            '</div>'
          : '';
        var isHighSr = !!(it.highConfError || it.priority === 1);
        return '<div class="eq-box' + (isHighSr ? ' sr-card-high-mis' : '') + '" style="background:var(--paper);margin-bottom:10px;">' +
          '<div style="display:flex;justify-content:space-between;font-size:var(--fs-micro);font-weight:800;color:' + (isHighSr ? 'var(--tok-lam)' : 'var(--accent)') + ';">' +
            '<span>' + esc(it.subj || '') + '</span>' +
            '<span>' + esc(it.dueLabel || '복습 대기') + ' (복습 ' + (it.reps || 0) + '회)</span>' +
          '</div>' +
          '<div style="font-size:var(--fs-body);color:var(--ink);font-weight:800;margin:6px 0;">' + fmtText(it.q || '') + '</div>' +
          '<details style="background:var(--paper-alt);padding:8px 10px;border-radius:7px;">' +
            '<summary style="cursor:pointer;font-size:var(--fs-small);font-weight:700;">정답 · 원리 도식 및 복습 간격 선택</summary>' +
            '<div style="font-size:var(--fs-body);margin:7px 0;color:var(--tok-ym);font-weight:700;">' + fmtOne(it.a || '') + '</div>' +
            (it.fullExpl ? '<details class="sr-full-explanation"><summary>전체 보기 해설 열기</summary>' + fmtText(it.fullExpl) + '</details>' : '') +
            srCueHtml +
            '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px;">' +
              '<button type="button" class="pill-btn" onclick="rateSrCard(' + idx + ',\'again\')">다시</button>' +
              '<button type="button" class="pill-btn" onclick="rateSrCard(' + idx + ',\'hard\')">어려움</button>' +
              '<button type="button" class="pill-btn" onclick="rateSrCard(' + idx + ',\'good\')">알맞음</button>' +
              '<button type="button" class="pill-btn" onclick="rateSrCard(' + idx + ',\'easy\')">쉬움</button>' +
            '</div>' +
          '</details>' +
        '</div>';
      }).join('');
    renderMath(srEl);
  }
}

var v26DrawerTrigger = null;
var v26SearchTrigger = null;

function openDrawer(kind) {
  if (kind !== 'toc' && kind !== 'vault' && kind !== 'sr') kind = 'toc';
  if (kind === 'sr' && !srLocalOnly) APP.srItems = loadLedger();
  hydrateAllDrawers();
  APP.openDrawerKind = kind;
  document.getElementById('drawerBackdrop').classList.add('open');
  ['toc', 'vault', 'sr'].forEach(function(k) {
    var el = document.getElementById('drawer-' + k);
    if (el) el.classList.toggle('open', k === kind);
  });
  if (v26PublicPage()) {
    var panel = document.getElementById('drawer-' + kind);
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    v26DrawerTrigger = document.getElementById({toc:'btnOpenToc',vault:'btnOpenVault',sr:'srBtnLabel'}[kind]);
    // 한 번의 뒤로가기로 목차만 닫는다. 장을 옮길 때는 임시 항목을 목적지로 대체한다.
    if (!history.state || !history.state.jrDrawer) {
      try { history.pushState({jrDrawer:kind}, '', location.href); } catch (e) {}
    }
    panel.scrollTop = 0;
    var close = panel.querySelector('button[onclick*="closeDrawer"]');
    if (close) close.focus({preventScroll:true});
  }
  if (kind === 'toc') {
    var curEl = document.querySelector('#courseTree a.current');
    if (curEl && curEl.scrollIntoView) {
      setTimeout(function() {
        if (!v26PublicPage()) {
          curEl.scrollIntoView({ block: 'center', behavior: 'instant' });
          return;
        }
        if (APP.openDrawerKind !== 'toc') return;
        var toc = document.getElementById('drawer-toc');
        toc.scrollTop += curEl.getBoundingClientRect().top - toc.getBoundingClientRect().top +
          (curEl.offsetHeight - toc.clientHeight) / 2;
      }, 20);
    }
  }
}

function closeDrawer(fromBack) {
  var wasOpen = APP.openDrawerKind;
  APP.openDrawerKind = null;
  var bd = document.getElementById('drawerBackdrop');
  if (bd) bd.classList.remove('open');
  ['toc', 'vault', 'sr'].forEach(function(k) {
    var el = document.getElementById('drawer-' + k);
    if (el) el.classList.remove('open');
  });
  if (wasOpen && v26PublicPage()) {
    if (v26DrawerTrigger) v26DrawerTrigger.focus({preventScroll:true});
    v26DrawerTrigger = null;
    if (fromBack !== true && history.state && history.state.jrDrawer) history.back();
  }
}

window.addEventListener('popstate', function(e) {
  if (!v26PublicPage()) return;
  if (APP.openDrawerKind) closeDrawer(true);
  else if (e.state && e.state.jrDrawer) openDrawer(e.state.jrDrawer);
});
document.addEventListener('click', function(e) {
  if (!v26PublicPage() || !APP.openDrawerKind || !history.state || !history.state.jrDrawer ||
      e.defaultPrevented || e.button || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
  var a = e.target.closest('.drawer-panel.open a[href]');
  if (a && !a.target && a.origin === location.origin && a.pathname !== location.pathname) {
    e.preventDefault();
    closeDrawer(true);
    location.replace(a.href);
  }
});

function rateSrCard(idx, grade) {
  var previous = APP.srItems[idx];
  if (!previous) return;
  var item = Object.assign({}, previous);
  if (!srLocalOnly) srStorageWarning = '';
  if (grade === 'again') { item.interval = 0.01; item.reps = 0; }
  else if (item.highConfError && (item.reps || 0) === 0 && (grade === 'good' || grade === 'easy')) {
    item.interval = 7; item.reps = 1;
  }
  else if (grade === 'hard') { item.interval = Math.max(1, Math.round((item.interval || 1) * 1.3)); item.reps = (item.reps || 0) + 1; }
  else if (grade === 'good') { item.interval = !item.reps ? 3 : Math.round((item.interval || 1) * 2.4); item.reps = (item.reps || 0) + 1; }
  else { item.interval = !item.reps ? 7 : Math.round((item.interval || 1) * 3.5); item.reps = (item.reps || 0) + 1; }
  item.reviewedAt = Date.now();
  var due = new Date(item.reviewedAt);
  if (grade === 'again') due.setTime(item.reviewedAt + 10 * 60000);
  else due.setDate(due.getDate() + item.interval);
  item.dueAt = due.getTime();
  saveLedger(item, previous);
  openDrawer('sr');
  renderTopControls();
}

function resetSrQueue() {
  try {
    var prefix = srStoragePrefix();
    var old = localStorage.getItem(prefix + 'reset') || '';
    localStorage.setItem(prefix + 'reset', srRevision());
    srStorageWarning = '';
    srLocalOnly = false;
    APP.srItems.forEach(function(it) {
      if ((it.queueVersion || '') === old) localStorage.removeItem(prefix + old + ':' + it.hash);
    });
  } catch (_) {
    srLocalOnly = true;
    srStorageWarning = '저장 공간을 사용할 수 없어 이 탭에서만 초기화합니다.';
  }
  APP.srItems = buildDefaultSrItems();
  openDrawer('sr');
  renderTopControls();
}

function applySavedTheme() {
  try {
    var saved = localStorage.getItem('jeongri:theme:v1') || localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
      document.documentElement.setAttribute('data-study-theme', saved);
    }
  } catch (e) {}
  var isDark = document.documentElement.getAttribute('data-theme') === 'dark' ||
               document.documentElement.getAttribute('data-study-theme') === 'dark';
  var mode = isDark ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', mode);
  document.documentElement.setAttribute('data-study-theme', mode);
  var sel = document.getElementById('studyTheme');
  if (sel && sel.value !== mode) sel.value = mode;
  var btn = document.getElementById('themeBtn');
  if (btn) btn.textContent = isDark ? '☀️ 라이트 모드' : '🌙 다크 모드';
}

function toggleTheme() {
  var isDark = document.documentElement.getAttribute('data-theme') === 'dark' ||
               document.documentElement.getAttribute('data-study-theme') === 'dark';
  var next = isDark ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  document.documentElement.setAttribute('data-study-theme', next);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
    localStorage.setItem('jeongri:theme:v1', next);
  } catch (e) {}
  applySavedTheme();
  renderMain();
  hydrateAllDrawers();
}

// Global Search (Ctrl+K / /) + Cross-Chapter Return Crumb
function buildSearchIndex() {
  var list = [];
  var mySubj = String(CURRENT_SUBJECT || CH.subject || '');
  var myChNum = CH.chapterNumber;
  getSections().forEach(function(sec) {
    (sec.beats || []).forEach(function(b, bIdx) {
      var eqPreview = (b.rigor && b.rigor.chunks && b.rigor.chunks[0]) || '';
      var rigorTxt = b.rigor ? ((b.rigor.title || '') + ' ' + (b.rigor.items || []).join(' ')) : '';
      list.push({
        id: 'local-' + sec.id + '-' + bIdx,
        tier: 1,
        roleBadge: '현재 장 바로 이동',
        subject: mySubj,
        chapterNumber: myChNum,
        chapterLabel: myChNum + '장 ' + sec.num,
        heading: sec.heading,
        anchor: b.anchor || '',
        eqTex: eqPreview,
        keywords: (mySubj + ' ' + (CH.chapterTitle || '') + ' ' + sec.heading + ' ' + (sec.topicTag || '') + ' ' + (b.anchor || '') + ' ' + String(b.prose || '').replace(/<[^>]+>/g, ' ') + ' ' + rigorTxt).toLowerCase(),
        localTarget: { secId: sec.id, beatIdx: bIdx }
      });
    });
  });
  var ext = window.__JEONGRI_CONCEPT_INDEX || [];
  ext.forEach(function(it) {
    if (it.subject === mySubj && it.chapterNumber === myChNum) return;
    var href = '../' + encodeURIComponent(it.subject) + '/' + it.file + '#theory-' + it.secId;
    list.push({
      id: 'ext-' + it.subject + '-' + it.file + '-' + it.secId,
      tier: 2,
      roleBadge: '과목 이동',
      subject: it.subject,
      chapterNumber: it.chapterNumber,
      chapterLabel: it.chapterNumber + '장',
      heading: it.heading,
      anchor: it.summary || '',
      eqTex: it.eqTex || '',
      keywords: (it.subject + ' ' + (it.chapterTitle || '') + ' ' + it.heading + ' ' + (it.keywords || '') + ' ' + (it.summary || '')).toLowerCase(),
      extHref: href
    });
  });
  return list;
}

function scoreSearchItems(rawQuery) {
  var q = String(rawQuery || '').trim().toLowerCase();
  var all = buildSearchIndex();
  var tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  var scored = [];
  for (var i = 0; i < all.length; i++) {
    var item = all[i];
    if (!tokens.length) {
      scored.push({ item: item, score: item.localTarget ? 40 : 15 });
      continue;
    }
    var score = 0;
    var hLow = (item.heading + ' ' + item.subject).toLowerCase();
    var aLow = String(item.anchor || '').toLowerCase();
    var kLow = String(item.keywords || '').toLowerCase();
    var matchedAll = true;
    for (var ti = 0; ti < tokens.length; ti++) {
      var t = tokens[ti];
      if (hLow.indexOf(t) !== -1) score += 48;
      else if (matchKoreanImeToken(hLow, t)) score += 42;
      else if (aLow.indexOf(t) !== -1) score += 28;
      else if (matchKoreanImeToken(aLow, t)) score += 24;
      else if (kLow.indexOf(t) !== -1) score += 15;
      else if (matchKoreanImeToken(kLow, t)) score += 12;
      else { matchedAll = false; break; }
    }
    if (!matchedAll || score <= 0) continue;
    if (item.tier === 1) score += 6;
    scored.push({ item: item, score: score });
  }
  scored.sort(function(a, b) { return b.score - a.score; });
  return scored;
}

function showNextSearchPage() {
  var pane = document.getElementById('searchResultsPane');
  var inp = document.getElementById('globalSearchInput');
  var firstNew = pane.querySelectorAll('.search-hit-card').length;
  renderSearchResults(inp.value, true, firstNew + 12);
  var next = pane.querySelectorAll('.search-hit-card')[firstNew];
  if (next) next.focus();
}
function renderSearchResults(rawQuery, forceImmediate, requested) {
  var pane = document.getElementById('searchResultsPane');
  var cntLbl = document.getElementById('searchCountLabel');
  if (!pane) return;
  if (APP.searchHoldTimer) { clearTimeout(APP.searchHoldTimer); APP.searchHoldTimer = null; }
  var scored = scoreSearchItems(rawQuery);
  var searching = String(rawQuery || '').trim();
  var top = scored.slice(0, searching && requested ? requested : 12);
  var scope = Array.isArray(window.__JEONGRI_CONCEPT_INDEX) ? '' : '현재 장만 검색 · 전체 색인 없음 · ';

  if (!top.length && APP.searchComposing && !forceImmediate && pane.children.length > 0) {
    pane.classList.add('ime-holding');
    APP.searchHoldTimer = setTimeout(function() {
      pane.classList.remove('ime-holding');
      APP.lastSearchSig = '__EMPTY__';
      if (cntLbl) cntLbl.textContent = scope + '0건';
      pane.innerHTML = '<div style="padding:18px;text-align:center;color:var(--ink-muted);font-size:var(--fs-small);">일치하는 개념·절이 없습니다. 다른 핵심 용어로 검색해 보세요.</div>';
    }, 320);
    return;
  }

  pane.classList.remove('ime-holding');
  if (cntLbl) cntLbl.textContent = scope + (searching ? '검색 결과 ' + scored.length + '건' +
    (top.length < scored.length ? ' · ' + top.length + '건 표시' : '') : '추천 개념 ' + top.length + '건');
  if (!top.length) {
    if (APP.lastSearchSig !== '__EMPTY__' || forceImmediate) {
      APP.lastSearchSig = '__EMPTY__';
      pane.innerHTML = '<div style="padding:18px;text-align:center;color:var(--ink-muted);font-size:var(--fs-small);">일치하는 개념·절이 없습니다. 다른 핵심 용어로 검색해 보세요.</div>';
    }
    return;
  }

  var nextSig = top.map(function(x) { return x.item.id; }).join('|');
  if (!forceImmediate && nextSig === APP.lastSearchSig) return;
  APP.lastSearchSig = nextSig;

  pane.innerHTML = top.map(function(entry) {
    var item = entry.item;
    var badgeBg = item.localTarget ? 'var(--tok-ym-bg)' : 'var(--tok-p-bg)';
    var badgeCol = item.localTarget ? 'var(--tok-ym)' : 'var(--tok-p)';
    return '<div class="search-hit-card" role="button" tabindex="0" onclick="jumpFromSearch(\'' + esc(item.id) + '\')">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:4px;">' +
        '<span class="sec-num-badge" style="background:var(--accent);margin-right:0;">' + esc(item.subject + ' · ' + item.chapterLabel) + '</span>' +
        '<span style="font-size:var(--fs-micro);font-weight:800;padding:2px 8px;border-radius:999px;background:' + badgeBg + ';color:' + badgeCol + ';">' + esc(item.roleBadge) + '</span>' +
      '</div>' +
      '<div style="font-size:var(--fs-body);font-weight:800;color:var(--ink);">' + fmtOne(item.heading) + '</div>' +
      (item.anchor ? '<div style="font-size:var(--fs-small);color:var(--ink-soft);margin-top:3px;">' + fmtOne(item.anchor) + '</div>' : '') +
      (item.eqTex ? '<div style="margin-top:6px;padding:5px 9px;background:var(--paper-alt);border-radius:7px;border:1px solid var(--line);">' + renderEqChunks([item.eqTex]) + '</div>' : '') +
    '</div>';
  }).join('');
  if (searching && scored.length > top.length) {
    pane.insertAdjacentHTML('beforeend', '<button type="button" id="searchMore" class="pill-btn" onclick="showNextSearchPage()">다음 ' +
      Math.min(12, scored.length - top.length) + '건 더 보기</button>');
  }
  renderMath(pane);
}

function openSearchModal(initialQuery) {
  var bd = document.getElementById('searchBackdrop');
  var inp = document.getElementById('globalSearchInput');
  if (!bd || !inp) return;
  if (v26PublicPage() && !bd.classList.contains('open')) v26SearchTrigger = document.activeElement;
  bd.classList.add('open');
  // Normal builds load the index synchronously. Only watch for a replacement
  // script if the index is missing while this dialog is open.
  if (!Array.isArray(window.__JEONGRI_CONCEPT_INDEX) && !APP.stopIndexWatch) {
    var ready = function() {
      if (!Array.isArray(window.__JEONGRI_CONCEPT_INDEX)) return;
      if (APP.stopIndexWatch) APP.stopIndexWatch();
      if (bd.classList.contains('open') && !APP.searchComposing) renderSearchResults(inp.value, true);
    };
    var observer = new MutationObserver(ready);
    observer.observe(document.head, { childList: true });
    observer.observe(document.body, { childList: true });
    document.addEventListener('load', ready, true);
    APP.stopIndexWatch = function() {
      observer.disconnect();
      document.removeEventListener('load', ready, true);
      APP.stopIndexWatch = null;
    };
  }
  if (typeof initialQuery === 'string') inp.value = initialQuery;
  APP.lastSearchSig = '';
  renderSearchResults(inp.value, true);
  setTimeout(function() { if (bd.classList.contains('open')) inp.focus(); }, 30);
}

function closeSearchModal() {
  if (APP.stopIndexWatch) APP.stopIndexWatch();
  if (APP.searchTimer) { clearTimeout(APP.searchTimer); APP.searchTimer = null; }
  if (APP.searchHoldTimer) { clearTimeout(APP.searchHoldTimer); APP.searchHoldTimer = null; }
  APP.searchComposing = false;
  var bd = document.getElementById('searchBackdrop');
  if (bd) bd.classList.remove('open');
  if (v26SearchTrigger) v26SearchTrigger.focus({preventScroll:true});
  v26SearchTrigger = null;
}

function setSearchQuery(q) {
  var inp = document.getElementById('globalSearchInput');
  if (!inp) return;
  if (APP.searchTimer) { clearTimeout(APP.searchTimer); APP.searchTimer = null; }
  inp.value = q;
  renderSearchResults(q, true);
  inp.focus();
}

function jumpFromSearch(itemId) {
  var all = buildSearchIndex();
  var hit = all.filter(function(x) { return x.id === itemId; })[0];
  if (!hit) return;
  if (hit.localTarget) {
    captureCurrentTabScroll();
    APP.returnState = {
      local: true,
      mode: APP.mode,
      scrollY: window.scrollY,
      label: String(CURRENT_SUBJECT || CH.subject || '') + ' ' + CH.chapterNumber + '장'
    };
    closeSearchModal();
    APP.mode = 'lecture';
    syncModeUrlHash('lecture');
    saveV26ViewState();
    renderMain();
    renderReturnCrumb();
    var card = document.querySelector('.beat-card[data-sec-id="' + hit.localTarget.secId + '"][data-beat-idx="' + hit.localTarget.beatIdx + '"]');
    if (card) {
      selectBeatImmediate(hit.localTarget.secId, hit.localTarget.beatIdx);
      v26FlashAndScroll(card);
    }
    return;
  }
  if (hit.extHref) {
    saveCrossJumpBack();
    closeSearchModal();
    location.href = hit.extHref;
  }
}

function saveCrossJumpBack() {
  var fromTitle = String(CURRENT_SUBJECT || (CH && CH.subject) || '') + ' ' + ((CH && CH.chapterNumber) || '') + '장';
  var yPos = Math.round(window.scrollY || document.documentElement.scrollTop || 0);
  try {
    sessionStorage.setItem(CROSS_JUMP_BACK_KEY, JSON.stringify({
      fromHref: location.href,
      fromPath: location.pathname,
      fromTitle: fromTitle,
      fromY: yPos,
      fromMode: APP.mode || 'lecture',
      ts: Date.now()
    }));
    sessionStorage.setItem(RETURN_CRUMB_KEY, JSON.stringify({
      href: location.href,
      label: fromTitle
    }));
  } catch (e) {}
}

function consumeCrossJumpRestore() {
  try {
    var raw = sessionStorage.getItem(CROSS_JUMP_RESTORE_KEY);
    if (!raw) return false;
    var parsed = JSON.parse(raw);
    if (!parsed || (Date.now() - (parsed.ts || 0)) > 120000) {
      sessionStorage.removeItem(CROSS_JUMP_RESTORE_KEY);
      return false;
    }
    var pathMatch = parsed.targetPath ? (parsed.targetPath === location.pathname) : (parsed.targetHref === location.href);
    if (!pathMatch) return false;
    sessionStorage.removeItem(CROSS_JUMP_RESTORE_KEY);
    if (parsed.fromMode && (parsed.fromMode === 'lecture' || parsed.fromMode === 'training' || parsed.fromMode === 'restore') && APP.mode !== parsed.fromMode) {
      APP.mode = parsed.fromMode;
      saveV26ViewState();
      renderMain();
    }
    var y = Math.max(0, Number(parsed.fromY) || 0);
    window.scrollTo(0, y);
    syncActiveBeatOnScroll();
    return true;
  } catch (e) {}
  return false;
}

function checkSessionReturnCrumb() {
  try {
    var rawCross = sessionStorage.getItem(CROSS_JUMP_BACK_KEY);
    if (rawCross) {
      var cj = JSON.parse(rawCross);
      var fresh = cj && cj.ts && (Date.now() - cj.ts) <= 600000;
      var diffPage = cj && cj.fromHref && cj.fromHref !== location.href && (!cj.fromPath || cj.fromPath !== location.pathname);
      if (fresh && diffPage) {
        APP.returnState = {
          local: false,
          crossJump: true,
          href: cj.fromHref,
          fromPath: cj.fromPath || '',
          fromTitle: cj.fromTitle || '이전 장',
          fromY: Number(cj.fromY) || 0,
          fromMode: cj.fromMode || 'lecture',
          label: cj.fromTitle || '이전 장'
        };
        renderReturnCrumb();
        return;
      }
      if (!fresh) sessionStorage.removeItem(CROSS_JUMP_BACK_KEY);
    }
    var raw = sessionStorage.getItem(RETURN_CRUMB_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.href && parsed.href !== location.href) {
        APP.returnState = { local: false, href: parsed.href, label: parsed.label || '이전 페이지' };
        renderReturnCrumb();
        return;
      }
    }
    var ref = document.referrer ? decodeURIComponent(document.referrer) : '';
    if (ref.indexOf('복습대시보드.html') >= 0 || location.search.indexOf('from=dash') >= 0) {
      APP.returnState = { local: false, href: getV26DashboardHref(), label: v26PublicPage() ? '이 브라우저의 복습 대시보드' : '겨울방학 복습 대시보드', isDash: true };
      renderReturnCrumb();
    }
  } catch (e) {}
}

function renderReturnCrumb() {
  var bar = document.getElementById('returnCrumbBar');
  if (!bar) return;
  if (!APP.returnState || (APP.returnState.isDash && !v26ShowLocalTools())) {
    bar.classList.remove('show', 'is-sticky-crumb');
    bar.innerHTML = '';
    return;
  }
  var fromTitle = APP.returnState.fromTitle || APP.returnState.label || '이전 위치';
  var roParticle = function(s) {
    var m = String(s || '').trim().match(/([가-힣])[^가-힣]*$/);
    if (!m) return '로';
    var jong = (m[1].charCodeAt(0) - 0xAC00) % 28;
    return (jong === 0 || jong === 8) ? '로' : '으로';
  };
  var prefixMsg = APP.returnState.isDash
    ? '<span>' + (v26PublicPage() ? '' : '<strong>📅 방학 복습 스케줄 연동 중:</strong> ') + '진단·보강 학습 후 <strong>' + esc(fromTitle) + '</strong>' + roParticle(fromTitle) + ' 바로 돌아갈 수 있습니다.</span>'
    : '<span><strong>🔍 개념 참조 중:</strong> 확인 후 직전에 보던 <strong>' + esc(fromTitle) + '</strong>' + roParticle(fromTitle) + ' 돌아갈 수 있습니다.</span>';
  var btnTxt = APP.returnState.isDash
    ? '↩ 복습 대시보드로 돌아가기'
    : ('↩ ' + esc(fromTitle) + ' 읽던 곳으로 돌아가기');
  bar.classList.add('show');
  bar.classList.toggle('is-sticky-crumb', !APP.returnState.isDash);
  bar.innerHTML =
    '<div class="return-crumb-inner">' +
      prefixMsg +
      '<div style="display:flex;gap:6px;">' +
        '<button type="button" class="pill-btn" id="jumpBack" onclick="restorePreviousContext()">' + btnTxt + '</button>' +
        '<button type="button" class="pill-btn" onclick="dismissReturnCrumb()">닫기</button>' +
      '</div>' +
    '</div>';
}

function dismissReturnCrumb() {
  APP.returnState = null;
  try {
    sessionStorage.removeItem(RETURN_CRUMB_KEY);
    sessionStorage.removeItem(CROSS_JUMP_BACK_KEY);
  } catch (e) {}
  renderReturnCrumb();
}

function armJumpBack(label) {
  var modeLbl = APP.mode === 'training' ? '문제 훈련' : (APP.mode === 'restore' ? '핵심 복원' : '강의·이해');
  APP.returnState = {
    local: true,
    mode: APP.mode,
    deckIdx: APP.deckIdx,
    deckView: APP.deckView,
    scrollY: window.scrollY || document.documentElement.scrollTop || 0,
    label: label || (String(CURRENT_SUBJECT || CH.subject || '') + ' ' + CH.chapterNumber + '장 ' + modeLbl)
  };
  renderReturnCrumb();
}

function restorePreviousContext() {
  if (!APP.returnState) return;
  var st = APP.returnState;
  dismissReturnCrumb();
  if (st.local) {
    APP.mode = st.mode || 'lecture';
    if (typeof st.deckIdx === 'number') APP.deckIdx = st.deckIdx;
    if (st.deckView) APP.deckView = st.deckView;
    syncModeUrlHash(APP.mode);
    saveV26ViewState();
    renderMain();
    window.scrollTo(0, st.scrollY || 0);
    if (APP.mode === 'lecture') syncActiveBeatOnScroll();
  } else if (st.href) {
    if (st.crossJump) {
      try {
        sessionStorage.setItem(CROSS_JUMP_RESTORE_KEY, JSON.stringify({
          targetHref: st.href,
          targetPath: st.fromPath || '',
          fromY: Number(st.fromY) || 0,
          fromMode: st.fromMode || 'lecture',
          ts: Date.now()
        }));
      } catch (e) {}
    }
    location.href = st.href;
  }
}

// Event bindings
function v26RefreshLocalTools() {
  if (!v26PublicPage()) return;
  if (APP.openDrawerKind === 'toc') hydrateAllDrawers();
  if (APP.returnState && APP.returnState.isDash) renderReturnCrumb();
}
window.addEventListener('storage', function(e) {
  if (!e.key || e.key === 'jeongri:personal-tools:v1') v26RefreshLocalTools();
});
window.addEventListener('pageshow', v26RefreshLocalTools);
document.addEventListener('click', function(e) {
  // 0. Close section dropdown when clicking outside #secDropWrap
  if (!(e.target && e.target.closest && e.target.closest('#secDropWrap'))) {
    closeSecDropdown();
  }

  // 1. Glossary popover
  var pop = document.getElementById('glossPopover');
  var btn = e.target && e.target.closest ? e.target.closest('.gloss-btn') : null;
  if (btn && pop) {
    var rect = btn.getBoundingClientRect();
    pop.innerHTML = '<div style="font-weight:800;color:var(--accent);margin-bottom:3px;">' + esc(btn.getAttribute('data-en') || '') + '</div><div>' + fmtOne(btn.getAttribute('data-note') || '') + '</div>';
    pop.classList.add('open');
    var left = Math.min(window.innerWidth - 315, Math.max(10, rect.left));
    var top = rect.bottom + 98 > window.innerHeight ? rect.top - 78 : rect.bottom + 8;
    pop.style.left = left + 'px';
    pop.style.top = Math.max(10, top) + 'px';
    return;
  }
  if (pop && !(e.target && e.target.closest && e.target.closest('#glossPopover'))) {
    pop.classList.remove('open');
  }

  // 2. Internal anchor / cross-chapter link -> arm jump-back snapshot & route cleanly
  var intLink = e.target && e.target.closest ? e.target.closest('a.int-link, a.xlink') : null;
  if (intLink) {
    var href = intLink.getAttribute('href') || '';
    if (href.charAt(0) === '#') {
      e.preventDefault();
      armJumpBack();
      try { history.replaceState(null, '', href); } catch (err) { location.hash = href; }
      v26HandleDeepLink();
    } else if (href && (href.indexOf('.html') >= 0 || href.indexOf('/') >= 0)) {
      saveCrossJumpBack();
    }
    return;
  }

  // 3. Static SVG click (stage, Mode 3 restore thumb, Mode 2 principle recall, SR drawer) -> open centered #lecfigZoom lightbox
  var clickedSvg = e.target && e.target.closest ? e.target.closest('.diagram-box:not(.wg) svg:not(.katex *), .restore-thumb-svg svg:not(.katex *), .principle-recall-svg svg:not(.katex *), .sr-visual-svg svg:not(.katex *)') : null;
  if (clickedSvg && !clickedSvg.closest('#lecfigZoom')) {
    // Do not open lightbox if the restore thumb is currently blurred in blank mode (let peek toggle handle it)
    var blankCol = clickedSvg.closest('.restore-mode-blank .restore-thumb-col:not(.peeked)');
    if (blankCol) return;
    var zoomMeta = v26LookupFigureZoomMeta(clickedSvg);
    openFigureZoom(clickedSvg, zoomMeta.title, zoomMeta.caption, e);
    return;
  }
});

document.addEventListener('keydown', function(e) {
  var tag = (document.activeElement && document.activeElement.tagName) || '';
  var inInput = ['INPUT', 'TEXTAREA', 'SELECT'].indexOf(tag) >= 0;
  if (v26PublicPage()) {
    var overlay = document.querySelector('#lecfigZoom:not([hidden])') ||
      document.querySelector('#searchBackdrop.open') || document.querySelector('.drawer-panel.open');
    if (overlay) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (overlay.id === 'lecfigZoom') closeFigureZoom();
        else if (overlay.id === 'searchBackdrop') closeSearchModal();
        else closeDrawer();
      } else if (e.key === 'Tab') {
        var choices = Array.from(overlay.querySelectorAll('button:enabled,a[href],input:enabled,select:enabled,[tabindex="0"]'))
          .filter(function(el) { return el.tabIndex >= 0 && el.getClientRects().length; });
        var i = choices.indexOf(document.activeElement);
        if (choices.length && (i < 0 || i === (e.shiftKey ? 0 : choices.length - 1))) {
          e.preventDefault();
          choices[e.shiftKey ? choices.length - 1 : 0].focus();
        }
      }
      if (e.key !== 'Enter' && e.key !== ' ') return;
    }
  }

  if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key || '').toLowerCase() === 'a') {
    e.preventDefault();
    if (APP.auditExpandAll) window.__v26AuditRestore();
    else window.__v26AuditExpandAll();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
    e.preventDefault();
    openSearchModal();
    return;
  }
  if (e.key === '/' && !inInput) {
    e.preventDefault();
    openSearchModal();
    return;
  }
  if (e.key === 'Escape') {
    closeSecDropdown();
    closeFigureZoom();
    closeSearchModal();
    closeDrawer();
    return;
  }
  // Keyboard zoom for focused static SVG figures (Enter / Space)
  if ((e.key === 'Enter' || e.key === ' ') && !inInput && document.activeElement &&
      document.activeElement.tagName && String(document.activeElement.tagName).toLowerCase() === 'svg') {
    var focusedSvg = document.activeElement;
    if (focusedSvg.matches && focusedSvg.matches('.diagram-box:not(.wg) svg, .restore-thumb-svg svg, .principle-recall-svg svg, .sr-visual-svg svg') && !focusedSvg.closest('#lecfigZoom')) {
      var blankColK = focusedSvg.closest('.restore-mode-blank .restore-thumb-col:not(.peeked)');
      if (!blankColK) {
        e.preventDefault();
        var zoomMetaK = v26LookupFigureZoomMeta(focusedSvg);
        openFigureZoom(focusedSvg, zoomMetaK.title, zoomMetaK.caption);
        return;
      }
    }
  }
  // Keyboard shortcuts inside Blind Focus Deck (Mode 2)
  if (!inInput && APP.mode === 'training' && APP.deckView === 'deck' && !APP.openDrawerKind) {
    var dk = document.getElementById('blindFocusDeck');
    if (dk) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBlindDeck(-1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepBlindDeck(1);
        return;
      }
      if ((e.key === ' ' || e.key === 'Enter') && tag !== 'BUTTON' && tag !== 'A' && tag !== 'SUMMARY') {
        var key = dk.getAttribute('data-deck-key');
        if (key) {
          e.preventDefault();
          toggleDeckReveal(key);
        }
      }
    }
  }
});

function bindStaticUiControls() {
  Array.prototype.forEach.call(document.querySelectorAll('#modeBar .mode-btn'), function(btn) {
    btn.addEventListener('click', function() {
      switchModeRestoreTab(btn.getAttribute('data-mode'));
    });
  });
  var bToc = document.getElementById('btnOpenToc');
  if (bToc) bToc.addEventListener('click', function() { closeSecDropdown(); openDrawer('toc'); });
  var bSecDrop = document.getElementById('secDropBtn');
  if (bSecDrop) bSecDrop.addEventListener('click', function(e) { e.stopPropagation(); toggleSecDropdown(); });
  var bSearch = document.getElementById('btnOpenSearch');
  if (bSearch) bSearch.addEventListener('click', function() { openSearchModal(''); });
  var bVault = document.getElementById('btnOpenVault');
  if (bVault) bVault.addEventListener('click', function() { openDrawer('vault'); });
  var bSr = document.getElementById('srBtnLabel');
  if (bSr) bSr.addEventListener('click', function() { openDrawer('sr'); });
  var bScaleDown = document.getElementById('btnScaleDown');
  if (bScaleDown) bScaleDown.addEventListener('click', function() { stepReaderScale(-0.05); });
  var bScaleUp = document.getElementById('btnScaleUp');
  if (bScaleUp) bScaleUp.addEventListener('click', function() { stepReaderScale(0.05); });
  var bTheme = document.getElementById('themeBtn');
  if (bTheme) bTheme.addEventListener('click', toggleTheme);
  var bAudit = document.getElementById('btnAuditExpandAll');
  if (bAudit) {
    bAudit.hidden = true;
    bAudit.addEventListener('click', function() {
      if (APP.auditExpandAll) window.__v26AuditRestore();
      else window.__v26AuditExpandAll();
    });
  }
  var bdDrawer = document.getElementById('drawerBackdrop');
  if (bdDrawer) bdDrawer.addEventListener('click', closeDrawer);
  var bdSearch = document.getElementById('searchBackdrop');
  if (bdSearch) bdSearch.addEventListener('click', function(e) { if (e.target === bdSearch) closeSearchModal(); });
  var bCloseSearch = document.getElementById('btnCloseSearch');
  if (bCloseSearch) bCloseSearch.addEventListener('click', closeSearchModal);

  var zoomModal = document.getElementById('lecfigZoom');
  if (zoomModal) zoomModal.addEventListener('click', function(e) { if (e.target === zoomModal) closeFigureZoom(); });
  [['figSmaller', -1], ['figLarger', 1], ['figFit', 0]].forEach(function(pair) {
    var button = document.getElementById(pair[0]);
    if (button) button.addEventListener('click', function() { scaleZoomFigure(pair[1]); });
  });
  window.addEventListener('resize', function() {
    if (zoomModal && !zoomModal.hidden && document.getElementById('figScale')) scaleZoomFigure(0);
  });
  var bCloseZoom = document.getElementById('btnCloseZoom');
  if (bCloseZoom) bCloseZoom.addEventListener('click', closeFigureZoom);

  var bToTop = document.getElementById('toTop');
  if (bToTop) {
    var syncToTop = function() {
      var y = window.scrollY || document.documentElement.scrollTop || 0;
      bToTop.hidden = (y < 220);
    };
    bToTop.addEventListener('click', function() {
      var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    });
    window.addEventListener('scroll', syncToTop, { passive: true });
    syncToTop();
  }

  // Distinguish real user scroll intent from programmatic restore scroll events
  function markUserScrollIntent(ev) {
    if (ev && ev.type === 'keydown') {
      var k = ev.key || '';
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].indexOf(k) < 0) return;
    }
    APP._userScrolledAfterBoot = true;
  }
  window.addEventListener('wheel', markUserScrollIntent, { passive: true });
  window.addEventListener('touchstart', markUserScrollIntent, { passive: true });
  window.addEventListener('touchmove', markUserScrollIntent, { passive: true });
  window.addEventListener('keydown', markUserScrollIntent);

  // rAF-throttled scroll sync for 2/3 hysteresis & per-tab scroll persistence
  window.addEventListener('scroll', function() {
    if (APP._restoringScroll) return;
    if (!APP.scrollRaf) {
      APP.scrollRaf = requestAnimationFrame(function() {
        APP.scrollRaf = 0;
        syncActiveBeatOnScroll();
      });
    }
    if (APP.saveScrollTimer) clearTimeout(APP.saveScrollTimer);
    APP.saveScrollTimer = setTimeout(function() {
      captureCurrentTabScroll();
      saveV26ViewState();
    }, 140);
  }, { passive: true });

  function flushScrollBeforeLeave() {
    if (APP.saveScrollTimer) { clearTimeout(APP.saveScrollTimer); APP.saveScrollTimer = null; }
    captureCurrentTabScroll();
    saveV26ViewState();
  }
  window.addEventListener('pagehide', flushScrollBeforeLeave);
  window.addEventListener('beforeunload', flushScrollBeforeLeave);
  document.addEventListener('visibilitychange', function() {
    if (document.visibilityState === 'hidden') flushScrollBeforeLeave();
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-sq]'), function(chip) {
    chip.addEventListener('click', function() { setSearchQuery(chip.getAttribute('data-sq') || ''); });
  });

  var inp = document.getElementById('globalSearchInput');
  if (inp) {
    inp.addEventListener('compositionstart', function() { APP.searchComposing = true; });
    inp.addEventListener('compositionend', function(e) {
      APP.searchComposing = false;
      if (APP.searchTimer) clearTimeout(APP.searchTimer);
      APP.searchTimer = setTimeout(function() { renderSearchResults(e.target.value, false); }, 55);
    });
    inp.addEventListener('input', function(e) {
      var val = e.target.value;
      if (!val) {
        if (APP.searchTimer) { clearTimeout(APP.searchTimer); APP.searchTimer = null; }
        renderSearchResults('', false);
        return;
      }
      if (APP.searchTimer) clearTimeout(APP.searchTimer);
      var delay = APP.searchComposing ? 210 : 120;
      APP.searchTimer = setTimeout(function() { renderSearchResults(val, false); }, delay);
    });
    var pane = document.getElementById('searchResultsPane');
    if (pane) pane.addEventListener('keydown', function(e) {
      var hit = e.target.closest('.search-hit-card, #searchMore');
      if (!hit || e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        var next = e.key === 'ArrowDown' ? hit.nextElementSibling : (hit.previousElementSibling || inp);
        if (next) next.focus();
      } else if (hit.id !== 'searchMore' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        hit.click();
      }
    });
    inp.addEventListener('keydown', function(e) {
      if (e.isComposing || APP.searchComposing || e.keyCode === 229) return;
      if (e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (APP.searchTimer) { clearTimeout(APP.searchTimer); APP.searchTimer = null; }
        renderSearchResults(inp.value, false);
        var firstCard = document.querySelector('#searchResultsPane .search-hit-card');
        if (firstCard) {
          if (e.key === 'ArrowDown') firstCard.focus();
          else firstCard.click();
        }
      }
    });
  }
}

function v26FlashAndScroll(el) {
  if (!el) return false;
  var det = el.closest ? el.closest('details.presolved-group') : null;
  if (det) det.open = true;
  if (el.classList && el.classList.contains('legacy-anchor')) {
    var parentSec = el.closest ? el.closest('section') : null;
    if (parentSec) el = parentSec;
  }
  snapToElementInstant(el);
  if (el.classList) {
    el.classList.add('jump-flash');
    setTimeout(function() { el.classList.remove('jump-flash'); }, 2400);
  }
  return true;
}

function v26HandleDeepLink() {
  v26ClearSaveScrollTimer();
  var qStr = String(location.search || '');
  var qModeMatch = /[?&]mode=(lecture|training|restore|summary|problems)\b/.exec(qStr);
  var rawHash = '';
  try { rawHash = location.hash && location.hash.length > 1 ? decodeURIComponent(location.hash.slice(1)) : ''; } catch (e) { rawHash = (location.hash || '').slice(1); }

  var nextMode = null;
  var targetIds = [];
  var markSelected = '';

  if (qModeMatch) {
    var qm = qModeMatch[1];
    nextMode = (qm === 'summary' || qm === 'restore') ? 'restore' : ((qm === 'problems' || qm === 'training') ? 'training' : 'lecture');
  }

  if (rawHash === 'summary' || rawHash === 'restore' || rawHash === 'recall') {
    nextMode = 'restore';
  } else if (rawHash === 'training' || rawHash === 'problems') {
    nextMode = 'training';
  } else if (rawHash === 'lecture' || rawHash === 'theory') {
    nextMode = 'lecture';
  } else if (rawHash === 'vault') {
    openDrawer('vault');
    return;
  } else if (rawHash === 'assessments' || /^(?:ox|bogi|essay)-/.test(rawHash)) {
    nextMode = 'training';
    targetIds = [rawHash, 'assessments'];
  } else if (/^(?:tq|q|prob)-/.test(rawHash)) {
    var pid = rawHash.replace(/^(?:tq|q|prob)-/, '');
    nextMode = 'training';
    APP.deckView = 'list';
    markSelected = 'prob-' + pid;
    targetIds = ['prob-' + pid, 'ps-' + pid, 'prac-' + pid];
    var hitProb = ((CH && CH.problems) || []).filter(function(x) { return x && x.id === pid; })[0];
    if (hitProb && hitProb.section) APP.activeSecId = hitProb.section;
  } else if (/^(?:ps|tb)-/.test(rawHash)) {
    var tid = rawHash.replace(/^(?:ps|tb)-/, '');
    nextMode = 'training';
    APP.deckView = 'list';
    markSelected = 'ps-' + tid;
    var allPs = (CH && CH.presolvedTextbook && CH.presolvedTextbook.items) || [];
    for (var pi = 0; pi < allPs.length; pi++) {
      if (allPs[pi] && allPs[pi].id === tid) {
        APP.psFilterSec = 'ALL';
        APP.psQuery = '';
        APP.psLimit = Math.max(APP.psLimit || 12, pi + 4);
        break;
      }
    }
    targetIds = ['ps-' + tid, 'prob-' + tid];
  } else if (/^prac-/.test(rawHash)) {
    nextMode = 'training';
    targetIds = [rawHash];
  } else if (/^trainsec-/.test(rawHash)) {
    nextMode = 'training';
    targetIds = [rawHash];
  } else if (/^(?:formula|fig)-/.test(rawHash)) {
    nextMode = 'lecture';
    targetIds = [rawHash];
  } else if (/^(?:detail|theory)-/.test(rawHash)) {
    var sid = rawHash.replace(/^(?:detail|theory)-/, '');
    nextMode = 'lecture';
    APP.activeSecId = resolveCanonicalSecId(sid);
    targetIds = ['theory-' + sid, 'theory-' + APP.activeSecId, sid];
  } else if (/^sec-/.test(rawHash)) {
    nextMode = 'lecture';
    APP.activeSecId = resolveCanonicalSecId(rawHash);
    targetIds = ['theory-' + rawHash, 'theory-' + APP.activeSecId, rawHash];
  } else if (rawHash) {
    targetIds = [rawHash, 'theory-' + rawHash, 'prob-' + rawHash];
  }

  APP.selectedItemId = markSelected;
  if (nextMode && APP.mode !== nextMode) {
    APP.mode = nextMode;
    saveV26ViewState();
    renderMain();
  } else if (markSelected || nextMode === 'training') {
    saveV26ViewState();
    renderMain();
  }
  if (/^(?:summary|restore|recall|training|problems|lecture|theory)$/.test(rawHash)) {
    syncModeUrlHash(APP.mode);
  }

  for (var i = 0; i < targetIds.length; i++) {
    var el = document.getElementById(targetIds[i]);
    if (el && v26FlashAndScroll(el)) return;
  }
  if (nextMode && !targetIds.length) {
    if (APP.tabScroll && APP.tabScroll[APP.mode]) {
      restoreCurrentTabScroll();
      syncActiveBeatOnScroll();
    } else {
      window.scrollTo(0, 0);
    }
  }
}

function v26IsPageReload() {
  try {
    var navs = performance && performance.getEntriesByType ? performance.getEntriesByType('navigation') : null;
    if (navs && navs.length && navs[0].type === 'reload') return true;
    if (performance && performance.navigation && performance.navigation.type === 1) return true;
  } catch (e) {}
  return false;
}

function v26RestoreScrollWithSettle() {
  if (!(APP.tabScroll && APP.tabScroll[APP.mode])) return;
  APP._userScrolledAfterBoot = false;
  var settleGen = (APP._settleGen = (APP._settleGen || 0) + 1);
  function doSnap() {
    if (APP._userScrolledAfterBoot || APP._settleGen !== settleGen) return;
    APP._restoringScroll = true;
    try {
      restoreCurrentTabScroll();
      syncActiveBeatOnScroll();
    } finally {
      requestAnimationFrame(function() {
        if (APP._settleGen === settleGen) APP._restoringScroll = false;
      });
    }
  }
  doSnap();
  requestAnimationFrame(function() {
    doSnap();
    setTimeout(doSnap, 120);
  });
  if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
    document.fonts.ready.then(function() {
      requestAnimationFrame(doSnap);
    });
  }
}

window.addEventListener('hashchange', function() {
  v26HandleDeepLink();
});

window.addEventListener('DOMContentLoaded', function() {
  applySavedTheme();
  applyReaderScale(APP.readerScale || 1);
  bindStaticUiControls();
  updateTopbarHeightVar();
  renderMain();
  restoreOpenDetailsKeys();
  hydrateAllDrawers();
  var didCrossRestore = consumeCrossJumpRestore();
  checkSessionReturnCrumb();
  withChapterMarks();
  startQuietReloadWatcher();
  if (/[?&]__audit=1\b/.test(location.search || '')) {
    window.__v26AuditExpandAll();
    return;
  }
  if (didCrossRestore) return;
  var isReload = v26IsPageReload();
  var hasSavedScroll = !!(_INIT_VIEW && _INIT_VIEW.tabScroll && _INIT_VIEW.tabScroll[APP.mode]);
  if (isReload && hasSavedScroll) {
    v26RestoreScrollWithSettle();
  } else if ((location.hash && location.hash.length > 1) || /[?&]mode=/.test(location.search || '')) {
    v26HandleDeepLink();
  } else if (hasSavedScroll) {
    v26RestoreScrollWithSettle();
  }
});
