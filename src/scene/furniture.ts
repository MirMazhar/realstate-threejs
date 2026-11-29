import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Normalizes any BufferGeometry (Box, RoundedBox, Lathe, Tube, Extrude) so mergeGeometries never fails.
 */
export function normalizeGeo(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  raw.dispose();
  return g;
}

/**
 * Projects true world-space box-mapped UVs onto a merged architectural geometry so
 * travertine tiles, oak floorboards, marble veins, and fluted panels maintain real physical scale (never stretched).
 */
export function applyWorldBoxUVs(
  geo: THREE.BufferGeometry,
  tilesPerMeter: number
): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u: number;
    let v: number;
    if (ny >= nx && ny >= nz) {
      // Horizontal floor / roof / tabletop face
      u = x * tilesPerMeter;
      v = z * tilesPerMeter;
    } else if (nx >= ny && nx >= nz) {
      // X-facing wall
      u = z * tilesPerMeter;
      v = y * tilesPerMeter;
    } else {
      // Z-facing wall
      u = x * tilesPerMeter;
      v = y * tilesPerMeter;
    }

    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

export function mergeWithWorldUV(
  parts: THREE.BufferGeometry[],
  tilesPerMeter: number
): THREE.BufferGeometry {
  const normalized = parts.map(normalizeGeo);
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) throw new Error('Failed to merge geometries');
  return applyWorldBoxUVs(merged, tilesPerMeter);
}

export function makeBevelBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  radius = 0.03,
  rotY = 0,
  rotX = 0,
  rotZ = 0
): THREE.BufferGeometry {
  const safeR = Math.min(radius, w * 0.35, h * 0.35, d * 0.35);
  // 1-segment architectural chamfer cuts triangle count by ~6x vs 3 segments with crisp stone bevels
  const g = new RoundedBoxGeometry(w, h, d, 1, safeR);
  if (rotX !== 0) g.rotateX(rotX);
  if (rotY !== 0) g.rotateY(rotY);
  if (rotZ !== 0) g.rotateZ(rotZ);
  g.translate(x, y, z);
  return g;
}

export function makeCyl(
  rTop: number,
  rBot: number,
  h: number,
  seg: number,
  x: number,
  y: number,
  z: number
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  g.translate(x, y, z);
  return g;
}

/**
 * Sculpted monolithic architectural arch wall with beveled intrados depth.
 */
export function makeArchedWall(
  wallWidth: number,
  wallHeight: number,
  thickness: number,
  archCenterX: number,
  archWidth: number,
  archSpringY: number,
  worldX: number,
  worldZ: number
): THREE.BufferGeometry {
  const hw = wallWidth * 0.5;
  const r = archWidth * 0.5;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(archCenterX - r, 0);
  shape.lineTo(archCenterX - r, archSpringY);
  shape.absarc(archCenterX, archSpringY, r, Math.PI, 0, true);
  shape.lineTo(archCenterX + r, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, wallHeight);
  shape.lineTo(-hw, wallHeight);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.022,
    bevelSegments: 2,
    curveSegments: 32,
  });
  geo.translate(worldX, 0, worldZ - thickness * 0.5);
  return geo;
}

/**
 * Ceiling slab with a real circular sky-oculus cut out (Master Suite Spa).
 */
export function makeCeilingWithOculus(
  widthX: number,
  depthZ: number,
  thicknessY: number,
  holeLocalX: number,
  holeLocalZ: number,
  holeRadius: number,
  centerX: number,
  bottomY: number,
  centerZ: number
): THREE.BufferGeometry {
  const hw = widthX * 0.5;
  const hd = depthZ * 0.5;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(holeLocalX, holeLocalZ, holeRadius, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thicknessY,
    bevelEnabled: false,
    curveSegments: 36,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(centerX, bottomY, centerZ);
  return geo;
}

/**
 * Genuine hollowed organic sculpted egg-shaped soaking tub via LatheGeometry.
 * Features curved tulip exterior, rounded lip rim, and real interior basin depth.
 */
export function makeSculptedSoakingTub(
  x: number,
  y: number,
  z: number
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.76, 0.0),
    new THREE.Vector2(0.88, 0.14),
    new THREE.Vector2(0.98, 0.36),
    new THREE.Vector2(1.03, 0.58),
    new THREE.Vector2(1.02, 0.65), // outer lip
    new THREE.Vector2(0.95, 0.67), // rounded rim top
    new THREE.Vector2(0.89, 0.64), // inner lip
    new THREE.Vector2(0.85, 0.42),
    new THREE.Vector2(0.76, 0.18),
    new THREE.Vector2(0.62, 0.11),
    new THREE.Vector2(0.0, 0.11),  // interior floor
  ];
  const g = new THREE.LatheGeometry(pts, 36);
  // Subtle organic oval elongation (luxury freestanding tub silhouette)
  g.scale(1.16, 1.0, 0.86);
  g.translate(x, y, z);
  return g;
}

