# F-19 Inventory Summary

Product: Lab Equipment Borrowing System
Issue: #66
Owner: @Bank848. Reviewer: @ArmmyC (pending).
Requirements: FR-21, BR-09, BR-15, NFR-03
Depends on: F-05 active loans (merged), F-10 overdue rule (merged), F-13 copy inventory (merged)
Sources: [SRS](../../srs.md) FR-21, BR-09, BR-15, NFR-03, [System-Level SDS](../../system-sds.md) sections 4.2, 5.1, 5.2, 8, [F-10 contract](../sprint-2/F-10-overdue-status.md)

## Version history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 0.1 | 2026-11-22 | Bank848 with Claude | First contract, written before tests. Contract only, not implemented in this round. Not yet reviewed by the teammate. |
| 0.2 | 2026-11-22 | Bank848 with Claude | Implemented. `from` and `to` are each optional: `to` defaults to today in Bangkok and `from` to 29 days before `to` (30 days inclusive). A reversed or over-long range is a 400 on field `to`. Figures use three grouped SQL queries for all assigned labs. |
| 0.3 | 2026-11-29 | Bank848 with Claude | Opened for review on its own branch from `sprint-3`, before any code on this branch. A prototype of the tests and code was written on `feature/sprint-2-core` before any teammate review; 0.2 describes that prototype, and it is not part of this change. Updated: Issue #66, owner (the earlier header named the wrong person; the plan lists @Bank848), dependencies and component paths. New: the accepted years, the range limit stated exactly, what one given date does, the query messages, no 503, a known limit of the separate reads, the empty date input, the disabled Apply button and the 401 check. SR-08 is removed, because NFR-14 names only the catalog and the request list. TEST-F19-03, 05 and 06 are more exact. |
| 0.4 | 2026-12-02 | Bank848 with Claude | Implemented on `feature/f19-inventory-summary`. Tests were written first and failed (server and page), then the API, the page and the navigation link made them pass. TEST-F19-06 also covers an empty date input, the disabled Apply button and the 401 session check. TEST-E2E-F19 reads the page in a browser. The code review of the pull request is pending. |

## 1. Feature-Level SDS

### 1.1 Purpose

For each assigned lab, a custodian sees copies by status, the number of active loans, the number of overdue loans, and the 5 equipment types with the most checkouts in a chosen date range.

### 1.2 Components

| Component | File | Responsibility |
| --- | --- | --- |
| Summary service | `server/src/summary/service.ts` | The assigned labs, then one grouped query per figure for all of them. No query inside a loop. |
| Summary route | `server/src/summary/routes.ts` | `GET /api/custodian/summary`, `CUSTODIAN` only. Query check with `checkQuery` (`server/src/http/query.ts`). The custodian comes from the session. |
| Overdue rule | `server/src/loans/overdue.ts` (F-10) | `bangkokToday(now)`: a loan is overdue when its due date is before it. The clock is read once per request. |
| Shared schemas | `shared/src/summary.ts` | The query (`from`, `to`) and response schemas, and the range check. |
| API client | `client/src/api.ts` | `fetchSummary(range?)`. |
| UI | `client/src/SummaryPage.tsx`, `App.tsx` | `/custodian/summary` with a "Summary" link in the custodian navigation: a card per lab, a date range, and a top-5 table. |

### 1.3 Rules

- `from` and `to` are calendar dates in Asia/Bangkok, both inclusive, written `YYYY-MM-DD`. The date must exist, and the year is from 1000 to 9999.
- Both are optional. `to` defaults to today in Bangkok and `from` to 29 days before `to`, 30 days inclusive. The checks below use the dates after the defaults are filled in, so `from` alone can also be refused.
- `from` must not be after `to`, and `to` minus `from` is at most 366 days (367 calendar dates). A reversed range gives "From must be on or before To." and a longer one "The range can be at most 367 days.", both in `fields.to`.
- A value that is not such a date, including a repeated parameter, gives "From must be a date as YYYY-MM-DD." or "To must be a date as YYYY-MM-DD." in that field. Any other parameter gives "Unknown parameter.". All of these are 400 `VALIDATION_ERROR`.
- The range applies only to the top types. Copy counts, active loans and overdue loans are the state at the time of the request.
- A checkout counts by the Bangkok date of `checked_out_at`. Returned loans count too, because the range is about checkouts.
- Overdue uses the F-10 rule (BR-09), calculated on read: an Active loan whose due date is before today in Bangkok.
- Copy counts cover all four statuses, including Retired, and a status with no copy is 0.
- The top 5 of a lab are ordered by checkouts descending, then type name ascending. Types with no checkouts in the range are left out.
- Only assigned labs are read (BR-15), ordered by name. A custodian with no assignment gets `labs: []`, with the range.
- Reads only, no transaction and no migration. Known limit: the figures come from separate queries, so a checkout or return that happens during the request can show in one figure and not yet in another.

