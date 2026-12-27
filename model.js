/* THE MODEL
   build(agilityData, log) -> the warehouse right now. No screens, no storage. */
const mins = (day, time) => { const [h, m] = time.split(':'); return day * 1440 + h * 60 + +m; };
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const WHY = { short: 'Short', damaged: 'Damaged', misplaced: 'Misplaced', received: 'Received wrong', extra: 'More than expected' };

function build(base, log) {
  const S = { items: {}, locs: {}, orders: [], pos: [], reports: [], chased: {}, history: [] };
  for (const i of base.items) S.items[i.code] = { ...i, stock: { ...i.stock }, opening: sum(i.stock), home: Object.keys(i.stock).sort((a, b) => i.stock[b] - i.stock[a])[0] };
  for (const l of base.locations) S.locs[l.id] = { ...l };
  S.orders = base.orders.map(o => ({
    ...o, due: mins(o.day, o.time), pickers: [], done: null,
    changes: (o.changes || []).map(c => ({ ...c })),
    lines: o.lines.map(([item, qty], n) => ({ id: o.no + '.' + n, item, qty, picked: 0, from: {}, checks: {} }))
  }));
  S.pos = base.incoming.map(p => ({ ...p, eta: mins(p.day, p.time), lines: p.lines.map(([item, qty], n) => ({ n, item, qty, got: 0 })) }));

  let evs = [...log].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const cut = evs.map(e => e.t).lastIndexOf('reset');
  evs = evs.slice(cut + 1);
  const undone = new Set(evs.filter(e => e.t === 'undo').map(e => e.ref));

  const put = (code, loc, n) => { const s = S.items[code].stock; s[loc] = (s[loc] || 0) + n; };
  for (const e of evs) {
    if (e.t === 'undo' || undone.has(e.id)) continue;
    const o = e.order && S.orders.find(x => x.no === e.order);
    const l = o && e.line && o.lines.find(x => x.id === e.line);
    const it = e.item && S.items[e.item];
    if ((e.order && !o) || (e.line && !l) || (e.item && !it)) continue;   // refers to something no longer in Agility
    if (e.t === 'pick') {
      put(l.item, e.loc, -e.qty); l.picked += e.qty; l.from[e.loc] = (l.from[e.loc] || 0) + e.qty; l.checks = {};
      if (!o.pickers.includes(e.by)) o.pickers.push(e.by);
    } else if (e.t === 'return') {
      put(l.item, e.loc, e.qty); l.picked -= e.qty; l.from[e.loc] = (l.from[e.loc] || 0) - e.qty; l.checks = {};
    } else if (e.t === 'sendback') {
      for (const k in l.from) put(l.item, k, l.from[k]);
      l.picked = 0; l.from = {}; l.checks = {};
    } else if (e.t === 'move') { put(e.item, e.from, -e.qty); put(e.item, e.to, e.qty); }
    else if (e.t === 'count') {
      it.stock[e.loc] = e.qty;
      S.reports.push({ ...e, fixed: false });
    } else if (e.t === 'resolve') { const r = S.reports.find(r => r.id === e.ref); if (r) r.fixed = true; }
    else if (e.t === 'assign') { if (it.stock[e.loc] === undefined) it.stock[e.loc] = 0; }
    else if (e.t === 'unassign') { if (!it.stock[e.loc]) delete it.stock[e.loc]; }
    else if (e.t === 'home') { it.home = e.loc; }
    else if (e.t === 'locadd') S.locs[e.loc] = { id: e.loc, name: e.name };
    else if (e.t === 'locname') { if (S.locs[e.loc]) S.locs[e.loc].name = e.name; }
    else if (e.t === 'locoff') { if (S.locs[e.loc]) S.locs[e.loc].off = true; }
    else if (e.t === 'receive') {
      const p = S.pos.find(p => p.no === e.po), pl = p && p.lines[e.n];
      if (pl) { pl.got += e.qty; put(pl.item, e.loc, e.qty); }
    } else if (e.t === 'change') {
      l.checks = {};
      if (e.item && e.item !== l.item) { l.qty = 0; o.lines.push({ id: e.id, item: e.item, qty: e.qty, picked: 0, from: {}, checks: {} }); }
      else l.qty = e.qty;
      o.changes.push({ id: e.id, text: e.text, at: e.at });
    } else if (e.t === 'ack') { const c = o.changes.find(c => c.id === e.ref); if (c) { c.ack = e.by; c.ackAt = e.at; } }
    else if (e.t === 'check') { if (e.on) l.checks[e.f] = e.by; else delete l.checks[e.f]; }
    else if (e.t === 'done') o.done = { at: e.at, by: e.by, photo: e.photo };
    else if (e.t === 'chase') { if (e.on) S.chased[e.item] = e; else delete S.chased[e.item]; }
    S.history.push(e);
  }
  allocate(S);
  return S;
}

/* Hands stock to orders in truck-time order, then covers gaps from deliveries.
   waiting = the missing material lands before the order leaves; short = it doesn't. */
function allocate(S) {
  const free = {}, pool = {};
  S.neg = 0;
  for (const i of Object.values(S.items)) {
    i.onhand = sum(i.stock); i.need = 0; i.gap = 0; i.coming = 0; pool[i.code] = [];
    free[i.code] = Math.max(0, i.onhand);
    S.neg += Object.values(i.stock).filter(q => q < 0).reduce((a, b) => a - b, 0);
  }
  /* More put back than was ever pulled also counts as impossible (blocks a bad undo) */
  for (const o of S.orders) for (const l of o.lines) for (const q of Object.values(l.from)) if (q < 0) S.neg -= q;
  S.orders.sort((a, b) => a.due - b.due);
  for (const p of S.pos.sort((a, b) => a.eta - b.eta)) for (const l of p.lines) {
    const left = Math.max(0, l.qty - l.got);
    if (left) { pool[l.item].push({ left, po: p }); S.items[l.item].coming += left; }
  }
  for (const o of S.orders) {
    for (const l of o.lines) {
      l.st = 'ok'; l.gap = 0; l.po = null;
      if (o.done) continue;
      const need = Math.max(0, l.qty - l.picked), it = S.items[l.item];
      const got = Math.min(need, free[l.item]);
      free[l.item] -= got; it.need += need; l.gap = need - got;
      if (!l.gap) continue;
      it.gap += l.gap;
      let g = l.gap;
      for (const p of pool[l.item]) { const t = Math.min(g, p.left); if (t) { p.left -= t; g -= t; l.po = p.po; } }
      l.uncovered = g;
      l.st = g || l.po.eta > o.due ? 'short' : 'waiting';
    }
    o.open = o.changes.filter(c => !c.ack);
    o.started = o.lines.some(l => l.picked);
    o.full = o.lines.every(l => l.picked === l.qty);
    o.live = o.lines.filter(l => l.qty > 0);
    o.st = o.done ? 'loaded' : o.full ? 'check'
      : o.lines.some(l => l.st === 'short') ? 'short'
      : o.lines.some(l => l.st === 'waiting') ? 'waiting' : 'ready';
    o.checked = o.full && o.live.every(l => l.checks.item && l.checks.qty && (l.checks.color || !S.items[l.item].color));
  }
  for (const i of Object.values(S.items)) i.low = i.onhand - i.need < i.min;
}
