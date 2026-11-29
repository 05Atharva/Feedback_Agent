# Ledgerly client

React 18 + Vite + Tailwind CSS 4 + React Router 6 single-page app (TypeScript, `strict: true`). Charts use Recharts.

## Scripts (run from `app/client/`, or with `-w client` from `app/`)

| Script | Purpose |
|---|---|
| `npm run dev` | Vite dev server; `/api` is proxied to `http://localhost:${API_PORT ?? PORT ?? 4000}` |
| `npm run build` | `tsc --noEmit` then `vite build` into `dist/` (served by the server in production) |
| `npm run preview` | Serve the built app with the same `/api` proxy |
| `npm test` | Vitest + Testing Library (jsdom), single run |
| `npm run test:coverage` | Same with v8 coverage; writes `coverage/coverage-summary.json` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint flat config (typescript-eslint, react-hooks) |

## Structure

```
src/
  api/         types.ts (mirrors the REST contract), client.ts (single fetch wrapper, ApiError with field details)
  hooks/       useAsyncData (loading/error/reload, ignores stale responses), useDebounce, useCategories
  lib/         money (parse/format cents), dates (months, labels), validation (mirrors server rules), serverErrors
  components/  Layout/nav, Modal, ConfirmDialog, Toast, Field, MoneyInput, MonthPicker, ProgressBar,
               EmptyState, CategoryDot, Button/IconButton, forms (Transaction, Category, Budget), icons
  pages/       Dashboard, Transactions, Categories, Budgets
  test/        setup and fetch-mock helpers
```

## Key behaviours

- All requests go through `src/api/client.ts` using relative `/api` URLs. Failed responses are parsed from the
  `{ error: { code, message, details } }` envelope into an `ApiError`; its message is shown in a toast and `details`
  are mapped onto form fields.
- Amounts are typed as decimals and converted to integer cents (`lib/money.ts`); display is en-US USD (`$1,234.50`).
- Forms share one component for create and edit, validate client-side with the same rules as the server, and show
  messages next to each field (`data-testid="form-error"`).
- Accessibility: every control has a visible label, dialogs use `role="dialog"`, `aria-modal`, focus trap, Escape to
  close and focus restore, icon buttons carry `aria-label`s, and charts have text alternatives.
- Test hooks required by the spec (`nav`, `transaction-row`, `category-row`, `budget-row`, `summary-*`,
  `month-select`, `search-input`, `filter-type`, `pagination-next|prev`, `toast`, `form-error`, `empty-state`) are
  set in the corresponding components.
