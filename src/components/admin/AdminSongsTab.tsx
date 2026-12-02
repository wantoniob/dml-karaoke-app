import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Database,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import type { Song } from '../../types/karaoke';
import { GENRE_OPTIONS, LANGUAGE_OPTIONS } from '../../data/initialCatalog';
import {
  addSongToCatalog,
  deleteSongFromCatalog,
  forceReleaseSong,
  importSongsBulk,
  updateSongMetadata,
} from '../../services/karaokeService';
import { normalizeText, parseSongsCsv } from '../../utils/text';

interface AdminSongsTabProps {
  songs: Song[];
  staffUid: string;
  isCatalogEmptyInDb: boolean;
  onSeedCatalog: () => Promise<{ addedSongs: number; initializedSettings: boolean }>;
}

export const AdminSongsTab: React.FC<AdminSongsTabProps> = ({
  songs,
  staffUid,
  isCatalogEmptyInDb,
  onSeedCatalog,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'reserved'>('all');

  // Add form state
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [language, setLanguage] = useState<string>('Español');
  const [genre, setGenre] = useState<string>('Rock en Español');
  const [adding, setAdding] = useState(false);

  // Edit modal state
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editLanguage, setEditLanguage] = useState('Español');
  const [editGenre, setEditGenre] = useState('Rock en Español');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const realDbSongs = isCatalogEmptyInDb ? [] : songs;

  const filteredSongs = useMemo(() => {
    const q = normalizeText(search);
    return realDbSongs.filter((s) => {
      if (statusFilter === 'available' && !s.isAvailable) return false;
      if (statusFilter === 'reserved' && s.isAvailable) return false;
      if (!q) return true;
      const hay = normalizeText(`${s.title} ${s.artist} ${s.language} ${s.genre}`);
      return q.split(/\s+/).every((tok) => hay.includes(tok));
    });
  }, [realDbSongs, search, statusFilter]);

  const handleAddSong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !artist.trim()) return;
    setAdding(true);
    setFeedback(null);
    try {
      await addSongToCatalog({ title, artist, language, genre });
      setTitle('');
      setArtist('');
      setFeedback({ type: 'ok', text: 'Canción agregada al catálogo en tiempo real.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al agregar la canción.',
      });
    } finally {
      setAdding(false);
    }
  };

  const openEdit = (song: Song) => {
    setEditingSong(song);
    setEditTitle(song.title);
    setEditArtist(song.artist);
    setEditLanguage(song.language);
    setEditGenre(song.genre);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSong || !editTitle.trim() || !editArtist.trim()) return;
    setSavingEdit(true);
    setFeedback(null);
    try {
      await updateSongMetadata(editingSong, {
        title: editTitle,
        artist: editArtist,
        language: editLanguage,
        genre: editGenre,
      });
      setEditingSong(null);
      setFeedback({ type: 'ok', text: 'Canción actualizada correctamente.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al actualizar canción.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (songId: string) => {
    setBusyId(songId);
    setFeedback(null);
    try {
      await deleteSongFromCatalog(songId);
      setConfirmDeleteId(null);
      setFeedback({ type: 'ok', text: 'Canción eliminada del catálogo.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al eliminar la canción.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRelease = async (song: Song) => {
    setBusyId(song.id);
    setFeedback(null);
    try {
      await forceReleaseSong(song, staffUid);
      setFeedback({ type: 'ok', text: `"${song.title}" liberada y disponible nuevamente.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al liberar la canción.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setFeedback(null);
    try {
      const text = await file.text();
      const parsed = parseSongsCsv(text);
      if (parsed.length === 0) {
        throw new Error('No se encontraron canciones válidas en el archivo CSV.');
      }
      const { added, skipped } = await importSongsBulk(parsed, realDbSongs);
      setFeedback({
        type: 'ok',
        text: `Importación lista: ${added} canciones agregadas, ${skipped} duplicadas omitidas.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al importar el CSV.',
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSeedInitial = async () => {
    setSeeding(true);
    setFeedback(null);
    try {
      const res = await onSeedCatalog();
      setFeedback({
        type: 'ok',
        text:
          res.addedSongs > 0
            ? `Se cargaron ${res.addedSongs} canciones del catálogo inicial K-RAOKE DML.`
            : 'Todas las 86 canciones iniciales de K-RAOKE DML ya están cargadas en Firestore.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al cargar el catálogo inicial.',
      });
    } finally {
      setSeeding(false);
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

      {/* Add Song Form + CSV Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAddSong}
          className="lg:col-span-8 bg-[#141418] border border-white/10 rounded-2xl p-5 space-y-4"
        >
          <h3 className="font-display text-xl font-bold tracking-wide text-white">
            Agregar nueva canción
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#A3A3A0]">
                Nombre de la canción
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. PERSIANA AMERICANA"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white placeholder-[#6E6E77] focus:border-[#E5C92A] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#A3A3A0]">Banda / Artista</label>
              <input
                type="text"
                required
                maxLength={120}
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="Ej. SODA STEREO"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white placeholder-[#6E6E77] focus:border-[#E5C92A] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#A3A3A0]">Idioma</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white focus:border-[#E5C92A] focus:outline-none"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#A3A3A0]">Género musical</label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white focus:border-[#E5C92A] focus:outline-none"
              >
                {GENRE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={adding || !title.trim() || !artist.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#E5C92A] hover:bg-[#F2DA44] disabled:opacity-45 text-[#0A0A0C] font-bold text-xs transition-colors cursor-pointer"
          >
            {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Agregar canción
          </button>
        </form>

        {/* Bulk Import & Seed Card */}
        <div className="lg:col-span-4 bg-[#141418] border border-white/10 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h3 className="font-display text-xl font-bold tracking-wide text-white">
              Importación masiva
            </h3>
            <p className="text-xs text-[#A3A3A0] leading-relaxed">
              Sube un archivo CSV separado por comas (Canción, Artista, Idioma, Género opcional) o sincroniza el catálogo oficial DML de 86 canciones.
            </p>
          </div>

          <div className="space-y-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/12 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              Importar archivo CSV
            </button>

            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedInitial}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E5C92A]/40 text-[#E5C92A] hover:bg-[#E5C92A]/10 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {seeding ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Database className="w-4 h-4" />
              )}
              Sincronizar catálogo DML (86)
            </button>
          </div>
        </div>
      </div>

      {/* Catalog Management Table / List */}
      <section className="bg-[#141418] border border-white/10 rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-[#A3A3A0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar catálogo por título, artista o género..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-[#0B0B0E] border border-white/10 text-xs text-white placeholder-[#6E6E77] focus:border-[#E5C92A] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0B0B0E] border border-white/8 rounded-xl self-start sm:self-auto">
            {(
              [
                ['all', `Todas (${realDbSongs.length})`],
                ['available', 'Disponibles'],
                ['reserved', 'Reservadas'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  statusFilter === key
                    ? 'bg-[#E5C92A] text-[#0A0A0C]'
                    : 'text-[#A3A3A0] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredSongs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#A3A3A0]">
            {realDbSongs.length === 0
              ? 'El catálogo de Firestore aún está vacío. Presiona "Sincronizar catálogo DML (86)" arriba.'
              : 'No se encontraron canciones con ese criterio.'}
          </div>
        ) : (
          <ul className="divide-y divide-white/8 max-h-[540px] overflow-y-auto">
            {filteredSongs.map((song) => {
              const isConfirmingDel = confirmDeleteId === song.id;
              const isBusy = busyId === song.id;
              return (
                <li
                  key={song.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-white truncate">{song.title}</p>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#A3A3A0]">
                      <span className="text-[#D1D1CC]">{song.artist}</span>
                      <span aria-hidden="true">·</span>
                      <span>{song.language}</span>
                      <span aria-hidden="true">·</span>
                      <span>{song.genre}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          song.isAvailable ? 'text-emerald-400 font-medium' : 'text-[#E5C92A] font-medium'
                        }
                      >
                        {song.isAvailable
                          ? 'Disponible'
                          : `Reservada (${song.currentSingerName || 'En cola'})`}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!song.isAvailable && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRelease(song)}
                        className="px-3 py-2 min-h-[38px] rounded-lg bg-[#E5C92A]/15 text-[#E5C92A] hover:bg-[#E5C92A] hover:text-[#0A0A0C] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        Liberar
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEdit(song)}
                      aria-label={`Editar ${song.title}`}
                      className="w-9 h-9 rounded-lg bg-white/6 hover:bg-white/12 text-[#D1D1CC] flex items-center justify-center cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>

                    {isConfirmingDel ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(song.id)}
                          className="px-2.5 py-1.5 min-h-[36px] rounded-lg bg-red-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                          Borrar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="w-9 h-9 rounded-lg bg-white/6 text-[#A3A3A0] flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(song.id)}
                        aria-label={`Eliminar ${song.title}`}
                        className="w-9 h-9 rounded-lg bg-white/6 hover:bg-red-500/20 text-[#A3A3A0] hover:text-red-300 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Edit Song Modal */}
      {editingSong && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md bg-[#141418] border border-white/12 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display text-2xl font-bold text-white">Editar canción</h4>
              <button
                type="button"
                onClick={() => setEditingSong(null)}
                className="w-9 h-9 rounded-lg bg-white/6 text-[#A3A3A0] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#A3A3A0]">Título</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white focus:border-[#E5C92A] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#A3A3A0]">Artista / Banda</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={editArtist}
                  onChange={(e) => setEditArtist(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white focus:border-[#E5C92A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#A3A3A0]">Idioma</label>
                  <select
                    value={editLanguage}
                    onChange={(e) => setEditLanguage(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white focus:border-[#E5C92A] focus:outline-none"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#A3A3A0]">Género</label>
                  <select
                    value={editGenre}
                    onChange={(e) => setEditGenre(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0B0E] border border-white/10 text-sm text-white focus:border-[#E5C92A] focus:outline-none"
                  >
                    {GENRE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingSong(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-white/8 text-white text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="flex-1 min-h-[44px] rounded-xl bg-[#E5C92A] text-[#0A0A0C] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingEdit && <Loader2 className="w-4 h-4 animate-spin" />}
                Guardar cambios
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
