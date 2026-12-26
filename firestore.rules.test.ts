/**
 * Security Rules Verification Spec (run against Firestore emulator when installed).
 * Documents the 12 adversarial payloads expected to return PERMISSION_DENIED.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'unauthenticated-read', path: 'users/alice/customRoutes/r1', op: 'get', auth: null },
  { id: 2, name: 'cross-tenant-read', path: 'users/alice/customRoutes/r1', op: 'get', auth: { uid: 'bob', email_verified: true } },
  { id: 3, name: 'cross-tenant-list', path: 'users/alice/transcripts', op: 'list', auth: { uid: 'bob', email_verified: true } },
  { id: 4, name: 'unverified-email-write', path: 'users/alice/preferences/factors', op: 'set', auth: { uid: 'alice', email_verified: false } },
  { id: 5, name: 'identity-spoofing', path: 'users/alice/customRoutes/r2', op: 'create', auth: { uid: 'alice', email_verified: true }, payload: { userId: 'bob' } },
  { id: 6, name: 'shadow-ghost-field', path: 'users/alice/customRoutes/r3', op: 'create', auth: { uid: 'alice', email_verified: true }, payload: { isAdmin: true } },
  { id: 7, name: 'id-poisoning', path: `users/alice/customRoutes/${'a'.repeat(150)}`, op: 'create', auth: { uid: 'alice', email_verified: true } },
  { id: 8, name: 'value-poisoning', path: 'users/alice/preferences/factors', op: 'update', auth: { uid: 'alice', email_verified: true }, payload: { busOccupancy: -5 } },
  { id: 9, name: 'immutable-field-tamper', path: 'users/alice/customRoutes/r1', op: 'update', auth: { uid: 'alice', email_verified: true }, payload: { userId: 'alice', routeId: 'r_other' } },
  { id: 10, name: 'forged-timestamp', path: 'users/alice/transcripts/t1', op: 'create', auth: { uid: 'alice', email_verified: true }, payload: { createdAt: '2020-01-01T00:00:00Z' } },
  { id: 11, name: 'oversized-transcript', path: 'users/alice/transcripts/t2', op: 'create', auth: { uid: 'alice', email_verified: true }, payload: { text: 'x'.repeat(20000) } },
  { id: 12, name: 'arbitrary-pref-doc', path: 'users/alice/preferences/evil', op: 'create', auth: { uid: 'alice', email_verified: true } },
] as const;
