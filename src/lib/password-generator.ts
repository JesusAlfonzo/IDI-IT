const LOWER = "abcdefghijkmnopqrstuvwxyz";
const LOWER_FULL = "abcdefghijklmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const UPPER_FULL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "23456789";
const DIGITS_FULL = "0123456789";
const SYMBOLS = "!@#$%^&*_-+=";

const WORDS_ES = [
  "Tigre", "Nube", "Cafe", "Faro", "Monte", "Roca", "Brisa", "Rayo",
  "Cedro", "Costa", "Valle", "Norte", "Solar", "Trigo", "Lago", "Pino",
  "Coral", "Vuelo", "Arena", "Clave", "Manto", "Roble", "Fuego", "astro",
];

function secureRandomInt(max: number): number {
  const arr = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  do {
    globalThis.crypto.getRandomValues(arr);
  } while (arr[0] >= limit);
  return arr[0] % max;
}

export interface PasswordGenOptions {
  length?: number;
  upper?: boolean;
  lower?: boolean;
  digits?: boolean;
  symbols?: boolean;
  excludeAmbiguous?: boolean;
}

export function generatePassword(opts: PasswordGenOptions = {}): string {
  const length = Math.min(64, Math.max(8, opts.length ?? 20));
  const useUpper = opts.upper ?? true;
  const useLower = opts.lower ?? true;
  const useDigits = opts.digits ?? true;
  const useSymbols = opts.symbols ?? true;
  const noAmbig = opts.excludeAmbiguous ?? true;

  const pools: string[] = [];
  if (useLower) pools.push(noAmbig ? LOWER : LOWER_FULL);
  if (useUpper) pools.push(noAmbig ? UPPER : UPPER_FULL);
  if (useDigits) pools.push(noAmbig ? DIGITS : DIGITS_FULL);
  if (useSymbols) pools.push(SYMBOLS);
  if (pools.length === 0) pools.push(LOWER);

  const allChars = pools.join("");
  const chars: string[] = [];

  // Garantizar al menos 1 carácter de cada grupo activo
  for (const pool of pools) {
    chars.push(pool[secureRandomInt(pool.length)]);
  }
  while (chars.length < length) {
    chars.push(allChars[secureRandomInt(allChars.length)]);
  }

  // Mezclar Fisher-Yates
  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.slice(0, length).join("");
}

export function generatePassphrase(words = 4): string {
  const count = Math.min(8, Math.max(3, words));
  const picked: string[] = [];
  for (let i = 0; i < count; i++) {
    const w = WORDS_ES[secureRandomInt(WORDS_ES.length)];
    picked.push(w.charAt(0).toUpperCase() + w.slice(1));
  }
  const num = 10 + secureRandomInt(90);
  return `${picked.join("-")}-${num}`;
}

export function evaluatePasswordStrength(pw: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
} {
  if (!pw || pw.length < 6) return { score: 0, label: "Muy débil" };
  let pts = 0;
  if (pw.length >= 10) pts++;
  if (pw.length >= 14) pts++;
  const classes =
    Number(/[a-z]/.test(pw)) +
    Number(/[A-Z]/.test(pw)) +
    Number(/\d/.test(pw)) +
    Number(/[^a-zA-Z0-9]/.test(pw));
  if (classes >= 2) pts++;
  if (classes >= 3 && pw.length >= 12) pts++;

  const score = Math.min(4, pts) as 0 | 1 | 2 | 3 | 4;
  const labels = ["Muy débil", "Débil", "Aceptable", "Fuerte", "Muy fuerte"];
  return { score, label: labels[score] };
}

export function formatWifiQrPayload(
  ssid: string,
  password: string,
  security: "WPA" | "WEP" | "nopass" = "WPA"
): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");
  return `WIFI:T:${security};S:${esc(ssid)};P:${esc(password)};;`;
}
