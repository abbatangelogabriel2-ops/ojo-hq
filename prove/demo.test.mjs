// La demo che vedono i clienti: chi la prova scrive di tutto, e la risposta deve restare sensata.
import { test } from "node:test";
import assert from "node:assert/strict";
import { nuovoStato, rispondi } from "../src/demo/risposte.ts";

const giro = (...frasi) => { const st = nuovoStato(); return frasi.map((f) => rispondi(f, st)); };
const titolare = (r) => r.find((m) => m.da === "titolare")?.testo ?? "";

test("prenotazione semplice: al titolare arriva tutto", () => {
  assert.equal(titolare(giro("Avete posto per 4 sabato sera?", "Giulia").at(-1)), "Richiesta tavolo: Giulia, 4 persone, sabato alle 20:00. Rispondi SÌ per confermare.");
});
test("una domanda a metà prenotazione non diventa un nome", () => {
  const r = giro("Avete posto per 4 sabato sera?", "Do you have vegetarian dishes?", "Anna");
  assert.equal(titolare(r[1]), ""); assert.match(r[1][0].testo, /vegetarian/); assert.match(titolare(r[2]), /Anna, 4 persone/);
});
test("«sì», un altro orario e un altro numero di persone vengono capiti", () => {
  assert.match(titolare(giro("Avete posto per 2 domani sera?", "sì grazie", "mi chiamo Marco Rossi").at(-1)), /Marco Rossi, 2 persone, domani alle 20:00/);
  assert.match(titolare(giro("posso prenotare per domenica in 6?", "alle 12:30", "Lucia").at(-1)), /Lucia, 6 persone, domenica alle 12:30/);
  assert.match(titolare(giro("Avete posto per 4 sabato sera?", "siamo in 5 invece", "Paola").at(-1)), /Paola, 5 persone/);
});
test("chi scrive in tedesco riceve risposta in tedesco, il titolare in italiano", () => {
  const r = giro("Haben Sie am Samstag ein Zimmer frei?", "Ja, gerne", "Klaus Müller");
  assert.match(r[2][0].testo, /Danke, Klaus Müller/); assert.equal(titolare(r[2]), "Richiesta camera: Klaus Müller, doppia, sabato. Ha scritto in tedesco. Rispondi SÌ per confermare.");
});
test("chi ci ripensa non viene segnato, e una frase senza senso ha comunque una risposta", () => {
  assert.equal(titolare(giro("Avete posto stasera?", "no").at(-1)), ""); assert.match(giro("asdfgh")[0][0].testo, /dimostrazione/); assert.equal(titolare(giro("<img src=x onerror=alert(1)>")[0]), "");
});
