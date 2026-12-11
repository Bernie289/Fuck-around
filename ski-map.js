import { normalizeSkiName } from './operations-feed.js';
import { geoFrame, geoSkiFeatures } from './geodata.js';

const skiFeatures = geoSkiFeatures.map(feature => ({
  ...feature,
  parts: feature.parts.map(part => part.map(([x, y]) => ({ x, y }))),
  status: 'unknown'
}));

function skiStatusMatches(report) {
  const matches = new Map();
  if (!report) return matches;
  const byId = new Map(skiFeatures.map(feature => [feature.id, feature]));
  const names = new Map();
  for (const feature of skiFeatures) {
    if (!feature.name) continue;
    const key = `${feature.kind}:${normalizeSkiName(feature.name)}`;
    const list = names.get(key) || [];
    list.push(feature.id);
    names.set(key, list);
  }
  for (const [kind, readings] of [['slope', report.slopes], ['lift', report.lifts]]) {
    for (const reading of readings || []) {
      if (!['open', 'closed'].includes(reading.status)) continue;
      const key = `${kind}:${normalizeSkiName(reading.name)}`;
      const exact = byId.get(reading.mapId);
      const candidates = names.get(key) || [];
      let id;
      if (exact?.kind === kind) id = exact.id;
      else if (!reading.mapId && reading.matchByName !== false && candidates.length === 1) id = candidates[0];
      if (!id) continue;
      const previous = matches.get(id);
      matches.set(id, previous && previous !== reading.status ? 'unknown' : reading.status);
    }
  }
  return matches;
}

