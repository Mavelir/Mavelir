/* =========================================================
   MAVÉLIR — Painel: Vitrine, Frete e Configurações
   Tudo fica na tabela loja_config (uma linha, campo "dados")
   e os textos institucionais na tabela paginas.
   Nada de chave secreta aqui: o token do Mercado Pago fica
   só nos Secrets do Supabase.
   ========================================================= */
(() => {
  const $$ = (s) => [...document.querySelectorAll(s)]; // lista de verdade (map, indexOf)
  const DESTINOS = [
    ["novidades", "Lançamentos (novidades)"],
    ["todos", "Todos os produtos"],
    ["roupas", "Roupas"],
    ["vestidos", "Vestidos"],
    ["blusas", "Blusas"],
    ["calcas-saias", "Calças e saias"],
    ["conjuntos", "Conjuntos"],
    ["acessorios", "Acessórios"],
    ["bolsas", "Bolsas"],
    ["bijuterias", "Bijuterias"],
    ["complementos", "Complementos"],
    ["promocoes", "Promoções"],
    ["#sobre", "Nossa história (na página inicial)"],
    ["pagina:trocas", "Página: Trocas e devoluções"],
    ["pagina:guia-medidas", "Página: Guia de medidas"],
    ["pagina:faq", "Página: Perguntas frequentes"],
    ["__link", "Outro link (endereço da internet)…"],
  ];
  const PAGINAS = [
    ["nossa-historia", "Nossa história"],
    ["trocas", "Trocas e devoluções"],
    ["guia-medidas", "Guia de medidas"],
    ["faq", "Perguntas frequentes"],
  ];

  let cfg = null;          // configuração em edição
  let paginas = {};        // slug → { titulo, conteudo }
  let paginaAtual = "nossa-historia";
  let carregado = false;

  const num = (v, padrao = 0) => (v === "" || v == null || isNaN(Number(v)) ? padrao : Number(v));
  const caixa = (marcado) => (marcado ? "checked" : "");

  function opcoesDestino(valor) {
    const conhecido = DESTINOS.some(([v]) => v === valor);
    return DESTINOS.map(([v, r]) => `<option value="${v}" ${(conhecido ? v === valor : v === "__link") ? "selected" : ""}>${r}</option>`).join("");
  }
  const campoLink = (valor) => {
    const conhecido = DESTINOS.some(([v]) => v === valor);
    return `<input class="campo campo-link" data-k="link-livre" placeholder="https://…" value="${conhecido ? "" : esc(valor || "")}" ${conhecido ? "hidden" : ""}>`;
  };
  const lerDestino = (linha) => {
    const sel = linha.querySelector("[data-k=destino]").value;
    return sel === "__link" ? linha.querySelector("[data-k=link-livre]").value.trim() : sel;
  };

  // datetime-local <-> ISO
  const paraLocal = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  const paraISO = (local) => (local ? new Date(local).toISOString() : "");

  /* ---------- Carregar ---------- */
  async function carregar() {
    const [rCfg, rPag] = await Promise.all([
      sb.from("loja_config").select("dados").eq("id", 1).maybeSingle(),
      sb.from("paginas").select("slug,titulo,conteudo"),
    ]);
    if (rCfg.error || rPag.error) {
      toast("Não foi possível carregar as configurações. Confira se rodou a migração 13.");
      return false;
    }
    cfg = LojaConfig.juntar(LojaConfig.copia(LojaConfig.PADRAO), (rCfg.data && rCfg.data.dados) || {});
    // Contato vazio no banco: começa com o que já estava no site
    if (!cfg.contato.whatsapp && CONFIG.whatsapp && !/^5500/.test(CONFIG.whatsapp)) cfg.contato.whatsapp = CONFIG.whatsapp;
    if (!cfg.contato.email) cfg.contato.email = CONFIG.email || "";
    if (!cfg.contato.instagram) cfg.contato.instagram = CONFIG.instagram || "";
    paginas = Object.fromEntries((rPag.data || []).map((p) => [p.slug, p]));
    carregado = true;
    return true;
  }

  async function salvar(botao, aviso = "Configurações salvas! Já valem no site.") {
    const texto = botao.textContent;
    botao.disabled = true;
    botao.textContent = "Salvando…";
    const { error } = await sb.from("loja_config").upsert({ id: 1, dados: cfg, atualizado_em: new Date().toISOString() });
    botao.disabled = false;
    botao.textContent = texto;
    if (error) return toast("Não foi possível salvar. Tente de novo.");
    toast(aviso);
  }

  /* =========================================================
     VITRINE
     ========================================================= */
  function renderizarVitrine() {
    const s = $("#painelVitrine");
    s.innerHTML = `
      <form class="perfil-form cfg-form" id="formVitrine" autocomplete="off">
        <fieldset>
          <legend>Barra de avisos (topo do site)</legend>
          <p class="cfg-dica">As frases que passam na faixa escura do topo. No celular aparece só a primeira.</p>
          <div class="cfg-lista" id="listaAvisos">${cfg.avisos.map(linhaAviso).join("")}</div>
          <button type="button" class="cfg-mais" data-add="aviso">+ Adicionar aviso</button>
        </fieldset>

        <fieldset>
          <legend>Banner principal</legend>
          <p class="cfg-dica">Aparece o primeiro banner ativo que estiver dentro das datas. Deixe as datas em branco para valer sempre. Use várias linhas para programar campanhas (ex.: Black Friday de 24 a 30/11).</p>
          <div class="cfg-banners" id="listaBanners">${cfg.banners.map(cartaoBanner).join("")}</div>
          <button type="button" class="cfg-mais" data-add="banner">+ Adicionar banner</button>
        </fieldset>

        <fieldset>
          <legend>Menu do topo</legend>
          <p class="cfg-dica">Mude os nomes, a ordem (setas) e esconda o que não quiser mostrar. O destino é a categoria ou página que abre.</p>
          <div class="cfg-lista" id="listaMenu">${cfg.menu.map(linhaMenu).join("")}</div>
          <button type="button" class="cfg-mais" data-add="menu">+ Adicionar item</button>
        </fieldset>

        <fieldset>
          <legend>Destaques da página inicial</legend>
          <p class="cfg-dica">Escolha até 8 produtos para aparecer numa seção logo acima da vitrine. Sem nenhum escolhido, a seção some.</p>
          <div class="perfil-campos"><label class="largo">Título da seção<input class="campo" id="tituloDestaques" maxlength="60" value="${esc(cfg.destaques.titulo || "")}"></label></div>
          <div class="cfg-destaques-escolhidos" id="destaquesEscolhidos"></div>
          <input class="campo" type="search" id="buscaDestaque" placeholder="Buscar produto para adicionar…">
          <div class="cfg-destaques-busca" id="destaquesBusca"></div>
        </fieldset>

        <div class="perfil-acoes"><button class="btn btn-escuro" type="submit">Salvar vitrine</button><small>Salvo, aparece no site na hora (a cliente vê ao recarregar a página).</small></div>
      </form>

      <form class="perfil-form cfg-form" id="formPaginas" autocomplete="off">
        <fieldset>
          <legend>Páginas institucionais</legend>
          <div class="filtro-avaliacoes" id="abasPaginas">${PAGINAS.map(([slug, nome]) => `<button type="button" class="chip ${slug === paginaAtual ? "ativo" : ""}" data-pagina-aba="${slug}">${nome}</button>`).join("")}</div>
          <div class="perfil-campos">
            <label class="largo">Título<input class="campo" name="titulo" maxlength="80" required></label>
            <label class="largo">Texto<textarea class="campo cfg-texto" name="conteudo" rows="14"></textarea></label>
          </div>
          <p class="cfg-dica">Como escrever: deixe uma <b>linha em branco</b> entre parágrafos · comece a linha com <code>## </code> para um subtítulo · com <code>- </code> para lista · use <code>**palavra**</code> para negrito.
            Em Perguntas frequentes, cada <code>## pergunta</code> vira um item que abre e fecha.</p>
          <details class="cfg-previa"><summary>Ver como fica</summary><div class="cfg-previa-texto" id="previaPagina"></div></details>
        </fieldset>
        <div class="perfil-acoes"><button class="btn btn-escuro" type="submit">Salvar página</button></div>
      </form>`;
    mostrarPagina();
    renderizarDestaques();
  }

  const linhaAviso = (t) => `
    <div class="cfg-linha" data-linha="aviso">
      <input class="campo" data-k="texto" maxlength="70" value="${esc(t)}" placeholder="Ex.: Frete grátis acima de R$ 299">
      <button type="button" class="cfg-icone" data-mover="-1" title="Subir">↑</button>
      <button type="button" class="cfg-icone" data-mover="1" title="Descer">↓</button>
      <button type="button" class="cfg-icone cfg-tirar" data-tirar title="Tirar">×</button>
    </div>`;

  const linhaMenu = (m) => `
    <div class="cfg-linha cfg-linha-menu ${m.visivel === false ? "escondido" : ""}" data-linha="menu">
      <input class="campo" data-k="rotulo" maxlength="30" value="${esc(m.rotulo || "")}" placeholder="Nome no menu">
      <select class="campo" data-k="destino">${opcoesDestino(m.destino)}</select>
      ${campoLink(m.destino)}
      <label class="cfg-check" title="Aparece no site"><input type="checkbox" data-k="visivel" ${caixa(m.visivel !== false)}> Visível</label>
      <button type="button" class="cfg-icone" data-mover="-1" title="Subir">↑</button>
      <button type="button" class="cfg-icone" data-mover="1" title="Descer">↓</button>
      <button type="button" class="cfg-icone cfg-tirar" data-tirar title="Tirar">×</button>
    </div>`;

  function situacaoBanner(b) {
    const agora = Date.now();
    if (b.ativo === false) return ["Pausado", ""];
    if (b.inicio && new Date(b.inicio).getTime() > agora) return ["Programado", "programado"];
    if (b.fim && new Date(b.fim).getTime() <= agora) return ["Encerrado", ""];
    return ["No ar", "no-ar"];
  }
  const cartaoBanner = (b) => {
    const [sit, cls] = situacaoBanner(b);
    return `
    <div class="cfg-banner" data-linha="banner">
      <div class="cfg-banner-foto">
        ${b.imagem ? `<img src="${esc(b.imagem)}" alt="">` : `<span>Sem foto<br><small>usa a arte padrão</small></span>`}
        <input type="hidden" data-k="imagem" value="${esc(b.imagem || "")}">
        <label class="cfg-enviar">Trocar foto<input type="file" accept="image/*" data-foto-banner hidden></label>
        ${b.imagem ? `<button type="button" class="cfg-sem-foto" data-sem-foto>Tirar foto</button>` : ""}
      </div>
      <div class="cfg-banner-campos">
        <div class="cfg-banner-topo">
          <span class="cfg-situacao ${cls}">${sit}</span>
          <label class="cfg-check"><input type="checkbox" data-k="ativo" ${caixa(b.ativo !== false)}> Ativo</label>
          <span class="cfg-espaco"></span>
          <button type="button" class="cfg-icone" data-mover="-1" title="Subir">↑</button>
          <button type="button" class="cfg-icone" data-mover="1" title="Descer">↓</button>
          <button type="button" class="cfg-icone cfg-tirar" data-tirar title="Tirar">×</button>
        </div>
        <div class="perfil-campos">
          <label>Nome da coleção (letras gigantes)<input class="campo" data-k="colecao" maxlength="14" value="${esc(b.colecao || "")}" placeholder="AURORA"></label>
          <label>Frase pequena<input class="campo" data-k="sub" maxlength="50" value="${esc(b.sub || "")}" placeholder="Nova coleção"></label>
          <label>Texto do botão<input class="campo" data-k="botao" maxlength="30" value="${esc(b.botao || "")}" placeholder="Ver coleção"></label>
          <label>O botão leva para<span class="cfg-destino"><select class="campo" data-k="destino">${opcoesDestino(b.link || "novidades")}</select>${campoLink(b.link || "novidades")}</span></label>
          <label>Começa em <em>(opcional)</em><input class="campo" type="datetime-local" data-k="inicio" value="${paraLocal(b.inicio)}"></label>
          <label>Termina em <em>(opcional)</em><input class="campo" type="datetime-local" data-k="fim" value="${paraLocal(b.fim)}"></label>
        </div>
      </div>
    </div>`;
  };

  // Lê da tela para o cfg (antes de salvar ou de redesenhar)
  function lerVitrine() {
    cfg.avisos = $$("#listaAvisos [data-linha]").map((l) => l.querySelector("[data-k=texto]").value.trim()).filter(Boolean);
    cfg.menu = $$("#listaMenu [data-linha]").map((l) => ({
      rotulo: l.querySelector("[data-k=rotulo]").value.trim(),
      destino: lerDestino(l),
      visivel: l.querySelector("[data-k=visivel]").checked,
    })).filter((m) => m.rotulo);
    cfg.banners = $$("#listaBanners [data-linha]").map((l) => ({
      ativo: l.querySelector("[data-k=ativo]").checked,
      colecao: l.querySelector("[data-k=colecao]").value.trim(),
      sub: l.querySelector("[data-k=sub]").value.trim(),
      botao: l.querySelector("[data-k=botao]").value.trim(),
      link: lerDestino(l),
      imagem: l.querySelector("[data-k=imagem]").value,
      inicio: paraISO(l.querySelector("[data-k=inicio]").value),
      fim: paraISO(l.querySelector("[data-k=fim]").value),
    }));
    cfg.destaques.titulo = $("#tituloDestaques").value.trim();
  }

  /* ----- Destaques ----- */
  function renderizarDestaques() {
    const ids = cfg.destaques.ids || [];
    const lista = ids.map((id) => produtos.find((p) => p.id === Number(id))).filter(Boolean);
    $("#destaquesEscolhidos").innerHTML = lista.length
      ? lista.map((p, i) => `
        <div class="cfg-destaque">
          <img src="${esc((p.imagens || [])[0] || "img/monograma.png")}" alt="">
          <span>${esc(p.nome)}</span>
          <button type="button" class="cfg-icone" data-destaque-mover="${i}" data-dir="-1" title="Para a esquerda">‹</button>
          <button type="button" class="cfg-icone" data-destaque-mover="${i}" data-dir="1" title="Para a direita">›</button>
          <button type="button" class="cfg-icone cfg-tirar" data-destaque-tirar="${p.id}" title="Tirar">×</button>
        </div>`).join("")
      : `<p class="cfg-dica">Nenhum produto escolhido.</p>`;
    buscarDestaque();
  }
  function buscarDestaque() {
    const termo = normalizarTexto($("#buscaDestaque").value);
    const ids = (cfg.destaques.ids || []).map(Number);
    const achados = produtos.filter((p) => !ids.includes(p.id) && (!termo || normalizarTexto(p.nome).includes(termo))).slice(0, termo ? 12 : 6);
    $("#destaquesBusca").innerHTML = achados.map((p) => `
      <button type="button" class="cfg-produto" data-destaque-add="${p.id}">
        <img src="${esc((p.imagens || [])[0] || "img/monograma.png")}" alt=""><span>${esc(p.nome)}</span><b>+</b>
      </button>`).join("");
  }
  const normalizarTexto = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

  /* ----- Páginas ----- */
  function mostrarPagina() {
    const f = $("#formPaginas");
    const p = paginas[paginaAtual] || { titulo: PAGINAS.find(([s]) => s === paginaAtual)[1], conteudo: "" };
    f.titulo.value = p.titulo;
    f.conteudo.value = p.conteudo;
    previaPagina();
  }
  function previaPagina() {
    const f = $("#formPaginas");
    $("#previaPagina").innerHTML = `<h3 class="cfg-previa-titulo">${esc(f.titulo.value)}</h3>` +
      (paginaAtual === "faq" ? LojaConfig.faqParaHTML(f.conteudo.value) : LojaConfig.textoParaHTML(f.conteudo.value));
  }

  /* ----- Foto do banner (reduzida e enviada para o armazenamento) ----- */
  async function enviarFotoBanner(arquivo, linha) {
    if (!arquivo || !arquivo.type.startsWith("image/")) return toast("Escolha uma imagem.");
    toast("Enviando a foto…");
    try {
      const img = await new Promise((ok, erro) => {
        const i = new Image();
        i.onload = () => ok(i);
        i.onerror = erro;
        i.src = URL.createObjectURL(arquivo);
      });
      const max = 1800, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      // PNG com transparência continua PNG (a foto recortada fica sobre o fundo do banner)
      const png = arquivo.type === "image/png";
      const blob = await new Promise((ok) => c.toBlob(ok, png ? "image/png" : "image/jpeg", 0.88));
      const caminho = `banners/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${png ? "png" : "jpg"}`;
      const { error } = await sb.storage.from("produtos").upload(caminho, blob, { contentType: png ? "image/png" : "image/jpeg", cacheControl: "31536000" });
      if (error) throw error;
      const url = sb.storage.from("produtos").getPublicUrl(caminho).data.publicUrl;
      linha.querySelector("[data-k=imagem]").value = url;
      lerVitrine();
      $("#listaBanners").innerHTML = cfg.banners.map(cartaoBanner).join("");
      toast("Foto enviada. Clique em Salvar vitrine para publicar.");
    } catch (e) {
      console.error(e);
      toast("Não foi possível enviar a foto.");
    }
  }

  function ligarVitrine() {
    const s = $("#painelVitrine");
    s.addEventListener("click", (e) => {
      const add = e.target.closest("[data-add]");
      if (add) {
        lerVitrine();
        if (add.dataset.add === "aviso") cfg.avisos.push("");
        if (add.dataset.add === "menu") cfg.menu.push({ rotulo: "", destino: "novidades", visivel: true });
        if (add.dataset.add === "banner") cfg.banners.push({ ativo: true, colecao: "", sub: "", botao: "Ver coleção", link: "novidades", imagem: "", inicio: "", fim: "" });
        redesenharListas();
        return;
      }
      const mover = e.target.closest("[data-mover]");
      const tirar = e.target.closest("[data-tirar]");
      if (mover || tirar) {
        const linha = e.target.closest("[data-linha]");
        const irmas = [...linha.parentElement.children];
        const i = irmas.indexOf(linha);
        lerVitrine();
        const arr = { aviso: cfg.avisos, menu: cfg.menu, banner: cfg.banners }[linha.dataset.linha];
        // lerVitrine descarta avisos/menus vazios: refaz o índice pela lista completa
        if (linha.dataset.linha === "aviso") cfg.avisos = irmas.map((l) => l.querySelector("[data-k=texto]").value.trim());
        if (linha.dataset.linha === "menu") cfg.menu = irmas.map((l) => ({ rotulo: l.querySelector("[data-k=rotulo]").value.trim(), destino: lerDestino(l), visivel: l.querySelector("[data-k=visivel]").checked }));
        const lista = { aviso: cfg.avisos, menu: cfg.menu, banner: arr }[linha.dataset.linha];
        if (tirar) lista.splice(i, 1);
        else {
          const j = i + Number(mover.dataset.mover);
          if (j < 0 || j >= lista.length) return;
          [lista[i], lista[j]] = [lista[j], lista[i]];
        }
        redesenharListas();
        return;
      }
      const semFoto = e.target.closest("[data-sem-foto]");
      if (semFoto) {
        semFoto.closest("[data-linha]").querySelector("[data-k=imagem]").value = "";
        lerVitrine();
        $("#listaBanners").innerHTML = cfg.banners.map(cartaoBanner).join("");
        return;
      }
      const addDest = e.target.closest("[data-destaque-add]");
      if (addDest) {
        cfg.destaques.ids = cfg.destaques.ids || [];
        if (cfg.destaques.ids.length >= 8) return toast("No máximo 8 destaques.");
        cfg.destaques.ids.push(Number(addDest.dataset.destaqueAdd));
        renderizarDestaques();
        return;
      }
      const tirarDest = e.target.closest("[data-destaque-tirar]");
      if (tirarDest) {
        cfg.destaques.ids = cfg.destaques.ids.filter((id) => Number(id) !== Number(tirarDest.dataset.destaqueTirar));
        renderizarDestaques();
        return;
      }
      const moverDest = e.target.closest("[data-destaque-mover]");
      if (moverDest) {
        const i = Number(moverDest.dataset.destaqueMover), j = i + Number(moverDest.dataset.dir);
        const ids = cfg.destaques.ids;
        if (j < 0 || j >= ids.length) return;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        renderizarDestaques();
        return;
      }
      const aba = e.target.closest("[data-pagina-aba]");
      if (aba) {
        paginaAtual = aba.dataset.paginaAba;
        $$("#abasPaginas .chip").forEach((b) => b.classList.toggle("ativo", b === aba));
        mostrarPagina();
      }
    });
    s.addEventListener("change", (e) => {
      if (e.target.matches("[data-k=destino]")) {
        const livre = e.target.parentElement.querySelector("[data-k=link-livre]");
        livre.hidden = e.target.value !== "__link";
        if (!livre.hidden) livre.focus();
      }
      if (e.target.matches("[data-foto-banner]")) enviarFotoBanner(e.target.files[0], e.target.closest("[data-linha]"));
      if (e.target.matches("[data-linha=menu] [data-k=visivel]")) e.target.closest("[data-linha]").classList.toggle("escondido", !e.target.checked);
    });
    s.addEventListener("input", (e) => {
      if (e.target.id === "buscaDestaque") buscarDestaque();
      if (e.target.closest("#formPaginas")) previaPagina();
    });
    s.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (e.target.id === "formVitrine") {
        lerVitrine();
        const semLink = [...cfg.menu.map((m) => m.destino), ...cfg.banners.map((b) => b.link)].some((d) => !d);
        if (semLink) return toast("Preencha o endereço dos itens com \"Outro link\".");
        await salvar(e.target.querySelector("[type=submit]"), "Vitrine salva! Já vale no site.");
        redesenharListas();
      }
      if (e.target.id === "formPaginas") {
        const f = e.target, botao = f.querySelector("[type=submit]");
        const dados = { slug: paginaAtual, titulo: f.titulo.value.trim(), conteudo: f.conteudo.value.trim(), atualizado_em: new Date().toISOString() };
        botao.disabled = true;
        const { error } = await sb.from("paginas").upsert(dados);
        botao.disabled = false;
        if (error) return toast("Não foi possível salvar a página.");
        paginas[paginaAtual] = dados;
        toast("Página salva! Já vale no site.");
      }
    });
  }
  function redesenharListas() {
    $("#listaAvisos").innerHTML = cfg.avisos.map(linhaAviso).join("");
    $("#listaMenu").innerHTML = cfg.menu.map(linhaMenu).join("");
    $("#listaBanners").innerHTML = cfg.banners.map(cartaoBanner).join("");
  }

  /* =========================================================
     FRETE
     ========================================================= */
  const linhaRegra = (r) => `
    <div class="cfg-linha cfg-linha-regra" data-linha="regra">
      <input class="campo" data-k="nome" maxlength="40" value="${esc(r.nome || "")}" placeholder="Ex.: Nordeste">
      <input class="campo" data-k="ufs" maxlength="80" value="${esc(r.ufs || "")}" placeholder="Estados: BA, SE, PE">
      <input class="campo" data-k="cepDe" maxlength="9" value="${esc(r.cepDe || "")}" placeholder="CEP de" inputmode="numeric">
      <input class="campo" data-k="cepAte" maxlength="9" value="${esc(r.cepAte || "")}" placeholder="CEP até" inputmode="numeric">
      <span class="cfg-rs"><small>R$</small><input class="campo" data-k="minimo" type="number" min="0" step="0.01" value="${num(r.minimo, "")}" placeholder="Mínimo"></span>
      <button type="button" class="cfg-icone cfg-tirar" data-tirar-regra title="Tirar">×</button>
    </div>`;

  function renderizarFrete() {
    const f = cfg.frete, l = f.local;
    $("#painelFrete").innerHTML = `
      <form class="perfil-form cfg-form" id="formFrete" autocomplete="off">
        <fieldset>
          <legend>Frete grátis e prazo</legend>
          <div class="perfil-campos">
            <label>Frete grátis acima de (R$)<input class="campo" name="gratisAcima" type="number" min="0" step="0.01" value="${num(f.gratisAcima)}"></label>
            <label>Frete fora disso (R$)<input class="campo" name="fixo" type="number" min="0" step="0.01" value="${num(f.fixo)}"><small>Deixe 0 para "a combinar" pelo WhatsApp.</small></label>
            <label>Dias para preparar e postar<input class="campo" name="prazoPreparo" type="number" min="0" max="30" step="1" value="${num(f.prazoPreparo)}"><small>Dias úteis. Aparece no produto e no checkout.</small></label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Frete grátis por região</legend>
          <p class="cfg-dica">Um valor mínimo diferente para alguns estados ou faixas de CEP (ex.: Bahia a partir de R$ 199). Vale a primeira regra que combinar com o endereço; quem não se encaixa usa o valor geral acima.
            Para dar frete grátis com cupom, marque "Dá frete grátis" na tela de Cupons.</p>
          <div class="cfg-lista" id="listaRegras">${f.regras.map(linhaRegra).join("")}</div>
          <button type="button" class="cfg-mais" data-add-regra>+ Adicionar regra</button>
        </fieldset>

        <fieldset>
          <legend>Entrega na cidade</legend>
          <label class="cfg-check cfg-chave"><input type="checkbox" name="localAtivo" ${caixa(l.ativo)}> Oferecer motoboy e retirada para clientes da cidade</label>
          <div class="perfil-campos">
            <label>Cidade<input class="campo" name="cidade" maxlength="60" value="${esc(l.cidade || "")}"></label>
            <label>UF<input class="campo" name="uf" maxlength="2" value="${esc(l.uf || "")}"></label>
          </div>
          <div class="cfg-dupla">
            <div class="cfg-sub">
              <label class="cfg-check"><input type="checkbox" name="motoboyAtivo" ${caixa(l.motoboy.ativo)}> <b>Motoboy</b></label>
              <div class="perfil-campos">
                <label>Taxa (R$)<input class="campo" name="motoboyTaxa" type="number" min="0" step="0.01" value="${num(l.motoboy.taxa)}"></label>
                <label>Prazo mostrado<input class="campo" name="motoboyPrazo" maxlength="60" value="${esc(l.motoboy.prazo || "")}"></label>
              </div>
            </div>
            <div class="cfg-sub">
              <label class="cfg-check"><input type="checkbox" name="retiradaAtivo" ${caixa(l.retirada.ativo)}> <b>Retirada</b></label>
              <div class="perfil-campos">
                <label>Taxa (R$)<input class="campo" name="retiradaTaxa" type="number" min="0" step="0.01" value="${num(l.retirada.taxa)}"></label>
                <label>Onde retirar<input class="campo" name="retiradaEndereco" maxlength="120" value="${esc(l.retirada.endereco || "")}" placeholder="Combinamos pelo WhatsApp"></label>
              </div>
            </div>
          </div>
          <p class="cfg-dica">As opções aparecem no checkout só quando o endereço da cliente é dessa cidade. Desmarque a caixa de cima para pausar tudo de uma vez.</p>
        </fieldset>
        <p class="cfg-alerta">Depois de salvar, o checkout já mostra os valores novos. Para o <b>valor cobrado</b> seguir as mesmas regras, a função de pagamentos precisa estar atualizada (veja a explicação que mandei no chat).</p>
        <div class="perfil-acoes"><button class="btn btn-escuro" type="submit">Salvar frete</button></div>
      </form>`;
  }

  function lerRegras() {
    return $$("#listaRegras [data-linha]").map((l) => ({
      nome: l.querySelector("[data-k=nome]").value.trim(),
      ufs: l.querySelector("[data-k=ufs]").value.toUpperCase().replace(/[^A-Z,\s]/g, "").trim(),
      cepDe: l.querySelector("[data-k=cepDe]").value.trim(),
      cepAte: l.querySelector("[data-k=cepAte]").value.trim(),
      minimo: num(l.querySelector("[data-k=minimo]").value),
    }));
  }

  function ligarFrete() {
    const s = $("#painelFrete");
    s.addEventListener("click", (e) => {
      if (e.target.closest("[data-add-regra]")) {
        cfg.frete.regras = lerRegras();
        cfg.frete.regras.push({ nome: "", ufs: "", cepDe: "", cepAte: "", minimo: 0 });
        $("#listaRegras").innerHTML = cfg.frete.regras.map(linhaRegra).join("");
      }
      const tirar = e.target.closest("[data-tirar-regra]");
      if (tirar) {
        const linhas = $$("#listaRegras [data-linha]");
        const i = linhas.indexOf(tirar.closest("[data-linha]"));
        cfg.frete.regras = lerRegras();
        cfg.frete.regras.splice(i, 1);
        $("#listaRegras").innerHTML = cfg.frete.regras.map(linhaRegra).join("");
      }
    });
    s.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target;
      const regras = lerRegras().filter((r) => r.ufs || (r.cepDe && r.cepAte));
      cfg.frete = {
        ...cfg.frete,
        gratisAcima: num(f.gratisAcima.value),
        fixo: num(f.fixo.value),
        prazoPreparo: Math.round(num(f.prazoPreparo.value)),
        regras,
        local: {
          ativo: f.localAtivo.checked,
          cidade: f.cidade.value.trim(),
          uf: f.uf.value.trim().toUpperCase(),
          motoboy: { ativo: f.motoboyAtivo.checked, taxa: num(f.motoboyTaxa.value), prazo: f.motoboyPrazo.value.trim() },
          retirada: { ativo: f.retiradaAtivo.checked, taxa: num(f.retiradaTaxa.value), endereco: f.retiradaEndereco.value.trim() },
        },
      };
      if (cfg.frete.local.ativo && (!cfg.frete.local.cidade || cfg.frete.local.uf.length !== 2)) return toast("Preencha a cidade e a UF da entrega local.");
      await salvar(f.querySelector("[type=submit]"), "Frete salvo!");
      $("#listaRegras").innerHTML = cfg.frete.regras.map(linhaRegra).join("");
    });
  }

  /* =========================================================
     CONFIGURAÇÕES (pagamento, contato, manutenção)
     ========================================================= */
  function renderizarConfig() {
    const p = cfg.pagamento, c = cfg.contato, m = cfg.manutencao;
    const previa = `${location.origin}${location.pathname.replace(/admin\.html$/, "")}?previa=1`;
    $("#painelConfig").innerHTML = `
      <form class="perfil-form cfg-form" id="formConfig" autocomplete="off">
        <fieldset>
          <legend>Pagamento</legend>
          <div class="perfil-campos">
            <label>Parcelas sem juros (máximo)<input class="campo" name="parcelasSemJuros" type="number" min="1" max="12" step="1" value="${num(p.parcelasSemJuros, 1)}"></label>
            <label>Parcela mínima (R$)<input class="campo" name="parcelaMinima" type="number" min="1" step="0.01" value="${num(p.parcelaMinima, 1)}"></label>
            <label>Desconto no Pix (%)<input class="campo" name="descontoPix" type="number" min="0" max="50" step="0.5" value="${num(p.descontoPix)}"><small>0 = sem desconto. Vale sobre os produtos (depois do cupom).</small></label>
          </div>
          <div class="cfg-cofre">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>
            <p><b>Tokens do Mercado Pago não ficam aqui, de propósito.</b> O site é público: qualquer coisa salva nestas telas pode ser lida pelo navegador. Quem tiver o token de acesso consegue mexer no dinheiro da conta (estornos, cobranças). Por isso ele fica guardado só nos <i>Secrets</i> do Supabase, onde apenas a função de pagamentos lê. Para trocar: Supabase → Edge Functions → Secrets → <code>MP_ACCESS_TOKEN</code>.</p>
          </div>
        </fieldset>

        <fieldset>
          <legend>Contato (rodapé, botões de WhatsApp e chat)</legend>
          <div class="perfil-campos">
            <label>WhatsApp com DDD<input class="campo" name="whatsapp" maxlength="20" inputmode="tel" value="${esc(c.whatsapp || "")}" placeholder="77 99999-9999"><small>Só números; o 55 do Brasil entra sozinho.</small></label>
            <label>Instagram<input class="campo" name="instagram" maxlength="120" value="${esc(c.instagram || "")}" placeholder="@mavelir ou link"></label>
            <label class="largo">E-mail de atendimento<input class="campo" name="email" type="email" maxlength="120" value="${esc(c.email || "")}"></label>
          </div>
        </fieldset>

        <fieldset class="${m.ativo ? "cfg-manutencao-ligada" : ""}">
          <legend>Modo manutenção / pré-lançamento</legend>
          <label class="cfg-check cfg-chave"><input type="checkbox" name="manutencao" ${caixa(m.ativo)}> Mostrar a tela "Em breve" no lugar da loja</label>
          <div class="perfil-campos">
            <label>Título<input class="campo" name="mTitulo" maxlength="40" value="${esc(m.titulo || "")}" placeholder="Em breve"></label>
            <label>Data do lançamento <em>(opcional)</em><input class="campo" name="mData" type="date" value="${esc(m.data || "")}"></label>
            <label class="largo">Texto<input class="campo" name="mTexto" maxlength="160" value="${esc(m.texto || "")}" placeholder="Nova coleção chegando. Fique de olho!"></label>
          </div>
          <p class="cfg-dica">Enquanto estiver ligado, as clientes veem só a tela "Em breve" (com Instagram e WhatsApp). Você continua vendo a loja normal por este link de prévia:
            <a href="${esc(previa)}" target="_blank" rel="noopener">${esc(previa)}</a></p>
        </fieldset>
        <div class="perfil-acoes"><button class="btn btn-escuro" type="submit">Salvar configurações</button></div>
      </form>`;
  }

  function ligarConfig() {
    $("#painelConfig").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target;
      let whats = f.whatsapp.value.replace(/\D/g, "");
      if (whats && whats.length <= 11) whats = "55" + whats;
      if (whats && (whats.length < 12 || whats.length > 13)) return toast("Confira o WhatsApp: DDD + número.");
      let insta = f.instagram.value.trim();
      if (insta && !/^https?:\/\//i.test(insta)) insta = `https://instagram.com/${insta.replace(/^@/, "")}`;
      cfg.pagamento = {
        parcelasSemJuros: Math.min(12, Math.max(1, Math.round(num(f.parcelasSemJuros.value, 1)))),
        parcelaMinima: Math.max(1, num(f.parcelaMinima.value, 1)),
        descontoPix: Math.min(50, Math.max(0, num(f.descontoPix.value))),
      };
      cfg.contato = { whatsapp: whats, instagram: insta, email: f.email.value.trim() };
      cfg.manutencao = { ativo: f.manutencao.checked, titulo: f.mTitulo.value.trim(), texto: f.mTexto.value.trim(), data: f.mData.value };
      if (cfg.manutencao.ativo && !confirm("Ligar o modo manutenção? As clientes vão ver só a tela \"Em breve\" até você desligar.")) return;
      await salvar(f.querySelector("[type=submit]"), cfg.manutencao.ativo ? "Salvo. A loja está em modo \"Em breve\"." : "Configurações salvas!");
      renderizarConfig();
    });
  }

  /* ---------- Abrir as seções ---------- */
  const DESENHAR = { vitrine: renderizarVitrine, frete: renderizarFrete, config: renderizarConfig };
  async function abrir(secao) {
    const alvo = { vitrine: "#painelVitrine", frete: "#painelFrete", config: "#painelConfig" }[secao];
    if (!carregado) {
      $(alvo).innerHTML = `<p class="cfg-dica">Carregando…</p>`;
      if (!(await carregar())) { $(alvo).innerHTML = `<p class="cfg-dica">Não foi possível carregar.</p>`; return; }
    }
    DESENHAR[secao]();
  }
  $$(".lateral-item[data-secao=vitrine], .lateral-item[data-secao=frete], .lateral-item[data-secao=config]").forEach((b) =>
    b.addEventListener("click", () => abrir(b.dataset.secao)));
  ligarVitrine();
  ligarFrete();
  ligarConfig();
  window.abrirConfigLoja = abrir;
})();
