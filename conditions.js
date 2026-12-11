import { fetchOpenDataHubOperations, operationsMaxAge } from './operations-feed.js';

export function initConditions({ standalone = false, onReport = () => {}, onLocate = () => {} } = {}) {
  const panel = document.querySelector('#conditions-board');
  const message = panel.querySelector('#conditions-message');
  const headline = panel.querySelector('#conditions-headline');
  const refresh = panel.querySelector('#refresh-conditions');
  const filters = panel.querySelector('#condition-filters');
  const area = panel.querySelector('#condition-area');
  const filter = panel.querySelector('#condition-filter');
  const kind = panel.querySelector('#condition-kind');
  const list = panel.querySelector('#condition-list');
  const indicator = panel.querySelector('.condition-indicator');
  const source = panel.querySelector('#conditions-source');
  let report;

  function renderRows() {
    const rows = report?.features.filter(run => (!area.value || area.value === run.area)
      && (filter.value === 'all' || filter.value === run.status)
      && (kind.value === 'all' || kind.value === run.kind)) || [];
    list.replaceChildren(...rows.map(run => {
      const row = document.createElement('div');
      row.className = 'condition-row';
      const label = document.createElement('span');
      label.textContent = run.name;
      const small = document.createElement('small');
      small.textContent = `${run.kind === 'lift' ? 'Lift' : 'Piste'} · ${run.area}`;
      label.append(small);
      const status = document.createElement('span');
      const dot = document.createElement('i');
      dot.className = 'condition-indicator';
      dot.dataset.state = run.status;
      status.append(dot, { open: 'Open', closed: 'Closed', unknown: 'Unknown' }[run.status]);
      if (run.mapId) {
        const locate = document.createElement('button');
        locate.type = 'button';
        locate.className = 'condition-locate tool-button';
        locate.textContent = 'Show on map';
        locate.setAttribute('aria-label', `Show ${run.name} on map`);
        locate.addEventListener('click', () => onLocate(run.mapId));
        status.append(locate);
      }
      row.append(label, status);
      return row;
    }));
    if (report && !rows.length) list.textContent = 'No pistes or lifts match this filter.';
  }

  function renderReport(data) {
    const rawSlopes = data?.slopes || [];
    const rawLifts = data?.lifts || [];
    const now = Date.now();
    const isRecent = time => time <= now + 120000 && now - time < operationsMaxAge;
    const timestamp = reading => Date.parse(reading.updatedAt || data.updatedAt);
    const slopes = rawSlopes.filter(reading => isRecent(timestamp(reading)));
    const lifts = rawLifts.filter(reading => isRecent(timestamp(reading)));
    const features = [...slopes.map(reading => ({ ...reading, kind: 'slope' })), ...lifts.map(reading => ({ ...reading, kind: 'lift' }))];
    const fresh = features.some(reading => ['open', 'closed'].includes(reading.status));
    const updated = fresh ? Math.max(...features.map(timestamp)) : NaN;
    report = fresh ? { ...data, slopes, lifts, features } : undefined;
    onReport(report);
    filters.hidden = !fresh;
    indicator.dataset.state = fresh ? 'live' : 'unknown';
    document.querySelector('#map-status-indicator').dataset.state = indicator.dataset.state;
    headline.textContent = fresh ? 'Resort slope and lift report' : 'Live slope and lift status unavailable';
    source.hidden = !fresh;
    if (fresh) {
      const selected = area.value;
      const areas = [...new Set(features.map(run => run.area))].sort();
      area.replaceChildren(new Option('All areas', ''), ...areas.map(name => new Option(name, name)));
      area.value = areas.includes(selected) ? selected : '';
      const timestamp = new Intl.DateTimeFormat(undefined, { timeZone: 'Europe/Rome', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(updated);
      message.textContent = `Report updated ${timestamp}. Unmatched features on the map remain unknown.`;
      source.textContent = typeof data.attribution === 'string' ? data.attribution : 'Resort operations feed';
    } else {
      if (features.length) message.textContent = 'The latest report has no confirmed open or closed readings.';
      else if (rawSlopes.length || rawLifts.length) message.textContent = 'The last report is too old to use. Check the operator’s current report.';
      else message.textContent = 'No current resort readings are available here. Open and closed statuses are unknown.';
    }
    renderRows();
  }

  async function load() {
    refresh.disabled = true;
    try {
      let next;
      if (standalone) next = await fetchOpenDataHubOperations();
      else {
        const response = await fetch('/api/slope-status', { cache: 'no-store', signal: AbortSignal.timeout(12000) });
        if (response.status === 404) next = await fetchOpenDataHubOperations();
        else if (response.ok) {
          next = await response.json();
          if (!next.updatedAt && next.fallbackAllowed) next = await fetchOpenDataHubOperations();
        }
      }
      renderReport(next?.updatedAt ? next : report);
    } catch {
      renderReport(report);
    } finally {
      refresh.disabled = false;
    }
  }

  if (standalone) {
    headline.textContent = 'Current operations unavailable offline';
    message.textContent = 'Use Refresh conditions when you are online.';
    refresh.textContent = 'Load operations online';
    onReport(undefined);
  }

  refresh.addEventListener('click', load);
  area.addEventListener('change', renderRows);
  filter.addEventListener('change', renderRows);
  kind.addEventListener('change', renderRows);
  if (!standalone) {
    setInterval(load, 5 * 60 * 1000);
    load();
  }
  setInterval(() => { if (report) renderReport(report); }, 60000);
  return { refresh: load };
}
