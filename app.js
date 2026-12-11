import { initSnowLayer } from './snow-layer.js';
import { geoFrame } from './geodata.js';
import { createSkiMap } from './ski-map.js';
import { createTerrainViewport } from './terrain.js';
import { circuit, circuitLegs, tracedLegs, sampleCircuit, traceCheckpoints } from './route-builder.js';
import { initConditions } from './conditions.js';

const icons = {
  layers: '<path d="m3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5m-18 4 9 5 9-5"/>',
  contour: '<path d="M3 16c3-2 2-9 6-10 5-1 4 4 8 3s4 1 4 4-5 6-10 6-7 0-8-3Zm5-1c1-3 3-6 5-4s4 0 4 3-7 4-9 1Z"/>',
  expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  move: '<path d="M12 3v18M3 12h18m-12-6 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3"/>',
  play: '<path d="m7 4 14 8-14 8V4Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  lift: '<path d="M3 5l18 5m-8-2 2 6m-7-1h9v5H8zM13 18v3"/>',
  skier: '<circle cx="14" cy="4" r="2"/><path d="m9 8 4 1 3 4 5 1M9 8l-3 5 5 3-2 4m4-11-3 5m-8 4 5 3h12l3-2M19 11l-2 9"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 5 2 2 4-4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
  'arrow-right': '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  route: '<circle cx="5" cy="17" r="2"/><circle cx="19" cy="7" r="2"/><path d="M7 17h8a2.5 2.5 0 0 0 0-5h-6a2.5 2.5 0 0 1 0-5h8"/>',
  mountain: '<path d="m3 20 7-12 3 5 2.5-4L22 20H3Zm5-8 2 2 1.5-1.6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  gauge: '<path d="M5 18a9 9 0 1 1 14 0M12 12l4-4M7 12H5m7-7v2m5 5h2"/><circle cx="12" cy="13" r="1"/>',
  activity: '<path d="M2 12h4l3-7 4 14 3-7h6"/>',
  external: '<path d="M14 4h6v6m0-6-9 9m7-1v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  clockwise: '<path d="M20 10a8 8 0 1 0-1.5 7m2-13v6h-6"/>',
  counter: '<path d="M4 10a8 8 0 1 1 1.5 7m-2-13v6h6"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10m0-10L3.3 17M9 4l3 3 3-3m-6 16 3-3 3 3M4 10l4-1-1-4m10 14-1-4 4-1M4 14l4 1-1 4M17 5l-1 4 4 1"/>',
  car: '<path d="m5 11 2-5h10l2 5m-15 6v2m16-2v2M3 17v-4l2-2h14l2 2v4H3Zm4-3h1m8 0h1"/>',
  navigation: '<path d="m3 11 17-7-7 17-2-8-8-2Z" fill="currentColor"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  locate: '<circle cx="12" cy="12" r="6"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="1.5"/>',
  bus: '<rect x="5" y="3" width="14" height="16" rx="3"/><path d="M5 11h14M8 16h.01M16 16h.01M7 19v2m10-2v2"/>',
  up: '<path d="M12 20V4m-6 6 6-6 6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>'
};

function icon(name) {
  return `<i data-icon="${name}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg></i>`;
}

document.querySelectorAll('i[data-icon]').forEach(element => {
  element.outerHTML = icon(element.dataset.icon);
});

const villages = [
  { id: 'selva', name: 'Selva', full: 'Selva di Val Gardena', valley: 'Val Gardena', altitude: '1,563 m', x: 143, y: 128, detail: 'Start near the Dantercepies gondola or head toward Ciampinoi from the village centre.', transit: 'https://www.suedtirolmobil.info/en/' },
  { id: 'corvara', name: 'Corvara', full: 'Corvara', valley: 'Alta Badia', altitude: '1,568 m', x: 608, y: 117, west: true, detail: 'Corvara sits between the Colfosco and Campolongo sides of the circuit, with lifts in the village.', transit: 'https://www.suedtirolmobil.info/en/' },
  { id: 'arabba', name: 'Arabba', full: 'Arabba', valley: 'Livinallongo', altitude: '1,602 m', x: 642, y: 315, west: true, detail: 'This small ski village connects the Campolongo and Pordoi legs, with steeper runs nearby at Porta Vescovo.', transit: 'https://www.dolomitibus.it/' },
  { id: 'canazei', name: 'Canazei', full: 'Canazei', valley: 'Val di Fassa', altitude: '1,465 m', x: 271, y: 427, detail: 'Ride the Canazei–Pecol gondola from the village and connect to the circuit above Canazei.', transit: 'https://www.trentinotrasporti.it/en/' }
];

