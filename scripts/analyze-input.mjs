// Analisa a planilha de entrada: URLs totais/únicas, merchants únicos,
// itens por merchant e potencial de redução de navegações.
// Uso: node scripts/analyze-input.mjs [caminho-da-planilha]
import readXlsxFile from 'read-excel-file/node';

const filePath = process.argv[2] ?? 'input/input.xlsx';
const sheets = await readXlsxFile(filePath);
const rows = sheets[0].data;
const header = rows[0].map((cell) => String(cell ?? '').trim().toLowerCase());
const urlColumn = header.indexOf('url');
if (urlColumn === -1) {
  console.error('Coluna "url" não encontrada.');
  process.exit(1);
}

const urls = rows
  .slice(1)
  .map((row) => String(row[urlColumn] ?? '').trim())
  .filter((value) => value.length > 0);

const uniqueUrls = new Set();
const merchants = new Map(); // merchantId -> Set<itemId>
const cities = new Set();
let invalid = 0;
let withoutItem = 0;

for (const raw of urls) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    invalid += 1;
    continue;
  }
  uniqueUrls.add(parsed.origin + parsed.pathname + '?item=' + (parsed.searchParams.get('item') ?? ''));
  const segments = parsed.pathname.split('/').filter(Boolean);
  // /delivery/<cidade>/<slug>/<merchantUuid>
  const merchantId = segments.at(-1) ?? '';
  const city = segments[1] ?? '';
  const itemId = parsed.searchParams.get('item');
  if (!itemId) {
    withoutItem += 1;
    continue;
  }
  cities.add(city);
  if (!merchants.has(merchantId)) merchants.set(merchantId, new Set());
  merchants.get(merchantId).add(itemId);
}

const itemsPerMerchant = [...merchants.entries()]
  .map(([id, items]) => ({ id, items: items.size }))
  .sort((a, b) => b.items - a.items);
const totalUniqueItems = itemsPerMerchant.reduce((sum, m) => sum + m.items, 0);

console.log(JSON.stringify({
  linhas_com_url: urls.length,
  urls_unicas: uniqueUrls.size,
  urls_duplicadas: urls.length - uniqueUrls.size,
  urls_invalidas: invalid,
  urls_sem_item: withoutItem,
  merchants_unicos: merchants.size,
  itens_unicos: totalUniqueItems,
  cidades: cities.size,
  media_itens_por_merchant: Number((totalUniqueItems / merchants.size).toFixed(1)),
  top_10_merchants_por_itens: itemsPerMerchant.slice(0, 10),
}, null, 2));
