import React from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
  Zap,
} from 'lucide-react';
import { GalaxyPreset, SandboxTool, SimulationParams } from '../simulation/types';

interface ControlDockProps {
  tool: SandboxTool;
  onToolChange: (tool: SandboxTool) => void;
  activePreset: GalaxyPreset;
  onPresetChange: (preset: GalaxyPreset) => void;
  params: SimulationParams;
  onParamsChange: (next: Partial<SimulationParams>) => void;
  extraAttractorsCount: number;
  onClearExtraAttractors: () => void;
  onReset: () => void;
  onCameraView: (view: 'oblique' | 'top' | 'edge') => void;
  onCapture: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const TOOL_ITEMS: { id: SandboxTool; label: string; icon: React.ReactNode }[] = [
  { id: 'orbit', label: '轨道视角', icon: <Orbit className="w-3 h-3" /> },
  { id: 'spawn_stars', label: '投放星团', icon: <Sparkles className="w-3 h-3" /> },
  { id: 'place_blackhole', label: '放置黑洞', icon: <CircleDot className="w-3 h-3" /> },
  { id: 'place_whitehole', label: '白洞斥力', icon: <Zap className="w-3 h-3" /> },
  { id: 'gravity_pulse', label: '引力冲击', icon: <Waves className="w-3 h-3" /> },
];

const PRESET_ITEMS: { id: GalaxyPreset; label: string }[] = [
  { id: 'spiral_accretion', label: '螺旋吸积' },
  { id: 'binary_merger', label: '双星并合' },
  { id: 'spherical_collapse', label: '星团坍缩' },
  { id: 'quasar_jets', label: '类星体喷流' },
];

const TIME_SCALES = [
  { value: 0, label: '暂停' },
  { value: 0.25, label: '0.25x' },
  { value: 1.0, label: '1.0x' },
  { value: 2.2, label: '2.2x' },
];

export const ControlDock: React.FC<ControlDockProps> = ({
  tool,
  onToolChange,
  activePreset,
  onPresetChange,
  params,
  onParamsChange,
  extraAttractorsCount,
  onClearExtraAttractors,
  onReset,
  onCameraView,
  onCapture,
  audioEnabled,
  onToggleAudio,
  collapsed,
  onToggleCollapse,
}) => {
  const gravityPct = ((params.gravity - 0.3) / (2.4 - 0.3)) * 100;
  const spinPct = ((params.spin - -1.5) / (2.0 - -1.5)) * 100;
  const bloomPct = ((params.bloomIntensity - 0.2) / (1.8 - 0.2)) * 100;

  return (
    <div
      className={`fixed bottom-3.5 left-1/2 -translate-x-1/2 z-20 w-[min(980px,96vw)] transition-transform duration-200 ease-out ${
        collapsed ? 'translate-y-[calc(100%+14px)]' : 'translate-y-0'
      }`}
    >
      {/* Trapezoidal Aerospace Collapse Handle */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? '展开控制台' : '收起控制台'}
          className={`console-tab-chamfer flex items-center gap-1.5 px-5 py-1 text-[0.62rem] font-medium tracking-wider text-slate-300 bg-[#08090d] border-t border-x border-white/15 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
            collapsed ? '-translate-y-8' : ''
          }`}
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-3 h-3 text-amber-400" />
              <span>展开控制台 [H]</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3 h-3 text-slate-400" />
              <span>收起控制台 [H]</span>
            </>
          )}
        </button>
      </div>

