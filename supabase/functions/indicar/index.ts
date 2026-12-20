// Indica livros a partir de um pedido em texto livre ("fantasia medieval", "algo curto e leve").
// POST /functions/v1/indicar  { pedido: string, acervo: Item[] }   (JWT do usuário; conta no limite diário da IA)
//      ou { classificar: true, acervo: Item[] } → gêneros de cada livro (para os que ainda não têm)
// Devolve livros da estante da casa (pelo índice do acervo) e livros para conhecer (título e autoria).
// Os "para conhecer" são conferidos nas bases de livros pelo app antes de aparecer.
import { createClient } from "npm:@supabase/supabase-js@2";
import { GENEROS } from "../_shared/generos.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** Um livro do acervo, em forma curta: i = índice, t = título, a = autoria, g = gêneros, r = começo do resumo, l = lido por quem pede (estrelas 0–5), s = situação. */
interface Item {
  i: number;
  t: string;
  a?: string;
  g?: string[];
  r?: string;
  l?: number;
  s?: "lendo" | "quero" | "desejo";
}

const ESQUEMA = {
  type: "object",
  properties: {
    procura: { type: "boolean", description: "true se o pedido é para achar um livro que a casa já tem (pela história, pelo tema, por um detalhe), e não uma indicação" },
    resposta: { type: "string", description: "uma frase curta, em português do Brasil, apresentando as indicações ou o que achou (ou explicando por que não há)" },
    da_casa: {
      type: "array",
      description: "TODOS os livros DO ACERVO que atendem ao pedido (sem limite de quantidade), os melhores primeiro; prefira os que a pessoa ainda não leu",
      items: {
        type: "object",
        properties: {
          i: { type: "integer", description: "o índice i do livro no acervo" },
          motivo: { type: "string", description: "frase curta (até 15 palavras): por que combina com o pedido" },
        },
        required: ["i", "motivo"],
      },
    },
    para_conhecer: {
      type: "array",
      description: "até 5 livros que NÃO estão no acervo, publicados de verdade e de preferência com edição no Brasil",
      items: {
        type: "object",
        properties: {
          titulo: { type: "string", description: "título como publicado no Brasil (ou o original, se não houver edição brasileira)" },
          autor: { type: "string" },
          motivo: { type: "string", description: "uma frase: por que combina com o pedido" },
        },
        required: ["titulo", "autor", "motivo"],
      },
    },
  },
  required: ["procura", "resposta", "da_casa", "para_conhecer"],
};

const ESQUEMA_CLASSIFICAR = {
  type: "object",
  properties: {
    livros: {
      type: "array",
      items: {
        type: "object",
        properties: {
          i: { type: "integer" },
          generos: { type: "array", items: { type: "string", enum: [...GENEROS] }, description: "de 1 a 3 gêneros da lista" },
        },
        required: ["i", "generos"],
      },
    },
  },
  required: ["livros"],
};

const INSTRUCAO_CLASSIFICAR =
  "Você classifica livros por gênero. Para cada livro (i = índice, t = título, a = autoria), escolha de 1 a 3 gêneros da lista, " +
  "do mais ao menos característico, pelo que você sabe da obra. Se não reconhecer o livro, deduza pelo título e pela autoria; " +
  "se não der para saber, devolva a lista vazia para ele. Responda todos os livros.";

