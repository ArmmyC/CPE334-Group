# F-17 Search and Filter

Product: Lab Equipment Borrowing System
Issue: #64
Owner: @Bank848. Reviewer: @ArmmyC (pending).
Requirements: FR-19, BR-15, NFR-03
Depends on: F-02 catalog, F-04 checkout, F-05 active loans, F-10 overdue filter (merged into `sprint-2`), F-12 equipment types (merged into `sprint-2`)
Sources: [SRS](../../srs.md) FR-19, BR-15; [System-Level SDS](../../system-sds.md) sections 4.2, 5.1, 5.2

## Version history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 0.1 | 2026-11-22 | Bank848 with Claude | First contract, written before tests. Not yet reviewed by the teammate. |
| 0.2 | 2026-11-23 | Bank848 with Claude | Catalog access is Borrower (as in the route table). The requests list keeps `status=PENDING` as its only status value, because only Pending requests are listed. The page filters use the unfiltered list as the source of their options. |
| 0.3 | 2026-11-29 | Bank848 with Claude | Opened for review on its own branch from `sprint-3`, before any code on this branch. A prototype of the tests and code was written on `feature/sprint-2-core` before any teammate review; it is not part of this change. Updated to the current code: Issue #64, owner (the 0.1 header named the wrong person; the plan has listed @Bank848 since its v0.1), dependencies and component paths; the field messages for refused parameters; repeated parameters; the length limit of `category`; the existing catalog test that has to change; empty sentences next to the F-10 filter; a filtered reload after checkout or return; 401, 403 and 503; two known limits. |
| 0.4 | 2026-11-29 | Bank848 with Claude | Changes from ArmmyC's review of 0.3: owner line is @Bank848 with no reassignment; the author of 0.1 and 0.2 is named; 1.3 says how "filter by status" is met; TEST-F17-01 also checks `_`. Also from the review: the custodian Lab control takes its options from the F-12 list of assigned labs, and TEST-F17-03 combines `overdue=true` with `labId`. |

## 1. Feature-Level SDS

### 1.1 Purpose

Borrowers search and filter the catalog by name, category, lab, and availability. Custodians filter their pending requests and active loans by status, lab, and borrower. Filtering is done by the API in the query, not in the page.

### 1.2 Components

| Component | File | Responsibility |
| --- | --- | --- |
| Catalog query | `server/src/catalog/` | Adds `q`, `category`, `labId`, `available` to `GET /api/equipment-types`. |
| Custodian queries | `server/src/checkout/`, `server/src/loans/` | Adds `labId` and `borrowerId` (and `status` for requests) to the custodian lists. |
| Shared schemas | `shared/src/` | Strict query schemas, one per list. `custodianLoansQuerySchema` in `shared/src/loans.ts` gains `labId` and `borrowerId`. |
| API client | `client/src/api.ts` | The three list calls send the chosen filters and leave out the ones that are off. |
| UI | `CatalogPage.tsx`, `PendingRequestsPage.tsx`, `ActiveLoansPage.tsx` | A filter bar per page. |

### 1.3 Rules

- `q` is a case-insensitive substring match on the type name. It is trimmed, 1 to 100 characters, and `%`, `_`, and `\` match as literal characters.
- `category` is an exact match, trimmed, 1 to 50 characters (the F-12 limit). `labId` is an exact match. `available=true` keeps types with at least one Available copy, and it is the only accepted value.
- A lab with no matching type is left out of the catalog answer. If nothing matches, the answer is `{ "items": [] }`.
- Filters combine with AND. No filter returns the full list as today.
- Custodian filters are added to the assigned-lab scope in the same query, so they can only narrow it (BR-15). A `labId` or `borrowerId` outside the scope returns an empty list, not a 404 and not other labs' rows. A borrower with rows in an assigned lab and in another lab shows only the assigned-lab rows.
- `overdue=true` (F-10) combines with the other loan filters.
- `labId` and `borrowerId` are digits only, from 1 to 2147483647.
- An unknown parameter, a repeated parameter, a bad id, or a bad value returns 400 `VALIDATION_ERROR` with `fields`.
- Field messages for unknown parameters stay as they are today: "This parameter is not supported." on the catalog routes and "Unknown parameter." on the custodian lists. The existing messages "Use status=PENDING.", "Use status=ACTIVE." and "Use overdue=true." stay.
- `GET /api/equipment-types/:id` still refuses every query parameter.
- No migration. `status` keeps one value per list, because the requests list shows only Pending requests and the loans list shows only Active loans.
- This is how FR-19 "filter by status" is met: each custodian list holds one stored status, and the status a custodian filters loans by is overdue (F-10, `overdue=true`). The pages have no other status control.

## 2. API specification

| Method and path | Access | Query | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET /api/equipment-types` | Borrower | `q`, `category`, `labId`, `available` | 200 same shape as F-02 | 400, 401, 403, 503 |
| `GET /api/custodian/requests` | Custodian | `status` (only `PENDING`), `labId`, `borrowerId` | 200 same shape as F-04 | 400, 401, 403, 503 |
| `GET /api/custodian/loans` | Custodian | `status`, `overdue`, `labId`, `borrowerId` | 200 same shape as F-05, with `overdue` from F-10 | 400, 401, 403, 503 |

