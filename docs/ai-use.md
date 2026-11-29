# AI-Use Declaration

This file lists the AI use in the Lab Equipment Borrowing System project. The first two sections cover the Sprint 1 release (`v0.1.0`) and Lab 5. ArmmyC wrote the section for ArmmyC, and Bank848 wrote the section for Bank848.

The prompts below are copied from the session transcripts. They are short because most of the work was done by repeating a short instruction inside a longer session, with the plan, the contracts, and the review rules already in context.

## ArmmyC

| Date | Tool | Task assisted | Checked by |
| --- | --- | --- | --- |
| 2026-11-03 | Claude Code | Reading the project spec, comparing Theme 2 and Theme 4, and proposing the stack. | ArmmyC chose Theme 2 and the "Core set" of stack additions. |
| 2026-11-03 to 2026-11-05 | Claude Code | Drafting the SRS (#6), the feature inventory and traceability (#9), the System-Level SDS (#10), and the three-sprint plan (#11). | Bank848 reviewed and approved each pull request. |
| 2026-11-03 to 2026-11-06 | Claude Code | Application scaffold (#7), data model, constraints and seed (#13), and sign-in with session and current user, F-01 (#15). Each feature has its contract, then tests, then the code. | Bank848 approved each pull request. Lint, format, build, and tests pass. |
| 2026-11-07 | Claude Code | Borrow requests, F-03 (#17), and the F-05 contract with the SR-04 and SR-07 checks (#20). | Bank848 approved each pull request. |
| 2026-11-09 to 2026-11-13 | Claude Code, a second session acting as reviewer | Reviewing Bank848's pull requests (#25 to #31), drafting review comments, and posting them after ArmmyC approved the text. | ArmmyC approved the comments before each post, with "Post all five" and similar answers. Bank848 replied to the threads. |
| 2026-11-10 to 2026-11-11 | Claude Code with the humanizer skill | Rewriting the review comments and pull request text so they read plainly. | ArmmyC approved the text before posting. |
| 2026-11-13 | Claude Code | Active loan list, F-05 (#37), the F-04 follow-up (#38), and release preparation (#39). | Bank848 approved #37 and #38. #39 is waiting for his review. |
| 2026-11-13 | Claude Code, a second session | Running the three manual checks (SR-03-03, SR-04-01, SR-07-01) on `af54726` and writing them into the release pull request draft. | ArmmyC reads the draft before the release pull request is opened. |

## Representative prompts

| Date | Prompt | What it produced |
| --- | --- | --- |
| 2026-11-03 | "Read the spec in this folder and understand it" | A summary of the spec and its open points, such as the 10-minute and 4-minute demo video length. |
| 2026-11-03 | "I mean overall theme 2 vs 4" | A comparison of the two themes. ArmmyC then answered "let's do theme 2". |
| 2026-11-03 | "you can suggest more stack tho, if you have any recommendation" | A list of optional additions. ArmmyC answered "Core set", and the optional extras (TanStack Query, pino, zod-to-openapi) were declined. |
| 2026-11-03 | "can we use docker in wsl instead?" | The setup that runs the test databases in Docker inside WSL, now in the README. |
| 2026-11-07 | "Start F-03", then "Yes, write tests", "Start implementing", "Build the UI", "Open the PR" | The F-03 contract, then the failing tests, then the server, then the UI, then the pull request, in that order. |
| 2026-11-09 | "make another session as reviewer for reviewing bank pr" | A separate reviewer session that read Bank848's pull requests against the contracts. |
| 2026-11-13 | "reply to him telling him to merge, this is rule that we won't merge our own pr, note that in CLAUDE.md" | The merge rule in `CLAUDE.md`, and a comment on the pull request asking Bank848 to merge. |
| 2026-11-13 | "Start F-05", then "Yes, fix them" | The F-05 implementation on top of the merged contract, then the follow-up pull request #38 for the three items agreed on #28. |

## How the output was checked and corrected

- **Contracts before tests before code.** For each feature the contract is committed first, the tests next, and the tests are run and seen to fail before the implementation. The release pull request lists the three commit hashes for each feature.
- **Wrong output that was caught.**
  - The F-05 contract said only "200 with the active loans". SDS section 5 says list endpoints return `{ "items": [...] }`, so version 0.3 of the contract states that body, before the tests.
  - The F-04 test for AC-F04-09 counted `copy` rows. The criterion is about the catalog count, so the test now reads `availableCount` from `GET /api/equipment-types` (#38).
  - A client test for F-05 checked the table headers before the data loaded and failed. This was a bug in the test, not in the code, and the test now waits for the data first.
  - TEST-SR03-03 said a custodian can see the catalog. F-02 makes the catalog borrower only, so the wording was fixed (#39).
- **A process mistake.** #28 was merged after an approval with an empty diff, without checking the three items that were agreed when it was retargeted. The reviewer's changes arrived five minutes later. The items were added in #38, and the rule is now to check what was agreed before merging.
- **Rules kept outside the model.** Nobody merges their own pull request, and the other member reviews and merges. This is in `CLAUDE.md`, and the reviewer session and the author session follow it. Two earlier pull requests (#25 and #26) were merged by their author, and the release pull request says so.

## Bank848

| Date | Tool | Task assisted | Checked by |
| --- | --- | --- | --- |
| 2026-11-07 to 2026-11-13 | Claude Code | Sprint 1 feature work for F-07 (#25), F-02 (#26), F-06 (#27), and F-04 (#28): contract, tests, then code. | ArmmyC reviewed each pull request. Lint, format, build, and tests pass. |
| 2026-11-10 to 2026-11-13 | Claude Code | Lab 5 setup: CI gate and Docker image with `/api/ready` (#29), GCP resource and CI identity scripts (#30), and the deploy workflow, smoke test, and `deployment.md` (#31). | ArmmyC reviewed each pull request and asked for changes. #30 and #31 were fixed, re-reviewed, and approved. #29 is waiting for its retarget to `sprint-2`, so ArmmyC's changes-requested review stays until then. |
| 2026-11-12 to 2026-11-13 | Claude Code | Fixing ArmmyC's review points on #29 to #31, such as the tighter Workload Identity condition, the clean-folder check in the manual deploy script, keeping the smoke password out of command arguments, and the release procedure and rollback text. | ArmmyC re-read the changes and approved #30 and #31. |
| 2026-11-13 | Claude Code | Resolving merge conflicts on #28 and #29 after other pull requests merged into `sprint-1`. | `git diff` against the staging branch was empty for #28, and CI and local tests passed after the merge. |
| 2026-11-08 to 2026-11-13 | Claude Code | Reviewing ArmmyC's pull requests #17, #37, #38, and #39 against the contracts, with a local run of the tests and Playwright on each head. | Reviews were left as pending, read, and then submitted by Bank848. |
| 2026-11-13 | Claude Code | Reading the Google Cloud billing report, stopping the Cloud SQL instance when it was idle, and lowering the budget alert to 200 baht. | Bank848 asked for each step and checked the result in the Google Cloud console. |

### Representative prompts

| Date | Prompt | What it produced |
| --- | --- | --- |
| 2026-11-13 | "ไล่แก้จาก draft เป็น ready และก็ดูว่า pr ที่เปิดอยู่ทั้งหมดมี conflict ไหม" (mark the drafts ready and check every open pull request for conflicts) | #30 and #31 marked ready, and a conflict check on every open pull request. |
| 2026-11-13 | "แก้เลย แล้วเขียน deployment.md ด้วย" (fix it, and write deployment.md too) | The fixes for ArmmyC's points and `docs/labs/lab-05/deployment.md`. |
| 2026-11-13 | "รีวิว #17 เลย", then "ส่งรีวิวแบบ approve" (review #17, then submit it as approve) | A pending review with findings, then the approval after Bank848 read it. |
| 2026-11-13 | "รีวิว #37 กับ #38 เลย" (review #37 and #38) | Two pending reviews, each backed by a local test run, then submitted as approvals. |
| 2026-11-13 | "ประหยัดตังกันหน่อย" (let's save some money) | The stop and start steps for Cloud SQL, now in `deployment.md`. |

### How the output was checked and corrected

- **Tests run before approval.** For each pull request reviewed, the server, client, and Playwright tests were run locally against a real PostgreSQL database, not only read in CI. The reviewer also traced the claimed behaviour through the code.
- **Wrong output that was caught.**
  - A formatter run joined the line continuations in `infra/gcp/02-ci-identity.sh`. ArmmyC noticed, and the line breaks were restored and the other `infra/` files checked.
  - The first release procedure in `deployment.md` went straight from a pull request to `main`. ArmmyC pointed out that the plan uses a staging branch, a release pull request, and a version tag, and the text was rewritten.
  - The first cost figures in `deployment.md` had no source. ArmmyC asked for one, and the text now names the billing report and the date it was read.
- **Process mistakes.** #28 was merged by ArmmyC five minutes before the review of #28 was posted. The review had three points: the catalog count test, the E2E request form, and the contract notes. They were fixed afterwards in the follow-up #38. Two earlier pull requests (#25 and #26) were merged by their author.
- **Rules kept outside the model.** Nobody merges their own pull request. Changes to billable cloud resources and to review submissions are done only after Bank848 asks for them, and secrets stay in files outside the repository.

## Bank848: Sprint 2, Lab 6 follow-up and Lab 7

This section covers 21 to 29 November. It lists only Bank848's sessions. ArmmyC writes ArmmyC's own entries.

| Date | Tool | Task assisted | Checked by |
| --- | --- | --- | --- |
| 2026-11-21 | Claude Code | Lab 6 work: running the UAT checks with Bank848, drafting the Lab 6 report, and the NG-F02 follow-up with a Playwright test (#48). | ArmmyC reviewed #48. |
| 2026-11-21 to 2026-11-24 | Claude Code | Drafting contracts, tests and code for the Sprint 2 and Sprint 3 features, including features first planned for ArmmyC, on `feature/sprint-2-core`. | Not reviewed by ArmmyC when it was written. That branch is not released and doesn't count as complete. |
| 2026-11-24 to 2026-11-28 | Claude Code | The #52 fix (#69) and F-08 request rejection (#70). | ArmmyC reviewed and merged both. |
| 2026-11-24 to 2026-11-29 | Claude Code | CR-L7-01, the maximum loan period change for Lab 7 (#71). The first code was written on 24 November, before any teammate review. | ArmmyC requested changes, then approved. |
| 2026-11-29 | Claude Code | Helping with Bank848's review of ArmmyC's F-15 pull request (#72). Claude had also drafted the first version of F-15 on 22 November, so that part of the review isn't independent, and the review says so. | ArmmyC replied with fixes before the merge. |
| 2026-11-29 | Claude Code | F-09 loan return (#78), including a migration upgrade check on a local throwaway database. | ArmmyC requested changes, then approved and merged. |
| 2026-11-29 | Claude Code with BrowserOS | Release pull requests #77 and #79, tags `v0.2.0-rc.5` and `v0.2.0-rc.6`, the merges back into `sprint-2`, and the post-deploy checks. Claude drove the signed-in browser for the checks, including one checkout and one return on the deployed app. | ArmmyC reviewed and merged both releases. Bank848 gave the go-ahead for each deployment. |
| 2026-11-29 | Claude Code | Drafting the Lab 7 and Project Deliverable 2 reports, with screenshots from an automated browser. | Bank848 checks them before submission. |

### Representative prompts

| Date | Prompt | What it produced |
| --- | --- | --- |
| 2026-11-21 | "เพิ่ม Playwright test ให้ด้วย" (add a Playwright test too) | The browser test for NG-F02. |
| 2026-11-22 | "ทำ F-17 ต่อเลย" (go on with F-17) | The F-17 prototype on `feature/sprint-2-core`. |
| 2026-11-24 | "งั้นก็ทำ sprint 2 และก็ lab 7 กันต่อเถอะ" (let's continue Sprint 2 and Lab 7) | The start of the separate, reviewable pull requests and the Lab 7 change. |
| 2026-11-27 | "#70 reply ถ้าไม่มีอะก็บอกให้เพื่อน merge ได้เลย" (reply on #70, and if nothing is left tell my teammate to merge) | The reply on #70. |

### How the output was checked and corrected

- **Teammate review.** On #71 ArmmyC found no code defects and asked for fixes in the records, such as the test rows, the version rows and the approval line. On #78 ArmmyC asked for the contract to name the right owner and authors, for TEST-F09-01 to send a borrow request before and after the return, and for TEST-F09-03 to check the whole history. Each was fixed before approval.
- **Tests.** CI ran on every pull request into `sprint-2` and `main` in this period.
- **A process mistake.** Much of the Sprint 2 and Sprint 3 code, and the first CR-L7-01 code, was written before the teammate saw the contract. A later review can't repair that order, and the reports say so.
- **A limit that held.** A safety hook blocked an unauthenticated `POST` that Claude tried to send to the deployed return route. The check was not run another way, and it is recorded as not run. The automated suite covers the borrower refusal.

## ArmmyC: Sprint 2, Lab 6 follow-up and Lab 7

This section covers 21 to 29 November and lists only ArmmyC's sessions. Dates are Bangkok time. ArmmyC used two Claude Code sessions in this period: an author session for drafts and handed-over features, and a reviewer session for Bank848's pull requests. From 29 November the author session does not merge.

| Date | Tool | Task assisted | Checked by |
| --- | --- | --- | --- |
| 2026-11-21 | Claude Code, reviewer session | Reviews of the NG-F02 follow-up (#48) and the rc.4 release (#51). | ArmmyC read each review before it was posted ("post it") and gave each merge instruction. Changes were requested on #48 before the approval. |
| 2026-11-21 | Claude Code | Reading Bank848's Lab 6 handoff, listing the author and the merger of each pull request with `gh`, and drafting the Lab 6 appendix wording about merges. | The list comes from GitHub's `author` and `mergedBy` fields. It shows that #25, #26, #43, #44 and #46 were merged by their author after ArmmyC's approval. |
| 2026-11-24 to 2026-11-26 | Claude Code, reviewer session | Reviews of the large Sprint 2 branch (#53, #54), the #52 fix (#69) and F-08 (#70). | ArmmyC agreed with the points before they were posted. #53 and #54 were closed and split. ArmmyC merged #69. |
| 2026-11-28 | Claude Code | Merging #70 after the approval of 26 November, and collecting the Lab 7 Part C metrics (Issues, pull requests, CI runs and test counts) with `gh`. | Each number in the draft has its query or run ID. One count of pull requests by target branch was wrong in the second draft and was recounted. |
| 2026-11-28 to 2026-11-29 | Claude Code | Drafts of Lab 7 Part C and Part D and Deliverable 2 Part A, and a check of the drafts against the Lab 7 handout and the announcement that no instructor or TA approval is needed. | ArmmyC reads the drafts before submission. Bank848 combines them into the reports. |
| 2026-11-29 | Claude Code, reviewer session with the humanizer skill | Review of CR-L7-01 (#71) against the Lab 7 handout, then watching Bank848's pull requests and reviewing and merging #77 to #82. | ArmmyC set the rule in the session: review, approve, wait for one reply from Bank848, then merge. After that the session posted the reviews and merged without asking ArmmyC about each one. Changes were requested on #71, #78, #81 and #82 before approval, and CI passed before each merge. |
| 2026-11-29 | Claude Code | F-15 login rate limit (#72), handed over by Bank848: contract versions 0.2 and 0.3, TEST-F15-10 (red, then green), the pull request text and the replies to the review. | Bank848 reviewed and merged it. |
| 2026-11-29 | Claude Code | F-14 status history view (#83), handed over by Bank848: contract versions 0.2 and 0.3, a cursor test, the rebase onto `sprint-2`, TEST-F14-08 (red, then green) with the Load more fix, the pull request text and the reply to the review. | Bank848 requested changes, then approved and merged it. |
| 2026-11-29 | Claude Code | This section: dates and prompts taken from the session transcripts and from GitHub. | ArmmyC read it before the pull request. Bank848 reviews it. |

### Representative prompts

| Date | Prompt | What it produced |
| --- | --- | --- |
| 2026-11-21 | "Check PR merges" | The table of author and merger for every pull request, used in the Lab 6 appendix. |
| 2026-11-24 | "go review https://github.com/ArmmyC/CPE334-Group/pull/53 https://github.com/ArmmyC/CPE334-Group/pull/54" | The reviews that led to closing the large branch and splitting it into one pull request per feature. |
| 2026-11-28 | "what is refresh lab 7 metric mean?", then "yes do it" | An explanation, then the Part C metrics with their sources and dates. |
| 2026-11-28 | "do The real retro questions, and a check of the whole draft against the Lab 7 handout. and also check with Lab7 requirement too" | The gap check of the drafts against each Lab 7 section. |
| 2026-11-29 | "So For this session, your job is reviewer so is it possible for you to monitor the github pr from bank and review it? with reference to Lab7 Labsheet." | The reviewer session that watched and reviewed Bank848's pull requests. |
| 2026-11-29 | "So I have another session as reviewer and is the one who merge, for this session, you are developer" | The split between the two sessions. The author session stopped merging. |
| 2026-11-29 | "Fix in #72 now" | The fixes for Bank848's review points on F-15. |
| 2026-11-29 | "Yes, fix it here" | The F-14 Load more fix: contract row, red test, then the code. |

### How the output was checked and corrected

- **Red before green.** ArmmyC's code changes have a failing test commit before the fix: TEST-F15-10 (41c302a, then 39f99a4) and TEST-F14-08 (3a1ebc9, then 79937bf). The full suites were run locally against a PostgreSQL test database, and CI ran on every pull request.
- **Wrong output that was caught.**
  - The first TEST-F15-10 replaced Prisma's `$transaction` with a spy, which broke its return value. That test failed for the wrong reason. It was replaced with a wrapper that passes each call through, and the red commit has the right failure.
  - The second Part C draft had wrong counts of pull requests by target branch. They were recounted from `gh`.
  - The F-14 pull request first listed the Load more race as open but not blocking. Bank848's review asked for the fix before merge, and it was fixed in the same pull request.
- **Review independence.** Bank848 drafted F-14 and F-15 with Claude before handing them over, then reviewed ArmmyC's pull requests for them. Both pull requests and Bank848's reviews say so.
- **Process mistakes.** The reviewer session posted reviews and merged #77 to #82 without asking ArmmyC about each one. A local timing failure of TEST-F02-01 was reported in #72. The test was not skipped or changed, and it passed in CI.
- **Rules kept outside the model.** Nobody merges their own pull request (`CLAUDE.md`). Before each write to GitHub the session checks that the active `gh` account is ArmmyC, because another process switched it more than once. The `demo` deployment needs Bank848's approval in GitHub, and ArmmyC's account cannot give it.

## ArmmyC: Sprint 3 and the report drafts

This section covers 29 November (Bangkok time) and lists only ArmmyC's author session, the Claude Code session that writes code and drafts and does not merge. Bank848's pull requests in the same period were reviewed and merged in ArmmyC's reviewer session, under the rule in the section above.

| Date | Tool | Task assisted | Checked by |
| --- | --- | --- | --- |
| 2026-11-29 | Claude Code | F-16 loan renewal contract version 0.2 (#89). The 0.1 contract and a prototype of the tests and code were written on Bank848's side with Claude on 22 November, before any teammate review. | Bank848 reviewed and merged #89. |
| 2026-11-29 | Claude Code | F-16 code (#93): applying Bank848's prototype patches with Bank848 as author, resolving the conflicts with F-09 and F-10, renaming the migration, the failing tests, then the fixes, contract version 0.3, the pull request text and the replies to the review. | Bank848 approved it and raised the Renew button in the review. After the fix Bank848 approved again and merged it. |
| 2026-11-29 | Claude in Chrome, on ArmmyC's signed-in browser | Linking Issue #63 to its pull request in GitHub's Development panel. | ArmmyC asked for it and watched the browser. |
| 2026-11-29 | Claude Code | F-18 loan history contract version 0.2 (#95). As with F-16, version 0.1 and a prototype came from Bank848's side with Claude on 22 November. | Bank848 reviewed and merged #95. |
| 2026-11-29 | Claude Code | F-18 code (#97): applying Bank848's prototype patches with Bank848 as author, the failing tests, then the fixes, contract version 0.3, the System-Level SDS row, the pull request text and the replies to the review. | Bank848 requested changes on a late Load more, then approved and merged it. |
| 2026-11-29 | Claude Code | Refreshing the Lab 7 Part C and Part D drafts and the Deliverable 2 Part A draft after #85 to #97, with the numbers pulled again with `gh`. | ArmmyC reads the drafts and sends them to Bank848 outside GitHub. Bank848 combines them into the reports. |
| 2026-11-29 | Claude Code | This section, from the session transcript and GitHub. | ArmmyC read it before the pull request. Bank848 reviews it. |

### Representative prompts

| Date | Prompt | What it produced |
| --- | --- | --- |
| 2026-11-29 | "do it" | The F-16 tests and code from `sprint-3`, after the contract merge. |
| 2026-11-29 | "fix it" | The Renew button fix in #93: a red test that renews two rows at once, then a set of loan ids in progress. |
| 2026-11-29 | "use my chrome or my computer" | The Issue #63 link, done in ArmmyC's browser. |
| 2026-11-29 | "is it our job?", then "do it" | A check that F-18 is assigned to ArmmyC, then the F-18 contract pull request. |
| 2026-11-29 | "this from bank" | Reading Bank848's handoff and fixing the #97 review points, including a second asset tag so the heading check catches a stale list. |
| 2026-11-29 | "do it" | The refreshed report drafts. |

### How the output was checked and corrected

- **Red before green.** Each fix has a failing test commit before it. F-16: `94ebd46`, then `c2367b0`, and `c2cf13e`, then `e4fd7c3` for the Renew button. F-18: `7a0780d`, then `12bc0b9`, and `06d4a6a`, then `d8cf144` for the late Load more. The full suites ran locally against a PostgreSQL test database before each push, and CI ran on every pull request.
- **Wrong output that was caught.**
  - The first TEST-F18-06 put two Active loans on one copy, which the one-active-loan-per-copy index refuses, so its first red result was a setup error. The test was rewritten with three copies and the red run was repeated.
  - A staged change to `shared/src/filters.ts` slipped into the F-18 test commit. The commit was redone with the tests alone.
  - A local `shared/dist` from an older build made one red run fail for the wrong reason. It was rebuilt and the red run was repeated.
  - The full run on F-16 caught a missing `renewed` field in the F-10 page test fixture (`bb45eed`).
  - A reply on #93 said the push had dismissed Bank848's approval. That was wrong, and the comment was edited to say the approval was on an older commit.
- **Review independence.** Bank848 wrote the F-16 and F-18 prototypes with Claude, then reviewed ArmmyC's pull requests built on them. Both pull requests and the contracts say so. The patches keep Bank848 as their author.
- **Rules kept outside the model.** The author session does not merge, and nothing goes to `main` until grading. Before each write to GitHub the session checks that the active `gh` account is ArmmyC.
