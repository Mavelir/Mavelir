/* =========================================================
   MAVÉLIR — Avaliações de clientes na página do produto
   Só quem comprou pode avaliar; aparecem depois da aprovação no painel.
   ========================================================= */
(() => {
  const COLUNAS = "id,produto_id,nome_exibicao,nota,texto,tamanho,cor,altura_cm,biotipo,caimento,midias,criado_em";
  const BIOTIPOS = [
    ["Ampulheta", "Ampulheta: busto e quadril parecidos, cintura marcada"],
    ["Pera", "Pera: quadril mais largo que o busto"],
    ["Triângulo invertido", "Triângulo invertido: ombros e busto mais largos"],
    ["Retângulo", "Retângulo: busto, cintura e quadril parecidos"],
    ["Oval", "Oval: mais volume na região da barriga"],
  ];
  const CAIMENTO = { pequeno: "Ficou pequeno", certo: "Tamanho certo", grande: "Ficou grande" };
  const MAX_FOTOS = 5, MAX_VIDEO_MB = 50, MAX_VIDEO_SEG = 60;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const aviso = (t) => (typeof mostrarToast === "function" ? mostrarToast(t) : alert(t));
  const estrelas = (n, classe = "") =>
    `<span class="estrelas ${classe}" aria-label="${n.toFixed(1).replace(".", ",")} de 5 estrelas"><span class="estrelas-cheias" style="width:${(n / 5) * 100}%">★★★★★</span>★★★★★</span>`;
  const dataBR = (d) => new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).replace(".", "");
  const alturaTexto = (cm) => `${(cm / 100).toFixed(2).replace(".", ",")} m`;

  let produto = null;
  let lista = [];

  async function buscar(id) {
    const r = await fetch(`${window.SUPABASE_URL}/rest/v1/avaliacoes?select=${COLUNAS}&produto_id=eq.${id}&status=eq.aprovada&order=criado_em.desc`, {
      headers: { apikey: window.SUPABASE_ANON_KEY },
    });
    if (!r.ok) throw new Error("avaliacoes " + r.status);
    return r.json();
  }

  async function mostrar(p) {
    produto = p;
    const caixa = document.getElementById("avaliacoes");
    if (!caixa) return;
    caixa.innerHTML = `<p class="av-carregando">Carregando avaliações…</p>`;
    try { lista = window.SUPABASE_URL ? await buscar(p.id) : []; } catch (e) { console.error(e); lista = []; }
    if (produto !== p) return; // trocou de produto enquanto carregava
    renderizar(caixa);
  }

  function renderizar(caixa) {
    const n = lista.length;
    const media = n ? lista.reduce((s, a) => s + a.nota, 0) / n : 0;
    const comCaimento = lista.filter((a) => a.caimento);
    const certo = comCaimento.filter((a) => a.caimento === "certo").length;
    const pequeno = comCaimento.filter((a) => a.caimento === "pequeno").length;
    const grande = comCaimento.filter((a) => a.caimento === "grande").length;
    const dicaTamanho = !comCaimento.length ? ""
      : certo >= pequeno && certo >= grande ? `${Math.round((certo / comCaimento.length) * 100)}% disseram que o tamanho ficou certo`
      : pequeno > grande ? "A maioria achou que veste um pouco pequeno: considere um tamanho acima"
      : "A maioria achou que veste um pouco grande: considere um tamanho abaixo";

    caixa.innerHTML = `
      <div class="av-topo">
        <div>
          <p class="sobretitulo">Quem comprou, conta</p>
          <h3 class="av-titulo">Avaliações</h3>
        </div>
        <button type="button" class="btn btn-contorno-escuro av-botao" data-av="avaliar">Avaliar este produto</button>
      </div>
      ${n ? `
        <div class="av-resumo">
          <strong class="av-media">${media.toFixed(1).replace(".", ",")}</strong>
          <div>
            ${estrelas(media, "grande")}
            <p>${n} avaliaç${n > 1 ? "ões" : "ão"}${dicaTamanho ? ` · ${esc(dicaTamanho)}` : ""}</p>
          </div>
        </div>
        <ul class="av-lista">${lista.map(itemHTML).join("")}</ul>`
      : `<p class="av-vazio">Este produto ainda não tem avaliações. Comprou? Conte como ficou em você: com tamanho, altura e fotos, sua avaliação ajuda muito quem está em dúvida.</p>`}`;
  }

  function itemHTML(a) {
    const quem = [
      a.tamanho && a.tamanho !== "Único" ? `Comprou o <b>${esc(a.tamanho)}</b>` : "",
      a.cor ? esc(a.cor) : "",
      a.altura_cm ? `${alturaTexto(a.altura_cm)}` : "",
      a.biotipo ? `Corpo ${esc(a.biotipo.toLowerCase())}` : "",
    ].filter(Boolean).join(" · ");
    const midias = (a.midias || []).filter((m) => m && m.url);
    return `
      <li class="av-item">
        <div class="av-cabeca">
          ${estrelas(a.nota)}
          <span class="av-nome">${esc(a.nome_exibicao)}</span>
          <span class="av-selo">✓ Compra verificada</span>
          <span class="av-data">${dataBR(a.criado_em)}</span>
        </div>
        ${quem ? `<p class="av-perfil">${quem}</p>` : ""}
        ${a.caimento ? `<span class="av-caimento av-${a.caimento}">${CAIMENTO[a.caimento]}</span>` : ""}
        <p class="av-texto">${esc(a.texto)}</p>
        ${midias.length ? `<div class="av-midias">${midias.map((m, i) => m.tipo === "video"
          ? `<button type="button" class="av-midia" data-av-midia="${a.id}:${i}" aria-label="Ver vídeo"><video src="${esc(m.url)}#t=0.5" muted playsinline preload="metadata"></video><span class="av-play">▶</span></button>`
          : `<button type="button" class="av-midia" data-av-midia="${a.id}:${i}" aria-label="Ver foto"><img src="${esc(m.url)}" alt="Foto da cliente" loading="lazy"></button>`).join("")}</div>` : ""}
      </li>`;
  }

  /* ---------- Ver foto/vídeo em tamanho grande ---------- */
  function abrirMidia(m) {
    const fundo = document.createElement("div");
    fundo.className = "av-visor";
    fundo.innerHTML = `<button type="button" class="av-visor-fechar" aria-label="Fechar">×</button>` +
      (m.tipo === "video" ? `<video src="${esc(m.url)}" controls autoplay playsinline></video>` : `<img src="${esc(m.url)}" alt="Foto da cliente">`);
    const fechar = () => { fundo.remove(); document.removeEventListener("keydown", tecla); };
    const tecla = (e) => { if (e.key === "Escape") fechar(); };
    fundo.addEventListener("click", (e) => { if (e.target === fundo || e.target.closest(".av-visor-fechar")) fechar(); });
    document.addEventListener("keydown", tecla);
    document.body.appendChild(fundo);
  }

  /* ---------- Enviar avaliação ---------- */
  async function avaliar() {
    if (!produto) return;
    if (typeof Conta === "undefined" || !Conta.ativo) return aviso("Avaliações indisponíveis no momento.");
    if (!Conta.logada()) { aviso("Entre na sua conta para avaliar o produto que você comprou."); return Conta.abrir("entrar"); }
    const sb = Conta.cliente();
    const [{ data: comprou }, { data: minhas }] = await Promise.all([
      sb.rpc("comprou_produto", { prod: produto.id }),
      sb.from("avaliacoes").select("id,status").eq("produto_id", produto.id).eq("cliente_id", Conta.usuarioId()),
    ]);
    if (minhas && minhas.length) {
      return aviso(minhas[0].status === "pendente" ? "Recebemos sua avaliação! Ela aparece aqui depois de aprovada." : "Você já avaliou este produto. Obrigada!");
    }
    if (!comprou) return aviso("Só quem comprou este produto pode avaliá-lo. Assim as avaliações são todas reais.");
    abrirFormulario(sb);
  }

  function nomeCurto(nome) {
    const partes = String(nome || "").trim().split(/\s+/).filter(Boolean);
    if (!partes.length) return "";
    return partes.length > 1 ? `${partes[0]} ${partes[partes.length - 1][0].toUpperCase()}.` : partes[0];
  }

  function abrirFormulario(sb) {
    const p = produto;
    const fundo = document.createElement("div");
    fundo.className = "av-modal-fundo";
    fundo.innerHTML = `
      <form class="av-modal" novalidate>
        <button type="button" class="av-visor-fechar escuro" data-fechar aria-label="Fechar">×</button>
        <p class="sobretitulo">Sua avaliação</p>
        <h3>${esc(p.nome)}</h3>
        <fieldset class="av-notas">
          <legend>Sua nota</legend>
          ${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="nota" id="nota${n}" value="${n}"><label for="nota${n}" title="${n} estrela${n > 1 ? "s" : ""}">★</label>`).join("")}
        </fieldset>
        <div class="av-linha">
          <label>Tamanho que comprou
            <select name="tamanho">${p.tamanhos.map((t) => `<option>${esc(t)}</option>`).join("")}</select>
          </label>
          ${(p.cores || []).length ? `<label>Cor
            <select name="cor"><option value="">—</option>${p.cores.map((c, i) => `<option>${esc(c.nome || `Cor ${i + 1}`)}</option>`).join("")}</select>
          </label>` : ""}
          <label>Sua altura (cm)
            <input name="altura" type="number" min="120" max="210" placeholder="Ex.: 165" inputmode="numeric">
          </label>
        </div>
        <label>Seu tipo de corpo <small>(opcional)</small>
          <select name="biotipo"><option value="">Prefiro não dizer</option>${BIOTIPOS.map(([v, n]) => `<option value="${v}">${n}</option>`).join("")}</select>
        </label>
        <fieldset class="av-caimentos">
          <legend>Como ficou o tamanho?</legend>
          ${Object.entries(CAIMENTO).map(([v, n]) => `<label><input type="radio" name="caimento" value="${v}"> ${n}</label>`).join("")}
        </fieldset>
        <label>Conte como ficou
          <textarea name="texto" rows="4" maxlength="1500" placeholder="Tecido, caimento, para que ocasião usou, se recomenda…"></textarea>
        </label>
        <label>Nome que aparece
          <input name="nome" maxlength="40" value="${esc(nomeCurto(Conta.nomeCliente()))}">
        </label>
        <label class="av-arquivos">Fotos e vídeo <small>(até ${MAX_FOTOS} fotos e 1 vídeo de até ${MAX_VIDEO_SEG}s)</small>
          <input type="file" name="arquivos" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" multiple>
        </label>
        <div class="av-previas"></div>
        <p class="av-erro" role="alert"></p>
        <button type="submit" class="btn btn-escuro btn-largo">Enviar avaliação</button>
        <p class="av-nota-rodape">Sua avaliação aparece no site depois de aprovada pela nossa equipe.</p>
      </form>`;
    document.body.appendChild(fundo);
    const form = fundo.querySelector("form");
    const erro = (t) => (form.querySelector(".av-erro").textContent = t || "");
    let arquivos = [];
    const fechar = () => fundo.remove();
    fundo.addEventListener("click", (e) => { if (e.target === fundo || e.target.closest("[data-fechar]")) fechar(); });

    form.arquivos.addEventListener("change", async () => {
      erro("");
      const novos = [...form.arquivos.files];
      form.arquivos.value = "";
      for (const a of novos) {
        const video = a.type.startsWith("video/");
        if (video) {
          if (arquivos.some((x) => x.video)) { erro("Envie no máximo 1 vídeo."); continue; }
          if (a.size > MAX_VIDEO_MB * 1024 * 1024) { erro(`O vídeo precisa ter até ${MAX_VIDEO_MB} MB.`); continue; }
          const seg = await duracao(a);
          if (seg > MAX_VIDEO_SEG + 1) { erro(`O vídeo precisa ter até ${MAX_VIDEO_SEG} segundos.`); continue; }
        } else if (arquivos.filter((x) => !x.video).length >= MAX_FOTOS) { erro(`Envie no máximo ${MAX_FOTOS} fotos.`); continue; }
        arquivos.push({ arquivo: a, video, url: URL.createObjectURL(a) });
      }
      previas();
    });
    function previas() {
      form.querySelector(".av-previas").innerHTML = arquivos.map((x, i) => `
        <div class="av-previa">${x.video ? `<video src="${x.url}" muted></video><span class="av-play">▶</span>` : `<img src="${x.url}" alt="">`}
          <button type="button" data-tirar="${i}" aria-label="Tirar">×</button></div>`).join("");
    }
    form.querySelector(".av-previas").addEventListener("click", (e) => {
      const b = e.target.closest("[data-tirar]");
      if (!b) return;
      URL.revokeObjectURL(arquivos[Number(b.dataset.tirar)].url);
      arquivos.splice(Number(b.dataset.tirar), 1);
      previas();
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      erro("");
      const nota = Number((form.querySelector('input[name="nota"]:checked') || {}).value);
      const texto = form.texto.value.trim();
      const nome = form.nome.value.trim();
      const altura = form.altura.value ? Number(form.altura.value) : null;
      if (!nota) return erro("Escolha de 1 a 5 estrelas.");
      if (texto.length < 10) return erro("Escreva pelo menos uma frase contando como ficou.");
      if (nome.length < 2) return erro("Informe o nome que vai aparecer.");
      if (altura != null && (altura < 120 || altura > 210)) return erro("Informe a altura em centímetros (ex.: 165).");
      const botao = form.querySelector('button[type="submit"]');
      botao.disabled = true;
      try {
        const uid = Conta.usuarioId();
        const midias = [];
        for (let i = 0; i < arquivos.length; i++) {
          botao.textContent = `Enviando arquivo ${i + 1} de ${arquivos.length}…`;
          const x = arquivos[i];
          const corpo = x.video ? x.arquivo : await reduzir(x.arquivo);
          const ext = x.video ? (x.arquivo.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "") : "jpg";
          const caminho = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
          const { error } = await sb.storage.from("avaliacoes").upload(caminho, corpo, { contentType: x.video ? x.arquivo.type : "image/jpeg", cacheControl: "31536000" });
          if (error) throw error;
          midias.push({ url: sb.storage.from("avaliacoes").getPublicUrl(caminho).data.publicUrl, tipo: x.video ? "video" : "foto" });
        }
        botao.textContent = "Enviando avaliação…";
        const { error } = await sb.from("avaliacoes").insert({
          produto_id: produto.id,
          nome_exibicao: nome,
          nota,
          texto,
          tamanho: form.tamanho.value || null,
          cor: form.cor ? form.cor.value || null : null,
          altura_cm: altura,
          biotipo: form.biotipo.value || null,
          caimento: (form.querySelector('input[name="caimento"]:checked') || {}).value || null,
          midias,
        });
        if (error) throw error;
        form.innerHTML = `
          <button type="button" class="av-visor-fechar escuro" data-fechar aria-label="Fechar">×</button>
          <p class="sobretitulo">Obrigada!</p>
          <h3>Recebemos sua avaliação</h3>
          <p class="av-nota-rodape">Ela aparece aqui na página do produto assim que for aprovada pela nossa equipe.</p>
          <button type="button" class="btn btn-escuro btn-largo" data-fechar>Fechar</button>`;
      } catch (err) {
        console.error(err);
        erro(err && err.code === "23505" ? "Você já avaliou este produto." : "Não foi possível enviar agora. Tente de novo em instantes.");
        botao.disabled = false;
        botao.textContent = "Enviar avaliação";
      }
    });
  }

  function duracao(arquivo) {
    return new Promise((ok) => {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); ok(v.duration || 0); };
      v.onerror = () => ok(0);
      v.src = URL.createObjectURL(arquivo);
    });
  }
  // Foto reduzida para no máximo 1600px (JPEG), para a página ficar leve
  function reduzir(arquivo) {
    return new Promise((ok, falha) => {
      const img = new Image();
      img.onload = () => {
        const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * escala); c.height = Math.round(img.height * escala);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        c.toBlob((b) => (b ? ok(b) : falha(new Error("foto"))), "image/jpeg", 0.85);
      };
      img.onerror = () => falha(new Error("foto inválida"));
      img.src = URL.createObjectURL(arquivo);
    });
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest('[data-av="avaliar"]')) return avaliar();
    const m = e.target.closest("[data-av-midia]");
    if (m) {
      const [id, i] = m.dataset.avMidia.split(":");
      const a = lista.find((x) => String(x.id) === id);
      if (a && a.midias[Number(i)]) abrirMidia(a.midias[Number(i)]);
    }
  });

  window.Avaliacoes = { mostrar };
})();
