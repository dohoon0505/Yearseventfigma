/* ============================================================
   build-legal.mjs — 이용약관 · 개인정보 처리방침 전문을 앱 데이터로 옮긴다.
   실행:  node tools/build-legal.mjs          (두 파일의 '만든 칸'을 다시 쓴다)
          node tools/build-legal.mjs --check  (다시 쓰지 않고, 지금 파일과 다르면 exit 1)

   원본(정본)은 docs/legal 의 초안 md 다 — 앱은 그 글을 **한 글자도 고치지 않고** 옮긴다(2026-11-12 사용자 결정 · K-03 이식).
     docs/legal/tos-draft-v0.3.md      → js/data/terms.js          의 TERMS_DOC
     docs/legal/privacy-draft-v0.3.md  → js/data/privacy-policy.js 의 PRIVACY_POLICY_DOC
   md 를 고쳤으면 이 도구를 다시 돌린다. 두 js 파일은 머리 주석 · 판(TERMS_VERSION) · 요약(TERMS_SUMMARY)을 손으로 쓰고,
   '@generated' 두 줄 사이만 이 도구가 쓴다(그 사이를 손으로 고치면 다음에 돌릴 때 덮인다).

   옮기는 것 / 버리는 것:
   - 조(`## 제N조 제목`)의 항(①②…) · 호(`1.`) · 목록(`- ` = dash · `· ` = dot · 들여 쓴 `  · ` = sub · 맨 글 줄 = tx)만 옮긴다.
     목록 칸 모양: { k: "num", n, text } · { k: "dash" | "dot" | "tx", text } · { k: "sub", text } — sub 는 위 줄에 딸린 줄이고 text 에
     표지 '· ' 를 남기지 않는다(화면이 표시 칸에 '·' 를 그린다 · 2026-11-28 — 예전엔 '· ' 를 글에 남긴 tx 로 두어 딸린 줄이 부모 글보다
     왼쪽에 섰다). 지금 sub 는 처리방침에만 있다(약관 md · 얼린 지난 판에는 없다).
   - `>` 로 시작하는 칸(근거 · 법 · 정할 것 · 작성 메모)과 '(검토자에게)' 문단, 머리의 검토용 안내, '## 남은 물음' 은 버린다.
   - 대괄호 표지('[서버 계획 — 출시 때 확인]' · '[회사 정보 — 게시본에서 채움: 상호]' 등)는 글자 그대로 둔다 — 회사 정보 자리는
     화면이 사이트 정보 칸과 같은 출처(data/site-info.js)로 채운다(util/legal-doc.js · fillCompany).
   - 세 칸 표는 TABLES 에 적은 항만이다. md 글은 그대로이고, 그 항의 머리 줄과 '- ' 줄을 표로 옮긴다. 줄 꼴은 둘이다.
     · form "dash"(옛 처리방침 제5조 ② 사람별 처리 근거 — 시안 K-03 이 표로 그린 곳 · 2026-11-28 재구성으로 지금 md 에는 이 꼴이 없다): '(가 — 나 — 다)' 머리 줄 + '- 가 — 나 — 다' 줄
       (md 의 ' — ' 는 칸 문법이라 화면에 남지 않는다 · 셋째 칸 안의 ' — ' 는 칸 글자로 화면에 보이니 정본에 쓰지 않는다 — 2026-11-15
       화면 글 규칙).
     · form "colon"(처리방침 제4조 ② 처리 근거 · 제14조 ② 알림 · 제5조 ③ · ④ 보유 기간 · 제8조 ② 위탁 — 2026-11-28 재구성 뒤 번호 · 같은 날 목록에서 표로 · 2026-11-16 L5 를 다시
       열었다 · 사용자 지시 '…디자인을 참고하여 … 디자인 수정' · 참고 사이트는 보유 기간 · 위탁을 표로 둔다): '(가: 나 / 다)' 머리 줄 +
       '- 가: 나 / 다' 줄을 첫 ': ' 와 그 뒤 첫 ' / ' 에서 세 칸으로 자른다(셋째 칸 안의 ' / ' · ': ' 는 칸 글자로 남는다). ' / ' 가 없는
       줄('가: 다')은 둘째 칸을 비우고 셋째 칸에 둔다 — 예전 제7조 ③(지금 제5조 ③ — 재구성 뒤 글은 모든 줄에 ' / ' 가 있다) '알림 발송 기록 전체 …: 발송한 날부터 5년' 한 줄이고, 둘째 칸(이용 목적)
       에 해당하는 말은 그 줄의 딸린 줄('· 목적: …')이 한다. 머리 줄에는 ' / ' 가 꼭 있어야 한다(없으면 멈춘다).
     표 데이터: p.table = { head: [3], rows: [[3]], notes: { 행 번호(0부터): [딸린 줄 글] }, cols?: [%, %, %] }. 딸린 줄(들여 쓴 '  · ')은
     그 행의 notes 로 간다(화면은 그 행 바로 아래 한 칸짜리 보충 행). 머리 줄 **앞**의 줄은 p.items 에 남고, 표 줄이 끝난 **뒤**의 줄은
     p.after 에 둔다(없으면 칸을 만들지 않는다). cols 는 TABLES 에 적은 칸 폭(합 100) — 없으면 화면이 제5조 ② 전용 폭을 쓴다.
   - 굵게 보일 중요 내용(약관 머리 '【화면에서 굵게 보일 중요 내용】' 목록 — 순서가 곧 '중요 ①~⑦' 번호)은 그 항에 imp 번호로 붙인다.
   ============================================================ */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = process.argv.includes("--check");
