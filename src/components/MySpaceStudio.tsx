import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Image as ImageIcon,
  MessageCircle,
  Palette,
  Phone,
  PhoneOff,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { VeilGuardMode } from '../lib/safetyMedia';
import { useCipher } from '../context/CipherContext';
import {
  DEFAULT_THEME_JSON,
  THEME_PRESETS,
  applyTheme,
  mergeChatTheme,
  resolveBubbleRadius,
  resolveEffectiveTheme,
  resolveFontFamilyCss,
  resolveWallpaperCss,
} from '../lib/theme';
import { Portal } from './Portal';
import { WaterDropSegmented } from './WaterDropSegmented';
import { WaterDropToggle } from './WaterDropToggle';
import { startRingtoneLoop } from '../lib/sound';
import { compressImageFile } from '../lib/media';
import {
  BubbleShape,
  CallAvatarSize,
  CallBgType,
  CallButtonStyle,
  CallRingtone,
  CallTimerSize,
  ChatRoom,
  HeaderStyle,
  HomeDpShape,
  HomeListStyle,
  MyVideoPosition,
  NavStyle,
  TickStyleConfig,
  ThemeFontFamily,
  BubblePhysicsType,
  ThemeJson,
  WallpaperType,
} from '../types/cipher';
import { Avatar } from './Avatar';
import { DEFAULT_TICK_STYLE, resolveTickStyle } from '../lib/ticks';
import { MessageStatusTicks } from './MessageStatusTicks';
import { TickStudioPanel } from './TickStudioPanel';

interface MySpaceStudioProps {
  onClose: () => void;
  targetChat?: ChatRoom | null;
  initialTab?: 'chat' | 'home' | 'call' | 'personalization';
  onPreviewInChatDone?: () => void;
}

const FONT_OPTIONS: ThemeFontFamily[] = [
  'Inter',
  'Quicksand',
  'JetBrains Mono',
  'Playfair Display',
  'Caveat',
  'Patrick Hand',
  'Poppins',
];

const QUICK_GRADIENTS = [
  { label: 'Obsidian Emerald', value: DEFAULT_THEME_JSON.chat.wallpaper_value },
  {
    label: 'Midnight Indigo',
    value: 'linear-gradient(160deg, #040615 0%, #0b1026 55%, #070b1a 100%)',
  },
  {
    label: 'Rose Dusk',
    value:
      'radial-gradient(60% 50% at 25% 15%, rgba(244, 114, 182, 0.28), transparent 60%), linear-gradient(165deg, #1a0b15 0%, #26101f 55%, #120810 100%)',
  },
  {
    label: 'Sunset Amber',
    value:
      'radial-gradient(60% 50% at 15% 15%, rgba(251, 146, 60, 0.28), transparent 60%), linear-gradient(165deg, #1b0b12 0%, #2b1322 50%, #140914 100%)',
  },
  {
    label: 'Aurora Ocean',
    value:
      'radial-gradient(60% 55% at 20% 20%, rgba(14, 165, 233, 0.28), transparent 60%), linear-gradient(165deg, #04121f 0%, #071e30 55%, #030d17 100%)',
  },
];

