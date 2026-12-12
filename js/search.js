// Search: one box that finds any game, setting or action ("ludo", "download", "mute", "join").
// Picking a result takes you to it and lights it up: a game's card on home, the Get the app button,
// a row in Settings. On phones it stands in for the ☰ menu. Open it with the 🔍 button or the / key.
(() => {
  "use strict";
  const dlg = document.getElementById("searchDlg");
  const input = document.getElementById("searchInput");
  const list = document.getElementById("searchList");
  if (!dlg || !input || !list) return;
  const $ = (s) => document.querySelector(s);
  const UI = () => window.AvdleUI || {};
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  // light something up where it is
  function spotlight(node, focus) {
    if (!node) return;
    node.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    node.classList.remove("found");
    void node.offsetWidth;
    node.classList.add("found");
    setTimeout(() => node.classList.remove("found"), 2600);
    if (focus) setTimeout(() => focus.focus({ preventScroll: true }), 350);
  }
  // a card on home
  const card = (sel, focusSel) => async () => {
    if (!UI().onHome || !UI().onHome()) await UI().home();
    const n = $(sel);
    spotlight(n, focusSel ? $(focusSel) : null);
  };
  // something in Settings
  const setting = (sel, surprise) => () => {
    UI().settings && UI().settings(surprise);
    setTimeout(() => spotlight($(sel)), 120);
  };
  // a button in the top bar (shown on home)
  const topBtn = (sel) => async () => {
    if (!UI().onHome || !UI().onHome()) await UI().home();
    spotlight($(sel));
  };

  const ITEMS = [
    ["◎", "Today's Avdle", "Daily · 5 countries, 3 people, 3 dates", "daily today puzzle", card("#playDaily")],
    ["🔑", "Join a room", "Type the code a friend sent", "join code room friend party enter", card("#joinTile", "#joinTileCode")],
    ["⚑", "Play with friends", "Make a room for any game", "friends multiplayer room create party host online", card("#playFriends")],
    ["🍁", "Maple", "Pin the country", "maple map country countries geography pin", card("#playMaple")],
    ["★", "Lifle", "Who lived here?", "lifle people famous person born died", card("#playPeople")],
    ["⚔", "Warpath", "Guess the year", "warpath dates year history war empire", card("#playWarpath")],
    ["₹", "Crorepati", "KBC-style quiz", "crorepati kbc quiz crore money amitabh", card("#playKbc")],
    ["🏏", "Cricketle", "Cricket trivia", "cricketle cricket ipl trivia", card("#playCricketle")],
    ["⚽", "Footble", "Football trivia", "footble football soccer trivia", card("#playFootble")],
    ["🤫", "Imposter", "Party game · 3 or more", "imposter spy word party bluff", card(".gt-imposter")],
    ["🅱", "Bingo", "Party game · everyone gets a card", "bingo tambola housie numbers party", card(".gt-bingo")],
    ["🎲", "Ludo", "Board game · up to 4", "ludo dice board party", card(".gt-ludo")],
    ["🎲", "Surprise me", "One random question from any game", "surprise random dice", card("#playSurprise")],
    ["⤓", "Get the app", "Install it and download every game to play offline", "download install app offline save pwa", topBtn("#getAppBtn")],
    ["🔇", "Mute all games", "Settings · sound", "mute sound audio volume quiet silent music", setting("#setMute")],
    ["⚙", "Surprise me games", "Settings · choose the games", "surprise settings random games choose", setting("#setSurprise", true)],
    ["⚙", "Settings", "Sound and Surprise me", "settings preferences options", () => UI().settings && UI().settings()],
    ["◐", "Light or dark", "Switch the theme", "theme dark light mode night", topBtn("#themeBtn")],
    ["☺", "Your profile", "Username and your best scores", "profile name username account stats best scores", () => UI().profile && UI().profile()],
    ["?", "How to play", "The rules of this screen", "help how to play rules", () => UI().help && UI().help()],
  ];
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  function results(q) {
    const t = norm(q.trim());
    if (!t) return ITEMS;
    const words = t.split(/\s+/);
    return ITEMS.map((it) => {
      const name = norm(it[1]);
      const hay = `${name} ${norm(it[2])} ${it[3]}`;
      if (!words.every((w) => hay.includes(w))) return null;
      const score = (name.startsWith(t) ? 3 : 0) + (name.includes(t) ? 2 : 0) + (it[3].split(" ").some((k) => k.startsWith(words[0])) ? 1 : 0);
      return [score, it];
    })
      .filter(Boolean)
      .sort((a, b) => b[0] - a[0])
      .map((x) => x[1]);
  }
  let shown = [], sel = 0;
  function draw() {
    shown = results(input.value);
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    list.replaceChildren();
    if (!shown.length) {
      list.append(el("li", "search-none", "Nothing by that name. Try a game, \"download\" or \"mute\"."));
      return;
    }
    shown.forEach((it, k) => {
      const li = el("li", "search-item" + (k === sel ? " on" : ""));
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(k === sel));
      li.append(el("i", null, it[0]));
      const t = el("span");
      t.append(el("b", null, it[1]), el("small", null, it[2]));
      li.append(t);
      li.addEventListener("click", () => go(k));
      li.addEventListener("mousemove", () => {
        if (sel !== k) {
          sel = k;
          paintSel();
        }
      });
      list.append(li);
    });
  }
  function paintSel() {
    [...list.children].forEach((li, k) => {
      li.classList.toggle("on", k === sel);
      li.setAttribute("aria-selected", String(k === sel));
    });
    const on = list.children[sel];
    if (on) on.scrollIntoView({ block: "nearest" });
  }
  function go(k) {
    const it = shown[k];
    if (!it) return;
    dlg.close();
    setTimeout(() => it[4](), 60);
  }
  function open() {
    document.querySelector("dialog[open]:not(#searchDlg)")?.close();
    input.value = "";
    sel = 0;
    draw();
    dlg.showModal();
    setTimeout(() => input.focus(), 30);
  }
  input.addEventListener("input", () => {
    sel = 0;
    draw();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % Math.max(1, shown.length);
      paintSel();
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(sel);
    }
  });
  document.getElementById("searchClose").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => e.target === dlg && dlg.close());
  document.getElementById("searchBtn").addEventListener("click", open);
  document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector("dialog[open]") || document.body.matches(".im-open, .lu-open, .bg-open")) return;
    e.preventDefault();
    open();
  });
  window.Search = { open };
})();
