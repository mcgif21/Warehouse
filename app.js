/* THE SCREENS */
{
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const pl = (n, w) => n + ' ' + w + (n === 1 || w === 'each' ? '' : /x$/.test(w) ? 'es' : 's');
const LABEL = { ready: 'Ready', waiting: 'Waiting', short: 'Short', check: 'Check and load', loaded: 'Loaded' };
const TABS = [['orders', 'Orders'], ['stock', 'Stock'], ['incoming', 'Incoming'], ['locations', 'Locations'], ['office', 'Office']];
let base = null, S = null;
const ui = { tab: 'orders', sel: null, filter: '', q: '', low: false, line: {}, pick: {}, y: {}, dlg: null };
let who = 'Andre';
try { who = localStorage.getItem('yard-who') || who; } catch {}

/* ---------- small helpers ---------- */
const item = c => S.items[c];
const full = i => i.name + (i.color ? ', ' + i.color : '');
const loc = id => S.locs[id] ? S.locs[id].name : 'Unknown location';
const openLocs = () => Object.values(S.locs).filter(l => !l.off).sort((a, b) => a.name.localeCompare(b.name));
const clock = t => { const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' am' : ' pm'); };
const when = x => (x.day === 0 ? 'today' : x.day === 1 ? 'tomorrow' : 'in ' + x.day + ' days') + ' ' + clock(x.time);
const stamp = t => new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const sw = (i, xl) => `<span class="sw${xl ? ' xl' : ''}${/^(HDZ|SAR|STR)/.test(i.code) ? '' : ' flat'}" style="--c:${/^#[0-9a-f]{6}$/i.test(i.hex) ? i.hex : '#888'}" aria-hidden="true"></span>`;
const btn = (a, label, d = {}, cls = '', more = '') => `<button type="button" class="${cls}" data-a="${a}" ${Object.entries(d).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')} ${more}>${label}</button>`;
const img = p => { if (!p) return ''; const src = p.asset ? '/_blob/' + encodeURIComponent(p.asset) : /^data:image\/jpeg/.test(p.data || '') ? p.data : ''; return src ? `<img class="shot" src="${esc(src)}" alt="Attached photo">` : ''; };
const off = () => Log.ready ? '' : 'disabled';
/* Where an item is kept, the first-look spot first */
const spots = i => Object.keys(i.stock).sort((a, b) => (b === i.home) - (a === i.home) || i.stock[b] - i.stock[a]);
const gapText = l => {
  const i = item(l.item), n = `${l.gap} short: ${full(i)}`;
  if (!l.po) return n + '. Nothing on order';
  return `${n}. ${l.uncovered ? 'Only part is' : 'Due'} ${l.uncovered ? 'due ' : ''}${when(l.po)}`;
};

/* ---------- orders ---------- */
function vOrders() {
  const today = S.orders.filter(o => o.day === 0), n = s => today.filter(o => s.includes(o.st)).length;
  const held = n(['short', 'waiting']), left = today.filter(o => o.st !== 'loaded').length;
  const title = !left ? 'Every order for today is loaded' : held ? `${held} of today's ${left} open orders can't be filled yet` : `All ${left} open orders can be filled`;
  const F = [['ready', 'Ready', ['ready', 'check']], ['waiting', 'Waiting', ['waiting']], ['short', 'Short', ['short']], ['loaded', 'Loaded', ['loaded']]];
  const show = S.orders.filter(o => !ui.filter || F.find(f => f[0] === ui.filter)[2].includes(o.st));
  const groups = [
    ['Needs material', show.filter(o => o.day === 0 && ['short', 'waiting'].includes(o.st))],
    ['Pull these now', show.filter(o => o.day === 0 && ['ready', 'check'].includes(o.st))],
    ['Coming up', show.filter(o => o.day > 0 && o.st !== 'loaded')],
    ['Loaded', show.filter(o => o.st === 'loaded')]].filter(g => g[1].length);
  const sel = S.orders.find(o => o.no === ui.sel) || (groups[0] ? groups[0][1][0] : S.orders[0]);
  const row = o => `<li><a href="#order-${esc(o.no)}" class="${o === sel ? 'sel' : ''}">
    <span class="time">${clock(o.time).replace(' ', '<br>')}</span>
    <span><span class="name">${esc(o.customer)}</span><br><span class="small">${esc(o.no)} · ${pl(o.live.length, 'item')} · ${esc(o.how)}</span>
    ${o.lines.filter(l => l.gap).map(l => `<br><span class="miss ${l.st === 'waiting' ? 'w' : ''}">${esc(gapText(l))}</span>`).join('')}
    ${o.open.length && !o.done ? '<br><span class="miss">Order changed. Needs a confirm</span>' : ''}</span>
    <span class="tag ${o.st}">${o.st === 'ready' && o.started ? 'Pulling' : LABEL[o.st]}</span></a></li>`;
  return `<div class="two ${ui.sel ? 'has' : ''}"><section class="lst scrolls" id="scroller"><h1>${title}</h1>
    <p class="sub">Shortages count every order ahead of it, in truck order. All data is made up.</p>
    <div class="filters">${F.map(([k, l, s]) => btn('filter', `<span class="big">${n(s)}</span>${l}`, { f: k }, '', `aria-pressed="${ui.filter === k}"`)).join('')}</div>
    ${groups.map(([t, os]) => `<h2>${t}</h2><ul class="list">${os.map(row).join('')}</ul>`).join('') || '<p class="pad">No orders in this group.</p>'}
  </section><section class="detail">${sel ? vOrder(sel) : ''}</section></div>`;
}

