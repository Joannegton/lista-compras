// Gera os PNG de public/ a partir de public/icon.svg: node scripts/gerar-icones.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('public/icon.svg', 'utf8');
// Sem os cantos arredondados (o sistema corta o ícone); no maskable o desenho encolhe para a área segura.
const cheio = svg.replace(' rx="14"', '');
const margem = cheio.replace(/(<rect[^>]*\/>)(.*)<\/svg>/s, '$1<g transform="translate(32 32) scale(0.8) translate(-32 -32)">$2</g></svg>');

const navegador = await chromium.launch();
const pagina = await navegador.newPage();
for (const [nome, lado, desenho] of [
  ['icone-192', 192, svg],
  ['icone-512', 512, svg],
  ['icone-maskable-512', 512, margem],
  ['apple-touch-icon', 180, cheio],
]) {
  await pagina.setViewportSize({ width: lado, height: lado });
  await pagina.setContent(`<style>body{margin:0}svg{display:block}</style>${desenho.replace('<svg', `<svg width="${lado}" height="${lado}"`)}`);
  writeFileSync(`public/${nome}.png`, await pagina.screenshot({ omitBackground: true }));
}
await navegador.close();
