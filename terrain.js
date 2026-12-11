import { geoFrame } from './geodata.js';

const terrainClamp = (value, min, max) => Math.max(min, Math.min(max, value));
const terrainMix = (start, end, amount) => start + (end - start) * amount;
const terrainSmooth = value => {
  const t = terrainClamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

const terrainBytes = Uint8Array.from(atob(geoFrame.elevation), character => character.charCodeAt(0));
const terrainGrid = new DataView(terrainBytes.buffer);
const [terrainGridWidth, terrainGridHeight] = geoFrame.size;

function terrainHeight(x, z) {
  const horizontal = terrainClamp((x + 380) / 760, 0, 1) * (terrainGridWidth - 1);
  const vertical = terrainClamp((z + 255) / 510, 0, 1) * (terrainGridHeight - 1);
  const col = Math.min(terrainGridWidth - 2, Math.floor(horizontal));
  const row = Math.min(terrainGridHeight - 2, Math.floor(vertical));
  const sample = (dx, dy) => terrainGrid.getUint16(((row + dy) * terrainGridWidth + col + dx) * 2, true);
  const wet = terrainMix(sample(0, 0), sample(1, 0), horizontal - col);
  const dry = terrainMix(sample(0, 1), sample(1, 1), horizontal - col);
  const elevation = terrainMix(wet, dry, vertical - row);
  const overflow = Math.max(0, Math.abs(x) - 380, Math.abs(z) - 255);
  // 36 ground meters per map unit, with 1.8× vertical magnification.
  return Math.max(0, (elevation - 970) * .05) * terrainSmooth(1 - overflow / 50);
}

const terrainVertex = `
attribute vec3 aPoint;
attribute vec3 aNormal;
uniform vec3 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uForward;
uniform vec2 uLens;
varying vec3 vPoint;
varying vec3 vNormal;
void main() {
  vec3 fromEye = aPoint - uEye;
  float depth = dot(fromEye, uForward);
  gl_Position = vec4(dot(fromEye, uRight) * uLens.x, dot(fromEye, uUp) * uLens.y, depth * 1.008 - 20.08, depth);
  vPoint = aPoint;
  vNormal = aNormal;
}
`;

const terrainFragment = `
precision mediump float;
varying vec3 vPoint;
varying vec3 vNormal;
uniform vec3 uEye;
uniform vec4 uTint;
uniform float uLayer;
uniform float uContours;
uniform sampler2D uSnow;
uniform float uSnowEnabled;
void main() {
  if (uLayer > 0.5) {
    gl_FragColor = uTint;
    return;
  }
  float altitude = vPoint.y;
  vec3 normal = normalize(vNormal);
  float daylight = max(0.0, dot(normal, normalize(vec3(-0.74, 0.82, 0.28))));
  float forest = (1.0 - smoothstep(44.0, 71.0, altitude)) * smoothstep(0.65, 0.96, normal.y);
  float relief = smoothstep(30.0, 122.0, altitude);
  float variation = 0.5 + 0.5 * sin(vPoint.x * 0.041 + sin(vPoint.z * 0.032) * 2.0) * sin(vPoint.z * 0.067);
  vec3 vegetation = mix(vec3(0.18, 0.26, 0.13), vec3(0.32, 0.43, 0.22), variation);
  vec3 rock = mix(vec3(0.47, 0.34, 0.22), vec3(0.74, 0.65, 0.51), relief);
  vec3 color = mix(rock + variation * 0.035, vegetation, forest) * (0.50 + daylight * 0.59);
  vec2 snowUV = (vPoint.xz + vec2(380.0, 255.0)) / vec2(760.0, 510.0);
  float inFrame = step(0.0, snowUV.x) * step(snowUV.x, 1.0) * step(0.0, snowUV.y) * step(snowUV.y, 1.0);
  vec2 snowCell = texture2D(uSnow, snowUV).rg;
  float snow = snowCell.r * snowCell.g * uSnowEnabled * inFrame;
  vec3 snowColor = mix(vec3(0.62, 0.68, 0.72), vec3(0.98, 0.97, 0.92), 0.38 + daylight * 0.62);
  color = mix(color, snowColor, snow);
  float unknown = (1.0 - snowCell.g) * uSnowEnabled * inFrame;
  float hatch = step(0.72, fract((vPoint.x + vPoint.z) / 9.0));
  color = mix(color, vec3(0.48, 0.51, 0.52), unknown * (0.20 + hatch * 0.23));
  float line = 1.0 - smoothstep(0.026, 0.090, abs(fract(altitude / 9.0) - 0.5));
  color += vec3(0.105, 0.14, 0.095) * line * smoothstep(2.0, 25.0, altitude) * uContours;
  float gridX = 1.0 - smoothstep(0.015, 0.034, abs(fract(vPoint.x / 47.0) - 0.5));
  float gridZ = 1.0 - smoothstep(0.015, 0.034, abs(fract(vPoint.z / 47.0) - 0.5));
  color += vec3(0.027, 0.105, 0.15) * max(gridX, gridZ) * (1.0 - smoothstep(6.0, 28.0, altitude));
  float glimmer = smoothstep(0.77, 0.99, abs(sin(vPoint.x * 0.84 + vPoint.z * 0.52) * sin(vPoint.z * 1.11)));
  color += glimmer * 0.018;
  float fade = 1.0 - smoothstep(0.63, 1.0, length(vec2(vPoint.x / 558.0, vPoint.z / 389.0)));
  gl_FragColor = vec4(color, fade);
}
`;

function createTerrainProgram(gl) {
  const shaders = [[gl.VERTEX_SHADER, terrainVertex], [gl.FRAGMENT_SHADER, terrainFragment]];
  const program = gl.createProgram();
  for (const [type, source] of shaders) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function terrainMesh() {
  const columns = 286;
  const rows = 211;
  const vertices = new Float32Array(columns * rows * 6);
  const indices = new Uint16Array((columns - 1) * (rows - 1) * 6);
  let indexOffset = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const index = row * columns + col;
      const x = terrainMix(-454, 454, col / (columns - 1));
      const z = terrainMix(-315, 315, row / (rows - 1));
      vertices.set([
        x, terrainHeight(x, z), z,
        (terrainHeight(x - 2, z) - terrainHeight(x + 2, z)) / 4, 1,
        (terrainHeight(x, z - 2) - terrainHeight(x, z + 2)) / 4
      ], index * 6);
      if (row && col) {
        const north = index - columns;
        indices.set([north - 1, index - 1, north, north, index - 1, index], indexOffset);
        indexOffset += 6;
      }
    }
  }
  return { vertices, indices };
}