function vOrder(o) {
  const locked = o.open.length > 0, checking = o.st === 'check';
  const active = o.lines.find(l => l.id === ui.line[o.no]) || o.lines.find(l => l.picked !== l.qty);
  const doneN = o.live.filter(l => l.picked === l.qty).length;
  return `<a class="back" href="#orders">Back to orders</a>
  <h1>${esc(o.customer)}</h1>
  <p class="sub">${esc(o.no)} · ${esc(o.how)} ${when(o)} · ${doneN} of ${o.live.length} items pulled${o.pickers.length ? ' · Pulled by ' + esc(o.pickers.join(', ')) : ''}</p>
  ${o.changes.length && !o.done ? o.changes.map(c => c.ack ? `<p class="note small">Change confirmed by ${esc(c.ack)}: ${esc(c.text)}</p>`
    : `<div class="note red"><h3>This order changed</h3><p>${esc(c.text)}</p>${btn('ack', 'Got it', { order: o.no, ref: c.id }, 'go', off() + ' style="margin-top:10px"')}</div>`).join('') : ''}
  ${o.done ? `<div class="note"><h3>Loaded</h3><p>By ${esc(o.done.by)}, ${stamp(o.done.at)}</p>${img(o.done.photo)}</div>` : ''}
  ${checking && !locked ? `<div class="note"><h3>Check each line, then load</h3><p>Tap item, color and count one at a time.${o.pickers.includes(who) ? ' You pulled this order, so a second person should check it.' : ''}</p></div>` : ''}
  <ul class="lines">${o.lines.map(l => vLine(o, l, l === active, locked, checking)).join('')}</ul>
  ${checking ? btn('finish', 'Finish loading', { order: o.no }, 'go wide', o.checked && !locked && Log.ready ? '' : 'disabled') + (o.checked ? '' : '<p class="small" style="margin-top:8px">Unlocks when every line is checked.</p>') : ''}`;
}

function vLine(o, l, active, locked, checking) {
  const i = item(l.item), rem = l.qty - l.picked;
  const head = `${sw(i)}<span class="t"><span class="name">${esc(i.name)}</span><br><span class="small">${esc([i.color, i.code].filter(Boolean).join(' · '))}</span>
    ${l.gap ? `<br><span class="miss ${l.st === 'waiting' ? 'w' : ''}">${l.po ? `${l.gap} short, ${l.uncovered ? 'part due' : 'due'} ${when(l.po)} on ${esc(l.po.no)}` : `${l.gap} short, nothing on order`}</span>` : ''}</span>
    <span class="qty">${l.qty === 0 ? 'Off' : l.picked + '/' + l.qty}<small>${l.qty === 0 ? 'removed' : i.unit === 'each' ? 'each' : pl(l.qty, i.unit).replace(/^\d+ /, '')}</small></span>`;
  if (o.done || (l.qty === 0 && !l.picked)) return `<li><div class="lh donel">${head}</div></li>`;
  if (checking && l.qty) {
    const c = (f, label, v) => btn('check', `<small>${label}</small>${esc(v)}`, { order: o.no, line: l.id, f }, '', `aria-pressed="${!!l.checks[f]}" ${locked ? 'disabled' : off()}`);
    return `<li><div class="lh">${head}</div><div class="chk">${c('item', 'Item', i.name)}${i.color ? c('color', 'Color', i.color) : ''}${c('qty', 'Count', pl(l.qty, i.unit))}</div>
      ${btn('sendback', 'Wrong. Put it back and pull again', { order: o.no, line: l.id }, 'link', locked ? 'disabled' : off())}</li>`;
  }
  const body = !active ? '' : rem < 0 ? vReturn(o, l, i, -rem, locked) : rem > 0 ? vPull(o, l, i, rem, locked) : '';
  return `<li>${rem === 0 ? `<div class="lh donel">${head}</div>` : `<button type="button" class="lh" data-a="line" data-order="${esc(o.no)}" data-line="${esc(l.id)}" aria-expanded="${active}">${head}</button>`}${body}</li>`;
}

const pickOf = (l, i, rem) => {
  const p = ui.pick[l.id] || {}, sp = spots(i).filter(k => i.stock[k] > 0);
  const at = sp.includes(p.loc) ? p.loc : sp[0], max = at ? Math.min(rem, i.stock[at]) : 0;
  return { sp, at, max, qty: Math.max(1, Math.min(max, p.qty || max)) };
};
const stepper = (l, qty, max) => `<div class="step">${btn('step', '−', { line: l.id, d: -1, max }, '', 'aria-label="One less"')}<input id="q-${esc(l.id)}" data-qty="${esc(l.id)}" data-max="${max}" inputmode="numeric" value="${qty}" aria-label="Quantity">${btn('step', '+', { line: l.id, d: 1, max }, '', 'aria-label="One more"')}</div>`;