## 2. API specification

| Method and path | Access | Query | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET /api/custodian/summary` | Custodian | `from`, `to` | 200 `{ range: { from, to }, labs: [{ lab, copies: { AVAILABLE, ON_LOAN, IN_MAINTENANCE, RETIRED }, activeLoans, overdueLoans, topTypes: [{ equipmentType, checkouts }] }] }` | 400 `VALIDATION_ERROR`, 401, 403 borrower |

`lab` and `equipmentType` are `{ id, name }`. `range` is the range that was used, after the defaults.

## 3. UI specification

| Area | Specification |
| --- | --- |
| Cards | One card per lab, headed by the lab name: the four copy counts, active loans, overdue loans (in the warning colour when above 0, always with its label), and the table "Most borrowed equipment types" with equipment type and checkouts. With no rows the card says "No checkouts in this range.". |
| Range | From and To date inputs and an Apply button. The first request sends no dates, and the inputs show the range of the answer. An empty input is left out of the request, so the default applies. Apply is disabled while its request is in flight (SDS 4.2). |
| Refused range | A 400 shows the messages from `fields`. The cards of the last good answer stay. |
| States | Loading, "No assigned labs.", and error with Retry follow SR-02. Another failure of Apply also keeps the cards and shows the API message. A 401 checks the session again, so an ended session goes to the Log in page (SDS 4.2). |

## 4. Acceptance criteria

| AC | Requirements | Observable outcome |
| --- | --- | --- |
| AC-F19-01 | FR-21 | Copy counts per status match the database for each assigned lab. |
| AC-F19-02 | FR-21, BR-09 | Active and overdue loan counts match, with the due date itself not overdue. |
| AC-F19-03 | FR-21 | The top 5 follows the range, the tie rule, and counts returned loans. |
| AC-F19-04 | BR-15, NFR-03 | Other labs never appear. A borrower gets 403, no session 401. |
| AC-F19-05 | SR-02, SDS 5.1 | A value that is not an accepted date, a repeated or unknown parameter, a reversed range, or `to` more than 366 days after `from` returns 400 `VALIDATION_ERROR` with the field. |
| AC-F19-06 | FR-21, SR-02, SDS 4.2 | The page shows the cards, the range behaviour and the states of section 3. |

## 5. Test specifications

| Test | AC | Level | Expected result |
| --- | --- | --- | --- |
| TEST-F19-01 | AC-F19-01 | API | Known counts in two labs. |
| TEST-F19-02 | AC-F19-02 | API | Loans due yesterday, today, tomorrow give 1 overdue, 3 active. |
| TEST-F19-03 | AC-F19-03 | API | Seven types with ties give the top 5 in order. A returned loan counts. A checkout at 17:30 UTC counts on the next Bangkok day. With no dates the range is the 30 days ending today. |
| TEST-F19-04 | AC-F19-04 | API | Lab B absent, 403, 401. |
| TEST-F19-05 | AC-F19-05 | API | 400 with the message of 1.3 for `2026-02-30`, `0000-01-01`, a repeated parameter, an unknown one, a reversed range, `from` alone after today, and dates 367 days apart. Dates 366 days apart give 200. |
| TEST-F19-06 | AC-F19-06 | UI | Cards, a range change with Apply disabled while it runs, an empty input left out, a refused range that keeps the cards, "No checkouts in this range.", "No assigned labs.", error with Retry, and the 401 session check. |

## 6. SR rules

SR-01 (the route is `CUSTODIAN`), SR-02 (error shape and UI states), SR-06 (the scope and overdue rules are covered by TEST-F19-02 and TEST-F19-04). Reads only, so no migration (SR-03). No response time is claimed: NFR-14 (SR-08) names the catalog and the request list.

## 7. Definition of Done

- Contract committed before tests, tests failing before implementation.
- TEST-F19-01 to TEST-F19-06 executed and passing. Lint, format, build and existing tests pass.
- Contract reviewed by the teammate before the tests and code are committed. Code reviewed in its own pull request, then merged into `sprint-3` (both pending).
