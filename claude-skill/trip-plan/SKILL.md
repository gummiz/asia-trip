---
name: trip-plan
description: Adds or changes plans for Stefan and Anna's Asia trip (28 Dec 2026 – 31 Jan 2027, Taiwan, Cambodia, Laos, Thailand) in the Notion trip databases that feed their travel day page. Use when the user says what they want to do on a trip day, books something, moves or drops a plan, or asks what is planned for a day.
---

# Trip plan

The trip page (https://gummiz.github.io/asia-trip/) is built from three Notion databases. You only write to Notion. Publishing happens afterwards on GitHub.

## Databases (use these data sources)

- **Trip Days** `collection://42e91c10-f975-8104-aa5e-000b7e539ed9` — one row per date. Name (title of the day, e.g. "Work day", "To Tainan"), Date, Place, Country (Taiwan / Cambodia / Laos / Thailand), Color (hex, optional), Line (transport, optional), Stay, Stay link.
- **Trip Plan Items** `collection://42e91c10-f975-81e6-96e2-000b92251049` — Name, Day (relation to Trip Days), Order (number), Time (free text: "08:45", "Morning", "Evening, option"), Chinese, Text, Link label, Link, Is task (checkbox), Task id, Full day (relation to Trip Days), Theme (Food / Nature / Art / Culture / Background), Notes (one per line "Kind: text", shown as a line with an icon in the opened stop), Section (heading that groups neighbouring items of a day).
- **Trip Tickets** `collection://42e91c10-f975-81fd-9f79-000b8968cf82` — Name, Day, Order, Legs (one per line "HH:MM | Place | 中文"), Details (one per line "Label: Value", add " [copy]" to codes people must copy).

Order is shared between items and tickets of the same day and decides the order on the page.

## How to handle a request

1. Work out the date. Relative words ("tomorrow", "Friday") are relative to today in the country where they are that day: query Trip Days around today's date if unsure. If the date is ambiguous, ask one short question before writing.
2. Fetch that day's row and its existing items (filter Trip Plan Items by Day) so you see the current order and do not add duplicates.
3. Write:
   - New activity → new Trip Plan Items row with Day set, Order placed by time of day (renumber the day's items if needed), Time filled when the user gave one.
   - Extra stop for the packed version of a day → set Full day instead of Day (never both), plus Theme. It sits in the closed drawer "If you have time" on the page. Use it for research beyond the saved places. Moving an extra into the fixed plan = set Day, clear Full day.
   - Keep the plan readable at a glance: `Day` items are the recommendation, so aim for about 3 to 7 per day and make the choice yourself. Alternatives get "option" in Time or go to Full day. For a real choice use a Section with "pick one" in its name and "first choice" in the Time of your pick. A summary of two or three sentences goes into an item whose Name ends in "in short".
   - Something to do or remember (book, buy, fill in, pick up) → Is task checked and a short Task id in kebab-case (`ferry-tickets`).
   - Place with an address → Link = `https://www.google.com/maps/search/?api=1&query=<name+city>`, Link label "Open in Maps".
   - Every place named in Text (sights, restaurants, shops, streets, stations) → link the name itself with a Markdown link to its own Maps search: `[Chifeng St](https://www.google.com/maps/search/?api=1&query=Chifeng+Street+Taipei)`. Percent-encode Chinese characters in the URL. If the item's main place is linked in Text, use exactly the same URL as in Link; the page then hides the extra "Open in Maps". Keep existing links when you rewrite a Text.
   - Every item with a place → Position = `latitude, longitude` (e.g. `22.99727, 120.2027`), so it shows on the day map. Look it up (OpenStreetMap Nominatim, or a page that states the coordinates) and check that the result is in the right city. If the item covers several places, use the first or main one. Never guess: leave it empty if you cannot find it. When an item moves to another place, update Position too.
   - Taiwan places: add the Chinese name in Chinese only if you are sure of it.
   - Side information that helps decide but would clutter Text → Notes, one line per note: `Touristy: ...` (mainly for tourists, or very crowded), `Meat: ...` (they eat fish but no meat, say what is in it and what to order instead), `Good to know: ...` (anything else). One or two short sentences, at most two notes per item, none if there is nothing to warn about. Do not repeat what Text already says. Keep times, addresses and safety warnings in Text.
   - A part of the day that needs its own block (a special evening, several options to pick one from) → give all its items the same Section text and neighbouring Order values with no other item in between.
   - Accommodation → update Stay, Stay link and Stay position (`latitude, longitude`) on the day row (and the following nights of the same stay).
   - Transport with times, seats or codes → Trip Tickets row, otherwise a plain item.
   - Changing the day's character (travel day, work day) → update the day's Name.
4. Keep text short and practical, in English, the way the existing items read: what to know on the spot, no praise, no emoji.
5. Never invent prices, opening times, booking codes or addresses. Leave them out or ask.
6. Never delete rows without asking. To drop a plan, ask whether to delete it or mark it "(cancelled)" in the Name.

## When done

Reply with a short list of what you added or changed, per date. Then always end with:

"To publish now, run the Deploy workflow: https://github.com/gummiz/asia-trip/actions/workflows/deploy.yml → Run workflow. Otherwise it updates by itself at 06:00 (07:00 in Taiwan)."
