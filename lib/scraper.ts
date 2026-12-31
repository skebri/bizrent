import type { CarDetails, CarListing } from "./types";

const SITE = "https://www.polovniautomobili.com";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const MAX_RESULTS = 12;

export interface SearchCriteria {
  brand: string;
  model?: string;
  yearFrom?: number;
  yearTo?: number;
  priceFromEur?: number;
  priceToEur?: number;
  mileageToKm?: number;
  fuel?: keyof typeof FUEL;
  gearbox?: keyof typeof GEARBOX;
  bodyType?: keyof typeof BODY;
  page?: number;
}

export interface SearchResult {
  cars: CarListing[];
  totalFound: number | null;
  searchUrl: string;
  note?: string;
}

// Our names on the left, the site's filter values on the right.
export const FUEL = {
  benzin: ["gasoline"],
  dizel: ["diesel"],
  hibrid: ["hybrid", "hybridGasoline", "hybridDiesel", "plugInHybrid"],
  elektricni: ["electric"],
  tng: ["gasolineLpg"],
  metan: ["gasolineCng"],
} as const;
export const GEARBOX = {
  manuelni: ["manual4Gears", "manual5Gears", "manual6Gears"],
  automatski: ["automatic"],
} as const;
export const BODY = {
  limuzina: ["sedan"],
  hecbek: ["hatchback"],
  karavan: ["caravan"],
  kupe: ["coupe"],
  kabriolet: ["cabrioletOrRoadster"],
  monovolumen: ["minivan"],
  dzip: ["suv"],
  pickup: ["pickup"],
} as const;

/** "Škoda" -> "skoda", "Mercedes-Benz C 200" -> "mercedes-benz-c-200". The site maps slugs to its own names. */
function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, "dj")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const toInt = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : parseInt(String(v ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) ? n : null;
};
const toStr = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

async function fetchPageProps(url: string): Promise<Record<string, unknown>> {
  // Optional escape hatch if the site blocks the host's IP range: a scraping
  // service URL that takes the target as its last query value, e.g.
  // "https://api.example.com/?api_key=KEY&url=".
  const prefix = process.env.SCRAPER_FETCH_PREFIX;
  const target = prefix ? prefix + encodeURIComponent(url) : url;
  const res = await fetch(target, {
    headers: { "User-Agent": USER_AGENT, "Accept-Language": "sr,en;q=0.8", Accept: "text/html" },
    redirect: "follow",
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`polovniautomobili.com returned HTTP ${res.status}`);
  const html = await res.text();
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) throw new Error("polovniautomobili.com returned a page without listing data (possibly a bot check)");
  const data = JSON.parse(match[1]);
  return (data?.props?.pageProps ?? {}) as Record<string, unknown>;
}

function listingUrl(id: string, title: string): string {
  return `${SITE}/auto-oglasi/${id}/${slug(title) || "oglas"}`;
}

function toListing(r: Record<string, unknown>): CarListing {
  const id = String(r.id);
  const title = toStr(r.title) ?? [r.brand, r.model].filter(Boolean).join(" ");
  return {
    id,
    title,
    priceEur: r.priceCurrency === "€" || r.priceCurrency == null ? toInt(r.price) : null,
    year: toInt(r.year),
    mileageKm: toInt(r.mileage),
    fuel: toStr(r.fuel),
    gearbox: toStr(r.gearBox),
    bodyType: toStr(r.chassis),
    brand: toStr(r.brand),
    model: toStr(r.model),
    engineCcm: toInt(r.engineVolume),
    powerKw: toInt(r.power),
    color: null,
    seats: toInt(r.seats),
    city: toStr(r.city),
    url: listingUrl(id, title),
    imageUrl: toStr(r.imageMain),
  };
}

const BRAND_ALIASES: Record<string, string> = {
  vw: "volkswagen",
  mercedes: "mercedes-benz",
  merc: "mercedes-benz",
  "alfa": "alfa-romeo",
  "land-rover-range-rover": "land-rover",
  "range-rover": "land-rover",
};

