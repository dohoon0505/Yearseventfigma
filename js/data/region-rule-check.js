/* ============================================================
   region-rule-check.js — 지역 규칙 **경고 판정**(시안 X-3 '지역별 반입설정' · design-X03-warns) · import 0 순수 함수.

   경고는 **알리기만 하고 저장을 막지 않는다**(막는 검사는 data/region-rules.js regionRuleCheck). 재료는 모두 인자로 받는다 —
   규칙 목록 · 판정 함수(intake-rules evaluateRules) · 카탈로그 · 포털 상품 · 시·도 표기 · 시·군·구 이름 표(kr-districts).
   화면은 이 모듈을 직접 부르지 않고 data/region-rules.js 가 재료를 채워 부른다(regionRuleCheck · regionRuleToggleInfo · regionRuleRemoveInfo).

   경고 일곱 가지(kind):
     aliasGap   시도 별칭 표기 빠짐 — 그 시·도의 주소 표기 가운데 **어느 별칭도 들어 있지 않은 표기**가 있을 때만(실제로 피해 가는 경우).
                맞추기는 '주소 글자에 들어 있으면' 이라 '강원' 은 '강원도' · '강원특별자치도' 주소에 이미 맞는다 → 서지 않는다.
                '전남' 만 있고 '전라남도' 가 없으면 '전라남도 …' 주소가 규칙을 피해 간다 → 선다.            (칸 경고 · field sidoKw)
     wideRegion 시군구 글자가 다른 곳에도 들어 있음 — 다른 시·도의 시·군·구 · 일반구 · 옛 이름 · 시·도 표기, 같은 시·도의 다른 시·군·구.
                별칭이 그곳까지 닿는지(실제로 함께 걸리는지)를 가른다.                                     (칸 경고 · field regionKw)
     overlap    같은 단계 두 규칙이 같은 주소에 걸릴 수 있음 — 같은 단계는 **먼저 등록한 규칙 하나만** 적용된다(어느 쪽이 먼저인지 실음).
     hidden     배송 불가 규칙에 완전히 가려짐(이 규칙이 맞는 주소는 모두 그 배송 불가에 먼저 걸린다) — 일부만 가려지면 서지 않는다.
     hides      (배송 불가 규칙을 저장할 때) 이 규칙이 다른 규칙을 완전히 가림.
     portal     포털 주문 불가 — 상품 제한 규칙의 허용상품이 포털이 파는 상품(3단화환 3종) 어느 것에도 맞지 않음.
     placeChange 장소 규칙의 결과 변화 — 장소를 정한 상품 제한 P 가 지역 전체 상품 제한 A 를 이기는 관계일 때, 수정 · 끄기 · 삭제로
                P 의 장소 주소 결과가 달라짐(밀양농협 → 밀양 일반 규칙으로 쌀화환만).
     wideAllow  허용상품 글자가 너무 넓게 맞음 — 한 글자가 상품 4개 넘게 맞거나 포털 분류(경조화환) 밖 상품까지 맞음. (칸 경고 · field allow)

   서로 가리기(명세 warns 3.0): 가려지는 규칙(hidden)이면 overlap · placeChange · portal 을 내지 않는다(적용되지 않는 규칙의 겹침 ·
   결과는 거짓이다). placeChange 가 '포털에서는 주문할 수 없게 됩니다' 를 말하면 portal 을 내지 않는다(한 사실을 두 번 말하지 않는다).
   사용을 끈 채 저장하는 규칙은 결과 경고(hidden · hides · overlap · portal)를 내지 않는다 — 칸 경고와 placeChange 는 낸다.
   판정 대상은 **켠 규칙끼리**다(끈 규칙과는 겹침 · 가림을 보지 않는다).

   ⚠️ 겹침 판정의 한계: 두 글자가 서로를 품을 때만 '같은 주소에 걸릴 수 있다' 고 본다('완도' ↔ '완도군'). 서로 품지 않는 두 글자가
      한 주소에 함께 나오는 경우('경남 창원시 마산합포구' 의 '창원' · '마산')는 잡지 못한다.
   ============================================================ */

/* ── 단계 · 규칙 이름 ─────────────────────────────────── */

