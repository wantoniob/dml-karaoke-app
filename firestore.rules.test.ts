/**
 * Security Rules Specification Verification Suite (Dirty Dozen)
 * Documents the 12 adversarial payloads enforced by firestore.rules.
 */

export interface AdversarialPayloadCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid?: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_CASES: AdversarialPayloadCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Queue Create',
    collectionPath: '/queue/turn_001',
    operation: 'create',
    auth: null,
    payload: {
      songId: 'song_1',
      songTitle: 'AFUERA',
      songArtist: 'CAIFANES',
      songLanguage: 'Español',
      songGenre: 'Rock en Español',
      singerName: 'Carlos',
      status: 'waiting',
      handledBy: '',
      isVip: true,
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidQueueEntry -> data.keys().hasOnly(...)',
  },
  {
    id: 2,
    name: 'Double-Booking Reserved Song',
    collectionPath: '/queue/turn_002',
    operation: 'create',
    auth: null,
    payload: { songId: 'song_locked', singerName: 'Ana', status: 'waiting' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'get(/songs/$(songId)).data.isAvailable == true',
  },
  {
    id: 3,
    name: 'Orphan Queue Entry Without Atomic Song Lock',
    collectionPath: '/queue/turn_003',
    operation: 'create',
    auth: null,
    payload: { songId: 'song_1', singerName: 'Luis', status: 'waiting' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'getAfter(/songs/$(songId)).data.isAvailable == false',
  },
  {
    id: 4,
    name: 'Guest Unlocking Reserved Song',
    collectionPath: '/songs/song_1',
    operation: 'update',
    auth: null,
    payload: { isAvailable: true, currentQueueId: '', currentSingerName: '' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'Action 1 requires existing().isAvailable == true && incoming().isAvailable == false',
  },
  {
    id: 5,
    name: 'Unverified Email Spoofing Super Admin',
    collectionPath: '/moderators',
    operation: 'list',
    auth: { uid: 'spoof', email: 'witoba@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isVerifiedUser() -> request.auth.token.email_verified == true',
  },
  {
    id: 6,
    name: 'Moderator Privilege Escalation',
    collectionPath: '/moderators/evil_AT_gmail_DOT_com',
    operation: 'create',
    auth: { uid: 'mod1', email: 'mod@gmail.com', email_verified: true },
    payload: { email: 'evil@gmail.com', role: 'admin', active: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isSuperAdmin() required on /moderators write',
  },
  {
    id: 7,
    name: 'PII Scraping on Staff Profiles',
    collectionPath: '/staffProfiles/other_uid',
    operation: 'get',
    auth: { uid: 'mod1', email: 'mod@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'request.auth.uid == uid || isSuperAdmin()',
  },
  {
    id: 8,
    name: 'Document ID Poisoning',
    collectionPath: '/queue/../../../etc_passwd_invalid$$',
    operation: 'create',
    auth: null,
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(queueId)',
  },
  {
    id: 9,
    name: 'Backdated Client Timestamp Forgery',
    collectionPath: '/songs/song_999',
    operation: 'create',
    auth: { uid: 'admin', email: 'witoba@gmail.com', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 10,
    name: 'Terminal State Tampering on Completed Turn',
    collectionPath: '/queue/turn_done',
    operation: 'update',
    auth: { uid: 'mod1', email: 'mod@gmail.com', email_verified: true },
    payload: { status: 'waiting' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "existing().status in ['waiting', 'singing'] gate",
  },
  {
    id: 11,
    name: 'Value Poisoning on Branding Settings',
    collectionPath: '/settings/app',
    operation: 'update',
    auth: { uid: 'admin', email: 'witoba@gmail.com', email_verified: true },
    payload: { overlayOpacity: 99, appName: 'A'.repeat(200) },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidAppSettings -> overlayOpacity <= 0.95 && appName.size() <= 60',
  },
  {
    id: 12,
    name: 'Unauthorized Permission Bypass on Song Delete',
    collectionPath: '/songs/song_1',
    operation: 'delete',
    auth: { uid: 'mod_queue_only', email: 'dj@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "canManageSongs() -> hasModPermission('manageSongs')",
  },
];