const passes = [
  { id: 'gardena', name: 'Passo Gardena', altitude: '2,121 m', x: 308, y: 114, detail: 'The pass between Val Gardena and Alta Badia.' },
  { id: 'campolongo', name: 'Passo Campolongo', altitude: '1,875 m', x: 664, y: 203, west: true, detail: 'The lowest road pass on the circuit, between Corvara and Arabba.' },
  { id: 'pordoi', name: 'Passo Pordoi', altitude: '2,239 m', x: 476, y: 410, detail: 'Between Arabba and Canazei, with a cable car up to Sass Pordoi.' },
  { id: 'sella', name: 'Passo Sella', altitude: '2,244 m', x: 174, y: 343, detail: 'The pass connecting Val di Fassa and Val Gardena.' }
];

const places = [...villages, ...passes];
for (const place of places) [place.x, place.y] = geoFrame.pins[place.id];
const controlPoints = circuit.map(id => places.find(place => place.id === id));
const firstPoint = controlPoints[0];
const curve = controlPoints.map((point, index) => {
  const pos = offset => controlPoints[(index + offset + controlPoints.length) % controlPoints.length];
  const [previous, next, after] = [pos(-1), pos(1), pos(2)];
  return `C${point.x + (next.x - previous.x) / 8} ${point.y + (next.y - previous.y) / 8} `
    + `${next.x - (after.x - point.x) / 8} ${next.y - (after.y - point.y) / 8} ${next.x} ${next.y}`;
}).join(' ');
for (const path of document.querySelectorAll('#route-track,.route-outline,.road-track')) {
  path.setAttribute('d', `M${firstPoint.x} ${firstPoint.y} ${curve}Z`);
}
const village = id => villages.find(item => item.id === id);
const planOptions = {
  village: 'selva', direction: 'orange', mode: 'ski', time: '09:00'
};
try {
  const saved = JSON.parse(localStorage.getItem('sella-day'));
  if (village(saved?.village)) planOptions.village = saved.village;
  if (['orange', 'green'].includes(saved?.direction)) planOptions.direction = saved.direction;
  if (['ski', 'road', 'bus'].includes(saved?.mode)) planOptions.mode = saved.mode;
  if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(saved?.time)) planOptions.time = saved.time;
} catch {
  // Storage is optional for the planner.
}

const state = {
  village: planOptions.village, direction: planOptions.direction, mode: planOptions.mode,
  layer: planOptions.mode === 'road' ? 'road' : 'ski',
  selected: planOptions.village, zoom: 1, panX: 0, panY: 0, tool: 'connect', stops: [], trace: []
};
const routeBoard = document.querySelector('#route-board');
const map = document.querySelector('#map');
const world = document.querySelector('#map-world');
const mapDetail = document.querySelector('#map-detail');
const waypointSelect = document.querySelector('#waypoint-select');
const guide = document.querySelector('#route-guide');
const connectSegment = sampleCircuit(document.querySelector('#route-track'), places);
const roadSegment = sampleCircuit(document.querySelector('.road-track'), places);
const skier = document.querySelector('#skier-marker');
const buildMessage = document.querySelector('#build-message');
const placeName = id => places.find(place => place.id === id)?.name;
const planner = document.querySelector('#planner');
const planForm = document.querySelector('#plan-form');
const options = villages.map(item => `<option value="${item.id}">${item.full}</option>`).join('');
const skiStatus = 'https://www.dolomitisuperski.com/en/Live-info/Open-lifts';
const roadStatus = 'https://traffic.provinz.bz.it/';
const angleLabel = document.querySelector('#terrain-heading');
const tiltLabel = document.querySelector('#terrain-tilt');
const flightButton = document.querySelector('#play-flight');
const mapFlightButton = document.querySelector('#map-flight-button');
const flightProgress = document.querySelector('#flight-progress');
const flightPercent = document.querySelector('#flight-percent');
const flightRoute = document.querySelector('#flight-route');
const flightSpeed = document.querySelector('#flight-speed');
const topView = document.querySelector('#top-view');
const contoursButton = document.querySelector('#terrain-contours');
const expandMap = document.querySelector('#expand-map');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const flight = { points: [], position: 0, playing: false, follow: !reducedMotion.matches, last: 0, active: false, frame: 0 };
let terrain;
let snowLayer;

function routeSample(path) {
  const length = path.getTotalLength();
  return Array.from({ length: 353 }, (_, index) => {
    const { x, y } = path.getPointAtLength(length * index / 352);
    return { x, y };
  });
}
const skiRoute = routeSample(document.querySelector('#route-track'));
const driveRoute = routeSample(document.querySelector('.road-track'));

function guidePoints(segments, segment) {
  return segments.flatMap(({ from, to }) => segment(from, to).split(' ').map(pair => {
    const [x, y] = pair.split(',').map(Number);
    return { x, y };
  }));
}

