# Study World — Security Specification & Dirty Dozen TDD

## 1. Data Invariants
1. **Strict Multi-User Isolation**: Every document lives under `/users/{userId}` and requires `request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`. No user can ever read, list, create, update, or delete another user's documents.
2. **PII Isolation**: `/users/{userId}` holds `email`, `displayName`, and `photoURL`. Blanket `isSignedIn()` reads are strictly forbidden.
3. **Immutable Ownership & Timestamps**: `userId`, document ID mirror fields (`subjectId`, `topicId`, `examId`, `trackId`, `recordId`, `revisionId`, `entryId`), and `createdAt` / `initializedAt` cannot change after creation. Server time (`request.time`) is strictly enforced.
4. **Strict Saturday Rule (Potential Marks)**:
   - On creation of `/users/{userId}/potentialMarks/{subjectId}`, non-Saturday creates are permitted only for the unassessed empty baseline (`currentMark == null`, `previousMark == null`, `status == 'unassessed'`, `history.size() == 0`).
   - Updates to `targetMark` are allowed any day of the week via a dedicated action branch (`affectedKeys().hasOnly(['targetMark', 'updatedAt'])`).
   - Updates to `currentMark`, `previousMark`, `status`, `history`, or `lastAssessedWeekIso` are strictly rejected unless `request.time.dayOfWeek() == 7` (Saturday in UTC).
   - Creates/updates to `/users/{userId}/potentialMarkHistory/{entryId}` are strictly rejected unless `request.time.dayOfWeek() == 7`.
5. **Bounded Arrays & Strings**: Every string has a `.size()` limit, every ID matches `^[a-zA-Z0-9_\-]+$`, and every list is bounded (`completedChapterIds <= 40`, `completedTopicIds <= 200`, `syllabusChapterIds <= 200`, `history <= 260`).
6. **Universal Read-Only Integrity**: The 13 HSC subjects, official NCTB chapter/question lists, `REVISION_PATTERN_PRESETS`, and the universal HSC Board exam date (`2028-06-01`, Tentative) are immutable read-only application constants and never writable to Firestore.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-User Read/Write**: User A requests `get` or `update` on `/users/userB/collegeExams/exam1` → `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: User with `email_verified: false` writes to `/users/{uid}/subjectProgress/physics-1st` → `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User A creates `/users/userA/customTopics/t1` with `userId: "userB"` → `PERMISSION_DENIED`.
4. **Shadow / Ghost Field Injection**: User creates `/users/userA` with extra field `role: "admin"` or `isVerified: true` → `PERMISSION_DENIED` (blocked by `hasOnly`).
5. **Sunday–Friday Potential Mark Edit**: User updates `currentMark: 95` on `/users/userA/potentialMarks/physics-1st` when `request.time.dayOfWeek() != 7` → `PERMISSION_DENIED`.
6. **Mark Value Poisoning**: User sets `currentMark: 150` or `currentMark: "90"` on Saturday → `PERMISSION_DENIED`.
7. **Target Mark Smuggling**: User sends `affectedKeys: ['targetMark', 'currentMark', 'updatedAt']` on a weekday → `PERMISSION_DENIED`.
8. **ID Poisoning**: Document path ID containing spaces, slashes, or 200 chars → `PERMISSION_DENIED` (`isValidId`).
9. **Client Timestamp Forgery**: Creating a `CollegeExam` with `createdAt` set to a past client date instead of `request.time` → `PERMISSION_DENIED`.
10. **Array Exhaustion**: Setting `completedChapterIds` with > 40 elements or non-string first element → `PERMISSION_DENIED`.
11. **Invalid Admission Track**: Writing to `/users/userA/admissionTracks/engineering` (only `medical` and `dhaka-university` allowed) → `PERMISSION_DENIED`.
12. **Blanket Collection Listing**: Attempting `list` on `/users` or reading another user's `/users/userB/revisions` → `PERMISSION_DENIED`.
