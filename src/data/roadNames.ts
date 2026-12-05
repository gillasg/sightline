/**
 * English (Royal Thai General System of Transcription) road names for the UI.
 *
 * The baked roads.json stores each road's Thai name in `name` (and a copy in
 * `nameTh`); the UI prefers English. `romanizeRoadName` only transliterates a
 * name whose base name is in the curated dictionary, so it never invents a
 * garbled machine transliteration — callers fall back to the Thai string.
 */
import type { Road } from '../contracts/site';
import rawDict from './roadNames.json';

/** Curated Thai → RTGS English dictionary of Bangkok road/soi base names. */
export const roadNameDict: Readonly<Record<string, string>> = rawDict;

const THAI = /[\u0e00-\u0e7f]/;
const THAI_DIGITS: Record<string, string> = {
  '๐': '0',
  '๑': '1',
  '๒': '2',
  '๓': '3',
  '๔': '4',
  '๕': '5',
  '๖': '6',
  '๗': '7',
  '๘': '8',
  '๙': '9',
};

/** Normalise whitespace and convert Thai digits to ASCII. */
function normalize(input: string): string {
  return input
    .replace(/[๐-๙]/g, (d) => THAI_DIGITS[d] ?? d)
    .replace(/\s+/g, ' ')
    .trim();
}

// Trailing "(alias)" and "แยก N" suffixes, and a trailing road/soi number.
const ALIAS = /^(.*?)\(([^()]*)\)$/;
const BRANCH = /^(.*?)\s*แยก\s*(\d+(?:\/\d+)?)$/;
const NUMBER = /^(.*?)\s*(\d+(?:\/\d+)?)$/;

type Suffix = { kind: 'alias' | 'branch'; text: string };

/** Base name plus an optional soi/road number, or null if unknown. */
function romanizeBody(body: string): string | null {
  const s = normalize(body);
  if (!s) return null;
  const num = s.match(NUMBER);
  const base = num ? normalize(num[1]) : s;
  const en = roadNameDict[base];
  if (en === undefined) return null;
  return num ? `${en} ${num[2]}` : en;
}

function prefix(lead: string, body: string | null): string | null {
  return body === null ? null : lead + body;
}

function suffixRoad(body: string | null): string | null {
  return body === null ? null : `${body} Road`;
}

/** The text inside "(…)" — a road name, but "ถนน X" just names the road X. */
function romanizeAlias(inner: string): string | null {
  const out = romanizeRoadName(inner);
  return out === null ? null : out.replace(/ Road$/, '');
}

/**
 * Transliterate a Thai road name (e.g. "ซอยสุขุมวิท 42 (ซอยกล้วยน้ำไท)") to
 * English ("Soi Sukhumvit 42 (Soi Kluai Nam Thai)"). Returns null when the
 * base name is not in the dictionary so callers can keep the Thai original.
 */
export function romanizeRoadName(input: string): string | null {
  let s = normalize(input);
  if (!s) return null;

  // Trailing suffixes can appear in either order, e.g. "… แยก 2" or "… (…) แยก 2".
  const suffixes: Suffix[] = [];
  for (;;) {
    const alias = s.match(ALIAS);
    if (alias) {
      const text = romanizeAlias(alias[2]);
      if (text === null) return null;
      suffixes.push({ kind: 'alias', text });
      s = normalize(alias[1]);
      continue;
    }
    const branch = s.match(BRANCH);
    if (branch) {
      suffixes.push({ kind: 'branch', text: `Yaek ${branch[2]}` });
      s = normalize(branch[1]);
      continue;
    }
    break;
  }

  // Leading prefix ("แยกซอย" is a compound and must match before "แยก"/"ซอย").
  let core: string | null;
  if (s.startsWith('แยกซอย')) core = prefix('Yaek Soi ', romanizeBody(s.slice('แยกซอย'.length)));
  else if (s.startsWith('ถนน')) core = suffixRoad(romanizeBody(s.slice('ถนน'.length)));
  else if (s.startsWith('ซอย')) core = prefix('Soi ', romanizeBody(s.slice('ซอย'.length)));
  else if (s.startsWith('ตรอก')) core = prefix('Trok ', romanizeBody(s.slice('ตรอก'.length)));
  else if (s.startsWith('แยก')) core = prefix('Yaek ', romanizeBody(s.slice('แยก'.length)));
  else core = romanizeBody(s);
  if (core === null) return null;

  for (let i = suffixes.length - 1; i >= 0; i--) {
    const suffix = suffixes[i];
    core += suffix.kind === 'alias' ? ` (${suffix.text})` : ` ${suffix.text}`;
  }
  return core;
}

/**
 * Label for a road in the UI: English when the name can be transliterated,
 * otherwise the stored name as-is (Thai is acceptable).
 */
export function roadLabel(road: Pick<Road, 'name'>): string {
  const name = road.name;
  return THAI.test(name) ? romanizeRoadName(name) ?? name : name;
}
