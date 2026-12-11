# Sella route map

Run `npm start` with Node.js 24 to launch the map on port 3000. Set `PORT` to use another port.

## Flight deck

Drag the terrain to orbit, Shift-drag to pan, and scroll or pinch to zoom. Use Top view to plan with a clear overhead view. Connect waypoints or trace a line, then play, scrub, or speed up a flight along the selected route. Browsers without WebGL show a two-dimensional map of the same area.

## Standalone HTML

Run `npm run build:html` to generate `sellaronda.html`. Open the file directly in your browser. The terrain, fonts, map controls, skier tracing, and route guides are bundled in the file. The standalone version links to the resort's online conditions reports.

## Slope reports

The app reads timestamped LTS operating flags from the [South Tyrol Open Data Hub content API](https://tourism.api.opendatahub.com/v1/ODHActivityPoi) by default. It queries runs and lifts separately within the Sellaronda area. The source publishes open flags through its [LTS import mapping](https://github.com/noi-techpark/odh-importer-v2-core/blob/a1e3e3bb353ed31453a04a295567c1b700065e46/LTSAPI/Parser/activity/ActivityParser.cs). Map matches require both an exact normalized name in a provider language and a nearby coordinate. Fresh readings without a unique map match are available in the in-page list. Coverage depends on the participating operators and report freshness.

Set `SELLA_STATUS_FEED_URL` to the URL of an authorized operator feed or its normalized JSON adapter. Return the timestamp of the upstream observations and the run-level status supplied by the operator.

```json
{
  "updatedAt": "2026-12-10T08:30:00+01:00",
  "slopes": [
    { "name": "Example run", "area": "Alta Badia", "status": "open" }
  ]
}
```

Valid values are `open`, `closed`, and `unknown`. The app checks upstream every five minutes and displays report data for up to 45 minutes. Lift availability and road restrictions are separate from slope status. The route map is schematic and a drawn route does not establish that terrain is skiable.

## Geographic data

The map uses a 1.8× vertical exaggeration of Copernicus DEM elevations, covering 11.70–12.055° E and 46.423–46.587° N. It contains modified Copernicus DEM data. The underlying DEM crop and OpenStreetMap peak/pass snapshot come from [AuralisApps/dolomites-3d-explorer](https://github.com/AuralisApps/dolomites-3d-explorer/tree/1baead5d18942bfe98d9169ff166e5e27bfe845f).

Mapped ski geometry is from [SlopePlan’s November 2026 Sellaronda OpenSkiData snapshot](https://github.com/srgal/slopeplan-data/tree/75706378288c76e966f90e6486647513ec924346/sella-ronda), clipped to the map frame. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [OpenSkiData](https://openskidata.org/). The derived ski database in `geodata.js` is available under the [ODbL 1.0](assets/ODbL-ski-data.txt). Rebuild it with `python scripts/build-geodata.py terrain-hd.bin terrain.json osm-data.json.gz` (Pillow required).

The orange and green circuit guides connect the geographic waypoints schematically. Separate piste and lift layers show mapped geometry. Opening colors require a fresh operator observation. For a normalized combined report, send both `slopes` and `lifts` arrays. A record may carry the optional `mapId` from `geodata.js`; without it, the map accepts only an unambiguous exact normalized name for that feature type. A report timestamp or per-feature `updatedAt` must describe the upstream observation. Older, missing, conflicting, or unmatched readings display as unknown.

## Mountain surface and snow

Green and brown are elevation- and slope-based terrain styling. The white overlay comes from a recent snow data grid, with gray for unknown cells. The default provider is [DWD ICON via Open-Meteo](https://open-meteo.com/en/docs/dwd-api). Its coarse cells display white when the model reports at least 2 cm of snow and expire after three hours. The offline HTML keeps the terrain map usable and offers a button to request the model when online.

Set `SELLA_SNOW_COVER_FEED_URL` to an authorized observation feed to use observed coverage instead. Return `kind: "observed"`, an ISO `updatedAt`, `bounds: [11.70, 46.423, 12.055, 46.587]`, `size: [width, height]`, and a flat row-major `coverage` array with fractions from 0 to 1 or `null` for missing cells. The first cell is in the northwest corner. Optional `source` and `attribution` values identify the data provider. Observations expire after 48 hours.

Use **Refresh conditions** beside the map to request operations and snow together. The map offers separate open, closed, and unknown filters. The conditions list can focus an identified lift or run back on the map. If no custom feed is configured and the server has no fresh public data, the browser can request the same public feeds directly. The standalone HTML uses those browser requests when you refresh in the map. Operations and snow are independently sourced, and unavailable or expired data remains unknown.
