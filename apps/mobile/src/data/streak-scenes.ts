import { beaconSpire, ridgeTrail, tidalGate, type Point, type Solid } from './streak-scene-meshes';

export const STREAK_SCENES = {
  ridge: { name: 'Ridge Trail', mesh: ridgeTrail, color: '#A895FF', lightColor: '#6028DB', pigments: [[146, 125, 244], [185, 168, 255]], lightPigments: [[101, 47, 226], [157, 80, 255]],
    accents: [[6, 7, 8], [9, 10, 11], [12, 13, 14], [2], [3], [4], [5]] },
  beacon: { name: 'Beacon Spire', mesh: beaconSpire, color: '#EF905E', lightColor: '#C34300', pigments: [[239, 124, 80], [255, 178, 113]], lightPigments: [[226, 75, 13], [255, 123, 30]],
    accents: [[11, 3], [5], [12], [13, 14], [7], [8], [9, 10]] },
  tidal: { name: 'Tidal Gate', mesh: tidalGate, color: '#57CDBA', lightColor: '#007C6C', pigments: [[87, 205, 186], [124, 233, 213]], lightPigments: [[0, 142, 120], [10, 201, 159]],
    accents: [[6, 18], [10, 11], [19], [20], [7], [9], [8]] },
} as const;

export type StreakScene = keyof typeof STREAK_SCENES;
export const STREAK_SCENE_IDS = Object.keys(STREAK_SCENES) as StreakScene[];
export const DEFAULT_STREAK_SCENE: StreakScene = 'ridge';
export function isStreakScene(value: unknown): value is StreakScene {
  return typeof value === 'string' && Object.hasOwn(STREAK_SCENES, value);
}

// Geometry stages map to groups of pieces in the meshes.
const SCENE_MILESTONES = [7, 10, 21, 30, 45, 60, 90];

export function sceneProgress(streak: number) {
  const stage = SCENE_MILESTONES.filter(days => days <= streak).length;
  const goal = SCENE_MILESTONES[stage] ?? 90;
  const previous = stage === 0 ? 0 : SCENE_MILESTONES[stage - 1];
  // Identify the next group even at the start of a milestone.
  const glow = goal === previous ? 0 : 0.42 + 0.58 * (streak - previous) / (goal - previous);
  return { stage, goal, days: Math.min(streak, goal), glow };
}

export const SCENE_GLOW_PEAK = 1.6;
const sceneGlowLow = 0.2;
const sceneGlowCenter = (SCENE_GLOW_PEAK + sceneGlowLow) / 2;
const sceneGlowAmplitude = (SCENE_GLOW_PEAK - sceneGlowLow) / 2;
const sceneGlowStart = Math.acos((1 - sceneGlowCenter) / sceneGlowAmplitude);

export function sceneGlowStrength(phase: number) {
  'worklet';
  return sceneGlowCenter + sceneGlowAmplitude * Math.cos(phase * 2 * Math.PI + sceneGlowStart);
}

