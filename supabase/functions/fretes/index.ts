// =============================================================
// MAVÉLIR — Função "fretes" (Supabase Edge Function)
// Cota o frete em várias plataformas ao mesmo tempo e devolve as
// opções da mais barata para a mais cara. Mesma transportadora e
// serviço em duas plataformas: fica só a mais barata.
//
// Entrada (POST): { cep: "45000-000", itens: [{ id, qtd }] }
// Saída: { opcoes: [{ id, plataforma, transportadora, servico, preco, prazo }] }
//
// Segredos (Edge Functions > Secrets). Cada plataforma só entra se
// tiver a chave E estiver ligada no painel (Frete > Cotação automática):
//   MELHORENVIO_TOKEN   token do Melhor Envio (permissão "shipping-calculate")
//   SUPERFRETE_TOKEN    token do SuperFrete (Integrações > Desenvolvedores)
//   FRENET_TOKEN        token da API da Frenet
// Opcionais: MELHORENVIO_URL (sandbox), SUPERFRETE_URL (sandbox)
// =============================================================
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const TOKENS = {
  me: (Deno.env.get("MELHORENVIO_TOKEN") ?? "").trim(),
  sf: (Deno.env.get("SUPERFRETE_TOKEN") ?? "").trim(),
  fr: (Deno.env.get("FRENET_TOKEN") ?? "").trim(),
};
const ME_URL = (Deno.env.get("MELHORENVIO_URL") ?? "https://melhorenvio.com.br").replace(/\/$/, "");
const SF_URL = (Deno.env.get("SUPERFRETE_URL") ?? "https://api.superfrete.com").replace(/\/$/, "");
const TEMPO_MAX = 8000; // ms por plataforma: se uma demorar, as outras seguem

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

const soDigitos = (t: unknown) => String(t ?? "").replace(/\D/g, "");
const num = (v: unknown, padrao: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : padrao; };
const normal = (t: unknown) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

// ---------- Configuração (painel) ----------
let cfgCache: { dados: any; quando: number } | null = null;
async function lerConfig() {
  if (cfgCache && Date.now() - cfgCache.quando < 60_000) return cfgCache.dados;
  const { data } = await admin.from("loja_config").select("dados").eq("id", 1).maybeSingle();
  const d = data?.dados ?? {};
  const f = d.frete ?? {};
  const c = f.cotacao ?? {};
  const p = c.pacote ?? {};
  const dados = {
    ativo: !!c.ativo,
    origem: soDigitos(c.cepOrigem),
    plataformas: { me: c.melhorenvio !== false, sf: c.superfrete !== false, fr: !!c.frenet },
    seguro: !!c.seguro,
    maxOpcoes: Math.min(8, Math.max(1, Math.floor(num(c.maxOpcoes, 4)))),
    prazoPreparo: Math.max(0, Math.floor(Number(f.prazoPreparo) || 0)),
    pacote: { peso: num(p.peso_g, 400) / 1000, altura: num(p.altura, 4), largura: num(p.largura, 20), comprimento: num(p.comprimento, 28) },
    email: String(d.contato?.email ?? "").trim() || "contato@mavelir.com.br",
  };
  cfgCache = { dados, quando: Date.now() };
  return dados;
}

// ---------- Itens: preço do banco + peso e medidas (dados internos) ----------
async function montarItens(itens: any, cfg: any) {
  const lista = (Array.isArray(itens) ? itens : []).slice(0, 30)
    .map((i: any) => ({ id: Math.floor(Number(i.id)), qtd: Math.min(20, Math.max(1, Math.floor(Number(i.qtd) || 1))) }))
    .filter((i: any) => i.id > 0);
  if (!lista.length) return [];
  const ids = [...new Set(lista.map((i: any) => i.id))];
  const [{ data: prods }, { data: ints }] = await Promise.all([
    admin.from("produtos").select("id, preco").in("id", ids),
    admin.from("produtos_internos").select("produto_id, peso_g, altura_cm, largura_cm, comprimento_cm").in("produto_id", ids),
  ]);
  return lista.map((i: any) => {
    const p = (prods ?? []).find((x: any) => x.id === i.id);
    if (!p) return null;
    const d = (ints ?? []).find((x: any) => x.produto_id === i.id) ?? {};
    return {
      id: i.id, qtd: i.qtd, preco: Number(p.preco),
      peso: num(d.peso_g, cfg.pacote.peso * 1000) / 1000,
      altura: num(d.altura_cm, cfg.pacote.altura),
      largura: num(d.largura_cm, cfg.pacote.largura),
      comprimento: num(d.comprimento_cm, cfg.pacote.comprimento),
    };
  }).filter(Boolean);
}

