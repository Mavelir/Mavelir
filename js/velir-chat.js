/* =========================================================
   MAVÉLIR — Vélir Chat (assistente da loja com IA)
   Janelinha de conversa no canto da tela. As respostas vêm da
   função "velir-chat" no Supabase, que usa o Claude (Anthropic).
   ========================================================= */

(() => {
  if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) return;

  // Conta e PRODUTOS vêm de conta.js e produtos.js
  const conta = () => (typeof Conta !== "undefined" && Conta.ativo ? Conta : null);
  const URL_CHAT = `${window.SUPABASE_URL}/functions/v1/velir-chat`;
  const GUARDAR = "mavelir-velir-chat";
  const SUGESTOES = [
    "Me ajuda a montar um look para um jantar",
    "Como funciona a troca?",
    "Qual o prazo de entrega?",
    "Onde está meu pedido?",
  ];
  const BOAS_VINDAS = "Oi! Eu sou a **Vélir**, a assistente da MAVÉLIR ✦\nPosso te ajudar a escolher peças, montar looks, tirar dúvidas sobre tamanhos, entrega e trocas, ou ver seus pedidos.";

  let conversa = [];       // [{role:"user"|"assistant", content:"..."}]
  let ocupada = false;
  let aquecida = false;

  try { conversa = JSON.parse(sessionStorage.getItem(GUARDAR) || "[]"); } catch { conversa = []; }
  const guardar = () => sessionStorage.setItem(GUARDAR, JSON.stringify(conversa.slice(-30)));

  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Montagem da janela ---------- */
  const botao = document.createElement("button");
  botao.className = "vc-botao";
  botao.id = "vcBotao";
  botao.setAttribute("aria-label", "Abrir o Vélir Chat");
  botao.innerHTML = `
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
      <path d="M5 18.5V6.8A2.8 2.8 0 0 1 7.8 4h8.4A2.8 2.8 0 0 1 19 6.8v6.4a2.8 2.8 0 0 1-2.8 2.8H9z" stroke-linejoin="round"/>
      <path d="M12 7.3l.75 1.95 1.95.75-1.95.75L12 12.7l-.75-1.95L9.3 10l1.95-.75z" fill="currentColor" stroke="none"/>
    </svg>
    <span class="vc-botao-texto">Vélir Chat</span>`;

  const janela = document.createElement("section");
  janela.className = "vc-janela";
  janela.id = "vcJanela";
  janela.setAttribute("role", "dialog");
  janela.setAttribute("aria-label", "Vélir Chat");
  janela.hidden = true;
  janela.innerHTML = `
    <header class="vc-topo">
      <div class="vc-avatar" aria-hidden="true">V</div>
      <div class="vc-titulo">
        <strong>Vélir Chat</strong>
        <span>Assistente virtual da MAVÉLIR</span>
      </div>
      <button class="vc-icone" id="vcLimpar" title="Nova conversa" aria-label="Começar nova conversa">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <button class="vc-icone" id="vcFechar" aria-label="Fechar o chat">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round"/></svg>
      </button>
    </header>
    <div class="vc-mensagens" id="vcMensagens" aria-live="polite"></div>
    <form class="vc-form" id="vcForm" autocomplete="off">
      <textarea id="vcTexto" rows="1" maxlength="700" placeholder="Escreva sua mensagem…" aria-label="Sua mensagem"></textarea>
      <button type="submit" id="vcEnviar" aria-label="Enviar">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 12h13M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
    </form>
    <p class="vc-aviso">A Vélir é uma IA e pode errar. Para trocas e casos especiais, fale com a loja.</p>`;

  document.body.append(botao, janela);
  const caixa = janela.querySelector("#vcMensagens");
  const texto = janela.querySelector("#vcTexto");
  const enviarBtn = janela.querySelector("#vcEnviar");

  /* ---------- Texto da IA → HTML (negrito, listas e cartões) ---------- */
  function cartaoProduto(id) {
    const p = PRODUTOS.find((x) => x.id === Number(id));
    if (!p) return "";
    return `<button class="vc-produto" data-produto="${p.id}" type="button">
      <span class="vc-produto-img">${imagemHTML(p)}</span>
      <span class="vc-produto-info">
        <span class="vc-produto-nome">${esc(p.nome)}</span>
        <span class="vc-produto-preco">${precoHTML(p)}</span>
        <span class="vc-produto-ver">Ver peça →</span>
      </span>
    </button>`;
  }

  const BOTOES = {
    whatsapp: () => `<a class="vc-acao" href="${linkWhats("Olá, MAVÉLIR! Vim pelo Vélir Chat e preciso de ajuda.")}" target="_blank" rel="noopener">Falar com a loja no WhatsApp</a>`,
    entrar: () => (conta()?.logada() ? "" : `<button class="vc-acao" type="button" data-vc="entrar">Entrar na minha conta</button>`),
    sacola: () => `<button class="vc-acao" type="button" data-vc="sacola">Abrir a sacola</button>`,
  };

  function linhaHTML(linha) {
    return esc(linha).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  }

  function formatarResposta(bruto, escrevendo = false) {
    let t = bruto;
    if (escrevendo) t = t.replace(/\[\[[^\]]*$/, ""); // esconde um código ainda incompleto
    const partes = [];
    let lista = null;
    const fecharLista = () => { if (lista) { partes.push(`<ul>${lista.join("")}</ul>`); lista = null; } };

    for (const linhaCrua of t.split("\n")) {
      const linha = linhaCrua.trim();
      const codigos = [...linha.matchAll(/\[\[(produto:(\d+)|whatsapp|entrar|sacola)\]\]/g)];
      const resto = linha.replace(/\[\[[^\]]*\]\]/g, "").trim();

      if (resto) {
        const item = resto.match(/^(?:[-•*]|\d+[.)])\s+(.*)$/);
        if (item) { (lista ||= []).push(`<li>${linhaHTML(item[1])}</li>`); }
        else { fecharLista(); partes.push(`<p>${linhaHTML(resto)}</p>`); }
      } else if (!codigos.length) {
        fecharLista();
      }
      if (codigos.length) {
        fecharLista();
        for (const c of codigos) partes.push(c[2] ? cartaoProduto(c[2]) : BOTOES[c[1]]());
      }
    }
    fecharLista();
    return partes.join("");
  }

  /* ---------- Desenho da conversa ---------- */
  function balao(role, html, extra = "") {
    const el = document.createElement("div");
    el.className = `vc-msg vc-${role === "user" ? "cliente" : "velir"} ${extra}`.trim();
    el.innerHTML = html;
    caixa.append(el);
    return el;
  }

  function rolar() { caixa.scrollTop = caixa.scrollHeight; }

  function desenhar() {
    caixa.innerHTML = "";
    balao("assistant", formatarResposta(BOAS_VINDAS));
    for (const m of conversa) {
      balao(m.role, m.role === "user" ? `<p>${esc(m.content)}</p>` : formatarResposta(m.content));
    }
    if (!conversa.length) {
      const sug = document.createElement("div");
      sug.className = "vc-sugestoes";
      sug.innerHTML = SUGESTOES.map((s) => `<button type="button" class="vc-sugestao">${esc(s)}</button>`).join("");
      caixa.append(sug);
    }
    rolar();
  }

  /* ---------- Conversa com o servidor ---------- */
  async function cabecalhos() {
    let token = null;
    try { token = await conta()?.token(); } catch { /* visitante */ }
    return {
      "Content-Type": "application/json",
      apikey: window.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token || window.SUPABASE_ANON_KEY}`,
    };
  }

  function aquecer() {
    if (aquecida) return;
    aquecida = true;
    fetch(URL_CHAT, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: window.SUPABASE_ANON_KEY },
      body: JSON.stringify({ acao: "aquecer" }),
    }).catch(() => {});
  }

  async function enviar(mensagem) {
    mensagem = mensagem.trim();
    if (!mensagem || ocupada) return;
    ocupada = true;
    enviarBtn.disabled = true;
    caixa.querySelector(".vc-sugestoes")?.remove();

    conversa.push({ role: "user", content: mensagem });
    guardar();
    balao("user", `<p>${esc(mensagem)}</p>`);
    const resposta = balao("assistant", `<span class="vc-digitando"><i></i><i></i><i></i></span>`, "vc-carregando");
    rolar();

    let acumulado = "";
    let erro = "";
    try {
      const r = await fetch(URL_CHAT, {
        method: "POST",
        headers: await cabecalhos(),
        body: JSON.stringify({ mensagens: conversa }),
      });
      if (!r.ok || !r.body || !(r.headers.get("Content-Type") || "").includes("event-stream")) {
        const dados = await r.json().catch(() => ({}));
        throw new Error(dados.erro || "Não consegui responder agora. Tente de novo em instantes.");
      }
      const leitor = r.body.getReader();
      const decod = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await leitor.read();
        if (done) break;
        buffer += decod.decode(value, { stream: true });
        const eventos = buffer.split("\n\n");
        buffer = eventos.pop();
        for (const ev of eventos) {
          const linha = ev.split("\n").find((l) => l.startsWith("data: "));
          if (!linha) continue;
          const dados = JSON.parse(linha.slice(6));
          if (dados.erro) erro = dados.erro;
          if (dados.t) {
            acumulado += dados.t;
            resposta.classList.remove("vc-carregando");
            resposta.innerHTML = formatarResposta(acumulado, true);
            rolar();
          }
        }
      }
      if (!acumulado && !erro) erro = "Não consegui responder agora. Tente de novo em instantes.";
    } catch (e) {
      erro = e.message || "Sem conexão. Verifique sua internet e tente de novo.";
    }

    if (acumulado) {
      conversa.push({ role: "assistant", content: acumulado });
      resposta.innerHTML = formatarResposta(acumulado);
    }
    if (erro) {
      if (!acumulado) {
        conversa.pop(); // a pergunta volta para a caixa, para tentar de novo
        texto.value = mensagem;
        resposta.remove();
      }
      balao("assistant", `<p>${esc(erro)}</p>${BOTOES.whatsapp()}`, "vc-erro");
    }
    guardar();
    rolar();
    ocupada = false;
    enviarBtn.disabled = false;
    ajustarAltura();
  }

  /* ---------- Abrir, fechar e eventos ---------- */
  function abrirChat() {
    janela.hidden = false;
    botao.classList.add("vc-aberto");
    document.body.classList.add("vc-chat-aberto");
    requestAnimationFrame(() => janela.classList.add("visivel"));
    desenhar();
    aquecer();
    if (matchMedia("(min-width: 761px)").matches) texto.focus();
  }

  function fecharChat() {
    janela.classList.remove("visivel");
    botao.classList.remove("vc-aberto");
    document.body.classList.remove("vc-chat-aberto");
    setTimeout(() => { if (!janela.classList.contains("visivel")) janela.hidden = true; }, 250);
  }

  function ajustarAltura() {
    texto.style.height = "auto";
    texto.style.height = Math.min(texto.scrollHeight, 120) + "px";
  }

  botao.addEventListener("click", () => (janela.hidden ? abrirChat() : fecharChat()));
  botao.addEventListener("pointerenter", aquecer, { once: true });
  janela.querySelector("#vcFechar").addEventListener("click", fecharChat);
  janela.querySelector("#vcLimpar").addEventListener("click", () => {
    if (ocupada) return;
    conversa = [];
    guardar();
    desenhar();
    texto.focus();
  });

  janela.querySelector("#vcForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const m = texto.value;
    texto.value = "";
    ajustarAltura();
    enviar(m);
  });
  texto.addEventListener("input", ajustarAltura);
  texto.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      janela.querySelector("#vcForm").requestSubmit();
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !janela.hidden) fecharChat(); });

  caixa.addEventListener("click", (e) => {
    const sug = e.target.closest(".vc-sugestao");
    if (sug) return enviar(sug.textContent);
    const prod = e.target.closest("[data-produto]");
    if (prod) {
      if (matchMedia("(max-width: 760px)").matches) fecharChat();
      return abrirProduto(Number(prod.dataset.produto));
    }
    const acao = e.target.closest("[data-vc]");
    if (acao?.dataset.vc === "entrar") { fecharChat(); conta()?.abrir("entrar"); }
    if (acao?.dataset.vc === "sacola") { fecharChat(); abrirSacola(); }
  });
})();
