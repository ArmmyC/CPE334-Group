# F-12 Equipment Type Management

Product: Lab Equipment Borrowing System
Issue: #59
Owner: @Bank848. Reviewer: @ArmmyC (pending).
Requirements: FR-15, BR-05 (1 to 14 days, CR-L7-01), BR-15
Depends on: F-02 catalog (merged)
Sources: [SRS](../../srs.md) FR-15, BR-05, BR-15, D-06, D-08; [System-Level SDS](../../system-sds.md) sections 4.1, 4.2, 5.1 to 5.3

## Version history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 0.1 | 2026-11-22 | Bank848 with Claude | First contract, written before tests. Not yet reviewed by the teammate. |
| 0.2 | 2026-11-29 | Bank848 with Claude | Opened for review on its own branch from `sprint-2`, before any code on this branch. A prototype of the tests and code was written on `feature/sprint-2-core` before any teammate review; it is not part of this change. Updated: Issue #59; loan period 1 to 14 days (CR-L7-01); one shared loan period schema; page route `/custodian/types` as in SDS 4.1; added the order of the checks, the 1 and 14 boundaries, name matching, the header link and the SDS 4.2 states. |

## 1. Feature-Level SDS

### 1.1 Purpose

A custodian creates equipment types and edits them in the labs they are assigned to: name, category, description, and loan period in days (1 to 14). A new loan uses the loan period of the type at checkout. Loans already made keep the due date they were given.

### 1.2 Components

| Component | File | Responsibility |
| --- | --- | --- |
| Loan period schema | `shared/src/catalog.ts` | Exports `loanPeriodDaysSchema` (integer, 1 to 14). `equipmentTypeDetailSchema` and the new schemas both use it, so the shared limit is written once. |
| Shared schemas | `shared/src/equipment-types.ts` (new), `shared/src/index.ts` | `createEquipmentTypeSchema`, `updateEquipmentTypeSchema`, `custodianEquipmentTypeSchema`, `custodianEquipmentTypesResponseSchema`. |
| Service | `server/src/equipment-types/service.ts` (new) | `list`, `create`, `update`. Every query is scoped to the custodian's assigned labs. |
| Routes | `server/src/equipment-types/routes.ts` (new), `server/src/routes.ts` | Three CUSTODIAN routes (section 2). |
| UI | `client/src/EquipmentTypesPage.tsx` (new), `client/src/App.tsx`, `client/src/api.ts` | A page at `/custodian/types` (SDS 4.1) with the list, a create form, and an edit dialog, and an "Equipment types" header link for custodians. |

No migration: the table and the unique (`lab_id`, `name`) index exist from Sprint 1, and the 1 to 14 check comes from the CR-L7-01 migration.

SDS 5.2 lists only `POST` and `PATCH` for custodian equipment types. The page also needs the list of the custodian's labs and types, so this contract adds `GET`. The code change adds that row to SDS 5.2.

### 1.3 Rules

- Scope (BR-15): the custodian sees and changes only types of labs they are assigned to. A create for a lab they are not assigned to, and an edit of a type in another lab, both return 404, so another lab's existence is not revealed.
- The lab of an existing type cannot be changed.
- Fields are trimmed. `name` is 1 to 100 characters, `category` 1 to 50, `description` 1 to 1000, `loanPeriodDays` an integer from 1 to 14 (BR-05). `loanPeriodDays` defaults to 7 on create when omitted. It is required on edit.
- The name is unique inside a lab, compared after trimming and case-sensitively, as the unique index does. A second type with the same name in the same lab returns 409 `DUPLICATE_NAME`, on create and on edit. The same name in another lab is allowed. The 409 comes from the unique index, so two parallel requests cannot both succeed.
- Order of the checks: on edit, an id in the path that is not a valid integer id is 404 first, then the body is validated (400), then the type is looked up in the custodian's labs (404), then the name is checked by the write (409). On create, the body is validated (400), then the lab assignment (404), then the name (409).
- An edit that changes nothing is accepted (200).
- Changing the loan period does not change any existing loan or its due date.
- Equipment types are not deleted in Sprint 2. Status history (F-07) covers requests, loans, and copies, so type changes are not recorded in it.

## 2. API specification

