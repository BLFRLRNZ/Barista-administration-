// Ambiente Google finto per eseguire lo script di Barista Flow fuori da Google:
// Gmail, Drive, proprietà dello script, lucchetto, attivatori, UrlFetchApp e Utilities (con la crittografia di Node).
const vm = require('vm'), crypto = require('crypto');

const signed = b => [...b].map(x => (x > 127 ? x - 256 : x));
const buf = a => (typeof a === 'string' ? Buffer.from(a, 'utf8') : Buffer.from([...a].map(x => x & 255)));   // un testo vale i suoi byte UTF-8, come su Google
const b64u = b => Buffer.from(b).toString('base64url');
const unb64u = s => Buffer.from(String(s), 'base64url');
const att = (name, data) => { const b = Buffer.isBuffer(data) ? data : Buffer.from(String(data)); return {getName: () => name, getSize: () => b.length, getBytes: () => signed(b)}; };
const msg = (id, t, atts, subj, from) => ({getId: () => id, getDate: () => new Date(t), getFrom: () => from || 'Fatture <noreply@servizio.example>', getSubject: () => subj || 'Copia fattura ' + id, getAttachments: () => atts});

// un Google Drive in memoria: cartelle e file di testo, cestino, e se serve un limite di spazio (o.limite, in byte)
function driveFinto(o = {}) {
  const d = {cartelle: new Map(), file: new Map(), n: 0, scritture: 0, letture: 0, limite: o.limite || Infinity};
  const usato = () => [...d.file.values()].reduce((t, f) => t + (f.trashed ? 0 : Buffer.byteLength(f.testo)), 0);
  const spazio = extra => { if (usato() + extra > d.limite) throw new Error('Spazio di archiviazione esaurito.'); };
  const iter = xs => { let i = 0; return {hasNext: () => i < xs.length, next: () => xs[i++]}; };
  const file = f => ({
    getId: () => f.id, getName: () => f.nome, getSize: () => Buffer.byteLength(f.testo), isTrashed: () => f.trashed, setTrashed: b => { f.trashed = !!b; return file(f); },
    getBlob: () => ({getDataAsString: () => { d.letture++; return f.testo; }}),
    setContent: t => { spazio(Buffer.byteLength(String(t)) - Buffer.byteLength(f.testo)); f.testo = String(t); d.scritture++; return file(f); },
    getUrl: () => 'https://drive.google.com/file/d/' + f.id
  });
  const cartella = c => ({
    getId: () => c.id, getName: () => c.nome, isTrashed: () => c.trashed, setTrashed: b => { c.trashed = !!b; return cartella(c); },
    getUrl: () => 'https://drive.google.com/drive/folders/' + c.id,
    createFolder: nome => nuovaCartella(nome, c.id),
    createFile: (nome, testo, mime) => { spazio(Buffer.byteLength(String(testo))); const f = {id: 'f' + (++d.n), nome, testo: String(testo), mime, padre: c.id, trashed: false}; d.file.set(f.id, f); d.scritture++; return file(f); },
    getFiles: () => iter([...d.file.values()].filter(f => f.padre === c.id).map(file)),
    getFilesByName: nome => iter([...d.file.values()].filter(f => f.padre === c.id && f.nome === nome).map(file))
  });
  const nuovaCartella = (nome, padre) => { const c = {id: 'c' + (++d.n), nome, padre, trashed: false}; d.cartelle.set(c.id, c); return cartella(c); };
  const radice = {id: 'radice', nome: 'Il mio Drive', padre: null, trashed: false}; d.cartelle.set('radice', radice);
  d.app = {
    getRootFolder: () => cartella(radice),
    createFolder: nome => nuovaCartella(nome, 'radice'),
    getFolderById: id => { const c = d.cartelle.get(id); if (!c) throw new Error('No item with the given ID could be found.'); return cartella(c); },
    getFileById: id => { const f = d.file.get(id); if (!f) throw new Error('No item with the given ID could be found.'); return file(f); }
  };
  // per le prove: il contenuto dei file, cercati per nome (e cartella)
  d.trova = (nome, nomeCartella) => [...d.file.values()].filter(f => !f.trashed && (nome instanceof RegExp ? nome.test(f.nome) : f.nome === nome) && (!nomeCartella || d.cartelle.get(f.padre)?.nome === nomeCartella));
  d.usato = usato;
  return d;
}

