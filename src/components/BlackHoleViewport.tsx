import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CosmicAudioEngine } from '../audio/cosmicAudio';
import { GalaxyPhysicsEngine } from '../simulation/physics';
import {
  createAccretionDiskMaterial,
  createCosmicBackdropMaterial,
  createParticleMaterial,
  createSingularityGroup,
  createSpacetimeGridMaterial,
  MAX_ATTRACTORS,
} from '../simulation/shaders';
import {
  GalaxyPreset,
  SandboxTool,
  SimulationMetrics,
  SimulationParams,
} from '../simulation/types';

export interface BlackHoleViewportHandle {
  loadPreset: (preset: GalaxyPreset) => void;
  resetGalaxy: () => void;
  clearExtraAttractors: () => void;
  captureScreenshot: () => void;
  setCameraView: (view: 'oblique' | 'top' | 'edge') => void;
  toggleAudio: () => boolean;
}

interface BlackHoleViewportProps {
  tool: SandboxTool;
  params: SimulationParams;
  onMetricsUpdate: (metrics: SimulationMetrics) => void;
}

// Pre-allocated math helpers outside the render loop (Zero GC)
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _hitPoint = new THREE.Vector3();
const _orbitalPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _camTargetPos = new THREE.Vector3(0, 92, 92);
const _camLookTarget = new THREE.Vector3(0, 0, 0);

interface SingularityVisual {
  group: THREE.Group;
  lensingBillboard: THREE.Mesh;
  lensingMaterial: THREE.ShaderMaterial;
  spinRing: THREE.Mesh;
}

export const BlackHoleViewport = React.forwardRef<
  BlackHoleViewportHandle,
  BlackHoleViewportProps
