// Crorepati sound: the show's clips from sounds/kbc/.
//   bed(name)  one looping background at a time: "clock" (timed questions, Fastest Finger) or
//              "suspense" (no clock, clock paused, Ask the expert, after you lock in); bed(null) stops it
//   play(name) a one-shot over the top: "asking" (a question comes up), "right" (a right answer),
//              "win" (₹7 Crore), "wrong"
//   unlock()   call from a tap (opening Crorepati does): browsers only start sound after one
// Web Audio when it can fetch the files; plain <audio> elements when it can't (a page opened as a file).
// Off until you turn it on with the speaker button (the same switch as Cricketle and Footble).
(() => {
  "use strict";
  const KEY = "longshot.settings";
  const FILES = { clock: "sounds/kbc/clock.mp3", suspense: "sounds/kbc/suspense.mp3", asking: "sounds/kbc/asking.mp3", right: "sounds/kbc/right.mp3", intro: "sounds/kbc/intro.mp3", win: "sounds/kbc/win.mp3", wrong: "sounds/kbc/wrong.mp3" };
  const VOL = { clock: 0.75, suspense: 0.65 };
  // the offline download picks these up too (js/offline.js)
  (window.OFFLINE_EXTRA = window.OFFLINE_EXTRA || []).push(...Object.values(FILES));

  const on = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "{}").sound === true;
    } catch {
      return true;
    }
  };
  function setOn(v) {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "{}");
      s.sound = !!v;
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {}
    if (!v) stopAll();
    else {
      unlock();
      if (want) bed(want, true);
    }
  }

  // ---- the audio context ----
  let ac = null, master = null, useEl = location.protocol === "file:";
  function ctx() {
    if (useEl) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      useEl = true;
      return null;
    }
    if (!ac) {
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.9;
      master.connect(ac.destination);
    }
    if (ac.state !== "running") ac.resume().catch(() => {});
    return ac;
  }
  function unlock() {
    const a = ctx();
    if (a) {
      // iOS: a silent blip inside the tap opens the gate for good
      try {
        const b = a.createBuffer(1, 1, 22050), s = a.createBufferSource();
        s.buffer = b;
        s.connect(a.destination);
        s.start(0);
      } catch {}
    }
    Object.keys(FILES).forEach(load);
  }
  // any later tap while Crorepati is open wakes a context the browser put to sleep
  const wake = () => {
    if (!document.body.classList.contains("kbc-open")) return;
    if (!ac || ac.state !== "running") unlock();
  };
  window.addEventListener("pointerdown", wake, { passive: true });
  window.addEventListener("keydown", wake);

  const buffers = {}, loading = {};
  function load(name) {
    if (buffers[name]) return Promise.resolve(buffers[name]);
    if (loading[name]) return loading[name];
    const a = ctx();
    if (!a) return Promise.resolve((buffers[name] = { el: true }));
    loading[name] = fetch(FILES[name])
      .then((r) => {
        if (!r.ok) throw new Error(r.status);
        return r.arrayBuffer();
      })
      .then((ab) => new Promise((res, rej) => a.decodeAudioData(ab, res, rej)))
      .then((b) => (buffers[name] = b))
      // can't fetch or decode: let an <audio> element try the same file
      .catch(() => (buffers[name] = { el: true }));
    return loading[name];
  }

  // a playing sound: { stop(sec), fade(to, sec) }
  function start(name, loop, vol) {
    const b = buffers[name];
    if (b && b.el) {
      const au = new Audio(FILES[name]);
      au.loop = loop;
      au.volume = vol;
      au.play().catch(() => {});
      let iv = 0;
      const ramp = (to, sec, then) => {
        clearInterval(iv);
        const from = au.volume, t0 = performance.now();
        iv = setInterval(() => {
          const k = Math.min(1, (performance.now() - t0) / (sec * 1000));
          try {
            au.volume = Math.max(0, Math.min(1, from + (to - from) * k));
          } catch {}
          if (k >= 1) {
            clearInterval(iv);
            if (then) then();
          }
        }, 30);
      };
      return { stop: (sec = 0.35) => ramp(0, sec, () => au.pause()), fade: (to, sec) => ramp(to, sec) };
    }
    const src = ac.createBufferSource();
    src.buffer = b;
    src.loop = loop;
    const g = ac.createGain();
    g.gain.value = vol;
    src.connect(g);
    g.connect(master);
    src.start();
    const fade = (to, sec) => {
      const t = ac.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(to, t + sec);
    };
    return {
      fade,
      stop(sec = 0.35) {
        fade(0, sec);
        try {
          src.stop(ac.currentTime + sec + 0.05);
        } catch {}
      },
    };
  }

  // ---- the looping bed ----
  let want = null, cur = null, curName = null, ask = 0;
  function bed(name, force) {
    want = name || null;
    if (!force && name === curName && cur) return;
    if (cur) cur.stop();
    cur = null;
    curName = null;
    if (!name || !on()) return;
    ctx();
    const my = ++ask;
    load(name).then((b) => {
      if (!b || my !== ask || want !== name || !on()) return;
      // don't stack under the question sting: duck it out
      if (shot && (shotName === "asking" || shotName === "intro")) shot.stop(0.8);
      cur = start(name, true, b.el ? VOL[name] : 0);
      curName = name;
      if (!b.el) cur.fade(VOL[name], 0.4);
    });
  }

  // ---- one-shots ----
  let shot = null, shotName = null;
  function play(name, o = {}) {
    if (!on() || !FILES[name]) return;
    ctx();
    load(name).then((b) => {
      if (!b || !on()) return;
      if (o.solo && shot) shot.stop(0.15);
      shot = start(name, false, o.vol || 1);
      shotName = name;
    });
  }

  function stopAll() {
    ask++;
    want = null;
    if (cur) cur.stop(0.2);
    if (shot) shot.stop(0.2);
    cur = shot = null;
    curName = null;
  }
  document.addEventListener("visibilitychange", () => {
    if (!ac) return;
    if (document.hidden) ac.suspend();
    else if (document.body.classList.contains("kbc-open")) ac.resume();
  });

  window.KBCSound = { bed, play, stopAll, on, setOn, unlock, preload: unlock };
})();
