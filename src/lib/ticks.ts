import {
  CustomTickPreset,
  ThemeJson,
  TickAnimationStyle,
  TickDesignId,
  TickPresetThemeId,
  TickStyleConfig,
} from '../types/cipher';

export type OutgoingMessageStatus = 'sending' | 'sent' | 'delivered' | 'read';

export interface TickDesignMeta {
  id: TickDesignId;
  number: number;
  name: string;
  tagline: string;
  category: 'Essential' | 'Glass & Gem' | 'Luminous' | 'Artisan' | 'Custom';
}

export interface TickPresetTheme {
  id: TickPresetThemeId;
  name: string;
  swatch: string;
  secondarySwatch: string;
  description: string;
  patch: Partial<TickStyleConfig>;
}

export const TICK_CONFIG_VERSION = 1 as const;

export const DEFAULT_TICK_STYLE: TickStyleConfig = {
  version: TICK_CONFIG_VERSION,
  designId: 'classic_double',
  presetThemeId: 'emerald',
  primaryColor: '#10b981',
  secondaryColor: '#34d399',
  deliveredColor: '#6ee7b7',
  readColor: '#22d3ee',
  lightModeColor: '#047857',
  darkModeColor: '#94a3b8',
  size: 'md',
  animation: 'pulse',
  glowIntensity: 28,
  opacity: 0.95,
  customConfig: {
    shape: 'rounded',
    useGradient: true,
    gradientAngle: 135,
    strokeWidth: 2.0,
  },
  savedCustomPresets: [],
};

export const TICK_DESIGN_CATALOG: TickDesignMeta[] = [
  {
    id: 'classic_double',
    number: 1,
    name: 'Classic Double Tick',
    tagline: 'Precision tapered twin checks',
    category: 'Essential',
  },
  {
    id: 'minimal',
    number: 2,
    name: 'Minimal Tick',
    tagline: 'Ultra-thin hairline geometry',
    category: 'Essential',
  },
  {
    id: 'neon_green',
    number: 3,
    name: 'Neon Green',
    tagline: 'Electric core with luminous tube',
    category: 'Luminous',
  },
  {
    id: 'liquid_glass',
    number: 4,
    name: 'Liquid Glass',
    tagline: 'Frosted droplet lens silhouette',
    category: 'Glass & Gem',
  },
  {
    id: 'double_circle',
    number: 5,
    name: 'Double Circle',
    tagline: 'Interconnected dual status rings',
    category: 'Essential',
  },
  {
    id: 'diamond',
    number: 6,
    name: 'Diamond Tick',
    tagline: 'Faceted lozenge status badges',
    category: 'Glass & Gem',
  },
  {
    id: 'heart',
    number: 7,
    name: 'Heart Tick',
    tagline: 'Twin sculpted heart checks',
    category: 'Artisan',
  },
  {
    id: 'star',
    number: 8,
    name: 'Star Tick',
    tagline: 'Sharp celestial star emblems',
    category: 'Artisan',
  },
  {
    id: 'floral',
    number: 9,
    name: 'Floral Tick',
    tagline: 'Delicate botanical blossom checks',
    category: 'Artisan',
  },
  {
    id: 'sparkle',
    number: 10,
    name: 'Sparkle Tick',
    tagline: 'Prism star flare & glint',
    category: 'Luminous',
  },
  {
    id: 'wing',
    number: 11,
    name: 'Wing Tick',
    tagline: 'Graceful feathered sweep curves',
    category: 'Artisan',
  },
  {
    id: 'chrome',
    number: 12,
    name: 'Chrome Tick',
    tagline: 'Reflective brushed-metal finish',
    category: 'Glass & Gem',
  },
  {
    id: 'golden',
    number: 13,
    name: 'Golden Tick',
    tagline: '24k champagne gold metallic glint',
    category: 'Glass & Gem',
  },
  {
    id: 'holographic',
    number: 14,
    name: 'Holographic Tick',
    tagline: 'Iridescent multi-spectrum prism',
    category: 'Luminous',
  },
  {
    id: 'pixel',
    number: 15,
    name: 'Pixel Tick',
    tagline: 'Crisp retro bit-grid staircases',
    category: 'Artisan',
  },
  {
    id: 'cyber',
    number: 16,
    name: 'Cyber Tick',
    tagline: '45° angular circuit trace',
    category: 'Luminous',
  },
  {
    id: 'flame',
    number: 17,
    name: 'Flame Tick',
    tagline: 'Ember crest flame indicators',
    category: 'Artisan',
  },
  {
    id: 'moon',
    number: 18,
    name: 'Moon Tick',
    tagline: 'Lunar crescent status arcs',
    category: 'Artisan',
  },
  {
    id: 'crystal',
    number: 19,
    name: 'Crystal Tick',
    tagline: 'Refracted hexagonal shard cut',
    category: 'Glass & Gem',
  },
  {
    id: 'custom',
    number: 20,
    name: 'Custom Tick',
    tagline: 'Craft your own color, shape & glow',
    category: 'Custom',
  },
];

