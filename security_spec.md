# Security Specification — nyoni-play

## 1. Data Invariants
1. Every user profile document at `/users/{userId}` can only be read, created, or updated by its authenticated owner (`request.auth.uid == userId`) with a verified email address. Listing `/users` is strictly denied so no email PII can be enumerated.
2. Every saved track at `/users/{userId}/savedTracks/{trackId}` and every download entry at `/users/{userId}/downloads/{downloadId}` belongs strictly to the parent user (`userId == request.auth.uid` AND `ownerId == request.auth.uid`), and the parent `/users/{userId}` document must exist on creation.
3. All document IDs (`userId`, `trackId`, `downloadId`) and foreign-key UIDs must match `^[a-zA-Z0-9_\-]+$` and stay within 128 characters.
4. All string fields enforce explicit minimum and maximum lengths matching `firebase-blueprint.json`.
5. No shadow fields or undocumented keys are permitted (`hasAll` + `hasOnly` on create; `diff().affectedKeys().hasOnly(...)` on update).
6. Timestamps (`createdAt`, `updatedAt`) are enforced against server `request.time`; `createdAt`, `uid`, and `ownerId` are immutable after creation.
7. List queries on `savedTracks` and `downloads` enforce `resource.data.ownerId == request.auth.uid` directly in the rule.

## 2. The "Dirty Dozen" Malicious Payloads
1. **Unauthenticated Profile Read**: Read `/users/user_a` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Cross-User Profile PII Read**: User B reads `/users/user_a` -> `PERMISSION_DENIED`.
3. **User Collection Enumeration**: User A runs `list` on `/users` -> `PERMISSION_DENIED`.
4. **Unverified Email Spoof Write**: User A with `email_verified: false` creates `/users/user_a` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection on Profile Create**: User A creates `/users/user_a` including `{ isAdmin: true }` -> `PERMISSION_DENIED`.
6. **UID Spoofing on Profile Create**: User A creates `/users/user_a` with `{ uid: "user_b" }` -> `PERMISSION_DENIED`.
7. **Forged Timestamp on Create**: User A creates `/users/user_a` with client timestamp `createdAt: "2020-01-01T00:00:00Z"` -> `PERMISSION_DENIED`.
8. **Immutable Field Overwrite on Profile Update**: User A updates `/users/user_a` changing `uid` or `createdAt` -> `PERMISSION_DENIED`.
9. **ID Poisoning**: User A creates `/users/user_a/savedTracks/bad id$with!symbols` or 500-char ID -> `PERMISSION_DENIED`.
10. **Cross-User Saved Track Write**: User B creates `/users/user_a/savedTracks/trk_1` with `{ ownerId: "user_b" }` -> `PERMISSION_DENIED`.
11. **Value Poisoning on Saved Track**: User A creates `/users/user_a/savedTracks/trk_1` with a 10,000-character `title` -> `PERMISSION_DENIED`.
12. **Orphaned Download Entry**: User A creates `/users/user_a/downloads/dl_1` when `/users/user_a` does not exist -> `PERMISSION_DENIED`.
