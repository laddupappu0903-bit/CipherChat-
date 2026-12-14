import {
  BubbleShape,
  ChatThemeConfig,
  ThemeFontFamily,
  ThemeJson,
} from '../types/cipher';
import { DEFAULT_TICK_STYLE, resolveTickStyle } from './ticks';

export interface ThemePreset {
  id: string;
  name: string;
  swatch: string;
  theme: ThemeJson;
}

export const DEFAULT_THEME_JSON: ThemeJson = {
  preset_id: 'default_dark',
  font_family: 'Inter',
  font_size: 15,
  accent_color: '#10b981',
  text_color: '#f1f5f9',
  sub_text_color: '#94a3b8',
  tick_style: DEFAULT_TICK_STYLE,
  chat: {
    wallpaper_type: 'gradient',
    wallpaper_value:
      'radial-gradient(65% 55% at 14% 10%, rgba(16, 185, 129, 0.20) 0%, transparent 62%), radial-gradient(58% 52% at 88% 16%, rgba(56, 189, 248, 0.18) 0%, transparent 60%), linear-gradient(165deg, #050a12 0%, #070e18 48%, #04070d 100%)',
    my_bubble_color: 'rgba(16, 185, 129, 0.36)',
    my_bubble_text: '#f8fafc',
    other_bubble_color: 'rgba(255, 255, 255, 0.12)',
    other_bubble_text: '#f1f5f9',
    bubble_shape: 'rounded',
    bubble_opacity: 0.92,
    show_dp_in_chat: true,
    show_time: true,
    header_style: 'glass',
    swipe_to_reply: true,
  },
  home: {
    wallpaper_type: 'gradient',
    wallpaper_value:
      'radial-gradient(65% 55% at 14% 10%, rgba(16, 185, 129, 0.24) 0%, transparent 62%), radial-gradient(58% 52% at 88% 16%, rgba(56, 189, 248, 0.22) 0%, transparent 60%), linear-gradient(165deg, #050a12 0%, #070e18 48%, #04070d 100%)',
    list_style: 'list',
    dp_shape: 'circle',
    show_preview: true,
    show_time: true,
    unread_badge_color: '#10b981',
    header_color: 'rgba(9, 15, 25, 0.44)',
    nav_style: 'pill',
    nav_color: 'rgba(10, 16, 26, 0.48)',
    active_tab_color: '#34d399',
    inactive_tab_color: '#94a3b8',
  },
  call: {
    background_type: 'blurred_dp',
    background_value: 'linear-gradient(165deg, #07131e 0%, #0d1d2e 100%)',
    avatar_size: 'large',
    avatar_shape: 'circle',
    button_style: 'round',
    accept_color: '#10b981',
    decline_color: '#f43f5e',
    ringtone: 'soft',
    vibrate: true,
    timer_size: 'large',
    my_video_position: 'top_right',
  },
};

