# Sandip University | Lost & Found

A mobile-first React, TypeScript, and Vite lost-and-found demo. **There is no sign-in.** Choose Student, Teacher, Staff, or Admin from the Demo role selector in the header to explore the corresponding workflows.

## Run locally

Requirements: Node.js 20+ and npm.

```sh
npm install
npm run dev
npm test
npm run build
```

The Vite development server includes the demo API. No environment variables or credentials are required. `npm run preview` serves the static build only; the API is available through the development server or Vercel functions.

## Demo roles and permissions

The shared permission matrix in `shared/permissions.ts` drives the interface and API workflow checks:

| Capability | Student | Teacher | Staff | Admin |
| --- | --- | --- | --- | --- |
| Browse, create reports, manage own reports, submit claims, view own activity | Yes | Yes | Yes | Yes |
| Report on behalf of a class or department | No | Yes | No | No |
| View assigned office items and update custody | No | No | Assigned office only | Yes |
| Manage demo role assignments | No | No | No | Yes |
| Moderate listings and claims; manage categories, locations, and settings; view audit history | No | No | No | Yes |

The selected role is stored in this browser's `localStorage` and sent with API requests as a demo role. The API checks that role against the shared permission matrix and checks record ownership and office assignment for the selected workflow. **This is deliberately not authentication or secure authorization:** anyone can switch to Admin or alter their browser request. Demo role checks must not protect real personal data or production administrative actions.

The role selector is available at all times. Switching roles immediately changes role-specific navigation and dashboards; each role sees the demo activity associated with that role. Admin role assignment changes only the demo role roster, and does not prevent anyone from selecting another role.

## Data and privacy

Listings, reports, claims, messages, settings, demo role assignments, and audit entries are held in temporary server-process memory. They can disappear on restart and are not reliably shared across Vercel serverless instances. The selected role is saved locally in the browser, but that does **not** make report data persistent. The sample listings are labeled as demo content.

Public listings omit internal owner and assignment fields. Anyone can select any demo role, so claim details, messages, and admin data are not confidential from someone who changes roles or requests. Never enter sensitive information. The portal does not verify submitted listings or university membership.

## Deploy to Vercel

1. Import the repository and select the Vite preset.
2. Set the build command to `npm run build` and output directory to `dist`.
3. Keep the existing `vercel.json` API rewrite and SPA fallback.
4. No environment variables are required for this demo.

The application intentionally has no authentication. If the project is later changed to hold durable records shared between users or to make real administrative decisions, it will need persistent storage and trusted role provisioning. The current browser-selected role switcher is only for demonstrating role-specific workflows.