/** 단계(엔진 stageOf 와 같은 규칙 — 이 파일은 import 0 이라 따로 둔다 · 시험이 맞춘다). */
export function ruleStage(r) {
  if (!r) return 0;
  if (r.type === "blocked") return 1;
  if (r.type === "allowlist") return Array.isArray(r.placeKw) && r.placeKw.length > 0 ? 2 : 3;
  if (r.type === "surcharge") return 4;
  return 0;
}
/** 단계 이름(목록 묶음 머리 · 규칙을 부르는 글). */
export const STAGE_NAME = Object.freeze({ 1: "배송 불가", 2: "장소를 정한 상품 제한", 3: "지역 전체 상품 제한", 4: "추가 배송비" });

const num = (n) => Number(n).toLocaleString("ko-KR");
/** 값이 여럿이면 '첫 값 외 N곳'. */
export const firstMore = (list) => {
  const a = (list || []).filter(Boolean);
  if (!a.length) return "";
  return a.length > 1 ? `${a[0]} 외 ${a.length - 1}개` : a[0];
};
/** 규칙을 부르는 글 — '{단계 이름} · {시·도} {시군구}[ · {장소}][ · {금액}원]'(값이 여럿이면 '첫 값 외 N곳').
 *  예) '배송 불가 · 전남 신안' · '장소를 정한 상품 제한 · 경남 밀양 · 밀양농협' · '추가 배송비 · 전남 완도군 · 10,000원' */
export function ruleLabel(r) {
  if (!r) return "";
  const stage = ruleStage(r);
  const where = [r.sido, firstMore(r.regionKw)].filter(Boolean).join(" ");
  const parts = [STAGE_NAME[stage] || "", where];
  if (stage === 2) parts.push(firstMore(r.placeKw));
  if (stage === 4 && Number.isFinite(r.fee) && r.fee > 0) parts.push(`${num(r.fee)}원`);
  return parts.filter(Boolean).join(" · ");
}

/* ── 조사 ─────────────────────────────────────────────── */
/** 낱말 끝 받침이 있는가(한글 음절이 아니면 false). 표에서 온 정해진 낱말에만 쓴다(사람이 입력한 글 뒤에는 조사를 붙이지 않는다). */
export function hasBatchim(word) {
  const s = String(word ?? "");
  const c = s.charCodeAt(s.length - 1);
  if (!(c >= 0xac00 && c <= 0xd7a3)) return false;
  return (c - 0xac00) % 28 !== 0;
}
const iGa = (w) => (hasBatchim(w) ? "이" : "가");
const q = (s) => `‘${s}’`;
const qList = (list) => list.map(q).join(" · ");

/* ── 겹침 · 가림의 바탕 ───────────────────────────────── */

/** A 의 어떤 값과 B 의 어떤 값이 서로를 품는가(한쪽 글자가 다른 쪽에 들어 있음). 빈 목록은 '조건 없음' 이라 늘 만난다. */
export function kwMeet(A, B) {
  const a = (A || []).filter(Boolean); const b = (B || []).filter(Boolean);
  if (!a.length || !b.length) return true;
  return a.some((x) => b.some((y) => x.includes(y) || y.includes(x)));
}
/** 두 규칙이 한 주소에 함께 걸릴 수 있는가(시도 별칭 · 시군구 · (둘 다 장소 규칙이면) 장소가 모두 만남). */
export function canShare(R, Q) {
  if (!kwMeet(R.sidoKw, Q.sidoKw) || !kwMeet(R.regionKw, Q.regionKw)) return false;
  const rp = (R.placeKw || []).length; const qp = (Q.placeKw || []).length;
  return rp && qp ? kwMeet(R.placeKw, Q.placeKw) : true;
}
/** B 가 R 을 완전히 덮는가 — R 에 맞는 주소는 반드시 B 에도 맞는다(R 의 모든 별칭 · 시군구가 B 의 어떤 값을 품는다 · B 는 장소가 없다). */
export function covers(B, R) {
  const all = (rs, bs) => {
    const b = (bs || []).filter(Boolean);
    if (!b.length) return true;
    const r = (rs || []).filter(Boolean);
    return r.length > 0 && r.every((x) => b.some((y) => x.includes(y)));
  };
  if ((B.placeKw || []).length) return false;
  return all(R.sidoKw, B.sidoKw) && all(R.regionKw, B.regionKw);
}
const isOn = (r) => !!r && r.enabled !== false;
/** 같은 단계의 E 가 R 을 완전히 덮는가 — R 에 맞는 주소는 반드시 E 에도 맞는다(시도 별칭 · 시군구 · 장소 모두 · E 의 빈 칸은 '조건 없음').
 *  E 가 먼저 등록돼 있으면 R 은 어느 주소에서도 적용되지 않는다(같은 단계는 먼저 등록한 규칙 하나만). */
