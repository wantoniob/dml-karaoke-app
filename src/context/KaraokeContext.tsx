import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType, SUPER_ADMIN_EMAIL } from '../firebase';
import { DEFAULT_APP_SETTINGS, INITIAL_SONGS_CATALOG } from '../data/initialCatalog';
import type {
  AppSettings,
  BlockCounter,
  BlockSummary,
  EffectiveStaffAccess,
  Moderator,
  QueueEntry,
  Song,
  StaffProfile,
} from '../types/karaoke';
import { compareAlphabetical, encodeEmailKey } from '../utils/text';
import {
  applyThemeToDocument,
  normalizeHex,
  readCachedSettings,
  writeCachedSettings,
} from '../utils/colorPalette';
import { recordStaffLogin, seedInitialCatalogAndSettings } from '../services/karaokeService';

interface KaraokeContextValue {
  settings: AppSettings;
  settingsReady: boolean;
  songs: Song[];
  dbSongCount: number;
  queue: QueueEntry[];
  blockSummaries: BlockSummary[];
  nextAvailableBlock: BlockSummary | null;
  allBlocksFull: boolean;
  moderators: Moderator[];
  staffProfiles: StaffProfile[];
  user: User | null;
  authReady: boolean;
  songsLoaded: boolean;
  connectionError: string | null;
  isCatalogEmptyInDb: boolean;
  isSeeding: boolean;
  access: EffectiveStaffAccess;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  seedCatalogNow: () => Promise<{ addedSongs: number; initializedSettings: boolean }>;
}

const KaraokeContext = createContext<KaraokeContextValue | null>(null);

function logSnapshotError(error: unknown, op: OperationType, path: string): string {
  try {
    handleFirestoreError(error, op, path);
  } catch (wrapped) {
    return wrapped instanceof Error ? wrapped.message : String(error);
  }
  return String(error);
}

