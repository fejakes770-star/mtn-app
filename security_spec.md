# Firestore Security Specification (My Football News)

## 1. Data Invariants
1. A `/users/{userId}` document belongs strictly to the authenticated user whose `request.auth.uid == userId`, with `data.uid == userId`, immutable `uid` and `createdAt`, and server-enforced timestamps (`request.time`).
2. PII (`email`, `providerId`) is isolated under `/users/{userId}/private/account` and is readable/writable strictly by the owning user.
3. `/users/{userId}/saved_items/{itemId}` and `/users/{userId}/history_items/{historyId}` require parent existence (`exists(/databases/$(database)/documents/users/$(userId))`) or owner identity (`request.auth.uid == userId`), enforce strict key whitelists, bounded string sizes, and valid ID formats (`^[a-zA-Z0-9_\-]+$`).
4. `/feedback_submissions/{feedbackId}` is create-only by authenticated users with `uid == request.auth.uid` and `createdAt == request.time`; reading/updating/deleting other users' submissions is denied.
5. Note on `email_verified`: Because Apple Sign-In or unverified email sign-up users may authenticate before clicking an email verification link, owner-scoped profile/saved/history paths authenticate via `isSignedIn() && request.auth.uid == userId` while still blocking anonymous users (`request.auth.token.firebase.sign_in_provider != 'anonymous'`).

## 2. Adversarial "Dirty Dozen" Payloads
1. Cross-user profile read (`get /users/other_uid` as `uid_A`) -> PERMISSION_DENIED
2. Cross-user PII read (`get /users/other_uid/private/account` as `uid_A`) -> PERMISSION_DENIED
3. Identity spoofing on create (`create /users/uid_A` with `uid: "uid_B"`) -> PERMISSION_DENIED
4. Shadow field injection (`create /users/uid_A` with extra `isAdmin: true`) -> PERMISSION_DENIED
5. Client timestamp spoofing (`create /users/uid_A` with past `createdAt`) -> PERMISSION_DENIED
6. Oversized displayName (`displayName` > 60 chars) -> PERMISSION_DENIED
7. Unbounded followedClubIds array (`followedClubIds.size() > 120`) -> PERMISSION_DENIED
8. Malformed document ID (`saved_items/../../bad`) -> PERMISSION_DENIED
9. Saved item kind spoofing (`kind: "executable"`) -> PERMISSION_DENIED
10. History item oversized title (`title.size() > 300`) -> PERMISSION_DENIED
11. Feedback impersonation (`uid: "other_uid"` on `/feedback_submissions/fb1`) -> PERMISSION_DENIED
12. Collection scraping (`list /users` or `list /feedback_submissions`) -> PERMISSION_DENIED
