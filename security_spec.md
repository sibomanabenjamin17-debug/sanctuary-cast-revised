# SanctuaryCast Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default Deny**: Any unmatched path denies all reads and writes.
2. **Master Gate**: Every subcollection under `/users/{userId}/...` requires that `/users/{userId}` exists and `request.auth.uid == userId`.
3. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
4. **PII Isolation**: User `email` and `defaultObsUrl` live exclusively in `/users/{userId}/private/info` readable and writable only by the owner.
5. **Immutable Ownership & Creation Time**: `ownerId` and `createdAt` can never change after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Strict Schema & Bounds**: Every create checks `hasAll` + `hasOnly`, every update uses action-based `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity](incoming())`, every string checks `.size()`, and every array checks `.size() <= MAX`.
7. **Terminal State Locking**: Archived sermons (`status == 'archived'`) cannot have content modified while archived; dismissed social items (`status == 'dismissed'`) cannot be mutated (only deleted).
8. **Path Variable Hardening**: Single-doc operations validate IDs via `^[a-zA-Z0-9_\-]+$` and length `<= 128`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/alice/sermons/s1`.
2. **Unverified email write** (`email_verified: false`) creating `/users/alice`.
3. **Cross-tenant read** (`bob` reading `/users/alice/private/info`).
4. **Identity spoofing on create** (`alice` creating `/users/alice/sermons/s1` with `ownerId: "bob"`).
5. **Shadow / ghost field injection** (`alice` creating a sermon with extra `isAdmin: true`).
6. **Orphaned subcollection write** (`alice` creating a sermon when `/users/alice` does not exist).
7. **Immutable field mutation** (`alice` updating `createdAt` or `ownerId` on an existing sermon).
8. **Client-forged timestamp** (`alice` passing a past timestamp instead of `serverTimestamp()`).
9. **ID poisoning** (150-char document ID or ID containing spaces/dots).
10. **Oversized string DoW** (`notes` exceeding 12,000 chars or `message` exceeding 600 chars).
11. **Unbounded array** (`cues` array containing 81+ entries).
12. **Terminal state mutation** (editing `message` or `status` of a `dismissed` `SocialItem`).