export function coversAll(E, R) {
  const all = (rs, es) => {
    const e = (es || []).filter(Boolean);
    if (!e.length) return true;
    const r = (rs || []).filter(Boolean);
    return r.length > 0 && r.every((x) => e.some((y) => x.includes(y)));
  };
  return all(R.sidoKw, E.sidoKw) && all(R.regionKw, E.regionKw) && all(R.placeKw, E.placeKw);
}

/** 같은 단계에서 이 규칙과 같은 주소에 걸릴 수 있는 켠 규칙 — [{ rule, earlier }](earlier = 그 규칙이 먼저 등록 → 겹치는 주소에서 그쪽이 이긴다). */
export function sameStageOverlaps(list, id) {
  const idx = list.findIndex((r) => r.id === id);
  const me = list[idx];
  if (!me || !isOn(me)) return [];
  const st = ruleStage(me);
  return list
    .map((r, i) => ({ r, i }))
    .filter(({ r, i }) => i !== idx && isOn(r) && ruleStage(r) === st && canShare(me, r))
    .map(({ r, i }) => ({ rule: r, earlier: i < idx }));
}
/** 이 규칙을 완전히 가리는 켠 배송 불가 규칙(먼저 찾은 하나) | null. 이 규칙이 배송 불가면 null. */
export function hiddenBy(list, id) {
  const me = list.find((r) => r.id === id);
  if (!me || ruleStage(me) <= 1) return null;
  return list.find((b) => b.id !== id && isOn(b) && ruleStage(b) === 1 && covers(b, me)) || null;
}
/** (배송 불가 규칙) 이 규칙이 완전히 가리는 켠 다른 규칙들. */
export function hidesOthers(list, id) {
  const me = list.find((r) => r.id === id);
  if (!me || !isOn(me) || ruleStage(me) !== 1) return [];
  return list.filter((r) => r.id !== id && isOn(r) && ruleStage(r) > 1 && covers(me, r));
}

/* ── 상품 ─────────────────────────────────────────────── */
const squash = (s) => String(s ?? "").replace(/\s/g, "");
/** 허용상품 글자 하나에 맞는 카탈로그 상품 이름(엔진 matchesProduct 와 같은 비교 — 띄어쓰기를 뺀 포함). */
export function productsMatching(word, catalog) {
  const w = squash(word);
  if (!w) return [];
  return (catalog || []).filter((p) => squash(p.product).includes(w)).map((p) => p.product);
}
/** 상품 이름들을 짧게 묶는다 — '근조바구니 · 꽃바구니 4종' · '3단화환 3종 · 4단화환(표준형) · 쌀화환 2종'. */
export function productSummary(names) {
  const keyOf = (n) => (n.includes("(") ? n.slice(0, n.indexOf("(")) : n.includes(" ") ? n.slice(n.lastIndexOf(" ") + 1) : n);
  const groups = [];
  names.forEach((n) => {
    const k = keyOf(n);
    const g = groups.find((x) => x.key === k);
    if (g) g.items.push(n); else groups.push({ key: k, items: [n] });
  });
  return groups.map((g) => (g.items.length > 1 ? `${g.key} ${g.items.length}종` : g.items[0])).join(" · ");
}
/** 허용상품 글자 하나의 맞음 — { word, products, count, outside(포털 분류 밖 상품까지), wide(경고) }. */
export function allowMatchOf(word, catalog, category) {
  const products = productsMatching(word, catalog);
  const outside = products.some((n) => {
    const p = (catalog || []).find((x) => x.product === n);
    return !!p && !!category && p.category !== category;
  });
  return { word, products, count: products.length, outside, wide: products.length > 0 && (products.length > 4 || outside) };
}
/** 상품 제한 규칙인데 허용상품이 포털이 파는 상품 어느 것에도 맞지 않는가. */
export function portalBlocked(r, portalNames) {
  if (!r || r.type !== "allowlist") return false;
  const allow = (r.allow || []).map(squash).filter(Boolean);
  if (!allow.length) return false;
  return !(portalNames || []).some((n) => allow.some((a) => squash(n).includes(a)));
}

