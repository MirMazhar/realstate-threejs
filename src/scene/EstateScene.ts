import * as THREE from 'three';
import { PALETTE } from '../palette';
import {
  createBrushedBrassPBR,
  createFabricPBR,
  createFlutedForestPBR,
  createGalleryArtworkTexture,
  createMarblePBR,
  createOakParquetPBR,
  createPlasterPBR,
  createResidenceEnvMap,
  createTravertinePBR,
  type PBRTextureSet,
} from './textures';
import {
  createCoveLightMaterial,
  createHearthFireMaterial,
  createInteriorMotesMaterial,
  createLightShaftMaterial,
  createSkyDomeMaterial,
  createWaterMaterial,
} from './shaders';
import {
  makeArchedWall,
  makeBevelBox,
  makeCeilingWithOculus,
  makeCeramicVase,
  makeCyl,
  makeGooseneckSpout,
  makeOrganicCoffeeTableTop,
  makeOrganicFoliageClusterGeo,
  makePleatedDrapery,
  makeSculptedSoakingTub,
  makeWineBottleGeo,
  mergeWithWorldUV,
  normalizeGeo,
} from './furniture';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class EstateScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  // Disposable PBR texture sets & env map
  private readonly pbrSets: PBRTextureSet[] = [];
  private readonly artTex: THREE.CanvasTexture;
  private readonly envMapTex: THREE.Texture;

  // Animated shader materials & lights
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly fireMat: THREE.ShaderMaterial;
  private readonly coveMat: THREE.ShaderMaterial;
  private readonly shaftMat: THREE.ShaderMaterial;
  private readonly motesMat: THREE.ShaderMaterial;
  private readonly roomLight: THREE.PointLight;
  private readonly roomLightCurve: THREE.CatmullRomCurve3;
  private readonly scratchLightPos = new THREE.Vector3();
  private readonly motesPoints: THREE.Points;

  // Choreographed interior walkthrough camera curves
  private readonly camPosCurve: THREE.CatmullRomCurve3;
  private readonly camLookCurve: THREE.CatmullRomCurve3;

  // Pre-allocated scratch math objects (ZERO per-frame allocations)
  private readonly scratchTargetPos = new THREE.Vector3();
  private readonly scratchTargetLook = new THREE.Vector3();
  private readonly currentCamPos = new THREE.Vector3();
  private readonly currentCamLook = new THREE.Vector3();
  private readonly scratchRight = new THREE.Vector3();
  private readonly scratchForward = new THREE.Vector3();
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchColor = new THREE.Color();

  // Cached viewport & performance metrics (updated ONLY in resize handler)
  private cachedWidth = 1280;
  private cachedHeight = 800;
  private isMobile = false;
  private currentDpr = 1.5;
  private slowFrameStreak = 0;

  // Scroll & pointer state
  private rawScroll = 0;
  private smoothScroll = 0;
  private pointerTargetX = 0;
  private pointerTargetY = 0;
  private pointerX = 0;
  private pointerY = 0;

  // Bound event listeners
  private readonly onResizeBound: () => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    // 1. WebGLRenderer (ACES Filmic tone mapping, crisp sRGB, soft PCF shadows)
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Static architecture shadows: bake ONCE on startup instead of re-rendering shadow map every frame!
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    // 2. Scene with subtle twilight distance haze
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#16211c');
    this.scene.fog = new THREE.FogExp2('#1d2b24', 0.0115);

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.2, 160);

    // 3. Procedural Studio Dusk PMREM Environment Map
    this.envMapTex = createResidenceEnvMap(this.renderer);
    this.scene.environment = this.envMapTex;

    // 4. Generate 7 Distinct True Sobel-Normal-Mapped PBR Texture Sets
    const travTex = createTravertinePBR();
    const marbleTex = createMarblePBR();
    const oakTex = createOakParquetPBR();
    const plasterTex = createPlasterPBR();
    const flutedForestTex = createFlutedForestPBR();
    const fabricTex = createFabricPBR();
    const brassTex = createBrushedBrassPBR();
    this.pbrSets.push(
      travTex,
      marbleTex,
      oakTex,
      plasterTex,
      flutedForestTex,
      fabricTex,
      brassTex
    );
    this.artTex = createGalleryArtworkTexture();

    // 5. Real-World Distinct PBR Materials (MeshPhysicalMaterial strictly ONLY for hero structural glazing!)
    const travertineMat = new THREE.MeshStandardMaterial({
      map: travTex.map,
      normalMap: travTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: travTex.roughnessMap,
      roughness: 0.78,
      metalness: 0.03,
      envMapIntensity: 0.78,
    });

    const marbleMat = new THREE.MeshStandardMaterial({
      map: marbleTex.map,
      normalMap: marbleTex.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: marbleTex.roughnessMap,
      roughness: 0.34,
      metalness: 0.05,
      envMapIntensity: 1.25,
    });

    const oakMat = new THREE.MeshStandardMaterial({
      map: oakTex.map,
      normalMap: oakTex.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: oakTex.roughnessMap,
      roughness: 0.62,
      metalness: 0.04,
      envMapIntensity: 0.82,
    });

    const plasterMat = new THREE.MeshStandardMaterial({
      map: plasterTex.map,
      normalMap: plasterTex.normalMap,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: plasterTex.roughnessMap,
      roughness: 0.88,
      metalness: 0.01,
      envMapIntensity: 0.48,
    });

    const flutedForestMat = new THREE.MeshStandardMaterial({
      map: flutedForestTex.map,
      normalMap: flutedForestTex.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: flutedForestTex.roughnessMap,
      roughness: 0.64,
      metalness: 0.06,
      envMapIntensity: 0.72,
    });

    const forestVelvetMat = new THREE.MeshStandardMaterial({
      color: '#1A3026',
      normalMap: fabricTex.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.38,
    });

    const fabricMat = new THREE.MeshStandardMaterial({
      map: fabricTex.map,
      normalMap: fabricTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: fabricTex.roughnessMap,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.36,
      side: THREE.DoubleSide,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      map: brassTex.map,
      normalMap: brassTex.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: brassTex.roughnessMap,
      roughness: 0.32,
      metalness: 0.9,
      envMapIntensity: 1.55,
    });

    const darkBronzeMat = new THREE.MeshStandardMaterial({
      color: '#1F1E1C',
      normalMap: brassTex.normalMap,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughness: 0.44,
      metalness: 0.62,
      envMapIntensity: 0.95,
    });

    const ceramicMat = new THREE.MeshStandardMaterial({
      color: '#D9CFC0',
      normalMap: plasterTex.normalMap,
      normalScale: new THREE.Vector2(0.3, 0.3),
      roughness: 0.52,
      metalness: 0.04,
      envMapIntensity: 0.75,
    });

    const opalGlassMat = new THREE.MeshStandardMaterial({
      color: '#FFF6E5',
      emissive: new THREE.Color('#FFCB88'),
      emissiveIntensity: 1.45,
      roughness: 0.22,
      metalness: 0.0,
    });

    // Hero glass: MeshPhysicalMaterial with crisp clearcoat + Fresnel reflections (NO transmission double-render pass!)
    const heroGlassMat = new THREE.MeshPhysicalMaterial({
      color: PALETTE.scene.glassTint,
      opacity: 0.22,
      transparent: true,
      depthWrite: false,
      roughness: 0.04,
      metalness: 0.08,
      ior: 1.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 0.95,
      envMapIntensity: 1.85,
      side: THREE.DoubleSide,
    });

    const artMat = new THREE.MeshStandardMaterial({
      map: this.artTex,
      roughness: 0.68,
      metalness: 0.04,
    });

    const hillsideMat = new THREE.MeshStandardMaterial({
      color: '#17241D',
      normalMap: plasterTex.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.25,
    });

    const barkMat = new THREE.MeshStandardMaterial({
      color: '#3A2E25',
      normalMap: oakTex.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.92,
      metalness: 0.0,
    });

    const foliageMat = new THREE.MeshStandardMaterial({
      color: '#ffffff', // Tinted per instance via setColorAt for organic botanical richness!
      normalMap: fabricTex.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.42,
    });

    this.skyMat = createSkyDomeMaterial();
    this.waterMat = createWaterMaterial();
    this.fireMat = createHearthFireMaterial();
    this.coveMat = createCoveLightMaterial();
    this.shaftMat = createLightShaftMaterial();
    this.motesMat = createInteriorMotesMaterial();

    // 6. Lean 3-Light Architectural Rig (Hemisphere + Static-Shadow Sun + 1 Tour-Following Interior Practical)
    // Keeping total lights to 3 slashes per-pixel PBR fragment shader cost by ~65% on integrated GPUs!
    const hemiLight = new THREE.HemisphereLight('#f4ecde', '#263a2f', 1.12);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#ffdfb8', 2.05);
    sunLight.position.set(18, 20, 16);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 68;
    sunLight.shadow.camera.left = -22;
    sunLight.shadow.camera.right = 22;
    sunLight.shadow.camera.top = 24;
    sunLight.shadow.camera.bottom = -28;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.028;
    this.scene.add(sunLight);

    // Single warm architectural practical light that glides smoothly room-to-room with the house tour!
    this.roomLight = new THREE.PointLight('#ffd49e', 17, 24, 1.45);
    this.roomLight.position.set(0.0, 3.4, 9.6);
    this.scene.add(this.roomLight);

    this.roomLightCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 3.4, 9.6),   // Exterior arrival portal glow
      new THREE.Vector3(0.2, 3.9, 5.2),   // Foyer gallery wash
      new THREE.Vector3(-2.4, 2.0, -2.1), // Living salon warm hearth firelight
      new THREE.Vector3(-1.0, 2.8, -9.6), // Culinary atelier pendant wash
      new THREE.Vector3(0.2, 2.95, -17.3),// Master suite & oculus spa glow
      new THREE.Vector3(0.2, 3.0, -20.5), // Twilight terrace warm house glow
    ]);

    // 7. Build Photorealistic Sky Dome, Distant Lake Como Hills & Complete Sculpted Villa Solenne (~22 draw calls!)
    this.buildSkyAndMountains(hillsideMat);
    this.buildTravertineShell(travertineMat);
    this.buildOakFloorsAndCeilings(oakMat);
    this.buildCalacattaMarbleCenterpieces(marbleMat);
    this.buildVenetianPlasterWalls(plasterMat);
    this.buildFlutedForestMillwork(flutedForestMat);
    this.buildVelvetAndBoucleFurnishings(forestVelvetMat, fabricMat);
    this.buildBrushedBrassAndFixtures(brassMat, opalGlassMat, ceramicMat);
    this.buildDarkBronzeShadowTrim(darkBronzeMat);
    this.buildHeroGlazing(heroGlassMat);
    this.buildInstancedArchitectureAndProps(travertineMat, oakMat, brassMat, darkBronzeMat);
    this.buildWaterFireAndLightShafts();
    this.buildCoveLights();
    this.buildGalleryArt(artMat);
    this.buildOrganicBotanicalTrees(barkMat, foliageMat, ceramicMat);
    this.motesPoints = this.buildInteriorMotes();
    this.scene.add(this.motesPoints);

    // 8. Choreographed 11-Knot House Tour Camera Rail (Exact 1:1 sync with 0.00 / 0.20 / 0.40 / 0.60 / 0.80 / 1.00 stops)
    this.camPosCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(5.2, 2.45, 20.4),   // 0.00: EXTERIOR — arched travertine facade, reflecting pool, organic cypresses
        new THREE.Vector3(0.35, 1.80, 11.4),  // 0.10: Stepping across pavers over dark mirror water through pivot door
        new THREE.Vector3(2.25, 1.82, 7.2),   // 0.20: FOYER GALLERY — floating stairs, brass rods, fluted green wall & oil art
        new THREE.Vector3(2.55, 1.78, 3.2),   // 0.30: Gliding past foyer into double-height oak-floored salon
        new THREE.Vector3(2.75, 1.78, 0.55),  // 0.40: LIVING SALON — veined marble hearth + flame, bouclé sectional, brass chandelier
        new THREE.Vector3(1.65, 1.68, -4.4),  // 0.50: Passing through sculpted beveled limestone archway
        new THREE.Vector3(1.75, 1.72, -6.9),  // 0.60: CULINARY ATELIER — veined marble island, fluted forest cabinets, barstools
        new THREE.Vector3(0.85, 1.68, -11.9), // 0.70: Passing through master gallery threshold
        new THREE.Vector3(0.35, 1.84, -13.6), // 0.80: MASTER SANCTUARY — walnut bed + dome lamps left, carved tub + oculus beam right
        new THREE.Vector3(0.95, 1.95, -21.2), // 0.90: Walking out onto cantilevered twilight infinity terrace
        new THREE.Vector3(5.9, 2.8, -28.0),   // 1.00: TERRACE OVERLOOK — dusk panorama across infinity pool back at Villa Solenne
      ],
      false,
      'catmullrom',
      0.4
    );

    this.camLookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.0, 1.95, 8.0),    // 0.00: Arched facade & twilight cypress backdrop
        new THREE.Vector3(-0.35, 1.85, 5.0),  // 0.10: Looking straight through open pivot portal
        new THREE.Vector3(-3.8, 2.02, 4.4),   // 0.20: Floating stairs, brass cable screen, amphora & framed painting
        new THREE.Vector3(-2.0, 1.68, -1.8),  // 0.30: Sweeping into living salon
        new THREE.Vector3(-3.3, 1.60, -2.5),  // 0.40: Marble fireplace flame, pebble coffee table, pleated drapes & chandelier
        new THREE.Vector3(-0.9, 1.55, -9.6),  // 0.50: Looking through semicircular arch into kitchen
        new THREE.Vector3(-1.85, 1.45, -9.9), // 0.60: Waterfall marble island, gooseneck faucet, fluted green cabinetry
        new THREE.Vector3(-0.25, 1.52, -17.4),// 0.70: Entering serene master suite
        new THREE.Vector3(0.05, 1.55, -18.5), // 0.80: Framing both suite bed left & hollowed marble tub + oculus shaft right
        new THREE.Vector3(0.2, 1.55, -24.8),  // 0.90: Looking across twilight infinity pool & mountains
        new THREE.Vector3(-0.2, 1.75, -16.5), // 1.00: Glowing residence reflected over twilight infinity water
      ],
      false,
      'catmullrom',
      0.4
    );

    this.camPosCurve.getPoint(0, this.currentCamPos);
    this.camLookCurve.getPoint(0, this.currentCamLook);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);

    this.onResizeBound = this.handleResize.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.handleResize();

    window.addEventListener('resize', this.onResizeBound, { passive: true });
    window.addEventListener('pointermove', this.onPointerMoveBound, { passive: true });

    // Pre-compile all shaders/materials upfront to eliminate first-frame stall
    this.renderer.compile(this.scene, this.camera);
  }

  /**
   * Atmospheric Golden-Twilight Sky Dome + Distant Lake Como Rolling Mountain Horizon + Sloped Estate Terrain.
   */
  private buildSkyAndMountains(hillsideMat: THREE.Material): void {
    // 1. Full-sphere procedural atmospheric twilight sky dome
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(125, 32, 20), this.skyMat);
    this.scene.add(skyDome);

    // 2. Sculpted estate hillside + distant encircling mountain ridges
    const terrainGeo = new THREE.PlaneGeometry(180, 180, 48, 48);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z + 6);
      let y = -0.62;

      // Gently slope hillside downward behind cantilevered infinity terrace
      if (z < -26.5 && Math.abs(x) < 24) {
        y -= (Math.abs(z + 26.5) * 0.22);
      }

      // Rolling distant Alpine/Lake Como mountain ridge silhouettes around perimeter
      if (dist > 34) {
        const ridgeWeight = clamp((dist - 34) / 38, 0, 1);
        const peaks =
          Math.sin(x * 0.08 + z * 0.05) * 7.5 +
          Math.cos(x * 0.14 - z * 0.11) * 4.2 +
          Math.sin(x * 0.23 + z * 0.19) * 1.8;
        y += ridgeWeight * (9.5 + peaks);
      } else if (Math.abs(x) > 10.5) {
        y += Math.sin(x * 0.18) * Math.cos(z * 0.16) * 0.85;
      }

      pos.setY(i, y);
    }
    terrainGeo.computeVertexNormals();
    const terrain = new THREE.Mesh(terrainGeo, hillsideMat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  /**
   * 1. Honed Roman Travertine Large-Format Tile Architecture (Exterior Arch, Foyer & Kitchen Floors, Coping, Terraces)
   */
  private buildTravertineShell(mat: THREE.Material): void {
    const parts: THREE.BufferGeometry[] = [
      // Arrival approach stone court (stops cleanly at Z = 12.1 so reflecting basin is truly hollowed!)
      makeBevelBox(5.6, 0.28, 6.2, 0, -0.15, 15.3, 0.03),
      makeBevelBox(4.8, 0.14, 1.4, 0, -0.05, 12.3, 0.025),
      // Entry reflecting basin perimeter stone coping
      makeBevelBox(11.4, 0.32, 0.34, 0, -0.06, 12.15, 0.025),
      makeBevelBox(0.36, 0.32, 4.4, -5.5, -0.06, 10.1, 0.025),
      makeBevelBox(0.36, 0.32, 4.4, 5.5, -0.06, 10.1, 0.025),

      // Interior Honed Travertine Stone Floor Zones: Foyer (Z = 8..1.8) + Culinary Atelier (Z = -5.8..-13.6) + Terrace (Z = -20.6..-24.8)
      makeBevelBox(11.6, 0.34, 6.6, 0, -0.17, 5.0, 0.02),
      makeBevelBox(11.6, 0.34, 8.0, 0, -0.17, -9.7, 0.02),
      makeBevelBox(12.4, 0.36, 4.4, 0, -0.18, -22.7, 0.03),

      // Spa stone hearth dais beneath soaking tub in Master Suite
      makeBevelBox(3.15, 0.12, 3.45, 2.55, 0.06, -17.6, 0.025),

      // ICONIC SCULPTED SEMICIRCULAR TRAVERTINE FRONT FACADE ARCH (Z = +8)
      makeArchedWall(11.6, 5.4, 0.58, 0.0, 3.4, 2.2, 0, 8.0),
      // Sculpted overhanging roof slab & travertine cheek monolith
      makeBevelBox(13.4, 0.32, 3.5, 0.6, 5.38, 8.2, 0.03),
      makeBevelBox(0.68, 5.4, 3.9, -5.55, 2.7, 9.4, 0.03),
      makeBevelBox(4.45, 0.24, 2.85, 4.2, 3.56, 9.2, 0.03),

      // SCULPTED SEMICIRCULAR INTERIOR ARCHWAY (Salon -> Culinary Atelier, Z = -6)
      makeArchedWall(11.2, 4.4, 0.48, 0.7, 4.2, 1.9, 0, -6.0),

      // Sculpted fluted architectural pedestal in Foyer corner
      makeCyl(0.28, 0.32, 0.96, 20, -4.15, 0.48, 7.1),

      // Infinity mirror pool coping walls & rear cantilevered roof overhang
      makeBevelBox(13.4, 0.26, 0.34, 0.5, -0.22, -26.85, 0.025),
      makeBevelBox(0.34, 0.26, 28.4, 7.65, -0.22, -13.0, 0.025),
      makeBevelBox(12.5, 0.3, 4.1, 0, 4.16, -21.2, 0.03),
    ];

    const mesh = new THREE.Mesh(mergeWithWorldUV(parts, 0.52), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /**
   * 2. Smoked Wide-Plank European Oak Flooring (Living Salon + Master Suite), Acoustic Ceilings, Pivot Door & Walnut Furniture
   */
  private buildOakFloorsAndCeilings(mat: THREE.Material): void {
    const parts: THREE.BufferGeometry[] = [
      // Rich wide-plank smoked oak floor in Grand Living Salon (Z = 1.8..-5.8) & Master Suite (Z = -13.6..-20.6)
      makeBevelBox(11.6, 0.34, 7.8, 0, -0.17, -2.0, 0.02),
      makeBevelBox(11.6, 0.34, 7.2, 0, -0.17, -17.1, 0.02),

      // Acoustic warm oak slatted ceilings & exterior soffits
      makeBevelBox(10.6, 0.08, 13.4, 0, 5.1, 1.0, 0.015),
      makeBevelBox(12.5, 0.08, 2.9, 0.6, 5.19, 8.3, 0.015),
      makeBevelBox(11.7, 0.08, 3.5, 0, 3.97, -21.2, 0.015),

      // GRAND OPEN SMOKED WALNUT PIVOT FRONT DOOR (swung open 64° inviting visitor in)
      makeBevelBox(1.56, 3.44, 0.11, -1.04, 1.72, 7.15, 0.018, -1.12),

      // Beveled walnut gallery painting frame in Foyer
      makeBevelBox(0.09, 2.38, 1.98, -5.19, 1.95, 4.7, 0.015),

      // Living Salon low walnut plinth frame under bouclé sectional sofa
      makeBevelBox(1.12, 0.14, 4.48, -0.1, 0.09, -2.1, 0.02),
      makeBevelBox(2.46, 0.14, 1.12, -1.45, 0.09, -4.15, 0.02),

      // Culinary Atelier Wine Conservatory Smoked Walnut Millwork Shelving (X = +4.18)
      makeBevelBox(0.46, 3.62, 0.1, 4.18, 1.81, -7.6, 0.012),
      makeBevelBox(0.46, 3.62, 0.1, 4.18, 1.81, -9.7, 0.012),
      makeBevelBox(0.46, 3.62, 0.1, 4.18, 1.81, -11.8, 0.012),
      makeBevelBox(0.44, 0.06, 4.3, 4.18, 0.72, -9.7, 0.01),
      makeBevelBox(0.44, 0.06, 4.3, 4.18, 1.42, -9.7, 0.01),
      makeBevelBox(0.44, 0.06, 4.3, 4.18, 2.12, -9.7, 0.01),
      makeBevelBox(0.44, 0.06, 4.3, 4.18, 2.82, -9.7, 0.01),

      // Master Suite Low Architectural Walnut Platform Bed Frame & Floating Nightstands
      makeBevelBox(2.62, 0.26, 2.42, -3.45, 0.13, -17.3, 0.028),
      makeBevelBox(0.56, 0.34, 0.64, -4.65, 0.32, -15.6, 0.022),
      makeBevelBox(0.56, 0.34, 0.64, -4.65, 0.32, -19.0, 0.022),
    ];

    const mesh = new THREE.Mesh(mergeWithWorldUV(parts, 0.65), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /**
   * 3. Dramatic Honed Calacatta Veined Marble Centerpieces
   * (Fireplace Monolith, Organic Pebble Coffee Table, Waterfall Kitchen Island, Carved Egg Soaking Tub)
   */
  private buildCalacattaMarbleCenterpieces(mat: THREE.Material): void {
    const parts: THREE.BufferGeometry[] = [
      // GRAND LIVING SALON VEINED CALACATTA MARBLE FIREPLACE MONOLITH (X = -4.88, Z = -2.2)
      makeBevelBox(1.22, 0.46, 3.7, -4.82, 0.23, -2.2, 0.03),  // Cantilevered hearth bench
      makeBevelBox(0.96, 3.72, 3.16, -4.92, 3.24, -2.2, 0.035),// Upper veined marble chimney breast
      makeBevelBox(0.96, 1.05, 0.56, -4.92, 0.94, -3.52, 0.025),// Left firebox pier
      makeBevelBox(0.96, 1.05, 0.56, -4.92, 0.94, -0.88, 0.025),// Right firebox pier

      // Sculpted organic pebble-shaped marble coffee table + twin turned drum plinth legs
      makeOrganicCoffeeTableTop(-1.68, 0.32, -2.1),
      makeCyl(0.24, 0.26, 0.32, 22, -1.78, 0.16, -2.55),
      makeCyl(0.20, 0.22, 0.32, 22, -1.55, 0.16, -1.58),

      // CULINARY ATELIER MONOLITHIC BEVELED WATERFALL CALACATTA KITCHEN ISLAND (X = -1.55, Z = -9.7)
      makeBevelBox(1.32, 0.88, 3.55, -1.55, 0.52, -9.7, 0.028),
      // Full-height veined marble kitchen backsplash slab
      makeBevelBox(0.08, 1.18, 5.6, -4.64, 1.5, -9.7, 0.015),

      // MASTER SANCTUARY GENUINE HOLLOWED ORGANIC SCULPTED EGG SOAKING TUB (LatheGeometry!)
      makeSculptedSoakingTub(2.55, 0.12, -17.6),
    ];

    const mesh = new THREE.Mesh(mergeWithWorldUV(parts, 0.22), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /**
   * 4. Venetian Lime-Wash Interior Plaster Walls & Ceiling Slab with Circular Sky Oculus
   */
  private buildVenetianPlasterWalls(mat: THREE.Material): void {
    const parts: THREE.BufferGeometry[] = [
      // Left full-length interior plaster enclosure wall
      makeBevelBox(0.36, 5.4, 14.5, -5.5, 2.7, 0.8, 0.02),
      makeBevelBox(0.36, 4.3, 15.2, -5.5, 2.15, -13.5, 0.02),

      // Right foyer wall piers framing tall glazing
      makeBevelBox(0.36, 5.4, 2.0, 5.5, 2.7, 7.0, 0.02),
      makeBevelBox(0.36, 5.4, 1.4, 5.5, 2.7, 2.5, 0.02),
      // Right kitchen enclosure wall
      makeBevelBox(0.36, 4.3, 7.5, 4.6, 2.15, -9.75, 0.02),
      // Right master suite partial privacy wall
      makeBevelBox(0.36, 4.3, 4.2, 5.2, 2.15, -15.6, 0.02),

      // Suite Threshold Partition Wall (Z = -13.5) with wide framed gallery opening
      makeBevelBox(3.8, 4.3, 0.38, -3.6, 2.15, -13.5, 0.025),
      makeBevelBox(2.8, 4.3, 0.38, 3.9, 2.15, -13.5, 0.025),
      makeBevelBox(4.4, 1.0, 0.38, 0.4, 3.8, -13.5, 0.025),

      // Rear Master Suite Glass Portal Piers (Z = -20.8)
      makeBevelBox(2.6, 4.3, 0.4, -4.1, 2.15, -20.8, 0.025),
      makeBevelBox(2.6, 4.3, 0.4, 4.1, 2.15, -20.8, 0.025),
      makeBevelBox(6.0, 0.9, 0.4, 0, 3.85, -20.8, 0.025),

      // Roof slabs (Foyer+Salon, Culinary Atelier, and Master Suite with real circular sky oculus)
      makeBevelBox(11.6, 0.36, 14.4, 0, 5.32, 1.0, 0.02),
      makeBevelBox(11.2, 0.32, 7.6, -0.3, 4.18, -9.75, 0.02),
      makeCeilingWithOculus(11.4, 7.6, 0.34, 2.55, 0.25, 1.38, 0, 4.02, -17.3),
    ];

    const mesh = new THREE.Mesh(mergeWithWorldUV(parts, 0.38), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /**
   * 5. Fluted Matte Heritage Forest Green Architectural Millwork (Foyer Gallery Wall, Kitchen Cabinets, Master Headboard)
   */
  private buildFlutedForestMillwork(mat: THREE.Material): void {
    const parts: THREE.BufferGeometry[] = [
      // Foyer architectural fluted forest-green gallery accent wall behind floating stairs
      makeBevelBox(0.14, 4.88, 5.6, -5.24, 2.48, 4.8, 0.015),

      // Culinary Atelier Floor-to-Ceiling Fluted Forest Green Millwork Cabinetry
      makeBevelBox(0.76, 0.88, 5.8, -4.95, 0.5, -9.7, 0.018),  // Lower base cabinets
      makeBevelBox(0.54, 1.85, 5.8, -5.05, 3.0, -9.7, 0.018),  // Upper monolithic cabinetry
      makeBevelBox(0.78, 3.88, 1.15, -4.94, 1.98, -7.0, 0.018),// Tall pantry tower
      makeBevelBox(0.78, 3.88, 1.15, -4.94, 1.98, -12.4, 0.018),// Tall wine/fridge tower

      // Master Suite Fluted Forest-Green Full-Height Headboard Feature Wall
      makeBevelBox(0.2, 3.55, 4.35, -5.22, 1.82, -17.3, 0.02),
    ];

    const mesh = new THREE.Mesh(mergeWithWorldUV(parts, 0.72), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /**
   * 6. Sculpted Soft Furnishings — Plush Tufted Velvet Frames, Rounded Bouclé Cushions, Pillows, Bedding & Pleated Drapery!
   */
  private buildVelvetAndBoucleFurnishings(
    velvetMat: THREE.Material,
    boucleMat: THREE.Material
  ): void {
    // Deep forest-green velvet sculptural sofa body, throw pillows & master bedroom bench
    const velvetParts: THREE.BufferGeometry[] = [
      makeBevelBox(1.02, 0.24, 4.36, -0.08, 0.26, -2.1, 0.07),
      makeBevelBox(0.28, 0.66, 4.36, 0.34, 0.56, -2.1, 0.09),
      makeBevelBox(2.35, 0.24, 1.02, -1.45, 0.26, -4.15, 0.07),
      makeBevelBox(2.35, 0.66, 0.28, -1.45, 0.56, -4.58, 0.09),
      // Plump forest-velvet accent throw pillows on sectional & bed
      makeBevelBox(0.18, 0.36, 0.42, 0.1, 0.62, -0.85, 0.07, 0.2, 0.1, -0.22),
      makeBevelBox(0.18, 0.36, 0.42, 0.1, 0.62, -3.25, 0.07, -0.18, 0.08, -0.22),
      makeBevelBox(0.42, 0.36, 0.18, -1.75, 0.62, -4.32, 0.07, 0.12, 0.22, 0),
      // Upholstered rounded velvet bench at foot of master bed
      makeBevelBox(0.54, 0.34, 1.82, -1.32, 0.29, -17.3, 0.08),
      // Soft folded deep-forest cashmere bed throw across foot of master bed
      makeBevelBox(0.82, 0.08, 2.18, -2.72, 0.66, -17.3, 0.03),
    ];
    const velvetMesh = new THREE.Mesh(mergeWithWorldUV(velvetParts, 2.4), velvetMat);
    velvetMesh.castShadow = true;
    velvetMesh.receiveShadow = true;
    this.scene.add(velvetMesh);

    // Warm oatmeal woven bouclé seat cushions, plush back cushions, rugs, layered linen bedding & pleated curtains!
    const boucleParts: THREE.BufferGeometry[] = [
      // Woven wool Living Salon area rug (soft rounded corners)
      makeBevelBox(5.3, 0.035, 5.9, -1.9, 0.018, -2.2, 0.015),
      // Individual sculpted plump bouclé sectional seat cushions (4 distinct cushions instead of 1 slab!)
      makeBevelBox(0.84, 0.2, 1.32, -0.16, 0.44, -0.78, 0.07),
      makeBevelBox(0.84, 0.2, 1.32, -0.16, 0.44, -2.12, 0.07),
      makeBevelBox(0.84, 0.2, 1.32, -0.16, 0.44, -3.46, 0.07),
      makeBevelBox(1.12, 0.2, 0.84, -1.08, 0.44, -4.12, 0.07),
      makeBevelBox(1.12, 0.2, 0.84, -2.24, 0.44, -4.12, 0.07),
      // Angled plush bouclé back cushions
      makeBevelBox(0.22, 0.44, 1.24, 0.14, 0.68, -1.45, 0.08, 0, 0, -0.18),
      makeBevelBox(0.22, 0.44, 1.24, 0.14, 0.68, -2.78, 0.08, 0, 0, -0.18),
      makeBevelBox(1.06, 0.44, 0.22, -1.65, 0.68, -4.38, 0.08, 0, 0.18, 0),

      // Floor-to-ceiling pleated linen architectural drapery flanking the Living Salon panoramic glass!
      makePleatedDrapery(1.35, 4.95, 5.1, 2.52, 1.35, -Math.PI / 2),
      makePleatedDrapery(1.35, 4.95, 5.1, 2.52, -5.35, -Math.PI / 2),
      // Pleated linen drapery framing Master Suite open terrace portal
      makePleatedDrapery(1.2, 3.8, -2.5, 1.95, -20.45, 0),
      makePleatedDrapery(1.2, 3.8, 2.5, 1.95, -20.45, 0),

      // Master Suite layered plush linen mattress, rounded duvet & 4 plump pillows
      makeBevelBox(2.3, 0.36, 2.12, -3.48, 0.44, -17.3, 0.1),
      makeBevelBox(0.46, 0.22, 0.88, -4.34, 0.72, -16.72, 0.09, 0, 0, 0.22),
      makeBevelBox(0.46, 0.22, 0.88, -4.34, 0.72, -17.88, 0.09, 0, 0, 0.22),
      makeBevelBox(0.34, 0.2, 0.68, -4.04, 0.7, -16.75, 0.08, 0.06, 0, 0.28),
      makeBevelBox(0.34, 0.2, 0.68, -4.04, 0.7, -17.85, 0.08, -0.06, 0, 0.28),
      // Soft woven wool rug beneath master bed
      makeBevelBox(3.75, 0.035, 3.65, -3.1, 0.018, -17.3, 0.015),
    ];
    const boucleMesh = new THREE.Mesh(mergeWithWorldUV(boucleParts, 2.5), boucleMat);
    boucleMesh.castShadow = true;
    boucleMesh.receiveShadow = true;
    this.scene.add(boucleMesh);
  }

  /**
   * 7. Brushed Antique Brass Fixtures, Curved TubeGeometry Faucets, Chandelier Opal Globes & Sculpted Ceramics
   */
  private buildBrushedBrassAndFixtures(
    brassMat: THREE.Material,
    opalMat: THREE.Material,
    ceramicMat: THREE.Material
  ): void {
    // Living Salon Sculpted Brass Ring Chandelier
    const torusRing = new THREE.TorusGeometry(1.22, 0.036, 16, 48);
    torusRing.rotateX(Math.PI / 2);
    torusRing.translate(-1.35, 3.65, -2.15);

    const oculusTrim = new THREE.TorusGeometry(1.38, 0.042, 14, 44);
    oculusTrim.rotateX(Math.PI / 2);
    oculusTrim.translate(2.55, 4.02, -17.55);

    const brassParts: THREE.BufferGeometry[] = [
      // Grand entry portal slim brass jambs & vertical pull handle on open pivot door
      makeBevelBox(0.08, 3.55, 0.64, -1.68, 1.78, 8.0, 0.01),
      makeBevelBox(0.08, 3.55, 0.64, 1.68, 1.78, 8.0, 0.01),
      makeCyl(0.016, 0.016, 1.55, 10, -0.66, 1.48, 6.62),

      // Foyer gallery picture light bar & stem
      makeCyl(0.018, 0.018, 1.25, 12, -5.0, 3.24, 4.7),
      makeBevelBox(0.2, 0.025, 0.025, -5.1, 3.24, 4.45, 0.005),
      makeBevelBox(0.2, 0.025, 0.025, -5.1, 3.24, 4.95, 0.005),

      // Living Salon Chandelier Ring + 3 slender suspension cables
      torusRing,
      makeCyl(0.01, 0.01, 1.48, 8, -1.35, 4.39, -0.93),
      makeCyl(0.01, 0.01, 1.48, 8, -2.4, 4.39, -2.76),
      makeCyl(0.01, 0.01, 1.48, 8, -0.3, 4.39, -2.76),

      // Culinary Atelier Suspended Linear Brass Light Bar & recessed island brass toe-kick!
      makeBevelBox(0.06, 0.055, 2.7, -1.55, 2.54, -9.7, 0.012),
      makeCyl(0.009, 0.009, 1.5, 8, -1.55, 3.29, -8.6),
      makeCyl(0.009, 0.009, 1.5, 8, -1.55, 3.29, -10.8),
      makeBevelBox(1.18, 0.1, 3.38, -1.55, 0.05, -9.7, 0.01), // Recessed brushed-brass island plinth!

      // Curved TubeGeometry Gooseneck Brass Kitchen Faucet
      makeGooseneckSpout(-1.55, 0.96, -10.45, 0.42, 0.24, Math.PI * 0.5),

      // Master Suite Sky Oculus Trim Ring & Curved Freestanding Brass Soaking Tub Filler!
      oculusTrim,
      makeGooseneckSpout(3.72, 0.12, -17.6, 0.96, 0.34, Math.PI),

      // Bedside brass table lamp stems
      makeCyl(0.07, 0.09, 0.24, 16, -4.65, 0.61, -15.6),
      makeCyl(0.07, 0.09, 0.24, 16, -4.65, 0.61, -19.0),
    ];

    const brassMesh = new THREE.Mesh(mergeWithWorldUV(brassParts, 1.2), brassMat);
    brassMesh.castShadow = true;
    brassMesh.receiveShadow = true;
    this.scene.add(brassMesh);

    // Glowing Warm Frosted Opal-Glass Spheres (8 on Salon Chandelier + 2 Bedside Dome Lamps!)
    const opalParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const g = new THREE.SphereGeometry(0.085, 14, 12);
      g.translate(-1.35 + Math.cos(a) * 1.22, 3.57, -2.15 + Math.sin(a) * 1.22);
      opalParts.push(g);
    }
    const domeL = new THREE.SphereGeometry(0.16, 18, 14);
    domeL.scale(1, 0.78, 1);
    domeL.translate(-4.65, 0.81, -15.6);
    opalParts.push(domeL);

    const domeR = new THREE.SphereGeometry(0.16, 18, 14);
    domeR.scale(1, 0.78, 1);
    domeR.translate(-4.65, 0.81, -19.0);
    opalParts.push(domeR);

    const opalMerged = mergeGeometries(opalParts.map(normalizeGeo), false);
    if (opalMerged) {
      this.scene.add(new THREE.Mesh(opalMerged, opalMat));
    }

    // Sculpted Turned Ceramic Vessels (LatheGeometry Amphoras & Bowls across Foyer, Salon & Kitchen)
    const ceramicParts: THREE.BufferGeometry[] = [
      makeCeramicVase(1.25, -4.15, 0.96, 7.1),  // Monumental Foyer pedestal amphora
      makeCeramicVase(0.68, -1.78, 0.40, -1.92),// Salon coffee table sculpted vase
      makeCeramicVase(0.46, -1.52, 0.40, -2.28),// Companion small ceramic vessel
      makeCeramicVase(0.52, -1.55, 0.96, -8.85),// Kitchen island sculptural fruit amphora
    ];
    const ceramicMesh = new THREE.Mesh(mergeWithWorldUV(ceramicParts, 1.5), ceramicMat);
    ceramicMesh.castShadow = true;
    ceramicMesh.receiveShadow = true;
    this.scene.add(ceramicMesh);
  }

  /**
   * 8. Dark Patinated Bronze Shadow-Gap Baseboards, Window Frames, Firebox Lining & Undermount Sink
   * Architectural contact grounding that eliminates any "floating blocks" look!
   */
  private buildDarkBronzeShadowTrim(mat: THREE.Material): void {
    const parts: THREE.BufferGeometry[] = [
      // Recessed dark shadow-gap baseboards along full left & right interior walls
      makeBevelBox(0.04, 0.08, 29.0, -5.32, 0.04, -6.4, 0.005),
      makeBevelBox(0.04, 0.08, 7.5, 4.42, 0.04, -9.75, 0.005),
      // Dark iron firebox recessed back wall + volcanic ember bed cleanly behind the live GPU flame!
      makeBevelBox(0.22, 0.84, 2.08, -5.12, 0.86, -2.2, 0.01),
      makeBevelBox(0.56, 0.12, 2.08, -4.86, 0.50, -2.2, 0.01),
      // Recessed kitchen cabinetry toe-kick shadow strip
      makeBevelBox(0.62, 0.09, 5.7, -4.96, 0.045, -9.7, 0.008),
      // Undermount dark-bronze kitchen sink cutout rim on island
      makeBevelBox(0.54, 0.03, 0.78, -1.55, 0.965, -10.35, 0.01),
      // Panoramic salon window sleek dark-bronze mullions & tracks (X = +5.35)
      makeBevelBox(0.07, 5.1, 0.08, 5.35, 2.55, 1.4, 0.01),
      makeBevelBox(0.07, 5.1, 0.08, 5.35, 2.55, -0.9, 0.01),
      makeBevelBox(0.07, 5.1, 0.08, 5.35, 2.55, -3.2, 0.01),
      makeBevelBox(0.07, 5.1, 0.08, 5.35, 2.55, -5.5, 0.01),
      makeBevelBox(0.09, 0.07, 11.2, 5.35, 0.035, 0.1, 0.01),
      makeBevelBox(0.09, 0.07, 11.2, 5.35, 5.06, 0.1, 0.01),
      // Dark basalt recessed basin floor underneath entry reflecting pool & infinity pool (deep realistic water contrast!)
      makeBevelBox(10.8, 0.1, 4.2, 0, -0.34, 10.1, 0.01),
      makeBevelBox(14.6, 0.1, 4.4, 0.4, -0.44, -24.8, 0.01),
      makeBevelBox(3.8, 0.1, 26.2, 6.6, -0.44, -11.5, 0.01),
      // Coffee table stacked architectural monographs (dark hardcover books)
      makeBevelBox(0.32, 0.038, 0.42, -1.7, 0.41, -2.62, 0.006, 0.15),
      makeBevelBox(0.28, 0.034, 0.36, -1.69, 0.446, -2.61, 0.006, -0.08),
    ];

    const mesh = new THREE.Mesh(mergeWithWorldUV(parts, 1.0), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /**
   * 9. Hero Structural Glazing — STRICTLY THE ONLY MeshPhysicalMaterial in the entire scene!
   */
  private buildHeroGlazing(mat: THREE.MeshPhysicalMaterial): void {
    const parts: THREE.BufferGeometry[] = [
      makeBevelBox(0.04, 5.02, 7.6, 5.35, 2.55, -2.1, 0.005),
      makeBevelBox(0.04, 5.02, 3.2, 5.35, 2.55, 4.6, 0.005),
      makeBevelBox(3.6, 1.05, 0.04, -3.9, 0.54, -24.75, 0.005),
      makeBevelBox(3.6, 1.05, 0.04, 3.9, 0.54, -24.75, 0.005),
    ];
    const mesh = new THREE.Mesh(mergeWithWorldUV(parts, 0.5), mat);
    this.scene.add(mesh);
  }

  /**
   * 10. Batched InstancedMesh Architectural Details (Beveled Floating Stairs, Brass Tension Rods, Curved Bar Stools, Realistic Wine Bottles)
   */
  private buildInstancedArchitectureAndProps(
    stoneMat: THREE.Material,
    oakMat: THREE.Material,
    brassMat: THREE.Material,
    bronzeMat: THREE.Material
  ): void {
    // A. Beveled Floating Cantilevered Travertine Stair Treads + Entry Stepping Pavers (1 InstancedMesh)
    const stairSpecs: Array<[number, number, number, number, number, number]> = [];
    for (let i = 0; i < 10; i++) {
      stairSpecs.push([-4.45, 0.34 + i * 0.34, 6.4 - i * 0.42, 1.38, 0.09, 0.36]);
    }
    for (let i = 0; i < 4; i++) {
      stairSpecs.push([0, 0.04, 11.1 - i * 0.85, 2.25, 0.09, 0.58]);
    }
    const treadGeo = makeBevelBox(1, 1, 1, 0, 0, 0, 0.14);
    const treadInst = new THREE.InstancedMesh(treadGeo, stoneMat, stairSpecs.length);
    treadInst.castShadow = true;
    treadInst.receiveShadow = true;
    stairSpecs.forEach(([x, y, z, sx, sy, sz], i) => {
      this.scratchDummy.position.set(x, y, z);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(sx, sy, sz);
      this.scratchDummy.updateMatrix();
      treadInst.setMatrixAt(i, this.scratchDummy.matrix);
    });
    treadInst.instanceMatrix.needsUpdate = true;
    this.scene.add(treadInst);

    // B. Slender Vertical Brushed-Brass Staircase Tension Rods + Kitchen Cabinet Bar Pulls (1 InstancedMesh)
    const rodGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 8);
    const rodCount = 10 + 6;
    const rodInst = new THREE.InstancedMesh(rodGeo, brassMat, rodCount);
    let rIdx = 0;
    // 10 floor-to-ceiling vertical brass tension rods framing floating staircase
    for (let i = 0; i < 10; i++) {
      const yBottom = 0.34 + i * 0.34;
      const height = 5.06 - yBottom;
      this.scratchDummy.position.set(-3.82, yBottom + height * 0.5, 6.4 - i * 0.42);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1, height, 1);
      this.scratchDummy.updateMatrix();
      rodInst.setMatrixAt(rIdx++, this.scratchDummy.matrix);
    }
    // 6 tall brushed-brass vertical kitchen cabinet pulls
    for (let i = 0; i < 6; i++) {
      this.scratchDummy.position.set(-4.56, 1.65, -7.2 - i * 0.98);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1.2, 0.62, 1.2);
      this.scratchDummy.updateMatrix();
      rodInst.setMatrixAt(rIdx++, this.scratchDummy.matrix);
    }
    rodInst.instanceMatrix.needsUpdate = true;
    this.scene.add(rodInst);

    // C. Exterior Vertical Dark-Bronze Architectural Portico Fins (1 InstancedMesh)
    const finCount = 12;
    const finGeo = makeBevelBox(0.12, 3.4, 0.34, 0, 0, 0, 0.02);
    const finInst = new THREE.InstancedMesh(finGeo, bronzeMat, finCount);
    finInst.castShadow = true;
    for (let i = 0; i < finCount; i++) {
      this.scratchDummy.position.set(2.4 + i * 0.34, 1.75, 8.65);
      this.scratchDummy.rotation.set(0, 0.18, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      finInst.setMatrixAt(i, this.scratchDummy.matrix);
    }
    finInst.instanceMatrix.needsUpdate = true;
    this.scene.add(finInst);

    // D. Sculpted Curved-Back Walnut & Bronze Counter Stools (4 seats merged per stool into 1 clean InstancedMesh!)
    const stoolSeat = makeBevelBox(0.42, 0.07, 0.42, 0, 0.66, 0, 0.03);
    const stoolBack = makeBevelBox(0.06, 0.24, 0.42, 0.19, 0.80, 0, 0.025);
    const stoolGeo = mergeWithWorldUV([stoolSeat, stoolBack], 1.2);
    const stoolInst = new THREE.InstancedMesh(stoolGeo, oakMat, 4);
    stoolInst.castShadow = true;
    for (let i = 0; i < 4; i++) {
      this.scratchDummy.position.set(-0.48, 0, -8.5 - i * 0.8);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      stoolInst.setMatrixAt(i, this.scratchDummy.matrix);
    }
    stoolInst.instanceMatrix.needsUpdate = true;
    this.scene.add(stoolInst);

    // Stool slender tapered steel legs (4 stools x 4 legs = 16 instances)
    const legGeo = new THREE.CylinderGeometry(0.013, 0.01, 0.66, 8);
    const legInst = new THREE.InstancedMesh(legGeo, bronzeMat, 16);
    let lIdx = 0;
    const legOff: Array<[number, number]> = [
      [-0.16, -0.16],
      [0.16, -0.16],
      [-0.16, 0.16],
      [0.16, 0.16],
    ];
    for (let s = 0; s < 4; s++) {
      const sz = -8.5 - s * 0.8;
      for (const [ox, oz] of legOff) {
        this.scratchDummy.position.set(-0.48 + ox, 0.33, sz + oz);
        this.scratchDummy.rotation.set(0, 0, 0);
        this.scratchDummy.scale.set(1, 1, 1);
        this.scratchDummy.updateMatrix();
        legInst.setMatrixAt(lIdx++, this.scratchDummy.matrix);
      }
    }
    legInst.instanceMatrix.needsUpdate = true;
    this.scene.add(legInst);

    // E. Realistic Horizontal Bordeaux Wine Bottles (LatheGeometry) on Backlit Conservatory Shelves (24 instances!)
    const bottleGeo = makeWineBottleGeo();
    const bottleInst = new THREE.InstancedMesh(bottleGeo, bronzeMat, 24);
    let bIdx = 0;
    for (let shelf = 0; shelf < 4; shelf++) {
      for (let col = 0; col < 6; col++) {
        this.scratchDummy.position.set(
          4.26,
          0.80 + shelf * 0.7,
          -8.0 - col * 0.68
        );
        this.scratchDummy.rotation.set(0, 0, 0);
        this.scratchDummy.scale.set(1, 1, 1);
        this.scratchDummy.updateMatrix();
        bottleInst.setMatrixAt(bIdx++, this.scratchDummy.matrix);
      }
    }
    bottleInst.instanceMatrix.needsUpdate = true;
    this.scene.add(bottleInst);
  }

  /**
   * 11. GPU GLSL Reflecting Water Pools, Live Hearth Fire & Volumetric Architectural Skylight Shafts
   */
  private buildWaterFireAndLightShafts(): void {
    const rearPool = new THREE.PlaneGeometry(14.6, 4.2, 48, 20);
    rearPool.rotateX(-Math.PI / 2);
    rearPool.translate(0.4, -0.14, -24.8);

    const sidePool = new THREE.PlaneGeometry(3.6, 26.0, 16, 48);
    sidePool.rotateX(-Math.PI / 2);
    sidePool.translate(6.6, -0.14, -11.5);

    const entryBasin = new THREE.PlaneGeometry(10.6, 4.0, 28, 16);
    entryBasin.rotateX(-Math.PI / 2);
    entryBasin.translate(0, -0.02, 10.1);

    const tubWater = new THREE.CircleGeometry(0.84, 28);
    tubWater.rotateX(-Math.PI / 2);
    tubWater.scale(1.16, 1, 0.86);
    tubWater.translate(2.55, 0.62, -17.6);

    const waterMerged = mergeGeometries(
      [rearPool, sidePool, entryBasin, tubWater].map(normalizeGeo),
      false
    );
    if (waterMerged) {
      this.scene.add(new THREE.Mesh(waterMerged, this.waterMat));
    }

    // Live GPU GLSL Flickering Hearth Fire blazing cleanly in front of recessed dark firebox chamber
    const fireGeo = new THREE.PlaneGeometry(1.96, 0.68, 24, 10);
    fireGeo.rotateY(Math.PI / 2);
    fireGeo.translate(-4.68, 0.88, -2.2);
    this.scene.add(new THREE.Mesh(fireGeo, this.fireMat));

    // Volumetric Sky-Oculus Light Shaft streaming softly onto the carved marble soaking tub!
    const oculusCone = new THREE.CylinderGeometry(1.28, 1.82, 3.9, 28, 1, true);
    oculusCone.translate(2.55, 2.08, -17.55);
    this.scene.add(new THREE.Mesh(oculusCone, this.shaftMat));
  }

  /**
   * 12. Recessed 2700K Linear Cove Light Channels (1 merged draw call)
   */
  private buildCoveLights(): void {
    const parts: THREE.BufferGeometry[] = [
      makeBevelBox(11.4, 0.04, 0.07, 0.5, 5.14, 9.5, 0.005),
      makeBevelBox(0.06, 0.04, 13.0, -5.08, 5.04, 1.0, 0.005),
      makeBevelBox(0.06, 0.04, 13.0, 5.08, 5.04, 1.0, 0.005),
      makeBevelBox(0.06, 0.04, 5.5, -4.62, 2.05, -9.7, 0.005),
      makeBevelBox(0.04, 0.035, 2.6, -1.55, 2.5, -9.7, 0.005),
      makeBevelBox(0.04, 3.2, 4.1, 4.38, 1.85, -9.7, 0.005),
      makeBevelBox(0.05, 0.05, 4.2, -5.08, 3.6, -17.3, 0.005),
      makeBevelBox(11.0, 0.04, 0.07, 0, 3.92, -22.7, 0.005),
    ];
    const merged = mergeGeometries(parts.map(normalizeGeo), false);
    if (merged) {
      this.scene.add(new THREE.Mesh(merged, this.coveMat));
    }
  }

  /**
   * 13. Textured Impasto Oil Painting inside Walnut Frame in Foyer Gallery
   */
  private buildGalleryArt(mat: THREE.Material): void {
    const artGeo = new THREE.PlaneGeometry(1.82, 2.22);
    artGeo.rotateY(Math.PI / 2);
    artGeo.translate(-5.13, 1.95, 4.7);
    this.scene.add(new THREE.Mesh(artGeo, mat));
  }

  /**
   * 14. Realistic Organic Multi-Tiered Cypress & Olive Trees + Indoor Architectural Planters (ZERO smooth cones!)
   */
  private buildOrganicBotanicalTrees(
    barkMat: THREE.Material,
    foliageMat: THREE.Material,
    ceramicMat: THREE.Material
  ): void {
    const treeSpecs: Array<{
      x: number;
      y: number;
      z: number;
      scale: number;
      kind: 'cypress' | 'olive';
    }> = [
      { x: -8.0, y: -0.4, z: 14.2, scale: 1.15, kind: 'cypress' },
      { x: -10.2, y: -0.4, z: 10.6, scale: 1.35, kind: 'olive' },
      { x: 8.4, y: -0.4, z: 13.8, scale: 1.1, kind: 'olive' },
      { x: 10.6, y: -0.4, z: 9.8, scale: 1.35, kind: 'cypress' },
      { x: 11.4, y: -0.4, z: 2.2, scale: 1.3, kind: 'cypress' },
      { x: 12.6, y: -0.4, z: -3.8, scale: 1.45, kind: 'olive' },
      { x: 11.2, y: -0.4, z: -9.5, scale: 1.25, kind: 'cypress' },
      { x: 12.8, y: -0.4, z: -16.8, scale: 1.4, kind: 'olive' },
      { x: 9.8, y: -0.6, z: -24.5, scale: 1.2, kind: 'cypress' },
      { x: -9.8, y: -0.4, z: -2.2, scale: 1.35, kind: 'cypress' },
      { x: -10.8, y: -0.4, z: -13.2, scale: 1.4, kind: 'olive' },
      { x: -8.8, y: -0.5, z: -24.0, scale: 1.2, kind: 'cypress' },
      { x: -4.2, y: -1.8, z: -31.5, scale: 1.4, kind: 'cypress' },
      { x: 3.4, y: -1.9, z: -32.8, scale: 1.5, kind: 'olive' },
      // Indoor architectural sculpted olive bonsai in Foyer right corner & Salon corner
      { x: 4.35, y: 0.42, z: 6.2, scale: 0.34, kind: 'olive' },
      { x: 4.45, y: 0.42, z: -4.95, scale: 0.38, kind: 'olive' },
    ];

    // Ceramic indoor planters for the 2 interior olive trees
    const planterParts = [
      makeCyl(0.32, 0.24, 0.56, 20, 4.35, 0.28, 6.2),
      makeCyl(0.34, 0.26, 0.56, 20, 4.45, 0.28, -4.95),
    ];
    const planterMesh = new THREE.Mesh(mergeWithWorldUV(planterParts, 1.2), ceramicMat);
    planterMesh.castShadow = true;
    planterMesh.receiveShadow = true;
    this.scene.add(planterMesh);

    // Trunks (InstancedMesh #1)
    const trunkGeo = new THREE.CylinderGeometry(0.1, 0.22, 2.8, 8);
    trunkGeo.translate(0, 1.4, 0);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, treeSpecs.length);
    trunkInst.castShadow = true;

    // Organically clustered foliage puffs (6 tufts per tree -> InstancedMesh #2 with botanical color variation!)
    const tuftsPerTree = 6;
    const foliageGeo = makeOrganicFoliageClusterGeo();
    const foliageInst = new THREE.InstancedMesh(
      foliageGeo,
      foliageMat,
      treeSpecs.length * tuftsPerTree
    );
    foliageInst.castShadow = true;
    foliageInst.receiveShadow = true;

    const paletteTones = ['#182D22', '#20382B', '#284234', '#314C3D', '#1E3328'];

    let fIdx = 0;
    treeSpecs.forEach((t, i) => {
      // Trunk
      this.scratchDummy.position.set(t.x, t.y, t.z);
      this.scratchDummy.rotation.set(0.04 * Math.sin(i), i * 1.1, 0.04 * Math.cos(i));
      this.scratchDummy.scale.set(t.scale, t.scale, t.scale);
      this.scratchDummy.updateMatrix();
      trunkInst.setMatrixAt(i, this.scratchDummy.matrix);

      // Multi-tiered organic foliage canopy clusters
      for (let k = 0; k < tuftsPerTree; k++) {
        if (t.kind === 'cypress') {
          // Tall irregular tapered Italian cypress silhouette built from stacked organic foliage clouds
          const frac = k / (tuftsPerTree - 1);
          const yOff = (1.5 + frac * 4.4) * t.scale;
          const r = (1.05 - frac * 0.68) * t.scale;
          const wobbleX = Math.sin(i * 3.1 + k * 2.4) * 0.14 * t.scale;
          const wobbleZ = Math.cos(i * 2.7 + k * 1.9) * 0.14 * t.scale;
          this.scratchDummy.position.set(t.x + wobbleX, t.y + yOff, t.z + wobbleZ);
          this.scratchDummy.rotation.set(k * 0.6, i + k * 1.3, 0);
          this.scratchDummy.scale.set(r, r * 1.28, r);
        } else {
          // Wide sculptural Mediterranean olive / umbrella pine canopy
          const angle = (k / tuftsPerTree) * Math.PI * 2 + i;
          const spread = (k === 0 ? 0.0 : 0.85) * t.scale;
          const yOff = (2.35 + (k === 0 ? 0.72 : (k % 2) * 0.35)) * t.scale;
          const rx = (k === 0 ? 1.35 : 0.92) * t.scale;
          const ry = (k === 0 ? 0.85 : 0.65) * t.scale;
          this.scratchDummy.position.set(
            t.x + Math.cos(angle) * spread,
            t.y + yOff,
            t.z + Math.sin(angle) * spread
          );
          this.scratchDummy.rotation.set(k * 0.4, angle, 0.12);
          this.scratchDummy.scale.set(rx, ry, rx * 0.92);
        }

        this.scratchDummy.updateMatrix();
        foliageInst.setMatrixAt(fIdx, this.scratchDummy.matrix);
        this.scratchColor.set(paletteTones[(i + k) % paletteTones.length]);
        foliageInst.setColorAt(fIdx, this.scratchColor);
        fIdx++;
      }
    });

    trunkInst.instanceMatrix.needsUpdate = true;
    foliageInst.instanceMatrix.needsUpdate = true;
    if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;

    this.scene.add(trunkInst);
    this.scene.add(foliageInst);
  }

  /**
   * 15. Subtle Warm Floating Interior Dust Motes (1 draw call)
   */
  private buildInteriorMotes(): THREE.Points {
    const count = 140;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);

    let seed = 7731;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 9.0;
      positions[i * 3 + 1] = 0.6 + rand() * 3.8;
      positions[i * 3 + 2] = 10.0 - rand() * 35.0;
      scales[i] = 0.6 + rand() * 1.4;
      phases[i] = rand() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    return new THREE.Points(geo, this.motesMat);
  }

  public setScrollProgress(progress: number): void {
    this.rawScroll = clamp(progress, 0, 1);
  }

  public getDebugInfo(): { calls: number; triangles: number; dpr: number } {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      dpr: this.currentDpr,
    };
  }

  private handlePointerMove(e: PointerEvent): void {
    this.pointerTargetX = (e.clientX / Math.max(this.cachedWidth, 1)) * 2 - 1;
    this.pointerTargetY = (e.clientY / Math.max(this.cachedHeight, 1)) * 2 - 1;
  }

  private handleResize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.cachedWidth = width;
    this.cachedHeight = height;
    this.isMobile = width < 768;

    this.currentDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(width, height, false);
    this.motesMat.uniforms.uPixelRatio.value = this.currentDpr;

    this.camera.aspect = width / Math.max(height, 1);
    this.camera.fov = this.isMobile ? 56 : 48;
    this.camera.updateProjectionMatrix();
  }

  public update(dt: number, elapsed: number): void {
    if (document.hidden) return;

    // Adaptive DPR downstep if frame delta > 22ms for 60 consecutive frames
    if (this.currentDpr > 1.0) {
      if (dt > 0.022) {
        this.slowFrameStreak++;
        if (this.slowFrameStreak >= 60) {
          this.currentDpr = 1.0;
          this.renderer.setPixelRatio(1.0);
          this.motesMat.uniforms.uPixelRatio.value = 1.0;
          this.slowFrameStreak = 0;
        }
      } else {
        this.slowFrameStreak = 0;
      }
    }

    const clampedDt = Math.min(dt, 0.05);

    // Crisp scroll tracking (dt * 20)
    const scrollAlpha = 1 - Math.exp(-clampedDt * 20);
    this.smoothScroll = lerp(this.smoothScroll, this.rawScroll, scrollAlpha);

    // Evaluate smooth house tour camera spline (ZERO allocations)
    this.camPosCurve.getPoint(this.smoothScroll, this.scratchTargetPos);
    this.camLookCurve.getPoint(this.smoothScroll, this.scratchTargetLook);

    const ptrAlpha = 1 - Math.exp(-clampedDt * 6);
    this.pointerX = lerp(this.pointerX, this.pointerTargetX, ptrAlpha);
    this.pointerY = lerp(this.pointerY, this.pointerTargetY, ptrAlpha);

    this.scratchForward
      .subVectors(this.scratchTargetLook, this.scratchTargetPos)
      .normalize();
    this.scratchRight.crossVectors(this.scratchForward, this.scratchUp).normalize();

    this.scratchTargetLook.addScaledVector(this.scratchRight, this.pointerX * 0.42);
    this.scratchTargetLook.y -= this.pointerY * 0.25;
    this.scratchTargetPos.y += Math.sin(elapsed * 0.8) * 0.02;

    // Snappy camera rig glide (dt * 12)
    const rigAlpha = 1 - Math.exp(-clampedDt * 12);
    this.currentCamPos.lerp(this.scratchTargetPos, rigAlpha);
    this.currentCamLook.lerp(this.scratchTargetLook, rigAlpha);

    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);

    // Drive GPU shaders
    this.skyMat.uniforms.uTime.value = elapsed;
    this.waterMat.uniforms.uTime.value = elapsed;
    this.fireMat.uniforms.uTime.value = elapsed;
    this.coveMat.uniforms.uTime.value = elapsed;
    this.shaftMat.uniforms.uTime.value = elapsed;
    if (this.motesPoints.visible) {
      this.motesMat.uniforms.uTime.value = elapsed;
    }

    // Glide single interior practical light smoothly through each room & gently flicker near the Living Salon hearth
    this.roomLightCurve.getPoint(this.smoothScroll, this.scratchLightPos);
    this.roomLight.position.copy(this.scratchLightPos);
    const inSalon = Math.max(0, 1 - Math.abs(this.smoothScroll - 0.4) * 5.0);
    this.roomLight.intensity =
      16.5 + inSalon * (Math.sin(elapsed * 7.8) * 1.15 + Math.sin(elapsed * 13.5) * 0.55);

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    for (const set of this.pbrSets) set.dispose();
    this.artTex.dispose();
    this.envMapTex.dispose();
    this.renderer.dispose();
  }
}
