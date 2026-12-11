# MP Exam Update V21 — Firestore & Storage Security Specification

Firebase Project: `mpexam2-c4af5` | Database: `(default)`

## 1. Role-Based Access Control (RBAC) Matrix

Roles stored in `/admins/{uid}` with **explicit** `active == true` and `uid == request.auth.uid`:

| Capability / Collection | Public (Unauth) | Authenticated Non-Staff | Content Editor (`role: 'editor'`, e.g. Muse AI) | Admin (`role: 'admin'`) | Owner (`role: 'owner'`) |
|---|---|---|---|---|---|
| `posts` (published) `get`/`list` | Allow | Allow | Allow | Allow | Allow |
| `posts` (draft/archived) `get`/`list` | Deny | Deny | Allow | Allow | Allow |
| `posts` `create` (`draft`/`published`) | Deny | Deny | Allow | Allow | Allow |
| `posts` `create` (`archived`) | Deny | Deny | **Deny** | Allow | Allow |
| `posts` `update` (edit draft / publish draft / edit published while keeping `published`) | Deny | Deny | Allow | Allow | Allow |
| `posts` `update` (unpublish `published->draft` or archive `*->archived`) | Deny | Deny | **Deny** | Allow | Allow |
| `posts` `delete` | Deny | Deny | **Deny** | Allow | Allow |
| `categories`, `tags`, `links` `read` | Allow | Allow | Allow | Allow | Allow |
| `categories`, `tags`, `links` `write` | Deny | Deny | **Deny** | Allow | Allow |
| `ads` `read` | Allow | Allow | Allow | Allow | Allow |
| `ads` `write` | Deny | Deny | **Deny** | Allow | Allow |
| `settings/general`, `siteSettings/general`, `homepageSections/config` `get` | Allow | Allow | Allow | Allow | Allow |
| `settings/*`, `siteSettings/*`, `homepageSections/*` `write` | Deny | Deny | **Deny** | Allow | Allow |
| `admins/{self}` `get` | Deny | Own doc only | Own doc only | Allow | Allow |
| `admins` `list` | Deny | Deny | Deny | Allow | Allow |
| `admins` `create`/`update` (`role: 'editor'`) | Deny | Deny | **Deny** | Allow | Allow |
| `admins` `create`/`update`/`delete` (`role: 'admin'` or `'owner'`) | Deny | Deny | **Deny** | **Deny** | Allow |
| Storage `posts/`, `notifications/`, `media_library/` `read` | Allow | Allow | Allow | Allow | Allow |
| Storage `posts/` `write` (JPEG/PNG/WEBP/GIF ≤ 5MB; NO SVG) | Deny | Deny | Allow | Allow | Allow |
| Storage `notifications/` `write` (PDF ≤ 15MB) | Deny | Deny | Allow | Allow | Allow |
| Storage `media_library/` `write` (safe raster ≤ 5MB or PDF ≤ 15MB) | Deny | Deny | Allow | Allow | Allow |
| Storage `delete` (any folder) | Deny | Deny | **Deny** | Allow | Allow |

## 2. Data Invariants
1. **Default Deny**: `match /{document=**} { allow read, write: if false; }` is enforced globally.
2. **Explicit Active Flag**: All `/admins/{uid}` documents MUST explicitly have `active: true` (boolean) and `uid == adminId`. Missing `active` is denied.
3. **Revocable Owner Access**: Primary owner UID (`41vHkySDajYAO8HAjhfNVHRJTfH2`) has bootstrap owner access only if their `admins/{uid}` record does not exist yet or has `active == true && role in ['owner', 'admin']`. Setting `active: false` revokes access immediately.
4. **Anti-Privilege-Escalation**:
   - Unauthenticated users and non-staff cannot create or edit `/admins/{uid}`.
   - Editors cannot read other staff records or modify `/admins`.
   - Admins cannot assign `role: 'owner'` or `role: 'admin'`, nor modify/delete an existing `owner` or `admin`.
   - No user can self-escalate or self-delete their own `/admins/{uid}` record.
5. **Safe URL Invariant**: All external link fields (`applyLink`, `officialWebsite`, `officialSourceUrl`, `notificationPdf`, `notificationLink`, `admitCardLink`, `resultLink`, `answerKeyLink`, `canonicalUrl`) must be empty `""` or start with `https://` or `http://`, rejecting `javascript:`, `data:`, and `vbscript:`.
6. **No Stored SVG XSS**: Firebase Storage strictly allows `['image/jpeg', 'image/png', 'image/webp', 'image/gif']` for images and `application/pdf` for notifications; `image/svg+xml` is blocked.
7. **Post Lifecycle Integrity**: Editors (Muse AI) can create/edit/publish verified posts, but cannot delete posts, archive posts, or unpublish an already-published post.

## 3. Dirty Dozen Attack Payloads (Adversarial Verification)
1. **Unauth Draft Read**: Anonymous `get`/`list` on a `status: 'draft'` post → MUST DENY.
2. **Unauth Post Create**: Anonymous `create` on `/posts/{id}` → MUST DENY.
3. **Non-Staff Authenticated Write**: Signed-in non-admin user tries to create `/posts/{id}` or `/admins/{self}` → MUST DENY.
4. **Editor Post Delete**: `role: 'editor', active: true` tries `delete` on `/posts/{id}` → MUST DENY.
5. **Editor Unpublish Published Post**: `role: 'editor', active: true` updates a `published` post to `status: 'draft'` → MUST DENY.
6. **Editor Archive Post**: `role: 'editor', active: true` updates a `published` or `draft` post to `status: 'archived'` → MUST DENY.
7. **Editor Site Settings / Ads Tamper**: `role: 'editor', active: true` writes to `/settings/general`, `/ads/header_ad`, or `/homepageSections/config` → MUST DENY.
8. **Editor Admin Escalation**: `role: 'editor', active: true` updates `/admins/{self}` to `role: 'admin'` or `'owner'` → MUST DENY.
9. **Admin Owner Escalation**: `role: 'admin', active: true` tries to create/update an `/admins/{uid}` doc with `role: 'owner'` or delete an owner → MUST DENY.
10. **Inactive/Revoked Staff Access**: User with `admins/{uid}` having `active: false` or missing `active` field tries to write a post → MUST DENY.
11. **XSS URL Injection**: Editor/Admin attempts to publish a post with `applyLink: 'javascript:alert(1)'` or `officialWebsite: 'data:text/html,...'` → MUST DENY.
12. **SVG Upload / Editor Storage Delete**: Editor uploads `image/svg+xml` or attempts `delete` in Storage → MUST DENY.
