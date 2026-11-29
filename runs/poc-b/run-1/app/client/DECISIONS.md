# Client decisions

- Tailwind CSS v4 via `@tailwindcss/vite` (no PostCSS config). System font stack, no external fonts or network calls.
- Navigation is a fixed sidebar on desktop and a compact top bar with four always-visible icon tabs on mobile, so the
  links stay reachable at 375px without a hamburger toggle.
- Transactions render as a CSS-grid list (one element per row, `data-testid="transaction-row"`) that reflows into
  stacked cards on mobile instead of duplicating markup for two layouts.
- Filter labels are worded "Income / expense", "Categories", "From" and "To" so they never collide with the form labels
  `Type`, `Category` and `Date` when matched by label text.
- Search is debounced by 300 ms; any filter or sort change resets to page 1. Page size is fixed at 20.
- CSV export is a plain link click to `/api/transactions/export.csv` with the current filters and sort (no pagination).
- The transaction form's Type is a select defaulting to Expense; changing it clears an incompatible category.
- Budget form: category is disabled when editing (only the limit can change); the month comes from the page's month
  selector. Duplicate budgets are caught by the server (409) and shown in a toast.
- Deleting a category closes the confirmation dialog either way; on `CATEGORY_IN_USE` the server message is shown in a toast.
- Dashboard shows the empty state only when the month, the 6-month trend and the budgets are all empty; summary cards
  still render `$0.00`.
- Over budget (spent > limit) uses a red bar, a red "Over budget" label and the exceeded amount; 85%+ uses amber.
- Colour inputs use the native `<input type="color">`, which always yields a valid `#rrggbb` value.
- Toasts auto-dismiss after 6 seconds and can be dismissed manually; at most four are kept.
- Descriptions and names have an HTML `maxLength` above the server limit so over-long input still produces a visible
  validation message instead of being silently truncated.
