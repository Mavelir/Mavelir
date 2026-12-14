/* =========================================================
   MAVÉLIR — Configurações da loja e catálogo de produtos
   Edite este arquivo para trocar o WhatsApp e as configurações.
   Os PRODUTOS agora são cadastrados no painel admin (Produtos);
   a lista abaixo só é usada se o banco de dados não responder.
   ========================================================= */

const CONFIG = {
  // Número do WhatsApp com DDI + DDD, só números. Ex.: 5511987654321
  whatsapp: "5500000000000",
  instagram: "https://instagram.com/",
  email: "contato@mavelir.com.br",
  freteGratisAcima: 299,
  parcelasSemJuros: 3,   // em quantas vezes sem juros (use 1 para não mostrar)
  parcelaMinima: 50,     // valor mínimo de cada parcela, em reais
};

/*
  Como cadastrar um produto:
  - id:         número único
  - nome:       nome do produto
  - preco:      preço atual (use ponto: 189.90)
  - precoAntigo: (opcional) preço antes da promoção
  - grupo:      "roupas" ou "acessorios"
  - categoria:  roupas → "vestidos", "blusas", "calcas-saias", "conjuntos"
                acessórios → "bolsas", "bijuterias", "complementos"
  - tamanhos:   lista de tamanhos disponíveis
  - imagem:     caminho da foto, ex.: "img/vestido-lirio.jpg"
                (deixe "" para usar a imagem provisória)
  - tom:        cor da imagem provisória
  - novo:       true para aparecer como "Novo"
  - descricao:  texto que aparece ao abrir o produto
*/
const PRODUTOS = [
  {
    id: 1, nome: "Vestido Midi Lírio", preco: 289.9,
    grupo: "roupas", categoria: "vestidos",
    tamanhos: ["PP", "P", "M", "G", "GG"],
    imagem: "", tom: "#c9a99a", novo: true,
    descricao: "Vestido midi em viscose fluida, com decote V e amarração na cintura. Leve e elegante para o dia a dia ou ocasiões especiais.",
  },
  {
    id: 2, nome: "Vestido Longo Aurora", preco: 349.9,
    grupo: "roupas", categoria: "vestidos",
    tamanhos: ["P", "M", "G"],
    imagem: "", tom: "#b98f86", novo: true,
    descricao: "Vestido longo com alças finas e fenda lateral. Tecido acetinado com caimento impecável.",
  },
  {
    id: 3, nome: "Blusa de Seda Camélia", preco: 159.9,
    grupo: "roupas", categoria: "blusas",
    tamanhos: ["PP", "P", "M", "G"],
    imagem: "", tom: "#d8c2b0",
    descricao: "Blusa com toque de seda e mangas bufantes. Combina com alfaiataria e jeans.",
  },
  {
    id: 4, nome: "Camisa de Linho Areia", preco: 179.9, precoAntigo: 219.9,
    grupo: "roupas", categoria: "blusas",
    tamanhos: ["P", "M", "G", "GG"],
    imagem: "", tom: "#cdbba4",
    descricao: "Camisa oversized em linho natural, fresca e versátil. Perfeita para dias quentes.",
  },
  {
    id: 5, nome: "Calça Pantalona Verona", preco: 219.9,
    grupo: "roupas", categoria: "calcas-saias",
    tamanhos: ["36", "38", "40", "42", "44"],
    imagem: "", tom: "#a8968a",
    descricao: "Pantalona de cintura alta em alfaiataria leve. Alonga a silhueta com muito conforto.",
  },
  {
    id: 6, nome: "Saia Midi Plissada Rosé", preco: 189.9,
    grupo: "roupas", categoria: "calcas-saias",
    tamanhos: ["P", "M", "G"],
    imagem: "", tom: "#cfa3a3", novo: true,
    descricao: "Saia plissada com movimento delicado e cós elástico. Feminina e atemporal.",
  },
  {
    id: 7, nome: "Conjunto Alfaiataria Noir", preco: 399.9, precoAntigo: 469.9,
    grupo: "roupas", categoria: "conjuntos",
    tamanhos: ["P", "M", "G"],
    imagem: "", tom: "#6f6460",
    descricao: "Blazer e calça reta em alfaiataria preta. Sofisticação para o trabalho e para a noite.",
  },
  {
    id: 8, nome: "Body Canelado Essencial", preco: 99.9,
    grupo: "roupas", categoria: "blusas",
    tamanhos: ["P", "M", "G"],
    imagem: "", tom: "#e0cfc0",
    descricao: "Body canelado de manga longa, básico indispensável para compor looks.",
  },
  {
    id: 9, nome: "Bolsa Tiracolo Siena", preco: 259.9,
    grupo: "acessorios", categoria: "bolsas",
    tamanhos: ["Único"],
    imagem: "", tom: "#a97c5f", novo: true,
    descricao: "Bolsa estruturada com alça regulável e fecho dourado. Cabe o essencial com estilo.",
  },
  {
    id: 10, nome: "Brinco Argola Dourada", preco: 79.9,
    grupo: "acessorios", categoria: "bijuterias",
    tamanhos: ["Único"],
    imagem: "", tom: "#c8a96e",
    descricao: "Argolas médias banhadas a ouro 18k. Leves e confortáveis para usar o dia todo.",
  },
  {
    id: 11, nome: "Colar de Pérolas Delicado", preco: 119.9,
    grupo: "acessorios", categoria: "bijuterias",
    tamanhos: ["Único"],
    imagem: "", tom: "#ddd0c2",
    descricao: "Colar com pérolas sintéticas e fecho dourado. O toque clássico que eleva qualquer look.",
  },
  {
    id: 12, nome: "Lenço de Seda Estampado", preco: 89.9, precoAntigo: 109.9,
    grupo: "acessorios", categoria: "complementos",
    tamanhos: ["Único"],
    imagem: "", tom: "#c79a8c",
    descricao: "Lenço em toque de seda com estampa exclusiva. Use no pescoço, no cabelo ou na bolsa.",
  },
  {
    id: 13, nome: "Óculos de Sol Riviera", preco: 149.9,
    grupo: "acessorios", categoria: "complementos",
    tamanhos: ["Único"],
    imagem: "", tom: "#8d776b",
    descricao: "Óculos com armação gatinho e proteção UV400. Charme retrô para dias de sol.",
  },
  {
    id: 14, nome: "Cinto de Couro Fivela Dourada", preco: 109.9,
    grupo: "acessorios", categoria: "complementos",
    tamanhos: ["P", "M", "G"],
    imagem: "", tom: "#7d5a45",
    descricao: "Cinto em couro legítimo com fivela dourada minimalista.",
  },

  // ⚠️ PRODUTO DE TESTE — serve só para testar o pagamento de verdade (R$ 1,00).
  // Apague este bloco antes de lançar a loja (e desative o id 99 no painel admin).
  {
    id: 99, nome: "Peça teste (R$ 1)", preco: 1,
    grupo: "acessorios", categoria: "complementos",
    tamanhos: ["Único"],
    imagem: "", tom: "#d7b99f", novo: true,
    descricao: "Produto apenas para testar o pagamento online. Não é enviado.",
  },
];
