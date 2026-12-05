# SR-08 Response Time Measurement

Product: Lab Equipment Borrowing System
Issue: #67
Owner: @Bank848. Reviewer: @ArmmyC (pending).
Requirements: NFR-14, SR-08
Depends on: F-02 catalog, F-03 request list, a deployed application with seed data
Sources: [SRS](../../srs.md) NFR-14; [features](../../features.md) SR-08

## Version history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 0.1 | 2026-11-22 | Bank848 with Claude | First contract (a Node script, closed PR #53, branch `feature/sprint-2-core`). |
| 0.2 | 2026-11-22 | Bank848 with Claude | Node script and unit test implemented on that branch. Never merged. |
| 0.3 | 2026-12-05 | @Bank848 | Rewritten for the shell script `infra/measure-response-time.sh` in PR #103, and the run record added (section 2.1). Written in response to the review of #103, which asked for the specification to be reviewed first. The deployed-app run is still pending. |
| 0.4 | 2026-12-05 | @Bank848 | Review of #105: release is read from the Deploy workflow run summary and the `git-sha` label, not `/api/ready`; authors of 0.1 and 0.2 corrected; Timing row notes the per-request connection. |

## 1. Purpose

NFR-14 says the catalog and request list API responses take at most 1 second at the 95th percentile over 50 sequential requests on the deployed application with the seed data. This contract defines the measurement, so the number is evidence and not a claim.

## 2. Measurement script

`infra/measure-response-time.sh`, Bash and curl only, no new dependency.

| Item | Rule |
| --- | --- |
| Input | `BASE_URL` and the email and password of a Borrower account (`MEASURE_EMAIL`, `MEASURE_PASSWORD`). Both routes are Borrower only, so another role gets 403. The password goes to curl on stdin and is never printed. An optional first argument sets the request count (default 50). |
| Steps | Sign in once. Send 50 sequential `GET /api/equipment-types` requests, then 50 sequential `GET /api/requests` requests. No request is discarded and there is no warm-up. Sign out at the end. |
| Timing | `time_total` of curl for each request, in seconds, from send to the end of the body. Each request is a separate curl call, so it includes a new connection and TLS handshake. The number is stricter than what a browser sees. |
| Output | Per endpoint: the p95 in seconds and PASS when p95 is at most 1 s, otherwise FAIL. The last line is one JSON line with `baseUrl`, `count`, `targetSeconds`, `catalogP95`, `requestsP95`, `catalog` and `requests` (the verdicts). |
| Exit | Non-zero when the sign-in fails or any request does not return 200. A FAIL verdict is printed but does not change the exit status, so the verdict is read from the output. |
| p95 | Nearest rank: the value at rank ceil(0.95 n) of the sorted times. For 50 requests that is the 48th smallest. |
| Network | No Origin header is sent. The origin check refuses only a header that is not on the allowed list. |

### 2.1 What a run records

A run is evidence only when this record is written next to it (in the Part D release evidence and the Lab 7 evidence):

| Field | Source |
| --- | --- |
| Date and time (Bangkok) | the operator |
| Host | the host part of `BASE_URL` |
| Release | Commit and image digest from the run summary of the Deploy workflow for the deployed release, and the `git-sha` label on the Cloud Run service. `GET /api/ready` returns only `status` and `database`, so it is not a source. |
| Account role | Borrower, and that it was a seed-data account |
| Count and p95 for each endpoint | the script output |
| Verdict for each endpoint | the script output |
| The JSON line | copied unchanged |

A run on a local or staging host is recorded as such and does not count for NFR-14, which names the deployed application.

## 3. Acceptance criteria

| AC | Requirements | Observable outcome |
| --- | --- | --- |
| AC-SR08-01 | NFR-14 | The script runs against the deployed application with seed data and prints PASS for both endpoints. |
| AC-SR08-02 | NFR-14 | The run record in section 2.1 is written in the release evidence. |
| AC-SR08-03 | NFR-14 | The percentile is tested with fixed inputs (1 to 50 gives 48). |

## 4. Test specifications

| Test | AC | Level | Expected result |
| --- | --- | --- | --- |
| TEST-SR08-01 | AC-SR08-03 | Unit (`server/tests/response-time-script.test.ts`, runs the script with `--p95-of`) | p95 of 1 to 50 is 48; unsorted input gives the same; one value gives that value; 20 values give the 19th; decimals compare as numbers. |
| TEST-SR08-02 | AC-SR08-01, AC-SR08-02 | Manual, deployed | Script output with PASS for both endpoints, and the run record. Cloud SQL must be running and the owner must say yes first. |

## 5. Not covered here

- The run against the deployed application needs Cloud SQL started and the owner's approval. It has not been done. NFR-14 stays INCOMPLETE in the evidence until it is.
- The percentile is tested. The login, the request loop and the sign-out are checked only by that manual run.

## 6. Definition of Done

- PR #103 is merged and TEST-SR08-01 passes in CI.
- One recorded run on the deployed application shows PASS for both endpoints, with the run record.
