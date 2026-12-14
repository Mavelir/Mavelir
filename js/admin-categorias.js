/* =========================================================
   MAVÉLIR — Painel: Categorias de produto
   A lista fica em loja_config.dados.categorias e vale para:
   cadastro de produto, menu "Categorias" e círculos do site,
   filtros da loja e destinos dos links da Vitrine.
   ========================================================= */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const GRUPOS = { roupas: "Roupas", acessorios: "Acessórios" };
  // Categorias originais: as novas "parecem" com uma delas (define NCM e material no Bling)
  const BASES = LojaConfig.PADRAO.categorias.map((c) => [c.v, c.n]);
  const baseNome = (v) => (BASES.find(([b]) => b === v) || ["", v])[1];

  let lista = null;        // cópia em edição
  let alterado = false;

  const qtdProdutos = (v) => (typeof produtos !== "undefined" ? produtos.filter((p) => p.categoria === v).length : 0);
  const semAcento = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "");
  const codigoDe = (nome) => {
    const base = semAcento(nome).toLowerCase().replace(/&/g, " e ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "categoria";
    let v = base, n = 2;
    const reservados = ["todos", "roupas", "acessorios", "novidades", "promocoes"];
    while (lista.some((c) => c.v === v) || reservados.includes(v)) v = `${base}-${n++}`;
    return v;
  };
  const prefixoDe = (nome) => (semAcento(nome).toUpperCase().replace(/[^A-Z]/g, "") + "XXX").slice(0, 3);
  const corValida = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : "#8b3548");

  async function carregar() {
    const cfg = await ConfigLoja.obter();
    if (!cfg) return toast("Não foi possível ler as categorias.");
    lista = LojaConfig.categorias(cfg).map((c) => ({ ...c }));
    alterado = false;
    renderizar();
  }

  // Grava no banco e avisa o resto do painel
  async function salvar(botao, mensagem = "Categorias salvas") {
    if (botao) botao.disabled = true;
    const ok = await ConfigLoja.salvarParte("categorias", lista.map((c) => ({ ...c })), botao);
    if (!ok) { toast("Não foi possível salvar. Tente de novo."); return false; }
    CATEGORIAS = lista.map((c) => ({ ...c }));
    if (typeof preencherCategorias === "function") preencherCategorias();
    if (typeof renderizarProdutos === "function") renderizarProdutos();
    alterado = false;
    toast(mensagem);
    renderizar();
    return true;
  }

  function opcoesBase(sel) {
    return BASES.map(([v, n]) => `<option value="${v}" ${v === sel ? "selected" : ""}>${LojaConfig.esc(n)}</option>`).join("");
  }

  function linha(c, i, doGrupo) {
    const n = qtdProdutos(c.v);
    const pos = doGrupo.indexOf(c);
    return `
      <li class="ct-linha" data-i="${i}">
        <input type="color" class="ct-cor" data-k="cor" value="${corValida(c.cor)}" title="Cor do círculo no site" aria-label="Cor do círculo">
        <div class="ct-nome">
          <input class="campo" data-k="n" maxlength="40" value="${LojaConfig.esc(c.n)}" aria-label="Nome da categoria">
          <small>${n ? `<b>${n}</b> ${n === 1 ? "produto" : "produtos"}` : "nenhum produto"} · código <code>${LojaConfig.esc(c.v)}</code></small>
        </div>
        <label class="ct-campo">Grupo<select class="campo" data-k="g">${Object.entries(GRUPOS).map(([v, r]) => `<option value="${v}" ${v === c.g ? "selected" : ""}>${r}</option>`).join("")}</select></label>
        <label class="ct-campo" title="Usado para sugerir NCM e material nos dados do Bling">Parecida com<select class="campo" data-k="base">${opcoesBase(c.base || c.v)}</select></label>
        <label class="ct-campo ct-curto" title="Começo do código SKU dos produtos novos">SKU<input class="campo" data-k="prefixo" maxlength="4" value="${LojaConfig.esc(c.prefixo || "")}"></label>
        <label class="cfg-check ct-circulo"><input type="checkbox" data-k="circulo" ${c.circulo !== false ? "checked" : ""}> Círculo no site</label>
        <div class="ct-acoes">
          <button type="button" class="ct-icone" data-ct-mover="-1" ${pos === 0 ? "disabled" : ""} title="Subir" aria-label="Subir">↑</button>
          <button type="button" class="ct-icone" data-ct-mover="1" ${pos === doGrupo.length - 1 ? "disabled" : ""} title="Descer" aria-label="Descer">↓</button>
          <button type="button" class="ct-excluir" data-ct-excluir title="Excluir categoria">Excluir</button>
        </div>
        <div class="ct-mover-produtos" hidden></div>
      </li>`;
  }

  function renderizar() {
    const painel = $("#painelCategoriasAdmin");
    if (!painel || !lista) return;
    painel.innerHTML = `
      <form class="ct-nova" id="formNovaCategoria" autocomplete="off">
        <b>Nova categoria</b>
        <label class="ct-campo ct-largo">Nome<input class="campo" name="n" maxlength="40" placeholder="Ex.: Moda praia" required></label>
        <label class="ct-campo">Grupo<select class="campo" name="g">${Object.entries(GRUPOS).map(([v, r]) => `<option value="${v}">${r}</option>`).join("")}</select></label>
        <label class="ct-campo" title="Usado para sugerir NCM e material nos dados do Bling">Parecida com<select class="campo" name="base">${opcoesBase("conjuntos")}</select></label>
        <button class="btn btn-escuro btn-pequeno" type="submit">+ Adicionar</button>
      </form>
      ${Object.entries(GRUPOS).map(([g, titulo]) => {
        const doGrupo = lista.filter((c) => c.g === g);
        return `<section class="ct-grupo">
          <h3>${titulo} <small>${doGrupo.length} ${doGrupo.length === 1 ? "categoria" : "categorias"}</small></h3>
          ${doGrupo.length ? `<ul class="ct-lista">${doGrupo.map((c) => linha(c, lista.indexOf(c), doGrupo)).join("")}</ul>` : `<p class="cfg-dica">Nenhuma categoria neste grupo.</p>`}
        </section>`;
      }).join("")}
      <div class="ct-rodape">
        <button class="btn btn-escuro" type="button" data-ct-salvar ${alterado ? "" : "disabled"}>Salvar alterações</button>
        <span class="cfg-dica">${alterado ? "Há mudanças ainda não salvas." : "Nomes, cores, grupo e ordem: mude e clique em Salvar. Adicionar e excluir já salvam na hora."}</span>
      </div>`;
  }

  // Cria (usado pela aba e pelo atalho "Nova categoria…" do cadastro de produto)
  async function criar({ n, g, base }, botao) {
    if (!lista) await carregar();
    n = String(n || "").trim();
    if (!n) { toast("Dê um nome para a categoria."); return null; }
    if (lista.some((c) => semAcento(c.n).toLowerCase() === semAcento(n).toLowerCase())) { toast("Já existe uma categoria com esse nome."); return null; }
    const nova = { v: codigoDe(n), n, g: GRUPOS[g] ? g : "roupas", base: base || (g === "acessorios" ? "complementos" : "conjuntos"), prefixo: prefixoDe(n), cor: "#8b3548" };
    lista.push(nova);
    if (!(await salvar(botao, `Categoria "${n}" criada`))) { lista.pop(); return null; }
    return nova.v;
  }

  async function excluir(li) {
    const i = Number(li.dataset.i), c = lista[i];
    if (lista.length <= 1) return toast("A loja precisa de pelo menos uma categoria.");
    const n = qtdProdutos(c.v);
    if (!n) {
      if (!confirm(`Excluir a categoria "${c.n}"?`)) return;
      lista.splice(i, 1);
      return salvar(null, `Categoria "${c.n}" excluída`);
    }
    // Tem produtos: precisa escolher para onde eles vão
    const caixa = $(".ct-mover-produtos", li);
    const outras = lista.filter((x) => x !== c);
    caixa.innerHTML = `
      <p><b>${n} ${n === 1 ? "produto está" : "produtos estão"}</b> em "${LojaConfig.esc(c.n)}". Para onde ${n === 1 ? "ele vai" : "eles vão"}?</p>
      <select class="campo" data-ct-destino>${outras.map((x) => `<option value="${LojaConfig.esc(x.v)}">${LojaConfig.esc(x.n)} (${GRUPOS[x.g]})</option>`).join("")}</select>
      <button type="button" class="btn btn-escuro btn-pequeno" data-ct-confirmar>Mover e excluir</button>
      <button type="button" class="ff-link" data-ct-cancelar>Cancelar</button>`;
    caixa.hidden = false;
  }

  async function moverEExcluir(li, botao) {
    const i = Number(li.dataset.i), c = lista[i];
    const destino = lista.find((x) => x.v === $("[data-ct-destino]", li).value);
    if (!destino) return;
    botao.disabled = true;
    const { error } = await sb.from("produtos").update({ categoria: destino.v, grupo: destino.g }).eq("categoria", c.v);
    if (error) { botao.disabled = false; return toast("Não foi possível mover os produtos."); }
    if (typeof carregarProdutos === "function") await carregarProdutos();
    lista.splice(i, 1);
    await salvar(null, `Produtos movidos para "${destino.n}" e categoria excluída`);
  }

  function ligar() {
    const painel = $("#painelCategoriasAdmin");
    painel.addEventListener("submit", async (e) => {
      if (e.target.id !== "formNovaCategoria") return;
      e.preventDefault();
      const f = e.target;
      if (alterado && !confirm("Há mudanças não salvas nas categorias. Elas serão salvas junto. Continuar?")) return;
      await criar({ n: f.n.value, g: f.g.value, base: f.base.value }, f.querySelector("button"));
    });
    painel.addEventListener("input", (e) => {
      const li = e.target.closest(".ct-linha"), k = e.target.dataset.k;
      if (!li || !k) return;
      const c = lista[Number(li.dataset.i)];
      c[k] = e.target.type === "checkbox" ? e.target.checked : k === "prefixo" ? e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") : e.target.value;
      if (k === "g") return marcarAlterado(true);
      marcarAlterado(false);
    });
    painel.addEventListener("change", (e) => {
      if (e.target.dataset.k === "circulo" || e.target.dataset.k === "base") marcarAlterado(false);
    });
    painel.addEventListener("click", async (e) => {
      const li = e.target.closest(".ct-linha");
      let b;
      if ((b = e.target.closest("[data-ct-mover]")) && li) {
        const i = Number(li.dataset.i), c = lista[i];
        const doGrupo = lista.filter((x) => x.g === c.g);
        const vizinho = doGrupo[doGrupo.indexOf(c) + Number(b.dataset.ctMover)];
        if (!vizinho) return;
        const j = lista.indexOf(vizinho);
        [lista[i], lista[j]] = [lista[j], lista[i]];
        return marcarAlterado(true);
      }
      if (e.target.closest("[data-ct-excluir]") && li) return excluir(li);
      if (e.target.closest("[data-ct-cancelar]") && li) { $(".ct-mover-produtos", li).hidden = true; return; }
      if ((b = e.target.closest("[data-ct-confirmar]")) && li) return moverEExcluir(li, b);
      if ((b = e.target.closest("[data-ct-salvar]"))) {
        if (lista.some((c) => !String(c.n || "").trim())) return toast("Toda categoria precisa de um nome.");
        lista.forEach((c) => { c.n = c.n.trim(); if (!c.prefixo) c.prefixo = prefixoDe(c.n); });
        return salvar(b);
      }
    });
    // Abre a aba: sempre com a lista mais recente e a contagem de produtos atual
    document.querySelectorAll('.lateral-item[data-secao="categorias"]').forEach((bt) => bt.addEventListener("click", () => { if (!alterado) carregar(); }));
  }

  function marcarAlterado(redesenhar) {
    alterado = true;
    if (redesenhar) return renderizar();
    const r = $("#painelCategoriasAdmin .ct-rodape");
    if (r) { r.querySelector("[data-ct-salvar]").disabled = false; r.querySelector(".cfg-dica").textContent = "Há mudanças ainda não salvas."; }
  }

  /* ---------- Atalho no cadastro de produto: "＋ Nova categoria…" ---------- */
  function ligarAtalhoProduto() {
    const campo = $("#campoCategoria");
    if (!campo) return;
    const caixa = document.createElement("div");
    caixa.className = "ct-atalho";
    caixa.hidden = true;
    caixa.innerHTML = `
      <input class="campo" data-ca="n" maxlength="40" placeholder="Nome da nova categoria">
      <select class="campo" data-ca="g">${Object.entries(GRUPOS).map(([v, r]) => `<option value="${v}">${r}</option>`).join("")}</select>
      <button type="button" class="btn btn-escuro btn-pequeno" data-ca-criar>Criar</button>
      <button type="button" class="ff-link" data-ca-cancelar>Cancelar</button>`;
    campo.closest("label").after(caixa);
    const fechar = () => { caixa.hidden = true; campo.value = campo.dataset.anterior || (CATEGORIAS[0] && CATEGORIAS[0].v) || ""; };
    campo.addEventListener("change", () => {
      if (campo.value === "__nova") { caixa.hidden = false; $("[data-ca=n]", caixa).value = ""; $("[data-ca=n]", caixa).focus(); }
      else { campo.dataset.anterior = campo.value; caixa.hidden = true; }
    });
    caixa.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("[data-ca-criar]", caixa).click(); } if (e.key === "Escape") fechar(); });
    caixa.addEventListener("click", async (e) => {
      if (e.target.closest("[data-ca-cancelar]")) return fechar();
      const b = e.target.closest("[data-ca-criar]");
      if (!b) return;
      const g = $("[data-ca=g]", caixa).value;
      const v = await criar({ n: $("[data-ca=n]", caixa).value, g, base: g === "acessorios" ? "complementos" : "conjuntos" }, b);
      b.disabled = false;
      if (!v) return;
      campo.value = v;
      campo.dataset.anterior = v;
      caixa.hidden = true;
      campo.dispatchEvent(new Event("change", { bubbles: true }));
    });
    // Ao abrir um produto, o atalho fecha
    document.addEventListener("click", (e) => { if (e.target.closest("#novoProduto, [data-editar-produto]")) caixa.hidden = true; });
  }

  ligar();
  ligarAtalhoProduto();
  window.Categorias = { criar, carregar };
})();
