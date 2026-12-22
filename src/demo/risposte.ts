// Le risposte di esempio della demo. Tutto scritto a mano e chiuso nel telefono di chi la apre: nell'agente vero qui c'è l'intelligenza artificiale.
// Chi prova scrive di tutto: un «sì», un altro orario, una domanda diversa a metà prenotazione. La demo non deve mai prendere una domanda per un nome.
export type Msg = { da: "cliente" | "agente" | "nota" | "titolare"; testo: string };
type Lingua = "it" | "en" | "de";
type Passo = "" | "tavolo" | "camera" | "camera-nome" | "menu";
export type Stato = { passo: Passo; lingua: Lingua; persone: number; giorno: string; pranzo: boolean; ora: string };
export const ATTIVITA = "Rifugio Esempio";
export const nuovoStato = (): Stato => ({ passo: "", lingua: "it", persone: 4, giorno: "sabato", pranzo: false, ora: "20:00" });

const a = (testo: string): Msg => ({ da: "agente", testo });
const nota = (testo: string): Msg => ({ da: "nota", testo });
const titolare = (testo: string): Msg => ({ da: "titolare", testo });

/** La lingua si riconosce dalle parole più comuni; se non ce ne sono, resta quella di prima. */
const lingua = (s: string, prima: Lingua): Lingua =>
  /\b(haben|habt|sie|ihr|ist|sind|zimmer|tisch|frei|geöffnet|offen|guten|hallo|danke|ja|gerne|bitte|wir|für|und|speisekarte|hund)\b/.test(s) ? "de"
    : /\b(do|you|are|is|the|have|table|room|open|book|vegetarian|vegan|thanks|hello|yes|please|how|much|for|dog|menu please)\b/.test(s) ? "en"
      : /\b(siete|avete|posso|c'è|per|domenica|sabato|domani|stasera|ciao|buongiorno|grazie|sì|si|quanto|orari|posto|tavolo|persona|camera|il|la|un|una)\b/.test(s) ? "it" : prima;

const GIORNI: [RegExp, string][] = [[/stasera|tonight|heute/, "stasera"], [/domani|tomorrow|morgen/, "domani"], [/venerd|friday|freitag/, "venerdì"], [/domenica|sunday|sonntag/, "domenica"], [/marted|tuesday|dienstag/, "martedì"], [/mercoled|wednesday|mittwoch/, "mercoledì"], [/gioved|thursday|donnerstag/, "giovedì"], [/sabato|saturday|samstag/, "sabato"]];
const DAY: Record<string, string> = { stasera: "tonight", domani: "tomorrow", "venerdì": "on Friday", domenica: "on Sunday", "martedì": "on Tuesday", "mercoledì": "on Wednesday", "giovedì": "on Thursday", sabato: "on Saturday" };
const TAG: Record<string, string> = { stasera: "heute Abend", domani: "morgen", "venerdì": "am Freitag", domenica: "am Sonntag", "martedì": "am Dienstag", "mercoledì": "am Mittwoch", "giovedì": "am Donnerstag", sabato: "am Samstag" };
const PAROLE: Record<string, number> = { due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, dieci: 10, two: 2, three: 3, four: 4, five: 5, six: 6, zwei: 2, drei: 3, vier: 4, "fünf": 5, sechs: 6 };
const persone = (t: string) => { const s = t.replace(/(per|in|da|siamo|for|für|zu)\s+([a-zü]+)/g, (x, p, w) => (PAROLE[w] ? p + " " + PAROLE[w] : x)); const m = /(?:per|in|da|siamo|for|für|zu)\s+(\d{1,2})\b(?!\s*[:.]\d)/.exec(s) ?? /\b(\d{1,2})\s*(?:persone|pers|people|personen|coperti|posti)/.exec(s); const n = m ? Number(m[1]) : 0; return n >= 1 && n <= 20 ? n : 0; };
const ora = (t: string) => { const s = t.replace(/\b(per|in|da|siamo|for|für|zu)\s+\d{1,2}\b(?![:.]\d)/g, ""), m = /\b(1[2-4]|19|2[01])(?:[:.](00|15|30|45))?\b/.exec(s); return m ? m[1] + ":" + (m[2] ?? "00") : ""; };
const quanti = (n: number, l: Lingua) => l === "it" ? (n === 1 ? "1 persona" : n + " persone") : l === "en" ? (n === 1 ? "1 person" : n + " people") : n === 1 ? "1 Person" : n + " Personen";
/** Un nome è corto, senza numeri e senza punto di domanda; «mi chiamo Giulia» diventa «Giulia». */
const nome = (t: string) => {
  const s = t.trim().replace(/^(sì|si|ok|certo|va bene|yes|ja|gerne|gern)[,.! ]+/i, "").replace(/^(mi chiamo|sono|a nome( di)?|nome|il nome è|my name is|i'm|i am|it's|ich bin|ich heiße|mein name ist|auf)\s+/i, "").replace(/[, ]+(grazie|thanks|thank you|danke)$/i, "").replace(/[.,!]+$/, "").trim();
  return /^[\p{L}'’.-]+(?: [\p{L}'’.-]+){0,3}$/u.test(s) && s.length <= 40 && !/^(sì|si|no|ok|va bene|certo|grazie|yes|yeah|sure|thanks|ja|nein|gerne|danke|bitte|perfetto|ciao|boh|forse|annulla|niente)$/i.test(s) ? s.replace(/(^|[ '’-])\p{Ll}/gu, (x) => x.toUpperCase()) : "";
};
const SI = /^(sì|si|ok|okay|va bene|certo|perfetto|yes|yeah|sure|please|ja|gerne|gern|bitte)([ ,.!]+(grazie|va bene|certo|perfetto|dai|please|thanks|gerne|gern|bitte|danke))*[.! ]*$/;
const NO = /^(no|no grazie|nein|nein danke|no thanks|niente|annulla|lascia stare)[.! ]*$/;

function proponi(st: Stato, sera = false): Msg[] {
  const l = st.lingua, q = quanti(st.persone, l);
  const [x, y] = st.pranzo ? ["12:30", "13:00"] : ["19:30", "20:00"];
  const g = st.giorno === "stasera" ? "Stasera" : st.giorno[0].toUpperCase() + st.giorno.slice(1) + (st.pranzo ? " a pranzo" : " sera");
  const chiude = !sera ? "" : l === "it" ? "La domenica chiudiamo alle 17. " : l === "en" ? "On Sundays we close at 17. " : "Sonntags schließen wir um 17 Uhr. ";
  return [a(chiude + (l === "it" ? `${g} abbiamo ancora posto alle ${x} e alle ${y}. Ti segno le ${st.ora} per ${q}? Se va bene, dimmi solo a che nome.`
    : l === "en" ? `We still have tables ${DAY[st.giorno]} at ${x} and ${y}. Shall I book ${st.ora} for ${q}? If so, just tell me your name.`
      : `Wir haben ${TAG[st.giorno]} noch Plätze um ${x} und ${y} Uhr. Soll ich ${st.ora} Uhr für ${q} vormerken? Dann brauche ich nur Ihren Namen.`))];
}

/** Una domanda a metà prenotazione riceve risposta, poi si riprende da dove si era. */
export function rispondi(t: string, st: Stato): Msg[] {
  const prima = st.passo, r = pensa(t, st);
  if ((prima === "tavolo" || prima === "camera-nome") && st.passo === prima && !/(nome|name|namen)[^.]*[?.:]/i.test(r[0].testo) && !r.some((m) => m.da === "titolare"))
    r.push(a(st.lingua === "it" ? "Per segnarti mi manca solo il nome." : st.lingua === "en" ? "To book, I just need your name." : "Für die Reservierung fehlt mir nur noch Ihr Name."));
  return r;
}

function pensa(t: string, st: Stato): Msg[] {
  const s = t.toLowerCase().replace(/’/g, "'").trim(), l = (st.lingua = lingua(s, st.lingua));
  const scritto = l === "en" ? " Ha scritto in inglese." : l === "de" ? " Ha scritto in tedesco." : "";

  // Una prenotazione è a metà: prima si guarda se è una conferma, un cambio o il nome; se è una domanda, si risponde e si resta in attesa.
  if (st.passo && NO.test(s)) { st.passo = ""; return [a(l === "it" ? "Va bene, non segno niente. Se ti serve altro sono qui." : l === "en" ? "No problem, I haven't booked anything. I'm here if you need me." : "Kein Problem, ich habe nichts vorgemerkt. Ich bin da, wenn Sie etwas brauchen.")]; }
  if (st.passo === "tavolo") {
    if (SI.test(s)) return [a(l === "it" ? "Perfetto. A che nome?" : l === "en" ? "Great. What name shall I put?" : "Sehr gerne. Auf welchen Namen?")];
    const n = persone(s), o = ora(s);
    if ((n || o) && !/\?/.test(s)) { if (n) st.persone = n; if (o) st.ora = o; return [a(l === "it" ? `Allora le ${st.ora} per ${quanti(st.persone, l)}. A che nome?` : l === "en" ? `Then ${st.ora} for ${quanti(st.persone, l)}. What name shall I put?` : `Dann ${st.ora} Uhr für ${quanti(st.persone, l)}. Auf welchen Namen?`)]; }
    const chi = nome(t);
    if (chi) {
      st.passo = "";
      const g = st.giorno === "stasera" ? "stasera" : st.giorno;
      return [a(l === "it" ? `Grazie ${chi}. Ho segnato ${quanti(st.persone, l)}, ${g} alle ${st.ora}. Il titolare ti conferma appena legge.` : l === "en" ? `Thank you, ${chi}. I've put down ${quanti(st.persone, l)} ${DAY[st.giorno]} at ${st.ora}. The owner will confirm as soon as he reads it.` : `Danke, ${chi}. Ich habe ${quanti(st.persone, l)} ${TAG[st.giorno]} um ${st.ora} Uhr vorgemerkt. Der Wirt bestätigt es Ihnen, sobald er es liest.`),
        titolare(`Richiesta tavolo: ${chi}, ${quanti(st.persone, "it")}, ${g} alle ${st.ora}.${scritto} Rispondi SÌ per confermare.`)];
    }
  }
  if (st.passo === "camera" && SI.test(s)) { st.passo = "camera-nome"; return [a(l === "it" ? "Volentieri. A che nome?" : l === "en" ? "With pleasure. What name shall I put?" : "Sehr gerne. Auf welchen Namen?")]; }
  if (st.passo === "camera" || st.passo === "camera-nome") {
    const chi = nome(t);
    if (chi) { st.passo = ""; return [a(l === "it" ? `Grazie ${chi}. Ho segnato la doppia per sabato. Il titolare ti conferma appena legge.` : l === "en" ? `Thank you, ${chi}. I've put down the double room for Saturday. The owner will confirm as soon as he reads it.` : `Danke, ${chi}. Das Doppelzimmer ist für Samstag vorgemerkt. Der Wirt bestätigt es Ihnen, sobald er es liest.`), titolare(`Richiesta camera: ${chi}, doppia, sabato.${scritto} Rispondi SÌ per confermare.`)]; }
  }
  if (st.passo === "menu" && SI.test(s)) { st.passo = ""; return [a("Eccolo. Primi: pizzoccheri, tagliatelle ai funghi. Secondi: polenta taragna con formaggio, salsiccia alla brace. Il dolce cambia ogni giorno.")]; }

  if (/persona vera|parlare con|titolare|umano|qualcuno|operatore|real person|speak to|talk to|human|mit jemandem|mitarbeiter/.test(s)) return [a(l === "en" ? "Of course. I'll let the owner know now and he'll write to you as soon as he's free." : l === "de" ? "Natürlich. Ich sage dem Wirt Bescheid, er schreibt Ihnen, sobald er frei ist." : "Certo. Avviso subito il titolare: ti scrive lui appena è libero. Intanto, se vuoi, scrivi qui di che cosa hai bisogno."), titolare("Un cliente vuole parlare con te. Apri la chat e rispondi tu: l'agente si ferma.")];
  if (/zimmer|übernacht|\broom|camer[ae]|dormire|pernott|\bbed\b/.test(s)) { st.passo = "camera"; return [a(l === "it" ? "Per sabato abbiamo ancora una doppia, 90 € con la colazione. Te la segno?" : l === "en" ? "We still have a double room for Saturday, €90 with breakfast. Shall I book it for you?" : "Für Samstag haben wir noch ein Doppelzimmer frei, 90 € mit Frühstück. Soll ich es für Sie vormerken?"), nota("Prezzi e disponibilità li legge dal foglio che l'attività aggiorna.")]; }
  if (/prenot|\bposto\b|tavolo|\btable|\bbook|reserv|tisch|platz/.test(s)) {
    if (/luned|monday|montag/.test(s)) return [a(l === "it" ? "Il lunedì siamo chiusi. Ti va bene un altro giorno?" : l === "en" ? "We're closed on Mondays. Would another day work?" : "Montags ist Ruhetag. Passt Ihnen ein anderer Tag?")];
    st.passo = "tavolo"; st.persone = persone(s) || 4; st.giorno = GIORNI.find(([r]) => r.test(s))?.[1] ?? "sabato";
    // La domenica si chiude alle 17: si può solo pranzare.
    st.pranzo = st.giorno === "domenica" || (st.giorno !== "stasera" && /pranzo|mezzogiorno|lunch|mittag|\b1[2-4][:.]?\d*\b/.test(s));
    const o = ora(s); st.ora = o && (Number(o.slice(0, 2)) < 15) === st.pranzo ? o : st.pranzo ? "13:00" : "20:00";
    return proponi(st, st.giorno === "domenica" && /\bsera\b|cena|evening|dinner|abend/.test(s));
  }
  if (/vegetar|vegan|celiac|glutin|gluten|allerg/.test(s)) return [a(l === "it" ? "Sì. Pizzoccheri e polenta con formaggio sono vegetariani, e c'è sempre un piatto di verdure di stagione. Se hai un'allergia scrivimelo quando prenoti." : l === "de" ? "Ja. Pizzoccheri und Polenta mit Käse sind vegetarisch, dazu gibt es immer ein Gemüsegericht der Saison. Allergien sagen Sie uns bitte bei der Reservierung." : "Yes, we do. Pizzoccheri and polenta with local cheese are vegetarian, and there's always a seasonal vegetable dish. Tell us about any allergy when you book."), ...(l === "it" ? [] : [nota("Risponde nella lingua in cui gli scrivono.")])];
  if (/\bcan[ei]\b|\bdogs?\b|\bhund/.test(s)) return [a(l === "it" ? "Sì, i cani sono benvenuti, al guinzaglio. Dimmelo quando prenoti così ti tengo un tavolo comodo." : l === "en" ? "Yes, dogs are welcome on a lead. Tell me when you book and I'll keep a roomy table." : "Ja, Hunde sind an der Leine willkommen.")];
  if (/parchegg|in auto|in macchina|arriv|dove siete|dove vi trov|strada|parking|by car|where are|parkplatz|mit dem auto|wo sind/.test(s)) return [a(l === "it" ? "Si arriva in auto fino al parcheggio, poi sono dieci minuti a piedi." : l === "en" ? "You can drive up to the car park, then it's a ten-minute walk." : "Mit dem Auto kommen Sie bis zum Parkplatz, dann sind es zehn Minuten zu Fuß.")];
  if (/prezz|cost|quanto|men[uù]|price|how much|speisekarte|kostet/.test(s)) { if (l === "it") st.passo = "menu"; return [a(l === "it" ? "Il menù del giorno costa 22 € con primo, secondo e dolce. Vuoi vedere che cosa c'è?" : l === "en" ? "The menu of the day is €22 with first course, main and dessert." : "Das Tagesmenü kostet 22 € mit Vorspeise, Hauptgang und Nachtisch.")]; }
  if (/apert|orari|chius|domenica|quando|\bopen|closed|hours|geöffnet|offen|geschlossen/.test(s)) return [a(l === "it" ? "Domenica siamo aperti dalle 9 alle 17, con la cucina dalle 12 alle 15. Gli altri giorni fino alle 23. Il lunedì siamo chiusi." : l === "en" ? "On Sunday we're open from 9 to 17, with the kitchen from 12 to 15. Other days until 23. We're closed on Mondays." : "Sonntags haben wir von 9 bis 17 Uhr geöffnet, die Küche von 12 bis 15 Uhr. An den anderen Tagen bis 23 Uhr. Montags ist Ruhetag.")];
  if (/grazie|thank|danke/.test(s)) return [a(l === "it" ? "Grazie a te. A presto!" : l === "en" ? "Thank you. See you soon!" : "Ich danke Ihnen. Bis bald!")];
  if (/ciao|buongiorno|buonasera|salve|hello|\bhi\b|hallo|guten/.test(s)) return [a(l === "it" ? `Ciao! Sono l'assistente del ${ATTIVITA}. Posso dirti orari e prezzi o segnarti un tavolo. Come ti aiuto?` : l === "en" ? `Hello! I'm the assistant of ${ATTIVITA}. I can tell you opening hours and prices or book a table. How can I help?` : `Hallo! Ich bin der Assistent von ${ATTIVITA}. Ich nenne Ihnen Öffnungszeiten und Preise oder merke einen Tisch vor.`)];
  if (st.passo === "tavolo" || st.passo === "camera-nome") return [a(l === "it" ? "Questo in dimostrazione non lo so. Per la prenotazione mi manca solo il nome: a chi la segno?" : l === "en" ? "I can't answer that in this demo. For the booking I only need your name." : "Das weiß ich in dieser Vorführung nicht. Für die Reservierung fehlt mir nur Ihr Name.")];
  return [a("In questa dimostrazione so rispondere solo ad alcune domande: orari, tavoli, camere, menù, cani, parcheggio. L'agente vero risponde con le informazioni della tua attività.")];
}
