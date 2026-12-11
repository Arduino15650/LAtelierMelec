// Assemblage du site pour la publication (npm run build → dossier dist/).
//
// Le code source reste du HTML, du JavaScript et du CSS classiques, utilisables tels quels.
// Pour la publication, chaque suite de feuilles de style ou de scripts chargés l'un après
// l'autre dans une page est regroupée en un seul fichier compressé, dans le même ordre.
// Le nom de chaque fichier assemblé contient l'empreinte de son contenu : les navigateurs
// prennent automatiquement la nouvelle version, sans numéro « ?v= » à mettre à jour.
//
// Rien n'est renommé ni réécrit : les scripts restent des scripts classiques qui partagent
// les mêmes variables globales, exactement comme lorsqu'ils étaient chargés séparément.
import {createHash} from 'node:crypto';
import {cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {transform} from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const pages = ['index.html', 'enseignant.html', 'eleve.html'];
// Dossiers et fichiers de travail qui ne sont pas publiés.
const excluded = new Set(['.git', '.github', '.claude', 'node_modules', 'dist', 'tests', 'scripts', 'supabase', 'docs',
  'package.json', 'package-lock.json', 'CAHIER_DES_CHARGES.md', 'README.md', 'LISEZ_MOI.txt']);

const fingerprint = text => createHash('sha256').update(text).digest('hex').slice(0, 10);
const localPath = src => src.split(/[?#]/)[0].replace(/^\.\//, '');

// Suites de balises identiques, séparées seulement par des espaces.
const LINK = String.raw`<link rel="stylesheet" href="(?!https?:)[^"]+">`;
const SCRIPT = String.raw`<script src="(?!https?:)[^"]+"( defer)?><\/script>`;
const run = tag => new RegExp(String.raw`${tag}(?:\s*${tag})*`, 'g');

async function bundle(files, loader) {
  const parts = files.map(file => {
    const text = readFileSync(join(root, file), 'utf8');
    // Le « ; » protège la fin d'un fichier sans point-virgule final.
    return loader === 'js' ? `/* ${file} */\n${text}\n;` : `/* ${file} */\n${text}`;
  });
  const {code} = await transform(parts.join('\n'), {
    loader, minifyWhitespace: true, minifySyntax: true, legalComments: 'none', charset: 'utf8'
  });
  return code;
}

async function main() {
  rmSync(out, {recursive: true, force: true});
  mkdirSync(out);
  for (const entry of readdirSync(root)) {
    if (!excluded.has(entry)) cpSync(join(root, entry), join(out, entry), {recursive: true});
  }
  const created = [];
  for (const page of pages) {
    let html = readFileSync(join(root, page), 'utf8');
    const name = page.replace('.html', '');
    for (const [kind, pattern, loader] of [['css', run(LINK), 'css'], ['js', run(SCRIPT), 'js']]) {
      const groups = [...html.matchAll(pattern)];
      let index = 0;
      for (const group of groups) {
        const files = [...group[0].matchAll(kind === 'css' ? /href="([^"]+)"/g : /src="([^"]+)"/g)].map(m => localPath(m[1]));
        for (const file of files) if (!existsSync(join(root, file))) throw new Error(`${page} appelle ${file}, introuvable`);
        const code = await bundle(files, loader);
        const file = `${name}-${++index}.${fingerprint(code)}.${kind}`;
        writeFileSync(join(out, file), code);
        created.push({page, file, sources: files.length});
        const defer = kind === 'js' && / defer>/.test(group[0]) ? ' defer' : '';
        const tag = kind === 'css' ? `<link rel="stylesheet" href="${file}">` : `<script src="${file}"${defer}></script>`;
        html = html.replace(group[0], tag);
      }
    }
    // Scripts chargés à l'ouverture d'un menu (window.MELEC_LAZY) : un fichier assemblé par groupe.
    const lazy = html.match(/window\.MELEC_LAZY=(\{.*?\});/);
    if (lazy) {
      const groups = JSON.parse(lazy[1]);
      let index = 10;
      for (const [group, sources] of Object.entries(groups)) {
        const files = sources.map(localPath);
        for (const file of files) if (!existsSync(join(root, file))) throw new Error(`${page} appelle ${file}, introuvable`);
        const code = await bundle(files, 'js');
        const file = `${name}-${++index}.${fingerprint(code)}.js`;
        writeFileSync(join(out, file), code);
        created.push({page, file, sources: files.length});
        groups[group] = [file];
      }
      html = html.replace(lazy[0], `window.MELEC_LAZY=${JSON.stringify(groups)};`);
    }
    writeFileSync(join(out, page), html);
  }
  // Version publiée = empreinte de TOUS les fichiers publiés (pages, styles, scripts, images) :
  // le moindre changement (texte, fond d'écran…) renomme le cache hors ligne et signale la nouvelle
  // version aux pages restées ouvertes (nouvelle-version.js lit version.json).
  const all = [];
  const walk = dir => { for (const entry of readdirSync(dir, {withFileTypes: true})) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path); else if (!/(^|[\\/])(service-worker\.js|version\.json)$/.test(path)) all.push(path);
  } };
  walk(out);
  const release = fingerprint(all.sort().map(path => path.slice(out.length) + ':' + fingerprint(readFileSync(path))).join('|'));
  for (const page of pages) {
    const path = join(out, page), html = readFileSync(path, 'utf8');
    const stamped = html.replace('<meta name="melec-version" content="dev">', `<meta name="melec-version" content="${release}">`);
    if (stamped === html) throw new Error(`${page} : balise melec-version introuvable`);
    writeFileSync(path, stamped);
  }
  writeFileSync(join(out, 'version.json'), JSON.stringify({version: release}) + '\n');
  const worker = readFileSync(join(root, 'service-worker.js'), 'utf8');
  const named = worker.replace(/const CACHE_NAME = '[^']*';/, `const CACHE_NAME = 'bac-pro-melec-${release}';`);
  if (named === worker) throw new Error('Nom du cache introuvable dans service-worker.js');
  writeFileSync(join(out, 'service-worker.js'), named);
  for (const item of created) console.log(`${item.page.padEnd(16)} ${String(item.sources).padStart(2)} fichier(s) → ${item.file}`);
}

main().catch(error => { console.error(error.message); process.exit(1); });