/**
 * Sculpted turned ceramic amphora / architectural vase via LatheGeometry.
 */
export function makeCeramicVase(
  scale: number,
  x: number,
  y: number,
  z: number
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.17, 0.12),
    new THREE.Vector2(0.21, 0.28),
    new THREE.Vector2(0.16, 0.44),
    new THREE.Vector2(0.08, 0.56),
    new THREE.Vector2(0.10, 0.64),
    new THREE.Vector2(0.07, 0.64),
    new THREE.Vector2(0.06, 0.52),
  ];
  const g = new THREE.LatheGeometry(pts, 24);
  g.scale(scale, scale, scale);
  g.translate(x, y, z);
  return g;
}

/**
 * Curved brushed-brass gooseneck faucet or freestanding soaking tub filler via TubeGeometry.
 */
export function makeGooseneckSpout(
  x: number,
  y: number,
  z: number,
  height: number,
  reach: number,
  rotY = 0
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, height * 0.72, 0),
    new THREE.Vector3(reach * 0.28, height, 0),
    new THREE.Vector3(reach * 0.78, height * 0.96, 0),
    new THREE.Vector3(reach, height * 0.76, 0),
  ]);
  const g = new THREE.TubeGeometry(curve, 20, 0.017, 10, false);
  if (rotY !== 0) g.rotateY(rotY);
  g.translate(x, y, z);
  return g;
}

/**
 * Realistic Bordeaux wine bottle profile via LatheGeometry (instanced in Wine Conservatory).
 */
export function makeWineBottleGeo(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.039, 0.0),
    new THREE.Vector2(0.04, 0.19),
    new THREE.Vector2(0.036, 0.22),
    new THREE.Vector2(0.016, 0.26),
    new THREE.Vector2(0.015, 0.32),
    new THREE.Vector2(0.017, 0.33),
    new THREE.Vector2(0.0, 0.33),
  ];
  const g = new THREE.LatheGeometry(pts, 12);
  g.rotateZ(Math.PI / 2); // Lying horizontally in wine rack!
  return g;
}

/**
 * Floor-to-ceiling softly pleated architectural linen curtain drapery.
 * Displaces vertical wave folds across a subdivided plane so light catches natural cloth creases!
 */
export function makePleatedDrapery(
  width: number,
  height: number,
  x: number,
  y: number,
  z: number,
  rotY = 0
): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height, 28, 12);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const u = (px / width) * Math.PI * 10;
    // Deeper billow toward bottom hem
    const hemWeight = 0.65 + 0.35 * (0.5 - py / height);
    const fold = Math.sin(u) * 0.095 * hemWeight + Math.cos(u * 2.0) * 0.022;
    pos.setZ(i, fold);
  }
  g.computeVertexNormals();
  if (rotY !== 0) g.rotateY(rotY);
  g.translate(x, y, z);
  return g;
}

/**
 * Organic pebble-shaped beveled architectural coffee table slab (ExtrudeGeometry).
 */
export function makeOrganicCoffeeTableTop(
  x: number,
  y: number,
  z: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.62, -0.95);
  shape.bezierCurveTo(0.45, -1.05, 0.85, -0.45, 0.72, 0.35);
  shape.bezierCurveTo(0.62, 0.98, -0.35, 1.08, -0.74, 0.55);
  shape.bezierCurveTo(-0.98, 0.15, -0.92, -0.82, -0.62, -0.95);

  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 3,
    curveSegments: 28,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(x, y, z);
  return g;
}

/**
 * Builds an organically perturbed foliage cluster geometry for realistic Mediterranean cypress & olive trees
 * (replaces smooth geometric cones with genuine multi-tiered botanical silhouettes).
 */
export function makeOrganicFoliageClusterGeo(): THREE.BufferGeometry {
  // Detail 1 (80 tris vs 320 tris) keeps organic silhouettes crisp at 4x lower vertex cost across 96 instances
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n =
      1.0 +
      Math.sin(vx * 5.2 + vy * 3.8) * 0.16 +
      Math.cos(vz * 6.1 - vy * 4.5) * 0.13;
    pos.setXYZ(i, vx * n, vy * n, vz * n);
  }
  g.computeVertexNormals();
  return g;
}
