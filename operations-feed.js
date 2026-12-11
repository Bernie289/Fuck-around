import { geoFrame, geoSkiFeatures } from './geodata.js';

export const operationsSource = 'https://tourism.api.opendatahub.com/v1/ODHActivityPoi';
const operationsAttribution = 'South Tyrol Open Data Hub · LTS';
const operationsRadius = 18000;
const maximumPages = 8;
const operationsPageSize = 150;
export const operationsMaxAge = 45 * 60000;

export function normalizeSkiName(value) {
  return typeof value === 'string'
    ? value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    : '';
}

function operationLocations(record) {
  const [west, south, east, north] = geoFrame.bounds;
  const points = Object.values(record.GpsInfo || {});
  return points.flatMap(point => {
    const { Latitude: lat, Longitude: lon } = point || {};
    if (!Number.isFinite(lat) || !Number.isFinite(lon)
      || lat < south || lat > north || lon < west || lon > east) return [];
    return [[(lon - west) * 760 / (east - west), (north - lat) * 510 / (north - south)]];
  });
}

const operationFeaturesByName = new Map();
for (const feature of geoSkiFeatures) {
  const key = `${feature.kind}:${normalizeSkiName(feature.name)}`;
  if (feature.name) {
    const group = operationFeaturesByName.get(key) || [];
    group.push(feature);
    operationFeaturesByName.set(key, group);
  }
}

function distanceToFeature(points, feature) {
  let smallest = Infinity;
  for (const [x, y] of points) {
    for (const part of feature.parts) {
      for (let index = 1; index < part.length; index += 1) {
        const [ax, ay] = part[index - 1];
        const [bx, by] = part[index];
        const dx = bx - ax, dy = by - ay;
        const ratio = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        smallest = Math.min(smallest, Math.hypot(x - (ax + ratio * dx), y - (ay + ratio * dy)));
      }
    }
  }
  return smallest;
}

export function operationReading(record, kind, now = Date.now()) {
  // LTS is the import that maps its actual operating flag and upstream timestamp into these fields.
  if (String(record?.Source).toLowerCase() !== 'lts' || typeof record.IsOpen !== 'boolean') return null;
  const time = Date.parse(record.LastChange);
  if (!Number.isFinite(time) || time > now + 120000 || now - time >= operationsMaxAge) return null;
  const points = operationLocations(record);
  if (!points.length) return null;
  const names = [...new Set([record.Detail?.en?.Title, record.Detail?.it?.Title, record.Detail?.de?.Title, record.Shortname]
    .filter(value => typeof value === 'string' && value.trim()).map(value => value.trim()))];
  if (!names.length) return null;
  const candidates = [...new Set(names.flatMap(name => operationFeaturesByName.get(`${kind}:${normalizeSkiName(name)}`) || []))];
  // A name needs a location within roughly 440 m of the geometry. A split piste can have
  // several exact named matches, so leave such sections uncolored when they cannot be resolved.
  const nearby = candidates.filter(feature => distanceToFeature(points, feature) <= 12);
  return {
    name: names[0], area: record.ContactInfos?.en?.Area || record.ContactInfos?.it?.Area || 'Sellaronda area',
    status: record.IsOpen ? 'open' : 'closed', updatedAt: new Date(time).toISOString(),
    mapId: nearby.length === 1 ? nearby[0].id : undefined, matchByName: false
  };
}

async function fetchOperationType(kind, fetcher, signal, now) {
  const [west, south, east, north] = geoFrame.bounds;
  const query = new URLSearchParams({
    activitytype: kind === 'lift' ? '512' : '256',
    latitude: String((south + north) / 2), longitude: String((west + east) / 2),
    radius: String(operationsRadius), pagesize: String(operationsPageSize),
    fields: 'Id,Source,IsOpen,LastChange,Detail,Shortname,GpsInfo,ContactInfos'
  });
  const rows = [];
  for (let page = 1; page <= maximumPages; page += 1) {
    query.set('pagenumber', String(page));
    const response = await fetcher(`${operationsSource}?${query}`, { signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Operations feed unavailable');
    const result = await response.json();
    if (!Array.isArray(result.Items)) throw new Error('Invalid operations report');
    for (const item of result.Items) {
      const reading = operationReading(item, kind, now);
      if (reading) rows.push(reading);
    }
    if (result.Items.length === 0 || (Number.isInteger(result.TotalPages) ? page >= result.TotalPages : result.Items.length < operationsPageSize)) break;
  }
  return rows;
}

export async function fetchOpenDataHubOperations({ fetcher = fetch, now = Date.now() } = {}) {
  const signal = AbortSignal.timeout(9000);
  const [slopes, lifts] = await Promise.allSettled([
    fetchOperationType('slope', fetcher, signal, now),
    fetchOperationType('lift', fetcher, signal, now)
  ]);
  const runs = slopes.status === 'fulfilled' ? slopes.value : [];
  const cables = lifts.status === 'fulfilled' ? lifts.value : [];
  const updatedAt = [...runs, ...cables].map(item => item.updatedAt).sort().at(-1);
  return { updatedAt, slopes: runs, lifts: cables, source: operationsSource, attribution: operationsAttribution };
}
