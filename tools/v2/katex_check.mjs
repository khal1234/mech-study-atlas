// 뽑은 수식 목록(extract_math.py 출력)을 KaTeX 로 전부 파싱해 오류 난 것만 모은다 — V2 전환 조건 「파싱 오류 0」의 자.
//   node tools/v2/katex_check.mjs <입력 json> <출력 json> [--normalized]
// 재는 것: katex.renderToString(throwOnError) 이 던지는 ParseError. 매크로는 mathc 와 같은 표(아래 MACROS)를 쓴다.
// 못 보는 것: 렌더는 되지만 모양이 다른 것(글자 겹침 · 크기) — 그건 브라우저 스캔(audit_zip_browser)이 잰다.
import fs from 'node:fs';
import katex from 'katex';

const [, , inp, outp] = process.argv;
const rows = JSON.parse(fs.readFileSync(inp, 'utf8'));
const macros = JSON.parse(fs.readFileSync(new URL('./macros.json', import.meta.url), 'utf8'));
const errs = [];
let ok = 0;
// 빈칸 자리표(`___@BLANK_1___`)는 뷰어 v2KaTeX 가 그리기 전에 바꾸는 꼴과 똑같이 바꿔서 잰다.
const BLANK = /___@?BLANK_(\d+)___/g;
for (const [tex, where, count] of rows) {
  try {
    katex.renderToString(tex.replace(BLANK, '\\htmlClass{v2blank}{\\square}'),{ throwOnError: true, strict: 'ignore', trust: true, macros: { ...macros } });
    ok++;
  } catch (e) {
    errs.push({ tex, where, count, msg: String(e.message || e).slice(0, 200) });
  }
}
fs.writeFileSync(outp, JSON.stringify(errs, null, 0));
const total = rows.reduce((a, r) => a + r[2], 0);
const bad = errs.reduce((a, r) => a + r.count, 0);
console.log(`서로 다른 수식 ${rows.length} 중 오류 ${errs.length} (출현 기준 ${bad}/${total})`);
