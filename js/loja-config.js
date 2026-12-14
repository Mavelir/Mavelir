/* =========================================================
   MAVÉLIR — Configurações da loja (editadas no painel)
   Vitrine, frete, pagamento, contato e modo manutenção.
   Usado pelo site, pelo checkout e pelo painel.
   A conta do frete aqui só MOSTRA os valores: quem cobra de verdade
   é a função de pagamentos, que usa as mesmas regras.
   ========================================================= */
window.LojaConfig = (() => {
  const PADRAO = {
    avisos: ["Frete grátis acima de R$ 299", "Parcele em até 3x sem juros", "Troca fácil em até 30 dias"],
    banners: [{ ativo: true, colecao: "AURORA", sub: "Nova coleção", botao: "Ver coleção", link: "novidades", imagem: "", inicio: "", fim: "" }],
    menu: [
      { rotulo: "Lançamentos", destino: "novidades", visivel: true },
      { rotulo: "Roupas", destino: "roupas", visivel: true },
      { rotulo: "Acessórios", destino: "acessorios", visivel: true },
      { rotulo: "Promoções", destino: "promocoes", visivel: true },
      { rotulo: "Nossa história", destino: "#sobre", visivel: true },
    ],
    destaques: { titulo: "Destaques da semana", ids: [] },
    // Categorias de produto (aba Categorias do painel).
    // v = código gravado no produto · g = roupas/acessorios · base = categoria parecida (para NCM e material do Bling)
    categorias: [
      { v: "vestidos", n: "Vestidos", g: "roupas", base: "vestidos", prefixo: "VES", cor: "#8b3548" },
      { v: "blusas", n: "Blusas", g: "roupas", base: "blusas", prefixo: "BLU", cor: "#c58b72" },
      { v: "calcas-saias", n: "Calças & Saias", g: "roupas", base: "calcas-saias", prefixo: "CAL", cor: "#a85d43" },
      { v: "conjuntos", n: "Conjuntos", g: "roupas", base: "conjuntos", prefixo: "CON", cor: "#24151a" },
      { v: "bolsas", n: "Bolsas", g: "acessorios", base: "bolsas", prefixo: "BOL", cor: "#a85d43" },
      { v: "bijuterias", n: "Joias & Bijus", g: "acessorios", base: "bijuterias", prefixo: "BIJ", cor: "#d7b99f" },
      { v: "complementos", n: "Óculos, Lenços & Cintos", g: "acessorios", base: "complementos", prefixo: "ACE", cor: "#8b3548", circulo: false },
    ],
    // Página inicial: banner (fixo ou carrossel) e ordem das seções.
    // secoes vazio = ordem original do site.
    inicio: {
      banner: { modo: "fixo", transicao: "deslizar", intervalo: 6, setas: true },
      secoes: [],
    },
    frete: {
      gratisAcima: 299,
      fixo: 0,            // 0 = frete a combinar
      prazoPreparo: 2,    // dias úteis para postar
      mostrarPrazo: false, transporteMin: 3, transporteMax: 10, // prazo dos Correios (dias úteis)
      regras: [],         // [{ nome, ufs: "BA,SE", cepDe: "", cepAte: "", minimo: 199 }]
      // Cotação automática nas plataformas (chaves ficam nos Secrets do Supabase)
      cotacao: { ativo: false, cepOrigem: "", maxOpcoes: 4, melhorenvio: true, superfrete: true, frenet: false, seguro: false, pacote: { peso_g: 400, altura: 4, largura: 20, comprimento: 28 } },
      local: {
        ativo: false, cidade: "Vitória da Conquista", uf: "BA",
        motoboy: { ativo: true, taxa: 10, prazo: "Entrega em até 1 dia útil" },
        retirada: { ativo: true, taxa: 0, endereco: "" },
      },
    },
    pagamento: { parcelasSemJuros: 3, parcelaMinima: 50, descontoPix: 0, mostrarJuros: false, parcelasMax: 12 },
    // Pixels de anúncio (IDs são públicos)
    marketing: { meta: { ativo: false, id: "" }, tiktok: { ativo: false, id: "" } },
    contato: { whatsapp: "", instagram: "", email: "", tiktok: "", pinterest: "" },
    manutencao: { ativo: false, titulo: "Em breve", texto: "Nova coleção chegando. Fique de olho!", data: "" },
  };

  // Junta o que veio do banco com o padrão (campo a campo, sem perder nada)
  function juntar(base, extra) {
    if (Array.isArray(base)) return Array.isArray(extra) ? extra : base;
    if (base && typeof base === "object") {
      const r = { ...base };
      if (extra && typeof extra === "object" && !Array.isArray(extra)) {
        for (const k of Object.keys(extra)) r[k] = k in base ? juntar(base[k], extra[k]) : extra[k];
      }
      return r;
    }
    return extra === undefined || extra === null || extra === "" ? base : extra;
  }

  const copia = (o) => JSON.parse(JSON.stringify(o));
  let dados = copia(PADRAO);
  if (typeof CONFIG !== "undefined") {
    dados.contato = { whatsapp: CONFIG.whatsapp, instagram: CONFIG.instagram, email: CONFIG.email };
    dados.frete.gratisAcima = CONFIG.freteGratisAcima;
    dados.pagamento.parcelasSemJuros = CONFIG.parcelasSemJuros;
    dados.pagamento.parcelaMinima = CONFIG.parcelaMinima;
  }

  function aplicarNoConfig() {
    if (typeof CONFIG === "undefined") return;
    const c = dados.contato || {};
    if (c.whatsapp) CONFIG.whatsapp = String(c.whatsapp).replace(/\D/g, "");
    if (c.instagram) CONFIG.instagram = c.instagram;
    if (c.email) CONFIG.email = c.email;
    CONFIG.freteGratisAcima = Number(dados.frete.gratisAcima) || 0;
    CONFIG.parcelasSemJuros = Math.max(1, Number(dados.pagamento.parcelasSemJuros) || 1);
    CONFIG.parcelaMinima = Math.max(1, Number(dados.pagamento.parcelaMinima) || 1);
    CONFIG.mostrarJuros = !!dados.pagamento.mostrarJuros;
    CONFIG.parcelasMax = Math.min(12, Math.max(CONFIG.parcelasSemJuros, Number(dados.pagamento.parcelasMax) || 12));
  }

  // Prévia do painel: usa a configuração ainda não salva (só neste navegador)
  const previa = new URLSearchParams(location.search).get("previa") === "1";
  const pronto = (async () => {
    if (previa) {
      try {
        const salvo = JSON.parse(localStorage.getItem("mavelir-previa") || "null");
        if (salvo) { dados = juntar(copia(PADRAO), salvo); aplicarNoConfig(); return dados; }
      } catch { /* sem prévia: segue com o site */ }
    }
    if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) return dados;
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/loja_config?select=dados&id=eq.1`, {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
      });
      if (r.ok) {
        const [linha] = await r.json();
        if (linha && linha.dados) dados = juntar(copia(PADRAO), linha.dados);
      }
    } catch (e) { console.warn("Configurações da loja indisponíveis; usando o padrão", e); }
    aplicarNoConfig();
    return dados;
  })();

  /* ---------- Frete (mesma regra da função de pagamentos) ---------- */
  const normal = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  const cepNum = (c) => Number(String(c || "").replace(/\D/g, "").padEnd(8, "0").slice(0, 8)) || 0;

  // Valor mínimo para o frete grátis no endereço (regra da região ou o geral)
  function minimoFreteGratis(endereco, cfg = dados) {
    const uf = String(endereco?.estado || "").toUpperCase();
    const cep = cepNum(endereco?.cep);
    for (const r of cfg.frete.regras || []) {
      const ufs = String(r.ufs || "").toUpperCase().split(/[^A-Z]+/).filter(Boolean);
      const porUf = ufs.length && ufs.includes(uf);
      const porCep = r.cepDe && r.cepAte && cep && cep >= cepNum(r.cepDe) && cep <= cepNum(r.cepAte);
      if (porUf || porCep) return Number(r.minimo) || 0;
    }
    return Number(cfg.frete.gratisAcima) || 0;
  }

  const ehLocal = (endereco, cfg = dados) => {
    const l = cfg.frete.local;
    return !!(l && l.ativo && endereco && normal(endereco.cidade) === normal(l.cidade) &&
      String(endereco.estado || "").toUpperCase() === String(l.uf || "").toUpperCase());
  };

  // "em 5 a 12 dias úteis" (preparo + transporte), só se a opção estiver ligada
  function prazoEntrega(cfg = dados) {
    const f = cfg.frete || {};
    if (!f.mostrarPrazo) return "";
    const prep = Number(f.prazoPreparo) || 0;
    const min = prep + (Number(f.transporteMin) || 0), max = prep + Math.max(Number(f.transporteMin) || 0, Number(f.transporteMax) || 0);
    if (!max) return "";
    return min === max ? `em até ${max} ${max === 1 ? "dia útil" : "dias úteis"}` : `em ${min} a ${max} dias úteis`;
  }
  // "ou até 12x de R$ 20,00 com juros no cartão" (só se a opção estiver ligada)
  function jurosTexto(valor) {
    if (typeof CONFIG === "undefined" || !CONFIG.mostrarJuros) return "";
    const n = Math.min(CONFIG.parcelasMax || 12, Math.floor(Number(valor) / 5)); // parcela mínima do Mercado Pago
    if (n <= (CONFIG.parcelasSemJuros || 1)) return "";
    return `ou até ${n}x no cartão (com juros)`;
  }

  /* Opções de entrega para o endereço.
     valor: número (0 = grátis) ou null (a combinar) */
  function opcoesEntrega(endereco, subtotal, freteGratisCupom = false, cfg = dados) {
    const f = cfg.frete;
    const prazo = Number(f.prazoPreparo) || 0;
    const gratis = freteGratisCupom || subtotal >= minimoFreteGratis(endereco, cfg);
    const fixo = Number(f.fixo) || 0;
    const opcoes = [{
      id: "padrao",
      nome: "Entrega MAVÉLIR",
      detalhe: (prazo ? `Enviamos em até ${prazo} ${prazo === 1 ? "dia útil" : "dias úteis"} após a confirmação do pagamento` : "Enviamos logo após a confirmação do pagamento") + (prazoEntrega(cfg) ? ` · chega ${prazoEntrega(cfg)}` : ""),
      valor: gratis ? 0 : fixo > 0 ? fixo : null,
    }];
    if (ehLocal(endereco, cfg)) {
      const l = f.local;
      if (l.motoboy && l.motoboy.ativo) {
        opcoes.push({ id: "motoboy", nome: `Motoboy em ${l.cidade}`, detalhe: l.motoboy.prazo || "Entrega rápida na cidade", valor: Math.max(0, Number(l.motoboy.taxa) || 0) });
      }
      if (l.retirada && l.retirada.ativo) {
        opcoes.push({ id: "retirada", nome: "Retirar na loja", detalhe: l.retirada.endereco || `Combinamos a retirada em ${l.cidade}`, valor: Math.max(0, Number(l.retirada.taxa) || 0) });
      }
    }
    return opcoes;
  }

  /* ---------- Textos das páginas (formato simples) ----------
     ## Título · - item de lista · **negrito** · linha em branco = novo parágrafo */
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const negrito = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  function textoParaHTML(texto) {
    const linhas = String(texto || "").replace(/\r/g, "").split("\n");
    let html = "", lista = false, par = [];
    const fecharPar = () => { if (par.length) { html += `<p>${par.map(negrito).join("<br>")}</p>`; par = []; } };
    const fecharLista = () => { if (lista) { html += "</ul>"; lista = false; } };
    for (const l of linhas) {
      const t = l.trim();
      if (!t) { fecharPar(); fecharLista(); continue; }
      if (t.startsWith("## ")) { fecharPar(); fecharLista(); html += `<h3>${negrito(t.slice(3))}</h3>`; continue; }
      if (/^[-•]\s+/.test(t)) { fecharPar(); if (!lista) { html += "<ul>"; lista = true; } html += `<li>${negrito(t.replace(/^[-•]\s+/, ""))}</li>`; continue; }
      fecharLista(); par.push(t);
    }
    fecharPar(); fecharLista();
    return html;
  }
  // Perguntas frequentes: cada "## pergunta" vira um item que abre e fecha
  function faqParaHTML(texto) {
    const blocos = String(texto || "").replace(/\r/g, "").split(/\n(?=##\s)/);
    return blocos.map((b) => {
      const m = b.match(/^##\s+(.+)\n?([\s\S]*)$/);
      if (!m) return textoParaHTML(b);
      return `<details class="faq-item"><summary>${negrito(m[1].trim())}</summary>${textoParaHTML(m[2])}</details>`;
    }).join("");
  }

  // Banners que estão valendo agora (respeitam início e fim)
  function bannersAtuais(cfg = dados) {
    const agora = Date.now();
    return (cfg.banners || []).filter((b) => b.ativo !== false &&
      (!b.inicio || new Date(b.inicio).getTime() <= agora) &&
      (!b.fim || new Date(b.fim).getTime() > agora));
  }
  const bannerAtual = (cfg = dados) => bannersAtuais(cfg)[0] || null;

  /* ---------- Seções da página inicial ---------- */
  // Seções que já existem no site (não podem ser apagadas, só escondidas)
  const SECOES_FIXAS = [
    { id: "apresentacao", nome: "Apresentação", seletor: ".apresentacao" },
    { id: "vantagens", nome: "Vantagens (frete, parcelas…)", seletor: ".vantagens-barra" },
    { id: "categorias", nome: "Compre por categoria", seletor: ".categorias" },
    { id: "destaques", nome: "Destaques", seletor: "#destaques" },
    { id: "loja", nome: "Vitrine de produtos", seletor: "#loja", fixa: true },
    { id: "sobre", nome: "Nossa história", seletor: "#sobre" },
  ];
  // Lista completa na ordem salva (acrescenta no fim as que ainda não estavam salvas)
  function secoesInicio(cfg = dados) {
    const salvas = ((cfg.inicio && cfg.inicio.secoes) || []).filter((s) => s && (s.tipo || s.id) && s.id !== "newsletter"); // newsletter agora fica no rodapé
    const lista = salvas.length ? salvas.map((s) => ({ ...s })) : [];
    for (const f of SECOES_FIXAS) {
      if (!lista.some((s) => s.id === f.id)) lista.push({ id: f.id, tipo: f.id, visivel: true, animacao: "nenhuma" });
    }
    return lista.map((s) => ({ ...s, tipo: s.tipo || s.id }));
  }

  // Categorias de produto: a lista salva no painel (ou a original, se nunca foi mexida)
  function categorias(cfg = dados) {
    const lista = Array.isArray(cfg.categorias) ? cfg.categorias.filter((c) => c && c.v && c.n) : [];
    return lista.length ? lista : copia(PADRAO.categorias);
  }
  const nomeCategoria = (v, cfg = dados) => (categorias(cfg).find((c) => c.v === v) || {}).n || v || "";

  return {
    PADRAO, pronto, juntar, copia,
    get dados() { return dados; },
    minimoFreteGratis, opcoesEntrega, ehLocal, textoParaHTML, faqParaHTML, bannerAtual, bannersAtuais, esc,
    SECOES_FIXAS, secoesInicio, prazoEntrega, jurosTexto, categorias, nomeCategoria,
  };
})();