const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
const BEGIN = "/* @generated:begin — tools/build-legal.mjs 가 쓴다. 손으로 고치지 말 것(다시 돌리면 덮인다). */";
const END = "/* @generated:end */";

/** 표로 옮기는 항 — { doc, art, para, form?: "dash"(기본) | "colon", cols?: [%, %, %] }
 *  2026-11-28 처리방침 조 순서 재구성(옛 제5조 ② → 제4조 ② · 옛 제6조 ② → 제14조 ② · 옛 제7조 ③ ④ → 제5조 ③ ④ · 옛 제10조 ② → 제8조 ②) ·
 *  제4조 ② 처리 근거도 colon 꼴이 됐다(옛 dash 꼴 '(가 — 나 — 다)' 는 지금 md 에 없다 — form "dash" 는 코드만 남는다).
 *  cols(칸 폭 %, 합 100)는 칸 글 길이로 정했다 — 처리 근거는 근거 칸이 길다 · 알림 이름은 길고 받는 사람은 짧다 · 보유 기간 두 표는 같은 폭(한 조 안에서 같은 모양) ·
 *  위탁 업체 이름은 짧고 전달하는 정보가 길다. */
const TABLES = [
  { doc: "privacy", art: 4, para: "②", form: "colon", cols: [26, 24, 50] },
  { doc: "privacy", art: 14, para: "②", form: "colon", cols: [28, 26, 46] },
  { doc: "privacy", art: 5, para: "③", form: "colon", cols: [36, 30, 34] },
  { doc: "privacy", art: 5, para: "④", form: "colon", cols: [36, 30, 34] },
  { doc: "privacy", art: 8, para: "②", form: "colon", cols: [16, 26, 58] },
];

const read = (rel) => readFileSync(join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");
const fail = (msg) => { console.error(`build-legal: ${msg}`); process.exit(1); };

/* "2026년 10월 31일" → "2026-10-31" */
function isoOf(text) {
  const m = /(\d{4})년 (\d{1,2})월 (\d{1,2})일/.exec(text);
  if (!m) return "";
  return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
}

/** md 를 '## ' 머리 단위로 자른다 → [{ head, lines }] (첫 칸은 head "" = 머리말 앞부분) */
function sections(md) {
  const out = [{ head: "", lines: [] }];
  for (const line of md.split("\n")) {
    if (line.startsWith("## ")) out.push({ head: line.slice(3).trim(), lines: [] });
    else out[out.length - 1].lines.push(line);
  }
  return out;
}

/** 빈 줄로 가른 덩어리(근거 칸 `>` 줄은 버린다) — 줄 끝 공백(md 줄바꿈 표시)은 지우고 앞 들여쓰기는 남긴다. */
function blocks(lines) {
  const out = [];
  let cur = [];
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    if (line.startsWith(">")) { if (cur.length) { out.push(cur); cur = []; } continue; }
    if (!line.trim()) { if (cur.length) { out.push(cur); cur = []; } continue; }
    cur.push(line);
  }
  if (cur.length) out.push(cur);
  return out;
}

