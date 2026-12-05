# Tree Recycling

Each January, Troop 150/5150 picks up Christmas trees and wreaths from curbs
and runs a drop-off lot, as a fundraiser. This document is in two parts:

1. **[Season runbook](#season-runbook):** what to do each year to get ready.
2. **[How it works](#how-it-works):** architecture, implementation, local
   development, and troubleshooting.

---

## Season runbook

Work through these steps on a branch, test on its preview site, then merge to
`main`. Plan on an hour or two, plus time for volunteers to try the preview.

### 1. Update the season settings

Edit [`src/config/treeRecycling.json`](../src/config/treeRecycling.json). It
holds only what changes each year:

```json
{
  "collectionDate": "2027-01-09",
  "requestDeadline": "2027-01-07",
  "pickupTreeDollars": 20,
  "pickupWreathDollars": 15,
  "dropOffTreeDollars": 15,
  "dropOffWreathDollars": 15
}
```

| Setting | Meaning |
| --- | --- |
| `collectionDate` | Pickup day. Its year also names the Tree Recycling sheet's tabs (see step 3). |
| `requestDeadline` | Last day to request a pickup. Requests close at midnight Pacific at the end of that day. |
| `pickupTreeDollars`, `pickupWreathDollars` | Curbside pickup prices. |
| `dropOffTreeDollars`, `dropOffWreathDollars` | Drop-off prices, whether prepaid online or paid at the lot. |

Everything else is worked out from these
(`buildSettings` in [`settings.ts`](../src/lib/treeRecycling/settings.ts)):
the pickup date shown on the page, the "may be delayed overnight to Sunday"
note, the "9am on Saturday, January 9th" curb time on receipts and the form,
the deadline shown on the form, and the drop-off dates (the weekend before
pickup through the weekend after, so January 2–17 for a January 9 pickup).

There is no "open" date: **the form is live as soon as it is deployed.**
Pickup requests close automatically after `requestDeadline`, and drop-off
prepayment after the last drop-off day. Until then, "Tree Recycling" is also a
top-level menu item; afterward it moves back under Troop Info (the
`promoteWhileTreeRequestsOpen` flag in `src/config/menu.json`). Merge to `main`
only when you're ready for people to start using the form.

Things that rarely change are in code rather than settings. Edit them there if
needed:

- Form limits, support email (trees@troop150.org), and "How did you hear about
  us?" choices: `buildSettings` in `settings.ts`.
- Drop-off location, address, and hours: `buildSettings` in `settings.ts`
  (used on the page, the form, receipts, and the confirmation page).
- Service area: see step 2.

### 2. Review the service area (only if it changes)

The ZIP codes and boundaries are defined in
[`scripts/build-service-area.py`](../scripts/build-service-area.py) (`ZIPS`
for every ZIP code served, plus a boundary for each one served only in part),
which generates `src/config/treeRecyclingServiceArea.json`. To change them,
edit the script and rerun it as its header explains; `--preview map.html` draws
a map to check, and `--image src/assets/tree-recycling-service-area.jpg`
re-renders the map shown on the page (macOS with Google Chrome; Astro makes
the small and full-size web versions from it at build time). Then update the test locations in
[`serviceArea.test.ts`](../src/lib/treeRecycling/serviceArea.test.ts) so each
boundary has a test point on both sides, and run `npm test`.

At the lot, set the Venmo business profile's QR code amount to one tree's
drop-off price in the Venmo app; the website can't change it.

### 3. Check the Tree Recycling sheet

The [Tree Recycling](https://docs.google.com/spreadsheets/d/1TiLXFh8-Y09coQHAvwWLhJput4MCw75az0uFoUwAVh0)
Google Sheet gets four tabs per season, named from the year of
`collectionDate`: **`<year> Pickups`** and **`<year> Drop-offs`** for real
payments, and **`<year> Pickups Test`** and **`<year> Drop-offs Test`** for
Sandbox testing. Each is created automatically, with a header row, on its
first recorded payment, and a tab that exists without a header gets one.
Nothing to do unless you want to pre-format them. Volunteers can add their own
columns or reorder them; the site writes each value under its header name.

If you rename the spreadsheet, nothing breaks; the site uses its ID.

### 4. Write the season post

Copy last year's post in `src/content/posts/` (for example
`tree-recycling-pickup-2026.md`) to a new file, update the `date`, and update
the dates, prices, and deadline in the text. Posts don't read the settings
file, so these must match by hand. Keep the same image unless you have a new
one.

### 5. Check credentials and accounts

These normally carry over, but confirm before the season:

- **Cloudflare Pages** (`troop150-website` → Settings → Variables and Secrets,
  with the environment selector at the top of the page): Production and
  Preview each have the variables in [Configuration](#configuration).
- **Square:** the troop's production webhook subscription to
  `https://troop150.org/tree-recycling/square-webhook` still exists, and its
  signature key matches Cloudflare's Production `SQUARE_WEBHOOK_SIGNATURE_KEY`.
  If anyone regenerated the production access token, update it in Cloudflare.
- **Google Cloud** (`troop150-website` project): billing is active, the budget
  alert is set, and the Maps key and service account key haven't been
  revoked. The sheet is still shared with the service account as Editor.
- **Cloudflare Access** still lists the right people for previews (see
  [Preview access](#preview-access)).

### 6. Test on the preview site

Do this season's work on a branch named **`tree-recycling`**, and it **must
be** that name. Square's Sandbox webhook is registered for that branch's
preview address,
`https://tree-recycling.troop150-website.pages.dev/tree-recycling/square-webhook`,
so on any other branch, test payments won't reach the Tree Recycling sheet.

1. Create the `tree-recycling` branch from `main` (or reuse it if it still
   exists), commit your changes, and push it to
   **pdxtroop150/troop150-website**. Cloudflare doesn't build branches from
   forks.
2. In Cloudflare (**Workers & Pages → troop150-website → Deployments**), wait
   for the preview build to finish.
3. Open `https://tree-recycling.troop150-website.pages.dev/treerecycling`,
   sign in (one-time PIN), and check:
   - An in-area address is accepted and standardized, an out-of-area one gets
     the "outside our pickup area" message, and a made-up one is not found.
   - The form totals match the new prices, for both pickup and drop-off.
   - Paying on Square's Sandbox testing panel (**Test Payment**) returns you
     to the confirmation page.
   - A pickup's row appears in the **`<year> Pickups Test`** tab within a
     minute, and a drop-off prepayment's row in **`<year> Drop-offs Test`**.

### 7. Launch

1. Open a pull request into `main`, review, and merge. The site deploys and
   **the form goes live immediately.**
2. **Smoke test right away, before announcing:** on troop150.org, make one
   real pickup request with a real card or Apple/Google Pay, using your
   own email. Confirm the Square receipt email arrives with the curb note, a
   row appears in the **`<year> Pickups`** tab, and the payment shows in the Square
   Dashboard. Then have the Square admin refund it, and delete the row.
3. Publish the season post and send flyers or emails.

### 8. During and after the season

- Watch the `<year> Pickups` and `<year> Drop-offs` tabs for new rows. The **Notes** column is for
  volunteers; the site never writes to it.
- If a payment appears in Square without a row, see
  [Troubleshooting](#troubleshooting).
- After `requestDeadline`, the pickup option is greyed out and the server
  rejects pickup requests; drop-off prepayment continues through the last
  drop-off day, then the form shows a "season is over" message. No deploy is
  needed for either.
- At the lot, prepaid customers show their receipt or confirmation page. There
  is no check-in list.

---

## How it works

### Customer flow

1. The customer opens [troop150.org/treerecycling](https://troop150.org/treerecycling),
   enters contact info, and chooses **curbside pickup** or **drop-off**. The
   rest of the form follows the choice: pickups ask for the address and pickup
   instructions, and drop-offs show the lot's address, days, and hours. Both
   then ask how they heard about us, tree and wreath counts (at that option's
   prices), and a required additional support amount (which may be $0).
2. For pickups, **Check address** (or the final button) standardizes the address with
   Google and checks the service area, then fills the address fields with the
   postal formatting. If postal records actually differ from what was typed
   (a different ZIP code, city, or street spelling, not just capitalization or
   abbreviations), a dialog asks the customer to confirm the suggested address;
   if they keep their own, payment is blocked until the address changes.
   Out-of-area and unrecognized addresses get a note to email
   trees@troop150.org for mistakes or bulk pickups.
3. **Continue to secure payment with Square** sends the request to the server,
   which repeats every check, creates a Square order and payment link, and
   redirects the customer to Square's hosted payment page (Apple Pay, Google
   Pay, cards). There's no separate review step.
4. After payment, Square returns the customer to `/treerecycling/confirmation`
   on whichever site they started from, and emails a receipt (production
   only; Square's Sandbox never sends email).
5. Square notifies the site that the payment completed, and the site adds a
   row to the Tree Recycling sheet.

Drop-off customers can also skip the website and pay at the lot with Venmo,
cash, or check.

### Components

| Piece | Location |
| --- | --- |
| Season settings | `src/config/treeRecycling.json` (dates and prices), expanded by `buildSettings` in `src/lib/treeRecycling/settings.ts` |
| Service area | `src/config/treeRecyclingServiceArea.json` (ZIP codes and boundary polygons), generated by `scripts/build-service-area.py` |
| Page | `src/content/pages/treerecycling.mdx` |
| Form | `src/layouts/components/TreeRecyclingForm.tsx` (React island) |
| Confirmation page | `src/pages/treerecycling/confirmation.astro` |
| Shared logic | `src/lib/treeRecycling/` (settings and validation, service area, Google address validation, Square client, Google Sheets client, webhook signatures, order lock), with Vitest tests beside each file |
| Server functions | `functions/tree-recycling/` (Cloudflare Pages Functions) |
| Local webhook replay | `scripts/send-test-webhook.mjs` |

The site is static (Astro); the three Pages Functions are the only server code:

| Route | Purpose |
| --- | --- |
| `POST /tree-recycling/validate-address` | Google Address Validation, then the service-area check. |
| `POST /tree-recycling/checkout` | Re-validates everything, then creates the Square payment link and returns its URL. |
| `POST /tree-recycling/square-webhook` | Verifies Square's signature, looks up the payment and order, and appends the sheet row. |

The shared code in `src/lib/treeRecycling/` avoids Astro-only imports so both
the browser form and Wrangler can bundle it. The form and the server run the
same `validatePickupRequest`, so a modified page can't skip a check.

### Address checking and the service area

Google's Address Validation API returns a standardized address, its ZIP code,
and coordinates. An address counts as found only if Google matched a specific
building (`PREMISE` or `SUB_PREMISE`) **and** either confirmed every part of
it or USPS confirms it receives mail. Without that rule, Google "matches"
made-up house numbers on made-up streets.

The service-area check then uses the ZIP code: a ZIP served in full (97035,
97219, 97239) accepts any address, and a ZIP served in part also requires the
coordinates to fall inside that ZIP's polygon. Each polygon follows boundary roads or water from
OpenStreetMap and extends slightly beyond the ZIP, so the ZIP check is always
the outer limit. Current partial ZIPs:

| ZIP | Served area |
| --- | --- |
| 97034 | North of Oswego Lake |
| 97201 | South of US 26 and I-405 |
| 97221 | South of US 26 |
| 97223 | North of Highway 217 |
| 97229 | East of NW Saltzman Road, west of NW Skyline Boulevard, and south of NW Thompson Road |

### Pricing

Trees and wreaths are separate Square line items ("Tree pickup", "Wreath
drop-off", and so on) at the chosen option's configured prices, and a positive
additional support amount is a third. The server computes prices from the settings
file, never from the browser. The tree and wreath lines carry a note that
Square prints on the receipt: for pickups, where and when to put items out;
for drop-offs, where and when to bring them and to show the receipt.

### Data flow: everything rides on the Square order

The site has no database. At checkout, the whole request is stored on the
Square order:

- **Line items** for trees, wreaths, and any additional support, each tagged in its
  metadata with its kind (`tree`, `wreath`, `support`).
- **Order metadata**: pickup or drop-off (`service`), name, email, phone,
  standardized address, ZIP, collection date, customer instructions, how they
  heard about us, and a `source` marker identifying tree recycling orders.
  Square allows at most 10 metadata entries of 255 characters each; a pickup
  uses all 10, so adding a field means combining two. Blank values (the
  address fields on drop-offs) are left out because Square rejects them.

When Square sends `payment.updated`, the webhook function:

1. Verifies the `x-square-hmacsha256-signature` header: an HMAC-SHA256 of the
   request's own URL plus the body, keyed with `SQUARE_WEBHOOK_SIGNATURE_KEY`.
2. Fetches the payment from Square (not trusting the notification's copy) and
   continues only if it's `COMPLETED`.
3. Fetches the order and ignores it unless it carries the tree recycling
   `source` marker.
4. Takes a lock on the order in the `TREE_RECYCLING_DB` D1 database (see
   below). If another notification for the same order holds it, answers
   `200` without doing anything.
5. Appends the row to the `<year> Pickups` or `<year> Drop-offs` tab for
   production Square, or the matching `… Test` tab for Sandbox (creating the
   tab if needed), unless that order ID is already in the tab.
6. Removes the lock.

Square sends several `payment.updated` notifications per payment, sometimes
at the same moment, and retries any that fail. Every one that arrives after
the payment completes would record the order. Checking the tab for the order
ID isn't enough by itself: two notifications can both check before either
has added its row. The lock (`orderLock.ts`) closes that gap. Taking it is a
single database statement, so only one notification at a time can record an
order, and the rest skip it. The lock is removed when recording finishes or
fails. A lock left behind by a function that was stopped partway expires
after 30 seconds, before Square's first retry a minute later. The sheet
remains the only record of what has been added; the database normally holds
nothing. Its one table, `order_locks`, is created on first use.

Errors return `500`, so Square retries. Because every detail lives on the
Square order, any missing row can be rebuilt from Square.

The pickup tabs' columns, in order:

> Square Order ID · Paid At · Name · Email · Phone · Address · ZIP · Trees ·
> Wreaths · Additional Support · Total Paid · Customer Instructions ·
> Collection Date · Square Payment ID · Payment Status · Heard About Us · Notes

The drop-off tabs have the same columns without Address, ZIP, Customer
Instructions, and Collection Date.

Rows are written by header name, not position. When `PICKUP_COLUMNS` (in
`sheets.ts`) changes, each tab is migrated in place on its next write: missing
columns are inserted after the column they follow, and columns that are no
longer used are left alone. `prepareTab` does the same without adding a row.

The confirmation page doesn't need any of this: the form saves the address
and items in the browser's local storage before leaving for Square, and the
confirmation page reads them back (so it works even if Square returns the
customer in a new tab). The saved details expire after a day. Without them,
the page shows general curb instructions instead. (Square's Sandbox doesn't add
`orderId` to the return address, so nothing relies on it.)

### Environments

| | Local | Preview | Production |
| --- | --- | --- | --- |
| Address | `http://localhost:4321` | `https://tree-recycling.troop150-website.pages.dev` | `https://troop150.org` |
| Git branch | any | `tree-recycling` in pdxtroop150 | `main` |
| Square | Sandbox | Sandbox | Production |
| Sheet tabs | `<year> Pickups Test`, `<year> Drop-offs Test` | `<year> Pickups Test`, `<year> Drop-offs Test` | `<year> Pickups`, `<year> Drop-offs` |
| Secrets | `.dev.vars` (git-ignored) | Cloudflare **Preview** variables | Cloudflare **Production** variables |
| Access | none | Cloudflare Access sign-in | public |

`SQUARE_ENVIRONMENT=production` is the single switch for real money: it
selects Square's production API and the real tabs. Anywhere it's unset,
the site uses Sandbox and the test tabs.

### Configuration

| Name | Kind | Notes |
| --- | --- | --- |
| `SQUARE_ENVIRONMENT` | Text | `production` in Production only. Unset everywhere else. |
| `SQUARE_ACCESS_TOKEN` | Secret | Sandbox token (local, Preview) or the troop's production token. |
| `SQUARE_LOCATION_ID` | Text | The Sandbox test location or the troop's real location. |
| `SQUARE_WEBHOOK_SIGNATURE_KEY` | Secret | From that environment's Square webhook subscription. |
| `GOOGLE_MAPS_API_KEY` | Secret | Restricted to the Address Validation API. |
| `GOOGLE_SERVICE_ACCOUNT` | Secret | The service account's JSON key on one line. In Cloudflare, paste it without surrounding quotes. |
| `TREE_SHEET_ID` | Text | The "Tree Recycling" spreadsheet's ID, from its address. |
| `TREE_RECYCLING_DB` | D1 binding | The `tree-recycling` D1 database (see [Order lock database](#order-lock-database)). Locally, `run-wrangler.sh` binds a local database. |

No address settings are needed: Square's return link uses the address the
customer started from, and the webhook verifies signatures against the address
it was called on.

### Accounts

- **Square:** one application in the Square Developer Console, created inside
  the troop's Square account by a team member signed in to it. Its Sandbox side
  serves local development and the preview; its Production side holds the
  production access token, the troop's location ID, and the production webhook
  (see [Square production webhook](#square-production-webhook)). Because the
  app belongs to the troop's account, its production token takes payments into
  that account and doesn't expire. Receipt email settings are in the Square
  Dashboard.
- **Google Cloud project `troop150-website`:** Address Validation API and
  Google Sheets API enabled, billing with a budget alert, one API key, and one
  service account (`tree-sheet@…`) shared as Editor on the spreadsheet.
- **Cloudflare:** the `troop150-website` Pages project, connected to
  pdxtroop150/troop150-website through Cloudflare's GitHub app, the
  `tree-recycling` D1 database, and a free Zero Trust organization for
  preview access.

#### Order lock database

The webhook needs a D1 database bound as `TREE_RECYCLING_DB` in both Preview
and Production; without it, notifications fail with `500` (and Square keeps
retrying for 24 hours). One database serves both, since order IDs from
Sandbox and production never collide.

1. Cloudflare dashboard → **Storage & databases → D1 SQL database → Create
   database**, named `tree-recycling`. No tables or setup are needed.
2. **Workers & Pages → troop150-website → Settings → Bindings → Add → D1
   database**, variable name `TREE_RECYCLING_DB`, database `tree-recycling`.
   Do this for both the **Production** and **Preview** environments.
3. Bindings take effect on the next deployment.

#### Square Sandbox webhook

In the Square Developer Console → application → **Webhooks → Subscriptions →
Sandbox**, one subscription for `payment.updated` points at the `tree-recycling`
branch's preview address,
`https://tree-recycling.troop150-website.pages.dev/tree-recycling/square-webhook`.
Cloudflare keeps that address pointed at the branch's latest build, so it never
needs updating as long as season work happens on that branch. Its signature
key is the Preview `SQUARE_WEBHOOK_SIGNATURE_KEY`. Keep just one Sandbox
subscription, since Preview holds only one key.

#### Square production webhook

In the same application, switched to **Production**, **Webhooks →
Subscriptions** has one subscription for `payment.updated` pointing at
`https://troop150.org/tree-recycling/square-webhook` (not `www.`, which
redirects, and Square doesn't follow redirects). Its signature key is the
Production `SQUARE_WEBHOOK_SIGNATURE_KEY`.

#### Preview access

Cloudflare Zero Trust (free for up to 50 users) protects previews:

- **Preview Websites** (`*.troop150-website.pages.dev`) with the **Allow Troop
  Leaders** policy: `@troop150.org` addresses plus specific Gmail addresses,
  signing in with a one-time PIN emailed by Cloudflare.
- **Preview Websites Tree Recycling Square Webhooks**
  (`*.troop150-website.pages.dev/tree-recycling/square-webhook`) with a
  **Bypass, Include Everyone** policy, so Square can reach the webhook. The
  function still rejects anything without Square's signature.

To check from a terminal: an unsigned `POST` to the webhook path should return
`401 {"error":"Invalid signature"}`, and the page should redirect (`302`) to
`cloudflareaccess.com`.

### Local development

1. Copy `.dev.vars.example` to `.dev.vars` and fill in Sandbox and Google
   values. For the service account key:

   ```bash
   python3 - ~/Downloads/your-key-file.json <<'EOF'
   import json, sys
   key = json.dumps(json.load(open(sys.argv[1])), separators=(",", ":"))
   lines = [l for l in open(".dev.vars").read().splitlines() if not l.startswith("GOOGLE_SERVICE_ACCOUNT=")]
   open(".dev.vars", "w").write("\n".join(lines + [f"GOOGLE_SERVICE_ACCOUNT='{key}'"]) + "\n")
   print("Saved key for", json.loads(key)["client_email"])
   EOF
   ```

2. Run `./run-wrangler.sh` (Pages Functions on port 8788) and `./run-dev.sh`
   (Astro on port 4321) in separate terminals. Astro proxies
   `/tree-recycling/*` to Wrangler.
3. Open `http://localhost:4321/treerecycling`.
4. After paying on Square's Sandbox testing panel, record the payment the way
   Square would:

   ```bash
   node scripts/send-test-webhook.mjs --times 2
   ```

   With no ID it uses your latest completed Sandbox payment. The second
   response should say `already recorded`. Add `--parallel` to send them all
   at once as separate events; for a payment not yet in the tab, exactly one
   should say `added`. (Square's own Sandbox notification also goes to the
   preview, which writes to the same test tab, so it may record the payment
   first.)
5. `npm test` runs the Vitest suite. `npx astro check` and
   `npx tsc --noEmit -p functions/tree-recycling/tsconfig.json` type-check the
   site and the functions.

### Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Local form doesn't appear; console shows `jsxDEV is not a function` | Stale Vite cache. Stop Astro, `rm -rf node_modules/.vite`, restart. |
| Every address check fails | `GOOGLE_MAPS_API_KEY` missing or restricted to the wrong API, or Google billing lapsed. Check Cloudflare's function logs. |
| A real address is "not found" | Google couldn't confirm it to the building. Customers are told to email trees@troop150.org; handle it by hand. |
| Payment works but no row appears | Check the webhook subscription's delivery log in Square's Developer Console, the signature key in Cloudflare, `GOOGLE_SERVICE_ACCOUNT`, and that the sheet is shared with the service account. On previews, check the Access bypass with the `curl` test above. |
| A column's values look misplaced | A header cell was edited. The site matches columns by exact header text, so restore the header's name (or rename it in `RENAMED_COLUMNS`). |
| No receipt email in testing | Square's Sandbox never sends email. Test receipts with the production smoke test. |
| Preview not built after a push | The branch must be in pdxtroop150, not a fork. |
| Preview payments don't add rows | The work must be on the `tree-recycling` branch, since that's the only preview address Square's Sandbox webhook calls. |

Cloudflare's function logs are in the Pages project under **Workers & Pages →
troop150-website**: open the deployment and look for its Functions or real-time
logs.
