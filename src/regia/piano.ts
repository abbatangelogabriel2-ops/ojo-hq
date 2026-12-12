// Il piano fino a fine febbraio 2027, settimana per settimana, e i messaggi pronti.
// Le spunte si salvano nel database (settings → "piano_done").

export interface Week { id: string; from: string; to: string; title: string; tasks: [string, string][] }

export const WEEKS: Week[] = [
  { id: "w0", from: "2026-12-14", to: "2026-12-20", title: "Fondamenta", tasks: [
    ["w0a", "Lunedì 14: primo video Pentapack. Fai firmare il preventivo da 590 €."],
    ["w0b", "Manda a Fiscozen le 5 domande (le trovi nei Messaggi pronti)."],
    ["w0c", "Se in pizzeria fai più di 40 ore: chiedi di scendere a 40 restando a tempo pieno."],
    ["w0d", "Metti in REGIA i clienti veri, i canoni e le spese fisse: la Rotta diventa vera."],
    ["w0e", "Manda ad Andrea il messaggio di riattivazione (solo l'agente dei preventivi)."],
    ["w0f", "Crea la pagina Facebook e collegala a Instagram: i titolari di 40–60 anni sono lì."],
  ] },
  { id: "w1", from: "2026-12-21", to: "2026-12-27", title: "La demo", tasks: [
    ["w1a", "Costruiamo l'agente demo per B&B e hotel, con un numero di prova."],
    ["w1b", "Lista di 30 attività raggiungibili in treno o da remoto: la preparo io, tu togli chi non vuoi."],
    ["w1c", "Contenuti delle feste del vivaio girati in un colpo solo."],
    ["w1d", "Auguri personali a clienti e contatti caldi. Senza vendere niente."],
    ["w1e", "Pagina in bio: cosa fai, 3 lavori, tasto WhatsApp."],
  ] },
  { id: "w2", from: "2026-12-28", to: "2027-01-03", title: "Lancio", tasks: [
    ["w2a", "Reel di prova: l'assistente AI che risponde agli ospiti, mostrato dal vero."],
    ["w2b", "10 messaggi al giorno per 3 giorni con il numero di prova."],
    ["w2c", "Report di dicembre a Gaia con i numeri e una proposta. Chiedile una presentazione."],
    ["w2d", "Bozze delle fatture di gennaio in REGIA."],
  ] },
  { id: "w3", from: "2027-01-04", to: "2027-01-10", title: "Prima chiusura", tasks: [
    ["w3a", "Chiudi il primo agente (800 € + 300 € al mese): contratto firmato e acconto del 50%."],
    ["w3b", "Pentapack: gira tutto gennaio in una sola uscita."],
    ["w3c", "5 chiamate o demo fissate in agenda."],
    ["w3d", "Video grande del mese: storia approvata prima di generare."],
  ] },
  { id: "w4", from: "2027-01-11", to: "2027-01-17", title: "Moltiplicatori", tasks: [
    ["w4a", "Scrivi a 3 associazioni o consorzi per l'incontro di un'ora con i loro associati."],
    ["w4b", "Consegna l'agente n. 1 e registra il caso studio: prima, dopo, numeri."],
    ["w4c", "Pubblica il video grande con 3 versioni di prova del gancio."],
    ["w4d", "Senti tutti quelli in «Da ricontattare»."],
  ] },
  { id: "w5", from: "2027-01-18", to: "2027-01-24", title: "Seconda chiusura", tasks: [
    ["w5a", "Secondo cliente nuovo firmato (agente o contenuti)."],
    ["w5b", "Reel della traccia Valle."],
    ["w5c", "Pentapack: raccogli i primi numeri, servono per il rinnovo annuale."],
  ] },
  { id: "w6", from: "2027-01-25", to: "2027-01-31", title: "Controllo 1", tasks: [
    ["w6a", "Controllo del 31: canoni firmati ≥ 2.400 € al mese? Incassato a gennaio ≥ 2.600 €?"],
    ["w6b", "Se no: 20 contatti in più e proponi l'Agente Start come ingresso."],
    ["w6c", "Fatture di febbraio pronte."],
  ] },
  { id: "w7", from: "2027-02-01", to: "2027-02-07", title: "Prove", tasks: [
    ["w7a", "Carosello del caso studio (traccia Prova)."],
    ["w7b", "2 demo fisse a settimana da qui in avanti."],
    ["w7c", "Solo se i canoni sono ≥ 2.700 €: visita 2 stanze o studi da massimo 300 € al mese."],
  ] },
  { id: "w8", from: "2027-02-08", to: "2027-02-14", title: "Terza chiusura", tasks: [
    ["w8a", "Terzo cliente nuovo firmato."],
    ["w8b", "Video grande n. 2."],
    ["w8c", "Incontro con l'associazione, se fissato."],
  ] },
  { id: "w9", from: "2027-02-15", to: "2027-02-21", title: "Rinnovi", tasks: [
    ["w9a", "Vivaio: proponi il contratto annuale. Se serve, meno contenuti allo stesso prezzo."],
    ["w9b", "Chiedi 2 presentazioni ai clienti contenti."],
  ] },
  { id: "w10", from: "2027-02-22", to: "2027-02-28", title: "Controllo 2", tasks: [
    ["w10a", "Controllo del 28 con la Rotta. Verde: dai il preavviso. Giallo: 40 ore e traguardo ad aprile. Rosso: rivediamo l'offerta."],
    ["w10b", "Febbraio chiuso: traguardo 2.000 € puliti dall'attività."],
  ] },
];

