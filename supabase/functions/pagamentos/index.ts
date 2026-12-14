// =============================================================
// MAVÉLIR — Função "pagamentos" (Supabase Edge Function)
// Pagamento dentro do site com o Mercado Pago (Checkout Transparente).
//
//  acao "criar"     pedido pelo WhatsApp (só registra no histórico)
//  acao "pagar"     cria o pedido com os preços oficiais do banco e cobra
//                   no Mercado Pago (cartão com token seguro, ou Pix)
//  acao "verificar" consulta o Mercado Pago e atualiza o pedido
//  acao "cupom"     confere um cupom e mostra o desconto (antes de pagar)
//  ?webhook=mp      aviso automático do Mercado Pago
//
// Segredo necessário (Edge Functions > Secrets):
//   MP_ACCESS_TOKEN     Access Token do Mercado Pago (TEST-... para testes)
// Opcionais:
//   FRETE_GRATIS_ACIMA  padrão 299
//   FRETE_FIXO          frete abaixo do mínimo (padrão 0 = a combinar)
//   MAX_PARCELAS        padrão 3
//   PIX_MINUTOS         validade do código Pix (padrão 30)
// =============================================================
import { createClient } from "npm:@supabase/supabase-js@2";

const MP_API = "https://api.mercadopago.com";
const MP_TOKEN = (Deno.env.get("MP_ACCESS_TOKEN") ?? "").trim();
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const FRETE_GRATIS_ACIMA = Number(Deno.env.get("FRETE_GRATIS_ACIMA") ?? 299);
const FRETE_FIXO = Number(Deno.env.get("FRETE_FIXO") ?? 0);
const MAX_PARCELAS = Number(Deno.env.get("MAX_PARCELAS") ?? 3);
const PIX_MINUTOS = Number(Deno.env.get("PIX_MINUTOS") ?? 30);

// Configurações do painel (tabela loja_config). Os valores acima ficam só de reserva.
let configCache: { dados: any; quando: number } | null = null;
async function lerConfig(): Promise<any> {
  if (configCache && Date.now() - configCache.quando < 60_000) return configCache.dados;
  const { data } = await admin.from("loja_config").select("dados").eq("id", 1).maybeSingle();
  const d = data?.dados ?? {};
  const f = d.frete ?? {};
  const dados = {
    gratisAcima: Number(f.gratisAcima ?? FRETE_GRATIS_ACIMA),
    fixo: Number(f.fixo ?? FRETE_FIXO),
    regras: Array.isArray(f.regras) ? f.regras : [],
    local: f.local ?? null,
    // Com "mostrar juros" ligado no painel, aceita até o máximo com juros (os juros são do Mercado Pago)
    maxParcelas: Math.min(12, Math.max(1, Math.floor(Number(
      d.pagamento?.mostrarJuros ? Math.max(Number(d.pagamento?.parcelasMax ?? 12), Number(d.pagamento?.parcelasSemJuros ?? 1)) : (d.pagamento?.parcelasSemJuros ?? MAX_PARCELAS),
    )) || 1)),
    descontoPix: Math.min(50, Math.max(0, Number(d.pagamento?.descontoPix ?? 0) || 0)),
  };
  configCache = { dados, quando: Date.now() };
  return dados;
}

const normalTexto = (t: unknown) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const cepNum = (c: unknown) => Number(String(c ?? "").replace(/\D/g, "").padEnd(8, "0").slice(0, 8)) || 0;

// Valor mínimo para o frete grátis no endereço (regra da região ou o geral)
function minimoGratis(cfg: any, endereco: any) {
  const uf = String(endereco?.estado ?? "").toUpperCase();
  const cep = cepNum(endereco?.cep);
  for (const r of cfg.regras) {
    const ufs = String(r.ufs ?? "").toUpperCase().split(/[^A-Z]+/).filter(Boolean);
    const porUf = ufs.length > 0 && ufs.includes(uf);
    const porCep = r.cepDe && r.cepAte && cep && cep >= cepNum(r.cepDe) && cep <= cepNum(r.cepAte);
    if (porUf || porCep) return Number(r.minimo) || 0;
  }
  return cfg.gratisAcima;
}

