// Encrypts the trip object into an envelope (and back) so the plan can live in a public repo.
// The browser code in index.html mirrors this exact scheme. Also usable as CLI for local encrypt/decrypt.
import { readFile, writeFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const { subtle } = globalThis.crypto;
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const plainTripPath = path.join(projectRoot, "trip.json");
const encryptedTripPath = path.join(projectRoot, "trip.enc.json");
const passwordFilePath = path.join(projectRoot, ".trip-password");

const PBKDF2_ITERATIONS = 310000;
const SALT_BYTE_LENGTH = 16;
const IV_BYTE_LENGTH = 12;

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

const fileExists = (filePath) => access(filePath).then(() => true, () => false);
const toBase64 = (bytes) => Buffer.from(bytes).toString("base64");
const fromBase64 = (text) => new Uint8Array(Buffer.from(text, "base64"));

async function readPassword() {
  if (process.env.TRIP_PASSWORD) return process.env.TRIP_PASSWORD;
  if (await fileExists(passwordFilePath)) {
    const password = (await readFile(passwordFilePath, "utf8")).trim();
    if (password) return password;
  }
  return fail("No password. Set TRIP_PASSWORD or put it in .trip-password.");
}

async function deriveKey(password, salt, iterations) {
  const baseKey = await subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Encrypts a trip object with a password and returns the envelope that index.html decrypts. */
export async function encryptTripObject(trip, password) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTE_LENGTH));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTE_LENGTH));
  const key = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  const cipherBytes = await subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(trip)));
  return { v: 1, iterations: PBKDF2_ITERATIONS, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(cipherBytes)) };
}

async function encryptTrip() {
  if (!(await fileExists(plainTripPath))) fail("trip.json not found.");
  let trip;
  try {
    trip = JSON.parse(await readFile(plainTripPath, "utf8"));
  } catch (error) {
    return fail(`trip.json is not valid JSON (${error.message}).`);
  }
  trip.updated = new Date().toISOString();

  const envelope = await encryptTripObject(trip, await readPassword());
  await writeFile(encryptedTripPath, JSON.stringify(envelope) + "\n");
  console.log(`Wrote trip.enc.json (updated ${trip.updated})`);
}

async function decryptTrip(overwriteExisting) {
  if (!(await fileExists(encryptedTripPath))) fail("trip.enc.json not found.");
  if (!overwriteExisting && (await fileExists(plainTripPath))) fail("trip.json exists. Use --force to overwrite.");

  const password = await readPassword();
  const envelope = JSON.parse(await readFile(encryptedTripPath, "utf8"));
  const key = await deriveKey(password, fromBase64(envelope.salt), envelope.iterations);
  let plainBytes;
  try {
    plainBytes = await subtle.decrypt({ name: "AES-GCM", iv: fromBase64(envelope.iv) }, key, fromBase64(envelope.data));
  } catch {
    return fail("Decryption failed. Wrong password?");
  }
  const trip = JSON.parse(new TextDecoder().decode(plainBytes));
  await writeFile(plainTripPath, JSON.stringify(trip, null, 2) + "\n");
  console.log("Wrote trip.json");
}

// Guard so the build script can import encryptTripObject without triggering the CLI.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...flags] = process.argv.slice(2);
  if (command === "encrypt") await encryptTrip();
  else if (command === "decrypt") await decryptTrip(flags.includes("--force"));
  else fail("Usage: node scripts/crypt.mjs encrypt | decrypt [--force]");
}
