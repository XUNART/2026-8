export type SandboxTool =
  | 'orbit'
  | 'spawn_stars'
  | 'place_blackhole'
  | 'place_whitehole'
  | 'gravity_pulse';

export type GalaxyPreset =
  | 'spiral_accretion'
  | 'binary_merger'
  | 'spherical_collapse'
  | 'quasar_jets';

export interface AttractorBody {
  id: number;
  type: 'blackhole' | 'whitehole';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  mass: number; // Positive for black hole, negative effective force for white hole
  radius: number;
  fixed: boolean;
}

export interface SimulationParams {
  gravity: number; // 0.3 to 2.5
  spin: number; // -1.5 to 2.0 (Kerr frame dragging)
  timeScale: number; // 0 (paused), 0.25, 1.0, 2.2
  showAccretionDisk: boolean;
  showSpacetimeGrid: boolean;
  autoRotate: boolean;
  bloomIntensity: number; // 0.2 to 2.0
}

export interface SimulationMetrics {
  activeParticles: number;
  singularityCount: number;
  whiteHoleCount: number;
  totalMassSolar: number; // Formatted in millions of solar masses
  absorbedCount: number;
  peakSpeedC: number; // Fraction of speed of light (0.00c - 0.99c)
  fps: number;
}
