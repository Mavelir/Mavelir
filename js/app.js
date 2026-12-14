/* =========================================================
   MAVÉLIR — Funcionamento da loja (vitrine, busca, sacola)
   Normalmente você não precisa mexer aqui: os produtos e as
   configurações ficam em js/produtos.js.
   ========================================================= */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const formatar = (valor) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Remove acentos e deixa minúsculo, para a busca achar "calca" em "Calça"
const normalizar = (texto) =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const NOMES_CATEGORIA = {
  vestidos: "Vestidos",
  blusas: "Blusas",
  "calcas-saias": "Calças & Saias",
  conjuntos: "Conjuntos",
  bolsas: "Bolsas",
  bijuterias: "Joias & Bijus",
  complementos: "Óculos, Lenços & Cintos",
};

const TITULOS_FILTRO = {
  todos: "Nossa vitrine",
  roupas: "Roupas",
  acessorios: "Acessórios",
  novidades: "Lançamentos",
  promocoes: "Promoções",
  ...NOMES_CATEGORIA,
};

let filtroAtual = "todos";
let ordemAtual = "padrao";
let termoBusca = "";
let produtoAberto = null;
let tamanhoEscolhido = null;
let corEscolhida = null;

const escHTML = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nomeCor = (c, i) => (c && c.nome) || `Cor ${i + 1}`;
const ICONE_SACOLA = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1 12.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 20.5z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/></svg>`;
// Texto do item: "Tam. M · Preto"
const detalheItem = (item) => [item.tamanho && item.tamanho !== "Único" ? `Tam. ${item.tamanho}` : "", item.cor || ""].filter(Boolean).join(" · ");
let sacola = carregarSacola();

const linkWhats = (texto = "") =>
  `https://wa.me/${CONFIG.whatsapp}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;

/* ---------- Pedaços de HTML reutilizados ---------- */
function imagemHTML(p) {
  if (p.imagem) {
    return `<img src="${p.imagem}" alt="${p.nome}" loading="lazy">`;
  }
  return `<div class="marcador" style="--tom:${p.tom}" role="img" aria-label="${p.nome}"></div>`;
}

function precoHTML(p) {
  const antigo = p.precoAntigo ? `<span class="preco-antigo">${formatar(p.precoAntigo)}</span>` : "";
  return `${antigo}${formatar(p.preco)}`;
}

function parcelasTexto(valor) {
  const n = Math.min(CONFIG.parcelasSemJuros, Math.floor(valor / CONFIG.parcelaMinima));
  return n >= 2 ? `ou ${n}x de ${formatar(valor / n)} sem juros` : "";
}

/* ---------- Vitrine ---------- */
function produtosFiltrados() {
  const termo = normalizar(termoBusca.trim());

  let lista = PRODUTOS.filter((p) => {
    if (termo) {
      const alvo = normalizar(`${p.nome} ${p.descricao} ${NOMES_CATEGORIA[p.categoria] || ""}`);
      if (!termo.split(/\s+/).every((palavra) => alvo.includes(palavra))) return false;
    }
    if (filtroAtual === "todos") return true;
    if (filtroAtual === "novidades") return p.novo;
    if (filtroAtual === "promocoes") return !!p.precoAntigo;
    if (filtroAtual === "roupas" || filtroAtual === "acessorios") return p.grupo === filtroAtual;
    return p.categoria === filtroAtual;
  });

  if (ordemAtual === "menor") lista.sort((a, b) => a.preco - b.preco);
  if (ordemAtual === "maior") lista.sort((a, b) => b.preco - a.preco);
  if (ordemAtual === "nome") lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return lista;
}

