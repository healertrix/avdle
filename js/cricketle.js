// Cricketle: cricket trivia played as an innings on a dot-matrix ground.
// Every question is a ball. Answer right and the batter plays a shot: the faster you answer (and the
// harder the question) the bigger the hit, from a nudged single to a slog-swept six. Each result has
// several different shots, grounded or lofted, so no two boundaries look the same. A wrong answer is
// a wicket (bowled, caught, lbw, stumped or caught behind); running out of time is a dot ball.
(function () {
  "use strict";
  const SQ = window.SportsQuiz;
  if (!SQ || !window.CRICKET_DATA) return;
  const pick = SQ.pick;

  // ---------- shots ----------
  // pose: how the batter moves; dir: where it goes (0 = straight back past the bowler, + = off side,
  // - = leg side, 180 = behind the keeper); air: 0 along the ground, 1 one bounce, 2 over the rope.
  const SHOTS = {
    0: [
      { name: "Solid forward defence", pose: "defF", dir: -5, dist: 7 },
      { name: "Blocked off the back foot", pose: "defB", dir: 15, dist: 5 },
      { name: "Left alone outside off stump", pose: "leave", dir: null },
      { name: "Played and missed!", pose: "beaten", dir: null },
    ],
    1: [
      { name: "Pushed into the covers for a quick single", pose: "defF", dir: 60, dist: 46 },
      { name: "Nudged off the pads to square leg", pose: "flick", dir: -95, dist: 40 },
      { name: "Dabbed down to third man", pose: "cut", dir: 150, dist: 52 },
      { name: "Worked to midwicket for one", pose: "flick", dir: -55, dist: 44 },
      { name: "Dropped at his feet, and they scamper through", pose: "defF", dir: 20, dist: 10 },
    ],
    2: [
      { name: "Driven wide of long-off, they come back for two", pose: "drive", dir: 22, dist: 88 },
      { name: "Flicked through midwicket for two", pose: "flick", dir: -62, dist: 86 },
      { name: "Cut hard past point, two runs", pose: "cut", dir: 95, dist: 80 },
      { name: "Glanced fine, they turn for the second", pose: "glance", dir: -160, dist: 82 },
    ],
    3: [
      { name: "Cover drive, hauled in just inside the rope: three", pose: "drive", dir: 58, dist: 112 },
      { name: "Swept fine, a diving stop saves one: three", pose: "sweep", dir: -150, dist: 112 },
      { name: "On-driven into the deep, three runs", pose: "drive", dir: -22, dist: 112 },
    ],
    4: [
      { name: "FOUR! A textbook cover drive", pose: "drive", dir: 60, air: 0 },
      { name: "FOUR! Straight drive, past the bowler", pose: "drive", dir: 2, air: 0 },
      { name: "FOUR! Square cut, rasping", pose: "cut", dir: 92, air: 0 },
      { name: "FOUR! Pulled along the ground", pose: "pull", dir: -80, air: 0 },
      { name: "FOUR! Paddle sweep, fine", pose: "sweep", dir: -140, air: 0 },
      { name: "FOUR! Late cut, beats third man", pose: "cut", dir: 138, air: 0 },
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
    { how: "stumped", name: "STUMPED! Down the track, beaten, and the keeper whips the bails off" },
    { how: "behind", name: "CAUGHT BEHIND! A thin edge to the keeper" },
  ];

  // ---------- the batter's poses (relative to his feet; facing left, towards the bowler) ----------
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
  const ease = (k) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
  function mix(A, B, k) {
    const o = {};
    for (const key in A) o[key] = key === "a" ? lerp(A.a, B.a, k) : [lerp(A[key][0], B[key][0], k), lerp(A[key][1], B[key][1], k)];
    return o;
  }

  // ---------- the scene ----------
  const GY = 84; // the ground line
  const BAT_X = 141, NON_X = 37, KEEP_X = 161, STUMP_B = 150, STUMP_N = 30;
  const C = {
    grass1: "rgba(46,140,74,0.55)", grass2: "rgba(38,120,62,0.5)", pitch: "#c9a66b", crease: "#f4f1e8",
    kit: "#3d8cff", kit2: "#1d5fc4", skin: "#c98d5b", pad: "#f3f3f3", bat: "#e6c37f", helmet: "#1a3f8f",
    bowler: "#ffd23f", ball: "#ff3b3b", stump: "#f6e7c1", crowd: ["#ff5d5d", "#ffd166", "#6fd3ff", "#ffffff", "#a98bff", "#ff9ad5"],
    light: "#fff7c2", text4: "#5cf08a", text6: "#ffd23f", out: "#ff4d4d",
  };

  function CricketScene(dots) {
    const ctx = dots.ctx;
    let A = null; // the current animation
    let clock = 0;
    let resolveA = null;
    const crowdSeed = Array.from({ length: 1600 }, () => Math.random());
    let cheer = 0;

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
      ctx.arc(x, y, r, 0, 6.2832);
      ctx.fill();
    }

    function ground() {
      // crowd: a band of flickering dots; brighter when they cheer
      for (let i = 0; i < crowdSeed.length; i++) {
        const s = crowdSeed[i];
        const span = (dots.x1 || 183) - (dots.x0 || -3);
        const x = (dots.x0 || -3) + ((i * 7.3) % span), y = 27 + ((i * 13) % 17);
        const flick = Math.sin(clock * (2 + s * 5) + i) > 0.6 - cheer * 0.9;
        ctx.fillStyle = C.crowd[i % C.crowd.length];
        ctx.globalAlpha = (flick ? 0.75 : 0.28) * (0.6 + s * 0.4);
        ctx.fillRect(x, y, 1, 1);
      }
      ctx.globalAlpha = 1;
      // floodlights
      for (const x of [6, 174]) {
        line(x, 44, x, 6, 1, "rgba(160,170,190,0.6)");
        ctx.fillStyle = C.light;
        ctx.fillRect(x - 4, 3, 9, 4);
        ctx.globalAlpha = 0.18;
        disc(x, 5, 9, C.light);
        ctx.globalAlpha = 1;
      }
      // boundary boards
      ctx.fillStyle = "rgba(20,40,120,0.85)";
      const X0 = dots.x0 || -10, X1 = dots.x1 || 190;
      ctx.fillRect(X0, 44, X1 - X0, 3);
      for (let x = Math.floor(X0 / 12) * 12; x < X1; x += 12) {
        ctx.fillStyle = (Math.floor(x / 12) + Math.floor(clock * 1.5)) % 2 ? "#ff4d6d" : "#ffffff";
        ctx.fillRect(x + 2, 45, 6, 1);
      }
      // grass in mown stripes
      for (let y = 47, k = 0; y < Math.max(104, dots.y1 || 0); y += 4, k++) {
        ctx.fillStyle = k % 2 ? C.grass1 : C.grass2;
        ctx.fillRect(X0, y, X1 - X0, 4);
      }
      // pitch and creases
      ctx.fillStyle = C.pitch;
      ctx.beginPath();
      ctx.moveTo(18, GY - 3);
      ctx.lineTo(164, GY - 3);
      ctx.lineTo(168, GY + 4);
      ctx.lineTo(14, GY + 4);
      ctx.closePath();
      ctx.fill();
      line(BAT_X - 6, GY - 3, BAT_X - 7, GY + 4, 0.8, C.crease);
      line(NON_X + 6, GY - 3, NON_X + 7, GY + 4, 0.8, C.crease);
    }

    function stumps(x, tilt = 0, bails = true) {
      for (let i = -1; i <= 1; i++) line(x + i * 1.6, GY + 1, x + i * 1.6 + tilt * (i + 2), GY - 10, 1, C.stump);
      if (bails) line(x - 1.8, GY - 10.5, x + 1.8, GY - 10.5, 0.8, C.stump);
    }

    // a dot-matrix person: head, torso, legs, arms and (for batters) a bat
    function person(x, pose, o = {}) {
      const at = (pt) => [x + pt[0] * (o.flip ? -1 : 1), GY + pt[1]];
      const [hx, hy] = at(pose.h), [nx, ny] = at(pose.n), [px, py] = at(pose.p);
      const [fkx, fky] = at(pose.fk), [ffx, ffy] = at(pose.ff), [bkx, bky] = at(pose.bk), [bfx, bfy] = at(pose.bf);
      const [ex, ey] = at(pose.e), [wx, wy] = at(pose.w);
      const kit = o.kit || C.kit;
      // legs (pads for batters)
      line(px, py, bkx, bky, 2.2, o.pads ? C.pad : kit);
      line(bkx, bky, bfx, bfy, 2, o.pads ? C.pad : kit);
      line(px, py, fkx, fky, 2.2, o.pads ? C.pad : kit);
      line(fkx, fky, ffx, ffy, 2, o.pads ? C.pad : kit);
      // body
      line(nx, ny, px, py, 3.4, kit);
      // arms
      line(nx, ny + 1, ex, ey, 1.5, o.kit2 || C.kit2);
      line(ex, ey, wx, wy, 1.5, o.kit2 || C.kit2);
      // head and helmet
      disc(hx, hy, 2.5, C.skin);
      if (o.helmet) {
        ctx.fillStyle = C.helmet;
        ctx.beginPath();
        ctx.arc(hx, hy - 0.3, 2.7, Math.PI, 0);
        ctx.fill();
        line(hx - (o.flip ? -2.6 : 2.6), hy, hx - (o.flip ? -3.4 : 3.4), hy + 1.2, 0.6, "#cfd6e6");
      }
      if (o.bat) {
        const a = (pose.a * Math.PI) / 180, L = 13;
        line(wx, wy, wx + Math.cos(a) * L * (o.flip ? -1 : 1), wy + Math.sin(a) * L, 2.4, C.bat);
        line(wx, wy, wx + Math.cos(a) * 3 * (o.flip ? -1 : 1), wy + Math.sin(a) * 3, 1, "#222");
      }
      if (o.gloves) {
        disc(wx, wy, 1.6, "#f5f5f5");
      }
    }

    // the bowler: runs in, bound, arm over, follow through
    function bowler(t) {
      // t: 0..1.6 seconds of the delivery; <0 waiting at the top of the mark
      let x = 4, leg = 0, arm = -2.6, lean = 0;
      if (t >= 0 && t < 0.8) {
        x = lerp(4, 28, t / 0.8);
        leg = Math.sin(t * 22) * 5;
        arm = -2.6 + Math.sin(t * 22) * 0.5;
      } else if (t >= 0.8 && t < 1.0) {
        const k = (t - 0.8) / 0.2;
        x = lerp(28, 31, k);
        arm = lerp(-2.6, 0.9, k) - Math.PI / 2 - 0.6; // over the top
        leg = 6;
        lean = 2 * k;
      } else if (t >= 1.0) {
        const k = Math.min(1, (t - 1.0) / 0.5);
        x = lerp(31, 38, k);
        arm = lerp(-0.1, 0.9, k);
        leg = lerp(6, -3, k);
        lean = 2 - k;
      }
      const hip = [x, GY - 14], neck = [x + lean, GY - 24];
      line(hip[0], hip[1], hip[0] + leg, GY, 2.1, "#f6f2e8");
      line(hip[0], hip[1], hip[0] - leg * 0.8, GY, 2.1, "#f6f2e8");
      line(neck[0], neck[1], hip[0], hip[1], 3.4, C.bowler);
      line(neck[0], neck[1] + 1, neck[0] + Math.cos(arm) * 8, neck[1] + 1 + Math.sin(arm) * 8, 1.5, C.bowler);
      line(neck[0], neck[1] + 1, neck[0] - 3, neck[1] + 6, 1.5, C.bowler);
      disc(neck[0] + 0.5, neck[1] - 4, 2.4, C.skin);
      return [neck[0] + Math.cos(arm) * 8, neck[1] + 1 + Math.sin(arm) * 8];
    }
    function appeal(x) {
      line(x, GY - 14, x + 3, GY, 2.1, "#f6f2e8");
      line(x, GY - 14, x - 3, GY, 2.1, "#f6f2e8");
      line(x, GY - 24, x, GY - 14, 3.4, C.bowler);
      line(x, GY - 23, x - 4, GY - 33, 1.5, C.bowler);
      line(x, GY - 23, x + 4, GY - 33, 1.5, C.bowler);
      disc(x, GY - 28, 2.4, C.skin);
    }
    function keeper(handsUp, x = KEEP_X) {
      const crouch = handsUp ? 0 : 5;
      line(x, GY - 12 + crouch, x - 3, GY, 2.1, C.bowler);
      line(x, GY - 12 + crouch, x + 3, GY, 2.1, C.bowler);
      line(x - 1, GY - 21 + crouch, x, GY - 12 + crouch, 3.2, C.bowler);
      const hy = handsUp ? GY - 26 : GY - 11;
      line(x - 1, GY - 20 + crouch, x - 5, hy, 1.4, C.bowler);
      disc(x - 5, hy, 1.6, "#f5f5f5");
      disc(x - 1.5, GY - 25 + crouch, 2.4, C.skin);
    }
    function fielder(x, y, s, catching) {
      // a smaller, distant figure; y is where his feet are, s his size
      line(x, y - 7 * s, x - 2 * s, y, 1.4 * s, "#f6f2e8");
      line(x, y - 7 * s, x + 2 * s, y, 1.4 * s, "#f6f2e8");
      line(x, y - 13 * s, x, y - 7 * s, 2.4 * s, C.bowler);
      if (catching) {
        line(x, y - 12 * s, x - 3 * s, y - 18 * s, 1.1 * s, C.bowler);
        line(x, y - 12 * s, x + 3 * s, y - 18 * s, 1.1 * s, C.bowler);
      } else {
        line(x, y - 12 * s, x - 3 * s, y - 8 * s, 1.1 * s, C.bowler);
        line(x, y - 12 * s, x + 3 * s, y - 8 * s, 1.1 * s, C.bowler);
      }
      disc(x, y - 15.5 * s, 1.8 * s, C.skin);
    }
    function runner(x, t, o) {
      const s = Math.sin(t * 20);
      const pose = { ...STANCE, h: [-2, -28], n: [-2, -24], p: [0, -14], fk: [-3 + s * 3, -7], ff: [-5 + s * 6, 0], bk: [3 - s * 3, -7], bf: [5 - s * 6, 0], e: [-4, -19], w: [-6, -16], a: 160 };
      person(x, pose, o);
    }
    function radar(path, k) {
      // a little top-down field, top right: where the ball went
      const cx = 162, cy = 13, r = 10.5;
      ctx.strokeStyle = "rgba(92,240,138,0.8)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 6.2832);
      ctx.stroke();
      ctx.fillStyle = "rgba(46,140,74,0.35)";
      ctx.beginPath();
      ctx.arc(cx, cy, r - 0.6, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = C.pitch;
      ctx.fillRect(cx - 0.6, cy - 2.5, 1.2, 5);
      if (!path || path.dir == null) return;
      // up the screen = straight down the ground; right = off side
      const a = (path.dir * Math.PI) / 180;
      const len = Math.min(1.25, path.reach) * r * Math.min(1, k);
      const ex = cx + Math.sin(a) * len, ey = cy + 2 - Math.cos(a) * len;
      line(cx, cy + 2, ex, ey, 0.9, path.air === 2 ? C.text6 : "#ffffff");
      disc(ex, ey, 1.1, C.ball);
    }
    function bigText(text, color, k) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 3);
      ctx.font = "bold 22px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = color;
      const s = 0.8 + 0.2 * Math.min(1, k * 2);
      ctx.translate(90, 17);
      ctx.scale(s, s);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }

    // ---------- one delivery, start to finish ----------
    const T_REL = 0.95, T_HIT = 1.32, T_FIN = 1.75;
    function plan(out) {
      const p = { out, shot: out.shot, extraSpin: out.shot && out.shot.pose === "heli" ? Math.PI * 2 : 0 };
      if (out.type === "out") {
        p.how = out.how;
        p.shot = { pose: out.how === "caught" ? pick(["loft", "slog", "pull"]) : out.how === "lbw" ? "beaten" : out.how === "stumped" ? "loft" : out.how === "behind" ? "drive" : "drive", dir: out.how === "caught" ? pick([-40, 10, 45, -75]) : null };
      }
      const pose = POSES[p.shot.pose] || POSES.defF;
      p.impact = pose[0];
      p.finish = pose[1] || pose[0];
      // where bat meets ball
      const a = (p.impact.a * Math.PI) / 180;
      p.contact = [BAT_X + p.impact.w[0] + Math.cos(a) * 9, GY + p.impact.w[1] + Math.sin(a) * 9];
      if (p.shot.pose === "leave" || p.shot.pose === "beaten") p.contact = [BAT_X - 6, GY - 9];
      if (p.how === "lbw") p.contact = [BAT_X - 9, GY - 6];
      // after the hit
      const s = p.shot;
      if ((p.out.type === "runs" || p.out.type === "dot" || p.how === "caught") && s.dir != null) {
        const runs = p.out.runs || 0;
        const air = p.how === "caught" ? 3 : s.air != null ? s.air : 0;
        const dist = p.how === "caught" ? 108 : runs >= 4 ? 190 : s.dist || 0;
        p.path = { dir: s.dir, air, dist, reach: runs >= 4 ? 1.3 : p.how === "caught" ? 0.95 : Math.min(1, dist / 115) };
        p.flight = air === 2 ? 1.5 : air === 3 ? 1.5 : air === 1 ? 1.2 : runs >= 4 ? 1.1 : 0.5 + dist / 160;
      }
      p.runs = p.out.type === "runs" ? p.out.runs : 0;
      p.runFrom = T_FIN + 0.25;
      p.runDur = 0.85;
      p.boundary = p.runs >= 4;
      const endBall = T_HIT + (p.flight || 0.6);
      p.end = Math.max(endBall + 0.4, p.runs && p.runs < 4 ? p.runFrom + p.runs * p.runDur + 0.3 : 0, T_FIN + 1.1);
      if (p.how === "bowled" || p.how === "stumped" || p.how === "behind" || p.how === "lbw") p.end = T_FIN + 1.5;
      return p;
    }
    // ball position before the hit: release, bounce on a length, arrive at the bat
    function delivery(t, p) {
      const rel = [32, GY - 27], bounce = [114, GY - 0.8];
      const to = p.contact;
      if (t < T_REL) return null;
      const k = (t - T_REL) / (T_HIT - T_REL);
      if (k < 0.62) {
        const u = k / 0.62;
        return [lerp(rel[0], bounce[0], u), lerp(rel[1], bounce[1], u * u)];
      }
      const u = (k - 0.62) / 0.38;
      return [lerp(bounce[0], to[0], u), lerp(bounce[1], to[1], Math.sqrt(Math.max(0, u)))];
    }
    // ball after the hit, in "world" terms: along the pitch, towards the camera, and height
    function afterHit(t, p) {
      const u = Math.min(1, (t - T_HIT) / p.flight);
      const { dir, air, dist } = p.path;
      const a = (dir * Math.PI) / 180;
      const dx = -Math.cos(a), dz = Math.sin(a);
      let s, h;
      const h0 = GY - p.contact[1];
      if (air >= 2) {
        s = dist * u;
        h = lerp(h0, 0, u) + (air === 3 ? 48 : 58) * 4 * u * (1 - u);
      } else if (air === 1) {
        s = dist * (u < 0.55 ? u : 0.55 + (u - 0.55) * 1.0);
        h = u < 0.55 ? lerp(h0, 0, u / 0.55) + 22 * 4 * (u / 0.55) * (1 - u / 0.55) : Math.abs(Math.sin((u - 0.55) * 14)) * 2.5 * (1 - u);
      } else {
        s = dist * (1 - Math.pow(1 - u, 2));
        h = Math.max(0, lerp(h0, 0, Math.min(1, u * 4))) + Math.abs(Math.sin(u * 11)) * 2 * (1 - u);
      }
      const wx = p.contact[0] + dx * s, wz = dz * s;
      return { x: wx, y: GY + wz * 0.3 - h, r: Math.max(0.9, Math.min(3.2, 1.3 + wz * 0.018)), shadow: [wx, GY + wz * 0.3], u };
    }

    function draw(dt) {
      clock += dt;
      ctx.globalAlpha = 1;
      dots.begin();
      cheer = Math.max(0, cheer - dt * 0.4);
      ground();
      const t = A ? (A.t += dt) : -1;
      const p = A && A.p;
      // stumps at both ends
      let tilt = 0, bailsOn = true;
      if (p && (p.how === "bowled" || p.how === "stumped") && t > (p.how === "bowled" ? T_HIT + 0.12 : T_HIT + 0.45)) {
        const k = Math.min(1, (t - T_HIT - 0.12) * 4);
        tilt = p.how === "bowled" ? 1.2 * k : 0.3 * k;
        bailsOn = false;
        const bt = t - T_HIT - (p.how === "bowled" ? 0.12 : 0.45);
        for (const [vx, vy] of [[3, -14], [6, -10]]) disc(STUMP_B + vx * bt * 6, GY - 10.5 + vy * bt * 3 + 30 * bt * bt * 3, 0.8, C.stump);
      }
      stumps(STUMP_N);
      stumps(STUMP_B, tilt, bailsOn);
      // the keeper
      const keeperUp = p && t > T_HIT + 0.3 && (p.how === "stumped" || p.how === "behind" || p.shot.pose === "leave" || p.shot.pose === "beaten");
      keeper(keeperUp, p && p.how === "stumped" && t > T_HIT + 0.3 ? KEEP_X - 8 : KEEP_X);
      // bowler (or the appeal)
      let hand;
      if (p && (p.how === "lbw" || p.how === "behind") && t > T_HIT + 0.35) appeal(40);
      else hand = bowler(p ? t : -1);
      // batters: the striker plays the shot, then both run
      let sx = BAT_X, nx = NON_X, running = false;
      if (p && p.runs && p.runs < 4 && t > p.runFrom) {
        const r = (t - p.runFrom) / p.runDur;
        const leg = Math.min(p.runs, Math.floor(r));
        const k = Math.min(1, r - leg);
        const done = r >= p.runs;
        const from = leg % 2 === 0 ? BAT_X : NON_X, to = leg % 2 === 0 ? NON_X : BAT_X;
        sx = done ? (p.runs % 2 ? NON_X : BAT_X) : lerp(from, to, ease(k));
        nx = done ? (p.runs % 2 ? BAT_X : NON_X) : lerp(to, from, ease(k));
        running = !done;
      }
      let pose = STANCE;
      let stepOut = 0;
      if (p) {
        if (t < T_REL - 0.2) pose = STANCE;
        else if (t < T_REL + 0.15) pose = mix(STANCE, BACK, ease((t - T_REL + 0.2) / 0.35));
        else if (t < T_HIT) pose = mix(BACK, p.impact, ease((t - T_REL - 0.15) / (T_HIT - T_REL - 0.15)));
        else if (t < T_FIN) {
          pose = mix(p.impact, p.finish, ease((t - T_HIT) / (T_FIN - T_HIT)));
          if (p.extraSpin) pose = { ...pose, a: pose.a - ((t - T_HIT) / (T_FIN - T_HIT)) * 360 };
        } else pose = p.finish;
        if (p.how === "stumped") stepOut = -12 * ease((t - T_REL) / 0.5);
      } else {
        pose = { ...STANCE, a: STANCE.a + Math.sin(clock * 3) * 4 };
      }
      if (running) runner(sx, t, { pads: true, helmet: true });
      else person(sx + stepOut, pose, { pads: true, helmet: true, bat: true });
      if (running) runner(nx, t + 0.3, { pads: true, helmet: true, flip: false });
      else person(nx, { ...STANCE, a: 95 }, { pads: true, helmet: true, bat: true });
      // the ball
      if (p) {
        if (t < T_REL && hand) disc(hand[0], hand[1], 1, C.ball);
        const before = t < T_HIT && delivery(t, p);
        if (before) disc(before[0], before[1], 1.1, C.ball);
        if (t >= T_HIT) {
          if (p.path) {
            const b = afterHit(t, p);
            ctx.globalAlpha = 0.35;
            disc(b.shadow[0], b.shadow[1], b.r * 0.8, "#0a2a12");
            ctx.globalAlpha = 1;
            if (b.u < 1 || !p.boundary) disc(b.x, b.y, b.r, C.ball);
            // fielders chase anything that stays in the ground
            if (!p.boundary && p.path.dist > 30 && b.u > 0.4) {
              const k = Math.min(1, (b.u - 0.4) / 0.6);
              const end = afterHit(T_HIT + p.flight, p);
              fielder(lerp(end.x - 20 * Math.sign(-Math.cos((p.path.dir * Math.PI) / 180) || 1), end.x, k), end.shadow[1], 0.65, p.how === "caught");
            }
            radar(p.path, (t - T_HIT) / p.flight);
          } else {
            // missed, or into the pads: carries on to the keeper or the stumps
            const k = Math.min(1, (t - T_HIT) / 0.3);
            if (p.how === "bowled") disc(lerp(p.contact[0], STUMP_B, k), lerp(p.contact[1], GY - 5, k), 1.1, C.ball);
            else if (p.how === "lbw") disc(p.contact[0] + 2 * k, lerp(p.contact[1], GY - 1, k), 1.1, C.ball);
            else disc(lerp(p.contact[0], KEEP_X - 5, k), lerp(p.contact[1], GY - 11, k), 1.1, C.ball);
            radar(null, 0);
          }
        }
        // the big call in dots
        const show = p.boundary ? T_HIT + p.flight * 0.7 : p.runs ? p.runFrom + p.runs * p.runDur : T_FIN + 0.2;
        if (t > show) {
          const k = t - show;
          if (p.out.type === "out") bigText("OUT!", C.out, k);
          else if (p.runs === 6) bigText("SIX!", C.text6, k);
          else if (p.runs === 4) bigText("FOUR!", C.text4, k);
          else if (p.runs) bigText(String(p.runs), "#ffffff", k);
          else bigText("•", "#9aa3b5", k);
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
      } else radar(null, 0);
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
    { key: "test", label: "Till you're all out (10 wickets)", balls: Infinity, wkts: 10 },
    { key: "one", label: "One life: bat till you're out", balls: Infinity, wkts: 1 },
  ];
  const overs = (b) => `${Math.floor(b / 6)}.${b % 6}`;
  // how a right answer turns into runs: quick answers and hard questions hit harder
  function runsFor(res) {
    const v = res.speed * 0.72 + ((res.diff - 1) / 2) * 0.28;
    return v >= 0.78 ? 6 : v >= 0.6 ? 4 : v >= 0.47 ? 3 : v >= 0.33 ? 2 : 1;
  }
  const rules = {
    formats: FORMATS,
    newState: (f) => ({ f, runs: 0, wkts: 0, balls: 0, fours: 0, sixes: 0, chips: [] }),
    over: (s) => s.balls >= s.f.balls || s.wkts >= s.f.wkts,
    label: (s) => `Over ${Math.floor(s.balls / 6) + 1}, ball ${(s.balls % 6) + 1}`,
    meta: (s) => (s.f.balls === Infinity ? `${overs(s.balls)} ov` : `${overs(s.balls)} / ${s.f.balls / 6} ov`),
    score: (s) => `${s.runs}/${s.wkts}`,
    difficulty: (s) => 1 + Math.min(2, s.balls / 8),
    resolve(s, res) {
      s.balls++;
      if (res.timeout) {
        const shot = pick(SHOTS[0]);
        return { kind: "dot", chip: "•", text: `Too slow: dot ball. ${shot.name}.`, call: "Dot ball", scene: { type: "dot", shot } };
      }
      if (!res.right) {
        s.wkts++;
        const o = pick(OUTS);
        return { kind: "out", chip: "W", text: o.name + ".", call: o.how === "lbw" ? "OUT! LBW" : "OUT! " + o.how.replace("behind", "caught behind").toUpperCase(), scene: { type: "out", how: o.how } };
      }
      const runs = runsFor(res);
      const shot = pick(SHOTS[runs]);
      s.runs += runs;
      if (runs === 4) s.fours++;
      if (runs === 6) s.sixes++;
      return {
        kind: runs >= 4 ? "b" + runs : "r",
        chip: String(runs),
        text: `${shot.name}${runs < 4 ? ` (${runs} run${runs > 1 ? "s" : ""})` : ""}. Answered in ${res.secs.toFixed(1)} s.`,
        call: runs === 6 ? "SIX!" : runs === 4 ? "FOUR!" : `${runs} run${runs > 1 ? "s" : ""}`,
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
    lede: "Cricket trivia, played as an innings. Every question is a ball: answer fast to hit boundaries, get it wrong and you're out.",
    formatLabel: "Innings",
    goLabel: "Walk out to bat →",
    nextLabel: "Next ball →",
    loading: "The bowler is walking back to his mark…",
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
    ],
    how: [
      "Right answer: runs. The faster you answer, the bigger the shot: 1, 2, 3, a four or a six. Harder questions hit harder too.",
      "Wrong answer: you're out. Bowled, caught, lbw, stumped or caught behind.",
      "No answer in 20 seconds: a dot ball.",
      "Keys 1-4 or A-D answer quickly.",
    ],
    rules,
    scene: CricketScene,
    data: window.CRICKET_DATA,
    stage: { bg: "#04060c" },
  });
  window.CricketScene = { SHOTS, OUTS, Scene: CricketScene };
})();
