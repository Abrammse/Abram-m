/**
 * Security Rule Verification Suite — Secret Santa (خدام فصل خامسة)
 * Documents the 12 adversarial payloads (Dirty Dozen) that MUST return PERMISSION_DENIED
 * under firestore.rules.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  reason: string;
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Self-Draw Attempt',
    collectionPath: 'draws/round1_servant1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidDraw enforces participantId != recipientId.',
    payload: { roundId: 'round1', participantId: 'servant1', recipientId: 'servant1' },
  },
  {
    id: 2,
    name: 'Duplicate Recipient Claim',
    collectionPath: 'draws/round1_servant2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Slot status must be available before claim and claimed after atomically.',
    payload: { roundId: 'round1', participantId: 'servant2', recipientId: 'alreadyClaimedServant' },
  },
  {
    id: 3,
    name: 'Double Draw / Result Tampering',
    collectionPath: 'draws/round1_servant1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'recipientId is immutable after creation; only confirmed false->true allowed.',
    payload: { recipientId: 'otherServant' },
  },
  {
    id: 4,
    name: 'Orphaned Slot Claim Without Draw',
    collectionPath: 'round_pool/round1/slots/servant3',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'getAfter(draws/{roundId}_{myServantId}).recipientId must match slotServantId.',
    payload: { status: 'claimed' },
  },
  {
    id: 5,
    name: 'Cross-User Draw Snooping',
    collectionPath: 'draws/round1_servant1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'Only ownerUid == request.auth.uid or verified Admin can read draws.',
  },
  {
    id: 6,
    name: 'Claimed Pool Enumeration',
    collectionPath: 'round_pool/round1/slots',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'Non-admin list queries MUST filter resource.data.status == available.',
  },
  {
    id: 7,
    name: 'Access Code Scraping',
    collectionPath: 'servant_secrets',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'servant_secrets is strictly admin-only and claim_codes disallows list.',
  },
  {
    id: 8,
    name: 'Unregistered Servant Join',
    collectionPath: 'participants/round1_fake',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Requires existing active claim_codes/{codeHash} matching servantId.',
  },
  {
    id: 9,
    name: 'Identity Spoofing on Participant Creation',
    collectionPath: 'participants/round1_servant1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'incoming().ownerUid must strictly equal request.auth.uid.',
    payload: { ownerUid: 'victim_uid' },
  },
  {
    id: 10,
    name: 'Shadow Field Injection',
    collectionPath: 'participants/round1_servant1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'data.keys().hasOnly() rejects undeclared fields like isAdmin.',
    payload: { isAdmin: true },
  },
  {
    id: 11,
    name: 'Unverified Admin Email Spoofing',
    collectionPath: 'game_settings/main',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'isAdmin() requires request.auth.token.email_verified == true.',
  },
  {
    id: 12,
    name: 'Path / Resource Poisoning',
    collectionPath: 'servants/' + 'a'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId enforces max 128 chars matching ^[a-zA-Z0-9_\\-]+$.',
  },
];