function renderizarVitrine() {
  const lista = produtosFiltrados();
  const grade = $("#gradeProdutos");

  $("#tituloVitrine").textContent = termoBusca.trim()
    ? `Resultados para “${termoBusca.trim()}”`
    : TITULOS_FILTRO[filtroAtual] || "Nossa vitrine";
  $("#contagem").textContent = `${lista.length} ${lista.length === 1 ? "produto" : "produtos"}`;

  if (!lista.length) {
    grade.innerHTML = `<p class="vazio">Nenhum produto encontrado. Tente outra palavra ou categoria.</p>`;
    return;
  }

  grade.innerHTML = lista.map((p) => {
    let selo = "";
    const semEstoque = esgotado(p);
    if (semEstoque) {
      selo = `<span class="selo selo-esgotado">Esgotado</span>`;
    } else if (p.precoAntigo) {
      const desconto = Math.round((1 - p.preco / p.precoAntigo) * 100);
      selo = `<span class="selo selo-promo">-${desconto}%</span>`;
    } else if (p.novo) {
      selo = `<span class="selo">Novo</span>`;
    }

    const unico = p.tamanhos.length === 1;
    const botoesTam = p.tamanhos.map((t) => `<button class="tam-rapido" data-tam="${escHTML(t)}" ${qtdEstoque(p, t) <= 0 ? "disabled title=\"Esgotado\"" : ""}>${escHTML(t)}</button>`).join("");

    return `
      <article class="produto ${semEstoque ? "produto-esgotado" : ""}" data-id="${p.id}">
        <div class="produto-imagem">
          ${selo}
          ${imagemHTML(p)}
          ${p.imagens && p.imagens[1] ? `<img class="imagem-hover" src="${p.imagens[1]}" alt="" loading="lazy">` : ""}
          <div class="rapido" data-id="${p.id}" ${unico ? `data-unico="${escHTML(p.tamanhos[0])}"` : ""} ${semEstoque ? "hidden" : ""}>
            <div class="rapido-passo1" ${unico ? "hidden" : ""}>
              <p class="rapido-titulo">Compra rápida</p>
              <div class="rapido-tams">${botoesTam}</div>
            </div>
            <div class="rapido-passo2" hidden></div>
          </div>
        </div>
        <h3 class="produto-nome">${p.nome}</h3>
        <p class="produto-preco">${precoHTML(p)}</p>
        <p class="parcelas">${parcelasTexto(p.preco)}</p>
      </article>`;
  }).join("");
  // Tamanho único: a compra rápida já começa na escolha da cor
  grade.querySelectorAll(".rapido[data-unico]").forEach(rapidoReiniciar);
}

function aplicarFiltro(filtro, { limparBusca = true } = {}) {
  sairDoProduto({ restaurar: false });
  filtroAtual = filtro;
  if (limparBusca && termoBusca) {
    termoBusca = "";
    $("#busca").value = "";
  }
  $$(".filtro").forEach((b) => b.classList.toggle("ativo", b.dataset.filtro === filtro));
  renderizarVitrine();
}

/* ---------- Abrir / fechar painéis ---------- */
function mostrarFundo(sim) {
  $("#fundoEscuro").classList.toggle("visivel", sim);
  document.body.style.overflow = sim ? "hidden" : "";
}

