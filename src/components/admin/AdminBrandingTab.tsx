import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Layers,
  Loader2,
  Minus,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { AppSettings, BlockSummary } from '../../types/karaoke';
import { DEFAULT_APP_SETTINGS } from '../../data/initialCatalog';
import { saveAppSettings, updateBlockSettings } from '../../services/karaokeService';
import { compressImageToDataUrl, generateSafeId } from '../../utils/text';
import {
  analyzeImageColors,
  applyThemeToDocument,
  DEFAULT_THEME_PALETTE,
  getContrastInk,
  hexToRgbString,
  normalizeHex,
  type ImagePaletteAnalysis,
  type PaletteRecommendation,
} from '../../utils/colorPalette';

interface AdminBrandingTabProps {
  settings: AppSettings;
  blockSummaries: BlockSummary[];
  staffUid: string;
}

export const AdminBrandingTab: React.FC<AdminBrandingTabProps> = ({
  settings,
  blockSummaries,
  staffUid,
}) => {
  const [appName, setAppName] = useState(settings.appName);
  const [subtitle, setSubtitle] = useState(settings.subtitle);
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl);
  const [backgroundUrl, setBackgroundUrl] = useState(settings.backgroundUrl);
  const [overlayOpacity, setOverlayOpacity] = useState(settings.overlayOpacity);
  const [songsPerBlock, setSongsPerBlock] = useState(settings.songsPerBlock);
  const [enabledBlocks, setEnabledBlocks] = useState(settings.enabledBlocks);
  const [sessionId, setSessionId] = useState(settings.sessionId);

  const [themeAccent, setThemeAccent] = useState(settings.themeAccent);
  const [themeBg, setThemeBg] = useState(settings.themeBg);
  const [themeSurface, setThemeSurface] = useState(settings.themeSurface);

  const [paletteAnalysis, setPaletteAnalysis] = useState<ImagePaletteAnalysis | null>(null);
  const [extractingSource, setExtractingSource] = useState<'logo' | 'bg' | 'both' | null>(null);
  const [paletteError, setPaletteError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [resettingSession, setResettingSession] = useState(false);
  const [confirmResetSession, setConfirmResetSession] = useState(false);
  const [processingImg, setProcessingImg] = useState<'logo' | 'bg' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setAppName(settings.appName);
    setSubtitle(settings.subtitle);
    setLogoUrl(settings.logoUrl);
    setBackgroundUrl(settings.backgroundUrl);
    setOverlayOpacity(settings.overlayOpacity);
    setSongsPerBlock(settings.songsPerBlock);
    setEnabledBlocks(settings.enabledBlocks);
    setSessionId(settings.sessionId);
    setThemeAccent(settings.themeAccent);
    setThemeBg(settings.themeBg);
    setThemeSurface(settings.themeSurface);
  }, [settings]);

  // Live preview the draft theme across the app while editing; restore saved theme on unmount if unsaved
  useEffect(() => {
    applyThemeToDocument({ themeAccent, themeBg, themeSurface });
  }, [themeAccent, themeBg, themeSurface]);

  useEffect(() => {
    return () => {
      applyThemeToDocument({
        themeAccent: settings.themeAccent,
        themeBg: settings.themeBg,
        themeSurface: settings.themeSurface,
      });
    };
  }, [settings.themeAccent, settings.themeBg, settings.themeSurface]);

  const runPaletteExtraction = async (
    mode: 'logo' | 'bg' | 'both',
    overrideLogo?: string,
    overrideBg?: string
  ) => {
    const activeLogo = overrideLogo ?? logoUrl;
    const activeBg = overrideBg ?? backgroundUrl;

    const sources =
      mode === 'logo'
        ? [activeLogo]
        : mode === 'bg'
          ? [activeBg]
          : [activeLogo, activeBg];

    const label =
      mode === 'logo'
        ? 'Logo actual'
        : mode === 'bg'
          ? 'Imagen de fondo'
          : 'Logo + Fondo';

    if (sources.every((s) => !s.trim())) {
      setPaletteError('Sube primero un logo o imagen de fondo para analizar sus colores.');
      return;
    }

    setExtractingSource(mode);
    setPaletteError(null);
    try {
      const analysis = await analyzeImageColors(sources, label);
      setPaletteAnalysis(analysis);
    } catch (err) {
      setPaletteError(
        err instanceof Error ? err.message : 'No se pudieron extraer los colores de la imagen.'
      );
    } finally {
      setExtractingSource(null);
    }
  };

  const handleImageSelect = async (
    kind: 'logo' | 'bg',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingImg(kind);
    setFeedback(null);
    try {
      if (kind === 'logo') {
        const compressed = await compressImageToDataUrl(file, {
          maxWidth: 420,
          maxHeight: 420,
          quality: 0.85,
          maxChars: 240000,
          preserveAlpha: true,
        });
        setLogoUrl(compressed);
        void runPaletteExtraction('logo', compressed, backgroundUrl);
      } else {
        const compressed = await compressImageToDataUrl(file, {
          maxWidth: 1280,
          maxHeight: 1600,
          quality: 0.72,
          maxChars: 310000,
          preserveAlpha: false,
        });
        setBackgroundUrl(compressed);
        void runPaletteExtraction('bg', logoUrl, compressed);
      }
      setFeedback({
        type: 'ok',
        text: 'Imagen optimizada y paleta recomendada lista abajo. Presiona "Guardar configuración" para publicarla en tiempo real.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo procesar la imagen.',
      });
    } finally {
      setProcessingImg(null);
      e.target.value = '';
    }
  };

  const applyRecommendation = (rec: PaletteRecommendation) => {
    setThemeAccent(rec.themeAccent);
    setThemeBg(rec.themeBg);
    setThemeSurface(rec.themeSurface);
    setFeedback({
      type: 'ok',
      text: `Vista previa aplicada: "${rec.name}". Presiona "Guardar configuración" para publicarla a todos los usuarios.`,
    });
  };

  const handleResetPalette = () => {
    setThemeAccent(DEFAULT_THEME_PALETTE.themeAccent);
    setThemeBg(DEFAULT_THEME_PALETTE.themeBg);
    setThemeSurface(DEFAULT_THEME_PALETTE.themeSurface);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await saveAppSettings(
        {
          appName,
          subtitle,
          logoUrl,
          backgroundUrl,
          overlayOpacity,
          songsPerBlock,
          enabledBlocks,
          sessionId,
          themeAccent: normalizeHex(themeAccent, DEFAULT_THEME_PALETTE.themeAccent),
          themeBg: normalizeHex(themeBg, DEFAULT_THEME_PALETTE.themeBg),
          themeSurface: normalizeHex(themeSurface, DEFAULT_THEME_PALETTE.themeSurface),
        },
        staffUid
      );
      setFeedback({
        type: 'ok',
        text: 'Configuración de bloques, imágenes y paleta de colores guardada en tiempo real para todos los dispositivos.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo guardar la configuración.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStartNewSession = async () => {
    setResettingSession(true);
    setFeedback(null);
    try {
      const nextSessionId = generateSafeId('jornada');
      await updateBlockSettings(
        {
          songsPerBlock,
          enabledBlocks,
          sessionId: nextSessionId,
        },
        staffUid
      );
      setSessionId(nextSessionId);
      setConfirmResetSession(false);
      setFeedback({
        type: 'ok',
        text: 'Nueva jornada iniciada. Todos los bloques comenzaron desde cero sin borrar el historial.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo reiniciar la jornada.',
      });
    } finally {
      setResettingSession(false);
    }
  };

  const totalCapacity = songsPerBlock * enabledBlocks;
  const previewBgRgb = hexToRgbString(themeBg);
  const previewAccentInk = getContrastInk(themeAccent);

  const hasUnsavedPaletteChanges =
    themeAccent.toUpperCase() !== settings.themeAccent.toUpperCase() ||
    themeBg.toUpperCase() !== settings.themeBg.toUpperCase() ||
    themeSurface.toUpperCase() !== settings.themeSurface.toUpperCase();

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 space-y-6">
        {feedback && (
          <div
            className={`px-4 py-3 rounded-xl text-xs font-medium border ${
              feedback.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Section 1: Karaoke Blocks & Slot Limits */}
        <section className="bg-surface border border-accent/30 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-accent" aria-hidden="true" />
                <h3 className="font-display text-2xl font-bold tracking-wide text-white">
                  Bloques de Karaoke y cupos
                </h3>
              </div>
              <p className="text-xs text-[#A3A3A0]">
                Define cuántas canciones se pueden pedir por bloque y cuántos bloques habilitas para la noche. El límite se valida automáticamente en Firestore.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Songs per Block */}
            <div className="bg-[#0B0B0E] border border-white/10 rounded-xl p-4 space-y-2.5">
              <label
                htmlFor="songs-per-block"
                className="block text-xs font-semibold text-[#D1D1CC]"
              >
                Canciones por bloque
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSongsPerBlock((v) => Math.max(1, v - 1))}
                  aria-label="Disminuir canciones por bloque"
                  className="w-11 h-11 rounded-xl bg-white/8 hover:bg-white/14 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  id="songs-per-block"
                  type="number"
                  min={1}
                  max={50}
                  value={songsPerBlock}
                  onChange={(e) =>
                    setSongsPerBlock(Math.min(50, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="w-full min-h-[44px] text-center font-mono text-lg font-bold text-accent bg-surface border border-white/10 rounded-xl focus:border-accent focus:outline-none tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setSongsPerBlock((v) => Math.min(50, v + 1))}
                  aria-label="Aumentar canciones por bloque"
                  className="w-11 h-11 rounded-xl bg-white/8 hover:bg-white/14 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] text-[#8C8C96]">Máximo 50 canciones por bloque</p>
            </div>

            {/* Enabled Blocks */}
            <div className="bg-[#0B0B0E] border border-white/10 rounded-xl p-4 space-y-2.5">
              <label
                htmlFor="enabled-blocks"
                className="block text-xs font-semibold text-[#D1D1CC]"
              >
                Bloques habilitados
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEnabledBlocks((v) => Math.max(1, v - 1))}
                  aria-label="Disminuir bloques habilitados"
                  className="w-11 h-11 rounded-xl bg-white/8 hover:bg-white/14 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  id="enabled-blocks"
                  type="number"
                  min={1}
                  max={20}
                  value={enabledBlocks}
                  onChange={(e) =>
                    setEnabledBlocks(Math.min(20, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="w-full min-h-[44px] text-center font-mono text-lg font-bold text-accent bg-surface border border-white/10 rounded-xl focus:border-accent focus:outline-none tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setEnabledBlocks((v) => Math.min(20, v + 1))}
                  aria-label="Aumentar bloques habilitados"
                  className="w-11 h-11 rounded-xl bg-white/8 hover:bg-white/14 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] text-[#8C8C96]">
                Capacidad total:{' '}
                <strong className="text-[#F5F5F2] font-mono tabular-nums">{totalCapacity}</strong>{' '}
                turnos
              </p>
            </div>
          </div>

          {/* Live Occupancy of Currently Active Blocks */}
          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold text-[#A3A3A0]">
              Ocupación actual de bloques en esta jornada
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {blockSummaries.map((b) => (
                <div
                  key={b.blockNumber}
                  className="bg-[#0B0B0E] border border-white/8 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-semibold text-[#F5F5F2]">
                    Bloque {b.blockNumber}
                  </span>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      b.isFull ? 'text-amber-400' : 'text-accent'
                    }`}
                  >
                    {b.usedSlots}/{b.maxSlots}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* New Night / Reset Block Counters */}
          <div className="pt-3 border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#8C8C96]">
              ¿Empiezas un nuevo evento? Reinicia los contadores de bloques en cero sin perder tus estadísticas.
            </p>
            {confirmResetSession ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={resettingSession}
                  onClick={handleStartNewSession}
                  className="px-3.5 py-2 min-h-[40px] rounded-xl bg-accent text-accent-ink text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {resettingSession && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirmar reinicio
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetSession(false)}
                  className="px-3 py-2 min-h-[40px] rounded-xl bg-white/8 text-xs text-[#D1D1CC] cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResetSession(true)}
                className="px-3.5 py-2 min-h-[40px] rounded-xl bg-white/8 hover:bg-white/14 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Nueva jornada
              </button>
            )}
          </div>
        </section>

        {/* Section 2: Brand Identity & Background */}
        <section className="bg-surface border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="space-y-1">
            <h3 className="font-display text-2xl font-bold tracking-wide text-white">
              Identidad visual y fondo
            </h3>
            <p className="text-xs text-[#A3A3A0]">
              Al subir un nuevo logo o fondo, la app analizará automáticamente sus colores para sugerirte paletas personalizadas.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#A3A3A0]">
                Nombre de la aplicación
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="K-RAOKE DML"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white focus:border-accent focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#A3A3A0]">
                Subtítulo o información del evento
              </label>
              <input
                type="text"
                maxLength={100}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Con Banda en Vivo · Pereira"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          {/* Logo Upload */}
          <div className="space-y-2.5 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#D1D1CC]">Logo de la aplicación</label>
              <button
                type="button"
                onClick={() => setLogoUrl(DEFAULT_APP_SETTINGS.logoUrl)}
                className="text-xs text-[#A3A3A0] hover:text-accent inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar DML
              </button>
            </div>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#0B0B0E] border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt="Vista previa del logo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <ImageIcon className="w-6 h-6 text-[#6E6E77]" />
                )}
              </div>
              <div className="flex-1 space-y-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageSelect('logo', e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={processingImg !== null}
                  onClick={() => logoInputRef.current?.click()}
                  className="px-4 py-2.5 min-h-[42px] rounded-xl bg-white/8 hover:bg-white/14 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  {processingImg === 'logo' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  Subir imagen de logo
                </button>
                <p className="text-[11px] text-[#8C8C96]">
                  PNG o WebP con fondo transparente recomendado. Se optimiza automáticamente.
                </p>
              </div>
            </div>
          </div>

          {/* Background Upload */}
          <div className="space-y-2.5 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#D1D1CC]">Imagen de fondo</label>
              <button
                type="button"
                onClick={() => setBackgroundUrl(DEFAULT_APP_SETTINGS.backgroundUrl)}
                className="text-xs text-[#A3A3A0] hover:text-accent inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar fondo DML
              </button>
            </div>
            <div className="flex items-center gap-4">
              <div className="w-16 h-24 rounded-xl bg-[#0B0B0E] border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                {backgroundUrl ? (
                  <img
                    src={backgroundUrl}
                    alt="Vista previa del fondo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageIcon className="w-6 h-6 text-[#6E6E77]" />
                )}
              </div>
              <div className="flex-1 space-y-2">
                <input
                  ref={bgInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageSelect('bg', e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={processingImg !== null}
                  onClick={() => bgInputRef.current?.click()}
                  className="px-4 py-2.5 min-h-[42px] rounded-xl bg-white/8 hover:bg-white/14 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  {processingImg === 'bg' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  Subir imagen de fondo
                </button>
                <p className="text-[11px] text-[#8C8C96]">
                  JPG o WebP. Se aplica una capa oscura para mantener la legibilidad del catálogo.
                </p>
              </div>
            </div>
          </div>

          {/* Scrim Opacity */}
          <div className="space-y-2 pt-2 border-t border-white/8">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="overlay-opacity" className="font-semibold text-[#D1D1CC]">
                Oscurecimiento del fondo (contraste)
              </label>
              <span className="font-mono text-accent tabular-nums">
                {Math.round(overlayOpacity * 100)}%
              </span>
            </div>
            <input
              id="overlay-opacity"
              type="range"
              min={0.45}
              max={0.95}
              step={0.05}
              value={overlayOpacity}
              onChange={(e) => setOverlayOpacity(Number(e.target.value))}
              className="w-full accent-accent cursor-pointer"
            />
          </div>
        </section>

        {/* Section 3: Smart Color Palette Studio (Extract from Logo / Background + Recommendations + Custom Pickers) */}
        <section className="bg-surface border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-accent" aria-hidden="true" />
                <h3 className="font-display text-2xl font-bold tracking-wide text-white">
                  Paleta de colores inteligente
                </h3>
              </div>
              <p className="text-xs text-[#A3A3A0]">
                Extrae automáticamente los colores de tu Logo o Fondo y recibe 3 paletas recomendadas con contraste listo para escenarios oscuros.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetPalette}
              className="text-xs text-[#A3A3A0] hover:text-accent inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Paleta DML
            </button>
          </div>

          {/* Extraction Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={extractingSource !== null || !logoUrl}
              onClick={() => void runPaletteExtraction('logo')}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] hover:bg-white/[0.06] border border-white/12 hover:border-accent/50 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
            >
              {extractingSource === 'logo' ? (
                <Loader2 className="w-4 h-4 animate-spin text-accent" />
              ) : (
                <Sparkles className="w-4 h-4 text-accent" />
              )}
              Extraer del Logo
            </button>

            <button
              type="button"
              disabled={extractingSource !== null || !backgroundUrl}
              onClick={() => void runPaletteExtraction('bg')}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] hover:bg-white/[0.06] border border-white/12 hover:border-accent/50 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
            >
              {extractingSource === 'bg' ? (
                <Loader2 className="w-4 h-4 animate-spin text-accent" />
              ) : (
                <Sparkles className="w-4 h-4 text-accent" />
              )}
              Extraer del Fondo
            </button>

            <button
              type="button"
              disabled={extractingSource !== null || (!logoUrl && !backgroundUrl)}
              onClick={() => void runPaletteExtraction('both')}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] hover:bg-white/[0.06] border border-white/12 hover:border-accent/50 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
            >
              {extractingSource === 'both' ? (
                <Loader2 className="w-4 h-4 animate-spin text-accent" />
              ) : (
                <Palette className="w-4 h-4 text-accent" />
              )}
              Combinar ambos
            </button>
          </div>

          {paletteError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {paletteError}
            </div>
          )}

          {/* Extracted Swatches & Curated Recommendations */}
          {paletteAnalysis && (
            <div className="space-y-4 pt-2 border-t border-white/8">
              {/* Raw Dominant Swatches */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#D1D1CC]">
                  Colores detectados ({paletteAnalysis.recommendations[0]?.sourceLabel}) · Toca uno para usarlo como acento
                </p>
                <div className="flex flex-wrap gap-2">
                  {paletteAnalysis.extractedSwatches.map((hex) => {
                    const isSelected = themeAccent.toUpperCase() === hex.toUpperCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setThemeAccent(hex)}
                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-mono flex items-center gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-white/12 border-accent text-white'
                            : 'bg-[#0B0B0E] border-white/10 text-[#C7C5B8] hover:border-white/25'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-white/20 shrink-0"
                          style={{ backgroundColor: hex }}
                        />
                        {hex}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3 Curated Recommended Palettes */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#D1D1CC]">
                  Paletas recomendadas para tu app
                </p>
                <div className="grid grid-cols-1 gap-3">
                  {paletteAnalysis.recommendations.map((rec) => {
                    const isActive =
                      themeAccent.toUpperCase() === rec.themeAccent.toUpperCase() &&
                      themeBg.toUpperCase() === rec.themeBg.toUpperCase() &&
                      themeSurface.toUpperCase() === rec.themeSurface.toUpperCase();
                    const recInk = getContrastInk(rec.themeAccent);

                    return (
                      <div
                        key={rec.id}
                        className={`rounded-2xl p-3.5 border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isActive
                            ? 'bg-white/[0.06] border-accent/70'
                            : 'bg-[#0B0B0E] border-white/10 hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          {/* 3-Color Swatch Strip */}
                          <div className="flex items-center -space-x-1.5 shrink-0 pt-0.5">
                            <span
                              title={`Acento: ${rec.themeAccent}`}
                              className="w-7 h-7 rounded-full border-2 border-[#141418] shadow"
                              style={{ backgroundColor: rec.themeAccent }}
                            />
                            <span
                              title={`Tarjetas: ${rec.themeSurface}`}
                              className="w-7 h-7 rounded-full border-2 border-[#141418] shadow"
                              style={{ backgroundColor: rec.themeSurface }}
                            />
                            <span
                              title={`Fondo: ${rec.themeBg}`}
                              className="w-7 h-7 rounded-full border-2 border-[#141418] shadow"
                              style={{ backgroundColor: rec.themeBg }}
                            />
                          </div>

                          <div className="min-w-0 space-y-0.5">
                            <p className="text-sm font-bold text-white">{rec.name}</p>
                            <p className="text-xs text-[#A3A3A0] leading-snug">
                              {rec.description}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => applyRecommendation(rec)}
                          style={
                            isActive
                              ? undefined
                              : { backgroundColor: rec.themeAccent, color: recInk }
                          }
                          className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-opacity cursor-pointer ${
                            isActive
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'hover:opacity-90'
                          }`}
                        >
                          {isActive ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Aplicada
                            </>
                          ) : (
                            'Aplicar'
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Manual Fine-Tune Color Pickers */}
          <div className="pt-3 border-t border-white/8 space-y-3">
            <p className="text-xs font-semibold text-[#D1D1CC]">
              Ajuste fino de colores activos
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Accent Picker */}
              <label className="bg-[#0B0B0E] border border-white/10 rounded-xl p-3 flex items-center gap-3 cursor-pointer hover:border-white/20">
                <input
                  type="color"
                  value={themeAccent}
                  onChange={(e) => setThemeAccent(e.target.value.toUpperCase())}
                  className="w-9 h-9 rounded-lg border border-white/15 bg-transparent cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Color principal</p>
                  <p className="text-[11px] font-mono text-[#A3A3A0]">{themeAccent}</p>
                </div>
              </label>

              {/* Surface Picker */}
              <label className="bg-[#0B0B0E] border border-white/10 rounded-xl p-3 flex items-center gap-3 cursor-pointer hover:border-white/20">
                <input
                  type="color"
                  value={themeSurface}
                  onChange={(e) => setThemeSurface(e.target.value.toUpperCase())}
                  className="w-9 h-9 rounded-lg border border-white/15 bg-transparent cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Tarjetas</p>
                  <p className="text-[11px] font-mono text-[#A3A3A0]">{themeSurface}</p>
                </div>
              </label>

              {/* Background Picker */}
              <label className="bg-[#0B0B0E] border border-white/10 rounded-xl p-3 flex items-center gap-3 cursor-pointer hover:border-white/20">
                <input
                  type="color"
                  value={themeBg}
                  onChange={(e) => setThemeBg(e.target.value.toUpperCase())}
                  className="w-9 h-9 rounded-lg border border-white/15 bg-transparent cursor-pointer shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Fondo base</p>
                  <p className="text-[11px] font-mono text-[#A3A3A0]">{themeBg}</p>
                </div>
              </label>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving || processingImg !== null}
              className="w-full sm:w-auto px-6 py-3 min-h-[48px] rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-45 text-accent-ink font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Guardar configuración
            </button>
            {hasUnsavedPaletteChanges && (
              <span className="text-xs text-accent">
                Tienes cambios de color en vista previa sin guardar.
              </span>
            )}
          </div>
        </section>
      </div>

      {/* Live Visual Preview Card */}
      <aside className="lg:col-span-5 lg:sticky lg:top-20 bg-surface border border-white/10 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#A3A3A0]">Vista previa en móvil</p>
          <div className="flex items-center gap-1.5">
            <span
              className="w-3.5 h-3.5 rounded-full border border-white/20"
              style={{ backgroundColor: themeAccent }}
              title={`Acento: ${themeAccent}`}
            />
            <span
              className="w-3.5 h-3.5 rounded-full border border-white/20"
              style={{ backgroundColor: themeSurface }}
              title={`Tarjetas: ${themeSurface}`}
            />
            <span
              className="w-3.5 h-3.5 rounded-full border border-white/20"
              style={{ backgroundColor: themeBg }}
              title={`Fondo: ${themeBg}`}
            />
          </div>
        </div>

        <div
          className="relative rounded-2xl overflow-hidden border border-white/12 aspect-[9/14]"
          style={{ backgroundColor: themeBg }}
        >
          {backgroundUrl && (
            <img
              src={backgroundUrl}
              alt="Fondo vista previa"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(180deg, rgba(${previewBgRgb},${Math.max(
                0.45,
                overlayOpacity - 0.1
              )}) 0%, rgba(${previewBgRgb},${overlayOpacity}) 55%, rgba(${previewBgRgb},0.96) 100%)`,
            }}
          />
          <div className="relative z-10 p-5 h-full flex flex-col justify-between">
            <div className="flex items-center gap-3">
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt="Logo vista previa"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-contain bg-black/40 border"
                  style={{ borderColor: `${themeAccent}66` }}
                />
              )}
              <div className="min-w-0">
                <p className="font-display text-2xl font-extrabold tracking-wide text-white truncate">
                  {appName || 'K-RAOKE DML'}
                </p>
                {subtitle && (
                  <p className="text-xs truncate font-medium" style={{ color: themeAccent }}>
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              <div
                className="rounded-xl p-3 flex items-center justify-between text-[11px] border backdrop-blur-sm"
                style={{
                  backgroundColor: `${themeSurface}E6`,
                  borderColor: `${themeAccent}50`,
                }}
              >
                <span className="text-[#D1D1CC] font-medium">
                  {enabledBlocks} {enabledBlocks === 1 ? 'bloque activo' : 'bloques activos'}
                </span>
                <span className="font-mono tabular-nums font-bold" style={{ color: themeAccent }}>
                  {songsPerBlock} temas / bloque
                </span>
              </div>

              <div
                className="rounded-xl p-4 space-y-2 border border-white/10 backdrop-blur-sm"
                style={{ backgroundColor: `${themeSurface}EB` }}
              >
                <p className="text-xs font-semibold text-white">MÚSICA LIGERA</p>
                <p className="text-[11px] text-[#A3A3A0]">SODA STEREO · Español · Rock en Español</p>
                <div className="pt-1">
                  <span
                    className="inline-block px-3 py-1.5 rounded-lg text-[11px] font-bold"
                    style={{ backgroundColor: themeAccent, color: previewAccentInk }}
                  >
                    Pedir canción
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </form>
  );
};
