import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import {
  buildCatalogMigrationBundle,
  type CustomMenuOverrideInput,
  TARGET_CORE_STORE_SLUGS,
  upsertCatalogToFirestore,
} from '../src/lib/firestore-catalog-sync.ts';

dotenv.config();

interface CliOptions {
  dryRun: boolean;
  includeAllStores: boolean;
  storeSlugs: string[];
  inputPath?: string;
  outputPath?: string;
  token?: string;
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    dryRun: false,
    includeAllStores: false,
    storeSlugs: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--all') {
      opts.includeAllStores = true;
    } else if (arg === '--stores' && argv[i + 1]) {
      opts.storeSlugs.push(
        ...argv[i + 1]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      );
      i += 1;
    } else if (arg === '--input' && argv[i + 1]) {
      opts.inputPath = argv[i + 1];
      i += 1;
    } else if (arg === '--out' && argv[i + 1]) {
      opts.outputPath = argv[i + 1];
      i += 1;
    } else if (arg === '--token' && argv[i + 1]) {
      opts.token = argv[i + 1];
      i += 1;
    } else if (arg === '--help' || arg === '-h') {
      console.log(`
COMER Firestore Catalog Migration Script
----------------------------------------
Target Project : ${firebaseConfig.projectId}
Target Database: ${firebaseConfig.firestoreDatabaseId}
Default Chains : ${TARGET_CORE_STORE_SLUGS.join(', ')}

Usage:
  npx tsx scripts/migrate-firestore-catalog.ts [options]

Options:
  --dry-run            Parse, group by category, standardize KES fields, and print summary without writing
  --all                Include all 31 Nairobi catalog stores instead of just the 9 core chains
  --stores <list>      Comma-separated store slugs or aliases (e.g. kfc,cjs,galitos,naivas)
  --input <file.json>  Optional JSON file with custom { stores, branches, menuItems } payload
  --out <file.json>    Write normalized stores + category-grouped menuItems bundle to JSON
  --token <idToken>    Verified admin Firebase ID token (or set FIREBASE_ID_TOKEN env var)
`);
      process.exit(0);
    }
  }
  return opts;
}

async function signInWithPasswordIfConfigured(): Promise<string | undefined> {
  const email = process.env.MIGRATION_EMAIL?.trim();
  const password = process.env.MIGRATION_PASSWORD?.trim();
  if (!email || !password) return undefined;

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${firebaseConfig.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firebase Auth sign-in failed (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as { idToken?: string };
  return data.idToken;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  let customOverride: CustomMenuOverrideInput | undefined;

  if (opts.inputPath) {
    const resolvedInput = path.resolve(process.cwd(), opts.inputPath);
    const raw = await fs.readFile(resolvedInput, 'utf8');
    customOverride = JSON.parse(raw) as CustomMenuOverrideInput;
  }

  const bundle = buildCatalogMigrationBundle({
    storeSlugs: opts.storeSlugs.length ? opts.storeSlugs : undefined,
    includeAllStores: opts.includeAllStores,
    customOverride,
  });

  if (opts.outputPath) {
    const resolvedOut = path.resolve(process.cwd(), opts.outputPath);
    await fs.writeFile(resolvedOut, JSON.stringify(bundle, null, 2), 'utf8');
    console.log(`Wrote normalized catalog bundle to ${resolvedOut}`);
  }

  const idToken =
    opts.token ||
    process.env.FIREBASE_ID_TOKEN?.trim() ||
    (opts.dryRun ? undefined : await signInWithPasswordIfConfigured());

  if (!opts.dryRun && !idToken) {
    console.error(
      'Missing Firebase ID token. Pass --dry-run to preview, or provide --token / FIREBASE_ID_TOKEN (or MIGRATION_EMAIL + MIGRATION_PASSWORD).'
    );
    process.exitCode = 1;
    return;
  }

  const result = await upsertCatalogToFirestore({
    idToken,
    dryRun: opts.dryRun,
    storeSlugs: opts.storeSlugs.length ? opts.storeSlugs : undefined,
    includeAllStores: opts.includeAllStores,
    customOverride,
  });

  console.log('\n=== COMER Firestore Catalog Migration ===');
  console.log(`Mode            : ${result.dryRun ? 'DRY RUN (no Firestore writes)' : 'LIVE COMMIT'}`);
  console.log(`Project / DB    : ${result.summary.targetProjectId} / ${result.summary.targetDatabaseId}`);
  console.log(`Currency        : ${result.summary.currency}`);
  console.log(`Stores Parsed   : ${result.summary.storeCount}`);
  console.log(`Category Groups : ${result.summary.categoryGroupCount}`);
  console.log(`Menu Items      : ${result.summary.menuItemCount}`);

  if (!result.dryRun) {
    console.log(
      `Committed       : ${result.upsertedStores} stores (${result.createdStores} new, ${result.updatedStores} updated), ${result.upsertedMenuItems} menu items (${result.createdMenuItems} new, ${result.updatedMenuItems} updated) across ${result.batchesCommitted} batches`
    );
  }

  console.log('\nStore & Category Breakdown:');
  for (const store of result.groupedByStore) {
    console.log(
      `- ${store.storeName} (${store.storeSlug}): ${store.menuItemCount} items across ${store.categories.length} categories, ${store.branchCount} branches`
    );
    for (const cat of store.categories) {
      console.log(
        `    * ${cat.categoryTag} [${cat.categorySlug}]: ${cat.itemCount} items (${cat.minPriceFormatted} - ${cat.maxPriceFormatted})`
      );
    }
  }
}

main().catch((error) => {
  console.error('Migration failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
