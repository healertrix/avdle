// Crorepati portraits: the host and the experts on the line, painted like a poster: bold ink outlines,
// flat cel-shaded tones (light from the upper left) and realistic proportions.
// paint(g, spec, st) draws a head-and-shoulders figure in a 200 × 250 box.
//   spec: { female, skin, hair: style, hairColor, brow, beard, glasses, frame, age, outfit, lip, bindi, earrings, turban }
//   st:   { mood, pose, mouth (0..1, talking), blink, look (-1..1), t (ms), bob }
(() => {
  "use strict";
  const INK = "#1a1210";
  const RIM = "#a9b8ff";
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = (c) => Math.max(0, Math.min(255, Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k))));
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  }
  function seeded(seed) {
    return () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function paint(g, spec, st = {}) {
    const S = spec, o = S.outfit || {};
    const skin = S.skin, skinLo = shade(skin, -0.27), skinDeep = shade(skin, -0.45), skinHi = shade(skin, 0.2);
    const hairC = S.hairColor || "#1d1714";
    const t = st.t || 0;

    // ---------- tiny drawing kit ----------
    const path = (d) => new Path2D(d);
    const fill = (p, c, a = 1) => {
      g.globalAlpha = a;
      g.fillStyle = c;
      g.fill(p);
      g.globalAlpha = 1;
    };
    const line = (p, c, w, a = 1) => {
      g.globalAlpha = a;
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.stroke(p);
      g.globalAlpha = 1;
    };
    const ink = (p, w = 2.2) => line(p, INK, w);
    const clipTo = (p, fn) => {
      g.save();
      g.clip(p);
      fn();
      g.restore();
    };
    const ell = (x, y, rx, ry, rot = 0) => {
      const p = new Path2D();
      p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
      return p;
    };
    // a toned shape: base, a cel shadow (or any extra painting) clipped to it, then the ink outline
    const toned = (p, base, inside, w = 2.2) => {
      fill(p, base);
      if (inside) clipTo(p, inside);
      ink(p, w);
    };

    g.save();
    g.translate(0, st.bob || 0);
    g.lineJoin = "round";
    g.lineCap = "round";

    // ---------- hair behind the head (long hair, buns) ----------
    if (S.hair === "long") {
      const back = path("M62 80C56 50 80 34 100 34C120 34 144 50 138 80C141 118 147 158 154 196C130 204 70 204 46 196C53 158 59 118 62 80Z");
      toned(back, shade(hairC, -0.12), () => fill(path("M100 30L160 30L160 210L120 210C126 160 118 110 100 30Z"), shade(hairC, -0.4)));
    }
    if (S.hair === "bun") {
      const bun = ell(100, 38, 17, 14);
      toned(bun, hairC, () => fill(ell(108, 42, 12, 12), shade(hairC, -0.35)));
      line(path("M88 34Q100 28 112 36M90 42Q100 36 110 44"), shade(hairC, 0.3), 1.2, 0.6);
    }

    // ---------- torso and clothes ----------
    const torso = path("M-2 252L1 214C5 192 24 180 52 172C66 168 78 162 88 155L112 155C122 162 134 168 148 172C176 180 195 192 199 214L202 252Z");
    const coat = o.coat || "#222";
    toned(torso, coat, () => {
      fill(path("M138 168C160 176 186 186 194 206L204 252L146 252C150 228 150 196 138 168Z"), shade(coat, -0.32));
      fill(path("M-4 230C10 236 30 240 52 238L48 252L-4 252Z"), shade(coat, -0.22));
      if (o.check) {
        g.globalAlpha = 0.45;
        g.strokeStyle = o.check;
        g.lineWidth = 1.4;
        for (let x = -4; x < 204; x += 11) g.stroke(path(`M${x} 150L${x} 252`));
        for (let y = 158; y < 252; y += 11) g.stroke(path(`M-4 ${y}L204 ${y}`));
        g.globalAlpha = 1;
      }
      line(path("M18 196C32 184 48 178 64 173"), shade(coat, 0.28), 3, 0.7);
      line(path("M150 182C156 200 158 224 156 250"), shade(coat, -0.5), 1.6, 0.6);
      line(path("M150 174C176 182 192 196 197 214"), RIM, 2.4, 0.45);
      line(path("M44 200C48 216 50 234 50 252"), shade(coat, -0.4), 1.4, 0.5);
    });
    const kind = o.kind || "tie";
    const shirt = o.shirt || "#f2f2f2";
    const buttons = (x, ys, c) =>
      ys.forEach((y) => {
        fill(ell(x, y, 2.6, 2.6), shade(c, -0.25));
        fill(ell(x - 0.7, y - 0.7, 1.1, 1.1), shade(c, 0.45));
        ink(ell(x, y, 2.6, 2.6), 1);
      });
    if (kind === "tie" || kind === "bowtie" || kind === "muffler" || kind === "shirt" || kind === "blazer") {
      const open = kind === "shirt" || kind === "blazer";
      const v = path(open ? "M84 155L100 196L116 155Z" : "M85 155L100 214L115 155Z");
      toned(v, shirt, () => fill(path("M100 150L120 150L120 220L100 220Z"), shade(shirt, -0.14)));
      if (open) fill(path("M90 155C94 168 106 168 110 155Z"), skin);
      if (o.vest) toned(path("M88 184L112 184L106 252L94 252Z"), shade(o.vest, -0.05));
      if (kind === "tie") {
        toned(path("M95.5 169L104.5 169L107 178L103.5 214L96.5 214L93 178Z"), o.tie, () => fill(path("M100 160L110 160L110 216L100 216Z"), shade(o.tie, -0.3)), 1.6);
        toned(path("M95 161L105 161L104 170L96 170Z"), shade(o.tie, 0.08), null, 1.6);
        line(path("M96 186L104 182M96 198L104 194"), shade(o.tie, 0.35), 1.2, 0.6);
      }
      if (kind === "bowtie") {
        toned(path("M86 160L99 166L86 173Z"), o.acc, () => fill(path("M86 168L100 168L100 176L86 176Z"), shade(o.acc, -0.3)), 1.6);
        toned(path("M114 160L101 166L114 173Z"), shade(o.acc, -0.1), () => fill(path("M100 168L116 168L116 176L100 176Z"), shade(o.acc, -0.35)), 1.6);
        toned(ell(100, 166.5, 3.2, 3.6), shade(o.acc, -0.2), null, 1.4);
      }
      // collar points
      toned(path("M85 153L91 171L100 160Z"), shirt, () => fill(path("M92 150L102 150L102 175L92 175Z"), shade(shirt, -0.12)), 1.6);
      toned(path("M115 153L109 171L100 160Z"), shade(shirt, -0.08), null, 1.6);
      // lapels
      const lapel = o.lapel || shade(coat, -0.12);
      toned(path(open ? "M83 155L100 200L97 208L64 184L76 174L70 166Z" : "M83 155L100 218L97 224L62 186L75 176L69 167Z"), lapel, () => line(path("M70 167L76 174L62 186"), shade(lapel, 0.35), 2, 0.8));
      toned(path(open ? "M117 155L100 200L103 208L136 184L124 174L130 166Z" : "M117 155L100 218L103 224L138 186L125 176L131 167Z"), shade(lapel, -0.15));
      if (o.pocket) toned(path("M138 196L154 193L151 186L146 189L142 186Z"), o.pocket, null, 1.4);
      if (kind === "muffler") {
        const m = o.muffler;
        toned(path("M82 150C90 160 110 160 118 150L120 160C110 168 90 168 80 160Z"), m, () => fill(path("M100 148L124 148L124 170L100 170Z"), shade(m, -0.3)));
        toned(path("M86 162L96 162L94 230L82 228Z"), m, () => line(path("M84 220L94 222"), shade(m, 0.3), 1.4, 0.7));
        toned(path("M104 162L114 162L122 214L110 218Z"), shade(m, -0.2));
      }
      buttons(101.5, kind === "blazer" || kind === "shirt" ? [226] : [232, 246], "#1a1a1e");
    } else if (kind === "bandhgala" || kind === "nehru" || kind === "sherwani" || kind === "kurta") {
      if (kind === "nehru" || kind === "kurta") toned(path("M90 155L100 176L110 155Z"), kind === "kurta" ? skin : shirt);
      const band = kind === "kurta" ? null : path("M84 150L116 150L117 162C108 166 92 166 83 162Z");
      if (band) toned(band, shade(coat, 0.06), () => fill(path("M100 146L120 146L120 168L100 168Z"), shade(coat, -0.25)), 1.8);
      line(path("M100 165L100 252"), shade(coat, -0.5), 1.6);
      if (kind !== "kurta") buttons(103, [176, 192, 208, 224, 240], o.acc || "#e9c25c");
      else {
        // embroidered neckline
        line(path("M88 155L100 178L112 155"), o.acc || "#e9c25c", 2.4);
        for (let i = 0; i < 6; i++) fill(ell(100, 184 + i * 9, 1.4, 1.4), o.acc || "#e9c25c");
      }
      if (o.brooch) {
        toned(ell(66, 190, 6, 6), o.acc, () => fill(ell(68, 192, 4, 4), shade(o.acc, -0.3)), 1.6);
        fill(ell(66, 190, 2.4, 2.4), "#b0142e");
      }
      if (o.shawl) {
        toned(path("M14 198C36 182 58 172 78 166L170 252L118 252Z"), o.shawl, () => {
          fill(path("M100 200L180 200L180 252L130 252Z"), shade(o.shawl, -0.3));
          line(path("M24 198C44 186 60 178 80 174L158 252"), o.acc || "#b48628", 2.4);
        });
      }
    } else if (kind === "saree") {
      // blouse, then the pallu across the shoulder
      toned(path("M84 155C90 168 110 168 116 155Z"), skin);
      toned(path("M30 186C56 174 80 170 92 176L150 252L96 252Z"), o.drape || coat, () => {
        fill(path("M110 200L170 200L170 252L130 252Z"), shade(o.drape || coat, -0.3));
        line(path("M40 186C62 178 80 176 90 182L140 252"), o.acc || "#e9c25c", 3);
        line(path("M48 194C66 188 80 186 88 190L126 252"), o.acc || "#e9c25c", 1.2, 0.8);
      });
    } else if (kind === "sweater") {
      toned(path("M82 154C88 170 112 170 118 154Z"), shirt);
      line(path("M82 154C88 172 112 172 118 154"), shade(coat, -0.4), 3);
      for (let y = 190; y < 252; y += 10) line(path(`M40 ${y}C80 ${y + 4} 120 ${y + 4} 160 ${y}`), shade(coat, -0.2), 1, 0.4);
    }

    // ---------- arms that sit low (behind nothing) ----------
    const SLEEVE = o.sleeve || coat;
    const sleeve = (d, w = 22) => {
      const p = path(d);
      line(p, INK, w + 4.4);
      line(p, SLEEVE, w);
      line(p, shade(SLEEVE, 0.25), w * 0.25, 0.35);
    };
    const hand = (x, y, rot = 0, s = 1, kindH = "open") => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.scale(s, s);
      if (kindH === "fist") {
        const f = path("M-9 -6C-9 -12 9 -12 9 -6L10 6C10 11 -10 11 -10 6Z");
        toned(f, skin, () => fill(path("M2 -14L14 -14L14 14L2 14Z"), skinLo), 1.8);
        line(path("M-9 -2L9 -2M-9 3L9 3"), skinDeep, 1, 0.8);
      } else {
        const f = path("M-8 6C-10 -2 -9 -10 -7 -16C-6 -19 -3 -19 -3 -16L-2 -8L-1 -19C0 -22 3 -22 3 -19L3 -8L5 -17C6 -20 9 -19 8.5 -16L7 -6L10 -10C12 -12 14 -10 13 -8L8 4C6 9 -6 10 -8 6Z");
        toned(f, skin, () => fill(path("M3 -24L16 -24L16 12L3 12Z"), skinLo), 1.8);
      }
      g.restore();
    };
    const pose = st.pose;
    if (pose === "open") {
      sleeve("M40 250C30 236 22 226 14 214");
      sleeve("M160 250C170 236 178 226 186 214");
      hand(12, 208, -0.5);
      hand(188, 208, 0.5);
    } else if (pose === "cheer") {
      const w = Math.sin(t / 140) * 6;
      sleeve(`M36 194C20 168 14 ${140 + w} ${22 + w} ${96 + w}`);
      sleeve(`M164 194C180 168 186 ${140 - w} ${178 - w} ${96 - w}`);
      hand(22 + w, 86 + w, -0.1, 1.15, "fist");
      hand(178 - w, 86 - w, 0.1, 1.15, "fist");
    }

    // ---------- neck ----------
    const neck = path(S.female ? "M88 124L87 160C93 164 107 164 113 160L112 124Z" : "M85 122L84 160C92 165 108 165 116 160L115 122Z");
    toned(neck, skin, () => {
      fill(path("M80 120C88 142 112 142 120 120L122 150C110 156 90 156 78 150Z"), skinLo);
      fill(path("M108 120L124 120L124 166L110 166Z"), skinLo);
      if (!S.female) line(path("M100 146Q98 150 100 154"), skinDeep, 1.2, 0.5);
    });

    // ---------- ears ----------
    const earL = path("M70 86C62 80 58 92 61 101C63 108 67 110 71 107Z");
    const earR = path("M130 86C138 80 142 92 139 101C137 108 133 110 129 107Z");
    toned(earL, skin, () => line(path("M66 90C63 94 64 101 67 104"), skinDeep, 1.4, 0.7));
    toned(earR, skinLo, () => line(path("M134 90C137 94 136 101 133 104"), skinDeep, 1.4, 0.7));
    if (S.earrings) {
      toned(ell(64, 112, 2.6, 2.6), S.earrings, null, 1.2);
      toned(ell(136, 112, 2.6, 2.6), S.earrings, null, 1.2);
      if (S.female) {
        toned(ell(64, 118, 2, 3), S.earrings, null, 1);
        toned(ell(136, 118, 2, 3), S.earrings, null, 1);
      }
    }

    // ---------- face ----------
    const face = path(
      S.female
        ? "M70 82C70 102 75 117 86 128C91 133 95 136 100 136C105 136 109 133 114 128C125 117 130 102 130 82C130 58 118 47 100 47C82 47 70 58 70 82Z"
        : "M68 82C68 104 72 118 83 129C89 135 94 139 100 139C106 139 111 135 117 129C128 118 132 104 132 82C132 58 119 46 100 46C81 46 68 58 68 82Z"
    );
    fill(face, skin);
    clipTo(face, () => {
      // the cel shadow down the right side, under the brows and the cheekbone
      fill(path("M117 44C127 70 128 100 117 122C111 132 105 138 100 142L142 142L142 44Z"), skinLo);
      fill(ell(86, 90, 11, 6), skinLo, 0.45);
      fill(ell(114, 90, 11, 6), skinLo, 0.6);
      fill(path("M70 102C76 110 82 113 90 114C84 118 76 116 70 110Z"), skinLo, 0.55);
      // forehead light
      fill(ell(90, 62, 14, 7, -0.2), skinHi, 0.45);
      fill(ell(80, 100, 6, 4), skinHi, 0.3);
      // nose shadow and the soft shadow under it
      fill(path("M102 90C103 98 105 104 108 109C106 112 103 113 100 113Z"), skinLo);
      fill(ell(100, 116, 6, 1.6), skinLo, 0.6);
      // under the lower lip, and the chin
      fill(ell(100, 130, 7, 2.2), skinLo, 0.55);
      fill(ell(95, 133, 4, 2), skinHi, 0.3);
      // blush
      fill(ell(80, 106, 7, 4), "#d0624f", S.female ? 0.16 : 0.08);
      fill(ell(120, 106, 7, 4), "#d0624f", S.female ? 0.12 : 0.05);
      // age lines
      const age = S.age || 0;
      if (age > 0) {
        line(path("M92 109Q86 117 88 126M108 109Q114 117 112 126"), skinDeep, 1.6, 0.35 + age * 0.2);
        if (age > 1) {
          line(path("M84 62Q100 58 116 62M86 68Q100 64 114 68"), skinDeep, 1.2, 0.35);
          line(path("M74 92L70 94M74 95L71 98M126 92L130 94M126 95L129 98"), skinDeep, 1, 0.45);
        }
      } else line(path("M93 110Q88 116 89 122M107 110Q112 116 111 122"), skinDeep, 1.2, 0.25);
    });
    ink(face, 2.4);
    // a cool studio rim light down the shadow side
    line(path("M121 54C130 66 133 84 131 100C129 114 122 126 113 134"), RIM, 2, 0.6);

    // ---------- brows ----------
    const mood = st.mood;
    const BR = { proud: [-2, -2], laugh: [-2, -1], surprised: [-5, -4], sad: [-3, 2], happy: [-1, -1] }[mood] || [0, 0];
    const brow = (side, inner, outer) => {
      const s = side; // -1 left, 1 right
      const x0 = 100 + s * 4, x1 = 100 + s * 26;
      const p = path(`M${x1} ${80 + outer}C${100 + s * 20} ${75 + outer} ${100 + s * 10} ${74 + inner} ${x0} ${78 + inner}C${100 + s * 10} ${77.5 + inner} ${100 + s * 19} ${78.5 + outer} ${x1} ${82.5 + outer}Z`);
      fill(p, S.brow || hairC);
      line(p, shade(S.brow || hairC, -0.3), 0.8, 0.8);
    };
    if (mood === "think") {
      brow(-1, -3, -4);
      brow(1, 1, 1);
    } else {
      brow(-1, BR[0], BR[1]);
      brow(1, BR[0], BR[1]);
    }

    // ---------- eyes ----------
    const look = (st.look || 0) * 2.2;
    const eye = (x, y) => {
      if (st.blink) {
        fill(path(`M${x - 8} ${y}C${x - 4} ${y - 4.5} ${x + 4} ${y - 4.5} ${x + 8} ${y}C${x + 4} ${y + 3} ${x - 4} ${y + 3} ${x - 8} ${y}Z`), skinLo);
        ink(path(`M${x - 8.5} ${y}Q${x} ${y + 3} ${x + 8.5} ${y}`), 2.2);
        return;
      }
      if (mood === "laugh") {
        ink(path(`M${x - 8.5} ${y + 1.5}Q${x} ${y - 4.5} ${x + 8.5} ${y + 1.5}`), 2.4);
        line(path(`M${x - 6} ${y + 5.5}Q${x} ${y + 3.5} ${x + 6} ${y + 5.5}`), skinDeep, 1.2, 0.6);
        return;
      }
      const big = mood === "surprised" ? 1.3 : mood === "happy" || mood === "proud" ? 0.85 : 1;
      const top = 4.6 * big, bot = 3.2 * big;
      const almond = path(`M${x - 8} ${y}C${x - 4} ${y - top} ${x + 4} ${y - top} ${x + 8} ${y}C${x + 4} ${y + bot} ${x - 4} ${y + bot} ${x - 8} ${y}Z`);
      fill(almond, "#efe7df");
      clipTo(almond, () => {
        fill(ell(x + look, y + 0.3, 3.9, 3.9), S.iris || "#3b2414");
        fill(ell(x + look, y + 0.3, 2.6, 2.6), shade(S.iris || "#3b2414", 0.25), 0.5);
        fill(ell(x + look, y + 0.3, 1.8, 1.8), "#0c0706");
        fill(ell(x + look - 1.3, y - 1.2, 1.1, 1.1), "#ffffff", 0.9);
        fill(path(`M${x - 9} ${y - 6}L${x + 9} ${y - 6}L${x + 9} ${y - 2.2}L${x - 9} ${y - 2.2}Z`), skinDeep, 0.3);
      });
      ink(path(`M${x - 8.6} ${y + 0.4}C${x - 4} ${y - top - 0.6} ${x + 4} ${y - top - 0.6} ${x + 8.6} ${y - 0.4}`), S.female ? 2.9 : 2.2);
      if (S.female) ink(path(`M${x + (x < 100 ? -8.6 : 8.6)} ${y - 0.4}L${x + (x < 100 ? -11 : 11)} ${y - 2.6}`), 1.6);
      line(path(`M${x - 7} ${y + 1}C${x - 3} ${y + bot + 0.6} ${x + 3} ${y + bot + 0.6} ${x + 7} ${y + 1}`), skinDeep, 0.9, 0.8);
      line(path(`M${x - 7} ${y - 5}C${x - 3} ${y - 8} ${x + 3} ${y - 8} ${x + 7} ${y - 5}`), skinDeep, 1, 0.55);
      line(path(`M${x - 6} ${y + 5.5}Q${x} ${y + 8} ${x + 6} ${y + 5.5}`), skinDeep, 1, (S.age || 0) > 0 ? 0.5 : 0.25);
    };
    eye(86, 91);
    eye(114, 91);

    // ---------- nose ----------
    line(path("M97 92C96 100 95 104 93 108"), skinDeep, 1.1, 0.5);
    fill(ell(99, 108, 3.2, 2), skinHi, 0.7);
    ink(path("M92 107Q89.5 112 94 114"), 1.6);
    ink(path("M108 107Q110.5 112 106 114"), 1.6);
    fill(ell(95.5, 112.6, 2.3, 1.2, 0.2), skinDeep);
    fill(ell(104.5, 112.6, 2.3, 1.2, -0.2), skinDeep);
    line(path("M96 115Q100 116.5 104 115"), skinDeep, 1, 0.5);

    // ---------- beard (the goatee sits under the mouth) ----------
    const beardC = S.beardColor || hairC;
    const texture = (p, n, seed) => {
      const r = seeded(seed);
      clipTo(p, () => {
        for (let i = 0; i < n; i++) {
          const x = 66 + r() * 68, y = 86 + r() * 60;
          line(path(`M${x} ${y}l${r() * 2 - 1} ${2 + r() * 2.5}`), r() > 0.5 ? shade(beardC, 0.4) : shade(beardC, -0.35), 0.8, 0.7);
        }
      });
    };
    if (S.beard === "french") {
      const goatee = path("M90 127C94 129.5 106 129.5 110 127C112 134 106 142 100 144C94 142 88 134 90 127Z");
      toned(goatee, beardC, () => fill(path("M100 120L120 120L120 150L100 150Z"), shade(beardC, -0.22)), 1.8);
      texture(goatee, 70, 3);
      line(path("M87 120L90 128M113 120L110 128"), INK, 5.6);
      line(path("M87 120L90 128M113 120L110 128"), beardC, 3.4);
    } else if (S.beard === "full") {
      const full = path("M67 88C67 112 75 128 87 139C94 146 106 146 113 139C125 128 133 112 133 88L128 90C126 106 119 116 110 118L90 118C81 116 74 106 72 90Z");
      toned(full, beardC, () => fill(path("M108 80L140 80L140 150L104 150Z"), shade(beardC, -0.28)), 2);
      texture(full, 160, 5);
    } else if (S.beard === "stubble") {
      const stub = path("M68 94C69 112 76 126 87 136C94 141 106 141 113 136C124 126 131 112 132 94C128 110 120 118 110 119L90 119C80 118 72 110 68 94Z");
      fill(stub, beardC, 0.22);
      texture(stub, 120, 9);
    }

    // ---------- mouth ----------
    const lip = S.lip || shade(skin, -0.3);
    const m = st.mouth || 0;
    const lowerLip = (dy) => {
      const p = path(`M90 ${122.5 + dy}C95 ${128.5 + dy} 105 ${128.5 + dy} 110 ${122.5 + dy}C105 ${124.5 + dy} 95 ${124.5 + dy} 90 ${122.5 + dy}Z`);
      fill(p, shade(lip, 0.12));
      fill(ell(100, 125.6 + dy, 4.5, 1.1), "#ffffff", 0.22);
    };
    if (mood === "laugh") {
      const op = path("M86 119.5C94 121 106 121 114 119.5C110 133 90 133 86 119.5Z");
      fill(op, "#3a1412");
      clipTo(op, () => {
        fill(path("M86 118L114 118L114 123.6L86 123.6Z"), "#f1ebe2");
        fill(ell(100, 131, 8, 3.4), "#b5524f");
      });
      ink(op, 2);
    } else if (m > 0.08) {
      const h = 1.5 + m * 7;
      const op = path(`M90 122C95 120 105 120 110 122C106 ${122 + h * 1.3} 94 ${122 + h * 1.3} 90 122Z`);
      fill(op, "#3a1412");
      clipTo(op, () => fill(path("M88 120L112 120L112 123.4L88 123.4Z"), "#efe8df"));
      ink(op, 1.8);
      lowerLip(h * 0.75);
    } else if (mood === "surprised") {
      const op = ell(100, 124.5, 4.2, 5.2);
      fill(op, "#3a1412");
      ink(op, 1.8);
    } else if (mood === "happy" || mood === "proud") {
      lowerLip(0.5);
      ink(path("M87 120.5C94 126.5 106 126.5 113 120.5"), 2);
      line(path("M86 118.5L88 121.5M114 118.5L112 121.5"), skinDeep, 1.4, 0.7);
    } else if (mood === "sad") {
      lowerLip(0);
      ink(path("M90 125C95 121.5 105 121.5 110 125"), 1.9);
    } else if (mood === "think") {
      lowerLip(0);
      ink(path("M91 123.5C97 123.5 103 122.5 109 120.5"), 1.9);
    } else {
      lowerLip(0);
      ink(path("M89 122C95 123.6 105 123.6 111 122"), 1.8);
    }
    // the upper lip (or, for the host, the moustache over it)
    if (S.beard === "french" || S.beard === "full") {
      const mo = path("M85 120C89 114 96 114.4 100 116.2C104 114.4 111 114 115 120C110 118.6 104 118.8 100 119.8C96 118.8 90 118.6 85 120Z");
      toned(mo, beardC, () => fill(path("M100 110L118 110L118 124L100 124Z"), shade(beardC, -0.25)), 1.6);
      texture(mo, 30, 11);
    } else if (!(mood === "laugh") && !(m > 0.08)) {
      fill(path("M89 122C93 119.5 97 120.5 100 121C103 120.5 107 119.5 111 122C106 123 94 123 89 122Z"), lip);
    }

    // ---------- hair (front) ----------
    const hairShadow = shade(hairC, -0.35), hairHi = shade(hairC, 0.35);
    const strands = (p, seed, n, from, to) => {
      const r = seeded(seed);
      clipTo(p, () => {
        for (let i = 0; i < n; i++) {
          const x = from + r() * (to - from);
          line(path(`M${x} 66Q${x + (x - 100) * 0.12} 50 ${x + (x - 100) * 0.3 - 6} 34`), r() > 0.45 ? hairHi : hairShadow, 0.9 + r(), 0.55);
        }
      });
    };
    const hs = S.hair;
    if (S.turban) {
      const tb = path("M62 86C56 54 76 28 100 28C124 28 144 54 138 86C130 76 116 64 100 64C84 64 70 76 62 86Z");
      toned(tb, S.turban, () => {
        fill(path("M112 26L146 26L146 90L124 72C120 58 116 40 112 26Z"), shade(S.turban, -0.32));
        line(path("M66 72C80 52 108 38 132 46M64 80C82 60 110 48 136 58M70 60C88 44 108 36 124 36"), shade(S.turban, -0.4), 1.6, 0.8);
        line(path("M72 66C86 50 104 42 120 42"), shade(S.turban, 0.3), 2, 0.6);
      }, 2.4);
      fill(path("M96 64L100 52L104 64Z"), shade(S.turban, -0.45), 0.6);
    } else if (hs === "swept") {
      const p = path("M65 94C60 66 70 38 100 34C130 38 140 66 135 94C133 82 131 72 128 64C120 56 110 54 100 55C90 54 80 56 72 64C69 72 67 82 65 94Z");
      toned(p, hairC, () => {
        fill(path("M114 30L146 30L146 100L132 96C132 70 124 46 114 30Z"), hairShadow);
        strands(p, 21, 40, 66, 134);
        line(path("M78 58C86 44 98 40 112 42"), hairHi, 3, 0.6);
      }, 2.2);
    } else if (hs === "short" || hs === "part" || hs === "curly") {
      const p = path("M66 90C62 62 76 40 100 40C124 40 138 62 134 90C132 78 129 68 124 62C116 58 108 58 100 59C90 58 82 59 76 62C71 68 68 78 66 90Z");
      toned(p, hairC, () => {
        fill(path("M114 36L146 36L146 96L132 92C132 70 124 50 114 36Z"), hairShadow);
        if (hs === "part") line(path("M84 60C86 50 88 44 92 41"), hairShadow, 2, 0.9);
        strands(p, 31, 26, 68, 132);
        line(path("M80 54C88 46 98 44 108 45"), hairHi, 2.4, 0.5);
      }, 2.2);
      if (hs === "curly")
        for (let i = 0; i < 11; i++) {
          const a = Math.PI + (i / 10) * Math.PI;
          const c = ell(100 + Math.cos(a) * 32, 66 + Math.sin(a) * 26, 7, 6);
          toned(c, hairC, () => fill(ell(103 + Math.cos(a) * 32, 69 + Math.sin(a) * 26, 6, 5), hairShadow), 1.6);
        }
    } else if (hs === "bald") {
      fill(ell(88, 56, 12, 6, -0.3), skinHi, 0.5);
      const l = path("M66 96C64 86 66 76 71 70C72 78 72 88 71 98Z");
      const r = path("M134 96C136 86 134 76 129 70C128 78 128 88 129 98Z");
      toned(l, hairC, null, 1.6);
      toned(r, hairShadow, null, 1.6);
    } else if (hs === "long" || hs === "bun" || hs === "bob") {
      const cap = path("M66 84C63 56 80 40 100 40C120 40 137 56 134 84C131 66 120 52 100 51C80 52 69 66 66 84Z");
      toned(cap, hairC, () => {
        fill(path("M112 36L146 36L146 90L130 84C130 64 122 48 112 36Z"), hairShadow);
        line(path("M100 41L100 51"), hairShadow, 1.6);
        line(path("M80 50C86 44 94 42 100 42"), hairHi, 2.4, 0.6);
      }, 2.2);
      if (hs === "long" || hs === "bob") {
        const y2 = hs === "long" ? 150 : 118;
        const lsP = path(`M68 70C62 90 64 120 60 ${y2}C66 ${y2 - 10} 72 ${y2 - 30} 72 100C72 88 74 80 76 74Z`);
        const rsP = path(`M132 70C138 90 136 120 140 ${y2}C134 ${y2 - 10} 128 ${y2 - 30} 128 100C128 88 126 80 124 74Z`);
        toned(lsP, hairC, () => line(path("M66 90C64 110 64 130 62 146"), hairHi, 1.4, 0.5), 2);
        toned(rsP, hairShadow, null, 2);
      }
    }
    if (S.bindi) fill(ell(100, 76, 2.2, 2.4), S.bindi);
    if (S.tilak) {
      line(path("M94 60L94 72M100 58L100 74M106 60L106 72"), "#f2efe6", 1.6, 0.9);
      fill(ell(100, 76, 2, 2.4), "#c8102e");
    }

    // ---------- spectacles ----------
    if (S.glasses) {
      const fc = S.frame || "#151515";
      const lens = (x) => {
        const p = new Path2D();
        p.roundRect(x, 83, 23, 15, 5);
        return p;
      };
      [74, 103].forEach((x) => {
        const p = lens(x);
        fill(p, "#cfe3ff", 0.12);
        line(path(`M${x + 5} ${86}L${x + 10} ${84}M${x + 4} ${91}L${x + 13} ${85}`), "#ffffff", 1.2, 0.45);
        line(p, fc, 2.6);
      });
      line(path("M97 89Q100 86.5 103 89"), fc, 2.2);
      line(path("M74 88L67 87M126 88L133 87"), fc, 2.2);
    }

    // ---------- arms in front of the face or chest ----------
    if (pose === "namaste") {
      sleeve("M40 252C56 236 74 224 92 214");
      sleeve("M160 252C144 236 126 224 108 214");
      const palms = path("M89 228C88 206 93 186 100 176C107 186 112 206 111 228Z");
      toned(palms, skin, () => fill(path("M100 170L116 170L116 232L100 232Z"), skinLo));
      line(path("M100 180L100 226"), INK, 1.6);
      line(path("M92 200L96 198M92 208L96 206M108 200L104 198M108 208L104 206"), skinDeep, 1, 0.7);
    } else if (pose === "clap") {
      const gap = Math.abs(Math.sin(t / 110)) * 10;
      sleeve(`M36 252C52 236 70 222 ${88 - gap} 210`);
      sleeve(`M164 252C148 236 130 222 ${112 + gap} 210`);
      hand(94 - gap, 200, 0.35, 1.05);
      hand(106 + gap, 200, -0.35, 1.05);
    } else if (pose === "think") {
      sleeve("M166 252C160 222 148 196 126 160", 21);
      hand(112, 146, -0.5, 1.05, "fist");
      line(path("M104 142C104 136 108 132 112 132"), skinDeep, 1.2, 0.6);
    }
    g.restore();
  }

  // ---------------------------------------------------------------------
  // The host: silver swept-back hair, spectacles, a grey French beard
  // ---------------------------------------------------------------------
  const HOST = { skin: "#d39a72", hair: "swept", hairColor: "#c9c9c9", brow: "#d6d6d6", beard: "french", beardColor: "#dcdcdc", glasses: true, frame: "#141414", age: 2, iris: "#3a2516" };

  // ---------------------------------------------------------------------
  // Experts on the line: each one always looks the same
  // ---------------------------------------------------------------------
  const SKINS = ["#e7b993", "#dca47c", "#cc9068", "#bb7d56", "#a96c47", "#8f5737"];
  const PEOPLE = {
    "Dr. Kavita Rao": { female: true, skin: SKINS[2], hair: "bun", hairColor: "#1e1714", glasses: true, frame: "#6b3a2a", age: 1, bindi: "#a8102a", earrings: "#e3b44a", lip: "#9c3f45", outfit: { kind: "saree", coat: "#7b1f3a", drape: "#9b2a4a", acc: "#e8bf5a" } },
    "Prof. Suresh Menon": { skin: SKINS[4], hair: "bald", hairColor: "#9a9a9a", brow: "#8a8a8a", glasses: true, frame: "#1c1c1c", beard: "stubble", beardColor: "#a7a7a7", age: 2, outfit: { kind: "tie", coat: "#4b4f57", lapel: "#3a3d44", shirt: "#e9eef6", tie: "#7c2032" } },
    Ananya: { female: true, skin: SKINS[1], hair: "long", hairColor: "#2a1a12", age: 0, earrings: "#d8d8e0", lip: "#b0505a", outfit: { kind: "kurta", coat: "#1f7a6e", acc: "#f2d27a" } },
    "Col. R.S. Bedi (retd.)": { skin: SKINS[2], turban: "#1d3576", hairColor: "#e8e8e8", brow: "#dcdcdc", beard: "full", beardColor: "#ececec", age: 2, outfit: { kind: "blazer", coat: "#2f3a2a", lapel: "#262e22", shirt: "#f4f1e8", pocket: "#c9a43c" } },
    "Farah Siddiqui": { female: true, skin: SKINS[0], hair: "bob", hairColor: "#3a2418", age: 0, earrings: "#e3b44a", lip: "#a2394a", glasses: false, outfit: { kind: "blazer", coat: "#1c1c22", lapel: "#2a2a32", shirt: "#c9364a" } },
    "Vikram Iyer": { skin: SKINS[4], hair: "part", hairColor: "#16110e", beard: "stubble", age: 1, outfit: { kind: "shirt", coat: "#1d3b6e", lapel: "#162e57", shirt: "#f2f2f2" } },
    "Dr. Neha Joshi": { female: true, skin: SKINS[1], hair: "bun", hairColor: "#231711", glasses: true, frame: "#2a2a2a", age: 1, earrings: "#dcdce4", lip: "#a8464e", outfit: { kind: "blazer", coat: "#f1f1f1", lapel: "#dcdcdc", shirt: "#4a78b8", sleeve: "#ececec" } },
    Rohan: { skin: SKINS[3], hair: "curly", hairColor: "#1a120e", age: 0, beard: "stubble", outfit: { kind: "sweater", coat: "#a6532a", shirt: "#2b2b30" } },
    "Meenakshi Sundaram": { female: true, skin: SKINS[4], hair: "bun", hairColor: "#9c9c9c", brow: "#7d7d7d", glasses: true, frame: "#7a5a2a", age: 2, bindi: "#a8102a", earrings: "#e3b44a", lip: "#8a3a3a", outfit: { kind: "saree", coat: "#1f5a3a", drape: "#2a7a4e", acc: "#e9c25c" } },
    "Arjun Mehta": { skin: SKINS[1], hair: "short", hairColor: "#20160f", glasses: true, frame: "#2b2b2b", age: 0, outfit: { kind: "shirt", coat: "#2b2f36", lapel: "#22262c", shirt: "#dfe9f5" } },
    "Pandit Hariharan": { skin: SKINS[3], hair: "bald", hairColor: "#3a3a3a", brow: "#555", tilak: true, beard: "full", beardColor: "#bfbfbf", age: 2, outfit: { kind: "kurta", coat: "#e9dcc0", acc: "#b5832a", shawl: "#c8702a" } },
    "Zoya Khan": { female: true, skin: SKINS[0], hair: "long", hairColor: "#1b1310", age: 0, earrings: "#e3b44a", lip: "#b24a58", outfit: { kind: "kurta", coat: "#5a2a7a", acc: "#e9c25c" } },
  };
  function person(name) {
    if (PEOPLE[name]) return PEOPLE[name];
    // anyone else: a stable look from their name
    let h = 0;
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) | 0;
    const r = seeded(h);
    const female = r() < 0.5;
    const hairs = female ? ["long", "bun", "bob"] : ["short", "part", "curly", "bald"];
    return {
      female, skin: SKINS[Math.floor(r() * SKINS.length)], hair: hairs[Math.floor(r() * hairs.length)], hairColor: r() < 0.25 ? "#8d8d8d" : "#1e1611",
      glasses: r() < 0.4, age: Math.floor(r() * 3), beard: !female && r() < 0.4 ? (r() < 0.5 ? "full" : "stubble") : null,
      lip: female ? "#a8464e" : null, earrings: female ? "#e3b44a" : null,
      outfit: female ? { kind: r() < 0.5 ? "kurta" : "blazer", coat: ["#1f5a7a", "#7a1f3a", "#2a2a32"][Math.floor(r() * 3)], acc: "#e9c25c", shirt: "#f0f0f0" } : { kind: r() < 0.5 ? "tie" : "shirt", coat: ["#2b2f36", "#3a2a22", "#1d3b6e"][Math.floor(r() * 3)], shirt: "#eef2f7", tie: "#7c2032" },
    };
  }

  // a portrait that lives in a canvas: blinks, glances and talks on its own
  function Portrait(canvas, spec, o = {}) {
    const ctx = canvas.getContext("2d");
    const st = { mood: o.mood || null, pose: null, mouth: 0, blink: false, look: 0, t: 0, bob: 0 };
    let raf = 0, talking = false, nextBlink = 1500, blinkUntil = 0, lookT = 0;
    function frame(now) {
      raf = 0;
      if (!canvas.isConnected) return;
      raf = requestAnimationFrame(frame);
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
      if (!W || !H) return;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      if (now > nextBlink) {
        blinkUntil = now + 130;
        nextBlink = now + 2200 + Math.random() * 3500;
      }
      if (now > lookT) {
        st.look = [0, 0, -0.6, 0.6][Math.floor(Math.random() * 4)];
        lookT = now + 1200 + Math.random() * 2500;
      }
      st.blink = now < blinkUntil;
      st.t = now;
      st.mouth = talking ? Math.max(0, 0.5 + 0.5 * Math.sin(now / 62) * (0.6 + 0.4 * Math.sin(now / 170))) : 0;
      st.bob = Math.sin(now / 1100) * 1.2;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const k = Math.min(W / 176, H / 220);
      ctx.setTransform(k, 0, 0, k, W / 2 - 100 * k, H - 244 * k);
      paint(ctx, spec, st);
    }
    return {
      start() {
        if (!raf) raf = requestAnimationFrame(frame);
      },
      talk(v) {
        talking = !!v;
      },
      mood(m) {
        st.mood = m || null;
      },
      stop() {
        cancelAnimationFrame(raf);
        raf = 0;
      },
    };
  }

  window.KBCPortrait = { paint, HOST, person, Portrait, shade };
})();