export const MySpaceStudio: React.FC<MySpaceStudioProps> = ({
  onClose,
  targetChat,
  initialTab = 'chat',
  onPreviewInChatDone,
}) => {
  const {
    firebaseUser,
    theme,
    themeJson,
    rawThemeJson,
    chatThemes,
    chats,
    myPublicUser,
    myPrivateUser,
    saveThemeJson,
    saveTickStyle,
    previewTickStyleInChat,
    saveChatThemeOverride,
    updateBubblePhysics,
  } = useCipher();

  const [tab, setTab] = useState<'chat' | 'home' | 'call' | 'personalization'>(
    initialTab as any
  );
  const [selectedChatId, setSelectedChatId] = useState<string>(
    targetChat?.id || ''
  );

  // Local live draft initialized from saved raw theme + optional per-chat override
  const initialDraft = useMemo<ThemeJson>(() => {
    const override = selectedChatId ? chatThemes[selectedChatId] : undefined;
    return {
      ...rawThemeJson,
      chat: mergeChatTheme(rawThemeJson.chat, override),
    };
  }, [rawThemeJson, chatThemes, selectedChatId]);

  const [draft, setDraft] = useState<ThemeJson>(initialDraft);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const chatBgUploadRef = useRef<HTMLInputElement>(null);
  const homeBgUploadRef = useRef<HTMLInputElement>(null);
  const callBgUploadRef = useRef<HTMLInputElement>(null);

  const updateDraft = (next: ThemeJson) => {
    setDraft(next);
    // Live instant preview CSS variable injection respecting Light/Dark mode
    const previewMode: 'dark' | 'light' =
      next.preset_id && next.preset_id !== rawThemeJson.preset_id
        ? next.preset_id === 'paper_white'
          ? 'light'
          : 'dark'
        : theme;
    const effective = resolveEffectiveTheme(next, previewMode);
    applyTheme(effective, effective.chat);
  };

  const applyPreset = (presetTheme: ThemeJson) => {
    updateDraft(presetTheme);
    setNotice('Preset preview applied. Save to persist.');
  };

  const handleSaveGlobal = async () => {
    setSaving(true);
    try {
      await saveThemeJson(draft);
      setNotice('Saved as My Theme across all chats.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveThisChatOnly = async () => {
    if (!selectedChatId) return;
    setSaving(true);
    try {
      await saveChatThemeOverride(selectedChatId, draft.chat);
      setNotice('Applied theme to this chat only.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearChatOverride = async () => {
    if (!selectedChatId) return;
    setSaving(true);
    try {
      await saveChatThemeOverride(selectedChatId, null);
      updateDraft(rawThemeJson);
      setNotice('Cleared per-chat override.');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyTickStyle = async (nextTick: TickStyleConfig) => {
    setSaving(true);
    try {
      const normalized = resolveTickStyle(nextTick);
      updateDraft({
        ...draft,
        tick_style: normalized,
      });
      await saveTickStyle(normalized);
      setNotice('Tick style applied across chats.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetTickDefault = async () => {
    setSaving(true);
    try {
      updateDraft({
        ...draft,
        tick_style: DEFAULT_TICK_STYLE,
      });
      await saveTickStyle(DEFAULT_TICK_STYLE);
      setNotice('Tick style reset to default.');
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewTicksInChat = async (nextTick: TickStyleConfig) => {
    setSaving(true);
    try {
      const normalized = resolveTickStyle(nextTick);
      updateDraft({
        ...draft,
        tick_style: normalized,
      });
      await previewTickStyleInChat(normalized);
      onClose();
      onPreviewInChatDone?.();
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    setSaving(true);
    try {
      updateDraft(DEFAULT_THEME_JSON);
      await saveThemeJson(DEFAULT_THEME_JSON);
      setNotice('Reset to Default theme.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadBg = async (
    e: React.ChangeEvent<HTMLInputElement>,
    scope: 'chat' | 'home' | 'call'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      if (scope === 'chat') {
        updateDraft({
          ...draft,
          chat: { ...draft.chat, wallpaper_type: 'image', wallpaper_value: dataUrl },
        });
      } else if (scope === 'home') {
        updateDraft({
          ...draft,
          home: { ...draft.home, wallpaper_type: 'image', wallpaper_value: dataUrl },
        });
      } else {
        updateDraft({
          ...draft,
          call: {
            ...draft.call,
            background_type: 'image',
            background_value: dataUrl,
          },
        });
      }
    } catch {
      setNotice('Could not process image.');
    }
  };

  const testRingtone = (rt: CallRingtone) => {
    const stop = startRingtoneLoop(rt);
    window.setTimeout(() => stop(), 2100);
  };

  const previewRadius = resolveBubbleRadius(draft.chat.bubble_shape);

  return (
    <Portal>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex flex-col bg-slate-50 dark:bg-[#050a12]/95 backdrop-blur-md text-slate-900 dark:text-slate-100"
      >
      {/* Top Studio Header */}
      <header className="px-4 pt-[calc(env(safe-area-inset-top,0px)+12px)] pb-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-emerald-500/18 border border-emerald-400/35 flex items-center justify-center text-emerald-600 dark:text-emerald-300">
            <Palette className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold">
              My Space
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {selectedChatId
                ? 'Customizing chat theme override or global theme'
                : 'Unified Theme Engine · Instant live preview'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            applyTheme(
              themeJson,
              selectedChatId ? chatThemes[selectedChatId] : undefined
            );
            onClose();
          }}
          className="min-h-[40px] min-w-[40px] rounded-full bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 flex items-center justify-center cursor-pointer"
          aria-label="Close My Space"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      {/* Main Scrollable Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 max-w-4xl w-full mx-auto pb-28">
        {/* 10 Presets Carousel */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
              10 Signature Presets (1-Click Apply)
            </p>
            {notice && (
              <span className="text-[11px] text-emerald-600 dark:text-emerald-300 font-medium">
                {notice}
              </span>
            )}
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {THEME_PRESETS.map((p) => {
              const active = draft.preset_id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.theme)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-2xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                    active
                      ? 'bg-emerald-50 dark:bg-white/18 border-emerald-500 dark:border-emerald-400 text-emerald-900 dark:text-white'
                      : 'bg-white dark:bg-white/6 border-slate-200 dark:border-white/12 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/12'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/40"
                    style={{ background: p.swatch }}
                  />
                  {p.name}
                </button>
              );
            })}
          </div>
        </section>

        {/* Global Typography & Color Strip */}
        <section className="rounded-3xl p-4 bg-white dark:bg-white/6 border border-slate-200 dark:border-white/12 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                Font Family
              </label>
              <div className="flex flex-wrap gap-1.5">
                {FONT_OPTIONS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => updateDraft({ ...draft, font_family: f })}
                    style={{ fontFamily: resolveFontFamilyCss(f) }}
                    className={`px-2.5 py-1.5 rounded-xl text-xs cursor-pointer border ${
                      draft.font_family === f
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold'
                        : 'bg-slate-100 dark:bg-white/8 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  <span>Font Size</span>
                  <span className="font-mono-tabular text-slate-900 dark:text-white">
                    {draft.font_size}px
                  </span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={20}
                  value={draft.font_size}
                  onChange={(e) =>
                    updateDraft({ ...draft, font_size: Number(e.target.value) })
                  }
                  className="w-full accent-emerald-500 dark:accent-emerald-400"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-[11px] text-slate-700 dark:text-slate-300">
                  <span>Accent</span>
                  <input
                    type="color"
                    value={draft.accent_color}
                    onChange={(e) =>
                      updateDraft({ ...draft, accent_color: e.target.value })
                    }
                    className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-[11px] text-slate-700 dark:text-slate-300">
                  <span>Text</span>
                  <input
                    type="color"
                    value={draft.text_color}
                    onChange={(e) =>
                      updateDraft({ ...draft, text_color: e.target.value })
                    }
                    className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-[11px] text-slate-700 dark:text-slate-300">
                  <span>Sub</span>
                  <input
                    type="color"
                    value={draft.sub_text_color}
                    onChange={(e) =>
                      updateDraft({ ...draft, sub_text_color: e.target.value })
                    }
                    className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* 4 My Space Tabs: [Chat] [Home] [Call] [Tick Studio] */}
        <WaterDropSegmented<'chat' | 'home' | 'call' | 'personalization'>
          ariaLabel="Studio workspace tabs"
          layout="grid-2-4"
          size="md"
          variant="dark"
          value={tab}
          onChange={(t) => setTab(t)}
          options={[
            { id: 'chat', label: 'Chat' },
            { id: 'home', label: 'Home' },
            { id: 'call', label: 'Call' },
            { id: 'personalization', label: 'Tick Studio' },
          ]}
        />

        {/* TAB 4: PERSONALIZATION -> TICK STUDIO */}
        {tab === 'personalization' && (
          <div key="studio-tick" className="cipher-panel-enter">
            <TickStudioPanel
              uid={firebaseUser?.uid}
              value={resolveTickStyle(draft.tick_style)}
              appMode={theme}
              saving={saving}
              onChange={(nextTick) =>
                updateDraft({
                  ...draft,
                  tick_style: nextTick,
                })
              }
              onApplyTickStyle={handleApplyTickStyle}
              onResetDefault={handleResetTickDefault}
              onPreviewInChat={handlePreviewTicksInChat}
            />
          </div>
        )}

        {/* TAB 1: CHAT CUSTOMIZATION + LIVE PREVIEW */}
        {tab === 'chat' && (
          <div key="studio-chat" className="cipher-panel-enter grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Live Chat Preview */}
            <div
              className="rounded-3xl overflow-hidden border border-white/15 flex flex-col min-h-[340px]"
              style={{
                background: resolveWallpaperCss(
                  draft.chat.wallpaper_type,
                  draft.chat.wallpaper_value
                ),
                fontFamily: resolveFontFamilyCss(draft.font_family),
              }}
            >
              <div
                className={`px-4 py-3 flex items-center justify-between border-b border-white/10 ${
                  draft.chat.header_style === 'glass'
                    ? 'backdrop-blur-xl bg-white/10'
                    : draft.chat.header_style === 'solid'
                    ? 'bg-slate-950/90'
                    : 'bg-transparent'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Avatar name="@nova" size="sm" />
                  <div>
                    <p
                      className="text-sm font-semibold"
                      style={{ color: draft.text_color }}
                    >
                      @nova
                    </p>
                    <p
                      className="text-[10px]"
                      style={{ color: draft.sub_text_color }}
                    >
                      End-to-end encrypted
                    </p>
                  </div>
                </div>
                <Phone
                  className="w-4 h-4"
                  style={{ color: draft.accent_color }}
                />
              </div>

              <div className="flex-1 p-4 space-y-3 flex flex-col justify-center">
                <div className="flex items-end gap-2">
                  {draft.chat.show_dp_in_chat && <Avatar name="@nova" size="sm" />}
                  <div
                    className="px-3.5 py-2.5 max-w-[78%] border border-white/15 backdrop-blur-md"
                    style={{
                      background: draft.chat.other_bubble_color,
                      color: draft.chat.other_bubble_text,
                      borderRadius: previewRadius,
                      opacity: draft.chat.bubble_opacity,
                      fontSize: `${draft.font_size}px`,
                    }}
                  >
                    <p>Does this bubble shape & tint look crisp?</p>
                    {draft.chat.show_time && (
                      <p className="text-[10px] opacity-65 text-right mt-1">
                        18:04
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex justify-end">
                  <div
                    className="px-3.5 py-2.5 max-w-[78%] border border-white/20 backdrop-blur-md"
                    style={{
                      background: draft.chat.my_bubble_color,
                      color: draft.chat.my_bubble_text,
                      borderRadius: previewRadius,
                      borderBottomRightRadius:
                        draft.chat.bubble_shape === 'tail' ? '4px' : previewRadius,
                      opacity: draft.chat.bubble_opacity,
                      fontSize: `${draft.font_size}px`,
                    }}
                  >
                    <p>Love the glass refraction & colors.</p>
                    {draft.chat.show_time && (
                      <div className="text-[10px] opacity-85 mt-1 flex items-center justify-end gap-1.5">
                        <span>18:05</span>
                        <MessageStatusTicks
                          status="read"
                          tickStyle={draft.tick_style}
                          mode={theme}
                          compact
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Chat Controls */}
            <div className="rounded-3xl p-4 bg-white dark:bg-white/6 border border-slate-200 dark:border-white/12 space-y-4">
              {/* Target Chat Scope Selector */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  Per-Chat Theme Target
                </label>
                <select
                  value={selectedChatId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setSelectedChatId(cid);
                    const over = cid ? chatThemes[cid] : undefined;
                    updateDraft({
                      ...draft,
                      chat: mergeChatTheme(rawThemeJson.chat, over),
                    });
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-white dark:bg-black/40 border border-slate-200 dark:border-white/15 text-xs text-slate-800 dark:text-slate-100"
                >
                  <option value="">All Chats (Global Theme)</option>
                  {chats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title || `Chat ${c.id.slice(0, 12)}`}
                      {chatThemes[c.id] ? ' (Custom)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Wallpaper Type & Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Chat Wallpaper</span>
                  <input
                    ref={chatBgUploadRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUploadBg(e, 'chat')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => chatBgUploadRef.current?.click()}
                    className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/18"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Upload Photo
                  </button>
                </div>
                <WaterDropSegmented<WallpaperType>
                  ariaLabel="Chat wallpaper type"
                  layout="grid-4"
                  size="xs"
                  variant="dark"
                  value={draft.chat.wallpaper_type}
                  onChange={(wt) =>
                    updateDraft({
                      ...draft,
                      chat: { ...draft.chat, wallpaper_type: wt },
                    })
                  }
                  options={[
                    { id: 'color', label: 'Color' },
                    { id: 'gradient', label: 'Gradient' },
                    { id: 'image', label: 'Image' },
                    { id: 'video', label: 'Video' },
                  ]}
                />
                {draft.chat.wallpaper_type === 'color' ? (
                  <input
                    type="color"
                    value={
                      draft.chat.wallpaper_value.startsWith('#')
                        ? draft.chat.wallpaper_value
                        : '#070e18'
                    }
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        chat: {
                          ...draft.chat,
                          wallpaper_value: e.target.value,
                        },
                      })
                    }
                    className="w-full h-10 rounded-xl bg-transparent cursor-pointer"
                  />
                ) : draft.chat.wallpaper_type === 'gradient' ? (
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_GRADIENTS.map((g) => (
                      <button
                        key={g.label}
                        type="button"
                        onClick={() =>
                          updateDraft({
                            ...draft,
                            chat: { ...draft.chat, wallpaper_value: g.value },
                          })
                        }
                        className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/18"
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <input
                    type="url"
                    value={draft.chat.wallpaper_value}
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        chat: {
                          ...draft.chat,
                          wallpaper_value: e.target.value,
                        },
                      })
                    }
                    placeholder="Paste image or video URL..."
                    className="w-full h-9 px-3 rounded-xl bg-white dark:bg-black/35 border border-slate-200 dark:border-white/15 text-xs text-slate-800 dark:text-slate-100"
                  />
                )}
              </div>

              {/* Bubble Colors */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300">
                  <span>My Bubble</span>
                  <input
                    type="color"
                    value={
                      draft.chat.my_bubble_color.startsWith('#')
                        ? draft.chat.my_bubble_color
                        : '#10b981'
                    }
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        chat: { ...draft.chat, my_bubble_color: e.target.value },
                      })
                    }
                    className="w-6 h-6 rounded cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300">
                  <span>Other Bubble</span>
                  <input
                    type="color"
                    value={
                      draft.chat.other_bubble_color.startsWith('#')
                        ? draft.chat.other_bubble_color
                        : '#1e293b'
                    }
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        chat: {
                          ...draft.chat,
                          other_bubble_color: e.target.value,
                        },
                      })
                    }
                    className="w-6 h-6 rounded cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300">
                  <span>My Text</span>
                  <input
                    type="color"
                    value={draft.chat.my_bubble_text}
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        chat: { ...draft.chat, my_bubble_text: e.target.value },
                      })
                    }
                    className="w-6 h-6 rounded cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300">
                  <span>Other Text</span>
                  <input
                    type="color"
                    value={draft.chat.other_bubble_text}
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        chat: {
                          ...draft.chat,
                          other_bubble_text: e.target.value,
                        },
                      })
                    }
                    className="w-6 h-6 rounded cursor-pointer"
                  />
                </label>
              </div>

              {/* Bubble Shape & Header Style */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Bubble Shape
                  </p>
                  <WaterDropSegmented<BubbleShape>
                    ariaLabel="Bubble shape"
                    layout="grid-2"
                    size="xs"
                    variant="dark"
                    value={draft.chat.bubble_shape}
                    onChange={(s) =>
                      updateDraft({
                        ...draft,
                        chat: { ...draft.chat, bubble_shape: s },
                      })
                    }
                    options={[
                      { id: 'rounded', label: 'Rounded' },
                      { id: 'tail', label: 'Tail' },
                      { id: 'square', label: 'Square' },
                      { id: 'pill', label: 'Pill' },
                    ]}
                  />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Header Style
                  </p>
                  <WaterDropSegmented<HeaderStyle>
                    ariaLabel="Header style"
                    layout="grid-3"
                    size="xs"
                    variant="dark"
                    value={draft.chat.header_style}
                    onChange={(hs) =>
                      updateDraft({
                        ...draft,
                        chat: { ...draft.chat, header_style: hs },
                      })
                    }
                    options={[
                      { id: 'glass', label: 'Glass' },
                      { id: 'solid', label: 'Solid' },
                      { id: 'transparent', label: 'Clear' },
                    ]}
                  />
                </div>
              </div>

              {/* Opacity + Toggles */}
              <div className="space-y-2">
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Bubble Opacity</span>
                  <span className="font-mono-tabular text-slate-800 dark:text-slate-200">{Math.round(draft.chat.bubble_opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={1}
                  step={0.02}
                  value={draft.chat.bubble_opacity}
                  onChange={(e) =>
                    updateDraft({
                      ...draft,
                      chat: {
                        ...draft.chat,
                        bubble_opacity: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-emerald-500 dark:accent-emerald-400"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/6 border border-slate-200 dark:border-white/10">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Show DP in Chat
                    </span>
                    <WaterDropToggle
                      size="sm"
                      ariaLabel="Show DP in Chat"
                      checked={draft.chat.show_dp_in_chat}
                      onChange={() =>
                        updateDraft({
                          ...draft,
                          chat: {
                            ...draft.chat,
                            show_dp_in_chat: !draft.chat.show_dp_in_chat,
                          },
                        })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/6 border border-slate-200 dark:border-white/10">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Show Time
                    </span>
                    <WaterDropToggle
                      size="sm"
                      ariaLabel="Show Time in Chat"
                      checked={draft.chat.show_time}
                      onChange={() =>
                        updateDraft({
                          ...draft,
                          chat: {
                            ...draft.chat,
                            show_time: !draft.chat.show_time,
                          },
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Bubble Physics Quick Selector */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-white/10">
                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Bubble Physics</span>
                  <span className="capitalize text-slate-800 dark:text-slate-200 font-semibold">
                    {myPrivateUser?.bubblePhysics || 'off'}
                  </span>
                </div>
                <WaterDropSegmented<BubblePhysicsType>
                  ariaLabel="Bubble physics effect"
                  layout="grid-3"
                  size="xs"
                  variant="dark"
                  value={myPrivateUser?.bubblePhysics || 'off'}
                  onChange={(phys) => updateBubblePhysics({ bubblePhysics: phys })}
                  options={[
                    { id: 'off', label: 'Off' },
                    { id: 'bounce', label: 'Bounce' },
                    { id: 'wobble', label: 'Wobble' },
                    { id: 'float', label: 'Float' },
                    { id: 'shake', label: 'Shake' },
                    { id: 'pop', label: 'Pop' },
                  ]}
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: HOME CUSTOMIZATION + LIVE PREVIEW */}
        {tab === 'home' && (
          <div key="studio-home" className="cipher-panel-enter grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Live Home Preview */}
            <div
              className="rounded-3xl p-4 border border-white/15 flex flex-col justify-between min-h-[340px]"
              style={{
                background: resolveWallpaperCss(
                  draft.home.wallpaper_type,
                  draft.home.wallpaper_value
                ),
                fontFamily: resolveFontFamilyCss(draft.font_family),
              }}
            >
              <div className="space-y-3">
                <div
                  className="px-4 py-2.5 rounded-2xl border border-white/15 backdrop-blur-md flex items-center justify-between"
                  style={{ background: draft.home.header_color }}
                >
                  <span
                    className="font-display font-bold text-base"
                    style={{ color: draft.accent_color }}
                  >
                    Ciphers
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ background: draft.home.unread_badge_color }}
                  />
                </div>

                <div className="space-y-2">
                  {[
                    { handle: '@nova', preview: 'Ready for midnight test?', unread: true },
                    { handle: '@kai', preview: 'Encrypted file received', unread: false },
                  ].map((item) => (
                    <div
                      key={item.handle}
                      className={`flex items-center gap-3 backdrop-blur-md border border-white/12 ${
                        draft.home.list_style === 'compact'
                          ? 'px-3 py-2 rounded-xl bg-white/8'
                          : draft.home.list_style === 'cards'
                          ? 'px-4 py-3.5 rounded-3xl bg-white/12 shadow-lg'
                          : 'px-3.5 py-2.5 rounded-2xl bg-white/8'
                      }`}
                    >
                      {draft.home.dp_shape !== 'hide' && (
                        <div
                          className={`w-10 h-10 bg-emerald-500/30 border border-white/30 flex items-center justify-center font-bold text-xs ${
                            draft.home.dp_shape === 'square'
                              ? 'rounded-xl'
                              : 'rounded-full'
                          }`}
                        >
                          {item.handle.slice(1, 3).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className="text-sm font-semibold"
                          style={{ color: draft.text_color }}
                        >
                          {item.handle}
                        </p>
                        {draft.home.show_preview && (
                          <p
                            className="text-xs truncate"
                            style={{ color: draft.sub_text_color }}
                          >
                            {item.preview}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        {draft.home.show_time && (
                          <span
                            className="text-[10px]"
                            style={{ color: draft.sub_text_color }}
                          >
                            18:02
                          </span>
                        )}
                        {item.unread && (
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ background: draft.home.unread_badge_color }}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Preview Bottom Nav */}
              <div
                className={`mt-4 px-4 py-2.5 border border-white/15 backdrop-blur-md flex items-center justify-around ${
                  draft.home.nav_style === 'pill'
                    ? 'rounded-[26px] mx-2'
                    : draft.home.nav_style === 'full'
                    ? 'rounded-xl'
                    : 'rounded-2xl bg-transparent border-transparent'
                }`}
                style={{
                  background:
                    draft.home.nav_style === 'minimal'
                      ? 'transparent'
                      : draft.home.nav_color,
                }}
              >
                <span
                  className="text-xs font-bold flex items-center gap-1"
                  style={{ color: draft.home.active_tab_color }}
                >
                  <MessageCircle className="w-4 h-4" />
                  Ciphers
                </span>
                <span
                  className="text-[11px] font-medium"
                  style={{ color: draft.home.inactive_tab_color }}
                >
                  Signals
                </span>
                <span
                  className="text-[11px] font-medium"
                  style={{ color: draft.home.inactive_tab_color }}
                >
                  Echoes
                </span>
                <span
                  className="text-[11px] font-medium"
                  style={{ color: draft.home.inactive_tab_color }}
                >
                  Circles
                </span>
                <span
                  className="text-[11px] font-medium"
                  style={{ color: draft.home.inactive_tab_color }}
                >
                  Vault
                </span>
              </div>
            </div>

            {/* Home Controls */}
            <div className="rounded-3xl p-4 bg-white dark:bg-white/6 border border-slate-200 dark:border-white/12 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Home Wallpaper</span>
                <input
                  ref={homeBgUploadRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadBg(e, 'home')}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => homeBgUploadRef.current?.click()}
                  className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/18"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Upload Image
                </button>
              </div>

              <WaterDropSegmented<HomeListStyle>
                ariaLabel="Home list style"
                layout="grid-3"
                size="sm"
                variant="dark"
                value={draft.home.list_style}
                onChange={(ls) =>
                  updateDraft({
                    ...draft,
                    home: { ...draft.home, list_style: ls },
                  })
                }
                options={[
                  { id: 'list', label: 'List' },
                  { id: 'cards', label: 'Cards' },
                  { id: 'compact', label: 'Compact' },
                ]}
              />

              <WaterDropSegmented<HomeDpShape>
                ariaLabel="Home avatar shape"
                layout="grid-3"
                size="sm"
                variant="dark"
                value={draft.home.dp_shape}
                onChange={(ds) =>
                  updateDraft({
                    ...draft,
                    home: { ...draft.home, dp_shape: ds },
                  })
                }
                options={[
                  { id: 'circle', label: 'DP: Circle' },
                  { id: 'square', label: 'DP: Square' },
                  { id: 'hide', label: 'DP: Hide' },
                ]}
              />

              <WaterDropSegmented<NavStyle>
                ariaLabel="Navigation bar style"
                layout="grid-3"
                size="sm"
                variant="dark"
                value={draft.home.nav_style}
                onChange={(ns) =>
                  updateDraft({
                    ...draft,
                    home: { ...draft.home, nav_style: ns },
                  })
                }
                options={[
                  { id: 'pill', label: 'Nav: Pill' },
                  { id: 'full', label: 'Nav: Full' },
                  { id: 'minimal', label: 'Nav: Minimal' },
                ]}
              />

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300">
                  <span>Unread Badge</span>
                  <input
                    type="color"
                    value={draft.home.unread_badge_color}
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        home: {
                          ...draft.home,
                          unread_badge_color: e.target.value,
                        },
                      })
                    }
                    className="w-6 h-6 rounded cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300">
                  <span>Active Tab</span>
                  <input
                    type="color"
                    value={draft.home.active_tab_color}
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        home: {
                          ...draft.home,
                          active_tab_color: e.target.value,
                        },
                      })
                    }
                    className="w-6 h-6 rounded cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300">
                  <span>Inactive Tab</span>
                  <input
                    type="color"
                    value={draft.home.inactive_tab_color}
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        home: {
                          ...draft.home,
                          inactive_tab_color: e.target.value,
                        },
                      })
                    }
                    className="w-6 h-6 rounded cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300">
                  <span>Header Tint</span>
                  <input
                    type="color"
                    value={
                      draft.home.header_color.startsWith('#')
                        ? draft.home.header_color
                        : '#090f19'
                    }
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        home: { ...draft.home, header_color: e.target.value },
                      })
                    }
                    className="w-6 h-6 rounded cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateDraft({
                      ...draft,
                      home: {
                        ...draft.home,
                        show_preview: !draft.home.show_preview,
                      },
                    })
                  }
                  className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/15"
                >
                  Show Preview: {draft.home.show_preview ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateDraft({
                      ...draft,
                      home: { ...draft.home, show_time: !draft.home.show_time },
                    })
                  }
                  className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/15"
                >
                  Show Time: {draft.home.show_time ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: CALL CUSTOMIZATION + FAKE INCOMING CALL PREVIEW */}
        {tab === 'call' && (
          <div key="studio-call" className="cipher-panel-enter grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Fake Incoming Call Preview */}
            <div
              className="relative rounded-3xl p-6 border border-white/15 flex flex-col items-center justify-between min-h-[360px] overflow-hidden text-white"
              style={{
                background:
                  draft.call.background_type === 'image'
                    ? `linear-gradient(rgba(5,10,18,0.45), rgba(5,10,18,0.65)), url("${draft.call.background_value}") center / cover no-repeat`
                    : draft.call.background_value,
                fontFamily: resolveFontFamilyCss(draft.font_family),
              }}
            >
              {draft.call.background_type === 'blurred_dp' && (
                <div
                  className="absolute inset-0 opacity-45 blur-2xl scale-125 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 35%, rgba(16,185,129,0.45), transparent 65%)',
                  }}
                />
              )}

              <div className="relative z-10 text-center space-y-3 mt-4">
                <span className="text-[11px] uppercase tracking-widest text-white/75 font-semibold">
                  Incoming Encrypted Call
                </span>
                <div className="flex justify-center">
                  <div
                    className={`overflow-hidden border-2 border-white/35 shadow-2xl ${
                      draft.call.avatar_shape === 'square'
                        ? 'rounded-3xl'
                        : 'rounded-full'
                    } ${
                      draft.call.avatar_size === 'small'
                        ? 'w-16 h-16'
                        : draft.call.avatar_size === 'medium'
                        ? 'w-24 h-24'
                        : 'w-32 h-32'
                    }`}
                  >
                    <Avatar
                      name={myPublicUser?.username ? `@${myPublicUser.username}` : '@nova'}
                      photoURL={myPublicUser?.photoURL}
                      size="2xl"
                      className="w-full h-full rounded-none"
                    />
                  </div>
                </div>
                <div>
                  <p className="font-display text-xl font-bold">@nova</p>
                  <p
                    className={`font-mono-tabular text-white/80 mt-0.5 ${
                      draft.call.timer_size === 'large' ? 'text-base' : 'text-xs'
                    }`}
                  >
                    00:14 · Self PIP: {draft.call.my_video_position.replace('_', ' ')}
                  </p>
                </div>
              </div>

              <div className="relative z-10 flex items-center justify-center gap-6 mb-3">
                <button
                  type="button"
                  style={{ background: draft.call.decline_color }}
                  className={`flex items-center justify-center gap-2 text-white font-semibold shadow-lg ${
                    draft.call.button_style === 'pill'
                      ? 'px-6 py-3 rounded-full text-xs'
                      : 'w-14 h-14 rounded-full'
                  }`}
                >
                  <PhoneOff className="w-5 h-5" />
                  {draft.call.button_style === 'pill' && 'Decline'}
                </button>
                <button
                  type="button"
                  style={{ background: draft.call.accept_color }}
                  className={`flex items-center justify-center gap-2 text-slate-950 font-semibold shadow-lg ${
                    draft.call.button_style === 'pill'
                      ? 'px-6 py-3 rounded-full text-xs'
                      : 'w-14 h-14 rounded-full'
                  }`}
                >
                  <Phone className="w-5 h-5" />
                  {draft.call.button_style === 'pill' && 'Accept'}
                </button>
              </div>
            </div>

            {/* Call Controls */}
            <div className="rounded-3xl p-4 bg-white dark:bg-white/6 border border-slate-200 dark:border-white/12 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Call Background</span>
                <input
                  ref={callBgUploadRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadBg(e, 'call')}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => callBgUploadRef.current?.click()}
                  className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/18"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Upload Image
                </button>
              </div>

              <WaterDropSegmented<CallBgType>
                ariaLabel="Call screen background type"
                layout="grid-4"
                size="xs"
                variant="dark"
                value={draft.call.background_type}
                onChange={(bt) =>
                  updateDraft({
                    ...draft,
                    call: { ...draft.call, background_type: bt },
                  })
                }
                options={[
                  { id: 'blurred_dp', label: 'Blurred DP' },
                  { id: 'gradient', label: 'Gradient' },
                  { id: 'color', label: 'Color' },
                  { id: 'image', label: 'Image' },
                ]}
              />

              <WaterDropSegmented<CallAvatarSize>
                ariaLabel="Call avatar size"
                layout="grid-3"
                size="xs"
                variant="dark"
                value={draft.call.avatar_size}
                onChange={(sz) =>
                  updateDraft({
                    ...draft,
                    call: { ...draft.call, avatar_size: sz },
                  })
                }
                options={[
                  { id: 'small', label: 'Avatar: Small' },
                  { id: 'medium', label: 'Avatar: Medium' },
                  { id: 'large', label: 'Avatar: Large' },
                ]}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <WaterDropSegmented<'circle' | 'square'>
                  ariaLabel="Call avatar shape"
                  layout="grid-2"
                  size="xs"
                  variant="dark"
                  value={draft.call.avatar_shape}
                  onChange={(shape) =>
                    updateDraft({
                      ...draft,
                      call: { ...draft.call, avatar_shape: shape },
                    })
                  }
                  options={[
                    { id: 'circle', label: 'Avatar: Circle' },
                    { id: 'square', label: 'Avatar: Square' },
                  ]}
                />
                <WaterDropSegmented<CallButtonStyle>
                  ariaLabel="Call button style"
                  layout="grid-2"
                  size="xs"
                  variant="dark"
                  value={draft.call.button_style}
                  onChange={(style) =>
                    updateDraft({
                      ...draft,
                      call: { ...draft.call, button_style: style },
                    })
                  }
                  options={[
                    { id: 'round', label: 'Buttons: Round' },
                    { id: 'pill', label: 'Buttons: Pill' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300">
                  <span>Accept Color</span>
                  <input
                    type="color"
                    value={draft.call.accept_color}
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        call: { ...draft.call, accept_color: e.target.value },
                      })
                    }
                    className="w-6 h-6 rounded cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300">
                  <span>Decline Color</span>
                  <input
                    type="color"
                    value={draft.call.decline_color}
                    onChange={(e) =>
                      updateDraft({
                        ...draft,
                        call: { ...draft.call, decline_color: e.target.value },
                      })
                    }
                    className="w-6 h-6 rounded cursor-pointer"
                  />
                </label>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  Ringtone &amp; Test
                </p>
                <WaterDropSegmented<CallRingtone>
                  ariaLabel="Call ringtone"
                  layout="grid-4"
                  size="sm"
                  variant="dark"
                  value={draft.call.ringtone}
                  onChange={(rt) => {
                    updateDraft({
                      ...draft,
                      call: { ...draft.call, ringtone: rt },
                    });
                    testRingtone(rt);
                  }}
                  options={[
                    {
                      id: 'soft',
                      label: (
                        <span className="inline-flex items-center gap-1">
                          <Volume2 className="w-3 h-3" />
                          <span>Soft</span>
                        </span>
                      ),
                    },
                    {
                      id: 'classic',
                      label: (
                        <span className="inline-flex items-center gap-1">
                          <Volume2 className="w-3 h-3" />
                          <span>Classic</span>
                        </span>
                      ),
                    },
                    {
                      id: 'melody',
                      label: (
                        <span className="inline-flex items-center gap-1">
                          <Volume2 className="w-3 h-3" />
                          <span>Melody</span>
                        </span>
                      ),
                    },
                    {
                      id: 'silent',
                      label: (
                        <span className="inline-flex items-center gap-1">
                          <Volume2 className="w-3 h-3" />
                          <span>Silent</span>
                        </span>
                      ),
                    },
                  ]}
                />
              </div>

              <WaterDropSegmented<MyVideoPosition>
                ariaLabel="Self video PIP position"
                layout="grid-3"
                size="xs"
                variant="dark"
                value={draft.call.my_video_position}
                onChange={(pos) =>
                  updateDraft({
                    ...draft,
                    call: { ...draft.call, my_video_position: pos },
                  })
                }
                options={[
                  { id: 'top_right', label: 'PIP: Top Right' },
                  { id: 'bottom_right', label: 'PIP: Bottom Right' },
                  { id: 'full', label: 'PIP: Full' },
                ]}
              />

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateDraft({
                      ...draft,
                      call: {
                        ...draft.call,
                        timer_size:
                          draft.call.timer_size === 'large' ? 'small' : 'large',
                      },
                    })
                  }
                  className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/15"
                >
                  Timer Size: {draft.call.timer_size}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateDraft({
                      ...draft,
                      call: { ...draft.call, vibrate: !draft.call.vibrate },
                    })
                  }
                  className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-white/8 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer hover:bg-slate-200 dark:hover:bg-white/15"
                >
                  Vibrate: {draft.call.vibrate ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sticky Action Bar (Theme Tabs) */}
      {tab !== 'personalization' && (
        <footer className="px-4 py-3 pb-safe border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#050a12]/90 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={handleResetDefault}
            className="min-h-[42px] px-3.5 rounded-2xl bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/15 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Default
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {selectedChatId && chatThemes[selectedChatId] && (
              <button
                type="button"
                disabled={saving}
                onClick={handleClearChatOverride}
                className="min-h-[42px] px-3 rounded-2xl bg-rose-500/15 text-rose-300 text-xs font-semibold cursor-pointer"
              >
                Clear Chat Override
              </button>
            )}
            {selectedChatId && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveThisChatOnly}
                className="min-h-[42px] px-4 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Apply to This Chat Only
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveGlobal}
              className="min-h-[42px] px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save as My Theme
            </button>
          </div>
        </footer>
      )}
    </motion.div>
    </Portal>
  );
};
