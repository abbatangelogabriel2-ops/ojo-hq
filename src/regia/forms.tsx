import { useState } from "react";
import { db, type Row } from "../shared/db";
import { DangerButton, Field, Seg, Sheet, today, toast, toLocalInput, useList } from "../shared/kit";

export const ACTIVITIES = ["Studio", "Pizzeria", "TikTok Shop", "Musica", "Altro"];
export const STAGES: [string, string][] = [
  ["contattato", "Contattato"], ["preventivo", "Preventivo"], ["chiuso", "Chiuso"], ["attivo", "Attivo"], ["perso", "Perso"],
];
export const TASK_STATUS: [string, string][] = [["idea", "Idea"], ["da_fare", "Da fare"], ["in_corso", "In corso"], ["consegnato", "Consegnato"]];
export const TASK_KIND: [string, string][] = [["lavoro", "Lavoro"], ["reel", "Reel"], ["carosello", "Carosello"], ["post", "Post"], ["storia", "Storia"]];
export const EVENT_KIND: [string, string][] = [["appuntamento", "Incontro"], ["riprese", "Riprese"], ["consegna", "Consegna"], ["chiamata", "Chiamata"], ["altro", "Altro"]];

function ClientSelect({ value, onChange }: { value?: string | null; onChange: (v: string | null) => void }) {
  const { rows } = useList("clients", { order: "name", asc: true });
  return (
    <select className="input" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">Nessun cliente</option>
      {rows.map((c: Row) => <option key={c.id} value={c.id}>{c.name}{c.business ? ` · ${c.business}` : ""}</option>)}
    </select>
  );
}

const clean = (r: Row) => Object.fromEntries(Object.entries(r).filter(([k]) => !["id", "created_at", "updated_at"].includes(k)));

async function persist(table: string, initial: Row | undefined, row: Row, done: () => void, msg: string) {
  try {
    if (initial?.id) await db.update(table, initial.id, clean(row));
    else await db.insert(table, row);
    toast(msg);
    done();
  } catch (e: any) {
    toast("Errore: " + (e.message ?? e));
  }
}
async function del(table: string, id: string, done: () => void) {
  await db.remove(table, id); toast("Eliminato"); done();
}

export function TxForm({ initial, kind = "entrata", onClose }: { initial?: Row; kind?: string; onClose: () => void }) {
  const [r, setR] = useState<Row>(initial ?? { kind, amount: "", date: today(), activity: "Studio", note: "", category: "", client_id: null });
  const set = (k: string, v: any) => setR({ ...r, [k]: v });
  return (
    <Sheet title={initial ? "Modifica movimento" : r.kind === "entrata" ? "Nuova entrata" : "Nuova spesa"} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); persist("transactions", initial, { ...r, amount: Number(String(r.amount).replace(",", ".")) }, onClose, r.kind === "entrata" ? "Entrata segnata" : "Spesa segnata"); }}>
        <Seg value={r.kind} options={[["entrata", "Entrata"], ["spesa", "Spesa"]]} onChange={(v) => set("kind", v)} />
        <input className="amount-input" inputMode="decimal" placeholder="0 €" value={r.amount} onChange={(e) => set("amount", e.target.value)} required autoFocus aria-label="Importo" />
        <Field label="Per cosa"><input className="input" placeholder="Es. acconto video" value={r.note ?? ""} onChange={(e) => set("note", e.target.value)} /></Field>
        <Field label="Attività">
          <div className="chips">{ACTIVITIES.map((a) => <button type="button" key={a} className={"chip" + (r.activity === a ? " on" : "")} onClick={() => set("activity", a)}>{a}</button>)}</div>
        </Field>
        <div className="grid2">
          <Field label="Data"><input className="input" type="date" value={r.date} onChange={(e) => set("date", e.target.value)} /></Field>
          <Field label="Categoria"><input className="input" placeholder="Es. strumenti AI" value={r.category ?? ""} onChange={(e) => set("category", e.target.value)} /></Field>
        </div>
        <Field label="Cliente"><ClientSelect value={r.client_id} onChange={(v) => set("client_id", v)} /></Field>
        <button className="btn primary block">{r.kind === "entrata" ? "Segna entrata" : "Segna spesa"}</button>
        {initial && <DangerButton onConfirm={() => del("transactions", initial.id!, onClose)} />}
      </form>
    </Sheet>
  );
}

