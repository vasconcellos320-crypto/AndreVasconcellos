// Junta tudo o que aparece no app: plano de estudos (motor), cursos novos e tarefas.
// Só contas, sem tela e sem banco. Datas são sempre texto AAAA-MM-DD.
import { gerarPlano, situacaoCursos } from "./motor.js";

export const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const OCULTAS = ["Acordar 4h30", "Cama às 22h", "Descanso"]; // o André não quer ver estas
const FOLGA = 1e-6;

const ms = (iso) => { const [a, m, d] = iso.split("-").map(Number); return Date.UTC(a, m - 1, d); };
export const somarDias = (iso, n) => new Date(ms(iso) + n * 86400000).toISOString().slice(0, 10);
export const diaSemana = (iso) => DIAS[new Date(ms(iso)).getUTCDay()];
export const segundaDe = (iso) => somarDias(iso, -((new Date(ms(iso)).getUTCDay() + 6) % 7));
export const ultimoDiaDoMes = (iso) => {
  const [a, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
};

// ---------- Cursos novos ----------
// curso: { id, nome, horas, area, inicio, semanas, dias, horasDia, horario, substitui, naRotina }
// Dia passado sem marcar não conta horas, então o término anda para a frente.
export function sessoesDoCurso(c, marcacoes, hoje) {
  const prefixo = `c-${c.id}-`;
  const marcas = new Map(Object.entries(marcacoes)
    .filter(([id, m]) => id.startsWith(prefixo) && m.status === "Feito")
    .map(([id, m]) => [id.slice(prefixo.length), m]));
  const datas = [...marcas.keys()].sort();
  const ultima = datas.at(-1) ?? "";
  const ativo = c.naRotina && c.dias.length > 0 && c.horasDia > 0;
  let d = c.inicio;
  if (datas[0] && (!d || datas[0] < d)) d = datas[0];
  const saida = [];
  let soma = 0;
  for (let i = 0; d && i < 4000; i++, d = somarDias(d, 1)) {
    const falta = c.horas - soma;
    if (d > ultima && (!ativo || falta <= FOLGA)) break;
    const marca = marcas.get(d);
    if (!marca && (!ativo || d < c.inicio || falta <= FOLGA || !c.dias.includes(diaSemana(d)))) continue;
    const horas = marca ? marca.horas : Math.min(c.horasDia, falta);
    saida.push({ data: d, horas, ate: Math.min(soma + horas, c.horas), feito: !!marca });
    if (marca || d >= hoje) soma += horas;
  }
  return saida;
}

// Sugere quantos dias por semana e quantas horas por dia.
// carga: horas de estudo que cada dia já tem. preferidos: dias que o curso pode ocupar.
export function sugerirRitmo({ horas, semanas, carga = {}, preferidos = [] }) {
  const porSemana = horas / semanas;
  const ordem = DIAS.slice(1).sort((a, b) =>
    (preferidos.includes(b) - preferidos.includes(a)) || ((carga[a] ?? 0) - (carga[b] ?? 0)));
  const opcoes = [];
  for (let n = 1; n <= 6; n++) {
    if (n > 1 && porSemana / n < 0.5) break;
    const horasDia = Math.max(0.5, Math.ceil((porSemana / n) * 4 - FOLGA) / 4);
    if (horasDia > 3) continue;
    const escolhidos = ordem.slice(0, n);
    opcoes.push({ dias: DIAS.filter((d) => escolhidos.includes(d)), horasDia });
  }
  const melhor = opcoes.find((o) => o.horasDia <= 1.5) ?? opcoes.find((o) => o.horasDia <= 2) ?? opcoes[0] ?? null;
  const i = opcoes.indexOf(melhor);
  return {
    porSemana, melhor,
    opcoes: melhor ? opcoes.slice(Math.max(0, i - 1), i + 2) : [],
    semanasMinimas: Math.ceil(horas / 10), // 2h por dia, 5 dias
  };
}

// Média de horas de estudo em cada dia da semana, no período do curso.
export function cargaPorDia(itens, inicio, semanas) {
  const n = Math.max(1, Math.ceil(semanas));
  const fim = somarDias(inicio, n * 7);
  const carga = {};
  for (const i of itens) {
    if (i.tipo !== "estudo" || i.livre || i.data < inicio || i.data >= fim) continue;
    const d = diaSemana(i.data);
    carga[d] = (carga[d] ?? 0) + (i.horas ?? 0) / n;
  }
  return carga;
}

// ---------- Tarefas ----------
// tarefa: { id, nome, inicio, fim, repete: "nao"|"dia"|"uteis"|"semana"|"mes", horario }
export function tarefaCaiEm(t, data) {
  if (data < t.inicio || (t.fim && data > t.fim)) return false;
  const d = diaSemana(data);
  if (t.repete === "dia") return true;
  if (t.repete === "uteis") return d !== "Sáb" && d !== "Dom";
  if (t.repete === "semana") return d === diaSemana(t.inicio);
  if (t.repete === "mes") {
    const dia = Math.min(Number(t.inicio.slice(8)), Number(ultimoDiaDoMes(data).slice(8)));
    return Number(data.slice(8)) === dia;
  }
  return false;
}

function itensDeTarefas(tarefas, marcacoes, hoje, ate) {
  const saida = [];
  const novo = (t, id, data, extra) => ({
    id, data, tipo: "tarefa", tarefaId: t.id, area: t.grupo ?? "Casa", titulo: t.nome, detalhe: "",
    horario: t.horario ?? "", horas: null, feito: marcacoes[id]?.status === "Feito", ...extra,
  });
  for (const t of tarefas) {
    if (t.repete === "nao") {
      // Tarefa de um dia só: se não foi feita, acompanha o dia de hoje.
      const id = `t-${t.id}`;
      const m = marcacoes[id];
      const data = m?.status === "Feito" ? m.data : t.inicio < hoje ? hoje : t.inicio;
      saida.push(novo(t, id, data, { desde: data > t.inicio && !m ? t.inicio : null }));
    } else {
      for (let d = t.inicio; d <= ate && (!t.fim || d <= t.fim); d = somarDias(d, 1)) {
        if (tarefaCaiEm(t, d)) saida.push(novo(t, `t-${t.id}-${d}`, d));
      }
    }
  }
  return saida;
}

// ---------- Finanças ----------
// Valores sempre em centavos, para a soma não errar.
// conta: { id, nome, valor, inicio (1º vencimento), fim, repete: "nao"|"mes" }
// lancamento: { id, tipo: "entrada"|"saida", nome, valor, data }
export function vencimentos(contas, marcacoes, ate) {
  const saida = [];
  for (const c of contas) {
    const [a, m, dia] = c.inicio.split("-").map(Number);
    for (let n = 0; n < (c.repete === "mes" ? 600 : 1); n++) {
      const mes = new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 10);
      const vence = mes.slice(0, 8) + String(Math.min(dia, Number(ultimoDiaDoMes(mes).slice(8)))).padStart(2, "0");
      if (n > 0 && (vence > ate || (c.fim && vence > c.fim))) break;
      const id = `f-${c.id}-${mes.slice(0, 7)}`;
      const marca = marcacoes[id];
      const paga = marca?.status === "Feito";
      saida.push({ id, conta: c, nome: c.nome, vence, valor: paga ? marca.valor : c.valor, paga, pagaEm: paga ? marca.data : null });
    }
  }
  return saida.sort((x, y) => x.vence.localeCompare(y.vence));
}

