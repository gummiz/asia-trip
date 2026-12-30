# Asia 2026/27

Static, password-encrypted travel-day app (https://gummiz.github.io/asia-trip/). The plan lives in three Notion databases (Trip Days, Trip Plan Items, Trip Tickets). A GitHub Action reads them, encrypts the result with AES-GCM and deploys it to Pages; the browser decrypts it after you enter the password. No dependencies, no data commits.

## Deploy

The "Deploy" workflow runs on push to `main`, on the "Run workflow" button, and daily at 23:00 UTC (06:00 Indochina, 07:00 Taipei). Static texts (countries, checklists, title) live in `trip-base.json`.

## Required settings (repo Settings)

- Secrets: `NOTION_TOKEN`, `TRIP_PASSWORD`, optional `TRIP_NOTION_URL`
- Variables: `NOTION_DAYS_DB`, `NOTION_ITEMS_DB`, `NOTION_TICKETS_DB` (database IDs)
- Pages source: GitHub Actions

## Build locally

```sh
NOTION_TOKEN=... TRIP_PASSWORD=... NOTION_DAYS_DB=... NOTION_ITEMS_DB=... NOTION_TICKETS_DB=... node scripts/build-from-notion.mjs
python3 -m http.server -d dist
```

## Restore trip.json

Download the live data first (`curl -o trip.enc.json https://gummiz.github.io/asia-trip/trip.enc.json`), then `node scripts/crypt.mjs decrypt` rebuilds `trip.json` from it (password via `TRIP_PASSWORD` or `.trip-password`). It refuses to overwrite an existing file unless you add `--force`.

## Plan and Full day

A plan item linked through `Day` is always shown. An item linked through `Full day` instead is an extra stop: it only appears after tapping "Full day" on that day. `Theme` (Food, Nature, Art, Culture, Background) adds a label. Both kinds share `Order`.

## Notes

The `Notes` column of a plan item puts small icons beside its title; tapping one opens the text in a speech bubble. One note per line, `Kind: text`. Kinds: `Touristy` (camera), `Meat` (drumstick), `Good to know` (i). A line without a known kind becomes a "Good to know" note.

## Sections

The `Section` column groups neighbouring items of a day (by `Order`) under their own heading, for example a New Year's Eve plan or a set of night markets to pick from. Items without a section stay in the normal list.

## Preview a day

Append `?date=YYYY-MM-DD` to the URL to pretend it is that day.

## Forecast

Each day shows one line of weather for its `Place` (the last one in "A → B"), loaded in the browser from Open-Meteo without a key. It covers the next 16 days and is kept on the phone for offline use. Days further out, and places the geocoder does not know, show nothing.
