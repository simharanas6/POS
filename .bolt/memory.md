# Project memory

## Product intent & audience

- Billing/inventory application: bills for customers (search or walk-in), stalls (stock, sales, visitors), products, customers, sourcing & manufacturing, accounts, invoicing, pre-orders.
- Role-based access: super_admin, office_manager, POS Cashier (POSC), Pre-order Clerk (PrOrC); super admin exclusive: team/access management, user creation, category creation. Sidebar and screens adapt to role via page guards; role labels shown in Layout.
- Auth: pre-provisioned named accounts (user ID or email + password); user creation gated by an edge-function role whitelist; no open registration.
- **Invoicing is a full POS/billing module** with two tabs: POS counter (tap-to-bill checkout with a Bill date field for custom/past-date historic invoicing) and Bill history (searchable past bills with itemised view and PDF re-download).
- **Scan Bills** tab: parse scanned/photographed bills, auto-extract vendor, date, bill number, total, GSTIN, phone; batch upload; saving a purchase records an Accounts expense (sourcing imports too).
- **Sourcing & Manufacturing tab:** vendors, raw material imports, price comparison, manufacturing batches; per-vendor pricing by location, recommendations for low-stock items.
- **Product scan** (`productscan` section of Products): upload price-list screenshots, parse rows, bulk "Add to Products" at zero stock.
- **Manual stock counts:** Products stock column inline-editable (count or −/+ stepper); saves immediately; low-stock red highlight preserved.
- Team & Access and User Management merged into one super-admin tab.
- Cross-device expectation: data identical and current on web and mobile simultaneously; real-time sync is a core requirement.

## Brand personality & voice

- Technical, direct, troubleshooting-oriented; actionable next steps and exact error reporting over generic reassurance.
- Plain-language summaries of what changed and why, with honest caveats (OCR quality, per-device sign-in, feature gaps).

## Visual design & UX direction

- **Invoicing:** two tabs — POS counter and Bill history. Bill date field on counter for historic dating. History rows: bill number/customer search, date, channel, payment method, total; expandable itemised view; Download PDF per row (works for old bills that never had a PDF).
- **Customer selection on bills:** searchable input (name/phone), up to 6 results; selection locks as highlighted card with "Change" button; empty search = walk-in with inline name/phone creation.
- **Team & Access:** one card per member (login, job details, access level); add/reset password/enable-disable/delete/edit; role dropdown includes POSC/PrOrC with hierarchy-aware labels.
- **Stalls stock sheet:** "Add an older sale manually" section; entries appear in sold and visitors lists.
- **Import pattern:** per-section import modal (upload or pasted rows, preview, bulk import); accepts Excel and CSV.
- **Scan UX:** multi-image upload; editable extracted fields per row/card; raw-text viewer; guidance that clear images read better.
- **Price comparison table:** grouped by material; vendor, ₹/kg, location; highlights cheapest, highest quote, per-unit saving.
- **Manufacturing:** batch cards + summary (planned/in-progress/completed); "Begin"/"Mark finished" buttons.
- Login: password eye-toggle (lucide-react), inline red errors naming the failure cause.
- Company Details: logo upload with client-side resize to data URL, preview, remove; square logo recommended.
- PDF invoices (jsPDF): branded with logo, address, GSTIN, itemised table, totals; generated at checkout and re-downloadable from history.
- Mobile-aware: autocorrect handled; short search lists for phone scannability.
- Realtime updates: DB changes propagate to all signed-in devices within ~1s without refresh; sign-in sessions remain per-device.
- Global design instructions exist in `.bolt/prompt` — not restated here.

## Decisions, constraints & rationale

- **Historic invoicing:** invoices table gained a bill-date column; historic bills (past dates) deliberately do **not** subtract from today's stock and do **not** create order-tracking entries — goods predate today's count. Their PDF and Accounts income entry are dated to the chosen bill date. Today's bills behave exactly as before.
- **User-creation auth fix v2 (root cause):** edge function rewritten to verify the caller's credential **directly with the auth service** (prior approach relied on an RLS-dependent DB read that could silently fail). Redeployed; awaiting user retry.
- **Role hierarchy enforced server-side:** only super admins can create IDs; new IDs limited to office_manager, POSC, PrOrC; nobody can mint/demote at or above their own level.
- **Clearer creation errors:** duplicate user ID/email returns explicit "already taken" message.
- **Realtime sync:** Supabase realtime publication enabled; realtime hook wired into all data pages (now including Bill history) so fetches refetch on DB change.
- **Faster OCR:** parallel readers (up to 4) plus pre-processing (grayscale, contrast, sharpen); ~5–10x batch speedup.
- **New roles POSC/PrOrC:** role-scoped visibility (POSC: Invoicing/Products/Customers; PrOrC: Pre-orders/Products/Customers); edge function whitelist extended.
- **DB-driven categories:** super-admin "Categories" button on Products; all pickers read saved list.
- **XLSX export:** export buttons on Products, Customers, Accounts.
- **Vendor price tracking:** per-material quotes with locations; recommendations keyed to stock ≤10.
- **Dual sign-in pathway:** standard login route, then automatic retry via secure server function before erroring.
- **Provisioned test credentials:** `simharana` / `Rudra@006#`; `ravisb` / `amithbhyrappa`. Email accepted in place of user ID.
- Customer search over dropdown: explicit user request.
- **Framework:** vite-react; no extra UI/icon packages beyond lucide-react unless requested (jspdf added for invoices); `@/` path alias; JSX + Tailwind + React hooks.
- CSV import for price quotes deferred until bulk logging is needed.

## Open questions & assumptions

- **Awaiting user retry of user creation** after the auth-service-verification rewrite; if it still fails, need exact red error text and which role was being created.
- **Bill history / POS rebuild awaiting user verification:** two-tab layout, custom bill dates, history PDF re-download.
- No "re-download old bill" button needed anymore — now shipped in Bill history; confirm it meets the earlier request.
- Unconfirmed whether user verified: realtime sync on two devices, team merge, new roles, logo upload, PDF invoices, DB-driven categories, XLSX export, manual stall entries, scan features, manual stock editing.
- Earlier login failures unresolved — awaiting exact red error text and whether user ID or email was used.
- Assumption: preview panel may serve stale build; user may need manual refresh.
- Assumption: mobile autocorrect could alter user ID or capitalize password — unconfirmed.
- Assumption: bill flow (items, totals, submission) works beyond customer selection.
- OCR accuracy on poor photos/faded prints may need manual correction; feedback pending.
- Product→raw-material mapping for sourcing recommendations is inferred; not user-confirmed.
- How pack sizes from scans map to stock units (packs vs grams) not yet clarified.
- Edge case to watch: editing/deleting historic bills and how bill-date interacts with Accounts reports — not yet addressed.