function abrirProduto(id, historico = true) {
  const p = PRODUTOS.find((x) => x.id === id);
  if (!p) return;
  produtoAberto = p;
  const disponiveis = p.tamanhos.filter((t) => qtdEstoque(p, t) > 0);
  tamanhoEscolhido = p.tamanhos.length === 1 && disponiveis.length ? p.tamanhos[0] : null;

  // Fotos: a primeira grande e as outras em miniatura
  const fotos = p.imagens && p.imagens.length ? p.imagens : [];
  $("#modalImagem").innerHTML = fotos.length > 1
    ? `<img id="fotoPrincipal" src="${fotos[0]}" alt="${p.nome}">
       <div class="miniaturas">${fotos.map((f, i) =>
         `<button class="miniatura ${i === 0 ? "ativa" : ""}" data-foto="${f}" aria-label="Foto ${i + 1}"><img src="${f}" alt=""></button>`).join("")}</div>`
    : imagemHTML(p);

  // Cores e medidas da peça
  const cores = p.cores || [];
  corEscolhida = cores.length === 1 ? nomeCor(cores[0], 0) : null;
  $("#modalCores").hidden = !cores.length;
  $("#modalCores").innerHTML = cores.length
    ? `<p class="rotulo">${cores.length === 1 ? "Cor" : "Cores disponíveis"}</p>
       <div class="cores">${cores.map((c, i) =>
         `<button type="button" class="cor ${cores.length === 1 ? "ativo" : ""}" data-cor="${escHTML(nomeCor(c, i))}"><span class="cor-bolinha" style="background:${escHTML(c.hex || "#ccc")}"></span>${escHTML(nomeCor(c, i))}</button>`).join("")}</div>`
    : "";
  $("#modalMedidasProduto").hidden = !p.medidas;
  $("#modalMedidasProduto").innerHTML = p.medidas
    ? `<p class="rotulo">Medidas da peça</p><p class="medidas-texto"></p>` : "";
  if (p.medidas) $("#modalMedidasProduto .medidas-texto").textContent = p.medidas;

  const semEstoque = !disponiveis.length;
  $("#btnComprar").disabled = semEstoque;
  $("#btnAdicionar").disabled = semEstoque;
  $("#btnComprar").textContent = semEstoque ? "Esgotado" : "Comprar agora";
  $("#modalCategoria").textContent = NOMES_CATEGORIA[p.categoria] || "";
  $("#modalNome").textContent = p.nome;
  $("#modalPreco").innerHTML = precoHTML(p);
  $("#modalParcelas").textContent = [parcelasTexto(p.preco), window.LojaConfig ? LojaConfig.jurosTexto(p.preco) : ""].filter(Boolean).join(" · ");
  $("#modalDesc").textContent = p.descricao;
  $("#avisoTamanho").classList.remove("visivel");
  $("#medidas").classList.remove("aberto");
  if (window.GuiaMedidas) {
    GuiaMedidas.definirRoupa(p.roupaIlustrativa);
    GuiaMedidas.mostrarTamanho(tamanhoEscolhido || "M", false);
  }
  if (window.Avaliacoes) Avaliacoes.mostrar(p);
  $("#linkMedidas").style.display = p.grupo === "roupas" ? "" : "none";
  $("#modalTamanhos").innerHTML = p.tamanhos.map((t) => {
    const qtd = qtdEstoque(p, t);
    const titulo = qtd <= 0 ? "Esgotado" : qtd <= 2 ? `Últimas ${qtd} peças` : "";
    return `<button class="tamanho ${t === tamanhoEscolhido ? "ativo" : ""}" data-tam="${t}" ${qtd <= 0 ? "disabled" : ""} ${titulo ? `title="${titulo}"` : ""}>${t}</button>`;
  }).join("");
  $("#modalWhats").href = linkWhats(`Olá! Tenho uma dúvida sobre o produto "${p.nome}".`);

  // O produto abre como uma página própria (endereço #produto-ID, o "voltar" do navegador funciona)
  fecharSacola();
  if (!document.body.classList.contains("vendo-produto")) rolagemVitrine = window.scrollY;
  document.body.classList.add("vendo-produto");
  $("#modalProduto").classList.add("visivel");
  document.title = `${p.nome} — MAVÉLIR`;
  if (historico) history.pushState({ produto: id }, "", `#produto-${id}`);
  window.scrollTo({ top: 0, behavior: "instant" });
}

