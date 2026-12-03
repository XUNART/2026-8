import { AttractorBody, GalaxyPreset, SimulationParams } from './types';

export const PARTICLE_COUNT = 28000;

export class GalaxyPhysicsEngine {
  public readonly count = PARTICLE_COUNT;
  public readonly positions: Float32Array;
  public readonly velocities: Float32Array;
  public readonly sizes: Float32Array;
  public readonly heats: Float32Array;
  public readonly seeds: Float32Array;

  public attractors: AttractorBody[] = [];
  public absorbedCount = 0;
  public peakSpeed = 0;
  public currentPreset: GalaxyPreset = 'binary_merger';

  private nextAttractorId = 1;

  constructor() {
    this.positions = new Float32Array(this.count * 3);
    this.velocities = new Float32Array(this.count * 3);
    this.sizes = new Float32Array(this.count);
    this.heats = new Float32Array(this.count);
    this.seeds = new Float32Array(this.count);

    this.loadPreset('binary_merger');
  }

  public loadPreset(preset: GalaxyPreset): void {
    this.currentPreset = preset;
    this.absorbedCount = 0;
    this.attractors = [];
    this.nextAttractorId = 1;

    if (preset === 'spiral_accretion') {
      this.attractors.push({
        id: this.nextAttractorId++,
        type: 'blackhole',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        mass: 520,
        radius: 2.35,
        fixed: true,
      });
      this.seedSpiralGalaxy(520, 4.5, 44, 2.2, 2);
    } else if (preset === 'binary_merger') {
      const m1 = 360;
      const m2 = 280;
      const sep = 15.0;
      // Circular binary orbital speed
      const v1 = Math.sqrt((0.12 * m2) / sep) * 3.1;
      const v2 = Math.sqrt((0.12 * m1) / sep) * 3.1;

      this.attractors.push(
        {
          id: this.nextAttractorId++,
          type: 'blackhole',
          x: -sep * 0.44,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: v1,
          mass: m1,
          radius: 1.95,
          fixed: false,
        },
        {
          id: this.nextAttractorId++,
          type: 'blackhole',
          x: sep * 0.56,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: -v2,
          mass: m2,
          radius: 1.75,
          fixed: false,
        }
      );
      this.seedSpiralGalaxy(m1 + m2, 6.0, 48, 2.8, 3);
    } else if (preset === 'spherical_collapse') {
      this.attractors.push({
        id: this.nextAttractorId++,
        type: 'blackhole',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        mass: 620,
        radius: 2.45,
        fixed: true,
      });
      this.seedSphericalHalo(620, 7.0, 42.0);
    } else if (preset === 'quasar_jets') {
      this.attractors.push({
        id: this.nextAttractorId++,
        type: 'blackhole',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        mass: 680,
        radius: 2.5,
        fixed: true,
      });
      this.seedQuasarSystem(680);
    }
  }

