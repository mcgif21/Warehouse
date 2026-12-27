/* AGILITY STAND-IN
   The only file that knows where Agility's data comes from. Today each
   function reads a made-up table in data/. When DMSi grants API access,
   replace the bodies and keep the shapes they return; nothing else in the
   app has to change. The field names are this app's own, not DMSi's.

   A hosted page cannot call other servers directly, and an API key must never
   sit in page code, so the real version needs a small server in between. */
const Agility = {
  async table(name) {
    const r = await fetch('data/' + name + '.json');
    if (!r.ok) throw new Error('Could not read ' + name);
    return r.json();
  },
  /* [{code, name, color, hex, unit, min, stock:{locationId: qty}}] */
  getItems() { return this.table('items'); },
  /* [{no, customer, day, time, how, lines:[[code, qty]], changes?}]  day 0 = today */
  getOpenOrders() { return this.table('orders'); },
  /* [{no, supplier, day, time, lines:[[code, qty]]}] */
  getIncoming() { return this.table('incoming'); },
  /* {locations:[{id, name}], people:[name]} */
  getWarehouse() { return this.table('warehouse'); },

  async load() {
    const [items, orders, incoming, wh] = await Promise.all(
      [this.getItems(), this.getOpenOrders(), this.getIncoming(), this.getWarehouse()]);
    return { items, orders, incoming, ...wh };
  }
  /* Write-back goes here later: every action the crew takes is one entry in the
     log (see log.js), so a server can send entries to Agility one at a time. */
};
