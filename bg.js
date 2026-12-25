/* Backgrounds: colourful animated loops (drawn live here) and still pictures (bg/*.jpg).
   The worker's backgrounds.py renders the same designs into the share video, using the same
   maths and the same seeded random layouts, so what people pick is what they get. */
(function () {
  "use strict";
  const LOOP = 8, TAU = Math.PI * 2, FIELD = 8;
  const PRESETS = {
    aurora: ["Aurora", "anim"], candy: ["Candy Swirl", "anim"], neon: ["Neon Waves", "anim"], confetti: ["Confetti Party", "anim"],
    hearts: ["Floating Hearts", "anim"], bokeh: ["Golden Bokeh", "anim"], galaxy: ["Galaxy", "anim"], lanterns: ["Lantern Night", "anim"],
    synthwave: ["Retro Sunset", "anim"], neonlights: ["Neon Lights", "anim"],
    neonglow: ["Neon Glow", "anim"], neonsweep: ["Neon Sweep", "anim"], neonflow: ["Neon Flow", "anim"],
    peach: ["Peach Glow", "still"], ocean: ["Ocean Glass", "still"], memphis: ["Memphis Pop", "still"], blossom: ["Blossom", "still"],
    royal: ["Royal Gold", "still"], city: ["City Lights", "still"], rainbow: ["Rainbow Waves", "still"], starry: ["Starry Night", "still"],
    holo: ["Holo Mist", "still"], lightsweep: ["Light Sweep", "still"], midnight: ["Midnight Neon", "still"],
  };
  const THEME_DEFAULT = { birthday: "confetti", wedding: "bokeh", anniversary: "hearts", festive: "lanterns", custom: "aurora" };

  function mulberry32(a) {
    return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgba = (h, a) => { const c = hex(h); return `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`; };
  const cache = {};
  function parts(name, n, maker, seed) {
    const k = name + n + ":" + seed;
    if (!cache[k]) { const r = mulberry32(seed); cache[k] = Array.from({ length: n }, () => maker(r)); }
    return cache[k];
  }
  function vgrad(ctx, w, h, stops) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    stops.forEach(([p, c]) => g.addColorStop(Math.min(Math.max(p, 0), 1), c));
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  function sprite(ctx, x, y, r, col, a, stops = [[0, 1], [0.6, 0.6], [1, 0]], add = false) {
    if (r <= 0 || a <= 0.003) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([p, v]) => g.addColorStop(p, rgba(col, a * v)));
    ctx.globalCompositeOperation = add ? "lighter" : "source-over"; ctx.globalAlpha = 1;
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }
  function poly(ctx, pts, col, a = 1, closed = true, thick = 0) {
    ctx.globalAlpha = a; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (closed) ctx.closePath();
    if (thick) { ctx.strokeStyle = col; ctx.lineWidth = thick; ctx.lineJoin = ctx.lineCap = "round"; ctx.stroke(); }
    else { ctx.fillStyle = col; ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  const circ = (cx, cy, r, n = 28) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i * TAU / n), cy + r * Math.sin(i * TAU / n)]);
  function glowLines(ctx, lines, width, alpha) {
    ctx.globalCompositeOperation = "lighter"; ctx.lineCap = ctx.lineJoin = "round";
    for (const [mult, a] of [[2.2, 0.10], [1.2, 0.18], [0.6, 0.30]])
      for (const [pts, col] of lines) {
        ctx.strokeStyle = rgba(col, a * alpha); ctx.lineWidth = width * mult; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
      }
    ctx.globalCompositeOperation = "source-over";
  }

  // ---------------------------------------------------------------- low-res colour fields
  const fieldCanvas = document.createElement("canvas");
  function field(ctx, w, h, fn) {
    const fw = Math.max(Math.floor(w / FIELD), 2), fh = Math.max(Math.floor(h / FIELD), 2);
    if (fieldCanvas.width !== fw || fieldCanvas.height !== fh) { fieldCanvas.width = fw; fieldCanvas.height = fh; }
    const fc = fieldCanvas.getContext("2d"); const img = fc.createImageData(fw, fh); const d = img.data; const px = [0, 0, 0];
    for (let j = 0; j < fh; j++) { const v = (j + 0.5) / fh;
      for (let i = 0; i < fw; i++) { const u = (i + 0.5) / fw; fn(u, v, px); const o = (j * fw + i) * 4;
        d[o] = px[0]; d[o + 1] = px[1]; d[o + 2] = px[2]; d[o + 3] = 255; } }
    fc.putImageData(img, 0, 0);
    ctx.globalCompositeOperation = "source-over"; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(fieldCanvas, 0, 0, w, h);
  }
  function grad1(stops, v, out) {   // vertical gradient colour at v
    for (let k = 1; k < stops.length; k++) if (v <= stops[k][0] || k === stops.length - 1) {
      const [p0, c0] = stops[k - 1], [p1, c1] = stops[k]; const f = Math.min(Math.max((v - p0) / (p1 - p0 || 1), 0), 1);
      const a = hex(c0), b = hex(c1); out[0] = a[0] + (b[0] - a[0]) * f; out[1] = a[1] + (b[1] - a[1]) * f; out[2] = a[2] + (b[2] - a[2]) * f; return out;
    }
    return out;
  }
  const RIB = [["#2de2c4", 0.30, 0.07, 1.1, 1, 0.0, 0.07], ["#7cff6b", 0.42, 0.06, 0.8, 2, 1.7, 0.05],
    ["#b45cff", 0.24, 0.05, 1.4, 1, 3.1, 0.06], ["#ff5cc8", 0.55, 0.04, 1.7, 1, 4.4, 0.035]].map((r) => [hex(r[0]), ...r.slice(1)]);
  const AUR_BG = [[0, "#050826"], [0.55, "#0a1a3c"], [1, "#03101f"]];
  function aurora(ctx, t, w, h) {
    const P = TAU * t / LOOP;
    field(ctx, w, h, (u, v, px) => {
      grad1(AUR_BG, v, px);
      for (const [c, yc, amp, f, n, ph, wid] of RIB) {
        const yk = yc + amp * Math.sin(TAU * f * u + n * P + ph) + 0.025 * Math.sin(TAU * 2.3 * u - (n + 1) * P);
        const d = v - yk, ww = d < 0 ? wid * 2.6 : wid * 0.55; const s2 = Math.sin(TAU * 4 * u + n * P + ph * 2);
        const k = Math.exp(-(d / ww) * (d / ww)) * (0.55 + 0.45 * s2 * s2) * 0.85;
        px[0] += c[0] * k; px[1] += c[1] * k; px[2] += c[2] * k;
      }
    });
    stars(ctx, t, w / 720, w, h, 70, 51, 0.6);
  }
  const CANDY = [["#ff4d8d", 0.30, 0.25, 0.22, 0.18, 1, 1, 0.0, 1.1, 0.42], ["#ff9f43", 0.70, 0.30, 0.20, 0.22, 1, 2, 1.3, 2.0, 0.40],
    ["#8e5cff", 0.40, 0.70, 0.25, 0.20, 2, 1, 2.6, 0.4, 0.45], ["#ffd93d", 0.75, 0.75, 0.18, 0.16, 1, 1, 3.9, 4.4, 0.32],
    ["#3dd6ff", 0.20, 0.55, 0.15, 0.25, 1, 2, 5.0, 3.3, 0.34]].map((r) => [hex(r[0]), ...r.slice(1)]);
  function candy(ctx, t, w, h) {
    const P = TAU * t / LOOP, asp = w / h;
    const cs = CANDY.map(([c, x, y, ax, ay, nx, ny, px, py, r]) => [c, x + ax * Math.sin(nx * P + px), y + ay * Math.sin(ny * P + py), r]);
    const sx = 0.5 + 0.2 * Math.sin(P);
    field(ctx, w, h, (u, v, out) => {
      let r = 0, g = 0, b = 0, den = 1e-3;
      for (const [c, cx, cy, rr] of cs) { const du = (u - cx) * asp, dv = v - cy; const k = Math.exp(-(du * du + dv * dv) / (rr * rr) * 2.2);
        r += c[0] * k; g += c[1] * k; b += c[2] * k; den += k; }
      const sh = Math.exp(-((u - sx) * (u - sx) + (v - 0.3) * (v - 0.3)) / 0.05) * 40;
      out[0] = Math.min(r / den + sh, 255); out[1] = Math.min(g / den + sh, 255); out[2] = Math.min(b / den + sh, 255);
    });
  }
  const GAL_BG = [[0, "#04021a"], [0.5, "#120a35"], [1, "#05021a"]];
  const CLOUDS = [["#8a3dff", 0.35, 0.35, 0.10, 0.0, 0.30], ["#2e6bff", 0.65, 0.55, 0.12, 2.1, 0.28], ["#ff3da8", 0.45, 0.72, 0.09, 4.2, 0.22]].map((r) => [hex(r[0]), ...r.slice(1)]);
  function galaxy(ctx, t, w, h) {
    const P = TAU * t / LOOP, asp = w / h;
    const cl = CLOUDS.map(([c, x, y, rr, ph, a]) => [c, x + 0.06 * Math.cos(P + ph), y + 0.05 * Math.sin(P + ph), rr, ph, a]);
    field(ctx, w, h, (u, v, px) => {
      grad1(GAL_BG, v, px);
      for (const [c, cx, cy, rr, ph, a] of cl) {
        const du = (u - cx) * asp, dv = v - cy; const g = Math.exp(-(du * du + dv * dv) / rr * 3.0);
        const mod = 0.6 + 0.4 * Math.sin(9 * u + 5 * v + P + ph) * Math.sin(6 * v - 4 * u - P); const k = g * mod * a * 3.4;
        px[0] = Math.min(px[0] + c[0] * k, 255); px[1] = Math.min(px[1] + c[1] * k, 255); px[2] = Math.min(px[2] + c[2] * k, 255);
      }
    });
    stars(ctx, t, w / 720, w, h, 170, 41, 1);
  }

  // ---------------------------------------------------------------- particles
  const STAR_COLS = ["#ffffff", "#cfe0ff", "#ffd6f2", "#fff3c4"];
  function stars(ctx, t, s, W, H, n, seed, hf) {
    const P = TAU * t / LOOP;
    for (const [x, y, sz, k, ph, col] of parts("stars", n, (r) => [r(), r() * hf, 0.6 + r() * 1.8, 1 + Math.floor(r() * 4), r() * TAU, STAR_COLS[Math.floor(r() * 4)]], seed))
      sprite(ctx, x * W, y * H, sz * 2.2 * s, col, 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(k * P + ph)), [[0, 1], [0.25, 0.8], [1, 0]], true);
  }
  function sparkles(ctx, t, s, W, H, n, seed, col) {
    const P = TAU * t / LOOP;
    for (const [x, y, sz, k, ph] of parts("spark", n, (r) => [r(), r(), 3 + r() * 6, 1 + Math.floor(r() * 3), r() * TAU], seed)) {
      const a = Math.max(Math.sin(k * P + ph), 0) ** 2; if (a < 0.02) continue;
      const cx = x * W, cy = y * H, L = sz * s * 2.2;
      sprite(ctx, cx, cy, sz * s * 1.6, col, a * 0.7, undefined, true);
      poly(ctx, [[cx - L, cy], [cx + L, cy]], col, a, false, Math.max(1.2 * s, 1));
      poly(ctx, [[cx, cy - L], [cx, cy + L]], col, a, false, Math.max(1.2 * s, 1));
    }
  }
  const CONF_PAL = ["#ffffff", "#ffe66d", "#4ecdc4", "#7c5cff", "#ff3d77", "#2ec4ff", "#b8ff5c"];
  function confetti(ctx, t, w, h) {
    const s = w / 720, P = TAU * t / LOOP;
    vgrad(ctx, w, h, [[0, "#ff5e8a"], [0.5, "#ff8a5c"], [1, "#ffc65c"]]);
    sprite(ctx, w * 0.2, h * 0.25, w * 0.6, "#ffffff", 0.22, undefined, true);
    sprite(ctx, w * 0.85, h * 0.8, w * 0.55, "#ffffff", 0.18, undefined, true);
    const ps = parts("confetti", 80, (r) => ({ x: r(), y: r(), c: 1 + Math.floor(r() * 2), sw: 10 + r() * 24, sn: 1 + Math.floor(r() * 3), ph: r() * TAU,
      rot: r() * TAU, rn: (r() < 0.5 ? -1 : 1) * (1 + Math.floor(r() * 3)), fl: 1 + Math.floor(r() * 3), w: 16 + r() * 16, hr: 0.45 + r() * 0.3,
      col: CONF_PAL[Math.floor(r() * CONF_PAL.length)], circ: r() < 0.25 }), 11);
    for (const p of ps) {
      const y = ((p.y + p.c * t / LOOP) % 1) * (h + 60 * s) - 30 * s, x = p.x * w + p.sw * s * Math.sin(p.sn * P + p.ph);
      if (p.circ) { poly(ctx, circ(x, y, p.w * 0.4 * s, 14), p.col, 0.95); continue; }
      const a = p.rot + p.rn * P, fl = Math.max(Math.abs(Math.cos(p.fl * P + p.ph)), 0.15), pw = p.w * s * fl, ph = p.w * p.hr * s;
      const ca = Math.cos(a), sa = Math.sin(a);
      poly(ctx, [[-pw / 2, -ph / 2], [pw / 2, -ph / 2], [pw / 2, ph / 2], [-pw / 2, ph / 2]].map(([dx, dy]) => [x + ca * dx - sa * dy, y + sa * dx + ca * dy]), p.col, 0.95);
    }
  }
  function heart(cx, cy, size, rot, n = 30) {
    const k = size / 32, ca = Math.cos(rot), sa = Math.sin(rot);
    return Array.from({ length: n }, (_, i) => { const th = i * TAU / n; const hx = 16 * Math.sin(th) ** 3;
      const hy = -(13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th));
      return [cx + k * (ca * hx - sa * hy), cy + k * (sa * hx + ca * hy)]; });
  }
  const HEART_PAL = ["#ffffff", "#ffd1e3", "#ff4d8d", "#ff9ec7"];
  function hearts(ctx, t, w, h) {
    const s = w / 720, P = TAU * t / LOOP;
    vgrad(ctx, w, h, [[0, "#ff7eb3"], [0.55, "#e0457b"], [1, "#6a1b5e"]]);
    for (const [x, y, rr, n, ph] of parts("hbokeh", 14, (r) => [r(), r(), 40 + r() * 80, 1 + Math.floor(r() * 2), r() * TAU], 21))
      sprite(ctx, x * w + 20 * s * Math.sin(n * P + ph), y * h, rr * s, "#ffffff", 0.10);
    const ps = parts("hearts", 28, (r) => ({ x: r(), y: r(), c: 1 + Math.floor(r() * 2), size: 14 + r() * 26, sw: 15 + r() * 20, sn: 1 + Math.floor(r() * 2),
      ph: r() * TAU, col: HEART_PAL[Math.floor(r() * 4)], a: 0.55 + r() * 0.4 }), 22);
    for (const p of ps) {
      const y = h + 40 * s - ((p.y + p.c * t / LOOP) % 1) * (h + 80 * s), x = p.x * w + p.sw * s * Math.sin(p.sn * P + p.ph);
      const fade = Math.min(Math.max(y / (0.3 * h), 0), 1);
      poly(ctx, heart(x, y, p.size * s * 1.6, 0.25 * Math.sin(p.sn * P + p.ph)), p.col, p.a * fade);
    }
  }
  const BOKEH_PAL = ["#ffd27a", "#ffb347", "#ff8fa3", "#fff1c1", "#e8a33d"];
  function bokeh(ctx, t, w, h) {
    const s = w / 720, P = TAU * t / LOOP;
    vgrad(ctx, w, h, [[0, "#2b0717"], [0.5, "#5a1530"], [1, "#1a0610"]]);
    sprite(ctx, w * 0.5, h * 0.95, w * 0.8, "#ff9a3d", 0.25, undefined, true);
    const ps = parts("bokeh", 34, (r) => ({ x: r(), y: r(), r: 18 + r() * 62, ax: 20 + r() * 40, ay: 15 + r() * 25, nx: 1 + Math.floor(r() * 2), ny: 1 + Math.floor(r() * 2),
      ph: r() * TAU, col: BOKEH_PAL[Math.floor(r() * 5)], a: 0.18 + r() * 0.27, k: 1 + Math.floor(r() * 3) }), 31);
    for (const p of ps)
      sprite(ctx, p.x * w + p.ax * s * Math.sin(p.nx * P + p.ph), p.y * h + p.ay * s * Math.cos(p.ny * P + p.ph), p.r * s, p.col,
        p.a * (0.75 + 0.25 * Math.sin(p.k * P + p.ph)), [[0, 0.9], [0.7, 0.75], [0.85, 0.45], [1, 0]], true);
    sparkles(ctx, t, s, w, h, 40, 32, "#ffe9a8");
  }
  function lanterns(ctx, t, w, h) {
    const s = w / 720, P = TAU * t / LOOP;
    vgrad(ctx, w, h, [[0, "#04152b"], [0.55, "#0d3b4f"], [1, "#6b3a12"]]);
    sprite(ctx, w * 0.5, h * 1.02, w * 0.9, "#ff9a3d", 0.35, undefined, true);
    sparkles(ctx, t, s, w, h, 60, 61, "#fff1c1");
    const ps = parts("lantern", 16, (r) => ({ x: r(), y: r(), size: 22 + r() * 24, sw: 10 + r() * 15, sn: 1 + Math.floor(r() * 2), ph: r() * TAU }), 62)
      .slice().sort((a, b) => a.size - b.size);
    for (const p of ps) {
      const y = h + 60 * s - ((p.y + t / LOOP) % 1) * (h + 140 * s), x = p.x * w + p.sw * s * Math.sin(p.sn * P + p.ph);
      const sz = p.size * s, dp = 0.55 + 0.45 * (p.size - 22) / 24, bw = sz, bh = sz * 1.3;
      sprite(ctx, x, y, sz * 2.6, "#ffb347", 0.35 * dp, undefined, true);
      poly(ctx, [[x - bw * 0.42, y - bh / 2], [x + bw * 0.42, y - bh / 2], [x + bw * 0.5, y - bh * 0.1], [x + bw * 0.36, y + bh / 2], [x - bw * 0.36, y + bh / 2], [x - bw * 0.5, y - bh * 0.1]], "#ff8c2e", 0.95 * dp);
      poly(ctx, circ(x, y, bw * 0.24, 18), "#ffe7a8", 0.9 * dp);
      poly(ctx, [[x - bw * 0.3, y - bh / 2 - 2 * s], [x + bw * 0.3, y - bh / 2 - 2 * s]], "#5a2a0a", dp, false, Math.max(3 * s, 1));
    }
  }
  const NEON = [["#ff2bd6", 0.22, 70, 1.0, 1, 22, 2.6, -2, 0.0], ["#00f0ff", 0.36, 60, 1.4, 2, 18, 3.1, -1, 1.2], ["#9d4dff", 0.50, 80, 0.8, 1, 26, 2.2, -3, 2.4],
    ["#ff8a00", 0.64, 50, 1.6, 1, 16, 3.5, -2, 3.6], ["#39ff88", 0.78, 65, 1.2, 2, 20, 2.8, -1, 4.8]];
  function neon(ctx, t, w, h) {
    const s = w / 720, P = TAU * t / LOOP;
    vgrad(ctx, w, h, [[0, "#0d0221"], [1, "#24003d"]]);
    const lines = NEON.map(([col, yc, a1, f1, n1, a2, f2, n2, ph]) => [Array.from({ length: 64 }, (_, i) => {
      const x = -20 * s + (w + 40 * s) * i / 63; return [x, yc * h + a1 * s * Math.sin(TAU * f1 * x / w + n1 * P + ph) + a2 * s * Math.sin(TAU * f2 * x / w + n2 * P + ph)]; }), col]);
    glowLines(ctx, lines, 26 * s, 0.9);
    for (const [pts, col] of lines) { poly(ctx, pts, "#ffffff", 0.35, false, Math.max(5 * s, 1)); poly(ctx, pts, col, 1, false, Math.max(3 * s, 1)); }
    for (const [x, y, k, col] of parts("ndots", 30, (r) => [r(), r(), 1 + Math.floor(r() * 2), ["#00f0ff", "#ff2bd6"][Math.floor(r() * 2)]], 71))
      sprite(ctx, x * w, (1 - ((y + k * t / LOOP) % 1)) * h, 5 * s, col, 0.8, [[0, 1], [0.3, 0.7], [1, 0]], true);
  }
  function synthwave(ctx, t, w, h) {
    const s = w / 720, hy = h * 0.62;
    vgrad(ctx, w, h, [[0, "#12002b"], [0.33, "#4a0d67"], [0.52, "#ff2e88"], [hy / h, "#ff9e3d"], [hy / h + 0.001, "#1a0033"], [1, "#2a0046"]]);
    stars(ctx, t, s, w, h, 60, 81, 0.35);
    const cx = w * 0.5, cy = hy - h * 0.13, R = w * 0.3, frac = (t / LOOP * 2) % 1;
    sprite(ctx, cx, cy, R * 1.7, "#ff5ea8", 0.35, undefined, true);
    const bands = Array.from({ length: 6 }, (_, i) => { const y0 = cy + R * (0.05 + 0.16 * (i + frac)); return [y0, y0 + R * 0.025 * (1 + 1.6 * (i + frac) / 6)]; });
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
    const g = ctx.createLinearGradient(0, cy - R, 0, cy + R); g.addColorStop(0, "#ffe66d"); g.addColorStop(1, "#ff3d77"); ctx.fillStyle = g;
    let y = cy - R;
    for (const [a, b] of bands) { if (a > y) ctx.fillRect(cx - R, y, 2 * R, Math.min(a, hy) - y); y = Math.max(y, b); }
    if (y < hy) ctx.fillRect(cx - R, y, 2 * R, hy - y);
    ctx.restore();
    const lines = [];
    for (let i = 0; i < 13; i++) { const z = ((i + frac) / 12) ** 2.2, yy = hy + (h - hy) * z; lines.push([[[0, yy], [w, yy]], "#ff2bd6"]); }
    for (let j = -9; j < 10; j++) lines.push([[[w / 2 + j * w * 0.02, hy], [w / 2 + j * w * 0.22, h]], "#ff2bd6"]);
    glowLines(ctx, lines, 14 * s, 0.7);
    for (const [pts] of lines) poly(ctx, pts, "#ff8ae8", 0.9, false, Math.max(2 * s, 1));
    sprite(ctx, w / 2, hy, w * 0.7, "#ff7a3d", 0.25, undefined, true);
  }

  const NL_COLS = ["#ff2bd6", "#00f0ff", "#9d4dff", "#39ff88", "#ffd23d", "#ff5c5c"];
  const NL_BEAMS = [[0.08, 1.02, -1.05, 0.38, 1, 0.0, "#ff2bd6", 0.16], [0.92, 1.02, -2.09, 0.38, 1, 2.1, "#00f0ff", 0.16],
    [0.5, 1.04, -1.57, 0.55, 2, 1.0, "#9d4dff", 0.13], [0.28, 1.03, -1.25, 0.30, 1, 3.6, "#39ff88", 0.11], [0.72, 1.03, -1.89, 0.30, 1, 5.0, "#ffd23d", 0.11]];
  function neonlights(ctx, t, w, h) {
    const s = w / 720, P = TAU * t / LOOP;
    vgrad(ctx, w, h, [[0, "#05010f"], [0.6, "#0d0326"], [1, "#1a0533"]]);
    sprite(ctx, w * 0.5, h, w * 0.9, "#7a2bff", 0.30, undefined, true);
    ctx.globalCompositeOperation = "lighter";
    for (const [ox, oy, a0, amp, n, ph, col, bw] of NL_BEAMS) {
      const a = a0 + amp * Math.sin(n * P + ph), flick = 0.8 + 0.2 * Math.sin(3 * P + ph * 2), L = h * 1.5, x0 = ox * w, y0 = oy * h;
      const g = ctx.createRadialGradient(x0, y0, 0, x0, y0, L);
      for (let i = 0; i <= 6; i++) { const d = i / 6; g.addColorStop(d, rgba(col, 0.62 * flick * Math.pow(1 - d, 1.6) / 2.2)); }
      ctx.fillStyle = g;
      for (const k of [1.35, 1.0, 0.65]) {           // three widths = soft edges
        const hw = Math.tan(bw * k / 2) * L, ex = x0 + Math.cos(a) * L, ey = y0 + Math.sin(a) * L, nx = -Math.sin(a), ny = Math.cos(a);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(ex + nx * hw, ey + ny * hw); ctx.lineTo(ex - nx * hw, ey - ny * hw); ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = "source-over";
    for (const [ox, oy, , , , , col] of NL_BEAMS) sprite(ctx, ox * w, oy * h - 10 * s, 70 * s, col, 0.8, undefined, true);
    const lines = [];
    const ps = parts("nlstreak", 18, (r) => ({ s: r(), c: 1 + Math.floor(r() * 2), off: r(), ang: [-0.52, 0.52, -0.3][Math.floor(r() * 3)], ln: 120 + r() * 160,
      col: NL_COLS[Math.floor(r() * 6)], wd: 3 + r() * 3 }), 91);
    for (const p of ps) {
      const k = (p.s + p.c * t / LOOP) % 1, ca = Math.cos(p.ang), sa = Math.sin(p.ang);
      const U = (w / 2) / Math.max(Math.abs(ca), 0.3) + p.ln * s + 20 * s, u = -U + k * 2 * U;
      const hx = w / 2 + ca * u, hy = p.off * h + sa * u, tx = hx - ca * p.ln * s, ty = hy - sa * p.ln * s;
      for (let i = 0; i < 6; i++) { const f0 = i / 6, f1 = (i + 1) / 6;
        poly(ctx, [[tx + (hx - tx) * f0, ty + (hy - ty) * f0], [tx + (hx - tx) * f1, ty + (hy - ty) * f1]], p.col, f1 ** 1.5 * 0.9, false, Math.max(p.wd * s, 1)); }
      lines.push([[[tx + (hx - tx) * 0.5, ty + (hy - ty) * 0.5], [hx, hy]], p.col]);
      sprite(ctx, hx, hy, 10 * s, "#ffffff", 0.9, [[0, 1], [0.3, 0.8], [1, 0]], true);
    }
    glowLines(ctx, lines, 22 * s, 0.8);
    for (const [x, y, k, ph, col] of parts("nldots", 40, (r) => [r(), r(), 1 + Math.floor(r() * 3), r() * TAU, NL_COLS[Math.floor(r() * 6)]], 92))
      sprite(ctx, x * w + 12 * s * Math.sin(P + ph), y * h, 9 * s, col, 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(k * P + ph)), [[0, 1], [0.3, 0.6], [1, 0]], true);
  }

  // ---------------------------------------------------------------- soft neon gradients (+ fine grain)
  let grainPat = null;
  function grain(ctx, w, h) {
    if (!grainPat) {
      const g = document.createElement("canvas"); g.width = g.height = 128; const gc = g.getContext("2d"); const im = gc.createImageData(128, 128);
      const r = mulberry32(5);
      for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (r() + r() + r() - 1.5) * 90; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
      gc.putImageData(im, 0, 0); grainPat = ctx.createPattern(g, "repeat");
    }
    ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = 0.09; ctx.fillStyle = grainPat; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  }
  const GLOW = [["#19e6ff", 0.25, 0.30, 0.20, 0.15, 1, 1, 0.0, 1.0, 0.45], ["#ff2bd6", 0.75, 0.70, 0.18, 0.18, 1, 1, 1.6, 2.2, 0.45],
    ["#8a5cff", 0.55, 0.40, 0.22, 0.20, 1, 2, 3.1, 0.6, 0.40], ["#c79bff", 0.30, 0.80, 0.16, 0.14, 2, 1, 4.4, 3.8, 0.35],
    ["#3d7bff", 0.85, 0.20, 0.15, 0.18, 1, 1, 5.5, 5.0, 0.35], ["#ff6ad5", 0.15, 0.55, 0.12, 0.20, 1, 1, 2.4, 4.6, 0.30]].map((r) => [hex(r[0]), ...r.slice(1)]);
  function neonglow(ctx, t, w, h, pal = null, flip = false) {
    const P = TAU * t / LOOP, asp = w / h;
    const cs = GLOW.map(([c, x, y, ax, ay, nx, ny, px, py, r], i) => [pal ? pal[i] : c, x + ax * Math.sin(nx * P + px), y + ay * Math.sin(ny * P + py), r]);
    field(ctx, w, h, (u, v, o) => {
      if (flip) u = 1 - u;
      let r = 0, g = 0, b = 0, den = 1e-3;
      for (const [c, cx, cy, rr] of cs) { const du = (u - cx) * asp, dv = v - cy; const k = Math.exp(-(du * du + dv * dv) / (rr * rr) * 4.5); r += c[0] * k; g += c[1] * k; b += c[2] * k; den += k; }
      r /= den; g /= den; b /= den; const m = (r + g + b) / 3;
      o[0] = Math.min(Math.max(m + (r - m) * 1.3, 0), 255); o[1] = Math.min(Math.max(m + (g - m) * 1.3, 0), 255); o[2] = Math.min(Math.max(m + (b - m) * 1.3, 0), 255);
    });
    grain(ctx, w, h);
  }
  const SWEEP_DEFAULT = ["#070318", "#1c0632", "#1fd6ff", "#7b3dff", "#ff2bd6"].map(hex);
  function neonsweep(ctx, t, w, h, pal = null, flip = false) {
    const P = TAU * t / LOOP, asp = w / h;
    const [SB_A, SB_B, CY, VI, MG] = pal || SWEEP_DEFAULT;
    const bands = [[0.0, 0.85, 0.24, 0.09, 0.85, 0.0], [0.32, 0.55, 0.12, 0.05, 0.3, 2.0]];
    field(ctx, w, h, (u, v, o) => {
      if (flip) u = 1 - u;
      const k = Math.min(Math.max(0.6 * u + 0.4 * (1 - v), 0), 1);
      let r = SB_A[0] * k + SB_B[0] * (1 - k), g = SB_A[1] * k + SB_B[1] * (1 - k), b = SB_A[2] * k + SB_B[2] * (1 - k);
      for (const [base, slope, amp, wid, gain, ph] of bands) {
        const xc = base + slope * v + amp * Math.sin(Math.PI * v * 1.1 + P + ph), d = (u - xc) * asp;
        const ww = wid * (0.75 + 0.6 * Math.sin(Math.PI * v) + 0.15 * Math.sin(P + ph));
        const core = Math.exp(-(d / ww) * (d / ww)), haze = Math.exp(-(d / (ww * 3.4)) * (d / (ww * 3.4))) * 0.55;
        const c = Math.min(Math.max(v + 0.12 * Math.sin(P + ph), 0), 1);
        const A = c < 0.5 ? CY : VI, B = c < 0.5 ? VI : MG, f = c < 0.5 ? c * 2 : c * 2 - 1;
        const fade = Math.min(Math.max(Math.sin(Math.PI * v) * 1.4, 0), 1), q = (core * 1.05 + haze) * fade * gain;
        r += (A[0] * (1 - f) + B[0] * f) * q; g += (A[1] * (1 - f) + B[1] * f) * q; b += (A[2] * (1 - f) + B[2] * f) * q;
      }
      o[0] = Math.min(r, 255); o[1] = Math.min(g, 255); o[2] = Math.min(b, 255);
    });
    grain(ctx, w, h);
  }
  const FLOW_DEFAULT = ["#050318", "#13d8ff", "#1a3cff", "#ff1fc8", "#7a1cff", "#c0287a"].map(hex);
  function neonflow(ctx, t, w, h, pal = null, flip = false) {
    const P = TAU * t / LOOP, asp = w / h, cx = 0.62 + 0.05 * Math.sin(P), cy = 0.62 + 0.03 * Math.cos(P), R = 0.24, gx = 0.3 + 0.05 * Math.sin(P + 1);
    const [bg, c1, c2, m1, m2, pk] = pal || FLOW_DEFAULT, NF = { bg, c1, c2, m1, m2, p: pk };
    field(ctx, w, h, (u, v, o) => {
      if (flip) u = 1 - u;
      const yc = 0.36 + 0.07 * Math.sin(TAU * 0.9 * u + P) + 0.03 * Math.sin(TAU * 1.7 * u - 2 * P), d = v - yc;
      const a1 = Math.exp(-(d / 0.075) * (d / 0.075)) * 0.95, a2 = Math.exp(-(d / 0.16) * (d / 0.16)) * 0.55;
      const du = (u - cx) * asp, dv = v - cy, dist = Math.sqrt(du * du + dv * dv), ang = Math.atan2(dv, du);
      const side = Math.pow(Math.min(Math.max(0.5 + 0.5 * Math.sin(ang - 0.3 + 0.4 * Math.sin(P)), 0), 1), 1.5);
      const ring = Math.exp(-(((dist - R) / 0.09) ** 2)) * side * 1.05, ring2 = Math.exp(-(((dist - R) / 0.2) ** 2)) * side * 0.5;
      const gu = (u - gx) * asp, gl = Math.exp(-(gu * gu + (v - 0.04) * (v - 0.04)) / 0.03) * 0.6;
      const vig = Math.min(Math.max(1 - 0.55 * (((u - 0.5) * 1.6) ** 2 + ((v - 0.5) * 1.3) ** 2), 0.25), 1);
      for (let i = 0; i < 3; i++) o[i] = Math.min((NF.bg[i] + NF.c1[i] * a1 + NF.c2[i] * a2 + NF.m1[i] * ring + NF.m2[i] * ring2 + NF.p[i] * gl) * vig, 255);
    });
    grain(ctx, w, h);
  }

  // ---------------------------------------------------------------- made for each song (mood + seed)
  const mod = (x, m) => ((x % m) + m) % m;
  const smooth = (a, b, x) => { const k = Math.min(Math.max((x - a) / (b - a), 0), 1); return k * k * (3 - 2 * k); };
  function hsl(h, s, l) {
    h = mod(h, 360) / 360; const a = s * Math.min(l, 1 - l);
    const f = (n) => { const k = mod(n + h * 12, 12); return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255; };
    return [f(0), f(8), f(4)];
  }
  const toHex = (c) => "#" + c.map((x) => Math.max(0, Math.min(255, Math.floor(x))).toString(16).padStart(2, "0")).join("");
  const MOOD_ANCHORS = [[1, 1, 20], [1, 0, 330], [0, 0, 220], [0, 1, 285]];
  const genCache = {};
  function parseGen(id) {
    const m = /^gen:(\d+):([\d.]+):([\d.]+)$/.exec(id || ""); if (!m) return null;
    return [Number(m[1]) >>> 0, Math.min(Math.max(+m[2], 0), 1), Math.min(Math.max(+m[3], 0), 1)];
  }
  function genParams(seed, v, e) {
    const key = seed + ":" + v.toFixed(3) + ":" + e.toFixed(3); if (genCache[key]) return genCache[key];
    const r = mulberry32(seed); let x = 0, y = 0;
    for (const [av, ae, hh] of MOOD_ANCHORS) { const w = (av ? v : 1 - v) * (ae ? e : 1 - e); x += w * Math.cos(hh * Math.PI / 180); y += w * Math.sin(hh * Math.PI / 180); }
    const hc = Math.atan2(y, x) * 180 / Math.PI + (r() - 0.5) * 40, spread = 25 + 25 * e;
    const hues = [-1, -0.5, 0, 0.5, 1].map((o) => mod(hc + spread * o + (r() - 0.5) * 12, 360));
    const sat = Math.min(0.55 + 0.4 * e + (r() - 0.5) * 0.1, 1);
    const bright = smooth(0.5, 0.9, v) * (1 - smooth(0.35, 0.7, e)), bgL = 0.05 + 0.78 * bright;
    const bgTop = hsl(hc + 20, 0.5, bgL), bgBot = hsl(hc - 30, 0.55, bgL * (bright > 0.5 ? 1.05 : 0.6));
    const blobL = 0.5 + 0.06 * bright + 0.05 * v, cols = hues.map((hh) => hsl(hh, Math.min(sat * (1 + 0.2 * bright), 1), blobL));
    const struct = r() < 0.5 ? "ribbons" : "mesh", nmax = 1 + Math.round(2 * e);
    const blobs = [0, 1, 2, 3, 4].map((i) => ({ x: r(), y: r(), ax: 0.06 + 0.14 * e * r(), ay: 0.06 + 0.14 * e * r(), nx: 1 + Math.floor(r() * nmax), ny: 1 + Math.floor(r() * nmax),
      px: r() * TAU, py: r() * TAU, rad: 0.25 + 0.2 * r(), c: i }));
    const ribbons = [0, 1, 2].map(() => ({ h: r() < 0.5, base: 0.2 + 0.6 * r(), slope: (r() - 0.5) * 0.8, amp: 0.04 + 0.1 * r(), freq: 0.6 + r() * 0.9,
      n: 1 + Math.floor(r() * (1 + e)), ph: r() * TAU, wid: 0.05 + 0.05 * r(), c1: Math.floor(r() * 5), c2: Math.floor(r() * 5) }));
    const nrib = 2 + (r() < 0.5 ? 1 : 0);
    const pkind = e < 0.4 ? "bokeh" : e < 0.7 ? "sparkle" : "pulse";
    const npart = pkind !== "pulse" ? Math.round(10 + 30 * e) : Math.round(22 + 14 * (e - 0.7) / 0.3);
    const parts = Array.from({ length: npart }, () => ({ x: r(), y: r(), size: r(), k: 1 + Math.floor(r() * 3), ph: r() * TAU, c: Math.floor(r() * 5), cyc: 1 + Math.floor(r() * 2), ang: (r() - 0.5) * 1.2 }));
    return (genCache[key] = { cols, bgTop, bgBot, bright, struct, blobs, ribbons: ribbons.slice(0, nrib),
      cov: (0.9 + 2.5 * bright) * (struct === "ribbons" ? 0.35 : 1), pkind, parts, e, v });
  }
  function gen(ctx, p, t, w, h) {
    const s = w / 720, P = TAU * t / LOOP, asp = w / h, br = p.bright, gain = 0.9 * (1 - 0.4 * br);
    const bl = p.blobs.map((b) => [b.x + b.ax * Math.sin(b.nx * P + b.px), b.y + b.ay * Math.sin(b.ny * P + b.py), b.rad, p.cols[b.c]]);
    field(ctx, w, h, (u, v, o) => {
      let r = 0, g = 0, b = 0, den = 1e-3;
      for (const [cx, cy, rad, c] of bl) { const du = (u - cx) * asp, dv = v - cy, k = Math.exp(-(du * du + dv * dv) / (rad * rad) * 3.0); r += c[0] * k; g += c[1] * k; b += c[2] * k; den += k; }
      const cov = 1 - Math.exp(-(den - 1e-3) * p.cov);
      let o0 = (p.bgTop[0] * (1 - v) + p.bgBot[0] * v) * (1 - cov) + (r / den) * cov, o1 = (p.bgTop[1] * (1 - v) + p.bgBot[1] * v) * (1 - cov) + (g / den) * cov,
        o2 = (p.bgTop[2] * (1 - v) + p.bgBot[2] * v) * (1 - cov) + (b / den) * cov;
      if (p.struct === "ribbons") for (const rb of p.ribbons) {
        let d, ss;
        if (rb.h) { const c = rb.base + rb.slope * (u - 0.5) + rb.amp * Math.sin(TAU * rb.freq * u + rb.n * P + rb.ph); d = v - c; ss = u; }
        else { const c = rb.base + rb.slope * (v - 0.5) + rb.amp * Math.sin(TAU * rb.freq * v + rb.n * P + rb.ph); d = (u - c) * asp; ss = v; }
        const core = Math.exp(-(d / rb.wid) * (d / rb.wid)), haze = Math.exp(-(d / (rb.wid * 3.2)) * (d / (rb.wid * 3.2))) * 0.5;
        const a = Math.min((core * 0.7 + haze) * gain, 1), c1 = p.cols[rb.c1], c2 = p.cols[rb.c2], dk = 1 - 0.2 * br;
        const cr = (c1[0] * (1 - ss) + c2[0] * ss) * dk, cg = (c1[1] * (1 - ss) + c2[1] * ss) * dk, cb = (c1[2] * (1 - ss) + c2[2] * ss) * dk;
        o0 = o0 * (1 - a * br) + cr * a; o1 = o1 * (1 - a * br) + cg * a; o2 = o2 * (1 - a * br) + cb * a;
      }
      o[0] = Math.min(Math.max(o0, 0), 255); o[1] = Math.min(Math.max(o1, 0), 255); o[2] = Math.min(Math.max(o2, 0), 255);
    });
    const light = (c, k) => c.map((x) => x + (255 - x) * k);
    for (const q of p.parts) {
      const col = light(p.cols[q.c], 0.35);
      if (p.pkind === "bokeh") sprite(ctx, q.x * w + 25 * s * Math.sin(q.k * P + q.ph), q.y * h + 20 * s * Math.cos(q.k * P + q.ph), (20 + 40 * q.size) * s, toHex(col), 0.18 + 0.12 * q.size, undefined, true);
      else if (p.pkind === "sparkle") {
        const a = Math.max(Math.sin(q.k * P + q.ph), 0) ** 2; if (a < 0.02) continue;
        const cx = q.x * w, cy = q.y * h, L = (3 + 6 * q.size) * s * 2.2, hx = toHex(light(col, 0.4));
        sprite(ctx, cx, cy, (3 + 6 * q.size) * s * 1.6, hx, a * 0.7, undefined, true);
        poly(ctx, [[cx - L, cy], [cx + L, cy]], hx, a, false, Math.max(1.2 * s, 1)); poly(ctx, [[cx, cy - L], [cx, cy + L]], hx, a, false, Math.max(1.2 * s, 1));
      } else {                                          // high energy: glowing orbs rising and pulsing
        const y = (1 - ((q.y + q.cyc * t / LOOP) % 1)) * h * 1.1 - 0.05 * h, x = q.x * w + 15 * s * Math.sin(q.k * P + q.ph);
        const pul = 0.5 + 0.5 * Math.sin(2 * q.k * P + q.ph);
        sprite(ctx, x, y, (8 + 22 * q.size) * s * (0.85 + 0.15 * pul), toHex(col), 0.25 + 0.35 * pul, [[0, 1], [0.5, 0.6], [1, 0]], true);
      }
    }
    grain(ctx, w, h);
  }

  // ---------------------------------------------------------------- mood: happiness (v) and energy (e), 0..1
  const OCC_MOOD = { birthday: [0.88, 0.8], wedding: [0.82, 0.6], anniversary: [0.78, 0.32], festive: [0.82, 0.68], custom: [0.55, 0.5] };
  const GENRE_MOOD = { pop: [0.68, 0.65], "rap / hip-hop": [0.55, 0.8], romantic: [0.72, 0.3], jazz: [0.58, 0.4], rock: [0.5, 0.85],
    "r&b / soul": [0.58, 0.45], "lo-fi": [0.45, 0.2], "edm / dance": [0.72, 0.92], country: [0.62, 0.5], sufi: [0.6, 0.55], "desi pop": [0.72, 0.72] };
  // small fallback word list (used only if the server can't read the lyrics)
  const WORDS = { happy: 1, joy: 1, smile: 1, love: 0.6, celebrate: 1, party: 1, dance: 1, shine: 0.8, bright: 0.8, laugh: 1, wish: 0.6, birthday: 1, mubarak: 1, khushi: 1, pyar: 0.6,
    sad: -1, cry: -1, tears: -1, alone: -1, miss: -0.7, lost: -0.8, pain: -1, broken: -1, goodbye: -0.6, dark: -0.6, yaad: -0.5, dard: -1, aansu: -1, tanha: -1 };
  const ENERGY = { dance: 1, party: 1, jump: 1, fire: 0.8, wild: 1, loud: 1, run: 0.7, beat: 0.8, night: 0.3, slow: -1, quiet: -1, gentle: -1, soft: -0.8, sleep: -1, calm: -1, dream: -0.5 };
  function lyricMoodLocal(text) {
    const ws = (text || "").toLowerCase().match(/[\p{L}']+/gu) || []; let hv = 0, hn = 0, ev = 0, en = 0;
    for (const w of ws) { if (w in WORDS) { hv += WORDS[w]; hn++; } if (w in ENERGY) { ev += ENERGY[w]; en++; } }
    return hn || en ? [hn ? 0.5 + 0.5 * Math.tanh(hv / hn * 1.2) : 0.55, en ? 0.5 + 0.5 * Math.tanh(ev / en * 1.2) : 0.5] : null;
  }
  /** Blend: lyrics 50%, occasion 30%, genre 20% (lyrics missing: occasion 60%, genre 40%). */
  function mood({ theme = "custom", genre = "pop", lyrics = null } = {}) {
    const o = OCC_MOOD[theme] || OCC_MOOD.custom, g = GENRE_MOOD[String(genre).toLowerCase()] || [0.6, 0.55];
    const l = Array.isArray(lyrics) ? lyrics : null;
    const mix = (i) => (l ? 0.5 * l[i] + 0.3 * o[i] + 0.2 * g[i] : 0.6 * o[i] + 0.4 * g[i]);
    return [Math.round(mix(0) * 100) / 100, Math.round(mix(1) * 100) / 100];
  }
  function moodLabel(v, e) {
    const a = v > 0.66 ? (e > 0.55 ? "Joyful" : "Warm") : v > 0.4 ? (e > 0.6 ? "Upbeat" : "Dreamy") : e > 0.6 ? "Intense" : "Melancholy";
    return `${a} · ${e > 0.7 ? "high energy" : e > 0.4 ? "medium energy" : "calm"}`;
  }
  // more soft neon looks (same as SOFT_VARIANTS in backgrounds.py): [kind, colours, mirrored, name, still name, still moment]
  const SOFT = {
    sunsethaze: ["glow", ["#ff7a3d", "#ff3d8b", "#9b3dff", "#ffb86b", "#ff5c5c", "#c23dff"], false, "Sunset Haze", "Peach Neon", 1.2],
    icemint: ["glow", ["#3dffd0", "#3db8ff", "#7a5cff", "#b0fff0", "#2e7bff", "#57e3ff"], true, "Ice Mint", "Frost", 3.4],
    lavaglow: ["glow", ["#ff2e2e", "#2a0018", "#ff7a00", "#4a0020", "#ff2bd6", "#12000c"], false, "Lava Glow", "Ember", 5.6],
    ultraviolet: ["sweep", ["#05031a", "#120330", "#6b8cff", "#9d4dff", "#e04dff"], true, "Ultraviolet", "Violet Ray", 1.0],
    goldenhour: ["sweep", ["#140508", "#2a0a10", "#ffd23d", "#ff7a3d", "#ff2e6e"], false, "Golden Hour", "Amber Beam", 4.0],
    electricblue: ["sweep", ["#020a1a", "#04122e", "#00f0ff", "#2e6bff", "#7a3dff"], true, "Electric Blue", "Blue Hour", 6.0],
    minttide: ["flow", ["#021214", "#3dffc4", "#0a7a8a", "#3d9bff", "#1a3cff", "#2a8a6a"], false, "Mint Tide", "Lagoon", 2.0],
    rosenoir: ["flow", ["#12020a", "#ff4d8d", "#7a1040", "#ff9a3d", "#a01c3c", "#7a2a5a"], true, "Rose Noir", "Rose Glow", 5.0],
  };
  const SOFT_FN = { glow: neonglow, sweep: neonsweep, flow: neonflow };
  const NEON_GROUP = new Set(["neonglow", "neonsweep", "neonflow", "holo", "lightsweep", "midnight"]);
  for (const [id, [k, pal, flip, name, sname]] of Object.entries(SOFT)) {
    const P = k === "glow" ? pal : pal.map(hex);
    PRESETS[id] = [name, "anim"]; PRESETS["s_" + id] = [sname, "still"]; NEON_GROUP.add(id); NEON_GROUP.add("s_" + id);
    SOFT[id].fn = (ctx, t, w, h) => SOFT_FN[k](ctx, t, w, h, k === "glow" ? P.map(hex) : P, flip);
  }
  const ANIM = { aurora, candy, neon, confetti, hearts, bokeh, galaxy, lanterns, synthwave, neonlights, neonglow, neonsweep, neonflow };

  // ---------------------------------------------------------------- public API
  const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function draw(ctx, id, t, w, h) {
    const g = parseGen(id); if (g) return gen(ctx, genParams(...g), t % LOOP, w, h);
    if (SOFT[id]) return SOFT[id].fn(ctx, t % LOOP, w, h);
    (ANIM[id] || aurora)(ctx, t % LOOP, w, h);
  }
  /** Fill `host` with a background. Animated ones play only while on screen. Returns a stop function. */
  function mount(host, id, { scale = Math.min(window.devicePixelRatio || 1, 1.5), fps = 30 } = {}) {
    host.querySelectorAll(":scope > .bgl").forEach((e) => e.remove());
    const kind = parseGen(id) ? "anim" : (PRESETS[id] || [])[1];
    if (!kind) return () => {};
    if (kind === "still") {
      const d = document.createElement("div"); d.className = "bgl"; d.style.backgroundImage = `url(bg/${id}.jpg), url(bg/t_${id}.jpg)`;
      host.prepend(d); return () => d.remove();
    }
    const c = document.createElement("canvas"); c.className = "bgl"; host.prepend(c);
    const ctx = c.getContext("2d");
    let raf = 0, visible = true, last = 0, t0 = performance.now() - 2000, dead = false;
    const size = () => { const r = host.getBoundingClientRect(); const w = Math.max(Math.round(r.width * scale), 2), h = Math.max(Math.round(r.height * scale), 2);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } };
    const paint = (now) => { size(); draw(ctx, id, (now - t0) / 1000, c.width, c.height); };
    const loop = (now) => { if (dead) return; raf = requestAnimationFrame(loop); if (!visible || document.hidden) return;
      if (now - last < 1000 / fps - 2) return; last = now; paint(now); };
    const ro = window.ResizeObserver ? new ResizeObserver(() => paint(performance.now())) : null; if (ro) ro.observe(host);
    const io = window.IntersectionObserver ? new IntersectionObserver((e) => { visible = e[0].isIntersecting; }) : null; if (io) io.observe(host);
    paint(performance.now());
    if (!reduced()) raf = requestAnimationFrame(loop);
    return () => { dead = true; cancelAnimationFrame(raf); if (ro) ro.disconnect(); if (io) io.disconnect(); c.remove(); };
  }
  window.BG = {
    LOOP, PRESETS, THEME_DEFAULT, mulberry32, draw, mount,
    // soft neon designs first (grouped), then the rest
    list: (kind) => Object.entries(PRESETS).filter(([, v]) => !kind || v[1] === kind).map(([id, [name, k]]) => ({ id, name, kind: k, group: NEON_GROUP.has(id) ? "neon" : "scene" }))
      .sort((a, b) => (a.group === b.group ? 0 : a.group === "neon" ? -1 : 1)),
    name: (id) => (PRESETS[id] || ["Background"])[0], isAnim: (id) => (PRESETS[id] || [])[1] === "anim",
    thumb: (id) => `bg/t_${id}.jpg`, forTheme: (th) => THEME_DEFAULT[th] || "aurora",
    genId: (seed, v, e) => `gen:${seed >>> 0}:${v.toFixed(2)}:${e.toFixed(2)}`, isGen: (id) => !!parseGen(id), parseGen,
    newSeed: () => (crypto.getRandomValues(new Uint32Array(1))[0] >>> 0), mood, moodLabel, lyricMoodLocal, genParams,
  };
})();
