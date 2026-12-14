/* 배송완료 알림 명단 판정(js/data/notify-roster.js) 시험 — 포털 4단계(시안 O-07)와 관리자 B2B 등록 명단(rosterOf)이 같은 판정을 쓴다.
   실행: node tools/test-notify-roster.mjs   (실패하면 exit 1)
   번호는 데모 규칙 `010-0000-NNNN`(가상 · 생성 주문 받는분 0100~0999 밖). */
import { rosterStates, rosterNote, notifyCountText, ZERO_NOTIFY, digitsOf, rosterUnsendable, rosterSending, unsentWhy, dupWord } from "../js/data/notify-roster.js";

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) pass++; else { fail++; console.log(`✗ ${name}\n   got  ${g}\n   want ${w}`); }
};
const sts = (R) => R.rows.map((r) => r.st);

const base = (o = {}) => [
  { key: "recipient", kind: "받는분", name: "故 김예시", phone: "010-0000-1301", on: true, ...(o.recipient || {}) },
  { key: "sender", kind: "보내는분", name: "예시상사 임직원 일동", phone: "010-0000-1201", on: true, ...(o.sender || {}) },
  { key: "ct:ct1", kind: "담당자", name: "할다운 비서", phone: "010-0000-1101", on: true, ...(o.ct1 || {}) },
  { key: "ct:ct3", kind: "담당자", name: "김현서 경리", phone: "010-0000-1103", on: true, ...(o.ct3 || {}) },
  ...(o.extras || []),
];

// ① 기본 — 모두 번호 있고 켜짐 → 4명
{ const R = rosterStates(base()); eq("① 기본 count", R.count, 4); eq("① 기본 st", sts(R), ["SEND", "SEND", "SEND", "SEND"]); eq("① 문장", notifyCountText(R.count), "4명에게 발송"); }

// ② 번호 없는 받는분 · 보내는분(직접 입력) → 2명 · NONUM · on 은 그대로(사람의 의사)
{ const R = rosterStates(base({ recipient: { phone: "" }, sender: { phone: "" } }));
  eq("② count", R.count, 2); eq("② st", sts(R), ["NONUM", "NONUM", "SEND", "SEND"]);
  eq("② on 그대로", R.rows.slice(0, 2).map((r) => r.on), [true, true]);
  eq("② 꼬리표", rosterNote(R.rows[0], { send: "발송" }), "번호 없음 · 미발송");
  eq("② 보낼 수 없음", R.rows.map(rosterUnsendable), [true, true, false, false]); }

// ③ 받는분 번호 = 담당자 번호 → 3명 · 대표는 켜진 첫 줄(받는분) · 담당자 줄이 DUP
{ const R = rosterStates(base({ recipient: { phone: "010-0000-1101" } }));
  eq("③ count", R.count, 3); eq("③ st", sts(R), ["SEND", "SEND", "DUP", "SEND"]);
  eq("③ dupOf", R.rows[2].dupOf, "故 김예시");
  eq("③ 꼬리표", rosterNote(R.rows[2]), "故 김예시 항목과 동일 번호 · 1회만");
  eq("③ dupWord", dupWord(R.rows[2]), "故 김예시 항목과 동일 번호"); }

// ④ 같은 번호의 앞 줄이 꺼짐 · 뒷줄 켜짐 → 1명 · 켜진 줄이 대표, 꺼진 줄은 OFF + dupOf
{ const R = rosterStates(base({ recipient: { phone: "010-0000-1101", on: false } }));
  eq("④ count", R.count, 3); eq("④ st", sts(R), ["OFF", "SEND", "SEND", "SEND"]);
  eq("④ dupOf(꺼진 줄)", R.rows[0].dupOf, "할다운 비서"); }

// ⑤ 같은 번호가 모두 꺼짐 → 0명에 들지 않음 · 첫 줄이 대표
{ const R = rosterStates(base({ recipient: { phone: "010-0000-1101", on: false }, ct1: { on: false } }));
  eq("⑤ count", R.count, 2); eq("⑤ st", sts(R), ["OFF", "SEND", "OFF", "SEND"]); eq("⑤ dupOf", R.rows[2].dupOf, "故 김예시"); }

// ⑥ 모두 끔(+ 번호 없음) → 0명 · 문장
{ const R = rosterStates(base({ recipient: { phone: "" }, sender: { phone: "" }, ct1: { on: false }, ct3: { on: false } }));
  eq("⑥ count", R.count, 0); eq("⑥ st", sts(R), ["NONUM", "NONUM", "OFF", "OFF"]);
  eq("⑥ 문장", notifyCountText(0), "미수신");
  eq("⑥ 0명 이유", ZERO_NOTIFY, "배송완료 알림을 수신할 연락처가 없습니다. 수신자를 1명 이상 수신으로 설정해 주세요"); }

