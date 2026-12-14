/* =========================================================
   MAVÉLIR — Finalizar compra (checkout.html)
   Etapas: Sacola → Identificação → Entrega → Pagamento.
   Os dados da cliente logada já vêm preenchidos do cadastro.
   Pagamento dentro da página com o Mercado Pago: o Pix mostra
   o QR Code aqui mesmo e o cartão é digitado em campos seguros
   do Mercado Pago (o site nunca recebe o número do cartão).
   ========================================================= */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const formatar = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ETAPAS = ["sacola", "identificacao", "entrega", "pagamento"];
const ERROS = {
  "Invalid login credentials": "E-mail ou senha incorretos.",
  "Email not confirmed": "Confirme seu e-mail antes de entrar (veja sua caixa de entrada).",
  "User already registered": "Este e-mail já tem cadastro. Use a aba \"Já tenho conta\".",
};
const traduzir = (msg) => ERROS[msg] || msg || "Algo deu errado. Tente novamente.";

// Guardado antes de o Supabase ler (e limpar) o link de confirmação do e-mail
const veioDoEmail = /access_token|type=signup/.test(location.hash);

const sb = (window.SUPABASE_URL && window.SUPABASE_ANON_KEY && window.supabase)
  ? window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY)
  : null;

let sacola = [];
let usuario = null;
let perfil = null;
let etapaAtual = "sacola";
let metodo = null;
let codigoPedido = null;   // reaproveitado se o cartão for recusado e ela tentar de novo
let brickCartao = null;
let brickValor = null;
let timerPix = null;
const concluidas = new Set();

/* ---------- Sacola ---------- */
function carregarSacola() {
  try { sacola = JSON.parse(localStorage.getItem("mavelir-sacola")) || []; } catch { sacola = []; }
  sacola = sacola.filter((i) => PRODUTOS.some((p) => p.id === i.id));
}
const salvarSacola = () => localStorage.setItem("mavelir-sacola", JSON.stringify(sacola));
const produto = (id) => PRODUTOS.find((p) => p.id === id);
const subtotal = () => sacola.reduce((s, i) => s + produto(i.id).preco * i.qtd, 0);
let cupom = null; // { cupom: "CODIGO", desconto: 10, frete_gratis: false } — conferido pelo servidor
const descontoAtual = () => (cupom ? cupom.desconto : 0);

// Entrega: as opções e valores vêm das configurações do painel (o servidor confere tudo de novo)
let entregaEscolhida = "padrao";
function enderecoAtual() {
  const f = $("#ckFormEntrega");
  if (f && (f.cidade.value || f.cep.value)) return { cep: f.cep.value, cidade: f.cidade.value, estado: f.estado.value };
  return perfil || {};
}
// Cotação automática (Melhor Envio, SuperFrete, Frenet) pela função "fretes".
// Sem cotação (desligada, sem chaves ou fora do ar), vale a regra do painel.
let cotacao = { chave: "", opcoes: [], carregando: false };
const cotacaoLigada = () => !!(LojaConfig.dados.frete.cotacao && LojaConfig.dados.frete.cotacao.ativo);
const nomeCotado = (o) => {
  const t = String(o.transportadora || "").trim(), s = String(o.servico || "").trim();
  return !t || s.toLowerCase().startsWith(t.toLowerCase()) ? s || t : `${t} ${s}`;
};
function cotarFrete() {
  if (!cotacaoLigada() || !sacola.length) return;
  const cep = String(enderecoAtual().cep || "").replace(/\D/g, "");
  if (cep.length !== 8) return;
  const itens = sacola.map((i) => ({ id: i.id, qtd: i.qtd }));
  const chave = `${cep}|${JSON.stringify(itens)}`;
  if (chave === cotacao.chave) return;
  cotacao = { chave, opcoes: [], carregando: true };
  renderizarEntregas();
  sb.functions.invoke("fretes", { body: { cep, itens } })
    .then(({ data }) => { if (cotacao.chave === chave) cotacao.opcoes = (data && data.opcoes) || []; })
    .catch(() => { /* fica a regra do painel */ })
    .finally(() => { if (cotacao.chave === chave) { cotacao.carregando = false; renderizarResumo(); } });
}
function opcoesEntrega() {
  const base = LojaConfig.opcoesEntrega(enderecoAtual(), subtotal(), !!(cupom && cupom.frete_gratis));
  if (!cotacao.opcoes.length) return base;
  const end = enderecoAtual();
  const gratis = !!(cupom && cupom.frete_gratis) || subtotal() >= LojaConfig.minimoFreteGratis(end);
  const cotadas = cotacao.opcoes.map((o, n) => ({
    id: o.id,
    nome: nomeCotado(o),
    detalhe: `Chega em até ${o.prazo} ${o.prazo === 1 ? "dia útil" : "dias úteis"}${n === 0 ? " · mais barato" : ""}`,
    valor: gratis && n === 0 ? 0 : o.preco,
  }));
  return [...cotadas, ...base.filter((o) => o.id === "motoboy" || o.id === "retirada")];
}
const entregaAtual = () => { const ops = opcoesEntrega(); return ops.find((o) => o.id === entregaEscolhida) || ops[0]; };
const valorFrete = () => Number(entregaAtual().valor) || 0;
const freteGratis = () => entregaAtual().valor === 0;
const textoFrete = (e = entregaAtual()) => (e.valor === 0 ? "Grátis" : e.valor == null ? "A combinar" : formatar(e.valor));
const porcentoPix = () => Math.max(0, Math.min(50, Number(LojaConfig.dados.pagamento.descontoPix) || 0));
const descontoPix = () => (metodo === "pix" ? Math.round((subtotal() - descontoAtual()) * porcentoPix()) / 100 : 0);
const totalAPagar = () => Math.round((subtotal() - descontoAtual() - descontoPix() + valorFrete()) * 100) / 100;
const qtdItens = () => sacola.reduce((s, i) => s + i.qtd, 0);

