import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, inject, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AiActivity, AiAgent, AiTask, ApiService, BootstrapData } from '../../core/services/api.service';
import { APP_CONFIG } from '../../../app.config';

type AgentRig = {
  id: AiAgent['id'];
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  screen: THREE.Mesh;
  phase: number;
};

@Component({
  selector: 'app-virtual-office',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './virtual-office.html',
  styleUrl: './virtual-office.scss'
})
export class VirtualOffice implements AfterViewInit, OnDestroy {
  @ViewChild('officeCanvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
  private readonly api = inject(ApiService);

  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private controls?: OrbitControls;
  private frameId = 0;
  private resizeObserver?: ResizeObserver;
  private clock = new THREE.Clock();
  private pollId?: ReturnType<typeof setInterval>;
  private rigs: AgentRig[] = [];
  private materials: THREE.Material[] = [];
  private readonly cdr = inject(ChangeDetectorRef);

  loading = true;
  submitting = false;
  error = '';
  data?: BootstrapData;
  agents: AiAgent[] = [];
  tasks: AiTask[] = [];
  activities: AiActivity[] = [];
  tasksLimit = 5;
  activitiesLimit = 10;

  get visibleTasks(): AiTask[] {
    return this.tasks.slice(0, this.tasksLimit);
  }

  get visibleActivities(): AiActivity[] {
    return this.activities.slice(0, this.activitiesLimit);
  }

  loadMoreTasks(): void {
    this.tasksLimit += 5;
  }

  loadMoreActivities(): void {
    this.activitiesLimit += 10;
  }

  selectedAgent: AiAgent['id'] = 'manager';
  prompt = 'Analisis kondisi bisnis ' + APP_CONFIG.brandName + ' saat ini dan berikan tiga prioritas tindakan.';
  selectedTask?: AiTask;

  get productCount(): number {
    return this.data?.products?.length ?? 0;
  }

  get salesCount(): number {
    return this.data?.sales?.length ?? 0;
  }

  get customerCount(): number {
    return this.data?.customers?.length ?? 0;
  }

  get lowStockCount(): number {
    return this.data?.products?.filter(p => p.stock <= 5).length ?? 0;
  }

  ngAfterViewInit(): void {
    this.createOffice();
    this.refreshAll();
    this.pollId = setInterval(() => this.refreshAgentData(), 10000);
  }

  private refreshAll(): void {
    this.api.getBootstrap().subscribe({
      next: data => {
        this.data = data;
        this.loading = false;
      },
      error: () => {
        this.error = 'Data ERP belum dapat dimuat. Periksa koneksi API.';
        this.loading = false;
      }
    });
    this.refreshAgentData();
  }

  private refreshAgentData(): void {
    this.api.getAiAgents().subscribe({
      next: r => {
        console.log('AI Agents API:', r);
        this.agents = r.agents ?? [];
        this.cdr.markForCheck();
      },
      error: e => {
        console.error('Gagal memuat AI Agents:', e);
        this.error = e?.error?.error || 'Gagal memuat status agent.';
        this.cdr.markForCheck();
      }
    });

    this.api.getAiTasks(20).subscribe({
      next: r => {
        this.tasks = r.tasks ?? [];
        this.cdr.markForCheck();
      },
      error: e => console.error('TASK ERROR:', e)
    });

    this.api.getAiActivity(30).subscribe({
      next: r => {
        this.activities = r.activities ?? [];
        this.cdr.markForCheck();
      },
      error: e => console.error('ACTIVITY ERROR:', e)
    });
  }

  submitTask(): void {
    const instruction = this.prompt.trim();
    if (!instruction || this.submitting) return;
    this.submitting = true;
    this.error = '';
    this.api.createAiTask(this.selectedAgent, instruction).subscribe({
      next: response => {
        this.selectedTask = response.task;
        this.submitting = false;
        this.refreshAgentData();
      },
      error: e => {
        this.error = e?.error?.error || 'Tugas gagal dijalankan. Periksa konfigurasi Workers AI.';
        this.submitting = false;
        this.refreshAgentData();
      }
    });
  }

  selectTask(task: AiTask): void {
    this.selectedTask = task;
  }

  private material(color: THREE.ColorRepresentation, roughness = 0.88, metalness = 0): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });
    this.materials.push(mat);
    return mat;
  }

  private addMesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    parent: THREE.Object3D,
    position: THREE.Vector3 | [number, number, number],
    cast = true,
    receive = true
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    if (Array.isArray(position)) mesh.position.set(position[0], position[1], position[2]);
    else mesh.position.copy(position);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }

  private box(parent: THREE.Object3D, size: [number, number, number], color: THREE.ColorRepresentation,
              position: [number, number, number]): THREE.Mesh {
    const geometry = new THREE.BoxGeometry(...size);
    return this.addMesh(geometry, this.material(color), parent, position);
  }

  private cylinder(parent: THREE.Object3D, top: number, bottom: number, height: number,
                   color: THREE.ColorRepresentation, position: [number, number, number], sides = 8): THREE.Mesh {
    return this.addMesh(
      new THREE.CylinderGeometry(top, bottom, height, sides),
      this.material(color), parent, position
    );
  }

  private sphere(parent: THREE.Object3D, radius: number, color: THREE.ColorRepresentation,
                 position: [number, number, number], segments = 8): THREE.Mesh {
    return this.addMesh(
      new THREE.IcosahedronGeometry(radius, 1),
      this.material(color), parent, position
    );
  }

  private createOffice(): void {
    const canvas = this.canvasRef.nativeElement;
    const width = Math.max(canvas.clientWidth, 1);
    const height = Math.max(canvas.clientHeight, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dce5e5');
    this.scene.fog = new THREE.Fog('#dce5e5', 23, 42);

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    this.camera.position.set(11.5, 10.5, 13.5);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 1.15, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.minDistance = 9;
    this.controls.maxDistance = 22;
    this.controls.maxPolarAngle = Math.PI / 2.08;
    this.controls.update();

    const hemi = new THREE.HemisphereLight(0xffffff, 0x7c827c, 2.0);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d9, 3.0);
    sun.position.set(-5, 13, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -13;
    sun.shadow.camera.right = 13;
    sun.shadow.camera.top = 13;
    sun.shadow.camera.bottom = -13;
    sun.shadow.bias = -0.0002;
    this.scene.add(sun);

    this.createRoom();
    this.createDecor();
    this.createWorkstations();
    this.createAgents();
    this.animate();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
  }

  private createRoom(): void {
    const scene = this.scene!;
    // Platform and floor
    this.box(scene, [18, 0.35, 13], '#c7b9a4', [0, -0.22, 0]);
    this.box(scene, [17.65, 0.08, 12.65], '#d9cbb7', [0, -0.015, 0]);

    // Wooden floor planks
    const plankMat = this.material('#c9b89f');
    for (let z = -5.8; z <= 5.8; z += 0.72) {
      const plank = this.addMesh(new THREE.BoxGeometry(17.45, 0.018, 0.68), plankMat, scene, [0, 0.035, z], false);
      plank.position.x = (Math.round((z + 6) * 2) % 2) * 0.42;
    }
    // Back wall and side returns, leaving a large open front for viewing
    this.box(scene, [18, 5.6, 0.28], '#e9e2d5', [0, 2.75, -6.25]);
    this.box(scene, [0.28, 5.6, 12.5], '#e4ddd0', [-8.85, 2.75, 0]);
    this.box(scene, [0.28, 5.6, 12.5], '#e4ddd0', [8.85, 2.75, 0]);

    // Wall trim
    this.box(scene, [18, 0.22, 0.34], '#b99b79', [0, 0.18, -6.05]);
    this.box(scene, [18, 0.16, 0.22], '#c7b69f', [0, 5.15, -6.1]);

    // Large back windows
    for (const x of [-5.8, -1.95, 1.95, 5.8]) {
      this.box(scene, [3.15, 2.25, 0.08], '#9fc4ce', [x, 3.55, -6.04]);
      this.box(scene, [3.3, 0.12, 0.16], '#f4eee2', [x, 2.4, -5.94]);
      this.box(scene, [3.3, 0.12, 0.16], '#f4eee2', [x, 4.7, -5.94]);
      this.box(scene, [0.12, 2.4, 0.16], '#f4eee2', [x - 1.62, 3.55, -5.94]);
      this.box(scene, [0.12, 2.4, 0.16], '#f4eee2', [x + 1.62, 3.55, -5.94]);
      this.box(scene, [0.07, 2.25, 0.18], '#f4eee2', [x, 3.55, -5.91]);
      this.box(scene, [3.15, 0.07, 0.18], '#f4eee2', [x, 3.55, -5.91]);
    }

    // Brand plaque
    this.box(scene, [3.25, 0.9, 0.18], '#314b50', [0, 5.0, -5.98]);
    this.box(scene, [2.75, 0.055, 0.035], '#d7b77c', [0, 5.18, -5.86]);
    const brand = new THREE.Group();
    brand.position.set(0, 4.98, -5.84);
    scene.add(brand);
    const letters = APP_CONFIG.brandName;
    letters.split('').forEach((_, i) => {
      const bar = this.box(brand, [0.12, 0.38, 0.025], '#f5e8cf', [(i - 3) * 0.31, 0, 0]);
      bar.rotation.z = i % 2 ? 0.04 : -0.04;
    });
  }

  private createDecor(): void {
    const scene = this.scene!;

    // Large area rug
    this.box(scene, [10.6, 0.045, 7.4], '#b9c6bd', [0, 0.075, 0.1]);
    this.box(scene, [10.25, 0.025, 7.05], '#d6d8c9', [0, 0.11, 0.1]);

    // Shelving on left wall
    const shelf = new THREE.Group();
    shelf.position.set(-8.35, 0, -2.2);
    this.box(shelf, [0.55, 3.1, 4.1], '#8b684d', [0, 1.58, 0]);
    for (const y of [0.55, 1.45, 2.35]) {
      this.box(shelf, [0.8, 0.12, 4.25], '#b58b63', [0.12, y, 0]);
    }
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 7; i++) {
        const colors = ['#557c83', '#d2a36e', '#8c9a79', '#bd8068', '#d8c7a5'];
        const book = this.box(shelf, [0.18, 0.55 + (i % 3) * 0.08, 0.42], colors[(i + row) % colors.length],
          [0.18, 0.9 + row * 0.9, -1.55 + i * 0.48]);
        book.rotation.z = (i % 2 ? 0.035 : -0.025);
      }
    }

    // Planters in the corners
    this.createPlant(scene, -7.15, 0.1, 4.8, 1.2);
    this.createPlant(scene, 7.1, 0.1, -4.9, 1.35);
    this.createPlant(scene, 7.1, 0.1, 4.8, 1.0);

    // Collaboration table and chairs at the right rear
    const meeting = new THREE.Group();
    meeting.position.set(5.8, 0, -2.7);
    this.box(meeting, [2.8, 0.18, 1.55], '#a77c57', [0, 1.05, 0]);
    for (const x of [-1.15, 1.15]) for (const z of [-0.55, 0.55]) {
      this.box(meeting, [0.13, 1.0, 0.13], '#654c3b', [x, 0.5, z]);
    }
    this.box(meeting, [0.9, 0.06, 0.55], '#e8dfcd', [0, 1.17, 0]);
    this.cylinder(meeting, 0.12, 0.12, 0.08, '#d3a45e', [0, 1.25, 0], 8);
    for (const x of [-1.85, 1.85]) {
      this.box(meeting, [0.85, 0.18, 0.85], '#6f7e78', [x, 0.65, 0]);
      this.box(meeting, [0.85, 0.65, 0.16], '#82938a', [x, 1.0, -0.32]);
    }

    // Wall clock
    this.cylinder(scene, 0.48, 0.48, 0.12, '#a77c57', [7.9, 4.35, -5.98], 12).rotation.x = Math.PI / 2;
    this.cylinder(scene, 0.39, 0.39, 0.13, '#f3ead8', [7.9, 4.35, -5.9], 12).rotation.x = Math.PI / 2;
  }

  private createPlant(parent: THREE.Object3D, x: number, y: number, z: number, scale: number): void {
    const plant = new THREE.Group();
    plant.position.set(x, y, z);
    plant.scale.setScalar(scale);
    parent.add(plant);
    this.cylinder(plant, 0.38, 0.3, 0.52, '#b97855', [0, 0.3, 0], 7);
    this.cylinder(plant, 0.37, 0.37, 0.08, '#d6a17a', [0, 0.57, 0], 7);
    this.cylinder(plant, 0.055, 0.07, 1.45, '#64815e', [0, 1.25, 0], 6);
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const leaf = this.sphere(plant, 0.32, i % 2 ? '#6e9672' : '#829f70',
        [Math.cos(angle) * 0.38, 1.2 + (i % 3) * 0.2, Math.sin(angle) * 0.38], 5);
      leaf.scale.set(0.65, 1.35, 0.45);
      leaf.rotation.z = Math.cos(angle) * 0.45;
      leaf.rotation.x = Math.sin(angle) * 0.4;
    }
    this.sphere(plant, 0.28, '#78956b', [0, 1.9, 0], 5);
  }

  private createWorkstations(): void {
    const specs = [
      { id: 'sales' as const, x: -4.2, z: -1.65, color: '#547f9b', label: 'SALES' },
      { id: 'inventory' as const, x: 0, z: -1.65, color: '#709477', label: 'INVENTORY' },
      { id: 'customer' as const, x: 4.2, z: -1.65, color: '#bd8063', label: 'CUSTOMER' },
      { id: 'manager' as const, x: 0, z: 2.35, color: '#8e7bab', label: 'MANAGER' }
    ];

    specs.forEach((spec, index) => {
      const desk = new THREE.Group();
      desk.position.set(spec.x, 0, spec.z);
      this.box(desk, [2.25, 0.18, 1.12], '#a77d59', [0, 1.12, 0]);
      this.box(desk, [2.12, 0.07, 1.0], '#c39a70', [0, 1.245, 0]);
      for (const dx of [-0.88, 0.88]) for (const dz of [-0.38, 0.38]) {
        this.box(desk, [0.13, 1.08, 0.13], '#654d3d', [dx, 0.55, dz]);
      }

      // Monitor, stand, keyboard and desk accessories
      this.box(desk, [0.12, 0.45, 0.12], '#4a5152', [0, 1.48, -0.35]);
      const screen = this.box(desk, [1.05, 0.72, 0.1], '#263d4b', [0, 1.91, -0.36]);
      this.box(desk, [0.94, 0.6, 0.025], '#355b68', [0, 1.91, -0.295]);
      this.box(desk, [0.72, 0.045, 0.28], '#d9d3c5', [0, 1.34, 0.22]);
      this.box(desk, [0.18, 0.035, 0.12], '#7d8580', [0.68, 1.34, 0.2]);
      this.cylinder(desk, 0.09, 0.09, 0.16, '#d2a15f', [-0.78, 1.34, 0.2], 8);

      // Small colored role plate at the front edge
      this.box(desk, [0.9, 0.12, 0.045], spec.color, [0, 1.12, 0.57]);

      // Office chair
      const chair = new THREE.Group();
      chair.position.set(spec.x, 0, spec.z + 1.35);
      this.box(chair, [0.95, 0.18, 0.85], '#647a79', [0, 0.82, 0]);
      this.box(chair, [0.95, 0.95, 0.18], '#82938a', [0, 1.32, 0.34]);
      this.box(chair, [0.12, 0.55, 0.12], '#555e5c', [0, 0.42, 0]);
      this.box(chair, [0.75, 0.1, 0.75], '#555e5c', [0, 0.12, 0]);
      this.scene!.add(chair);

      // Small floor mat under each workstation
      this.box(this.scene!, [2.8, 0.025, 3.0], index % 2 ? '#c4d0c6' : '#d2c7b5',
        [spec.x, 0.075, spec.z + 0.25]);
    });
  }

  private createAgents(): void {
    const specs = [
      {
        id: 'sales' as const,
        label: 'Sales Agent',
        x: -4.2,
        z: -0.45,
        color: '#547f9b',
        hair: '#493d37',
        skin: '#e6bd9b'
      },
      {
        id: 'inventory' as const,
        label: 'Inventory Agent',
        x: 0,
        z: -0.45,
        color: '#709477',
        hair: '#493d37',
        skin: '#dcae88'
      },
      {
        id: 'customer' as const,
        label: 'Customer Agent',
        x: 4.2,
        z: -0.45,
        color: '#bd8063',
        hair: '#453a35',
        skin: '#e9c29f'
      },
      {
        id: 'manager' as const,
        label: 'Manager Agent',
        x: 0,
        z: 3.55,
        color: '#8e7bab',
        hair: '#383331',
        skin: '#e8bd99'
      }
    ];

    specs.forEach((spec, index) => {
      const root = new THREE.Group();
      root.position.set(spec.x, 0, spec.z);
      this.scene!.add(root);

      // Label mengikuti avatar karena menjadi child dari root.
      const nameLabel = this.createAgentLabel(spec.label, spec.color);
      nameLabel.position.set(0, 2.65, 0);
      root.add(nameLabel);

      // Character body
      const torso = new THREE.Group();
      torso.position.y = 0.98;
      root.add(torso);
      this.cylinder(torso, 0.32, 0.4, 0.82, spec.color, [0, 0, 0], 7);
      this.box(torso, [0.48, 0.13, 0.12], '#eee5d5', [0, 0.24, 0.31]);
      this.box(torso, [0.16, 0.12, 0.035], '#d4a75f', [0, 0.24, 0.39]);

      // Neck and head
      this.cylinder(root, 0.12, 0.13, 0.18, spec.skin, [0, 1.48, 0], 7);
      const head = new THREE.Group();
      head.position.set(0, 1.78, 0);
      root.add(head);
      this.sphere(head, 0.34, spec.skin, [0, 0, 0], 7);
      this.sphere(head, 0.35, spec.hair, [0, 0.17, -0.035], 7).scale.set(1.0, 0.55, 0.95);
      this.sphere(head, 0.12, spec.hair, [-0.24, 0.08, 0.04], 6);
      // Face looks toward the monitor (negative Z)
      const eyeMat = this.material('#292d30');
      for (const x of [-0.105, 0.105]) {
        this.addMesh(new THREE.SphereGeometry(0.027, 6, 5), eyeMat, head, [x, -0.015, -0.315], false);
      }
      this.box(head, [0.075, 0.035, 0.035], '#a96f61', [0, -0.15, -0.326]);

      // Articulated arms
      const makeArm = (side: -1 | 1): THREE.Group => {
        const arm = new THREE.Group();
        arm.position.set(side * 0.37, 1.28, -0.02);
        root.add(arm);
        const upper = this.cylinder(arm, 0.12, 0.14, 0.48, spec.color, [0, -0.22, 0], 6);
        upper.rotation.z = side * -0.55;
        const forearm = new THREE.Group();
        forearm.position.set(side * 0.13, -0.43, -0.02);
        arm.add(forearm);
        const fore = this.cylinder(forearm, 0.095, 0.11, 0.43, spec.skin, [0, -0.2, -0.03], 6);
        fore.rotation.z = side * 0.35;
        this.sphere(forearm, 0.105, spec.skin, [side * 0.1, -0.42, -0.03], 6);
        return arm;
      };
      const leftArm = makeArm(-1);
      const rightArm = makeArm(1);

      // Legs and shoes
      const makeLeg = (side: -1 | 1): THREE.Group => {
        const leg = new THREE.Group();
        leg.position.set(side * 0.17, 0.68, 0.02);
        root.add(leg);
        this.cylinder(leg, 0.13, 0.15, 0.55, '#46535a', [0, -0.25, 0], 6);
        this.box(leg, [0.25, 0.13, 0.38], '#343d42', [0, -0.54, -0.1]);
        return leg;
      };
      const leftLeg = makeLeg(-1);
      const rightLeg = makeLeg(1);

      const screen = this.box(this.scene!, [0.9, 0.58, 0.035], '#263d4b',
        [spec.x, 2.02, spec.z - 1.56]);
      const screenMat = screen.material as THREE.MeshStandardMaterial;
      screenMat.emissive = new THREE.Color('#2b7280');
      screenMat.emissiveIntensity = 0.18;

      this.rigs.push({
        id: spec.id,
        root,
        torso,
        head,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
        screen,
        phase: index * 1.2
      });
    });
  }

  private createAgentLabel(text: string, color: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;

    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas 2D context tidak tersedia untuk label AI Agent.');
    }

    // Background label dengan sudut membulat.
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(8, 12, 496, 104, 22);
    context.fill();

    // Border tipis agar label tetap jelas di berbagai latar.
    context.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    context.lineWidth = 5;
    context.stroke();

    context.fillStyle = '#ffffff';
    context.font = 'bold 42px Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, 256, 65, 460);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      sizeAttenuation: true
    });
    this.materials.push(material);

    const sprite = new THREE.Sprite(material);
    sprite.scale.set(2.05, 0.52, 1);
    sprite.renderOrder = 10;

    return sprite;
  }

  private animate(): void {
    const tick = () => {
      this.frameId = requestAnimationFrame(tick);
      const t = this.clock.getElapsedTime();

      this.rigs.forEach(rig => {
        const working = this.agents.find(agent => agent.id === rig.id)?.status === 'working';
        const speed = working ? 8.5 : 1.5;
        const amount = working ? 0.42 : 0.07;
        const wave = t * speed + rig.phase;

        rig.root.position.y = Math.sin(wave * 0.5) * (working ? 0.035 : 0.012);
        rig.torso.rotation.z = Math.sin(wave * 0.45) * (working ? 0.045 : 0.012);
        rig.head.rotation.y = Math.sin(t * (working ? 2.6 : 0.55) + rig.phase) * 0.16;
        rig.head.rotation.x = working ? -0.12 + Math.sin(wave) * 0.04 : Math.sin(wave * 0.3) * 0.025;
        rig.leftArm.rotation.x = working ? -0.65 + Math.sin(wave) * amount : -0.16;
        rig.rightArm.rotation.x = working ? -0.65 + Math.sin(wave + Math.PI) * amount : -0.16;
        rig.leftArm.rotation.z = working ? -0.2 + Math.sin(wave * 0.8) * 0.15 : -0.08;
        rig.rightArm.rotation.z = working ? 0.2 + Math.sin(wave * 0.8 + 1) * 0.15 : 0.08;
        rig.leftLeg.rotation.x = working ? Math.sin(wave * 0.5) * 0.04 : 0;
        rig.rightLeg.rotation.x = working ? Math.sin(wave * 0.5 + Math.PI) * 0.04 : 0;

        const mat = rig.screen.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = working ? 1.15 + Math.sin(t * 7) * 0.25 : 0.18;
      });

      this.controls?.update();
      if (this.scene && this.camera) this.renderer?.render(this.scene, this.camera);
    };
    tick();
  }

  private resize(): void {
    if (!this.renderer || !this.camera) return;
    const canvas = this.canvasRef.nativeElement;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  ngOnDestroy(): void {
    if (this.pollId) clearInterval(this.pollId);
    cancelAnimationFrame(this.frameId);
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    this.scene?.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      } else if (object instanceof THREE.Sprite) {
        object.material.map?.dispose();
      }
    });
    this.materials.forEach(material => material.dispose());
    this.renderer?.dispose();
  }

  protected readonly APP_CONFIG = APP_CONFIG;
}
