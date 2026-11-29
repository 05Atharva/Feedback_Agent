# Client decisions

- Navigation is one `nav` element: left sidebar on desktop, fixed bottom tab bar on mobile (always visible, no collapse toggle, so links stay reachable at 375px).
- Transactions render as a single table; on small screens rows become card-style grids (same `transaction-row` elements).
- Filter controls are labelled "Filter by type", "Filter by category", "Sort by", "From", "To" so they never collide with the form labels "Type"/"Category"/"Date".
- Modal titles read "New transaction/category/budget" and "Edit ..." so the exact button texts "Add ..." are unique on the page.
- Empty-state CTAs are omitted (header buttons only) to avoid duplicate "Add ..." buttons.
- Server errors without a mappable field (409 CONFLICT, CATEGORY_IN_USE, 500) are shown as a toast; 400 details map to field errors.
- Export CSV fetches the blob with the current filters (no paging) and triggers a download, so failures can show a toast.
- Budget category list is not pre-filtered for existing budgets; the server's 409 is shown instead.
- Money: Tailwind v3, Recharts, system font stack; colors chosen for WCAG AA text contrast.
