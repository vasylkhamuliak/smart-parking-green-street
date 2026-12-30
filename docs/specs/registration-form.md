# Registration with name and email

Status: done
Date: 2026-12-30

## Problem

Registration asks only for a username and password. It should look like a usual registration form, and leave room
for signing in with Google or another provider later.

## Behavior

1. `/register` asks for a name, an email, a password and the password again, with or without an invitation.
2. The name has 1 to 60 characters. The email is trimmed, stored in lower case and has at most 254 characters.
   The password rules do not change.
3. The email is the sign-in name. Accounts with a username keep signing in with it.
4. An email that already has an account answers `account_conflict`.
5. The application shows the name, and administration also shows the email, so an administrator knows who asks.
   An account without a name shows its username.

## Data and access

`users` gains `name` and `email`, both optional, and `email` is unique. `username` stays the sign-in name and holds
the email of a registered account. Existing accounts are not changed. Name and email are personal data: they reach
only their owner and application administrators.

The email is **not verified**, because the application sends no mail. It proves nothing about who registered.
A later sign-in through a provider must not link to an existing account by email alone.

## Acceptance

- [x] API tests: registration, sign-in by email and by username, taken email, invalid name and email, join
- [x] Browser tests: the form, a password mismatch and the request in administration
- [x] `make check`, `make test-api` and `make test-e2e` pass

## Out of scope

Google and other providers, email verification, password reset, editing the profile.

## Open questions

None.