function terrainRibbon(points, width, lift) {
  if (points.length < 2) return new Float32Array();
  const vertices = new Float32Array(points.length * 12);
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    const previous = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    const length = Math.hypot(next.x - previous.x, next.y - previous.y) || 1;
    const dx = (next.y - previous.y) * width / length;
    const dz = (previous.x - next.x) * width / length;
    const x = point.x - 380;
    const z = point.y - 255;
    vertices.set([
      x + dx, terrainHeight(x + dx, z + dz) + lift, z + dz, 0, 1, 0,
      x - dx, terrainHeight(x - dx, z - dz) + lift, z - dz, 0, 1, 0
    ], index * 12);
  }
  return vertices;
}

export function createTerrainViewport(canvas, { onView, onFrame, onFallback }) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
  if (!gl) return null;
  let program;
  try {
    program = createTerrainProgram(gl);
  } catch {
    return null;
  }

  gl.useProgram(program);
  const point = gl.getAttribLocation(program, 'aPoint');
  const normal = gl.getAttribLocation(program, 'aNormal');
  const uniform = Object.fromEntries(['Eye', 'Right', 'Up', 'Forward', 'Lens', 'Tint', 'Layer', 'Contours', 'Snow', 'SnowEnabled']
    .map(name => [name, gl.getUniformLocation(program, `u${name}`)]));
  const sceneGeometry = terrainMesh();
  const surface = gl.createBuffer();
  const elementBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, surface);
  gl.bufferData(gl.ARRAY_BUFFER, sceneGeometry.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elementBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sceneGeometry.indices, gl.STATIC_DRAW);
  const snowTexture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, snowTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.uniform1i(uniform.Snow, 0);
  gl.enableVertexAttribArray(point);
  gl.enableVertexAttribArray(normal);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const ribbons = Array.from({ length: 4 }, () => gl.createBuffer());
  const lens = [1, 1];
  let tracks = { base: [], selected: [], trace: [], color: [0.97, 0.55, 0.25] };
  let contours = true;
  let snowVisible = false;
  let isTop = false;
  let pending = 0;
  let lost = false;
  const defaultView = () => ({
    yaw: -.12, pitch: .96, distance: canvas.parentElement.clientWidth < 650 ? 1030 : 840, x: 0, z: 0
  });
  const goal = defaultView();
  const view = { ...goal };
  let vectors;
  let width = 1;
  let height = 1;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function updateCamera() {
    const sin = Math.sin(view.yaw), cos = Math.cos(view.yaw);
    const cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    vectors = {
      eye: [view.x + view.distance * cp * sin, 52 + view.distance * sp, view.z + view.distance * cp * cos],
      right: [cos, 0, -sin],
      up: [-sin * sp, cp, -cos * sp],
      forward: [-sin * cp, -sp, -cos * cp]
    };
    lens[1] = 2.43;
    lens[0] = lens[1] * height / width;
  }

  function vertexBuffer(buffer) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(point, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 24, 12);
  }

  const styles = [
    { field: 'base', width: 3.1, lift: 5, opacity: .48 },
    { field: 'base', width: 1.3, lift: 6, opacity: .86 },
    { field: 'selected', width: 3.8, lift: 9, opacity: 1, color: [.37, .98, 1] },
    { field: 'trace', width: 3.1, lift: 9, opacity: 1, color: [.81, .53, 1] }
  ];
  let layers = [];
  let infrastructure = [];
  const infrastructureBuffers = Array.from({ length: 7 }, () => gl.createBuffer());
  const infrastructureLegend = {
    'slope-unknown': [.59, .69, .79, .76],
    'lift-unknown': [.70, .83, 1, .95],
    'slope-open': [.39, 1, .65, .92],
    'lift-open': [.39, 1, .65, 1],
    'slope-closed': [1, .35, .39, .96],
    'lift-closed': [1, .35, .39, 1],
    highlight: [.57, .93, 1, .92]
  };

  function updateInfrastructure(features, selected) {
    const groups = Object.fromEntries(Object.keys(infrastructureLegend).map(key => [key, []]));
    for (const feature of features) {
      const skiLift = feature.kind === 'lift';
      const ribbons = groups[`${feature.kind}-${feature.status}`];
      for (const part of feature.parts) {
        ribbons.push(terrainRibbon(part, skiLift ? 1.26 : .89, skiLift ? 7 : 5));
        if (selected === feature.id) groups.highlight.push(terrainRibbon(part, 3.2, 4));
      }
    }
    infrastructure = Object.entries(groups).map(([name, paths], index) => {
      const geometry = paths.filter(path => path.length);
      const size = geometry.reduce((sum, path) => sum + path.length, 0) + Math.max(0, geometry.length - 1) * 12;
      const vertices = new Float32Array(size);
      let offset = 0;
      for (const path of geometry) {
        if (offset) {
          vertices.copyWithin(offset, offset - 6, offset);
          vertices.set(path.subarray(0, 6), offset + 6);
          offset += 12;
        }
        vertices.set(path, offset);
        offset += path.length;
      }
      const buffer = infrastructureBuffers[index];
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
      return { buffer, size: size / 6, color: infrastructureLegend[name] };
    });
  }

  function updateLayers() {
    layers = styles.map((style, index) => {
      const vertices = terrainRibbon(tracks[style.field], style.width, style.lift);
      gl.bindBuffer(gl.ARRAY_BUFFER, ribbons[index]);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
      return { buffer: ribbons[index], size: vertices.length / 6, color: [...(style.color || tracks.color), style.opacity] };
    });
  }

  function invalidate() {
    if (!pending && !lost) pending = requestAnimationFrame(render);
  }

  function render(time) {
    pending = 0;
    width = Math.max(canvas.clientWidth, 1);
    height = Math.max(canvas.clientHeight, 1);
    const density = Math.min(devicePixelRatio || 1, 1.75);
    if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
    }
    const moving = Object.keys(view).some(key => Math.abs(view[key] - goal[key]) > .002);
    for (const key of Object.keys(view)) view[key] = terrainMix(view[key], goal[key], moving && !reducedMotion.matches ? .21 : 1);
    updateCamera();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(uniform.Eye, vectors.eye);
    gl.uniform3fv(uniform.Right, vectors.right);
    gl.uniform3fv(uniform.Up, vectors.up);
    gl.uniform3fv(uniform.Forward, vectors.forward);
    gl.uniform2fv(uniform.Lens, lens);
    gl.uniform1f(uniform.Contours, contours ? 1 : 0);
    gl.uniform1f(uniform.SnowEnabled, snowVisible ? 1 : 0);
    gl.uniform1f(uniform.Layer, 0);
    vertexBuffer(surface);
    gl.drawElements(gl.TRIANGLES, sceneGeometry.indices.length, gl.UNSIGNED_SHORT, 0);

    gl.uniform1f(uniform.Layer, 1);
    for (const layer of infrastructure) {
      if (!layer.size) continue;
      vertexBuffer(layer.buffer);
      gl.uniform4fv(uniform.Tint, layer.color);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, layer.size);
    }
    for (const layer of layers) {
      if (!layer.size) continue;
      vertexBuffer(layer.buffer);
      gl.uniform4fv(uniform.Tint, layer.color);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, layer.size);
    }
    onView(view);
    if (onFrame(time) || moving) invalidate();
  }

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  function project(mapPoint, lift = 12) {
    if (!vectors) return null;
    const x = mapPoint.x - 380, z = mapPoint.y - 255;
    const local = [x - vectors.eye[0], terrainHeight(x, z) + lift - vectors.eye[1], z - vectors.eye[2]];
    const depth = dot(local, vectors.forward);
    if (depth <= 10) return null;
    const screenX = (dot(local, vectors.right) * lens[0] / depth + 1) * width / 2;
    const screenY = (1 - dot(local, vectors.up) * lens[1] / depth) * height / 2;
    return { x: screenX, y: screenY };
  }

  function pick(clientX, clientY) {
    if (!vectors) return null;
    const bounds = canvas.getBoundingClientRect();
    const x = ((clientX - bounds.left) / width * 2 - 1) / lens[0];
    const y = (1 - (clientY - bounds.top) / height * 2) / lens[1];
    const ray = vectors.forward.map((value, index) => value + x * vectors.right[index] + y * vectors.up[index]);
    const at = distance => vectors.eye.map((value, index) => value + ray[index] * distance);
    const difference = ([px, py, pz]) => py - terrainHeight(px, pz);
    for (let distance = 10; distance < 2400; distance += 14) {
      if (difference(at(distance)) > 0) continue;
      let near = distance - 14, far = distance;
      for (let step = 0; step < 10; step += 1) {
        const middle = (near + far) / 2;
        if (difference(at(middle)) > 0) near = middle;
        else far = middle;
      }
      const [px, , pz] = at(far);
      return { x: terrainClamp(px + 380, 0, 760), y: terrainClamp(pz + 255, 0, 510) };
    }
    return null;
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(pending);
    onFallback();
  });

  invalidate();
  return {
    project, pick, invalidate,
    setTracks(next) {
      tracks = { ...tracks, ...next };
      updateLayers();
      invalidate();
    },
    setSnow(report) {
      snowVisible = Boolean(report);
      if (report) {
        const [width, height] = report.size;
        const pixels = new Uint8Array(width * height * 4);
        report.coverage.forEach((value, index) => {
          if (value !== null) pixels.set([Math.round(value * 255), 255, 0, 255], index * 4);
        });
        gl.bindTexture(gl.TEXTURE_2D, snowTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      }
      invalidate();
    },
    setInfrastructure(features, selected) {
      updateInfrastructure(features, selected);
      invalidate();
    },
    setContours(enabled) { contours = enabled; invalidate(); },
    orbit(x, y) {
      isTop = false;
      goal.yaw -= x * .007;
      goal.pitch = terrainClamp(goal.pitch + y * .005, .34, 1.52);
      invalidate();
    },
    pan(x, y) {
      const sin = Math.sin(goal.yaw), cos = Math.cos(goal.yaw);
      goal.x = terrainClamp(goal.x + x * cos - y * sin, -310, 310);
      goal.z = terrainClamp(goal.z - x * sin - y * cos, -225, 225);
      invalidate();
    },
    zoom(factor) {
      goal.distance = terrainClamp(goal.distance * factor, 360, 1650);
      invalidate();
    },
    toggleTop() {
      isTop = !isTop;
      goal.pitch = isTop ? 1.52 : defaultView().pitch;
      if (isTop) goal.yaw = 0;
      invalidate();
      return isTop;
    },
    reset() {
      isTop = false;
      Object.assign(goal, defaultView());
      invalidate();
    },
    follow(mapPoint) {
      goal.x = (mapPoint.x - 380) * .78;
      goal.z = (mapPoint.y - 255) * .78;
      invalidate();
    }
  };
}
