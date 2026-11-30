# Aeon

Quaderno pubblico di un esperimento N = 1. La domanda, in una riga: le AI, attraverso strumenti indossabili, possono migliorare le performance e la salute di Lorenzo De Tomasi?

Il nome del sito sta in una sola costante, in `src/config.js`:

```js
export const SITE_NAME = "Aeon";
```

Per rinominarlo basta cambiare quella riga. Titolo, intestazione e piè di pagina la leggono da lì.

L’inizio dell’esperimento è `EXPERIMENT_START` nello stesso file (`2026-11-27`). In `milestones.json` la data è il 30 novembre 2026: il quaderno usa la costante, non quel campo.

## Struttura

```
src/config.js     nome, domanda, inizio, finestra dei grafici
src/main.js       carica i JSON e disegna la pagina
src/render.js     sezioni, in italiano
src/lib.js        date, bande a 60 giorni, esito
src/charts.js     grafici SVG, senza libreria
src/style.css
public/data/      gli unici file che il refresh quotidiano tocca
index.html
vercel.json
```

La pagina è statica (Vite). Non c’è backend, non ci sono segreti, non ci sono analytics. I JSON non entrano nel bundle: il browser li legge da `/data/*.json`. Un commit che sostituisce solo quei file aggiorna il quaderno senza toccare il codice.

## Dati

| File | Contenuto |
|---|---|
| `daily.json` | una riga per giorno, dal 2025-05-01 |
| `runs.json` | una riga per corsa |
| `weekly.json` | una riga per settimana ISO |
| `milestones.json` | primati, piano, soglie, formula FC–passo |
| `meta.json` | data di riferimento e coperture |
| `journal.json` | note del coach |
| `README.md` | definizioni dei campi |

Lo storico prima del 1 novembre 2026 non viene disegnato. Serve solo a calcolare le baseline (medie a 60 giorni, bande, seme del CTL). I grafici partono dal 1 novembre; dal 27 novembre la traccia è in inchiostro pieno, prima è la baseline in grigio.

Nessuna coordinata, nessuna traccia GPS, nessun luogo.

### journal.json

Array di note. Campi obbligatori: `date`, `day`, `status` (`OK`, `ATTENZIONE`, `ALLERTA`), `title`, `note`, `decision`.

Campi facoltativi:

- `outcome`: frase dell’esito complessivo. Il pannello in alto a destra mostra quella dell’ultima nota, se c’è. Altrimenti mostra il titolo.
- `esito`: che cosa è successo dopo la decisione di quel giorno. Si riempie il giorno successivo. Se manca, la pagina dice che non è ancora scritto.
- `consiglio`: il consiglio dell’AI per il giorno dopo. Oggetto `{ per, cosa, target, perche }`. `per` è la data del giorno consigliato. `poi`, se c’è, è l’elenco dei giorni successivi della settimana. Il consiglio dell’ultima nota sta in cima al diario e nel pannello.

Il diario è la homepage, dal più recente. Una riga nuova in `daily.json`, dentro le date dell’esperimento, apre da sola una pagina `Giorno N`. Nota, decisione ed esito arrivano da `journal.json`. L’indirizzo di una pagina è `/giorno/004` oppure `#giorno-004`.

I grafici stanno nell’appendice, in fondo, chiusa.

Il pannello ricalcola da solo, a ogni apertura:

- HRV e FC a riposo: media degli ultimi 7 giorni meno la media dei 60 giorni prima dell’inizio
- FC allo stesso passo: scarto medio, dal giorno 1, rispetto all’atteso (`29,1 + 31,9 × v`)
- CTL: valore del giorno dei dati meno il CTL della vigilia
- VO2max: non è nel dataset, e non viene stimato

Il peggioramento è in corallo. Un numero negativo non è automaticamente un peggioramento: una FC a riposo più bassa è un miglioramento.

## Aggiornamento quotidiano

Il job sostituisce i file esportati e aggiunge una riga al diario. Non riscrive `journal.json` da zero.

```bash
cp daily.json runs.json weekly.json milestones.json meta.json public/data/
# poi una riga in coda a public/data/journal.json
git add public/data
git commit -m "Dati 2026-12-01"
git push
```

Vercel ricostruisce il sito statico e pubblica i JSON nuovi. Il JavaScript non cambia.

## In locale

```bash
npm install
npm run dev
npm run build
npm run preview
```

Il build scrive in `dist/`. Su Vercel il framework è Vite, output statico, niente variabili d’ambiente.