>(({ tool, params, onMetricsUpdate }, ref) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const toolRef = useRef<SandboxTool>(tool);
  const paramsRef = useRef<SimulationParams>(params);
  const onMetricsRef = useRef(onMetricsUpdate);

  toolRef.current = tool;
  paramsRef.current = params;
  onMetricsRef.current = onMetricsUpdate;

  const physicsRef = useRef<GalaxyPhysicsEngine | null>(null);
  const audioRef = useRef<CosmicAudioEngine | null>(null);
  const syncVisualsRef = useRef<(() => void) | null>(null);
  const cameraTransitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(0, 92, 92),
    target: new THREE.Vector3(0, 0, 0),
  });
  const captureFnRef = useRef<(() => void) | null>(null);

  useImperativeHandle(ref, () => ({
    loadPreset: (preset: GalaxyPreset) => {
      if (!physicsRef.current) return;
      physicsRef.current.loadPreset(preset);
      syncVisualsRef.current?.();
      if (preset === 'quasar_jets') {
        cameraTransitionRef.current = {
          active: true,
          pos: new THREE.Vector3(0, 56, 112),
          target: new THREE.Vector3(0, 0, 0),
        };
      } else {
        cameraTransitionRef.current = {
          active: true,
          pos: new THREE.Vector3(0, 92, 92),
          target: new THREE.Vector3(0, 0, 0),
        };
      }
    },
    resetGalaxy: () => {
      if (!physicsRef.current) return;
      physicsRef.current.loadPreset(physicsRef.current.currentPreset);
      syncVisualsRef.current?.();
    },
    clearExtraAttractors: () => {
      if (!physicsRef.current) return;
      const list = physicsRef.current.attractors;
      if (list.length > 1) {
        physicsRef.current.attractors = [list[0]];
        syncVisualsRef.current?.();
      }
    },
    captureScreenshot: () => {
      captureFnRef.current?.();
    },
    setCameraView: (view: 'oblique' | 'top' | 'edge') => {
      if (view === 'top') {
        cameraTransitionRef.current = {
          active: true,
          pos: new THREE.Vector3(0, 128, 0.8),
          target: new THREE.Vector3(0, 0, 0),
        };
      } else if (view === 'edge') {
        cameraTransitionRef.current = {
          active: true,
          pos: new THREE.Vector3(0, 6.5, 118),
          target: new THREE.Vector3(0, 0, 0),
        };
      } else {
        cameraTransitionRef.current = {
          active: true,
          pos: new THREE.Vector3(0, 92, 92),
          target: new THREE.Vector3(0, 0, 0),
        };
      }
    },
    toggleAudio: () => {
      if (!audioRef.current) {
        audioRef.current = new CosmicAudioEngine();
      }
      return audioRef.current.toggle();
    },
  }));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const physics = new GalaxyPhysicsEngine();
    physicsRef.current = physics;
    const audio = audioRef.current ?? new CosmicAudioEngine();
    audioRef.current = audio;

    // 1. Software-WebGL guard (detect from GPU renderer string)
    const isSoftwareGl = (() => {
      const glProbe = document.createElement('canvas').getContext('webgl2');
      if (!glProbe) return true;
      const ext = glProbe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : glProbe.RENDERER;
      const gpu = String(glProbe.getParameter(param));
      glProbe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 2. Scene, Camera & Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x010102);
    scene.fog = new THREE.FogExp2(0x010102, 0.0014);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 700);
    camera.position.copy(_camTargetPos);
    camera.lookAt(_camLookTarget);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    container.appendChild(renderer.domElement);

    // 3. Studio Environment Reflection
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0x4a5568, 0x090604, 0.35);
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight(0xffe0b2, 1.25);
    keyLight.position.set(24, 32, 18);
    scene.add(keyLight);

    // 4. OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 8;
    controls.maxDistance = 132;
    controls.maxPolarAngle = Math.PI * 0.92;
    controls.target.set(0, 0, 0);

    controls.addEventListener('start', () => {
      cameraTransitionRef.current.active = false;
    });

    // 5. Deep-Space Procedural Nebula Sky Sphere & Distant Starfield
    const skyGeo = new THREE.SphereGeometry(340, 32, 24);
    const skyMat = createCosmicBackdropMaterial();
    const skySphere = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skySphere);

    const bgStarCount = 3400;
    const bgPositions = new Float32Array(bgStarCount * 3);
    const bgColors = new Float32Array(bgStarCount * 3);
    for (let i = 0; i < bgStarCount; i++) {
      const i3 = i * 3;
      const r = 165 + Math.random() * 145;
      const cosPhi = Math.random() * 2 - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      const theta = Math.random() * Math.PI * 2;
      bgPositions[i3] = r * sinPhi * Math.cos(theta);
      bgPositions[i3 + 1] = r * cosPhi;
      bgPositions[i3 + 2] = r * sinPhi * Math.sin(theta);

      const tint = 0.45 + Math.random() * 0.55;
      const warmShift = Math.random();
      bgColors[i3] = tint * (warmShift > 0.7 ? 1.0 : 0.78);
      bgColors[i3 + 1] = tint * 0.86;
      bgColors[i3 + 2] = tint * (warmShift < 0.35 ? 1.0 : 0.82);
    }
    const bgGeo = new THREE.BufferGeometry();
    bgGeo.setAttribute('position', new THREE.BufferAttribute(bgPositions, 3));
    bgGeo.setAttribute('color', new THREE.BufferAttribute(bgColors, 3));
    const bgMat = new THREE.PointsMaterial({
      size: 0.62,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const bgStars = new THREE.Points(bgGeo, bgMat);
    scene.add(bgStars);

    // 6. Main 28,000-Particle Galaxy BufferGeometry
    const particleGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(physics.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const sizeAttr = new THREE.BufferAttribute(physics.sizes, 1);
    sizeAttr.setUsage(THREE.DynamicDrawUsage);
    const heatAttr = new THREE.BufferAttribute(physics.heats, 1);
    heatAttr.setUsage(THREE.DynamicDrawUsage);
    const seedAttr = new THREE.BufferAttribute(physics.seeds, 1);

    particleGeo.setAttribute('position', posAttr);
    particleGeo.setAttribute('aSize', sizeAttr);
    particleGeo.setAttribute('aHeat', heatAttr);
    particleGeo.setAttribute('aSeed', seedAttr);

    const particleMat = createParticleMaterial();
    particleMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    const galaxyPoints = new THREE.Points(particleGeo, particleMat);
    galaxyPoints.frustumCulled = false;
    scene.add(galaxyPoints);

    // 7. Primary Domain-Warped Accretion Disk + Secondary Lensed Halo Disk
    const diskGeo = new THREE.RingGeometry(2.85, 20.5, 160, 20);
    const diskMat = createAccretionDiskMaterial();
    const accretionDisk = new THREE.Mesh(diskGeo, diskMat);
    accretionDisk.rotation.x = -Math.PI / 2;
    scene.add(accretionDisk);

    const lensedDiskGeo = new THREE.RingGeometry(2.8, 6.4, 128, 6);
    const lensedDiskMat = createAccretionDiskMaterial();
    lensedDiskMat.uniforms.uInnerRadius.value = 2.8;
    lensedDiskMat.uniforms.uOuterRadius.value = 6.4;
    lensedDiskMat.uniforms.uOpacity.value = 0.34;
    const lensedDisk = new THREE.Mesh(lensedDiskGeo, lensedDiskMat);
    scene.add(lensedDisk);

    // 8. Spacetime Curvature Tensor Field Grid
    const gridGeo = new THREE.PlaneGeometry(148, 148, 128, 128);
    gridGeo.rotateX(-Math.PI / 2);
    const gridMat = createSpacetimeGridMaterial();
    const spacetimeGrid = new THREE.Mesh(gridGeo, gridMat);
    spacetimeGrid.position.y = -7.2;
    scene.add(spacetimeGrid);

    // 9. Dual-Ring Precision Placement Reticle on Orbital Plane
    const reticleGroup = new THREE.Group();
    const reticleOuterGeo = new THREE.RingGeometry(1.65, 1.82, 48);
    reticleOuterGeo.rotateX(-Math.PI / 2);
    const reticleOuterMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const reticleInnerGeo = new THREE.RingGeometry(0.45, 0.56, 32);
    reticleInnerGeo.rotateX(-Math.PI / 2);
    const reticleInnerMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    reticleGroup.add(new THREE.Mesh(reticleOuterGeo, reticleOuterMat));
    reticleGroup.add(new THREE.Mesh(reticleInnerGeo, reticleInnerMat));
    reticleGroup.visible = false;
    scene.add(reticleGroup);

    // 10. Dynamic Singularity Visuals Map
    const singularityVisuals = new Map<number, SingularityVisual>();
    const syncSingularityVisuals = () => {
      const activeIds = new Set(physics.attractors.map((a) => a.id));

      for (const [id, vis] of singularityVisuals.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(vis.group);
          vis.group.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.geometry.dispose();
              if (Array.isArray(obj.material)) {
                obj.material.forEach((m) => m.dispose());
              } else {
                obj.material.dispose();
              }
            }
          });
          singularityVisuals.delete(id);
        }
      }

      for (const att of physics.attractors) {
        if (!singularityVisuals.has(att.id)) {
          const built = createSingularityGroup(att.type === 'whitehole', att.radius);
          scene.add(built.group);
          singularityVisuals.set(att.id, built);
        }
      }
    };
    syncSingularityVisuals();
    syncVisualsRef.current = syncSingularityVisuals;

    // 11. Post-Processing Bloom (GPU only)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        paramsRef.current.bloomIntensity,
        0.52,
        0.24
      );
      composer.addPass(bloomPass);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 12. Pointer Interaction on Orbital Plane
    let isDrawingStars = false;
    let lastStarSpawnTime = 0;

    const getOrbitalHit = (clientX: number, clientY: number): boolean => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hit = _raycaster.ray.intersectPlane(_orbitalPlane, _hitPoint);
      return hit !== null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const activeTool = toolRef.current;
      if (activeTool === 'orbit') return;
      if (!getOrbitalHit(e.clientX, e.clientY)) return;

      if (activeTool === 'spawn_stars') {
        isDrawingStars = true;
        physics.injectStarCluster(_hitPoint.x, 0, _hitPoint.z, 620);
        sizeAttr.needsUpdate = true;
        heatAttr.needsUpdate = true;
        audio.playInteractionTone('stars');
      } else if (activeTool === 'place_blackhole') {
        const added = physics.addAttractor('blackhole', _hitPoint.x, 0, _hitPoint.z);
        if (added) {
          syncSingularityVisuals();
          audio.playInteractionTone('blackhole');
        }
      } else if (activeTool === 'place_whitehole') {
        const added = physics.addAttractor('whitehole', _hitPoint.x, 0, _hitPoint.z);
        if (added) {
          syncSingularityVisuals();
          audio.playInteractionTone('whitehole');
        }
      } else if (activeTool === 'gravity_pulse') {
        physics.triggerGravityPulse(_hitPoint.x, 0, _hitPoint.z, 26.0);
        gridMat.uniforms.uPulseOrigin.value.set(_hitPoint.x, 0, _hitPoint.z);
        gridMat.uniforms.uPulseAge.value = 0.0;
        audio.playInteractionTone('pulse');
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const activeTool = toolRef.current;
      if (activeTool === 'orbit') {
        reticleGroup.visible = false;
        return;
      }

      if (getOrbitalHit(e.clientX, e.clientY)) {
        reticleGroup.visible = true;
        reticleGroup.position.set(_hitPoint.x, 0.05, _hitPoint.z);
        if (activeTool === 'place_whitehole') {
          reticleOuterMat.color.setHex(0x38bdf8);
          reticleInnerMat.color.setHex(0xe0f2fe);
        } else if (activeTool === 'gravity_pulse') {
          reticleOuterMat.color.setHex(0x22d3ee);
          reticleInnerMat.color.setHex(0xa5f3fc);
        } else {
          reticleOuterMat.color.setHex(0xf59e0b);
          reticleInnerMat.color.setHex(0xfef3c7);
        }

        if (isDrawingStars && activeTool === 'spawn_stars') {
          const now = performance.now();
          if (now - lastStarSpawnTime > 80) {
            lastStarSpawnTime = now;
            physics.injectStarCluster(_hitPoint.x, 0, _hitPoint.z, 280);
            sizeAttr.needsUpdate = true;
            heatAttr.needsUpdate = true;
          }
        }
      } else {
        reticleGroup.visible = false;
      }
    };

    const handlePointerUp = () => {
      isDrawingStars = false;
    };

    const handlePointerLeave = () => {
      isDrawingStars = false;
      reticleGroup.visible = false;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', handlePointerDown);
    domEl.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    domEl.addEventListener('pointerleave', handlePointerLeave);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    domEl.addEventListener('webglcontextlost', handleContextLost);
    domEl.addEventListener('webglcontextrestored', handleContextRestored);

    captureFnRef.current = () => {
      if (composer && !isSoftwareGl) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
      const dataUrl = renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `blackhole-galaxy-${Date.now()}.png`;
      a.click();
    };

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
      if (bloomPass) bloomPass.resolution.set(w, h);
      particleMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    };
    window.addEventListener('resize', handleResize);

    // 13. Main Loop (Software-WebGL paced + GPU rAF)
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let elapsedSim = 0;
    let frameCounter = 0;
    let fpsAccumulator = 0;
    let currentFps = 60;
    let lastMetricsEmit = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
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

    function tick() {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.05);
      const currentParams = paramsRef.current;
      const activeTool = toolRef.current;

      controls.enableRotate = activeTool === 'orbit';
      controls.autoRotate = !isSoftwareGl && currentParams.autoRotate && activeTool === 'orbit';
      controls.autoRotateSpeed = 0.55;

      if (cameraTransitionRef.current.active) {
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          cameraTransitionRef.current.pos.x,
          4.5,
          delta
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          cameraTransitionRef.current.pos.y,
          4.5,
          delta
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          cameraTransitionRef.current.pos.z,
          4.5,
          delta
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          cameraTransitionRef.current.target.x,
          5.0,
          delta
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          cameraTransitionRef.current.target.y,
          5.0,
          delta
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          cameraTransitionRef.current.target.z,
          5.0,
          delta
        );
        if (camera.position.distanceTo(cameraTransitionRef.current.pos) < 0.08) {
          cameraTransitionRef.current.active = false;
        }
      }
      controls.update();

      physics.step(delta, currentParams);
      elapsedSim += delta * (currentParams.timeScale > 0 ? currentParams.timeScale : 0.08);

      posAttr.needsUpdate = true;
      heatAttr.needsUpdate = true;

      particleMat.uniforms.uTime.value = elapsedSim;
      skyMat.uniforms.uTime.value = elapsedSim;
      diskMat.uniforms.uTime.value = elapsedSim;
      diskMat.uniforms.uSpin.value = currentParams.spin;
      lensedDiskMat.uniforms.uTime.value = elapsedSim;
      lensedDiskMat.uniforms.uSpin.value = currentParams.spin;

      const primary = physics.attractors[0];
      const showDisk = currentParams.showAccretionDisk && primary !== undefined;
      accretionDisk.visible = showDisk;
      lensedDisk.visible = showDisk;
      if (primary && showDisk) {
        accretionDisk.position.set(primary.x, primary.y, primary.z);
        lensedDisk.position.set(primary.x, primary.y, primary.z);
        lensedDisk.lookAt(camera.position);
      }

      const gridAttractors = gridMat.uniforms.uAttractors.value as THREE.Vector4[];
      const attCount = Math.min(physics.attractors.length, MAX_ATTRACTORS);
      gridMat.uniforms.uAttractorCount.value = attCount;
      gridMat.uniforms.uPulseAge.value += delta;
      spacetimeGrid.visible = currentParams.showSpacetimeGrid;

      for (let i = 0; i < attCount; i++) {
        const att = physics.attractors[i];
        const vis = singularityVisuals.get(att.id);
        if (vis) {
          vis.group.position.set(att.x, att.y, att.z);
          vis.lensingBillboard.lookAt(camera.position);
          vis.lensingMaterial.uniforms.uTime.value = elapsedSim;
          vis.lensingMaterial.uniforms.uSpin.value = currentParams.spin;
          vis.spinRing.rotation.z +=
            delta * (att.type === 'whitehole' ? -1.4 : 1.1) * currentParams.spin;
        }
        const signedStrength =
          att.type === 'blackhole'
            ? (att.mass / 55.0) * currentParams.gravity
            : -(att.mass / 65.0) * currentParams.gravity;
        gridAttractors[i].set(att.x, att.y, att.z, signedStrength);
      }

      if (bloomPass) {
        bloomPass.strength = currentParams.bloomIntensity;
      }

      audio.modulateByEnergy(physics.peakSpeed);
      bgStars.rotation.y += delta * 0.006;
      reticleGroup.rotation.y += delta * 0.8;

      if (isSoftwareGl || !composer) {
        renderer.render(scene, camera);
      } else {
        composer.render();
      }

      frameCounter++;
      fpsAccumulator += delta;
      if (fpsAccumulator >= 0.5) {
        currentFps = Math.round(frameCounter / fpsAccumulator);
        frameCounter = 0;
        fpsAccumulator = 0;
      }

      const now = performance.now();
      if (now - lastMetricsEmit > 160) {
        lastMetricsEmit = now;
        let bhCount = 0;
        let whCount = 0;
        let massSum = 0;
        for (const a of physics.attractors) {
          if (a.type === 'blackhole') bhCount++;
          else whCount++;
          massSum += a.mass;
        }
        onMetricsRef.current({
          activeParticles: physics.count,
          singularityCount: bhCount,
          whiteHoleCount: whCount,
          totalMassSolar: Math.round(massSum * 1.25),
          absorbedCount: physics.absorbedCount,
          peakSpeedC: Math.min(0.99, Number((physics.peakSpeed / 38.0).toFixed(2))),
          fps: currentFps,
        });
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);

      domEl.removeEventListener('pointerdown', handlePointerDown);
      domEl.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      domEl.removeEventListener('pointerleave', handlePointerLeave);
      domEl.removeEventListener('webglcontextlost', handleContextLost);
      domEl.removeEventListener('webglcontextrestored', handleContextRestored);
      window.removeEventListener('resize', handleResize);

      controls.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      bgGeo.dispose();
      bgMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      diskGeo.dispose();
      diskMat.dispose();
      lensedDiskGeo.dispose();
      lensedDiskMat.dispose();
      gridGeo.dispose();
      gridMat.dispose();
      reticleOuterGeo.dispose();
      reticleOuterMat.dispose();
      reticleInnerGeo.dispose();
      reticleInnerMat.dispose();

      for (const vis of singularityVisuals.values()) {
        vis.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material.dispose();
          }
        });
      }
      singularityVisuals.clear();

      if (composer) composer.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#010102]">
      <div
        ref={mountRef}
        className={`w-full h-full ${
          tool === 'orbit' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
        }`}
      />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#010102]/95 text-slate-200 z-30">
          <div className="max-w-md px-6 py-5 border border-white/15 bg-[#090c14] text-center">
            <h2 className="font-display text-sm font-semibold text-white mb-2">
              WebGL 渲染上下文已暂停
            </h2>
            <p className="text-micro text-slate-400">
              图形硬件资源正在恢复中，若长时间未恢复请刷新页面重新初始化引力沙盒。
            </p>
          </div>
        </div>
      )}
    </div>
  );
});

BlackHoleViewport.displayName = 'BlackHoleViewport';
