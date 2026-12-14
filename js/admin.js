/* =========================================================
   MAVÉLIR — Painel administrativo
   Só quem estiver na tabela "admins" do Supabase consegue ver os dados.
   ========================================================= */

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const formatar = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const data = (d) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—");
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const normalizar = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const soDigitos = (t) => String(t ?? "").replace(/\D/g, "");

const STATUS = {
  aguardando_pagamento: "Aguardando pagamento",
  pago: "Pago",
  preparando: "Preparando",
  enviado: "Enviado",
  entregue: "Entregue",
  cancelado: "Cancelado",
};
const PAGOS = ["pago", "preparando", "enviado", "entregue"];
let cupons = [];
let respostasChat = [];

if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) {
  document.body.innerHTML = "<p style='padding:40px'>Configure o Supabase em js/supabase-config.js.</p>";
  throw new Error("Supabase não configurado");
}
const sb = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

let pedidos = [];
let clientes = [];
let clienteFiltro = null; // id da cliente para ver só os pedidos dela

let tempoToast;
function toast(texto) {
  const t = $("#toast");
  t.textContent = texto;
  t.classList.add("visivel");
  clearTimeout(tempoToast);
  tempoToast = setTimeout(() => t.classList.remove("visivel"), 2600);
}

const linkWhats = (tel, texto = "") => {
  let n = soDigitos(tel);
  if (!n) return "";
  if (n.length <= 11) n = "55" + n;
  return `https://wa.me/${n}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
};

/* ---------- Login ---------- */
async function verificarAcesso() {
  const { data: sessao } = await sb.auth.getSession();
  if (!sessao.session) return mostrarLogin();
  const { data: admin } = await sb.rpc("eh_admin");
  if (!admin) {
    await sb.auth.signOut();
    return mostrarLogin("Esta conta não tem acesso ao painel.");
  }
  $("#telaLogin").hidden = true;
  $("#telaPainel").hidden = false;
  await carregarTudo();
}

function mostrarLogin(erro = "") {
  $("#telaLogin").hidden = false;
  $("#telaPainel").hidden = true;
  $("#loginErro").textContent = erro;
}

$("#formLogin").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  $("#loginErro").textContent = "Entrando...";
  const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.senha.value });
  if (error) return mostrarLogin("E-mail ou senha incorretos.");
  f.reset();
  verificarAcesso();
});

$("#btnSairPainel").addEventListener("click", async () => {
  await sb.auth.signOut();
  mostrarLogin();
});

/* ---------- Dados ---------- */
async function carregarTudo() {
  const [rPedidos, rClientes, rCupons, rChat] = await Promise.all([
    sb.from("pedidos").select("*, itens_pedido(*)").order("criado_em", { ascending: false }),
    sb.from("resumo_clientes").select("*").order("criado_em", { ascending: false }),
    sb.from("cupons").select("*").order("criado_em", { ascending: false }),
    sb.from("chat_respostas").select("*").order("ordem").order("rotulo"),
  ]);
  if (rPedidos.error || rClientes.error) {
    console.error(rPedidos.error || rClientes.error);
    toast("Erro ao carregar os dados.");
  }
  pedidos = rPedidos.data || [];
  clientes = rClientes.data || [];
  cupons = rCupons.data || [];
  respostasChat = rChat.data || [];
  renderizarResumo();
  renderizarPedidos();
  renderizarClientes();
  carregarProdutos();
  renderizarCupons();
  renderizarChat();
  if (typeof carregarAvaliacoes === "function") carregarAvaliacoes();
  if (typeof carregarGastos === "function") carregarGastos();
}

/* ---------- Navegação ---------- */
function irPara(secao) {
  $$(".lateral-item").forEach((b) => b.classList.toggle("ativo", b.dataset.secao === secao));
  const atual = $(`.lateral-item[data-secao="${secao}"]`);
  if ($("#menuCelularAtual")) $("#menuCelularAtual").textContent = atual ? atual.firstChild.textContent.trim() : "Perfil da loja";
  abrirMenuCelular(false);
  $$(".secao").forEach((s) => (s.hidden = s.dataset.secao !== secao));
  window.scrollTo(0, 0);
}
$$(".lateral-item").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.secao)));

// Celular: o menu lateral vira uma barra no topo com o botão "Menu"
function abrirMenuCelular(abrir) {
  const lat = $(".lateral"), bt = $("#menuCelular");
  if (!lat || !bt) return;
  lat.classList.toggle("aberto", abrir);
  bt.setAttribute("aria-expanded", String(abrir));
}
$("#menuCelular")?.addEventListener("click", () => abrirMenuCelular(!$(".lateral").classList.contains("aberto")));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") abrirMenuCelular(false); });
document.addEventListener("click", (e) => { if (!e.target.closest(".lateral")) abrirMenuCelular(false); });

/* ---------- Visão geral ---------- */
function renderizarResumo() {
  const agora = new Date();
  const doMes = pedidos.filter((p) => {
    const d = new Date(p.pago_em || p.criado_em);
    return PAGOS.includes(p.status) && d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear();
  });
  const vendasMes = doMes.reduce((s, p) => s + Number(p.total), 0);
  const aguardando = pedidos.filter((p) => p.status === "aguardando_pagamento").length;
  const paraEnviar = pedidos.filter((p) => ["pago", "preparando"].includes(p.status)).length;
  const promo = clientes.filter((c) => c.aceita_promocoes).length;

  $("#cartoesResumo").innerHTML = `
    <div class="cartao"><span>Vendas no mês</span><strong>${formatar(vendasMes)}</strong><small>${doMes.length} pedidos pagos</small></div>
    <div class="cartao"><span>Para enviar</span><strong>${paraEnviar}</strong><small>pedidos pagos aguardando envio</small></div>
    <div class="cartao"><span>Aguardando pagamento</span><strong>${aguardando}</strong><small>pedidos em aberto</small></div>
    <div class="cartao"><span>Clientes</span><strong>${clientes.length}</strong><small>${promo} aceitam promoções</small></div>`;

  $("#tabelaUltimos").innerHTML = linhasPedidos(pedidos.slice(0, 8), false);
  if (window.cardsGastosResumo) cardsGastosResumo();
  if (window.metricasResumo) metricasResumo();
}

/* ---------- Pedidos ---------- */
function linhasPedidos(lista, editavel) {
  if (!lista.length) return `<tbody><tr><td class="vazio-tabela">Nenhum pedido encontrado.</td></tr></tbody>`;
  return `
    <thead><tr><th>Pedido</th><th>Data</th><th>Cliente</th><th>Canal</th><th class="num">Total</th><th>Status</th></tr></thead>
    <tbody>${lista.map((p) => `
      <tr class="clicavel" data-pedido="${p.id}">
        <td><strong>${esc(p.codigo)}</strong></td>
        <td>${data(p.criado_em)}</td>
        <td>${esc(p.nome_cliente || "—")}<small>${esc(p.email || "")}</small></td>
        <td>${p.canal === "whatsapp" ? "WhatsApp" : "Site"}</td>
        <td class="num">${formatar(p.total)}</td>
        <td>${editavel
          ? `<select data-status="${p.id}">${Object.entries(STATUS).map(([v, t]) =>
              `<option value="${v}" ${v === p.status ? "selected" : ""}>${t}</option>`).join("")}</select>`
          : `<span class="status status-${esc(p.status)}">${STATUS[p.status] || esc(p.status)}</span>`}</td>
      </tr>`).join("")}
    </tbody>`;
}

function renderizarPedidos() {
  const termo = normalizar($("#buscaPedidos").value.trim());
  const status = $("#filtroStatus").value;
  const lista = pedidos.filter((p) =>
    (!status || p.status === status) &&
    (!clienteFiltro || p.cliente_id === clienteFiltro) &&
    (!termo || normalizar(`${p.codigo} ${p.nome_cliente} ${p.email}`).includes(termo))
  );
  $("#limparClientePedidos").hidden = !clienteFiltro;
  $("#tabelaPedidos").innerHTML = linhasPedidos(lista, true);
}

$("#buscaPedidos").addEventListener("input", renderizarPedidos);
$("#filtroStatus").addEventListener("change", renderizarPedidos);
$("#limparClientePedidos").addEventListener("click", () => { clienteFiltro = null; renderizarPedidos(); });

// Trocar status direto na tabela
$("#tabelaPedidos").addEventListener("change", async (e) => {
  const sel = e.target.closest("[data-status]");
  if (!sel) return;
  await mudarStatus(Number(sel.dataset.status), sel.value);
});

// Muda o status (e o que mais vier junto, como o rastreio). As datas de cada etapa o banco anota sozinho.
async function mudarStatus(id, status, extras = {}) {
  const { data: novo, error } = await sb.from("pedidos")
    .update({ status, ...extras }).eq("id", id).select("*, itens_pedido(*)").single();
  if (error) { toast("Não foi possível salvar."); await carregarTudo(); return null; }
  const i = pedidos.findIndex((x) => x.id === id);
  if (i >= 0) pedidos[i] = novo;
  renderizarResumo();
  renderizarPedidos();
  toast(`Pedido ${novo.codigo} → ${STATUS[novo.status]}`);
  return novo;
}

// Abrir detalhe ao clicar na linha (menos no seletor de status)
["#tabelaPedidos", "#tabelaUltimos"].forEach((sel) =>
  $(sel).addEventListener("click", (e) => {
    if (e.target.closest("select")) return;
    const linha = e.target.closest("[data-pedido]");
    if (linha) abrirDetalhe(Number(linha.dataset.pedido));
  })
);

function abrirDetalhe(id) {
  const p = pedidos.find((x) => x.id === id);
  if (!p) return;
  const end = p.endereco;
  const enderecoTexto = end
    ? `${esc(end.rua)}, ${esc(end.numero)}${end.complemento ? ` – ${esc(end.complemento)}` : ""}<br>${esc(end.bairro)} – ${esc(end.cidade)}/${esc(end.estado)}<br>CEP ${esc(end.cep)}`
    : "Não informado";
  const whats = linkWhats(p.telefone, `Olá, ${(p.nome_cliente || "").split(" ")[0]}! Aqui é da MAVÉLIR, sobre o seu pedido ${p.codigo}.`);

  const ICO = {
    copiar: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>`,
    relogio: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
    ok: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>`,
    alerta: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>`,
    email: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>`,
    fone: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>`,
    whats: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.5-4.3A8.5 8.5 0 1 1 20.5 11.6z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .8a5 5 0 0 1-2.7-2.7l.8-1-1-2z"/></svg>`,
  };
  const iconeStatus = p.status === "aguardando_pagamento" ? ICO.relogio : p.status === "cancelado" || p.status === "expirado" ? ICO.alerta : ICO.ok;
  const formaPag = p.forma_pagamento === "pix" ? "Pix" : p.forma_pagamento === "credit_card" ? "Cartão de crédito" : p.forma_pagamento === "debit_card" ? "Cartão de débito" : esc(p.forma_pagamento || "");
  const pagamento = p.pago_em
    ? `<span class="pag-ok">${ICO.ok} ${formaPag}${p.parcelas > 1 ? ` em ${p.parcelas}x` : ""}</span><small>${formatar(p.valor_pago ?? p.total)} em ${data(p.pago_em)}</small>`
    : p.canal === "whatsapp" ? `<span class="pag-pendente">${ICO.alerta} Combinar pelo WhatsApp</span>`
    : `<span class="pag-pendente">${ICO.alerta} Ainda não pago</span>`;
  const subtotal = p.itens_pedido.reduce((s, i) => s + i.preco_unitario * i.quantidade, 0);
  const podeCancelar = !["cancelado", "entregue", "expirado"].includes(p.status);

  $("#conteudoDetalhe").innerHTML = `
    <div class="detalhe-titulo">
      <h3>Pedido ${esc(p.codigo)}</h3>
      <button type="button" class="btn-copiar" data-copiar="${esc(p.codigo)}">${ICO.copiar}<span>Copiar</span></button>
    </div>
    <div class="detalhe-grade">
      <div><span class="rotulo">Status</span><span class="selo-status status-${esc(p.status)}">${iconeStatus}${STATUS[p.status] || esc(p.status)}</span></div>
      <div><span class="rotulo">Data</span>${new Date(p.criado_em).toLocaleDateString("pt-BR")} às ${new Date(p.criado_em).toLocaleTimeString("pt-BR")}</div>
      <div><span class="rotulo">Cliente</span><strong class="detalhe-nome">${esc(p.nome_cliente || "—")}</strong>
        ${p.email ? `<span class="detalhe-contato">${ICO.email}${esc(p.email)}</span>` : ""}
        ${p.telefone ? `<span class="detalhe-contato">${ICO.fone}${esc(p.telefone)}</span>` : ""}</div>
      <div><span class="rotulo">Entrega</span>${enderecoTexto}</div>
      <div><span class="rotulo">Pagamento</span>${pagamento}${p.pagamento_id ? `<small>ID Mercado Pago: ${esc(p.pagamento_id)}</small>` : ""}</div>
      <div><span class="rotulo">Canal</span>${p.canal === "whatsapp" ? "WhatsApp" : "Site (Mercado Pago)"}</div>
    </div>
    ${[["Pago", p.pago_em], ["Preparando", p.preparando_em], ["Enviado", p.enviado_em], ["Entregue", p.entregue_em], ["Cancelado", p.cancelado_em]].some(([, d]) => d) ? `
    <div class="etapas-admin">
      ${[["Pago", p.pago_em], ["Preparando", p.preparando_em], ["Enviado", p.enviado_em], ["Entregue", p.entregue_em], ["Cancelado", p.cancelado_em]]
        .filter(([, d]) => d).map(([n, d]) => `<span><b>${n}</b> ${new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>`).join("")}
    </div>` : ""}
    ${PAGOS.includes(p.status) ? `
    <form class="envio" id="formEnvio" data-id="${p.id}">
      <h4>Acompanhamento da entrega</h4>
      <div class="envio-linha">
        <input class="campo" name="codigo_rastreio" placeholder="Código de rastreio (ex.: AA123456789BR)" value="${esc(p.codigo_rastreio || "")}">
        <input class="campo" name="link_rastreio" placeholder="Link de rastreio (opcional)" value="${esc(p.link_rastreio || "")}">
      </div>
      <div class="envio-botoes">
        ${p.status === "pago" ? `<button class="btn btn-contorno-escuro" type="button" data-proximo="preparando">Marcar como preparando</button>` : ""}
        ${["pago", "preparando"].includes(p.status) ? `<button class="btn btn-escuro" type="submit" data-proximo="enviado">Salvar e marcar como enviado</button>` : ""}
        ${p.status === "enviado" ? `<button class="btn btn-contorno-escuro" type="submit" data-proximo="enviado">Salvar rastreio</button><button class="btn btn-escuro" type="button" data-proximo="entregue">Marcar como entregue</button>` : ""}
      </div>
    </form>` : ""}
    <div class="itens-pedido">
      <div class="itens-cabeca"><span>Item</span><span>Qtd</span><span>Total</span></div>
      ${p.itens_pedido.map((i) => {
        const prod = produtos.find((x) => x.id === i.produto_id);
        const foto = prod && (prod.imagens || [])[0];
        const sku = internos[i.produto_id] && internos[i.produto_id].sku;
        const det = [
          sku ? `SKU: ${esc(sku)}${i.tamanho && i.tamanho !== "Único" ? "-" + esc(i.tamanho) : ""}` : "",
          i.tamanho ? `Tamanho: ${esc(i.tamanho)}` : "",
          i.cor ? `Cor: ${esc(i.cor)}` : "",
        ].filter(Boolean).join(" · ");
        return `<div class="item-linha">
          <div class="item-produto">
            <span class="item-foto" style="background:${esc((prod && prod.tom) || "#e9dfd2")}">${foto ? `<img src="${esc(foto)}" alt="" loading="lazy">` : ""}</span>
            <span><b>${esc(i.nome)}</b>${det ? `<small>${det}</small>` : ""}</span>
          </div>
          <span class="item-qtd">${i.quantidade}x</span>
          <span class="item-total">${formatar(i.preco_unitario * i.quantidade)}</span>
        </div>`;
      }).join("")}
      ${Number(p.desconto) > 0 || Number(p.frete) > 0 || Number(p.desconto_pix) > 0 ? `<div class="item-extra"><span>Subtotal</span><span>${formatar(subtotal)}</span></div>` : ""}
      ${Number(p.desconto) > 0 ? `<div class="item-extra"><span>Cupom ${esc(p.cupom || "")}</span><span>− ${formatar(p.desconto)}</span></div>` : ""}
      ${Number(p.desconto_pix) > 0 ? `<div class="item-extra"><span>Desconto no Pix</span><span>− ${formatar(p.desconto_pix)}</span></div>` : ""}
      ${Number(p.frete) > 0 ? `<div class="item-extra"><span>Frete</span><span>${formatar(p.frete)}</span></div>` : ""}
      ${p.envio ? `<div class="item-extra"><span>Envio escolhido</span><span>${esc([p.envio.transportadora, p.envio.servico].filter(Boolean).join(" "))} · via ${esc(p.envio.plataforma)} · até ${Number(p.envio.prazo) || "?"} dias úteis · cotado ${formatar(p.envio.preco)}</span></div>`
        : p.entrega && p.entrega !== "padrao" ? `<div class="item-extra"><span>Entrega</span><span>${p.entrega === "motoboy" ? "Motoboy na cidade" : "Retirada na loja"}</span></div>` : ""}
      <div class="item-soma"><strong>Total do pedido</strong><strong>${formatar(p.total)}</strong></div>
    </div>
    <div class="detalhe-acoes">
      ${whats ? `<a class="btn btn-escuro btn-whats" href="${whats}" target="_blank" rel="noopener">${ICO.whats}Falar no WhatsApp</a>` : ""}
      ${p.recibo_url ? `<a class="btn-link" href="${esc(p.recibo_url)}" target="_blank" rel="noopener">Ver recibo</a>` : ""}
      ${podeCancelar ? `<button class="btn-cancelar" type="button" data-cancelar-pedido="${p.id}">Cancelar pedido</button>` : ""}
    </div>
    <button class="excluir-discreto" type="button" data-excluir-pedido="${p.id}">Excluir pedido de vez</button>`;
  $("#modalDetalhe").classList.add("visivel");
  $("#fundoEscuro").classList.add("visivel");
}