export const RULES: { yes: string[]; no: string[] } = {
  yes: [
    "Canoni mensili con contratto: prova di 3 mesi, poi annuale.",
    "Agenti AI: poche ore, canone alto.",
    "Lavori raggiungibili in treno o fatti da remoto.",
    "Lavori che diventano un caso da mostrare.",
    "Pagamento anticipato entro il 5 del mese; acconto del 50% sui lavori una tantum.",
  ],
  no: [
    "Magliette, influencer AI, app, powerbank: fermi fino al Controllo 2.",
    "Sconti: si toglie lavoro, non prezzo.",
    "Lavori sotto costo o senza acconto.",
    "Ufficio da 800 € prima del semaforo verde.",
    "Nuove idee a metà settimana: si scrivono in Lavori come «Idea» e si guardano la domenica.",
  ],
};

export const OFFERS: { name: string; price: string; what: string }[] = [
  { name: "Contenuti Base", price: "590 € al mese", what: "4 video verticali da 15 a 60 secondi, 1–2 uscite per le riprese." },
  { name: "Contenuti Completo", price: "890 € al mese", what: "4 video e 4 caroselli, piano del mese e una pagina di numeri a fine mese." },
  { name: "Video AI in più", price: "200 € l'uno", what: "Fuori pacchetto, con la scritta «creato con l'AI»." },
  { name: "Agente Start", price: "490 € + 99 € al mese", what: "Risponde su WhatsApp alle domande di sempre, in più lingue, e ti passa i casi difficili. Proposta da provare prima su un numero di test." },
  { name: "Agente Pro", price: "da 1.000 € + 350 € al mese", what: "Collegato ai tuoi fogli: prenotazioni o preventivi, con riepilogo su WhatsApp e tua conferma. Il primo è già fissato a 800 € + 300 €." },
  { name: "Lancio", price: "da 590 € una volta", what: "Spot AI di 20–30 secondi (690 €), pagina web di una pagina (590 €), 10 foto prodotto AI (190 €)." },
];

export const MESSAGES: { title: string; text: string }[] = [
  { title: "Fiscozen: le 5 domande", text: "Buongiorno, ho 5 domande sulla mia ditta individuale forfettaria.\n1) Oggi non pago contributi perché sono dipendente a tempo pieno: se mi dimetto, o passo a part-time, da che giorno li pago e in quale gestione?\n2) Quanto pagherei all'anno con 30.000, 40.000 e 55.000 € di incassi?\n3) Mi spetta la riduzione del 35%? Entro quando va chiesta?\n4) Il mio codice ATECO copre contenuti social, video, agenti AI e siti? Per vendere magliette online ne serve un altro?\n5) Mia madre che mi aiuta con telefonate e agenda: come la metto in regola?\nGrazie." },
  { title: "Primo contatto: hotel, B&B, appartamenti", text: "Ciao [nome], sono Gabriel di Tirano. Ho preparato un assistente che risponde su WhatsApp agli ospiti al posto tuo, in 4 lingue, anche alle 2 di notte: disponibilità, prezzi, come arrivare. Ti mando il numero di prova: scrivigli come se fossi un cliente. Se non ti convince, amici come prima." },
  { title: "Secondo messaggio, dopo 3 giorni", text: "Ciao [nome], hai provato l'assistente? Se vuoi, in 10 minuti ti faccio vedere come sarebbe con le tue camere e i tuoi prezzi." },
  { title: "Andrea: riparto dal piccolo", text: "Ciao Andrea, ho ripensato alla proposta: era troppo, tutta insieme. Partiamo solo dall'agente dei preventivi: legge l'Excel e la scheda tecnica, prepara la bozza e tu confermi da WhatsApp. 1.200 € una volta e 300 € al mese. Il resto lo vediamo quando gira. Ci sentiamo questa settimana?" },
  { title: "Chiedere una presentazione", text: "[nome], una cosa: se conosci un'altra attività che vorrebbe contenuti così, mi presenti? Se parte con me, a te regalo un video AI in più." },
  { title: "Risposta a «costa troppo»", text: "Capisco. Il prezzo resta quello, perché dietro ci sono ore e strumenti veri. Posso togliere [cosa] e scendere a [prezzo]. Preferisci così, o partiamo dal pacchetto intero con 3 mesi di prova?" },
  { title: "Associazioni e consorzi", text: "Buongiorno, sono Gabriel, lavoro con le attività della Valtellina su contenuti e intelligenza artificiale. Propongo ai vostri associati un incontro di un'ora: «L'AI che serve davvero a un'attività della valle», con esempi fatti qui. La prima volta è gratuita per voi. Posso mandarvi il programma?" },
  { title: "Dopo la demo: le due strade", text: "Ti lascio due strade. Start: 490 € e 99 € al mese, risponde alle domande di sempre. Pro: [prezzo] e 350 € al mese, prende anche le prenotazioni e ti manda il riepilogo. Si parte con 3 mesi di prova. Quale ti somiglia di più?" },
];
