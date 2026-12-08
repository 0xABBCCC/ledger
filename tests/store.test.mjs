// What Version 2 does to entries people already have stored. Run: npm test
//
// The test entries below are in the exact form Version 1 stored them
// (localStorage "ledger_transactions_v1": a JSON list of
// { id, date, type, categoryId, amount, note }). The one rule every test
// holds: entries already stored come out exactly as they went in; only the
// change asked for is made.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TX_KEY, LANG_KEY, BACKUP_KEY, UnreadableError,
  applyChange, saveChange, backupOnce, newFromImport,
} from "../src/store.js";

// Storage like the app's: get throws when a key is missing (as its
// localStorage fallback does).
function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    async get(key) {
      if (!(key in data)) throw new Error(`key not found: ${key}`);
      return { key, value: data[key] };
    },
    async set(key, value) { data[key] = value; return { key, value }; },
  };
}

// Test entries as Version 1 wrote them (ids from crypto.randomUUID), with
// cents, Greek notes, the same amount twice on one day, and an entry with a
// field Version 2 does not know about (it must be kept, not dropped).
const V1_ENTRIES = [
  { id: "3f1c2a9e-0001-4b7a-9c1e-aa0000000001", date: "2026-10-01", type: "income", categoryId: "salary", amount: 1234.56, note: "October pay" },
  { id: "3f1c2a9e-0002-4b7a-9c1e-aa0000000002", date: "2026-10-03", type: "expense", categoryId: "food", amount: 12.1, note: "εβδομαδιαία ψώνια" },
  { id: "3f1c2a9e-0003-4b7a-9c1e-aa0000000003", date: "2026-11-20", type: "expense", categoryId: "fun", amount: 0.3, note: "" },
  { id: "3f1c2a9e-0004-4b7a-9c1e-aa0000000004", date: "2026-11-20", type: "income", categoryId: "other_inc", amount: 0.1, note: "" },
  { id: "3f1c2a9e-0005-4b7a-9c1e-aa0000000005", date: "2026-12-05", type: "expense", categoryId: "transport", amount: 2.4, note: "bus" },
  { id: "3f1c2a9e-0006-4b7a-9c1e-aa0000000006", date: "2026-12-05", type: "expense", categoryId: "transport", amount: 2.4, note: "bus" },
  { id: "3f1c2a9e-0007-4b7a-9c1e-aa0000000007", date: "2026-12-31", type: "expense", categoryId: "rent", amount: 650, note: "Rent", extra: "kept" },
];
const V1_RAW = JSON.stringify(V1_ENTRIES);
const entry = (id, date, amount, note = "") => ({ id, date, type: "expense", categoryId: "food", amount, note });
const stored = (s) => JSON.parse(s.data[TX_KEY]);

test("opening Version 2 keeps a copy of the stored entries, once, and changes nothing", async () => {
  const s = memoryStorage({ [TX_KEY]: V1_RAW, [LANG_KEY]: '"el"' });
  assert.equal(await backupOnce(s), true);
  assert.equal(s.data[BACKUP_KEY], V1_RAW);
  assert.equal(s.data[TX_KEY], V1_RAW, "the entries themselves are untouched");
  assert.equal(s.data[LANG_KEY], '"el"');

  // Later opens never write the copy again, even after the list has changed.
  await saveChange(s, { kind: "add", entries: [entry("new-1", "2026-12-08", 5)] }, V1_ENTRIES);
  assert.equal(await backupOnce(s), false);
  assert.equal(s.data[BACKUP_KEY], V1_RAW);
});

test("no stored entries: no copy is made and nothing is written", async () => {
  const s = memoryStorage();
  assert.equal(await backupOnce(s), false);
  assert.deepEqual(Object.keys(s.data), []);
});

