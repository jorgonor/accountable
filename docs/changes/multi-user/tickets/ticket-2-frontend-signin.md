# Ticket 2: Frontend API Client & Sign-In UI Integration

## Objective
Update the frontend API client to include authentication headers, handle unauthorized (401) responses, implement the sign-in screen and session management in `App.tsx`, and update form components for user attribution.

## Scope of Work
- **API Client & Types (`frontend/src/lib/api.ts`, `frontend/src/types.ts`)**:
  - Attach Supabase / test auth Bearer tokens to all API requests.
  - Handle 401 unauthenticated states by redirecting / prompting sign-in.
  - Add TypeScript interfaces for users and attribution fields.
- **Sign-In State & App Root (`frontend/src/App.tsx`)**:
  - Implement sign-in screen and session management.
  - Show the sign-in screen when unauthenticated; render main app layout when authenticated.
- **Forms (`frontend/src/components/forms/*.tsx`)**:
  - Update record creation/editing forms to reflect user attribution where applicable.

## Acceptance Criteria
- Unauthenticated users are presented with the sign-in screen.
- Authenticated requests successfully pass Bearer tokens to backend APIs.
- Frontend builds cleanly and integrates with Supabase Auth.