function parcelas(valor) {
  const n = Math.min(CONFIG.parcelasSemJuros, Math.floor(valor / CONFIG.parcelaMinima));
  return n >= 2 ? { n, valor: valor / n } : null;
}

function imagem(p) {
  return p.imagem
    ? `<img src="${esc(p.imagem)}" alt="${esc(p.nome)}">`
    : `<div class="marcador" style="--tom:${esc(p.tom)}" role="img" aria-label="${esc(p.nome)}"></div>`;
}

function renderizarItens() {
  const caixa = $("#ckItens");
  if (!sacola.length) {
    $(".ck-grade").classList.add("vazia");
    caixa.innerHTML = `
      <div class="ck-vazia">
        <p>Sua sacola está vazia.</p>
        <a class="btn btn-escuro" href="index.html#loja">Ver a vitrine</a>
      </div>`;
    return;
  }
  caixa.innerHTML = sacola.map((item, i) => {
    const p = produto(item.id);
    return `
      <div class="ck-item">
        <div class="ck-item-img">${imagem(p)}</div>
        <div class="ck-item-info">
          <p class="ck-item-nome">${esc(p.nome)}</p>
          <p class="ck-item-det">${item.tamanho !== "Único" ? `Tamanho: ${esc(item.tamanho)}` : "Tamanho único"}${item.cor ? ` · Cor: ${esc(item.cor)}` : ""}</p>
          <p class="ck-item-unit">${formatar(p.preco)}</p>
        </div>
        <div class="qtd">
          <button type="button" data-acao="menos" data-i="${i}" aria-label="Diminuir">−</button>
          <span>${item.qtd}</span>
          <button type="button" data-acao="mais" data-i="${i}" aria-label="Aumentar">+</button>
        </div>
        <div class="ck-item-total">
          <strong>${formatar(p.preco * item.qtd)}</strong>
          <button type="button" class="ck-remover" data-acao="remover" data-i="${i}" aria-label="Remover ${esc(p.nome)}">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>
          </button>
        </div>
      </div>`;
  }).join("");

  const minimo = LojaConfig.minimoFreteGratis(enderecoAtual());
  const falta = minimo - subtotal();
  $("#ckBarraFrete").style.width = `${minimo > 0 ? Math.min(100, (subtotal() / minimo) * 100) : 100}%`;
  $("#ckInfoFrete").textContent = falta > 0
    ? `Faltam ${formatar(falta)} para você ganhar frete grátis`
    : "Parabéns! Você ganhou frete grátis ✦";
}

function renderizarResumo() {
  const sub = subtotal();
  $("#ckResumoItens").innerHTML = sacola.map((item) => {
    const p = produto(item.id);
    return `
      <div class="ck-resumo-item">
        <div class="ck-resumo-img">${imagem(p)}<span>${item.qtd}</span></div>
        <div>
          <p>${esc(p.nome)}</p>
          <small>${item.tamanho !== "Único" ? `Tamanho: ${esc(item.tamanho)}` : "Tamanho único"}${item.cor ? ` · Cor: ${esc(item.cor)}` : ""}</small>
        </div>
        <strong>${formatar(p.preco * item.qtd)}</strong>
      </div>`;
  }).join("");

  $("#ckSubtotal").textContent = formatar(sub);
  $("#ckFrete").textContent = textoFrete();
  $("#ckFrete").classList.toggle("gratis", freteGratis());
  renderizarEntregas();
  $("#ckLinhaPix").hidden = !descontoPix();
  $("#ckDescontoPix").textContent = `− ${formatar(descontoPix())}`;
  const total = totalAPagar();
  $("#ckLinhaDesconto").hidden = !cupom;
  if (cupom) {
    $("#ckCupomNome").textContent = cupom.cupom;
    $("#ckDesconto").textContent = `− ${formatar(cupom.desconto)}`;
  }
  $("#ckFormCupom").hidden = !!cupom;
  $("#ckTotal").textContent = formatar(total);
  $("#ckTotalTopo").textContent = formatar(total);

  const parc = parcelas(total);
  $("#ckParcelas").textContent = parc ? `ou ${parc.n}x de ${formatar(parc.valor)} sem juros no cartão` : "";
  $("#ckTextoParcelas").textContent = parc
    ? `Em até ${parc.n}x de ${formatar(parc.valor)} sem juros`
    : "À vista no crédito";
  $("#ckResumoSacola").textContent =
    `${qtdItens()} ${qtdItens() === 1 ? "peça" : "peças"} · ${formatar(total)}`;
  const botaoPix = $("#ckGerarPix");
  if (botaoPix && !botaoPix.dataset.texto) botaoPix.textContent = `Gerar código Pix · ${formatar(total)}`;
}

