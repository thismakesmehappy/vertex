import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const viteBin = resolve(root, 'node_modules', 'vite', 'bin', 'vite.js');
const distDir = resolve(root, 'dist-offline');
const indexPath = resolve(distDir, 'index.html');
const singleFilePath = resolve(distDir, 'vertex-offline.html');

if (!existsSync(viteBin)) {
  throw new Error('Vite binary not found. Run npm install first.');
}

execFileSync(process.execPath, [viteBin, 'build', '--config', 'vite.offline.config.ts'], {
  cwd: root,
  stdio: 'inherit'
});

if (!existsSync(indexPath)) {
  throw new Error('dist-offline/index.html not found after build.');
}

function getAssetAbsolutePath(fileRef) {
  const cleanRef = fileRef.split('?')[0].split('#')[0].replace(/^\.\//, '').replace(/^\//, '');
  return resolve(distDir, cleanRef);
}

let html = readFileSync(indexPath, 'utf8');

html = html.replace(/<link[^>]*rel=["']modulepreload["'][^>]*>\s*/g, '');

html = html.replace(/<link[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/g, (_, href) => {
  const cssPath = getAssetAbsolutePath(href);
  const css = readFileSync(cssPath, 'utf8');
  return `<style>\n${css}\n</style>`;
});

html = html.replace(/<script[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*><\/script>/g, (_, src) => {
  const jsPath = getAssetAbsolutePath(src);
  const js = readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script type="module">\n${js}\n</script>`;
});

writeFileSync(indexPath, html, 'utf8');
writeFileSync(singleFilePath, html, 'utf8');

console.log(`Offline package ready: ${singleFilePath}`);

