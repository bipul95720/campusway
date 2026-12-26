import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import { CampusRoute, DepartureWindow } from '../types';

interface CampusScene3DProps {
  route: CampusRoute;
  departureWindow: DepartureWindow;
}

type CameraPreset = 'overview' | 'follow' | 'street';

function createCanvasTexture(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  width = 256,
  height = 256,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

function createBuildingGroup(
  width: number,
  height: number,
  depth: number,
  bodyMat: THREE.Material,
  trimMat: THREE.Material,
  accentMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.35, depth + 0.6), trimMat);
  plinth.position.y = 0.175;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), bodyMat);
  body.position.y = 0.35 + height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.25, depth + 0.4), trimMat);
  cornice.position.y = 0.35 + height + 0.125;
  cornice.castShadow = true;
  cornice.receiveShadow = true;
  group.add(cornice);

  const roofUnit = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.4, 0.6, depth * 0.35),
    accentMat
  );
  roofUnit.position.set(0, 0.35 + height + 0.55, 0);
  roofUnit.castShadow = true;
  group.add(roofUnit);

  return group;
}

function createBusGroup(): THREE.Group {
  const bus = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#1D6FA5',
    roughness: 0.38,
    metalness: 0.12,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#E9EEF2', roughness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#20303B',
    roughness: 0.18,
    metalness: 0.4,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#1F2428', roughness: 0.85 });
  const lightMat = new THREE.MeshStandardMaterial({
    color: '#FFF6D1',
    emissive: '#FFE8A3',
    emissiveIntensity: 0.7,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.85, 2.7), bodyMat);
  chassis.position.y = 0.64;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bus.add(chassis);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.12, 2.66), roofMat);
  roof.position.y = 1.12;
  roof.castShadow = true;
  bus.add(roof);

  const acPod = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.75), roofMat);
  acPod.position.set(0, 1.24, -0.2);
  bus.add(acPod);

  const windows = new THREE.Mesh(new THREE.BoxGeometry(1.03, 0.34, 2.3), glassMat);
  windows.position.set(0, 0.82, 0.05);
  bus.add(windows);

  const wheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelOffsets: Array<[number, number]> = [
    [-0.49, 0.85],
    [0.49, 0.85],
    [-0.49, -0.85],
    [0.49, -0.85],
  ];
  for (const [wx, wz] of wheelOffsets) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.22, wz);
    w.castShadow = true;
    bus.add(w);
  }

  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.05), lightMat);
  headL.position.set(-0.32, 0.44, 1.36);
  const headR = headL.clone();
  headR.position.x = 0.32;
  bus.add(headL, headR);

  return bus;
}

function createCarGroup(color: string): THREE.Group {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1E2D35',
    roughness: 0.2,
    metalness: 0.45,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#1F2428', roughness: 0.85 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.34, 1.75), bodyMat);
  lower.position.y = 0.34;
  lower.castShadow = true;
  lower.receiveShadow = true;
  car.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.3, 0.95), glassMat);
  cabin.position.set(0, 0.64, -0.08);
  cabin.castShadow = true;
  car.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.06, 0.88), bodyMat);
  roof.position.set(0, 0.8, -0.08);
  car.add(roof);

  const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-0.43, 0.56],
    [0.43, 0.56],
    [-0.43, -0.56],
    [0.43, -0.56],
  ]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.16, wz);
    w.castShadow = true;
    car.add(w);
  }
  return car;
}

function createPedestrianGroup(): THREE.Group {
  const person = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: '#145E4A', roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#E0B694', roughness: 0.75 });
  const legsMat = new THREE.MeshStandardMaterial({ color: '#2F3A3E', roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 6, 10), coatMat);
  torso.position.y = 0.62;
  torso.castShadow = true;
  person.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), skinMat);
  head.position.y = 1.02;
  head.castShadow = true;
  person.add(head);

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.1), legsMat);
  legL.position.set(-0.08, 0.18, 0);
  legL.castShadow = true;
  const legR = legL.clone();
  legR.position.x = 0.08;
  person.add(legL, legR);
  person.userData = { legL, legR };

  return person;
}

