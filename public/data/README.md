# Esperimento: AI + wearables per prestazioni e salute — dataset pubblico

Domanda dell'esperimento: *l'AI, con l'aiuto di dispositivi indossabili, può migliorare le prestazioni e la salute di un runner?*
Atleta: **Lorenzo** (runner amatoriale, obiettivo 10 km in circa 37'). Inizio dell'esperimento: **2026-11-30**.
Lo storico precedente (dal 2025-05-01) serve da baseline.

Tutti i file sono JSON UTF-8, date in `YYYY-MM-DD` nel fuso **Europe/Rome**. Un valore mancante è sempre `null`: nulla è stimato o inventato.
I dati si rigenerano ogni giorno con `export_public.py` (vedi in fondo).

## Privacy
- Nessuna coordinata GPS, traccia, percorso, nome di luogo, nome attività in chiaro o ID attività Garmin.
- Nessun orario di addormentamento/risveglio, nessun dato identificativo oltre al nome "Lorenzo".
- Nessuna chiave API, token o segreto.
- Pubblicare **solo** la cartella `data/`. La cartella `cache/` accanto allo script è privata.

## Dispositivi e fonti
| Fonte | Cosa fornisce | Periodo |
|---|---|---|
| Garmin (orologio, Personal API) | FC a riposo, HRV notturna (RMSSD medio della notte), sonno, Body Battery, peso, attività, stream al secondo delle corse | dal 2025-05-01 (notte non indossato dal 2026-11-17) |
| Oura (anello) | FC minima notturna, HRV media notturna, sonno, Readiness, scarto di temperatura | dal 2026-11-25 |
| WHOOP (bracciale) | Recovery, HRV, FC a riposo, sonno, Strain | 2026-06-07 → 2026-11-24 |

## daily.json — una riga per giorno (2025-05-01 → oggi)
La data è quella del risveglio: i valori notturni del 30/11 si riferiscono alla notte 29→30/11.

| Campo | Unità | Significato |
|---|---|---|
| `date` | data | Giorno |
| `resting_hr` | bpm | FC a riposo. Priorità: Oura (FC più bassa della notte) → Garmin (FC a riposo del giorno, solo se l'orologio era indossato di notte, 30–60 bpm) → WHOOP |
| `hrv_ms` | ms | HRV notturna (RMSSD). Stessa priorità Oura → Garmin → WHOOP. I dispositivi misurano su finestre diverse: confrontare i valori solo all'interno della stessa fonte |
| `ln_rmssd` | ln(ms) | Logaritmo naturale di `hrv_ms` (modello Plews/Buchheit) |
| `sleep_score` | 0–100 | Punteggio sonno. Oura → Garmin (WHOOP non ha un punteggio equivalente) |
| `sleep_h`, `deep_h`, `rem_h` | ore | Sonno totale, profondo (WHOOP: SWS), REM della notte principale. Oura → Garmin → WHOOP, tutti e tre dalla stessa fonte |
| `body_battery` | 0–100 | Massimo giornaliero del Body Battery Garmin. Dal 2026-11-17 l'orologio non è indossato di notte, quindi il valore è meno significativo |
| `oura_readiness` | 0–100 | Readiness Oura |
| `oura_temp_dev` | °C | Scarto della temperatura cutanea notturna dalla norma personale Oura |
| `whoop_recovery` | 0–100 | Recovery WHOOP |
| `whoop_strain` | 0–21 | Strain giornaliero WHOOP (ciclo) |
| `training_load` | a.u. | Somma del training load Garmin di tutte le attività del giorno |
| `ctl` | a.u. | Chronic Training Load (fitness): EWMA a 42 giorni del training load, α = 1/42 (Banister) |
| `atl` | a.u. | Acute Training Load (fatica): EWMA a 7 giorni, α = 1/7 |
| `tsb` | a.u. | Training Stress Balance (forma) = CTL − ATL di ieri (forma a inizio giornata) |
| `acwr` | rapporto | Acute:Chronic Workload Ratio con EWMA 7/28 giorni, λ = 2/(N+1) (Williams 2017). 0,8–1,3 è la zona sicura |
| `weight` | kg | Peso registrato su Garmin quel giorno, altrimenti `null` |
| `anomaly_status` | OK / ATTENZIONE / ALLERTA | Esito del controllo mattutino del rilevatore di anomalie (regole sotto). `null` se manca la notte o se ci sono meno di 14 notti di baseline |
| `anomaly_flags` | lista | Segnali scattati: `fc_riposo`, `hrv`, `temperatura` |
| `source` | oggetto | Fonte effettiva di ogni metrica per quel giorno (`oura`, `garmin`, `whoop`, `computed_from_garmin_training_load`, `detector_rules_on_<fonte>`, oppure `null`) |

### Regole del rilevatore di anomalie (controllo mattutino)
Baseline: le notti dei 60 giorni precedenti (Garmin + Oura; solo la fonte della notte se ne ha almeno 14).
- **FC a riposo**: ATTENZIONE se ≥ media + 5 bpm.
- **HRV**: ATTENZIONE se lnRMSSD è sotto la SWC (media − 0,5 DS) per 2 giorni, o sotto media − 1 DS in un giorno.
- **Temperatura (solo Oura)**: ATTENZIONE se ≥ +0,5 °C, o ≥ +0,3 °C per 2 giorni. ALLERTA se ≥ +1,0 °C.
- **Combinato**: ALLERTA con 2 o più segnali. L'esito è il peggiore tra i controlli.

Fino al 2026-11-29 l'esito è ricalcolato a posteriori con le stesse regole introdotte quel giorno. È un indicatore di recupero, **non una diagnosi medica**: con dolore al petto, fiato corto, svenimento o palpitazioni a riposo si chiama il 118.

## runs.json — una riga per corsa (dal 2025-05-01)
| Campo | Unità | Significato |
|---|---|---|
| `run_id` | testo | `data-progressivo` (es. `2026-11-29-1`), stabile tra le rigenerazioni |
| `date` | data | Giorno della corsa |
| `session_type` | testo | Categoria dedotta dal nome dell'allenamento: `easy`, `long`, `intervals`, `tempo`, `progression`, `race`, `unlabelled` (nome automatico di Garmin, tipo non dichiarato) |
| `treadmill` | bool | Corsa su tapis roulant |
| `distance_km` | km | Distanza |
| `duration_s` | s | Durata |
| `pace_s_per_km` | s/km | Passo medio = durata / distanza |
| `avg_hr`, `max_hr` | bpm | FC media e massima (Garmin) |
| `training_load` | a.u. | Training load Garmin della corsa |
| `hr_vs_expected_bpm` | bpm | Differenza media tra la FC reale e quella attesa a quel passo, con la baseline FC = 29,1 + 31,9 × v (m/s). Usa solo tratti stabili di 2' (CV della velocità < 6%), dopo i primi 5', con velocità tra 2,64 e 3,82 m/s (6:19–4:22/km); serve un minimo di 3 tratti. Positivo = cuore più "affaticato" del solito. Soglie del rilevatore: +5 ATTENZIONE, +8 ALLERTA (DS tra corse circa 5,7 bpm) |
| `hr_vs_expected_windows` | n | Numero di tratti stabili usati |
| `decoupling_pct` | % | Disaccoppiamento Pa:HR: calo del rapporto velocità/FC tra la prima e la seconda metà, primi 5' esclusi. < 5% buono |
| `decoupling_applies` | bool | `true` se la corsa è facile (FC media < 145 e passo regolare, CV ≤ 15%), cioè se le soglie 5% / 10% hanno senso |
| `zones_s` | s | Secondi in zona dallo stream FC al secondo, con le zone calibrate: Z1 < 125, Z2 125–143, Z3 144–157, Z4 158–168, Z5 ≥ 169 bpm |
| `zones_source` | testo | `stream_hr_1s_calibrated_zones`, oppure `null` se manca lo stream |

## weekly.json — una riga per settimana ISO (lunedì–domenica)
| Campo | Significato |
|---|---|
| `iso_week`, `week_start`, `week_end` | Settimana ISO (es. `2026-W48`) |
| `complete`, `days_covered` | `false` per la prima settimana (inizia il 2025-05-01) e per quella in corso |
| `runs`, `km`, `run_time_s` | Numero di corse, km e tempo di corsa |
| `load` | Somma del training load Garmin di tutte le attività |
| `zones_s`, `runs_with_zones` | Secondi in zona sommati sulle corse con stream, e quante corse li hanno |
| `monotony` | Monotonia di Foster = media / DS (campionaria) del carico dei 7 giorni, con i giorni di riposo a 0. Solo settimane complete. > 2 è un rischio |
| `strain` | Strain di Foster = carico settimanale × monotonia |

## milestones.json
Record personali, piano attuale (blocco di 12 settimane 2026-11-24 → 2027-02-14, test 5 km il 2027-01-17, test 10 km il 2027-02-14, obiettivo 10 km in circa 37'), soglie calibrate (FCmax 187, VT1 144, LTHR 164), zone, baseline FC-passo e data di inizio dell'esperimento.

## meta.json
Data di riferimento dei dati, numero di righe, copertura per metrica (prima/ultima data e giorni con dato), conteggio delle fonti ed eventuali errori dell'ultimo refresh.

## Limiti noti
- Nessun ECG o intervallo RR: l'HRV è il valore notturno riassuntivo di ogni dispositivo.
- I cambi di dispositivo (Garmin → WHOOP → Oura) creano piccoli salti di livello in HRV e FC a riposo: vedi `source`.
- La baseline Oura è provvisoria fino a circa 14 notti (inizio dicembre 2026).
- Le notti Oura del 26 e 27/11/2026 sono quasi identiche e potrebbero essere un duplicato lato Oura.
- Il peso è registrato raramente.
- CTL/ATL sono calcolati da noi sul training load Garmin, con riscaldamento dal 2024: possono differire di ±0,1 dalla dashboard.

## Rigenerazione
```
python3 /workspace/sito-esperimento/export_public.py            # incrementale (ultimi 21 giorni)
python3 /workspace/sito-esperimento/export_public.py --full     # tutto lo storico Garmin
python3 /workspace/sito-esperimento/export_public.py --offline  # solo cache, nessuna rete
```
Lo script riscrive un file solo se il contenuto cambia.
