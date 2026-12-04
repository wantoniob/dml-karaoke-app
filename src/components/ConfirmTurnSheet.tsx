import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Loader2, Mic2, User, X } from 'lucide-react';
import type { BlockSummary, Song } from '../types/karaoke';
import type { LyricsTarget } from './LyricsModal';
import { reserveSongTurn, type ReservationResult } from '../services/karaokeService';

interface ConfirmTurnSheetProps {
  song: Song | null;
  singerName: string;
  onSingerNameChange: (name: string) => void;
  waitingCount: number;
  nextAvailableBlock: BlockSummary | null;
  allBlocksFull: boolean;
  isCatalogEmptyInDb: boolean;
  onClose: () => void;
  onReservedSuccess: (queueId: string, songTitle: string) => void;
  onViewLyrics: (target: LyricsTarget) => void;
}

export const ConfirmTurnSheet: React.FC<ConfirmTurnSheetProps> = ({
  song,
  singerName,
  onSingerNameChange,
  waitingCount,
  nextAvailableBlock,
  allBlocksFull,
  isCatalogEmptyInDb,
  onClose,
  onReservedSuccess,
  onViewLyrics,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<ReservationResult | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    setConfirmed(null);
    setSubmitting(false);
  }, [song?.id]);

  if (!song) return null;

  const trimmedName = singerName.trim();
  const canConfirm =
    trimmedName.length >= 2 && !submitting && !isCatalogEmptyInDb && !allBlocksFull;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmedName.length < 2) {
      setErrorMsg('Debes digitar tu nombre (mínimo 2 caracteres) para separar tu turno.');
      return;
    }
    if (isCatalogEmptyInDb) {
      setErrorMsg(
        'El catálogo aún no ha sido inicializado en Firestore por el Administrador.'
      );
      return;
    }
    if (allBlocksFull) {
      setErrorMsg('Los cupos de los bloques habilitados están completos en este momento.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await reserveSongTurn(song, trimmedName, nextAvailableBlock?.blockNumber);
      setConfirmed(result);
      onReservedSuccess(result.queueId, song.title);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'No se pudo confirmar tu turno.';
      if (raw.includes('permission') || raw.includes('PERMISSION_DENIED')) {
        setErrorMsg('Esta canción ya fue tomada o el bloque alcanzó su cupo máximo.');
      } else {
        setErrorMsg(raw);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-turn-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full sm:max-w-md bg-[#141418] border-t sm:border border-white/12 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-safe shadow-2xl">
        {/* Mobile grab handle */}
        <div className="w-10 h-1.5 rounded-full bg-white/15 mx-auto mb-4 sm:hidden" />

        {confirmed ? (
          <div className="text-center py-4 space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3
                id="confirm-turn-title"
                className="font-display text-2xl font-bold tracking-wide text-white"
              >
                ¡Turno confirmado!
              </h3>
              <p className="text-sm text-[#A3A3A0]">
                <strong className="text-[#E5C92A]">{trimmedName}</strong>, quedaste en el{' '}
                <strong className="text-white">Bloque {confirmed.blockNumber}</strong> (cupo{' '}
                {confirmed.slotNumber} de {confirmed.songsPerBlock}):
              </p>
            </div>
            <div className="bg-[#0B0B0E] border border-white/10 rounded-2xl p-4">
              <p className="font-semibold text-base text-white">{song.title}</p>
              <p className="text-xs text-[#A3A3A0] mt-0.5">
                {song.artist} · {song.language} · {song.genre}
              </p>
            </div>
            <p className="text-xs text-[#A3A3A0]">
              La canción quedó reservada en tiempo real y no estará disponible para otros hasta que la interpretes.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onViewLyrics({
                    title: song.title,
                    artist: song.artist,
                    singerName: trimmedName,
                  })
                }
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-white/8 hover:bg-white/14 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#E5C92A]" aria-hidden="true" />
                Ver letra
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#E5C92A] text-[#0A0A0C] font-bold text-sm hover:bg-[#F2DA44] transition-colors cursor-pointer"
              >
                Ver lista de espera
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="confirm-turn-title"
                  className="font-display text-2xl font-bold tracking-wide text-white"
                >
                  Confirmar turno
                </h3>
                <p className="text-xs text-[#A3A3A0] mt-0.5">
                  Revisa tu nombre y la canción antes de entrar a la lista de espera.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                aria-label="Cerrar ventana"
                className="w-10 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-[#A3A3A0] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Selected Song Summary */}
            <div className="bg-[#0B0B0E] border border-white/10 rounded-2xl p-4 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-medium text-[#E5C92A]">
                  {nextAvailableBlock
                    ? `Bloque ${nextAvailableBlock.blockNumber} · Cupo ${nextAvailableBlock.usedSlots + 1} de ${nextAvailableBlock.maxSlots}`
                    : 'Sin cupos en los bloques habilitados'}
                </p>
                <p className="text-base font-bold text-white leading-snug">{song.title}</p>
                <p className="text-xs text-[#A3A3A0]">
                  {song.artist} · {song.language} · {song.genre}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onViewLyrics({ title: song.title, artist: song.artist })}
                className="shrink-0 px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-[#F5F5F2] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#E5C92A]" aria-hidden="true" />
                Letra
              </button>
            </div>

            {/* Singer Name Verification */}
            <div className="space-y-2">
              <label
                htmlFor="modal-singer-name"
                className="block text-xs font-semibold text-[#D1D1CC]"
              >
                Nombre del cantante (obligatorio)
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-[#A3A3A0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="modal-singer-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={singerName}
                  onChange={(e) => {
                    onSingerNameChange(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="Digita tu nombre aquí..."
                  className="w-full min-h-[48px] pl-10 pr-4 py-3 rounded-xl bg-[#0B0B0E] text-white placeholder-[#6E6E77] text-sm border border-white/15 focus:border-[#E5C92A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C92A]"
                />
              </div>
              <p className="text-xs text-[#8E8E98]">
                {waitingCount === 0
                  ? 'Serás el próximo en la lista de espera.'
                  : `Hay ${waitingCount} ${waitingCount === 1 ? 'turno' : 'turnos'} en la lista de espera actualmente.`}
              </p>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {errorMsg}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 min-h-[48px] rounded-xl bg-white/6 hover:bg-white/10 text-[#F5F5F2] font-semibold text-sm transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!canConfirm}
                className="flex-[1.6] min-h-[48px] px-4 rounded-xl bg-[#E5C92A] hover:bg-[#F2DA44] disabled:opacity-45 disabled:hover:bg-[#E5C92A] text-[#0A0A0C] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Reservando...
                  </>
                ) : (
                  <>
                    <Mic2 className="w-4 h-4" />
                    Confirmar solicitud
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
