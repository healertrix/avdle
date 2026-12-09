// Footble: football trivia, seen first person in front of goal.
// Every question puts you in a different spot: a penalty, a free kick over a wall, one-on-one with
// the keeper, a volley from a cross, a header from a corner, a long-range shot or a tight angle.
// Answer right and you score, in a way that suits the chance (a Panenka, a curler into the top
// corner, a chip over the keeper...). Answer wrong and the keeper saves, it hits the post, flies over
// or the wall blocks it. Too slow and a defender gets the block in.
(function () {
  "use strict";
  const SQ = window.SportsQuiz;
  if (!SQ || !window.FOOTBALL_DATA) return;
  const pick = SQ.pick;
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (k) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
  const easeOut = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 2);

  // ---------- the chances ----------
  // goal: centre x, goal-line y, width and height (in the 180 x 100 virtual scene); ball: where it starts
  const SCENARIOS = {
    penalty: { name: "Penalty", goal: [90, 60, 98, 31], ball: [90, 90, 4.4], keeper: 1.05,
      goals: [
        ["Top corner from the spot. Unstoppable.", 0.82, 0.82, "power"], ["Low into the bottom corner, keeper the wrong way.", 0.85, 0.1, "power"],
        ["A Panenka! Chipped down the middle as the keeper dives.", 0, 0.62, "chip"], ["Smashed straight down the middle.", 0.05, 0.4, "power"],
        ["Side-footed into the corner, cool as you like.", 0.7, 0.25, "power"],
      ],
      misses: [["saved", "Saved! The keeper guessed right."], ["post", "Off the post!"], ["bar", "Blazed over the bar!"]] },
    freekick: { name: "Free kick", goal: [90, 54, 70, 23], ball: [96, 92, 3.8], keeper: 0.8, wall: 4,
      goals: [
        ["Curled over the wall and into the top corner!", 0.82, 0.85, "curl"], ["A dipping knuckleball the keeper can't hold.", 0.55, 0.75, "dip"],
        ["Rolled under the jumping wall. Cheeky!", -0.25, 0.06, "under"], ["Whipped around the wall into the far corner.", -0.8, 0.5, "curl"],
      ],
      misses: [["wall", "Smashed into the wall."], ["saved", "Tipped over by the keeper!"], ["bar", "Clips the top of the bar and goes over."]] },
    oneonone: { name: "One-on-one", goal: [90, 50, 58, 19], ball: [90, 92, 4], keeper: 1.6, rush: true,
      goals: [
        ["Chipped over the onrushing keeper!", 0.15, 0.7, "chip"], ["Slotted calmly past the keeper.", 0.7, 0.12, "power"],
        ["Dinked round the keeper and walked into an empty net.", -0.2, 0.15, "round"], ["Nutmegged the keeper!", 0, 0.05, "power"],
      ],
      misses: [["saved", "The keeper spreads himself and saves!"], ["wide", "Dragged wide of the post."]] },
    volley: { name: "Volley from a cross", goal: [90, 55, 74, 24], ball: [96, 84, 3.8], keeper: 0.9, cross: "drop",
      goals: [
        ["Volleyed into the roof of the net!", 0.4, 0.92, "power"], ["A half-volley that flies into the bottom corner.", -0.8, 0.15, "power"],
        ["A scissor-kick volley. What a finish!", -0.5, 0.7, "power"],
      ],
      misses: [["over", "Sliced it over the bar."], ["saved", "Straight at the keeper."]] },
    header: { name: "Header from a corner", goal: [90, 57, 82, 27], ball: [100, 66, 3.6], keeper: 0.95, cross: "corner",
      goals: [
        ["A bullet header into the corner!", 0.78, 0.3, "power"], ["A glancing header, inside the far post.", -0.8, 0.45, "power"],
        ["Powered in at the near post!", 0.85, 0.7, "power"],
      ],
      misses: [["over", "Headed over the bar."], ["saved", "Clawed away by the keeper!"]] },
    longrange: { name: "Long-range shot", goal: [90, 47, 44, 14], ball: [86, 92, 3.8], keeper: 0.55, defenders: 3,
      goals: [
        ["A thunderbolt from 30 yards into the top corner!", 0.85, 0.85, "power"], ["A swerving drive that beats the keeper all ends up.", -0.7, 0.55, "dip"],
        ["Spotted the keeper off his line: lobbed from distance!", 0, 0.8, "chip"],
      ],
      misses: [["over", "Ballooned into the crowd."], ["wide", "Curls just wide."], ["saved", "Comfortable save."]] },
    tight: { name: "Tight angle", goal: [70, 52, 48, 19], ball: [138, 92, 4], keeper: 0.9, defenders: 1,
      goals: [
        ["Squeezed in at the near post from an impossible angle!", 0.88, 0.6, "power"], ["Curled across the keeper into the far corner.", -0.85, 0.3, "curl"],
      ],
      misses: [["post", "Smacks the near post!"], ["wide", "Flashes across the face of goal and wide."], ["saved", "Blocked by the keeper's legs."]] },
  };
  const ORDER = ["penalty", "freekick", "oneonone", "volley", "header", "longrange", "tight"];

  // ---------- the scene ----------
  const C = {
    kit: "#ff3b5c", kitGK: "#9dff3a", skin: "#c98d5b", post: "#ffffff", net: "rgba(235,240,255,0.35)",
    grass1: "rgba(52,160,80,0.6)", grass2: "rgba(40,135,66,0.55)", line: "rgba(255,255,255,0.8)", ball: "#ffffff", ballDark: "#1d1d1d",
    crowd: ["#ff5d5d", "#ffd166", "#6fd3ff", "#ffffff", "#a98bff", "#5cf08a"], boot: "#111827", sock: "#3d8cff", goal: "#5cf08a", miss: "#ff4d4d",
  };
  function FootballScene(dots) {
    const ctx = dots.ctx;
    let clock = 0, A = null, resolveA = null, cheer = 0;
    let scn = SCENARIOS.penalty, layout = null;
    const crowdSeed = Array.from({ length: 1700 }, () => Math.random());

    const line = (x1, y1, x2, y2, w, c) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    const disc = (x, y, r, c) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.3, r), 0, 6.2832);
      ctx.fill();
    };

    function makeLayout(key) {
      const s = SCENARIOS[key];
      const [gx, gy, gw, gh] = s.goal;
      const L = { key, gx, gy, gw, gh, ball: s.ball.slice(), keeper: s.keeper, wall: [], defs: [] };
      if (s.wall) {
        const wx = gx + (Math.random() - 0.5) * 14;
        for (let i = 0; i < s.wall; i++) L.wall.push([wx + (i - (s.wall - 1) / 2) * 7.5, 76]);
      }
      for (let i = 0; i < (s.defenders || 0); i++) L.defs.push([lerp(gx - gw, gx + gw, Math.random()), lerp(gy + 8, 76, Math.random()), 0.6 + Math.random() * 0.5]);
      return L;
    }
    const goalPt = (u, v) => [layout.gx + (u * layout.gw) / 2, layout.gy - v * layout.gh];

    function backdrop(shake) {
      // stands and crowd
      for (let i = 0; i < crowdSeed.length; i++) {
        const s = crowdSeed[i];
        const span = (dots.x1 || 185) - (dots.x0 || -5);
        const x = (dots.x0 || -5) + ((i * 7.7) % span), y = 6 + ((i * 11) % 26);
        const on = Math.sin(clock * (2 + s * 6) + i) > 0.55 - cheer;
        ctx.globalAlpha = (on ? 0.8 : 0.25) * (0.5 + s * 0.5);
        ctx.fillStyle = C.crowd[i % C.crowd.length];
        ctx.fillRect(x, y + shake, 1, 1);
      }
      ctx.globalAlpha = 1;
      // advertising boards
      ctx.fillStyle = "rgba(15,30,90,0.9)";
      const X0 = dots.x0 || -10, X1 = dots.x1 || 190;
      ctx.fillRect(X0, 32 + shake, X1 - X0, 3);
      for (let x = Math.floor(X0 / 14) * 14; x < X1; x += 14) {
        ctx.fillStyle = (Math.floor(x / 14) + Math.floor(clock * 2)) % 2 ? "#ffd166" : "#6fd3ff";
        ctx.fillRect(x + 3, 33 + shake, 8, 1);
      }
      // grass stripes getting wider towards us
      let y = 35 + shake, k = 0, h = 2;
      while (y < Math.max(104, dots.y1 || 0)) {
        ctx.fillStyle = k++ % 2 ? C.grass1 : C.grass2;
        ctx.fillRect(X0, y, X1 - X0, h + 0.5);
        y += h;
        h *= 1.28;
      }
      // pitch markings
      const gy = layout.gy + shake;
      line(X0, gy, X1, gy, 0.7, C.line);
      const six = layout.gw * 0.85, sixY = gy + 6;
      line(layout.gx - six, gy, layout.gx - six * 1.15, sixY, 0.7, C.line);
      line(layout.gx + six, gy, layout.gx + six * 1.15, sixY, 0.7, C.line);
      line(layout.gx - six * 1.15, sixY, layout.gx + six * 1.15, sixY, 0.7, C.line);
      const box = layout.gw * 1.9, boxY = gy + 20;
      line(layout.gx - box, gy, layout.gx - box * 1.4, boxY, 0.7, C.line);
      line(layout.gx + box, gy, layout.gx + box * 1.4, boxY, 0.7, C.line);
      line(layout.gx - box * 1.4, boxY, layout.gx + box * 1.4, boxY, 0.7, C.line);
      if (layout.key === "penalty") disc(90, 90 + shake, 1, C.line);
    }

    function goal(shake, bulge) {
      const { gx, gw, gh } = layout;
      const gy = layout.gy + shake;
      const l = gx - gw / 2, r = gx + gw / 2, top = gy - gh;
      // the net behind: a grid that bulges where the ball hits
      const depth = gh * 0.45;
      ctx.fillStyle = C.net;
      for (let yy = top + 2; yy <= gy; yy += 2.2)
        for (let xx = l + 1; xx <= r - 1; xx += 2.2) {
          let dx = 0, dy = 0;
          if (bulge) {
            const d = Math.hypot(xx - bulge[0], yy - bulge[1]);
            const f = Math.max(0, 1 - d / 14) * bulge[2];
            dx = (xx - layout.gx) * 0.04 * f;
            dy = -f * 2.5;
          }
          ctx.fillRect(xx + dx - (xx - gx) * 0.06, yy + dy - depth * 0.15 * ((gy - yy) / gh), 0.7, 0.7);
        }
      // the frame
      const pw = Math.max(1.2, gw / 50);
      line(l, gy, l, top, pw, C.post);
      line(r, gy, r, top, pw, C.post);
      line(l, top, r, top, pw, C.post);
    }

    // a figure seen from the front: x, feet y, size s, colour, arms (0 down .. 1 up), lean angle
    function figure(x, y, s, kit, arms = 0, lean = 0, jump = 0) {
      ctx.save();
      ctx.translate(x, y - jump);
      ctx.rotate(lean);
      const leg = 8 * s, body = 9 * s;
      line(-1.6 * s, 0, -1 * s, -leg, 2 * s, "#f2f2f2");
      line(1.6 * s, 0, 1 * s, -leg, 2 * s, "#f2f2f2");
      line(0, -leg, 0, -leg - body, 4.2 * s, kit);
      const ay = -leg - body + 1.5 * s;
      const ang = lerp(0.35, -1.35, arms);
      line(-1.8 * s, ay, -1.8 * s - Math.cos(ang) * 7 * s, ay + Math.sin(ang) * 7 * s, 1.5 * s, kit);
      line(1.8 * s, ay, 1.8 * s + Math.cos(ang) * 7 * s, ay + Math.sin(ang) * 7 * s, 1.5 * s, kit);
      if (kit === C.kitGK) {
        disc(-1.8 * s - Math.cos(ang) * 7 * s, ay + Math.sin(ang) * 7 * s, 1.3 * s, "#ffffff");
        disc(1.8 * s + Math.cos(ang) * 7 * s, ay + Math.sin(ang) * 7 * s, 1.3 * s, "#ffffff");
      }
      disc(0, -leg - body - 2.6 * s, 2.4 * s, C.skin);
      ctx.restore();
    }

    function ballAt(x, y, r) {
      disc(x, y, r, C.ball);
      // a couple of panels so it reads as a football
      if (r > 1.6) {
        const a = clock * 9;
        disc(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, r * 0.32, C.ballDark);
        disc(x - Math.cos(a) * r * 0.5, y - Math.sin(a) * r * 0.5, r * 0.22, C.ballDark);
      }
    }

    // ---------- one chance ----------
    const T_KICK = 0.75;
    function plan(out) {
      const s = SCENARIOS[layout.key];
      const p = { out, start: layout.ball.slice() };
      let u = 0, v = 0.3, path = "power";
      if (out.type === "goal") [, u, v, path] = out.style;
      else if (out.type === "miss") {
        p.how = out.how;
        const side = Math.random() < 0.5 ? -1 : 1;
        if (p.how === "saved") [u, v] = [side * 0.55, 0.35];
        else if (p.how === "post") [u, v] = [side * 1.0, 0.45];
        else if (p.how === "bar") [u, v] = [side * 0.3, 1.0];
        else if (p.how === "over") [u, v] = [side * 0.4, 1.7];
        else if (p.how === "wide") [u, v] = [side * 1.35, 0.25];
        else if (p.how === "wall") [u, v] = [0, 0.4];
      } else {
        p.how = "tackled";
      }
      if (out.type === "goal" && path !== "chip" && Math.random() < 0.5 && Math.abs(u) > 0.1) u = -u; // either corner
      p.path = path;
      p.target = goalPt(u, v);
      p.u = u;
      p.flight = path === "chip" ? 0.95 : path === "curl" || path === "dip" ? 0.8 : path === "round" ? 1.1 : 0.55;
      if (p.how === "wall") {
        const w = layout.wall[Math.floor(layout.wall.length / 2)] || [90, 76];
        p.target = [w[0], w[1] - 16];
        p.flight = 0.3;
      }
      if (p.how === "tackled") {
        p.target = [p.start[0] + 10, p.start[1] - 10];
        p.flight = 0.3;
      }
      // the keeper: dives the right way on a save, the wrong way (or too late) on a goal
      const ks = layout.keeper;
      const reach = (layout.gw / 2) * 0.75;
      if (p.how === "saved") p.dive = Math.sign(u) || 1;
      else if (out.type === "goal") p.dive = path === "chip" && layout.key === "penalty" ? pick([-1, 1]) : path === "round" ? -Math.sign(p.target[0] - layout.gx || 1) : -(Math.sign(u) || 1);
      else p.dive = pick([-1, 0, 1]);
      p.diveX = p.dive * reach * (p.how === "saved" ? Math.min(1, Math.abs(u) + 0.2) : 0.85);
      p.ks = ks;
      p.end = T_KICK + p.flight + 1.3;
      p.cross = s.cross;
      return p;
    }
    // where the ball is at time t
    function ball(t, p) {
      const [sx, sy, sr] = p.start;
      if (t < T_KICK) {
        if (p.cross === "corner") {
          const k = Math.min(1, t / T_KICK);
          return [lerp(190, sx, k), lerp(10, sy, k) - 18 * Math.sin(k * Math.PI), lerp(2.6, sr, k)];
        }
        if (p.cross === "drop") {
          const k = Math.min(1, t / T_KICK);
          return [lerp(150, sx, k), lerp(-6, sy, k * k), lerp(2.4, sr, k)];
        }
        return [sx, sy, sr];
      }
      const k = Math.min(1, (t - T_KICK) / p.flight);
      const [tx, ty] = p.target;
      const rEnd = Math.max(0.9, (layout.gw / 90) * 1.4);
      let x, y;
      if (p.path === "chip") {
        x = lerp(sx, tx, k);
        y = lerp(sy, ty, k) - Math.sin(k * Math.PI) * 26;
      } else if (p.path === "curl") {
        x = lerp(sx, tx, k) + Math.sin(k * Math.PI) * 22 * (tx > sx ? -1 : 1);
        y = lerp(sy, ty, k) - Math.sin(k * Math.PI) * 10;
      } else if (p.path === "dip") {
        x = lerp(sx, tx, k);
        y = lerp(sy, ty, k) - Math.sin(k * Math.PI) * 14 + (k > 0.6 ? (k - 0.6) * 10 : 0);
      } else if (p.path === "under") {
        x = lerp(sx, tx, k);
        y = lerp(sy, ty, k);
      } else if (p.path === "round") {
        x = lerp(sx, tx, k) + Math.sin(k * Math.PI) * 26;
        y = lerp(sy, ty, k);
      } else {
        x = lerp(sx, tx, easeOut(k));
        y = lerp(sy, ty, easeOut(k));
      }
      let r = lerp(sr, rEnd, easeOut(k));
      // what happens next
      const after = t - T_KICK - p.flight;
      if (after > 0) {
        if (p.out.type === "goal") {
          y = ty + Math.min(1, after * 2) * (layout.gy - ty) * 0.9;
        } else if (p.how === "saved") {
          x = tx + p.dive * after * 30;
          y = ty - after * 20 + after * after * 30;
        } else if (p.how === "post") {
          x = tx - Math.sign(p.u || 1) * after * 22;
          y = ty + after * 30;
          r = rEnd + after * 3;
        } else if (p.how === "bar" || p.how === "over") {
          y = ty - after * 40;
          r = rEnd * Math.max(0.2, 1 - after);
        } else if (p.how === "wide") {
          x = tx + Math.sign(p.u) * after * 18;
          r = rEnd * Math.max(0.2, 1 - after);
        } else if (p.how === "wall" || p.how === "tackled") {
          x = tx + after * 18;
          y = ty + after * 40;
          r = r + after * 2;
        }
      }
      return [x, y, r];
    }

    function draw(dt) {
      clock += dt;
      cheer = Math.max(0, cheer - dt * 0.5);
      if (!layout) layout = makeLayout("penalty");
      const t = A ? (A.t += dt) : -1;
      const p = A && A.p;
      // a gentle head-bob as you run up
      const shake = p && t < T_KICK ? Math.sin(t * 18) * 0.6 : 0;
      backdrop(shake);
      // net bulge on a goal
      let bulge = null;
      if (p && p.out.type === "goal" && t > T_KICK + p.flight) bulge = [p.target[0], p.target[1], Math.max(0, 1 - (t - T_KICK - p.flight) * 1.2)];
      goal(shake, bulge);
      // the keeper
      const gy = layout.gy + shake;
      let kx = layout.gx, ky = gy + 1, ks = layout.keeper * 1.05, arms = 0.15, lean = 0, jump = 0;
      if (SCENARIOS[layout.key].rush) {
        const k = p ? Math.min(1, t / (T_KICK + 0.2)) : 0;
        ky = lerp(gy + 8, gy + 18, k);
        ks = lerp(layout.keeper * 0.9, layout.keeper * 1.3, k);
      }
      if (!p) {
        kx += Math.sin(clock * 1.6) * 3; // shuffling on the line
        arms = 0.25 + Math.sin(clock * 3) * 0.05;
      } else if (t > T_KICK + 0.05) {
        const k = ease((t - T_KICK - 0.05) / Math.max(0.35, p.flight * 0.85));
        kx += p.diveX * k;
        lean = p.dive * 1.25 * k;
        jump = (p.how === "saved" || p.dive !== 0 ? layout.gh * 0.35 * Math.sin(Math.min(1, k) * Math.PI * 0.8) : 0);
        arms = lerp(0.2, 1, k);
        if (p.dive === 0) jump = layout.gh * 0.25 * Math.sin(k * Math.PI);
      }
      // defenders, the wall
      for (const [x, y, s] of layout.defs) figure(x, y + shake, s, C.kit, 0.1);
      const wallJump = p && t > T_KICK - 0.1 && t < T_KICK + 0.6 ? Math.sin(((t - T_KICK + 0.1) / 0.7) * Math.PI) * 6 : 0;
      // the ball goes behind the keeper on a goal, in front on a save
      const b = p ? ball(t, p) : layout.ball;
      const ballBehind = p && t > T_KICK + p.flight * 0.6 && p.out.type === "goal";
      if (ballBehind) ballAt(b[0], b[1] + shake, b[2]);
      figure(kx, ky, ks, C.kitGK, arms, lean, jump);
      for (const [x, y] of layout.wall) figure(x, y + shake, 1.35, C.kit, 0.05, 0, p && p.path === "under" ? wallJump : wallJump * 0.8);
      if (!ballBehind) {
        // the ball's shadow on the grass
        if (p && t > T_KICK && b[1] < layout.ball[1] - 2) {
          ctx.globalAlpha = 0.3;
          disc(b[0], lerp(layout.ball[1], layout.gy, Math.min(1, (t - T_KICK) / p.flight)) + 1, b[2] * 0.7, "#0b2a12");
          ctx.globalAlpha = 1;
        }
        ballAt(b[0], b[1] + shake, b[2]);
      }
      // your leg swinging through the ball (not for a header)
      if (p && p.cross !== "corner" && t > T_KICK - 0.3 && t < T_KICK + 0.35) {
        const k = (t - T_KICK + 0.3) / 0.65;
        const fx = lerp(150, layout.ball[0] + 2, Math.min(1, k * 1.3)), fy = lerp(112, layout.ball[1] + 2, Math.min(1, k * 1.3)) - (k > 0.7 ? (k - 0.7) * 30 : 0);
        line(170, 120, fx + 4, fy + 3, 7, C.sock);
        line(fx + 4, fy + 3, fx, fy, 5, C.boot);
      }
      // the call, in dots
      if (p) {
        const at = T_KICK + p.flight + 0.15;
        if (t > at) {
          const k = t - at;
          const text = p.out.type === "goal" ? "GOAL!" : p.how === "saved" ? "SAVED!" : p.how === "post" ? "POST!" : p.how === "wall" ? "BLOCKED" : p.how === "tackled" ? "TACKLED" : "MISS!";
          ctx.save();
          ctx.globalAlpha = Math.min(1, k * 3);
          ctx.font = "bold 22px Arial, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = p.out.type === "goal" ? C.goal : C.miss;
          const sc = 0.85 + 0.15 * Math.min(1, k * 2);
          ctx.translate(90, 18);
          ctx.scale(sc, sc);
          ctx.fillText(text, 0, 0);
          ctx.restore();
          if (p.out.type === "goal" && !A.cheered) {
            A.cheered = true;
            cheer = 1.2;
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
      setup(st) {
        if (resolveA) resolveA();
        resolveA = null;
        A = null;
        // a new chance: somewhere different from last time
        let key = pick(ORDER);
        if (st) {
          if (st.f.key === "pens") key = "penalty";
          else while (key === st.scn && Math.random() < 0.85) key = pick(ORDER);
          st.scn = key;
        }
        scn = SCENARIOS[key];
        layout = makeLayout(key);
      },
      play(out) {
        return new Promise((res) => {
          A = { t: 0, p: plan(out) };
          resolveA = res;
        });
      },
    };
  }

  // ---------- the rules: a run of chances ----------
  // Answer inside the first window for a worldie (3 points), the second for a clinical finish
  // (2 points), after that a scrappy goal (1 point). Harder questions stretch each window by 1.5 s a level.
  const WINDOWS = [5, 11];
  const TIERS = [
    { name: "worldie", word: "a worldie", pts: 3 },
    { name: "clinical", word: "a clinical finish", pts: 2 },
    { name: "scrappy", word: "a scrappy goal", pts: 1 },
  ];
  const windows = (diff) => WINDOWS.map((w) => w + (diff - 1) * 1.5);
  const tierFor = (secs, diff) => {
    const i = windows(diff).findIndex((x) => secs < x);
    return i < 0 ? 2 : i;
  };
  const rules = {
    defaults: { chances: 10, mode: "mixed" },
    fields: [
      { key: "chances", label: "Chances", min: 1, max: 100, step: 1, note: (v) => `${v} chance${v > 1 ? "s" : ""}`, presets: [[5, "5"], [10, "10"], [20, "20"], [50, "50"]] },
      { key: "mode", label: "Match", type: "select", options: [["mixed", "Every kind of chance"], ["pens", "Penalty shoot-out only"], ["sudden", "Sudden death: one miss and it's over"]] },
    ],
    newState: (o) => ({ n: +o.chances, mode: o.mode, lives: o.mode === "sudden" ? 1 : Infinity, f: { key: o.mode }, goals: 0, pts: 0, shots: 0, misses: 0, streak: 0, best: 0, worldies: 0, scn: null }),
    over: (s) => s.shots >= s.n || s.misses >= s.lives,
    label: (s) => `Chance ${s.shots + 1}/${s.n} · ${SCENARIOS[s.scn || "penalty"].name}`,
    meta: (s) => `Chance ${Math.min(s.n, s.shots + (rules.over(s) ? 0 : 1))}/${s.n}`,
    score: (s) => `⚽ ${s.goals} · ${s.pts} pts`,
    scorebug: (s) => ({
      team: "YOU",
      score: `${s.goals}`,
      overs: `${s.pts} pts`,
      rr: `Chance ${Math.min(s.n, s.shots + (rules.over(s) ? 0 : 1))}/${s.n}`,
      label: "Last shots",
      balls: (s.hist || []).slice(-6).map((h) => [h, h === "⚽" ? "goal" : "miss"]),
      slots: 6,
    }),
    difficulty: (s) => 1 + Math.min(2, s.shots / 6),
    worth: (secs, diff) => {
      const t = TIERS[tierFor(secs, diff)];
      return { label: `Right now: ${t.name} (${t.pts})`, cls: t.pts === 3 ? "w6" : t.pts === 2 ? "w4" : "" };
    },
    zones: (diff) => {
      const w = [0, ...windows(diff), 20];
      return TIERS.map((t, i) => [w[i], w[i + 1], `${t.name} ${t.pts}`]);
    },
    resolve(s, res) {
      const sc = SCENARIOS[s.scn || "penalty"];
      s.shots++;
      s.hist = s.hist || [];
      s.hist.push(res.right && !res.timeout ? "⚽" : "✕");
      if (res.timeout) {
        s.misses++;
        s.streak = 0;
        return { kind: "miss", chip: "✕", chipText: "blocked", text: "Too slow! A defender slides in and blocks it.", call: "Blocked", scene: { type: "slow" } };
      }
      if (!res.right) {
        s.misses++;
        s.streak = 0;
        const [how, text] = pick(sc.misses);
        return { kind: "miss", chip: "✕", chipText: how, text, call: how === "saved" ? "Saved!" : how === "post" ? "Off the post!" : how === "wall" ? "Blocked!" : "Missed!", scene: { type: "miss", how } };
      }
      const ti = tierFor(res.secs, res.diff), tier = TIERS[ti];
      s.goals++;
      s.pts += tier.pts;
      s.streak++;
      if (ti === 0) s.worldies++;
      s.best = Math.max(s.best, s.streak);
      // worldies get the spectacular finishes, scrappy goals the tidy ones
      const opts = sc.goals;
      const style = ti === 0 ? opts[Math.floor(Math.random() * Math.min(2, opts.length))] : ti === 1 ? pick(opts) : opts[opts.length - 1];
      const w = windows(res.diff);
      const better = ti > 0 ? ` Under ${w[ti - 1]} s would have been ${TIERS[ti - 1].word} (${TIERS[ti - 1].pts} points).` : "";
      return {
        kind: "goal",
        chip: "⚽",
        chipText: `${tier.name}, ${tier.pts} pts`,
        text: style[0],
        reason: `Answered in ${res.secs.toFixed(1)} s on a ${"●".repeat(res.diff)}${"○".repeat(3 - res.diff)} question: ${tier.word}, ${tier.pts} point${tier.pts > 1 ? "s" : ""}.${better}`,
        call: s.streak >= 3 ? `GOAL! ${s.streak} in a row` : ti === 0 ? "WHAT A GOAL!" : "GOAL!",
        scene: { type: "goal", style },
      };
    },
    summary(s) {
      const pct = s.shots ? Math.round((s.goals / s.shots) * 100) : 0;
      const hat = s.goals >= 3 ? ` That's ${s.goals >= 6 ? "a double hat-trick" : "a hat-trick"} and more.` : "";
      return {
        title: s.lives === 1 ? "Sudden death!" : "Full time",
        big: `${s.goals} goals · ${s.pts} pts`,
        line: `You scored ${s.goals} from ${s.shots} chances (${pct}%), ${s.worldies} of them worldies, with a best run of ${s.best} in a row.${hat}`,
        short: `${s.pts} pts (${s.goals} goals from ${s.shots})`,
        value: s.pts * 100 + s.goals,
        call: `${s.goals} goals`,
      };
    },
  };

  SQ.create({
    id: "footble",
    title: "FOOTBLE",
    icon: "⚽",
    lede: "Football trivia from every corner of the game. Each question puts you in front of goal: a penalty, a free kick, one-on-one, a volley, a header. Answer right to score.",
    goLabel: "Kick off",
    leaveText: "This match ends here and won't count towards your best.",
    people: (window.FOOTBALL_DATA.photos || []).map(([wiki, name, diff]) => ({ wiki, name, diff, img: null, team: null, f: /Putellas|Marta|Rapinoe|Kerr|Hamm|Hegerberg|Sinclair|Bonmat/.test(name) ? 1 : 0 })),
    nextLabel: "Next chance →",
    loading: "Setting up the next chance…",
    time: 20,
    cats: [
      ["wc", "World Cup"],
      ["intl", "Euros, Copa & nations"],
      ["ucl", "Champions League"],
      ["leagues", "Leagues"],
      ["records", "Records & awards"],
      ["clubs", "Crests, grounds & derbies"],
      ["career", "Who played where"],
      ["india", "India"],
      ["rules", "Laws & skills"],
      ["photo", "Who is this? (photos)"],
    ],
    howTitle: "How goals and points work",
    how: [
      "A right answer is a GOAL. Your speed decides how good: under 5 seconds is a worldie (3 points), under 11 a clinical finish (2 points), after that a scrappy goal (1 point). The clock marks the windows and shows what you'd get right now.",
      "Harder questions (●●○, ●●●) add 1.5 seconds to each window for each level.",
      "Every chance is a different spot: penalty, free kick, one-on-one, volley, header, long range or a tight angle, and the finish fits it (a Panenka, a curler over the wall, a chip over the keeper...).",
      "A wrong answer is saved, hits the post, goes over or into the wall. No answer in 20 seconds and a defender blocks it.",
      "Keys 1-4 or A-D answer quickly.",
    ],
    rules,
    scene: FootballScene,
    data: window.FOOTBALL_DATA,
    stage: { bg: "#03070a" },
  });
})();
