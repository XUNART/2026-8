import * as THREE from 'three';

export const MAX_ATTRACTORS = 8;

/**
 * Custom ShaderMaterial for 28,000+ relativistic galaxy particles.
 * Supports spectral star classes (pinpoint blue-white giants vs warm nebula dust)
 * and velocity-coupled blackbody emission.
 */
export function createParticleMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: 1.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aHeat;
      attribute float aSeed;

      varying float vHeat;
      varying float vSeed;
      varying float vDepthFade;

      uniform float uPixelRatio;

      void main() {
        vHeat = aHeat;
        vSeed = aSeed;

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.0, -mvPosition.z);
        vDepthFade = clamp(160.0 / dist, 0.25, 1.0);

        // Pinpoint sharp stars + larger soft nebula knots
        float classScale = mix(0.75, 1.45, step(0.84, aSeed));
        gl_PointSize = clamp(aSize * classScale * uPixelRatio * (175.0 / dist), 1.2, 26.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vHeat;
      varying float vSeed;
      varying float vDepthFade;

      uniform float uTime;

      vec3 spectralPalette(float heat, float seed) {
        vec3 deepNebula = vec3(0.18, 0.28, 0.85);
        vec3 sapphireStar = vec3(0.36, 0.78, 1.0);
        vec3 solarAmber = vec3(1.0, 0.68, 0.22);
        vec3 hotCrimson = vec3(1.0, 0.32, 0.12);
        vec3 relativisticWhite = vec3(0.98, 0.99, 1.0);

        vec3 baseCold = mix(deepNebula, sapphireStar, smoothstep(0.1, 0.72, seed));
        vec3 mid = mix(baseCold, solarAmber, smoothstep(0.16, 0.56, heat));
        vec3 plasma = mix(mid, hotCrimson, smoothstep(0.54, 0.80, heat) * (1.0 - smoothstep(0.78, 0.98, heat)));
        return mix(plasma, relativisticWhite, smoothstep(0.76, 1.0, heat));
      }

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float r = length(uv) * 2.0;
        if (r > 1.0) discard;

        // Sharp optical diffraction core + soft Gaussian halo
        float sharpness = mix(11.0, 5.5, step(0.84, vSeed));
        float core = exp(-r * r * sharpness);
        float halo = pow(max(0.0, 1.0 - r), 2.8) * 0.36;
        float alpha = (core + halo) * vDepthFade;

        float twinkle = 0.90 + 0.10 * sin(uTime * 2.4 + vSeed * 57.0);
        vec3 col = spectralPalette(clamp(vHeat, 0.0, 1.0), vSeed) * twinkle;
        col *= mix(1.0, 1.95, smoothstep(0.45, 1.0, vHeat));

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Deep-space procedural cosmic backdrop sphere (faint galactic dust band + dark void gradient).
 */
export function createCosmicBackdropMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform float uTime;

      float hash(vec3 p) {
        return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
      }

      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n = mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
        return n;
      }

      void main() {
        // Subtle tilted galactic plane nebula band
        vec3 tilted = normalize(vec3(vDir.x, vDir.y * 0.85 + vDir.z * 0.35, vDir.z));
        float band = exp(-pow(tilted.y * 3.4, 2.0));

        float n1 = noise3(tilted * 4.2 + vec3(uTime * 0.005));
        float n2 = noise3(tilted * 9.5 - vec3(uTime * 0.003));
        float dust = smoothstep(0.32, 0.88, n1 * 0.65 + n2 * 0.35);

        vec3 voidCol = vec3(0.001, 0.001, 0.002);
        vec3 nebulaBlue = vec3(0.008, 0.010, 0.018);
        vec3 nebulaAmber = vec3(0.020, 0.011, 0.006);

        vec3 col = mix(voidCol, nebulaBlue, band * dust * 0.35);
        col = mix(col, nebulaAmber, band * pow(n2, 2.4) * 0.32);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

/**
 * Domain-warped volumetric-look Accretion Disk shader with Keplerian shear,
 * dark dust absorption lanes, and relativistic Doppler beaming.
 */
export function createAccretionDiskMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uSpin: { value: 1.0 },
      uInnerRadius: { value: 2.85 },
      uOuterRadius: { value: 20.5 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;

      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;

      uniform float uTime;
      uniform float uSpin;
      uniform float uInnerRadius;
      uniform float uOuterRadius;
      uniform float uOpacity;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float val = 0.0;
        float amp = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          val += amp * noise(p);
          p = rot * p * 2.08;
          amp *= 0.5;
        }
        return val;
      }

      void main() {
        float r = length(vLocalPos.xy);
        float normR = (r - uInnerRadius) / (uOuterRadius - uInnerRadius);
        if (normR < 0.0 || normR > 1.0) discard;

        float angle = atan(vLocalPos.y, vLocalPos.x);
        float spinDir = uSpin >= 0.0 ? 1.0 : -1.0;
        float speedMag = max(0.3, abs(uSpin));

        // Differential Keplerian rotation
        float omega = (2.8 / pow(max(normR + 0.11, 0.11), 1.3)) * spinDir * speedMag;
        float twistedAngle = angle - uTime * 0.52 * omega + log(normR + 0.18) * 5.8 * spinDir;

        // Seamless periodic angular coordinates
        vec2 ringCoord = vec2(cos(twistedAngle), sin(twistedAngle)) * (1.8 + normR * 4.5);
        float warp = fbm(ringCoord + vec2(normR * 6.0, uTime * 0.14));
        float filament = fbm(ringCoord * 2.4 + vec2(warp * 1.9, normR * 12.0 - uTime * 0.22));

        // Razor-fine concentric plasma shear bands & dust gaps
        float fineBands = 0.5 + 0.5 * sin(normR * 52.0 + warp * 7.5 - uTime * 2.2);
        float dustLane = smoothstep(0.18, 0.72, filament);
        float density = mix(filament, fineBands * dustLane, 0.45);

        // Relativistic Doppler beaming
        vec3 tangent = normalize(vec3(-vLocalPos.y * spinDir, 0.0, vLocalPos.x * spinDir));
        vec3 toCam = normalize(cameraPosition - vWorldPos);
        float doppler = dot(tangent, toCam);
        float beaming = pow(clamp(1.0 + doppler * 0.42, 0.38, 1.75), 1.65);

        // Smooth feathering at ISCO & outer edge
        float innerFade = smoothstep(0.0, 0.08, normR);
        float outerFade = pow(1.0 - smoothstep(0.18, 1.0, normR), 2.15);
        float intensity = innerFade * outerFade * (0.28 + 1.35 * density) * beaming;

        // Multi-stop astrophysical blackbody gradient
        vec3 iscoWhite = vec3(1.0, 0.97, 0.90);
        vec3 goldPlasma = vec3(1.0, 0.62, 0.18);
        vec3 crimsonDust = vec3(0.68, 0.14, 0.06);
        vec3 outerViolet = vec3(0.22, 0.10, 0.28);

        vec3 color = mix(iscoWhite, goldPlasma, smoothstep(0.03, 0.30, normR));
        color = mix(color, crimsonDust, smoothstep(0.30, 0.72, normR));
        color = mix(color, outerViolet, smoothstep(0.72, 1.0, normR));

        // Relativistic blueshift on approaching edge
        color = mix(color, vec3(0.72, 0.88, 1.0), clamp(doppler * 0.28 * (1.0 - normR * 0.8), 0.0, 0.42));

        float alpha = clamp(intensity * 0.86 * uOpacity, 0.0, 0.95);
        gl_FragColor = vec4(color * (1.05 + (1.0 - normR) * 1.1), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Pixel-perfect SDF Gravitational Lensing Billboard Shader (Interstellar Gargantua style).
 * Replaces coarse geometric toruses with smooth bent Einstein rings, photon sphere,
 * and Doppler-beamed lensing arcs.
 */
export function createLensingBillboardMaterial(isWhiteHole = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uSpin: { value: 1.0 },
      uIsWhiteHole: { value: isWhiteHole ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uSpin;
      uniform float uIsWhiteHole;

      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;

        float angle = atan(vUv.y, vUv.x);
        float spinDir = uSpin >= 0.0 ? 1.0 : -1.0;

        // Sharp photon sphere at r = 0.33 (just outside black shadow core)
        float shadowRadius = 0.32;
        float photonRing = exp(-pow((r - 0.345) * 34.0, 2.0)) * 1.65;
        // Secondary Einstein lensed upper/lower halo ring
        float einsteinArc = exp(-pow((r - 0.44) * 15.0, 2.0)) * (0.45 + 0.55 * pow(abs(sin(angle)), 1.6));
        // Broad soft gravitational corona
        float corona = exp(-max(0.0, r - shadowRadius) * 5.8) * 0.62;

        // Relativistic Doppler asymmetry along horizontal tangent
        float doppler = clamp(1.0 + cos(angle) * 0.42 * spinDir, 0.45, 1.55);
        float shimmer = 0.94 + 0.06 * sin(angle * 3.0 - uTime * 2.8 * spinDir);

        vec3 bhCoreCol = mix(vec3(1.0, 0.52, 0.14), vec3(1.0, 0.94, 0.84), clamp(photonRing, 0.0, 1.0));
        vec3 whCoreCol = mix(vec3(0.16, 0.72, 1.0), vec3(0.92, 0.99, 1.0), clamp(photonRing, 0.0, 1.0));
        vec3 col = mix(bhCoreCol, whCoreCol, uIsWhiteHole);

        // Mask inside event horizon shadow for black hole, brighten core for white hole
        float outsideShadow = smoothstep(shadowRadius - 0.018, shadowRadius + 0.018, r);
        float whCore = (1.0 - smoothstep(0.0, shadowRadius, r)) * uIsWhiteHole * 1.4;

        float totalLight = ((photonRing + einsteinArc) * doppler * shimmer + corona) * outsideShadow + whCore;
        float edgeFade = 1.0 - smoothstep(0.75, 1.0, r);

        float alpha = clamp(totalLight * edgeFade, 0.0, 1.0);
        if (alpha < 0.005) discard;

        gl_FragColor = vec4(col * 1.4, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Real-time Spacetime Curvature Tensor Field Grid Shader.
 * Renders geodesic lines + gravitational potential contour rings + propagating wave ripples.
 */
export function createSpacetimeGridMaterial(): THREE.ShaderMaterial {
  const initialAttractors = Array.from({ length: MAX_ATTRACTORS }, () => new THREE.Vector4(0, 0, 0, 0));

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uAttractors: { value: initialAttractors },
      uAttractorCount: { value: 1 },
      uPulseOrigin: { value: new THREE.Vector3(0, 0, 0) },
      uPulseAge: { value: 99.0 },
      uOpacity: { value: 0.9 },
    },
    vertexShader: /* glsl */ `
      uniform vec4 uAttractors[${MAX_ATTRACTORS}];
      uniform int uAttractorCount;
      uniform vec3 uPulseOrigin;
      uniform float uPulseAge;

      varying vec3 vWorldPos;
      varying float vCurvature;
      varying float vWave;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float totalDepression = 0.0;

        for (int i = 0; i < ${MAX_ATTRACTORS}; i++) {
          if (i >= uAttractorCount) break;
          vec4 att = uAttractors[i];
          vec2 d = worldPos.xz - att.xz;
          float dist = length(d);
          float strength = att.w;
          float well = strength / (pow(dist * 0.34, 1.35) + 1.15);
          totalDepression += clamp(well, -10.0, 16.5);
        }

        float waveDist = length(worldPos.xz - uPulseOrigin.xz);
        float rippleRadius = uPulseAge * 26.0;
        float rippleEnvelope = exp(-pow((waveDist - rippleRadius) * 0.24, 2.0)) * exp(-uPulseAge * 0.85);
        float waveOffset = sin((waveDist - rippleRadius) * 1.45) * rippleEnvelope * 1.9;

        worldPos.y -= totalDepression;
        worldPos.y += waveOffset;

        vWorldPos = worldPos.xyz;
        vCurvature = clamp(abs(totalDepression) / 11.5, 0.0, 1.0);
        vWave = clamp(abs(rippleEnvelope) * 1.65, 0.0, 1.0);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying float vCurvature;
      varying float vWave;

      uniform float uOpacity;

      void main() {
        float radial = length(vWorldPos.xz);
        float edgeFade = 1.0 - smoothstep(40.0, 74.0, radial);
        if (edgeFade <= 0.01) discard;

        // Sub-pixel anti-aliased Cartesian geodesic grid
        vec2 coord = vWorldPos.xz * 0.38;
        vec2 grid = abs(fract(coord - 0.5) - 0.5) / fwidth(coord);
        float line = min(grid.x, grid.y);
        float gridAlpha = 1.0 - min(line, 1.0);

        // Major sector lines
        vec2 majorCoord = vWorldPos.xz * 0.095;
        vec2 majorGrid = abs(fract(majorCoord - 0.5) - 0.5) / fwidth(majorCoord);
        float majorLine = 1.0 - min(min(majorGrid.x, majorGrid.y), 1.0);

        // Gravitational potential contour lines based on well depth
        float contourPhase = vCurvature * 10.0;
        float contour = abs(fract(contourPhase - 0.5) - 0.5) / max(fwidth(contourPhase), 0.001);
        float contourLine = (1.0 - min(contour, 1.0)) * smoothstep(0.08, 0.45, vCurvature);

        vec3 flatSpace = vec3(0.11, 0.13, 0.17);
        vec3 deepWell = vec3(0.98, 0.56, 0.16);
        vec3 waveCyan = vec3(0.32, 0.86, 1.0);

        vec3 col = mix(flatSpace, deepWell, vCurvature);
        col = mix(col, waveCyan, vWave * 0.88);

        float alpha = (gridAlpha * 0.14 + majorLine * 0.24 + contourLine * 0.30 + vWave * 0.24) * edgeFade * uOpacity;
        if (alpha < 0.01) discard;

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Builds a refined multi-part 3D Singularity Assembly (THREE.Group):
 * 1. Pitch-black Event Horizon occlusion sphere (or radiant white hole sphere)
 * 2. Smooth SDF Gravitational Lensing Billboard (Photon Sphere + Einstein Ring)
 * 3. Outer Fresnel Spacetime Distortion Shell
 * 4. Subtle equatorial relativistic spin ring
 */
export function createSingularityGroup(isWhiteHole: boolean, baseRadius: number): {
  group: THREE.Group;
  lensingBillboard: THREE.Mesh;
  lensingMaterial: THREE.ShaderMaterial;
  spinRing: THREE.Mesh;
} {
  const group = new THREE.Group();

  // 1. Event Horizon Shadow Core
  const coreGeo = new THREE.SphereGeometry(baseRadius * 0.98, 48, 48);
  const coreMat = new THREE.MeshBasicMaterial({
    color: isWhiteHole ? 0xe0f8ff : 0x000000,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.renderOrder = 1;
  group.add(coreMesh);

  // 2. Camera-facing SDF Lensing & Photon Ring Billboard
  const billboardSize = baseRadius * 6.2;
  const billboardGeo = new THREE.PlaneGeometry(billboardSize, billboardSize);
  const lensingMaterial = createLensingBillboardMaterial(isWhiteHole);
  const lensingBillboard = new THREE.Mesh(billboardGeo, lensingMaterial);
  lensingBillboard.renderOrder = 2;
  group.add(lensingBillboard);

  // 3. Outer Spacetime Distortion Shell
  const distortionGeo = new THREE.SphereGeometry(baseRadius * 1.16, 40, 40);
  const distortionMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(isWhiteHole ? 0x38bdf8 : 0xf59e0b) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      uniform vec3 uColor;
      void main() {
        float fresnel = pow(clamp(1.0 - abs(dot(vNormal, vViewDir)), 0.0, 1.0), 4.0);
        gl_FragColor = vec4(uColor * 1.5, fresnel * 0.65);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
  });
  const distortionMesh = new THREE.Mesh(distortionGeo, distortionMat);
  group.add(distortionMesh);

  // 4. Fine equatorial relativistic frame-dragging ring
  const spinRingGeo = new THREE.RingGeometry(baseRadius * 1.18, baseRadius * 1.24, 96);
  spinRingGeo.rotateX(-Math.PI / 2);
  const spinRingMat = new THREE.MeshBasicMaterial({
    color: isWhiteHole ? 0x7dd3fc : 0xfef3c7,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const spinRing = new THREE.Mesh(spinRingGeo, spinRingMat);
  group.add(spinRing);

  return { group, lensingBillboard, lensingMaterial, spinRing };
}
