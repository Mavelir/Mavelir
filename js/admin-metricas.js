/* =========================================================
   MAVÉLIR — Painel: Métricas da Visão geral
   Vendas, receita, conversões e distribuições por período,
   calculadas a partir dos pedidos já carregados no painel.
   ========================================================= */
(() => {
  const PERIODOS = [["hoje", "Hoje"], ["ontem", "Ontem"], ["7d", "Últimos 7 dias"], ["mes", "Mês atual"], ["ano", "Ano atual"]];
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const FORMAS = { pix: "Pix", credit_card: "Cartão de crédito", debit_card: "Cartão de débito", account_money: "Saldo Mercado Pago", ticket: "Boleto", whatsapp: "Combinado no WhatsApp" };
  let periodo = "mes";
  let deAte = null; // período personalizado { de: Date, ate: Date }

  const inicioDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const maisDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const pctTxt = (v) => (v === null ? "—" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
  const dataPedido = (p) => new Date(p.criado_em);
  const dataVenda = (p) => new Date(p.pago_em || p.criado_em);
  const pago = (p) => PAGOS.includes(p.status);

  // Intervalo [de, ate) do período escolhido e o anterior do mesmo tamanho
  function intervalo() {
    const hoje = inicioDia(new Date());
    let de, ate;
    if (periodo === "hoje") { de = hoje; ate = maisDias(hoje, 1); }
    else if (periodo === "ontem") { de = maisDias(hoje, -1); ate = hoje; }
    else if (periodo === "7d") { de = maisDias(hoje, -6); ate = maisDias(hoje, 1); }
    else if (periodo === "mes") { de = new Date(hoje.getFullYear(), hoje.getMonth(), 1); ate = maisDias(hoje, 1); }
    else if (periodo === "ano") { de = new Date(hoje.getFullYear(), 0, 1); ate = maisDias(hoje, 1); }
    else { de = deAte.de; ate = maisDias(deAte.ate, 1); }
    const dur = ate - de;
    return { de, ate, antesDe: new Date(de - dur), antesAte: de };
  }

  // Grupos do gráfico: horas (1 dia), dias (até 62) ou meses
  function grupos(de, ate) {
    const dias = Math.round((ate - de) / 86400000);
    if (dias <= 1) return Array.from({ length: 24 }, (_, h) => ({ rotulo: `${h}h`, dica: `${h}h às ${h + 1}h`, chave: (d) => d.getHours() === h }));
    if (dias <= 62) return Array.from({ length: dias }, (_, i) => {
      const d = maisDias(de, i);
      return { rotulo: String(d.getDate()), dica: d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }), chave: (x) => inicioDia(x).getTime() === d.getTime() };
    });
    const lista = [];
    for (let d = new Date(de.getFullYear(), de.getMonth(), 1); d < ate; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      const m = d.getMonth(), a = d.getFullYear();
      lista.push({ rotulo: MESES[m], dica: `${MESES[m]}/${a}`, chave: (x) => x.getMonth() === m && x.getFullYear() === a });
    }
    return lista;
  }

  function calcular(de, ate) {
    const criados = pedidos.filter((p) => { const d = dataPedido(p); return d >= de && d < ate; });
    const pagos = pedidos.filter((p) => { const d = dataVenda(p); return pago(p) && d >= de && d < ate; });
    const receita = pagos.reduce((s, p) => s + Number(p.total), 0);
    const doSite = criados.filter((p) => p.canal !== "whatsapp");
    const pixGerados = criados.filter((p) => p.forma_pagamento === "pix" || p.pix_copia_cola || p.pix_expira);
    const naoPagos = criados.filter((p) => p.status === "aguardando_pagamento" || (p.status === "cancelado" && !p.pago_em));
    // Recorrente: já tinha comprado (pago) antes desta compra
    const chave = (p) => p.cliente_id || String(p.email || "").toLowerCase() || null;
    const compradores = new Map();
    for (const p of pagos) { const k = chave(p); if (k && !compradores.has(k)) compradores.set(k, p); }
    const recorrentes = [...compradores.entries()].filter(([k, p]) =>
      pedidos.some((o) => o !== p && pago(o) && chave(o) === k && dataVenda(o) < dataVenda(p))).length;
    return {
      criados, pagos, receita, doSite, pixGerados, naoPagos,
      vendas: pagos.length,
      ticket: pagos.length ? receita / pagos.length : null,
      conversao: doSite.length ? doSite.filter(pago).length / doSite.length : null,
      cancelados: criados.length ? criados.filter((p) => p.status === "cancelado").length / criados.length : null,
      convPix: pixGerados.length ? pixGerados.filter(pago).length / pixGerados.length : null,
      recorrentes: compradores.size ? recorrentes / compradores.size : null,
      nCompradores: compradores.size, nRecorrentes: recorrentes,
    };
  }

  /* ---------- Peças de desenho ---------- */
  function variacao(atual, antes, formato, inverso = false) {
    if (atual === null || antes === null || antes === undefined) return "";
    if (!antes) return atual ? `<span class="mt-var sobe">novo no período</span>` : "";
    const v = (atual - antes) / Math.abs(antes);
    if (Math.abs(v) < 0.005) return `<span class="mt-var">igual ao período anterior</span>`;
    const bom = inverso ? v < 0 : v > 0;
    return `<span class="mt-var ${bom ? "sobe" : "desce"}" title="Antes: ${formato(antes)}">${v > 0 ? "▲" : "▼"} ${pctTxt(Math.abs(v))} <i>vs. período anterior</i></span>`;
  }

  function colunas(lista, valorDe, grupo, formato, L = 560) {
    const vals = grupo.map((g) => lista.filter((p) => g.chave(dataVenda(p))).reduce((s, p) => s + valorDe(p), 0));
    const max = Math.max(...vals);
    if (!max) return "";
    const A = 150, n = vals.length, passo = L / n, larg = Math.max(2, Math.min(28, passo - 2));
    const pular = Math.ceil(n / 12); // no máximo ~12 rótulos no eixo
    return `
      <svg class="mt-colunas" viewBox="0 0 ${L} ${A + 20}" width="${L}" height="${A + 20}" role="img" aria-label="Gráfico por período">
        <line x1="0" x2="${L}" y1="${A}" y2="${A}" class="mt-base"/>
        ${vals.map((v, i) => {
          const h = v ? Math.max(3, (v / max) * (A - 8)) : 0, x = i * passo + (passo - larg) / 2;
          const r = Math.min(4, larg / 2, h);
          return `<g class="mt-alvo" data-dica="${grupo[i].dica}: ${formato(v)}">
            <rect x="${i * passo}" y="0" width="${passo}" height="${A}" fill="transparent"/>
            ${h ? `<path d="M${x},${A} v${-(h - r)} q0,${-r} ${r},${-r} h${larg - 2 * r} q${r},0 ${r},${r} v${h - r} z" class="mt-barra"/>` : ""}
            ${i % pular === 0 ? `<text x="${i * passo + passo / 2}" y="${A + 15}" class="mt-eixo">${grupo[i].rotulo}</text>` : ""}
          </g>`;
        }).join("")}
      </svg>`;
  }

  function barras(itens, formato = (v) => v, vazio = "") {
    const lista = itens.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    if (!lista.length) return `<p class="mt-vazio">${vazio}</p>`;
    const max = lista[0][1], total = lista.reduce((s, [, v]) => s + v, 0);
    return `<ul class="mt-barras">${lista.map(([rotulo, v]) => `
      <li class="mt-alvo" data-dica="${rotulo}: ${formato(v)} (${pctTxt(v / total)})">
        <span class="mt-rotulo">${rotulo}</span>
        <span class="mt-trilho"><i style="width:${Math.max(2, (v / max) * 100)}%"></i></span>
        <b>${formato(v)}</b>
      </li>`).join("")}</ul>`;
  }

  function medidor(v) {
    return v === null ? "" : `<div class="mt-medidor" role="img" aria-label="${pctTxt(v)}"><i style="width:${Math.min(100, v * 100)}%"></i></div>`;
  }

  function cartao(titulo, ajuda, valor, extra, vazio, temDados) {
    return `
      <article class="mt-cartao">
        <h3>${titulo}<span class="mt-info" title="${ajuda}" aria-label="${ajuda}">i</span></h3>
        ${temDados ? `<strong>${valor}</strong>${extra}` : `<p class="mt-vazio">${vazio}<br>no período selecionado.</p>`}
      </article>`;
  }

  /* ---------- Tela ---------- */
  function desenhar() {
    const caixa = document.querySelector("#metricasResumo");
    if (!caixa || typeof pedidos === "undefined") return;
    const { de, ate, antesDe, antesAte } = intervalo();
    const a = calcular(de, ate), b = calcular(antesDe, antesAte);
    const g = grupos(de, ate);
    const meia = window.innerWidth > 1240 ? (caixa.clientWidth - 14) / 2 : caixa.clientWidth;
    const L = Math.max(240, Math.floor(meia - 38));
    const qtd = (n) => `${n} ${n === 1 ? "pedido" : "pedidos"}`;
    const hojeISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

    const formas = {};
    for (const p of a.pagos) {
      const k = p.canal === "whatsapp" && !p.forma_pagamento ? "whatsapp" : (p.forma_pagamento || "outro");
      const r = FORMAS[k] || "Outra";
      formas[r] = (formas[r] || 0) + 1;
    }
    const parcelas = {};
    for (const p of a.pagos.filter((x) => /card/.test(x.forma_pagamento || ""))) {
      const n = Number(p.parcelas) || 1;
      const r = n === 1 ? "À vista (1x)" : `${n}x`;
      parcelas[r] = (parcelas[r] || 0) + 1;
    }
    const estados = {};
    for (const p of a.pagos) {
      const uf = String((p.endereco && (p.endereco.estado || p.endereco.uf)) || "").toUpperCase().trim() || "Sem endereço";
      estados[uf] = (estados[uf] || 0) + Number(p.total);
    }

    caixa.innerHTML = `
      <div class="mt-topo">
        <div class="mt-periodos" role="group" aria-label="Período">
          ${PERIODOS.map(([k, r]) => `<button type="button" data-mt-periodo="${k}" class="${periodo === k ? "ativo" : ""}">${r}</button>`).join("")}
          <label class="mt-datas ${periodo === "custom" ? "ativo" : ""}" title="Escolher datas">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>
            <input type="date" id="mtDe" value="${periodo === "custom" ? hojeISO(deAte.de) : ""}" aria-label="De">
            <span>a</span>
            <input type="date" id="mtAte" value="${periodo === "custom" ? hojeISO(deAte.ate) : ""}" aria-label="Até">
          </label>
        </div>
        <button type="button" class="btn btn-contorno-escuro btn-pequeno" data-mt-atualizar>↻ Atualizar dados</button>
      </div>
      <div class="mt-grade">
        <article class="mt-cartao largo">
          <h3>Vendas<span class="mt-info" title="Pedidos pagos no período (contados pela data do pagamento)." aria-label="Pedidos pagos no período">i</span></h3>
          ${a.vendas ? `<strong>${a.vendas}</strong>${variacao(a.vendas, b.vendas, qtd)}${colunas(a.pagos, () => 1, g, qtd, L)}` : `<p class="mt-vazio">Não foram realizados pedidos<br>no período selecionado.</p>`}
        </article>
        <article class="mt-cartao largo">
          <h3>Receita<span class="mt-info" title="Soma dos pedidos pagos, com frete e descontos." aria-label="Soma dos pedidos pagos">i</span></h3>
          ${a.receita ? `<strong>${formatar(a.receita)}</strong>${variacao(a.receita, b.receita, formatar)}${colunas(a.pagos, (p) => Number(p.total), g, formatar, L)}` : `<p class="mt-vazio">Não houve pedidos pagos<br>no período selecionado.</p>`}
        </article>
        ${cartao("Ticket médio", "Receita dividida pelo número de vendas.", a.ticket === null ? "" : formatar(a.ticket), variacao(a.ticket, b.ticket, formatar), "Não foi possível medir o valor gasto", a.ticket !== null)}
        ${cartao("Conversão do checkout", "Dos pedidos gerados no checkout do site, quantos foram pagos.", pctTxt(a.conversao), `${medidor(a.conversao)}<small>${a.doSite.filter(pago).length} de ${a.doSite.length} pedidos do site</small>${variacao(a.conversao, b.conversao, pctTxt)}`, "Não houve acessos ao checkout", a.conversao !== null)}
        ${cartao("Taxa de pedidos cancelados", "Pedidos do período que foram cancelados.", pctTxt(a.cancelados), `${medidor(a.cancelados)}${variacao(a.cancelados, b.cancelados, pctTxt, true)}`, "Não foi possível calcular a taxa de pedidos cancelados", a.cancelados !== null)}
        ${cartao("Taxa de conversão por Pix", "Dos códigos Pix gerados, quantos foram pagos.", pctTxt(a.convPix), `${medidor(a.convPix)}<small>${a.pixGerados.filter(pago).length} de ${a.pixGerados.length} Pix gerados</small>`, "Não foi solicitado pagamento por Pix", a.convPix !== null)}
        ${cartao("Clientes recorrentes", "Clientes que compraram no período e já tinham comprado antes.", pctTxt(a.recorrentes), `${medidor(a.recorrentes)}<small>${a.nRecorrentes} de ${a.nCompradores} ${a.nCompradores === 1 ? "cliente" : "clientes"}</small>`, "Não houve clientes", a.recorrentes !== null)}
        ${cartao("Pedidos não pagos", "Pedidos criados no período que ficaram aguardando pagamento ou foram cancelados sem pagar (a sacola foi até o checkout, mas a compra não terminou).", String(a.naoPagos.length), `<small>${formatar(a.naoPagos.reduce((s, p) => s + Number(p.total), 0))} que ficaram para trás</small>${a.naoPagos.length ? `<button type="button" class="ff-link mt-link" data-mt-naopagos>Ver pedidos</button>` : ""}`, "Não houve pedidos sem pagamento", a.naoPagos.length > 0)}
        ${cartao("Parcelamentos", "Em quantas vezes as vendas no cartão foram parceladas.", "", barras(Object.entries(parcelas), (v) => `${v}`), "Não houve parcelamentos de compra", Object.keys(parcelas).length > 0)}
        ${cartao("Formas de pagamento", "Como as vendas do período foram pagas.", "", barras(Object.entries(formas), (v) => `${v}`), "Não houve pedidos pagos", Object.keys(formas).length > 0)}
        ${cartao("Top vendas por estado", "Receita por estado do endereço de entrega.", "", barras(Object.entries(estados).slice(0), formatar), "Não houve pedidos pagos", Object.keys(estados).length > 0)}
      </div>
      <div class="mt-dica" id="mtDica" hidden></div>`;
  }

  /* ---------- Eventos ---------- */
  document.addEventListener("click", async (e) => {
    let b;
    if ((b = e.target.closest("[data-mt-periodo]"))) { periodo = b.dataset.mtPeriodo; return desenhar(); }
    if ((b = e.target.closest("[data-mt-atualizar]"))) {
      b.disabled = true; b.textContent = "Atualizando…";
      await carregarTudo();
      return;
    }
    if (e.target.closest("[data-mt-naopagos]")) {
      irPara("pedidos");
      const f = document.querySelector("#filtroStatus");
      if (f) { f.value = "aguardando_pagamento"; renderizarPedidos(); }
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id !== "mtDe" && e.target.id !== "mtAte") return;
    const de = document.querySelector("#mtDe").value, ate = document.querySelector("#mtAte").value;
    if (!de || !ate) return;
    const d1 = new Date(`${de}T00:00`), d2 = new Date(`${ate}T00:00`);
    deAte = d1 <= d2 ? { de: d1, ate: d2 } : { de: d2, ate: d1 };
    periodo = "custom";
    desenhar();
  });
  // Dica ao passar o mouse nas barras
  document.addEventListener("mousemove", (e) => {
    const dica = document.querySelector("#mtDica");
    if (!dica) return;
    const alvo = e.target.closest("#metricasResumo .mt-alvo");
    if (!alvo) { dica.hidden = true; document.querySelectorAll(".mt-alvo.foco").forEach((x) => x.classList.remove("foco")); return; }
    document.querySelectorAll(".mt-alvo.foco").forEach((x) => x !== alvo && x.classList.remove("foco"));
    alvo.classList.add("foco");
    dica.textContent = alvo.dataset.dica;
    dica.hidden = false;
    const x = Math.min(window.innerWidth - dica.offsetWidth - 12, e.clientX + 14);
    dica.style.left = `${x}px`;
    dica.style.top = `${e.clientY - dica.offsetHeight - 10}px`;
  });

  let largura = -100, esperaRedim = null;
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width);
    if (!w || Math.abs(w - largura) < 20) return;
    largura = w; clearTimeout(esperaRedim); esperaRedim = setTimeout(desenhar, 200);
  }).observe(document.querySelector("#metricasResumo"));
  window.metricasResumo = desenhar;
})();
