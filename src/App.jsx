import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, ReferenceLine,
} from "recharts";
import {
  Home, ShoppingCart, Car, Zap, HeartPulse, Film, ShoppingBag, MoreHorizontal,
  Wallet, PiggyBank, Plus, X, Pencil, Trash2, ChevronLeft, ChevronRight, ChevronDown, ChevronUp,
  BookOpen, PieChart as PieIcon, Loader2, Globe, Download, Upload,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  TX_KEY as REAL_TX_KEY, LANG_KEY as REAL_LANG_KEY, DEMO_TX_KEY, DEMO_LANG_KEY,
  UnreadableError, parseList, applyChange, saveChange, backupOnce, newFromImport,
} from "./store.js";
import { demoEntries } from "./demo.js";

// Open the app with ?demo in the address for fake entries to try everything
// with. They live under keys of their own: the real entries are never read or written.
const DEMO = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");
const TX_KEY = DEMO ? DEMO_TX_KEY : REAL_TX_KEY;
const LANG_KEY = DEMO ? DEMO_LANG_KEY : REAL_LANG_KEY;

// window.storage only exists inside a live Claude.ai artifact preview.
// When this file runs anywhere else (local Vite/CRA/Next dev server,
// a static build, etc.) it's undefined, so every save silently fails.
// This polyfill makes the same code work in both places by falling
// back to localStorage when window.storage isn't present.
const storage = (typeof window !== "undefined" && window.storage)
  ? window.storage
  : {
      async get(key, shared = false) {
        const raw = window.localStorage.getItem(key);
        if (raw === null) throw new Error(`key not found: ${key}`);
        return { key, value: raw, shared };
      },
      async set(key, value, shared = false) {
        window.localStorage.setItem(key, value);
        return { key, value, shared };
      },
      async delete(key, shared = false) {
        window.localStorage.removeItem(key);
        return { key, deleted: true, shared };
      },
      async list(prefix = "", shared = false) {
        const keys = Object.keys(window.localStorage).filter((k) => k.startsWith(prefix));
        return { keys, prefix, shared };
      },
    };

const MONTH_NAMES = {
  en: ["January","February","March","April","May","June","July","August","September","October","November","December"],
  el: ["Ιανουάριος","Φεβρουάριος","Μάρτιος","Απρίλιος","Μάιος","Ιούνιος","Ιούλιος","Αύγουστος","Σεπτέμβριος","Οκτώβριος","Νοέμβριος","Δεκέμβριος"],
};
const MONTH_SHORT = {
  en: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],
  el: ["Ιαν","Φεβ","Μαρ","Απρ","Μαϊ","Ιουν","Ιουλ","Αυγ","Σεπ","Οκτ","Νοε","Δεκ"],
};
const WEEKDAYS = {
  en: ["S","M","T","W","T","F","S"],
  el: ["Κ","Δ","Τ","Τ","Π","Π","Σ"],
};


const CATEGORIES = [
  { id: "rent",      type: "expense", color: "#8B5E3C", Icon: Home },
  { id: "food",      type: "expense", color: "#4C7A5E", Icon: ShoppingCart },
  { id: "transport", type: "expense", color: "#3D6B8A", Icon: Car },
  { id: "utilities", type: "expense", color: "#B8863B", Icon: Zap },
  { id: "health",    type: "expense", color: "#A6432C", Icon: HeartPulse },
  { id: "fun",       type: "expense", color: "#7A5C9E", Icon: Film },
  { id: "shopping",  type: "expense", color: "#C46B4F", Icon: ShoppingBag },
  { id: "other_exp", type: "expense", color: "#847A68", Icon: MoreHorizontal },
  { id: "salary",    type: "income",  color: "#2F7D53", Icon: Wallet },
  { id: "savings",   type: "income",  color: "#1F6E5C", Icon: PiggyBank },
  { id: "other_inc", type: "income",  color: "#5C8A6A", Icon: MoreHorizontal },
];
const catById = (id) => CATEGORIES.find((c) => c.id === id);

const TRANSLATIONS = {
  en: {
    appTitle: "The Ledger",
    version: "Version 2",
    importSkipped: "{{count}} already in the ledger were skipped.",
    inNumbers: "{{what}} in numbers",
    vsLast: "{{pct}} on last month",
    noPrev: "nothing spent last month",
    kept: "{{pct}} of income kept",
    avgPerDay: "Average spent a day",
    avgPerWeek: "Average spent a week",
    avgPerMonth: "Average spent a month",
    overDays: "over {{n}} days",
    overMonths: "over {{n}} months",
    dearestDay: "Most expensive day",
    biggestExpense: "Biggest single expense",
    noSpendDays: "Days with no spending",
    ofDays: "of {{n}} days",
    entries: "Entries",
    dayByDay: "Spending day by day",
    average: "average",
    avgSpent: "Average spent",
    weekByWeek: "Spending week by week",
    byWeekday: "Average spending by day of the week",
    dearestMonth: "Most expensive month",
    bestMonth: "Best month (net)",
    dearestWeek: "Most expensive week",
    cheapestWeek: "Cheapest week",
    vsLastSameDays: "{{pct}} on the same days last month",
    simpleIn: "Money in",
    simpleOut: "Money out",
    simpleLeft: "Left over",
    simpleShort: "Short",
    simpleNothing: "Nothing written down for {{month}} yet.",
    simpleSoFar: "So far, {{days}} days of {{month}}.",
    simpleLess: "That is {{amt}} less than in the same days last month ({{prev}}).",
    simpleMore: "That is {{amt}} more than in the same days last month ({{prev}}).",
    simpleLessFull: "That is {{amt}} less than last month ({{prev}}).",
    simpleMoreFull: "That is {{amt}} more than last month ({{prev}}).",
    simpleSame: "About the same as last month.",
    simpleAvgDay: "On an average day you spent {{amt}}.",
    simpleTopDay: "The most in one day was {{amt}}, on {{day}}.",
    simpleWhere: "Where the money went",
    simpleTap: "Tap a line to see the days.",
    simpleYear: "Month by month, {{year}}",
    simpleYearTotal: "Whole year",
    simpleMonth: "Month",
    moreShow: "Show more charts",
    moreHide: "Hide the extra charts",
    demoBanner: "Demo: these are made-up entries to try things with. Real entries are not touched.",
    demoReset: "Reset demo data",
    tapCategory: "Tap a category to see which days the money went.",
    seeDays: "See the days",
    openDay: "Open this day",
    catSummary: "{{total}} in {{n}} entries on {{days}} days.",
    catBiggest: "Most on {{day}}: {{total}}.",
    since: "since {{date}}",
    appSubtitle: "A running account of what comes in and what goes out",
    yearTotal: "Year total",
    loading: "Opening the ledger…",
    saveError: "Could not save. Your last change may not stick around.",
    unreadable: "Your saved entries could not be read. To keep them safe, nothing new is saved until this is fixed.",
    tabLedger: "Ledger",
    tabInsights: "Insights",
    income: "Income",
    spent: "Spent",
    net: "Net",
    toggleSpent: "Spent",
    received: "Received",
    addEntry: "Add entry",
    saveChanges: "Save changes",
    cancelEdit: "Cancel edit",
    amount: "Amount",
    reason: "Reason",
    reasonPlaceholder: "e.g. weekly groceries",
    spendingByWeek: "Spending by week",
    whereItWent: "Where it went",
    yearAtGlance: "Year at a glance",
    noSpending: "No spending logged for this month yet.",
    weekLabel: "Wk",
    language: "Language",
    export: "Export",
    import: "Import",
    exportedSheetTransactions: "Transactions",
    exportedSheetMonthly: "Monthly Summary",
    exportedSheetCategory: "Category Breakdown",
    colDate: "Date",
    colType: "Type",
    colCategory: "Category",
    colAmount: "Amount",
    colNote: "Note",
    colCategoryId: "Category ID",
    colTypeCode: "Type Code",
    colMonth: "Month",
    confirmYes: "Yes, delete",
    confirmNo: "Cancel",
    cancel: "Cancel",
    save: "Save",
    importSuccess: "Imported {{count}} transactions.",
    importError: "Could not read that file. Try exporting from this app first, then importing that file back in.",
    cat_rent: "Rent & Housing",
    cat_food: "Food & Groceries",
    cat_transport: "Transport",
    cat_utilities: "Utilities",
    cat_health: "Health",
    cat_fun: "Entertainment",
    cat_shopping: "Shopping",
    cat_other_exp: "Other",
    cat_salary: "Salary & Income",
    cat_savings: "Savings & Interest",
    cat_other_inc: "Other Income",
  },
  el: {
    appTitle: "Το Λογιστικό Βιβλίο",
    version: "Έκδοση 2",
    importSkipped: "{{count}} υπήρχαν ήδη στο βιβλίο και παραλείφθηκαν.",
    inNumbers: "{{what}} σε αριθμούς",
    vsLast: "{{pct}} σε σχέση με τον προηγούμενο μήνα",
    noPrev: "κανένα έξοδο τον προηγούμενο μήνα",
    kept: "αποταμιεύτηκε το {{pct}} των εσόδων",
    avgPerDay: "Μέσα έξοδα ανά ημέρα",
    avgPerWeek: "Μέσα έξοδα ανά εβδομάδα",
    avgPerMonth: "Μέσα έξοδα ανά μήνα",
    overDays: "σε {{n}} ημέρες",
    overMonths: "σε {{n}} μήνες",
    dearestDay: "Πιο ακριβή ημέρα",
    biggestExpense: "Μεγαλύτερο έξοδο",
    noSpendDays: "Ημέρες χωρίς έξοδα",
    ofDays: "από {{n}} ημέρες",
    entries: "Εγγραφές",
    dayByDay: "Έξοδα ημέρα με ημέρα",
    average: "μέσος όρος",
    avgSpent: "Μέσα έξοδα",
    weekByWeek: "Έξοδα εβδομάδα με εβδομάδα",
    byWeekday: "Μέσα έξοδα ανά ημέρα της εβδομάδας",
    dearestMonth: "Πιο ακριβός μήνας",
    bestMonth: "Καλύτερος μήνας (καθαρό)",
    dearestWeek: "Πιο ακριβή εβδομάδα",
    cheapestWeek: "Φθηνότερη εβδομάδα",
    vsLastSameDays: "{{pct}} σε σχέση με τις ίδιες ημέρες του προηγούμενου μήνα",
    simpleIn: "Μπήκαν",
    simpleOut: "Βγήκαν",
    simpleLeft: "Περίσσεψαν",
    simpleShort: "Έλειψαν",
    simpleNothing: "Δεν έχει γραφτεί τίποτα ακόμα ({{month}}).",
    simpleSoFar: "Μέχρι σήμερα: {{days}} ημέρες ({{month}}).",
    simpleLess: "Είναι {{amt}} λιγότερα από τις ίδιες ημέρες του προηγούμενου μήνα ({{prev}}).",
    simpleMore: "Είναι {{amt}} περισσότερα από τις ίδιες ημέρες του προηγούμενου μήνα ({{prev}}).",
    simpleLessFull: "Είναι {{amt}} λιγότερα από τον προηγούμενο μήνα ({{prev}}).",
    simpleMoreFull: "Είναι {{amt}} περισσότερα από τον προηγούμενο μήνα ({{prev}}).",
    simpleSame: "Περίπου όσα και τον προηγούμενο μήνα.",
    simpleAvgDay: "Μια μέση ημέρα ξοδέψατε {{amt}}.",
    simpleTopDay: "Τα περισσότερα σε μία ημέρα ήταν {{amt}}, {{day}}.",
    simpleWhere: "Πού πήγαν τα χρήματα",
    simpleTap: "Πατήστε μια γραμμή για να δείτε τις ημέρες.",
    simpleYear: "Μήνα με μήνα, {{year}}",
    simpleYearTotal: "Όλο το έτος",
    simpleMonth: "Μήνας",
    moreShow: "Περισσότερα γραφήματα",
    moreHide: "Απόκρυψη των επιπλέον γραφημάτων",
    demoBanner: "Επίδειξη: αυτές είναι φανταστικές εγγραφές για δοκιμές. Οι πραγματικές εγγραφές δεν αγγίζονται.",
    demoReset: "Επαναφορά δεδομένων επίδειξης",
    tapCategory: "Πατήστε μια κατηγορία για να δείτε ποιες ημέρες πήγαν τα χρήματα.",
    seeDays: "Δείτε τις ημέρες",
    openDay: "Άνοιγμα αυτής της ημέρας",
    catSummary: "{{total}} σε {{n}} εγγραφές, {{days}} ημέρες.",
    catBiggest: "Τα περισσότερα στις {{day}}: {{total}}.",
    since: "από {{date}}",
    appSubtitle: "Μια συνεχής καταγραφή εσόδων και εξόδων",
    yearTotal: "Σύνολο έτους",
    loading: "Άνοιγμα του βιβλίου…",
    saveError: "Δεν ήταν δυνατή η αποθήκευση. Η τελευταία αλλαγή ενδέχεται να μη διατηρηθεί.",
    unreadable: "Δεν ήταν δυνατή η ανάγνωση των αποθηκευμένων εγγραφών. Για να μείνουν ασφαλείς, δεν αποθηκεύεται τίποτα νέο μέχρι να διορθωθεί.",
    tabLedger: "Βιβλίο",
    tabInsights: "Στατιστικά",
    income: "Έσοδα",
    spent: "Έξοδα",
    net: "Καθαρό",
    toggleSpent: "Πληρωμή",
    received: "Είσπραξη",
    addEntry: "Προσθήκη εγγραφής",
    saveChanges: "Αποθήκευση αλλαγών",
    cancelEdit: "Ακύρωση επεξεργασίας",
    amount: "Ποσό",
    reason: "Αιτιολογία",
    reasonPlaceholder: "π.χ. εβδομαδιαία ψώνια",
    spendingByWeek: "Έξοδα ανά εβδομάδα",
    whereItWent: "Πού πήγαν τα χρήματα",
    yearAtGlance: "Το έτος με μια ματιά",
    noSpending: "Δεν έχουν καταγραφεί έξοδα για αυτόν τον μήνα ακόμα.",
    weekLabel: "Εβδ",
    language: "Γλώσσα",
    export: "Εξαγωγή",
    import: "Εισαγωγή",
    exportedSheetTransactions: "Συναλλαγές",
    exportedSheetMonthly: "Μηνιαία Σύνοψη",
    exportedSheetCategory: "Ανάλυση Κατηγοριών",
    colDate: "Ημερομηνία",
    colType: "Τύπος",
    colCategory: "Κατηγορία",
    colAmount: "Ποσό",
    colNote: "Σημείωση",
    colCategoryId: "Κωδικός Κατηγορίας",
    colTypeCode: "Κωδικός Τύπου",
    colMonth: "Μήνας",
    confirmYes: "Ναι, διαγραφή",
    confirmNo: "Ακύρωση",
    cancel: "Ακύρωση",
    save: "Αποθήκευση",
    importSuccess: "Έγινε εισαγωγή {{count}} συναλλαγών.",
    importError: "Δεν ήταν δυνατή η ανάγνωση του αρχείου. Δοκιμάστε πρώτα να κάνετε εξαγωγή από αυτήν την εφαρμογή και έπειτα εισαγωγή του ίδιου αρχείου.",
    cat_rent: "Ενοίκιο & Στέγαση",
    cat_food: "Φαγητό & Ψώνια",
    cat_transport: "Μετακινήσεις",
    cat_utilities: "Λογαριασμοί",
    cat_health: "Υγεία",
    cat_fun: "Ψυχαγωγία",
    cat_shopping: "Αγορές",
    cat_other_exp: "Άλλο",
    cat_salary: "Μισθός & Εισόδημα",
    cat_savings: "Αποταμιεύσεις & Τόκοι",
    cat_other_inc: "Άλλο Εισόδημα",
  },
};

