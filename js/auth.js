/**
 * auth.js — Controle de autenticação e permissões
 *
 * Perfis:
 *   "admin"   → acesso total
 *   "usuario" → somente visualização das abas Escala Semanal e Mensal
 */

let perfilAtual = null; // "admin" | "usuario"

// =====================================================================
// INICIALIZAÇÃO — deve ser chamada antes de qualquer coisa no app.js
// =====================================================================
async function inicializarAuth() {
  const { data: { session } } = await supabaseClient.auth.getSession();

  if (!session) {
    window.location.replace("login.html");
    return false;
  }

  // Busca o perfil do usuário logado
  const { data: perfil, error } = await supabaseClient
    .from("perfis_usuario")
    .select("perfil, nome_exibicao")
    .eq("user_id", session.user.id)
    .maybeSingle();

  if (error || !perfil) {
    // Usuário autenticado mas sem perfil cadastrado — nega acesso
    await supabaseClient.auth.signOut();
    window.location.replace("login.html");
    return false;
  }

  perfilAtual = perfil.perfil;

  // Revela o body apenas após confirmar sessão válida
  document.body.style.visibility = "visible";

  renderizarTopbarAuth(session.user.email, perfil.nome_exibicao, perfil.perfil);
  aplicarPermissoes(perfil.perfil);

  // Redireciona para login se a sessão expirar
  supabaseClient.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") window.location.replace("login.html");
  });

  return true;
}

// =====================================================================
// TOPBAR — injeta nome, badge de perfil e botão de logout
// =====================================================================
function renderizarTopbarAuth(email, nomeExibicao, perfil) {
  const topbar = document.querySelector(".topbar");
  if (!topbar) return;

  const badgeClasse = perfil === "admin" ? "badge-admin" : "badge-usuario";
  const badgeLabel  = perfil === "admin" ? "Admin" : "Usuário";
  const nome = nomeExibicao || email;

  const authEl = document.createElement("div");
  authEl.className = "topbar-auth no-print";
  authEl.innerHTML = `
    <span class="auth-usuario">
      <span class="auth-nome">${nome}</span>
      <span class="auth-badge ${badgeClasse}">${badgeLabel}</span>
    </span>
    <button id="btn-logout" class="btn btn-logout">Sair</button>
  `;
  topbar.appendChild(authEl);

  document.getElementById("btn-logout").addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.replace("login.html");
  });
}

// =====================================================================
// PERMISSÕES — oculta/desabilita elementos conforme o perfil
// =====================================================================
function aplicarPermissoes(perfil) {
  if (perfil === "admin") return; // admin vê tudo

  // ── Abas: esconde Colaboradores, Empresas, Usuários e Férias ────────
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    if (["colaboradores", "empresas", "usuarios", "ferias"].includes(btn.dataset.tab)) {
      btn.style.display = "none";
    }
  });

  // ── Seções: esconde o conteúdo das abas restritas ───────────────────
  const tabsRestritas = ["tab-colaboradores", "tab-empresas", "tab-usuarios", "tab-ferias"];
  tabsRestritas.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  });

  // ── Escala Semanal: remove botões de edição ─────────────────────────
  const botoesEdicao = [
    "btn-gerar-escala",
    "btn-copiar-anterior",
    "btn-limpar-semana",
  ];
  botoesEdicao.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  });

  // ── Bloqueia abertura do modal de turno ao clicar nas células ───────
  window._usuarioSomenteLeitura = true;
}

// =====================================================================
// HELPER — verifica permissão em tempo de execução (uso no app.js)
// =====================================================================
function isAdmin() {
  return perfilAtual === "admin";
}