export function resumoDoMes({ contas, lancamentos, marcacoes }, mes, hoje) {
  const v = vencimentos(contas, marcacoes, ultimoDiaDoMes(`${mes}-01`));
  const soma = (l) => l.reduce((s, x) => s + x.valor, 0);
  const doMes = lancamentos.filter((l) => l.data.startsWith(mes));
  const pagas = v.filter((x) => x.paga && x.pagaEm.startsWith(mes));
  // Conta atrasada de outro mês pesa no mês de hoje, que é quando será paga.
  const abertas = v.filter((x) => !x.paga && (x.vence.startsWith(mes) || (mes === hoje.slice(0, 7) && x.vence < hoje)));
  const entrou = soma(doMes.filter((l) => l.tipo === "entrada"));
  const saiu = soma(doMes.filter((l) => l.tipo === "saida")) + soma(pagas);
  return { entrou, saiu, aPagar: soma(abertas), sobra: entrou - saiu - soma(abertas), abertas, pagas,
    lancamentos: doMes.sort((a, b) => b.data.localeCompare(a.data)) };
}

// "1.234,56" -> 123456. Devolve null se não for um valor maior que zero.
export function lerValor(texto) {
  let t = String(texto).replace(/[R$\s]/g, "");
  if (t.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replaceAll(".", "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100) || null;
}

// ---------- Tudo junto ----------
const semDetalhe = (texto) => texto.replace(/^[^:]+: /, "").replace(/ \(até .*$/, "");
const detalheHoras = (texto) => texto.match(/\(até (.+? de .+?)\)/)?.[1] ?? "";

export function montarAgenda({ plano, marcacoes, tarefas, meusCursos, contas = [] }, hoje) {
  // Ao motor vão só as marcas dele. Dia que passou sem marcar vira "Não feito".
  const paraMotor = {};
  for (const [id, m] of Object.entries(marcacoes)) if (/^\d{8}-\d+$/.test(id) && m.status) paraMotor[id] = m;
  for (const i of gerarPlano(plano, paraMotor)) {
    if (i.tipo === "Estudo" && i.data < hoje && !paraMotor[i.id]) paraMotor[i.id] = { status: "Não feito" };
  }

  const sessoes = [...meusCursos]
    .sort((a, b) => (a.inicio ?? "").localeCompare(b.inicio ?? ""))
    .flatMap((c) => sessoesDoCurso(c, marcacoes, hoje).map((s) => ({ ...s, c })));

  // Curso novo "no lugar de" uma matéria ocupa o bloco dela. Para o motor, o bloco
  // vira "Não feito": o conteúdo antigo espera a vez. Repete porque um bloco ocupado
  // pode mudar a matéria dos seguintes.
  let ocupados = new Map();
  let itensMotor = [];
  for (let volta = 0; volta < 6; volta++) {
    const marcas = { ...paraMotor };
    for (const id of ocupados.keys()) marcas[id] = { status: "Não feito" };
    itensMotor = gerarPlano(plano, marcas);
    const porDia = Map.groupBy(itensMotor.filter((i) => i.tipo === "Estudo"), (i) => i.data);
    const novos = new Map();
    for (const s of sessoes) {
      if (!s.c.substitui) continue;
      const bloco = (porDia.get(s.data) ?? [])
        .filter((b) => b.area === s.c.substitui && marcacoes[b.id]?.status !== "Feito" && !novos.has(b.id))
        .sort((a, b) => b.horas - a.horas)[0];
      if (bloco) novos.set(bloco.id, s);
    }
    const igual = novos.size === ocupados.size && [...novos.keys()].every((id) => ocupados.has(id));
    ocupados = novos;
    if (igual) break;
  }

  const links = Object.fromEntries(plano.cursos.map((c) => [c.id, c.link]));
  const itemSessao = (s, horario) => ({
    id: `c-${s.c.id}-${s.data}`, data: s.data, tipo: "estudo", area: s.c.area, titulo: s.c.nome,
    detalhe: `${String(s.ate).replace(".", ",")}h de ${String(s.c.horas).replace(".", ",")}h`,
    horario, horas: s.horas, link: s.c.link || null, feito: s.feito, meuCurso: s.c.id,
  });
  const itens = [];
  const usadas = new Set();
  for (const i of itensMotor) {
    if (OCULTAS.includes(i.area)) continue;
    const s = ocupados.get(i.id);
    if (s) { usadas.add(s); itens.push(itemSessao(s, i.horario)); continue; }
    const estudo = i.tipo === "Estudo";
    itens.push({
      id: i.id, data: i.data, tipo: estudo ? "estudo" : "habito", area: i.area,
      titulo: estudo ? semDetalhe(i.atividade) : i.atividade.split(",")[0],
      detalhe: estudo ? detalheHoras(i.atividade) : i.atividade.split(", ").slice(1).join(", "),
      atividade: i.atividade, horario: i.horario, horas: i.horas, link: links[i.curso] ?? null,
      feito: marcacoes[i.id]?.status === "Feito", livre: i.area === "Livre",
    });
  }
  for (const s of sessoes) if (!usadas.has(s)) itens.push(itemSessao(s, s.c.horario ?? ""));
  const ate = [plano.ajustes.fim, somarDias(hoje, 60)].sort().at(-1);
  itens.push(...itensDeTarefas(tarefas, marcacoes, hoje, ate));

  for (const v of vencimentos(contas, marcacoes, ate)) {
    // Conta sem pagar acompanha o dia de hoje até ser paga.
    itens.push({ id: v.id, data: v.paga ? v.pagaEm : v.vence < hoje ? hoje : v.vence, tipo: "conta", area: "Conta",
      titulo: v.nome, detalhe: "", valor: v.valor, horario: "", horas: null, feito: v.paga,
      desde: !v.paga && v.vence < hoje ? v.vence : null });
  }

  const porDia = Map.groupBy(itens, (i) => i.data);
  for (const l of porDia.values()) l.sort((a, b) => minutos(a.horario) - minutos(b.horario));
  return { itens, porDia, itensMotor };
}

// "18h30 às 20h30" -> 1110. "Almoço" entra ao meio-dia. Sem horário vai para o fim.
export function minutos(h) {
  if (h === "Almoço") return 720;
  const m = /^(\d{1,2})[h:](\d{2})?/.exec(h ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : 9999;
}

export function resumoSemana(itens, hoje) {
  const seg = segundaDe(hoje);
  // O que é de hoje e ainda não foi feito não é falha: o dia não acabou.
  const l = itens.filter((i) => !i.livre && i.data >= seg && i.data <= hoje && (i.feito || i.data < hoje));
  const areas = [...Map.groupBy(l, (i) => i.area)].map(([area, x]) =>
    ({ area, feitas: x.filter((i) => i.feito).length, total: x.length }));
  const fraca = areas.filter((a) => a.feitas < a.total).sort((a, b) => a.feitas / a.total - b.feitas / b.total)[0];
  return { feitas: l.filter((i) => i.feito).length, total: l.length, fraca: fraca ?? null };
}

// ---------- Fila de cursos ----------
// Curso atual de cada matéria, quando termina e qual vem depois.
export function filas(plano, itensMotor, hoje) {
  const porArea = Map.groupBy(situacaoCursos(plano, itensMotor, hoje), (c) => c.area);
  return [...porArea].map(([area, lista]) => {
    const resta = lista.filter((c) => c.situacao !== "Concluído" && c.situacao !== "Encerrado");
    const feitas = itensMotor.filter((i) => i.area === area && i.status === "Feito").reduce((s, i) => s + i.horas, 0);
    const atual = resta[0] ?? null;
    return { area, atual, feitasNoAtual: atual ? Math.max(0, feitas - atual.inicio) : 0, depois: resta.slice(1), total: lista.length };
  });
}

// Avisa 14 dias antes de um curso acabar. Os módulos curtos (menos de 10h) seguem sozinhos.
export function avisosDeTermino({ plano, marcacoes, meusCursos, avisosVistos = [] }, agenda, hoje) {
  const limite = somarDias(hoje, 14);
  const perto = (d) => d && d >= hoje && d <= limite;
  const avisos = [];
  for (const f of filas(plano, agenda.itensMotor, hoje)) {
    if (f.atual?.horas >= 10 && perto(f.atual.previsao)) {
      avisos.push({ id: f.atual.id, nome: f.atual.nome, area: f.area, termina: f.atual.previsao, proximo: f.depois[0] ?? null });
    }
  }
  for (const c of meusCursos.filter((x) => x.naRotina)) {
    const fim = sessoesDoCurso(c, marcacoes, hoje).at(-1)?.data;
    if (perto(fim)) avisos.push({ id: c.id, nome: c.nome, area: c.area, termina: fim, proximo: null, meu: true });
  }
  return avisos.filter((a) => !avisosVistos.includes(a.id));
}

// Coloca um curso logo depois do atual, sem mexer no que já foi estudado.
export function porComoProximo(plano, atualId, escolhidoId) {
  const escolhido = plano.cursos.find((c) => c.id === escolhidoId);
  const cursos = plano.cursos.filter((c) => c.id !== escolhidoId);
  cursos.splice(cursos.findIndex((c) => c.id === atualId) + 1, 0, escolhido);
  return { ...plano, cursos };
}

// ---------- Arquivos ----------
export function validarPlano(p) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  try {
    if (!iso.test(p.ajustes.inicio) || !iso.test(p.ajustes.fim) || !Array.isArray(p.cursos)) return false;
    if (!DIAS.every((d) => Array.isArray(p.semana[d]))) return false;
    if (!p.cursos.every((c) => c.id && c.nome && c.area && (c.horas === null || c.horas > 0))) return false;
    return gerarPlano(p).length > 0;
  } catch { return false; }
}

export function lerArquivo(texto) {
  let d;
  try { d = JSON.parse(texto); } catch { return null; }
  if (d?.cursos) return validarPlano(d) ? { tipo: "plano", plano: d } : null;
  if (!d?.plano || !validarPlano(d.plano)) return null;
  const { plano, marcacoes, tarefas = [], meusCursos = [], avisosVistos = [], contas = [], lancamentos = [] } = d;
  if (!marcacoes || typeof marcacoes !== "object" || Array.isArray(marcacoes)) return null;
  if (![tarefas, meusCursos, avisosVistos, contas, lancamentos].every(Array.isArray)) return null;
  const estado = { plano, marcacoes, tarefas, meusCursos, avisosVistos, contas, lancamentos };
  try { montarAgenda(estado, plano.ajustes.inicio); resumoDoMes(estado, "2027-01", "2027-01-01"); } catch { return null; }
  return { tipo: "backup", estado };
}
