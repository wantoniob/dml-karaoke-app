import type { Timestamp } from 'firebase/firestore';

export interface AppSettings {
  appName: string;
  subtitle: string;
  logoUrl: string;
  backgroundUrl: string;
  overlayOpacity: number;
  songsPerBlock: number;
  enabledBlocks: number;
  sessionId: string;
  themeAccent: string;
  themeBg: string;
  themeSurface: string;
  updatedAt?: Timestamp | null;
  updatedBy?: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  language: string;
  genre: string;
  isAvailable: boolean;
  currentQueueId: string;
  currentSingerName: string;
  requestCount: number;
  performedCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type QueueStatus = 'waiting' | 'singing' | 'completed' | 'cancelled';

export interface QueueEntry {
  id: string;
  songId: string;
  songTitle: string;
  songArtist: string;
  songLanguage: string;
  songGenre: string;
  singerName: string;
  status: QueueStatus;
  handledBy: string;
  blockNumber: number;
  sessionId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BlockCounter {
  id: string;
  sessionId: string;
  blockNumber: number;
  usedSlots: number;
  lastQueueId: string;
  updatedAt?: Timestamp | null;
}

export interface BlockSummary {
  blockNumber: number;
  usedSlots: number;
  maxSlots: number;
  remainingSlots: number;
  isFull: boolean;
}

export interface ModeratorPermissions {
  manageQueue: boolean;
  manageSongs: boolean;
  manageBranding: boolean;
  viewStats: boolean;
}

export interface Moderator {
  id: string;
  email: string;
  displayName: string;
  role: 'moderator' | 'admin';
  active: boolean;
  permissions: ModeratorPermissions;
  addedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StaffProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  lastLoginAt?: Timestamp | null;
}

export interface EffectiveStaffAccess {
  isSignedIn: boolean;
  isSuperAdmin: boolean;
  isAuthorizedStaff: boolean;
  roleLabel: string;
  permissions: ModeratorPermissions & { manageUsers: boolean };
}
