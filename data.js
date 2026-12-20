/* VoiceClone Studio: data layer.
 * Real mode talks to Supabase (database, sign-in, storage, live job updates) and the "api" server function.
 * Demo mode (no Supabase settings in config.js) keeps sample data in memory, so the app can be previewed
 * and tested before anything is set up.
 */
(function () {
  "use strict";
  const C = window.APP_CONFIG || {};
  // Forgive common copy-paste mistakes in the Supabase URL: spaces, a trailing slash, or extra
  // paths such as /rest/v1/ or a dashboard link. The app needs just https://<project>.supabase.co
  (function cleanUrl() {
    let u = String(C.SUPABASE_URL || "").trim();
    const dash = u.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
    if (dash) u = `https://${dash[1]}.supabase.co`;
    const m = u.match(/^(https?:\/\/[^/]+)/i);
    if (m) u = m[1];
    C.SUPABASE_URL = u;
    C.SUPABASE_ANON_KEY = String(C.SUPABASE_ANON_KEY || "").trim();
    if (u && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(u)) console.warn("SUPABASE_URL looks unusual:", u);
  })();
  const SONG_COLS = "id,user_id,title,subtitle,lyrics,language,genre,occasion,duration,audio_path,video_path," +
    "is_public,hidden,remix_of,challenge_id,like_count,comment_count,created_at";
  const PROFILE_COLS = "id,username,display_name,bio,is_private,is_pro,created_at";
  const WITH_PROFILE = `${SONG_COLS},profiles!songs_user_id_fkey(username,display_name,is_pro)`;
  const PAGE = 8;

  function errMsg(e) {
    if (!e) return "Something went wrong";
    if (typeof e === "string") return e;
    return e.message || e.error_description || e.error || JSON.stringify(e);
  }
  const must = (res) => { if (res.error) throw new Error(errMsg(res.error)); return res.data; };
  const ext = (blob) => (blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg"
    : blob.type.includes("mpeg") ? "mp3" : blob.type.includes("wav") ? "wav" : "webm");

  // =====================================================================================
  // REAL MODE (Supabase)
  // =====================================================================================
  function realDB() {
    const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
    let me = null;   // { id, username, display_name, ... }

    async function loadMe() {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) { me = null; return null; }
      const { data } = await sb.from("profiles").select(PROFILE_COLS).eq("id", session.user.id).maybeSingle();
      me = data ? { ...data, email: session.user.email } : null;
      return me;
    }
    async function api(action, payload) {
      const { data, error } = await sb.functions.invoke("api", { body: { action, ...payload } });
      if (error) {
        // the function returns {error: "..."} with a 4xx status: surface that message
        let msg = errMsg(error);
        try { const b = await error.context.json(); if (b && b.error) msg = b.error; } catch (_) {}
        throw new Error(msg);
      }
      if (data && data.error) throw new Error(data.error);
      return data;
    }
    const mediaUrl = (path) => path ? sb.storage.from("songs").getPublicUrl(path).data.publicUrl : "";

    return {
      demo: false,
      mediaUrl,
      async init() { await loadMe(); sb.auth.onAuthStateChange(() => loadMe()); return me; },
      me: () => me,
      async refreshMe() { return loadMe(); },
      async signUp({ email, password, username, display_name, birth_year }) {
        const taken = await sb.from("profiles").select("id").eq("username", username).maybeSingle();
        if (taken.data) throw new Error("That username is taken");
        const res = await sb.auth.signUp({ email, password,
          options: { data: { username, display_name, birth_year } } });
        if (res.error) throw new Error(errMsg(res.error));
        await loadMe();
        return { needsConfirm: !res.data.session };
      },
      async signIn(email, password) {
        const res = await sb.auth.signInWithPassword({ email, password });
        if (res.error) throw new Error(errMsg(res.error));
        return loadMe();
      },
      async signOut() { await sb.auth.signOut(); me = null; },

      async feed({ tab = "foryou", lang = "", challenge_id = null, user_id = null, offset = 0 } = {}) {
        let q = sb.from("songs").select(WITH_PROFILE).not("audio_path", "is", null);
        if (lang) q = q.eq("language", lang);
        if (challenge_id) q = q.eq("challenge_id", challenge_id);
        if (user_id) q = q.eq("user_id", user_id);
        else q = q.eq("is_public", true).eq("hidden", false);
        if (tab === "following") {
          if (!me) return [];
          const f = must(await sb.from("follows").select("following_id").eq("follower_id", me.id).eq("approved", true));
          if (!f.length) return [];
          q = q.in("user_id", f.map((r) => r.following_id));
        }
        if (tab === "foryou") {
          const since = new Date(Date.now() - 14 * 864e5).toISOString();
          q = q.gte("created_at", since).order("like_count", { ascending: false }).order("created_at", { ascending: false });
        } else {
          q = q.order("created_at", { ascending: false });
        }
        let rows = must(await q.range(offset, offset + PAGE - 1));
        // "For you" falls back to latest when there's not enough recent activity
        if (tab === "foryou" && rows.length < PAGE && offset === 0 && !user_id && !challenge_id) {
          const more = must(await sb.from("songs").select(WITH_PROFILE).not("audio_path", "is", null)
            .eq("is_public", true).eq("hidden", false).order("created_at", { ascending: false }).limit(PAGE * 2));
          const seen = new Set(rows.map((r) => r.id));
          rows = rows.concat(more.filter((r) => !seen.has(r.id))).slice(0, PAGE * 2);
        }
        return rows;
      },
      async song(id) {
        return must(await sb.from("songs").select(WITH_PROFILE).eq("id", id).maybeSingle());
      },
      async likedSet(ids) {
        if (!me || !ids.length) return new Set();
        const rows = must(await sb.from("likes").select("song_id").eq("user_id", me.id).in("song_id", ids));
        return new Set(rows.map((r) => r.song_id));
      },
      async like(id) { must(await sb.from("likes").insert({ user_id: me.id, song_id: id })); },
      async unlike(id) { must(await sb.from("likes").delete().eq("user_id", me.id).eq("song_id", id)); },

      async comments(songId) {
        return must(await sb.from("comments").select("id,body,created_at,user_id,profiles!comments_user_id_fkey(username,display_name)")
          .eq("song_id", songId).eq("hidden", false).order("created_at", { ascending: true }).limit(200));
      },
      async postComment(songId, body) {
        const r = await api("post_comment", { song_id: songId, body });
        return { ...r.comment, profiles: { username: me.username, display_name: me.display_name } };
      },
      async deleteComment(id) { must(await sb.from("comments").delete().eq("id", id)); },

      async profile(username) {
        const p = must(await sb.from("profiles").select(PROFILE_COLS).eq("username", username).maybeSingle());
        if (!p) return null;
        const stats = must(await sb.rpc("profile_stats", { p_user: p.id }));
        return { ...p, stats };
      },
      async follow(userId) { must(await sb.from("follows").insert({ follower_id: me.id, following_id: userId })); },
      async unfollow(userId) { must(await sb.from("follows").delete().eq("follower_id", me.id).eq("following_id", userId)); },
      async followRequests() {
        return must(await sb.from("follows").select("follower_id,created_at,profiles!follows_follower_id_fkey(username,display_name)")
          .eq("following_id", me.id).eq("approved", false));
      },
      async approve(followerId) { must(await sb.from("follows").update({ approved: true }).eq("follower_id", followerId).eq("following_id", me.id)); },
      async decline(followerId) { must(await sb.from("follows").delete().eq("follower_id", followerId).eq("following_id", me.id)); },
      async updateProfile(fields) {
        const { error } = await sb.from("profiles").update(fields).eq("id", me.id);
        if (error) throw new Error(/tip_url/.test(error.message) ? "That tip link isn't allowed. Use your Ko-fi, Buy Me a Coffee, PayPal.me, Patreon, Liberapay or GitHub Sponsors page." : error.message);
        await loadMe();
      },
      async usage() { return must(await sb.rpc("my_usage")); },

      async voices() { return must(await sb.from("voices").select("*").order("created_at", { ascending: false })); },
      async createVoice({ label, is_self, owner_name, sample, consent, consent_text }) {
        const id = crypto.randomUUID();
        const base = `${me.id}/${id}`;
        const sp = `${base}/sample.${ext(sample)}`;
        const cp = `${base}/consent.${ext(consent)}`;
        must(await sb.storage.from("voices").upload(sp, sample, { contentType: sample.type || "audio/webm" }));
        must(await sb.storage.from("voices").upload(cp, consent, { contentType: consent.type || "audio/webm" }));
        return must(await sb.from("voices").insert({ id, user_id: me.id, label, is_self, owner_name,
          sample_path: sp, consent_path: cp, consent_text }).select().single());
      },
      async deleteVoice(v) {
        const dir = `${me.id}/${v.id}/train`;
        const { data: train } = await sb.storage.from("voices").list(dir, { limit: 100 });
        await sb.storage.from("voices").remove([v.sample_path, v.consent_path, ...(train || []).map((f) => `${dir}/${f.name}`)].filter(Boolean));
        must(await sb.from("voices").delete().eq("id", v.id));   // the worker then deletes any trained model
      },
      // Pro: upload training recordings, then ask the worker to train a model of this voice
      async trainVoice(voice, blobs, onStep) {
        const dir = `${me.id}/${voice.id}/train`;
        const { data: old } = await sb.storage.from("voices").list(dir, { limit: 100 });
        if (old && old.length) await sb.storage.from("voices").remove(old.map((f) => `${dir}/${f.name}`));
        const paths = [];
        for (let i = 0; i < blobs.length; i++) {
          if (onStep) onStep(i + 1, blobs.length);
          const path = `${dir}/${String(i + 1).padStart(2, "0")}.${ext(blobs[i])}`;
          must(await sb.storage.from("voices").upload(path, blobs[i], { contentType: blobs[i].type || "audio/webm", upsert: true }));
          paths.push(path);
        }
        return must(await sb.rpc("request_voice_training", { p_voice: voice.id, p_files: paths }));
      },

      // notifications
      async notifications() {
        return must(await sb.from("notifications")
          .select("id,type,body,read,created_at,song_id,challenge_id,voice_id,actor:profiles!notifications_actor_id_fkey(username,display_name)")
          .order("created_at", { ascending: false }).limit(60));
      },
      async unreadCount() {
        if (!me) return 0;
        const { count, error } = await sb.from("notifications").select("id", { count: "exact", head: true }).eq("read", false);
        return error ? 0 : count || 0;
      },
      async markAllRead() { must(await sb.rpc("mark_notifications_read")); },
      watchNotifications(cb) {
        if (!me) return () => {};
        const ch = sb.channel(`notif-${me.id}-${Math.random().toString(36).slice(2, 10)}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${me.id}` },
            (p) => cb(p.new)).subscribe();
        return () => sb.removeChannel(ch);
      },

      // rankings and Pro plan
      async rankings({ kind = "songs", period = "week", lang = "" } = {}) {
        return must(await sb.rpc("rankings", { p_kind: kind, p_period: period, p_lang: lang || null, p_limit: 50 })) || [];
      },
      async billingPortal() { return (await api("billing_portal", {})).url; },

      async writeLyrics(payload) { return (await api("write_lyrics", payload)).lyrics; },
      async createSong(payload) { return (await api("create_song", payload)).job_id; },
      async job(id) { return must(await sb.from("jobs").select("*").eq("id", id).maybeSingle()); },
      watchJob(id, cb) {
        const ch = sb.channel(`job-${id}-${Math.random().toString(36).slice(2, 10)}`)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "jobs", filter: `id=eq.${id}` },
            (p) => cb(p.new)).subscribe();
        const t = setInterval(async () => { const j = await this.job(id); if (j) cb(j); }, 5000); // backup polling
        return () => { clearInterval(t); sb.removeChannel(ch); };
      },
      async setSongPublic(id, is_public) { must(await sb.from("songs").update({ is_public }).eq("id", id)); },
      async deleteSong(id) { must(await sb.from("songs").delete().eq("id", id)); },

      async challenges() { return must(await sb.from("challenges").select("*").order("starts_at", { ascending: false })); },
      async occasions() { return must(await sb.from("occasions").select("*").order("sort").order("label")); },
      async myRegion() { return me ? must(await sb.rpc("my_region")) : null; },
      async saveOccasion(o, isNew) {
        const row = { ...o, updated_at: new Date().toISOString() };
        must(isNew ? await sb.from("occasions").insert(row) : await sb.from("occasions").update(row).eq("slug", o.slug));
      },
      async saveChallenge(c) {
        const { id, ...row } = c;
        must(id ? await sb.from("challenges").update(row).eq("id", id) : await sb.from("challenges").insert(row));
      },
      async deleteChallenge(id) { must(await sb.from("challenges").delete().eq("id", id)); },
      async challenge(slug) { return must(await sb.from("challenges").select("*").eq("slug", slug).maybeSingle()); },

      async report(r) { must(await sb.from("reports").insert({ ...r, reporter_id: me.id })); },
      async block(userId) { must(await sb.from("blocks").insert({ blocker_id: me.id, blocked_id: userId })); },
      async unblock(userId) { must(await sb.from("blocks").delete().eq("blocker_id", me.id).eq("blocked_id", userId)); },

      async adminReports() {
        const reps = must(await sb.from("reports").select("*").eq("status", "open").order("created_at", { ascending: true }).limit(100));
        const songIds = reps.filter((r) => r.target_type === "song").map((r) => r.target_id);
        const comIds = reps.filter((r) => r.target_type === "comment").map((r) => r.target_id);
        const songs = songIds.length ? must(await sb.from("songs").select("id,title,lyrics,user_id,video_path,audio_path").in("id", songIds)) : [];
        const coms = comIds.length ? must(await sb.from("comments").select("id,body,user_id").in("id", comIds)) : [];
        const userIds = reps.filter((r) => r.target_type === "user").map((r) => r.target_id);
        const users = userIds.length ? must(await sb.from("profiles").select("id,username,display_name").in("id", userIds)) : [];
        const byId = Object.fromEntries([...songs, ...coms, ...users].map((x) => [x.id, x]));
        return reps.map((r) => ({ ...r, target: byId[r.target_id] || null }));
      },
      async adminResolve(id, action) { must(await sb.rpc("admin_resolve", { p_report: id, p_action: action })); },
      async deleteAccount() { await api("delete_account", {}); await sb.auth.signOut(); me = null; },
      async creatorTip(userId) { return must(await sb.rpc("creator_tip", { p_user: userId })) || null; },
      async myTips() { return must(await sb.rpc("my_tips")); },
    };
  }

  // =====================================================================================
  // DEMO MODE (in-memory sample data, nothing leaves the browser)
  // =====================================================================================
  function demoDB() {
    const now = Date.now();
    const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
    const P = {
      ayesha: { id: "u-ayesha", username: "ayesha", display_name: "Ayesha", bio: "Chai, poetry and wedding songs 💛", is_private: false, is_pro: true },
      bilal: { id: "u-bilal", username: "bilal", display_name: "Bilal", bio: "Making rap songs for my friends", is_private: false, is_pro: false },
      maria: { id: "u-maria", username: "maria", display_name: "María", bio: "Canto en español y inglés", is_private: false, is_pro: false },
    };
    const profiles = Object.values(P).map((p) => ({ ...p, created_at: new Date(now - 9e8).toISOString() }));
    const occasions = [{"slug": "birthday", "label": "Birthday", "emoji": "🎂", "kind": "personal", "theme": "birthday", "regions": [], "starts_on": null, "ends_on": null, "prompt_hint": "", "sort": 1, "active": true}, {"slug": "wedding", "label": "Wedding", "emoji": "💍", "kind": "personal", "theme": "wedding", "regions": [], "starts_on": null, "ends_on": null, "prompt_hint": "", "sort": 2, "active": true}, {"slug": "anniversary", "label": "Anniversary", "emoji": "💑", "kind": "personal", "theme": "anniversary", "regions": [], "starts_on": null, "ends_on": null, "prompt_hint": "", "sort": 3, "active": true}, {"slug": "christmas", "label": "Christmas", "emoji": "🎄", "kind": "festival", "theme": "festive", "regions": [], "starts_on": "2026-12-01", "ends_on": "2026-12-26", "prompt_hint": "A warm Christmas song: family, lights, giving and joy. Keep it inclusive and cheerful.", "sort": 10, "active": true}, {"slug": "diwali", "label": "Diwali", "emoji": "🪔", "kind": "festival", "theme": "festive", "regions": ["IN", "NP", "LK", "MY", "SG", "MU", "FJ", "TT", "SR", "GB", "US", "CA", "AU"], "starts_on": "2027-10-15", "ends_on": "2027-11-01", "prompt_hint": "A bright Diwali song: diyas, rangoli, sweets, fireworks and light winning over darkness. Include \"Happy Diwali\".", "sort": 10, "active": true}, {"slug": "eid-ul-adha", "label": "Eid ul-Adha", "emoji": "🐑", "kind": "festival", "theme": "festive", "regions": ["PK", "BD", "IN", "ID", "MY", "AE", "SA", "QA", "KW", "BH", "OM", "EG", "TR", "MA", "DZ", "TN", "JO", "IQ", "AF", "NG", "SN", "IR", "LB", "PS", "YE", "SD", "MV", "BN", "GB", "US", "CA", "AU", "DE", "FR", "NL", "BE", "SE"], "starts_on": "2027-05-01", "ends_on": "2027-05-20", "prompt_hint": "A joyful Eid ul-Adha song: faith, sacrifice, sharing with family and neighbours, and Eid prayers. Include \"Eid Mubarak\".", "sort": 10, "active": true}, {"slug": "eid-ul-fitr", "label": "Eid ul-Fitr", "emoji": "✨", "kind": "festival", "theme": "festive", "regions": ["PK", "BD", "IN", "ID", "MY", "AE", "SA", "QA", "KW", "BH", "OM", "EG", "TR", "MA", "DZ", "TN", "JO", "IQ", "AF", "NG", "SN", "IR", "LB", "PS", "YE", "SD", "MV", "BN", "GB", "US", "CA", "AU", "DE", "FR", "NL", "BE", "SE"], "starts_on": "2027-02-25", "ends_on": "2027-03-14", "prompt_hint": "A joyful Eid ul-Fitr song: the Eid moon, Eid prayers, new clothes, eidi, sweet sewaiyan and hugging family. Include \"Eid Mubarak\".", "sort": 10, "active": true}, {"slug": "fathers-day", "label": "Father's Day", "emoji": "👔", "kind": "festival", "theme": "festive", "regions": [], "starts_on": "2027-06-06", "ends_on": "2027-06-20", "prompt_hint": "A heartfelt Father's Day song thanking dad, with a little humour.", "sort": 10, "active": true}, {"slug": "holi", "label": "Holi", "emoji": "🎨", "kind": "festival", "theme": "festive", "regions": ["IN", "NP", "MU", "FJ", "GB", "US", "CA", "AU", "SR", "TT"], "starts_on": "2027-03-08", "ends_on": "2027-03-23", "prompt_hint": "A playful Holi song: colours, water balloons, gujiya, music and friends. Include \"Happy Holi\".", "sort": 10, "active": true}, {"slug": "independence-in", "label": "Independence Day", "emoji": "🇮🇳", "kind": "festival", "theme": "festive", "regions": ["IN"], "starts_on": "2027-08-01", "ends_on": "2027-08-15", "prompt_hint": "A proud, uplifting India Independence Day song (15 August): the tricolour, unity and hope.", "sort": 10, "active": true}, {"slug": "independence-pk", "label": "Independence Day", "emoji": "🇵🇰", "kind": "festival", "theme": "festive", "regions": ["PK"], "starts_on": "2027-08-01", "ends_on": "2027-08-14", "prompt_hint": "A proud, uplifting Pakistan Independence Day song (14 August): green and white flags, unity and hope. Include \"Pakistan Zindabad\".", "sort": 10, "active": true}, {"slug": "lunar-new-year", "label": "Lunar New Year", "emoji": "🧧", "kind": "festival", "theme": "festive", "regions": ["CN", "TW", "HK", "MO", "SG", "MY", "VN", "KR", "ID", "PH", "TH"], "starts_on": "2027-01-20", "ends_on": "2027-02-12", "prompt_hint": "A Lunar New Year song: reunion dinner, red envelopes, good luck and prosperity for the new year.", "sort": 10, "active": true}, {"slug": "mothers-day", "label": "Mother's Day", "emoji": "💐", "kind": "festival", "theme": "festive", "regions": [], "starts_on": "2027-04-25", "ends_on": "2027-05-09", "prompt_hint": "A loving Mother's Day song thanking mum for everything she does.", "sort": 10, "active": true}, {"slug": "mothers-day-uk", "label": "Mother's Day", "emoji": "💐", "kind": "festival", "theme": "festive", "regions": ["GB", "IE"], "starts_on": "2027-02-21", "ends_on": "2027-03-07", "prompt_hint": "A loving Mother's Day song thanking mum for everything she does.", "sort": 10, "active": true}, {"slug": "new-year", "label": "New Year", "emoji": "🎆", "kind": "festival", "theme": "festive", "regions": [], "starts_on": "2026-12-20", "ends_on": "2027-01-03", "prompt_hint": "A hopeful New Year song: counting down, fresh starts and wishes for the year ahead.", "sort": 10, "active": true}, {"slug": "nowruz", "label": "Nowruz", "emoji": "🌷", "kind": "festival", "theme": "festive", "regions": ["IR", "AF", "TJ", "AZ", "UZ", "KZ", "KG", "TM", "IQ", "TR"], "starts_on": "2027-03-06", "ends_on": "2027-03-24", "prompt_hint": "A fresh Nowruz song: spring, new beginnings, the haft-sin table and family visits. Include \"Nowruz Mubarak\".", "sort": 10, "active": true}, {"slug": "ramadan", "label": "Ramadan", "emoji": "🌙", "kind": "festival", "theme": "festive", "regions": ["PK", "BD", "IN", "ID", "MY", "AE", "SA", "QA", "KW", "BH", "OM", "EG", "TR", "MA", "DZ", "TN", "JO", "IQ", "AF", "NG", "SN", "IR", "LB", "PS", "YE", "SD", "MV", "BN", "GB", "US", "CA", "AU", "DE", "FR", "NL", "BE", "SE"], "starts_on": "2027-02-01", "ends_on": "2027-03-08", "prompt_hint": "A peaceful Ramadan song: fasting, sehri and iftar with family, prayer, kindness and gratitude. Respectful and gentle.", "sort": 10, "active": true}, {"slug": "valentines", "label": "Valentine's Day", "emoji": "💘", "kind": "festival", "theme": "anniversary", "regions": [], "starts_on": "2027-02-01", "ends_on": "2027-02-14", "prompt_hint": "A sweet, romantic Valentine's song for someone special. Keep it tender and suitable for all ages.", "sort": 10, "active": true}, {"slug": "graduation", "label": "Graduation", "emoji": "🎓", "kind": "festival", "theme": "festive", "regions": [], "starts_on": null, "ends_on": null, "prompt_hint": "A proud graduation song: hard work paid off, the future is bright. Congratulate the graduate by name.", "sort": 20, "active": true}, {"slug": "new-baby", "label": "New baby", "emoji": "👶", "kind": "festival", "theme": "festive", "regions": [], "starts_on": null, "ends_on": null, "prompt_hint": "A gentle, joyful song welcoming a new baby to the family, with blessings for a happy life.", "sort": 21, "active": true}];
    const challenges = [
      { id: "c1", slug: "birthday-wishes", title: "Best birthday song", description: "Make the sweetest birthday song for someone you love.", regions: [], occasion: "birthday", active: true, starts_at: new Date(now - 864e5 * 3).toISOString(), ends_at: new Date(now + 864e5 * 27).toISOString() },
      { id: "c2", slug: "mehndi-night", title: "Mehndi night anthem", description: "A dholki-ready song for the best mehndi of the year.", regions: ["PK", "IN", "BD", "GB", "US", "CA", "AE"], occasion: "wedding", active: true, starts_at: new Date(now - 864e5 * 2).toISOString(), ends_at: new Date(now + 864e5 * 28).toISOString() },
      { id: "c3", slug: "eid-mubarak", title: "Eid Mubarak song", description: "Wish your family and friends Eid Mubarak in your own voice.", regions: ["PK", "BD", "IN", "AE", "SA", "GB", "US"], occasion: "eid-ul-fitr", active: true, starts_at: "2027-02-25T00:00:00Z", ends_at: "2027-03-16T00:00:00Z" },
      { id: "c4", slug: "new-year-2027", title: "New Year 2027 anthem", description: "Ring in 2027 with a song in your own voice.", regions: [], occasion: "new-year", active: true, starts_at: "2026-12-20T00:00:00Z", ends_at: "2027-01-05T00:00:00Z" },
      { id: "c5", slug: "christmas-2026", title: "Christmas carol", description: "Sing a merry Christmas song for your family and friends.", regions: [], occasion: "christmas", active: true, starts_at: "2026-12-10T00:00:00Z", ends_at: "2026-12-27T00:00:00Z" },
      { id: "c6", slug: "diwali-2027", title: "Diwali lights", description: "Light up Diwali with a song for your loved ones.", regions: ["IN", "NP", "GB", "US"], occasion: "diwali", active: true, starts_at: "2027-10-15T00:00:00Z", ends_at: "2027-11-03T00:00:00Z" },
    ];
    const mk = (o) => ({ id: uid(), lyrics: "", duration: 60, audio_path: "demo", video_path: null, is_public: true, hidden: false,
      remix_of: null, challenge_id: null, like_count: 0, comment_count: 0, created_at: new Date(now - Math.random() * 6e8).toISOString(), ...o });
    let songs = [
      mk({ user_id: "u-ayesha", title: "Sara & Ali", subtitle: "Mehndi / Dholki", occasion: "wedding", genre: "Desi pop", language: "Urdu", like_count: 214, comment_count: 3, challenge_id: "c2",
        lyrics: "[Verse]\nDhol baje aur rang uthe\nSitaare bhi aaj jhoom uthe\n[Chorus]\nSara aur Ali, saath rahein sada\nPyaar ka yeh rishta hai Khuda ki ada" }),
      mk({ user_id: "u-bilal", title: "Happy Birthday, Hamza", subtitle: "A song from Bilal", occasion: "birthday", genre: "Rap / Hip-hop", language: "English", like_count: 98, comment_count: 1, challenge_id: "c1",
        lyrics: "[Verse]\nTwenty-one and the city is yours\nKnocking down every single door\n[Chorus]\nHappy birthday, Hamza, turn it up\nRaise the beat and fill the cup" }),
      mk({ user_id: "u-maria", title: "Para mi abuela", subtitle: "Una canción de cumpleaños", occasion: "birthday", genre: "Romantic", language: "Spanish", like_count: 57,
        lyrics: "[Verso]\nTus manos cuentan mil historias\nTu risa llena la casa de gloria\n[Coro]\nFeliz cumpleaños, abuela, mi luz" }),
      mk({ user_id: "u-ayesha", title: "Eid Mubarak, Ammi", subtitle: "With love", occasion: "custom", genre: "Sufi", language: "Urdu", like_count: 31, challenge_id: "c3",
        lyrics: "[Verse]\nChaand raat ki roshni mein\nAmmi ki duaon ka saaya\n[Chorus]\nEid Mubarak, Eid Mubarak" }),
    ];
    const comments = [
      { id: uid(), song_id: songs[0].id, user_id: "u-bilal", body: "This is so beautiful 😭", created_at: new Date(now - 4e6).toISOString(), hidden: false },
      { id: uid(), song_id: songs[0].id, user_id: "u-maria", body: "Love the dhol!", created_at: new Date(now - 3e6).toISOString(), hidden: false },
      { id: uid(), song_id: songs[0].id, user_id: "u-ayesha", body: "Thank you both ❤️", created_at: new Date(now - 2e6).toISOString(), hidden: false },
      { id: uid(), song_id: songs[1].id, user_id: "u-ayesha", body: "Hamza is going to love this", created_at: new Date(now - 1e6).toISOString(), hidden: false },
    ];
    let likes = new Set(), follows = [], blocks = [], voices = [], jobs = {}, reports = [];
    let me = null, used = 0, pro = false;
    let notes = [];
    const listeners = new Set();
    function note(n) {
      const row = { id: uid(), read: false, created_at: new Date().toISOString(), song_id: null, challenge_id: null, voice_id: null, body: "", actor: null, ...n };
      notes.unshift(row); listeners.forEach((cb) => cb(row));
    }
    const seedNotes = () => {
      if (notes.length) return;
      note({ type: "challenge", challenge_id: "c3", body: "Eid Mubarak song" });
      note({ type: "follow", actor: { username: "maria", display_name: "María" } });
      note({ type: "like", actor: { username: "ayesha", display_name: "Ayesha" }, song_id: songs[1].id });
    };
    const withP = (s) => ({ ...s, profiles: profiles.find((p) => p.id === s.user_id) });
    const visible = (s) => (s.is_public && !s.hidden && !blocks.includes(s.user_id)) || (me && s.user_id === me.id);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));

    return {
      demo: true,
      mediaUrl: () => "",
      async init() { return me; },
      me: () => me,
      async refreshMe() { return me; },
      async signUp({ email, username, display_name, birth_year }) {
        if (new Date().getFullYear() - Number(birth_year) < 13) throw new Error("You must be at least 13 to use this app");
        if (profiles.some((p) => p.username === username)) throw new Error("That username is taken");
        me = { id: "u-me", username, display_name: display_name || username, bio: "", email,
          is_private: new Date().getFullYear() - Number(birth_year) < 18, is_pro: false, created_at: new Date().toISOString() };
        profiles.push(me);
        return { needsConfirm: false };
      },
      async signIn(email) {
        if (!me) await this.signUp({ email, username: "demo_user", display_name: "Demo user", birth_year: 1995 });
        return me;
      },
      async signOut() { me = null; },
      async feed({ tab = "foryou", lang = "", challenge_id = null, user_id = null, offset = 0 } = {}) {
        let r = songs.filter((s) => (user_id ? s.user_id === user_id && (s.is_public || (me && me.id === user_id)) : visible(s)));
        if (lang) r = r.filter((s) => s.language === lang);
        if (challenge_id) r = r.filter((s) => s.challenge_id === challenge_id);
        if (tab === "following") r = r.filter((s) => follows.some((f) => f.following_id === s.user_id && f.approved));
        r = r.slice().sort(tab === "foryou" ? (a, b) => b.like_count - a.like_count : (a, b) => b.created_at.localeCompare(a.created_at));
        return r.slice(offset, offset + PAGE).map(withP);
      },
      async song(id) { const s = songs.find((x) => x.id === id); return s && visible(s) ? withP(s) : null; },
      async likedSet(ids) { return new Set(ids.filter((i) => likes.has(i))); },
      async like(id) { likes.add(id); songs.find((s) => s.id === id).like_count++; },
      async unlike(id) { likes.delete(id); songs.find((s) => s.id === id).like_count--; },
      async comments(songId) {
        return comments.filter((c) => c.song_id === songId && !c.hidden && !blocks.includes(c.user_id))
          .map((c) => ({ ...c, profiles: profiles.find((p) => p.id === c.user_id) }));
      },
      async postComment(songId, body) {
        await wait(300);
        if (/\b(idiot|stupid|hate you)\b/i.test(body)) throw new Error("Please keep comments kind. Try rewording it.");
        const c = { id: uid(), song_id: songId, user_id: me.id, body, created_at: new Date().toISOString(), hidden: false };
        comments.push(c); songs.find((s) => s.id === songId).comment_count++;
        return { ...c, profiles: me };
      },
      async deleteComment(id) { const i = comments.findIndex((c) => c.id === id); if (i >= 0) comments.splice(i, 1); },
      async profile(username) {
        const p = profiles.find((x) => x.username === username);
        if (!p) return null;
        const f = me && follows.find((x) => x.follower_id === me.id && x.following_id === p.id);
        return { ...p, stats: {
          followers: follows.filter((x) => x.following_id === p.id && x.approved).length + (p.id === "u-ayesha" ? 1200 : 40),
          following: follows.filter((x) => x.follower_id === p.id && x.approved).length + 12,
          songs: songs.filter((s) => s.user_id === p.id && s.is_public).length,
          i_follow: f ? (f.approved ? "yes" : "pending") : null, i_blocked: blocks.includes(p.id) } };
      },
      async follow(userId) { const p = profiles.find((x) => x.id === userId); follows.push({ follower_id: me.id, following_id: userId, approved: !p.is_private }); },
      async unfollow(userId) { follows = follows.filter((f) => !(f.follower_id === me.id && f.following_id === userId)); },
      async followRequests() { return []; },
      async approve() {}, async decline() {},
      async updateProfile(fields) { Object.assign(me, fields); },
      async creatorTip(userId) {
        if (blocks.includes(userId)) return null;
        if (userId === "u-ayesha") return { url: "https://ko-fi.com/ayesha_sings", site: "Ko-fi" };
        if (me && userId === me.id && me.tip_url) return { url: me.tip_url, site: "Ko-fi" };
        return null;
      },
      async myTips() { return { tip_url: me?.tip_url || null, can_add: true, blocked: false, is_minor: false, live: !!me?.tip_url }; },
      async usage() {
        return { is_pro: pro, paid: pro, used, limit: pro ? 60 : 5, max_seconds: pro ? 180 : 60, is_admin: true,
          trainings_left: 3, subscription: pro ? { status: "active", provider: "paddle", cancel_at_period_end: false,
            current_period_end: new Date(Date.now() + 30 * 864e5).toISOString() } : null };
      },
      async demoUpgrade() { await wait(500); pro = true; if (me) me.is_pro = true; note({ type: "pro" }); },
      async billingPortal() { throw new Error("Demo mode: plan management opens your payment provider's page."); },
      async voices() { return voices; },
      async createVoice(v) { await wait(400); const nv = { id: uid(), user_id: me.id, label: v.label, is_self: v.is_self, owner_name: v.owner_name, model_status: "none", created_at: new Date().toISOString() }; voices.unshift(nv); return nv; },
      async trainVoice(voice, blobs, onStep) {
        if (!pro) throw new Error("A trained voice is part of Pro. Upgrade to Pro to use it.");
        if (blobs.length < 5) throw new Error("Please record at least 5 clips (20 at most).");
        for (let i = 0; i < blobs.length; i++) { if (onStep) onStep(i + 1, blobs.length); await wait(120); }
        const v = voices.find((x) => x.id === voice.id); v.model_status = "training";
        setTimeout(() => { v.model_status = "ready"; v.trained_at = new Date().toISOString(); note({ type: "voice_ready", voice_id: v.id }); }, 2500);
        return uid();
      },
      async notifications() { seedNotes(); return notes.map((n) => ({ ...n })); },
      async unreadCount() { if (!me) return 0; seedNotes(); return notes.filter((n) => !n.read).length; },
      async markAllRead() { notes.forEach((n) => (n.read = true)); },
      watchNotifications(cb) { listeners.add(cb); return () => listeners.delete(cb); },
      async rankings({ kind = "songs", lang = "" } = {}) {
        const pool = songs.filter((s) => s.is_public && !s.hidden && (!lang || s.language === lang) && !blocks.includes(s.user_id));
        const scored = pool.map((s) => ({ s, score: s.like_count + 2 * s.comment_count })).filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score);
        if (kind === "creators") {
          const by = {};
          scored.forEach(({ s, score }) => { const u = (by[s.user_id] ||= { score: 0, songs: 0, top_song_id: s.id }); u.score += score; u.songs++; });
          return Object.entries(by).sort((a, b) => b[1].score - a[1].score).map(([id, u], i) => {
            const p = profiles.find((x) => x.id === id);
            return { rank: i + 1, ...u, user: { id, username: p.username, display_name: p.display_name, is_pro: p.is_pro } };
          });
        }
        return scored.map(({ s, score }, i) => ({ rank: i + 1, score, song: withP(s) }));
      },
      async deleteVoice(v) { voices = voices.filter((x) => x.id !== v.id); },
      async writeLyrics(p) {
        await wait(700);
        const n = (p.details && (p.details.name || p.details.couple || p.details.partner)) || "you";
        if (p.occasion === "birthday") return `[Verse]\nCandles glowing, a brand new year\nAll your people gathered here\n\n[Chorus]\nHappy birthday, ${n}, sing it loud\nYou're the reason we're all so proud`;
        if (p.occasion === "wedding") return `[Verse]\nThe lights are bright, the music plays\nTwo hearts begin their brand new days\n\n[Chorus]\n${n}, here's to love\nBlessings shining from above`;
        const occ = occasions.find((o) => o.slug === p.occasion && o.kind === "festival");
        if (occ) return `[Verse]\n${occ.label} is here, the lights are bright\nFamily and friends together tonight\n\n[Chorus]\nHappy ${occ.label}${p.details?.to ? `, ${p.details.to}` : ""}, sing along\nThis is our ${occ.label} song`;
        return `[Verse]\nEvery road leads back to ${p.topic || "home"}\nEvery song I sing is never alone\n\n[Chorus]\nTurn it up and let it shine\nThis little song is yours and mine`;
      },
      async createSong(p) {
        if (used >= 5) throw new Error("You have used all 5 songs for this month. Upgrade to Pro for more.");
        await wait(400);
        const id = uid(); used++;
        jobs[id] = { id, status: "queued", progress: "Waiting for the song engine…", params: p, song_id: null };
        const steps = ["Composing the music…", "Separating the vocals…", "Singing it in your voice…", "Mixing and polishing…", "Making your share video…"];
        steps.forEach((m, i) => setTimeout(() => { jobs[id].status = "processing"; jobs[id].progress = m; }, 900 * (i + 1)));
        setTimeout(() => {
          const s = mk({ user_id: me.id, title: p.title, subtitle: p.subtitle, occasion: p.occasion, genre: p.genre, language: p.language,
            lyrics: p.lyrics, is_public: p.is_public !== false, challenge_id: p.challenge_id || null, remix_of: p.remix_of || null,
            created_at: new Date().toISOString() });
          songs.unshift(s);
          Object.assign(jobs[id], { status: "done", progress: "Done", song_id: s.id });
          note({ type: "song_ready", song_id: s.id, body: s.title });
        }, 900 * (steps.length + 1));
        return id;
      },
      async job(id) { return jobs[id] ? { ...jobs[id] } : null; },
      watchJob(id, cb) { const t = setInterval(() => jobs[id] && cb({ ...jobs[id] }), 400); return () => clearInterval(t); },
      async setSongPublic(id, v) { songs.find((s) => s.id === id).is_public = v; },
      async deleteSong(id) { songs = songs.filter((s) => s.id !== id); },
      async challenges() { return challenges; },
      async occasions() { return occasions.map((o) => ({ ...o })); },
      async myRegion() { return me ? me.region || null : null; },
      async saveOccasion(o, isNew) {
        const i = occasions.findIndex((x) => x.slug === o.slug);
        if (isNew && i >= 0) throw new Error("An occasion with that short name already exists.");
        if (i >= 0) occasions[i] = { ...occasions[i], ...o }; else occasions.push({ sort: 100, active: true, ...o });
      },
      async saveChallenge(c) {
        if (c.id) Object.assign(challenges.find((x) => x.id === c.id), c);
        else challenges.unshift({ ...c, id: uid() });
      },
      async deleteChallenge(id) { const i = challenges.findIndex((x) => x.id === id); if (i >= 0) challenges.splice(i, 1); },
      async challenge(slug) { return challenges.find((c) => c.slug === slug) || null; },
      async report(r) { reports.push({ ...r, id: uid(), status: "open", created_at: new Date().toISOString(), reporter_id: me.id });
        if (r.target_type === "song" && ["voice_without_consent", "minor_safety"].includes(r.reason)) songs.find((s) => s.id === r.target_id).hidden = true; },
      async block(userId) { blocks.push(userId); follows = follows.filter((f) => !(f.following_id === userId || f.follower_id === userId)); },
      async unblock(userId) { blocks = blocks.filter((b) => b !== userId); },
      async adminReports() {
        return reports.filter((r) => r.status === "open").map((r) => ({ ...r,
          target: r.target_type === "song" ? songs.find((s) => s.id === r.target_id)
            : r.target_type === "user" ? profiles.find((p) => p.id === r.target_id) : comments.find((c) => c.id === r.target_id) }));
      },
      async adminResolve(id, action) {
        const r = reports.find((x) => x.id === id); r.status = action === "hide" ? "actioned" : "dismissed";
        const t = r.target_type === "song" ? songs.find((s) => s.id === r.target_id) : comments.find((c) => c.id === r.target_id);
        if (t) t.hidden = action === "hide";
      },
      async deleteAccount() { songs = songs.filter((s) => s.user_id !== me.id); me = null; },
    };
  }

  window.DB = C.SUPABASE_URL && C.SUPABASE_ANON_KEY && window.supabase ? realDB() : demoDB();
})();
