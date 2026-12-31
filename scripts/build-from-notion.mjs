// Builds the deployable site: reads three Notion databases, assembles the trip object,
// encrypts it and writes dist/ (static shell + trip.enc.json). Runs in the GitHub Action.
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { encryptTripObject } from "./crypt.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDirectory = path.join(projectRoot, "dist");
const STATIC_SHELL_FILES = ["index.html", "sw.js", "manifest.webmanifest", "icon.svg"];
const NOTION_VERSION = "2022-06-28";
const REQUIRED_ENV_NAMES = ["NOTION_TOKEN", "TRIP_PASSWORD", "NOTION_DAYS_DB", "NOTION_ITEMS_DB", "NOTION_TICKETS_DB"];

// --- Notion property readers (pure) ---

const readPlainText = (segments = []) => segments.map((segment) => segment.plain_text).join("");
const readTitle = (page, name) => readPlainText(page.properties[name]?.title);
const readRichText = (page, name) => readPlainText(page.properties[name]?.rich_text);
// Splits rich text into plain and linked parts, so links set in Notion survive. Undefined when nothing is linked.
function readLinkedParts(page, name) {
  const segments = page.properties[name]?.rich_text ?? [];
  if (!segments.some((segment) => segment.href)) return undefined;
  return segments.map((segment) => omitEmpty({ text: segment.plain_text, url: segment.href ?? "" }));
}
const readUrl = (page, name) => page.properties[name]?.url ?? "";
const readSelect = (page, name) => page.properties[name]?.select?.name ?? "";
const readCheckbox = (page, name) => page.properties[name]?.checkbox === true;
// Date may carry a time part; the app only works with calendar days.
const readDate = (page, name) => (page.properties[name]?.date?.start ?? "").slice(0, 10);
const readNumber = (page, name) => page.properties[name]?.number ?? Number.MAX_SAFE_INTEGER;
const readRelationIds = (page, name) => (page.properties[name]?.relation ?? []).map((relation) => relation.id);

// "22.99727, 120.2027" for the day map. A typo only drops the stop from the map, it must not stop the deploy.
export function parsePosition(text, label) {
  if (!text.trim()) return undefined;
  const match = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  const [lat, lng] = match ? [Number(match[1]), Number(match[2])] : [];
  if (match && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
  console.warn(`Warning: ${label}: position "${text}" must look like "22.99727, 120.2027". Left off the map.`);
  return undefined;
}

// Notion returns empty strings for empty fields; the app expects those keys to be absent.
const omitEmpty = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== "" && value !== undefined));

const slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

function describePage(page) {
  return `"${readTitle(page, "Name") || page.id}"`;
}

function requireSingleDayId(page, kind, relationName) {
  const dayIds = readRelationIds(page, relationName);
  if (dayIds.length !== 1) throw new Error(`${kind} ${describePage(page)} must have at most one "${relationName}" relation (found ${dayIds.length}).`);
  return dayIds[0];
}

// "Full day" instead of "Day" marks an extra stop that only shows in the packed view. "Day" wins if both are set.
const isExtra = (page) => readRelationIds(page, "Day").length === 0 && readRelationIds(page, "Full day").length > 0;

// "Notes" holds one note per line, "Kind: text". The kind picks the icon in the app; a line without a known kind is a plain info note.
const NOTE_KINDS = { touristy: "touristy", meat: "meat", "good to know": "info" };
export function parseNotes(notesText) {
  const notes = notesText.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const separatorIndex = line.indexOf(":");
    const kind = NOTE_KINDS[line.slice(0, Math.max(separatorIndex, 0)).trim().toLowerCase()];
    return kind ? { kind, text: line.slice(separatorIndex + 1).trim() } : { kind: "info", text: line };
  }).filter((note) => note.text);
  return notes.length ? notes : undefined;
}

const defaultLinkLabel = (url) => (url.startsWith("https://www.google.com/maps/") ? "Open in Maps" : "Open link");

function transformPlanItem(page, date) {
  const title = readTitle(page, "Name");
  const linkUrl = readUrl(page, "Link");
  const isTask = readCheckbox(page, "Is task");
  return omitEmpty({
    id: isTask ? readRichText(page, "Task id") || `${date}-${slugify(title)}` : "",
    task: isTask ? true : undefined,
    extra: isExtra(page) ? true : undefined,
    theme: readSelect(page, "Theme"),
    section: readRichText(page, "Section").trim(),
    time: readRichText(page, "Time"),
    title,
    zh: readRichText(page, "Chinese"),
    text: readRichText(page, "Text"),
    textParts: readLinkedParts(page, "Text"),
    notes: parseNotes(readRichText(page, "Notes")),
    position: parsePosition(readRichText(page, "Position"), describePage(page)),
    links: linkUrl ? [{ label: readRichText(page, "Link label") || defaultLinkLabel(linkUrl), url: linkUrl }] : undefined,
  });
}

function parseTicketLegs(legsText, page) {
  return legsText.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const [time, place, zh = ""] = line.split("|").map((part) => part.trim());
    if (!time || !place) throw new Error(`Ticket ${describePage(page)}: leg "${line}" must look like "HH:MM | Place | 中文".`);
    return omitEmpty({ time, place, zh });
  });
}

