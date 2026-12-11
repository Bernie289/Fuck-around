"""Generate the mapped Sellaronda frame from the pinned public source snapshots."""
import argparse
import base64
import gzip
import json
import math
import struct
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
BOUNDS = (11.70, 46.423, 12.055, 46.587)
DEM_BOUNDS = (11.70, 46.22, 12.62, 46.85)
DEM_SIZE = 1600
GRID = (322, 218)

PEAKS = {
    307292232: "Piz Boè",
    1838701719: "Sassolungo",
    534251275: "Marmolada · Punta Penia",
    307292644: "Sasso Piatto",
    3452775202: "Sass Pordoi",
    497544672: "Grande Cir",
    2409254827: "Cunturines",
    7866507327: "Mesola",
    3588576777: "Piz Ciavazes",
}
PASSES = {
    1623822124: "gardena",
    245803472: "campolongo",
    3564946399: "pordoi",
    272338771: "sella",
}


def project(lon, lat):
    west, south, east, north = BOUNDS
    return (round((lon - west) * 760 / (east - west), 2),
            round((north - lat) * 510 / (north - south), 2))


def clip_segment(a, b):
    lower, upper = 0, 1
    dx, dy = b[0] - a[0], b[1] - a[1]
    for p, q in [(-dx, a[0]), (dx, 760 - a[0]), (-dy, a[1]), (dy, 510 - a[1])]:
        if not p:
            if q < 0:
                return None
            continue
        if p < 0:
            lower = max(lower, q / p)
        else:
            upper = min(upper, q / p)
        if lower > upper:
            return None
    return tuple((round(a[0] + dx * t, 2), round(a[1] + dy * t, 2)) for t in (lower, upper))


def clipped_tracks(coordinates):
    positions = [project(lon, lat) for lon, lat, *_ in coordinates]
    parts = []
    for a, b in zip(positions, positions[1:]):
        segment = clip_segment(a, b)
        if segment is None or segment[0] == segment[1]:
            continue
        start, end = segment
        if parts and parts[-1][-1] == start:
            parts[-1].append(end)
        else:
            parts.append([start, end])
    return parts


def feature_rows(ski):
    for group, kind in (("trails", "slope"), ("lifts", "lift")):
        objects = {}
        for record in ski[group]:
            parts = clipped_tracks(record["geometry"]["coordinates"])
            if not parts:
                continue
            feature_id = record["id"].rsplit("-", 1)[0] if kind == "slope" else record["id"]
            group_record = objects.setdefault(feature_id, {
                "id": feature_id,
                "kind": kind,
                "name": (record.get("name") or {}).get("en"),
                "ref": record.get("ref"),
                "detail": record.get("difficulty") if kind == "slope" else record.get("type"),
                "parts": [],
            })
            group_record["parts"].extend(parts)
        yield from objects.values()


def crop_dem(path):
    raw = struct.unpack(f"<{DEM_SIZE ** 2}H", path.read_bytes())
    west, south, east, north = BOUNDS
    dem_west, dem_south, dem_east, dem_north = DEM_BOUNDS
    width, height = GRID
    grid = []
    for row in range(height):
        lat = north + (south - north) * row / (height - 1)
        sy = (dem_north - lat) / (dem_north - dem_south) * (DEM_SIZE - 1)
        y = int(sy)
        for col in range(width):
            lon = west + (east - west) * col / (width - 1)
            sx = (lon - dem_west) / (dem_east - dem_west) * (DEM_SIZE - 1)
            x = int(sx)
            top = raw[y * DEM_SIZE + x] * (1 - sx + x) + raw[y * DEM_SIZE + x + 1] * (sx - x)
            bottom = raw[(y + 1) * DEM_SIZE + x] * (1 - sx + x) + raw[(y + 1) * DEM_SIZE + x + 1] * (sx - x)
            grid.append(round(top * (1 - sy + y) + bottom * (sy - y)))
    return grid


def fallback_relief(grid):
    width, height = GRID
    pixels = []
    for y in range(height):
        for x in range(width):
            z = grid[y * width + x]
            dx = (grid[y * width + min(width - 1, x + 1)] - grid[y * width + max(0, x - 1)]) / 180
            dy = (grid[min(height - 1, y + 1) * width + x] - grid[max(0, y - 1) * width + x]) / 180
            brightness = max(0, (.68 + .57 * dx + .39 * dy) / math.sqrt(1 + dx * dx + dy * dy))
            vegetation = max(0, min(1, (2400 - z) / 530)) * max(0, 1 - math.hypot(dx, dy) * 1.3)
            altitude = max(0, min(1, (z - 1500) / 1800))
            contour = 9 if z % 140 < 16 else 0
            green = (61, 83, 43)
            rock = (114 + 65 * altitude, 83 + 66 * altitude, 54 + 67 * altitude)
            light = .49 + .65 * brightness
            pixels.append(tuple(round((stone + (plant - stone) * vegetation) * light + contour)
                                for plant, stone in zip(green, rock)))
    image = Image.new("RGB", GRID)
    image.putdata(pixels)
    image.save(ROOT / "assets/sella-relief.webp", quality=90)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("terrain", type=Path)
    parser.add_argument("ski", type=Path)
    parser.add_argument("osm", type=Path)
    args = parser.parse_args()
    ski = json.loads(args.ski.read_bytes())
    with gzip.open(args.osm, "rt", encoding="utf-8") as file:
        osm = json.load(file)
    nodes = {item["id"]: item for item in osm["elements"] if item["type"] == "node"}
    pins = {
        record["name"]["en"].lower(): project(*record["location"]["coordinates"][:2])
        for record in ski["villages"]
    }
    for osm_id, name in PASSES.items():
        pin = nodes[osm_id]
        pins[name] = project(pin["lon"], pin["lat"])
    peaks = []
    for osm_id, name in PEAKS.items():
        pin = nodes[osm_id]
        x, y = project(pin["lon"], pin["lat"])
        peaks.append({"name": name, "ele": int(pin["tags"]["ele"]), "x": x, "y": y})
    grid = crop_dem(args.terrain)
    assert 500 < min(grid) < 1500 and 3200 < max(grid) < 3500
    fallback_relief(grid)
    elevation = base64.b64encode(struct.pack(f"<{len(grid)}H", *grid)).decode()
    rows = list(feature_rows(ski))
    data = {"version": ski["version"], "bounds": BOUNDS, "pins": pins, "peaks": peaks, "size": GRID, "elevation": elevation}
    with (ROOT / "geodata.js").open("w", encoding="utf-8") as file:
        file.write("// Generated by scripts/build-geodata.py. See README for source terms.\n")
        file.write(f"export const geoFrame = {json.dumps(data, ensure_ascii=False, separators=(',', ':'))};\n")
        file.write("export const geoSkiFeatures = [\n")
        for record in rows:
            file.write(f"  {json.dumps(record, ensure_ascii=False, separators=(',', ':'))},\n")
        file.write("];\n")
    print(f"{sum(r['kind']=='slope' for r in rows)} pistes, {sum(r['kind']=='lift' for r in rows)} lifts, {len(peaks)} peaks. DEM {min(grid)}–{max(grid)} m.")


if __name__ == "__main__":
    main()
