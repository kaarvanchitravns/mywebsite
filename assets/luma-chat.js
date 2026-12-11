/* LUMA AI chat for kaarvan.in. Replies come from Google Gemini via the "KAARVAN Chat Bot" Apps Script;
   leads are emailed and logged to the KAARVAN Leads sheet. Loaded by assets/form.js. */
window.KaarvanLeadConfig = window.KaarvanLeadConfig || {
  endpoint: "https://script.google.com/macros/s/AKfycbx1XIdDdbyDw0inrh7yayvONNZdHYewZ4CUTYJW3tmz8Oc8465QxMyEIV2okRpc3BQqRg/exec",
  color: "#07237F"
};
(function () {
  if (window.__kaarvanLeadLoaded) return;
  window.__kaarvanLeadLoaded = true;

  var cfg = window.KaarvanLeadConfig || {};
  var COLOR = cfg.color || "#0b5ed7";
  var ENDPOINT = cfg.endpoint || "";
  var BRAND = cfg.brand || "KAARVAN";
  var WHATSAPP = cfg.whatsapp || "918808288990";
  var GREETING = cfg.greeting || "Namaste! 🙏 I'm the " + BRAND + " assistant. Ask me anything about FASTag, AIS-140 GPS, Safar Khata or toll costs. Hindi ya English, jo aapko aasaan lage.";
  var CHIPS = cfg.chips || ["FASTag for my trucks", "AIS-140 GPS fitting", "What is Safar Khata?", "Become a partner"];
  var MAX_MSGS = 40;

  // Keep the chat across page navigation within the same tab.
  var store = window.sessionStorage;
  var sid = store.getItem("kv_sid") || (Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
  store.setItem("kv_sid", sid);
  var history = [];
  try { history = JSON.parse(store.getItem("kv_hist") || "[]"); } catch (e) { history = []; }
  var busy = false;

  // ---------- styles ----------
  var css = "" +
    "#kv-btn{position:fixed;right:20px;bottom:20px;z-index:99999;width:58px;height:58px;border-radius:50%;border:0;background:" + COLOR + ";color:#fff;font-size:26px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.25)}" +
    "#kv-box{position:fixed;right:20px;bottom:90px;z-index:99999;width:350px;max-width:calc(100vw - 24px);height:500px;max-height:calc(100vh - 110px);background:#fff;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.25);display:none;flex-direction:column;overflow:hidden;font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#222}" +
    "#kv-box.kv-open{display:flex}" +
    "#kv-head{background:" + COLOR + ";color:#fff;padding:12px 14px;font-weight:600;display:flex;justify-content:space-between;align-items:center}" +
    "#kv-head button{background:none;border:0;color:#fff;font-size:20px;cursor:pointer}" +
    "#kv-log{flex:1;overflow-y:auto;padding:12px;background:#f5f7fa}" +
    ".kv-m{max-width:85%;padding:8px 11px;border-radius:12px;margin:6px 0;white-space:pre-wrap;word-wrap:break-word}" +
    ".kv-bot{background:#fff;border:1px solid #e3e6ea}" +
    ".kv-me{background:" + COLOR + ";color:#fff;margin-left:auto}" +
    ".kv-typing{color:#888;font-style:italic}" +
    "#kv-opts{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px 0}" +
    "#kv-opts button{border:1px solid " + COLOR + ";background:#fff;color:" + COLOR + ";border-radius:16px;padding:5px 10px;cursor:pointer;font:inherit;font-size:13px}" +
    "#kv-form{display:flex;gap:6px;padding:10px 12px;border-top:1px solid #eee}" +
    "#kv-form input{flex:1;min-width:0;padding:9px 10px;border:1px solid #ccd;border-radius:8px;font:inherit}" +
    "#kv-form button{border:0;background:" + COLOR + ";color:#fff;border-radius:8px;padding:0 14px;cursor:pointer;font:inherit}" +
    "#kv-form button:disabled{opacity:.5}" +
    "#kv-foot{font-size:11px;color:#888;text-align:center;padding:0 10px 8px}" +
    "#kv-foot a{color:#888}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  // ---------- DOM ----------
  var btn = el("button", { id: "kv-btn", "aria-label": "Chat with " + BRAND, type: "button" }, "💬");
  var box = el("div", { id: "kv-box", role: "dialog", "aria-label": BRAND + " chat" });
  var head = el("div", { id: "kv-head" }, BRAND + " Assistant");
  var close = el("button", { "aria-label": "Close chat", type: "button" }, "×");
  head.appendChild(close);
  var log = el("div", { id: "kv-log", "aria-live": "polite" });
  var opts = el("div", { id: "kv-opts" });
  var form = el("form", { id: "kv-form" });
  var input = el("input", { type: "text", placeholder: "Type your message…", "aria-label": "Your message", maxlength: "500" });
  var send = el("button", { type: "submit" }, "Send");
  form.appendChild(input); form.appendChild(send);
  var foot = el("div", { id: "kv-foot" });
  foot.appendChild(document.createTextNode("AI assistant · details used only to contact you · "));
  foot.appendChild(el("a", { href: "https://wa.me/" + WHATSAPP, target: "_blank", rel: "noopener" }, "WhatsApp us"));
  // LUMA mode: if kaarvan.in's existing LUMA panel is on the page, run the chat
  // inside it (its avatar, header and greeting stay; WhatsApp button stays as fallback).
  var luma = document.querySelector(cfg.mount || ".luma__panel");
  var lumaBody = luma && luma.querySelector(".luma__body");
  var started = false;
  form.onsubmit = function (e) { e.preventDefault(); sendMsg(input.value); };

  if (luma && lumaBody) {
    // Drop LUMA's old "Message us on WhatsApp..." greeting line; the WhatsApp button below stays.
    [].forEach.call(lumaBody.querySelectorAll(".luma__msg"), function (p) { if (/WhatsApp/i.test(p.textContent)) p.parentNode.removeChild(p); });
    var lc = document.createElement("style");
    lc.textContent = ".luma__panel{display:flex;flex-direction:column;max-height:min(560px,calc(100vh - 120px))}" +
      ".luma__body{overflow-y:auto;flex:1 1 auto;min-height:120px}" +
      ".luma__body .kv-m{font-size:14px}.luma__cta,.luma__alt{flex:none}" +
      "#kv-opts,#kv-form{flex:none}#kv-form{border-top:0;padding:8px 14px}#kv-opts{padding:6px 14px 0}";
    document.head.appendChild(lc);
    log = lumaBody; // LUMA's own greeting bubbles stay at the top
    lumaBody.parentNode.insertBefore(opts, lumaBody.nextSibling);
    lumaBody.parentNode.insertBefore(form, opts.nextSibling);
    var alt = luma.querySelector(".luma__alt"); if (alt) alt.style.display = "none";
    started = true; render(true);
    var tog = document.getElementById("luma-open");
    if (tog) tog.addEventListener("change", function () { if (tog.checked) setTimeout(function () { input.focus(); log.scrollTop = log.scrollHeight; }, 50); });
  } else {
    [head, log, opts, form, foot].forEach(function (n) { box.appendChild(n); });
    document.body.appendChild(btn); document.body.appendChild(box);
    btn.onclick = function () {
      box.classList.toggle("kv-open");
      if (!started) { started = true; render(false); }
      if (box.classList.contains("kv-open")) setTimeout(function () { input.focus(); }, 50);
    };
    close.onclick = function () { box.classList.remove("kv-open"); };
  }

  function render(hasOwnGreeting) {
    if (!hasOwnGreeting) bubble("bot", GREETING);
    history.forEach(function (m) { bubble(m.role === "user" ? "me" : "bot", m.text); });
    if (!history.length) CHIPS.forEach(function (c) {
      var b = el("button", { type: "button" }, c);
      b.onclick = function () { sendMsg(c); };
      opts.appendChild(b);
    });
  }

  function sendMsg(raw) {
    var text = String(raw || "").trim().slice(0, 500);
    if (!text || busy) return;
    opts.innerHTML = ""; input.value = "";
    bubble("me", text);
    push("user", text);
    if (!ENDPOINT) { bubble("bot", "Chat is not connected yet. Please WhatsApp us."); return; }
    setBusy(true);
    var typing = bubble("bot", "typing…"); typing.classList.add("kv-typing");
    // text/plain keeps this a "simple" request, so Apps Script needs no CORS preflight.
    fetch(ENDPOINT, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ sid: sid, page: location.href, messages: history })
    })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var reply = (d && d.reply) || fallback();
        typing.remove(); bubble("bot", reply); push("model", reply);
      })
      .catch(function () { typing.remove(); bubble("bot", fallback()); })
      .then(function () { setBusy(false); input.focus(); });
  }

  function fallback() { return "Sorry, I couldn't connect just now. Please try again, or WhatsApp us at +" + WHATSAPP + "."; }
  function push(role, text) {
    history.push({ role: role, text: text });
    if (history.length > MAX_MSGS) history = history.slice(-MAX_MSGS);
    store.setItem("kv_hist", JSON.stringify(history));
  }
  function setBusy(b) { busy = b; send.disabled = b; }
  function bubble(who, t) {
    var cls = (lumaBody && who === "bot") ? "luma__msg" : "kv-m kv-" + who; // bot replies reuse LUMA's bubble style
    var n = el(lumaBody && who === "bot" ? "p" : "div", { class: cls }, t);
    log.appendChild(n); log.scrollTop = log.scrollHeight; return n;
  }
  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text; // textContent only: no HTML injection
    return n;
  }
})();