      {/* Outer Chamfered Bezel Frame */}
      <div className="relative console-chamfer p-[1px] bg-gradient-to-b from-white/20 via-white/10 to-amber-500/25 shadow-[0_18px_50px_rgba(0,0,0,0.92)]">
        {/* Inner Precision Instrument Plate */}
        <div className="relative console-chamfer bg-[#050609]/96 px-3.5 py-2.5 text-[0.62rem]">
          {/* Subtle Corner Reticle Ticks */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 left-3 w-2 h-2 border-t border-l border-amber-400/60"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 right-3 w-2 h-2 border-t border-r border-sky-400/60"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 left-3 w-2 h-2 border-b border-l border-sky-400/50"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 right-3 w-2 h-2 border-b border-r border-amber-400/50"
          />

          {/* Row 1: Interaction Tools | Galaxy Presets | Chrono Multiplier */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
            {/* Interaction Modes */}
            <div className="flex items-center gap-2 overflow-x-auto max-w-full">
              <span className="text-[0.62rem] text-slate-500 tracking-wider whitespace-nowrap shrink-0">
                工具
              </span>
              <div
                role="group"
                aria-label="沙盒交互工具"
                className="flex items-center bg-[#020409] border border-white/10 p-0.5"
              >
                {TOOL_ITEMS.map((item) => {
                  const active = tool === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onToolChange(item.id)}
                      className={`relative flex items-center gap-1 px-2.5 py-1 text-[0.62rem] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        active
                          ? 'bg-amber-500/18 text-amber-200 border-b-2 border-amber-400'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-white/5 border-b-2 border-transparent'
                      }`}
                    >
                      <span className={active ? 'text-amber-400' : 'text-slate-500'}>
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Galaxy Presets & Time Scale */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[0.62rem] text-slate-500 tracking-wider whitespace-nowrap shrink-0">
                  构型
                </span>
                <div className="flex items-center bg-[#020409] border border-white/10 p-0.5">
                  {PRESET_ITEMS.map((preset) => {
                    const active = activePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onPresetChange(preset.id)}
                        className={`px-2 py-1 text-[0.62rem] font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-sky-500/18 text-sky-200 border-b-2 border-sky-400'
                            : 'text-slate-400 hover:text-slate-100 hover:bg-white/5 border-b-2 border-transparent'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center bg-[#020409] border border-white/10 p-0.5 shrink-0">
                {TIME_SCALES.map((ts) => {
                  const active = Math.abs(params.timeScale - ts.value) < 0.05;
                  return (
                    <button
                      key={ts.label}
                      type="button"
                      onClick={() => onParamsChange({ timeScale: ts.value })}
                      className={`flex items-center gap-1 px-2 py-1 text-[0.62rem] font-mono-tabular transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-amber-500/18 text-amber-300 border-b-2 border-amber-400'
                          : 'text-slate-400 hover:text-slate-100 border-b-2 border-transparent'
                      }`}
                    >
                      {ts.value === 0 ? (
                        <Pause className="w-2.5 h-2.5" />
                      ) : ts.value === 1.0 ? (
                        <Play className="w-2.5 h-2.5" />
                      ) : null}
                      <span>{ts.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 2: Precision Vector Gauges | Layer Toggles | Optics & System Actions */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            {/* Field Sliders with Numeric Telemetry */}
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 min-w-[140px]">
                <span className="text-[0.62rem] text-slate-400 whitespace-nowrap">引力 G</span>
                <div className="relative flex-1 flex items-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 h-[2px] bg-amber-400/75"
                    style={{ width: `${gravityPct}%` }}
                  />
                  <input
                    type="range"
                    min={0.3}
                    max={2.4}
                    step={0.05}
                    value={params.gravity}
                    onChange={(e) => onParamsChange({ gravity: parseFloat(e.target.value) })}
                    className="tech-slider w-20"
                  />
                </div>
                <span className="text-[0.62rem] font-mono-tabular text-amber-300 w-7 text-right">
                  {params.gravity.toFixed(2)}
                </span>
              </label>

              <label className="flex items-center gap-2 min-w-[148px]">
                <span className="text-[0.62rem] text-slate-400 whitespace-nowrap">克尔自旋</span>
                <div className="relative flex-1 flex items-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 h-[2px] bg-sky-400/75"
                    style={{ width: `${spinPct}%` }}
                  />
                  <input
                    type="range"
                    min={-1.5}
                    max={2.0}
                    step={0.05}
                    value={params.spin}
                    onChange={(e) => onParamsChange({ spin: parseFloat(e.target.value) })}
                    className="tech-slider w-20"
                  />
                </div>
                <span className="text-[0.62rem] font-mono-tabular text-sky-300 w-8 text-right">
                  {params.spin.toFixed(2)}
                </span>
              </label>

              <label className="flex items-center gap-2 min-w-[130px]">
                <span className="text-[0.62rem] text-slate-400 whitespace-nowrap">辉光</span>
                <div className="relative flex-1 flex items-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 h-[2px] bg-amber-400/75"
                    style={{ width: `${bloomPct}%` }}
                  />
                  <input
                    type="range"
                    min={0.2}
                    max={1.8}
                    step={0.05}
                    value={params.bloomIntensity}
                    onChange={(e) =>
                      onParamsChange({ bloomIntensity: parseFloat(e.target.value) })
                    }
                    className="tech-slider w-16"
                  />
                </div>
                <span className="text-[0.62rem] font-mono-tabular text-amber-300 w-7 text-right">
                  {params.bloomIntensity.toFixed(2)}
                </span>
              </label>
            </div>

            {/* Optics, Layer Switches & Actions */}
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Layer Switches */}
              <div className="flex items-center bg-[#020409] border border-white/10 p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onParamsChange({ showAccretionDisk: !params.showAccretionDisk })
                  }
                  className={`px-2 py-1 text-[0.62rem] transition-colors whitespace-nowrap shrink-0 ${
                    params.showAccretionDisk
                      ? 'bg-amber-500/18 text-amber-200 border-b border-amber-400'
                      : 'text-slate-500 hover:text-slate-200'
                  }`}
                >
                  吸积盘
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onParamsChange({ showSpacetimeGrid: !params.showSpacetimeGrid })
                  }
                  className={`px-2 py-1 text-[0.62rem] transition-colors whitespace-nowrap shrink-0 ${
                    params.showSpacetimeGrid
                      ? 'bg-sky-500/18 text-sky-200 border-b border-sky-400'
                      : 'text-slate-500 hover:text-slate-200'
                  }`}
                >
                  曲率网格
                </button>
                <button
                  type="button"
                  onClick={() => onParamsChange({ autoRotate: !params.autoRotate })}
                  className={`px-2 py-1 text-[0.62rem] transition-colors whitespace-nowrap shrink-0 ${
                    params.autoRotate
                      ? 'bg-white/12 text-white border-b border-white/70'
                      : 'text-slate-500 hover:text-slate-200'
                  }`}
                >
                  自动巡航
                </button>
              </div>

              {/* Camera Angles */}
              <div className="hidden sm:flex items-center bg-[#020409] border border-white/10 p-0.5">
                <button
                  type="button"
                  onClick={() => onCameraView('oblique')}
                  className="px-2 py-1 text-[0.62rem] text-slate-400 hover:text-white hover:bg-white/6 transition-colors whitespace-nowrap shrink-0"
                >
                  斜角
                </button>
                <button
                  type="button"
                  onClick={() => onCameraView('top')}
                  className="px-2 py-1 text-[0.62rem] text-slate-400 hover:text-white hover:bg-white/6 transition-colors whitespace-nowrap shrink-0"
                >
                  俯视
                </button>
                <button
                  type="button"
                  onClick={() => onCameraView('edge')}
                  className="px-2 py-1 text-[0.62rem] text-slate-400 hover:text-white hover:bg-white/6 transition-colors whitespace-nowrap shrink-0"
                >
                  侧切
                </button>
              </div>

              {extraAttractorsCount > 0 && (
                <button
                  type="button"
                  onClick={onClearExtraAttractors}
                  title="清除额外放置的黑洞与白洞"
                  className="flex items-center gap-1 px-2 py-1 text-[0.62rem] text-amber-300 bg-amber-500/12 border border-amber-500/30 hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>清伴星({extraAttractorsCount})</span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleAudio}
                title={audioEnabled ? '关闭宇宙声景' : '开启宇宙声景'}
                className={`flex items-center gap-1 px-2 py-1 text-[0.62rem] border transition-colors whitespace-nowrap shrink-0 ${
                  audioEnabled
                    ? 'bg-sky-500/18 border-sky-400/45 text-sky-200'
                    : 'bg-[#020409] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {audioEnabled ? (
                  <Volume2 className="w-3 h-3" />
                ) : (
                  <VolumeX className="w-3 h-3" />
                )}
                <span>声景</span>
              </button>

              <button
                type="button"
                onClick={onReset}
                title="重置当前星系"
                className="flex items-center gap-1 px-2 py-1 text-[0.62rem] text-slate-300 bg-[#020409] border border-white/10 hover:text-white hover:border-white/25 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>重置</span>
              </button>

              <button
                type="button"
                onClick={onCapture}
                title="保存高清截图"
                className="flex items-center gap-1 px-2 py-1 text-[0.62rem] text-slate-300 bg-[#020409] border border-white/10 hover:text-amber-300 hover:border-amber-400/40 transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-3 h-3" />
                <span>截图</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