type Face = { vertices: Point[]; normal: Point; plane: number; solid: number };
type Node = { face: Face; coplanar: Face[]; front: Node | null; back: Node | null };
type ProjectableFace = { vertices: number[]; normal: Point; color: number; emissive: boolean };
type DrawNode = { normal: Point; faces: ProjectableFace[]; front: number; back: number };
export type GlowSource = { center: Point; radius: number };
type Geometry = { points: Point[]; nodes: DrawNode[]; colors: string[]; pathLimit: number; glowSources: GlowSource[] };
const EPSILON = 0.00001;
const subtract = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function dot(a: Point, b: Point) {
  'worklet';
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
const unit = (p: Point): Point => {
  const length = Math.hypot(...p);
  return [p[0] / length, p[1] / length, p[2] / length];
};
const keyLight = unit([-0.5, 0.84, 0.46]);
const centerOf = (points: Point[]): Point => points.reduce<Point>(
  (sum, p) => [sum[0] + p[0] / points.length, sum[1] + p[1] / points.length, sum[2] + p[2] / points.length], [0, 0, 0]);

function faceFrom(solid: Solid, indices: number[], index: number): Face {
  const vertices = indices.map(vertex => solid.points[vertex]);
  const a = subtract(vertices[1], vertices[0]), b = subtract(vertices[2], vertices[0]);
  let normal = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
  if (dot(normal, subtract(vertices[0], centerOf(solid.points))) < 0) {
    normal = [-normal[0], -normal[1], -normal[2]];
    vertices.reverse();
  }
  return { vertices, normal, plane: dot(normal, vertices[0]), solid: index };
}

function side(face: Face, plane: Face) {
  let front = false, back = false;
  for (const point of face.vertices) {
    const distance = dot(point, plane.normal) - plane.plane;
    if (distance > EPSILON) front = true;
    if (distance < -EPSILON) back = true;
  }
  return front ? back ? 2 : 1 : back ? -1 : 0;
}

// Split intersecting planes once. At runtime the camera only chooses which
// branch to draw first, keeping overlapping stones correct during a full turn.
function partition(faces: Face[]): Node | null {
  if (!faces.length) return null;
  let candidate = faces[0], lowestCost = Infinity;
  const step = Math.max(1, Math.floor(faces.length / 16));
  for (let i = 0; i < faces.length; i += step) {
    const plane = faces[i];
    let front = 0, back = 0, splits = 0;
    for (const face of faces) {
      const position = side(face, plane);
      if (position === 2) splits++;
      else if (position === 1) front++;
      else if (position === -1) back++;
    }
    const cost = 8 * splits + Math.abs(front - back);
    if (cost < lowestCost) { candidate = plane; lowestCost = cost; }
  }
  const front: Face[] = [], back: Face[] = [], coplanar: Face[] = [];
  for (const face of faces) {
    const position = side(face, candidate);
    if (position === 0) coplanar.push(face);
    else if (position === 1) front.push(face);
    else if (position === -1) back.push(face);
    else {
      const positive: Point[] = [], negative: Point[] = [];
      face.vertices.forEach((point, i) => {
        const next = face.vertices[(i + 1) % face.vertices.length];
        const a = dot(point, candidate.normal) - candidate.plane, b = dot(next, candidate.normal) - candidate.plane;
        if (a >= -EPSILON) positive.push(point);
        if (a <= EPSILON) negative.push(point);
        if ((a > EPSILON && b < -EPSILON) || (a < -EPSILON && b > EPSILON)) {
          const ratio = a / (a - b);
          const cut: Point = [point[0] + (next[0] - point[0]) * ratio, point[1] + (next[1] - point[1]) * ratio, point[2] + (next[2] - point[2]) * ratio];
          positive.push(cut); negative.push(cut);
        }
      });
      front.push({ ...face, vertices: positive });
      back.push({ ...face, vertices: negative });
    }
  }
  return { face: candidate, coplanar, front: partition(front), back: partition(back) };
}

function shade(color: readonly number[], light: number) {
  return '#' + color.map(channel => Math.min(255, Math.max(0, Math.round(channel * light))).toString(16).padStart(2, '0')).join('');
}

const geometryCache = new Map<StreakScene, { solids: Solid[]; tree: Node | null; radius: number }>();
function geometryFor(id: StreakScene) {
  const existing = geometryCache.get(id);
  if (existing) return existing;
  const solids = STREAK_SCENES[id].mesh();
  const points = solids.flatMap(solid => solid.points);
  const center = [0, 1, 2].map(axis => {
    const positions = points.map(point => point[axis]);
    return (Math.min(...positions) + Math.max(...positions)) / 2;
  }) as Point;
  const radius = Math.max(...points.map(point => Math.hypot(...subtract(point, center))));
  for (const solid of solids) solid.points = solid.points.map(point => subtract(point, center));
  // The camera stays above the model. Horizontal undersides never face it.
  const faces = solids.flatMap((solid, i) => solid.faces.map(face => faceFrom(solid, face, i))).filter(face => face.normal[1] > -0.99999);
  const result = { solids, tree: partition(faces), radius };
  geometryCache.set(id, result);
  return result;
}

export function prepareScene(id: StreakScene, stage: number, dark: boolean, glow = 0): Geometry {
  const { solids, tree, radius } = geometryFor(id), scene = STREAK_SCENES[id];
  const lit = new Set<number>(scene.accents.slice(0, stage).flat());
  const active = new Set<number>(glow > 0 ? scene.accents[stage] ?? [] : []);
  const scale = 141 / radius;
  const scaled = (point: Point): Point => [point[0] * scale, point[1] * scale, point[2] * scale];
  const pigments = dark ? scene.pigments : scene.lightPigments;
  const points: Point[] = [], nodes: DrawNode[] = [], colors: string[] = [];
  const pointIndexes = new Map<string, number>(), colorIndexes = new Map<string, number>();
  const pointIndex = (point: Point) => {
    const key = point.map(value => Math.round(value * 1e6)).join(',');
    if (!pointIndexes.has(key)) {
      pointIndexes.set(key, points.length);
      points.push(scaled(point));
    }
    return pointIndexes.get(key)!;
  };
  function flatten(node: Node | null): number {
    if (!node) return -1;
    const index = nodes.length;
    const faces = node.coplanar.map(face => {
      const solid = solids[face.solid];
      const base = solid.material === 'base';
      const stone = dark ? base ? [68, 65, 78] : [105, 102, 116] : base ? [73, 78, 104] : [130, 142, 174];
      const pigment = pigments[solid.material === 'accent' ? 1 : 0];
      const emissive = active.has(face.solid);
      const palette = lit.has(face.solid) ? pigment : stone;
      // Quantized diffuse lighting looks faceted and lets adjacent faces share a path.
      const lightFacing = Math.max(0, dot(face.normal, keyLight));
      const light = Math.round(((dark ? 0.61 + lightFacing * 0.47 : 0.53 + lightFacing * 0.59) + solid.variant) * 12) / 12;
      // Lift the active faces toward the brighter pigment, retaining their facet shading.
      const color = emissive
        ? shade(stone.map((channel, i) => channel * (1 - glow) + pigments[1][i] * glow), light * (1 - 0.44 * glow) + 0.62 * glow)
        : shade(palette, light);
      if (!colorIndexes.has(color)) { colorIndexes.set(color, colors.length); colors.push(color); }
      return { vertices: face.vertices.map(pointIndex), normal: face.normal, color: colorIndexes.get(color)!, emissive };
    });
    const output = { normal: node.face.normal, faces, front: -1, back: -1 };
    nodes.push(output);
    output.front = flatten(node.front);
    output.back = flatten(node.back);
    return index;
  }
  flatten(tree);
  const glowSources = [...active].map(index => {
    const vertices = solids[index].points;
    const center = centerOf(vertices);
    const extent = Math.max(...vertices.map(point => Math.hypot(...subtract(point, center)))) * scale;
    return { center: scaled(center), radius: Math.min(68, 16 + extent * 0.82 + 16 * glow) };
  });
  return { points, nodes, colors, pathLimit: scenePathLimit(id), glowSources };
}

function scenePathLimit(id: StreakScene) {
  // Includes split faces. The render regression exercises the full orbit at
  // every milestone to catch future geometry exceeding these budgets.
  return { ridge: 60, beacon: 72, tidal: 90 }[id];
}

export const SCENE_SIZE = 320;
export const SCENE_YAW = -32;
export const SCENE_PITCH = 28;
const radians = Math.PI / 180;
export type ScenePath = { color: number; d: string; emissive: boolean };
export function projectGlow([x, y, z]: Point, yaw: number, pitch: number) {
  'worklet';
  const cy = Math.cos(yaw * radians), sy = Math.sin(yaw * radians);
  return {
    cx: SCENE_SIZE / 2 + x * cy + z * sy,
    cy: SCENE_SIZE / 2 - (y * Math.cos(pitch * radians) - (-x * sy + z * cy) * Math.sin(pitch * radians)),
  };
}

export function projectScene(geometry: Geometry, yaw: number, pitch: number): ScenePath[] {
  'worklet';
  const cy = Math.cos(yaw * radians), sy = Math.sin(yaw * radians);
  const cos = Math.cos(pitch * radians), sin = Math.sin(pitch * radians);
  const camera: Point = [-sy * cos, sin, cy * cos];
  // Each vertex is projected once, even when shared by multiple faces.
  const projected: string[] = [];
  const midpoint = SCENE_SIZE / 2;
  const frame: ScenePath[] = [];
  const stack: number[] = [1];
  while (stack.length) {
    const value = stack.pop()!;
    const node = geometry.nodes[Math.abs(value) - 1];
    if (value > 0) {
      const front = dot(node.normal, camera) >= 0;
      const near = front ? node.front : node.back, far = front ? node.back : node.front;
      if (near >= 0) stack.push(near + 1);
      stack.push(-value);
      if (far >= 0) stack.push(far + 1);
      continue;
    }
    for (const face of node.faces) {
      if (dot(face.normal, camera) <= 0.0001) continue;
      let path = 'M';
      for (const index of face.vertices) {
        if (!projected[index]) {
          const [x, y, z] = geometry.points[index];
          const screenX = midpoint + x * cy + z * sy;
          const screenY = midpoint - (y * cos - (-x * sy + z * cy) * sin);
          projected[index] = `${Math.round(screenX * 10) / 10},${Math.round(screenY * 10) / 10}`;
        }
        path += projected[index] + ' ';
      }
      const last = frame[frame.length - 1];
      if (last?.color === face.color && last.emissive === face.emissive) last.d += path + 'Z';
      else frame.push({ color: face.color, d: path + 'Z', emissive: face.emissive });
    }
  }
  return frame;
}
