/**
 * Генерирует design-system/tokens.json и tokens.css из theme/colors.ts.
 *
 * Запуск из корня репозитория:
 *   node apps/mobile/scripts/sync-design-tokens.mjs
 *
 * Зачем: дизайн в Figma и код должны использовать одни и те же цвета.
 * Если менять цвет в одном месте, а в другом забыть — продукт развалится
 * на два разных. Скрипт держит их синхронными.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const colorsPath = join(root, 'apps', 'mobile', 'theme', 'colors.ts');
const outDir = join(root, 'design-system');

const source = readFileSync(colorsPath, 'utf8');

function parseColors(name) {
  const match = source.match(
    new RegExp(`export const ${name}: ThemeColors = \\{([\\s\\S]*?)\\n\\};`),
  );
  if (!match) return {};
  const result = {};
  for (const line of match[1].split('\n')) {
    const m = line.match(/^\s*(\w+):\s*'(#[0-9a-fA-F]{3,8})'/);
    if (m) result[m[1]] = m[2];
  }
  return result;
}

const light = parseColors('colors');
const dark = parseColors('darkColors');

const typography = {
  display: { size: 28, weight: 700, lineHeight: 34 },
  h1: { size: 22, weight: 700, lineHeight: 28 },
  h2: { size: 18, weight: 700, lineHeight: 24 },
  h3: { size: 16, weight: 600, lineHeight: 22 },
  body: { size: 15, weight: 400, lineHeight: 20 },
  bodyStrong: { size: 15, weight: 600, lineHeight: 20 },
  caption: { size: 13, weight: 400, lineHeight: 18 },
  captionStrong: { size: 13, weight: 600, lineHeight: 18 },
  small: { size: 12, weight: 400, lineHeight: 16 },
  tiny: { size: 11, weight: 400, lineHeight: 14 },
};

const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, '2xl': 24, '3xl': 32 };
const radius = { sm: 8, md: 12, lg: 16, xl: 18, pill: 999 };

const tokens = {
  colors: {
    light: Object.fromEntries(Object.entries(light).map(([k, v]) => [`color/${k}`, v])),
    dark: Object.fromEntries(Object.entries(dark).map(([k, v]) => [`color/${k}`, v])),
  },
  typography: Object.fromEntries(
    Object.entries(typography).map(([k, v]) => [`type/${k}`, v]),
  ),
  spacing: Object.fromEntries(Object.entries(spacing).map(([k, v]) => [`space/${k}`, v])),
  radius: Object.fromEntries(Object.entries(radius).map(([k, v]) => [`radius/${k}`, v])),
  sizes: {
    avatar: { sm: 32, md: 40, lg: 48, xl: 64 },
    button: { height: 50, paddingX: 20 },
    input: { height: 50 },
    bubble: { maxWidthPct: 80, paddingX: 12, paddingY: 8 },
    chatRow: { height: 68, paddingY: 12, paddingX: 8 },
    tabBar: { height: 64 },
  },
};

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'tokens.json'), JSON.stringify(tokens, null, 2) + '\n');

const css = [];
css.push('/* Дизайн-токены. Сгенерировано из apps/mobile/theme/colors.ts */');
css.push(':root {');
for (const [k, v] of Object.entries(light)) css.push(`  --color-${k}: ${v};`);
for (const [k, v] of Object.entries(spacing)) css.push(`  --space-${k}: ${v}px;`);
for (const [k, v] of Object.entries(radius)) css.push(`  --radius-${k}: ${v}px;`);
for (const [k, v] of Object.entries(typography)) {
  css.push(`  --font-${k}-size: ${v.size}px;`);
  css.push(`  --font-${k}-weight: ${v.weight};`);
  css.push(`  --font-${k}-lh: ${v.lineHeight}px;`);
}
css.push('}');
css.push('');
css.push(":root[data-theme='dark'] {");
for (const [k, v] of Object.entries(dark)) css.push(`  --color-${k}: ${v};`);
css.push('}');

writeFileSync(join(outDir, 'tokens.css'), css.join('\n') + '\n');

console.log(`tokens.json: ${Object.keys(light).length} цветов светлой темы`);
console.log(`tokens.css: ${Object.keys(dark).length} цветов тёмной темы`);
