// Junta tudo o que aparece no app: plano de estudos (motor), cursos novos e tarefas.
// Só contas, sem tela e sem banco. Datas são sempre texto AAAA-MM-DD.
import { gerarPlano, situacaoCursos } from "./motor.js";
import { validarFinancas, prepararFinancas } from "./financas.js";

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
// tarefa: { id, nome, inicio, fim, repete: "nao"|"dia"|"uteis"|"dias"|"semana"|"mes", dias, horario, momento, secao }
export function tarefaCaiEm(t, data) {
  if (data < t.inicio || (t.fim && data > t.fim)) return false;
  const d = diaSemana(data);
  if (t.repete === "dia") return true;
  if (t.repete === "uteis") return d !== "Sáb" && d !== "Dom";
  if (t.repete === "dias") return t.dias.includes(d);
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
    id, data, tipo: "tarefa", tarefaId: t.id, area: t.grupo ?? "Casa", titulo: t.nome, detalhe: t.momento ?? "", secao: t.secao ?? "",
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

// ---------- Tudo junto ----------
const semDetalhe = (texto) => texto.replace(/^[^:]+: /, "").replace(/ \(até .*$/, "");
const detalheHoras = (texto) => texto.match(/\(até (.+? de .+?)\)/)?.[1] ?? "";

export function montarAgenda({ plano, marcacoes, tarefas, meusCursos }, hoje) {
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
  const minhas = itensDeTarefas(tarefas, marcacoes, hoje, ate);
  // Dia com treino detalhado: a "Academia" e a fisioterapia do plano sairiam em dobro. Fica só o horário dela, no título.
  const detalhados = new Map(minhas.filter((i) => i.secao).toReversed().map((i) => [i.data, i]));
  const emDobro = (i) => i.tipo === "habito" && detalhados.has(i.data);
  for (const i of itens) if (emDobro(i) && i.area === "Academia") detalhados.get(i.data).quando = [i.horario, i.detalhe].filter(Boolean).join(", ");
  const todos = [...itens.filter((i) => !emDobro(i)), ...minhas];

  const porDia = Map.groupBy(todos, (i) => i.data);
  for (const l of porDia.values()) l.sort((a, b) => minutos(a.horario) - minutos(b.horario));
  return { itens: todos, porDia, itensMotor };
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

// ---------- Correções ----------
// Mudanças que ele pediu depois da primeira importação. Cada uma entra uma vez só, e não mexe em conta já paga.
// { id, texto, financas: { lista: [{ onde, muda } ou { onde, tira: true }], limiteCartoes }, plano: { prioridade, semLinks } }
export function corrigirFinancas(f, correcoes) {
  for (const c of correcoes) {
    const { limiteCartoes, ...listas } = c.financas ?? {};
    for (const [lista, mudancas] of Object.entries(listas)) for (const { onde, muda, tira } of mudancas) {
      const achou = (x) => Object.entries(onde).every(([k, v]) => x[k] === v);
      if (tira) f[lista] = f[lista].filter((x) => !achou(x));
      else for (const x of f[lista].filter(achou)) if (lista !== "contas" || x.status === "A pagar") Object.assign(x, muda);
    }
    if (limiteCartoes != null) f.limiteCartoes ??= limiteCartoes;
    f.correcoes = [...(f.correcoes ?? []), c.id];
  }
  return f;
}
export function corrigirPlano(plano, correcoes) {
  let p = plano;
  for (const { plano: c } of correcoes) {
    if (c?.semLinks) p = { ...p, cursos: p.cursos.map((x) => ({ ...x, link: null })) };
    if (c?.prioridade) {
      const lugar = (x) => (c.prioridade.includes(x.area) ? c.prioridade.indexOf(x.area) : 99);
      p = { ...p, ajustes: { ...p.ajustes, prioridade: c.prioridade }, cursos: [...p.cursos].sort((a, b) => lugar(a) - lugar(b)) };
    }
  }
  return p;
}
export const correcoesQueFaltam = (f, correcoes = []) => correcoes.filter((c) => !(f?.correcoes ?? []).includes(c.id));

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

// Aceita: plano.json, meus-dados.json (plano e finanças) e backup.
const REPETE = ["nao", "dia", "uteis", "dias", "semana", "mes"];
const tarefaValida = (t) => /^[\w-]+$/.test(t?.id) && typeof t.nome === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.inicio) && REPETE.includes(t.repete)
  && (t.repete !== "dias" || (Array.isArray(t.dias) && t.dias.length > 0 && t.dias.every((d) => DIAS.includes(d))));
// Junta as tarefas do arquivo com as do app. A que já existe fica como ele deixou; só o começo
// pode ser adiantado, e só nas que não dependem da data de início para saber em que dia caem.
export const juntarTarefas = (atuais, novas = []) => [
  ...atuais.map((t) => { const n = novas.find((x) => x.id === t.id); return n && n.inicio < t.inicio && ["dia", "uteis", "dias"].includes(t.repete) ? { ...t, inicio: n.inicio } : t; }),
  ...novas.filter((n) => !atuais.some((t) => t.id === n.id))];
export function lerArquivo(texto) {
  let d;
  try { d = JSON.parse(texto); } catch { return null; }
  if (d?.cursos) return validarPlano(d) ? { tipo: "plano", plano: d } : null;
  if (d?.tarefas && !(Array.isArray(d.tarefas) && d.tarefas.every(tarefaValida))) return null;
  if (!d?.plano || !validarPlano(d.plano)) return null;
  const financas = d.financas ?? null;
  if (financas && !validarFinancas(financas)) return null;
  if (financas) prepararFinancas(financas);
  if (!d.marcacoes) return financas ? { tipo: "dados", plano: d.plano, financas, tarefas: d.tarefas ?? [], correcoes: Array.isArray(d.correcoes) ? d.correcoes : [] } : null;
  const { plano, marcacoes, tarefas = [], meusCursos = [], avisosVistos = [] } = d;
  if (typeof marcacoes !== "object" || Array.isArray(marcacoes)) return null;
  if (![tarefas, meusCursos, avisosVistos].every(Array.isArray)) return null;
  const estado = { plano, marcacoes, tarefas, meusCursos, avisosVistos, financas };
  try { montarAgenda(estado, plano.ajustes.inicio); } catch { return null; }
  return { tipo: "backup", estado };
}

// Quanto de um dia foi feito, de 0 a 1. Dia sem nada marcado devolve null.
export function feitoNoDia(porDia, data) {
  const l = (porDia.get(data) ?? []).filter((i) => !i.livre);
  return l.length ? l.filter((i) => i.feito).length / l.length : null;
}
// Dias completos seguidos. Dia sem nada marcado não quebra; hoje só conta quando estiver completo.
export function sequencia(porDia, hoje) {
  const primeiro = [...porDia.keys()].sort()[0] ?? hoje;
  let n = 0;
  for (let d = hoje; d >= primeiro; d = somarDias(d, -1)) {
    const f = feitoNoDia(porDia, d);
    if (f === 1) n++;
    else if (f !== null && d !== hoje) break;
  }
  return n;
}

// As três áreas do dia. Treino criado por você entra em treinos; as outras tarefas, em casa.
export const grupoDe = (i) => (i.tipo === "estudo" ? "estudos" : i.tipo === "habito" || i.area === "Treino" ? "treinos" : "casa");
// Quanto você cumpriu nos últimos 30 dias, de 0 a 1. O que ainda falta hoje não conta contra.
export function cumprimento(itens, hoje) {
  const desde = somarDias(hoje, -30);
  const l = itens.filter((i) => !i.livre && i.data >= desde && (i.data < hoje || (i.data === hoje && i.feito)));
  const parte = (grupo) => { const g = l.filter((i) => grupoDe(i) === grupo); return g.length ? g.filter((i) => i.feito).length / g.length : null; };
  return { estudos: parte("estudos"), treinos: parte("treinos"), casa: parte("casa") };
}
// Média da rotina com a média das finanças. Sem nada da rotina ainda, não há nível.
export function nivelGeral(rotina, dinheiro) {
  const media = (l) => { const v = l.filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const a = media(rotina);
  return a === null ? null : Math.round(media([a, media(dinheiro)]) * 100);
}

// Uma frase por dia do ano; em ano bissexto, o dia 366 repete a última.
export function fraseDoDia(frases, hoje) {
  const [a, m, d] = hoje.split("-").map(Number);
  return frases[Math.min((Date.UTC(a, m - 1, d) - Date.UTC(a, 0, 1)) / 864e5, frases.length - 1)];
}
