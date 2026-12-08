# Simple Ledger for everyday bills

## Version 2

- **Try it with made-up entries:** open the app with `?demo` at the end of the address (for example `http://localhost:5173/?demo`).
  About two years of fake entries are kept under their own storage keys, so real entries are never read or written.
  "Reset demo data" puts them back as they were.
- **Saving never loses entries:** each save adds, edits or deletes one entry in what is stored (other tabs' entries are kept),
  stored data that cannot be read is never written over, and the first time Version 2 opens it keeps a copy of the entries
  (`ledger_transactions_v1_backup_before_v2`).
- **Tests:** `npm test` (the saving rules, run on test entries in the form Version 1 stored them).
- **Statistics, made easy:** the month in three big numbers (money in, money out, left over) and plain sentences, where the
  money went as one line a category (tap for the days), the year as a table of months; the detailed charts under "Show more charts".
