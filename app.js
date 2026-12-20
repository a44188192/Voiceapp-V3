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
    ["spam", "Spam"], ["other", "Something else"]];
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
  const theme = (o) => `th-${["birthday", "wedding", "anniversary"].includes(o) ? o : "custom"}`;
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
      ${REPORT_REASONS.map(([v, l], i) => `<label class="radio"><input type="radio" name="r" value="${v}" ${i === 0 ? "checked" : ""}>${esc(l)}</label>`).join("")}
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
  async function blockUser(userId, username) {
    if (!requireLogin()) return;
    if (!(await confirmSheet(`Block @${username}?`, "They won't see your songs, and you won't see theirs. They won't be told.", "Block"))) return;
    try { await DB.block(userId); toast(`Blocked @${username}`); router(); } catch (e) { toast(e.message); }
  }

  // ------------------------------------------------------------------ comments
  async function openComments(song, onCount) {
    const s = openSheet(`${song.comment_count || 0} comments`, `<div class="loading">Loading…</div>`,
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
    const media = s.video_path
      ? `<video data-media src="${esc(DB.mediaUrl(s.video_path))}" playsinline loop muted preload="metadata"></video>`
      : `<div class="poster ${theme(s.occasion)}"><div class="pt">${esc(s.title)}</div><div class="pl ${isUrdu(s.lyrics) ? "ur" : ""}">${esc((s.lyrics || "").replace(/\[.*?\]\n?/g, "").split("\n").slice(0, 4).join("\n"))}</div></div>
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
      </div>
      <div class="rail">
        <a class="av" href="#/u/${esc(p.username)}" aria-label="Profile of ${esc(p.username)}"><span class="avatar">${esc(initials(p.display_name || p.username))}</span>
          ${!mine ? `<span class="fplus" data-act="follow" aria-label="Follow">+</span>` : ""}</a>
        <button data-act="like" class="${liked ? "liked" : ""}" aria-label="Like"><span class="ic">${ICON.heart}</span><span data-n="like">${fmt(s.like_count)}</span></button>
        <button data-act="comments" aria-label="Comments"><span class="ic">${ICON.chat}</span><span data-n="cmt">${fmt(s.comment_count)}</span></button>
        <button data-act="share" aria-label="Share"><span class="ic">${ICON.share}</span>Share</button>
        <button data-act="remix" aria-label="Sing this in your voice"><span class="ic">${ICON.mic}</span>Sing it</button>
        <button data-act="more" aria-label="More options"><span class="ic">${ICON.more}</span></button>
      </div>
      <div class="progressbar"><i></i></div>
    </section>`;
  }

  function mountFeed(container, { load, single = false, endText = "You're all caught up 🎉" }) {
    const songs = new Map();
    let offset = 0, loading = false, done = false, current = null;
    container.innerHTML = `<div class="feed" role="feed" aria-label="Songs"></div>`;
    const feed = $(".feed", container);

    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        const m = $("[data-media]", en.target);
        if (en.isIntersecting && en.intersectionRatio > 0.6) {
          current = en.target;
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
          if (m) m.addEventListener("timeupdate", () => { const i = $(".progressbar i", el); if (m.duration) i.style.width = (100 * m.currentTime / m.duration) + "%"; }); });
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
        if (!m) return;
        if (!soundOn || m.muted) { soundOn = true; m.muted = false; m.play().catch(() => {}); $$(".soundhint", feed).forEach((x) => x.remove()); }
        else if (m.paused) m.play().catch(() => {}); else m.pause();
        return;
      }
      e.preventDefault();
      const kind = act.dataset.act;
      if (kind === "like") {
        if (!requireLogin()) return;
        const on = !act.classList.contains("liked");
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
    else items.push(["rep", "🚩 Report song"], ["blk", `🚫 Block @${s.profiles?.username}`]);
    const sh = openSheet("Options", `<div class="menu">${items.map(([k, l]) => `<button data-k="${k}" class="${["del", "rep", "blk"].includes(k) ? "danger" : ""}">${l}</button>`).join("")}</div>`);
    $(".menu", sh).onclick = async (e) => {
      const k = e.target.closest("[data-k]")?.dataset.k; if (!k) return;
      closeSheet();
      if (k === "copy") { try { await navigator.clipboard.writeText(songUrl(s.id)); toast("Link copied"); } catch { shareSong(s); } }
      if (k === "dlv") window.open(DB.mediaUrl(s.video_path), "_blank");
      if (k === "dla") window.open(DB.mediaUrl(s.audio_path), "_blank");
      if (k === "rep") reportSheet("song", s.id);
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
  const draft = { occasion: "custom", details: {}, lyrics: "", voice_type: "Male", language: "English", genre: "Pop", roman: true, hindi: true, seconds: 60, is_public: true };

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
    return [d.topic ? d.topic.charAt(0).toUpperCase() + d.topic.slice(1) : "My song", `A ${draft.genre} song in my own voice`];
  }

  async function create() {
    setTab("create"); setTop("Create a song");
    if (!requireLogin()) return;
    const p = qs();
    view.innerHTML = `<div class="loading">Loading…</div>`;
    const [voices, usage, challenges] = await Promise.all([DB.voices(), DB.usage(), DB.challenges()]);
    if (p.get("remix")) {
      const src = await DB.song(p.get("remix"));
      if (src) Object.assign(draft, { remix_of: src.id, occasion: "custom", details: { topic: src.title }, lyrics: src.lyrics, genre: src.genre,
        language: LANGS[src.language] ? src.language : "English", title: `My version of “${src.title}”`, challenge_id: src.challenge_id });
    } else if (!draft.remix_of) delete draft.title;
    if (p.get("challenge")) { const c = challenges.find((x) => x.slug === p.get("challenge")); if (c) draft.challenge_id = c.id; }
    draft.seconds = Math.min(draft.seconds, usage?.max_seconds || 60);
    if (!draft.voice_id && voices[0]) draft.voice_id = voices[0].id;
    const left = usage ? usage.limit - usage.used : 5;

    view.innerHTML = `<div class="page">
      ${draft.remix_of ? `<div class="note">🎤 You're making your own version of a song. Change anything you like.<button class="btn small ghost" data-unremix style="margin-left:8px">Start fresh</button></div>` : ""}
      <div class="note">${usage?.is_pro ? '<span class="pro">PRO</span> ' : ""}${left} of ${usage?.limit ?? 5} songs left this month · up to ${usage?.max_seconds ?? 60} s each</div>

      <div class="card"><h2><span class="n">1</span>Voice</h2><div data-voice></div></div>

      <div class="card"><h2><span class="n">2</span>What's the song for?</h2>
        <div class="chips" data-occ>${OCCASIONS.map(([k, l]) => `<button type="button" class="chip ${draft.occasion === k ? "on" : ""}" data-o="${k}">${l}</button>`).join("")}</div>
        <div data-fields style="margin-top:14px"></div></div>

      <div class="card"><h2><span class="n">3</span>Music</h2>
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

      <div class="card"><h2><span class="n">4</span>Lyrics</h2>
        <button type="button" class="btn block" data-write>✨ Write lyrics for me</button>
        <p class="hint" style="margin:8px 0 12px">Uses the details above. Edit anything you like.</p>
        <label class="field"><textarea name="lyrics" maxlength="3000" style="min-height:220px" placeholder="[Verse 1]\nYour lines here…\n\n[Chorus]\nYour hook here…" aria-label="Lyrics">${esc(draft.lyrics)}</textarea></label></div>

      <div class="card"><h2><span class="n">5</span>Post</h2>
        <label class="field"><span>Title</span><input type="text" name="title" maxlength="80" value="${esc(draft.title || "")}" placeholder="${esc(autoTitle()[0])}"></label>
        <label class="field"><span>Challenge (optional)</span><select name="challenge"><option value="">None</option>${challenges.map((c) => `<option value="${c.id}" ${c.id === draft.challenge_id ? "selected" : ""}>🏆 ${esc(c.title)}</option>`).join("")}</select></label>
        <label class="switch"><span>Public (shows in the feed)</span><input type="checkbox" name="public" ${draft.is_public ? "checked" : ""}></label>
        ${me()?.is_private ? '<p class="hint">Your account is private: only approved followers will see it.</p>' : ""}
      </div>
      <div data-err></div>
      <button class="btn primary block" data-go ${left <= 0 ? "disabled" : ""}>🎶 Create my song</button>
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

    // occasion
    const fields = $("[data-fields]", view);
    const renderFields = () => {
      fields.innerHTML = occasionFields(draft.occasion);
      fields.oninput = fields.onchange = (e) => { if (e.target.name) draft.details[e.target.name] = e.target.value; $("input[name=title]", view).placeholder = autoTitle()[0]; };
      $$("select", fields).forEach((s) => (draft.details[s.name] = draft.details[s.name] || s.value));
    };
    renderFields();
    $("[data-occ]", view).onclick = (e) => {
      const b = e.target.closest("[data-o]"); if (!b) return;
      draft.occasion = b.dataset.o; draft.details = {};
      $$("[data-occ] .chip", view).forEach((x) => x.classList.toggle("on", x === b));
      draft.genre = DEFAULT_GENRE[draft.occasion]; $("select[name=genre]", view).value = draft.genre;
      renderFields();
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
      if (n === "bpm") draft.bpm = +e.target.value;
      if (n === "pitch") draft.pitch = +e.target.value;
      if (n === "public") draft.is_public = e.target.checked;
      if (n === "challenge") draft.challenge_id = e.target.value || null;
    });
    pg.addEventListener("change", (e) => { if (["genre", "challenge", "public", "language"].includes(e.target.name)) e.target.dispatchEvent(new Event("input", { bubbles: true })); });
    const ub = $("[data-unremix]", view);
    if (ub) ub.onclick = () => { Object.assign(draft, { remix_of: null, lyrics: "", title: "", details: {} }); location.hash = "#/create"; };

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
      if (!draft.voice_id) return (err.innerHTML = '<p class="err">Set up a voice first (step 1).</p>');
      if (!draft.lyrics.trim()) return (err.innerHTML = '<p class="err">Add lyrics first (step 4).</p>');
      const [t, sub] = autoTitle();
      busy(e.target, true, "Checking and sending…");
      try {
        const jobId = await DB.createSong({ voice_id: draft.voice_id, title: (draft.title || "").trim() || t, subtitle: sub, occasion: draft.occasion,
          genre: draft.genre, style: styleString(), language: draft.language, lang_code: LANGS[draft.language][0],
          sing_as_hindi: draft.language === "Urdu" && draft.hindi, voice_type: draft.voice_type, duration: draft.seconds,
          bpm: draft.bpm || 0, pitch: draft.pitch || 0, lyrics: draft.lyrics.trim(), is_public: draft.is_public,
          remix_of: draft.remix_of || null, challenge_id: draft.challenge_id || null });
        Object.assign(draft, { lyrics: "", title: "", remix_of: null, details: {} });
        location.hash = "#/job/" + jobId;
      } catch (x) { busy(e.target, false); err.innerHTML = `<p class="err">${esc(x.message)}</p>`; }
    };
  }

  async function jobPage(id) {
    setTab("create"); setTop("Making your song");
    if (!requireLogin()) return;
    view.innerHTML = `<div class="page"><div class="bigicon">🎶</div><ol class="steps">${JOB_STEPS.map(([, l], i) => `<li data-i="${i}"><span class="s">${i + 1}</span>${l}</li>`).join("")}</ol>
      <p class="small muted" data-msg>You can leave this page. Your song will appear on your profile when it's ready.</p><div data-done></div></div>`;
    const started = Date.now();
    const render = (j) => {
      if (!j) return;
      let idx = j.status === "queued" ? 0 : Math.max(1, stepOf(j.progress));
      if (j.status === "done") idx = JOB_STEPS.length;
      $$(".steps li", view).forEach((li, i) => { li.className = i < idx ? "done" : i === idx ? "now" : ""; });
      if (j.status === "queued" && Date.now() - started > 90000)
        $("[data-msg]", view).innerHTML = "⏳ Still waiting. Songs are made when the song engine (the Kaggle or Colab notebook) is running. It will start as soon as the engine is on.";
      if (j.status === "processing") $("[data-msg]", view).textContent = j.progress || "Working on it…";
      if (j.status === "done" && j.song_id) {
        stop();
        $("[data-msg]", view).textContent = "";
        $("[data-done]", view).innerHTML = `<div class="card" style="text-align:center"><div class="bigicon">🎉</div><h2 style="justify-content:center">Your song is ready!</h2>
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
    const themes = ["birthday", "wedding", "anniversary", "custom"];
    view.innerHTML = `<div class="page">${exploreTabs("challenges")}<div style="height:12px"></div>${list.map((c, i) => `<a class="challenge ${theme(themes[i % 4])}" href="#/c/${esc(c.slug)}">
      <h3>🏆 ${esc(c.title)}</h3><p>${esc(c.description)}</p>${c.ends_at ? `<div class="when">Ends ${new Date(c.ends_at).toLocaleDateString()}</div>` : ""}</a>`).join("")
      || '<div class="empty">No challenges right now.</div>'}</div>`;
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
    if (!songs.length) return '<div class="empty">No songs yet.</div>';
    return `<div class="grid">${songs.map((s) => `<a class="tile ${theme(s.occasion)}" href="#/s/${s.id}">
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
    view.innerHTML = `<div class="phead"><div class="avatar lg">${esc(initials(p.display_name || p.username))}</div>
      <div class="dn">${esc(p.display_name || p.username)}${p.is_pro ? '<span class="pro">PRO</span>' : ""}</div><div class="un">@${esc(p.username)}${p.is_private ? " · 🔒 Private" : ""}</div>
      ${p.bio ? `<p class="${isUrdu(p.bio) ? "ur" : ""}">${esc(p.bio)}</p>` : ""}
      <div class="stats"><div><b>${fmt(st.songs)}</b><span>Songs</span></div><div><b>${fmt(st.followers)}</b><span>Followers</span></div><div><b>${fmt(st.following)}</b><span>Following</span></div></div>
      <div class="row" style="justify-content:center;max-width:340px;margin:0 auto">${fBtn}<button class="btn" data-shp>Share</button></div></div>
      <div style="padding:0 3px">${canSee ? gridHTML(songs, mine) : '<div class="empty">🔒 This account is private. Follow to see their songs.</div>'}</div>`;
    const go = async (fn, msg) => { if (!requireLogin()) return; try { await fn(); if (msg) toast(msg); router(); } catch (e) { toast(e.message); } };
    const b = (sel, fn) => { const el = $(sel, view); if (el) el.onclick = fn; };
    b("[data-follow]", () => go(() => DB.follow(p.id), p.is_private ? "Request sent" : `Following @${p.username}`));
    b("[data-unfollow]", () => go(() => DB.unfollow(p.id)));
    b("[data-unblock]", () => go(() => DB.unblock(p.id), "Unblocked"));
    b("[data-shp]", async () => { const url = `${location.origin}${location.pathname}#/u/${p.username}`;
      try { if (navigator.share) await navigator.share({ title: `@${p.username} on ${APP}`, url }); else { await navigator.clipboard.writeText(url); toast("Link copied"); } } catch {} });
    const pm = $("[data-pm]", topbar);
    if (pm) pm.onclick = () => {
      const sh = openSheet("Options", `<div class="menu"><button data-k="rep" class="danger">🚩 Report @${esc(p.username)}</button>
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
    view.innerHTML = `<div class="phead"><div class="avatar lg">${esc(initials(u.display_name || u.username))}</div>
      <div class="dn">${esc(u.display_name || u.username)}${usage?.is_pro ? '<span class="pro">PRO</span>' : ""}</div><div class="un">@${esc(u.username)}</div>
      ${u.bio ? `<p>${esc(u.bio)}</p>` : ""}
      <div class="stats"><div><b>${fmt(p?.stats?.songs)}</b><span>Songs</span></div><div><b>${fmt(p?.stats?.followers)}</b><span>Followers</span></div><div><b>${fmt(p?.stats?.following)}</b><span>Following</span></div></div>
      <div class="row" style="max-width:340px;margin:0 auto"><a class="btn" href="#/edit">Edit profile</a><a class="btn" href="#/u/${esc(u.username)}">View public</a></div></div>
      <div class="page">
      ${reqs.length ? `<div class="card"><h2>Follow requests</h2>${reqs.map((r) => `<div class="list-item"><div class="grow"><b>${esc(r.profiles?.display_name || "")}</b> <span class="muted">@${esc(r.profiles?.username)}</span></div>
        <button class="btn small primary" data-ap="${r.follower_id}">Approve</button><button class="btn small ghost" data-dc="${r.follower_id}">Decline</button></div>`).join("")}</div>` : ""}
      <h3 style="margin:6px 0 10px">My songs</h3>${gridHTML(songs, true)}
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
        ${usage?.is_admin ? '<a class="btn block" href="#/admin" style="margin-top:8px">🛡️ Moderation queue</a>' : ""}</div>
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

  async function editProfile() {
    setTab("me"); setTop("Edit profile", { back: true });
    if (!requireLogin()) return;
    const u = me();
    view.innerHTML = `<div class="page"><label class="field"><span>Name</span><input type="text" name="dn" maxlength="40" value="${esc(u.display_name)}"></label>
      <label class="field"><span>Bio</span><textarea name="bio" maxlength="200" style="min-height:80px">${esc(u.bio)}</textarea></label>
      <button class="btn primary block" data-save>Save</button></div>`;
    $("[data-save]", view).onclick = async (e) => { busy(e.target, true);
      try { await DB.updateProfile({ display_name: $("[name=dn]", view).value.trim(), bio: $("[name=bio]", view).value.trim() }); toast("Saved"); location.hash = "#/me"; }
      catch (x) { busy(e.target, false); toast(x.message); } };
  }

  // ------------------------------------------------------------------ sign in / sign up
  async function loginPage() {
    setTab("me"); setTop("Welcome");
    const next = qs().get("next") || "#/";
    const year = new Date().getFullYear();
    let mode = "up";
    const render = () => {
      view.innerHTML = `<div class="page"><div class="bigicon">🎤</div>
        <p style="text-align:center;margin-top:-6px" class="muted">Make songs in your own voice and share them.</p>
        <div class="chips" style="justify-content:center;margin:14px 0"><button class="chip ${mode === "up" ? "on" : ""}" data-m="up">Create account</button><button class="chip ${mode === "in" ? "on" : ""}" data-m="in">Sign in</button></div>
        <form novalidate>
          <label class="field"><span>Email</span><input type="email" name="email" autocomplete="email" required></label>
          <label class="field"><span>Password</span><input type="password" name="pw" autocomplete="${mode === "up" ? "new-password" : "current-password"}" minlength="8" required></label>
          ${mode === "up" ? `<label class="field"><span>Username</span><input type="text" name="un" autocomplete="username" pattern="[a-z0-9_]{3,24}" placeholder="letters, numbers, _" maxlength="24" required></label>
          <label class="field"><span>Name</span><input type="text" name="dn" maxlength="40"></label>
          <label class="field"><span>Year of birth</span><select name="by"><option value="">Select…</option>${Array.from({ length: 100 }, (_, i) => year - i).map((y) => `<option>${y}</option>`).join("")}</select></label>
          <p class="hint">You must be 13 or older. Accounts for under-18s are private by default.</p>
          <label class="radio" style="border:0"><input type="checkbox" name="ok"> <span class="small">I agree to the <a href="#/terms">Terms</a> and <a href="#/privacy">Privacy policy</a>, and I'll only use my own voice or voices I have permission to use.</span></label>` : ""}
          <div data-e></div><button class="btn primary block" type="submit">${mode === "up" ? "Create account" : "Sign in"}</button>
        </form>${DB.demo ? '<p class="hint" style="margin-top:12px">Demo mode: any email and password work.</p>' : ""}</div>`;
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
        : r.target_type === "comment" ? esc(r.target.body) : "User report") : "Content already deleted"}</div>
      <div class="row"><button class="btn danger" data-h="${r.id}">Hide it</button><button class="btn" data-r="${r.id}">Keep / restore</button></div></div>`).join("")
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
      <h2>Rules</h2><p>No hate, harassment, sexual content, threats, spam, or content that puts children at risk. Lyrics and comments are checked automatically, and you can report anything that breaks these rules.</p>
      <h2>Contact</h2><p>Questions or legal requests: ${contact}.</p></div>`
      : `<div class="legal"><p class="note warn">Draft: have a lawyer review this before launch.</p>
      <h2>What we collect</h2><p>Your email, username, year of birth, your voice recordings (sample and permission sentence), the songs you make, and your likes, comments and follows.</p>
      <h2>How voice recordings are used</h2><p>Only to make songs you ask for. They are never public, never sold, and never used to train models for anyone else.</p>
      <h2>Who processes data</h2><p>Supabase (database and storage), Groq (AI lyrics, moderation and lyric timing), and our song engine running on cloud GPUs.</p>
      <h2>Your choices</h2><p>Delete any voice or song at any time. "Delete my account" removes your profile, voices, songs and comments.</p>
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
      <div data-list><div class="loading">Loading…</div></div>
      <p class="hint">Ranked by likes, comments and remakes from other people. Private and teen accounts aren't ranked.</p></div>`;
    $("[data-lang]", view).onchange = (e) => (location.hash = link({ l: e.target.value }));
    const rows = await DB.rankings({ kind, period, lang });
    const host = $("[data-list]", view);
    if (!rows.length) { host.innerHTML = `<div class="empty">No ${kind === "songs" ? "songs" : "creators"} ranked yet ${period === "week" ? "this week" : period === "month" ? "this month" : ""}. Be the first!</div>`; return; }
    const medal = (r) => (r === 1 ? "🥇" : r === 2 ? "🥈" : r === 3 ? "🥉" : `<span class="rn">${r}</span>`);
    host.innerHTML = kind === "songs" ? rows.map((r) => `<a class="rank" href="#/s/${r.song.id}">${medal(r.rank)}
        <span class="tile mini ${theme(r.song.occasion)}"></span>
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

  // ------------------------------------------------------------------ router
  let cleanups = [];
  function onLeave(fn) { cleanups.push(fn); }
  const routes = [
    [/^#\/?$/, home], [/^#\/s\/([\w-]+)$/, songPage], [/^#\/create/, create], [/^#\/job\/([\w-]+)$/, jobPage],
    [/^#\/challenges$/, challengesPage], [/^#\/c\/([\w-]+)$/, challengePage], [/^#\/u\/([\w.-]+)$/, profilePage],
    [/^#\/me$/, mePage], [/^#\/edit$/, editProfile], [/^#\/login/, loginPage], [/^#\/admin$/, adminPage],
    [/^#\/terms$/, () => legal("terms")], [/^#\/privacy$/, () => legal("privacy")],
    [/^#\/inbox$/, inboxPage], [/^#\/explore$/, explorePage], [/^#\/pro$/, proPage], [/^#\/train\/([\w-]+)$/, trainPage],
  ];
  async function router() {
    cleanups.forEach((f) => { try { f(); } catch (_) {} }); cleanups = [];
    closeSheet(); view.classList.remove("full"); view.onclick = null; view.scrollTop = 0;
    const h = (location.hash || "#/").split("?")[0];
    const r = routes.find(([re]) => re.test(h));
    watchInbox(); if (!h.startsWith("#/inbox")) refreshBadge();
    try {
      if (r) await r[1](...h.match(r[0]).slice(1));
      else { setTop("Not found", { back: true }); view.innerHTML = '<div class="empty">Page not found.</div>'; }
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
