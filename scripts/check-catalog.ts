/** Confere no Hugging Face se cada sugestão do app existe, é livre, tem formato aceito e cabe em um aparelho de 8 GB (menos a de 9B). */
import { CATALOG, fitFor, listFiles, modelInfo, recommend } from '../src/services/hub.ts';

const phone = { memory: 7.5e9, free: 60e9 };
let bad = 0;
for (const c of CATALOG) {
  try {
    const [info, files] = await Promise.all([modelInfo(c.repo), listFiles(c.repo)]);
    const best = files.find((f) => f.quant === 'Q4_K_M') ?? recommend(files, phone, info.architecture);
    const ok = !info.gated && files.length > 0 && best?.sha256 !== undefined && fitFor(best.size, phone, { architecture: info.architecture }) !== 'format'
      && Math.abs(best.size - c.approxSize) / c.approxSize < 0.15;
    if (!ok) bad++;
    console.log(ok ? 'ok   ' : 'RUIM ', c.repo, JSON.stringify({ ...info, versoes: files.length, melhor: best?.quant, bytes: best?.size, previsto: c.approxSize, em8GB: best && fitFor(best.size, phone) }));
  } catch (e) {
    bad++;
    console.log('RUIM ', c.repo, String(e));
  }
}
process.exit(bad ? 1 : 0);
