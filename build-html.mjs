import { readFile, writeFile } from 'node:fs/promises';

const file = name => new URL(name, import.meta.url);
const read = name => readFile(file(name), 'utf8');
const assetTypes = {
  woff2: 'font/woff2',
  webp: 'image/webp',
  svg: 'image/svg+xml'
};

const [html, css, editorial, routeBuilder, geographicData, operationsFeed, skiMap, terrain, conditions, snowModel, snowLayer, app, manropeLicense, frauncesLicense, databaseLicense] = await Promise.all([
  read('index.html'),
  read('styles.css'),
  read('editorial.css'),
  read('route-builder.js'),
  read('geodata.js'),
  read('operations-feed.js'),
  read('ski-map.js'),
  read('terrain.js'),
  read('conditions.js'),
  read('snow-model.js'),
  read('snow-layer.js'),
  read('app.js'),
  read('assets/OFL-manrope.txt'),
  read('assets/OFL-fraunces.txt'),
  read('assets/ODbL-ski-data.txt')
]);

const assetPaths = new Set([...(html + css + editorial).matchAll(/assets\/[\w.-]+\.(?:woff2|webp|svg)/g)].map(match => match[0]));
const embedded = Object.fromEntries(await Promise.all([...assetPaths].map(async path => {
  const mimeType = assetTypes[path.split('.').at(-1)];
  const data = await readFile(file(path));
  return [path, `data:${mimeType};base64,${data.toString('base64')}`];
})));
const embedAssets = source => source.replace(/assets\/[\w.-]+\.(?:woff2|webp|svg)/g, path => embedded[path]);

// Keep the app in its normal module scope while removing file imports for file:// use.
const script = [routeBuilder, geographicData, operationsFeed, skiMap, terrain, conditions, snowModel, snowLayer, app]
  .map(source => source.replace(/^import .*;\r?\n/gm, '').replace(/^export /gm, ''))
  .join('\n\n')
  .replace(/<\/script/gi, '<\\/script');

const licenses = `<!-- Embedded licenses\n${manropeLicense}\n${frauncesLicense}\n${databaseLicense}\n-->\n`;
const standalone = embedAssets(html
  .replace('<html lang="en">', '<html lang="en" data-standalone>')
  .replace(/  <link rel="preload"[^\n]*\n/, '')
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>\n${css}\n</style>`)
  .replace('<link rel="stylesheet" href="editorial.css">', () => `<style>
${editorial}
</style>`)
  .replace('<script type="module" src="app.js"></script>', () => `<script type="module">\n${script}\n</script>`)
  .replace('</html>', `${licenses}</html>`));

await writeFile(file('sellaronda.html'), standalone);
console.log('Built sellaronda.html');