function flightMarker() {
  const last = flight.points.length - 1;
  if (!flight.active || last < 0) return null;
  const exact = flight.position * last;
  const index = Math.floor(exact);
  const a = flight.points[index];
  const b = flight.points[Math.min(index + 1, last)];
  return { x: a.x + (b.x - a.x) * (exact - index), y: a.y + (b.y - a.y) * (exact - index) };
}

function activeMarker() {
  if (state.tool === 'trace' && tracingPointer !== undefined) return state.trace.at(-1);
  return flightMarker() || (state.tool === 'trace' ? state.trace.at(-1) || village(state.village) : null);
}

function placeSkier() {
  const point = activeMarker();
  skier.hidden = !point;
  if (!point) return;
  const projected = terrain?.project(point, 15);
  skier.style.left = projected ? `${projected.x}px` : `${point.x / 7.6}%`;
  skier.style.top = projected ? `${projected.y}px` : `${point.y / 5.1}%`;
}

function renderFlightControls() {
  const percentage = Math.round(flight.position * 100);
  flightProgress.value = percentage;
  flightPercent.textContent = `${percentage}%`;
  flightButton.innerHTML = icon(flight.playing ? 'pause' : 'play')
    + `<span>${flight.playing ? 'Pause' : percentage === 100 ? 'Replay flight' : percentage ? 'Resume' : 'Start flight'}</span>`;
  mapFlightButton.innerHTML = icon(flight.playing ? 'pause' : 'play') + `<span>${flight.playing ? 'Pause' : 'Fly route'}</span>`;
  mapFlightButton.setAttribute('aria-label', flight.playing ? 'Pause route flight' : 'Start route flight');
}

function stopFlight(reset = true) {
  flight.playing = false;
  flight.last = 0;
  if (reset) {
    flight.position = 0;
    flight.active = false;
  }
  renderFlightControls();
  placeSkier();
}

function advanceFlight(time) {
  if (!flight.playing) return false;
  if (flight.last) {
    flight.position = Math.min(1, flight.position + Math.min(time - flight.last, 50) * Number(flightSpeed.value) / 21000);
    const percentage = Math.round(flight.position * 100);
    if (Number(flightProgress.value) !== percentage) {
      flightProgress.value = percentage;
      flightPercent.textContent = `${percentage}%`;
    }
    const marker = flightMarker();
    if (terrain && marker && flight.follow) terrain.follow(marker);
    placeSkier();
  }
  flight.last = time;
  if (flight.position >= 1) stopFlight(false);
  return flight.playing;
}

function requestFlight() {
  if (terrain) terrain.invalidate();
  else if (!flight.frame) {
    flight.frame = requestAnimationFrame(time => {
      flight.frame = 0;
      if (advanceFlight(time)) requestFlight();
    });
  }
}

function updateProjection(view) {
  for (const pin of document.querySelectorAll('[data-pin]')) {
    const location = places.find(place => place.id === pin.dataset.pin);
    const point = terrain.project(location, 8);
    const shown = point && point.x > 0 && point.x < world.clientWidth && point.y > 0 && point.y < world.clientHeight;
    pin.style.visibility = shown ? '' : 'hidden';
    if (shown) {
      pin.style.left = `${point.x}px`;
      pin.style.top = `${point.y}px`;
    }
  }
  infrastructure?.projectPeaks();
  angleLabel.textContent = `${String(Math.round((view.yaw * 180 / Math.PI % 360 + 360) % 360) % 360).padStart(3, '0')}°`;
  tiltLabel.textContent = `${Math.round(view.pitch * 180 / Math.PI)}°`;
  placeSkier();
}

function flatFallback() {
  terrain = null;
  map.dataset.render = 'flat';
  snowLayer?.paint();
  document.querySelector('#map-keys span').textContent = 'Terrain view unavailable. Use + or − to zoom the 2D map.';
  for (const pin of document.querySelectorAll('[data-pin]')) {
    const location = places.find(place => place.id === pin.dataset.pin);
    pin.style.left = `${location.x / 7.6}%`;
    pin.style.top = `${location.y / 5.1}%`;
    pin.style.visibility = '';
  }
  infrastructure?.paint();
  transformMap();
  placeSkier();
  if (flight.playing) requestFlight();
}

terrain = createTerrainViewport(document.querySelector('#terrain-canvas'), {
  onView: updateProjection, onFrame: advanceFlight, onFallback: flatFallback
});
if (terrain) map.dataset.render = 'terrain';
const infrastructure = createSkiMap({ map, world, places, getTerrain: () => terrain });

waypointSelect.insertAdjacentHTML('beforeend', places.map(place => `<option value="${place.id}">${place.full || place.name}</option>`).join(''));
planForm.elements.village.innerHTML = options;

function orderedVillages(start, direction) {
  const first = villages.findIndex(item => item.id === start);
  const step = direction === 'green' ? -1 : 1;
  return villages.map((_, index) => villages[(first + step * index + villages.length) % villages.length]);
}