export const TICK_PRESET_THEMES: TickPresetTheme[] = [
  {
    id: 'emerald',
    name: 'Emerald',
    swatch: '#10b981',
    secondarySwatch: '#34d399',
    description: 'Signature CipherChat emerald & crisp mint',
    patch: {
      presetThemeId: 'emerald',
      primaryColor: '#10b981',
      secondaryColor: '#34d399',
      deliveredColor: '#6ee7b7',
      readColor: '#10b981',
      lightModeColor: '#047857',
      darkModeColor: '#94a3b8',
      glowIntensity: 32,
      opacity: 0.96,
      animation: 'pulse',
    },
  },
  {
    id: 'ocean_blue',
    name: 'Ocean Blue',
    swatch: '#0ea5e9',
    secondarySwatch: '#22d3ee',
    description: 'Deep sky azure with seafoam read tint',
    patch: {
      presetThemeId: 'ocean_blue',
      primaryColor: '#0ea5e9',
      secondaryColor: '#38bdf8',
      deliveredColor: '#7dd3fc',
      readColor: '#06b6d4',
      lightModeColor: '#0369a1',
      darkModeColor: '#94a3b8',
      glowIntensity: 30,
      opacity: 0.96,
      animation: 'shimmer',
    },
  },
  {
    id: 'royal_purple',
    name: 'Royal Purple',
    swatch: '#8b5cf6',
    secondarySwatch: '#c084fc',
    description: 'Imperial amethyst & iridescent lavender',
    patch: {
      presetThemeId: 'royal_purple',
      primaryColor: '#8b5cf6',
      secondaryColor: '#c084fc',
      deliveredColor: '#c4b5fd',
      readColor: '#a855f7',
      lightModeColor: '#6d28d9',
      darkModeColor: '#a1a1aa',
      glowIntensity: 38,
      opacity: 0.96,
      animation: 'glow',
    },
  },
  {
    id: 'rose_pink',
    name: 'Rose Pink',
    swatch: '#f43f5e',
    secondarySwatch: '#fb7185',
    description: 'Warm coral blush with velvet rose gleam',
    patch: {
      presetThemeId: 'rose_pink',
      primaryColor: '#f43f5e',
      secondaryColor: '#f472b6',
      deliveredColor: '#fda4af',
      readColor: '#fb7185',
      lightModeColor: '#be123c',
      darkModeColor: '#cbd5e1',
      glowIntensity: 35,
      opacity: 0.96,
      animation: 'bounce',
    },
  },
  {
    id: 'champagne_gold',
    name: 'Champagne Gold',
    swatch: '#eab308',
    secondarySwatch: '#fde047',
    description: 'Warm gilded amber & sunlit champagne',
    patch: {
      presetThemeId: 'champagne_gold',
      primaryColor: '#eab308',
      secondaryColor: '#fde047',
      deliveredColor: '#fcd34d',
      readColor: '#f59e0b',
      lightModeColor: '#b45309',
      darkModeColor: '#cbd5e1',
      glowIntensity: 40,
      opacity: 0.98,
      animation: 'shimmer',
    },
  },
  {
    id: 'monochrome',
    name: 'Monochrome',
    swatch: '#64748b',
    secondarySwatch: '#e2e8f0',
    description: 'High-contrast graphite & obsidian ink',
    patch: {
      presetThemeId: 'monochrome',
      primaryColor: '#94a3b8',
      secondaryColor: '#f8fafc',
      deliveredColor: '#64748b',
      readColor: '#e2e8f0',
      lightModeColor: '#334155',
      darkModeColor: '#94a3b8',
      glowIntensity: 8,
      opacity: 0.92,
      animation: 'none',
    },
  },
  {
    id: 'amoled',
    name: 'AMOLED',
    swatch: '#00ff9d',
    secondarySwatch: '#00e5ff',
    description: 'Razor-sharp neon contrast tuned for OLED',
    patch: {
      presetThemeId: 'amoled',
      primaryColor: '#00ff9d',
      secondaryColor: '#00e5ff',
      deliveredColor: '#5eead4',
      readColor: '#00ff9d',
      lightModeColor: '#059669',
      darkModeColor: '#a7f3d0',
      glowIntensity: 68,
      opacity: 1,
      animation: 'glow',
    },
  },
  {
    id: 'liquid_glass',
    name: 'Liquid Glass',
    swatch: '#34d399',
    secondarySwatch: '#ffffff',
    description: 'CipherChat green-and-white frosted crystal',
    patch: {
      presetThemeId: 'liquid_glass',
      designId: 'liquid_glass',
      primaryColor: '#10b981',
      secondaryColor: '#ecfdf5',
      deliveredColor: '#a7f3d0',
      readColor: '#34d399',
      lightModeColor: '#065f46',
      darkModeColor: '#d1fae5',
      glowIntensity: 42,
      opacity: 0.94,
      animation: 'shimmer',
    },
  },
];

