# CampusWay Security Specification (Phase 0 TDD)

## 1. Data Invariants
- All user-owned documents live under `/users/{userId}` and require `request.auth != null`, `request.auth.uid == userId`, and `request.auth.token.email_verified == true`.
- Every single-document operation validates path IDs with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
- `userId` in every document body must equal `request.auth.uid` on create and remain immutable on update.
- `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
- No shadow/unexpected fields are allowed (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).
- Numeric emission/time/cost bounds prevent negative or absurd values (e.g., `distanceKm` in `[0.2, 80]`, `busOccupancy` in `[1, 150]`).
- All `allow list` queries evaluate `resource.data.userId == request.auth.uid` and `isOwner(userId)` — never delegating filtering to the client.
- `preferences/{prefId}` only allows `prefId == 'factors'`.
- `transcripts/{transcriptId}` is immutable once saved except owner deletion; transcripts are capped at 12,000 chars.
- No public/unauthenticated reads or writes anywhere; default catch-all denies everything.

## 2. Dirty Dozen Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read**: Anonymous client reads `/users/alice/customRoutes/r1`.
2. **Cross-tenant read**: Signed-in `bob` reads `/users/alice/customRoutes/r1`.
3. **Cross-tenant list**: Signed-in `bob` lists `/users/alice/transcripts`.
4. **Unverified email write**: Signed-in user with `email_verified: false` writes `/users/alice/preferences/factors`.
5. **Identity spoofing**: `alice` creates `/users/alice/customRoutes/r2` with `{ userId: "bob", ... }`.
6. **Shadow / ghost field**: `alice` creates `/users/alice/customRoutes/r3` with extra `{ isAdmin: true }`.
7. **ID poisoning**: `alice` creates `/users/alice/customRoutes/<1500 char id>`.
8. **Type / value poisoning**: `alice` updates `/users/alice/preferences/factors` with `{ busOccupancy: -5 }` or `{ busFleetPreset: "nuclear" }`.
9. **Immutable field tampering**: `alice` updates `/users/alice/customRoutes/r1` changing `createdAt` or `userId`.
10. **Forged client timestamp**: `alice` creates `/users/alice/transcripts/t1` with `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
11. **Oversized payload**: `alice` creates `/users/alice/transcripts/t2` with `text` of 20,000 characters.
12. **Arbitrary preference doc ID**: `alice` writes `/users/alice/preferences/arbitrary` instead of `factors`.
