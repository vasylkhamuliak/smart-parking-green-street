# Improvement plan for the way we work

Scope: how work is specified, checked and accepted, from 2 January 2027. Product code is not part of it.

## Problem and baseline

Work takes long, and the owner has to correct results after delivery: missing details, inconvenient places of actions and
next needs of the person that nobody raised. Measured in about 20 sessions from 29 December to 2 January:

| Fact | Baseline |
| --- | --- |
| Browser suite, run whole after almost every fix | 341 min in 160 calls |
| Quota checks; GitHub, mostly waiting for CI | 63 min in 160 calls; 91 min in 125 calls |
| New administration pages that the author looked at before the merge of #49 | 0 of 2 |
| Administration functions the owner had to ask for after delivery | 3: create a yard, all yards, edit and delete accounts |

The rules allowed it: a missing check could be reported as a gap of finished work, the spec had no place for the screen, the
reviewer saw only the diff, a compacted chat lost its skills, and `make test-e2e` could not run one file.

## What changes

- [Gates](workflow.md#gates) by size: without evidence the work is not done.
- A [screen brief](../../.claude/skills/spec/SKILL.md#template) before the code, and **Left out** repeated to the owner.
- [Visual acceptance](../../.claude/skills/playwright-check/SKILL.md#visual-acceptance) by the author, then
  [independent acceptance](workflow.md#review-before-a-pr) of the screens by the other provider.
- Affected browser tests while working, the whole suite once per stage, and fewer quota checks. [Prompts](prompts.md) for the owner.

## Steps

| # | Step | Who |
| --- | --- | --- |
| 1 | Change the rules, the skills and the test command, check each other's files, open a PR | Two authors, coordinator |
| 2 | Read the PR, answer the questions below, decide on the merge | Owner |
| 3 | Brief and fix administration in one stage through all gates | One author, reviewer from the other provider |
| 4 | After three stages compare the measures and delete the rules that did not help | Coordinator, owner decides |

## How we will know it works

| Counted over the next three stages, from PRs and session records | Baseline | Target |
| --- | --- | --- |
| Changed screens with images and a verdict before the PR | 0 of 2 in #49 | All |
| Functions the owner asks for after delivery that **Left out** did not name | 3 for administration | At most 1 in three stages |
| Runs of the whole browser suite on this computer for one PR | About 5: 21 calls for #46 to #49 | At most 1 |
| Quota checks in one session | About 8 | At most 3 |

## After the first stage

Compared on 2 January 2027 for #51 to #54, from the session record, the PRs and a look at the screens on a test stack:

| Measure | Result |
| --- | --- |
| Functions the owner asked for after delivery | 0 |
| Corrections of the look by the owner | 3: blur, symmetry, the Close icon |
| Whole browser suite for one PR | About 2, target 1 |
| Quota checks in the session | 8, target 3 |
| Independent reviews | 0 of 3 accepted at first: 22 findings, 13 high. The fixes were not checked again |

Missed by the author and the reviewer: content about 190 px to the right of its menu, links 35 px high, and no way to see or
revoke an invitation. `make test-phones` was not run. Three rules follow: a second look at the fixes of high findings,
measured edges in visual acceptance, and the phone tests once per large stage.

## First stage: administration

Found on a test stack with fictional data or in the code, and checked again on 2 January. All eleven are fixed by the
[administration desk](../specs/admin-desk.md), each with a test:

1. The deletion dialogs of accounts and yards show only the name, so two equal names cannot be told apart.
2. Closing a dialog loses typed changes without a warning, and a late answer for one account closes the dialog of another.
3. One tap approves a yard, and the approval cannot be taken back.
4. After a failed deletion the button "Retry" only reloads the list, and the dialog is gone.
5. Clearing the email of an account reports success, but the old email stays.
6. On a phone a long yard name pushes the date of a request off the screen.
7. "Delete" is the most prominent action of a yard, and equal to "Edit" for an account.
8. "Create a yard" is only in the overview. Two links named "Yards" open different pages.
9. Yards and accounts have no search and no filter, and they are ordered by an internal ID.
10. After an action on a later page the list returns to the first page, and the place in it is lost.
11. Signing in again always opens the overview instead of the section that was requested.

## Answers of the owner

Agreed on 2 January 2027:

1. Yards are found by name, address or administrator, people by name or email. Up to 100 yards and 500 people are assumed.
2. "Open the map" leads, "Edit plan" follows. No actions on several rows. "Create a yard" stands by "All yards".
3. Address and plan tell yards apart, email tells people apart.
4. An approval acts at once and can be taken back.
5. The application administrator appoints the next administrator in the record of the yard.
6. "Merge when CI is green" may be given for one pull request. A new commit cancels it.
7. The model stays Opus 5.6.
8. "To review" is the reference for new screens.
