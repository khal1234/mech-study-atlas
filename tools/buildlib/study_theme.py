"""본문 팔레트를 학습 화면과 독립 문서에 내장. 전달한 HTML만 검사하며 --write 때만 테마 블록을 갱신한다."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import tempfile

STYLE_V26 = Path(__file__).resolve().parents[2] / "site/template/src_v26/v26.css"
STYLE_LEGACY = Path(__file__).resolve().parents[2] / "site/template/src/style.css"
STYLE = STYLE_V26 if STYLE_V26.is_file() else STYLE_LEGACY
START = "<!--study-theme:start-->"
END = "<!--study-theme:end-->"
KEYS = "paper paper-raised ink sub blue blue-soft copper copper-soft line line-strong warn warn-soft answer answer-soft code-bg".split()


def _extract_palette_block(css, dark=False):
    for sel_raw, body in re.findall(r"([^{}@]+)\{([^{}]+)\}", css):
        selectors = [re.sub(r"\s+", " ", s).strip() for s in sel_raw.split(",")]
        if dark:
            if any(s in (':root[data-theme="dark"]', 'html:root[data-theme="dark"]') for s in selectors):
                return body
        else:
            if any(s in (":root", "html:root") for s in selectors):
                return body
    return ""


def colors(css):
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    result = {}
    for mode, is_dark in (("light", False), ("dark", True)):
        body = _extract_palette_block(css, dark=is_dark)
        values = dict(re.findall(r"--([\w-]+)\s*:\s*(#[a-fA-F0-9]{3,8})\s*;", body))
        if "code-bg" not in values and "paper-alt" in values:
            values["code-bg"] = values["paper-alt"]
        missing = set(KEYS) - values.keys()
        if missing:
            raise ValueError("본문 테마 색 누락: " + str(sorted(missing)))
        result[mode] = "".join("--%s:%s;" % (k, values[k]) for k in KEYS)
    return result


CSS = """
html[data-study-theme] body{
 --ink:inherit;--line:inherit;--bg:var(--paper);--panel:var(--paper-raised);--accent:var(--copper);--muted:var(--sub);
 color:var(--ink);background-color:var(--paper)}
html[data-study-theme] #studyTheme{
 width:auto;max-width:100%;height:auto;min-height:2em;padding:.28em .55em;
 font:inherit;font-size:var(--fs-small, .875rem);font-weight:600;line-height:1.3;
 background:var(--paper-raised);color:var(--ink);border:1px solid var(--line);
 border-radius:.5em;letter-spacing:normal;vertical-align:middle;cursor:pointer}
