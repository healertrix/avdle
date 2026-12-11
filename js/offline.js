// Get the app: one button (top bar, or the menu) that installs Avdle as its own app on a computer
// or phone and saves every page, script, question bank and sound on the device, so every solo
// game works without internet. The service worker (sw.js) does the saving; js/native.js the installing.
(function () {
  "use strict";
  const $ = (s) => document.getElementById(s);
  const getBtn = $("getAppBtn"), dlg = $("appDlg");
  const btn = $("offlineBtn"), note = $("offlineNote"), bar = $("offlineBar");
  const instBtn = $("installBtn"), instNote = $("installNote");
  if (!getBtn || !dlg || !btn) return;
  const canSave = "serviceWorker" in navigator && !!window.caches && location.protocol !== "file:";

  // ---- step 1: install ----
  const INSTALL_TEXT = {
    installed: "Installed. Open Avdle from your home screen or apps.",
    ready: "Adds Avdle to your home screen or desktop, in its own window.",
    ios: "In Safari: tap Share, then Add to Home Screen.",
    menu: "Use your browser's menu: Install app, or Add to Home screen.",
  };
  const paintInstall = () => {
    const st = window.AvdleInstall ? window.AvdleInstall.state() : "menu";
    instNote.textContent = INSTALL_TEXT[st];
    $("appInstall").classList.toggle("done", st === "installed");
    instBtn.hidden = st === "installed" || st === "menu";
    instBtn.textContent = st === "ios" ? "Show me" : "Install";
  };
  instBtn.addEventListener("click", () => window.AvdleInstall && window.AvdleInstall.prompt());

  // ---- step 2: download everything ----
  let state = "off";
  const OFF_TEXT = "Every game, question and sound (about 6 MB). Rooms and photos still need the internet.";
  const show = (s, text, frac) => {
    state = s;
    btn.disabled = s === "busy" || !canSave;
    btn.textContent = s === "ready" ? "Remove" : s === "busy" ? "Saving…" : s === "failed" ? "Try again" : "Download";
    note.textContent = text;
    bar.style.width = `${Math.round((frac != null ? frac : s === "ready" ? 1 : 0) * 100)}%`;
    bar.parentElement.hidden = s !== "busy";
    $("appOffline").classList.toggle("done", s === "ready");
    getBtn.classList.toggle("saved", s === "ready");
  };
  if (!canSave) show("off", "This browser can't save Avdle for offline play.");
  else show("off", OFF_TEXT);

  // every file the page loads, read from the page itself so new files are never missed
  const files = () => {
    const list = ["/"];
    document.querySelectorAll("script[src], link[rel=stylesheet][href], link[data-offline][href]").forEach((el) => {
      const u = new URL(el.getAttribute("src") || el.getAttribute("href"), location.href);
      if (u.origin === location.origin) list.push(u.pathname + u.search);
    });
    // files a game loads on demand (Crorepati's sound clips), the app icons and manifest
    for (const p of window.OFFLINE_EXTRA || []) list.push(new URL(p, location.href).pathname);
    list.push("/manifest.webmanifest");
    document.querySelectorAll("link[rel=apple-touch-icon][href]").forEach((el) => list.push(new URL(el.getAttribute("href"), location.href).pathname));
    return [...new Set(list)];
  };

  let send = () => Promise.resolve();
  if (canSave) {
    const ready = navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.ready);
    send = (msg) => ready.then((reg) => reg.active && reg.active.postMessage(msg));
    navigator.serviceWorker.addEventListener("message", (e) => {
      const m = e.data || {};
      if (m.type === "progress") show("busy", `Saving ${m.done} of ${m.total} files…`, m.total ? m.done / m.total : 0);
      else if (m.type === "ready") show("ready", "Saved. Every solo game works without internet.");
      else if (m.type === "failed") show("failed", `${m.failed} file(s) didn't download. Check your connection and try again.`);
      else if (m.type === "removed" || m.type === "off") show("off", OFF_TEXT);
    });
    send({ type: "status" });
  }
  const download = () => {
    if (!canSave || state === "busy" || state === "ready") return;
    show("busy", "Starting download…", 0);
    send({ type: "download", urls: files() });
  };
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    if (state === "ready") send({ type: "remove" });
    else download();
  });

  // ---- the one button: ask first, then install (if the browser offers it) and download ----
  // Why it can't: installing and saving need the page served from its web address over https
  // (or localhost); a page opened as a file, or over plain http on another address, can't do either.
  const blocker = () =>
    location.protocol === "file:"
      ? "This page was opened as a file, so it can't be installed or saved. Open Avdle from its web address (or run npm start and open http://localhost:8787)."
      : !window.isSecureContext
      ? "This page isn't on https, so the browser won't install or save it. Open Avdle from its https address or from localhost."
      : !canSave
      ? "This browser can't save sites for offline play. Try Chrome, Edge or Safari."
      : "";
  const askView = (ask) => {
    $("appAsk").hidden = !ask;
    $("appSteps").hidden = ask;
    $("appDone").hidden = ask;
  };
  getBtn.addEventListener("click", () => {
    paintInstall();
    const why = blocker();
    const warn = $("appWarn");
    warn.hidden = !why;
    warn.textContent = why;
    $("appGo").disabled = !!why;
    // already done: just show where things stand
    askView(!(state === "ready" || state === "busy"));
    dlg.showModal();
  });
  $("appGo").addEventListener("click", () => {
    askView(false);
    // the browser's install prompt has to come from this tap
    if (window.AvdleInstall && window.AvdleInstall.state() === "ready") window.AvdleInstall.prompt();
    download();
  });
  if (window.AvdleInstall) window.AvdleInstall.onChange(paintInstall);
  else document.addEventListener("DOMContentLoaded", () => window.AvdleInstall && window.AvdleInstall.onChange(paintInstall));
})();
