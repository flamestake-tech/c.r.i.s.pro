/* Configuração da hospedagem própria.
   Vazio = usa o banco do ambiente onde o app está publicado (ou o modo local do navegador).
   Preenchido = usa o seu projeto Supabase (banco PostgreSQL, login Google, arquivos privados e tempo real).
   A chave "anon" é pública por natureza; a segurança vem das políticas RLS de server/supabase/schema.sql. */
window.OP_CONFIG = {
  supabaseUrl: '',      // ex.: 'https://abcdefgh.supabase.co'
  supabaseAnonKey: '',  // Project Settings → API → anon public
  // supabaseJs: 'vendor/supabase.js', // opcional: servir a biblioteca localmente em vez da CDN (arquivo ESM)
};
