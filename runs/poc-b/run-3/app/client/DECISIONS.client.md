# Client decisions

- Tailwind 3 + PostCSS; Recharts 2 for charts; no external fonts or network calls (system font stack).
- Navigation is always visible: sidebar on desktop, a compact brand row plus four icon tabs on mobile (no hamburger, so links are always reachable). One `<nav data-testid="nav">` element.
- Forms open in a portal modal (`role="dialog"`, `aria-modal`); the app is wrapped in `#app-shell`, which gets `inert` while a modal is open. The toast container is outside the shell so it stays visible.
- Modal titles are "New transaction/category/budget", "Edit ..." and "Are you sure?" so they never duplicate button texts such as "Add transaction" or "Delete". Empty states have no action buttons that duplicate the header buttons.
- Transactions list is a single `<ul>` of CSS-grid rows (re-flowed with grid areas below 768px); no duplicated mobile/desktop DOM.
- Page filter labels: Search, Show (`filter-type`: "", expense, income), Filed under, From, To, Sort by. Search is debounced 300 ms.
- If From is after To the list is not requested and a field error is shown.
- Dates are shown as "Mar 5, 2026"; amounts as en-US USD with a separate aria-hidden +/- sign span.
- Dashboard fetches summary, 6-month trend and budgets (for category names/colors) together. Exactly one `empty-state` is shown, only when summary, budgets and trend are all empty.
- CSV export fetches `/api/transactions/export.csv?<filters without paging>` and saves the blob (loading state, error toast).
- Server field errors (`details[].field`) are mapped to form fields; CONFLICT maps to Name (category) / Category (budget). The server message is also shown in a toast.
- Budget create only offers expense categories without a budget in the selected month; edit changes the limit only.
- Month input is `<input type="month">` with previous/next buttons; invalid or cleared values are ignored.
- Route pages are lazy-loaded (React.lazy) with a Suspense page-level LoadingBlock inside Layout; Recharts ships in the dashboard chunk. Sidebar is a full-height flex column on md+ with a sticky inner block, so its background spans the page height.