function uid() {
  return (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
}
function pad2(n) { return String(n).padStart(2, "0"); }
// Sums of amounts like 0.1 + 0.2 are not exact in floating point: a day whose
// entries cancel out came to -0.0000000001 and showed as "-€0.00" in red, and a
// month that came to zero showed "-€0.00" instead of "—". Every total is rounded
// to whole cents.
function r2(n) { const v = Math.round(n * 100) / 100; return v === 0 ? 0 : v; }
function dateStr(y, mIdx, d) { return `${y}-${pad2(mIdx + 1)}-${pad2(d)}`; }
function fmtMoney(n, locale) {
  const sign = n < 0 ? "-" : "";
  return `${sign}€${Math.abs(n).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function daysInMonth(y, mIdx) { return new Date(y, mIdx + 1, 0).getDate(); }
function firstWeekday(y, mIdx) { return new Date(y, mIdx, 1).getDay(); }

export default function Ledger() {
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [monthIdx, setMonthIdx] = useState(new Date().getMonth());
  const [tab, setTab] = useState("ledger");
  const [openDay, setOpenDay] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ type: "expense", categoryId: "food", amount: "", note: "" });

  const [lang, setLang] = useState("en");

  const [importMessage, setImportMessage] = useState(null);
  const fileInputRef = useRef(null);
  const firstLoadRef = useRef(true);
  const monthTabsRef = useRef(null);
  const activeMonthRef = useRef(null);

  // On a phone the months are a strip that scrolls sideways and only
  // January to July fit, so the month you are on (November, December) sat
  // off the right edge out of sight. Keep the chosen month in view. Only the
  // strip scrolls, never the page (on a wide screen it is a column and
  // nothing moves).
  useEffect(() => {
    const strip = monthTabsRef.current, tabEl = activeMonthRef.current;
    if (!strip || !tabEl || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollTo({
      left: tabEl.offsetLeft - (strip.clientWidth - tabEl.offsetWidth) / 2,
      behavior: firstLoadRef.current ? "auto" : "smooth",
    });
  }, [monthIdx, loading, lang]);

  // Serializes every write so rapid clicks can never race and clobber
  // each other in storage.
  const writeQueueRef = useRef(Promise.resolve());
  const txRef = useRef(transactions);
  txRef.current = transactions;
  const queuedSet = useCallback((key, value, shared = false) => {
    const p = writeQueueRef.current.then(() => storage.set(key, value, shared).catch(() => null));
    writeQueueRef.current = p;
    return p;
  }, []);

  const tr = useCallback((key, vars) => {
    let s = (TRANSLATIONS[lang] && TRANSLATIONS[lang][key]) ?? TRANSLATIONS.en[key] ?? key;
    if (vars) for (const k in vars) s = s.replace(new RegExp(`{{${k}}}`, "g"), vars[k]);
    return s;
  }, [lang]);
  const locale = lang === "el" ? "el-GR" : "en-US";

  // Bootstrap: language + transactions. Only the very first load shows
  // the full-screen spinner.
  useEffect(() => {
    (async () => {
      try {
        // A copy of what is stored, kept once before Version 2 saves anything.
        if (!DEMO) await backupOnce(storage);
        const [langRes, txRes] = await Promise.all([
          storage.get(LANG_KEY, false).catch(() => null),
          storage.get(TX_KEY, false).catch(() => null),
        ]);

        if (langRes && langRes.value) {
          try { setLang(JSON.parse(langRes.value)); } catch (e) {}
        }
        if (DEMO && !(txRes && txRes.value)) {
          // First demo visit: write the fake entries (to the demo key only).
          const fake = demoEntries();
          await storage.set(TX_KEY, JSON.stringify(fake), false).catch(() => null);
          setTransactions(fake);
        } else if (txRes && txRes.value) {
          // Unreadable: show the error and start empty, but saveChange will
          // refuse to write over it, so the stored entries stay as they are.
          try { setTransactions(parseList(txRes.value)); } catch { setSaveError("unreadable"); }
        }
      } finally {
        setLoading(false);
        firstLoadRef.current = false;
      }
    })();
  }, []);

  // Every save is one change (add, edit, delete), applied to what is stored
  // right now, never a whole list written over it (see store.js).
  const persist = useCallback((change) => {
    setTransactions((cur) => applyChange(cur, change));
    const p = writeQueueRef.current.then(async () => {
      try {
        const written = await saveChange(storage, change, txRef.current, TX_KEY);
        setTransactions(written);
        setSaveError(null);
      } catch (e) {
        setSaveError(e instanceof UnreadableError ? "unreadable" : "saveError");
      }
    });
    writeQueueRef.current = p;
    return p;
  }, []);

  // Another tab saved: show its list (it already holds this tab's saves too).
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== TX_KEY || e.newValue === null) return;
      try { setTransactions(parseList(e.newValue)); } catch { /* left as it is */ }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Demo only: put the fake entries back as they were (the demo key only).
  const resetDemo = async () => {
    if (!DEMO) return;
    const fake = demoEntries();
    await storage.set(DEMO_TX_KEY, JSON.stringify(fake), false).catch(() => null);
    setTransactions(fake);
  };

  const changeLang = async (l) => {
    setLang(l);
    await queuedSet(LANG_KEY, JSON.stringify(l), false);
  };

  const resetForm = () => { setForm({ type: "expense", categoryId: "food", amount: "", note: "" }); setEditingId(null); };

  const openDayModal = (dstr) => { setOpenDay(dstr); resetForm(); };
  const closeDayModal = () => { setOpenDay(null); resetForm(); };

  const submitForm = () => {
    const amt = parseFloat(form.amount);
    if (!amt || amt <= 0 || !openDay) return;
    if (editingId) {
      persist({ kind: "edit", id: editingId, fields: { type: form.type, categoryId: form.categoryId, amount: amt, note: form.note.trim() } });
    } else {
      const tx = { id: uid(), date: openDay, type: form.type, categoryId: form.categoryId, amount: amt, note: form.note.trim() };
      persist({ kind: "add", entries: [tx] });
    }
    resetForm();
  };

  const startEdit = (t) => {
    setEditingId(t.id);
    setForm({ type: t.type, categoryId: t.categoryId, amount: String(t.amount), note: t.note || "" });
  };

  const deleteTx = (id) => {
    persist({ kind: "delete", id });
    if (editingId === id) resetForm();
  };

  const txByDate = useMemo(() => {
    const map = {};
    for (const t of transactions) {
      (map[t.date] = map[t.date] || []).push(t);
    }
    return map;
  }, [transactions]);

  const monthTx = useMemo(
    () => transactions.filter((t) => t.date.startsWith(`${year}-${pad2(monthIdx + 1)}`)),
    [transactions, year, monthIdx]
  );

  const monthTotals = useMemo(() => {
    let income = 0, expense = 0;
    for (const t of monthTx) (t.type === "income" ? (income += t.amount) : (expense += t.amount));
    return { income: r2(income), expense: r2(expense), net: r2(income - expense) };
  }, [monthTx]);

  const yearTx = useMemo(() => transactions.filter((t) => t.date.startsWith(`${year}-`)), [transactions, year]);
  const yearTotals = useMemo(() => {
    let income = 0, expense = 0;
    for (const t of yearTx) (t.type === "income" ? (income += t.amount) : (expense += t.amount));
    return { income: r2(income), expense: r2(expense), net: r2(income - expense) };
  }, [yearTx]);

  const perMonth = useMemo(() => {
    return MONTH_SHORT[lang].map((label, idx) => {
      let income = 0, expense = 0;
      for (const t of transactions) {
        if (t.date.startsWith(`${year}-${pad2(idx + 1)}`)) (t.type === "income" ? (income += t.amount) : (expense += t.amount));
      }
      return { label, income: r2(income), expense: r2(expense), net: r2(income - expense) };
    });
  }, [transactions, year, lang]);

  const categoryBreakdown = useMemo(() => {
    const totals = {};
    for (const t of monthTx) {
      if (t.type !== "expense") continue;
      totals[t.categoryId] = (totals[t.categoryId] || 0) + t.amount;
    }
    return Object.entries(totals)
      .map(([id, value]) => ({ id, name: tr(`cat_${id}`) || id, value: r2(value), color: catById(id)?.color || "#999" }))
      .sort((a, b) => b.value - a.value);
  }, [monthTx, tr]);

  const grid = useMemo(() => {
    const total = daysInMonth(year, monthIdx);
    const lead = firstWeekday(year, monthIdx);
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(null);
    for (let d = 1; d <= total; d++) cells.push(d);
    return cells;
  }, [year, monthIdx]);

  const today = new Date();
  const isToday = (d) => d && today.getFullYear() === year && today.getMonth() === monthIdx && today.getDate() === d;

  // ---- Export to Excel ----
  const exportXlsx = () => {
    const wb = XLSX.utils.book_new();

    const txRows = [...transactions].sort((a, b) => a.date.localeCompare(b.date)).map((t) => ({
      [tr("colDate")]: t.date,
      [tr("colType")]: t.type === "income" ? tr("received") : tr("toggleSpent"),
      [tr("colCategory")]: tr(`cat_${t.categoryId}`),
      [tr("colAmount")]: t.amount,
      [tr("colNote")]: t.note || "",
      [tr("colCategoryId")]: t.categoryId,
      [tr("colTypeCode")]: t.type,
    }));
    const wsTx = XLSX.utils.json_to_sheet(txRows.length ? txRows : [{ [tr("colDate")]: "" }]);
    XLSX.utils.book_append_sheet(wb, wsTx, tr("exportedSheetTransactions").slice(0, 31));

    const monthlyRows = perMonth.map((m) => ({
      [tr("colMonth")]: m.label,
      [tr("income")]: m.income,
      [tr("spent")]: m.expense,
      [tr("net")]: m.net,
    }));
    const wsMonthly = XLSX.utils.json_to_sheet(monthlyRows);
    XLSX.utils.book_append_sheet(wb, wsMonthly, tr("exportedSheetMonthly").slice(0, 31));

    const catTotals = {};
    for (const t of transactions) {
      if (t.type !== "expense") continue;
      catTotals[t.categoryId] = (catTotals[t.categoryId] || 0) + t.amount;
    }
    const catRows = Object.entries(catTotals).sort((a, b) => b[1] - a[1]).map(([id, value]) => ({
      [tr("colCategory")]: tr(`cat_${id}`),
      [tr("colAmount")]: value,
    }));
    const wsCat = XLSX.utils.json_to_sheet(catRows.length ? catRows : [{ [tr("colCategory")]: "" }]);
    XLSX.utils.book_append_sheet(wb, wsCat, tr("exportedSheetCategory").slice(0, 31));

    XLSX.writeFile(wb, "ledger_export.xlsx");
  };

  // ---- Import from Excel ----
  const triggerImport = () => fileInputRef.current?.click();

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheetName =
        wb.SheetNames.find((n) => n === TRANSLATIONS.en.exportedSheetTransactions || n === TRANSLATIONS.el.exportedSheetTransactions) ||
        wb.SheetNames[0];
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });

      const catLookup = {};
      for (const c of CATEGORIES) {
        catLookup[TRANSLATIONS.en[`cat_${c.id}`].toLowerCase()] = c.id;
        catLookup[TRANSLATIONS.el[`cat_${c.id}`].toLowerCase()] = c.id;
        catLookup[c.id.toLowerCase()] = c.id;
      }
      const typeLookup = {
        [TRANSLATIONS.en.received.toLowerCase()]: "income",
        [TRANSLATIONS.el.received.toLowerCase()]: "income",
        [TRANSLATIONS.en.toggleSpent.toLowerCase()]: "expense",
        [TRANSLATIONS.el.toggleSpent.toLowerCase()]: "expense",
        income: "income",
        expense: "expense",
      };

      const findVal = (row, keys) => {
        for (const k of keys) if (row[k] !== undefined && row[k] !== "") return row[k];
        return undefined;
      };
      const dateKeys = [TRANSLATIONS.en.colDate, TRANSLATIONS.el.colDate, "Date"];
      const typeKeys = [TRANSLATIONS.en.colTypeCode, TRANSLATIONS.el.colTypeCode, TRANSLATIONS.en.colType, TRANSLATIONS.el.colType, "Type"];
      const catIdKeys = [TRANSLATIONS.en.colCategoryId, TRANSLATIONS.el.colCategoryId];
      const catKeys = [TRANSLATIONS.en.colCategory, TRANSLATIONS.el.colCategory, "Category"];
      const amtKeys = [TRANSLATIONS.en.colAmount, TRANSLATIONS.el.colAmount, "Amount"];
      const noteKeys = [TRANSLATIONS.en.colNote, TRANSLATIONS.el.colNote, "Note"];

      const imported = [];
      for (const row of rows) {
        const rawDate = findVal(row, dateKeys);
        const rawAmt = findVal(row, amtKeys);
        if (rawDate === undefined || rawDate === "" || rawAmt === undefined) continue;

        let dateStr2 = null;
        if (typeof rawDate === "number") {
          const d = XLSX.SSF.parse_date_code(rawDate);
          if (d) dateStr2 = `${d.y}-${pad2(d.m)}-${pad2(d.d)}`;
        } else {
          const s = String(rawDate).trim();
          const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (m) dateStr2 = `${m[1]}-${m[2]}-${m[3]}`;
        }
        if (!dateStr2) continue;

        const rawType = String(findVal(row, typeKeys) || "").toLowerCase().trim();
        const type = typeLookup[rawType];
        if (!type) continue;

        let categoryId = findVal(row, catIdKeys);
        if (!categoryId || !catById(categoryId)) {
          const rawCat = String(findVal(row, catKeys) || "").toLowerCase().trim();
          categoryId = catLookup[rawCat];
        }
        if (!categoryId || !catById(categoryId)) categoryId = type === "income" ? "other_inc" : "other_exp";

        const amount = parseFloat(rawAmt);
        if (!amount || amount <= 0) continue;

        imported.push({
          id: uid(), date: dateStr2, type, categoryId, amount,
          note: String(findVal(row, noteKeys) || "").trim(),
        });
      }

      if (!imported.length) {
        setImportMessage({ type: "error", text: tr("importError") });
        return;
      }
      // Importing a file twice (or importing your own export back) used to
      // add every entry a second time and double the totals. An entry that
      // is already in the ledger (same day, type, category, amount and note)
      // is skipped; repeats inside the file itself are kept.
      const fresh = newFromImport(transactions, imported);
      const skipped = imported.length - fresh.length;
      if (fresh.length) await persist({ kind: "add", entries: fresh });
      setImportMessage({
        type: "success",
        text: tr("importSuccess", { count: fresh.length }) + (skipped ? " " + tr("importSkipped", { count: skipped }) : ""),
      });
    } catch (err) {
      setImportMessage({ type: "error", text: tr("importError") });
    }
  };

  if (loading) {
    return (
      <div className="ledger-app ledger-loading">
        <Loader2 className="spin" size={28} />
        <span>{tr("loading")}</span>
        <Style />
      </div>
    );
  }

  const openDayLabel = openDay ? new Date(openDay + "T00:00:00").toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" }) : "";
  const dayEntries = openDay ? (txByDate[openDay] || []) : [];

  return (
    <div className="ledger-app">
      <Style />
      <header className="cover">
        <div className="cover-title">
          <BookOpen size={22} />
          <div>
            <h1>{tr("appTitle")} <span className="version-badge">{tr("version")}</span></h1>
            <p>{tr("appSubtitle")}</p>
          </div>
        </div>
        <div className="year-switch">
          <button aria-label="Previous year" onClick={() => setYear((y) => y - 1)}><ChevronLeft size={18} /></button>
          <span className="year-num">{year}</span>
          <button aria-label="Next year" onClick={() => setYear((y) => y + 1)}><ChevronRight size={18} /></button>
        </div>
        <div className="year-total">
          <span className="year-total-label">{tr("yearTotal")}</span>
          <span className={`year-total-num ${yearTotals.net >= 0 ? "pos" : "neg"}`}>{fmtMoney(yearTotals.net, locale)}</span>
        </div>
      </header>

      <div className="controls-bar">
        <div className="control-group">
          <Globe size={14} />
          <select value={lang} onChange={(e) => changeLang(e.target.value)}>
            <option value="en">English</option>
            <option value="el">Ελληνικά</option>
          </select>
        </div>

        <div className="control-group">
          <button className="mini-btn" onClick={exportXlsx}><Download size={13} /> {tr("export")}</button>
          <button className="mini-btn" onClick={triggerImport}><Upload size={13} /> {tr("import")}</button>
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }} onChange={handleImportFile} />
        </div>
      </div>

      {DEMO && (
        <div className="demo-banner">
          <span>{tr("demoBanner")}</span>
          <button className="mini-btn" onClick={resetDemo}>{tr("demoReset")}</button>
        </div>
      )}
      {saveError && <div className="save-banner">{tr(saveError)}</div>}
      {importMessage && (
        <div className={`import-banner ${importMessage.type}`}>
          <span>{importMessage.text}</span>
          <button className="icon-btn tiny" onClick={() => setImportMessage(null)}><X size={12} /></button>
        </div>
      )}

      <nav className="tabbar">
        <button className={tab === "ledger" ? "active" : ""} onClick={() => setTab("ledger")}>
          <BookOpen size={16} /> {tr("tabLedger")}
        </button>
        <button className={tab === "insights" ? "active" : ""} onClick={() => setTab("insights")}>
          <PieIcon size={16} /> {tr("tabInsights")}
        </button>
      </nav>

      <div className="body">
        <div className="month-tabs" ref={monthTabsRef}>
          {MONTH_SHORT[lang].map((m, idx) => {
            const net = perMonth[idx].net;
            return (
              <button key={m} ref={idx === monthIdx ? activeMonthRef : null} className={`month-tab ${idx === monthIdx ? "active" : ""}`} onClick={() => setMonthIdx(idx)}>
                <span className="mt-name">{m}</span>
                <span className={`mt-net ${net >= 0 ? "pos" : "neg"}`}>{net === 0 ? "—" : fmtMoney(net, locale)}</span>
              </button>
            );
          })}
        </div>

        <main className="page">
          {tab === "ledger" ? (
            <>
              <div className="page-head">
                <h2>{MONTH_NAMES[lang][monthIdx]} {year}</h2>
                <div className="summary-chips">
                  <span className="chip income">{tr("income")} {fmtMoney(monthTotals.income, locale)}</span>
                  <span className="chip expense">{tr("spent")} {fmtMoney(monthTotals.expense, locale)}</span>
                  <span className={`chip net ${monthTotals.net >= 0 ? "pos" : "neg"}`}>{tr("net")} {fmtMoney(monthTotals.net, locale)}</span>
                </div>
              </div>

              <div className="weekday-row">
                {WEEKDAYS[lang].map((w, i) => <div key={i} className="weekday">{w}</div>)}
              </div>
              <div className="calendar">
                {grid.map((d, i) => {
                  if (!d) return <div key={i} className="cell empty" />;
                  const ds = dateStr(year, monthIdx, d);
                  const entries = txByDate[ds] || [];
                  const net = r2(entries.reduce((s, t) => s + (t.type === "income" ? t.amount : -t.amount), 0));
                  return (
                    <button key={i} className={`cell ${isToday(d) ? "today" : ""}`} onClick={() => openDayModal(ds)}>
                      <span className="cell-day">{d}</span>
                      {entries.length > 0 && (
                        <>
                          <span className={`cell-amount ${net >= 0 ? "pos" : "neg"}`}>{fmtMoney(net, locale)}</span>
                          <span className="cell-dots">
                            {entries.slice(0, 4).map((t, idx2) => (
                              <span key={idx2} className="dot" style={{ background: catById(t.categoryId)?.color }} />
                            ))}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <Insights
              transactions={transactions}
              year={year}
              monthIdx={monthIdx}
              lang={lang}
              categoryBreakdown={categoryBreakdown}
              onOpenDay={(d) => { setTab("ledger"); openDayModal(d); }}
              onPickMonth={setMonthIdx}
              perMonth={perMonth}
              yearTotals={yearTotals}
              tr={tr}
              locale={locale}
            />
          )}
        </main>
      </div>

      {openDay && (
        <div className="modal-backdrop" onClick={closeDayModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{openDayLabel}</h3>
              <button className="icon-btn" onClick={closeDayModal}><X size={18} /></button>
            </div>

            {dayEntries.length > 0 && (
              <ul className="entry-list">
                {dayEntries.map((t) => {
                  const cat = catById(t.categoryId);
                  const Icon = cat?.Icon || MoreHorizontal;
                  return (
                    <li key={t.id} className="entry">
                      <span className="entry-icon" style={{ background: cat?.color }}><Icon size={14} color="#fff" /></span>
                      <span className="entry-info">
                        <span className="entry-cat">{tr(`cat_${t.categoryId}`)}</span>
                        {t.note && <span className="entry-note">{t.note}</span>}
                      </span>
                      <span className={`entry-amt ${t.type === "income" ? "pos" : "neg"}`}>
                        {t.type === "income" ? "+" : "-"}{fmtMoney(t.amount, locale).replace("-", "")}
                      </span>
                      <span className="entry-actions">
                        <button className="icon-btn" onClick={() => startEdit(t)}><Pencil size={14} /></button>
                        <button className="icon-btn" onClick={() => deleteTx(t.id)}><Trash2 size={14} /></button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="form">
              <div className="type-toggle">
                <button className={form.type === "expense" ? "active exp" : ""} onClick={() => setForm((f) => ({ ...f, type: "expense", categoryId: "food" }))}>{tr("toggleSpent")}</button>
                <button className={form.type === "income" ? "active inc" : ""} onClick={() => setForm((f) => ({ ...f, type: "income", categoryId: "salary" }))}>{tr("received")}</button>
              </div>

              <div className="cat-grid">
                {CATEGORIES.filter((c) => c.type === form.type).map((c) => {
                  const Icon = c.Icon;
                  return (
                    <button key={c.id} className={`cat-pill ${form.categoryId === c.id ? "active" : ""}`}
                      style={form.categoryId === c.id ? { background: c.color, borderColor: c.color } : {}}
                      onClick={() => setForm((f) => ({ ...f, categoryId: c.id }))}>
                      <Icon size={14} /> {tr(`cat_${c.id}`)}
                    </button>
                  );
                })}
              </div>

              <div className="form-row">
                <label>
                  {tr("amount")}
                  <div className="amount-input">
                    <span>€</span>
                    <input type="number" min="0" step="0.01" placeholder="0.00" value={form.amount}
                      onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
                  </div>
                </label>
                <label className="grow">
                  {tr("reason")}
                  <input type="text" placeholder={tr("reasonPlaceholder")} value={form.note}
                    onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
                </label>
              </div>

              <div className="form-actions">
                {editingId && <button className="ghost" onClick={resetForm}>{tr("cancelEdit")}</button>}
                <button className="primary" onClick={submitForm}>
                  <Plus size={16} /> {editingId ? tr("saveChanges") : tr("addEntry")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// ---- Statistics (Version 2) ----
// Everything on the Insights tab is worked out here from the raw entries:
// the chosen month (its numbers, day by day, its calendar weeks, where it
// went) and the chosen year (its numbers, every week, the days of the week,
// month by month). "So far" means: a past month or year counts all its days,
// the current one counts up to today, a future one counts none. The year's
// averages start at its first entry: weeks before you began writing things
// down are not cheap weeks, only empty pages.
const SPENT_FILL = "#A6432C";
// The received bars are a touch bluer than the app's text green: the old pair
// (#2F7D53 beside #A6432C) is hard to tell apart with red-green colour
// blindness (checked: separation 5.3, needs 8 or more; this one gives 9.6).
const RECEIVED_FILL = "#1F8F72";
const DAY_MS = 86400000;
const dayNum = (y, m, d) => Date.UTC(y, m, d) / DAY_MS;
const parseDate = (s) => { const [y, m, d] = s.split("-").map(Number); return { y, m: m - 1, d }; };

function useStats(transactions, year, monthIdx) {
  return useMemo(() => {
    const now = new Date();
    const todayNum = dayNum(now.getFullYear(), now.getMonth(), now.getDate());
    const dim = daysInMonth(year, monthIdx);
    const monthStart = dayNum(year, monthIdx, 1);
    const yearStart = dayNum(year, 0, 1);
    const yearDays = dayNum(year + 1, 0, 1) - yearStart;
    const clampDays = (start, len) => Math.max(0, Math.min(len, todayNum - start + 1));
    const monthDaysSoFar = clampDays(monthStart, dim);
    let firstNum = Infinity;
    for (const t of transactions) {
      if (!t.date.startsWith(`${year}-`)) continue;
      const { y, m, d } = parseDate(t.date);
      firstNum = Math.min(firstNum, dayNum(y, m, d));
    }
    const yearFrom = firstNum === Infinity ? yearStart : firstNum; // day the year's averages count from
    const yearDaysSoFar = clampDays(yearFrom, yearDays - (yearFrom - yearStart));

    // Month: day by day, and its weeks as the calendar draws them (Sunday to Saturday rows).
    const days = Array.from({ length: dim }, (_, i) => ({ day: i + 1, label: String(i + 1), expense: 0, income: 0, count: 0 }));
    const lead = firstWeekday(year, monthIdx);
    const weekCount = Math.ceil((lead + dim) / 7);
    const weeks = Array.from({ length: weekCount }, (_, w) => {
      const start = Math.max(1, w * 7 - lead + 1), end = Math.min(dim, w * 7 - lead + 7);
      return { label: start === end ? `${start}` : `${start}–${end}`, start, end, expense: 0, income: 0 };
    });

    // Year: Sunday-to-Saturday weeks (the first and last cut at the year's edge), weekdays.
    const jan1 = new Date(year, 0, 1).getDay();
    const yWeekCount = Math.floor((yearDays - 1 + jan1) / 7) + 1;
    const yWeeks = Array.from({ length: yWeekCount }, (_, w) => {
      const start = Math.max(0, w * 7 - jan1), end = Math.min(yearDays - 1, w * 7 - jan1 + 6);
      return { label: w + 1, start, end, expense: 0, income: 0 };
    });
    const wdSpent = [0, 0, 0, 0, 0, 0, 0];

    let mIncome = 0, mExpense = 0, mCount = 0, biggest = null, prevExpense = 0;
    const prevY = monthIdx === 0 ? year - 1 : year, prevM = monthIdx === 0 ? 11 : monthIdx - 1;
    for (const t of transactions) {
      const { y, m, d } = parseDate(t.date);
      const exp = t.type === "expense";
      // A month still under way is compared with the same days of last month
      // (8 days of December against all of November read as "-50%").
      if (y === prevY && m === prevM && exp && (monthDaysSoFar >= dim || d <= monthDaysSoFar)) prevExpense += t.amount;
      if (y !== year) continue;
      const doy = dayNum(y, m, d) - yearStart;
      const yw = yWeeks[Math.floor((doy + jan1) / 7)];
      if (yw) exp ? (yw.expense += t.amount) : (yw.income += t.amount);
      if (exp) wdSpent[new Date(y, m, d).getDay()] += t.amount;
      if (m !== monthIdx) continue;
      const day = days[d - 1];
      if (!day) continue;
      day.count++; mCount++;
      const wk = weeks[Math.floor((d - 1 + lead) / 7)];
      if (exp) {
        day.expense += t.amount; wk.expense += t.amount; mExpense += t.amount;
        if (!biggest || t.amount > biggest.amount) biggest = t;
      } else {
        day.income += t.amount; wk.income += t.amount; mIncome += t.amount;
      }
    }
    for (const a of [days, weeks, yWeeks]) for (const b of a) { b.expense = r2(b.expense); b.income = r2(b.income); }

    let dearestDay = null, noSpendDays = 0;
    for (const day of days.slice(0, monthDaysSoFar)) {
      if (day.expense > 0 && (!dearestDay || day.expense > dearestDay.expense)) dearestDay = day;
      if (day.expense === 0) noSpendDays++;
    }

    // Weekday averages: what an average Monday cost, over the Mondays of the year so far.
    const wdCount = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < yearDaysSoFar; i++) wdCount[(jan1 + yearFrom - yearStart + i) % 7]++;
    const weekdays = wdSpent.map((s, i) => ({
      i,
      label: new Date(Date.UTC(2023, 0, 1 + i)), // 1 January 2023 was a Sunday
      expense: wdCount[i] ? r2(s / wdCount[i]) : 0,
    }));

    // Weeks of the year so far: whole weeks for the average and the cheapest
    // (a week still under way is not cheap, only unfinished); any for the dearest.
    const weeksSoFar = yWeeks.filter((w) => yearStart + w.start <= todayNum && yearStart + w.end >= yearFrom);
    const whole = weeksSoFar.filter((w) => yearStart + w.end < todayNum);
    const pool = whole.length ? whole : weeksSoFar;
    const avgWeek = pool.length ? r2(pool.reduce((s, w) => s + w.expense, 0) / pool.length) : 0;
    const dearestWeek = weeksSoFar.reduce((b, w) => (w.expense > 0 && (!b || w.expense > b.expense) ? w : b), null);
    const cheapestWeek = pool.reduce((b, w) => (!b || w.expense < b.expense ? w : b), null);

    mIncome = r2(mIncome); mExpense = r2(mExpense); prevExpense = r2(prevExpense);
    return {
      yearStart, yearFrom, monthDaysSoFar, yearDaysSoFar, dim,
      month: {
        income: mIncome, expense: mExpense, net: r2(mIncome - mExpense), count: mCount,
        perDay: monthDaysSoFar ? r2(mExpense / monthDaysSoFar) : 0,
        dearestDay, biggest, noSpendDays, prevExpense, partial: monthDaysSoFar > 0 && monthDaysSoFar < dim,
        change: prevExpense ? (mExpense - prevExpense) / prevExpense : null,
        savings: mIncome ? (mIncome - mExpense) / mIncome : null,
      },
      days, weeks, yWeeks, weekdays, avgWeek, dearestWeek, cheapestWeek,
    };
  }, [transactions, year, monthIdx]);
}

function StatTile({ label, value, sub }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
}

const AXIS_TICK = { fill: "#6B6152", fontSize: 11, fontFamily: "Inter, sans-serif" };
const TOOLTIP_STYLE = { fontFamily: "Inter, sans-serif", fontSize: 12, borderRadius: 8, border: "1px solid #DDD3B8" };
const CURSOR = { fill: "rgba(184,134,59,0.10)" };

// The statistics tab, made easy to read (Version 2). First what anyone wants
// to know, in big numbers and plain sentences: what came in, what went out,
// what is left, how that compares with last month; then where the money went
// as one line a category (tap a line for its days); then the year as a plain
// table of months (tap a month to go to it). The detailed charts are one tap
// away, under "Show more charts", and the app remembers which way you left it.
const MORE_KEY = "ledger_insights_more";

function Insights(props) {
  const { transactions, year, monthIdx, lang, categoryBreakdown, perMonth, yearTotals, tr, locale, onOpenDay, onPickMonth } = props;
  const s = useStats(transactions, year, monthIdx);
  const m = s.month;
  const money = (v) => fmtMoney(v, locale);
  const monthName = MONTH_NAMES[lang][monthIdx];
  const [openCat, setOpenCat] = useState(null);
  const [more, setMore] = useState(() => {
    try { return window.localStorage.getItem(MORE_KEY) === "1"; } catch { return false; }
  });
  const toggleMore = () => {
    setMore((v) => {
      try { window.localStorage.setItem(MORE_KEY, v ? "0" : "1"); } catch { /* not kept, that is all */ }
      return !v;
    });
  };

  const now = new Date();
  const longDay = (dateStr) => new Date(dateStr + "T00:00:00").toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  const empty = m.count === 0;
  const diff = r2(m.expense - m.prevExpense);
  let compare = null;
  if (!empty && m.prevExpense > 0) {
    if (Math.abs(diff) < Math.max(5, m.prevExpense * 0.03)) compare = tr("simpleSame");
    else compare = tr(`${diff < 0 ? "simpleLess" : "simpleMore"}${m.partial ? "" : "Full"}`, { amt: money(Math.abs(diff)), prev: money(m.prevExpense) });
  }
  const topCat = categoryBreakdown.length ? categoryBreakdown[0].value : 0;
  const isLater = (i) => year > now.getFullYear() || (year === now.getFullYear() && i > now.getMonth());

  return (
    <div className="simple">
      <section className="panel">
        <h3>{monthName} {year}</h3>
        <div className="big3">
          <div className="big in"><span className="big-label">{tr("simpleIn")}</span><span className="big-num">{money(m.income)}</span></div>
          <div className="big out"><span className="big-label">{tr("simpleOut")}</span><span className="big-num">{money(m.expense)}</span></div>
          <div className={`big left ${m.net >= 0 ? "pos" : "neg"}`}>
            <span className="big-label">{m.net >= 0 ? tr("simpleLeft") : tr("simpleShort")}</span>
            <span className="big-num">{money(Math.abs(m.net))}</span>
          </div>
        </div>
        <div className="say">
          {empty ? (
            <p>{tr("simpleNothing", { month: monthName })}</p>
          ) : (
            <>
              {m.partial && <p className="quiet">{tr("simpleSoFar", { days: s.monthDaysSoFar, month: monthName })}</p>}
              {compare && <p>{compare}</p>}
              {s.monthDaysSoFar > 0 && m.expense > 0 && <p>{tr("simpleAvgDay", { amt: money(m.perDay) })}</p>}
              {m.dearestDay && (
                <p>{tr("simpleTopDay", {
                  amt: money(m.dearestDay.expense),
                  day: longDay(`${year}-${pad2(monthIdx + 1)}-${pad2(m.dearestDay.day)}`),
                })}</p>
              )}
            </>
          )}
        </div>
      </section>

      <section className="panel">
        <h3>{tr("simpleWhere")}</h3>
        {categoryBreakdown.length === 0 ? (
          <p className="say">{tr("noSpending")}</p>
        ) : (
          <>
            <ul className="cats">
              {categoryBreakdown.map((c) => {
                const cat = catById(c.id);
                const Icon = cat?.Icon || MoreHorizontal;
                return (
                  <li key={c.id}>
                    <button className="cat-row" onClick={() => setOpenCat(c.id)}>
                      <span className="entry-icon" style={{ background: c.color }}><Icon size={18} color="#fff" /></span>
                      <span className="cat-name">{c.name}</span>
                      <span className="cat-amt">{money(c.value)}</span>
                      <ChevronRight size={18} className="cat-go" />
                      <span className="cat-bar">
                        <span className="cat-track"><span className="cat-fill" style={{ width: `${topCat ? (c.value / topCat) * 100 : 0}%`, background: c.color }} /></span>
                        <span className="cat-pct">{m.expense ? Math.round((c.value / m.expense) * 100) : 0}%</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="hint">{tr("simpleTap")}</p>
          </>
        )}
      </section>

      <section className="panel">
        <h3>{tr("simpleYear", { year })}</h3>
        <table className="year-table">
          <thead>
            <tr><th>{tr("simpleMonth")}</th><th>{tr("simpleIn")}</th><th>{tr("simpleOut")}</th><th>{tr("simpleLeft")}</th></tr>
          </thead>
          <tbody>
            {perMonth.map((row, i) => {
              const none = !row.income && !row.expense;
              const go = () => onPickMonth(i);
              return (
                <tr key={i} className={`${i === monthIdx ? "here" : ""} ${isLater(i) ? "later" : ""}`}>
                  <td><button onClick={go}><span className="m-long">{MONTH_NAMES[lang][i]}</span><span className="m-short">{MONTH_SHORT[lang][i]}</span></button></td>
                  <td className="num"><button onClick={go}>{none ? "—" : money(row.income)}</button></td>
                  <td className="num"><button onClick={go}>{none ? "—" : money(row.expense)}</button></td>
                  <td className={`num ${none ? "" : row.net >= 0 ? "pos" : "neg"}`}><button onClick={go}>{none ? "—" : money(row.net)}</button></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>{tr("simpleYearTotal")}</td>
              <td className="num">{money(yearTotals.income)}</td>
              <td className="num">{money(yearTotals.expense)}</td>
              <td className={`num ${yearTotals.net >= 0 ? "pos" : "neg"}`}>{money(yearTotals.net)}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      <button className="more-btn" onClick={toggleMore} aria-expanded={more}>
        {more ? <ChevronUp size={18} /> : <ChevronDown size={18} />} {more ? tr("moreHide") : tr("moreShow")}
      </button>
      {more && <MoreCharts {...props} />}

      {openCat && (
        <CategoryDays catId={openCat} transactions={transactions} year={year} monthIdx={monthIdx} monthLabel={`${monthName} ${year}`}
          tr={tr} locale={locale} onClose={() => setOpenCat(null)} onOpenDay={(d) => { setOpenCat(null); onOpenDay(d); }} />
      )}
    </div>
  );
}

function MoreCharts({ transactions, year, monthIdx, lang, categoryBreakdown, perMonth, yearTotals, tr, locale, onOpenDay }) {
  const s = useStats(transactions, year, monthIdx);
  const [openCat, setOpenCat] = useState(null);
  const money = (v) => fmtMoney(v, locale);
  const pct = (v) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`;
  const monthName = MONTH_NAMES[lang][monthIdx];
  const monthLabel = `${monthName} ${year}`;
  const shortDate = (doy) => new Date(Date.UTC(year, 0, 1 + doy)).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const weekRange = (w) => `${shortDate(w.start)} – ${shortDate(w.end)}`;
  const weekdayName = (d, style) => d.toLocaleDateString(locale, { weekday: style, timeZone: "UTC" });
  const expenseTotal = categoryBreakdown.reduce((sum, c) => sum + c.value, 0);
  const m = s.month;

  // Year tiles: months so far.
  const monthsSoFar = s.yearDaysSoFar
    ? perMonth.filter((_, i) => dayNum(year, i + 1, 0) >= s.yearFrom && dayNum(year, i, 1) <= s.yearFrom + s.yearDaysSoFar - 1)
    : [];
  const avgMonth = monthsSoFar.length ? r2(yearTotals.expense / monthsSoFar.length) : 0;
  const dearestMonth = monthsSoFar.reduce((b, x) => (x.expense > 0 && (!b || x.expense > b.expense) ? x : b), null);
  const bestMonth = monthsSoFar.reduce((b, x) => ((x.income || x.expense) && (!b || x.net > b.net) ? x : b), null);
  const monthFull = (x) => MONTH_NAMES[lang][perMonth.indexOf(x)];
  const avgLine = s.monthDaysSoFar ? m.perDay : null;

  return (
    <div className="insights">
      <section className="panel wide">
        <h3>{tr("inNumbers", { what: monthLabel })}</h3>
        <div className="stat-grid">
          <StatTile label={tr("spent")} value={money(m.expense)}
            sub={m.change === null ? tr("noPrev") : tr(m.partial ? "vsLastSameDays" : "vsLast", { pct: pct(m.change) })} />
          <StatTile label={tr("income")} value={money(m.income)} sub={m.savings === null ? null : tr("kept", { pct: Math.round(m.savings * 100) + "%" })} />
          <StatTile label={tr("avgPerDay")} value={s.monthDaysSoFar ? money(m.perDay) : "—"}
            sub={s.monthDaysSoFar ? tr("overDays", { n: s.monthDaysSoFar }) : null} />
          <StatTile label={tr("dearestDay")} value={m.dearestDay ? money(m.dearestDay.expense) : "—"}
            sub={m.dearestDay ? `${m.dearestDay.day} ${monthName}` : null} />
          <StatTile label={tr("biggestExpense")} value={m.biggest ? money(m.biggest.amount) : "—"}
            sub={m.biggest ? (m.biggest.note || tr(`cat_${m.biggest.categoryId}`)) : null} />
          <StatTile label={tr("noSpendDays")} value={s.monthDaysSoFar ? String(m.noSpendDays) : "—"}
            sub={s.monthDaysSoFar ? tr("ofDays", { n: s.monthDaysSoFar }) : null} />
          <StatTile label={tr("entries")} value={String(m.count)} />
          <StatTile label={tr("net")} value={money(m.net)} />
        </div>
      </section>

      <section className="panel wide">
        <h3>{tr("dayByDay")} — {monthLabel}{avgLine ? <span className="h3-note">{"- - "}{tr("average")} {money(avgLine)}</span> : null}</h3>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={s.days} margin={{ top: 14, right: 12, left: -12, bottom: 0 }} barCategoryGap={2}>
            <CartesianGrid strokeDasharray="3 3" stroke="#DDD3B8" vertical={false} />
            <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: "#DDD3B8" }} tickLine={false} interval="preserveStartEnd" minTickGap={6} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={54} />
            <Tooltip cursor={CURSOR} formatter={(v) => money(v)} labelFormatter={(l) => `${l} ${monthName}`} contentStyle={TOOLTIP_STYLE} />
            {avgLine ? <ReferenceLine y={avgLine} stroke="#6B6152" strokeDasharray="4 4" /> : null}
            <Bar dataKey="expense" name={tr("spent")} fill={SPENT_FILL} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </section>

      <section className="panel">
        <h3>{tr("spendingByWeek")} — {monthLabel}</h3>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={s.weeks} margin={{ top: 8, right: 12, left: -12, bottom: 0 }} barGap={2}>
            <CartesianGrid strokeDasharray="3 3" stroke="#DDD3B8" vertical={false} />
            <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: "#DDD3B8" }} tickLine={false} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={54} />
            <Tooltip cursor={CURSOR} formatter={(v) => money(v)} labelFormatter={(l) => `${l} ${monthName}`} contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontFamily: "Inter, sans-serif", fontSize: 12 }} />
            <Bar dataKey="expense" name={tr("spent")} fill={SPENT_FILL} radius={[4, 4, 0, 0]} />
            <Bar dataKey="income" name={tr("received")} fill={RECEIVED_FILL} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </section>

      <section className="panel">
        <h3>{tr("whereItWent")} — {monthLabel}</h3>
        {categoryBreakdown.length === 0 ? (
          <p className="empty-note">{tr("noSpending")}</p>
        ) : (
          <div className="pie-wrap">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={categoryBreakdown} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}
                  onClick={(d) => d?.id && setOpenCat(d.id)} style={{ cursor: "pointer" }}>
                  {categoryBreakdown.map((c) => <Cell key={c.id} fill={c.color} />)}
                </Pie>
                <Tooltip formatter={(v) => money(v)} contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="legend">
              {categoryBreakdown.map((c) => (
                <li key={c.id}>
                  <button className="leg-row" onClick={() => setOpenCat(c.id)} title={tr("seeDays")}>
                    <span className="swatch" style={{ background: c.color }} />
                    <span className="leg-name">{c.name}</span>
                    <span className="leg-val">{money(c.value)}</span>
                    <span className="leg-pct">{expenseTotal ? Math.round((c.value / expenseTotal) * 100) : 0}%</span>
                    <ChevronRight size={14} className="leg-go" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {categoryBreakdown.length > 0 && <p className="hint">{tr("tapCategory")}</p>}
      </section>
      {openCat && (
        <CategoryDays catId={openCat} transactions={transactions} year={year} monthIdx={monthIdx} monthLabel={monthLabel}
          tr={tr} locale={locale} onClose={() => setOpenCat(null)} onOpenDay={(d) => { setOpenCat(null); onOpenDay(d); }} />
      )}

      <section className="panel wide">
        <h3>{tr("inNumbers", { what: String(year) })}</h3>
        <div className="stat-grid">
          <StatTile label={tr("spent")} value={money(yearTotals.expense)}
            sub={yearTotals.income ? tr("kept", { pct: Math.round((yearTotals.net / yearTotals.income) * 100) + "%" }) : null} />
          <StatTile label={tr("avgPerMonth")} value={monthsSoFar.length ? money(avgMonth) : "—"}
            sub={monthsSoFar.length ? tr("overMonths", { n: monthsSoFar.length }) : null} />
          <StatTile label={tr("avgPerWeek")} value={s.yearDaysSoFar ? money(s.avgWeek) : "—"}
            sub={s.yearDaysSoFar ? tr("since", { date: shortDate(s.yearFrom - s.yearStart) }) : null} />
          <StatTile label={tr("avgPerDay")} value={s.yearDaysSoFar ? money(r2(yearTotals.expense / s.yearDaysSoFar)) : "—"}
            sub={s.yearDaysSoFar ? tr("overDays", { n: s.yearDaysSoFar }) : null} />
          <StatTile label={tr("dearestMonth")} value={dearestMonth ? money(dearestMonth.expense) : "—"} sub={dearestMonth ? monthFull(dearestMonth) : null} />
          <StatTile label={tr("bestMonth")} value={bestMonth ? money(bestMonth.net) : "—"} sub={bestMonth ? monthFull(bestMonth) : null} />
          <StatTile label={tr("dearestWeek")} value={s.dearestWeek ? money(s.dearestWeek.expense) : "—"} sub={s.dearestWeek ? weekRange(s.dearestWeek) : null} />
          <StatTile label={tr("cheapestWeek")} value={s.cheapestWeek ? money(s.cheapestWeek.expense) : "—"} sub={s.cheapestWeek ? weekRange(s.cheapestWeek) : null} />
        </div>
      </section>

      <section className="panel wide">
        <h3>{tr("weekByWeek")} — {year}{s.yearDaysSoFar && s.avgWeek ? <span className="h3-note">{"- - "}{tr("average")} {money(s.avgWeek)}</span> : null}</h3>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={s.yWeeks} margin={{ top: 14, right: 12, left: -12, bottom: 0 }} barCategoryGap={2}>
            <CartesianGrid strokeDasharray="3 3" stroke="#DDD3B8" vertical={false} />
            <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: "#DDD3B8" }} tickLine={false} interval="preserveStartEnd" minTickGap={10} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={54} />
            <Tooltip cursor={CURSOR} formatter={(v) => money(v)} contentStyle={TOOLTIP_STYLE}
              labelFormatter={(l) => { const w = s.yWeeks[l - 1]; return w ? `${tr("weekLabel")} ${l}: ${weekRange(w)}` : l; }} />
            {s.yearDaysSoFar && s.avgWeek ? <ReferenceLine y={s.avgWeek} stroke="#6B6152" strokeDasharray="4 4" /> : null}
            <Bar dataKey="expense" name={tr("spent")} fill={SPENT_FILL} radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </section>

      <section className="panel">
        <h3>{tr("byWeekday")} — {year}</h3>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={s.weekdays.map((w) => ({ ...w, name: weekdayName(w.label, "short"), full: weekdayName(w.label, "long") }))}
            margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#DDD3B8" vertical={false} />
            <XAxis dataKey="name" tick={AXIS_TICK} axisLine={{ stroke: "#DDD3B8" }} tickLine={false} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={54} />
            <Tooltip cursor={CURSOR} formatter={(v) => money(v)} contentStyle={TOOLTIP_STYLE}
              labelFormatter={(_, p) => p?.[0]?.payload?.full ?? ""} />
            <Bar dataKey="expense" name={tr("avgSpent")} fill={SPENT_FILL} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </section>

      <section className="panel">
        <h3>{tr("yearAtGlance")}</h3>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={perMonth} margin={{ top: 8, right: 12, left: -12, bottom: 0 }} barGap={2}>
            <CartesianGrid strokeDasharray="3 3" stroke="#DDD3B8" vertical={false} />
            <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: "#DDD3B8" }} tickLine={false} interval="preserveStartEnd" minTickGap={4} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} width={54} />
            <Tooltip cursor={CURSOR} formatter={(v) => money(v)} contentStyle={TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontFamily: "Inter, sans-serif", fontSize: 12 }} />
            <Bar dataKey="expense" name={tr("spent")} fill={SPENT_FILL} radius={[4, 4, 0, 0]} />
            <Bar dataKey="income" name={tr("received")} fill={RECEIVED_FILL} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </section>
    </div>
  );
}

