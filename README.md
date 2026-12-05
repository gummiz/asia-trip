# Asia 2026/27

Static, password-encrypted travel-day app for GitHub Pages (https://gummiz.github.io/asia-trip/). No dependencies, no build step. The plan lives in `trip.enc.json`, encrypted with AES-GCM; the browser decrypts it after you enter the password.

## Update the plan

1. Edit `trip.json` (local only, git-ignored).
2. `node scripts/crypt.mjs encrypt`
3. Commit and push `trip.enc.json`.

## Restore trip.json

`node scripts/crypt.mjs decrypt` rebuilds `trip.json` from `trip.enc.json`. It refuses to overwrite an existing file unless you add `--force`.

## Password

Set `TRIP_PASSWORD`, or put it in `.trip-password` (git-ignored, never commit it).

## Preview a day

Append `?date=YYYY-MM-DD` to the URL to pretend it is that day.