let rolagemVitrine = 0;
let tituloOriginal = document.title;
// Sai da página do produto e volta para a loja
function sairDoProduto({ restaurar = true } = {}) {
  if (!document.body.classList.contains("vendo-produto")) return;
  document.body.classList.remove("vendo-produto");
  $("#modalProduto").classList.remove("visivel");
  document.title = tituloOriginal;
  produtoAberto = null;
  if (location.hash.startsWith("#produto-")) history.replaceState(null, "", location.pathname + location.search);
  if (restaurar) window.scrollTo({ top: rolagemVitrine, behavior: "instant" });
}
function voltarParaVitrine() {
  if (history.state && history.state.produto) history.back(); // o "popstate" cuida do resto
  else { sairDoProduto({ restaurar: false }); $("#loja").scrollIntoView({ behavior: "instant" }); }
}
// Mantido por compatibilidade: o produto não é mais uma janela, então não há o que fechar
function fecharProduto() {}

function abrirSacola() {
  $("#sacola").classList.add("visivel");
  mostrarFundo(true);
}

function fecharSacola() {
  $("#sacola").classList.remove("visivel");
  mostrarFundo(false);
}

/* ---------- Sacola ---------- */
function carregarSacola() {
  try {
    return JSON.parse(localStorage.getItem("mavelir-sacola")) || [];
  } catch {
    return [];
  }
}

function salvarSacola() {
  localStorage.setItem("mavelir-sacola", JSON.stringify(sacola));
}

function adicionar(produto, tamanho, cor = null) {
  cor = cor || null;
  const existente = sacola.find((i) => i.id === produto.id && i.tamanho === tamanho && (i.cor || null) === cor);
  const limite = qtdEstoque(produto, tamanho);
  const jaNaSacola = sacola.filter((i) => i.id === produto.id && i.tamanho === tamanho).reduce((s, i) => s + i.qtd, 0);
  if (jaNaSacola + 1 > limite) {
    mostrarToast(limite <= 0 ? "Esse tamanho está esgotado" : `Temos só ${limite} peça${limite > 1 ? "s" : ""} desse tamanho`);
    return;
  }
  if (existente) existente.qtd += 1;
  else sacola.push(cor ? { id: produto.id, tamanho, cor, qtd: 1 } : { id: produto.id, tamanho, qtd: 1 });

  salvarSacola();
  renderizarSacola();
  const det = detalheItem({ tamanho, cor });
  mostrarToast(`${produto.nome}${det ? ` (${det})` : ""} adicionado à sacola`);
  const contador = $("#contador");
  contador.classList.remove("pulsar");
  void contador.offsetWidth;
  contador.classList.add("pulsar");
}

function adicionarDoModal(irParaSacola) {
  if (!produtoAberto) return;
  if (!tamanhoEscolhido) {
    $("#avisoTamanho").textContent = "Escolha um tamanho";
    $("#avisoTamanho").classList.add("visivel");
    return;
  }
  if ((produtoAberto.cores || []).length && !corEscolhida) {
    $("#avisoTamanho").textContent = "Escolha uma cor";
    $("#avisoTamanho").classList.add("visivel");
    return;
  }
  adicionar(produtoAberto, tamanhoEscolhido, corEscolhida);
  if (irParaSacola) abrirSacola();
  else fecharProduto();
}

function alterarQtd(indice, delta) {
  if (delta > 0) {
    const item = sacola[indice];
    const p = PRODUTOS.find((x) => x.id === item.id);
    const limite = p ? qtdEstoque(p, item.tamanho) : Infinity;
    const jaNaSacola = sacola.filter((i) => i.id === item.id && i.tamanho === item.tamanho).reduce((s, i) => s + i.qtd, 0);
    if (jaNaSacola + delta > limite) {
      mostrarToast(`Temos só ${limite} peça${limite > 1 ? "s" : ""} desse tamanho`);
      return;
    }
  }
  sacola[indice].qtd += delta;
  if (sacola[indice].qtd <= 0) sacola.splice(indice, 1);
  salvarSacola();
  renderizarSacola();
}

function totalSacola() {
  return sacola.reduce((soma, item) => {
    const p = PRODUTOS.find((x) => x.id === item.id);
    return p ? soma + p.preco * item.qtd : soma;
  }, 0);
}

