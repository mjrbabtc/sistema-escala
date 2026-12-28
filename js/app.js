let empresas = [];
let colaboradores = [];
let turnosAtuais = [];
let escalaAtualId = null;
let celulaEditando = null;

document.addEventListener("DOMContentLoaded", async () => {
  const autenticado = await inicializarAuth();
  if (!autenticado) return;

  configurarAbas();
  definirSegundaAtual();
  definirMesAtual();
  configurarEventos();
  await carregarEmpresas();

  // Módulo de usuários disponível apenas para admin
  if (isAdmin()) await inicializarUsuarios();
  if (isAdmin()) await inicializarFerias();
});

// =====================================================================
// ABAS
// =====================================================================
function configurarAbas() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
  });
}

function definirSegundaAtual() {
  const hoje = new Date();
  const diaSemana = hoje.getDay();
  const diff = hoje.getDate() - diaSemana + (diaSemana === 0 ? -6 : 1);
  const segunda = new Date(hoje.setDate(diff));
  document.getElementById("input-semana").value = segunda.toISOString().split("T")[0];
}

function definirMesAtual() {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, "0");
  document.getElementById("input-mes").value = `${ano}-${mes}`;
}

// =====================================================================
// EVENTOS
// =====================================================================
function configurarEventos() {
  document.getElementById("select-empresa").addEventListener("change", carregarEscala);
  document.getElementById("input-semana").addEventListener("change", carregarEscala);

  document.getElementById("form-empresa").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      nome: document.getElementById("emp-nome").value,
      abertura_seg_sab: document.getElementById("emp-abertura-sem").value,
      fechamento_seg_sab: document.getElementById("emp-fechamento-sem").value,
      abertura_dom: document.getElementById("emp-abertura-dom").value,
      fechamento_dom: document.getElementById("emp-fechamento-dom").value,
      meta_semanal_minutos: hhmmParaMinutos(document.getElementById("emp-meta").value),
      desconto_feriado_minutos: hhmmParaMinutos(document.getElementById("emp-desconto-feriado").value),
    };
    const { error } = await supabaseClient.from("empresas").insert([payload]);
    if (error) return alert("Erro ao salvar empresa: " + error.message);
    e.target.reset();
    await carregarEmpresas();
  });

  document.getElementById("form-colaborador").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      empresa_id: document.getElementById("colab-empresa").value,
      nome: document.getElementById("colab-nome").value.toUpperCase(),
      funcao: document.getElementById("colab-funcao").value.toUpperCase(),
      meta_individual_minutos: hhmmParaMinutos(document.getElementById("colab-meta").value),
    };
    const { error } = await supabaseClient.from("colaboradores").insert([payload]);
    if (error) return alert("Erro ao salvar colaborador: " + error.message);
    e.target.reset();
    await carregarColaboradores();
    await carregarEscala();
  });

  document.getElementById("turno-status").addEventListener("change", (e) => {
    const precisaHorario = e.target.value === "TRABALHA" || e.target.value === "DOBRA";
    document.getElementById("campos-horario").style.display = precisaHorario ? "block" : "none";
  });

  document.getElementById("btn-fechar-modal").addEventListener("click", fecharModal);
  document.getElementById("form-turno").addEventListener("submit", salvarTurnoModal);
  document.getElementById("btn-limpar-turno").addEventListener("click", limparTurnoModal);
  document.getElementById("btn-copiar-anterior").addEventListener("click", copiarSemanaAnterior);
  document.getElementById("btn-limpar-semana").addEventListener("click", limparSemana);
  document.getElementById("btn-gerar-escala").addEventListener("click", abrirModalGerar);
  document.getElementById("btn-confirmar-gerar").addEventListener("click", gerarEscalaAutomatica);
  document.getElementById("form-editar-empresa").addEventListener("submit", salvarEdicaoEmpresa);
  document.getElementById("form-editar-colaborador").addEventListener("submit", salvarEdicaoColaborador);
  document.getElementById("btn-carregar-mensal").addEventListener("click", carregarEscalaMensal);
}

