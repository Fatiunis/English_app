#!/usr/bin/env node
/**
 * Copia el contenido entregado por los hilos de contenido y método a la app
 * y genera src/content/index.ts (lista de unidades) y src/content/images.ts
 * (viñetas SVG como texto, para mostrarlas sin señal).
 *
 * Uso: node scripts/sync-content.mjs [carpeta-origen]
 * Por defecto lee /mnt/project-files/content (carpeta compartida del proyecto).
 * Sin origen disponible, solo regenera los índices con lo que ya hay en la app.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, '..');
const dest = path.join(appDir, 'src', 'content');
const src = process.argv[2] ?? '/mnt/project-files/content';

fs.mkdirSync(path.join(dest, 'units'), { recursive: true });
fs.mkdirSync(path.join(dest, 'img'), { recursive: true });

function copyDir(from, to, filter) {
  if (!fs.existsSync(from)) return 0;
  let n = 0;
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, entry.name);
    const b = path.join(to, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(b, { recursive: true });
      n += copyDir(a, b, filter);
    } else if (filter(entry.name)) {
      fs.copyFileSync(a, b);
      n++;
    }
  }
  return n;
}

if (fs.existsSync(src)) {
  const u = copyDir(path.join(src, 'units'), path.join(dest, 'units'), (f) => /^a\d-\d+\.json$/.test(f));
  const i = copyDir(path.join(src, 'img'), path.join(dest, 'img'), (f) => f.endsWith('.svg'));
  console.log(`Copiadas ${u} unidades y ${i} imágenes desde ${src}`);
}

// Valida y ordena las unidades.
const unitFiles = fs
  .readdirSync(path.join(dest, 'units'))
  .filter((f) => f.endsWith('.json'))
  .sort();
const units = [];
for (const f of unitFiles) {
  const u = JSON.parse(fs.readFileSync(path.join(dest, 'units', f), 'utf8'));
  if (!u.code || !Array.isArray(u.lessons)) throw new Error(`${f}: falta code o lessons`);
  units.push({ file: f, code: u.code, order: u.order ?? 0, sublevel: u.sublevel });
}
units.sort((a, b) => a.sublevel.localeCompare(b.sublevel) || a.order - b.order);

const idx = [
  '// Generado por scripts/sync-content.mjs. No editar a mano.',
  "import type { Unit } from './types';",
  ...units.map((u, i) => `import u${i} from './units/${u.file}';`),
  '',
  `export const UNITS: Unit[] = [${units.map((_, i) => `u${i} as unknown as Unit`).join(', ')}];`,
  '',
].join('\n');
fs.writeFileSync(path.join(dest, 'index.ts'), idx);

// Imágenes SVG como texto.
const imgs = {};
function walk(dir, rel = '') {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walk(p, r);
    else if (e.name.endsWith('.svg'))
      // Quita metadatos y espacios de nombres que react-native-svg no usa.
      imgs[r] = fs
        .readFileSync(p, 'utf8')
        .replace(/<\?xml[^>]*>/g, '')
        .replace(/<metadata[\s\S]*?<\/metadata>/g, '')
        .replace(/\sxmlns:(?!xlink)[a-z0-9]+="[^"]*"/gi, '');
  }
}
walk(path.join(dest, 'img'));
fs.writeFileSync(
  path.join(dest, 'images.ts'),
  `// Generado por scripts/sync-content.mjs. No editar a mano.\nexport const IMAGES: Record<string, string> = ${JSON.stringify(imgs, null, 0)};\n`,
);
console.log(`Índice: ${units.length} unidades, ${Object.keys(imgs).length} imágenes.`);
