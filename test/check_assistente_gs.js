// L'assistente dell'app del bar nel ponte (apps-script/claude-ponte.gs), fuori da Google: foglio, proprietà e API finti.
// Controlla: GET che dice se c'è l'assistente; regole del ponte davanti alle istruzioni dell'app; strumenti e
// conversazione passati a Claude; risposta con testo e strumenti; domande contate (i giri degli strumenti no);
// tetto del mese e tetto dei giri; servizio limitato; richieste malformate; registro «Letture» e costo nel mese.
const fs = require('fs'), path = require('path');
const {crea, foglioFinto} = require('./gs_sandbox');
const src = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'claude-ponte.gs'), 'utf8');

let fails = 0;
const check = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };

const api = {calls: [], reply: null};
const UrlFetchApp = {fetch: (url, o) => {
  const body = JSON.parse(o.payload); api.calls.push({url, o, body});
  const r = api.reply(body);
  return {getResponseCode: () => r.code, getContentText: () => (typeof r.body === 'string' ? r.body : JSON.stringify(r.body))};
}};
const msg = (content, stop = 'end_turn', usage = {input_tokens: 4000, output_tokens: 200}) => ({code: 200, body: {id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: stop, content, usage}});

let now = Date.parse('2026-11-24T10:00:00+01:00');
const F = foglioFinto({createMenu() { return {addItem() { return this; }, addToUi() {}}; }, showModalDialog() {}});
const s = crea(src, {now: () => now, SpreadsheetApp: F.app, UrlFetchApp, attivo: () => '', email: 'ponte.bar@gmail.com'});
const out = r => JSON.parse(r.t);
const get = q => out(s.doGet({parameter: q}));
const post = b => out(s.doPost({postData: {contents: JSON.stringify(b)}}));
s.prepara_();
F.sheets.Bar.appendRow(['Bar Centrale', 'BF-7KQ3-M9XT', 'automatico', 200, 0, '', '']);
F.sheets.Bar.appendRow(['Bar Fermo', 'BF-AAAA-BBBB', 'limitato', 200, 0, '', '']);
s.props.set('CHIAVE_API', 'sk-ant-prova-0123456789abcdefghij');

const STRUMENTI = [
  {name: 'lotti_prodotti', description: 'I lotti prodotti in un periodo', input_schema: {type: 'object', properties: {dal: {type: 'string'}, al: {type: 'string'}}}},
  {name: 'prepara_produzione', description: 'Apre il modulo della produzione compilato', input_schema: {type: 'object', properties: {scheda: {type: 'string'}, quantita: {type: 'number'}}, required: ['scheda', 'quantita']}},
];
const SISTEMA = 'Oggi è lunedì 24 novembre 2026. Il bar si chiama Bar Centrale.\n\nGuida dell’app: …';
const domanda = (testo, extra = {}) => ({codice: 'BF-7KQ3-M9XT', cosa: 'assistente', sistema: SISTEMA, strumenti: STRUMENTI, messaggi: [{role: 'user', content: testo}], domanda: true, ...extra});

// GET: l'app sa se c'è l'assistente e quante domande restano
let r = get({codice: 'BF-7KQ3-M9XT'});
check(r.ok && r.versione === 10 && r.assistente === true && r.assistenteTetto === 100 && r.assistenteRimaste === 100, `GET: assistente acceso, 100 domande al mese (${JSON.stringify({a: r.assistente, t: r.assistenteTetto, rim: r.assistenteRimaste})})`);
check(get({codice: 'BF-AAAA-BBBB'}).assistente === false, 'GET: servizio limitato, niente assistente');

// una domanda: Claude chiede uno strumento
api.reply = () => msg([{type: 'text', text: 'Guardo i lotti.'}, {type: 'tool_use', id: 'toolu_1', name: 'lotti_prodotti', input: {dal: '2026-08-01', al: '2026-08-31'}}], 'tool_use');
r = post(domanda('Quali lotti ho fatto ad agosto?'));
const b = api.calls.at(-1).body;
check(api.calls.length === 1 && b.model === 'claude-haiku-5-5' && b.max_tokens >= 1000 && b.output_config.effort === 'low' && !b.output_config.format, `a Claude: modello e impegno delle impostazioni, risposta libera (${b.model}, ${b.output_config.effort})`);
check(Array.isArray(b.system) && b.system.length === 2 && /assistente di Barista Flow/.test(b.system[0].text) && /non inventare mai numeri/.test(b.system[0].text) && b.system[1].text === SISTEMA, 'le regole del ponte davanti, poi le istruzioni dell’app');
check(JSON.stringify(b.tools) === JSON.stringify(STRUMENTI) && b.messages.length === 1 && b.messages[0].content === 'Quali lotti ho fatto ad agosto?', 'strumenti e domanda passano come sono');
check(r.ok && r.fine === 'tool_use' && r.contenuto.length === 2 && r.contenuto[1].type === 'tool_use' && r.contenuto[1].name === 'lotti_prodotti' && r.contenuto[1].input.dal === '2026-08-01' && r.rimaste === 99,
      `risposta: il testo e lo strumento chiesto, una domanda contata (${JSON.stringify(r).slice(0, 160)})`);
let L = F.sheets.Letture.rows.at(-1);
check(L[1] === 'Bar Centrale' && L[3] === 'assistente' && L[4] === 0 && L[5] === 4000 && L[6] === 200 && L[7] > 0 && L[8] === 'ok · strumenti: lotti_prodotti', `nel registro «Letture»: assistente, token, costo, strumenti (${JSON.stringify(L.slice(1))})`);

