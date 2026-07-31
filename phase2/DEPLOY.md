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

The sheets (`Users`, `MagicLinks`, `Sessions`, `Books`) are created
automatically the first time the script runs — nothing to set up in the
spreadsheet by hand.

## 3. What's next once you send me the URL

I'll wire `index.html` to call it: replace the current browser-only signup/
login with "email me a link," add a `secureStore` that loads/saves your
book via `getBook`/`saveBook`, and build the admin view (`adminUsers` +
`adminDigest`, already implemented server-side above) so you can see who's
signed up and which bank formats need attention.

## Known risk to watch for

Apps Script Web Apps deployed with "Anyone" access typically respond to
cross-origin `fetch()` calls without extra configuration, which is what the
frontend will rely on. If you deploy this and something doesn't load, the
most likely cause is a CORS error in the browser console — tell me what it
says and I'll adjust the request shape (there are a couple of known
workarounds if the default doesn't work).
