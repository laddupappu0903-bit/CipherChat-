import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Check,
  Eraser,
  PenTool,
  RotateCcw,
  Sparkles,
  Type,
} from 'lucide-react';
import { useCipher } from '../context/CipherContext';
import { ThemeFontFamily } from '../types/cipher';
import { WaterDropToggle } from './WaterDropToggle';

const FONT_PRESETS: { id: ThemeFontFamily; label: string; sample: string }[] = [
  { id: 'Inter', label: 'Inter', sample: 'Clean Sans' },
  { id: 'Quicksand', label: 'Quicksand', sample: 'Soft Round' },
  { id: 'JetBrains Mono', label: 'Typewriter', sample: 'Monospace' },
  { id: 'Playfair Display', label: 'Playfair', sample: 'Editorial' },
  { id: 'Caveat', label: 'Caveat', sample: 'Brush Ink' },
  { id: 'Patrick Hand', label: 'Patrick Hand', sample: 'Marker Script' },
  { id: 'Poppins', label: 'Poppins', sample: 'Geometric' },
];

const CHAR_GROUPS: { id: 'upper' | 'lower' | 'digits'; label: string; chars: string[] }[] = [
  {
    id: 'upper',
    label: 'A–Z',
    chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
  },
  {
    id: 'lower',
    label: 'a–z',
    chars: 'abcdefghijklmnopqrstuvwxyz'.split(''),
  },
  {
    id: 'digits',
    label: '0–9',
    chars: '0123456789'.split(''),
  },
];

interface HandwritingTextProps {
  text: string;
  userFonts?: Record<string, string>;
  className?: string;
}

export const HandwritingText: React.FC<HandwritingTextProps> = React.memo(({
  text,
  userFonts,
  className = '',
}) => {
  const words = useMemo(() => text.split(/(\s+)/), [text]);

  return (
    <span
      className={`inline-flex flex-wrap items-baseline leading-snug break-words ${className}`}
      style={{ fontFamily: "'Caveat', 'Patrick Hand', cursive" }}
    >
      {words.map((segment, wIdx) => {
        if (/^\s+$/.test(segment)) {
          return (
            <span key={wIdx} className="whitespace-pre-wrap">
              {segment}
            </span>
          );
        }
        return (
          <span key={wIdx} className="inline-flex items-baseline flex-wrap">
            {Array.from(segment).map((ch, cIdx) => {
              const glyphUrl = userFonts?.[ch];
              if (glyphUrl) {
                return (
                  <span
                    key={`${wIdx}-${cIdx}`}
                    aria-label={ch}
                    className="inline-block w-[0.82em] h-[1.15em] align-middle shrink-0"
                    style={{
                      backgroundColor: 'currentColor',
                      WebkitMaskImage: `url(${glyphUrl})`,
                      maskImage: `url(${glyphUrl})`,
                      WebkitMaskSize: 'contain',
                      maskSize: 'contain',
                      WebkitMaskRepeat: 'no-repeat',
                      maskRepeat: 'no-repeat',
                      WebkitMaskPosition: 'center',
                      maskPosition: 'center',
                    }}
                  />
                );
              }
              return (
                <span
                  key={`${wIdx}-${cIdx}`}
                  className="inline-block text-[1.08em]"
                  style={{ fontFamily: "'Caveat', cursive" }}
                >
                  {ch}
                </span>
              );
            })}
          </span>
        );
      })}
    </span>
  );
});

interface StrokePoint {
  x: number;
  y: number;
}

