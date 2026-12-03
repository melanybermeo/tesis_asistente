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