export function CampusScene3D({ route, departureWindow }: CampusScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [dockOpen, setDockOpen] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  const pausedRef = useRef(paused);
  const presetRef = useRef(preset);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  const resetCameraRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglError('WebGL is unavailable in this browser.');
      return;
    }

    const gl = renderer.getContext();
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugExt ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color('#DCE7E4');
    scene.background = skyColor;
    scene.fog = new THREE.Fog('#DCE7E4', 34, 90);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      160
    );
    camera.position.set(18, 13, 24);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minPolarAngle = 0.2;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minDistance = 8;
    controls.maxDistance = 48;
    controls.target.set(0, 1.0, 0);
    controls.update();

    resetCameraRef.current = () => {
      camera.position.set(18, 13, 24);
      controls.target.set(0, 1.0, 0);
      controls.update();
    };

    // Lighting rig: cool sky hemisphere + warm sun key
    const hemi = new THREE.HemisphereLight('#EAF3FF', '#8FA08F', 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFF5DF', 2.2);
    sun.position.set(18, 28, 16);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 80;
      const d = 24;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
    }
    scene.add(sun);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Procedural textures (organic seeded meadow, no linear striping)
    const grassTex = createCanvasTexture(
      (ctx, w, h) => {
        ctx.fillStyle = '#6E8969';
        ctx.fillRect(0, 0, w, h);
        let gSeed = 42;
        const gRand = () => {
          gSeed = (gSeed * 16807) % 2147483647;
          return (gSeed - 1) / 2147483646;
        };
        for (let i = 0; i < 420; i++) {
          const x = gRand() * w;
          const y = gRand() * h;
          const r = 6 + gRand() * 18;
          ctx.fillStyle = i % 3 === 0 ? 'rgba(92,122,86,0.28)' : i % 3 === 1 ? 'rgba(130,158,118,0.22)' : 'rgba(78,104,74,0.2)';
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      256,
      256,
      6,
      6,
      maxAniso
    );

    const facadeTex = createCanvasTexture(
      (ctx, w, h) => {
        ctx.fillStyle = '#D9DFD8';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#BEC6C0';
        for (let y = 0; y < h; y += 64) {
          ctx.fillRect(0, y, w, 5);
        }
        ctx.fillStyle = '#36505A';
        for (let y = 14; y < h; y += 64) {
          for (let x = 14; x < w; x += 48) {
            ctx.fillRect(x, y, 26, 36);
          }
        }
      },
      256,
      256,
      2,
      1,
      maxAniso
    );

    const roadTex = createCanvasTexture(
      (ctx, w, h) => {
        ctx.fillStyle = '#444A4C';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#52595C';
        for (let i = 0; i < 200; i++) {
          ctx.fillRect((i * 59) % w, (i * 97) % h, 4, 4);
        }
        ctx.fillStyle = '#F2F0E8';
        ctx.fillRect(0, 6, w, 4);
        ctx.fillRect(0, h - 10, w, 4);
        ctx.fillStyle = '#E5C65D';
        for (let x = 0; x < w; x += 44) {
          ctx.fillRect(x, h / 2 - 2, 24, 4);
        }
      },
      256,
      128,
      10,
      1,
      maxAniso
    );

    // Terrain ridge factor based on active route grade
    const hasRidge = route.modes.walking.maxGradePct >= 7;
    const ridgeHeight = hasRidge ? 2.6 : route.id === 'midtown-engineering' ? 0.55 : 0.2;

    const terrainGeo = new THREE.PlaneGeometry(80, 80, 40, 40);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const ridge = ridgeHeight * Math.exp(-((vx * vx) / 48)) * (1 - Math.min(1, Math.abs(vz) / 36));
      posAttr.setY(i, ridge);
    }
    terrainGeo.computeVertexNormals();
    const groundMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(terrainGeo, groundMat);
    ground.receiveShadow = true;
    scene.add(ground);

    const terrainYAt = (x: number, z: number) =>
      ridgeHeight * Math.exp(-((x * x) / 48)) * (1 - Math.min(1, Math.abs(z) / 36));

    // Corridor spline curve
    const curvePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const x = -15 + t * 30;
      const z = Math.sin(t * Math.PI * 1.15) * (hasRidge ? 3.2 : 1.8);
      const y = terrainYAt(x, z) + 0.08;
      curvePts.push(new THREE.Vector3(x, y, z));
    }
    const roadCurve = new THREE.CatmullRomCurve3(curvePts);

    // Build flat ribbon road along the curve
    const roadSegs = 60;
    const roadHalfW = 1.6;
    const roadVerts: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    const rightVec = new THREE.Vector3();
    for (let i = 0; i <= roadSegs; i++) {
      const u = i / roadSegs;
      const pt = roadCurve.getPointAt(u);
      const tan = roadCurve.getTangentAt(u);
      rightVec.crossVectors(tan, up).normalize();
      const left = pt.clone().addScaledVector(rightVec, -roadHalfW);
      const right = pt.clone().addScaledVector(rightVec, roadHalfW);
      roadVerts.push(left.x, left.y + 0.02, left.z, right.x, right.y + 0.02, right.z);
      roadUvs.push(u, 0, u, 1);
      if (i < roadSegs) {
        const a = i * 2;
        roadIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();
    const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85, metalness: 0.05 });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // Sidewalk ribbon hugging the exact terrain elevation alongside the road
    const walkPts = curvePts.map((p) => {
      const zOff = p.z + 2.35;
      return new THREE.Vector3(p.x, terrainYAt(p.x, zOff) + 0.08, zOff);
    });
    const walkCurve = new THREE.CatmullRomCurve3(walkPts);
    const walkHalfW = 0.45;
    const walkVerts: number[] = [];
    const walkIndices: number[] = [];
    for (let i = 0; i <= roadSegs; i++) {
      const u = i / roadSegs;
      const pt = walkCurve.getPointAt(u);
      const tan = walkCurve.getTangentAt(u);
      rightVec.crossVectors(tan, up).normalize();
      const left = pt.clone().addScaledVector(rightVec, -walkHalfW);
      const right = pt.clone().addScaledVector(rightVec, walkHalfW);
      walkVerts.push(left.x, left.y + 0.02, left.z, right.x, right.y + 0.02, right.z);
      if (i < roadSegs) {
        const a = i * 2;
        walkIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const walkGeo = new THREE.BufferGeometry();
    walkGeo.setAttribute('position', new THREE.Float32BufferAttribute(walkVerts, 3));
    walkGeo.setIndex(walkIndices);
    walkGeo.computeVertexNormals();
    const walkMesh = new THREE.Mesh(
      walkGeo,
      new THREE.MeshStandardMaterial({ color: '#D7DDD9', roughness: 0.9 })
    );
    walkMesh.receiveShadow = true;
    scene.add(walkMesh);

    // Origin & Destination Campus Buildings
    const facadeMat = new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.65 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#C6CECB', roughness: 0.8 });
    const transitAccent = new THREE.MeshStandardMaterial({ color: '#145E4A', roughness: 0.55 });
    const slateAccent = new THREE.MeshStandardMaterial({ color: '#52656D', roughness: 0.55 });

    const originStart = roadCurve.getPointAt(0);
    const originBldg = createBuildingGroup(4.2, 3.6, 3.2, facadeMat, trimMat, transitAccent);
    originBldg.position.set(originStart.x - 1.2, terrainYAt(originStart.x - 1.2, originStart.z - 4.2), originStart.z - 4.2);
    scene.add(originBldg);

    const destEnd = roadCurve.getPointAt(1);
    const destBldg = createBuildingGroup(5.0, 4.8, 3.8, facadeMat, trimMat, slateAccent);
    destBldg.position.set(destEnd.x + 1.0, terrainYAt(destEnd.x + 1.0, destEnd.z - 4.6), destEnd.z - 4.6);
    scene.add(destBldg);

    // Mid-corridor transit shelter
    const midPt = roadCurve.getPointAt(0.5);
    const shelter = new THREE.Group();
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 1.1), transitAccent);
    roof.position.y = 1.65;
    roof.castShadow = true;
    shelter.add(roof);
    const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.65, 8);
    for (const px of [-1.0, 1.0]) {
      const post = new THREE.Mesh(postGeo, trimMat);
      post.position.set(px, 0.825, -0.35);
      shelter.add(post);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.36), new THREE.MeshStandardMaterial({ color: '#8C6239', roughness: 0.8 }));
    bench.position.set(0, 0.42, -0.2);
    shelter.add(bench);
    shelter.position.set(midPt.x, terrainYAt(midPt.x, midPt.z - 2.3), midPt.z - 2.3);
    scene.add(shelter);

    // Instanced Trees (36 trees with scale & color variation)
    const treeCount = 36;
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.3, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6E5038', roughness: 0.9 });
    const crownGeo = new THREE.DodecahedronGeometry(1.05, 1);
    const crownMat = new THREE.MeshStandardMaterial({ color: '#4E7A5B', roughness: 0.88 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    trunks.castShadow = !isSoftwareGl;
    crowns.castShadow = !isSoftwareGl;
    const dummy = new THREE.Object3D();
    const treeColor = new THREE.Color();
    let placed = 0;
    let seed = 17;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    while (placed < treeCount) {
      const tx = -22 + nextRand() * 44;
      const tz = -18 + nextRand() * 36;
      // Keep clear of road corridor and origin/dest buildings
      if (Math.abs(tz) < 5.0 && Math.abs(tx) < 18) continue;
      const ty = terrainYAt(tx, tz);
      const scale = 0.78 + nextRand() * 0.55;
      dummy.position.set(tx, ty + 0.65 * scale, tz);
      dummy.rotation.set(0, nextRand() * Math.PI * 2, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx, ty + 1.95 * scale, tz);
      dummy.scale.set(scale * 1.05, scale * 1.15, scale * 1.05);
      dummy.updateMatrix();
      crowns.setMatrixAt(placed, dummy.matrix);
      treeColor.setHSL(0.36 + (nextRand() - 0.5) * 0.05, 0.28, 0.34 + nextRand() * 0.1);
      crowns.setColorAt(placed, treeColor);
      placed++;
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    scene.add(trunks, crowns);

    // Moving commute actors
    const bus = createBusGroup();
    const sharedCar = createCarGroup('#0F766E');
    const privateCar = createCarGroup('#64748B');
    const walker = createPedestrianGroup();
    scene.add(bus, sharedCar, privateCar, walker);

    const busSched = route.modes.bus.schedules[departureWindow];
    const sharedSched = route.modes.shared.schedules[departureWindow];
    const privateSched = route.modes.private.schedules[departureWindow];
    const walkSched = route.modes.walking.schedules[departureWindow];

    const busSpeed = 0.085 * (20 / Math.max(8, busSched.rideMin + busSched.waitMin * 0.3));
    const sharedSpeed = 0.115 * (18 / Math.max(8, sharedSched.rideMin));
    const privateSpeed = 0.125 * (18 / Math.max(8, privateSched.rideMin));
    const walkSpeed = 0.032 * (25 / Math.max(12, walkSched.walkMin));

    // Pre-allocated scratch vectors for animation loop
    const ptScratch = new THREE.Vector3();
    const lookScratch = new THREE.Vector3();
    const rightScratch = new THREE.Vector3();
    const targetCamPos = new THREE.Vector3();
    const targetLookAt = new THREE.Vector3();

    let tBus = 0.1;
    let tShared = 0.42;
    let tPrivate = 0.72;
    let tWalk = 0.2;
    let lastTime = performance.now();
    let rafId = 0;

    const placeOnRoad = (obj: THREE.Object3D, t: number, laneOffset: number) => {
      const u = ((t % 1) + 1) % 1;
      roadCurve.getPointAt(u, ptScratch);
      const tan = roadCurve.getTangentAt(u);
      rightScratch.crossVectors(tan, up).normalize();
      obj.position.copy(ptScratch).addScaledVector(rightScratch, laneOffset);
      lookScratch.copy(obj.position).add(tan);
      obj.lookAt(lookScratch);
    };

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!pausedRef.current) {
        tBus += dt * busSpeed;
        tShared += dt * sharedSpeed;
        tPrivate += dt * privateSpeed;
        tWalk += dt * walkSpeed;
      }

      placeOnRoad(bus, tBus, -0.78);
      placeOnRoad(sharedCar, tShared, 0.78);
      placeOnRoad(privateCar, tPrivate, -0.78);

      const uw = ((tWalk % 1) + 1) % 1;
      walkCurve.getPointAt(uw, ptScratch);
      const wTan = walkCurve.getTangentAt(uw);
      walker.position.copy(ptScratch);
      walker.position.y += 0.02;
      lookScratch.copy(walker.position).add(wTan);
      walker.lookAt(lookScratch);
      const stride = Math.sin(tWalk * 120) * (pausedRef.current ? 0 : 0.35);
      const { legL, legR } = walker.userData as { legL: THREE.Mesh; legR: THREE.Mesh };
      if (legL && legR) {
        legL.rotation.x = stride;
        legR.rotation.x = -stride;
      }

      if (presetRef.current === 'follow') {
        targetCamPos.set(bus.position.x - 6, bus.position.y + 4.8, bus.position.z + 7.5);
        targetLookAt.copy(bus.position).add(new THREE.Vector3(0, 0.7, 0));
        camera.position.lerp(targetCamPos, 0.06);
        controls.target.lerp(targetLookAt, 0.08);
      } else if (presetRef.current === 'street') {
        targetCamPos.set(midPt.x + 1.5, midPt.y + 2.2, midPt.z + 6.5);
        targetLookAt.set(midPt.x - 1, midPt.y + 0.9, midPt.z);
        camera.position.lerp(targetCamPos, 0.06);
        controls.target.lerp(targetLookAt, 0.08);
      }

      controls.update();
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      envRT.dispose();
      grassTex.dispose();
      facadeTex.dispose();
      roadTex.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [route.id, route.modes, departureWindow]);

  return (
    <div className="bg-surface border border-hairline rounded-xl overflow-hidden">
      <div className="relative h-[500px] sm:h-[540px] w-full bg-[#DCE7E4]">
        {webglError ? (
          <div className="h-full flex items-center justify-center p-6 text-sm text-ink-secondary">
            {webglError}
          </div>
        ) : (
          <div ref={mountRef} className="w-full h-full" aria-label="Interactive 3D campus commute corridor" />
        )}

        {/* Collapsible bottom dock: NO backdrop-filter over WebGL */}
        <div className="absolute bottom-3 left-3 right-3 sm:left-4 sm:right-auto bg-[#F9FBFA] border border-hairline rounded-lg shadow-md max-w-[520px]">
          <div className="px-3.5 py-2 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-ink truncate">
                {route.origin} → {route.destination}
              </div>
              <div className="text-[11px] text-ink-muted tabular-nums">
                {route.distanceKm.toFixed(1)} km · {route.modes.walking.maxGradePct.toFixed(1)}% max grade
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDockOpen((o) => !o)}
              aria-label={dockOpen ? 'Collapse scene controls' : 'Expand scene controls'}
              className="p-1 text-ink-muted hover:text-ink rounded cursor-pointer"
            >
              {dockOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
          </div>

          {dockOpen && (
            <div className="px-3.5 pb-3 pt-1.5 border-t border-hairline flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1" role="group" aria-label="Camera preset">
                {([
                  { id: 'overview', label: 'Overview' },
                  { id: 'follow', label: 'Follow Bus' },
                  { id: 'street', label: 'Shelter' },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setPreset(item.id);
                      if (item.id === 'overview') resetCameraRef.current?.();
                    }}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      preset === item.id
                        ? 'bg-transit text-white'
                        : 'bg-surface-subtle text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-surface-subtle text-ink-secondary hover:text-ink rounded cursor-pointer"
              >
                {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                {paused ? 'Play' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreset('overview');
                  resetCameraRef.current?.();
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-ink-muted hover:text-ink cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
              <div className="w-full flex flex-wrap items-center gap-3 pt-1 text-[11px] text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#145E4A]" /> Walk
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#1D6FA5]" /> Bus
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#0F766E]" /> Shared
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#64748B]" /> Private
                </span>
                <span className="ml-auto hidden sm:inline">Drag to orbit · Scroll to zoom</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