// ⑦ 추가 수신자 — 빈 줄 EMPTY · 이름만 NONUM · 번호만 SEND · '010-000' BAD · 꺼짐 OFF · 담당자 번호와 같음 DUP
{ const x = (id, name, phone, on = true) => ({ key: `x:${id}`, kind: "추가 수신자", name, phone, on, extra: true });
  const R = rosterStates(base({ extras: [x("a", "", ""), x("b", "예시대리", ""), x("c", "", "010-0000-0141"), x("d", "예시주임", "010-000"), x("e", "예시부장", "010-0000-0144", false), x("f", "예시사원", "010-0000-1103")] }));
  eq("⑦ st", sts(R).slice(4), ["EMPTY", "NONUM", "SEND", "BAD", "OFF", "DUP"]);
  eq("⑦ count", R.count, 5);
  eq("⑦ 번호만 줄 대표 이름", R.rows[6].name, "");
  eq("⑦ BAD 꼬리표", rosterNote(R.rows[7]), "번호 형식 오류 · 미발송");
  eq("⑦ OFF 꼬리표", rosterNote(R.rows[8]), "이 주문에서 수신 해제");
  eq("⑦ DUP dupOf", R.rows[9].dupOf, "김현서 경리");
  eq("⑦ EMPTY 꼬리표 없음", rosterNote(R.rows[4], { send: "발송" }), "");
  eq("⑦ 보내는 줄 수 = count", rosterSending(R).length, R.count);
  eq("⑦ 이유", [unsentWhy(R.rows[5]), unsentWhy(R.rows[7])], ["번호 없음", "번호 형식 오류"]); }

// ⑧ 하이픈 · 공백이 달라도 같은 번호
{ const R = rosterStates(base({ recipient: { phone: "010 0000 1101" }, sender: { phone: "01000001101" } }));
  eq("⑧ count", R.count, 2); eq("⑧ st", sts(R), ["SEND", "DUP", "DUP", "SEND"]); eq("⑧ digitsOf", digitsOf("010-0000-1101"), "01000001101"); }

// ⑨ 이름 없는 대표의 dupOf 는 줄 이름(kind) · LOCK 은 세지 않음
{ const R = rosterStates([
    { key: "x:a", kind: "추가 수신자", name: "", phone: "010-0000-0151", on: true, extra: true },
    { key: "sender", kind: "보내는분", name: "발송 프로필 미선택", phone: "", on: true, locked: true },
    { key: "ct:ct1", kind: "담당자", name: "할다운 비서", phone: "010-0000-0151", on: true },
  ]);
  eq("⑨ st", sts(R), ["SEND", "LOCK", "DUP"]); eq("⑨ dupOf", R.rows[2].dupOf, "추가 수신자"); eq("⑨ count", R.count, 1);
  eq("⑨ LOCK 꼬리표", rosterNote(R.rows[1]), "발송 프로필을 선택하면 포함됩니다"); }

// ⑩ 입력 줄을 고치지 않는다(사본) · 관리자 꼴 입력(extra 에 객체 · 그 밖 칸 보존)
{ const xo = { id: "nx1", name: "예시과장", phone: "010-0000-0161", on: true };
  const input = [{ key: "x:nx1", kind: "추가 수신자", name: "예시과장", phone: xo.phone, on: xo.on, extra: xo, contactId: undefined, src: "s" }];
  const R = rosterStates(input);
  eq("⑩ 입력 그대로", Object.prototype.hasOwnProperty.call(input[0], "st"), false);
  eq("⑩ 사본 칸 보존", [R.rows[0].extra === xo, R.rows[0].src], [true, "s"]); eq("⑩ st", R.rows[0].st, "SEND"); }

// ⑪ 번호가 틀린 줄은 켜져 있어도 세지 않고 같은 번호 묶음에도 들지 않음
{ const R = rosterStates(base({ recipient: { phone: "010-0000-1" }, sender: { phone: "010-0000-1" } }));
  eq("⑪ st", sts(R), ["BAD", "BAD", "SEND", "SEND"]); eq("⑪ count", R.count, 2); }

