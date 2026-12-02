import React, { useMemo, useState } from 'react';
import { Check, Layers, Loader2, Mic2, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type { AppSettings, BlockSummary, QueueEntry } from '../../types/karaoke';
import {
  completeOrCancelTurn,
  deleteQueueHistoryEntry,
  markTurnSinging,
  updateBlockSettings,
} from '../../services/karaokeService';
import { formatRelativeTime } from '../../utils/text';

interface AdminQueueTabProps {
  queue: QueueEntry[];
  settings: AppSettings;
  blockSummaries: BlockSummary[];
  staffUid: string;
  isSuperAdmin: boolean;
}

export const AdminQueueTab: React.FC<AdminQueueTabProps> = ({
  queue,
  settings,
  blockSummaries,
  staffUid,
  isSuperAdmin,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [enablingBlock, setEnablingBlock] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const { singing, waiting, history } = useMemo(() => {
    const s: QueueEntry[] = [];
    const w: QueueEntry[] = [];
    const h: QueueEntry[] = [];
    for (const q of queue) {
      if (q.status === 'singing') s.push(q);
      else if (q.status === 'waiting') w.push(q);
      else h.push(q);
    }
    h.sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
    return { singing: s, waiting: w, history: h.slice(0, 25) };
  }, [queue]);

  const handleEnableNextBlock = async () => {
    if (settings.enabledBlocks >= 20) return;
    setEnablingBlock(true);
    setFeedback(null);
    try {
      const nextCount = settings.enabledBlocks + 1;
      await updateBlockSettings(
        {
          songsPerBlock: settings.songsPerBlock,
          enabledBlocks: nextCount,
        },
        staffUid
      );
      setFeedback({
        type: 'ok',
        text: `Bloque ${nextCount} habilitado (${settings.songsPerBlock} cupos nuevos disponibles en tiempo real).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo habilitar el siguiente bloque.',
      });
    } finally {
      setEnablingBlock(false);
    }
  };

  const handleAction = async (
    entry: QueueEntry,
    action: 'singing' | 'completed' | 'cancelled'
  ) => {
    setBusyId(entry.id);
    setFeedback(null);
    try {
      if (action === 'singing') {
        await markTurnSinging(entry.id, staffUid);
        setFeedback({ type: 'ok', text: `${entry.singerName} pasó a escenario.` });
      } else if (action === 'completed') {
        await completeOrCancelTurn(entry, 'completed', staffUid);
        setFeedback({
          type: 'ok',
          text: `"${entry.songTitle}" marcada como interpretada y liberada al catálogo.`,
        });
      } else {
        await completeOrCancelTurn(entry, 'cancelled', staffUid);
        setFeedback({
          type: 'ok',
          text: `Turno cancelado. "${entry.songTitle}" y su cupo en Bloque ${entry.blockNumber} fueron liberados.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo actualizar el turno.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteHistory = async (entryId: string) => {
    setBusyId(entryId);
    setFeedback(null);
    try {
      await deleteQueueHistoryEntry(entryId);
      setFeedback({ type: 'ok', text: 'Registro eliminado del historial.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudo eliminar el registro.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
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

      {/* Live Blocks Overview & Quick Unlock Control */}
      <section className="bg-[#141418] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#E5C92A]" aria-hidden="true" />
            <h3 className="font-display text-lg font-bold tracking-wide text-white">
              Estado de bloques ({settings.enabledBlocks} habilitados · {settings.songsPerBlock} canciones/bloque)
            </h3>
          </div>
          {settings.enabledBlocks < 20 && (
            <button
              type="button"
              disabled={enablingBlock}
              onClick={handleEnableNextBlock}
              className="self-start sm:self-auto px-3.5 py-2 min-h-[40px] rounded-xl bg-[#E5C92A]/15 hover:bg-[#E5C92A] text-[#E5C92A] hover:text-[#0A0A0C] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
            >
              {enablingBlock ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              Habilitar Bloque {settings.enabledBlocks + 1}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {blockSummaries.map((b) => (
            <div
              key={b.blockNumber}
              className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 ${
                b.isFull
                  ? 'bg-amber-500/8 border-amber-500/30'
                  : 'bg-[#0B0B0E] border-white/8'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white">Bloque {b.blockNumber}</p>
                <p className="text-[11px] text-[#8C8C96]">
                  {b.isFull ? 'Completo' : `${b.remainingSlots} libres`}
                </p>
              </div>
              <span
                className={`font-mono text-sm font-bold tabular-nums ${
                  b.isFull ? 'text-amber-400' : 'text-[#E5C92A]'
                }`}
              >
                {b.usedSlots}/{b.maxSlots}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Currently Singing Section */}
      <section className="bg-[#141418] border border-[#E5C92A]/35 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
          <h3 className="font-display text-xl font-bold tracking-wide text-[#E5C92A]">
            En escenario ahora ({singing.length})
          </h3>
          <span className="text-xs text-[#A3A3A0]">Al completar, la canción se libera sola</span>
        </div>

        {singing.length === 0 ? (
          <div className="p-6 text-xs text-[#A3A3A0]">
            No hay ningún cantante marcado en escenario. Presiona &ldquo;Subir a tarima&rdquo; en el siguiente turno.
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {singing.map((entry) => {
              const isBusy = busyId === entry.id;
              return (
                <div
                  key={entry.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-display text-2xl font-bold text-white truncate">
                      {entry.singerName}
                    </p>
                    <p className="text-sm text-[#D1D1CC] truncate">
                      {entry.songTitle} · {entry.songArtist}
                    </p>
                    <p className="text-xs text-[#8C8C96]">
                      Bloque {entry.blockNumber} · {entry.songLanguage} · {entry.songGenre} · {formatRelativeTime(entry.createdAt?.toDate())}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(entry, 'completed')}
                      className="px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0A0A0C] font-bold text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      Interpretada y liberar
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(entry, 'cancelled')}
                      className="px-3.5 py-2.5 min-h-[44px] rounded-xl bg-white/6 hover:bg-red-500/20 text-[#D1D1CC] hover:text-red-300 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <X className="w-4 h-4" />
                      Cancelar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Waiting Queue Control */}
      <section className="bg-[#141418] border border-white/10 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
          <h3 className="font-display text-xl font-bold tracking-wide text-white">
            Cola de espera ({waiting.length})
          </h3>
          <span className="text-xs text-[#A3A3A0]">Orden de llegada</span>
        </div>

        {waiting.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#A3A3A0]">
            No hay solicitudes pendientes en la lista de espera.
          </div>
        ) : (
          <ol className="divide-y divide-white/8">
            {waiting.map((entry, idx) => {
              const isBusy = busyId === entry.id;
              return (
                <li
                  key={entry.id}
                  className="p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-mono text-xs font-bold tabular-nums shrink-0 mt-0.5 ${
                        idx === 0 ? 'bg-[#E5C92A] text-[#0A0A0C]' : 'bg-white/6 text-[#D1D1CC]'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-base font-bold text-white truncate">{entry.singerName}</p>
                      <p className="text-sm text-[#D1D1CC] truncate">
                        {entry.songTitle} · {entry.songArtist}
                      </p>
                      <p className="text-xs text-[#8C8C96]">
                        <span className="text-[#E5C92A] font-medium">Bloque {entry.blockNumber}</span> · {entry.songLanguage} · {entry.songGenre} · {formatRelativeTime(entry.createdAt?.toDate())}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(entry, 'singing')}
                      className="px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#E5C92A] hover:bg-[#F2DA44] text-[#0A0A0C] font-bold text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      Subir a tarima
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(entry, 'completed')}
                      className="px-3.5 py-2.5 min-h-[44px] rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Mic2 className="w-3.5 h-3.5" />
                      Interpretada
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(entry, 'cancelled')}
                      className="px-3 py-2.5 min-h-[44px] rounded-xl bg-white/6 hover:bg-red-500/20 text-[#A3A3A0] hover:text-red-300 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Liberar
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Completed & Cancelled History */}
      <section className="bg-[#141418] border border-white/10 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
          <h3 className="font-display text-lg font-bold tracking-wide text-[#F5F5F2]">
            Historial reciente ({history.length})
          </h3>
          <span className="text-xs text-[#A3A3A0]">Últimos 25 turnos</span>
        </div>

        {history.length === 0 ? (
          <div className="p-6 text-xs text-[#8C8C96]">Aún no hay turnos finalizados.</div>
        ) : (
          <ul className="divide-y divide-white/8">
            {history.map((entry) => (
              <li
                key={entry.id}
                className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#E5E5E0] truncate">
                    {entry.singerName} — {entry.songTitle}
                  </p>
                  <p className="text-[#8C8C96] truncate">
                    Bloque {entry.blockNumber} · {entry.songArtist} ·{' '}
                    <span
                      className={
                        entry.status === 'completed' ? 'text-emerald-400' : 'text-amber-400'
                      }
                    >
                      {entry.status === 'completed' ? 'Interpretada' : 'Cancelada'}
                    </span>{' '}
                    · {formatRelativeTime(entry.updatedAt?.toDate())}
                  </p>
                </div>

                {isSuperAdmin && (
                  <button
                    type="button"
                    disabled={busyId === entry.id}
                    onClick={() => handleDeleteHistory(entry.id)}
                    aria-label="Eliminar registro del historial"
                    className="w-9 h-9 rounded-lg text-[#8C8C96] hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
