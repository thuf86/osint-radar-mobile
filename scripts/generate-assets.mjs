// Gera ícone, ícone adaptativo e splash a partir de um único desenho vetorial.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const out = (f) => fileURLToPath(new URL(`../assets/${f}`, import.meta.url));

/** Radar: dois anéis, um setor de varredura e um alvo detectado. `r` é o raio externo em 1024. */
const radar = (r, { ring, sweep, blip }) => {
  const C = 512;
  const p = (deg, rad) => `${C + rad * Math.cos((deg * Math.PI) / 180)} ${C + rad * Math.sin((deg * Math.PI) / 180)}`;
  const w = r * 0.085;
  return `
    <path d="M${C} ${C} L${p(-90, r)} A${r} ${r} 0 0 1 ${p(-25, r)} Z" fill="${sweep}" opacity="0.32"/>
    <circle cx="${C}" cy="${C}" r="${r}" fill="none" stroke="${ring}" stroke-width="${w}"/>
    <circle cx="${C}" cy="${C}" r="${r * 0.5}" fill="none" stroke="${ring}" stroke-width="${w * 0.7}" opacity="0.55"/>
    <path d="M${C} ${C} L${p(-25, r)}" stroke="${sweep}" stroke-width="${w}" stroke-linecap="round"/>
    <circle cx="${C}" cy="${C}" r="${w * 0.95}" fill="${sweep}"/>
    <circle cx="${C + r * 0.42}" cy="${C - r * 0.6}" r="${w * 1.1}" fill="${blip}"/>`;
};
const svg = (body, bg = '') =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${bg}${body}</svg>`);

const color = { ring: '#06B6D4', sweep: '#06B6D4', blip: '#F5B544' };
const mono = { ring: '#FFFFFF', sweep: '#FFFFFF', blip: '#FFFFFF' };
const solid = '<rect width="1024" height="1024" fill="#0F172A"/>';

await sharp(svg(radar(330, color), solid)).png().toFile(out('icon.png'));
await sharp(svg(radar(250, color))).png().toFile(out('adaptive-foreground.png'));
await sharp(svg(radar(250, mono))).png().toFile(out('adaptive-monochrome.png'));
await sharp(svg(radar(430, color))).png().toFile(out('splash-icon.png'));
