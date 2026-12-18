import * as T from "three";
import { MarchingCubes } from "three/examples/jsm/objects/MarchingCubes.js";
export const V = T.Vector3;
export const SEA_LEVEL = 76;
export const nodes = [
  [0, 48, 62],
  [0, 43, 21],
  [39, 28, -9],
  [45, 3, -55],
  [0, -11, -64],
  [-35, -35, -32],
  [-21, -52, 15],
  [25, -62, 40],
  [-42, 35, 9],
  [-59, 13, -37],
  [65, 5, 32],
  [59, -29, 45],
  [-60, -44, 40],
].map(([x, y, z]) => new V(x, y, z));
export const pod = nodes[7];
const paths = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 6],
  [6, 7],
  [1, 8],
  [8, 9],
  [9, 4],
  [2, 10],
  [10, 11],
  [6, 12],
].map(([i, j]) => ({
  a: nodes[i],
  b: nodes[j],
  line: new T.Line3(nodes[i], nodes[j]),
}));
const cost = new Map(nodes.map((n) => [n, n === pod ? 0 : Infinity]));
for (let pass = 0; pass < nodes.length; pass++) {
  for (const { a, b, line } of paths) {
    cost.set(a, Math.min(cost.get(a)!, cost.get(b)! + line.distance()));
    cost.set(b, Math.min(cost.get(b)!, cost.get(a)! + line.distance()));
  }
}
const scratch = new V();
export function water(p: T.Vector3) {
  let d = Infinity;
  for (const edge of paths)
    d = Math.min(
      d,
      edge.line.closestPointToPoint(p, true, scratch).distanceToSquared(p),
    );
  let clearance = 12.5 - Math.sqrt(d);
  for (const n of nodes) clearance = Math.max(clearance, 20 - n.distanceTo(p));
  // Open the roof over the first chamber. The same field drives collision,
  // camera clearance and the marching-cubes rock surface.
  if (p.y > nodes[0].y) {
    const flare = T.MathUtils.smoothstep(p.y, nodes[0].y, SEA_LEVEL);
    clearance = Math.max(
      clearance,
      18 + flare * 4 - Math.hypot(p.x, p.z - nodes[0].z),
    );
  }
  return (
    clearance +
    1.1 * Math.sin(p.x * 0.48) * Math.cos(p.z * 0.34) +
    0.8 * Math.sin(p.y * 0.71 + p.z * 0.3)
  );
}
export function guide(p: T.Vector3) {
  // Stay on the current passage until the sub is inside a junction.
  const center = nodes.reduce((a, b) =>
    p.distanceToSquared(a) < p.distanceToSquared(b) ? a : b,
  );
  let target = center;
  if (p.distanceTo(center) < 10) {
    if (center !== pod) {
      let best = Infinity;
      for (const { a, b, line } of paths) {
        if (a !== center && b !== center) continue;
        const next = a === center ? b : a;
        const score = cost.get(next)! + line.distance();
        if (score < best) {
          best = score;
          target = next;
        }
      }
    }
  } else {
    let closest = p.distanceTo(center) - 0.01;
    for (const { a, b, line } of paths) {
      const distance = line.closestPointToPoint(p, true, scratch).distanceTo(p);
      if (distance >= closest) continue;
      closest = distance;
      target = cost.get(a)! < cost.get(b)! ? a : b;
    }
  }
  return { target, remaining: p.distanceTo(target) + cost.get(target)! };
}
export function cavern(rock: T.Material) {
  const size = 120,
    radius = 96;
  const mesh = new MarchingCubes(size, rock, false, false, 170000);
  mesh.scale.setScalar(radius);
  mesh.isolation = 0;
  const p = new V();
  for (let z = 0, i = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        mesh.field[i++] = -water(
          p
            .set(x, y, z)
            .multiplyScalar((2 * radius) / size)
            .subScalar(radius),
        );
      }
  mesh.update();
  // Keep the static buffers, release the scalar field and its working arrays.
  const geometry = new T.BufferGeometry();
  for (const name of ["position", "normal"]) {
    const attribute = mesh.geometry.getAttribute(name);
    geometry.setAttribute(
      name,
      new T.BufferAttribute(
        attribute.array.slice(0, mesh.geometry.drawRange.count * 3),
        3,
      ),
    );
  }
  const cave = new T.Mesh(geometry, rock);
  cave.scale.copy(mesh.scale);
  return cave;
}
