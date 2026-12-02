import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, RotateCcw, Save, Upload } from 'lucide-react';
import type { AppSettings } from '../../types/karaoke';
import { DEFAULT_APP_SETTINGS } from '../../data/initialCatalog';
import { saveAppSettings } from '../../services/karaokeService';
import { compressImageToDataUrl } from '../../utils/text';

interface AdminBrandingTabProps {
  settings: AppSettings;
  staffUid: string;
}

export const AdminBrandingTab: React.FC<AdminBrandingTabProps> = ({ settings, staffUid }) => {
  const [appName, setAppName] = useState(settings.appName);
  const [subtitle, setSubtitle] = useState(settings.subtitle);
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl);
  const [backgroundUrl, setBackgroundUrl] = useState(settings.backgroundUrl);
  const [overlayOpacity, setOverlayOpacity] = useState(settings.overlayOpacity);

  const [saving, setSaving] = useState(false);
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
  }, [settings]);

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
      } else {
        const compressed = await compressImageToDataUrl(file, {
          maxWidth: 1280,
          maxHeight: 1600,
          quality: 0.72,
          maxChars: 310000,
          preserveAlpha: false,
        });
        setBackgroundUrl(compressed);
      }
      setFeedback({
        type: 'ok',
        text: 'Imagen optimizada lista. Presiona "Guardar apariencia" para publicarla en tiempo real.',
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
        },
        staffUid
      );
      setFeedback({
        type: 'ok',
        text: 'Apariencia actualizada en tiempo real para todos los móviles conectados.',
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

  return (
    <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 bg-[#141418] border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h3 className="font-display text-2xl font-bold tracking-wide text-white">
            Identidad visual y fondo
          </h3>
          <p className="text-xs text-[#A3A3A0]">
            Los cambios se reflejan al instante en todos los dispositivos.
          </p>
        </div>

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
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white focus:border-[#E5C92A] focus:outline-none"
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
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white focus:border-[#E5C92A] focus:outline-none"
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
              className="text-xs text-[#A3A3A0] hover:text-[#E5C92A] inline-flex items-center gap-1 cursor-pointer"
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
              className="text-xs text-[#A3A3A0] hover:text-[#E5C92A] inline-flex items-center gap-1 cursor-pointer"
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
            <span className="font-mono text-[#E5C92A] tabular-nums">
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
            className="w-full accent-[#E5C92A] cursor-pointer"
          />
        </div>

        <button
          type="submit"
          disabled={saving || processingImg !== null}
          className="w-full sm:w-auto px-6 py-3 min-h-[48px] rounded-xl bg-[#E5C92A] hover:bg-[#F2DA44] disabled:opacity-45 text-[#0A0A0C] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Guardar apariencia
        </button>
      </div>

      {/* Live Visual Preview Card */}
      <aside className="lg:col-span-5 bg-[#141418] border border-white/10 rounded-2xl p-5 space-y-3">
        <p className="text-xs font-semibold text-[#A3A3A0]">Vista previa en móvil</p>
        <div className="relative rounded-2xl overflow-hidden border border-white/12 aspect-[9/14] bg-[#0A0A0C]">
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
              background: `linear-gradient(180deg, rgba(10,10,12,${Math.max(
                0.45,
                overlayOpacity - 0.1
              )}) 0%, rgba(10,10,12,${overlayOpacity}) 55%, rgba(10,10,12,0.96) 100%)`,
            }}
          />
          <div className="relative z-10 p-5 h-full flex flex-col justify-between">
            <div className="flex items-center gap-3">
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt="Logo vista previa"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-contain bg-black/40"
                />
              )}
              <div className="min-w-0">
                <p className="font-display text-2xl font-extrabold tracking-wide text-white truncate">
                  {appName || 'K-RAOKE DML'}
                </p>
                {subtitle && <p className="text-xs text-[#E5C92A] truncate">{subtitle}</p>}
              </div>
            </div>

            <div className="bg-[#141418]/90 border border-white/10 rounded-xl p-4 space-y-2">
              <p className="text-xs font-semibold text-white">MÚSICA LIGERA</p>
              <p className="text-[11px] text-[#A3A3A0]">SODA STEREO · Español · Rock en Español</p>
              <div className="pt-1">
                <span className="inline-block px-3 py-1.5 rounded-lg bg-[#E5C92A] text-[#0A0A0C] text-[11px] font-bold">
                  Pedir canción
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </form>
  );
};
