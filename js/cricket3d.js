// Cricketle's ground: a blocky (Minecraft-style) 3D stadium drawn with three.js, seen from behind the
// stumps. Characters are built from boxes with pixel-art textures and animated by swinging their limbs
// around shoulder and hip pivots. The batter's shots are two-handed swings of the arms-and-bat block in
// different planes: vertical for drives and lofts, horizontal for cuts and pulls, low for sweeps.
//
// window.Cricket3D(canvas, api) -> { draw(dt), resize(), insets(top, bottom), setup(), play(outcome) }
// api.pop(text, kind) shows the big call (SIX!, FOUR!, OUT!) over the ground.
(function () {
  "use strict";

  function Cricket3D(canvas, api = {}, opts = {}) {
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
      renderer.shadowMap.type = T.PCFShadowMap;
      renderer.outputEncoding = T.sRGBEncoding;
    }
    const scene = new T.Scene();
    const SKY = new T.Color("#8ecdf7");
    scene.background = SKY;
    scene.fog = new T.Fog(SKY, 120, 260);
    const camera = new T.PerspectiveCamera(50, 1, 0.1, 600);
    camera.position.set(0.15, 2.5, -5.4);
    camera.lookAt(0, 1.0, 11);
    scene.add(camera);
    scene.add(new T.HemisphereLight("#dff3ff", "#4a7a3a", 0.75));
    const sun = new T.DirectionalLight("#fff6e0", 0.85);
    sun.position.set(-30, 50, -20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 40, bottom: -20, near: 1, far: 150 });
    sun.target.position.set(0, 0, 12);
    scene.add(sun, sun.target);

    // ---------- pixel textures ----------
    function tex(w, h, paint) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d");
      paint(g, w, h);
      const t = new T.CanvasTexture(c);
      t.magFilter = T.NearestFilter;
      t.minFilter = T.NearestFilter;
      t.generateMipmaps = false;
      t.encoding = T.sRGBEncoding;
      return t;
    }
    const noise = (base, spread) => (g, w, h) => {
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const k = (Math.random() - 0.5) * spread;
          const c = new T.Color(base).offsetHSL(0, 0, k);
          g.fillStyle = "#" + c.getHexString();
          g.fillRect(x, y, 1, 1);
        }
    };
    const M = (o) => new T.MeshLambertMaterial(o);
    const solid = (color) => M({ color });
    const textured = (map) => M({ map });

    // ---------- the ground ----------
    const grassTex = tex(32, 32, (g) => {
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 32; x++) {
          const stripe = Math.floor(y / 16) % 2;
          const c = new T.Color(stripe ? "#5fae3e" : "#55a137").offsetHSL(0, 0, (Math.random() - 0.5) * 0.07);
          g.fillStyle = "#" + c.getHexString();
          g.fillRect(x, y, 1, 1);
        }
    });
    grassTex.wrapS = grassTex.wrapT = T.RepeatWrapping;
    grassTex.repeat.set(40, 40);
    const ground = new T.Mesh(new T.CircleGeometry(150, 48), textured(grassTex));
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = 10;
    ground.receiveShadow = true;
    scene.add(ground);
    // the pitch: a slab of packed earth
    const pitchTex = tex(16, 64, noise("#d8b57a", 0.12));
    const pitch = new T.Mesh(new T.BoxGeometry(3.05, 0.04, 24), textured(pitchTex));
    pitch.position.set(0, 0.02, 10.06);
    pitch.receiveShadow = true;
    scene.add(pitch);
    const white = solid("#ffffff");
    for (const z of [1.22, 18.9]) {
      const l = new T.Mesh(new T.BoxGeometry(5.2, 0.045, 0.06), white);
      l.position.set(0, 0.03, z);
      scene.add(l);
    }
    for (const z of [0, 20.12]) {
      const l = new T.Mesh(new T.BoxGeometry(2.64, 0.045, 0.06), white);
      l.position.set(0, 0.03, z);
      scene.add(l);
    }
    // 30-yard circle and the boundary rope, in blocks
    const ring = (r, size, gap, mat, y) => {
      const n = Math.floor((2 * Math.PI * r) / gap);
      const geo = new T.BoxGeometry(size, size * 0.6, size);
      const inst = new T.InstancedMesh(geo, mat, n);
      const m = new T.Matrix4();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        m.makeRotationY(-a);
        m.setPosition(Math.sin(a) * r, y, 10 + Math.cos(a) * r);
        inst.setMatrixAt(i, m);
      }
      scene.add(inst);
    };
    ring(28, 0.18, 2.2, white, 0.05);
    ring(66, 0.35, 0.36, white, 0.12);
    // advertising boards
    const boards = [];
    const BOARD_COLS = ["#e63946", "#ffb703", "#219ebc", "#8338ec", "#06d6a0", "#fb5607"];
    {
      const n = 60;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const col = BOARD_COLS[i % BOARD_COLS.length];
        const t = tex(16, 4, (g) => {
          g.fillStyle = col;
          g.fillRect(0, 0, 16, 4);
          g.fillStyle = "#ffffff";
          for (let x = 2; x < 14; x += 3) g.fillRect(x, 1, 2, 2);
        });
        const b = new T.Mesh(new T.BoxGeometry(7.4, 1, 0.3), textured(t));
        b.position.set(Math.sin(a) * 71, 0.5, 10 + Math.cos(a) * 71);
        b.rotation.y = a;
        scene.add(b);
        boards.push(t);
      }
    }
    // stands full of pixel people
    const crowdTex = [0, 1].map((frame) =>
      tex(32, 16, (g) => {
        g.fillStyle = "#3b4252";
        g.fillRect(0, 0, 32, 16);
        const cols = ["#ff595e", "#ffca3a", "#8ac926", "#1982c4", "#6a4c93", "#ffffff", "#f15bb5", "#00bbf9"];
        for (let y = 0; y < 16; y += 2)
          for (let x = 0; x < 32; x++) {
            if (Math.random() < 0.15) continue;
            g.fillStyle = cols[Math.floor(Math.random() * cols.length)];
            g.fillRect(x, y + (frame && Math.random() < 0.5 ? 0 : 1), 1, 1);
            g.fillStyle = "#e0ac69";
            if (Math.random() < 0.5) g.fillRect(x, y, 1, 1);
          }
      })
    );
    const crowdMat = textured(crowdTex[0]);
    const standMat = solid("#9aa3ad");
    {
      const n = 40;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        for (let tier = 0; tier < 4; tier++) {
          const r = 78 + tier * 6, h = 3 + tier * 3.2;
          const w = (2 * Math.PI * r) / n + 0.2;
          const s = new T.Mesh(new T.BoxGeometry(w, h, 6), [standMat, standMat, standMat, standMat, crowdMat, standMat]);
          s.position.set(Math.sin(a) * r, h / 2, 10 + Math.cos(a) * r);
          s.rotation.y = a + Math.PI;
          scene.add(s);
        }
      }
      // a roof band
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = 98;
        const roof = new T.Mesh(new T.BoxGeometry((2 * Math.PI * r) / n + 0.3, 1.2, 14), solid("#e9edf2"));
        roof.position.set(Math.sin(a) * r, 18, 10 + Math.cos(a) * r);
        roof.rotation.y = a;
        scene.add(roof);
      }
    }
    // floodlight towers
    for (const a of [0.8, 2.35, 3.9, 5.5]) {
      const x = Math.sin(a) * 104, z = 10 + Math.cos(a) * 104;
      const pole = new T.Mesh(new T.BoxGeometry(1.4, 46, 1.4), solid("#c9ced6"));
      pole.position.set(x, 23, z);
      const lamp = new T.Mesh(new T.BoxGeometry(7, 4.5, 1), M({ color: "#fffbe0", emissive: "#fff3b0", emissiveIntensity: 0.6 }));
      lamp.position.set(x, 47, z);
      lamp.lookAt(0, 0, 10);
      scene.add(pole, lamp);
    }
    // blocky clouds drifting by
    const clouds = [];
    const cloudMat = M({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0.25 });
    for (let i = 0; i < 9; i++) {
      const c = new T.Group();
      const n = 2 + Math.floor(Math.random() * 3);
      for (let j = 0; j < n; j++) {
        const b = new T.Mesh(new T.BoxGeometry(14 + Math.random() * 12, 3, 8 + Math.random() * 8), cloudMat);
        b.position.set(j * 9 - n * 4, 0, (Math.random() - 0.5) * 8);
        c.add(b);
      }
      c.position.set(-160 + Math.random() * 320, 62 + Math.random() * 20, 60 + Math.random() * 140);
      scene.add(c);
      clouds.push(c);
    }

    // ---------- stumps ----------
    const stumpMat = solid("#f3e2b3");
    function makeStumps(z) {
      const g = new T.Group();
      const sticks = [-0.11, 0, 0.11].map((x) => {
        const s = new T.Mesh(new T.BoxGeometry(0.045, 0.71, 0.045), stumpMat);
        s.geometry.translate(0, 0.355, 0);
        s.position.set(x, 0, 0);
        s.castShadow = true;
        g.add(s);
        return s;
      });
      const bails = [-0.055, 0.055].map((x) => {
        const b = new T.Mesh(new T.BoxGeometry(0.11, 0.03, 0.03), stumpMat);
        b.position.set(x, 0.725, 0);
        g.add(b);
        return b;
      });
      g.position.z = z;
      scene.add(g);
      return { g, sticks, bails };
    }
    const nearStumps = makeStumps(0);
    const farStumps = makeStumps(20.12);

    // ---------- blocky people ----------
    const SKIN = ["#c68642", "#8d5524", "#e0ac69", "#f1c27d", "#a0693d"];
    function faceTex(skin, hair, helmet) {
      return tex(8, 8, (g) => {
        g.fillStyle = skin;
        g.fillRect(0, 0, 8, 8);
        g.fillStyle = hair;
        g.fillRect(0, 0, 8, 2);
        g.fillStyle = "#ffffff";
        g.fillRect(1, 3, 2, 1);
        g.fillRect(5, 3, 2, 1);
        g.fillStyle = "#2b2b5a";
        g.fillRect(2, 3, 1, 1);
        g.fillRect(5, 3, 1, 1);
        g.fillStyle = "#7a3b2e";
        g.fillRect(3, 6, 2, 1);
        if (helmet) {
          g.fillStyle = helmet;
          g.fillRect(0, 0, 8, 3);
          g.fillStyle = "#c0c7d0";
          for (let y = 3; y < 8; y += 2) g.fillRect(0, y, 8, 1);
          g.fillRect(2, 3, 1, 5);
          g.fillRect(5, 3, 1, 5);
        }
      });
    }
    const flat = (hex, spread = 0.06) => textured(tex(8, 8, noise(hex, spread)));
    function limbMats(top, bottom, split) {
      const t = tex(4, 12, (g) => {
        for (let y = 0; y < 12; y++)
          for (let x = 0; x < 4; x++) {
            const c = new T.Color(y < split ? top : bottom).offsetHSL(0, 0, (Math.random() - 0.5) * 0.06);
            g.fillStyle = "#" + c.getHexString();
            g.fillRect(x, y, 1, 1);
          }
      });
      return textured(t);
    }
    function padMats() {
      return textured(
        tex(4, 12, (g) => {
          g.fillStyle = "#f4f4f4";
          g.fillRect(0, 0, 4, 12);
          g.fillStyle = "#d4d8de";
          g.fillRect(1, 0, 1, 10);
          g.fillRect(3, 0, 1, 10);
          g.fillStyle = "#222";
          g.fillRect(0, 10, 4, 2);
        })
      );
    }
    // A Steve-proportioned person, 1.9 m tall. Pivots: hips (legs), shoulders (arms), neck (head).
    // For a batter, both arms and the bat hang from one "swing" pivot at the chest.
    function person(o) {
      const skin = o.skin || pick(SKIN);
      const root = new T.Group();
      const hips = new T.Group();
      hips.position.y = 0.72;
      root.add(hips);
      const torso = new T.Group();
      hips.add(torso);
      const body = new T.Mesh(new T.BoxGeometry(0.48, 0.72, 0.25), flat(o.shirt));
      body.position.y = 0.36;
      torso.add(body);
      const headG = new T.Group();
      headG.position.y = 0.72;
      torso.add(headG);
      const hs = o.helmet ? 0.5 : 0.46;
      const sideMat = o.helmet ? flat(o.helmet, 0.04) : flat(o.hair || "#3b2a1a", 0.1);
      const head = new T.Mesh(new T.BoxGeometry(hs, hs, hs), [sideMat, sideMat, sideMat, flat(skin), textured(faceTex(skin, o.hair || "#3b2a1a", o.helmet)), sideMat]);
      head.position.y = hs / 2;
      headG.add(head);
      if (o.hat) {
        const brim = new T.Mesh(new T.BoxGeometry(0.66, 0.05, 0.66), solid(o.hat));
        brim.position.y = hs + 0.02;
        const top = new T.Mesh(new T.BoxGeometry(0.42, 0.16, 0.42), solid(o.hat));
        top.position.y = hs + 0.1;
        headG.add(brim, top);
      }
      const limb = (mat, w = 0.22, len = 0.72) => {
        const g = new T.BoxGeometry(w, len, w);
        g.translate(0, -len / 2, 0);
        const m = new T.Mesh(g, mat);
        m.castShadow = true;
        return m;
      };
      const legMat = o.pads ? padMats() : limbMats(o.pants || "#f2f2f2", o.shoes || "#e8e8e8", 10);
      const legL = limb(legMat), legR = limb(legMat);
      legL.position.set(0.12, 0, 0);
      legR.position.set(-0.12, 0, 0);
      hips.add(legL, legR);
      const armMat = o.bat ? limbMats(o.shirt, skin, 9) : limbMats(o.shirt, o.gloves || skin, 5);
      let armL, armR, swing = null, bat = null;
      if (o.bat) {
        // both arms hang from one pivot at the chest, the bat continues from the hands
        swing = new T.Group();
        swing.rotation.order = "YXZ";
        swing.position.set(0, 0.62, 0.1);
        torso.add(swing);
        // the arms come from the shoulders and meet at the hands, in a V
        armL = limb(armMat, 0.15, 0.56);
        armR = limb(armMat, 0.15, 0.56);
        armL.position.set(0.19, 0, 0);
        armR.position.set(-0.19, 0, 0);
        armL.rotation.z = -0.33;
        armR.rotation.z = 0.33;
        swing.add(armL, armR);
        // the gloves, holding the handle
        const gloves = new T.Mesh(new T.BoxGeometry(0.15, 0.17, 0.15), flat("#f4f4f4", 0.05));
        gloves.position.y = -0.52;
        gloves.castShadow = true;
        swing.add(gloves);
        // the bat hangs from a wrist pivot at the hands: a thin black grip, then the wider blade
        bat = new T.Group();
        bat.position.y = -0.53;
        swing.add(bat);
        const grip = new T.Mesh(new T.BoxGeometry(0.065, 0.34, 0.065), textured(tex(2, 8, (g) => {
          for (let y = 0; y < 8; y++) {
            g.fillStyle = y % 2 ? "#202020" : "#3a3a3a";
            g.fillRect(0, y, 2, 1);
          }
        })));
        grip.position.y = -0.13;
        const bladeTex = tex(6, 16, (g) => {
          noise("#e8c98a", 0.07)(g, 6, 16);
          g.fillStyle = "#c79a50";
          g.fillRect(0, 0, 6, 1);
          g.fillStyle = o.shirt;
          g.fillRect(1, 2, 4, 3); // the maker's sticker
          g.fillStyle = "#ffffff";
          g.fillRect(2, 3, 2, 1);
        });
        const blade = new T.Mesh(new T.BoxGeometry(0.125, 0.56, 0.065), [solid("#d9b46f"), solid("#d9b46f"), solid("#cfa864"), solid("#b98d48"), textured(bladeTex), solid("#c99c5a")]);
        blade.position.y = -0.56;
        grip.castShadow = blade.castShadow = true;
        bat.add(grip, blade);
      } else {
        armL = limb(armMat);
        armR = limb(armMat);
        armL.position.set(0.35, 0.68, 0);
        armR.position.set(-0.35, 0.68, 0);
        torso.add(armL, armR);
      }
      body.castShadow = head.castShadow = true;
      scene.add(root);
      return { root, hips, torso, head: headG, legL, legR, armL, armR, swing, bat };
    }
    // Minecraft walk / run cycle
    function stride(p, phase, amp) {
      const s = Math.sin(phase) * amp;
      p.legL.rotation.x = s;
      p.legR.rotation.x = -s;
      if (!p.swing) {
        p.armL.rotation.x = -s;
        p.armR.rotation.x = s;
      }
      p.hips.position.y = 0.72 + Math.abs(Math.cos(phase)) * 0.04 * amp;
    }
    function rest(p) {
      p.legL.rotation.set(0, 0, 0);
      p.legR.rotation.set(0, 0, 0);
      if (!p.swing) {
        p.armL.rotation.set(0, 0, 0);
        p.armR.rotation.set(0, 0, 0);
      }
      p.torso.rotation.set(0, 0, 0);
      p.hips.position.y = 0.72;
    }

    // ---------- the cast ----------
    const TEAM = { shirt: "#2f6fe0", pants: "#1d3f86", helmet: "#173a86" };
    const FIELD_KIT = { shirt: "#f4c21f", pants: "#2a7a3a" };
    let striker = person({ ...TEAM, pads: true, bat: true, gloves: "#f5f5f5" });
    let nonStriker = person({ ...TEAM, pads: true, bat: true, gloves: "#f5f5f5" });
    let bowler = person({ ...FIELD_KIT });
    const umpire = person({ shirt: "#f7f7f7", pants: "#222831", hat: "#f7f7f7", hair: "#555" });
    // fielders (x < 0 is the off side, which is to our right)
    const FIELD = [[-7, 24], [7, 24], [-20, 11], [-25, 0], [19, 10], [24, 1], [-27, 60], [27, 60], [-52, 30], [52, 30], [-60, 6], [58, 6], [-2.4, -1.4]];
    const makeFielders = (kit) =>
      FIELD.map(([x, z]) => {
        const f = person({ ...kit });
        f.home = new T.Vector3(x, 0, z);
        f.root.position.copy(f.home);
        f.root.lookAt(0, 0, 1);
        return f;
      });
    let fielders = makeFielders(FIELD_KIT);
    // put both sides in their colours (rebuilt only when the teams change)
    let dressed = "";
    function dress(bat, field) {
      const key = JSON.stringify([bat, field]);
      if (!bat || key === dressed) return;
      dressed = key;
      for (const p of [striker, nonStriker, bowler, ...fielders]) scene.remove(p.root);
      const batKit = { shirt: bat.shirt, pants: bat.pants, helmet: bat.helmet };
      const fieldKit = field ? { shirt: field.shirt, pants: field.pants } : FIELD_KIT;
      striker = person({ ...batKit, pads: true, bat: true, gloves: "#f5f5f5" });
      nonStriker = person({ ...batKit, pads: true, bat: true, gloves: "#f5f5f5" });
      bowler = person({ ...fieldKit });
      fielders = makeFielders(fieldKit);
      placeAll();
    }
    // the ball: a little red block
    const ball = new T.Mesh(new T.BoxGeometry(0.11, 0.11, 0.11), M({ color: "#d62828", emissive: "#550000", emissiveIntensity: 0.3 }));
    ball.castShadow = true;
    scene.add(ball);
    // our gloves, in front of the camera
    const gloveMat = textured(tex(4, 4, noise("#f2f2f2", 0.06)));
    const gloves = [-1, 1].map((s) => {
      const g = new T.Mesh(new T.BoxGeometry(0.16, 0.2, 0.12), gloveMat);
      g.position.set(s * 0.16, -0.36, -0.7);
      camera.add(g);
      return g;
    });

    // positions
    const BAT_POS = new T.Vector3(0.35, 0, 0.95);
    function placeAll() {
      striker.root.position.copy(BAT_POS);
      striker.root.rotation.set(0, -Math.PI / 2, 0); // side-on, facing the off side
      nonStriker.root.position.set(1.15, 0, 19.2);
      nonStriker.root.rotation.set(0, Math.PI, 0);
      bowler.root.position.set(-0.55, 0, 30);
      bowler.root.rotation.set(0, Math.PI, 0);
      umpire.root.position.set(0.55, 0, 22.6);
      umpire.root.rotation.set(0, Math.PI, 0);
      for (const f of fielders) {
        f.root.position.copy(f.home);
        f.root.lookAt(0, 0, 1);
        rest(f);
      }
      for (const p of [nonStriker, bowler, umpire]) rest(p);
      umpire.armL.rotation.set(0, 0, 0);
      umpire.armR.rotation.set(0, 0, 0);
      for (const s of [nearStumps, farStumps]) {
        s.sticks.forEach((st, i) => {
          st.rotation.set(0, 0, 0);
          st.position.set([-0.11, 0, 0.11][i], 0, 0);
        });
        s.bails.forEach((b, i) => b.position.set([-0.055, 0.055][i], 0.725, 0));
      }
      gloves.forEach((g, i) => g.position.set((i ? 1 : -1) * 0.16, -0.36, -0.7));
      ball.visible = false;
    }
    placeAll();

    // ---------- the batter's poses ----------
    // swing = rotation of the arms+bat block (x: forward/back, y: around the body, z: towards the bowler/keeper)
    // legF / legB: front and back leg (positive = towards the bowler); hips: crouch height; lean: towards the bowler
    const P = (o) => ({ sx: -0.25, sy: 0, sz: -0.12, twist: 0, lean: 0, legF: 0.18, legB: -0.12, hips: 0.72, wx: 0, wz: 0, ...o });
    const STANCE = P({});
    const BACK = P({ sx: -0.3, sz: -0.75, legF: 0.22, wz: -0.9 });
    const SWEEP_BODY = { hips: 0.42, legF: 1.0, legB: -1.3, lean: -0.35 };
    const POSES = {
      defF: [P({ sx: -0.45, sz: 0.12, legF: 0.62, lean: -0.3 }), null],
      defB: [P({ sx: -0.4, sz: -0.05, legB: -0.35, legF: 0.05 }), null],
      leave: [P({ sx: -0.5, sz: -1.6, legF: 0.35, wz: 1.75 }), null],
      beaten: [P({ sx: -0.55, sz: 0.2, legF: 0.6, lean: -0.3 }), P({ sx: -0.6, sz: 0.3, legF: 0.6, lean: -0.3 })],
      drive: [P({ sx: -0.35, sz: 0.25, legF: 0.6, lean: -0.25 }), P({ sx: -0.3, sz: 2.4, twist: -0.25, legF: 0.6, lean: -0.15, wz: 3.25 })],
      cut: [P({ sx: -1.45, sz: -0.2, legB: -0.4, legF: 0.05 }), P({ sx: -1.25, sz: -1.0, legB: -0.4, legF: 0.05 })],
      pull: [P({ sx: -1.5, sz: 0.3, twist: -0.3, legB: -0.3 }), P({ sx: -1.5, sy: 1.8, twist: 0.8, legB: -0.3, wx: 1.1 })],
      sweep: [P({ ...SWEEP_BODY, sx: -1.3, sz: 0.4, sy: -0.3 }), P({ ...SWEEP_BODY, sx: -1.3, sz: 0.4, sy: 1.4 })],
      slog: [P({ ...SWEEP_BODY, sx: -1.3, sz: 0.4, sy: -0.3 }), P({ ...SWEEP_BODY, sx: -2.3, sy: 1.3, sz: 0.4, wx: 1.2 })],
      reverse: [P({ ...SWEEP_BODY, sx: -1.3, sy: 0.6 }), P({ ...SWEEP_BODY, sx: -1.3, sy: -1.5 })],
      flick: [P({ sx: -0.6, sz: 0.3, legF: 0.45 }), P({ sx: -1.05, sy: 1.3, twist: 0.4, legF: 0.45 })],
      glance: [P({ sx: -0.6, sz: 0.3, legF: 0.45 }), P({ sx: -0.65, sy: 0.9, legF: 0.45 })],
      loft: [P({ sx: -0.4, sz: 0.3, legF: 0.72, lean: -0.2 }), P({ sx: -0.1, sz: 2.7, legF: 0.72, wz: 3.1 })],
      heli: [P({ sx: -0.3, sz: 0.2, legF: 0.3 }), P({ sx: -0.2, sz: 2.6, legF: 0.3, twist: 0.3, wz: 3.2 })],
      scoop: [P({ hips: 0.56, legF: 0.6, legB: -0.6, sx: -1.5, sz: -0.3, wz: 0.5 }), P({ hips: 0.56, legF: 0.6, legB: -0.6, sx: -1.5, sz: -1.1, wz: 0.9 })],
      upper: [P({ sx: -1.75, sz: -0.4, legB: -0.3, wz: 0.5 }), P({ sx: -2.4, sz: -1.5, legB: -0.3, wz: 3.3 })],
    };
    function setPose(p, q, spin = 0) {
      p.swing.rotation.set(q.sx, q.sy, q.sz);
      p.torso.rotation.set(0, q.twist, q.lean);
      p.legL.rotation.set(0, 0, q.legF);
      p.legR.rotation.set(0, 0, q.legB);
      p.hips.position.y = q.hips;
      // the wrists: bent back over the shoulder on a follow-through, a spin for the helicopter
      p.bat.rotation.set(q.wx || 0, 0, (q.wz || 0) + spin);
    }
    const mixPose = (A, B, k) => {
      const o = {};
      for (const key in A) o[key] = lerp(A[key], B[key], k);
      return o;
    };
    // where the bat's sweet spot is in the world for a pose
    const tmp = new T.Vector3();
    function sweetSpot(q) {
      setPose(striker, q);
      striker.root.updateMatrixWorld(true);
      return striker.bat.localToWorld(tmp.set(0, -0.62, 0.03)).clone();
    }

    // ---------- one delivery ----------
    const T_REL = 0.62, T_HIT = 0.95, T_FIN = 1.22;
    let A = null, resolveA = null, clock = 0, cheer = 0;
    function plan(out) {
      const p = { out, shot: out.shot, spin: out.shot && out.shot.pose === "heli" ? Math.PI * 2 : 0 };
      if (out.type === "out") {
        p.how = out.how;
        p.shot = {
          pose: out.how === "caught" ? pick(["loft", "slog", "pull"]) : out.how === "lbw" || out.how === "bowled" ? "beaten" : out.how === "stumped" ? "loft" : "drive",
          dir: out.how === "caught" ? pick([-40, 8, 45, -70, 30]) : null,
        };
      }
      const pose = POSES[p.shot.pose] || POSES.defF;
      p.impact = pose[0];
      p.finish = pose[1] || pose[0];
      const runs = out.type === "runs" ? out.runs : 0;
      p.runs = runs;
      p.boundary = runs >= 4;
      // where bat meets ball
      p.contact = sweetSpot(p.impact);
      if (["leave", "beaten"].includes(p.shot.pose) || p.how === "behind" || p.how === "stumped") p.contact = new T.Vector3(0.05, 0.55, 1.4);
      if (p.how === "lbw") p.contact = new T.Vector3(0.3, 0.35, 1.45);
      if (p.how === "bowled") p.contact = new T.Vector3(0.02, 0.45, 1.3);
      setPose(striker, STANCE);
      const s = p.shot;
      if ((out.type === "runs" || out.type === "dot" || p.how === "caught") && s.dir != null) {
        const air = p.how === "caught" ? 3 : s.air ?? 0;
        const dist = p.how === "caught" ? 50 + Math.random() * 8 : runs >= 4 ? (air === 2 ? 88 : 76) : s.dist || 2;
        const a = (s.dir * Math.PI) / 180;
        p.path = { dir: new T.Vector3(-Math.sin(a), 0, Math.cos(a)), air, dist };
        p.flight = air >= 2 ? 1.15 : air === 1 ? 0.95 : runs >= 4 ? 0.85 : 0.35 + dist / 70;
        if (runs < 4) {
          const land = afterHit(p, T_HIT + p.flight);
          let best = null, bd = 1e9;
          for (const f of fielders) {
            const d = Math.hypot(f.home.x - land.x, f.home.z - land.z);
            if (d < bd) [best, bd] = [f, d];
          }
          p.fielder = best;
          p.fieldTo = new T.Vector3(land.x, 0, land.z);
        }
      }
      p.runFrom = T_FIN + 0.1;
      p.runDur = 0.62;
      p.show = p.boundary ? T_HIT + p.flight * 0.55 : runs ? p.runFrom + runs * p.runDur : T_FIN + 0.1;
      p.end = Math.max(p.show + 0.55, p.path ? T_HIT + p.flight + 0.35 : T_FIN + 0.9);
      return p;
    }
    function afterHit(p, t) {
      const u = clamp01((t - T_HIT) / p.flight);
      const { dir, air, dist } = p.path;
      let s, h;
      const h0 = p.contact.y;
      if (air >= 2) {
        s = dist * u;
        h = lerp(h0, air === 3 ? 1.9 : 0, u) + (air === 3 ? 13 : 19) * 4 * u * (1 - u);
      } else if (air === 1) {
        const b = 0.55;
        s = dist * u;
        h = u < b ? lerp(h0, 0, u / b) + 7 * 4 * (u / b) * (1 - u / b) : Math.abs(Math.sin((u - b) * 12)) * 0.9 * (1 - u);
      } else {
        s = dist * easeOut(u);
        h = Math.max(0, lerp(h0, 0, Math.min(1, u * 5))) + Math.abs(Math.sin(u * 10)) * 0.35 * (1 - u);
      }
      return new T.Vector3(p.contact.x + dir.x * s, Math.max(0.06, h), p.contact.z + dir.z * s);
    }
    function delivery(t, p) {
      const rel = new T.Vector3(-0.35, 2.25, 19.6), bounce = new T.Vector3(0.1, 0.06, 6.0);
      const k = (t - T_REL) / (T_HIT - T_REL);
      if (k < 0.66) {
        const u = k / 0.66;
        return new T.Vector3(lerp(rel.x, bounce.x, u), lerp(rel.y, bounce.y, u * u), lerp(rel.z, bounce.z, u));
      }
      const u = (k - 0.66) / 0.34;
      return new T.Vector3(lerp(bounce.x, p.contact.x, u), lerp(bounce.y, p.contact.y, Math.sqrt(clamp01(u))), lerp(bounce.z, p.contact.z, u));
    }

    // ---------- each frame ----------
    const tmpV = new T.Vector3();
    function update(dt) {
      clock += dt;
      cheer = Math.max(0, cheer - dt * 0.6);
      for (const c of clouds) {
        c.position.x += dt * 1.6;
        if (c.position.x > 180) c.position.x = -180;
      }
      crowdMat.map = crowdTex[cheer > 0.05 && Math.floor(clock * 8) % 2 ? 1 : 0];
      const t = A ? (A.t += dt) : -1;
      const p = A && A.p;
      if (!p) {
        // waiting: the batter taps his bat, the bowler waits at his mark
        setPose(striker, { ...STANCE, sz: STANCE.sz + Math.sin(clock * 3) * 0.06 });
        stride(bowler, clock * 2, 0.05);
        for (const f of fielders) stride(f, clock * 1.5 + f.home.x, 0.03);
        ball.visible = false;
        return;
      }
      // the bowler: run up, bound, windmill the arm over, follow through
      if (t < T_REL - 0.12) {
        const k = t / (T_REL - 0.12);
        bowler.root.position.z = lerp(30, 21, k);
        stride(bowler, t * 19, 0.95);
      } else if (t < T_REL + 0.05) {
        const k = (t - T_REL + 0.12) / 0.17;
        bowler.root.position.z = lerp(21, 20.5, k);
        bowler.legL.rotation.x = -0.6;
        bowler.legR.rotation.x = 0.5;
        bowler.armR.rotation.x = lerp(0.8, Math.PI + 0.6, k); // over the top
        bowler.armL.rotation.x = lerp(Math.PI, 0.4, k);
        bowler.torso.rotation.x = lerp(-0.1, 0.35, k);
      } else {
        const k = clamp01((t - T_REL - 0.05) / 0.5);
        bowler.root.position.z = lerp(20.5, 18.6, easeOut(k));
        stride(bowler, t * 14, 0.7 * (1 - k));
        bowler.armR.rotation.x = lerp(Math.PI + 0.6, 2 * Math.PI, ease(k * 2));
        bowler.torso.rotation.x = lerp(0.35, 0.05, k);
      }
      // the striker
      let q;
      if (t < T_REL - 0.2) q = STANCE;
      else if (t < T_REL + 0.08) q = mixPose(STANCE, BACK, ease((t - T_REL + 0.2) / 0.28));
      else if (t < T_HIT) q = mixPose(BACK, p.impact, ease((t - T_REL - 0.08) / (T_HIT - T_REL - 0.08)));
      else if (t < T_FIN) q = mixPose(p.impact, p.finish, easeOut((t - T_HIT) / (T_FIN - T_HIT)));
      else q = p.finish;
      const spin = p.spin ? p.spin * clamp01((t - T_HIT) / (T_FIN - T_HIT + 0.2)) : 0;
      // stumped: dances down the track and misses
      striker.root.position.z = BAT_POS.z + (p.how === "stumped" ? 1.5 * ease((t - T_REL + 0.25) / 0.45) : 0);
      // running between the wickets
      let running = false;
      if (p.runs && p.runs < 4 && t > p.runFrom) {
        const r = (t - p.runFrom) / p.runDur;
        const leg = Math.min(p.runs, Math.floor(r));
        const done = r >= p.runs;
        const k = done ? 1 : ease(r - leg);
        const nearZ = BAT_POS.z, farZ = 19.2;
        const out1 = leg % 2 === 0;
        const sz = done ? (p.runs % 2 ? farZ : nearZ) : out1 ? lerp(nearZ, farZ, k) : lerp(farZ, nearZ, k);
        const nz = done ? (p.runs % 2 ? nearZ : farZ) : out1 ? lerp(farZ, nearZ, k) : lerp(nearZ, farZ, k);
        running = !done;
        striker.root.position.set(0.75, 0, sz);
        nonStriker.root.position.set(-0.75, 0, nz);
        if (running) {
          striker.root.rotation.y = out1 ? 0 : Math.PI;
          nonStriker.root.rotation.y = out1 ? Math.PI : 0;
          setPose(striker, P({ sx: -0.6, sz: 0, legF: 0, legB: 0 }));
          setPose(nonStriker, P({ sx: -0.6, sz: 0, legF: 0, legB: 0 }));
          striker.legL.rotation.x = Math.sin(t * 22) * 0.9;
          striker.legR.rotation.x = -Math.sin(t * 22) * 0.9;
          nonStriker.legL.rotation.x = -Math.sin(t * 22) * 0.9;
          nonStriker.legR.rotation.x = Math.sin(t * 22) * 0.9;
        } else {
          striker.root.rotation.y = -Math.PI / 2;
          nonStriker.root.rotation.y = Math.PI;
          setPose(striker, STANCE);
          setPose(nonStriker, STANCE);
        }
      } else {
        setPose(striker, q, spin);
        setPose(nonStriker, P({ sx: -0.2, sz: 0 }));
      }
      // the ball
      ball.visible = t >= T_REL;
      if (t >= T_REL && t < T_HIT) ball.position.copy(delivery(t, p));
      else if (t >= T_HIT) {
        if (p.path) {
          const b = afterHit(p, t);
          ball.position.copy(b);
          if (p.boundary && t > T_HIT + p.flight) ball.visible = false;
        } else {
          const k = clamp01((t - T_HIT) / 0.25);
          const c = p.contact;
          if (p.how === "bowled") ball.position.set(lerp(c.x, 0.0, k), lerp(c.y, 0.3, k), lerp(c.z, 0.02, k));
          else if (p.how === "lbw") ball.position.set(c.x + 0.2 * k, lerp(c.y, 0.06, k), c.z + 0.6 * k);
          else {
            // carries through to our gloves
            ball.position.set(lerp(c.x, 0.15, k), lerp(c.y, 0.95, k), lerp(c.z, -4.5, k));
            if (k >= 1) ball.visible = false;
          }
        }
        ball.rotation.x += dt * 20;
        ball.rotation.y += dt * 13;
      }
      // fielders: the nearest one chases (or catches)
      for (const f of fielders) {
        if (f === p.fielder && t > T_HIT + 0.1) {
          const k = clamp01((t - T_HIT - 0.1) / (p.flight * 0.95));
          f.root.position.lerpVectors(f.home, p.fieldTo, ease(k));
          if (k < 1) {
            tmpV.copy(p.fieldTo);
            f.root.lookAt(tmpV.x, 0, tmpV.z);
            stride(f, t * 20, 0.9);
          } else {
            f.root.lookAt(0, 0, 1);
            rest(f);
            if (p.how === "caught") {
              f.armL.rotation.x = f.armR.rotation.x = -Math.PI * 0.95;
            } else {
              f.armR.rotation.x = -Math.PI * 0.6; // throws it back
            }
          }
        } else if (p.boundary && t > p.show) {
          // fielders turn to watch it go
          stride(f, 0, 0);
        }
      }
      // stumps: bowled sends them flying towards us; stumped, the keeper whips the bails off
      const hitAt = p.how === "bowled" ? T_HIT + 0.25 : p.how === "stumped" ? T_HIT + 0.3 : null;
      if (hitAt && t > hitAt) {
        const bt = t - hitAt;
        if (p.how === "bowled") nearStumps.sticks.forEach((s, i) => {
          s.rotation.x = -Math.min(1.3, bt * 6) * (0.6 + i * 0.25);
          s.rotation.z = (i - 1) * Math.min(0.6, bt * 3);
        });
        nearStumps.bails.forEach((b, i) => b.position.set((i ? 1 : -1) * (0.06 + bt * 1.2), 0.725 + bt * 3.2 - 9.8 * bt * bt, -bt * 2.5));
      }
      // our gloves: up to take the ball, or onto the stumps
      const takes = !p.path && !["bowled", "lbw"].includes(p.how) && t > T_HIT + 0.12;
      gloves.forEach((g, i) => {
        const s = i ? 1 : -1;
        if (p.how === "stumped" && t > T_HIT + 0.15) g.position.set(s * 0.08, lerp(-0.25, -0.5, ease((t - T_HIT - 0.15) / 0.15)), lerp(-0.7, -1.6, ease((t - T_HIT - 0.15) / 0.15)));
        else if (takes) g.position.set(s * 0.07, -0.18, -0.62);
      });
      // the umpire's signal
      if (t > p.show) {
        const k = ease((t - p.show) * 4);
        if (p.out.type === "out") umpire.armR.rotation.x = -Math.PI * 0.95 * k;
        else if (p.runs === 6) umpire.armL.rotation.x = umpire.armR.rotation.x = -Math.PI * 0.97 * k;
        else if (p.runs === 4) {
          umpire.armR.rotation.x = -Math.PI / 2;
          umpire.armR.rotation.y = Math.sin(t * 12) * 0.7;
        }
        if (!A.called) {
          A.called = true;
          if (p.out.type === "out") api.pop && api.pop("OUT!", "out");
          else if (p.runs === 6) api.pop && api.pop("SIX!", "six");
          else if (p.runs === 4) api.pop && api.pop("FOUR!", "four");
          else if (p.runs) api.pop && api.pop(p.runs + (p.runs > 1 ? " RUNS" : " RUN"), "runs");
          else api.pop && api.pop("DOT BALL", "dot");
          if (p.boundary) cheer = 1.6;
        }
      }
      if (t > p.end && resolveA) {
        const r = resolveA;
        resolveA = null;
        r();
      }
    }

    // ---------- framing: keep the action above the quiz card ----------
    let W = 1, H = 1, offY = 0, offTarget = 0;
    function resize() {
      if (!renderer) return;
      const r = canvas.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.fov = W / H < 0.8 ? 62 : W / H < 1.3 ? 54 : 48;
      camera.updateProjectionMatrix();
      applyOffset();
    }
    function applyOffset() {
      camera.setViewOffset(W, H, 0, offY, W, H);
    }
    function insets(top, bottom) {
      // shift the picture up by half the card's height (and down by half the header's)
      offTarget = (bottom - top) / 2;
    }
    function draw(dt) {
      update(dt);
      if (Math.abs(offTarget - offY) > 0.5) {
        offY += (offTarget - offY) * (1 - Math.exp(-dt * 6));
        applyOffset();
      }
      if (renderer) renderer.render(scene, camera);
    }

    return {
      draw,
      resize,
      insets,
      _debug: () => ({ striker, setPose, POSES, STANCE, BACK, T }),
      setup(st) {
        if (resolveA) resolveA();
        resolveA = null;
        A = null;
        if (st && st.kit) dress(st.kit, st.oppKit);
        placeAll();
      },
      play(out) {
        placeAll();
        return new Promise((res) => {
          A = { t: 0, p: plan(out) };
          resolveA = res;
        });
      },
    };
  }

  window.Cricket3D = Cricket3D;
})();