## 3. UI specification

A search box and Category, Lab, and "Available only" controls above the catalog. A Lab and a Borrower control above each custodian list. The catalog's Category and Lab options and the custodian pages' Borrower options come from the first, unfiltered answer of the page, so they stay when a filter returns nothing. The custodian pages' Lab options are the assigned labs from `GET /api/custodian/equipment-types` (F-12, field `labs`). If that request fails, the Lab control stays disabled and the list still works. When a search, category, lab, borrower, or "Available only" filter is on and the answer is empty, the page shows "Nothing matches these filters." with a "Clear filters" button. With no filter on, each page keeps its current empty sentence. On Active loans, "Overdue only" on its own keeps "No overdue loans in your labs.", and "Clear filters" also turns it off.

The search is sent when the borrower submits the search form, not on every key press. An empty search box leaves `q` out.

Loading, error with Retry, and the 401 redirect follow System-Level SDS 4.2. A reload after checkout, rejection, or return keeps the chosen filters.

Known limits:

- The options come from the last unfiltered answer. While a filter stays on, an option can stay after its last row is gone (choosing it shows the empty sentence), and a new catalog category or lab, or a new borrower, appears only after an unfiltered load. This does not apply to the custodian Lab control.
- Borrowers are listed by name. Two borrowers with the same name look the same in the control, although each option sends its own `borrowerId`.

## 4. Acceptance criteria

| AC | Requirements | Observable outcome |
| --- | --- | --- |
| AC-F17-01 | FR-19 | `q=SCOPE` finds "Oscilloscope" and "oscilloscope" alike. A `%` in `q` matches only a literal `%`. |
| AC-F17-02 | FR-19 | `category`, `labId`, and `available=true` each narrow the catalog and combine with AND. |
| AC-F17-03 | FR-19, BR-15 | A custodian filters requests and loans by status, lab, and borrower and never sees a lab outside the assignment, even with a foreign `labId`. |
| AC-F17-04 | SR-02 | A bad value, a repeated parameter, or an unknown parameter returns 400 `VALIDATION_ERROR` with `fields`. |
| AC-F17-05 | FR-19, SR-02 | The pages send the filters, show the empty sentence, and "Clear filters" restores the full list. |

## 5. Test specifications

| Test | AC | Level | Precondition or input | Expected result |
| --- | --- | --- | --- | --- |
| TEST-F17-01 | AC-F17-01 | API | Types "Oscilloscope", "Logic analyzer", "100% pure kit", "USB_C hub" | `q=scope` and `q=SCOPE` return the first. `q=%` returns only the third. `q=_` returns only the fourth. |
| TEST-F17-02 | AC-F17-02 | API | Types in two labs, categories, with and without Available copies | Each filter and a combination return the exact expected set. |
| TEST-F17-03 | AC-F17-03 | API | Custodian of Lab A, data in Lab B | Each filter returns Lab A rows only. `labId` of Lab B, and the `borrowerId` of a borrower with rows only in Lab B, return an empty list. On loans, `overdue=true` with `labId` of Lab A returns only the overdue Lab A loans. |
| TEST-F17-04 | AC-F17-04 | API | Bad `labId` and `borrowerId`, `available=maybe`, empty and 101-character `q`, 51-character `category`, `labId` given twice, `?x=1` | 400 each with `fields`. |
| TEST-F17-05 | AC-F17-05 | UI | Catalog and custodian lists | Filter calls carry the parameters and leave out the ones that are off. Empty sentence and Clear filters work. A reload keeps the filters. The custodian Lab control lists the assigned labs, and the list still loads when that request fails. |

## 6. SR rules

SR-01 (routes keep their access levels), SR-02 (400 shape and UI states). SR-08 (catalog response time on the deployed application) is measured separately, after a release; this feature adds no response-time claim.

## 7. Definition of Done

- Contract committed before tests, tests failing before implementation.
- The F-02 supporting check "unknown query parameter" sends `?q=arduino` to both catalog routes. `q` becomes valid on the list, so the check sends an unknown name to the list and keeps `q` on the detail route.
- TEST-F17-01 to TEST-F17-05 executed and passing. Lint, format, build, existing tests pass.
- Teammate review and merge into `sprint-3` (pending).