  private seedSpiralGalaxy(
    centralMass: number,
    minR: number,
    maxR: number,
    thickness: number,
    arms: number
  ): void {
    const G = 0.085;
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      const u = Math.random();
      const r = minR + Math.pow(u, 1.35) * (maxR - minR);
      const armIndex = i % arms;
      const armOffset = (armIndex / arms) * Math.PI * 2;
      const spiralTightness = 0.28;
      const scatter = (Math.random() - 0.5) * (0.45 + (r / maxR) * 0.85);
      const theta = armOffset + r * spiralTightness + scatter;

      const ySpread = (Math.random() - 0.5) * thickness * (0.35 + (r / maxR) * 0.9);
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;

      this.positions[i3] = x;
      this.positions[i3 + 1] = ySpread;
      this.positions[i3 + 2] = z;

      // Keplerian circular orbital velocity v = sqrt(G * M / r)
      const orbitalSpeed = Math.sqrt((G * centralMass) / Math.max(r, 1.5)) * (0.94 + Math.random() * 0.14);
      // Tangent vector (-sin(theta), 0, cos(theta))
      this.velocities[i3] = -Math.sin(theta) * orbitalSpeed;
      this.velocities[i3 + 1] = (Math.random() - 0.5) * 0.35;
      this.velocities[i3 + 2] = Math.cos(theta) * orbitalSpeed;

      this.sizes[i] = 0.8 + Math.pow(Math.random(), 2.4) * 2.5;
      this.seeds[i] = Math.random();
      this.heats[i] = Math.max(0.08, Math.min(0.95, 1.0 - (r - minR) / (maxR * 0.9)));
    }
  }

  private seedSphericalHalo(centralMass: number, minR: number, maxR: number): void {
    const G = 0.085;
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      const r = minR + Math.pow(Math.random(), 0.95) * (maxR - minR);
      const cosPhi = Math.random() * 2 - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      const theta = Math.random() * Math.PI * 2;

      const x = r * sinPhi * Math.cos(theta);
      const y = r * cosPhi * 0.72;
      const z = r * sinPhi * Math.sin(theta);

      this.positions[i3] = x;
      this.positions[i3 + 1] = y;
      this.positions[i3 + 2] = z;

      // Slight sub-Keplerian tangential spin so the halo collapses into an accretion disk
      const vOrb = Math.sqrt((G * centralMass) / Math.max(r, 2.0)) * 0.72;
      const horizR = Math.max(0.01, Math.sqrt(x * x + z * z));
      this.velocities[i3] = (-z / horizR) * vOrb;
      this.velocities[i3 + 1] = (Math.random() - 0.5) * 0.6;
      this.velocities[i3 + 2] = (x / horizR) * vOrb;

      this.sizes[i] = 0.85 + Math.pow(Math.random(), 2.0) * 2.3;
      this.seeds[i] = Math.random();
      this.heats[i] = 0.25 + Math.random() * 0.45;
    }
  }

  private seedQuasarSystem(centralMass: number): void {
    const G = 0.085;
    const jetCount = Math.floor(this.count * 0.22);
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      if (i < jetCount) {
        // Relativistic bipolar jets along +/- Y
        const sign = i % 2 === 0 ? 1 : -1;
        const h = 3.2 + Math.random() * 34.0;
        const coneR = (0.3 + h * 0.075) * Math.sqrt(Math.random());
        const angle = Math.random() * Math.PI * 2;
        this.positions[i3] = Math.cos(angle) * coneR;
        this.positions[i3 + 1] = sign * h;
        this.positions[i3 + 2] = Math.sin(angle) * coneR;

        const jetSpeed = 14.0 + Math.random() * 11.0;
        this.velocities[i3] = Math.cos(angle) * 1.1;
        this.velocities[i3 + 1] = sign * jetSpeed;
        this.velocities[i3 + 2] = Math.sin(angle) * 1.1;

        this.sizes[i] = 1.1 + Math.random() * 2.1;
        this.seeds[i] = Math.random();
        this.heats[i] = 0.75 + Math.random() * 0.25;
      } else {
        const r = 4.0 + Math.pow(Math.random(), 1.5) * 32.0;
        const theta = Math.random() * Math.PI * 2;
        this.positions[i3] = Math.cos(theta) * r;
        this.positions[i3 + 1] = (Math.random() - 0.5) * 1.4;
        this.positions[i3 + 2] = Math.sin(theta) * r;

        const v = Math.sqrt((G * centralMass) / Math.max(r, 2.0));
        this.velocities[i3] = -Math.sin(theta) * v;
        this.velocities[i3 + 1] = (Math.random() - 0.5) * 0.2;
        this.velocities[i3 + 2] = Math.cos(theta) * v;

        this.sizes[i] = 0.8 + Math.pow(Math.random(), 2.2) * 2.4;
        this.seeds[i] = Math.random();
        this.heats[i] = Math.max(0.15, 1.0 - r / 36.0);
      }
    }
  }

  public addAttractor(
    type: 'blackhole' | 'whitehole',
    x: number,
    y: number,
    z: number
  ): AttractorBody | null {
    if (this.attractors.length >= 8) {
      // Replace the oldest non-fixed attractor so limit stays <= 8
      const removableIdx = this.attractors.findIndex((a) => !a.fixed);
      if (removableIdx !== -1) {
        this.attractors.splice(removableIdx, 1);
      } else {
        return null;
      }
    }

    // Give companion bodies a natural tangential velocity around the primary center
    const dist = Math.sqrt(x * x + z * z);
    let vx = 0;
    let vz = 0;
    if (dist > 3.0 && this.attractors.length > 0) {
      const primary = this.attractors[0];
      const vOrb = Math.sqrt((0.085 * primary.mass) / Math.max(dist, 4.0)) * 0.85;
      vx = (-z / dist) * vOrb;
      vz = (x / dist) * vOrb;
    }

    const body: AttractorBody = {
      id: this.nextAttractorId++,
      type,
      x,
      y,
      z,
      vx,
      vy: 0,
      vz,
      mass: type === 'blackhole' ? 240 : 210,
      radius: type === 'blackhole' ? 1.45 : 1.25,
      fixed: false,
    };
    this.attractors.push(body);
    return body;
  }

  public injectStarCluster(cx: number, cy: number, cz: number, clusterSize = 650): void {
    const primary = this.attractors[0];
    const primaryMass = primary ? primary.mass : 500;
    const distFromOrigin = Math.sqrt(cx * cx + cz * cz);
    const baseOrbSpeed =
      distFromOrigin > 3.5 ? Math.sqrt((0.085 * primaryMass) / distFromOrigin) : 0;
    const tangX = distFromOrigin > 0.5 ? -cz / distFromOrigin : 0;
    const tangZ = distFromOrigin > 0.5 ? cx / distFromOrigin : 1;

    // Overwrite a rolling slice of particles to inject a fresh luminous star cluster
    const startIdx = Math.floor(Math.random() * (this.count - clusterSize));
    for (let k = 0; k < clusterSize; k++) {
      const idx = startIdx + k;
      const i3 = idx * 3;
      const localR = Math.pow(Math.random(), 0.7) * 5.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI;

      const lx = Math.cos(theta) * Math.cos(phi) * localR;
      const ly = Math.sin(phi) * localR * 0.5;
      const lz = Math.sin(theta) * Math.cos(phi) * localR;

      this.positions[i3] = cx + lx;
      this.positions[i3 + 1] = cy + ly;
      this.positions[i3 + 2] = cz + lz;

      // Combine global orbital speed + local cluster swirl
      const localSwirl = 1.6 / (0.8 + localR * 0.35);
      this.velocities[i3] = tangX * baseOrbSpeed - Math.sin(theta) * localSwirl;
      this.velocities[i3 + 1] = (Math.random() - 0.5) * 0.9;
      this.velocities[i3 + 2] = tangZ * baseOrbSpeed + Math.cos(theta) * localSwirl;

      this.heats[idx] = 0.65 + Math.random() * 0.35;
      this.sizes[idx] = 1.3 + Math.random() * 2.4;
    }
  }

  public triggerGravityPulse(px: number, py: number, pz: number, strength = 22.0): void {
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      const dx = this.positions[i3] - px;
      const dy = this.positions[i3 + 1] - py;
      const dz = this.positions[i3 + 2] - pz;
      const d2 = dx * dx + dy * dy + dz * dz + 4.0;
      const d = Math.sqrt(d2);
      if (d < 36.0) {
        const impulse = (strength / d2) * 1.4;
        this.velocities[i3] += (dx / d) * impulse;
        this.velocities[i3 + 1] += (dy / d) * impulse + (Math.random() - 0.5) * 0.8;
        this.velocities[i3 + 2] += (dz / d) * impulse;
        this.heats[i] = Math.min(1.0, this.heats[i] + impulse * 0.25);
      }
    }
  }

  public step(dt: number, params: SimulationParams): void {
    const clampedDt = Math.min(dt, 0.033) * params.timeScale;
    if (clampedDt <= 0.00001) return;

    const G = 0.085 * params.gravity;
    const spin = params.spin;
    const attCount = this.attractors.length;

    // 1. Update mutual attraction among non-fixed attractors (binary/multi-body orbits)
    for (let a = 0; a < attCount; a++) {
      const bodyA = this.attractors[a];
      if (bodyA.fixed) continue;
      let ax = 0;
      let ay = 0;
      let az = 0;
      for (let b = 0; b < attCount; b++) {
        if (a === b) continue;
        const bodyB = this.attractors[b];
        const dx = bodyB.x - bodyA.x;
        const dy = bodyB.y - bodyA.y;
        const dz = bodyB.z - bodyA.z;
        const distSq = dx * dx + dy * dy + dz * dz + 16.0;
        const invDist = 1.0 / Math.sqrt(distSq);
        const sign = bodyB.type === 'blackhole' ? 1.0 : -0.7;
        const force = (G * bodyB.mass * sign * 0.85) / distSq;
        ax += dx * invDist * force;
        ay += dy * invDist * force;
        az += dz * invDist * force;
      }
      bodyA.vx += ax * clampedDt;
      bodyA.vy += ay * clampedDt;
      bodyA.vz += az * clampedDt;
    }

    for (let a = 0; a < attCount; a++) {
      const body = this.attractors[a];
      if (body.fixed) continue;
      body.x += body.vx * clampedDt;
      body.y += body.vy * clampedDt;
      body.z += body.vz * clampedDt;

      // Soft boundary containment so companion singularities stay in sandbox
      const rSq = body.x * body.x + body.z * body.z;
      if (rSq > 1600) {
        body.vx *= -0.6;
        body.vz *= -0.6;
      }
    }

    // 2. Update all 20,000 particles in flat typed arrays (zero allocations)
    let localPeakSpeed = 0;
    const isQuasar = this.currentPreset === 'quasar_jets';

    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      let px = this.positions[i3];
      let py = this.positions[i3 + 1];
      let pz = this.positions[i3 + 2];

      let vx = this.velocities[i3];
      let vy = this.velocities[i3 + 1];
      let vz = this.velocities[i3 + 2];

      let ax = 0;
      let ay = 0;
      let az = 0;
      let swallowed = false;
      let repulsedNear = false;

      for (let a = 0; a < attCount; a++) {
        const att = this.attractors[a];
        const dx = att.x - px;
        const dy = att.y - py;
        const dz = att.z - pz;
        const distSq = dx * dx + dy * dy + dz * dz;
        const dist = Math.sqrt(distSq);

        if (att.type === 'blackhole') {
          if (dist < att.radius * 0.96) {
            swallowed = true;
            break;
          }
          const softenedSq = distSq + 2.2;
          const invDist = 1.0 / (dist + 0.0001);
          const f = (G * att.mass) / softenedSq;

          ax += dx * invDist * f;
          ay += dy * invDist * f;
          az += dz * invDist * f;

          // Kerr Frame-Dragging (tangential swirl intensifies close to the event horizon)
          if (dist < 22.0) {
            const dragFactor = (spin * att.mass * 0.022) / (distSq + 3.5);
            ax += (-dz * invDist) * dragFactor;
            az += (dx * invDist) * dragFactor;
          }
        } else {
          // White hole repulsor
          if (dist < att.radius * 1.4) {
            repulsedNear = true;
          }
          const softenedSq = distSq + 2.8;
          const invDist = 1.0 / (dist + 0.0001);
          const f = (G * att.mass * 1.35) / softenedSq;
          ax -= dx * invDist * f;
          ay -= dy * invDist * f;
          az -= dz * invDist * f;
        }
      }

      if (swallowed) {
        this.absorbedCount++;
        // Either launch into relativistic polar jet (quasar / high spin) or recycle at outer galactic rim
        if (isQuasar || (Math.abs(spin) > 1.15 && Math.random() < 0.32)) {
          const sign = Math.random() < 0.5 ? 1 : -1;
          const angle = Math.random() * Math.PI * 2;
          const rJet = 0.4 + Math.random() * 1.1;
          px = Math.cos(angle) * rJet;
          py = sign * (2.6 + Math.random() * 1.4);
          pz = Math.sin(angle) * rJet;

          vx = Math.cos(angle) * 1.3;
          vy = sign * (16.5 + Math.random() * 9.0);
          vz = Math.sin(angle) * 1.3;
          this.heats[i] = 0.96;
        } else {
          const respawnR = 32.0 + Math.random() * 14.0;
          const angle = Math.random() * Math.PI * 2;
          const primaryMass = this.attractors[0]?.mass ?? 500;
          const vOrb = Math.sqrt((G * primaryMass) / respawnR) * (0.95 + Math.random() * 0.1);
          px = Math.cos(angle) * respawnR;
          py = (Math.random() - 0.5) * 2.2;
          pz = Math.sin(angle) * respawnR;
          vx = -Math.sin(angle) * vOrb;
          vy = (Math.random() - 0.5) * 0.25;
          vz = Math.cos(angle) * vOrb;
          this.heats[i] = 0.12 + Math.random() * 0.2;
        }
      } else {
        vx += ax * clampedDt;
        vy += ay * clampedDt;
        vz += az * clampedDt;

        // Gentle vertical disk restoration damping so spiral arms remain sculptural
        if (!isQuasar) {
          vy *= 1.0 - 0.08 * clampedDt;
        }

        // Prevent numerical blowup on ultra-close grazing passes
        const speedSq = vx * vx + vy * vy + vz * vz;
        const maxSpeed = 38.0;
        if (speedSq > maxSpeed * maxSpeed) {
          const scale = maxSpeed / Math.sqrt(speedSq);
          vx *= scale;
          vy *= scale;
          vz *= scale;
        }

        px += vx * clampedDt;
        py += vy * clampedDt;
        pz += vz * clampedDt;

        // Recycle far-escaping particles smoothly
        const r2 = px * px + py * py + pz * pz;
        if (r2 > 5200) {
          const respawnR = 28.0 + Math.random() * 15.0;
          const angle = Math.random() * Math.PI * 2;
          const primaryMass = this.attractors[0]?.mass ?? 500;
          const vOrb = Math.sqrt((G * primaryMass) / respawnR);
          px = Math.cos(angle) * respawnR;
          py = (Math.random() - 0.5) * 2.4;
          pz = Math.sin(angle) * respawnR;
          vx = -Math.sin(angle) * vOrb;
          vy = 0;
          vz = Math.cos(angle) * vOrb;
        }

        const speed = Math.sqrt(speedSq);
        if (speed > localPeakSpeed) localPeakSpeed = speed;

        // Dynamic thermal excitation based on kinetic speed
        const targetHeat = repulsedNear ? 0.98 : Math.min(1.0, speed / 15.5);
        this.heats[i] += (targetHeat - this.heats[i]) * Math.min(1.0, clampedDt * 3.5);
      }

      this.positions[i3] = px;
      this.positions[i3 + 1] = py;
      this.positions[i3 + 2] = pz;

      this.velocities[i3] = vx;
      this.velocities[i3 + 1] = vy;
      this.velocities[i3 + 2] = vz;
    }

    this.peakSpeed = localPeakSpeed;
  }
}