// Botões de envio dentro do detalhe
async function acaoEnvio(e, proximo) {
  const f = $("#formEnvio");
  if (!f) return;
  e.preventDefault();
  const id = Number(f.dataset.id);
  const extras = {
    codigo_rastreio: f.codigo_rastreio.value.trim().toUpperCase() || null,
    link_rastreio: f.link_rastreio.value.trim() || null,
  };
  if (extras.link_rastreio && !/^https?:\/\//i.test(extras.link_rastreio)) {
    return toast("O link de rastreio precisa começar com https://");
  }
  const novo = await mudarStatus(id, proximo, extras);
  if (novo) abrirDetalhe(id);
}
$("#conteudoDetalhe").addEventListener("submit", (e) => acaoEnvio(e, e.submitter?.dataset.proximo || "enviado"));
$("#conteudoDetalhe").addEventListener("click", (e) => {
  const b = e.target.closest("button[type=button][data-proximo]");
  if (b) acaoEnvio(e, b.dataset.proximo);
});

// Copiar o código e cancelar o pedido (dentro do detalhe)
$("#conteudoDetalhe").addEventListener("click", async (e) => {
  const copiar = e.target.closest("[data-copiar]");
  if (copiar) {
    try { await navigator.clipboard.writeText(copiar.dataset.copiar); } catch { return toast("Não foi possível copiar."); }
    copiar.querySelector("span").textContent = "Copiado!";
    copiar.classList.add("copiado");
    setTimeout(() => { copiar.querySelector("span").textContent = "Copiar"; copiar.classList.remove("copiado"); }, 1600);
    return;
  }
  const cancelar = e.target.closest("[data-cancelar-pedido]");
  if (cancelar) {
    const id = Number(cancelar.dataset.cancelarPedido);
    const p = pedidos.find((x) => x.id === id);
    if (!p) return;
    const aviso = PAGOS.includes(p.status)
      ? "\n\nAtenção: este pedido já foi PAGO. Cancelar aqui não devolve o dinheiro; faça o reembolso no Mercado Pago."
      : "";
    if (!confirm(`Cancelar o pedido ${p.codigo}?${aviso}`)) return;
    cancelar.disabled = true;
    const novo = await mudarStatus(id, "cancelado");
    if (novo) abrirDetalhe(id); else cancelar.disabled = false;
  }
});

function fecharDetalhe() {
  $("#modalDetalhe").classList.remove("visivel");
  $("#fundoEscuro").classList.remove("visivel");
}
$("#fecharDetalhe").addEventListener("click", fecharDetalhe);
$("#fundoEscuro").addEventListener("click", fecharDetalhe);
document.addEventListener("keydown", (e) => e.key === "Escape" && fecharDetalhe());

// Excluir pedido (pelo botão dentro do detalhe). Os itens são apagados junto.
$("#conteudoDetalhe").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-excluir-pedido]");
  if (!btn) return;
  const id = Number(btn.dataset.excluirPedido);
  const p = pedidos.find((x) => x.id === id);
  if (!p) return;
  const aviso = PAGOS.includes(p.status)
    ? `\n\nAtenção: este pedido já foi PAGO. Excluir aqui não devolve o dinheiro da cliente nem cancela no Mercado Pago.`
    : "";
  if (!confirm(`Excluir o pedido ${p.codigo} de ${p.nome_cliente || "cliente"}?${aviso}\n\nIsso não pode ser desfeito.`)) return;
  btn.disabled = true;
  const { data: apagados, error } = await sb.from("pedidos").delete().eq("id", id).select("id");
  if (error || !apagados?.length) {
    btn.disabled = false;
    toast("Não foi possível excluir o pedido.");
    return;
  }
  pedidos = pedidos.filter((x) => x.id !== id);
  fecharDetalhe();
  renderizarResumo();
  renderizarPedidos();
  toast(`Pedido ${p.codigo} excluído.`);
});

/* ---------- Clientes ---------- */
function clientesFiltradas() {
  const termo = normalizar($("#buscaClientes").value.trim());
  const filtro = $("#filtroClientes").value;
  const hoje = new Date();
  const limite = new Date(Date.now() - 60 * 24 * 3600 * 1000);

  return clientes.filter((c) => {
    if (termo && !normalizar(`${c.nome} ${c.email} ${c.telefone} ${c.cidade}`).includes(termo)) return false;
    if (filtro === "promocoes") return c.aceita_promocoes;
    if (filtro === "sumidas") return c.compras > 0 && new Date(c.ultima_compra) < limite;
    if (filtro === "nunca") return !c.compras;
    if (filtro === "vip") return c.compras >= 3;
    if (filtro === "aniversario") return c.data_nascimento && Number(c.data_nascimento.slice(5, 7)) === hoje.getMonth() + 1;
    return true;
  });
}

