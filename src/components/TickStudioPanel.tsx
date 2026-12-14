import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Eye,
  Moon,
  Palette,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  CustomTickPreset,
  TickAnimationStyle,
  TickCustomShape,
  TickDesignId,
  TickSizeOption,
  TickStyleConfig,
} from '../types/cipher';
import {
  DEFAULT_TICK_STYLE,
  TICK_ANIMATION_OPTIONS,
  TICK_DESIGN_CATALOG,
  TICK_PRESET_THEMES,
  TickDesignMeta,
  loadLocalCustomPresets,
  resolveTickStyle,
  saveLocalCustomPresets,
} from '../lib/ticks';
import { MessageStatusTicks } from './MessageStatusTicks';
import { WaterDropSegmented } from './WaterDropSegmented';

interface TickStudioPanelProps {
  uid?: string | null;
  value: TickStyleConfig;
  appMode: 'dark' | 'light';
  saving?: boolean;
  onChange: (next: TickStyleConfig) => void;
  onApplyTickStyle: (next: TickStyleConfig) => Promise<void> | void;
  onResetDefault: () => Promise<void> | void;
  onPreviewInChat: (next: TickStyleConfig) => Promise<void> | void;
}

const CATEGORIES: ('All' | TickDesignMeta['category'])[] = [
  'All',
  'Essential',
  'Glass & Gem',
  'Luminous',
  'Artisan',
  'Custom',
];

const CUSTOM_SHAPES: { id: TickCustomShape; label: string }[] = [
  { id: 'rounded', label: 'Rounded' },
  { id: 'check', label: 'Classic' },
  { id: 'sharp', label: 'Angular' },
  { id: 'circle', label: 'Circle' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'heart', label: 'Heart' },
  { id: 'star', label: 'Star' },
  { id: 'crystal', label: 'Crystal' },
];

