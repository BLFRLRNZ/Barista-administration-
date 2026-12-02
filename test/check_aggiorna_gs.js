// L'aggiornamento del ponte dalla console (apps-script/claude-ponte.gs), fuori da Google: il ponte installato scarica da
// GitHub una versione più nuova, la controlla, la tiene nel foglio «Aggiornamento del ponte» (nascosto) e da lì la esegue
// al posto suo: richieste, pannello, menu e riepilogo del mattino. Prova anche la cache che scade, il foglio cambiato o
// cancellato (risponde l'installata), le versioni con permessi nuovi (a mano), che non partono o che si rompono, la rete.
const fs = require('fs'), path = require('path');
const {crea, foglioFinto} = require('./gs_sandbox');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'claude-ponte.gs'), 'utf8');

let fails = 0;
const check = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

const V = +SRC.match(/^var VERSIONE = (\d+);/m)[1];
const RAW = 'https://raw.githubusercontent.com/BLFRLRNZ/Barista-administration-/main/apps-script/claude-ponte.gs';
const PAGES = 'https://blfrlrnz.github.io/Barista-administration-/apps-script/claude-ponte.gs';
check(SRC.includes(`'${RAW}'`) && /^var BASE = 1;/m.test(SRC) && SRC.includes("APP + 'apps-script/claude-ponte.gs'"), `il ponte si aggiorna dal repository di Barista Flow Admin (o dal sito), BASE 1, versione ${V}`);

const pubblicato = (v, extra = {}) => {
  let s = SRC.replace(/^var VERSIONE = \d+;/m, `var VERSIONE = ${v};`);
  s = s.replace("    case 'aggiorna-ponte': return aggiornaPonte_();", "    case 'aggiorna-ponte': return aggiornaPonte_();\n    case 'ciao': return {ok: true, ciao: 'sono la ' + VERSIONE, installata: installataPonte_().versione};");
  s = s.replace('function riepilogoGiornaliero() {\n', 'function riepilogoGiornaliero() {\n  PropertiesService.getScriptProperties().setProperty(\'RIEPILOGO_DA\', String(VERSIONE));\n');
  if (extra.base) s = s.replace(/^var BASE = \d+;/m, `var BASE = ${extra.base};`);
  if (extra.coda) s += '\n' + extra.coda;
  return s;
};
const SERVITI = {}, rete = {};
const UrlFetchApp = {fetch: url => {
  const base = String(url).split('?')[0], x = rete[base];
  SERVITI[base] = (SERVITI[base] || 0) + 1;
  if (!x) throw new Error('indirizzo inatteso: ' + url);
  if (x.errore) throw new Error(x.errore);
  return {getResponseCode: () => x.code || 200, getContentText: () => x.testo || ''};
}};
const serve = (testo, code = 200) => { rete[RAW] = {testo, code}; rete[PAGES] = {testo, code}; };

let now = Date.parse('2026-12-02T12:00:00+01:00');
const F = foglioFinto({createMenu() { return {addItem() { return this; }, addToUi() {}}; }, showModalDialog(h) { F.mostrata = h; }});
const s = crea(SRC, {now: () => now, SpreadsheetApp: F.app, UrlFetchApp, attivo: () => 'ponte.bar@gmail.com', email: 'ponte.bar@gmail.com'});
s.prepara_();
const esegui = () => { s.NUOVA_PONTE = undefined; };   // ogni chiamata è un'esecuzione nuova, come su Google
const pan = (azione, dati) => { esegui(); return s.pannello(azione, dati); };
const getPubblico = () => { esegui(); const r = s.doGet({parameter: {}}); return r.t ? JSON.parse(r.t) : {pagina: true, html: r.html}; };
const agg = () => JSON.parse(s.props.get('AGGIORNAMENTO') || 'null');
const foglio = () => F.sheets['Aggiornamento del ponte'];

// 0. niente di nuovo
serve(SRC);
let r = pan('aggiorna-ponte');
check(r.ok && r.gia === true && r.versione === V && !agg(), 'su GitHub la stessa versione: niente da fare');
let st = pan('stato').stato;
check(st.versione === V && st.installata === V && st.base === 1 && st.aggiornamento === null, 'lo stato per la console: versione, installata, BASE');

// 1. la versione nuova, dal pannello (come proprietario) o dall'app della console (stessa azione)
serve(pubblicato(V + 1));
r = pan('aggiorna-ponte');
check(r.ok && r.nuova === V + 1 && r.prima === V && r.installata === V, `aggiorna: dalla ${V} alla ${V + 1} (${JSON.stringify(r)})`);
const a = agg(), sh = foglio();
check(a && a.v === V + 1 && /^[0-9a-f]{64}$/.test(a.sha) && sh && sh.nascosto === true && sh.rows.length === Math.ceil(a.lung / 30000) && sh.rows.every(x => typeof x[0] === 'string' && x[0][0] === 'x'),
      `nel foglio «Aggiornamento del ponte», nascosto, a pezzi con la «x» davanti (${sh && sh.rows.length} pezzi)`);