function vPull(o, l, i, rem, locked) {
  const p = pickOf(l, i, rem), dis = locked ? 'disabled' : off();
  const report = btn('dlg', 'The shelf is wrong', { type: 'count', item: l.item, loc: p.at || i.home || '' }, 'link');
  if (!p.sp.length) return `<div class="work"><p>None on the shelf.</p>${report}</div>`;
  return `<div class="work"><p class="small">${locked ? 'Confirm the change above before pulling.' : l.gap ? `Earlier orders are counting on this stock. ${pl(rem, i.unit)} still needed here.` : 'Where are you taking it from?'}</p>
    <div class="locs">${p.sp.map(k => btn('from', `<b>${i.stock[k]}</b>${esc(loc(k))}`, { line: l.id, loc: k }, '', `aria-pressed="${k === p.at}"`)).join('')}</div>
    <div class="pull">${stepper(l, p.qty, p.max)}${btn('pull', `Pull <span id="n-${esc(l.id)}">${p.qty}</span> from ${esc(loc(p.at))}`, { order: o.no, line: l.id }, 'go', dis)}</div>${report}</div>`;
}
function vReturn(o, l, i, extra, locked) {
  const from = Object.keys(l.from).filter(k => l.from[k] > 0);
  return `<div class="work"><p>The order now needs fewer. Put ${pl(extra, i.unit)} back.</p><div class="row">${from.map(k => { const n = Math.min(extra, l.from[k]); return btn('putback', `Put ${n} back in ${esc(loc(k))}`, { order: o.no, line: l.id, loc: k, n }, 'go', locked ? 'disabled' : off()); }).join('')}</div></div>`;
}

/* ---------- stock ---------- */
function vStock() {
  const words = ui.q.toLowerCase().split(/\s+/).filter(Boolean);
  const all = Object.values(S.items);
  const list = all.filter(i => (!ui.low || i.low) && words.every(w => (full(i) + ' ' + i.code + ' ' + Object.keys(i.stock).map(loc).join(' ')).toLowerCase().includes(w)));
  const sel = S.items[ui.sel] || list[0];
  return `<div class="two ${ui.sel ? 'has' : ''}"><section class="lst scrolls" id="scroller"><h1>Find an item</h1>
    <input type="search" id="q" value="${esc(ui.q)}" placeholder="Item, color, code or location" aria-label="Search stock" autocomplete="off">
    ${btn('low', `Running low (${all.filter(i => i.low).length})`, {}, '', `aria-pressed="${ui.low}"`)}
    <ul class="list">${list.map(i => `<li><a href="#item-${esc(i.code)}" class="${i === sel ? 'sel' : ''}">${sw(i)}<span><span class="name">${esc(i.name)}</span><br><span class="small">${esc(i.color || i.code)}</span>
      <br><span class="small">${esc(spots(i).map(k => loc(k) + ' ' + i.stock[k]).join(' · ') || 'No location set')}</span></span><span class="qty">${i.onhand}${i.coming ? `<small>+${i.coming} due</small>` : ''}</span></a></li>`).join('')}</ul>
    ${list.length ? '' : '<p class="pad">Nothing matches. Try fewer words.</p>'}</section>
  <section class="detail">${sel ? vItem(sel) : ''}</section></div>`;
}
function vItem(i) {
  const sp = spots(i), top = Math.max(1, ...Object.values(i.stock)), dis = off();
  const wants = S.orders.filter(o => !o.done && o.lines.some(l => l.item === i.code && l.qty > l.picked));
  const pos = S.pos.flatMap(p => p.lines.filter(l => l.item === i.code && l.got < l.qty).map(l => [p, l]));
  const hist = S.history.filter(e => about(e) === i.code).slice(-8).reverse();
  return `<a class="back" href="#stock">Back to stock</a>${sw(i, 1)}<h1 style="margin-top:14px">${esc(full(i))}</h1><p class="sub">${esc(i.code)} · counted by the ${esc(i.unit === 'each' ? 'piece' : i.unit)}</p>
  <div class="facts"><div><b>${i.onhand}</b>on the shelf</div><div><b>${i.need}</b>still to pull</div><div class="${i.gap ? 'bad' : ''}"><b>${Math.max(0, i.onhand - i.need)}</b>left over</div><div><b>${i.coming}</b>on the way</div></div>
  <p class="small">Agility started at ${i.opening}.${i.low ? ` Below the minimum of ${i.min} once open orders are pulled.` : ''}</p>
  <h2>Where to find it</h2><ul class="plain">${sp.map(k => `<li><div class="split"><div><span class="name">${esc(loc(k))}</span>${k === i.home ? ' <span class="tag ready">Look here first</span>' : ''}<div class="bar"><i style="width:${Math.max(0, i.stock[k]) / top * 100}%"></i></div></div><span class="qty">${i.stock[k]}</span></div>
    ${i.stock[k] < 0 ? '<p class="miss">More was pulled than recorded here. Count it.</p>' : ''}
    <div class="row gap">${i.stock[k] > 0 ? btn('dlg', 'Move', { type: 'move', item: i.code, loc: k }, '', dis) : ''}${btn('dlg', 'Fix count', { type: 'count', item: i.code, loc: k }, '', dis)}${k === i.home ? '' : btn('home', 'Look here first', { item: i.code, loc: k }, '', dis)}${i.stock[k] === 0 ? btn('unassign', 'Remove', { item: i.code, loc: k }, '', dis) : ''}</div></li>`).join('') || '<li>No location set.</li>'}</ul>
  ${btn('dlg', 'Add a location', { type: 'assign', item: i.code }, 'go', dis)}
  ${wants.length ? `<h2>Orders that need it</h2><ul class="plain">${wants.map(o => `<li class="split"><a class="link" href="#order-${esc(o.no)}" style="color:var(--link)">${esc(o.customer)}, ${when(o)}</a><b>${o.lines.filter(l => l.item === i.code).reduce((a, l) => a + Math.max(0, l.qty - l.picked), 0)}</b></li>`).join('')}</ul>` : ''}
  ${pos.length ? `<h2>On the way</h2><ul class="plain">${pos.map(([p, l]) => `<li class="split"><span>${esc(p.supplier)}, ${when(p)}<br><span class="small">${esc(p.no)}</span></span><b>${l.qty - l.got}</b></li>`).join('')}</ul>` : ''}
  ${hist.length ? `<h2>Recent activity</h2>${vHist(hist)}` : ''}`;
}

