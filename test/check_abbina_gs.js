// L'app della console e il ponte (apps-script/claude-ponte.gs), fuori da Google: il codice di 6 cifre chiesto dal
// pannello, l'abbinamento (codice giusto, sbagliato, scaduto, usato), la chiave del dispositivo che nel ponte resta
// solo come impronta, le azioni del pannello dall'app, lo scollegamento, il tetto dei dispositivi, le letture dei bar.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const {crea, foglioFinto} = require('./gs_sandbox');
const src = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'claude-ponte.gs'), 'utf8');

let fails = 0;
const check = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

let now = Date.parse('2026-11-29T21:00:00+01:00');
const OWNER = 'barista.flow.io@gmail.com';
let chi = OWNER;
const F = foglioFinto();
const s = crea(src, {now: () => now, SpreadsheetApp: F.app, attivo: () => chi, email: OWNER});
const out = r => JSON.parse(r.t);
const post = b => out(s.doPost({postData: {contents: JSON.stringify(b)}}));
const sha = k => crypto.createHash('sha256').update(k).digest('hex');
const nega = fn => { let e = ''; try { fn(); } catch (x) { e = x.message; } return e; };
const min = n => n * 60000;

// il codice si chiede solo dal pannello, e solo il proprietario
chi = 'altro@gmail.com';
check(/si apre solo con l’account Google/.test(nega(() => s.pannello('abbina'))), 'chi non è il proprietario non può chiedere un codice');
chi = OWNER;
let r = s.pannello('abbina');
check(r.ok && /^\d{6}$/.test(r.abbina.codice) && r.abbina.scade === now + min(10) && r.abbina.minuti === 10, `codice di 6 cifre che vale 10 minuti: ${JSON.stringify(r.abbina)}`);
check(!('stato' in r), 'la risposta col codice non rimanda tutto lo stato');
let cod = r.abbina.codice;
const sbagliato = c => String((+c + 1) % 1000000).padStart(6, '0');

// codice sbagliato: si riprova, ma non all'infinito
r = post({cosa: 'abbina', codice: sbagliato(cod), nome: 'iPhone'});
check(!r.ok && r.errore === 'codice' && r.versione === 11 && /non è giusto/.test(r.messaggio), 'codice sbagliato: si può riprovare, e il ponte dice la sua versione');
for (let i = 0; i < 3; i++) post({cosa: 'abbina', codice: sbagliato(cod), nome: 'iPhone'});
r = post({cosa: 'abbina', codice: sbagliato(cod), nome: 'iPhone'});
check(!r.ok && r.errore === 'scaduto' && /Troppi codici sbagliati/.test(r.messaggio), 'al quinto codice sbagliato il codice non vale più');
r = post({cosa: 'abbina', codice: cod, nome: 'iPhone'});
check(!r.ok && r.errore === 'scaduto' && !s.props.has('ABBINA'), 'e poi non vale più neanche quello giusto');

// codice scaduto
cod = s.pannello('abbina').abbina.codice;
now += min(10) + 1000;
r = post({cosa: 'abbina', codice: cod, nome: 'iPhone'});
check(!r.ok && r.errore === 'scaduto' && /non vale più/.test(r.messaggio) && !s.props.has('ABBINA'), 'dopo 10 minuti il codice è scaduto');

// codice giusto, scritto con lo spazio in mezzo come lo mostra il pannello
cod = s.pannello('abbina').abbina.codice;
now += min(3);
r = post({cosa: 'abbina', codice: cod.slice(0, 3) + ' ' + cod.slice(3), nome: '  iPhone   di Lorenzo  '});
check(r.ok && /^[0-9a-f]{12}$/.test(r.disp) && /^[0-9a-f]{64}$/.test(r.chiave) && r.nome === 'iPhone di Lorenzo' && r.account === OWNER && r.versione === 11,
  `abbinato: id, chiave di 64 cifre esadecimali, nome ripulito, account del ponte: ${JSON.stringify({...r, chiave: r.chiave && r.chiave.length})}`);
const tel = {disp: r.disp, chiave: r.chiave};
check(!s.props.has('ABBINA'), 'il codice usato sparisce');
check(post({cosa: 'abbina', codice: cod, nome: 'Altro'}).errore === 'scaduto', 'lo stesso codice non collega un secondo dispositivo');
const ds = JSON.parse(s.props.get('DISPOSITIVI'));
check(ds[tel.disp] && ds[tel.disp].h === sha(tel.chiave) && ds[tel.disp].creato === now, 'nel ponte del dispositivo resta l’impronta della chiave (SHA-256)');
check(![...s.props.values()].some(v => v.includes(tel.chiave)), 'la chiave in chiaro non è in nessuna proprietà dello script');