function routeArrows() {
  const path = document.querySelector('#route-track');
  const length = path.getTotalLength();
  const reverse = state.direction === 'green' ? 180 : 0;
  document.querySelector('#route-arrows').innerHTML = [0.09, .25, .39, .55, .72, .87].map(fraction => {
    const point = path.getPointAtLength(length * fraction);
    const next = path.getPointAtLength(length * fraction + 2);
    const angle = Math.atan2(next.y - point.y, next.x - point.x) * 180 / Math.PI + reverse;
    return `<path d="M7 0-5-5-3 0-5 5Z" transform="translate(${point.x},${point.y}) rotate(${angle})"/>`;
  }).join('');
}

function renderRoute() {
  routeBoard.dataset.direction = state.direction;
  map.dataset.layer = state.layer;
  infrastructure.setLayer();
  map.dataset.tool = state.tool;
  document.querySelectorAll('[data-route-mode]').forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.routeMode === state.tool);
  });
  const green = state.direction === 'green';
  document.querySelectorAll('[data-direction]').forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.direction === state.direction);
  });
  document.querySelectorAll('[data-layer-choice]').forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.layerChoice === state.layer);
  });
  document.querySelector('#route-description').textContent = state.layer === 'road'
    ? 'Preview the order of road passes around the massif.'
    : green ? 'Follow green circuit signs.' : 'Follow orange circuit signs.';
  document.querySelector('#legend-route').textContent = state.layer === 'road'
    ? 'Road pass guide' : green ? 'Green circuit guide' : 'Orange circuit guide';

  const isTrace = state.tool === 'trace';
  const stops = isTrace ? traceCheckpoints(state.trace, places) : state.stops;
  document.querySelector('#build-instruction').textContent = {
    connect: 'Pick two or more dots in the order you want to visit them.',
    trace: 'Press and drag on the map to move the skier. Pass over dots to identify each leg.',
    browse: 'Select a village or pass to read about it.'
  }[state.tool];
  document.querySelector('.start-heading').hidden = state.tool !== 'connect';
  document.querySelector('.route-panel-top').hidden = isTrace || state.tool === 'browse';
  document.querySelector('#route-stops').innerHTML = stops.map((id, index) => `
    <li><span class="stop-no">${index + 1}</span> <span>${placeName(id)}</span></li>`).join('');
  document.querySelectorAll('[data-pin]').forEach(pin => {
    const active = state.tool === 'browse' ? pin.dataset.pin === state.selected : stops.includes(pin.dataset.pin);
    pin.tabIndex = isTrace ? -1 : 0;
    pin.classList.toggle('active', active);
    pin.setAttribute('aria-pressed', active);
  });

  const segments = circuitLegs(state.stops, state.direction);
  const segment = state.layer === 'road' ? roadSegment : connectSegment;
  const base = state.layer === 'road' ? driveRoute : skiRoute;
  const traced = isTrace && state.trace.length > 1;
  const connected = !isTrace && segments.length > 0;
  stopFlight();
  terrain?.setTracks({
    base, selected: connected ? guidePoints(segments, segment) : [],
    color: state.layer === 'road' ? [.64, .77, 1] : green ? [.42, .94, .59] : [1, .61, .25]
  });
  flight.points = traced ? state.trace : connected ? guidePoints(segments, segment) : green ? [...base].reverse() : base;
  flightRoute.textContent = traced ? 'Your skier trace' : connected ? `${placeName(state.stops[0])} → ${placeName(state.stops.at(-1))}`
    : state.layer === 'road' ? 'Full road circuit' : 'Full Sellaronda circuit';
  document.querySelector('#connection-path').innerHTML = isTrace ? '' : segments.map(({ from, to }) => {
    return `<polyline points="${segment(from, to)}"/>`;
  }).join('');
  renderTrace();
  renderRouteResult();
  routeArrows();
}

function renderTrace() {
  const points = state.tool === 'trace' ? state.trace : [];
  document.querySelector('#trace-path').setAttribute('points', points.map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' '));
  terrain?.setTracks({ trace: points });
  placeSkier();
}

function currentRoute() {
  const isTrace = state.tool === 'trace';
  const stops = isTrace ? traceCheckpoints(state.trace, places) : state.stops;
  return { isTrace, stops, legs: isTrace ? tracedLegs(stops) : circuitLegs(stops, state.direction) };
}

function legText(leg) {
  return state.layer === 'road'
    ? `Follow road signs toward ${placeName(leg.to)}. Check the road report for winter restrictions and closures.`
    : leg.instructions;
}