export const HandwritingFontStudio: React.FC = () => {
  const {
    myPrivateUser,
    rawThemeJson,
    saveThemeJson,
    saveCustomFontMap,
    updateHandwritingSettings,
  } = useCipher();

  const [charGroup, setCharGroup] = useState<'upper' | 'lower' | 'digits'>('upper');
  const [selectedChar, setSelectedChar] = useState<string>('A');
  const [draftFonts, setDraftFonts] = useState<Record<string, string>>(
    () => myPrivateUser?.userFonts || {}
  );
  const [dirtyMap, setDirtyMap] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState('');
  const [previewSample, setPreviewSample] = useState(
    'Hello from Cipher Labs! 123'
  );
  const [strokeWidth, setStrokeWidth] = useState(8);

  // Sync external updates when untouched
  useEffect(() => {
    if (!dirtyMap && myPrivateUser?.userFonts) {
      setDraftFonts(myPrivateUser.userFonts);
    }
  }, [myPrivateUser?.userFonts, dirtyMap]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<StrokePoint[][]>([]);
  const activeStrokeRef = useRef<StrokePoint[] | null>(null);
  const hasUnsavedCanvasStrokeRef = useRef(false);
  const draftFontsRef = useRef(draftFonts);
  draftFontsRef.current = draftFonts;
  const dirtyRef = useRef(dirtyMap);
  dirtyRef.current = dirtyMap;

  const redrawCanvas = useCallback(
    (backgroundGlyphUrl?: string) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const drawStrokes = () => {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = strokeWidth;
        for (const stroke of strokesRef.current) {
          if (stroke.length === 0) continue;
          ctx.beginPath();
          ctx.moveTo(stroke[0].x, stroke[0].y);
          if (stroke.length === 1) {
            ctx.lineTo(stroke[0].x + 0.1, stroke[0].y + 0.1);
          } else {
            for (let i = 1; i < stroke.length - 1; i++) {
              const midX = (stroke[i].x + stroke[i + 1].x) / 2;
              const midY = (stroke[i].y + stroke[i + 1].y) / 2;
              ctx.quadraticCurveTo(stroke[i].x, stroke[i].y, midX, midY);
            }
            const last = stroke[stroke.length - 1];
            ctx.lineTo(last.x, last.y);
          }
          ctx.stroke();
        }
      };

      if (backgroundGlyphUrl) {
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          drawStrokes();
        };
        img.src = backgroundGlyphUrl;
      } else {
        drawStrokes();
      }
    },
    [strokeWidth]
  );

  // Load selected glyph onto canvas whenever selectedChar changes
  useEffect(() => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    hasUnsavedCanvasStrokeRef.current = false;
    redrawCanvas(draftFonts[selectedChar]);
  }, [selectedChar, draftFonts, redrawCanvas]);

  const exportCurrentCanvasToMap = useCallback((): Record<string, string> => {
    const canvas = canvasRef.current;
    if (!canvas || !hasUnsavedCanvasStrokeRef.current) {
      return draftFontsRef.current;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return draftFontsRef.current;
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let hasInk = false;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] > 10) {
        hasInk = true;
        break;
      }
    }
    const next = { ...draftFontsRef.current };
    if (hasInk) {
      next[selectedChar] = canvas.toDataURL('image/png');
    } else {
      delete next[selectedChar];
    }
    hasUnsavedCanvasStrokeRef.current = false;
    setDraftFonts(next);
    setDirtyMap(true);
    return next;
  }, [selectedChar]);

  // Persist helper (called explicitly on save / char switch / debounced unmount)
  const persistFontMap = useCallback(
    async (mapToSave: Record<string, string>, label = 'Glyph saved') => {
      setSaving(true);
      try {
        await saveCustomFontMap(mapToSave);
        setDirtyMap(false);
        setSavedFeedback(label);
        window.setTimeout(() => setSavedFeedback(''), 1800);
      } finally {
        setSaving(false);
      }
    },
    [saveCustomFontMap]
  );

  // Flush unsaved drafts cleanly on unmount after 1200ms debounce if modal closes unexpectedly
  useEffect(() => {
    return () => {
      if (dirtyRef.current) {
        const snapshot = draftFontsRef.current;
        window.setTimeout(() => {
          saveCustomFontMap(snapshot).catch(() => {});
        }, 1200);
      }
    };
  }, [saveCustomFontMap]);

  const handleSelectChar = async (nextChar: string) => {
    if (nextChar === selectedChar) return;
    let mapToPersist = draftFontsRef.current;
    const hadStroke = hasUnsavedCanvasStrokeRef.current;
    if (hadStroke) {
      mapToPersist = exportCurrentCanvasToMap();
    }
    setSelectedChar(nextChar);
    if (hadStroke) {
      await persistFontMap(mapToPersist, `Saved "${selectedChar}"`);
    }
  };

  const getPointerPoint = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): StrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPointerPoint(e);
    activeStrokeRef.current = [pt];
    strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
    hasUnsavedCanvasStrokeRef.current = true;
    redrawCanvas(draftFonts[selectedChar]);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    const pt = getPointerPoint(e);
    activeStrokeRef.current.push(pt);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      const pts = activeStrokeRef.current;
      const len = pts.length;
      if (len >= 2) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = strokeWidth;
        ctx.beginPath();
        ctx.moveTo(pts[len - 2].x, pts[len - 2].y);
        ctx.lineTo(pts[len - 1].x, pts[len - 1].y);
        ctx.stroke();
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    activeStrokeRef.current = null;
  };

  const handleUndo = () => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    hasUnsavedCanvasStrokeRef.current = true;
    redrawCanvas(draftFonts[selectedChar]);
  };

  const handleClearGlyph = async () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    hasUnsavedCanvasStrokeRef.current = false;
    const next = { ...draftFontsRef.current };
    delete next[selectedChar];
    setDraftFonts(next);
    redrawCanvas(undefined);
    await persistFontMap(next, `Cleared "${selectedChar}"`);
  };

  const handleSaveGlyph = async () => {
    const next = exportCurrentCanvasToMap();
    await persistFontMap(next, `Saved "${selectedChar}"`);
  };

  const activeGroup =
    CHAR_GROUPS.find((g) => g.id === charGroup) || CHAR_GROUPS[0];
  const drawnCount = Object.keys(draftFonts).length;
  const useHandwriting = Boolean(myPrivateUser?.useHandwritingForMyMessages);

  return (
    <div className="space-y-4">
      {/* Typography / Typewriter Presets */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Type className="w-4 h-4 text-emerald-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Typewriter &amp; Font Presets
            </h3>
          </div>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {rawThemeJson.font_family}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {FONT_PRESETS.map((preset) => {
            const active = rawThemeJson.font_family === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  saveThemeJson({ ...rawThemeJson, font_family: preset.id })
                }
                style={{ fontFamily: `'${preset.id}', sans-serif` }}
                className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-500 bg-emerald-500/15 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                <div className="text-sm font-semibold leading-tight">
                  {preset.label}
                </div>
                <div className="text-[11px] opacity-70">{preset.sample}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Use My Handwriting Toggle */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 text-emerald-500 shrink-0" />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Use My Handwriting for My Messages
            </p>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Renders your outgoing bubbles in your custom drawn ink · {drawnCount} / 62 glyphs drawn
          </p>
        </div>
        <WaterDropToggle
          ariaLabel="Use My Handwriting for My Messages"
          checked={useHandwriting}
          onChange={() =>
            updateHandwritingSettings({
              useHandwritingForMyMessages: !useHandwriting,
            })
          }
        />
      </div>

      {/* Custom Font Studio Drawing Pad */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/15 bg-white/70 dark:bg-white/[0.04] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Custom Handwriting Studio
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Draw letters &amp; digits below; undrawn characters fall back to Caveat script.
            </p>
          </div>
          {savedFeedback && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
              <Check className="w-3.5 h-3.5" />
              {savedFeedback}
            </span>
          )}
        </div>

        {/* Group Selector Tabs */}
        <div className="flex items-center gap-2">
          {CHAR_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setCharGroup(g.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                charGroup === g.id
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>

        {/* Character Selector Strip */}
        <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5">
          {activeGroup.chars.map((ch) => {
            const selected = ch === selectedChar;
            const hasInk = Boolean(draftFonts[ch]);
            return (
              <button
                key={ch}
                type="button"
                onClick={() => handleSelectChar(ch)}
                className={`relative min-h-[40px] rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                  selected
                    ? 'border-emerald-500 bg-emerald-500/20 text-slate-900 dark:text-white'
                    : hasInk
                    ? 'border-emerald-400/40 bg-emerald-500/10 text-slate-900 dark:text-emerald-200'
                    : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                {ch}
                {hasInk && (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                )}
              </button>
            );
          })}
        </div>

        {/* Drawing Canvas + Controls */}
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="relative w-[160px] h-[180px] rounded-2xl bg-[#0B131E] border border-white/20 overflow-hidden shrink-0 shadow-inner">
            {/* Ghost reference watermark */}
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center text-6xl font-normal text-white/10 select-none"
              style={{ fontFamily: "'Caveat', cursive" }}
            >
              {selectedChar}
            </div>
            {/* Baseline guide */}
            <div className="pointer-events-none absolute inset-x-3 bottom-[34%] border-b border-dashed border-emerald-400/30" />
            <canvas
              ref={canvasRef}
              width={160}
              height={180}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="relative z-10 w-full h-full touch-none cursor-crosshair"
            />
          </div>

          <div className="flex-1 w-full space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>Drawing glyph: &ldquo;{selectedChar}&rdquo;</span>
              <span className="font-mono-tabular">Ink {strokeWidth}px</span>
            </div>
            <input
              type="range"
              min={4}
              max={14}
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              aria-label="Ink stroke thickness"
              className="w-full accent-emerald-500 cursor-pointer"
            />
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleUndo}
                className="min-h-[44px] px-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 hover:bg-slate-200 dark:hover:bg-white/12 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Undo
              </button>
              <button
                type="button"
                onClick={handleClearGlyph}
                disabled={saving}
                className="min-h-[44px] px-2.5 rounded-xl border border-rose-300/50 dark:border-rose-400/25 bg-rose-500/10 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center justify-center gap-1.5 hover:bg-rose-500/20 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                Clear
              </button>
              <button
                type="button"
                onClick={handleSaveGlyph}
                disabled={saving}
                className="min-h-[44px] px-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
          </div>
        </div>

        {/* Live Sentence Preview */}
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100/80 dark:bg-black/30 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              Live Ink Preview
            </span>
          </div>
          <input
            type="text"
            value={previewSample}
            onChange={(e) => setPreviewSample(e.target.value)}
            maxLength={80}
            aria-label="Live ink preview sentence"
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/[0.06] px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-400"
          />
          <div className="rounded-2xl bg-emerald-500 text-slate-950 px-3.5 py-2.5 text-base font-medium shadow-sm">
            <HandwritingText
              text={previewSample || 'Type something above...'}
              userFonts={draftFonts}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