// =====================================================================
// EMPRESAS
// =====================================================================
async function carregarEmpresas() {
  const { data, error } = await supabaseClient.from("empresas").select("*").order("nome");
  if (error) return console.error(error);
  empresas = data || [];

  const selectEscala = document.getElementById("select-empresa");
  const selectColab = document.getElementById("colab-empresa");
  const selectMensal = document.getElementById("select-empresa-mensal");
  const tbody = document.getElementById("lista-empresas");

  selectEscala.innerHTML = "";
  selectColab.innerHTML = "";
  selectMensal.innerHTML = "";
  tbody.innerHTML = "";

  empresas.forEach((emp) => {
    const opt = `<option value="${emp.id}">${emp.nome}</option>`;
    selectEscala.innerHTML += opt;
    selectColab.innerHTML += opt;
    selectMensal.innerHTML += opt;
    tbody.innerHTML += `
      <tr>
        <td><strong>${emp.nome}</strong></td>
        <td>${emp.abertura_seg_sab.slice(0,5)} às ${emp.fechamento_seg_sab.slice(0,5)}</td>
        <td>${emp.abertura_dom.slice(0,5)} às ${emp.fechamento_dom.slice(0,5)}</td>
        <td>${minutosParaHHMM(emp.meta_semanal_minutos)}</td>
        <td>${minutosParaHHMM(emp.desconto_feriado_minutos)}</td>
        <td class="acoes-cell">
          <button class="btn btn-secondary btn-sm" onclick="abrirModalEmpresa('${emp.id}')">✏️ Editar</button>
          <button class="btn btn-danger btn-sm" onclick="excluirEmpresa('${emp.id}')">Excluir</button>
        </td>
      </tr>
    `;
  });

  await carregarColaboradores();
  await carregarEscala();

  // Atualiza os selects da aba Férias sempre que empresas/colaboradores recarregam
  if (typeof atualizarSelectColabFerias === "function" && document.getElementById("ferias-empresa")) {
    document.getElementById("ferias-empresa").innerHTML =
      empresas.map((e) => `<option value="${e.id}">${e.nome}</option>`).join("");
    atualizarSelectColabFerias();
  }
}

async function excluirEmpresa(id) {
  if (!confirm("Excluir esta empresa e todos os seus colaboradores/escalas?")) return;
  await supabaseClient.from("empresas").delete().eq("id", id);
  await carregarEmpresas();
}

function abrirModalEmpresa(id) {
  const emp = empresas.find((e) => e.id === id);
  if (!emp) return;
  document.getElementById("edit-emp-id").value = emp.id;
  document.getElementById("edit-emp-nome").value = emp.nome;
  document.getElementById("edit-emp-abertura-sem").value = emp.abertura_seg_sab.slice(0,5);
  document.getElementById("edit-emp-fechamento-sem").value = emp.fechamento_seg_sab.slice(0,5);
  document.getElementById("edit-emp-abertura-dom").value = emp.abertura_dom.slice(0,5);
  document.getElementById("edit-emp-fechamento-dom").value = emp.fechamento_dom.slice(0,5);
  document.getElementById("edit-emp-meta").value = minutosParaHHMM(emp.meta_semanal_minutos);
  document.getElementById("edit-emp-desconto-feriado").value = minutosParaHHMM(emp.desconto_feriado_minutos);
  document.getElementById("modal-empresa").classList.remove("hidden");
}

function fecharModalEmpresa() {
  document.getElementById("modal-empresa").classList.add("hidden");
}

