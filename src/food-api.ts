// Open Food Facts: free product + calorie database (barcode lookup and text search).
import type { Product } from './types';

const OFF = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,brands,nutriments,serving_quantity';

interface OffProduct {
  code?: string; product_name?: string; brands?: string; serving_quantity?: string | number;
  nutriments?: { 'energy-kcal_100g'?: number };
}

const fromOFF = (p: OffProduct): Product => ({
  name: p.product_name ?? '', brand: p.brands ?? '', barcode: p.code ?? '',
  kcal100: p.nutriments?.['energy-kcal_100g'] ?? null,
  serving: p.serving_quantity ? Number(p.serving_quantity) : null
});

export async function lookupBarcode(code: string): Promise<Product | null> {
  try {
    const r = await fetch(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
    const j = (await r.json()) as { status?: number; product?: OffProduct };
    if (j.status === 1 && j.product) return fromOFF({ ...j.product, code });
  } catch { /* offline or not found */ }
  return null;
}

/** Text search; only returns products that have a calorie figure. Throws when offline. */
export async function searchFoods(q: string): Promise<Product[]> {
  const r = await fetch(`${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=8&fields=${FIELDS}`);
  const j = (await r.json()) as { products?: OffProduct[] };
  return (j.products ?? []).filter(p => p.product_name && p.nutriments?.['energy-kcal_100g'] != null).map(fromOFF);
}
