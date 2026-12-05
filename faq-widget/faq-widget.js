/*
 * Raiden Labs FAQ widget \u2014 a small, dependency-free customer-service chat for any website.
 * Answers from the site owner's own question/answer list. No AI API, no tracking, no cookies, no network calls.
 *
 * Usage (on the client's site):
 *   <script>
 *     window.FAQ_WIDGET = {
 *       title: "Questions?", lang: "ar", dir: "rtl", color: "#1F4E79",
 *       greeting: "Hi! Ask me about prices, hours or delivery.",
 *       fallback: "I don't have an answer to that yet.",
 *       contactLabel: "Contact us", contactUrl: "https://wa.me/0000000000",
 *       placeholder: "Type your question\u2026", send: "Send",
 *       faqs: [ { q: "What are your hours?", keywords: ["hours","open","time"], a: "Sun\u2013Thu, 9:00\u201317:00." } ]
 *     };
 *   </script>
 *   <script src="faq-widget.js" defer></script>
 */
(function () {
  "use strict";
  var C = window.FAQ_WIDGET || {};
  var faqs = Array.isArray(C.faqs) ? C.faqs : [];
  var color = C.color || "#1F4E79";
  var dir = C.dir || "ltr";

  // Normalise text for matching: lower case, strip Arabic diacritics/tatweel, unify alef/ya/ta marbuta, drop punctuation.
  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0640]/g, "")
      .replace(/[\u0622\u0623\u0625]/g, "\u0627")
      .replace(/\u0649/g, "\u064A")
      .replace(/\u0629/g, "\u0647")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  function words(s) { return norm(s).split(" ").filter(function (w) { return w.length > 1; }); }

  // Score each FAQ: keyword hits count 3, shared words with the question count 1.
  function best(query) {
    var qn = norm(query), qw = words(query), top = null, topScore = 0;
    faqs.forEach(function (f) {
      var score = 0;
      (f.keywords || []).forEach(function (k) {
        var kn = norm(k); if (!kn) return;
        // Short keywords (3 letters or fewer, e.g. "\u0643\u0645") must match a whole word; longer ones may match inside a word.
        var hit = kn.length <= 3 ? qw.indexOf(kn) !== -1 : qn.indexOf(kn) !== -1;
        if (hit) score += 3;
      });
      var fw = words(f.q);
      qw.forEach(function (w) { if (fw.indexOf(w) !== -1) score += 1; });
      if (score > topScore) { topScore = score; top = f; }
    });
    return topScore >= 2 ? top : null;
  }
  // Exposed for tests.
  window.__faqWidgetMatch = best;

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }

  function mount() {
    var css = "" +
      ".fqw-btn{position:fixed;bottom:20px;" + (dir === "rtl" ? "left" : "right") + ":20px;z-index:2147483000;background:" + color + ";color:#fff;border:0;border-radius:28px;padding:14px 20px;font:600 15px system-ui,Segoe UI,Tahoma,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.25);cursor:pointer}" +
      ".fqw-box{position:fixed;bottom:84px;" + (dir === "rtl" ? "left" : "right") + ":20px;z-index:2147483000;width:min(360px,calc(100vw - 40px));height:min(480px,calc(100vh - 120px));background:#fff;color:#111;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.25);display:none;flex-direction:column;overflow:hidden;font:14px/1.5 system-ui,Segoe UI,Tahoma,sans-serif}" +
      ".fqw-box.open{display:flex}.fqw-h{background:" + color + ";color:#fff;padding:12px 14px;font-weight:700;display:flex;justify-content:space-between;align-items:center}" +
      ".fqw-x{background:none;border:0;color:#fff;font-size:20px;cursor:pointer}.fqw-log{flex:1;overflow:auto;padding:12px;background:#f6f7f9}" +
      ".fqw-m{max-width:85%;margin:6px 0;padding:8px 11px;border-radius:12px;white-space:pre-wrap;word-wrap:break-word}.fqw-bot{background:#fff;border:1px solid #e3e6ea}.fqw-me{background:" + color + ";color:#fff;margin-inline-start:auto}" +
      ".fqw-sug{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.fqw-sug button{border:1px solid " + color + ";color:" + color + ";background:#fff;border-radius:14px;padding:4px 10px;cursor:pointer;font:inherit}" +
      ".fqw-f{display:flex;border-top:1px solid #e3e6ea}.fqw-f input{flex:1;border:0;padding:12px;font:inherit;outline:none}.fqw-f button{border:0;background:" + color + ";color:#fff;padding:0 16px;cursor:pointer;font:inherit}" +
      ".fqw-c{display:inline-block;margin-top:4px;color:" + color + ";font-weight:600}";
    document.head.appendChild(el("style", null, css));

    var btn = el("button", { "class": "fqw-btn", type: "button", "aria-expanded": "false" }, C.title || "Questions?");
    var box = el("div", { "class": "fqw-box", role: "dialog", "aria-label": C.title || "Questions", dir: dir, lang: C.lang || "en" });
    var head = el("div", { "class": "fqw-h" });
    head.appendChild(el("span", null, C.title || "Questions?"));
    var close = el("button", { "class": "fqw-x", type: "button", "aria-label": "Close" }, "\u00D7");
    head.appendChild(close);
    var log = el("div", { "class": "fqw-log", "aria-live": "polite" });
    var form = el("form", { "class": "fqw-f" });
    var input = el("input", { type: "text", "aria-label": C.placeholder || "Your question", placeholder: C.placeholder || "Type your question\u2026", maxlength: "300" });
    form.appendChild(input);
    form.appendChild(el("button", { type: "submit" }, C.send || "Send"));
    box.appendChild(head); box.appendChild(log); box.appendChild(form);
    document.body.appendChild(btn); document.body.appendChild(box);

    function say(text, who) {
      var m = el("div", { "class": "fqw-m " + (who === "me" ? "fqw-me" : "fqw-bot") }, text);
      log.appendChild(m); log.scrollTop = log.scrollHeight; return m;
    }
    function contact(m) {
      if (!C.contactUrl) return;
      m.appendChild(document.createElement("br"));
      m.appendChild(el("a", { "class": "fqw-c", href: C.contactUrl, target: "_blank", rel: "noopener" }, C.contactLabel || "Contact us"));
    }
    function suggestions() {
      var wrap = el("div", { "class": "fqw-sug" });
      faqs.slice(0, 4).forEach(function (f) {
        var b = el("button", { type: "button" }, f.q);
        b.addEventListener("click", function () { ask(f.q); });
        wrap.appendChild(b);
      });
      log.appendChild(wrap);
    }
    function ask(q) {
      q = String(q || "").trim(); if (!q) return;
      say(q, "me");
      var f = best(q);
      if (f) { say(f.a, "bot"); }
      else { contact(say(C.fallback || "I don't have an answer to that yet.", "bot")); suggestions(); }
    }
    var started = false;
    function toggle(open) {
      box.classList.toggle("open", open); btn.setAttribute("aria-expanded", String(open));
      if (open && !started) { started = true; say(C.greeting || "Hi! How can I help?", "bot"); suggestions(); }
      if (open) input.focus();
    }
    btn.addEventListener("click", function () { toggle(!box.classList.contains("open")); });
    close.addEventListener("click", function () { toggle(false); btn.focus(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && box.classList.contains("open")) { toggle(false); btn.focus(); } });
    form.addEventListener("submit", function (e) { e.preventDefault(); ask(input.value); input.value = ""; });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
