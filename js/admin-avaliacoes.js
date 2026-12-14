/* =========================================================
   MAVÉLIR — Painel: aprovar, recusar ou excluir avaliações
   (usa sb, $, $$, esc, toast e produtos do admin.js)
   ========================================================= */
let avaliacoes = [];
let filtroAvaliacao = "pendente";

async function carregarAvaliacoes() {
  const { data, error } = await sb.from("avaliacoes").select("*").order("criado_em", { ascending: false });
  if (error) { console.error(error); return; }
  avaliacoes = data || [];
  renderizarAvaliacoes();
}

function renderizarAvaliacoes() {
  const pendentes = avaliacoes.filter((a) => a.status === "pendente").length;
  const cont = $("#contAvaliacoes");
  cont.hidden = !pendentes;
  cont.textContent = pendentes;
  $$("#filtroAvaliacoes .chip").forEach((b) => b.classList.toggle("ativo", b.dataset.status === filtroAvaliacao));

  const lista = avaliacoes.filter((a) => a.status === filtroAvaliacao);
  const nomeProduto = (id) => (produtos.find((p) => p.id === id) || {}).nome || `Produto nº ${id}`;
  const CAIMENTO = { pequeno: "Ficou pequeno", certo: "Tamanho certo", grande: "Ficou grande" };
  $("#listaAvaliacoes").innerHTML = lista.length ? lista.map((a) => `
    <li class="avaliacao-admin">
      <div class="avaliacao-admin-topo">
        <span class="estrelas-admin">${"★".repeat(a.nota)}${"☆".repeat(5 - a.nota)}</span>
        <strong>${esc(a.nome_exibicao)}</strong>
        <span>sobre <b>${esc(nomeProduto(a.produto_id))}</b></span>
        ${a.compra_verificada ? `<span class="selo-compra">✓ Comprou</span>` : `<span class="selo-sem-compra">Sem compra</span>`}
        <small>${new Date(a.criado_em).toLocaleString("pt-BR")}</small>
      </div>
      <p class="avaliacao-admin-perfil">${[
        a.tamanho ? `Tamanho ${esc(a.tamanho)}` : "",
        a.cor ? esc(a.cor) : "",
        a.altura_cm ? `${(a.altura_cm / 100).toFixed(2).replace(".", ",")} m` : "",
        a.biotipo ? esc(a.biotipo) : "",
        a.caimento ? CAIMENTO[a.caimento] : "",
      ].filter(Boolean).join(" · ")}</p>
      <p class="avaliacao-admin-texto">${esc(a.texto)}</p>
      ${(a.midias || []).length ? `<div class="avaliacao-admin-midias">${a.midias.map((m) => m.tipo === "video"
        ? `<a href="${esc(m.url)}" target="_blank" rel="noopener"><video src="${esc(m.url)}#t=0.5" muted preload="metadata"></video><span>▶</span></a>`
        : `<a href="${esc(m.url)}" target="_blank" rel="noopener"><img src="${esc(m.url)}" alt="" loading="lazy"></a>`).join("")}</div>` : ""}
      <div class="avaliacao-admin-acoes">
        ${a.status !== "aprovada" ? `<button class="btn btn-escuro btn-mini" data-av-status="aprovada" data-id="${a.id}">Aprovar</button>` : ""}
        ${a.status !== "recusada" ? `<button class="btn btn-contorno-escuro btn-mini" data-av-status="recusada" data-id="${a.id}">Recusar</button>` : ""}
        <button class="btn-link perigo" data-av-excluir="${a.id}">Excluir</button>
      </div>
    </li>`).join("")
    : `<li class="vazio-admin">${{ pendente: "Nenhuma avaliação esperando aprovação.", aprovada: "Nenhuma avaliação aprovada ainda.", recusada: "Nenhuma avaliação recusada." }[filtroAvaliacao]}</li>`;
}

$("#filtroAvaliacoes").addEventListener("click", (e) => {
  const b = e.target.closest("[data-status]");
  if (!b) return;
  filtroAvaliacao = b.dataset.status;
  renderizarAvaliacoes();
});

$("#listaAvaliacoes").addEventListener("click", async (e) => {
  const st = e.target.closest("[data-av-status]");
  const ex = e.target.closest("[data-av-excluir]");
  if (st) {
    const id = Number(st.dataset.id);
    st.disabled = true;
    const { error } = await sb.from("avaliacoes").update({ status: st.dataset.avStatus }).eq("id", id);
    if (error) { console.error(error); st.disabled = false; return toast("Não foi possível atualizar."); }
    const a = avaliacoes.find((x) => x.id === id);
    if (a) a.status = st.dataset.avStatus;
    renderizarAvaliacoes();
    toast(st.dataset.avStatus === "aprovada" ? "Avaliação aprovada: já aparece no site." : "Avaliação recusada.");
  }
  if (ex) {
    const id = Number(ex.dataset.avExcluir);
    const a = avaliacoes.find((x) => x.id === id);
    if (!a || !confirm(`Excluir de vez a avaliação de ${a.nome_exibicao}? As fotos e vídeos também serão apagados.`)) return;
    const caminhos = (a.midias || [])
      .map((m) => String(m.url).split("/storage/v1/object/public/avaliacoes/")[1] || "")
      .filter(Boolean)
      .map(decodeURIComponent);
    if (caminhos.length) await sb.storage.from("avaliacoes").remove(caminhos);
    const { error } = await sb.from("avaliacoes").delete().eq("id", id);
    if (error) { console.error(error); return toast("Não foi possível excluir."); }
    avaliacoes = avaliacoes.filter((x) => x.id !== id);
    renderizarAvaliacoes();
    toast("Avaliação excluída.");
  }
});
