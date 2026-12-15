import * as THREE from 'three/webgpu';
import { resolveDiscardAction } from '../core/legal';
import type { LegalPrompt, TableView } from '../core/types';
import { LAYOUT, TILE, buildTileSlots, handCenter, riverCenter, seatToWorld, wallSource, type TileSlot } from './layout';
import {
  createConsoleTexture,
  getTileFaceTexture,
  loadTileSvgArt,
  makeDiceTexture,
  makeFeltTexture,
  type ConsoleTexture,
} from './tileArt';

export interface TableSceneCallbacks {
  onTileClick: (code: string, isDrawn: boolean) => void;
  onBackend: (backend: 'WebGPU' | 'WebGL2') => void;
  onReady: () => void;
}

interface TileRecord {
  group: THREE.Group;
  body: THREE.Mesh;
  backBody: THREE.Mesh;
  face: THREE.Mesh;
  back: THREE.Mesh;
  active: boolean;
  key: string | null;
  code: string | null;
  kind: TileSlot['kind'];
  seat: number;
  isDrawn: boolean;
  pickable: boolean;
  playable: boolean;
  baseLift: number;
  lift: number;
  baseTargetPos: THREE.Vector3;
  baseTargetQuat: THREE.Quaternion;
  targetPos: THREE.Vector3;
  targetQuat: THREE.Quaternion;
  targetScale: number;
  startPos: THREE.Vector3;
  startQuat: THREE.Quaternion;
  startScale: number;
  tweenStart: number;
  tweenDuration: number;
}

interface PointerDownState {
  x: number;
  y: number;
  pointerId: number;
  moved: boolean;
  record: TileRecord | null;
}

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

function roundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(radius, w, h);
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);
  shape.closePath();
  return shape;
}

/** 生成顶部位于 y=0、向下延伸的圆角厚板。 */
function createRoundedSlabGeometry(
  width: number,
  height: number,
  thickness: number,
  radius: number,
  bevel = 0.03,
): THREE.BufferGeometry {
  const shape = roundedRectShape(width, height, radius);
  const innerDepth = Math.max(0.01, thickness - bevel * 2);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 5,
  });
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  geometry.translate(0, 0, -(box.min.z + box.max.z) / 2);
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  const rotated = geometry.boundingBox!;
  geometry.translate(0, -rotated.max.y, 0);
  geometry.computeVertexNormals();
  return geometry;
}

/** 生成半厚度的牌体薄片，用于前白后绿的双层牌结构。 */
function createTileSlabGeometry(thickness: number, bevel: number): { geometry: THREE.BufferGeometry; frontZ: number; backZ: number } {
  const shape = roundedRectShape(TILE.W, TILE.H, 0.09);
  const innerDepth = Math.max(0.01, thickness - bevel * 2);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  geometry.translate(0, 0, -(box.min.z + box.max.z) / 2);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const centered = geometry.boundingBox!;
  return { geometry, frontZ: centered.max.z, backZ: centered.min.z };
}

