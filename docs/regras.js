// Regras de extração e classificação dos posts do blog vejahistoria1.blogspot.com.
// O mesmo arquivo roda no navegador (botão "Atualizar agora") e no Node (GitHub Actions),
// então as duas pontas classificam do mesmo jeito.

export const BLOG = "https://vejahistoria1.blogspot.com";

const MESES = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6,
  julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
};

// Links que não são do edital (propaganda, redes, o próprio blog).
const LINKS_IGNORADOS = [
  "blogger.com", "blogspot.com", "googleusercontent.com", "afiliado", "short.gy",
  "oportunidadesdocentes.com", "whatsapp", "wa.me", "facebook.com", "instagram.com",
  "t.me/", "twitter.com", "x.com/", "youtube.com", "bit.ly",
];

export const semAcento = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ------------------------------------------------------------------ HTML → texto

const ENTIDADES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ordm: "º", ordf: "ª", deg: "°",
  ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", bull: "•",
  laquo: "«", raquo: "»", middot: "·", sect: "§", euro: "€", reg: "®", copy: "©", trade: "™",
};
const MARCAS = { acute: "́", grave: "̀", circ: "̂", tilde: "̃", uml: "̈", cedil: "̧" };

export function desescapar(s) {
  return (s || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (todo, nome) => {
    if (nome[0] === "#") {
      const n = nome[1] === "x" || nome[1] === "X" ? parseInt(nome.slice(2), 16) : parseInt(nome.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : todo;
    }
    if (ENTIDADES[nome]) return ENTIDADES[nome];
    const m = /^([a-z])(acute|grave|circ|tilde|uml|cedil)$/i.exec(nome); // aacute, Ccedil…
    return m ? (m[1] + MARCAS[m[2]]).normalize("NFC") : todo;
  });
}

export function textoLimpo(conteudoHtml) {
  let t = (conteudoHtml || "").replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ");
  t = t.replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>|<\/h\d>/gi, "\n");
  t = desescapar(t.replace(/<[^>]+>/g, " ")).replace(/ /g, " ");
  t = t.replace(/[ \t]+/g, " ");
  t = t.split(/Est[áa] precisando de um Curso|Este ainda n[ãa]o [ée] seu edital/)[0];
  return t.replace(/\s*\n\s*/g, "\n").trim();
}

export function linksOficiais(conteudoHtml) {
  const saida = [];
  const re = /<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of (conteudoHtml || "").matchAll(re)) {
    const href = desescapar(m[1]).trim();
    if (!href.startsWith("http") || LINKS_IGNORADOS.some(x => href.toLowerCase().includes(x))) continue;
    const rotulo = desescapar(m[2].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
    const ja = saida.find(i => i.url === href);
    if (ja) { if (!ja.rotulo && rotulo) ja.rotulo = rotulo; continue; }
    saida.push({ url: href, rotulo });
  }
  return saida.slice(0, 8);
}

// ------------------------------------------------------------------ prazos
// Datas como "AAAA-MM-DD" e contas em dias UTC, para não depender do fuso de quem roda.

const diaUTC = iso => Date.parse(iso + "T00:00:00Z") / 86400000;
const isoDe = (a, m, d) => {
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
};

const RE_DATA = /(?<d1>\d{1,2})\s*(?:º|o)?\s+de\s+(?<mes>[a-zç]+)(?:\s+de\s+(?<a1>\d{4}))?|\b(?<d2>\d{1,2})\/(?<m2>\d{1,2})(?:\/(?<a2>\d{2,4}))?\b/g;
const RE_POSITIVO = /inscric|inscrev|prazo|submiss|candidatura|envio da documentacao|encerra/g;
const RE_NEGATIVO = new RegExp(
  "resultado|divulga|homolog|prova|entrevista|arguic|\\bbancas?\\b|recurso|matricula|\\baulas\\b|" +
  "atuacao|vigencia|inicio d|projeto|proficiencia|defesa|convoca|posse|bolsa de|contrato|" +
  "colacao|diploma|conclu|isencao|taxa");
const RE_ATE = /\bate (?:o dia |as \S+ (?:do dia |de )?)?$/;

function dataDoMatch(g, publicado) {
  let d, mes, ano;
  if (g.mes) {
    mes = MESES[g.mes];
    if (!mes) return null;
    d = +g.d1; ano = g.a1;
  } else {
    d = +g.d2; mes = +g.m2; ano = g.a2;
  }
  if (ano) { ano = +ano; if (ano < 100) ano += 2000; }
  const anoPub = +publicado.slice(0, 4);
  let iso = isoDe(ano || anoPub, mes, d);
  if (!iso) return null;
  if (!ano && diaUTC(publicado) - diaUTC(iso) > 180) iso = isoDe(anoPub + 1, mes, d); // "15 de janeiro" num post de dezembro
  return iso;
}