export function createSkiMap({ map, world, places, getTerrain }) {
  const context = {
    slope: true, lift: true, peaks: true, selected: null, statusFilter: 'all'
  };
  const peaks = [...geoFrame.peaks];
  const labels = document.querySelector('#peak-labels');
  const flat = document.querySelector('#map-ski-geometry');
  const legend = document.querySelector('#ski-live-key');
  const detail = document.querySelector('#ski-feature-detail');
  labels.replaceChildren(...peaks.map(peak => {
    const label = document.createElement('span');
    label.className = 'peak-label';
    label.textContent = peak.name;
    const elevation = document.createElement('small');
    elevation.textContent = `${peak.ele.toLocaleString('en')} m`;
    label.append(elevation);
    return label;
  }));

  const staticProject = point => ({ x: point.x * world.clientWidth / 760, y: point.y * world.clientHeight / 510 });
  function projectPeaks() {
    const terrain = getTerrain();
    const project = (point, lift) => terrain ? terrain.project(point, lift) : staticProject(point);
    const occupied = places.map(place => project(place, 8)).filter(Boolean);
    peaks.forEach((peak, index) => {
      const label = labels.children[index];
      const position = project(peak, 19);
      if (!position) {
        label.hidden = true;
        return;
      }
      const near = occupied.some(point => Math.abs(point.x - position.x) < 70 && Math.abs(point.y - position.y) < 24);
      const clipped = position.x < 52 || position.x > world.clientWidth - 52 || position.y < 60 || position.y > world.clientHeight - 36;
      label.hidden = !context.peaks || clipped || (near && index > 2);
      if (label.hidden) return;
      occupied.push(position);
      label.style.left = `${position.x}px`;
      label.style.top = `${position.y}px`;
    });
  }

  function visibleFeatures() {
    return map.dataset.layer === 'ski' ? skiFeatures.filter(feature => context[feature.kind] && (context.statusFilter === 'all' || feature.status === context.statusFilter)) : [];
  }

  function paint() {
    const shown = visibleFeatures();
    const terrain = getTerrain();
    if (terrain) terrain.setInfrastructure(shown, context.selected?.id);
    else flat.innerHTML = shown.map(feature => feature.parts.map(part => `<polyline class="ski-line ski-${feature.kind} status-${feature.status}" points="${part.map(point => `${point.x},${point.y}`).join(' ')}"/>`).join('')).join('');
    legend.hidden = map.dataset.layer !== 'ski';
    projectPeaks();
  }

  function renderDetails() {
    const item = context.selected;
    detail.hidden = !item;
    if (!item) return;
    detail.querySelector('h3').textContent = item.name || (item.ref ? `Piste ${item.ref}` : item.kind === 'lift' ? 'Unnamed lift' : 'Unnamed piste');
    const words = [item.kind === 'lift' ? 'Lift' : 'Piste', item.ref ? `No. ${item.ref}` : null, item.detail?.replaceAll('_', ' ')].filter(Boolean);
    detail.querySelector('.ski-feature-type').textContent = words.join(' · ');
    const status = detail.querySelector('.ski-feature-status');
    status.dataset.status = item.status;
    status.textContent = { open: 'Open in latest report', closed: 'Closed in latest report', unknown: 'Current status unknown' }[item.status];
    const time = detail.querySelector('.ski-feature-time');
    time.textContent = item.readingAt && item.status !== 'unknown'
      ? `Reported ${new Intl.DateTimeFormat(undefined, { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(new Date(item.readingAt))}`
      : '';
  }

  function inspect(event) {
    if (map.dataset.tool === 'trace' || event.target.closest('button')) return;
    const rect = world.getBoundingClientRect();
    const screenX = event.clientX - rect.left;
    const screenY = event.clientY - rect.top;
    const terrain = getTerrain();
    let distance = 10;
    let selected;
    for (const feature of visibleFeatures()) {
      for (const part of feature.parts) {
        let previous;
        for (const coordinate of part) {
          const point = terrain ? terrain.project(coordinate, feature.kind === 'lift' ? 7 : 5)
            : { x: coordinate.x * rect.width / 760, y: coordinate.y * rect.height / 510 };
          if (previous && point) {
            const dx = point.x - previous.x, dy = point.y - previous.y;
            const relative = Math.max(0, Math.min(1, ((screenX - previous.x) * dx + (screenY - previous.y) * dy) / (dx * dx + dy * dy || 1)));
            const score = Math.hypot(previous.x + dx * relative - screenX, previous.y + dy * relative - screenY);
            if (score < distance) {
              distance = score;
              selected = feature;
            }
          }
          previous = point;
        }
      }
    }
    context.selected = selected;
    renderDetails();
    paint();
  }

  for (const button of document.querySelectorAll('[data-geo-layer]')) {
    button.addEventListener('click', () => {
      const layer = button.dataset.geoLayer;
      context[layer] = !context[layer];
      button.setAttribute('aria-pressed', context[layer]);
      if (context.selected?.kind === layer && !context[layer]) {
        context.selected = null;
        renderDetails();
      }
      paint();
    });
  }
  const statusFilter = document.querySelector('#map-operation-filter');
  statusFilter.addEventListener('change', () => {
    context.statusFilter = statusFilter.value;
    if (context.selected && !visibleFeatures().includes(context.selected)) {
      context.selected = null;
      renderDetails();
    }
    paint();
  });

  detail.querySelector('button').addEventListener('click', () => {
    context.selected = null;
    renderDetails();
    paint();
  });

  return {
    paint, projectPeaks, inspect,
    setLayer() {
      if (map.dataset.layer !== 'ski') {
        context.selected = null;
        renderDetails();
      }
      paint();
    },
    showFeature(id) {
      const feature = skiFeatures.find(item => item.id === id);
      if (!feature) return null;
      context[feature.kind] = true;
      document.querySelector(`[data-geo-layer="${feature.kind}"]`).setAttribute('aria-pressed', true);
      statusFilter.value = 'all';
      context.statusFilter = 'all';
      context.selected = feature;
      renderDetails();
      paint();
      const part = feature.parts[0];
      return part[Math.floor(part.length / 2)];
    },
    setReport(report) {
      const matches = skiStatusMatches(report);
      const times = new Map();
      for (const reading of [...(report?.slopes || []), ...(report?.lifts || [])]) {
        if (reading.mapId && reading.updatedAt && (!times.has(reading.mapId) || reading.updatedAt > times.get(reading.mapId))) {
          times.set(reading.mapId, reading.updatedAt);
        }
      }
      for (const feature of skiFeatures) {
        feature.status = matches.get(feature.id) || 'unknown';
        feature.readingAt = times.get(feature.id) || report?.updatedAt;
      }
      const open = skiFeatures.filter(feature => feature.status === 'open').length;
      const closed = skiFeatures.filter(feature => feature.status === 'closed').length;
      const count = open + closed;
      document.querySelector('#map-open-count').textContent = count ? open : '—';
      document.querySelector('#map-closed-count').textContent = count ? closed : '—';
      document.querySelector('#ski-live-label').textContent = count
        ? `${count} mapped features with current status` : 'Live status unknown';
      renderDetails();
      paint();
    }
  };
}
