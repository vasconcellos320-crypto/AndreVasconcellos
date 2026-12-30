// Motor da rotina: gera o plano do ano a partir de plano.json e das marcações.
// Mesmas regras da planilha "Rotina e estudos 2027 - André". Sem dependências.
// marcacoes: { "20270104-3": { status: "Feito" | "Não feito", area?, atividade?, horas? } }
// Se a marcação guarda area, atividade e horas, elas valem no lugar do cálculo:
// assim, mudar um ajuste depois não reescreve o que já foi vivido.

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const num = (n) => String(n).replace(".", ",");

// Datas são sempre texto AAAA-MM-DD. O UTC aqui só evita erro de fuso na conta.
const paraUTC = (iso) => { const [a, m, d] = iso.split("-").map(Number); return Date.UTC(a, m - 1, d); };
const paraISO = (ms) => new Date(ms).toISOString().slice(0, 10);

// Data de hoje no relógio do aparelho (não use toISOString: à noite ela vira o dia seguinte).
export function hojeLocal(agora = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`;
}

export function prepararCursos(cursos) {
  const porArea = {};
  for (const c of cursos) {
    const lista = (porArea[c.area] ??= []);
    const inicio = lista.length ? lista[lista.length - 1].fim : 0;
    lista.push({ ...c, inicio, fim: inicio + (c.horas ?? 0) });
  }
  return porArea;
}

export function gerarPlano(plano, marcacoes = {}) {
  const a = plano.ajustes;
  const cursos = prepararCursos(plano.cursos);
  const total = (area) => cursos[area]?.at(-1)?.fim ?? 0;
  const acumulado = {}; // horas por área, sem contar o que foi "Não feito"
  const ac = (area) => acumulado[area] ?? 0;
  const mesesFinancas = new Set();
  const itens = [];
  const inicio = paraUTC(a.inicio);
  const fim = paraUTC(a.fim);

  for (let ms = inicio, n = 0; ms <= fim; ms += 86400000, n++) {
    const data = paraISO(ms);
    const dia = DIAS[new Date(ms).getUTCDay()];
    const semana = Math.floor(n / 7) + 1;
    const comFaculdade = !!a.faculdadeInicio && data >= a.faculdadeInicio;

    plano.semana[dia].forEach((bloco, i) => {
      const id = `${data.replaceAll("-", "")}-${i + 1}`;
      const marca = marcacoes[id];
      const status = marca?.status ?? "";
      const item = {
        id, data, semana, mes: MESES[Number(data.slice(5, 7)) - 1], dia,
        tipo: bloco.tipo, area: "", atividade: "", horario: bloco.horario, horas: null, status, curso: null,
      };

      if (bloco.tipo !== "Estudo") {
        item.area = bloco.area;
        item.atividade = bloco.atividade;
        itens.push(item);
        return;
      }

      // 1. Qual área ocupa o bloco
      const intensiva = !a.prioridade && a.faseIntensiva && data >= a.investimentosInicio && ac("Investimentos") < total("Investimentos");
      let area;
      if (bloco.papel === "sabadoTarde" && a.prioridade) area = a.prioridade[0]; // o bloco maior fica com a matéria principal
      else if (bloco.papel === "almoco" || bloco.papel === "sabadoTarde") {
        if (ac("Matemática") < total("Matemática")) area = "Matemática";
        else area = bloco.papel === "almoco" ? "Inglês" : "Livre";
      } else if (bloco.papel === "sabadoCurso") {
        if (ac("Curso curto") < total("Curso curto")) area = "Curso curto";
        else if (a.prioridade) area = semana % 4 === 0 && ac("Investimentos") < total("Investimentos") ? "Investimentos" : "Finanças";
        else if (intensiva) area = "Investimentos";
        else area = comFaculdade ? "Finanças" : "Livre";
      } else {
        area = plano.grade[dia][comFaculdade ? "comFaculdade" : "semFaculdade"];
        const vezDeInvestir = dia === "Seg" || (dia === "Qua" && semana % 2 === 1);
        if (intensiva && area === "Programação" && vezDeInvestir) area = "Investimentos";
      }
      if (marca?.area) area = marca.area;

      // 2. Qual curso da área e até que hora dele vai
      const lista = cursos[area];
      const antes = ac(area);
      let curso = null;
      if (area === "Finanças") {
        mesesFinancas.add(data.slice(0, 7)); // um curso por mês
        curso = lista[Math.min(mesesFinancas.size, lista.length) - 1];
      } else if (lista) {
        curso = lista.findLast((c) => c.inicio <= antes);
      }

      // 3. Duração
      let horas;
      if (area === "Livre") horas = 0;
      else if (bloco.papel === "almoco") horas = a.horasAlmoco;
      else if (bloco.papel === "sabadoTarde") horas = a.horasSabadoTarde;
      else if (area === "Curso curto") horas = curso.horas;
      else horas = dia === "Ter" || dia === "Qui" ? a.horasTercaQuinta : a.horasBloco;
      if (marca?.horas != null) horas = marca.horas;

      // 4. Texto
      let texto;
      if (area === "Livre") texto = "Livre";
      else if (area === "Faculdade") texto = a.prioridade ? "Faculdade" : "Faculdade (?)";
      else {
        texto = `${area}: ${curso.nome}`;
        if (area !== "Finanças") {
          const ate = Math.min(antes + horas - curso.inicio, curso.horas);
          texto += ` (até ${num(ate)}h de ${num(curso.horas)}h)`;
        }
        if (area === "Matemática" && antes + horas > curso.fim) {
          const ultimo = lista.findLast((c) => c.inicio < antes + horas);
          if (ultimo !== curso) texto += `. Segue até ${ultimo.nome}`;
        }
      }

      Object.assign(item, { area, atividade: marca?.atividade ?? texto, horas, curso: curso?.id ?? null });
      if (status !== "Não feito") acumulado[area] = antes + horas;
      itens.push(item);
    });
  }
  return itens;
}

const contaNoPainel = (i) => i.tipo !== "Descanso" && i.area !== "Livre";
const HABITOS = ["Acordar 4h30", "Academia", "Fisioterapia", "Cama às 22h"];
const MATERIAS = ["Programação", "Investimentos", "Inglês", "Matemática", "Faculdade", "Finanças", "Curso curto"];

function contar(itens) {
  const feito = itens.filter((i) => i.status === "Feito").length;
  const naoFeito = itens.filter((i) => i.status === "Não feito").length;
  return { feito, naoFeito, cumprido: feito + naoFeito ? feito / (feito + naoFeito) : null };
}

export function calcularPainel(itens, hoje) {
  const v = itens.filter(contaNoPainel);
  const horas = (l) => l.filter((i) => i.status === "Feito").reduce((s, i) => s + (i.horas ?? 0), 0);
  const linha = (nome, l) => ({ nome, ...contar(l) });
  const areas = [...HABITOS, ...MATERIAS].map((nome) => {
    const l = v.filter((i) => i.area === nome);
    const ate = l.filter((i) => i.data <= hoje);
    return { ...linha(nome, l), previstos: ate.length, semMarcar: ate.filter((i) => !i.status).length, horas: horas(l) };
  });
  const meses = MESES.map((m) => linha(m, v.filter((i) => i.mes === m)));
  const dias = DIAS.slice(1).map((d) => linha(d, v.filter((i) => i.dia === d)));
  const menor = (l) => l.filter((x) => x.cumprido !== null).reduce((m, x) => (!m || x.cumprido < m.cumprido ? x : m), null);
  const maior = (l) => l.filter((x) => x.cumprido !== null).reduce((m, x) => (!m || x.cumprido > m.cumprido ? x : m), null);
  const materias = areas.slice(HABITOS.length);
  return {
    geral: contar(v).cumprido,
    estudos: contar(v.filter((i) => i.tipo === "Estudo")).cumprido,
    academia: areas.find((x) => x.nome === "Academia").cumprido,
    horasEstudadas: horas(v),
    faltaMarcar: areas.reduce((s, x) => s + x.semMarcar, 0),
    areas, meses, dias,
    maisAtencao: menor(materias), vaiMelhor: maior(materias),
    habitoMaisFraco: menor(areas.slice(0, HABITOS.length)), diaMaisDificil: menor(dias),
  };
}

export function situacaoCursos(plano, itens, hoje) {
  const saida = [];
  for (const [area, lista] of Object.entries(prepararCursos(plano.cursos))) {
    const l = itens.filter((i) => i.area === area);
    const feitas = l.filter((i) => i.status === "Feito").reduce((s, i) => s + i.horas, 0);
    let soma = 0;
    const marcos = l.filter((i) => i.status !== "Não feito").map((i) => ({ data: i.data, ate: (soma += i.horas) }));
    for (const c of lista) {
      if (area === "Finanças") {
        const blocos = l.filter((i) => i.curso === c.id);
        const feito = blocos.some((i) => i.status === "Feito");
        const aberto = blocos.some((i) => !i.status);
        saida.push({ ...c, previsao: blocos.at(-1)?.data ?? null, situacao: !feito ? "A fazer" : aberto ? "Fazendo" : "Encerrado" });
      } else {
        saida.push({
          ...c, previsao: marcos.find((m) => m.ate >= c.fim)?.data ?? null, // null = depois do fim do plano
          situacao: feitas >= c.fim ? "Concluído" : feitas > c.inicio ? "Fazendo" : "A fazer",
        });
      }
    }
  }
  return saida;
}
