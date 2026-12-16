Rebuild and populate it from
the spreadsheet `digimart-catalog.xlsx` (project root), using router-switch.com
as the structural and UX reference. Work through the steps in order, and stop
and ask me before anything destructive that the steps don't cover.

## Step 1: Inspect first
Tell me:
- which framework, ORM and database the project uses
- which tables/models exist for categories, brands, products and images
- how pages (home, category, product, brand, search) get their data
Create any missing tables using the project's own migration approach. Don't
change other existing tables without telling me.

## Step 2: Target schema
- categories: id, name, slug (unique), parent_id (self-reference), description,
  image_url, active
- brands: id, name (unique), slug (unique), logo_url, description
- products: id, sku (unique), name, brand_id, category_id, mpn (manufacturer
  part number), condition (default 'NEW'), price_ngn (numeric 12,2), stock
  (int), description, active (boolean),
  price_usd_source (numeric 12,2, nullable), fx_rate_used (numeric, nullable),
  price_source ('manual' or 'converted'), price_updated_at (timestamp)
- product_images: id, product_id, url, is_primary, sort_order

## Step 3: Remove existing catalog data (with safeguards)
- Delete ONLY the catalog tables, in foreign-key order: product_images, then
  products, then brands, then categories (plus any join tables belonging to
  them, such as product_categories or product_attributes).
- Do NOT touch users, admins, customers, orders, order_items, payments,
  settings or any other table.
- First show me the row count of each catalog table, and check whether any
  orders or carts reference existing products. If they do, STOP and ask me
  what to do. Don't delete those or break those records.
- Back up first (pg_dump or an export of the affected tables to
  backup/catalog-<date>.sql) and tell me where it is.
- Do the wipe and the whole import (Steps 4 to 6) in ONE transaction, so a
  failure restores the old data automatically.
- Refuse to run if the database looks like production (NODE_ENV=production or
  a non-local host) unless I pass --confirm-wipe. Print the database name and
  host before wiping.
- Reset ID sequences after the delete.
- Remove or disable old seed files and code that re-create the old sample data
  on restart.

## Step 4: Import MY data (sheets: Categories, Brands, Products)
- Categories: insert parents first, then sub-categories linked through the
  "Parent" column.
- Brands: generate any missing slug (lowercase, spaces to hyphens, e.g.
  "Palo Alto" -> "palo-alto"). Merge "Website Logo URL" and "Database Logo URL"
  into one logo_url.
- Products: look up brand_id by brand name and category_id by category name or
  slug. Yes/No -> true/false. Skip empty image URLs. Mark price_source =
  'manual' (these prices are already in NGN), active = true.
- Fix these category mistakes in the data:
  - TPL-SG1024D: Accessories -> Switches
  - UBI-USW-LITE-8POE: Wireless -> Switches
  - MTK-HAPAX3: Firewalls -> Routers
  - TPL-EAP245, UBI-U6-ENT, UBI-U6-PRO: Wireless -> Indoor Access Points
- Trim whitespace. Reject any row with a missing SKU, name or price and list
  those rows for me instead of guessing.

## Step 5: Expand the category tree (names only)
Use the sheet "RS Product Categories" only for category NAMES. Add its
sub-categories under the matching top categories (e.g. Routers > Small
Business Routers) and map its top categories onto mine (Optical Access Network
-> Optical Network, Storages -> Storage, and so on). Skip the item counts.
Don't import the sheets "RS Product Series", "RS Product Images" or "RS Brands"
except to add brand names that are missing from my Brands sheet.

## Step 6: Import extra products from "RS Product Prices", converted to Naira
Columns: Top Category, Product Series, Product Name, SKU, List Price (US$),
Sale Price (US$), Discount %, Product URL.

Price conversion:
- Read the rate from the environment variable USD_NGN_RATE (default 1365).
  Never hard-code it anywhere else.
- Read MARKUP_PERCENT (default 0) for margin, shipping and import duty, and
  VAT_PERCENT (default 0; Nigeria's VAT is 7.5%).
- Base USD = Sale Price if present, otherwise List Price. If both are empty,
  skip the row and list it in the report.
- price_ngn = base_usd x USD_NGN_RATE x (1 + MARKUP_PERCENT/100) x
  (1 + VAT_PERCENT/100), rounded to the nearest 500 Naira.
- Store price_usd_source, fx_rate_used, price_updated_at and
  price_source = 'converted' on every converted product.
- Create a command (e.g. `npm run reprice -- --rate 1380`) that recalculates
  all 'converted' prices from price_usd_source with a new rate, without
  re-importing, and never touches 'manual' prices.

Cleaning:
- About 8,000 of the 9,600 rows have no SKU. Use the model code at the start of
  the Product Name (the text before the first comma, e.g. "IPC2702-VR-VP") as
  the SKU. De-duplicate by SKU, keeping the row that has a price.
- About 1,400 rows have no Top Category. Work it out from the Product Series or
  Product URL; put anything you can't place into "Uncategorised" and report
  the count.
- Some prices look wrong (e.g. a basic 1.3MP camera at US$3,464). Don't import
  silently: write rows where Sale Price > List Price, or the price is above
  US$100,000 or below US$1, to review/flagged-prices.csv.
- Brand: take it from the start of the product name or series where it is
  clear; otherwise leave brand_id empty and report the count.
- Do NOT import images, descriptions, Product URLs or any other text from
  router-switch.com. Products get no image or description until I add my own.
- Import these products with active = false, so nothing goes live until I have
  reviewed the prices.

## Step 7: Build the site features (layout and behaviour only)
Model these on https://www.router-switch.com/ but with my own branding
(Digimart). Don't copy their text, product descriptions, images, logos, or
prices, and don't hotlink their image URLs.
- Header with a mega-menu: top categories expanding into sub-categories
- Category page: product grid/list, filters (brand, price range, condition, in
  stock), sorting, pagination
- Product page: image gallery (with a clean placeholder when there is no
  photo), name, SKU, manufacturer part number, brand, condition, price in NGN
  (formatted as ₦1,250,000), stock status, "Add to cart" and "Request a quote"
  buttons, description/specs tabs, related products
- Brand pages, site search with suggestions, breadcrumbs
- Footer with category links and contact details
- Public pages show only active products. In development, an environment
  variable SHOW_DRAFTS=true also shows inactive products so I can review them.

## Step 8: Make it repeatable and verify
- Put the import at scripts/import-catalog.(ts|py|js), matching the project's
  language. Support --dry-run (reports what would happen without writing).
- After running, print the counts per table, how many products were converted,
  skipped and flagged, and the first 20 converted prices as:
  name | US$ | rate | formula result.
- Spot-check three products with their brand and category names.
- Open the home, category and product pages and confirm they really show the
  data. If something doesn't, find out why and fix it.

Finish with a short summary: what you created, what you changed, files
written (including the backup and flagged-prices.csv), and anything that needs
my decision.