import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { DEFAULT_APP_SETTINGS, INITIAL_SONGS_CATALOG, type SeedSongInput } from '../data/initialCatalog';
import type { AppSettings, ModeratorPermissions, QueueEntry, Song } from '../types/karaoke';
import { encodeEmailKey, generateSafeId, normalizeText } from '../utils/text';
import { normalizeHex, writeCachedSettings } from '../utils/colorPalette';

export interface ReservationResult {
  queueId: string;
  blockNumber: number;
  slotNumber: number;
  songsPerBlock: number;
}

/**
 * Atomically reserves an available song, assigns it to the first enabled karaoke block
 * with remaining capacity, and creates a queue turn entry.
 * Works for unauthenticated public guests without login.
 */
export async function reserveSongTurn(
  song: Song,
  singerName: string,
  preferredBlockNumber?: number
): Promise<ReservationResult> {
  const cleanName = singerName.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Por favor escribe tu nombre (mínimo 2 caracteres).');
  }

  const queueId = generateSafeId('turn');
  const songRef = doc(db, 'songs', song.id);
  const queueRef = doc(db, 'queue', queueId);
  const settingsRef = doc(db, 'settings', 'app');

  try {
    return await runTransaction(db, async (tx) => {
      const [settingsSnap, songSnap] = await Promise.all([
        tx.get(settingsRef),
        tx.get(songRef),
      ]);

      if (!songSnap.exists()) {
        throw new Error('La canción ya no está disponible en el catálogo.');
      }
      const current = songSnap.data() as Omit<Song, 'id'>;
      if (!current.isAvailable) {
        throw new Error('Esta canción acaba de ser reservada por otro cantante.');
      }

      const rawSettings = settingsSnap.exists() ? settingsSnap.data() : {};
      const songsPerBlock =
        typeof rawSettings.songsPerBlock === 'number' && rawSettings.songsPerBlock >= 1
          ? Math.min(50, Math.floor(rawSettings.songsPerBlock))
          : DEFAULT_APP_SETTINGS.songsPerBlock;
      const enabledBlocks =
        typeof rawSettings.enabledBlocks === 'number' && rawSettings.enabledBlocks >= 1
          ? Math.min(20, Math.floor(rawSettings.enabledBlocks))
          : DEFAULT_APP_SETTINGS.enabledBlocks;
      const sessionId =
        typeof rawSettings.sessionId === 'string' && rawSettings.sessionId.trim().length > 0
          ? rawSettings.sessionId.trim()
          : DEFAULT_APP_SETTINGS.sessionId;

      // Build candidate block search order (preferred first if valid, then 1..enabledBlocks)
      const order: number[] = [];
      if (
        preferredBlockNumber &&
        preferredBlockNumber >= 1 &&
        preferredBlockNumber <= enabledBlocks
      ) {
        order.push(preferredBlockNumber);
      }
      for (let b = 1; b <= enabledBlocks; b++) {
        if (!order.includes(b)) order.push(b);
      }

      let chosenBlock: number | null = null;
      let chosenUsed = 0;
      let chosenExists = false;
      let chosenCounterRef = doc(db, 'blockCounters', `${sessionId}_b1`);

      for (const b of order) {
        const cRef = doc(db, 'blockCounters', `${sessionId}_b${b}`);
        const cSnap = await tx.get(cRef);
        const used = cSnap.exists() ? Number(cSnap.data().usedSlots || 0) : 0;
        if (used < songsPerBlock) {
          chosenBlock = b;
          chosenUsed = used;
          chosenExists = cSnap.exists();
          chosenCounterRef = cRef;
          break;
        }
      }

      if (chosenBlock === null) {
        throw new Error(
          `Los ${enabledBlocks} ${
            enabledBlocks === 1 ? 'bloque habilitado está lleno' : 'bloques habilitados están llenos'
          } (${songsPerBlock} canciones por bloque). Espera a que el administrador habilite un nuevo bloque.`
        );
      }

      tx.set(queueRef, {
        songId: song.id,
        songTitle: current.title,
        songArtist: current.artist,
        songLanguage: current.language,
        songGenre: current.genre,
        singerName: cleanName,
        status: 'waiting',
        handledBy: '',
        blockNumber: chosenBlock,
        sessionId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(songRef, {
        isAvailable: false,
        currentQueueId: queueId,
        currentSingerName: cleanName,
        requestCount: (current.requestCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });

      if (chosenExists) {
        tx.update(chosenCounterRef, {
          usedSlots: chosenUsed + 1,
          lastQueueId: queueId,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(chosenCounterRef, {
          sessionId,
          blockNumber: chosenBlock,
          usedSlots: 1,
          lastQueueId: queueId,
          updatedAt: serverTimestamp(),
        });
      }

      return {
        queueId,
        blockNumber: chosenBlock,
        slotNumber: chosenUsed + 1,
        songsPerBlock,
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('acaba de ser reservada') ||
        error.message.includes('ya no está disponible') ||
        error.message.includes('bloques habilitados están llenos') ||
        error.message.includes('bloque habilitado está lleno'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `queue/${queueId}`);
  }
}

/**
 * Marks a waiting turn as currently singing on stage.
 */
export async function markTurnSinging(queueId: string, staffUid: string): Promise<void> {
  const path = `queue/${queueId}`;
  try {
    await updateDoc(doc(db, 'queue', queueId), {
      status: 'singing',
      handledBy: staffUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Atomically marks a queue entry as completed or cancelled, releases the song
 * back to available in real time, and frees the block slot if cancelled.
 */
export async function completeOrCancelTurn(
  entry: QueueEntry,
  nextStatus: 'completed' | 'cancelled',
  staffUid: string
): Promise<void> {
  const queueRef = doc(db, 'queue', entry.id);
  const songRef = doc(db, 'songs', entry.songId);
  const shouldDecrementBlock =
    nextStatus === 'cancelled' && Boolean(entry.sessionId) && Number(entry.blockNumber) >= 1;
  const counterRef = shouldDecrementBlock
    ? doc(db, 'blockCounters', `${entry.sessionId}_b${entry.blockNumber}`)
    : null;

  try {
    await runTransaction(db, async (tx) => {
      const songSnap = await tx.get(songRef);
      const counterSnap = counterRef ? await tx.get(counterRef) : null;

      tx.update(queueRef, {
        status: nextStatus,
        handledBy: staffUid,
        updatedAt: serverTimestamp(),
      });

      if (songSnap.exists()) {
        const songData = songSnap.data() as Omit<Song, 'id'>;
        const nextPerformed =
          nextStatus === 'completed'
            ? (songData.performedCount || 0) + 1
            : songData.performedCount || 0;

        tx.update(songRef, {
          isAvailable: true,
          currentQueueId: '',
          currentSingerName: '',
          performedCount: nextPerformed,
          updatedAt: serverTimestamp(),
        });
      }

      if (counterRef && counterSnap && counterSnap.exists()) {
        const currentUsed = Number(counterSnap.data().usedSlots || 0);
        if (currentUsed > 0) {
          tx.update(counterRef, {
            usedSlots: currentUsed - 1,
            lastQueueId: entry.id,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `queue/${entry.id}`);
  }
}

/**
 * Releases a locked song directly from the catalog manager (and cancels any linked active queue entry).
 */
export async function forceReleaseSong(song: Song, staffUid: string): Promise<void> {
  const songRef = doc(db, 'songs', song.id);
  try {
    await runTransaction(db, async (tx) => {
      let queueRefToCancel = null;
      let counterRefToDec = null;
      let currentUsed = 0;

      if (song.currentQueueId) {
        const qRef = doc(db, 'queue', song.currentQueueId);
        const qSnap = await tx.get(qRef);
        if (qSnap.exists()) {
          const qData = qSnap.data() as Partial<QueueEntry>;
          if (qData.status === 'waiting' || qData.status === 'singing') {
            queueRefToCancel = qRef;
            if (qData.sessionId && qData.blockNumber && qData.blockNumber >= 1) {
              const cRef = doc(db, 'blockCounters', `${qData.sessionId}_b${qData.blockNumber}`);
              const cSnap = await tx.get(cRef);
              if (cSnap.exists()) {
                currentUsed = Number(cSnap.data().usedSlots || 0);
                if (currentUsed > 0) counterRefToDec = cRef;
              }
            }
          }
        }
      }

      if (queueRefToCancel) {
        tx.update(queueRefToCancel, {
          status: 'cancelled',
          handledBy: staffUid,
          updatedAt: serverTimestamp(),
        });
      }

      if (counterRefToDec && song.currentQueueId) {
        tx.update(counterRefToDec, {
          usedSlots: currentUsed - 1,
          lastQueueId: song.currentQueueId,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(songRef, {
        isAvailable: true,
        currentQueueId: '',
        currentSingerName: '',
        performedCount: song.performedCount || 0,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `songs/${song.id}`);
  }
}

/**
 * Seeds the initial 86 K-RAOKE DML songs (skipping existing ones) and default app branding.
 */
export async function seedInitialCatalogAndSettings(
  staffUid: string,
  options?: { onlyIfEmpty?: boolean }
): Promise<{ addedSongs: number; initializedSettings: boolean }> {
  let addedSongs = 0;
  let initializedSettings = false;

  try {
    const settingsRef = doc(db, 'settings', 'app');
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      await setDoc(settingsRef, {
        ...DEFAULT_APP_SETTINGS,
        updatedAt: serverTimestamp(),
        updatedBy: staffUid,
      });
      initializedSettings = true;
    }

    const existingSnap = await getDocs(collection(db, 'songs'));
    if (options?.onlyIfEmpty && !existingSnap.empty) {
      return { addedSongs: 0, initializedSettings };
    }

    const existingFingerprints = new Set<string>();
    const existingIds = new Set<string>();
    existingSnap.forEach((docSnap) => {
      existingIds.add(docSnap.id);
      const data = docSnap.data();
      existingFingerprints.add(`${normalizeText(String(data.title || ''))}::${normalizeText(String(data.artist || ''))}`);
    });

    const missingSongs = INITIAL_SONGS_CATALOG.filter((item) => {
      const fp = `${normalizeText(item.title)}::${normalizeText(item.artist)}`;
      return !existingIds.has(item.id) && !existingFingerprints.has(fp);
    });

    const batchSize = 350;
    for (let i = 0; i < missingSongs.length; i += batchSize) {
      const chunk = missingSongs.slice(i, i + batchSize);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const ref = doc(db, 'songs', item.id);
        batch.set(ref, {
          title: item.title.trim().slice(0, 140),
          artist: item.artist.trim().slice(0, 120),
          language: item.language.trim().slice(0, 40),
          genre: item.genre.trim().slice(0, 50),
          isAvailable: true,
          currentQueueId: '',
          currentSingerName: '',
          requestCount: 0,
          performedCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        addedSongs++;
      }
      await batch.commit();
    }

    return { addedSongs, initializedSettings };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'songs');
  }
}

export async function addSongToCatalog(input: Omit<SeedSongInput, 'id'>): Promise<string> {
  const songId = generateSafeId('song');
  try {
    await setDoc(doc(db, 'songs', songId), {
      title: input.title.trim().toUpperCase().slice(0, 140),
      artist: input.artist.trim().toUpperCase().slice(0, 120),
      language: input.language.trim().slice(0, 40),
      genre: input.genre.trim().slice(0, 50),
      isAvailable: true,
      currentQueueId: '',
      currentSingerName: '',
      requestCount: 0,
      performedCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return songId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `songs/${songId}`);
  }
}

export async function updateSongMetadata(
  song: Song,
  updates: { title: string; artist: string; language: string; genre: string }
): Promise<void> {
  const path = `songs/${song.id}`;
  try {
    await updateDoc(doc(db, 'songs', song.id), {
      title: updates.title.trim().toUpperCase().slice(0, 140),
      artist: updates.artist.trim().toUpperCase().slice(0, 120),
      language: updates.language.trim().slice(0, 40),
      genre: updates.genre.trim().slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSongFromCatalog(songId: string): Promise<void> {
  const path = `songs/${songId}`;
  try {
    await deleteDoc(doc(db, 'songs', songId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importSongsBulk(
  rows: Omit<SeedSongInput, 'id'>[],
  existingSongs: Song[]
): Promise<{ added: number; skipped: number }> {
  const fingerprints = new Set(
    existingSongs.map((s) => `${normalizeText(s.title)}::${normalizeText(s.artist)}`)
  );

  const toAdd: Omit<SeedSongInput, 'id'>[] = [];
  let skipped = 0;

  for (const row of rows) {
    const fp = `${normalizeText(row.title)}::${normalizeText(row.artist)}`;
    if (fingerprints.has(fp)) {
      skipped++;
      continue;
    }
    fingerprints.add(fp);
    toAdd.push(row);
  }

  try {
    const batchSize = 350;
    for (let i = 0; i < toAdd.length; i += batchSize) {
      const chunk = toAdd.slice(i, i + batchSize);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const songId = generateSafeId('csv');
        batch.set(doc(db, 'songs', songId), {
          title: item.title.trim().toUpperCase().slice(0, 140),
          artist: item.artist.trim().toUpperCase().slice(0, 120),
          language: item.language.trim().slice(0, 40),
          genre: item.genre.trim().slice(0, 50),
          isAvailable: true,
          currentQueueId: '',
          currentSingerName: '',
          requestCount: 0,
          performedCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return { added: toAdd.length, skipped };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'songs');
  }
}

/**
 * Deletes every song in the Firestore /songs collection in safe batches of 350.
 */
export async function clearAllSongs(): Promise<number> {
  try {
    const snap = await getDocs(collection(db, 'songs'));
    if (snap.empty) return 0;

    const docs = snap.docs;
    const batchSize = 350;
    for (let i = 0; i < docs.length; i += batchSize) {
      const chunk = docs.slice(i, i + batchSize);
      const batch = writeBatch(db);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }
    return docs.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'songs');
  }
}

/**
 * Clears all existing songs and writes a fresh catalog from CSV or Markdown rows.
 */
export async function replaceSongsCatalog(
  rows: Omit<SeedSongInput, 'id'>[]
): Promise<{ deleted: number; added: number; skipped: number }> {
  const deleted = await clearAllSongs();
  const { added, skipped } = await importSongsBulk(rows, []);
  return { deleted, added, skipped };
}

export async function saveAppSettings(
  settings: Omit<AppSettings, 'updatedAt' | 'updatedBy'>,
  staffUid: string
): Promise<void> {
  const path = 'settings/app';
  const clampedOpacity = Math.min(0.95, Math.max(0.4, Number(settings.overlayOpacity) || 0.82));
  const clampedSongsPerBlock = Math.min(
    50,
    Math.max(1, Math.floor(Number(settings.songsPerBlock) || DEFAULT_APP_SETTINGS.songsPerBlock))
  );
  const clampedEnabledBlocks = Math.min(
    20,
    Math.max(1, Math.floor(Number(settings.enabledBlocks) || DEFAULT_APP_SETTINGS.enabledBlocks))
  );
  const safeSessionId =
    (settings.sessionId || DEFAULT_APP_SETTINGS.sessionId)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64) || DEFAULT_APP_SETTINGS.sessionId;

  const safeAccent = normalizeHex(settings.themeAccent, DEFAULT_APP_SETTINGS.themeAccent);
  const safeBg = normalizeHex(settings.themeBg, DEFAULT_APP_SETTINGS.themeBg);
  const safeSurface = normalizeHex(settings.themeSurface, DEFAULT_APP_SETTINGS.themeSurface);

  const sanitized = {
    appName: settings.appName.trim().slice(0, 60) || DEFAULT_APP_SETTINGS.appName,
    subtitle: settings.subtitle.trim().slice(0, 100),
    logoUrl: settings.logoUrl.trim().slice(0, 280000),
    backgroundUrl: settings.backgroundUrl.trim().slice(0, 350000),
    overlayOpacity: clampedOpacity,
    songsPerBlock: clampedSongsPerBlock,
    enabledBlocks: clampedEnabledBlocks,
    sessionId: safeSessionId,
    themeAccent: safeAccent,
    themeBg: safeBg,
    themeSurface: safeSurface,
  };

  try {
    await setDoc(doc(db, 'settings', 'app'), {
      ...sanitized,
      updatedAt: serverTimestamp(),
      updatedBy: staffUid,
    });
    writeCachedSettings(sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Updates only the block quota configuration (or starts a new night session).
 * Permitted for both Branding admins and Queue moderators.
 */
export async function updateBlockSettings(
  updates: { songsPerBlock: number; enabledBlocks: number; sessionId?: string },
  staffUid: string
): Promise<void> {
  const path = 'settings/app';
  const ref = doc(db, 'settings', 'app');
  const clampedSongsPerBlock = Math.min(
    50,
    Math.max(1, Math.floor(Number(updates.songsPerBlock) || DEFAULT_APP_SETTINGS.songsPerBlock))
  );
  const clampedEnabledBlocks = Math.min(
    20,
    Math.max(1, Math.floor(Number(updates.enabledBlocks) || DEFAULT_APP_SETTINGS.enabledBlocks))
  );

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await saveAppSettings(
        {
          ...DEFAULT_APP_SETTINGS,
          songsPerBlock: clampedSongsPerBlock,
          enabledBlocks: clampedEnabledBlocks,
          sessionId: updates.sessionId || DEFAULT_APP_SETTINGS.sessionId,
        },
        staffUid
      );
      return;
    }

    const existing = snap.data();
    const nextSessionId =
      (updates.sessionId || existing.sessionId || DEFAULT_APP_SETTINGS.sessionId)
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 64) || DEFAULT_APP_SETTINGS.sessionId;

    await updateDoc(ref, {
      songsPerBlock: clampedSongsPerBlock,
      enabledBlocks: clampedEnabledBlocks,
      sessionId: nextSessionId,
      updatedAt: serverTimestamp(),
      updatedBy: staffUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertModerator(
  input: {
    email: string;
    displayName: string;
    role: 'moderator' | 'admin';
    active: boolean;
    permissions: ModeratorPermissions;
  },
  superAdminUid: string
): Promise<void> {
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 120);
  const key = encodeEmailKey(cleanEmail);
  const ref = doc(db, 'moderators', key);
  const path = `moderators/${key}`;

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName: input.displayName.trim().slice(0, 80) || cleanEmail.split('@')[0],
        role: input.role,
        active: input.active,
        permissions: {
          manageQueue: Boolean(input.permissions.manageQueue),
          manageSongs: Boolean(input.permissions.manageSongs),
          manageBranding: Boolean(input.permissions.manageBranding),
          viewStats: Boolean(input.permissions.viewStats),
        },
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email: cleanEmail,
        displayName: input.displayName.trim().slice(0, 80) || cleanEmail.split('@')[0],
        role: input.role,
        active: input.active,
        permissions: {
          manageQueue: Boolean(input.permissions.manageQueue),
          manageSongs: Boolean(input.permissions.manageSongs),
          manageBranding: Boolean(input.permissions.manageBranding),
          viewStats: Boolean(input.permissions.viewStats),
        },
        addedBy: superAdminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteModerator(emailKey: string): Promise<void> {
  const path = `moderators/${emailKey}`;
  try {
    await deleteDoc(doc(db, 'moderators', emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteQueueHistoryEntry(queueId: string): Promise<void> {
  const path = `queue/${queueId}`;
  try {
    await deleteDoc(doc(db, 'queue', queueId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordStaffLogin(user: User): Promise<void> {
  if (!user.email) return;
  const path = `staffProfiles/${user.uid}`;
  const ref = doc(db, 'staffProfiles', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName: (user.displayName || '').slice(0, 80),
        photoUrl: (user.photoURL || '').slice(0, 500),
        lastLoginAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email.toLowerCase().slice(0, 120),
        displayName: (user.displayName || '').slice(0, 80),
        photoUrl: (user.photoURL || '').slice(0, 500),
        lastLoginAt: serverTimestamp(),
      });
    }
  } catch (error) {
    // Only authorized staff can write staffProfiles; ignore expected permission error for unauthorized visitors
    console.warn('Staff profile sync skipped:', error instanceof Error ? error.message : error);
  }
}
