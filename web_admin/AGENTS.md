# Web Admin Notes

- This app uses Next `16.4.3` and React `19.2.4`; read `node_modules/next/dist/docs/` before framework-sensitive edits.
- Commands: `npm run dev` (`next dev -H 0.0.0.0 -p 3001`), `npm run build`, `npm run start`, `npm run lint`.
- The actual structure is root `app/`, `components/`, and `lib/`; there is no `src/` directory.
- Keep route files in `app/`, shadcn primitives in `components/ui`, and the centralized backend client in `lib/apiClient.ts`.
- `lib/apiClient.ts` unwraps `{ success, data, message }`, injects `uam_admin_token` from `localStorage`, and uses `NEXT_PUBLIC_API_URL` with fallback `http://172.20.10.2:5000/api`.
- Preserve Spanish UI/code comments and the institutional primary color `#0099a8`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