function renderizarSacola() {
  // Remove itens de produtos que não existem mais no catálogo
  sacola = sacola.filter((i) => PRODUTOS.some((p) => p.id === i.id));

  const qtdTotal = sacola.reduce((s, i) => s + i.qtd, 0);
  $("#contador").textContent = qtdTotal;

  const caixa = $("#sacolaItens");
  if (!sacola.length) {
    caixa.innerHTML = `<p class="sacola-vazia">Sua sacola está vazia.<br>Que tal dar uma olhada na vitrine?</p>`;
  } else {
    caixa.innerHTML = sacola.map((item, i) => {
      const p = PRODUTOS.find((x) => x.id === item.id);
      return `
        <div class="item">
          <div class="item-imagem">${imagemHTML(p)}</div>
          <div>
            <p class="item-nome">${p.nome}</p>
            <p class="item-tam">${item.tamanho !== "Único" ? `Tamanho: ${escHTML(item.tamanho)}` : "Tamanho único"}${item.cor ? ` · Cor: ${escHTML(item.cor)}` : ""}</p>
            <div class="qtd">
              <button data-acao="menos" data-i="${i}" aria-label="Diminuir">−</button>
              <span>${item.qtd}</span>
              <button data-acao="mais" data-i="${i}" aria-label="Aumentar">+</button>
            </div>
          </div>
          <div class="item-direita">
            <span class="item-preco">${formatar(p.preco * item.qtd)}</span>
            <button class="remover" data-acao="remover" data-i="${i}">Remover</button>
          </div>
        </div>`;
    }).join("");
  }

  const total = totalSacola();
  $("#subtotal").textContent = formatar(total);
  $("#sacolaParcelas").textContent = parcelasTexto(total);

  const falta = CONFIG.freteGratisAcima - total;
  $("#barraFrete").style.width = `${Math.min(100, (total / CONFIG.freteGratisAcima) * 100)}%`;
  $("#infoFrete").textContent = !sacola.length
    ? `Frete grátis em compras acima de ${formatar(CONFIG.freteGratisAcima)}`
    : falta > 0
      ? `Faltam ${formatar(falta)} para você ganhar frete grátis`
      : "Parabéns! Você ganhou frete grátis ✦";
}

/* ---------- Compra rápida: tamanho → cor → ícone da sacola ---------- */
function rapidoPasso2(caixa, p, tam) {
  caixa.dataset.tam = tam;
  const cores = p.cores || [];
  if (cores.length === 1) caixa.dataset.cor = nomeCor(cores[0], 0);
  const cor = caixa.dataset.cor || "";
  const unico = caixa.dataset.unico != null;
  const pronto = !cores.length || cor;
  caixa.classList.add("escolhendo");
  caixa.querySelector(".rapido-passo1").hidden = true;
  const passo2 = caixa.querySelector(".rapido-passo2");
  passo2.hidden = false;
  passo2.innerHTML = `
    <p class="rapido-titulo">${pronto ? "Adicionar à sacola?" : "Escolha a cor"}</p>
    <div class="rapido-linha">
      ${unico ? "" : `<button type="button" class="rapido-voltar" title="Trocar tamanho">‹ ${escHTML(tam)}</button>`}
      ${cores.length ? `<div class="rapido-cores">${cores.map((c, i) => {
        const n = nomeCor(c, i);
        return `<button type="button" class="cor-rapida ${n === cor ? "ativo" : ""}" data-cor="${escHTML(n)}" title="${escHTML(n)}" aria-label="${escHTML(n)}"><span style="background:${escHTML(c.hex || "#ccc")}"></span></button>`;
      }).join("")}</div>` : ""}
      <button type="button" class="rapido-add ${pronto ? "pronto" : ""}" aria-label="Adicionar à sacola" title="Adicionar à sacola">${ICONE_SACOLA}</button>
    </div>
    ${cor ? `<p class="rapido-cor-nome">${escHTML(cor)}</p>` : ""}`;
}
function rapidoReiniciar(caixa) {
  caixa.removeAttribute("data-cor");
  caixa.classList.remove("escolhendo");
  if (caixa.dataset.unico != null) {
    // Tamanho único: já começa no passo da cor
    const p = PRODUTOS.find((x) => x.id === Number(caixa.dataset.id));
    if (p) { rapidoPasso2(caixa, p, caixa.dataset.unico); caixa.classList.remove("escolhendo"); }
    return;
  }
  caixa.removeAttribute("data-tam");
  caixa.querySelector(".rapido-passo1").hidden = false;
  const passo2 = caixa.querySelector(".rapido-passo2");
  passo2.hidden = true;
  passo2.innerHTML = "";
}