/* ── 칸 경고 ──────────────────────────────────────────── */
const formsOf = (sidoForms, name) => (sidoForms.find(([n]) => n === name) || [null, []])[1];
/** 시도 별칭 표기 빠짐 — { kind, field, sido, aliases, missing } | null. 별칭이 비었거나 시·도를 모르면 null(빈 값은 검사가 막는다). */
export function aliasGap(r, sidoForms) {
  const aliases = (r.sidoKw || []).filter(Boolean);
  const forms = formsOf(sidoForms || [], r.sido);
  if (!aliases.length || !forms.length) return null;
  const missing = forms.filter((f) => !aliases.some((a) => f.includes(a)));
  return missing.length ? { kind: "aliasGap", field: "sidoKw", sido: r.sido, aliases, missing } : null;
}
const stripSuffix = (n) => (n.length > 2 && /[시군구]$/.test(n) ? n.slice(0, -1) : n);
/** 시군구 글자가 다른 곳에도 들어 있음 — 값마다 { kind, field, value, sido, aliases, reached, outside, same }.
 *  reached = 별칭이 닿아 실제로 함께 걸리는 다른 시·도의 곳 · outside = 들어 있지만 별칭으로 좁혀 걸리지 않는 곳 ·
 *  same = 같은 시·도 안의 다른 시·군·구(별칭으로 좁혀지지 않는다 — 함께 걸린다). 곳 = { sido, name, kind: district|gu|former|sido }.
 *  값이 그 시·도의 표기 자체('부산' · '세종')면 같은 시·도 판정은 하지 않는다(시·도 전체를 뜻한다). */
export function regionClashes(r, sidoForms, entries) {
  const aliases = (r.sidoKw || []).filter(Boolean);
  const myForms = formsOf(sidoForms || [], r.sido);
  const reachSido = (sido) => !aliases.length || formsOf(sidoForms, sido).some((f) => aliases.some((a) => f.includes(a)));
  const out = [];
  (r.regionKw || []).filter(Boolean).forEach((v) => {
    const others = [];
    const same = [];
    (entries || []).forEach((e) => {
      if (!e.name.includes(v)) return;
      if (e.sido === r.sido) {
        const intended = e.name === v || stripSuffix(e.name) === v;
        if (!intended && e.kind === "district" && !myForms.includes(v)) same.push(e);
      } else others.push(e);
    });
    (sidoForms || []).forEach(([sido, forms]) => {
      if (sido === r.sido) return;
      const f = forms.find((x) => x.includes(v));
      if (f) others.push({ sido, name: f, kind: "sido" });
    });
    const reached = others.filter((e) => reachSido(e.sido));
    const outside = others.filter((e) => !reachSido(e.sido));
    if (reached.length || outside.length || same.length) {
      out.push({ kind: "wideRegion", field: "regionKw", value: v, sido: r.sido, aliases, reached, outside, same });
    }
  });
  return out;
}

/* ── 장소 규칙의 결과 변화 ─────────────────────────────── */
/** 그 규칙에 반드시 맞는 견본 주소들 — 장소마다 '{별칭 첫 값} {시군구} {장소}'.
 *  시군구는 entries(kr-districts districtEntries)가 있으면 실제 주소 꼴 이름으로 쓴다('밀양' → '밀양시' — 그 이름은 '밀양' 을 품어 P 에 그대로 맞는다).
 *  짧은 글자 그대로 지으면 시군구를 '밀양시' 로 적는 흔한 수정에도 '경남 밀양 밀양농협' 견본만 결과가 바뀌어, 실제 주소는 그대로인데 경고가 섰다. */
export function placeSamples(P, entries) {
  const s = (P.sidoKw || [])[0] || ""; let g = (P.regionKw || [])[0] || "";
  if (g && Array.isArray(entries)) {
    const e = entries.find((x) => x.sido === P.sido && x.kind === "district" && (x.name === g || stripSuffix(x.name) === g));
    if (e) g = e.name;
  }
  return (P.placeKw || []).filter(Boolean).map((place) => ({ place, address: [s, g, place].filter(Boolean).join(" ") }));
}
const sameSet = (a, b) => {
  const x = [...(a || [])].sort(); const y = [...(b || [])].sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
};
/**
 * 장소를 정한 상품 제한 P(저장된 값)의 장소 주소 결과가 before → after 로 달라지는가.
 * P 가 지역 전체 상품 제한 A 를 이기는 관계(P 를 빼면 견본 주소가 A 에 걸린다)일 때만 본다 — 그 밖의 변화는 바뀌는 것이 당연해 알리지 않는다.
 * → { kind: "placeChange", mode, ruleId, place, address, fromAllow, toAllow, toBlocked, toRule, fallback, removed, portalLost } | null(첫 장소 하나)
 */
