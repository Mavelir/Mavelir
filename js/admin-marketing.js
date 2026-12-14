/* =========================================================
   MAVÉLIR — Painel: Marketing
   Campanhas (gasto, visualizações, cliques), visitas e vendas que
   vieram de cada link rastreado, desempenho das hashtags e palavras,
   onde divulgar e os Pixels da Meta e do TikTok.
   ========================================================= */
(() => {
  const $$ = (s) => [...document.querySelectorAll(s)];
  const REDES = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", whatsapp: "WhatsApp", influenciadora: "Influenciadora", outro: "Outro" };
  const TIPOS = { anuncio: "Anúncio pago", organico: "Post orgânico", parceria: "Parceria" };
  const BASE = location.origin + location.pathname.replace(/[^/]*$/, "");

  let campanhas = [];
  let visitas = {};     // slug -> nº de visitas
  let origens = [];     // [{ codigo, campanha }]
  let carregado = false;
  let aba = "campanhas";
  let filtro = "todas";
  let editando = null;

  const num = (v) => (v === "" || v == null || isNaN(Number(v)) ? 0 : Number(v));
  const int = (v) => Math.max(0, Math.round(num(v)));
  const pct = (a, b) => (b ? `${((a / b) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—");
  const milhar = (n) => Number(n || 0).toLocaleString("pt-BR");
  const dataBR = (iso) => (iso ? iso.split("-").reverse().join("/") : "—");
  const normal = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const slugDe = (t) => normal(t).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "campanha";
  const tags = (t) => [...new Set(String(t || "").split(/[\s,;]+/).map((x) => x.trim().replace(/^#*/, "")).filter(Boolean).map((x) => "#" + normal(x).replace(/[^a-z0-9_]/g, "")))].filter((x) => x.length > 1);
  const palavras = (t) => [...new Set(String(t || "").split(/[,;\n]+/).map((x) => normal(x)).filter(Boolean))];
  const linkDe = (c, conteudo = "") => `${BASE}?utm_source=${c.rede}&utm_medium=${c.tipo}&utm_campaign=${c.slug}${conteudo ? `&utm_content=${slugDe(conteudo)}` : ""}`;

  /* ---------- Carregar ---------- */
  async function carregar() {
    const [rC, rO] = await Promise.all([
      sb.from("marketing_campanhas").select("*").order("inicio", { ascending: false, nullsFirst: false }).order("id", { ascending: false }),
      sb.from("marketing_origens").select("codigo,campanha"),
    ]);
    if (rC.error || rO.error) {
      $("#painelMarketing").innerHTML = `<p class="cfg-dica">Não foi possível carregar o Marketing. Confira se rodou a migração 16 no Supabase.</p>`;
      return false;
    }
    campanhas = rC.data || [];
    origens = rO.data || [];
    const contas = await Promise.all(campanhas.map((c) =>
      sb.from("marketing_visitas").select("id", { count: "exact", head: true }).eq("campanha", c.slug)));
    visitas = Object.fromEntries(campanhas.map((c, i) => [c.slug, contas[i].count || 0]));
    carregado = true;
    return true;
  }

  /* ---------- Números de cada campanha ---------- */
  function numeros(c) {
    const codigos = new Set(origens.filter((o) => o.campanha === c.slug).map((o) => o.codigo));
    const lista = (typeof pedidos !== "undefined" ? pedidos : []).filter((p) => codigos.has(p.codigo));
    const pagos = lista.filter((p) => PAGOS.includes(p.status));
    const vendas = pagos.reduce((s, p) => s + Number(p.total), 0);
    const gasto = Number(c.gasto) || 0;
    const v = visitas[c.slug] || 0;
    return {
      gasto, vendas, visitas: v, pedidos: lista.length, pagos: pagos.length,
      roas: gasto ? vendas / gasto : null,
      cpa: pagos.length && gasto ? gasto / pagos.length : null,
      ctr: c.visualizacoes ? c.cliques / c.visualizacoes : null,
      engaj: c.visualizacoes ? c.interacoes / c.visualizacoes : null,
      conversao: v ? pagos.length / v : null,
    };
  }
  function veredito(c, n) {
    if (n.gasto > 0) {
      if (n.roas === null || (!n.pagos && !n.visitas && !c.cliques)) return ["Sem dados", "neutro"];
      if (n.roas >= 3) return ["Ótima", "otima"];
      if (n.roas >= 1.5) return ["Boa", "boa"];
      if (n.roas >= 1) return ["Empatou", "media"];
      return ["Fraca", "fraca"];
    }
    if (n.pagos) return ["Vendeu", "otima"];
    if (n.visitas >= 20) return ["Trouxe visitas", "boa"];
    if (n.visitas) return ["Poucas visitas", "media"];
    return ["Sem resultado ainda", "neutro"];
  }

  /* ---------- Desenho ---------- */
  function desenhar() {
    const caixa = $("#painelMarketing");
    caixa.innerHTML = `
      <div class="cartoes mk-cartoes" id="mkCartoes"></div>
      <nav class="gastos-abas mk-abas">
        ${[["campanhas", "Campanhas"], ["hashtags", "Hashtags & palavras"], ["divulgar", "Onde divulgar"], ["pixels", "Pixels"]]
          .map(([k, r]) => `<button type="button" data-mk-aba="${k}" class="${aba === k ? "ativo" : ""}">${r}</button>`).join("")}
      </nav>
      <div id="mkConteudo"></div>`;
    resumo();
    ({ campanhas: telaCampanhas, hashtags: telaHashtags, divulgar: telaDivulgar, pixels: telaPixels })[aba]();
  }

  function resumo() {
    const t = campanhas.reduce((s, c) => {
      const n = numeros(c);
      s.gasto += n.gasto; s.vis += Number(c.visualizacoes) || 0; s.cliques += Number(c.cliques) || 0;
      s.visitas += n.visitas; s.pagos += n.pagos; s.vendas += n.vendas;
      return s;
    }, { gasto: 0, vis: 0, cliques: 0, visitas: 0, pagos: 0, vendas: 0 });
    $("#mkCartoes").innerHTML = `
      <div class="cartao"><span>Valor gasto</span><strong>${formatar(t.gasto)}</strong><small>${campanhas.filter((c) => c.gasto > 0).length} campanhas pagas</small></div>
      <div class="cartao"><span>Visualizações</span><strong>${milhar(t.vis)}</strong><small>${milhar(t.cliques)} cliques · ${pct(t.cliques, t.vis)} clicaram</small></div>
      <div class="cartao"><span>Visitas na loja</span><strong>${milhar(t.visitas)}</strong><small>pelos links rastreados</small></div>
      <div class="cartao"><span>Vendas dos anúncios</span><strong>${formatar(t.vendas)}</strong><small>${t.pagos} ${t.pagos === 1 ? "compra paga" : "compras pagas"} · ${pct(t.pagos, t.visitas)} das visitas</small></div>
      <div class="cartao"><span>Retorno (ROAS)</span><strong class="${t.gasto && t.vendas / t.gasto < 1 ? "negativo" : "positivo"}">${t.gasto ? `${(t.vendas / t.gasto).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x` : "—"}</strong><small>${t.gasto ? `cada R$ 1 virou ${formatar(t.vendas / t.gasto)}` : "vendas ÷ gasto"}</small></div>`;
  }

  /* ----- Campanhas ----- */
  function telaCampanhas() {
    const c = editando ? campanhas.find((x) => x.id === editando) : null;
    const lista = campanhas.filter((x) => filtro === "todas" || (filtro === "ativas" ? x.ativa : x.rede === filtro));
    $("#mkConteudo").innerHTML = `
      <div class="mk-barra">
        <div class="ff-filtros">${[["todas", "Todas"], ["ativas", "Ativas"], ...Object.entries(REDES).filter(([k]) => campanhas.some((x) => x.rede === k))]
          .map(([k, r]) => `<button type="button" class="chip chip-leve ${filtro === k ? "ativo" : ""}" data-mk-filtro="${k}">${r}</button>`).join("")}</div>
        <button type="button" class="btn btn-escuro btn-pequeno" data-mk-nova>+ Nova campanha</button>
      </div>
      <form class="perfil-form mk-form" id="mkForm" ${c || editando === 0 ? "" : "hidden"} autocomplete="off">
        <fieldset>
          <legend>${c ? `Editar ${esc(c.nome)}` : "Nova campanha"}</legend>
          <div class="perfil-campos mk-campos">
            <label class="largo">Nome<input class="campo" name="nome" required maxlength="120" placeholder="Ex.: Reels vestido Lírio — dezembro" value="${esc(c?.nome || "")}"></label>
            <label>Rede<select class="campo" name="rede">${Object.entries(REDES).map(([k, r]) => `<option value="${k}" ${c?.rede === k ? "selected" : ""}>${r}</option>`).join("")}</select></label>
            <label>Tipo<select class="campo" name="tipo">${Object.entries(TIPOS).map(([k, r]) => `<option value="${k}" ${c?.tipo === k ? "selected" : ""}>${r}</option>`).join("")}</select></label>
            <label>Começou em<input class="campo" type="date" name="inicio" value="${c?.inicio || ""}"></label>
            <label>Terminou em <em>(opcional)</em><input class="campo" type="date" name="fim" value="${c?.fim || ""}"></label>
            <label>Valor gasto (R$)<input class="campo" type="number" min="0" step="0.01" name="gasto" value="${c ? Number(c.gasto) : ""}" placeholder="0 se for orgânico"></label>
            <label>Visualizações<input class="campo" type="number" min="0" step="1" name="visualizacoes" value="${c ? c.visualizacoes : ""}"></label>
            <label>Alcance <em>(pessoas)</em><input class="campo" type="number" min="0" step="1" name="alcance" value="${c ? c.alcance : ""}"></label>
            <label>Cliques no link<input class="campo" type="number" min="0" step="1" name="cliques" value="${c ? c.cliques : ""}"></label>
            <label>Interações <em>(curtidas, comentários, salvos)</em><input class="campo" type="number" min="0" step="1" name="interacoes" value="${c ? c.interacoes : ""}"></label>
            <label class="largo">Hashtags usadas<input class="campo" name="hashtags" placeholder="#modafeminina #vestidomidi #lookdodia" value="${esc((c?.hashtags || []).join(" "))}"></label>
            <label class="largo">Palavras-chave <em>(legenda, texto na tela, busca)</em><input class="campo" name="palavras" placeholder="vestido midi elegante, look para trabalho" value="${esc((c?.palavras || []).join(", "))}"></label>
            <label class="largo">Observações<textarea class="campo" name="observacoes" rows="2" maxlength="1000" placeholder="Público, criativo usado, o que testou…">${esc(c?.observacoes || "")}</textarea></label>
            <label class="cfg-check"><input type="checkbox" name="ativa" ${!c || c.ativa ? "checked" : ""}> Campanha ativa</label>
          </div>
          <p class="cfg-dica">Os números de gasto, visualizações, alcance, cliques e interações estão no Gerenciador de Anúncios da Meta, no TikTok Ads ou nas estatísticas do post. Visitas e vendas a loja conta sozinha pelo link rastreado.</p>
        </fieldset>
        <div class="perfil-acoes">
          <button class="btn btn-escuro" type="submit">${c ? "Salvar alterações" : "Criar campanha e gerar link"}</button>
          <button type="button" class="ff-link" data-mk-fechar>Fechar</button>
          <span class="cfg-espaco"></span>
          ${c ? `<button type="button" class="ff-link ff-apagar" data-mk-apagar="${c.id}">Apagar campanha</button>` : ""}
        </div>
      </form>
      <div class="mk-lista">${lista.length ? lista.map(cartaoCampanha).join("") : `
        <div class="mk-vazio">
          <h3>Comece pela primeira campanha</h3>
          <p>Cadastre cada anúncio ou post importante. O painel gera um <b>link rastreado</b>: use ele na bio, nos Stories, no botão do anúncio e no WhatsApp. Assim você sabe quantas pessoas vieram e quantas compraram por causa daquela campanha.</p>
          <button type="button" class="btn btn-escuro btn-pequeno" data-mk-nova>+ Nova campanha</button>
        </div>`}</div>`;
  }

  function cartaoCampanha(c) {
    const n = numeros(c);
    const [vt, vc] = veredito(c, n);
    const link = linkDe(c);
    return `
      <article class="mk-cartao ${c.ativa ? "" : "inativa"}" data-mk-id="${c.id}">
        <div class="mk-topo">
          <span class="mk-rede rede-${c.rede}">${REDES[c.rede]}</span>
          <div class="mk-titulo"><h3>${esc(c.nome)}</h3><small>${TIPOS[c.tipo]} · ${dataBR(c.inicio)}${c.fim ? ` a ${dataBR(c.fim)}` : ""}${c.ativa ? "" : " · encerrada"}</small></div>
          <span class="mk-veredito v-${vc}">${vt}</span>
        </div>
        <div class="mk-metricas">
          <span><small>Gasto</small><b>${formatar(n.gasto)}</b></span>
          <span><small>Visualizações</small><b>${milhar(c.visualizacoes)}</b></span>
          <span><small>Cliques</small><b>${milhar(c.cliques)}</b><i>${n.ctr === null ? "" : `${pct(c.cliques, c.visualizacoes)} clicaram`}</i></span>
          <span><small>Visitas na loja</small><b>${milhar(n.visitas)}</b></span>
          <span><small>Compras pagas</small><b>${n.pagos}</b><i>${n.pedidos > n.pagos ? `${n.pedidos - n.pagos} sem pagar` : ""}</i></span>
          <span><small>Vendas</small><b>${formatar(n.vendas)}</b></span>
          <span><small>Retorno</small><b>${n.roas === null ? "—" : `${n.roas.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x`}</b><i>${n.cpa === null ? "" : `${formatar(n.cpa)} por venda`}</i></span>
          <span><small>Engajamento</small><b>${n.engaj === null ? "—" : pct(c.interacoes, c.visualizacoes)}</b></span>
        </div>
        ${(c.hashtags || []).length || (c.palavras || []).length ? `<p class="mk-tags">${(c.hashtags || []).map((h) => `<span>${esc(h)}</span>`).join("")}${(c.palavras || []).map((p) => `<span class="palavra">${esc(p)}</span>`).join("")}</p>` : ""}
        <div class="mk-link">
          <input class="campo" readonly value="${esc(link)}" aria-label="Link rastreado">
          <button type="button" class="btn btn-contorno-escuro btn-pequeno" data-mk-copiar="${esc(link)}">Copiar link</button>
          <button type="button" class="ff-link" data-mk-editar="${c.id}">Editar números</button>
        </div>
      </article>`;
  }

  async function salvarCampanha(e) {
    e.preventDefault();
    const f = e.target, botao = f.querySelector("[type=submit]");
    const atual = editando ? campanhas.find((x) => x.id === editando) : null;
    const dados = {
      nome: f.nome.value.trim(), rede: f.rede.value, tipo: f.tipo.value,
      inicio: f.inicio.value || null, fim: f.fim.value || null,
      gasto: Math.max(0, num(f.gasto.value)), visualizacoes: int(f.visualizacoes.value), alcance: int(f.alcance.value),
      cliques: int(f.cliques.value), interacoes: int(f.interacoes.value),
      hashtags: tags(f.hashtags.value), palavras: palavras(f.palavras.value),
      observacoes: f.observacoes.value.trim() || null, ativa: f.ativa.checked,
    };
    if (!atual) {
      let slug = slugDe(dados.nome), i = 2;
      while (campanhas.some((x) => x.slug === slug)) slug = `${slugDe(dados.nome).slice(0, 46)}-${i++}`;
      dados.slug = slug;
    }
    botao.disabled = true;
    const r = atual ? await sb.from("marketing_campanhas").update(dados).eq("id", atual.id).select().single()
      : await sb.from("marketing_campanhas").insert(dados).select().single();
    botao.disabled = false;
    if (r.error) return toast("Não foi possível salvar a campanha.");
    if (atual) campanhas = campanhas.map((x) => (x.id === atual.id ? r.data : x));
    else { campanhas.unshift(r.data); visitas[r.data.slug] = 0; }
    editando = null;
    toast(atual ? "Campanha atualizada!" : "Campanha criada! Copie o link rastreado e use na divulgação.");
    desenhar();
    if (!atual) {
      const cartao = document.querySelector(`[data-mk-id="${r.data.id}"]`);
      if (cartao) { cartao.classList.add("nova"); cartao.scrollIntoView({ behavior: "smooth", block: "center" }); }
    }
  }

  /* ----- Hashtags & palavras ----- */
  function sugestoes() {
    const cfgLoja = window.LojaConfig ? LojaConfig.dados : {};
    const cidade = cfgLoja.frete && cfgLoja.frete.local && cfgLoja.frete.local.cidade ? normal(cfgLoja.frete.local.cidade).replace(/[^a-z0-9]/g, "") : "";
    const uf = cfgLoja.frete && cfgLoja.frete.local ? normal(cfgLoja.frete.local.uf) : "";
    const ESTADOS = { ba: "bahia", sp: "saopaulo", mg: "minasgerais", rj: "riodejaneiro", pe: "pernambuco", se: "sergipe", go: "goias", pr: "parana", ce: "ceara" };
    const cats = new Set((typeof produtos !== "undefined" ? produtos : []).map((p) => p.categoria));
    const PORCAT = {
      vestidos: ["#vestidos", "#vestidomidi", "#vestidolongo", "#vestidodefesta"],
      blusas: ["#blusafeminina", "#blusasfemininas", "#camisafeminina"],
      "calcas-saias": ["#saiamidi", "#calcaalfaiataria", "#calcapantalona"],
      conjuntos: ["#conjuntofeminino", "#conjuntinho", "#conjuntoalfaiataria"],
      bolsas: ["#bolsafeminina", "#bolsas"],
      bijuterias: ["#bijuterias", "#semijoias", "#acessoriosfemininos"],
      complementos: ["#acessoriosfemininos", "#cinto"],
    };
    return [
      { grupo: "Sua marca", dica: "Use sempre: cria a sua própria vitrine de posts.", tags: ["#mavelir", "#mavelirmoda"] },
      { grupo: "Moda feminina (alcance amplo)", dica: "Muito usadas: ajudam a aparecer, mas a concorrência é grande. Use 1 ou 2 por post.", tags: ["#modafeminina", "#lookdodia", "#estilofeminino", "#modabrasileira", "#lojaonline"] },
      { grupo: "Estilo da loja (público certo)", dica: "Mais específicas: menos alcance, mas de quem procura exatamente isso.", tags: ["#modaelegante", "#lookelegante", "#looktrabalho", "#lookdefesta", "#alfaiataria", "#modaatemporal"] },
      { grupo: "Pelas suas categorias", dica: "Combine com a peça que aparece no post.", tags: [...cats].flatMap((c) => PORCAT[c] || []).slice(0, 12) },
      ...(cidade ? [{ grupo: "Da sua cidade", dica: "Ótimas para atrair clientes da região (e o motoboy/retirada).", tags: [`#${cidade}`, `#moda${cidade}`, `#lojas${cidade}`, ...(ESTADOS[uf] ? [`#moda${ESTADOS[uf]}`] : [])] }] : []),
    ];
  }
  const PALAVRAS_SUG = ["vestido midi elegante", "look para trabalho", "look de festa", "roupa feminina elegante", "como usar alfaiataria", "provador", "look do dia", "presente para ela", "moda que veste bem", "loja online de roupas femininas"];

  function telaHashtags() {
    // Desempenho de cada hashtag e palavra, somando as campanhas em que apareceu
    const juntar = (campo) => {
      const m = new Map();
      for (const c of campanhas) {
        const n = numeros(c);
        for (const t of c[campo] || []) {
          const a = m.get(t) || { termo: t, campanhas: 0, gasto: 0, vis: 0, inter: 0, cliques: 0, visitas: 0, pagos: 0, vendas: 0 };
          a.campanhas++; a.gasto += n.gasto; a.vis += Number(c.visualizacoes) || 0; a.inter += Number(c.interacoes) || 0;
          a.cliques += Number(c.cliques) || 0; a.visitas += n.visitas; a.pagos += n.pagos; a.vendas += n.vendas;
          m.set(t, a);
        }
      }
      return [...m.values()];
    };
    const geral = campanhas.reduce((s, c) => ({ vis: s.vis + (Number(c.visualizacoes) || 0), inter: s.inter + (Number(c.interacoes) || 0) }), { vis: 0, inter: 0 });
    const media = geral.vis ? geral.inter / geral.vis : 0;
    const nota = (a) => {
      if (a.pagos) return ["Vendeu", "otima"];
      if (!a.vis) return ["Sem números", "neutro"];
      const e = a.inter / a.vis;
      if (media && e >= media * 1.2) return ["Acima da média", "boa"];
      if (media && e < media * 0.8) return ["Abaixo da média", "fraca"];
      return ["Na média", "media"];
    };
    const tabela = (lista, titulo, vazio) => `
      <h3 class="mk-sub">${titulo}</h3>
      ${lista.length ? `<div class="tabela-caixa"><table class="tabela mk-tabela">
        <thead><tr><th>Termo</th><th class="num">Campanhas</th><th class="num">Visualizações</th><th class="num">Engajamento</th><th class="num">Visitas</th><th class="num">Vendas</th><th>Resultado</th></tr></thead>
        <tbody>${lista.sort((a, b) => b.vendas - a.vendas || b.inter / (b.vis || 1) - a.inter / (a.vis || 1)).map((a) => {
          const [t, cls] = nota(a);
          return `<tr><td><b>${esc(a.termo)}</b></td><td class="num">${a.campanhas}</td><td class="num">${milhar(a.vis)}</td><td class="num">${pct(a.inter, a.vis)}</td><td class="num">${milhar(a.visitas)}</td><td class="num">${formatar(a.vendas)}</td><td><span class="mk-veredito v-${cls}">${t}</span></td></tr>`;
        }).join("")}</tbody></table></div>` : `<p class="cfg-dica">${vazio}</p>`}`;
    const usadas = new Set(campanhas.flatMap((c) => c.hashtags || []));
    $("#mkConteudo").innerHTML = `
      <p class="cfg-dica">O resultado compara o engajamento (interações ÷ visualizações) das campanhas em que a hashtag ou palavra apareceu com a média de todas as suas campanhas. "Vendeu" quando alguma compra veio daquelas campanhas. Quanto mais campanhas cadastradas, mais confiável fica.</p>
      ${tabela(juntar("hashtags"), "Suas hashtags", "Cadastre as hashtags de cada campanha para ver quais funcionam.")}
      ${tabela(juntar("palavras"), "Suas palavras-chave", "Cadastre as palavras-chave da legenda e do texto na tela.")}
      <h3 class="mk-sub">Sugestões de hashtags</h3>
      <p class="cfg-dica"><b>Instagram:</b> use de 3 a 5 hashtags bem ligadas ao post (o próprio Instagram recomenda poucas e relevantes). <b>TikTok:</b> 3 a 5 hashtags e, mais importante, <b>palavras-chave na legenda e no texto na tela</b>, porque muita gente pesquisa no TikTok como num buscador.</p>
      <div class="mk-sugestoes">${sugestoes().filter((g) => g.tags.length).map((g) => `
        <div class="mk-grupo">
          <div class="mk-grupo-topo"><b>${g.grupo}</b><button type="button" class="ff-link" data-mk-copiar="${esc(g.tags.join(" "))}">Copiar</button></div>
          <small>${g.dica}</small>
          <p class="mk-tags">${g.tags.map((t) => `<span class="${usadas.has(t) ? "usada" : ""}" title="${usadas.has(t) ? "Você já usou" : "Ainda não usou"}">${t}${usadas.has(t) ? " ✓" : ""}</span>`).join("")}</p>
        </div>`).join("")}
        <div class="mk-grupo">
          <div class="mk-grupo-topo"><b>Palavras-chave para legenda e texto na tela</b><button type="button" class="ff-link" data-mk-copiar="${esc(PALAVRAS_SUG.join(", "))}">Copiar</button></div>
          <small>Escreva como a cliente pesquisaria. Funciona no TikTok, no Instagram e no Google.</small>
          <p class="mk-tags">${PALAVRAS_SUG.map((p) => `<span class="palavra">${p}</span>`).join("")}</p>
        </div>
      </div>`;
  }

  /* ----- Onde divulgar ----- */
  function telaDivulgar() {
    const ITENS = [
      ["Reels no Instagram", "Gratuito · descoberta", "É onde perfis pequenos mais alcançam gente nova. Vídeos curtos de provador, “3 jeitos de usar”, detalhe do tecido e caimento no corpo. Comece com 3 a 4 por semana.", "instagram", "organico"],
      ["Stories com figurinha de link", "Gratuito · venda direta", "Quem já te segue compra mais. Use a figurinha de link com o <b>link rastreado</b> da campanha, enquetes (“qual cor?”) e caixinha de perguntas. Todo dia, de 3 a 8 stories.", "instagram", "organico"],
      ["TikTok orgânico", "Gratuito · alcance alto", "Bastidores, embalagem do pedido, trends com as peças e respostas a comentários. Coloque palavras-chave na legenda e no texto na tela. Link rastreado na bio.", "tiktok", "organico"],
      ["Anúncios Meta (Instagram + Facebook)", "Pago · escala", "Com o Pixel ligado, escolha o objetivo <b>Vendas</b>. Comece com R$ 20 a R$ 30 por dia por 7 dias, de preferência impulsionando um Reels que já foi bem. Público: mulheres da sua região e interesse em moda. Só aumente o valor do que tiver retorno acima de 2x.", "instagram", "anuncio"],
      ["TikTok Ads (Spark Ads)", "Pago · alcance jovem", "Impulsione um vídeo orgânico que já engajou (Spark Ads mantém curtidas e comentários). Com o Pixel do TikTok ligado, o próprio TikTok aprende quem compra.", "tiktok", "anuncio"],
      ["WhatsApp (status, lista e canal)", "Gratuito · recompra", "Clientes que já compraram voltam. Lançamentos no status, lista de transmissão para clientes e um canal da loja. Use o link rastreado com a rede WhatsApp para medir.", "whatsapp", "organico"],
      ["Parcerias com microinfluenciadoras", "Permuta ou cachê · confiança", "Perfis da sua cidade com 5 a 50 mil seguidoras costumam ter público fiel. Dê um cupom só dela e um link rastreado próprio para saber exatamente o que ela vendeu.", "influenciadora", "parceria"],
    ];
    $("#mkConteudo").innerHTML = `
      <div class="mk-dados">
        <h3>Como acompanhar os números</h3>
        <div class="mk-dados-grade">
          <div><b>Agora (recomendado)</b><p>Ligue os <b>Pixels</b> (aba ao lado) e use sempre o <b>link rastreado</b>. Uma vez por semana, copie gasto, visualizações, cliques e interações do Gerenciador de Anúncios ou das estatísticas do post para a campanha. Visitas, compras e vendas a loja calcula sozinha.</p></div>
          <div><b>Depois (automático)</b><p>Quando os anúncios estiverem rodando todo mês, dá para o painel buscar gasto e visualizações sozinho pela API da Meta e do TikTok. Isso exige criar um app de desenvolvedor em cada rede e gerar uma chave, que fica guardada só no Supabase.</p></div>
        </div>
      </div>
      <div class="mk-canais">${ITENS.map(([t, s, d, rede, tipo], i) => `
        <article class="mk-canal">
          <span class="mk-ordem">${i + 1}</span>
          <div><h4>${t}</h4><small>${s}</small><p>${d}</p>
          <button type="button" class="ff-link" data-mk-nova-de="${rede}|${tipo}|${esc(t)}">Criar campanha deste tipo</button></div>
        </article>`).join("")}</div>
      <p class="cfg-dica"><b>Melhor horário:</b> veja no Instagram em Painel profissional → Público → “Períodos mais ativos” e no TikTok em Análises → Seguidores. Poste uns 30 minutos antes do pico.</p>`;
  }

  /* ----- Pixels ----- */
  async function telaPixels() {
    $("#mkConteudo").innerHTML = `<p class="cfg-dica">Carregando…</p>`;
    const cfg = window.ConfigLoja ? await ConfigLoja.obter() : null;
    if (!cfg) { $("#mkConteudo").innerHTML = `<p class="cfg-dica">Não foi possível carregar as configurações.</p>`; return; }
    const m = cfg.marketing || { meta: {}, tiktok: {} };
    const bloco = (k, nome, ajuda, exemplo) => `
      <fieldset class="mk-pixel">
        <legend>${nome}</legend>
        <label class="cfg-check"><input type="checkbox" name="${k}Ativo" ${m[k] && m[k].ativo ? "checked" : ""}> Ativo</label>
        <div class="perfil-campos">
          <label>Nome <em>(só para você)</em><input class="campo" name="${k}Nome" maxlength="60" value="${esc((m[k] && m[k].nome) || "")}" placeholder="Pixel da loja"></label>
          <label>ID do pixel<input class="campo" name="${k}Id" maxlength="30" value="${esc((m[k] && m[k].id) || "")}" placeholder="${exemplo}"></label>
        </div>
        <p class="cfg-dica">${ajuda}</p>
      </fieldset>`;
    $("#mkConteudo").innerHTML = `
      <div class="mk-pixel-intro">
        <h3>Pixel</h3>
        <p><b>Analise o desempenho das suas campanhas</b>, vendo a interação das clientes com os seus anúncios e a sua loja.</p>
        <p class="cfg-dica">Exemplo: uma cliente vê seu anúncio, visita o site e faz uma compra. O Pixel avisa a rede, que passa a mostrar o anúncio para mais pessoas parecidas com quem compra.</p>
      </div>
      <form class="perfil-form" id="mkPixels" autocomplete="off">
        ${bloco("meta", "Pixel da Meta (Instagram e Facebook)", "Onde encontrar: Gerenciador de Eventos da Meta → Fontes de dados → seu pixel. O ID tem só números (15 ou 16 dígitos).", "123456789012345")}
        ${bloco("tiktok", "Pixel do TikTok", "Onde encontrar: TikTok Ads Manager → Ferramentas → Eventos → Web. O ID tem letras e números (ex.: C4ABCD1234EFGH).", "C4ABCD1234EFGH5678")}
        <fieldset>
          <legend>O que é enviado</legend>
          <ul class="mk-eventos">
            <li><b>Visualização de página</b> em toda visita</li>
            <li><b>Viu produto</b> (ViewContent) ao abrir uma peça, com o preço</li>
            <li><b>Adicionou à sacola</b> (AddToCart)</li>
            <li><b>Iniciou o checkout</b> (InitiateCheckout)</li>
            <li><b>Compra</b> (Purchase / CompletePayment) quando o pagamento é aprovado, com o valor pago, por Pix ou cartão</li>
          </ul>
        </fieldset>
        <div class="perfil-acoes"><button class="btn btn-escuro" type="submit">Salvar pixels</button><small>Vale no site assim que salvar.</small></div>
      </form>`;
  }
  async function salvarPixels(e) {
    e.preventDefault();
    const f = e.target, botao = f.querySelector("[type=submit]");
    const meta = { ativo: f.metaAtivo.checked, nome: f.metaNome.value.trim(), id: f.metaId.value.replace(/\D/g, "") };
    const tiktok = { ativo: f.tiktokAtivo.checked, nome: f.tiktokNome.value.trim(), id: f.tiktokId.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") };
    if (meta.ativo && !/^\d{8,20}$/.test(meta.id)) return toast("Confira o ID do Pixel da Meta: só números.");
    if (tiktok.ativo && !/^[A-Z0-9]{10,30}$/.test(tiktok.id)) return toast("Confira o ID do Pixel do TikTok.");
    botao.disabled = true;
    const ok = await ConfigLoja.salvarParte("marketing", { meta, tiktok }, botao);
    toast(ok ? "Pixels salvos! Já valem no site." : "Não foi possível salvar.");
  }

  /* ---------- Eventos ---------- */
  function ligar() {
    const s = $("#painelMarketing");
    s.addEventListener("click", async (e) => {
      const t = (sel) => e.target.closest(sel);
      let b;
      if ((b = t("[data-mk-aba]"))) { aba = b.dataset.mkAba; editando = null; return desenhar(); }
      if ((b = t("[data-mk-filtro]"))) { filtro = b.dataset.mkFiltro; return telaCampanhas(); }
      if (t("[data-mk-nova]")) { editando = 0; telaCampanhas(); $("#mkForm").scrollIntoView({ behavior: "smooth", block: "start" }); return $("#mkForm").nome.focus(); }
      if ((b = t("[data-mk-nova-de]"))) {
        const [rede, tipo, nome] = b.dataset.mkNovaDe.split("|");
        aba = "campanhas"; editando = 0; desenhar();
        const f = $("#mkForm");
        f.rede.value = rede; f.tipo.value = tipo; f.nome.value = `${nome} — ${new Date().toLocaleDateString("pt-BR", { month: "long" })}`;
        f.inicio.value = new Date().toISOString().slice(0, 10);
        f.scrollIntoView({ behavior: "smooth", block: "start" });
        return f.nome.focus();
      }
      if (t("[data-mk-fechar]")) { editando = null; return telaCampanhas(); }
      if ((b = t("[data-mk-editar]"))) { editando = Number(b.dataset.mkEditar); telaCampanhas(); return $("#mkForm").scrollIntoView({ behavior: "smooth", block: "start" }); }
      if ((b = t("[data-mk-copiar]"))) {
        try { await navigator.clipboard.writeText(b.dataset.mkCopiar); toast("Copiado!"); }
        catch { const i = b.parentElement.querySelector("input"); if (i) { i.select(); document.execCommand("copy"); toast("Copiado!"); } }
        return;
      }
      if ((b = t("[data-mk-apagar]"))) {
        const c = campanhas.find((x) => x.id === Number(b.dataset.mkApagar));
        if (!confirm(`Apagar a campanha "${c.nome}"? As visitas e vendas continuam registradas, mas deixam de aparecer aqui.`)) return;
        const { error } = await sb.from("marketing_campanhas").delete().eq("id", c.id);
        if (error) return toast("Não foi possível apagar.");
        campanhas = campanhas.filter((x) => x.id !== c.id);
        editando = null;
        toast("Campanha apagada.");
        return desenhar();
      }
    });
    s.addEventListener("submit", (e) => {
      if (e.target.id === "mkForm") return salvarCampanha(e);
      if (e.target.id === "mkPixels") return salvarPixels(e);
    });
    $$(".lateral-item[data-secao=marketing]").forEach((bt) => bt.addEventListener("click", async () => {
      if (!carregado) {
        $("#painelMarketing").innerHTML = `<p class="cfg-dica">Carregando…</p>`;
        if (!(await carregar())) return;
      }
      desenhar();
    }));
  }
  ligar();
})();
