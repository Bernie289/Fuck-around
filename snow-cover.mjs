import { fetchSnowModel, normalizeSnowFrame } from './snow-model.js';

const snowFeed = process.env.SELLA_SNOW_COVER_FEED_URL;
let lastAttempt = 0;
let snapshot = null;
let pending;

async function updateSnow() {
  try {
    let report;
    if (snowFeed) {
      const response = await fetch(snowFeed, { signal: AbortSignal.timeout(7500), headers: { Accept: 'application/json' } });
      if (response.ok) report = normalizeSnowFrame(await response.json());
    } else {
      report = await fetchSnowModel();
    }
    if (report && (!snapshot || report.updatedAt >= snapshot.updatedAt)) snapshot = report;
  } catch {
    // An unavailable provider leaves the last still-valid report intact.
  }
}

export async function snowCover() {
  if (!pending && Date.now() - lastAttempt >= 10 * 60000) {
    lastAttempt = Date.now();
    pending = updateSnow().finally(() => { pending = undefined; });
  }
  if (pending) await pending;
  return { report: normalizeSnowFrame(snapshot), fallbackAllowed: !snowFeed };
}
