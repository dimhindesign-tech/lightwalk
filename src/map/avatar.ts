/**
 * 3D avatar as a MapLibre custom layer rendered with Three.js.
 * The figure is procedural (no asset download) with code-driven walk / idle / photo poses
 * and a swappable camera prop. A rigged glTF (Quaternius, CC0) can replace `buildFigure`
 * later without touching the layer code (see TECHNICAL_PLAN D10).
 *
 * Coordinates: the model is built Y-up in metres, then placed with
 * MercatorCoordinate + rotateX(90°), as in MapLibre's three.js example (uses mainMatrix).
 * Only the avatar casts a shadow (a flat blob stretched away from the real sun).
 */
import * as THREE from 'three';
import { MercatorCoordinate, type CustomLayerInterface, type Map as MLMap } from 'maplibre-gl';
import type { CameraId } from '../lib/game';

export type Pose = 'idle' | 'walk' | 'photo';

export class AvatarLayer implements CustomLayerInterface {
  id = 'avatar';
  type = 'custom' as const;
  renderingMode = '3d' as const;

  lngLat: [number, number] = [-9.1365, 38.7076];
  heading = 0;            // degrees clockwise from north
  pose: Pose = 'idle';
  visible = false;
  sun = { altitude: 20, azimuth: 200, color: '#ffffff', intensity: 1 };
  private map!: MLMap;
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private root = new THREE.Group();
  private parts: Record<string, THREE.Object3D> = {};
  private shadow!: THREE.Mesh;
  private sunLight = new THREE.DirectionalLight(0xffffff, 1.6);
  private ambient = new THREE.HemisphereLight(0xbfc6d4, 0x222018, 1.1);
  private flash!: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private poseStart = performance.now();
  private outfit = '#b89a7a';
  private cameraId: CameraId = 'compact';