r = pan('ciao');
check(r.ok && r.ciao === `sono la ${V + 1}` && r.installata === V, `il pannello adesso lo fa la ${V + 1} (${JSON.stringify(r)})`);
check(getPubblico().pagina === true && /Barista Flow/.test(getPubblico().html), 'la pagina del pannello per il proprietario: dalla nuova');
st = pan('stato').stato;
check(st.versione === V + 1 && st.installata === V && st.aggiornamento && st.aggiornamento.v === V + 1, 'lo stato: versione nuova, installata quella di prima');
esegui(); s.riepilogoGiornaliero();
check(s.props.get('RIEPILOGO_DA') === String(V + 1), 'il riepilogo del mattino lo fa la nuova');
esegui(); s.apriPannello();
check(F.mostrata && /Barista Flow/.test(F.mostrata.html || ''), 'il menu del foglio apre il pannello della nuova');
check(s.VERSIONE === V, 'le variabili dell’installata restano sue');
check(pan('aggiorna-ponte').gia === true, 'riaggiornare con la stessa: niente');

// 2. cache scaduta, foglio cambiato o cancellato
s.cache.clear();
check(pan('ciao').ciao === `sono la ${V + 1}`, 'cache scaduta: si rilegge dal foglio');
s.cache.clear(); foglio().rows[0][0] = foglio().rows[0][0].replace('Barista', 'Barista!');
check(pan('stato').stato.versione === V, 'il foglio cambiato non torna con l’impronta: risponde l’installata');
delete F.sheets['Aggiornamento del ponte']; s.cache.clear();
check(pan('stato').stato.versione === V, 'il foglio cancellato: risponde l’installata (è anche il modo per tornarci a mano)');
r = pan('aggiorna-ponte');
check(r.ok && r.nuova === V + 1 && pan('ciao').ciao === `sono la ${V + 1}`, 'riaggiornando torna la nuova');

// 3. quello che non si installa
serve(pubblicato(V + 2, {base: 2}));
r = pan('aggiorna-ponte');
check(r.ok === false && r.motivo === 'a mano' && r.nuova === V + 2 && /permessi nuovi/.test(r.messaggio) && agg().v === V + 1, `permessi nuovi (BASE 2): a mano, con il messaggio per la console (${r.messaggio})`);
serve(pubblicato(V + 2).replace('function azione_(azione, dati) {', 'function azione_(azione, dati) { ((('));
r = pan('aggiorna-ponte');
check(r.motivo === 'non parte' && agg().v === V + 1, `non si compila: no (${r.dettagli})`);
serve(pubblicato(V + 2, {coda: 'var ROTTO = nonEsiste.proprio;'}));
check(pan('aggiorna-ponte').motivo === 'non parte', 'si rompe partendo: no');
serve('<html>404</html>');
check(pan('aggiorna-ponte').motivo === 'non è il ponte', 'una pagina che non è il ponte: no');
serve('', 404);
r = pan('aggiorna-ponte');
check(r.motivo === 'scaricare' && /404/.test(r.dettagli) && /scaricare la versione nuova/.test(r.messaggio), 'GitHub non lo dà: «scaricare»');
rete[RAW] = {errore: 'Address unavailable'}; rete[PAGES] = {testo: pubblicato(V + 2)};
r = pan('aggiorna-ponte');
check(r.ok && r.nuova === V + 2 && pan('ciao').ciao === `sono la ${V + 2}`, 'il repository non risponde: dal sito');

// 4. una versione che si rompe rispondendo alle richieste: dopo tre volte in dieci minuti si torna all'installata
serve(pubblicato(V + 3).replace("  if (p.cosa === 'abbina') return json(abbina_(p));", "  if (p.cosa === 'rompi') throw new Error('rotto apposta');\n  if (p.cosa === 'abbina') return json(abbina_(p));"));
check(pan('aggiorna-ponte').nuova === V + 3, `installata la ${V + 3}`);
const rompi = () => { esegui(); try { s.doPost({postData: {contents: JSON.stringify({cosa: 'rompi'})}}); return false; } catch (err) { return /rotto apposta/.test(err.message); } };
check(rompi() && rompi() && !agg().rotto, 'una o due volte può essere Google: l’errore arriva come sempre');
check(rompi() && agg().rotto === 'rotto apposta', 'la terza in dieci minuti: segnata rotta');
check(pan('stato').stato.versione === V && pan('stato').stato.aggiornamento.rotto === 'rotto apposta', 'risponde l’installata, e la console lo vede');
r = pan('aggiorna-ponte');
check(r.ok === false && r.motivo === 'rotto', 'la stessa versione rotta non si reinstalla');

// 5. il pannello di chi non è il proprietario resta chiuso anche dalla nuova
serve(pubblicato(V + 4));
check(pan('aggiorna-ponte').nuova === V + 4, `installata la ${V + 4}`);
const s2 = crea(SRC, {now: () => now, SpreadsheetApp: F.app, UrlFetchApp, attivo: () => 'altro@gmail.com', email: 'ponte.bar@gmail.com', props: s.props});
let chiuso = false; try { s2.pannello('stato'); } catch (err) { chiuso = /si apre solo/.test(err.message); }
check(chiuso, 'chi non è il proprietario: il pannello resta chiuso anche con la versione scaricata');
r = JSON.parse(s2.doGet({parameter: {}}).t);
check(r.versione === V + 4 && r.servizio === 'barista-flow-claude' && !r.html, 'agli altri il ponte dice solo che c’è, con la versione nuova');

console.log(fails ? `\n${fails} controlli falliti` : '\nAggiornamento del ponte: tutto a posto');
process.exit(fails ? 1 : 0);
