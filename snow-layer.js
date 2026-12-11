import { fetchSnowModel, normalizeSnowFrame } from './snow-model.js';

export function initSnowLayer({ standalone, getTerrain }) {
  const canvas = document.querySelector('#snow-fallback');
  const status = document.querySelector('#snow-cover-status');
  const description = document.querySelector('#snow-cover-description');
  const mapState = document.querySelector('#snow-map-state');
  const source = document.querySelector('#snow-cover-source');
  const toggle = document.querySelector('#terrain-snow');
  const refresh = document.querySelector('#refresh-snow');
  let report;

  function paint() {
    report = normalizeSnowFrame(report);
    const enabled = toggle.getAttribute('aria-pressed') === 'true';
    const overlay = enabled ? report : null;
    const terrain = getTerrain();
    if (terrain) terrain.setSnow(overlay);
    canvas.hidden = !overlay || Boolean(terrain);
    if (!canvas.hidden) {
      const [width, height] = overlay.size;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const image = ctx.createImageData(width, height);
        overlay.coverage.forEach((value, index) => {
          image.data.set(value === null ? [123, 130, 133, 86] : [250, 249, 246, Math.round(200 * value)], index * 4);
        });
        ctx.putImageData(image, 0, 0);
      }
    }

    status.textContent = report ? (report.kind === 'observed' ? 'Observed snow cover' : 'Modelled snow cover') : 'Current snow cover unavailable';
    mapState.textContent = report ? (enabled ? status.textContent : 'Snow layer hidden') : 'Snow cover unknown';
    source.hidden = true;
    if (!report) {
      description.textContent = (standalone && !refresh.dataset.attempted)
        ? 'Green and brown show elevation-based terrain colors. Load snow data when online.'
        : 'Green and brown show elevation-based terrain colors. Current snow extent is unknown.';
      return;
    }
    const updated = new Intl.DateTimeFormat(undefined, {
      timeZone: 'Europe/Rome', day: 'numeric', month: 'short',
      hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
    }).format(new Date(report.updatedAt));
    const meaning = report.kind === 'observed' ? 'White shows observed snow cover.' : 'White marks model cells with at least 2 cm of snow.';
    const gaps = report.coverage.includes(null) ? ' Gray areas have no reading.' : '';
    description.textContent = enabled ? `${meaning} ${updated}.${gaps}` : `Overlay hidden. Data for ${updated}.${gaps}`;
    if (typeof report.source === 'string' && URL.canParse(report.source) && new URL(report.source).protocol === 'https:') {
      source.textContent = typeof report.attribution === 'string' ? report.attribution : 'Snow data source';
      source.hidden = false;
    }
  }

  async function load() {
    if (refresh.disabled) return;
    refresh.disabled = true;
    refresh.dataset.attempted = 'true';
    try {
      let next;
      if (standalone) next = await fetchSnowModel();
      else {
        const response = await fetch('/api/snow-cover', { cache: 'no-store', signal: AbortSignal.timeout(11000) });
        if (response.status === 404) next = await fetchSnowModel();
        else if (response.ok) {
          const result = await response.json();
          next = result.report;
          if (!normalizeSnowFrame(next) && result.fallbackAllowed) next = await fetchSnowModel();
        }
      }
      const accepted = normalizeSnowFrame(next);
      if (accepted && (!report || accepted.updatedAt >= report.updatedAt)) report = accepted;
    } catch {
      // The visible status is computed from the last still-valid frame.
    } finally {
      refresh.disabled = false;
      paint();
    }
  }

  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-pressed', toggle.getAttribute('aria-pressed') === 'false');
    paint();
  });
  refresh.addEventListener('click', load);
  refresh.textContent = standalone ? 'Load snow online' : 'Refresh snow';
  paint();
  if (!standalone) {
    load();
    setInterval(load, 15 * 60000);
  }
  setInterval(() => {
    if (report && !normalizeSnowFrame(report)) paint();
  }, 60000);
  return { paint, refresh: load };
}
