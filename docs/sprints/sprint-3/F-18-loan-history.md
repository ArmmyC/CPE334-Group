# F-18 Copy and Borrower Loan History

Product: Lab Equipment Borrowing System
Issue: #65
Owner: @ArmmyC. Reviewer: @Bank848 (0.2 approved in #95, 0.3 with the tests and code).
Requirements: FR-20, BR-09, BR-15, NFR-03
Depends on: F-07 history recording (merged), F-09 loan return (merged), F-10 overdue status (merged), F-14 history view (merged, for the paging rule), F-16 loan renewal (merged in #93, for `renewed`)
Sources: [SRS](../../srs.md) FR-20, BR-15, NFR-03, [System-Level SDS](../../system-sds.md) sections 4.2, 5.1, 5.2, 8, [F-14 contract](../sprint-2/F-14-history-view.md), [F-10 contract](../sprint-2/F-10-overdue-status.md)

## Version history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 0.1 | 2026-11-22 | Bank848 with Claude | First contract, written before tests. Contract only, not implemented in this round. Not yet reviewed by the teammate. |
| 0.2 | 2026-11-29 | ArmmyC with Claude | Opened for review on its own branch from `sprint-3`, before any code on this branch. A prototype of the tests and code was written on Bank848's side with Claude on 22 Nov, before any teammate review, and handed to the owner as patches. It is not part of this change. Updated to the merged code: Issue #65, owner, reviewer and dependencies. The schemas go in `shared/src/loan-history.ts`, not `shared/src/loans.ts`. The query is checked the same way as F-14, so F-18 does not depend on F-17. A well-formed borrower id never gives 404, so the answer does not reveal whether a borrower exists (NFR-03). Each item carries `overdue` (F-10). Added the cursor rule, the query errors, the links and headings, the UI states of F-14 section 3 and SDS 4.2, and tests for each. |
| 0.3 | 2026-11-29 | ArmmyC with Claude | With the tests and code, after the #95 review by Bank848. 503 `SERVICE_BUSY` is dropped from both routes, because the reads do not run in a transaction. A malformed borrower id shows "Borrower not found." (section 3, TEST-F18-07). The SDS page table lists the two pages (SDS 0.5). The 0.1 row names its author. Items gain `copyId`, which the asset tag link in section 3 needs. From the #97 review: a late Load more is dropped after a link opens another history (section 3, TEST-F18-07), and the column order matches the page. |

## 1. Feature-Level SDS

### 1.1 Purpose

A custodian sees every loan of one copy, and every loan of one borrower, limited to assigned labs. Each row shows the dates, the status, the overdue and renewed flags, and the return note.

### 1.2 Components

| Component | File | Responsibility |
| --- | --- | --- |
| Loan history service | `server/src/loans/history.ts` | `forCopy` and `forBorrower`: the scope check, then one page query each, filtered by the assigned labs. |
| Loan history routes | `server/src/loans/history.ts` | `GET /api/custodian/copies/:id/loans` and `GET /api/custodian/borrowers/:id/loans`, `CUSTODIAN` only. Route id and query checks. |
| Overdue rule | `server/src/loans/overdue.ts` (F-10) | `isOverdue(dueDate, now)`, used as is, with the clock read once per request. |
| Shared schemas | `shared/src/loan-history.ts` | `loanHistoryItemSchema`, `loanHistoryResponseSchema`, the default and maximum page size. |
| API client | `client/src/api.ts` | `fetchCopyLoans(id, beforeId?)` and `fetchBorrowerLoans(id, beforeId?)`. |
| UI | `client/src/LoanHistoryPage.tsx`, `CopiesPage.tsx`, `ActiveLoansPage.tsx`, `App.tsx` | One page component for both routes, `/custodian/copies/:id/loans` and `/custodian/borrowers/:id/loans`. A "History" link per copy on the Copies page, and a link on each borrower name on the Active loans page. |

### 1.3 Rules

- Scope (BR-15): only loans of copies whose equipment type is in a lab the custodian is assigned to are read. A loan in another lab is never read.
- Copy route: the copy is looked up within the assigned labs first. A copy in another lab, a missing copy, or a route id that is not a whole number from 1 to 2147483647 gives 404 `NOT_FOUND` (NFR-03). A copy in scope with no loans gives 200 with `items: []`.
- Borrower route: a borrower is not tied to one lab, so the labs are what is scoped. A route id that is not a whole number from 1 to 2147483647 gives 404 `NOT_FOUND`. Any well-formed id gives 200 with the loans of that borrower in the assigned labs, and `items: []` when there are none, also when no such borrower exists. So the answer does not reveal whether a borrower exists or has loans in other labs (NFR-03).
- Order: `checked_out_at` descending, then `id` descending.
- Query parameters, both optional: `limit` (whole number 1 to 100, default 50) and `beforeId` (whole number 1 to 2147483647, the id of the last loan of the previous page). They are checked the same way as F-14 (`server/src/history/routes.ts`): any other parameter gives "Unknown parameter.", a repeated parameter gives "Use one value.", a bad `limit` gives "Use a whole number from 1 to 100.", a bad `beforeId` gives "Use a positive whole number.". Any of these is 400 `VALIDATION_ERROR` with the parameter in `fields`. The route id is checked before the query.
- `beforeId` is a cursor, as in F-14. The server looks the loan up inside the same scope (the copy, or the borrower in the assigned labs) and returns the loans after it in the order above. Loans with the same `checked_out_at` are never skipped or repeated. If no loan with that id is visible in the scope, the answer is 200 with `items: []` and `nextBeforeId: null`.
- `nextBeforeId` is the id of the last item when more loans exist, otherwise null.
- `overdue` is calculated when read with `isOverdue(dueDate, now)` for an Active loan, and is false for a Returned loan (F-10, BR-09). `renewed` is true when `renewed_at` is set (F-16).
- No borrower email, password hash or session data is read. Borrower names are already shown to custodians in F-04 and F-05.
- Reads only. No migration. The existing `loan` indexes on `copy_id` and on `(borrower_id, status)` cover the two scopes.

## 2. API specification

| Method and path | Access | Query | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET /api/custodian/copies/:id/loans` | Custodian | `limit`, `beforeId` | 200 `{ items, nextBeforeId }`, each item `{ id, borrower, copyId, assetTag, equipmentType, lab, checkedOutAt, dueDate, status, overdue, renewed, returnedAt, returnNote }` | 400 `VALIDATION_ERROR`, 401, 403 borrower, 404 `NOT_FOUND` |
| `GET /api/custodian/borrowers/:id/loans` | Custodian | `limit`, `beforeId` | 200, same shape | 400 `VALIDATION_ERROR`, 401, 403 borrower, 404 `NOT_FOUND` for a malformed id only |

Item fields: `borrower`, `equipmentType` and `lab` are `{ id, name }`. `copyId` is the id of the copy. `checkedOutAt` and `returnedAt` are ISO timestamps, `returnedAt` null while Active. `dueDate` is a calendar date `YYYY-MM-DD` (SDS 8). `status` is `ACTIVE` or `RETURNED`. `returnNote` is null while Active.

## 3. UI specification

| Area | Specification |
| --- | --- |
| Links | The Copies page has a "Loans" column with a "History" link on each copy row (accessible name "History of <asset tag>") to `/custodian/copies/:id/loans`. On the Active loans page each borrower name links to `/custodian/borrowers/:id/loans`. On the history pages each borrower name links to that borrower's page and each asset tag to that copy's page. |
| Heading | "Loans of copy" or "Loans of borrower", followed by the asset tag or the borrower name from the first item when there is one. |
| Table | Borrower, equipment, asset tag, lab, checked out (Asia/Bangkok), due date with the F-10 Overdue badge, status, "Renewed" when renewed, returned (Asia/Bangkok), return note. |
| Paging | A "Load more" button shows while `nextBeforeId` is not null and appends the next page. A failed Load more keeps the list and shows "Could not load more loans." with the button to try again. Each copy and borrower history has its own state, so a Load more answer or failure that arrives after a link opened another history is dropped, as F-14 does for its type filter. |
| States | Loading, empty ("No loans yet."), and error with Retry follow SR-02. A 404 shows "Copy not found." on the copy page and "Borrower not found." on the borrower page, without Retry. A 401 checks the session again, so an ended session goes to the Log in page (SDS 4.2). |

## 4. Acceptance criteria

| AC | Requirements | Observable outcome |
| --- | --- | --- |
| AC-F18-01 | FR-20 | The copy route lists every loan of the copy, newest checkout first, with return data, `overdue` and `renewed`. |
| AC-F18-02 | FR-20, BR-15 | The borrower route lists only loans in assigned labs. |
| AC-F18-03 | NFR-03 | A copy in another lab, a missing copy, or a malformed id gives 404. A well-formed borrower id with no visible loans gives an empty list, whether or not the borrower exists. A borrower gets 403 and no session gets 401. |
| AC-F18-04 | FR-20 | Paging with `beforeId` gives no gaps or repeats, also for loans with the same checkout time. A cursor outside the scope gives an empty page. |
| AC-F18-05 | SDS 5.1 | An unknown, repeated or out of range query parameter gives 400 with the parameter in `fields`. |
| AC-F18-06 | BR-09 | An Active loan past its due date in Asia/Bangkok carries `overdue: true`. A Returned loan carries `overdue: false`. |
| AC-F18-07 | FR-20, SR-02, SDS 4.2 | The pages show the links, the table, loading, empty, error with Retry, Load more and its failure, the 404 message, and the 401 session check from section 3. |

## 5. Test specifications

| Test | AC | Level | Precondition or input | Expected result |
| --- | --- | --- | --- | --- |
| TEST-F18-01 | AC-F18-01 | API | One copy with three loans: one Returned with a note, one Active renewed, one Active. Clock fixed | The three loans newest first, with `returnedAt`, `returnNote`, `renewed` and `overdue` as stored. Another copy's loans are not listed. A copy with no loans gives `items: []`. |
| TEST-F18-02 | AC-F18-02 | API | A borrower with loans in Lab A and Lab B, custodian of Lab A | Only the Lab A loans. |
| TEST-F18-03 | AC-F18-03 | API | Copy in Lab B, copy id 99999, `abc`, `0`, `2147483648`. Borrower ids of a borrower with only Lab B loans and of no user. A borrower session, no session | Copy route: 404 for each. Borrower route: 200 `items: []` for both well-formed ids, 404 for `abc`. 403 and 401 on both routes. |
| TEST-F18-04 | AC-F18-04 | API | Seven loans of one copy, four with the same checkout time | Pages of 3, 3 and 1 with `limit=3`, in order, no repeats, `nextBeforeId` null on the last page. A `beforeId` of a loan in Lab B gives `items: []` and `nextBeforeId: null`. |
| TEST-F18-05 | AC-F18-05 | API | `limit=0`, `limit=101`, `limit=abc`, `beforeId=0`, `beforeId=x`, `limit=1&limit=2`, `foo=1` | 400 `VALIDATION_ERROR` with the parameter and the message from 1.3. |
| TEST-F18-06 | AC-F18-06 | API | Clock 2026-11-13 Bangkok. Active loans due 2026-11-12 and 2026-11-13, a Returned loan due 2026-11-01 | `overdue` true, false, false. |
| TEST-F18-07 | AC-F18-07 | UI | Stubbed API answers | The Copies and Active loans links go to the pages. The table and heading. "No loans yet.". Error and Retry. Load more appends, and a failed Load more keeps the list and shows its message. A Load more answer or failure held until a link has opened another history does not change the new page. A 404 shows "Copy not found." on the copy page and "Borrower not found." for a malformed borrower id. A 401 checks the session and shows the Log in page. |

## 6. SR rules

SR-01 (both routes are `CUSTODIAN`), SR-02 (error shape and UI states), SR-06 (the scope and overdue rules are covered by TEST-F18-02, TEST-F18-03 and TEST-F18-06). Reads only, so no migration (SR-03).

## 7. Definition of Done

- Contract committed before tests, tests failing before implementation.
- TEST-F18-01 to TEST-F18-07 executed and passing. Lint, format, build and existing tests pass.
- Contract reviewed by the teammate before the tests and code are committed (0.2 approved and merged in #95). Code reviewed in its own pull request, then merged into `sprint-3` (pending).