function parseTicketRows(detailsText, page) {
  return detailsText.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const copy = line.endsWith(" [copy]");
    const content = copy ? line.slice(0, -" [copy]".length) : line;
    const separatorIndex = content.indexOf(":");
    if (separatorIndex < 1) throw new Error(`Ticket ${describePage(page)}: detail "${line}" must look like "Label: Value".`);
    return { label: content.slice(0, separatorIndex).trim(), value: content.slice(separatorIndex + 1).trim(), ...(copy && { copy: true }) };
  });
}

function transformTicket(page) {
  return {
    type: "ticket",
    title: readTitle(page, "Name"),
    legs: parseTicketLegs(readRichText(page, "Legs"), page),
    rows: parseTicketRows(readRichText(page, "Details"), page),
  };
}

/**
 * Pure transform from raw Notion pages to the trip object index.html renders.
 * Kept free of I/O so it can be tested without network.
 */
export function buildTripFromNotion(base, dayPages, itemPages, ticketPages) {
  const days = dayPages.map((page) => {
    const date = readDate(page, "Date");
    const country = readSelect(page, "Country");
    if (!date) throw new Error(`Day ${describePage(page)} has no Date.`);
    if (!Object.hasOwn(base.countries, country)) {
      throw new Error(`Day ${date}: country "${country}" is not defined in trip-base.json (known: ${Object.keys(base.countries).join(", ")}).`);
    }
    const stayName = readRichText(page, "Stay");
    const stay = stayName ? omitEmpty({ name: stayName, maps: readUrl(page, "Stay link"), position: parsePosition(readRichText(page, "Stay position"), `Stay of ${describePage(page)}`) }) : undefined;
    return {
      pageId: page.id,
      day: omitEmpty({ date, country, place: readRichText(page, "Place"), title: readTitle(page, "Name"), color: readRichText(page, "Color"), line: readRichText(page, "Line"), stay }),
    };
  });

  const dayByPageId = new Map();
  const seenDates = new Set();
  for (const { pageId, day } of days) {
    if (seenDates.has(day.date)) throw new Error(`Duplicate day date ${day.date}.`);
    seenDates.add(day.date);
    dayByPageId.set(pageId, { ...day, orderedItems: [] });
  }

  const addToDay = (page, kind, buildItem) => {
    const relationName = isExtra(page) ? "Full day" : "Day";
    // Rows without any day are parked in Notion on purpose: they stay out of the app.
    if (readRelationIds(page, relationName).length === 0) return;
    const day = dayByPageId.get(requireSingleDayId(page, kind, relationName));
    if (!day) throw new Error(`${kind} ${describePage(page)} points to a Day page that is not in the Trip Days database.`);
    day.orderedItems.push({ order: readNumber(page, "Order"), item: buildItem(day.date) });
  };
  itemPages.forEach((page) => addToDay(page, "Plan item", (date) => transformPlanItem(page, date)));
  ticketPages.forEach((page) => addToDay(page, "Ticket", () => transformTicket(page)));

  const sortedDays = [...dayByPageId.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ orderedItems, ...day }) => ({
      ...day,
      // Array.sort is stable, so equal Order values keep Notion's query order.
      items: orderedItems.sort((a, b) => a.order - b.order).map(({ item }) => item),
    }));

  return { title: base.title, travellers: base.travellers, countries: base.countries, always: base.always, days: sortedDays, before: base.before };
}

// --- Notion API ---

async function queryAllPages(databaseId, token) {
  const pages = [];
  let startCursor;
  do {
    const response = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Notion-Version": NOTION_VERSION, "Content-Type": "application/json" },
      body: JSON.stringify(startCursor ? { start_cursor: startCursor, page_size: 100 } : { page_size: 100 }),
    });
    if (!response.ok) throw new Error(`Notion query for database ${databaseId} failed: ${response.status} ${await response.text()}`);
    const result = await response.json();
    pages.push(...result.results);
    startCursor = result.has_more ? result.next_cursor : undefined;
  } while (startCursor);
  return pages;
}

async function main() {
  const missing = REQUIRED_ENV_NAMES.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  const { NOTION_TOKEN, TRIP_PASSWORD, NOTION_DAYS_DB, NOTION_ITEMS_DB, NOTION_TICKETS_DB, TRIP_NOTION_URL } = process.env;

  const base = JSON.parse(await readFile(path.join(projectRoot, "trip-base.json"), "utf8"));
  const [dayPages, itemPages, ticketPages] = await Promise.all([
    queryAllPages(NOTION_DAYS_DB, NOTION_TOKEN),
    queryAllPages(NOTION_ITEMS_DB, NOTION_TOKEN),
    queryAllPages(NOTION_TICKETS_DB, NOTION_TOKEN),
  ]);

  const trip = buildTripFromNotion(base, dayPages, itemPages, ticketPages);
  if (TRIP_NOTION_URL) trip.notion = TRIP_NOTION_URL;
  trip.updated = new Date().toISOString();

  await mkdir(distDirectory, { recursive: true });
  for (const fileName of STATIC_SHELL_FILES) await copyFile(path.join(projectRoot, fileName), path.join(distDirectory, fileName));
  await writeFile(path.join(distDirectory, "trip.enc.json"), JSON.stringify(await encryptTripObject(trip, TRIP_PASSWORD)) + "\n");

  console.log(`Built dist/: ${trip.days.length} days, ${itemPages.length} plan items, ${ticketPages.length} tickets (updated ${trip.updated})`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  });
}