  onAdd(map: MLMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true });
    this.renderer.autoClear = false;
    this.scene.add(this.ambient, this.sunLight, this.root);
    this.build();
  }

  onRemove() { this.renderer?.dispose(); }

  setPose(p: Pose) { if (p !== this.pose) { this.pose = p; this.poseStart = performance.now(); this.map?.triggerRepaint(); } }
  setOutfit(color: string) { this.outfit = color; this.build(); }
  setCamera(id: CameraId) { this.cameraId = id; this.build(); }
  setSun(altitude: number, azimuth: number, color: string, intensity: number) {
    this.sun = { altitude, azimuth, color, intensity };
    const h = (Math.max(-5, altitude) * Math.PI) / 180, a = (azimuth * Math.PI) / 180;
    // model space: x = east, y = up, z = south
    this.sunLight.position.set(Math.cos(h) * Math.sin(a), Math.max(0.05, Math.sin(h)), -Math.cos(h) * Math.cos(a));
    this.sunLight.color.set(color);
    this.sunLight.intensity = altitude > -4 ? 0.8 + intensity * 1.6 : 0.3;
    this.ambient.intensity = altitude > 0 ? 1.0 : 0.6;
    this.map?.triggerRepaint();
  }

  /** Rebuild the figure (outfit / camera change). */
  private build() {
    this.root.clear();
    const mat = (c: string, rough = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0.05 });
    const skin = mat('#d9b99b'), cloth = mat(this.outfit), legs = mat('#1c1c1e'), shoe = mat('#0a0a0b'), dark = mat('#121212', 0.4);

    const fig = new THREE.Group(); this.root.add(fig); this.parts.fig = fig;
    // shadow blob (flat on ground)
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; this.shadow = sh; this.root.add(sh);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 6, 12), cloth); torso.position.y = 1.18; torso.scale.set(1, 1, 0.7); fig.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), skin); head.position.y = 1.62; fig.add(head); this.parts.head = head;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), legs); cap.position.y = 1.64; fig.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.12), legs); brim.position.set(0, 1.64, 0.13); fig.add(brim);

    const limb = (len: number, r: number, m: THREE.Material) => { const g = new THREE.Group(); const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), m); mesh.position.y = -len / 2 - r / 2; g.add(mesh); return g; };
    for (const side of [-1, 1]) {
      const leg = limb(0.72, 0.075, legs); leg.position.set(0.1 * side, 0.92, 0);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.24), shoe); foot.position.set(0, -0.86, 0.05); leg.add(foot);
      fig.add(leg); this.parts[side < 0 ? 'legL' : 'legR'] = leg;
      const arm = limb(0.5, 0.06, cloth); arm.position.set(0.27 * side, 1.43, 0);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin); hand.position.y = -0.64; arm.add(hand);
      fig.add(arm); this.parts[side < 0 ? 'armL' : 'armR'] = arm;
    }
    // camera prop
    const cam = new THREE.Group(); cam.add(this.buildCamera(dark)); fig.add(cam); this.parts.cam = cam;
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 4, 24, Math.PI), dark); strap.position.set(0, 1.28, 0.02); strap.rotation.z = Math.PI; fig.add(strap); this.parts.strap = strap;
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff6d0, transparent: true, opacity: 0 }));
    cam.add(this.flash);
  }

  private buildCamera(dark: THREE.Material): THREE.Object3D {
    const g = new THREE.Group();
    const silver = new THREE.MeshStandardMaterial({ color: '#cfcfcf', roughness: 0.35, metalness: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: '#1d3f6e', roughness: 0.1, metalness: 0.3 });
    const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
    const lens = (r: number, l: number, z: number) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 16), dark); c.rotation.x = Math.PI / 2; c.position.z = z; g.add(c); const e = new THREE.Mesh(new THREE.CircleGeometry(r * 0.8, 16), glass); e.position.z = z + l / 2 + 0.001; g.add(e); };
    switch (this.cameraId) {
      case 'compact': box(0.11, 0.065, 0.035, dark); lens(0.022, 0.02, 0.025); break;
      case 'slr': box(0.14, 0.09, 0.05, silver); box(0.14, 0.03, 0.052, dark, 0, -0.03); box(0.05, 0.04, 0.05, dark, 0, 0.06); lens(0.032, 0.06, 0.05); break;
      case 'rangefinder': box(0.14, 0.08, 0.04, silver); box(0.14, 0.05, 0.042, dark, 0, -0.012); box(0.025, 0.015, 0.01, glass, -0.045, 0.025, 0.022); lens(0.025, 0.035, 0.035); break;
      case 'dslr': box(0.15, 0.11, 0.08, dark); box(0.05, 0.05, 0.06, dark, 0, 0.075); lens(0.04, 0.1, 0.08); break;
      case 'medium': box(0.1, 0.1, 0.1, dark); box(0.1, 0.035, 0.1, silver, 0, 0.065); lens(0.04, 0.06, 0.08); break;
    }
    return g;
  }

  /** Simple procedural animation for the current pose. */
  private animate(now: number) {
    const t = (now - this.poseStart) / 1000;
    const { legL, legR, armL, armR, cam, fig, head, strap } = this.parts as any;
    const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
    if (this.pose === 'walk') {
      const s = Math.sin(t * 7.5);
      legL.rotation.x = s * 0.5; legR.rotation.x = -s * 0.5;
      armL.rotation.x = -s * 0.4; armR.rotation.x = s * 0.25 - 0.3; armL.rotation.z = 0; armR.rotation.z = 0;
      fig.position.y = Math.abs(Math.cos(t * 7.5)) * 0.04;
      cam.position.set(0, 1.08, 0.2); cam.rotation.set(0, 0, 0); head.rotation.x = 0; strap.visible = true;
      this.flash.material.opacity = 0;
    } else if (this.pose === 'photo') {
      const k = Math.min(1, t / 0.5); // raise camera to eye
      legL.rotation.x = lerp(legL.rotation.x, 0, 0.2); legR.rotation.x = lerp(legR.rotation.x, 0.15, 0.2);
      armL.rotation.x = lerp(0, -1.45, k); armR.rotation.x = lerp(0, -1.45, k);
      armL.rotation.z = lerp(0, -0.55, k); armR.rotation.z = lerp(0, 0.55, k);
      fig.position.y = 0; head.rotation.x = lerp(0, 0.05, k); strap.visible = k < 0.5;
      cam.position.set(0, lerp(1.08, 1.6, k), lerp(0.2, 0.24, k));
      // shutter flash at ~0.9 s, then hold
      const f = t - 0.9;
      (this.flash.material as THREE.MeshBasicMaterial).opacity = f > 0 && f < 0.25 ? 1 - f / 0.25 : 0;
      this.flash.position.z = 0.12;
    } else {
      const b = Math.sin(t * 1.6) * 0.012;
      legL.rotation.x = 0; legR.rotation.x = 0; armL.rotation.x = 0.05; armR.rotation.x = -0.35; armL.rotation.z = 0; armR.rotation.z = 0;
      fig.position.y = b; head.rotation.x = 0; strap.visible = true;
      cam.position.set(0, 1.08, 0.2); this.flash.material.opacity = 0;
    }
  }

  private updateShadow(scale: number) {
    const alt = this.sun.altitude;
    if (alt <= 0.5) { this.shadow.scale.set(1, 1, 1); this.shadow.position.set(0, 0.02, 0); (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.25; return; }
    const len = Math.min(6, 1.75 / Math.tan((alt * Math.PI) / 180)); // metres, capped
    const a = (this.sun.azimuth * Math.PI) / 180;
    const dx = -Math.sin(a), dz = Math.cos(a); // away from the sun (model z = south)
    this.shadow.position.set((dx * len) / 2, 0.02, (dz * len) / 2);
    this.shadow.rotation.set(-Math.PI / 2, 0, Math.atan2(dx, dz) - this.root.rotation.y);
    this.shadow.scale.set(1, Math.max(1, len / 0.8), 1);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.42 * Math.min(1, alt / 4);
    void scale;
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: any) {
    if (!this.visible) return;
    const map = this.map;
    const zoom = map.getZoom();
    const exag = Math.max(6, Math.min(90, Math.pow(2, 17.6 - zoom) * 9)); // keep the figure readable
    const elev = map.terrain ? (map.queryTerrainElevation(this.lngLat) ?? 0) : 0;
    const mc = MercatorCoordinate.fromLngLat(this.lngLat, elev);
    const s = mc.meterInMercatorCoordinateUnits() * exag;
    const proj = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix);
    const local = new THREE.Matrix4().makeTranslation(mc.x, mc.y, mc.z).scale(new THREE.Vector3(s, -s, s)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
    this.camera.projectionMatrix = proj.multiply(local);
    this.root.rotation.y = Math.PI - (this.heading * Math.PI) / 180;
    const now = performance.now();
    this.animate(now);
    this.updateShadow(exag);
    this.renderer.resetState();
    this.renderer.render(this.scene, this.camera);
    if (this.pose !== 'idle' || now - this.poseStart < 1500) map.triggerRepaint();
  }
}