function crea(src, o = {}) {
  const now = o.now || (() => Date.now()), mails = o.mails || (() => []);
  const props = o.props || new Map(), triggers = o.triggers || [], fetches = [], codes = o.codes || {}, drive = o.drive || driveFinto(), cache = o.cache || new Map();
  const s = {
    Date: class extends Date { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } },
    queries: [],
    GmailApp: {
      search: q => { s.queries.push(q); const m = mails(); return [{getMessages: () => m.slice(0, 2)}, {getMessages: () => m.slice(2)}]; },
      getMessageById: id => mails().find(m => m.getId() === id) || null
    },
    // chi apre la pagina: con «Esegui come: Io» Google lo dice solo quando è il proprietario (o.attivo); vuoto per tutti gli altri
    Session: {getEffectiveUser: () => ({getEmail: () => o.email || 'fatture.bar@gmail.com'}),
      getActiveUser: () => ({getEmail: () => (typeof o.attivo === 'function' ? o.attivo() : o.attivo) || ''})},
    Utilities: {
      DigestAlgorithm: {SHA_256: 'sha256'},
      computeDigest: (alg, b) => signed(crypto.createHash('sha256').update(typeof b === 'string' ? Buffer.from(b, 'utf8') : buf(b)).digest()),   // un testo come UTF-8, come Google
      computeHmacSha256Signature: (v, k) => signed(crypto.createHmac('sha256', buf(k)).update(buf(v)).digest()),
      base64Encode: b => buf(b).toString('base64'),
      base64EncodeWebSafe: b => buf(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64Decode: str => { if (/[^A-Za-z0-9+/=]/.test(str)) throw new Error('base64'); return signed(Buffer.from(str, 'base64')); },
      getUuid: () => crypto.randomUUID(),
      formatDate: (d, tz, f) => {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(d).map(x => [x.type, x.value]));
        return f === 'yyyy-MM-dd' ? `${p.year}-${p.month}-${p.day}` : `${p.hour}:${p.minute}`;
      }
    },
    PropertiesService: {getScriptProperties: () => ({
      getProperty: k => (props.has(k) ? props.get(k) : null),
      setProperty: (k, v) => { if (Buffer.byteLength(String(v)) > 9 * 1024) throw new Error('valore troppo lungo: ' + k); props.set(k, String(v)); },
      deleteProperty: k => { props.delete(k); }
    })},
    LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})},
    // la cache di Google: chiavi fino a 250 caratteri, valori fino a 100 KB, sei ore al massimo
    CacheService: {getScriptCache: () => ({
      get: k => { const x = cache.get(k); return x && x.scade > now() ? x.v : null; },
      put: (k, v, sec = 600) => {
        if (String(k).length > 250) throw new Error('chiave troppo lunga'); if (Buffer.byteLength(String(v)) > 100 * 1024) throw new Error('valore troppo grande');
        cache.set(k, {v: String(v), scade: now() + Math.min(+sec || 600, 21600) * 1000});
      },
      getAll: ks => { const o = {}; for (const k of ks) { const x = cache.get(k); if (x && x.scade > now()) o[k] = x.v; } return o; },
      putAll: (vs, sec = 600) => { for (const k of Object.keys(vs)) s.CacheService.getScriptCache().put(k, vs[k], sec); },
      remove: k => { cache.delete(k); }
    })},
    ScriptApp: {
      getProjectTriggers: () => triggers.map(f => ({getHandlerFunction: () => f.fn, _t: f})),
      deleteTrigger: t => { const i = triggers.indexOf(t && t._t); if (i >= 0) triggers.splice(i, 1); },
      newTrigger: fn => ({timeBased: () => ({
        everyMinutes: m => ({create: () => triggers.push({fn, m})}),
        everyDays: d => ({atHour: h => ({inTimezone: tz => ({create: () => triggers.push({fn, d, h, tz})})})})
      })})
    },
    MailApp: {sendEmail: m => { s.inviate.push(m); }},
    DriveApp: drive.app, drive,
    inviate: [],
    UrlFetchApp: {fetch: (url, opt) => { fetches.push({url, o: opt}); return {getResponseCode: () => codes[url] || 201}; }},
    ContentService: {MimeType: {JSON: 'json'}, createTextOutput: t => ({t, mime: '', setMimeType(m) { this.mime = m; return this; }})},
    HtmlService: {createHtmlOutput: html => ({html: String(html), title: '', metas: {}, w: 0, h: 0,
      setTitle(x) { this.title = x; return this; }, addMetaTag(n, c) { this.metas[n] = c; return this; },
      setWidth(x) { this.w = x; return this; }, setHeight(x) { this.h = x; return this; }, getContent() { return this.html; }})},
    Logger: {lines: [], log(x) { this.lines.push(String(x)); }},
    props, triggers, fetches, codes, cache
  };
  if (o.SpreadsheetApp) s.SpreadsheetApp = o.SpreadsheetApp;   // il foglio del ponte di Claude
  if (o.UrlFetchApp) s.UrlFetchApp = o.UrlFetchApp;            // risposte su misura (per esempio l'API di Claude)
  vm.createContext(s);
  vm.runInContext(src, s);
  return s;
}

