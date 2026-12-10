# F-11 Borrowing Limits

Product: Lab Equipment Borrowing System
Issue: #58
Owner: @Bank848, taken over from the plan owner @ArmmyC (recorded 2026-11-29). Reviewer: @ArmmyC (0.3 approved 2026-11-29; 0.4 awaiting review).
Requirements: BR-10, BR-11
Depends on: F-03 borrow requests (merged), F-04 checkout (merged), F-09 loan return (merged), F-10 overdue status (merged into `sprint-2`)
Sources: [SRS](../../srs.md) BR-10, BR-11, D-10; [System-Level SDS](../../system-sds.md) section 2.5; [F-10 contract](F-10-overdue-status.md)

## Version history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 0.1 | 2026-11-22 | Bank848 with Claude | First contract, written before tests. Not yet reviewed by the teammate. |
| 0.2 | 2026-11-29 | Bank848 with Claude | Opened for review on its own branch from `sprint-2`, before any code on this branch. A prototype of the tests and code was written on `feature/sprint-2-core` before any teammate review; it is not part of this change. Updated for the merged F-09 and F-10: owner, Issue, dependencies and the shared overdue rule. Added the order of the checks for both paths, the Bangkok midnight case in TEST-F11-03, no history on a refused request, data that already breaks the limit, and the seed sample loan. |
| 0.3 | 2026-11-29 | Bank848 with Claude | Review changes on 0.2: both TEST-F11-02 cases write their fixtures with Prisma; the overdue check is a database query using `bangkokToday`; each path reads the clock once; the parallel-request rule in 1.3 is corrected. |
| 0.4 | 2026-11-29 | Bank848 with Claude | From the 0.3 approval, with the code: history rows are outside the single clock read, and the reviewer line is updated. |

## 1. Feature-Level SDS

### 1.1 Purpose

Two rules are added to the request and checkout paths. A borrower holds at most 3 active loans, with Pending requests counted (BR-10). A borrower with any overdue loan cannot make new requests, and no checkout is made for them (BR-11).

### 1.2 Components

| Component | File | Responsibility |
| --- | --- | --- |
| Limit rules | `server/src/loans/limits.ts` (new) | `MAX_ACTIVE_LOANS = 3`. One function per check, each reading through the caller's transaction. The overdue check is a count of the borrower's `ACTIVE` loans with `dueDate < bangkokToday(now)` in the `where` clause, using `bangkokToday` from `server/src/loans/overdue.ts` (F-10), as the `overdue=true` filter does. |
| Request service | `server/src/requests/service.ts` | `submit` applies the rules after the BR-04 check and before the copy availability check. |
| Checkout service | `server/src/checkout/service.ts` | `checkout` applies the rules after the request is found, locked, and still Pending. |
| UI | none | The existing message area on the request page and the copy dialog already show the API message. |

### 1.3 Rules

- Both rules run inside the transaction that holds the borrower row lock (SDS 2.5), so of two parallel requests by a borrower with 2 slots used, only one passes. A checkout turns a Pending request into an active loan and leaves the borrower's total unchanged, so a request and a checkout need no such guarantee against each other.
- Each path reads the injected clock once. Request creation uses that `now` for the overdue check and `createdAt`. Checkout uses it for the overdue check, the decision time and the due date. History rows are not covered: the F-07 recorder reads the clock itself, and this feature does not change it.
- Request creation checks in this order: the equipment type exists (404), BR-04 duplicate (409 `DUPLICATE_REQUEST`), BR-11 overdue (409 `HAS_OVERDUE_LOAN`), BR-10 limit (409 `LOAN_LIMIT_REACHED`), then copy availability (409 `NO_AVAILABLE_COPY`). The first failing check gives the response.
- Checkout checks in this order: the request is in an assigned lab (404), it is still Pending (409 `INVALID_STATUS`), BR-11 (409 `HAS_OVERDUE_LOAN`), BR-10 (409 `LOAN_LIMIT_REACHED`), then the F-04 copy checks. "Still Pending" is the existing conditional update to `FULFILLED`, so a BR-11 or BR-10 refusal after it relies on the transaction rolling that update back.
- BR-10 on request: refused when active loans plus Pending requests already total 3 or more.
- BR-10 on checkout: refused when the borrower already has 3 active loans. Pending requests do not count, because the request being fulfilled is one of them.
- BR-11 on checkout: refused when the borrower has any overdue loan. Overdue is the F-10 rule with the injected clock.
- A refused request or checkout changes nothing: no new request or loan, no copy change, no history. A refused checkout leaves the request Pending.
- Returning the overdue loan (F-09) lifts the block at the next request or checkout, if no other loan of the borrower is overdue.
- Requests created before this change can put a borrower over 3 in total. They are not changed. The request rule refuses new ones, and the checkout rule allows a checkout while active loans are below 3.
- No migration and no stored value. Both rules are calculated inside the transaction.
- The seed creates one sample loan for `borrower3@example.com` through the request and checkout services. It is created only while no loan exists, so these rules don't stop the seed. Once that loan is past its due date, this account is blocked until the loan is returned.

