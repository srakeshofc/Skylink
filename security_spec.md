# Skylink Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: User email addresses and private preferences reside strictly in `usersPrivate/{uid}`, readable and writable only by `uid`. `usersPublic/{uid}` exposes only non-PII public profile attributes and a SHA-256 `emailHash` for exact lookup.
2. **Membership Gate**: Conversation metadata and messages under `conversations/{convId}/messages/{messageId}` are readable and writable only by verified members present in `conversations/{convId}/members/{request.auth.uid}`.
3. **Immutable Ownership & Timestamps**: `createdAt`, `senderId`, `createdBy`, `fromUid`, and `reporterId` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Contact Acceptance Atomicity**: A `contacts/{pairId}` document can only be created when the referenced `contactRequests/{requestId}` transitions to `accepted` by the recipient (`toUid == request.auth.uid`).
5. **Terminal State Locking**: Once a `callLogs/{callId}` status reaches `ended`, `missed`, or `declined`, no further updates are permitted. Once a `contactRequests/{requestId}` is `accepted`, it cannot revert to `pending`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Shadow Field Injection on Profile**: `{ "uid": "u1", ..., "isAdmin": true }` -> Rejected via `hasOnly()`.
2. **Email Spoofing / Unverified Token Write**: Verified flag `email_verified: false` -> Rejected via `isVerified()`.
3. **PII Scraping**: Reading `usersPrivate/victimUid` as `attackerUid` -> Rejected via `isOwner(uid)`.
4. **ID Poisoning**: Document ID > 128 chars or containing `/` / `$` -> Rejected via `isValidId()`.
5. **Cross-User Message Spoofing**: Writing message with `senderId: "victimUid"` as `attackerUid` -> Rejected via `incoming().senderId == request.auth.uid`.
6. **Non-Member Message Read/Write**: Reading or writing `conversations/c1/messages/m1` without membership doc -> Rejected via `isConversationMember(convId)`.
7. **Privilege Escalation in Group**: Non-admin member updating `conversations/c1/members/other` role to `"admin"` -> Rejected via `isConversationAdmin(convId)`.
8. **Reaction Map Tampering**: Member updating another user's key in `reactions` map -> Rejected via `affectedKeys().hasOnly([request.auth.uid])`.
9. **Orphaned Contact Creation**: Creating `contacts/a_b` without an accepted `contactRequest` -> Rejected via `getAfter` check.
10. **Terminal Call Mutation**: Modifying `callLogs/call1` after `status == "ended"` -> Rejected via terminal status guard.
11. **Oversized Payload / Denial of Wallet**: Sending `text` > 4000 chars or `participantUids` > 50 -> Rejected via `.size()` bounds.
12. **Blanket List Query**: Listing `notifications` or `conversations` without scoping to `request.auth.uid` -> Rejected via `resource.data` list guards.