async function salvarEdicaoEmpresa(e) {
  e.preventDefault();
  const id = document.getElementById("edit-emp-id").value;
  const payload = {
    nome: document.getElementById("edit-emp-nome").value,
    abertura_seg_sab: document.getElementById("edit-emp-abertura-sem").value,
    fechamento_seg_sab: document.getElementById("edit-emp-fechamento-sem").value,
    abertura_dom: document.getElementById("edit-emp-abertura-dom").value,
    fechamento_dom: document.getElementById("edit-emp-fechamento-dom").value,
    meta_semanal_minutos: hhmmParaMinutos(document.getElementById("edit-emp-meta").value),
    desconto_feriado_minutos: hhmmParaMinutos(document.getElementById("edit-emp-desconto-feriado").value),
  };
  const { error } = await supabaseClient.from("empresas").update(payload).eq("id", id);
  if (error) return alert("Erro ao atualizar empresa: " + error.message);
  fecharModalEmpresa();
  await carregarEmpresas();
}

// =====================================================================
// COLABORADORES
// =====================================================================
async function carregarColaboradores() {
  const { data } = await supabaseClient
    .from("colaboradores")
    .select("*, empresas(nome)")
    .eq("ativo", true)
    .order("nome");
  colaboradores = data || [];

  // Preenche o select de edição de colaborador com as empresas
  const selectEditColab = document.getElementById("edit-colab-empresa");
  selectEditColab.innerHTML = empresas.map((e) => `<option value="${e.id}">${e.nome}</option>`).join("");

  const tbody = document.getElementById("lista-colaboradores");
  tbody.innerHTML = "";
  colaboradores.forEach((c) => {
    tbody.innerHTML += `
      <tr>
        <td><strong>${c.nome}</strong></td>
        <td>${badgeFuncao(c.funcao)}</td>
        <td>${c.empresas?.nome || "-"}</td>
        <td>${minutosParaHHMM(c.meta_individual_minutos)}</td>
        <td class="acoes-cell">
          <button class="btn btn-secondary btn-sm" onclick="abrirModalColaborador('${c.id}')">✏️ Editar</button>
          <button class="btn btn-danger btn-sm" onclick="excluirColaborador('${c.id}')">Remover</button>
        </td>
      </tr>
    `;
  });
}

async function excluirColaborador(id) {
  if (!confirm("Remover colaborador?")) return;
  await supabaseClient.from("colaboradores").update({ ativo: false }).eq("id", id);
  await carregarColaboradores();
  await carregarEscala();
}

function abrirModalColaborador(id) {
  const c = colaboradores.find((x) => x.id === id);
  if (!c) return;
  document.getElementById("edit-colab-id").value = c.id;
  document.getElementById("edit-colab-empresa").value = c.empresa_id;
  document.getElementById("edit-colab-nome").value = c.nome;
  document.getElementById("edit-colab-funcao").value = c.funcao;
  document.getElementById("edit-colab-meta").value = minutosParaHHMM(c.meta_individual_minutos);
  document.getElementById("modal-colaborador").classList.remove("hidden");
}

function fecharModalColaborador() {
  document.getElementById("modal-colaborador").classList.add("hidden");
}

async function salvarEdicaoColaborador(e) {
  e.preventDefault();
  const id = document.getElementById("edit-colab-id").value;
  const payload = {
    empresa_id: document.getElementById("edit-colab-empresa").value,
    nome: document.getElementById("edit-colab-nome").value.toUpperCase(),
    funcao: document.getElementById("edit-colab-funcao").value.toUpperCase(),
    meta_individual_minutos: hhmmParaMinutos(document.getElementById("edit-colab-meta").value),
  };
  const { error } = await supabaseClient.from("colaboradores").update(payload).eq("id", id);
  if (error) return alert("Erro ao atualizar colaborador: " + error.message);
  fecharModalColaborador();
  await carregarColaboradores();
  await carregarEscala();
}

