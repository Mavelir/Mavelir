// =========================================================
// MAVÉLIR — Função "instagram" (Supabase Edge Function)
// Busca as últimas postagens do Instagram da loja pela API oficial
// da Meta (Instagram API com login do Instagram) e devolve para o site.
//
// - Guarda uma cópia por 1 hora (o site não consulta a Meta a cada visita)
// - Copia as fotos para o armazenamento da loja (bucket "produtos",
//   pasta instagram/), porque os links de foto do Instagram expiram
// - Renova a chave sozinha (ela vale 60 dias; renovamos a cada 7)
//
// Entrada (POST): { acao: "posts" | "status" | "atualizar" }
//   "atualizar" ignora a cópia de 1 hora (botão do painel)
// Saída: { usuario, posts: [{ id, imagem, link, tipo, legenda, data }], erro? }
//
// Segredo (Edge Functions → Secrets):
//   INSTAGRAM_TOKEN   chave gerada no painel de desenvolvedores da Meta
// A chave renovada fica na tabela instagram_conexao (só o servidor lê).
// =========================================================
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const TOKEN_SECRET = (Deno.env.get("INSTAGRAM_TOKEN") ?? "").trim();
const IG = "https://graph.instagram.com";
const CACHE_MIN = 60;          // minutos de cópia
const RENOVAR_DIAS = 7;        // renova a chave a cada 7 dias
const MAX_POSTS = 18;
const PASTA = "instagram";

