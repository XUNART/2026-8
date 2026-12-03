import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BlackHoleViewport,
  BlackHoleViewportHandle,
} from './components/BlackHoleViewport';
import { ControlDock } from './components/ControlDock';
import {
  GalaxyPreset,
  SandboxTool,
  SimulationMetrics,
  SimulationParams,
} from './simulation/types';

const TOOL_HINTS: Record<SandboxTool, string> = {
  orbit: '左键拖拽旋转视角 · 滚轮缩放 · 右键平移 · 空格暂停时间',
  spawn_stars: '在星系平面点击或按住拖拽，实时注入旋转星团与星云物质',
  place_blackhole: '在星系平面点击放置伴星黑洞，观察双星并合与潮汐拉丝',
  place_whitehole: '在星系平面点击放置白洞斥力源，排斥周边物质形成时空空洞',
  gravity_pulse: '点击空间任意位置引爆引力冲击波，激发时空曲率涟漪',
};

export default function App() {
  const viewportRef = useRef<BlackHoleViewportHandle | null>(null);

  const [tool, setTool] = useState<SandboxTool>('orbit');
  const [activePreset, setActivePreset] = useState<GalaxyPreset>('binary_merger');
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [params, setParams] = useState<SimulationParams>(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return {
      gravity: 1.0,
      spin: 1.0,
      timeScale: prefersReducedMotion ? 0.25 : 2.2,
      showAccretionDisk: true,
      showSpacetimeGrid: true,
      autoRotate: !prefersReducedMotion,
      bloomIntensity: 0.95,
    };
  });

  const [metrics, setMetrics] = useState<SimulationMetrics>({
    activeParticles: 28000,
    singularityCount: 2,
    whiteHoleCount: 0,
    totalMassSolar: 800,
    absorbedCount: 0,
    peakSpeedC: 0.48,
    fps: 60,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setParams((prev) => ({
          ...prev,
          timeScale: prev.timeScale === 0 ? 2.2 : 0,
        }));
      }
    };
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, []);

  const handleParamsChange = useCallback((next: Partial<SimulationParams>) => {
    setParams((prev) => ({ ...prev, ...next }));
  }, []);

  const handlePresetChange = useCallback((preset: GalaxyPreset) => {
    setActivePreset(preset);
    viewportRef.current?.loadPreset(preset);
  }, []);

  const handleReset = useCallback(() => {
    viewportRef.current?.resetGalaxy();
  }, []);

  const handleClearExtra = useCallback(() => {
    viewportRef.current?.clearExtraAttractors();
  }, []);

  const handleCameraView = useCallback((view: 'oblique' | 'top' | 'edge') => {
    viewportRef.current?.setCameraView(view);
  }, []);

  const handleCapture = useCallback(() => {
    viewportRef.current?.captureScreenshot();
  }, []);

  const handleToggleAudio = useCallback(() => {
    const next = viewportRef.current?.toggleAudio() ?? false;
    setAudioEnabled(next);
  }, []);

  const handleTogglePause = useCallback(() => {
    setParams((prev) => ({
      ...prev,
      timeScale: prev.timeScale === 0 ? 2.2 : 0,
    }));
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const extraAttractorsCount = Math.max(
    0,
    metrics.singularityCount + metrics.whiteHoleCount - 1
  );

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#010102] text-[0.62rem]">
      {/* Full-Viewport 3D Simulation Canvas */}
      <BlackHoleViewport
        ref={viewportRef}
        tool={tool}
        params={params}
        onMetricsUpdate={setMetrics}
      />

      {/* Top-Center Borderless Dual-Line Info Header */}
      <header className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center text-center gap-1 max-w-[min(680px,78vw)]">
        <div className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-0.5">
          <h1 className="font-display text-[0.76rem] font-semibold tracking-wider text-white whitespace-nowrap">
            引力黑洞星系沙盒
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[0.62rem] text-slate-300/90 font-mono-tabular whitespace-nowrap">
            <span>{metrics.activeParticles.toLocaleString()} 粒子</span>
            <span aria-hidden="true" className="text-slate-600">/</span>
            <span>{metrics.singularityCount} 黑洞</span>
            {metrics.whiteHoleCount > 0 && (
              <>
                <span aria-hidden="true" className="text-slate-600">/</span>
                <span className="text-sky-300">{metrics.whiteHoleCount} 白洞</span>
              </>
            )}
            <span aria-hidden="true" className="text-slate-600">/</span>
            <span>总质量 {metrics.totalMassSolar}M M☉</span>
            <span aria-hidden="true" className="text-slate-600">/</span>
            <span className="text-amber-300">峰值 {metrics.peakSpeedC.toFixed(2)}c</span>
            <span aria-hidden="true" className="text-slate-600">/</span>
            <span>吞噬 {metrics.absorbedCount.toLocaleString()}</span>
            <span aria-hidden="true" className="text-slate-600">/</span>
            <span>{metrics.fps} FPS</span>
          </div>
        </div>
        <p className="text-[0.62rem] text-slate-400/90 truncate max-w-full">
          {TOOL_HINTS[tool]}
        </p>
      </header>

      {/* Top-Right Quick Icon Controls + Fullscreen */}
      <div className="fixed top-3.5 right-4 z-20 flex items-center gap-1">
        <button
          type="button"
          onClick={handleTogglePause}
          title={params.timeScale === 0 ? '继续演化 (空格)' : '暂停演化 (空格)'}
          aria-label={params.timeScale === 0 ? '继续演化' : '暂停演化'}
          className="p-2 text-slate-300 hover:text-amber-300 hover:bg-white/6 transition-colors rounded-sm focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {params.timeScale === 0 ? (
            <Play className="w-3.5 h-3.5" />
          ) : (
            <Pause className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={handleToggleAudio}
          title={audioEnabled ? '关闭宇宙声景' : '开启宇宙声景'}
          aria-label={audioEnabled ? '关闭宇宙声景' : '开启宇宙声景'}
          className={`p-2 transition-colors rounded-sm focus-visible:outline-2 focus-visible:outline-amber-400 ${
            audioEnabled
              ? 'text-sky-300 hover:bg-white/6'
              : 'text-slate-400 hover:text-white hover:bg-white/6'
          }`}
        >
          {audioEnabled ? (
            <Volume2 className="w-3.5 h-3.5" />
          ) : (
            <VolumeX className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={handleReset}
          title="重置当前星系"
          aria-label="重置当前星系"
          className="p-2 text-slate-400 hover:text-white hover:bg-white/6 transition-colors rounded-sm focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleCapture}
          title="保存高清截图"
          aria-label="保存高清截图"
          className="p-2 text-slate-400 hover:text-amber-300 hover:bg-white/6 transition-colors rounded-sm focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <Camera className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          title={dockCollapsed ? '展开底部控制台 (H)' : '收起底部控制台 (H)'}
          aria-label={dockCollapsed ? '展开底部控制台' : '收起底部控制台'}
          className={`p-2 transition-colors rounded-sm focus-visible:outline-2 focus-visible:outline-amber-400 ${
            !dockCollapsed
              ? 'text-amber-300 hover:bg-white/6'
              : 'text-slate-400 hover:text-white hover:bg-white/6'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleToggleFullscreen}
          title={isFullscreen ? '退出全屏' : '进入全屏'}
          aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
          className="p-2 text-slate-300 hover:text-white hover:bg-white/6 transition-colors rounded-sm focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Unified Collapsible Aerospace Control Dock */}
      <ControlDock
        tool={tool}
        onToolChange={setTool}
        activePreset={activePreset}
        onPresetChange={handlePresetChange}
        params={params}
        onParamsChange={handleParamsChange}
        extraAttractorsCount={extraAttractorsCount}
        onClearExtraAttractors={handleClearExtra}
        onReset={handleReset}
        onCameraView={handleCameraView}
        onCapture={handleCapture}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
      />
    </main>
  );
}
