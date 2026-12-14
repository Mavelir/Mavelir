-- =========================================================
-- MAVÉLIR — Atualização 4: respostas do Vélir Chat editáveis no admin
-- Rode uma vez no SQL Editor. Pode rodar de novo sem problema:
-- as respostas que já existem não são substituídas.
-- =========================================================

create table if not exists public.chat_respostas (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  rotulo text not null check (char_length(rotulo) between 1 and 60),   -- texto do botão (a pergunta)
  texto text not null default '',                                      -- a resposta da Vélir
  opcoes text[] not null default '{}',                                 -- botões que aparecem depois
  palavras text[] not null default '{}',                               -- palavras que a cliente pode digitar
  botao text not null default 'nenhum' check (botao in ('nenhum', 'whatsapp', 'entrar', 'conta')),
  no_menu boolean not null default false,                              -- aparece no menu inicial
  ordem integer not null default 100,
  ativo boolean not null default true,
  atualizado_em timestamptz not null default now()
);

alter table public.chat_respostas enable row level security;

drop policy if exists "ver respostas do chat" on public.chat_respostas;
create policy "ver respostas do chat" on public.chat_respostas
  for select using (ativo or public.eh_admin());

drop policy if exists "admin gerencia respostas do chat" on public.chat_respostas;
create policy "admin gerencia respostas do chat" on public.chat_respostas
  for all using (public.eh_admin()) with check (public.eh_admin());

grant select on public.chat_respostas to anon, authenticated;
grant insert, update, delete on public.chat_respostas to authenticated;

-- Textos podem usar: {frete} {parcelas} {parcela_minima}
-- (a Vélir troca pelos valores de js/produtos.js)
insert into public.chat_respostas (id, rotulo, texto, opcoes, palavras, botao, no_menu, ordem) values
('inicio', 'Voltar ao início',
 $t$Oi! Eu sou a **Vélir**, a assistente da MAVÉLIR ✦
Como posso te ajudar? Escolha um assunto ou escreva sua dúvida.$t$,
 '{}', '{}', 'nenhum', false, 0),

('pedido', '📦 Minha encomenda',
 $t$Sobre a sua encomenda, o que você precisa saber?$t$,
 array['meus-pedidos','prazo-envio','rastreio','pix-venceu','alterar-pedido'],
 array['encomenda','pedido','compra'], 'nenhum', true, 10),

('meus-pedidos', 'Onde está meu pedido?',
 $t$(Resposta automática: mostra os pedidos da cliente logada.)$t$,
 array['rastreio','alterar-pedido','inicio'],
 array['onde esta','meu pedido','meus pedidos','status','situacao','chegou','nao chegou','acompanhar'], 'conta', false, 11),

('prazo-envio', 'Prazo de envio',
 $t$Enviamos seu pedido em até **2 dias úteis** depois que o pagamento é aprovado.
Assim que ele sai, você recebe o código de rastreio em Minha conta → Pedidos. O tempo de entrega depois do envio depende da sua região.$t$,
 array['rastreio','meus-pedidos','inicio'],
 array['prazo','demora','quando chega','quanto tempo','dias uteis','quando envia'], 'nenhum', false, 12),

('rastreio', 'Código de rastreio',
 $t$O código de rastreio aparece quando o pedido é enviado:
- Abra **Minha conta** (ícone de pessoa no topo)
- Toque no pedido
- Copie o código ou toque em **Rastrear**
Se o pedido ainda está "Preparando", o código aparece assim que ele sair.$t$,
 array['meus-pedidos','prazo-envio','inicio'],
 array['rastreio','rastrear','codigo','correios','transportadora'], 'conta', false, 13),

('pix-venceu', 'Meu pedido foi cancelado',
 $t$O código Pix vale por **30 minutos**. Se ele vence sem pagamento, o pedido é cancelado sozinho e **nada é cobrado**.
É só voltar à sacola e finalizar a compra de novo para gerar um novo código.$t$,
 array['pix','meus-pedidos','inicio'],
 array['cancelado','cancelou','venceu','expirou','expirado'], 'nenhum', false, 14),

('alterar-pedido', 'Alterar ou cancelar pedido',
 $t$Para mudar o endereço, trocar uma peça ou cancelar um pedido, fale com a loja pelo WhatsApp o quanto antes, de preferência antes do envio. Tenha em mãos o **código do pedido** (ex.: MAV-1234).$t$,
 array['devolucao','inicio'],
 array['alterar','mudar','cancelar','cancelar pedido','cancelar meu pedido','cancelar a compra','endereco errado','trocar endereco'], 'whatsapp', false, 15),

('pagamento', '💳 Pagamento',
 $t$Sobre pagamento, qual é a sua dúvida?$t$,
 array['formas','parcelamento','pix','recusado','seguro','cupom'],
 array['pagamento','pagar','paguei'], 'nenhum', true, 20),

('formas', 'Formas de pagamento',
 $t$Você paga aqui mesmo no site, de forma segura pelo Mercado Pago:
- **Pix**: aprovação na hora
- **Cartão de crédito**: em até {parcelas}x sem juros
No momento não aceitamos boleto.$t$,
 array['pix','parcelamento','inicio'],
 array['formas','forma de pagamento','aceita','boleto','debito','cartao'], 'nenhum', false, 21),

