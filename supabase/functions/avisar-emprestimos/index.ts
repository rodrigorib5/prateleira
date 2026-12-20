// Avisa no celular (Web Push) quando um livro está emprestado há tempo demais.
// POST /functions/v1/avisar-emprestimos
//   - robô diário do GitHub: cabeçalho x-segredo = AVISOS_SEGREDO → confere todas as casas
//   - app: { teste: true } com o JWT do usuário → manda um aviso de teste para os aparelhos dele
// Segredos: VAPID_CHAVES (JSON das chaves VAPID em JWK), AVISOS_SEGREDO, SITE_URL (opcional).
import { createClient } from "npm:@supabase/supabase-js@2";
import * as webpush from "jsr:@negrel/webpush@0.5.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

// depois do primeiro aviso, lembra de novo a cada duas semanas enquanto o livro não volta
const REPETIR_DIAS = 14;

interface Inscricao {
  endpoint: string;
  user_id: string;
  household_id: string;
  p256dh: string;
  auth: string;
  dias: number;
}

const hojeSP = () => new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
const diasDesde = (dia: string) => Math.floor((hojeSP().getTime() - new Date(dia + "T00:00:00").getTime()) / 86_400_000);
const tempo = (d: number) => (d < 14 ? `${d} dias` : d < 60 ? `${Math.round(d / 7)} semanas` : `${Math.round(d / 30)} meses`);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return resposta({ erro: "metodo" }, 405);

  const vapid = Deno.env.get("VAPID_CHAVES");
  if (!vapid) return resposta({ erro: "sem_chave" }, 503);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const servidor = await webpush.ApplicationServer.new({
    contactInformation: Deno.env.get("SITE_URL") ?? "https://rodrigorib5.github.io/prateleira/",
    vapidKeys: await webpush.importVapidKeys(JSON.parse(vapid), { extractable: false }),
  });

  /** Manda; se o aparelho cancelou a inscrição, apaga. */
  async function enviar(i: Inscricao, msg: { titulo: string; corpo: string; url: string }) {
    try {
      await servidor.subscribe({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } })
        .pushTextMessage(JSON.stringify(msg), { ttl: 86_400 });
      return true;
    } catch (e) {
      if (e instanceof webpush.PushMessageError && e.isGone()) await db.from("avisos_inscricoes").delete().eq("endpoint", i.endpoint);
      else console.error("push", String(e).slice(0, 200));
      return false;
    }
  }

  let corpo: { teste?: boolean } = {};
  try {
    corpo = await req.json();
  } catch { /* sem corpo */ }

  // Aviso de teste, pedido pelo próprio app
  if (corpo.teste) {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    const { data: u } = await db.auth.getUser(token);
    if (!u?.user) return resposta({ erro: "login" }, 401);
    const { data } = await db.from("avisos_inscricoes").select("*").eq("user_id", u.user.id);
    let ok = 0;
    for (const i of (data ?? []) as Inscricao[]) {
      if (await enviar(i, { titulo: "avisos ligados", corpo: "Quando um livro passar do tempo emprestado, o aviso chega assim.", url: "#emprestados" })) ok++;
    }
    return resposta({ enviados: ok });
  }

  // Robô diário
  const segredo = Deno.env.get("AVISOS_SEGREDO");
  if (!segredo || req.headers.get("x-segredo") !== segredo) return resposta({ erro: "segredo" }, 401);

  const { data: inscricoes, error } = await db.from("avisos_inscricoes").select("*");
  if (error) return resposta({ erro: "banco" }, 500);
  if (!inscricoes?.length) return resposta({ enviados: 0 });
  const lares = [...new Set(inscricoes.map((i) => i.household_id))];
  const { data: abertos } = await db
    .from("emprestimos")
    .select("id, household_id, pessoa, emprestado_em, livros(titulo, deleted)")
    .in("household_id", lares)
    .is("devolvido_em", null)
    .eq("deleted", false);
  const { data: enviados } = await db.from("avisos_enviados").select("endpoint, emprestimo_id, enviado_em").in("endpoint", inscricoes.map((i) => i.endpoint));
  const ultimo = new Map((enviados ?? []).map((e) => [`${e.endpoint}|${e.emprestimo_id}`, Date.parse(e.enviado_em)]));

  let total = 0;
  for (const i of inscricoes as Inscricao[]) {
    const atrasados = (abertos ?? [])
      .filter((e) => {
        const livro = e.livros as unknown as { titulo: string; deleted: boolean } | null;
        if (e.household_id !== i.household_id || !livro || livro.deleted) return false;
        if (diasDesde(e.emprestado_em) < i.dias) return false;
        const antes = ultimo.get(`${i.endpoint}|${e.id}`);
        return !antes || Date.now() - antes > REPETIR_DIAS * 86_400_000;
      })
      .sort((a, b) => a.emprestado_em.localeCompare(b.emprestado_em));
    if (!atrasados.length) continue;
    const titulo = (e: (typeof atrasados)[number]) => (e.livros as unknown as { titulo: string }).titulo;
    const [p] = atrasados;
    const msg = atrasados.length === 1
      ? { titulo: `“${titulo(p)}” está com ${p.pessoa} há ${tempo(diasDesde(p.emprestado_em))}`, corpo: "Toque para ver e cobrar.", url: "#emprestados" }
      : {
        titulo: `${atrasados.length} livros emprestados há muito tempo`,
        corpo: atrasados.slice(0, 4).map((e) => `${titulo(e)} (${e.pessoa})`).join(", ") + (atrasados.length > 4 ? "…" : ""),
        url: "#emprestados",
      };
    if (await enviar(i, msg)) {
      total++;
      await db.from("avisos_enviados").upsert(atrasados.map((e) => ({ endpoint: i.endpoint, emprestimo_id: e.id, enviado_em: new Date().toISOString() })));
    }
  }
  return resposta({ enviados: total });
});
