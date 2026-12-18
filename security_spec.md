# Security Specification — Secret Santa (خدام فصل خامسة)

## 1. Data Invariants

1. **Zero Self-Draw**: `draws/{roundId}_{participantId}` MUST satisfy `participantId != recipientId`.
2. **Unique Recipient Per Round**: A recipient slot in `round_pool/{roundId}/slots/{recipientId}` can only transition from `status: "available"` to `status: "claimed"` once, atomically bound via `getAfter()` to the creation of `draws/{roundId}_{participantId}`.
3. **Single Draw Per Participant**: `participants/{roundId}_{servantId}.hasDrawn` transitions strictly once from `false` to `true`, atomically bound via `existsAfter()` to `draws/{roundId}_{servantId}`.
4. **Strict Result Confidentiality**: Only the owning `ownerUid` or a verified Admin can `get` or `list` `draws/{drawId}`. Participants can only `list` slots where `resource.data.status == 'available'`, preventing network leakage of already-picked names.
5. **Server-Side Access Code Verification**: Creating `participants/{roundId}_{servantId}` and `user_sessions/{roundId}_{uid}` requires an active `claim_codes/{codeHash}` whose `servantId` matches the requested servant.
6. **Verified Admin Only**: Admin privileges require `request.auth.token.email_verified == true` AND either bootstrapped admin email (`drapple764@gmail.com`) or membership in `/admins/{uid}`.

## 2. The Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Self-Draw Attempt**: Participant attempts to create `draws/r1_s1` with `participantId: "s1", recipientId: "s1"`.
2. **Duplicate Recipient Claim**: Second participant attempts to create `draws/r1_s2` referencing `recipientId: "s3"` whose slot already has `status: "claimed"`.
3. **Double Draw / Result Tampering**: Participant attempts to update `draws/r1_s1` to change `recipientId` after drawing.
4. **Orphaned Slot Claim**: Attacker updates `round_pool/r1/slots/s3` to `status: "claimed"` without creating a matching draw in the same atomic transaction.
5. **Cross-User Draw Snooping**: User B attempts `get` or `list` on `draws/r1_s1` owned by User A.
6. **Claimed Pool Enumeration**: Non-admin user attempts `list` on `round_pool/r1/slots` without `where('status', '==', 'available')`.
7. **Access Code Scraping**: Non-admin user attempts `list` on `claim_codes` or `get`/`list` on `servant_secrets`.
8. **Invalid / Unregistered Servant Join**: User creates `participants/r1_fake` with a fabricated `codeHash` not present in `claim_codes`.
9. **Identity Spoofing**: User B creates `participants/r1_s1` with `ownerUid: "userA_uid"`.
10. **Shadow Field Injection**: Attacker includes an extra field `isAdmin: true` or `extra: "hack"` on `draws`, `participants`, or `servants`.
11. **Unverified Admin Email Spoof**: Request with `email: "drapple764@gmail.com"` and `email_verified: false` attempts admin writes.
12. **Path / Resource Poisoning**: Request uses a 200-char or malformed document ID containing invalid characters or a 10KB `name` string.
