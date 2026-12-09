// Question bank helpers shared by every quiz (Crorepati, Cricketle, Footble, the map and people).
//
// Every question gets a short, stable id: a hash of its text. Ids don't move when questions are
// added, removed or reordered, so "have I asked this before?" is a single Set lookup, both when
// the bank is built (duplicates are dropped as they're added) and when a game draws its questions.
//
//   QB.hash(text)               -> "k3x9q1z"  (FNV-1a 32-bit of the normalised text, base 36)
//   QB.bank()                   -> { add(q, text) -> bool, has(id), size }  (O(1) duplicate check)
//   QB.seen(storageKey, cap)    -> { has(id), add(id), forget(pred), size, ids() }
//                                  remembers what this player has already been asked, in localStorage
(function (root) {
  "use strict";

  const norm = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  function hash(text) {
    const s = norm(text);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
  }

  // A set of question ids, so adding a question that's already there is caught instantly.
  function bank() {
    const ids = new Set();
    return {
      add(text) {
        const id = hash(text);
        if (ids.has(id)) return null;
        ids.add(id);
        return id;
      },
      has: (id) => ids.has(id),
      get size() {
        return ids.size;
      },
    };
  }

  // What this player has seen, newest last. A Set for lookups, trimmed to `cap` on save.
  function seen(key, cap = 3000) {
    let set;
    const load = () => {
      if (set) return set;
      try {
        set = new Set(JSON.parse(localStorage.getItem(key) || "[]"));
      } catch {
        set = new Set();
      }
      return set;
    };
    const save = () => {
      try {
        let list = [...set];
        if (list.length > cap) {
          list = list.slice(-cap);
          set = new Set(list);
        }
        localStorage.setItem(key, JSON.stringify(list));
      } catch {}
    };
    return {
      has: (id) => load().has(id),
      add(id) {
        const s = load();
        if (s.has(id)) s.delete(id); // move to the end: most recent
        s.add(id);
        save();
      },
      forget(pred) {
        const s = load();
        for (const id of [...s]) if (pred(id)) s.delete(id);
        save();
      },
      ids: () => [...load()],
      get size() {
        return load().size;
      },
    };
  }

  const QB = { hash, norm, bank, seen };
  root.QB = QB;
  if (typeof module !== "undefined") module.exports = QB;
})(typeof window !== "undefined" ? window : globalThis);
