/**
 * Security Rules Specification Verification Tests for nyoni-play.
 * Verifies the "Dirty Dozen" adversarial payloads defined in security_spec.md
 * against firestore.rules.
 */

export interface SecurityAssertion {
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED';
}

export const dirtyDozenAssertions: SecurityAssertion[] = [
  { name: 'Unauthenticated Profile Read', operation: 'get', path: '/users/user_a', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-User Profile PII Read', operation: 'get', path: '/users/user_a', expected: 'PERMISSION_DENIED' },
  { name: 'User Collection Enumeration', operation: 'list', path: '/users', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified Email Spoof Write', operation: 'create', path: '/users/user_a', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow Field Injection on Profile Create', operation: 'create', path: '/users/user_a', expected: 'PERMISSION_DENIED' },
  { name: 'UID Spoofing on Profile Create', operation: 'create', path: '/users/user_a', expected: 'PERMISSION_DENIED' },
  { name: 'Forged Timestamp on Create', operation: 'create', path: '/users/user_a', expected: 'PERMISSION_DENIED' },
  { name: 'Immutable Field Overwrite on Profile Update', operation: 'update', path: '/users/user_a', expected: 'PERMISSION_DENIED' },
  { name: 'ID Poisoning on Saved Track', operation: 'create', path: '/users/user_a/savedTracks/bad id$with!symbols', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-User Saved Track Write', operation: 'create', path: '/users/user_a/savedTracks/trk_1', expected: 'PERMISSION_DENIED' },
  { name: 'Value Poisoning on Saved Track Title', operation: 'create', path: '/users/user_a/savedTracks/trk_1', expected: 'PERMISSION_DENIED' },
  { name: 'Orphaned Download Entry', operation: 'create', path: '/users/user_a/downloads/dl_1', expected: 'PERMISSION_DENIED' },
];