export const KaraokeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const initialCacheRef = useRef(readCachedSettings());
  const [settings, setSettings] = useState<AppSettings>(() => {
    const cached = initialCacheRef.current;
    if (!cached) return DEFAULT_APP_SETTINGS;
    return {
      appName: cached.appName || DEFAULT_APP_SETTINGS.appName,
      subtitle: cached.subtitle ?? DEFAULT_APP_SETTINGS.subtitle,
      logoUrl: cached.logoUrl || DEFAULT_APP_SETTINGS.logoUrl,
      backgroundUrl: cached.backgroundUrl || DEFAULT_APP_SETTINGS.backgroundUrl,
      overlayOpacity: cached.overlayOpacity,
      songsPerBlock: cached.songsPerBlock,
      enabledBlocks: cached.enabledBlocks,
      sessionId: cached.sessionId,
      themeAccent: cached.themeAccent,
      themeBg: cached.themeBg,
      themeSurface: cached.themeSurface,
    };
  });
  // Immediately ready on any refresh/return visit; only briefly waits on a brand-new empty browser
  const [settingsReady, setSettingsReady] = useState<boolean>(() => Boolean(initialCacheRef.current));
  const [dbSongs, setDbSongs] = useState<Song[]>([]);
  const [songsLoaded, setSongsLoaded] = useState(false);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [blockCounters, setBlockCounters] = useState<BlockCounter[]>([]);

  const [myModeratorDoc, setMyModeratorDoc] = useState<Moderator | null>(null);
  const [moderators, setModerators] = useState<Moderator[]>([]);
  const [staffProfiles, setStaffProfiles] = useState<StaffProfile[]>([]);
  const [isSeeding, setIsSeeding] = useState(false);
  const autoSeedAttemptedRef = useRef(false);

  // Safety timeout so brand-new offline devices never wait more than 900ms
  useEffect(() => {
    if (settingsReady) return;
    const timer = window.setTimeout(() => setSettingsReady(true), 900);
    return () => window.clearTimeout(timer);
  }, [settingsReady]);

  // 1. Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
    });
    return () => unsub();
  }, []);

  const isSuperAdmin = Boolean(
    user?.email && user.emailVerified && user.email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()
  );

  // 2. Public App Settings listener
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'settings', 'app'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<AppSettings>;
          const resolved: AppSettings = {
            appName: data.appName || DEFAULT_APP_SETTINGS.appName,
            subtitle: data.subtitle ?? DEFAULT_APP_SETTINGS.subtitle,
            logoUrl: data.logoUrl || DEFAULT_APP_SETTINGS.logoUrl,
            backgroundUrl: data.backgroundUrl || DEFAULT_APP_SETTINGS.backgroundUrl,
            overlayOpacity:
              typeof data.overlayOpacity === 'number'
                ? data.overlayOpacity
                : DEFAULT_APP_SETTINGS.overlayOpacity,
            songsPerBlock:
              typeof data.songsPerBlock === 'number' && data.songsPerBlock >= 1
                ? Math.min(50, Math.floor(data.songsPerBlock))
                : DEFAULT_APP_SETTINGS.songsPerBlock,
            enabledBlocks:
              typeof data.enabledBlocks === 'number' && data.enabledBlocks >= 1
                ? Math.min(20, Math.floor(data.enabledBlocks))
                : DEFAULT_APP_SETTINGS.enabledBlocks,
            sessionId:
              typeof data.sessionId === 'string' && data.sessionId.trim().length > 0
                ? data.sessionId.trim()
                : DEFAULT_APP_SETTINGS.sessionId,
            themeAccent: normalizeHex(data.themeAccent, DEFAULT_APP_SETTINGS.themeAccent),
            themeBg: normalizeHex(data.themeBg, DEFAULT_APP_SETTINGS.themeBg),
            themeSurface: normalizeHex(data.themeSurface, DEFAULT_APP_SETTINGS.themeSurface),
            updatedAt: data.updatedAt ?? null,
            updatedBy: data.updatedBy,
          };
          setSettings(resolved);
          writeCachedSettings(resolved);
        } else {
          setSettings(DEFAULT_APP_SETTINGS);
        }
        setSettingsReady(true);
      },
      (error) => {
        logSnapshotError(error, OperationType.GET, 'settings/app');
        setSettingsReady(true);
      }
    );
    return () => unsub();
  }, []);

  // 3. Public Song Catalog listener
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'songs'),
      (snap) => {
        const list: Song[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || ''),
            artist: String(data.artist || ''),
            language: String(data.language || 'Español'),
            genre: String(data.genre || 'Rock en Español'),
            isAvailable: Boolean(data.isAvailable),
            currentQueueId: String(data.currentQueueId || ''),
            currentSingerName: String(data.currentSingerName || ''),
            requestCount: Number(data.requestCount || 0),
            performedCount: Number(data.performedCount || 0),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        list.sort((a, b) => compareAlphabetical(a.title, b.title));
        setDbSongs(list);
        setSongsLoaded(true);
        setConnectionError(null);
      },
      (error) => {
        logSnapshotError(error, OperationType.LIST, 'songs');
        setSongsLoaded(true);
        setConnectionError('No se pudo sincronizar el catálogo en vivo con Firestore.');
      }
    );
    return () => unsub();
  }, []);

  // 4. Public Live Queue listener (sorted client-side for zero index dependency)
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'queue'),
      (snap) => {
        const list: QueueEntry[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            songId: String(data.songId || ''),
            songTitle: String(data.songTitle || ''),
            songArtist: String(data.songArtist || ''),
            songLanguage: String(data.songLanguage || 'Español'),
            songGenre: String(data.songGenre || 'Rock en Español'),
            singerName: String(data.singerName || ''),
            status: (data.status as QueueEntry['status']) || 'waiting',
            handledBy: String(data.handledBy || ''),
            blockNumber: typeof data.blockNumber === 'number' ? data.blockNumber : 1,
            sessionId: String(data.sessionId || DEFAULT_APP_SETTINGS.sessionId),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        list.sort((a, b) => {
          const ta = a.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER;
          const tb = b.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER;
          return ta - tb;
        });
        setQueue(list);
      },
      (error) => {
        logSnapshotError(error, OperationType.LIST, 'queue');
      }
    );
    return () => unsub();
  }, []);

  // 5. Public Block Counters listener
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'blockCounters'),
      (snap) => {
        const list: BlockCounter[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            sessionId: String(data.sessionId || ''),
            blockNumber: Number(data.blockNumber || 1),
            usedSlots: Number(data.usedSlots || 0),
            lastQueueId: String(data.lastQueueId || ''),
            updatedAt: data.updatedAt ?? null,
          };
        });
        setBlockCounters(list);
      },
      (error) => {
        logSnapshotError(error, OperationType.LIST, 'blockCounters');
      }
    );
    return () => unsub();
  }, []);

  // Compute live block capacity summaries for the current session
  const { blockSummaries, nextAvailableBlock, allBlocksFull } = useMemo(() => {
    const counterByBlock = new Map<number, number>();
    for (const c of blockCounters) {
      if (c.sessionId === settings.sessionId) {
        counterByBlock.set(c.blockNumber, c.usedSlots);
      }
    }

    const summaries: BlockSummary[] = [];
    for (let b = 1; b <= settings.enabledBlocks; b++) {
      const usedSlots = counterByBlock.get(b) || 0;
      const maxSlots = settings.songsPerBlock;
      const remainingSlots = Math.max(0, maxSlots - usedSlots);
      summaries.push({
        blockNumber: b,
        usedSlots,
        maxSlots,
        remainingSlots,
        isFull: remainingSlots === 0,
      });
    }

    const nextOpen = summaries.find((s) => !s.isFull) || null;
    return {
      blockSummaries: summaries,
      nextAvailableBlock: nextOpen,
      allBlocksFull: nextOpen === null,
    };
  }, [blockCounters, settings.sessionId, settings.enabledBlocks, settings.songsPerBlock]);

  // 6. Current user's moderator document listener (only when signed in & verified)
  useEffect(() => {
    if (!authReady || !user?.email || !user.emailVerified || isSuperAdmin) {
      setMyModeratorDoc(null);
      return;
    }

    const emailKey = encodeEmailKey(user.email);
    const unsub = onSnapshot(
      doc(db, 'moderators', emailKey),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setMyModeratorDoc({
            id: snap.id,
            email: String(data.email || ''),
            displayName: String(data.displayName || ''),
            role: data.role === 'admin' ? 'admin' : 'moderator',
            active: Boolean(data.active),
            permissions: {
              manageQueue: Boolean(data.permissions?.manageQueue),
              manageSongs: Boolean(data.permissions?.manageSongs),
              manageBranding: Boolean(data.permissions?.manageBranding),
              viewStats: Boolean(data.permissions?.viewStats),
            },
            addedBy: String(data.addedBy || ''),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          });
        } else {
          setMyModeratorDoc(null);
        }
      },
      (error) => {
        console.warn('Moderator check skipped:', error.message);
        setMyModeratorDoc(null);
      }
    );
    return () => unsub();
  }, [authReady, user, isSuperAdmin]);

  // 7. Super Admin exclusive listeners (moderators & staffProfiles)
  useEffect(() => {
    if (!authReady || !isSuperAdmin) {
      setModerators([]);
      setStaffProfiles([]);
      return;
    }

    const unsubMods = onSnapshot(
      collection(db, 'moderators'),
      (snap) => {
        const list: Moderator[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            email: String(data.email || ''),
            displayName: String(data.displayName || ''),
            role: data.role === 'admin' ? 'admin' : 'moderator',
            active: Boolean(data.active),
            permissions: {
              manageQueue: Boolean(data.permissions?.manageQueue),
              manageSongs: Boolean(data.permissions?.manageSongs),
              manageBranding: Boolean(data.permissions?.manageBranding),
              viewStats: Boolean(data.permissions?.viewStats),
            },
            addedBy: String(data.addedBy || ''),
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        list.sort((a, b) => compareAlphabetical(a.displayName || a.email, b.displayName || b.email));
        setModerators(list);
      },
      (error) => {
        logSnapshotError(error, OperationType.LIST, 'moderators');
      }
    );

    const unsubProfiles = onSnapshot(
      collection(db, 'staffProfiles'),
      (snap) => {
        const list: StaffProfile[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            uid: d.id,
            email: String(data.email || ''),
            displayName: String(data.displayName || ''),
            photoUrl: String(data.photoUrl || ''),
            lastLoginAt: data.lastLoginAt ?? null,
          };
        });
        setStaffProfiles(list);
      },
      (error) => {
        logSnapshotError(error, OperationType.LIST, 'staffProfiles');
      }
    );

    return () => {
      unsubMods();
      unsubProfiles();
    };
  }, [authReady, isSuperAdmin]);

  // Effective RBAC permissions
  const access: EffectiveStaffAccess = useMemo(() => {
    if (!user) {
      return {
        isSignedIn: false,
        isSuperAdmin: false,
        isAuthorizedStaff: false,
        roleLabel: 'Invitado',
        permissions: {
          manageQueue: false,
          manageSongs: false,
          manageBranding: false,
          viewStats: false,
          manageUsers: false,
        },
      };
    }

    if (isSuperAdmin) {
      return {
        isSignedIn: true,
        isSuperAdmin: true,
        isAuthorizedStaff: true,
        roleLabel: 'Super Administrador',
        permissions: {
          manageQueue: true,
          manageSongs: true,
          manageBranding: true,
          viewStats: true,
          manageUsers: true,
        },
      };
    }

    if (myModeratorDoc && myModeratorDoc.active) {
      return {
        isSignedIn: true,
        isSuperAdmin: false,
        isAuthorizedStaff: true,
        roleLabel: myModeratorDoc.role === 'admin' ? 'Administrador' : 'Moderador',
        permissions: {
          ...myModeratorDoc.permissions,
          manageUsers: false,
        },
      };
    }

    return {
      isSignedIn: true,
      isSuperAdmin: false,
      isAuthorizedStaff: false,
      roleLabel: 'Sin acceso administrativo',
      permissions: {
        manageQueue: false,
        manageSongs: false,
        manageBranding: false,
        viewStats: false,
        manageUsers: false,
      },
    };
  }, [user, isSuperAdmin, myModeratorDoc]);

  // Sync staff profile on authorized login
  useEffect(() => {
    if (user && access.isAuthorizedStaff) {
      void recordStaffLogin(user);
    }
  }, [user, access.isAuthorizedStaff]);

  // Auto-seed initial 86 songs + branding once when Super Admin logs in and DB is empty
  const seedCatalogNow = useCallback(async () => {
    if (!user) {
      throw new Error('Debes iniciar sesión con Google para cargar el catálogo.');
    }
    setIsSeeding(true);
    try {
      return await seedInitialCatalogAndSettings(user.uid);
    } finally {
      setIsSeeding(false);
    }
  }, [user]);

  useEffect(() => {
    if (
      authReady &&
      songsLoaded &&
      user &&
      isSuperAdmin &&
      dbSongs.length === 0 &&
      !autoSeedAttemptedRef.current
    ) {
      autoSeedAttemptedRef.current = true;
      setIsSeeding(true);
      void seedInitialCatalogAndSettings(user.uid, { onlyIfEmpty: true })
        .catch((err) => console.error('Auto-seed error:', err))
        .finally(() => setIsSeeding(false));
    }
  }, [authReady, songsLoaded, user, isSuperAdmin, dbSongs.length]);

  // Keep document title & live CSS theme variables synchronized with AppSettings
  useEffect(() => {
    document.title = `${settings.appName} — Turnero de Karaoke en Vivo`;
  }, [settings.appName]);

  useEffect(() => {
    applyThemeToDocument({
      themeAccent: settings.themeAccent,
      themeBg: settings.themeBg,
      themeSurface: settings.themeSurface,
    });
  }, [settings.themeAccent, settings.themeBg, settings.themeSurface]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('Inicio de sesión cancelado.');
      } else if (msg.includes('unauthorized-domain')) {
        setAuthError(
          'Dominio no autorizado en Firebase Auth. Agrégalo en Firebase Console > Authentication > Settings > Authorized domains.'
        );
      } else {
        setAuthError('No se pudo iniciar sesión con Google. Inténtalo de nuevo.');
      }
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const isCatalogEmptyInDb = songsLoaded && dbSongs.length === 0;

  // Immediate alphabetical catalog display (shows DML catalog immediately while syncing or before first admin seed)
  const previewSongs: Song[] = useMemo(
    () =>
      [...INITIAL_SONGS_CATALOG]
        .sort((a, b) => compareAlphabetical(a.title, b.title))
        .map((item) => ({
          ...item,
          isAvailable: true,
          currentQueueId: '',
          currentSingerName: '',
          requestCount: 0,
          performedCount: 0,
        })),
    []
  );

  const songs: Song[] = useMemo(() => {
    if (dbSongs.length > 0) return dbSongs;
    return previewSongs;
  }, [dbSongs, previewSongs]);

  const value: KaraokeContextValue = {
    settings,
    settingsReady,
    songs,
    dbSongCount: dbSongs.length,
    queue,
    blockSummaries,
    nextAvailableBlock,
    allBlocksFull,
    moderators,
    staffProfiles,
    user,
    authReady,
    songsLoaded,
    connectionError,
    isCatalogEmptyInDb,
    isSeeding,
    access,
    authError,
    signInWithGoogle,
    signOutUser,
    seedCatalogNow,
  };

  return <KaraokeContext.Provider value={value}>{children}</KaraokeContext.Provider>;
};

export function useKaraoke() {
  const ctx = useContext(KaraokeContext);
  if (!ctx) throw new Error('useKaraoke must be used within KaraokeProvider');
  return ctx;
}