function renderRouteResult() {
  const { isTrace, stops, legs } = currentRoute();
  const ready = state.tool !== 'browse' && (isTrace ? state.trace.length > 1 : stops.length > 1);
  document.querySelector('#route-result').hidden = !ready;
  document.querySelector('#map-route-guide').hidden = !ready;
  const canEdit = state.tool !== 'browse' && (isTrace ? state.trace.length > 0 : stops.length > 0);
  document.querySelector('#clear-route').disabled = !canEdit;
  document.querySelector('#undo-route').disabled = !canEdit;
  if (!ready) return;
  document.querySelector('#route-result-title').textContent = stops.length > 1
    ? `${placeName(stops[0])} → ${placeName(stops.at(-1))}`
    : 'Custom trace';
  document.querySelector('#route-result-summary').textContent = legs.length
    ? legText(legs[0])
    : 'This trace has fewer than two mapped checkpoints. Draw across nearby dots to get leg-by-leg guidance.';
}

function openGuide() {
  const { isTrace, stops, legs } = currentRoute();
  const road = state.layer === 'road';
  const routeType = road ? 'Road passes' : state.direction === 'green' ? 'Green circuit · Counterclockwise' : 'Orange circuit · Clockwise';
  const guideRoute = stops.map(placeName).join(' → ');
  const note = isTrace
    ? 'A freehand sketch can cross terrain without marked runs. Guidance below covers the mapped checkpoints you passed.'
    : road ? 'This overview shows the order of passes. Check official road reports before driving.'
      : 'This schematic groups the route into sectors. Use official piste signage for the exact lifts and runs, and check the last connection to your return valley.';
  document.querySelector('#guide-content').innerHTML = `
    <p class="guide-type">${isTrace ? 'Freehand trace' : routeType}</p>
    ${guideRoute ? `<p class="guide-waypoints">${guideRoute}</p>` : ''}
    <p>${note}</p>
    ${legs.length ? `<ol class="guide-legs">${legs.map(leg => `<li><strong>${placeName(leg.from)} → ${placeName(leg.to)}</strong><p>${legText(leg)}</p></li>`).join('')}</ol>`
      : '<p class="guide-empty">Trace through two or more checkpoint dots to get section-by-section guidance.</p>'}
    ${road ? planLink(roadStatus, 'Check South Tyrol road conditions') : ''}`;
  document.querySelector('#guide-conditions').hidden = road;
  guide.showModal();
}

function selectTool(tool) {
  state.tool = tool;
  if (tool === 'trace') {
    state.layer = 'ski';
    state.mode = 'ski';
  }
  mapDetail.hidden = true;
  buildMessage.textContent = '';
  renderRoute();
}

function addWaypoint(id) {
  if (!id || id === state.stops.at(-1)) return;
  state.stops.push(id);
  if (village(id) && state.stops.filter(village).length === 1) state.village = id;
  state.selected = id;
  waypointSelect.value = '';
  buildMessage.textContent = state.stops.length === 1 ? `Start at ${placeName(id)}. Choose the next dot.` : '';
  renderRoute();
  if (state.stops.length === 2) openGuide();
}

document.querySelector('.workbench-bar').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button?.dataset.routeMode) selectTool(button.dataset.routeMode);
  if (button?.id === 'undo-route' || button?.id === 'clear-route') {
    const clear = button.id === 'clear-route';
    if (state.tool === 'trace') {
      state.trace = clear ? [] : previousTrace;
      previousTrace = [];
    } else if (clear) state.stops = [];
    else state.stops.pop();
    buildMessage.textContent = '';
    renderRoute();
  }
});
document.querySelector('#add-waypoint').addEventListener('click', () => addWaypoint(waypointSelect.value));
document.querySelector('#open-route-guide').addEventListener('click', openGuide);
document.querySelector('#map-route-guide').addEventListener('click', openGuide);
for (const selector of ['.dialog-close', '#close-guide', '#guide-conditions']) {
  guide.querySelector(selector).addEventListener('click', () => guide.close());
}