function makePreset(
  id: string,
  name: string,
  swatch: string,
  overrides: {
    font_family?: ThemeFontFamily;
    accent_color: string;
    text_color?: string;
    sub_text_color?: string;
    wallpaper: string;
    myBubble: string;
    myBubbleText?: string;
    otherBubble: string;
    otherBubbleText?: string;
    headerColor?: string;
    navColor?: string;
    callBg?: string;
  }
): ThemePreset {
  return {
    id,
    name,
    swatch,
    theme: {
      ...DEFAULT_THEME_JSON,
      preset_id: id,
      font_family: overrides.font_family || 'Inter',
      accent_color: overrides.accent_color,
      text_color: overrides.text_color || '#f8fafc',
      sub_text_color: overrides.sub_text_color || '#94a3b8',
      chat: {
        ...DEFAULT_THEME_JSON.chat,
        wallpaper_type: 'gradient',
        wallpaper_value: overrides.wallpaper,
        my_bubble_color: overrides.myBubble,
        my_bubble_text: overrides.myBubbleText || overrides.text_color || '#f8fafc',
        other_bubble_color: overrides.otherBubble,
        other_bubble_text:
          overrides.otherBubbleText || overrides.text_color || '#f1f5f9',
      },
      home: {
        ...DEFAULT_THEME_JSON.home,
        wallpaper_type: 'gradient',
        wallpaper_value: overrides.wallpaper,
        unread_badge_color: overrides.accent_color,
        active_tab_color: overrides.accent_color,
        header_color: overrides.headerColor || DEFAULT_THEME_JSON.home.header_color,
        nav_color: overrides.navColor || DEFAULT_THEME_JSON.home.nav_color,
      },
      call: {
        ...DEFAULT_THEME_JSON.call,
        background_type: 'gradient',
        background_value: overrides.callBg || overrides.wallpaper,
        accept_color: overrides.accent_color,
      },
    },
  };
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'default_dark',
    name: 'Default Dark',
    swatch: '#10b981',
    theme: DEFAULT_THEME_JSON,
  },
  makePreset('midnight', 'Midnight', '#6366f1', {
    accent_color: '#818cf8',
    wallpaper: 'linear-gradient(160deg, #040615 0%, #0b1026 55%, #070b1a 100%)',
    myBubble: 'rgba(99, 102, 241, 0.42)',
    otherBubble: 'rgba(255, 255, 255, 0.11)',
    headerColor: 'rgba(11, 16, 38, 0.56)',
    navColor: 'rgba(11, 16, 38, 0.62)',
  }),
  makePreset('sunset', 'Sunset', '#fb923c', {
    font_family: 'Poppins',
    accent_color: '#fb923c',
    wallpaper:
      'radial-gradient(60% 50% at 15% 15%, rgba(251, 146, 60, 0.28), transparent 60%), linear-gradient(165deg, #1b0b12 0%, #2b1322 50%, #140914 100%)',
    myBubble: 'rgba(249, 115, 22, 0.42)',
    otherBubble: 'rgba(255, 255, 255, 0.11)',
    headerColor: 'rgba(34, 15, 24, 0.55)',
    navColor: 'rgba(34, 15, 24, 0.6)',
  }),
  makePreset('forest', 'Forest', '#22c55e', {
    accent_color: '#4ade80',
    wallpaper:
      'radial-gradient(65% 55% at 85% 20%, rgba(34, 197, 94, 0.22), transparent 60%), linear-gradient(165deg, #05140c 0%, #0a1f14 55%, #040d08 100%)',
    myBubble: 'rgba(34, 197, 94, 0.36)',
    otherBubble: 'rgba(255, 255, 255, 0.1)',
    headerColor: 'rgba(7, 24, 15, 0.55)',
    navColor: 'rgba(7, 24, 15, 0.6)',
  }),
  makePreset('blush', 'Blush', '#f472b6', {
    font_family: 'Quicksand',
    accent_color: '#f472b6',
    wallpaper:
      'radial-gradient(60% 50% at 25% 15%, rgba(244, 114, 182, 0.26), transparent 60%), linear-gradient(165deg, #1a0b15 0%, #26101f 55%, #120810 100%)',
    myBubble: 'rgba(236, 72, 153, 0.4)',
    otherBubble: 'rgba(255, 255, 255, 0.11)',
    headerColor: 'rgba(30, 12, 24, 0.55)',
    navColor: 'rgba(30, 12, 24, 0.62)',
  }),
  makePreset('neon', 'Neon', '#06b6d4', {
    font_family: 'JetBrains Mono',
    accent_color: '#22d3ee',
    wallpaper:
      'radial-gradient(50% 50% at 85% 15%, rgba(217, 70, 239, 0.26), transparent 60%), radial-gradient(50% 50% at 15% 85%, rgba(6, 182, 212, 0.26), transparent 60%), linear-gradient(165deg, #030712 0%, #080b1c 100%)',
    myBubble: 'rgba(6, 182, 212, 0.42)',
    otherBubble: 'rgba(168, 85, 247, 0.22)',
  }),
  makePreset('ocean', 'Ocean', '#38bdf8', {
    accent_color: '#38bdf8',
    wallpaper:
      'radial-gradient(60% 55% at 20% 20%, rgba(14, 165, 233, 0.25), transparent 60%), linear-gradient(165deg, #04121f 0%, #071e30 55%, #030d17 100%)',
    myBubble: 'rgba(14, 165, 233, 0.4)',
    otherBubble: 'rgba(255, 255, 255, 0.12)',
  }),
  makePreset('paper_white', 'Paper White', '#0f766e', {
    accent_color: '#0d9488',
    text_color: '#0f172a',
    sub_text_color: '#475569',
    wallpaper: 'linear-gradient(165deg, #f8fafc 0%, #eef2f6 55%, #e2e8f0 100%)',
    myBubble: 'rgba(13, 148, 136, 0.22)',
    myBubbleText: '#0f172a',
    otherBubble: 'rgba(255, 255, 255, 0.85)',
    otherBubbleText: '#0f172a',
    headerColor: 'rgba(255, 255, 255, 0.72)',
    navColor: 'rgba(255, 255, 255, 0.78)',
  }),
  makePreset('candy', 'Candy', '#a855f7', {
    font_family: 'Quicksand',
    accent_color: '#e879f9',
    wallpaper:
      'radial-gradient(55% 55% at 18% 12%, rgba(232, 121, 249, 0.28), transparent 60%), radial-gradient(55% 55% at 85% 85%, rgba(56, 189, 248, 0.22), transparent 60%), linear-gradient(165deg, #140824 0%, #1c0f30 100%)',
    myBubble: 'rgba(192, 38, 211, 0.42)',
    otherBubble: 'rgba(255, 255, 255, 0.12)',
  }),
  makePreset('midnight_gold', 'Midnight Gold', '#eab308', {
    font_family: 'Playfair Display',
    accent_color: '#facc15',
    wallpaper:
      'radial-gradient(55% 50% at 80% 15%, rgba(234, 179, 8, 0.22), transparent 60%), linear-gradient(165deg, #0a0906 0%, #17140d 55%, #070604 100%)',
    myBubble: 'rgba(202, 138, 4, 0.42)',
    myBubbleText: '#fefce8',
    otherBubble: 'rgba(255, 255, 255, 0.1)',
    headerColor: 'rgba(20, 17, 10, 0.6)',
    navColor: 'rgba(20, 17, 10, 0.65)',
  }),
];