// =====================================================================
// ESCALA SEMANAL
// =====================================================================
async function carregarEscala() {
  const empresaId = document.getElementById("select-empresa").value;
  const dataInicio = document.getElementById("input-semana").value;
  if (!empresaId || !dataInicio) return;

  const empresa = empresas.find((e) => e.id === empresaId);
  const dias = gerarDiasDaSemana(dataInicio);

  document.getElementById("escala-header-info").innerHTML = `
    <div><strong>${empresa.nome}</strong> · Semana ${dias[0].br} a ${dias[6].br}</div>
    <div>Loja: Seg–Sáb ${empresa.abertura_seg_sab.slice(0,5)}–${empresa.fechamento_seg_sab.slice(0,5)} · Dom ${empresa.abertura_dom.slice(0,5)}–${empresa.fechamento_dom.slice(0,5)}</div>
  `;

  let { data: escala } = await supabaseClient
    .from("escalas_semanais")
    .select("*")
    .eq("empresa_id", empresaId)
    .eq("data_inicio", dataInicio)
    .maybeSingle();

  if (!escala) {
    const { data: novaEscala } = await supabaseClient
      .from("escalas_semanais")
      .insert([{ empresa_id: empresaId, data_inicio: dataInicio }])
      .select()
      .single();
    escala = novaEscala;
  }

  escalaAtualId = escala.id;

  const { data: turnos } = await supabaseClient
    .from("turnos_diarios")
    .select("*")
    .eq("escala_id", escalaAtualId);

  turnosAtuais = turnos || [];
  renderizarGrade(empresa, dias);
}

function renderizarGrade(empresa, dias) {
  const theadRow = document.getElementById("escala-thead-row");
  theadRow.innerHTML = `
    <th class="sticky-col">Colaborador</th>
    <th>Função</th>
    ${dias.map((d) => `<th>${d.nome}<br><span style="font-weight:400;font-size:0.8rem">${d.br}</span></th>`).join("")}
    <th>Total</th>
    <th>Meta</th>
    <th>Saldo</th>
    <th>Folgas</th>
  `;

  const tbody = document.getElementById("escala-tbody");
  tbody.innerHTML = "";

  const colabsEmpresa = colaboradores.filter((c) => c.empresa_id === empresa.id);
  const coberturaPorDia = [0, 0, 0, 0, 0, 0, 0];
  const aberturaCoberta = [false, false, false, false, false, false, false];

  colabsEmpresa.forEach((colab) => {
    let totalMinutosSemana = 0;
    let qtdFolgas = 0;
    let qtdFeriados = 0;

    const celulasHTML = dias.map((dia) => {
      // ── Férias têm prioridade sobre qualquer turno ───────────────────
      if (typeof eFeriasNoDia === "function" && eFeriasNoDia(colab.id, dia.iso)) {
        return `<td class="celula-turno celula-FERIAS">🏖️ FÉRIAS</td>`;
      }

      const turno = turnosAtuais.find(
        (t) => t.colaborador_id === colab.id && t.data_dia === dia.iso
      );

      if (!turno) {
        return `<td class="celula-turno" onclick="abrirModalTurno('${colab.id}', '${colab.nome}', '${dia.iso}', '${dia.nome} ${dia.br}')">
          <span class="turno-intervalo">+ Definir</span>
        </td>`;
      }

      if (turno.tipo_status === "FOLGA") {
        qtdFolgas++;
        return `<td class="celula-turno celula-FOLGA" onclick="abrirModalTurno('${colab.id}', '${colab.nome}', '${dia.iso}', '${dia.nome} ${dia.br}')">FOLGA</td>`;
      }

      if (turno.tipo_status === "FERIADO") {
        qtdFeriados++;
        return `<td class="celula-turno celula-FERIADO" onclick="abrirModalTurno('${colab.id}', '${colab.nome}', '${dia.iso}', '${dia.nome} ${dia.br}')">FERIADO</td>`;
      }

      coberturaPorDia[dia.index]++;
      const aberturaLoja = dia.index === 6 ? empresa.abertura_dom : empresa.abertura_seg_sab;
      if (turno.hora_entrada <= aberturaLoja) aberturaCoberta[dia.index] = true;

      totalMinutosSemana += calcularMinutosTurno(turno);
      const alertas = validarTurno(turno, empresa, dia.index);
      const textoIntervalo = turno.intervalo_minutos > 0
        ? `almoço ${minutosParaHHMM(turno.intervalo_minutos)}`
        : "sem almoço";

      return `
        <td class="celula-turno celula-${turno.tipo_status}" onclick="abrirModalTurno('${colab.id}', '${colab.nome}', '${dia.iso}', '${dia.nome} ${dia.br}')">
          <span class="turno-horario">${turno.hora_entrada.slice(0,5)} às ${turno.hora_saida.slice(0,5)}</span>
          <span class="turno-intervalo">${textoIntervalo}</span>
          ${alertas.map((a) => `<span class="alerta-badge">⚠️ ${a}</span>`).join("")}
        </td>
      `;
    }).join("");

    const metaAjustada = Math.max(0, colab.meta_individual_minutos - (qtdFeriados * empresa.desconto_feriado_minutos));
    const saldo = totalMinutosSemana - metaAjustada;
    const classeSaldo = saldo >= 0 ? "saldo-positivo" : "saldo-negativo";

    tbody.innerHTML += `
      <tr>
        <td class="sticky-col">${colab.nome}</td>
        <td>${badgeFuncao(colab.funcao)}</td>
        ${celulasHTML}
        <td><strong>${minutosParaHHMM(totalMinutosSemana)}</strong></td>
        <td>${minutosParaHHMM(metaAjustada)}</td>
        <td class="${classeSaldo}">${minutosParaHHMM(saldo)}</td>
        <td>${qtdFolgas}</td>
      </tr>
    `;
  });

  const tfoot = document.getElementById("escala-tfoot-cobertura");
  tfoot.innerHTML = `
    <td class="sticky-col" colspan="2">Pessoas na loja</td>
    ${coberturaPorDia.map((qtd, idx) => {
      const avisoAbertura = (qtd > 0 && !aberturaCoberta[idx]) ? `<br><span class="alerta-badge">⚠️ Sem abertura</span>` : "";
      return `<td>${qtd}${avisoAbertura}</td>`;
    }).join("")}
    <td colspan="4"></td>
  `;
}

