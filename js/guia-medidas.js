/* =========================================================
   MAVÉLIR — Guia de medidas com boneca ilustrativa
   A boneca muda de corpo (animado) conforme o tamanho escolhido
   e pode "vestir" a roupa ilustrativa gerada no painel.
   ========================================================= */
(() => {
  // Medidas do corpo em cm: [busto, cintura, quadril] (mín–máx)
  const TABELA = {
    PP: { rotulo: "PP / 36", busto: [80, 84], cintura: [62, 66], quadril: [88, 92] },
    P:  { rotulo: "P / 38",  busto: [84, 88], cintura: [66, 70], quadril: [92, 96] },
    M:  { rotulo: "M / 40",  busto: [88, 92], cintura: [70, 74], quadril: [96, 100] },
    G:  { rotulo: "G / 42",  busto: [92, 98], cintura: [74, 80], quadril: [100, 106] },
    GG: { rotulo: "GG / 44", busto: [98, 104], cintura: [80, 86], quadril: [106, 112] },
  };
  const NUMERO = { 34: "PP", 36: "PP", 38: "P", 40: "M", 42: "G", 44: "GG", 46: "GG", XS: "PP", S: "P", L: "G", XL: "GG" };
  const tamanhoDaTabela = (t) => (TABELA[t] ? t : NUMERO[String(t).toUpperCase()] || null);

  // Linhas (y) do desenho
  const Y = { ombro: 120, busto: 186, cintura: 244, quadril: 300 };
  const CX = 150;
  const media = (f) => (f[0] + f[1]) / 2;
  // cm → meia largura em px (com um pouco de exagero para a diferença aparecer)
  const larg = (cm, ref) => cm * 0.4 + (cm - ref) * 0.55;
  const corpoDe = (t) => {
    const m = TABELA[t];
    const b = larg(media(m.busto), 90), w = larg(media(m.cintura), 72) * 0.86, h = larg(media(m.quadril), 98) * 1.04;
    return { b, w, h, s: b * 1.08 + 4 };
  };
  const REF = corpoDe("M");

  const f = (n) => n.toFixed(1);
  function caminhoCorpo(c) {
    const { s, b, w, h } = c;
    const L = (x) => CX - x, R = (x) => CX + x;
    const coxa = h * 0.5 + 2, joelho = 15 + (h - REF.h) * 0.25, tornoz = 9;
    const pernaCentro = h * 0.47;
    // Lado direito do tronco e perna, depois o esquerdo espelhado
    const dir = [
      `M ${f(R(8))} 92`,
      `C ${f(R(9))} 104, ${f(R(10))} 110, ${f(R(s * 0.55))} ${Y.ombro - 6}`,
      `C ${f(R(s * 0.9))} ${Y.ombro - 3}, ${f(R(s))} ${Y.ombro + 4}, ${f(R(s - 1))} ${Y.ombro + 22}`,
      `C ${f(R(b + 1))} ${Y.busto - 22}, ${f(R(b + 1))} ${Y.busto - 6}, ${f(R(b))} ${Y.busto}`,
      `C ${f(R(b - 1))} ${Y.busto + 18}, ${f(R(w))} ${Y.cintura - 22}, ${f(R(w))} ${Y.cintura}`,
      `C ${f(R(w))} ${Y.cintura + 22}, ${f(R(h))} ${Y.quadril - 28}, ${f(R(h))} ${Y.quadril}`,
      `C ${f(R(h + 1))} ${Y.quadril + 30}, ${f(R(pernaCentro + coxa * 0.9))} 372, ${f(R(pernaCentro + joelho))} 452`,
      `C ${f(R(pernaCentro + joelho + 3))} 492, ${f(R(pernaCentro + tornoz + 4))} 540, ${f(R(pernaCentro + tornoz))} 568`,
      `L ${f(R(pernaCentro + tornoz + 7))} 582 L ${f(R(pernaCentro - tornoz - 2))} 584 L ${f(R(pernaCentro - tornoz))} 568`,
      `C ${f(R(pernaCentro - tornoz - 2))} 536, ${f(R(pernaCentro - joelho + 1))} 494, ${f(R(pernaCentro - joelho + 4))} 452`,
      `C ${f(R(pernaCentro - joelho + 6))} 400, ${f(R(4))} 360, ${CX} 340`,
    ];
    const esq = [
      `C ${f(L(4))} 360, ${f(L(pernaCentro - joelho + 6))} 400, ${f(L(pernaCentro - joelho + 4))} 452`,
      `C ${f(L(pernaCentro - joelho + 1))} 494, ${f(L(pernaCentro - tornoz - 2))} 536, ${f(L(pernaCentro - tornoz))} 568`,
      `L ${f(L(pernaCentro - tornoz - 2))} 584 L ${f(L(pernaCentro + tornoz + 7))} 582 L ${f(L(pernaCentro + tornoz))} 568`,
      `C ${f(L(pernaCentro + tornoz + 4))} 540, ${f(L(pernaCentro + joelho + 3))} 492, ${f(L(pernaCentro + joelho))} 452`,
      `C ${f(L(pernaCentro + coxa * 0.9))} 372, ${f(L(h + 1))} ${Y.quadril + 30}, ${f(L(h))} ${Y.quadril}`,
      `C ${f(L(h))} ${Y.quadril - 28}, ${f(L(w))} ${Y.cintura + 22}, ${f(L(w))} ${Y.cintura}`,
      `C ${f(L(w))} ${Y.cintura - 22}, ${f(L(b - 1))} ${Y.busto + 18}, ${f(L(b))} ${Y.busto}`,
      `C ${f(L(b + 1))} ${Y.busto - 6}, ${f(L(b + 1))} ${Y.busto - 22}, ${f(L(s - 1))} ${Y.ombro + 22}`,
      `C ${f(L(s))} ${Y.ombro + 4}, ${f(L(s * 0.9))} ${Y.ombro - 3}, ${f(L(s * 0.55))} ${Y.ombro - 6}`,
      `C ${f(L(10))} 110, ${f(L(9))} 104, ${f(L(8))} 92 Z`,
    ];
    return dir.join(" ") + " " + esq.join(" ");
  }
  function caminhoBraco(c, lado) {
    const k = lado; // 1 direita, -1 esquerda
    const x = (d) => f(CX + k * d);
    const s = c.s, b = c.b, h = c.h;
    const ext = s + 9 + (c.b - REF.b) * 0.2;
    return [
      `M ${x(s - 1)} ${Y.ombro + 20}`,
      `C ${x(ext + 4)} ${Y.ombro + 2}, ${x(ext + 9)} ${Y.ombro + 30}, ${x(ext + 9)} 190`,
      `C ${x(ext + 10)} 226, ${x(Math.max(ext + 12, h + 8 + 8))} 262, ${x(Math.max(ext + 14, h + 10 + 8))} 300`,
      `C ${x(Math.max(ext + 16, h + 12 + 8))} 318, ${x(Math.max(ext + 17, h + 13 + 8))} 332, ${x(Math.max(ext + 13, h + 9 + 8))} 346`,
      `C ${x(Math.max(ext + 9, h + 5 + 8))} 350, ${x(Math.max(ext + 5, h + 2 + 8))} 340, ${x(Math.max(ext + 6, h + 3 + 8))} 326`,
      `C ${x(Math.max(ext + 4, h + 2 + 8))} 300, ${x(b + 4)} 250, ${x(b + 3)} 200`,
      `C ${x(b + 3)} 178, ${x(b + 1)} 160, ${x(s - 3)} ${Y.ombro + 30}`,
    ].join(" ");
  }

  const NS = "http://www.w3.org/2000/svg";
  let svg, corpo, bracoD, bracoE, roupaImg, valores = {}, atual = { ...REF }, alvo = { ...REF }, anim = null, tamAtual = "M", roupa = null;

  function desenhar(c) {
    corpo.setAttribute("d", caminhoCorpo(c));
    bracoD.setAttribute("d", caminhoBraco(c, 1));
    bracoE.setAttribute("d", caminhoBraco(c, -1));
    if (roupa && roupaImg) {
      // A roupa acompanha o corpo: estica na largura conforme o quadril/busto
      const fx = ((c.h / REF.h) + (c.b / REF.b)) / 2;
      roupaImg.setAttribute("transform", `translate(${CX} 0) scale(${f(fx * 1)} 1) translate(${-CX} 0)`);
    }
  }
  function animarPara(c) {
    alvo = c;
    const de = { ...atual }, t0 = performance.now(), dur = 650;
    cancelAnimationFrame(anim);
    const passo = (agora) => {
      const p = Math.min(1, (agora - t0) / dur);
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; // suave
      ["s", "b", "w", "h"].forEach((k) => { atual[k] = de[k] + (alvo[k] - de[k]) * e; });
      desenhar(atual);
      if (p < 1) anim = requestAnimationFrame(passo);
    };
    anim = requestAnimationFrame(passo);
  }

  function montar(caixa) {
    caixa.innerHTML = `
      <div class="guia-boneca">
        <div class="guia-tams" role="group" aria-label="Escolha um tamanho para ver as medidas"></div>
        <svg viewBox="0 0 300 600" class="guia-svg" role="img" aria-label="Boneca com as medidas do tamanho escolhido">
          <defs>
            <linearGradient id="guiaLinha" gradientUnits="userSpaceOnUse" x1="18" x2="282" y1="0" y2="0"><stop offset="0" stop-color="#8a5c17"/><stop offset=".5" stop-color="#c9952f"/><stop offset="1" stop-color="#8a5c17"/></linearGradient>
          </defs>
          <ellipse cx="150" cy="58" rx="21" ry="27" class="guia-pele"/>
          <path class="guia-pele" data-corpo/>
          <g data-roupa></g>
          <path class="guia-pele guia-braco" data-braco="d"/>
          <path class="guia-pele guia-braco" data-braco="e"/>
          ${["busto", "cintura", "quadril"].map((k) => `
            <g class="guia-medida">
              <line x1="18" x2="282" y1="${Y[k]}" y2="${Y[k]}" />
              <text x="18" y="${Y[k] - 7}" class="guia-nome">${k[0].toUpperCase() + k.slice(1)}</text>
              <text x="282" y="${Y[k] - 7}" text-anchor="end" class="guia-valor" data-valor="${k}"></text>
            </g>`).join("")}
        </svg>
        <p class="guia-legenda">Ilustração aproximada · medidas do corpo em cm</p>
      </div>`;
    svg = caixa.querySelector("svg");
    corpo = svg.querySelector("[data-corpo]");
    bracoD = svg.querySelector('[data-braco="d"]');
    bracoE = svg.querySelector('[data-braco="e"]');
    ["busto", "cintura", "quadril"].forEach((k) => (valores[k] = svg.querySelector(`[data-valor="${k}"]`)));
    caixa.querySelector(".guia-tams").innerHTML = Object.keys(TABELA)
      .map((t) => `<button type="button" class="guia-tam" data-guia-tam="${t}">${TABELA[t].rotulo}</button>`).join("");
    caixa.querySelector(".guia-tams").addEventListener("click", (e) => {
      const b = e.target.closest("[data-guia-tam]");
      if (b) mostrarTamanho(b.dataset.guiaTam);
    });
    atual = { ...REF };
    desenhar(atual);
    mostrarTamanho(tamAtual, false);
  }

  function mostrarTamanho(t, animar = true) {
    const chave = tamanhoDaTabela(t);
    if (!chave || !svg) return;
    tamAtual = chave;
    const m = TABELA[chave];
    ["busto", "cintura", "quadril"].forEach((k) => (valores[k].textContent = `${m[k][0]}–${m[k][1]} cm`));
    svg.closest(".guia-boneca").querySelectorAll("[data-guia-tam]").forEach((b) => b.classList.toggle("ativo", b.dataset.guiaTam === chave));
    if (animar) animarPara(corpoDe(chave));
    else { atual = corpoDe(chave); desenhar(atual); }
  }

  // dados: { url, chin, base, cx, largura, altura } (posições na foto recortada, em px)
  function definirRoupa(dados) {
    roupa = dados && dados.url ? dados : null;
    if (!svg) return;
    const g = svg.querySelector("[data-roupa]");
    g.innerHTML = "";
    roupaImg = null;
    if (!roupa) return;
    const img = document.createElementNS(NS, "image");
    img.setAttribute("href", roupa.url);
    img.setAttribute("preserveAspectRatio", "none");
    let escala, x, y;
    if (roupa.chin != null && roupa.base != null && roupa.base > roupa.chin) {
      // Encaixa pelo queixo (y 86) e pelos tornozelos (y 572) da modelo da foto
      escala = (572 - 86) / (roupa.base - roupa.chin);
      x = CX - roupa.cx * escala;
      y = 86 - roupa.chin * escala;
    } else {
      // Sem referência do corpo: começa no ombro e ocupa a largura do quadril
      escala = (REF.h * 2.3) / roupa.largura;
      x = CX - (roupa.largura * escala) / 2;
      y = Y.ombro - 4;
    }
    img.setAttribute("x", f(x));
    img.setAttribute("y", f(y));
    img.setAttribute("width", f(roupa.largura * escala));
    img.setAttribute("height", f(roupa.altura * escala));
    g.appendChild(img);
    roupaImg = img;
    desenhar(atual);
  }

  window.GuiaMedidas = { montar, mostrarTamanho, definirRoupa, tamanhoDaTabela };
})();
