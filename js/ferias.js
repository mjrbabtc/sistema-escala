/**
 * ferias.js — Gestão de férias dos colaboradores
 *
 * - Registra períodos de férias na tabela `ferias`
 * - Expõe feriasPorColaborador (Map) para uso na grade semanal e mensal
 * - Dias de férias aparecem na escala com célula própria (cor roxa)
 */

// Map: colaborador_id → array de { data_inicio, data_fim, id }
let feriasPorColaborador = new Map();

// =====================================================================
// INICIALIZAÇÃO
// =====================================================================
async function inicializarFerias() {
  document.getElementById("ferias-empresa").innerHTML =
    empresas.map((e) => `<option value="${e.id}">${e.nome}</option>`).join("");

  document.getElementById("ferias-empresa").addEventListener("change", atualizarSelectColabFerias);
  document.getElementById("form-ferias").addEventListener("submit", registrarFerias);

  atualizarSelectColabFerias();
  await carregarTodasFerias();
  await renderizarListaFerias();
}

// =====================================================================
// SELECT DE COLABORADOR FILTRADO POR EMPRESA
// =====================================================================
function atualizarSelectColabFerias() {
  const empresaId = document.getElementById("ferias-empresa").value;
  const colabs = colaboradores.filter((c) => c.empresa_id === empresaId);
  const sel = document.getElementById("ferias-colaborador");
  sel.innerHTML = colabs.length
    ? colabs.map((c) => `<option value="${c.id}">${c.nome}</option>`).join("")
    : `<option value="">— Nenhum colaborador —</option>`;
}

// =====================================================================
// CARREGAR TODAS AS FÉRIAS (para uso na grade)
// =====================================================================
async function carregarTodasFerias() {
  const { data, error } = await supabaseClient
    .from("ferias")
    .select("id, colaborador_id, data_inicio, data_fim");

  if (error) return console.error("Erro ao carregar férias:", error.message);

  feriasPorColaborador = new Map();
  (data || []).forEach((f) => {
    if (!feriasPorColaborador.has(f.colaborador_id)) {
      feriasPorColaborador.set(f.colaborador_id, []);
    }
    feriasPorColaborador.get(f.colaborador_id).push(f);
  });
}

// =====================================================================
// VERIFICAR SE UMA DATA É FÉRIAS DE UM COLABORADOR
// =====================================================================
function eFeriasNoDia(colaboradorId, isoDate) {
  const lista = feriasPorColaborador.get(colaboradorId) || [];
  return lista.some((f) => isoDate >= f.data_inicio && isoDate <= f.data_fim);
}

function registroFeriasNoDia(colaboradorId, isoDate) {
  const lista = feriasPorColaborador.get(colaboradorId) || [];
  return lista.find((f) => isoDate >= f.data_inicio && isoDate <= f.data_fim) || null;
}

// =====================================================================
// REGISTRAR FÉRIAS
// =====================================================================
async function registrarFerias(e) {
  e.preventDefault();
  const colaboradorId = document.getElementById("ferias-colaborador").value;
  const dataInicio    = document.getElementById("ferias-inicio").value;
  const dataFim       = document.getElementById("ferias-fim").value;
  const observacao    = document.getElementById("ferias-obs").value.trim();

  if (!colaboradorId) return alert("Selecione um colaborador.");
  if (dataFim < dataInicio) return alert("A data de fim não pode ser anterior à data de início.");

  const { error } = await supabaseClient.from("ferias").insert([{
    colaborador_id: colaboradorId,
    data_inicio: dataInicio,
    data_fim: dataFim,
    observacao: observacao || null,
  }]);

  if (error) return alert("Erro ao registrar férias: " + error.message);

  document.getElementById("form-ferias").reset();
  atualizarSelectColabFerias();
  await carregarTodasFerias();
  await renderizarListaFerias();
  // Atualiza a grade semanal se estiver visível
  await carregarEscala();
}

// =====================================================================
// LISTAR FÉRIAS
// =====================================================================
async function renderizarListaFerias() {
  const { data, error } = await supabaseClient
    .from("ferias")
    .select("*, colaboradores(nome, empresa_id, empresas(nome))")
    .order("data_inicio", { ascending: false });

  if (error) return console.error(error.message);

  const tbody = document.getElementById("lista-ferias");
  tbody.innerHTML = "";

  if (!data || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="color:var(--text-muted)">Nenhuma férias registrada.</td></tr>`;
    return;
  }

  data.forEach((f) => {
    const inicio = formatarDataBR(f.data_inicio);
    const fim    = formatarDataBR(f.data_fim);
    const dias   = calcularDiasCorridos(f.data_inicio, f.data_fim);
    const nomeColab  = f.colaboradores?.nome || "—";
    const nomeEmp    = f.colaboradores?.empresas?.nome || "—";

    tbody.innerHTML += `
      <tr>
        <td><strong>${nomeColab}</strong></td>
        <td>${nomeEmp}</td>
        <td>${inicio}</td>
        <td>${fim}</td>
        <td>${dias} dias</td>
        <td class="acoes-cell">
          <button class="btn btn-danger btn-sm" onclick="excluirFerias('${f.id}')">Excluir</button>
        </td>
      </tr>
    `;
  });
}

// =====================================================================
// EXCLUIR FÉRIAS
// =====================================================================
async function excluirFerias(id) {
  if (!confirm("Excluir este registro de férias?")) return;
  const { error } = await supabaseClient.from("ferias").delete().eq("id", id);
  if (error) return alert("Erro ao excluir: " + error.message);
  await carregarTodasFerias();
  await renderizarListaFerias();
  await carregarEscala();
}

// =====================================================================
// HELPERS
// =====================================================================
function formatarDataBR(iso) {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

function calcularDiasCorridos(inicio, fim) {
  const d1 = new Date(inicio + "T00:00:00");
  const d2 = new Date(fim + "T00:00:00");
  return Math.round((d2 - d1) / 86400000) + 1;
}