#studyTheme:focus-visible{outline:2px solid var(--copper);outline-offset:2px}
#studyTheme.jr-side{float:right;margin:0 0 .5em .6em}
#studyTheme.jr-inline{margin-left:.7em}
@media print{#studyTheme{display:none}}
html[data-study-theme] .doc :is(#start,.quizbox,.item,.theory,.ans,.th table,.th td,.q,.qt,.at){color:var(--ink)}
html[data-study-theme] .doc :is(.routes>div,.quizbox article,.item,.theory,.ans,.th table,.th td,.fbar){
 background-color:var(--paper);border-color:var(--line)}
html[data-study-theme] .doc :is(details,.th th,.fbar button,.quizbox article button){
 background-color:var(--paper-raised);border-color:var(--line);color:var(--ink)}
html[data-study-theme] .doc :is(.routes b,#start small,.theory b.k,.theory h4,.q h2,details>summary,.q>details>summary,details.ch-fold>summary,details.sec-fold>summary){
 color:var(--copper)}
html[data-study-theme] .doc :is(.note,.cap,.why,.hw,.th h3,.field-caption){color:var(--sub)}
html[data-study-theme] .doc :is(.routes button,.fbar [data-go],.fbar button:hover,.fbar button.on,.tag){
 background-color:var(--copper-soft);color:var(--copper);border-color:var(--copper)}
html[data-study-theme] .doc :is(.pit,.pit b.pt,.quizbox button.wrong){background-color:var(--warn-soft);color:var(--warn)}
html[data-study-theme] .doc .quizbox button.right{background-color:var(--answer-soft);color:var(--answer)}
html[data-study-theme] .doc .theory{border-left-color:var(--copper)}
html[data-study-theme] .doc :is(.ch-fold>summary,.memo,.th .theory .narrow-data .field-caption){
 background-color:var(--blue-soft);color:var(--blue)}
html[data-study-theme] .doc p.memo[style]{background-color:var(--blue-soft)!important;border-left-color:var(--copper)!important}
html[data-study-theme] .doc details>summary::before{color:var(--copper)}
html[data-study-theme] .doc figure.vis{background-color:var(--paper-raised);border-color:var(--line)}
html[data-study-theme] .doc figure.vis>svg{background-color:white}
html[data-study-theme="dark"] :is(.navbtn.primary,.kf-btn.on,.kf-sets .exam-set-btn.on,.redo-n,#jumpBack:hover){color:var(--paper)}
html[data-study-theme="dark"] body:has(#charge,#discharge) :is(button:hover,button[aria-pressed="true"]){color:var(--paper)}
"""
JS = """
(function(){
 var key='jeongri:theme:v1', root=document.documentElement, media=matchMedia('(prefers-color-scheme: dark)');
 var control, choice='auto';
 function read(){
   try {var value=localStorage.getItem(key);return value==='dark'||value==='light'?value:'auto';}
   catch(e){return choice;}
 }
 function show(value){
   choice=value;
   var mode=value==='auto'?(media.matches?'dark':'light'):value;
   root.dataset.studyTheme=mode;root.dataset.theme=mode;
   if(control){
     if(control.tagName==='BUTTON') control.textContent=mode==='dark'?'라이트 모드':'다크 모드';
     else control.value=value;
   }
 }
 function refresh(){show(read());}
 refresh();
 window.addEventListener('storage',function(e){if(!e.key||e.key===key)refresh();});
 window.addEventListener('pageshow',refresh);
 if(media.addEventListener)media.addEventListener('change',function(){show(choice);});
 document.addEventListener('DOMContentLoaded',function(){
   if(window.self!==window.top)return;
   var existing=document.getElementById('studyTheme');
   if(existing){
     if(existing.tagName==='BUTTON'){
       control=existing;
       show(read());
       existing.addEventListener('click',function(){
         var next=root.dataset.studyTheme==='dark'?'light':'dark';
         show(next);
         try{localStorage.setItem(key,next);}catch(e){}
       });
     }
     return;
   }
   var host=document.querySelector('.app-layout .eyebrow');
   var first=document.querySelector('.home-title,.sr-title,#start h1,.doc h1,h1');
   control=document.createElement('select');control.id='studyTheme';
   control.setAttribute('aria-label','화면 테마');
   [['auto','기기 설정'],['light','밝게'],['dark','어둡게']].forEach(function(pair){
     control.add(new Option(pair[1],pair[0]));
   });
   control.value=choice;
   control.addEventListener('change',function(){
     show(control.value);
     try{localStorage.setItem(key,choice);}catch(e){control.title='저장할 수 없어 이 화면에만 적용됩니다';}
   });
   control.className=host?'jr-inline':'jr-side';
   if(host)host.appendChild(control);
   else if(first)first.parentNode.insertBefore(control,first);
   else (document.querySelector('.doc')||document.body).prepend(control);
 });
})();
"""


def block():
    palette = colors(STYLE.read_text(encoding="utf-8"))
    rules = "".join('html:root[data-study-theme="%s"]{color-scheme:%s;%s}' % (mode, mode, values)
                    for mode, values in palette.items())
    return (START + '<style id="studyPalette">' + rules + CSS + '</style>'
            + '<script id="studyThemeInit">' + JS + '</script>' + END)


def original(text):
    if START not in text and END not in text:
        return text
    if text.count(START) != 1 or text.count(END) != 1 or text.index(START) > text.index(END):
        raise ValueError("테마 경계 손상")
    start, tail = text.split(START)
    inside, rest = tail.split(END)
    if not re.fullmatch(r'<style id="studyPalette">(?:(?!</style>).)*</style><script id="studyThemeInit">(?:(?!</script>).)*</script>', inside, re.S):
        raise ValueError("테마 외 내용 확인 필요")
    return start + rest


HEAD_SLOT = "{{STUDY_THEME_HEAD}}"


def apply_theme(text):
    source = original(text)
    has_slot = HEAD_SLOT in source
    title = re.search(r"</title\s*>", source, re.I)
    if not title or title.end() > 4096:
        raise ValueError("머리말 title 확인 필요")
    theme = block()
    head_slice = source[:source.index(HEAD_SLOT)] if has_slot else source[:title.start()]
    if 'data-fixed-theme="light"' in head_slice:
        palette = colors(STYLE.read_text(encoding="utf-8"))["light"]
        theme = (START + '<style id="studyPalette">:root{color-scheme:light;' + palette
                 + '}' + CSS + '</style><script id="studyThemeInit"></script>' + END)
    if has_slot:
        return source.replace(HEAD_SLOT, theme, 1)
    return source[:title.end()] + theme + source[title.end():]


def update(path, write=False):
    if path.is_symlink() or path.suffix.lower() != ".html":
        raise ValueError(str(path))
    raw = path.read_bytes()
    source = raw.decode("utf-8")
    output = apply_theme(source)
    if original(output) != original(source) or apply_theme(output) != output:
        raise ValueError("테마 바깥 변경")
    changed = output != source
    return changed, hashlib.sha256(original(source).encode()).hexdigest()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="HTML 테마 블록 일관성 검사 (읽기 전용)")
    parser.add_argument("pages", type=Path, nargs="+")
    args = parser.parse_args()
    pending = 0
    for page in args.pages:
        changed, digest = update(page, write=False)
        pending += int(changed)
        print("미반영" if changed else "일치", page, digest)
    raise SystemExit(int(bool(pending)))
