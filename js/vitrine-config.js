/* =========================================================
   MAVÉLIR — Aplica no site o que foi configurado no painel:
   barra de avisos, banner, menu, Nossa história, destaques,
   páginas (trocas, guia, perguntas) e modo manutenção.
   ========================================================= */
(() => {
  const esc = (s) => LojaConfig.esc(s);
  const q = (s) => document.querySelector(s);
  let paginas = null;

  const DESTINOS_FILTRO = ["todos", "novidades", "roupas", "acessorios", "promocoes",
    "vestidos", "blusas", "calcas-saias", "conjuntos", "bolsas", "bijuterias", "complementos"];

  // Link do menu/banner conforme o destino escolhido no painel
  function linkHTML(destino, rotulo, classe = "") {
    const d = String(destino || "");
    const cls = classe ? ` class="${classe}"` : "";
    if (DESTINOS_FILTRO.includes(d)) return `<a href="#loja" data-filtro-link="${d}"${cls}>${esc(rotulo)}</a>`;
    if (d.startsWith("pagina:")) return `<a href="#pagina-${esc(d.slice(7))}" data-pagina="${esc(d.slice(7))}"${cls}>${esc(rotulo)}</a>`;
    if (/^https?:\/\//i.test(d)) return `<a href="${esc(d)}" target="_blank" rel="noopener"${cls}>${esc(rotulo)}</a>`;
    return `<a href="${esc(d.startsWith("#") ? d : "#" + d)}"${cls}>${esc(rotulo)}</a>`;
  }

  function aplicarAvisos(cfg) {
    const faixa = q(".faixa");
    if (!faixa) return;
    const avisos = (cfg.avisos || []).map((t) => String(t || "").trim()).filter(Boolean);
    faixa.hidden = !avisos.length;
    faixa.innerHTML = avisos.map((t) => `<span>${esc(t)}</span>`).join(`<span class="faixa-sep">✦</span>`);
  }

  function aplicarBanner(cfg) {
    const banner = q("#inicio");
    if (!banner) return;
    const b = LojaConfig.bannerAtual(cfg);
    if (!b) return;
    const nome = String(b.colecao || "").trim().toUpperCase();
    const h1 = banner.querySelector(".banner-colecao");
    if (h1 && nome) {
      const meio = Math.floor(nome.length / 2);
      h1.innerHTML = `${esc(nome.slice(0, meio))}<span class="banner-estrela" aria-hidden="true">✦</span>${esc(nome.slice(meio))}`;
      h1.setAttribute("aria-label", `Coleção ${nome}`);
    }
    if (b.imagem) {
      const atual = banner.querySelector(".banner-foto");
      const img = document.createElement("img");
      img.src = b.imagem; img.alt = b.sub || "Nova coleção MAVÉLIR"; img.className = "banner-foto";
      if (atual) atual.replaceWith(img);
    }
    const sub = banner.querySelector(".banner-sub");
    if (sub && b.sub) sub.textContent = b.sub;
    const botao = banner.querySelector(".banner-chamada .btn");
    if (botao) {
      const novo = document.createElement("div");
      novo.innerHTML = linkHTML(b.link || "novidades", b.botao || "Ver coleção", botao.className);
      botao.replaceWith(novo.firstChild);
    }
  }

  function aplicarMenu(cfg) {
    const menu = q("#menu");
    if (!menu) return;
    menu.querySelectorAll(":scope > a").forEach((a) => a.remove());
    const itens = (cfg.menu || []).filter((m) => m.visivel !== false && m.rotulo);
    menu.insertAdjacentHTML("beforeend", itens.map((m) => linkHTML(m.destino, m.rotulo, m.destino === "promocoes" ? "menu-promo" : "")).join(""));
  }

  function aplicarSobre() {
    const p = paginas && paginas["nossa-historia"];
    const caixa = q(".sobre-texto");
    if (!p || !caixa) return;
    const h2 = caixa.querySelector("h2");
    if (h2) h2.textContent = p.titulo;
    caixa.querySelectorAll(":scope > p:not(.sobretitulo), :scope > ul").forEach((el) => el.remove());
    caixa.insertAdjacentHTML("beforeend", LojaConfig.textoParaHTML(p.conteudo).replace(/<ul>/g, '<ul class="lista-sobre">'));
  }

  function aplicarTextosDeEnvio(cfg) {
    const prazo = Number(cfg.frete.prazoPreparo) || 0;
    const texto = prazo ? `✦ Envio em até ${prazo} ${prazo === 1 ? "dia útil" : "dias úteis"}` : "✦ Envio logo após o pagamento";
    document.querySelectorAll(".modal-garantias li, .ck-garantias li").forEach((li) => {
      if (/Envio em até/.test(li.textContent)) li.textContent = texto;
    });
    const parc = Number(cfg.pagamento.parcelasSemJuros) || 1;
    document.querySelectorAll(".rodape-col p").forEach((p) => {
      if (/sem juros/.test(p.textContent)) p.textContent = parc > 1 ? `Até ${parc}x sem juros` : "À vista";
    });
  }

  // Rodapé: "Ajuda" vira links para as páginas
  function aplicarRodape() {
    const col = [...document.querySelectorAll(".rodape-col")].find((c) => /Ajuda/.test(c.querySelector("h4")?.textContent || ""));
    if (!col) return;
    col.innerHTML = `<h4>Ajuda</h4>
      <p><a href="#pagina-trocas" data-pagina="trocas">Trocas e devoluções</a></p>
      <p><a href="#pagina-guia-medidas" data-pagina="guia-medidas">Guia de medidas</a></p>
      <p><a href="#pagina-faq" data-pagina="faq">Perguntas frequentes</a></p>`;
  }

  /* ---------- Janela das páginas ---------- */
  let paginasPromessa = null;
  function carregarPaginas() {
    if (!paginasPromessa) paginasPromessa = buscarPaginas();
    return paginasPromessa;
  }
  async function buscarPaginas() {
    if (!window.SUPABASE_URL) return (paginas = {});
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/paginas?select=slug,titulo,conteudo`, {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
      });
      paginas = Object.fromEntries((r.ok ? await r.json() : []).map((p) => [p.slug, p]));
    } catch { paginas = {}; }
    return paginas;
  }

  async function abrirPagina(slug) {
    await carregarPaginas();
    const p = paginas[slug];
    if (!p) return;
    let caixa = q("#janelaPagina");
    if (!caixa) {
      caixa = document.createElement("div");
      caixa.id = "janelaPagina";
      caixa.className = "janela-pagina";
      caixa.setAttribute("role", "dialog");
      caixa.setAttribute("aria-modal", "true");
      caixa.innerHTML = `<div class="janela-pagina-caixa"><button type="button" class="fechar" data-fechar-pagina aria-label="Fechar">×</button><div class="janela-pagina-corpo"></div></div>`;
      document.body.appendChild(caixa);
      caixa.addEventListener("click", (e) => { if (e.target === caixa || e.target.closest("[data-fechar-pagina]")) fecharPagina(); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharPagina(); });
    }
    caixa.querySelector(".janela-pagina-corpo").innerHTML = `
      <img src="img/monograma.png" alt="" class="janela-pagina-marca">
      <h2>${esc(p.titulo)}</h2>
      <div class="janela-pagina-texto">${slug === "faq" ? LojaConfig.faqParaHTML(p.conteudo) : LojaConfig.textoParaHTML(p.conteudo)}</div>`;
    caixa.classList.add("visivel");
    document.body.style.overflow = "hidden";
  }
  function fecharPagina() {
    const caixa = q("#janelaPagina");
    if (!caixa || !caixa.classList.contains("visivel")) return;
    caixa.classList.remove("visivel");
    document.body.style.overflow = "";
    if (/^#pagina-/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-pagina]");
    if (!a) return;
    e.preventDefault();
    history.replaceState(null, "", `#pagina-${a.dataset.pagina}`);
    abrirPagina(a.dataset.pagina);
  });

  /* ---------- Modo manutenção ---------- */
  function aplicarManutencao(cfg) {
    const m = cfg.manutencao || {};
    const url = new URLSearchParams(location.search);
    if (url.get("previa") === "1") sessionStorage.setItem("mavelir-previa", "1");
    if (url.get("previa") === "0") sessionStorage.removeItem("mavelir-previa");
    if (!m.ativo || sessionStorage.getItem("mavelir-previa") === "1") return;
    const quando = m.data ? new Date(m.data + "T12:00") : null;
    const tela = document.createElement("div");
    tela.className = "tela-em-breve";
    tela.innerHTML = `
      <div class="em-breve-caixa">
        <img src="img/monograma.png" alt="" class="em-breve-marca">
        <p class="em-breve-sobre">MAVÉLIR</p>
        <h1>${esc(m.titulo || "Em breve")}</h1>
        <p class="em-breve-texto">${esc(m.texto || "")}</p>
        ${quando && !isNaN(quando) ? `<p class="em-breve-data">${quando.toLocaleDateString("pt-BR", { day: "2-digit", month: "long" })}</p>` : ""}
        <div class="em-breve-links">
          ${CONFIG.instagram ? `<a href="${esc(CONFIG.instagram)}" target="_blank" rel="noopener" class="btn btn-escuro">Siga no Instagram</a>` : ""}
          ${CONFIG.whatsapp ? `<a href="https://wa.me/${esc(CONFIG.whatsapp)}" target="_blank" rel="noopener" class="btn btn-contorno-escuro">Fale com a gente</a>` : ""}
        </div>
      </div>`;
    document.body.appendChild(tela);
    document.body.classList.add("em-manutencao");
  }

  /* ---------- Destaques na página inicial ---------- */
  function aplicarDestaques() {
    const cfg = LojaConfig.dados;
    const caixa = q("#destaques");
    if (!caixa || typeof PRODUTOS === "undefined") return;
    const ids = (cfg.destaques && cfg.destaques.ids) || [];
    const lista = ids.map((id) => PRODUTOS.find((p) => p.id === Number(id))).filter(Boolean);
    caixa.hidden = !lista.length;
    if (!lista.length) return;
    caixa.querySelector("h2").textContent = cfg.destaques.titulo || "Destaques";
    caixa.querySelector(".grade-produtos").innerHTML = lista.map((p) => `
      <article class="produto ${esgotado(p) ? "produto-esgotado" : ""}" data-destaque="${p.id}" tabindex="0">
        <div class="produto-imagem">
          ${esgotado(p) ? `<span class="selo selo-esgotado">Esgotado</span>` : p.precoAntigo ? `<span class="selo selo-promo">-${Math.round((1 - p.preco / p.precoAntigo) * 100)}%</span>` : p.novo ? `<span class="selo">Novo</span>` : ""}
          ${imagemHTML(p)}
          ${p.imagens && p.imagens[1] ? `<img class="imagem-hover" src="${esc(p.imagens[1])}" alt="" loading="lazy">` : ""}
        </div>
        <h3 class="produto-nome">${esc(p.nome)}</h3>
        <p class="produto-preco">${precoHTML(p)}</p>
        <p class="parcelas">${parcelasTexto(p.preco)}</p>
      </article>`).join("");
  }
  document.addEventListener("click", (e) => {
    const card = e.target.closest("[data-destaque]");
    if (card && typeof abrirProduto === "function") abrirProduto(Number(card.dataset.destaque));
  });

  // Chamado pelo app.js antes de ligar os botões do menu
  window.aplicarVitrine = async () => {
    const cfg = await LojaConfig.pronto;
    aplicarManutencao(cfg);
    // No checkout só valem o modo manutenção e os textos de envio
    if (!q("#inicio")) { aplicarTextosDeEnvio(cfg); return; }
    aplicarAvisos(cfg);
    aplicarBanner(cfg);
    aplicarMenu(cfg);
    aplicarRodape();
    aplicarTextosDeEnvio(cfg);
    await carregarPaginas();
    aplicarSobre();
    const m = location.hash.match(/^#pagina-([a-z0-9-]+)$/);
    if (m) abrirPagina(m[1]);
  };
  carregarPaginas(); // já começa a buscar os textos
  window.aplicarDestaques = aplicarDestaques;
  window.abrirPagina = abrirPagina;
})();
