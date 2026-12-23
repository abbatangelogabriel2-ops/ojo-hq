// Gli occhi di RADAR: dove guarda ogni giorno, prima di chiedere a Claude di cercare sul web.
// Ogni fonte restituisce due cose: i dati da leggere e le pagine da aprire, con la data. Nessuna fonte ferma le altre.
// Il nome inizia con "_": Vercel non lo espone come indirizzo.

export type Fonte = { title: string; url: string; data?: string | null };

export const cut = (s: unknown, n: number) => String(s ?? "").slice(0, n);

export function rome(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false,
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 };
}

/** «mercoledì 23 dicembre 2026»: scritto per esteso, così nessuno chiama vigilia il 23. */
export const perEsteso = (giorno: string, piu = 0) =>
  new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(Date.parse(giorno + "T12:00:00Z") + piu * 864e5));

// ───── link e date ─────
/** Le date delle pagine arrivano in molte forme («December 22, 2026», «3 days ago», «Wed, 23 Dec 2026 10:32:16 +0000»): qui diventano aaaa-mm-gg, oppure niente. */
export function giornoFonte(v: unknown, ora = Date.now()): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const PASSI: Record<string, number> = { minute: 6e4, hour: 36e5, day: 864e5, week: 7 * 864e5, month: 30 * 864e5, year: 365 * 864e5 };
  const fa = s.match(/^(\d+|an?|one)\s+(minute|hour|day|week|month|year)s?\s+ago$/i);
  const t = fa ? ora - (/^\d+$/.test(fa[1]) ? Number(fa[1]) : 1) * PASSI[fa[2].toLowerCase()]
    : /^(today|just now)$/i.test(s) ? ora : /^yesterday$/i.test(s) ? ora - 864e5 : Date.parse(s);
  if (!Number.isFinite(t) || t > ora + 2 * 864e5 || t < Date.UTC(2000, 0, 1)) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(t));
}

/** Solo indirizzi https veri, senza doppioni. Gli indirizzi lunghi (Google News ne usa) non vanno accorciati: si romperebbero. */
export function safeLinks(list: unknown, max = 8): Fonte[] {
  const out: Fonte[] = [];
  for (const l of Array.isArray(list) ? list : []) {
    const url = typeof l === "string" ? l : (l as any)?.url;
    if (typeof url !== "string" || url.length > 1500) continue;
    try { if (new URL(url).protocol !== "https:") continue; } catch { continue; }
    if (out.some((o) => o.url === url)) continue;
    const data = typeof (l as any)?.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test((l as any).data) ? (l as any).data : null;
    out.push({ title: cut((typeof l === "object" && (l as any)?.title) || "", 200), url, data });
    if (out.length >= max) break;
  }
  return out;
}
export const sito = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

// ───── lettura ─────
const UA = { "user-agent": "Mozilla/5.0 (RADAR personal trend digest)" };
async function getText(url: string, ms = 12000) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.text();
}
const carattere = (n: number) => { try { return String.fromCodePoint(n); } catch { return ""; } };
/** Testo pulito da un pezzo di XML: via i riquadri CDATA, i codici tipo &#8217; e i tag. */
export const pulito = (s?: string) => (s ?? "").replace(/<!\[CDATA\[|\]\]>/g, "")
  .replace(/&#(\d+);/g, (_, n) => carattere(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => carattere(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
  .replace(/<\/?[a-z][^>]*>/gi, " ").replace(/\s+/g, " ").trim();
const campo = (xml: string, k: string) => (xml.match(new RegExp(`<${k}(?:\\s[^>]*)?>([\\s\\S]*?)</${k}>`)) ?? [])[1];

// I giornali della valle, dai loro feed pubblici: titolo, data e indirizzo diretto dell'articolo.
const GIORNALI: [string, string][] = [
  ["Valtellina Notizie", "https://www.valtellinanotizie.com/feed/"],
  ["Radio TSN", "https://radiotsn.tv/feed/"],
];
export async function notizieValle(giorni = 3) {
  const tutte = await Promise.all(GIORNALI.map(async ([testata, url]) => {
    try {
      const xml = await getText(url, 9000);
      return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/g)].slice(0, 25).map((m) => ({
        titolo: cut(pulito(campo(m[1], "title")), 200), testata, data: giornoFonte(pulito(campo(m[1], "pubDate"))),
        riassunto: cut(pulito(campo(m[1], "description")), 180), url: pulito(campo(m[1], "link")), quando: Date.parse(pulito(campo(m[1], "pubDate"))) || 0,
      }));
    } catch { return []; }
  }));
  return tutte.flat().filter((n) => n.titolo && n.quando > Date.now() - giorni * 864e5).sort((a, b) => b.quando - a.quando).slice(0, 30).map(({ quando: _, ...n }) => n);
}