## 2. API specification

| Method and path | Change | New errors |
| --- | --- | --- |
| `POST /api/requests` | Applies BR-11 and BR-10 | 409 `HAS_OVERDUE_LOAN`, 409 `LOAN_LIMIT_REACHED` |
| `POST /api/custodian/requests/:id/checkout` | Applies BR-11 and BR-10 | 409 `HAS_OVERDUE_LOAN`, 409 `LOAN_LIMIT_REACHED` |

Messages: "You have an overdue loan. Return it before you borrow more." and "You already have 3 active loans or Pending requests."

## 3. UI specification

No new UI. The request form and the checkout dialog already show the API message for these errors.

## 4. Acceptance criteria

| AC | Requirements | Observable outcome |
| --- | --- | --- |
| AC-F11-01 | BR-10 | With 2 active loans and 1 Pending request, a request for a fourth type is refused with 409 `LOAN_LIMIT_REACHED`. With 2 in total, it is accepted. |
| AC-F11-02 | BR-10 | A checkout for a borrower with 3 active loans is refused with 409 `LOAN_LIMIT_REACHED`. With 2 active loans and 2 Pending requests it is accepted. |
| AC-F11-03 | BR-11, NFR-08 | A borrower with an overdue loan is refused a new request with 409 `HAS_OVERDUE_LOAN`. A loan due today in Asia/Bangkok is not overdue, so it does not block. It blocks from the next Bangkok midnight. |
| AC-F11-04 | BR-11 | A checkout for a borrower with an overdue loan is refused with 409 `HAS_OVERDUE_LOAN`, and the request stays Pending. |
| AC-F11-05 | BR-11 | After the overdue loan is returned, the borrower can request again. |
| AC-F11-06 | BR-10, NFR-05 | Parallel requests for different types by a borrower with 2 slots used give exactly one 201. |

## 5. Test specifications

| Test | AC | Level | Precondition or input | Action | Expected result |
| --- | --- | --- | --- | --- | --- |
| TEST-F11-01 | AC-F11-01 | API, DB | 2 active loans, then 1 active and 1 Pending, then 3 total | Request a new type each time | 201 at 2 in total, 409 `LOAN_LIMIT_REACHED` at 3. No new row on 409. |
| TEST-F11-02 | AC-F11-02 | API, DB | 3 active loans and a Pending request, then 2 active loans and 2 Pending requests. The API refuses to create either state once BR-10 applies, so the fixture writes these rows directly with Prisma | Checkout | 409 `LOAN_LIMIT_REACHED` with the request still Pending, then 201 |
| TEST-F11-03 | AC-F11-03 | API, DB | An active loan due yesterday (Bangkok), one due today, and the one due today again with the clock at 00:30 Bangkok on the next day | Request | 409 `HAS_OVERDUE_LOAN` with no new request or history row, then 201, then 409 |
| TEST-F11-04 | AC-F11-04 | API, DB | An overdue loan and a Pending request | Checkout | 409 `HAS_OVERDUE_LOAN`. Request Pending, no loan, copy Available, no history row. |
| TEST-F11-05 | AC-F11-05 | API | An overdue loan | Request (409), return the loan (F-09), request again | 409, 200, 201 |
| TEST-F11-06 | AC-F11-06 | API | 2 slots used, 5 different types with copies | 5 parallel requests | Exactly one 201 and four 409 `LOAN_LIMIT_REACHED` |

## 6. SR rules

SR-02 (error shape).

## 7. Definition of Done

- Contract committed before tests, tests failing before implementation.
- TEST-F11-01 to TEST-F11-06 executed and passing. Lint, format, build, existing tests pass.
- Contract reviewed by the teammate before the tests and code are committed. Code reviewed in its own pull request, then merged into `sprint-2` (both pending).
