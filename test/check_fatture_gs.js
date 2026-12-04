// Il controllo delle fatture nel ponte (apps-script/claude-ponte.gs), fuori da Google: foglio, proprietà e API finti.
// Controlla: GET che dice se c'è; per le righe, il PDF e il riordino lo schema dato a Claude, le regole e i dati;
// che documento è un PDF (versione 14: fattura, ordine, DDT…), anche senza righe, con il suo numero;
// la risposta ripulita (id che non esistono, righe doppie o inventate, valori non ammessi, unioni fra unità diverse,
// unità di articoli bloccati); i conti a parte (non nel tetto delle foto, ma nel costo del mese); il registro
// «Letture»; servizio limitato, richieste malformate, la sicura del mese, errori di Claude; lo stato per il pannello.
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
const json = (obj, stop = 'end_turn', usage = {input_tokens: 9000, output_tokens: 900}) => ({code: 200, body: {id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: stop, content: [{type: 'text', text: JSON.stringify(obj)}], usage}});

let now = Date.parse('2026-12-01T12:00:00+01:00');
const F = foglioFinto({createMenu() { return {addItem() { return this; }, addToUi() {}}; }, showModalDialog() {}});
const s = crea(src, {now: () => now, SpreadsheetApp: F.app, UrlFetchApp, attivo: () => '', email: 'ponte.bar@gmail.com'});
const out = r => JSON.parse(r.t);
const get = q => out(s.doGet({parameter: q}));
const post = b => out(s.doPost({postData: {contents: JSON.stringify(b)}}));
s.prepara_();
F.sheets.Bar.appendRow(['Bar Centrale', 'BF-7KQ3-M9XT', 'automatico', 200, 0, '', '']);
F.sheets.Bar.appendRow(['Bar Fermo', 'BF-AAAA-BBBB', 'limitato', 200, 0, '', '']);
s.props.set('CHIAVE_API', 'sk-ant-prova-0123456789abcdefghij');

const ARTICOLI = [
  {id: 'a-farina00', nome: 'Farina 00', unita: 'kg', categoria: 'materia', conf: '25 kg', prezzo: 0.74},
  {id: 'a-panna', nome: 'Panna fresca 35%', unita: 'l', categoria: 'materia', conf: '0,5 l', prezzo: 4.6},
  {id: 'a-farina-tipo00', nome: 'FARINA TIPO 00', unita: 'kg', categoria: 'materia', conf: '', prezzo: 0.8},
  {id: 'a-uova', nome: 'Uova', unita: 'pz', categoria: 'materia', conf: '30 pz', prezzo: 0.25, bloccato: true}
];
const RIGHE = [
  {i: 0, descr: 'FARINA DI GRANO TENERO TIPO 00 SACCO 25KG', codice: 'F00-25', qta: 2, um: 'PZ', prezzo: 18.5, totale: 37},
  {i: 1, descr: 'FARINA MANITOBA W350 SACCO 10KG', codice: 'MAN-10', qta: 1, um: 'PZ', prezzo: 14.9, totale: 14.9},
  {i: 3, descr: 'CONTRIBUTO TRASPORTO', codice: '', qta: null, um: '', prezzo: 4, totale: 4}
];
const richiesta = (extra = {}) => ({codice: 'BF-7KQ3-M9XT', cosa: 'fatture', modo: 'righe', fornitore: {nome: 'Molino Esempio S.r.l.', piva: '90000000011'}, righe: RIGHE, articoli: ARTICOLI, ...extra});

// GET: l'app sa che c'è il controllo delle fatture
let r = get({codice: 'BF-7KQ3-M9XT'});
check(r.ok && r.versione === 15 && r.fatture === true, `GET: ponte versione 15, controllo delle fatture acceso (${JSON.stringify({v: r.versione, f: r.fatture})})`);
check(get({codice: 'BF-AAAA-BBBB'}).fatture === false, 'GET: servizio limitato, niente controllo delle fatture');

