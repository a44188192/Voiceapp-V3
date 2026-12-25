/* VoiceClone Studio: phone web app (feed, create, profiles, challenges, safety). */
(function () {
  "use strict";
  const C = window.APP_CONFIG || {};
  const APP = C.APP_NAME || "VoiceClone Studio";
  const DB = window.DB;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const view = $("#view"), topbar = $("#topbar");

  // ------------------------------------------------------------------ constants
  const GENRES = ["Pop", "Rap / Hip-hop", "Romantic", "Jazz", "Rock", "R&B / Soul", "Lo-fi", "EDM / Dance", "Country", "Sufi", "Desi pop"];
  const LANGS = { English: ["en", 1], Spanish: ["es", 1], French: ["fr", 1], German: ["de", 1], Portuguese: ["pt", 1], Italian: ["it", 1],
    Japanese: ["ja", 1], Korean: ["ko", 1], Chinese: ["zh", 1], Hindi: ["hi", 0], Urdu: ["ur", 0], Punjabi: ["pa", 0], Arabic: ["ar", 0],
    Turkish: ["tr", 0], Bengali: ["bn", 0], Russian: ["ru", 0], Indonesian: ["id", 0] };
  const ROMAN_OK = ["Urdu", "Hindi", "Punjabi", "Arabic", "Bengali"];
  const DESI = ["Urdu", "Hindi", "Punjabi"];
  const OCCASIONS = [["custom", "🎵 Custom"], ["birthday", "🎂 Birthday"], ["wedding", "💍 Wedding"], ["anniversary", "💑 Anniversary"]];
  const DEFAULT_GENRE = { birthday: "Pop", wedding: "Desi pop", anniversary: "Romantic", custom: "Pop" };
  const WEDDING_EVENTS = {
    "Mehndi / Dholki": "festive mehndi celebration, dholki, dhol, tabla, hand claps, joyful group chorus",
    "Baraat": "energetic baraat, loud dhol, brass band, celebratory dance beat",
    "Nikah / Ceremony": "graceful, elegant, gentle strings, blessing-like warm melody",
    "Walima / Reception": "elegant reception, romantic, upbeat, celebratory",
    "First dance": "slow romantic first dance ballad, soft piano, strings",
    "General wedding": "joyful wedding celebration, festive, romantic",
  };
  const TONES = {
    birthday: { "Fun & upbeat": "happy birthday party vibe, celebratory, hand claps, bright and fun", "Heartfelt": "warm heartfelt birthday tribute, emotional, gentle" },
    anniversary: { "Romantic": "romantic anniversary love song, tender, warm", "Fun & upbeat": "upbeat happy love song, celebratory" },
    wedding: { "Festive": "", "Romantic": "romantic", "Funny": "playful and funny" },
  };
  const RELATIONS = ["friend", "best friend", "mother", "father", "sister", "brother", "wife", "husband", "son", "daughter", "cousin", "colleague", "partner"];
  const REPORT_REASONS = [["voice_without_consent", "Uses someone's voice without permission"], ["harassment", "Bullying or harassment"],
    ["hate", "Hate speech"], ["sexual", "Sexual content"], ["violence", "Violence or threats"], ["minor_safety", "A child may be at risk"],
    ["spam", "Spam"], ["scam", "Scam or fake tip link"], ["other", "Something else"]];
  const JOB_STEPS = [["Waiting", "Waiting for the song engine"], ["Compos", "Composing the music"], ["Separat", "Separating the vocals"],
    ["Singing", "Singing it in your voice"], ["Mix", "Mixing and polishing"], ["video", "Making your share video"]];
  // which step a worker message belongs to (several messages can belong to one step)
  const STEP_WORDS = [["waiting"], ["compos", "getting your voice", "loading your", "checking every line", "skipped", "starting"],
    ["separat"], ["singing"], ["mix", "polish"], ["video", "publish"]];
  const stepOf = (msg) => { const m = (msg || "").toLowerCase(); const i = STEP_WORDS.findIndex((ws) => ws.some((w) => m.includes(w))); return i < 0 ? 1 : i; };

  // ------------------------------------------------------------------ helpers
  const me = () => DB.me();
  const initials = (n) => (n || "?").trim().slice(0, 1);
  const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1).replace(".0", "") + "K" : String(n || 0));
  const theme = (o) => `th-${["birthday", "wedding", "anniversary", "custom", "festive"].includes(o) ? o : (OCCS.find((x) => x.slug === o)?.theme || "custom")}`;
  const isUrdu = (t) => /[\u0600-\u06FF]/.test(t || "");
  const songUrl = (id) => `${location.origin}${location.pathname}#/s/${id}`;
  function ago(d) {
    const s = (Date.now() - new Date(d)) / 1000;
    if (s < 60) return "now"; if (s < 3600) return Math.floor(s / 60) + "m"; if (s < 86400) return Math.floor(s / 3600) + "h";
    if (s < 604800) return Math.floor(s / 86400) + "d"; return new Date(d).toLocaleDateString();
  }
  let toastT;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2600); }
  function setTop(title, { back = false, right = "" } = {}) {
    topbar.innerHTML = title === null ? "" :
      `${back ? '<button class="back" aria-label="Back" data-back>←</button>' : ""}<h1>${esc(title)}</h1>${right}`;
    const b = $("[data-back]", topbar);
    if (b) b.onclick = () => (history.length > 1 ? history.back() : (location.hash = "#/"));
  }
  function setTab(name) { $$("#tabbar a").forEach((a) => a.classList.toggle("on", a.dataset.tab === name)); }
  function requireLogin() {
    if (me()) return true;
    location.hash = "#/login?next=" + encodeURIComponent(location.hash || "#/");
    return false;
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = label || "Please wait…"; }
    else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
  }
  const qs = () => new URLSearchParams((location.hash.split("?")[1]) || "");
  const SKEL = {
    page: () => `<div class="page"><div class="sk sk-line" style="width:40%"></div><div class="sk sk-card"></div><div class="sk sk-card" style="height:90px"></div><div class="sk sk-card" style="height:160px"></div></div>`,
    list: (n = 5) => Array.from({ length: n }, () => `<div class="sk" style="height:64px;margin-bottom:8px;border-radius:14px"></div>`).join(""),
    grid: (n = 6) => `<div class="sk-grid">${Array.from({ length: n }, () => '<div class="sk"></div>').join("")}</div>`,
  };
  const occTheme = (slug) => (["birthday", "wedding", "anniversary", "custom", "festive"].includes(slug) ? slug : (occOf(slug)?.theme || "custom"));
  // cover picture for a song: the worker's thumbnail, else the background it used, else the occasion's look
  const coverStyle = (s) => {
    if (s.thumb_path && DB.mediaUrl(s.thumb_path)) return `background-image:url('${esc(DB.mediaUrl(s.thumb_path))}')`;
    if (s.bg_url) return `background-image:url('${esc(s.bg_url)}')`;
    const id = s.background && window.BG && BG.PRESETS[s.background] ? s.background : window.BG ? BG.forTheme(occTheme(s.occasion)) : "";
    return id ? `background-image:url('${BG.thumb(id)}')` : "";
  };
  const haptic = (ms = 10) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (_) {} };

  // ------------------------------------------------------------------ regions, occasions and festivals
  const REGIONS = [["AF", "Afghanistan"], ["DZ", "Algeria"], ["AR", "Argentina"], ["AU", "Australia"], ["AZ", "Azerbaijan"], ["BH", "Bahrain"],
    ["BD", "Bangladesh"], ["BE", "Belgium"], ["BR", "Brazil"], ["CA", "Canada"], ["CN", "China"], ["CO", "Colombia"], ["EG", "Egypt"],
    ["FJ", "Fiji"], ["FR", "France"], ["DE", "Germany"], ["HK", "Hong Kong"], ["IN", "India"], ["ID", "Indonesia"], ["IR", "Iran"],
    ["IQ", "Iraq"], ["IE", "Ireland"], ["IT", "Italy"], ["JP", "Japan"], ["JO", "Jordan"], ["KZ", "Kazakhstan"], ["KE", "Kenya"],
    ["KW", "Kuwait"], ["LB", "Lebanon"], ["MY", "Malaysia"], ["MV", "Maldives"], ["MU", "Mauritius"], ["MX", "Mexico"], ["MA", "Morocco"],
    ["NP", "Nepal"], ["NL", "Netherlands"], ["NZ", "New Zealand"], ["NG", "Nigeria"], ["NO", "Norway"], ["OM", "Oman"], ["PK", "Pakistan"],
    ["PS", "Palestine"], ["PH", "Philippines"], ["QA", "Qatar"], ["SA", "Saudi Arabia"], ["SN", "Senegal"], ["SG", "Singapore"],
    ["ZA", "South Africa"], ["KR", "South Korea"], ["ES", "Spain"], ["LK", "Sri Lanka"], ["SE", "Sweden"], ["TW", "Taiwan"],
    ["TJ", "Tajikistan"], ["TH", "Thailand"], ["TT", "Trinidad and Tobago"], ["TR", "Turkey"], ["AE", "United Arab Emirates"],
    ["GB", "United Kingdom"], ["US", "United States"], ["UZ", "Uzbekistan"], ["VN", "Vietnam"], ["YE", "Yemen"]];
  const TZ_REGION = { "Asia/Karachi": "PK", "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Asia/Dhaka": "BD", "Asia/Kathmandu": "NP",
    "Asia/Colombo": "LK", "Asia/Dubai": "AE", "Asia/Riyadh": "SA", "Asia/Qatar": "QA", "Asia/Kuwait": "KW", "Asia/Bahrain": "BH",
    "Asia/Muscat": "OM", "Asia/Tehran": "IR", "Asia/Kabul": "AF", "Asia/Baghdad": "IQ", "Asia/Amman": "JO", "Asia/Beirut": "LB",
    "Asia/Jakarta": "ID", "Asia/Kuala_Lumpur": "MY", "Asia/Singapore": "SG", "Asia/Shanghai": "CN", "Asia/Hong_Kong": "HK",
    "Asia/Taipei": "TW", "Asia/Seoul": "KR", "Asia/Tokyo": "JP", "Asia/Manila": "PH", "Asia/Bangkok": "TH", "Asia/Ho_Chi_Minh": "VN",
    "Asia/Tashkent": "UZ", "Asia/Baku": "AZ", "Asia/Almaty": "KZ", "Asia/Dushanbe": "TJ", "Europe/London": "GB", "Europe/Dublin": "IE",
    "Europe/Paris": "FR", "Europe/Berlin": "DE", "Europe/Amsterdam": "NL", "Europe/Brussels": "BE", "Europe/Stockholm": "SE",
    "Europe/Oslo": "NO", "Europe/Madrid": "ES", "Europe/Rome": "IT", "Europe/Istanbul": "TR", "Africa/Cairo": "EG",
    "Africa/Casablanca": "MA", "Africa/Algiers": "DZ", "Africa/Lagos": "NG", "Africa/Nairobi": "KE", "Africa/Johannesburg": "ZA",
    "Africa/Dakar": "SN", "Indian/Maldives": "MV", "Indian/Mauritius": "MU", "Pacific/Fiji": "FJ", "Pacific/Auckland": "NZ",
    "America/Toronto": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA", "America/Mexico_City": "MX",
    "America/Sao_Paulo": "BR", "America/Argentina/Buenos_Aires": "AR", "America/Bogota": "CO", "America/Port_of_Spain": "TT" };
  // best guess from the phone's time zone, then its language settings (people can change it in Edit profile)
  function guessRegion() {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (TZ_REGION[tz]) return TZ_REGION[tz];
      if (/^Australia\//.test(tz)) return "AU";
      if (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Indiana|Boise)/.test(tz) || tz === "Pacific/Honolulu") return "US";
    } catch (_) {}
    const r = (navigator.languages || [navigator.language]).map((l) => (l || "").split("-")[1]).find((x) => x && /^[A-Za-z]{2}$/.test(x));
    return r ? r.toUpperCase() : "";
  }
  const regionName = (c) => (REGIONS.find(([k]) => k === c) || [c, c])[1];
  let REGION = "", OCCS = [], ctxFor = undefined;
  async function ensureContext(force) {
    const who = me() ? me().id : null;
    if (!force && who === ctxFor && OCCS.length) return;
    ctxFor = who;
    const [occs, mine] = await Promise.all([DB.occasions().catch(() => []), DB.myRegion().catch(() => null)]);
    OCCS = occs; REGION = mine || guessRegion();
  }
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const inRegion = (regions) => !regions || !regions.length || !REGION || regions.includes(REGION);
  const inSeason = (o) => (!o.starts_on || o.starts_on <= todayISO()) && (!o.ends_on || o.ends_on >= todayISO());
  const occOf = (slug) => OCCS.find((o) => o.slug === slug);
  const isFestival = (slug) => occOf(slug)?.kind === "festival";
  // the occasion buttons on Create: personal ones, festivals in season where you are, then year-round ones
  function occasionChoices() {
    const act = OCCS.filter((o) => o.active);
    return [...act.filter((o) => o.kind === "personal"),
      ...act.filter((o) => o.kind === "festival" && (o.starts_on || o.ends_on) && inSeason(o) && inRegion(o.regions)),
      ...act.filter((o) => o.kind === "festival" && !o.starts_on && !o.ends_on && inRegion(o.regions))];
  }
  const fmtDay = (d) => (d ? new Date(d + (d.length === 10 ? "T12:00:00Z" : "")).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "");
  const liveChallenge = (c) => c.active !== false && new Date(c.starts_at) <= new Date() && (!c.ends_at || new Date(c.ends_at) > new Date());
  const soonChallenge = (c) => c.active !== false && new Date(c.starts_at) > new Date();



  // ------------------------------------------------------------------ Pro payments
  const PAY = C.PAYMENTS || {};
  const PRICE = PAY.price_text || "";
  const payReady = () => DB.demo || (PAY.provider === "paddle" && PAY.paddle_client_token && PAY.paddle_price_id)
    || (PAY.provider === "lemonsqueezy" && PAY.lemonsqueezy_checkout_url);
  function loadScript(src) {
    return new Promise((ok, bad) => {
      if ([...document.scripts].some((x) => x.src === src)) return ok();
      const t = document.createElement("script"); t.src = src; t.onload = ok; t.onerror = () => bad(new Error("Couldn't load the payment page. Check your connection."));
      document.head.appendChild(t);
    });
  }
  let paddleReady = false;
  async function startCheckout() {
    const u = me();
    if (!u) return requireLogin();
    if (DB.demo) { await DB.demoUpgrade(); location.hash = "#/pro?paid=1"; return; }
    if (PAY.provider === "paddle") {
      await loadScript("https://cdn.paddle.com/paddle/v2/paddle.js");
      if (!paddleReady) {
        if (PAY.paddle_env === "sandbox") window.Paddle.Environment.set("sandbox");
        window.Paddle.Initialize({ token: PAY.paddle_client_token,
          eventCallback: (ev) => { if (ev && ev.name === "checkout.completed") { window.Paddle.Checkout.close(); location.hash = "#/pro?paid=1"; } } });
        paddleReady = true;
      }
      window.Paddle.Checkout.open({
        items: [{ priceId: PAY.paddle_price_id, quantity: 1 }],
        ...(u.email ? { customer: { email: u.email } } : {}),
        customData: { user_id: u.id },               // links the payment to this account
        settings: { displayMode: "overlay", theme: "dark", allowLogout: false },
      });
      return;
    }
    if (PAY.provider === "lemonsqueezy") {
      const url = new URL(PAY.lemonsqueezy_checkout_url);
      if (u.email) url.searchParams.set("checkout[email]", u.email);
      url.searchParams.set("checkout[custom][user_id]", u.id);
      location.href = url.toString();
      return;
    }
    throw new Error("Payments aren't set up yet.");
  }

  // ------------------------------------------------------------------ inbox badge (live)
  let stopNotes = null, notesFor = null;
  async function refreshBadge() {
    const n = me() ? await DB.unreadCount().catch(() => 0) : 0;
    const b = $("#tabbar [data-badge]");
    if (b) { b.textContent = n > 99 ? "99+" : String(n); b.hidden = !n; }
  }
  function watchInbox() {
    const id = me() ? me().id : null;
    if (id === notesFor) return;
    if (stopNotes) { stopNotes(); stopNotes = null; }
    notesFor = id;
    if (!id) return refreshBadge();
    stopNotes = DB.watchNotifications(() => { refreshBadge(); });
    refreshBadge();
  }

  // ------------------------------------------------------------------ sheets (bottom panels)
  function openSheet(title, bodyHTML, footHTML = "") {
    closeSheet();
    const root = $("#sheet-root");
    root.innerHTML = `<div class="overlay" data-close><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header><button data-close aria-label="Close">×</button><b>${esc(title)}</b><span style="width:36px"></span></header>
      <div class="body">${bodyHTML}</div>${footHTML ? `<footer>${footHTML}</footer>` : ""}</div></div>`;
    const ov = $(".overlay", root);
    ov.addEventListener("click", (e) => { if (e.target.hasAttribute("data-close")) closeSheet(); });
    return $(".sheet", root);
  }
  function closeSheet() { $("#sheet-root").innerHTML = ""; }
  function confirmSheet(title, text, okLabel, danger = true) {
    return new Promise((res) => {
      const s = openSheet(title, `<p>${esc(text)}</p>`,
        `<button class="btn ghost block" data-no>Cancel</button><button class="btn ${danger ? "danger" : "primary"} block" data-yes>${esc(okLabel)}</button>`);
      $("[data-no]", s).onclick = () => { closeSheet(); res(false); };
      $("[data-yes]", s).onclick = () => { closeSheet(); res(true); };
    });
  }

  // ------------------------------------------------------------------ sharing, reporting, blocking
  async function shareSong(s) {
    const url = songUrl(s.id);
    const text = `${s.title} 🎵 Made with ${APP}`;
    try {
      if (navigator.share) { await navigator.share({ title: s.title, text, url }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(url); toast("Link copied"); }
    catch { openSheet("Share", `<p class="small muted">Copy this link:</p><input type="text" value="${esc(url)}" readonly onclick="this.select()">`); }
  }
  function reportSheet(targetType, targetId) {
    if (!requireLogin()) return;
    const s = openSheet("Report", `<p class="small muted">Why are you reporting this? Reports are private.</p>
      ${REPORT_REASONS.filter(([v]) => v !== "scam" || targetType === "user").map(([v, l], i) => `<label class="radio"><input type="radio" name="r" value="${v}" ${i === 0 ? "checked" : ""}>${esc(l)}</label>`).join("")}
      <label class="field" style="margin-top:12px"><span>Details (optional)</span><textarea name="d" maxlength="500" style="min-height:70px"></textarea></label>`,
      `<button class="btn primary block" data-send>Send report</button>`);
    $("[data-send]", s).onclick = async (e) => {
      busy(e.target, true);
      try {
        await DB.report({ target_type: targetType, target_id: targetId, reason: $("input[name=r]:checked", s).value, details: $("textarea", s).value.slice(0, 500) });
        closeSheet(); toast("Thanks. Our moderators will review it.");
      } catch (err) { busy(e.target, false); toast(err.message); }
    };
  }
  // Tips go straight to the creator on an outside site; the app never touches the money.
  function tipSheet(userId, username, tip) {
    const sh = openSheet(`Tip @${username}`, `<div class="bigicon">💝</div>
      <p>Your tip goes <b>straight to @${esc(username)}</b> on ${esc(tip.site)}.</p>
      <ul class="small muted" style="padding-left:18px;line-height:1.6;margin:8px 0">
        <li>${esc(APP)} doesn't receive, hold or refund tips.</li>
        <li>Only tip people you trust. Never send money because someone asked you in a comment or message.</li>
        <li>Check the page shows <b>${esc(new URL(tip.url).hostname.replace(/^www\./, ""))}</b> in the address bar.</li></ul>
      <button class="btn ghost block small" data-rep>🚩 Report a scam or fake link</button>`,
      `<a class="btn primary block" href="${esc(tip.url)}" target="_blank" rel="noopener noreferrer nofollow" data-go>Open ${esc(tip.site)}</a>`);
    $("[data-go]", sh).onclick = () => setTimeout(closeSheet, 300);
    $("[data-rep]", sh).onclick = () => { closeSheet(); reportSheet("user", userId); };
  }
  async function openTip(userId, username) {
    try {
      const tip = await DB.creatorTip(userId);
      if (tip) tipSheet(userId, username, tip); else toast(`@${username} isn't taking tips right now.`);
    } catch (e) { toast(e.message); }
  }

  async function blockUser(userId, username) {
    if (!requireLogin()) return;
    if (!(await confirmSheet(`Block @${username}?`, "They won't see your songs, and you won't see theirs. They won't be told.", "Block"))) return;
    try { await DB.block(userId); toast(`Blocked @${username}`); router(); } catch (e) { toast(e.message); }
  }

  // ------------------------------------------------------------------ comments
  async function openComments(song, onCount) {
    const s = openSheet(`${song.comment_count || 0} comments`, `${SKEL.list(4)}`,
      me() ? `<input type="text" placeholder="Add a kind comment…" maxlength="300" aria-label="Comment"><button class="btn primary small" data-post>Post</button>`
        : `<a class="btn primary block" href="#/login?next=${encodeURIComponent("#/s/" + song.id)}">Sign in to comment</a>`);
    const body = $(".body", s);
    async function load() {
      const list = await DB.comments(song.id);
      body.innerHTML = list.length ? list.map((c) => `<div class="cmt">
          <div class="avatar">${esc(initials(c.profiles?.display_name || c.profiles?.username))}</div>
          <div class="b"><a href="#/u/${esc(c.profiles?.username)}">@${esc(c.profiles?.username)}</a> <span class="small muted">${ago(c.created_at)}</span>
          <div class="${isUrdu(c.body) ? "ur" : ""}">${esc(c.body)}</div></div>
          <button class="x" aria-label="More" data-cm="${c.id}" data-own="${me() && c.user_id === me().id ? 1 : 0}">⋯</button></div>`).join("")
        : `<div class="empty">No comments yet. Be the first!</div>`;
      $("header b", s).textContent = `${list.length} comment${list.length === 1 ? "" : "s"}`;
      onCount && onCount(list.length);
    }
    body.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-cm]"); if (!b) return;
      if (b.dataset.own === "1") {
        if (await confirmSheet("Delete comment?", "This can't be undone.", "Delete")) { await DB.deleteComment(b.dataset.cm); openComments(song, onCount); }
      } else reportSheet("comment", b.dataset.cm);
    });
    const post = $("[data-post]", s);
    if (post) {
      const inp = $("footer input", s);
      const send = async () => {
        const t = inp.value.trim(); if (!t) return;
        busy(post, true, "…");
        try { await DB.postComment(song.id, t); inp.value = ""; await load(); }
        catch (e) { toast(e.message); }
        busy(post, false);
      };
      post.onclick = send;
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
    }
    try { await load(); } catch (e) { body.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  }

  // ------------------------------------------------------------------ feed component
  const ICON = {
    heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.5-9.2C1.2 8.6 3.3 5 6.9 5c2.1 0 3.5 1.1 5.1 3 1.6-1.9 3-3 5.1-3 3.6 0 5.7 3.6 4.4 6.8C19.5 16.4 12 21 12 21z"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M14 5l7 7-7 7M21 12H9a6 6 0 0 0-6 6"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
  };
  let soundOn = false;

  function slideHTML(s, liked) {
    const p = s.profiles || {};
    const mine = me() && me().id === s.user_id;
    const lines = (s.lyrics || "").split("\n").map((l) => l.trim()).filter((l) => l && !/^\[.*\]$/.test(l));
    const poster = s.thumb_path ? DB.mediaUrl(s.thumb_path) : "";
    const bgId = s.background && window.BG && (BG.PRESETS[s.background] || BG.isGen(s.background)) ? s.background : window.BG ? BG.forTheme(occTheme(s.occasion)) : "";
    const media = s.video_path
      ? `<video data-media src="${esc(DB.mediaUrl(s.video_path))}" ${poster ? `poster="${esc(poster)}"` : ""} playsinline loop muted preload="metadata"></video>`
      : `<div class="poster ${theme(s.occasion)}" data-bg="${esc(bgId)}" ${s.bg_url ? `data-bgurl="${esc(s.bg_url)}" data-bgkind="${esc(s.background)}"` : ""} data-lines="${esc(JSON.stringify(lines.slice(0, 40)))}">
           <div class="pt">${esc(s.title)}</div><div class="pl ${isUrdu(s.lyrics) ? "ur" : ""}"><span class="cur">${esc(lines[0] || "")}</span><small style="display:block;opacity:.6;font-size:15px;margin-top:8px">${esc(lines[1] || "")}</small></div></div>
         ${s.audio_path && !DB.demo ? `<audio data-media src="${esc(DB.mediaUrl(s.audio_path))}" loop muted preload="metadata"></audio>` : ""}`;
    return `<section class="slide" data-id="${s.id}">
      ${media}<div class="shade"></div>
      <div class="meta">
        <a class="who" href="#/u/${esc(p.username)}">@${esc(p.username)}${p.is_pro ? '<span class="pro">PRO</span>' : ""}</a>
        <div class="t"><b>${esc(s.title)}</b>${s.subtitle ? ` · ${esc(s.subtitle)}` : ""}</div>
        <div class="tags"><span class="tag">${esc(s.genre)}</span><span class="tag">${esc(s.language)}</span>
          ${s.remix_of ? `<a class="tag" href="#/s/${s.remix_of}">🎤 Remake</a>` : ""}
          ${s.challenge_id ? `<span class="tag ch" data-ch="${s.challenge_id}">🏆 Challenge</span>` : ""}
          ${!s.is_public ? '<span class="tag">🔒 Private</span>' : ""}</div>
        <div class="sound">♪ <span>${esc(s.title)} · @${esc(p.username)} · ${esc(s.genre)} &nbsp;&nbsp;&nbsp; ♪ ${esc(s.title)} · @${esc(p.username)} · ${esc(s.genre)}</span></div>
      </div>
      <div class="playicon"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></div>
      <div class="rail">
        <a class="av" href="#/u/${esc(p.username)}" aria-label="Profile of ${esc(p.username)}"><span class="avatar">${esc(initials(p.display_name || p.username))}</span>
          ${!mine ? `<span class="fplus" data-act="follow" aria-label="Follow">+</span>` : ""}</a>
        <button data-act="like" class="${liked ? "liked" : ""}" aria-label="Like"><span class="ic">${ICON.heart}</span><span data-n="like">${fmt(s.like_count)}</span></button>
        <button data-act="comments" aria-label="Comments"><span class="ic">${ICON.chat}</span><span data-n="cmt">${fmt(s.comment_count)}</span></button>
        <button data-act="share" aria-label="Share"><span class="ic">${ICON.share}</span>Share</button>
        <button data-act="remix" aria-label="Sing this in your voice"><span class="ic">${ICON.mic}</span>Sing it</button>
        <button data-act="more" aria-label="More options"><span class="ic">${ICON.more}</span></button>
        <span class="disc" aria-hidden="true"></span>
      </div>
      <div class="progressbar"><i></i></div>
    </section>`;
  }

  function mountFeed(container, { load, single = false, endText = "You're all caught up 🎉" }) {
    const songs = new Map();
    let offset = 0, loading = false, done = false, current = null;
    container.innerHTML = `<div class="feed" role="feed" aria-label="Songs"></div>`;
    const feed = $(".feed", container);

    // How much of each song was actually heard (pauses and skips don't count), sent when the
    // song leaves the screen or the app is hidden. This is what "For you" learns from.
    const heard = new Map();   // slide element -> { sec, last }
    const flush = (el) => {
      const h = heard.get(el); const m = el && $("[data-media]", el);
      if (!h || h.sec < 1 || !m) return;
      DB.logPlay(el.dataset.id, h.sec, isFinite(m.duration) ? m.duration : 0).catch(() => {});
      h.sec = 0;
    };
    const onHide = () => { if (document.visibilityState === "hidden") heard.forEach((_, el) => flush(el)); };
    document.addEventListener("visibilitychange", onHide);
    onLeave(() => { document.removeEventListener("visibilitychange", onHide); heard.forEach((_, el) => flush(el)); });

    // posters (songs without a video yet) get their live background and moving lyrics while on screen
    const live = new Map();
    const startLive = (slide) => {
      const pst = $(".poster", slide); if (!pst || live.has(slide)) return;
      let stopBg = () => {};
      if (pst.dataset.bgurl) {
        const el = document.createElement(pst.dataset.bgkind === "video" ? "video" : "img");
        el.className = "bgl"; el.src = pst.dataset.bgurl; if (el.tagName === "VIDEO") { el.muted = true; el.loop = true; el.playsInline = true; el.play().catch(() => {}); }
        pst.prepend(el); stopBg = () => el.remove();
      } else if (window.BG && pst.dataset.bg) stopBg = BG.mount(pst, pst.dataset.bg);
      const ls = JSON.parse(pst.dataset.lines || "[]"); let i = 0;
      const tick = ls.length > 1 ? setInterval(() => { i = (i + 1) % ls.length; const pl = $(".pl", pst);
        pl.innerHTML = `<span class="cur">${esc(ls[i])}</span><small style="display:block;opacity:.6;font-size:15px;margin-top:8px">${esc(ls[(i + 1) % ls.length])}</small>`; }, 2600) : 0;
      live.set(slide, () => { stopBg(); clearInterval(tick); });
    };
    const stopLive = (slide) => { const f = live.get(slide); if (f) { f(); live.delete(slide); } };
    onLeave(() => live.forEach((f) => f()));

    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        const m = $("[data-media]", en.target);
        if (!(en.isIntersecting && en.intersectionRatio > 0.6)) { flush(en.target); en.target.classList.remove("playing"); }
        if (en.isIntersecting && en.intersectionRatio > 0.6) startLive(en.target);
        else if (!en.isIntersecting) stopLive(en.target);
        if (en.isIntersecting && en.intersectionRatio > 0.6) {
          current = en.target; en.target.classList.remove("paused"); en.target.classList.add("playing");
          if (m) { m.muted = !soundOn; m.play().catch(() => {}); }
          if (!soundOn && m && !$(".soundhint", en.target)) en.target.insertAdjacentHTML("beforeend", '<div class="soundhint">🔇 Tap for sound</div>');
          const ids = Array.from(songs.keys());
          if (!single && ids.indexOf(en.target.dataset.id) >= ids.length - 3) more();
        } else if (m) { m.pause(); }
      });
    }, { root: feed, threshold: [0, 0.6, 1] });

    async function more() {
      if (loading || done) return;
      loading = true;
      try {
        const rows = await load(offset);
        offset += rows.length;
        if (!rows.length || single) done = true;
        const liked = await DB.likedSet(rows.map((r) => r.id));
        rows.forEach((r) => songs.set(r.id, r));
        feed.insertAdjacentHTML("beforeend", rows.map((r) => slideHTML(r, liked.has(r.id))).join(""));
        $$(".slide:not([data-o])", feed).forEach((el) => { el.dataset.o = 1; io.observe(el);
          const m = $("[data-media]", el);
          if (m) m.addEventListener("timeupdate", () => {
            const i = $(".progressbar i", el); if (m.duration) i.style.width = (100 * m.currentTime / m.duration) + "%";
            const h = heard.get(el) || { sec: 0, last: null }; heard.set(el, h);
            const t = m.currentTime;
            if (h.last != null && t > h.last && t - h.last < 2 && !m.muted) h.sec += t - h.last;   // real listening only
            h.last = t;
          });
          if (m) m.addEventListener("seeking", () => { const h = heard.get(el); if (h) h.last = null; }); });
        if (done && !single) feed.insertAdjacentHTML("beforeend", songs.size ? `<div class="endcard"><div><div class="bigicon">🎶</div>${esc(endText)}<br><br><a class="btn primary" href="#/create">Make a song</a></div></div>`
          : `<div class="endcard"><div><div class="bigicon">🎤</div>No songs here yet.<br><br><a class="btn primary" href="#/create">Make the first one</a></div></div>`);
      } catch (e) { feed.insertAdjacentHTML("beforeend", `<div class="endcard"><div class="err">${esc(e.message)}</div></div>`); }
      loading = false;
    }

    feed.addEventListener("click", async (e) => {
      const slide = e.target.closest(".slide"); if (!slide) return;
      const s = songs.get(slide.dataset.id);
      const act = e.target.closest("[data-act]");
      const ch = e.target.closest("[data-ch]");
      if (ch) { const list = await DB.challenges(); const c = list.find((x) => x.id === ch.dataset.ch); if (c) location.hash = "#/c/" + c.slug; return; }
      if (!act) {
        if (e.target.closest("a")) return;
        const m = $("[data-media]", slide);
        // double tap = like (with a heart where you tapped); single tap = sound on / pause
        const now = Date.now();
        if (slide._lastTap && now - slide._lastTap < 300) {
          clearTimeout(slide._tapT); slide._lastTap = 0;
          const r = slide.getBoundingClientRect();
          slide.insertAdjacentHTML("beforeend", `<div class="burst" style="left:${e.clientX - r.left}px;top:${e.clientY - r.top}px"><svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.5-9.2C1.2 8.6 3.3 5 6.9 5c2.1 0 3.5 1.1 5.1 3 1.6-1.9 3-3 5.1-3 3.6 0 5.7 3.6 4.4 6.8C19.5 16.4 12 21 12 21z"/></svg></div>`);
          setTimeout(() => $(".burst", slide)?.remove(), 950);
          haptic(15);
          const lb = $("[data-act=like]", slide);
          if (lb && !lb.classList.contains("liked")) lb.click();
          return;
        }
        slide._lastTap = now;
        slide._tapT = setTimeout(() => {
          if (!m) return;
          if (!soundOn || m.muted) { soundOn = true; m.muted = false; m.play().catch(() => {}); $$(".soundhint", feed).forEach((x) => x.remove()); slide.classList.remove("paused"); slide.classList.add("playing"); }
          else if (m.paused) { m.play().catch(() => {}); slide.classList.remove("paused"); slide.classList.add("playing"); }
          else { m.pause(); slide.classList.add("paused"); slide.classList.remove("playing"); }
        }, 260);
        return;
      }
      e.preventDefault();
      const kind = act.dataset.act;
      if (kind === "like") {
        if (!requireLogin()) return;
        const on = !act.classList.contains("liked"); if (on) haptic(12);
        act.classList.toggle("liked", on);
        s.like_count += on ? 1 : -1;
        $("[data-n=like]", act).textContent = fmt(s.like_count);
        try { await (on ? DB.like(s.id) : DB.unlike(s.id)); } catch (err) { toast(err.message); }
      } else if (kind === "comments") {
        openComments(s, (n) => { s.comment_count = n; $("[data-n=cmt]", slide).textContent = fmt(n); });
      } else if (kind === "share") {
        shareSong(s);
      } else if (kind === "remix") {
        location.hash = "#/create?remix=" + s.id;
      } else if (kind === "follow") {
        if (!requireLogin()) return;
        try { await DB.follow(s.user_id); act.remove(); toast(`Following @${s.profiles.username}`); } catch (err) { toast(err.message.includes("duplicate") ? "Already following" : err.message); }
      } else if (kind === "more") {
        songMenu(s);
      }
    });

    more();
    return () => { io.disconnect(); $$("[data-media]", feed).forEach((m) => m.pause()); };
  }

  function songMenu(s) {
    const mine = me() && me().id === s.user_id;
    const items = [["copy", "🔗 Copy link"]];
    if (s.video_path) items.push(["dlv", "⬇️ Download video"]);
    if (s.audio_path && !DB.demo) items.push(["dla", "⬇️ Download song (MP3)"]);
    if (mine) items.push(["vis", s.is_public ? "🔒 Make private" : "🌍 Make public"], ["del", "🗑️ Delete song"]);
    else items.push(["tip", `💝 Tip @${s.profiles?.username}`], ["rep", "🚩 Report song"], ["blk", `🚫 Block @${s.profiles?.username}`]);
    const sh = openSheet("Options", `<div class="menu">${items.map(([k, l]) => `<button data-k="${k}" class="${["del", "rep", "blk"].includes(k) ? "danger" : ""}">${l}</button>`).join("")}</div>`);
    $(".menu", sh).onclick = async (e) => {
      const k = e.target.closest("[data-k]")?.dataset.k; if (!k) return;
      closeSheet();
      if (k === "copy") { try { await navigator.clipboard.writeText(songUrl(s.id)); toast("Link copied"); } catch { shareSong(s); } }
      if (k === "dlv") window.open(DB.mediaUrl(s.video_path), "_blank");
      if (k === "dla") window.open(DB.mediaUrl(s.audio_path), "_blank");
      if (k === "rep") reportSheet("song", s.id);
      if (k === "tip") openTip(s.user_id, s.profiles?.username);
      if (k === "blk") blockUser(s.user_id, s.profiles?.username);
      if (k === "vis") { try { await DB.setSongPublic(s.id, !s.is_public); s.is_public = !s.is_public; toast(s.is_public ? "Song is public" : "Song is private"); } catch (err) { toast(err.message); } }
      if (k === "del" && (await confirmSheet("Delete this song?", "It will be removed for everyone. This can't be undone.", "Delete"))) {
        try { await DB.deleteSong(s.id); toast("Song deleted"); location.hash = "#/me"; } catch (err) { toast(err.message); }
      }
    };
  }

  // ------------------------------------------------------------------ pages
  let homeState = { tab: "foryou", lang: "" };
  async function home() {
    setTop(null); setTab("home"); view.classList.add("full");
    view.innerHTML = `<div class="feedwrap"><div class="feedtabs"><div class="ft">
      ${[["following", "Following"], ["foryou", "For you"], ["latest", "Latest"]].map(([k, l]) => `<button data-t="${k}" class="${homeState.tab === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <select aria-label="Language"><option value="">🌍 All</option>${Object.keys(LANGS).map((l) => `<option ${homeState.lang === l ? "selected" : ""}>${l}</option>`).join("")}</select>
      </div><div class="feedhost" style="height:100%"></div></div>`;
    let stop = null;
    const start = () => {
      if (stop) stop();
      if (homeState.tab === "following" && !me()) {
        $(".feedhost", view).innerHTML = `<div class="endcard"><div><div class="bigicon">👥</div>Sign in to see songs from people you follow.<br><br><a class="btn primary" href="#/login?next=%23%2F">Sign in</a></div></div>`;
        return;
      }
      stop = mountFeed($(".feedhost", view), { load: (o) => DB.feed({ tab: homeState.tab, lang: homeState.lang, offset: o }) });
    };
    $$(".feedtabs button", view).forEach((b) => b.onclick = () => { homeState.tab = b.dataset.t; $$(".feedtabs button", view).forEach((x) => x.classList.toggle("on", x === b)); start(); });
    $(".feedtabs select", view).onchange = (e) => { homeState.lang = e.target.value; start(); };
    start();
    onLeave(() => stop && stop());
  }

  async function songPage(id) {
    setTab("home"); view.classList.add("full"); setTop(null);
    const s = await DB.song(id);
    if (!s) { view.classList.remove("full"); setTop("Song", { back: true }); view.innerHTML = `<div class="empty">This song isn't available. It may be private or removed.</div>`; return; }
    view.innerHTML = `<div class="feedwrap"><div class="cta-bar row"><button class="btn small ghost" data-back style="flex:none;background:rgba(0,0,0,.45);border-color:rgba(255,255,255,.3)">← Back</button>
      <a class="btn small primary" href="#/create">🎤 Make your own song</a></div><div class="feedhost" style="height:100%"></div></div>`;
    $("[data-back]", view).onclick = () => (history.length > 1 ? history.back() : (location.hash = "#/"));
    const stop = mountFeed($(".feedhost", view), { load: async () => [s], single: true });
    onLeave(stop);
  }

  // ------------------------------------------------------------------ create
  let lastLook = null, lastTitle = "";
  const draft = { step: 0, occasion: "custom", details: {}, lyrics: "", voice_type: "Male", language: "English", genre: "Pop", roman: true, hindi: true, seconds: 60, is_public: true };

  function recorder(host, { min, max, label }) {
    let blob = null, rec = null, chunks = [], t0 = 0, timer = null;
    host.innerHTML = `<div class="rec"><button class="dot" type="button" aria-label="Record">REC</button>
      <div style="flex:1"><div class="small"><b>${esc(label)}</b> <span class="muted" data-tm>${min}–${max} s</span></div><div data-pl class="small muted">Tap REC and start</div></div></div>`;
    const dot = $(".dot", host), tm = $("[data-tm]", host), pl = $("[data-pl]", host);
    const pick = () => ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "";
    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true } });
        const type = pick();
        rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined); chunks = [];
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.onstop = () => {
          stream.getTracks().forEach((t) => t.stop()); clearInterval(timer);
          const secs = (Date.now() - t0) / 1000;
          dot.classList.remove("on"); dot.textContent = "REC";
          if (secs < min) { blob = null; pl.innerHTML = `<span class="err">Too short (${secs.toFixed(0)} s). Please record at least ${min} s.</span>`; return; }
          blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
          pl.innerHTML = `<audio controls src="${URL.createObjectURL(blob)}"></audio>`;
          tm.textContent = `✅ ${secs.toFixed(0)} s recorded`;
        };
        rec.start(); t0 = Date.now(); dot.classList.add("on"); dot.textContent = "STOP"; pl.textContent = "Recording…";
        timer = setInterval(() => { const s = (Date.now() - t0) / 1000; tm.textContent = `${s.toFixed(0)} / ${max} s`; if (s >= max) rec.stop(); }, 250);
      } catch (e) { pl.innerHTML = `<span class="err">Microphone not available: ${esc(e.message)}. Allow microphone access in your browser settings.</span>`; }
    }
    dot.onclick = () => (rec && rec.state === "recording" ? rec.stop() : start());
    return { get blob() { return blob; }, set blob(b) { blob = b; pl.innerHTML = `<audio controls src="${URL.createObjectURL(b)}"></audio>`; tm.textContent = "✅ file added"; } };
  }

  function voiceSetup(host, onSaved) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    host.innerHTML = `
      <label class="switch"><span>This is my own voice</span><input type="checkbox" name="self" checked></label>
      <div data-other hidden><label class="field"><span>Whose voice is it?</span><input type="text" name="owner" maxlength="40" placeholder="Their name"></label>
        <div class="note warn">They must record the permission sentence below <b>themselves</b>, in their own voice. Never use a voice without permission.</div></div>
      <p class="small muted" style="margin:0 0 6px">1. Read this sentence out loud:</p>
      <div class="quote" data-q></div><div data-r1></div>
      <p class="small muted" style="margin:12px 0 6px">2. Sing or hum a few lines (singing gives the closest match):</p>
      <div data-r2></div>
      <label class="small muted" style="display:block;margin:-2px 0 12px">or <label style="text-decoration:underline;cursor:pointer">upload a recording<input type="file" accept="audio/*" hidden data-up></label></label>
      <label class="field"><span>Name this voice</span><input type="text" name="label" maxlength="30" value="My voice"></label>
      <button class="btn primary block" type="button" data-save>Save voice</button><div data-e></div>`;
    const q = $("[data-q]", host);
    const sentence = () => {
      const self = $("input[name=self]", host).checked;
      const who = self ? (me()?.display_name || me()?.username) : ($("input[name=owner]", host).value || "[their name]");
      return `I, ${who}, agree to let ${APP} make songs with my voice. My code is ${code}.`;
    };
    const updQ = () => { q.textContent = sentence(); $("[data-other]", host).hidden = $("input[name=self]", host).checked; };
    $("input[name=self]", host).onchange = updQ; $("input[name=owner]", host).oninput = updQ; updQ();
    const r1 = recorder($("[data-r1]", host), { min: 3, max: 15, label: "Permission" });
    const r2 = recorder($("[data-r2]", host), { min: 8, max: 25, label: "Voice sample" });
    $("[data-up]", host).onchange = (e) => { const f = e.target.files[0]; if (f) { if (f.size > 15e6) return toast("File is too big (15 MB max)"); r2.blob = f; } };
    $("[data-save]", host).onclick = async (e) => {
      const err = $("[data-e]", host); err.innerHTML = "";
      const self = $("input[name=self]", host).checked;
      if (!self && !$("input[name=owner]", host).value.trim()) return (err.innerHTML = '<p class="err">Add the person\'s name.</p>');
      if (!r1.blob) return (err.innerHTML = '<p class="err">Record the permission sentence first.</p>');
      if (!r2.blob) return (err.innerHTML = '<p class="err">Record or upload a voice sample.</p>');
      busy(e.target, true, "Saving…");
      try {
        const v = await DB.createVoice({ label: $("input[name=label]", host).value || "My voice", is_self: self,
          owner_name: self ? "" : $("input[name=owner]", host).value.trim(), sample: r2.blob, consent: r1.blob, consent_text: sentence() });
        toast("Voice saved"); onSaved(v);
      } catch (x) { busy(e.target, false); err.innerHTML = `<p class="err">${esc(x.message)}</p>`; }
    };
  }

  function occasionFields(occ) {
    const d = draft.details;
    const v = (k) => esc(d[k] || "");
    const sel = (name, opts, cur) => `<select name="${name}">${opts.map((o) => `<option ${o === cur ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    if (occ === "birthday") return `<div class="row"><label class="field"><span>Birthday person</span><input type="text" name="name" value="${v("name")}" placeholder="e.g. Ayesha" maxlength="30"></label>
      <label class="field" style="flex:.6"><span>Turning (optional)</span><input type="number" name="age" value="${v("age")}" min="1" max="120"></label></div>
      <div class="row"><label class="field"><span>They are my…</span>${sel("relation", RELATIONS, d.relation || "friend")}</label>
      <label class="field"><span>From (your name)</span><input type="text" name="sender" value="${v("sender")}" maxlength="30"></label></div>
      <label class="field"><span>Tone</span>${sel("tone", Object.keys(TONES.birthday), d.tone)}</label>
      <label class="field"><span>Memories or inside jokes (optional)</span><input type="text" name="details" value="${v("details")}" maxlength="200" placeholder="e.g. loves chai, always late 😄"></label>`;
    if (occ === "wedding") return `<label class="field"><span>Couple's names</span><input type="text" name="couple" value="${v("couple")}" placeholder="e.g. Sara & Ali" maxlength="50"></label>
      <div class="row"><label class="field"><span>Event</span>${sel("event", Object.keys(WEDDING_EVENTS), d.event)}</label>
      <label class="field"><span>I am their…</span>${sel("relation", ["friend", "best friend", "sister", "brother", "cousin", "parent", "colleague", "partner (our wedding)"], d.relation)}</label></div>
      <label class="field"><span>Tone</span>${sel("tone", Object.keys(TONES.wedding), d.tone)}</label>
      <label class="field"><span>Memories or details (optional)</span><input type="text" name="details" value="${v("details")}" maxlength="200"></label>`;
    if (occ === "anniversary") return `<div class="row"><label class="field"><span>Partner's name</span><input type="text" name="partner" value="${v("partner")}" maxlength="30"></label>
      <label class="field" style="flex:.6"><span>Years together</span><input type="number" name="years" value="${v("years")}" min="1" max="80"></label></div>
      <label class="field"><span>From (your name)</span><input type="text" name="sender" value="${v("sender")}" maxlength="30"></label>
      <label class="field"><span>Tone</span>${sel("tone", Object.keys(TONES.anniversary), d.tone)}</label>
      <label class="field"><span>Memories (optional)</span><input type="text" name="details" value="${v("details")}" maxlength="200"></label>`;
    const fo = occOf(occ);
    if (fo && fo.kind === "festival") return `<div class="note">${esc(fo.emoji)} A <b>${esc(fo.label)}</b> song. The lyrics will match the festival; add names and details to make it personal.</div>
      <div class="row"><label class="field"><span>Who is it for? (optional)</span><input type="text" name="to" value="${v("to")}" placeholder="e.g. my family, Ammi" maxlength="40"></label>
      <label class="field"><span>From (your name)</span><input type="text" name="sender" value="${v("sender")}" maxlength="30"></label></div>
      <label class="field"><span>Tone</span>${sel("tone", ["Joyful", "Heartfelt", "Fun", "Peaceful"], d.tone)}</label>
      <label class="field"><span>Details to include (optional)</span><input type="text" name="details" value="${v("details")}" maxlength="200" placeholder="e.g. grandma's cooking, cousins visiting"></label>`;
    return `<label class="field"><span>What's the song about?</span><input type="text" name="topic" value="${v("topic")}" maxlength="150" placeholder="e.g. missing my hometown"></label>`;
  }

  function langOptions() {
    const l = draft.language;
    let h = "";
    if (ROMAN_OK.includes(l)) h += `<label class="switch"><span>Write lyrics in Roman ${esc(l)} (Latin letters)</span><input type="checkbox" name="roman" ${draft.roman ? "checked" : ""}></label>`;
    if (l === "Urdu") h += `<label class="switch"><span>🎤 Sing with Hindi pronunciation <span class="small muted">(recommended: sounds more native)</span></span><input type="checkbox" name="hindi" ${draft.hindi ? "checked" : ""}></label>`;
    if (!LANGS[l][1] && !(l === "Urdu" && draft.hindi)) h += `<div class="note warn">${esc(l)} is experimental: pronunciation may be imperfect. Short lines and simple words work best.</div>`;
    return h;
  }

  function styleString() {
    const d = draft.details, o = draft.occasion, bits = [];
    if (o === "wedding") bits.push(WEDDING_EVENTS[d.event || "Mehndi / Dholki"], TONES.wedding[d.tone || "Festive"]);
    else if (TONES[o]) bits.push(TONES[o][d.tone || Object.keys(TONES[o])[0]]);
    if (DESI.includes(draft.language)) bits.push("South Asian melody, Pakistani and Indian pop vocal style, native Hindustani pronunciation");
    if (draft.style) bits.push(draft.style);
    return bits.filter(Boolean).join(", ");
  }
  function autoTitle() {
    const d = draft.details, o = draft.occasion;
    if (o === "birthday") return [`Happy Birthday, ${d.name || "you"}`, d.sender ? `A song from ${d.sender}` : "A birthday song, sung just for you"];
    if (o === "wedding") return [d.couple || "Happy Wedding", d.event || "Wedding"];
    if (o === "anniversary") return [`Happy Anniversary, ${d.partner || "my love"}`, d.sender ? `With love from ${d.sender}` : (d.years ? `${d.years} years together` : "")];
    const fo = occOf(o);
    if (fo && fo.kind === "festival") return [`${fo.label} song${d.to ? ` for ${d.to}` : ""}`, d.sender ? `From ${d.sender}` : `A ${fo.label} song in my own voice`];
    return [d.topic ? d.topic.charAt(0).toUpperCase() + d.topic.slice(1) : "My song", `A ${draft.genre} song in my own voice`];
  }

  async function create() {
    setTab("create"); setTop("Create a song");
    if (!requireLogin()) return;
    const p = qs();
    view.innerHTML = SKEL.page();
    const [voices, usage, challenges] = await Promise.all([DB.voices(), DB.usage(), DB.challenges()]);
    if (p.get("remix")) {
      const src = await DB.song(p.get("remix"));
      if (src) Object.assign(draft, { remix_of: src.id, occasion: "custom", details: { topic: src.title }, lyrics: src.lyrics, genre: src.genre,
        language: LANGS[src.language] ? src.language : "English", title: `My version of “${src.title}”`, challenge_id: src.challenge_id });
    } else if (!draft.remix_of) delete draft.title;
    if (p.get("challenge")) {
      const c = challenges.find((x) => x.slug === p.get("challenge"));
      if (c) { draft.challenge_id = c.id; if (c.occasion && occOf(c.occasion) && draft.occasion !== c.occasion) { draft.occasion = c.occasion; draft.details = {}; draft.genre = DEFAULT_GENRE[c.occasion] || "Pop"; } }
    }
    draft.seconds = Math.min(draft.seconds, usage?.max_seconds || 60);
    if (!draft.voice_id && voices[0]) draft.voice_id = voices[0].id;
    const left = usage ? usage.limit - usage.used : 5;

    const STEPS = ["Voice", "Occasion", "Music", "Lyrics", "Background", "Post"];
    view.innerHTML = `<div class="wiz-head"><div class="bar"><i data-wbar></i></div>
      <div class="lbl"><span data-wlbl></span><div class="dots">${STEPS.map((n, i) => `<button type="button" data-wj="${i}" aria-label="${n}">${i + 1}</button>`).join("")}</div></div></div>
      <div class="page wiz">
      ${draft.remix_of ? `<div class="note">🎤 You're making your own version of a song. Change anything you like.<button class="btn small ghost" data-unremix style="margin-left:8px">Start fresh</button></div>` : ""}
      <div class="note">${usage?.is_pro ? '<span class="pro">PRO</span> ' : ""}${left} of ${usage?.limit ?? 5} songs left this month · up to ${usage?.max_seconds ?? 60} s each</div>

      <div class="card" data-step="0"><h2><span class="n">1</span>Whose voice?</h2><div data-voice></div></div>

      <div class="card" data-step="1"><h2><span class="n">2</span>What's the song for?</h2>
        <div class="chips" data-occ></div>
        <div data-fields style="margin-top:14px"></div></div>

      <div class="card" data-step="2"><h2><span class="n">3</span>Music</h2>
        <div class="row"><label class="field"><span>Genre</span><select name="genre">${GENRES.map((g) => `<option ${g === draft.genre ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></label>
          <label class="field"><span>Language</span><select name="language">${Object.entries(LANGS).map(([n, [, good]]) => `<option value="${n}" ${n === draft.language ? "selected" : ""}>${n}${good ? "" : " (beta)"}</option>`).join("")}</select></label></div>
        <div data-langopts></div>
        <div class="field"><span>Your voice type (the guide singer is matched to it)</span>
          <div class="chips" data-vt>${["Male", "Female"].map((v) => `<button type="button" class="chip ${draft.voice_type === v ? "on" : ""}" data-v="${v}">${v}</button>`).join("")}</div></div>
        <label class="field"><span>Length: <b data-sec>${draft.seconds}</b> seconds</span><input type="range" name="seconds" min="30" max="${usage?.max_seconds || 60}" step="10" value="${draft.seconds}"></label>
        ${!usage?.is_pro ? '<p class="hint">Pro songs can be up to 3 minutes.</p>' : ""}
        <label class="field"><span>Extra style (optional)</span><input type="text" name="style" value="${esc(draft.style || "")}" maxlength="120" placeholder="e.g. acoustic guitar, slow, rainy night"></label>
        <details><summary class="small muted">Advanced</summary><div class="row" style="margin-top:10px">
          <label class="field"><span>BPM (0 = auto)</span><input type="number" name="bpm" min="0" max="200" value="${draft.bpm || 0}"></label>
          <label class="field"><span>Pitch shift</span><input type="number" name="pitch" min="-12" max="12" value="${draft.pitch || 0}"></label></div></details>
      </div>

      <div class="card" data-step="3"><h2><span class="n">4</span>Lyrics</h2>
        <button type="button" class="btn block" data-write>✨ Write lyrics for me</button>
        <p class="hint" style="margin:8px 0 12px">Uses the details above. Edit anything you like.</p>
        <label class="field"><textarea name="lyrics" maxlength="3000" style="min-height:220px" placeholder="[Verse 1]\nYour lines here…\n\n[Chorus]\nYour hook here…" aria-label="Lyrics">${esc(draft.lyrics)}</textarea></label></div>

      <div class="card" data-step="4"><h2><span class="n">5</span>Background</h2>
        <div class="lookwrap"><div class="phone" data-lphone><div class="pv"><b data-pvt></b><div class="band"><span data-pvl></span><small data-pvn></small></div>
          <div class="wave">${"<i></i>".repeat(16)}</div>${usage?.is_pro ? "" : `<div class="wm">Made with ${esc(APP)}</div>`}</div></div>
          <div class="lookinfo"><div class="nm" data-lname></div><div class="kd" data-lkind></div>
            <p class="small muted" style="margin:0">This is how your share video will look. The lyrics move with the singing.</p></div></div>
        <div class="seg two" data-ltabs style="grid-template-columns:repeat(4,1fr)"><button type="button" data-k="gen">✨ For you</button><button type="button" data-k="anim">🎞️ Moving</button><button type="button" data-k="still">🖼️ Still</button><button type="button" data-k="own">📷 Yours</button></div>
        <div data-lgrid></div></div>

      <div class="card" data-step="5"><h2><span class="n">6</span>Post</h2>
        <label class="field"><span>Title</span><input type="text" name="title" maxlength="80" value="${esc(draft.title || "")}" placeholder="${esc(autoTitle()[0])}"></label>
        <label class="field"><span>Challenge (optional)</span><select name="challenge"><option value="">None</option>${challenges.filter((c) => (liveChallenge(c) && inRegion(c.regions)) || c.id === draft.challenge_id).map((c) => `<option value="${c.id}" ${c.id === draft.challenge_id ? "selected" : ""}>🏆 ${esc(c.title)}</option>`).join("")}</select></label>
        <label class="switch"><span>Public (shows in the feed)</span><input type="checkbox" name="public" ${draft.is_public ? "checked" : ""}></label>
        ${me()?.is_private ? '<p class="hint">Your account is private: only approved followers will see it.</p>' : ""}
      </div>
      <div data-err></div>
      <div class="wiz-nav"><button type="button" class="btn ghost" data-prev>←</button><button type="button" class="btn primary" data-next>Next</button>
        <button class="btn primary" data-go ${left <= 0 ? "disabled" : ""}>🎶 Create my song</button></div>
      ${left <= 0 ? '<p class="hint" style="margin-top:8px">You\'ve used all your songs this month.</p>' : ""}
      <p class="hint" style="margin-top:10px">By creating, you confirm you have permission to use this voice. Songs are labeled as AI-generated.</p>
    </div>`;

    // voice section
    const vhost = $("[data-voice]", view);
    function renderVoices(list) {
      if (!list.length) { vhost.innerHTML = `<p class="small muted" style="margin-top:0">Set up your voice once. It takes about a minute.</p><div data-vs></div>`; voiceSetup($("[data-vs]", vhost), (v) => { list.unshift(v); draft.voice_id = v.id; renderVoices(list); }); return; }
      vhost.innerHTML = `<label class="field"><span>Sing with</span><select name="voice">${list.map((v) => `<option value="${v.id}" ${v.id === draft.voice_id ? "selected" : ""}>${esc(v.label)}${v.is_self ? "" : ` (${esc(v.owner_name)}, with permission)`}</option>`).join("")}</select></label>
        <button type="button" class="btn small ghost" data-addv>+ Add another voice</button><div data-vs style="margin-top:12px"></div>`;
      const hint = document.createElement("p"); hint.className = "hint"; $("select[name=voice]", vhost).after(hint);
      const showHint = () => {
        const v = list.find((x) => x.id === draft.voice_id);
        hint.innerHTML = !v ? "" : usage?.is_pro && ["ready", "training"].includes(v.model_status) && v.trained_at
          ? "✨ Your trained Pro voice will be used." : usage?.is_pro && v.model_status !== "ready"
          ? `Tip: <a href="#/train/${v.id}">train this voice</a> so songs sound even more like you.` : "";
      };
      showHint();
      $("select[name=voice]", vhost).onchange = (e) => { draft.voice_id = e.target.value; showHint(); };
      $("[data-addv]", vhost).onclick = (e) => { e.target.remove(); voiceSetup($("[data-vs]", vhost), (v) => { list.unshift(v); draft.voice_id = v.id; renderVoices(list); }); };
    }
    renderVoices(voices);

    // ---- wizard: one step at a time
    const wcards = $$(".wiz .card[data-step]", view);
    const showStep = (i, scroll = true) => {
      draft.step = Math.max(0, Math.min(i, STEPS.length - 1));
      wcards.forEach((c) => c.classList.toggle("cur", +c.dataset.step === draft.step));
      $$(".wiz-head .dots button", view).forEach((b, k) => { b.className = k === draft.step ? "cur" : k < draft.step ? "done" : ""; });
      $("[data-wbar]", view).style.width = `${((draft.step + 1) / STEPS.length) * 100}%`;
      $("[data-wlbl]", view).textContent = `Step ${draft.step + 1} of ${STEPS.length} · ${STEPS[draft.step]}`;
      const last = draft.step === STEPS.length - 1;
      $("[data-next]", view).hidden = last; $("[data-go]", view).hidden = !last; $("[data-prev]", view).style.visibility = draft.step ? "visible" : "hidden";
      if (draft.step === 4) { refreshGen(); renderLook(); } else stopLook();
      if (scroll) view.scrollTo({ top: 0, behavior: "smooth" });
    };
    const stepOk = (i) => {
      const err = $("[data-err]", view); err.innerHTML = "";
      const vsel = $("select[name=voice]", view); if (vsel) draft.voice_id = vsel.value;
      if (i === 0 && !draft.voice_id) { err.innerHTML = '<p class="err">Set up a voice first.</p>'; return false; }
      if (i === 3 && !draft.lyrics.trim()) { err.innerHTML = '<p class="err">Add lyrics first, or tap ✨ Write lyrics for me.</p>'; return false; }
      return true;
    };
    $("[data-next]", view).onclick = () => { if (stepOk(draft.step)) { haptic(8); showStep(draft.step + 1); } };
    $("[data-prev]", view).onclick = () => showStep(draft.step - 1);
    $(".wiz-head .dots", view).onclick = (e) => { const b = e.target.closest("[data-wj]"); if (!b) return; const to = +b.dataset.wj;
      for (let k = draft.step; k < to; k++) if (!stepOk(k)) return showStep(k);
      showStep(to); };

    // ---- background: animated, pictures, or the creator's own photo or video
    let lookStop = () => {}, lookTick = 0;
    const stopLook = () => { lookStop(); lookStop = () => {}; clearInterval(lookTick); };
    onLeave(stopLook);
    const curTheme = () => occTheme(draft.occasion);
    // made for this song: the lyrics' mood (read once per version of the lyrics) + occasion + genre, and a seed
    const moodNow = () => draft.moodManual || BG.mood({ theme: curTheme(), genre: draft.genre, lyrics: draft.moodLyr?.v != null ? [draft.moodLyr.v, draft.moodLyr.e] : null });
    const genBg = () => { if (!draft.genSeed) draft.genSeed = BG.newSeed(); const [v, e] = moodNow(); return { kind: "preset", id: BG.genId(draft.genSeed, v, e) }; };
    const refreshGen = () => { if (!draft.bgPicked) draft.bg = genBg(); };
    async function readMood() {
      const key = (draft.lyrics || "").trim();
      if (!key || draft.moodLyr?.key === key) return;
      draft.moodLyr = { key, v: null, e: null, src: "reading" };
      try { const m = await DB.lyricMood(key); draft.moodLyr = { key, v: m.happiness, e: m.energy, src: m.happiness != null ? "ai" : "none" }; }
      catch (_) { const l = BG.lyricMoodLocal(key); draft.moodLyr = { key, v: l ? l[0] : null, e: l ? l[1] : null, src: l ? "words" : "none" }; }
      refreshGen(); if (draft.step === 4) renderLook();
    }
    if (!draft.bg || (!draft.bgPicked && draft.bg.kind === "preset")) draft.bg = genBg();
    let lookTab = draft.bg.kind !== "preset" ? "own" : BG.isGen(draft.bg.id) ? "gen" : BG.isAnim(draft.bg.id) ? "anim" : "still";
    function paintPreview() {
      stopLook();
      const ph = $("[data-lphone]", view); if (!ph) return;
      $$(".bgl", ph).forEach((x) => x.remove());
      const b = draft.bg;
      if (b.kind === "preset") lookStop = BG.mount(ph, b.id);
      else { const el = document.createElement(b.kind === "video" ? "video" : "img"); el.className = "bgl"; el.src = b.url;
        if (b.kind === "video") { el.muted = true; el.loop = true; el.playsInline = true; el.autoplay = true; el.play().catch(() => {}); }
        ph.prepend(el); lookStop = () => el.remove(); }
      const gp = b.kind === "preset" && BG.parseGen(b.id);
      $("[data-lname]", view).textContent = gp ? "Made for this song" : b.kind === "preset" ? BG.name(b.id) : b.kind === "video" ? "Your video" : "Your photo";
      $("[data-lkind]", view).textContent = gp ? `✨ ${BG.moodLabel(gp[1], gp[2])} · one of a kind` : b.kind === "preset" ? (BG.isAnim(b.id) ? "🎞️ Animated · loops smoothly" : "🖼️ Picture · gentle slow zoom") : b.kind === "video" ? "🎬 Plays on a loop, muted" : "📷 Gentle slow zoom";
      $("[data-pvt]", view).textContent = (draft.title || "").trim() || autoTitle()[0];
      const ls = (draft.lyrics || "").split("\n").map((l) => l.trim()).filter((l) => l && !/^\[.*\]$/.test(l));
      const show = ls.length ? ls : ["Your lyrics appear here", "line by line as you sing"];
      let i = 0; const put = () => { $("[data-pvl]", view).textContent = show[i % show.length]; $("[data-pvn]", view).textContent = show[(i + 1) % show.length]; i++; };
      put(); lookTick = setInterval(put, 2200);
    }
    function renderLook() {
      $$("[data-ltabs] button", view).forEach((b) => b.classList.toggle("on", b.dataset.k === lookTab));
      const g = $("[data-lgrid]", view);
      if (lookTab === "gen") {
        readMood();
        const ml = draft.moodLyr, [v, e] = moodNow();
        const src = draft.moodManual ? "set by you" : ml?.src === "reading" ? "reading your lyrics…" : ml?.src === "ai" ? "from your lyrics, occasion and genre"
          : ml?.src === "words" ? "from your words, occasion and genre" : "from the occasion and genre";
        const on = draft.bg.kind === "preset" && BG.isGen(draft.bg.id);
        g.innerHTML = `<p class="small muted" style="margin:0 0 12px">A brand-new background is made for every song, matched to its mood: <b style="color:var(--ink)">${esc(BG.moodLabel(v, e))}</b> <span class="muted">(${esc(src)})</span>.</p>
          <div class="row" style="gap:10px"><button type="button" class="btn primary" data-shuffle>🎲 Shuffle</button>${on ? "" : '<button type="button" class="btn" data-usegen>Use this</button>'}</div>
          <details style="margin-top:14px"><summary class="small muted">Adjust the mood</summary>
            <label class="field" style="margin-top:12px"><span>😢 Sad · · · Happy 😄</span><input type="range" min="0" max="100" value="${Math.round(v * 100)}" data-mv="0"></label>
            <label class="field"><span>🌙 Calm · · · Energetic ⚡</span><input type="range" min="0" max="100" value="${Math.round(e * 100)}" data-mv="1"></label>
            ${draft.moodManual ? '<button type="button" class="btn small ghost" data-mreset>Match my song again</button>' : ""}</details>`;
        if (!on) { draft.bg = genBg(); draft.bgPicked = false; }
        paintPreview(); return;
      }
      if (lookTab === "own") {
        const b = draft.bg;
        g.innerHTML = `<div class="upl"><label class="${b.kind === "photo" ? "on" : ""}"><i>📷</i>Photo<small>${b.kind === "photo" ? "✓ Chosen · tap to change" : "From your gallery"}</small><input type="file" accept="image/*" data-up="photo"></label>
          <label class="${b.kind === "video" ? "on" : ""}"><i>🎬</i>Video<small>${b.kind === "video" ? "✓ Chosen · tap to change" : "Up to 60 s · 50 MB"}</small><input type="file" accept="video/mp4,video/quicktime,video/webm" data-up="video"></label></div>
          <p class="hint" style="margin:12px 0 0">Only use photos and videos you took or have permission to use: no nudity, violence or other people's private details.
          Every upload is checked before it's used. If it isn't allowed, a standard background is used instead. Uploads are deleted once your song is made.</p>`;
      } else {
        let lastGroup = "";
        const sec = (x) => { if (x.group === lastGroup) return ""; lastGroup = x.group; return `<div class="bgsec">${x.group === "neon" ? "✨ Soft neon" : "🎨 Scenes & patterns"}</div>`; };
        g.innerHTML = `<div class="bgpick">${BG.list(lookTab).map((x) => `${sec(x)}<button type="button" data-pick="${x.id}" class="${draft.bg.kind === "preset" && draft.bg.id === x.id ? "on" : ""}"
          style="background-image:url('${BG.thumb(x.id)}')" aria-label="${esc(x.name)}">${lookTab === "anim" ? "<em>LIVE</em>" : ""}<span>${esc(x.name)}</span></button>`).join("")}</div>`;
      }
      paintPreview();
    }
    $("[data-ltabs]", view).onclick = (e) => { const b = e.target.closest("[data-k]"); if (!b) return; lookTab = b.dataset.k; renderLook(); };
    $("[data-lgrid]", view).addEventListener("click", (e) => {
      if (e.target.closest("[data-shuffle]")) { haptic(10); draft.genSeed = BG.newSeed(); draft.bgPicked = false; draft.bg = genBg(); paintPreview(); return; }
      if (e.target.closest("[data-usegen]")) { draft.bgPicked = false; draft.bg = genBg(); renderLook(); return; }
      if (e.target.closest("[data-mreset]")) { draft.moodManual = null; draft.bgPicked = false; draft.bg = genBg(); renderLook(); return; }
      const b = e.target.closest("[data-pick]"); if (!b) return;
      haptic(8); draft.bg = { kind: "preset", id: b.dataset.pick }; draft.bgPicked = true;
      $$(".bgpick button", view).forEach((x) => x.classList.toggle("on", x === b)); paintPreview();
    });
    $("[data-lgrid]", view).addEventListener("input", (e) => {
      const r = e.target.closest("[data-mv]"); if (!r) return;
      const m = (draft.moodManual || moodNow()).slice(); m[+r.dataset.mv] = r.value / 100; draft.moodManual = m;
      draft.bgPicked = false; draft.bg = genBg();
      clearTimeout(r._t); r._t = setTimeout(paintPreview, 120);
    });
    $("[data-lgrid]", view).addEventListener("change", async (e) => {
      const inp = e.target.closest("[data-up]"); if (!inp || !inp.files[0]) return;
      const f = inp.files[0], kind = inp.dataset.up;
      try {
        if (kind === "photo") {
          // re-encode as JPG on the phone: smaller upload, correct rotation, and location data removed
          const bmp = await createImageBitmap(f).catch(() => { throw new Error("This picture type can't be opened here. Try a JPG or PNG."); });
          const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
          const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
          c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
          const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.88));
          draft.bg = { kind: "photo", blob, ext: "jpg", url: URL.createObjectURL(blob) };
        } else {
          const ext = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" }[f.type];
          if (!ext) throw new Error("Use an MP4, MOV or WebM video.");
          if (f.size > 50 * 1024 * 1024) throw new Error("That video is too big (50 MB max). Try a shorter clip.");
          const url = URL.createObjectURL(f);
          const dur = await new Promise((res) => { const v = document.createElement("video"); v.preload = "metadata"; v.onloadedmetadata = () => res(v.duration); v.onerror = () => res(0); v.src = url; });
          if (dur > 61) toast("Only the first 60 seconds of the video are used");
          draft.bg = { kind: "video", blob: f, ext, url };
        }
        draft.bgPicked = true; renderLook();
      } catch (x) { toast(x.message); }
    });

    // occasion
    const fields = $("[data-fields]", view);
    const occHost = $("[data-occ]", view);
    const renderChips = () => {
      const list = [["custom", "🎵 Custom"], ...occasionChoices().map((o) => [o.slug, `${o.emoji} ${o.label}`])];
      const cur = occOf(draft.occasion);
      if (cur && !list.some(([k]) => k === cur.slug)) list.splice(1, 0, [cur.slug, `${cur.emoji} ${cur.label}`]);
      occHost.innerHTML = list.map(([k, l]) => `<button type="button" class="chip ${draft.occasion === k ? "on" : ""}" data-o="${esc(k)}">${esc(l)}</button>`).join("")
        + '<button type="button" class="chip" data-more>＋ More</button>';
      const on = $(".chip.on", occHost); if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    renderChips();
    const pickOccasion = (slug) => {
      draft.occasion = slug; draft.details = {};
      draft.genre = DEFAULT_GENRE[slug] || "Pop"; $("select[name=genre]", view).value = draft.genre;
      if (!draft.bgPicked) { draft.moodManual = null; }
      renderChips(); renderFields();
    };
    const moreSheet = () => {
      const shown = new Set(occasionChoices().map((o) => o.slug));
      const rest = OCCS.filter((o) => o.active && !shown.has(o.slug));
      const row = (o) => `<button data-pick="${esc(o.slug)}"><span style="font-size:20px">${esc(o.emoji)}</span> <b>${esc(o.label)}</b>
        <span class="small muted">${o.starts_on ? `${fmtDay(o.starts_on)} – ${fmtDay(o.ends_on)}` : "All year"}${o.regions?.length ? ` · ${o.regions.length <= 3 ? o.regions.map(regionName).join(", ") : inRegion(o.regions) ? "your region" : `${o.regions.length} countries`}` : ""}</span></button>`;
      const sh = openSheet("All occasions", `<p class="small muted" style="margin-top:0">Festivals and events from around the world${REGION ? `. Showing ${esc(regionName(REGION))} first on Create.` : "."}</p>
        <div class="menu">${rest.map(row).join("") || '<p class="small muted">Nothing else right now.</p>'}</div>`);
      $(".menu", sh).onclick = (e) => { const b = e.target.closest("[data-pick]"); if (!b) return; closeSheet(); pickOccasion(b.dataset.pick); };
    };
    const renderFields = () => {
      fields.innerHTML = occasionFields(draft.occasion);
      fields.oninput = fields.onchange = (e) => { if (e.target.name) draft.details[e.target.name] = e.target.value; $("input[name=title]", view).placeholder = autoTitle()[0]; };
      $$("select", fields).forEach((s) => (draft.details[s.name] = draft.details[s.name] || s.value));
    };
    renderFields();
    occHost.onclick = (e) => {
      if (e.target.closest("[data-more]")) return moreSheet();
      const b = e.target.closest("[data-o]"); if (!b) return;
      pickOccasion(b.dataset.o);
    };
    $("[data-vt]", view).onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; draft.voice_type = b.dataset.v; $$("[data-vt] .chip", view).forEach((x) => x.classList.toggle("on", x === b)); };
    const lo = $("[data-langopts]", view);
    const renderLang = () => { lo.innerHTML = langOptions(); };
    renderLang();
    lo.onchange = (e) => { if (e.target.name === "roman") draft.roman = e.target.checked; if (e.target.name === "hindi") { draft.hindi = e.target.checked; renderLang(); } };
    const pg = $(".page", view);   // listen on the page itself, so nothing leaks to other screens
    pg.addEventListener("input", (e) => {
      const n = e.target.name;
      if (n === "genre") draft.genre = e.target.value;
      if (n === "language") { draft.language = e.target.value; renderLang(); }
      if (n === "seconds") { draft.seconds = +e.target.value; $("[data-sec]", view).textContent = draft.seconds; }
      if (n === "style") draft.style = e.target.value;
      if (n === "lyrics") { draft.lyrics = e.target.value; e.target.classList.toggle("ur", isUrdu(e.target.value)); }
      if (n === "title") draft.title = e.target.value;
      if (n === "lyrics" || n === "title") { const t = $("[data-pvt]", view); if (t) t.textContent = (draft.title || "").trim() || autoTitle()[0]; }
      if (n === "bpm") draft.bpm = +e.target.value;
      if (n === "pitch") draft.pitch = +e.target.value;
      if (n === "public") draft.is_public = e.target.checked;
      if (n === "challenge") draft.challenge_id = e.target.value || null;
    });
    pg.addEventListener("change", (e) => { if (["genre", "challenge", "public", "language"].includes(e.target.name)) e.target.dispatchEvent(new Event("input", { bubbles: true })); });
    const ub = $("[data-unremix]", view);
    if (ub) ub.onclick = () => { Object.assign(draft, { remix_of: null, lyrics: "", title: "", details: {} }); location.hash = "#/create"; };

    showStep(draft.step || 0, false);

    $("[data-write]", view).onclick = async (e) => {
      const d = draft.details;
      if ((draft.occasion === "birthday" && !d.name) || (draft.occasion === "wedding" && !d.couple) || (draft.occasion === "anniversary" && !d.partner))
        return toast("Add the name(s) first");
      busy(e.target, true, "✨ Writing…");
      try {
        const lyr = await DB.writeLyrics({ occasion: draft.occasion, details: d, topic: d.topic || "", genre: draft.genre, mood: styleString(),
          language: draft.language, roman: ROMAN_OK.includes(draft.language) && draft.roman, seconds: draft.seconds });
        draft.lyrics = lyr; const ta = $("textarea[name=lyrics]", view); ta.value = lyr; ta.classList.toggle("ur", isUrdu(lyr));
      } catch (x) { toast(x.message); }
      busy(e.target, false);
    };

    $("[data-go]", view).onclick = async (e) => {
      const err = $("[data-err]", view); err.innerHTML = "";
      const vsel = $("select[name=voice]", view);
      if (vsel) draft.voice_id = vsel.value;
      if (!draft.voice_id) { showStep(0); return (err.innerHTML = '<p class="err">Set up a voice first.</p>'); }
      if (!draft.lyrics.trim()) { showStep(3); return (err.innerHTML = '<p class="err">Add lyrics first.</p>'); }
      const [t, sub] = autoTitle();
      busy(e.target, true, "Checking and sending…");
      let bgPath = null, background = draft.bg && draft.bg.kind === "preset" ? { kind: "preset", id: draft.bg.id } : null;
      try {
        if (draft.bg && draft.bg.blob) {
          busy(e.target, true, draft.bg.kind === "video" ? "Uploading your video…" : "Uploading your photo…");
          bgPath = await DB.uploadBackground(draft.bg.blob, draft.bg.ext);
          background = { kind: draft.bg.kind, path: bgPath };
          busy(e.target, true, "Checking and sending…");
        }
        const jobId = await DB.createSong({ voice_id: draft.voice_id, title: (draft.title || "").trim() || t, subtitle: sub, occasion: draft.occasion,
          genre: draft.genre, style: styleString(), language: draft.language, lang_code: LANGS[draft.language][0],
          sing_as_hindi: draft.language === "Urdu" && draft.hindi, voice_type: draft.voice_type, duration: draft.seconds,
          bpm: draft.bpm || 0, pitch: draft.pitch || 0, lyrics: draft.lyrics.trim(), is_public: draft.is_public,
          remix_of: draft.remix_of || null, challenge_id: draft.challenge_id || null, background });
        lastLook = draft.bg ? { ...draft.bg } : null; lastTitle = (draft.title || "").trim() || t;
        Object.assign(draft, { lyrics: "", title: "", remix_of: null, details: {}, step: 0, bg: null, bgPicked: false, genSeed: 0, moodLyr: null, moodManual: null });
        location.hash = "#/job/" + jobId;
      } catch (x) {
        if (bgPath) DB.removeBackground(bgPath);
        busy(e.target, false); err.innerHTML = `<p class="err">${esc(x.message)}</p>`;
      }
    };
  }

  async function jobPage(id) {
    setTab("create"); setTop("Making your song");
    if (!requireLogin()) return;
    const look = lastLook || { kind: "preset", id: "aurora" };
    view.innerHTML = `<div class="page"><div class="make-hero"><div class="phone" data-mphone><div class="pv"><b>${esc(lastTitle || "Your song")}</b>
        <div class="band" style="display:grid;place-items:center"><div class="eq"><i></i><i></i><i></i><i></i><i></i></div></div></div></div>
      <div class="make-pct" data-pct>Getting started…</div></div>
      <ol class="steps">${JOB_STEPS.map(([, l], i) => `<li data-i="${i}"><span class="s">${i + 1}</span>${l}</li>`).join("")}</ol>
      <p class="small muted" data-msg>You can leave this page. Your song will appear on your profile when it's ready.</p><div data-done></div></div>`;
    const started = Date.now();
    const mph = $("[data-mphone]", view);
    if (look.kind === "preset") onLeave(BG.mount(mph, look.id));
    else { const el = document.createElement(look.kind === "video" ? "video" : "img"); el.className = "bgl"; el.src = look.url;
      if (look.kind === "video") { el.muted = true; el.loop = true; el.playsInline = true; el.autoplay = true; } mph.prepend(el); }
    const render = (j) => {
      if (!j) return;
      let idx = j.status === "queued" ? 0 : Math.max(1, stepOf(j.progress));
      if (j.status === "done") idx = JOB_STEPS.length;
      $("[data-pct]", view).textContent = j.status === "done" ? "100% · ready!" : j.status === "failed" ? "Stopped" : j.status === "queued" ? "In the queue…" : `${Math.round((idx / JOB_STEPS.length) * 100)}% · ${JOB_STEPS[idx]?.[1] || ""}`;
      $$(".steps li", view).forEach((li, i) => { li.className = i < idx ? "done" : i === idx ? "now" : ""; });
      if (j.status === "queued" && Date.now() - started > 90000)
        $("[data-msg]", view).innerHTML = "⏳ Still waiting. Songs are made when the song engine (the Kaggle or Colab notebook) is running. It will start as soon as the engine is on.";
      if (j.status === "processing") $("[data-msg]", view).textContent = j.progress || "Working on it…";
      if (j.status === "done" && j.song_id) {
        stop();
        $("[data-msg]", view).textContent = "";
        const bgNote = (j.progress || "").startsWith("Done · ") ? `<p class="note warn" style="text-align:left">${esc(j.progress.slice(7))}</p>` : "";
        $("[data-done]", view).innerHTML = `<div class="card" style="text-align:center"><div class="bigicon">🎉</div><h2 style="justify-content:center">Your song is ready!</h2>${bgNote}
          <a class="btn primary block" href="#/s/${j.song_id}">▶ Watch and share</a></div>`;
      }
      if (j.status === "failed") {
        stop();
        $("[data-done]", view).innerHTML = `<div class="card"><p class="err">Something went wrong: ${esc(j.error || "unknown error")}</p>
          <p class="small muted">This didn't use up a song from your monthly limit.</p><a class="btn block" href="#/create">Try again</a></div>`;
      }
    };
    const stop = DB.watchJob(id, render);
    onLeave(stop);
    render(await DB.job(id));
  }

  // ------------------------------------------------------------------ challenges
  async function challengesPage() {
    setTab("explore"); setTop("Explore");
    const list = await DB.challenges();
    const go = qs().get("c"); const target = go && list.find((c) => c.id === go);
    if (target) { location.replace("#/c/" + target.slug); return; }
    const card = (c) => `<a class="challenge ${theme(c.occasion || "custom")}" href="#/c/${esc(c.slug)}">
      <h3>🏆 ${esc(c.title)}</h3><p>${esc(c.description)}</p>
      <div class="when">${soonChallenge(c) ? `Starts ${fmtDay(c.starts_at.slice(0, 10))}` : c.ends_at ? `Ends ${fmtDay(c.ends_at.slice(0, 10))}` : "Open"}${c.regions?.length ? ` · 📍 ${c.regions.length > 3 ? `${c.regions.length} regions` : c.regions.map(regionName).join(", ")}` : " · 🌍 Everywhere"}</div></a>`;
    const mine = list.filter((c) => liveChallenge(c) && inRegion(c.regions));
    const soon = list.filter((c) => soonChallenge(c) && inRegion(c.regions)).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 4);
    const elsewhere = list.filter((c) => liveChallenge(c) && !inRegion(c.regions));
    view.innerHTML = `<div class="page">${exploreTabs("challenges")}<div style="height:12px"></div>
      ${mine.map(card).join("") || '<div class="empty">No challenges running here right now.</div>'}
      ${soon.length ? `<h3 style="margin:22px 0 10px">📅 Starting soon</h3>${soon.map(card).join("")}` : ""}
      ${elsewhere.length ? `<details style="margin-top:18px"><summary class="small muted">Challenges in other regions (${elsewhere.length})</summary><div style="margin-top:10px">${elsewhere.map(card).join("")}</div></details>` : ""}
      <p class="hint">Showing challenges for ${REGION ? esc(regionName(REGION)) : "everywhere"}. <a href="#/edit">Change region</a></p></div>`;
  }
  async function challengePage(slug) {
    setTab("explore");
    const c = await DB.challenge(slug);
    setTop(c ? c.title : "Challenge", { back: true });
    if (!c) { view.innerHTML = '<div class="empty">Challenge not found.</div>'; return; }
    const songs = await DB.feed({ tab: "foryou", challenge_id: c.id });
    view.innerHTML = `<div class="page"><p class="muted">${esc(c.description)}</p>
      <a class="btn primary block" href="#/create?challenge=${esc(c.slug)}">🎤 Join this challenge</a>
      <h3 style="margin:20px 0 10px">Top entries</h3>${gridHTML(songs)}</div>`;
  }
  function gridHTML(songs, own = false) {
    if (!songs.length) return `<div class="empty"><div class="bigicon">🎵</div>No songs yet.${own ? '<br><br><a class="btn primary" href="#/create">Make your first song</a>' : ""}</div>`;
    return `<div class="grid">${songs.map((s) => `<a class="tile ${theme(s.occasion)}" style="${coverStyle(s)}" href="#/s/${s.id}">
      ${!s.is_public && own ? '<span class="lock">🔒</span>' : ""}<div class="tt">${esc(s.title)}</div><div class="lc">♥ ${fmt(s.like_count)}</div></a>`).join("")}</div>`;
  }

  // ------------------------------------------------------------------ profiles
  async function profilePage(username) {
    setTab(me() && me().username === username ? "me" : "home");
    const p = await DB.profile(username);
    const mine = me() && p && me().id === p.id;
    setTop(p ? `@${p.username}` : "Profile", { back: true, right: p && !mine ? '<button class="btn small ghost" data-pm aria-label="More">⋯</button>' : "" });
    if (!p) { view.innerHTML = '<div class="empty">This account doesn\'t exist.</div>'; return; }
    const st = p.stats || {};
    const canSee = mine || !p.is_private || st.i_follow === "yes";
    const songs = canSee ? await DB.feed({ tab: "latest", user_id: p.id }) : [];
    const fBtn = mine ? `<a class="btn" href="#/me">⚙️ My account</a>`
      : st.i_blocked ? `<button class="btn" data-unblock>Unblock</button>`
      : st.i_follow === "yes" ? `<button class="btn" data-unfollow>Following ✓</button>`
      : st.i_follow === "pending" ? `<button class="btn" data-unfollow>Requested</button>`
      : `<button class="btn primary" data-follow>${p.is_private ? "Request to follow" : "Follow"}</button>`;
    view.innerHTML = `<div class="phead"><span class="ring"><span class="avatar lg">${esc(initials(p.display_name || p.username))}</span></span>
      <div class="dn">${esc(p.display_name || p.username)}${p.is_pro ? '<span class="pro">PRO</span>' : ""}</div><div class="un">@${esc(p.username)}${p.is_private ? " · 🔒 Private" : ""}</div>
      ${p.bio ? `<p class="${isUrdu(p.bio) ? "ur" : ""}">${esc(p.bio)}</p>` : ""}
      <div class="stats"><div><b>${fmt(st.songs)}</b><span>Songs</span></div><div><b>${fmt(st.followers)}</b><span>Followers</span></div><div><b>${fmt(st.following)}</b><span>Following</span></div></div>
      <div class="row" style="justify-content:center;max-width:340px;margin:0 auto">${fBtn}<button class="btn" data-shp>Share</button></div></div>
      <div style="padding:0 3px">${canSee ? gridHTML(songs, mine) : '<div class="empty">🔒 This account is private. Follow to see their songs.</div>'}</div>`;
    if (!mine && !st.i_blocked) DB.creatorTip(p.id).then((tip) => {
      const row = $(".phead .row", view); if (!tip || !row) return;
      const t = document.createElement("button"); t.className = "btn"; t.textContent = "💝 Tip";
      t.onclick = () => tipSheet(p.id, p.username, tip); row.insertBefore(t, row.lastElementChild);
    }).catch(() => {});
    const go = async (fn, msg) => { if (!requireLogin()) return; try { await fn(); if (msg) toast(msg); router(); } catch (e) { toast(e.message); } };
    const b = (sel, fn) => { const el = $(sel, view); if (el) el.onclick = fn; };
    b("[data-follow]", () => go(() => DB.follow(p.id), p.is_private ? "Request sent" : `Following @${p.username}`));
    b("[data-unfollow]", () => go(() => DB.unfollow(p.id)));
    b("[data-unblock]", () => go(() => DB.unblock(p.id), "Unblocked"));
    b("[data-shp]", async () => { const url = `${location.origin}${location.pathname}#/u/${p.username}`;
      try { if (navigator.share) await navigator.share({ title: `@${p.username} on ${APP}`, url }); else { await navigator.clipboard.writeText(url); toast("Link copied"); } } catch {} });
    const pm = $("[data-pm]", topbar);
    if (pm) pm.onclick = () => {
      const sh = openSheet("Options", `<div class="menu"><button data-k="rep" class="danger">🚩 Report @${esc(p.username)} (incl. scam or fake tip link)</button>
        <button data-k="blk" class="danger">${st.i_blocked ? "Unblock" : "🚫 Block"} @${esc(p.username)}</button></div>`);
      $(".menu", sh).onclick = (e) => { const k = e.target.closest("[data-k]")?.dataset.k; closeSheet();
        if (k === "rep") reportSheet("user", p.id);
        if (k === "blk") st.i_blocked ? go(() => DB.unblock(p.id), "Unblocked") : blockUser(p.id, p.username); };
    };
  }

  async function mePage() {
    setTab("me"); setTop("My account");
    if (!requireLogin()) return;
    const u = me();
    const [p, usage, voices, reqs] = await Promise.all([DB.profile(u.username), DB.usage(), DB.voices(), DB.followRequests()]);
    const songs = await DB.feed({ tab: "latest", user_id: u.id });
    const pct = Math.min(100, (100 * (usage?.used || 0)) / (usage?.limit || 5));
    view.innerHTML = `<div class="phead"><span class="ring"><span class="avatar lg">${esc(initials(u.display_name || u.username))}</span></span>
      <div class="dn">${esc(u.display_name || u.username)}${usage?.is_pro ? '<span class="pro">PRO</span>' : ""}</div><div class="un">@${esc(u.username)}</div>
      ${u.bio ? `<p>${esc(u.bio)}</p>` : ""}
      <div class="stats"><div><b>${fmt(p?.stats?.songs)}</b><span>Songs</span></div><div><b>${fmt(p?.stats?.followers)}</b><span>Followers</span></div><div><b>${fmt(p?.stats?.following)}</b><span>Following</span></div></div>
      <div class="row" style="max-width:340px;margin:0 auto"><a class="btn" href="#/edit">Edit profile</a><a class="btn" href="#/u/${esc(u.username)}">View public</a></div></div>
      <div class="page">
      ${reqs.length ? `<div class="card"><h2>Follow requests</h2>${reqs.map((r) => `<div class="list-item"><div class="grow"><b>${esc(r.profiles?.display_name || "")}</b> <span class="muted">@${esc(r.profiles?.username)}</span></div>
        <button class="btn small primary" data-ap="${r.follower_id}">Approve</button><button class="btn small ghost" data-dc="${r.follower_id}">Decline</button></div>`).join("")}</div>` : ""}
      <h3 class="sect" style="margin-left:0">My songs</h3><div style="margin:0 -10px">${gridHTML(songs, true)}</div>
      <div class="card" style="margin-top:16px"><h2>${usage?.is_pro ? '<span class="pro">PRO</span>' : "Free plan"}</h2>
        <div class="small">${usage?.used ?? 0} of ${usage?.limit ?? 5} songs used this month · songs up to ${usage?.max_seconds ?? 60} s</div>
        <div class="usage"><i style="width:${pct}%"></i></div>
        ${usage?.is_pro ? `<a class="btn block" href="#/pro">${usage?.paid ? "Manage my Pro plan" : "About Pro"}</a>`
          : `<p class="small muted">Pro: 60 songs a month, songs up to 3 minutes, no watermark, and a voice trained on your recordings.</p>
        <a class="btn primary block" href="#/pro">⭐ Upgrade to Pro${PRICE ? ` · ${esc(PRICE)}` : ""}</a>`}</div>
      <div class="card"><h2>My voices</h2>${voices.length ? voices.map((v) => `<div class="list-item"><div class="grow">🎙️ ${esc(v.label)}${v.is_self ? "" : ` <span class="small muted">(${esc(v.owner_name)}, with permission)</span>`}
          ${{ ready: '<br><span class="small ok">🎓 Trained Pro voice</span>', training: '<br><span class="small muted">⏳ Training…</span>', failed: '<br><span class="small err">Training didn\'t finish</span>' }[v.model_status] || ""}</div>
        <a class="btn small" href="#/train/${v.id}">${v.model_status === "ready" ? "Retrain" : "🎓 Train"}</a>
        <button class="btn small danger" data-dv="${v.id}">Delete</button></div>`).join("") : '<p class="small muted">No voices yet. You\'ll set one up when you create a song.</p>'}
        ${voices.length && !usage?.is_pro ? '<p class="hint">🎓 Training a voice on your recordings is part of Pro.</p>' : ""}</div>
      <div class="card"><h2>Privacy and safety</h2>
        <label class="switch"><span>Private account<br><span class="small muted">Only approved followers see your songs</span></span><input type="checkbox" data-priv ${u.is_private ? "checked" : ""}></label>
        ${usage?.is_admin ? '<a class="btn block" href="#/admin" style="margin-top:8px">🛡️ Moderation queue</a><a class="btn block" href="#/events" style="margin-top:8px">🗓️ Festivals and challenges</a>' : ""}</div>
      <div class="card"><a class="btn ghost block" href="#/terms">Terms of use</a><a class="btn ghost block" href="#/privacy" style="margin-top:8px">Privacy policy</a>
        <button class="btn block" data-out style="margin-top:8px">Sign out</button><button class="btn danger block" data-delacc style="margin-top:8px">Delete my account</button></div>
      ${DB.demo ? '<p class="hint">Demo mode: nothing here is saved.</p>' : ""}</div>`;
    view.onclick = async (e) => {
      const t = e.target.closest("button"); if (!t) return;
      try {
        if (t.dataset.ap) { await DB.approve(t.dataset.ap); toast("Approved"); mePage(); }
        if (t.dataset.dc) { await DB.decline(t.dataset.dc); mePage(); }
        if (t.dataset.dv) { const v = voices.find((x) => x.id === t.dataset.dv);
          if (await confirmSheet("Delete this voice?", "The recordings and any trained voice are deleted. Songs you already made stay.", "Delete")) { await DB.deleteVoice(v); toast("Voice deleted"); mePage(); } }
        if (t.hasAttribute("data-out")) { await DB.signOut(); location.hash = "#/"; }
        if (t.hasAttribute("data-delacc")) {
          if (await confirmSheet("Delete your account?", "Your profile, songs, voices and comments are deleted forever.", "Delete everything")) {
            busy(t, true, "Deleting…"); await DB.deleteAccount(); toast("Your account was deleted"); location.hash = "#/"; }
        }
      } catch (x) { toast(x.message); }
    };
    $("[data-priv]", view).onchange = async (e) => { try { await DB.updateProfile({ is_private: e.target.checked }); toast(e.target.checked ? "Account is private" : "Account is public"); } catch (x) { toast(x.message); } };
  }

  const TIP_RE = /^https:\/\/(www\.)?(ko-fi\.com|buymeacoffee\.com|paypal\.me|patreon\.com|liberapay\.com|github\.com\/sponsors)\/[A-Za-z0-9_.-]{2,60}\/?$/;
  async function editProfile() {
    setTab("me"); setTop("Edit profile", { back: true });
    if (!requireLogin()) return;
    const u = me();
    const [tips, myReg] = await Promise.all([DB.myTips().catch(() => null), DB.myRegion().catch(() => null)]);
    const tipField = !tips ? "" : !tips.can_add
      ? `<div class="card"><h2>💝 Tips</h2><p class="small muted">${tips.is_minor ? "Tips are for creators aged 18 and over." : "Your tip link was removed after reports. Contact support if you think this is a mistake."}</p></div>`
      : `<div class="card"><h2>💝 Tips</h2>
        <label class="field"><span>Your tip link (optional)</span><input type="url" name="tip" inputmode="url" maxlength="120" value="${esc(tips.tip_url || "")}" placeholder="https://ko-fi.com/yourname"></label>
        <p class="hint">Fans pay you directly on Ko-fi, Buy Me a Coffee, PayPal.me, Patreon, Liberapay or GitHub Sponsors. ${esc(APP)} never handles the money.
        The Tip button appears once your account is 7 days old and you have a public song.${tips.tip_url && !tips.live ? " <b>Not showing yet.</b>" : tips.live ? " <b>✅ Showing on your profile.</b>" : ""}</p></div>`;
    view.innerHTML = `<div class="page"><label class="field"><span>Name</span><input type="text" name="dn" maxlength="40" value="${esc(u.display_name)}"></label>
      <label class="field"><span>Bio</span><textarea name="bio" maxlength="200" style="min-height:80px">${esc(u.bio)}</textarea></label>
      <label class="field"><span>Country or region <span class="muted">(for festivals and challenges)</span></span><select name="region">
        <option value="">Not set${!REGION ? "" : ` (we guessed ${esc(regionName(REGION))})`}</option>${REGIONS.map(([k, n]) => `<option value="${k}" ${k === myReg ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
      ${tipField}<div data-err></div>
      <button class="btn primary block" data-save>Save</button></div>`;
    $("[data-save]", view).onclick = async (e) => {
      const fields = { display_name: $("[name=dn]", view).value.trim(), bio: $("[name=bio]", view).value.trim(), region: $("[name=region]", view).value || null };
      const tipIn = $("[name=tip]", view);
      if (tipIn) {
        const t = tipIn.value.trim();
        if (t && !TIP_RE.test(t)) {
          $("[data-err]", view).innerHTML = '<p class="err">Use a plain link to your page on Ko-fi, Buy Me a Coffee, PayPal.me, Patreon, Liberapay or GitHub Sponsors, starting with https://, e.g. https://ko-fi.com/yourname</p>';
          return;
        }
        fields.tip_url = t || null;
      }
      busy(e.target, true);
      try { await DB.updateProfile(fields); await ensureContext(true); toast("Saved"); location.hash = "#/me"; }
      catch (x) { busy(e.target, false); toast(x.message); } };
  }

  // ------------------------------------------------------------------ sign in / sign up
  async function loginPage() {
    setTab("me"); setTop(null);
    const next = qs().get("next") || "#/";
    const year = new Date().getFullYear();
    let mode = "up", heroStop = null;
    onLeave(() => heroStop && heroStop());
    const render = () => {
      view.innerHTML = `<div class="hero" data-hero><div style="font-size:13px;font-weight:800;letter-spacing:.12em;opacity:.85">🎤 ${esc(APP.toUpperCase())}</div>
        <h2>Your voice.<br><span class="gt">Your song.</span></h2><p>Make songs for birthdays, weddings and festivals in your own voice, and share them.</p></div>
        <div class="page authcard"><div class="card">
        <div class="seg" style="grid-template-columns:1fr 1fr;margin-bottom:16px"><button type="button" class="${mode === "up" ? "on" : ""}" data-m="up">Create account</button><button type="button" class="${mode === "in" ? "on" : ""}" data-m="in">Sign in</button></div>
        <form novalidate>
          <label class="field"><span>Email</span><input type="email" name="email" autocomplete="email" required></label>
          <label class="field"><span>Password</span><input type="password" name="pw" autocomplete="${mode === "up" ? "new-password" : "current-password"}" minlength="8" required></label>
          ${mode === "up" ? `<label class="field"><span>Username</span><input type="text" name="un" autocomplete="username" pattern="[a-z0-9_]{3,24}" placeholder="letters, numbers, _" maxlength="24" required></label>
          <label class="field"><span>Name</span><input type="text" name="dn" maxlength="40"></label>
          <label class="field"><span>Year of birth</span><select name="by"><option value="">Select…</option>${Array.from({ length: 100 }, (_, i) => year - i).map((y) => `<option>${y}</option>`).join("")}</select></label>
          <p class="hint">You must be 13 or older. Accounts for under-18s are private by default.</p>
          <label class="radio" style="border:0"><input type="checkbox" name="ok"> <span class="small">I agree to the <a href="#/terms">Terms</a> and <a href="#/privacy">Privacy policy</a>, and I'll only use my own voice or voices I have permission to use.</span></label>` : ""}
          <div data-e></div><button class="btn primary block" type="submit">${mode === "up" ? "Create account" : "Sign in"}</button>
        </form>${DB.demo ? '<p class="hint" style="margin-top:12px">Demo mode: any email and password work.</p>' : ""}</div></div>`;
      if (window.BG) { if (heroStop) heroStop(); heroStop = BG.mount($("[data-hero]", view), ["aurora", "candy", "synthwave", "galaxy"][Math.floor(Math.random() * 4)]); }
      $$("[data-m]", view).forEach((b) => b.onclick = () => { mode = b.dataset.m; render(); });
      $("form", view).onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target, err = $("[data-e]", view), btn = $("button[type=submit]", f);
        const email = f.email.value.trim(), pw = f.pw.value;
        err.innerHTML = "";
        if (!/^\S+@\S+\.\S+$/.test(email)) return (err.innerHTML = '<p class="err">Enter a valid email.</p>');
        if (pw.length < 8) return (err.innerHTML = '<p class="err">Password must be at least 8 characters.</p>');
        busy(btn, true);
        try {
          if (mode === "up") {
            const un = f.un.value.trim().toLowerCase(), by = +f.by.value;
            if (!/^[a-z0-9_]{3,24}$/.test(un)) throw new Error("Username: 3–24 lowercase letters, numbers or _");
            if (!by) throw new Error("Select your year of birth");
            if (year - by < 13) throw new Error("Sorry, you must be at least 13 to use this app.");
            if (!f.ok.checked) throw new Error("Please accept the Terms to continue");
            const r = await DB.signUp({ email, password: pw, username: un, display_name: f.dn.value.trim() || un, birth_year: by });
            if (r.needsConfirm) { view.innerHTML = `<div class="page"><div class="bigicon">📬</div><p style="text-align:center">Check your email to confirm your account, then sign in.</p><a class="btn block" href="#/login">Sign in</a></div>`; return; }
          } else {
            await DB.signIn(email, pw);
          }
          location.hash = next;
        } catch (x) { busy(btn, false); err.innerHTML = `<p class="err">${esc(x.message)}</p>`; }
      };
    };
    render();
  }

  // ------------------------------------------------------------------ moderation
  async function adminPage() {
    setTab("me"); setTop("Moderation", { back: true });
    if (!requireLogin()) return;
    const usage = await DB.usage();
    if (!usage?.is_admin) { view.innerHTML = '<div class="empty">Moderators only.</div>'; return; }
    const reps = await DB.adminReports();
    const reason = Object.fromEntries(REPORT_REASONS);
    view.innerHTML = `<div class="page">${reps.length ? reps.map((r) => `<div class="card">
      <div class="small muted">${esc(r.target_type)} · ${ago(r.created_at)} ago</div>
      <h2>🚩 ${esc(reason[r.reason] || r.reason)}</h2>${r.details ? `<p class="small">“${esc(r.details)}”</p>` : ""}
      <div class="note">${r.target ? (r.target_type === "song" ? `<b>${esc(r.target.title)}</b><br><span class="small" style="white-space:pre-line">${esc((r.target.lyrics || "").slice(0, 300))}</span><br><a href="#/s/${r.target.id}">Open song</a>`
        : r.target_type === "comment" ? esc(r.target.body)
        : `<a href="#/u/${esc(r.target.username)}">@${esc(r.target.username)}</a>${r.reason === "scam" ? '<br><span class="small">Two scam reports pause the tip link automatically.</span>' : ""}`) : "Content already deleted"}</div>
      <div class="row"><button class="btn danger" data-h="${r.id}">${r.target_type === "user" ? "Remove tip link" : "Hide it"}</button><button class="btn" data-r="${r.id}">${r.target_type === "user" ? "Allow tips again" : "Keep / restore"}</button></div></div>`).join("")
      : '<div class="empty">✅ No open reports.</div>'}</div>`;
    view.onclick = async (e) => {
      const b = e.target.closest("[data-h],[data-r]"); if (!b) return;
      try { await DB.adminResolve(b.dataset.h || b.dataset.r, b.dataset.h ? "hide" : "restore"); toast("Done"); adminPage(); } catch (x) { toast(x.message); }
    };
  }

  // ------------------------------------------------------------------ legal (drafts)
  function legal(kind) {
    setTab("me"); setTop(kind === "terms" ? "Terms of use" : "Privacy policy", { back: true });
    const contact = C.CONTACT_EMAIL ? `<a href="mailto:${esc(C.CONTACT_EMAIL)}">${esc(C.CONTACT_EMAIL)}</a> (${esc(C.CONTACT_EMAIL)})` : "the contact email listed in the app";
    view.innerHTML = kind === "terms" ? `<div class="legal"><p class="note warn">Draft: have a lawyer review this before launch.</p>
      <h2>Who can use ${esc(APP)}</h2><p>You must be at least 13. Under-18s get private accounts by default.</p>
      <h2>Voices</h2><p>Only use your own voice, or the voice of someone who has recorded their permission in the app. Never imitate a celebrity or anyone without their consent. Songs that use a voice without permission are removed and the account may be closed.</p>
      <h2>Your content</h2><p>You own the songs you make. You give us permission to host and show them in the app as you choose (public or private). All songs are labeled as AI-generated.</p>
      <h2>Pro and trained voices</h2><p>Pro is a monthly subscription, sold through our payment provider. You can cancel any time and keep Pro until the end of the paid month. A trained voice is made only from recordings you make of your own voice (or of someone who recorded their permission), and only you can use it.</p>
      <h2>Tips</h2><p>Creators aged 18+ can add a link to their own tip page (Ko-fi, Buy Me a Coffee, PayPal.me, Patreon, Liberapay or GitHub Sponsors). Tips are paid directly to the creator on that site: we don't receive, hold or refund them. Never ask for money in comments. Report fake or scam links and we'll remove them.</p>
      <h2>Rules</h2><p>No hate, harassment, sexual content, threats, spam, scams, or content that puts children at risk. Lyrics and comments are checked automatically, and you can report anything that breaks these rules.</p>
      <h2>Contact</h2><p>Questions or legal requests: ${contact}.</p></div>`
      : `<div class="legal"><p class="note warn">Draft: have a lawyer review this before launch.</p>
      <h2>What we collect</h2><p>Your email, username, year of birth, your voice recordings (sample and permission sentence), the songs you make, and your likes, comments and follows.</p>
      <h2>How voice recordings are used</h2><p>Only to make songs you ask for. They are never public, never sold, and never used to train models for anyone else.</p>
      <h2>Who processes data</h2><p>Supabase (database and storage), Groq (AI lyrics, moderation and lyric timing), our song engine running on cloud GPUs, our payment provider (Paddle or Lemon Squeezy) for Pro, and Hugging Face, where trained Pro voices are kept in private storage.</p>
      <h2>Your choices</h2><p>Delete any voice or song at any time; deleting a voice also deletes its recordings and any trained voice. "Delete my account" removes your profile, voices, trained voices, songs and comments. To stop Pro, cancel it under Profile → Pro → Manage plan.</p>
      <h2>Contact</h2><p>${contact}.</p></div>`;
  }

  // ------------------------------------------------------------------ inbox (notifications)
  const NOTE = {
    like: ["❤️", (n) => `<b>@${esc(n.actor?.username)}</b> liked your song`, (n) => `#/s/${n.song_id}`],
    comment: ["💬", (n) => `<b>@${esc(n.actor?.username)}</b> commented: ${esc(n.body)}`, (n) => `#/s/${n.song_id}`],
    follow: ["👤", (n) => `<b>@${esc(n.actor?.username)}</b> started following you`, (n) => `#/u/${esc(n.actor?.username)}`],
    follow_request: ["🔒", (n) => `<b>@${esc(n.actor?.username)}</b> asked to follow you`, () => "#/me"],
    follow_accepted: ["✅", (n) => `<b>@${esc(n.actor?.username)}</b> accepted your follow request`, (n) => `#/u/${esc(n.actor?.username)}`],
    remix: ["🎤", (n) => `<b>@${esc(n.actor?.username)}</b> made their own version of your song${n.body ? `: ${esc(n.body)}` : ""}`, (n) => `#/s/${n.song_id}`],
    song_ready: ["🎉", (n) => `Your song <b>${esc(n.body || "")}</b> is ready`, (n) => `#/s/${n.song_id}`],
    song_failed: ["⚠️", (n) => `Your song <b>${esc(n.body || "")}</b> couldn't be made. It didn't count toward your limit.`, () => "#/create"],
    voice_ready: ["🎓", () => "Your Pro voice is trained. Your next songs will use it.", () => "#/me"],
    voice_failed: ["⚠️", (n) => `Voice training didn't finish${n.body ? `: ${esc(n.body)}` : ""}`, (n) => `#/train/${n.voice_id}`],
    challenge: ["🏆", (n) => `New challenge: <b>${esc(n.body)}</b>`, (n) => `#/challenges?c=${n.challenge_id}`],
    pro: ["⭐", () => "Welcome to Pro! Longer songs, no watermark, and you can train your voice.", () => "#/pro"],
  };
  async function inboxPage() {
    setTab("inbox"); setTop("Inbox");
    if (!requireLogin()) return;
    const list = await DB.notifications();
    view.innerHTML = `<div class="page">${list.length ? list.map((n) => {
      const [ic, text, href] = NOTE[n.type] || ["🔔", () => esc(n.body), () => "#/"];
      return `<a class="notif ${n.read ? "" : "new"}" href="${href(n)}"><span class="ic">${ic}</span><span class="tx">${text(n)}<span class="small muted"> · ${ago(n.created_at)}</span></span></a>`;
    }).join("") : '<div class="empty"><div class="bigicon">🔔</div>Nothing yet. Likes, comments, new followers and your finished songs show up here.</div>'}</div>`;
    if (list.some((n) => !n.read)) { await DB.markAllRead().catch(() => {}); refreshBadge(); }
    const stop = DB.watchNotifications(() => { if (location.hash.startsWith("#/inbox")) inboxPage(); });
    onLeave(stop);
  }

  // ------------------------------------------------------------------ explore: rankings + challenges
  const exploreTabs = (on) => `<div class="seg" role="tablist">
    <a href="#/explore?k=songs" class="${on === "songs" ? "on" : ""}">Top songs</a><a href="#/explore?k=creators" class="${on === "creators" ? "on" : ""}">Top creators</a>
    <a href="#/challenges" class="${on === "challenges" ? "on" : ""}">Challenges</a></div>`;
  async function explorePage() {
    setTab("explore"); setTop("Explore");
    const q = qs();
    const kind = q.get("k") === "creators" ? "creators" : "songs";
    const period = ["week", "month", "all"].includes(q.get("p")) ? q.get("p") : "week";
    const lang = LANGS[q.get("l")] ? q.get("l") : "";
    const link = (o) => { const n = new URLSearchParams({ k: kind, p: period, l: lang, ...o }); return `#/explore?${n}`; };
    view.innerHTML = `<div class="page">${exploreTabs(kind)}
      <div class="chips" style="margin:12px 0">${[["week", "This week"], ["month", "This month"], ["all", "All time"]].map(([k, l]) =>
        `<a class="chip ${period === k ? "on" : ""}" href="${link({ p: k })}">${l}</a>`).join("")}</div>
      <label class="field"><span>Language</span><select data-lang><option value="">All languages</option>${Object.keys(LANGS).map((n) =>
        `<option ${n === lang ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <div data-list>${SKEL.list(6)}</div>
      <p class="hint">Ranked by likes, comments and remakes from other people. Private and teen accounts aren't ranked.</p></div>`;
    $("[data-lang]", view).onchange = (e) => (location.hash = link({ l: e.target.value }));
    const rows = await DB.rankings({ kind, period, lang });
    const host = $("[data-list]", view);
    if (!rows.length) { host.innerHTML = `<div class="empty">No ${kind === "songs" ? "songs" : "creators"} ranked yet ${period === "week" ? "this week" : period === "month" ? "this month" : ""}. Be the first!</div>`; return; }
    const medal = (r) => (r === 1 ? "🥇" : r === 2 ? "🥈" : r === 3 ? "🥉" : `<span class="rn">${r}</span>`);
    host.innerHTML = kind === "songs" ? rows.map((r) => `<a class="rank" href="#/s/${r.song.id}">${medal(r.rank)}
        <span class="tile mini ${theme(r.song.occasion)}" style="${coverStyle(r.song)}"></span>
        <span class="grow"><b>${esc(r.song.title)}</b><span class="small muted">@${esc(r.song.profiles?.username)} · ${esc(r.song.language || "")}</span></span>
        <span class="sc">${fmt(r.score)}<span class="small muted">pts</span></span></a>`).join("")
      : rows.map((r) => `<a class="rank" href="#/u/${esc(r.user.username)}">${medal(r.rank)}
        <span class="avatar">${esc(initials(r.user.display_name || r.user.username))}</span>
        <span class="grow"><b>${esc(r.user.display_name || r.user.username)}${r.user.is_pro ? '<span class="pro">PRO</span>' : ""}</b><span class="small muted">@${esc(r.user.username)} · ${r.songs} song${r.songs === 1 ? "" : "s"}</span></span>
        <span class="sc">${fmt(r.score)}<span class="small muted">pts</span></span></a>`).join("");
  }

  // ------------------------------------------------------------------ Pro plan
  async function proPage() {
    setTab("me"); setTop("Pro", { back: true });
    if (!requireLogin()) return;
    let usage = await DB.usage();
    const justPaid = qs().get("paid") === "1";
    const feats = [["Songs a month", "5", "60"], ["Song length", "60 s", "3 min"], ["Watermark on videos", "Yes", "No"],
      ["Voice", "Instant match", "Trained on your recordings"]];
    const table = `<table class="plans"><tr><th></th><th>Free</th><th><span class="pro">PRO</span></th></tr>
      ${feats.map(([a, f, p]) => `<tr><td>${a}</td><td>${f}</td><td><b>${p}</b></td></tr>`).join("")}</table>`;
    const render = () => {
      const sub = usage?.subscription;
      let body;
      if (usage?.is_pro && usage?.paid) {
        const end = sub?.current_period_end ? new Date(sub.current_period_end).toLocaleDateString() : "";
        body = `<div class="card"><h2>⭐ You're Pro</h2>
          <p class="small">${sub?.cancel_at_period_end ? `Your plan is cancelled. Pro stays on until <b>${end}</b>.` : end ? `Renews on <b>${end}</b>.` : ""}
          ${sub?.status === "past_due" ? '<br><span class="err">Your last payment didn\'t go through. Please update your card.</span>' : ""}</p>
          <button class="btn block" data-manage>Manage plan (card, invoices, cancel)</button></div>`;
      } else if (usage?.is_pro) {
        body = `<div class="card"><h2>⭐ You have Pro</h2><p class="small">Pro was given to your account by the team. Enjoy!</p></div>`;
      } else if (justPaid) {
        body = `<div class="card" style="text-align:center"><div class="bigicon">⏳</div><h2 style="justify-content:center">Payment received</h2>
          <p class="small muted">Switching on Pro… this usually takes a few seconds.</p></div>`;
      } else {
        body = `<div class="card"><h2>Go Pro${PRICE ? ` · ${esc(PRICE)}` : ""}</h2>
          <p class="small muted">Make longer songs, share them without a watermark, and sing with a voice trained on your own recordings.</p>
          <button class="btn primary block" data-buy ${payReady() ? "" : "disabled"}>⭐ Upgrade to Pro</button>
          ${payReady() ? '<p class="hint" style="margin-top:8px">Secure checkout. Cancel any time.</p>' : '<p class="hint" style="margin-top:8px">Payments are being set up. Check back soon.</p>'}</div>`;
      }
      view.innerHTML = `<div class="page">${body}<div class="card">${table}</div>
        ${DB.demo ? '<p class="hint">Demo mode: "Upgrade" switches on Pro without a payment.</p>' : ""}</div>`;
      const b = $("[data-buy]", view);
      if (b) b.onclick = async () => { busy(b, true, "Opening checkout…"); try { await startCheckout(); } catch (e) { toast(e.message); } busy(b, false); };
      const m = $("[data-manage]", view);
      if (m) m.onclick = async () => { busy(m, true, "Opening…"); try { location.href = await DB.billingPortal(); } catch (e) { toast(e.message); busy(m, false); } };
    };
    render();
    if (justPaid && !usage?.is_pro) {   // the payment webhook arrives a few seconds after checkout
      const t0 = Date.now();
      const t = setInterval(async () => {
        usage = await DB.usage().catch(() => usage);
        if (usage?.is_pro) { clearInterval(t); await DB.refreshMe?.(); toast("🎉 Welcome to Pro!"); history.replaceState(null, "", "#/pro"); render(); }
        else if (Date.now() - t0 > 120000) { clearInterval(t); view.querySelector(".card p").innerHTML = "It's taking longer than usual. Pro will switch on as soon as the payment is confirmed; you'll get a notification."; }
      }, 3000);
      onLeave(() => clearInterval(t));
    }
  }

  // ------------------------------------------------------------------ Pro: train my voice
  const TRAIN_PROMPTS = [
    "Sing “Happy Birthday” (or any song you know well) at a comfortable pitch.",
    "Sing the same tune again, a little higher.",
    "Sing a slow, gentle song you love. “La la la” is fine.",
    "Sing something upbeat and energetic.",
    "Hum a tune, then sing it with words.",
    "Sing “do re mi fa so la ti do”, up and back down.",
    "Read this out loud: “Every song tells a story, and today I'm singing mine. Thank you for listening.”",
    "Sing your favourite chorus once more, with feeling.",
  ];
  async function trainPage(voiceId) {
    setTab("me"); setTop("Train my voice", { back: true });
    if (!requireLogin()) return;
    const [voices, usage] = await Promise.all([DB.voices(), DB.usage()]);
    const v = voices.find((x) => x.id === voiceId);
    if (!v) { view.innerHTML = '<div class="empty">Voice not found.</div>'; return; }
    if (!usage?.is_pro) {
      view.innerHTML = `<div class="page"><div class="card"><h2>🎓 A voice trained on you</h2>
        <p class="small muted">Pro users record a few minutes of singing, and we train a voice model just for them. Songs then sound much more like you than the instant match.</p>
        <a class="btn primary block" href="#/pro">⭐ See Pro</a></div></div>`;
      return;
    }
    const status = {
      training: `<div class="note">⏳ Training now. It takes about 15–25 minutes once the song engine picks it up. You'll get a notification, and you can keep using the app.</div>`,
      ready: `<div class="note">✅ Trained${v.trained_at ? ` on ${new Date(v.trained_at).toLocaleDateString()}` : ""}. Your songs use it automatically.${v.model_error ? `<br><span class="small">The last re-training didn't finish (${esc(v.model_error)}), so your earlier trained voice is still used.</span>` : ""}</div>`,
      failed: `<div class="note warn">Training didn't finish: ${esc(v.model_error || "unknown error")}. Please record again in a quiet room.</div>`,
    }[v.model_status] || "";
    const left = usage.trainings_left ?? 3;
    view.innerHTML = `<div class="page">
      <h3 style="margin:4px 0 8px">🎙️ ${esc(v.label)}</h3>${status}
      ${v.model_status === "training" ? "" : `
      <div class="card"><h2>Before you start</h2><ul class="small" style="margin:0;padding-left:18px;line-height:1.6">
        <li>Find a quiet room. No music, TV or fans in the background.</li>
        <li>Hold the phone about 20 cm (a hand's length) from your mouth.</li>
        <li>Record at least 5 clips, each 10–30 seconds. All 8 gives the best result.</li>
        ${v.is_self ? "" : `<li><b>${esc(v.owner_name)}</b> must record these themselves, in their own voice.</li>`}</ul></div>
      ${TRAIN_PROMPTS.map((t, i) => `<div class="card"><p class="small" style="margin:0 0 8px"><b>${i + 1}.</b> ${esc(t)}</p><div data-rec="${i}"></div></div>`).join("")}
      <div data-err></div>
      <button class="btn primary block" data-train disabled>🎓 Train my voice</button>
      <p class="hint" style="margin-top:8px">${left} training${left === 1 ? "" : "s"} left this month. Your recordings stay private and are deleted with the voice.</p>`}</div>`;
    if (v.model_status === "training") return;
    const recs = TRAIN_PROMPTS.map((_, i) => recorder($(`[data-rec="${i}"]`, view), { min: 8, max: 30, label: `Clip ${i + 1}` }));
    const btn = $("[data-train]", view);
    const ready = () => recs.filter((r) => r.blob).length;
    const tick = setInterval(() => { const n = ready(); btn.disabled = n < 5 || left <= 0; btn.textContent = n < 5 ? `🎓 Record ${5 - n} more clip${5 - n === 1 ? "" : "s"}` : `🎓 Train my voice (${n} clips)`; }, 500);
    onLeave(() => clearInterval(tick));
    btn.onclick = async () => {
      const blobs = recs.map((r) => r.blob).filter(Boolean);
      busy(btn, true, "Uploading…");
      try {
        await DB.trainVoice(v, blobs, (i, n) => (btn.textContent = `Uploading ${i} of ${n}…`));
        toast("Training started. We'll let you know when it's ready.");
        location.hash = "#/me";
      } catch (e) { busy(btn, false); $("[data-err]", view).innerHTML = `<p class="err">${esc(e.message)}</p>`; }
    };
  }

  // ------------------------------------------------------------------ moderators: festivals and challenges
  const parseRegions = (t) => [...new Set(String(t || "").toUpperCase().split(/[^A-Z]+/).filter(Boolean))];
  const slugify = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  async function eventsPage() {
    setTab("me"); setTop("Festivals and challenges", { back: true });
    if (!requireLogin()) return;
    const usage = await DB.usage();
    if (!usage?.is_admin) { view.innerHTML = '<div class="empty">Moderators only.</div>'; return; }
    const [occs, chs] = await Promise.all([DB.occasions(), DB.challenges()]);
    OCCS = occs;
    const when = (o) => (o.starts_on || o.ends_on ? `${fmtDay(o.starts_on) || "…"} – ${fmtDay(o.ends_on) || "…"}` : "All year");
    const where = (r) => (r && r.length ? (r.length > 6 ? `${r.slice(0, 5).join(", ")} +${r.length - 5}` : r.join(", ")) : "Everywhere");
    const status = (c) => (c.active === false ? "Off" : soonChallenge(c) ? "Upcoming" : liveChallenge(c) ? "Live" : "Ended");
    view.innerHTML = `<div class="page">
      <p class="small muted" style="margin-top:0">Festivals show on the Create page for people in their regions during their dates. Moving festivals (Eid, Ramadan, Diwali, Holi, Lunar New Year) need new dates each year.</p>
      <div class="card"><h2>🎉 Occasions and festivals</h2>
        ${occs.map((o) => `<div class="list-item"><div class="grow"><b>${esc(o.emoji)} ${esc(o.label)}</b>${o.active ? "" : ' <span class="small err">off</span>'}
          ${o.starts_on && inSeason(o) && o.active ? ' <span class="small ok">● in season</span>' : ""}<br>
          <span class="small muted">${esc(when(o))} · ${esc(where(o.regions))}</span></div>
          <button class="btn small" data-eo="${esc(o.slug)}">Edit</button></div>`).join("")}
        <button class="btn block" data-addo style="margin-top:12px">＋ Add a festival or occasion</button></div>
      <div class="card"><h2>🏆 Challenges</h2>
        ${chs.map((c) => `<div class="list-item"><div class="grow"><b>${esc(c.title)}</b> <span class="small ${status(c) === "Live" ? "ok" : "muted"}">${status(c)}</span><br>
          <span class="small muted">${fmtDay(c.starts_at?.slice(0, 10))} – ${c.ends_at ? fmtDay(c.ends_at.slice(0, 10)) : "open"} · ${esc(where(c.regions))}</span></div>
          <button class="btn small" data-ec="${c.id}">Edit</button></div>`).join("") || '<p class="small muted">No challenges yet.</p>'}
        <button class="btn block" data-addc style="margin-top:12px">＋ Add a challenge</button></div></div>`;

    const occForm = (o) => {
      const isNew = !o;
      o = o || { slug: "", label: "", emoji: "🎉", kind: "festival", theme: "festive", regions: [], starts_on: null, ends_on: null, prompt_hint: "", sort: 10, active: true };
      const sh = openSheet(isNew ? "New festival or occasion" : `Edit ${o.label}`, `
        <div class="row"><label class="field" style="flex:.35"><span>Emoji</span><input type="text" name="emoji" value="${esc(o.emoji)}" maxlength="8"></label>
          <label class="field"><span>Name</span><input type="text" name="label" value="${esc(o.label)}" maxlength="40" placeholder="e.g. Basant"></label></div>
        ${isNew ? `<label class="field"><span>Short name (in links)</span><input type="text" name="slug" maxlength="40" placeholder="e.g. basant"></label>` : ""}
        <label class="field"><span>Regions <span class="muted">(country codes like PK, IN, GB; empty = everywhere)</span></span><input type="text" name="regions" value="${esc((o.regions || []).join(", "))}"></label>
        <div class="row"><label class="field"><span>Shows from</span><input type="date" name="starts_on" value="${esc(o.starts_on || "")}"></label>
          <label class="field"><span>Until</span><input type="date" name="ends_on" value="${esc(o.ends_on || "")}"></label></div>
        <p class="hint" style="margin-top:-6px">Leave both dates empty to show it all year.</p>
        ${o.kind === "personal" ? "" : `<label class="field"><span>What the lyrics should include</span><textarea name="prompt_hint" maxlength="400" style="min-height:80px" placeholder="e.g. Kite flying, yellow clothes, rooftops, spring">${esc(o.prompt_hint)}</textarea></label>`}
        <div class="row"><label class="field"><span>Video colours</span><select name="theme">${["festive", "birthday", "wedding", "anniversary", "custom"].map((t) => `<option ${t === o.theme ? "selected" : ""}>${t}</option>`).join("")}</select></label>
          <label class="field" style="flex:.5"><span>Order</span><input type="number" name="sort" value="${o.sort}" min="0" max="999"></label></div>
        <label class="switch"><span>Switched on</span><input type="checkbox" name="active" ${o.active ? "checked" : ""}></label><div data-e></div>`,
        `<button class="btn primary block" data-save>Save</button>`);
      if (isNew) $("[name=label]", sh).oninput = (e) => ($("[name=slug]", sh).value = slugify(e.target.value));
      $("[data-save]", sh).onclick = async (e) => {
        const val = (n) => ($(`[name=${n}]`, sh) ? $(`[name=${n}]`, sh).value.trim() : "");
        const row = { label: val("label"), emoji: val("emoji") || "🎉", theme: val("theme"), regions: parseRegions(val("regions")),
          starts_on: val("starts_on") || null, ends_on: val("ends_on") || null, sort: Number(val("sort")) || 0, active: $("[name=active]", sh).checked,
          ...(o.kind === "personal" ? {} : { prompt_hint: val("prompt_hint") }) };
        row.slug = isNew ? val("slug") : o.slug;
        if (isNew) row.kind = "festival";
        const err = !row.label ? "Please add a name." : !/^[a-z0-9-]{2,40}$/.test(row.slug) ? "Short name: 2–40 lowercase letters, numbers or dashes."
          : row.regions.some((r) => r.length !== 2) ? "Regions must be 2-letter country codes, e.g. PK, IN, GB."
          : row.starts_on && row.ends_on && row.starts_on > row.ends_on ? "The end date is before the start date." : "";
        if (err) { $("[data-e]", sh).innerHTML = `<p class="err">${esc(err)}</p>`; return; }
        busy(e.target, true);
        try { await DB.saveOccasion(row, isNew); closeSheet(); toast("Saved"); await ensureContext(true); eventsPage(); }
        catch (x) { busy(e.target, false); $("[data-e]", sh).innerHTML = `<p class="err">${esc(x.message)}</p>`; }
      };
    };

    const chForm = (c) => {
      const isNew = !c;
      c = c || { title: "", description: "", regions: [], occasion: null, starts_at: new Date().toISOString(), ends_at: null, active: true };
      const sh = openSheet(isNew ? "New challenge" : `Edit challenge`, `
        <label class="field"><span>Title</span><input type="text" name="title" value="${esc(c.title)}" maxlength="60" placeholder="e.g. Basant kite song"></label>
        ${isNew ? `<label class="field"><span>Short name (in links)</span><input type="text" name="slug" maxlength="60"></label>` : ""}
        <label class="field"><span>Description</span><textarea name="description" maxlength="200" style="min-height:70px">${esc(c.description)}</textarea></label>
        <label class="field"><span>Occasion (pre-selected when people join)</span><select name="occasion"><option value="">None</option>${occs.map((o) => `<option value="${esc(o.slug)}" ${o.slug === c.occasion ? "selected" : ""}>${esc(o.emoji)} ${esc(o.label)}</option>`).join("")}</select></label>
        <label class="field"><span>Regions <span class="muted">(empty = everywhere)</span></span><input type="text" name="regions" value="${esc((c.regions || []).join(", "))}" placeholder="e.g. PK, IN"></label>
        <div class="row"><label class="field"><span>Starts</span><input type="date" name="starts" value="${esc((c.starts_at || "").slice(0, 10))}"></label>
          <label class="field"><span>Ends</span><input type="date" name="ends" value="${esc((c.ends_at || "").slice(0, 10))}"></label></div>
        <p class="hint" style="margin-top:-6px">People in its regions get a notification when you add a challenge that has already started.</p>
        <label class="switch"><span>Switched on</span><input type="checkbox" name="active" ${c.active !== false ? "checked" : ""}></label><div data-e></div>`,
        `${isNew ? "" : '<button class="btn danger" data-del>Delete</button>'}<button class="btn primary" data-save style="flex:1">Save</button>`);
      if (isNew) $("[name=title]", sh).oninput = (e) => ($("[name=slug]", sh).value = slugify(e.target.value));
      $("[data-save]", sh).onclick = async (e) => {
        const val = (n) => ($(`[name=${n}]`, sh) ? $(`[name=${n}]`, sh).value.trim() : "");
        const row = { title: val("title"), description: val("description"), occasion: val("occasion") || null, regions: parseRegions(val("regions")),
          starts_at: `${val("starts") || todayISO()}T00:00:00Z`, ends_at: val("ends") ? `${val("ends")}T23:59:59Z` : null, active: $("[name=active]", sh).checked };
        if (isNew) row.slug = val("slug"); else row.id = c.id;
        const err = !row.title ? "Please add a title." : isNew && !/^[a-z0-9-]{2,60}$/.test(row.slug) ? "Short name: lowercase letters, numbers or dashes."
          : row.regions.some((r) => r.length !== 2) ? "Regions must be 2-letter country codes, e.g. PK, IN, GB."
          : row.ends_at && row.ends_at < row.starts_at ? "The end date is before the start date." : "";
        if (err) { $("[data-e]", sh).innerHTML = `<p class="err">${esc(err)}</p>`; return; }
        busy(e.target, true);
        try { await DB.saveChallenge(row); closeSheet(); toast("Saved"); eventsPage(); }
        catch (x) { busy(e.target, false); $("[data-e]", sh).innerHTML = `<p class="err">${esc(x.message)}</p>`; }
      };
      const del = $("[data-del]", sh);
      if (del) del.onclick = async () => {
        closeSheet();
        if (await confirmSheet("Delete this challenge?", "Songs already entered stay, but they're no longer linked to it.", "Delete")) {
          try { await DB.deleteChallenge(c.id); toast("Deleted"); eventsPage(); } catch (x) { toast(x.message); }
        }
      };
    };

    view.onclick = (e) => {
      const b = e.target.closest("[data-eo],[data-addo],[data-ec],[data-addc]"); if (!b) return;
      if (b.dataset.eo) occForm(occs.find((o) => o.slug === b.dataset.eo));
      else if (b.hasAttribute("data-addo")) occForm(null);
      else if (b.dataset.ec) chForm(chs.find((c) => c.id === b.dataset.ec));
      else chForm(null);
    };
  }

  // ------------------------------------------------------------------ router
  let cleanups = [];
  function onLeave(fn) { cleanups.push(fn); }
  const routes = [
    [/^#\/?$/, home], [/^#\/s\/([\w-]+)$/, songPage], [/^#\/create/, create], [/^#\/job\/([\w-]+)$/, jobPage],
    [/^#\/challenges$/, challengesPage], [/^#\/c\/([\w-]+)$/, challengePage], [/^#\/u\/([\w.-]+)$/, profilePage],
    [/^#\/me$/, mePage], [/^#\/edit$/, editProfile], [/^#\/login/, loginPage], [/^#\/admin$/, adminPage],
    [/^#\/terms$/, () => legal("terms")], [/^#\/privacy$/, () => legal("privacy")],
    [/^#\/inbox$/, inboxPage], [/^#\/explore$/, explorePage], [/^#\/pro$/, proPage], [/^#\/train\/([\w-]+)$/, trainPage], [/^#\/events$/, eventsPage],
  ];
  async function router() {
    cleanups.forEach((f) => { try { f(); } catch (_) {} }); cleanups = [];
    closeSheet(); view.classList.remove("full"); view.onclick = null; view.scrollTop = 0;
    const h = (location.hash || "#/").split("?")[0];
    const r = routes.find(([re]) => re.test(h));
    watchInbox(); if (!h.startsWith("#/inbox")) refreshBadge();
    view.classList.remove("enter");
    if (!/^#\/?$|^#\/s\//.test(h)) view.innerHTML = SKEL.page();
    try {
      await ensureContext();
      if (r) await r[1](...h.match(r[0]).slice(1));
      else { setTop("Not found", { back: true }); view.innerHTML = '<div class="empty">Page not found.</div>'; }
      void view.offsetWidth; view.classList.add("enter");
    } catch (e) {
      console.error(e);
      view.classList.remove("full"); setTop("Oops", { back: true });
      view.innerHTML = `<div class="page"><p class="err">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Reload</button></div>`;
    }
  }
  window.addEventListener("hashchange", router);

  (async function boot() {
    if (DB.demo) $("#app").insertAdjacentHTML("afterbegin", '<div class="demo-banner">Demo mode · sample data · add your Supabase keys in config.js to go live</div>');
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
    try { await DB.init(); } catch (e) { console.error(e); }
    router();
  })();
})();
