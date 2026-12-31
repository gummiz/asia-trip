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

## How a day is arranged

The page shows the recommendation first: one line per stop, details on tap. The Notion texts decide what goes where, no extra column needed.

- **Plan**: every item linked through `Day`, in `Order`.
- **If you have time**: items linked through `Full day`, and items whose `Time` says "option", "instead of ..." or "If there is energy left". `Theme` shows as a small label.
- **Good to know**: items whose `Time` starts with "Any time", and `Day` items with the theme Background.
- **Pick one**: in a `Section` whose name contains "pick one", the item with "first choice" in `Time` (else the first) stays in the plan, the others sit behind "Or one of these".
- **Summary**: an item whose name ends in "in short" becomes the intro of its section, or of the day when it has no section. Keep it to two or three sentences.
- A day with only extras shows them as a suggestion.

On the current day the stop that has started is marked "Now" and opened, the following one "Next", and finished stops fold into "Earlier". The start comes from the first clock time in `Time`, or from words such as Morning, Sunset or Evening; "until 21:00" is read as an end. Open tasks stay visible. A travel day ends at 04:00.

## Day map

"Map" in the day header opens a simplified line map: the stops of the plan in order, with their times, joined in the day colour. North is up, but long gaps are shortened and close stops pushed apart. A jump of more than 40 km starts a new drawing. "Show ideas" adds the stops from "If you have time" as letters.

It reads `Position` of a plan item and `Stay position` of a day, both as `latitude, longitude`. Stops without a position are listed below the map. Nothing is loaded from a map service, so it works offline.

## Notes

The `Notes` column of a plan item shows as a line with an icon in the opened stop. One note per line, `Kind: text`. Kinds: `Touristy` (camera), `Meat` (drumstick), `Good to know` (i). A line without a known kind becomes a "Good to know" note.

## Sections

The `Section` column groups neighbouring items of a day (by `Order`) under their own heading, for example a New Year's Eve plan or a set of night markets to pick from. Items without a section stay in the normal list.

## Preview a day

Append `?date=YYYY-MM-DD` to the URL to pretend it is that day, and `&time=HH:MM` to see it at that hour.

## Forecast

Each day shows one line of weather for its `Place` (the last one in "A → B"), loaded in the browser from Open-Meteo without a key. It covers the next 16 days and is kept on the phone for offline use. Days further out, and places the geocoder does not know, show nothing.
