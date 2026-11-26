// Baixa os posts do blog e grava docs/dados.json (roda no GitHub Actions a cada 5 minutos).
//   node coletar.mjs                 atualiza só o que é novo
//   node coletar.mjs --reprocessar   baixa a janela inteira de novo (use quando mudar docs/regras.js)
//   node coletar.mjs --dias 730      janela maior na primeira carga (padrão 365)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { montar, urlFeed } from "./docs/regras.js";

const ARQUIVO = new URL("./docs/dados.json", import.meta.url);
const args = process.argv.slice(2);
const DIAS = Number(args[args.indexOf("--dias") + 1]) || 365;
const REPROCESSAR = args.includes("--reprocessar");

const hojeISO = () => new Date().toISOString().slice(0, 10);
const menosDias = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") - n * 86400000).toISOString().slice(0, 10);
const espera = ms => new Promise(r => setTimeout(r, ms));

async function baixar(url) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "busca-oportunidades/1.0" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (erro) {
      if (tentativa === 3) throw erro;
      console.log(`  falha (${erro.message}); tentando de novo...`);
      await espera(3000);
    }
  }
}

// O Blogger corta a resposta por tamanho (~7 posts por página, não o max-results pedido),
// então avançamos start-index pelo que de fato chegou.
async function coletar(desde) {
  const entradas = [];
  for (let inicio = 1; ;) {
    const feed = (await baixar(urlFeed({ desde, inicio }))).feed || {};
    const lote = feed.entry || [];
    if (!lote.length) break;
    entradas.push(...lote);
    inicio += lote.length;
    const total = Number(feed["openSearch$totalResults"]?.$t || 0);
    if (inicio > total) break;
    await espera(300);
  }
  return entradas;
}

async function carregar() {
  try { return JSON.parse(await readFile(ARQUIVO, "utf8")); }
  catch { return { atualizado: null, posts: [] }; }
}

const base = await carregar();
const porId = new Map(REPROCESSAR ? [] : base.posts.map(p => [p.id, p]));
const maisNovo = [...porId.values()].reduce((m, p) => (p.publicado > m ? p.publicado : m), "");
const desde = maisNovo ? menosDias(maisNovo, 10) : menosDias(hojeISO(), DIAS);

console.log(`Baixando posts publicados desde ${desde}...`);
let novos = 0, alterados = 0;
for (const entrada of await coletar(desde)) {
  const item = montar(entrada);
  const antigo = porId.get(item.id);
  if (antigo && antigo.atualizado === item.atualizado) continue;
  antigo ? alterados++ : novos++;
  porId.set(item.id, item);
}

// guarda a janela de DIAS (+30) para o arquivo não crescer para sempre
const limite = menosDias(hojeISO(), DIAS + 30);
const posts = [...porId.values()].filter(p => p.publicado >= limite)
  .sort((a, b) => (a.publicado === b.publicado ? (a.id < b.id ? 1 : -1) : a.publicado < b.publicado ? 1 : -1));

const mudou = JSON.stringify(posts) !== JSON.stringify(base.posts);
console.log(`${novos} novo(s), ${alterados} alterado(s). Total: ${posts.length}.`);
if (mudou) {
  await mkdir(new URL("./docs/", import.meta.url), { recursive: true });
  // "atualizado" só muda quando os dados mudam: assim o Actions só faz commit quando há novidade
  await writeFile(ARQUIVO, JSON.stringify({ atualizado: new Date().toISOString(), posts }));
  console.log("docs/dados.json gravado.");
} else {
  console.log("Nada mudou.");
}
