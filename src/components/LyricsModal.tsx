import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  buildExternalLyricsLinks,
  fetchSongLyrics,
  type LyricsResult,
} from '../services/lyricsService';

export interface LyricsTarget {
  title: string;
  artist: string;
  singerName?: string;
}

interface LyricsModalProps {
  target: LyricsTarget | null;
  onClose: () => void;
}

const FONT_SIZES = [
  { label: 'Compacta', className: 'text-sm leading-relaxed' },
  { label: 'Normal', className: 'text-base sm:text-lg leading-relaxed' },
  { label: 'Grande', className: 'text-lg sm:text-xl leading-relaxed' },
  { label: 'Escenario', className: 'text-xl sm:text-2xl leading-relaxed font-medium' },
] as const;

const SCROLL_SPEEDS = [
  { label: 'Lento', pxPerSec: 16 },
  { label: 'Normal', pxPerSec: 28 },
  { label: 'Rápido', pxPerSec: 44 },
] as const;

export const LyricsModal: React.FC<LyricsModalProps> = ({ target, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LyricsResult | null>(null);
  const [fontStep, setFontStep] = useState(1);
  const [autoScroll, setAutoScroll] = useState(false);
  const [speedStep, setSpeedStep] = useState(1);
  const [retryToken, setRetryToken] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Close on Escape key
  useEffect(() => {
    if (!target) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [target, onClose]);

  // Fetch lyrics dynamically when target changes or user retries
  useEffect(() => {
    if (!target) {
      setResult(null);
      setAutoScroll(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setAutoScroll(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    fetchSongLyrics(target.title, target.artist, {
      forceRefresh: retryToken > 0,
      signal: controller.signal,
    })
      .then((res) => {
        if (!controller.signal.aborted) {
          setResult(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult({
            found: false,
            lyrics: null,
            source: null,
            externalLinks: buildExternalLyricsLinks(target.title, target.artist),
          });
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [target?.title, target?.artist, retryToken]);

  // Smooth teleprompter auto-scroll while singing
  useEffect(() => {
    if (!autoScroll || !result?.found) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    let rafId = 0;
    let lastTime = performance.now();
    let carry = 0;
    const pxPerSec = SCROLL_SPEEDS[speedStep].pxPerSec;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      carry += pxPerSec * dt;

      if (carry >= 1) {
        const step = Math.floor(carry);
        carry -= step;
        el.scrollTop += step;
      }

      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
        setAutoScroll(false);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoScroll, speedStep, result?.found]);

  if (!target) return null;

  const links = result?.externalLinks ?? buildExternalLyricsLinks(target.title, target.artist);
  const currentFont = FONT_SIZES[fontStep];
  const currentSpeed = SCROLL_SPEEDS[speedStep];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lyrics-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl h-[90dvh] sm:h-[85vh] bg-[#101014] border-t sm:border border-white/12 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 pt-4 pb-3.5 border-b border-white/10 bg-[#141418] shrink-0 space-y-3">
          <div className="w-10 h-1.5 rounded-full bg-white/15 mx-auto sm:hidden" />

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#E5C92A]">
                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Letra en vivo</span>
                {target.singerName && (
                  <span className="text-[#A3A3A0] font-normal truncate">
                    · Turno de {target.singerName}
                  </span>
                )}
              </div>
              <h2
                id="lyrics-modal-title"
                className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white leading-tight truncate"
              >
                {target.title}
              </h2>
              <p className="text-xs sm:text-sm text-[#A3A3A0] truncate">{target.artist}</p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar letra"
              className="w-10 h-10 rounded-xl bg-white/6 hover:bg-white/12 text-[#D1D1CC] hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Stage Reading Toolbar (only active when lyrics are loaded) */}
          {!loading && result?.found && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {/* Font size controls */}
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0B0B0E] border border-white/8">
                <button
                  type="button"
                  onClick={() => setFontStep((s) => Math.max(0, s - 1))}
                  disabled={fontStep === 0}
                  aria-label="Reducir tamaño de letra"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[#D1D1CC] hover:text-white hover:bg-white/8 disabled:opacity-35 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 text-xs font-semibold text-[#F5F5F2] select-none min-w-[72px] text-center">
                  {currentFont.label}
                </span>
                <button
                  type="button"
                  onClick={() => setFontStep((s) => Math.min(FONT_SIZES.length - 1, s + 1))}
                  disabled={fontStep === FONT_SIZES.length - 1}
                  aria-label="Aumentar tamaño de letra"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[#D1D1CC] hover:text-white hover:bg-white/8 disabled:opacity-35 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Teleprompter Auto-scroll */}
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAutoScroll((v) => !v)}
                  className={`px-3 py-1.5 min-h-[38px] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    autoScroll
                      ? 'bg-[#E5C92A] text-[#0A0A0C]'
                      : 'bg-[#0B0B0E] border border-white/10 text-[#F5F5F2] hover:border-[#E5C92A]/50'
                  }`}
                >
                  {autoScroll ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      Pausar
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      Auto-scroll
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSpeedStep((s) => (s + 1) % SCROLL_SPEEDS.length)}
                  title="Cambiar velocidad de desplazamiento"
                  className="px-2.5 py-1.5 min-h-[38px] rounded-xl bg-[#0B0B0E] border border-white/10 text-xs font-medium text-[#A3A3A0] hover:text-white cursor-pointer"
                >
                  {currentSpeed.label}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-8 py-6"
        >
          {loading ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center space-y-3">
              <Loader2 className="w-8 h-8 text-[#E5C92A] animate-spin" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#F5F5F2]">
                  Buscando la letra en vivo...
                </p>
                <p className="text-xs text-[#8C8C96]">
                  Consultando catálogos públicos gratuitos sin guardar datos.
                </p>
              </div>
            </div>
          ) : result?.found && result.lyrics ? (
            <div className="space-y-6 pb-8">
              <div
                className={`whitespace-pre-line text-[#F5F5F2] tracking-[0.01em] ${currentFont.className}`}
              >
                {result.lyrics}
              </div>

              {/* Subtle attribution & fallback links in case user wants another version */}
              <div className="pt-6 border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#8C8C96]">
                <span>
                  Fuente en vivo: <strong className="text-[#C7C5B8]">{result.source}</strong>
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <span>¿Otra versión?</span>
                  <a
                    href={links.google}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#E5C92A] hover:underline font-medium"
                  >
                    Google
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                  <a
                    href={links.letrasCom}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#E5C92A] hover:underline font-medium"
                  >
                    Letras.com
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-md mx-auto py-8 text-center space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 text-[#E5C92A] flex items-center justify-center mx-auto">
                <Search className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <h3 className="font-display text-2xl font-bold text-white">
                  No encontramos esta letra en el catálogo gratuito
                </h3>
                <p className="text-xs sm:text-sm text-[#A3A3A0] leading-relaxed">
                  Ábrela en un toque desde cualquiera de estos buscadores con la canción ya precargada:
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <a
                  href={links.google}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#E5C92A] hover:bg-[#F2DA44] text-[#0A0A0C] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Buscar letra en Google</span>
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>

                <div className="grid grid-cols-2 gap-2.5">
                  <a
                    href={links.letrasCom}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[46px] px-3 rounded-xl bg-[#18181F] hover:bg-white/10 border border-white/10 text-[#F5F5F2] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Letras.com</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                  <a
                    href={links.genius}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[46px] px-3 rounded-xl bg-[#18181F] hover:bg-white/10 border border-white/10 text-[#F5F5F2] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Genius</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>

                <button
                  type="button"
                  onClick={() => setRetryToken((t) => t + 1)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A3A3A0] hover:text-white pt-2 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reintentar búsqueda en vivo
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