/* ---------- Formas de entrega (padrão, motoboy, retirada) ---------- */
function renderizarEntregas() {
  const caixa = $("#ckOpcoesEntrega");
  if (!caixa) return;
  cotarFrete();
  if (cotacao.carregando) {
    const html = `<p class="ck-cotando"><span class="ck-girando"></span>Calculando o frete para o seu CEP…</p>`;
    if (caixa.dataset.html !== html) { caixa.innerHTML = html; caixa.dataset.html = html; }
    return;
  }
  const ops = opcoesEntrega();
  if (!ops.some((o) => o.id === entregaEscolhida)) entregaEscolhida = ops[0].id;
  const html = ops.map((o) => `
    <button type="button" class="ck-opcao ck-entrega ${o.id === entregaEscolhida ? "selecionada" : ""}" data-entrega="${o.id}" role="radio" aria-checked="${o.id === entregaEscolhida}">
      <span class="ck-radio"></span>
      <div><strong>${esc(o.nome)}</strong><small>${esc(o.detalhe)}</small></div>
      <span class="ck-opcao-valor ${o.valor === 0 ? "gratis" : ""}">${textoFrete(o)}</span>
    </button>`).join("");
  if (caixa.dataset.html !== html) { caixa.innerHTML = html; caixa.dataset.html = html; }
}

/* ---------- Cupom de desconto ---------- */
function avisoCupom(texto, ok = false) {
  const caixa = $("#ckCupomAviso");
  caixa.textContent = texto;
  caixa.hidden = !texto;
  caixa.classList.toggle("ok", ok);
}

// Confere o cupom no servidor (o desconto de verdade é sempre calculado lá)
async function aplicarCupom(codigo, { silencioso = false } = {}) {
  codigo = String(codigo || "").trim().toUpperCase();
  if (!codigo) return avisoCupom("Digite o código do cupom.");
  if (!usuario) {
    localStorage.setItem("mavelir-cupom", codigo);
    return avisoCupom("Entre na sua conta para usar o cupom. Ele fica guardado até lá ✦");
  }
  if (!sacola.length) return;
  const botao = $("#ckAplicarCupom");
  carregando(botao, true, "…");
  try {
    const r = await chamarPagamentos({ acao: "cupom", cupom: codigo, itens: itensDaSacola() });
    const mudou = !cupom || cupom.cupom !== r.cupom || cupom.desconto !== r.desconto;
    cupom = { cupom: r.cupom, desconto: r.desconto, frete_gratis: !!r.frete_gratis };
    localStorage.setItem("mavelir-cupom", r.cupom);
    if (mudou) aoMudarValor();
    avisoCupom(silencioso ? "" : `Cupom aplicado! Você economizou ${formatar(r.desconto)} ✦`, true);
  } catch (e) {
    const tinha = !!cupom;
    cupom = null;
    localStorage.removeItem("mavelir-cupom");
    if (tinha) aoMudarValor();
    $("#ckCupom").value = codigo;
    avisoCupom(e.message);
  } finally {
    carregando(botao, false);
    delete botao.dataset.texto;
    renderizarResumo();
  }
}

function removerCupom() {
  cupom = null;
  localStorage.removeItem("mavelir-cupom");
  $("#ckCupom").value = "";
  avisoCupom("");
  aoMudarValor();
  renderizarResumo();
}

// O valor mudou: o próximo pagamento vira um pedido novo e o cartão se ajusta ao valor
function aoMudarValor() {
  codigoPedido = null;
  pararPix();
  $("#ckPixResultado").hidden = true;
  $("#ckFormPix").hidden = false;
  if (metodo === "cartao") montarCartao();
}

function alterarQtd(i, delta) {
  sacola[i].qtd += delta;
  if (sacola[i].qtd <= 0) sacola.splice(i, 1);
  else if (sacola[i].qtd > 20) sacola[i].qtd = 20;
  salvarSacola();
  // A sacola mudou: a próxima tentativa vira um pedido novo, com o valor novo
  codigoPedido = null;
  pararPix();
  $("#ckPixResultado").hidden = true;
  $("#ckFormPix").hidden = false;
  renderizarItens();
  renderizarResumo();
  if (!sacola.length) abrirEtapa("sacola");
  // Cupom em porcentagem ou com valor mínimo: confere de novo com a sacola nova
  if (cupom && sacola.length) aplicarCupom(cupom.cupom, { silencioso: true });
}

