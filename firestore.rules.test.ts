// Payload-First Security TDD Test Suite for LightDey Firestore Rules
// Verifies the "Dirty Dozen" attack vectors against DRAFT_firestore.rules / firestore.rules invariants.

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unverified Email Report',
    collection: 'reports',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'Requires request.auth != null && request.auth.token.email_verified == true.',
    payload: { zoneId: 'lagos-yaba-unilag', authorUid: 'anon', status: 'on' },
  },
  {
    id: 2,
    name: 'Author Spoofing',
    collection: 'reports',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'authorUid must strictly equal request.auth.uid.',
    payload: { zoneId: 'lagos-yaba-unilag', authorUid: 'victim_uid', status: 'off' },
  },
  {
    id: 3,
    name: 'Orphan Report',
    collection: 'reports',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'exists(/databases/$(database)/documents/zones/$(incoming().zoneId)) must be true.',
    payload: { zoneId: 'nonexistent-zone-999', authorUid: 'caller_uid', status: 'on' },
  },
  {
    id: 4,
    name: 'Shadow Field Injection',
    collection: 'zones',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'data.keys().hasOnly(...) rejects shadow fields like isOfficial or role.',
    payload: { id: 'lagos-test', name: 'Test Zone', isOfficial: true, role: 'admin' },
  },
  {
    id: 5,
    name: 'Resource Poisoning (Oversized ID/Name)',
    collection: 'zones',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId(zoneId) enforces <= 128 chars and alphanumeric/dash/underscore.',
    payload: { id: 'a'.repeat(1500), name: 'x'.repeat(300) },
  },
  {
    id: 6,
    name: 'Timestamp Forgery',
    collection: 'reports',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt must equal request.time.',
    payload: { zoneId: 'lagos-yaba-unilag', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 7,
    name: 'Report Tampering',
    collection: 'reports',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Reports are append-only (allow update: if false).',
    payload: { status: 'on' },
  },
  {
    id: 8,
    name: 'Cross-User PII Read',
    collection: 'users/victim_uid/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'Only owner or verified admin can read private PII documents.',
    payload: {},
  },
  {
    id: 9,
    name: 'Follow Hijacking',
    collection: 'follows',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().userId must equal request.auth.uid.',
    payload: { userId: 'victim_uid', zoneId: 'lagos-yaba-unilag', alertsEnabled: true },
  },
  {
    id: 10,
    name: 'Merged Zone Reopening',
    collection: 'zones',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'Non-admin cannot modify a zone once status == merged.',
    payload: { status: 'active' },
  },
  {
    id: 11,
    name: 'Unbounded Badges Array',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'badges.size() <= 12 and badges[0] is string.',
    payload: { badges: Array.from({ length: 25 }, (_, i) => `badge_${i}`) },
  },
  {
    id: 12,
    name: 'Score Manipulation Out of Bounds',
    collection: 'zone_status',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'lightScore is bounded [0, 100], grade in [A..E], and non-admin affectedKeys excludes lightScore.',
    payload: { lightScore: 999, grade: 'S' },
  },
];
