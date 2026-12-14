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
  renderizarProdutos();
  renderizarCupons();
  renderizarChat();
}

/* ---------- Navegação ---------- */
function irPara(secao) {
  $$(".lateral-item").forEach((b) => b.classList.toggle("ativo", b.dataset.secao === secao));
  $$(".secao").forEach((s) => (s.hidden = s.dataset.secao !== secao));
  window.scrollTo(0, 0);
}
$$(".lateral-item").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.secao)));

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

  $("#conteudoDetalhe").innerHTML = `
    <h3>Pedido ${esc(p.codigo)}</h3>
    <div class="detalhe-grade">
      <p><span>Status</span><span class="status status-${esc(p.status)}">${STATUS[p.status]}</span></p>
      <p><span>Data</span>${new Date(p.criado_em).toLocaleString("pt-BR")}</p>
      <p><span>Cliente</span>${esc(p.nome_cliente || "—")}<br>${esc(p.email || "")}<br>${esc(p.telefone || "")}</p>
      <p><span>Entrega</span>${enderecoTexto}</p>
      <p><span>Pagamento</span>${p.pago_em
        ? `${p.forma_pagamento === "pix" ? "Pix" : p.forma_pagamento === "credit_card" ? "Cartão de crédito" : p.forma_pagamento === "debit_card" ? "Cartão de débito" : esc(p.forma_pagamento || "")}${p.parcelas > 1 ? ` em ${p.parcelas}x` : ""}<br>${formatar(p.valor_pago ?? p.total)} em ${data(p.pago_em)}`
        : p.canal === "whatsapp" ? "Combinar pelo WhatsApp" : "Ainda não pago"}${p.pagamento_id ? `<br><small>ID Mercado Pago: ${esc(p.pagamento_id)}</small>` : ""}</p>
      <p><span>Canal</span>${p.canal === "whatsapp" ? "WhatsApp" : "Site (Mercado Pago)"}</p>
    </div>
    <div class="etapas-admin">
      ${[["Pago", p.pago_em], ["Preparando", p.preparando_em], ["Enviado", p.enviado_em], ["Entregue", p.entregue_em], ["Cancelado", p.cancelado_em]]
        .filter(([, d]) => d).map(([n, d]) => `<span><b>${n}</b> ${new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>`).join("")}
    </div>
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
    <ul>
      ${p.itens_pedido.map((i) => `<li><span>${i.quantidade}x ${esc(i.nome)}${i.tamanho && i.tamanho !== "Único" ? ` (${esc(i.tamanho)})` : ""}</span><span>${formatar(i.preco_unitario * i.quantidade)}</span></li>`).join("")}
      ${Number(p.desconto) > 0 ? `<li><span>Cupom ${esc(p.cupom || "")}</span><span>− ${formatar(p.desconto)}</span></li>` : ""}
      ${Number(p.frete) > 0 ? `<li><span>Frete</span><span>${formatar(p.frete)}</span></li>` : ""}
      <li><strong>Total</strong><strong>${formatar(p.total)}</strong></li>
    </ul>
    <div class="detalhe-acoes">
      ${whats ? `<a class="btn btn-escuro" href="${whats}" target="_blank" rel="noopener">Falar no WhatsApp</a>` : ""}
      ${p.recibo_url ? `<a class="btn btn-contorno-escuro" href="${esc(p.recibo_url)}" target="_blank" rel="noopener">Ver recibo</a>` : ""}
      <button class="btn btn-excluir" type="button" data-excluir-pedido="${p.id}">Excluir pedido</button>
    </div>`;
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

/* ---------- Produtos ---------- */
async function renderizarProdutos() {
  const { data: banco } = await sb.from("produtos").select("*").order("id");
  const mapa = new Map((banco || []).map((p) => [p.id, p]));
  $("#tabelaProdutos").innerHTML = `
    <thead><tr><th>ID</th><th>Produto</th><th class="num">Preço no site</th><th class="num">Preço no banco</th><th>Situação</th></tr></thead>
    <tbody>${PRODUTOS.map((p) => {
      const b = mapa.get(p.id);
      const igual = b && Number(b.preco) === Number(p.preco) && b.nome === p.nome && b.ativo;
      return `<tr>
        <td>${p.id}</td>
        <td>${esc(p.nome)}</td>
        <td class="num">${formatar(p.preco)}</td>
        <td class="num">${b ? formatar(b.preco) : "—"}</td>
        <td>${igual ? `<span class="selo-sim">Sincronizado</span>` : `<span class="diferente">Precisa sincronizar</span>`}</td>
      </tr>`;
    }).join("")}</tbody>`;
}

$("#sincronizar").addEventListener("click", async () => {
  const idsSite = PRODUTOS.map((p) => p.id);
  const dados = PRODUTOS.map((p) => ({ id: p.id, nome: p.nome, preco: p.preco, ativo: true, atualizado_em: new Date().toISOString() }));
  const { error } = await sb.from("produtos").upsert(dados);
  if (error) return toast("Erro ao sincronizar: " + error.message);
  // Produtos que saíram do site ficam inativos (não podem mais ser comprados)
  await sb.from("produtos").update({ ativo: false }).not("id", "in", `(${idsSite.join(",")})`);
  toast("Produtos sincronizados!");
  renderizarProdutos();
});

/* ---------- Cupons ---------- */
function renderizarCupons() {
  const hoje = new Date().toISOString().slice(0, 10);
  if (!cupons.length) {
    $("#tabelaCupons").innerHTML = `<tbody><tr><td class="vazio-tabela">Nenhum cupom criado ainda.</td></tr></tbody>`;
    return;
  }
  $("#tabelaCupons").innerHTML = `
    <thead><tr><th>Código</th><th>Desconto</th><th>Regras</th><th class="num">Usos</th><th>Situação</th><th></th></tr></thead>
    <tbody>${cupons.map((c) => {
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
        ].filter(Boolean).join(" · ")}</small></td>
        <td class="num">${usos.length}${economia ? `<small>${formatar(economia)} em descontos</small>` : ""}</td>
        <td>${c.ativo && !vencido ? `<span class="selo-sim">${situacao}</span>` : situacao}</td>
        <td><div class="acoes-tabela">
          <button type="button" data-cupom-ativo="${esc(c.codigo)}">${c.ativo ? "Pausar" : "Reativar"}</button>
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

$("#tabelaCupons").addEventListener("click", async (e) => {
  const ativar = e.target.closest("[data-cupom-ativo]");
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