/* ---------- Etapas ---------- */
function abrirEtapa(etapa, { rolar = true } = {}) {
  etapaAtual = etapa;
  const atual = ETAPAS.indexOf(etapa);
  ETAPAS.forEach((nome, i) => {
    const cartao = $(`[data-etapa="${nome}"]`);
    const feita = concluidas.has(nome) && i < atual;
    cartao.classList.toggle("ativa", nome === etapa);
    cartao.classList.toggle("feita", feita);
    cartao.classList.toggle("futura", i > atual);
    const editar = cartao.querySelector(".ck-editar");
    if (editar) editar.hidden = !feita;

    const nav = $(`[data-etapa-nav="${nome}"]`);
    nav.classList.toggle("ativa", nome === etapa);
    nav.classList.toggle("feita", feita);
  });
  if (etapa === "identificacao") prepararIdentificacao();
  if (etapa === "entrega") preencherEntrega();

  if (!rolar) return;
  const cartao = $(`[data-etapa="${etapa}"]`);
  const topo = cartao.getBoundingClientRect().top + scrollY - 90;
  if (Math.abs(scrollY - topo) > 40) scrollTo({ top: Math.max(0, topo), behavior: "smooth" });
}

function concluir(etapa, proxima) {
  concluidas.add(etapa);
  abrirEtapa(proxima);
}

/* ---------- Identificação ---------- */
function aviso(texto) {
  const caixa = $("#ckAvisoIdent");
  caixa.textContent = texto;
  caixa.hidden = !texto;
}

function prepararIdentificacao() {
  const logada = !!usuario;
  $("#ckSemLogin").hidden = logada;
  $("#ckFormIdent").hidden = !logada;
  if (!logada) return;
  const f = $("#ckFormIdent");
  const primeiro = (perfil?.nome || "").split(" ")[0];
  $("#ckOla").textContent = primeiro ? `Olá, ${primeiro}! Confira seus dados:` : "Confira seus dados:";
  f.nome.value = perfil?.nome || "";
  f.email.value = perfil?.email || usuario.email || "";
  f.telefone.value = mascaraTelefone(perfil?.telefone || "");
}

function trocarAba(aba) {
  $$(".ck-aba").forEach((b) => b.classList.toggle("ativo", b.dataset.abaCk === aba));
  $$("[data-conteudo-ck]").forEach((f) => (f.hidden = f.dataset.conteudoCk !== aba));
  aviso("");
}

function carregando(botao, sim, texto) {
  if (sim) { botao.dataset.texto = botao.textContent; botao.textContent = texto; }
  else if (botao.dataset.texto) botao.textContent = botao.dataset.texto;
  botao.disabled = sim;
}

async function entrar(e) {
  e.preventDefault();
  const f = e.target, botao = f.querySelector("[type=submit]");
  carregando(botao, true, "Entrando...");
  const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.senha.value });
  carregando(botao, false);
  if (error) return aviso(traduzir(error.message));
  f.reset();
  aviso("");
  await aoMudarSessao((await sb.auth.getSession()).data.session);
  prepararIdentificacao();
}

async function cadastrar(e) {
  e.preventDefault();
  const f = e.target, botao = f.querySelector("[type=submit]");
  carregando(botao, true, "Criando conta...");
  const { data, error } = await sb.auth.signUp({
    email: f.email.value.trim(),
    password: f.senha.value,
    options: {
      data: { nome: f.nome.value.trim(), telefone: f.telefone.value.trim(), aceita_promocoes: f.promocoes.checked },
      emailRedirectTo: location.origin + location.pathname,
    },
  });
  carregando(botao, false);
  if (error) return aviso(traduzir(error.message));
  if (!data.session) {
    f.reset();
    trocarAba("entrar");
    return aviso("Conta criada! Enviamos um e-mail de confirmação. Clique no link do e-mail: ele traz você de volta para cá com a sacola salva.");
  }
  await aoMudarSessao(data.session);
  prepararIdentificacao();
}

async function salvarIdentificacao(e) {
  e.preventDefault();
  const f = e.target, botao = f.querySelector("[type=submit]");
  const dados = { nome: f.nome.value.trim(), telefone: f.telefone.value.trim() };
  if (dados.telefone.replace(/\D/g, "").length < 10) return mostrarToast("Confira o celular com DDD");
  carregando(botao, true, "Salvando...");
  const { error } = await sb.from("perfis").update(dados).eq("id", usuario.id);
  carregando(botao, false);
  if (error) return mostrarToast("Não foi possível salvar. Tente novamente.");
  perfil = { ...perfil, ...dados };
  $("#ckResumoIdent").innerHTML =
    `<strong>${esc(dados.nome)}</strong><br>${esc(perfil.email || usuario.email)} · ${esc(dados.telefone)}`;
  concluir("identificacao", "entrega");
}

/* ---------- Entrega ---------- */
const CAMPOS_ENDERECO = ["cep", "rua", "numero", "complemento", "bairro", "cidade", "estado"];

function preencherEntrega() {
  const f = $("#ckFormEntrega");
  CAMPOS_ENDERECO.forEach((c) => {
    if (!f[c].value && perfil?.[c]) f[c].value = perfil[c];
  });
  f.cep.value = mascaraCep(f.cep.value);
  mostrarCidade();
}

function mostrarCidade() {
  const f = $("#ckFormEntrega");
  $("#ckCidade").textContent = f.cidade.value && f.estado.value ? `${f.cidade.value} / ${f.estado.value.toUpperCase()}` : "";
  renderizarResumo(); // a cidade pode liberar motoboy ou retirada
}