// l'app usa il pannello con la chiave
const app = (k, azione, dati) => post({cosa: 'pannello', disp: k.disp, chiave: k.chiave, azione, dati});
r = app(tel, 'stato');
check(r.ok && r.stato && r.stato.account === OWNER && r.stato.versione === 11 && r.stato.app === 'https://blfrlrnz.github.io/Barista-administration-/', 'dall’app: lo stato del pannello, con l’indirizzo dell’app');
const d0 = r.stato.dispositivi;
check(d0.length === 1 && d0[0].id === tel.disp && d0[0].nome === 'iPhone di Lorenzo' && d0[0].creato === now && !('h' in d0[0]), 'nello stato l’elenco dei dispositivi, senza impronte');
check(JSON.stringify(r.stato).indexOf(tel.chiave) < 0, 'la chiave non torna mai indietro');
r = app(tel, 'aggiungi', {nome: 'Bar Prova', piano: ''});
check(r.ok && /^BF-/.test(r.codice) && F.sheets.Bar.rows.some(x => x[0] === 'Bar Prova'), 'dall’app si aggiunge un cliente, come dal pannello su Google');
r = app(tel, 'cancella-tutto');
check(r.ok === false && /Azione sconosciuta/.test(r.messaggio), 'un’azione sconosciuta dall’app: risposta d’errore, non un’eccezione');

// chiavi sbagliate
const rifiuto = x => x.ok === false && x.errore === 'dispositivo' && /non è più collegato/.test(x.messaggio);
check(rifiuto(app({disp: tel.disp, chiave: tel.chiave.replace(/.$/, c => (c === '0' ? '1' : '0'))}, 'stato')), 'chiave sbagliata di una cifra: rifiutata');
check(rifiuto(app({disp: 'ffffffffffff', chiave: tel.chiave}, 'stato')), 'dispositivo sconosciuto: rifiutato');
check(rifiuto(app({disp: '__proto__', chiave: 'x'}, 'stato')) && rifiuto(app({disp: 'toString', chiave: ''}, 'stato')) && rifiuto(post({cosa: 'pannello', azione: 'stato'})), 'id strani o mancanti: rifiutati');

// l'ultimo uso si aggiorna, ma non a ogni richiesta
now += min(5); app(tel, 'stato');
check(JSON.parse(s.props.get('DISPOSITIVI'))[tel.disp].visto === now - min(5), 'ultimo uso: non si riscrive prima di 10 minuti');
now += min(6); app(tel, 'stato');
check(JSON.parse(s.props.get('DISPOSITIVI'))[tel.disp].visto === now, 'ultimo uso: dopo 10 minuti si aggiorna');

// un secondo dispositivo, poi scollegato dal pannello su Google
cod = s.pannello('abbina').abbina.codice;
const ipad = post({cosa: 'abbina', codice: cod, nome: ''});
check(ipad.ok && ipad.nome === 'Dispositivo', 'senza nome: «Dispositivo»');
r = s.pannello('stato').stato;
check(r.dispositivi.length === 2 && r.dispositivi[0].id === tel.disp, 'due dispositivi, il più usato per primo');
r = s.pannello('scollega', {id: ipad.disp});
check(r.ok && r.stato.dispositivi.length === 1 && rifiuto(app(ipad, 'stato')), 'scollegato dal pannello: alla richiesta dopo è rifiutato');
r = s.pannello('scollega', {id: ipad.disp});
check(r.ok === false && /già scollegato/.test(r.messaggio) && r.stato, 'scollegare due volte: lo dice, e rimanda lo stato');
check(app(tel, 'stato').ok, 'l’altro dispositivo continua a funzionare');

// l'app può chiedere un codice per un altro dispositivo e scollegare sé stessa
r = app(tel, 'abbina');
check(r.ok && /^\d{6}$/.test(r.abbina.codice), 'dall’app si chiede il codice per un altro dispositivo');
const mac = post({cosa: 'abbina', codice: r.abbina.codice, nome: 'Mac'});
check(mac.ok && app(mac, 'stato').stato.dispositivi.length === 2, 'il Mac si collega con il codice chiesto dal telefono');
r = app(mac, 'scollega', {id: mac.disp});
check(r.ok && rifiuto(app(mac, 'stato')), 'il Mac si scollega da sé');

