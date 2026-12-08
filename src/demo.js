// Made-up entries for demo mode (?demo): about two years of an ordinary
// household, from 1 January last year up to today, so every chart and number
// has something in it. The same every time (a fixed seed), so a bug seen once
// can be seen again. November and December have the extra spending they
// usually do (sales, presents, the holidays) to check those months with.

function seeded(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad2 = (n) => String(n).padStart(2, "0");

export function demoEntries(today = new Date()) {
  const rnd = seeded(20261208);
  const between = (a, b) => Math.round((a + rnd() * (b - a)) * 100) / 100;
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const out = [];
  let n = 0;
  const add = (date, type, categoryId, amount, note) =>
    out.push({ id: `demo-${String(++n).padStart(5, "0")}`, date, type, categoryId, amount, note });

  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  for (let d = new Date(today.getFullYear() - 1, 0, 1); d <= end; d.setDate(d.getDate() + 1)) {
    const y = d.getFullYear(), m = d.getMonth(), day = d.getDate(), wd = d.getDay();
    const date = `${y}-${pad2(m + 1)}-${pad2(day)}`;
    const holidays = m === 11 && day >= 10 && day <= 24;

    // Once a month
    if (day === 1) add(date, "income", "salary", 2150, "Salary");
    if (day === 2) add(date, "expense", "rent", 650, "Rent");
    if (day === 5) add(date, "expense", "utilities", between(38, 95), m < 3 || m > 9 ? "Electricity (heating)" : "Electricity");
    if (day === 12) add(date, "expense", "utilities", 24.9, "Phone and internet");
    if (day === 18 && m % 2 === 0) add(date, "expense", "utilities", between(18, 32), "Water");
    if (day === 28) add(date, "income", "savings", between(2.1, 4.8), "Interest");
    if (day === 20 && m === 11) add(date, "income", "salary", 1075, "Christmas bonus");

    // Most weeks
    if ((wd === 2 || wd === 6) || rnd() < 0.08) add(date, "expense", "food", between(14, 78), pick(["Groceries", "Supermarket", "Weekly shop", "Λαϊκή αγορά"]));
    if (wd >= 1 && wd <= 5 && rnd() < 0.55) add(date, "expense", "food", between(1.6, 3.8), pick(["Coffee", "Bakery", "Freddo espresso"]));
    if (wd >= 1 && wd <= 5 && rnd() < 0.4) add(date, "expense", "transport", 1.2, "Bus ticket");
    if (rnd() < 0.09) add(date, "expense", "transport", between(38, 62), "Fuel");
    if ((wd === 5 || wd === 6) && rnd() < 0.5) add(date, "expense", "fun", between(9, 58), pick(["Dinner out", "Cinema", "Drinks with friends", "Souvlaki", "Concert"]));
    if (rnd() < 0.04) add(date, "expense", "health", between(6, 34), pick(["Pharmacy", "Vitamins"]));
    if (rnd() < 0.05) add(date, "expense", "shopping", between(15, 120), pick(["Clothes", "Shoes", "Books", "Kitchen things"]));
    if (rnd() < 0.03) add(date, "expense", "other_exp", between(5, 40), pick(["Gift", "Haircut", "Post office"]));
    if (rnd() < 0.015) add(date, "income", "other_inc", between(20, 150), pick(["Sold old bike", "Refund", "Paid back by a friend"]));

    // Now and then
    if (m === 2 && day === 14) add(date, "expense", "health", 60, "Dentist");
    if (m === 6 && day === 15) add(date, "expense", "fun", 340, "Summer trip");
    if (m === 7 && day === 3) add(date, "expense", "transport", 180, "Ferry tickets");

    // November and December
    if (m === 10 && day === 28 - ((y * 3) % 7)) add(date, "expense", "shopping", between(180, 320), "Black Friday sales");
    if (holidays && rnd() < 0.45) add(date, "expense", "shopping", between(20, 95), pick(["Christmas present", "Present for mum", "Decorations"]));
    if (m === 11 && day === 24) add(date, "expense", "food", between(90, 140), "Christmas Eve dinner shopping");
    if (m === 11 && day === 31) add(date, "expense", "fun", between(60, 110), "New Year's Eve");
  }
  return out;
}