function buildSearchUrl(c: SearchCriteria, withModel: boolean): string {
  const q = new URLSearchParams();
  const brand = slug(c.brand);
  q.set("brand", BRAND_ALIASES[brand] ?? brand);
  if (withModel && c.model) q.append("model[]", slug(c.model));
  if (c.yearFrom) q.set("yearFrom", String(c.yearFrom));
  if (c.yearTo) q.set("yearTo", String(c.yearTo));
  if (c.priceFromEur) q.set("priceFrom", String(c.priceFromEur));
  if (c.priceToEur) q.set("priceTo", String(c.priceToEur));
  if (c.mileageToKm) q.set("mileageTo", String(c.mileageToKm));
  for (const v of c.fuel ? FUEL[c.fuel] : []) q.append("fuel[]", v);
  for (const v of c.gearbox ? GEARBOX[c.gearbox] : []) q.append("gearBox[]", v);
  for (const v of c.bodyType ? BODY[c.bodyType] : []) q.append("chassis[]", v);
  if (c.page && c.page > 1) q.set("page", String(c.page));
  return `${SITE}/auto-oglasi/pretraga?${q.toString()}`;
}

async function runSearch(url: string) {
  const props = await fetchPageProps(url);
  const sr = (props.searchResults ?? {}) as { totalItems?: number; results?: Record<string, unknown>[] };
  const applied = (props.jsonFromQuery ?? {}) as { brand?: unknown; model?: unknown };
  return {
    total: typeof sr.totalItems === "number" ? sr.totalItems : null,
    results: (sr.results ?? []).filter((r) => r.status === "active" || r.status == null),
    brandApplied: Boolean(applied.brand),
    modelApplied: Array.isArray(applied.model) && applied.model.length > 0,
  };
}

export function usingApify(): boolean {
  return Boolean(process.env.APIFY_TOKEN);
}

export async function searchCars(criteria: SearchCriteria): Promise<SearchResult> {
  return usingApify() ? searchViaApify(criteria) : searchDirect(criteria);
}

/* ---------- Apify actor (davidcastro/polovni-automobili-serbia-cars-scraper) ---------- */

const APIFY_ACTOR = process.env.APIFY_ACTOR_ID ?? "dzhCXshRCd0PCaMJ5";
const APIFY_FUEL: Record<keyof typeof FUEL, string[]> = {
  benzin: ["petrol"],
  dizel: ["diesel"],
  hibrid: ["hybrid", "plug-in-hybrid"],
  elektricni: ["electric"],
  tng: ["petrol-lpg"],
  metan: ["petrol-cng"],
};
const BRAND_NAMES: Record<string, string> = {
  vw: "Volkswagen",
  skoda: "Škoda",
  mercedes: "Mercedes Benz",
  "mercedes-benz": "Mercedes Benz",
  citroen: "Citroen",
};

function fromApifyItem(r: Record<string, unknown>): CarListing | null {
  const url = toStr(r.url);
  const id = toStr(r.listingId) ?? (r.listingId != null ? String(r.listingId) : null) ?? (url ? listingIdFromUrl(url) : null);
  if (!url || !id || !listingIdFromUrl(url)) return null;
  const images = Array.isArray(r.images) ? (r.images as unknown[]) : [];
  return {
    id,
    title: toStr(r.title) ?? [r.brand, r.model].filter(Boolean).join(" "),
    brand: toStr(r.brand),
    model: [toStr(r.model), toStr(r.version)].filter(Boolean).join(" ") || null,
    priceEur: r.priceOnRequest === true || (r.currency != null && r.currency !== "EUR") ? null : toInt(r.price),
    year: toInt(r.year),
    mileageKm: toInt(r.mileageKm),
    fuel: toStr(r.fuel),
    gearbox: toStr(r.gearbox),
    bodyType: toStr(r.body),
    engineCcm: toInt(r.engineCc),
    powerKw: toInt(r.powerKw),
    color: toStr(r.color),
    seats: toInt(r.seats),
    city: toStr(r.city),
    url,
    imageUrl: toStr(images[0]) ?? toStr(r.image),
  };
}