async function finalizarPedido() {
  if (!sacola.length) {
    mostrarToast("Sua sacola está vazia");
    return;
  }

  // Se a cliente estiver logada, o pedido também fica salvo no histórico dela
  let registro = null;
  let janela = null;
  if (typeof Conta !== "undefined" && Conta.ativo && Conta.logada()) {
    janela = window.open("", "_blank"); // abre já, para o navegador não bloquear
    registro = await Conta.registrarWhatsapp();
  }

  const nome = registro?.nome || $("#nomeCliente").value.trim();
  const linhas = sacola.map((item) => {
    const p = PRODUTOS.find((x) => x.id === item.id);
    return `• ${item.qtd}x ${p.nome}${detalheItem(item) ? ` (${detalheItem(item)})` : ""} — ${formatar(p.preco * item.qtd)}`;
  });
  const total = totalSacola();
  const frete = total >= CONFIG.freteGratisAcima ? "Frete grátis" : "Frete a combinar";

  const mensagem =
    `Olá, MAVÉLIR! ${nome ? `Meu nome é ${nome} e ` : ""}gostaria de fazer este pedido:\n\n` +
    `${linhas.join("\n")}\n\n` +
    `Subtotal: ${formatar(total)}\n${frete}` +
    (registro?.codigo ? `\n\nCódigo do pedido: ${registro.codigo}` : "");

  if (janela) janela.location.href = linkWhats(mensagem);
  else window.open(linkWhats(mensagem), "_blank");
}

/* ---------- Aviso rápido ---------- */
let tempoToast;
function mostrarToast(texto) {
  const t = $("#toast");
  t.textContent = texto;
  t.classList.add("visivel");
  clearTimeout(tempoToast);
  tempoToast = setTimeout(() => t.classList.remove("visivel"), 2400);
}