// =====================================================================
// MODAL DE TURNO
// =====================================================================
function abrirModalTurno(colaboradorId, colaboradorNome, dataDia, labelDia) {
  if (window._usuarioSomenteLeitura) return; // usuário sem permissão de edição
  const turnoExistente = turnosAtuais.find(
    (t) => t.colaborador_id === colaboradorId && t.data_dia === dataDia
  );

  celulaEditando = { colaboradorId, dataDia, turnoExistente };
  document.getElementById("modal-titulo").innerText = `${colaboradorNome} · ${labelDia}`;

  const statusSelect = document.getElementById("turno-status");
  if (turnoExistente) {
    statusSelect.value = turnoExistente.tipo_status;
    document.getElementById("turno-entrada").value = turnoExistente.hora_entrada || "08:00";
    document.getElementById("turno-saida").value = turnoExistente.hora_saida || "17:24";
    document.getElementById("turno-intervalo").value = turnoExistente.intervalo_minutos ?? 60;
  } else {
    statusSelect.value = "TRABALHA";
    document.getElementById("turno-entrada").value = "08:00";
    document.getElementById("turno-saida").value = "17:24";
    document.getElementById("turno-intervalo").value = "60";
  }

  statusSelect.dispatchEvent(new Event("change"));
  document.getElementById("modal-turno").classList.remove("hidden");
}

function fecharModal() {
  document.getElementById("modal-turno").classList.add("hidden");
  celulaEditando = null;
}

async function salvarTurnoModal(e) {
  e.preventDefault();
  if (!celulaEditando) return;

  const status = document.getElementById("turno-status").value;
  const precisaHorario = status === "TRABALHA" || status === "DOBRA";

  const payload = {
    escala_id: escalaAtualId,
    colaborador_id: celulaEditando.colaboradorId,
    data_dia: celulaEditando.dataDia,
    tipo_status: status,
    hora_entrada: precisaHorario ? document.getElementById("turno-entrada").value : null,
    hora_saida: precisaHorario ? document.getElementById("turno-saida").value : null,
    intervalo_minutos: precisaHorario ? Number(document.getElementById("turno-intervalo").value) : 0,
  };

  const { error } = await supabaseClient
    .from("turnos_diarios")
    .upsert([payload], { onConflict: "escala_id,colaborador_id,data_dia" });

  if (error) return alert("Erro ao salvar turno: " + error.message);
  fecharModal();
  await carregarEscala();
}

