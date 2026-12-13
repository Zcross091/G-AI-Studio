# G AI Studio Firestore Security Specification

## 1. Data Invariants
1. Every Firestore collection (`templates`, `workspacePins`, `keepNotes`) is strictly scoped under `/users/{userId}/...` where `{userId}` MUST equal `request.auth.uid`.
2. Every read and write requires an authenticated user with a verified email (`request.auth != null && request.auth.token.email_verified == true`).
3. Document IDs on single-document operations (`get`, `create`, `update`, `delete`) must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
4. `ownerId` and `createdAt` are immutable after document creation. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. No shadow/ghost fields are permitted (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` + full schema validation on update).
6. List queries must explicitly satisfy `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read of `/users/alice/templates/t1` -> `PERMISSION_DENIED`.
2. Unverified email (`email_verified: false`) create in `/users/alice/templates/t1` -> `PERMISSION_DENIED`.
3. Cross-tenant get: `bob` reads `/users/alice/workspacePins/p1` -> `PERMISSION_DENIED`.
4. Cross-tenant list: `bob` queries `/users/alice/keepNotes` -> `PERMISSION_DENIED`.
5. Identity spoofing: `alice` creates `/users/alice/templates/t1` with `ownerId: "bob"` -> `PERMISSION_DENIED`.
6. Shadow field injection: `alice` creates `/users/alice/templates/t1` with extra `isAdmin: true` -> `PERMISSION_DENIED`.
7. Resource poisoning ID: `alice` creates doc with 200-char ID or invalid chars (`../bad`) -> `PERMISSION_DENIED`.
8. Oversized string DoW: `alice` sets `promptBody` to 10,000 chars (`> 8000`) -> `PERMISSION_DENIED`.
9. Invalid enum value: `alice` sets `category: "root"` or `model: "gemini-1.5-pro"` -> `PERMISSION_DENIED`.
10. Client-forged timestamp: `alice` creates with client `Date` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
11. Immutable field mutation: `alice` updates `ownerId` or `createdAt` on an existing note -> `PERMISSION_DENIED`.
12. Value poisoning on allowed update key: `alice` updates `pinned` to `"true"` (string instead of boolean) -> `PERMISSION_DENIED`.