| Method and path | Access | Request | Success | Errors |
| --- | --- | --- | --- | --- |
| `GET /api/custodian/equipment-types` | CUSTODIAN | none | 200 `{ labs: [{ id, name }], items: [{ id, name, category, description, loanPeriodDays, lab: { id, name } }] }`, labs the custodian is assigned to and their types, ordered by lab name, type name | 400 for a query parameter |
| `POST /api/custodian/equipment-types` | CUSTODIAN | `{ labId, name, category, description, loanPeriodDays? }` | 201 the item | 400 `VALIDATION_ERROR` with `fields`, 404 `NOT_FOUND` (lab not assigned), 409 `DUPLICATE_NAME` |
| `PATCH /api/custodian/equipment-types/:id` | CUSTODIAN | `{ name, category, description, loanPeriodDays }` | 200 the item | 400, 404 `NOT_FOUND` (missing or another lab), 409 `DUPLICATE_NAME` |

A BORROWER gets 403 and a request with no session gets 401 from the route table (SR-01).

## 3. UI specification

A custodian page "Equipment types" at `/custodian/types` lists the types by lab with the loan period, a create form (lab select, name, category, description, loan period), and an Edit button per row that opens a dialog with the same fields (lab not editable). Validation messages from `fields` show next to the inputs. After a save the list refreshes and a notice says "Saved." A 409 shows "A type with this name already exists in this lab." on the name field. Loading, empty, load error with Retry, 401 and disabled submit buttons follow SDS 4.2.

## 4. Acceptance criteria

| AC | Requirements | Observable outcome |
| --- | --- | --- |
| AC-F12-01 | FR-15 | A custodian creates a type in an assigned lab and it appears in the catalog (F-02) with 0 available copies. |
| AC-F12-02 | FR-15 | A custodian edits name, category, description, and loan period of a type in an assigned lab. |
| AC-F12-03 | BR-05 | Loan periods 1 and 14 are accepted. A period below 1 or above 14, or not an integer, returns 400 with a field message and nothing changes. An omitted period on create becomes 7. |
| AC-F12-04 | BR-15 | Create in an unassigned lab and edit of a type in another lab return 404 and change nothing. The list shows only assigned labs. |
| AC-F12-05 | FR-15 | A duplicate name in one lab returns 409 `DUPLICATE_NAME` on create and edit. The same name in another lab is accepted. Parallel creates with one name give one 201 and the rest 409. |
| AC-F12-06 | FR-15 | A new loan made after the edit gets a due date from the new period. An existing loan keeps its due date. |
| AC-F12-07 | FR-15 | The page lists types, creates, edits, and shows validation and duplicate messages. |

## 5. Test specifications

| Test | AC | Level | Precondition or input | Action | Expected result |
| --- | --- | --- | --- | --- | --- |
| TEST-F12-01 | AC-F12-01 | API, DB | Custodian assigned to Lab A | POST a valid type, then GET the catalog | 201 with the fields. The catalog lists it with `availableCount` 0. |
| TEST-F12-02 | AC-F12-02 | API, DB | A type in Lab A | PATCH all four fields | 200 with the new values. The row has them. |
| TEST-F12-03 | AC-F12-03 | API | Same | On create and edit: periods 1 and 14; periods 0, 15, 7.5, "7"; omitted period on create; empty or 101-character name | 1 and 14 are saved. The invalid values get 400 `VALIDATION_ERROR` with the field named and no row is created or changed. Omitted period on create gives 7. |
| TEST-F12-04 | AC-F12-04 | API, DB | Labs A (assigned) and B (not) | POST with lab B. PATCH a type of lab B. GET | 404 twice with no change. The list has only lab A. |
| TEST-F12-05 | AC-F12-05 | API, DB | Type "Scope" in Lab A | Create "Scope" in Lab A. Rename another type to "Scope". Create "Scope" in Lab C. 5 parallel creates of one new name | 409 `DUPLICATE_NAME` twice, 201 for Lab C. Parallel: one 201, four 409. |
| TEST-F12-06 | AC-F12-06 | API | A type with period 7 and an active loan due on day 7 | PATCH period to 10, then check out a new request | The old loan keeps its due date. The new loan is due 10 days after checkout. |
| TEST-F12-07 | AC-F12-07 | UI | Page with stubbed API | Create with a duplicate name. Edit a type. Enter period 15 | The 409 message is on the name field. The edit calls PATCH and the list refreshes. The 400 field message shows. |

## 6. SR rules

SR-01 (access: three new routes in the route table, checked by the AC-SR01-01 test). SR-02 (error shape). SR-03 (no migration: the unique name index and the 1 to 14 check already exist).

## 7. Definition of Done

- Contract committed before tests, tests failing before implementation.
- TEST-F12-01 to TEST-F12-07 executed and passing. Lint, format, build, existing tests pass.
- Teammate review and merge into `sprint-2` (pending).