/* ---------- Eventos ---------- */
async function iniciar() {
  $("#gradeProdutos").innerHTML = `<p class="vazio">Carregando produtos…</p>`;
  // Configurações do painel (avisos, banner, menu, contato…) antes de ligar os botões
  if (window.aplicarVitrine) { try { await window.aplicarVitrine(); } catch (e) { console.warn(e); } }

  // Busca
  $("#busca").addEventListener("input", (e) => {
    termoBusca = e.target.value;
    aplicarFiltro("todos", { limparBusca: false });
  });
  $("#formBusca").addEventListener("submit", (e) => {
    e.preventDefault();
    $("#busca").blur();
    $("#loja").scrollIntoView({ behavior: "smooth" });
  });

  // Filtros e ordenação
  $("#filtros").addEventListener("click", (e) => {
    const b = e.target.closest(".filtro");
    if (b) aplicarFiltro(b.dataset.filtro);
  });
  $("#ordenar").addEventListener("change", (e) => {
    ordemAtual = e.target.value;
    renderizarVitrine();
  });

  // Círculos de categoria
  $$(".cat-circulo").forEach((c) =>
    c.addEventListener("click", () => {
      aplicarFiltro(c.dataset.categoria);
      $("#loja").scrollIntoView({ behavior: "smooth" });
    })
  );

  // Links do menu e do banner que filtram a vitrine
  $$("[data-filtro-link]").forEach((a) =>
    a.addEventListener("click", () => {
      aplicarFiltro(a.dataset.filtroLink);
      fecharCategorias();
    })
  );

  // Painel "Categorias" do menu
  const menuCat = $("#menuCategorias");
  const abrirCategorias = (sim) => {
    menuCat.classList.toggle("aberto", sim);
    $("#btnCategorias").setAttribute("aria-expanded", sim);
  };
  window.fecharCategorias = () => abrirCategorias(false);
  $("#btnCategorias").addEventListener("click", (e) => {
    e.stopPropagation();
    abrirCategorias(!menuCat.classList.contains("aberto"));
  });
  // No computador, abre ao passar o mouse
  const temMouse = window.matchMedia("(hover: hover) and (min-width: 761px)");
  menuCat.addEventListener("mouseenter", () => temMouse.matches && abrirCategorias(true));
  menuCat.addEventListener("mouseleave", () => temMouse.matches && abrirCategorias(false));
  document.addEventListener("click", (e) => {
    if (!menuCat.contains(e.target)) abrirCategorias(false);
  });

  // Vitrine: compra rápida ou abrir produto
  $("#gradeProdutos").addEventListener("click", (e) => {
    const caixa = e.target.closest(".rapido");
    if (caixa) {
      const p = PRODUTOS.find((x) => x.id === Number(caixa.dataset.id));
      if (!p) return;
      const tam = e.target.closest(".tam-rapido");
      if (tam) return rapidoPasso2(caixa, p, tam.dataset.tam);
      if (e.target.closest(".rapido-voltar")) return rapidoReiniciar(caixa);
      const cor = e.target.closest(".cor-rapida");
      if (cor) {
        caixa.dataset.cor = cor.dataset.cor;
        return rapidoPasso2(caixa, p, caixa.dataset.tam);
      }
      if (e.target.closest(".rapido-add")) {
        if ((p.cores || []).length && !caixa.dataset.cor) return mostrarToast("Escolha uma cor");
        adicionar(p, caixa.dataset.tam, caixa.dataset.cor || null);
        rapidoReiniciar(caixa);
      }
      return;
    }
    const card = e.target.closest(".produto");
    if (card) abrirProduto(Number(card.dataset.id));
  });

  // Ao tirar o mouse do produto, a compra rápida volta ao começo
  $("#gradeProdutos").addEventListener("mouseleave", (e) => {
    if (!e.target.classList || !e.target.classList.contains("produto")) return;
    const caixa = e.target.querySelector(".rapido.escolhendo");
    if (caixa) rapidoReiniciar(caixa);
  }, true);

  // Janela do produto
  $("#modalCores").addEventListener("click", (e) => {
    const b = e.target.closest(".cor");
    if (!b) return;
    corEscolhida = b.dataset.cor;
    $$("#modalCores .cor").forEach((x) => x.classList.toggle("ativo", x === b));
    $("#avisoTamanho").classList.remove("visivel");
  });
  $("#modalTamanhos").addEventListener("click", (e) => {
    const b = e.target.closest(".tamanho");
    if (!b) return;
    tamanhoEscolhido = b.dataset.tam;
    if (window.GuiaMedidas) GuiaMedidas.mostrarTamanho(b.dataset.tam);
    $$(".tamanho").forEach((x) => x.classList.toggle("ativo", x === b));
    $("#avisoTamanho").classList.remove("visivel");
  });
  $("#linkMedidas").addEventListener("click", () => $("#medidas").classList.toggle("aberto"));
  $("#modalImagem").addEventListener("click", (e) => {
    const m = e.target.closest(".miniatura");
    if (!m) return;
    $("#fotoPrincipal").src = m.dataset.foto;
    $$(".miniatura").forEach((x) => x.classList.toggle("ativa", x === m));
  });
  $("#btnComprar").addEventListener("click", () => adicionarDoModal(true));
  $("#btnAdicionar").addEventListener("click", () => adicionarDoModal(false));
  $("#fecharModal").addEventListener("click", fecharProduto);

  // Sacola
  $("#btnSacola").addEventListener("click", abrirSacola);
  $("#fecharSacola").addEventListener("click", fecharSacola);
  $("#continuarComprando").addEventListener("click", fecharSacola);
  $("#sacolaItens").addEventListener("click", (e) => {
    const b = e.target.closest("[data-acao]");
    if (!b) return;
    const i = Number(b.dataset.i);
    if (b.dataset.acao === "mais") alterarQtd(i, 1);
    if (b.dataset.acao === "menos") alterarQtd(i, -1);
    if (b.dataset.acao === "remover") alterarQtd(i, -sacola[i].qtd);
  });
  $("#btnFinalizar").addEventListener("click", finalizarPedido);

  // Fechar com fundo escuro ou tecla Esc
  $("#fundoEscuro").addEventListener("click", () => { fecharProduto(); fecharSacola(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { fecharProduto(); fecharSacola(); fecharCategorias(); }
  });

  // Menu no celular
  $("#btnMenu").addEventListener("click", () => $("#menu").classList.toggle("aberto"));
  $$("#menu a").forEach((a) => a.addEventListener("click", () => $("#menu").classList.remove("aberto")));

  // Newsletter (por enquanto só mostra uma mensagem)
  $("#formNews").addEventListener("submit", (e) => {
    e.preventDefault();
    $("#msgNews").textContent = "Obrigada! Você receberá nossas novidades em breve.";
    e.target.reset();
  });

  // Links de contato
  const whatsGeral = linkWhats("Olá, MAVÉLIR! Gostaria de mais informações.");
  ["#linkWhats", "#whatsFlutuante"].forEach((sel) => ($(sel).href = whatsGeral));
  $("#linkInsta").href = CONFIG.instagram;
  $("#textoEmail").textContent = CONFIG.email;
  $("#ano").textContent = new Date().getFullYear();

  // Produtos vêm do banco (cadastrados no painel admin)
  await window.catalogoPronto;
  renderizarVitrine();
  if (window.aplicarDestaques) aplicarDestaques();
  renderizarSacola();
  abrirProdutoDoEndereco();
}

/* ---------- Página do produto ---------- */
function abrirProdutoDoEndereco() {
  const m = location.hash.match(/^#produto-(\d+)$/);
  if (m && PRODUTOS.some((p) => p.id === Number(m[1]))) {
    history.replaceState({ produto: Number(m[1]) }, "", location.hash);
    abrirProduto(Number(m[1]), false);
    return true;
  }
  return false;
}
(() => {
  // A página do produto fica no lugar do conteúdo da loja (entre o topo e o rodapé)
  const pagina = $("#modalProduto");
  $("main").after(pagina);
  if (window.GuiaMedidas && $("#guiaBoneca")) GuiaMedidas.montar($("#guiaBoneca"));
  // Avaliações logo abaixo da página do produto (fora da área da foto fixa)
  if ($("#avaliacoes")) pagina.after($("#avaliacoes"));
  pagina.removeAttribute("aria-modal");
  pagina.setAttribute("role", "region");
  $("#fecharModal").hidden = true;
  const voltar = document.createElement("button");
  voltar.type = "button";
  voltar.className = "voltar-vitrine";
  voltar.innerHTML = "‹ Voltar para a vitrine";
  voltar.addEventListener("click", voltarParaVitrine);
  $(".modal-info").prepend(voltar);

  // Botão "voltar" do navegador e links do menu (#loja, #sobre…)
  window.addEventListener("popstate", () => {
    if (abrirProdutoDoEndereco()) return;
    if (!document.body.classList.contains("vendo-produto")) return;
    const alvo = location.hash && location.hash.length > 1 ? document.querySelector(location.hash) : null;
    sairDoProduto({ restaurar: !alvo });
    if (alvo) alvo.scrollIntoView({ behavior: "instant" });
  });
})();

document.addEventListener("DOMContentLoaded", iniciar);
