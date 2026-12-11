# LightDey Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants
1. **Identity Integrity**: Every report (`reports/{reportId}`) and zone creation (`zones/{zoneId}`) must bind `authorUid` / `createdByUid` strictly to `request.auth.uid` with `request.auth.token.email_verified == true`.
2. **Referential Integrity**: Every `PowerReport`, `ZoneStatus`, and `Follow` must reference an existing `zones/{zoneId}` document via `exists()`.
3. **Immutable Ownership & Timestamps**: `createdAt`, `createdByUid`, `authorUid`, and `userId` cannot be altered after creation; `createdAt == request.time` on create, `updatedAt == request.time` on update.
4. **PII Isolation**: User email (`users/{userId}/private/info`) is strictly readable/writable only by the owning UID or verified admin. Public `zones`, `zone_status`, and `reports` never contain email, phone, or exact street addresses.
5. **Terminal Moderation Locking**: Once a zone's status reaches `'merged'`, non-admins cannot revert or mutate it.
6. **Bounded Strings & Arrays**: All document IDs match `^[a-zA-Z0-9_-]+$` (`<= 128` chars), all strings have bounded `.size()`, and `badges` array is bounded (`<= 12` entries).

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Email Report**: Unverified or unauthenticated client attempts `create` on `/reports/r1`. Expected: `PERMISSION_DENIED`.
2. **Author Spoofing**: Authenticated user A writes `/reports/r2` with `authorUid: "user_B"`. Expected: `PERMISSION_DENIED`.
3. **Orphan Report**: User writes `/reports/r3` referencing nonexistent `zoneId: "fake_zone_999"`. Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User creates `/zones/z1` adding `"isOfficial": true` or `"role": "admin"`. Expected: `PERMISSION_DENIED`.
5. **1MB Resource Poisoning**: User submits `/zones/{1500_char_id}` or `name` > 100 chars. Expected: `PERMISSION_DENIED`.
6. **Timestamp Forgery**: User creates `/reports/r4` with backdated `createdAt` (`!= request.time`). Expected: `PERMISSION_DENIED`.
7. **Report Tampering / Deletion**: Non-admin user tries to `update` or `delete` someone else's `/reports/r5`. Expected: `PERMISSION_DENIED`.
8. **Cross-User PII Read**: User A attempts `get` on `/users/user_B/private/info`. Expected: `PERMISSION_DENIED`.
9. **Follow Hijacking**: User A attempts `create` or `list` on `/follows` with `userId: "user_B"`. Expected: `PERMISSION_DENIED`.
10. **Merged Zone Reopening**: Non-admin attempts to `update` a `'merged'` zone back to `'active'`. Expected: `PERMISSION_DENIED`.
11. **Unbounded Badges Array**: User updates `/users/{uid}` with 25 badge entries (> 12 limit) or non-string element. Expected: `PERMISSION_DENIED`.
12. **Score Manipulation via Invalid Bounds**: User updates `/zone_status/{zoneId}` setting `lightScore: 999` or `grade: "S"`. Expected: `PERMISSION_DENIED`.