// 1. le righe di una fattura XML
const nuovoManitoba = {nome: 'Farina Manitoba W350', categoria: 'materia', unita: 'kg', confQta: 10, confUnita: 'kg', conservazione: 'ambiente', allergeni: ['glutine', 'inventato']};
api.reply = () => json({documento: {merce: true, nota: ''}, righe: [
  {i: 0, tipo: 'articolo', articolo: 'a-farina00', nuovo: nuovoManitoba, fattore: 25, lotto: '', scadenza: '', nota: '', sicuro: true},
  {i: 1, tipo: 'nuovo', articolo: '', nuovo: nuovoManitoba, fattore: 10, lotto: 'MB2611', scadenza: '2027-06-31', nota: '', sicuro: false},
  {i: 1, tipo: 'articolo', articolo: 'a-farina00', nuovo: nuovoManitoba, fattore: 1, lotto: '', scadenza: '', nota: 'doppione', sicuro: true},
  {i: 3, tipo: 'non_merce', articolo: '', nuovo: nuovoManitoba, fattore: 7, lotto: '', scadenza: '', nota: '', sicuro: true},
  {i: 9, tipo: 'articolo', articolo: 'a-panna', nuovo: nuovoManitoba, fattore: 1, lotto: '', scadenza: '', nota: 'riga inventata', sicuro: true}]});
r = post(richiesta());
let b = api.calls.at(-1).body, dati = JSON.parse(b.messages[0].content);
check(b.model === 'claude-haiku-5-5' && b.max_tokens >= 8000 && b.output_config.effort === 'medium' && b.output_config.format.type === 'json_schema', `a Claude: modello e impegno delle impostazioni, risposta con lo schema (${b.max_tokens} token)`);
const sch = b.output_config.format.schema, it = sch.properties.righe.items;
check(it.required.includes('i') && !it.required.includes('descr') && it.properties.tipo.enum.join() === 'articolo,nuovo,non_merce' && it.properties.nuovo.properties.allergeni.items.enum.includes('glutine'),
      'lo schema delle righe: indice, tipo, articolo nuovo con gli allergeni della lista');
check(/abbinamento|fattore/.test(b.system) && /Farina 00 e Farina Manitoba/.test(b.system) && !/ricostruisci la fattura/.test(b.system) && !/che documento è/.test(b.system) && !sch.properties.documento.properties.tipo, 'le regole: abbinare, il fattore, i prodotti diversi; niente regole del PDF né il tipo di documento (non c’è il testo)');
check(dati.articoli.length === 4 && dati.righe.length === 3 && dati.fornitore.nome === 'Molino Esempio S.r.l.' && !dati.testo, 'a Claude vanno articoli, righe e fornitore');
check(r.ok && r.documento.merce === true && r.righe.length === 3, `risposta: 3 righe, la doppia e quella inventata tolte (${r.righe && r.righe.map(x => x.i).join()})`);
const R = Object.fromEntries((r.righe || []).map(x => [x.i, x]));
check(R[0].tipo === 'articolo' && R[0].articolo === 'a-farina00' && R[0].fattore === 25 && R[0].nuovo === null && R[0].sicuro === true, 'riga 0: la Farina 00 dell’elenco, 1 sacco = 25 kg');
check(R[1].tipo === 'nuovo' && R[1].nuovo.nome === 'Farina Manitoba W350' && R[1].nuovo.allergeni.join() === 'glutine' && R[1].nuovo.confQta === 10 && R[1].lotto === 'MB2611' && R[1].scadenza === '' && R[1].sicuro === false,
      'riga 1: un articolo nuovo, allergeni solo della lista, una data che non esiste tolta');
check(R[3].tipo === 'non_merce' && R[3].fattore === 0 && R[3].articolo === '', 'riga 3: non è merce, fattore 0');
let L = F.sheets.Letture.rows.at(-1);
check(L[1] === 'Bar Centrale' && L[3] === 'fatture' && L[4] === 0 && L[5] === 9000 && L[6] === 900 && L[7] > 0 && L[8] === 'ok · 3 righe', `nel registro «Letture»: fatture, token, costo (${L.join(' | ')})`);
let uso = JSON.parse(s.props.get('fatt|BF-7KQ3-M9XT')), foto = JSON.parse(s.props.get('uso|BF-7KQ3-M9XT')), mesi = JSON.parse(s.props.get('MESI'));
check(uso.mese === '2026-12' && uso.n === 1 && uso.costo > 0 && foto.n === 0 && Math.abs(foto.costo - uso.costo) < 1e-9 && mesi['2026-12'].fz === 1 && Math.abs(mesi['2026-12'].fzc - uso.costo) < 1e-9 && !mesi['2026-12'].f,
      `conti a parte: 1 controllo, il costo nel mese del bar e nei totali, le foto del tetto no (${JSON.stringify({uso, foto, mese: mesi['2026-12']})})`);