function renderizarClientes() {
  const lista = clientesFiltradas();
  $("#contagemClientes").textContent = `${lista.length} ${lista.length === 1 ? "cliente" : "clientes"}`;
  if (!lista.length) {
    $("#tabelaClientes").innerHTML = `<tbody><tr><td class="vazio-tabela">Nenhuma cliente encontrada.</td></tr></tbody>`;
    return;
  }
  $("#tabelaClientes").innerHTML = `
    <thead><tr><th>Cliente</th><th>Contato</th><th>Cidade</th><th class="num">Compras</th><th class="num">Total gasto</th><th>Última compra</th><th>Promoções</th></tr></thead>
    <tbody>${lista.map((c) => {
      const whats = linkWhats(c.telefone);
      return `
      <tr class="clicavel" data-cliente="${c.id}">
        <td><strong>${esc(c.nome || "—")}</strong><small>desde ${data(c.criado_em)}</small></td>
        <td>${esc(c.email || "")}<small>${whats ? `<a href="${whats}" target="_blank" rel="noopener">${esc(c.telefone)}</a>` : esc(c.telefone || "")}</small></td>
        <td>${esc(c.cidade ? `${c.cidade}/${c.estado || ""}` : "—")}</td>
        <td class="num">${c.compras}</td>
        <td class="num">${formatar(c.total_gasto)}</td>
        <td>${data(c.ultima_compra)}</td>
        <td>${c.aceita_promocoes ? `<span class="selo-sim">Sim</span>` : "Não"}</td>
      </tr>`;
    }).join("")}</tbody>`;
}

$("#buscaClientes").addEventListener("input", renderizarClientes);
$("#filtroClientes").addEventListener("change", renderizarClientes);

// Clicar na cliente mostra os pedidos dela
$("#tabelaClientes").addEventListener("click", (e) => {
  if (e.target.closest("a")) return;
  const linha = e.target.closest("[data-cliente]");
  if (!linha) return;
  clienteFiltro = linha.dataset.cliente;
  $("#buscaPedidos").value = "";
  $("#filtroStatus").value = "";
  renderizarPedidos();
  irPara("pedidos");
});