/** Datas-limite de inscrição citadas no post, em ordem.
 *  Uma data só conta se, na mesma frase e antes dela, aparece uma palavra de inscrição/prazo
 *  e nenhuma palavra de outra etapa (resultado, prova, atuação…) entre essa palavra e a data.
 *  Se o post traz vários programas, o último é o prazo principal. */
export function extrairPrazos(texto, publicado) {
  const t = semAcento(texto);
  const fortes = [], fracas = [];
  const p0 = diaUTC(publicado);
  for (const m of t.matchAll(RE_DATA)) {
    const iso = dataDoMatch(m.groups, publicado);
    if (!iso) continue;
    const dia = diaUTC(iso);
    if (dia < p0 - 3 || dia > p0 + 400) continue;
    let antes = t.slice(Math.max(0, m.index - 160), m.index);
    antes = antes.split(/[.?!\n]\s|\n/).pop(); // só a frase atual
    const pos = [...antes.matchAll(RE_POSITIVO)];
    if (pos.length) {
      // "Homologação das inscrições: 10/11" → a etapa negativa vem logo antes da palavra positiva
      if (!RE_NEGATIVO.test(antes.slice(Math.max(0, pos[pos.length - 1].index - 25)))) fortes.push(iso);
    } else if (RE_ATE.test(antes) && !RE_NEGATIVO.test(antes)) {
      fracas.push(iso); // "...no sistema até o dia 20 de novembro"
    }
  }
  return [...new Set(fortes.length ? fortes : fracas)].sort();
}

export function extrairBolsa(texto) {
  const m = /R\$\s?\d{1,3}(?:\.\d{3})*(?:,\d{2})?/.exec(texto);
  return m ? m[0].replace("R$", "R$ ").replace("  ", " ") : "";
}

function extrairCampo(texto, nomes) {
  for (const nome of nomes) {
    const m = new RegExp(nome + "\\s*:\\s*([^\\n]{3,400})", "i").exec(texto);
    if (m) return m[1].trim();
  }
  return "";
}

// ------------------------------------------------------------------ classificação

const RE_POSDOC = /pos[- ]?doutor/;
const RE_DOUTORADO = /\bdoutorado|\bdoutorad[oa]s?\b|stricto sensu/;
const RE_TUTOR = new RegExp(
  "tutor|tutoria|mediador|formador|conteudista|regente|facilitador|orientador|" +
  "coordenador de polo|coordenador de curso|coordenador de tutoria|assistente a distancia|" +
  "professor (?:pesquisador|bolsista)|\\buab\\b|\\bead\\b|a distancia");
// Título que anuncia curso para aluno (mestrado EaD, especialização, extensão…), não vaga de trabalho.
const RE_CURSO = /mestrado|doutorado|especializacao|graduacao|extensao|\bmba\b|cursos? de|capacitacao|vagas em cursos/;
const RE_FUNCAO = new RegExp(
  "tutor|mediador|regente|orientador|coordenador|conteudista|facilitador|professor|formador|" +
  "consultor|profissionais|equipe|docentes|bolsista");
const RE_VAGA = /seletivo|selecao|edital|chamada|credenciamento|cadastro|vagas|concurso/;

// Professor de ensino superior
const RE_SUP_EXPLICITO = /magisterio superior|ensino superior|educacao superior|\bsuperior\b|professor(?:es)? (?:assistentes?|adjunto)/;
const RE_DOCENTE = /professor|docente|magisterio/;
const RE_UNIVERSIDADE = /^(?:u|fmusp|enber|ub\b)/; // sigla começando por U: UFMA, UEMA, Unicamp, USP…
const RE_NAO_SUPERIOR = new RegExp(
  "ebtt|basico, tecnico|educacao basica|ensino basico|ensino medio|ensino fundamental|educacao infantil|" +
  "cursinho|centro de linguas|\\bcursos?\\b|formacao (?:para|continuada)|programa|projeto|congresso|" +
  "credenciamento docente para pos|bolsa|mestrado|especializacao|intercambio|instrutores");
const RE_TEMPORARIO = /substitut|visitante|colaborador|temporari|seletivo|selecao/;