// un id che non c'è diventa un articolo nuovo; una fattura di servizi
api.reply = () => json({documento: {merce: false, nota: 'Bolletta della luce'}, righe: [{i: 0, tipo: 'articolo', articolo: 'a-che-non-ce', nuovo: {...nuovoManitoba, categoria: 'boh', unita: 'tonnellate'}, fattore: -3, lotto: '', scadenza: '2027-01-10', nota: '', sicuro: true}]});
r = post(richiesta({righe: [RIGHE[0]]}));
check(r.ok && r.documento.merce === false && r.documento.nota === 'Bolletta della luce' && r.righe[0].tipo === 'nuovo' && r.righe[0].nuovo.categoria === 'materia' && r.righe[0].nuovo.unita === 'kg' && r.righe[0].fattore === 0 && r.righe[0].scadenza === '2027-01-10',
      `id inesistente: proposta come articolo nuovo, valori non ammessi ripuliti; fattura di servizi segnalata (${JSON.stringify(r.righe && r.righe[0])})`);

// 2. un PDF da rileggere: il testo, e la fattura ricostruita
api.reply = () => json({documento: {merce: true, nota: '', numero: ' 87 ', data: '2026-11-29', fornitore: 'Ortofrutta Esempio', piva: 'IT 900 000 000 77', imponibile: 23, totale: 23.92},
  righe: [{descr: 'LIMONI DI SICILIA', codice: '', qta: 3, um: 'KG', prezzo: 2.2, totale: 6.6, tipo: 'nuovo', articolo: '', nuovo: {...nuovoManitoba, nome: 'Limoni', allergeni: []}, fattore: 1, lotto: '', scadenza: '', nota: '', sicuro: true}]});
r = post({codice: 'BF-7KQ3-M9XT', cosa: 'fatture', modo: 'pdf', fornitore: {nome: 'Ortofrutta'}, testo: ['Ortofrutta Esempio di Mario Rossi', 'FATTURA N. 87 DEL 29/11/2026', 'LIMONI DI SICILIA  3,00  KG  2,20  6,60  4%'], articoli: ARTICOLI});
b = api.calls.at(-1).body; dati = JSON.parse(b.messages[0].content);
check(b.output_config.format.schema.properties.righe.items.required.includes('descr') && b.output_config.format.schema.properties.documento.required.includes('imponibile') && /ricostruisci la fattura/.test(b.system) && dati.testo.length === 3 && !dati.righe,
      'PDF: le regole per ricostruire la fattura, lo schema con righe e totali, il testo del PDF');
check(r.ok && r.documento.numero === '87' && r.documento.piva === '90000000077' && r.documento.data === '2026-11-29' && r.righe.length === 1 && r.righe[0].descr === 'LIMONI DI SICILIA' && r.righe[0].qta === 3 && r.righe[0].totale === 6.6 && !('i' in r.righe[0]),
      `PDF: numero, partita IVA, data e righe ripuliti (${JSON.stringify(r.documento)})`);
check(F.sheets.Letture.rows.at(-1)[8] === 'ok · 1 riga dal PDF', 'nel registro: la riga letta dal PDF');

// 2b. che documento è un PDF (dalla versione 14): un ordine non è una fattura, e il suo numero non è quello di una fattura
const ORDINE = ['Bar Centrale', 'ORDINE N. 4512 DEL 01/12/2026', 'Fornitore: Molino Esempio S.r.l.', 'FARINA 00 SACCO 25KG  2  PZ'];
check(/che documento è/.test(b.system) && b.output_config.format.schema.properties.documento.required.includes('tipo') && b.output_config.format.schema.properties.documento.properties.tipo.enum.join() === 'fattura,nota_credito,ordine,ddt,preventivo,proforma,altro',
      'PDF da rileggere: anche che documento è (fattura, nota di credito, ordine, DDT, preventivo, proforma, altro)');
