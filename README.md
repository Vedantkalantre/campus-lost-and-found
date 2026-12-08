# Sandip University | Lost & Found

A mobile-first React, TypeScript, and Vite campus lost-and-found portal. The current RBAC implementation is an **explicit demo prototype**, not a campus identity or production authorization system.

## Run locally

Requirements: Node.js 20+ and npm.

```sh
npm install
npm run dev
npm test
npm run build
```

The Vite development server includes `/api/*` middleware for the demo API. Demo accounts use server-issued, signed, HTTP-only cookies; role checks, ownership checks, office assignment checks, and admin actions run on the server. Sessions and demo records live only in the current server process and are lost on restart. The four demo accounts are a prototype convenience: selecting one does **not** verify university membership or provide real identity security.

Available scripts:

- `npm run dev` — local app and demo API
- `npm test` — server-side RBAC boundary tests
- `npm run build` — TypeScript checks and production bundle
- `npm run preview` — preview the static production build (API functions run on Vercel, not `vite preview`)

## Roles and permission model

The shared permission matrix in `shared/permissions.ts` is used by both the interface and server API. It describes demo capabilities only:

| Capability | Student | Teacher | Staff | Admin |
| --- | --- | --- | --- | --- |
| Browse listings, create reports, manage own reports, submit claims, view own activity | Yes | Yes | Yes | Yes |
| Report on behalf of a class or department | No | Yes | No | No |
| View office-assigned items and update custody | No | No | Assigned office only | Yes |
| Manage users and roles | No | No | No | Yes |
| Moderate listings and claims; manage portal settings; view audit history | No | No | No | Yes |

The interface uses this matrix for navigation and role-specific controls; protected API actions repeat the permission check on the server and separately check record ownership or office assignment. Demo role changes affect server-managed in-memory records, not user-editable profile fields. This is still a prototype, not real authentication or production authorization.

## Deploy to Vercel

1. Import the repository into Vercel and select the Vite preset.
2. Use `npm run build` and `dist` as the output directory.
3. Keep `DEMO_AUTH_ENABLED` unset or `false` for production. The sign-in interface explains that campus authentication is not configured. Demo sign-in is enabled only when the variable is explicitly `true` **and** a 32+ character `DEMO_SESSION_SECRET` is configured; only use this for isolated previews.
4. `vercel.json` provides the SPA fallback. API functions are in `api/`.

`.env.example` documents the demo-only function settings. Never commit actual secrets.

## Production RBAC and integrations still required

There is **no real authentication provider, campus identity verification, persistent database, durable audit store, or image storage** in this prototype. The Vercel API demo store is process-local and cannot safely coordinate accounts, role changes, sessions, claims, or audit history across serverless instances. Public sample listings are available on the deployed preview, but protected writes and dashboards remain unavailable because demo sign-in is disabled. A successful demo mutation in a local or preview process is temporary and is not durable or guaranteed to be visible to another request or user.

Before campus launch:

1. Connect the institution-approved OIDC/SAML or other campus identity provider. Verify membership server-side; do not infer it from an email string or a client-submitted role.
2. Provision each user's single role from a trusted admin-controlled database or verified identity claims. Do not store roles in user-editable profile metadata. Keep role grants and revocations on the server.
3. Replace the demo session adapter with verified provider sessions and server authorization on every protected page/API action. Enforce least privilege and record ownership in database policies as well as API handlers.
4. Use a persistent database with row-level policies: public users can read only published listings; owners can manage only their records and participate in their claims; staff can update only office-assigned custody records; admins can moderate. Keep private claim messages out of public listing responses.
5. Store audit events in an access-controlled, append-only table. Record actor, role, action, target, and timestamp; do not log passwords, tokens, or unnecessary personal data.
6. Configure private messaging, abuse reporting/moderation, retention rules, rate limits, secure image uploads, and handoff procedures for valuable property. Store credentials in Vercel environment variables.
7. Disable and remove demo account selection and demo role provisioning before using real users.

The local demo does not represent an official university service or independently verified listings. The interface uses a text wordmark only. Builder credit appears in the footer.
