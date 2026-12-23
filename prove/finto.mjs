// Un archivio finto, in memoria, con la stessa forma di supabase-js; e una richiesta finta con la forma di Vercel. Solo per le prove.
import { randomUUID } from "node:crypto";

export function fintoDb(T = {}, { errore } = {}) {
  const conti = {}, chiamate = [];
  class Q {
    constructor(t) { this.t = t; this.f = []; this.op = "select"; this.max = Infinity; }
    select() { return this; }
    insert(r) { this.op = "insert"; this.r = [r].flat(); return this; }
    upsert(r, o = {}) { this.op = "upsert"; this.r = [r].flat(); this.o = o; return this; }
    update(p) { this.op = "update"; this.p = p; return this; }
    delete() { this.op = "delete"; return this; }
    eq(k, v) { this.f.push((x) => x[k] === v); return this; }
    neq(k, v) { this.f.push((x) => x[k] !== v); return this; }
    in(k, v) { this.f.push((x) => v.includes(x[k])); return this; }
    is(k, v) { this.f.push((x) => (x[k] ?? null) === v); return this; }
    not(k, _op, v) { this.f.push((x) => (x[k] ?? null) !== v); return this; }
    gte(k, v) { this.f.push((x) => x[k] >= v); return this; }
    lte(k, v) { this.f.push((x) => x[k] <= v); return this; }
    lt(k, v) { this.f.push((x) => x[k] < v); return this; }
    like(k, v) { this.f.push((x) => String(x[k]).startsWith(v.replace("%", ""))); return this; }
    or() { return this; }
    order() { return this; }
    limit(n) { this.max = n; return this; }
    maybeSingle() { this.uno = true; return this; }
    single() { this.uno = true; return this; }
    async fai() {
      await null;
      const tab = (T[this.t] ??= []);
      chiamate.push([this.op, this.t]);
      if (errore?.(this)) return { data: null, error: { message: "guasto finto" } };
      let out;
      const nuovo = (r) => { const n = { id: randomUUID(), created_at: new Date().toISOString(), ...(this.t === "ideas" ? { vote: null, sent_to_regia: false } : {}), ...r }; tab.push(n); return n; };
      if (this.op === "insert") out = this.r.map(nuovo);
      else if (this.op === "upsert") {
        const ks = String(this.o.onConflict ?? ({ settings: "key", server_secrets: "key", invites: "email", radar_reports: "date", social_stats: "account,date" }[this.t] ?? "id")).split(",");
        out = this.r.map((r) => { const e = tab.find((x) => ks.every((k) => x[k] === r[k])); if (!e) return nuovo(r); if (!this.o.ignoreDuplicates) Object.assign(e, r); return e; });
      } else {
        out = tab.filter((x) => this.f.every((f) => f(x)));
        if (this.op === "update") out.forEach((x) => Object.assign(x, this.p));
        else if (this.op === "delete") T[this.t] = tab.filter((x) => !out.includes(x));
        else out = out.slice(0, this.max);
      }
      return { data: this.uno ? structuredClone(out[0] ?? null) : structuredClone(out), error: null, count: out.length };
    }
    then(a, b) { return this.fai().then(a, b); }
  }
  return {
    T, conti, chiamate,
    from: (t) => new Q(t),
    // Come nel database vero: ogni chiamata conta uno e dice se si è ancora dentro il tetto.
    async rpc(_nome, a) { const k = a.p_key ?? "agente:" + a.p_bucket; conti[k] = (conti[k] ?? 0) + 1; return { data: conti[k] <= (a.p_max ?? a.p_max_bucket), error: null }; },
    auth: {
      async getUser(tok) { const u = (T["auth.users"] ?? []).find((x) => "accesso-" + x.id === tok); return u ? { data: { user: u }, error: null } : { data: null, error: { message: "no" } }; },
      admin: {
        async listUsers() { return { data: { users: T["auth.users"] ?? [] } }; },
        async createUser(o) { if (T["auth.users"].some((x) => x.email === o.email)) return { error: { message: "already registered" } }; const u = { id: randomUUID(), email: o.email }; T["auth.users"].push(u); return { data: { user: u } }; },
        async updateUserById() { return {}; },
      },
    },
  };
}

export const chiama = (handler, { method = "GET", query = {}, body, headers = {}, ip = "1.2.3.4" } = {}, inject) => new Promise((resolve, reject) => {
  const h = {}; let codice = 200;
  const fine = (x) => { resolve({ status: codice, h, ...x }); return res; };
  const res = { setHeader(k, v) { h[k.toLowerCase()] = v; return res; }, status(c) { codice = c; return res; }, json: (j) => fine({ j }), send: (corpo) => fine({ corpo }), end: () => fine({}) };
  Promise.resolve(handler({ method, query, body, headers: { "x-real-ip": ip, ...headers } }, res, inject)).catch(reject);
});
