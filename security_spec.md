# Security Specification — K-RAOKE DML

## 1. Data Invariants
1. **Atomic Reservation Lock**: A public guest cannot create a `/queue/{queueId}` document unless the referenced `/songs/{songId}` exists, has `isAvailable == true` before the write, and is atomically updated in the same batch/transaction to `isAvailable == false` with `currentQueueId == queueId`.
2. **Atomic Song Release**: A queue turn cannot be transitioned to `completed` or `cancelled` without atomically releasing the corresponding song back to `isAvailable == true` (unless the song was deleted).
3. **No Guest Privilege Escalation**: Unauthenticated users can only read public catalog/queue/branding and atomically reserve an available song. Guests cannot release songs, edit song metadata, cancel turns, change branding, or access moderator/staff PII.
4. **Super Admin & Verified Google SSO**: Super Admin privileges are strictly verified via `request.auth.token.email_verified == true && request.auth.token.email.lower() == 'witoba@gmail.com'`. Moderators require `email_verified == true` and an active `/moderators/{emailKey}` record with specific boolean permissions.
5. **PII Isolation**: `/moderators` and `/staffProfiles` contain email addresses and are strictly restricted to the verified Super Admin or the matching verified owner.
6. **Terminal State Locking**: Queue entries with `status` in `['completed', 'cancelled']` are immutable for regular moderators; only Super Admin can override terminal states.
7. **Temporal & Volumetric Integrity**: All `createdAt`, `updatedAt`, and `lastLoginAt` fields must equal `request.time`. All strings and document IDs are strictly bounded in size and pattern.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Queue Create**: `{ ..., "isVip": true }` -> Must return `PERMISSION_DENIED` (`hasOnly` check).
2. **Double-Booking an Already Reserved Song**: Creating a `/queue/{id}` for a song where `isAvailable == false` -> Must return `PERMISSION_DENIED`.
3. **Orphan Queue Entry (Broken Atomicity)**: Creating a `/queue/{id}` without atomically setting `/songs/{songId}.isAvailable = false` -> Must return `PERMISSION_DENIED` (`getAfter` check).
4. **Guest Unlocking a Reserved Song**: Unauthenticated `update` on `/songs/{songId}` setting `isAvailable: true` -> Must return `PERMISSION_DENIED`.
5. **Email Spoofing Attack**: Signed-in user with `email: "witoba@gmail.com"` and `email_verified: false` attempting to list `/moderators` -> Must return `PERMISSION_DENIED`.
6. **Moderator Privilege Escalation**: Active moderator attempting to write to `/moderators/{otherKey}` -> Must return `PERMISSION_DENIED` (Super Admin only).
7. **PII Scraping on Staff Profiles**: Signed-in non-owner moderator reading `/staffProfiles/{anotherUid}` -> Must return `PERMISSION_DENIED`.
8. **ID Poisoning Attack**: Writing a document with a 200-char or symbol-injected ID (`../../../etc`) -> Must return `PERMISSION_DENIED` (`isValidId`).
9. **Client Timestamp Forgery**: Creating a song or queue item with a backdated `createdAt` instead of `request.time` -> Must return `PERMISSION_DENIED`.
10. **Terminal State Tampering**: Moderator updating a `completed` queue entry back to `waiting` -> Must return `PERMISSION_DENIED`.
11. **Value Poisoning on Branding Settings**: Updating `/settings/app` with `overlayOpacity: 5` or oversized `appName` (> 60 chars) -> Must return `PERMISSION_DENIED`.
12. **Unauthorized Permission Bypass**: Moderator with `permissions.manageSongs == false` trying to delete a song -> Must return `PERMISSION_DENIED`.