type Opcao = { id: string; plataforma: string; transportadora: string; servico: string; preco: number; prazo: number };
const comTempo = () => AbortSignal.timeout(TEMPO_MAX);
const agente = (cfg: any) => `MAVELIR Loja (${cfg.email})`;

// ---------- Melhor Envio ----------
async function melhorEnvio(cfg: any, destino: string, itens: any[]): Promise<Opcao[]> {
  const r = await fetch(`${ME_URL}/api/v2/me/shipment/calculate`, {
    method: "POST",
    signal: comTempo(),
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${TOKENS.me}`, "User-Agent": agente(cfg) },
    body: JSON.stringify({
      from: { postal_code: cfg.origem },
      to: { postal_code: destino },
      products: itens.map((i) => ({
        id: String(i.id), width: i.largura, height: i.altura, length: i.comprimento, weight: i.peso,
        insurance_value: cfg.seguro ? i.preco : 0, quantity: i.qtd,
      })),
      options: { receipt: false, own_hand: false },
    }),
  });
  if (!r.ok) throw new Error(`Melhor Envio ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const lista = await r.json();
  return (Array.isArray(lista) ? lista : []).filter((s: any) => !s.error && Number(s.custom_price ?? s.price) > 0).map((s: any) => ({
    id: `me:${s.id}`,
    plataforma: "Melhor Envio",
    transportadora: String(s.company?.name ?? ""),
    servico: String(s.name ?? ""),
    preco: Number(s.custom_price ?? s.price),
    prazo: Number(s.custom_delivery_time ?? s.delivery_time) || 0,
  }));
}

// ---------- SuperFrete ----------
async function superFrete(cfg: any, destino: string, itens: any[]): Promise<Opcao[]> {
  const valor = itens.reduce((s, i) => s + i.preco * i.qtd, 0);
  const r = await fetch(`${SF_URL}/api/v0/calculator`, {
    method: "POST",
    signal: comTempo(),
    headers: { accept: "application/json", "content-type": "application/json", Authorization: `Bearer ${TOKENS.sf}`, "User-Agent": agente(cfg) },
    body: JSON.stringify({
      from: { postal_code: cfg.origem },
      to: { postal_code: destino },
      services: "1,2,17,3,31,33", // PAC, SEDEX, Mini Envios, Jadlog, Loggi, J&T
      options: { own_hand: false, receipt: false, insurance_value: cfg.seguro ? valor : 0, use_insurance_value: !!cfg.seguro },
      products: itens.map((i) => ({ quantity: i.qtd, height: i.altura, width: i.largura, length: i.comprimento, weight: i.peso })),
    }),
  });
  if (!r.ok) throw new Error(`SuperFrete ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const lista = await r.json();
  return (Array.isArray(lista) ? lista : []).filter((s: any) => !s.has_error && !s.error && Number(s.price) > 0).map((s: any) => ({
    id: `sf:${s.id}`,
    plataforma: "SuperFrete",
    transportadora: String(s.company?.name ?? ""),
    servico: String(s.name ?? ""),
    preco: Number(s.price),
    prazo: Number(s.delivery_range?.max ?? s.delivery_time) || 0,
  }));
}

// ---------- Frenet ----------
async function frenet(cfg: any, destino: string, itens: any[]): Promise<Opcao[]> {
  const valor = itens.reduce((s, i) => s + i.preco * i.qtd, 0);
  const r = await fetch("https://api.frenet.com.br/shipping/quote", {
    method: "POST",
    signal: comTempo(),
    headers: { Accept: "application/json", "Content-Type": "application/json", token: TOKENS.fr },
    body: JSON.stringify({
      SellerCEP: cfg.origem,
      RecipientCEP: destino,
      ShipmentInvoiceValue: valor,
      RecipientCountry: "BR",
      ShippingItemArray: itens.map((i) => ({ Height: i.altura, Length: i.comprimento, Width: i.largura, Weight: i.peso, Quantity: i.qtd, SKU: String(i.id) })),
    }),
  });
  if (!r.ok) throw new Error(`Frenet ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const lista = j.ShippingSevicesArray ?? j.ShippingServicesArray ?? [];
  return (Array.isArray(lista) ? lista : []).filter((s: any) => !s.Error && Number(s.ShippingPrice) > 0).map((s: any) => ({
    id: `fr:${s.ServiceCode}`,
    plataforma: "Frenet",
    transportadora: String(s.Carrier ?? ""),
    servico: String(s.ServiceDescription ?? ""),
    preco: Number(s.ShippingPrice),
    prazo: Number(s.DeliveryTime) || 0,
  }));
}

// ---------- Cotação completa ----------
export async function cotar(cep: unknown, itensBrutos: unknown) {
  const cfg = await lerConfig();
  const destino = soDigitos(cep);
  if (!cfg.ativo || cfg.origem.length !== 8 || destino.length !== 8) return { opcoes: [], motivo: "desligado" };
  const itens = await montarItens(itensBrutos, cfg);
  if (!itens.length) return { opcoes: [], motivo: "sem-itens" };

  const chamadas: Promise<Opcao[]>[] = [];
  if (cfg.plataformas.me && TOKENS.me) chamadas.push(melhorEnvio(cfg, destino, itens));
  if (cfg.plataformas.sf && TOKENS.sf) chamadas.push(superFrete(cfg, destino, itens));
  if (cfg.plataformas.fr && TOKENS.fr) chamadas.push(frenet(cfg, destino, itens));
  if (!chamadas.length) return { opcoes: [], motivo: "sem-chaves" };

  const resultados = await Promise.allSettled(chamadas);
  resultados.forEach((r) => { if (r.status === "rejected") console.warn("cotação", String(r.reason).slice(0, 300)); });
  const todas = resultados.flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .map((o) => ({ ...o, preco: Math.round(o.preco * 100) / 100, prazo: o.prazo + cfg.prazoPreparo }));

  // Mesmo serviço em plataformas diferentes: fica o mais barato
  const melhores = new Map<string, Opcao>();
  for (const o of todas) {
    const chave = `${normal(o.transportadora)}|${normal(o.servico)}`;
    const atual = melhores.get(chave);
    if (!atual || o.preco < atual.preco || (o.preco === atual.preco && o.prazo < atual.prazo)) melhores.set(chave, o);
  }
  const ordenadas = [...melhores.values()].sort((a, b) => a.preco - b.preco || a.prazo - b.prazo);
  // Mostra as mais baratas e garante a mais rápida na lista
  const escolhidas = ordenadas.slice(0, cfg.maxOpcoes);
  const rapida = [...ordenadas].sort((a, b) => a.prazo - b.prazo || a.preco - b.preco)[0];
  if (rapida && !escolhidas.includes(rapida)) escolhidas[escolhidas.length - 1] = rapida;
  escolhidas.sort((a, b) => a.preco - b.preco || a.prazo - b.prazo);
  return { opcoes: escolhidas, motivo: escolhidas.length ? "ok" : "sem-opcoes" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const corpo = await req.json().catch(() => ({}));
    return resposta(await cotar(corpo.cep, corpo.itens));
  } catch (e) {
    console.error(e);
    return resposta({ opcoes: [], motivo: "erro" });
  }
});
