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

  // Desenho em 400 x 600; linhas das medidas
  const CX = 200;
  const Y = { busto: 168, cintura: 226, quadril: 282 };
  const media = (f) => (f[0] + f[1]) / 2;
  // Meia largura (px) no tamanho M e quanto muda por cm (com um pouco de exagero para a diferença aparecer)
  const corpoDe = (t) => {
    const m = TABELA[t];
    return {
      b: 44 + (media(m.busto) - 90) * 0.62,
      w: 33 + (media(m.cintura) - 72) * 0.62,
      h: 52 + (media(m.quadril) - 98) * 0.62,
    };
  };
  const REF = corpoDe("M");
  const f = (n) => n.toFixed(1);

  // Um contorno descrito só do lado direito (x a partir do centro) e espelhado para o esquerdo
  // seg: [x0,y0, c1x,c1y, c2x,c2y, x1,y1]
  function espelhado(segs) {
    const R = (x) => f(CX + x), L = (x) => f(CX - x);
    let d = `M ${L(segs[0][0])} ${segs[0][1]}`;
    // lado esquerdo, de baixo para cima? Não: começa em cima e desce pelo direito, sobe pelo esquerdo
    d = `M ${R(segs[0][0])} ${segs[0][1]}`;
    segs.forEach((s) => { d += ` C ${R(s[2])} ${s[3]}, ${R(s[4])} ${s[5]}, ${R(s[6])} ${s[7]}`; });
    for (let i = segs.length - 1; i >= 0; i--) {
      const s = segs[i];
      d += ` C ${L(s[4])} ${s[5]}, ${L(s[2])} ${s[3]}, ${L(s[0])} ${s[1]}`;
    }
    return d + " Z";
  }

  function caminhoCorpo(c) {
    const { b, w, h } = c;
    const db = b - REF.b, dh = h - REF.h;
    const ombro = 56 + db * 0.6, axila = b - 5;
    const coxa = h * 0.55 + 4, joelho = 34 + dh * 0.35, pant = 33 + dh * 0.3, tornoz = 22 + dh * 0.12;
    const pe = 24 + dh * 0.1;
    const s = [
      [9, 88,  9, 98,  11, 106,  24, 112],                         // pescoço
      [24, 112,  40, 117,  ombro - 4, 118,  ombro, 128],            // trapézio até o ombro
      [ombro, 128,  ombro + 5, 136,  axila + 2, 146,  axila, 154], // ombro → axila
      [axila, 154,  b + 1, 160,  b + 1, 172,  b - 1, 182],         // lateral do busto
      [b - 1, 182,  b - 3, 198,  w, 208,  w, Y.cintura],            // até a cintura
      [w, Y.cintura,  w, 246,  h, 260,  h, Y.quadril],               // quadril
      [h, Y.quadril,  h + 1, 312,  coxa + 3, 352,  joelho + 2, 420], // coxa
      [joelho + 2, 420,  joelho + 1, 440,  pant + 3, 462,  pant, 490], // joelho → panturrilha
      [pant, 490,  pant - 2, 516,  tornoz + 1, 536,  tornoz, 548],  // tornozelo
      [tornoz, 548,  pe + 2, 562,  pe + 2, 578,  pe - 6, 584],      // pé (lado de fora)
      [pe - 6, 584,  14, 586,  9, 584,  8, 576],                     // sola
      [8, 576,  6, 562,  5, 552,  6, 540],                           // tornozelo por dentro
      [6, 540,  5, 510,  9, 482,  8, 458],                           // panturrilha por dentro
      [8, 458,  6, 440,  5, 428,  6, 412],                           // joelho por dentro
      [6, 412,  7, 370,  6, 330,  4, 310],                           // coxa por dentro
      [4, 310,  3, 306,  1.5, 304,  0, 304],                         // entreperna
    ];
    return espelhado(s);
  }

  function caminhoBraco(c, lado) {
    const db = c.b - REF.b, dh = c.h - REF.h;
    const sup = 56 + db * 0.6, x = (d) => f(CX + lado * d);
    const ext = sup + 10;                 // parte de fora do braço
    const baixo = Math.max(ext + 2, c.h + 10) + dh * 0.15; // mãos afastam do quadril
    return [
      `M ${x(sup - 8)} 121`,
      `C ${x(sup + 6)} 120, ${x(ext + 2)} 132, ${x(ext + 2)} 152`,
      `C ${x(ext + 3)} 190, ${x(ext + 4)} 214, ${x((ext + baixo) / 2 + 3)} 240`,
      `C ${x(baixo + 3)} 262, ${x(baixo + 4)} 282, ${x(baixo + 2)} 300`,
      `C ${x(baixo + 6)} 312, ${x(baixo + 6)} 332, ${x(baixo - 1)} 344`, // mão
      `C ${x(baixo - 5)} 349, ${x(baixo - 9)} 344, ${x(baixo - 9)} 334`,
      `C ${x(baixo - 9)} 322, ${x(baixo - 8)} 314, ${x(baixo - 7)} 304`,
      `C ${x(baixo - 9)} 284, ${x((ext + baixo) / 2 - 9)} 262, ${x((ext + baixo) / 2 - 10)} 244`,
      `C ${x(c.b - 1)} 214, ${x(c.b - 3)} 182, ${x(c.b - 6)} 158`,
      `C ${x(c.b - 6)} 146, ${x(sup - 4)} 138, ${x(sup - 8)} 121 Z`,
    ].join(" ");
  }

  function caminhoDetalhes(c) {
    const b = c.b, R = (x) => f(CX + x), L = (x) => f(CX - x);
    // Linhas do busto e da clavícula
    return [
      `M ${R(4)} 186 C ${R(14)} 194, ${R(b - 14)} 194, ${R(b - 7)} 181`,
      `M ${L(4)} 186 C ${L(14)} 194, ${L(b - 14)} 194, ${L(b - 7)} 181`,
      `M ${R(b - 7)} 160 C ${R(b - 6)} 166, ${R(b - 6)} 172, ${R(b - 7)} 178`,
      `M ${L(b - 7)} 160 C ${L(b - 6)} 166, ${L(b - 6)} 172, ${L(b - 7)} 178`,
    ].join(" ");
  }

  const NS = "http://www.w3.org/2000/svg";
  let svg, corpo, bracoD, bracoE, detalhes, aneis = {}, roupaImg, valores = {}, atual = { ...REF }, alvo = { ...REF }, anim = null, tamAtual = "M", roupa = null;

  function desenhar(c) {
    corpo.setAttribute("d", caminhoCorpo(c));
    bracoD.setAttribute("d", caminhoBraco(c, 1));
    bracoE.setAttribute("d", caminhoBraco(c, -1));
    detalhes.setAttribute("d", caminhoDetalhes(c));
    aneis.busto.setAttribute("rx", f(c.b + 6));
    aneis.cintura.setAttribute("rx", f(c.w + 6));
    aneis.quadril.setAttribute("rx", f(c.h + 6));
    if (roupa && roupaImg) {
      // A roupa acompanha o corpo: estica na largura conforme o busto/quadril
      const fx = (c.h / REF.h + c.b / REF.b) / 2;
      roupaImg.setAttribute("transform", `translate(${CX} 0) scale(${f(fx)} 1) translate(${-CX} 0)`);
    }
  }
  function animarPara(c) {
    alvo = c;
    const de = { ...atual }, t0 = performance.now(), dur = 700;
    cancelAnimationFrame(anim);
    const passo = (agora) => {
      const p = Math.min(1, (agora - t0) / dur);
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; // suave
      ["b", "w", "h"].forEach((k) => { atual[k] = de[k] + (alvo[k] - de[k]) * e; });
      desenhar(atual);
      if (p < 1) anim = requestAnimationFrame(passo);
    };
    anim = requestAnimationFrame(passo);
  }

  function montar(caixa) {
    const nomes = { busto: "Busto", cintura: "Cintura", quadril: "Quadril" };
    caixa.innerHTML = `
      <div class="guia-boneca">
        <div class="guia-tams" role="group" aria-label="Escolha um tamanho para ver as medidas"></div>
        <svg viewBox="0 0 400 600" class="guia-svg" role="img" aria-label="Boneca com as medidas do tamanho escolhido">
          <defs>
            <linearGradient id="guiaOuro" gradientUnits="userSpaceOnUse" x1="140" x2="260" y1="0" y2="0">
              <stop offset="0" stop-color="#c79a3a"/><stop offset=".5" stop-color="#e2c063"/><stop offset="1" stop-color="#c79a3a"/>
            </linearGradient>
          </defs>
          <path class="guia-pele" data-corpo/>
          <ellipse cx="${CX}" cy="54" rx="24" ry="34" class="guia-pele"/>
          <path class="guia-traco" data-detalhes/>
          <g data-roupa></g>
          <path class="guia-pele" data-braco="d"/>
          <path class="guia-pele" data-braco="e"/>
          ${["busto", "cintura", "quadril"].map((k) => `
            <ellipse class="guia-anel" data-anel="${k}" cx="${CX}" cy="${Y[k]}" rx="50" ry="5.5"/>
            <text x="24" y="${Y[k] + 7}" class="guia-nome">${nomes[k]}</text>
            <text x="378" y="${Y[k] + 5}" text-anchor="end" class="guia-valor" data-valor="${k}"></text>`).join("")}
        </svg>
        <p class="guia-legenda">Ilustração aproximada · medidas do corpo em cm</p>
      </div>`;
    svg = caixa.querySelector("svg");
    corpo = svg.querySelector("[data-corpo]");
    bracoD = svg.querySelector('[data-braco="d"]');
    bracoE = svg.querySelector('[data-braco="e"]');
    detalhes = svg.querySelector("[data-detalhes]");
    ["busto", "cintura", "quadril"].forEach((k) => {
      valores[k] = svg.querySelector(`[data-valor="${k}"]`);
      aneis[k] = svg.querySelector(`[data-anel="${k}"]`);
    });
    caixa.querySelector(".guia-tams").innerHTML = Object.keys(TABELA)
      .map((t) => `<button type="button" class="guia-tam" data-guia-tam="${t}">${TABELA[t].rotulo}</button>`).join("");
    caixa.querySelector(".guia-tams").addEventListener("click", (e) => {
      const b = e.target.closest("[data-guia-tam]");
      if (b) mostrarTamanho(b.dataset.guiaTam);
    });
    atual = { ...REF };
    desenhar(atual);
    mostrarTamanho(tamAtual, false);
    if (roupa) definirRoupa(roupa);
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
      // Encaixa pelo queixo (y 88) e pelos tornozelos (y 548) da modelo da foto
      escala = (548 - 88) / (roupa.base - roupa.chin);
      x = CX - roupa.cx * escala;
      y = 88 - roupa.chin * escala;
    } else if (roupa.chin != null && roupa.testa != null && roupa.chin - roupa.testa > 5) {
      // Foto sem os pés: usa o tamanho do rosto da modelo (testa → queixo = 58px na boneca)
      escala = 58 / (roupa.chin - roupa.testa);
      x = CX - roupa.cx * escala;
      y = 88 - roupa.chin * escala;
    } else {
      // Sem referência do corpo: começa no ombro e ocupa a largura do quadril
      escala = (REF.h * 2.3) / roupa.largura;
      x = CX - (roupa.largura * escala) / 2;
      y = 116;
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