function showPlace(id, open = true) {
  const place = places.find(item => item.id === id);
  state.selected = id;
  renderRoute();
  mapDetail.hidden = !open;
  if (open) {
    const destination = encodeURIComponent(`${place.full || place.name}, Dolomites, Italy`);
    const directions = `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
    mapDetail.innerHTML = `<h3>${place.full || place.name} <small>· ${place.altitude}</small></h3><p>${place.detail}</p>
      <div class="place-links">${planLink(directions, 'Directions')}${place.transit ? planLink(place.transit, 'Local bus timetable') : ''}</div>
      <button class="icon-button" aria-label="Close map details">${icon('close')}</button>`;
  }
}

function setStart(id, show = false) {
  state.village = id;
  showPlace(id, show);
}

document.querySelector('#map-pins').innerHTML = places.map(item => `
  <button type="button" class="map-pin ${item.valley ? '' : 'pass'} ${item.west ? 'pin-west' : ''}" data-pin="${item.id}" style="left:${item.x / 7.6}%;top:${item.y / 5.1}%" aria-label="${item.full || item.name}" aria-pressed="false">
    <span class="pin-label">${item.name}</span>
  </button>`).join('');

document.querySelector('#village-grid').innerHTML = villages.map(item => `
  <article class="village-card" data-village="${item.id}">
    <div class="village-image" aria-hidden="true"></div>
    <div class="village-content"><span class="eyebrow">${item.valley} · ${item.altitude}</span><h3>${item.full}</h3>
      <p>${item.detail}</p><button type="button" class="text-link" data-village-choice="${item.id}" aria-label="Start from ${item.full}">Start from here ${icon('arrow-right')}</button>
    </div>
  </article>`).join('');

routeBoard.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.direction) {
    state.direction = button.dataset.direction;
    state.mode = 'ski';
    state.layer = 'ski';
    renderRoute();
  }
  if (button.dataset.layerChoice) {
    if (state.tool === 'trace' && button.dataset.layerChoice === 'road') selectTool('connect');
    state.layer = button.dataset.layerChoice;
    state.mode = state.layer;
    renderRoute();
  }
  if (button.dataset.pin) {
    if (state.tool === 'connect') addWaypoint(button.dataset.pin);
    else if (state.tool === 'browse') showPlace(button.dataset.pin);
  }
  if (button.dataset.zoom && terrain) {
    if (button.dataset.zoom === 'reset') {
      terrain.reset();
      topView.setAttribute('aria-pressed', false);
    } else terrain.zoom(button.dataset.zoom === 'in' ? .82 : 1.22);
  } else if (button.dataset.zoom) {
    if (button.dataset.zoom === 'reset') Object.assign(state, { zoom: 1, panX: 0, panY: 0 });
    else state.zoom = Math.max(1, Math.min(2.2, state.zoom + (button.dataset.zoom === 'in' ? .4 : -.4)));
    transformMap();
  }
  if (button.closest('#map-detail')) {
    mapDetail.hidden = true;
    document.querySelector(`[data-pin="${state.selected}"]`).focus({ preventScroll: true });
  }
});

document.querySelector('#village-grid').addEventListener('click', event => {
  const button = event.target.closest('[data-village-choice]');
  if (!button) return;
  selectTool('connect');
  state.stops = [];
  addWaypoint(button.dataset.villageChoice);
  waypointSelect.focus({ preventScroll: true });
  location.hash = 'loop';
});

function transformMap() {
  if (terrain) {
    terrain.invalidate();
    map.querySelector('[data-zoom="out"]').disabled = false;
    map.querySelector('[data-zoom="in"]').disabled = false;
    return;
  }
  infrastructure?.projectPeaks();
  const maxX = map.clientWidth * (state.zoom - 1) / 2;
  const maxY = map.clientHeight * (state.zoom - 1) / 2;
  state.panX = Math.max(-maxX, Math.min(maxX, state.panX));
  state.panY = Math.max(-maxY, Math.min(maxY, state.panY));
  world.style.transform = `translate(${state.panX}px,${state.panY}px) scale(${state.zoom})`;
  map.classList.toggle('has-zoom', state.zoom > 1);
  map.querySelector('[data-zoom="out"]').disabled = state.zoom <= 1;
  map.querySelector('[data-zoom="in"]').disabled = state.zoom >= 2.2;
}

let drag;
let pointerTravel = 0;
let tracingPointer;
let previousTrace = [];
function tracePoint(event) {
  if (terrain) {
    const bounds = world.getBoundingClientRect();
    let closest;
    let distance = event.pointerType === 'touch' ? 23 : 17;
    for (const place of places) {
      const pin = terrain.project(place, 8);
      if (!pin) continue;
      const separation = Math.hypot(event.clientX - bounds.left - pin.x, event.clientY - bounds.top - pin.y);
      if (separation < distance) {
        closest = place;
        distance = separation;
      }
    }
    return closest ? { x: closest.x, y: closest.y } : terrain.pick(event.clientX, event.clientY);
  }
  const bounds = world.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(760, (event.clientX - bounds.left) * 760 / bounds.width)),
    y: Math.max(0, Math.min(510, (event.clientY - bounds.top) * 510 / bounds.height))
  };
}

const touches = new Map();
let pinchDistance = 0;
const measurePinch = () => {
  const [a, b] = touches.values();
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
};

world.addEventListener('pointerdown', event => {
  if (terrain && state.tool !== 'trace' && event.pointerType === 'touch' && !event.target.closest('button')) {
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    pinchDistance = measurePinch();
    world.setPointerCapture(event.pointerId);
    if (touches.size > 1) {
      drag = undefined;
      return;
    }
  }
  if (state.tool === 'trace' && event.button === 0 && tracingPointer === undefined) {
    const start = tracePoint(event);
    if (!start) return;
    stopFlight();
    previousTrace = state.trace;
    state.trace = [start];
    renderTrace();
    tracingPointer = event.pointerId;
    world.setPointerCapture(event.pointerId);
    return;
  }
  if ((!terrain && state.zoom <= 1) || event.button !== 0 || event.target.closest('button')) return;
  if (terrain) {
    pointerTravel = 0;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    world.setPointerCapture(event.pointerId);
    map.classList.add('dragging');
    return;
  }
  drag = { id: event.pointerId, x: event.clientX - state.panX, y: event.clientY - state.panY };
  world.setPointerCapture(event.pointerId);
  map.classList.add('dragging');
});

world.addEventListener('pointermove', event => {
  if (touches.has(event.pointerId)) {
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const newDistance = measurePinch();
    if (terrain && newDistance && pinchDistance) terrain.zoom(pinchDistance / newDistance);
    pinchDistance = newDistance;
    if (touches.size > 1) return;
  }
  if (tracingPointer === event.pointerId) {
    const point = tracePoint(event);
    const last = state.trace.at(-1);
    if (point && state.trace.length < 2400 && Math.hypot(point.x - last.x, point.y - last.y) >= 2) {
      state.trace.push(point);
      renderTrace();
    }
    return;
  }
  if (drag?.id !== event.pointerId) return;
  if (terrain) {
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    pointerTravel += Math.hypot(x, y);
    if (event.shiftKey) terrain.pan(-x, -y);
    else {
      terrain.orbit(x, y);
      topView.setAttribute('aria-pressed', false);
    }
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    return;
  }
  state.panX = event.clientX - drag.x;
  state.panY = event.clientY - drag.y;
  transformMap();
});

for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  world.addEventListener(type, event => {
    if (terrain && type === 'pointerup' && drag?.id === event.pointerId && pointerTravel < 5) infrastructure.inspect(event);
    touches.delete(event.pointerId);
    pinchDistance = measurePinch();
    if (tracingPointer === event.pointerId) {
      tracingPointer = undefined;
      const finished = type === 'pointerup' && state.trace.length > 1;
      if (!finished) state.trace = previousTrace;
      renderRoute();
      if (finished) openGuide();
    }
    drag = undefined;
    map.classList.remove('dragging');
  });
}
world.addEventListener('click', event => { if (!terrain && state.zoom === 1) infrastructure.inspect(event); });
window.addEventListener('resize', transformMap);
world.addEventListener('wheel', event => {
  if (!terrain) return;
  event.preventDefault();
  terrain.zoom(Math.exp(Math.max(-150, Math.min(150, event.deltaY)) * .002));
}, { passive: false });
world.addEventListener('keydown', event => {
  if (!terrain || event.target !== world) return;
  const tilt = { ArrowUp: [0, 20], ArrowDown: [0, -20], ArrowLeft: [-20, 0], ArrowRight: [20, 0] }[event.key];
  if (tilt) {
    event.preventDefault();
    if (event.shiftKey) terrain.pan(...tilt);
    else {
      terrain.orbit(...tilt);
      topView.setAttribute('aria-pressed', false);
    }
  } else if (['+', '=', '-'].includes(event.key)) {
    event.preventDefault();
    terrain.zoom(event.key === '-' ? 1.22 : .82);
  }
});
topView.addEventListener('click', () => {
  if (terrain) topView.setAttribute('aria-pressed', terrain.toggleTop());
});
contoursButton.addEventListener('click', () => {
  const enabled = contoursButton.getAttribute('aria-pressed') === 'false';
  contoursButton.setAttribute('aria-pressed', enabled);
  terrain?.setContours(enabled);
});
function setExpanded(expanded) {
  expandMap.setAttribute('aria-pressed', expanded);
  expandMap.setAttribute('aria-label', expanded ? 'Exit expanded map' : 'Expand map');
  map.classList.toggle('expanded-map', expanded);
  document.body.classList.toggle('map-expanded', expanded);
  terrain?.invalidate();
}
expandMap.addEventListener('click', () => setExpanded(!map.classList.contains('expanded-map')));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && map.classList.contains('expanded-map') && !document.querySelector('dialog[open]')) setExpanded(false);
});
document.querySelector('#follow-flight').setAttribute('aria-pressed', flight.follow);
document.querySelector('#follow-flight').addEventListener('click', event => {
  flight.follow = !flight.follow;
  event.currentTarget.setAttribute('aria-pressed', flight.follow);
  if (flight.follow && flightMarker()) terrain?.follow(flightMarker());
});
function toggleFlight() {
  if (flight.playing) return stopFlight(false);
  if (flight.position >= 1) flight.position = 0;
  flight.active = true;
  flight.playing = true;
  flight.last = 0;
  renderFlightControls();
  requestFlight();
}
flightButton.addEventListener('click', toggleFlight);
mapFlightButton.addEventListener('click', toggleFlight);
flightProgress.addEventListener('input', () => {
  flight.active = true;
  flight.position = Number(flightProgress.value) / 100;
  flightPercent.textContent = `${flightProgress.value}%`;
  if (terrain && flight.follow && flightMarker()) terrain.follow(flightMarker());
  renderFlightControls();
  placeSkier();
});

function planLink(url, name) {
  return `<a class="text-link" href="${url}" target="_blank" rel="noopener">${name} ${icon('external')}</a>`;
}

function renderPlan() {
  const { village: start, direction, mode, time } = Object.fromEntries(new FormData(planForm));
  const place = village(start);
  document.querySelector('#plan-direction-label').hidden = mode !== 'ski';
  document.querySelector('#save-message').textContent = '';
  const legs = orderedVillages(start, mode === 'ski' ? direction : 'orange');
  const route = [...legs, legs[0]].map(item => item.name).join(' → ');
  const info = {
    ski: [route, 'Allow 5–6 hours for the loop. Check the last connecting lift before you start.', skiStatus, 'Check official lift status'],
    road: [route, 'The four passes can close in winter. Check road conditions and allow time for stops.', roadStatus, 'Check South Tyrol road conditions'],
    bus: [`${place.full} · ${place.valley}`, 'Check local departures and return connections. Services between valleys vary by season.', place.transit, 'Open local timetable']
  }[mode];
  const departure = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) ? `${time} · ` : '';
  document.querySelector('#plan-summary').innerHTML = `<strong>${departure}${info[0]}</strong><p>${info[1]}</p>${planLink(info[2], info[3])}`;
}

document.querySelectorAll('[data-open-planner]').forEach(button => button.addEventListener('click', () => {
  planForm.elements.village.value = state.village;
  planForm.elements.direction.value = state.direction;
  planForm.elements.mode.value = button.dataset.planMode || state.mode;
  planForm.elements.time.value = planOptions.time;
  renderPlan();
  planner.showModal();
}));

planner.querySelector('.dialog-close').addEventListener('click', () => planner.close());
planner.addEventListener('click', event => {
  if (event.target === planner) planner.close();
});
planForm.addEventListener('input', renderPlan);
planForm.addEventListener('submit', event => {
  event.preventDefault();
  Object.assign(planOptions, Object.fromEntries(new FormData(planForm)));
  state.direction = planOptions.direction;
  state.mode = planOptions.mode;
  state.layer = planOptions.mode === 'road' ? 'road' : 'ski';
  if (state.tool === 'trace' && state.layer === 'road') selectTool('connect');
  setStart(planOptions.village);
  try {
    localStorage.setItem('sella-day', JSON.stringify(planOptions));
    document.querySelector('#save-message').textContent = 'Saved on this device.';
  } catch {
    document.querySelector('#save-message').textContent = 'Plan updated for this visit.';
  }
});

const navigation = document.querySelector('#navigation');
const menu = document.querySelector('.menu-button');
function toggleMenu(open) {
  navigation.classList.toggle('is-open', open);
  menu.setAttribute('aria-expanded', open);
}
menu.addEventListener('click', () => toggleMenu(menu.getAttribute('aria-expanded') === 'false'));
navigation.addEventListener('click', event => {
  if (event.target.closest('a')) toggleMenu(false);
});
function updateNavigation() {
  const sections = [...navigation.querySelectorAll('a')];
  const active = sections.findLast(link => document.querySelector(link.hash).getBoundingClientRect().top <= 150) || sections[0];
  sections.forEach(link => link === active ? link.setAttribute('aria-current', 'location') : link.removeAttribute('aria-current'));
}
window.addEventListener('scroll', updateNavigation, { passive: true });

if (!terrain) flatFallback();
renderRoute();
transformMap();
updateNavigation();

const standaloneMap = document.documentElement.hasAttribute('data-standalone');
snowLayer = initSnowLayer({ standalone: standaloneMap, getTerrain: () => terrain });
const operations = initConditions({
  standalone: standaloneMap,
  onReport: infrastructure.setReport,
  onLocate(id) {
    selectTool('browse');
    state.layer = 'ski';
    renderRoute();
    const point = infrastructure.showFeature(id);
    if (point && terrain) terrain.follow(point);
    map.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'start' });
    world.focus({ preventScroll: true });
  }
});
const refreshMap = document.querySelector('#refresh-map-conditions');
refreshMap.addEventListener('click', async () => {
  refreshMap.disabled = true;
  try {
    await Promise.allSettled([operations.refresh(), snowLayer.refresh()]);
  } finally {
    refreshMap.disabled = false;
  }
});