// "Where it went", one category opened: every day of the month money went
// on it, what each entry was, and the day's total. A day opens in the ledger.
function CategoryDays({ catId, transactions, year, monthIdx, monthLabel, tr, locale, onClose, onOpenDay }) {
  const cat = catById(catId);
  const Icon = cat?.Icon || MoreHorizontal;
  const prefix = `${year}-${pad2(monthIdx + 1)}`;
  const entries = transactions
    .filter((t) => t.type === "expense" && t.categoryId === catId && t.date.startsWith(prefix))
    .sort((a, b) => a.date.localeCompare(b.date));
  const days = [];
  for (const t of entries) {
    let day = days[days.length - 1];
    if (!day || day.date !== t.date) days.push((day = { date: t.date, total: 0, list: [] }));
    day.total += t.amount;
    day.list.push(t);
  }
  const total = r2(entries.reduce((a, t) => a + t.amount, 0));
  const biggest = days.reduce((b, d) => (!b || d.total > b.total ? d : b), null);
  const label = (d) => new Date(d + "T00:00:00").toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={tr(`cat_${catId}`)} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3 className="cat-head">
            <span className="entry-icon" style={{ background: cat?.color }}><Icon size={14} color="#fff" /></span>
            {tr(`cat_${catId}`)} — {monthLabel}
          </h3>
          <button className="icon-btn" aria-label={tr("cancel")} onClick={onClose}><X size={18} /></button>
        </div>
        <p className="cat-summary">
          {tr("catSummary", { total: fmtMoney(total, locale), n: entries.length, days: days.length })}
          {biggest && days.length > 1 ? " " + tr("catBiggest", { day: label(biggest.date), total: fmtMoney(r2(biggest.total), locale) }) : ""}
        </p>
        <ul className="day-list">
          {days.map((d) => (
            <li key={d.date}>
              <button className="day-row" onClick={() => onOpenDay(d.date)} title={tr("openDay")}>
                <span className="day-date">{label(d.date)}</span>
                <span className="day-notes">
                  {d.list.map((t) => (
                    <span key={t.id} className="day-item">
                      <span className="day-note">{t.note || "—"}</span>
                      {d.list.length > 1 && <span className="day-amt">{fmtMoney(t.amount, locale)}</span>}
                    </span>
                  ))}
                </span>
                <span className="day-total">{fmtMoney(r2(d.total), locale)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Style() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600&display=swap');

      .ledger-app {
        --ink:#1F2A3C; --paper:#F6F1E1; --cover:#1B3B2F; --cover-light:#25493A;
        --gold:#B8863B; --income:#2F7D53; --expense:#A6432C; --line:#DDD3B8; --muted:#6B6152;
        font-family:'Inter',sans-serif; color:var(--ink); background:var(--paper);
        border-radius:14px; overflow:hidden; max-width:920px; margin:0 auto;
        box-shadow:0 1px 3px rgba(0,0,0,0.08); border:1px solid var(--line);
      }
      .ledger-loading { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; padding:60px 20px; color:var(--muted); }
      .spin { animation: spin 1s linear infinite; }
      @keyframes spin { to { transform: rotate(360deg); } }

      .cover { background:linear-gradient(160deg,var(--cover),var(--cover-light)); color:#F3EEDD; padding:22px 24px; display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; }
      .cover-title { display:flex; align-items:center; gap:12px; }
      .cover-title h1 { font-family:'Fraunces',serif; font-weight:600; font-size:1.5rem; margin:0; letter-spacing:0.2px; }
      .version-badge { font-family:'IBM Plex Mono',monospace; font-size:0.62rem; font-weight:600; vertical-align:middle; margin-left:6px; padding:2px 7px; border-radius:999px; border:1px solid rgba(255,255,255,0.35); color:#E9D9A6; letter-spacing:0.04em; }
      .cover-title p { margin:2px 0 0; font-size:0.78rem; color:#C9C1A4; }
      .year-switch { display:flex; align-items:center; gap:10px; }
      .year-switch button { background:rgba(255,255,255,0.1); border:1px solid rgba(255,255,255,0.2); color:#F3EEDD; border-radius:8px; padding:5px; cursor:pointer; display:flex; }
      .year-switch button:hover { background:rgba(255,255,255,0.2); }
      .year-num { font-family:'IBM Plex Mono',monospace; font-size:1rem; min-width:44px; text-align:center; }
      .year-total { text-align:right; }
      .year-total-label { display:block; font-size:0.7rem; color:#C9C1A4; text-transform:uppercase; letter-spacing:0.08em; }
      .year-total-num { font-family:'IBM Plex Mono',monospace; font-size:1.3rem; font-weight:600; }
      .year-total-num.pos { color:#8FD4AC; } .year-total-num.neg { color:#E2917E; }

      .controls-bar { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; padding:10px 20px; background:#FBF8EE; border-bottom:1px solid var(--line); }
      .control-group { display:flex; align-items:center; gap:6px; color:var(--muted); }
      .control-group select { border:1px solid var(--line); border-radius:7px; padding:5px 8px; font-family:'Inter',sans-serif; font-size:0.78rem; background:#fff; color:var(--ink); cursor:pointer; max-width:150px; }
      .icon-btn.small { padding:5px; }
      .icon-btn.tiny { padding:3px; background:transparent; }
      .icon-btn.tiny:hover { background:rgba(0,0,0,0.06); }
      .confirm-inline { display:flex; gap:4px; align-items:center; }
      .mini-danger { background:var(--expense); color:#fff; border:none; border-radius:6px; padding:5px 9px; font-size:0.72rem; font-weight:600; cursor:pointer; }
      .mini-ghost { background:transparent; border:1px solid var(--line); border-radius:6px; padding:5px 9px; font-size:0.72rem; cursor:pointer; color:var(--muted); }
      .mini-btn { display:flex; align-items:center; gap:5px; border:1px solid var(--line); background:#fff; border-radius:7px; padding:6px 11px; font-size:0.76rem; font-weight:600; color:var(--ink); cursor:pointer; }
      .mini-btn:hover { background:#F1ECDB; }

      .demo-banner { display:flex; align-items:center; justify-content:space-between; gap:10px; background:#EAF0F6; color:#2C4A66; font-size:0.8rem; padding:7px 20px; }
      .save-banner { background:#F6E3D6; color:#7A3B1E; font-size:0.8rem; padding:8px 20px; }
      .import-banner { display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:0.8rem; padding:7px 20px; }
      .import-banner.success { background:#E4F2E9; color:#1F6E5C; }
      .import-banner.error { background:#F6E5DF; color:#7A3B1E; }

      .tabbar { display:flex; gap:4px; padding:10px 20px 0; background:var(--paper); }
      .tabbar button { display:flex; align-items:center; gap:6px; border:none; background:transparent; color:var(--muted); font-family:'Inter',sans-serif; font-weight:600; font-size:0.85rem; padding:8px 14px; border-radius:8px 8px 0 0; cursor:pointer; }
      .tabbar button.active { background:#fff; color:var(--cover); box-shadow:0 -1px 0 var(--line) inset; }

      .body { display:flex; background:#fff; }
      .month-tabs { position:relative; display:flex; flex-direction:column; width:112px; flex-shrink:0; background:#FBF8EE; border-right:1px solid var(--line); padding:10px 0; }
      .month-tab { display:flex; flex-direction:column; align-items:flex-start; gap:2px; border:none; background:transparent; padding:9px 14px; cursor:pointer; border-left:3px solid transparent; }
      .month-tab .mt-name { font-family:'Fraunces',serif; font-size:0.85rem; color:var(--ink); }
      .month-tab .mt-net { font-family:'IBM Plex Mono',monospace; font-size:0.68rem; color:var(--muted); }
      .month-tab .mt-net.pos { color:var(--income); } .month-tab .mt-net.neg { color:var(--expense); }
      .month-tab.active { background:#fff; border-left-color:var(--gold); }
      .month-tab.active .mt-name { color:var(--cover); font-weight:600; }
      .month-tab:hover { background:#F2ECD8; }

      .page { flex:1; padding:20px 22px 26px; min-width:0; }
      .page-head { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:14px; }
      .page-head h2 { font-family:'Fraunces',serif; font-size:1.25rem; margin:0; }
      .summary-chips { display:flex; gap:8px; flex-wrap:wrap; }
      .chip { font-family:'IBM Plex Mono',monospace; font-size:0.72rem; padding:4px 10px; border-radius:999px; background:#F1ECDB; color:var(--muted); }
      .chip.income { color:var(--income); } .chip.expense { color:var(--expense); }
      .chip.net.pos { background:#E4F2E9; color:var(--income); } .chip.net.neg { background:#F6E5DF; color:var(--expense); }

      .weekday-row { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); margin-bottom:4px; }
      .weekday { text-align:center; font-size:0.68rem; color:var(--muted); text-transform:uppercase; letter-spacing:0.06em; padding-bottom:4px; }
      /* minmax(0,1fr): a plain 1fr column cannot shrink below its widest amount, so on a phone the week came to 527px on a 357px page and Saturday was cut off. */
      .calendar { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:5px; }
      .cell { aspect-ratio:1/1; border:1px solid var(--line); border-radius:8px; background:#fff; display:flex; flex-direction:column; align-items:flex-start; padding:6px; cursor:pointer; position:relative; min-height:56px; min-width:0; overflow:hidden; }
      .cell:hover { border-color:var(--gold); background:#FBF7EA; }
      .cell.empty { border:none; background:transparent; cursor:default; }
      .cell.today { border-color:var(--cover); border-width:2px; }
      .cell-day { font-family:'IBM Plex Mono',monospace; font-size:0.72rem; color:var(--muted); }
      .cell-amount { font-family:'IBM Plex Mono',monospace; font-size:0.66rem; font-weight:600; margin-top:auto; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .cell-amount.pos { color:var(--income); } .cell-amount.neg { color:var(--expense); }
      .cell-dots { display:flex; gap:2px; margin-top:2px; }
      .dot { width:5px; height:5px; border-radius:50%; }

      .insights { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:16px; }
      .panel { border:1px solid var(--line); border-radius:10px; padding:14px 16px; background:#fff; }
      .panel.wide { grid-column:1 / -1; }
      .panel h3 { font-family:'Fraunces',serif; font-size:1rem; margin:0 0 8px; }
      .empty-note { color:var(--muted); font-size:0.85rem; }
      .h3-note { font-family:'Inter',sans-serif; font-size:0.72rem; font-weight:500; color:var(--muted); margin-left:10px; white-space:nowrap; }
      /* The simple statistics: big type, plain words, one thing a line. */
      .simple { display:flex; flex-direction:column; gap:16px; }
      .simple .panel h3 { font-size:1.2rem; margin-bottom:12px; }
      .big3 { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; margin-bottom:14px; }
      .big { border-radius:10px; padding:12px 14px; background:#FBF8EE; border:1px solid var(--line); min-width:0; }
      .big-label { display:block; font-size:0.95rem; color:var(--muted); margin-bottom:2px; }
      .big-num { display:block; font-family:'IBM Plex Mono',monospace; font-size:1.45rem; font-weight:600; color:var(--ink); overflow-wrap:anywhere; }
      .big.in { border-left:5px solid var(--income); } .big.out { border-left:5px solid var(--expense); }
      .big.left.pos { background:#E4F2E9; } .big.left.neg { background:#F6E5DF; }
      .say { margin:0; display:flex; flex-direction:column; gap:6px; font-size:1.05rem; line-height:1.45; color:var(--ink); }
      .say p { margin:0; }
      .say .quiet { color:var(--muted); font-size:0.95rem; }
      .cats { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:6px; }
      .cat-row { display:grid; grid-template-columns:36px minmax(0,1fr) auto 18px; grid-template-rows:auto auto; column-gap:12px; row-gap:6px; align-items:center; width:100%; border:1px solid var(--line); border-radius:10px; background:#fff; padding:10px 12px; cursor:pointer; text-align:left; font:inherit; color:var(--ink); }
      .cat-row:hover { border-color:var(--gold); background:#FBF7EA; }
      .cat-row .entry-icon { width:36px; height:36px; grid-row:1 / span 2; }
      .cat-name { font-size:1.02rem; font-weight:600; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .cat-amt { font-family:'IBM Plex Mono',monospace; font-size:1.02rem; font-weight:600; text-align:right; }
      .cat-go { grid-row:1 / span 2; grid-column:4; color:var(--muted); }
      .cat-bar { grid-column:2 / span 2; display:flex; align-items:center; gap:8px; }
      .cat-track { display:block; flex:1; height:8px; border-radius:4px; background:#F1ECDB; overflow:hidden; }
      .cat-fill { display:block; height:100%; border-radius:4px; }
      .cat-pct { font-size:0.85rem; color:var(--muted); width:38px; text-align:right; }
      .m-short { display:none; }
      .year-table { width:100%; border-collapse:collapse; font-size:1rem; }
      .year-table th { text-align:right; font-weight:600; font-size:0.85rem; color:var(--muted); padding:6px 8px; border-bottom:1px solid var(--line); }
      .year-table th:first-child, .year-table td:first-child { text-align:left; }
      .year-table td { padding:0; border-bottom:1px solid #EFE8D4; }
      .year-table td > button { display:block; width:100%; border:none; background:transparent; font:inherit; color:inherit; text-align:inherit; padding:9px 8px; cursor:pointer; }
      .year-table tr:hover td { background:#FBF7EA; }
      .year-table tr.here td { background:#FFF6DD; font-weight:600; }
      .year-table tr.later td { color:#B5AC98; }
      .year-table .num { font-family:'IBM Plex Mono',monospace; text-align:right; white-space:nowrap; }
      .year-table .num.pos { color:var(--income); } .year-table .num.neg { color:var(--expense); }
      .year-table tfoot td { padding:10px 8px; font-weight:600; border-bottom:none; border-top:2px solid var(--line); }
      .more-btn { align-self:center; display:flex; align-items:center; gap:8px; border:1px solid var(--line); background:#fff; color:var(--ink); border-radius:10px; padding:12px 20px; font:inherit; font-size:1rem; font-weight:600; cursor:pointer; }
      .more-btn:hover { background:#F1ECDB; }
      .hint.center { text-align:center; }
      .stat-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px; }
      .stat { display:flex; flex-direction:column; gap:2px; padding:10px 12px; border-radius:8px; background:#FBF8EE; border:1px solid var(--line); min-width:0; }
      .stat-label { font-size:0.68rem; color:var(--muted); text-transform:uppercase; letter-spacing:0.05em; }
      .stat-value { font-family:'IBM Plex Mono',monospace; font-size:1.05rem; font-weight:600; color:var(--ink); }
      .stat-sub { font-size:0.72rem; color:var(--muted); overflow:hidden; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow-wrap:anywhere; }
      .pie-wrap { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
      .legend { list-style:none; margin:0; padding:0; flex:1; min-width:160px; }
      .legend li { display:flex; align-items:center; gap:8px; font-size:0.78rem; padding:3px 0; }
      .legend li { padding:0; }
      .leg-row { display:flex; align-items:center; gap:8px; width:100%; border:none; background:transparent; font:inherit; font-size:0.78rem; padding:5px 6px; margin:0 -6px; border-radius:6px; cursor:pointer; text-align:left; color:inherit; box-sizing:content-box; }
      .leg-row:hover { background:#F6F1E1; }
      .leg-go { color:var(--muted); flex-shrink:0; }
      .hint { font-size:0.72rem; color:var(--muted); margin:8px 0 0; }
      .cat-head { display:flex; align-items:center; gap:8px; }
      .cat-summary { font-size:0.8rem; color:var(--muted); margin:0 0 12px; }
      .day-list { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:6px; }
      .day-row { display:flex; align-items:flex-start; gap:10px; width:100%; border:1px solid var(--line); border-radius:9px; background:#fff; padding:8px 10px; cursor:pointer; font:inherit; text-align:left; color:var(--ink); }
      .day-row:hover { border-color:var(--gold); background:#FBF7EA; }
      .day-date { font-family:'IBM Plex Mono',monospace; font-size:0.74rem; color:var(--muted); width:92px; flex-shrink:0; padding-top:1px; }
      .day-notes { flex:1; min-width:0; display:flex; flex-direction:column; gap:2px; }
      .day-item { display:flex; gap:8px; font-size:0.8rem; }
      .day-note { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .day-amt { font-family:'IBM Plex Mono',monospace; font-size:0.72rem; color:var(--muted); }
      .day-total { font-family:'IBM Plex Mono',monospace; font-size:0.82rem; font-weight:600; color:var(--expense); }
      .swatch { width:9px; height:9px; border-radius:50%; flex-shrink:0; }
      .leg-name { flex:1; color:var(--ink); }
      .leg-val { font-family:'IBM Plex Mono',monospace; color:var(--muted); }
      .leg-pct { font-family:'IBM Plex Mono',monospace; color:var(--muted); width:32px; text-align:right; }

      .modal-backdrop { position:fixed; inset:0; background:rgba(27,31,23,0.5); display:flex; align-items:center; justify-content:center; padding:16px; z-index:50; }
      .modal { background:#fff; border-radius:14px; width:100%; max-width:440px; max-height:88vh; overflow-y:auto; padding:0 20px 20px; }
      .modal.small { max-width:360px; }
      /* The title and its X stay at the top while a long list scrolls under them. */
      .modal-head { position:sticky; top:0; z-index:3; background:#fff; display:flex; align-items:center; justify-content:space-between; gap:10px; padding:18px 0 10px; margin-bottom:10px; border-bottom:1px solid var(--line); }
      .modal-head h3 { font-family:'Fraunces',serif; font-size:1.05rem; margin:0; min-width:0; overflow-wrap:break-word; }
      .modal-head .icon-btn { flex-shrink:0; }
      .icon-btn { border:none; background:#F1ECDB; border-radius:7px; padding:6px; cursor:pointer; color:var(--ink); display:flex; }
      .icon-btn:hover { background:var(--line); }

      .entry-list { list-style:none; margin:0 0 14px; padding:0; display:flex; flex-direction:column; gap:6px; }
      .entry { display:flex; align-items:center; gap:8px; border:1px solid var(--line); border-radius:9px; padding:7px 9px; }
      .entry-icon { width:26px; height:26px; border-radius:50%; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
      .entry-info { display:flex; flex-direction:column; flex:1; min-width:0; }
      .entry-cat { font-size:0.8rem; font-weight:600; }
      .entry-note { font-size:0.72rem; color:var(--muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .entry-amt { font-family:'IBM Plex Mono',monospace; font-size:0.82rem; font-weight:600; }
      .entry-amt.pos { color:var(--income); } .entry-amt.neg { color:var(--expense); }
      .entry-actions { display:flex; gap:4px; }

      .form { border-top:1px solid var(--line); padding-top:12px; }
      .type-toggle { display:flex; gap:6px; margin-bottom:10px; }
      .type-toggle button { flex:1; border:1px solid var(--line); background:#fff; padding:8px; border-radius:8px; cursor:pointer; font-weight:600; font-size:0.82rem; color:var(--muted); }
      .type-toggle button.active.exp { background:#F6E5DF; color:var(--expense); border-color:var(--expense); }
      .type-toggle button.active.inc { background:#E4F2E9; color:var(--income); border-color:var(--income); }

      .cat-grid { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; }
      .cat-pill { display:flex; align-items:center; gap:5px; border:1px solid var(--line); background:#fff; color:var(--ink); font-size:0.72rem; padding:6px 10px; border-radius:999px; cursor:pointer; }
      .cat-pill.active { color:#fff; }

      .form-row { display:flex; gap:10px; margin-bottom:12px; }
      .form-row label { display:flex; flex-direction:column; gap:4px; font-size:0.72rem; color:var(--muted); font-weight:600; }
      .form-row label.grow { flex:1; }
      .amount-input { display:flex; align-items:center; border:1px solid var(--line); border-radius:8px; padding:0 8px; width:110px; }
      .amount-input span { color:var(--muted); font-family:'IBM Plex Mono',monospace; }
      .amount-input input { border:none; outline:none; padding:8px 4px; width:100%; font-family:'IBM Plex Mono',monospace; font-size:0.9rem; }
      .form-row input[type=text] { border:1px solid var(--line); border-radius:8px; padding:8px 10px; font-family:'Inter',sans-serif; font-size:0.85rem; outline:none; width:100%; box-sizing:border-box; }
      .form-row input:focus, .amount-input:focus-within { border-color:var(--cover); }

      .form-actions { display:flex; justify-content:flex-end; gap:8px; }
      .form-actions .primary { display:flex; align-items:center; gap:6px; background:var(--cover); color:#fff; border:none; padding:9px 16px; border-radius:8px; font-weight:600; font-size:0.85rem; cursor:pointer; }
      .form-actions .primary:hover { background:var(--cover-light); }
      .form-actions .ghost { background:transparent; border:1px solid var(--line); color:var(--muted); padding:9px 14px; border-radius:8px; cursor:pointer; font-size:0.85rem; }

      button:focus-visible, .cell:focus-visible, select:focus-visible { outline:2px solid var(--gold); outline-offset:2px; }

      @media (max-width:640px) {
        .body { flex-direction:column; }
        .month-tabs { flex-direction:row; width:100%; overflow-x:auto; border-right:none; border-bottom:1px solid var(--line); }
        .month-tab { border-left:none; border-bottom:3px solid transparent; flex-shrink:0; }
        .month-tab.active { border-bottom-color:var(--gold); }
        .insights { grid-template-columns:1fr; }
        .cover { padding:18px; }
        .year-total { text-align:left; }
        .controls-bar { justify-content:flex-start; }
        .page { padding:14px 10px 20px; }
        .calendar { gap:3px; }
        .cell { min-height:0; padding:3px 4px; border-radius:6px; }
        .cell-amount { font-size:0.5rem; letter-spacing:-0.02em; }
        .cell-dots { display:none; }
        .stat-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
        .big3 { grid-template-columns:1fr; gap:8px; }
        .tabbar { overflow-x:auto; }
        .tabbar button { flex-shrink:0; padding:8px 10px; }
        .big { display:flex; align-items:baseline; justify-content:space-between; gap:10px; padding:10px 12px; }
        .big-num { font-size:1.25rem; }
        .year-table { font-size:0.88rem; }
        .year-table .num { font-size:0.8rem; letter-spacing:-0.02em; }
        .year-table td > button, .year-table th, .year-table tfoot td { padding-left:3px; padding-right:3px; }
        .year-table th { font-size:0.75rem; }
        .m-long { display:none; } .m-short { display:inline !important; }
        .cat-name { white-space:normal; overflow-wrap:anywhere; }
      }
    `}</style>
  );
}