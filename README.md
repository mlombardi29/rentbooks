# Rentbooks

Simple books for rental properties. **Scoped to Canada** — categories, line
numbers, and summaries map to CRA Form T776 (personal) / GIFI (corporate).
Not built for or tested against any other country's tax rules. Upload your
bank statements, confirm how each transaction should be categorized, and get
the exact figures your accountant or tax software will ask for at year-end.

**This is a demo / MVP.** It runs entirely in the browser with no server. It is
a bookkeeping aid, **not tax advice** — see the disclaimer below.

---

## Try it

Open `index.html` in a browser, or visit the GitHub Pages link once deployed.
Three ways in:

- **Explore the demo** — a fully worked example portfolio (Sam Kaur, three
  Ontario properties). Nothing is saved; refresh to reset. Send this link to
  anyone and they can click around immediately, no signup, no upload.
- **Create an account** — walk through adding your own properties and how money
  flows for each, then upload real statements.
- **Log in** — return to books you've already started.

In this MVP, accounts and books are stored **in your own browser** (nothing
leaves your device). Clearing your browser data clears your books, and they
don't sync across devices. That changes in Phase 2 (below).

---

## Deploying to GitHub Pages

This is a single self-contained file — no build step, no dependencies to
install.

1. Push this repo to GitHub.
2. Repo **Settings → Pages**.
3. Under **Source**, choose **Deploy from a branch**, pick your branch, folder
   **`/ (root)`**, and Save.
4. Your link will be `https://<username>.github.io/<repo>/` within a minute or
   two.

Everything — React, the JSX-like templating helper, and the spreadsheet-reading
library — is inlined directly in `index.html`. There's no CDN dependency and no
external network call, so it works offline and behind restrictive firewalls.

---

## Supported banks (import)

The tool reads **CSV** files, plus **Excel** (`.xls` / `.xlsx`) since some banks
and property managers export those. It **rejects** PDF, Quicken (`.qfx`) and
OFX files with a clear message — those formats can't be read reliably, and a bad
read is worse than no read.

| Source | Status |
|---|---|
| **TD** — chequing & Visa | ✅ Supported |
| **Wealthsimple** — cash/chequing | ✅ Supported |
| **Scotiabank** | 🟡 Provisional — layout known, needs a fuller sample to verify credits/refunds |
| **CIBC, RBC, BMO** | 🚧 In development — use the **manual column mapper** in the meantime (works today, one setup step) |
| **Property-manager owner statements** | ✅ via the generic mapper — map your columns and account codes once, saved for next time |

If your bank isn't recognized, the app doesn't give up: it shows a **column
mapper** where you point out which column is the date, the description, and the
amount. It also flags the account so the formats can be added properly later.

---

## What it does

- **Reads every transaction** and makes sure each one is accounted for.
- **Detects the date format per file** (some banks write `2026-06-01`, others
  write `06/19/2026` — and the same bank can differ between chequing and Visa).
  Ambiguous files ask you once and remember.
- **Categorizes** using merchant rules (Enbridge → Utilities, City of Hamilton →
  Property taxes, etc.) and learns your corrections.
- **Flags offsetting pairs** — a deposit immediately reversed a few days later is
  proposed for netting, not silently counted as both income and expense.
- **Handles three rent channels** — direct, through a property manager, or via a
  payment processor — because rent doesn't always arrive the same way.
- **Produces T776 / GIFI-style summaries** mapped to the correct line numbers,
  validated against a real filed return.

## Tax framing — important

The app **documents** your numbers and shows which line of the government form
each category corresponds to. It does **not** tell you how to file. Category
suggestions and the current-vs-capital walkthrough are framed as *"here's what
your accountant or tax software will ask you"* — questions to arrive prepared
for, not answers. **Rentbooks does not provide tax advice.** Confirm everything
with a qualified accountant before filing.

---

## Roadmap

**Phase 1 (this release)** — demo, signup, per-property onboarding, CSV/Excel
upload + parsing + review + categorization + year-end summaries, all in-browser.

**Phase 2** — storage moves to a **secure database** so books persist and sync
across devices. Adds:
- Email/password login with password reset.
- Optional "Sign in with Google" alongside email/password.
- **Admin view** — see everyone who's signed up, manage accounts, and get a
  digest of any bank/card an account reported that isn't validated yet, so
  unsupported formats can be tracked down and added.

The app already talks to storage through a single interface, so Phase 2 slots in
behind the existing screens without rewriting them.

---

## Architecture notes (for whoever maintains this)

- Single file, no build. UI is React (inlined) with `htm` for JSX-like syntax
  (no Babel, no bundler). Excel reading via SheetJS (inlined).
- All data access goes through one `Store` object. `demoStore` is in-memory and
  reseeds on load; `localStore` persists to `localStorage`. A backend-database
  store will implement the same interface in Phase 2.
- Parsers live in the `parsers` section: file-type sniffing by magic bytes,
  per-bank format detection, date-format inference, categorization rules, and
  offset-pair detection. This is the part to extend when adding a bank.
- The T776 line map is in `T776_LINES`, validated against a real 2025 filing.
- **Cash view vs. tax view**: `propFinancials(p, cash)` is the single place that
  derives the difference — currently just mortgage principal (real cash out,
  not a deductible expense). If more cash/tax gaps get modeled (CCA add-back,
  accrual timing), they belong there too, not scattered per-view.
- **Mortgage interest/principal split**: a bank statement's mortgage payment
  line is always principal + interest combined, never one or the other — see
  `estimateMortgageSplit` / `roughMortgageSplit` / `ytdPrincipalEstimate`. With
  a mortgage's starting balance, rate, and start date on file (`Property.mortgage`,
  captured via the property page), the split is a real amortization estimate;
  without it, a low-confidence rough placeholder is used instead. Either way
  it's flagged `estimated:true` and surfaced as a caveat in Tax Time — never
  presented as authoritative. Reconciling against the lender's year-end
  statement is a real Phase-2 feature, not yet built.
