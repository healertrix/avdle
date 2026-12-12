// Imposter: everyone gets the same secret word, except the imposter(s), whose card says
// "You're the imposter" (plus a hint word close to the secret, if hints are on: only the imposter gets
// the hint, never the word). Go round giving one-word clues, then vote.
// The end of a round just shows the word and who the imposter was.
// Two ways to play:
//   - one phone, passed round the group
//   - everyone on their own phone, in a room made from Play with friends (the room server picks the word
//     and the imposters and sends each phone only its own card; votes are cast on each phone)
(() => {
  "use strict";
  const root = document.getElementById("imposter");
  const WORDS = window.IMPOSTER_WORDS;
  const HINTS = window.IMPOSTER_HINTS || {};
  if (!root || !WORDS) return;
  const hintOf = (word, cat) => HINTS[word] || (WORDS[cat] ? WORDS[cat].label : "");
  const $ = (s) => root.querySelector(s);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem("imposter." + k);
        return v == null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem("imposter." + k, JSON.stringify(v));
      } catch {}
    },
  };
  const canOnline = /^https?:$/.test(location.protocol);
  const myName = () => (window.Profile && window.Profile.name()) || store.get("me", "");
  // a colour per name, for the avatars
  const HUES = ["#e8765f", "#5b8def", "#3fae6a", "#9b74e8", "#e0a33a", "#e05a8a", "#38a8b8", "#8a9a3a", "#c76b3a", "#6a7be0"];
  const hue = (s) => HUES[[...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];
  function avatar(name, cls) {
    const a = el("span", "im-av " + (cls || ""), [...String(name || "?").trim()][0]?.toUpperCase() || "?");
    a.style.setProperty("--c", hue(name));
    return a;
  }

  root.innerHTML = `
    <header class="im-top">
      <span class="im-brand"><i>🤫</i>Imposter</span>
      <span class="im-meta" data-meta></span>
      <button class="im-x" type="button" data-help aria-label="How to play">?</button>
      <button class="im-x" type="button" data-exit>✕ <span>Exit</span></button>
    </header>
    <main class="im-stage" data-stage></main>`;
  const stage = $("[data-stage]");
  const meta = (t) => ($("[data-meta]").textContent = t || "");
  const setStage = (...nodes) => {
    stage.replaceChildren(...nodes);
    stage.scrollTop = 0;
  };
  const button = (label, cls, fn) => {
    const b = el("button", "im-btn " + (cls || ""), label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  };
  const row = (...kids) => {
    const r = el("div", "im-row");
    r.append(...kids);
    return r;
  };
  let helpOpen = null;

  // ---------- shared settings: imposters, categories, hint, talk time ----------
  // imposters: 0 = auto (one, two from 6 players, three from 10)
  const SET = () => {
    const s = { imposters: 1, cats: ["indians", "bollywood", "food", "movies"], hint: true, time: 120, ...store.get("settings", {}) };
    if (!(s.imposters >= 1)) s.imposters = 1; // older saves had 0 = auto
    return s;
  };
  // the most imposters a group can have: fewer than half the players
  const maxImps = (players) => Math.max(1, Math.floor((players - 1) / 2));
  const needFor = (n) => 2 * n + 1;
  function seg(opts, value, onPick) {
    const r = el("div", "im-seg");
    for (const [v, label, note] of opts) {
      const b = el("button", v === value ? "on" : "");
      b.type = "button";
      b.append(el("b", null, label));
      if (note) b.append(el("small", null, note));
      b.addEventListener("click", () => v !== value && onPick(v));
      r.append(b);
    }
    return r;
  }
  function toastIm(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastIm.id);
    toastIm.id = setTimeout(() => t.classList.remove("show"), 2400);
  }
  function settingsUI(set, players, onChange) {
    const box = el("div", "im-settings");
    const max = Math.max(1, Math.min(3, Math.floor((players - 1) / 2)));

    // 1, 2, 3 or your own number; more imposters need more players (fewer than half can be imposters)
    const f1 = el("div", "im-field");
    // pick any number; with too few players the round deals as many as the group allows
    const pick = (v) => onChange({ ...set, imposters: v });
    f1.append(el("p", "im-label", "Imposters"), seg([1, 2, 3].map((n) => [n, String(n), n > max ? `${needFor(n)}+ players` : ""]), set.imposters, pick));
    const own = el("div", "im-own-time" + (set.imposters > 3 ? " on" : ""));
    const num = el("input", "im-input im-num");
    num.type = "number";
    num.min = 1;
    num.max = 10;
    num.inputMode = "numeric";
    num.placeholder = "#";
    num.setAttribute("aria-label", "Your own number of imposters");
    if (set.imposters > 3) num.value = set.imposters;
    num.addEventListener("change", () => {
      const v = Math.max(1, Math.min(10, Math.round(+num.value || 0)));
      if (v) pick(v);
    });
    own.append(el("small", null, set.imposters > 3 ? `Custom: ${set.imposters} imposters` : "Or your own number"), num);
    f1.append(own);
    if (set.imposters > max) f1.append(el("p", "im-warn", `${set.imposters} imposters need at least ${needFor(set.imposters)} players. With ${players}, ${max === 1 ? "1 imposter plays" : `${max} imposters play`} until more join.`));
    const f2 = el("div", "im-field");
    const chips = el("div", "im-chips");
    for (const [k, c] of Object.entries(WORDS)) {
      const on = set.cats.includes(k);
      const b = button(`${c.icon} ${c.label}`, "chip" + (on ? " on" : ""), () => {
        const next = on ? set.cats.filter((x) => x !== k) : [...set.cats, k];
        if (next.length) onChange({ ...set, cats: next });
      });
      b.setAttribute("aria-pressed", String(on));
      chips.append(b);
    }
    const all = button(set.cats.length === Object.keys(WORDS).length ? "Clear" : "All", "ghost small", () => onChange({ ...set, cats: set.cats.length === Object.keys(WORDS).length ? [set.cats[0]] : Object.keys(WORDS) }));
    const lab = el("p", "im-label");
    lab.append(`Categories · ${set.cats.length} of ${Object.keys(WORDS).length}`, all);
    f2.append(lab, chips);
    const f3 = el("div", "im-field");
    f3.append(el("p", "im-label", "Hint for the imposter"), seg([[true, "Hint word", "e.g. Cricket → Wicket"], [false, "No hint", "Harder for the imposter"]], set.hint, (v) => onChange({ ...set, hint: v })));
    box.append(f1, f2, f3);
    return box;
  }

  // talking time: presets, or your own minutes and seconds (one device and rooms)
  function talkField(set, onSet, redraw) {
    const tf = el("div", "im-field");
    const PRESETS = [0, 60, 120, 180, 300];
    tf.append(el("p", "im-label", "Talking time"), seg([[0, "No clock"], [60, "1 min"], [120, "2 min"], [180, "3 min"], [300, "5 min"]], set.time, (v) => (onSet((set = { ...set, time: v })), redraw())));
    // or any time you like, in minutes and seconds
    const own = el("div", "im-own-time");
    const mm = el("input", "im-input im-num");
    const ss = el("input", "im-input im-num");
    for (const [inp, max, label] of [[mm, 60, "Minutes"], [ss, 59, "Seconds"]]) {
      inp.type = "number";
      inp.min = 0;
      inp.max = max;
      inp.inputMode = "numeric";
      inp.setAttribute("aria-label", label);
    }
    const custom = !PRESETS.includes(set.time);
    mm.value = custom ? Math.floor(set.time / 60) : "";
    ss.value = custom ? set.time % 60 : "";
    mm.placeholder = "min";
    ss.placeholder = "sec";
    const apply = () => {
      const t = Math.max(0, Math.min(3600, Math.round(+mm.value || 0) * 60 + Math.max(0, Math.min(59, Math.round(+ss.value || 0)))));
      if (!t) return;
      onSet((set = { ...set, time: t }));
      tf.querySelectorAll(".im-seg button").forEach((b) => b.classList.remove("on"));
      own.classList.add("on");
      hint.textContent = `Custom: ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
    };
    mm.addEventListener("change", apply);
    ss.addEventListener("change", apply);
    const hint = el("small", null, custom ? `Custom: ${Math.floor(set.time / 60)}:${String(set.time % 60).padStart(2, "0")}` : "Or your own time");
    own.classList.toggle("on", custom);
    own.append(hint, mm, el("span", null, ":"), ss);
    tf.append(own);
    return tf;
  }

  // ---------- the first screen ----------
  function showStart() {
    stopClock();
    meta("");
    const card = el("div", "im-card im-start");
    const hero = el("div", "im-hero");
    hero.append(el("span", "im-hero-ico", "🤫"), el("h2", "im-h big", "Find the imposter"), el("p", "im-p", "Everyone gets the same secret word, except the imposter. Give clues, then vote out the one who's bluffing."));
    const a = el("button", "im-mode");
    a.type = "button";
    a.append(el("i", null, "📱"), el("b", null, "One phone"), el("small", null, "Pass it round the group. 3 to 15 players."));
    a.addEventListener("click", localSetup);
    const b = el("button", "im-mode");
    b.type = "button";
    b.append(el("i", null, "🌐"), el("b", null, "Play with friends"), el("small", null, canOnline ? "Everyone on their own phone: make a room and share the code." : "Needs the Avdle server."));
    b.disabled = !canOnline;
    b.addEventListener("click", () => {
      close();
      if (window.openFriends) window.openFriends("imposter");
    });
    const modes = el("div", "im-modes");
    modes.append(a, b);
    card.append(hero, modes);
    setStage(card);
  }

  // =====================================================================
  // One phone
  // =====================================================================
  let L = null; // { players, set, round, used }
  let R = null; // this round
  let clock = 0;
  const stopClock = () => clearInterval(clock);
  function localSetup() {
    stopClock();
    meta("One phone");
    const me = myName();
    const names = store.get("names", [me || "Player 1", "Player 2", "Player 3", "Player 4"]);
    let set = SET();
    const card = el("div", "im-card");
    const draw = () => {
      card.replaceChildren(el("h2", "im-h", "Who's playing?"), el("p", "im-p", "3 to 15 players, in the order you're sitting."));
      const list = el("ol", "im-names");
      names.forEach((n, i) => {
        const li = el("li");
        const inp = el("input", "im-input");
        inp.value = n;
        inp.maxLength = 16;
        inp.placeholder = `Player ${i + 1}`;
        inp.addEventListener("input", () => (names[i] = inp.value));
        const rm = button("✕", "ghost small", () => {
          if (names.length <= 3) return;
          names.splice(i, 1);
          draw();
        });
        rm.setAttribute("aria-label", "Remove player");
        rm.disabled = names.length <= 3;
        li.append(avatar(n || `Player ${i + 1}`), inp, rm);
        list.append(li);
      });
      const add = button("+ Add a player", "ghost", () => {
        if (names.length >= 15) return;
        names.push("");
        draw();
        card.querySelector(".im-names li:last-child input").focus();
      });
      add.disabled = names.length >= 15;
      card.append(list, add, settingsUI(set, names.length, (s) => ((set = s), draw())));
      const tf = talkField(set, (v) => (set = v), draw);
      card.append(
        tf,
        row(
          button("Back", "", showStart),
          button("Start", "primary", () => {
            const clean = names.map((n, i) => n.trim() || `Player ${i + 1}`);
            store.set("names", clean);
            store.set("settings", set);
            L = { players: clean, set, round: 0, used: new Set() };
            localRound();
          })
        )
      );
    };
    draw();
    setStage(card);
  }
  function localRound() {
    L.round++;
    const cat = L.set.cats[Math.floor(Math.random() * L.set.cats.length)];
    let pool = WORDS[cat].words.filter((w) => !L.used.has(w));
    if (!pool.length) pool = WORDS[cat].words;
    const word = pool[Math.floor(Math.random() * pool.length)];
    L.used.add(word);
    const n = Math.max(1, Math.min(L.set.imposters || 1, maxImps(L.players.length)));
    R = { cat, word, imp: new Set(shuffle(L.players.map((_, i) => i)).slice(0, n)), k: 0, starter: Math.floor(Math.random() * L.players.length) };
    meta(`Round ${L.round}`);
    passTo();
  }
  function passTo() {
    if (R.k >= L.players.length) return talk();
    const name = L.players[R.k];
    const card = el("div", "im-card im-pass");
    card.append(avatar(name, "big"), el("p", "im-eyebrow", `Card ${R.k + 1} of ${L.players.length}`), el("h2", "im-h big", `Pass the phone to ${name}`), el("p", "im-p", "Make sure nobody else can see the screen."));
    card.append(button(`I'm ${name}, show my card`, "primary big", () => localCard(name)));
    setStage(card);
  }
  // the card: the word, or "you're the imposter" with a hint word
  function cardFace(imposter, word, hint, n) {
    const f = el("div", "im-secret" + (imposter ? " imp" : ""));
    if (imposter) {
      f.append(el("span", "im-secret-ico", "🤫"), el("p", "im-word", "You're the imposter"));
      if (hint) {
        const h = el("p", "im-cat");
        h.append("Your hint: ", el("b", null, hint));
        f.append(h);
      } else f.append(el("p", "im-cat", "No hint this round"));
      f.append(el("p", "im-p", n > 1 ? `There are ${n} imposters. Blend in: listen first, then give a clue that fits.` : "Blend in: listen to the others, then give a clue that fits."));
    } else {
      f.append(el("p", "im-eyebrow", "The secret word"), el("p", "im-word", word), el("p", "im-p", "Give a clue that proves you know it, without making it easy for the imposter."));
    }
    return f;
  }
  function localCard(name) {
    const imp = R.imp.has(R.k);
    const card = el("div", "im-card im-reveal");
    card.append(el("p", "im-eyebrow center", name), cardFace(imp, R.word, imp && L.set.hint ? hintOf(R.word, R.cat) : null, R.imp.size));
    card.append(button("Hide and pass on", "big", () => {
      R.k++;
      passTo();
    }));
    setStage(card);
  }
  function talk() {
    const card = el("div", "im-card");
    const order = L.players.map((_, i) => L.players[(R.starter + i) % L.players.length]);
    card.append(el("p", "im-eyebrow", `Round ${L.round}`), el("h2", "im-h", `${order[0]} starts`), el("p", "im-p", "Go round in this order. Each person says one word about the secret word. Go round again if you like, then vote."));
    const ol = el("ol", "im-order");
    for (const n of order) {
      const li = el("li");
      li.append(avatar(n), el("span", null, n));
      ol.append(li);
    }
    card.append(ol);
    if (L.set.time) card.append(runClock(L.set.time));
    card.append(button("Vote", "primary big", localVote));
    setStage(card);
  }
  function runClock(sec) {
    const c = el("p", "im-clock");
    let left = sec;
    const tick = () => {
      c.textContent = left > 0 ? `⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "⏰ Time's up: vote!";
      c.classList.toggle("low", left <= 10);
      if (left-- <= 0) stopClock();
    };
    stopClock();
    tick();
    clock = setInterval(tick, 1000);
    return c;
  }
  // pick who you think it is
  function voteGrid(names, onPick, mark) {
    const grid = el("div", "im-vote");
    names.forEach(([id, n]) => {
      const b = el("button", "im-vote-card" + (mark && mark(id) ? " on" : ""));
      b.type = "button";
      b.append(avatar(n, "big"), el("b", null, n));
      b.addEventListener("click", () => onPick(id));
      grid.append(b);
    });
    return grid;
  }
  function localVote() {
    stopClock();
    const card = el("div", "im-card im-vote-card-wrap");
    card.append(el("p", "im-eyebrow center", "Decide together"), el("h2", "im-h big center", "Who's the imposter?"), el("p", "im-p center", "Talk it over, then tap the one you're voting out."));
    card.append(voteGrid(L.players.map((n, i) => [i, n]), (i) => localReveal(i)));
    setStage(card);
  }
  function revealCard({ word, hint, imposters, caught, voted, votes }) {
    const card = el("div", "im-card im-end");
    const verdict = voted == null ? "" : caught ? `${voted} was ${imposters.length > 1 ? "an" : "the"} imposter. Caught!` : `${voted} wasn't the imposter.`;
    if (verdict) card.append(el("p", "im-verdict " + (caught ? "good" : "bad"), verdict));
    const w = el("div", "im-end-word");
    w.append(el("p", "im-eyebrow", "The word was"), el("p", "im-word", word));
    if (hint) w.append(el("p", "im-p center small", `The imposter's hint: ${hint}`));
    const who = el("div", "im-end-imp");
    who.append(el("p", "im-eyebrow", imposters.length > 1 ? "The imposters" : "The imposter"));
    const list = el("div", "im-end-list");
    for (const n of imposters) {
      const x = el("span", "im-end-who");
      x.append(avatar(n, "big"), el("b", null, n));
      list.append(x);
    }
    who.append(list);
    card.append(w, who);
    if (votes && votes.length) {
      const v = el("p", "im-p center small", "Votes: " + votes.map((x) => `${x.name} ${x.n}`).join(" · "));
      card.append(v);
    }
    return card;
  }
  function localReveal(i) {
    const imposters = [...R.imp].map((k) => L.players[k]);
    const card = revealCard({ word: R.word, hint: L.set.hint ? hintOf(R.word, R.cat) : null, imposters, caught: R.imp.has(i), voted: L.players[i] });
    card.append(row(button("Change players", "", localSetup), button("Next round", "primary", localRound)));
    setStage(card);
  }

  // =====================================================================
  // Online: a room, each player on their own phone
  // =====================================================================
  const N = { ws: null, code: null, me: null, host: null, players: [], card: null, rev: null, creds: null, leaving: false, err: "", voted: null, look: false, starter: "" };
  const isHost = () => N.me != null && N.me === N.host;
  function onlineEntry(code) {
    stopClock();
    meta("Online");
    const card = el("div", "im-card");
    card.append(el("h2", "im-h", "Play on your own phones"), el("p", "im-p", "One person makes a room; everyone else joins with the code. Each phone shows its own card."));
    const nf = el("label", "im-field");
    const name = el("input", "im-input");
    name.maxLength = 16;
    name.placeholder = "Your name";
    name.value = myName();
    nf.append(el("p", "im-label", "Your name"), name);
    const err = el("p", "im-err", N.err || "");
    const getName = () => {
      const n = name.value.trim().slice(0, 16);
      if (!n) {
        err.textContent = "Type your name first.";
        name.focus();
        return null;
      }
      store.set("me", n);
      if (window.Profile) window.Profile.setName(n);
      return n;
    };
    const create = button("Create a room", "primary big", () => {
      const n = getName();
      if (!n) return;
      err.textContent = "Creating…";
      connect(() => send({ t: "create", kind: "party", game: "imposter", name: n }));
    });
    const jr = el("div", "im-join");
    const ci = el("input", "im-input im-code");
    ci.maxLength = 4;
    ci.placeholder = "CODE";
    ci.autocapitalize = "characters";
    ci.value = code || "";
    ci.addEventListener("input", () => (ci.value = ci.value.toUpperCase().replace(/[^A-Z]/g, "")));
    const join = button("Join", "", () => {
      const n = getName();
      if (!n) return;
      if (ci.value.length !== 4) return (err.textContent = "Room codes are 4 letters.");
      err.textContent = "Joining…";
      connect(() => send({ t: "join", code: ci.value, game: "imposter", name: n }));
    });
    ci.addEventListener("keydown", (e) => e.key === "Enter" && join.click());
    jr.append(ci, join);
    card.append(nf, create, el("p", "im-or", "or join one"), jr, err, button("Back", "ghost", showStart));
    N.err = "";
    setStage(card);
    if (code && name.value) join.click();
  }
  function connect(first) {
    if (N.ws) {
      try {
        N.ws.close();
      } catch {}
    }
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws-kbc`);
    N.ws = ws;
    N.leaving = false;
    ws.onopen = () => first && first();
    ws.onmessage = (e) => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      onMsg(m);
    };
    ws.onclose = () => {
      if (N.ws === ws) N.ws = null;
      if (!N.leaving && N.creds && !root.hidden) setTimeout(() => !N.ws && N.creds && connect(() => send({ t: "rejoin", code: N.creds.code, token: N.creds.token })), 1500);
    };
  }
  const send = (m) => N.ws && N.ws.readyState === 1 && N.ws.send(JSON.stringify(m));
  function onMsg(m) {
    if (m.t === "error") {
      const e = stage.querySelector(".im-err");
      if (e) e.textContent = m.msg;
      else N.err = m.msg;
      if (!N.code) N.creds = null;
      return;
    }
    if (m.t === "joined") {
      Object.assign(N, { code: m.code, me: m.id, host: m.host, players: m.players || [], creds: { code: m.code, token: m.token } });
      const ph = window.PartyHook;
      if (ph && ph.g === "imposter" && ph.onCode) ph.onCode(m.code);
      if (!(window.Party && window.Party.active())) history.replaceState(null, "", `${location.pathname}?imroom=${m.code}`);
      meta(`Room ${m.code}`);
      if (!N.card) lobby();
      return;
    }
    if (m.t === "players") {
      N.players = m.players || [];
      N.host = m.host;
      return paint();
    }
    if (m.t === "icard") {
      if (window.Party) window.Party.began("imposter");
      N.card = m.out ? null : m;
      // the talking clock, from the server (it may have been running a while if you rejoined)
      N.talkEnds = m.talk ? Date.now() + m.talk : 0;
      N.rev = m.revealed || null;
      N.voted = null;
      N.look = false;
      if (m.starter) N.starter = m.starter;
      return paint(true);
    }
    if (m.t === "ireveal") {
      N.rev = m;
      return paint(true);
    }
  }
  // which screen: lobby, my card / vote, or the reveal
  let view = "lobby";
  function paint(changed) {
    if (!N.code) return;
    if (N.rev) return (view = "reveal"), onlineReveal();
    if (N.card) {
      if (changed) view = "card";
      return view === "vote" ? onlineVote() : onlineCard();
    }
    lobby();
  }
  function playersList(showVoted) {
    const ul = el("ul", "im-plist");
    for (const p of N.players) {
      const li = el("li", p.online ? "" : "off");
      li.append(avatar(p.name), el("span", null, `${p.name}${p.id === N.me ? " (you)" : ""}`));
      const tag = p.id === N.host ? "host" : !p.online ? "away" : "";
      if (showVoted && p.inRound) li.append(el("em", p.voted ? "ok" : "", p.voted ? "voted ✓" : "thinking…"));
      else if (tag) li.append(el("em", null, tag));
      ul.append(li);
    }
    return ul;
  }
  let onlineSet = null;
  function lobby() {
    view = "lobby";
    const card = el("div", "im-card");
    const head = el("div", "im-room-head");
    const code = el("div", "im-room-code");
    code.append(el("small", null, "Room code"), el("b", null, N.code));
    const copy = button("Copy invite link", "small", async () => {
      const link = `${location.origin}${location.pathname}?imroom=${N.code}`;
      try {
        await navigator.clipboard.writeText(link);
        copy.textContent = "Copied ✓";
      } catch {
        copy.textContent = link;
      }
    });
    head.append(code, copy);
    card.append(head, el("p", "im-label", `Players · ${N.players.length}`), playersList(false));
    if (isHost()) {
      onlineSet = onlineSet || SET();
      card.append(settingsUI(onlineSet, Math.max(3, N.players.length), (s) => ((onlineSet = s), store.set("settings", { ...store.get("settings", {}), ...s }), lobby())));
      card.append(talkField(onlineSet, (s) => ((onlineSet = s), store.set("settings", { ...store.get("settings", {}), time: s.time })), lobby));
      const n = N.players.filter((p) => p.online).length;
      const deal = () => send({ t: "istart", cats: onlineSet.cats, imposters: onlineSet.imposters, hint: onlineSet.hint, time: onlineSet.time || 0 });
      const go = button(n < 3 ? `Waiting for players (${n}/3)` : `Deal the cards · ${n} players`, "primary big", deal);
      go.disabled = n < 3;
      card.append(go);
      // in a friends room the cards are dealt once everyone is here
      if (window.Party && n >= 3) window.Party.autoStart("imposter", n, deal, 3);
    } else card.append(el("p", "im-wait", "Waiting for the host to deal the cards…"));
    card.append(el("p", "im-err"), button("Leave room", "ghost", leave));
    setStage(card);
  }
  function onlineCard() {
    const c = N.card;
    const card = el("div", "im-card im-reveal");
    card.append(el("p", "im-eyebrow center", `Round ${c.round} · keep your screen to yourself`));
    if (!N.look) {
      const cover = el("button", "im-cover");
      cover.type = "button";
      cover.append(el("span", "im-cover-ico", "👁"), el("b", null, "Tap to see your card"));
      cover.addEventListener("click", () => ((N.look = true), onlineCard()));
      card.append(cover);
    } else {
      const face = cardFace(c.imposter, c.word, c.hint, c.n);
      face.addEventListener("click", () => ((N.look = false), onlineCard()));
      card.append(face, el("p", "im-p center small", "Tap the card to hide it."));
    }
    if (N.starter) card.append(el("p", "im-p center", `${N.starter} gives the first clue. Go round, one word each.`));
    if (N.talkEnds) card.append(onlineClock());
    card.append(button("Ready to vote", "primary big", () => ((view = "vote"), onlineVote())));
    setStage(card);
  }
  // the room's talking clock: the same on every phone
  function onlineClock() {
    const c = el("p", "im-clock");
    const tick = () => {
      if (!c.isConnected && clock) return;
      const left = Math.max(0, Math.ceil((N.talkEnds - Date.now()) / 1000));
      c.textContent = left > 0 ? `⏱ ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "⏰ Time's up: vote!";
      c.classList.toggle("low", left <= 10);
      if (!left) stopClock();
    };
    stopClock();
    tick();
    clock = setInterval(tick, 1000);
    return c;
  }
  function onlineVote() {
    const card = el("div", "im-card");
    card.append(el("p", "im-eyebrow center", "Everyone votes on their own phone"), el("h2", "im-h big center", "Who's the imposter?"));
    if (N.talkEnds) card.append(onlineClock());
    const others = N.players.filter((p) => p.inRound && p.id !== N.me).map((p) => [p.id, p.name]);
    card.append(
      voteGrid(others, (id) => {
        N.voted = id;
        send({ t: "ivote", id });
        onlineVote();
      }, (id) => id === N.voted)
    );
    card.append(el("p", "im-p center small", N.voted != null ? "Vote sent. You can change it until everyone has voted." : "Tap someone to vote them out."));
    card.append(playersList(true));
    const r = row(button("See my card", "", () => ((view = "card"), onlineCard())));
    if (isHost()) r.append(button("Reveal now", "primary", () => send({ t: "ireveal" })));
    card.append(r);
    setStage(card);
  }
  function onlineReveal() {
    const v = N.rev;
    const top = v.votes && v.votes[0];
    const tie = v.votes && v.votes[1] && v.votes[1].n === top.n;
    const voted = top && !tie ? top.name : null;
    const caught = voted != null && v.imposters.some((x) => x.id === top.id);
    const card = revealCard({ word: v.word, hint: v.hint, imposters: v.imposters.map((x) => x.name), caught, voted, votes: v.votes });
    if (tie) card.prepend(el("p", "im-verdict", "A tie: nobody was voted out."));
    const inRoom = window.Party && window.Party.inRoom("imposter");
    if (isHost()) card.append(row(button("Back to the room", "", () => (inRoom ? window.Party.back() : ((N.card = null), (N.rev = null), lobby()))), button("Next round", "primary", () => send({ t: "istart", cats: (onlineSet || SET()).cats, imposters: (onlineSet || SET()).imposters, hint: (onlineSet || SET()).hint, time: (onlineSet || SET()).time || 0 }))));
    else card.append(el("p", "im-wait", "The host deals the next round."), ...(inRoom ? [button("Back to the room", "ghost", () => window.Party.back())] : []));
    setStage(card);
  }
  function leave() {
    N.leaving = true;
    send({ t: "leave" });
    try {
      N.ws && N.ws.close();
    } catch {}
    Object.assign(N, { ws: null, code: null, me: null, host: null, players: [], card: null, rev: null, creds: null });
    history.replaceState(null, "", location.pathname);
    showStart();
  }

  // ---------- help, open, close ----------
  function waiting(text) {
    const c = el("div", "im-card");
    c.append(el("p", "im-wait", text), el("p", "im-err"));
    return c;
  }
  function help() {
    if (helpOpen) return helpOpen();
    const prev = [...stage.childNodes];
    const card = el("div", "im-card");
    card.append(el("h2", "im-h", "How to play"));
    const ul = el("ol", "im-rules");
    [
      "Everyone gets the same secret word, except the imposter, whose card says \"You're the imposter\" (with a hint word close to the secret, if hints are on).",
      "Look at your card without letting anyone see it.",
      "Go round the circle: each person says one word or a short clue about the secret word.",
      "The imposter doesn't know the word, so they bluff from what they hear.",
      "Vote for who you think the imposter is. Then the word and the imposter are revealed.",
    ].forEach((t) => ul.append(el("li", null, t)));
    const close = () => {
      helpOpen = null;
      setStage(...prev);
    };
    helpOpen = close;
    card.append(ul, button("Got it", "primary", close));
    setStage(card);
  }
  $("[data-help]").addEventListener("click", help);
  function open(opts = {}) {
    root.hidden = false;
    document.body.classList.add("im-open");
    helpOpen = null;
    if (N.code) return paint(true);
    if (opts.create) {
      onlineSet = { ...SET(), ...(opts.settings || {}) };
      meta("Online");
      setStage(waiting("Making the room…"));
      return connect(() => send({ t: "create", kind: "party", game: "imposter", name: myName() || "Player" }));
    }
    if (opts.room && opts.auto && myName()) {
      meta("Online");
      setStage(waiting("Joining the room…"));
      return connect(() => send({ t: "join", code: opts.room, game: "imposter", name: myName() }));
    }
    if (opts.room) return onlineEntry(opts.room);
    showStart();
  }
  function close() {
    stopClock();
    if (N.code) leave();
    L = R = null;
    root.hidden = true;
    document.body.classList.remove("im-open");
  }
  $("[data-exit]").addEventListener("click", close);
  document.addEventListener("keydown", (e) => !root.hidden && e.key === "Escape" && close());
  for (const b of document.querySelectorAll("[data-imposter]"))
    b.addEventListener("click", () => {
      b.closest("dialog")?.close();
      open();
    });
  // invite links: ?imroom=CODE
  const inv = new URLSearchParams(location.search).get("imroom");
  if (inv && canOnline) setTimeout(() => open({ room: inv.toUpperCase().slice(0, 4) }), 200);
  window.Imposter = { open, close };
})();