const LOCAL_TICK_STYLE_KEY = 'cipherchat_tick_style_v1';
const LOCAL_CUSTOM_PRESETS_KEY = 'cipherchat_tick_custom_presets_v1';

export function resolveTickStyle(
  input?: Partial<TickStyleConfig> | null
): TickStyleConfig {
  if (!input) {
    return {
      ...DEFAULT_TICK_STYLE,
      customConfig: { ...DEFAULT_TICK_STYLE.customConfig },
      savedCustomPresets: [],
    };
  }
  const mergedCustom = {
    ...DEFAULT_TICK_STYLE.customConfig,
    ...(input.customConfig || {}),
  };
  return {
    ...DEFAULT_TICK_STYLE,
    ...input,
    version: TICK_CONFIG_VERSION,
    glowIntensity: Math.max(
      0,
      Math.min(100, Number(input.glowIntensity ?? DEFAULT_TICK_STYLE.glowIntensity))
    ),
    opacity: Math.max(
      0.4,
      Math.min(1, Number(input.opacity ?? DEFAULT_TICK_STYLE.opacity))
    ),
    customConfig: {
      ...mergedCustom,
      gradientAngle: Number(mergedCustom.gradientAngle ?? 135),
      strokeWidth: Math.max(1.2, Math.min(3.2, Number(mergedCustom.strokeWidth ?? 2))),
    },
    savedCustomPresets: Array.isArray(input.savedCustomPresets)
      ? input.savedCustomPresets
      : [],
  };
}

export function resolveTickStyleFromTheme(
  themeJson?: ThemeJson | null
): TickStyleConfig {
  return resolveTickStyle(themeJson?.tick_style);
}

/**
 * Pure status classifier preserving authentic CipherChat backend states & privacy rules.
 * Never fabricates delivered or read status.
 */
export function getOutgoingMessageStatus(params: {
  isPendingWrite?: boolean;
  createdAt?: unknown;
  deliveredCount: number;
  seenCount: number;
  receiptsEnabled: boolean;
}): OutgoingMessageStatus {
  if (params.isPendingWrite || params.createdAt == null) {
    return 'sending';
  }
  if (params.receiptsEnabled && params.seenCount > 0) {
    return 'read';
  }
  if (params.deliveredCount > 0) {
    return 'delivered';
  }
  return 'sent';
}

export function loadLocalTickStyle(uid?: string | null): TickStyleConfig | null {
  try {
    const key = uid ? `${LOCAL_TICK_STYLE_KEY}_${uid}` : LOCAL_TICK_STYLE_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return resolveTickStyle(JSON.parse(raw) as Partial<TickStyleConfig>);
  } catch {
    return null;
  }
}

export function saveLocalTickStyle(
  cfg: TickStyleConfig,
  uid?: string | null
): void {
  try {
    const key = uid ? `${LOCAL_TICK_STYLE_KEY}_${uid}` : LOCAL_TICK_STYLE_KEY;
    localStorage.setItem(key, JSON.stringify(resolveTickStyle(cfg)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalCustomPresets(
  uid?: string | null
): CustomTickPreset[] {
  try {
    const key = uid
      ? `${LOCAL_CUSTOM_PRESETS_KEY}_${uid}`
      : LOCAL_CUSTOM_PRESETS_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomTickPreset[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomPresets(
  presets: CustomTickPreset[],
  uid?: string | null
): void {
  try {
    const key = uid
      ? `${LOCAL_CUSTOM_PRESETS_KEY}_${uid}`
      : LOCAL_CUSTOM_PRESETS_KEY;
    localStorage.setItem(key, JSON.stringify(presets.slice(0, 12)));
  } catch {
    // ignore storage quota errors
  }
}

export const TICK_ANIMATION_OPTIONS: {
  id: TickAnimationStyle;
  label: string;
  hint: string;
}[] = [
  { id: 'none', label: 'Static', hint: 'Zero motion' },
  { id: 'pulse', label: 'Pulse', hint: 'Soft breathing beat' },
  { id: 'bounce', label: 'Spring', hint: 'Subtle pop settle' },
  { id: 'shimmer', label: 'Shimmer', hint: 'Luminous sweep' },
  { id: 'glow', label: 'Halo Glow', hint: 'Ambient aura throb' },
];
