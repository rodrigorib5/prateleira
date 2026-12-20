// Lê a foto da capa com o Gemini e devolve título, autoria, editora e ISBN (se aparecer).
// POST /functions/v1/ler-capa  { imagem: <base64>, tipo: "image/webp", modo?: "capa" | "lombadas" }   (JWT do usuário)
// modo "lombadas": foto de uma prateleira; devolve a lista dos livros pelas lombadas.
// A chave fica só aqui (segredo GEMINI_API_KEY); o app nunca a vê.
import { createClient } from "npm:@supabase/supabase-js@2";
import { GENEROS } from "../_shared/generos.ts";

const GENERO = {
  type: "array",
  items: { type: "string", enum: [...GENEROS] },
  description: "de 1 a 3 gêneros da lista que descrevem o livro (pelo que você sabe da obra e pela capa); vazio se não souber",
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

const ESQUEMA = {
  type: "object",
  properties: {
    eh_livro: { type: "boolean", description: "true se a foto mostra a capa (ou lombada/contracapa) de um livro" },
    titulo: { type: "string", description: "título como impresso, sem subtítulo" },
    subtitulo: { type: "string" },
    autores: {
      type: "array",
      items: { type: "string" },
      description: "só quem escreveu a obra; sem tradução, ilustração, organização, prefácio ou adaptação",
    },
    traducao: { type: "array", items: { type: "string" }, description: "nomes de quem traduziu, se impressos ('tradução de…'); senão vazio" },
    generos: GENERO,
    editora: { type: "string" },
    colecao: { type: "string", description: "nome da coleção ou série, se a capa indicar (ex.: 'Harry Potter', 'As Crônicas de Nárnia'); senão vazio" },
    volume: { type: "integer", description: "número do volume na coleção, se impresso (ex.: 'Volume 3', 'Livro 2'); senão 0" },
    isbn: { type: "string", description: "só se estiver legível na foto; senão vazio" },
    texto_apresentacao: {
      type: "string",
      description:
        "se a foto mostra contracapa ou orelha com o texto de apresentação do livro (sinopse), transcreva esse texto fielmente; senão vazio",
    },
    caixa: {
      type: "array",
      items: { type: "integer" },
      description: "caixa da capa do livro na foto: [ymin, xmin, ymax, xmax], de 0 a 1000",
    },
  },
  required: ["eh_livro", "titulo", "autores"],
};

const ESQUEMA_LOMBADAS = {
  type: "object",
  properties: {
    livros: {
      type: "array",
      description: "um item por lombada legível, na ordem em que aparecem (da esquerda para a direita, de cima para baixo)",
      items: {
        type: "object",
        properties: {
          titulo: { type: "string", description: "título como impresso na lombada, sem subtítulo" },
          autores: { type: "array", items: { type: "string" }, description: "autoria impressa na lombada; vazio se não aparece" },
          editora: { type: "string" },
          generos: GENERO,
        },
        required: ["titulo", "autores"],
      },
    },
  },
  required: ["livros"],
};

const INSTRUCAO_LOMBADAS =
  "Você lê lombadas de livros numa foto de estante. Para cada lombada em que dá para ler o título, devolva título, autoria e editora " +
  "como impressos (a lombada pode estar de lado: leia na direção do texto). Escreva com maiúsculas e minúsculas normais. " +
  "Não invente: pule lombadas ilegíveis, e não inclua objetos que não são livros. Não repita o mesmo livro.";

const INSTRUCAO =
  "Você identifica livros pela foto da capa. Leia o que está impresso: título, subtítulo, nomes de autoria " +
  "(sem 'tradução de', 'organização' ou prefácio) e a editora. Não invente: se algo não estiver legível, deixe vazio. " +
  "Quem traduziu vai em traducao, nunca em autores; ilustração, organização e prefácio não entram em nenhum dos dois. " +
  "Mantenha o idioma da capa, mas escreva com maiúsculas e minúsculas normais (não tudo em maiúsculas). Em caixa, marque só a capa do livro (sem mesa, mão ou fundo), " +
  "mesmo que o livro esteja deitado ou torto. Se a foto for da contracapa ou da orelha, transcreva em texto_apresentacao " +
  "a sinopse impressa, palavra por palavra, sem resumir, sem comentar e sem incluir preço, código de barras, ficha técnica ou frases de crítica.";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return resposta({ erro: "metodo" }, 405);

  const chave = Deno.env.get("GEMINI_API_KEY");
  if (!chave) return resposta({ erro: "sem_chave" }, 503);

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return resposta({ erro: "login" }, 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data: pode, error } = await db.rpc("usar_ia", { p_limite: Number(Deno.env.get("IA_LIMITE_DIA") ?? 40) });
  if (error) return resposta({ erro: "login" }, 401);
  if (!pode) return resposta({ erro: "limite" }, 429);

  let corpo: { imagem?: string; tipo?: string; modo?: string };
  try {
    corpo = await req.json();
  } catch {
    return resposta({ erro: "corpo" }, 400);
  }
  const tipo = ["image/webp", "image/jpeg", "image/png"].includes(corpo.tipo ?? "") ? corpo.tipo! : "image/jpeg";
  if (!corpo.imagem || corpo.imagem.length > 2_500_000) return resposta({ erro: "imagem" }, 400);
  const lombadas = corpo.modo === "lombadas";

  // Modelo principal e reservas: em pico de demanda (503) ou cota (429) de um, tenta o próximo
  // Só modelos "lite" (decisão do Rodrigo): respondem em ~1,5 s e gastam pouco da cota
  const modelos: [string, string][] = [
    ["gemini-3.5-flash-lite", "minimal"],
    ["gemini-3.1-flash-lite", "minimal"],
  ];
  const pedido = (pensar: string) => JSON.stringify({
    systemInstruction: { parts: [{ text: lombadas ? INSTRUCAO_LOMBADAS : INSTRUCAO }] },
    contents: [{
      role: "user",
      parts: [{ inlineData: { mimeType: tipo, data: corpo.imagem } }, { text: lombadas ? "Que livros estão nesta estante?" : "Que livro é este?" }],
    }],
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: lombadas ? ESQUEMA_LOMBADAS : ESQUEMA,
      thinkingConfig: { thinkingLevel: pensar },
      maxOutputTokens: lombadas ? 4096 : 2048,
    },
    store: false,
  });
  const inicio = Date.now();
  try {
    let r: Response | null = null;
    for (const [modelo, pensar] of modelos) {
      if (Date.now() - inicio > 40_000) break;
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 15_000);
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
          method: "POST",
          signal: ctl.signal,
          headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
          body: pedido(pensar),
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
    const limpa = (s: unknown, n = 300) => (typeof s === "string" ? s.trim().slice(0, n) : "") || null;
    const generos = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((g) => (GENEROS as readonly unknown[]).includes(g)))].slice(0, 3) : []);
    const nomes = (v: unknown) => (Array.isArray(v) ? v.map((a: unknown) => limpa(a, 120)).filter(Boolean).slice(0, 6) : []);
    if (lombadas) {
      const livros = (Array.isArray(d?.livros) ? d.livros : [])
        .map((l: { titulo?: unknown; autores?: unknown; editora?: unknown; generos?: unknown }) => ({
          titulo: limpa(l.titulo),
          autores: nomes(l.autores),
          editora: limpa(l.editora, 120),
          generos: generos(l.generos),
        }))
        .filter((l: { titulo: string | null }) => l.titulo)
        .slice(0, 60);
      return resposta({ achou: livros.length > 0, livros });
    }
    const apresentacao = typeof d?.texto_apresentacao === "string" ? d.texto_apresentacao.trim().slice(0, 3000) : "";
    if (!d?.eh_livro || (!String(d.titulo ?? "").trim() && !apresentacao)) return resposta({ achou: false });
    return resposta({
      achou: true,
      titulo: limpa(d.titulo),
      subtitulo: limpa(d.subtitulo),
      autores: nomes(d.autores),
      traducao: nomes(d.traducao),
      generos: generos(d.generos),
      editora: limpa(d.editora, 120),
      colecao: limpa(d.colecao, 120),
      volume: Number.isInteger(d.volume) && d.volume > 0 && d.volume < 10000 ? d.volume : null,
      isbn: limpa(d.isbn, 20),
      texto_apresentacao: apresentacao || null,
      caixa: Array.isArray(d.caixa) && d.caixa.length === 4 && d.caixa.every((n: unknown) => Number.isFinite(n)) ? d.caixa.map((n: number) => Math.max(0, Math.min(1000, Math.round(n)))) : null,
    });
  } catch (e) {
    console.error("ler-capa", String(e).slice(0, 200));
    return resposta({ erro: "ia" }, 502);
  }
});
