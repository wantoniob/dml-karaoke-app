import React, { useMemo, useState } from 'react';
import {
  Mic2,
  Search,
  User,
  X,
  SlidersHorizontal,
  Lock,
  Music2,
  ChevronDown,
  ChevronUp,
  FileText,
} from 'lucide-react';
import type { Song } from '../types/karaoke';
import type { LyricsTarget } from './LyricsModal';
import { normalizeText } from '../utils/text';

interface PublicCatalogViewProps {
  songs: Song[];
  allBlocksFull: boolean;
  singerName: string;
  onSingerNameChange: (name: string) => void;
  onSelectSong: (song: Song) => void;
  onViewLyrics: (target: LyricsTarget) => void;
  onOpenQueue: () => void;
  isCatalogEmptyInDb: boolean;
  onOpenAdmin: () => void;
}

export const PublicCatalogView: React.FC<PublicCatalogViewProps> = ({
  songs,
  allBlocksFull,
  singerName,
  onSingerNameChange,
  onSelectSong,
  onViewLyrics,
  onOpenQueue,
  isCatalogEmptyInDb,
  onOpenAdmin,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('ALL');
  const [selectedGenre, setSelectedGenre] = useState<string>('ALL');
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [nameWarning, setNameWarning] = useState(false);
  const [isSongBoxOpen, setIsSongBoxOpen] = useState(true);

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

  const { availableFiltered, reservedMatches } = useMemo(() => {
    const avail: Song[] = [];
    const reserved: Song[] = [];

    for (const song of songs) {
      if (
        selectedLanguage !== 'ALL' &&
        normalizeText(song.language) !== normalizeText(selectedLanguage)
      ) {
        continue;
      }
      if (
        selectedGenre !== 'ALL' &&
        normalizeText(song.genre) !== normalizeText(selectedGenre)
      ) {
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
        reserved.push(song);
      }
    }

    return {
      availableFiltered: avail,
      reservedMatches: reserved,
    };
  }, [songs, selectedLanguage, selectedGenre, normalizedQuery]);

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
    <div className="space-y-5">
      {/* Unseeded DB Notice for first-time setup */}
      {isCatalogEmptyInDb && (
        <div className="bg-[#1C1A12] border border-[#E5C92A]/35 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#F5F5F2]">
              Catálogo en modo vista previa
            </p>
            <p className="text-xs text-[#C7C5B8] leading-relaxed">
              Inicia sesión como Super Administrador con Google para cargar las canciones iniciales en Firestore y activar reservas en tiempo real.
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
              Todos los cupos de los bloques abiertos ya están ocupados. Revisa el estado en la lista de espera.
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

      {/* Focused Layout: Step 1 (Name) + Step 2 (Search, Filters & Scrollable 10-Song Box) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Step 1: Singer Name Input Card */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20">
          <section className="bg-[#141418]/92 backdrop-blur-md border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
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
                  Listo, <strong className="text-[#E5C92A] font-semibold">{singerName.trim()}</strong>. Toca cualquier canción del listado para separar tu turno.
                </span>
              ) : (
                <span>
                  Escribe tu nombre o apodo y luego elige tu canción en el listado alfabético.
                </span>
              )}
            </p>
          </section>
        </aside>

        {/* Step 2: Dedicated Search Bar, Filters & Contained 10-Song Drill-Down Box */}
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
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (!isSongBoxOpen) setIsSongBoxOpen(true);
                  }}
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
                  onClick={() => {
                    setSelectedLanguage('ALL');
                    if (!isSongBoxOpen) setIsSongBoxOpen(true);
                  }}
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
                    onClick={() => {
                      setSelectedLanguage(lang);
                      if (!isSongBoxOpen) setIsSongBoxOpen(true);
                    }}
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
                  onChange={(e) => {
                    setSelectedGenre(e.target.value);
                    if (!isSongBoxOpen) setIsSongBoxOpen(true);
                  }}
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

          {/* Contained Scrollable Drill-Down Song List Box (~10 songs visible without scrolling full page) */}
          <div className="bg-[#141418]/92 backdrop-blur-md border border-white/10 rounded-2xl overflow-hidden">
            {/* Box Drill-Down Header */}
            <button
              type="button"
              onClick={() => setIsSongBoxOpen((open) => !open)}
              aria-expanded={isSongBoxOpen}
              className="w-full px-4 sm:px-5 py-3 border-b border-white/8 bg-[#101014]/90 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Music2 className="w-4 h-4 text-[#E5C92A] shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold text-[#F5F5F2] truncate">
                  Listado de canciones (A–Z)
                </span>
                <span className="text-[11px] text-[#8C8C96] hidden sm:inline">
                  · Desliza dentro del recuadro
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A3A3A0] shrink-0">
                {isSongBoxOpen ? 'Ocultar' : 'Desplegar'}
                {isSongBoxOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#E5C92A]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#E5C92A]" aria-hidden="true" />
                )}
              </span>
            </button>

            {isSongBoxOpen && (
              <>
                {availableFiltered.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-white/5 text-[#A3A3A0] flex items-center justify-center mx-auto">
                      <Music2 className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-semibold text-[#F5F5F2]">
                      No encontramos canciones con ese filtro
                    </p>
                    <p className="text-xs text-[#A3A3A0]">
                      Prueba buscando otro artista, título o limpia los filtros activos.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* ~10 songs visible at once (each row ~57px => 570px viewport) */}
                    <div className="max-h-[570px] overflow-y-auto overscroll-contain">
                      <ul className="divide-y divide-white/8">
                        {availableFiltered.map((song) => (
                          <li
                            key={song.id}
                            className="flex items-center justify-between gap-2 pr-3 sm:pr-4 hover:bg-white/[0.03] transition-colors"
                          >
                            <button
                              type="button"
                              disabled={allBlocksFull}
                              onClick={() => handleSongTap(song)}
                              className={`flex-1 min-w-0 text-left pl-4 sm:pl-5 py-2.5 min-h-[57px] flex items-center justify-between gap-3 group focus:outline-none ${
                                allBlocksFull
                                  ? 'opacity-65 cursor-not-allowed'
                                  : 'active:bg-white/[0.06] focus-visible:bg-white/[0.06] cursor-pointer'
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p
                                  className={`text-[14px] sm:text-[15px] font-semibold text-[#F5F5F2] transition-colors truncate ${
                                    allBlocksFull ? '' : 'group-hover:text-[#E5C92A]'
                                  }`}
                                >
                                  {song.title}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#A3A3A0]">
                                  <span className="font-medium text-[#D1D1CC] truncate max-w-[160px] sm:max-w-none">
                                    {song.artist}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{song.language}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{song.genre}</span>
                                </div>
                              </div>

                              <div className="shrink-0">
                                {allBlocksFull ? (
                                  <span className="px-2.5 py-1.5 rounded-xl bg-white/6 text-[#8C8C96] text-xs font-semibold whitespace-nowrap flex items-center gap-1">
                                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                                    Lleno
                                  </span>
                                ) : (
                                  <span className="px-3 py-1.5 rounded-xl bg-[#E5C92A]/12 text-[#E5C92A] group-hover:bg-[#E5C92A] group-hover:text-[#0A0A0C] text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-1.5">
                                    <Mic2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Pedir
                                  </span>
                                )}
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                onViewLyrics({ title: song.title, artist: song.artist })
                              }
                              aria-label={`Ver letra de ${song.title} de ${song.artist}`}
                              title="Ver letra"
                              className="shrink-0 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/8 text-[#C7C5B8] hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="hidden sm:inline">Letra</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {availableFiltered.length > 10 && (
                      <div className="px-4 py-2 border-t border-white/8 bg-[#101014]/85 text-center text-[11px] text-[#8C8C96]">
                        Desliza dentro del listado para ver las {availableFiltered.length} canciones
                      </div>
                    )}
                  </>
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
                          className="flex items-center justify-between gap-3 py-1.5 text-xs text-[#8C8C96]"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#B4B4BC] truncate">{song.title}</p>
                            <p className="truncate">
                              {song.artist} · {song.language} · {song.genre}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onViewLyrics({ title: song.title, artist: song.artist })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-[#D1D1CC] hover:text-white text-xs font-semibold cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                              Letra
                            </button>
                            <span className="inline-flex items-center gap-1.5 text-xs text-[#D6B938] whitespace-nowrap">
                              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                              Reservada
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