async function buscarCep() {
  const f = $("#ckFormEntrega");
  f.cep.value = mascaraCep(f.cep.value);
  const cep = f.cep.value.replace(/\D/g, "");
  if (cep.length !== 8) return;
  try {
    const d = await (await fetch(`https://viacep.com.br/ws/${cep}/json/`)).json();
    if (d.erro) { $("#ckCidade").textContent = "CEP não encontrado"; return; }
    f.rua.value = d.logradouro || f.rua.value;
    f.bairro.value = d.bairro || f.bairro.value;
    f.cidade.value = d.localidade || f.cidade.value;
    f.estado.value = d.uf || f.estado.value;
    mostrarCidade();
    (f.rua.value ? f.numero : f.rua).focus();
  } catch { /* sem internet: a cliente preenche à mão */ }
}

async function salvarEntrega(e) {
  e.preventDefault();
  const f = e.target, botao = f.querySelector("[type=submit]");
  const dados = {};
  CAMPOS_ENDERECO.forEach((c) => (dados[c] = f[c].value.trim() || null));
  dados.estado = (dados.estado || "").toUpperCase() || null;
  if ((dados.cep || "").replace(/\D/g, "").length !== 8) return mostrarToast("Confira o CEP");
  if (cotacao.carregando) return mostrarToast("Aguarde um instante: estamos calculando o frete.");
  carregando(botao, true, "Salvando...");
  const { error } = await sb.from("perfis").update(dados).eq("id", usuario.id);
  carregando(botao, false);
  if (error) return mostrarToast("Não foi possível salvar o endereço. Tente novamente.");
  perfil = { ...perfil, ...dados };
  $("#ckResumoEntrega").innerHTML =
    `<strong>${esc(dados.rua)}, ${esc(dados.numero)}${dados.complemento ? ` — ${esc(dados.complemento)}` : ""}</strong><br>` +
    `${esc(dados.bairro)} · ${esc(dados.cidade)}/${esc(dados.estado)} · CEP ${esc(dados.cep)}<br>` +
    `${esc(entregaAtual().nome)} · ${freteGratis() ? "Frete grátis" : entregaAtual().valor == null ? "Frete a combinar" : `Frete ${formatar(valorFrete())}`}`;
  concluir("entrega", "pagamento");
}

/* ---------- Pagamento ---------- */
const MOTIVOS_RECUSA = {
  cc_rejected_insufficient_amount: "O cartão não tem limite suficiente. Tente outro cartão ou pague com Pix.",
  cc_rejected_bad_filled_security_code: "O código de segurança (CVV) está incorreto. Confira e tente de novo.",
  cc_rejected_bad_filled_date: "A validade do cartão está incorreta. Confira e tente de novo.",
  cc_rejected_bad_filled_card_number: "O número do cartão está incorreto. Confira e tente de novo.",
  cc_rejected_bad_filled_other: "Algum dado do cartão está incorreto. Confira e tente de novo.",
  cc_rejected_call_for_authorize: "Seu banco precisa autorizar esta compra. Ligue para o banco ou use outro cartão.",
  cc_rejected_card_disabled: "Este cartão está bloqueado para compras online. Fale com o banco ou use outro cartão.",
  cc_rejected_duplicated_payment: "Você já fez um pagamento com este valor agora há pouco. Confira em \"Minha conta\".",
  cc_rejected_high_risk: "O pagamento foi recusado por segurança. Tente outro cartão ou pague com Pix.",
  cc_rejected_max_attempts: "Muitas tentativas com este cartão. Use outro cartão ou pague com Pix.",
};
const motivoRecusa = (d) => MOTIVOS_RECUSA[d] || "O pagamento não foi aprovado. Tente outro cartão ou pague com Pix.";

function avisoPagamento(texto) {
  const caixa = $("#ckAvisoPag");
  caixa.textContent = texto;
  caixa.hidden = !texto;
}

function escolherMetodo(m) {
  metodo = m;
  $$(".ck-pag").forEach((b) => {
    const sim = b.dataset.metodo === m;
    b.classList.toggle("selecionada", sim);
    b.setAttribute("aria-checked", sim);
  });
  avisoPagamento("");
  aquecido = false;
  aquecerPagamentos(); // garante a função acordada logo antes de pagar
  if (porcentoPix()) { aoMudarValor(); renderizarResumo(); } // o desconto do Pix muda o total
  $("#ckAreaPix").hidden = m !== "pix";
  $("#ckAreaCartao").hidden = m !== "cartao";
  if (m === "cartao") montarCartao();
}

async function chamarPagamentos(corpo) {
  const { data, error } = await sb.functions.invoke("pagamentos", { body: corpo });
  if (error) {
    let msg = "Não foi possível concluir. Tente novamente.";
    try { msg = (await error.context.json()).erro || msg; } catch { /* mantém a mensagem padrão */ }
    throw new Error(msg);
  }
  return data;
}

const itensDaSacola = () => sacola.map((i) => ({ id: i.id, tamanho: i.tamanho, cor: i.cor || null, qtd: i.qtd }));

