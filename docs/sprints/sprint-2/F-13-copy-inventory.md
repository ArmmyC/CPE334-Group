# F-13 Copy Inventory Management

Product: Lab Equipment Borrowing System
Issue: #60
Owner: @Bank848. Reviewer: @ArmmyC (pending).
Requirements: FR-16 (add, retire), FR-17 (history), BR-08 (Retired), BR-12 (create path), BR-15
Depends on: F-06 copy status (merged), F-07 history recording (merged), F-12 equipment types (merged into `sprint-2`)
Sources: [SRS](../../srs.md) FR-16, BR-08, BR-12, BR-15, D-08; [System-Level SDS](../../system-sds.md) sections 2.5, 3.2, 4.1, 4.2, 5.1 to 5.3, 7.4; [F-06 contract](../sprint-1/F-06-copy-status.md)

## Version history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 0.1 | 2026-11-22 | Bank848 with Claude | First contract, written before tests. Not yet reviewed by the teammate. |
| 0.2 | 2026-11-29 | Bank848 with Claude | Opened for review on its own branch from `sprint-2`, before any code on this branch. A prototype of the tests and code was written on `feature/sprint-2-core` before any teammate review; it is not part of this change. Updated: Issue #60 and dependencies; the duplicate tag message shows above the form (SDS 4.2); the service maps `P2002` to `DUPLICATE_ASSET_TAG`; 401, 403 and 503 in the API table; both writes handle an unreadable answer; the 409 messages for a retired copy; retire against checkout and against a status switch; the page keeps "Cannot change"; two known limits. |
| 0.3 | 2026-11-29 | Bank848 with Claude | Changes from ArmmyC's review of 0.2: each Pending request in TEST-F13-06 belongs to a different borrower with no other loans, so the F-11 loan limit cannot decide the race; the code PR also updates the message in the F-06 contract; FR-17 added to the requirements line. |

## 1. Feature-Level SDS

### 1.1 Purpose

A custodian adds copies to an equipment type in an assigned lab, each with an asset tag that is unique in the whole system, and retires copies that are no longer in use. A retired copy is final. Both changes write history (F-07).

### 1.2 Components

| Component | File | Responsibility |
| --- | --- | --- |
| Shared schemas | `shared/src/copies.ts` | `changeableCopyStatusSchema` accepts `RETIRED`. New `createCopySchema` `{ equipmentTypeId, assetTag }`. |
| Copy service | `server/src/copies/service.ts` | New `create(custodianId, body)`. `changeStatus` also retires an Available or In maintenance copy. |
| Routes | `server/src/copies/routes.ts`, `server/src/routes.ts` | New `POST /api/custodian/copies`, custodian only. `PATCH /api/custodian/copies/:id` accepts `RETIRED`. |
| API client | `client/src/api.ts` | New `createCopy`. `createCopy` and `changeCopyStatus` read a 2xx with `readAnswer`, so a saved change with an unreadable body gives `UNREADABLE_ANSWER`. |
| UI | `client/src/CopiesPage.tsx` | An add copy form and a Retire action with a confirmation step. |

No migration: `asset_tag` already has a unique index and `RETIRED` is already a copy status.

### 1.3 Rules

