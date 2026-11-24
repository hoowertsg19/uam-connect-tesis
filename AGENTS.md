# Agent Notes

## Repository Shape
- This is three separate apps, not a configured workspace: `backend_api` (Express API), `web_admin` (Next admin panel), and `app_movil` (Flutter mobile app). Run package commands from the target app directory.
- Use `npm` for both JS apps; each has its own `package-lock.json`. There is no root package manifest or CI workflow.

## Backend API (`backend_api`)
- Entry point is `src/index.js`; it mounts `/api/auth`, `/api/jobs` plus alias `/api/vacancies`, `/api/applications`, `/api/admin`, `/api/profile`, `/api/notifications`, `/api/participants`, and `/api/company`.
- Commands: `npm run dev` runs `prisma generate` then `nodemon src/index.js`; `npm start` runs `prisma generate` then `node src/index.js`; `npm run prisma:generate` only regenerates Prisma Client.
- `npm test` runs unit tests. `npm run test:integration:local` creates and removes an isolated test database on the configured loopback PostgreSQL instance; do not run legacy seed scripts against real data.
- Prisma 7 config is in `prisma.config.ts`; `DATABASE_URL` is read there and in `src/config/prisma.js`. Schema and enum truth live in `prisma/schema.prisma`.
- Runtime env is loaded with `dotenv`; important names used by code include `DATABASE_URL`, `JWT_SECRET`, `PORT`, `CORS_ORIGIN`, `CLOUDINARY_*`, `SMTP_*`, `FRONTEND_URL`, `SUPPORT_EMAIL`, `AI_PROVIDER`, `GEMINI_API_KEY`/`AI_API_KEY`, `GEMINI_MODEL`, `OLLAMA_ENDPOINT`, and `OLLAMA_MODEL`. Do not read or commit `.env` values.
- The server listens on `0.0.0.0`; code defaults to `PORT=3000`, but frontend/mobile comments and defaults assume the backend is usually reachable on port `5000`.
- Route order matters in at least `notificationRoutes.js` (`/read-all` before `/:notificationId/read`) and `participantRoutes.js` (`/jobs/saved` before `/jobs/:jobId`).

## Web Admin (`web_admin`)
- Stack is Next `16.4.3`, React `19.2.4`, TypeScript, Tailwind CSS 4, and shadcn with `components.json` style `radix-nova`, `rsc: true`, base color `neutral`, lucide icons.
- Commands: `npm run dev` starts `next dev -H 0.0.0.0 -p 3001`; `npm run build`; `npm run start`; `npm run lint`.
- This app uses root `app/`, `components/`, and `lib/`; there is no `src/` directory. Keep route files under `app/`, shadcn primitives under `components/ui`, and API helpers in `lib/apiClient.ts`.
- `lib/apiClient.ts` is the centralized backend client. It unwraps the backend envelope `{ success, data, message }`, injects the admin JWT from `localStorage`, and uses `NEXT_PUBLIC_API_URL` with fallback `http://172.20.10.2:5000/api`.
- Admin auth stores `uam_admin_token` and `uam_admin_user` in `localStorage`. Pages that use browser APIs are client components.
- Preserve the Spanish UI/code-comment convention and institutional color `#0099a8` from existing panel guidance. Images/logos are expected under `public/assets` in current code, despite older guidance mentioning `public/logos`.
- Next 16 is newer than most training data; check `node_modules/next/dist/docs/` for APIs that may have changed before editing framework-sensitive code.

## Mobile App (`app_movil`)
- La única familia tipográfica de la app es Poppins, mediante `AppTextStyles` y el tema compartido. Los títulos principales de sección usan `AppTextStyles.pageTitle` (32 px, negrita, color institucional `#0099a8`), tomando Mi Perfil como referencia; los textos y botones secundarios conservan su jerarquía menor.
- Reutilizar `SectionBackdrop`, `InstitutionalHeader` y `SectionEntry` para fondos, ilustraciones y entradas coherentes. Inicio y Mi Perfil llevan formas/degradados sutiles; evitar ilustraciones repetidas, controles duplicados y acciones técnicas expuestas. La mascota de los buzones sin notificaciones es `assets/no_noti.png`.
- Flutter app uses Dart SDK `^3.11.1`, Riverpod, GoRouter, Dio, ScreenUtil, secure storage, image picker/cropper, Lottie, and video player.
- Typical checks from `app_movil`: `flutter pub get`, `flutter analyze`, and `flutter test`. Tests cover auth, role navigation, session races and responsive screens under `test/`.
- Entry point is `lib/main.dart`: it calls `ApiConfig.determineBaseUrl()` before `runApp`, then wraps the app in `ProviderScope` and `ScreenUtilInit`.
- API base URL comes from `--dart-define=API_BASE_URL=...` when provided. Otherwise web uses `http://localhost:5000/api/`, and mobile probes hard-coded Wi-Fi/hotspot IPs in `lib/core/config/api_config.dart`.
- Routes are centralized in `lib/core/router.dart`; auth redirects depend on `sessionProvider`, and protected route names are explicitly listed there.

## Cross-App Contracts
- When changing backend routes, response envelopes, auth token behavior, or Prisma enums/models, update consumers in both `web_admin/lib/apiClient.ts` and `app_movil/lib/**` as needed.
- Business/API context exists in `backend_api/bolsa_uam.md`, but prefer executable truth from `backend_api/prisma/schema.prisma`, `backend_api/src/routes`, and current consumers when they disagree.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