export const TickStudioPanel: React.FC<TickStudioPanelProps> = ({
  uid,
  value,
  appMode,
  saving = false,
  onChange,
  onApplyTickStyle,
  onResetDefault,
  onPreviewInChat,
}) => {
  const cfg = useMemo(() => resolveTickStyle(value), [value]);
  const [previewMode, setPreviewMode] = useState<'dark' | 'light'>(appMode);
  const [category, setCategory] =
    useState<'All' | TickDesignMeta['category']>('All');
  const [customName, setCustomName] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  // Merge cloud-saved + local custom presets cleanly without duplicates
  const savedPresets = useMemo<CustomTickPreset[]>(() => {
    const local = loadLocalCustomPresets(uid);
    const mergedMap = new Map<string, CustomTickPreset>();
    for (const item of local) mergedMap.set(item.id, item);
    for (const item of cfg.savedCustomPresets || []) {
      mergedMap.set(item.id, item);
    }
    return Array.from(mergedMap.values()).sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
  }, [cfg.savedCustomPresets, uid]);

  const filteredDesigns = useMemo(() => {
    if (category === 'All') return TICK_DESIGN_CATALOG;
    return TICK_DESIGN_CATALOG.filter((d) => d.category === category);
  }, [category]);

  const activeDesignMeta = useMemo(
    () =>
      TICK_DESIGN_CATALOG.find((d) => d.id === cfg.designId) ||
      TICK_DESIGN_CATALOG[0],
    [cfg.designId]
  );

  const patchCfg = (partial: Partial<TickStyleConfig>) => {
    onChange(
      resolveTickStyle({
        ...cfg,
        ...partial,
      })
    );
  };

  const handleSaveCustomCombination = () => {
    const label =
      customName.trim().slice(0, 28) ||
      `Custom ${savedPresets.length + 1}`;
    const newPreset: CustomTickPreset = {
      id: `ct_${Date.now()}`,
      name: label,
      primaryColor: cfg.primaryColor,
      secondaryColor: cfg.secondaryColor,
      deliveredColor: cfg.deliveredColor,
      readColor: cfg.readColor,
      lightModeColor: cfg.lightModeColor,
      darkModeColor: cfg.darkModeColor,
      size: cfg.size,
      animation: cfg.animation,
      glowIntensity: cfg.glowIntensity,
      opacity: cfg.opacity,
      customConfig: { ...cfg.customConfig },
      createdAtMs: Date.now(),
    };
    const nextList = [newPreset, ...savedPresets].slice(0, 12);
    saveLocalCustomPresets(nextList, uid);
    patchCfg({
      designId: 'custom',
      savedCustomPresets: nextList,
    });
    setCustomName('');
    setStatusMessage(`Saved "${label}" custom tick preset.`);
  };

  const handleLoadCustomPreset = (preset: CustomTickPreset) => {
    patchCfg({
      designId: 'custom',
      primaryColor: preset.primaryColor,
      secondaryColor: preset.secondaryColor,
      deliveredColor: preset.deliveredColor,
      readColor: preset.readColor,
      lightModeColor: preset.lightModeColor,
      darkModeColor: preset.darkModeColor,
      size: preset.size,
      animation: preset.animation,
      glowIntensity: preset.glowIntensity,
      opacity: preset.opacity,
      customConfig: { ...preset.customConfig },
    });
    setStatusMessage(`Loaded "${preset.name}".`);
  };

  const handleDeleteCustomPreset = (presetId: string) => {
    const nextList = savedPresets.filter((p) => p.id !== presetId);
    saveLocalCustomPresets(nextList, uid);
    patchCfg({ savedCustomPresets: nextList });
  };

  return (
    <div className="space-y-5">
      {/* Studio Breadcrumb Banner */}
      <div className="rounded-3xl p-4 bg-gradient-to-br from-emerald-500/15 via-white/8 to-cyan-500/10 border border-emerald-400/25 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            My Space · Personalization · Tick Studio
          </p>
          <h3 className="font-display text-base sm:text-lg font-bold text-white mt-0.5">
            {activeDesignMeta.number}. {activeDesignMeta.name}
          </h3>
          <p className="text-xs text-slate-300">
            {activeDesignMeta.tagline} · Visual-only styling preserving real delivery &amp; read receipts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => onPreviewInChat(cfg)}
            className="min-h-[40px] px-3.5 rounded-2xl bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Eye className="w-3.5 h-3.5 text-emerald-300" />
            Preview in Chat
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              await onResetDefault();
              setStatusMessage('Reset to Classic Emerald default ticks.');
            }}
            className="min-h-[40px] px-3 rounded-2xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Default
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              await onApplyTickStyle(cfg);
              setStatusMessage('Tick style applied & synced across devices.');
            }}
            className="min-h-[40px] px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-lg shadow-emerald-500/20"
          >
            <Check className="w-3.5 h-3.5" />
            Apply Tick Style
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="px-4 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-xs font-medium text-emerald-200 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage('')}
            className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* LIVE CHAT PREVIEW + 8 PRESET THEMES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Realistic Chat Preview */}
        <div
          className={`lg:col-span-6 rounded-3xl overflow-hidden border transition-colors ${
            previewMode === 'light'
              ? 'border-emerald-900/15 bg-gradient-to-br from-[#eef7f3] via-[#f8fafc] to-[#e2f2eb] text-slate-900'
              : 'border-white/15 bg-gradient-to-br from-[#061219] via-[#070f1a] to-[#04080e] text-slate-100'
          }`}
        >
          {/* Preview Header */}
          <div
            className={`px-4 py-2.5 border-b flex items-center justify-between ${
              previewMode === 'light'
                ? 'bg-white/75 border-emerald-900/10'
                : 'bg-white/8 border-white/10'
            }`}
          >
            <div>
              <p className="text-xs font-bold">@nova · Live Status Preview</p>
              <p
                className={`text-[10px] ${
                  previewMode === 'light' ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                All 4 real messaging states
              </p>
            </div>
            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-black/15 border border-white/10">
              <button
                type="button"
                onClick={() => setPreviewMode('dark')}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                  previewMode === 'dark'
                    ? 'bg-emerald-500 text-slate-950'
                    : previewMode === 'light'
                    ? 'text-slate-700'
                    : 'text-slate-300'
                }`}
              >
                <Moon className="w-3 h-3" />
                Dark
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('light')}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                  previewMode === 'light'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-300'
                }`}
              >
                <Sun className="w-3 h-3" />
                Light
              </button>
            </div>
          </div>

          {/* 4-State Realistic Conversation */}
          <div className="p-4 space-y-2.5">
            {/* Peer incoming */}
            <div className="flex justify-start">
              <div
                className={`px-3.5 py-2 rounded-2xl max-w-[82%] text-xs border ${
                  previewMode === 'light'
                    ? 'bg-white/90 border-slate-200 text-slate-800 shadow-sm'
                    : 'bg-white/12 border-white/15 text-slate-100'
                }`}
              >
                <p>Did the encrypted vault sync work across your devices?</p>
                <p className="text-[9px] opacity-60 text-right mt-0.5 font-mono-tabular">
                  18:01
                </p>
              </div>
            </div>

            {/* 1. READ */}
            <div className="flex justify-end">
              <div
                className={`px-3.5 py-2 rounded-2xl max-w-[85%] text-xs border ${
                  previewMode === 'light'
                    ? 'bg-emerald-100/90 border-emerald-300/70 text-emerald-950 shadow-sm'
                    : 'bg-emerald-500/25 border-emerald-400/30 text-white'
                }`}
              >
                <p>Yes! Verified &amp; opened by @nova.</p>
                <div className="flex items-center justify-end gap-1.5 mt-1">
                  <span className="text-[9px] uppercase tracking-wider font-semibold opacity-70">
                    Read
                  </span>
                  <span className="text-[10px] opacity-70 font-mono-tabular">
                    18:02
                  </span>
                  <MessageStatusTicks
                    status="read"
                    tickStyle={cfg}
                    mode={previewMode}
                  />
                </div>
              </div>
            </div>

            {/* 2. DELIVERED */}
            <div className="flex justify-end">
              <div
                className={`px-3.5 py-2 rounded-2xl max-w-[85%] text-xs border ${
                  previewMode === 'light'
                    ? 'bg-emerald-100/85 border-emerald-300/60 text-emerald-950 shadow-sm'
                    : 'bg-emerald-500/22 border-emerald-400/25 text-white'
                }`}
              >
                <p>Delivered to recipient device, unread so far.</p>
                <div className="flex items-center justify-end gap-1.5 mt-1">
                  <span className="text-[9px] uppercase tracking-wider font-semibold opacity-70">
                    Delivered
                  </span>
                  <span className="text-[10px] opacity-70 font-mono-tabular">
                    18:03
                  </span>
                  <MessageStatusTicks
                    status="delivered"
                    tickStyle={cfg}
                    mode={previewMode}
                  />
                </div>
              </div>
            </div>

            {/* 3. SENT */}
            <div className="flex justify-end">
              <div
                className={`px-3.5 py-2 rounded-2xl max-w-[85%] text-xs border ${
                  previewMode === 'light'
                    ? 'bg-emerald-100/80 border-emerald-300/55 text-emerald-950 shadow-sm'
                    : 'bg-emerald-500/20 border-emerald-400/25 text-white'
                }`}
              >
                <p>Committed to relay server (single custom tick).</p>
                <div className="flex items-center justify-end gap-1.5 mt-1">
                  <span className="text-[9px] uppercase tracking-wider font-semibold opacity-70">
                    Sent
                  </span>
                  <span className="text-[10px] opacity-70 font-mono-tabular">
                    18:04
                  </span>
                  <MessageStatusTicks
                    status="sent"
                    tickStyle={cfg}
                    mode={previewMode}
                  />
                </div>
              </div>
            </div>

            {/* 4. SENDING */}
            <div className="flex justify-end">
              <div
                className={`px-3.5 py-2 rounded-2xl max-w-[85%] text-xs border ${
                  previewMode === 'light'
                    ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900 shadow-sm'
                    : 'bg-white/10 border-white/15 text-slate-200'
                }`}
              >
                <p>Encrypting &amp; dispatching…</p>
                <div className="flex items-center justify-end gap-1.5 mt-1">
                  <span className="text-[9px] uppercase tracking-wider font-semibold opacity-70">
                    Sending
                  </span>
                  <span className="text-[10px] opacity-70 font-mono-tabular">
                    Now
                  </span>
                  <MessageStatusTicks
                    status="sending"
                    tickStyle={cfg}
                    mode={previewMode}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 8 Preset Themes + Appearance & Tuning Controls */}
        <div className="lg:col-span-6 space-y-4">
          {/* 8 Preset Themes */}
          <div className="rounded-3xl p-4 bg-white/6 border border-white/12 space-y-2.5">
            <p className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              8 Preset Tick Themes
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TICK_PRESET_THEMES.map((preset) => {
                const isSelected = cfg.presetThemeId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      patchCfg({
                        ...preset.patch,
                        presetThemeId: preset.id,
                      });
                    }}
                    className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-sm'
                        : 'bg-white/6 border-white/12 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span
                        className="w-3 h-3 rounded-full border border-white/40"
                        style={{ background: preset.swatch }}
                      />
                      <span
                        className="w-3 h-3 rounded-full border border-white/30 -ml-2"
                        style={{ background: preset.secondarySwatch }}
                      />
                    </div>
                    <p className="text-[11px] font-semibold truncate">
                      {preset.name}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color & Appearance Customization */}
          <div className="rounded-3xl p-4 bg-white/6 border border-white/12 space-y-3">
            <p className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-emerald-400" />
              Colors &amp; Adaptive Appearance
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
              <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white/8 cursor-pointer">
                <span>Primary</span>
                <input
                  type="color"
                  value={cfg.primaryColor}
                  onChange={(e) => patchCfg({ primaryColor: e.target.value })}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white/8 cursor-pointer">
                <span>Secondary</span>
                <input
                  type="color"
                  value={cfg.secondaryColor}
                  onChange={(e) => patchCfg({ secondaryColor: e.target.value })}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white/8 cursor-pointer">
                <span>Delivered</span>
                <input
                  type="color"
                  value={cfg.deliveredColor}
                  onChange={(e) => patchCfg({ deliveredColor: e.target.value })}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white/8 cursor-pointer">
                <span>Read</span>
                <input
                  type="color"
                  value={cfg.readColor}
                  onChange={(e) => patchCfg({ readColor: e.target.value })}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white/8 cursor-pointer">
                <span>Light Mode</span>
                <input
                  type="color"
                  value={cfg.lightModeColor}
                  onChange={(e) => patchCfg({ lightModeColor: e.target.value })}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white/8 cursor-pointer">
                <span>Dark Mode</span>
                <input
                  type="color"
                  value={cfg.darkModeColor}
                  onChange={(e) => patchCfg({ darkModeColor: e.target.value })}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            {/* Size + Animation + Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <p className="text-[11px] font-semibold text-slate-400 mb-1.5">
                  Tick Size
                </p>
                <WaterDropSegmented<TickSizeOption>
                  ariaLabel="Tick Size"
                  layout="grid-3"
                  size="sm"
                  variant="dark"
                  value={cfg.size}
                  onChange={(sz) => patchCfg({ size: sz })}
                  options={[
                    { id: 'sm', label: 'Small' },
                    { id: 'md', label: 'Medium' },
                    { id: 'lg', label: 'Large' },
                  ]}
                />
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-400 mb-1.5">
                  Animation Style
                </p>
                <select
                  value={cfg.animation}
                  onChange={(e) =>
                    patchCfg({
                      animation: e.target.value as TickAnimationStyle,
                    })
                  }
                  className="w-full h-9 px-3 rounded-xl bg-black/40 border border-white/15 text-xs text-white"
                >
                  {TICK_ANIMATION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} — {opt.hint}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Glow Intensity</span>
                  <span className="font-mono-tabular text-white">
                    {cfg.glowIntensity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={cfg.glowIntensity}
                  onChange={(e) =>
                    patchCfg({ glowIntensity: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Tick Opacity</span>
                  <span className="font-mono-tabular text-white">
                    {Math.round(cfg.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={1}
                  step={0.02}
                  value={cfg.opacity}
                  onChange={(e) =>
                    patchCfg({ opacity: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 20 ORIGINAL TICK STYLES GALLERY */}
      <section className="rounded-3xl p-4 bg-white/6 border border-white/12 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-emerald-400" />
              20 Original Tick Designs
            </h4>
            <p className="text-[11px] text-slate-400">
              Custom lightweight vector artwork · Tap any style to live-preview
            </p>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                  category === cat
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/8 text-slate-300 hover:bg-white/14'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
          {filteredDesigns.map((design) => {
            const active = cfg.designId === design.id;
            const previewStyle: TickStyleConfig = {
              ...cfg,
              designId: design.id,
            };
            return (
              <button
                key={design.id}
                type="button"
                onClick={() => patchCfg({ designId: design.id as TickDesignId })}
                className={`group rounded-2xl p-3 border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  active
                    ? 'bg-emerald-500/22 border-emerald-400 shadow-lg shadow-emerald-500/10'
                    : 'bg-white/6 border-white/10 hover:bg-white/12'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-mono-tabular opacity-60">
                    #{design.number.toString().padStart(2, '0')}
                  </span>
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-black/30 border border-white/10">
                    <MessageStatusTicks
                      status="sent"
                      tickStyle={previewStyle}
                      mode={previewMode}
                      compact
                    />
                    <MessageStatusTicks
                      status="read"
                      tickStyle={previewStyle}
                      mode={previewMode}
                      compact
                    />
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold text-white truncate">
                    {design.name}
                  </p>
                  <p className="text-[10px] text-slate-400 line-clamp-1">
                    {design.tagline}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* CUSTOM TICK EDITOR (#20) */}
      <section className="rounded-3xl p-4 bg-gradient-to-br from-white/8 to-emerald-500/8 border border-emerald-400/25 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
              <Wand2 className="w-4 h-4 text-emerald-400" />
              Custom Tick Editor (#20 Custom Tick)
            </h4>
            <p className="text-[11px] text-slate-300">
              Combine custom vector shapes, gradient angles, stroke weights &amp; glow into your signature receipt mark
            </p>
          </div>
          {cfg.designId !== 'custom' && (
            <button
              type="button"
              onClick={() => patchCfg({ designId: 'custom' })}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer"
            >
              Activate Custom Tick
            </button>
          )}
        </div>

        {/* Shape Selection */}
        <div>
          <p className="text-[11px] font-semibold text-slate-400 mb-1.5">
            Custom Vector Shape
          </p>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
            {CUSTOM_SHAPES.map((sh) => {
              const selected = cfg.customConfig.shape === sh.id;
              const shapePreviewCfg: TickStyleConfig = {
                ...cfg,
                designId: 'custom',
                customConfig: { ...cfg.customConfig, shape: sh.id },
              };
              return (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() =>
                    patchCfg({
                      designId: 'custom',
                      customConfig: { ...cfg.customConfig, shape: sh.id },
                    })
                  }
                  className={`p-2 rounded-2xl border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-emerald-500/25 border-emerald-400 text-white'
                      : 'bg-white/6 border-white/10 text-slate-300 hover:bg-white/12'
                  }`}
                >
                  <MessageStatusTicks
                    status="read"
                    tickStyle={shapePreviewCfg}
                    mode={previewMode}
                    compact
                  />
                  <span className="text-[10px] font-semibold">{sh.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Gradient, Angle & Stroke Weight */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl p-3 bg-black/25 border border-white/10 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-white">Dual Gradient</p>
              <p className="text-[10px] text-slate-400">
                Blend Primary → Secondary
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                patchCfg({
                  designId: 'custom',
                  customConfig: {
                    ...cfg.customConfig,
                    useGradient: !cfg.customConfig.useGradient,
                  },
                })
              }
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                cfg.customConfig.useGradient
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-white/10 text-slate-300'
              }`}
            >
              {cfg.customConfig.useGradient ? 'On' : 'Off'}
            </button>
          </div>

          <div className="rounded-2xl p-3 bg-black/25 border border-white/10">
            <div className="flex justify-between text-[11px] text-slate-300 mb-1">
              <span>Gradient Angle</span>
              <span className="font-mono-tabular">
                {cfg.customConfig.gradientAngle}°
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              step={15}
              disabled={!cfg.customConfig.useGradient}
              value={cfg.customConfig.gradientAngle}
              onChange={(e) =>
                patchCfg({
                  designId: 'custom',
                  customConfig: {
                    ...cfg.customConfig,
                    gradientAngle: Number(e.target.value),
                  },
                })
              }
              className="w-full accent-emerald-400 disabled:opacity-40"
            />
          </div>

          <div className="rounded-2xl p-3 bg-black/25 border border-white/10">
            <div className="flex justify-between text-[11px] text-slate-300 mb-1">
              <span>Stroke Weight</span>
              <span className="font-mono-tabular">
                {cfg.customConfig.strokeWidth.toFixed(1)}px
              </span>
            </div>
            <input
              type="range"
              min={1.2}
              max={3.0}
              step={0.1}
              value={cfg.customConfig.strokeWidth}
              onChange={(e) =>
                patchCfg({
                  designId: 'custom',
                  customConfig: {
                    ...cfg.customConfig,
                    strokeWidth: Number(e.target.value),
                  },
                })
              }
              className="w-full accent-emerald-400"
            />
          </div>
        </div>

        {/* Save Custom Preset Combination */}
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            maxLength={28}
            placeholder="Name your custom tick combo (e.g. Emerald Prism)"
            className="flex-1 h-10 px-3.5 rounded-2xl bg-black/35 border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/40"
          />
          <button
            type="button"
            onClick={handleSaveCustomCombination}
            className="min-h-[40px] px-4 rounded-2xl bg-white/15 hover:bg-white/22 border border-white/20 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <BookmarkPlus className="w-4 h-4 text-emerald-300" />
            Save Custom Combination
          </button>
        </div>

        {savedPresets.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-slate-400">
              Saved Custom Combinations ({savedPresets.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {savedPresets.map((preset) => (
                <div
                  key={preset.id}
                  className="flex items-center gap-2 pl-2.5 pr-1.5 py-1.5 rounded-2xl bg-black/30 border border-white/15 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadCustomPreset(preset)}
                    className="flex items-center gap-2 cursor-pointer"
                  >
                    <MessageStatusTicks
                      status="read"
                      tickStyle={{
                        ...DEFAULT_TICK_STYLE,
                        designId: 'custom',
                        primaryColor: preset.primaryColor,
                        secondaryColor: preset.secondaryColor,
                        deliveredColor: preset.deliveredColor,
                        readColor: preset.readColor,
                        lightModeColor: preset.lightModeColor,
                        darkModeColor: preset.darkModeColor,
                        size: preset.size,
                        animation: preset.animation,
                        glowIntensity: preset.glowIntensity,
                        opacity: preset.opacity,
                        customConfig: preset.customConfig,
                      }}
                      mode={previewMode}
                      compact
                    />
                    <span className="font-semibold text-white">
                      {preset.name}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomPreset(preset.id)}
                    className="p-1 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                    aria-label={`Delete ${preset.name}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