async function limparTurnoModal() {
  if (!celulaEditando?.turnoExistente) return fecharModal();
  await supabaseClient.from("turnos_diarios").delete().eq("id", celulaEditando.turnoExistente.id);
  fecharModal();
  await carregarEscala();
}

// =====================================================================
// COPIAR SEMANA ANTERIOR
// =====================================================================
async function copiarSemanaAnterior() {
  const empresaId = document.getElementById("select-empresa").value;
  const dataAtual = new Date(document.getElementById("input-semana").value + "T00:00:00");
  const dataAnterior = new Date(dataAtual);
  dataAnterior.setDate(dataAtual.getDate() - 7);
  const isoAnterior = dataAnterior.toISOString().split("T")[0];

  const { data: escalaAnt } = await supabaseClient
    .from("escalas_semanais")
    .select("id")
    .eq("empresa_id", empresaId)
    .eq("data_inicio", isoAnterior)
    .maybeSingle();

  if (!escalaAnt) return alert("Nenhuma escala encontrada na semana anterior.");

  const { data: turnosAnt } = await supabaseClient
    .from("turnos_diarios")
    .select("*")
    .eq("escala_id", escalaAnt.id);

  if (!turnosAnt || turnosAnt.length === 0) return alert("A semana anterior está vazia.");

  const novosTurnos = turnosAnt.map((t) => {
    const d = new Date(t.data_dia + "T00:00:00");
    d.setDate(d.getDate() + 7);
    return {
      escala_id: escalaAtualId,
      colaborador_id: t.colaborador_id,
      data_dia: d.toISOString().split("T")[0],
      tipo_status: t.tipo_status,
      hora_entrada: t.hora_entrada,
      hora_saida: t.hora_saida,
      intervalo_minutos: t.intervalo_minutos,
    };
  });

  const { error } = await supabaseClient
    .from("turnos_diarios")
    .upsert(novosTurnos, { onConflict: "escala_id,colaborador_id,data_dia" });

  if (error) return alert("Erro ao copiar: " + error.message);
  await carregarEscala();
}

// =====================================================================
// LIMPAR SEMANA
// =====================================================================
async function limparSemana() {
  if (!escalaAtualId) return;
  if (!confirm("Apagar todos os turnos desta semana? Esta ação não pode ser desfeita.")) return;

  const { error } = await supabaseClient
    .from("turnos_diarios")
    .delete()
    .eq("escala_id", escalaAtualId);

  if (error) return alert("Erro ao limpar semana: " + error.message);
  await carregarEscala();
}

// =====================================================================
// GERAR ESCALA AUTOMÁTICA 5×2
// =====================================================================
function abrirModalGerar() {
  document.getElementById("modal-gerar").classList.remove("hidden");
}

function fecharModalGerar() {
  document.getElementById("modal-gerar").classList.add("hidden");
}

