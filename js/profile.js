// Your profile, kept in this browser: a username (used in every room and in Crorepati) and your best
// score in each game. Profile.record(game, value, label) after a game; it returns true for a new best.
(() => {
  "use strict";
  const KEY = "avdle.profile";
  const GAMES = [
    ["daily", "Today's Avdle", "◎"],
    ["maple", "Maple", "🍁"],
    ["lifle", "Lifle", "★"],
    ["warpath", "Warpath", "⚔"],
    ["kbc", "Crorepati", "₹"],
    ["cricketle", "Cricketle", "🏏"],
    ["footble", "Footble", "⚽"],
  ];
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
    } catch {
      return {};
    }
  };
  const write = (p) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch {}
    subs.forEach((f) => f(p));
  };
  const subs = [];
  const clean = (s) => String(s || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 20);

  // first run: pick up a name typed into any game before profiles existed
  const p0 = read();
  if (!p0.name) {
    const old = (k) => {
      try {
        return JSON.parse(localStorage.getItem(k) || "null");
      } catch {
        return null;
      }
    };
    const n = clean(old("longshot.name") || old("kbc.name") || old("warpath.name"));
    if (n && !/^(Explorer|Contestant|Partner)$/i.test(n)) write({ ...p0, name: n });
  }
  // and the best scores the games already kept
  if (!p0.migrated) {
    const p = read();
    p.best = p.best || {};
    const get = (k) => {
      try {
        return JSON.parse(localStorage.getItem(k) || "null");
      } catch {
        return null;
      }
    };
    const st = get("longshot.stats");
    const fmt = (n) => Number(n).toLocaleString("en-US");
    if (st && st.daily && st.daily.best) p.best.daily = { value: st.daily.best, label: `${fmt(st.daily.best)} pts` };
    if (st && st.unlimited && st.unlimited.best) p.best.maple = { value: st.unlimited.best, label: `${fmt(st.unlimited.best)} pts` };
    if (st && st.people && st.people.best) p.best.lifle = { value: st.people.best, label: `${fmt(st.people.best)} pts` };
    const wb = get("warpath.best");
    if (wb && wb.score != null) p.best.warpath = { value: wb.score, label: `${fmt(wb.score)} pts` };
    for (const g of ["cricketle", "footble"]) {
      const v = get(`${g}.bestVal`), l = get(`${g}.best`);
      if (v != null) p.best[g] = { value: v, label: l || String(v) };
    }
    p.migrated = true;
    write(p);
  }

  window.Profile = {
    GAMES,
    name: () => read().name || "",
    setName(n) {
      const p = read();
      const v = clean(n);
      if (v === (p.name || "")) return;
      p.name = v;
      write(p);
    },
    get: (g) => (read().best || {})[g] || null,
    played: (g) => (read().played || {})[g] || 0,
    all: () => read(),
    record(g, value, label) {
      const p = read();
      p.best = p.best || {};
      p.played = p.played || {};
      p.played[g] = (p.played[g] || 0) + 1;
      const prev = p.best[g];
      const isBest = value > 0 && (!prev || value > prev.value);
      if (isBest) p.best[g] = { value, label: label || String(value), at: Date.now() };
      write(p);
      return isBest;
    },
    onChange: (f) => subs.push(f),
  };
})();
