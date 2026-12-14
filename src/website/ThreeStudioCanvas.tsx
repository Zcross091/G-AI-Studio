import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type StudioNodeId = 'overview' | 'workbench' | 'pools' | 'mcp' | 'security';

export interface StudioNodeSpec {
  id: StudioNodeId;
  label: string;
  eyebrow: string;
  summary: string;
  cameraPos: [number, number, number];
  targetPos: [number, number, number];
}

export const STUDIO_NODES: StudioNodeSpec[] = [
  {
    id: 'overview',
    label: 'Overview',
    eyebrow: 'Native Tauri v2 Architecture',
    summary:
      'Zero-backend Windows desktop studio uniting embedded Google quota pools, Gemini & FreeLLMAPI SSE streaming, and local game-engine MCP bridges.',
    cameraPos: [0, 3.8, 8.8],
    targetPos: [0, 0.75, 0],
  },
  {
    id: 'workbench',
    label: 'API Workbench',
    eyebrow: 'Rust HTTPS & FreeLLMAPI SSE Client',
    summary:
      'Streams Gemini 4 models or any FreeLLMAPI OpenAI-compatible gateway with auto failover, reasoning traces, and per-session system instructions.',
    cameraPos: [-4.6, 2.5, 4.4],
    targetPos: [-2.6, 0.85, 1.4],
  },
  {
    id: 'pools',
    label: 'Quota Pools',
    eyebrow: 'Embedded Edge WebView2',
    summary:
      'Mounts AI Studio and Gemini Pro App side by side inside the desktop window with one-click brief handoff and shared cookie persistence.',
    cameraPos: [4.6, 2.5, 4.4],
    targetPos: [2.6, 0.85, 1.4],
  },
  {
    id: 'mcp',
    label: 'Engine MCP',
    eyebrow: 'Roblox · Godot 4 · Unity · Unreal',
    summary:
      'Connects Gemini directly to live scene hierarchies and custom stdio or HTTP MCP servers with exportable companion bridge scripts.',
    cameraPos: [4.5, 2.9, -4.4],
    targetPos: [2.5, 0.85, -1.6],
  },
  {
    id: 'security',
    label: 'Safety Gate',
    eyebrow: 'Keyring Vault & Edit Approval',
    summary:
      'Stores keys in Windows Credential Manager and auto-runs read tools while gating scene edits behind Allow Once, Always Allow, or Deny.',
    cameraPos: [-4.5, 2.9, -4.4],
    targetPos: [-2.5, 0.85, -1.6],
  },
];

interface ThreeStudioCanvasProps {
  activeNode: StudioNodeId;
  explodeAmount: number;
  onSelectNode: (id: StudioNodeId) => void;
}