// il telefono: la sua coppia di chiavi e il segreto di autenticazione, come nell'iscrizione alle notifiche
function nuovoTelefono(ep) {
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return {ecdh, auth, sub: {endpoint: ep, keys: {p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth)}}};
}
// decifra come un telefono (RFC 8291) con la crittografia di Node
function decifra(body, tel) {
  const salt = body.subarray(0, 16), idlen = body[20], as = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen);
  const ecdh = tel.ecdh.computeSecret(as), ua = tel.ecdh.getPublicKey();
  const ikm = Buffer.from(crypto.hkdfSync('sha256', ecdh, tel.auth, Buffer.concat([Buffer.from('WebPush: info\0'), ua, as]), 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(ct.subarray(ct.length - 16));
  const pt = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  if (pt[pt.length - 1] !== 2) throw new Error('delimitatore mancante');
  return JSON.parse(pt.subarray(0, pt.length - 1).toString('utf8'));
}
// verifica la firma VAPID con la crittografia di Node
function verificaJwt(jwt, pubB64) {
  const [h, p, sg] = jwt.split('.'), pub = unb64u(pubB64);
  const key = crypto.createPublicKey({key: {kty: 'EC', crv: 'P-256', x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33))}, format: 'jwk'});
  const ok = crypto.verify('sha256', Buffer.from(h + '.' + p), {key, dsaEncoding: 'ieee-p1363'}, unb64u(sg));
  return {ok, head: JSON.parse(unb64u(h)), claims: JSON.parse(unb64u(p))};
}

// un foglio di calcolo in memoria (il foglio del ponte di Claude): come Google, setValues vuole le dimensioni giuste
function foglioFinto(ui) {
  const sheets = {};
  const mk = name => {
    const rows = [];
    const sh = {
      rows, frozen: 0,
      getDataRange: () => ({getValues: () => rows.map(r => r.slice())}),
      getLastRow: () => rows.length,
      appendRow: r => { rows.push(r.slice()); },
      getRange: (r, c, nr = 1, nc = 1) => ({
        setValues: vs => {
          if (vs.length !== nr || vs.some(x => x.length !== nc)) throw new Error(`setValues: servono ${nr}×${nc} valori`);
          // come Google: al massimo 50.000 caratteri per cella; un testo che sembra un numero diventa un numero, uno con «=» una formula
          const cella = v => { if (typeof v !== 'string') return v; if (v.length > 50000) throw new Error('Your input contains more than the maximum of 50000 characters in a single cell.'); return /^=/.test(v) ? '#ERROR!' : /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : v; };
          for (let i = 0; i < nr; i++) { rows[r - 1 + i] = rows[r - 1 + i] || []; for (let j = 0; j < nc; j++) rows[r - 1 + i][c - 1 + j] = cella(vs[i][j]); }
        },
        getValues: () => Array.from({length: nr}, (_, i) => Array.from({length: nc}, (_, j) => { const v = (rows[r - 1 + i] || [])[c - 1 + j]; return v === undefined ? '' : v; })),
        setNumberFormat() { return this; },
        setFontWeight() { return this; }
      }),
      setFrozenRows: n => { sh.frozen = n; },
      clear: () => { rows.length = 0; return sh; }, hideSheet: () => { sh.nascosto = true; return sh; },
      deleteRow: r => { if (r < 2 || r > rows.length) throw new Error('deleteRow: riga ' + r); rows.splice(r - 1, 1); }
    };
    sheets[name] = sh; return sh;
  };
  return {sheets, app: {getActiveSpreadsheet: () => ({getSheetByName: n => sheets[n] || null, insertSheet: n => mk(n), getSpreadsheetTimeZone: () => 'Europe/Rome'}),
    getUi: () => { if (ui) return ui; throw new Error('niente interfaccia nelle prove'); }}};
}

module.exports = {crea, driveFinto, foglioFinto, nuovoTelefono, decifra, verificaJwt, att, msg, signed, buf, b64u, unb64u};