api.reply = () => json({documento: {merce: false, nota: 'Ordine del bar al Molino Esempio', tipo: 'ordine', numero: '4512', data: '2026-12-01'},
  righe: [{i: 0, tipo: 'articolo', articolo: 'a-farina00', nuovo: null, fattore: 25, lotto: '', scadenza: '', nota: '', sicuro: true}]});
r = post({codice: 'BF-7KQ3-M9XT', cosa: 'fatture', modo: 'righe', fornitore: {nome: 'Molino Esempio S.r.l.'}, righe: [], articoli: [], testo: ORDINE});
b = api.calls.at(-1).body; dati = JSON.parse(b.messages[0].content);
const sd = b.output_config.format.schema.properties.documento;
check(dati.testo.length === 4 && dati.righe.length === 0 && dati.articoli.length === 0 && ['tipo', 'numero', 'data'].every(k => sd.required.includes(k)) && /Vs\. ordine n\. 45/.test(b.system) && /mai il numero di un ordine/.test(b.system),
      'un PDF letto bene, senza righe da abbinare: a Claude solo il testo, con le regole del tipo e lo schema con tipo, numero e data');
check(r.ok && r.documento.tipo === 'ordine' && r.documento.numero === '4512' && r.documento.data === '2026-12-01' && r.righe.length === 0 && /Ordine del bar/.test(r.documento.nota),
      `per Claude è un ordine: tipo, il suo numero e la data; le righe non servono (${JSON.stringify(r.documento)})`);
check(F.sheets.Letture.rows.at(-1)[8] === 'ok · 0 righe · ordine', `nel registro: «ordine» (${F.sheets.Letture.rows.at(-1)[8]})`);
api.reply = () => json({documento: {merce: true, nota: '', tipo: 'fattura', numero: 'A-90', data: '2026-12-02'},
  righe: [{i: 0, tipo: 'articolo', articolo: 'a-farina00', nuovo: null, fattore: 25, lotto: '', scadenza: '', nota: '', sicuro: true}]});
r = post(richiesta({righe: [RIGHE[0]], testo: ['FATTURA N. A-90 DEL 02/12/2026', 'Rif. Vs. ordine n. 4512 del 01/12/2026', 'FARINA DI GRANO TENERO TIPO 00 SACCO 25KG  2  PZ  18,50  37,00']}));
check(r.ok && r.documento.tipo === 'fattura' && r.documento.numero === 'A-90' && r.righe.length === 1 && r.righe[0].articolo === 'a-farina00', 'una fattura che cita l’ordine: resta fattura, con il suo numero e le righe abbinate');
api.reply = () => json({documento: {merce: true, nota: '', tipo: 'boh', numero: ' 7 ', data: '2026-02-30'}, righe: []});
r = post(richiesta({righe: [RIGHE[1]], testo: ['documento strano']}));
check(r.ok && r.documento.tipo === '' && r.documento.numero === '7' && r.documento.data === '', 'un tipo che non esiste e una data impossibile: tolti');
check(post({codice: 'BF-7KQ3-M9XT', cosa: 'fatture', modo: 'righe', righe: [], articoli: []}).errore === 'richiesta', 'senza righe e senza testo: richiesta sbagliata');

// 3. riordinare gli articoli
api.reply = () => json({proposte: [
  {tipo: 'unisci', id: 'a-farina-tipo00', in: 'a-farina00', cambia: [], campi: nuovoManitoba, motivo: 'Lo stesso prodotto scritto in due modi'},
  {tipo: 'unisci', id: 'a-panna', in: 'a-farina00', cambia: [], campi: nuovoManitoba, motivo: 'unità diverse: non si può'},
  {tipo: 'unisci', id: 'a-uova', in: 'a-che-non-ce', cambia: [], campi: nuovoManitoba, motivo: 'non esiste'},
  {tipo: 'modifica', id: 'a-uova', in: '', cambia: ['unita', 'conservazione', 'conservazione'], campi: {...nuovoManitoba, nome: 'Uova fresche', unita: 'kg', conservazione: 'frigo'}, motivo: 'Le uova vanno in frigo'},
  {tipo: 'modifica', id: 'a-panna', in: '', cambia: ['unita'], campi: {...nuovoManitoba, unita: 'kg'}, motivo: 'niente da fare se bloccato?'},
  {tipo: 'modifica', id: 'a-farina-tipo00', in: '', cambia: ['nome'], campi: nuovoManitoba, motivo: 'già unita: si salta'}]});
