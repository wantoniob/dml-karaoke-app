import React, { useEffect, useMemo, useState } from 'react';
import { ListMusic, Mic2, Shield } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { KaraokeProvider, useKaraoke } from './context/KaraokeContext';
import { PublicCatalogView } from './components/PublicCatalogView';
import { LiveQueueView } from './components/LiveQueueView';
import { ConfirmTurnSheet } from './components/ConfirmTurnSheet';
import { LyricsModal, type LyricsTarget } from './components/LyricsModal';
import { AdminPanel } from './components/admin/AdminPanel';
import type { Song } from './types/karaoke';

type MainView = 'catalog' | 'queue' | 'admin';

const SINGER_NAME_STORAGE_KEY = 'kraoke_dml_singer_name';
const MY_TURNS_STORAGE_KEY = 'kraoke_dml_my_turns';

const KaraokeShell: React.FC = () => {
  const {
    settings,
    settingsReady,
    songs,
    queue,
    blockSummaries,
    nextAvailableBlock,
    allBlocksFull,
    connectionError,
    isCatalogEmptyInDb,
    access,
  } = useKaraoke();

  const [view, setView] = useState<MainView>('catalog');
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [lyricsTarget, setLyricsTarget] = useState<LyricsTarget | null>(null);
  const [logoError, setLogoError] = useState(false);

  const [singerName, setSingerName] = useState<string>(() => {
    try {
      return localStorage.getItem(SINGER_NAME_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [myTurnIds, setMyTurnIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(MY_TURNS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    setLogoError(false);
  }, [settings.logoUrl]);

  const handleSingerNameChange = (next: string) => {
    setSingerName(next);
    try {
      localStorage.setItem(SINGER_NAME_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota issues
    }
  };

  const handleReservedSuccess = (queueId: string) => {
    setMyTurnIds((prev) => {
      const updated = [queueId, ...prev].slice(0, 20);
      try {
        localStorage.setItem(MY_TURNS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore
      }
      return updated;
    });
  };

  const activeQueueCount = useMemo(
    () => queue.filter((q) => q.status === 'waiting' || q.status === 'singing').length,
    [queue]
  );

  const waitingCount = useMemo(
    () => queue.filter((q) => q.status === 'waiting').length,
    [queue]
  );

  const overlay = Math.min(0.95, Math.max(0.45, settings.overlayOpacity || 0.82));

  // On a brand-new device with empty localStorage, avoid flashing default branding for ~300ms while Firestore loads settings
  if (!settingsReady) {
    return (
      <div className="min-h-screen bg-[#0A0A0C] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-white/15 border-t-white/70 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen relative text-[#F5F5F2] flex flex-col">
      {/* Configurable Full-Viewport Background Image with Measured Contrast Scrim */}
      <div className="fixed inset-0 z-0 pointer-events-none bg-stage">
        {settings.backgroundUrl && (
          <img
            src={settings.backgroundUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(180deg, rgba(var(--theme-bg-rgb),${Math.max(
              0.5,
              overlay - 0.08
            )}) 0%, rgba(var(--theme-bg-rgb),${overlay}) 42%, rgba(var(--theme-bg-rgb),0.96) 100%)`,
          }}
        />
      </div>

      {/* Top Navigation Bar — Desktop 3-Zone Contract + Mobile Integrated Top Tabs (avoids bottom overlays like Netlify badges) */}
      <header className="sticky top-0 z-30 bg-stage/90 backdrop-blur-md border-b border-white/8">
        <div className="max-w-6xl mx-auto h-[52px] sm:h-16 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setView('catalog')}
            className="font-display text-2xl font-extrabold tracking-wide text-white hover:text-accent transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {settings.appName}
          </button>

          {/* Zone 2: Clean Single-Line Nav Links (Desktop) */}
          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium"
            aria-label="Navegación principal"
          >
            <button
              type="button"
              onClick={() => setView('catalog')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                view === 'catalog'
                  ? 'text-accent border-accent'
                  : 'text-[#A3A3A0] border-transparent hover:text-white'
              }`}
            >
              Catálogo
            </button>
            <button
              type="button"
              onClick={() => setView('queue')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                view === 'queue'
                  ? 'text-accent border-accent'
                  : 'text-[#A3A3A0] border-transparent hover:text-white'
              }`}
            >
              Lista de espera ({activeQueueCount})
            </button>
            <button
              type="button"
              onClick={() => setView('admin')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                view === 'admin'
                  ? 'text-accent border-accent'
                  : 'text-[#A3A3A0] border-transparent hover:text-white'
              }`}
            >
              {access.isAuthorizedStaff ? 'Panel Admin' : 'Admin'}
            </button>
          </nav>

          {/* Zone 3: Single Primary Contextual Action */}
          <div className="shrink-0">
            {view === 'catalog' ? (
              <button
                type="button"
                onClick={() => setView('queue')}
                className="px-4 py-2 min-h-[38px] rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Ver cola ({activeQueueCount})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setView('catalog')}
                className="px-4 py-2 min-h-[38px] rounded-xl bg-accent hover:bg-accent-hover text-accent-ink text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Pedir canción
              </button>
            )}
          </div>
        </div>

        {/* Mobile Top Navigation Tabs (keeps Admin & all tabs 100% accessible above any bottom hosting badges) */}
        <nav
          className="md:hidden border-t border-white/8 bg-[#0D0D11]/95"
          aria-label="Navegación móvil"
        >
          <div className="grid grid-cols-3 h-[44px] items-stretch">
            <button
              type="button"
              onClick={() => setView('catalog')}
              className={`flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                view === 'catalog'
                  ? 'text-accent border-accent bg-white/[0.03]'
                  : 'text-[#A3A3A0] border-transparent hover:text-white'
              }`}
            >
              <ListMusic className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Catálogo</span>
            </button>

            <button
              type="button"
              onClick={() => setView('queue')}
              className={`flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                view === 'queue'
                  ? 'text-accent border-accent bg-white/[0.03]'
                  : 'text-[#A3A3A0] border-transparent hover:text-white'
              }`}
            >
              <Mic2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Cola ({activeQueueCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setView('admin')}
              className={`flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                view === 'admin'
                  ? 'text-accent border-accent bg-white/[0.03]'
                  : 'text-[#A3A3A0] border-transparent hover:text-white'
              }`}
            >
              <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Admin</span>
            </button>
          </div>
        </nav>
      </header>

      {/* Main Content (generous bottom space so scrolling clears any bottom-pinned hosting badge) */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-8 pb-20 md:pb-12 space-y-5 sm:space-y-7">
        {/* Brand Identity Hero Banner (Logo + Name + Subtitle) */}
        <section className="flex items-center gap-4 sm:gap-5">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-surface/90 border border-accent/40 overflow-hidden flex items-center justify-center shrink-0 shadow-lg">
            {settings.logoUrl && !logoError ? (
              <img
                src={settings.logoUrl}
                alt={`Logo de ${settings.appName}`}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-full h-full object-contain"
              />
            ) : (
              <Mic2 className="w-8 h-8 text-accent" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <h1
              className="font-display text-3xl sm:text-5xl font-extrabold tracking-wide text-white leading-none"
              style={{ textWrap: 'balance' }}
            >
              {settings.appName}
            </h1>
            {settings.subtitle && (
              <p className="text-sm sm:text-base font-medium text-accent truncate">
                {settings.subtitle}
              </p>
            )}
          </div>
        </section>

        {connectionError && (
          <div className="bg-red-500/12 border border-red-500/35 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-red-200">
            <span>{connectionError}</span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-semibold cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        {/* Active View Content — Renders Immediately Without Blocking Wall */}
        {view === 'catalog' && (
          <PublicCatalogView
            songs={songs}
            allBlocksFull={allBlocksFull}
            singerName={singerName}
            onSingerNameChange={handleSingerNameChange}
            onSelectSong={(song) => setSelectedSong(song)}
            onViewLyrics={(target) => setLyricsTarget(target)}
            onOpenQueue={() => setView('queue')}
            isCatalogEmptyInDb={isCatalogEmptyInDb}
            onOpenAdmin={() => setView('admin')}
          />
        )}

        {view === 'queue' && (
          <LiveQueueView
            queue={queue}
            blockSummaries={blockSummaries}
            nextAvailableBlock={nextAvailableBlock}
            allBlocksFull={allBlocksFull}
            myTurnIds={myTurnIds}
            onGoToCatalog={() => setView('catalog')}
            onViewLyrics={(target) => setLyricsTarget(target)}
          />
        )}

        {view === 'admin' && <AdminPanel />}
      </main>

      {/* Desktop Quiet Footer */}
      <footer className="hidden md:block relative z-10 border-t border-white/8 bg-stage/75">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between text-xs text-[#8C8C96]">
          <span>{settings.appName} · Turnero en tiempo real</span>
          <button
            type="button"
            onClick={() => setView('admin')}
            className="hover:text-accent transition-colors cursor-pointer"
          >
            Acceso Administrativo
          </button>
        </div>
      </footer>

      {/* Turn Confirmation Bottom Sheet / Modal */}
      <ConfirmTurnSheet
        song={selectedSong}
        singerName={singerName}
        onSingerNameChange={handleSingerNameChange}
        waitingCount={waitingCount}
        nextAvailableBlock={nextAvailableBlock}
        allBlocksFull={allBlocksFull}
        isCatalogEmptyInDb={isCatalogEmptyInDb}
        onClose={() => {
          const hadReserved = selectedSong && !songs.find((s) => s.id === selectedSong.id)?.isAvailable;
          setSelectedSong(null);
          if (hadReserved) {
            setView('queue');
          }
        }}
        onReservedSuccess={(queueId) => {
          handleReservedSuccess(queueId);
        }}
        onViewLyrics={(target) => setLyricsTarget(target)}
      />

      {/* Live On-Demand Lyrics Viewer Modal (zero DB storage, zero cost) */}
      <LyricsModal target={lyricsTarget} onClose={() => setLyricsTarget(null)} />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <KaraokeProvider>
        <KaraokeShell />
      </KaraokeProvider>
    </ErrorBoundary>
  );
}