// Demais concursos e seleções de trabalho
const RE_SELECAO = /concurso|seletivo|selecao|credenciamento|chamada publica|contratacao|vagas para|cadastro reserva|cadastro de reserva|recrutamento/;
const RE_NAO_VAGA = new RegExp(
  "\\bcursos?\\b|especializacao|mestrado|graduacao|extensao|\\bmba\\b|capacitacao|palestra|congresso|" +
  "seminario|evento|olimpiada|premio|intercambio|\\benem\\b|alunos|estudantes|cursinho|" +
  "bolsas? (?:de estudo|para estudantes|de iniciacao)|vestibular|residencia medica|formacao (?:para|continuada|inicial)");
const RE_TRABALHO = /professor|docente|avaliador|profissiona|tutor|pesquisador|tecnico|agente/;

export function classificar(titulo, texto) {
  const tit = semAcento(titulo);
  const inicio = semAcento((texto || "").slice(0, 1500));
  const cats = [];
  if (/\bmestrad/.test(tit)) cats.push("mestrado");
  else if (/pos-graduacao|programa de pos|stricto sensu/.test(tit) && /\bmestrado\b/.test(inicio)) cats.push("mestrado");
  if (RE_POSDOC.test(tit)) cats.push("posdoc");
  else if (RE_DOUTORADO.test(tit)) cats.push("doutorado");
  else if (/pos-graduacao|programa de pos/.test(tit) && /\bdoutorado\b/.test(inicio)) cats.push("doutorado");
  const ehCurso = RE_CURSO.test(tit) && !RE_FUNCAO.test(tit);
  if (RE_TUTOR.test(tit) && !ehCurso && RE_VAGA.test(tit + " " + semAcento((texto || "").slice(0, 600)))) cats.push("tutor");
  if (!cats.includes("tutor") && RE_DOCENTE.test(tit)) {
    const i = tit.indexOf(":");
    const inst = i >= 0 ? tit.slice(0, i).trim() : "";
    const resto = i >= 0 ? tit.slice(i + 1) : tit;
    if (RE_SUP_EXPLICITO.test(resto) || (RE_UNIVERSIDADE.test(inst) && !RE_NAO_SUPERIOR.test(resto))) {
      if ((tit.includes("concurso") && !resto.includes("substitut")) || RE_TEMPORARIO.test(resto)) cats.push("superior");
    }
  }
  if (!cats.length && RE_SELECAO.test(tit) && (RE_TRABALHO.test(tit) || !RE_NAO_VAGA.test(tit))) cats.push("concursos");
  return cats.length ? cats : ["outros"];
}

/** Professor de ensino superior: efetivo (concurso) ou temporário (substituto, visitante…). */
export function modalidade(titulo) {
  const tit = semAcento(titulo);
  return tit.includes("concurso") && !tit.includes("substitut") ? "efetivo" : "temporario";
}

// ------------------------------------------------------------------ unidade da federação

const UFS = new Set(["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB",
  "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"]);
const NACIONAL = "BR";