/** 한 줄 → 목록 칸 { k, n?, text } */
function itemOf(line) {
  let m;
  if ((m = /^(\d+)\. (.+)$/.exec(line))) return { k: "num", n: m[1], text: m[2].trim() };
  if ((m = /^- (.+)$/.exec(line))) return { k: "dash", text: m[1].trim() };
  if ((m = /^· (.+)$/.exec(line))) return { k: "dot", text: m[1].trim() };
  /* 들여 쓴 '  · ' 는 위 줄에 딸린 줄이다(sub) — 표지 '· ' 는 글에서 뗀다(화면이 표시 칸에 그린다 · 표에서는 그 행의 notes). */
  if ((m = /^\s+· (.+)$/.exec(line))) return { k: "sub", text: m[1].trim() };
  return { k: "tx", text: line.trim() };
}

/** 한 줄 → 세 칸. form "dash" = ' — ' 로 셋 이상(셋째 칸 안의 ' — ' 는 칸 글자) · form "colon" = 첫 ': ' 와 그 뒤 첫 ' / '.
 *  colon 꼴에서 ' / ' 가 없으면 head(머리 줄)는 null, 줄은 [가, "", 다](둘째 칸을 비운다 — 머리 주석). 읽지 못하면 null. */
function cellsOf(text, form, head = false) {
  if (form === "colon") {
    const c = text.indexOf(": ");
    if (c <= 0) return null;
    const a = text.slice(0, c).trim();
    const rest = text.slice(c + 2).trim();
    const s = rest.indexOf(" / ");
    if (s < 0) return head || !rest ? null : [a, "", rest];
    const b = rest.slice(0, s).trim();
    const d = rest.slice(s + 3).trim();
    return a && b && d ? [a, b, d] : null;
  }
  const parts = text.split(" — ");
  if (parts.length < 3 || (head && parts.length !== 3)) return null;
  return [parts[0], parts[1], parts.slice(2).join(" — ")]; // 셋째 칸 안에 ' — ' 가 있으면 칸 글자로 남긴다(화면에 보인다 — 2026-11-15 부터 정본에는 없다 · 화면 글 규칙)
}

/** 항의 목록 줄 → { pre, table: { head, rows, notes }, after } | null
 *  머리 줄(form 꼴의 '( … )' 맨 글 줄) 뒤로 이어지는 '- ' 줄이 행, 그 행 바로 뒤 딸린 줄(sub)은 그 행의 notes 다.
 *  머리 줄 앞의 줄은 pre(그대로 목록), 행이 끝난 뒤의 줄은 after(그대로 목록 — 표 아래에 그린다). 머리 줄이 없거나 행이 없으면 null. */
function tableOf(items, form = "dash") {
  const isHead = (it) => it.k === "tx" && /^\(.+\)$/.test(it.text) && !!cellsOf(it.text.slice(1, -1), form, true);
  const at = items.findIndex(isHead);
  if (at < 0) return null;
  const head = cellsOf(items[at].text.slice(1, -1), form, true);
  const rows = [];
  const notes = {};
  let i = at + 1;
  for (; i < items.length; i++) {
    const it = items[i];
    if (it.k === "dash") {
      const cells = cellsOf(it.text, form);
      if (!cells) return null;
      rows.push(cells);
    } else if (it.k === "sub") {
      if (!rows.length) return null;          // 머리 줄 바로 뒤 딸린 줄 — 딸릴 행이 없다
      (notes[rows.length - 1] = notes[rows.length - 1] || []).push(it.text);
    } else break;                               // 행이 끝났다 — 나머지는 표 아래 줄(after)
  }
  if (!rows.length) return null;
  return { pre: items.slice(0, at), table: { head, rows, notes }, after: items.slice(i) };
}

