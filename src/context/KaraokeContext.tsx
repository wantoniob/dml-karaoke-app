import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType, SUPER_ADMIN_EMAIL } from '../firebase';
import { DEFAULT_APP_SETTINGS, INITIAL_SONGS_CATALOG } from '../data/initialCatalog';
import type {
  AppSettings,
  EffectiveStaffAccess,
  Moderator,
  QueueEntry,
  Song,
  StaffProfile,
} from '../types/karaoke';
import { compareAlphabetical, encodeEmailKey } from '../utils/text';
import { recordStaffLogin, seedInitialCatalogAndSettings } from '../services/karaokeService';

interface KaraokeContextValue {
  settings: AppSettings;
  songs: Song[];
  queue: QueueEntry[];
  moderators: Moderator[];
  staffProfiles: StaffProfile[];
  user: User | null;
  authReady: boolean;
  dataLoading: boolean;
  isCatalogEmptyInDb: boolean;
  isSeeding: boolean;
  access: EffectiveStaffAccess;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  seedCatalogNow: () => Promise<{ addedSongs: number; initializedSettings: boolean }>;
}

const KaraokeContext = createContext<KaraokeContextValue | null>(null);

export const KaraokeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [dbSongs, setDbSongs] = useState<Song[]>([]);
  const [songsLoaded, setSongsLoaded] = useState(false);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [queueLoaded, setQueueLoaded] = useState(false);

  const [myModeratorDoc, setMyModeratorDoc] = useState<Moderator | null>(null);
  const [moderators, setModerators] = useState<Moderator[]>([]);
  const [staffProfiles, setStaffProfiles] = useState<StaffProfile[]>([]);
  const [isSeeding, setIsSeeding] = useState(false);
  const autoSeedAttemptedRef = useRef(false);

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
          const data = snap.data() as AppSettings;
          setSettings({
            appName: data.appName || DEFAULT_APP_SETTINGS.appName,
            subtitle: data.subtitle ?? DEFAULT_APP_SETTINGS.subtitle,
            logoUrl: data.logoUrl || DEFAULT_APP_SETTINGS.logoUrl,
            backgroundUrl: data.backgroundUrl || DEFAULT_APP_SETTINGS.backgroundUrl,
            overlayOpacity:
              typeof data.overlayOpacity === 'number'
                ? data.overlayOpacity
                : DEFAULT_APP_SETTINGS.overlayOpacity,
            updatedAt: data.updatedAt ?? null,
            updatedBy: data.updatedBy,
          });
        } else {
          setSettings(DEFAULT_APP_SETTINGS);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/app');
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
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'songs');
      }
    );
    return () => unsub();
  }, []);

  // 4. Public Live Queue listener
  useEffect(() => {
    const q = query(collection(db, 'queue'), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(
      q,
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
            createdAt: data.createdAt ?? null,
            updatedAt: data.updatedAt ?? null,
          };
        });
        setQueue(list);
        setQueueLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'queue');
      }
    );
    return () => unsub();
  }, []);

  // 5. Current user's moderator document listener (only when signed in & verified)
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

  // 6. Super Admin exclusive listeners (moderators & staffProfiles)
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
        handleFirestoreError(error, OperationType.LIST, 'moderators');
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
        handleFirestoreError(error, OperationType.LIST, 'staffProfiles');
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

  // Keep document title synchronized with custom appName
  useEffect(() => {
    document.title = `${settings.appName} — Turnero de Karaoke en Vivo`;
  }, [settings.appName]);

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

  // Provide preview songs while Firestore is completely unseeded before first Super Admin sign-in
  const isCatalogEmptyInDb = songsLoaded && dbSongs.length === 0;
  const songs: Song[] = useMemo(() => {
    if (dbSongs.length > 0) return dbSongs;
    if (!songsLoaded) return [];
    // Sorted preview of the 86 DML songs before first Super Admin activation
    return [...INITIAL_SONGS_CATALOG]
      .sort((a, b) => compareAlphabetical(a.title, b.title))
      .map((item) => ({
        ...item,
        isAvailable: true,
        currentQueueId: '',
        currentSingerName: '',
        requestCount: 0,
        performedCount: 0,
      }));
  }, [dbSongs, songsLoaded]);

  const value: KaraokeContextValue = {
    settings,
    songs,
    queue,
    moderators,
    staffProfiles,
    user,
    authReady,
    dataLoading: !songsLoaded || !queueLoaded,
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
