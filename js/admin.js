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
  enviado: "Enviado",
  entregue: "Entregue",
  cancelado: "Cancelado",
};
const PAGOS = ["pago", "enviado", "entregue"];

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
  const [rPedidos, rClientes] = await Promise.all([
    sb.from("pedidos").select("*, itens_pedido(*)").order("criado_em", { ascending: false }),
    sb.from("resumo_clientes").select("*").order("criado_em", { ascending: false }),
  ]);
  if (rPedidos.error || rClientes.error) {
    console.error(rPedidos.error || rClientes.error);
    toast("Erro ao carregar os dados.");
  }
  pedidos = rPedidos.data || [];
  clientes = rClientes.data || [];
  renderizarResumo();
  renderizarPedidos();
  renderizarClientes();
  renderizarProdutos();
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
  const paraEnviar = pedidos.filter((p) => p.status === "pago").length;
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
  const id = Number(sel.dataset.status);
  const { error } = await sb.from("pedidos").update({ status: sel.value }).eq("id", id);
  if (error) { toast("Não foi possível alterar o status."); return carregarTudo(); }
  const p = pedidos.find((x) => x.id === id);
  if (p) p.status = sel.value;
  renderizarResumo();
  toast(`Pedido ${p?.codigo} → ${STATUS[sel.value]}`);
});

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
    <ul>
      ${p.itens_pedido.map((i) => `<li><span>${i.quantidade}x ${esc(i.nome)}${i.tamanho && i.tamanho !== "Único" ? ` (${esc(i.tamanho)})` : ""}</span><span>${formatar(i.preco_unitario * i.quantidade)}</span></li>`).join("")}
      ${Number(p.frete) > 0 ? `<li><span>Frete</span><span>${formatar(p.frete)}</span></li>` : ""}
      <li><strong>Total</strong><strong>${formatar(p.total)}</strong></li>
    </ul>
    <div class="detalhe-acoes">
      ${whats ? `<a class="btn btn-escuro" href="${whats}" target="_blank" rel="noopener">Falar no WhatsApp</a>` : ""}
      ${p.recibo_url ? `<a class="btn btn-contorno-escuro" href="${esc(p.recibo_url)}" target="_blank" rel="noopener">Ver recibo</a>` : ""}
    </div>`;
  $("#modalDetalhe").classList.add("visivel");
  $("#fundoEscuro").classList.add("visivel");
}

function fecharDetalhe() {
  $("#modalDetalhe").classList.remove("visivel");
  $("#fundoEscuro").classList.remove("visivel");
}
$("#fecharDetalhe").addEventListener("click", fecharDetalhe);
$("#fundoEscuro").addEventListener("click", fecharDetalhe);
document.addEventListener("keydown", (e) => e.key === "Escape" && fecharDetalhe());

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

verificarAcesso();
