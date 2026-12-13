// Dati di esempio, usati solo nell'anteprima (senza database collegato).
const d = (offset: number) => {
  const x = new Date(); x.setDate(x.getDate() + offset);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const at = (offset: number, h: number, m = 0) => {
  const x = new Date(); x.setDate(x.getDate() + offset); x.setHours(h, m, 0, 0);
  return x.toISOString();
};
const month = d(0).slice(0, 7);

export function seed() {
  return {
    requests: [
      { id: "rq-1", name: "Giulia (esempio)", business: "Agriturismo", contact: "+393330001122", products: ["video-mese", "agente"], message: "Abbiamo riaperto da poco e vorremmo farci conoscere.", wants_call: true, slots: [{ giorno: d(2), fascia: "pomeriggio" }, { giorno: d(3), fascia: "mattina" }], status: "nuova", created_at: at(0, 9, 10) },
      { id: "rq-2", name: "Marco (esempio)", business: null, contact: "marco@example.com", products: ["spot"], message: "Mi serve uno spot per l'apertura di marzo.", wants_call: false, slots: [], status: "chiusa", created_at: at(-3, 18) },
    ],
    agents: [
      { id: "ag-1", slug: "rifugio-esempio", name: "Rifugio Esempio", active: true, daily_limit: 150, created_at: at(-5, 10), config: { descrizione: "Rifugio di esempio a 1.900 metri, aperto tutto l'anno.", orari: "Tutti i giorni dalle 8 alle 22. Cucina 12–14:30 e 19–21.", servizi: "Mezza pensione 75 € a persona. Pranzo alla carta 18–30 €.", telefono: "+39 000 000000", saluto: "Ciao! Sono l'assistente del Rifugio Esempio. Cosa ti serve sapere?", suggerimenti: ["Siete aperti domani?", "Quanto costa la mezza pensione?"] } },
    ],
    agent_leads: [
      { id: "al-1", agent_id: "ag-1", name: "Marta (esempio)", contact: "+39 000 111222", message: "Vorrei prenotare per quattro persone sabato sera.", handled: false, created_at: at(0, 8) },
    ],
    agent_reports: [
      { id: "ar-1", agent: "regista", day: d(0), level: "ok", title: "Manda il preventivo a Luca prima di pranzo.", body: "LA COSA DI OGGI: Manda il preventivo a Luca prima di pranzo.\nPOI: Segna i numeri dell'ultimo video. Scrivi a un'attività nuova.\nOCCHIO A: le riprese al vivaio sono domani alle 9:30.", created_at: at(0, 6, 25) },
      { id: "ar-2", agent: "venditore", day: d(0), level: "attenzione", title: "1 contatto nuovo dagli agenti", body: "Nuovi contatti dagli agenti (1):\n• Marta (esempio) — +39 000 111222 (Rifugio Esempio): Vorrei prenotare per quattro persone sabato sera.\nDa risentire:\n• Luca (Falegnameria): fermo da 9 giorni. Prossimo passo: Riparto dal solo agente dei preventivi", created_at: at(0, 6, 25) },
      { id: "ar-3", agent: "contabile", day: d(0), level: "ok", title: "Mancano 3.360 € di canoni al traguardo", body: "Questo mese: entrate 1.460 €, spese 654 €, netto 806 €.\nCanoni firmati: 1.460 € al mese. Per avere 2.000 € da vivere, ufficio compreso, ne servono 4.820 €: mancano 3.360 €, circa 6 clienti da 600 €.\nSemaforo per lasciare la pizzeria: rosso.\nTasse e contributi sono stime da forfettario: i numeri veri li conferma il commercialista.", created_at: at(0, 6, 25) },
      { id: "ar-4", agent: "analista", day: d(0), level: "ok", title: "Ultimo video: 1,5 condivisioni ogni 100 (sopra il metro di 1,5)", body: "Esempio: il video più condiviso tiene il metro. Ripeti il gancio che fa sembrare vera la scena.", created_at: at(0, 6, 25) },
      { id: "ar-5", agent: "custode", day: d(0), level: "ok", title: "Tutto a posto", body: "Database raggiungibile.\nAgenti dei clienti accesi: Rifugio Esempio (12 messaggi ieri).", created_at: at(0, 6, 25) },
    ],
    clients: [
      { id: "c-sara", name: "Sara Bianchi", business: "Vivaio Bianchi, Sondrio", stage: "attivo", monthly_value: 870, instagram: "@vivaio.esempio", next_step: "Reel settimanale del vivaio", created_at: at(-40, 10) },
      { id: "c-alpi", name: "Imballaggi Alpi", business: "Morbegno", stage: "attivo", monthly_value: 590, next_step: "Riprese di gennaio in una uscita", created_at: at(-10, 10) },
      { id: "c-luca", name: "Luca", business: "Falegnameria", stage: "preventivo", monthly_value: 300, instagram: "@falegnameria.esempio", next_step: "Riparto dal solo agente dei preventivi", created_at: at(-30, 10), updated_at: at(-9, 10) },
      { id: "c-bar", name: "Bar di esempio", business: "Bar a Bormio", stage: "contattato", next_step: "Prima chiamata", created_at: at(-3, 10) },
    ],
    events: [
      { id: "e1", title: "Riprese al vivaio", starts_at: at(1, 9, 30), place: "Traona", client_id: "c-sara", kind: "riprese" },
      { id: "e2", title: "Chiamata con Luca", starts_at: at(2, 15), client_id: "c-luca", kind: "chiamata" },
      { id: "e3", title: "Consegna reel Vivai", starts_at: at(4, 18), client_id: "c-sara", kind: "consegna" },
    ],
    transactions: [
      { id: "t1", date: d(-6), kind: "entrata", amount: 700, activity: "Studio", note: "Vivaio Bianchi, dicembre", client_id: "c-sara" },
      { id: "t2", date: d(-5), kind: "spesa", amount: 49, activity: "Studio", category: "Strumenti AI", note: "Higgsfield" },
      { id: "t3", date: d(-2), kind: "spesa", amount: 22, activity: "Studio", category: "Strumenti AI", note: "ElevenLabs" },
      { id: "t4", date: d(-1), kind: "entrata", amount: 1450, activity: "Pizzeria", note: "Stipendio" },
    ],
    recurring: [
      { id: "r1", kind: "spesa", amount: 414, activity: "Studio", note: "Higgsfield", day_of_month: 5, active: true, last_run: d(0) },
      { id: "r3", kind: "spesa", amount: 150, activity: "Studio", note: "Claude", day_of_month: 5, active: true, last_run: d(0) },
      { id: "r4", kind: "spesa", amount: 50, activity: "Studio", note: "Fiscozen", day_of_month: 5, active: true, last_run: d(0) },
      { id: "r2", kind: "entrata", amount: 870, activity: "Studio", note: "Vivaio Bianchi", day_of_month: 1, client_id: "c-sara", active: true, last_run: d(0) },
    ],
    tasks: [
      { id: "k1", title: "Reel vivaio: stelle di Natale", status: "in_corso", kind: "reel", channel: "Instagram", due: d(3), client_id: "c-sara" },
      { id: "k2", title: "Carosello @gab.riel.it", status: "da_fare", kind: "carosello", channel: "Instagram", due: d(5) },
      { id: "k3", title: "Episodio serie Capo e Geronimo", status: "idea", kind: "reel", channel: "Instagram" },
    ],
    goals: [
      { id: "g1", month, title: "Entrate dallo studio", target: 1500, current: 700, unit: "€" },
      { id: "g2", month, title: "Nuovi clienti", target: 2, current: 0 },
      { id: "g3", month, title: "Post pubblicati", target: 12, current: 4 },
    ],
    credits: [
      { id: "cr1", tool: "Higgsfield", balance: 640, monthly: 1200, renew_day: 5, low_at: 200 },
      { id: "cr2", tool: "ElevenLabs", balance: 21000, monthly: 30000, renew_day: 12, low_at: 5000 },
      { id: "cr3", tool: "Claude API (RADAR)", balance: 14.2, low_at: 3 },
    ],
    invoices: [
      { id: "i1", number: "2026-01", client_id: "c-sara", date: d(-6), description: "Contenuti organici dicembre", amount: 700, status: "bozza" },
    ],
    radar_reports: [
      { date: d(0), headline: "Anteprima: il report vero arriva ogni giorno alle 13", summary: "Questo è un esempio. Quando il motore è acceso, qui trovi cosa sta salendo nelle 4 nicchie, in Italia e all'estero, con le fonti.", sources: [] },
    ],
    trends: [
      { id: "tr1", date: d(0), niche: "ai_creator", title: "Mini-film AI in prima persona", why: "I video POV con un personaggio ricorrente tengono le persone fino alla fine.", how_to_use: "Un episodio breve della serie con Loco, girato come se fosse il telefono di Capo.", heat: 82, region: "GLOBAL", links: [] },
      { id: "tr2", date: d(0), niche: "attivita_locali", title: "Il titolare racconta un errore", why: "Le attività locali che mostrano un errore vero prendono più commenti.", how_to_use: "Sara racconta la pianta che le è morta di più quest'anno.", heat: 67, region: "IT", links: [] },
      { id: "tr3", date: d(0), niche: "meme_magliette", title: "Frasi da montagna in dialetto", why: "Meme locali condivisi tra amici del posto.", how_to_use: "Tre frasi per le magliette TikTok Shop.", heat: 58, region: "IT", links: [] },
      { id: "tr4", date: d(0), niche: "marketing", title: "Storie con sondaggio prima del post", why: "Chi vota nelle storie poi guarda il post.", how_to_use: "Fai scegliere il prossimo paese del film nelle storie.", heat: 71, region: "IT", links: [] },
    ],
    ideas: [
      { id: "id1", date: d(0), client_id: "c-sara", for_whom: "Vivaio Bianchi", title: "La pianta che nessuno compra", hook: "Questa pianta resta qui da tre anni. Ecco perché.", format: "Reel 20s", trend_id: "tr2", sent_to_regia: false },
      { id: "id2", date: d(0), for_whom: "@gab.riel.it", title: "Il paese più votato diventa un film", hook: "Avete scelto voi. Ecco Tirano come non l'avete mai vista.", format: "Reel 30s", trend_id: "tr4", sent_to_regia: false },
    ],
    lessons: [
      { id: "l1", date: d(0), title: "Il primo secondo deve muoversi", body: "Nei video che salgono di più il primo fotogramma ha già un movimento o un volto. Un'immagine ferma all'inizio fa scorrere via.", method_update: "Metodo dinamicità: il primo fotogramma ha sempre un movimento.", method_status: "proposto" },
    ],
    alerts: [
      { id: "a1", created_at: at(0, 9), niche: "ai_creator", title: "Esempio di allarme", body: "Quando qualcosa esplode, RADAR ti manda una notifica e lo trovi qui.", links: [], seen: false },
    ],
    watch_accounts: [],
    social_stats: [],
    settings: [{
      key: "video_stats",
      value: [
        { id: "v1", title: "Esempio: il video che è girato", date: d(-12), hook: "Guarda cosa hanno ripreso", views: 30000, likes: 1000, shares: 450, hold3: 68 },
        { id: "v2", title: "Esempio: il video normale", date: d(-4), hook: "Oggi vi racconto", views: 4200, likes: 96, shares: 21, hold3: 44 },
      ],
    }, {
      key: "piano_data",
      value: {
        weeks: [
          { id: "s1", from: d(-2), to: d(4), title: "Esempio: prima settimana", tasks: [["s1a", "Manda il preventivo al cliente in attesa."], ["s1b", "Pubblica un video e scrivi a tre attività."]] },
          { id: "s2", from: d(5), to: d(11), title: "Esempio: seconda settimana", tasks: [["s2a", "Controlla la Rotta: quanti canoni mancano?"]] },
        ],
        rules: { yes: ["Canoni mensili con contratto."], no: ["Sconti: si toglie lavoro, non prezzo."] },
        offers: [{ name: "Pacchetto di esempio", price: "500 € al mese", what: "Quattro video al mese." }],
        messages: [{ title: "Primo contatto (esempio)", text: "Ciao, ho visto la vostra pagina. Ho un'idea per voi: posso mandarvela?" }],
        starter: { clients: [], recurring: [] },
      },
    }, { key: "landing", value: { attiva: true, titolare: "Nome Cognome (esempio)", email: "esempio@example.com", chiamate: true } }],
  };
}