// il giro dopo: l'app manda il risultato dello strumento; non è una domanda nuova
api.reply = () => msg([{type: 'text', text: 'Ad agosto hai fatto 3 lotti.'}]);
r = post({...domanda(''), domanda: false, messaggi: [
  {role: 'user', content: 'Quali lotti ho fatto ad agosto?'},
  {role: 'assistant', content: [{type: 'text', text: 'Guardo i lotti.'}, {type: 'tool_use', id: 'toolu_1', name: 'lotti_prodotti', input: {dal: '2026-08-01', al: '2026-08-31'}}]},
  {role: 'user', content: [{type: 'tool_result', tool_use_id: 'toolu_1', content: '{"lotti":3}'}]}]});
check(r.ok && r.fine === 'end_turn' && r.contenuto[0].text === 'Ad agosto hai fatto 3 lotti.' && r.rimaste === 99, 'il risultato dello strumento non conta come domanda');
check(api.calls.at(-1).body.messages.length === 3 && api.calls.at(-1).body.messages[2].content[0].type === 'tool_result', 'la conversazione con il risultato arriva a Claude');
const uso = JSON.parse(s.props.get('aiuto|BF-7KQ3-M9XT')), mesi = JSON.parse(s.props.get('MESI')), foto = JSON.parse(s.props.get('uso|BF-7KQ3-M9XT'));
check(uso.mese === '2026-11' && uso.n === 1 && uso.chiamate === 2 && uso.costo > 0 && foto.n === 0 && Math.abs(foto.costo - uso.costo) < 1e-9 && mesi['2026-11'].a === 1 && mesi['2026-11'].c > 0,
      `conti del mese: 1 domanda, 2 giri; il costo va nel mese del bar, le foto no (${JSON.stringify({uso, foto, mese: mesi['2026-11']})})`);

// richieste malformate: non si chiama Claude
const prima = api.calls.length;
const male = [
  ['nessun messaggio', {...domanda('x'), messaggi: []}],
  ['comincia l’assistente', {...domanda('x'), messaggi: [{role: 'assistant', content: 'ciao'}]}],
  ['due persone di fila', {...domanda('x'), messaggi: [{role: 'user', content: 'a'}, {role: 'user', content: 'b'}]}],
  ['un’immagine', {...domanda('x'), messaggi: [{role: 'user', content: [{type: 'image', source: {type: 'base64', media_type: 'image/png', data: 'AA=='}}]}]}],
  ['strumento senza schema', {...domanda('x'), strumenti: [{name: 'x', description: 'y'}]}],
  ['nome di strumento strano', {...domanda('x'), strumenti: [{name: 'Rm -rf', description: 'y', input_schema: {type: 'object'}}]}],
  ['troppo lunga', {...domanda('x'), sistema: 'x'.repeat(90000)}],
];
for (const [t, q] of male) check(post(q).errore === 'richiesta', `richiesta malformata (${t}): rifiutata`);
check(api.calls.length === prima, 'per le richieste malformate Claude non è stato chiamato');

// servizio limitato, codice sbagliato
api.reply = () => msg([{type: 'text', text: 'ok'}]);
check(post({...domanda('ciao'), codice: 'BF-AAAA-BBBB'}).errore === 'limitato', 'servizio limitato: l’assistente si ferma come la lettura');
check(post({...domanda('ciao'), codice: 'BF-ZZZZ-ZZZZ'}).errore === 'codice', 'codice sconosciuto');

// tetto del mese: con 0 l'assistente è spento; le domande finite fermano le domande nuove, non i giri in corso
s.salvaImpostazioni_({tettoAiuto: '2'});
check(get({codice: 'BF-7KQ3-M9XT'}).assistenteRimaste === 1, 'tetto a 2: ne resta una');
r = post(domanda('seconda domanda'));
check(r.ok && r.rimaste === 0, 'la seconda domanda passa, poi sono finite');
r = post(domanda('terza domanda'));
check(r.errore === 'tetto' && r.tetto === 2 && r.rimaste === 0, 'la terza: tetto del mese');
r = post({...domanda(''), domanda: false, messaggi: [{role: 'user', content: 'x'}, {role: 'assistant', content: [{type: 'tool_use', id: 't', name: 'lotti_prodotti', input: {}}]}, {role: 'user', content: [{type: 'tool_result', tool_use_id: 't', content: '[]'}]}]});
check(r.ok, 'i giri di una domanda già fatta finiscono anche a tetto raggiunto');
s.salvaImpostazioni_({tettoAiuto: '0'});
check(get({codice: 'BF-7KQ3-M9XT'}).assistente === false && post(domanda('ciao')).errore === 'tetto', 'tetto 0: assistente spento');
check(s.salvaImpostazioni_({tettoAiuto: 'tanti'}).ok === false && s.salvaImpostazioni_({tettoAiuto: ''}).ok && s.imp_().tettoAiuto === 100, 'tetto non valido rifiutato; vuoto torna a 100');
// il mese dopo si riparte
now = Date.parse('2026-12-01T09:00:00+01:00');
check(get({codice: 'BF-7KQ3-M9XT'}).assistenteRimaste === 100, 'il mese dopo le domande ripartono da zero');

// errori di Claude: nel registro, all'app un errore semplice
api.reply = () => ({code: 400, body: {type: 'error', error: {type: 'invalid_request_error', message: 'Your credit balance is too low'}}});
r = post(domanda('ciao'));
L = F.sheets.Letture.rows.at(-1);
check(r.errore === 'crediti' && L[3] === 'assistente' && /crediti/.test(L[8]), 'crediti finiti: lo dice all’app e lo segna');
api.reply = () => msg([], 'refusal');
check(post(domanda('qualcosa di strano')).errore === 'rifiuto', 'rifiuto di Claude');

console.log(fails ? `\n${fails} controlli falliti` : '\nAssistente nel ponte: tutto a posto');
process.exit(fails ? 1 : 0);
