// Cricketle: cricket trivia played as an innings, seen from behind the stumps (the wicketkeeper's view).
// Every question is a ball. Answer right and the batter plays a shot; how big depends on how fast you
// answered, in clear windows shown live on the clock: under 4 seconds is a six, under 8 a four, under 11
// three, under 15 two, after that a single (hard questions give you extra time in every window). Each
// result has several different shots, grounded or lofted, so no two boundaries look the same.
// A wrong answer is a wicket (bowled, caught, lbw, stumped or caught behind); no answer is a dot ball.
(function () {
  "use strict";
  const SQ = window.SportsQuiz;
  if (!SQ || !window.CRICKET_DATA) return;
  const pick = SQ.pick;

  // ---------- shots ----------
  // pose: how the batter moves; dir: where the ball goes (0 = straight back past the bowler,
  // + = off side, - = leg side, 180 = over the keeper); air: 0 along the ground, 1 one bounce, 2 six.
  const SHOTS = {
    0: [
      { name: "Solid forward defence", pose: "defF", dir: -5, dist: 3 },
      { name: "Blocked off the back foot", pose: "defB", dir: 15, dist: 2 },
      { name: "Left alone outside off stump", pose: "leave", dir: null },
      { name: "Played and missed!", pose: "beaten", dir: null },
    ],
    1: [
      { name: "Pushed into the covers for a quick single", pose: "defF", dir: 55, dist: 17 },
      { name: "Nudged off the pads to square leg", pose: "flick", dir: -95, dist: 16 },
      { name: "Dabbed down towards third man", pose: "cut", dir: 140, dist: 18 },
      { name: "Worked to midwicket for one", pose: "flick", dir: -50, dist: 18 },
      { name: "Dropped at his feet, and they scamper through", pose: "defF", dir: 20, dist: 4 },
    ],
    2: [
      { name: "Driven wide of long-off, back for two", pose: "drive", dir: 22, dist: 42 },
      { name: "Flicked through midwicket for two", pose: "flick", dir: -62, dist: 40 },
      { name: "Cut hard past point, two runs", pose: "cut", dir: 92, dist: 40 },
      { name: "Clipped behind square, they turn for the second", pose: "glance", dir: -125, dist: 38 },
    ],
    3: [
      { name: "Cover drive, hauled in just inside the rope", pose: "drive", dir: 58, dist: 60 },
      { name: "Swept, a diving stop at deep square saves one", pose: "sweep", dir: -95, dist: 58 },
      { name: "On-driven into the deep, three runs", pose: "drive", dir: -22, dist: 61 },
    ],
    4: [
      { name: "FOUR! A textbook cover drive", pose: "drive", dir: 60, air: 0 },
      { name: "FOUR! Straight drive, past the bowler", pose: "drive", dir: 2, air: 0 },
      { name: "FOUR! Square cut, rasping", pose: "cut", dir: 92, air: 0 },
      { name: "FOUR! Pulled along the ground", pose: "pull", dir: -82, air: 0 },
      { name: "FOUR! Paddle sweep, fine", pose: "sweep", dir: -140, air: 0 },
      { name: "FOUR! Late cut past the slips", pose: "cut", dir: 138, air: 0 },
      { name: "FOUR! Flicked off the pads, through square", pose: "flick", dir: -92, air: 0 },
      { name: "FOUR! Reverse sweep past point", pose: "reverse", dir: 100, air: 0 },
      { name: "FOUR! Upper cut over the slips, one bounce", pose: "upper", dir: 130, air: 1 },
      { name: "FOUR! Lofted over mid-off, one bounce", pose: "loft", dir: 25, air: 1 },
    ],
    6: [
      { name: "SIX! Lofted straight, back over the bowler's head", pose: "loft", dir: 0, air: 2 },
      { name: "SIX! Slog-swept over deep midwicket", pose: "slog", dir: -60, air: 2 },
      { name: "SIX! Pulled over square leg", pose: "pull", dir: -88, air: 2 },
      { name: "SIX! The helicopter shot, over long-on", pose: "heli", dir: -15, air: 2 },
      { name: "SIX! Inside-out over extra cover", pose: "loft", dir: 50, air: 2 },
      { name: "SIX! Scooped over the keeper's head", pose: "scoop", dir: 178, air: 2 },
      { name: "SIX! Upper cut over third man", pose: "upper", dir: 140, air: 2 },
      { name: "SIX! Switch hit over point", pose: "reverse", dir: 92, air: 2 },
      { name: "SIX! Lofted cover drive into the stands", pose: "drive", dir: 55, air: 2 },
    ],
  };
  const OUTS = [
    { how: "bowled", name: "BOWLED! Through the gate, the stumps are everywhere" },
    { how: "caught", name: "CAUGHT! Skied, and taken in the deep" },
    { how: "lbw", name: "OUT, LBW! Trapped in front" },
    { how: "stumped", name: "STUMPED! Down the track, beaten, and the bails are off" },
    { how: "behind", name: "CAUGHT BEHIND! A thin edge, and the keeper takes it" },
  ];

  // ---------- the batter's poses, drawn side-on (he faces the off side; the bowler is into the screen) ----------
  const P = (h, n, p, fk, ff, bk, bf, e, w, a) => ({ h, n, p, fk, ff, bk, bf, e, w, a });
  const STANCE = P([1, -29], [1, -25], [3, -15], [-2, -8], [-4, 0], [6, -8], [7, 0], [-1, -19], [-3, -15], 100);
  const BACK = { ...STANCE, e: [2, -22], w: [5, -25], a: -55 };
  const DEF_F = P([-7, -27], [-5, -23], [-1, -14], [-10, -8], [-13, 0], [5, -6], [8, 0], [-8, -18], [-10, -15], 95);
  const SWEEP = P([-5, -21], [-3, -17], [3, -8], [-7, -6], [-11, 0], [6, 0], [12, 0], [-7, -12], [-10, -8], 178);
  const LOFT = P([-8, -27], [-6, -23], [-2, -14], [-12, -8], [-16, 0], [4, -6], [6, 0], [-9, -18], [-12, -15], 100);
  const CUT = P([2, -28], [2, -24], [4, -14], [0, -8], [-1, 0], [9, -7], [11, 0], [-4, -21], [-8, -19], 160);
  const PULL = P([3, -28], [3, -24], [5, -14], [0, -8], [-2, 0], [9, -7], [11, 0], [-3, -23], [-7, -23], 185);
  const FLICK = { ...DEF_F, ff: [-10, 0], fk: [-8, -8], p: [0, -14], e: [-6, -18], w: [-8, -14], a: 100 };
  const SCOOP = P([-4, -23], [-2, -19], [3, -11], [-5, -6], [-9, 0], [7, -5], [9, 0], [-6, -20], [-8, -22], 200);
  const UPPER = P([3, -29], [3, -25], [5, -15], [0, -8], [-1, 0], [9, -8], [11, 0], [-3, -27], [-6, -29], 200);
  const POSES = {
    defF: [DEF_F, DEF_F],
    defB: [P([1, -29], [2, -25], [4, -15], [-1, -8], [-2, 0], [8, -8], [10, 0], [-3, -20], [-5, -17], 97), null],
    leave: [{ ...STANCE, ff: [-6, 0], fk: [-4, -8], e: [3, -27], w: [5, -31], a: -80 }, null],
    beaten: [{ ...DEF_F, w: [-9, -16], a: 92 }, { ...DEF_F, w: [-8, -17], a: 96 }],
    drive: [{ ...DEF_F, w: [-11, -14], a: 100 }, { ...DEF_F, ff: [-14, 0], e: [-5, -27], w: [-1, -31], a: -40 }],
    cut: [CUT, { ...CUT, e: [-2, -23], w: [-6, -23], a: 205 }],
    pull: [PULL, { ...PULL, h: [4, -28], e: [5, -24], w: [8, -26], a: -25 }],
    sweep: [SWEEP, { ...SWEEP, e: [-3, -15], w: [0, -16], a: -35 }],
    slog: [SWEEP, { ...SWEEP, h: [-3, -22], e: [1, -21], w: [4, -25], a: -70 }],
    reverse: [{ ...SWEEP, w: [-10, -9], a: 20 }, { ...SWEEP, e: [-6, -15], w: [-9, -17], a: -20 }],
    flick: [FLICK, { ...FLICK, e: [-2, -21], w: [1, -20], a: -10 }],
    glance: [FLICK, { ...FLICK, w: [-4, -16], a: 60 }],
    loft: [LOFT, { ...LOFT, e: [-3, -29], w: [1, -34], a: -75 }],
    heli: [{ ...STANCE, e: [-3, -16], w: [-6, -12], a: 105 }, { ...STANCE, e: [1, -28], w: [3, -33], a: -100 }],
    scoop: [SCOOP, { ...SCOOP, w: [-6, -25], a: 235 }],
    upper: [UPPER, { ...UPPER, e: [0, -29], w: [3, -31], a: -40 }],
  };
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);
  const ease = (k) => ((k = clamp01(k)), k * k * (3 - 2 * k));
  function mix(A, B, k) {
    const o = {};
    for (const key in A) o[key] = key === "a" ? lerp(A.a, B.a, k) : [lerp(A[key][0], B[key][0], k), lerp(A[key][1], B[key][1], k)];
    return o;
  }

  // ---------- the camera: behind the stumps, looking down the pitch ----------
  // world metres: x across (+ = off side, to the right), y up, z down the pitch (0 = batter's stumps).
  const HOR = 33, CX = 90, F = 74, CAMZ = -4.6, CAMY = 1.9;
  function proj(x, y, z) {
    const d = z - CAMZ;
    if (d < 0.35) return null;
    const s = F / d;
    return [CX + x * s, HOR + (CAMY - y) * s, s];
  }
  const unproj = (sx, sy, z) => {
    const s = F / (z - CAMZ);
    return [(sx - CX) / s, CAMY - (sy - HOR) / s, z];
  };
  const BAT = { x: 0.62, z: 0.95 }; // where the striker stands
  const PITCH = 20.12;
  const FIELD = [[7, 24], [-7, 24], [20, 11], [24, 0], [-19, 10], [-24, 1], [26, 62], [-26, 62], [52, 30], [-52, 30], [62, 4], [-60, 6], [14, 3]];
  const C = {
    grassA: "rgba(48,146,78,0.62)", grassB: "rgba(38,124,64,0.58)", pitch: "#cfae72", crease: "#f6f3ea", rope: "#f2f2f2",
    kit: "#3d8cff", kit2: "#1d5fc4", skin: "#c98d5b", pad: "#f4f4f4", bat: "#e6c37f", helmet: "#173a86",
    field: "#ffd23f", ball: "#ff3b3b", stump: "#f6e7c1", glove: "#f2f2f2",
    crowd: ["#ff5d5d", "#ffd166", "#6fd3ff", "#ffffff", "#a98bff", "#ff9ad5"], light: "#fff7c2", six: "#ffd23f", four: "#5cf08a", out: "#ff4d4d",
  };
  const PSCALE = 1.05 / 17.5; // pose units (30 to a person) per projection unit at the crease

  function CricketScene(dots) {
    const ctx = dots.ctx;
    let A = null, clock = 0, resolveA = null, cheer = 0;
    const crowdSeed = Array.from({ length: 1800 }, () => Math.random());

    function line(x1, y1, x2, y2, w, c) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    function disc(x, y, r, c) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.35, r), 0, 6.2832);
      ctx.fill();
    }
    function poly(pts, c) {
      ctx.fillStyle = c;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      ctx.fill();
    }
    const L3 = (a, b, w, c) => {
      const p = proj(...a), q = proj(...b);
      if (p && q) line(p[0], p[1], q[0], q[1], w * Math.min(p[2], q[2]), c);
    };

    // ---------- the ground ----------
    function ground() {
      const X0 = dots.x0 ?? -10, X1 = dots.x1 ?? 190, Y1 = Math.max(104, dots.y1 ?? 104);
      for (let i = 0; i < crowdSeed.length; i++) {
        const s = crowdSeed[i];
        const x = X0 + ((i * 7.3) % (X1 - X0)), y = HOR - 4 - ((i * 13) % 22);
        const on = Math.sin(clock * (2 + s * 5) + i) > 0.6 - cheer * 0.9;
        ctx.fillStyle = C.crowd[i % C.crowd.length];
        ctx.globalAlpha = (on ? 0.8 : 0.28) * (0.55 + s * 0.45);
        ctx.fillRect(x, y, 1, 1);
      }
      ctx.globalAlpha = 1;
      for (const x of [X0 + 12, X1 - 12]) {
        line(x, HOR - 2, x, 2, 0.9, "rgba(160,170,190,0.55)");
        ctx.fillStyle = C.light;
        ctx.fillRect(x - 4, 0, 9, 3.5);
        ctx.globalAlpha = 0.16;
        disc(x, 2, 9, C.light);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = "rgba(20,40,120,0.9)";
      ctx.fillRect(X0, HOR - 2.5, X1 - X0, 2.5);
      for (let x = Math.floor(X0 / 10) * 10; x < X1; x += 10) {
        ctx.fillStyle = (Math.floor(x / 10) + Math.floor(clock * 1.5)) % 2 ? "#ff4d6d" : "#ffffff";
        ctx.fillRect(x + 2, HOR - 1.6, 5, 0.8);
      }
      // grass in mown bands
      let k = 0;
      for (let z = 140; z > CAMZ + 0.45; k++) {
        const zn = Math.max(CAMZ + 0.45, z > 40 ? z - 14 : z > 12 ? z - 5 : z - 2);
        const a = proj(0, 0, z), b = proj(0, 0, zn);
        const ya = a ? a[1] : HOR, yb = zn <= CAMZ + 0.45 ? Y1 : b[1];
        ctx.fillStyle = k % 2 ? C.grassA : C.grassB;
        ctx.fillRect(X0, ya, X1 - X0, Math.max(0.5, yb - ya + 0.4));
        z = zn;
      }
      // the boundary rope
      ctx.strokeStyle = C.rope;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      let on = false;
      for (let a = 0; a <= 6.3; a += 0.05) {
        const p = proj(Math.sin(a) * 66, 0, 10 + Math.cos(a) * 72);
        if (!p) {
          on = false;
          continue;
        }
        on ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]);
        on = true;
      }
      ctx.stroke();
      // the 30-yard circle
      for (let a = 0; a < 6.28; a += 0.14) {
        const p = proj(Math.sin(a) * 27, 0, 10 + Math.cos(a) * 30);
        if (p) disc(p[0], p[1], 0.25, "rgba(255,255,255,0.6)");
      }
      // the pitch and creases
      const pts = [proj(-1.52, 0, -1.3), proj(1.52, 0, -1.3), proj(1.52, 0, PITCH + 1.3), proj(-1.52, 0, PITCH + 1.3)];
      if (pts.every(Boolean)) poly(pts, C.pitch);
      for (const z of [1.22, PITCH - 1.22]) L3([-2.6, 0, z], [2.6, 0, z], 0.05, C.crease);
      for (const z of [0, PITCH]) L3([-1.3, 0, z], [1.3, 0, z], 0.05, C.crease);
    }

    function stumps(z, tilt = 0, bails = true) {
      for (let i = -1; i <= 1; i++) L3([i * 0.115, 0, z], [i * 0.115 + tilt * (0.1 + i * 0.05), 0.71 - Math.abs(tilt) * 0.2, z - tilt * 0.3], 0.045, C.stump);
      if (bails) L3([-0.12, 0.72, z], [0.12, 0.72, z], 0.03, C.stump);
    }

    // a side-on batter at world (x, z), facing the off side (right)
    function person(x, z, pose, o = {}) {
      const base = proj(x, 0, z);
      if (!base) return;
      const k = base[2] * PSCALE;
      const at = (pt) => [base[0] - pt[0] * k, base[1] + pt[1] * k];
      const [hx, hy] = at(pose.h), [nx, ny] = at(pose.n), [px, py] = at(pose.p);
      const [fkx, fky] = at(pose.fk), [ffx, ffy] = at(pose.ff), [bkx, bky] = at(pose.bk), [bfx, bfy] = at(pose.bf);
      const [ex, ey] = at(pose.e), [wx, wy] = at(pose.w);
      line(px, py, bkx, bky, 2.3 * k, C.pad);
      line(bkx, bky, bfx, bfy, 2.1 * k, C.pad);
      line(px, py, fkx, fky, 2.3 * k, C.pad);
      line(fkx, fky, ffx, ffy, 2.1 * k, C.pad);
      line(nx, ny, px, py, 3.6 * k, C.kit);
      line(nx, ny + k, ex, ey, 1.6 * k, C.kit2);
      line(ex, ey, wx, wy, 1.6 * k, C.kit2);
      disc(hx, hy, 2.6 * k, C.skin);
      ctx.fillStyle = C.helmet;
      ctx.beginPath();
      ctx.arc(hx, hy - 0.3 * k, 2.8 * k, Math.PI, 0);
      ctx.fill();
      if (o.bat !== false) {
        const a = (pose.a * Math.PI) / 180, Lb = 13 * k;
        line(wx, wy, wx - Math.cos(a) * Lb, wy + Math.sin(a) * Lb, 2.5 * k, C.bat);
        line(wx, wy, wx - Math.cos(a) * 3 * k, wy + Math.sin(a) * 3 * k, 1.1 * k, "#222");
      }
    }
    function runnerPose(t) {
      const s = Math.sin(t * 20);
      return { ...STANCE, h: [-2, -28], n: [-2, -24], p: [0, -14], fk: [-3 + s * 3, -7], ff: [-5 + s * 6, 0], bk: [3 - s * 3, -7], bf: [5 - s * 6, 0], e: [-4, -19], w: [-6, -16], a: 160 };
    }
    // a figure seen from the front or back (bowler, fielders, umpire), at world (x, z)
    function front(x, z, o = {}) {
      const base = proj(x, 0, z);
      if (!base) return;
      const s = base[2];
      const H = (o.h || 1.8) * s;
      const [bx, by] = base;
      const step = o.run ? Math.sin(o.run) * 0.18 * s : 0;
      line(bx, by - H * 0.47, bx - 0.13 * s + step, by, 0.13 * s, o.legs || "#f4f1e8");
      line(bx, by - H * 0.47, bx + 0.13 * s - step, by, 0.13 * s, o.legs || "#f4f1e8");
      line(bx, by - H * 0.82, bx, by - H * 0.47, 0.3 * s, o.kit || C.field);
      const sh = by - H * 0.8;
      const armL = o.armL ?? -1.2, armR = o.armR ?? -1.2;
      line(bx - 0.15 * s, sh, bx - 0.15 * s - Math.cos(armL) * 0.62 * s, sh - Math.sin(armL) * 0.62 * s, 0.11 * s, o.kit || C.field);
      const hx = bx + 0.15 * s + Math.cos(armR) * 0.62 * s, hy = sh - Math.sin(armR) * 0.62 * s;
      line(bx + 0.15 * s, sh, hx, hy, 0.11 * s, o.kit || C.field);
      disc(bx, by - H * 0.9, 0.12 * s, C.skin);
      if (o.ball) disc(hx, hy, Math.max(0.5, 0.08 * s), C.ball);
    }
    // the umpire at the far end: arms up for six, a wave for four, the finger for out
    function umpire(sig, k) {
      const z = PITCH + 2.2, x = -0.4;
      let armL = -1.3, armR = -1.3;
      if (sig === "six") armL = armR = lerp(-1.3, 1.45, k);
      else if (sig === "four") armR = Math.sin(clock * 10) * 0.5;
      else if (sig === "out") armR = lerp(-1.3, 1.5, k);
      front(x, z, { kit: "#1b1b1b", legs: "#e8e8e8", armL, armR, h: 1.78 });
    }
    function radar(path, k) {
      const cx = 162, cy = 12, r = 9.5;
      ctx.strokeStyle = "rgba(92,240,138,0.85)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 6.2832);
      ctx.stroke();
      ctx.fillStyle = "rgba(46,140,74,0.35)";
      ctx.beginPath();
      ctx.arc(cx, cy, r - 0.5, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = C.pitch;
      ctx.fillRect(cx - 0.5, cy - 2, 1, 4.5);
      if (!path || path.dir == null) return;
      const a = (path.dir * Math.PI) / 180;
      const len = Math.min(1.2, path.reach) * r * clamp01(k);
      const ex = cx + Math.sin(a) * len, ey = cy + 2 - Math.cos(a) * len;
      line(cx, cy + 2, ex, ey, 0.8, path.air === 2 ? C.six : "#ffffff");
      disc(ex, ey, 1, C.ball);
    }
    function bigText(text, color, k) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 3);
      ctx.font = "bold 20px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      const s = 0.8 + 0.2 * Math.min(1, k * 2);
      ctx.translate(90, 15);
      ctx.scale(s, s);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }

    // ---------- one delivery ----------
    const T_REL = 1.0, T_HIT = 1.5, T_FIN = 1.95;
    function plan(out) {
      const p = { out, shot: out.shot, spin: out.shot && out.shot.pose === "heli" ? 360 : 0 };
      if (out.type === "out") {
        p.how = out.how;
        p.shot = {
          pose: out.how === "caught" ? pick(["loft", "slog", "pull"]) : out.how === "lbw" ? "beaten" : out.how === "stumped" ? "loft" : "drive",
          dir: out.how === "caught" ? pick([-40, 8, 45, -70, 30]) : null,
        };
      }
      const pose = POSES[p.shot.pose] || POSES.defF;
      p.impact = pose[0];
      p.finish = pose[1] || pose[0];
      // where bat meets ball, in the world
      const probe = proj(BAT.x, 0, BAT.z);
      const k = probe[2] * PSCALE;
      const a = (p.impact.a * Math.PI) / 180;
      let sx = probe[0] - (p.impact.w[0] - Math.cos(a) * 9) * k, sy = probe[1] + (p.impact.w[1] + Math.sin(a) * 9) * k;
      if (p.shot.pose === "leave" || p.shot.pose === "beaten" || p.how === "behind") [sx, sy] = [probe[0] - 6 * k, probe[1] - 8 * k];
      if (p.how === "lbw") [sx, sy] = [probe[0] + 9 * k, probe[1] - 6 * k];
      p.contact = unproj(sx, sy, BAT.z + 0.55);
      const s = p.shot;
      const runs = out.type === "runs" ? out.runs : 0;
      if ((out.type === "runs" || out.type === "dot" || p.how === "caught") && s.dir != null) {
        const air = p.how === "caught" ? 3 : s.air ?? 0;
        const dist = p.how === "caught" ? 52 + Math.random() * 10 : runs >= 4 ? (air === 2 ? 92 : 80) : s.dist || 2;
        p.path = { dir: s.dir, air, dist, reach: runs >= 4 ? 1.3 : p.how === "caught" ? 0.85 : Math.min(1, dist / 65) };
        p.flight = air >= 2 ? 1.7 : air === 1 ? 1.35 : runs >= 4 ? 1.25 : 0.5 + dist / 55;
        // the fielder who goes after it (or takes the catch)
        if (runs < 4) {
          const land = afterHit(p, T_HIT + p.flight);
          let best = null, bd = 1e9;
          for (const f of FIELD) {
            const d = Math.hypot(f[0] - land.x, f[1] - land.z);
            if (d < bd) [best, bd] = [f, d];
          }
          p.fielder = best;
          p.fieldTo = [land.x, land.z];
        }
      }
      p.runs = runs;
      p.runFrom = T_FIN + 0.2;
      p.runDur = 1.05;
      p.boundary = runs >= 4;
      const endBall = T_HIT + (p.flight || 0.6);
      p.end = Math.max(endBall + 0.5, runs && runs < 4 ? p.runFrom + runs * p.runDur + 0.35 : 0, T_FIN + 1.2);
      if (!p.path) p.end = T_FIN + 1.5;
      return p;
    }
    // the delivery: release, pitch on a length, arrive at the bat
    function delivery(t, p) {
      if (t < T_REL) return null;
      const rel = [0.45, 2.3, PITCH - 0.6], bounce = [0.35, 0, 6.2], to = p.contact;
      const k = (t - T_REL) / (T_HIT - T_REL);
      if (k < 0.68) {
        const u = k / 0.68;
        return [lerp(rel[0], bounce[0], u), lerp(rel[1], 0, u * u), lerp(rel[2], bounce[2], u)];
      }
      const u = (k - 0.68) / 0.32;
      return [lerp(bounce[0], to[0], u), lerp(0, to[1], Math.sqrt(clamp01(u))), lerp(bounce[2], to[2], u)];
    }
    // the ball after the hit, in the world
    function afterHit(p, t) {
      const u = clamp01((t - T_HIT) / p.flight);
      const { dir, air, dist } = p.path;
      const a = (dir * Math.PI) / 180;
      const dx = Math.sin(a), dz = Math.cos(a);
      let s, h;
      const h0 = p.contact[1];
      if (air >= 2) {
        s = dist * u;
        h = lerp(h0, air === 3 ? 1.6 : 0, u) + (air === 3 ? 13 : 17) * 4 * u * (1 - u);
      } else if (air === 1) {
        const b = 0.55;
        s = dist * u;
        h = u < b ? lerp(h0, 0, u / b) + 9 * 4 * (u / b) * (1 - u / b) : Math.abs(Math.sin((u - b) * 12)) * 1.2 * (1 - u);
      } else {
        s = dist * (1 - Math.pow(1 - u, 2));
        h = Math.max(0, lerp(h0, 0, Math.min(1, u * 5))) + Math.abs(Math.sin(u * 10)) * 0.5 * (1 - u);
      }
      return { x: p.contact[0] + dx * s, y: h, z: p.contact[2] + dz * s, u };
    }
    function ballAt(x, y, z) {
      const q = proj(x, y, z);
      if (!q) return;
      const g = proj(x, 0, z);
      if (g && y > 0.05) {
        ctx.globalAlpha = 0.35;
        disc(g[0], g[1], Math.max(0.5, 0.07 * g[2]), "#0b2a12");
        ctx.globalAlpha = 1;
      }
      disc(q[0], q[1], Math.max(0.7, 0.085 * q[2]), C.ball);
    }

    function draw(dt) {
      clock += dt;
      cheer = Math.max(0, cheer - dt * 0.4);
      ground();
      const t = A ? (A.t += dt) : -1;
      const p = A && A.p;
      const showAt = p && (p.boundary ? T_HIT + p.flight * 0.65 : p.runs ? p.runFrom + p.runs * p.runDur : T_FIN + 0.2);

      // the far end: stumps and the umpire
      let sig = null, sigK = 0;
      if (p && t > showAt) {
        sigK = clamp01((t - showAt) * 3);
        sig = p.out.type === "out" ? "out" : p.runs === 6 ? "six" : p.runs === 4 ? "four" : null;
      }
      stumps(PITCH);
      umpire(sig, sigK);
      // the bowler: run up, bound, arm over, follow through
      let bz = 32, bArm = -1.2, run = 0, holding = true;
      if (p) {
        if (t < 0.85) {
          bz = lerp(32, 21.2, t / 0.85);
          run = t * 22;
          bArm = -0.9 + Math.sin(t * 22) * 0.4;
        } else if (t < T_REL) {
          bz = 21;
          bArm = lerp(-1.3, 1.6, (t - 0.85) / (T_REL - 0.85));
        } else {
          holding = false;
          bz = lerp(21, 18.5, clamp01((t - T_REL) / 0.6));
          bArm = lerp(1.6, -1.4, clamp01((t - T_REL) / 0.25));
          run = t * 14;
        }
      } else bz = 32 - Math.sin(clock * 0.5) * 0.4;
      // the batters running
      let strikerZ = BAT.z, nonZ = PITCH - 0.6, running = false;
      if (p && p.runs && p.runs < 4 && t > p.runFrom) {
        const r = (t - p.runFrom) / p.runDur;
        const leg = Math.min(p.runs, Math.floor(r));
        const k = ease(r - leg);
        const done = r >= p.runs;
        const A0 = BAT.z, B0 = PITCH - 0.6;
        const from = leg % 2 === 0 ? A0 : B0, to = leg % 2 === 0 ? B0 : A0;
        strikerZ = done ? (p.runs % 2 ? B0 : A0) : lerp(from, to, k);
        nonZ = done ? (p.runs % 2 ? A0 : B0) : lerp(to, from, k);
        running = !done;
      }
      // everything in the field, drawn far to near
      const items = [];
      items.push([bz, () => front(0.55, bz, { kit: C.field, run, armR: bArm, armL: -1.1, ball: !p || holding })]);
      if (running) items.push([nonZ, () => person(-0.75, nonZ, runnerPose(t + 0.3), { bat: false })]);
      else items.push([nonZ, () => person(-0.75, nonZ, { ...STANCE, a: 95 })]);
      for (const f of FIELD) {
        let [fx, fz] = f;
        let arms = -1.2, fr = 0;
        if (p && p.fielder === f && t > T_HIT + 0.15) {
          const k = clamp01((t - T_HIT - 0.15) / (p.flight * 0.95));
          fx = lerp(f[0], p.fieldTo[0], ease(k));
          fz = lerp(f[1], p.fieldTo[1], ease(k));
          fr = k < 1 ? t * 16 : 0;
          if (p.how === "caught" && k > 0.8) arms = 1.4;
        }
        items.push([fz, () => front(fx, fz, { kit: C.field, run: fr, armL: arms, armR: arms })]);
      }
      let ballWorld = null;
      if (p && t >= T_HIT && p.path) {
        const b = afterHit(p, t);
        if (!(p.boundary && b.u >= 1)) ballWorld = b;
      } else if (p && t >= T_REL && t < T_HIT) {
        const d = delivery(t, p);
        if (d) ballWorld = { x: d[0], y: d[1], z: d[2] };
      }
      if (ballWorld && ballWorld.z > BAT.z + 0.3) items.push([ballWorld.z, () => ballAt(ballWorld.x, ballWorld.y, ballWorld.z)]);
      items.sort((a, b) => b[0] - a[0]);
      for (const [, f] of items) f();

      // the striker
      let pose = STANCE, stepOut = 0;
      if (p) {
        if (t < T_REL - 0.25) pose = STANCE;
        else if (t < T_REL + 0.15) pose = mix(STANCE, BACK, ease((t - T_REL + 0.25) / 0.4));
        else if (t < T_HIT) pose = mix(BACK, p.impact, ease((t - T_REL - 0.15) / (T_HIT - T_REL - 0.15)));
        else if (t < T_FIN) {
          pose = mix(p.impact, p.finish, ease((t - T_HIT) / (T_FIN - T_HIT)));
          if (p.spin) pose = { ...pose, a: pose.a - ((t - T_HIT) / (T_FIN - T_HIT)) * p.spin };
        } else pose = p.finish;
        if (p.how === "stumped") stepOut = 1.6 * ease((t - T_REL + 0.2) / 0.55);
      } else pose = { ...STANCE, a: STANCE.a + Math.sin(clock * 3) * 4 };
      if (running) person(BAT.x, strikerZ, runnerPose(t), { bat: false });
      else person(BAT.x, BAT.z + stepOut, pose);

      // the ball between the batter and us: edges, leaves, scoops over our heads
      if (ballWorld && ballWorld.z <= BAT.z + 0.3) ballAt(ballWorld.x, ballWorld.y, ballWorld.z);
      let reachedGloves = false;
      if (p && t >= T_HIT && !p.path) {
        const k = clamp01((t - T_HIT) / 0.32);
        const c = p.contact;
        let b;
        if (p.how === "bowled") b = [lerp(c[0], 0.02, k), lerp(c[1], 0.35, k), lerp(c[2], 0.05, k)];
        else if (p.how === "lbw") b = [c[0] - 0.1 * k, lerp(c[1], 0.05, k), c[2] + 0.4 * k];
        else b = [lerp(c[0], 0.05, k), lerp(c[1], 0.75, k), lerp(c[2], CAMZ + 1.1, k)];
        reachedGloves = k >= 1 && p.how !== "bowled" && p.how !== "lbw";
        if (!reachedGloves) ballAt(...b);
      }
      // our stumps, right in front of us
      let tilt = 0, bails = true;
      const hitAt = p && (p.how === "bowled" ? T_HIT + 0.3 : p.how === "stumped" ? T_HIT + 0.55 : null);
      if (hitAt && t > hitAt) {
        tilt = (p.how === "bowled" ? -1.1 : 0.25) * clamp01((t - hitAt) * 4);
        bails = false;
        const bt = t - hitAt;
        for (const [vx, vy] of [[-0.6, 2.2], [0.5, 2.6]]) {
          const y = 0.72 + vy * bt - 4.9 * bt * bt;
          const q = proj(vx * bt, y, -bt * 1.2);
          if (q && y > -0.2) disc(q[0], q[1], 0.05 * q[2], C.stump);
        }
      }
      stumps(0, tilt, bails);

      // our gloves at the bottom of the view
      const gl = p && !p.path && p.how !== "bowled" && p.how !== "lbw" && t > T_HIT + 0.15;
      const gs = p && p.how === "stumped" && t > T_HIT + 0.3;
      const gy = gs ? lerp(97, 74, ease((t - T_HIT - 0.3) / 0.25)) : gl ? 91 : 97 + Math.sin(clock * 2) * 0.4;
      for (const side of [-1, 1]) {
        const gx = 90 + side * (gl || gs ? 5 : 11);
        disc(gx, gy, 5.2, C.glove);
        disc(gx + side * 3.5, gy - 3.5, 1.8, C.glove);
        line(gx - 3, gy + 2, gx + 3, gy + 2, 0.8, "#c9c9c9");
      }
      if (reachedGloves) disc(90, gy - 1, 1.7, C.ball);

      // the field map and the big call
      if (p && p.path && t >= T_HIT) radar(p.path, (t - T_HIT) / p.flight);
      else radar(null, 0);
      if (p) {
        if (t > showAt) {
          const k = t - showAt;
          if (p.out.type === "out") bigText("OUT!", C.out, k);
          else if (p.runs === 6) bigText("SIX!", C.six, k);
          else if (p.runs === 4) bigText("FOUR!", C.four, k);
          else if (p.runs) bigText(p.runs + (p.runs > 1 ? " RUNS" : " RUN"), "#ffffff", k);
          else bigText("DOT", "#9aa3b5", k);
          if (p.boundary && !A.cheered) {
            A.cheered = true;
            cheer = 1;
          }
        }
        if (t > p.end && resolveA) {
          const r = resolveA;
          resolveA = null;
          r();
        }
      }
    }

    return {
      draw,
      setup() {
        if (resolveA) resolveA();
        resolveA = null;
        A = null;
      },
      play(out) {
        return new Promise((res) => {
          A = { t: 0, p: plan(out) };
          resolveA = res;
        });
      },
    };
  }

  // ---------- the rules: an innings ----------
  const FORMATS = [
    { key: "t2", label: "2 overs · 3 wickets", balls: 12, wkts: 3 },
    { key: "t5", label: "5 overs · 5 wickets", balls: 30, wkts: 5 },
    { key: "test", label: "All out (10 wickets)", balls: Infinity, wkts: 10 },
    { key: "one", label: "One life", balls: Infinity, wkts: 1 },
  ];
  const overs = (b) => `${Math.floor(b / 6)}.${b % 6}`;
  // Answer inside the first window for a six, then four, three, two; after that one.
  // Harder questions stretch every window by 1.5 s per level.
  const WINDOWS = [4, 8, 11, 15];
  const VALUES = [6, 4, 3, 2, 1];
  const windows = (diff) => WINDOWS.map((w) => w + (diff - 1) * 1.5);
  function runsFor(secs, diff) {
    const i = windows(diff).findIndex((x) => secs < x);
    return VALUES[i < 0 ? 4 : i];
  }
  const WORD = { 6: "SIX", 4: "FOUR", 3: "3 runs", 2: "2 runs", 1: "1 run" };
  const rules = {
    formats: FORMATS,
    newState: (f) => ({ f, runs: 0, wkts: 0, balls: 0, fours: 0, sixes: 0 }),
    over: (s) => s.balls >= s.f.balls || s.wkts >= s.f.wkts,
    label: (s) => `Ball ${Math.floor(s.balls / 6)}.${(s.balls % 6) + 1}`,
    meta: (s) => (s.f.balls === Infinity ? `${overs(s.balls)} ov` : `${overs(s.balls)}/${s.f.balls / 6} ov`),
    score: (s) => `${s.runs}/${s.wkts}`,
    difficulty: (s) => 1 + Math.min(2, s.balls / 8),
    worth: (secs, diff) => {
      const r = runsFor(secs, diff);
      return { label: `Right now: ${WORD[r]}`, cls: r === 6 ? "w6" : r === 4 ? "w4" : "" };
    },
    zones: (diff) => {
      const w = [0, ...windows(diff), 20];
      return VALUES.map((v, i) => [w[i], w[i + 1], String(v)]);
    },
    resolve(s, res) {
      s.balls++;
      if (res.timeout) {
        const shot = pick(SHOTS[0]);
        return { kind: "dot", chip: "•", chipText: "dot", text: `Too slow: dot ball. ${shot.name}.`, call: "Dot ball", scene: { type: "dot", shot } };
      }
      if (!res.right) {
        s.wkts++;
        const o = pick(OUTS);
        return { kind: "out", chip: "W", chipText: "out", text: o.name + ".", call: o.how === "lbw" ? "OUT! LBW" : o.how === "behind" ? "OUT! CAUGHT BEHIND" : "OUT! " + o.how.toUpperCase(), scene: { type: "out", how: o.how } };
      }
      const runs = runsFor(res.secs, res.diff);
      const shot = pick(SHOTS[runs]);
      s.runs += runs;
      if (runs === 4) s.fours++;
      if (runs === 6) s.sixes++;
      const w = windows(res.diff), i = VALUES.indexOf(runs);
      const better = i > 0 ? ` Under ${w[i - 1]} s would have been ${WORD[VALUES[i - 1]].toLowerCase()}.` : "";
      return {
        kind: runs >= 4 ? "b" + runs : "r",
        chip: String(runs),
        chipText: WORD[runs],
        text: `${shot.name}${runs < 4 ? ` (${WORD[runs]})` : ""}.`,
        reason: `Answered in ${res.secs.toFixed(1)} s on a ${"●".repeat(res.diff)}${"○".repeat(3 - res.diff)} question: ${WORD[runs].toLowerCase()}.${better}`,
        call: runs === 6 ? "SIX!" : runs === 4 ? "FOUR!" : WORD[runs],
        scene: { type: "runs", runs, shot },
      };
    },
    summary(s) {
      const sr = s.balls ? ((s.runs / s.balls) * 100).toFixed(0) : 0;
      const allOut = s.wkts >= s.f.wkts;
      return {
        title: allOut ? (s.f.wkts === 1 ? "Out!" : "All out!") : "Innings over",
        big: `${s.runs}/${s.wkts}`,
        line: `${s.runs} runs off ${s.balls} balls (${overs(s.balls)} overs), strike rate ${sr}, with ${s.fours} fours and ${s.sixes} sixes.`,
        short: `${s.runs}/${s.wkts} (${overs(s.balls)} ov)`,
        value: s.runs * 100 - s.wkts,
        call: `${s.runs}/${s.wkts}`,
      };
    },
  };

  SQ.create({
    id: "cricketle",
    title: "CRICKETLE",
    icon: "🏏",
    lede: "Cricket trivia, played as an innings from behind the stumps. Every question is a ball: the quicker you answer, the bigger the shot. Get it wrong and you're out.",
    formatLabel: "Innings",
    goLabel: "Walk out to bat →",
    nextLabel: "Next ball →",
    loading: "The bowler is walking back to his mark…",
    howTitle: "What decides 1, 2, 3, 4 or 6?",
    time: 20,
    cats: [
      ["ipl", "IPL"],
      ["wc", "World Cups"],
      ["records", "Records"],
      ["india", "India"],
      ["tests", "Test cricket"],
      ["world", "Around the world"],
      ["women", "Women's cricket"],
      ["terms", "Cricket words"],
      ["photo", "Who is this? (photos)"],
      ["wiki", "Whose Wikipedia page?"],
    ],
    how: [
      "Your speed decides it. A right answer in under 4 seconds is a SIX, under 8 a FOUR, under 11 is 3 runs, under 15 is 2, and after that 1. The clock marks the windows and shows what you'd score right now.",
      "Harder questions (●●○, ●●●) add 1.5 seconds to every window for each level.",
      "A wrong answer is a wicket: bowled, caught, lbw, stumped or caught behind. No answer in 20 seconds is a dot ball.",
      "Each result has several real shots, grounded or lofted: drives, cuts, pulls, sweeps, scoops, the helicopter. The little map shows where it went.",
      "Keys 1-4 or A-D answer quickly.",
    ],
    rules,
    scene: CricketScene,
    data: window.CRICKET_DATA,
    stage: { bg: "#04060c" },
  });
  window.CricketScene = { SHOTS, OUTS, Scene: CricketScene, runsFor };
})();
