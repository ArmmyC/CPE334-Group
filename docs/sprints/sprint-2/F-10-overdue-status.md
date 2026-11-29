# F-10 Overdue Status

Product: Lab Equipment Borrowing System
Issue: #57
Owner: @Bank848, taken over from the plan owner @ArmmyC (recorded 2026-11-29). Reviewer: @ArmmyC (contract in PR #81, code in PR #82).
Requirements: FR-13, FR-14 (overdue), BR-09, NFR-08 (overdue)
Depends on: F-05 active loan list (merged), F-09 loan return (merged)
Sources: [SRS](../../srs.md) FR-13, FR-14, BR-09, NFR-08; [System-Level SDS](../../system-sds.md) sections 5.1, 5.2, 8; [F-05 contract](../sprint-1/F-05-active-loans.md); [F-09 contract](F-09-loan-return.md)

## Version history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 0.1 | 2026-11-22 | Bank848 with Claude | First contract, written before tests. Not yet reviewed by the teammate. |
| 0.2 | 2026-11-29 | Bank848 with Claude | Opened for review on its own branch from `sprint-2`, before any code on this branch. A prototype of the tests and code was written on `feature/sprint-2-core` before any teammate review; it is not part of this change. Updated for the merged F-09: owner, dependencies, the shared Bangkok date, the filter after a return (AC-F10-06, TEST-F10-03) and the expected result of TEST-F10-05. |
| 0.3 | 2026-11-29 | Bank848 with Claude | After @ArmmyC reviewed v0.2 (commit `b0f7ff6`) on 29 Nov, before any code on this branch (PR #81): one shared Bangkok date helper and a filter that runs in the query, BR-11 stated as out of scope, the parameter is left out when the filter is off, the list order, the badge text, and a time for the third input of TEST-F10-01. |

## 1. Feature-Level SDS

### 1.1 Purpose

Show which active loans are past their due date, to the borrower (their own loans) and to the custodian (active loans in assigned labs), and let the custodian list only overdue loans. Overdue is calculated when read and never stored (BR-09).

### 1.2 Components

| Component | File | Responsibility |
| --- | --- | --- |
| Overdue rule | `server/src/loans/overdue.ts` (new) | `bangkokToday(now)`: the Asia/Bangkok calendar date of `now`, in the same form as a stored due date, built on `server/src/loans/due-date.ts`. `isOverdue(dueDate, now)`: true when `dueDate` is before `bangkokToday(now)`. A loan is not overdue on its due date. |
| Loan service | `server/src/loans/service.ts` | Adds `overdue` to every loan row returned to the borrower and the custodian. Adds the overdue filter to `listActiveForCustodian`. |
| Loan routes | `server/src/loans/routes.ts` | Accepts `overdue=true` on `GET /api/custodian/loans`. |
| Shared schemas | `shared/src/loans.ts`, `shared/src/requests.ts` | Adds `overdue: boolean` to the loan schemas in `loans.ts` and `requests.ts`, and `overdue` to `custodianLoansQuerySchema`. |
| UI | `client/src/MyRequestsPage.tsx`, `client/src/ActiveLoansPage.tsx` | Overdue badge on My requests and loans and on Active loans, and an "Overdue only" toggle on Active loans. |

### 1.3 Rules

- A loan is Overdue when it is `ACTIVE` and the Asia/Bangkok date of the injected clock is later than `due_date`. On the due date it is not overdue. The comparison uses calendar dates, never timestamps (NFR-08).
- Overdue is derived on read. No column, no job, no migration.
- `bangkokToday` is the only place that works out today's date for this rule. `isOverdue` and the `overdue=true` filter both use it, so F-11 can reuse it.
- The filter runs in the database query (`status` is `ACTIVE` and `due_date < bangkokToday(now)`), not on rows after they are read. One request reads the clock once, so the filter and the `overdue` fields agree.
- BR-11 (refusing requests and checkouts while a loan is overdue) is out of scope here. It belongs to F-11, and the tests below don't cover it.
- Returned loans are never overdue (F-09 sets `RETURNED`).
- Scope, ownership, and roles do not change: the custodian sees assigned labs only (BR-15), the borrower sees their own loans only (BR-16).

### 1.4 Data

No migration.

## 2. API specification

| Method and path | Access | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET /api/custodian/loans` | Custodian | Optional `status=ACTIVE` (default) and optional `overdue=true` | 200 `{ "items": [...] }`; each item gains `overdue: boolean`. With `overdue=true`, only overdue loans. | 400 `VALIDATION_ERROR` for `overdue` with any value other than `true`, 400 for unknown parameters, 401, 403 for a borrower |
| `GET /api/loans` | Borrower | none | 200, each loan gains `overdue: boolean` | 401, 403 for a custodian |

The F-05 `status` field stays `ACTIVE`. `overdue` is a separate field so the status enum does not change.

## 3. UI specification

| Area | Specification |
| --- | --- |
| My requests and loans | An active loan past its due date shows a badge with the word "Overdue" next to the due date, so it doesn't depend on colour alone. Other loans show no badge. |
| Active loans | Same badge. An "Overdue only" checkbox reloads the list with `overdue=true`. When the checkbox is off, the UI leaves the parameter out and never sends `overdue=false`. The filter stays on when the list reloads after a return (F-09) or a retry. The filtered list keeps the F-05 order (earliest due date first). |
| Empty (overdue only) | "No overdue loans in your labs." |
| Loading and error | Unchanged from F-05 ("Loading...", "Could not load active loans." with Retry). |

## 4. Acceptance criteria

| AC | Requirements | Observable outcome |
| --- | --- | --- |
| AC-F10-01 | BR-09, NFR-08 | `isOverdue` is false on the due date and true on the next Bangkok calendar day, including at 23:59 and 00:00 Bangkok time. |
| AC-F10-02 | FR-13 | A borrower's loan list marks an active loan past its due date as overdue and a loan due today or later as not overdue. |
| AC-F10-03 | FR-13, FR-14 | The custodian's active loan list carries `overdue` for each loan, and `overdue=true` returns only overdue loans in assigned labs. |
| AC-F10-04 | BR-15, NFR-03 | `overdue=true` never returns a loan in an unassigned lab. A borrower calling the custodian endpoint gets 403. |
| AC-F10-05 | BR-09 | A returned loan is not marked overdue, and no overdue value is stored in the database. |
| AC-F10-06 | SR-02 | `overdue=false` or an unknown parameter returns 400 `VALIDATION_ERROR`. The UI shows the badge and the "Overdue only" filter, and the filter stays on after a return. |

## 5. Test specifications

| Test | AC | Level | Precondition or input | Action | Expected result |
| --- | --- | --- | --- | --- | --- |
| TEST-F10-01 | AC-F10-01 | Unit | Due date 2026-11-10 | `isOverdue` with clock 2026-11-10 16:59 UTC (23:59 Bangkok), 2026-11-10 17:00 UTC (00:00 on 11 Nov Bangkok), and 2026-11-09 05:00 UTC (12:00 Bangkok) | false, true, false |
| TEST-F10-02 | AC-F10-02 | API | A borrower with active loans due 2026-11-09, 2026-11-10, and 2026-11-12; clock fixed at 2026-11-10 12:00 Bangkok | `GET /api/loans` | the 11-09 loan has `overdue: true`, the other two `false` |
| TEST-F10-03 | AC-F10-03 | API, UI | A custodian in Lab A, one overdue and one not overdue active loan in Lab A | List with and without `overdue=true`. In the UI toggle "Overdue only", then return the overdue loan. | Without the filter both rows carry the right `overdue`. With it only the overdue row. The UI shows the badge and the filtered list. After the return the filter is still on and the empty message shows. |
| TEST-F10-04 | AC-F10-04 | API | An overdue loan in Lab B, a borrower session | `overdue=true` as the custodian of Lab A, then as the borrower | The Lab B loan is absent. The borrower gets 403. |
| TEST-F10-05 | AC-F10-05 | API, DB | A `RETURNED` loan with a past due date | List loans, and read the `loan` table columns | The borrower's list shows the returned loan with `overdue: false`, the custodian's list does not include it, and the table has no overdue column. |
| TEST-F10-06 | AC-F10-06 | API | none | `overdue=false`, `overdue=1`, `foo=1` | 400 `VALIDATION_ERROR` each |

## 6. SR rules

SR-01 (existing routes keep their roles), SR-02 (states and error shape), NFR-08 (fixed-clock unit tests).

## 7. Definition of Done

- Contract committed before tests, tests failing before implementation.
- TEST-F10-01 to TEST-F10-06 executed and passing. Lint, format, build, existing tests pass.
- Teammate review and merge into `sprint-2`: the contract was reviewed and merged in PR #81, and the code is reviewed in PR #82.