export function RecurringForm({ initial, onClose }: { initial?: Row; onClose: () => void }) {
  const [r, setR] = useState<Row>(initial ?? { kind: "spesa", amount: "", note: "", activity: "Studio", day_of_month: 1, active: true, client_id: null });
  const set = (k: string, v: any) => setR({ ...r, [k]: v });
  return (
    <Sheet title={initial ? "Modifica fissa" : "Nuova voce fissa"} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); persist("recurring", initial, { ...r, amount: Number(String(r.amount).replace(",", ".")), day_of_month: Number(r.day_of_month) }, onClose, "Voce fissa salvata"); }}>
        <Seg value={r.kind} options={[["spesa", "Spesa fissa"], ["entrata", "Entrata fissa"]]} onChange={(v) => set("kind", v)} />
        <input className="amount-input" inputMode="decimal" placeholder="0 €" value={r.amount} onChange={(e) => set("amount", e.target.value)} required aria-label="Importo" />
        <Field label="Nome"><input className="input" placeholder="Es. Higgsfield" value={r.note} onChange={(e) => set("note", e.target.value)} required /></Field>
        <div className="grid2">
          <Field label="Giorno del mese"><input className="input" type="number" min={1} max={28} value={r.day_of_month} onChange={(e) => set("day_of_month", e.target.value)} /></Field>
          <Field label="Attività"><select className="input" value={r.activity} onChange={(e) => set("activity", e.target.value)}>{ACTIVITIES.map((a) => <option key={a}>{a}</option>)}</select></Field>
        </div>
        <Field label="Cliente"><ClientSelect value={r.client_id} onChange={(v) => set("client_id", v)} /></Field>
        <p className="small mute">Ogni mese, in quel giorno, viene segnata da sola.</p>
        <button className="btn primary block">Salva</button>
        {initial && <DangerButton onConfirm={() => del("recurring", initial.id!, onClose)} />}
      </form>
    </Sheet>
  );
}

export function EventForm({ initial, clientId, onClose }: { initial?: Row; clientId?: string; onClose: () => void }) {
  const [r, setR] = useState<Row>(initial ?? { title: "", starts_at: "", place: "", kind: "appuntamento", client_id: clientId ?? null, notes: "" });
  const [when, setWhen] = useState(toLocalInput(initial?.starts_at ?? (() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d.toISOString(); })()));
  const set = (k: string, v: any) => setR({ ...r, [k]: v });
  return (
    <Sheet title={initial ? "Modifica appuntamento" : "Nuovo appuntamento"} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); persist("events", initial, { ...r, starts_at: new Date(when).toISOString(), reminded: false }, onClose, "Appuntamento salvato"); }}>
        <Field label="Cosa"><input className="input" placeholder="Es. riprese al vivaio" value={r.title} onChange={(e) => set("title", e.target.value)} required autoFocus /></Field>
        <div className="chips" style={{ marginBottom: 12 }}>{EVENT_KIND.map(([v, l]) => <button type="button" key={v} className={"chip" + (r.kind === v ? " on" : "")} onClick={() => set("kind", v)}>{l}</button>)}</div>
        <Field label="Quando"><input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required /></Field>
        <Field label="Dove"><input className="input" placeholder="Es. Traona" value={r.place ?? ""} onChange={(e) => set("place", e.target.value)} /></Field>
        <Field label="Cliente"><ClientSelect value={r.client_id} onChange={(v) => set("client_id", v)} /></Field>
        <Field label="Note"><textarea className="input" value={r.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
        <button className="btn primary block">Salva appuntamento</button>
        {initial && <DangerButton onConfirm={() => del("events", initial.id!, onClose)} />}
      </form>
    </Sheet>
  );
}

export function TaskForm({ initial, clientId, onClose }: { initial?: Row; clientId?: string; onClose: () => void }) {
  const [r, setR] = useState<Row>(initial ?? { title: "", status: "da_fare", kind: "lavoro", channel: "", due: "", client_id: clientId ?? null, notes: "" });
  const set = (k: string, v: any) => setR({ ...r, [k]: v });
  return (
    <Sheet title={initial ? "Modifica lavoro" : "Nuovo lavoro"} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); persist("tasks", initial, { ...r, due: r.due || null }, onClose, "Lavoro salvato"); }}>
        <Field label="Cosa"><input className="input" placeholder="Es. reel stelle di Natale" value={r.title} onChange={(e) => set("title", e.target.value)} required autoFocus /></Field>
        <Field label="Tipo"><div className="chips">{TASK_KIND.map(([v, l]) => <button type="button" key={v} className={"chip" + (r.kind === v ? " on" : "")} onClick={() => set("kind", v)}>{l}</button>)}</div></Field>
        <Field label="Stato"><div className="chips">{TASK_STATUS.map(([v, l]) => <button type="button" key={v} className={"chip" + (r.status === v ? " on" : "")} onClick={() => set("status", v)}>{l}</button>)}</div></Field>
        <div className="grid2">
          <Field label="Consegna"><input className="input" type="date" value={r.due ?? ""} onChange={(e) => set("due", e.target.value)} /></Field>
          <Field label="Canale"><input className="input" placeholder="Instagram, TikTok…" value={r.channel ?? ""} onChange={(e) => set("channel", e.target.value)} /></Field>
        </div>
        <Field label="Cliente"><ClientSelect value={r.client_id} onChange={(v) => set("client_id", v)} /></Field>
        <Field label="Note"><textarea className="input" value={r.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
        <button className="btn primary block">Salva lavoro</button>
        {initial && <DangerButton onConfirm={() => del("tasks", initial.id!, onClose)} />}
      </form>
    </Sheet>
  );
}