/* ---------- incoming ---------- */
function vIncoming() {
  const live = S.pos.filter(p => p.lines.some(l => l.got < l.qty)), done = S.pos.filter(p => !live.includes(p));
  const helps = code => S.orders.filter(o => o.lines.some(l => l.item === code && l.gap)).map(o => o.customer + ' ' + clock(o.time));
  const card = p => `<li><h3>${esc(p.supplier)}, ${when(p)}</h3><p class="small">${esc(p.no)}</p><ul class="plain" style="margin-top:8px">${p.lines.map(l => { const i = item(l.item), h = helps(l.item); return `<li><div class="split" style="align-items:center">${`<div class="row" style="flex-wrap:nowrap">${sw(i)}<span><span class="name">${esc(full(i))}</span><br><span class="small">${l.got ? l.got + ' of ' + l.qty + ' received' : pl(l.qty, i.unit)}</span>${h.length && l.got < l.qty ? `<br><span class="miss w">Holding up ${esc(h.join(', '))}</span>` : ''}</span></div>`}
    ${l.got < l.qty ? btn('dlg', 'Receive', { type: 'receive', po: p.no, n: l.n }, 'go', off()) : '<span class="tag ready">Received</span>'}</div></li>`; }).join('')}</ul></li>`;
  return `<h1>${live.length ? pl(live.length, 'delivery').replace('deliverys', 'deliveries') + ' on the way' : 'No deliveries left'}</h1><p class="sub">Receive an item into a location and any order waiting on it updates right away.</p>
    <div class="cols"><ul class="plain" style="margin-top:20px">${live.map(card).join('')}</ul>${done.length ? `<div><h2>Fully received</h2><ul class="plain">${done.map(card).join('')}</ul></div>` : ''}</div>`;
}

/* ---------- locations ---------- */
function vLocations() {
  const at = S.locs[ui.sel];
  if (at) {
    const here = Object.values(S.items).filter(i => i.stock[at.id] !== undefined).sort((a, b) => b.stock[at.id] - a.stock[at.id]);
    return `<a class="back" style="display:inline-block" href="#locations">Back to locations</a><h1>${esc(at.name)}</h1><p class="sub">${pl(here.length, 'item')} kept here${at.off ? '. No longer in use' : ''}</p>
    <div class="row gap">${btn('dlg', 'Put an item here', { type: 'puthere', loc: at.id }, 'go', off())}${btn('dlg', 'Rename', { type: 'locname', loc: at.id }, '', off())}${at.off ? '' : btn('locoff', 'Stop using', { loc: at.id }, '', here.length ? 'disabled title="Move everything out first"' : off())}</div>
    ${here.length ? '' : '<p class="note">Empty.</p>'}
    <ul class="list" style="margin-top:14px">${here.map(i => `<li><a href="#item-${esc(i.code)}">${sw(i)}<span><span class="name">${esc(full(i))}</span><br><span class="small">${esc(i.code)}${i.home === at.id ? ' · first place to look' : ''}</span></span><span class="qty">${i.stock[at.id]}<small>of ${i.onhand}</small></span></a></li>`).join('')}</ul>`;
  }
  return `<h1>Warehouse locations</h1><p class="sub">Open one to see what is kept there. An item can live in several.</p>
  <ul class="list" style="margin:16px 0">${openLocs().map(l => { const here = Object.values(S.items).filter(i => i.stock[l.id] !== undefined); return `<li><a href="#location-${esc(l.id)}"><span class="row" style="gap:3px;width:130px;flex-wrap:nowrap;overflow:hidden">${here.slice(0, 3).map(i => sw(i)).join('')}</span><span class="name" style="font-size:19px">${esc(l.name)}</span><span class="qty">${here.length}<small>${here.length === 1 ? 'item' : 'items'}</small></span></a></li>`; }).join('')}</ul>
  ${btn('dlg', 'Add a new location', { type: 'locadd' }, 'go', off())}`;
}

/* ---------- office ---------- */
function vOffice() {
  const need = Object.values(S.items).filter(i => i.gap), bad = S.reports.filter(r => !r.fixed), fixed = S.reports.filter(r => r.fixed).length;
  const unack = S.orders.filter(o => !o.done).flatMap(o => o.open.map(c => [o, c]));
  return `<h1>Office desk</h1><p class="sub">What the crew needs from the office, updated as they work.</p>
  <div class="cols"><div>
  <h2>Material to chase</h2><ul class="plain">${need.map(i => { const os = S.orders.filter(o => o.lines.some(l => l.item === i.code && l.gap)), ls = os.flatMap(o => o.lines.filter(l => l.item === i.code && l.gap)), late = ls.some(l => l.st === 'short'), c = S.chased[i.code], po = ls.map(l => l.po).filter(Boolean).pop();
    return `<li><div class="split"><div><span class="name">${i.gap} ${esc(full(i))}</span> <span class="tag ${late ? 'short' : 'waiting'}">${late ? (po ? 'Arrives too late' : 'Not on order') : 'Arrives in time'}</span><br><span class="small">${esc(os.map(o => o.customer + ', ' + when(o)).join('; '))}${po ? `. ${esc(po.no)} due ${when(po)}` : ''}</span>${c ? `<br><span class="small">Supplier called by ${esc(c.by)}, ${stamp(c.at)}</span>` : ''}</div>${btn('chase', c ? 'Called' : 'Mark called', { item: i.code }, '', `aria-pressed="${!!c}" ${off()}`)}</div></li>`; }).join('') || '<li>Nothing missing.</li>'}</ul>
  <h2>Counts to correct in Agility</h2><ul class="plain">${bad.map(r => `<li><div class="split"><div><span class="name">${esc(full(item(r.item)))}</span><br>${esc(loc(r.loc))}: ${r.was} is really ${r.qty}<br><span class="small">${esc(WHY[r.why] || '')}. ${esc(r.by)}, ${stamp(r.at)}${r.note ? '. ' + esc(r.note) : ''}</span>${img(r.photo)}</div>${btn('resolve', 'Corrected', { ref: r.id }, 'go', off())}</div></li>`).join('') || '<li>No wrong counts reported.</li>'}</ul>${fixed ? `<p class="small">${fixed} already corrected.</p>` : ''}
  <h2>Order changes</h2><ul class="plain">${unack.map(([o, c]) => `<li><span class="tag short">Not confirmed</span> <span class="name">${esc(o.customer)}</span>, ${when(o)}<br><span class="small">${esc(c.text)}</span></li>`).join('') || '<li>The crew has confirmed every change.</li>'}</ul>
  ${btn('dlg', 'Change an order', { type: 'change' }, 'go', off())}</div>
  <div><h2>Activity</h2><p class="small">Later, each of these can be written back to Agility.</p>${S.history.length ? vHist(S.history.filter(e => e.t !== 'check').slice(-25).reverse()) : '<p class="note">Nothing yet. Pull something from an order.</p>'}
  <h2>Demo data</h2><p class="small" style="margin-bottom:10px">Put all orders, stock and locations back to the start.</p>${btn('dlg', 'Reset the demo', { type: 'reset' }, '', off())}</div></div>`;
}

