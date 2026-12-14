/* =========================================================
   MAVÉLIR — Vélir Chat (atendimento automático, sem custo)
   Respostas prontas sobre encomendas, pagamento e trocas/devoluções.
   Funciona todo no navegador: não usa IA nem servidor pago.

   ✏️ As respostas são editadas no painel admin (seção "Vélir Chat").
      A lista RESPOSTAS abaixo é só a reserva, usada se o banco não responder.
      - "texto": o que a Vélir fala (use **negrito** e linhas com "- " para listas)
      - "opcoes": os botões que aparecem depois (ids de outras respostas)
      - "palavras": palavras que fazem a Vélir escolher essa resposta
        quando a cliente digita (sem acento, em minúsculas)
      Códigos especiais no texto, sozinhos numa linha:
        [[whatsapp]]  botão para falar com a loja
        [[entrar]]    botão para entrar na conta
        [[conta]]     botão para abrir Minha conta
   ========================================================= */

(() => {
  const conta = () => (typeof Conta !== "undefined" && Conta.ativo ? Conta : null);
  const reais = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const parcelas = CONFIG.parcelasSemJuros;
  const parcelaMin = reais(CONFIG.parcelaMinima);
  const freteGratis = reais(CONFIG.freteGratisAcima);

  let MENU = ["pedido", "pagamento", "troca", "entrega", "atendente"];

  let RESPOSTAS = {
    inicio: {
      rotulo: "Voltar ao início",
      texto: "Oi! Eu sou a **Vélir**, a assistente da MAVÉLIR ✦\nComo posso te ajudar? Escolha um assunto ou escreva sua dúvida.",
      opcoes: MENU,
    },

    /* ---------- Encomendas ---------- */
    pedido: {
      rotulo: "📦 Minha encomenda",
      texto: "Sobre a sua encomenda, o que você precisa saber?",
      opcoes: ["meus-pedidos", "prazo-envio", "rastreio", "pix-venceu", "alterar-pedido"],
      palavras: ["encomenda", "pedido", "compra"],
    },
    "meus-pedidos": {
      rotulo: "Onde está meu pedido?",
      dinamico: "pedidos",
      palavras: ["onde esta", "meu pedido", "meus pedidos", "status", "situacao", "chegou", "nao chegou", "acompanhar"],
    },
    "prazo-envio": {
      rotulo: "Prazo de envio",
      texto: "Enviamos seu pedido em até **2 dias úteis** depois que o pagamento é aprovado.\nAssim que ele sai, você recebe o código de rastreio em Minha conta → Pedidos. O tempo de entrega depois do envio depende da sua região.",
      opcoes: ["rastreio", "meus-pedidos", "inicio"],
      palavras: ["prazo", "demora", "quando chega", "quanto tempo", "dias uteis", "quando envia"],
    },
    rastreio: {
      rotulo: "Código de rastreio",
      texto: "O código de rastreio aparece quando o pedido é enviado:\n- Abra **Minha conta** (ícone de pessoa no topo)\n- Toque no pedido\n- Copie o código ou toque em **Rastrear**\nSe o pedido ainda está \"Preparando\", o código aparece assim que ele sair.",
      opcoes: ["meus-pedidos", "prazo-envio", "inicio"],
      acao: "[[conta]]",
      palavras: ["rastreio", "rastrear", "codigo", "correios", "transportadora"],
    },
    "pix-venceu": {
      rotulo: "Meu pedido foi cancelado",
      texto: "O código Pix vale por **30 minutos**. Se ele vence sem pagamento, o pedido é cancelado sozinho e **nada é cobrado**.\nÉ só voltar à sacola e finalizar a compra de novo para gerar um novo código.",
      opcoes: ["pix", "meus-pedidos", "inicio"],
      palavras: ["cancelado", "cancelou", "venceu", "expirou", "expirado"],
    },
    "alterar-pedido": {
      rotulo: "Alterar ou cancelar pedido",
      texto: "Para mudar o endereço, trocar uma peça ou cancelar um pedido, fale com a loja pelo WhatsApp o quanto antes, de preferência antes do envio. Tenha em mãos o **código do pedido** (ex.: MAV-1234).",
      opcoes: ["devolucao", "inicio"],
      acao: "[[whatsapp]]",
      palavras: ["alterar", "mudar", "cancelar", "cancelar pedido", "cancelar meu pedido", "cancelar a compra", "endereco errado", "trocar endereco"],
    },

    /* ---------- Pagamento ---------- */
    pagamento: {
      rotulo: "💳 Pagamento",
      texto: "Sobre pagamento, qual é a sua dúvida?",
      opcoes: ["formas", "parcelamento", "pix", "recusado", "seguro", "cupom"],
      palavras: ["pagamento", "pagar", "paguei"],
    },
    formas: {
      rotulo: "Formas de pagamento",
      texto: `Você paga aqui mesmo no site, de forma segura pelo Mercado Pago:\n- **Pix**: aprovação na hora\n- **Cartão de crédito**: em até ${parcelas}x sem juros\nNo momento não aceitamos boleto.`,
      opcoes: ["pix", "parcelamento", "inicio"],
      palavras: ["formas", "forma de pagamento", "aceita", "boleto", "debito", "cartao"],
    },
    parcelamento: {
      rotulo: "Parcelamento",
      texto: `Parcelamos em até **${parcelas}x sem juros** no cartão de crédito, com parcela mínima de ${parcelaMin}.\nO número de parcelas aparece na hora de pagar, conforme o valor da compra.`,
      opcoes: ["formas", "recusado", "inicio"],
      palavras: ["parcela", "parcelar", "parcelamento", "vezes", "juros", "3x"],
    },
    pix: {
      rotulo: "Como pagar com Pix",
      texto: "É bem simples:\n- Na finalização, escolha **Pix** e toque em gerar o código\n- Abra o app do seu banco e escaneie o QR Code, ou use o **Pix copia e cola**\n- Pronto! A confirmação chega aqui na hora\nO código vale por 30 minutos.",
      opcoes: ["pix-venceu", "seguro", "inicio"],
      palavras: ["pix", "qr code", "copia e cola"],
    },
    recusado: {
      rotulo: "Pagamento recusado",
      texto: "Se o cartão foi recusado, nada foi cobrado. Algumas dicas:\n- Confira número, validade, código de segurança e CPF do titular\n- Veja se há limite disponível\n- Alguns bancos bloqueiam compras online: confirme no app do banco\n- Tente outro cartão ou pague com **Pix**\nSe continuar, fale com a gente.",
      opcoes: ["pix", "atendente", "inicio"],
      palavras: ["recusado", "recusou", "negado", "nao aprovado", "nao passou", "erro no pagamento", "nao foi aprovado"],
    },
    seguro: {
      rotulo: "É seguro?",
      texto: "Sim! O pagamento é processado pelo **Mercado Pago**. Os dados do seu cartão vão direto para eles, criptografados, e **não ficam guardados na loja**.\nNunca pedimos senha ou dados de cartão por WhatsApp ou e-mail.",
      opcoes: ["formas", "inicio"],
      palavras: ["seguro", "seguranca", "confiavel", "golpe", "confiar"],
    },
    cupom: {
      rotulo: "Usar cupom",
      texto: "Para usar um cupom:\n- Na finalização da compra, digite o código no campo **Cupom de desconto** e toque em Aplicar\n- Ou vá em **Minha conta → Cupons** e toque em **Usar agora**\nCada cupom tem suas regras, como valor mínimo e validade.",
      opcoes: ["formas", "inicio"],
      acao: "[[conta]]",
      palavras: ["cupom", "desconto", "promocao", "codigo promocional"],
    },

    /* ---------- Trocas e devoluções ---------- */
    troca: {
      rotulo: "↩️ Trocas e devoluções",
      texto: "Aqui na MAVÉLIR a **primeira troca é grátis** em até 30 dias. Como posso te ajudar?",
      opcoes: ["como-trocar", "tamanho", "devolucao", "condicoes", "prazo-troca"],
      palavras: ["troca", "trocar", "devolucao"],
    },
    "como-trocar": {
      rotulo: "Como fazer uma troca",
      texto: "Para trocar, é rapidinho:\n- Fale com a gente pelo WhatsApp\n- Envie o **código do pedido** e diga qual peça quer trocar e por quê\n- Nós te passamos as instruções de envio\nA **primeira troca é grátis**.",
      opcoes: ["condicoes", "prazo-troca", "inicio"],
      acao: "[[whatsapp]]",
      palavras: ["como trocar", "quero trocar", "fazer troca", "solicitar troca"],
    },
    tamanho: {
      rotulo: "O tamanho não serviu",
      texto: "Sem problemas! Você pode trocar por outro tamanho em até **30 dias** após receber, conforme a disponibilidade. A primeira troca é grátis.",
      opcoes: ["como-trocar", "condicoes", "inicio"],
      palavras: ["tamanho", "nao serviu", "ficou grande", "ficou pequeno", "apertado", "largo"],
    },
    devolucao: {
      rotulo: "Devolução e reembolso",
      texto: "Você pode desistir da compra em até **7 dias** após receber o pedido (direito de arrependimento) e receber o valor de volta.\n- **Pix**: o valor é devolvido para a mesma conta\n- **Cartão**: o estorno aparece na fatura, em geral em 1 ou 2 faturas, conforme o banco\nPara pedir, fale com a gente informando o código do pedido.",
      opcoes: ["condicoes", "como-trocar", "inicio"],
      acao: "[[whatsapp]]",
      palavras: ["reembolso", "estorno", "dinheiro de volta", "arrependimento", "desistir", "devolver"],
    },
    condicoes: {
      rotulo: "Condições da peça",
      texto: "Para troca ou devolução, a peça precisa estar:\n- Sem sinais de uso e sem lavagem\n- Com a etiqueta presa\n- Se possível, na embalagem original\nPeças com defeito podem ser trocadas sempre: é só falar com a gente.",
      opcoes: ["como-trocar", "devolucao", "inicio"],
      palavras: ["condicao", "condicoes", "etiqueta", "usada", "defeito", "lavei"],
    },
    "prazo-troca": {
      rotulo: "Prazo para troca",
      texto: "- **Troca**: até 30 dias após receber o pedido\n- **Devolução com reembolso**: até 7 dias após receber\nO prazo conta a partir da data de entrega.",
      opcoes: ["como-trocar", "devolucao", "inicio"],
      palavras: ["prazo para troca", "prazo de troca", "ate quando", "30 dias", "7 dias"],
    },

    /* ---------- Entrega e atendimento ---------- */
    entrega: {
      rotulo: "🚚 Entrega e frete",
      texto: `- **Frete grátis** em compras a partir de ${freteGratis}\n- Abaixo disso, o frete é combinado com a loja depois da compra\n- Envio em até **2 dias úteis** após o pagamento aprovado`,
      opcoes: ["prazo-envio", "rastreio", "inicio"],
      palavras: ["frete", "entrega", "envio", "enviam", "entregam", "frete gratis"],
    },
    atendente: {
      rotulo: "💬 Falar com a loja",
      texto: "Claro! Fale com a nossa equipe pelo WhatsApp. Se for sobre um pedido, envie o código dele (ex.: MAV-1234) para agilizar.",
      opcoes: ["inicio"],
      acao: "[[whatsapp]]",
      palavras: ["atendente", "humano", "pessoa", "whatsapp", "whats", "falar com", "contato", "telefone", "ajuda"],
    },
  };

  const NAO_ENTENDI = {
    texto: "Hmm, não entendi muito bem 🙈 Escolha um dos assuntos abaixo ou fale com a nossa equipe.",
    opcoes: MENU,
    acao: "[[whatsapp]]",
  };
  const SAUDACAO = /^(oi+|ola|bom dia|boa tarde|boa noite|hey|eai|e ai|menu|inicio)\b/;
  const AGRADECIMENTO = /^(obrigad|valeu|brigad|ok|certo|entendi|perfeito|show)/;

  /* ---------- Estado (fica guardado enquanto a aba estiver aberta) ---------- */
  const GUARDAR = "mavelir-velir-chat-v2";
  let historico = [];      // [{de:"cliente"|"velir", texto, opcoes?, acao?}]
  try { historico = JSON.parse(sessionStorage.getItem(GUARDAR) || "[]"); } catch { historico = []; }
  const guardar = () => sessionStorage.setItem(GUARDAR, JSON.stringify(historico.slice(-40)));

  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const normalizar = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

  // {frete} {parcelas} {parcela_minima} → valores de js/produtos.js
  const trocarMarcadores = (t) => String(t ?? "")
    .replaceAll("{frete}", freteGratis)
    .replaceAll("{parcelas}", parcelas)
    .replaceAll("{parcela_minima}", parcelaMin);

  /* ---------- Respostas do painel admin (tabela chat_respostas) ---------- */
  const BOTAO_EXTRA = { whatsapp: "[[whatsapp]]", entrar: "[[entrar]]", conta: "[[conta]]" };
  const carregando = (async () => {
    if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) return;
    try {
      const r = await fetch(`${window.SUPABASE_URL}/rest/v1/chat_respostas?select=*&ativo=eq.true&order=ordem.asc,rotulo.asc`, {
        headers: { apikey: window.SUPABASE_ANON_KEY, Authorization: `Bearer ${window.SUPABASE_ANON_KEY}` },
      });
      if (!r.ok) return;
      const linhas = await r.json();
      if (!Array.isArray(linhas) || !linhas.some((l) => l.id === "inicio")) return; // tabela vazia: fica a reserva
      const novas = {};
      for (const l of linhas) {
        novas[l.id] = {
          rotulo: l.rotulo,
          texto: l.texto,
          opcoes: l.opcoes || [],
          palavras: (l.palavras || []).map(normalizar).filter(Boolean),
          acao: BOTAO_EXTRA[l.botao] || "",
          dinamico: l.id === "meus-pedidos" ? "pedidos" : undefined,
        };
      }
      const menu = linhas.filter((l) => l.no_menu && l.id !== "inicio").map((l) => l.id);
      RESPOSTAS = novas;
      if (menu.length) MENU = menu;
      // a saudação da conversa nova acompanha o texto do admin
      if (historico.length === 1 && historico[0].de === "velir") historico = [];
    } catch { /* sem internet: fica a reserva */ }
  })();

  /* ---------- Montagem da janela ---------- */
  const AVATAR = `<span class="vc-logo"><img src="img/velir.png" alt="" onerror="this.remove()"><b>V</b></span>`;

  const botao = document.createElement("button");
  botao.className = "vc-botao";
  botao.id = "vcBotao";
  botao.setAttribute("aria-label", "Abrir o Vélir Chat");
  botao.innerHTML = `${AVATAR}<span class="vc-botao-texto">Vélir Chat</span>`;

  const janela = document.createElement("section");
  janela.className = "vc-janela";
  janela.id = "vcJanela";
  janela.setAttribute("role", "dialog");
  janela.setAttribute("aria-label", "Vélir Chat");
  janela.hidden = true;
  janela.innerHTML = `
    <header class="vc-topo">
      <div class="vc-avatar" aria-hidden="true">${AVATAR}</div>
      <div class="vc-titulo">
        <strong>Vélir Chat</strong>
        <span>Atendimento automático</span>
      </div>
      <button class="vc-icone" id="vcLimpar" title="Recomeçar" aria-label="Recomeçar a conversa">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <button class="vc-icone" id="vcFechar" aria-label="Fechar o chat">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round"/></svg>
      </button>
    </header>
    <div class="vc-mensagens" id="vcMensagens" aria-live="polite"></div>
    <form class="vc-form" id="vcForm" autocomplete="off">
      <textarea id="vcTexto" rows="1" maxlength="300" placeholder="Escreva sua dúvida…" aria-label="Sua dúvida"></textarea>
      <button type="submit" aria-label="Enviar">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 12h13M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
    </form>
    <p class="vc-aviso">Respostas automáticas. Para casos especiais, fale com a loja.</p>`;

  document.body.append(botao, janela);
  const caixa = janela.querySelector("#vcMensagens");
  const texto = janela.querySelector("#vcTexto");

  /* ---------- Texto → HTML ---------- */
  const BOTOES = {
    whatsapp: () => `<a class="vc-acao" href="${linkWhats("Olá, MAVÉLIR! Vim pelo Vélir Chat e preciso de ajuda.")}" target="_blank" rel="noopener">Falar com a loja no WhatsApp</a>`,
    entrar: () => (conta()?.logada() ? "" : `<button class="vc-acao" type="button" data-vc="entrar">Entrar na minha conta</button>`),
    conta: () => (conta() ? `<button class="vc-acao vc-acao-clara" type="button" data-vc="conta">Abrir Minha conta</button>` : ""),
  };
  const ICONE_BRILHO = `<svg viewBox="0 0 24 24" width="15" height="15"><path d="M10 3c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6z" fill="#d4a64a"/><path d="M18.5 13c.3 1.7 1.1 2.5 2.8 2.8-1.7.3-2.5 1.1-2.8 2.8-.3-1.7-1.1-2.5-2.8-2.8 1.7-.3 2.5-1.1 2.8-2.8z" fill="#e8c878"/></svg>`;
  const linhaHTML = (l) => esc(l)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/[✦✨]/g, `<span class="vc-brilho" aria-hidden="true">${ICONE_BRILHO}</span>`);

  // Emojis do começo dos botões saem (os ícones de linha entram no lugar)
  const semEmoji = (t) => String(t).replace(/^[\p{Extended_Pictographic}←-⇿️‍\s]+/u, "").trim() || String(t);

  // Ícones de linha (vinho) dos botões do menu
  const svg = (d) => `<svg class="vc-sug-icone" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONES = {
    pedido: svg('<path d="M12 3 4 7v10l8 4 8-4V7z"/><path d="m4 7 8 4 8-4M12 11v10"/>'),
    "meus-pedidos": svg('<path d="M12 3 4 7v10l8 4 8-4V7z"/><path d="m4 7 8 4 8-4M12 11v10"/>'),
    pagamento: svg('<rect x="3" y="5.5" width="18" height="13" rx="2.2"/><path d="M3 10h18M7 15h4"/>'),
    troca: svg('<path d="M4 9h13l-3.5-3.5M20 15H7l3.5 3.5"/>'),
    entrega: svg('<path d="M3 6.5h11v9H3zM14 9.5h3.6L21 13v2.5h-7"/><circle cx="7" cy="17.5" r="1.7"/><circle cx="17" cy="17.5" r="1.7"/>'),
    atendente: svg('<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.1A8 8 0 1 1 20 12z"/>'),
    inicio: svg('<path d="M4 11 12 4l8 7M6 9.5V20h12V9.5"/>'),
  };

  function formatar(bruto) {
    const partes = [];
    let lista = null;
    const fecharLista = () => { if (lista) { partes.push(`<ul>${lista.join("")}</ul>`); lista = null; } };
    for (const crua of String(bruto).split("\n")) {
      const linha = crua.trim();
      const codigo = linha.match(/^\[\[(whatsapp|entrar|conta)\]\]$/);
      if (codigo) { fecharLista(); partes.push(BOTOES[codigo[1]]()); continue; }
      if (!linha) { fecharLista(); continue; }
      const item = linha.match(/^-\s+(.*)$/);
      if (item) (lista ||= []).push(`<li>${linhaHTML(item[1])}</li>`);
      else { fecharLista(); partes.push(`<p>${linhaHTML(linha)}</p>`); }
    }
    fecharLista();
    return partes.join("");
  }

  /* ---------- Desenho ---------- */
  function desenharMensagem(m, ultima) {
    const el = document.createElement("div");
    el.className = `vc-msg vc-${m.de}`;
    el.innerHTML = m.de === "cliente" ? `<p>${esc(m.texto)}</p>` : formatar(m.texto + (m.acao ? `\n${m.acao}` : ""));
    caixa.append(el);
    if (m.de === "velir" && ultima && m.opcoes?.length) {
      const op = document.createElement("div");
      op.className = "vc-sugestoes";
      op.innerHTML = m.opcoes.filter((id) => RESPOSTAS[id])
        .map((id) => `<button type="button" class="vc-sugestao" data-id="${id}">${ICONES[id] || ""}<span>${esc(semEmoji(RESPOSTAS[id].rotulo))}</span></button>`).join("");
      caixa.append(op);
    }
  }

  function desenhar() {
    caixa.innerHTML = "";
    if (!historico.length) historico.push(respostaFixa("inicio"));
    historico.forEach((m, i) => desenharMensagem(m, i === historico.length - 1));
    caixa.scrollTop = caixa.scrollHeight;
  }

  /* ---------- Respostas ---------- */
  function respostaFixa(id) {
    const r = RESPOSTAS[id];
    return { de: "velir", texto: trocarMarcadores(r.texto), opcoes: id === "inicio" ? MENU : r.opcoes, acao: r.acao };
  }

  const STATUS = {
    aguardando_pagamento: "⏳ Aguardando pagamento",
    pago: "✅ Pagamento aprovado, logo vai ser preparado",
    preparando: "🎀 Sendo preparado para envio",
    enviado: "🚚 A caminho",
    entregue: "🏠 Entregue",
    cancelado: "Cancelado",
  };

  async function respostaPedidos() {
    const c = conta();
    if (!c) return { de: "velir", texto: "Para ver seus pedidos, fale com a gente pelo WhatsApp informando o código do pedido.", acao: "[[whatsapp]]", opcoes: ["inicio"] };
    if (!c.logada()) {
      return { de: "velir", texto: "Para eu mostrar seus pedidos, entre na sua conta. Depois é só me perguntar de novo 😉", acao: "[[entrar]]", opcoes: ["prazo-envio", "rastreio", "inicio"] };
    }
    let lista;
    try { lista = await c.meusPedidos(); } catch {
      return { de: "velir", texto: "Não consegui carregar seus pedidos agora. Tente de novo em instantes ou veja em Minha conta.", acao: "[[conta]]", opcoes: ["inicio"] };
    }
    if (!lista.length) {
      return { de: "velir", texto: "Você ainda não tem pedidos por aqui. Quando fizer uma compra, eu te mostro o andamento dela ✦", opcoes: ["formas", "entrega", "inicio"] };
    }
    const agora = new Date();
    const linhas = lista.slice(0, 3).map((p) => {
      const venceu = p.status === "aguardando_pagamento" && p.canal === "site" && p.pix_expira && new Date(p.pix_expira) < agora;
      const data = new Date(p.criado_em).toLocaleDateString("pt-BR");
      let s = `- **${p.codigo}** (${data}, ${reais(p.total)}): ${venceu ? "Pix venceu, pedido cancelado" : STATUS[p.status] || p.status}`;
      if (p.codigo_rastreio && ["enviado", "entregue"].includes(p.status)) s += `. Rastreio: **${p.codigo_rastreio}**`;
      return s;
    });
    const mais = lista.length > 3 ? "\nOs outros pedidos estão em Minha conta." : "";
    return {
      de: "velir",
      texto: `Aqui estão seus pedidos mais recentes:\n${linhas.join("\n")}${mais}\nToque em **Abrir Minha conta** para ver os detalhes.`,
      acao: "[[conta]]",
      opcoes: ["rastreio", "alterar-pedido", "inicio"],
    };
  }

  // Escolhe a resposta pelas palavras que a cliente digitou
  function entender(frase) {
    const t = normalizar(frase);
    if (SAUDACAO.test(t)) return "inicio";
    let melhor = null;
    let pontos = 0;
    for (const [id, r] of Object.entries(RESPOSTAS)) {
      for (const p of r.palavras || []) {
        if (t.includes(p)) {
          const valor = p.length; // frases mais específicas valem mais
          if (valor > pontos) { pontos = valor; melhor = id; }
        }
      }
    }
    return melhor;
  }

  let ocupada = false;
  async function responder(id, falaCliente) {
    if (ocupada) return;
    ocupada = true;
    caixa.querySelector(".vc-sugestoes")?.remove();
    historico.push({ de: "cliente", texto: falaCliente });
    desenharMensagem(historico[historico.length - 1], false);

    const digitando = document.createElement("div");
    digitando.className = "vc-msg vc-velir vc-carregando";
    digitando.innerHTML = `<span class="vc-digitando"><i></i><i></i><i></i></span>`;
    caixa.append(digitando);
    caixa.scrollTop = caixa.scrollHeight;

    let resposta;
    if (id && RESPOSTAS[id]?.dinamico === "pedidos") resposta = await respostaPedidos();
    else if (id) resposta = respostaFixa(id);
    else if (AGRADECIMENTO.test(normalizar(falaCliente))) resposta = { de: "velir", texto: "Por nada! Se precisar de mais alguma coisa, é só chamar ✦", opcoes: MENU };
    else resposta = { de: "velir", ...NAO_ENTENDI, opcoes: MENU };

    await new Promise((r) => setTimeout(r, 450)); // pausa curta para parecer natural
    digitando.remove();
    historico.push(resposta);
    guardar();
    desenharMensagem(resposta, true);
    caixa.scrollTop = caixa.scrollHeight;
    ocupada = false;
  }

  /* ---------- Abrir, fechar e eventos ---------- */
  function abrirChat() {
    janela.hidden = false;
    botao.classList.add("vc-aberto");
    document.body.classList.add("vc-chat-aberto");
    requestAnimationFrame(() => janela.classList.add("visivel"));
    desenhar();
    // se abriu antes de as respostas do admin chegarem, redesenha a saudação
    carregando.then(() => {
      if (!janela.hidden && historico.length === 1 && historico[0].de === "velir") { historico = []; desenhar(); }
    });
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
    texto.style.height = Math.min(texto.scrollHeight, 100) + "px";
  }

  botao.addEventListener("click", () => (janela.hidden ? abrirChat() : fecharChat()));
  janela.querySelector("#vcFechar").addEventListener("click", fecharChat);
  janela.querySelector("#vcLimpar").addEventListener("click", () => {
    if (ocupada) return;
    historico = [];
    guardar();
    desenhar();
  });

  janela.querySelector("#vcForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const frase = texto.value.trim();
    if (!frase) return;
    texto.value = "";
    ajustarAltura();
    responder(entender(frase), frase);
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
    const op = e.target.closest(".vc-sugestao");
    if (op && RESPOSTAS[op.dataset.id]) return responder(op.dataset.id, semEmoji(RESPOSTAS[op.dataset.id].rotulo));
    const acao = e.target.closest("[data-vc]");
    if (acao?.dataset.vc === "entrar") { fecharChat(); conta()?.abrir("entrar"); }
    if (acao?.dataset.vc === "conta") { fecharChat(); conta()?.abrir(); }
  });
})();
