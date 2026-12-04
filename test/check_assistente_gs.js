// L'assistente dell'app del bar nel ponte (apps-script/claude-ponte.gs), fuori da Google: foglio, proprietà e API finti.
// Controlla: GET che dice se c'è l'assistente; regole del ponte davanti alle istruzioni dell'app; strumenti e
// conversazione passati a Claude, con il segno della cache dei prompt; risposta con testo e strumenti; il ragionamento
// di Claude che torna all'app e da lì, uguale, a Claude (non nella chat Aiuto); domande contate
// (i giri degli strumenti no); costo con la cache; tetto del mese e tetto dei giri; servizio limitato; richieste
// malformate; registro «Letture» e costo nel mese. Il piano: i bar senza l'assistente hanno solo la chat Aiuto (niente
// strumenti, regole sue, tetto suo, «aiuto» nel registro), e l'assistente chiesto da loro si rifiuta.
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
F.sheets.Bar.appendRow(['Bar Semplice', 'BF-CCCC-DDDD', 'automatico', 200, 0, '', '', '', '', '', '', '', '', '', '', '', '', 'no']);
s.props.set('CHIAVE_API', 'sk-ant-prova-0123456789abcdefghij');

const STRUMENTI = [
  {name: 'lotti_prodotti', description: 'I lotti prodotti in un periodo', input_schema: {type: 'object', properties: {dal: {type: 'string'}, al: {type: 'string'}}}},
  {name: 'prepara_produzione', description: 'Apre il modulo della produzione compilato', input_schema: {type: 'object', properties: {scheda: {type: 'string'}, quantita: {type: 'number'}}, required: ['scheda', 'quantita']}},
];
const SISTEMA = 'Oggi è lunedì 24 novembre 2026. Il bar si chiama Bar Centrale.\n\nGuida dell’app: …';
const domanda = (testo, extra = {}) => ({codice: 'BF-7KQ3-M9XT', cosa: 'assistente', sistema: SISTEMA, strumenti: STRUMENTI, messaggi: [{role: 'user', content: testo}], domanda: true, ...extra});

// GET: l'app sa se c'è l'assistente e quante domande restano
let r = get({codice: 'BF-7KQ3-M9XT'});
check(r.ok && r.versione === 15 && r.assistente === true && r.assistenteTetto === 100 && r.assistenteRimaste === 100, `GET: assistente acceso, 100 domande al mese (${JSON.stringify({a: r.assistente, t: r.assistenteTetto, rim: r.assistenteRimaste})})`);
check(get({codice: 'BF-AAAA-BBBB'}).assistente === false && get({codice: 'BF-AAAA-BBBB'}).aiuto === false, 'GET: servizio limitato, niente assistente né chat Aiuto');
r = get({codice: 'BF-CCCC-DDDD'});
check(r.assistente === false && r.aiuto === true && r.aiutoTetto === 30 && r.aiutoRimaste === 30, `GET: bar senza l'assistente nel piano: solo la chat Aiuto, 30 domande al mese (${JSON.stringify({a: r.assistente, h: r.aiuto, t: r.aiutoTetto})})`);
check(get({codice: 'BF-7KQ3-M9XT'}).aiuto === false, 'GET: chi ha l’assistente non ha anche la chat Aiuto a parte');

// una domanda: Claude chiede uno strumento
api.reply = () => msg([{type: 'text', text: 'Guardo i lotti.'}, {type: 'tool_use', id: 'toolu_1', name: 'lotti_prodotti', input: {dal: '2026-08-01', al: '2026-08-31'}}], 'tool_use');
r = post(domanda('Quali lotti ho fatto ad agosto?'));
const b = api.calls.at(-1).body;
check(api.calls.length === 1 && b.model === 'claude-haiku-5-5' && b.max_tokens >= 1000 && b.output_config.effort === 'medium' && !b.output_config.format, `a Claude: modello e impegno delle impostazioni, risposta libera (${b.model}, ${b.output_config.effort})`);
check(Array.isArray(b.system) && b.system.length === 2 && /assistente di Barista Flow/.test(b.system[0].text) && /non inventare mai numeri/.test(b.system[0].text) && b.system[1].text === SISTEMA, 'le regole del ponte davanti, poi le istruzioni dell’app');
check(JSON.stringify(b.tools) === JSON.stringify(STRUMENTI) && b.messages.length === 1 && b.messages[0].content.length === 1 && b.messages[0].content[0].text === 'Quali lotti ho fatto ad agosto?', 'strumenti e domanda passano come sono');
check(b.system[1].cache_control?.type === 'ephemeral' && !b.system[0].cache_control && b.messages[0].content[0].cache_control?.type === 'ephemeral' && b.max_tokens === 8000,
      'cache dei prompt: il segno sull’ultimo blocco delle istruzioni e sull’ultimo messaggio; fino a 8000 token, ragionamento compreso');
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
const giro2 = api.calls.at(-1).body.messages;
check(giro2[2].content[0].cache_control?.type === 'ephemeral' && !giro2[1].content.some(x => x.cache_control) && typeof giro2[0].content === 'string', 'il segno della cache va solo sull’ultimo messaggio; il resto della conversazione resta com’era');
const uso = JSON.parse(s.props.get('aiuto|BF-7KQ3-M9XT')), mesi = JSON.parse(s.props.get('MESI')), foto = JSON.parse(s.props.get('uso|BF-7KQ3-M9XT'));
check(uso.mese === '2026-11' && uso.n === 1 && uso.chiamate === 2 && uso.costo > 0 && foto.n === 0 && Math.abs(foto.costo - uso.costo) < 1e-9 && mesi['2026-11'].a === 1 && mesi['2026-11'].c > 0,
      `conti del mese: 1 domanda, 2 giri; il costo va nel mese del bar, le foto no (${JSON.stringify({uso, foto, mese: mesi['2026-11']})})`);

