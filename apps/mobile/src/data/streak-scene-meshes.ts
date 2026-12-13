export type Point = [number, number, number];
type Material = 'base' | 'stone' | 'earned' | 'accent';
export type Solid = { points: Point[]; faces: number[][]; material: Material; variant: number };
const degrees = Math.PI / 180;

// Closed prisms keep the same construction visible from every side.
function prism(points: Point[], material: Material, variant = 0): Solid {
  const size = points.length / 2;
  const bottom = Array.from({ length: size }, (_, index) => index);
  const top = bottom.map(index => index + size);
  const sides = bottom.map(index => {
    const next = (index + 1) % size;
    return [index, next, next + size, index + size];
  });
  return { points, faces: [bottom, top, ...sides], material, variant };
}
function solid(footprint: number[][], bottom: number, top: number, material: Material, variant = 0) {
  return prism([bottom, top].flatMap(y => footprint.map<Point>(([x, z]) => [x, y, z])), material, variant);
}
function arch(profile: number[][], back: number, front: number, material: Material, variant = 0) {
  return prism([back, front].flatMap(z => profile.map<Point>(([x, y]) => [x, y, z])), material, variant);
}
function box(x: number, y: number, z: number, width: number, height: number, depth: number, material: Material) {
  return solid([[x, z], [x+width, z], [x+width, z+depth], [x, z+depth]], y, y+height, material);
}

export function ridgeTrail() {
  const parts = [solid([[-4.2,0],[-3,-1.6],[-.2,-2.95],[2.8,-3],[4.1,-2.4],[4.1,-.65],[2.25,1.4],[-1.8,2.9],[-3.9,2.9],[-4.2,2.4]], 0, .25, 'base')];
  const slabs = [
    [[-4.04,.15],[-2.55,-.48],[-2.48,2.14],[-3.12,2.69],[-4.04,2.47]],
    [[-2.47,-.58],[-.96,-1.38],[-.88,1.49],[-1.36,2.13],[-2.44,1.86]],
    [[-.89,-1.49],[.56,-2.14],[.73,.37],[.13,1.41],[-.82,1.16]],
    [[.64,-2.32],[2.07,-2.66],[2.28,-.81],[1.84,.28],[.78,.19]],
    [[2.17,-2.78],[3.1,-2.9],[3.94,-2.33],[3.82,-1.16],[2.39,-.61]],
  ];
  const tops = [.72, 1.21, 1.74, 2.36, 2.96];
  slabs.forEach((shape, index) => parts.push(solid(shape, .25, tops[index], 'stone', index % 2 ? -.07 : 0)));
  const route = [[-3.88,1.97,-2.62,1.46],[-2.34,1.36,-1.02,.54],[-.73,.46,.58,-.53]];
  route.forEach(([ax, az, bx, bz], index) => {
    const dx = bx-ax, dz = bz-az, length = Math.hypot(dx, dz);
    const nx = -dz/length*.085, nz = dx/length*.085, y = tops[index];
    parts.push(solid([[ax-nx,az-nz],[bx-nx,bz-nz],[bx+nx,bz+nz],[ax+nx,az+nz]], y, y+.035, 'earned'));
    const px = ax+dx*.38, pz = az+dz*.38;
    parts.push(box(px-.115, y+.035, pz-.115, .23, .55, .23, 'earned'));
    parts.push(box(px-.115, y+.585, pz-.115, .23, .075, .23, 'accent'));
  });
  return parts;
}

export function beaconSpire() {
  const bevel = (x: number, z: number, w: number, d: number, b: number) => [[x+b,z],[x+w-b,z],[x+w,z+b],[x+w,z+d-b],[x+w-b,z+d],[x+b,z+d],[x,z+d-b],[x,z+b]];
  return [
    solid([[-3.5,-2],[-2.1,-3.15],[2.45,-3],[3.65,-1.55],[3.1,2.1],[1.45,3.5],[-2.7,2.95],[-3.6,1.2]], 0, .42, 'base'),
    solid(bevel(-2.42,-1.82,4.84,3.88,.58), .42,.82,'stone'),
    solid(bevel(-1.95,-1.4,3.91,2.94,.46), .82,1.89,'stone'),
    solid(bevel(-2.24,-1.65,4.39,3.44,.61), 1.89,2.13,'earned'),
    solid(bevel(-1.73,-1.07,2.94,2.53,.43), 2.13,3.22,'stone'),
    solid(bevel(-1.99,-1.33,3.49,3.03,.50), 3.22,3.46,'earned'),
    solid(bevel(-1.9,-.82,2.48,2.10,.37), 3.46,4.42,'stone'),
    solid(bevel(-1.76,-.77,2.25,1.94,.39), 4.42,4.64,'base'),
    solid(bevel(-1.56,-.57,1.33,1.49,.25), 4.64,5.21,'stone'),
    box(-1.42,5.21,-.38,.23,.38,1.05,'base'),
    box(-.64,5.21,-.38,.23,.38,1.05,'base'),
    box(.89,.94,1.52,.32,.71,.11,'earned'),
    box(-.56,2.28,1.44,.36,.72,.11,'accent'),
    box(-.86,2.3,-1.18,.4,.61,.13,'earned'),
    box(-1.76,.43,1.94,1.38,.19,.8,'base'),
  ];
}

export function tidalGate() {
  const parts = [
    solid([[-3.3,-2.5],[2.65,-2.5],[3.35,-1.75],[3.35,2.2],[2.55,3],[-2.72,3],[-3.3,2.34]], 0,.34,'base'),
    solid([[-2.4,-1.82],[2.27,-1.82],[2.86,-1.14],[2.80,1.45],[2.38,1.95],[-2.58,1.95],[-2.84,1.35]], .34,.4,'base',.19),
    box(-2.27,.4,-.78,1.26,.65,1.35,'stone'),
    box(1.01,.4,-.78,1.26,.65,1.35,'stone'),
    box(-2.33,.4,-1,1.38,.13,1.67,'stone'),
    box(.95,.4,-1,1.38,.13,1.67,'stone'),
  ];
  function ringPoint(radius: number, angle: number) {
    return [radius * Math.cos(angle * degrees), 2.83 + radius * Math.sin(angle * degrees)];
  }
  const segments = [[-48,-18],[-18,12],[12,42],[42,73],[102,132],[132,162],[162,192],[192,228]];
  segments.forEach(([start,end], index) => {
    const points = [ringPoint(2.42,start),ringPoint(2.42,end),ringPoint(1.60,end),ringPoint(1.60,start)];
    parts.push(arch(points, -.70 - (index % 2) * .08, .48 + (index % 2) * .10,
      [1, 5, 6].includes(index) ? 'earned' : 'stone', index % 2 ? .03 : -.06));
  });
  [-1.97,-1.43,-.87,-.28,.32,.92,1.52,2.13].forEach((z, index) => {
    const x = Math.sin(index * .7) * .14;
    parts.push(solid([[x-.68,z-.18],[x+.57,z-.18],[x+.67,z+.12],[x+.53,z+.24],[x-.61,z+.21]],
      .4,.49 + (index % 3) * .045,index > 4 ? 'accent' : 'stone'));
  });
  return parts;
}
