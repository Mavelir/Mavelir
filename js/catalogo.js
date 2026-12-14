/* =========================================================
   MAVÉLIR — Catálogo vindo do banco de dados
   Os produtos são cadastrados no painel admin (Produtos).
   Se o banco não responder, o site usa a lista de js/produtos.js.
   ========================================================= */

// Converte uma linha do banco para o formato que o site usa
function produtoDoBanco(r) {
  const imagens = Array.isArray(r.imagens) ? r.imagens.filter(Boolean) : [];
  return {
    id: r.id,
    nome: r.nome,
    preco: Number(r.preco),
    precoAntigo: r.preco_antigo ? Number(r.preco_antigo) : undefined,
    grupo: r.grupo,
    categoria: r.categoria,
    tamanhos: r.tamanhos && r.tamanhos.length ? r.tamanhos : ["Único"],
    estoque: r.estoque || {},
    cores: Array.isArray(r.cores) ? r.cores : [],
    imagem: imagens[0] || "",
    imagens,
    tom: r.tom || "#d7b99f",
    novo: !!r.novo,
    descricao: r.descricao || "",
    medidas: r.medidas || "",
    roupaIlustrativa: r.roupa_ilustrativa || null,
  };
}

// Quantas peças tem de um tamanho (Infinity se o estoque não é controlado)
function qtdEstoque(p, tamanho) {
  if (!p.estoque || !(tamanho in p.estoque)) return Infinity;
  return Number(p.estoque[tamanho]) || 0;
}
const esgotado = (p) => p.tamanhos.every((t) => qtdEstoque(p, t) <= 0);

window.catalogoPronto = (async () => {
  if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) return false;
  try {
    const url = `${SUPABASE_URL}/rest/v1/produtos?select=*&ativo=eq.true&order=ordem.asc,id.desc`;
    const resp = await fetch(url, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    });
    if (!resp.ok) throw new Error(resp.status);
    const linhas = await resp.json();
    if (!Array.isArray(linhas)) throw new Error("resposta inválida");
    PRODUTOS.splice(0, PRODUTOS.length, ...linhas.map(produtoDoBanco));
    return true;
  } catch (erro) {
    console.warn("Catálogo do banco indisponível; usando js/produtos.js", erro);
    return false;
  }
})();
