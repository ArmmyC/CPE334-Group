# F-15 Login Rate Limit

Product: Lab Equipment Borrowing System
Issue: #62
Owner: @ArmmyC from 2026-11-29 (handed over by @Bank848). Contract, tests and code first drafted on @Bank848's side with Claude on 2026-11-22. Reviewer: @Bank848.
Requirements: NFR-06
Depends on: F-01 sign-in (merged)
Sources: [SRS](../../srs.md) NFR-06; [System-Level SDS](../../system-sds.md) sections 3.2, 7.2, 7.3

## Version history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 0.1 | 2026-11-22 | draft for owner | First contract, written before tests. Not yet reviewed by the teammate. |
| 0.2 | 2026-11-29 | @ArmmyC | Handed over to @ArmmyC on 2026-11-29. Review of this contract came after its tests and code were written: the code was finished on 2026-11-22 and the PR #53 review points were given afterwards. Changes from that review: 1.4 now describes the deletion of attempts older than 15 minutes that the code already does (review point 7), and the transaction limits from SDS 2.5 (review point 8). Added TEST-F15-08, TEST-F15-09 and TEST-HARDEN-03, which were in the code but not in this table, and TEST-F15-10 for the transaction limits. |
| 0.3 | 2026-11-29 | @ArmmyC | From @Bank848's review of #72 (points 3 to 5, not blocking): 1.4 says only a login that is not refused deletes old attempts, because a 429 rolls the delete back. 1.3 says what happens to the attempt if the lookup or password check throws. 1.2 names both migrations. The Definition of Done lists all tests. |

## 1. Feature-Level SDS

### 1.1 Purpose

After 10 failed logins for one email within 15 minutes, every login for that email is refused with HTTP 429 until the window ends, including a login with the correct password. A successful login before the limit resets the count.

### 1.2 Components

| Component | File | Responsibility |
| --- | --- | --- |
| Rate limit | `server/src/auth/login-limit.ts` (new) | `loginLockSeconds(tx, email, now)`: counts failed attempts and returns the seconds until the lock ends, or null. `beginLoginAttempt(prisma, email, now)`: under an advisory lock for the email, checks the lock (429) and records the attempt as a failure. `markLoginSucceeded(prisma, attemptId, now)`. |
| Session service | `server/src/auth/sessions.ts` | `logIn` calls `beginLoginAttempt` first, then checks the password, then marks the attempt as a success. A refused attempt is never recorded. |
| Error | `server/src/http/errors.ts` | The 429 response uses the shared error shape with code `TOO_MANY_ATTEMPTS` and a `Retry-After` header in seconds. |
| Migration | `server/prisma/migrations/20261122020000_f15_login_rate_limit`, `server/prisma/migrations/20261123010000_login_attempt_pruning_index` | The first adds table `login_attempt` (`id`, `email`, `attempted_at`, `succeeded`) and an index on (`email`, `attempted_at`) (SDS 3.2). The second adds an index on `attempted_at` for the deletion of old attempts (1.4). |

### 1.3 Rules

- The email is lower-cased before it is counted, so `A@x` and `a@x` share one count.
- A failed attempt is a login that reached the password check and failed: a wrong password, or an unknown email. An unknown email is counted too, so the 429 does not reveal whether an account exists.
- Locked means: at least 10 failed attempts for the email with `attempted_at` after `now - 15 minutes` and after the last successful attempt for that email. The window slides: the lock ends when the count falls below 10, that is 15 minutes after the oldest of the counted failures that keep it at 10.
- A locked login returns 429 before the password is checked and before anything is recorded, so refused attempts do not extend the window.
- A successful login records `succeeded = true`. Failures before it no longer count.
- The time comes from the injected clock (SDS 8).
- The check and the failure record are one transaction under `pg_advisory_xact_lock(hashtext(email))`, taken before the password is checked. A burst of parallel attempts for one email therefore gets exactly 10 through to the password check. The success update happens after the password check, outside that transaction. If anything fails after the attempt is recorded and before the success update (the user lookup or the password check throws), the attempt stays recorded as a failure, even with a correct password. This errs on the safe side, and it takes 10 such failures to lock the email.

### 1.4 Data

`login_attempt` has no foreign key, because attempts for unknown emails are recorded. An attempt older than 15 minutes can never change a lock, so it is deleted: each login that is not refused, inside the transaction above, deletes up to 100 attempts older than `now - 15 minutes` for any email, oldest first. A refused login (429) rolls the transaction back, so its delete is undone too. The table still cannot grow this way, because a refused login adds no row. This keeps the table at about the size of the last 15 minutes of traffic with a bounded cost per login. The index `login_attempt(attempted_at)` (migration `20261123010000_login_attempt_pruning_index`) supports the delete. There is no audit view of old attempts.