export function placeOutcomeChange(before, after, P, { evaluate, portalNames = [], mode = "edit", entries = null } = {}) {
  if (!P || ruleStage(P) !== 2 || !isOn(P) || typeof evaluate !== "function") return null;
  const without = before.filter((r) => r.id !== P.id);
  for (const { place, address } of placeSamples(P, entries)) {
    const b = evaluate(before, address);
    const fallback = evaluate(without, address);
    if (!fallback.allowRule || ruleStage(fallback.allowRule) !== 3) continue; // A 를 이기는 관계가 아니다
    if (!b.allowRule || b.allowRule.id !== P.id) continue;                    // 지금 P 가 적용되는 주소가 아니다(같은 단계 앞선 규칙 등)
    const a = evaluate(after, address);
    if (a.blocked === b.blocked && sameSet(a.allowOnly, b.allowOnly)) continue;
    const pOK = (allow) => !!allow && allow.length > 0 && portalNames.some((n) => allow.some((w) => squash(n).includes(squash(w))));
    const fromPortal = b.blocked ? false : (b.allowOnly.length ? pOK(b.allowOnly) : true);
    const toPortal = a.blocked ? false : (a.allowOnly.length ? pOK(a.allowOnly) : true);
    return {
      kind: "placeChange", scope: "place", mode, ruleId: P.id, place, address,
      fromAllow: [...b.allowOnly], toAllow: [...a.allowOnly], toBlocked: a.blocked,
      toRule: a.blockRule || a.allowRule || null, fallback: fallback.allowRule,
      removed: b.allowOnly.filter((w) => !a.allowOnly.includes(w)),
      portalLost: fromPortal && !toPortal,
    };
  }
  // 장소 칸을 지워 P 가 지역 전체 규칙이 되면, P 가 A 보다 먼저 등록돼 있어 그 지역의 **다른 주소**까지 P 를 따른다(밀양 일반 → 3종 허용).
  if (mode === "edit") {
    const P2 = after.find((r) => r.id === P.id);
    for (const { address } of placeSamples(P, entries)) {
      const fb = evaluate(without, address).allowRule;
      if (!fb || ruleStage(fb) !== 3) continue;
      const area = [(fb.sidoKw || [])[0], (fb.regionKw || [])[0]].filter(Boolean).join(" ");
      const b = evaluate(before, area); const a = evaluate(after, area);
      if (!P2 || !a.allowRule || a.allowRule.id !== P.id) continue;
      if (a.blocked === b.blocked && sameSet(a.allowOnly, b.allowOnly)) continue;
      return {
        kind: "placeChange", scope: "area", mode, ruleId: P.id, place: (P.placeKw || [])[0] || "", address: area,
        areaName: `${fb.sido ? `${fb.sido} ` : ""}${(fb.regionKw || [])[0] || ""}`.trim(),
        fromAllow: [...b.allowOnly], toAllow: [...a.allowOnly], toBlocked: a.blocked,
        toRule: a.allowRule, fallback: fb, removed: [], portalLost: false,
      };
    }
  }
  return null;
}

/* ── 영향(끄기 · 켜기 · 삭제 · 수정 확인 창의 재료) ──────────── */
/** 늘 보는 기준 주소 — 정책이 걸린 대표 주소(밀양농협 · 밀양 일반 · 신안 · 완도 · 제주 · 고성 둘 · 북구 둘 · 부산 기장). */
export const KEY_PROBES = Object.freeze([
  "경남 밀양시 삼문동 밀양농협 장례식장",
  "경남 밀양시 내이동 밀양병원 장례식장",
  "전남 신안군 압해읍",
  "전남 완도군 완도읍",
  "제주특별자치도 제주시 연동",
  "경남 고성군 고성읍",
  "강원도 고성군 간성읍",
  "대구 북구 침산동 가톨릭병원",
  "부산 북구 구포동",
  "부산 기장군 좌천봉생병원",
]);
/** 그 규칙이 맞는 가장 짧은 주소들 — 별칭 × 시군구 × (장소 또는 없음). */
export function probesOf(r) {
  const s = (r.sidoKw || []).filter(Boolean); const g = (r.regionKw || []).filter(Boolean);
  const p = (r.placeKw || []).filter(Boolean);
  const out = [];
  (s.length ? s : [""]).forEach((a) => (g.length ? g : [""]).forEach((b) => (p.length ? p : [""]).forEach((c) => {
    out.push([a, b, c].filter(Boolean).join(" "));
  })));
  return out;
}
const OLD5 = (x) => ({ blocked: x.blocked, notice: x.notice, fee: x.fee, region: x.region, allowOnly: [...x.allowOnly], ruleIds: [...x.ruleIds] });
/** before → after 로 결과가 달라지는 주소 — [{ address, before, after }](before · after = 옛 다섯 칸 + ruleIds).
 *  보는 주소 = KEY_PROBES ∪ 두 목록에서 달라진 규칙들의 견본 주소(probesOf). */
