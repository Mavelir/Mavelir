/* =========================================================
   MAVÉLIR — Conexão com o Supabase
   Cole aqui os dados do seu projeto (Supabase > Project Settings > API):
   - SUPABASE_URL:      o "Project URL"
   - SUPABASE_ANON_KEY: a chave "anon" / "publishable" (é pública, pode ficar aqui)

   NUNCA coloque aqui a chave "service_role" / "secret".

   Enquanto estiver vazio, o site funciona só como vitrine
   (sem contas e com pedido pelo WhatsApp).
   ========================================================= */
window.SUPABASE_URL = "https://oyuxgbweheopnljmecaw.supabase.co";
window.SUPABASE_ANON_KEY = "sb_publishable_sBcI2I30GEceXLFozDJm7Q_smNhz2m5";

/* Mercado Pago — "Public Key" (Suas integrações > sua aplicação > Credenciais).
   Ela é pública e pode ficar aqui. Para testes use a que começa com TEST-.
   O "Access Token" é SECRETO: ele vai só no Supabase (segredo MP_ACCESS_TOKEN). */
window.MP_PUBLIC_KEY = "APP_USR-70fc25ab-c2ac-417b-9ae0-39d3916e0ac3"; // PRODUÇÃO (pagamentos reais). Teste: TEST-badd2a70-a09b-4123-9a57-432e228bce89