export function ClientForm({ initial, onClose }: { initial?: Row; onClose: () => void }) {
  const [r, setR] = useState<Row>(initial ?? { name: "", business: "", stage: "contattato", phone: "", email: "", instagram: "", monthly_value: "", next_step: "", notes: "" });
  const set = (k: string, v: any) => setR({ ...r, [k]: v });
  return (
    <Sheet title={initial ? "Modifica cliente" : "Nuovo cliente"} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); persist("clients", initial, { ...r, monthly_value: r.monthly_value === "" || r.monthly_value == null ? null : Number(r.monthly_value) }, onClose, "Cliente salvato"); }}>
        <Field label="Nome"><input className="input" placeholder="Es. Gaia Martinelli" value={r.name} onChange={(e) => set("name", e.target.value)} required autoFocus /></Field>
        <Field label="Attività"><input className="input" placeholder="Es. Vivai Martinelli, Traona" value={r.business ?? ""} onChange={(e) => set("business", e.target.value)} /></Field>
        <Field label="Fase"><div className="chips">{STAGES.map(([v, l]) => <button type="button" key={v} className={"chip" + (r.stage === v ? " on" : "")} onClick={() => set("stage", v)}>{l}</button>)}</div></Field>
        <div className="grid2">
          <Field label="Telefono"><input className="input" type="tel" value={r.phone ?? ""} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="Instagram"><input className="input" value={r.instagram ?? ""} onChange={(e) => set("instagram", e.target.value)} /></Field>
        </div>
        <Field label="Email"><input className="input" type="email" value={r.email ?? ""} onChange={(e) => set("email", e.target.value)} /></Field>
        <Field label="Valore al mese (€)"><input className="input" inputMode="decimal" value={r.monthly_value ?? ""} onChange={(e) => set("monthly_value", e.target.value)} /></Field>
        <Field label="Prossimo passo"><input className="input" placeholder="Es. mandare il preventivo" value={r.next_step ?? ""} onChange={(e) => set("next_step", e.target.value)} /></Field>
        <Field label="Note"><textarea className="input" value={r.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
        <button className="btn primary block">Salva cliente</button>
        {initial && <DangerButton onConfirm={() => { del("clients", initial.id!, onClose); location.hash = "/clienti"; }} />}
      </form>
    </Sheet>
  );
}

export function GoalForm({ initial, onClose }: { initial?: Row; onClose: () => void }) {
  const [r, setR] = useState<Row>(initial ?? { month: new Date().toISOString().slice(0, 7), title: "", target: "", current: 0, unit: "" });
  const set = (k: string, v: any) => setR({ ...r, [k]: v });
  return (
    <Sheet title={initial ? "Modifica obiettivo" : "Nuovo obiettivo"} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); persist("goals", initial, { ...r, target: Number(r.target), current: Number(r.current) }, onClose, "Obiettivo salvato"); }}>
        <Field label="Obiettivo"><input className="input" placeholder="Es. 2 nuovi clienti" value={r.title} onChange={(e) => set("title", e.target.value)} required autoFocus /></Field>
        <div className="grid2">
          <Field label="Arrivato a"><input className="input" inputMode="decimal" value={r.current} onChange={(e) => set("current", e.target.value)} /></Field>
          <Field label="Traguardo"><input className="input" inputMode="decimal" value={r.target} onChange={(e) => set("target", e.target.value)} required /></Field>
        </div>
        <div className="grid2">
          <Field label="Unità"><input className="input" placeholder="€, post…" value={r.unit ?? ""} onChange={(e) => set("unit", e.target.value)} /></Field>
          <Field label="Mese"><input className="input" type="month" value={r.month} onChange={(e) => set("month", e.target.value)} /></Field>
        </div>
        <button className="btn primary block">Salva</button>
        {initial && <DangerButton onConfirm={() => del("goals", initial.id!, onClose)} />}
      </form>
    </Sheet>
  );
}

