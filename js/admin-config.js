/* =========================================================
   MAVÉLIR — Painel: Vitrine, Frete e Configurações
   Tudo fica na tabela loja_config (uma linha, campo "dados")
   e os textos institucionais na tabela paginas.
   Nada de chave secreta aqui: o token do Mercado Pago fica
   só nos Secrets do Supabase.
   ========================================================= */
(() => {
  const $$ = (s) => [...document.querySelectorAll(s)]; // lista de verdade (map, indexOf)
  // Destinos de links (menu, banner, seções). As categorias vêm da aba Categorias.
  const DESTINOS_FIXOS = [
    ["novidades", "Lançamentos (novidades)"],
    ["todos", "Todos os produtos"],
    ["roupas", "Roupas (todas)"],
    ["acessorios", "Acessórios (todos)"],
    ["promocoes", "Promoções"],
    ["#sobre", "Nossa história (na página inicial)"],
    ["pagina:trocas", "Página: Trocas e devoluções"],
    ["pagina:guia-medidas", "Página: Guia de medidas"],
    ["pagina:faq", "Página: Perguntas frequentes"],
    ["__link", "Outro link (endereço da internet)…"],
  ];
  const destinos = () => {
    const cats = LojaConfig.categorias(cfg || LojaConfig.dados).map((c) => [c.v, `Categoria: ${c.n}`]);
    return [...DESTINOS_FIXOS.slice(0, 4), ...cats, ...DESTINOS_FIXOS.slice(4)];
  };
  const PAGINAS = [
    ["nossa-historia", "Nossa história"],
    ["trocas", "Trocas e devoluções"],
    ["guia-medidas", "Guia de medidas"],
    ["faq", "Perguntas frequentes"],
    ["privacidade", "Privacidade"],
    ["termos", "Termos de uso"],
  ];

  let cfg = null;          // configuração em edição
  let paginas = {};        // slug → { titulo, conteudo }
  let paginaAtual = "nossa-historia";
  let carregado = false;

  const num = (v, padrao = 0) => (v === "" || v == null || isNaN(Number(v)) ? padrao : Number(v));
  const caixa = (marcado) => (marcado ? "checked" : "");

  function opcoesDestino(valor) {
    const conhecido = destinos().some(([v]) => v === valor);
    return destinos().map(([v, r]) => `<option value="${v}" ${(conhecido ? v === valor : v === "__link") ? "selected" : ""}>${r}</option>`).join("");
  }
  const campoLink = (valor) => {
    const conhecido = destinos().some(([v]) => v === valor);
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
        <fieldset class="pi-fieldset">
          <legend>Página inicial</legend>
          <p class="cfg-dica">Arraste pelo <b>⠿</b> para mudar a ordem, use o <b>olho</b> para mostrar ou esconder e clique no nome para editar a seção e a animação. Depois clique em <b>Salvar vitrine</b>.</p>
          <div class="pi-editor" id="editorInicio"></div>
        </fieldset>

        <fieldset id="fsAvisos">
          <legend>Barra de avisos (topo do site)</legend>
          <p class="cfg-dica">As frases que passam na faixa escura do topo. No celular aparece só a primeira.</p>
          <div class="cfg-lista" id="listaAvisos">${cfg.avisos.map(linhaAviso).join("")}</div>
          <button type="button" class="cfg-mais" data-add="aviso">+ Adicionar aviso</button>
        </fieldset>

        <fieldset id="fsBanners">
          <legend>Banner principal</legend>
          <p class="cfg-dica">Aparece o primeiro banner ativo que estiver dentro das datas. Deixe as datas em branco para valer sempre. Use várias linhas para programar campanhas (ex.: Black Friday de 24 a 30/11).</p>
          <div class="cfg-banners" id="listaBanners">${cfg.banners.map(cartaoBanner).join("")}</div>
          <button type="button" class="cfg-mais" data-add="banner">+ Adicionar banner</button>
        </fieldset>

        <fieldset id="fsMenu">
          <legend>Menu do topo</legend>
          <p class="cfg-dica">Mude os nomes, a ordem (setas) e esconda o que não quiser mostrar. O destino é a categoria ou página que abre.</p>
          <div class="cfg-lista" id="listaMenu">${cfg.menu.map(linhaMenu).join("")}</div>
          <button type="button" class="cfg-mais" data-add="menu">+ Adicionar item</button>
        </fieldset>

        <fieldset id="fsDestaques">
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
    secoesEdit = LojaConfig.secoesInicio(cfg);
    desenharInicio();
  }

  /* =========================================================
     PÁGINA INICIAL — ordem, mostrar/esconder, novas seções
     ========================================================= */
  let secoesEdit = [];
  let secaoAberta = null;
  let arrastando = null;
  const SVG = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONE = {
    cabecalho: SVG(`<rect x="3" y="4" width="18" height="16" rx="2" stroke-dasharray="2 2"/><path d="M3 4h18v5H3z" fill="currentColor"/>`),
    rodape: SVG(`<rect x="3" y="4" width="18" height="16" rx="2" stroke-dasharray="2 2"/><path d="M3 15h18v5H3z" fill="currentColor"/>`),
    banner: SVG(`<rect x="3" y="4" width="18" height="13" rx="2"/><path d="m3 14 5-4 4 3 3-2 6 4"/><circle cx="15.5" cy="8.5" r="1.3"/><path d="M8 20.5h.01M12 20.5h.01M16 20.5h.01"/>`),
    imagem: SVG(`<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-4 4 3 3-2 6 4"/><circle cx="15.5" cy="9" r="1.4"/>`),
    banners3: SVG(`<rect x="2.5" y="6" width="5.5" height="12" rx="1"/><rect x="9.25" y="6" width="5.5" height="12" rx="1"/><rect x="16" y="6" width="5.5" height="12" rx="1"/>`),
    texto: SVG(`<path d="M4 6h16M4 10h16M4 14h10"/><rect x="4" y="17" width="9" height="3.5" rx="1.75"/>`),
    colecao: SVG(`<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><path d="M4 15h7M4 18.5h5M13 15h7M13 18.5h5"/>`),
    apresentacao: SVG(`<path d="M6 6h12M8 10h8"/><rect x="7" y="14" width="10" height="4" rx="2"/>`),
    vantagens: SVG(`<path d="M3 12h4M10 12h4M17 12h4"/><circle cx="5" cy="8" r="1.5"/><circle cx="12" cy="8" r="1.5"/><circle cx="19" cy="8" r="1.5"/>`),
    categorias: SVG(`<circle cx="6" cy="9" r="3"/><circle cx="12" cy="9" r="3"/><circle cx="18" cy="9" r="3"/><path d="M4 16h4M10 16h4M16 16h4"/>`),
    destaques: SVG(`<path d="m12 3 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>`),
    loja: SVG(`<path d="M4 8h16l-1.5 12h-13z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>`),
    sobre: SVG(`<path d="M5 4h10l4 4v12H5z"/><path d="M9 11h6M9 15h6"/>`),
    newsletter: SVG(`<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>`),
    instagram: SVG(`<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor"/>`),
    tiktok: SVG(`<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.6 2.2 4.4 5 4.6"/>`),
  };
  const OLHO = SVG(`<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>`);
  const OLHO_FECHADO = SVG(`<path d="M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 6.6C3.7 8.4 2 12 2 12s3.5 6.5 10 6.5c1.6 0 3-.4 4.3-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>`);
  const NOVOS = {
    texto: { nome: "Texto e botão", padrao: { titulo: "Um título para chamar atenção", texto: "", botao: "Ver coleção", link: "novidades", fundo: "claro" } },
    imagem: { nome: "Imagem com chamada", padrao: { titulo: "Nova coleção", sub: "", botao: "Conferir", link: "novidades", imagem: "" } },
    banners3: { nome: "3 Banners", padrao: { titulo: "", itens: [{ imagem: "", titulo: "Vestidos", link: "vestidos" }, { imagem: "", titulo: "Conjuntos", link: "conjuntos" }, { imagem: "", titulo: "Acessórios", link: "acessorios" }] } },
    colecao: { nome: "Coleção de produtos", padrao: { titulo: "Lançamentos", sobretitulo: "", filtro: "novidades", limite: 4, botao: "Ver todos" } },
    instagram: { nome: "Instagram (posts)", padrao: { titulo: "Siga a MAVÉLIR", usuario: "", modo: "carrossel", posts: [] } },
    tiktok: { nome: "TikTok (vídeos)", padrao: { titulo: "MAVÉLIR no TikTok", usuario: "", modo: "carrossel", posts: [] } },
  };
  const ANIMACOES = [["nenhuma", "Sem animação"], ["surgir", "Surgir de baixo"], ["esmaecer", "Aparecer suave"], ["esquerda", "Entrar pela esquerda"], ["direita", "Entrar pela direita"], ["zoom", "Zoom suave"]];
  const filtros = () => destinos().filter(([v]) => !v.startsWith("#") && !v.startsWith("pagina:") && v !== "__link");
  const fixaDe = (id) => LojaConfig.SECOES_FIXAS.find((f) => f.id === id);
  const nomeSecao = (s) => (fixaDe(s.id) ? fixaDe(s.id).nome : (NOVOS[s.tipo] || { nome: s.tipo }).nome);
  const detalheSecao = (s) => {
    if (s.tipo === "colecao") return `${(filtros().find(([v]) => v === s.filtro) || ["", ""])[1]} · ${s.limite || 4} produtos`;
    if (s.tipo === "texto" || s.tipo === "imagem" || s.tipo === "banners3") return s.titulo || "";
    if (s.id === "destaques") return `${(cfg.destaques.ids || []).length} produtos escolhidos`;
    if (s.tipo === "instagram" && s.fonte === "auto") return `Automático · últimos ${s.quantidade || 6} posts`;
    if (s.tipo === "instagram" || s.tipo === "tiktok") {
      const n = (s.posts || []).length;
      const nome = s.tipo === "tiktok" ? (n === 1 ? "vídeo" : "vídeos") : (n === 1 ? "post" : "posts");
      return `${n} ${nome}${s.usuario ? ` · ${s.usuario}` : ""}`;
    }
    return "";
  };
  const MAX_POSTS = 8;
  // Lista de produtos para "Comprar o look" (o painel já carregou os produtos)
  const opcoesProduto = (valor) => `<option value="">Nenhum</option>${(typeof produtos !== "undefined" ? produtos : [])
    .map((p) => `<option value="${p.id}" ${String(valor) === String(p.id) ? "selected" : ""}>${esc(p.nome)}</option>`).join("")}`;
  const opcoes = (lista, valor) => lista.map(([v, r]) => `<option value="${v}" ${String(valor) === v ? "selected" : ""}>${r}</option>`).join("");
  const destinoCampo = (valor) => `<span class="cfg-destino"><select class="campo" data-k="destino">${opcoesDestino(valor || "novidades")}</select>${campoLink(valor || "novidades")}</span>`;
  const fotoCampo = (url, caminho) => `
    <div class="pi-foto">
      ${url ? `<img src="${esc(url)}" alt="">` : `<span>Sem foto</span>`}
      <label class="cfg-enviar">${url ? "Trocar" : "Enviar"} foto<input type="file" accept="image/*" data-pi-foto="${caminho}" hidden></label>
    </div>`;

  function configSecao(s, i) {
    const comum = `
      <div class="pi-config-topo">
        <label>Animação ao aparecer<select class="campo" data-pk="animacao">${opcoes(ANIMACOES, s.animacao || "nenhuma")}</select></label>
        <span class="cfg-espaco"></span>
        <button type="button" class="cfg-icone" data-pi-mover="-1" title="Subir" ${i === 0 ? "disabled" : ""}>↑</button>
        <button type="button" class="cfg-icone" data-pi-mover="1" title="Descer" ${i === secoesEdit.length - 1 ? "disabled" : ""}>↓</button>
      </div>`;
    let campos = "";
    if (s.tipo === "texto") campos = `
      <div class="perfil-campos">
        <label>Texto pequeno acima <em>(opcional)</em><input class="campo" data-pk="sobretitulo" maxlength="40" value="${esc(s.sobretitulo || "")}"></label>
        <label>Título<input class="campo" data-pk="titulo" maxlength="80" value="${esc(s.titulo || "")}"></label>
        <label class="largo">Texto<textarea class="campo" data-pk="texto" rows="3" maxlength="800">${esc(s.texto || "")}</textarea></label>
        <label>Texto do botão <em>(vazio = sem botão)</em><input class="campo" data-pk="botao" maxlength="30" value="${esc(s.botao || "")}"></label>
        <label>O botão leva para${destinoCampo(s.link)}</label>
        <label>Fundo<select class="campo" data-pk="fundo">${opcoes([["claro", "Claro"], ["escuro", "Escuro (vinho)"]], s.fundo || "claro")}</select></label>
      </div>`;
    if (s.tipo === "imagem") campos = `
      <div class="pi-com-foto">${fotoCampo(s.imagem, "imagem")}
        <div class="perfil-campos">
          <label>Título<input class="campo" data-pk="titulo" maxlength="60" value="${esc(s.titulo || "")}"></label>
          <label>Frase pequena<input class="campo" data-pk="sub" maxlength="60" value="${esc(s.sub || "")}"></label>
          <label>Texto do botão<input class="campo" data-pk="botao" maxlength="30" value="${esc(s.botao || "")}"></label>
          <label>Ao clicar, leva para${destinoCampo(s.link)}</label>
        </div>
      </div>`;
    if (s.tipo === "banners3") campos = `
      <div class="perfil-campos"><label class="largo">Título da seção <em>(opcional)</em><input class="campo" data-pk="titulo" maxlength="60" value="${esc(s.titulo || "")}"></label></div>
      <div class="pi-itens">${(s.itens || []).map((it, n) => `
        <div class="pi-item" data-item="${n}">
          ${fotoCampo(it.imagem, `itens.${n}.imagem`)}
          <label>Nome<input class="campo" data-pk="itens.${n}.titulo" maxlength="30" value="${esc(it.titulo || "")}"></label>
          <label>Leva para${destinoCampo(it.link)}</label>
        </div>`).join("")}</div>`;
    if (s.tipo === "colecao") campos = `
      <div class="perfil-campos">
        <label>Título<input class="campo" data-pk="titulo" maxlength="60" value="${esc(s.titulo || "")}"></label>
        <label>Texto pequeno acima <em>(opcional)</em><input class="campo" data-pk="sobretitulo" maxlength="40" value="${esc(s.sobretitulo || "")}"></label>
        <label>Quais produtos<select class="campo" data-pk="filtro">${opcoes(filtros(), s.filtro || "novidades")}</select></label>
        <label>Quantos mostrar<select class="campo" data-pk="limite">${opcoes([["2", "2"], ["3", "3"], ["4", "4"], ["6", "6"], ["8", "8"], ["12", "12"]], String(s.limite || 4))}</select></label>
        <label>Texto do botão<input class="campo" data-pk="botao" maxlength="30" value="${esc(s.botao || "")}"></label>
      </div>`;
    if (s.tipo === "instagram" && s.fonte === "auto") {
      campos = `
      <div class="perfil-campos">
        <label>Título<input class="campo" data-pk="titulo" maxlength="60" value="${esc(s.titulo || "")}"></label>
        <label>Posts<select class="campo" data-pk="fonte">${opcoes([["auto", "Automático: os últimos do Instagram"], ["manual", "Manual: eu escolho cada um"]], "auto")}</select></label>
        <label>Quantos mostrar<select class="campo" data-pk="quantidade">${opcoes([["3", "3"], ["4", "4"], ["6", "6"], ["8", "8"], ["12", "12"]], String(s.quantidade || 6))}</select></label>
        <label>Como mostrar<select class="campo" data-pk="modo">${opcoes([["carrossel", "Carrossel (passa sozinho)"], ["grade", "Lado a lado, sem passar"]], s.modo || "carrossel")}</select></label>
      </div>
      <p class="cfg-dica">Os posts novos aparecem sozinhos no site (a lista é atualizada a cada 1 hora). Se quiser, marque um produto em cada post para o botão "Comprar o look".</p>
      <div class="ig-conexao" data-ig-conexao>
        <span class="ig-status">Verificando a conexão…</span>
        <button type="button" class="btn btn-contorno-escuro btn-pequeno" data-ig-atualizar>Atualizar agora</button>
      </div>
      <div class="pi-posts ig-posts" data-ig-posts></div>`;
      setTimeout(() => statusInstagram(s, false), 0);
    } else if (s.tipo === "instagram" || s.tipo === "tiktok") {
      const tk = s.tipo === "tiktok";
      const posts = s.posts || [];
      campos = `
      <div class="perfil-campos">
        <label>Título<input class="campo" data-pk="titulo" maxlength="60" value="${esc(s.titulo || "")}"></label>
        ${tk ? "" : `<label>Posts<select class="campo" data-pk="fonte">${opcoes([["manual", "Manual: eu escolho cada um"], ["auto", "Automático: os últimos do Instagram"]], "manual")}</select></label>`}
        <label>Seu perfil<input class="campo" data-pk="usuario" maxlength="40" placeholder="@mavelir" value="${esc(s.usuario || "")}"></label>
        <label>Como mostrar<select class="campo" data-pk="modo">${opcoes([["carrossel", "Carrossel (passa sozinho)"], ["grade", "Lado a lado, sem passar"]], s.modo || "carrossel")}</select></label>
      </div>
      <p class="cfg-dica">${tk
        ? "Cole o link de cada vídeo (Compartilhar → Copiar link). A capa é buscada sozinha; se preferir, envie uma foto de capa. Na loja o vídeo só carrega quando a cliente clica no play, então não pesa a página."
        : "Para cada post: envie a foto (salve a imagem do post ou use a mesma que postou) e cole o link do post (••• → Copiar link). Ao clicar, a cliente vai para o post no Instagram ou para o produto marcado."}
        Use de 3 a 6 para ficar leve.</p>
      <div class="pi-posts ${tk ? "vertical" : ""}">${posts.map((p, n) => `
        <div class="pi-post" data-post="${n}">
          ${fotoCampo(p.imagem, `posts.${n}.imagem`)}
          <label>Link do ${tk ? "vídeo" : "post"}<input class="campo" data-pk="posts.${n}.link" maxlength="300" placeholder="${tk ? "https://www.tiktok.com/@…/video/…" : "https://www.instagram.com/p/…"}" value="${esc(p.link || "")}"></label>
          <label>Comprar o look <em>(opcional)</em><select class="campo" data-pk="posts.${n}.produto">${opcoesProduto(p.produto)}</select></label>
          <div class="pi-post-acoes">
            <button type="button" class="cfg-icone" data-pi-post-mover="-1" title="Para a esquerda" ${n === 0 ? "disabled" : ""}>←</button>
            <button type="button" class="cfg-icone" data-pi-post-mover="1" title="Para a direita" ${n === posts.length - 1 ? "disabled" : ""}>→</button>
            <button type="button" class="cfg-icone cfg-tirar" data-pi-post-tirar title="Tirar">×</button>
          </div>
        </div>`).join("")}
        ${posts.length < MAX_POSTS ? `<button type="button" class="pi-post-novo" data-pi-post-novo>+ ${tk ? "Adicionar vídeo" : "Adicionar post"}</button>` : ""}
      </div>`;
    }
    const dicas = {
      destaques: `Os produtos são escolhidos em <a href="#fsDestaques" data-pi-ir="fsDestaques">Destaques da página inicial</a>, mais abaixo.`,
      sobre: `O texto é editado em <b>Páginas institucionais → Nossa história</b>, no fim desta tela.`,
      loja: `É a vitrine com todos os produtos e filtros. Fica sempre visível, porque o menu e os banners levam até ela.`,
      apresentacao: `Texto "Venha conhecer a MAVÉLIR" com o botão para Nossa história.`,
      vantagens: `Faixa com frete grátis, parcelas, troca fácil e atendimento.`,
      categorias: `Círculos com as categorias (Vestidos, Blusas…).`,
      newsletter: `Caixa para a cliente deixar o e-mail.`,
    };
    return `<div class="pi-config" data-sec-config="${esc(s.id)}">${comum}${campos}${dicas[s.id] ? `<p class="cfg-dica">${dicas[s.id]}</p>` : ""}
      ${fixaDe(s.id) ? "" : `<div class="pi-config-rodape"><button type="button" class="ff-link cfg-apagar-secao" data-pi-remover>Remover esta seção</button></div>`}</div>`;
  }

  function desenharInicio() {
    const caixa = $("#editorInicio");
    if (!caixa) return;
    const b = cfg.inicio.banner;
    const ativos = LojaConfig.bannersAtuais(cfg).length;
    caixa.innerHTML = `
      <div class="pi-bloco">
        <div class="pi-linha pi-fixa"><span class="pi-icone">${ICONE.cabecalho}</span><button type="button" class="pi-nome" data-pi-ir="fsMenu">Cabeçalho<small>avisos e menu do topo</small></button></div>
      </div>
      <div class="pi-bloco" id="piLista">
        <div class="pi-linha pi-fixa ${secaoAberta === "banner" ? "aberta" : ""}" data-sec="banner">
          <span class="pi-icone">${ICONE.banner}</span>
          <button type="button" class="pi-nome" data-pi-abrir>Banner principal<small>${b.modo === "carrossel" ? `Carrossel · ${ativos} ${ativos === 1 ? "banner ativo" : "banners ativos"}` : "Banner fixo"}</small></button>
        </div>
        ${secaoAberta === "banner" ? `
        <div class="pi-config">
          <div class="perfil-campos">
            <label>Como mostrar<select class="campo" data-pb="modo">${opcoes([["fixo", "Um banner fixo"], ["carrossel", "Carrossel (passa sozinho)"]], b.modo)}</select></label>
            <label>Animação da troca<select class="campo" data-pb="transicao" ${b.modo === "carrossel" ? "" : "disabled"}>${opcoes([["deslizar", "Deslizar para o lado"], ["esmaecer", "Esmaecer (fade)"], ["zoom", "Zoom suave"], ["subir", "Subir"]], b.transicao)}</select></label>
            <label>Trocar a cada<select class="campo" data-pb="intervalo" ${b.modo === "carrossel" ? "" : "disabled"}>${opcoes([["4", "4 segundos"], ["6", "6 segundos"], ["8", "8 segundos"], ["10", "10 segundos"]], String(b.intervalo || 6))}</select></label>
            <label class="cfg-check pi-check"><input type="checkbox" data-pb="setas" ${b.setas !== false ? "checked" : ""} ${b.modo === "carrossel" ? "" : "disabled"}> Mostrar setas</label>
          </div>
          <p class="cfg-dica">${b.modo === "carrossel" && ativos < 2 ? "<b>Atenção:</b> o carrossel precisa de 2 ou mais banners ativos. " : ""}As fotos, textos e datas de cada banner ficam em <a href="#fsBanners" data-pi-ir="fsBanners">Banner principal</a>, mais abaixo. O carrossel passa pelos banners ativos, na ordem da lista.</p>
        </div>` : ""}
        ${secoesEdit.map((s, i) => {
          const fixa = fixaDe(s.id);
          const travada = fixa && fixa.fixa;
          return `
          <div class="pi-linha ${s.visivel === false ? "oculta" : ""} ${secaoAberta === s.id ? "aberta" : ""}" data-sec="${esc(s.id)}" draggable="true">
            <span class="pi-icone">${ICONE[s.tipo] || ICONE.texto}</span>
            <button type="button" class="pi-nome" data-pi-abrir>${esc(nomeSecao(s))}${detalheSecao(s) ? `<small>${esc(detalheSecao(s))}</small>` : ""}</button>
            <button type="button" class="pi-olho" data-pi-olho ${travada ? "disabled title=\"Sempre visível\"" : `title="${s.visivel === false ? "Mostrar no site" : "Esconder do site"}"`}>${s.visivel === false ? OLHO_FECHADO : OLHO}</button>
            <span class="pi-arrastar" title="Arraste para mudar a ordem" aria-hidden="true">⠿</span>
          </div>
          ${secaoAberta === s.id ? configSecao(s, i) : ""}`;
        }).join("")}
        <div class="pi-linha pi-adicionar">
          <span class="pi-icone">${SVG(`<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="2 2"/><path d="M12 8v8M8 12h8"/>`)}</span>
          <button type="button" class="pi-nome" data-pi-menu>Adicionar seção</button>
        </div>
        <div class="pi-menu-novo" id="piMenuNovo" hidden>${Object.entries(NOVOS).map(([t, n]) => `<button type="button" data-pi-novo="${t}"><span>${ICONE[t]}</span>${n.nome}</button>`).join("")}</div>
      </div>
      <div class="pi-bloco">
        <div class="pi-linha pi-fixa pi-apagada"><span class="pi-icone">${ICONE.rodape}</span><span class="pi-nome">Rodapé<small>contato, redes e ajuda</small></span></div>
      </div>
      <p class="pi-ver"><a href="index.html?previa=1" target="_blank" rel="noopener">Ver a página inicial ↗</a> <small>mostra o que já foi salvo</small></p>`;
  }

  // Aplica o valor de um campo na seção (aceita caminhos como "itens.0.titulo")
  function definir(obj, caminho, valor) {
    const partes = caminho.split(".");
    let o = obj;
    while (partes.length > 1) { const p = partes.shift(); o = o[p] = o[p] ?? {}; }
    o[partes[0]] = valor;
  }
  function lerSecaoAberta() {
    const box = $("[data-sec-config]");
    if (!box) return;
    const s = secoesEdit.find((x) => x.id === box.dataset.secConfig);
    if (!s) return;
    box.querySelectorAll("[data-pk]").forEach((el) => definir(s, el.dataset.pk, el.dataset.pk === "limite" ? Number(el.value) : el.value));
    const dest = box.querySelector(".pi-com-foto [data-k=destino], .perfil-campos [data-k=destino]");
    if (dest && !box.querySelector(".pi-itens")) s.link = lerDestino(dest.closest(".cfg-destino"));
    box.querySelectorAll(".pi-item").forEach((it) => { s.itens[Number(it.dataset.item)].link = lerDestino(it); });
  }

  // Instagram conectado: mostra a situação da conexão e os posts que vão para o site
  async function statusInstagram(sec, atualizar) {
    const box = $("[data-ig-conexao]");
    if (!box) return;
    const st = box.querySelector(".ig-status"), bt = box.querySelector("[data-ig-atualizar]");
    bt.disabled = true;
    if (atualizar) st.textContent = "Buscando os posts no Instagram…";
    let r = {};
    try {
      const { data } = await sb.functions.invoke("instagram", { body: { acao: atualizar ? "atualizar" : "posts" } });
      r = data || {};
    } catch { r = { erro: "falha" }; }
    bt.disabled = false;
    if (!$("[data-ig-conexao]")) return; // a seção foi fechada
    const posts = r.posts || [];
    if (r.erro === "sem-chave") {
      st.innerHTML = `<b class="ig-off">Instagram ainda não conectado.</b> Falta colar a chave <code>INSTAGRAM_TOKEN</code> no Supabase. Enquanto isso, esta seção não aparece no site.`;
    } else if (r.erro && !posts.length) {
      st.innerHTML = `<b class="ig-off">Não foi possível ler o Instagram.</b> <small>${esc(r.erro)}</small>`;
    } else {
      st.innerHTML = `<b class="ig-on">Conectado${r.usuario ? ` como @${esc(r.usuario)}` : ""}</b> · ${posts.length} posts recentes${r.erro ? ` <small>(última tentativa falhou; mostrando os já salvos)</small>` : ""}`;
    }
    const qtd = Number(sec.quantidade) || 6;
    const lista = $("[data-ig-posts]");
    if (!lista) return;
    lista.innerHTML = posts.slice(0, qtd).map((p) => `
      <div class="pi-post">
        <a class="ig-mini" href="${esc(p.link)}" target="_blank" rel="noopener" title="${esc(p.legenda || "Ver post")}"><img src="${esc(p.imagem)}" alt="" loading="lazy"></a>
        <label>Comprar o look <em>(opcional)</em><select class="campo" data-pk="looks.${esc(p.id)}">${opcoesProduto((sec.looks || {})[p.id])}</select></label>
      </div>`).join("");
  }

  function ligarInicio() {
    const s = $("#painelVitrine");
    s.addEventListener("click", (e) => {
      if (!e.target.closest("#editorInicio")) return;
      const t = (sel) => e.target.closest(sel);
      let b;
      if ((b = t("[data-pi-ir]"))) { e.preventDefault(); $(`#${b.dataset.piIr}`).scrollIntoView({ behavior: "smooth", block: "start" }); return; }
      if ((b = t("[data-pi-abrir]"))) {
        lerSecaoAberta();
        const id = b.closest("[data-sec]").dataset.sec;
        secaoAberta = secaoAberta === id ? null : id;
        return desenharInicio();
      }
      if ((b = t("[data-pi-olho]"))) {
        const sec = secoesEdit.find((x) => x.id === b.closest("[data-sec]").dataset.sec);
        lerSecaoAberta();
        sec.visivel = sec.visivel === false;
        return desenharInicio();
      }
      if ((b = t("[data-pi-mover]"))) {
        lerSecaoAberta();
        const i = secoesEdit.findIndex((x) => x.id === secaoAberta), j = i + Number(b.dataset.piMover);
        if (i < 0 || j < 0 || j >= secoesEdit.length) return;
        [secoesEdit[i], secoesEdit[j]] = [secoesEdit[j], secoesEdit[i]];
        return desenharInicio();
      }
      if (t("[data-pi-post-novo]") || t("[data-pi-post-tirar]") || t("[data-pi-post-mover]")) {
        lerSecaoAberta();
        const sec = secoesEdit.find((x) => x.id === secaoAberta);
        if (!sec) return;
        sec.posts = sec.posts || [];
        const n = t("[data-post]") ? Number(t("[data-post]").dataset.post) : -1;
        if (t("[data-pi-post-novo]")) { if (sec.posts.length < MAX_POSTS) sec.posts.push({ imagem: "", link: "", produto: "" }); }
        else if (t("[data-pi-post-tirar]")) sec.posts.splice(n, 1);
        else {
          const j = n + Number(t("[data-pi-post-mover]").dataset.piPostMover);
          if (j >= 0 && j < sec.posts.length) [sec.posts[n], sec.posts[j]] = [sec.posts[j], sec.posts[n]];
        }
        return desenharInicio();
      }
      if (t("[data-ig-atualizar]")) { lerSecaoAberta(); return statusInstagram(secoesEdit.find((x) => x.id === secaoAberta) || {}, true); }
      if (t("[data-pi-menu]")) { $("#piMenuNovo").hidden = !$("#piMenuNovo").hidden; return; }
      if ((b = t("[data-pi-novo]"))) {
        lerSecaoAberta();
        const tipo = b.dataset.piNovo;
        const nova = { id: `s${Date.now().toString(36)}`, tipo, visivel: true, animacao: "surgir", ...LojaConfig.copia(NOVOS[tipo].padrao) };
        secoesEdit.push(nova);
        secaoAberta = nova.id;
        desenharInicio();
        $(`[data-sec="${nova.id}"]`).scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (t("[data-pi-remover]")) {
        const sec = secoesEdit.find((x) => x.id === secaoAberta);
        if (!sec || !confirm(`Remover a seção "${nomeSecao(sec)}"${sec.titulo ? ` (${sec.titulo})` : ""}? Ela sai do site quando você salvar.`)) return;
        secoesEdit = secoesEdit.filter((x) => x !== sec);
        secaoAberta = null;
        return desenharInicio();
      }
    });
    s.addEventListener("change", async (e) => {
      if (!e.target.closest("#editorInicio")) return;
      const pb = e.target.dataset.pb;
      if (pb) {
        const b = cfg.inicio.banner;
        b[pb] = pb === "setas" ? e.target.checked : pb === "intervalo" ? Number(e.target.value) : e.target.value;
        if (pb === "modo") desenharInicio();
        return;
      }
      if (e.target.matches("[data-pi-foto]")) {
        const arq = e.target.files[0];
        if (!arq || !arq.type.startsWith("image/")) return toast("Escolha uma imagem.");
        lerSecaoAberta();
        const sec = secoesEdit.find((x) => x.id === secaoAberta);
        toast("Enviando a foto…");
        try {
          definir(sec, e.target.dataset.piFoto, await subirImagem(arq, "inicio"));
          desenharInicio();
          $("#formVitrine").dispatchEvent(new Event("change", { bubbles: true })); // atualiza a prévia
          toast("Foto enviada. Clique em Salvar vitrine para publicar.");
        } catch (err) { console.error(err); toast("Não foi possível enviar a foto."); }
        return;
      }
      lerSecaoAberta();
      if (e.target.dataset.pk === "fonte" || e.target.dataset.pk === "quantidade") return desenharInicio();
      if (e.target.dataset.pk === "filtro" || e.target.dataset.pk === "limite") {
        const sec = secoesEdit.find((x) => x.id === secaoAberta);
        const small = $(`[data-sec="${secaoAberta}"] .pi-nome small`);
        if (small && sec) small.textContent = detalheSecao(sec);
      }
    });
    s.addEventListener("input", (e) => { if (e.target.closest("[data-sec-config]")) lerSecaoAberta(); });
    // Arrastar e soltar
    s.addEventListener("dragstart", (e) => {
      const l = e.target.closest && e.target.closest("#piLista [data-sec][draggable]");
      if (!l) return;
      lerSecaoAberta();
      arrastando = l.dataset.sec;
      l.classList.add("arrastando");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", arrastando);
    });
    s.addEventListener("dragover", (e) => {
      const l = e.target.closest && e.target.closest("#piLista [data-sec][draggable]");
      if (!arrastando || !l) return;
      e.preventDefault();
      const r = l.getBoundingClientRect();
      $$("#piLista .pi-linha").forEach((x) => x.classList.remove("solta-antes", "solta-depois"));
      l.classList.add(e.clientY < r.top + r.height / 2 ? "solta-antes" : "solta-depois");
    });
    s.addEventListener("drop", (e) => {
      const l = e.target.closest && e.target.closest("#piLista [data-sec][draggable]");
      if (!arrastando || !l) return;
      e.preventDefault();
      const antes = l.classList.contains("solta-antes");
      const de = secoesEdit.findIndex((x) => x.id === arrastando);
      const [item] = secoesEdit.splice(de, 1);
      let para = secoesEdit.findIndex((x) => x.id === l.dataset.sec);
      if (para < 0) para = secoesEdit.length; else if (!antes) para += 1;
      secoesEdit.splice(para, 0, item);
      arrastando = null;
      desenharInicio();
    });
    s.addEventListener("dragend", () => {
      arrastando = null;
      $$("#piLista .pi-linha").forEach((x) => x.classList.remove("arrastando", "solta-antes", "solta-depois"));
    });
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
    lerSecaoAberta();
    cfg.inicio.secoes = secoesEdit.map((s) => LojaConfig.copia(s));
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
  // Reduz a imagem e envia para o armazenamento público; devolve o endereço
  async function subirImagem(arquivo, pasta = "banners") {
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
    const caminho = `${pasta}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${png ? "png" : "jpg"}`;
    const { error } = await sb.storage.from("produtos").upload(caminho, blob, { contentType: png ? "image/png" : "image/jpeg", cacheControl: "31536000" });
    if (error) throw error;
    return sb.storage.from("produtos").getPublicUrl(caminho).data.publicUrl;
  }

  async function enviarFotoBanner(arquivo, linha) {
    if (!arquivo || !arquivo.type.startsWith("image/")) return toast("Escolha uma imagem.");
    toast("Enviando a foto…");
    try {
      const url = await subirImagem(arquivo, "banners");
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
    const f = cfg.frete, l = f.local, ct = f.cotacao || {}, pac = ct.pacote || {};
    $("#painelFrete").innerHTML = `
      <form class="perfil-form cfg-form" id="formFrete" autocomplete="off">
        <fieldset>
          <legend>Frete grátis e prazo</legend>
          <div class="perfil-campos">
            <label>Frete grátis acima de (R$)<input class="campo" name="gratisAcima" type="number" min="0" step="0.01" value="${num(f.gratisAcima)}"></label>
            <label>Frete fora disso (R$)<input class="campo" name="fixo" type="number" min="0" step="0.01" value="${num(f.fixo)}"><small>Deixe 0 para "a combinar" pelo WhatsApp.</small></label>
            <label>Dias para preparar e postar<input class="campo" name="prazoPreparo" type="number" min="0" max="30" step="1" value="${num(f.prazoPreparo)}"><small>Dias úteis. Aparece no produto e no checkout.</small></label>
            <label class="cfg-check largo"><input type="checkbox" name="mostrarPrazo" ${caixa(f.mostrarPrazo)}> Mostrar prazo de entrega <small>Mostra quando a peça chega (preparo + transporte) no produto, na sacola e no checkout.</small></label>
            <label>Transporte: de (dias úteis)<input class="campo" name="transporteMin" type="number" min="0" max="60" step="1" value="${num(f.transporteMin, 3)}"></label>
            <label>até (dias úteis)<input class="campo" name="transporteMax" type="number" min="0" max="60" step="1" value="${num(f.transporteMax, 10)}"><small>Tempo dos Correios/transportadora até a cliente.</small></label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Cotação automática (Melhor Envio, SuperFrete, Frenet)</legend>
          <label class="cfg-check cfg-chave"><input type="checkbox" name="cotAtivo" ${caixa(ct.ativo)}> Calcular o frete pelo CEP da cliente e deixar ela escolher</label>
          <p class="cfg-dica">O checkout pergunta o preço às plataformas ligadas abaixo ao mesmo tempo e mostra as opções da <b>mais barata para a mais cara</b> (a mais rápida sempre aparece). O mesmo serviço em duas plataformas aparece uma vez só, pelo menor preço.
            O frete grátis (valor acima ou cupom) vale para a opção mais barata. Se nenhuma plataforma responder, vale o valor fixo acima.</p>
          <div class="perfil-campos">
            <label>CEP de onde você envia<input class="campo" name="cepOrigem" maxlength="9" inputmode="numeric" placeholder="45000-000" value="${esc(ct.cepOrigem || "")}"></label>
            <label>Quantas opções mostrar<select class="campo" name="maxOpcoes">${[3, 4, 5, 6].map((n) => `<option ${Number(ct.maxOpcoes || 4) === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>
          </div>
          <div class="cfg-plataformas">
            <label class="cfg-check"><input type="checkbox" name="cotME" ${caixa(ct.melhorenvio !== false)}> <b>Melhor Envio</b> <small>Correios, Jadlog, Loggi, J&amp;T, Azul…</small></label>
            <label class="cfg-check"><input type="checkbox" name="cotSF" ${caixa(ct.superfrete !== false)}> <b>SuperFrete</b> <small>Correios, Mini Envios, Jadlog, Loggi, J&amp;T</small></label>
            <label class="cfg-check"><input type="checkbox" name="cotFR" ${caixa(ct.frenet)}> <b>Frenet</b> <small>transportadoras do seu contrato</small></label>
          </div>
          <p class="cfg-dica"><b>Embalagem padrão</b> (usada quando o produto não tem peso e medidas em <i>Dados internos para o Bling</i>):</p>
          <div class="perfil-campos cfg-pacote">
            <label>Peso (g)<input class="campo" name="pacPeso" type="number" min="1" step="1" value="${num(pac.peso_g, 400)}"></label>
            <label>Altura (cm)<input class="campo" name="pacAltura" type="number" min="1" step="0.5" value="${num(pac.altura, 4)}"></label>
            <label>Largura (cm)<input class="campo" name="pacLargura" type="number" min="1" step="0.5" value="${num(pac.largura, 20)}"></label>
            <label>Comprimento (cm)<input class="campo" name="pacComprimento" type="number" min="1" step="0.5" value="${num(pac.comprimento, 28)}"></label>
          </div>
          <label class="cfg-check"><input type="checkbox" name="cotSeguro" ${caixa(ct.seguro)}> Declarar o valor das peças (seguro). Deixa o frete um pouco mais caro.</label>
          <p class="cfg-alerta">As chaves das plataformas <b>não ficam aqui</b>, pelo mesmo motivo do token do Mercado Pago: ficam nos <i>Secrets</i> do Supabase, com os nomes <code>MELHORENVIO_TOKEN</code>, <code>SUPERFRETE_TOKEN</code> e <code>FRENET_TOKEN</code>. Plataforma sem chave é ignorada.</p>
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
        mostrarPrazo: f.mostrarPrazo.checked,
        transporteMin: Math.round(num(f.transporteMin.value, 3)),
        transporteMax: Math.max(Math.round(num(f.transporteMin.value, 3)), Math.round(num(f.transporteMax.value, 10))),
        regras,
        cotacao: {
          ativo: f.cotAtivo.checked,
          cepOrigem: f.cepOrigem.value.replace(/\D/g, "").replace(/^(\d{5})(\d{3})$/, "$1-$2"),
          maxOpcoes: Number(f.maxOpcoes.value) || 4,
          melhorenvio: f.cotME.checked, superfrete: f.cotSF.checked, frenet: f.cotFR.checked,
          seguro: f.cotSeguro.checked,
          pacote: {
            peso_g: Math.max(1, Math.round(num(f.pacPeso.value, 400))),
            altura: Math.max(1, num(f.pacAltura.value, 4)),
            largura: Math.max(1, num(f.pacLargura.value, 20)),
            comprimento: Math.max(1, num(f.pacComprimento.value, 28)),
          },
        },
        local: {
          ativo: f.localAtivo.checked,
          cidade: f.cidade.value.trim(),
          uf: f.uf.value.trim().toUpperCase(),
          motoboy: { ativo: f.motoboyAtivo.checked, taxa: num(f.motoboyTaxa.value), prazo: f.motoboyPrazo.value.trim() },
          retirada: { ativo: f.retiradaAtivo.checked, taxa: num(f.retiradaTaxa.value), endereco: f.retiradaEndereco.value.trim() },
        },
      };
      if (cfg.frete.local.ativo && (!cfg.frete.local.cidade || cfg.frete.local.uf.length !== 2)) return toast("Preencha a cidade e a UF da entrega local.");
      if (cfg.frete.cotacao.ativo && cfg.frete.cotacao.cepOrigem.replace(/\D/g, "").length !== 8) return toast("Preencha o CEP de onde você envia para usar a cotação automática.");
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
            <label class="cfg-check largo"><input type="checkbox" name="mostrarJuros" ${caixa(p.mostrarJuros)}> Mostrar juros no parcelamento <small>Libera parcelas com juros no cartão, além das sem juros. Os juros são os do Mercado Pago e aparecem para a cliente antes de pagar. <b>Só ligue depois de republicar a função "pagamentos" no Supabase</b>; sem isso, a cobrança fica limitada às parcelas sem juros.</small></label>
            <label>Parcelas no total, com juros (máximo)<input class="campo" name="parcelasMax" type="number" min="1" max="12" step="1" value="${num(p.parcelasMax, 12)}"></label>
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
            <label>TikTok <small>(opcional)</small><input class="campo" name="tiktok" maxlength="120" value="${esc(c.tiktok || "")}" placeholder="@mavelir ou link"></label>
            <label>Pinterest <small>(opcional)</small><input class="campo" name="pinterest" maxlength="120" value="${esc(c.pinterest || "")}" placeholder="mavelir ou link"></label>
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
        mostrarJuros: f.mostrarJuros.checked,
        parcelasMax: Math.min(12, Math.max(1, Math.round(num(f.parcelasMax.value, 12)))),
      };
      if (cfg.pagamento.parcelasMax < cfg.pagamento.parcelasSemJuros) cfg.pagamento.parcelasMax = cfg.pagamento.parcelasSemJuros;
      cfg.contato = { whatsapp: whats, instagram: insta, email: f.email.value.trim(), tiktok: f.tiktok.value.trim(), pinterest: f.pinterest.value.trim() };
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
  ligarInicio();
  ligarFrete();
  ligarConfig();
  window.abrirConfigLoja = abrir;

  /* =========================================================
     PRÉVIA DA VITRINE (ao lado do editor)
     A loja abre num quadro com ?previa=1 e lê a configuração ainda
     não salva do navegador. Nada vai para o site até "Salvar vitrine".
     ========================================================= */
  (() => {
    const CHAVE = "mavelir-previa";
    const LARGURA = { computador: 1280, celular: 390 };
    let aparelho = "computador";
    let espera = null;
    let iniciada = false;
    const frame = () => $("#vtFrame");

    function ajustarEscala() {
      const tela = $("#vtTela");
      if (!tela || !frame()) return;
      const largura = LARGURA[aparelho];
      const escala = Math.min(1, tela.clientWidth / largura);
      Object.assign(frame().style, {
        width: `${largura}px`,
        height: `${tela.clientHeight / escala}px`,
        transform: `scale(${escala})`,
      });
      tela.dataset.aparelho = aparelho;
    }

    function atualizar(alterado = true) {
      if (!carregado || !$("#formVitrine")) return;
      try { lerVitrine(); localStorage.setItem(CHAVE, JSON.stringify(cfg)); } catch (e) { console.warn(e); return; }
      $("#vtEstado").textContent = alterado ? "alterações ainda não salvas" : "igual ao site";
      $("#vtEstado").classList.toggle("pendente", alterado);
      const f = frame();
      const url = `index.html?previa=1&t=${Date.now()}`;
      // Recarrega mantendo a rolagem de onde a pessoa estava olhando
      let rolagem = 0;
      try { rolagem = f.contentWindow ? f.contentWindow.scrollY : 0; } catch { /* ainda carregando */ }
      f.onload = () => {
        try {
          const w = f.contentWindow;
          w.document.addEventListener("click", (ev) => { if (ev.target.closest("a[href]")) ev.preventDefault(); }, true);
          setTimeout(() => w.scrollTo(0, rolagem), 350);
        } catch { /* mesmo site: não deve falhar */ }
      };
      f.src = url;
    }
    const agendar = () => { clearTimeout(espera); espera = setTimeout(atualizar, 700); };

    // Rola a prévia até a seção que está sendo editada
    function irParaSecao(id) {
      try {
        const doc = frame().contentDocument;
        const alvo = id === "banner" ? doc.querySelector("#inicio") : doc.querySelector(`[data-secao-inicio="${CSS.escape(id)}"]`);
        if (alvo) alvo.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch { /* prévia carregando */ }
    }

    const painel = $("#painelVitrine");
    painel.addEventListener("input", (e) => { if (e.target.closest("#formVitrine")) agendar(); });
    painel.addEventListener("change", (e) => { if (e.target.closest("#formVitrine")) agendar(); });
    painel.addEventListener("click", (e) => {
      if (!e.target.closest("#formVitrine")) return;
      const abrir = e.target.closest("[data-pi-abrir]");
      if (abrir) { const id = abrir.closest("[data-sec]").dataset.sec; setTimeout(() => irParaSecao(id), 50); return; }
      if (e.target.closest("button")) agendar(); // olho, setas, adicionar/remover seção, banners…
    }, true); // antes do editor, que redesenha a lista
    painel.addEventListener("drop", () => agendar(), true);
    painel.addEventListener("submit", (e) => {
      if (e.target.id === "formVitrine") setTimeout(() => { $("#vtEstado").textContent = "salvo no site"; $("#vtEstado").classList.remove("pendente"); }, 1500);
    });

    document.addEventListener("click", (e) => {
      let b;
      if ((b = e.target.closest("[data-vt-aparelho]"))) {
        aparelho = b.dataset.vtAparelho;
        $$("[data-vt-aparelho]").forEach((x) => x.classList.toggle("ativo", x === b));
        ajustarEscala();
      }
      if (e.target.closest("[data-vt-atualizar]")) atualizar();
      if (e.target.closest("[data-vt-esconder]")) { $("#vtPrevia").hidden = true; $("[data-vt-mostrar]").hidden = false; $(".vt-layout").classList.add("sem-previa"); }
      if (e.target.closest("[data-vt-mostrar]")) { $("#vtPrevia").hidden = false; $("[data-vt-mostrar]").hidden = true; $(".vt-layout").classList.remove("sem-previa"); ajustarEscala(); }
    });
    new ResizeObserver(ajustarEscala).observe($("#vtTela"));

    // Primeira vez que abre a Vitrine: carrega a prévia
    $$(".lateral-item[data-secao=vitrine]").forEach((b) => b.addEventListener("click", () => {
      const tentar = (n = 0) => {
        if (carregado && $("#formVitrine")) { ajustarEscala(); if (!iniciada) { iniciada = true;
          // No celular a prévia abre por cima da tela, pelo botão "Ver prévia"
          if (matchMedia("(max-width: 860px)").matches) {
            $("#vtPrevia").hidden = true; $("[data-vt-mostrar]").hidden = false; $(".vt-layout").classList.add("sem-previa");
            $("[data-vt-aparelho=celular]").click();
          } atualizar(false); } }
        else if (n < 40) setTimeout(() => tentar(n + 1), 150);
      };
      tentar();
    }));
  })();
  // Outras telas (Marketing) leem e salvam uma parte da configuração sem perder o resto
  window.ConfigLoja = {
    async obter() { if (!carregado && !(await carregar())) return null; return cfg; },
    async salvarParte(chave, valor, botao) {
      if (!carregado && !(await carregar())) return false;
      cfg[chave] = valor;
      const { error } = await sb.from("loja_config").upsert({ id: 1, dados: cfg, atualizado_em: new Date().toISOString() });
      if (botao) botao.disabled = false;
      return !error;
    },
  };
})();