async function gerarEscalaAutomatica() {
  const empresaId = document.getElementById("select-empresa").value;
  const dataInicio = document.getElementById("input-semana").value;
  if (!empresaId || !dataInicio || !escalaAtualId) return;

  const entrada = document.getElementById("gerar-entrada").value;
  const saida = document.getElementById("gerar-saida").value;
  const intervalo = Number(document.getElementById("gerar-intervalo").value);

  const colabsEmpresa = colaboradores.filter((c) => c.empresa_id === empresaId);
  if (colabsEmpresa.length === 0) {
    alert("Nenhum colaborador cadastrado para esta empresa.");
    return fecharModalGerar();
  }

  const dias = gerarDiasDaSemana(dataInicio);

  /*
   * Lógica 5×2:
   * Cada colaborador trabalha 5 dias e folga 2 dias consecutivos.
   * Para garantir cobertura todos os dias, as duplas de folga são
   * rotacionadas entre os colaboradores.
   * Pares possíveis de folga: [Sáb+Dom], [Dom+Seg], [Seg+Ter], [Ter+Qua],
   *                           [Qua+Qui], [Qui+Sex], [Sex+Sáb].
   * Os índices no array de dias: Seg=0, Ter=1, Qua=2, Qui=3, Sex=4, Sáb=5, Dom=6.
   */
  const paresDefolga = [
    [5, 6], // Sáb + Dom
    [6, 0], // Dom + Seg
    [0, 1], // Seg + Ter
    [1, 2], // Ter + Qua
    [2, 3], // Qua + Qui
    [3, 4], // Qui + Sex
    [4, 5], // Sex + Sáb
  ];

  const novosTurnos = [];

  colabsEmpresa.forEach((colab, idx) => {
    const par = paresDefolga[idx % paresDefolga.length];
    const folgaSet = new Set(par);

    dias.forEach((dia) => {
      if (folgaSet.has(dia.index)) {
        novosTurnos.push({
          escala_id: escalaAtualId,
          colaborador_id: colab.id,
          data_dia: dia.iso,
          tipo_status: "FOLGA",
          hora_entrada: null,
          hora_saida: null,
          intervalo_minutos: 0,
        });
      } else {
        novosTurnos.push({
          escala_id: escalaAtualId,
          colaborador_id: colab.id,
          data_dia: dia.iso,
          tipo_status: "TRABALHA",
          hora_entrada: entrada,
          hora_saida: saida,
          intervalo_minutos: intervalo,
        });
      }
    });
  });

  const { error } = await supabaseClient
    .from("turnos_diarios")
    .upsert(novosTurnos, { onConflict: "escala_id,colaborador_id,data_dia" });

  if (error) return alert("Erro ao gerar escala: " + error.message);

  fecharModalGerar();
  await carregarEscala();
}