// Planilha para campanhas
$("#exportarClientes").addEventListener("click", () => {
  const lista = clientesFiltradas();
  const cab = ["Nome", "E-mail", "Telefone", "Cidade", "UF", "Nascimento", "Aceita promoções", "Compras", "Total gasto", "Última compra", "Cliente desde"];
  const linhas = lista.map((c) => [
    c.nome, c.email, c.telefone, c.cidade, c.estado, c.data_nascimento ? data(c.data_nascimento + "T12:00") : "",
    c.aceita_promocoes ? "Sim" : "Não", c.compras, Number(c.total_gasto).toFixed(2).replace(".", ","),
    data(c.ultima_compra), data(c.criado_em),
  ]);
  const csv = [cab, ...linhas]
    .map((l) => l.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";"))
    .join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `clientes-mavelir-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
});

/* ---------- Produtos (cadastro completo; o site lê daqui) ---------- */
// Categorias: vêm da aba Categorias (loja_config). Começa com a lista original e troca quando a configuração chega.
let CATEGORIAS = LojaConfig.categorias(LojaConfig.PADRAO);
const nomeCategoria = (v) => (CATEGORIAS.find((c) => c.v === v) || {}).n || v;
// Categoria parecida (para NCM, material e etiqueta): as criadas no painel apontam para uma das originais
const baseCategoria = (v) => (CATEGORIAS.find((c) => c.v === v) || {}).base || v;
const prefixoSku = (v) => (CATEGORIAS.find((c) => c.v === v) || {}).prefixo || PREFIXO_SKU[baseCategoria(v)] || "PRD";

/* --- Dados internos (Bling): SKU, peso, embalagem, NCM ---
   Ficam na tabela produtos_internos, que só o admin consegue ler. */
let internos = {};          // produto_id -> linha de produtos_internos
let ncmManual = false;      // a pessoa digitou o NCM à mão: não sobrescrever com sugestão
const PREFIXO_SKU = { vestidos: "VES", blusas: "BLU", "calcas-saias": "CAL", conjuntos: "CON", bolsas: "BOL", bijuterias: "BIJ", complementos: "ACE" };
const MATERIAIS = {
  roupas: [["algodao", "Algodão"], ["sintetico", "Sintético (poliéster, poliamida/nylon, elastano)"], ["artificial", "Artificial (viscose, modal, liocel/tencel, acetato)"], ["seda", "Seda"], ["la", "Lã"], ["outro", "Outro (linho e outros)"]],
  bolsas: [["couro", "Couro natural ou reconstituído"], ["plastico", "Couro sintético / plástico (PU, PVC)"], ["textil", "Tecido (lona, palha têxtil, crochê)"], ["outro", "Outro (palha natural, madeira…)"]],
  bijuterias: [["metal", "Metal comum (banho, folheado por galvanoplastia)"], ["metal-pv", "Metal comum folheado/chapeado de ouro ou prata (laminado)"], ["outro", "Outro (resina, pérola sintética, tecido)"]],
};
const n8 = (c) => c.replace(/\D/g, "");
const fmtNcm = (c) => (c && c.length === 8 ? `${c.slice(0, 4)}.${c.slice(4, 6)}.${c.slice(6)}` : c || "");

// Tipo de peça dentro da categoria (pelo nome do produto)
function tipoPeca(categoria, nome) {
  const t = (nome || "").toLowerCase();
  categoria = baseCategoria(categoria);
  if (categoria === "vestidos") return "vestido";
  if (categoria === "calcas-saias") return /saia/.test(t) ? "saia" : /short|bermuda/.test(t) ? "short" : "calca";
  if (categoria === "conjuntos") return /alfaiataria|tailleur|terninho|blazer/.test(t) ? "tailleur" : "conjunto";
  if (categoria === "blusas") return /\bbody\b/.test(t) ? "body" : /camiseta|t-shirt|tshirt|regata|baby ?look/.test(t) ? "camiseta" : "blusa";
  if (categoria === "complementos") return /[óo]culos/.test(t) ? "oculos" : /cinto/.test(t) ? "cinto" : /len[çc]o|echarpe|pa[sş]hmina|xale/.test(t) ? "lenco" : "complemento";
  return categoria;
}

// [ncm, descrição, tecido, materiais]  (tecido: "malha" | "plano" | "" ; materiais: lista ou [] = qualquer)
const NCM = {
  vestido: [
    ["62044400", "Vestido de tecido plano, de fibras artificiais (viscose, modal)", "plano", ["artificial"]],
    ["62044300", "Vestido de tecido plano, de fibras sintéticas (poliéster)", "plano", ["sintetico"]],
    ["62044200", "Vestido de tecido plano, de algodão", "plano", ["algodao"]],
    ["62044100", "Vestido de tecido plano, de lã", "plano", ["la"]],
    ["62044900", "Vestido de tecido plano, de outras matérias (seda, linho)", "plano", ["seda", "outro"]],
    ["61044400", "Vestido de malha, de fibras artificiais (viscose, modal)", "malha", ["artificial"]],
    ["61044300", "Vestido de malha, de fibras sintéticas", "malha", ["sintetico"]],
    ["61044200", "Vestido de malha, de algodão", "malha", ["algodao"]],
    ["61044100", "Vestido de malha, de lã", "malha", ["la"]],
    ["61044900", "Vestido de malha, de outras matérias", "malha", ["seda", "outro"]],
  ],
  conjunto: [
    ["62042900", "Conjunto de tecido plano, de outras matérias (viscose, linho, seda)", "plano", ["artificial", "seda", "outro"]],
    ["62042300", "Conjunto de tecido plano, de fibras sintéticas", "plano", ["sintetico"]],
    ["62042200", "Conjunto de tecido plano, de algodão", "plano", ["algodao"]],
    ["62042100", "Conjunto de tecido plano, de lã", "plano", ["la"]],
    ["61042900", "Conjunto de malha, de outras matérias (viscose, lã)", "malha", ["artificial", "seda", "la", "outro"]],
    ["61042300", "Conjunto de malha, de fibras sintéticas", "malha", ["sintetico"]],
    ["61042200", "Conjunto de malha, de algodão", "malha", ["algodao"]],
    ["62041300", "Tailleur/terninho (blazer + calça ou saia do mesmo tecido), sintético", "plano", []],
    ["62041900", "Tailleur/terninho, de outras matérias (viscose, linho)", "plano", []],
  ],
  tailleur: [
    ["62041300", "Tailleur/terninho de tecido plano, de fibras sintéticas", "plano", ["sintetico"]],
    ["62041200", "Tailleur/terninho de tecido plano, de algodão", "plano", ["algodao"]],
    ["62041100", "Tailleur/terninho de tecido plano, de lã", "plano", ["la"]],
    ["62041900", "Tailleur/terninho de tecido plano, de outras matérias (viscose, linho)", "plano", ["artificial", "seda", "outro"]],
    ["61041300", "Tailleur/terninho de malha, de fibras sintéticas", "malha", ["sintetico"]],
    ["61041900", "Tailleur/terninho de malha, de outras matérias", "malha", ["algodao", "artificial", "seda", "la", "outro"]],
    ["62042900", "Conjunto de tecido plano (se não for tailleur), outras matérias", "plano", []],
  ],
  blusa: [
    ["62064000", "Blusa/camisa de tecido plano, de fibras sintéticas ou artificiais", "plano", ["sintetico", "artificial"]],
    ["62063000", "Blusa/camisa de tecido plano, de algodão", "plano", ["algodao"]],
    ["62061000", "Blusa/camisa de tecido plano, de seda", "plano", ["seda"]],
    ["62062000", "Blusa/camisa de tecido plano, de lã", "plano", ["la"]],
    ["62069000", "Blusa/camisa de tecido plano, de outras matérias (linho)", "plano", ["outro"]],
    ["61062000", "Blusa de malha, de fibras sintéticas ou artificiais", "malha", ["sintetico", "artificial"]],
    ["61061000", "Blusa de malha, de algodão", "malha", ["algodao"]],
    ["61069000", "Blusa de malha, de outras matérias", "malha", ["seda", "la", "outro"]],
    ["61091000", "Camiseta/regata de malha, de algodão", "malha", []],
    ["61143000", "Body de malha, de fibras sintéticas ou artificiais", "malha", []],
  ],
  body: [
    ["61143000", "Body de malha, de fibras sintéticas ou artificiais", "malha", ["sintetico", "artificial"]],
    ["61142000", "Body de malha, de algodão", "malha", ["algodao"]],
    ["61149000", "Body de malha, de outras matérias", "malha", ["seda", "la", "outro"]],
    ["62114300", "Body de tecido plano, de fibras sintéticas ou artificiais", "plano", ["sintetico", "artificial"]],
    ["62114200", "Body de tecido plano, de algodão", "plano", ["algodao"]],
    ["62114900", "Body de tecido plano, de outras matérias", "plano", ["seda", "la", "outro"]],
  ],
  camiseta: [
    ["61091000", "Camiseta/regata de malha, de algodão", "malha", ["algodao"]],
    ["61099000", "Camiseta/regata de malha, de outras matérias (viscose, poliéster)", "malha", ["sintetico", "artificial", "seda", "la", "outro"]],
    ["62064000", "Blusa de tecido plano, de fibras sintéticas ou artificiais", "plano", []],
  ],
  calca: [
    ["62046300", "Calça de tecido plano, de fibras sintéticas", "plano", ["sintetico"]],
    ["62046200", "Calça de tecido plano, de algodão (inclui jeans)", "plano", ["algodao"]],
    ["62046100", "Calça de tecido plano, de lã", "plano", ["la"]],
    ["62046900", "Calça de tecido plano, de outras matérias (viscose, linho)", "plano", ["artificial", "seda", "outro"]],
    ["61046300", "Calça de malha, de fibras sintéticas", "malha", ["sintetico"]],
    ["61046200", "Calça de malha, de algodão", "malha", ["algodao"]],
    ["61046900", "Calça de malha, de outras matérias (viscose)", "malha", ["artificial", "seda", "la", "outro"]],
  ],
  short: [
    ["62046300", "Short/bermuda de tecido plano, de fibras sintéticas", "plano", ["sintetico"]],
    ["62046200", "Short/bermuda de tecido plano, de algodão", "plano", ["algodao"]],
    ["62046900", "Short/bermuda de tecido plano, de outras matérias", "plano", ["artificial", "seda", "la", "outro"]],
    ["61046300", "Short/bermuda de malha, de fibras sintéticas", "malha", ["sintetico"]],
    ["61046200", "Short/bermuda de malha, de algodão", "malha", ["algodao"]],
    ["61046900", "Short/bermuda de malha, de outras matérias", "malha", ["artificial", "seda", "la", "outro"]],
  ],
  saia: [
    ["62045300", "Saia de tecido plano, de fibras sintéticas (inclui plissada de poliéster)", "plano", ["sintetico"]],
    ["62045200", "Saia de tecido plano, de algodão", "plano", ["algodao"]],
    ["62045100", "Saia de tecido plano, de lã", "plano", ["la"]],
    ["62045900", "Saia de tecido plano, de outras matérias (viscose, linho, seda)", "plano", ["artificial", "seda", "outro"]],
    ["61045300", "Saia de malha, de fibras sintéticas", "malha", ["sintetico"]],
    ["61045200", "Saia de malha, de algodão", "malha", ["algodao"]],
    ["61045900", "Saia de malha, de outras matérias", "malha", ["artificial", "seda", "la", "outro"]],
  ],
  bolsas: [
    ["42022100", "Bolsa com exterior de couro natural ou reconstituído", "", ["couro"]],
    ["42022210", "Bolsa com exterior de plástico (couro sintético, PU, PVC)", "", ["plastico"]],
    ["42022220", "Bolsa com exterior de matérias têxteis", "", ["textil"]],
    ["42022900", "Bolsa de outras matérias", "", ["outro"]],
  ],
  bijuterias: [
    ["71171900", "Bijuteria de metal comum (com ou sem banho/folheado)", "", ["metal"]],
    ["71132000", "Joalheria de metal comum folheado ou chapeado de metal precioso", "", ["metal-pv"]],
    ["71179000", "Bijuteria de outras matérias (resina, plástico, tecido)", "", ["outro"]],
  ],
  oculos: [["90041000", "Óculos de sol", "", []]],
  cinto: [
    ["42033000", "Cinto de couro natural ou reconstituído", "", []],
    ["39262000", "Cinto de plástico (couro sintético)", "", []],
    ["62171000", "Cinto de tecido (acessório de vestuário)", "", []],
  ],
  lenco: [
    ["62141000", "Lenço/echarpe de seda", "", []],
    ["62143000", "Lenço/echarpe de fibras sintéticas", "", []],
    ["62144000", "Lenço/echarpe de fibras artificiais (viscose)", "", []],
    ["62149000", "Lenço/echarpe de outras matérias (algodão, linho)", "", []],
    ["61171000", "Xale/lenço de malha", "", []],
  ],
  complemento: [
    ["90041000", "Óculos de sol", "", []],
    ["42033000", "Cinto de couro", "", []],
    ["62149000", "Lenço/echarpe de tecido", "", []],
    ["65050090", "Chapéu/boné (de malha ou tecido)", "", []],
  ],
};

function grupoMaterial(categoria) {
  categoria = baseCategoria(categoria);
  if (categoria === "bolsas") return "bolsas";
  if (categoria === "bijuterias") return "bijuterias";
  if (categoria === "complementos") return null;
  return "roupas";
}

function atualizarNcm({ forcar = false } = {}) {
  const f = $("#formProduto");
  if (!f || f.hidden) return;
  const cat = $("#campoCategoria").value, nome = f.nome.value;
  const tipo = tipoPeca(cat, nome);
  const grupo = grupoMaterial(cat);
  // Materiais conforme a categoria
  const selMat = $("#intMaterial"), atualMat = selMat.value;
  const mats = grupo ? MATERIAIS[grupo] : [];
  selMat.innerHTML = `<option value="">Escolha…</option>` + mats.map(([v, n]) => `<option value="${v}">${n}</option>`).join("");
  selMat.value = mats.some(([v]) => v === atualMat) ? atualMat : "";
  const roupa = grupo === "roupas";
  $("#intTecido").closest("label").hidden = !roupa;
  selMat.closest("label").hidden = !grupo;
  $("#intComposicao").closest("label").hidden = !roupa;

  const tecido = roupa ? $("#intTecido").value : "";
  const material = selMat.value;
  const lista = NCM[tipo] || [];
  // Melhor opção: bate tecido e material; senão, só o tecido; senão, a primeira
  const pontos = (o) => (o[2] && tecido ? (o[2] === tecido ? 2 : -5) : 0) + (o[3].length && material ? (o[3].includes(material) ? 3 : -1) : 0);
  const ordenada = [...lista].sort((a, b) => pontos(b) - pontos(a));
  const melhor = ordenada[0];
  const sel = $("#intOpcoesNcm");
  sel.innerHTML = `<option value="">— escolha uma opção —</option>` + ordenada.map((o) =>
    `<option value="${o[0]}">${fmtNcm(o[0])} · ${o[1]}${o === melhor && (tecido || material || !roupa) ? "  ← sugerido" : ""}</option>`).join("");
  const atual = n8($("#intNcm").value);
  if (melhor && (!ncmManual || forcar) && (tecido || material || !roupa || !atual)) {
    $("#intNcm").value = fmtNcm(melhor[0]);
  }
  sel.value = lista.some((o) => o[0] === n8($("#intNcm").value)) ? n8($("#intNcm").value) : "";
  atualizarSkuVariacoes();
}

function skuSugerido() {
  const f = $("#formProduto");
  const id = Number(f.id.value);
  const pre = prefixoSku($("#campoCategoria").value);
  return id ? `${pre}-${String(id).padStart(4, "0")}` : "";
}
function atualizarSkuVariacoes() {
  const sku = $("#intSku").value.trim() || skuSugerido();
  const tams = [...$$("#listaTamanhos [data-t='tamanho']")].map((i) => i.value.trim()).filter(Boolean);
  $("#skuVariacoes").textContent = sku && tams.length > 1
    ? `Códigos das variações no Bling: ${tams.map((t) => `${sku}-${t}`).join(", ")}`
    : "";
  $("#ajudaSku").textContent = $("#intSku").value.trim() ? "" : skuSugerido() ? `Se deixar vazio, fica ${skuSugerido()}.` : "Se deixar vazio, é gerado ao salvar.";
}

function preencherInternos(p) {
  const d = (p && internos[p.id]) || {};
  $("#intSku").value = d.sku || "";
  $("#intPeso").value = d.peso_g ?? "";
  $("#intCusto").value = d.custo != null ? String(d.custo).replace(".", ",") : "";
  $("#intAltura").value = d.altura_cm ?? "";
  $("#intLargura").value = d.largura_cm ?? "";
  $("#intComprimento").value = d.comprimento_cm ?? "";
  $("#intTecido").value = d.tecido || "";
  $("#intComposicao").value = d.composicao || "";
  $("#intNcm").value = fmtNcm(d.ncm || "");
  $("#intOrigem").value = String(d.origem ?? 0);
  $("#intGtin").value = d.gtin || "";
  $("#intObs").value = d.observacoes || "";
  ncmManual = !!d.ncm;
  atualizarNcm();
  $("#intMaterial").value = d.material || "";
  atualizarNcm();
}

function coletarInternos(produtoId) {
  const num = (v) => (v === "" || v == null ? null : Number(String(v).replace(",", ".")));
  const ncm = n8($("#intNcm").value);
  return {
    produto_id: produtoId,
    sku: $("#intSku").value.trim() || null,
    ncm: ncm || null,
    tecido: $("#intTecido").value || null,
    material: $("#intMaterial").value || null,
    composicao: $("#intComposicao").value.trim() || null,
    peso_g: num($("#intPeso").value) != null ? Math.round(num($("#intPeso").value)) : null,
    altura_cm: num($("#intAltura").value),
    largura_cm: num($("#intLargura").value),
    comprimento_cm: num($("#intComprimento").value),
    gtin: $("#intGtin").value.replace(/\D/g, "") || null,
    origem: Number($("#intOrigem").value) || 0,
    custo: num($("#intCusto").value),
    observacoes: $("#intObs").value.trim() || null,
    atualizado_em: new Date().toISOString(),
  };
}

function validarInternos() {
  const ncm = n8($("#intNcm").value);
  if (ncm && ncm.length !== 8) return "O NCM precisa ter 8 números (ex.: 6204.44.00).";
  const gtin = $("#intGtin").value.replace(/\D/g, "");
  if (gtin && ![8, 12, 13, 14].includes(gtin.length)) return "O GTIN/EAN precisa ter 8, 12, 13 ou 14 números.";
  return null;
}

async function salvarInternos(produto) {
  const dados = coletarInternos(produto.id);
  if (!dados.sku) dados.sku = `${prefixoSku(produto.categoria)}-${String(produto.id).padStart(4, "0")}`;
  const { data, error } = await sb.from("produtos_internos").upsert(dados, { onConflict: "produto_id" }).select().single();
  if (error) {
    console.error(error);
    toast(error.code === "23505" ? `O SKU "${dados.sku}" já é usado em outro produto. Troque e salve de novo.` : "Produto salvo, mas os dados internos não foram salvos: " + error.message);
    return false;
  }
  internos[produto.id] = data;
  return true;
}

$("#intNcm").addEventListener("input", () => { ncmManual = true; const v = n8($("#intNcm").value); $("#intOpcoesNcm").value = [...$("#intOpcoesNcm").options].some((o) => o.value === v) ? v : ""; });
$("#intNcm").addEventListener("blur", () => { const v = n8($("#intNcm").value); if (v.length === 8) $("#intNcm").value = fmtNcm(v); });
$("#intOpcoesNcm").addEventListener("change", (e) => { if (e.target.value) { $("#intNcm").value = fmtNcm(e.target.value); ncmManual = true; } });
["#intTecido", "#intMaterial"].forEach((s) => $(s).addEventListener("change", () => { ncmManual = false; atualizarNcm(); }));
$("#campoCategoria").addEventListener("change", () => atualizarNcm());
$("#formProduto").nome.addEventListener("change", () => atualizarNcm());
$("#intSku").addEventListener("input", atualizarSkuVariacoes);
$("#listaTamanhos").addEventListener("input", atualizarSkuVariacoes);
$("#gerarSku").addEventListener("click", () => {
  $("#intSku").value = skuSugerido() || `${prefixoSku($("#campoCategoria").value)}-${Date.now().toString().slice(-5)}`;
  atualizarSkuVariacoes();
});
let produtos = [];
let fotosForm = [];        // URLs das fotos do produto em edição, na ordem
let fotosRemovidas = [];   // apagadas do armazenamento depois de salvar

// Preenche os seletores de categoria (de novo sempre que a lista muda na aba Categorias)
function preencherCategorias() {
  const opcoes = () => ["roupas", "acessorios"].map((g) =>
    `<optgroup label="${g === "roupas" ? "Roupas" : "Acessórios"}">${CATEGORIAS.filter((c) => c.g === g)
      .map((c) => `<option value="${c.v}">${esc(c.n)}</option>`).join("")}</optgroup>`).join("");
  const campo = $("#campoCategoria"), filtro = $("#filtroCategoria");
  const atual = campo.value, atualFiltro = filtro.value;
  campo.innerHTML = opcoes() + `<option value="__nova">＋ Nova categoria…</option>`;
  if (atual && CATEGORIAS.some((c) => c.v === atual)) campo.value = atual;
  campo.dataset.anterior = campo.value;
  filtro.innerHTML = `<option value="">Todas as categorias</option>` + opcoes();
  filtro.value = atualFiltro;
}
preencherCategorias();
LojaConfig.pronto.then(() => { CATEGORIAS = LojaConfig.categorias(); preencherCategorias(); if (typeof renderizarProdutos === "function" && produtos.length) renderizarProdutos(); });

async function carregarProdutos() {
  const { data, error } = await sb.from("produtos").select("*").order("ordem").order("id", { ascending: false });
  if (error) { console.error(error); toast("Erro ao carregar os produtos."); return; }
  produtos = data || [];
  const { data: ints } = await sb.from("produtos_internos").select("*");
  internos = Object.fromEntries((ints || []).map((x) => [x.produto_id, x]));
  renderizarProdutos();
}

function estoqueHTML(p) {
  const tams = p.tamanhos || [];
  if (!tams.length) return `<span class="diferente">Sem tamanhos</span>`;
  return `<div class="chips-estoque">${tams.map((t) => {
    const q = Number((p.estoque || {})[t] ?? 0);
    return `<span class="chip-estoque ${q <= 0 ? "zero" : q <= 2 ? "pouco" : ""}" title="${q} em estoque">${esc(t)} <b>${q}</b></span>`;
  }).join("")}</div>`;
}

function renderizarProdutos() {
  const termo = normalizar($("#buscaProdutos").value.trim());
  const cat = $("#filtroCategoria").value;
  const lista = produtos.filter((p) =>
    (!cat || p.categoria === cat) && (!termo || normalizar(`${p.nome} ${p.id}`).includes(termo)));
  if (!lista.length) {
    $("#tabelaProdutos").innerHTML = `<tbody><tr><td class="vazio-tabela">${produtos.length ? "Nenhum produto encontrado." : "Nenhum produto cadastrado ainda. Clique em “+ Novo produto”."}</td></tr></tbody>`;
    return;
  }
  $("#tabelaProdutos").innerHTML = `
    <thead><tr><th>Foto</th><th>Produto</th><th class="num">Preço</th><th>Estoque por tamanho</th><th>Situação</th><th></th></tr></thead>
    <tbody>${lista.map((p) => {
      const capa = (p.imagens || [])[0];
      return `<tr>
        <td><div class="foto-tabela" style="background:${esc(p.tom || "#d7b99f")}">${capa ? `<img src="${esc(capa)}" alt="" loading="lazy">` : ""}</div></td>
        <td><strong>${esc(p.nome)}</strong><small>${esc(nomeCategoria(p.categoria))} · nº ${p.id}${internos[p.id] && internos[p.id].sku ? ` · ${esc(internos[p.id].sku)}` : ""}${internos[p.id] && internos[p.id].ncm ? "" : " · <span class=\"falta-ncm\">sem NCM</span>"}${p.novo ? " · Novo" : ""}${(p.cores || []).length ? ` · ${p.cores.length} cor${p.cores.length > 1 ? "es" : ""}` : ""}</small></td>
        <td class="num">${p.preco_antigo ? `<small class="riscado">${formatar(p.preco_antigo)}</small>` : ""}${formatar(p.preco)}</td>
        <td>${estoqueHTML(p)}</td>
        <td>${p.ativo ? `<span class="selo-sim">No site</span>` : `<span class="diferente">Pausado</span>`}</td>
        <td><div class="acoes-tabela">
          <button type="button" data-prod-editar="${p.id}">Editar</button>
          <button type="button" data-prod-pausar="${p.id}">${p.ativo ? "Pausar" : "Reativar"}</button>
          <button type="button" data-prod-apagar="${p.id}">Excluir</button>
        </div></td>
      </tr>`;
    }).join("")}</tbody>`;
}
$("#buscaProdutos").addEventListener("input", renderizarProdutos);
$("#filtroCategoria").addEventListener("change", renderizarProdutos);

/* --- Linhas de tamanho e cor --- */
function linhaTamanho(t = "", q = 0) {
  const div = document.createElement("div");
  div.className = "linha-item";
  div.innerHTML = `
    <input class="campo" data-t="tamanho" maxlength="12" placeholder="Tamanho (ex.: M)" value="${esc(t)}">
    <input class="campo campo-qtd" data-t="qtd" type="number" min="0" step="1" value="${Number(q) || 0}" aria-label="Quantidade em estoque">
    <span class="rotulo-qtd">em estoque</span>
    <button type="button" class="remover-linha" aria-label="Remover">×</button>`;
  $("#listaTamanhos").appendChild(div);
}
function linhaCor(nome = "", hex = "#641f35") {
  const div = document.createElement("div");
  div.className = "linha-item";
  div.innerHTML = `
    <input type="color" class="campo-cor" data-t="hex" value="${esc(hex)}" aria-label="Cor">
    <input class="campo" data-t="nome" maxlength="30" placeholder="Nome da cor (ex.: Vinho)" value="${esc(nome)}">
    <button type="button" class="remover-linha" aria-label="Remover">×</button>`;
  $("#listaCores").appendChild(div);
}
$("#addTamanho").addEventListener("click", () => linhaTamanho());
$("#addCor").addEventListener("click", () => linhaCor());
$("#formProduto").addEventListener("click", (e) => {
  const rem = e.target.closest(".remover-linha");
  if (rem) rem.closest(".linha-item").remove();
  const atalho = e.target.closest(".btn-atalho");
  if (atalho) {
    const atuais = {};
    $$("#listaTamanhos .linha-item").forEach((l) => {
      atuais[l.querySelector('[data-t="tamanho"]').value.trim()] = l.querySelector('[data-t="qtd"]').value;
    });
    $("#listaTamanhos").innerHTML = "";
    atalho.dataset.tams.split(",").forEach((t) => linhaTamanho(t, atuais[t] ?? 0));
  }
});

/* --- Fotos --- */
function renderizarFotos() {
  $("#listaFotos").innerHTML = fotosForm.length
    ? fotosForm.map((url, i) => `
      <div class="foto-item">
        <img src="${esc(url)}" alt="" data-foto-ajustar="${i}" title="Clique para ajustar o enquadramento">
        ${i === 0 ? `<span class="foto-capa">Capa</span>` : ""}
        <button type="button" class="foto-ajustar" data-foto-ajustar="${i}">Ajustar</button>
        <div class="foto-botoes">
          <button type="button" data-foto-mover="${i}" data-dir="-1" ${i === 0 ? "disabled" : ""} aria-label="Mover para a esquerda">‹</button>
          <button type="button" data-foto-remover="${i}" aria-label="Remover foto">×</button>
          <button type="button" data-foto-mover="${i}" data-dir="1" ${i === fotosForm.length - 1 ? "disabled" : ""} aria-label="Mover para a direita">›</button>
        </div>
      </div>`).join("")
    : `<p class="sem-fotos">Nenhuma foto ainda. Sem foto, o site mostra um fundo com o monograma.</p>`;
  renderizarRoupa();
}
$("#listaFotos").addEventListener("click", (e) => {
  const mover = e.target.closest("[data-foto-mover]");
  if (mover) {
    const i = Number(mover.dataset.fotoMover), j = i + Number(mover.dataset.dir);
    [fotosForm[i], fotosForm[j]] = [fotosForm[j], fotosForm[i]];
    renderizarFotos();
  }
  const rem = e.target.closest("[data-foto-remover]");
  if (rem) {
    const [url] = fotosForm.splice(Number(rem.dataset.fotoRemover), 1);
    fotosRemovidas.push(url);
    if (fotoOriginal[url]) { fotosRemovidas.push(fotoOriginal[url]); delete fotoOriginal[url]; }
    renderizarFotos();
  }
  const aj = e.target.closest("[data-foto-ajustar]");
  if (aj) abrirEditorFoto(Number(aj.dataset.fotoAjustar));
});

/* --- Ajustar enquadramento (zoom e posição) ---
   Gera uma nova foto 3:4 (igual à moldura do site) com o enquadramento escolhido.
   Enquanto o produto não é salvo, guardamos a foto original para poder reajustar sem perder qualidade. */
const fotoOriginal = {};  // url ajustada -> url original
const ed = { i: -1, img: null, z: 1, x: 0, y: 0, base: 1, W: 0, H: 0 };

function editorAplicarTransform() {
  const k = ed.base * ed.z;
  const im = $("#editorImagem");
  im.style.width = `${ed.img.naturalWidth * k}px`;
  im.style.height = `${ed.img.naturalHeight * k}px`;
  im.style.transform = `translate(calc(-50% + ${ed.x}px), calc(-50% + ${ed.y}px))`;
  $("#editorZoom").value = ed.z;
}
function editorZoom(novo, cx = 0, cy = 0) {
  const z = Math.min(3, Math.max(0.4, novo));
  // Mantém o ponto sob o cursor no mesmo lugar ao aproximar
  ed.x = cx - (cx - ed.x) * (z / ed.z);
  ed.y = cy - (cy - ed.y) * (z / ed.z);
  ed.z = z;
  editorAplicarTransform();
}

function abrirEditorFoto(i) {
  const url = fotosForm[i];
  if (!url) return;
  const origem = fotoOriginal[url] || url;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    const mold = $("#editorMoldura");
    $("#editorFoto").hidden = false;
    ed.W = mold.clientWidth; ed.H = mold.clientHeight;
    ed.i = i; ed.img = img;
    ed.base = Math.max(ed.W / img.naturalWidth, ed.H / img.naturalHeight); // "preencher"
    ed.z = 1; ed.x = 0; ed.y = 0;
    $("#editorImagem").src = img.src;
    mold.style.background = $("#editorFundo").value;
    editorAplicarTransform();
  };
  img.onerror = () => toast("Não foi possível abrir a foto para ajustar.");
  img.src = origem + (origem.includes("?") ? "&" : "?") + "editar=1";
}
const fecharEditorFoto = () => { $("#editorFoto").hidden = true; ed.i = -1; };

// Arrastar (mouse e dedo)
(() => {
  const mold = $("#editorMoldura");
  let arrasto = null;
  mold.addEventListener("pointerdown", (e) => {
    arrasto = { px: e.clientX, py: e.clientY, x: ed.x, y: ed.y };
    mold.setPointerCapture(e.pointerId);
    mold.classList.add("arrastando");
  });
  mold.addEventListener("pointermove", (e) => {
    if (!arrasto) return;
    ed.x = arrasto.x + (e.clientX - arrasto.px);
    ed.y = arrasto.y + (e.clientY - arrasto.py);
    editorAplicarTransform();
  });
  const soltar = () => { arrasto = null; mold.classList.remove("arrastando"); };
  mold.addEventListener("pointerup", soltar);
  mold.addEventListener("pointercancel", soltar);
  mold.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = mold.getBoundingClientRect();
    editorZoom(ed.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
  }, { passive: false });
})();
$("#editorZoom").addEventListener("input", (e) => editorZoom(Number(e.target.value)));
$("#editorMais").addEventListener("click", () => editorZoom(ed.z * 1.12));
$("#editorMenos").addEventListener("click", () => editorZoom(ed.z / 1.12));
$("#editorPreencher").addEventListener("click", () => { ed.z = 1; ed.x = 0; ed.y = 0; editorAplicarTransform(); });
$("#editorInteira").addEventListener("click", () => {
  const caber = Math.min(ed.W / ed.img.naturalWidth, ed.H / ed.img.naturalHeight);
  ed.z = caber / ed.base; ed.x = 0; ed.y = 0;
  editorAplicarTransform();
});
$("#editorFundo").addEventListener("input", (e) => { $("#editorMoldura").style.background = e.target.value; });
$("#editorCancelar").addEventListener("click", fecharEditorFoto);
$("#editorFoto").addEventListener("click", (e) => { if (e.target.id === "editorFoto") fecharEditorFoto(); });

$("#editorAplicar").addEventListener("click", async () => {
  if (ed.i < 0) return;
  const botao = $("#editorAplicar");
  botao.disabled = true;
  botao.textContent = "Salvando…";
  try {
    // Desenha a moldura em 1200 x 1600 (3:4)
    const LARG = 1200, ALT = 1600, f = LARG / ed.W;
    const c = document.createElement("canvas");
    c.width = LARG; c.height = ALT;
    const ctx = c.getContext("2d");
    ctx.fillStyle = $("#editorFundo").value;
    ctx.fillRect(0, 0, LARG, ALT);
    const k = ed.base * ed.z;
    const w = ed.img.naturalWidth * k, h = ed.img.naturalHeight * k;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(ed.img, (ed.W / 2 + ed.x - w / 2) * f, (ed.H / 2 + ed.y - h / 2) * f, w * f, h * f);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.88));
    if (!blob) throw new Error("não gerou a imagem");
    const caminho = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-ajustada.jpg`;
    const { error } = await sb.storage.from("produtos").upload(caminho, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
    if (error) throw error;
    const nova = sb.storage.from("produtos").getPublicUrl(caminho).data.publicUrl;
    const antiga = fotosForm[ed.i];
    const original = fotoOriginal[antiga] || antiga;
    if (fotoOriginal[antiga]) { fotosRemovidas.push(antiga); delete fotoOriginal[antiga]; } // ajuste anterior não serve mais
    fotoOriginal[nova] = original;  // a original sai do armazenamento quando o produto for salvo
    fotosForm[ed.i] = nova;
    renderizarFotos();
    fecharEditorFoto();
    $("#statusFotos").textContent = 'Foto ajustada. Clique em "Salvar produto" para confirmar.';
  } catch (erro) {
    console.error(erro);
    toast("Não foi possível ajustar a foto. Tente de novo.");
  } finally {
    botao.disabled = false;
    botao.textContent = "Aplicar";
  }
});