export async function googleTrends(geo: string) {
  const xml = await getText(`https://trends.google.com/trending/rss?geo=${geo}`);
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/g)].slice(0, 20).map((m) => ({
    title: cut(pulito(campo(m[1], "title")), 120), traffic: pulito(campo(m[1], "ht:approx_traffic")), news: cut(pulito(campo(m[1], "ht:news_item_title")), 200),
    data: giornoFonte(pulito(campo(m[1], "pubDate"))), url: pulito(campo(m[1], "ht:news_item_url")),
  }));
}

export async function reddit(subs: string[]) {
  const all = await Promise.all(subs.map(async (s) => {
    try {
      const j = JSON.parse(await getText(`https://www.reddit.com/r/${s}/top.json?t=day&limit=8`, 8000));
      return (j?.data?.children ?? []).map((c: any) => ({ sub: s, title: cut(c.data.title, 200), score: c.data.score, comments: c.data.num_comments, url: "https://reddit.com" + c.data.permalink }));
    } catch {
      try {
        const xml = await getText(`https://www.reddit.com/r/${s}/top/.rss?t=day&limit=8`, 8000);
        return [...xml.matchAll(/<entry>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<link href="([^"]+)"/g)].slice(0, 8).map((m) => ({ sub: s, title: cut(m[1], 200), url: m[2] }));
      } catch { return []; }
    }
  }));
  return all.flat();
}

async function youtubeShorts(queries: [string, string][]) {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return null;
  const after = new Date(Date.now() - 3 * 864e5).toISOString();
  const all = await Promise.all(queries.map(async ([q, region]) => {
    try {
      const j = JSON.parse(await getText(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=short&order=viewCount&maxResults=8&publishedAfter=${after}&regionCode=${region}&q=${encodeURIComponent(q)}&key=${key}`));
      return (j.items ?? []).map((it: any) => ({ q, region, title: it.snippet.title, channel: it.snippet.channelTitle, data: giornoFonte(it.snippet.publishedAt), url: `https://youtube.com/shorts/${it.id.videoId}` }));
    } catch { return []; }
  }));
  return all.flat();
}

async function apify(actor: string, input: unknown) {
  const t = process.env.APIFY_TOKEN;
  if (!t) return null;
  try {
    const r = await fetch(`https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?token=${t}&timeout=50`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input), signal: AbortSignal.timeout(60000),
    });
    return r.ok ? ((await r.json()) as any[]) : null;
  } catch { return null; }
}

async function instagramOwn() {
  const t = process.env.IG_ACCESS_TOKEN;
  if (!t) return null;
  try {
    const me = JSON.parse(await getText(`https://graph.instagram.com/me?fields=username,followers_count,media_count&access_token=${t}`));
    const media = JSON.parse(await getText(`https://graph.instagram.com/me/media?fields=caption,media_type,like_count,comments_count,timestamp,permalink&limit=12&access_token=${t}`));
    return { me, media: media.data ?? [] };
  } catch { return null; }
}