Interactive transactions use `maxWait` 5000 ms and `timeout` 10000 ms, as in SDS 2.5. A timeout gives 503 `SERVICE_BUSY` and records nothing.

## 2. API specification

| Method and path | Access | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| `POST /api/auth/login` | Public | `{ email, password }` | 200 user, unchanged | 400, 401 `INVALID_CREDENTIALS` unchanged, 429 `TOO_MANY_ATTEMPTS` with `Retry-After` (seconds, at least 1) |

## 3. UI specification

The login form already shows the API message for a failed login. For 429 it shows "Too many failed attempts. Try again in a few minutes." and keeps the form usable.

## 4. Acceptance criteria

| AC | Requirements | Observable outcome |
| --- | --- | --- |
| AC-F15-01 | NFR-06 | After 10 failed attempts for one email, the 11th attempt, even with the correct password, returns 429 and creates no session. |
| AC-F15-02 | NFR-06 | After 9 failed attempts, a correct login succeeds. A successful login resets the count. |
| AC-F15-03 | NFR-06 | After the window passes (15 minutes after the failures), a correct login succeeds again. |
| AC-F15-04 | NFR-06 | Refused attempts are not recorded and do not extend the window. |
| AC-F15-05 | NFR-06 | The count is per email (case-insensitive). Another email is not affected. Unknown emails are counted. |
| AC-F15-06 | NFR-06 | The 429 body uses the shared error shape and the response has a `Retry-After` header. |
| AC-F15-07 | NFR-06 | The login page shows the 429 message. |

## 5. Test specifications

| Test | AC | Level | Precondition or input | Action | Expected result |
| --- | --- | --- | --- | --- | --- |
| TEST-F15-01 | AC-F15-01 | API, DB | A borrower, controllable clock | 10 wrong passwords, then the correct one | 401 ten times, then 429 `TOO_MANY_ATTEMPTS`. No session row. |
| TEST-F15-02 | AC-F15-02 | API | Same | 9 wrong, 1 correct, then 9 wrong, then correct | 200 both times. The count restarts after the success. |
| TEST-F15-03 | AC-F15-03 | API | Locked email | Advance the clock 15 minutes after the first counted failure, then log in | 200 |
| TEST-F15-04 | AC-F15-04 | API, DB | Locked email | 3 more attempts at later times inside the window | 429 each. `login_attempt` row count is unchanged. The lock still ends 15 minutes after the original failures. |
| TEST-F15-05 | AC-F15-05 | API | Two borrowers | Lock one (mixed-case email in some attempts). An unknown email fails 10 times. | The other borrower logs in. The unknown email gets 429 on the 11th. |
| TEST-F15-06 | AC-F15-06 | API | Locked email | Log in | Body parses with the shared error schema, code `TOO_MANY_ATTEMPTS`. `Retry-After` is a positive integer not above 900. |
| TEST-F15-07 | AC-F15-07 | UI | Login page with a stubbed 429 | Submit the form | The message is shown and the form stays enabled. |
| TEST-F15-08 | AC-F15-03 | API | Failures at staggered times inside the window | Log in as the oldest counted failure turns 15 minutes old | Locked before that moment, 200 after it (sliding window) |
| TEST-F15-09 | AC-F15-01 | API, DB | A borrower | 30 wrong passwords in parallel | Exactly 10 reach the password check (401), the other 20 get 429 |
| TEST-F15-10 | AC-F15-01 | Integration | Test database | `beginLoginAttempt` for one email | The interactive transaction is opened with `maxWait` 5000 and `timeout` 10000 (SDS 2.5) |
| TEST-HARDEN-03 | AC-F15-04 | API, DB | Attempts 1 minute to 1 day old for several emails | One login | Attempts older than 15 minutes are deleted for every email, newer ones and the new attempt stay |

## 6. SR rules

SR-02 (error shape). SR-04 does not add anything: the table is created by the migration.

## 7. Definition of Done

- Contract committed before tests, tests failing before implementation.
- TEST-F15-01 to TEST-F15-10 and TEST-HARDEN-03 executed and passing. Lint, format, build, existing tests pass. The migration applies.
- The seeded smoke and E2E logins still pass. Each adds one `login_attempt` row, which is expected (SDS, smoke test row).
- Teammate review and merge into `sprint-2` (pending).
