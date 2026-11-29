# F-16 Loan Renewal

Product: Lab Equipment Borrowing System
Issue: #63
Owner: @ArmmyC. Reviewer: @Bank848 (0.2 approved in #89, 0.3 with the tests and code).
Requirements: FR-18, BR-14, BR-15, NFR-03, NFR-08
Depends on: F-07 history recording (merged), F-09 loan return (merged), F-10 overdue status (merged into `sprint-2`)
Sources: [SRS](../../srs.md) FR-18, BR-14, D-09; [System-Level SDS](../../system-sds.md) sections 2.5, 3.2, 4.2, 5.2, 8; [F-10 contract](../sprint-2/F-10-overdue-status.md); [CR-L7-01](../../changes/CR-L7-01-loan-period-maximum.md)

## Version history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 0.1 | 2026-11-22 | Bank848 with Claude | First contract, written before tests. Not yet reviewed by the teammate. |
| 0.2 | 2026-11-29 | ArmmyC with Claude | Opened for review on its own branch from `sprint-3`, before any code on this branch. A prototype of the tests and code was written on Bank848's side before any teammate review and handed to the owner as patches. It is not part of this change. Updated for the merged F-09 and F-10: Issue, owner, dependencies, and the shared overdue rule. Two points from the #53 review: a renewal that loses to a return now gives `INVALID_STATUS`, not `ALREADY_RENEWED` (1.3 step 3, TEST-F16-04), and the UI handles 401, an unreadable 200 and other errors instead of showing "Could not reach the server." for all of them (section 3, TEST-F16-07). Added the clock read, the loan period read at renewal, the migration order and the E2E test. |
| 0.3 | 2026-11-29 | ArmmyC with Claude | With the tests and code, after the #89 review by Bank848. Section 2 lists 403 `INVALID_ORIGIN` (SDS 7.4), with a case in TEST-F16-05. TEST-E2E-F16-F09 states that it uses the seeded loan EMB-RPI-001 and runs after `active-loans.spec.ts`. TEST-F16-04 gets a second case where a return commits between the checks and the update, held there by a row lock, so the `INVALID_STATUS` path is tested every run. TEST-F16-06 checks the single clock reading. TEST-F16-07 adds 403, a request with no answer, and two rows renewed at once, where each button stays disabled until its own answer arrives. `renewed` is required in the list, like `overdue`. |

## 1. Feature-Level SDS

### 1.1 Purpose

A custodian renews an active loan in an assigned lab once. The due date moves forward by the loan period of the equipment type, counted from the current due date, and only while the loan is not overdue.

### 1.2 Components

| Component | File | Responsibility |
| --- | --- | --- |
| Renew service | `server/src/loans/service.ts` | `renewLoan`: one transaction that checks scope, then the state in a fixed order, then a conditional update that enforces active, not renewed and the read due date. |
| Overdue rule | `server/src/loans/overdue.ts` (F-10) | `isOverdue(dueDate, now)`, used as is. Renewal does not work out today's date on its own. |
| Due date helper | `server/src/loans/due-date.ts` | `addDays(dueDate, days)` on a calendar date, no time zone step. |
| Loan routes | `server/src/loans/routes.ts` | `POST /api/custodian/loans/:id/renew`, id check with the existing `parseLoanId`, response. |
| Shared schemas | `shared/src/loans.ts` | `renewLoanResultSchema`. A required `renewed` flag on `custodianLoanSchema`. |
| Migration | `server/prisma/migrations/<timestamp>_f16_loan_renewal` | Adds `loan.renewed_at` (SDS 3.2). The timestamp is later than `20261128000000_f09_loan_return`, the newest migration on `sprint-3`, so it runs after every merged migration. |
| API client | `client/src/api.ts` | `renewLoan(id)`. A 2xx whose body does not match the schema goes through `readAnswer` and gives `UNREADABLE_ANSWER`, as F-08 and F-09 do. |
| UI | `client/src/ActiveLoansPage.tsx` | A "Renew" button per row. A renewed row shows "Renewed" instead. |

### 1.3 Transaction

The service reads the clock once, before the transaction, and uses that time for the overdue check, `renewed_at` and the history row.

1. Look up the loan within the custodian's assigned labs with its equipment type. Missing, non-integer id, or out of scope: 404 `NOT_FOUND` (NFR-03).
2. Read the state and refuse in this order: not Active gives 409 `INVALID_STATUS`. Already renewed gives 409 `ALREADY_RENEWED`. Overdue by `isOverdue(dueDate, now)` (F-10, BR-09) gives 409 `LOAN_OVERDUE`. The due date itself can still be renewed (BR-14).
3. Conditionally update `WHERE id = :id AND status = 'ACTIVE' AND renewed_at IS NULL AND due_date = :readDueDate`, setting `due_date = readDueDate + loanPeriodDays` and `renewed_at = now`. If no row is updated, another transaction changed the loan after step 2. Read the loan again in the same transaction: if it is no longer Active (a return won), give 409 `INVALID_STATUS`. Otherwise (another renewal won), give 409 `ALREADY_RENEWED`. Parallel renewals give exactly one 200.
4. Write one history row for the loan with `oldStatus` and `newStatus` both `ACTIVE`, with the custodian as actor, in the same transaction (F-07). A refused renewal writes nothing.

Interactive transactions use `maxWait` 5000 ms and `timeout` 10000 ms (SDS 2.5). A timeout gives 503 `SERVICE_BUSY` and changes nothing.

### 1.4 Rules

- Custodian role only. A borrower gets 403, no session gets 401. A request with an `Origin` header that is not allowed gets 403 `INVALID_ORIGIN` before the route runs (SDS 7.4).
- The new due date is the current due date plus the loan period of the type (D-09), as a calendar date. It does not depend on the renewal time.
- The loan period is read from the equipment type at the time of the renewal, not from the time of checkout. Since CR-L7-01 it is between 1 and 14 days, so a renewal adds at most 14 days.
- A renewed loan stays Active and the copy stays On loan.

### 1.5 Data

`loan.renewed_at` is a nullable `timestamptz`. NULL means not renewed. Existing rows keep NULL.

## 2. API specification

| Method and path | Access | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| `POST /api/custodian/loans/:id/renew` | Custodian | no body | 200 `{ id, dueDate, renewedAt }` | 401, 403 borrower, 403 `INVALID_ORIGIN`, 404 `NOT_FOUND`, 409 `INVALID_STATUS`, `ALREADY_RENEWED`, `LOAN_OVERDUE`, 503 `SERVICE_BUSY` |

`GET /api/custodian/loans` items gain `renewed: boolean`.

## 3. UI specification

| Area | Specification |
| --- | --- |
| Active loans | A "Renew" button on each row. A renewed row shows "Renewed" instead of the button. The button is disabled while its renewal is in progress. |
| Success | "Renewed <asset tag>. New due date <date>." and the list reloads. |
| Refused | 409 shows the server message ("Only an active loan can be renewed.", "This loan was already renewed.", "An overdue loan cannot be renewed.") and the list reloads. 404 shows "Loan not found." and the list reloads. |
| Session ended | A 401 checks the session again, so an ended session goes to the Log in page (SDS 4.2). |
| Unreadable answer | A 200 whose body cannot be read shows "The request went through, but the answer was unreadable. Reload to check." and the list reloads, because the renewal already happened. |
| Other errors | Any other error with an error body (for example 403 or 503 `SERVICE_BUSY`) shows the server message and the list stays as it is. Only a request that gets no usable answer shows "Could not reach the server." |

## 4. Acceptance criteria

| AC | Requirements | Observable outcome |
| --- | --- | --- |
| AC-F16-01 | FR-18, BR-14 | An active, not renewed, not overdue loan in an assigned lab is renewed. The due date becomes the old due date plus the loan period. The loan stays Active. |
| AC-F16-02 | BR-14 | A second renewal is refused with 409 `ALREADY_RENEWED` and nothing changes. Parallel renewals give exactly one 200. |
| AC-F16-03 | BR-14, BR-09, NFR-08 | A loan whose due date is today in Asia/Bangkok can be renewed. A loan whose due date was yesterday is refused with 409 `LOAN_OVERDUE`. |
| AC-F16-04 | BR-14 | A returned loan is refused with 409 `INVALID_STATUS`. A renewal that runs at the same time as a return either succeeds before the return, or is refused with `INVALID_STATUS`, never `ALREADY_RENEWED`. |
| AC-F16-05 | BR-15, NFR-03, SDS 7.4 | A loan in an unassigned lab, or a missing or non-integer id, returns 404 and changes nothing. A borrower gets 403 and no session gets 401. A request from another origin gets 403 `INVALID_ORIGIN` and changes nothing. |
| AC-F16-06 | FR-17, SDS 8 | A renewal writes a loan history row with the custodian as actor, at the same time as `renewed_at`. A refused renewal writes none. |
| AC-F16-07 | FR-18, SR-02, SDS 4.2 | The UI renew button works and shows the success, refused, renewed, session ended, unreadable answer and other error states from section 3. |

## 5. Test specifications

| Test | AC | Level | Precondition or input | Action | Expected result |
| --- | --- | --- | --- | --- | --- |
| TEST-F16-01 | AC-F16-01 | API, DB | Active loan, due 2026-11-13, type period 7 days, clock 2026-11-10 | Renew | 200, due date 2026-11-20, `renewed_at` set, loan ACTIVE, copy ON_LOAN |
| TEST-F16-02 | AC-F16-02 | API, DB | Active loan | Renew twice in sequence, then 10 parallel on another loan | Repeat is 409 `ALREADY_RENEWED` and due date moved once. Exactly one 200 in parallel, one history row. |
| TEST-F16-03 | AC-F16-03 | API | Clock 2026-11-13 (Bangkok), due 2026-11-13. Another loan due 2026-11-12 | Renew each | 200 for the first. 409 `LOAN_OVERDUE` for the second, unchanged. A clock at 17:30 UTC on 11-13 is already 11-14 in Bangkok and refuses. |
| TEST-F16-04 | AC-F16-04 | API, DB | A returned loan. An active loan whose row the test locks, then returns while the renewal waits in the update. Then 10 active loans, each with one renewal and one return started together | Renew each | 409 `INVALID_STATUS` for the returned loan. 409 `INVALID_STATUS` for the locked loan, with no renewal and no history row. In every pair the return gives 200, and the renewal gives 200 or 409 `INVALID_STATUS`, never `ALREADY_RENEWED`. Every loan ends Returned. |
| TEST-F16-05 | AC-F16-05 | API | Loan in Lab B, custodian of Lab A, a borrower, no session | Renew as each, and `/loans/abc/renew`, `/loans/99999/renew`. Then renew in Lab A with `Origin: https://evil.example`, then with the allowed origin | 404, 403, 401, 404, 404. Loan unchanged. 403 `INVALID_ORIGIN` with the loan unchanged, then 200. |
| TEST-F16-06 | AC-F16-06 | API, DB | Active loan. Another loan with a clock that moves 1 ms on every read | Renew, then a refused renew. Renew the other loan | One history row (LOAN, ACTIVE to ACTIVE) with the actor, none for the refused call. The other loan's `renewedAt` in the answer, `renewed_at` and the history time are equal. |
| TEST-F16-07 | AC-F16-07 | UI | Active loans page, one renewable row, one renewed row. Then two renewable rows | Click Renew with the answer stubbed as 200, 409, 404, 401, an unreadable 200, 503, 403, and no answer | Success message and reload. 409 message and reload. "Loan not found." and reload. 401 checks the session and shows the Log in page. Unreadable message and reload. 503 and 403 show the server message and do not reload. No answer shows the "Could not reach the server." message. Renewed row has no button. With two rows, click Renew on the first and hold its answer, then renew the second: the first button stays disabled until its own answer arrives. |
| TEST-E2E-F16-F09 | AC-F16-01, AC-F16-02, AC-F16-07 | E2E | Seeded custodian and the seeded active loan EMB-RPI-001. The E2E global setup reseeds the database on every run. Playwright runs one worker with the files in name order, so `loan-lifecycle.spec.ts` runs after `active-loans.spec.ts`, which needs the loan still active. No later file uses that loan | Renew once, then return the loan | The due date moves later, the row shows "Renewed" with no Renew button, and the return still works afterwards |

## 6. SR rules

SR-01 (the route is `CUSTODIAN`), SR-02 (error shape and UI states), SR-03 (the new column is a migration), SR-06 (domain rules covered by TEST-F16-01 to TEST-F16-04).

## 7. Definition of Done

- Contract committed before tests, tests failing before implementation.
- TEST-F16-01 to TEST-F16-07 and TEST-E2E-F16-F09 executed and passing. Lint, format, build, existing tests pass. The migration applies on a fresh database and on one holding `sprint-3` seed data.
- Contract reviewed by the teammate before the tests and code are committed (0.2 approved and merged in #89). Code reviewed in its own pull request, then merged into `sprint-3` (pending).