/* ---------- history ---------- */
const UNDO = ['pick', 'return', 'move', 'count', 'receive', 'assign', 'unassign', 'home'];
const lineOf = e => { const o = S.orders.find(o => o.no === e.order); return o && o.lines.find(l => l.id === e.line); };
const about = e => e.item || (lineOf(e) || {}).item || (e.t === 'receive' ? (S.pos.find(p => p.no === e.po) || { lines: [] }).lines[e.n]?.item : null);
function say(e) {
  const i = item(about(e)), n = i ? full(i) : '';
  return { pick: () => `pulled ${e.qty} ${n} from ${loc(e.loc)} for ${e.order}`, return: () => `put ${e.qty} ${n} back in ${loc(e.loc)}`, sendback: () => `sent ${n} on ${e.order} back to be pulled again`,
    move: () => `moved ${e.qty} ${n} from ${loc(e.from)} to ${loc(e.to)}`, count: () => `counted ${e.qty} ${n} in ${loc(e.loc)}, was ${e.was}`, resolve: () => 'marked a count corrected in Agility',
    assign: () => `added ${loc(e.loc)} for ${n}`, unassign: () => `removed ${loc(e.loc)} for ${n}`, home: () => `made ${loc(e.loc)} the first place to look for ${n}`,
    locadd: () => `added the location ${e.name}`, locname: () => `renamed a location to ${e.name}`, locoff: () => `stopped using ${loc(e.loc)}`,
    receive: () => `received ${e.qty} ${n} into ${loc(e.loc)}`, change: () => `changed ${e.order}. ${e.text}`, ack: () => `confirmed a change on ${e.order}`,
    check: () => `${e.on ? 'checked' : 'unchecked'} ${{ item: 'item', color: 'color', qty: 'count' }[e.f]} for ${n} on ${e.order}`, done: () => `finished loading ${e.order}`, chase: () => `${e.on ? 'called' : 'cleared the call'} about ${n}` }[e.t]?.() || e.t;
}
const vHist = es => `<ul class="plain">${es.map(e => `<li class="split"><span><b>${esc(e.by)}</b> ${esc(say(e))}<br><span class="small">${stamp(e.at)}</span></span>${UNDO.includes(e.t) ? btn('undo', 'Undo', { ref: e.id }, '', off()) : ''}</li>`).join('')}</ul>`;

/* ---------- drawing ---------- */
const sig = el => el.id ? '#' + el.id : el.dataset && el.dataset.a ? JSON.stringify(el.dataset) : '';
function render() {
  const mode = { shared: ['Live on every phone', 1], device: ['Saved on this device only', 1], slow: ["Can't reach shared data yet", 0], lost: ['Connection lost. Reopen the page', 0], connecting: ['Connecting', 0] }[Log.mode];
  $('mode').textContent = mode[0]; $('mode').className = mode[1] ? 'on' : '';
  if (!base) return;
  S = build(base, Log.events);
  const alerts = S.orders.filter(o => !o.done && o.open.length).length, desk = S.reports.filter(r => !r.fixed).length;
  $('nav').innerHTML = TABS.map(([k, l]) => { const n = k === 'orders' ? alerts : k === 'office' ? desk : 0; return `<a href="#${k}" ${ui.tab === k ? 'aria-current="page"' : ''}>${l}${n ? `<b aria-label="${n} need attention">${n}</b>` : ''}</a>`; }).join('');
  const main = $('main'), a = document.activeElement, inside = main.contains(a), key = inside ? sig(a) : '', caret = inside && a.selectionStart, sc = $('scroller') ? $('scroller').scrollTop : 0;
  main.innerHTML = { orders: vOrders, stock: vStock, incoming: vIncoming, locations: vLocations, office: vOffice }[ui.tab]();
  if ($('scroller')) $('scroller').scrollTop = sc;
  if (key) {
    const el = key[0] === '#' ? $(key.slice(1)) : [...main.querySelectorAll('[data-a]')].find(x => sig(x) === key);
    if (el) { el.focus({ preventScroll: true }); if (typeof caret === 'number' && el.setSelectionRange) try { el.setSelectionRange(caret, caret); } catch {} }
  }
}
function route() {
  const h = location.hash.slice(1), m = h.match(/^(order|item|location)-(.+)$/), was = ui.tab + (ui.sel ? '+' : '');
  if (!ui.sel) ui.y[ui.tab] = scrollYLast;
  if (m) { ui.tab = { order: 'orders', item: 'stock', location: 'locations' }[m[1]]; ui.sel = m[2]; }
  else { ui.tab = TABS.some(t => t[0] === h) ? h : 'orders'; ui.sel = null; }
  render();
  scrollTo(0, !ui.sel && was === ui.tab + '+' ? ui.y[ui.tab] || 0 : 0);
}
let scrollYLast = 0;
addEventListener('scroll', () => { scrollYLast = scrollY; }, { passive: true });

