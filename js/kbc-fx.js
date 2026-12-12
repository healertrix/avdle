// Crorepati effects: the host on the set, the full-screen celebration, and dot-matrix fireworks (pataka).
// The host is an original character (silver swept-back hair, spectacles, a grey French beard, a different
// outfit every game), painted poster-style by js/kbc-portrait.js.
(() => {
  "use strict";
  const rnd = (a, b) => a + Math.random() * (b - a);
  const OUTFITS = [
    { name: "Black tuxedo and bow tie", coat: "#1c1c24", lapel: "#2c2c36", shirt: "#f2f2f2", kind: "bowtie", acc: "#a8102a", pocket: "#f2f2f2" },
    { name: "Navy bandhgala with gold buttons", coat: "#1d2c66", kind: "bandhgala", acc: "#e9c25c" },
    { name: "Maroon velvet jacket", coat: "#641426", lapel: "#43091a", shirt: "#f2f2f2", kind: "tie", tie: "#17171c", pocket: "#e9c25c" },
    { name: "Charcoal three-piece suit", coat: "#474a52", lapel: "#33353b", shirt: "#e6edf6", kind: "tie", tie: "#2c5fb8", vest: "#33353b" },
    { name: "Ivory sherwani with a red shawl", coat: "#ece0c2", kind: "sherwani", acc: "#b48628", shawl: "#93172e" },
    { name: "Bottle-green jodhpuri with a brooch", coat: "#12493a", kind: "bandhgala", acc: "#e9c25c", brooch: true },
    { name: "Black kurta and Nehru jacket", coat: "#2b2b32", kind: "nehru", acc: "#d0d0d0", shirt: "#141418" },
    { name: "Checked blazer and red muffler", coat: "#56432f", check: "#76604a", lapel: "#3f3022", shirt: "#f2f2f2", kind: "muffler", muffler: "#a91d2f" },
    { name: "Midnight-blue suit and silver tie", coat: "#19214b", lapel: "#101631", shirt: "#ffffff", kind: "tie", tie: "#bfc6d2", pocket: "#ffffff" },
    { name: "Saffron Nehru jacket", coat: "#c8702a", kind: "nehru", acc: "#fff0c6", shirt: "#f2eee4" },
    { name: "Plum bandhgala with silver buttons", coat: "#4a2475", kind: "bandhgala", acc: "#e3e3ee" },
    { name: "White tuxedo and black bow tie", coat: "#e9e7e1", lapel: "#d2d0c8", shirt: "#ffffff", kind: "bowtie", acc: "#17171c", pocket: "#a8102a" },
  ];

  const PR = window.KBCPortrait;

  // the host on the set: painted at full resolution, with a soft studio spotlight behind him
  function Host(canvas, label) {
    const ctx = canvas.getContext("2d");
    const holder = canvas.parentElement;
    const st = { outfit: OUTFITS[0], mouth: 0, blink: false, mood: null, pose: null, bob: 0, look: 0, t: 0 };
    let raf = 0, last = 0, blinkUntil = 0, nextBlink = 2000, lookT = 0;
    function fit() {
      const r = canvas.getBoundingClientRect();
      if (!r.width) return false;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr) || Math.round(W * 1.25);
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      return true;
    }
    function frame(now) {
      raf = 0;
      if (!canvas.isConnected || canvas.closest("[hidden]")) return;
      raf = requestAnimationFrame(frame);
      if (now - last < 33) return;
      last = now;
      if (!fit()) return;
      const cl = holder.classList;
      st.mood = ["laugh", "proud", "surprised", "think", "happy", "sad"].find((m) => cl.contains(m)) || null;
      st.pose = ["namaste", "clap", "cheer", "think", "open"].find((p) => cl.contains("p-" + p)) || null;
      const talk = cl.contains("talk");
      st.mouth = talk ? Math.max(0, 0.5 + 0.5 * Math.sin(now / 60) * (0.6 + 0.4 * Math.sin(now / 190))) : 0;
      if (now > nextBlink) {
        blinkUntil = now + 120;
        nextBlink = now + rnd(2500, 6000);
      }
      if (now > lookT) {
        st.look = [0, 0, -0.5, 0.5][Math.floor(Math.random() * 4)];
        lookT = now + rnd(1500, 4000);
      }
      st.blink = now < blinkUntil;
      st.t = now;
      const excited = st.mood === "laugh" || st.pose === "cheer";
      st.bob = Math.sin(now / 900) * 1.4 + (excited ? Math.abs(Math.sin(now / 150)) * -4 : st.mood === "proud" ? Math.sin(now / 300) * 1.2 : 0);
      const W = canvas.width, H = canvas.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const tense = cl.contains("tense");
      const glow = tense ? 0.55 + 0.45 * Math.sin(now / 90) : 0.8 + 0.2 * Math.sin(now / 1200);
      const sp = ctx.createRadialGradient(W * 0.45, H * 0.34, W * 0.04, W * 0.5, H * 0.42, W * 0.75);
      sp.addColorStop(0, `rgba(120,96,220,${0.6 * glow})`);
      sp.addColorStop(0.55, `rgba(46,28,120,${0.35 * glow})`);
      sp.addColorStop(1, "rgba(10,5,40,0)");
      ctx.fillStyle = sp;
      ctx.fillRect(0, 0, W, H);
      const k = Math.min(W / 180, H / 225);
      ctx.setTransform(k, 0, 0, k, W / 2 - 100 * k, H - 246 * k);
      PR.paint(ctx, { ...PR.HOST, outfit: st.outfit }, st);
    }
    return {
      start() {
        fit();
        if (!raf) raf = requestAnimationFrame(frame);
      },
      dress(i) {
        st.outfit = OUTFITS[((i % OUTFITS.length) + OUTFITS.length) % OUTFITS.length];
        if (label) label.textContent = st.outfit.name;
      },
      get outfit() {
        return st.outfit;
      },
      count: OUTFITS.length,
    };
  }

  // ---------------------------------------------------------------------
  // The big moment: a full-screen stage. The host goes wild beside the winner, under sweeping
  // spotlights, a storm of gold confetti and the amount in huge gold letters.
  // play({ title, sub, outfit, player, jackpot, ms })
  // ---------------------------------------------------------------------
  function Celebration(canvas) {
    const ctx = canvas.getContext("2d");
    let raf = 0, done = null, t0 = 0, dur = 0, opts = null, W = 0, H = 0, dpr = 1, bits = [];
    const GOLD = ["#ffe08a", "#f3c766", "#ffb627", "#fff4c8", "#ff6b6b", "#7ad7ff", "#b38cff"];
    function size() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.round(canvas.clientWidth * dpr);
      H = Math.round(canvas.clientHeight * dpr);
      canvas.width = W;
      canvas.height = H;
      bits = Array.from({ length: opts.jackpot ? 260 : 160 }, () => newBit(true));
    }
    function newBit(anywhere) {
      return {
        x: Math.random() * W, y: anywhere ? Math.random() * H : -20 * dpr, vy: (1.2 + Math.random() * 2.6) * dpr, vx: (Math.random() - 0.5) * 1.2 * dpr,
        r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3, w: (5 + Math.random() * 7) * dpr, h: (3 + Math.random() * 4) * dpr,
        c: GOLD[Math.floor(Math.random() * GOLD.length)], coin: Math.random() < (opts.jackpot ? 0.18 : 0.08),
      };
    }
    function figure(spec, st, cx, baseY, hgt) {
      const k = hgt / 250;
      ctx.save();
      ctx.translate(cx - 100 * k, baseY - 250 * k);
      ctx.scale(k, k);
      PR.paint(ctx, spec, st);
      ctx.restore();
    }
    function frame(now) {
      raf = 0;
      const e = now - t0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // the studio: deep purple, a lit floor, sweeping beams
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#120a3a");
      bg.addColorStop(0.65, "#07041c");
      bg.addColorStop(1, "#1a0f05");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 4; i++) {
        const sx = W * (0.15 + 0.23 * i);
        const a = Math.sin(e / 650 + i * 1.7) * 0.45;
        ctx.save();
        ctx.translate(sx, -20 * dpr);
        ctx.rotate(a);
        const beam = ctx.createLinearGradient(0, 0, 0, H * 1.1);
        beam.addColorStop(0, ["rgba(255,210,110,.45)", "rgba(150,120,255,.4)", "rgba(110,210,255,.35)", "rgba(255,150,220,.35)"][i]);
        beam.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(-10 * dpr, 0);
        ctx.lineTo(10 * dpr, 0);
        ctx.lineTo(W * 0.16, H * 1.1);
        ctx.lineTo(-W * 0.16, H * 1.1);
        ctx.fill();
        ctx.restore();
      }
      const fl = ctx.createRadialGradient(W / 2, H * 0.97, 1, W / 2, H * 0.97, W * 0.6);
      fl.addColorStop(0, "rgba(255,200,90,.5)");
      fl.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = fl;
      ctx.fillRect(0, H * 0.55, W, H * 0.45);
      ctx.globalCompositeOperation = "source-over";

      // the host jumping for joy (on his own unless a player figure is passed in)
      const narrow = W < H;
      const hgt = Math.min(H * (narrow ? 0.5 : 0.62), W * (narrow ? 0.62 : 0.36));
      const base = H + hgt * 0.04;
      const hop1 = Math.abs(Math.sin(e / 190)) * hgt * 0.06;
      const hop2 = Math.abs(Math.sin(e / 190 + 1.4)) * hgt * 0.05;
      const sway = Math.sin(e / 700) * W * 0.02;
      const gap = narrow ? W * 0.24 : Math.min(W * 0.17, hgt * 0.55);
      if (opts.player) figure(opts.player, { mood: "laugh", pose: "cheer", t: now + 300, mouth: 0 }, W / 2 + gap - sway, base - hop2, hgt * 0.96);
      figure({ ...PR.HOST, outfit: opts.outfit }, { mood: "laugh", pose: "cheer", t: now, mouth: 0.6 + 0.4 * Math.sin(now / 80) }, W / 2 - (opts.player ? gap : 0) + sway, base - hop1, hgt);

      // confetti and gold coins
      for (const b of bits) {
        b.x += b.vx + Math.sin(now / 400 + b.r) * 0.4 * dpr;
        b.y += b.vy;
        b.r += b.vr;
        if (b.y > H + 20 * dpr) Object.assign(b, newBit(false));
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.r);
        if (b.coin) {
          ctx.scale(Math.abs(Math.cos(b.r * 2)) + 0.15, 1);
          ctx.beginPath();
          ctx.arc(0, 0, 7 * dpr, 0, Math.PI * 2);
          ctx.fillStyle = "#f3c766";
          ctx.fill();
          ctx.lineWidth = 1.5 * dpr;
          ctx.strokeStyle = "#a8761a";
          ctx.stroke();
          ctx.fillStyle = "#a8761a";
          ctx.font = `800 ${8 * dpr}px system-ui`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("₹", 0, 0.5);
        } else {
          ctx.fillStyle = b.c;
          ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h * Math.abs(Math.cos(b.r)) + 1);
        }
        ctx.restore();
      }

      // the amount and the winner's name
      const pop = Math.min(1, e / 500);
      const pulse = 1 + Math.sin(e / 170) * 0.035;
      const fs = Math.min(W / (opts.title.length * 0.58), H * 0.17) * pulse * (0.6 + 0.4 * pop);
      ctx.font = `900 ${fs}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const ty = H * (narrow ? 0.14 : 0.16);
      ctx.lineWidth = fs * 0.08;
      ctx.strokeStyle = "rgba(60,30,0,.9)";
      ctx.strokeText(opts.title, W / 2, ty);
      const tg = ctx.createLinearGradient(0, ty - fs / 2, 0, ty + fs / 2);
      tg.addColorStop(0, "#fff7d1");
      tg.addColorStop(0.5, "#ffd257");
      tg.addColorStop(1, "#d98b12");
      ctx.fillStyle = tg;
      ctx.shadowColor = "rgba(255,200,80,.8)";
      ctx.shadowBlur = 30 * dpr;
      ctx.fillText(opts.title, W / 2, ty);
      ctx.shadowBlur = 0;
      if (opts.sub) {
        const s2 = Math.max(14 * dpr, fs * 0.26);
        ctx.font = `800 ${s2}px system-ui, sans-serif`;
        ctx.fillStyle = "#ffffff";
        ctx.fillText(opts.jackpot ? `${opts.sub} IS A CROREPATI!` : opts.sub, W / 2, ty + fs * 0.72);
      }
      if (e > 2500) {
        ctx.font = `600 ${12 * dpr}px system-ui, sans-serif`;
        ctx.fillStyle = "rgba(255,255,255,.55)";
        ctx.fillText("Tap to continue", W / 2, H - 18 * dpr);
      }
      if (e < dur) raf = requestAnimationFrame(frame);
      else finish();
    }
    function finish() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      canvas.hidden = true;
      const d = done;
      done = null;
      if (d) d();
    }
    canvas.addEventListener("click", finish);
    return {
      play(o) {
        return new Promise((res) => {
          opts = o;
          done = res;
          canvas.hidden = false;
          size();
          t0 = performance.now();
          dur = o.ms || 6500;
          if (!raf) raf = requestAnimationFrame(frame);
        });
      },
      stop: finish,
    };
  }

  // ---------------------------------------------------------------------
  // Dot-matrix fireworks (pataka)
  // ---------------------------------------------------------------------
  function Fireworks(canvas) {
    const ctx = canvas.getContext("2d");
    const PAL = [[255, 211, 107], [255, 86, 86], [110, 210, 255], [140, 255, 150], [255, 130, 225], [255, 255, 255], [255, 160, 60]];
    let cell = 7, cols = 0, rows = 0, Rr, Gg, Bb, W = 0, H = 0;
    let parts = [], rockets = [], raf = 0, timers = [];
    function size() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.clientWidth || innerWidth;
      H = canvas.clientHeight || innerHeight;
      cell = W < 600 ? 6 : 8;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(W / cell);
      rows = Math.ceil(H / cell);
      Rr = new Float32Array(cols * rows);
      Gg = new Float32Array(cols * rows);
      Bb = new Float32Array(cols * rows);
    }
    function put(x, y, c, kk) {
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
      if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return;
      const i = cy * cols + cx;
      Rr[i] += c[0] * kk;
      Gg[i] += c[1] * kk;
      Bb[i] += c[2] * kk;
    }
    function burst(x, y, big) {
      const c1 = PAL[Math.floor(Math.random() * PAL.length)];
      const c2 = Math.random() < 0.5 ? PAL[Math.floor(Math.random() * PAL.length)] : c1;
      const n = big ? 120 : 80;
      const ring = Math.random() < 0.35;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd(-0.05, 0.05);
        const sp = ring ? (big ? 5 : 4) : rnd(0.8, big ? 6 : 4.6);
        const life = rnd(45, 80);
        parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, c: i % 2 ? c1 : c2, tw: Math.random() < 0.3 });
      }
    }
    function launch(big) {
      rockets.push({ x: rnd(0.12, 0.88) * W, y: H + 4, vx: rnd(-0.8, 0.8), vy: -rnd(H / 70, H / 52), top: rnd(0.12, 0.42) * H, big });
    }
    function frame() {
      raf = 0;
      for (let i = 0; i < Rr.length; i++) {
        Rr[i] *= 0.8;
        Gg[i] *= 0.8;
        Bb[i] *= 0.8;
      }
      rockets = rockets.filter((r) => {
        r.x += r.vx;
        r.y += r.vy;
        r.vy *= 0.985;
        put(r.x, r.y, [255, 230, 170], 1);
        put(r.x, r.y + cell, [255, 170, 80], 0.5);
        if (r.y <= r.top || r.vy > -1.5) {
          burst(r.x, r.y, r.big);
          return false;
        }
        return true;
      });
      parts = parts.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.06;
        p.life--;
        let kk = p.life / p.max;
        if (p.tw && Math.random() < 0.3) kk *= 0.2;
        put(p.x, p.y, p.c, kk * 0.9);
        return p.life > 0;
      });
      ctx.clearRect(0, 0, W, H);
      const rad = cell * 0.38;
      let lit = 0;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          const m = Math.max(Rr[i], Gg[i], Bb[i]);
          if (m < 10) continue;
          lit++;
          const s = m > 255 ? 255 / m : 1;
          ctx.fillStyle = `rgb(${(Rr[i] * s) | 0},${(Gg[i] * s) | 0},${(Bb[i] * s) | 0})`;
          ctx.beginPath();
          ctx.arc((x + 0.5) * cell, (y + 0.5) * cell, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (parts.length || rockets.length || lit) raf = requestAnimationFrame(frame);
      else canvas.hidden = true;
    }
    return {
      // level 1: a couple of bursts, 2: a padav, 3: the grand finale
      fire(level) {
        canvas.hidden = false;
        if (!Rr || canvas.clientWidth !== W || canvas.clientHeight !== H) size();
        const n = [0, 3, 7, 18][level] || 3;
        const span = [0, 700, 1800, 6000][level] || 700;
        for (let i = 0; i < n; i++) timers.push(setTimeout(() => launch(level >= 2 && Math.random() < 0.5), (i / n) * span + rnd(0, 120)));
        if (level >= 2) timers.push(setTimeout(() => burst(W / 2, H * 0.3, true), span * 0.5));
        if (!raf) raf = requestAnimationFrame(frame);
      },
      stop() {
        timers.forEach(clearTimeout);
        timers = [];
        parts = [];
        rockets = [];
        if (Rr) {
          Rr.fill(0);
          Gg.fill(0);
          Bb.fill(0);
        }
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        ctx.clearRect(0, 0, W, H);
        canvas.hidden = true;
      },
    };
  }

  window.KBCFX = { Host, Celebration, Fireworks, OUTFITS };
})();
