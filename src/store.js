// How the ledger's entries are saved (Version 2).
//
// People use this app with their entries stored in their own browser, so a
// save must never lose anything that is already there. Version 1 wrote the
// whole list it held in memory on every save, which could lose entries two ways:
//   - two tabs open: each holds its own list, and the second tab's save
//     wrote over the entry the first tab had just added;
//   - a stored list that could not be read at start (damaged, or the storage
//     failed for a moment) left the app empty, and the first entry added
//     replaced everything stored.
// Now every save reads what is stored, applies just the one change (add,
// edit, delete) to it, and writes that. If what is stored cannot be read as
// a list of entries, nothing is written at all.
//
// Plain functions, no React: `npm test` runs them (tests/store.test.mjs).

export const TX_KEY = "ledger_transactions_v1";
export const LANG_KEY = "ledger_lang_v1";
// A copy of the entries exactly as Version 1 left them, written once, the first
// time Version 2 opens. Never written again and never read by the app.
export const BACKUP_KEY = "ledger_transactions_v1_backup_before_v2";
// Demo mode (open the app with ?demo): fake entries under keys of their own,
// so trying things out never reads or writes anyone's real entries.
export const DEMO_TX_KEY = "ledger_demo_transactions";
export const DEMO_LANG_KEY = "ledger_demo_lang";

export class UnreadableError extends Error {}

// Stored text -> list of entries. Throws UnreadableError rather than guess.
export function parseList(raw) {
  let list;
  try { list = JSON.parse(raw); } catch { throw new UnreadableError("stored entries are not valid JSON"); }
  if (!Array.isArray(list)) throw new UnreadableError("stored entries are not a list");
  return list;
}

// One change, applied to a list. Returns a new list; the old one is untouched.
//   { kind: "add", entries: [...] }            appended at the end
//   { kind: "edit", id, fields: {...} }       only that entry changes (if it is still there)
//   { kind: "delete", id }                     only that entry goes
export function applyChange(list, change) {
  switch (change.kind) {
    case "add": {
      const have = new Set(list.map((t) => t.id));
      return [...list, ...change.entries.filter((t) => !have.has(t.id))];
    }
    case "edit":
      return list.map((t) => (t.id === change.id ? { ...t, ...change.fields, id: t.id } : t));
    case "delete":
      return list.filter((t) => t.id !== change.id);
    default:
      throw new Error(`unknown change: ${change.kind}`);
  }
}

// Read what is stored, apply the change, write it. `storage` is the app's
// storage ({ get, set }); `get` throws when the key is missing.
//   - stored and readable: the change is applied to the stored list (so other
//     tabs' entries are kept);
//   - stored but not readable: nothing is written, UnreadableError is thrown;
//   - nothing stored (or the read failed): the change is applied to `fallback`,
//     the list this tab loaded, which is what Version 1 did.
// Returns the list as written.
export async function saveChange(storage, change, fallback, key = TX_KEY) {
  let raw = null;
  try {
    const res = await storage.get(key, false);
    raw = res && typeof res.value === "string" ? res.value : null;
  } catch {
    raw = null;
  }
  const base = raw === null ? fallback : parseList(raw);
  const next = applyChange(base, change);
  await storage.set(key, JSON.stringify(next), false);
  return next;
}

// Once: keep a copy of what Version 1 stored. Only ever adds a key.
export async function backupOnce(storage) {
  try {
    await storage.get(BACKUP_KEY, false);
    return false; // already kept
  } catch {
    // no backup yet
  }
  let raw;
  try {
    const res = await storage.get(TX_KEY, false);
    raw = res && typeof res.value === "string" ? res.value : null;
  } catch {
    return false; // nothing stored, nothing to keep
  }
  if (raw === null) return false;
  try {
    await storage.set(BACKUP_KEY, raw, false);
    return true;
  } catch {
    return false; // full storage: the app still works, just without the copy
  }
}

// Entries from an import that are not already in the ledger (same day, type,
// category, amount and note). Repeats inside the file itself are kept.
export function newFromImport(existing, imported) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const sig = (t) => `${t.date}|${t.type}|${t.categoryId}|${r2(t.amount)}|${t.note || ""}`;
  const have = {};
  for (const t of existing) have[sig(t)] = (have[sig(t)] || 0) + 1;
  return imported.filter((t) => {
    const k = sig(t);
    if (have[k]) { have[k]--; return false; }
    return true;
  });
}