// Frete cotado nas plataformas (Melhor Envio, SuperFrete, Frenet): pergunta de novo à função "fretes",
// para o preço vir sempre do servidor e nunca do navegador
const ID_COTADO = /^(me|sf|fr):[\w.-]{1,30}$/;
async function freteCotado(cep: string, itens: any[], id: string) {
  const chave = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const r = await fetch(`${SUPABASE_URL}/functions/v1/fretes`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: chave, Authorization: `Bearer ${chave}` },
    body: JSON.stringify({ cep, itens: itens.map((i: any) => ({ id: i.id, qtd: i.qtd })) }),
  });
  const { opcoes = [] } = r.ok ? await r.json() : {};
  const escolhida = opcoes.find((o: any) => o.id === id);
  if (!escolhida) throw new ErroCliente("O valor do frete mudou. Volte à etapa de entrega e escolha o frete de novo.");
  return { escolhida, maisBarata: opcoes[0]?.id === id };
}

// Mesma regra do site (js/loja-config.js): frete do endereço e da forma de entrega escolhida
function calcularFrete(cfg: any, endereco: any, subtotal: number, freteGratisCupom: boolean, entrega: string) {
  const uf = String(endereco?.estado ?? "").toUpperCase();
  const minimo = minimoGratis(cfg, endereco);
  const l = cfg.local;
  const local = !!(l && l.ativo && endereco && normalTexto(endereco.cidade) === normalTexto(l.cidade) &&
    uf === String(l.uf ?? "").toUpperCase());
  if (local && entrega === "motoboy" && l.motoboy?.ativo) return { entrega, frete: Math.max(0, Number(l.motoboy.taxa) || 0) };
  if (local && entrega === "retirada" && l.retirada?.ativo) return { entrega, frete: Math.max(0, Number(l.retirada.taxa) || 0) };
  const gratis = freteGratisCupom || subtotal >= minimo;
  return { entrega: "padrao", frete: gratis ? 0 : Math.max(0, cfg.fixo) };
}

