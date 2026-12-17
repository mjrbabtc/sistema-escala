/**
 * usuarios.js — Gerenciamento de usuários do sistema (somente admin)
 *
 * Fluxo:
 *   1. Admin cria o usuário via Supabase Auth (signUp com autoconfirm)
 *   2. O perfil é inserido em perfis_usuario com o UUID gerado
 *   3. A lista exibe todos os perfis com nome, e-mail, perfil e data
 *   4. Admin pode editar nome/perfil/senha ou excluir o usuário
 *
 * IMPORTANTE: para criar/excluir usuários via client-side é necessário
 * que o projeto Supabase tenha "Enable email confirmations" DESATIVADO
 * em Authentication > Settings, ou usar uma Edge Function com service key.
 * Aqui usamos signUp direto — funciona quando confirmação está desativada.
 */

let usuarioEditandoId = null; // perfis_usuario.id do registro em edição

// =====================================================================
// INICIALIZAÇÃO — chamada pelo app.js após auth
// =====================================================================
async function inicializarUsuarios() {
  document.getElementById("form-usuario").addEventListener("submit", criarUsuario);
  document.getElementById("form-editar-usuario").addEventListener("submit", salvarEdicaoUsuario);
  await carregarUsuarios();
}

// =====================================================================
// LISTAR
// =====================================================================
async function carregarUsuarios() {
  const { data, error } = await supabaseClient
    .from("perfis_usuario")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return console.error("Erro ao carregar usuários:", error.message);

  const tbody = document.getElementById("lista-usuarios");
  tbody.innerHTML = "";

  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="color:var(--text-muted)">Nenhum usuário cadastrado.</td></tr>`;
    return;
  }

  data.forEach((u) => {
    const badgeClasse = u.perfil === "admin" ? "badge-admin" : "badge-usuario";
    const badgeLabel  = u.perfil === "admin" ? "Admin" : "Usuário";
    const data_br = new Date(u.created_at).toLocaleDateString("pt-BR");

    tbody.innerHTML += `
      <tr>
        <td><strong>${u.nome_exibicao || "—"}</strong></td>
        <td>${u.email || "—"}</td>
        <td><span class="auth-badge ${badgeClasse}">${badgeLabel}</span></td>
        <td>${data_br}</td>
        <td class="acoes-cell">
          <button class="btn btn-secondary btn-sm" onclick="abrirModalUsuario('${u.id}')">✏️ Editar</button>
          <button class="btn btn-danger btn-sm" onclick="excluirUsuario('${u.id}', '${u.user_id}')">Excluir</button>
        </td>
      </tr>
    `;
  });
}

// =====================================================================
// CRIAR
// =====================================================================
async function criarUsuario(e) {
  e.preventDefault();

  const nome   = document.getElementById("usuario-nome").value.trim();
  const email  = document.getElementById("usuario-email").value.trim();
  const senha  = document.getElementById("usuario-senha").value;
  const perfil = document.getElementById("usuario-perfil").value;

  const feedbackEl = document.getElementById("usuario-feedback");
  feedbackEl.className = "usuario-feedback hidden";
  feedbackEl.textContent = "";

  // Cria o usuário no Supabase Auth
  const { data: authData, error: authError } = await supabaseClient.auth.signUp({
    email,
    password: senha,
  });

  if (authError) {
    mostrarFeedback(feedbackEl, "erro", "Erro ao criar usuário: " + traduzirErroAuth(authError.message));
    return;
  }

  const userId = authData.user?.id;
  if (!userId) {
    mostrarFeedback(feedbackEl, "erro", "Usuário criado mas ID não retornado. Verifique o painel do Supabase.");
    return;
  }

  // Insere o perfil
  const { error: perfilError } = await supabaseClient.from("perfis_usuario").insert([{
    user_id: userId,
    perfil,
    nome_exibicao: nome,
    email,
  }]);

  if (perfilError) {
    mostrarFeedback(feedbackEl, "erro", "Usuário Auth criado, mas erro ao salvar perfil: " + perfilError.message);
    return;
  }

  mostrarFeedback(feedbackEl, "sucesso", `Usuário "${nome}" criado com sucesso!`);
  document.getElementById("form-usuario").reset();
  await carregarUsuarios();
}

// =====================================================================
// EDITAR
// =====================================================================
function abrirModalUsuario(id) {
  // Busca os dados do perfil a partir da lista já carregada no DOM
  supabaseClient
    .from("perfis_usuario")
    .select("*")
    .eq("id", id)
    .single()
    .then(({ data, error }) => {
      if (error || !data) return alert("Erro ao carregar usuário.");
      usuarioEditandoId = data.id;
      document.getElementById("edit-usuario-id").value = data.id;
      document.getElementById("edit-usuario-nome").value = data.nome_exibicao || "";
      document.getElementById("edit-usuario-perfil").value = data.perfil;
      document.getElementById("edit-usuario-senha").value = "";
      document.getElementById("modal-usuario").classList.remove("hidden");
    });
}

function fecharModalUsuario() {
  document.getElementById("modal-usuario").classList.add("hidden");
  usuarioEditandoId = null;
}

async function salvarEdicaoUsuario(e) {
  e.preventDefault();
  const id    = document.getElementById("edit-usuario-id").value;
  const nome  = document.getElementById("edit-usuario-nome").value.trim();
  const perfil = document.getElementById("edit-usuario-perfil").value;
  const senha = document.getElementById("edit-usuario-senha").value;

  // Atualiza o perfil
  const { error: perfilError } = await supabaseClient
    .from("perfis_usuario")
    .update({ nome_exibicao: nome, perfil })
    .eq("id", id);

  if (perfilError) return alert("Erro ao atualizar perfil: " + perfilError.message);

  // Atualiza a senha se preenchida
  if (senha) {
    const { error: senhaError } = await supabaseClient.auth.updateUser({ password: senha });
    if (senhaError) return alert("Perfil salvo, mas erro ao alterar senha: " + senhaError.message);
  }

  fecharModalUsuario();
  await carregarUsuarios();
}

// =====================================================================
// EXCLUIR
// =====================================================================
async function excluirUsuario(perfilId, userId) {
  if (!confirm("Excluir este usuário? Ele perderá o acesso ao sistema.")) return;

  // Remove o perfil (a deleção em auth.users exige service_role key — não disponível no client)
  // Remover o perfil já basta para bloquear o acesso, pois inicializarAuth() nega sem perfil
  const { error } = await supabaseClient
    .from("perfis_usuario")
    .delete()
    .eq("id", perfilId);

  if (error) return alert("Erro ao excluir usuário: " + error.message);
  await carregarUsuarios();
}

// =====================================================================
// HELPERS
// =====================================================================
function mostrarFeedback(el, tipo, msg) {
  el.textContent = msg;
  el.className = `usuario-feedback usuario-feedback-${tipo}`;
}

function traduzirErroAuth(msg) {
  const map = {
    "User already registered": "Este e-mail já está cadastrado.",
    "Password should be at least 6 characters": "A senha deve ter no mínimo 6 caracteres.",
    "Unable to validate email address: invalid format": "Formato de e-mail inválido.",
  };
  return map[msg] || msg;
}