export function resolveBubbleRadius(shape: BubbleShape): string {
  switch (shape) {
    case 'square':
      return '8px';
    case 'pill':
      return '28px';
    case 'tail':
      return '20px';
    case 'rounded':
    default:
      return '22px';
  }
}

export function resolveFontFamilyCss(font: ThemeFontFamily): string {
  switch (font) {
    case 'Quicksand':
      return "'Quicksand', system-ui, sans-serif";
    case 'JetBrains Mono':
      return "'JetBrains Mono', ui-monospace, monospace";
    case 'Playfair Display':
      return "'Playfair Display', Georgia, serif";
    case 'Caveat':
      return "'Caveat', cursive, sans-serif";
    case 'Patrick Hand':
      return "'Patrick Hand', cursive, sans-serif";
    case 'Poppins':
      return "'Poppins', system-ui, sans-serif";
    case 'Inter':
    default:
      return "'Inter', 'DM Sans', system-ui, sans-serif";
  }
}

export function resolveWallpaperCss(
  type: 'color' | 'gradient' | 'image' | 'video',
  value: string
): string {
  if (!value) return DEFAULT_THEME_JSON.home.wallpaper_value;
  if (type === 'image') {
    return `linear-gradient(rgba(5, 10, 18, 0.38), rgba(5, 10, 18, 0.48)), url("${value}") center / cover no-repeat`;
  }
  return value;
}

export function mergeChatTheme(
  base: ChatThemeConfig,
  override?: Partial<ChatThemeConfig>
): ChatThemeConfig {
  if (!override) return base;
  return { ...base, ...override };
}

