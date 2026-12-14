/* =========================================================
   MAVÉLIR — Painel: perfil da loja (abre ao clicar na logo)
   (usa sb, $, toast e irPara do admin.js)
   ========================================================= */
let perfilCarregado = false;
let etiquetasMontadas = false;

const ETIQUETAS_LOJA = [
  { frente: "img/etiqueta-frente-1.webp", verso: "img/etiqueta-verso.webp", subirVerso: 0.4 },
  { frente: "img/etiqueta-frente-2.png", verso: "img/etiqueta-verso.webp", subirVerso: 0.4 },
];

async function abrirPerfil() {
  irPara("perfil");
  if (!etiquetasMontadas && window.Etiquetas) {
    etiquetasMontadas = true;
    Etiquetas.montar($("#etiquetasLoja"), ETIQUETAS_LOJA).catch((e) => console.error(e));
  }
  if (perfilCarregado) return;
  const { data, error } = await sb.from("loja_perfil").select("*").eq("id", 1).maybeSingle();
  if (error) { console.error(error); return toast("Não foi possível carregar o perfil."); }
  perfilCarregado = true;
  const f = $("#formPerfil");
  Object.entries(data || {}).forEach(([k, v]) => { if (f.elements[k]) f.elements[k].value = v ?? ""; });
  if (data && data.atualizado_em) $("#perfilSalvo").textContent = "Atualizado em " + new Date(data.atualizado_em).toLocaleString("pt-BR");
}

document.querySelector(".lateral-logo-botao").addEventListener("click", abrirPerfil);

// Máscaras simples
const soNumeros = (v) => v.replace(/\D/g, "");
$("#formPerfil").cnpj.addEventListener("input", (e) => {
  const n = soNumeros(e.target.value).slice(0, 14);
  e.target.value = n.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
});
$("#formPerfil").cep.addEventListener("input", (e) => {
  const n = soNumeros(e.target.value).slice(0, 8);
  e.target.value = n.length > 5 ? n.slice(0, 5) + "-" + n.slice(5) : n;
});
$("#formPerfil").uf.addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); });

$("#formPerfil").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const dados = { id: 1, atualizado_em: new Date().toISOString() };
  ["nome_fantasia", "razao_social", "cnpj", "inscricao_estadual", "responsavel", "email", "telefone", "whatsapp",
    "instagram", "site", "cep", "endereco", "numero", "complemento", "bairro", "cidade", "uf", "horario", "sobre"]
    .forEach((k) => { dados[k] = f.elements[k].value.trim() || null; });
  if (dados.uf && !/^[A-Z]{2}$/.test(dados.uf)) return toast("UF precisa ter 2 letras, ex.: SP.");
  const botao = f.querySelector('button[type="submit"]');
  botao.disabled = true;
  const { error } = await sb.from("loja_perfil").upsert(dados, { onConflict: "id" });
  botao.disabled = false;
  if (error) { console.error(error); return toast("Não foi possível salvar: " + error.message); }
  $("#perfilSalvo").textContent = "Atualizado em " + new Date().toLocaleString("pt-BR");
  toast("Perfil da loja salvo.");
});