r = post({codice: 'BF-7KQ3-M9XT', cosa: 'fatture', modo: 'riordino', articoli: ARTICOLI});
b = api.calls.at(-1).body;
check(/proponi come metterlo in ordine/.test(b.system) && b.output_config.format.schema.properties.proposte.items.properties.tipo.enum.join() === 'unisci,modifica', 'riordino: le sue regole e il suo schema');
const P = r.proposte || [];
check(r.ok && P.length === 3, `riordino: 3 proposte valide su 6 (${P.map(x => x.tipo + ':' + x.id).join(', ')})`);
check(P[0].tipo === 'unisci' && P[0].id === 'a-farina-tipo00' && P[0].in === 'a-farina00', 'unione fra due articoli in kg');
check(P[1].tipo === 'modifica' && P[1].id === 'a-uova' && P[1].cambia.join() === 'conservazione' && P[1].campi.conservazione === 'frigo', 'articolo bloccato (lotti o ricette): l’unità non si cambia, la conservazione sì');
check(P[2].tipo === 'modifica' && P[2].id === 'a-panna' && P[2].cambia.join() === 'unita', 'articolo libero: l’unità si può cambiare');
check(F.sheets.Letture.rows.at(-1)[3] === 'riordino' && F.sheets.Letture.rows.at(-1)[8] === 'ok · 3 proposte', 'nel registro: riordino, 3 proposte');

// 4. no: servizio limitato, richieste malformate, la sicura del mese, Claude che sbaglia (senza le risposte di prima nella cache)
s.cache.clear();
const n0 = api.calls.length;
check(post(richiesta({codice: 'BF-AAAA-BBBB'})).errore === 'limitato', 'servizio limitato: niente controllo');
check(post(richiesta({modo: 'boh'})).errore === 'richiesta' && post(richiesta({righe: []})).errore === 'richiesta' && post({codice: 'BF-7KQ3-M9XT', cosa: 'fatture', modo: 'pdf', articoli: ARTICOLI}).errore === 'richiesta'
  && post({codice: 'BF-7KQ3-M9XT', cosa: 'fatture', modo: 'riordino', articoli: [ARTICOLI[0]]}).errore === 'richiesta' && post(richiesta({articoli: Array(2001).fill(ARTICOLI[0])})).errore === 'richiesta',
      'richieste malformate: modo, righe vuote, PDF senza testo, riordino con un articolo solo, troppi articoli');
check(api.calls.length === n0, 'e Claude non viene chiamato');
s.props.set('fatt|BF-7KQ3-M9XT', JSON.stringify({mese: '2026-12', n: 3000, costo: 1}));
check(post(richiesta()).errore === 'tetto' && api.calls.length === n0, 'la sicura del mese (3000 controlli): ferma, senza chiamare Claude');
s.props.set('fatt|BF-7KQ3-M9XT', JSON.stringify({mese: '2026-11', n: 3000, costo: 1}));
api.reply = () => ({code: 401, body: {type: 'error', error: {type: 'authentication_error', message: 'invalid x-api-key'}}});
check(post(richiesta()).errore === 'chiave_api' && /^chiave_api/.test(F.sheets.Letture.rows.at(-1)[8]), 'il mese nuovo riparte; chiave rifiutata: errore nel registro');
api.reply = () => json({documento: {merce: true, nota: ''}, righe: []}, 'max_tokens');
check(post(richiesta()).errore === 'claude' && F.sheets.Letture.rows.at(-1)[8] === 'risposta troncata', 'risposta troncata: errore, ma i token si contano');
api.reply = () => ({code: 200, body: {stop_reason: 'end_turn', content: [{type: 'text', text: 'non è JSON'}], usage: {input_tokens: 10, output_tokens: 5}}});
check(post(richiesta()).errore === 'claude' && F.sheets.Letture.rows.at(-1)[8] === 'risposta non leggibile', 'risposta non leggibile: errore');