// il costo con la cache: scriverla costa 1,25 volte, rileggerla 0,1; la stessa domanda con la cache costa meno
api.reply = () => msg([{type: 'text', text: 'ok'}], 'end_turn', {input_tokens: 100, cache_read_input_tokens: 9000, output_tokens: 100});
let u0 = JSON.parse(s.props.get('aiuto|BF-7KQ3-M9XT')).costo; post({...domanda('x'), domanda: false});
const conCache = JSON.parse(s.props.get('aiuto|BF-7KQ3-M9XT')).costo - u0;
api.reply = () => msg([{type: 'text', text: 'ok'}], 'end_turn', {input_tokens: 9100, output_tokens: 100});
u0 = JSON.parse(s.props.get('aiuto|BF-7KQ3-M9XT')).costo; post({...domanda('x'), domanda: false});
const senza = JSON.parse(s.props.get('aiuto|BF-7KQ3-M9XT')).costo - u0;
const atteso = Math.round(((100 + 9000 * 0.1) * 0.10 + 100 * 0.50) * 1.1 / 1e6 * 1e5) / 1e5;   // con il 10% di margine di sicurezza, al centesimo di millesimo di dollaro
check(Math.abs(conCache - atteso) < 2e-6 && senza > conCache * 3, `costo con la cache: rilettura a 0,1 dell’entrata (${conCache.toFixed(6)} contro ${senza.toFixed(6)} senza)`);
L = F.sheets.Letture.rows.at(-2);
check(L[5] === 9100 && Math.abs(L[7] - atteso) < 2e-6, 'nel registro: i token in entrata tutti, il costo con lo sconto della cache');

// il ragionamento di Claude (con l'impegno medio ragiona più spesso): torna all'app così com'è, e rimandato con il
// risultato dello strumento arriva a Claude uguale, così il piano passa da un giro all'altro
const PENSA = {type: 'thinking', thinking: '', signature: 'EqQBCkgIBxABGAIiQFirmaDiProva0123456789'};
const NASCOSTO = {type: 'redacted_thinking', data: 'EmwKAhgBEgy3vaCifrato0123456789'};
api.reply = () => msg([PENSA, NASCOSTO, {type: 'text', text: 'Preparo la produzione.'}, {type: 'tool_use', id: 'toolu_p', name: 'prepara_produzione', input: {scheda: 'Crema pasticcera', quantita: 3}}], 'tool_use');
r = post({...domanda('Fai 3 chili di crema pasticcera'), domanda: false});
check(r.ok && r.contenuto.length === 4 && JSON.stringify(r.contenuto[0]) === JSON.stringify(PENSA) && JSON.stringify(r.contenuto[1]) === JSON.stringify(NASCOSTO) && r.contenuto[3].type === 'tool_use',
      `il ragionamento di Claude torna all’app com’è, nell’ordine, prima del testo e dello strumento (${JSON.stringify(r.contenuto).slice(0, 120)})`);
api.reply = () => msg([{type: 'text', text: 'Pronta: conferma il riepilogo.'}]);
r = post({...domanda(''), domanda: false, messaggi: [{role: 'user', content: 'Fai 3 chili di crema pasticcera'}, {role: 'assistant', content: r.contenuto},
  {role: 'user', content: [{type: 'tool_result', tool_use_id: 'toolu_p', content: '{"ok":true}'}]}]});
const mandati = api.calls.at(-1).body.messages[1].content;
check(r.ok && mandati.length === 4 && JSON.stringify(mandati[0]) === JSON.stringify(PENSA) && JSON.stringify(mandati[1]) === JSON.stringify(NASCOSTO),
      'rimandato con il risultato dello strumento, il ragionamento arriva a Claude uguale');

