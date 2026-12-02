import React, { useMemo, useState } from 'react';
import { Mic2, Search, User, X, SlidersHorizontal, ArrowRight, Lock, Music2, Layers } from 'lucide-react';
import type { BlockSummary, QueueEntry, Song } from '../types/karaoke';
import { normalizeText } from '../utils/text';

interface PublicCatalogViewProps {
  songs: Song[];
  queue: QueueEntry[];
  blockSummaries: BlockSummary[];
  nextAvailableBlock: BlockSummary | null;
  allBlocksFull: boolean;
  singerName: string;
  onSingerNameChange: (name: string) => void;
  onSelectSong: (song: Song) => void;
  onOpenQueue: () => void;
  isCatalogEmptyInDb: boolean;
  onOpenAdmin: () => void;
}

export const PublicCatalogView: React.FC<PublicCatalogViewProps> = ({
  songs,
  queue,
  blockSummaries,
  nextAvailableBlock,
  allBlocksFull,
  singerName,
  onSingerNameChange,
  onSelectSong,
  onOpenQueue,
  isCatalogEmptyInDb,
  onOpenAdmin,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('ALL');
  const [selectedGenre, setSelectedGenre] = useState<string>('ALL');
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [nameWarning, setNameWarning] = useState(false);

  const languages = useMemo(() => {
    const set = new Set<string>();
    songs.forEach((s) => {
      if (s.language) set.add(s.language);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [songs]);

  const genres = useMemo(() => {
    const set = new Set<string>();
    songs.forEach((s) => {
      if (s.genre) set.add(s.genre);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [songs]);

  const normalizedQuery = normalizeText(searchQuery);

  const { availableFiltered, reservedMatches, totalAvailableCount, totalReservedCount } =
    useMemo(() => {
      let availCount = 0;
      let resCount = 0;
      const avail: Song[] = [];
      const reserved: Song[] = [];

      for (const song of songs) {
        if (song.isAvailable) availCount++;
        else resCount++;

        if (selectedLanguage !== 'ALL' && normalizeText(song.language) !== normalizeText(selectedLanguage)) {
          continue;
        }
        if (selectedGenre !== 'ALL' && normalizeText(song.genre) !== normalizeText(selectedGenre)) {
          continue;
        }

        if (normalizedQuery) {
          const haystack = normalizeText(
            `${song.title} ${song.artist} ${song.language} ${song.genre}`
          );
          const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
          const matchesAll = tokens.every((t) => haystack.includes(t));
          if (!matchesAll) continue;
        }

        if (song.isAvailable) {
          avail.push(song);
        } else if (normalizedQuery) {
          // Only show reserved songs if the user explicitly searched for them so they know why it's locked
          reserved.push(song);
        }
      }

      return {
        availableFiltered: avail,
        reservedMatches: reserved,
        totalAvailableCount: availCount,
        totalReservedCount: resCount,
      };
    }, [songs, selectedLanguage, selectedGenre, normalizedQuery]);

  const activeQueueCount = useMemo(
    () => queue.filter((q) => q.status === 'waiting' || q.status === 'singing').length,
    [queue]
  );

  const currentOnStage = useMemo(() => queue.find((q) => q.status === 'singing') || null, [queue]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 || selectedLanguage !== 'ALL' || selectedGenre !== 'ALL';

  const handleSongTap = (song: Song) => {
    if (!song.isAvailable || allBlocksFull) return;
    if (singerName.trim().length < 2) {
      setNameWarning(true);
    } else {
      setNameWarning(false);
    }
    onSelectSong(song);
  };

  return (
    <div className="space-y-6">
      {/* Unseeded DB Notice for first-time setup */}
      {isCatalogEmptyInDb && (
        <div className="bg-[#1C1A12] border border-[#E5C92A]/35 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#F5F5F2]">
              Catálogo en modo vista previa
            </p>
            <p className="text-xs text-[#C7C5B8] leading-relaxed">
              Inicia sesión como Super Administrador con Google para cargar las 86 canciones iniciales en Firestore y activar reservas en tiempo real.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#E5C92A] text-[#0A0A0C] text-xs font-bold whitespace-nowrap shrink-0 hover:bg-[#F2DA44] transition-colors cursor-pointer"
          >
            Activar como Admin
          </button>
        </div>
      )}

      {/* Blocks Full Banner */}
      {!isCatalogEmptyInDb && allBlocksFull && (
        <div className="bg-[#1C1814] border border-amber-500/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-bold text-amber-300">
              Cupos completos en los bloques habilitados
            </p>
            <p className="text-xs text-[#C7C5B8] leading-relaxed">
              Todos los cupos de los bloques abiertos ya están ocupados. Puedes explorar el repertorio y reservar en cuanto el animador habilite el siguiente bloque.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenQueue}
            className="px-4 py-2.5 min-h-[44px] rounded-xl bg-white/10 text-white text-xs font-semibold whitespace-nowrap shrink-0 hover:bg-white/15 transition-colors cursor-pointer"
          >
            Ver lista de espera
          </button>
        </div>
      )}

      {/* Desktop 2-column split: Left = Singer Registration + Live Stage Snapshot, Right = Dedicated Search & Catalog */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sticky Column (Singer Name + Blocks + Live Stage Summary) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
          {/* Step 1: Singer Name Input Card */}
          <section className="bg-[#141418]/92 backdrop-blur-md border border-white/10 rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold tracking-wide text-[#F5F5F2]">
                1. Tu nombre para cantar
              </h2>
              <span className="text-xs text-[#A3A3A0]">Sin registro</span>
            </div>

            <div className="relative">
              <User
                className="w-4 h-4 text-[#A3A3A0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="singer-name-input"
                type="text"
                value={singerName}
                maxLength={80}
                onChange={(e) => {
                  onSingerNameChange(e.target.value);
                  if (e.target.value.trim().length >= 2) setNameWarning(false);
                }}
                placeholder="Ej. Laura, Andrés, Mesa 4..."
                autoComplete="name"
                className={`w-full min-h-[48px] pl-10 pr-10 py-3 rounded-xl bg-[#0B0B0E] text-[#F5F5F2] placeholder-[#6E6E77] text-sm border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C92A] ${
                  nameWarning
                    ? 'border-[#E5C92A]'
                    : 'border-white/10 hover:border-white/20 focus:border-[#E5C92A]'
                }`}
              />
              {singerName && (
                <button
                  type="button"
                  onClick={() => onSingerNameChange('')}
                  aria-label="Borrar nombre"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-[#A3A3A0] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <p className="text-xs text-[#A3A3A0] leading-relaxed">
              {singerName.trim().length >= 2 ? (
                <span>
                  Listo, <strong className="text-[#E5C92A] font-semibold">{singerName.trim()}</strong>. Ahora toca cualquier canción disponible para confirmar tu turno.
                </span>
              ) : (
                <span>
                  Escribe tu nombre o apodo y luego elige una canción del listado alfabético.
                </span>
              )}
            </p>
          </section>

          {/* Karaoke Blocks Live Availability Card */}
          <section className="bg-[#141418]/92 backdrop-blur-md border border-white/10 rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#E5C92A]" aria-hidden="true" />
                <h3 className="font-display text-lg font-bold tracking-wide text-[#F5F5F2]">
                  Bloques habilitados
                </h3>
              </div>
              <span className="text-xs text-[#A3A3A0]">
                {nextAvailableBlock
                  ? `Abierto: Bloque ${nextAvailableBlock.blockNumber}`
                  : 'Cupos llenos'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {blockSummaries.map((b) => (
                <div
                  key={b.blockNumber}
                  className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2 ${
                    b.isFull
                      ? 'bg-white/[0.02] border-white/8 text-[#8C8C96]'
                      : nextAvailableBlock?.blockNumber === b.blockNumber
                        ? 'bg-[#0B0B0E] border-[#E5C92A]/40 text-white'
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

          {/* Compact Live Stage / Queue Snapshot */}
          <section className="bg-[#141418]/92 backdrop-blur-md border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold tracking-wide text-[#F5F5F2]">
                Escenario en vivo
              </h3>
              <button
                type="button"
                onClick={onOpenQueue}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#E5C92A] hover:text-[#F2DA44] whitespace-nowrap cursor-pointer"
              >
                Ver cola ({activeQueueCount})
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {currentOnStage ? (
              <div className="bg-[#0B0B0E] border border-[#E5C92A]/30 rounded-xl p-3.5 space-y-1">
                <p className="text-xs font-semibold text-[#E5C92A]">
                  Cantando ahora · Bloque {currentOnStage.blockNumber}
                </p>
                <p className="text-base font-bold text-white truncate">{currentOnStage.singerName}</p>
                <p className="text-xs text-[#A3A3A0] truncate">
                  {currentOnStage.songTitle} · {currentOnStage.songArtist}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#A3A3A0]">
                {activeQueueCount > 0
                  ? `${activeQueueCount} ${activeQueueCount === 1 ? 'turno esperando' : 'turnos en espera'} para subir a tarima.`
                  : 'El escenario está listo. ¡Sé el primero en reservar tu turno!'}
              </p>
            )}

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/8">
              <div>
                <p className="font-mono text-2xl font-semibold text-[#F5F5F2] tabular-nums">
                  {totalAvailableCount}
                </p>
                <p className="text-xs text-[#A3A3A0]">Disponibles</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-semibold text-[#E5C92A] tabular-nums">
                  {totalReservedCount}
                </p>
                <p className="text-xs text-[#A3A3A0]">En lista de espera</p>
              </div>
            </div>
          </section>
        </aside>

        {/* Right Main Column: Dedicated Search Bar, Filters & Alphabetical Song Catalog */}
        <section className="lg:col-span-8 space-y-4">
          {/* Dedicated Search & Filter Bar */}
          <div className="bg-[#141418]/92 backdrop-blur-md border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold tracking-wide text-[#F5F5F2]">
                2. Elige tu canción (A–Z)
              </h2>
              <span className="text-xs font-mono text-[#A3A3A0] tabular-nums">
                {availableFiltered.length} {availableFiltered.length === 1 ? 'canción' : 'canciones'}
              </span>
            </div>

            {/* Search Input */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[#A3A3A0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por canción, artista, idioma o género..."
                  aria-label="Buscar canciones por nombre, artista, idioma o género"
                  className="w-full min-h-[48px] pl-10 pr-10 py-3 rounded-xl bg-[#0B0B0E] text-[#F5F5F2] placeholder-[#6E6E77] text-sm border border-white/10 hover:border-white/20 focus:border-[#E5C92A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C92A]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-[#A3A3A0] hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowFiltersMobile((v) => !v)}
                aria-label="Mostrar filtros de idioma y género"
                className={`sm:hidden min-h-[48px] min-w-[48px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                  showFiltersMobile || selectedLanguage !== 'ALL' || selectedGenre !== 'ALL'
                    ? 'bg-[#E5C92A] text-[#0A0A0C] border-[#E5C92A]'
                    : 'bg-[#0B0B0E] text-[#F5F5F2] border-white/10'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>

            {/* Filter Controls: Language segmented buttons + Genre dropdown */}
            <div
              className={`${
                showFiltersMobile ? 'flex' : 'hidden sm:flex'
              } flex-col sm:flex-row sm:items-center gap-3 pt-1`}
            >
              {/* Language Segmented Control */}
              <div
                className="flex items-center gap-1 p-1 bg-[#0B0B0E] border border-white/8 rounded-xl overflow-x-auto"
                role="group"
                aria-label="Filtrar por idioma"
              >
                <button
                  type="button"
                  onClick={() => setSelectedLanguage('ALL')}
                  className={`px-3 py-2 min-h-[36px] text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedLanguage === 'ALL'
                      ? 'bg-[#E5C92A] text-[#0A0A0C]'
                      : 'text-[#A3A3A0] hover:text-white'
                  }`}
                >
                  Todos
                </button>
                {languages.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setSelectedLanguage(lang)}
                    className={`px-3 py-2 min-h-[36px] text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedLanguage === lang
                        ? 'bg-[#E5C92A] text-[#0A0A0C]'
                        : 'text-[#A3A3A0] hover:text-white'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>

              {/* Genre Select */}
              <div className="flex-1 sm:max-w-[260px]">
                <select
                  aria-label="Filtrar por género musical"
                  value={selectedGenre}
                  onChange={(e) => setSelectedGenre(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0B0E] text-[#F5F5F2] text-xs font-medium border border-white/10 focus:border-[#E5C92A] focus:outline-none cursor-pointer"
                >
                  <option value="ALL">Todos los géneros</option>
                  {genres.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedLanguage('ALL');
                    setSelectedGenre('ALL');
                  }}
                  className="text-xs font-medium text-[#A3A3A0] hover:text-[#E5C92A] whitespace-nowrap px-2 py-2 min-h-[36px] self-start sm:self-center cursor-pointer"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>

          {/* Alphabetical Available Song List */}
          <div className="bg-[#141418]/92 backdrop-blur-md border border-white/10 rounded-2xl overflow-hidden">
            {availableFiltered.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-white/5 text-[#A3A3A0] flex items-center justify-center mx-auto">
                  <Music2 className="w-6 h-6" />
                </div>
                <p className="text-sm font-semibold text-[#F5F5F2]">
                  No encontramos canciones disponibles con ese filtro
                </p>
                <p className="text-xs text-[#A3A3A0]">
                  Prueba buscando otro artista, título o limpia los filtros activos.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-white/8">
                {availableFiltered.map((song) => (
                  <li key={song.id}>
                    <button
                      type="button"
                      disabled={allBlocksFull}
                      onClick={() => handleSongTap(song)}
                      className={`w-full text-left px-4 sm:px-5 py-3.5 min-h-[64px] flex items-center justify-between gap-4 transition-colors group focus:outline-none ${
                        allBlocksFull
                          ? 'opacity-65 cursor-not-allowed'
                          : 'hover:bg-white/[0.04] active:bg-white/[0.07] focus-visible:bg-white/[0.06] cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p
                          className={`text-[15px] font-semibold text-[#F5F5F2] transition-colors truncate ${
                            allBlocksFull ? '' : 'group-hover:text-[#E5C92A]'
                          }`}
                        >
                          {song.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#A3A3A0]">
                          <span className="font-medium text-[#D1D1CC] truncate max-w-[200px] sm:max-w-none">
                            {song.artist}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{song.language}</span>
                          <span aria-hidden="true">·</span>
                          <span>{song.genre}</span>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        {allBlocksFull ? (
                          <span className="px-3 py-2 rounded-xl bg-white/6 text-[#8C8C96] text-xs font-semibold whitespace-nowrap flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                            Cupo lleno
                          </span>
                        ) : (
                          <span className="px-3.5 py-2 rounded-xl bg-[#E5C92A]/12 text-[#E5C92A] group-hover:bg-[#E5C92A] group-hover:text-[#0A0A0C] text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-1.5">
                            <Mic2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Pedir
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* If user searched specifically for a currently reserved song, inform them transparently */}
            {reservedMatches.length > 0 && (
              <div className="border-t border-white/10 bg-[#0D0D11]/80 px-4 sm:px-5 py-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#A3A3A0]">
                  Actualmente reservadas en la lista de espera (no disponibles hasta liberarse)
                </p>
                <ul className="space-y-2">
                  {reservedMatches.map((song) => (
                    <li
                      key={song.id}
                      className="flex items-center justify-between gap-3 py-2 text-xs text-[#8C8C96]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#B4B4BC] truncate">{song.title}</p>
                        <p className="truncate">
                          {song.artist} · {song.language} · {song.genre}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs text-[#D6B938] whitespace-nowrap shrink-0">
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        Reservada
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
