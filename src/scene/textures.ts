import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale heightfield canvas into a true tangent-space RGB Normal Map using a Sobel kernel.
 * Gives every stone grout joint, wood grain groove, marble fissure, fluted rib, and bouclé weave real light response.
 */
function heightToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number
): HTMLCanvasElement {
  const size = heightCanvas.width;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, size, size).data;

  const [nCanvas, nCtx] = createCanvas(size);
  const outImg = nCtx.createImageData(size, size);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return src[(wy * size + wx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * size + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  nCtx.putImageData(outImg, 0, 0);
  return nCanvas;
}

function makeSeededRand(seedInit: number): () => number {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/**
 * 1. Honed Roman Travertine Large-Format Limestone Tile PBR Set
 * Distinct tile-to-tile tonal variation, recessed grout channels, linear mineral cavities, true Sobel normalMap.
 */
export function createTravertinePBR(): PBRTextureSet {
  const size = 512;
  const [cCanvas, cCtx] = createCanvas(size);
  const [hCanvas, hCtx] = createCanvas(size);
  const [rCanvas, rCtx] = createCanvas(size);
  const rand = makeSeededRand(1024);

  // Subtle tile-to-tile tone grid (2x2 large format limestone slabs per UV tile)
  const tileColors = ['#DDD3C2', '#D7CCB9', '#E0D6C6', '#D5C9B6'];
  const half = size / 2;
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      cCtx.fillStyle = tileColors[ty * 2 + tx];
      cCtx.fillRect(tx * half, ty * half, half, half);
    }
  }

  hCtx.fillStyle = '#d8d8d8';
  hCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#9a9a9a'; // satin-honed ~0.6 roughness
  rCtx.fillRect(0, 0, size, size);

  // Horizontal sedimentary travertine veining
  for (let i = 0; i < 64; i++) {
    const yBase = (i / 64) * size;
    const thick = 1.5 + (i % 7) * 1.1;
    const isDark = i % 3 === 0;

    cCtx.beginPath();
    hCtx.beginPath();
    rCtx.beginPath();
    for (let x = 0; x <= size; x += 12) {
      const w =
        Math.sin((x / size) * Math.PI * 2 + i * 0.55) * 6 +
        Math.sin((x / size) * Math.PI * 6 + i * 1.4) * 2.2;
      const y = (yBase + w + size) % size;
      if (x === 0) {
        cCtx.moveTo(x, y);
        hCtx.moveTo(x, y);
        rCtx.moveTo(x, y);
      } else {
        cCtx.lineTo(x, y);
        hCtx.lineTo(x, y);
        rCtx.lineTo(x, y);
      }
    }
    cCtx.strokeStyle = isDark ? '#9E8E76' : '#C6B7A0';
    cCtx.globalAlpha = isDark ? 0.14 : 0.18;
    cCtx.lineWidth = thick;
    cCtx.stroke();

    hCtx.strokeStyle = isDark ? '#9e9e9e' : '#efefef';
    hCtx.globalAlpha = 0.25;
    hCtx.lineWidth = thick * 0.65;
    hCtx.stroke();

    rCtx.strokeStyle = isDark ? '#d6d6d6' : '#787878';
    rCtx.globalAlpha = 0.25;
    rCtx.lineWidth = thick;
    rCtx.stroke();
  }

  // Travertine horizontal micro-pits (natural porous texture)
  for (let i = 0; i < 1100; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 2 + rand() * 10;
    const h = 0.8 + rand() * 2.2;
    const pit = rand() > 0.35;
    cCtx.fillStyle = pit ? '#8F7E66' : '#F3ECE0';
    cCtx.globalAlpha = pit ? 0.12 : 0.08;
    cCtx.fillRect(x, y, w, h);

    if (pit) {
      hCtx.fillStyle = '#555555';
      hCtx.globalAlpha = 0.32;
      hCtx.fillRect(x, y, w, h);

      rCtx.fillStyle = '#e8e8e8';
      rCtx.globalAlpha = 0.38;
      rCtx.fillRect(x, y, w, h);
    }
  }

  // Crisp recessed mortar/grout joints with chamfered height bevel
  cCtx.globalAlpha = 0.55;
  cCtx.strokeStyle = '#7D6E59';
  cCtx.lineWidth = 3;
  hCtx.globalAlpha = 1;
  hCtx.strokeStyle = '#202020';
  hCtx.lineWidth = 4;
  rCtx.globalAlpha = 1;
  rCtx.strokeStyle = '#f2f2f2';
  rCtx.lineWidth = 4;

  for (const pos of [2, half]) {
    cCtx.beginPath();
    cCtx.moveTo(0, pos);
    cCtx.lineTo(size, pos);
    cCtx.moveTo(pos, 0);
    cCtx.lineTo(pos, size);
    cCtx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(0, pos);
    hCtx.lineTo(size, pos);
    hCtx.moveTo(pos, 0);
    hCtx.lineTo(pos, size);
    hCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(0, pos);
    rCtx.lineTo(size, pos);
    rCtx.moveTo(pos, 0);
    rCtx.lineTo(pos, size);
    rCtx.stroke();
  }

  const nCanvas = heightToNormalCanvas(hCanvas, 2.6);
  const map = toTexture(cCanvas, true);
  const normalMap = toTexture(nCanvas, false);
  const roughnessMap = toTexture(rCanvas, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 2. Dramatic Honed Calacatta Veined Marble PBR Set
 * Used on centerpiece Fireplace Monolith, Waterfall Kitchen Island, Coffee Table & Carved Soaking Tub.
 */
export function createMarblePBR(): PBRTextureSet {
  const size = 512;
  const [cCanvas, cCtx] = createCanvas(size);
  const [hCanvas, hCtx] = createCanvas(size);
  const [rCanvas, rCtx] = createCanvas(size);
  const rand = makeSeededRand(3377);

  // Creamy ivory mineral base with soft warm clouding
  cCtx.fillStyle = '#ECE6DA';
  cCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#e0e0e0';
  hCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#484848'; // Honed polished marble sheen (~0.28)
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 45; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 30 + rand() * 90;
    const g = cCtx.createRadialGradient(x, y, 4, x, y, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(196, 182, 160, 0.22)' : 'rgba(255, 252, 245, 0.25)');
    g.addColorStop(1, 'rgba(236, 230, 218, 0)');
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(x, y, rad, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Seamless organic domain-warped geological Calacatta marble veins (zero periodic sine squiggles!)
  const tileNoise = (nx: number, ny: number, freq: number, seedOff: number): number => {
    const ax = nx * Math.PI * 2;
    const ay = ny * Math.PI * 2;
    // Periodic 2D trigonometric turbulence that tiles seamlessly across [0,1]
    return (
      Math.sin(ax * freq + Math.cos(ay * freq + seedOff) * 1.4 + seedOff) * 0.5 +
      Math.cos(ax * freq * 2.0 - ay * freq + Math.sin(ax * freq + seedOff * 1.7) * 1.1) * 0.28 +
      Math.sin(ay * freq * 3.0 + ax * freq * 2.0 + seedOff * 2.3) * 0.14
    );
  };

  const cImg = cCtx.getImageData(0, 0, size, size);
  const hImg = hCtx.getImageData(0, 0, size, size);
  const rImg = rCtx.getImageData(0, 0, size, size);
  const cd = cImg.data;
  const hd = hImg.data;
  const rd = rImg.data;

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;

      // Multi-octave domain-warped marble mineral flow
      const warp1 = tileNoise(nx, ny, 1.0, 1.2) * 0.34 + tileNoise(nx, ny, 2.0, 3.7) * 0.16;
      const warp2 = tileNoise(nx + 0.3, ny + 0.2, 2.0, 5.1) * 0.14 + tileNoise(nx, ny, 4.0, 8.3) * 0.06;

      // Primary diagonal geological fissure
      const fieldA = Math.sin((nx * 1.0 + ny * 1.0 + warp1 + warp2) * Math.PI * 2);
      const primaryVein = Math.pow(Math.max(1.0 - Math.abs(fieldA) * 5.2, 0.0), 2.4);

      // Fine secondary gold-taupe hairline capillaries
      const fieldB = Math.sin((nx * 2.0 - ny * 1.0 + warp1 * 1.6 - warp2 * 2.2) * Math.PI * 2 + 1.1);
      const fineVein = Math.pow(Math.max(1.0 - Math.abs(fieldB) * 10.5, 0.0), 2.0) * 0.55;

      // Soft translucent mineral clouding
      const cloud = tileNoise(nx, ny, 1.0, 2.5) * 0.5 + 0.5;

      // Base warm Calacatta ivory -> taupe-grey vein -> warm antique gold hairline
      let r = 236 - cloud * 12;
      let g = 229 - cloud * 14;
      let b = 217 - cloud * 16;

      r = r * (1 - primaryVein * 0.52) + 108 * (primaryVein * 0.52);
      g = g * (1 - primaryVein * 0.52) + 96 * (primaryVein * 0.52);
      b = b * (1 - primaryVein * 0.52) + 82 * (primaryVein * 0.52);

      r = r * (1 - fineVein * 0.45) + 164 * (fineVein * 0.45);
      g = g * (1 - fineVein * 0.45) + 136 * (fineVein * 0.45);
      b = b * (1 - fineVein * 0.45) + 94 * (fineVein * 0.45);

      const idx = (y * size + x) * 4;
      cd[idx] = Math.min(255, Math.max(0, Math.round(r)));
      cd[idx + 1] = Math.min(255, Math.max(0, Math.round(g)));
      cd[idx + 2] = Math.min(255, Math.max(0, Math.round(b)));
      cd[idx + 3] = 255;

      const hVal = Math.round(220 - (primaryVein * 75 + fineVein * 35));
      hd[idx] = hVal;
      hd[idx + 1] = hVal;
      hd[idx + 2] = hVal;
      hd[idx + 3] = 255;

      const rVal = Math.round(62 + primaryVein * 78 + cloud * 18);
      rd[idx] = rVal;
      rd[idx + 1] = rVal;
      rd[idx + 2] = rVal;
      rd[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const nCanvas = heightToNormalCanvas(hCanvas, 1.5);
  const map = toTexture(cCanvas, true);
  const normalMap = toTexture(nCanvas, false);
  const roughnessMap = toTexture(rCanvas, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 3. Wide-Plank Smoked European Oak Flooring & Millwork PBR Set
 * Plank tonal variation, organic wood grain rings, micro-bevel plank seams, oiled satin roughness.
 */
export function createOakParquetPBR(): PBRTextureSet {
  const size = 512;
  const [cCanvas, cCtx] = createCanvas(size);
  const [hCanvas, hCtx] = createCanvas(size);
  const [rCanvas, rCtx] = createCanvas(size);
  const rand = makeSeededRand(5581);

  const planks = 6;
  const plankH = size / planks;
  const plankTones = ['#6E4F36', '#654730', '#75563C', '#5E422C', '#715238', '#684A32'];

  hCtx.fillStyle = '#d4d4d4';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#848484'; // warm oiled satin oak
  rCtx.fillRect(0, 0, size, size);

  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    cCtx.fillStyle = plankTones[p % plankTones.length];
    cCtx.fillRect(0, y0, size, plankH);

    // Subtle wood grain fibers within each plank
    for (let g = 0; g < 22; g++) {
      const gy = y0 + (g / 22) * plankH;
      cCtx.beginPath();
      hCtx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const wave = Math.sin((x / size) * Math.PI * 2 + p * 1.3 + g * 0.3) * 2.5;
        const yy = Math.min(Math.max(gy + wave, y0 + 2), y0 + plankH - 2);
        if (x === 0) {
          cCtx.moveTo(x, yy);
          hCtx.moveTo(x, yy);
        } else {
          cCtx.lineTo(x, yy);
          hCtx.lineTo(x, yy);
        }
      }
      cCtx.strokeStyle = g % 3 === 0 ? '#3E291A' : '#8A6748';
      cCtx.globalAlpha = g % 3 === 0 ? 0.22 : 0.14;
      cCtx.lineWidth = 1.2 + (g % 3) * 0.6;
      cCtx.stroke();

      hCtx.strokeStyle = g % 2 === 0 ? '#b2b2b2' : '#e6e6e6';
      hCtx.globalAlpha = 0.28;
      hCtx.lineWidth = 1.2;
      hCtx.stroke();
    }

    // Staggered butt-joint vertical seam per plank
    const jointX = Math.floor(((p * 173 + 90) % (size - 80)) + 40);
    cCtx.globalAlpha = 0.65;
    cCtx.fillStyle = '#2B1B10';
    cCtx.fillRect(jointX, y0, 2, plankH);
    hCtx.globalAlpha = 1;
    hCtx.fillStyle = '#242424';
    hCtx.fillRect(jointX, y0, 3, plankH);
    rCtx.globalAlpha = 1;
    rCtx.fillStyle = '#ebebeb';
    rCtx.fillRect(jointX, y0, 3, plankH);

    // Horizontal beveled V-groove between planks
    cCtx.globalAlpha = 0.72;
    cCtx.fillStyle = '#26170D';
    cCtx.fillRect(0, y0, size, 2.5);
    hCtx.fillStyle = '#181818';
    hCtx.fillRect(0, y0, size, 3.5);
    rCtx.fillStyle = '#f0f0f0';
    rCtx.fillRect(0, y0, size, 3.5);
  }

  // Natural wood grain sheen variation
  for (let i = 0; i < 40; i++) {
    rCtx.fillStyle = i % 2 === 0 ? '#666666' : '#a8a8a8';
    rCtx.globalAlpha = 0.16;
    rCtx.fillRect(0, rand() * size, size, 6 + rand() * 14);
  }

  const nCanvas = heightToNormalCanvas(hCanvas, 2.8);
  const map = toTexture(cCanvas, true);
  const normalMap = toTexture(nCanvas, false);
  const roughnessMap = toTexture(rCanvas, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 4. Venetian Lime-Wash Interior Plaster PBR Set
 * Soft hand-troweled mineral variation + subtle stucco normal micro-grain.
 */
export function createPlasterPBR(): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = createCanvas(size);
  const [hCanvas, hCtx] = createCanvas(size);
  const [rCanvas, rCtx] = createCanvas(size);
  const rand = makeSeededRand(9191);

  cCtx.fillStyle = '#EAE3D6';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 220; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 38;
    const isWarm = i % 2 === 0;
    const grad = cCtx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, isWarm ? 'rgba(206, 195, 176, 0.17)' : 'rgba(252, 249, 243, 0.15)');
    grad.addColorStop(1, 'rgba(234, 227, 214, 0)');
    cCtx.fillStyle = grad;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    hCtx.fillStyle = isWarm ? 'rgba(110,110,110,0.16)' : 'rgba(155,155,155,0.16)';
    hCtx.beginPath();
    hCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Fine sand-plaster mineral speckle
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    hCtx.fillStyle = rand() > 0.5 ? '#969696' : '#6c6c6c';
    hCtx.globalAlpha = 0.25;
    hCtx.fillRect(x, y, 1.5, 1.5);
  }

  const nCanvas = heightToNormalCanvas(hCanvas, 1.4);
  const map = toTexture(cCanvas, true);
  const normalMap = toTexture(nCanvas, false);
  const roughnessMap = toTexture(rCanvas, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 5. Fluted Matte Heritage Forest Green Architectural Millwork PBR Set
 * Deep vertical architectural fluting in normalMap + rich tonal crevices for kitchen cabinetry & headboard.
 */
export function createFlutedForestPBR(): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = createCanvas(size);
  const [hCanvas, hCtx] = createCanvas(size);
  const [rCanvas, rCtx] = createCanvas(size);

  const flutes = 24;
  const step = size / flutes;

  for (let x = 0; x < size; x++) {
    const u = (x % step) / step;
    const ridge = Math.sin(u * Math.PI); // 0 in valley -> 1 on crest

    // Deep heritage forest green shading across each vertical flute
    const rCol = Math.round(18 + ridge * 16);
    const gCol = Math.round(35 + ridge * 24);
    const bCol = Math.round(28 + ridge * 18);
    cCtx.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
    cCtx.fillRect(x, 0, 1, size);

    const hVal = Math.round(30 + ridge * 210);
    hCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    hCtx.fillRect(x, 0, 1, size);

    const roughVal = Math.round(190 - ridge * 55); // Matte crevices, satin crests
    rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    rCtx.fillRect(x, 0, 1, size);
  }

  const nCanvas = heightToNormalCanvas(hCanvas, 3.6);
  const map = toTexture(cCanvas, true);
  const normalMap = toTexture(nCanvas, false);
  const roughnessMap = toTexture(rCanvas, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 6. Woven Oatmeal Bouclé & Heavy Linen Upholstery PBR Set
 * Tactile woven textile cross-hatch normalMap so sofas, rugs, bedding, and curtains feel genuinely soft!
 */
export function createFabricPBR(): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = createCanvas(size);
  const [hCanvas, hCtx] = createCanvas(size);
  const [rCanvas, rCtx] = createCanvas(size);
  const rand = makeSeededRand(6123);

  cCtx.fillStyle = '#E1D9C9';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#7c7c7c';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#ededed';
  rCtx.fillRect(0, 0, size, size);

  // Fine woven warp & weft yarn threads
  for (let i = 0; i < size; i += 4) {
    const shade = 212 + Math.floor(rand() * 24);
    cCtx.fillStyle = `rgba(${shade}, ${shade - 8}, ${shade - 20}, 0.42)`;
    cCtx.fillRect(0, i, size, 2);
    cCtx.fillRect(i, 0, 2, size);

    hCtx.fillStyle = i % 8 === 0 ? '#b8b8b8' : '#585858';
    hCtx.globalAlpha = 0.55;
    hCtx.fillRect(0, i, size, 2);
    hCtx.fillStyle = i % 8 === 0 ? '#585858' : '#b8b8b8';
    hCtx.fillRect(i, 0, 2, size);
  }

  // Organic bouclé nubs
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    hCtx.fillStyle = rand() > 0.5 ? '#e0e0e0' : '#404040';
    hCtx.globalAlpha = 0.32;
    hCtx.fillRect(x, y, 2.5, 2.5);
  }

  const nCanvas = heightToNormalCanvas(hCanvas, 2.2);
  const map = toTexture(cCanvas, true);
  const normalMap = toTexture(nCanvas, false);
  const roughnessMap = toTexture(rCanvas, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 7. Directional Brushed Antique Brass PBR Set
 */
export function createBrushedBrassPBR(): PBRTextureSet {
  const size = 256;
  const [cCanvas, cCtx] = createCanvas(size);
  const [hCanvas, hCtx] = createCanvas(size);
  const [rCanvas, rCtx] = createCanvas(size);
  const rand = makeSeededRand(8821);

  cCtx.fillStyle = '#C4A05C';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#5c5c5c';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const v = rand();
    cCtx.fillStyle = v > 0.5 ? 'rgba(222, 194, 132, 0.22)' : 'rgba(138, 106, 52, 0.22)';
    cCtx.fillRect(0, y, size, 1);

    const h = Math.round(105 + v * 50);
    hCtx.fillStyle = `rgb(${h},${h},${h})`;
    hCtx.fillRect(0, y, size, 1);

    const r = Math.round(62 + v * 58);
    rCtx.fillStyle = `rgb(${r},${r},${r})`;
    rCtx.fillRect(0, y, size, 1);
  }

  const nCanvas = heightToNormalCanvas(hCanvas, 1.3);
  const map = toTexture(cCanvas, true);
  const normalMap = toTexture(nCanvas, false);
  const roughnessMap = toTexture(rCanvas, false);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 8. Tactile Gallery Oil Painting Artwork (deep pine, raw linen, warm travertine & gold leaf)
 */
export function createGalleryArtworkTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512);
  const rand = makeSeededRand(4049);

  // Textured warm raw linen ground
  ctx.fillStyle = '#EAE2D2';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(188,174,150,0.16)' : 'rgba(255,252,245,0.16)';
    ctx.fillRect(rand() * 512, rand() * 512, 24 + rand() * 60, 2 + rand() * 6);
  }

  // Bold organic architectural arch silhouette in deep heritage pine
  ctx.fillStyle = '#1B2D25';
  ctx.beginPath();
  ctx.arc(248, 256, 146, Math.PI, 0, false);
  ctx.lineTo(394, 434);
  ctx.lineTo(102, 434);
  ctx.closePath();
  ctx.fill();

  // Warm raw-umber / travertine impasto moon disc
  const g = ctx.createRadialGradient(316, 208, 12, 316, 208, 92);
  g.addColorStop(0, '#DFD2BC');
  g.addColorStop(1, '#BFA988');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(316, 208, 86, 0, Math.PI * 2);
  ctx.fill();

  // Hand-brushed antique gold leaf arc & horizon stroke
  ctx.strokeStyle = '#C8A35A';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(216, 294, 68, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(64, 356);
  ctx.lineTo(448, 356);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 9. Golden-Hour Twilight Architectural Environment Map via PMREMGenerator.
 */
export function createResidenceEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#223029');

  const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];
  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    color: string,
    intensity: number
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color(color).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    disposables.push(geo, mat);
  };

  // Warm Mediterranean sunset softbox
  addPanel(28, 14, [18, 6, 14], '#ffd7a3', 3.4);
  // Crisp soft sky zenith
  addPanel(30, 30, [0, 18, 0], '#c9ddd4', 2.0);
  // Warm interior architectural fill bounce
  addPanel(22, 12, [-16, 5, -4], '#f7cf92', 2.3);
  // Cool twilight lake rim reflection
  addPanel(24, 10, [0, 5, -20], '#6c9282', 1.6);
  // Deep earth bounce
  addPanel(34, 34, [0, -12, 0], '#16211c', 0.9);

  const rt = pmrem.fromScene(envScene, 0.04);
  for (const d of disposables) d.dispose();
  pmrem.dispose();

  return rt.texture;
}