/* ----- Cartão (formulário seguro do Mercado Pago dentro da página) ----- */
async function montarCartao() {
  const valor = totalAPagar();
  if (brickCartao && brickValor === valor) return;
  if (brickCartao) { await brickCartao.unmount().catch(() => {}); brickCartao = null; }
  if (!window.MercadoPago || !window.MP_PUBLIC_KEY) {
    $("#ckBrickCartao").innerHTML = `<p class="ck-texto">O pagamento com cartão está sendo configurado. Por enquanto, pague com Pix ou peça pelo WhatsApp.</p>`;
    return;
  }
  $("#ckBrickCartao").innerHTML = "";
  const mp = new MercadoPago(window.MP_PUBLIC_KEY, { locale: "pt-BR" });
  brickValor = valor;
  brickCartao = await mp.bricks().create("cardPayment", "ckBrickCartao", {
    initialization: {
      amount: valor,
      payer: { email: perfil?.email || usuario?.email || "" },
    },
    customization: {
      paymentMethods: { maxInstallments: CONFIG.mostrarJuros ? CONFIG.parcelasMax : CONFIG.parcelasSemJuros, minInstallments: 1 },
      visual: {
        hideFormTitle: true,
        texts: { formSubmit: `Pagar ${formatar(valor)}` },
        style: {
          theme: "default",
          customVariables: {
            baseColor: "#641f35",
            baseColorFirstVariant: "#8b3548",
            baseColorSecondVariant: "#a85d43",
            textPrimaryColor: "#24151a",
            textSecondaryColor: "#6f5a60",
            inputBackgroundColor: "#ffffff",
            formBackgroundColor: "#ffffff",
            outlinePrimaryColor: "#e5d8cc",
            buttonTextColor: "#f7f4ef",
            borderRadiusMedium: "8px",
            borderRadiusLarge: "999px",
            formPadding: "0px",
          },
        },
      },
    },
    callbacks: {
      onReady: () => {},
      onError: (e) => console.error("Mercado Pago", e),
      onSubmit: (dados) => pagarComCartao(dados),
    },
  });
}

async function pagarComCartao(dados) {
  avisoPagamento("");
  try {
    const r = await chamarPagamentos({
      acao: "pagar",
      metodo: "cartao",
      entrega: entregaAtual().id,
      codigo: codigoPedido,
      itens: itensDaSacola(),
      cupom: cupom?.cupom,
      token: dados.token,
      payment_method_id: dados.payment_method_id,
      issuer_id: dados.issuer_id,
      installments: dados.installments,
      cpf: dados.payer?.identification?.number,
    });
    codigoPedido = r.codigo;
    if (window.Marketing) Marketing.salvarOrigem(r.codigo);
    if (r.status === "approved") return pedidoConfirmado(r.codigo, "cartao");
    avisoPagamento(motivoRecusa(r.detalhe));
    throw new Error("recusado");
  } catch (e) {
    if (e.message !== "recusado") avisoPagamento(e.message);
    $("#ckAvisoPag").scrollIntoView({ behavior: "smooth", block: "center" });
    throw e; // o formulário do Mercado Pago volta a ficar disponível para tentar de novo
  }
}

/* ----- Pix (QR Code na própria página) ----- */
function cpfValido(v) {
  const cpf = String(v || "").replace(/\D/g, "");
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;
  for (const tam of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < tam; i++) soma += Number(cpf[i]) * (tam + 1 - i);
    if (((soma * 10) % 11) % 10 !== Number(cpf[tam])) return false;
  }
  return true;
}