export function impactOf(before, after, evaluate, extra = []) {
  if (typeof evaluate !== "function") return [];
  const key = (r) => JSON.stringify([r.type, r.sidoKw, r.regionKw, r.placeKw, r.allow, r.notice, r.fee, r.region, r.enabled !== false]);
  const bm = new Map(before.map((r) => [r.id, key(r)]));
  const am = new Map(after.map((r) => [r.id, key(r)]));
  const changed = [...before.filter((r) => am.get(r.id) !== key(r)), ...after.filter((r) => bm.get(r.id) !== key(r))];
  const addrs = [...new Set([...KEY_PROBES, ...extra, ...changed.flatMap(probesOf)])];
  const out = [];
  addrs.forEach((address) => {
    const b = OLD5(evaluate(before, address)); const a = OLD5(evaluate(after, address));
    if (JSON.stringify(b) !== JSON.stringify(a)) out.push({ address, before: b, after: a });
  });
  return out;
}

/* ── 모아서 판정 ──────────────────────────────────────── */
/**
 * 경고 전부 — 화면이 서는 자리별로 나눠 준다.
 * @param ctx  { rules: 저장된 목록, evaluate, catalog: [{product, category}], portalNames: string[], portalCategory, sidoForms, entries }
 * @param draft 저장하려는 규칙(정리된 값 · id 없어도 된다)
 * @param opts { id: 수정 · 켜기 · 끄기 · 삭제하는 규칙 id(추가면 null), mode: "add"|"edit"|"on"|"off"|"remove" }
 * @returns {{ list, boxes, field: { sidoKw, regionKw, allow }, working }}  list = 모든 경고(자리 순) · boxes = 창 맨 위 상자들(순서대로)
 *          · field = 칸 아래 경고 · working = 판정에 쓴 저장 뒤 목록
 */
export function ruleWarnings(ctx, draft, { id = null, mode = id ? "edit" : "add" } = {}) {
  const rules = ctx.rules || [];
  const DRAFT = "__draft";
  const myId = id || DRAFT;
  const me = draft ? { ...draft, id: myId } : rules.find((r) => r.id === myId);
  let working;
  if (mode === "remove") working = rules.filter((r) => r.id !== myId);
  else if (mode === "add") working = [...rules, me];
  else working = rules.map((r) => (r.id === myId ? me : r));
  const original = id ? rules.find((r) => r.id === id) || null : null;

  const field = { sidoKw: [], regionKw: [], allow: [] };
  if ((mode === "add" || mode === "edit") && me) {
    const g = aliasGap(me, ctx.sidoForms);
    if (g) field.sidoKw.push(g);
    field.regionKw.push(...regionClashes(me, ctx.sidoForms, ctx.entries));
    if (me.type === "allowlist") {
      (me.allow || []).forEach((w) => {
        const m = allowMatchOf(w, ctx.catalog, ctx.portalCategory);
        if (m.wide) field.allow.push({ kind: "wideAllow", field: "allow", ...m });
      });
    }
  }

  const boxes = [];
  const on = mode !== "off" && mode !== "remove" && me && isOn(me);
  let hidden = null;
  if (on) {
    const b = hiddenBy(working, myId);
    if (b) { hidden = { kind: "hidden", by: b }; boxes.push(hidden); }
    const hs = hidesOthers(working, myId);
    if (hs.length) boxes.push({ kind: "hides", rules: hs });
  }
  /* 같은 단계에서 먼저 등록한 규칙이 이 규칙을 완전히 덮으면(beaten) 이 규칙은 어느 주소에도 적용되지 않는다 —
     가려진 규칙(hidden)과 같이 결과 경고(portal)를 내지 않고 겹침 문장만 남긴다(명세 warns 3.0 의 까닭 그대로) */
  let beaten = false;
  if (on && !hidden) {
    const ov = sameStageOverlaps(working, myId);
    if (ov.length) boxes.push({ kind: "overlap", others: ov });
    beaten = ov.some((o) => o.earlier && coversAll(o.rule, me));
  }
  let change = null;
  if (original && ruleStage(original) === 2 && mode !== "add" && mode !== "on" && !hidden) {
    change = placeOutcomeChange(rules, working, original, { evaluate: ctx.evaluate, portalNames: ctx.portalNames, mode, entries: ctx.entries });
    if (change) boxes.push(change);
  }
  if (on && !hidden && !beaten && portalBlocked(me, ctx.portalNames) && !(change && change.portalLost)) {
    boxes.push({ kind: "portal", portalCount: (ctx.portalNames || []).length, catalogCount: (ctx.catalog || []).length });
  }
  const order = { hidden: 1, hides: 1, overlap: 2, placeChange: 3, portal: 4 };
  boxes.sort((a, b) => order[a.kind] - order[b.kind]);
  return { list: [...field.sidoKw, ...field.regionKw, ...field.allow, ...boxes], boxes, field, working };
}