/* --- Roupa ilustrativa para a boneca do guia de medidas ---
   Um modelo de inteligência artificial (roda no próprio navegador, sem enviar a foto para ninguém)
   separa a roupa do fundo e da modelo. O recorte vira um PNG transparente. */
let roupaForm = null;       // { url, chin, base, cx, largura, altura } ou null
let segmentador = null;
const ROTULOS_ROUPA = new Set(["Upper-clothes", "Skirt", "Pants", "Dress", "Belt", "Scarf"]);
const ROTULOS_PERNA = new Set(["Left-leg", "Right-leg"]);

function renderizarRoupa() {
  const sel = $("#fotoParaRoupa");
  sel.innerHTML = fotosForm.length
    ? fotosForm.map((_, i) => `<option value="${i}">Foto ${i + 1}${i === 0 ? " (capa)" : ""}</option>`).join("")
    : `<option value="">Adicione uma foto primeiro</option>`;
  $("#gerarRoupa").disabled = !fotosForm.length;
  $("#removerRoupa").hidden = !roupaForm;
  if (window.GuiaMedidas) {
    if (!$("#previewRoupa svg")) GuiaMedidas.montar($("#previewRoupa"));
    GuiaMedidas.definirRoupa(roupaForm);
  }
}
const statusRoupa = (t) => ($("#statusRoupa").textContent = t);

