# MAVÉLIR — Loja de moda feminina

Site da loja MAVÉLIR (roupas e acessórios femininos), feito com HTML, CSS e JavaScript.
Não precisa instalar nada.

## Estrutura

```
MAVÉLIR/
├── index.html        → estrutura da página (textos, seções)
├── css/style.css     → visual (cores, fontes, layout)
├── js/produtos.js    → configurações (WhatsApp, Instagram) e lista de produtos
├── js/app.js         → funcionamento (vitrine, filtros, sacola, pedido)
└── img/              → coloque aqui as fotos dos produtos
```

## Como abrir o site

- Dê dois cliques no `index.html`, **ou**
- No VS Code, instale a extensão **Live Server**, clique com o botão direito no `index.html` e escolha **Open with Live Server**. Assim a página se atualiza sozinha a cada alteração.

## Edições mais comuns

**1. Número do WhatsApp:** em `js/produtos.js`, troque `whatsapp: "5500000000000"` pelo seu número com DDI e DDD, só números (ex.: `5511987654321`).

**2. Adicionar fotos:** salve a foto na pasta `img/` (ex.: `img/vestido-lirio.jpg`) e, no produto correspondente em `js/produtos.js`, preencha:
```js
imagem: "img/vestido-lirio.jpg",
```
Fotos na proporção 3:4 (em pé) ficam melhores.

**3. Adicionar um produto:** copie um bloco `{ ... },` em `js/produtos.js`, cole no final da lista e mude o `id` (precisa ser único), o nome, o preço etc.

**4. Promoção:** adicione `precoAntigo: 249.9,` ao produto. Ele ganha o selo "Promo" e o preço antigo riscado.

**5. Cores da marca:** o site usa a paleta oficial "Marsala & Elegance". As cores ficam no topo de `css/style.css` (`--marsala`, `--vinho`, `--terracota`, `--rose`, `--areia`, `--noturno`).

**6. Parcelamento:** em `js/produtos.js`, `parcelasSemJuros` (quantas vezes) e `parcelaMinima` (valor mínimo de cada parcela).

**7. Banner principal:** em `index.html`, na seção "Banner principal", troque "AURORA" pelo nome da coleção. Para a foto, use uma imagem **recortada com fundo transparente** (PNG), salve como `img/banner.png` e siga o comentário que está lá. A foto fica na frente das letras gigantes, como na loja antiga.

**8. Fotos das categorias:** nos círculos de "Compre por categoria", troque `style="--tom:..."` por `style="--foto:url('img/cat-vestidos.jpg') center / cover"`.

## Arquivos da logo (pasta `img/`)

- `nome.png`: nome MAVÉLIR (usado no cabeçalho)
- `logo.png`: monograma + nome
- `monograma.png`: só o "M" (ícone da aba do navegador)
- versões `-claro`: em tom creme, para fundos escuros

## Como funcionam os pedidos

A cliente escolhe as peças e os tamanhos e, ao clicar em **Finalizar pelo WhatsApp**, abre uma conversa com o seu número já com o pedido escrito (itens, tamanhos e total). O pagamento e o frete são combinados pela conversa.
