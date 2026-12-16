// Substitua pelos dados do seu projeto no painel do Supabase (Settings > API)
const SUPABASE_URL = "https://tfdgjtzokgrcsdyjnbvy.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_5-MblfVgN32pxoUPpmuqEg_cqi8CBrg";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
