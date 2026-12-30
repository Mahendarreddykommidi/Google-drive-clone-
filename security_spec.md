# Security Specification — CloudDrive

## 1. Data Invariants
1. **Profile Isolation**: A user profile in `/profiles/{userId}` can only be read, created, updated, or deleted by the authenticated owner (`request.auth.uid == userId`).
2. **Ownership Integrity**: Every folder, file record, activity, notification, settings doc, and seed sentinel must have `ownerId`/`userId` strictly equal to `request.auth.uid` on creation and immutable on update.
3. **Strict Path & Payload Bounds**: Every document ID must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters. All strings, enums, and numeric sizes are explicitly validated and capped.
4. **No Binary Storage in Firestore**: Uploaded files live strictly inside server-side disk storage behind HMAC-signed short-lived URLs and authenticated Express endpoints; Firestore stores only validated metadata and `storagePath`.
5. **PII Isolation on Share Links**: `/shareLinks/{token}` contains zero email addresses or private profile fields; only non-PII file display metadata keyed by an unguessable token (`>= 8` chars) is resolvable when `isRevoked == false && accessMode == 'anyone'`.
6. **Scoped List Queries**: Every `allow list` rule enforces ownership or verified recipient email matching directly against `resource.data`, never delegating query filtering to the client.
7. **Verified Writes**: Standard write operations require `request.auth != null` and `request.auth.token.email_verified == true`.
8. **Immutable Fields**: `ownerId`, `userId`, `createdAt`, `storagePath` (on files), and `uid` (on profiles) cannot be mutated after creation.

## 2. Adversarial Payloads (Dirty Dozen)
1. **Cross-User File Creation**: Authenticated user A writes `/files/f1` with `ownerId: "user_b"` -> DENIED.
2. **Shadow Field Injection on File Update**: Owner updates `/files/f1` with an extra `isAdmin: true` ghost key -> DENIED.
3. **Profile PII Scraping**: Authenticated user A calls `get` or `list` on `/profiles/user_b` -> DENIED.
4. **Unverified Email Admin/Share Spoof**: Caller sets `email` matching recipient while `email_verified == false` -> DENIED.
5. **ID Poisoning**: Creating `/folders/` with a 1,500-char ID or invalid symbols (`../etc/passwd`) -> DENIED.
6. **Negative or Oversized File Size**: Creating `/files/f2` with `fileSize: -100` or `fileSize: 999999999999` -> DENIED.
7. **Unscoped Collection Listing**: Authenticated user runs `getDocs(collection(db, 'files'))` with no `ownerId` constraint -> DENIED.
8. **Owner Mutation on Update**: Owner attempts to transfer ownership by setting `ownerId: "user_c"` during update -> DENIED.
9. **Non-Owner File Deletion**: Shared viewer attempts to `delete` `/files/f1` -> DENIED.
10. **Forged Notification Read State**: User B attempts to mark User A's notification `isRead: true` -> DENIED.
11. **Invalid Permission Enum**: Creating `/fileShares/s1` with `permission: "superadmin"` -> DENIED.
12. **Revoked Share Link Access**: Unauthenticated visitor attempts to read `/shareLinks/{revokedToken}` where `isRevoked == true` -> DENIED.

## 3. Expected Enforcement
Every payload above is rejected by `firestore.rules` (and echoed by Zod validation on client and server). Run ESLint (`npx eslint DRAFT_firestore.rules`) and confirm zero errors before finalizing `firestore.rules`.
