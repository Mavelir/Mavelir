/* =========================================================
   MAVÉLIR — Marketing na loja
   * Guarda de qual link rastreado a cliente veio (utm_…), por 30 dias.
   * Conta a visita da campanha (uma vez por sessão).
   * Liga o Pixel da Meta e o Pixel do TikTok configurados no painel
     e envia: visualização de página, de produto, adicionar à sacola,
     início do checkout e compra.
   ========================================================= */
window.Marketing = (() => {
  // Na prévia do painel não conta visita nem liga pixel
  if (new URLSearchParams(location.search).get("previa") === "1") return { origem: null, salvarOrigem() {}, evento() {}, pronto: Promise.resolve() };
  const CHAVE = "mavelir-origem";
  const DIAS = 30;
  const limpar = (v, max) => String(v || "").toLowerCase().replace(/[^a-z0-9_.-]/g, "").slice(0, max) || null;

  /* ---------- Origem (link rastreado) ---------- */
  function lerOrigem() {
    try {
      const o = JSON.parse(localStorage.getItem(CHAVE) || "null");
      if (o && Date.now() - o.em < DIAS * 86400000) return o;
    } catch { /* sem origem */ }
    return null;
  }
  function capturar() {
    const u = new URLSearchParams(location.search);
    const campanha = limpar(u.get("utm_campaign"), 60);
    if (!campanha) return lerOrigem();
    const o = { campanha, origem: limpar(u.get("utm_source"), 40), meio: limpar(u.get("utm_medium"), 40), conteudo: limpar(u.get("utm_content"), 80), em: Date.now() };
    try { localStorage.setItem(CHAVE, JSON.stringify(o)); } catch { /* navegador sem armazenamento */ }
    registrarVisita(o);
    return o;
  }
  function sessao() {
    let s = sessionStorage.getItem("mavelir-sessao");
    if (!s) { s = Math.random().toString(36).slice(2, 12); sessionStorage.setItem("mavelir-sessao", s); }
    return s;
  }
  async function inserir(tabela, linha) {
    if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) return;
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/${tabela}`, {
        method: "POST",
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify(linha),
        keepalive: true,
      });
    } catch { /* sem internet: a visita não conta, a loja segue normal */ }
  }
  function registrarVisita(o) {
    const marca = `mavelir-visita-${o.campanha}`;
    if (sessionStorage.getItem(marca)) return;
    sessionStorage.setItem(marca, "1");
    inserir("marketing_visitas", { campanha: o.campanha, origem: o.origem, meio: o.meio, conteudo: o.conteudo, sessao: sessao() });
  }
  const origem = capturar();

  // Chamado pelo checkout quando o pedido é criado
  function salvarOrigem(codigo) {
    const o = lerOrigem();
    if (!o || !codigo) return;
    const marca = `mavelir-origem-${codigo}`;
    if (sessionStorage.getItem(marca)) return;
    sessionStorage.setItem(marca, "1");
    inserir("marketing_origens", { codigo: String(codigo).slice(0, 40), campanha: o.campanha, origem: o.origem, meio: o.meio, conteudo: o.conteudo });
  }

  /* ---------- Pixels ---------- */
  let meta = false, tiktok = false;
  const fila = [];
  function carregarMeta(id) {
    /* Código oficial do Pixel da Meta */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    fbq("init", id);
    fbq("track", "PageView");
    meta = true;
  }
  function carregarTikTok(id) {
    /* Código oficial do Pixel do TikTok */
    !function (w, d, t) {
      w.TiktokAnalyticsObject = t; const ttq = w[t] = w[t] || [];
      ttq.methods = ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie", "holdConsent", "revokeConsent", "grantConsent"];
      ttq.setAndDefer = function (o, m) { o[m] = function () { o.push([m].concat(Array.prototype.slice.call(arguments, 0))); }; };
      for (let i = 0; i < ttq.methods.length; i++) ttq.setAndDefer(ttq, ttq.methods[i]);
      ttq.instance = function (n) { const e = ttq._i[n] || []; for (let k = 0; k < ttq.methods.length; k++) ttq.setAndDefer(e, ttq.methods[k]); return e; };
      ttq.load = function (e, n) {
        const r = "https://analytics.tiktok.com/i18n/pixel/events.js";
        ttq._i = ttq._i || {}; ttq._i[e] = []; ttq._i[e]._u = r; ttq._t = ttq._t || {}; ttq._t[e] = +new Date(); ttq._o = ttq._o || {}; ttq._o[e] = n || {};
        const s = d.createElement("script"); s.type = "text/javascript"; s.async = !0; s.src = r + "?sdkid=" + e + "&lib=" + t;
        const a = d.getElementsByTagName("script")[0]; a.parentNode.insertBefore(s, a);
      };
      ttq.load(id); ttq.page();
    }(window, document, "ttq");
    tiktok = true;
  }

  // Eventos com os nomes de cada rede
  const NOMES = {
    produto: ["ViewContent", "ViewContent"],
    sacola: ["AddToCart", "AddToCart"],
    checkout: ["InitiateCheckout", "InitiateCheckout"],
    compra: ["Purchase", "CompletePayment"],
  };
  function evento(tipo, dados = {}) {
    if (!meta && !tiktok) { if (fila.length < 30) fila.push([tipo, dados]); return; }
    const [nMeta, nTik] = NOMES[tipo] || [];
    const corpo = { currency: "BRL", value: Math.round(Number(dados.valor || 0) * 100) / 100 };
    if (dados.id) { corpo.content_ids = [String(dados.id)]; corpo.content_type = "product"; }
    if (dados.nome) corpo.content_name = dados.nome;
    try { if (meta && nMeta) fbq("track", nMeta, corpo, dados.codigo ? { eventID: dados.codigo } : undefined); } catch { /* pixel bloqueado */ }
    try {
      if (tiktok && nTik) ttq.track(nTik, { currency: "BRL", value: corpo.value, content_id: dados.id ? String(dados.id) : undefined, content_type: dados.id ? "product" : undefined, content_name: dados.nome });
    } catch { /* pixel bloqueado */ }
  }

  const pronto = (async () => {
    if (!window.LojaConfig) return;
    const cfg = await LojaConfig.pronto;
    const m = cfg.marketing || {};
    if (m.meta && m.meta.ativo && /^\d{8,20}$/.test(String(m.meta.id || "").trim())) carregarMeta(String(m.meta.id).trim());
    if (m.tiktok && m.tiktok.ativo && /^[A-Z0-9]{10,30}$/i.test(String(m.tiktok.id || "").trim())) carregarTikTok(String(m.tiktok.id).trim());
    window.MavelirMarketingCfg = m;
    fila.splice(0).forEach(([t, d]) => evento(t, d));
  })();

  // Liga os eventos da loja sem mexer nas funções originais
  function embrulhar(nome, antes) {
    const orig = window[nome];
    if (typeof orig !== "function" || orig.__mkt) return;
    const novo = function (...args) { try { antes(...args); } catch { /* nunca atrapalha a compra */ } return orig.apply(this, args); };
    novo.__mkt = true;
    window[nome] = novo;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const acha = (id) => (typeof PRODUTOS !== "undefined" ? PRODUTOS.find((p) => p.id === Number(id)) : null);
    embrulhar("abrirProduto", (id) => { const p = acha(id); if (p) evento("produto", { id: p.id, nome: p.nome, valor: p.preco }); });
    embrulhar("adicionar", (p) => { if (p && p.id) evento("sacola", { id: p.id, nome: p.nome, valor: p.preco }); });
  });

  return { origem, salvarOrigem, evento, pronto };
})();
