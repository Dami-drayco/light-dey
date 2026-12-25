import { ALL_LGAS, NIGERIA_STATES } from '../data/nigeriaHierarchy';

/**
 * Reverse-geocode GPS coords to a Nigerian State + LGA so a user far
 * from any existing area only has to name their area — the dropdowns
 * are filled from where they actually are, not defaulted to whatever
 * area happens to be first in the list.
 *
 * Privacy: coordinates are sent to Nominatim (OpenStreetMap) ONLY on an
 * explicit GPS tap, in a single request, to look up State/LGA names.
 * Exact coordinates are never stored in Firestore.
 * Nominatim usage policy: one request per user action, no polling.
 */

export interface ReverseGeocodeMatch {
  stateId: string;
  stateName: string;
  lgaId?: string;
  lgaName?: string;
  /** Human label of what was detected, e.g. "Ikeja, Lagos". */
  detectedLabel: string;
}

type NominatimAddress = Record<string, string | undefined>;

/** Lowercase, strip accents/punctuation and administrative suffixes. */
export function normalizePlaceName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[-/]/g, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b(local government area|local government|lga|state)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const STATE_ALIASES: Record<string, string> = {
  fct: 'fct-abuja',
  'federal capital territory': 'fct-abuja',
  abuja: 'fct-abuja',
  'fct abuja': 'fct-abuja',
  nassarawa: 'nasarawa',
  'akwa ibom state': 'akwa-ibom',
  'cross river state': 'cross-river',
};

// Nominatim names that differ from the seeded LGA names, per state id.
const LGA_ALIASES: Record<string, Record<string, string>> = {
  'fct-abuja': {
    'abuja municipal': 'Municipal Area Council',
    amac: 'Municipal Area Council',
    abuja: 'Municipal Area Council',
  },
};

function matchState(address: NominatimAddress) {
  const candidates = [address.state, address.region, address.state_district]
    .filter(Boolean)
    .map((v) => normalizePlaceName(v as string));
  for (const cand of candidates) {
    if (STATE_ALIASES[cand]) {
      return NIGERIA_STATES.find((s) => s.id === STATE_ALIASES[cand]);
    }
    const hit = NIGERIA_STATES.find((s) => normalizePlaceName(s.name) === cand);
    if (hit) return hit;
  }
  // No state field (some FCT responses): infer from a city of Abuja.
  const city = normalizePlaceName(address.city || address.town || '');
  if (city === 'abuja') return NIGERIA_STATES.find((s) => s.id === 'fct-abuja');
  return undefined;
}

function matchLga(stateId: string, address: NominatimAddress) {
  const lgas = ALL_LGAS.filter((l) => l.stateId === stateId);
  const aliases = LGA_ALIASES[stateId] || {};
  // county is usually the LGA in Nominatim's Nigeria data; then the
  // district/municipality fields, then city/town as a last resort
  // (e.g. "Port Harcourt" is both city and LGA).
  const adminCandidates = [
    address.county,
    address.city_district,
    address.municipality,
    address.district,
  ]
    .filter(Boolean)
    .map((v) => normalizePlaceName(v as string));
  const cityCandidates = [address.city, address.town]
    .filter(Boolean)
    .map((v) => normalizePlaceName(v as string));
  const candidates = [...adminCandidates, ...cityCandidates];

  for (const cand of candidates) {
    const aliased = aliases[cand];
    if (aliased) {
      const hit = lgas.find((l) => l.name === aliased);
      if (hit) return hit;
    }
    const exact = lgas.find((l) => normalizePlaceName(l.name) === cand);
    if (exact) return exact;
  }
  // Tolerant pass on admin fields only: candidate is the LGA name plus
  // extra words, or the reverse. Never on city/town — city "Enugu"
  // must not prefix-match LGA "Enugu East".
  for (const cand of adminCandidates) {
    const hit = lgas.find((l) => {
      const name = normalizePlaceName(l.name);
      return (
        cand.startsWith(`${name} `) ||
        name.startsWith(`${cand} `)
      );
    });
    if (hit) return hit;
  }
  return undefined;
}

/** Pure matcher — unit-tested with sample Nominatim responses. */
export function matchNominatimAddress(
  address: NominatimAddress | undefined | null
): ReverseGeocodeMatch | null {
  if (!address) return null;
  const state = matchState(address);
  if (!state) return null;
  const lga = matchLga(state.id, address);
  return {
    stateId: state.id,
    stateName: state.name,
    lgaId: lga?.id,
    lgaName: lga?.name,
    detectedLabel: lga ? `${lga.name}, ${state.name}` : state.name,
  };
}

/**
 * Single Nominatim reverse lookup for an explicit GPS tap.
 * Returns null on network/parse failure — caller falls back to manual
 * State/LGA pick with a clear message.
 */
export async function reverseGeocodeCoords(
  lat: number,
  lng: number
): Promise<ReverseGeocodeMatch | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const url =
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2` +
      `&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}` +
      `&zoom=10&addressdetails=1`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { address?: NominatimAddress };
    return matchNominatimAddress(data.address);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