- Scope (BR-15, D-08): a copy can be added only to a type in an assigned lab, and retired only in an assigned lab. A type or copy outside that scope returns the same 404 as a missing one. The copy's lab is the lab of its type.
- A new copy starts as Available. In one transaction the service checks the type's scope, inserts the copy, and writes one history entry: copy, no old status, new status Available, the custodian as actor.
- `assetTag` is trimmed, then 1 to 50 characters. It is unique across all labs (BR-12) by exact match after trimming. The unique index decides: the service maps `P2002` to 409 `DUPLICATE_ASSET_TAG`, and nothing is written, history included. Parallel creates with one tag give one 201.
- Retire (BR-08): Available or In maintenance can become Retired. An On loan copy is refused with 409 `INVALID_STATUS`, "A copy that is on loan cannot be changed." Retired is final: retiring it again gives 409 `INVALID_STATUS`, "This copy already has that status.", and any other target gives 409 `INVALID_STATUS`, "This copy cannot be changed to that status."
- To retire, the service reads the copy's status, then updates only if the status is still the one it read. The history entry therefore holds the real old status. If another change commits in between (a second retire, a checkout, or a switch between Available and In maintenance), no row is updated and the answer is 409 `INVALID_STATUS` with the message for the status the copy has now. Two parallel retires give one 200, one 409 and one history entry. A retire and a checkout of the same copy never both succeed.
- A retired copy stays in the custodian list as Retired, is not counted as available (F-02) and cannot be checked out (F-04).
- `ON_LOAN` stays refused as a target with 400. The 400 message for a bad target becomes "Choose Available, In maintenance, or Retired." This changes F-06: TEST-F06-02 and the other F-06 assertions of the old message (in `server/tests/copy-status.test.ts`) are updated to the new message in the code PR, not removed, and that PR says why. The same PR also updates the message in the error table of the [F-06 contract](../sprint-1/F-06-copy-status.md) and adds a version row there that names F-13. The client test only stubs the old text, so it stays.
- Interactive transactions use `maxWait` 5000 ms and `timeout` 10000 ms (SDS 2.5). A timeout gives 503 `SERVICE_BUSY` and changes nothing.

### 1.4 Known limits

- Tags are compared by exact match, so "EMB-1" and "emb-1" are two different tags.
- A wrong asset tag cannot be edited or deleted in Sprint 2. The custodian can retire that copy, and its tag stays taken.

## 2. API specification

| Method and path | Access | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| `POST /api/custodian/copies` | Custodian | `{ equipmentTypeId, assetTag }` | 201 the copy in the F-06 list shape, status `AVAILABLE` | 400 `VALIDATION_ERROR` with `fields`, 401, 403 borrower, 403 `INVALID_ORIGIN`, 404 `NOT_FOUND` (type missing or in another lab), 409 `DUPLICATE_ASSET_TAG`, 503 `SERVICE_BUSY` |
| `PATCH /api/custodian/copies/:id` | Custodian | `{ status }` with `AVAILABLE`, `IN_MAINTENANCE` or `RETIRED` | 200 the copy | 400 `VALIDATION_ERROR` with `fields.status`, 401, 403 borrower, 403 `INVALID_ORIGIN`, 404 `NOT_FOUND`, 409 `INVALID_STATUS`, 503 `SERVICE_BUSY` |

The duplicate tag message is "This asset tag is already in use." A missing type gives "Equipment type not found." `equipmentTypeId` is a positive integer in the 32-bit range; anything else is a 400 on that field.

## 3. UI specification

| Area | Specification |
| --- | --- |
| Add form | On `/custodian/copies`: an equipment type select, filled from `GET /api/custodian/equipment-types` (F-12) and labelled with type and lab, and an asset tag field. The form checks the shared schema before it sends, and `fields` messages show next to the inputs. The button is disabled while the request is in flight. With no type in an assigned lab, the page shows "Add an equipment type before you add copies." instead of the form. |
| Add result | Success shows "Added <asset tag>.", clears the tag field and reloads the list. A 409 shows the API `message` above the form (SDS 4.2) and keeps the typed tag. A 404 shows "Equipment type not found." above the form and reloads the types. |
| Retire | An Available or In maintenance copy also has a "Retire" button. It asks "Retire <asset tag>? This cannot be undone." and sends nothing until Confirm. Success shows "<asset tag> is now Retired." On loan and Retired copies keep "Cannot change". |
| Errors | As the page does today: a 401 checks the session again, a 409 shows the API `message` and reloads the list, and "Could not reach the server." is only for a request that gets no usable answer. An unreadable 2xx shows the API client's unreadable message and reloads the list, because the change was saved. If the type list cannot load, the add form area shows the error with Retry and the copy list still works. |

## 4. Acceptance criteria