let tt;
function toast(msg, ref) {
  clearTimeout(tt);
  $('toast').innerHTML = `<div><span>${esc(msg)}</span>${ref ? btn('undo', 'Undo', { ref }) : ''}</div>`;
  tt = setTimeout(() => { $('toast').innerHTML = ''; }, 8000);
}
let busy = false;
async function save(e, msg) {
  if (busy || !Log.ready) return false;
  busy = true;
  try { const id = await Log.add({ ...e, by: who }); if (msg) toast(msg(), UNDO.includes(e.t) ? id : null); return true; }
  catch (x) { toast(x && x.code === 'invalid_argument' ? 'Not saved. You can view this app but not change it.' : 'Not saved. Check the signal and try again.'); return false; }
  finally { busy = false; }
}

/* ---------- dialogs ---------- */
const locOpts = (skip, sel) => openLocs().filter(l => l.id !== skip).map(l => `<option value="${esc(l.id)}" ${l.id === sel ? 'selected' : ''}>${esc(l.name)}</option>`).join('');
const num = (id, label, v, max) => `<label for="${id}">${label}</label><input id="${id}" inputmode="numeric" value="${v}" ${max ? `data-max="${max}"` : ''} autocomplete="off">`;
const readN = (id, min, max) => { const v = $(id).value.trim(), n = Number(v); if (!/^\d+$/.test(v) || n < min || n > max) throw Error(max < 1e6 ? `Enter a whole number from ${min} to ${max}.` : `Enter a whole number, ${min} or more.`); return n; };
const nameV = skip => { const v = $('f-name').value.trim(); if (!v) throw Error('Enter a name.'); if (Object.values(S.locs).some(l => l.id !== skip && !l.off && l.name.toLowerCase() === v.toLowerCase())) throw Error('That location already exists.'); return v; };
const photoIn = label => Log.photos ? `<label for="f-photo">${label}</label><input id="f-photo" type="file" accept="image/*">` : '';
const lastQty = (code, l) => item(code).stock[l] || 0;
const D = {
  move: { h: 'Move stock', ok: 'Move', b: d => `<p class="sub">${esc(full(item(d.item)))}, from ${esc(loc(d.loc))}</p><label for="f-to">To</label><select id="f-to">${locOpts(d.loc)}</select>${num('f-qty', `How many (${lastQty(d.item, d.loc)} there)`, lastQty(d.item, d.loc))}`,
    go: d => { const qty = readN('f-qty', 1, lastQty(d.item, d.loc)), to = $('f-to').value; return [{ t: 'move', item: d.item, from: d.loc, to, qty }, () => `Moved ${qty} to ${loc(to)}`]; } },
  count: { h: 'Report a wrong count', ok: 'Save count and tell the office', b: d => `<p class="sub">${esc(full(item(d.item)))}</p><label for="f-loc">Location</label><select id="f-loc">${locOpts(null, d.loc)}</select>
      <fieldset><legend>What happened</legend><div class="radios">${Object.entries(WHY).map(([k, v], n) => `<label><input type="radio" name="why" id="f-why-${k}" value="${k}" ${n ? '' : 'checked'}><span>${v}</span></label>`).join('')}</div></fieldset>
      ${num('f-qty', 'Good ones actually there', '')}<p class="small" id="f-exp"></p><label for="f-note">Note (optional)</label><input id="f-note" maxlength="200">${photoIn('Photo (optional)')}`,
    init: d => { const f = () => { $('f-exp').textContent = `The app expects ${lastQty(d.item, $('f-loc').value)}.`; }; $('f-loc').onchange = f; f(); },
    go: async d => { const qty = readN('f-qty', 0, 1e6), l = $('f-loc').value, was = lastQty(d.item, l), photo = await grab(); return [{ t: 'count', item: d.item, loc: l, qty, was, why: document.querySelector('[name=why]:checked').value, note: $('f-note').value.trim(), photo }, () => `${loc(l)} is now ${qty}. The office has been told`]; } },
  assign: { h: 'Add a location', ok: 'Add', b: d => `<p class="sub">${esc(full(item(d.item)))} can also be found in:</p><label for="f-loc">Location</label><select id="f-loc">${openLocs().filter(l => item(d.item).stock[l.id] === undefined).map(l => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join('')}</select><p class="small" style="margin-top:8px">It starts at 0. Use Move or Fix count to put stock there.</p>`,
    go: d => { const l = $('f-loc').value; if (!l) throw Error('It is already in every location.'); return [{ t: 'assign', item: d.item, loc: l }, () => `Added ${loc(l)}`]; } },
  puthere: { h: 'Put an item here', ok: 'Add', b: d => `<label for="f-item">Item</label><select id="f-item">${Object.values(S.items).filter(i => i.stock[d.loc] === undefined).map(i => `<option value="${esc(i.code)}">${esc(full(i))}</option>`).join('')}</select><p class="small" style="margin-top:8px">It starts at 0. Open the item to move stock in.</p>`,
    go: d => { const c = $('f-item').value; if (!c) throw Error('Every item is already here.'); return [{ t: 'assign', item: c, loc: d.loc }, () => `Added ${full(item(c))}`]; } },
  locadd: { h: 'Add a new location', ok: 'Add', b: () => '<label for="f-name">Name</label><input id="f-name" maxlength="40" placeholder="Commercial Rack 3">', go: () => { const name = nameV(); return [{ t: 'locadd', loc: 'L' + Date.now().toString(36), name }, () => `Added ${name}`]; } },
  locname: { h: 'Rename location', ok: 'Rename', b: d => `<label for="f-name">Name</label><input id="f-name" maxlength="40" value="${esc(loc(d.loc))}">`, go: d => { const name = nameV(d.loc); return [{ t: 'locname', loc: d.loc, name }, () => `Renamed to ${name}`]; } },
  receive: { h: 'Receive delivery', ok: 'Receive', b: d => { const l = S.pos.find(p => p.no === d.po).lines[d.n], i = item(l.item); return `<p class="sub">${esc(full(i))}</p>${num('f-qty', `How many arrived (${l.qty - l.got} expected)`, l.qty - l.got)}<label for="f-loc">Put it in</label><select id="f-loc">${locOpts(null, i.home)}</select><p class="small" style="margin-top:8px">If fewer arrive, the rest stays on order.</p>`; },
    go: d => { const l = S.pos.find(p => p.no === d.po).lines[d.n], qty = readN('f-qty', 1, 1e6 - 1), at = $('f-loc').value; return [{ t: 'receive', po: d.po, n: +d.n, qty, loc: at }, () => `Received ${qty} into ${loc(at)}`]; } },
  change: { h: 'Change an order', ok: 'Send to the crew', b: () => `<label for="f-order">Order</label><select id="f-order">${S.orders.filter(o => !o.done).map(o => `<option value="${esc(o.no)}">${esc(o.customer)}, ${when(o)}</option>`).join('')}</select><label for="f-line">Item</label><select id="f-line"></select><label for="f-swap">Send this instead (optional)</label><select id="f-swap"></select>${num('f-qty', 'New quantity (0 takes it off)', '')}`,
    init: () => { const lines = () => { const o = S.orders.find(o => o.no === $('f-order').value); if (!o) return; $('f-line').innerHTML = o.live.map(l => `<option value="${esc(l.id)}">${esc(full(item(l.item)))} (${l.qty})</option>`).join(''); one(); };
        const one = () => { const l = lineOf({ order: $('f-order').value, line: $('f-line').value }); if (!l) return; $('f-qty').value = l.qty; $('f-swap').innerHTML = '<option value="">No, same item</option>' + Object.values(S.items).filter(i => i.code !== l.item).map(i => `<option value="${esc(i.code)}">${esc(full(i))}</option>`).join(''); };
        $('f-order').onchange = lines; $('f-line').onchange = one; lines(); },
    go: () => { const order = $('f-order').value, line = $('f-line').value, l = lineOf({ order, line }), sw = $('f-swap').value; if (!l) throw Error('Pick an item.');
      const qty = readN('f-qty', sw ? 1 : 0, 1e6); if (!sw && qty === l.qty) throw Error('Nothing changed yet.');
      const n = full(item(l.item)), text = sw ? `${n} (${l.qty}) is now ${full(item(sw))} (${qty})` : qty ? `${n}: ${l.qty} is now ${qty}` : `${n} is off the order`;
      return [{ t: 'change', order, line, qty, text, ...(sw ? { item: sw } : {}) }, () => 'Sent. The crew has to confirm it']; } },
  finish: { h: 'Finish loading', ok: 'Mark loaded', b: () => `<p class="sub">Take a photo of the finished order so there is a record of what left.</p>${photoIn('Photo of the order')}`, go: async d => { const photo = await grab(); return [{ t: 'done', order: d.order, photo }, () => `${d.order} is loaded`]; } },
  reset: { h: 'Reset the demo?', ok: 'Reset everything', b: () => `<p class="sub">This clears every pull, move, count, photo and new location${Log.mode === 'shared' ? ' for everyone using the app' : ''}. It can't be undone.</p>`, go: async () => { await Log.reset(who); ui.pick = {}; ui.line = {}; return null; } }
};
async function grab() {
  const f = $('f-photo') && $('f-photo').files[0];
  if (!f) return null;
  try { return await Log.photo(f); } catch (x) { throw Error((x && x.message) || 'That photo could not be saved. Try a JPEG.'); }
}
function openDlg(d, vals) {
  const def = D[d.type]; ui.dlg = d;
  $('dlg').innerHTML = `<form><h2 id="dlgh">${def.h}</h2>${def.b(d)}<p id="err" role="alert"></p><div class="row gap"><button class="go" id="f-ok">${def.ok}</button>${btn('close', 'Cancel')}</div></form>`;
  if (def.init) def.init(d);
  if (vals) for (const [k, v] of vals) { const e = $(k); if (!e) continue; if (e.type === 'radio') e.checked = v; else { e.value = v; if (e.onchange) e.onchange(); } }
  if (!$('dlg').open) $('dlg').showModal();
}
$('dlg').addEventListener('close', () => { ui.dlg = null; });
$('dlg').addEventListener('submit', async ev => {
  ev.preventDefault();
  const d = ui.dlg, ok = $('f-ok'); if (!d || ok.disabled) return;
  ok.disabled = true; $('err').textContent = '';
  try { const r = await D[d.type].go(d); if (!r) { $('dlg').close(); toast('The demo is back to the start'); render(); } else if (await save(...r)) $('dlg').close(); else $('err').textContent = 'Not saved. Try again.'; }
  catch (x) { $('err').textContent = x.message || 'Something went wrong. Try again.'; }
  ok.disabled = false;
});

