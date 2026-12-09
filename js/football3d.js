// Footble's pitch: a bold, cel-shaded anime football scene drawn with three.js. Original characters
// (spiky hair, big eyes, ink outlines) with jointed limbs, so they really run, plant, swing through and
// follow through; keepers dive, walls jump, defenders slide in. On top, a 2D layer does the anime
// tropes: concentration speed lines, the eye close-up cut-in and aura before a big shot, impact frames
// (the picture inverts for a split second), a flaming ball, slow motion at the goal, screen shake,
// burst rays and manga sound effects.
//
// window.Football3D(canvas, api, opts) -> { draw(dt), resize(), insets(top, bottom), setup(st), play(outcome) }
// Outcomes come from js/footble.js: { type: "goal", style: [text, u, v, path], tier: 0 worldie | 1 clinical | 2 scrappy }
// or { type: "miss", how: "saved" | "post" | "bar" | "over" | "wide" | "wall" } or { type: "slow" }.
(function () {
  "use strict";

  function Football3D(canvas, api = {}, opts = {}) {
    const T = window.THREE;
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const lerp = (a, b, k) => a + (b - a) * k;
    const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);
    const ease = (k) => ((k = clamp01(k)), k * k * (3 - 2 * k));
    const easeOut = (k) => 1 - Math.pow(1 - clamp01(k), 3);

    // ---------- renderer, camera, light ----------
    const renderer = opts.noRender ? null : new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    if (renderer) {
      renderer.shadowMap.enabled = true;
      renderer.outputEncoding = T.sRGBEncoding;
    }
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(55, 1, 0.1, 500);
    scene.add(camera);
    scene.add(new T.HemisphereLight("#ffffff", "#5c8a4a", 0.65));
    const sun = new T.DirectionalLight("#ffffff", 0.9);
    sun.position.set(18, 40, 25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 120 });
    scene.add(sun);
    // anime sky: a bright gradient dome
    {
      const c = document.createElement("canvas");
      c.width = 2;
      c.height = 256;
      const g = c.getContext("2d");
      const gr = g.createLinearGradient && g.createLinearGradient(0, 0, 0, 256);
      if (gr) {
        gr.addColorStop(0, "#1e6fe8");
        gr.addColorStop(0.55, "#6fb8ff");
        gr.addColorStop(1, "#e8f6ff");
        g.fillStyle = gr;
        g.fillRect(0, 0, 2, 256);
      }
      const t = new T.CanvasTexture(c);
      t.encoding = T.sRGBEncoding;
      const sky = new T.Mesh(new T.SphereGeometry(300, 16, 12), new T.MeshBasicMaterial({ map: t, side: T.BackSide, fog: false }));
      scene.add(sky);
    }

    // ---------- cel shading and ink outlines ----------
    const ramp = (() => {
      const d = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
      const t = new T.DataTexture(d, 3, 1, T.RGBAFormat);
      t.minFilter = t.magFilter = T.NearestFilter;
      t.generateMipmaps = false;
      t.needsUpdate = true;
      return t;
    })();
    const toon = (color, map) => new T.MeshToonMaterial({ color, gradientMap: ramp, map: map || null });
    const INK = new T.MeshBasicMaterial({ color: "#14121a", side: T.BackSide });
    function inked(geo, mat, thick = 1.07) {
      const m = new T.Mesh(geo, mat);
      m.castShadow = true;
      const o = new T.Mesh(geo, INK);
      o.scale.setScalar(thick);
      m.add(o);
      return m;
    }
    function tex(w, h, paint) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      paint(c.getContext("2d"), w, h);
      const t = new T.CanvasTexture(c);
      t.encoding = T.sRGBEncoding;
      return t;
    }

    // ---------- the pitch, the goal, the stands ----------
    const grassTex = tex(64, 64, (g) => {
      for (let y = 0; y < 64; y++) {
        g.fillStyle = Math.floor(y / 32) % 2 ? "#4fbf55" : "#44ad4a";
        g.fillRect(0, y, 64, 1);
      }
    });
    grassTex.wrapS = grassTex.wrapT = T.RepeatWrapping;
    grassTex.repeat.set(6, 12);
    const pitch = new T.Mesh(new T.PlaneGeometry(90, 120), toon("#ffffff", grassTex));
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0, 50);
    pitch.receiveShadow = true;
    scene.add(pitch);
    const lineMat = new T.MeshBasicMaterial({ color: "#ffffff" });
    const lineBox = (w, d, x, z) => {
      const l = new T.Mesh(new T.BoxGeometry(w, 0.02, d), lineMat);
      l.position.set(x, 0.012, z);
      scene.add(l);
    };
    lineBox(68, 0.12, 0, 0); // goal line
    lineBox(40.3, 0.12, 0, 16.5); // penalty area
    lineBox(0.12, 16.5, -20.15, 8.25);
    lineBox(0.12, 16.5, 20.15, 8.25);
    lineBox(18.3, 0.12, 0, 5.5); // six-yard box
    lineBox(0.12, 5.5, -9.15, 2.75);
    lineBox(0.12, 5.5, 9.15, 2.75);
    {
      const spot = new T.Mesh(new T.CircleGeometry(0.15, 12), lineMat);
      spot.rotation.x = -Math.PI / 2;
      spot.position.set(0, 0.013, 11);
      scene.add(spot);
    }
    // the goal: posts, bar and a net
    const GW = 7.32, GH = 2.44, GD = 1.8;
    const postMat = toon("#ffffff");
    const post = (w, h, d, x, y, z) => {
      const m = inked(new T.BoxGeometry(w, h, d), postMat, 1.15);
      m.position.set(x, y, z);
      scene.add(m);
    };
    post(0.12, GH, 0.12, -GW / 2, GH / 2, 0);
    post(0.12, GH, 0.12, GW / 2, GH / 2, 0);
    post(GW + 0.12, 0.12, 0.12, 0, GH, 0);
    // the net: a grid that bulges where the ball hits
    const netGeo = new T.PlaneGeometry(GW, GH, 24, 8);
    const netBase = netGeo.attributes.position.array.slice();
    const net = new T.Mesh(netGeo, new T.MeshBasicMaterial({ color: "#ffffff", wireframe: true, transparent: true, opacity: 0.55 }));
    net.position.set(0, GH / 2, -GD);
    scene.add(net);
    const netTop = new T.Mesh(new T.PlaneGeometry(GW, GD, 24, 6), net.material);
    netTop.rotation.x = Math.PI / 2;
    netTop.position.set(0, GH, -GD / 2);
    scene.add(netTop);
    for (const s of [-1, 1]) {
      const side = new T.Mesh(new T.PlaneGeometry(GD, GH, 6, 8), net.material);
      side.rotation.y = Math.PI / 2;
      side.position.set((s * GW) / 2, GH / 2, -GD / 2);
      scene.add(side);
    }
    function bulgeNet(x, y, k) {
      const p = netGeo.attributes.position.array;
      for (let i = 0; i < p.length; i += 3) {
        const dx = p[i] - x, dy = netBase[i + 1] + GH / 2 - y;
        const f = Math.max(0, 1 - Math.hypot(dx, dy) / 1.6) * k;
        p[i + 2] = netBase[i + 2] - f * 1.1;
      }
      netGeo.attributes.position.needsUpdate = true;
    }
    // stands behind the goal and down the sides, full of colour
    const crowdTex = tex(64, 32, (g) => {
      g.fillStyle = "#2b3350";
      g.fillRect(0, 0, 64, 32);
      const cols = ["#ff4d6d", "#ffd23f", "#3ddc97", "#4cc9f0", "#ffffff", "#9b5de5", "#ff8c42"];
      for (let y = 1; y < 32; y += 3)
        for (let x = 0; x < 64; x += 2) {
          if (Math.random() < 0.12) continue;
          g.fillStyle = cols[Math.floor(Math.random() * cols.length)];
          g.fillRect(x, y, 2, 2);
        }
    });
    crowdTex.wrapS = T.RepeatWrapping;
    for (const [w, x, z, ry] of [[110, 0, -16, 0], [80, -46, 30, Math.PI / 2], [80, 46, 30, -Math.PI / 2]]) {
      for (let tier = 0; tier < 3; tier++) {
        const t2 = crowdTex.clone();
        t2.needsUpdate = true;
        t2.repeat.set(w / 12, 1);
        const st = new T.Mesh(new T.BoxGeometry(w, 4, 5), [toon("#5a6488"), toon("#5a6488"), toon("#7a84a8"), toon("#5a6488"), toon("#ffffff", t2), toon("#5a6488")]);
        const off = tier * 5;
        st.position.set(x + (ry ? Math.sign(x) * off : 0), 2 + tier * 3.6, z - (ry ? 0 : off));
        st.rotation.y = ry;
        scene.add(st);
      }
    }
    // advertising boards
    for (let i = -5; i <= 5; i++) {
      const b = inked(new T.BoxGeometry(9, 0.9, 0.2), toon(pick(["#ff3b5c", "#ffd23f", "#00b4d8", "#7b2cbf", "#ffffff"])), 1.04);
      b.position.set(i * 9.5, 0.45, -6);
      scene.add(b);
    }

    // ---------- anime people ----------
    const SKIN = ["#f6d1b1", "#e8b48f", "#c98d64", "#8d5a3b", "#f3c9a0"];
    const HAIR = ["#1b1b2e", "#2a1d14", "#f2d24b", "#d8dde8", "#e2453c", "#3a5bd9", "#6b3fa0"];
    function eyesTex(iris) {
      return tex(64, 64, (g) => {
        g.clearRect(0, 0, 64, 64);
        for (const x of [17, 47]) {
          g.fillStyle = "#ffffff";
          g.beginPath();
          g.ellipse(x, 34, 9, 11, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = iris;
          g.beginPath();
          g.ellipse(x, 35, 6, 9, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = "#0d0d14";
          g.beginPath();
          g.ellipse(x, 36, 3, 5, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = "#ffffff";
          g.beginPath();
          g.arc(x - 2, 31, 2.2, 0, Math.PI * 2);
          g.fill();
          // a sharp brow
          g.strokeStyle = "#14121a";
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(x - 10, x < 32 ? 19 : 23);
          g.lineTo(x + 10, x < 32 ? 23 : 19);
          g.stroke();
          g.lineWidth = 2;
          g.beginPath();
          g.ellipse(x, 34, 9, 11, 0, Math.PI * 1.05, Math.PI * 1.95);
          g.stroke();
        }
      });
    }
    function jerseyTex(color, num, trim) {
      return tex(64, 64, (g) => {
        g.fillStyle = color;
        g.fillRect(0, 0, 64, 64);
        g.fillStyle = trim;
        g.fillRect(0, 0, 64, 6);
        if (num) {
          g.font = "bold 34px Arial, sans-serif";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.lineWidth = 5;
          g.strokeStyle = "#14121a";
          g.strokeText(num, 32, 36);
          g.fillStyle = trim;
          g.fillText(num, 32, 36);
        }
      });
    }
    // a person: hips -> torso -> head; hips -> thigh -> shin -> boot; torso -> upper arm -> forearm -> glove
    function person(o) {
      const skin = o.skin || pick(SKIN);
      const hair = o.hair || pick(HAIR);
      const root = new T.Group();
      const hips = new T.Group();
      hips.position.y = 0.95;
      root.add(hips);
      const torso = new T.Group();
      hips.add(torso);
      const shirt = toon("#ffffff", jerseyTex(o.shirt, o.num, o.trim || "#ffffff"));
      const chest = inked(new T.BoxGeometry(0.46, 0.58, 0.25), [toon(o.shirt), toon(o.shirt), toon(o.shirt), toon(o.shirt), toon(o.shirt), shirt]);
      chest.position.y = 0.32;
      torso.add(chest);
      const shorts = inked(new T.BoxGeometry(0.44, 0.22, 0.26), toon(o.shorts));
      shorts.position.y = 0.0;
      torso.add(shorts);
      // head with spiky hair and big eyes
      const head = new T.Group();
      head.position.y = 0.7;
      torso.add(head);
      const skull = inked(new T.SphereGeometry(0.17, 14, 10), toon(skin), 1.08);
      skull.position.y = 0.14;
      head.add(skull);
      const face = new T.Mesh(new T.PlaneGeometry(0.26, 0.26), new T.MeshBasicMaterial({ map: eyesTex(o.iris || pick(["#3a7bd5", "#2bb3a3", "#d6a21e", "#c0392b", "#7d3cff"])), transparent: true }));
      face.position.set(0, 0.13, 0.168);
      head.add(face);
      const hairMat = toon(hair);
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2;
        const spike = inked(new T.ConeGeometry(0.07, 0.24 + Math.random() * 0.12, 5), hairMat, 1.1);
        spike.position.set(Math.sin(a) * 0.12, 0.25 + Math.random() * 0.03, Math.cos(a) * 0.1 - 0.03);
        spike.rotation.set(-Math.cos(a) * 0.9 - 0.3, 0, Math.sin(a) * 0.9);
        head.add(spike);
      }
      const fringe = inked(new T.ConeGeometry(0.06, 0.22, 4), hairMat, 1.1);
      fringe.position.set(0.04, 0.24, 0.13);
      fringe.rotation.set(1.9, 0, -0.3);
      head.add(fringe);
      // limbs: each joint is a group; the mesh hangs below it
      const seg = (len, r, mat) => {
        const g = new T.Group();
        const geo = new T.CylinderGeometry(r, r * 0.85, len, 8);
        geo.translate(0, -len / 2, 0);
        g.add(inked(geo, mat, 1.12));
        return g;
      };
      const limbs = {};
      for (const s of [-1, 1]) {
        const k = s < 0 ? "L" : "R";
        const thigh = seg(0.45, 0.09, toon(o.shorts));
        thigh.position.set(s * 0.12, -0.02, 0);
        hips.add(thigh);
        const shin = seg(0.44, 0.07, toon(o.socks || "#ffffff"));
        shin.position.y = -0.45;
        thigh.add(shin);
        const boot = inked(new T.BoxGeometry(0.11, 0.08, 0.24), toon(o.boots || "#14121a"), 1.1);
        boot.position.set(0, -0.46, 0.06);
        shin.add(boot);
        const upper = seg(0.3, 0.06, toon(o.shirt));
        upper.position.set(s * 0.29, 0.55, 0);
        torso.add(upper);
        const fore = seg(0.28, 0.05, toon(o.gloves ? o.shirt : skin));
        fore.position.y = -0.3;
        upper.add(fore);
        const hand = inked(new T.SphereGeometry(o.gloves ? 0.08 : 0.05, 8, 6), toon(o.gloves || skin), 1.1);
        hand.position.y = -0.3;
        fore.add(hand);
        Object.assign(limbs, { ["thigh" + k]: thigh, ["shin" + k]: shin, ["arm" + k]: upper, ["fore" + k]: fore });
      }
      scene.add(root);
      return { root, hips, torso, head, ...limbs };
    }
    // poses: angles in radians for each joint
    function pose(p, q) {
      p.hips.position.y = q.hy ?? 0.95;
      p.torso.rotation.set(q.lean || 0, q.twist || 0, q.tilt || 0);
      p.head.rotation.set(q.nod || 0, 0, 0);
      p.thighL.rotation.set(q.tL || 0, 0, q.tLz || 0);
      p.thighR.rotation.set(q.tR || 0, 0, q.tRz || 0);
      p.shinL.rotation.x = q.kL || 0;
      p.shinR.rotation.x = q.kR || 0;
      p.armL.rotation.set(q.aL || 0, 0, q.aLz ?? 0.15);
      p.armR.rotation.set(q.aR || 0, 0, q.aRz ?? -0.15);
      p.foreL.rotation.x = q.eL || 0;
      p.foreR.rotation.x = q.eR || 0;
    }
    const mix = (A, B, k) => {
      const o = {};
      for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) o[key] = lerp(A[key] ?? DEF[key] ?? 0, B[key] ?? DEF[key] ?? 0, k);
      return o;
    };
    const DEF = { hy: 0.95, aLz: 0.15, aRz: -0.15 };
    const run = (t, amp = 1) => {
      const s = Math.sin(t);
      return { hy: 0.93 + Math.abs(Math.cos(t)) * 0.05, lean: -0.3 * amp, tL: s * 1.0 * amp, tR: -s * 1.0 * amp, kL: Math.max(0, -s) * 1.5 * amp, kR: Math.max(0, s) * 1.5 * amp, aL: -s * 0.9 * amp, aR: s * 0.9 * amp, eL: -1.3, eR: -1.3 };
    };
    const IDLE = (t) => ({ hy: 0.95 + Math.sin(t * 2) * 0.01, aLz: 0.2, aRz: -0.2, eL: -0.3, eR: -0.3, kL: 0.15, kR: 0.15, tL: -0.08, tR: -0.08 });
    // the strike: the plant, the wind-up and the swing through
    const KICK_BACK = { lean: 0.1, tL: 0.3, kL: 0.3, tR: 1.1, kR: 1.9, aL: -0.4, aLz: 1.1, aR: 0.4, aRz: -1.2, eL: -0.4, eR: -0.4, twist: 0.3 };
    const KICK_HIT = { lean: 0.15, tL: 0.25, kL: 0.4, tR: -1.2, kR: 0.15, aLz: 1.3, aRz: -1.3, twist: -0.2 };
    const KICK_FOLLOW = { lean: 0.3, tL: 0.2, kL: 0.3, tR: -1.9, kR: 0.1, aLz: 1.4, aRz: -1.0, aR: -0.6, twist: -0.4 };
    const KEEP_READY = { hy: 0.78, lean: -0.35, tL: -0.6, tR: -0.6, kL: 1.0, kR: 1.0, aL: -0.9, aR: -0.9, aLz: 0.6, aRz: -0.6, eL: -0.5, eR: -0.5 };
    const KEEP_DIVE = { hy: 0.95, lean: 0, tL: 0.2, tR: -0.3, kL: 0.4, kR: 0.2, aL: -2.9, aR: -2.9, aLz: 0.3, aRz: -0.3, eL: 0, eR: 0 };
    const CELEBRATE = { hy: 1.05, lean: 0.25, aL: -2.8, aR: -2.8, aLz: 0.5, aRz: -0.5, eL: 0, eR: 0, tL: 0.2, tR: -0.3, kL: 0.6, kR: 0.2, nod: -0.4 };
    const SLIDE = { hy: 0.3, lean: 0.9, tL: -1.4, tR: -1.2, kL: 0.2, kR: 0.4, aL: -0.6, aLz: 1.0, aRz: -0.3 };
    const JUMP_WALL = { hy: 1.4, aL: -0.2, aR: -0.2, aLz: 0.3, aRz: -0.3, kL: 0.8, kR: 0.8, tL: -0.3, tR: -0.3 };

    // ---------- the cast ----------
    const US = { shirt: "#1d4fe0", shorts: "#f4f6ff", socks: "#1d4fe0", trim: "#ffffff", num: "10", hair: "#14152a", iris: "#3fa8ff" };
    const THEM = { shirt: "#e8283c", shorts: "#1b1b1b", socks: "#e8283c", trim: "#ffffff" };
    const KEEP = { shirt: "#c6ff3a", shorts: "#1b1b1b", socks: "#c6ff3a", gloves: "#ffffff", trim: "#1b1b1b", num: "1", iris: "#d6a21e" };
    const striker = person(US);
    const keeper = person(KEEP);
    const wall = [0, 1, 2, 3].map((i) => person({ ...THEM, num: String(4 + i) }));
    const defs = [0, 1].map((i) => person({ ...THEM, num: String(2 + i) }));
    const crosser = person({ ...US, num: "7", hair: "#f2d24b" });
    // the ball
    const ballTex = tex(64, 32, (g) => {
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, 64, 32);
      g.fillStyle = "#14121a";
      for (const [x, y] of [[8, 8], [24, 20], [40, 8], [56, 20], [16, 28], [48, 28]]) {
        g.beginPath();
        for (let i = 0; i < 5; i++) g.lineTo(x + Math.cos((i / 5) * 6.28) * 5, y + Math.sin((i / 5) * 6.28) * 5);
        g.fill();
      }
    });
    const ball = inked(new T.SphereGeometry(0.11, 14, 10), toon("#ffffff", ballTex), 1.12);
    scene.add(ball);

    // ---------- the chances ----------
    // striker spot (x, z) and the camera; goal mouth is at z = 0
    const SPOTS = {
      penalty: { bx: 0, bz: 11 },
      freekick: { bx: 2.5, bz: 22, wall: 4 },
      oneonone: { bx: -1, bz: 12, rush: true },
      volley: { bx: 1.5, bz: 12, cross: "drop" },
      header: { bx: -1, bz: 7, cross: "corner" },
      longrange: { bx: -3, bz: 27, defs: 2 },
      tight: { bx: 13, bz: 6, defs: 1 },
    };
    let key = "penalty", spot = SPOTS.penalty;
    function layout(k) {
      key = SPOTS[k] ? k : "penalty";
      spot = SPOTS[key];
      const { bx, bz } = spot;
      // the striker stands behind the ball, looking at goal
      striker.root.position.set(bx + 0.6, 0, bz + 2.2);
      striker.root.lookAt(0, 0, 0);
      keeper.root.position.set(0, 0, spot.rush ? 1.5 : 0.4);
      keeper.root.lookAt(bx, 0, bz);
      wall.forEach((w, i) => {
        w.root.visible = !!spot.wall;
        if (!spot.wall) return;
        // 9.15 m towards goal, lined up across the shot
        const dx = -bx, dz = -bz, L = Math.hypot(dx, dz);
        const cx = bx + (dx / L) * 9.15, cz = bz + (dz / L) * 9.15;
        w.root.position.set(cx + (i - 1.5) * 0.55 * (dz / L) * -1, 0, cz + (i - 1.5) * 0.55 * (dx / L));
        w.root.lookAt(bx, 0, bz);
        pose(w, { aL: 0.1, aR: 0.1, aLz: 0.6, aRz: -0.6, eL: -1.7, eR: -1.7 });
      });
      defs.forEach((d, i) => {
        d.root.visible = i < (spot.defs || 0);
        d.root.position.set(bx * 0.5 + (i ? 3 : -2.5), 0, bz * 0.55 + i * 2);
        d.root.lookAt(bx, 0, bz);
      });
      crosser.root.visible = !!spot.cross;
      crosser.root.position.set(spot.cross === "corner" ? -30 : -22, 0, spot.cross === "corner" ? 1 : 14);
      crosser.root.lookAt(bx, 0, bz);
      ball.visible = true;
      ball.position.set(bx, 0.11, bz);
      bulgeNet(0, 0, 0);
      pose(striker, IDLE(0));
      pose(keeper, KEEP_READY);
      camHome(true);
    }
    // camera: just behind the striker's shoulder, looking at goal
    const camPos = new T.Vector3(), camLook = new T.Vector3(), camWantPos = new T.Vector3(), camWantLook = new T.Vector3();
    function camHome(snap) {
      const s = striker.root.position;
      const d = Math.hypot(s.x, s.z) || 1;
      camWantPos.set(s.x + (s.x / d) * 3.2 + 0.9, 2.0, s.z + (s.z / d) * 3.2);
      camWantLook.set(0, 1.1, 0);
      if (snap) {
        camPos.copy(camWantPos);
        camLook.copy(camWantLook);
      }
    }
    layout("penalty");

    // ---------- the 2D anime layer ----------
    const fx = document.createElement("canvas");
    fx.className = "fx-layer";
    Object.assign(fx.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none" });
    if (canvas.parentElement) canvas.parentElement.append(fx);
    const g2 = fx.getContext("2d");
    let FW = 1, FH = 1, DPR = 1;
    const FX = { lines: 0, flash: 0, flashColor: "#ffffff", cut: null, text: null, shake: 0, burst: 0, trail: [], aura: 0, sfx: [] };
    function project(v3) {
      const v = v3.clone().project(camera);
      return [((v.x + 1) / 2) * FW, ((1 - v.y) / 2) * FH, v.z < 1];
    }
    function drawFX(dt) {
      if (!g2.clearRect) return;
      g2.setTransform(DPR, 0, 0, DPR, 0, 0);
      g2.clearRect(0, 0, FW, FH);
      const cx = FW / 2, cy = FH * 0.45;
      // concentration lines
      if (FX.lines > 0.02) {
        g2.save();
        g2.globalAlpha = Math.min(1, FX.lines);
        g2.fillStyle = "#ffffff";
        const R = Math.hypot(FW, FH);
        for (let i = 0; i < 90; i++) {
          const a = (i / 90) * Math.PI * 2 + Math.random() * 0.05;
          const r0 = R * (0.28 + Math.random() * 0.12);
          const w = 0.004 + Math.random() * 0.01;
          g2.beginPath();
          g2.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
          g2.lineTo(cx + Math.cos(a - w) * r0, cy + Math.sin(a - w) * r0);
          g2.lineTo(cx + Math.cos(a + w) * r0, cy + Math.sin(a + w) * r0);
          g2.fill();
        }
        g2.restore();
        FX.lines = Math.max(0, FX.lines - dt * 1.4);
      }
      // the aura around the striker
      if (FX.aura > 0.02) {
        const [sx, sy] = project(striker.root.position.clone().add(new T.Vector3(0, 1, 0)));
        const scale = FH / 6;
        g2.save();
        g2.globalAlpha = Math.min(0.9, FX.aura);
        for (let i = 0; i < 14; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
          const h = scale * (0.8 + Math.random() * 1.2);
          g2.fillStyle = i % 2 ? "#5ad1ff" : "#1d6bff";
          g2.beginPath();
          g2.moveTo(sx + Math.cos(a + 1.57) * scale * 0.25, sy + scale * 0.9);
          g2.quadraticCurveTo(sx + Math.cos(a) * scale * 0.7, sy, sx + Math.cos(a) * h * 0.5, sy - h);
          g2.quadraticCurveTo(sx + Math.cos(a) * scale * 0.3, sy, sx - Math.cos(a + 1.57) * scale * 0.25, sy + scale * 0.9);
          g2.fill();
        }
        g2.restore();
      }
      // the flaming ball
      if (FX.trail.length) {
        for (const p of FX.trail) {
          p.life -= dt * 2.2;
          if (p.life <= 0) continue;
          g2.globalAlpha = p.life;
          g2.fillStyle = p.c;
          g2.beginPath();
          g2.arc(p.x + (Math.random() - 0.5) * 4, p.y - (1 - p.life) * 18, p.r * p.life, 0, Math.PI * 2);
          g2.fill();
        }
        g2.globalAlpha = 1;
        FX.trail = FX.trail.filter((p) => p.life > 0);
      }
      // burst rays behind the big text
      if (FX.burst > 0.02) {
        g2.save();
        g2.translate(cx, cy);
        g2.rotate(performance.now() / 1500);
        g2.globalAlpha = Math.min(0.85, FX.burst);
        for (let i = 0; i < 24; i++) {
          g2.fillStyle = i % 2 ? "#ffd23f" : "#ff8c42";
          g2.beginPath();
          g2.moveTo(0, 0);
          const a = (i / 24) * Math.PI * 2;
          const R = Math.max(FW, FH);
          g2.lineTo(Math.cos(a) * R, Math.sin(a) * R);
          g2.lineTo(Math.cos(a + 0.13) * R, Math.sin(a + 0.13) * R);
          g2.fill();
        }
        g2.restore();
        FX.burst = Math.max(0, FX.burst - dt * 0.9);
      }
      // the cut-in: a slanted panel with a close-up of the eyes
      if (FX.cut) {
        const c = FX.cut;
        c.t += dt;
        const k = Math.min(1, c.t / 0.12), out = c.t > c.dur - 0.12 ? 1 - (c.t - (c.dur - 0.12)) / 0.12 : 1;
        const h = FH * 0.24, y0 = FH * 0.2;
        g2.save();
        g2.globalAlpha = Math.max(0, out);
        g2.translate((1 - k) * -FW, 0);
        g2.beginPath();
        g2.moveTo(0, y0 + h * 0.25);
        g2.lineTo(FW, y0 - h * 0.1);
        g2.lineTo(FW, y0 + h * 0.95);
        g2.lineTo(0, y0 + h * 1.25);
        g2.closePath();
        g2.fillStyle = "#14121a";
        g2.fill();
        g2.save();
        g2.clip();
        // panel speed lines
        g2.strokeStyle = c.color;
        g2.globalAlpha *= 0.5;
        for (let i = 0; i < 30; i++) {
          const yy = y0 + Math.random() * h * 1.3;
          g2.lineWidth = 1 + Math.random() * 3;
          g2.beginPath();
          g2.moveTo(0, yy);
          g2.lineTo(FW, yy - h * 0.3);
          g2.stroke();
        }
        g2.globalAlpha = Math.max(0, out);
        // the eyes, big and fierce
        const ex = FW / 2, ey = y0 + h * 0.55, s = h * 0.32;
        for (const side of [-1, 1]) {
          const x = ex + side * s * 2.1;
          g2.fillStyle = "#ffffff";
          g2.beginPath();
          g2.moveTo(x - s * 1.4, ey);
          g2.quadraticCurveTo(x, ey - s * 1.1, x + s * 1.4, ey - (side > 0 ? 0.2 : -0.2) * s);
          g2.quadraticCurveTo(x, ey + s * 0.7, x - s * 1.4, ey);
          g2.fill();
          g2.fillStyle = c.color;
          g2.beginPath();
          g2.arc(x, ey - s * 0.05, s * 0.48, 0, Math.PI * 2);
          g2.fill();
          g2.fillStyle = "#0d0d14";
          g2.beginPath();
          g2.ellipse(x, ey - s * 0.05, s * 0.12, s * 0.38, 0, 0, Math.PI * 2);
          g2.fill();
          g2.fillStyle = "#ffffff";
          g2.beginPath();
          g2.arc(x - s * 0.18, ey - s * 0.25, s * 0.12, 0, Math.PI * 2);
          g2.fill();
          g2.strokeStyle = "#f4f4f4";
          g2.lineWidth = s * 0.16;
          g2.beginPath();
          g2.moveTo(x - s * 1.5 * side, ey - s * 1.25);
          g2.lineTo(x + s * 1.3 * side, ey - s * 0.75);
          g2.stroke();
        }
        g2.restore();
        // the caption
        g2.font = `${Math.round(h * 0.3)}px Bangers, Impact, sans-serif`;
        g2.textAlign = "right";
        g2.lineWidth = h * 0.06;
        g2.strokeStyle = "#14121a";
        g2.fillStyle = c.color;
        g2.strokeText(c.text, FW - h * 0.3, y0 + h * 1.18);
        g2.fillText(c.text, FW - h * 0.3, y0 + h * 1.18);
        g2.restore();
        if (c.t >= c.dur) FX.cut = null;
      }
      // manga sound effects
      for (const s of FX.sfx) {
        s.t += dt;
        const k = Math.min(1, s.t / 0.1);
        g2.save();
        g2.globalAlpha = Math.max(0, 1 - Math.max(0, s.t - s.dur + 0.25) / 0.25);
        g2.translate(s.x * FW, s.y * FH);
        g2.rotate(s.rot);
        g2.scale(0.5 + k * 0.5, 0.5 + k * 0.5);
        g2.font = `${Math.round(FH * s.size)}px Bangers, Impact, sans-serif`;
        g2.textAlign = "center";
        g2.textBaseline = "middle";
        g2.lineJoin = "round";
        g2.lineWidth = FH * s.size * 0.18;
        g2.strokeStyle = "#14121a";
        g2.strokeText(s.text, 0, 0);
        g2.fillStyle = s.color;
        g2.fillText(s.text, 0, 0);
        g2.restore();
      }
      FX.sfx = FX.sfx.filter((s) => s.t < s.dur);
      // flash
      if (FX.flash > 0.01) {
        g2.globalAlpha = Math.min(1, FX.flash);
        g2.fillStyle = FX.flashColor;
        g2.fillRect(0, 0, FW, FH);
        g2.globalAlpha = 1;
        FX.flash = Math.max(0, FX.flash - dt * 4);
      }
    }
    const sfx = (text, x, y, size, color, dur = 1.1, rot = (Math.random() - 0.5) * 0.3) => FX.sfx.push({ text, x, y, size, color, dur, rot, t: 0 });
    // impact frame: the picture inverts for a moment
    let impactT = 0;
    function impact(ms = 110) {
      impactT = ms / 1000;
      canvas.style.filter = "invert(1) contrast(1.6) grayscale(0.4)";
      FX.flash = 0.6;
      FX.shake = 0.35;
    }

    // ---------- one chance ----------
    let A = null, resolveA = null, clock = 0;
    const T_RUN = 0.55, T_HIT = 0.72;
    function plan(out) {
      const p = { out, tier: out.tier ?? 1 };
      const start = new T.Vector3(spot.bx, 0.11, spot.bz);
      let u = 0, v = 0.3, path = "power";
      if (out.type === "goal") [, u, v, path] = out.style;
      else if (out.type === "miss") {
        p.how = out.how;
        const side = Math.random() < 0.5 ? -1 : 1;
        [u, v] = { saved: [side * 0.55, 0.4], post: [side * 1.0, 0.45], bar: [side * 0.3, 1.0], over: [side * 0.4, 1.9], wide: [side * 1.4, 0.3], wall: [0, 0.4] }[p.how] || [side * 0.5, 0.4];
      } else p.how = "slow";
      if (out.type === "goal" && path !== "chip" && Math.random() < 0.5 && Math.abs(u) > 0.1) u = -u;
      p.path = path;
      p.target = new T.Vector3((u * GW) / 2, Math.max(0.15, v * GH), 0);
      p.start = start;
      p.flight = p.tier === 0 ? 1.05 : path === "chip" ? 0.95 : p.tier === 2 ? 0.95 : 0.6;
      if (p.how === "wall") {
        const w = wall[1].root.position;
        p.target = new T.Vector3(w.x, 1.5, w.z);
        p.flight = 0.35;
      }
      if (p.how === "slow") {
        p.target = start.clone().add(new T.Vector3(1.5, 0.1, -0.5));
        p.flight = 0.3;
      }
      // bezier control point: curl bends sideways, chips go high, dips drop late
      const mid = start.clone().lerp(p.target, 0.5);
      if (path === "curl") mid.x += (p.target.x > start.x ? -1 : 1) * 3.5, mid.y += 1.4;
      else if (path === "chip") mid.y += 4.2;
      else if (path === "dip") mid.y += 2.6;
      else if (path === "round") mid.x += 3;
      else mid.y += 0.6;
      p.mid = mid;
      // keeper: right way on a save, wrong way (or too late) on a goal
      const sign = Math.sign(p.target.x) || 1;
      p.dive = p.how === "saved" ? sign : out.type === "goal" ? (path === "chip" ? pick([-1, 1]) : -sign) : pick([-1, 0, 1]);
      if (out.type === "goal" && p.tier === 2) p.dive = sign; // a scrappy one squirms in off the keeper
      p.cut = p.tier === 0 && out.type === "goal" ? "striker" : p.how === "saved" && Math.random() < 0.6 ? "keeper" : null;
      p.cutDur = p.cut ? 0.85 : 0;
      p.end = T_HIT + p.flight + 1.5;
      return p;
    }
    const bez = (a, b, c, k) => new T.Vector3(lerp(lerp(a.x, b.x, k), lerp(b.x, c.x, k), k), lerp(lerp(a.y, b.y, k), lerp(b.y, c.y, k), k), lerp(lerp(a.z, b.z, k), lerp(b.z, c.z, k), k));

    function update(dt) {
      clock += dt;
      if (impactT > 0 && (impactT -= dt) <= 0) canvas.style.filter = "";
      if (!A) {
        pose(striker, IDLE(clock));
        pose(keeper, { ...KEEP_READY, hy: 0.78 + Math.sin(clock * 3) * 0.02 });
        keeper.root.position.x = Math.sin(clock * 1.3) * 0.6;
        for (const d of defs) pose(d, IDLE(clock + 1));
        if (crosser.root.visible) pose(crosser, IDLE(clock + 2));
        return;
      }
      const p = A.p;
      // the cut-in freezes the action (real time keeps running)
      if (A.freeze > 0) {
        A.freeze -= dt;
        return;
      }
      // slow motion as a worldie nears the goal
      const flightK = (A.t - T_HIT) / p.flight;
      const slow = p.tier === 0 && p.out.type === "goal" && flightK > 0.55 && flightK < 1.05 ? 0.35 : 1;
      const t = (A.t += dt * slow);
      // a cross arrives first for volleys and headers
      const cross = spot.cross && t < T_HIT;
      // run-up
      if (t < T_RUN) {
        const k = t / T_RUN;
        const from = new T.Vector3(spot.bx + 0.6, 0, spot.bz + 2.2), to = new T.Vector3(spot.bx + 0.35, 0, spot.bz + 0.45);
        striker.root.position.lerpVectors(from, to, k);
        striker.root.lookAt(0, 0, 0);
        pose(striker, run(t * 18, 1));
        if (spot.cross === "corner") {
          // a header: the striker leaps
          striker.root.position.y = Math.sin(clamp01((t - 0.25) / 0.5) * Math.PI) * 0.7;
          pose(striker, mix(run(t * 18), { lean: 0.4, nod: 0.6, aLz: 1.2, aRz: -1.2, kL: 1.4, kR: 0.6 }, clamp01((t - 0.3) / 0.25)));
        }
        if (!A.cutDone && p.cut === "striker" && t > T_RUN - 0.05) {
          A.cutDone = true;
          A.freeze = p.cutDur;
          FX.cut = { t: 0, dur: p.cutDur, color: "#3fa8ff", text: pick(["THIS IS MY GOAL", "I WILL SCORE", "NO ONE STOPS ME", "MY WEAPON"]) };
          FX.aura = 1;
          FX.lines = 1.2;
          FX.flash = 0.5;
          sfx("ドン", 0.15, 0.62, 0.14, "#ffffff", 1.2, -0.2);
        }
      } else if (t < T_HIT + 0.35) {
        // the strike
        const k = (t - T_RUN) / (T_HIT - T_RUN);
        if (spot.cross === "corner") {
          striker.root.position.y = Math.max(0, 0.7 - (t - T_RUN) * 1.6);
          pose(striker, { lean: lerp(-0.4, 0.5, clamp01(k)), nod: lerp(-0.4, 0.7, clamp01(k)), aLz: 1.2, aRz: -1.2, kL: 1.2, kR: 0.6, tL: -0.3, tR: 0.3 });
        } else if (spot.cross === "drop") {
          // a scissor volley: the body tilts and the leg whips through
          striker.root.position.y = Math.sin(clamp01(k) * Math.PI) * 0.35;
          striker.root.rotation.z = -0.6 * Math.sin(clamp01(k) * Math.PI);
          pose(striker, k < 1 ? mix(KICK_BACK, { ...KICK_HIT, tR: -1.8 }, ease(k)) : mix({ ...KICK_HIT, tR: -1.8 }, KICK_FOLLOW, ease((t - T_HIT) / 0.35)));
        } else pose(striker, k < 1 ? mix(KICK_BACK, KICK_HIT, ease(k)) : mix(KICK_HIT, KICK_FOLLOW, ease((t - T_HIT) / 0.35)));
      } else if (p.out.type === "goal" && t > T_HIT + p.flight + 0.1) {
        // celebrate!
        const k = ease((t - T_HIT - p.flight - 0.1) / 0.4);
        striker.root.rotation.z = 0;
        striker.root.position.y = Math.abs(Math.sin((t - T_HIT - p.flight) * 6)) * 0.25 * k;
        pose(striker, mix(KICK_FOLLOW, CELEBRATE, k));
      }
      // the cross for volleys and headers
      if (cross) {
        const from = spot.cross === "corner" ? new T.Vector3(-30, 0.2, 1) : new T.Vector3(-22, 0.2, 14);
        const k = clamp01(t / T_HIT);
        const b = bez(from, new T.Vector3((from.x + spot.bx) / 2, spot.cross === "corner" ? 9 : 7, (from.z + spot.bz) / 2), new T.Vector3(spot.bx, spot.cross === "corner" ? 2.0 : 0.6, spot.bz), k);
        ball.position.copy(b);
        if (t < 0.2) pose(crosser, KICK_FOLLOW);
      }
      // the ball
      if (t >= T_HIT) {
        if (!A.hit) {
          A.hit = true;
          impact(p.tier === 0 ? 140 : 70);
          FX.lines = p.tier === 0 ? 1.1 : 0.6;
          sfx(p.how === "slow" ? "ザッ" : spot.cross === "corner" ? "ゴッ" : "ドッ", 0.5 + (Math.random() - 0.5) * 0.2, 0.55, p.tier === 0 ? 0.13 : 0.09, "#ffffff", 0.7);
          if (p.out.type === "goal" && p.tier === 0) sfx(p.out.style[0].split(/[.!]/)[0].replace(/^(A|An) /, "").toUpperCase().slice(0, 28), 0.5, 0.86, 0.07, "#ffd23f", 1.8, -0.04);
        }
        const k = clamp01((t - T_HIT) / p.flight);
        const pos = bez(p.start.clone().setY(spot.cross === "corner" ? 2.0 : spot.cross === "drop" ? 0.6 : 0.11), p.mid, p.target, p.path === "power" ? easeOut(k) * 0.4 + k * 0.6 : k);
        const after = t - T_HIT - p.flight;
        if (after > 0) {
          if (p.out.type === "goal") {
            pos.copy(p.target);
            pos.z = -Math.min(GD - 0.2, after * 6);
            pos.y = Math.max(0.11, p.target.y - after * 2.5);
            bulgeNet(p.target.x, p.target.y, Math.max(0, 1 - after * 1.2));
          } else if (p.how === "saved") {
            const kp = keeper.foreR;
            kp.updateMatrixWorld(true);
            pos.copy(kp.localToWorld(new T.Vector3(0, -0.3, 0)));
          } else if (p.how === "post" || p.how === "bar") {
            pos.set(p.target.x - Math.sign(p.target.x || 1) * after * 4, Math.max(0.11, p.target.y + after * 1.5 - after * after * 6), after * 7);
          } else if (p.how === "wall") {
            pos.set(p.target.x + after * 2, Math.max(0.11, p.target.y + after * 2 - after * after * 9), p.target.z + after * 8);
          } else if (p.how === "slow") {
            pos.set(p.target.x + after * 4, 0.11, p.target.z + after * 2);
          } else {
            pos.set(p.target.x * (1 + after * 0.6), p.target.y + after * 3, -after * 12);
          }
        }
        ball.position.copy(pos);
        ball.rotation.x += dt * 25;
        // fire trail on a worldie
        if (p.tier === 0 && p.out.type === "goal" && k < 1) {
          const [sx, sy, vis] = project(ball.position);
          if (vis) for (let i = 0; i < 4; i++) FX.trail.push({ x: sx, y: sy, r: 6 + Math.random() * 10, life: 1, c: pick(["#ffd23f", "#ff8c42", "#ff3b3b", "#ffffff"]) });
        }
        // results
        if (k >= 1 && !A.done) {
          A.done = true;
          if (p.out.type === "goal") {
            FX.burst = 1.2;
            FX.shake = 0.5;
            FX.flash = 0.35;
            FX.flashColor = "#ffffff";
            sfx("GOAL!!", 0.5, 0.42, 0.2, "#ffd23f", 1.6, -0.06);
            api.pop && api.pop("GOAL!!", "goal");
          } else if (p.how === "saved") {
            sfx("SAVED!", 0.5, 0.42, 0.16, "#7ee0ff", 1.4, 0.05);
            FX.shake = 0.3;
          } else if (p.how === "post" || p.how === "bar") sfx("CLANG!!", 0.5, 0.4, 0.15, "#ffffff", 1.3, 0.1);
          else if (p.how === "wall") sfx("BLOCKED!", 0.5, 0.42, 0.14, "#ff6b6b", 1.3);
          else if (p.how === "slow") sfx("TACKLED!", 0.5, 0.42, 0.14, "#ff6b6b", 1.3);
          else sfx("NOOO!", 0.5, 0.42, 0.15, "#ff6b6b", 1.3, -0.1);
        }
      } else if (!cross) ball.position.set(spot.bx, 0.11, spot.bz);
      // the keeper: set, then dive (or come out)
      if (t > T_HIT - 0.05) {
        const k = ease((t - T_HIT + 0.05) / Math.max(0.35, p.flight * 0.8));
        const reach = (GW / 2) * 0.8;
        const dx = p.dive * reach * (p.how === "saved" ? Math.min(1, Math.abs(p.target.x) / reach + 0.1) : 0.85);
        keeper.root.position.x = lerp(keeper.root.position.x, dx, Math.min(1, dt * 10));
        keeper.root.position.y = Math.sin(k * Math.PI * 0.85) * (p.dive ? 0.5 : 0.8);
        keeper.root.rotation.z = -p.dive * 1.25 * k;
        pose(keeper, mix(KEEP_READY, p.dive ? KEEP_DIVE : { ...KEEP_DIVE, aL: -3, aR: -3 }, k));
        if (!A.keeperCut && p.cut === "keeper" && t > T_HIT + p.flight * 0.35) {
          A.keeperCut = true;
          A.freeze = p.cutDur;
          FX.cut = { t: 0, dur: p.cutDur, color: "#d6a21e", text: pick(["NOT TODAY", "READ IT!", "THE WALL"]) };
          FX.lines = 1;
          FX.flash = 0.4;
        }
      } else if (spot.rush) {
        keeper.root.position.z = lerp(1.5, 4, ease(t / T_HIT));
        pose(keeper, run(t * 16, 0.8));
      }
      // the wall jumps, defenders close in or slide
      for (const w of wall)
        if (w.root.visible) {
          const k = Math.sin(clamp01((t - T_HIT + 0.15) / 0.5) * Math.PI);
          w.root.position.y = k * 0.45;
          pose(w, mix({ aL: 0.1, aR: 0.1, aLz: 0.6, aRz: -0.6, eL: -1.7, eR: -1.7 }, JUMP_WALL, k));
        }
      defs.forEach((d, i) => {
        if (!d.root.visible) return;
        if (p.how === "slow" && i === 0) {
          const k = ease((t - 0.2) / 0.5);
          d.root.position.lerp(new T.Vector3(spot.bx + 0.8, 0, spot.bz - 0.3), Math.min(1, dt * 6));
          pose(d, mix(run(t * 16), SLIDE, k));
        } else pose(d, run(t * 12, 0.6));
      });
      if (t > p.end && resolveA) {
        const r = resolveA;
        resolveA = null;
        r();
      }
    }

    // ---------- framing ----------
    let W = 1, H = 1, offY = 0, offTarget = 0;
    function resize() {
      const r = canvas.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      DPR = Math.min(2, window.devicePixelRatio || 1);
      FW = W;
      FH = H;
      fx.width = Math.round(W * DPR);
      fx.height = Math.round(H * DPR);
      if (!renderer) return;
      renderer.setPixelRatio(DPR);
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.fov = W / H < 0.8 ? 68 : W / H < 1.3 ? 60 : 52;
      camera.updateProjectionMatrix();
      camera.setViewOffset(W, H, 0, offY, W, H);
    }
    function insets(top, bottom) {
      offTarget = (bottom - top) / 2;
    }
    function draw(dt) {
      update(dt);
      // the camera eases after the shot towards the goal, and shakes on impact
      if (A && A.hit && A.p.tier === 0 && A.p.out.type === "goal") {
        camWantPos.set(A.p.target.x * 0.4 + 3, 1.6, 6.5);
        camWantLook.set(A.p.target.x, A.p.target.y, 0);
      } else if (A && A.hit) {
        const s = striker.root.position;
        camWantLook.set(0, 1.1, 0);
        camWantPos.set(s.x * 0.8 + 1, 2.2, s.z + 3.6);
      } else camHome(false);
      camPos.lerp(camWantPos, 1 - Math.exp(-dt * 5));
      camLook.lerp(camWantLook, 1 - Math.exp(-dt * 6));
      camera.position.copy(camPos);
      if (FX.shake > 0) {
        camera.position.x += (Math.random() - 0.5) * FX.shake * 0.4;
        camera.position.y += (Math.random() - 0.5) * FX.shake * 0.4;
        FX.shake = Math.max(0, FX.shake - dt * 1.2);
      }
      camera.lookAt(camLook);
      if (FX.aura > 0 && !(A && A.freeze > 0)) FX.aura = Math.max(0, FX.aura - dt * 1.5);
      if (Math.abs(offTarget - offY) > 0.5) {
        offY += (offTarget - offY) * (1 - Math.exp(-dt * 6));
        camera.setViewOffset(W, H, 0, offY, W, H);
      }
      if (renderer) renderer.render(scene, camera);
      drawFX(dt);
    }

    return {
      draw,
      resize,
      insets,
      setup(st) {
        if (resolveA) resolveA();
        resolveA = null;
        A = null;
        striker.root.rotation.z = 0;
        striker.root.position.y = 0;
        keeper.root.rotation.z = 0;
        keeper.root.position.y = 0;
        FX.sfx = [];
        FX.cut = null;
        FX.trail = [];
        FX.burst = 0;
        canvas.style.filter = "";
        layout(st && st.scn ? st.scn : "penalty");
      },
      play(out) {
        return new Promise((res) => {
          A = { t: 0, p: plan(out), freeze: 0 };
          resolveA = res;
        });
      },
    };
  }

  window.Football3D = Football3D;
})();
