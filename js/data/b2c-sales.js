/* ============================================================
   b2c-sales.js — 대시보드가 B2C 주문을 매출 채널로 나누는 규칙(import 0 · DOM 없음 · 순수 함수).
   명세 4.8 · 2026-12-02 운영자 답 U5 ② — **이어진 매출 채널이 있는 주문경로의 B2C 주문은 그 채널 숫자에 포함하고 B2C 숫자에서는 뺀다.**
   통합(전체)은 그대로다 — 같은 주문을 두 번 세지 않는다(통합 = B2C + B2B('일반') + 채널들).

   왜 따로 두는가: 대시보드 집계(admin-dashboard.js)는 mount 안 클로저라 node 시험이 부를 수 없다. 나누는 규칙만 여기에 꺼내
   tools/test-b2c-channels.mjs 가 불변식을 본다. 주문경로 목록(routes)은 호출부가 넘긴다(data/b2c-channels.js `b2cChannelList()`) —
   store 를 끌어오지 않아야 순환이 없다.
   ⚠️ 이어진 매출 채널은 **그때그때 지금 주문경로 값**으로 판정한다 — 매출 채널을 변경하면 지난달 숫자 · 전월 대비도 함께 변경된다
      (명세 6.4 끝 문장 · 별도 저장 없음). 사용을 끈 주문경로라도 이어진 채널은 그대로 센다(끈 주문경로의 지난 주문도 그 채널이다).
   ============================================================ */

/** 주문경로 번호 → 이어진 매출 채널(없으면 null)의 Map. */
export function salesChannelMap(routes) {
  return new Map((routes || []).map((r) => [r.id, r.salesChannel || null]));
}

/** B2C 주문 한 건이 이어진 매출 채널(없으면 null — B2C 숫자에 든다). `map` 은 salesChannelMap(routes) 또는 routes 배열. */
export function salesChannelOfOrder(order, map) {
  const m = map instanceof Map ? map : salesChannelMap(map);
  return (order && m.get(order.channelId)) || null;
}

/** B2C 주문을 나눈다 → { b2c: 이어진 채널이 없는 주문[], byChannel: { [채널]: 주문[] } }. 순서는 들어온 순서 그대로. */
export function splitB2cOrders(orders, routes) {
  const m = salesChannelMap(routes);
  const out = { b2c: [], byChannel: {} };
  (orders || []).forEach((o) => {
    const ch = salesChannelOfOrder(o, m);
    if (ch) (out.byChannel[ch] = out.byChannel[ch] || []).push(o);
    else out.b2c.push(o);
  });
  return out;
}

/** 대시보드 채널 카드 · 탭이 보이는 채널 — '일반' 이 아닌 채널 가운데 **그 채널의 거래처가 있거나** 그 채널에 이어진 주문경로가 있는 것
 *  (명세 4.8). 순서는 allChannels(CLIENT_CHANNELS) 순서. `clientChannels` = 거래처마다의 매출 채널 값(channelOf). 사용을 끈 주문경로도 센다. */
export function activeSalesChannels(allChannels, clientChannels, routes) {
  const used = new Set(clientChannels || []);
  (routes || []).forEach((r) => { if (r.salesChannel) used.add(r.salesChannel); });
  return (allChannels || []).filter((ch) => ch !== "일반" && used.has(ch));
}

/** 그 달 KPI 매출 묶음 — 호출부가 고른(그 달 · 취소 제외) B2C · B2B 주문으로.
 *  `channelOfB2b(order)` = 그 B2B 주문 거래처의 매출 채널('일반' · '고이' …).
 *  → { b2c, channel(ch), channels(), total } — 각 { count, amount }. b2c 는 이어진 채널이 없는 B2C 만, channel(ch) = 그 채널 거래처의 B2B +
 *  그 채널에 이어진 B2C('일반' = 일반 거래처의 B2B — 대시보드 B2B 카드), total = B2C 전부 + B2B 전부(나누기 전과 같다).
 *  channels() = 숫자가 있는 채널 이름(시험이 불변식 '통합 = B2C + 채널들' 을 볼 때 쓴다). 예전의 b2bAll(채널 거래처까지 든 B2B 전부)은
 *  쓰는 곳이 없어 뺐다 — B2B 카드 숫자로 오해하면 채널 거래처를 두 번 센다. */
export function kpiMonthOf({ b2cOrders = [], b2bOrders = [], routes = [], channelOfB2b = () => "일반" } = {}) {
  const amt = (o) => Number(o && o.amount) || 0;
  const sum = (a) => a.reduce((s, o) => s + amt(o), 0);
  const byChannel = {};
  const add = (ch, o) => {
    const b = (byChannel[ch] = byChannel[ch] || { count: 0, amount: 0 });
    b.count += 1;
    b.amount += amt(o);
  };
  b2bOrders.forEach((o) => add(channelOfB2b(o) || "일반", o));
  const split = splitB2cOrders(b2cOrders, routes);
  Object.entries(split.byChannel).forEach(([ch, list]) => list.forEach((o) => add(ch, o)));
  return {
    b2c: { count: split.b2c.length, amount: sum(split.b2c) },
    channel: (ch) => byChannel[ch] || { count: 0, amount: 0 },
    channels: () => Object.keys(byChannel),
    total: { count: b2cOrders.length + b2bOrders.length, amount: sum(b2cOrders) + sum(b2bOrders) },
  };
}

/** '상품별 이용 비중' 탭이 셀 B2C 주문을 고르는 판정 — 탭 키 'all' · 'b2b' · 'b2c' · 'ch:{채널}'(대시보드 state.mix 와 같은 낱말).
 *  전체 = B2C 전부 · B2B = 없음 · B2C = 이어진 채널이 없는 것 · 채널 = 그 채널에 이어진 것. 세 탭(b2b · b2c · 채널들)이 B2C 주문을 빠짐없이
 *  한 번씩 나눈다(그래서 B2B + B2C + 채널들 = 전체). */
export function mixB2cKeep(tabKey, routes) {
  const m = salesChannelMap(routes);
  if (tabKey === "all") return () => true;
  if (tabKey === "b2c") return (o) => !salesChannelOfOrder(o, m);
  if (typeof tabKey === "string" && tabKey.startsWith("ch:")) {
    const ch = tabKey.slice(3);
    return (o) => salesChannelOfOrder(o, m) === ch;
  }
  return () => false;
}