// ───── tutto insieme ─────
// In quest'ordine finiscono nel testo che Claude legge, ognuna con il suo spazio. Prima entravano in ordine di arrivo e le più lente restavano tagliate fuori.
const SPAZIO: [string, number][] = [
  ["Notizie della valle", 11000], ["Google Trends Italia", 5000], ["Il tuo Instagram", 5000], ["YouTube Shorts", 5000], ["TikTok", 6000], ["Instagram", 5000], ["Google Trends USA", 3500], ["Reddit", 5000],
];
const SUB = ["aivideo", "SocialMediaMarketing", "marketing", "smallbusiness", "memes", "PrintOnDemand", "italy"];

export async function raccogli(cfg: any): Promise<{ dati: string; fonti: Fonte[]; usate: string[]; conteggi: Record<string, number>; mio: { username?: string; followers?: number } | null }> {
  const raw: Record<string, any> = {};
  const prova = async (nome: string, f: () => Promise<unknown>) => {
    try { const v = await f(); if (v && (!Array.isArray(v) || v.length)) raw[nome] = v; } catch { /* fonte saltata */ }
  };
  await Promise.all([
    prova("Notizie della valle", () => notizieValle()),
    prova("Google Trends Italia", () => googleTrends("IT")),
    prova("Google Trends USA", () => googleTrends("US")),
    prova("Reddit", () => reddit(cfg?.subreddits ?? SUB)),
    prova("YouTube Shorts", () => youtubeShorts([["AI video", "US"], ["video AI", "IT"], ["marketing locale", "IT"], ["meme italiani", "IT"], ["small business marketing", "US"]])),
    prova("TikTok", async () => (await apify("clockworks~free-tiktok-scraper", { hashtags: ["aivideo", "aifilm", "smallbusiness", "valtellina", "memeitaliani"], resultsPerPage: 8, shouldDownloadVideos: false }))
      ?.map((v: any) => ({ title: cut(v.text, 200), plays: v.playCount, likes: v.diggCount, author: v.authorMeta?.name, data: giornoFonte(v.createTimeISO), url: v.webVideoUrl }))),
    prova("Instagram", async () => (await apify("apify~instagram-hashtag-scraper", { hashtags: ["aivideo", "aiart", "valtellina", "marketingdigitale", "smallbusinessitalia"], resultsLimit: 8 }))
      ?.map((p: any) => ({ title: cut(p.caption, 200), likes: p.likesCount, comments: p.commentsCount, views: p.videoViewCount, owner: p.ownerUsername, data: giornoFonte(p.timestamp), url: p.url }))),
    prova("Il tuo Instagram", instagramOwn),
  ]);
  const usate = SPAZIO.map(([k]) => k).filter((k) => raw[k]);
  // Gli indirizzi non servono a chi legge i dati: stanno nell'elenco delle fonti, e lì li ritrova il programma.
  const senzaUrl = (v: any): any => Array.isArray(v) ? v.map(({ url: _, ...x }: any) => x) : v;
  const dati = SPAZIO.filter(([k]) => raw[k]).map(([k, n]) => `${k.toUpperCase()}: ${JSON.stringify(senzaUrl(raw[k])).slice(0, n)}`).join("\n\n");
  const fonti = safeLinks(usate.filter((k) => Array.isArray(raw[k])).flatMap((k) => raw[k].slice(0, k === "Notizie della valle" ? 30 : 10).map((x: any) => ({
    title: k === "Notizie della valle" ? `${x.titolo} (${x.testata})` : k.startsWith("Google Trends") ? `${x.title}: ${x.news}` : x.title, url: x.url, data: x.data ?? null,
  }))), 90);
  const io = raw["Il tuo Instagram"]?.me;
  return { dati, fonti, usate, conteggi: Object.fromEntries(usate.map((k) => [k, Array.isArray(raw[k]) ? raw[k].length : 1])), mio: io ? { username: io.username, followers: io.followers_count } : null };
}