test("adding an entry keeps every stored entry exactly, in order, and appends one", async () => {
  const s = memoryStorage({ [TX_KEY]: V1_RAW });
  const added = entry("new-1", "2026-12-08", 9.99, "lunch");
  await saveChange(s, { kind: "add", entries: [added] }, V1_ENTRIES);
  const after = stored(s);
  assert.equal(after.length, V1_ENTRIES.length + 1);
  assert.deepEqual(after.slice(0, V1_ENTRIES.length), V1_ENTRIES);
  assert.deepEqual(after.at(-1), added);
  assert.equal(after[6].extra, "kept", "a field Version 2 does not know is kept");
});

test("two tabs open: an entry added in one is not lost when the other saves", async () => {
  const s = memoryStorage({ [TX_KEY]: V1_RAW });
  const tabA = [...V1_ENTRIES], tabB = [...V1_ENTRIES]; // both loaded the same list
  await saveChange(s, { kind: "add", entries: [entry("from-A", "2026-12-08", 1)] }, tabA);
  // Tab B never saw A's entry; Version 1 would have written B's list over it.
  await saveChange(s, { kind: "add", entries: [entry("from-B", "2026-12-08", 2)] }, tabB);
  await saveChange(s, { kind: "edit", id: V1_ENTRIES[1].id, fields: { amount: 13 } }, tabB);
  await saveChange(s, { kind: "delete", id: V1_ENTRIES[2].id }, tabB);
  const ids = stored(s).map((t) => t.id);
  assert.ok(ids.includes("from-A"), "tab A's entry survived tab B's saves");
  assert.ok(ids.includes("from-B"));
});

test("editing changes only that entry and only the fields given", async () => {
  const s = memoryStorage({ [TX_KEY]: V1_RAW });
  const target = V1_ENTRIES[4];
  await saveChange(s, { kind: "edit", id: target.id, fields: { amount: 3, note: "taxi" } }, V1_ENTRIES);
  const after = stored(s);
  assert.equal(after.length, V1_ENTRIES.length);
  for (let i = 0; i < after.length; i++) {
    if (i === 4) assert.deepEqual(after[i], { ...target, amount: 3, note: "taxi" });
    else assert.deepEqual(after[i], V1_ENTRIES[i]);
  }
  // An edit cannot change an entry's id (and so cannot overwrite another).
  assert.equal(applyChange(V1_ENTRIES, { kind: "edit", id: target.id, fields: { id: V1_ENTRIES[0].id } })[4].id, target.id);
});

test("an edit of an entry another tab deleted adds nothing back and removes nothing", async () => {
  const s = memoryStorage({ [TX_KEY]: JSON.stringify(V1_ENTRIES.slice(1)) });
  await saveChange(s, { kind: "edit", id: V1_ENTRIES[0].id, fields: { amount: 1 } }, V1_ENTRIES);
  assert.deepEqual(stored(s), V1_ENTRIES.slice(1));
});

test("deleting removes that one entry only, even of two that look the same", async () => {
  const s = memoryStorage({ [TX_KEY]: V1_RAW });
  await saveChange(s, { kind: "delete", id: V1_ENTRIES[5].id }, V1_ENTRIES);
  assert.deepEqual(stored(s), V1_ENTRIES.filter((_, i) => i !== 5));
});

test("an add never doubles an entry already stored", async () => {
  const s = memoryStorage({ [TX_KEY]: V1_RAW });
  await saveChange(s, { kind: "add", entries: [V1_ENTRIES[0]] }, V1_ENTRIES);
  assert.equal(s.data[TX_KEY], V1_RAW);
});

test("stored entries that cannot be read are never written over", async () => {
  for (const bad of ['[{"id":"x", "date": "2026-1', '{"not":"a list"}', "null"]) {
    const s = memoryStorage({ [TX_KEY]: bad });
    await assert.rejects(
      saveChange(s, { kind: "add", entries: [entry("n", "2026-12-08", 1)] }, []),
      UnreadableError,
    );
    assert.equal(s.data[TX_KEY], bad, `left exactly as it was: ${bad}`);
  }
});