// al massimo 12 dispositivi: il meno usato lascia il posto
const tanti = [];
for (let i = 0; i < 12; i++) {
  now += 1000;
  const c = s.pannello('abbina').abbina.codice;
  tanti.push(post({cosa: 'abbina', codice: c, nome: 'Telefono ' + i}));
}
const elenco = s.pannello('stato').stato.dispositivi;
check(elenco.length === 12 && !elenco.some(d => d.id === tel.disp) && rifiuto(app(tel, 'stato')) && app(tanti[11], 'stato').ok, 'al tredicesimo dispositivo il meno usato (il primo telefono) lascia il posto');

// i codici sono casuali
const visti = new Set();
for (let i = 0; i < 30; i++) visti.add(s.pannello('abbina').abbina.codice);
check([...visti].every(c => /^\d{6}$/.test(c)) && visti.size >= 25, `codici casuali: ${visti.size} diversi su 30`);
const ultimo = JSON.parse(s.props.get('ABBINA')).codice;
check(post({cosa: 'abbina', codice: [...visti].find(c => c !== ultimo), nome: 'x'}).errore === 'codice' && post({cosa: 'abbina', codice: ultimo, nome: 'Ultimo'}).ok, 'un codice chiesto prima non vale: vale solo l’ultimo');

// dall'editor di Apps Script: il codice nel log, per quando la console su Google non si apre
chi = 'altro@gmail.com';
check(/solo con l’account Google/.test(nega(() => s.codiceApp())), 'codiceApp: solo il proprietario');
chi = OWNER;
s.Logger.lines.length = 0;
const dalEditor = s.codiceApp();
check(/^\d{6}$/.test(dalEditor) && s.Logger.lines.some(l => l.includes(dalEditor.slice(0, 3) + ' ' + dalEditor.slice(3)) && l.includes('vale 10 minuti') && l.includes('https://blfrlrnz.github.io/Barista-administration-/')), `codiceApp: il codice nel log, con lo spazio, quanto vale e dove si apre l'app (${s.Logger.lines.join(' | ')})`);
r = post({cosa: 'abbina', codice: dalEditor, nome: 'iPhone dall’editor'});
check(r.ok && r.nome === 'iPhone dall’editor', 'e con quel codice l’app si collega');
const pag = s.doGet({parameter: {}});
check(pag.html && pag.html.includes("const GOOGLE = true ||") && !pag.html.includes('/*GOOGLE*/'), 'la pagina su Google sa di essere su Google: il ponte lo scrive');
check(pag.html.indexOf('window.__guasti') < pag.html.indexOf('let ST ='), 'il guardiano viene prima dello script della console');
check(pag.html.includes('var v = 11,') && pag.html.includes("const ERRORE_PONTE = \"\";") && !/\/\*(PONTE|ERRORE|GOOGLE|STATO)\*\//.test(pag.html), 'il ponte riempie i segnaposti: versione per il guardiano, nessun errore');
// se lo stato non si può preparare, la pagina porta il perché (e niente stato)
const statoVero = s.stato_;
s.stato_ = () => { throw new Error('Servizio Fogli non disponibile <ora>'); };
const rotta = s.doGet({parameter: {}}).html;
s.stato_ = statoVero;
check(rotta.includes('let ST = null;') && rotta.includes('const ERRORE_PONTE = "Servizio Fogli non disponibile \\u003cora>";'), 'stato non pronto: nella pagina c’è l’errore del ponte, con < innocuo');

// le letture dei bar passano come prima
r = post({codice: 'BF-ZZZZ-ZZZZ', cosa: 'lotto', foto: [{tipo: 'image/jpeg', dati: 'AAEC/w=='}]});
check(r.ok === false && r.errore === 'codice' && !('versione' in r), 'le letture dei bar non cambiano: codice sconosciuto come prima');
chi = '';
check(out(s.doGet({parameter: {}})).versione === 11, 'senza codice il ponte risponde che c’è, con la versione 11');

console.log(fails ? `\n${fails} controlli falliti` : '\nApp della console e ponte: tutto a posto');
process.exit(fails ? 1 : 0);