// la chat Aiuto dei bar senza l'assistente
const aiuto = (testo, extra = {}) => ({codice: 'BF-CCCC-DDDD', cosa: 'assistente', modo: 'aiuto', sistema: 'Guida: …', strumenti: [], messaggi: [{role: 'user', content: testo}], domanda: true, ...extra});
let nc = api.calls.length;
check(post({...aiuto('Quanta farina ho?'), modo: undefined, strumenti: STRUMENTI}).errore === 'piano' && api.calls.length === nc, 'bar senza l’assistente: l’assistente con gli strumenti si rifiuta, Claude non si chiama');
check(post(aiuto('x', {strumenti: STRUMENTI})).errore === 'richiesta' && api.calls.length === nc, 'chat Aiuto con gli strumenti: richiesta rifiutata');
api.reply = () => msg([PENSA, {type: 'text', text: 'Vai in Acquisti e tocca Registra acquisto.'}, {type: 'tool_use', id: 'toolu_x', name: 'cerca', input: {}}], 'end_turn');
r = post(aiuto('Come registro una fattura?'));
const ba = api.calls.at(-1).body;
check(r.ok && r.contenuto.length === 1 && r.contenuto[0].type === 'text' && r.rimaste === 29, `chat Aiuto: risponde solo con il testo (niente strumenti né ragionamento), una domanda su 30 (${JSON.stringify(r).slice(0, 140)})`);
check(/chat Aiuto di Barista Flow/.test(ba.system[0].text) && /Non vedi i dati del bar/.test(ba.system[0].text) && !ba.tools && ba.max_tokens === 4000 && ba.system[1].cache_control,
      'chat Aiuto: regole sue (niente dati, niente azioni), nessuno strumento, risposte più corte, cache anche qui');
L = F.sheets.Letture.rows.at(-1);
check(L[1] === 'Bar Semplice' && L[3] === 'aiuto' && L[8] === 'ok', `nel registro «Letture» come «aiuto» (${JSON.stringify(L)})`);
check(s.stato_().domande.some(x => x.cosa === 'aiuto' && x.codice === 'BF-CCCC-DDDD'), 'nel pannello, tra le domande, c’è anche la chat Aiuto');
check(s.stato_().bar.find(b => b.codice === 'BF-CCCC-DDDD').assistente === false && s.stato_().bar.find(b => b.codice === 'BF-7KQ3-M9XT').assistente === true && s.stato_().tettoSoloAiuto === 30,
      'nel pannello: chi ha l’assistente e chi no, e il tetto della chat Aiuto');
s.salvaImpostazioni_({tettoSoloAiuto: '1'});
check(post(aiuto('ancora')).errore === 'tetto' && get({codice: 'BF-CCCC-DDDD'}).aiutoRimaste === 0, 'chat Aiuto: il suo tetto, a parte da quello dell’assistente');
check(s.salvaImpostazioni_({tettoSoloAiuto: 'tante'}).ok === false && s.salvaImpostazioni_({tettoSoloAiuto: '0'}).ok && get({codice: 'BF-CCCC-DDDD'}).aiuto === false
      && s.salvaImpostazioni_({tettoSoloAiuto: ''}).ok && s.imp_().tettoSoloAiuto === 30, 'tetto della chat Aiuto: non valido rifiutato, 0 la spegne, vuoto torna a 30');
// il piano si cambia dal pannello: con l'assistente il bar torna ad avere tutto
check(s.salvaCliente_({codice: 'BF-CCCC-DDDD', nome: 'Bar Semplice', assistente: 'si'}).ok && get({codice: 'BF-CCCC-DDDD'}).assistente === true && F.sheets.Bar.rows.find(x => x[1] === 'BF-CCCC-DDDD')[17] === 'sì',
      'dal pannello: «Con assistente» nel foglio diventa «sì», e il bar ha l’assistente');
check(s.salvaCliente_({codice: 'BF-CCCC-DDDD', nome: 'Bar Semplice', assistente: 'no'}).ok && get({codice: 'BF-CCCC-DDDD'}).assistente === false, '«Solo gestionale»: l’assistente si spegne');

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
  ['ragionamento nel messaggio della persona', {...domanda('x'), messaggi: [{role: 'user', content: [{type: 'thinking', thinking: '', signature: 'x'}]}]}],
  ['ragionamento senza firma', {...domanda('x'), messaggi: [{role: 'user', content: 'a'}, {role: 'assistant', content: [{type: 'thinking', thinking: 'piano'}, {type: 'text', text: 'b'}]}, {role: 'user', content: 'c'}]}],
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
