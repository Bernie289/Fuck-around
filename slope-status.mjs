import { fetchOpenDataHubOperations, operationsMaxAge } from './operations-feed.js';

const officialSlopes = 'https://www.dolomitisuperski.com/en/Live-info/Open-slopes';
const officialLifts = 'https://www.dolomitisuperski.com/en/Live-info/Open-lifts';
const refreshInterval = 5 * 60 * 1000;
const destinations = /gardena|badia|arabba|marmolada|fassa|livinallongo/i;
const configured = process.env.SELLA_STATUS_FEED_URL;
let snapshot = { updatedAt: null, slopes: [], lifts: [], source: officialSlopes };
let attempted = 0;
let pending;

function normalizeStatus(record) {
  const value = record.status ?? record.isOpen ?? record.open;
  if (value === true || /^open$/i.test(String(value))) return 'open';
  if (value === false || /^closed$/i.test(String(value))) return 'closed';
  return 'unknown';
}

function candidates(document) {
  if (!document || typeof document !== 'object') return [];
  const reports = [];
  if ([document.slopes, document.pistes, document.lifts].some(Array.isArray)) reports.push(document);
  for (const child of Object.values(document)) {
    if (child && typeof child === 'object') reports.push(...candidates(child));
  }
  return reports;
}

export function parseSlopeReport(body, contentType, upstream = configured || officialSlopes) {
  let payloads = [];
  if (contentType.includes('json')) payloads = [JSON.parse(body)];
  else {
    for (const match of body.matchAll(/<script\b[^>]*\btype=["']application\/(?:ld\+)?json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try { payloads.push(JSON.parse(match[1])); } catch {}
    }
  }

  const latestPossible = Date.now() + 120000;
  const reports = payloads.flatMap(candidates);
  function observations(kind) {
    const rows = reports.flatMap(report => {
      const records = kind === 'lift' ? report.lifts : report.slopes ?? report.pistes;
      return (Array.isArray(records) ? records : []).flatMap(record => {
        if (!record || typeof record !== 'object') return [];
        const name = record.name ?? record.title;
        const area = record.area ?? record.skiArea ?? report.area ?? report.skiArea;
        const timestamp = Date.parse(record.updatedAt ?? record.lastUpdated ?? report.updatedAt ?? report.lastUpdated);
        if (typeof name !== 'string' || typeof area !== 'string' || !name.trim() || !area.trim()) return [];
        if (!Number.isFinite(timestamp) || timestamp > latestPossible) return [];
        if (!configured && !destinations.test(area)) return [];
        const mapId = typeof record.mapId === 'string' ? record.mapId : undefined;
        return [{ name: name.trim(), area: area.trim(), mapId, status: normalizeStatus(record), updatedAt: new Date(timestamp).toISOString() }];
      });
    });
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  const slopes = observations('slope');
  const lifts = observations('lift');
  if (![...slopes, ...lifts].some(reading => reading.status !== 'unknown')) return null;
  return { updatedAt: [slopes[0]?.updatedAt, lifts[0]?.updatedAt].filter(Boolean).sort().at(-1), slopes, lifts, source: upstream };
}

function mergeReadings(records) {
  const newest = new Map();
  for (const record of records) {
    const key = record.mapId || `${record.area}:${record.name}`;
    const previous = newest.get(key);
    if (!previous || record.updatedAt > previous.updatedAt) newest.set(key, record);
    else if (record.updatedAt === previous.updatedAt && previous.status !== record.status) {
      newest.set(key, { ...record, status: 'unknown' });
    }
  }
  return [...newest.values()];
}

async function pullConditions() {
  let current = [];
  if (configured) {
    try {
      const response = await fetch(configured, {
        signal: AbortSignal.timeout(7000), headers: { Accept: 'application/json, text/html' }
      });
      if (response.ok) {
        const report = parseSlopeReport(await response.text(), response.headers.get('content-type') || '', configured);
        if (report) current = [report];
      }
    } catch {
      // A failed update leaves the cached observations available until expiry.
    }
  } else {
    const report = await fetchOpenDataHubOperations();
    if (report.updatedAt) current = [report];
  }
  if (!current.length) return;
  const combined = [...current, snapshot];
  snapshot = {
    updatedAt: combined.map(report => report.updatedAt).filter(Boolean).sort().at(-1),
    slopes: mergeReadings(combined.flatMap(report => report.slopes)),
    lifts: mergeReadings(combined.flatMap(report => report.lifts)),
    source: current[0].source, attribution: current[0].attribution
  };
}

export async function slopeStatus() {
  if (!pending && Date.now() - attempted >= refreshInterval) {
    attempted = Date.now();
    pending = pullConditions().finally(() => { pending = undefined; });
  }
  if (pending && !snapshot.updatedAt) await pending;
  const isFresh = observation => Date.now() - Date.parse(observation.updatedAt) < operationsMaxAge;
  const slopes = snapshot.slopes.filter(isFresh);
  const lifts = snapshot.lifts.filter(isFresh);
  const updatedAt = [...slopes, ...lifts].map(reading => reading.updatedAt).sort().at(-1);
  return { ...snapshot, updatedAt: updatedAt || null, slopes, lifts, fallbackAllowed: !configured };
}
