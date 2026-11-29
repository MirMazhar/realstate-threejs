import * as THREE from 'three';
import { PALETTE } from '../palette';

/**
 * Procedural Golden-Twilight Architectural Sky Dome (BackSide sphere).
 * Transitions smoothly from warm dusk amber on the Lake Como horizon through misty pine-slate to deep twilight zenith.
 */
export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uZenithColor: { value: new THREE.Color('#0f1a16') },
      uMidColor: { value: new THREE.Color('#253931') },
      uHorizonColor: { value: new THREE.Color('#8c7155') },
      uSunGlowColor: { value: new THREE.Color('#e8bc84') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunGlowColor;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Smooth atmospheric sunset-to-twilight dome gradient
        vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uZenithColor, smoothstep(0.24, 0.85, h));

        // Warm golden dusk sun halo low on the twilight horizon
        vec3 sunDir = normalize(vec3(0.55, 0.14, -0.82));
        float sunAmt = max(dot(d, sunDir), 0.0);
        sky += uSunGlowColor * pow(sunAmt, 10.0) * 0.42;
        sky += uSunGlowColor * pow(sunAmt, 64.0) * 0.35;

        // Subtle high-altitude twilight cloud wisps
        if (d.y > 0.02) {
          vec2 cloudUv = d.xz / (d.y + 0.18) * 1.4 + vec2(uTime * 0.006, 0.0);
          float c = noise(cloudUv * 2.2) * 0.6 + noise(cloudUv * 5.0) * 0.4;
          float cloudMask = smoothstep(0.54, 0.82, c) * smoothstep(0.02, 0.22, d.y) * (1.0 - smoothstep(0.45, 0.85, d.y));
          sky = mix(sky, uSunGlowColor * 0.65 + uMidColor * 0.5, cloudMask * 0.28);
        }

        // Ground-level warm mist below horizon
        if (d.y < 0.0) {
          sky = mix(uHorizonColor * 0.45, uZenithColor, clamp(-d.y * 4.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

/**
 * Realistic GPU GLSL Architectural Reflecting Water Shader.
 * Deep pine-obsidian depth absorption, layered capillary wave normals, subtle caustics, and crisp sunset specular sparkle.
 */
export function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color('#0c1e1a') },
      uShallowColor: { value: new THREE.Color('#1f443a') },
      uReflectColor: { value: new THREE.Color('#c8baa0') },
      uSunColor: { value: new THREE.Color('#ffdca8') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        vUv = uv;
        vec3 pos = position;

        float w1 = sin(pos.x * 1.65 + uTime * 1.35) * cos(pos.z * 1.35 - uTime * 0.95) * 0.022;
        float w2 = sin(length(pos.xz * 0.42) * 5.2 - uTime * 1.75) * 0.012;
        float h = w1 + w2;
        pos.y += h;
        vWave = h;

        vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uReflectColor;
      uniform vec3 uSunColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);

        // Multi-frequency capillary ripple normal perturbation
        float nx = sin(vWorldPos.x * 4.2 + uTime * 1.6) * 0.055
                 + cos(vWorldPos.z * 6.8 - uTime * 1.2) * 0.032
                 + vWave * 2.2;
        float nz = cos(vWorldPos.z * 3.8 - uTime * 1.4) * 0.055
                 + sin(vWorldPos.x * 6.1 + uTime * 1.1) * 0.032
                 - vWave * 2.2;
        vec3 normal = normalize(vec3(nx, 1.0, nz));

        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.4);

        // Subtle underwater light caustics
        float c1 = sin(vWorldPos.x * 3.4 + uTime * 1.0) * cos(vWorldPos.z * 3.2 - uTime * 0.8);
        float c2 = sin(vWorldPos.x * 5.8 - uTime * 0.7 + vWorldPos.z * 2.1);
        float caustic = pow(max((c1 + c2) * 0.25 + 0.5, 0.0), 4.0) * 0.26;

        vec3 waterCol = mix(uDeepColor, uShallowColor, 0.28 + caustic);

        // Dual warm sunset & interior glow specular highlights
        vec3 sunDir = normalize(vec3(0.55, 0.42, -0.72));
        vec3 halfVec = normalize(sunDir + viewDir);
        float spec = pow(max(dot(normal, halfVec), 0.0), 110.0) * 0.95;

        vec3 interiorDir = normalize(vec3(-0.2, 0.65, 0.5));
        float specInt = pow(max(dot(normal, normalize(interiorDir + viewDir)), 0.0), 48.0) * 0.28;

        vec3 color = mix(waterCol, uReflectColor, clamp(fresnel * 0.44, 0.0, 0.56));
        color += uSunColor * (spec + specInt);

        gl_FragColor = vec4(color, 0.94);
      }
    `,
  });
}

/**
 * Subtle Volumetric Architectural Light Shafts streaming through the sky oculus & panoramic glazing.
 */
export function createLightShaftMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#ffdfb0') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float edgeFade = pow(abs(dot(vNormal, vViewDir)), 1.4);
        float verticalFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
        float shimmer = 0.88 + 0.12 * sin(uTime * 0.6 + vUv.x * 6.2831);
        float alpha = edgeFade * verticalFade * shimmer * 0.095;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Live GPU GLSL Flickering Architectural Gas Hearth Flame for the Calacatta marble fireplace.
 */
export function createHearthFireMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(PALETTE.scene.fireCore) },
      uMidColor: { value: new THREE.Color(PALETTE.scene.fireMid) },
      uOuterColor: { value: new THREE.Color(PALETTE.scene.fireOuter) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float sway = sin(uTime * 4.8 + pos.x * 5.2 + uv.y * 4.2) * 0.042 * uv.y;
        pos.z += sway;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCoreColor;
      uniform vec3 uMidColor;
      uniform vec3 uOuterColor;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 p = vec2(vUv.x * 6.0, vUv.y * 3.0 - uTime * 2.2);
        float n = noise(p) * 0.65 + noise(p * 2.2 + vec2(0.0, -uTime * 1.5)) * 0.35;

        float xMask = smoothstep(0.02, 0.16, vUv.x) * smoothstep(0.98, 0.84, vUv.x);
        float flameHeight = 0.24 + n * 0.72;
        float shape = smoothstep(flameHeight, flameHeight - 0.36, vUv.y) * xMask;
        shape *= smoothstep(0.0, 0.12, vUv.y);

        vec3 col = mix(uOuterColor, uMidColor, smoothstep(0.15, 0.55, shape));
        col = mix(col, uCoreColor, smoothstep(0.55, 0.88, shape) * (1.0 - vUv.y * 0.6));

        gl_FragColor = vec4(col * 1.45, clamp(shape * 0.94, 0.0, 0.96));
      }
    `,
  });
}

/**
 * Recessed 2700K architectural linear cove & frosted opal-glass fixture glow shader.
 */
export function createCoveLightMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(PALETTE.scene.coveWarm) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float breath = 0.93 + 0.07 * sin(uTime * 1.1 + vUv.x * 3.14159);
        gl_FragColor = vec4(uColor * (1.15 * breath), 0.8);
      }
    `,
  });
}

/**
 * Subtle warm floating dust motes catching light inside the double-height rooms.
 */
export function createInteriorMotesMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(PALETTE.scene.moteGold) },
      uPixelRatio: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aScale;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;

      void main() {
        vec3 pos = position;
        pos.y += sin(uTime * 0.4 + aPhase) * 0.14;
        pos.x += cos(uTime * 0.28 + aPhase * 1.2) * 0.12;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp((aScale * 14.0 * uPixelRatio) / max(-mvPosition.z, 1.0), 1.1, 5.5);
        vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 0.85 + aPhase * 1.9));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.06, d);
        gl_FragColor = vec4(uColor, glow * vAlpha * 0.45);
      }
    `,
  });
}