export function CreditForm({ initial, onClose }: { initial?: Row; onClose: () => void }) {
  const [r, setR] = useState<Row>(initial ?? { tool: "", balance: "", monthly: "", renew_day: "", low_at: "", cost_eur: "" });
  const set = (k: string, v: any) => setR({ ...r, [k]: v });
  const n = (v: any) => (v === "" || v == null ? null : Number(String(v).replace(",", ".")));
  return (
    <Sheet title={initial ? initial.tool : "Nuovo strumento"} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); persist("credits", initial, { ...r, balance: n(r.balance) ?? 0, monthly: n(r.monthly), renew_day: n(r.renew_day), low_at: n(r.low_at), cost_eur: n(r.cost_eur), updated_at: new Date().toISOString() }, onClose, "Crediti aggiornati"); }}>
        {!initial && <Field label="Strumento"><input className="input" value={r.tool} onChange={(e) => set("tool", e.target.value)} required /></Field>}
        <Field label="Crediti rimasti"><input className="input amount-input" inputMode="decimal" value={r.balance} onChange={(e) => set("balance", e.target.value)} required autoFocus /></Field>
        <div className="grid2">
          <Field label="Crediti al mese"><input className="input" inputMode="decimal" value={r.monthly ?? ""} onChange={(e) => set("monthly", e.target.value)} /></Field>
          <Field label="Si rinnova il giorno"><input className="input" type="number" min={1} max={31} value={r.renew_day ?? ""} onChange={(e) => set("renew_day", e.target.value)} /></Field>
        </div>
        <div className="grid2">
          <Field label="Avvisami sotto"><input className="input" inputMode="decimal" value={r.low_at ?? ""} onChange={(e) => set("low_at", e.target.value)} /></Field>
          <Field label="Costo al mese (€)"><input className="input" inputMode="decimal" value={r.cost_eur ?? ""} onChange={(e) => set("cost_eur", e.target.value)} /></Field>
        </div>
        <button className="btn primary block">Salva</button>
        {initial && <DangerButton onConfirm={() => del("credits", initial.id!, onClose)} />}
      </form>
    </Sheet>
  );
}

export function InvoiceForm({ initial, onClose }: { initial?: Row; onClose: () => void }) {
  const [r, setR] = useState<Row>(initial ?? { number: "", client_id: null, date: today(), description: "", amount: "", status: "bozza", due: "", notes: "" });
  const set = (k: string, v: any) => setR({ ...r, [k]: v });
  return (
    <Sheet title={initial ? "Fattura " + (initial.number || "") : "Nuova fattura"} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); persist("invoices", initial, { ...r, amount: Number(String(r.amount).replace(",", ".")), due: r.due || null }, onClose, "Fattura salvata"); }}>
        <Field label="Cliente"><ClientSelect value={r.client_id} onChange={(v) => set("client_id", v)} /></Field>
        <Field label="Descrizione"><input className="input" placeholder="Es. contenuti organici dicembre" value={r.description} onChange={(e) => set("description", e.target.value)} required /></Field>
        <div className="grid2">
          <Field label="Importo (€)"><input className="input" inputMode="decimal" value={r.amount} onChange={(e) => set("amount", e.target.value)} required /></Field>
          <Field label="Numero"><input className="input" placeholder="2026-01" value={r.number ?? ""} onChange={(e) => set("number", e.target.value)} /></Field>
        </div>
        <div className="grid2">
          <Field label="Data"><input className="input" type="date" value={r.date} onChange={(e) => set("date", e.target.value)} /></Field>
          <Field label="Scadenza pagamento"><input className="input" type="date" value={r.due ?? ""} onChange={(e) => set("due", e.target.value)} /></Field>
        </div>
        <Field label="Stato"><div className="chips">{[["bozza", "Bozza"], ["al_commercialista", "Al commercialista"], ["emessa", "Emessa"], ["pagata", "Pagata"]].map(([v, l]) => <button type="button" key={v} className={"chip" + (r.status === v ? " on" : "")} onClick={() => set("status", v)}>{l}</button>)}</div></Field>
        <Field label="Note per il commercialista"><textarea className="input" value={r.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
        <button className="btn primary block">Salva</button>
        {initial && <DangerButton onConfirm={() => del("invoices", initial.id!, onClose)} />}
      </form>
    </Sheet>
  );
}