| AC | Requirements | Observable outcome |
| --- | --- | --- |
| AC-F13-01 | FR-16 | A custodian adds a copy to a type in an assigned lab. It is Available, appears in the copy list, and counts in the catalog `availableCount`. |
| AC-F13-02 | FR-17 | The add writes one history entry: no old status, new status Available, the custodian as actor, the lab of the type. |
| AC-F13-03 | BR-12 | A duplicate asset tag, in the same lab or another, returns 409 and creates nothing. Parallel creates with one tag give one 201. An empty or 51-character tag returns 400. |
| AC-F13-04 | BR-15 | Adding to a type in another lab, retiring a copy in another lab, and a missing type or copy return 404 and change nothing. A borrower gets 403 and no session gets 401. |
| AC-F13-05 | BR-08 | Available and In maintenance copies can be retired, with one history entry each holding the real old status. |
| AC-F13-06 | BR-08 | An On loan copy and a Retired copy cannot be retired. A Retired copy cannot be changed to any status. Nothing is written. |
| AC-F13-07 | BR-08 | Two parallel retire requests for one copy give one 200, one 409 and one history entry. A parallel retire and checkout of one copy never both succeed. |
| AC-F13-08 | FR-16, BR-08 | A retired copy is not counted as available and is not offered at checkout. |
| AC-F13-09 | FR-16, SDS 4.2 | The page adds a copy, shows the duplicate tag message above the form, retires a copy only after confirmation, and shows the empty, load error, 401 and unreadable answer states from section 3. |

## 5. Test specifications

| Test | AC | Level | Precondition or input | Action | Expected result |
| --- | --- | --- | --- | --- | --- |
| TEST-F13-01 | AC-F13-01, AC-F13-02 | API, DB | Custodian assigned to Lab A, a type with 1 Available copy | POST a valid copy with spaces around the tag | 201, status `AVAILABLE`, tag trimmed, in the list, catalog count 2. One history row with null old status, `AVAILABLE`, the custodian and the lab. |
| TEST-F13-02 | AC-F13-03 | API, DB | A copy tagged "A-1" in Lab A, and types in Lab A and an assigned Lab C | Add "A-1" to both. Empty, 50 and 51 character tags. 5 parallel adds of one new tag | 409 `DUPLICATE_ASSET_TAG` twice with no new row or history. 400 for empty and 51, 201 for 50. Parallel: one 201, four 409. |
| TEST-F13-03 | AC-F13-04 | API, DB | Labs A (assigned) and B | Add to a type in B and to a missing type. Retire a copy in B and a missing copy. Repeat one call as a borrower and with no session | 404 each, no row, no history, the copy unchanged. 403, 401. |
| TEST-F13-04 | AC-F13-05 | API, DB | One Available and one In maintenance copy | PATCH each to `RETIRED` | 200, status `RETIRED`, one history row each with the real old status |
| TEST-F13-05 | AC-F13-06 | API, DB | An On loan copy and a Retired copy | PATCH On loan to `RETIRED`. PATCH Retired to `RETIRED`, `AVAILABLE`, `IN_MAINTENANCE`. PATCH to `ON_LOAN` | 409 `INVALID_STATUS` with the messages in 1.3. 400 for `ON_LOAN` with the new message. No history. |
| TEST-F13-06 | AC-F13-07 | API, DB | One Available copy. Then 10 Available copies, each with a Pending request from a different borrower who has no other loans | 5 parallel retires of the first copy. For each other copy, one retire and one checkout in parallel | One 200, four 409, one history row. In every pair exactly one succeeds, and the copy ends Retired or On loan to match. |
| TEST-F13-07 | AC-F13-08 | API | A type with one Available copy and a Pending request | Retire the copy, read the catalog and the available copies for the request, then try to check it out | Catalog count 0, the copy is not offered, checkout gets 409 `COPY_NOT_AVAILABLE`. |
| TEST-F13-08 | AC-F13-09 | UI | Page with stubbed API | Add a copy. Add a duplicate tag. Retire, cancel, retire, confirm. No types. Type list failure. 401 and unreadable 2xx on a write | POST with the body and list reloaded. The 409 message above the form. Cancel sends nothing, Confirm sends `PATCH` `RETIRED`. Each state shows as in section 3. |

## 6. SR rules

SR-01 (the new route is custodian only in the route table, checked by the AC-SR01-01 test). SR-02 (error shape and UI states). SR-03 (no migration: the unique asset tag index already exists). SR-06 (the copy service tests include the history entry).

## 7. Definition of Done

- Contract committed before tests, tests failing before implementation.
- TEST-F13-01 to TEST-F13-08 executed and passing. TEST-F06-02 and the other F-06 message assertions updated and passing. Lint, format, build, existing tests pass.
- Teammate review and merge into `sprint-2` (pending).
