# Configuração: contas das clientes (Supabase) e pagamento (Mercado Pago)

Siga os passos na ordem. Tudo é feito no painel do Supabase:
https://supabase.com/dashboard/project/oyuxgbweheopnljmecaw

> O endereço do projeto e a chave pública já estão em `js/supabase-config.js`.

---

## Passo 1: Criar o banco de dados

1. No menu da esquerda, abra **SQL Editor**.
2. Clique em **New query**.
3. Abra o arquivo `supabase/schema.sql`, copie **tudo** e cole no editor.
4. Clique em **Run**. Deve aparecer "Success".

Isso cria as tabelas de clientes, pedidos e produtos, já com as regras de segurança (cada cliente só vê os próprios dados).

## Passo 2: Ajustar o login

1. Abra **Authentication → URL Configuration**.
2. Em **Site URL**, coloque o endereço do site. Enquanto testa no computador: `http://localhost:5510`
3. Em **Redirect URLs**, adicione `http://localhost:5510/**` e, quando o site estiver no ar, o endereço oficial (ex.: `https://mavelir.com.br/**`).
4. Em **Authentication → Sign In / Providers → Email**, deixe **Confirm email** ligado (a cliente confirma o e-mail ao se cadastrar).
5. (Opcional) Em **Authentication → Emails**, traduza os e-mails de confirmação e de nova senha para o português.

## Passo 3: Criar a função de pagamento

1. Abra **Edge Functions** e clique em **Deploy a new function → Via Editor**.
2. Dê o nome **`pagamentos`** (exatamente assim).
3. Apague o código de exemplo, cole todo o conteúdo de `supabase/functions/pagamentos/index.ts` e clique em **Deploy**.
4. Depois de publicada, abra a função, vá em **Details/Settings** e **desligue "Verify JWT" / "Enforce JWT verification"**. Isso é necessário para o Mercado Pago conseguir avisar quando um pagamento é aprovado. A função continua segura: ela confere a cliente logada e confirma todo pagamento direto com o Mercado Pago.
5. Abra **Edge Functions → Secrets** e adicione:

| Nome | Valor |
|---|---|
| `MP_ACCESS_TOKEN` | o **Access Token** do Mercado Pago (veja abaixo). **É secreto:** só vai aqui, nunca no site. |
| `FRETE_FIXO` | (opcional) valor do frete para compras abaixo de R$ 299, ex.: `25`. Sem ele, o frete fica "a combinar". |

### Credenciais do Mercado Pago

1. Entre em https://www.mercadopago.com.br/developers/panel/app com a sua conta do Mercado Pago e clique em **Criar aplicação**.
2. Nome: `MAVÉLIR`. Tipo de pagamento: **Pagamentos online**. Produto: **Checkout Transparente** (CheckoutAPI).
3. Abra a aplicação. Em **Credenciais de teste** ficam a **Public Key** e o **Access Token** (começam com `TEST-`). Em **Credenciais de produção** ficam os de verdade.
4. A **Public Key** vai em `js/supabase-config.js` (`window.MP_PUBLIC_KEY`). Ela é pública.
5. O **Access Token** vai no segredo `MP_ACCESS_TOKEN` (tabela acima). Use primeiro os de teste e, quando tudo funcionar, troque os dois pelos de produção.

## Passo 4: Dar acesso ao painel para você

1. Crie a sua conta pelo próprio site (ícone de pessoa no topo → Criar conta) e confirme o e-mail.
2. Volte ao **SQL Editor**, troque o e-mail abaixo pelo seu e rode:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'seu-email@exemplo.com';
```

3. Abra `admin.html` (ex.: `http://localhost:5510/admin.html`) e entre com a mesma conta.

## Passo 5: Testar

- **Cadastro e login:** crie uma conta de teste, preencha "Meus dados" e veja se ela aparece no painel em **Clientes**.
- **Pedido pelo WhatsApp:** logada, finalize pelo WhatsApp. O pedido aparece em "Meus pedidos" e no painel.
- **Pagamento online (teste):** com as credenciais de teste, use os cartões de teste do Mercado Pago (https://www.mercadopago.com.br/developers/pt/docs/checkout-api/integration-test/test-cards). No nome do titular, `APRO` aprova e `OTHE` recusa. Nada é cobrado de verdade.
- **Pagamento online (real):** com as credenciais de produção, compre o produto de teste de R$ 1,00 (id 99) com Pix.

## Como funciona

- Os preços cobrados vêm do banco (tabela `produtos`), nunca do navegador. Assim ninguém consegue alterar o valor. **Sempre que mudar preços em `js/produtos.js`, clique em "Sincronizar produtos" no painel.**
- O pagamento acontece **dentro do site**: no Pix aparece o QR Code e o copia-e-cola na própria página, e a página confirma sozinha quando o Pix cai. No cartão, a cliente digita os dados em campos seguros do Mercado Pago (o site nunca vê o número do cartão), escolhe até 3x e recebe a resposta na hora. O pedido só vira **Pago** depois que o site confirma com o Mercado Pago.
- No painel você muda o status (Pago → Enviado → Entregue), vê o histórico de cada cliente, filtra (quem aceita promoções, quem não compra há 60 dias, aniversariantes do mês, melhores clientes) e baixa a lista em planilha.

## E-mails com a cara da MAVÉLIR

Os modelos prontos ficam em `supabase/emails/` (o assunto está na primeira linha de cada arquivo):

| Arquivo | Onde colar no Supabase (Authentication > Emails) |
|---|---|
| `confirmar-cadastro.html` | Confirm sign up |
| `nova-senha.html` | Reset password |
| `link-acesso.html` | Magic link or OTP |
| `trocar-email.html` | Change email address |

O Supabase só deixa trocar os modelos depois de configurar um **SMTP próprio** (Authentication > Emails > SMTP Settings), um serviço de envio de e-mails como Brevo ou Resend. Com ele, o remetente aparece como "MAVÉLIR" em vez de "Supabase Auth". O envio padrão do Supabase também é limitado a poucos e-mails por hora, então o SMTP próprio é obrigatório antes de lançar.

## Antes de colocar no ar

- [ ] Configurar o SMTP próprio e colar os modelos de e-mail (seção acima).
- [ ] Apagar o produto de teste (id 99) de `js/produtos.js` e desativá-lo no painel.

- [ ] Publicar o site numa hospedagem (ex.: Netlify, Vercel ou GitHub Pages) e atualizar as URLs do Passo 2.
- [ ] Trocar as credenciais de teste do Mercado Pago pelas de produção.
- [ ] Ter uma **Política de Privacidade** no site (exigência da LGPD, pois o site guarda dados pessoais).
- [ ] Revisar textos de trocas, prazos e a tabela de medidas.
