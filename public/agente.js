// Pulsante dell'assistente da mettere nel sito di un'attività:
// <script src="https://IL-TUO-SITO/agente.js" data-agente="nome-nel-link" async></script>
// Facoltativi: data-testo="Chiedi a noi" e data-colore="#2E7D32".
(function () {
  var s = document.currentScript;
  if (!s) return;
  var slug = (s.getAttribute("data-agente") || "").toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) return;
  var base = new URL(s.src).origin;
  var color = s.getAttribute("data-colore") || "#1A1A1A";
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) color = "#1A1A1A";
  var label = (s.getAttribute("data-testo") || "Chiedi a noi").slice(0, 30);
  var open = false, frame = null;
  var b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.setAttribute("aria-expanded", "false");
  b.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483000;border:0;border-radius:999px;padding:12px 18px;font:600 15px system-ui,-apple-system,sans-serif;color:#fff;background:" + color + ";box-shadow:0 6px 24px rgba(0,0,0,.25);cursor:pointer";
  b.addEventListener("click", function () {
    open = !open;
    if (!frame) {
      frame = document.createElement("iframe");
      frame.title = "Assistente";
      frame.src = base + "/agente/?a=" + slug + "&embed=1";
      frame.style.cssText = "position:fixed;right:16px;bottom:72px;z-index:2147483000;width:min(380px,calc(100vw - 32px));height:min(560px,calc(100vh - 100px));border:0;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.35);background:#16180F";
      document.body.appendChild(frame);
    }
    frame.style.display = open ? "block" : "none";
    b.textContent = open ? "Chiudi" : label;
    b.setAttribute("aria-expanded", open ? "true" : "false");
  });
  function add() { document.body.appendChild(b); }
  if (document.body) add(); else document.addEventListener("DOMContentLoaded", add);
})();
