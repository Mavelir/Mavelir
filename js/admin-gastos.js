/* =========================================================
   MAVÉLIR — Painel: Gastos & Orçamentos
   Gastos do mês, orçamentos (com prints colados por Ctrl+V),
   fornecedores (Instagram, contatos, próxima compra) e
   custos fixos de plataformas. Tudo só para o admin.
   Prints ficam no bucket PRIVADO "financeiro".
   ========================================================= */
(() => {
  const $$ = (s) => [...document.querySelectorAll(s)];
  const BUCKET = "financeiro";

  const CATEGORIAS = {
    mercadoria: "Fornecedor / Mercadoria",
    plataforma: "Plataformas & ferramentas",
    frete_embalagem: "Frete & embalagens",
    marketing: "Marketing & tráfego",
    taxas: "Taxas de pagamento",
    outros: "Outros",
  };
  const STATUS = {
    pago: "Pago", a_pagar: "A pagar", pendente: "Pendente",
    analise: "Em análise", aprovado: "Aprovado", recusado: "Recusado", convertido: "Virou compra",
  };
  const TIPOS_FORN = {
    roupas: "Roupas", sapatos: "Sapatos", acessorios: "Acessórios", maquiagem: "Maquiagem",
    embalagens: "Embalagens", servicos: "Serviços", outros: "Outros",
  };
  const SITUACOES = { escolhido: "Escolhido", avaliar: "A avaliar", dispensado: "Dispensado" };
  const ORDEM_SIT = { escolhido: 0, avaliar: 1, dispensado: 2 };
  const CONTATO_ST = { pedi_catalogo: "Pedi catálogo", aguardando: "Aguardando resposta", recebi_orcamento: "Recebi orçamento", sem_resposta: "Sem resposta" };
  const ENVIO = { envia: "Envia", retirada: "Só retirada", ambos: "Envia ou retirada" };
  const contatoChave = (f) => f.contato_status || (f.ultimo_contato ? "aguardando" : "nunca");
  const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

  let gastos = [];
  let fornecedores = [];
  let fixos = [];
  let carregado = false;
  let aba = "mes";
  let mesSel = (() => { const d = hojeBR(); return { a: d.getFullYear(), m: d.getMonth() }; })();
  let anexos = [];          // [{ caminho?, blob?, url, nome, tipo }]
  let editando = null;      // id do gasto em edição
  let urlsAssinadas = {};   // caminho -> url temporária
  const FILTRO_FORN_VAZIO = { tipo: "todos", situacao: "todos", contato: "todos", estilo: "todos", produto: "todos", favoritos: false, busca: "" };
  let filtroForn = { ...FILTRO_FORN_VAZIO, limite: 60 };
  // Estilo e produtos são texto livre: viram categorias sem acento/maiúscula ("Casual Chic", "casual chic" = o mesmo)
  const normCat = (t) => String(t || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
  const produtosDe = (f) => [...new Set(String(f.produtos || "").split(/[,;\/+]|\s+e\s+/i).map(normCat).filter((p) => p.length > 1))];
  let filtroMes = { categoria: "todas", status: "todos" };
  let filtroOrc = "abertos";

  function hojeBR() { return new Date(Date.now() - 3 * 3600_000 + new Date().getTimezoneOffset() * 60000); }
  const hojeISO = () => { const d = hojeBR(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const doMes = (iso, a, m) => { if (!iso) return false; const [y, mm] = iso.split("-").map(Number); return y === a && mm - 1 === m; };
  const nomeMes = (a, m) => `${MESES[m]}/${a}`;
  const dataBR = (iso) => (iso ? iso.split("-").reverse().join("/") : "—");
  const num = (v) => { const n = Number(String(v ?? "").replace(/\./g, "").replace(",", ".")); return isNaN(n) ? 0 : n; };
  const numCampo = (v) => (v === "" || v == null ? 0 : Number(v));
  const fornecedorDe = (id) => fornecedores.find((f) => f.id === id);
  const arroba = (ig) => (ig ? "@" + String(ig).replace(/^@/, "") : "");
  const linkInsta = (ig) => `https://instagram.com/${String(ig).replace(/^@/, "")}`;
  const linkWhats = (t) => { let d = String(t || "").replace(/\D/g, ""); if (!d) return ""; if (d.length <= 11) d = "55" + d; return `https://wa.me/${d}`; };

  const ICO = {
    imprimir: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg>`,
    editar: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>`,
    lixo: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>`,
    colar: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>`,
    insta: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>`,
    whats: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7L4 20Z"/></svg>`,
    site: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>`,
    agenda: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`,
    pdf: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/></svg>`,
  };

  /* ---------- Carregar ---------- */
  async function carregarGastos() {
    const [rG, rF, rC] = await Promise.all([
      sb.from("gastos").select("*").order("data", { ascending: false }).order("id", { ascending: false }),
      sb.from("fornecedores").select("*").order("nome"),
      sb.from("custos_fixos").select("*").order("nome"),
    ]);
    if (rG.error || rF.error || rC.error) {
      console.warn(rG.error || rF.error || rC.error);
      return;
    }
    gastos = rG.data || [];
    fornecedores = rF.data || [];
    fixos = rC.data || [];
    carregado = true;
    if (typeof renderizarResumo === "function" && $("section[data-secao=resumo]") && !$("section[data-secao=resumo]").hidden) renderizarResumo();
    else cardsResumo();
    if (!$("section[data-secao=gastos]").hidden) desenhar();
  }
  window.carregarGastos = carregarGastos;

  /* ---------- Cards na Visão geral ---------- */
  function cardsResumo() {
    const caixa = $("#cartoesResumo");
    if (!carregado || !caixa || caixa.querySelector(".cartao-gastos")) return;
    const d = hojeBR(), a = d.getFullYear(), m = d.getMonth();
    const gastoMes = totalMes(a, m);
    const vendas = (typeof pedidos !== "undefined" ? pedidos : []).filter((p) => {
      const dt = new Date(p.pago_em || p.criado_em);
      return (typeof PAGOS !== "undefined" ? PAGOS : ["pago"]).includes(p.status) && dt.getMonth() === m && dt.getFullYear() === a;
    }).reduce((s, p) => s + Number(p.total), 0);
    const res = vendas - gastoMes;
    caixa.insertAdjacentHTML("beforeend", `
      <button type="button" class="cartao cartao-gastos" data-ir-gastos><span>Gastos no mês</span><strong>${formatar(gastoMes)}</strong><small>${nomeMes(a, m)} · ver detalhes</small></button>
      <div class="cartao cartao-gastos"><span>Resultado estimado</span><strong class="${res < 0 ? "negativo" : "positivo"}">${formatar(res)}</strong><small>vendas pagas − gastos do mês</small></div>`);
  }
  window.cardsGastosResumo = cardsResumo;
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-ir-gastos]")) { irPara("gastos"); abrir("mes"); }
  });

  /* ---------- Números do mês ---------- */
  const gastosDoMes = (a, m) => gastos.filter((g) => g.tipo === "gasto" && doMes(g.data, a, m));
  const totalMes = (a, m) => gastosDoMes(a, m).reduce((s, g) => s + Number(g.valor), 0);

  function cabecalho() {
    const { a, m } = mesSel;
    const lista = gastosDoMes(a, m);
    const total = lista.reduce((s, g) => s + Number(g.valor), 0);
    const ant = m === 0 ? { a: a - 1, m: 11 } : { a, m: m - 1 };
    const totalAnt = totalMes(ant.a, ant.m);
    const varia = totalAnt ? Math.round(((total - totalAnt) / totalAnt) * 100) : null;
    const pagos = lista.filter((g) => g.status === "pago").length;
    const abertos = lista.length - pagos;
    const forn = lista.filter((g) => g.categoria === "mercadoria").reduce((s, g) => s + Number(g.valor), 0);
    const plat = lista.filter((g) => ["plataforma", "taxas"].includes(g.categoria));
    const platTotal = plat.reduce((s, g) => s + Number(g.valor), 0);
    const nomesPlat = [...new Set(plat.map((g) => g.titulo))].slice(0, 3).join(", ");
    const orcs = gastos.filter((g) => g.tipo === "orcamento" && ["analise", "aprovado"].includes(g.status));
    $("#gastosCartoes").innerHTML = `
      <div class="cartao"><span>Total no mês (${MESES[m]})</span><strong>${formatar(total)}</strong>
        <small>${pagos} pagas · ${abertos} a pagar${varia !== null ? ` · <b class="${varia > 0 ? "sobe" : "desce"}">${varia > 0 ? "▲" : "▼"} ${Math.abs(varia)}% vs ${MESES[ant.m].toLowerCase()}</b>` : ""}</small></div>
      <div class="cartao"><span>Fornecedores</span><strong>${formatar(forn)}</strong><small>mercadorias e matéria-prima</small></div>
      <div class="cartao"><span>Plataformas & serviços</span><strong>${formatar(platTotal)}</strong><small>${esc(nomesPlat || "nenhum lançado")}</small></div>
      <div class="cartao"><span>Orçamentos em aberto</span><strong>${formatar(orcs.reduce((s, g) => s + Number(g.valor), 0))}</strong><small>${orcs.length} ${orcs.length === 1 ? "orçamento" : "orçamentos"}</small></div>`;
    $("#gastosMesNome").textContent = nomeMes(a, m);
  }

  /* ---------- Desenho geral ---------- */
  function desenhar() {
    if (!carregado) return;
    cabecalho();
    $$("#gastosAbas [data-aba-gasto]").forEach((b) => b.classList.toggle("ativo", b.dataset.abaGasto === aba));
    $$(".gastos-painel").forEach((p) => (p.hidden = p.dataset.painel !== aba));
    if (aba === "lancar") { listaFornecedoresForm(); ultimos(); }
    if (aba === "mes") mesDetalhe();
    if (aba === "fornecedores") listaFornecedores();
    if (aba === "orcamentos") listaOrcamentos();
    if (aba === "fixos") listaFixos();
  }
  function abrir(qual) { aba = qual; desenhar(); }

  /* =========================================================
     LANÇAR GASTO / ORÇAMENTO
     ========================================================= */
  function listaFornecedoresForm() {
    $("#gfListaForn").innerHTML = fornecedores.map((f) => `<option value="${esc(rotuloForn(f))}"></option>`).join("");
  }
  const rotuloForn = (f) => (f.instagram ? `${f.nome} (${arroba(f.instagram)})` : f.nome);
  const idDoRotulo = (txt) => {
    const t = String(txt || "").trim().toLowerCase();
    if (!t) return null;
    const f = fornecedores.find((x) => rotuloForn(x).toLowerCase() === t || x.nome.toLowerCase() === t || (x.instagram && arroba(x.instagram).toLowerCase() === t));
    return f ? f.id : undefined;
  };

  function itensDoForm() {
    return $$("#gfItens [data-item]").map((l) => ({
      nome: l.querySelector("[data-k=nome]").value.trim(),
      qtd: numCampo(l.querySelector("[data-k=qtd]").value) || 1,
      unitario: numCampo(l.querySelector("[data-k=unitario]").value),
    })).filter((i) => i.nome || i.unitario);
  }
  const linhaItem = (i = {}) => `
    <div class="gf-item" data-item>
      <input class="campo" data-k="nome" placeholder="Item (ex.: Vestido Lírio P/M/G)" value="${esc(i.nome || "")}">
      <input class="campo" data-k="qtd" type="number" min="1" step="1" placeholder="Qtd" value="${i.qtd ?? 1}">
      <input class="campo" data-k="unitario" type="number" min="0" step="0.01" placeholder="R$ unid." value="${i.unitario ?? ""}">
      <span class="gf-item-sub">${formatar((i.qtd || 1) * (i.unitario || 0))}</span>
      <button type="button" class="cfg-icone cfg-tirar" data-tirar-item title="Tirar">×</button>
    </div>`;

  function recalcular() {
    const f = $("#formGasto");
    const itens = itensDoForm();
    $$("#gfItens [data-item]").forEach((l) => {
      l.querySelector(".gf-item-sub").textContent = formatar((numCampo(l.querySelector("[data-k=qtd]").value) || 1) * numCampo(l.querySelector("[data-k=unitario]").value));
    });
    const temItens = itens.length > 0;
    f.unitario.disabled = temItens;
    f.quantidade.disabled = temItens;
    const total = temItens
      ? itens.reduce((s, i) => s + i.qtd * i.unitario, 0)
      : numCampo(f.unitario.value) * (numCampo(f.quantidade.value) || 1);
    const desconto = numCampo(f.desconto.value);
    $("#gfTotal").textContent = formatar(Math.max(0, total - desconto));
    return Math.round(Math.max(0, total - desconto) * 100) / 100;
  }

  function modoOrcamento() {
    const f = $("#formGasto");
    const orc = f.orcamento.checked;
    $("#gfCampoCompra").hidden = !orc;
    $("#gfCampoPago").hidden = orc;
    f.querySelector("[type=submit]").textContent = editando ? "Salvar alterações" : orc ? "Salvar orçamento" : "Adicionar gasto";
    $("#gfTitulo").textContent = editando ? (orc ? "Editar orçamento" : "Editar gasto") : (orc ? "Novo orçamento" : "Novo gasto");
  }

  function limparForm() {
    const f = $("#formGasto");
    f.reset();
    f.data.value = hojeISO();
    editando = null;
    anexos.forEach((a) => a.blob && URL.revokeObjectURL(a.url));
    anexos = [];
    $("#gfItens").innerHTML = "";
    $("#gfCancelar").hidden = true;
    desenharAnexos();
    recalcular();
    modoOrcamento();
  }

  function preencherForm(g, { copia = false } = {}) {
    const f = $("#formGasto");
    abrir("lancar");
    limparForm();
    editando = copia ? null : g.id;
    f.titulo.value = g.titulo;
    f.categoria.value = g.categoria;
    const forn = fornecedorDe(g.fornecedor_id);
    f.fornecedor.value = forn ? rotuloForn(forn) : "";
    const itens = Array.isArray(g.itens) ? g.itens : [];
    $("#gfItens").innerHTML = itens.map(linhaItem).join("");
    if (!itens.length) {
      f.quantidade.value = Number(g.quantidade) || 1;
      f.unitario.value = Math.round((Number(g.valor) / (Number(g.quantidade) || 1)) * 100) / 100;
    }
    f.data.value = copia ? hojeISO() : g.data;
    f.orcamento.checked = !copia && g.tipo === "orcamento";
    f.pago.checked = copia ? false : g.status === "pago";
    f.data_compra.value = g.data_compra || "";
    f.observacoes.value = g.observacoes || "";
    if (!copia) {
      anexos = (g.imagens || []).map((c) => ({ caminho: c, url: urlsAssinadas[c] || "", nome: c.split("/").pop(), tipo: c.endsWith(".pdf") ? "pdf" : "img" }));
      assinar(g.imagens || []).then(desenharAnexos);
      $("#gfCancelar").hidden = false;
    }
    desenharAnexos();
    recalcular();
    modoOrcamento();
    f.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ----- Anexos: colar (Ctrl+V), arrastar ou escolher ----- */
  async function prepararArquivo(arq) {
    if (arq.type === "application/pdf") return { blob: arq, ext: "pdf", tipo: "pdf" };
    if (!arq.type.startsWith("image/")) throw new Error("tipo");
    const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = URL.createObjectURL(arq); });
    const k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.86));
    return { blob, ext: "jpg", tipo: "img" };
  }
  async function adicionarArquivos(lista, origem = "Imagem enviada") {
    for (const arq of lista) {
      if (anexos.length >= 8) { toast("No máximo 8 anexos por lançamento."); break; }
      try {
        const p = await prepararArquivo(arq);
        anexos.push({ blob: p.blob, ext: p.ext, tipo: p.tipo, url: URL.createObjectURL(p.blob), nome: arq.name && arq.name !== "image.png" ? arq.name : `print_colado_${anexos.length + 1}.${p.ext}`, origem });
      } catch { toast("Esse arquivo não é imagem nem PDF."); }
    }
    desenharAnexos();
  }
  function desenharAnexos() {
    $("#gfAnexos").innerHTML = anexos.map((a, i) => `
      <div class="gf-anexo">
        ${a.tipo === "pdf" ? `<span class="gf-anexo-pdf">${ICO.pdf}</span>` : a.url ? `<img src="${esc(a.url)}" alt="">` : `<span class="gf-anexo-pdf">…</span>`}
        <div><b>${esc(a.nome)}</b><small>${a.caminho ? "Salvo" : esc(a.origem || "Imagem colada")} · <button type="button" data-tirar-anexo="${i}">Remover</button></small></div>
      </div>`).join("");
  }
  async function enviarAnexos() {
    const caminhos = [];
    for (const a of anexos) {
      if (a.caminho) { caminhos.push(a.caminho); continue; }
      const caminho = `gastos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${a.ext}`;
      const { error } = await sb.storage.from(BUCKET).upload(caminho, a.blob, { contentType: a.tipo === "pdf" ? "application/pdf" : "image/jpeg" });
      if (error) throw error;
      a.caminho = caminho;
      caminhos.push(caminho);
    }
    return caminhos;
  }
  async function assinar(caminhos) {
    const faltam = caminhos.filter((c) => c && !urlsAssinadas[c]);
    if (faltam.length) {
      const { data } = await sb.storage.from(BUCKET).createSignedUrls(faltam, 3600);
      (data || []).forEach((d) => { if (d.signedUrl) urlsAssinadas[d.path] = d.signedUrl; });
      anexos.forEach((a) => { if (a.caminho && urlsAssinadas[a.caminho]) a.url = urlsAssinadas[a.caminho]; });
    }
  }

  async function salvarGasto(e) {
    e.preventDefault();
    const f = e.target, botao = f.querySelector("[type=submit]");
    const fornId = idDoRotulo(f.fornecedor.value);
    if (fornId === undefined) return toast("Fornecedor não encontrado. Escolha da lista ou cadastre na aba Fornecedores.");
    const itens = itensDoForm();
    const valor = recalcular();
    const orc = f.orcamento.checked;
    const dados = {
      tipo: orc ? "orcamento" : "gasto",
      titulo: f.titulo.value.trim(),
      categoria: f.categoria.value,
      fornecedor_id: fornId,
      quantidade: itens.length ? itens.reduce((s, i) => s + i.qtd, 0) : (numCampo(f.quantidade.value) || 1),
      valor,
      itens,
      data: f.data.value || hojeISO(),
      data_compra: orc ? (f.data_compra.value || null) : null,
      observacoes: [f.observacoes.value.trim(), numCampo(f.desconto.value) ? `Desconto: ${formatar(numCampo(f.desconto.value))}` : ""].filter(Boolean).join("\n") || null,
    };
    const atual = editando ? gastos.find((g) => g.id === editando) : null;
    if (orc) dados.status = atual && atual.tipo === "orcamento" ? atual.status : "analise";
    else dados.status = f.pago.checked ? "pago" : (atual && atual.tipo === "gasto" && atual.status !== "pago" ? atual.status : "a_pagar");
    if (!dados.titulo) return toast("Dê um nome ao gasto.");
    botao.disabled = true;
    const texto = botao.textContent;
    botao.textContent = "Salvando…";
    try {
      dados.imagens = await enviarAnexos();
      // Arquivos que foram tirados da lista na edição
      if (atual) {
        const sobra = (atual.imagens || []).filter((c) => !dados.imagens.includes(c));
        if (sobra.length) await sb.storage.from(BUCKET).remove(sobra);
      }
      const r = atual
        ? await sb.from("gastos").update(dados).eq("id", atual.id).select().single()
        : await sb.from("gastos").insert(dados).select().single();
      if (r.error) throw r.error;
      if (atual) gastos = gastos.map((g) => (g.id === atual.id ? r.data : g));
      else gastos.unshift(r.data);
      // Orçamento com data de compra: agenda também no fornecedor
      if (orc && dados.data_compra && fornId) await agendarCompra(fornId, dados.data_compra, { silencioso: true });
      toast(atual ? "Alterações salvas!" : orc ? "Orçamento salvo!" : "Gasto adicionado!");
      const [y, m] = dados.data.split("-").map(Number);
      if (!orc) mesSel = { a: y, m: m - 1 };
      limparForm();
      desenhar();
    } catch (err) {
      console.error(err);
      toast("Não foi possível salvar. Tente de novo.");
    } finally {
      botao.disabled = false;
      botao.textContent = texto;
      modoOrcamento();
    }
  }

  /* ----- Tabela de lançamentos (reaproveitada no mês e no fornecedor) ----- */
  function tabelaGastos(lista, vazio = "Nenhum lançamento.") {
    if (!lista.length) return `<tbody><tr><td class="vazio-tabela">${vazio}</td></tr></tbody>`;
    const caminhos = lista.map((g) => (g.imagens || [])[0]).filter(Boolean);
    assinar(caminhos).then(() => {
      $$("[data-mini]").forEach((im) => { if (urlsAssinadas[im.dataset.mini]) im.src = urlsAssinadas[im.dataset.mini]; });
    });
    return `
      <thead><tr><th>Item / foto</th><th>Categoria</th><th>Fornecedor</th><th class="num">Valor</th><th>Data</th><th>Status</th><th class="num">Ações</th></tr></thead>
      <tbody>${lista.map((g) => {
        const forn = fornecedorDe(g.fornecedor_id);
        const capa = (g.imagens || [])[0];
        return `<tr>
          <td><div class="gt-item">${capa ? (capa.endsWith(".pdf") ? `<span class="gt-mini gt-mini-pdf">${ICO.pdf}</span>` : `<img class="gt-mini" data-mini="${esc(capa)}" src="${esc(urlsAssinadas[capa] || "")}" alt="">`) : `<span class="gt-mini gt-mini-vazio"></span>`}
            <span>${esc(g.titulo)}${(g.imagens || []).length > 1 ? ` <small>+${g.imagens.length - 1}</small>` : ""}${g.tipo === "orcamento" ? ` <small class="gt-tag">orçamento</small>` : ""}</span></div></td>
          <td><small>${CATEGORIAS[g.categoria] || g.categoria}</small></td>
          <td>${forn ? `${esc(forn.nome)}` : "—"}</td>
          <td class="num"><b>${formatar(g.valor)}</b></td>
          <td>${g.tipo === "orcamento" && g.data_compra ? `${dataBR(g.data)}<small>comprar ${dataBR(g.data_compra)}</small>` : dataBR(g.data)}</td>
          <td><span class="gt-status st-${g.status}">${STATUS[g.status] || g.status}</span></td>
          <td class="num"><div class="gt-acoes">
            ${g.tipo === "gasto" && g.status !== "pago" ? `<button type="button" class="gt-pagar" data-g-pagar="${g.id}" title="Marcar como pago">Pago</button>` : ""}
            <button type="button" data-g-imprimir="${g.id}" title="Imprimir">${ICO.imprimir}</button>
            <button type="button" data-g-editar="${g.id}" title="Editar">${ICO.editar}</button>
            <button type="button" data-g-apagar="${g.id}" title="Apagar">${ICO.lixo}</button>
          </div></td>
        </tr>`;
      }).join("")}</tbody>`;
  }

  function ultimos() {
    const { a, m } = mesSel;
    $("#gfUltimosTitulo").textContent = `Últimos lançamentos (${nomeMes(a, m)})`;
    const lista = gastos.filter((g) => doMes(g.data, a, m)).slice(0, 15);
    $("#gfUltimos").innerHTML = tabelaGastos(lista, "Nada lançado neste mês ainda.");
  }

  /* =========================================================
     GASTOS DO MÊS
     ========================================================= */
  function mesDetalhe() {
    const { a, m } = mesSel;
    const doMesLista = gastosDoMes(a, m);
    const total = doMesLista.reduce((s, g) => s + Number(g.valor), 0);
    // Resumo por categoria
    const porCat = Object.keys(CATEGORIAS).map((c) => [c, doMesLista.filter((g) => g.categoria === c).reduce((s, g) => s + Number(g.valor), 0)]).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
    const maior = porCat.length ? porCat[0][1] : 1;
    $("#gmCategorias").innerHTML = porCat.length ? porCat.map(([c, v]) => `
      <div class="gm-barra"><span>${CATEGORIAS[c]}</span><div><i style="width:${Math.max(3, (v / maior) * 100)}%"></i></div><b>${formatar(v)}</b><small>${total ? Math.round((v / total) * 100) : 0}%</small></div>`).join("")
      : `<p class="cfg-dica">Sem gastos neste mês.</p>`;
    // Comparativo dos últimos 6 meses
    const meses = [];
    for (let i = 5; i >= 0; i--) { let mm = m - i, aa = a; while (mm < 0) { mm += 12; aa--; } meses.push({ a: aa, m: mm, v: totalMes(aa, mm) }); }
    const topo = Math.max(1, ...meses.map((x) => x.v));
    $("#gmMeses").innerHTML = meses.map((x) => `
      <button type="button" class="gm-mes ${x.a === a && x.m === m ? "atual" : ""}" data-ir-mes="${x.a}-${x.m}" title="${nomeMes(x.a, x.m)}: ${formatar(x.v)}">
        <span class="gm-valor">${x.v ? formatar(x.v).replace(",00", "") : ""}</span><i style="height:${Math.max(2, (x.v / topo) * 100)}%"></i><small>${MESES[x.m].slice(0, 3)}</small>
      </button>`).join("");
    // Custos fixos ainda não lançados neste mês
    const faltam = fixos.filter((c) => c.ativo && !doMesLista.some((g) => g.custo_fixo_id === c.id));
    $("#gmLembrete").hidden = !faltam.length;
    $("#gmLembrete").innerHTML = faltam.length ? `
      <div><b>${faltam.length} ${faltam.length === 1 ? "custo fixo ainda não lançado" : "custos fixos ainda não lançados"} em ${MESES[m]}:</b> ${faltam.map((c) => esc(c.nome)).join(", ")}</div>
      <button type="button" class="btn btn-escuro btn-pequeno" data-lancar-fixos>Lançar todos</button>` : "";
    // Tabela filtrada
    const lista = doMesLista.filter((g) => (filtroMes.categoria === "todas" || g.categoria === filtroMes.categoria) &&
      (filtroMes.status === "todos" || g.status === filtroMes.status));
    $("#gmTabela").innerHTML = tabelaGastos(lista, "Nenhum gasto com esse filtro.");
    $("#gmSoma").textContent = `${lista.length} ${lista.length === 1 ? "lançamento" : "lançamentos"} · ${formatar(lista.reduce((s, g) => s + Number(g.valor), 0))}`;
  }

  /* =========================================================
     FORNECEDORES
     ========================================================= */
  function proximasCompras() {
    const hoje = hojeISO();
    const agenda = [
      ...fornecedores.filter((f) => f.proxima_compra).map((f) => ({ data: f.proxima_compra, forn: f, texto: "Compra agendada" })),
      ...gastos.filter((g) => g.tipo === "orcamento" && g.data_compra && ["analise", "aprovado"].includes(g.status))
        .map((g) => ({ data: g.data_compra, forn: fornecedorDe(g.fornecedor_id), texto: `Orçamento: ${g.titulo} · ${formatar(g.valor)}` })),
    ].sort((x, y) => x.data.localeCompare(y.data));
    // Um item por fornecedor e data
    const vistos = new Set();
    const lista = agenda.filter((x) => { const k = `${x.forn?.id}-${x.data}-${x.texto}`; if (vistos.has(k)) return false; vistos.add(k); return true; }).slice(0, 8);
    $("#gfProximas").innerHTML = lista.length ? `
      <h3>${ICO.agenda} Próximas compras</h3>
      <div class="gf-agenda">${lista.map((x) => `
        <div class="gf-agenda-item ${x.data < hoje ? "atrasada" : x.data === hoje ? "hoje" : ""}">
          <b>${x.data === hoje ? "Hoje" : dataBR(x.data).slice(0, 5)}</b>
          <span>${esc(x.forn ? x.forn.nome : "Sem fornecedor")}</span>
          <small>${esc(x.texto)}${x.data < hoje ? " · atrasada" : ""}</small>
        </div>`).join("")}</div>` : "";
  }

  function listaFornecedores() {
    proximasCompras();
    const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const termo = norm(filtroForn.busca);
    // Cada filtro conta considerando os OUTROS filtros já escolhidos
    const passa = (f, ignorar) =>
      (ignorar === "tipo" || filtroForn.tipo === "todos" || f.tipo === filtroForn.tipo) &&
      (ignorar === "situacao" || filtroForn.situacao === "todos" || f.situacao === filtroForn.situacao) &&
      (ignorar === "contato" || filtroForn.contato === "todos" || contatoChave(f) === filtroForn.contato) &&
      (ignorar === "estilo" || filtroForn.estilo === "todos" || normCat(f.estilo) === filtroForn.estilo) &&
      (ignorar === "produto" || filtroForn.produto === "todos" || produtosDe(f).includes(filtroForn.produto)) &&
      (!filtroForn.favoritos || f.favorito) &&
      (!termo || [f.nome, f.instagram, f.produtos, f.estilo, f.observacoes, f.cidade].some((c) => norm(c).includes(termo)));
    const temValor = (f, campo, v) => campo === "contato" ? contatoChave(f) === v : campo === "estilo" ? normCat(f.estilo) === v
      : campo === "produto" ? produtosDe(f).includes(v) : f[campo] === v;
    const conta = (ignorar, campo, v) => fornecedores.filter((f) => passa(f, ignorar) && temValor(f, campo, v)).length;
    const opcoes = (campo, todosRotulo, mapa, ordenar = false) => {
      let itens = Object.entries(mapa).map(([k, r]) => [k, r, conta(campo, campo, k)]);
      if (ordenar) itens.sort((a, b) => b[2] - a[2] || a[1].localeCompare(b[1]));
      return [["todos", todosRotulo, fornecedores.filter((f) => passa(f, campo)).length], ...itens]
        .filter(([k, , n]) => k === "todos" || n || filtroForn[campo] === k)
        .map(([k, r, n]) => `<option value="${esc(k)}" ${filtroForn[campo] === k ? "selected" : ""}>${esc(r)} (${n})</option>`).join("");
    };
    // Categorias tiradas do que já está cadastrado (o nome mostrado é o primeiro jeito que foi escrito)
    const estilos = {}, produtos = {};
    const rotulo = (t) => { const s = String(t).trim(); return s.charAt(0).toUpperCase() + s.slice(1); };
    fornecedores.forEach((f) => {
      const e = normCat(f.estilo);
      if (e && !estilos[e]) estilos[e] = rotulo(f.estilo);
      String(f.produtos || "").split(/[,;\/+]|\s+e\s+/i).forEach((p) => { const k = normCat(p); if (k.length > 1 && !produtos[k]) produtos[k] = rotulo(p); });
    });
    $("#ffTipo").innerHTML = opcoes("tipo", "Todos", TIPOS_FORN);
    $("#ffEstilo").innerHTML = opcoes("estilo", "Todos", estilos, true);
    $("#ffProduto").innerHTML = opcoes("produto", "Todos", produtos, true);
    $("#ffSituacao").innerHTML = opcoes("situacao", "Todas", SITUACOES);
    $("#ffContato").innerHTML = opcoes("contato", "Todos", { nunca: "Nunca contatado", ...CONTATO_ST });
    ["tipo", "estilo", "produto", "situacao", "contato"].forEach((k) => $(`#ff${k[0].toUpperCase()}${k.slice(1)}`).classList.toggle("ativo", filtroForn[k] !== "todos"));
    const fav = $("[data-ff-favoritos]");
    fav.classList.toggle("ativo", filtroForn.favoritos);
    fav.setAttribute("aria-pressed", filtroForn.favoritos);
    fav.textContent = `${filtroForn.favoritos ? "★" : "☆"} Favoritos (${fornecedores.filter((f) => f.favorito).length})`;
    $("#ffLimpar").hidden = Object.keys(FILTRO_FORN_VAZIO).every((k) => filtroForn[k] === FILTRO_FORN_VAZIO[k]);
    const lista = fornecedores.filter((f) => passa(f))
      .sort((x, y) => (y.favorito ? 1 : 0) - (x.favorito ? 1 : 0) || (x.proxima_compra ? 0 : 1) - (y.proxima_compra ? 0 : 1) ||
        ORDEM_SIT[x.situacao] - ORDEM_SIT[y.situacao] || (y.nota || 0) - (x.nota || 0) || x.nome.localeCompare(y.nome));
    const mostrar = lista.slice(0, filtroForn.limite);
    $("#ffContagem").textContent = `${lista.length} ${lista.length === 1 ? "fornecedor" : "fornecedores"}`;
    $("#ffLista").innerHTML = mostrar.length ? mostrar.map(cartaoFornecedor).join("") : `<p class="cfg-dica">Nenhum fornecedor encontrado.</p>`;
    $("#ffMais").hidden = lista.length <= filtroForn.limite;
  }

  function cartaoFornecedor(f) {
    const compras = gastos.filter((g) => g.fornecedor_id === f.id);
    const gasto = compras.filter((g) => g.tipo === "gasto").reduce((s, g) => s + Number(g.valor), 0);
    const ultima = compras.filter((g) => g.tipo === "gasto").sort((x, y) => y.data.localeCompare(x.data))[0];
    const orcAbertos = compras.filter((g) => g.tipo === "orcamento" && ["analise", "aprovado"].includes(g.status)).length;
    const condicoes = [
      f.pedido_minimo && ["Mínimo", f.pedido_minimo], f.prazo_entrega && ["Prazo", f.prazo_entrega],
      f.pagamento && ["Pagamento", f.pagamento], f.envio && ["Entrega", ENVIO[f.envio] || f.envio],
    ].filter(Boolean);
    const ck = contatoChave(f);
    return `
      <article class="ff-cartao sit-${f.situacao}${f.favorito ? " favorito" : ""}" data-forn="${f.id}">
        <div class="ff-topo">
          <div class="ff-monograma">${esc((f.nome || "?").trim().charAt(0).toUpperCase())}</div>
          <div class="ff-nome">
            <h3>${esc(f.nome)}</h3>
            <p>${f.instagram ? `<a href="${esc(linkInsta(f.instagram))}" target="_blank" rel="noopener">${ICO.insta} <span>${esc(arroba(f.instagram))}</span></a>` : `<span class="cfg-dica">sem Instagram</span>`}</p>
          </div>
          <div class="ff-canto">
            <button type="button" class="ff-fav ${f.favorito ? "ativo" : ""}" data-ff-fav="${f.id}" title="${f.favorito ? "Tirar dos favoritos" : "Favoritar"}" aria-pressed="${!!f.favorito}">${f.favorito ? "★" : "☆"}</button>
            <span class="ff-situacao">${SITUACOES[f.situacao]}</span>
          </div>
        </div>
        <div class="ff-estrelas" role="group" aria-label="Nota">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="${(f.nota || 0) >= n ? "cheia" : ""}" data-ff-nota="${n}" data-id="${f.id}" title="${n} ${n === 1 ? "estrela" : "estrelas"}">★</button>`).join("")}${f.nota ? "" : `<small>sem nota</small>`}</div>
        <p class="ff-tags"><button type="button" data-ff-filtrar="tipo" data-valor="${esc(f.tipo)}" title="Ver só este tipo">${TIPOS_FORN[f.tipo] || f.tipo}</button>${f.estilo ? `<button type="button" data-ff-filtrar="estilo" data-valor="${esc(normCat(f.estilo))}" title="Ver só fornecedores deste estilo">${esc(f.estilo)}</button>` : ""}${f.cidade ? `<span>${esc(f.cidade)}</span>` : ""}</p>
        ${f.produtos ? `<p class="ff-produtos">${String(f.produtos).split(/([,;\/+]|\s+e\s+)/i).map((p) => normCat(p).length > 1 && !/^([,;\/+]|\s+e\s+)$/i.test(p) ? `<button type="button" data-ff-filtrar="produto" data-valor="${esc(normCat(p))}" title="Ver quem vende isso">${esc(p.trim())}</button>` : esc(p)).join("")}</p>` : ""}
        ${condicoes.length ? `<dl class="ff-condicoes">${condicoes.map(([r, v]) => `<div><dt>${r}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}
        ${f.observacoes ? `<p class="ff-obs">${esc(f.observacoes)}</p>` : ""}
        <div class="ff-contatos">
          ${f.whatsapp ? `<a href="${esc(linkWhats(f.whatsapp))}" target="_blank" rel="noopener">${ICO.whats} ${esc(f.whatsapp)}</a>` : ""}
          ${f.whatsapp2 ? `<a href="${esc(linkWhats(f.whatsapp2))}" target="_blank" rel="noopener">${ICO.whats} ${esc(f.whatsapp2)}</a>` : ""}
          ${f.site ? `<a href="${esc(f.site)}" target="_blank" rel="noopener">${ICO.site} Site</a>` : ""}
        </div>
        <div class="ff-contato ct-${ck}">
          <span>${f.ultimo_contato ? `Último contato <b>${haQuanto(f.ultimo_contato)}</b>` : "Ainda sem contato"}${ck !== "nunca" ? ` · <b>${CONTATO_ST[ck]}</b>` : ""}</span>
          <button type="button" class="ff-link" data-ff-contato-abrir="${f.id}">Registrar contato</button>
        </div>
        <div class="ff-contato-form" hidden></div>
        ${compras.length ? `<div class="ff-numeros">
          <span><small>Já gasto</small><b>${formatar(gasto)}</b></span>
          <span><small>Última compra</small><b>${ultima ? dataBR(ultima.data) : "—"}</b></span>
          <span><small>Orçamentos</small><b>${orcAbertos}</b></span>
        </div>` : ""}
        ${f.proxima_compra ? `<div class="ff-agenda">
          <label>${ICO.agenda} Próxima compra <input type="date" class="campo" data-ff-agendar="${f.id}" value="${f.proxima_compra}"></label>
          <button type="button" class="ff-link" data-ff-desagendar="${f.id}">limpar</button>
        </div>` : ""}
        <div class="ff-acoes">
          <button type="button" class="btn btn-escuro btn-pequeno" data-ff-orcamento="${f.id}">Novo orçamento</button>
          ${compras.length ? `<button type="button" class="btn btn-contorno-escuro btn-pequeno" data-ff-historico="${f.id}">Histórico (${compras.length})</button>` : ""}
          ${f.proxima_compra ? "" : `<button type="button" class="ff-link" data-ff-agendar-abrir="${f.id}">Agendar compra</button>`}
          <button type="button" class="ff-link" data-ff-editar="${f.id}">Editar</button>
        </div>
        <div class="ff-historico" hidden></div>
      </article>`;
  }

  function haQuanto(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const h = hojeBR();
    const dias = Math.round((Date.UTC(h.getFullYear(), h.getMonth(), h.getDate()) - Date.UTC(y, m - 1, d)) / 86400000);
    if (dias <= 0) return "hoje";
    if (dias === 1) return "ontem";
    if (dias < 30) return `há ${dias} dias`;
    return `em ${dataBR(iso)}`;
  }

  /* ----- Registro de contato ----- */
  function abrirFormContato(cartao) {
    const f = fornecedorDe(Number(cartao.dataset.forn));
    const caixa = cartao.querySelector(".ff-contato-form");
    if (!caixa.hidden) { caixa.hidden = true; return; }
    const hist = Array.isArray(f.contatos) ? f.contatos : [];
    caixa.innerHTML = `
      <div class="ff-contato-campos">
        <select class="campo" data-k="status">${Object.entries(CONTATO_ST).map(([k, r]) => `<option value="${k}" ${(f.contato_status || "pedi_catalogo") === k ? "selected" : ""}>${r}</option>`).join("")}</select>
        <input class="campo" type="date" data-k="data" value="${hojeISO()}">
        <input class="campo ff-contato-nota" data-k="nota" maxlength="200" placeholder="Anotação (ex.: mandou catálogo, mínimo 10 peças)">
        <button type="button" class="btn btn-escuro btn-pequeno" data-ff-contato-salvar="${f.id}">Salvar</button>
      </div>
      ${hist.length ? `<ul class="ff-contato-hist">${hist.slice(0, 5).map((c) => `<li><b>${dataBR(c.data)}</b> ${esc(CONTATO_ST[c.status] || c.status || "")}${c.nota ? ` — ${esc(c.nota)}` : ""}</li>`).join("")}</ul>` : ""}`;
    caixa.hidden = false;
    caixa.querySelector("[data-k=nota]").focus();
  }
  async function salvarContato(id, caixa) {
    const f = fornecedorDe(id);
    const novo = {
      data: caixa.querySelector("[data-k=data]").value || hojeISO(),
      status: caixa.querySelector("[data-k=status]").value,
      nota: caixa.querySelector("[data-k=nota]").value.trim() || null,
    };
    const contatos = [novo, ...(Array.isArray(f.contatos) ? f.contatos : [])].sort((x, y) => y.data.localeCompare(x.data)).slice(0, 30);
    const dados = { contatos, ultimo_contato: contatos[0].data, contato_status: contatos[0].status };
    const { error } = await sb.from("fornecedores").update(dados).eq("id", id);
    if (error) return toast("Não foi possível registrar o contato.");
    Object.assign(f, dados);
    toast(`Contato com ${f.nome} registrado`);
    listaFornecedores();
  }
  async function atualizarForn(id, dados, msg) {
    const { error } = await sb.from("fornecedores").update(dados).eq("id", id);
    if (error) return toast("Não foi possível salvar.");
    Object.assign(fornecedorDe(id), dados);
    if (msg) toast(msg);
    listaFornecedores();
  }

  async function agendarCompra(id, dataISO, { silencioso = false } = {}) {
    const { error } = await sb.from("fornecedores").update({ proxima_compra: dataISO || null }).eq("id", id);
    if (error) { toast("Não foi possível agendar."); return; }
    const f = fornecedorDe(id);
    if (f) f.proxima_compra = dataISO || null;
    if (!silencioso) toast(dataISO ? `Compra com ${f.nome} agendada para ${dataBR(dataISO)}` : "Agendamento removido");
  }

  /* ----- Formulário de fornecedor (novo ou edição) ----- */
  function abrirFormFornecedor(f = null) {
    const caixa = $("#ffFormCaixa");
    caixa.hidden = false;
    const form = $("#formFornecedor");
    form.reset();
    form.dataset.id = f ? f.id : "";
    $("#ffFormTitulo").textContent = f ? `Editar ${f.nome}` : "Novo fornecedor";
    if (f) ["nome", "instagram", "tipo", "estilo", "whatsapp", "whatsapp2", "site", "produtos", "situacao", "observacoes",
      "cidade", "pedido_minimo", "prazo_entrega", "pagamento", "envio"].forEach((k) => (form[k].value = f[k] || form[k].value));
    if (f) form.instagram.value = f.instagram ? arroba(f.instagram) : "";
    form.nota.value = f && f.nota ? String(f.nota) : "";
    form.favorito.checked = !!(f && f.favorito);
    $("#ffApagar").hidden = !f;
    caixa.scrollIntoView({ behavior: "smooth", block: "start" });
    form.nome.focus();
  }
  async function salvarFornecedor(e) {
    e.preventDefault();
    const form = e.target, id = Number(form.dataset.id) || null;
    const insta = form.instagram.value.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, "");
    let site = form.site.value.trim();
    if (site && !/^https?:\/\//i.test(site)) site = "https://" + site;
    const dados = {
      nome: form.nome.value.trim(), instagram: insta || null, tipo: form.tipo.value, estilo: form.estilo.value.trim() || null,
      whatsapp: form.whatsapp.value.trim() || null, whatsapp2: form.whatsapp2.value.trim() || null, site: site || null,
      produtos: form.produtos.value.trim() || null, situacao: form.situacao.value, observacoes: form.observacoes.value.trim() || null,
      cidade: form.cidade.value.trim() || null, pedido_minimo: form.pedido_minimo.value.trim() || null,
      prazo_entrega: form.prazo_entrega.value.trim() || null, pagamento: form.pagamento.value.trim() || null,
      envio: form.envio.value || null, nota: form.nota.value ? Number(form.nota.value) : null, favorito: form.favorito.checked,
    };
    const r = id ? await sb.from("fornecedores").update(dados).eq("id", id).select().single()
      : await sb.from("fornecedores").insert({ ...dados, origem: "painel" }).select().single();
    if (r.error) return toast(r.error.code === "23505" ? "Já existe um fornecedor com esse Instagram." : "Não foi possível salvar o fornecedor.");
    if (id) fornecedores = fornecedores.map((f) => (f.id === id ? r.data : f));
    else fornecedores.push(r.data);
    fornecedores.sort((x, y) => x.nome.localeCompare(y.nome));
    $("#ffFormCaixa").hidden = true;
    toast(id ? "Fornecedor atualizado!" : "Fornecedor cadastrado!");
    listaFornecedores();
  }
  async function apagarFornecedor() {
    const id = Number($("#formFornecedor").dataset.id);
    const f = fornecedorDe(id);
    if (!f || !confirm(`Apagar ${f.nome} da lista? Os gastos dele continuam, só ficam sem fornecedor.`)) return;
    const { error } = await sb.from("fornecedores").delete().eq("id", id);
    if (error) return toast("Não foi possível apagar.");
    fornecedores = fornecedores.filter((x) => x.id !== id);
    gastos.forEach((g) => { if (g.fornecedor_id === id) g.fornecedor_id = null; });
    $("#ffFormCaixa").hidden = true;
    toast("Fornecedor apagado.");
    listaFornecedores();
  }

  /* =========================================================
     ORÇAMENTOS
     ========================================================= */
  function listaOrcamentos() {
    const todos = gastos.filter((g) => g.tipo === "orcamento");
    const grupos = { abertos: ["analise", "aprovado"], convertido: ["convertido"], recusado: ["recusado"], todos: Object.keys(STATUS) };
    $("#goFiltros").innerHTML = [["abertos", "Em aberto"], ["convertido", "Viraram compra"], ["recusado", "Recusados"], ["todos", "Todos"]]
      .map(([k, r]) => `<button type="button" class="chip ${filtroOrc === k ? "ativo" : ""}" data-go-filtro="${k}">${r} <small>${todos.filter((g) => grupos[k].includes(g.status)).length}</small></button>`).join("");
    const lista = todos.filter((g) => grupos[filtroOrc].includes(g.status))
      .sort((x, y) => (x.data_compra || "9999").localeCompare(y.data_compra || "9999") || y.id - x.id);
    assinar(lista.flatMap((g) => g.imagens || [])).then(() => {
      $$("[data-orc-img]").forEach((im) => { if (urlsAssinadas[im.dataset.orcImg]) im.src = urlsAssinadas[im.dataset.orcImg]; });
    });
    $("#goLista").innerHTML = lista.length ? lista.map((g) => {
      const forn = fornecedorDe(g.fornecedor_id);
      const itens = Array.isArray(g.itens) ? g.itens : [];
      return `
      <article class="go-cartao st-borda-${g.status}">
        <div class="go-topo">
          <div><h3>${esc(g.titulo)}</h3><p>${forn ? `${esc(forn.nome)}${forn.instagram ? ` · <a href="${esc(linkInsta(forn.instagram))}" target="_blank" rel="noopener">${esc(arroba(forn.instagram))}</a>` : ""}` : "Sem fornecedor"} · ${CATEGORIAS[g.categoria]}</p></div>
          <span class="gt-status st-${g.status}">${STATUS[g.status]}</span>
        </div>
        ${itens.length ? `<table class="go-itens"><tbody>${itens.map((i) => `<tr><td>${esc(i.nome)}</td><td class="num">${i.qtd}×</td><td class="num">${formatar(i.unitario)}</td><td class="num">${formatar(i.qtd * i.unitario)}</td></tr>`).join("")}</tbody></table>` : ""}
        ${(g.imagens || []).length ? `<div class="go-prints">${g.imagens.map((c) => c.endsWith(".pdf") ? `<a class="go-pdf" data-abrir-arquivo="${esc(c)}" href="#">${ICO.pdf} PDF</a>` : `<img data-orc-img="${esc(c)}" data-abrir-arquivo="${esc(c)}" src="${esc(urlsAssinadas[c] || "")}" alt="">`).join("")}</div>` : ""}
        ${g.observacoes ? `<p class="go-obs">${esc(g.observacoes)}</p>` : ""}
        <div class="go-rodape">
          <div><small>Total</small><b>${formatar(g.valor)}</b></div>
          <div><small>Criado</small><b>${dataBR(g.data)}</b></div>
          <div><small>Comprar em</small><b>${g.data_compra ? dataBR(g.data_compra) : "—"}</b></div>
          <div class="go-botoes">
            ${["analise", "aprovado"].includes(g.status) ? `<button type="button" class="btn btn-escuro btn-pequeno" data-go-converter="${g.id}">Converter em gasto</button>` : ""}
            ${g.status === "analise" ? `<button type="button" class="btn btn-contorno-escuro btn-pequeno" data-go-status="aprovado" data-id="${g.id}">Aprovar</button>` : ""}
            ${["analise", "aprovado"].includes(g.status) ? `<button type="button" class="ff-link" data-go-status="recusado" data-id="${g.id}">Recusar</button>` : ""}
            ${g.status === "recusado" ? `<button type="button" class="ff-link" data-go-status="analise" data-id="${g.id}">Reabrir</button>` : ""}
            <button type="button" class="ff-link" data-g-duplicar="${g.id}">Duplicar</button>
            <button type="button" class="gt-icone" data-g-imprimir="${g.id}" title="Imprimir">${ICO.imprimir}</button>
            <button type="button" class="gt-icone" data-g-editar="${g.id}" title="Editar">${ICO.editar}</button>
            <button type="button" class="gt-icone" data-g-apagar="${g.id}" title="Apagar">${ICO.lixo}</button>
          </div>
        </div>
      </article>`;
    }).join("") : `<p class="cfg-dica">Nenhum orçamento aqui. Crie um na aba "Lançar", marcando "Salvar como orçamento".</p>`;
  }

  async function converterOrcamento(id) {
    const o = gastos.find((g) => g.id === id);
    const pago = confirm(`Converter "${o.titulo}" (${formatar(o.valor)}) em gasto de hoje?\n\nOK = já está pago · Cancelar = fica "a pagar"`);
    const novo = {
      tipo: "gasto", titulo: o.titulo, categoria: o.categoria, fornecedor_id: o.fornecedor_id, quantidade: o.quantidade,
      valor: o.valor, itens: o.itens, status: pago ? "pago" : "a_pagar", data: hojeISO(), imagens: o.imagens,
      observacoes: o.observacoes, origem_id: o.id,
    };
    const r = await sb.from("gastos").insert(novo).select().single();
    if (r.error) return toast("Não foi possível converter.");
    await sb.from("gastos").update({ status: "convertido" }).eq("id", id);
    o.status = "convertido";
    gastos.unshift(r.data);
    // Compra feita: tira o agendamento do fornecedor se era desta data
    const f = fornecedorDe(o.fornecedor_id);
    if (f && f.proxima_compra && f.proxima_compra === o.data_compra) await agendarCompra(f.id, null, { silencioso: true });
    const d = hojeBR();
    mesSel = { a: d.getFullYear(), m: d.getMonth() };
    toast("Orçamento virou gasto do mês ✦");
    desenhar();
  }

  /* =========================================================
     PLATAFORMAS & FIXOS
     ========================================================= */
  function listaFixos() {
    const { a, m } = mesSel;
    const doMesLista = gastosDoMes(a, m);
    const ativos = fixos.filter((c) => c.ativo);
    $("#gxTotal").innerHTML = `Total mensal previsto: <b>${formatar(ativos.reduce((s, c) => s + Number(c.valor), 0))}</b> · ${ativos.length} ativos`;
    $("#gxLista").innerHTML = fixos.length ? `
      <thead><tr><th>Plataforma / serviço</th><th>Categoria</th><th class="num">Valor</th><th>Vence</th><th>${MESES[m]}</th><th class="num">Ações</th></tr></thead>
      <tbody>${fixos.map((c) => {
        const lancado = doMesLista.find((g) => g.custo_fixo_id === c.id);
        return `<tr class="${c.ativo ? "" : "inativo"}">
          <td><b>${esc(c.nome)}</b>${c.observacoes ? `<small>${esc(c.observacoes)}</small>` : ""}</td>
          <td><small>${CATEGORIAS[c.categoria] || c.categoria}</small></td>
          <td class="num">${formatar(c.valor)}</td>
          <td>${c.dia_vencimento ? `dia ${c.dia_vencimento}` : "—"}</td>
          <td>${!c.ativo ? "Pausado" : lancado ? `<span class="gt-status st-${lancado.status}">${STATUS[lancado.status]}</span>` : `<button type="button" class="btn btn-escuro btn-pequeno" data-gx-lancar="${c.id}">Lançar</button>`}</td>
          <td class="num"><div class="gt-acoes">
            <button type="button" class="ff-link" data-gx-ativo="${c.id}">${c.ativo ? "Pausar" : "Reativar"}</button>
            <button type="button" data-gx-editar="${c.id}" title="Editar">${ICO.editar}</button>
            <button type="button" data-gx-apagar="${c.id}" title="Apagar">${ICO.lixo}</button>
          </div></td>
        </tr>`;
      }).join("")}</tbody>` : `<tbody><tr><td class="vazio-tabela">Cadastre aqui o que se repete todo mês: Mercado Pago, domínio, apps, embalagens…</td></tr></tbody>`;
  }

  async function lancarFixo(ids) {
    const { a, m } = mesSel;
    const linhas = ids.map((id) => {
      const c = fixos.find((x) => x.id === id);
      const dia = Math.min(c.dia_vencimento || 1, new Date(a, m + 1, 0).getDate());
      return { tipo: "gasto", titulo: c.nome, categoria: c.categoria, valor: c.valor, quantidade: 1, status: "a_pagar",
        data: `${a}-${String(m + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`, custo_fixo_id: c.id, observacoes: c.observacoes };
    });
    const r = await sb.from("gastos").insert(linhas).select();
    if (r.error) return toast("Não foi possível lançar.");
    gastos.unshift(...r.data);
    toast(ids.length === 1 ? "Lançado no mês (a pagar)" : `${ids.length} custos lançados no mês (a pagar)`);
    desenhar();
  }

  async function salvarFixo(e) {
    e.preventDefault();
    const f = e.target, id = Number(f.dataset.id) || null;
    const dados = { nome: f.nome.value.trim(), categoria: f.categoria.value, valor: numCampo(f.valor.value),
      dia_vencimento: f.dia.value ? Number(f.dia.value) : null, observacoes: f.observacoes.value.trim() || null };
    const r = id ? await sb.from("custos_fixos").update(dados).eq("id", id).select().single()
      : await sb.from("custos_fixos").insert(dados).select().single();
    if (r.error) return toast("Não foi possível salvar.");
    if (id) fixos = fixos.map((c) => (c.id === id ? r.data : c)); else fixos.push(r.data);
    f.reset();
    f.dataset.id = "";
    f.querySelector("[type=submit]").textContent = "Adicionar";
    toast(id ? "Custo fixo atualizado" : "Custo fixo cadastrado");
    listaFixos();
  }

  /* ---------- Imprimir um lançamento ---------- */
  async function imprimir(id) {
    const g = gastos.find((x) => x.id === id);
    const forn = fornecedorDe(g.fornecedor_id);
    await assinar(g.imagens || []);
    const itens = Array.isArray(g.itens) ? g.itens : [];
    const w = window.open("", "_blank");
    if (!w) return toast("Libere as janelas pop-up para imprimir.");
    w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(g.titulo)} — MAVÉLIR</title>
      <style>body{font-family:Arial,sans-serif;color:#24151a;max-width:760px;margin:30px auto;padding:0 20px}h1{font-family:Georgia,serif;color:#641f35;margin:0 0 4px}
      .sub{color:#6f5a60;margin:0 0 20px}table{width:100%;border-collapse:collapse;margin:14px 0}td,th{border-bottom:1px solid #e6dcd3;padding:8px;text-align:left;font-size:14px}
      .num{text-align:right}.total{font-size:20px;font-weight:bold;text-align:right;margin:10px 0}img{max-width:100%;max-height:520px;display:block;margin:12px 0;border:1px solid #eee}
      .marca{letter-spacing:.3em;color:#a85d43;font-size:12px}</style></head><body>
      <p class="marca">MAVÉLIR · ${g.tipo === "orcamento" ? "ORÇAMENTO" : "GASTO"}</p>
      <h1>${esc(g.titulo)}</h1>
      <p class="sub">${CATEGORIAS[g.categoria]} · ${STATUS[g.status]} · ${dataBR(g.data)}${g.data_compra ? ` · comprar em ${dataBR(g.data_compra)}` : ""}</p>
      ${forn ? `<p><b>Fornecedor:</b> ${esc(forn.nome)}${forn.instagram ? ` (${esc(arroba(forn.instagram))})` : ""}${forn.whatsapp ? ` · ${esc(forn.whatsapp)}` : ""}</p>` : ""}
      ${itens.length ? `<table><thead><tr><th>Item</th><th class="num">Qtd</th><th class="num">Unitário</th><th class="num">Subtotal</th></tr></thead><tbody>${itens.map((i) => `<tr><td>${esc(i.nome)}</td><td class="num">${i.qtd}</td><td class="num">${formatar(i.unitario)}</td><td class="num">${formatar(i.qtd * i.unitario)}</td></tr>`).join("")}</tbody></table>` : `<p><b>Quantidade:</b> ${Number(g.quantidade)}</p>`}
      <p class="total">Total: ${formatar(g.valor)}</p>
      ${g.observacoes ? `<p><b>Observações:</b><br>${esc(g.observacoes).replace(/\n/g, "<br>")}</p>` : ""}
      ${(g.imagens || []).filter((c) => !c.endsWith(".pdf")).map((c) => `<img src="${esc(urlsAssinadas[c] || "")}">`).join("")}
      <script>window.onload=()=>setTimeout(()=>window.print(),400)<\/script></body></html>`);
    w.document.close();
  }

  async function apagarGasto(id) {
    const g = gastos.find((x) => x.id === id);
    if (!confirm(`Apagar "${g.titulo}" (${formatar(g.valor)})? Os prints também serão apagados.`)) return;
    // Prints usados por outro lançamento (orçamento convertido) ficam guardados
    const emUso = new Set(gastos.filter((x) => x.id !== id).flatMap((x) => x.imagens || []));
    const sobra = (g.imagens || []).filter((c) => !emUso.has(c));
    const { error } = await sb.from("gastos").delete().eq("id", id);
    if (error) return toast("Não foi possível apagar.");
    if (sobra.length) await sb.storage.from(BUCKET).remove(sobra);
    gastos = gastos.filter((x) => x.id !== id);
    if (editando === id) limparForm();
    toast("Lançamento apagado.");
    desenhar();
  }

  /* ---------- Eventos ---------- */
  function ligar() {
    const s = $("section[data-secao=gastos]");
    const f = $("#formGasto");
    f.data.value = hojeISO();
    f.addEventListener("submit", salvarGasto);
    f.addEventListener("input", (e) => { if (e.target.closest("#gfItens") || ["unitario", "quantidade", "desconto"].includes(e.target.name)) recalcular(); });
    f.orcamento.addEventListener("change", modoOrcamento);
    $("#gfAddItem").addEventListener("click", () => {
      if (!$("#gfItens").children.length && numCampo(f.unitario.value)) {
        $("#gfItens").insertAdjacentHTML("beforeend", linhaItem({ nome: f.titulo.value, qtd: numCampo(f.quantidade.value) || 1, unitario: numCampo(f.unitario.value) }));
      }
      $("#gfItens").insertAdjacentHTML("beforeend", linhaItem());
      $("#gfItens").lastElementChild.querySelector("input").focus();
      recalcular();
    });
    $("#gfCancelar").addEventListener("click", limparForm);
    const zona = $("#gfZona"), entrada = $("#gfArquivo");
    zona.addEventListener("click", () => entrada.click());
    zona.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); entrada.click(); } });
    entrada.addEventListener("change", () => { adicionarArquivos([...entrada.files], "Imagem enviada"); entrada.value = ""; });
    zona.addEventListener("dragover", (e) => { e.preventDefault(); zona.classList.add("arrastando"); });
    zona.addEventListener("dragleave", () => zona.classList.remove("arrastando"));
    zona.addEventListener("drop", (e) => { e.preventDefault(); zona.classList.remove("arrastando"); adicionarArquivos([...e.dataTransfer.files], "Imagem arrastada"); });
    // Ctrl+V em qualquer lugar da aba Lançar
    document.addEventListener("paste", (e) => {
      if (s.hidden || aba !== "lancar") return;
      const arqs = [...(e.clipboardData?.files || [])].filter((a) => a.type.startsWith("image/") || a.type === "application/pdf");
      if (!arqs.length) return;
      e.preventDefault();
      adicionarArquivos(arqs, "Imagem colada");
      zona.classList.add("colou");
      setTimeout(() => zona.classList.remove("colou"), 700);
    });
    $("#formFornecedor").addEventListener("submit", salvarFornecedor);
    $("#ffApagar").addEventListener("click", apagarFornecedor);
    $("#ffFechar").addEventListener("click", () => ($("#ffFormCaixa").hidden = true));
    $("#formFixo").addEventListener("submit", salvarFixo);
    $("#ffBusca").addEventListener("input", (e) => { filtroForn.busca = e.target.value; filtroForn.limite = 60; listaFornecedores(); });
    $("#gmFiltroCat").innerHTML = `<option value="todas">Todas as categorias</option>` + Object.entries(CATEGORIAS).map(([k, r]) => `<option value="${k}">${r}</option>`).join("");
    $("#gmFiltroCat").addEventListener("change", (e) => { filtroMes.categoria = e.target.value; mesDetalhe(); });
    $("#gmFiltroStatus").addEventListener("change", (e) => { filtroMes.status = e.target.value; mesDetalhe(); });

    s.addEventListener("change", (e) => {
      const filtro = { ffTipo: "tipo", ffEstilo: "estilo", ffProduto: "produto", ffSituacao: "situacao", ffContato: "contato" }[e.target.id];
      if (filtro) { filtroForn[filtro] = e.target.value; filtroForn.limite = 60; return listaFornecedores(); }
      const ag = e.target.closest("[data-ff-agendar]");
      if (ag) agendarCompra(Number(ag.dataset.ffAgendar), ag.value).then(listaFornecedores);
    });

    s.addEventListener("click", async (e) => {
      const t = (sel) => e.target.closest(sel);
      let b;
      if ((b = t("[data-aba-gasto]"))) return abrir(b.dataset.abaGasto);
      if ((b = t("[data-mes-passo]"))) {
        let { a, m } = mesSel; m += Number(b.dataset.mesPasso);
        if (m < 0) { m = 11; a--; } if (m > 11) { m = 0; a++; }
        mesSel = { a, m }; return desenhar();
      }
      if ((b = t("[data-ir-mes]"))) { const [a, m] = b.dataset.irMes.split("-").map(Number); mesSel = { a, m }; return desenhar(); }
      if ((b = t("[data-tirar-anexo]"))) { const [a] = anexos.splice(Number(b.dataset.tirarAnexo), 1); if (a && a.blob) URL.revokeObjectURL(a.url); return desenharAnexos(); }
      if ((b = t("[data-tirar-item]"))) { b.closest("[data-item]").remove(); return recalcular(); }
      if ((b = t("[data-g-editar]"))) return preencherForm(gastos.find((g) => g.id === Number(b.dataset.gEditar)));
      if ((b = t("[data-g-duplicar]"))) { const g = gastos.find((x) => x.id === Number(b.dataset.gDuplicar)); preencherForm(g, { copia: true }); f.orcamento.checked = g.tipo === "orcamento"; modoOrcamento(); return; }
      if ((b = t("[data-g-apagar]"))) return apagarGasto(Number(b.dataset.gApagar));
      if ((b = t("[data-g-imprimir]"))) return imprimir(Number(b.dataset.gImprimir));
      if ((b = t("[data-g-pagar]"))) {
        const id = Number(b.dataset.gPagar);
        const { error } = await sb.from("gastos").update({ status: "pago" }).eq("id", id);
        if (error) return toast("Não foi possível marcar como pago.");
        gastos.find((g) => g.id === id).status = "pago";
        toast("Marcado como pago ✓");
        return desenhar();
      }
      if ((b = t("[data-abrir-arquivo]"))) { e.preventDefault(); await assinar([b.dataset.abrirArquivo]); return window.open(urlsAssinadas[b.dataset.abrirArquivo], "_blank"); }
      if (t("[data-lancar-fixos]")) {
        const { a, m } = mesSel;
        const doMesLista = gastosDoMes(a, m);
        return lancarFixo(fixos.filter((c) => c.ativo && !doMesLista.some((g) => g.custo_fixo_id === c.id)).map((c) => c.id));
      }
      // Fornecedores
      if (t("#ffLimpar")) {
        Object.assign(filtroForn, FILTRO_FORN_VAZIO, { limite: 60 });
        $("#ffBusca").value = "";
        return listaFornecedores();
      }
      if ((b = t("[data-ff-filtrar]"))) {
        filtroForn[b.dataset.ffFiltrar] = b.dataset.valor;
        filtroForn.limite = 60;
        listaFornecedores();
        return $(".ff-seletores").scrollIntoView({ behavior: "smooth", block: "start" });
      }
      if (t("[data-ff-favoritos]")) { filtroForn.favoritos = !filtroForn.favoritos; filtroForn.limite = 60; return listaFornecedores(); }
      if ((b = t("[data-ff-fav]"))) { const f = fornecedorDe(Number(b.dataset.ffFav)); return atualizarForn(f.id, { favorito: !f.favorito }, f.favorito ? "Tirado dos favoritos" : `${f.nome} nos favoritos ★`); }
      if ((b = t("[data-ff-nota]"))) {
        const f = fornecedorDe(Number(b.dataset.id)), n = Number(b.dataset.ffNota);
        return atualizarForn(f.id, { nota: f.nota === n ? null : n });
      }
      if ((b = t("[data-ff-contato-abrir]"))) return abrirFormContato(b.closest("[data-forn]"));
      if ((b = t("[data-ff-contato-salvar]"))) return salvarContato(Number(b.dataset.ffContatoSalvar), b.closest(".ff-contato-form"));
      if ((b = t("[data-ff-agendar-abrir]"))) {
        const cartao = b.closest("[data-forn]");
        b.outerHTML = `<label class="ff-agendar-novo">${ICO.agenda} <input type="date" class="campo" data-ff-agendar="${cartao.dataset.forn}" min="${hojeISO()}"></label>`;
        const ent = cartao.querySelector("[data-ff-agendar]");
        ent.focus();
        try { ent.showPicker(); } catch {}
        return;
      }
      if (t("#ffMais")) { filtroForn.limite += 60; return listaFornecedores(); }
      if (t("#ffNovo")) return abrirFormFornecedor();
      if ((b = t("[data-ff-editar]"))) return abrirFormFornecedor(fornecedorDe(Number(b.dataset.ffEditar)));
      if ((b = t("[data-ff-desagendar]"))) { await agendarCompra(Number(b.dataset.ffDesagendar), null); return listaFornecedores(); }
      if ((b = t("[data-ff-orcamento]"))) {
        const forn = fornecedorDe(Number(b.dataset.ffOrcamento));
        abrir("lancar");
        limparForm();
        f.orcamento.checked = true;
        f.fornecedor.value = rotuloForn(forn);
        f.categoria.value = "mercadoria";
        if (forn.proxima_compra) f.data_compra.value = forn.proxima_compra;
        modoOrcamento();
        f.scrollIntoView({ behavior: "smooth", block: "start" });
        return f.titulo.focus();
      }
      if ((b = t("[data-ff-historico]"))) {
        const cartao = b.closest("[data-forn]"), caixa = cartao.querySelector(".ff-historico");
        caixa.hidden = !caixa.hidden;
        if (!caixa.hidden) {
          const lista = gastos.filter((g) => g.fornecedor_id === Number(cartao.dataset.forn));
          caixa.innerHTML = `<div class="tabela-caixa"><table class="tabela">${tabelaGastos(lista, "Ainda sem compras ou orçamentos com este fornecedor.")}</table></div>`;
        }
        return;
      }
      // Orçamentos
      if ((b = t("[data-go-filtro]"))) { filtroOrc = b.dataset.goFiltro; return listaOrcamentos(); }
      if ((b = t("[data-go-converter]"))) return converterOrcamento(Number(b.dataset.goConverter));
      if ((b = t("[data-go-status]"))) {
        const id = Number(b.dataset.id), st = b.dataset.goStatus;
        const { error } = await sb.from("gastos").update({ status: st }).eq("id", id);
        if (error) return toast("Não foi possível alterar.");
        gastos.find((g) => g.id === id).status = st;
        return desenhar();
      }
      // Fixos
      if ((b = t("[data-gx-lancar]"))) return lancarFixo([Number(b.dataset.gxLancar)]);
      if ((b = t("[data-gx-ativo]"))) {
        const c = fixos.find((x) => x.id === Number(b.dataset.gxAtivo));
        const { error } = await sb.from("custos_fixos").update({ ativo: !c.ativo }).eq("id", c.id);
        if (error) return toast("Não foi possível alterar.");
        c.ativo = !c.ativo;
        return listaFixos();
      }
      if ((b = t("[data-gx-editar]"))) {
        const c = fixos.find((x) => x.id === Number(b.dataset.gxEditar)), ff = $("#formFixo");
        ff.dataset.id = c.id; ff.nome.value = c.nome; ff.categoria.value = c.categoria; ff.valor.value = Number(c.valor);
        ff.dia.value = c.dia_vencimento || ""; ff.observacoes.value = c.observacoes || "";
        ff.querySelector("[type=submit]").textContent = "Salvar";
        return ff.nome.focus();
      }
      if ((b = t("[data-gx-apagar]"))) {
        const c = fixos.find((x) => x.id === Number(b.dataset.gxApagar));
        if (!confirm(`Apagar ${c.nome} dos custos fixos? Os lançamentos já feitos continuam.`)) return;
        const { error } = await sb.from("custos_fixos").delete().eq("id", c.id);
        if (error) return toast("Não foi possível apagar.");
        fixos = fixos.filter((x) => x.id !== c.id);
        return listaFixos();
      }
    });

    $$(".lateral-item[data-secao=gastos]").forEach((bt) => bt.addEventListener("click", () => {
      if (!carregado) carregarGastos(); else desenhar();
    }));
  }

  ligar();
  window.abrirGastos = abrir;
})();
