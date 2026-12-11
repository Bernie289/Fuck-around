import { geoFrame } from './geodata.js';

const snowModelSource = 'https://open-meteo.com/en/docs/dwd-api';
const snowModelExtent = [7, 5];
const snowForecastUrl = 'https://api.open-meteo.com/v1/dwd-icon';

export function normalizeSnowFrame(frame, now = Date.now()) {
  if (!frame || !['observed', 'modelled'].includes(frame.kind)) return null;
  const [width, height] = Array.isArray(frame.size) ? frame.size : [];
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2 || width > 256 || height > 256) return null;
  const [west, south, east, north] = Array.isArray(frame.bounds) ? frame.bounds : [];
  const extent = [west, south, east, north];
  if (!extent.every((coordinate, index) => Number.isFinite(coordinate) && Math.abs(coordinate - geoFrame.bounds[index]) < .000001)) return null;
  const updated = Date.parse(frame.updatedAt);
  const maxAge = frame.kind === 'observed' ? 48 * 3600000 : 3 * 3600000;
  if (!Number.isFinite(updated) || updated > now + 5 * 60000 || now - updated > maxAge) return null;
  if (!Array.isArray(frame.coverage) || frame.coverage.length !== width * height) return null;
  const coverage = frame.coverage.map(value => Number.isFinite(value) && value >= 0 && value <= 1 ? value : null);
  if (!coverage.some(value => value !== null)) return null;
  return { ...frame, updatedAt: new Date(updated).toISOString(), coverage };
}

function modelUrl() {
  const [west, south, east, north] = geoFrame.bounds;
  const [width, height] = snowModelExtent;
  const latitudes = [];
  const longitudes = [];
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      latitudes.push((north - (north - south) * (row + .5) / height).toFixed(4));
      longitudes.push((west + (east - west) * (column + .5) / width).toFixed(4));
    }
  }
  const query = new URLSearchParams({
    latitude: latitudes.join(','), longitude: longitudes.join(','),
    hourly: 'snow_depth', past_days: '1', forecast_days: '1',
    timeformat: 'unixtime', timezone: 'GMT', models: 'icon_seamless'
  });
  return `${snowForecastUrl}?${query}`;
}

export async function fetchSnowModel({ now = Date.now(), fetcher = fetch } = {}) {
  const response = await fetcher(modelUrl(), { signal: AbortSignal.timeout(7500), headers: { Accept: 'application/json' } });
  if (!response.ok) return null;
  const locations = await response.json();
  if (!Array.isArray(locations) || locations.length !== snowModelExtent[0] * snowModelExtent[1]) return null;
  const reference = locations.find(location => Array.isArray(location?.hourly?.time));
  const timestamp = reference?.hourly.time.findLast(time => typeof time === 'number' && time <= now / 1000);
  if (!timestamp) return null;
  const coverage = locations.map(location => {
    if (location?.hourly_units?.snow_depth !== 'm' || !Array.isArray(location.hourly?.time)) return null;
    const index = location.hourly.time.indexOf(timestamp);
    const depth = location.hourly.snow_depth?.[index];
    return Number.isFinite(depth) && depth >= 0 ? Number(depth >= .02) : null;
  });
  return normalizeSnowFrame({
    kind: 'modelled', source: snowModelSource, attribution: 'DWD ICON via Open-Meteo',
    size: snowModelExtent, bounds: geoFrame.bounds, updatedAt: new Date(timestamp * 1000).toISOString(), coverage
  }, now);
}
