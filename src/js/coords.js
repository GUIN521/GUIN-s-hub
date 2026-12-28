// Home-page ocean coordinates: decimal degrees stored in site_settings (key ocean_coords), so the admin
// panel can change them without a rebuild. Shared by the public page and /admin so both render the same text.
export const COORDS_KEY = 'ocean_coords';
// Shown when the row is missing or Supabase cannot be reached (the values the page used to hard-code).
export const DEFAULT_COORDS = Object.freeze({ latitude: 28.6833, longitude: 115.8167 });
const LIMITS = { latitude: 90, longitude: 180 };

// Returns { latitude, longitude } only for two finite numbers inside the valid range; null for anything else.
export function normalizeCoords(v) {
  if (!v || typeof v !== 'object') return null;
  const out = {};
  for (const k of ['latitude', 'longitude']) {
    const n = v[k];
    if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > LIMITS[k]) return null;
    out[k] = Number(n.toFixed(6)); // ~0.1 m is plenty; also drops float noise such as 28.683300000000001
  }
  return out;
}

// What an admin typed: a plain decimal with an optional sign. No exponent, hex or letters -> NaN.
export function parseCoordText(s) {
  const t = String(s ?? '').trim();
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
}

// Chinese reason why a typed value is not acceptable, or '' when it is fine.
export function coordError(field, n) {
  if (field !== 'latitude' && field !== 'longitude') return '未知的字段';
  const name = field === 'latitude' ? '纬度' : '经度';
  if (!Number.isFinite(n)) return '请填写' + name + '（用数字，小数点用英文句点）';
  if (Math.abs(n) > LIMITS[field]) return name + '要在 -' + LIMITS[field] + ' 到 ' + LIMITS[field] + ' 之间';
  return '';
}

// "N28°41′ E115°49′": negative values become S / W. '' for anything normalizeCoords rejects.
export function formatCoords(v) {
  const n = normalizeCoords(v);
  if (!n) return '';
  const dms = (x, pos, neg) => {
    const total = Math.round(Math.abs(x) * 60); // whole minutes, so 59.6′ carries over into the next degree
    return (x < 0 ? neg : pos) + Math.floor(total / 60) + '°' + String(total % 60).padStart(2, '0') + '′';
  };
  return dms(n.latitude, 'N', 'S') + ' ' + dms(n.longitude, 'E', 'W');
}

// The text of the home page's .coords element. Falls back to DEFAULT_COORDS when v is missing or invalid.
export function coordsText(v) {
  return formatCoords(v) || formatCoords(DEFAULT_COORDS);
}
