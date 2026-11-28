# CR-L7-01: Lower the maximum loan period from 30 to 14 days (BR-05)

Version 0.3, 2026-11-29. Status: Approved by the team (see Approval below). Author: Bank848. Review by ArmmyC: see section 7. Lab 7 change request. Issue: #68.

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-11-24 | First change request, written on `feature/sprint-2-core`, committed before the tests and the code there. |
| 0.2 | 2026-11-29 | Moved to its own branch from `sprint-2` (`dcda62d`), which does not have F-12. The create and edit API, the edit form, and their tests are removed from this change. The code and tests were first written on 2026-11-24, before any teammate review. |
| 0.3 | 2026-11-29 | From the PR #71 review: approval line and status, tests that protect unchanged behaviour, and the review record. |

## 1. Original and new rule

| | Rule |
|---|---|
| Original (accepted Sprint 1, SRS v0.5 BR-05) | Allowed loan periods are 1 to 30 days. The default is 7 days. Enforced by `CHECK (loan_period_days BETWEEN 1 AND 30)` from Sprint 1 and by validation on the edit form from Sprint 2. |
| New | Allowed loan periods are 1 to 14 days. The default stays 7 days. |

Reason: a piece of equipment held for up to a month is unavailable to the other borrowers of that type. Two weeks is the longest hold the lab accepts. A custodian who needs a longer hold uses renewal (F-16, one renewal of one loan period). Approval: the Lab 7 handout section 3.1 asks for instructor or TA approval before implementation. Bank848 reported on 2026-11-29 that the TA said the team no longer needs to ask the TA for approval. The team did not record the TA's name or the date of that answer, and there is no written copy. The change is approved by the two team members through the PR #71 review. That approval came after the first code, not before it.

## 2. Scope

In scope: the maximum only. Out of scope: the minimum (1), the default (7), the due date calculation, renewal rules, and the loan history of past loans.

Existing data: an equipment type can already hold a period from 15 to 30 days. The migration lowers every such type to 14 so the new constraint can be added. Only the type changes. A loan that is already active keeps its stored due date, and a returned loan keeps its history. The seed has types of 14 and 3 days, so the seed does not change.

## 3. Behaviour

- Database: `equipment_type_loan_period_days_check` becomes `BETWEEN 1 AND 14`. An insert or update of 15 is refused.
- Read schema (catalog type detail): the number is 1 to 14.
- This base has no API or form that creates or edits an equipment type (that is F-12, not merged). When F-12 is added, its validation and field message must use 1 to 14.
- Renewal (F-16, not merged) will add the type's loan period to the due date, so a renewal will be at most 14 days.

## 4. Boundaries and invalid cases

| Value of `loan_period_days` | Result |
| --- | --- |
| 1 | accepted |
| 14 | accepted |
| 15 | refused by the database check |
| 30 | refused (accepted before this change) |
| 0 | refused as before |
| omitted on insert | 7 |

Access: unchanged. No route or role rule changes.

## 5. Impact table

| Item | Where | Change |
|---|---|---|
| Requirement | SRS BR-05 | 1 to 30 becomes 1 to 14 |
| Features | `docs/features.md` SR-03 | text 1 to 30 becomes 1 to 14 |
| System SDS | sections 5 (BR-05 row) and 6 (`equipment_type` row) | check and range text |
| Feature SDS | `sprint-1/F-02-catalog.md` (response field range) | range text |
| System checks | `sprint-1/system-checks.md` (check row, AC-SR03-02, TEST-SR03-02) | boundary 30 becomes 14, refused 31 becomes 15 |
| AC | AC-SR03-02 | boundaries change. AC-F04-03 (due date) does not change |
| STS | TEST-SR03-02; new tests for the data migration | boundaries change |
| Code | `shared/src/catalog.ts`, `server/prisma/schema.prisma` (comment) | `max(30)` becomes `max(14)` |
| Persistence | new migration | lower types above 14 to 14, replace the check |
| History | `status_history`, loans | not touched |
| Callers | checkout (`dueDateFor`) | reads the stored period; no code change |
| Tests that use 30 as a valid value | `server/tests/checkout.test.ts` (a 30 day type), `server/tests/due-date.test.ts` (pure function, still valid) | checkout test uses 14; due-date test is unchanged |
| Not affected | borrow requests, return, reject, overdue (BR-09), history views, summary | no use of the maximum |

Tests and checks that protect behaviour this change must keep:

| Kept behaviour | Protected by |
|---|---|
| Due date is the Bangkok checkout date plus the stored period (AC-F04-03) | TEST-F04-03 |
| Asset tags stay unique | TEST-SR03-01 |
| One active loan per copy and one Pending request per type | TEST-SR03-04 |
| The catalog stays borrower only, and a custodian gets 403 | "Supporting check: wrong role (NFR-03)" in `server/tests/catalog.test.ts` |
| The client still reads the type detail | `client/src/api.ts` checks the response with the shared schema, which is now `max(14)`. The deploy runs `migrate deploy`, which lowers old values, before the new service takes traffic. |

## 6. Acceptance criteria and tests (new or changed)

| AC | Rule | Test |
|---|---|---|
| AC-SR03-02 (changed) | The database accepts 1 and 14, refuses 0 and 15, sets 7 when none is given. | TEST-SR03-02 (changed) |
| AC-CR01-01 (new) | The migration lowers an existing type of 15 to 30 days to 14, leaves 1 to 14 as they are, and does not change loans or history. | TEST-CR01-01 (new) |
| AC-CR01-02 (new) | An active loan created before the change keeps its due date. | TEST-CR01-02 (new) |

Commit order for this change: this document and the contract edits, then failing tests (they fail on the old code), then the implementation and migration.

## 7. Review

Teammate review: ArmmyC reviewed 6e78943 on 2026-11-29 (Bangkok), found no code defects, and asked for document changes, which version 0.3 makes. Reviewer: ArmmyC. This review comes after the first version of the tests and the code (written 2026-11-24), so it is not a review before implementation. The review text, date and commit are recorded on the pull request.
