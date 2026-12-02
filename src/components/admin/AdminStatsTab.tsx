import React, { useMemo } from 'react';
import type { QueueEntry, Song } from '../../types/karaoke';

interface AdminStatsTabProps {
  songs: Song[];
  queue: QueueEntry[];
}

export const AdminStatsTab: React.FC<AdminStatsTabProps> = ({ songs, queue }) => {
  const stats = useMemo(() => {
    const waiting = queue.filter((q) => q.status === 'waiting').length;
    const singing = queue.filter((q) => q.status === 'singing').length;
    const completed = queue.filter((q) => q.status === 'completed').length;
    const cancelled = queue.filter((q) => q.status === 'cancelled').length;
    const availableSongs = songs.filter((s) => s.isAvailable).length;

    // Top requested songs
    const topSongs = [...songs]
      .filter((s) => s.requestCount > 0)
      .sort((a, b) => b.requestCount - a.requestCount)
      .slice(0, 8);

    // Language breakdown of catalog & requests
    const langMap = new Map<string, { catalog: number; requests: number }>();
    const genreMap = new Map<string, { catalog: number; requests: number }>();

    for (const s of songs) {
      const l = langMap.get(s.language) || { catalog: 0, requests: 0 };
      l.catalog += 1;
      l.requests += s.requestCount || 0;
      langMap.set(s.language, l);

      const g = genreMap.get(s.genre) || { catalog: 0, requests: 0 };
      g.catalog += 1;
      g.requests += s.requestCount || 0;
      genreMap.set(s.genre, g);
    }

    // Active singers leaderboard
    const singerMap = new Map<string, number>();
    for (const q of queue) {
      if (q.status === 'cancelled') continue;
      const key = q.singerName.trim();
      singerMap.set(key, (singerMap.get(key) || 0) + 1);
    }
    const topSingers = Array.from(singerMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    return {
      totalTurns: queue.length,
      activeTurns: waiting + singing,
      completed,
      cancelled,
      availableSongs,
      reservedSongs: songs.length - availableSongs,
      topSongs,
      languages: Array.from(langMap.entries()).sort((a, b) => b[1].catalog - a[1].catalog),
      genres: Array.from(genreMap.entries()).sort((a, b) => b[1].catalog - a[1].catalog),
      topSingers,
    };
  }, [songs, queue]);

  const maxSongRequests = Math.max(1, stats.topSongs[0]?.requestCount || 1);
  const maxGenreCatalog = Math.max(1, stats.genres[0]?.[1].catalog || 1);

  return (
    <div className="space-y-6">
      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#141418] border border-white/10 rounded-2xl p-5">
          <p className="text-xs text-[#A3A3A0]">Turnos registrados</p>
          <p className="font-mono text-3xl font-semibold text-white tabular-nums mt-1">
            {stats.totalTurns}
          </p>
          <p className="text-xs text-[#8C8C96] mt-1">
            {stats.activeTurns} activos ahora
          </p>
        </div>

        <div className="bg-[#141418] border border-white/10 rounded-2xl p-5">
          <p className="text-xs text-[#A3A3A0]">Interpretadas</p>
          <p className="font-mono text-3xl font-semibold text-emerald-400 tabular-nums mt-1">
            {stats.completed}
          </p>
          <p className="text-xs text-[#8C8C96] mt-1">
            {stats.cancelled} canceladas
          </p>
        </div>

        <div className="bg-[#141418] border border-white/10 rounded-2xl p-5">
          <p className="text-xs text-[#A3A3A0]">Canciones disponibles</p>
          <p className="font-mono text-3xl font-semibold text-[#E5C92A] tabular-nums mt-1">
            {stats.availableSongs}
          </p>
          <p className="text-xs text-[#8C8C96] mt-1">
            de {songs.length} en catálogo
          </p>
        </div>

        <div className="bg-[#141418] border border-white/10 rounded-2xl p-5">
          <p className="text-xs text-[#A3A3A0]">Reservadas en cola</p>
          <p className="font-mono text-3xl font-semibold text-white tabular-nums mt-1">
            {stats.reservedSongs}
          </p>
          <p className="text-xs text-[#8C8C96] mt-1">Bloqueadas en vivo</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Requested Songs */}
        <section className="lg:col-span-6 bg-[#141418] border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl font-bold tracking-wide text-white">
              Canciones más pedidas
            </h3>
            <span className="text-xs text-[#A3A3A0]">Tiempo real</span>
          </div>

          {stats.topSongs.length === 0 ? (
            <p className="text-xs text-[#8C8C96] py-6">
              Cuando los usuarios empiecen a reservar turnos, verás aquí el ranking en vivo.
            </p>
          ) : (
            <div className="space-y-3.5">
              {stats.topSongs.map((song) => {
                const pct = Math.round((song.requestCount / maxSongRequests) * 100);
                return (
                  <div key={song.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-semibold text-[#F5F5F2] truncate">
                        {song.title}{' '}
                        <span className="text-[#8C8C96] font-normal">· {song.artist}</span>
                      </span>
                      <span className="font-mono text-[#E5C92A] tabular-nums shrink-0">
                        {song.requestCount}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/6 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#E5C92A]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Genre & Language Distribution */}
        <section className="lg:col-span-6 bg-[#141418] border border-white/10 rounded-2xl p-5 space-y-5">
          <div className="space-y-3">
            <h3 className="font-display text-xl font-bold tracking-wide text-white">
              Distribución por idioma
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {stats.languages.map(([lang, data]) => (
                <div key={lang} className="bg-[#0B0B0E] border border-white/8 rounded-xl p-3">
                  <p className="text-xs font-semibold text-white">{lang}</p>
                  <p className="font-mono text-lg font-semibold text-[#E5C92A] tabular-nums mt-0.5">
                    {data.catalog}
                  </p>
                  <p className="text-[11px] text-[#8C8C96] tabular-nums">
                    {data.requests} pedidos
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-3 border-t border-white/8">
            <h3 className="font-display text-lg font-bold tracking-wide text-white">
              Géneros del catálogo
            </h3>
            <div className="space-y-2.5">
              {stats.genres.slice(0, 7).map(([genreName, data]) => {
                const pct = Math.round((data.catalog / maxGenreCatalog) * 100);
                return (
                  <div key={genreName} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#D1D1CC]">{genreName}</span>
                      <span className="font-mono text-[#A3A3A0] tabular-nums">
                        {data.catalog} temas · {data.requests} pedidos
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/6 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-white/40"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Top Singers */}
        <section className="lg:col-span-12 bg-[#141418] border border-white/10 rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-xl font-bold tracking-wide text-white">
            Cantantes más activos
          </h3>
          {stats.topSingers.length === 0 ? (
            <p className="text-xs text-[#8C8C96]">Sin registros de cantantes todavía.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {stats.topSingers.map(([name, count], idx) => (
                <div
                  key={name}
                  className="bg-[#0B0B0E] border border-white/8 rounded-xl p-3.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-[#8C8C96] font-mono">#{idx + 1}</p>
                    <p className="text-sm font-semibold text-white truncate">{name}</p>
                  </div>
                  <span className="font-mono text-lg font-bold text-[#E5C92A] tabular-nums shrink-0">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
