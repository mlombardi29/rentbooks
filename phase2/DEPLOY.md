# Phase 2 backend — deploy guide

This is the first slice of Phase 2: a real backend so books persist and sync
across devices, replacing the browser-only storage from Phase 1. It's a
Google Apps Script Web App backed by a Google Sheet — free, no server to
maintain, and good enough at this scale. (In the app itself this is only
ever called "the secure database" — the implementation detail doesn't need
to be user-facing.)

Login is **passwordless** (a "magic link" emailed to you): no password is
ever stored or transmitted. This is a deliberate choice — a spreadsheet
backend is not a place to safely store password hashes, and passwordless
is simpler and arguably safer for a product at this stage.

This part requires a few manual steps in your own Google account — Apps
Script deployments need interactive authorization, so I can't do this half
for you. Here's exactly what to do:

## 1. Create the backend

1. Go to [script.google.com](https://script.google.com) → **New project**.
   (You do **not** need to create a Google Sheet first — this is a standalone
   script, not one attached to a Sheet via Extensions. The code creates its
   own backing spreadsheet automatically the first time it runs and remembers
   its ID in Script Properties, so there's nothing to set up by hand.)
2. Delete the placeholder code, paste in the contents of `phase2/Code.gs`
   from this repo.
3. **Project Settings** (gear icon) → **Script Properties** → add:
   - `APP_URL` — where the frontend lives, e.g. `https://mlombardi29.github.io/rentbooks/`
   - `ADMIN_EMAIL` — the email that should see the admin view (your email)
4. **Deploy → New deployment → Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Authorize when prompted (it'll warn "Google hasn't verified this app" —
   that's expected for a personal script; click through **Advanced → Go to
   [project] (unsafe)**).
6. Copy the **Web app URL** it gives you (ends in `/exec`). Send it to me
   and I'll wire the frontend to it.

## 2. What's already handled

The spreadsheet itself, and the sheets inside it (`Users`, `MagicLinks`,
`Sessions`, `Books`), are created automatically the first time the script
runs — nothing to set up by hand. You'll see a new Script Property called
`SHEET_ID` appear after the first real request; that's the spreadsheet it
created for itself. (If you want to look at the data directly, open
[Google Sheets](https://sheets.google.com) and you'll find it there, named
"Rentbooks Data".)

## 3. Status: wired in

`index.html` now points at your deployed Web App URL (see `GAS_URL` near the
top of the `STORE` section) and calls it for "email me a link" sign-in,
loading/saving your book (`getBook`/`saveBook`), and logout. The frontend
was tested against a simulated version of your backend's responses — this
sandbox can't reach `script.google.com` at all (it's outside the network
policy here), so the real request/response round trip over the actual
internet has not been verified by me. **Test it yourself once, in a real
browser:** open the GitHub Pages link, "Continue with email," check that
the email arrives, click it, confirm you land back in the app signed in.
If anything goes wrong, the browser console (F12 → Console) will usually
show why — a CORS error is the most likely failure mode; paste it to me
and I'll adjust the request shape.

The admin view (`adminUsers` + `adminDigest` — who's signed up, which bank
formats need attention) is now wired up end to end: sign in with the email
you set as `ADMIN_EMAIL`, and an **Admin** link appears in the sidebar.
Anyone else who navigates there just sees "this account doesn't have admin
access" — the check happens server-side against `ADMIN_EMAIL`, not in the
frontend.

## If you change Code.gs

Anything you (or I) change in `phase2/Code.gs` only takes effect once you
paste the update into the Apps Script editor and create a new deployment
(or update the existing one) — edits to the file in this repo don't reach
your live script by themselves.
