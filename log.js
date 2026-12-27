/* THE LOG
   Every action (a pull, a move, a count...) is saved as its own small record.
   Two phones working at once never overwrite each other, and undo is simply one
   more record. Shared through the artifact's database when there is one;
   otherwise kept on this device. Meant for a demo's worth of records: Reset
   clears it. */
const Log = {
  mode: 'connecting', events: [], db: null, assets: null, onchange() {},
  KEY: 'yard-log-v1',

  async start() {
    const c = window.claude;
    if (c && c.use) {
      const slow = setTimeout(() => { if (this.mode === 'connecting') { this.mode = 'slow'; this.onchange(); } }, 10000);
      this.db = await c.use('db').catch(() => null);
      if (this.db) {
        c.use('assets').then(a => { this.assets = a; this.onchange(); }, () => {});
        this.db.collection('events').onSnapshot(s => {
          this.events = s.docs.map(d => ({ ...d.data(), id: d.id }));
          if (!s.metadata.fromCache) { clearTimeout(slow); this.mode = 'shared'; }
          this.onchange();
        }, () => { clearTimeout(slow); this.mode = 'lost'; this.onchange(); });
        return;
      }
      clearTimeout(slow);
    }
    this.mode = 'device';
    this.readLocal();
    addEventListener('storage', e => { if (e.key === this.KEY) { this.readLocal(); this.onchange(); } });
    this.onchange();
  },
  readLocal() { try { this.events = JSON.parse(localStorage.getItem(this.KEY)) || []; } catch { this.events = []; } },
  saveLocal() { localStorage.setItem(this.KEY, JSON.stringify(this.events)); },
  get ready() { return this.mode === 'shared' || this.mode === 'device'; },

  async add(e) {
    const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    const rec = { ...e, at: Date.now() };
    if (this.db) await this.db.doc('events/' + id).set(rec);
    else {
      this.events = [...this.events, { ...rec, id }];
      try { this.saveLocal(); } catch (x) { this.events.pop(); this.onchange(); throw x; }
      this.onchange();
    }
    return id;
  },

  /* A reset record hides everything before it at once; then the old records go. */
  async reset(by) {
    const old = this.events.slice();
    if (!this.db) { this.events = []; this.saveLocal(); this.onchange(); return; }
    await this.add({ t: 'reset', by });
    for (const e of old) {
      try {
        if (e.photo && e.photo.asset && this.assets) await this.assets.delete(e.photo.asset).catch(() => {});
        await this.db.doc('events/' + e.id).delete();
      } catch { break; }
    }
  },

  get photos() { return this.mode === 'device' || !!this.assets; },
  async photo(file) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, (this.db ? 1400 : 420) / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    if (!this.db) return { data: c.toDataURL('image/jpeg', .7) };
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .8));
    return { asset: (await this.assets.upload(blob)).id };
  }
};
