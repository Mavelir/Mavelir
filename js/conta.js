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
    enviado: "Enviado",
    entregue: "Entregue",
    cancelado: "Cancelado",
  };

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
    const caixa = $("#contaAviso");
    caixa.textContent = aviso;
    caixa.hidden = !aviso;
  }

  function abrir(tela, aviso) {
    fecharProduto();
    $("#sacola").classList.remove("visivel");
    if (!tela) tela = usuario ? "minha-conta" : "entrar";
    mostrarTela(tela, aviso);
    if (tela === "minha-conta") { trocarAba("pedidos"); carregarPedidos(); }
    if (tela === "dados") { mostrarTela("minha-conta", aviso); trocarAba("dados"); }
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
    $$("#modalConta .aba").forEach((b) => b.classList.toggle("ativo", b.dataset.aba === aba));
    $$("#modalConta .aba-conteudo").forEach((c) => (c.hidden = c.dataset.conteudo !== aba));
    if (aba === "dados") preencherDados();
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
  async function carregarPedidos() {
    const caixa = $("#listaPedidos");
    caixa.innerHTML = `<p class="conta-texto">Carregando...</p>`;
    const { data, error } = await sb
      .from("pedidos")
      .select("*, itens_pedido(*)")
      .order("criado_em", { ascending: false });
    if (error) { caixa.innerHTML = `<p class="conta-texto">Não foi possível carregar seus pedidos.</p>`; return; }
    if (!data.length) { caixa.innerHTML = `<p class="conta-texto">Você ainda não fez nenhum pedido.</p>`; return; }

    caixa.innerHTML = data.map((p) => `
      <div class="pedido">
        <div class="pedido-topo">
          <strong>${esc(p.codigo)}</strong>
          <span class="status status-${esc(p.status)}">${STATUS[p.status] || esc(p.status)}</span>
        </div>
        <p class="pedido-data">${new Date(p.criado_em).toLocaleDateString("pt-BR")} · ${formatar(Number(p.total))}${p.canal === "whatsapp" ? " · via WhatsApp" : ""}</p>
        <ul class="pedido-itens">
          ${p.itens_pedido.map((i) => `<li>${i.quantidade}x ${esc(i.nome)}${i.tamanho && i.tamanho !== "Único" ? ` (${esc(i.tamanho)})` : ""}</li>`).join("")}
        </ul>
        <div class="pedido-acoes">
          ${p.status === "aguardando_pagamento" && p.pix_copia_cola && new Date(p.pix_expira) > new Date() ? `<a class="link-conta" href="checkout.html?pedido=${encodeURIComponent(p.codigo)}">Pagar agora com Pix</a>` : ""}
          ${p.recibo_url ? `<a class="link-conta" href="${esc(p.recibo_url)}" target="_blank" rel="noopener">Ver recibo</a>` : ""}
        </div>
      </div>`).join("");
  }

  /* ---------- Pagamento ---------- */
  const enderecoCompleto = () =>
    perfil && ["cep", "rua", "numero", "bairro", "cidade", "estado"].every((c) => perfil[c]);

  const itensSacola = () => sacola.map((i) => ({ id: i.id, tamanho: i.tamanho, qtd: i.qtd }));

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
      if (!enderecoCompleto()) return abrir("dados", "Agora preencha seu endereço de entrega para continuar.");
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
  };
})();
