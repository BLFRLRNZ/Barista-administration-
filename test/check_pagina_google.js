// La pagina della console come arriva dal ponte su Google. Prima di servirla, HtmlService toglie i commenti dagli script
// con un lettore che conosce le stringhe '…' e "…", le regex e i commenti, ma non i template `…`: due barre di fila in un
// template, fuori da virgolette, per lui aprono un commento e il resto della riga sparisce. Su Safari la console della
// versione 4 non partiva per questo («Unexpected identifier '$'»). Il difetto è descritto da Tanaike:
// https://tanaikech.github.io/2020/05/10/when-/-in-template-literal-is-used-in-a-html-file-in-script-editor-it-is-used-as-a-comment-start
// Qui si fa lo stesso taglio e si controlla che ogni script della pagina si legga ancora.
// Uso: node test/check_pagina_google.js
const fs = require('fs'), path = require('path');
const {crea, foglioFinto} = require('./gs_sandbox');

let errori = 0;
const check = (ok, msg) => { console.log((ok ? 'OK   ' : 'NO   ') + msg); if (!ok) errori++; };

// il taglio dei commenti come lo fa Google: stringhe e regex restano, i commenti spariscono (gli a capo restano),
// e l'apice inverso è un carattere qualsiasi
function comeGoogle(js) {
  let out = '', i = 0;
  const n = js.length;
  const regexQui = () => {   // una / apre una regex dopo un operatore, una parentesi aperta o certe parole
    const t = out.replace(/\s+$/, ''), c = t.slice(-1), w = /([A-Za-z_$][\w$]*)$/.exec(t);
    return !c || /[(,=:[!&|?{};+\-*%<>~^]/.test(c) || !!(w && /^(return|typeof|case|do|else|in|instanceof|new|delete|void|throw)$/.test(w[1]));
  };
  while (i < n) {
    const c = js[i], d = js[i + 1];
    if (c === '/' && d === '/') { while (i < n && js[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const j = js.indexOf('*/', i + 2), fine = j < 0 ? n : j + 2; out += js.slice(i, fine).replace(/[^\n]/g, ''); i = fine; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < n && js[j] !== c && js[j] !== '\n') j += js[j] === '\\' ? 2 : 1; out += js.slice(i, j + 1); i = j + 1; continue; }
    if (c === '/' && regexQui()) {
      let j = i + 1, classe = false;
      while (j < n && js[j] !== '\n') {
        if (js[j] === '\\') { j += 2; continue; }
        if (js[j] === '[') classe = true; else if (js[j] === ']') classe = false; else if (js[j] === '/' && !classe) break;
        j++;
      }
      j++; while (j < n && /[a-z]/i.test(js[j])) j++;
      out += js.slice(i, j); i = j; continue;
    }
    out += c; i++;
  }
  return out;
}
const leggibile = js => { try { new Function(js); return ''; } catch (e) { return e.message; } };
const scripts = h => [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

// il taglio fa quello che fa Google
check(!!leggibile(comeGoogle('const a = `https://x.it/${1}`;\nconst b = 2;')), 'un indirizzo in un template si rompe, come su Google');
check(/Unexpected identifier '\$'/.test(leggibile(comeGoogle("function f(m) {\n  if (m) return `https://x.it/${m}`;\n  return '';\n}\ndocument.title = `${f(1)}`;"))), 'e dà lo stesso errore visto su Safari con la versione 5');
check(!leggibile(comeGoogle('const a = `<a href="https://x.it/">x</a>`; // commento\nconst b = 2;')), 'fra virgolette dentro un template resta, come su Google');
check(!leggibile(comeGoogle("const r = /[&<>\"']/g, s = 'a//b', t = /^https?:\\/{2}/; /* nota */ const u = 1 / 2 / 3;")), 'regex, stringhe e divisioni restano');
check(comeGoogle('const a = 1; // via\nconst b = 2; /* via */').replace(/\s+$/, '') === 'const a = 1; \nconst b = 2;', 'i commenti spariscono, gli a capo restano');

// la pagina vera, come la serve il ponte al proprietario, con un cliente
const src = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'claude-ponte.gs'), 'utf8');
const OWNER = 'ponte.bar@gmail.com';
const s = crea(src, {SpreadsheetApp: foglioFinto().app, attivo: () => OWNER, email: OWNER});
s.pannello('aggiungi', {nome: 'Bar Prova', ragione: 'Bar Prova s.r.l.', referente: 'Mario Rossi', telefono: '3331234567', email: 'prova@example.com', tetto: 200});
const pag = s.doGet({parameter: {}}).html;
check(pag && pag.includes('let ST = {'), 'la pagina del proprietario, con lo stato dentro');
const ss = scripts(pag);
check(ss.length === 3, `tre script nella pagina: guardiano, QR, console (${ss.length})`);
ss.forEach((js, k) => {
  check(!leggibile(js), `script ${k + 1}: si legge così com'è`);
  const e = leggibile(comeGoogle(js));
  check(!e, `script ${k + 1}: si legge anche dopo il taglio dei commenti di Google${e ? ' — ' + e : ''}`);
});
// e l'app, che Google non tocca: deve leggersi comunque
const app = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
scripts(app).forEach((js, k) => check(!leggibile(js) && !leggibile(comeGoogle(js)), `app, script ${k + 1}: si legge`));

console.log(errori ? `\n${errori} controlli non passati` : '\nPagina su Google: tutto a posto');
process.exit(errori ? 1 : 0);