// Siglas de instituições (minúsculas, sem acento, sem pontuação) → UF
const INSTITUICOES = {
  // Norte
  ufac: "AC", ifac: "AC", ufam: "AM", uea: "AM", ifam: "AM", cetam: "AM", ipaam: "AM",
  unifap: "AP", ifap: "AP", ufpa: "PA", ufra: "PA", uepa: "PA", unifesspa: "PA", ufopa: "PA",
  ifpa: "PA", unir: "RO", ifro: "RO", ufrr: "RR", uerr: "RR", ifrr: "RR", uft: "TO",
  ufnt: "TO", ifto: "TO", unitins: "TO",
  // Nordeste
  ufma: "MA", uema: "MA", ifma: "MA", uemasul: "MA", ufpi: "PI", ufdpar: "PI", uespi: "PI",
  ifpi: "PI", fapepi: "PI", ufc: "CE", uece: "CE", urca: "CE", ufca: "CE", unilab: "CE",
  ifce: "CE", centec: "CE", uva: "CE", ufrn: "RN", uern: "RN", ufersa: "RN", ifrn: "RN",
  fapern: "RN", ufpb: "PB", ufcg: "PB", uepb: "PB", ifpb: "PB", codata: "PB", cagepa: "PB",
  paraibatec: "PB", funetec: "PB", secties: "PB", espep: "PB", empaer: "PB", fapesq: "PB",
  sedec: "PB", decpm: "PB", ufpe: "PE", ufrpe: "PE", upe: "PE", univasf: "PE", ifpe: "PE",
  ifsertaope: "PE", ifsertao: "PE", facepe: "PE", ufal: "AL", uneal: "AL", uncisal: "AL",
  ifal: "AL", ufs: "SE", ifs: "SE", fapitec: "SE", ufba: "BA", ufrb: "BA", ufob: "BA",
  ufsb: "BA", uefs: "BA", uesb: "BA", uesc: "BA", uneb: "BA", ifba: "BA", ifbaiano: "BA",
  // Centro-Oeste
  unb: "DF", ifb: "DF", ufg: "GO", ufj: "GO", ufcat: "GO", ueg: "GO", unirv: "GO", ifg: "GO",
  ifgoiano: "GO", ufms: "MS", ufgd: "MS", uems: "MS", ifms: "MS", ufmt: "MT", ufr: "MT",
  unemat: "MT", ifmt: "MT",
  // Sudeste
  ufmg: "MG", ufu: "MG", ufjf: "MG", ufla: "MG", ufsj: "MG", ufvjm: "MG", ufv: "MG",
  unifal: "MG", unifei: "MG", uftm: "MG", uemg: "MG", ufop: "MG", unimontes: "MG",
  ifmg: "MG", ifnmg: "MG", iftm: "MG", ifsuldeminas: "MG", ifsudestemg: "MG", emater: "MG",
  fadema: "MG", ufes: "ES", ifes: "ES", ufrj: "RJ", uff: "RJ", uerj: "RJ", ufrrj: "RJ",
  unirio: "RJ", cecierj: "RJ", cpii: "RJ", colegiopedroii: "RJ", faetec: "RJ", cbmerj: "RJ",
  cremerj: "RJ", faperj: "RJ", fiocruz: "RJ", ensp: "RJ", coc: "RJ", ibc: "RJ", fgv: "RJ",
  ifrj: "RJ", iffluminense: "RJ", cefet: "RJ", uenf: "RJ", usp: "SP", fmusp: "SP",
  unicamp: "SP", unesp: "SP", unifesp: "SP", ufscar: "SP", ufabc: "SP", univesp: "SP",
  fapesp: "SP", famesp: "SP", etec: "SP", ifsp: "SP",
  // Sul
  ufpr: "PR", utfpr: "PR", uel: "PR", uem: "PR", uepg: "PR", unicentro: "PR", unioeste: "PR",
  uenp: "PR", unila: "PR", unespar: "PR", pucpr: "PR", uninter: "PR", ifpr: "PR", ufsc: "SC",
  udesc: "SC", furb: "SC", unesc: "SC", uffs: "SC", ifsc: "SC", ifc: "SC", ufrgs: "RS",
  ufsm: "RS", ufpel: "RS", furg: "RS", unipampa: "RS", ufcspa: "RS", uergs: "RS", fhgv: "RS",
  ifrs: "RS", ifsul: "RS", iffar: "RS", trt4: "RS",
  // Nacionais
  mec: NACIONAL, capes: NACIONAL, cnpq: NACIONAL, ibge: NACIONAL, inep: NACIONAL,
  enap: NACIONAL, cgu: NACIONAL, funai: NACIONAL, ebserh: NACIONAL, dataprev: NACIONAL,
  transpetro: NACIONAL, cebraspe: NACIONAL, cnen: NACIONAL, ibama: NACIONAL, anater: NACIONAL,
  marinha: NACIONAL, agsus: NACIONAL, camara: NACIONAL, profhistoria: NACIONAL,
  enber: NACIONAL, irb: NACIONAL, mcti: NACIONAL, amazon: NACIONAL, unasus: NACIONAL,
  correios: NACIONAL, fulbright: NACIONAL,
};

const ESTADOS = [ // nome sem acento → UF; os compostos vêm antes dos simples
  ["rio grande do norte", "RN"], ["rio grande do sul", "RS"], ["mato grosso do sul", "MS"],
  ["mato grosso", "MT"], ["rio de janeiro", "RJ"], ["sao paulo", "SP"], ["minas gerais", "MG"],
  ["espirito santo", "ES"], ["santa catarina", "SC"], ["distrito federal", "DF"], ["maranhao", "MA"],
  ["piaui", "PI"], ["ceara", "CE"], ["paraiba", "PB"], ["pernambuco", "PE"], ["alagoas", "AL"],
  ["sergipe", "SE"], ["bahia", "BA"], ["estado do para", "PA"], ["amazonas", "AM"], ["roraima", "RR"],
  ["amapa", "AP"], ["rondonia", "RO"], ["tocantins", "TO"], ["acre", "AC"], ["goias", "GO"],
  ["parana", "PR"], ["brasilia", "DF"],
];
const RE_UF_NO_TEXTO = new RegExp("[(/-]\\s?(" + [...UFS].sort().join("|") + ")\\)?\\b", "g");
const SEPARADORES = /[\s/\-–()]+/;

