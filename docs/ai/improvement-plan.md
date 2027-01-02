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

## First stage: administration

Found on a test stack with fictional data or in the code, and checked again on 2 January:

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

## Questions for the owner

1. Which administration jobs repeat most, with how many yards and people? How do you look for one: by name, email or address?
2. Which action comes first for a yard, "Open" or "Edit"? Is anything worth doing for several rows at once? Should "Create a yard" stand on the Yards page too, and how should the two "Yards" pages be named?
3. What tells two equal names apart: email, address, creator?
4. Should approving a yard ask first, or may it be taken back later?
5. When the administrator of a yard is deleted, who appoints the next one, and where?
6. May you approve a merge in advance with "merge when CI is green"? Today each revision needs its own approval.
7. Which model should run the chat for stages with screens: the stronger and dearer one, or the present one?
8. Which administration screen, once fixed, becomes the reference that new ones are compared with?
