// Converte string "HH:MM" para minutos inteiros (ex: "42:00" -> 2520)
function hhmmParaMinutos(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return 0;
  const [h, m] = hhmm.split(":").map(Number);
  return (h * 60) + (m || 0);
}

// Converte minutos inteiros para "HH:MM" (suporta valores negativos como "-02:15")
function minutosParaHHMM(totalMinutos) {
  const sinal = totalMinutos < 0 ? "-" : "";
  const absMin = Math.abs(Math.round(totalMinutos));
  const horas = Math.floor(absMin / 60);
  const mins = absMin % 60;
  return `${sinal}${String(horas).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

// Calcula horas líquidas trabalhadas no dia em minutos
function calcularMinutosTurno(turno) {
  if (!turno || (turno.tipo_status !== "TRABALHA" && turno.tipo_status !== "DOBRA")) {
    return 0;
  }
  const inicio = hhmmParaMinutos(turno.hora_entrada);
  let fim = hhmmParaMinutos(turno.hora_saida);
  if (fim < inicio) fim += 1440; // Caso passe da meia-noite

  const bruto = fim - inicio;
  const intervalo = Number(turno.intervalo_minutos || 0);
  return Math.max(0, bruto - intervalo);
}

// Valida regras operacionais e trabalhistas de um turno
function validarTurno(turno, empresa, diaSemanaIndex) {
  const alertas = [];
  if (!turno || (turno.tipo_status !== "TRABALHA" && turno.tipo_status !== "DOBRA")) {
    return alertas;
  }

  const isDomingo = diaSemanaIndex === 6;
  const aberturaLoja = hhmmParaMinutos(isDomingo ? empresa.abertura_dom : empresa.abertura_seg_sab);
  const fechamentoLoja = hhmmParaMinutos(isDomingo ? empresa.fechamento_dom : empresa.fechamento_seg_sab);

  const entrada = hhmmParaMinutos(turno.hora_entrada);
  const saida = hhmmParaMinutos(turno.hora_saida);
  const duracaoBruta = saida - entrada;
  const intervalo = Number(turno.intervalo_minutos || 0);

  if (entrada < aberturaLoja) {
    alertas.push("Entra antes da loja abrir");
  }
  if (saida > fechamentoLoja) {
    alertas.push("Sai após loja fechar");
  }
  if (duracaoBruta > 360 && intervalo === 0) {
    alertas.push("Turno > 6h sem intervalo");
  }
  if (duracaoBruta <= 360 && intervalo > 0) {
    alertas.push("Turno ≤ 6h com almoço");
  }

  return alertas;
}

// Retorna array com as 7 datas (YYYY-MM-DD) a partir da segunda-feira
function gerarDiasDaSemana(dataSegundaStr) {
  const dias = [];
  const nomes = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  const base = new Date(dataSegundaStr + "T00:00:00");

  for (let i = 0; i < 7; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const iso = d.toISOString().split("T")[0];
    const br = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    dias.push({ index: i, nome: nomes[i], iso, br });
  }
  return dias;
}