const maisFrequente = cont => {
  let melhor = "", n = 0;
  for (const [k, v] of Object.entries(cont)) if (v > n) { melhor = k; n = v; }
  return melhor;
};

function porEstado(texto) {
  let t = semAcento(texto);
  const cont = {};
  for (const [nome, uf] of ESTADOS) {
    const re = new RegExp("\\b" + nome + "\\b", "g");
    const n = (t.match(re) || []).length;
    if (n) { cont[uf] = (cont[uf] || 0) + n; t = t.replace(re, " "); } // "mato grosso do sul" não conta de novo como MT
  }
  return maisFrequente(cont);
}

export function descobrirUF(titulo, texto) {
  const i = titulo.indexOf(":");
  const inst = i >= 0 ? titulo.slice(0, i) : titulo;
  // 1) sigla de UF escrita na instituição: "SEDUC-SP", "SAA/MS", "Aroeiras - PB"
  for (const tok of inst.split(SEPARADORES)) if (UFS.has(tok)) return tok;
  // 2) instituição conhecida (também dentro de "UNA-SUS/UFMA", "DEaD/UERN", "IF Sertão-PE")
  const limpa = s => semAcento(s).replace(/[^a-z0-9]/g, "");
  const juntos = limpa(inst);
  for (const chave of [juntos, ...inst.split(SEPARADORES).map(limpa)]) {
    if (INSTITUICOES[chave]) return INSTITUICOES[chave];
  }
  for (const [chave, uf] of Object.entries(INSTITUICOES)) {
    if (chave.length >= 4 && juntos.includes(chave)) return uf; // "concurso ebserh", "camara dos deputados"
  }
  // programas em rede nacional (PROFHISTÓRIA, PROFMAT, MNPEF…) valem para o país todo
  if (/rede nacional|nacional profissional|mestrado nacional/.test(semAcento(titulo))) return NACIONAL;
  // 3) nome do estado no título: "Governo de Tocantins", "Ceará: ..."
  const noTitulo = porEstado(titulo);
  if (noTitulo) return noTitulo;
  // 4) o texto do post: "Cidade/UF", "(UF)" ou o estado mais citado
  const trecho = (texto || "").slice(0, 2000);
  const cont = {};
  for (const m of trecho.matchAll(RE_UF_NO_TEXTO)) cont[m[1]] = (cont[m[1]] || 0) + 1;
  return maisFrequente(cont) || porEstado(trecho);
}

// ------------------------------------------------------------------ post do feed → oportunidade

/** Converte uma entrada do feed JSON do Blogger no registro que a página mostra. */
export function montar(entrada) {
  const titulo = (entrada.title?.$t || "").trim();
  const conteudo = (entrada.content || entrada.summary || {}).$t || "";
  const texto = textoLimpo(conteudo);
  const publicado = entrada.published.$t.slice(0, 10); // data no fuso do próprio blog
  const link = (entrada.link || []).find(l => l.rel === "alternate")?.href || BLOG;
  const prazos = extrairPrazos(texto, publicado);
  const i = titulo.indexOf(":");
  return {
    id: entrada.id.$t.split("post-").pop(),
    titulo,
    instituicao: i >= 0 ? titulo.slice(0, i).trim() : "",
    publicado,
    atualizado: entrada.updated.$t,
    prazo: prazos.length ? prazos[prazos.length - 1] : null,
    prazos,
    categorias: classificar(titulo, texto),
    modalidade: modalidade(titulo),
    uf: descobrirUF(titulo, texto),
    bolsa: extrairBolsa(texto),
    requisitos: extrairCampo(texto, ["Requisitos M[íi]nimos", "Requisitos", "Escolaridade"]).slice(0, 300),
    resumo: texto.replace(/\s+/g, " ").slice(0, 320),
    post: link,
    links: linksOficiais(conteudo),
  };
}

// ------------------------------------------------------------------ endereço do feed

/** URL do feed. `formato` = "json" (Node) ou "json-in-script" (navegador, via JSONP). */
export function urlFeed({ desde, inicio = 1, formato = "json", callback } = {}) {
  const p = new URLSearchParams({ alt: formato, "max-results": "25", "start-index": String(inicio) });
  if (desde) p.set("published-min", desde + "T00:00:00-03:00");
  if (callback) p.set("callback", callback);
  return `${BLOG}/feeds/posts/default?${p}`;
}
