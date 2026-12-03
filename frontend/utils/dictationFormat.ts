/**
 * Convierte lo que el reconocedor de voz devuelve en un valor apto para cada campo.
 * Ej.: "cero nueve nueve 123 45 67" → "0991234567"
 *      "rosa punto bermeo arroba gmail punto com" → "rosa.bermeo@gmail.com"
 */
import { sanitizePhone } from './phoneValidator';

const DIGIT_WORDS: Record<string, string> = {
  cero: '0',
  uno: '1',
  un: '1',
  una: '1',
  dos: '2',
  tres: '3',
  cuatro: '4',
  cinco: '5',
  seis: '6',
  siete: '7',
  ocho: '8',
  nueve: '9',
};

const quitarTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Teléfono dictado: palabras de dígitos → números; se descarta todo lo demás. */
export function formatDictatedPhone(texto: string): string {
  const convertido = quitarTildes(texto.toLowerCase())
    .split(/\s+/)
    .map((w) => DIGIT_WORDS[w] ?? w)
    .join('');
  return sanitizePhone(convertido);
}

/** Correo dictado: "arroba" → @, "punto" → ., "guion bajo" → _, "guion" → -, sin espacios. */
export function formatDictatedEmail(texto: string): string {
  let t = quitarTildes(texto.toLowerCase());
  t = t
    .replace(/\bguion\s+bajo\b/g, '_')
    .replace(/\bbarra\s+baja\b/g, '_')
    .replace(/\bguion\b/g, '-')
    .replace(/\barroba\b/g, '@')
    .replace(/\bpunto\b/g, '.');
  t = t
    .split(/\s+/)
    .map((w) => DIGIT_WORDS[w] ?? w)
    .join('');
  return t.replace(/[^a-z0-9@._+-]/g, '');
}

/** Texto libre (nombres, parentesco): espacios limpios. La normalización final la hace cada campo. */
export function formatDictatedText(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

// ─────────────────────── Fecha de nacimiento ───────────────────────

const MONTH_WORDS: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

/** Palabras que suman a la cifra en curso (unidades, decenas y centenas). */
const NUMBER_WORDS: Record<string, number> = {
  cero: 0, un: 1, uno: 1, una: 1, primero: 1, primer: 1,
  dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23,
  veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28,
  veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60,
  setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400,
  quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900,
};

export interface DictatedDate {
  day: number | null;
  month: number | null;
  year: number | null;
}

/** "90" → 1990, "05" → 2005 (según el año actual). */
function expandYear(y: number, today: Date): number {
  if (y >= 100) return y;
  const yy = today.getFullYear() % 100;
  return y <= yy ? 2000 + y : 1900 + y;
}

/**
 * Entiende una fecha dicha en español:
 * "15 de marzo de 1990", "quince de marzo de mil novecientos noventa",
 * "primero de mayo del 85", "15/03/1990", "15 3 1990".
 * Devuelve lo que pudo reconocer (las partes no entendidas quedan en null).
 */
export function parseDictatedBirthDate(texto: string, today: Date = new Date()): DictatedDate {
  const t = quitarTildes(texto.toLowerCase());
  const result: DictatedDate = { day: null, month: null, year: null };

  // Formatos numéricos: aaaa-mm-dd o dd/mm/aaaa (también con espacios, puntos o guiones)
  const iso = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(t);
  if (iso) return { year: +iso[1], month: +iso[2], day: +iso[3] };
  const dmy = /\b(\d{1,2})[\s/.-]+(\d{1,2})[\s/.-]+(\d{2}|\d{4})\b/.exec(t);
  if (dmy) return { day: +dmy[1], month: +dmy[2], year: expandYear(+dmy[3], today) };

  // Palabras: el mes y "de/del" separan los grupos de números
  const numbers: number[] = [];
  let total = 0;
  let current = 0;
  let inNumber = false;
  const flush = () => {
    if (inNumber) numbers.push(total + current);
    total = 0;
    current = 0;
    inNumber = false;
  };

  for (const tok of t.split(/[^a-z0-9]+/).filter(Boolean)) {
    if (tok in MONTH_WORDS) {
      flush();
      result.month = MONTH_WORDS[tok];
    } else if (/^\d+$/.test(tok)) {
      flush();
      numbers.push(Number(tok));
    } else if (tok === 'mil') {
      total += (current || 1) * 1000;
      current = 0;
      inNumber = true;
    } else if (tok in NUMBER_WORDS) {
      current += NUMBER_WORDS[tok];
      inNumber = true;
    } else if (tok === 'y' && inNumber) {
      // "treinta y uno", "noventa y cinco": sigue la misma cifra
    } else {
      flush(); // "de", "del", "el", "nací", etc.
    }
  }
  flush();

  if (result.month) {
    // Con mes en palabras: el número de 1 a 31 es el día; el otro, el año
    const dayIdx = numbers.findIndex((n) => n >= 1 && n <= 31);
    if (dayIdx >= 0) result.day = numbers.splice(dayIdx, 1)[0];
    if (numbers.length) result.year = expandYear(numbers[numbers.length - 1], today);
  } else if (numbers.length >= 3) {
    // "quince de tres de mil novecientos noventa"
    [result.day, result.month] = [numbers[0], numbers[1]];
    result.year = expandYear(numbers[2], today);
    if (result.month < 1 || result.month > 12) result.month = null;
  }
  if (result.day !== null && (result.day < 1 || result.day > 31)) result.day = null;
  return result;
}

const MONTH_LOWER = Object.keys(MONTH_WORDS).filter((m) => m !== 'setiembre');

/** "15 de marzo de 1990" para leerla en voz alta. */
export function describeBirthDate({ day, month, year }: DictatedDate): string {
  return [day, month ? MONTH_LOWER[month - 1] : null, year].filter((p) => p !== null).join(' de ');
}