/* ── 글 ───────────────────────────────────────────────── */
const placeWhere = (e) => (e.kind === "sido" ? e.name
  : e.kind === "gu" ? `${e.sido} ${e.city || ""} ${e.name}`.replace(/\s+/g, " ") : `${e.sido} ${e.name}`);
const joinAllow = (list) => list.join(" · ");
/**
 * 경고 하나의 화면 글 — { title, lines, more? }(title 은 굵은 첫 줄 · 칸 경고는 title 이 "" 이고 lines 한 줄).
 * 사람이 입력한 글자(별칭 · 시군구 · 장소 · 허용상품) 바로 뒤에는 조사를 붙이지 않는다 — 따옴표 · 괄호 뒤나 정해진 낱말에 붙인다.
 * more = 포털 경고의 긴 판 꼬리(' 포털은 3단화환 3종만 판매합니다. 관리자 주문은 21종을 고를 수 있습니다.') — 쓸지는 화면이 정한다.
 */
export function warningText(w, { portalWord = "3단화환" } = {}) {
  if (!w) return { title: "", lines: [] };
  switch (w.kind) {
    case "aliasGap": {
      const last = w.missing[w.missing.length - 1];
      return { title: "", lines: [`${qList(w.aliases)}만 있고 ${qList(w.missing)}${iGa(last)} 없습니다. 표기가 누락되면 해당 주소에는 규칙이 적용되지 않습니다.`] };
    }
    case "wideRegion": {
      const lines = [];
      const head = `시군구 ${q(w.value)} 글자는`;
      if (w.same.length) lines.push(`${head} 동일한 시·도의 ${w.same.map((e) => e.name).join(" · ")} 주소에도 포함되어 해당 주소에도 적용됩니다.`);
      if (w.reached.length) {
        lines.push(`${head} ${w.reached.map(placeWhere).join(" · ")} 주소에도 포함되어 시도 별칭(${qList(w.aliases)})과 함께 해당 주소에도 적용됩니다.`);
      }
      if (w.outside.length) {
        const sidos = [...new Set(w.outside.map((e) => e.sido))];
        if (sidos.length > 1) {
          lines.push(`${head} 여러 시·도에 있는 이름입니다. 시도 별칭(${qList(w.aliases)})이 함께 일치할 때만 적용됩니다. 시도 별칭을 입력하지 않으면 전국의 모든 ${q(w.value)} 주소에 적용됩니다.`);
        } else {
          const where = w.outside.map(placeWhere).join(" · ");
          lines.push(`${head} ${where} 주소에도 포함되어 있습니다. 시도 별칭(${qList(w.aliases)})으로 범위를 좁혀 ${where}에는 적용되지 않습니다.`);
        }
      }
      return { title: "", lines };
    }
    case "wideAllow":
      return { title: "", lines: [`${productSummary(w.products)}(${w.count}개 상품)에 일치합니다. 의도한 상품만 일치하는지 확인해 주세요.`] };
    case "hidden":
      return { title: "적용되지 않는 규칙", lines: [`${q(ruleLabel(w.by))} 규칙이 우선 적용되므로 이 규칙은 적용되지 않습니다.`] };
    case "hides":
      return { title: "적용되지 않는 규칙", lines: w.rules.map((r) => `이 규칙이 우선 적용되므로 ${q(ruleLabel(r))} 규칙은 적용되지 않습니다.`) };
    case "overlap": {
      const lines = [];
      const early = w.others.filter((o) => o.earlier);
      const late = w.others.filter((o) => !o.earlier);
      if (early.length) {
        lines.push("이 주소에는 동일한 종류의 규칙이 이미 있습니다. 먼저 등록한 규칙 하나만 적용됩니다.");
        early.forEach((o) => lines.push(`먼저 등록한 규칙: ${ruleLabel(o.rule)}`));
      }
      late.forEach((o) => lines.push(`이 규칙이 먼저 등록되어 ${q(ruleLabel(o.rule))} 규칙은 중복되는 주소에 적용되지 않습니다.`));
      return { title: "동일 단계 중복", lines };
    }
    case "portal":
      return {
        title: "포털 주문 불가",
        lines: [`허용상품에 ${portalWord}${iGa(portalWord)} 없어 이 규칙이 적용되는 주소는 포털에서 주문할 수 없습니다.`],
        more: ` 포털은 ${portalWord} ${w.portalCount}종만 판매합니다. 관리자 주문은 ${w.catalogCount}종을 선택할 수 있습니다.`,
      };
    case "placeChange": {
      const now = `현재 ${joinAllow(w.fromAllow)} 상품을 허용합니다.`;
      if (w.scope === "area") {
        const tail = w.toAllow.length ? `${joinAllow(w.toAllow)}만 허용됩니다.` : "상품 제한이 없어집니다.";
        return { title: `${w.areaName} 주문의 결과가 변경됩니다.`, lines: [`이 규칙을 이대로 저장하면 ${w.place} 밖의 ${w.areaName} 주소에도 이 규칙이 적용되어 ${tail} ${now}`] };
      }
      const title = `${w.place} 주문의 결과가 변경됩니다.`;
      const toLabel = w.toRule ? q(ruleLabel(w.toRule)) : "";
      if (w.mode === "off" || w.mode === "remove") {
        const tail = w.toBlocked ? "배송할 수 없게 됩니다."
          : w.toAllow.length ? `${joinAllow(w.toAllow)}만 허용됩니다.` : "상품 제한이 없어집니다.";
        const lead = w.toRule ? `이 규칙을 사용 중지하거나 삭제하면 ${w.place} 주소에 ${toLabel} 규칙이 적용되어 ${tail}` : `이 규칙을 사용 중지하거나 삭제하면 ${w.place} 주소는 ${tail}`;
        return { title, lines: [`${lead} ${now}`] };
      }
      const sameRule = w.toRule && w.toRule.id === w.ruleId;
      /* 이 규칙의 종류를 배송 불가로 바꾼 경우 — 배송 불가는 장소를 정하지 않아(종류 밖 칸을 비운다) 그 지역 전체가 막힌다 */
      if (sameRule && w.toBlocked) {
        const area = (w.toRule.placeKw || []).length ? "" : [w.toRule.sido, firstMore(w.toRule.regionKw)].filter(Boolean).join(" ");
        const wide = area ? ` 배송 불가 규칙은 장소를 정하지 않아 ${area} 주소 전체에 적용됩니다.` : "";
        return { title, lines: [`이 규칙을 이대로 저장하면 ${w.place} 주소는 배송할 수 없게 됩니다.${wide} ${now}`] };
      }
      if (sameRule && w.removed.length && !w.toBlocked) {
        const tail = w.portalLost ? " 포털에서는 주문할 수 없게 됩니다." : "";
        return { title, lines: [`허용상품에서 ${qList(w.removed)} 글자를 제외하면 ${w.place} 주소는 ${joinAllow(w.toAllow)}만 허용됩니다.${tail}`] };
      }
      if (sameRule) {
        return { title, lines: [`${w.place} 주소의 허용상품이 변경됩니다(현재 ${joinAllow(w.fromAllow)} → 저장 후 ${joinAllow(w.toAllow)}).`] };
      }
      const tail = w.toBlocked ? "배송할 수 없게 됩니다."
        : w.toAllow.length ? `${joinAllow(w.toAllow)}만 허용됩니다.` : "상품 제한이 없어집니다.";
      const lead = w.toRule ? `이 규칙을 이대로 저장하면 ${w.place} 주소에 ${toLabel} 규칙이 적용되어 ${tail}` : `이 규칙을 이대로 저장하면 ${w.place} 주소는 ${tail}`;
      const portal = w.portalLost ? " 포털에서는 주문할 수 없게 됩니다." : "";
      return { title, lines: [`${lead} ${now}${portal}`] };
    }
    default:
      return { title: "", lines: [] };
  }
}