export class TableScene {
  private container: HTMLElement;
  private callbacks: TableSceneCallbacks;
  private renderer: THREE.WebGPURenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 140);
  private resizeObserver: ResizeObserver | null = null;
  private initialized = false;
  private disposed = false;

  private view: TableView | null = null;
  private prompt: LegalPrompt | null = null;
  private riichiMode = false;
  private lastRoundSerial = -1;
  private consoleTexture: ConsoleTexture | null = null;
  private consoleSig = '';
  private consoleGlow: THREE.MeshStandardNodeMaterial | null = null;
  private tileSvgCanvases = new Map<string, HTMLCanvasElement>();
  private tileFaceTextures = new Map<string, THREE.CanvasTexture>();
  private environmentRT: any = null;

  private tileFrontGeometry!: THREE.BufferGeometry;
  private tileBackGeometry!: THREE.BufferGeometry;
  private tileFaceGeometry!: THREE.PlaneGeometry;
  private tileFrontZ = 0;
  private tileBackZ = 0;
  private tileFrontMaterial!: THREE.MeshStandardNodeMaterial;
  private tileBackMaterial!: THREE.MeshStandardNodeMaterial;
  private faceMaterials = new Map<string, THREE.MeshBasicNodeMaterial>();
  private tilePool: TileRecord[] = [];
  private freeTiles: TileRecord[] = [];
  private activeRecords = new Map<string, TileRecord>();
  private pickables: THREE.Mesh[] = [];

  private hoverKey: string | null = null;
  private pointerDown: PointerDownState | null = null;
  private dragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  private cameraState = { theta: 0, phi: 0.78, zoom: 1 };
  private baseRadius = 26.5;

  private diceGroups: THREE.Group[] = [];
  private diceBasePositions: THREE.Vector3[] = [];
  private diceSpinStart = -Infinity;
  private riichiStickGroups: THREE.Group[] = [];
  private ownedTextures: THREE.Texture[] = [];
  private ownedGeometries: THREE.BufferGeometry[] = [];
  private ownedMaterials: THREE.Material[] = [];

  constructor(container: HTMLElement, callbacks: TableSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
  }

  async init(): Promise<void> {
    if (this.initialized || this.disposed) return;
    try {
      await this.createRenderer(false);
    } catch (firstError) {
      try {
        await this.createRenderer(true);
      } catch (secondError) {
        const message = secondError instanceof Error ? secondError.message : String(secondError ?? firstError);
        throw new Error(`无法初始化 3D 渲染器（WebGPU / WebGL2 均失败）：${message}`);
      }
    }
    if (this.disposed) return;
    await this.loadTileArt();
    if (this.disposed) return;
    this.setupScene();
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
    this.renderer!.setAnimationLoop(() => this.frame());
    this.initialized = true;
    this.applyState();
    this.callbacks.onReady();
  }

  private async loadTileArt(): Promise<void> {
    try {
      const art = await loadTileSvgArt();
      if (this.disposed) {
        for (const texture of art.textures.values()) texture.dispose();
        return;
      }
      this.tileSvgCanvases = art.canvases;
      this.tileFaceTextures = art.textures;
      for (const texture of art.textures.values()) this.trackTexture(texture);
    } catch (error) {
      console.warn('SVG 牌面加载失败，使用程序化回退牌面', error);
    }
  }

  private async createRenderer(forceWebGL: boolean): Promise<void> {
    if (this.renderer) {
      this.renderer.setAnimationLoop(null);
      try {
        this.renderer.dispose();
      } catch {
        // ignore
      }
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    const renderer = new THREE.WebGPURenderer({ antialias: true, alpha: false, forceWebGL });
    const width = Math.max(1, this.container.clientWidth || 800);
    const height = Math.max(1, this.container.clientHeight || 600);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.38;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'table3d-webgl-canvas';
    this.container.appendChild(renderer.domElement);
    try {
      await renderer.init();
    } catch (error) {
      try {
        renderer.dispose();
      } catch {
        // ignore
      }
      renderer.domElement.remove();
      throw error;
    }
    if (this.disposed) {
      try {
        renderer.dispose();
      } catch {
        // ignore
      }
      renderer.domElement.remove();
      return;
    }
    this.renderer = renderer;
    const isWebGPU = (renderer as any).backend?.isWebGPUBackend === true;
    this.callbacks.onBackend(isWebGPU ? 'WebGPU' : 'WebGL2');
  }

  setState(view: TableView, prompt: LegalPrompt | null, riichiMode: boolean): void {
    this.view = view;
    this.prompt = prompt;
    this.riichiMode = riichiMode;
    if (this.initialized && !this.disposed) this.applyState();
  }

  resetCamera(): void {
    this.cameraState = { theta: 0, phi: 0.78, zoom: 1 };
    this.updateCamera();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.initialized = false;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.unbindEvents();
    if (this.renderer) {
      this.renderer.setAnimationLoop(null);
      try {
        this.renderer.dispose();
      } catch {
        // ignore
      }
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    for (const geometry of this.ownedGeometries) geometry.dispose();
    for (const material of this.ownedMaterials) material.dispose();
    for (const texture of this.ownedTextures) texture.dispose();
    try {
      this.environmentRT?.dispose?.();
    } catch {
      // ignore
    }
    this.environmentRT = null;
    this.ownedGeometries = [];
    this.ownedMaterials = [];
    this.ownedTextures = [];
    this.activeRecords.clear();
    this.tilePool = [];
    this.freeTiles = [];
  }

  // ---------------------------------------------------------------------------
  // 场景搭建
  // ---------------------------------------------------------------------------

  private setupScene(): void {
    this.scene.background = new THREE.Color(0x050a08);
    this.scene.fog = new THREE.FogExp2(0x050a08, 0.014);
    this.camera.fov = 40;
    this.camera.near = 0.1;
    this.camera.far = 140;

    this.setupEnvironment();
    this.setupLights();
    this.setupTable();
    this.setupTiles();
    this.updateCamera();
  }

  /** 生成简单的程序化环境贴图，供金属牌体与桌面材质反射。 */
  private setupEnvironment(): void {
    if (!this.renderer || (this.renderer as any).isWebGPURenderer !== true) return;
    try {
      const envScene = new THREE.Scene();
      // 明亮环境是金属发亮的关键：金属没有漫反射，只反射环境。
      envScene.background = new THREE.Color(0x39463f);
      const panel = (
        color: number,
        intensity: number,
        width: number,
        height: number,
        position: [number, number, number],
        rotation: [number, number, number],
      ) => {
        const material = new THREE.MeshBasicNodeMaterial({
          color: new THREE.Color(color).multiplyScalar(intensity),
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
        mesh.position.set(position[0], position[1], position[2]);
        mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
        envScene.add(mesh);
      };
      panel(0xfffaf0, 6.5, 18, 18, [0, 10, 0], [Math.PI / 2, 0, 0]);
      panel(0xffd9ad, 3.6, 12, 7, [0, 4, 11], [0, Math.PI, 0]);
      panel(0x9fffe6, 4.0, 12, 7, [-11, 4, 0], [0, Math.PI / 2, 0]);
      panel(0xffb08a, 3.2, 12, 7, [11, 4, 0], [0, -Math.PI / 2, 0]);
      panel(0x86c9ae, 2.2, 16, 12, [0, 4, -11], [0, 0, 0]);
      panel(0x445d52, 1.2, 20, 20, [0, -6, 0], [-Math.PI / 2, 0, 0]);

      const pmrem = new THREE.PMREMGenerator(this.renderer as any);
      const target = pmrem.fromScene(envScene, 0.04);
      this.environmentRT = target;
      this.scene.environment = target.texture;
      this.scene.environmentIntensity = 1.65;
      pmrem.dispose();

      envScene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          const material = mesh.material;
          if (Array.isArray(material)) material.forEach((item) => item.dispose());
          else material.dispose();
        }
      });
    } catch (error) {
      console.warn('环境贴图生成失败，金属材质将只依赖直接光照', error);
    }
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x13221a, 1.15);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d6, 3.0);
    key.position.set(8, 20, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -12;
    key.shadow.camera.right = 12;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 60;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.target.position.set(0, 0, 0);
    this.scene.add(key);
    this.scene.add(key.target);

    const warm = new THREE.PointLight(0xffb46b, 46, 24, 2);
    warm.position.set(0, 7.5, 2.2);
    this.scene.add(warm);

    const cyan = new THREE.PointLight(0x4fd1c5, 34, 24, 2);
    cyan.position.set(-7.5, 5.2, -6.5);
    this.scene.add(cyan);

    const amber = new THREE.PointLight(0xff7a59, 24, 24, 2);
    amber.position.set(7.5, 4.6, 7.2);
    this.scene.add(amber);
  }

  private trackGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
    this.ownedGeometries.push(geometry);
    return geometry;
  }

  private trackMaterial<T extends THREE.Material>(material: T): T {
    this.ownedMaterials.push(material);
    return material;
  }

  private trackTexture<T extends THREE.Texture>(texture: T): T {
    this.ownedTextures.push(texture);
    return texture;
  }

  private setupTable(): void {
    const wood = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({ color: 0x3b2418, roughness: 0.42, metalness: 0.08 }),
    );
    const woodDark = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({ color: 0x24150f, roughness: 0.5, metalness: 0.05 }),
    );
    const consoleMat = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({ color: 0x11181b, roughness: 0.24, metalness: 0.78 }),
    );
    const gold = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({
        color: 0xd9ad5f,
        roughness: 0.28,
        metalness: 0.9,
        emissive: 0x6a4a18,
        emissiveIntensity: 0.45,
      }),
    );
    const glow = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({
        color: 0xffd27a,
        roughness: 0.3,
        metalness: 0.4,
        emissive: 0xffb347,
        emissiveIntensity: 1.1,
      }),
    );
    this.consoleGlow = glow;
    const cyanGlow = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({
        color: 0x9fffe6,
        roughness: 0.25,
        metalness: 0.3,
        emissive: 0x35d6b3,
        emissiveIntensity: 1.4,
      }),
    );
    const floorMat = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({ color: 0x050a08, roughness: 1.0, metalness: 0.0 }),
    );
    const feltTexture = this.trackTexture(makeFeltTexture());
    const feltMat = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({ map: feltTexture, roughness: 0.95, metalness: 0.0 }),
    );

    // 地面与环形氛围灯
    const floor = new THREE.Mesh(this.trackGeometry(new THREE.CircleGeometry(26, 64)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -3.62;
    this.scene.add(floor);

    const ring = new THREE.Mesh(this.trackGeometry(new THREE.TorusGeometry(10.8, 0.035, 8, 96)), cyanGlow);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -3.56;
    this.scene.add(ring);

    // 桌体
    const cabinet = new THREE.Mesh(this.trackGeometry(new THREE.BoxGeometry(18.2, 2.2, 18.2)), woodDark);
    cabinet.position.y = -1.65;
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    this.scene.add(cabinet);

    const pedestal = new THREE.Mesh(this.trackGeometry(new THREE.BoxGeometry(11.5, 0.86, 11.5)), woodDark);
    pedestal.position.y = -3.17;
    pedestal.castShadow = true;
    this.scene.add(pedestal);

    const top = new THREE.Mesh(
      this.trackGeometry(createRoundedSlabGeometry(18.8, 18.8, 0.55, 0.78, 0.035)),
      wood,
    );
    top.position.y = 0;
    top.receiveShadow = true;
    this.scene.add(top);

    const felt = new THREE.Mesh(this.trackGeometry(new THREE.PlaneGeometry(17.2, 17.2)), feltMat);
    felt.rotation.x = -Math.PI / 2;
    felt.position.y = 0.006;
    felt.receiveShadow = true;
    this.scene.add(felt);

    // 王牌区标记：座位 0 右端 7 墩下方铺一条金色细带，与活牌山明显区分。
    const deadCount = LAYOUT.wallDeadStacks;
    const deadCenterX =
      (LAYOUT.wallDeadStackStart + (deadCount - 1) / 2 - (LAYOUT.wallStacks - 1) / 2) * LAYOUT.wallGap;
    const deadMarkerGeo = this.trackGeometry(
      new THREE.PlaneGeometry(deadCount * LAYOUT.wallGap + 0.12, TILE.T + 0.28),
    );
    const deadMarker = new THREE.Mesh(deadMarkerGeo, gold);
    deadMarker.rotation.x = -Math.PI / 2;
    const markerPos = seatToWorld(0, deadCenterX, 0.009, LAYOUT.wallDist);
    deadMarker.position.set(markerPos[0], markerPos[1], markerPos[2]);
    this.scene.add(deadMarker);

    // 四边桌框
    const railLong = this.trackGeometry(createRoundedSlabGeometry(18.8, 0.8, 0.42, 0.35, 0.03));
    const railShort = this.trackGeometry(createRoundedSlabGeometry(0.8, 17.2, 0.42, 0.35, 0.03));
    for (const z of [-9.0, 9.0]) {
      const rail = new THREE.Mesh(railLong, wood);
      rail.position.set(0, 0.42, z);
      rail.castShadow = true;
      rail.receiveShadow = true;
      this.scene.add(rail);
    }
    for (const x of [-9.0, 9.0]) {
      const rail = new THREE.Mesh(railShort, wood);
      rail.position.set(x, 0.42, 0);
      rail.castShadow = true;
      rail.receiveShadow = true;
      this.scene.add(rail);
    }

    // 金色内嵌线
    const trimH = this.trackGeometry(new THREE.BoxGeometry(17.25, 0.025, 0.035));
    const trimV = this.trackGeometry(new THREE.BoxGeometry(0.035, 0.025, 17.25));
    for (const z of [-8.62, 8.62]) {
      const trim = new THREE.Mesh(trimH, gold);
      trim.position.set(0, 0.434, z);
      this.scene.add(trim);
    }
    for (const x of [-8.62, 8.62]) {
      const trim = new THREE.Mesh(trimV, gold);
      trim.position.set(x, 0.434, 0);
      this.scene.add(trim);
    }
    for (const x of [-9.08, 9.08]) {
      for (const z of [-9.08, 9.08]) {
        const cap = new THREE.Mesh(this.trackGeometry(new THREE.BoxGeometry(0.42, 0.045, 0.42)), glow);
        cap.position.set(x, 0.45, z);
        this.scene.add(cap);
      }
    }

    // 中央自动麻将机控制台
    const consoleBody = new THREE.Mesh(
      this.trackGeometry(createRoundedSlabGeometry(3.2, 3.2, 0.24, 0.25, 0.025)),
      consoleMat,
    );
    consoleBody.position.y = 0.26;
    consoleBody.castShadow = true;
    consoleBody.receiveShadow = true;
    this.scene.add(consoleBody);

    const consoleTexture = createConsoleTexture(this.tileSvgCanvases);
    this.consoleTexture = consoleTexture;
    this.trackTexture(consoleTexture.texture);
    const displayMat = this.trackMaterial(
      new THREE.MeshBasicNodeMaterial({ map: consoleTexture.texture }),
    );
    displayMat.toneMapped = false;
    const display = new THREE.Mesh(this.trackGeometry(new THREE.PlaneGeometry(2.5, 2.5)), displayMat);
    display.rotation.x = -Math.PI / 2;
    display.position.y = 0.267;
    this.scene.add(display);

    // 控制台发光边框
    const edgeH = this.trackGeometry(new THREE.BoxGeometry(3.1, 0.018, 0.032));
    const edgeV = this.trackGeometry(new THREE.BoxGeometry(0.032, 0.018, 3.1));
    for (const z of [-1.54, 1.54]) {
      const edge = new THREE.Mesh(edgeH, glow);
      edge.position.set(0, 0.272, z);
      this.scene.add(edge);
    }
    for (const x of [-1.54, 1.54]) {
      const edge = new THREE.Mesh(edgeV, glow);
      edge.position.set(x, 0.272, 0);
      this.scene.add(edge);
    }

    // 四角指示灯
    const lampGeo = this.trackGeometry(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 16));
    for (const x of [-1.35, 1.35]) {
      for (const z of [-1.35, 1.35]) {
        const lamp = new THREE.Mesh(lampGeo, cyanGlow);
        lamp.position.set(x, 0.282, z);
        this.scene.add(lamp);
      }
    }

    // 骰子
    const diceTexture = this.trackTexture(makeDiceTexture());
    const diceMat = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({ map: diceTexture, roughness: 0.5, metalness: 0.02 }),
    );
    const diceGeo = this.trackGeometry(new THREE.BoxGeometry(0.26, 0.26, 0.26));
    const dicePositions = [
      new THREE.Vector3(0.94, 0.4, 1.02),
      new THREE.Vector3(0.62, 0.4, 1.16),
    ];
    dicePositions.forEach((pos, index) => {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(diceGeo, diceMat);
      mesh.castShadow = true;
      group.add(mesh);
      group.position.copy(pos);
      group.rotation.set(0.12 * index, 0.3 * index, 0);
      this.scene.add(group);
      this.diceGroups.push(group);
      this.diceBasePositions.push(pos.clone());
    });

    // 供托立直棒
    const stickGeo = this.trackGeometry(new THREE.BoxGeometry(0.46, 0.07, 0.13));
    const dotGeo = this.trackGeometry(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 12));
    const stickWhite = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({
        color: 0xf7f2e8,
        roughness: 0.35,
        metalness: 0.05,
        emissive: 0xffffff,
        emissiveIntensity: 0.08,
      }),
    );
    const stickRed = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({
        color: 0xc62828,
        roughness: 0.35,
        metalness: 0.1,
        emissive: 0xc62828,
        emissiveIntensity: 0.45,
      }),
    );
    for (let i = 0; i < 8; i++) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(stickGeo, stickWhite);
      body.castShadow = true;
      group.add(body);
      const dot = new THREE.Mesh(dotGeo, stickRed);
      dot.position.y = 0.041;
      group.add(dot);
      group.position.set(-1.12 + (i % 4) * 0.56, 0.305, 1.28 + Math.floor(i / 4) * 0.16);
      group.visible = false;
      this.scene.add(group);
      this.riichiStickGroups.push(group);
    }
  }

  private setupTiles(): void {
    // 实体日麻牌是两层粘合：正面象牙白/银白，背面纯绿；侧面因此半白半绿。
    const slabT = TILE.T / 2;
    const bevel = 0.022;
    const frontSlab = createTileSlabGeometry(slabT, bevel);
    frontSlab.geometry.translate(0, 0, slabT / 2);
    const backSlab = createTileSlabGeometry(slabT, bevel);
    backSlab.geometry.translate(0, 0, -slabT / 2);
    this.tileFrontGeometry = this.trackGeometry(frontSlab.geometry);
    this.tileBackGeometry = this.trackGeometry(backSlab.geometry);
    this.tileFrontZ = slabT;
    this.tileBackZ = -slabT;
    this.tileFaceGeometry = this.trackGeometry(new THREE.PlaneGeometry(TILE.W - 0.06, TILE.H - 0.06));
    // 正面：明亮银白金属，靠强环境贴图提亮，避免深灰。
    this.tileFrontMaterial = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({
        color: 0xf7f9fb,
        roughness: 0.22,
        metalness: 0.68,
        envMapIntensity: 1.6,
        emissive: 0x1a2026,
        emissiveIntensity: 0.22,
      }),
    );
    // 背面：纯绿色，保留轻微金属光泽但不发灰。
    this.tileBackMaterial = this.trackMaterial(
      new THREE.MeshStandardNodeMaterial({
        color: 0x0f9b63,
        roughness: 0.32,
        metalness: 0.42,
        envMapIntensity: 1.2,
        emissive: 0x083a23,
        emissiveIntensity: 0.3,
      }),
    );
  }

  private getFaceMaterial(code: string): THREE.MeshBasicNodeMaterial {
    const cached = this.faceMaterials.get(code);
    if (cached) return cached;
    const svgTexture = this.tileFaceTextures.get(code);
    // SVG 牌面纹理随场景加载/销毁；回退纹理是模块级缓存、跨场景复用。
    const texture = svgTexture ?? getTileFaceTexture(code);
    const material = this.trackMaterial(
      new THREE.MeshBasicNodeMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
      }),
    );
    material.toneMapped = false;
    this.faceMaterials.set(code, material);
    return material;
  }

  private createTileRecord(): TileRecord {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.tileFrontGeometry, this.tileFrontMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    const backBody = new THREE.Mesh(this.tileBackGeometry, this.tileBackMaterial);
    backBody.castShadow = true;
    backBody.receiveShadow = true;
    const face = new THREE.Mesh(this.tileFaceGeometry, this.tileFrontMaterial);
    face.position.z = this.tileFrontZ + 0.003;
    face.visible = false;
    const back = new THREE.Mesh(this.tileFaceGeometry, this.tileBackMaterial);
    back.position.z = this.tileBackZ - 0.003;
    back.rotation.y = Math.PI;
    group.add(body, backBody, face, back);
    body.userData.record = null;
    backBody.userData.record = null;
    group.visible = false;
    this.scene.add(group);

    const record: TileRecord = {
      group,
      body,
      backBody,
      face,
      back,
      active: false,
      key: null,
      code: null,
      kind: 'wall',
      seat: 0,
      isDrawn: false,
      pickable: false,
      playable: false,
      baseLift: 0,
      lift: 0,
      baseTargetPos: new THREE.Vector3(),
      baseTargetQuat: new THREE.Quaternion(),
      targetPos: new THREE.Vector3(),
      targetQuat: new THREE.Quaternion(),
      targetScale: 1,
      startPos: new THREE.Vector3(),
      startQuat: new THREE.Quaternion(),
      startScale: 1,
      tweenStart: 0,
      tweenDuration: 0,
    };
    return record;
  }

  private acquireTile(): TileRecord {
    const record = this.freeTiles.pop() ?? this.createTileRecord();
    if (!this.tilePool.includes(record)) this.tilePool.push(record);
    record.active = true;
    record.group.visible = true;
    record.body.userData.record = record;
    record.backBody.userData.record = record;
    record.face.userData.record = record;
    return record;
  }

  private releaseTile(record: TileRecord): void {
    record.active = false;
    record.group.visible = false;
    record.key = null;
    record.code = null;
    record.playable = false;
    record.pickable = false;
    record.body.userData.record = null;
    record.backBody.userData.record = null;
    record.face.userData.record = null;
    this.freeTiles.push(record);
  }

  // ---------------------------------------------------------------------------
  // 状态同步与动画
  // ---------------------------------------------------------------------------

  private applyState(): void {
    const view = this.view;
    if (!view || !this.initialized || this.disposed) return;
    const now = performance.now();

    const newRound = view.roundSerial !== this.lastRoundSerial;
    this.lastRoundSerial = view.roundSerial;
    if (newRound) {
      for (const record of this.activeRecords.values()) this.releaseTile(record);
      this.activeRecords.clear();
      this.pickables = [];
      this.hoverKey = null;
      this.diceSpinStart = now;
      this.container.style.cursor = 'grab';
    }

    const sig = [
      view.roundLabel,
      view.honba,
      view.riichiSticks,
      view.remainingTiles,
      view.doraIndicators.join(','),
    ].join('|');
    if (sig !== this.consoleSig) {
      this.consoleSig = sig;
      this.consoleTexture?.draw(view);
    }
    this.updateRiichiSticks(view.riichiSticks);

    const slots = buildTileSlots(view);
    const nextRecords = new Map<string, TileRecord>();

    for (const slot of slots) {
      let record = this.activeRecords.get(slot.key);
      const isNew = !record;
      if (!record) record = this.acquireTile();

      record.key = slot.key;
      record.kind = slot.kind;
      record.seat = slot.seat;
      record.isDrawn = !!slot.isDrawn;
      record.pickable = !!slot.pickable;
      this.setRecordCode(record, slot.code);

      const playable =
        slot.pickable && slot.code
          ? resolveDiscardAction(this.prompt, this.riichiMode, slot.code, !!slot.isDrawn) !== null
          : false;
      const baseLift = playable ? (this.riichiMode ? 0.1 : 0.035) : 0;
      const lift = baseLift + (slot.key === this.hoverKey && playable ? 0.2 : 0);

      const basePos = new THREE.Vector3(slot.position[0], slot.position[1], slot.position[2]);
      const baseQuat = slot.quaternion.clone();
      const targetPos = basePos.clone();
      targetPos.y += lift;

      record.playable = playable;
      record.baseLift = baseLift;
      record.lift = lift;
      record.baseTargetPos.copy(basePos);
      record.baseTargetQuat.copy(baseQuat);
      record.targetPos.copy(targetPos);
      record.targetQuat.copy(baseQuat);
      record.targetScale = 1;

      if (isNew) {
        this.startNewRecord(record, slot, now, newRound);
      } else {
        const targetChanged =
          record.group.visible &&
          (record.targetPos.distanceToSquared(targetPos) > 1e-8 ||
            Math.abs(record.targetQuat.dot(baseQuat)) < 0.999999);
        if (targetChanged || !record.group.visible) {
          this.retarget(record, now, 0.22);
        }
      }
      record.group.visible = true;
      nextRecords.set(slot.key, record);
    }

    for (const [key, record] of this.activeRecords) {
      if (!nextRecords.has(key)) this.releaseTile(record);
    }
    this.activeRecords = nextRecords;

    // 重建可拾取列表
    this.pickables = [];
    for (const record of this.activeRecords.values()) {
      if (record.pickable) {
        record.body.userData.record = record;
        record.face.userData.record = record;
        this.pickables.push(record.body, record.face);
      } else {
        record.body.userData.record = null;
        record.face.userData.record = null;
      }
    }

    const hovered = this.hoverKey ? this.activeRecords.get(this.hoverKey) : null;
    if (!hovered || !hovered.playable) this.hoverKey = null;
    if (!this.dragging) {
      this.container.style.cursor = this.hoverKey ? 'pointer' : 'grab';
    }
  }

  private setRecordCode(record: TileRecord, code: string | null): void {
    if (code) {
      record.face.material = this.getFaceMaterial(code);
      record.face.visible = true;
      record.code = code;
    } else {
      record.face.visible = false;
      record.code = null;
    }
  }

  private startNewRecord(record: TileRecord, slot: TileSlot, now: number, newRound: boolean): void {
    let startPos: [number, number, number];
    let startQuat: THREE.Quaternion;
    let startScale = 1;
    let delay = 0;
    let duration = 0.28;

    if (slot.kind === 'wall') {
      startPos = slot.position;
      startQuat = slot.quaternion.clone();
      startScale = newRound ? 0.01 : 1;
      delay = newRound ? Math.min(0.18, (slot.order ?? 0) * 0.0015) : 0;
      duration = 0.24;
    } else if (slot.kind === 'river') {
      const source = handCenter(slot.seat);
      startPos = source.position;
      startQuat = source.quaternion;
      duration = 0.26;
    } else if (slot.kind === 'meld') {
      const source = riverCenter(slot.seat);
      startPos = source.position;
      startQuat = source.quaternion;
      delay = 0.04;
      duration = 0.28;
    } else {
      const source = wallSource(slot.seat, slot.order ?? 0);
      startPos = source.position;
      startQuat = source.quaternion;
      delay = newRound ? 0.1 + slot.seat * 0.04 + (slot.order ?? 0) * 0.01 : 0;
      duration = newRound ? 0.32 : 0.28;
    }

    record.group.position.set(startPos[0], startPos[1], startPos[2]);
    record.group.quaternion.copy(startQuat);
    record.group.scale.setScalar(startScale);
    record.startPos.copy(record.group.position);
    record.startQuat.copy(record.group.quaternion);
    record.startScale = startScale;
    record.tweenStart = now + delay;
    record.tweenDuration = duration;
  }

  private retarget(record: TileRecord, now: number, duration: number): void {
    record.startPos.copy(record.group.position);
    record.startQuat.copy(record.group.quaternion);
    record.startScale = record.group.scale.x;
    record.tweenStart = now;
    record.tweenDuration = duration;
  }

  private retargetLift(record: TileRecord, now: number): void {
    if (!record.active) return;
    const lift = record.baseLift + (this.hoverKey === record.key && record.playable ? 0.2 : 0);
    if (Math.abs(lift - record.lift) < 1e-6) return;
    record.lift = lift;
    record.targetPos.copy(record.baseTargetPos);
    record.targetPos.y += lift;
    record.targetQuat.copy(record.baseTargetQuat);
    record.targetScale = 1;
    this.retarget(record, now, 0.12);
  }

  private setHover(key: string | null, now: number): void {
    if (key === this.hoverKey) return;
    const previous = this.hoverKey ? this.activeRecords.get(this.hoverKey) : null;
    this.hoverKey = key;
    if (previous) this.retargetLift(previous, now);
    const next = key ? this.activeRecords.get(key) : null;
    if (next) this.retargetLift(next, now);
    if (!this.dragging) {
      this.container.style.cursor = next && next.playable ? 'pointer' : 'grab';
    }
  }

  private updateRiichiSticks(count: number): void {
    const visibleCount = Math.min(this.riichiStickGroups.length, Math.max(0, count));
    this.riichiStickGroups.forEach((group, index) => {
      group.visible = index < visibleCount;
    });
  }

  private updateDice(now: number): void {
    const elapsed = (now - this.diceSpinStart) / 950;
    this.diceGroups.forEach((group, index) => {
      const base = this.diceBasePositions[index];
      if (elapsed >= 0 && elapsed < 1) {
        const eased = easeOutCubic(elapsed);
        const bounce = Math.sin(Math.min(1, elapsed) * Math.PI) * 0.85;
        group.position.set(base.x, base.y + bounce * (index === 0 ? 1 : 0.82), base.z);
        group.rotation.set(
          (1 - eased) * (8 + index * 2),
          (1 - eased) * (11 + index * 3),
          (1 - eased) * (6 + index),
        );
      } else if (elapsed >= 1) {
        group.position.copy(base);
        group.rotation.set(0.12 * index, 0.3 * index, 0);
      }
    });
  }

  private updateConsoleGlow(now: number): void {
    if (this.consoleGlow) {
      this.consoleGlow.emissiveIntensity = 1.05 + 0.22 * Math.sin(now * 0.0018);
    }
  }

  private frame(): void {
    if (!this.renderer || !this.initialized || this.disposed) return;
    const now = performance.now();

    for (const record of this.activeRecords.values()) {
      if (!record.active) continue;
      const raw = record.tweenDuration <= 0 ? 1 : (now - record.tweenStart) / record.tweenDuration;
      const t = clamp(raw, 0, 1);
      const eased = easeOutCubic(t);
      record.group.position.lerpVectors(record.startPos, record.targetPos, eased);
      record.group.quaternion.copy(record.startQuat).slerp(record.targetQuat, eased);
      const scale = record.startScale + (record.targetScale - record.startScale) * eased;
      record.group.scale.setScalar(scale);
    }

    this.updateDice(now);
    this.updateConsoleGlow(now);
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
  }

  // ---------------------------------------------------------------------------
  // 相机与交互
  // ---------------------------------------------------------------------------

  private updateCamera(): void {
    const aspect = this.camera.aspect || 1;
    const fit = Math.max(1, 1.18 / aspect);
    const radius = this.baseRadius * fit * this.cameraState.zoom;
    const sinPhi = Math.sin(this.cameraState.phi);
    const target = new THREE.Vector3(0, 0, 0.3);
    this.camera.position.set(
      target.x + radius * sinPhi * Math.sin(this.cameraState.theta),
      target.y + radius * Math.cos(this.cameraState.phi),
      target.z + radius * sinPhi * Math.cos(this.cameraState.theta),
    );
    this.camera.lookAt(target);
  }

  private resize(): void {
    if (!this.renderer) return;
    const width = Math.max(1, this.container.clientWidth || 800);
    const height = Math.max(1, this.container.clientHeight || 600);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.updateCamera();
  }

  private bindEvents(): void {
    const canvas = this.renderer?.domElement;
    if (!canvas) return;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('pointercancel', this.handlePointerUp);
    canvas.addEventListener('pointerleave', this.handlePointerLeave);
    canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    canvas.addEventListener('dblclick', this.handleDoubleClick);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  private unbindEvents(): void {
    const canvas = this.renderer?.domElement;
    if (!canvas) return;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('pointercancel', this.handlePointerUp);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    canvas.removeEventListener('wheel', this.handleWheel);
    canvas.removeEventListener('dblclick', this.handleDoubleClick);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
  }

  private updatePointerNdc(event: PointerEvent | MouseEvent): void {
    const canvas = this.renderer?.domElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickRecord(event: PointerEvent | MouseEvent): TileRecord | null {
    if (!this.renderer || this.pickables.length === 0) return null;
    this.updatePointerNdc(event);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (hits.length === 0) return null;
    const record = hits[0].object.userData.record as TileRecord | undefined;
    if (!record || !record.active) return null;
    return record;
  }

  private handlePointerDown = (event: PointerEvent): void => {
    if (!this.renderer || event.button !== 0) return;
    const record = this.pickRecord(event);
    this.pointerDown = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
      moved: false,
      record,
    };
    this.dragging = false;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
    try {
      this.renderer.domElement.setPointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    this.container.style.cursor = 'grabbing';
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (!this.renderer) return;
    const now = performance.now();
    const down = this.pointerDown;
    if (down) {
      const dx = event.clientX - down.x;
      const dy = event.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) > 4) {
        down.moved = true;
        this.dragging = true;
        this.lastPointerX = event.clientX;
        this.lastPointerY = event.clientY;
        this.setHover(null, now);
      }
      if (this.dragging) {
        const moveX = event.clientX - this.lastPointerX;
        const moveY = event.clientY - this.lastPointerY;
        this.lastPointerX = event.clientX;
        this.lastPointerY = event.clientY;
        this.cameraState.theta = clamp(this.cameraState.theta - moveX * 0.006, -0.92, 0.92);
        this.cameraState.phi = clamp(this.cameraState.phi - moveY * 0.005, 0.36, 1.12);
        this.container.style.cursor = 'grabbing';
        return;
      }
    }
    const record = this.pickRecord(event);
    const playable = record && record.playable && record.key ? record : null;
    this.setHover(playable?.key ?? null, now);
    if (!this.dragging) this.container.style.cursor = playable ? 'pointer' : 'grab';
  };

  private handlePointerUp = (event: PointerEvent): void => {
    const down = this.pointerDown;
    this.pointerDown = null;
    const wasDragging = this.dragging;
    this.dragging = false;
    if (this.renderer) {
      try {
        this.renderer.domElement.releasePointerCapture(event.pointerId);
      } catch {
        // ignore
      }
    }
    if (down && !down.moved && !wasDragging && down.record) {
      const current = down.record.key ? this.activeRecords.get(down.record.key) : null;
      if (current === down.record && current.playable && current.code) {
        this.callbacks.onTileClick(current.code, current.isDrawn);
      }
    }
    const record = this.pickRecord(event);
    const playable = record && record.playable && record.key ? record : null;
    this.setHover(playable?.key ?? null, performance.now());
    if (!wasDragging) this.container.style.cursor = playable ? 'pointer' : 'grab';
  };

  private handlePointerLeave = (): void => {
    if (!this.pointerDown) {
      this.setHover(null, performance.now());
      this.container.style.cursor = 'grab';
    }
  };

  private handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.cameraState.zoom = clamp(this.cameraState.zoom * Math.exp(event.deltaY * 0.001), 0.62, 1.5);
    this.updateCamera();
  };

  private handleDoubleClick = (): void => {
    this.resetCamera();
  };

  private handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };
}