test("nothing stored yet: the first entry is saved", async () => {
  const s = memoryStorage();
  await saveChange(s, { kind: "add", entries: [entry("first", "2026-12-08", 4)] }, []);
  assert.deepEqual(stored(s).map((t) => t.id), ["first"]);
});

test("importing a file that holds entries already in the ledger adds only the new ones", () => {
  const exported = V1_ENTRIES.map((t, i) => ({ ...t, id: `imported-${i}` })); // import gives new ids
  assert.deepEqual(newFromImport(V1_ENTRIES, exported), []);
  const more = [...exported, entry("imported-new", "2026-12-08", 7, "new")];
  assert.deepEqual(newFromImport(V1_ENTRIES, more).map((t) => t.id), ["imported-new"]);
  // The two identical bus fares: one in the ledger and two in the file -> one is new.
  const twoFares = [V1_ENTRIES[4], V1_ENTRIES[5]].map((t, i) => ({ ...t, id: `f${i}` }));
  assert.equal(newFromImport([V1_ENTRIES[4]], twoFares).length, 1);
});

test("a big ledger (2,000 test entries over 2025 and 2026) comes through an add unchanged", async () => {
  const big = [];
  for (let i = 0; i < 2000; i++) {
    const y = 2025 + (i % 2), m = 1 + (i % 12), d = 1 + (i % 28);
    big.push({
      id: `big-${i}`, date: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      type: i % 9 === 0 ? "income" : "expense", categoryId: i % 9 === 0 ? "salary" : "food",
      amount: Math.round((1 + (i * 37) % 5000) * 1.01) / 100, note: i % 3 ? "" : `note ${i}`,
    });
  }
  const raw = JSON.stringify(big);
  const s = memoryStorage({ [TX_KEY]: raw });
  await backupOnce(s);
  await saveChange(s, { kind: "add", entries: [entry("last", "2026-12-08", 1)] }, big);
  assert.equal(s.data[TX_KEY], raw.slice(0, -1) + "," + JSON.stringify(entry("last", "2026-12-08", 1)) + "]");
  assert.equal(s.data[BACKUP_KEY], raw);
});

test("demo mode writes only its own key: real entries are never read or written", async () => {
  const { DEMO_TX_KEY } = await import("../src/store.js");
  const { demoEntries } = await import("../src/demo.js");
  assert.notEqual(DEMO_TX_KEY, TX_KEY);
  const s = memoryStorage({ [TX_KEY]: V1_RAW });
  const fake = demoEntries(new Date(2026, 11, 8));
  await s.set(DEMO_TX_KEY, JSON.stringify(fake));
  await saveChange(s, { kind: "add", entries: [entry("demo-new", "2026-12-08", 1)] }, fake, DEMO_TX_KEY);
  await saveChange(s, { kind: "delete", id: fake[0].id }, fake, DEMO_TX_KEY);
  assert.equal(s.data[TX_KEY], V1_RAW);
  assert.equal(stored({ data: { [TX_KEY]: s.data[DEMO_TX_KEY] } }).length, fake.length);
});

test("the demo data is the same every time, covers two years, and has every category", async () => {
  const { demoEntries } = await import("../src/demo.js");
  const a = demoEntries(new Date(2026, 11, 8)), b = demoEntries(new Date(2026, 11, 8));
  assert.deepEqual(a, b);
  assert.equal(a[0].date.slice(0, 7), "2025-01");
  assert.ok(a.at(-1).date <= "2026-12-08");
  assert.equal(new Set(a.map((t) => t.id)).size, a.length, "ids are unique");
  for (const c of ["rent", "food", "transport", "utilities", "health", "fun", "shopping", "other_exp", "salary", "savings", "other_inc"]) {
    assert.ok(a.some((t) => t.categoryId === c), `has ${c}`);
  }
  for (const t of a) assert.ok(t.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(t.date));
  for (const ym of ["2025-11", "2025-12", "2026-11", "2026-12"]) assert.ok(a.some((t) => t.date.startsWith(ym)), `has ${ym}`);
});
