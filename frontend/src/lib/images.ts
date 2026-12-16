// Slug-matched local artwork shipped in /public. Used as the fallback when a
// category or brand record has no image or its remote image fails to load.
const CATEGORY_ART_SLUGS = new Set([
  "accessories",
  "firewalls",
  "ip-phones",
  "laptops",
  "modules-cards",
  "optical-network",
  "routers",
  "servers",
  "smartphones",
  "storage",
  "switches",
  "transceivers",
  "wireless",
]);

export function categoryArt(slug?: string | null): string | null {
  return slug && CATEGORY_ART_SLUGS.has(slug) ? `/categories/${slug}.svg` : null;
}

const BRAND_ART_SLUGS = new Set([
  "alibaba-cloud",
  "amd",
  "cisco",
  "dell-emc",
  "fortinet",
  "hpe",
  "huawei",
  "intel",
  "juniper",
  "lenovo",
  "nvidia",
  "palo-alto",
  "supermicro",
  "ubiquiti",
]);

export function brandArt(slug?: string | null): string | null {
  return slug && BRAND_ART_SLUGS.has(slug) ? `/brands/${slug}.svg` : null;
}
