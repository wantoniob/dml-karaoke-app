import React, { useMemo } from 'react';
import { Clock, Mic2, Music2, CheckCircle2, Layers, FileText } from 'lucide-react';
import type { BlockSummary, QueueEntry } from '../types/karaoke';
import type { LyricsTarget } from './LyricsModal';
import { formatRelativeTime } from '../utils/text';

interface LiveQueueViewProps {
  queue: QueueEntry[];
  blockSummaries: BlockSummary[];
  nextAvailableBlock: BlockSummary | null;
  allBlocksFull: boolean;
  myTurnIds: string[];
  onGoToCatalog: () => void;
  onViewLyrics: (target: LyricsTarget) => void;
}

export const LiveQueueView: React.FC<LiveQueueViewProps> = ({
  queue,
  blockSummaries,
  nextAvailableBlock,
  allBlocksFull,
  myTurnIds,
  onGoToCatalog,
  onViewLyrics,
}) => {
  const { singing, waiting, recentCompleted } = useMemo(() => {
    const s: QueueEntry[] = [];
    const w: QueueEntry[] = [];
    const c: QueueEntry[] = [];

    for (const item of queue) {
      if (item.status === 'singing') s.push(item);
      else if (item.status === 'waiting') w.push(item);
      else if (item.status === 'completed') c.push(item);
    }

    // Most recently completed first
    c.sort((a, b) => {
      const ta = b.updatedAt?.toMillis() || 0;
      const tb = a.updatedAt?.toMillis() || 0;
      return ta - tb;
    });

    return {
      singing: s,
      waiting: w,
      recentCompleted: c.slice(0, 10),
    };
  }, [queue]);

  return (
    <div className="space-y-6">
      {/* Karaoke Blocks Live Availability (moved from main screen to Waiting List view) */}
      <section className="bg-[#141418]/92 backdrop-blur-md border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#E5C92A]" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold tracking-wide text-[#F5F5F2]">
              Bloques habilitados
            </h2>
          </div>
          <span
            className={`text-xs font-semibold ${
              allBlocksFull ? 'text-amber-300' : 'text-[#E5C92A]'
            }`}
          >
            {nextAvailableBlock
              ? `Abierto ahora: Bloque ${nextAvailableBlock.blockNumber} (${nextAvailableBlock.remainingSlots} ${
                  nextAvailableBlock.remainingSlots === 1 ? 'cupo libre' : 'cupos libres'
                })`
              : 'Todos los bloques llenos'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {blockSummaries.map((b) => (
            <div
              key={b.blockNumber}
              className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-2 ${
                b.isFull
                  ? 'bg-white/[0.02] border-white/8 text-[#8C8C96]'
                  : nextAvailableBlock?.blockNumber === b.blockNumber
                    ? 'bg-[#0B0B0E] border-[#E5C92A]/45 text-white'
                    : 'bg-[#0B0B0E] border-white/8 text-[#D1D1CC]'
              }`}
            >
              <span className="text-xs font-semibold">Bloque {b.blockNumber}</span>
              <span
                className={`font-mono text-xs font-bold tabular-nums ${
                  b.isFull ? 'text-amber-400' : 'text-[#E5C92A]'
                }`}
              >
                {b.usedSlots}/{b.maxSlots}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Live Stage & Waiting Queue */}
        <div className="lg:col-span-8 space-y-6">
          {/* On Stage Spotlight */}
          <section className="bg-[#141418]/92 backdrop-blur-md border border-[#E5C92A]/35 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold tracking-wide text-[#E5C92A]">
                En escenario ahora
              </h2>
              <span className="text-xs font-mono text-[#A3A3A0] tabular-nums">
                {singing.length} en tarima
              </span>
            </div>

            {singing.length === 0 ? (
              <div className="bg-[#0B0B0E] border border-white/8 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#F5F5F2]">
                    Preparando el siguiente turno
                  </p>
                  <p className="text-xs text-[#A3A3A0]">
                    {waiting.length > 0
                      ? `Próximo en subir: ${waiting[0].singerName} — ${waiting[0].songTitle}`
                      : 'Aún no hay cantantes en tarima. Reserva tu canción ahora.'}
                  </p>
                </div>
                {waiting.length === 0 && (
                  <button
                    type="button"
                    onClick={onGoToCatalog}
                    className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#E5C92A] text-[#0A0A0C] text-xs font-bold whitespace-nowrap shrink-0 hover:bg-[#F2DA44] transition-colors cursor-pointer"
                  >
                    Elegir canción
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {singing.map((entry) => (
                  <div
                    key={entry.id}
                    className="bg-[#0B0B0E] border border-[#E5C92A]/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-semibold text-[#E5C92A]">
                        Interpretando en vivo · Bloque {entry.blockNumber}
                        {myTurnIds.includes(entry.id) ? ' · Tu turno' : ''}
                      </p>
                      <p className="font-display text-2xl sm:text-3xl font-bold text-white truncate">
                        {entry.singerName}
                      </p>
                      <p className="text-sm text-[#D4D4CE] truncate">
                        {entry.songTitle} · {entry.songArtist}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onViewLyrics({
                            title: entry.songTitle,
                            artist: entry.songArtist,
                            singerName: entry.singerName,
                          })
                        }
                        className="flex-1 sm:flex-none px-4 py-2.5 min-h-[44px] rounded-xl bg-[#E5C92A] hover:bg-[#F2DA44] text-[#0A0A0C] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <FileText className="w-4 h-4" aria-hidden="true" />
                        Ver letra
                      </button>
                      <div className="hidden sm:flex w-11 h-11 rounded-2xl bg-[#E5C92A]/15 text-[#E5C92A] items-center justify-center shrink-0">
                        <Mic2 className="w-5 h-5" aria-hidden="true" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Waiting List */}
          <section className="bg-[#141418]/92 backdrop-blur-md border border-white/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold tracking-wide text-[#F5F5F2]">
                Lista de espera
              </h2>
              <span className="text-xs font-mono text-[#A3A3A0] tabular-nums">
                {waiting.length} {waiting.length === 1 ? 'turno' : 'turnos'}
              </span>
            </div>

            {waiting.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-white/5 text-[#A3A3A0] flex items-center justify-center mx-auto">
                  <Music2 className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-[#F5F5F2]">
                  La lista de espera está libre
                </p>
                <p className="text-xs text-[#A3A3A0]">
                  Selecciona una canción del catálogo para separar el siguiente turno.
                </p>
                <button
                  type="button"
                  onClick={onGoToCatalog}
                  className="mt-2 inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-xl bg-[#E5C92A] text-[#0A0A0C] font-bold text-xs hover:bg-[#F2DA44] transition-colors cursor-pointer"
                >
                  Ir al catálogo
                </button>
              </div>
            ) : (
              <ol className="divide-y divide-white/8">
                {waiting.map((entry, idx) => {
                  const isMine = myTurnIds.includes(entry.id);
                  return (
                    <li
                      key={entry.id}
                      className={`px-4 sm:px-5 py-4 flex items-center gap-4 ${
                        isMine ? 'bg-[#E5C92A]/[0.07]' : ''
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono text-sm font-bold tabular-nums shrink-0 ${
                          idx === 0
                            ? 'bg-[#E5C92A] text-[#0A0A0C]'
                            : 'bg-white/6 text-[#D1D1CC]'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <p className="text-base font-bold text-white truncate">
                            {entry.singerName}
                          </p>
                          {isMine && (
                            <span className="text-xs font-semibold text-[#E5C92A] whitespace-nowrap">
                              · Tu turno
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#A3A3A0] truncate">
                          Bloque {entry.blockNumber} · {entry.songTitle} · {entry.songArtist}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#8C8C96] whitespace-nowrap">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          {formatRelativeTime(entry.createdAt?.toDate())}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onViewLyrics({
                              title: entry.songTitle,
                              artist: entry.songArtist,
                              singerName: entry.singerName,
                            })
                          }
                          aria-label={`Ver letra de ${entry.songTitle}`}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-[#E5C92A]/15 border border-white/8 text-[#D1D1CC] hover:text-[#E5C92A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Letra</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        {/* Right Column: Recently Performed */}
        <aside className="lg:col-span-4 bg-[#141418]/92 backdrop-blur-md border border-white/10 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold tracking-wide text-[#F5F5F2]">
              Ya interpretadas
            </h3>
            <span className="text-xs text-[#A3A3A0]">Liberadas</span>
          </div>

          {recentCompleted.length === 0 ? (
            <div className="p-6 text-xs text-[#8C8C96]">
              Aquí aparecerán las canciones completadas a medida que el animador las marque como interpretadas.
            </div>
          ) : (
            <ul className="divide-y divide-white/8">
              {recentCompleted.map((entry) => (
                <li key={entry.id} className="px-5 py-3.5 flex items-start gap-3">
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#E5E5E0] truncate">
                      {entry.songTitle}
                    </p>
                    <p className="text-xs text-[#A3A3A0] truncate">
                      Cantó {entry.singerName} · {entry.songArtist}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
};