/* ---------- taps ---------- */
const find = d => { const o = S.orders.find(o => o.no === d.order); return [o, o && o.lines.find(l => l.id === d.line)]; };
const byLine = id => S.orders.flatMap(o => o.lines).find(l => l.id === id);
const A = {
  filter: d => { ui.filter = ui.filter === d.f ? '' : d.f; render(); },
  low: () => { ui.low = !ui.low; render(); },
  line: d => { ui.line[d.order] = d.line; render(); },
  from: d => { ui.pick[d.line] = { loc: d.loc }; render(); },
  step: d => { const l = byLine(d.line), p = pickOf(l, item(l.item), l.qty - l.picked); ui.pick[l.id] = { loc: p.at, qty: Math.max(1, Math.min(p.max, p.qty + +d.d)) }; render(); },
  pull: async d => {
    const [o, l] = find(d), i = item(l.item), p = pickOf(l, i, l.qty - l.picked), raw = $('q-' + l.id).value.trim();
    if (!/^\d+$/.test(raw) || +raw < 1 || +raw > p.max) return toast(`Enter a number from 1 to ${p.max}.`);
    delete ui.line[o.no];
    const { at } = p; delete ui.pick[l.id];
    await save({ t: 'pick', order: o.no, line: l.id, loc: at, qty: +raw }, () => `Pulled ${raw}. ${loc(at)} now has ${lastQty(l.item, at)}`);
  },
  putback: d => save({ t: 'return', order: d.order, line: d.line, loc: d.loc, qty: +d.n }, () => `Put ${d.n} back in ${loc(d.loc)}`),
  sendback: d => save({ t: 'sendback', order: d.order, line: d.line }, () => 'Back on the shelf. Pull it again'),
  check: d => { const [, l] = find(d); return save({ t: 'check', order: d.order, line: d.line, f: d.f, on: !l.checks[d.f] }); },
  ack: d => save({ t: 'ack', order: d.order, ref: d.ref }, () => 'Confirmed. The office can see it'),
  finish: d => openDlg({ type: 'finish', order: d.order }),
  home: d => save({ t: 'home', item: d.item, loc: d.loc }, () => `${loc(d.loc)} is now the first place to look`),
  unassign: d => save({ t: 'unassign', item: d.item, loc: d.loc }, () => `Removed ${loc(d.loc)}`),
  locoff: async d => { if (await save({ t: 'locoff', loc: d.loc }, () => `Stopped using ${loc(d.loc)}`)) location.hash = 'locations'; },
  chase: d => save({ t: 'chase', item: d.item, on: !S.chased[d.item] }),
  resolve: d => save({ t: 'resolve', ref: d.ref }, () => 'Marked corrected'),
  undo: d => {
    const e = S.history.find(e => e.id === d.ref); if (!e) return toast('That was already undone.');
    const [o, l] = e.order ? find(e) : [];
    if (o && (o.done || Object.keys(l.checks).length)) return toast('That line has been checked. Put it back from the order instead.');
    const t = build(base, [...Log.events, { t: 'undo', ref: d.ref, id: '~', at: Infinity }]);
    if (t.neg > S.neg) return toast("Can't undo. Some of that stock has been pulled, moved or put back since.");
    return save({ t: 'undo', ref: d.ref }, () => 'Undone');
  },
  dlg: d => openDlg({ ...d }),
  close: () => $('dlg').close()
};
document.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](b.dataset); });
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'q') { ui.q = t.value; render(); }
  else if (t.dataset.qty) { const n = parseInt(t.value, 10); if (n > 0) { ui.pick[t.dataset.qty] = { ...(ui.pick[t.dataset.qty] || {}), qty: n }; const s = $('n-' + t.dataset.qty); if (s) s.textContent = Math.min(n, +t.dataset.max); } }
});
document.addEventListener('focusin', ev => { if (ev.target.dataset.qty) ev.target.select(); });
$('who').addEventListener('change', ev => { who = ev.target.value; try { localStorage.setItem('yard-who', who); } catch {} render(); });
addEventListener('hashchange', route);

/* ---------- start ---------- */
const snap = () => ({ ui: { ...ui, y: {} }, vals: ui.dlg ? [...$('dlg').querySelectorAll('input,select')].filter(e => e.type !== 'file' && e.id).map(e => [e.id, e.type === 'radio' ? e.checked : e.value]) : null });
async function start(saved) {
  Log.onchange = render; Log.start(); render();
  try { base = await Agility.load(); } catch { $('main').innerHTML = '<p class="pad">Orders and stock did not load. Reload the page to try again.</p>'; return; }
  if (!base.people.includes(who)) who = base.people[0];
  $('who').innerHTML = base.people.map(p => `<option ${p === who ? 'selected' : ''}>${esc(p)}</option>`).join('');
  if (saved && saved.ui) for (const k of ['filter', 'q', 'low', 'line', 'pick']) if (k in saved.ui) ui[k] = saved.ui[k];
  route();
  if (saved && saved.ui && saved.ui.dlg && D[saved.ui.dlg.type]) try { openDlg(saved.ui.dlg, saved.vals); } catch {}
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(snap);
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || null);
}
