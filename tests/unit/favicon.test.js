'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

test('favicon: SVG local y alternativa ICO declarados con versión de caché', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const links = [...html.matchAll(/<link\b[^>]*rel="icon"[^>]*>/g)].map(m => m[0]);
  assert.equal(links.length, 2);
  for (const [archivo, tipo] of [['favicon.svg', 'image/svg+xml'], ['favicon.ico', 'image/x-icon']]) {
    const link = links.find(tag => tag.includes(`href="${archivo}?v=`));
    assert.ok(link, `${archivo} debe usar una URL versionada`);
    assert.ok(link.includes(`type="${tipo}"`));
    assert.ok(fs.existsSync(path.join(ROOT, archivo)));
  }
  const svg = fs.readFileSync(path.join(ROOT, 'favicon.svg'), 'utf8');
  const marca = html.match(/<img\b[^>]*class="brand-mark"[^>]*>/)?.[0];
  assert.ok(marca, 'El panel lateral debe mostrar el icono de marca');
  const hrefSvg = links.find(tag => tag.includes('image/svg+xml')).match(/href="([^"]+)"/)[1];
  assert.ok(marca.includes(`src="${hrefSvg}"`), 'El panel reutiliza el mismo SVG y versión del favicon');
  assert.match(marca, /alt=""/);
  assert.match(marca, /width="40" height="40"/);
  assert.match(svg, /viewBox="0 0 64 64"/);
  assert.match(svg, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.doesNotMatch(svg, /<(?:script|image|foreignObject)\b/i, 'El icono no necesita recursos externos');
});

test('favicon: ICO con imágenes PNG válidas de 16 a 256 píxeles', () => {
  const ico = fs.readFileSync(path.join(ROOT, 'favicon.ico'));
  const tamanos = [16, 32, 48, 64, 128, 256];
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), tamanos.length);
  tamanos.forEach((tamano, i) => {
    const entrada = 6 + i * 16;
    assert.equal(ico[entrada] || 256, tamano);
    assert.equal(ico[entrada + 1] || 256, tamano);
    const longitud = ico.readUInt32LE(entrada + 8);
    const inicio = ico.readUInt32LE(entrada + 12);
    assert.ok(inicio >= 6 + 16 * tamanos.length && inicio + longitud <= ico.length);
    const png = ico.subarray(inicio, inicio + longitud);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), tamano);
    assert.equal(png.readUInt32BE(20), tamano);
  });
});