const INSTRUCAO =
  "Você é quem indica livros numa casa de leitores. Recebe um pedido em texto livre e o acervo da casa em JSON " +
  "(i = índice, t = título, a = autoria, g = gêneros, r = começo do resumo, l = estrelas que quem pede deu ao livro já lido, 0 = lido sem nota; " +
  "s = 'lendo', 'quero' (quer ler) ou 'desejo' (ainda não tem, está na lista de desejos)). " +
  "Em da_casa, liste TODOS os livros do acervo (pelo índice) que atendem ao pedido, sem parar nos primeiros: se dez livros da casa servem, liste os dez; não indique os já lidos por quem pede, " +
  "a menos que o pedido seja para reler; 'desejo' não está em casa, então não entra em da_casa. " +
  "Em para_conhecer, indique só livros que existem de verdade (nada inventado), que não estejam no acervo nem na lista de desejos, " +
  "de preferência com edição em português no Brasil. Use os livros lidos e as estrelas para entender o gosto de quem pede. " +
  "Motivos curtos, concretos e sem spoiler. " +
  "Se o pedido for para ACHAR um livro que a casa tem (ex.: 'onde está meu livro que fala de uma bruxa má', 'aquele do menino no barco'), " +
  "marque procura = true: em da_casa ponha todos os livros do acervo que batem com a descrição, do mais ao menos provável, inclusive os já lidos, " +
  "usando o que você sabe da obra e o resumo; motivo = o que no livro bate com a descrição; para_conhecer fica vazio. " +
  "Se nenhum livro da casa bater, diga isso em resposta. " +
  "Se o pedido não for sobre livros, devolva listas vazias e explique em resposta.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return resposta({ erro: "metodo" }, 405);

  const chave = Deno.env.get("GEMINI_API_KEY");
  if (!chave) return resposta({ erro: "sem_chave" }, 503);

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return resposta({ erro: "login" }, 401);

  let corpo: { pedido?: string; acervo?: Item[]; classificar?: boolean };
  try {
    corpo = await req.json();
  } catch {
    return resposta({ erro: "corpo" }, 400);
  }
  const classificar = corpo.classificar === true;
  const pedido = String(corpo.pedido ?? "").trim().slice(0, 300);
  if (!classificar && pedido.length < 3) return resposta({ erro: "pedido" }, 400);
  // acervo curto e limpo: só o que importa para indicar
  const acervo = (Array.isArray(corpo.acervo) ? corpo.acervo : []).slice(0, 2000).map((x) => ({
    i: Number(x.i),
    t: String(x.t ?? "").slice(0, 120),
    ...(x.a ? { a: String(x.a).slice(0, 80) } : {}),
    ...(x.r ? { r: String(x.r).slice(0, 200) } : {}),
    ...(Array.isArray(x.g) && x.g.length ? { g: x.g.filter((g) => (GENEROS as readonly string[]).includes(g)).slice(0, 3) } : {}),
    ...(typeof x.l === "number" ? { l: Math.max(0, Math.min(5, Math.round(x.l))) } : {}),
    ...(["lendo", "quero", "desejo"].includes(x.s ?? "") ? { s: x.s } : {}),
  })).filter((x) => Number.isInteger(x.i) && x.t).slice(0, classificar ? 400 : 2000);
  if (!acervo.length && classificar) return resposta({ livros: [] });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data: pode, error } = await db.rpc("usar_ia", { p_limite: Number(Deno.env.get("IA_LIMITE_DIA") ?? 40) });
  if (error) return resposta({ erro: "login" }, 401);
  if (!pode) return resposta({ erro: "limite" }, 429);

  // Mesmos modelos lite da leitura de capa; aqui pensa um pouco mais, porque indicar pede juízo
  const modelos = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  const pedidoIA = JSON.stringify({
    systemInstruction: { parts: [{ text: classificar ? INSTRUCAO_CLASSIFICAR : INSTRUCAO }] },
    contents: [{
      role: "user",
      parts: [{ text: classificar ? `Livros:\n${JSON.stringify(acervo)}` : `Pedido: ${pedido}\n\nAcervo da casa:\n${JSON.stringify(acervo)}` }],
    }],
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: classificar ? ESQUEMA_CLASSIFICAR : ESQUEMA,
      thinkingConfig: { thinkingLevel: classificar ? "minimal" : "low" },
      // ~25 tokens por livro classificado
      maxOutputTokens: classificar ? Math.min(16_384, 1024 + acervo.length * 40) : 8192,
    },
    store: false,
  });

  const inicio = Date.now();
  try {
    let r: Response | null = null;
    for (const modelo of modelos) {
      if (Date.now() - inicio > 40_000) break;
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 25_000);
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
          method: "POST",
          signal: ctl.signal,
          headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
          body: pedidoIA,
        });
      } catch {
        r = null;
      } finally {
        clearTimeout(t);
      }
      if (r?.ok) break;
      if (r) console.error("gemini", modelo, r.status, (await r.text()).slice(0, 200));
      if (r && ![429, 500, 503, 504].includes(r.status)) break;
    }
    if (!r?.ok) return resposta({ erro: r?.status === 429 ? "cota" : "ia" }, r?.status === 429 ? 429 : 502);
    const j = await r.json();
    const texto = j?.candidates?.[0]?.content?.parts?.find((p: { text?: string }) => p.text)?.text ?? "";
    const d = JSON.parse(texto);
    const limpa = (s: unknown, n = 300) => (typeof s === "string" ? s.trim().slice(0, n) : "");
    if (classificar) {
      const validos = new Set(acervo.map((x) => x.i));
      return resposta({
        livros: (Array.isArray(d?.livros) ? d.livros : [])
          .filter((x: { i?: unknown }) => validos.has(Number(x.i)))
          .map((x: { i: number; generos?: unknown }) => ({
            i: Number(x.i),
            generos: Array.isArray(x.generos) ? [...new Set(x.generos.filter((g) => (GENEROS as readonly unknown[]).includes(g)))].slice(0, 3) : [],
          })),
      });
    }
    const indices = new Set(acervo.filter((x) => x.s !== "desejo").map((x) => x.i));
    return resposta({
      procura: d?.procura === true,
      resposta: limpa(d?.resposta, 400),
      da_casa: (Array.isArray(d?.da_casa) ? d.da_casa : [])
        .filter((x: { i?: unknown }, n: number, todos: { i?: unknown }[]) => indices.has(Number(x.i)) && todos.findIndex((y) => Number(y.i) === Number(x.i)) === n)
        .slice(0, 100)
        .map((x: { i: number; motivo?: unknown }) => ({ i: Number(x.i), motivo: limpa(x.motivo) })),
      para_conhecer: d?.procura === true ? [] : (Array.isArray(d?.para_conhecer) ? d.para_conhecer : [])
        .map((x: { titulo?: unknown; autor?: unknown; motivo?: unknown }) => ({ titulo: limpa(x.titulo, 200), autor: limpa(x.autor, 120), motivo: limpa(x.motivo) }))
        .filter((x: { titulo: string }) => x.titulo)
        .slice(0, 5),
    });
  } catch (e) {
    console.error("indicar", String(e).slice(0, 200));
    return resposta({ erro: "ia" }, 502);
  }
});
