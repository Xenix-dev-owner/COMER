import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SeedMenuItem } from '../seed-types.ts';

const CARREFOUR_CSV_RELATIVE =
  'public/assets/aistudio/Carrefour_Kenya_Expanded_Catalogue_500plus_82a28e7b.csv';

function resolveCarrefourCsvPath(): string {
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const fromModule = path.resolve(moduleDir, '../../..', CARREFOUR_CSV_RELATIVE);
  if (fs.existsSync(fromModule)) return fromModule;

  const fromCwd = path.resolve(process.cwd(), CARREFOUR_CSV_RELATIVE);
  if (fs.existsSync(fromCwd)) return fromCwd;

  throw new Error(`Carrefour CSV catalogue not found at ${fromModule} or ${fromCwd}`);
}

function parseRfc4180Csv(rawText: string): string[][] {
  const text = rawText.charCodeAt(0) === 0xfeff ? rawText.slice(1) : rawText;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\r' && text[i + 1] === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function parseKesInteger(rawPrice: string): number {
  const trimmed = rawPrice.trim();
  if (!trimmed) return 0;
  const numeric = Number(trimmed.replace(/kes|ksh|,|\s+/gi, ''));
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Math.min(500000, Math.round(numeric));
}

function inferDietaryTags(mainCategory: string, name: string): string {
  const cat = mainCategory.toLowerCase();
  const title = name.toLowerCase();

  if (cat === 'carrefour private label') return 'Carrefour Brand';
  if (cat === 'fresh food') {
    if (/beef|chicken|mutton|lamb|goat|fish|tilapia|salmon|sausage|bacon|pork|ham/.test(title)) {
      return /pork|ham|bacon/.test(title) ? 'Fresh' : 'Fresh,Halal';
    }
    if (/milk|cheese|yogurt|yoghurt|butter|cream|egg|ghee/.test(title)) {
      return 'Fresh,Vegetarian';
    }
    return 'Fresh,Vegan';
  }
  if (cat === 'food cupboard') {
    if (/beef|chicken|tuna|sardine|bacon|pork|ham/.test(title)) {
      return 'Pantry';
    }
    return 'Vegetarian';
  }
  if (cat === 'beverages') return 'Vegetarian';
  if (cat === 'frozen food') return 'Frozen';
  if (cat === 'baby products') return 'Baby Care';
  return '';
}

export function parseCarrefourCsvText(csvText: string): SeedMenuItem[] {
  const rows = parseRfc4180Csv(csvText);
  if (rows.length <= 1) return [];

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const colIndex = (name: string, fallback: number): number => {
    const idx = header.indexOf(name.toLowerCase());
    return idx >= 0 ? idx : fallback;
  };

  const idxCatId = colIndex('catalogue id', 0);
  const idxName = colIndex('product name', 1);
  const idxMainCat = colIndex('main category', 2);
  const idxSubCat = colIndex('subcategory', 3);
  const idxBrand = colIndex('brand', 4);
  const idxUnit = colIndex('pack size / unit', 5);
  const idxPrice = colIndex('listed price (kes)', 6);
  const idxSku = colIndex('sku', 8);
  const idxBarcode = colIndex('barcode / ean', 9);
  const idxPriceNote = colIndex('price note', 11);
  const idxCaptured = colIndex('date captured', 12);

  const items: SeedMenuItem[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    const catalogueId = (r[idxCatId] || `CFK-${String(i).padStart(5, '0')}`).trim();
    const productName = (r[idxName] || '').trim();
    if (!productName) continue;

    const mainCategory = (r[idxMainCat] || 'General').trim();
    const subCategory = (r[idxSubCat] || '').trim();
    const brand = (r[idxBrand] || '').trim();
    const unitLabel = (r[idxUnit] || '1 item').trim().slice(0, 80);
    const priceKes = parseKesInteger(r[idxPrice] || '');
    const externalSku = (r[idxSku] || '').trim();
    const barcode = (r[idxBarcode] || '').trim();
    const priceNote = (r[idxPriceNote] || '').trim();
    const dateCaptured = (r[idxCaptured] || '').trim();

    const descParts: string[] = [];
    if (brand) descParts.push(`Brand: ${brand}`);
    if (subCategory) descParts.push(subCategory);
    descParts.push(`ID ${catalogueId}`);
    if (externalSku) descParts.push(`SKU ${externalSku}`);
    if (barcode) descParts.push(`EAN ${barcode}`);
    if (priceKes <= 0) {
      descParts.push(priceNote || 'Price not captured in public listing extract');
    } else if (dateCaptured) {
      descParts.push(`Carrefour Kenya listing (${dateCaptured})`);
    }

    items.push({
      storeSlug: 'carrefour-kenya',
      canonicalSku: catalogueId.slice(0, 96),
      name: productName.slice(0, 180),
      description: descParts.join(' · ').slice(0, 600),
      priceKes,
      unitLabel: unitLabel || '1 item',
      categoryTag: mainCategory.slice(0, 100),
      dietaryTags: inferDietaryTags(mainCategory, productName),
      spiceOptions: 'Standard',
      addonsJson: '[]',
      calories: 0,
      isAvailable: priceKes > 0,
    });
  }

  return items;
}

export function loadCarrefourCsvCatalogue(): SeedMenuItem[] {
  const csvPath = resolveCarrefourCsvPath();
  const csvText = fs.readFileSync(csvPath, 'utf8');
  return parseCarrefourCsvText(csvText);
}

export const CARREFOUR_CATALOGUE_ITEMS: SeedMenuItem[] = loadCarrefourCsvCatalogue();