// Chave de servidor: usa o formato novo (sb_secret_...) e, se não houver, o antigo (service_role)
function chaveServidor(): string {
  try {
    const chaves = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const nova = chaves.default ?? Object.values(chaves)[0];
    if (nova) return String(nova);
  } catch { /* segue para a chave antiga */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

const admin = createClient(SUPABASE_URL, chaveServidor(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const resposta = (dados: unknown, status = 200) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

class ErroCliente extends Error {}

const soDigitos = (t: unknown) => String(t ?? "").replace(/\D/g, "");

function cpfValido(cpf: string) {
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;
  for (const tam of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < tam; i++) soma += Number(cpf[i]) * (tam + 1 - i);
    if (((soma * 10) % 11) % 10 !== Number(cpf[tam])) return false;
  }
  return true;
}

// Data no formato que o Mercado Pago pede (horário de Brasília)
function dataMP(d: Date) {
  return new Date(d.getTime() - 3 * 3600_000).toISOString().replace("Z", "-03:00");
}

async function mp(caminho: string, init: RequestInit = {}) {
  if (!MP_TOKEN) throw new Error("MP_ACCESS_TOKEN não configurado.");
  const r = await fetch(MP_API + caminho, {
    ...init,
    headers: {
      Authorization: `Bearer ${MP_TOKEN}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const dados = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, dados };
}

// ---------- Quem está comprando ----------
// Lê o id da cliente de dentro do token (só para adiantar a busca do perfil;
// a validação de verdade é o getUser logo abaixo)
function idDoToken(token: string): string | null {
  try {
    const parte = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(parte)).sub ?? null;
  } catch {
    return null;
  }
}

async function clienteLogada(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const idProvavel = idDoToken(token);
  // Valida o login e busca o perfil ao mesmo tempo (economiza uma ida ao banco)
  const [{ data: auth }, perfilAdiantado] = await Promise.all([
    admin.auth.getUser(token),
    idProvavel ? admin.from("perfis").select("*").eq("id", idProvavel).maybeSingle() : Promise.resolve(null),
  ]);
  const usuario = auth?.user;
  if (!usuario) throw new ErroCliente("Entre na sua conta para finalizar a compra.");
  const resultado: any = perfilAdiantado && usuario.id === idProvavel
    ? perfilAdiantado
    : await admin.from("perfis").select("*").eq("id", usuario.id).maybeSingle();
  const { data: perfil, error } = resultado;
  if (error || !perfil) {
    console.error("perfil", error);
    throw new ErroCliente("Perfil não encontrado.");
  }
  return { usuario, perfil };
}

// ---------- Monta o pedido com os preços do banco ----------
function buscarProdutos(itens: any) {
  const lista = Array.isArray(itens) ? itens : [];
  const ids = [...new Set(lista.map((i: any) => Number(i.id)))].filter((n) => Number.isFinite(n));
  return admin.from("produtos").select("id, nome, preco, estoque").in("id", ids.length ? ids : [0]).eq("ativo", true);
}

// ---------- Cupons ----------
const STATUS_PAGOS = ["pago", "preparando", "enviado", "entregue"];
const normalizarCupom = (c: unknown) => String(c ?? "").trim().toUpperCase().slice(0, 30) || null;

// Confere o cupom e devolve o desconto (sempre calculado aqui no servidor)
async function calcularCupom(codigo: string | null, subtotal: number, clienteId: string) {
  if (!codigo) return { cupom: null, desconto: 0, descricao: null, frete_gratis: false };
  const { data: c } = await admin.from("cupons").select("*").eq("codigo", codigo).maybeSingle();
  const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10); // data de Brasília
  if (!c || !c.ativo) throw new ErroCliente("Cupom inválido.");
  if (c.validade && c.validade < hoje) throw new ErroCliente("Este cupom expirou.");
  if (subtotal + 0.001 < Number(c.minimo)) {
    throw new ErroCliente(`Este cupom vale para compras a partir de R$ ${Number(c.minimo).toFixed(2).replace(".", ",")}.`);
  }
  if (c.uma_vez_por_cliente) {
    const { count } = await admin.from("pedidos").select("id", { count: "exact", head: true })
      .eq("cupom", codigo).eq("cliente_id", clienteId).in("status", STATUS_PAGOS);
    if ((count ?? 0) > 0) throw new ErroCliente("Você já usou este cupom.");
  }
  if (c.limite_usos) {
    const { count } = await admin.from("pedidos").select("id", { count: "exact", head: true })
      .eq("cupom", codigo).in("status", STATUS_PAGOS);
    if ((count ?? 0) >= c.limite_usos) throw new ErroCliente("Este cupom já esgotou.");
  }
  let desconto = c.tipo === "percentual" ? subtotal * Number(c.valor) / 100 : Number(c.valor);
  // O pedido nunca fica abaixo de R$ 1,00
  desconto = Math.max(0, Math.min(desconto, subtotal - 1));
  return { cupom: codigo, desconto: Math.round(desconto * 100) / 100, descricao: c.descricao, frete_gratis: !!c.frete_gratis };
}

// Pedidos do site que ficaram para trás (Pix vencido ou tentativa abandonada) viram cancelados
async function limparPendentes(clienteId: string) {
  const agora = new Date().toISOString();
  const duasHoras = new Date(Date.now() - 2 * 3600_000).toISOString();
  await admin.from("pedidos").update({ status: "cancelado" })
    .eq("cliente_id", clienteId).eq("canal", "site").eq("status", "aguardando_pagamento")
    .or(`pix_expira.lt.${agora},and(pix_expira.is.null,criado_em.lt.${duasHoras})`);
}

async function criarPedido(
  usuario: any, perfil: any, itens: any, canal: "site" | "whatsapp",
  produtosAdiantados?: ReturnType<typeof buscarProdutos>,
  codigoCupom: string | null = null,
  opcoes: { entrega?: string; metodo?: string } = {},
) {
  const lista = Array.isArray(itens) ? itens : [];
  if (!lista.length || lista.length > 30) throw new ErroCliente("Sacola vazia ou inválida.");

  const { data: produtos, error } = await (produtosAdiantados ?? buscarProdutos(lista));
  if (error) throw error;

  const linhas = lista.map((i: any) => {
    const p = produtos!.find((x) => x.id === Number(i.id));
    const qtd = Math.floor(Number(i.qtd));
    if (!p) throw new ErroCliente("Um dos produtos não está mais disponível. Atualize a página.");
    if (!(qtd >= 1 && qtd <= 20)) throw new ErroCliente("Quantidade inválida.");
    return {
      produto_id: p.id,
      nome: p.nome,
      tamanho: String(i.tamanho ?? "").slice(0, 12),
      cor: String(i.cor ?? "").trim().slice(0, 30) || null,
      quantidade: qtd,
      preco_unitario: Number(p.preco),
    };
  });

  // Confere o estoque (soma o mesmo produto/tamanho que aparece mais de uma vez)
  const somas = new Map<string, number>();
  for (const l of linhas) {
    const chave = `${l.produto_id}|${l.tamanho}`;
    somas.set(chave, (somas.get(chave) ?? 0) + l.quantidade);
  }
  for (const [chave, qtd] of somas) {
    const [id, tam] = chave.split("|");
    const p = produtos!.find((x) => x.id === Number(id));
    const estoque = (p as any)?.estoque;
    if (estoque && typeof estoque === "object" && tam in estoque) {
      const tem = Math.max(0, Math.floor(Number(estoque[tam]) || 0));
      if (qtd > tem) {
        throw new ErroCliente(tem
          ? `Temos só ${tem} peça${tem > 1 ? "s" : ""} de ${p!.nome} (${tam}). Ajuste a sacola.`
          : `${p!.nome} (${tam}) esgotou. Remova da sacola para continuar.`);
      }
    }
  }

  const subtotal = linhas.reduce((s, l) => s + l.preco_unitario * l.quantidade, 0);
  const [{ cupom, desconto, frete_gratis }, cfg] = await Promise.all([
    calcularCupom(codigoCupom, subtotal, usuario.id),
    lerConfig(),
  ]);
  const endereco = perfil.cep ? {
    cep: perfil.cep, rua: perfil.rua, numero: perfil.numero, complemento: perfil.complemento,
    bairro: perfil.bairro, cidade: perfil.cidade, estado: perfil.estado,
  } : null;
  let entrega: string, frete: number, envio: any = null;
  const pedida = String(opcoes.entrega ?? "padrao");
  if (ID_COTADO.test(pedida) && endereco?.cep) {
    // Frete grátis vale para a opção mais barata; as outras (mais rápidas) a cliente paga
    const { escolhida, maisBarata } = await freteCotado(endereco.cep, lista, pedida);
    const gratis = frete_gratis || subtotal >= minimoGratis(cfg, endereco);
    entrega = escolhida.id;
    frete = gratis && maisBarata ? 0 : Math.max(0, Number(escolhida.preco) || 0);
    envio = { ...escolhida, cobrado: frete };
  } else {
    ({ entrega, frete } = calcularFrete(cfg, endereco, subtotal, frete_gratis, pedida));
  }
  // Desconto do Pix: sobre os produtos, depois do cupom (o frete não entra)
  const descontoPix = opcoes.metodo === "pix" && cfg.descontoPix > 0
    ? Math.round((subtotal - desconto) * cfg.descontoPix) / 100 : 0;
  const total = Math.round((subtotal - desconto - descontoPix + frete) * 100) / 100;

  const { data: pedido, error: erroPedido } = await admin.from("pedidos").insert({
    cliente_id: usuario.id,
    nome_cliente: perfil.nome,
    email: perfil.email ?? usuario.email,
    telefone: perfil.telefone,
    endereco,
    canal,
    subtotal,
    desconto,
    cupom,
    frete,
    entrega,
    ...(envio ? { envio } : {}),
    desconto_pix: descontoPix,
    total,
  }).select().single();
  if (erroPedido) throw erroPedido;

  const { error: erroItens } = await admin
    .from("itens_pedido").insert(linhas.map((l) => ({ ...l, pedido_id: pedido.id })));
  if (erroItens) throw erroItens;

  return { pedido, linhas };
}

// ---------- Atualiza o pedido com o que o Mercado Pago informou ----------
async function aplicarPagamento(codigo: string, p: any) {
  const dados: Record<string, unknown> = {
    pagamento_id: String(p.id),
    forma_pagamento: p.payment_type_id === "bank_transfer" ? "pix" : p.payment_type_id ?? null,
  };
  const pix = p.point_of_interaction?.transaction_data;
  if (p.payment_method_id === "pix" && pix?.qr_code) {
    dados.pix_copia_cola = pix.qr_code;
    dados.pix_qr_base64 = pix.qr_code_base64;
    dados.pix_expira = p.date_of_expiration ?? null;
  }
  if (p.status === "approved") {
    Object.assign(dados, {
      status: "pago",
      pago_em: p.date_approved ?? new Date().toISOString(),
      parcelas: p.installments ?? null,
      valor_pago: p.transaction_amount ?? null,
      pix_copia_cola: null,
      pix_qr_base64: null,
    });
  }
  // Só mexe em pedidos que ainda esperam pagamento (não desfaz "enviado" etc.)
  await admin.from("pedidos").update(dados).eq("codigo", codigo).eq("status", "aguardando_pagamento");

  // Estorno ou contestação depois de pago
  if (["refunded", "charged_back"].includes(p.status)) {
    await admin.from("pedidos").update({ status: "cancelado" }).eq("codigo", codigo).eq("status", "pago");
  }
}

// ---------- 1. Pedido pelo WhatsApp ----------
async function criarWhatsapp(req: Request, corpo: any) {
  const { usuario, perfil } = await clienteLogada(req);
  const { pedido } = await criarPedido(usuario, perfil, corpo.itens, "whatsapp", undefined, normalizarCupom(corpo.cupom));
  return { codigo: pedido.codigo, total: Number(pedido.total) };
}

// ---------- Conferir um cupom antes de pagar (só mostra o desconto) ----------
async function conferirCupom(req: Request, corpo: any) {
  const produtosAdiantados = buscarProdutos(corpo.itens);
  const { usuario } = await clienteLogada(req);
  const { data: produtos } = await produtosAdiantados;
  const lista = Array.isArray(corpo.itens) ? corpo.itens : [];
  const subtotal = lista.reduce((s: number, i: any) => {
    const p = produtos?.find((x) => x.id === Number(i.id));
    return s + (p ? Number(p.preco) * Math.max(1, Math.floor(Number(i.qtd) || 1)) : 0);
  }, 0);
  const r = await calcularCupom(normalizarCupom(corpo.cupom), subtotal, usuario.id);
  if (!r.cupom) throw new ErroCliente("Digite o código do cupom.");
  return r;
}

// ---------- 2. Pagar no site ----------
async function pagar(req: Request, corpo: any) {
  // Busca os preços enquanto confere o login (as duas coisas ao mesmo tempo)
  const produtosAdiantados = corpo.codigo ? undefined : buscarProdutos(corpo.itens);
  const { usuario, perfil } = await clienteLogada(req);
  if (!MP_TOKEN) {
    throw new ErroCliente("O pagamento online está sendo configurado. Por enquanto, finalize pelo WhatsApp.");
  }
  const metodo = corpo.metodo === "pix" ? "pix" : "cartao";

  const cpf = soDigitos(corpo.cpf);
  if (!cpfValido(cpf)) throw new ErroCliente("Confira o CPF: ele precisa ser válido para o pagamento.");

  // Reaproveita o pedido de uma tentativa anterior (ex.: cartão recusado), se for da mesma cliente
  const codigoCupom = normalizarCupom(corpo.cupom);
  const entregaPedida = ["motoboy", "retirada"].includes(corpo.entrega) || ID_COTADO.test(String(corpo.entrega ?? ""))
    ? String(corpo.entrega) : "padrao";
  let pedido: any = null;
  let linhas: any[] = [];
  if (corpo.codigo) {
    const { data } = await admin.from("pedidos").select("*, itens_pedido(*)")
      .eq("codigo", String(corpo.codigo)).eq("cliente_id", usuario.id).maybeSingle();
    // Só reaproveita se ainda espera pagamento e nada mudou (cupom, entrega, desconto do Pix)
    const cfg = await lerConfig();
    const querPix = metodo === "pix" && cfg.descontoPix > 0;
    if (data?.status === "aguardando_pagamento" && (data.cupom ?? null) === codigoCupom &&
      (data.entrega ?? "padrao") === entregaPedida && (Number(data.desconto_pix) > 0) === querPix) {
      pedido = data;
      linhas = data.itens_pedido;
    }
  }
  if (!pedido) {
    await limparPendentes(usuario.id);
    ({ pedido, linhas } = await criarPedido(usuario, perfil, corpo.itens, "site", produtosAdiantados, codigoCupom, { entrega: entregaPedida, metodo }));
  }

  const nomes = String(perfil.nome ?? "").trim().split(/\s+/);
  const telefone = soDigitos(perfil.telefone).replace(/^55(?=\d{10,11}$)/, "");
  const base: Record<string, unknown> = {
    transaction_amount: Number(pedido.total),
    description: `Pedido ${pedido.codigo} - MAVÉLIR`,
    external_reference: pedido.codigo,
    notification_url: `${SUPABASE_URL}/functions/v1/pagamentos?webhook=mp`,
    statement_descriptor: "MAVELIR",
    payer: {
      email: perfil.email ?? usuario.email,
      first_name: nomes[0] || undefined,
      last_name: nomes.slice(1).join(" ") || undefined,
      identification: { type: "CPF", number: cpf },
    },
    additional_info: {
      items: linhas.map((l: any) => ({
        id: String(l.produto_id),
        title: `${l.nome}${l.tamanho && l.tamanho !== "Único" ? ` (${l.tamanho})` : ""}${l.cor ? ` - ${l.cor}` : ""}`,
        quantity: l.quantidade,
        unit_price: Number(l.preco_unitario),
        category_id: "fashion",
      })),
      payer: {
        first_name: nomes[0] || undefined,
        last_name: nomes.slice(1).join(" ") || undefined,
        phone: telefone ? { area_code: telefone.slice(0, 2), number: telefone.slice(2) } : undefined,
      },
      shipments: pedido.endereco ? {
        receiver_address: {
          zip_code: soDigitos(pedido.endereco.cep),
          street_name: pedido.endereco.rua,
          street_number: pedido.endereco.numero,
          city_name: pedido.endereco.cidade,
          state_name: pedido.endereco.estado,
        },
      } : undefined,
    },
  };

  let cobranca: Record<string, unknown>;
  if (metodo === "pix") {
    cobranca = {
      ...base,
      payment_method_id: "pix",
      date_of_expiration: dataMP(new Date(Date.now() + PIX_MINUTOS * 60_000)),
    };
  } else {
    if (!corpo.token || !corpo.payment_method_id) throw new ErroCliente("Dados do cartão incompletos.");
    const parcelas = Math.min((await lerConfig()).maxParcelas, Math.max(1, Math.floor(Number(corpo.installments) || 1)));
    cobranca = {
      ...base,
      token: String(corpo.token),
      payment_method_id: String(corpo.payment_method_id),
      issuer_id: corpo.issuer_id ? Number(corpo.issuer_id) : undefined,
      installments: parcelas,
      binary_mode: true, // aprova ou recusa na hora, sem "em análise"
    };
  }

  const r = await mp("/v1/payments", {
    method: "POST",
    headers: { "X-Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify(cobranca),
  });
  if (!r.ok) {
    console.error("Mercado Pago /v1/payments", r.status, JSON.stringify(r.dados));
    throw new ErroCliente("Não foi possível processar o pagamento. Confira os dados e tente novamente.");
  }

  const p = r.dados;
  // Responde à cliente na hora e grava o resultado no pedido logo em seguida
  const gravar = aplicarPagamento(pedido.codigo, p).catch((e) => console.error("aplicarPagamento", e));
  // deno-lint-ignore no-explicit-any
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(gravar);
  else await gravar;
  const pix = p.point_of_interaction?.transaction_data;
  return {
    codigo: pedido.codigo,
    total: Number(pedido.total),
    status: p.status,          // approved | rejected | pending | in_process
    detalhe: p.status_detail,  // motivo (ex.: cc_rejected_insufficient_amount)
    pix: pix?.qr_code ? {
      copia_cola: pix.qr_code,
      qr_base64: pix.qr_code_base64,
      expira: p.date_of_expiration,
    } : null,
  };
}

// ---------- 3. Verificar ----------
async function verificar(req: Request, corpo: any) {
  const { usuario } = await clienteLogada(req);
  const { data: pedido } = await admin.from("pedidos").select("codigo, status, pagamento_id")
    .eq("codigo", String(corpo.codigo ?? "")).eq("cliente_id", usuario.id).maybeSingle();
  if (!pedido) throw new ErroCliente("Pedido não encontrado.");

  if (pedido.status === "aguardando_pagamento" && pedido.pagamento_id) {
    const r = await mp(`/v1/payments/${encodeURIComponent(pedido.pagamento_id)}`);
    if (r.ok && r.dados.external_reference === pedido.codigo) {
      await aplicarPagamento(pedido.codigo, r.dados);
      if (r.dados.status === "approved") return { codigo: pedido.codigo, status: "pago" };
    }
  }
  return { codigo: pedido.codigo, status: pedido.status };
}

// ---------- 4. Aviso automático do Mercado Pago ----------
async function webhook(req: Request, url: URL) {
  const aviso = await req.json().catch(() => ({}));
  const tipo = aviso.type ?? aviso.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const id = aviso.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id");
  if (tipo !== "payment" || !id) return;

  // Nunca confiamos só no aviso: sempre consultamos o pagamento no Mercado Pago
  const r = await mp(`/v1/payments/${encodeURIComponent(String(id))}`);
  if (!r.ok) return;
  const codigo = r.dados.external_reference;
  if (!codigo) return;

  const { data: pedido } = await admin.from("pedidos").select("codigo, total").eq("codigo", codigo).maybeSingle();
  if (!pedido) return;
  if (r.dados.status === "approved" && Number(r.dados.transaction_amount) + 0.001 < Number(pedido.total)) {
    console.error("Valor pago menor que o pedido", codigo);
    return;
  }
  await aplicarPagamento(codigo, r.dados);
}

// ---------- Roteamento ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);

  try {
    if (url.searchParams.get("webhook")) {
      await webhook(req, url).catch((e) => console.error("webhook", e));
      return new Response("ok", { status: 200 });
    }

    const corpo = await req.json().catch(() => ({}));
    // "Acorda" a função quando a cliente abre o checkout, para o Pix sair rápido depois
    if (corpo.acao === "aquecer") return resposta({ ok: true });
    if (corpo.acao === "criar") return resposta(await criarWhatsapp(req, corpo));
    if (corpo.acao === "pagar") return resposta(await pagar(req, corpo));
    if (corpo.acao === "verificar") return resposta(await verificar(req, corpo));
    if (corpo.acao === "cupom") return resposta(await conferirCupom(req, corpo));
    return resposta({ erro: "Ação inválida." }, 400);
  } catch (e) {
    if (e instanceof ErroCliente) return resposta({ erro: e.message }, 400);
    console.error(e);
    return resposta({ erro: "Erro no servidor. Tente novamente." }, 500);
  }
});