// Pre-allocated scratch math helpers (zero per-frame GC allocations)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createFloorGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0B0D11';
  ctx.fillRect(0, 0, size, size);

  const half = size / 2;
  ctx.strokeStyle = 'rgba(79, 139, 255, 0.14)';
  ctx.lineWidth = 1.5;
  for (let r = 90; r <= 480; r += 95) {
    ctx.beginPath();
    ctx.arc(half, half, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(35, 40, 52, 0.55)';
  ctx.lineWidth = 1;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const grad = ctx.createRadialGradient(half, half, 40, half, half, half);
  grad.addColorStop(0, 'rgba(11, 13, 17, 0)');
  grad.addColorStop(0.7, 'rgba(11, 13, 17, 0.35)');
  grad.addColorStop(1, 'rgba(11, 13, 17, 1)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 12, half, half, half);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDisplayTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0D1119';
  ctx.fillRect(0, 0, 512, 320);

  // Subtle top bar & waveform stream lines
  ctx.fillStyle = '#181E2B';
  ctx.fillRect(0, 0, 512, 40);
  ctx.fillStyle = '#4F8BFF';
  ctx.fillRect(24, 15, 72, 10);
  ctx.fillStyle = '#2B3548';
  ctx.fillRect(112, 15, 56, 10);

  const bars = [260, 340, 220, 390, 290, 310];
  bars.forEach((w, idx) => {
    ctx.fillStyle = idx === 0 ? '#4F8BFF' : idx % 2 === 0 ? '#27344D' : '#1E2738';
    ctx.fillRect(28, 72 + idx * 34, w, 14);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeHexShape(radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

export const ThreeStudioCanvas: React.FC<ThreeStudioCanvasProps> = ({
  activeNode,
  explodeAmount,
  onSelectNode,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const activeNodeRef = useRef<StudioNodeId>(activeNode);
  const explodeRef = useRef<number>(explodeAmount);
  const onSelectRef = useRef(onSelectNode);
  const cameraTransitionRef = useRef<{
    active: boolean;
    camTarget: THREE.Vector3;
    lookTarget: THREE.Vector3;
  }>({
    active: false,
    camTarget: new THREE.Vector3(0, 3.8, 8.8),
    lookTarget: new THREE.Vector3(0, 0.75, 0),
  });
  const baseDistanceRef = useRef<number>(
    new THREE.Vector3(0, 3.8, 8.8).distanceTo(new THREE.Vector3(0, 0.75, 0)),
  );
  const wheelOffsetRef = useRef<number>(0);

  const [webglUnavailable, setWebglUnavailable] = useState(false);

  onSelectRef.current = onSelectNode;
  explodeRef.current = explodeAmount;

  useEffect(() => {
    activeNodeRef.current = activeNode;
    const spec = STUDIO_NODES.find((n) => n.id === activeNode) ?? STUDIO_NODES[0];
    cameraTransitionRef.current.camTarget.set(...spec.cameraPos);
    cameraTransitionRef.current.lookTarget.set(...spec.targetPos);
    baseDistanceRef.current = cameraTransitionRef.current.camTarget.distanceTo(
      cameraTransitionRef.current.lookTarget,
    );
    wheelOffsetRef.current = 0;
    cameraTransitionRef.current.active = true;
  }, [activeNode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    const isSoftwareGl = detectSoftwareWebGL();
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const handleContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0d11);
    scene.fog = new THREE.FogExp2(0x0b0d11, 0.036);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0, 3.8, 8.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.75, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.minDistance = 4.2;
    controls.maxDistance = 14.5;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = Math.PI * 0.47;
    // Allow vertical touch/trackpad page scrolling alongside 3D orbit dragging
    renderer.domElement.style.touchAction = 'pan-y';

    const cancelTransition = () => {
      cameraTransitionRef.current.active = false;
    };
    controls.addEventListener('start', cancelTransition);

    // 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xa3c4ff, 0x0d1017, 0.8);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.2);
    keyLight.position.set(5.5, 9.5, 6.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x4f8bff, 1.45);
    rimLight.position.set(-6, 5, -7);
    scene.add(rimLight);

    // Shared procedural textures & materials
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const gridTexture = createFloorGridTexture(maxAniso);
    const contactShadowTexture = createContactShadowTexture();
    const displayTexture = createDisplayTexture(maxAniso);

    const disposables: Array<{ dispose: () => void }> = [
      envTex,
      gridTexture,
      contactShadowTexture,
      displayTexture,
    ];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposables.push(m);
      return m;
    };

    const matObsidian = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x131720,
        roughness: 0.72,
        metalness: 0.25,
      }),
    );
    const matSlateDark = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1c2230,
        roughness: 0.45,
        metalness: 0.45,
      }),
    );
    const matTitanium = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x8ea0bd,
        roughness: 0.18,
        metalness: 0.94,
        anisotropy: 0.85,
        anisotropyRotation: 0.4,
      }),
    );
    const matCobaltGlow = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x4f8bff,
        emissive: 0x2563eb,
        emissiveIntensity: 0.9,
        roughness: 0.28,
        metalness: 0.35,
      }),
    );
    const matCrystal = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x8ab8ff,
        metalness: 0.05,
        roughness: 0.08,
        transmission: isSoftwareGl ? 0 : 0.88,
        transparent: true,
        opacity: isSoftwareGl ? 0.42 : 1,
        ior: 1.6,
        thickness: 1.2,
        attenuationColor: new THREE.Color(0x4f8bff),
        attenuationDistance: 1.4,
        clearcoat: 1.0,
      }),
    );
    const matEmerald = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x16a34a,
        emissive: 0x15803d,
        emissiveIntensity: 0.75,
        roughness: 0.3,
        metalness: 0.35,
      }),
    );
    const matAmber = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0xb45309,
        emissiveIntensity: 0.7,
        roughness: 0.3,
        metalness: 0.4,
      }),
    );
    const matDisplay = trackMat(
      new THREE.MeshStandardMaterial({
        map: displayTexture,
        emissiveMap: displayTexture,
        emissive: new THREE.Color(0x9bc0ff),
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.15,
      }),
    );
    const matContactShadow = trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowTexture,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );

    // Stage floor grid
    const floorGeo = trackGeo(new THREE.PlaneGeometry(28, 28));
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: gridTexture,
        roughness: 0.92,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const addContactShadow = (x: number, z: number, radius: number) => {
      const geo = trackGeo(new THREE.PlaneGeometry(radius, radius));
      geo.rotateX(-Math.PI / 2);
      const disc = new THREE.Mesh(geo, matContactShadow);
      disc.position.set(x, 0.02, z);
      scene.add(disc);
    };

    // 1. CENTRAL STUDIO CORE (8-part composite assembly)
    const coreGroup = new THREE.Group();
    scene.add(coreGroup);
    addContactShadow(0, 0, 3.8);

    const hexBaseGeo = trackGeo(
      new THREE.ExtrudeGeometry(makeHexShape(1.15), {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.05,
        bevelSegments: 2,
      }),
    );
    hexBaseGeo.rotateX(Math.PI / 2);
    const hexBase = new THREE.Mesh(hexBaseGeo, matObsidian);
    hexBase.position.y = 0.27;
    hexBase.castShadow = true;
    hexBase.receiveShadow = true;
    coreGroup.add(hexBase);

    const statorGeo = trackGeo(new THREE.TorusGeometry(0.95, 0.065, 16, 48));
    statorGeo.rotateX(Math.PI / 2);
    const coreStator = new THREE.Mesh(statorGeo, matTitanium);
    coreStator.position.y = 0.45;
    coreStator.castShadow = true;
    coreGroup.add(coreStator);

    const crystalGeo = trackGeo(new THREE.OctahedronGeometry(0.62, 0));
    const coreCrystal = new THREE.Mesh(crystalGeo, matCrystal);
    coreCrystal.position.y = 1.08;
    coreCrystal.renderOrder = 2;
    coreGroup.add(coreCrystal);

    const innerBeaconGeo = trackGeo(new THREE.OctahedronGeometry(0.28, 0));
    const innerBeacon = new THREE.Mesh(innerBeaconGeo, matCobaltGlow);
    innerBeacon.position.y = 1.08;
    coreGroup.add(innerBeacon);

    const orbitRingA = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.18, 0.022, 12, 64)),
      matTitanium,
    );
    orbitRingA.position.y = 1.08;
    orbitRingA.rotation.x = Math.PI * 0.34;
    coreGroup.add(orbitRingA);

    const orbitRingB = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.36, 0.018, 12, 64)),
      matCobaltGlow,
    );
    orbitRingB.position.y = 1.08;
    orbitRingB.rotation.y = Math.PI * 0.25;
    orbitRingB.rotation.x = -Math.PI * 0.28;
    coreGroup.add(orbitRingB);

    const crownGeo = trackGeo(
      new THREE.ExtrudeGeometry(makeHexShape(0.55), {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
      }),
    );
    crownGeo.rotateX(Math.PI / 2);
    const coreCrown = new THREE.Mesh(crownGeo, matSlateDark);
    coreCrown.position.y = 1.88;
    coreCrown.castShadow = true;
    coreGroup.add(coreCrown);

    // 6 corner bracket pins on core base using InstancedMesh
    const pinGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 0.3, 12));
    const pinMesh = new THREE.InstancedMesh(pinGeo, matTitanium, 6);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      _vec3A.set(Math.cos(a) * 0.98, 0.34, Math.sin(a) * 0.98);
      _mat4.compose(_vec3A, _quat.identity(), _scale);
      pinMesh.setMatrixAt(i, _mat4);
    }
    pinMesh.computeBoundingSphere();
    coreGroup.add(pinMesh);

    // Helper to build satellite plinth (bottom-center grounded at y=0)
    const buildPlinth = (group: THREE.Group, accentMat: THREE.Material) => {
      const base = new THREE.Mesh(
        trackGeo(
          new THREE.ExtrudeGeometry(makeHexShape(0.74), {
            depth: 0.14,
            bevelEnabled: true,
            bevelThickness: 0.03,
            bevelSize: 0.03,
            bevelSegments: 2,
          }),
        ),
        matObsidian,
      );
      base.geometry.rotateX(Math.PI / 2);
      base.position.y = 0.17;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      const trim = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.64, 0.022, 10, 36)),
        accentMat,
      );
      trim.geometry.rotateX(Math.PI / 2);
      trim.position.y = 0.21;
      group.add(trim);
    };

    // Raycasting proxy setup (Layer 1)
    const interactiveProxies: THREE.Mesh[] = [];
    const registerSatelliteProxy = (id: StudioNodeId, pos: [number, number, number]) => {
      const proxy = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.95, 0.95, 1.8, 12)),
        trackMat(new THREE.MeshBasicMaterial({ visible: false })),
      );
      proxy.position.set(pos[0], 0.9, pos[2]);
      proxy.layers.set(1);
      proxy.userData.nodeId = id;
      scene.add(proxy);
      interactiveProxies.push(proxy);
    };

    const satelliteBasePositions: Record<Exclude<StudioNodeId, 'overview'>, THREE.Vector3> = {
      workbench: new THREE.Vector3(-2.6, 0, 1.4),
      pools: new THREE.Vector3(2.6, 0, 1.4),
      mcp: new THREE.Vector3(2.5, 0, -1.6),
      security: new THREE.Vector3(-2.5, 0, -1.6),
    };

    // 2. API WORKBENCH SATELLITE (6 parts)
    const wbGroup = new THREE.Group();
    wbGroup.position.copy(satelliteBasePositions.workbench);
    scene.add(wbGroup);
    addContactShadow(-2.6, 1.4, 2.3);
    buildPlinth(wbGroup, matCobaltGlow);
    registerSatelliteProxy('workbench', [-2.6, 0, 1.4]);

    const wbBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.94, 0.58, 0.24)), matSlateDark);
    wbBody.position.set(0, 0.72, 0);
    wbBody.rotation.y = Math.PI * 0.22;
    wbBody.castShadow = true;
    wbGroup.add(wbBody);

    const wbScreen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.8, 0.44)), matDisplay);
    wbScreen.position.set(0, 0.72, 0.125);
    wbBody.add(wbScreen);

    for (let side of [-0.52, 0.52]) {
      const fin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.44, 0.28)), matTitanium);
      fin.position.set(side, 0, 0);
      wbBody.add(fin);
    }

    // 3. EMBEDDED QUOTA POOLS SATELLITE (6 parts)
    const poolsGroup = new THREE.Group();
    poolsGroup.position.copy(satelliteBasePositions.pools);
    scene.add(poolsGroup);
    addContactShadow(2.6, 1.4, 2.3);
    buildPlinth(poolsGroup, matCobaltGlow);
    registerSatelliteProxy('pools', [2.6, 0, 1.4]);

    const poolPillarL = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.88, 0.36)),
      matSlateDark,
    );
    poolPillarL.position.set(-0.24, 0.66, 0);
    poolPillarL.rotation.y = -Math.PI * 0.16;
    poolPillarL.castShadow = true;
    poolsGroup.add(poolPillarL);

    const poolPillarR = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.88, 0.36)),
      matCrystal,
    );
    poolPillarR.position.set(0.24, 0.66, 0);
    poolPillarR.rotation.y = -Math.PI * 0.16;
    poolsGroup.add(poolPillarR);

    const poolBridge = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.72, 0.1, 0.22)),
      matTitanium,
    );
    poolBridge.position.set(0, 1.15, 0);
    poolBridge.rotation.y = -Math.PI * 0.16;
    poolsGroup.add(poolBridge);

    // 4. GAME ENGINE MCP SATELLITE (7 parts)
    const mcpGroup = new THREE.Group();
    mcpGroup.position.copy(satelliteBasePositions.mcp);
    scene.add(mcpGroup);
    addContactShadow(2.5, -1.6, 2.3);
    buildPlinth(mcpGroup, matEmerald);
    registerSatelliteProxy('mcp', [2.5, 0, -1.6]);

    const mcpCluster = new THREE.Group();
    mcpCluster.position.y = 0.72;
    mcpGroup.add(mcpCluster);

    const shaderSphere = new THREE.Mesh(
      trackGeo(new THREE.IcosahedronGeometry(0.26, 2)),
      matTitanium,
    );
    shaderSphere.position.set(0, 0.12, 0);
    shaderSphere.castShadow = true;
    mcpCluster.add(shaderSphere);

    const gizmoRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.42, 0.025, 12, 36)),
      matEmerald,
    );
    gizmoRing.rotation.x = Math.PI * 0.38;
    gizmoRing.position.y = 0.12;
    mcpCluster.add(gizmoRing);

    const voxelA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.24)), matSlateDark);
    voxelA.position.set(-0.34, -0.18, 0.18);
    mcpCluster.add(voxelA);

    const voxelB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.34, 0.2)), matCobaltGlow);
    voxelB.position.set(0.32, -0.14, -0.16);
    mcpCluster.add(voxelB);

    // 5. SAFETY & CREDENTIAL VAULT SATELLITE (6 parts)
    const secGroup = new THREE.Group();
    secGroup.position.copy(satelliteBasePositions.security);
    scene.add(secGroup);
    addContactShadow(-2.5, -1.6, 2.3);
    buildPlinth(secGroup, matAmber);
    registerSatelliteProxy('security', [-2.5, 0, -1.6]);

    const vaultGroup = new THREE.Group();
    vaultGroup.position.y = 0.68;
    secGroup.add(vaultGroup);

    const vaultCore = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 0.56, 8)),
      matSlateDark,
    );
    vaultCore.castShadow = true;
    vaultGroup.add(vaultCore);

    const vaultArchGreen = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.46, 0.028, 10, 32, Math.PI)),
      matEmerald,
    );
    vaultArchGreen.position.set(-0.08, 0.04, 0);
    vaultArchGreen.rotation.y = Math.PI * 0.25;
    vaultGroup.add(vaultArchGreen);

    const vaultArchAmber = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.52, 0.028, 10, 32, Math.PI)),
      matAmber,
    );
    vaultArchAmber.position.set(0.08, 0.04, 0);
    vaultArchAmber.rotation.y = -Math.PI * 0.25;
    vaultGroup.add(vaultArchAmber);

    const lockCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 16)), matTitanium);
    lockCap.position.y = 0.34;
    vaultGroup.add(lockCap);

    // Fiber Optic Conduits (TubeGeometry) + Instanced Flowing Packets
    const conduitCurves: THREE.CatmullRomCurve3[] = [];
    (Object.values(satelliteBasePositions) as THREE.Vector3[]).forEach((pos) => {
      const mid = pos.clone().multiplyScalar(0.5);
      mid.y = 0.34;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.25, 0),
        mid,
        new THREE.Vector3(pos.x, 0.22, pos.z),
      ]);
      conduitCurves.push(curve);
      const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 24, 0.024, 8, false));
      const tubeMesh = new THREE.Mesh(tubeGeo, matCobaltGlow);
      scene.add(tubeMesh);
    });

    const packetsPerConduit = 3;
    const totalPackets = conduitCurves.length * packetsPerConduit;
    const packetGeo = trackGeo(new THREE.SphereGeometry(0.048, 10, 10));
    const packetMesh = new THREE.InstancedMesh(packetGeo, matCobaltGlow, totalPackets);
    packetMesh.frustumCulled = false;
    scene.add(packetMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster for clicking & hovering 3D nodes
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveProxies, false);
      if (hits.length > 0) {
        const nodeId = hits[0].object.userData.nodeId as StudioNodeId | undefined;
        if (nodeId) onSelectRef.current(nodeId);
      }
    };

    let lastMoveTs = 0;
    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveTs < 45) return;
      lastMoveTs = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveProxies, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    const onWheel = (e: WheelEvent) => {
      // Passive listener: never blocks browser scrolling while driving parallel 3D zoom
      if (e.deltaY < 0 && window.scrollY <= 4) {
        wheelOffsetRef.current = Math.max(-4.0, wheelOffsetRef.current + e.deltaY * 0.0045);
      } else if (e.deltaY > 0 && wheelOffsetRef.current < 0) {
        wheelOffsetRef.current = Math.min(0, wheelOffsetRef.current + e.deltaY * 0.0045);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Animation loop with Software WebGL pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let currentExplode = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      // Smoothly damp exploded view separation
      currentExplode = THREE.MathUtils.damp(currentExplode, explodeRef.current, 6, delta);

      coreStator.position.y = 0.45 + currentExplode * 0.25;
      coreCrystal.position.y = 1.08 + currentExplode * 0.48 + (reducedMotion ? 0 : Math.sin(elapsed * 1.4) * 0.05);
      innerBeacon.position.y = coreCrystal.position.y;
      coreCrown.position.y = 1.88 + currentExplode * 0.85;

      const spread = 1 + currentExplode * 0.38;
      wbGroup.position.set(
        satelliteBasePositions.workbench.x * spread,
        currentExplode * 0.28,
        satelliteBasePositions.workbench.z * spread,
      );
      poolsGroup.position.set(
        satelliteBasePositions.pools.x * spread,
        currentExplode * 0.28,
        satelliteBasePositions.pools.z * spread,
      );
      mcpGroup.position.set(
        satelliteBasePositions.mcp.x * spread,
        currentExplode * 0.28,
        satelliteBasePositions.mcp.z * spread,
      );
      secGroup.position.set(
        satelliteBasePositions.security.x * spread,
        currentExplode * 0.28,
        satelliteBasePositions.security.z * spread,
      );

      if (!reducedMotion) {
        coreCrystal.rotation.y += delta * 0.45;
        innerBeacon.rotation.y -= delta * 0.7;
        orbitRingA.rotation.z += delta * 0.25;
        orbitRingB.rotation.z -= delta * 0.32;
        mcpCluster.rotation.y += delta * 0.35;
        vaultGroup.rotation.y = Math.sin(elapsed * 0.5) * 0.18;
      }

      // Animate InstancedMesh data pulses along conduits
      let packetIdx = 0;
      for (let c = 0; c < conduitCurves.length; c += 1) {
        for (let p = 0; p < packetsPerConduit; p += 1) {
          const t = reducedMotion
            ? (p + 0.5) / packetsPerConduit
            : (elapsed * 0.35 + c * 0.18 + p / packetsPerConduit) % 1;
          conduitCurves[c].getPointAt(t, _vec3B);
          _mat4.compose(_vec3B, _quat.identity(), _scale);
          packetMesh.setMatrixAt(packetIdx, _mat4);
          packetIdx += 1;
        }
      }
      packetMesh.instanceMatrix.needsUpdate = true;

      // Smooth camera transition toward selected subsystem, or parallel scroll+wheel zoom
      if (cameraTransitionRef.current.active) {
        const camT = cameraTransitionRef.current.camTarget;
        const lookT = cameraTransitionRef.current.lookTarget;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camT.x, 4.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camT.y, 4.5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camT.z, 4.5, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, lookT.x, 5.5, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, lookT.y, 5.5, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, lookT.z, 5.5, delta);

        if (
          camera.position.distanceToSquared(camT) < 0.002 &&
          controls.target.distanceToSquared(lookT) < 0.002
        ) {
          cameraTransitionRef.current.active = false;
        }
      } else {
        const scrollProgress = Math.min(1, Math.max(0, window.scrollY / 560));
        const desiredDist = THREE.MathUtils.clamp(
          baseDistanceRef.current + scrollProgress * 5.6 + wheelOffsetRef.current,
          controls.minDistance,
          controls.maxDistance,
        );
        _vec3A.copy(camera.position).sub(controls.target);
        const currDist = _vec3A.length();
        if (currDist > 0.001) {
          const nextDist = reducedMotion
            ? desiredDist
            : THREE.MathUtils.damp(currDist, desiredDist, 6, delta);
          _vec3A.multiplyScalar(nextDist / currDist);
          camera.position.copy(controls.target).add(_vec3A);
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', cancelTransition);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglUnavailable) {
    return (
      <div className="w-full h-full relative bg-[#0B0D11] flex items-center justify-center overflow-hidden">
        <img
          src="./hero-banner.jpg"
          alt="G AI Studio 3D architecture preview"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D11] via-transparent to-[#0B0D11]/60" />
      </div>
    );
  }

  return <div ref={mountRef} className="w-full h-full" />;
};
