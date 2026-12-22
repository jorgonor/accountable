# Ticket 3: Global Search, User Menu, and Theme Switching

## Objective
Implement global search in the top bar, build the user initials dropdown menu with sign-out functionality, and support Light, Dark, and System theme switching.

## Scope of Work
- **Global Search (`frontend/src/components/layout/Layout.tsx`, `frontend/src/lib/api.ts`)**:
  - Add client API method for global search.
  - Build top bar search input with instant results navigation and case-insensitive matching across organizations, contacts, and deals.
- **User Menu & Theme (`frontend/src/components/layout/Layout.tsx`, `frontend/src/lib/theme.ts`)**:
  - Build user initials dropdown menu in the top bar with sign-out action.
  - Implement theme manager (`frontend/src/lib/theme.ts`) supporting Light, Dark, and System (device preference syncing with `prefers-color-scheme` listeners and `localStorage` persistence).

## Acceptance Criteria
- Top bar search successfully finds organizations, contacts, and deals with instant navigation.
- User initials menu opens dropdown with theme options and sign-out.
- Light, Dark, and System themes work correctly and persist across reloads.