function mascaraCpf(v) {
  const d = String(v || "").replace(/\D/g, "").slice(0, 11);
  return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

async function gerarPix(e) {
  e.preventDefault();
  avisoPagamento("");
  const cpf = e.target.cpf.value;
  if (!cpfValido(cpf)) return avisoPagamento("Confira o CPF: ele precisa ser válido para gerar o Pix.");
  const botao = $("#ckGerarPix");
  carregando(botao, true, "Gerando seu código Pix…");
  try {
    const r = await chamarPagamentos({ acao: "pagar", metodo: "pix", entrega: entregaAtual().id, codigo: codigoPedido, itens: itensDaSacola(), cupom: cupom?.cupom, cpf });
    codigoPedido = r.codigo;
    if (window.Marketing) Marketing.salvarOrigem(r.codigo);
    if (r.status === "approved") return pedidoConfirmado(r.codigo, "pix");
    if (!r.pix) throw new Error("Não foi possível gerar o Pix. Tente novamente.");
    mostrarPix(r.codigo, r.pix.copia_cola, r.pix.qr_base64, r.pix.expira);
  } catch (err) {
    avisoPagamento(err.message);
  } finally {
    carregando(botao, false);
    delete botao.dataset.texto;
    renderizarResumo();
  }
}

function mostrarPix(codigo, copiaCola, qrBase64, expira) {
  codigoPedido = codigo;
  $("#ckFormPix").hidden = true;
  $("#ckPixResultado").hidden = false;
  $("#ckPixQr").src = `data:image/png;base64,${qrBase64}`;
  $("#ckPixCodigo").value = copiaCola;
  $("#ckPixStatus").textContent = "Aguardando o pagamento…";
  acompanharPix(codigo, expira ? new Date(expira) : null);
}

function pararPix() {
  clearInterval(timerPix);
  timerPix = null;
}

function acompanharPix(codigo, expira) {
  pararPix();
  let segundos = 0;
  const atualizarRelogio = () => {
    if (!expira) return;
    const falta = Math.max(0, Math.floor((expira - Date.now()) / 1000));
    $("#ckPixExpira").textContent = falta
      ? `O código vale por mais ${Math.floor(falta / 60)}:${String(falta % 60).padStart(2, "0")}`
      : "Este código expirou.";
    if (!falta) {
      pararPix();
      $("#ckPixStatus").textContent = "O tempo acabou. Gere um novo código Pix.";
      $("#ckFormPix").hidden = false;
      codigoPedido = null;
    }
  };
  atualizarRelogio();
  timerPix = setInterval(async () => {
    segundos++;
    atualizarRelogio();
    if (segundos % 5) return; // consulta a cada 5 segundos
    try {
      const r = await chamarPagamentos({ acao: "verificar", codigo });
      if (r.status === "pago") pedidoConfirmado(codigo, "pix");
    } catch { /* tenta de novo na próxima volta */ }
  }, 1000);
}

async function copiarPix() {
  const campo = $("#ckPixCodigo");
  try {
    await navigator.clipboard.writeText(campo.value);
  } catch {
    campo.select();
    document.execCommand("copy");
  }
  $("#ckPixCopiar").textContent = "Copiado ✓";
  setTimeout(() => ($("#ckPixCopiar").textContent = "Copiar"), 2500);
}

/* ----- Pedido confirmado ----- */
function pedidoConfirmado(codigo, forma) {
  try {
    if (window.Marketing) {
      Marketing.salvarOrigem(codigo);
      Marketing.evento("compra", { valor: sacola.length ? totalAPagar() : 0, codigo });
    }
  } catch { /* o rastreio nunca atrapalha a compra */ }
  pararPix();
  sacola = [];
  salvarSacola();
  localStorage.removeItem("mavelir-cupom");
  $("#ckSucessoCodigo").textContent = codigo;
  if (forma === "pix") {
    $("#ckSucessoTexto").textContent = "Recebemos seu Pix e já estamos preparando tudo com muito carinho. Você pode acompanhar o pedido em \"Minha conta\".";
  }
  $(".ck-grade").hidden = true;
  $(".ck-etapas").hidden = true;
  $("#ckSucesso").hidden = false;
  scrollTo({ top: 0, behavior: "smooth" });
}

// Link "Pagar agora" vindo de "Meus pedidos": reabre o Pix de um pedido pendente
async function abrirPedidoPendente(codigo) {
  const { data: p } = await sb.from("pedidos")
    .select("codigo, status, total, pix_copia_cola, pix_qr_base64, pix_expira")
    .eq("codigo", codigo).maybeSingle();
  if (!p) return;
  if (p.status === "pago") {
    $("#ckSucessoTexto").textContent = "Este pedido já está pago. Você pode acompanhar o envio em \"Minha conta\".";
    return pedidoConfirmado(p.codigo, "pix");
  }
  if (p.status === "aguardando_pagamento" && p.pix_copia_cola && new Date(p.pix_expira) > new Date()) {
    $(".ck-grade").classList.remove("vazia");
    ["sacola", "identificacao", "entrega"].forEach((e) => concluidas.add(e));
    $("#ckResumoSacola").textContent = `Pedido ${p.codigo} · ${formatar(Number(p.total))}`;
    abrirEtapa("pagamento", { rolar: false });
    escolherMetodo("pix");
    mostrarPix(p.codigo, p.pix_copia_cola, p.pix_qr_base64, p.pix_expira);
  }
}

/* ---------- Sessão ---------- */
async function aoMudarSessao(sessao) {
  usuario = sessao?.user ?? null;
  perfil = null;
  if (usuario) {
    aquecerPagamentos();
    const { data } = await sb.from("perfis").select("*").eq("id", usuario.id).single();
    perfil = data;
    aplicarCupomGuardado();
  } else if (cupom) {
    cupom = null; // saiu da conta: o cupom volta a ficar só guardado
    renderizarResumo();
  }
}

// "Acorda" a função de pagamento enquanto a cliente preenche os dados,
// para o Pix e o cartão responderem rápido na hora de pagar
let aquecido = false;
function aquecerPagamentos() {
  if (aquecido || !sb) return;
  aquecido = true;
  sb.functions.invoke("pagamentos", { body: { acao: "aquecer" } }).catch(() => {});
}

/* ---------- Máscaras e avisos ---------- */
function mascaraCep(v) {
  const d = String(v || "").replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}
function mascaraTelefone(v) {
  const d = String(v || "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").slice(0, 11);
  if (d.length < 3) return d;
  if (d.length < 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  const meio = d.length === 11 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, meio)}-${d.slice(meio)}`;
}

let tempoToast;
function mostrarToast(texto) {
  const t = $("#toast");
  t.textContent = texto;
  t.classList.add("visivel");
  clearTimeout(tempoToast);
  tempoToast = setTimeout(() => t.classList.remove("visivel"), 2800);
}

/* ---------- Início ---------- */
async function iniciar() {
  if (window.aplicarVitrine) { try { await window.aplicarVitrine(); } catch (e) { console.warn(e); } }
  if (window.catalogoPronto) await window.catalogoPronto;
  carregarSacola();
  if (window.Marketing && sacola.length) Marketing.evento("checkout", { valor: subtotal() });
  const cupomNaUrl = new URLSearchParams(location.search).get("cupom");
  if (cupomNaUrl) localStorage.setItem("mavelir-cupom", cupomNaUrl.trim().toUpperCase().slice(0, 30));
  $("#faixaParcelas").textContent = `${CONFIG.parcelasSemJuros}x sem juros`;
  $("#faixaFrete").textContent = formatar(CONFIG.freteGratisAcima).replace(",00", "");
  $("#ckWhats").href = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent("Olá, MAVÉLIR! Tenho uma dúvida sobre minha compra.")}`;

  renderizarItens();
  renderizarResumo();
  abrirEtapa("sacola", { rolar: false });

  if (!sb) {
    $("#ckIrIdentificacao").textContent = "Finalizar pelo WhatsApp na loja";
    $("#ckIrIdentificacao").addEventListener("click", () => (location.href = "index.html"));
    return;
  }

  $("#ckItens").addEventListener("click", (e) => {
    const b = e.target.closest("[data-acao]");
    if (!b) return;
    const i = Number(b.dataset.i);
    if (b.dataset.acao === "mais") alterarQtd(i, 1);
    if (b.dataset.acao === "menos") alterarQtd(i, -1);
    if (b.dataset.acao === "remover") alterarQtd(i, -sacola[i].qtd);
  });
  $("#ckIrIdentificacao").addEventListener("click", () => {
    if (!sacola.length) return;
    concluir("sacola", "identificacao");
  });
  $$("[data-editar]").forEach((b) => b.addEventListener("click", () => abrirEtapa(b.dataset.editar)));
  $$(".ck-aba").forEach((b) => b.addEventListener("click", () => trocarAba(b.dataset.abaCk)));
  $("#ckFormEntrar").addEventListener("submit", entrar);
  $("#ckFormCadastrar").addEventListener("submit", cadastrar);
  $("#ckFormIdent").addEventListener("submit", salvarIdentificacao);
  $("#ckFormEntrega").addEventListener("submit", salvarEntrega);
  $("#ckFormEntrega").cep.addEventListener("input", buscarCep);
  $("#ckFormEntrega").estado.addEventListener("input", mostrarCidade);
  $("#ckFormEntrega").cidade.addEventListener("input", mostrarCidade);
  $$("input[type=tel]").forEach((c) => c.addEventListener("input", () => (c.value = mascaraTelefone(c.value))));
  $$(".ck-pag").forEach((b) => b.addEventListener("click", () => escolherMetodo(b.dataset.metodo)));
  $("#ckOpcoesEntrega").addEventListener("click", (e) => {
    const b = e.target.closest("[data-entrega]");
    if (!b || b.dataset.entrega === entregaEscolhida) return;
    entregaEscolhida = b.dataset.entrega;
    aoMudarValor();
    renderizarItens();
    renderizarResumo();
  });
  if (porcentoPix()) $("#ckTextoPix").textContent = `Aprovação na hora · ${porcentoPix()}% de desconto`;
  $("#ckFormPix").addEventListener("submit", gerarPix);
  $("#ckFormPix").cpf.addEventListener("input", (e) => (e.target.value = mascaraCpf(e.target.value)));
  $("#ckPixCopiar").addEventListener("click", copiarPix);
  $("#ckFormCupom").addEventListener("submit", (e) => { e.preventDefault(); aplicarCupom($("#ckCupom").value); });
  $("#ckCupom").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase(); avisoCupom(""); });
  $("#ckRemoverCupom").addEventListener("click", removerCupom);
  $("#ckSair").addEventListener("click", async () => {
    await sb.auth.signOut();
    await aoMudarSessao(null);
    prepararIdentificacao();
  });
  $("#ckResumoAbrir").addEventListener("click", () => {
    const aberto = $(".ck-resumo").classList.toggle("aberto");
    $("#ckResumoAbrir").setAttribute("aria-expanded", aberto);
  });

  const { data } = await sb.auth.getSession();
  await aoMudarSessao(data.session);
  // Voltou pelo link de confirmação do e-mail: já segue para a identificação
  if (usuario && veioDoEmail && sacola.length) concluir("sacola", "identificacao");
  const pedidoNaUrl = new URLSearchParams(location.search).get("pedido");
  if (usuario && pedidoNaUrl) await abrirPedidoPendente(pedidoNaUrl);
  if (etapaAtual === "identificacao") prepararIdentificacao();
  // Cupom guardado, ainda sem login: avisa que ele entra depois de entrar na conta
  const cupomGuardado = localStorage.getItem("mavelir-cupom");
  if (cupomGuardado && sacola.length && !usuario) {
    $("#ckCupom").value = cupomGuardado;
    avisoCupom("Entre na sua conta para usar o cupom. Ele fica guardado até lá ✦");
  }
}

// Aplica sozinho o cupom guardado (de "Meus cupons" ou de um link ?cupom=CODIGO)
function aplicarCupomGuardado() {
  if (!usuario || cupom || !sacola.length || new URLSearchParams(location.search).get("pedido")) return;
  const guardado = localStorage.getItem("mavelir-cupom");
  if (!guardado) return;
  $("#ckCupom").value = guardado;
  aplicarCupom(guardado);
}

document.addEventListener("DOMContentLoaded", iniciar);
