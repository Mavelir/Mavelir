/* =========================================================
   MAVÉLIR — Etiquetas da loja (frente e verso que viram)
   As imagens são recortadas no navegador; no verso, o nome
   MAVÉLIR é levado mais para cima sem deixar marca no papel.
   ========================================================= */
window.Etiquetas = (() => {
  const carregar = (src) => new Promise((ok, falha) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = falha;
    img.src = src;
  });

  function tela(img) {
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    c.getContext("2d", { willReadFrequently: true }).drawImage(img, 0, 0);
    return c;
  }

  // Recorta só a etiqueta (tira as bordas transparentes)
  function recortar(c) {
    const g = c.getContext("2d", { willReadFrequently: true });
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      if (d[(y * c.width + x) * 4 + 3] > 20) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    const m = 4;
    x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m);
    x1 = Math.min(c.width - 1, x1 + m); y1 = Math.min(c.height - 1, y1 + m);
    const s = document.createElement("canvas");
    s.width = x1 - x0 + 1; s.height = y1 - y0 + 1;
    s.getContext("2d").drawImage(c, x0, y0, s.width, s.height, 0, 0, s.width, s.height);
    return s;
  }

  // Acha a caixa do nome (tinta vinho) dentro da etiqueta
  function caixaDoNome(c) {
    const g = c.getContext("2d", { willReadFrequently: true });
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4;
      if (d[i + 3] > 200 && d[i] < 190 && d[i + 1] < 140 && d[i] - d[i + 2] > 15) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 <= x0) return null;
    const m = 6;
    return { x: x0 - m, y: y0 - m, w: x1 - x0 + 1 + 2 * m, h: y1 - y0 + 1 + 2 * m };
  }

  // Sobe o nome: tampa o lugar antigo com papel e "carimba" a tinta mais acima
  function subirNome(c, novoCentroRel) {
    const caixa = caixaDoNome(c);
    if (!caixa) return c;
    const g = c.getContext("2d", { willReadFrequently: true });
    const { x, y, w, h } = caixa;
    const fonte = y + h + 14; // papel limpo logo abaixo do nome
    const tinta = g.getImageData(x, y, w, h);
    const papel = g.getImageData(x, fonte, w, h);
    const acima = g.getImageData(x, y - 4, w, 4).data;
    const abaixo = g.getImageData(x, y + h, w, 4).data;

    // 1) Tinta separada do papel (divisão: papel vira branco, tinta fica)
    const so = new ImageData(w, h);
    for (let i = 0; i < tinta.data.length; i += 4) {
      for (let k = 0; k < 3; k++) {
        so.data[i + k] = Math.min(255, Math.round((tinta.data[i + k] / Math.max(1, papel.data[i + k])) * 255));
      }
      // o que é quase papel vira branco puro (só a tinta é carimbada)
      const claro = Math.min(so.data[i], so.data[i + 1], so.data[i + 2]) / 255;
      if (claro > 0.8) {
        const t = Math.min(1, (claro - 0.8) / 0.12);
        for (let k = 0; k < 3; k++) so.data[i + k] = Math.round(so.data[i + k] + (255 - so.data[i + k]) * t);
      }
      so.data[i + 3] = 255;
    }

    // 2) Papel novo no lugar antigo, com o brilho ajustado às bordas
    // média de um bloco (4 linhas x 29 colunas) para não criar listras
    const media = (dados, linha0, xi) => {
      const s = [0, 0, 0]; let n = 0;
      for (let yy = linha0; yy < linha0 + 4; yy++) for (let dx = -14; dx <= 14; dx++) {
        const xx = Math.min(w - 1, Math.max(0, xi + dx)), j = (yy * w + xx) * 4;
        s[0] += dados[j]; s[1] += dados[j + 1]; s[2] += dados[j + 2]; n++;
      }
      return s.map((v) => v / n);
    };
    const pTopo = papel.data, ref = new ImageData(w, h);
    for (let xi = 0; xi < w; xi++) {
      const alvoTopo = media(acima, 0, xi), alvoBase = media(abaixo, 0, xi);
      const linhaT = media(pTopo, 0, xi), linhaB = media(pTopo, h - 4, xi);
      for (let yi = 0; yi < h; yi++) {
        const t = yi / (h - 1), i = (yi * w + xi) * 4;
        for (let k = 0; k < 3; k++) {
          const ganho = (alvoTopo[k] / Math.max(1, linhaT[k])) * (1 - t) + (alvoBase[k] / Math.max(1, linhaB[k])) * t;
          ref.data[i + k] = Math.min(255, Math.round(pTopo[i + k] * ganho));
        }
        ref.data[i + 3] = 255;
      }
    }
    g.putImageData(ref, x, y);

    // 3) Tinta "multiplicada" no papel, mais acima
    const tmp = document.createElement("canvas");
    tmp.width = w; tmp.height = h;
    tmp.getContext("2d").putImageData(so, 0, 0);
    const novoY = Math.round(c.height * novoCentroRel - h / 2);
    g.save();
    g.globalCompositeOperation = "multiply";
    g.drawImage(tmp, x, novoY);
    g.restore();
    return c;
  }

  const cache = {};
  async function imagem(src, { subir } = {}) {
    const chave = src + (subir ? "|" + subir : "");
    if (!cache[chave]) {
      cache[chave] = carregar(src).then((img) => {
        let c = tela(img);
        if (subir) c = subirNome(c, subir);
        return recortar(c).toDataURL("image/png");
      });
    }
    return cache[chave];
  }

  /* Monta as etiquetas que viram dentro de "alvo".
     pares: [{ frente: "img/...", verso: "img/...", subirVerso: 0.36 }] */
  async function montar(alvo, pares) {
    alvo.innerHTML = pares.map((_, i) => `
      <button type="button" class="etiqueta" data-etiqueta="${i}" aria-label="Etiqueta ${i + 1}: toque para ver o verso">
        <span class="etiqueta-miolo">
          <span class="etiqueta-face etiqueta-frente"></span>
          <span class="etiqueta-face etiqueta-verso"></span>
        </span>
      </button>`).join("");
    await Promise.all(pares.map(async (p, i) => {
      const [f, v] = await Promise.all([imagem(p.frente), imagem(p.verso, { subir: p.subirVerso })]);
      const el = alvo.querySelector(`[data-etiqueta="${i}"]`);
      el.querySelector(".etiqueta-frente").style.backgroundImage = `url(${f})`;
      el.querySelector(".etiqueta-verso").style.backgroundImage = `url(${v})`;
      el.classList.add("pronta");
    }));
    // No celular (sem mouse) a etiqueta vira com um toque
    alvo.addEventListener("click", (e) => {
      const b = e.target.closest(".etiqueta");
      if (b && matchMedia("(hover: none)").matches) b.classList.toggle("virada");
    });
  }

  return { montar, imagem };
})();