function chaveServidor(): string {
  try {
    const chaves = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const nova = chaves.default ?? Object.values(chaves)[0];
    if (nova) return String(nova);
  } catch { /* segue para a chave antiga */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}
const admin = createClient(SUPABASE_URL, chaveServidor(), { auth: { persistSession: false, autoRefreshToken: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resposta = (dados: unknown, status = 200) =>
  new Response(JSON.stringify(dados), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Só para reconhecer se a chave do Secret mudou (sem guardar a chave em si de novo)
async function impressao(t: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Linha = {
  id: number; token: string | null; origem: string | null; renovado_em: string | null;
  usuario: string | null; posts: any[] | null; buscado_em: string | null; erro: string | null;
};

async function lerLinha(): Promise<Linha> {
  const { data } = await admin.from("instagram_conexao").select("*").eq("id", 1).maybeSingle();
  return (data as Linha) ?? { id: 1, token: null, origem: null, renovado_em: null, usuario: null, posts: null, buscado_em: null, erro: null };
}
const gravar = (dados: Partial<Linha>) => admin.from("instagram_conexao").upsert({ id: 1, ...dados });

async function igGet(caminho: string, token: string) {
  const sep = caminho.includes("?") ? "&" : "?";
  const r = await fetch(`${IG}${caminho}${sep}access_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(10_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.message ?? `HTTP ${r.status}`);
  return j;
}

// Chave em uso: a renovada (tabela) ou, se você colou uma nova no Secret, a do Secret
async function chaveAtual(linha: Linha): Promise<string> {
  if (!TOKEN_SECRET) return "";
  const origem = await impressao(TOKEN_SECRET);
  if (linha.origem !== origem || !linha.token) {
    await gravar({ token: TOKEN_SECRET, origem, renovado_em: null, buscado_em: null, erro: null });
    linha.token = TOKEN_SECRET; linha.origem = origem; linha.renovado_em = null; linha.buscado_em = null;
  }
  return linha.token!;
}

async function renovarSePreciso(linha: Linha, token: string): Promise<string> {
  const ultima = linha.renovado_em ? Date.parse(linha.renovado_em) : 0;
  if (Date.now() - ultima < RENOVAR_DIAS * 86400_000) return token;
  try {
    const j = await igGet(`/refresh_access_token?grant_type=ig_refresh_token`, token);
    if (j.access_token) {
      await gravar({ token: j.access_token, renovado_em: new Date().toISOString() });
      return j.access_token;
    }
  } catch (e) {
    // Chave com menos de 24 h não pode ser renovada ainda: tenta de novo outro dia
    console.warn("renovar chave:", String(e).slice(0, 200));
    if (!linha.renovado_em) await gravar({ renovado_em: new Date(Date.now() - (RENOVAR_DIAS - 1) * 86400_000).toISOString() });
  }
  return token;
}

// Copia a foto para o armazenamento da loja (uma vez por post)
async function copiarFoto(id: string, url: string, existentes: Set<string>): Promise<string> {
  const caminho = `${PASTA}/${id}.jpg`;
  const publica = admin.storage.from("produtos").getPublicUrl(caminho).data.publicUrl;
  if (existentes.has(`${id}.jpg`)) return publica;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return url;
    const tipo = r.headers.get("content-type") ?? "image/jpeg";
    const { error } = await admin.storage.from("produtos").upload(caminho, await r.arrayBuffer(), {
      contentType: tipo.startsWith("image/") ? tipo : "image/jpeg", upsert: true, cacheControl: "604800",
    });
    return error ? url : publica;
  } catch { return url; }
}

async function buscarPosts(token: string) {
  const eu = await igGet(`/me?fields=username`, token);
  const j = await igGet(`/me/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=${MAX_POSTS}`, token);
  const lista = (j.data ?? []).filter((m: any) => m.permalink && (m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url));

  const { data: arquivos } = await admin.storage.from("produtos").list(PASTA, { limit: 1000 });
  const existentes = new Set((arquivos ?? []).map((a) => a.name));
  const posts = [];
  for (const m of lista) {
    const original = m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url;
    posts.push({
      id: String(m.id),
      imagem: await copiarFoto(String(m.id).replace(/\D/g, ""), original, existentes),
      link: m.permalink,
      tipo: m.media_type === "VIDEO" ? "video" : m.media_type === "CAROUSEL_ALBUM" ? "album" : "foto",
      legenda: String(m.caption ?? "").slice(0, 300),
      data: m.timestamp,
    });
  }
  // Apaga as cópias de posts que saíram da lista
  const usados = new Set(posts.map((p) => `${p.id.replace(/\D/g, "")}.jpg`));
  const sobras = [...existentes].filter((n) => !usados.has(n)).map((n) => `${PASTA}/${n}`);
  if (sobras.length) await admin.storage.from("produtos").remove(sobras);
  return { usuario: String(eu.username ?? ""), posts };
}

async function obter(forcar: boolean) {
  const linha = await lerLinha();
  if (!TOKEN_SECRET) return { usuario: "", posts: [], erro: "sem-chave" };
  const idade = linha.buscado_em ? Date.now() - Date.parse(linha.buscado_em) : Infinity;
  if (forcar && idade < 60_000) forcar = false; // "Atualizar agora" no máximo 1 vez por minuto
  const fresco = idade < CACHE_MIN * 60_000;
  if (!forcar && fresco && Array.isArray(linha.posts)) return { usuario: linha.usuario ?? "", posts: linha.posts, erro: linha.erro ?? undefined };
  try {
    let token = await chaveAtual(linha);
    token = await renovarSePreciso(linha, token);
    const { usuario, posts } = await buscarPosts(token);
    await gravar({ usuario, posts, buscado_em: new Date().toISOString(), erro: null });
    return { usuario, posts };
  } catch (e) {
    const erro = String((e as Error).message ?? e).slice(0, 300);
    console.error("instagram:", erro);
    // Mantém os posts que já tinha; tenta de novo em 10 minutos
    await gravar({ erro, buscado_em: new Date(Date.now() - (CACHE_MIN - 10) * 60_000).toISOString() });
    return { usuario: linha.usuario ?? "", posts: linha.posts ?? [], erro };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const corpo = await req.json().catch(() => ({}));
    const acao = String(corpo.acao ?? "posts");
    const r = await obter(acao === "atualizar");
    if (acao === "status") {
      const linha = await lerLinha();
      return resposta({ usuario: r.usuario, quantidade: r.posts.length, erro: r.erro ?? null, renovado_em: linha.renovado_em, buscado_em: linha.buscado_em, ultimo: r.posts[0] ?? null });
    }
    return resposta(r);
  } catch (e) {
    console.error(e);
    return resposta({ usuario: "", posts: [], erro: "falha" });
  }
});