export function resolveEffectiveTheme(
  savedTheme: ThemeJson | undefined,
  mode: 'dark' | 'light'
): ThemeJson {
  const base = savedTheme || DEFAULT_THEME_JSON;
  const resolvedTickStyle = resolveTickStyle(base.tick_style);
  const presetId = base.preset_id || 'default_dark';
  const paperWhite =
    THEME_PRESETS.find((p) => p.id === 'paper_white')?.theme ||
    DEFAULT_THEME_JSON;

  if (mode === 'light' && presetId === 'default_dark') {
    const usingDefaultHomeBg =
      base.home.wallpaper_value === DEFAULT_THEME_JSON.home.wallpaper_value;
    const usingDefaultChatBg =
      base.chat.wallpaper_value === DEFAULT_THEME_JSON.chat.wallpaper_value;
    const usingDefaultCallBg =
      base.call.background_value === DEFAULT_THEME_JSON.call.background_value;

    return {
      ...base,
      tick_style: resolvedTickStyle,
      text_color:
        base.text_color === DEFAULT_THEME_JSON.text_color
          ? paperWhite.text_color
          : base.text_color,
      sub_text_color:
        base.sub_text_color === DEFAULT_THEME_JSON.sub_text_color
          ? paperWhite.sub_text_color
          : base.sub_text_color,
      chat: {
        ...base.chat,
        wallpaper_value: usingDefaultChatBg
          ? paperWhite.chat.wallpaper_value
          : base.chat.wallpaper_value,
        my_bubble_color:
          base.chat.my_bubble_color === DEFAULT_THEME_JSON.chat.my_bubble_color
            ? paperWhite.chat.my_bubble_color
            : base.chat.my_bubble_color,
        my_bubble_text:
          base.chat.my_bubble_text === DEFAULT_THEME_JSON.chat.my_bubble_text
            ? paperWhite.chat.my_bubble_text
            : base.chat.my_bubble_text,
        other_bubble_color:
          base.chat.other_bubble_color ===
          DEFAULT_THEME_JSON.chat.other_bubble_color
            ? paperWhite.chat.other_bubble_color
            : base.chat.other_bubble_color,
        other_bubble_text:
          base.chat.other_bubble_text ===
          DEFAULT_THEME_JSON.chat.other_bubble_text
            ? paperWhite.chat.other_bubble_text
            : base.chat.other_bubble_text,
      },
      home: {
        ...base.home,
        wallpaper_value: usingDefaultHomeBg
          ? paperWhite.home.wallpaper_value
          : base.home.wallpaper_value,
        header_color:
          base.home.header_color === DEFAULT_THEME_JSON.home.header_color
            ? paperWhite.home.header_color
            : base.home.header_color,
        nav_color:
          base.home.nav_color === DEFAULT_THEME_JSON.home.nav_color
            ? paperWhite.home.nav_color
            : base.home.nav_color,
        inactive_tab_color:
          base.home.inactive_tab_color ===
          DEFAULT_THEME_JSON.home.inactive_tab_color
            ? '#475569'
            : base.home.inactive_tab_color,
      },
      call: {
        ...base.call,
        background_value: usingDefaultCallBg
          ? paperWhite.call.background_value
          : base.call.background_value,
      },
    };
  }

  if (mode === 'dark' && presetId === 'paper_white') {
    const usingPaperHomeBg =
      base.home.wallpaper_value === paperWhite.home.wallpaper_value;
    const usingPaperChatBg =
      base.chat.wallpaper_value === paperWhite.chat.wallpaper_value;
    const usingPaperCallBg =
      base.call.background_value === paperWhite.call.background_value;

    return {
      ...base,
      tick_style: resolvedTickStyle,
      text_color:
        base.text_color === paperWhite.text_color
          ? DEFAULT_THEME_JSON.text_color
          : base.text_color,
      sub_text_color:
        base.sub_text_color === paperWhite.sub_text_color
          ? DEFAULT_THEME_JSON.sub_text_color
          : base.sub_text_color,
      chat: {
        ...base.chat,
        wallpaper_value: usingPaperChatBg
          ? DEFAULT_THEME_JSON.chat.wallpaper_value
          : base.chat.wallpaper_value,
        my_bubble_color:
          base.chat.my_bubble_color === paperWhite.chat.my_bubble_color
            ? DEFAULT_THEME_JSON.chat.my_bubble_color
            : base.chat.my_bubble_color,
        my_bubble_text:
          base.chat.my_bubble_text === paperWhite.chat.my_bubble_text
            ? DEFAULT_THEME_JSON.chat.my_bubble_text
            : base.chat.my_bubble_text,
        other_bubble_color:
          base.chat.other_bubble_color === paperWhite.chat.other_bubble_color
            ? DEFAULT_THEME_JSON.chat.other_bubble_color
            : base.chat.other_bubble_color,
        other_bubble_text:
          base.chat.other_bubble_text === paperWhite.chat.other_bubble_text
            ? DEFAULT_THEME_JSON.chat.other_bubble_text
            : base.chat.other_bubble_text,
      },
      home: {
        ...base.home,
        wallpaper_value: usingPaperHomeBg
          ? DEFAULT_THEME_JSON.home.wallpaper_value
          : base.home.wallpaper_value,
        header_color:
          base.home.header_color === paperWhite.home.header_color
            ? DEFAULT_THEME_JSON.home.header_color
            : base.home.header_color,
        nav_color:
          base.home.nav_color === paperWhite.home.nav_color
            ? DEFAULT_THEME_JSON.home.nav_color
            : base.home.nav_color,
        inactive_tab_color:
          base.home.inactive_tab_color === paperWhite.home.inactive_tab_color
            ? DEFAULT_THEME_JSON.home.inactive_tab_color
            : base.home.inactive_tab_color,
      },
      call: {
        ...base.call,
        background_value: usingPaperCallBg
          ? DEFAULT_THEME_JSON.call.background_value
          : base.call.background_value,
      },
    };
  }

  return {
    ...base,
    tick_style: resolvedTickStyle,
  };
}

