# AGENTS.md

ALink is a Chinese-language Vue 3 SPA for bookmark/category navigation. Data lives in Supabase (`apps-db`, exposed schema `web_nav`); the app is a pure static build deployed to GitHub Pages.

## Commands

- `npm ci` — use npm. `package-lock.json` is tracked and is what CI uses.
- `npm run dev` — Vite dev server, http://127.0.0.1:5173
- `npm run build` — `vue-tsc -b && vite build`; the only typecheck/verification gate
- `npm test` — Vitest unit tests (`src/**/*.spec.ts`); `npm run test:watch` for watch mode. CI runs it before the build.
- `npm run preview` — serve the production build
- `npm run deploy` — manual `gh-pages` publish; normally not needed, CI deploys on push to `main`
- No ESLint or Prettier exist.

Package-manager trap: an untracked, stale `pnpm-lock.yaml` exists locally and omits `sortablejs`. Running `pnpm install` produces a `node_modules` where `npm run build` fails on missing `sortablejs`. Ignore/delete it and stay on npm.

## Setup and environment

- No `.env` is required: `src/lib/supabase.ts` hardcodes fallback Supabase URL/key/schema. `.env.example` documents `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SUPABASE_SCHEMA` (default `web_nav`). Never commit `.env`.
- Table names in queries are unqualified (`from('categories')`); the schema comes from the client's `db.schema`. Do not prefix `web_nav.`.
- Per-user isolation is enforced by Supabase RLS, not by explicit `user_id` filters on reads. `user_id` is still written on insert.
- No migrations, SQL, or Supabase CLI config live in this repo. Schema changes happen in the Supabase project, not here.
- `README.md` is partly stale: guest mode and automatic new-user seed data were removed. `DEFAULT_SEED_DATA` is empty, legacy guest keys are purged on boot, and the app always opens the auth modal when signed out. All mutations require login.

## Architecture

- No router and no backend. `src/App.vue` composes the whole screen and owns every modal's open state; new screens are typically new modal state plus a component under `src/components/`.
- Pinia stores: `nav` (all category/website data and CRUD), `auth`, `theme`. Store mutations call `ensureSession()` and throw when unauthenticated; `App.vue` `checkAuth()` opens the auth modal.
- Boot order in `App.vue` `onMounted` matters: hydrate local cache → `authStore.initAuth()` → background `navStore.fetchData()`. Keep cache-first behavior to avoid blank screens and login/theme flashes.
- `nav.activeCategoryId` uses sentinel values `'ALL'` and `'UNCATEGORIZED'`, not database IDs. Any filtering or navigation code must handle them.
- `src/lib/persistence.ts` is a per-user stale-while-revalidate cache in localStorage (`alink_nav_cache_v1`), not the source of truth. If you add fields to `Category`/`Website`, extend `toCategory`/`toWebsite` and bump `CACHE_VERSION`; otherwise the new fields are silently dropped on the next reload.
- Logout in `src/stores/auth.ts` intentionally clears memory, Supabase auth keys, and nav cache before best-effort server revocation, then clears again. Preserve that order; it guarantees a refresh cannot restore the old session.
- Drag-and-drop reordering uses `sortablejs` plus the custom `src/utils/dragAutoScroll.ts`. All drag containers go through `createCardSortable()` in `src/utils/sortable.ts` — do not hand-roll another `Sortable.create` config. Order persists through the `web_nav.reorder_websites` / `web_nav.reorder_categories` Supabase RPCs (one request per drag; only rows whose `order_index` actually changed are sent). `saveBatch*Order` throws on any failure so the store can roll back and the UI can report it; never reintroduce silent `console.error`-only failures. Test drag behavior on both desktop and mobile because cards live inside scroll containers.
- Modals are mounted with `v-if` + `defineAsyncComponent` in `App.vue`, so each modal's `watch(() => props.isOpen, …)` must pass `{ immediate: true }` — a plain watch never fires when the component mounts with `isOpen` already `true`. Every modal also calls `useModalA11y()` (`src/composables/useModalA11y.ts`) for Esc/focus trap/focus return, and marks its panel with `role="dialog"`, `aria-modal="true"`, `aria-label` and `tabindex="-1"`.
- Favicon fallback candidates live only in `getFaviconCandidates()` (`src/utils/index.ts`). Resolved domains are persisted for 30 days through `src/lib/persistence.ts`; keep the candidate list short (each entry is a real network request per card).
- All `localStorage` access goes through `src/lib/persistence.ts` (nav cache, active category, search history, search engine, favicon cache). Do not call `localStorage` directly from components.
- TypeScript is strict beyond defaults: `noUnusedLocals`, `noUnusedParameters`, and `erasableSyntaxOnly` (no enums, namespaces, or constructor parameter properties). Any violation fails `npm run build`.

## UI and styling

- `DESGIN.md` (filename is misspelled) is the design contract: Minimalist Flat. Zero shadows (also force-enforced globally with `box-shadow: none !important` in `src/style.css`), no gradients, `rounded-none`, high-contrast black/white with accent `#ff3366`, and `border-2` structure.
- Tailwind is v3 with class-based dark mode (`darkMode: 'class'`). Write explicit `dark:` variants (`bg-white dark:bg-black`, `border-black dark:border-white`); do not assume automatic dark colors.
- Theme key is `alink_theme`. `index.html` reads it in an inline script before Vue mounts to prevent FOUC, so theme changes must be mirrored in both `index.html` and `src/stores/theme.ts`.
- Icons: import from `@lucide/vue`. `lucide-vue-next` is installed but unused — do not import it.
- Category icons are whitelisted twice: `COMMON_ICONS` in `src/utils/index.ts` (picker) and `ICON_COMPONENTS` in `src/components/common/DynamicIcon.vue` (renderer). An unregistered name silently renders as `Folder`.
- Website icons must go through `WebsiteIcon.vue`, which handles lazy loading, multi-tier favicon fallback, and the generated identicon fallback. Don't add direct favicon `<img>` URLs.
- All user-facing copy and most comments are Chinese. Keep new UI strings Chinese.

## Deploy

- `.github/workflows/deploy.yml` runs on pushes to `main`: `npm ci` → `npm run build` → GitHub Pages.
- Vite `base` is `/alink/` in production and `/` in dev. Use `import.meta.env.BASE_URL` for runtime asset paths rather than hardcoded root paths.
- `dist/` is gitignored build output; never commit it.
- Commit messages follow Conventional Commits with Chinese subjects, e.g. `fix(auth): ...`, `feat(reorder): ...`.