async function searchViaApify(c: SearchCriteria): Promise<SearchResult> {
  const perPage = Math.min(Number(process.env.APIFY_MAX_RESULTS) || 10, MAX_RESULTS);
  const page = c.page && c.page > 1 ? c.page : 1;
  const brandKey = slug(c.brand);
  const input: Record<string, unknown> = {
    brand: BRAND_NAMES[brandKey] ?? c.brand,
    withPriceOnly: true,
    includeDetails: true,
    maxResults: perPage * page,
  };
  if (c.model) input.models = [c.model];
  if (c.yearFrom) input.minYear = c.yearFrom;
  if (c.yearTo) input.maxYear = c.yearTo;
  if (c.priceFromEur) input.minPriceEur = c.priceFromEur;
  if (c.priceToEur) input.maxPriceEur = c.priceToEur;
  if (c.mileageToKm) input.maxMileageKm = c.mileageToKm;
  if (c.fuel) input.fuel = APIFY_FUEL[c.fuel];
  if (c.gearbox) input.gearbox = c.gearbox === "automatski" ? "automatic" : "manual";
  if (c.bodyType) input.bodyTypes = [...BODY[c.bodyType]];

  const res = await fetch(
    `https://api.apify.com/v2/acts/${encodeURIComponent(APIFY_ACTOR)}/run-sync-get-dataset-items?timeout=240&format=json&clean=true`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.APIFY_TOKEN}` },
      body: JSON.stringify(input),
      cache: "no-store",
      signal: AbortSignal.timeout(250_000),
    },
  );
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    throw new Error(`Apify returned HTTP ${res.status}: ${body}`);
  }
  const items = (await res.json()) as Record<string, unknown>[];
  const cars = (Array.isArray(items) ? items : [])
    .map(fromApifyItem)
    .filter((car): car is CarListing => car !== null)
    .slice((page - 1) * perPage, page * perPage);
  return { cars, totalFound: null, searchUrl: buildSearchUrl(c, true) };
}

/* ---------- Direct read of the site's own pages ---------- */

async function searchDirect(criteria: SearchCriteria): Promise<SearchResult> {
  const searchUrl = buildSearchUrl(criteria, true);
  let found = await runSearch(searchUrl);
  let note: string | undefined;

  if (!found.brandApplied) {
    return {
      cars: [],
      totalFound: 0,
      searchUrl,
      note: `The site does not know the brand "${criteria.brand}". Check the spelling and search again.`,
    };
  }

  // The site silently drops a model name it does not know and returns the whole
  // brand. Fall back to matching the model words against listing titles.
  if (criteria.model && !found.modelApplied) {
    const words = slug(criteria.model).split("-").filter(Boolean);
    const brandOnly = found.results.length ? found : await runSearch(buildSearchUrl(criteria, false));
    const matching = brandOnly.results.filter((r) => {
      const title = slug(String(r.title ?? ""));
      return words.every((w) => title.includes(w));
    });
    found = { ...brandOnly, results: matching, total: matching.length };
    note = `The site has no exact model named "${criteria.model}" for this brand, so these are listings from the first results page whose title matches it. Try the site's own model name for a complete search.`;
  }

  return {
    cars: found.results.slice(0, MAX_RESULTS).map(toListing),
    totalFound: found.total,
    searchUrl,
    note,
  };
}

/** Accepts a listing URL from this site and returns its numeric id, or null for anything else. */
export function listingIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.hostname !== "www.polovniautomobili.com") return null;
    return u.pathname.match(/^\/auto-oglasi\/(\d+)(\/|$)/)?.[1] ?? null;
  } catch {
    return null;
  }
}

export async function fetchCarDetails(url: string): Promise<CarDetails> {
  const id = listingIdFromUrl(url);
  if (!id) throw new Error("Not a polovniautomobili.com listing URL");
  const props = await fetchPageProps(`${SITE}/auto-oglasi/${id}/oglas`);
  const p = props.productData as Record<string, unknown> | undefined;
  if (!p) throw new Error("Listing not found. It may have been sold or removed.");
  const images = Array.isArray(p.images) ? (p.images as { fileName?: string }[]) : [];
  const brand = toStr(p.brand) ?? "";
  const model = [toStr(p.model), toStr(p.mark)].filter(Boolean).join(" ");
  const title = toStr(p.title) ?? `${brand} ${model}`;
  return {
    id,
    title,
    brand,
    model,
    priceEur: p.priceCurrency === "€" ? toInt(p.price) : null,
    year: toInt(p.year),
    mileageKm: toInt(p.mileage),
    fuel: toStr(p.fuel),
    gearbox: toStr(p.gearBox),
    bodyType: toStr(p.chassis),
    engineCcm: toInt(p.engineVolume),
    powerKw: toInt(p.power),
    city: toStr((p.owner as { city?: unknown } | undefined)?.city),
    color: toStr(p.color),
    seats: toInt(p.seats),
    description: toStr(p.description)?.slice(0, 1500) ?? null,
    equipment: Array.isArray(p.equipment) ? (p.equipment as unknown[]).map(String).slice(0, 80) : [],
    url: listingUrl(id, title),
    imageUrl: toStr(images[0]?.fileName),
  };
}
