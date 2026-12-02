# Barista Flow Admin

La console del servizio di [Barista Flow](https://github.com/BLFRLRNZ/BaristaFlow), per chi lo gestisce: clienti e abbonamenti, incassi, letture con Claude e avvisi ai bar. Le parti sono due:

- **Il ponte** (`apps-script/claude-ponte.gs`): uno script di Google nel tuo account, dentro un foglio Google. Risponde ai Barista Flow dei bar (abbonamento, avvisi, lettura delle etichette e della chiusura di cassa con Claude, l'assistente), custodisce la chiave API e tiene clienti, pagamenti e letture nel foglio.
- **La console**: la stessa pagina in due posti. Su Google, all'indirizzo del ponte aperto con il tuo account; e come **app** per telefono, iPad e computer (`index.html`, pubblicata con GitHub Pages su https://blfrlrnz.github.io/Barista-administration-/), da aggiungere alla schermata Home.

Barista Flow, l'app dei bar, ha il suo repository: lì il bar mette l'indirizzo del ponte e il codice che gli dai tu (Impostazioni → Servizio e collegamenti → Attivazione del servizio).

## Il ponte

Le foto dei Barista Flow dei bar non vanno a Claude direttamente: passano da `apps-script/claude-ponte.gs`, uno script di Google nell'account di chi gestisce il servizio, dentro un foglio Google. Il ponte custodisce la chiave API (i bar non la vedono mai), riconosce ogni bar dal codice, gli conta le foto del mese e chiama Claude (di partenza Haiku 5.5) con una risposta strutturata (JSON Schema): prodotto, marca, codice a barre (con la cifra di controllo verificata), lotto, scadenza e tipo, data di confezionamento, contenuto netto, e per i nuovi articoli ingredienti, allergeni, tracce e conservazione. Date impossibili e codici a barre sbagliati vengono scartati e segnati fra i dubbi. Dalla versione 13 legge anche la foto della chiusura di cassa di fine giornata, per la Prima nota del bar: data, totale con IVA, contanti, elettronico, non riscosso, numero di scontrini, reparti (con i nomi che il bar usa già) e riepilogo IVA. Conta come una foto; il bar controlla i numeri e salva.

Si installa una volta dal computer; tutto il resto si fa dalla console:

1. Crea un foglio Google, per esempio «Barista Flow – Claude». Da Estensioni → Apps Script incolla il testo di `apps-script/claude-ponte.gs` al posto di quello che c'è e salva. È un file solo: la pagina della console è già dentro.
2. Nell'editor: Esegui il deployment → Nuovo deployment → App web, Esegui come: Io, Chi ha accesso: Chiunque. La prima volta Google chiede i permessi; se avvisa che l'app non è verificata: Avanzate → Vai a … (è il tuo script). Copia l'URL dell'app web.
3. Apri quell'URL con il tuo account Google, sul computer o in Safari: è la console del servizio. Ti guida in tre passi: la chiave API, l'indirizzo per i bar (è lo stesso URL) e il primo bar.
4. Per avere la console come app sul telefono e sull'iPad, vedi «L'app» qui sotto.

La chiave API si crea su platform.claude.com. Se usi i crediti mensili di un piano Max, Ultra o Team, creala nell'organizzazione collegata al piano; conviene metterla in un workspace con un tetto di spesa mensile.

### L'assistente dei bar (dal ponte versione 8; i piani dalla 11)

Barista Flow ha un assistente: il bar scrive o parla (anche a mani libere) e risponde Claude, passando dal ponte. Sa come si usa l'app (la guida arriva dall'app con la domanda), legge i dati del bar con gli **strumenti dell'app**, che girano sul telefono del bar (al ponte e a Claude passano solo i risultati che servono alla risposta), e gestisce l'app: per registrare, modificare, archiviare, eliminare o compilare il registro HACCP prepara un riepilogo che il bar conferma con un tocco (o dicendo «sì») e può annullare; eliminare per sempre si conferma solo con il tasto rosso.

- **Piano con o senza assistente**: nella scheda del cliente, in Abbonamento, «Solo gestionale» o «Con assistente» (colonna «Assistente» del foglio «Bar»: «sì» o «no»; vuota per i bar di prima, che l'assistente lo tengono). Di partenza un cliente nuovo è «Solo gestionale». Con l'assistente il bar ha tutto; senza, Claude legge etichette e fatture e c'è la **chat Aiuto**, solo su come si usa l'app: il ponte la riconosce (modo «aiuto»), la fa rispondere con le sue regole, senza strumenti, e rifiuta l'assistente vero con l'errore «piano». Il canone di ogni piano lo scrivi tu nella scheda.
- Il ponte mette davanti le sue regole (solo app e lavoro del bar, niente dati inventati, mai «è già fatto»), poi le istruzioni dell'app, gli strumenti e la conversazione; usa il modello e l'impegno delle impostazioni (di partenza Haiku, basso). Istruzioni, guida e strumenti sono uguali a ogni giro: vanno nella **cache dei prompt** di Anthropic, e il giro dopo li rilegge a un decimo del prezzo. Il costo stimato tiene conto della cache (scriverla 1,25 volte l'entrata, rileggerla 0,1).
- **Richieste al mese per bar**: Impostazioni → Lettura con Claude → «Richieste all'assistente al mese, per i bar con l'assistente», di partenza 100, e «Domande alla chat Aiuto al mese, per i bar senza assistente», di partenza 30; 0 spegne. Conta la richiesta, non i giri: se Claude usa tre strumenti per rispondere, è una richiesta (al massimo 10 giri per richiesta nel mese). Il mese dopo si riparte.
- Ogni giro finisce nel foglio «Letture» come «assistente» o «aiuto», con token, costo stimato e gli strumenti usati; il costo si somma a quello del bar nel mese e ai totali, le foto no.
- Come la lettura, con il servizio limitato o sospeso assistente e chat Aiuto si fermano. Un'app del bar con il ponte di prima (versione 7) non mostra l'assistente.

## La console

Lo stesso indirizzo fa tre cose: ai Barista Flow dei bar risponde il ponte; aperto nel browser con l'account Google che ha pubblicato lo script mostra la console del servizio, fatta per il telefono; all'app collegata con il codice risponde come la console. Con «Esegui come: Io» Google dice allo script chi apre la pagina solo quando è il proprietario: a chiunque altro l'indirizzo risponde soltanto che il ponte c'è, senza pagina e senza azioni. Sul computer la console si apre anche dal foglio, dal menu **Barista Flow → Apri il pannello**.

- **Clienti**: quanti sono, quanti da seguire e i canoni al mese, poi una riga per bar con lo stato dell'abbonamento; i filtri «Da seguire» e «In regola», e la ricerca con più di sei clienti. Il numero rosso sulla linguetta conta i clienti da seguire. La scheda del cliente ha quattro parti:
  - *Abbonamento*: a che punto è e cosa succede dopo («Dal 12 dicembre si limita da solo»); «Registra un pagamento» con importo, metodo (bonifico, contanti, carta, altro), data e fin dove copre, già proposti per il periodo successivo; il servizio, automatico oppure attivo, limitato o sospeso a mano; piano (mensile, trimestrale, semestrale, annuale), canone, inizio e prova gratuita; i pagamenti registrati, che si possono togliere.
  - *Interventi*: lavori da fatturare a parte (installazione, formazione, assistenza), da «da fatturare» a «fatturato» e «pagato».
  - *Cliente*: codice e indirizzo del servizio da copiare, o il messaggio pronto per WhatsApp; quando l'app del bar si è fatta viva l'ultima volta e con quale versione; i dati per le fatture (ragione sociale, partita IVA, referente, telefono, email, indirizzo) e le note; un nuovo codice se il vecchio è finito in giro (smette subito di valere; foto del mese, letture, pagamenti e interventi passano al nuovo); l'eliminazione.
  - *Claude*: foto del mese rispetto al tetto (la barra diventa ocra oltre l'80% e rossa al tetto), costo stimato, l'assistente del mese (domande rispetto al tetto e costo), tetto delle foto del bar (vuoto = il predefinito) e ultime letture.
- **Incassi**: incassato nel mese e nell'anno, canoni al mese (ogni piano riportato a un mese), margine al mese (i canoni meno il costo di Claude in euro), chi è in ritardo e di quanto, i rinnovi dei prossimi 30 giorni, gli interventi da fatturare, gli incassi mese per mese e gli ultimi pagamenti.
- **Claude**: due viste. *Letture*: le ultime 30 letture delle etichette, oppure solo gli errori con il motivo, e i totali mese per mese (foto, letture, costo delle sole foto). *Assistente*: le domande del mese e il loro costo, se è acceso e con quante domande al mese per bar («Cambia le domande al mese» porta al campo delle impostazioni), i bar che l'hanno usato con la barra rispetto al tetto (toccandone uno si apre la sua scheda su Claude), mese per mese e gli ultimi giri. Le domande e le risposte non si salvano: restano solo bar, strumenti, token e costo. Se i crediti sono finiti o Claude rifiuta la chiave, in alto compare un avviso: in quei casi lettura e assistente si fermano per tutti i bar.
- **Avvisi**: messaggi per l'app dei bar (manutenzione, novità, chiusure), a tutti o a un bar solo, da una data e, se serve, fino a un'altra; quelli importanti si vedono in rosso. Compaiono in cima a Oggi e il bar li chiude con la X. Divisi in corso, programmati e finiti.
- **Impostazioni**: i dispositivi con l'app (vedi «L'app»); le regole dell'abbonamento (promemoria quanti giorni prima, limitato dopo quanti giorni di ritardo, sola lettura dopo quanti; 0 vuol dire mai) e il tuo contatto, che i bar vedono nei promemoria; l'email di riepilogo; la chiave API, che il ponte prova con Claude prima di salvarla e di cui poi mostra solo le ultime quattro cifre; l'indirizzo per i bar, ripulito da `/u/1/` e dai parametri (quello di prova `/dev` è rifiutato); modello (uno nuovo si prova prima di salvarlo), impegno, foto al mese predefinite, prezzi e cambio euro/dollaro per il costo stimato, e il margine di sicurezza (10% di partenza, da 0 a 100) che si aggiunge a ogni costo stimato, perché il conto vero di Claude esce un po' più alto della stima; vale dalle richieste successive.

**Email di riepilogo**: se la attivi, ogni mattina all'ora scelta il ponte ti scrive chi è in ritardo, limitato o sospeso, chi lo è diventato oggi, i rinnovi in arrivo, gli interventi da fatturare e se Claude ha smesso di leggere (crediti finiti o chiave rifiutata), con il telefono di ogni bar. Se è tutto in regola non scrive, a meno di chiederlo. Parte dall'account del ponte e arriva all'indirizzo scelto (di partenza il tuo); «Mandami una prova» la manda subito.

## Come va l'abbonamento

È anticipato: ogni pagamento copre fino a una data, e il bar è in regola finché quella data, o la fine della prova gratuita, non è passata. Un cliente nuovo senza pagamenti né prova paga il primo canone il giorno d'inizio. Con le regole di partenza:

| Fase | Quando | Nell'app del bar |
|---|---|---|
| In regola | coperto per più di 7 giorni | niente |
| In scadenza | dai 7 giorni prima fino al giorno in cui va pagato (il primo non coperto) | promemoria giallo in Oggi |
| In ritardo | dal giorno dopo, per 10 giorni | avviso giallo con la data da cui si limita; tutto funziona |
| Limitato | dall'11° giorno di ritardo | avviso rosso; ferme la lettura con Claude e le fatture dalla posta |
| Sospeso | dal 31° giorno di ritardo | sola lettura, con i dati visibili ed esportabili |

Le soglie si cambiano in Impostazioni. Dalla scheda del cliente si sceglie a mano attivo (vale anche in ritardo), limitato o sospeso, e la scelta resta finché non si torna ad automatico. Registrato il pagamento, il bar torna in regola alla prima risposta del ponte: l'app chiede ogni ora, o subito con «Controlla di nuovo».

## L'app

La console come app: si apre da https://blfrlrnz.github.io/Barista-administration-/ e parla con il ponte da sola, senza passare dall'account Google del browser. Ogni dispositivo si collega una volta.

1. **Pubblicala** (una volta): su GitHub, nel repository, Settings → Pages → Build and deployment → Source: «Deploy from a branch», Branch: `main`, cartella `/ (root)` → Save. Dopo un minuto l'app è all'indirizzo qui sopra. Se cambi nome al repository cambia anche l'indirizzo: aggiorna `APP` in cima a `claude-ponte.gs`.
2. **Installala**: su iPhone e iPad apri l'indirizzo in Safari → Condividi → «Aggiungi alla schermata Home», e apri l'app dall'icona (l'app della schermata Home ha i suoi dati, separati da Safari: va collegata lì). Su Android e sul computer con Chrome o Edge: «Installa app».
3. **Collegala con il QR**: nella console (su Google, o su un dispositivo già collegato) vai in Impostazioni → «App sul telefono» → **Collega un dispositivo**. Compare un QR, con sotto il codice di 6 cifre. Nell'app premi **Inquadra il QR** e inquadralo: si collega da sola, con il nome scritto sopra, senza indirizzi da copiare. Il foglio della console si accorge da sé che il dispositivo si è collegato.
   - Senza fotocamera, o se preferisci: scrivi il codice (e la prima volta l'indirizzo del ponte, che il foglio mostra da copiare) e premi «Collega con il codice».
   - Il QR inquadrato con la Fotocamera del telefono apre l'app già con il codice: su Android si collega subito. Su iPhone e iPad si apre Safari, e l'app della schermata Home ha i dati separati da Safari: prima di usare il codice chiede se tenere la console in Safari, o aggiungere l'app alla schermata Home e inquadrare lo stesso QR da lì.
   - Il QR contiene l'indirizzo dell'app, il codice e l'ID del ponte, dopo il `#`: non passano dal sito dell'app. Per la console su Google serve l'«Indirizzo per i bar» nelle Impostazioni, da cui prende l'ID; senza, il foglio mostra solo il codice.
   Se la console su Google non si apre, il codice si chiede anche dall'editor di Apps Script: accanto a «Esegui» scegli la funzione `codiceApp`, premi Esegui, e il codice compare nel registro di esecuzione con l'indirizzo del ponte (vale 10 minuti, come quello della console).

Un dispositivo già collegato può chiedere il QR e il codice per un altro (dall'app stessa, Impostazioni → App sul telefono). L'elenco mostra i dispositivi, quando si sono collegati e l'ultimo uso; «Scollega» (due tocchi) toglie l'accesso, e quel dispositivo alla richiesta dopo torna alla schermata del codice. Anche l'app può scollegare sé stessa.

Come è protetto:
- il codice vale 10 minuti e una volta sola, vale solo l'ultimo chiesto, e dopo 5 tentativi sbagliati non vale più;
- ogni dispositivo ha la sua chiave (64 cifre esadecimali, dal generatore casuale di Google), che resta sul dispositivo; nel ponte c'è solo la sua impronta SHA-256, quindi chi legge le proprietà dello script non può usarla;
- al massimo 12 dispositivi: oltre, il meno usato lascia il posto;
- con la chiave il dispositivo può fare tutto quello che fa la console: se ne perdi uno, scollegalo dalla console.

Si apre anche senza rete (il service worker tiene la pagina), ma i dati arrivano dal ponte: senza rete dice che il ponte non risponde.

**Schermi grandi.** Sull'iPad in orizzontale e sul computer (da 1000 punti di larghezza) le sezioni stanno in una colonna a sinistra, con Aggiorna, l'account e la versione del ponte in fondo, e la pagina usa tutta la larghezza: i clienti in colonne (nome e stato, abbonamento, Claude), Incassi con quello da incassare accanto a quello incassato, Letture con i mesi accanto, Avvisi con i programmati accanto, Impostazioni su due colonne. Da 1100 punti la scheda del cliente si apre a destra, accanto all'elenco, che resta usabile: un altro cliente cambia la scheda, Esc la chiude. Gli altri fogli restano finestre al centro. Sull'iPad in verticale e sul telefono tutto resta com'è, con le sezioni in basso.

## Il foglio

Il foglio resta l'archivio e si può ancora usare: «Bar» ha una riga per cliente (codice, servizio, foto, dati per le fatture, piano, canone, inizio, prova); «Pagamenti», «Interventi» e «Avvisi» quello che registri dalla console; «Letture» ogni lettura con bar, foto, token e costo stimato, compresi gli errori (chiave, crediti finiti, servizio occupato) con il motivo. Nella colonna «Servizio» si scrive automatico, attivo, limitato o sospeso; «Foto nel mese» e «Ultima lettura» si aggiornano da sole e il conteggio riparte ogni mese. Un foglio «Bar» della versione di prima si aggiorna da solo alla prima apertura della console: il «sì» di «Attivo» diventa automatico, il «no» sospeso. Chiave, impostazioni, foto e costi del mese stanno nelle proprietà dello script. Gli errori dell'API non consumano foto; una risposta di Claude inutilizzabile sì, perché i token sono spesi. Il costo è una stima fatta con i prezzi delle Impostazioni: il saldo dei crediti si vede nella Console di Claude.

Se la console resta su «Un attimo…», dopo 12 secondi la pagina dice che cosa la ferma: l'errore e il punto del codice, oppure che il ponte non ha risposto, con la versione del ponte e il browser. Un errore del ponte nel preparare i dati si vede subito.

Se nel browser usi più account Google, apri la console su Google con quello del ponte, per esempio da una finestra in incognito entrando solo con quell'account; oppure usa l'app, che non dipende dagli account del browser.

**Dalla versione 14 il ponte si aggiorna dalla console**: Impostazioni → Il ponte. Quando la console conosce una versione più nuova di quella che risponde lo dice, e con «Aggiorna» (o «Controlla se c’è una versione nuova») il ponte scarica sempre dagli stessi due indirizzi il file `apps-script/claude-ponte.gs` di questo repository su GitHub o, se non risponde, dal sito della console: la console fa solo partire l'aggiornamento, non manda codice. Il ponte la controlla (è il ponte, più nuovo, con la stessa `BASE`, si compila e parte) e la tiene nel foglio «Aggiornamento del ponte», nascosto, a pezzi, con la sua impronta SHA-256. Da lì richieste dei bar, pannello, menu del foglio e riepilogo del mattino la eseguono al posto della versione copiata su Google, dentro una funzione sua: stessi permessi, stesso indirizzo, niente da ripubblicare.

- Se il foglio sparisce o cambia risponde di nuovo la versione copiata: cancellarlo è il modo per tornarci a mano.
- Una versione che non parte non si installa; una che si rompe rispondendo tre volte in dieci minuti si mette da parte (la console lo dice) e non si reinstalla.
- `BASE` (oggi 1) va alzata in una versione che chiede a Google permessi nuovi o funzioni nuove chiamate da fuori (menu, attivatori, pannello): quella si copia a mano, come sotto.
- Chi controlla questo repository su GitHub controlla anche il codice del ponte: va protetto con la verifica in due passaggi.

Per aggiornarlo a mano (la prima volta alla versione 14, poi solo quando una versione alza la `BASE`; dalla 14 Claude dice anche che documento è ogni PDF che il bar importa, fattura, ordine, DDT, preventivo o proforma, così il numero di un ordine non diventa quello di una fattura; dalla 13 la lettura della foto della chiusura di cassa per la Prima nota del bar, che conta come una foto, e il margine di sicurezza sul costo stimato; dalla 12 le fatture che l'app controlla appena arrivano dalla posta, su più dispositivi dello stesso bar, si pagano una volta sola; dalla 11 i piani con o senza assistente, la chat Aiuto e la cache dei prompt): si copia di nuovo `apps-script/claude-ponte.gs` da questo repository (su GitHub, «Copy raw file»), si sostituisce il testo nell'editor e si salva, poi Esegui il deployment → Gestisci deployment → la matita → Versione: Nuova versione → Esegui il deployment. L'URL resta lo stesso, e i bar e l'app non si accorgono di niente. Attenzione: «Nuovo deployment» crea un indirizzo nuovo, che i bar e l'app non usano; per aggiornare si modifica sempre il deployment che c'è. In fondo alla console si legge la versione del ponte: dopo l'aggiornamento deve essere quella nuova. Google chiede i permessi nuovi quando servono: sapere chi apre la pagina (per la console), mandare email ed eseguire lo script ogni mattina (per il riepilogo). Si concedono come la prima volta.

## Sviluppo

La pagina della console si modifica in `apps-script/pannello.html`, con il QR in `apps-script/qr.js` (crearlo e leggerlo dalla fotocamera, senza librerie: i lettori di codici integrati non ci sono in Safari); `build.py` li mette dentro `apps-script/claude-ponte.gs` (così su Google si incolla un file solo) e ne fa l'app `index.html`, con il carattere dal sito stesso e la testa per la schermata Home:

```
python3 build.py
```

Le icone si disegnano da `icone/icon.svg` con `python3 icone/fai_icone.py`. Le prove usano Node, e Python con Playwright e Google Chrome:

```
node test/check_claude_gs.js
node test/check_assistente_gs.js
node test/check_abbonamenti_gs.js
node test/check_abbina_gs.js
node test/check_pagina_google.js
node test/check_qr.js
node test/check_fatture_gs.js
node test/check_aggiorna_gs.js
python3 test/test_pannello.py
python3 test/test_app.py
```

`check_assistente_gs.js` prova l'assistente nel ponte: la risposta GET che dice se c'è (o, senza l'assistente nel piano, la chat Aiuto) e quante richieste restano, le regole del ponte davanti alle istruzioni dell'app, strumenti e conversazione passati a Claude con il segno della cache, il costo con la cache, testo e strumenti nella risposta, domande contate e giri no, tetto del mese e dei giri, 0 che lo spegne, la chat Aiuto (niente strumenti, regole e tetto suoi, «aiuto» nel registro) e il piano cambiato dalla console, servizio limitato, richieste malformate (ruoli, immagini, strumenti, grandezza) senza chiamare Claude, registro «Letture» e costo nel mese del bar, crediti finiti e rifiuto.

`check_aggiorna_gs.js` prova l'aggiornamento del ponte dalla console, con GitHub e il foglio finti: la versione nuova scaricata, controllata, tenuta nel foglio nascosto a pezzi e da lì eseguita (pannello, pagina, menu, riepilogo del mattino) in una funzione a parte; la cache che scade, il foglio cambiato o cancellato, le versioni con permessi nuovi, che non si compilano o non partono, la pagina che non è il ponte, GitHub che non risponde, quella che si rompe rispondendo, il pannello che resta chiuso a chi non è il proprietario.

`check_claude_gs.js` fa girare il ponte vero con un foglio e un'API di Claude finti: codici e bar sospesi, tetto del mese che riparte, richiesta (modello, impegno, schema chiuso, foto prima del testo), pulizia di lotto, date e codici a barre, errori dell'API che non consumano foto, registro delle letture; la chiusura di cassa (dalla versione 13: istruzioni e schema suoi, i reparti che il bar usa già nel testo, importi, date, reparti e aliquote puliti, la foto nel tetto, «chiusura di cassa» nel registro, niente lettura con il servizio sospeso); poi il pannello: pagina e azioni solo per il proprietario, stato senza date (google.script.run non le passa) e senza la chiave, chiave provata prima di salvarla, impostazioni usate dalle letture, indirizzo ripulito, bar aggiunti, modificati, sospesi, con un nuovo codice (le letture di prima restano sue) ed eliminati, riga ritrovata dal codice se nel frattempo un bar sparisce, nomi che non diventano formule né rompono la pagina, menu del foglio. `check_abbonamenti_gs.js` fa girare il ponte con foglio, email e attivatori finti e sposta la data: le fasi dell'abbonamento giorno per giorno, le scelte a mano, la prova gratuita, il piano annuale e i fine mese, pagamenti e interventi controllati, avvisi per tutti o per un bar con le date, la risposta all'app (stato, avvisi, contatto) e l'ultimo contatto con la versione, il nuovo codice che si porta dietro pagamenti e avvisi, le regole, il riepilogo per email con il suo attivatore e il foglio «Bar» dei primi ponti che si aggiorna da solo. `check_abbina_gs.js` prova l'app e il ponte con l'orologio spostato: il codice solo per il proprietario, codice sbagliato, cinque errori, scaduto, già usato, vale solo l'ultimo; la chiave che nel ponte resta solo come impronta e non torna mai indietro; le azioni del pannello dall'app, un'azione sconosciuta, chiavi e id sbagliati o strani; l'ultimo uso aggiornato al massimo ogni 10 minuti; lo scollegamento dalla console e da sé, il codice chiesto dall'app per un altro dispositivo, il tetto dei 12 dispositivi, codici casuali, e le letture dei bar che non cambiano. `check_qr.js` prova il QR: Reed-Solomon con errori fino al limite, tutte le 40 versioni con i 4 livelli di correzione create e rilette, due QR di riferimento dell'encoder di OpenCV scritti uguali modulo per modulo e riletti, il link del collegamento in foto sintetiche ruotate, in prospettiva, sfocate e con rumore. Se c'è OpenCV, `python3 test/check_qr_opencv.py` confronta tutte le versioni con il suo encoder e le foto con il suo lettore (qr.js ne legge di più). `check_pagina_google.js` taglia i commenti dagli script della pagina come fa Google prima di servirla (il suo lettore non conosce i template `…`, e due barre di fila in un template, fuori da virgolette, per lui aprono un commento) e controlla che si leggano ancora: è il guasto che fermava la console della versione 4 su Safari.

`test_pannello.py` fa girare il ponte vero in `fake_pannello.js` e prova la console a misura di telefono: primo avvio guidato, abbonamento (primo canone, pagamento proposto e registrato, modifica e rimozione), servizio scelto a mano, piano, interventi da fatturare, anagrafica, nuovo codice, Claude con il tetto e le letture, testo che resta mentre il ponte risponde, clienti da seguire, incassi e margini, avvisi ai bar, regole, riepilogo per email, impostazioni di Claude, avviso dei crediti finiti, ricerca fra molti clienti, eliminazione, tema scuro, schermo grande (sezioni a sinistra, clienti in colonne, scheda del cliente accanto all'elenco, Incassi e Impostazioni affiancati, iPad in verticale come il telefono) e pagina chiusa a chi non è il proprietario. `test_app.py` serve l'app da un indirizzo e il ponte finto da un altro, come GitHub Pages e script.google.com: la schermata del codice al primo avvio, gli errori (indirizzo, /dev, 5 cifre, nessun codice, ponte di prima, ponte che non risponde), il codice chiesto dalla console su Google, il collegamento con il nome del dispositivo e il foglio del codice che se ne accorge, un cliente creato dall'app che finisce nel foglio, la riapertura già collegata, il codice e il QR chiesti dall'app per il computer (il QR disegnato e riletto porta codice e ponte), lo scollegamento dalla console (con la conferma) e da sé, i collegamenti con il QR (inquadrato con la Fotocamera su Android: si collega da solo, e il codice sparisce dall'indirizzo; su un dispositivo già collegato non fa niente; in Safari su iPhone prima chiede dove; nell'app con «Inquadra il QR», con la fotocamera finta di Chrome che mostra il QR), manifest, icone, service worker, carattere e tema scuro.