/** 조 하나의 본문 덩어리 → 항 목록 */
function parasOf(lines, where, doc, no) {
  const paras = [];
  let cur = null;
  for (const b of blocks(lines)) {
    if (/^\(검토자에게/.test(b[0])) continue;
    const first = b[0];
    const circ = CIRCLED.includes(first[0]) && first[1] === " ";
    if (circ) {
      cur = { n: first[0], text: first.slice(2).trim(), imp: 0, items: [] };
      paras.push(cur);
      b.slice(1).forEach((l) => cur.items.push(itemOf(l)));
      continue;
    }
    if (!cur) {
      /* 항 번호가 없는 조(약관 제10조 — 한 항뿐이라 번호를 달지 않았다) */
      cur = { n: "", text: first.trim(), imp: 0, items: [] };
      paras.push(cur);
      b.slice(1).forEach((l) => cur.items.push(itemOf(l)));
      continue;
    }
    b.forEach((l) => cur.items.push(itemOf(l)));
  }
  for (const p of paras) {
    const spec = TABLES.find((x) => x.doc === doc && x.art === no && x.para === p.n);
    if (spec) {
      const form = spec.form || "dash";
      const t = tableOf(p.items, form);
      if (!t) {
        fail(`${where} ${p.n}: 표로 옮길 항인데 ${form === "colon" ? "'(가: 나 / 다)' 머리 줄과 '- 가: 나 / 다'" : "'(가 — 나 — 다)' 머리 줄과 '- 가 — 나 — 다'"} 줄들을 읽지 못했다`);
      }
      if (spec.cols && (spec.cols.length !== 3 || spec.cols.reduce((s, c) => s + c, 0) !== 100)) fail(`${where} ${p.n}: 표 칸 폭(cols)은 셋이고 합이 100 이어야 한다`);
      /* form dash(딸린 줄 없음 — 옛 제5조 ②)는 예전 모양 그대로 { head, rows } — colon 표는 늘 notes 를 · cols 는 적은 표에만 */
      p.table = { head: t.table.head, rows: t.table.rows };
      if (form === "colon" || Object.keys(t.table.notes).length) p.table.notes = t.table.notes;
      if (spec.cols) p.table.cols = spec.cols.slice();
      p.items = t.pre;
      if (t.after.length) p.after = t.after;
    }
    const texts = [
      p.text,
      ...p.items.map((it) => it.text),
      ...(p.table ? [...p.table.head, ...p.table.rows.flat(), ...Object.values(p.table.notes || {}).flat()] : []),
      ...(p.after || []).map((it) => it.text),
    ];
    if (texts.some((t) => /[*`]/.test(t))) fail(`${where} ${p.n}: md 꾸밈 글자(* \`)가 남았다 — 글을 확인할 것`);
  }
  return paras;
}

/** TABLES 에 적은 항이 모두 표가 됐는지 — md 에서 조 · 항 번호가 바뀌면 그 항이 조용히 목록으로 남지 않게 멈춘다 */
function checkTables(doc, articles, where) {
  for (const x of TABLES.filter((t) => t.doc === doc)) {
    const a = articles.find((y) => y.no === x.art);
    const p = a && a.paras.find((y) => y.n === x.para);
    if (!p || !p.table) fail(`${where} 제${x.art}조 ${x.para}: 표로 옮길 항(TABLES)을 찾지 못했다 — md 의 조 · 항 번호를 확인할 것`);
  }
}

function articlesOf(secs, where, doc) {
  return secs
    .map((s) => {
      const m = /^제(\d+)조 (.+)$/.exec(s.head);
      if (!m) return null;
      const no = Number(m[1]);
      const title = m[2].trim();
      const deleted = title === "(삭제)";
      return { no, title, deleted, paras: deleted ? [] : parasOf(s.lines, `${where} 제${no}조`, doc, no) };
    })
    .filter(Boolean);
}

/* ── 이용약관 ─────────────────────────────────────────────── */
function buildTerms() {
  const md = read("docs/legal/tos-draft-v0.3.md");
  const secs = sections(md);
  const headLines = secs[0].lines;
  /* 【짜임】 — 장 */
  const chapters = [];
  for (const l of headLines) {
    const m = /^- 제(\d+)장 (.+?)\(제(\d+)~(\d+)조/.exec(l);
    if (m) chapters.push({ no: Number(m[1]), title: m[2].trim(), from: Number(m[3]), to: Number(m[4]) });
  }
  if (chapters.length !== 7) fail(`약관 장이 ${chapters.length}개 — 【짜임】 줄을 확인할 것`);
  const articles = articlesOf(secs, "약관", "terms");
  checkTables("terms", articles, "약관");
  articles.forEach((a) => { a.ch = (chapters.find((c) => a.no >= c.from && a.no <= c.to) || {}).no || 0; });
  /* 【화면에서 굵게 보일 중요 내용】 — 순서 = 중요 번호 */
  const s = headLines.findIndex((l) => l.startsWith("【화면에서 굵게 보일 중요 내용】"));
  if (s < 0) fail("약관 머리에 【화면에서 굵게 보일 중요 내용】 이 없다");
  let impNo = 0;
  for (let i = s + 1; i < headLines.length && headLines[i].startsWith("- "); i++) {
    const m = /^- 제(\d+)조 (.+?)\(/.exec(headLines[i]);
    if (!m) fail(`중요 내용 줄을 읽지 못했다: ${headLines[i]}`);
    impNo += 1;
    const art = articles.find((a) => a.no === Number(m[1]));
    const hangs = [...m[2].matchAll(/제(\d+)항/g)].map((x) => CIRCLED[Number(x[1]) - 1]);
    if (!art || !hangs.length) fail(`중요 내용 줄의 조·항을 찾지 못했다: ${headLines[i]}`);
    for (const h of hangs) {
      const p = art.paras.find((x) => x.n === h);
      if (!p) fail(`제${art.no}조 ${h} 이 없다(중요 내용)`);
      p.imp = impNo;
    }
  }
  if (impNo !== 7) fail(`중요 내용이 ${impNo}가지 — 7가지여야 한다`);
  /* 부칙 */
  const bu = secs.find((x) => x.head === "부칙");
  const buchik = blocks(bu.lines).filter((b) => !/^\(검토자에게/.test(b[0])).map((b) => b.join(" ").trim());
  const effective = isoOf(buchik.find((l) => /시행한다/.test(l)) || "");
  if (!effective) fail("약관 부칙에서 시행일을 읽지 못했다");
  return { source: "docs/legal/tos-draft-v0.3.md", effective, chapters, articles, buchik };
}

/* ── 개인정보 처리방침 ─────────────────────────────────────── */
function buildPolicy() {
  const md = read("docs/legal/privacy-draft-v0.3.md");
  const secs = sections(md);
  const headLines = secs[0].lines;
  const s = headLines.findIndex((l) => l.startsWith("【처리방침 머리말 — 게시할 글】"));
  if (s < 0) fail("처리방침에 【처리방침 머리말 — 게시할 글】 이 없다");
  const preface = [];
  for (let i = s + 1; i < headLines.length; i++) {
    const l = headLines[i].trim();
    if (!l) { if (preface.length) break; continue; }
    if (l.startsWith("【")) break;
    preface.push(l);
  }
  const articles = articlesOf(secs, "처리방침", "privacy");
  checkTables("privacy", articles, "처리방침");
  const bu = secs.find((x) => x.head === "부칙");
  const buchik = blocks(bu.lines).map((b) => b.join(" ").trim());
  const effective = isoOf(buchik.find((l) => /시행합니다/.test(l)) || "");
  if (!effective) fail("처리방침 부칙에서 시행일을 읽지 못했다");
  return { source: "docs/legal/privacy-draft-v0.3.md", effective, preface, articles, buchik };
}

/* ── 쓰기 — 조 하나가 한 줄(바뀐 조만 diff 에 보이게) ───────── */
const j = (v) => JSON.stringify(v);
function emit(name, doc) {
  const keys = Object.keys(doc);
  const lines = [`export const ${name} = Object.freeze({`];
  for (const k of keys) {
    if (Array.isArray(doc[k]) && (k === "articles" || k === "chapters" || k === "buchik" || k === "preface")) {
      lines.push(`  ${k}: [`);
      doc[k].forEach((x) => lines.push(`    ${j(x)},`));
      lines.push("  ],");
    } else lines.push(`  ${k}: ${j(doc[k])},`);
  }
  lines.push("});");
  return lines.join("\n");
}

function put(rel, body) {
  const path = join(ROOT, rel);
  const src = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  const a = src.indexOf(BEGIN);
  const b = src.indexOf(END);
  if (a < 0 || b < a) fail(`${rel} 에 @generated 두 줄이 없다`);
  const next = `${src.slice(0, a)}${BEGIN}\n${body}\n${src.slice(b)}`;
  if (CHECK) {
    if (next !== src) { console.error(`build-legal: ${rel} 이 md 와 다르다 — node tools/build-legal.mjs 를 돌릴 것`); return false; }
    return true;
  }
  if (next !== src) writeFileSync(path, next);
  console.log(`${rel}: ${next === src ? "그대로" : "다시 씀"}`);
  return true;
}

const terms = buildTerms();
const policy = buildPolicy();
const ok = [
  put("js/data/terms.js", emit("TERMS_DOC", terms)),
  put("js/data/privacy-policy.js", emit("PRIVACY_POLICY_DOC", policy)),
].every(Boolean);
const len = (xs) => xs.reduce((u, x) => u + x.length, 0);
const n = (d) => d.articles.reduce((s, a) => s + a.paras.reduce((t, p) => t + p.text.length
  + len((p.items || []).map((it) => it.text)) + len((p.after || []).map((it) => it.text))
  + (p.table ? len([...p.table.head, ...p.table.rows.flat(), ...Object.values(p.table.notes || {}).flat()]) : 0), 0), 0);
console.log(`약관 ${terms.articles.length}개 조 · ${n(terms).toLocaleString()}자 · 처리방침 ${policy.articles.length}개 조 · ${n(policy).toLocaleString()}자`);
if (!ok) process.exit(1);
