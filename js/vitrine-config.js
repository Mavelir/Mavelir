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
  function atributosLink(destino) {
    const d = String(destino || "");
    if (DESTINOS_FILTRO.includes(d)) return `href="#loja" data-filtro-link="${d}"`;
    if (d.startsWith("pagina:")) return `href="#pagina-${esc(d.slice(7))}" data-pagina="${esc(d.slice(7))}"`;
    if (/^https?:\/\//i.test(d)) return `href="${esc(d)}" target="_blank" rel="noopener"`;
    return `href="${esc(d.startsWith("#") ? d : "#" + d)}"`;
  }
  function linkHTML(destino, rotulo, classe = "") {
    return `<a ${atributosLink(destino)}${classe ? ` class="${classe}"` : ""}>${esc(rotulo)}</a>`;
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
    const ativos = LojaConfig.bannersAtuais(cfg);
    const opc = (cfg.inicio && cfg.inicio.banner) || {};
    if (opc.modo === "carrossel" && ativos.length > 1) return montarCarrossel(banner, ativos, opc);
    const b = ativos[0];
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

  /* ---------- Banner em carrossel ---------- */
  function slideHTML(b, i) {
    const nome = String(b.colecao || "").trim().toUpperCase();
    const meio = Math.floor(nome.length / 2);
    const tag = i === 0 ? "h1" : "p";
    const letras = nome ? `<${tag} class="banner-colecao" aria-label="Coleção ${esc(nome)}">${esc(nome.slice(0, meio))}<span class="banner-estrela" aria-hidden="true">✦</span>${esc(nome.slice(meio))}</${tag}>` : "";
    const foto = b.imagem
      ? `<img src="${esc(b.imagem)}" alt="${esc(b.sub || "Nova coleção MAVÉLIR")}" class="banner-foto" ${i ? 'loading="lazy"' : ""}>`
      : `<div class="banner-foto banner-provisorio" aria-hidden="true"><span class="silhueta s1"></span><span class="silhueta s2"></span></div>`;
    return `
      <div class="banner-slide ${i === 0 ? "ativo" : ""}" role="group" aria-roledescription="slide" aria-label="${i + 1}" ${i ? 'aria-hidden="true"' : ""}>
        <div class="banner-palco">${letras}${foto}</div>
        <div class="banner-chamada">
          ${b.sub ? `<p class="banner-sub">${esc(b.sub)}</p>` : ""}
          ${linkHTML(b.link || "novidades", b.botao || "Ver coleção", "btn btn-escuro btn-pilula btn-dourado")}
        </div>
      </div>`;
  }
  function montarCarrossel(banner, lista, opc) {
    const transicao = ["deslizar", "esmaecer", "zoom", "subir"].includes(opc.transicao) ? opc.transicao : "deslizar";
    banner.classList.add("banner-carrossel");
    banner.dataset.transicao = transicao;
    banner.setAttribute("aria-roledescription", "carrossel");
    banner.innerHTML = `
      <div class="banner-trilho">${lista.map(slideHTML).join("")}</div>
      ${opc.setas !== false ? `<button type="button" class="banner-seta anterior" data-banner-passo="-1" aria-label="Banner anterior">‹</button>
      <button type="button" class="banner-seta proxima" data-banner-passo="1" aria-label="Próximo banner">›</button>` : ""}
      <div class="banner-pontos">${lista.map((_, i) => `<button type="button" class="${i ? "" : "ativo"}" data-banner-ir="${i}" aria-label="Banner ${i + 1}"></button>`).join("")}</div>`;
    const slides = [...banner.querySelectorAll(".banner-slide")];
    const pontos = [...banner.querySelectorAll("[data-banner-ir]")];
    let atual = 0, timer = null;
    const tempo = Math.max(3, Number(opc.intervalo) || 6) * 1000;
    const parado = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function ir(n, dir = 1) {
      n = (n + slides.length) % slides.length;
      if (n === atual) return;
      banner.dataset.direcao = dir > 0 ? "frente" : "tras";
      slides[atual].classList.remove("ativo");
      slides[atual].classList.add("saindo");
      slides[atual].setAttribute("aria-hidden", "true");
      const antigo = slides[atual];
      setTimeout(() => antigo.classList.remove("saindo"), 900);
      slides[n].classList.add("ativo");
      slides[n].removeAttribute("aria-hidden");
      pontos.forEach((p, i) => p.classList.toggle("ativo", i === n));
      atual = n;
    }
    const tocar = () => { if (parado) return; clearInterval(timer); timer = setInterval(() => ir(atual + 1, 1), tempo); };
    banner.addEventListener("click", (e) => {
      const passo = e.target.closest("[data-banner-passo]");
      const ponto = e.target.closest("[data-banner-ir]");
      if (passo) { ir(atual + Number(passo.dataset.bannerPasso), Number(passo.dataset.bannerPasso)); tocar(); }
      if (ponto) { const n = Number(ponto.dataset.bannerIr); ir(n, n > atual ? 1 : -1); tocar(); }
    });
    banner.addEventListener("mouseenter", () => clearInterval(timer));
    banner.addEventListener("mouseleave", tocar);
    let x0 = null;
    banner.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    banner.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) { ir(atual + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); tocar(); }
      x0 = null;
    });
    document.addEventListener("visibilitychange", () => (document.hidden ? clearInterval(timer) : tocar()));
    tocar();
  }

  // Um post/vídeo das seções Instagram e TikTok (manual ou vindo do Instagram conectado)
  function itemSocial(p, rede, icone) {
    const tk = rede === "tiktok";
    const pid = Number(p.produto) || 0;
    const prod = pid && typeof PRODUTOS !== "undefined" ? PRODUTOS.find((x) => x.id === pid) : null;
    const rotulo = (tk ? "Assistir vídeo" : "Ver post") + (prod ? ` — ${prod.nome}` : p.legenda ? ` — ${String(p.legenda).slice(0, 80)}` : "");
    return `
          <div class="bloco-social-item" data-social-rede="${rede}" data-social-link="${esc(p.link || "")}" ${pid ? `data-social-produto="${pid}"` : ""}>
            <button type="button" class="bloco-social-capa" aria-label="${esc(rotulo)}">
              ${p.imagem ? `<img src="${esc(p.imagem)}" alt="" loading="lazy">` : `<span class="bloco-social-carregando"></span>`}
              <span class="bloco-social-sobre">${tk
                ? `<svg viewBox="0 0 24 24" width="34" height="34"><circle cx="12" cy="12" r="11" fill="rgba(0,0,0,.35)"/><path d="M10 8l6 4-6 4z" fill="#fff"/></svg>`
                : icone}</span>
              ${!tk && p.tipo === "video" ? `<span class="ig-marca" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M8 5l11 7-11 7z" fill="#fff"/></svg></span>` : ""}
              ${!tk && p.tipo === "album" ? `<span class="ig-marca" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" stroke-width="2"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/></svg></span>` : ""}
            </button>
            ${pid ? `<button type="button" class="bloco-social-comprar" data-social-comprar="${pid}">Comprar o look</button>` : ""}
          </div>`;
  }

  // Instagram conectado: busca os últimos posts na função "instagram" (cópia de 1 h no servidor)
  let postsInstagram = null;
  function postsDoInstagram() {
    if (!postsInstagram) {
      postsInstagram = (typeof sb !== "undefined" && sb
        ? sb.functions.invoke("instagram", { body: { acao: "posts" } }).then(({ data }) => data || { posts: [] })
        : fetch(`${window.SUPABASE_URL}/functions/v1/instagram`, { method: "POST", headers: { "Content-Type": "application/json", apikey: window.SUPABASE_ANON_KEY }, body: JSON.stringify({ acao: "posts" }) }).then((r) => (r.ok ? r.json() : { posts: [] }))
      ).catch(() => ({ posts: [] }));
    }
    return postsInstagram;
  }
  async function preencherInstagram(sec) {
    const { posts = [], usuario = "" } = await postsDoInstagram();
    const qtd = Number(sec.dataset.igQtd) || 6;
    let looks = {};
    try { looks = JSON.parse(sec.dataset.igLooks || "{}"); } catch { /* sem looks */ }
    const lista = posts.slice(0, qtd).map((p) => ({ ...p, produto: looks[p.id] || "" }));
    if (!lista.length) { sec.remove(); return; } // sem conexão ou sem posts: a seção some
    const icone = sec.querySelector(".bloco-social-icone").innerHTML;
    sec.querySelector(".bloco-social-trilho").innerHTML = lista.map((p) => itemSocial(p, "instagram", icone)).join("");
    // Sem perfil digitado no painel: usa o @ da conta conectada
    if (usuario && !sec.querySelector(".bloco-social-seguir")) {
      sec.querySelector(".bloco-social-topo").insertAdjacentHTML("beforeend",
        `<a class="bloco-social-seguir" href="https://www.instagram.com/${esc(usuario)}/" target="_blank" rel="noopener">@${esc(usuario)} · Seguir</a>`);
    }
    sec.classList.remove("ig-carregando");
  }

  /* ---------- Seções da página inicial (ordem, ocultar, novas) ---------- */
  function secaoNovaHTML(s) {
    if (s.tipo === "texto") {
      return `<section class="bloco-texto bloco-fundo-${s.fundo === "escuro" ? "escuro" : "claro"}">
        ${s.sobretitulo ? `<p class="sobretitulo">${esc(s.sobretitulo)}</p>` : ""}
        ${s.titulo ? `<h2 class="titulo-secao">${esc(s.titulo)}</h2>` : ""}
        ${s.texto ? `<div class="bloco-texto-corpo">${LojaConfig.textoParaHTML(s.texto)}</div>` : ""}
        ${s.botao ? linkHTML(s.link || "novidades", s.botao, "btn btn-escuro btn-pilula") : ""}
      </section>`;
    }
    if (s.tipo === "banners3") {
      const itens = (s.itens || []).filter((i) => i && (i.imagem || i.titulo));
      if (!itens.length) return "";
      return `<section class="bloco-banners3">
        ${s.titulo ? `<h2 class="titulo-secao">${esc(s.titulo)}</h2>` : ""}
        <div class="bloco-banners3-grade" style="--colunas:${itens.length}">${itens.map((i) => `
          <a ${atributosLink(i.link || "novidades")} class="bloco-banners3-item">
            ${i.imagem ? `<img src="${esc(i.imagem)}" alt="${esc(i.titulo || "")}" loading="lazy">` : `<span class="bloco-sem-foto"></span>`}
            ${i.titulo ? `<span class="bloco-banners3-rotulo">${esc(i.titulo)}</span>` : ""}
          </a>`).join("")}</div>
      </section>`;
    }
    if (s.tipo === "colecao") {
      return `<section class="destaques bloco-colecao" data-colecao="${esc(s.filtro || "novidades")}" data-limite="${Math.min(12, Math.max(2, Number(s.limite) || 4))}">
        <div class="cabecalho-secao">
          ${s.sobretitulo ? `<p class="sobretitulo">${esc(s.sobretitulo)}</p>` : ""}
          <h2 class="titulo-secao">${esc(s.titulo || "Coleção")}</h2>
        </div>
        <div class="grade-produtos"></div>
        <div class="bloco-colecao-ver">${linkHTML(s.filtro || "novidades", s.botao || "Ver todos", "btn btn-contorno-escuro btn-pilula")}</div>
      </section>`;
    }
    if (s.tipo === "instagram" || s.tipo === "tiktok") {
      const tk = s.tipo === "tiktok";
      const auto = !tk && s.fonte === "auto";
      const posts = auto ? [] : (s.posts || []).filter((p) => p && (tk ? p.link || p.imagem : p.imagem));
      if (!posts.length && !auto) return "";
      const user = String(s.usuario || "").trim().replace(/^@/, "").replace(/[^\w.]/g, "");
      const perfil = user ? (tk ? `https://www.tiktok.com/@${user}` : `https://www.instagram.com/${user}/`) : "";
      const icone = tk
        ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.6 2.2 4.4 5 4.6"/></svg>`
        : `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor"/></svg>`;
      const qtd = Math.min(18, Math.max(3, Number(s.quantidade) || 6));
      return `<section class="bloco-social bloco-social-${tk ? "tiktok" : "instagram"} ${s.modo === "grade" ? "modo-grade" : "modo-carrossel"}${auto ? " ig-auto ig-carregando" : ""}"${auto ? ` data-ig-qtd="${qtd}" data-ig-looks="${esc(JSON.stringify(s.looks || {}))}"` : ""}>
        <div class="bloco-social-topo">
          <span class="bloco-social-icone">${icone}</span>
          <h2 class="titulo-secao">${esc(s.titulo || (tk ? "No TikTok" : "No Instagram"))}</h2>
          ${perfil ? `<a class="bloco-social-seguir" href="${esc(perfil)}" target="_blank" rel="noopener">@${esc(user)} · Seguir</a>` : ""}
        </div>
        <div class="bloco-social-trilho" tabindex="0" aria-label="${tk ? "Vídeos" : "Posts"} — arraste para ver mais">${auto ? Array.from({ length: Math.min(qtd, 6) }, () => `<div class="bloco-social-item ig-esqueleto"><span class="bloco-social-capa"></span></div>`).join("") : posts.map((p) => itemSocial(p, tk ? "tiktok" : "instagram", icone)).join("")}</div>
      </section>`;
    }
    if (s.tipo === "imagem") {
      return `<section class="bloco-imagem">
        <a ${atributosLink(s.link || "novidades")} class="bloco-imagem-caixa">
          ${s.imagem ? `<img src="${esc(s.imagem)}" alt="${esc(s.titulo || "")}" loading="lazy">` : `<span class="bloco-sem-foto"></span>`}
          <span class="bloco-imagem-texto">
            ${s.titulo ? `<strong>${esc(s.titulo)}</strong>` : ""}
            ${s.sub ? `<small>${esc(s.sub)}</small>` : ""}
            ${s.botao ? `<span class="btn btn-escuro btn-pilula">${esc(s.botao)}</span>` : ""}
          </span>
        </a>
      </section>`;
    }
    return "";
  }

  function aplicarSecoes(cfg) {
    const main = q("main");
    if (!main || !q("#inicio")) return;
    const salvas = (cfg.inicio && cfg.inicio.secoes) || [];
    const lista = LojaConfig.secoesInicio(cfg);
    const fixas = Object.fromEntries(LojaConfig.SECOES_FIXAS.map((f) => [f.id, f]));
    lista.forEach((s) => {
      let el;
      if (fixas[s.id]) el = q(fixas[s.id].seletor);
      else {
        const tmp = document.createElement("div");
        tmp.innerHTML = secaoNovaHTML(s).trim();
        el = tmp.firstElementChild;
      }
      if (!el) return;
      el.dataset.secaoInicio = s.id;
      if (s.visivel === false && !(fixas[s.id] && fixas[s.id].fixa)) el.dataset.desligado = "1";
      else delete el.dataset.desligado;
      if (s.animacao && s.animacao !== "nenhuma") el.classList.add("anima", `anima-${s.animacao}`);
      if (salvas.length) main.appendChild(el); // reordena: cada uma vai para o fim, na ordem salva
    });
    ligarAnimacoes();
    ligarSociais();
  }

  /* ---------- Instagram e TikTok ---------- */
  const idTikTok = (link) => (String(link || "").match(/\/video\/(\d{8,25})/) || [])[1] || "";

  // Capa do TikTok quando não foi enviada foto (a do TikTok expira, por isso é buscada a cada visita)
  function capaTikTok(item) {
    const link = item.dataset.socialLink;
    const caixa = item.querySelector(".bloco-social-carregando");
    if (!caixa || !link) return;
    fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(link)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j || !j.thumbnail_url) { caixa.classList.add("sem-capa"); return; }
        const img = document.createElement("img");
        img.src = j.thumbnail_url; img.alt = ""; img.loading = "lazy";
        caixa.replaceWith(img);
      })
      .catch(() => caixa.classList.add("sem-capa"));
  }

  function ligarSociais() {
    document.querySelectorAll(".bloco-social:not([data-ligado])").forEach((sec) => {
      sec.dataset.ligado = "1";
      const trilho = sec.querySelector(".bloco-social-trilho");
      // As capas só são buscadas quando a seção chega perto da tela
      const buscar = () => {
        if (sec.classList.contains("ig-auto")) preencherInstagram(sec);
        sec.querySelectorAll('[data-social-rede="tiktok"]').forEach(capaTikTok);
      };
      if ("IntersectionObserver" in window) {
        const io = new IntersectionObserver((ents) => { if (ents.some((e) => e.isIntersecting)) { io.disconnect(); buscar(); } }, { rootMargin: "300px" });
        io.observe(sec);
      } else buscar();

      // Carrossel: anda um item a cada 4 s, volta ao início no fim; para quando a cliente mexe
      if (!sec.classList.contains("modo-carrossel") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      let parado = false, visivel = false;
      const parar = () => { parado = true; }, voltar = () => { parado = false; };
      sec.addEventListener("mouseenter", parar); sec.addEventListener("mouseleave", voltar);
      trilho.addEventListener("touchstart", parar, { passive: true });
      trilho.addEventListener("focusin", parar); trilho.addEventListener("focusout", voltar);
      if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { visivel = e.isIntersecting; }).observe(trilho);
      setInterval(() => {
        if (parado || !visivel || document.hidden || trilho.scrollWidth <= trilho.clientWidth + 4) return;
        const item = trilho.querySelector(".bloco-social-item");
        const passo = item ? item.getBoundingClientRect().width + parseFloat(getComputedStyle(trilho).columnGap || 0) : trilho.clientWidth / 3;
        const fim = trilho.scrollLeft + trilho.clientWidth >= trilho.scrollWidth - 4;
        trilho.scrollTo({ left: fim ? 0 : trilho.scrollLeft + passo, behavior: "smooth" });
      }, 4000);
    });
  }

  // Vídeo do TikTok numa janela: o player só carrega quando a cliente clica
  function abrirVideo(item) {
    const id = idTikTok(item.dataset.socialLink);
    if (!id) { if (item.dataset.socialLink) window.open(item.dataset.socialLink, "_blank", "noopener"); return; }
    const prodId = item.dataset.socialProduto;
    const janela = document.createElement("div");
    janela.className = "social-janela";
    janela.innerHTML = `
      <div class="social-janela-caixa" role="dialog" aria-modal="true" aria-label="Vídeo do TikTok">
        <button type="button" class="social-janela-fechar" aria-label="Fechar">×</button>
        <div class="social-janela-video"><iframe src="https://www.tiktok.com/player/v1/${id}?autoplay=1&loop=1&rel=0&description=0&music_info=0" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen title="Vídeo do TikTok"></iframe></div>
        <div class="social-janela-acoes">
          ${prodId ? `<button type="button" class="btn btn-escuro btn-pilula" data-social-comprar="${prodId}">Comprar o look</button>` : ""}
          <a class="btn btn-contorno-escuro btn-pilula" href="${esc(item.dataset.socialLink)}" target="_blank" rel="noopener">Ver no TikTok</a>
        </div>
      </div>`;
    const fechar = () => { janela.remove(); document.removeEventListener("keydown", esc_); document.body.style.overflow = ""; };
    const esc_ = (e) => { if (e.key === "Escape") fechar(); };
    janela.addEventListener("click", (e) => { if (e.target === janela || e.target.closest(".social-janela-fechar") || e.target.closest("[data-social-comprar]")) fechar(); });
    document.addEventListener("keydown", esc_);
    document.body.appendChild(janela);
    document.body.style.overflow = "hidden";
    janela.querySelector(".social-janela-fechar").focus();
  }

  document.addEventListener("click", (e) => {
    const comprar = e.target.closest("[data-social-comprar]");
    if (comprar) {
      e.preventDefault();
      if (typeof abrirProduto === "function") abrirProduto(Number(comprar.dataset.socialComprar));
      return;
    }
    const capa = e.target.closest(".bloco-social-capa");
    if (!capa) return;
    const item = capa.closest(".bloco-social-item");
    if (item.dataset.socialRede === "tiktok") return abrirVideo(item);
    if (item.dataset.socialLink) window.open(item.dataset.socialLink, "_blank", "noopener");
    else if (item.dataset.socialProduto && typeof abrirProduto === "function") abrirProduto(Number(item.dataset.socialProduto));
  });

  function ligarAnimacoes() {
    const alvos = document.querySelectorAll(".anima:not(.anima-visto)");
    if (!alvos.length) return;
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      alvos.forEach((el) => el.classList.add("anima-visto"));
      return;
    }
    const obs = new IntersectionObserver((itens) => itens.forEach((it) => {
      if (it.isIntersecting) { it.target.classList.add("anima-visto"); obs.unobserve(it.target); }
    }), { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    alvos.forEach((el) => obs.observe(el));
  }

  /* ---------- Categorias (aba Categorias do painel) ---------- */
  function aplicarCategorias(cfg) {
    const lista = LojaConfig.categorias(cfg);
    // Nomes usados nos títulos, na busca e na janela do produto (app.js)
    if (typeof NOMES_CATEGORIA === "object") lista.forEach((c) => { NOMES_CATEGORIA[c.v] = c.n; });
    if (typeof TITULOS_FILTRO === "object") lista.forEach((c) => { TITULOS_FILTRO[c.v] = c.n; });

    // Menu "Categorias": uma coluna por grupo
    const painel = q("#painelCategorias");
    if (painel) {
      const coluna = (g, titulo, verTudo) => {
        const cats = lista.filter((c) => c.g === g);
        if (!cats.length) return "";
        return `<div class="painel-coluna"><h5>${esc(titulo)}</h5>${cats.map((c) => `<a href="#loja" data-filtro-link="${esc(c.v)}">${esc(c.n)}</a>`).join("")}<a href="#loja" data-filtro-link="${g}" class="ver-tudo">${esc(verTudo)}</a></div>`;
      };
      const destaque = painel.querySelector(".painel-destaque");
      painel.querySelectorAll(".painel-coluna:not(.painel-destaque)").forEach((c) => c.remove());
      painel.insertAdjacentHTML("afterbegin", coluna("roupas", "Roupas", "Ver todas as roupas") + coluna("acessorios", "Acessórios", "Ver todos os acessórios"));
      if (destaque) painel.appendChild(destaque);
    }

    // Círculos "Compre por categoria": Lançamentos + categorias marcadas + Promoções
    const grade = q("#gradeCategorias");
    if (grade) {
      const antigos = Object.fromEntries([...grade.querySelectorAll(".cat-circulo")].map((b) => [b.dataset.categoria, b.getAttribute("style") || ""]));
      const circulo = (v, nome, estilo) => `<button class="cat-circulo" data-categoria="${esc(v)}" style="${esc(estilo)}"><span class="cat-imagem"></span><span class="cat-nome">${esc(nome)}</span></button>`;
      grade.innerHTML = [
        circulo("novidades", "Lançamentos", antigos.novidades || "--tom:#641f35"),
        ...lista.filter((c) => c.circulo !== false).map((c) => circulo(c.v, c.n, `--tom:${/^#[0-9a-f]{3,8}$/i.test(c.cor || "") ? c.cor : "#8b3548"}`)),
        circulo("promocoes", "Promoções", antigos.promocoes || "--tom:#8b3548"),
      ].join("");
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
    const chega = LojaConfig.prazoEntrega(cfg);
    const texto = (prazo ? `✦ Envio em até ${prazo} ${prazo === 1 ? "dia útil" : "dias úteis"}` : "✦ Envio logo após o pagamento") + (chega ? ` · chega ${chega}` : "");
    document.querySelectorAll(".modal-garantias li, .ck-garantias li").forEach((li) => {
      if (/Envio em até/.test(li.textContent)) li.textContent = texto;
    });
    const parc = Number(cfg.pagamento.parcelasSemJuros) || 1;
    document.querySelectorAll(".rodape-col p").forEach((p) => {
      if (/sem juros/.test(p.textContent)) p.textContent = parc > 1 ? `Até ${parc}x sem juros` : "À vista";
    });
  }

  // Rodapé: redes que estão preenchidas no painel e páginas que já têm texto
  function aplicarRodape(cfg) {
    const c = cfg.contato || {};
    const link = (v, base) => (!v ? "" : /^https?:\/\//i.test(v) ? v : base + String(v).replace(/^@/, ""));
    [["#linkTiktok", link(c.tiktok, "https://www.tiktok.com/@")], ["#linkPinterest", link(c.pinterest, "https://pinterest.com/")]].forEach(([sel, url]) => {
      const a = q(sel);
      if (!a) return;
      a.parentElement.hidden = !url;
      if (url) a.href = url;
    });
    document.querySelectorAll("[data-se-pagina]").forEach((p) => {
      const pg = paginas && paginas[p.dataset.sePagina];
      p.hidden = !(pg && String(pg.conteudo || "").trim());
    });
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
    caixa.querySelector(".grade-produtos").innerHTML = lista.map(cartaoSimples).join("");
  }
  const cartaoSimples = (p) => `
      <article class="produto ${esgotado(p) ? "produto-esgotado" : ""}" data-destaque="${p.id}" tabindex="0">
        <div class="produto-imagem">
          ${esgotado(p) ? `<span class="selo selo-esgotado">Esgotado</span>` : p.precoAntigo ? `<span class="selo selo-promo">-${Math.round((1 - p.preco / p.precoAntigo) * 100)}%</span>` : p.novo ? `<span class="selo">Novo</span>` : ""}
          ${imagemHTML(p)}
          ${p.imagens && p.imagens[1] ? `<img class="imagem-hover" src="${esc(p.imagens[1])}" alt="" loading="lazy">` : ""}
        </div>
        <h3 class="produto-nome">${esc(p.nome)}</h3>
        <p class="produto-preco">${precoHTML(p)}</p>
        <p class="parcelas">${parcelasTexto(p.preco)}</p>
      </article>`;

  // Seções "Coleção": produtos de uma categoria (novidades, promoções, vestidos…)
  function aplicarColecoes() {
    if (typeof PRODUTOS === "undefined") return;
    document.querySelectorAll("[data-colecao]").forEach((sec) => {
      const f = sec.dataset.colecao;
      const lista = PRODUTOS.filter((p) => f === "todos" || (f === "novidades" ? p.novo : f === "promocoes" ? !!p.precoAntigo :
        (f === "roupas" || f === "acessorios") ? p.grupo === f : p.categoria === f))
        .sort((a, b) => (esgotado(a) ? 1 : 0) - (esgotado(b) ? 1 : 0))
        .slice(0, Number(sec.dataset.limite) || 4);
      sec.hidden = !lista.length;
      sec.querySelector(".grade-produtos").innerHTML = lista.map(cartaoSimples).join("");
    });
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
    try { aplicarSecoes(cfg); } catch (e) { console.warn("Seções da página inicial", e); }
    aplicarCategorias(cfg);
    aplicarMenu(cfg);
    aplicarTextosDeEnvio(cfg);
    await carregarPaginas();
    aplicarRodape(cfg);
    aplicarSobre();
    const m = location.hash.match(/^#pagina-([a-z0-9-]+)$/);
    if (m) abrirPagina(m[1]);
  };
  carregarPaginas(); // já começa a buscar os textos
  window.aplicarDestaques = () => { aplicarDestaques(); aplicarColecoes(); };
  window.abrirPagina = abrirPagina;
})();