function carregarImagem(url) {
  return new Promise((ok, falha) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => falha(new Error("não abriu a foto"));
    img.src = url + (url.includes("?") ? "&" : "?") + "roupa=1";
  });
}

async function gerarRoupa() {
  const url = fotosForm[Number($("#fotoParaRoupa").value) || 0];
  if (!url) return;
  const botao = $("#gerarRoupa");
  botao.disabled = true;
  try {
    if (!segmentador) {
      statusRoupa("Baixando o recortador de roupas (só na primeira vez; pode levar 1 a 2 minutos)…");
      const { pipeline } = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1");
      segmentador = await pipeline("image-segmentation", "Xenova/segformer_b2_clothes", {
        dtype: "q8",
        progress_callback: (p) => { if (p.status === "progress" && p.total > 1e6) statusRoupa(`Baixando o recortador… ${Math.round(p.progress)}%`); },
      });
    }
    statusRoupa("Recortando a roupa da foto…");
    const img = await carregarImagem(url);
    const W = img.naturalWidth, H = img.naturalHeight;
    const partes = await segmentador(img.src);

    const alfa = new Uint8Array(W * H);
    let queixo = -1, testa = Infinity, tornozelo = -1;
    for (const parte of partes) {
      const roupa = ROTULOS_ROUPA.has(parte.label), rosto = parte.label === "Face", perna = ROTULOS_PERNA.has(parte.label);
      if (!roupa && !rosto && !perna) continue;
      const m = parte.mask, mw = m.width, mh = m.height, ch = m.channels || 1;
      for (let y = 0; y < H; y++) {
        const my = Math.min(mh - 1, Math.floor((y * mh) / H));
        for (let x = 0; x < W; x++) {
          if (!m.data[(my * mw + Math.min(mw - 1, Math.floor((x * mw) / W))) * ch]) continue;
          if (roupa) alfa[y * W + x] = 255;
          else if (rosto) { queixo = Math.max(queixo, y); testa = Math.min(testa, y); }
          else tornozelo = Math.max(tornozelo, y);
        }
      }
    }

    // Caixa em volta da roupa
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!alfa[y * W + x]) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) throw new Error("Não encontrei roupa nessa foto. Tente uma foto de frente, com a peça inteira.");

    // Monta o PNG transparente (com borda suavizada)
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const dados = ctx.getImageData(0, 0, W, H);
    const mascara = document.createElement("canvas");
    mascara.width = W; mascara.height = H;
    const mctx = mascara.getContext("2d");
    const md = mctx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) md.data[i * 4 + 3] = alfa[i];
    mctx.putImageData(md, 0, 0);
    const suave = document.createElement("canvas");
    suave.width = W; suave.height = H;
    const sctx = suave.getContext("2d");
    sctx.filter = "blur(1.2px)";
    sctx.drawImage(mascara, 0, 0);
    const sa = sctx.getImageData(0, 0, W, H).data;
    for (let i = 0; i < W * H; i++) dados.data[i * 4 + 3] = sa[i * 4 + 3];
    ctx.putImageData(dados, 0, 0);

    const margem = 4;
    x0 = Math.max(0, x0 - margem); y0 = Math.max(0, y0 - margem);
    x1 = Math.min(W - 1, x1 + margem); y1 = Math.min(H - 1, y1 + margem);
    const cw = x1 - x0 + 1, chh = y1 - y0 + 1;
    const escala = Math.min(1, 900 / chh);
    const saida = document.createElement("canvas");
    saida.width = Math.round(cw * escala); saida.height = Math.round(chh * escala);
    saida.getContext("2d").drawImage(c, x0, y0, cw, chh, 0, 0, saida.width, saida.height);
    const blob = await new Promise((ok) => saida.toBlob(ok, "image/png"));

    statusRoupa("Salvando o recorte…");
    const caminho = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-roupa.png`;
    const { error } = await sb.storage.from("produtos").upload(caminho, blob, { contentType: "image/png", cacheControl: "31536000" });
    if (error) throw error;
    if (roupaForm && roupaForm.url) fotosRemovidas.push(roupaForm.url); // recorte antigo sai ao salvar
    roupaForm = {
      url: sb.storage.from("produtos").getPublicUrl(caminho).data.publicUrl,
      chin: queixo >= 0 ? Math.round((queixo - y0) * escala) : null,
      testa: queixo >= 0 && testa < queixo ? Math.round((testa - y0) * escala) : null,
      // Perna cortada pela borda da foto não serve de referência
      base: tornozelo > queixo && queixo >= 0 && tornozelo < H - 4 ? Math.round((tornozelo - y0) * escala) : null,
      cx: Math.round(((x0 + x1) / 2 - x0) * escala),
      largura: saida.width,
      altura: saida.height,
    };
    renderizarRoupa();
    statusRoupa('Pronto! Veja na boneca ao lado e clique em "Salvar produto" para confirmar.');
  } catch (erro) {
    console.error(erro);
    statusRoupa(erro.message && erro.message.startsWith("Não") ? erro.message : "Não foi possível gerar a roupa ilustrativa. Tente outra foto.");
  } finally {
    botao.disabled = !fotosForm.length;
  }
}
$("#gerarRoupa").addEventListener("click", gerarRoupa);
$("#removerRoupa").addEventListener("click", () => {
  if (roupaForm && roupaForm.url) fotosRemovidas.push(roupaForm.url);
  roupaForm = null;
  renderizarRoupa();
  statusRoupa('Roupa retirada. Clique em "Salvar produto" para confirmar.');
});

// Reduz a foto (no máximo 1600px) antes de enviar, para o site ficar leve
function reduzirFoto(arquivo) {
  return new Promise((ok) => {
    const img = new Image();
    img.onload = () => {
      const max = 1600;
      const escala = Math.min(1, max / Math.max(img.width, img.height));
      if (escala === 1 && arquivo.size < 900 * 1024) { URL.revokeObjectURL(img.src); return ok(arquivo); }
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * escala);
      c.height = Math.round(img.height * escala);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => ok(b || arquivo), "image/jpeg", 0.86);
    };
    img.onerror = () => ok(arquivo);
    img.src = URL.createObjectURL(arquivo);
  });
}

const caminhoDaFoto = (url) => {
  const marca = "/object/public/produtos/";
  const i = String(url).indexOf(marca);
  return i >= 0 ? decodeURIComponent(url.slice(i + marca.length)) : null;
};

$("#arquivoFotos").addEventListener("change", async (e) => {
  const arquivos = [...e.target.files];
  e.target.value = "";
  if (!arquivos.length) return;
  const status = $("#statusFotos");
  $("#salvarProduto").disabled = true;
  let enviadas = 0;
  for (const arquivo of arquivos) {
    status.textContent = `Enviando foto ${enviadas + 1} de ${arquivos.length}…`;
    const blob = await reduzirFoto(arquivo);
    const tipo = blob.type || arquivo.type || "image/jpeg";
    const ext = tipo === "image/png" ? "png" : tipo === "image/webp" ? "webp" : "jpg";
    const caminho = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from("produtos").upload(caminho, blob, { contentType: tipo, cacheControl: "31536000" });
    if (error) { console.error(error); toast("Não foi possível enviar uma das fotos."); continue; }
    fotosForm.push(sb.storage.from("produtos").getPublicUrl(caminho).data.publicUrl);
    enviadas++;
    renderizarFotos();
  }
  status.textContent = enviadas ? `${enviadas} foto${enviadas > 1 ? "s enviadas" : " enviada"}. Clique em "Salvar produto" para confirmar.` : "Nenhuma foto enviada.";
  $("#salvarProduto").disabled = false;
});

/* --- Abrir formulário --- */
function abrirFormProduto(p = null) {
  const f = $("#formProduto");
  f.reset();
  f.hidden = false;
  $("#formProdutoTitulo").textContent = p ? `Editar: ${p.nome}` : "Novo produto";
  f.id.value = p ? p.id : "";
  f.nome.value = p ? p.nome : "";
  f.preco.value = p ? p.preco : "";
  f.preco_antigo.value = p && p.preco_antigo ? p.preco_antigo : "";
  f.categoria.value = p && CATEGORIAS.some((c) => c.v === p.categoria) ? p.categoria : (CATEGORIAS[0] || {}).v || "";
  f.categoria.dataset.anterior = f.categoria.value;
  f.ordem.value = p ? p.ordem : 100;
  f.descricao.value = p ? p.descricao || "" : "";
  f.medidas.value = p ? p.medidas || "" : "";
  f.novo.checked = p ? !!p.novo : true;
  f.ativo.checked = p ? !!p.ativo : true;
  $("#listaTamanhos").innerHTML = "";
  (p && p.tamanhos && p.tamanhos.length ? p.tamanhos : ["P", "M", "G"]).forEach((t) => linhaTamanho(t, p ? (p.estoque || {})[t] ?? 0 : 0));
  $("#listaCores").innerHTML = "";
  (p && p.cores ? p.cores : []).forEach((c) => linhaCor(c.nome, c.hex));
  fotosForm = p && p.imagens ? [...p.imagens] : [];
  fotosRemovidas = [];
  Object.keys(fotoOriginal).forEach((k) => delete fotoOriginal[k]);
  roupaForm = p && p.roupa_ilustrativa ? p.roupa_ilustrativa : null;
  preencherInternos(p);
  renderizarFotos();
  statusRoupa("");
  $("#statusFotos").textContent = "JPG, PNG ou WEBP. Fotos grandes são reduzidas automaticamente.";
  f.scrollIntoView({ behavior: "smooth", block: "start" });
  f.nome.focus({ preventScroll: true });
}
function fecharFormProduto() {
  $("#formProduto").hidden = true;
  fotosForm = [];
  fotosRemovidas = [];
  Object.keys(fotoOriginal).forEach((k) => delete fotoOriginal[k]);
}
$("#novoProduto").addEventListener("click", () => abrirFormProduto());
$("#cancelarProduto").addEventListener("click", fecharFormProduto);

/* --- Salvar --- */
$("#formProduto").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const tamanhos = [];
  const estoque = {};
  for (const l of $$("#listaTamanhos .linha-item")) {
    const t = l.querySelector('[data-t="tamanho"]').value.trim();
    if (!t) continue;
    if (tamanhos.includes(t)) return toast(`O tamanho "${t}" está repetido.`);
    tamanhos.push(t);
    estoque[t] = Math.max(0, Math.floor(Number(l.querySelector('[data-t="qtd"]').value) || 0));
  }
  if (!tamanhos.length) return toast("Adicione pelo menos um tamanho (ou “Tamanho único”).");
  const cores = [...$$("#listaCores .linha-item")].map((l) => ({
    nome: l.querySelector('[data-t="nome"]').value.trim(),
    hex: l.querySelector('[data-t="hex"]').value,
  })).filter((c) => c.nome);
  const preco = Number(f.preco.value);
  const antigo = Number(f.preco_antigo.value);
  if (!(preco > 0)) return toast("Informe o preço.");
  if (f.categoria.value === "__nova" || !f.categoria.value) return toast("Escolha a categoria do produto.");
  const cat = CATEGORIAS.find((c) => c.v === f.categoria.value) || CATEGORIAS[0];

  const erroInterno = validarInternos();
  if (erroInterno) return toast(erroInterno);

  const dados = {
    nome: f.nome.value.trim(),
    preco,
    preco_antigo: antigo > preco ? antigo : null,
    grupo: cat.g,
    categoria: cat.v,
    ordem: Math.max(0, Math.floor(Number(f.ordem.value) || 0)),
    descricao: f.descricao.value.trim(),
    medidas: f.medidas.value.trim(),
    tamanhos,
    estoque,
    cores,
    imagens: fotosForm,
    roupa_ilustrativa: roupaForm,
    novo: f.novo.checked,
    ativo: f.ativo.checked,
  };
  const id = Number(f.id.value) || null;
  $("#salvarProduto").disabled = true;
  const consulta = id
    ? sb.from("produtos").update(dados).eq("id", id).select().single()
    : sb.from("produtos").insert(dados).select().single();
  const { data: salvo, error } = await consulta;
  $("#salvarProduto").disabled = false;
  if (error) { console.error(error); return toast("Não foi possível salvar: " + error.message); }
  if (!(await salvarInternos(salvo))) {
    // Produto salvo; o formulário fica aberto para corrigir o SKU
    f.id.value = salvo.id;
    const j = produtos.findIndex((x) => x.id === salvo.id);
    if (j >= 0) produtos[j] = salvo; else produtos.unshift(salvo);
    renderizarProdutos();
    return;
  }

  // Fotos tiradas do produto (e as originais das fotos ajustadas) saem do armazenamento
  Object.values(fotoOriginal).forEach((u) => { if (!fotosForm.includes(u)) fotosRemovidas.push(u); });
  Object.keys(fotoOriginal).forEach((k) => delete fotoOriginal[k]);
  const caminhos = [...new Set(fotosRemovidas)].filter((u) => !fotosForm.includes(u)).map(caminhoDaFoto).filter(Boolean);
  if (caminhos.length) await sb.storage.from("produtos").remove(caminhos);

  const i = produtos.findIndex((x) => x.id === salvo.id);
  if (i >= 0) produtos[i] = salvo; else produtos.unshift(salvo);
  fecharFormProduto();
  renderizarProdutos();
  toast(id ? `“${salvo.nome}” atualizado.` : `“${salvo.nome}” cadastrado! Já aparece no site.`);
});

/* --- Ações da tabela --- */
$("#tabelaProdutos").addEventListener("click", async (e) => {
  const ed = e.target.closest("[data-prod-editar]");
  if (ed) return abrirFormProduto(produtos.find((p) => p.id === Number(ed.dataset.prodEditar)));

  const pa = e.target.closest("[data-prod-pausar]");
  if (pa) {
    const p = produtos.find((x) => x.id === Number(pa.dataset.prodPausar));
    const { data, error } = await sb.from("produtos").update({ ativo: !p.ativo }).eq("id", p.id).select().single();
    if (error) return toast("Não foi possível alterar.");
    Object.assign(p, data);
    renderizarProdutos();
    return toast(p.ativo ? `“${p.nome}” voltou para o site.` : `“${p.nome}” foi tirado do site (pausado).`);
  }

  const ap = e.target.closest("[data-prod-apagar]");
  if (ap) {
    const p = produtos.find((x) => x.id === Number(ap.dataset.prodApagar));
    if (!confirm(`Excluir “${p.nome}” de vez?\n\nAs fotos também serão apagadas. Os pedidos antigos com essa peça continuam no histórico.\nSe quiser só tirar do site por um tempo, use “Pausar”.`)) return;
    const { error } = await sb.from("produtos").delete().eq("id", p.id);
    if (error) return toast("Não foi possível excluir: " + error.message);
    const caminhos = (p.imagens || []).map(caminhoDaFoto).filter(Boolean);
    if (caminhos.length) await sb.storage.from("produtos").remove(caminhos);
    produtos = produtos.filter((x) => x.id !== p.id);
    if (Number($("#formProduto").id.value) === p.id) fecharFormProduto();
    renderizarProdutos();
    toast(`“${p.nome}” excluído.`);
  }
});

/* ---------- Cupons ---------- */
function renderizarCupons() {
  const hoje = new Date().toISOString().slice(0, 10);
  if (!cupons.length) {
    $("#tabelaCupons").innerHTML = `<tbody><tr><td class="vazio-tabela">Nenhum cupom criado ainda.</td></tr></tbody>`;
    return;
  }
  // Busca e filtro (Ativos, Secretos, Pausados, Expirados)
  const termo = ($("#buscaCupom")?.value || "").trim().toUpperCase();
  const lista = cupons.filter((c) => {
    const vencido = c.validade && c.validade < hoje;
    const ok = { todos: true, ativos: c.ativo && !vencido, secretos: !c.visivel, pausados: !c.ativo, expirados: vencido }[filtroCupom];
    return ok && (!termo || c.codigo.includes(termo) || (c.descricao || "").toUpperCase().includes(termo));
  });
  if (!lista.length) {
    $("#tabelaCupons").innerHTML = `<tbody><tr><td class="vazio-tabela">Nenhum cupom encontrado com esse filtro.</td></tr></tbody>`;
    return;
  }
  $("#tabelaCupons").innerHTML = `
    <thead><tr><th>Código</th><th>Desconto</th><th>Regras</th><th class="num">Usos</th><th>Situação</th><th></th></tr></thead>
    <tbody>${lista.map((c) => {
      const usos = pedidos.filter((p) => p.cupom === c.codigo && PAGOS.includes(p.status));
      const economia = usos.reduce((s, p) => s + Number(p.desconto), 0);
      const vencido = c.validade && c.validade < hoje;
      const situacao = !c.ativo ? "Pausado" : vencido ? "Vencido" : c.visivel ? "Ativo · visível" : "Ativo · secreto";
      return `<tr class="${!c.ativo || vencido ? "inativo" : ""}">
        <td><span class="codigo-cupom">${esc(c.codigo)}</span><small>${esc(c.descricao || "")}</small></td>
        <td>${c.tipo === "percentual" ? `${Number(c.valor)}%` : formatar(c.valor)}</td>
        <td><small>${[
          Number(c.minimo) > 0 ? `mín. ${formatar(c.minimo)}` : "sem mínimo",
          c.validade ? `até ${data(c.validade + "T12:00")}` : "sem prazo",
          c.uma_vez_por_cliente ? "1x por cliente" : "uso livre",
          c.limite_usos ? `limite ${c.limite_usos}` : "",
          c.frete_gratis ? "frete grátis" : "",
        ].filter(Boolean).join(" · ")}</small></td>
        <td class="num">${usos.length}${economia ? `<small>${formatar(economia)} em descontos</small>` : ""}</td>
        <td>${c.ativo && !vencido ? `<span class="selo-sim">${situacao}</span>` : situacao}</td>
        <td><div class="acoes-tabela">
          <button type="button" data-cupom-ativo="${esc(c.codigo)}">${c.ativo ? "Pausar" : "Reativar"}</button>
          <button type="button" data-cupom-duplicar="${esc(c.codigo)}">Duplicar</button>
          ${usos.length ? "" : `<button type="button" data-cupom-apagar="${esc(c.codigo)}">Apagar</button>`}
        </div></td>
      </tr>`;
    }).join("")}</tbody>`;
}

$("#formCupom").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const num = (v) => (v === "" ? null : Number(v));
  const dados = {
    codigo: f.codigo.value.trim().toUpperCase(),
    descricao: f.descricao.value.trim() || null,
    tipo: f.tipo.value,
    valor: Number(f.valor.value),
    minimo: num(f.minimo.value) ?? 0,
    validade: f.validade.value || null,
    limite_usos: num(f.limite_usos.value),
    visivel: f.visivel.checked,
    uma_vez_por_cliente: f.uma_vez_por_cliente.checked,
    frete_gratis: f.frete_gratis.checked,
  };
  if (dados.tipo === "percentual" && dados.valor > 90) return toast("A porcentagem pode ser no máximo 90%.");
  const { data: novo, error } = await sb.from("cupons").insert(dados).select().single();
  if (error) {
    return toast(error.code === "23505" ? "Já existe um cupom com esse código." : "Não foi possível criar: confira os campos.");
  }
  cupons.unshift(novo);
  f.reset();
  renderizarCupons();
  toast(`Cupom ${novo.codigo} criado!`);
});

// Busca e filtros da lista de cupons
let filtroCupom = "todos";
$("#buscaCupom").addEventListener("input", () => renderizarCupons());
$("#filtroCupons").addEventListener("click", (e) => {
  const b = e.target.closest("[data-filtro-cupom]");
  if (!b) return;
  filtroCupom = b.dataset.filtroCupom;
  $$("#filtroCupons .chip").forEach((x) => x.classList.toggle("ativo", x === b));
  renderizarCupons();
});

$("#tabelaCupons").addEventListener("click", async (e) => {
  const ativar = e.target.closest("[data-cupom-ativo]");
  const duplicar = e.target.closest("[data-cupom-duplicar]");
  if (duplicar) {
    // Copia as regras para o formulário; só falta escolher um código novo
    const c = cupons.find((x) => x.codigo === duplicar.dataset.cupomDuplicar);
    const f = $("#formCupom");
    f.codigo.value = "";
    f.descricao.value = c.descricao || "";
    f.tipo.value = c.tipo;
    f.valor.value = Number(c.valor);
    f.minimo.value = Number(c.minimo) || "";
    f.validade.value = c.validade || "";
    f.limite_usos.value = c.limite_usos || "";
    f.visivel.checked = !!c.visivel;
    f.uma_vez_por_cliente.checked = !!c.uma_vez_por_cliente;
    f.frete_gratis.checked = !!c.frete_gratis;
    f.scrollIntoView({ behavior: "smooth", block: "center" });
    f.codigo.focus();
    toast(`Regras de ${c.codigo} copiadas: escolha o código novo e clique em Criar cupom`);
    return;
  }
  const apagar = e.target.closest("[data-cupom-apagar]");
  if (ativar) {
    const c = cupons.find((x) => x.codigo === ativar.dataset.cupomAtivo);
    const { error } = await sb.from("cupons").update({ ativo: !c.ativo }).eq("codigo", c.codigo);
    if (error) return toast("Não foi possível alterar o cupom.");
    c.ativo = !c.ativo;
    renderizarCupons();
    toast(c.ativo ? `Cupom ${c.codigo} reativado` : `Cupom ${c.codigo} pausado`);
  }
  if (apagar) {
    const codigo = apagar.dataset.cupomApagar;
    if (!confirm(`Apagar o cupom ${codigo}?`)) return;
    const { error } = await sb.from("cupons").delete().eq("codigo", codigo);
    if (error) return toast("Não foi possível apagar o cupom.");
    cupons = cupons.filter((x) => x.codigo !== codigo);
    renderizarCupons();
    toast(`Cupom ${codigo} apagado`);
  }
});

/* ---------- Vélir Chat (mensagens rápidas) ---------- */
// Estas duas são especiais: não podem ser apagadas
const CHAT_FIXAS = {
  inicio: "Saudação: primeira mensagem do chat. Os botões dela são os marcados como \"menu inicial\".",
  "meus-pedidos": "Automática: mostra os pedidos da cliente logada (o texto não é usado).",
};
const BOTAO_EXTRA = { nenhum: "", whatsapp: "WhatsApp", conta: "Minha conta", entrar: "Entrar" };

const idDoRotulo = (rotulo) => {
  const base = normalizar(rotulo).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 34) || "resposta";
  const raiz = base.length >= 2 ? base : `msg-${base}`;
  let id = raiz;
  for (let n = 2; respostasChat.some((r) => r.id === id); n++) id = `${raiz}-${n}`;
  return id;
};

function opcoesChatHTML(idAtual, marcadas = []) {
  $("#opcoesChat").innerHTML = respostasChat
    .filter((r) => r.id !== idAtual)
    .map((r) => `<label class="caixa"><input type="checkbox" value="${esc(r.id)}" ${marcadas.includes(r.id) ? "checked" : ""}>${esc(r.rotulo)}${r.ativo ? "" : " (pausada)"}</label>`)
    .join("") || `<small>Crie outras mensagens para poder ligá-las aqui.</small>`;
}

function limparFormChat() {
  const f = $("#formChat");
  f.reset();
  f.id.value = "";
  f.ordem.value = 100;
  f.texto.disabled = false;
  $("#formChatTitulo").textContent = "Nova mensagem rápida";
  $("#salvarChat").textContent = "Adicionar mensagem";
  $("#cancelarChat").hidden = true;
  opcoesChatHTML(null, ["inicio"]);
}

function renderizarChat() {
  if (!$("#formChat").id.value) opcoesChatHTML(null, ["inicio"]);
  if (!respostasChat.length) {
    $("#tabelaChat").innerHTML = `<tbody><tr><td class="vazio-tabela">Nenhuma mensagem ainda. Rode o arquivo <code>supabase/migracao-4-chat-respostas.sql</code> no SQL Editor do Supabase para criar as mensagens iniciais.</td></tr></tbody>`;
    return;
  }
  const nomes = Object.fromEntries(respostasChat.map((r) => [r.id, r.rotulo]));
  $("#tabelaChat").innerHTML = `
    <thead><tr><th class="num">Ordem</th><th>Botão</th><th>Resposta</th><th>Leva para</th><th>Situação</th><th></th></tr></thead>
    <tbody>${respostasChat.map((r) => `
      <tr class="${r.ativo ? "" : "inativo"}">
        <td class="num">${r.ordem}</td>
        <td><span class="chat-botao">${esc(r.rotulo)}</span>${r.no_menu ? `<span class="chat-especial">menu inicial</span>` : ""}
          ${CHAT_FIXAS[r.id] ? `<small>${esc(CHAT_FIXAS[r.id])}</small>` : ""}</td>
        <td><div class="chat-resposta">${r.id === "meus-pedidos" ? "—" : esc(r.texto)}</div>
          ${BOTAO_EXTRA[r.botao] ? `<small>+ botão ${BOTAO_EXTRA[r.botao]}</small>` : ""}</td>
        <td><small>${(r.opcoes || []).map((id) => esc(nomes[id] || id)).join(" · ") || "—"}</small></td>
        <td>${r.ativo ? `<span class="selo-sim">Ativa</span>` : "Pausada"}</td>
        <td><div class="acoes-tabela">
          <button type="button" data-chat-editar="${esc(r.id)}">Editar</button>
          ${CHAT_FIXAS[r.id] ? "" : `<button type="button" data-chat-ativo="${esc(r.id)}">${r.ativo ? "Pausar" : "Reativar"}</button>
          <button type="button" data-chat-apagar="${esc(r.id)}">Apagar</button>`}
        </div></td>
      </tr>`).join("")}</tbody>`;
}

function editarChat(id) {
  const r = respostasChat.find((x) => x.id === id);
  if (!r) return;
  const f = $("#formChat");
  f.id.value = r.id;
  f.rotulo.value = r.rotulo;
  f.texto.value = r.texto;
  f.texto.disabled = r.id === "meus-pedidos";
  f.palavras.value = (r.palavras || []).join(", ");
  f.botao.value = r.botao;
  f.ordem.value = r.ordem;
  f.no_menu.checked = r.no_menu;
  opcoesChatHTML(r.id, r.opcoes || []);
  $("#formChatTitulo").textContent = `Editando: ${r.rotulo}`;
  $("#salvarChat").textContent = "Salvar alterações";
  $("#cancelarChat").hidden = false;
  f.scrollIntoView({ behavior: "smooth", block: "start" });
  f.rotulo.focus({ preventScroll: true });
}

$("#formChat").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const editando = f.id.value;
  const dados = {
    rotulo: f.rotulo.value.trim(),
    palavras: [...new Set(f.palavras.value.split(",").map((p) => normalizar(p).trim()).filter(Boolean))],
    botao: f.botao.value,
    ordem: Number(f.ordem.value) || 0,
    no_menu: f.no_menu.checked,
    opcoes: [...$$("#opcoesChat input:checked")].map((c) => c.value),
    atualizado_em: new Date().toISOString(),
  };
  if (!f.texto.disabled) dados.texto = f.texto.value.trim();
  if (!dados.rotulo) return toast("Escreva o texto do botão.");
  if (!f.texto.disabled && !dados.texto) return toast("Escreva a resposta da Vélir.");

  const consulta = editando
    ? sb.from("chat_respostas").update(dados).eq("id", editando).select().single()
    : sb.from("chat_respostas").insert({ id: idDoRotulo(dados.rotulo), ...dados }).select().single();
  const { data: salva, error } = await consulta;
  if (error) { console.error(error); return toast("Não foi possível salvar. Confira os campos."); }

  respostasChat = editando
    ? respostasChat.map((r) => (r.id === editando ? salva : r))
    : [...respostasChat, salva];
  respostasChat.sort((a, b) => a.ordem - b.ordem || a.rotulo.localeCompare(b.rotulo));
  limparFormChat();
  renderizarChat();
  toast(editando ? "Mensagem atualizada! Já está valendo no site."
    : "Mensagem adicionada! Para virar botão, marque-a no menu inicial ou dentro de outra resposta.");
});

$("#cancelarChat").addEventListener("click", limparFormChat);

$("#tabelaChat").addEventListener("click", async (e) => {
  const editar = e.target.closest("[data-chat-editar]");
  const ativar = e.target.closest("[data-chat-ativo]");
  const apagar = e.target.closest("[data-chat-apagar]");
  if (editar) return editarChat(editar.dataset.chatEditar);
  if (ativar) {
    const r = respostasChat.find((x) => x.id === ativar.dataset.chatAtivo);
    const { error } = await sb.from("chat_respostas").update({ ativo: !r.ativo }).eq("id", r.id);
    if (error) return toast("Não foi possível alterar a mensagem.");
    r.ativo = !r.ativo;
    renderizarChat();
    toast(r.ativo ? "Mensagem reativada" : "Mensagem pausada: ela some do chat");
  }
  if (apagar) {
    const id = apagar.dataset.chatApagar;
    const r = respostasChat.find((x) => x.id === id);
    if (!confirm(`Apagar a mensagem "${r.rotulo}"? Isso não pode ser desfeito.`)) return;
    const { error } = await sb.from("chat_respostas").delete().eq("id", id);
    if (error) return toast("Não foi possível apagar a mensagem.");
    respostasChat = respostasChat.filter((x) => x.id !== id);
    // tira o botão das outras respostas que levavam para ela
    for (const outra of respostasChat.filter((x) => (x.opcoes || []).includes(id))) {
      outra.opcoes = outra.opcoes.filter((o) => o !== id);
      await sb.from("chat_respostas").update({ opcoes: outra.opcoes }).eq("id", outra.id);
    }
    if ($("#formChat").id.value === id) limparFormChat();
    renderizarChat();
    toast("Mensagem apagada");
  }
});

verificarAcesso();
