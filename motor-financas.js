// Motor das finanças: mesmas regras da planilha. Sem dependências.
// Valores em reais. Metade de conta com centavo ímpar dá meio centavo: não arredonde
// no meio da conta, só na tela (use emReais).

const soma = (l, f) => l.reduce((s, x) => s + (f(x) ?? 0), 0);
const centavos = (v) => (Math.sign(v) * Math.round(Number((Math.abs(v) * 100).toFixed(6)))) / 100;
export const emReais = (v) => v == null ? "a confirmar" : centavos(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const minhaParte = (c) => (c.valor ?? 0) * c.minhaParte;
export const parteDaOutra = (c) => c.outraJaContada ? 0 : (c.valor ?? 0) * (1 - c.minhaParte);

const doMes = (f, mes) => f.contas.filter((c) => c.mes === mes);
const mesAnterior = (mes) => { const [a, m] = mes.split("-").map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`; };
const mesSeguinte = (mes) => { const [a, m] = mes.split("-").map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`; };
const mesesEntre = (de, ate) => { const [a, m] = de.split("-").map(Number), [b, n] = ate.split("-").map(Number); return (b - a) * 12 + n - m; };

// Resumo de um mês. Status "Levada" = não foi paga e passou para o mês seguinte.
export function resumoMes(f, mes, hoje) {
  const contas = doMes(f, mes);
  const abertas = contas.filter((c) => c.status === "A pagar");
  return {
    total: soma(contas, (c) => c.valor),
    minhaParte: soma(contas, minhaParte),
    pago: soma(contas.filter((c) => c.status === "Pago"), minhaParte),
    faltaPagar: soma(abertas, minhaParte),
    faltaPagarTudo: soma(abertas, (c) => c.valor), // se a outra pessoa não mandar
    vencido: soma(abertas.filter((c) => c.vencimento && c.vencimento < hoje), minhaParte),
  };
}

// Outra: controle por valor. Saldo anterior + metade das contas + acertos - Pix que ela mandou.
export function contaDaOutra(f, mes) {
  const b = f.outra;
  const primeiro = f.contas.reduce((m, c) => (c.mes < m ? c.mes : m), "9999-12");
  const saldoAnterior = b.saldoAnteriorFixo[mes] ?? (mes <= primeiro ? 0 : contaDaOutra(f, mesAnterior(mes)).falta);
  const parte = soma(doMes(f, mes), parteDaOutra);
  const acertos = soma(b.acertos.filter((a) => a.mes === mes), (a) => a.valor);
  const mandou = soma(b.repasses.filter((r) => r.mes === mes), (r) => r.valor);
  const total = saldoAnterior + parte + acertos;
  return { saldoAnterior, parte, acertos, total, mandou, falta: total - mandou };
}

// 5º dia útil (segunda a sexta), pulando 1º de janeiro. Outros feriados não entram.
export function quintoDiaUtil(mes) {
  const [a, m] = mes.split("-").map(Number);
  for (let d = 1, uteis = 0; ; d++) {
    const s = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
    if (s !== 0 && s !== 6 && !(m === 1 && d === 1) && ++uteis === 5) return `${mes}-${String(d).padStart(2, "0")}`;
  }
}

// Contas previstas de um mês futuro, a partir das que se repetem. Parcelamento para na última.
export function contasPrevistas(f, mes) {
  return f.recorrentes.flatMap((r) => {
    const n = mesesEntre(r.inicio, mes);
    if (n < 0) return [];
    const parcela = r.totalParcelas ? { n: r.proximaParcela + n, total: r.totalParcelas } : null;
    if (parcela && parcela.n > parcela.total) return [];
    return [{ mes, nome: r.nome, categoria: r.categoria, vencimento: `${mes}-${String(r.dia).padStart(2, "0")}`,
      valor: r.valor, minhaParte: r.minhaParte, parcela, status: "A pagar", estimado: !!r.estimado }];
  });
}

// Saldo dia a dia, partindo do saldo real informado em f.saldo.
// Só entra o que ainda não aconteceu: conta paga e dinheiro recebido já estão no saldo.
// outraEmDia: true = desconta só a sua parte; false = você paga tudo sozinho.
export function projetar(f, ateMes, { outraEmDia = true } = {}) {
  const linhas = [];
  const semValor = [];
  const custo = (c) => (outraEmDia ? minhaParte(c) : c.valor);
  const contaNaLista = (c) => {
    if (c.valor == null) semValor.push({ mes: c.mes, nome: c.nome });
    else linhas.push({ data: c.vencimento && c.vencimento > f.saldo.data ? c.vencimento : f.saldo.data, nome: c.nome, valor: -custo(c) });
  };
  f.contas.filter((c) => c.status === "A pagar" && c.mes <= ateMes).forEach(contaNaLista);
  f.entradas.filter((e) => !e.recebido && e.data.slice(0, 7) <= ateMes).forEach((e) => linhas.push({ data: e.data, nome: e.descricao, valor: e.valor }));
  const ultimo = f.contas.reduce((m, c) => (c.mes > m ? c.mes : m), "");
  for (let mes = mesSeguinte(ultimo); mes <= ateMes; mes = mesSeguinte(mes)) {
    contasPrevistas(f, mes).forEach(contaNaLista);
    f.entradasRecorrentes.filter((e) => mes >= e.inicio).forEach((e) => linhas.push({ data: quintoDiaUtil(mes), nome: e.descricao, valor: e.valor }));
  }
  linhas.sort((x, y) => x.data.localeCompare(y.data) || y.valor - x.valor);
  let saldo = f.saldo.valor;
  for (const l of linhas) l.saldo = saldo += l.valor;
  const menor = linhas.reduce((m, l) => (l.saldo < m.saldo ? l : m), { data: f.saldo.data, saldo: f.saldo.valor });
  return { linhas, saldoFinal: saldo, menorSaldo: { data: menor.data, valor: menor.saldo }, semValor };
}

// Gastos do cartão por categoria, do maior para o menor.
export function gastosPorCategoria(f, fatura) {
  const t = {};
  for (const c of f.compras.filter((c) => c.fatura === fatura)) t[c.categoria] = (t[c.categoria] ?? 0) + c.valor;
  return Object.entries(t).map(([categoria, valor]) => ({ categoria, valor: centavos(valor) })).sort((a, b) => b.valor - a.valor);
}
