import { BADGE_ART_SIZE } from './badge-shapes';

export const BADGE_SPIN = { degrees: 4 * 360, duration: 1600 };
const center = BADGE_ART_SIZE / 2;
const thickness = 5;
const radians = Math.PI / 180;

export function badgeSpinEasing(time: number) {
  'worklet';
  const eased = time * time * (3 - 2 * time);
  const openingSpeed = time * (2 - time);
  // Start visibly turning and still ease to a stop on the final frame.
  return 0.25 * openingSpeed + 0.75 * eased;
}

export function projectBadge(yaw: number, pitch: number, outline: readonly (readonly [number, number])[]) {
  'worklet';
  const cy = Math.cos(yaw * radians), sy = Math.sin(yaw * radians);
  const cp = Math.cos(pitch * radians), sp = Math.sin(pitch * radians);
  const front = cy * cp >= 0;
  const side = front ? 1 : -1;
  const depth = side * thickness;
  // The supplied reverse is already drawn as seen from behind.
  const visibleX = cy * side;
  const visibleShear = sy * sp * side;
  const matrix = [
    visibleX, visibleShear, 0, cp,
    center - visibleX * center + depth * sy,
    center - (visibleShear + cp) * center - depth * cy * sp,
  ];
  const point = (x: number, y: number, z: number) => {
    const sx = center + (x - center) * cy + z * sy;
    const screenY = center + (y - center) * cp + (x - center) * sy * sp - z * cy * sp;
    return `${Math.round(sx * 10) / 10},${Math.round(screenY * 10) / 10}`;
  };
  let rim = '';
  for (let index = 0; index < outline.length; index++) {
    const [ax, ay] = outline[index];
    const [bx, by] = outline[(index + 1) % outline.length];
    const facing = -(by - ay) * sy * cp - (bx - ax) * sp;
    if (facing > 0) rim += `M${point(ax, ay, thickness)} L${point(bx, by, thickness)} L${point(bx, by, -thickness)} L${point(ax, ay, -thickness)} Z`;
  }
  return { front, matrix, rim: rim || 'M0 0' };
}