let lastAppliedThemeSignature = '';

export function applyTheme(
  themeInput?: ThemeJson,
  activeChatOverride?: Partial<ChatThemeConfig>
): void {
  if (typeof document === 'undefined') return;
  const theme = themeInput || DEFAULT_THEME_JSON;
  const chat = mergeChatTheme(theme.chat, activeChatOverride);
  const homeWallpaper = resolveWallpaperCss(
    theme.home.wallpaper_type,
    theme.home.wallpaper_value
  );
  const chatWallpaper = resolveWallpaperCss(
    chat.wallpaper_type,
    chat.wallpaper_value
  );
  const callWallpaper =
    theme.call.background_type === 'image'
      ? `linear-gradient(rgba(5,10,18,0.45), rgba(5,10,18,0.65)), url("${theme.call.background_value}") center / cover no-repeat`
      : theme.call.background_value;
  const fontCss = resolveFontFamilyCss(theme.font_family);
  const bubbleRadius = resolveBubbleRadius(chat.bubble_shape);

  const signature = [
    fontCss,
    theme.font_size || 15,
    theme.accent_color || '#10b981',
    theme.text_color || '#f1f5f9',
    theme.sub_text_color || '#94a3b8',
    chatWallpaper,
    chat.my_bubble_color,
    chat.my_bubble_text,
    chat.other_bubble_color,
    chat.other_bubble_text,
    bubbleRadius,
    chat.bubble_opacity ?? 0.92,
    homeWallpaper,
    theme.home.nav_color,
    theme.home.active_tab_color,
    theme.home.inactive_tab_color,
    theme.home.header_color,
    theme.home.unread_badge_color,
    callWallpaper,
    theme.call.accept_color,
    theme.call.decline_color,
  ].join('|');

  if (signature === lastAppliedThemeSignature) return;
  lastAppliedThemeSignature = signature;

  const root = document.documentElement;
  const s = root.style;

  s.setProperty('--font-family', fontCss);
  s.setProperty('--font-body', fontCss);
  s.setProperty('--font-size', `${theme.font_size || 15}px`);
  s.setProperty('--accent', theme.accent_color || '#10b981');
  s.setProperty('--text', theme.text_color || '#f1f5f9');
  s.setProperty('--sub-text', theme.sub_text_color || '#94a3b8');

  s.setProperty('--chat-wallpaper', chatWallpaper);
  s.setProperty('--my-bubble', chat.my_bubble_color);
  s.setProperty('--my-bubble-text', chat.my_bubble_text);
  s.setProperty('--other-bubble', chat.other_bubble_color);
  s.setProperty('--other-bubble-text', chat.other_bubble_text);
  s.setProperty('--bubble-radius', bubbleRadius);
  s.setProperty('--bubble-opacity', String(chat.bubble_opacity ?? 0.92));

  s.setProperty('--home-wallpaper', homeWallpaper);
  s.setProperty('--nav-bg', theme.home.nav_color);
  s.setProperty('--active-tab', theme.home.active_tab_color);
  s.setProperty('--inactive-tab', theme.home.inactive_tab_color);
  s.setProperty('--header-color', theme.home.header_color);
  s.setProperty('--unread-badge', theme.home.unread_badge_color);

  s.setProperty('--call-bg', callWallpaper);
  s.setProperty('--accept-btn', theme.call.accept_color);
  s.setProperty('--decline-btn', theme.call.decline_color);
}
