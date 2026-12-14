/* =========================================================
   MAVÉLIR — Conta da cliente (Supabase) e pagamento online
   Cadastro, login, "Minha conta" e pedidos.
   O pagamento online fica em checkout.html (Mercado Pago).
   Se o Supabase não estiver configurado em js/supabase-config.js,
   este arquivo não faz nada e o site continua como vitrine.
   ========================================================= */

const Conta = (() => {
  const configurado = !!(window.SUPABASE_URL && window.SUPABASE_ANON_KEY && window.supabase);
  if (!configurado) return { ativo: false };

  const sb = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
  let usuario = null;
  let perfil = null;
  let acaoPendente = null; // ex.: continuar o pagamento depois do login

  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const STATUS = {
    aguardando_pagamento: "Aguardando pagamento",
    pago: "Pago",
    preparando: "Preparando",
    enviado: "A caminho",
    entregue: "Entregue",
    cancelado: "Cancelado",
    expirado: "Expirado",
  };
  const PAGOS = ["pago", "preparando", "enviado", "entregue"];
  let pedidos = [];
  let cupons = [];
  let filtroPedidos = "andamento";

  const ERROS = {
    "Invalid login credentials": "E-mail ou senha incorretos.",
    "Email not confirmed": "Confirme seu e-mail antes de entrar (veja sua caixa de entrada).",
    "User already registered": "Este e-mail já tem cadastro. Tente entrar.",
  };
  const traduzir = (msg) => ERROS[msg] || msg || "Algo deu errado. Tente novamente.";

  /* ---------- Janela da conta ---------- */
  function mostrarTela(tela, aviso = "") {
    $$("#modalConta .conta-tela").forEach((el) => (el.hidden = el.dataset.tela !== tela));
    const titulos = {
      entrar: "Entrar", cadastrar: "Criar conta", esqueci: "Recuperar senha",
      "nova-senha": "Criar nova senha", "minha-conta": "Minha conta",
    };
    $("#contaTitulo").textContent = titulos[tela] || "Minha conta";
    $("#modalConta").classList.toggle("larga", tela === "minha-conta");
    const caixa = $("#contaAviso");
    caixa.textContent = aviso;
    caixa.hidden = !aviso;
    // Logada, o aviso fica no topo da coluna da direita
    if (tela === "minha-conta") $(".conta-principal").prepend(caixa);
    else $(".conta-cabeca").after(caixa);
  }

  function abrir(tela, aviso) {
    fecharProduto();
    $("#sacola").classList.remove("visivel");
    if (!tela) tela = usuario ? "minha-conta" : "entrar";
    mostrarTela(tela, aviso);
    if (tela === "minha-conta") { trocarAba("pedidos"); carregarPedidos(); }
    if (tela === "dados" || tela === "enderecos") { mostrarTela("minha-conta", aviso); trocarAba(tela); }
    $("#modalConta").classList.add("visivel");
    mostrarFundo(true);
  }

  function fechar() {
    $("#modalConta").classList.remove("visivel");
    if (!$("#sacola").classList.contains("visivel") && !$("#modalProduto").classList.contains("visivel")) {
      mostrarFundo(false);
    }
  }

  function trocarAba(aba) {
    const abaMarcada = aba === "detalhe" ? "pedidos" : aba;
    $$("#modalConta .aba").forEach((b) => b.classList.toggle("ativo", b.dataset.aba === abaMarcada));
    const conteudo = aba === "enderecos" ? "dados" : aba; // Meus dados e Endereços usam o mesmo formulário
    $$("#modalConta .aba-conteudo").forEach((c) => (c.hidden = c.dataset.conteudo !== conteudo));
    $("#contaNumeros").hidden = !["pedidos", "detalhe"].includes(aba);
    if (conteudo === "dados") { $("#formDados").dataset.modo = aba; preencherDados(); }
    if (aba === "cupons") renderizarCupons();
  }

  function carregando(botao, sim, texto) {
    if (!botao) return;
    if (sim) { botao.dataset.texto = botao.textContent; botao.textContent = texto || "Aguarde..."; }
    else if (botao.dataset.texto) botao.textContent = botao.dataset.texto;
    botao.disabled = sim;
  }

  /* ---------- Sessão ---------- */
  async function carregarPerfil() {
    if (!usuario) { perfil = null; return; }
    const { data } = await sb.from("perfis").select("*").eq("id", usuario.id).single();
    perfil = data;
  }

  function atualizarInterface() {
    $("#pontoLogado").hidden = !usuario;
    $("#btnConta").setAttribute("aria-label", usuario ? "Minha conta" : "Entrar ou criar conta");
    $("#nomeCliente").hidden = !!usuario;
    const primeiroNome = (perfil?.nome || "").split(" ")[0];
    $("#contaOla").textContent = primeiroNome ? `Olá, ${primeiroNome}!` : "Olá!";
  }

  async function aoMudarSessao(sessao) {
    usuario = sessao?.user ?? null;
    await carregarPerfil();
    atualizarInterface();
  }

  /* ---------- Formulários ---------- */
  async function entrar(e) {
    e.preventDefault();
    const f = e.target, botao = f.querySelector("[type=submit]");
    carregando(botao, true, "Entrando...");
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.senha.value });
    carregando(botao, false);
    if (error) return mostrarTela("entrar", traduzir(error.message));
    f.reset();
    await continuarPendente();
  }

  async function cadastrar(e) {
    e.preventDefault();
    const f = e.target, botao = f.querySelector("[type=submit]");
    carregando(botao, true, "Criando conta...");
    const { data, error } = await sb.auth.signUp({
      email: f.email.value.trim(),
      password: f.senha.value,
      options: {
        data: { nome: f.nome.value.trim(), telefone: f.telefone.value.trim(), aceita_promocoes: f.promocoes.checked },
        emailRedirectTo: location.origin + location.pathname,
      },
    });
    carregando(botao, false);
    if (error) return mostrarTela("cadastrar", traduzir(error.message));
    f.reset();
    if (!data.session) {
      return mostrarTela("entrar", "Conta criada! Enviamos um e-mail de confirmação. Clique no link dele e depois entre aqui.");
    }
    await continuarPendente();
  }

  async function esqueci(e) {
    e.preventDefault();
    const f = e.target, botao = f.querySelector("[type=submit]");
    carregando(botao, true, "Enviando...");
    const { error } = await sb.auth.resetPasswordForEmail(f.email.value.trim(), {
      redirectTo: location.origin + location.pathname,
    });
    carregando(botao, false);
    if (error) return mostrarTela("esqueci", traduzir(error.message));
    f.reset();
    mostrarTela("entrar", "Se este e-mail tiver cadastro, você receberá um link para criar uma nova senha.");
  }

  async function novaSenha(e) {
    e.preventDefault();
    const f = e.target, botao = f.querySelector("[type=submit]");
    carregando(botao, true, "Salvando...");
    const { error } = await sb.auth.updateUser({ password: f.senha.value });
    carregando(botao, false);
    if (error) return mostrarTela("nova-senha", traduzir(error.message));
    f.reset();
    abrir("minha-conta", "Senha alterada com sucesso!");
  }

  function preencherDados() {
    const f = $("#formDados");
    if (!perfil) return;
    ["nome", "telefone", "data_nascimento", "cep", "numero", "rua", "complemento", "bairro", "cidade", "estado"]
      .forEach((campo) => (f[campo].value = perfil[campo] ?? ""));
    f.aceita_promocoes.checked = !!perfil.aceita_promocoes;
  }

  async function salvarDados(e) {
    e.preventDefault();
    const f = e.target, botao = f.querySelector("[type=submit]");
    const dados = {};
    ["nome", "telefone", "cep", "numero", "rua", "complemento", "bairro", "cidade"]
      .forEach((campo) => (dados[campo] = f[campo].value.trim() || null));
    dados.estado = f.estado.value.trim().toUpperCase() || null;
    dados.data_nascimento = f.data_nascimento.value || null;
    dados.aceita_promocoes = f.aceita_promocoes.checked;

    carregando(botao, true, "Salvando...");
    const { error } = await sb.from("perfis").update(dados).eq("id", usuario.id);
    carregando(botao, false);
    if (error) return mostrarToast("Não foi possível salvar. Tente novamente.");
    await carregarPerfil();
    atualizarInterface();
    mostrarToast("Dados salvos");
    if (acaoPendente) await continuarPendente();
  }

  // Preenche o endereço pelo CEP (ViaCEP)
  async function buscarCep(e) {
    const cep = e.target.value.replace(/\D/g, "");
    if (cep.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await r.json();
      if (d.erro) return;
      const f = $("#formDados");
      f.rua.value = d.logradouro || f.rua.value;
      f.bairro.value = d.bairro || f.bairro.value;
      f.cidade.value = d.localidade || f.cidade.value;
      f.estado.value = d.uf || f.estado.value;
      f.numero.focus();
    } catch { /* sem internet: a cliente preenche à mão */ }
  }

  /* ---------- Meus pedidos ---------- */
  const dataCurta = (d) => new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
  const dataHora = (d) => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const tamanhoTexto = (t) => (t && t !== "Único" ? `Tam. ${esc(t)}` : "Tamanho único");

  // Pedido do site que ficou sem pagamento (Pix venceu ou a tentativa foi abandonada)
  const expirado = (p) => p.status === "aguardando_pagamento" && p.canal === "site" &&
    (p.pix_expira ? new Date(p.pix_expira) < new Date() : new Date(p.criado_em) < new Date(Date.now() - 2 * 3600_000));
  const situacao = (p) => (expirado(p) ? "expirado" : p.status);
  const pixAberto = (p) => p.status === "aguardando_pagamento" && p.pix_copia_cola && !expirado(p);

  const GRUPOS = {
    andamento: (p) => ["aguardando_pagamento", "pago", "preparando", "enviado"].includes(situacao(p)),
    historico: (p) => p.status === "entregue",
    cancelados: (p) => ["cancelado", "expirado"].includes(situacao(p)),
  };
  const VAZIOS = {
    andamento: ["Nenhum pedido em andamento", "Seu histórico de pedidos em andamento está vazio por enquanto. Que tal conhecer as nossas novidades?"],
    historico: ["Nenhum pedido entregue ainda", "Seus pedidos entregues vão aparecer aqui. Que tal conhecer as nossas novidades?"],
    cancelados: ["Nenhum pedido cancelado", "Que bom! Nenhum pedido seu foi cancelado."],
  };
  const ICONE_SACOLA_VAZIA = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>`;
  const caixaVazia = ([titulo, texto], botao = true) => `
    <div class="conta-vazio">
      <span class="conta-vazio-icone">${ICONE_SACOLA_VAZIA}</span>
      <h4>${titulo}</h4>
      <p>${texto}</p>
      ${botao ? `<button type="button" class="btn btn-contorno-escuro" data-acao-conta="vitrine">Explorar coleção</button>` : ""}
    </div>`;

  function miniatura(i) {
    const p = PRODUTOS.find((x) => x.id === i.produto_id);
    if (p?.imagem) return `<img src="${esc(p.imagem)}" alt="${esc(i.nome)}" loading="lazy">`;
    return `<div class="marcador" style="--tom:${esc(p?.tom || "#d7b99f")}" role="img" aria-label="${esc(i.nome)}"></div>`;
  }

  function fraseStatus(p) {
    switch (situacao(p)) {
      case "aguardando_pagamento":
        return p.canal === "whatsapp" ? "Combine o pagamento pelo WhatsApp" : "Aguardando seu pagamento";
      case "pago": return "Pagamento aprovado! Logo começamos a preparar.";
      case "preparando": return "Estamos preparando seu pedido com carinho ✦";
      case "enviado": return p.codigo_rastreio ? `A caminho · rastreio ${esc(p.codigo_rastreio)}` : "Seu pedido está a caminho";
      case "entregue": return `Entregue${p.entregue_em ? ` em ${dataCurta(p.entregue_em)}` : ""}`;
      case "expirado": return "O Pix venceu sem pagamento";
      default: return `Cancelado${p.cancelado_em ? ` em ${dataCurta(p.cancelado_em)}` : ""}`;
    }
  }

  // Barrinha de progresso: pago → preparando → enviado → entregue
  const ETAPAS = ["pago", "preparando", "enviado", "entregue"];
  function progresso(p) {
    const atual = ETAPAS.indexOf(p.status); // -1 enquanto espera o pagamento
    const nomes = ["Pago", "Preparando", "A caminho", "Entregue"];
    return `
      <div class="progresso" style="--feito:${Math.max(0, atual) / 3}">
        <div class="progresso-trilho"><span></span></div>
        <ol>${nomes.map((n, i) => `<li class="${i < atual ? "feito" : i === atual ? "atual" : ""}">${n}</li>`).join("")}</ol>
      </div>`;
  }

  async function carregarPedidos() {
    const caixa = $("#listaPedidos");
    caixa.innerHTML = `<div class="pedido-carregando"></div><div class="pedido-carregando"></div>`;
    const [rPedidos, rCupons] = await Promise.all([
      sb.from("pedidos").select("*, itens_pedido(*)").order("criado_em", { ascending: false }),
      sb.from("cupons").select("*").order("criado_em", { ascending: false }),
    ]);
    if (rPedidos.error) { caixa.innerHTML = `<p class="conta-texto">Não foi possível carregar seus pedidos.</p>`; return; }
    pedidos = rPedidos.data || [];
    cupons = (rCupons.data || []);
    // Sem nada em andamento, abre direto no histórico
    if (filtroPedidos === "andamento" && !pedidos.some(GRUPOS.andamento) && pedidos.some(GRUPOS.historico)) {
      filtroPedidos = "historico";
    }
    renderizarNumeros();
    renderizarPedidos();
  }

  function cuponsDisponiveis() {
    return cupons.filter((c) => !(c.uma_vez_por_cliente && cupomUsado(c.codigo)));
  }
  const cupomUsado = (codigo) => pedidos.some((p) => p.cupom === codigo && PAGOS.includes(p.status));

  function renderizarNumeros() {
    const compras = pedidos.filter((p) => PAGOS.includes(p.status)).length;
    const caminho = pedidos.filter((p) => ["pago", "preparando", "enviado"].includes(p.status)).length;
    const nCupons = cuponsDisponiveis().length;
    $("#contaNumeros").innerHTML = `
      <button type="button" data-ir-filtro="historico"><strong>${compras}</strong><span>${compras === 1 ? "compra" : "compras"}</span></button>
      <button type="button" data-ir-filtro="andamento"><strong>${caminho}</strong><span>em andamento</span></button>
      <button type="button" data-ir-aba="cupons"><strong>${nCupons}</strong><span>${nCupons === 1 ? "cupom" : "cupons"}</span></button>`;
  }

  function renderizarPedidos() {
    $$("#filtrosPedidos .filtro-pedido").forEach((b) => {
      b.classList.toggle("ativo", b.dataset.filtro === filtroPedidos);
      const n = pedidos.filter(GRUPOS[b.dataset.filtro]).length;
      b.querySelector("span").textContent = n ? n : "";
    });
    const caixa = $("#listaPedidos");
    if (!pedidos.length) {
      caixa.innerHTML = caixaVazia(["Você ainda não fez nenhum pedido", "Quando você comprar, seus pedidos aparecem aqui. Que tal conhecer as nossas novidades?"]);
      return;
    }
    const lista = pedidos.filter(GRUPOS[filtroPedidos]);
    if (!lista.length) { caixa.innerHTML = caixaVazia(VAZIOS[filtroPedidos], filtroPedidos !== "cancelados"); return; }

    caixa.innerHTML = lista.map((p) => {
      const s = situacao(p);
      const qtd = p.itens_pedido.reduce((t, i) => t + i.quantidade, 0);
      const ativo = ["pago", "preparando", "enviado"].includes(s);
      return `
      <article class="pedido pedido-${s}" data-codigo="${esc(p.codigo)}" tabindex="0">
        <div class="pedido-topo">
          <div>
            <strong>${esc(p.codigo)}</strong>
            <p class="pedido-data">${dataCurta(p.criado_em)} · ${qtd} ${qtd === 1 ? "peça" : "peças"} · ${formatar(Number(p.total))}</p>
          </div>
          <span class="status status-${s}">${STATUS[s] || esc(s)}</span>
        </div>
        <div class="pedido-fotos">
          ${p.itens_pedido.slice(0, 4).map((i) => `<div class="pedido-foto">${miniatura(i)}</div>`).join("")}
          ${p.itens_pedido.length > 4 ? `<div class="pedido-foto pedido-mais">+${p.itens_pedido.length - 4}</div>` : ""}
          <p class="pedido-nomes">${p.itens_pedido.map((i) => esc(i.nome)).join(", ")}</p>
        </div>
        ${ativo ? progresso(p) : ""}
        <div class="pedido-rodape">
          <span class="pedido-frase">${fraseStatus(p)}</span>
          ${pixAberto(p)
            ? `<a class="btn btn-escuro btn-mini" href="checkout.html?pedido=${encodeURIComponent(p.codigo)}">Pagar com Pix</a>`
            : `<span class="pedido-ver">Ver detalhes ›</span>`}
        </div>
      </article>`;
    }).join("");
  }

  function abrirDetalhe(codigo) {
    const p = pedidos.find((x) => x.codigo === codigo);
    if (!p) return;
    const s = situacao(p);
    const end = p.endereco;
    const forma = p.forma_pagamento === "pix" ? "Pix"
      : p.forma_pagamento === "credit_card" ? `Cartão de crédito${p.parcelas > 1 ? ` em ${p.parcelas}x sem juros` : " à vista"}`
      : p.forma_pagamento === "debit_card" ? "Cartão de débito"
      : p.canal === "whatsapp" ? "Combinado pelo WhatsApp" : "—";

    // Linha do tempo
    const passos = [{ titulo: "Pedido realizado", quando: p.criado_em, feito: true }];
    if (s === "cancelado" || s === "expirado") {
      if (p.pago_em) passos.push({ titulo: "Pagamento aprovado", quando: p.pago_em, feito: true });
      passos.push({
        titulo: s === "expirado" ? "Pix venceu sem pagamento" : "Pedido cancelado",
        quando: s === "expirado" ? p.pix_expira : p.cancelado_em,
        feito: true, cancelado: true,
        texto: p.pago_em && s === "cancelado" ? "Se você já tinha pago, o valor é devolvido pelo mesmo meio de pagamento." : "",
      });
    } else {
      const idx = ETAPAS.indexOf(p.status);
      passos.push(
        { titulo: "Pagamento aprovado", quando: p.pago_em, feito: idx >= 0,
          texto: idx < 0 ? (p.canal === "whatsapp" ? "Vamos combinar o pagamento pelo WhatsApp." : "Aguardando a confirmação do pagamento.") : forma },
        { titulo: "Preparando seu pedido", quando: p.preparando_em, feito: idx >= 1, texto: "Separamos e embalamos cada peça com cuidado." },
        { titulo: "Enviado", quando: p.enviado_em, feito: idx >= 2, rastreio: idx >= 2 },
        { titulo: "Entregue", quando: p.entregue_em, feito: idx >= 3 },
      );
    }
    const atual = passos.findIndex((x) => !x.feito);

    const rastreio = p.codigo_rastreio ? `
      <div class="rastreio">
        <span>Código de rastreio</span>
        <strong>${esc(p.codigo_rastreio)}</strong>
        <div>
          <button type="button" class="link-conta" data-copiar="${esc(p.codigo_rastreio)}">Copiar</button>
          <a class="btn btn-escuro btn-mini" href="${esc(p.link_rastreio || `https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(p.codigo_rastreio)}`)}" target="_blank" rel="noopener">Rastrear entrega</a>
        </div>
      </div>` : "";

    const ajuda = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(`Olá! Preciso de ajuda com o meu pedido ${p.codigo}.`)}`;
    const temProdutos = p.itens_pedido.some((i) => PRODUTOS.some((x) => x.id === i.produto_id));

    $("#detalhePedido").innerHTML = `
      <button type="button" class="voltar-pedidos" data-acao-conta="voltar">‹ Meus pedidos</button>
      <div class="detalhe-topo">
        <div>
          <h4>Pedido ${esc(p.codigo)}</h4>
          <p class="pedido-data">Feito em ${dataHora(p.criado_em)}</p>
        </div>
        <span class="status status-${s}">${STATUS[s] || esc(s)}</span>
      </div>

      <ol class="linha-tempo">
        ${passos.map((x, i) => `
          <li class="${x.cancelado ? "cancelado" : x.feito ? "feito" : i === atual ? "atual" : ""}">
            <strong>${x.titulo}</strong>
            ${x.quando && x.feito ? `<small>${dataHora(x.quando)}</small>` : ""}
            ${x.texto ? `<p>${esc(x.texto)}</p>` : ""}
            ${x.rastreio ? rastreio : ""}
          </li>`).join("")}
      </ol>

      ${pixAberto(p) ? `<a class="btn btn-escuro btn-largo" href="checkout.html?pedido=${encodeURIComponent(p.codigo)}">Pagar agora com Pix</a>` : ""}

      <h5 class="detalhe-sub">Peças</h5>
      <ul class="detalhe-itens">
        ${p.itens_pedido.map((i) => `
          <li>
            <div class="pedido-foto">${miniatura(i)}</div>
            <div><p>${esc(i.nome)}</p><small>${tamanhoTexto(i.tamanho)}${i.cor ? ` · ${esc(i.cor)}` : ""} · ${i.quantidade}x ${formatar(Number(i.preco_unitario))}</small></div>
            <strong>${formatar(i.preco_unitario * i.quantidade)}</strong>
          </li>`).join("")}
      </ul>

      <div class="detalhe-valores">
        <div><span>Produtos</span><span>${formatar(Number(p.subtotal))}</span></div>
        ${Number(p.desconto) > 0 ? `<div class="desconto"><span>Cupom ${esc(p.cupom || "")}</span><span>− ${formatar(Number(p.desconto))}</span></div>` : ""}
        <div><span>Frete</span><span>${Number(p.frete) > 0 ? formatar(Number(p.frete)) : Number(p.subtotal) >= CONFIG.freteGratisAcima ? "Grátis" : "A combinar"}</span></div>
        <div class="total"><span>Total</span><strong>${formatar(Number(p.total))}</strong></div>
      </div>

      <div class="detalhe-blocos">
        <div><h5>Pagamento</h5><p>${esc(forma)}</p></div>
        <div><h5>Entrega</h5><p>${end
          ? `${esc(end.rua)}, ${esc(end.numero)}${end.complemento ? ` – ${esc(end.complemento)}` : ""}<br>${esc(end.bairro)} · ${esc(end.cidade)}/${esc(end.estado)}<br>CEP ${esc(end.cep)}`
          : "Endereço não informado"}</p></div>
      </div>

      <div class="detalhe-acoes-conta">
        ${temProdutos ? `<button type="button" class="btn btn-contorno-escuro" data-acao-conta="repetir" data-codigo="${esc(p.codigo)}">Comprar de novo</button>` : ""}
        <a class="btn btn-contorno-escuro" href="${ajuda}" target="_blank" rel="noopener">Ajuda com este pedido</a>
      </div>`;
    trocarAba("detalhe");
    $("#modalConta").scrollTo({ top: 0, behavior: "smooth" });
  }

  // Coloca de novo na sacola as peças de um pedido
  function comprarDeNovo(codigo) {
    const p = pedidos.find((x) => x.codigo === codigo);
    if (!p) return;
    let n = 0;
    p.itens_pedido.forEach((i) => {
      if (!PRODUTOS.some((x) => x.id === i.produto_id)) return;
      const existente = sacola.find((s) => s.id === i.produto_id && s.tamanho === (i.tamanho || "Único") && (s.cor || null) === (i.cor || null));
      if (existente) existente.qtd += i.quantidade;
      else sacola.push({ id: i.produto_id, tamanho: i.tamanho || "Único", ...(i.cor ? { cor: i.cor } : {}), qtd: i.quantidade });
      n += i.quantidade;
    });
    salvarSacola();
    renderizarSacola();
    fechar();
    abrirSacola();
    mostrarToast(`${n} ${n === 1 ? "peça adicionada" : "peças adicionadas"} à sacola`);
  }

  /* ---------- Cupons ---------- */
  function renderizarCupons() {
    const caixa = $("#listaCupons");
    if (!cupons.length) {
      caixa.innerHTML = `
        <div class="conta-vazio">
          <p>Nenhum cupom disponível no momento.</p>
          <small>Fique de olho: cupons exclusivos para clientes aparecem aqui ✦</small>
        </div>`;
      return;
    }
    const ordenados = [...cupons].sort((a, b) => cupomUsado(a.codigo) - cupomUsado(b.codigo));
    caixa.innerHTML = ordenados.map((c) => {
      const usado = c.uma_vez_por_cliente && cupomUsado(c.codigo);
      const valor = c.tipo === "percentual"
        ? `${Number(c.valor).toLocaleString("pt-BR")}<small>%</small>`
        : `<small>R$</small>${Number(c.valor).toLocaleString("pt-BR")}`;
      const regras = [
        Number(c.minimo) > 0 ? `Em compras a partir de ${formatar(Number(c.minimo))}` : "Sem valor mínimo",
        c.validade ? `Válido até ${new Date(c.validade + "T12:00").toLocaleDateString("pt-BR")}` : "Sem prazo de validade",
      ];
      return `
      <div class="cupom ${usado ? "usado" : ""}">
        <div class="cupom-valor"><b>${valor}</b><span>OFF</span></div>
        <div class="cupom-info">
          <p class="cupom-titulo">${esc(c.descricao || "Desconto especial")}</p>
          <small>${regras.join(" · ")}</small>
          <div class="cupom-acoes">
            <code>${esc(c.codigo)}</code>
            ${usado
              ? `<span class="cupom-usado">Já usado</span>`
              : `<button type="button" class="link-conta" data-copiar="${esc(c.codigo)}">Copiar</button>
                 <button type="button" class="btn btn-escuro btn-mini" data-usar-cupom="${esc(c.codigo)}">Usar agora</button>`}
          </div>
        </div>
      </div>`;
    }).join("");
  }

  function usarCupom(codigo) {
    localStorage.setItem("mavelir-cupom", codigo);
    if (sacola.length) { location.href = "checkout.html"; return; }
    fechar();
    location.hash = "#loja";
    mostrarToast(`Cupom ${codigo} guardado! Ele entra sozinho na hora de pagar.`);
  }

  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); mostrarToast("Copiado!"); }
    catch { mostrarToast(texto); }
  }

  function cliquesDaConta(e) {
    const alvo = e.target;
    const filtro = alvo.closest("[data-filtro]");
    if (filtro) { filtroPedidos = filtro.dataset.filtro; return renderizarPedidos(); }
    const irFiltro = alvo.closest("[data-ir-filtro]");
    if (irFiltro) { filtroPedidos = irFiltro.dataset.irFiltro; trocarAba("pedidos"); return renderizarPedidos(); }
    const irAba = alvo.closest("[data-ir-aba]");
    if (irAba) return trocarAba(irAba.dataset.irAba);
    const copia = alvo.closest("[data-copiar]");
    if (copia) return copiar(copia.dataset.copiar);
    const usar = alvo.closest("[data-usar-cupom]");
    if (usar) return usarCupom(usar.dataset.usarCupom);
    const acao = alvo.closest("[data-acao-conta]");
    if (acao) {
      if (acao.dataset.acaoConta === "voltar") return trocarAba("pedidos");
      if (acao.dataset.acaoConta === "repetir") return comprarDeNovo(acao.dataset.codigo);
      if (acao.dataset.acaoConta === "vitrine") { fechar(); location.hash = "#loja"; return; }
    }
    if (alvo.closest("a, button")) return;
    const cartao = alvo.closest(".pedido[data-codigo]");
    if (cartao) abrirDetalhe(cartao.dataset.codigo);
  }

  /* ---------- Pagamento ---------- */
  const enderecoCompleto = () =>
    perfil && ["cep", "rua", "numero", "bairro", "cidade", "estado"].every((c) => perfil[c]);

  const itensSacola = () => sacola.map((i) => ({ id: i.id, tamanho: i.tamanho, cor: i.cor || null, qtd: i.qtd }));

  async function chamarFuncao(corpo) {
    const { data, error } = await sb.functions.invoke("pagamentos", { body: corpo });
    if (error) {
      let msg = "Não foi possível concluir. Tente novamente.";
      try { msg = (await error.context.json()).erro || msg; } catch { /* mantém a mensagem padrão */ }
      throw new Error(msg);
    }
    return data;
  }

  // A finalização (identificação, entrega e pagamento) fica em checkout.html
  function pagarOnline() {
    if (!sacola.length) return mostrarToast("Sua sacola está vazia");
    location.href = "checkout.html";
  }

  // Registra o pedido feito pelo WhatsApp (só se estiver logada)
  async function registrarWhatsapp() {
    if (!usuario || !sacola.length) return null;
    try {
      const { codigo } = await chamarFuncao({ acao: "criar", canal: "whatsapp", itens: itensSacola() });
      return { codigo, nome: perfil?.nome };
    } catch {
      return null;
    }
  }

  async function continuarPendente() {
    const acao = acaoPendente;
    if (acao === "pagar") {
      if (!enderecoCompleto()) return abrir("enderecos", "Agora preencha seu endereço de entrega para continuar.");
      acaoPendente = null;
      fechar();
      abrirSacola();
      return pagarOnline();
    }
    abrir("minha-conta");
  }

  function mostrarAviso(titulo, texto) {
    $("#avisoTitulo").textContent = titulo;
    $("#avisoTexto").textContent = texto;
    $("#modalAviso").classList.add("visivel");
    mostrarFundo(true);
  }

  /* ---------- Início ---------- */
  async function iniciar() {
    $("#btnConta").hidden = false;
    $("#btnPagarOnline").hidden = false;
    $("#btnFinalizar").classList.replace("btn-escuro", "btn-contorno-escuro");

    $("#btnConta").addEventListener("click", () => abrir());
    $("#fecharConta").addEventListener("click", fechar);
    $("#fundoEscuro").addEventListener("click", () => { fechar(); $("#modalAviso").classList.remove("visivel"); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(); });
    $("#avisoOk").addEventListener("click", () => { $("#modalAviso").classList.remove("visivel"); mostrarFundo(false); });

    $$("#modalConta [data-ir]").forEach((b) => b.addEventListener("click", () => mostrarTela(b.dataset.ir)));
    $$("#modalConta .aba").forEach((b) => b.addEventListener("click", () => trocarAba(b.dataset.aba)));
    $("#modalConta").addEventListener("click", cliquesDaConta);
    $("#modalConta").addEventListener("keydown", (e) => {
      const cartao = e.target.closest?.(".pedido[data-codigo]");
      if (cartao && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); abrirDetalhe(cartao.dataset.codigo); }
    });
    $("#formEntrar").addEventListener("submit", entrar);
    $("#formCadastrar").addEventListener("submit", cadastrar);
    $("#formEsqueci").addEventListener("submit", esqueci);
    $("#formNovaSenha").addEventListener("submit", novaSenha);
    $("#formDados").addEventListener("submit", salvarDados);
    $("#formDados").cep.addEventListener("input", buscarCep);
    $("#btnSair").addEventListener("click", async () => {
      await sb.auth.signOut();
      fechar();
      mostrarToast("Você saiu da sua conta");
    });
    $("#btnPagarOnline").addEventListener("click", pagarOnline);

    sb.auth.onAuthStateChange((evento, sessao) => {
      // adiado para não travar o Supabase durante a troca de sessão
      setTimeout(async () => {
        await aoMudarSessao(sessao);
        if (evento === "PASSWORD_RECOVERY") abrir("nova-senha");
      }, 0);
    });
    const { data } = await sb.auth.getSession();
    await aoMudarSessao(data.session);
    // Links vindos da página de finalizar compra
    if (location.hash === "#esqueci" || location.hash === "#minha-conta") {
      const tela = location.hash === "#esqueci" ? "esqueci" : undefined;
      history.replaceState(null, "", location.pathname);
      abrir(tela);
    }
  }

  document.addEventListener("DOMContentLoaded", iniciar);

  return {
    ativo: true,
    registrarWhatsapp,
    logada: () => !!usuario,
    abrir: (tela) => abrir(tela),
    // Usados pelas avaliações de produto
    cliente: () => sb,
    usuarioId: () => usuario?.id || null,
    nomeCliente: () => perfil?.nome || "",
    token: async () => (await sb.auth.getSession()).data.session?.access_token || null,
    // Pedidos mais recentes da cliente logada (usado pelo Vélir Chat)
    meusPedidos: async () => {
      if (!usuario) return null;
      const { data, error } = await sb.from("pedidos")
        .select("codigo, status, canal, criado_em, total, codigo_rastreio, link_rastreio, pix_expira")
        .eq("cliente_id", usuario.id)
        .order("criado_em", { ascending: false }).limit(5);
      if (error) throw error;
      return data || [];
    },
  };
})();
