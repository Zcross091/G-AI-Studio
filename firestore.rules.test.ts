/**
 * Firestore Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Maps directly to security_spec.md and firestore.rules for G AI Studio.
 */

export const DIRTY_DOZEN_TESTS = [
  { id: 1, name: 'Unauthenticated read denied', path: '/users/alice/templates/t1', auth: null, expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email create denied', path: '/users/alice/templates/t1', auth: { uid: 'alice', email_verified: false }, expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-tenant get denied', path: '/users/alice/workspacePins/p1', auth: { uid: 'bob', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-tenant list denied', path: '/users/alice/keepNotes', auth: { uid: 'bob', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Identity spoofing ownerId denied', path: '/users/alice/templates/t1', payload: { ownerId: 'bob' }, expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Shadow field injection denied', path: '/users/alice/templates/t1', payload: { ownerId: 'alice', isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Poisoned document ID denied', path: '/users/alice/templates/' + 'a'.repeat(180), expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Oversized promptBody denied', path: '/users/alice/templates/t1', payload: { promptBody: 'x'.repeat(9000) }, expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Invalid model enum denied', path: '/users/alice/templates/t1', payload: { model: 'gemini-1.5-pro' }, expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Client-forged timestamp denied', path: '/users/alice/keepNotes/n1', payload: { createdAt: new Date(0) }, expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Immutable createdAt mutation denied', path: '/users/alice/keepNotes/n1', operation: 'update', payload: { createdAt: 'request.time' }, expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Value type poisoning on pinned denied', path: '/users/alice/keepNotes/n1', operation: 'update', payload: { pinned: 'yes' }, expected: 'PERMISSION_DENIED' },
] as const;