// =====================================================================
// ESCALA MENSAL
// =====================================================================
async function carregarEscalaMensal() {
  const empresaId = document.getElementById("select-empresa-mensal").value;
  const mesValor = document.getElementById("input-mes").value; // "YYYY-MM"
  if (!empresaId || !mesValor) return;

  const empresa = empresas.find((e) => e.id === empresaId);
  const [ano, mes] = mesValor.split("-").map(Number);

  // Primeira segunda-feira do mês ou antes
  const primeiroDia = new Date(ano, mes - 1, 1);
  const ultimoDia = new Date(ano, mes, 0);

  // Encontrar a segunda-feira da primeira semana que toca o mês
  const diaSemana0 = primeiroDia.getDay(); // 0=Dom
  const diffParaSegunda = diaSemana0 === 0 ? -6 : 1 - diaSemana0;
  const primeiraSegunda = new Date(primeiroDia);
  primeiraSegunda.setDate(primeiroDia.getDate() + diffParaSegunda);

  // Gerar todas as semanas que cobrem o mês
  const semanas = [];
  const cursor = new Date(primeiraSegunda);
  while (cursor <= ultimoDia) {
    semanas.push(cursor.toISOString().split("T")[0]);
    cursor.setDate(cursor.getDate() + 7);
  }

  // Buscar todas as escalas e turnos do período
  const { data: escalasDoMes } = await supabaseClient
    .from("escalas_semanais")
    .select("id, data_inicio")
    .eq("empresa_id", empresaId)
    .in("data_inicio", semanas);

  if (!escalasDoMes || escalasDoMes.length === 0) {
    document.getElementById("mensal-table-wrapper").innerHTML =
      `<p style="padding:1rem;color:var(--text-muted);">Nenhuma escala lançada para este mês. Lance as escalas semanais primeiro.</p>`;
    return;
  }

  const escalaIds = escalasDoMes.map((e) => e.id);

  const { data: todosTurnos } = await supabaseClient
    .from("turnos_diarios")
    .select("*")
    .in("escala_id", escalaIds);

  const turnos = todosTurnos || [];

  // Montar array de dias do mês
  const diasDoMes = [];
  for (let d = new Date(primeiroDia); d <= ultimoDia; d.setDate(d.getDate() + 1)) {
    diasDoMes.push(new Date(d).toISOString().split("T")[0]);
  }

  const nomeMes = primeiroDia.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  document.getElementById("mensal-header-info").innerHTML = `
    <div><strong>${empresa.nome}</strong> · ${nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1)}</div>
    <div>${diasDoMes.length} dias · ${colaboradores.filter(c => c.empresa_id === empresaId).length} colaboradores</div>
  `;

  const colabsEmpresa = colaboradores.filter((c) => c.empresa_id === empresaId);
  const nomesDias = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  // Cabeçalho com datas
  const thDias = diasDoMes.map((iso) => {
    const d = new Date(iso + "T00:00:00");
    const nomeDia = nomesDias[d.getDay()];
    const num = d.getDate();
    const isDS = d.getDay() === 0 || d.getDay() === 6;
    return `<th class="${isDS ? "th-fds" : ""}">${nomeDia}<br><span style="font-weight:400">${num}</span></th>`;
  }).join("");

  let linhas = "";

  colabsEmpresa.forEach((colab) => {
    let totalMin = 0;
    let qtdFolgas = 0;
    let qtdFeriados = 0;
    let qtdTrabalha = 0;

    const celulas = diasDoMes.map((iso) => {
      // ── Férias têm prioridade ────────────────────────────────────────
      if (typeof eFeriasNoDia === "function" && eFeriasNoDia(colab.id, iso)) {
        const d = new Date(iso + "T00:00:00");
        const isDS = d.getDay() === 0 || d.getDay() === 6;
        return `<td class="celula-mensal celula-FERIAS ${isDS ? "celula-fds" : ""}" title="Férias">🏖️</td>`;
      }

      const t = turnos.find((x) => x.colaborador_id === colab.id && x.data_dia === iso);
      if (!t) return `<td class="celula-mensal celula-vazia">–</td>`;

      const d = new Date(iso + "T00:00:00");
      const isDS = d.getDay() === 0 || d.getDay() === 6;

      if (t.tipo_status === "FOLGA") {
        qtdFolgas++;
        return `<td class="celula-mensal celula-FOLGA ${isDS ? "celula-fds" : ""}">F</td>`;
      }
      if (t.tipo_status === "FERIADO") {
        qtdFeriados++;
        return `<td class="celula-mensal celula-FERIADO ${isDS ? "celula-fds" : ""}">FER</td>`;
      }
      qtdTrabalha++;
      totalMin += calcularMinutosTurno(t);
      const label = t.tipo_status === "DOBRA" ? "D" : "T";
      const classeExtra = t.tipo_status === "DOBRA" ? "celula-DOBRA" : "celula-TRABALHA";
      return `<td class="celula-mensal ${classeExtra} ${isDS ? "celula-fds" : ""}" title="${t.hora_entrada?.slice(0,5) || ""} – ${t.hora_saida?.slice(0,5) || ""}">${label}</td>`;
    }).join("");

    linhas += `
      <tr>
        <td class="sticky-col colab-nome-mensal">${colab.nome}</td>
        ${celulas}
        <td class="mensal-resumo"><strong>${minutosParaHHMM(totalMin)}</strong></td>
        <td class="mensal-resumo">${qtdTrabalha}T / ${qtdFolgas}F</td>
      </tr>
    `;
  });

  document.getElementById("mensal-table-wrapper").innerHTML = `
    <table class="tabela-mensal">
      <thead>
        <tr>
          <th class="sticky-col">Colaborador</th>
          ${thDias}
          <th>Total Horas</th>
          <th>T / F</th>
        </tr>
      </thead>
      <tbody>${linhas}</tbody>
    </table>
  `;
}