// 5. lo stato per il pannello (il conto del bar è ripartito sopra: 2 controlli da allora; i totali del mese li hanno tutti)
const st = s.stato_(), bc = st.bar.find(x => x.codice === 'BF-7KQ3-M9XT'), m = st.mesi.find(x => x.mese === '2026-12');
check(bc.fatture && bc.fatture.n === 2 && bc.fatture.costo > 0 && bc.usate === 0, `pannello: i controlli del mese del bar, a parte dalle foto (${JSON.stringify(bc.fatture)})`);
check(st.fatture.length >= 5 && st.fatture.every(x => x.cosa === 'fatture' || x.cosa === 'riordino') && st.letture.every(x => x.cosa !== 'fatture' && x.cosa !== 'riordino'), 'pannello: gli ultimi controlli in un elenco loro, fuori dalle letture delle foto');
check(m && m.fatture === 9 && m.costoFatture > 0 && m.foto === 0, `pannello: il mese con controlli e costo (${JSON.stringify(m)})`);
const lt = s.azione_('letture', {codice: 'BF-7KQ3-M9XT'});
check(lt.fatture && lt.fatture.n === 2 && lt.letture.every(x => x.cosa !== 'fatture'), 'pannello, scheda del bar: i controlli del mese');

// 6. la stessa fattura da due dispositivi del bar: entro sei ore risponde la cache, senza Claude, senza costo e senza riga nel registro
s.cache.clear();
api.reply = () => json({documento: {merce: true, nota: ''}, righe: [{i: 0, tipo: 'articolo', articolo: 'a-farina00', nuovo: null, fattore: 25, lotto: '', scadenza: '', nota: '', sicuro: true}]});
const c0 = api.calls.length, u0 = JSON.parse(s.props.get('fatt|BF-7KQ3-M9XT')).n, l0 = F.sheets.Letture.rows.length;
const r1 = post(richiesta({righe: [RIGHE[0]]})), r2 = post(richiesta({righe: [RIGHE[0]]}));
check(r1.ok && r1.righe.length === 1 && JSON.stringify(r2) === JSON.stringify(r1) && api.calls.length === c0 + 1 && JSON.parse(s.props.get('fatt|BF-7KQ3-M9XT')).n === u0 + 1 && F.sheets.Letture.rows.length === l0 + 1,
      `stessa fattura e stessi articoli: la seconda volta la cache, senza Claude né costo (${api.calls.length - c0} chiamate)`);
post(richiesta({righe: [RIGHE[0]], articoli: ARTICOLI.map(a => a.id === 'a-farina00' ? {...a, prezzo: 0.81} : a)}));
check(api.calls.length === c0 + 2, 'cambia l’ultimo prezzo di un articolo: è un’altra domanda, si chiede a Claude');
s.salvaImpostazioni_({impegno: 'high'}); post(richiesta({righe: [RIGHE[0]]}));
const alto = api.calls.at(-1).body.output_config.effort;
s.salvaImpostazioni_({impegno: 'medium'}); post(richiesta({righe: [RIGHE[0]]}));
check(alto === 'high' && api.calls.length === c0 + 3, 'cambiato l’impegno nella console, la stessa fattura si chiede di nuovo a Claude; tornato com’era, vale la risposta di prima');
post({codice: 'BF-7KQ3-M9XT', cosa: 'fatture', modo: 'riordino', articoli: ARTICOLI}); post({codice: 'BF-7KQ3-M9XT', cosa: 'fatture', modo: 'riordino', articoli: ARTICOLI});
check(api.calls.length === c0 + 5, 'il riordino non usa la cache');
api.reply = () => ({code: 529, body: {type: 'error', error: {type: 'overloaded_error', message: 'Overloaded'}}});
const x1 = post(richiesta({righe: [RIGHE[1]]}));
api.reply = () => json({documento: {merce: true, nota: ''}, righe: []});
check(x1.errore === 'occupato' && post(richiesta({righe: [RIGHE[1]]})).ok && api.calls.length >= c0 + 7, 'un errore non resta in cache: si riprova davvero');
const c1 = api.calls.length; now += 7 * 3600e3;
check(post(richiesta({righe: [RIGHE[0]]})).ok && api.calls.length === c1 + 1, 'dopo sei ore la cache è scaduta: si chiede di nuovo');

console.log(fails ? `\n${fails} controlli falliti` : '\nControllo delle fatture nel ponte: tutto a posto');
process.exit(fails ? 1 : 0);