// ⑫ 관리자 B2B 등록 rosterOf 가 이 모듈로 옮기기 전(2026-12-03 커밋 9d13ccbf 의 admin-orders.js)에 쓰던 식 그대로와 대조한다.
//    관리자 꼴 입력(받는분 · 보내는분(잠김 포함) · 직접 입력 요청자 · 자동 담당자 · 추가 수신자 객체)을 정해진 난수로 많이 만들어
//    줄 상태 · dupOf · on · 그 밖 칸 · count 가 모두 같은지, 레일 꼬리표(옛 railRowBody 의 표)도 같은지 본다.
{
  const { phoneOk } = await import("../js/util/phone.js");
  const tr = (v) => String(v ?? "").trim();
  const dg = (p) => String(p || "").replace(/\D/g, "");
  const oldStates = (rowsIn, off) => {           // 옛 rosterOf 의 108~126행(줄 목록을 만든 뒤) 그대로
    const rows = rowsIn.map((r) => ({ ...r }));
    rows.forEach((r) => {
      const ph = tr(r.phone);
      r.on = r.extra ? !!r.extra.on : !off.includes(r.key);
      r.st = r.extra && !r.name && !ph ? "EMPTY" : r.locked ? "LOCK" : !ph ? "NONUM" : !phoneOk(ph) ? "BAD" : !r.on ? "OFF" : "SEND";
    });
    const groups = new Map();
    rows.filter((r) => r.st === "SEND" || r.st === "OFF").forEach((r) => {
      const d = dg(r.phone);
      if (!groups.has(d)) groups.set(d, []);
      groups.get(d).push(r);
    });
    let count = 0;
    groups.forEach((list) => {
      const ons = list.filter((r) => r.on);
      if (ons.length) count++;
      const first = ons[0] || list[0];
      list.forEach((r) => { if (r !== first) { r.dupOf = first.name || first.kind; if (r.st === "SEND") r.st = "DUP"; } });
    });
    return { rows, count };
  };
  const oldNote = (r) => ({ NONUM: "번호 없음 · 미발송", BAD: "번호 형식 오류 · 미발송", OFF: "이 주문에서 수신 해제",
    DUP: r.dupOf ? `${r.dupOf} 항목과 동일 번호 · 1회만` : "", LOCK: "발송 프로필을 선택하면 포함됩니다" }[r.st] || "");
  let seed = 20261203;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const PH = ["", "", "010-0000-9001", "010-0000-9001", "01000009001", "010 0000 9002", "010-0000-1101", "010-12", "010-0000-1", " 010-0000-9003 ", "02-0000-0000"];
  const NM = ["", "", "예시과장", " 예시대리 ", "할다운"];
  let same = 0, diff = 0;
  for (let t = 0; t < 4000; t++) {
    const rows = [];
    rows.push({ key: "recipient", kind: "받는분", name: rnd(4) ? "故 김예시" : "이름 미입력", phone: PH[rnd(PH.length)], src: "발주정보" });
    const pf = rnd(3) ? { id: "pf1", name: "홍길동", phone: PH[rnd(PH.length)] } : null;
    rows.push({ key: "sender", kind: "보내는분", name: pf ? "예시 · 홍길동" : "발송 프로필 미선택", phone: pf ? pf.phone : "", locked: !pf, src: "발송 프로필", profile: pf });
    if (rnd(2)) rows.push({ key: "requester", kind: "주문 요청자", name: "직접요청", phone: PH[rnd(PH.length)], src: "직접 입력한 요청자" });
    for (let c = 0, n = rnd(4); c < n; c++) rows.push({ key: `ct:ct${c}`, kind: "담당자", name: `담당${c}`, phone: PH[rnd(PH.length)], contactId: `ct${c}`, auto: true, isReq: !rnd(3), src: "담당자 프로필" });
    for (let x = 0, n = rnd(6); x < n; x++) { const xo = { id: `nx${x}`, name: NM[rnd(NM.length)], phone: PH[rnd(PH.length)], on: !!rnd(3) }; rows.push({ key: `x:${xo.id}`, kind: "추가 수신자", name: tr(xo.name), phone: xo.phone, extra: xo }); }
    const off = rows.filter(() => !rnd(3)).map((r) => r.key);
    const A = oldStates(rows, off);
    const B = rosterStates(rows.map((r) => ({ ...r, on: r.extra ? !!r.extra.on : !off.includes(r.key) })));   // 새 rosterOf 와 같은 길
    const ok = A.count === B.count && A.rows.length === B.rows.length && A.rows.every((a, i) => {
      const b = B.rows[i];
      const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
      return JSON.stringify(ka) === JSON.stringify(kb) && ka.every((k) => a[k] === b[k] || JSON.stringify(a[k]) === JSON.stringify(b[k]))
        && a.extra === b.extra && a.profile === b.profile && oldNote(a) === rosterNote(b);
    });
    if (ok) same++; else { diff++; if (diff < 3) console.log("✗ ⑫ 다름", JSON.stringify(A), JSON.stringify(B)); }
  }
  eq("⑫ 옛 관리자 식과 같음(4000가지)", [same, diff], [4000, 0]);
}

console.log(`notify-roster: ${pass} 통과 · ${fail} 실패`);
if (fail) process.exit(1);