('parcelamento', 'Parcelamento',
 $t$Parcelamos em até **{parcelas}x sem juros** no cartão de crédito, com parcela mínima de {parcela_minima}.
O número de parcelas aparece na hora de pagar, conforme o valor da compra.$t$,
 array['formas','recusado','inicio'],
 array['parcela','parcelar','parcelamento','vezes','juros','3x'], 'nenhum', false, 22),

('pix', 'Como pagar com Pix',
 $t$É bem simples:
- Na finalização, escolha **Pix** e toque em gerar o código
- Abra o app do seu banco e escaneie o QR Code, ou use o **Pix copia e cola**
- Pronto! A confirmação chega aqui na hora
O código vale por 30 minutos.$t$,
 array['pix-venceu','seguro','inicio'],
 array['pix','qr code','copia e cola'], 'nenhum', false, 23),

('recusado', 'Pagamento recusado',
 $t$Se o cartão foi recusado, nada foi cobrado. Algumas dicas:
- Confira número, validade, código de segurança e CPF do titular
- Veja se há limite disponível
- Alguns bancos bloqueiam compras online: confirme no app do banco
- Tente outro cartão ou pague com **Pix**
Se continuar, fale com a gente.$t$,
 array['pix','atendente','inicio'],
 array['recusado','recusou','negado','nao aprovado','nao passou','erro no pagamento','nao foi aprovado'], 'nenhum', false, 24),

('seguro', 'É seguro?',
 $t$Sim! O pagamento é processado pelo **Mercado Pago**. Os dados do seu cartão vão direto para eles, criptografados, e **não ficam guardados na loja**.
Nunca pedimos senha ou dados de cartão por WhatsApp ou e-mail.$t$,
 array['formas','inicio'],
 array['seguro','seguranca','confiavel','golpe','confiar'], 'nenhum', false, 25),

('cupom', 'Usar cupom',
 $t$Para usar um cupom:
- Na finalização da compra, digite o código no campo **Cupom de desconto** e toque em Aplicar
- Ou vá em **Minha conta → Cupons** e toque em **Usar agora**
Cada cupom tem suas regras, como valor mínimo e validade.$t$,
 array['formas','inicio'],
 array['cupom','desconto','promocao','codigo promocional'], 'conta', false, 26),

('troca', '↩️ Trocas e devoluções',
 $t$Aqui na MAVÉLIR a **primeira troca é grátis** em até 30 dias. Como posso te ajudar?$t$,
 array['como-trocar','tamanho','devolucao','condicoes','prazo-troca'],
 array['troca','trocar','devolucao'], 'nenhum', true, 30),

('como-trocar', 'Como fazer uma troca',
 $t$Para trocar, é rapidinho:
- Fale com a gente pelo WhatsApp
- Envie o **código do pedido** e diga qual peça quer trocar e por quê
- Nós te passamos as instruções de envio
A **primeira troca é grátis**.$t$,
 array['condicoes','prazo-troca','inicio'],
 array['como trocar','quero trocar','fazer troca','solicitar troca'], 'whatsapp', false, 31),

('tamanho', 'O tamanho não serviu',
 $t$Sem problemas! Você pode trocar por outro tamanho em até **30 dias** após receber, conforme a disponibilidade. A primeira troca é grátis.$t$,
 array['como-trocar','condicoes','inicio'],
 array['tamanho','nao serviu','ficou grande','ficou pequeno','apertado','largo'], 'nenhum', false, 32),

('devolucao', 'Devolução e reembolso',
 $t$Você pode desistir da compra em até **7 dias** após receber o pedido (direito de arrependimento) e receber o valor de volta.
- **Pix**: o valor é devolvido para a mesma conta
- **Cartão**: o estorno aparece na fatura, em geral em 1 ou 2 faturas, conforme o banco
Para pedir, fale com a gente informando o código do pedido.$t$,
 array['condicoes','como-trocar','inicio'],
 array['reembolso','estorno','dinheiro de volta','arrependimento','desistir','devolver'], 'whatsapp', false, 33),

('condicoes', 'Condições da peça',
 $t$Para troca ou devolução, a peça precisa estar:
- Sem sinais de uso e sem lavagem
- Com a etiqueta presa
- Se possível, na embalagem original
Peças com defeito podem ser trocadas sempre: é só falar com a gente.$t$,
 array['como-trocar','devolucao','inicio'],
 array['condicao','condicoes','etiqueta','usada','defeito','lavei'], 'nenhum', false, 34),

('prazo-troca', 'Prazo para troca',
 $t$- **Troca**: até 30 dias após receber o pedido
- **Devolução com reembolso**: até 7 dias após receber
O prazo conta a partir da data de entrega.$t$,
 array['como-trocar','devolucao','inicio'],
 array['prazo para troca','prazo de troca','ate quando','30 dias','7 dias'], 'nenhum', false, 35),

('entrega', '🚚 Entrega e frete',
 $t$- **Frete grátis** em compras a partir de {frete}
- Abaixo disso, o frete é combinado com a loja depois da compra
- Envio em até **2 dias úteis** após o pagamento aprovado$t$,
 array['prazo-envio','rastreio','inicio'],
 array['frete','entrega','envio','enviam','entregam','frete gratis'], 'nenhum', true, 40),

('atendente', '💬 Falar com a loja',
 $t$Claro! Fale com a nossa equipe pelo WhatsApp. Se for sobre um pedido, envie o código dele (ex.: MAV-1234) para agilizar.$t$,
 array['inicio'],
 array['atendente','humano','pessoa','whatsapp','whats','falar com','contato','telefone','ajuda'], 'whatsapp', true, 50)
on conflict (id) do nothing;
