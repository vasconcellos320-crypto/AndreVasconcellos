// O que muda nas finanças: pagar, receber, virar o mês. As contas em si ficam em motor-financas.js.
// Valores em reais. "outra" é a pessoa que divide as contas; o nome vem do arquivo importado.
import { projetar, contasPrevistas, quintoDiaUtil } from "./motor-financas.js";

const cent = (v) => Math.round(v * 100) / 100;
export const mesSeguinte = (m) => { const [a, n] = m.split("-").map(Number); return n === 12 ? `${a + 1}-01` : `${a}-${String(n + 1).padStart(2, "0")}`; };
const fimDoMes = (m) => { const [a, n] = m.split("-").map(Number); return `${m}-${new Date(Date.UTC(a, n, 0)).getUTCDate()}`; };
const slug = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-");
export const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const ultimoMes = (f) => f.contas.reduce((m, c) => (c.mes > m ? c.mes : m), "");
export const primeiroMes = (f) => f.contas.reduce((m, c) => (c.mes < m ? c.mes : m), "9999-12");

// "1.234,56" -> 1234.56. Devolve null se não for um valor. Aceita zero e negativo só quando pedido.
export function lerValor(texto, { livre = false } = {}) {
  let t = String(texto).replace(/[R$\s]/g, "");
  if (t.includes(",") || /^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replaceAll(".", "").replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return livre || Number(t) > 0 ? Number(t) : null;
}

export function validarFinancas(f) {
  try {
    if (![f.contas, f.recorrentes, f.entradas, f.entradasRecorrentes, f.compras, f.cartoes, f.quandoPuder, f.outra.repasses, f.outra.acertos, f.saldo.contas].every(Array.isArray)) return false;
    if (!f.contas.length || !f.contas.every((c) => c.id && /^\d{4}-\d{2}$/.test(c.mes) && (c.valor === null || Number.isFinite(c.valor)) && Number.isFinite(c.minhaParte))) return false;
    if (typeof f.pessoas.outra !== "string") return false;
    return Number.isFinite(projetar(f, ultimoMes(f)).saldoFinal);
  } catch { return false; }
}

// Entradas e compras vindas da planilha não têm id.
export function prepararFinancas(f) {
  for (const l of [f.entradas, f.compras, f.quandoPuder, f.outra.repasses, f.outra.acertos]) for (const x of l) x.id ??= novoId();
  return f;
}

function mexerNoSaldo(f, banco, valor, hoje) {
  const c = f.saldo.contas.find((x) => x.nome === banco);
  if (!c || !valor) return;
  c.valor = cent(c.valor + valor);
  f.saldo.valor = cent(f.saldo.contas.reduce((s, x) => s + x.valor, 0));
  if (hoje > f.saldo.data) f.saldo.data = hoje;
}

// banco vazio = o saldo já foi atualizado à mão, então não desconta de novo.
export function pagarConta(f, id, { valor, data, banco = "" }, hoje) {
  const c = f.contas.find((x) => x.id === id);
  if (!c || c.status !== "A pagar") return;
  c.baixa = { data, banco, antes: c.valor, estimado: !!c.estimado };
  Object.assign(c, { valor, status: "Pago", estimado: false });
  mexerNoSaldo(f, banco, -valor, hoje);
}
export function desfazerPagamento(f, id, hoje) {
  const c = f.contas.find((x) => x.id === id);
  if (!c || c.status !== "Pago") return;
  if (c.baixa) {
    mexerNoSaldo(f, c.baixa.banco, c.valor, hoje);
    c.valor = c.baixa.antes;
    c.estimado = c.baixa.estimado;
    delete c.baixa;
  }
  c.status = "A pagar";
}

export function lancarPix(f, { valor, data, mes, banco = "" }, hoje) {
  f.outra.repasses.push({ id: novoId(), mes, data, valor, banco, app: true });
  mexerNoSaldo(f, banco, valor, hoje);
}
export function removerPix(f, id, hoje) {
  const r = f.outra.repasses.find((x) => x.id === id);
  if (!r) return;
  mexerNoSaldo(f, r.banco, -r.valor, hoje);
  f.outra.repasses = f.outra.repasses.filter((x) => x !== r);
}

export function receber(f, id, { valor, banco = "" }, hoje) {
  const e = f.entradas.find((x) => x.id === id);
  if (!e || e.recebido) return;
  e.baixa = { banco, antes: e.valor };
  Object.assign(e, { valor, recebido: true, aConfirmar: false });
  mexerNoSaldo(f, banco, valor, hoje);
}
export function desfazerRecebimento(f, id, hoje) {
  const e = f.entradas.find((x) => x.id === id);
  if (!e?.recebido) return;
  if (e.baixa) { mexerNoSaldo(f, e.baixa.banco, -e.valor, hoje); e.valor = e.baixa.antes; delete e.baixa; }
  e.recebido = false;
}

export function lancarGasto(f, { banco = "", ...gasto }, hoje) {
  f.compras.push({ id: novoId(), parcela: null, banco, ...gasto });
  mexerNoSaldo(f, banco, -gasto.valor, hoje);
}
export function removerGasto(f, id, hoje) {
  const g = f.compras.find((x) => x.id === id);
  if (!g) return;
  mexerNoSaldo(f, g.banco, g.valor, hoje);
  f.compras = f.compras.filter((x) => x !== g);
}

// Compras feitas nos cartões durante o mês, pela data da compra (não pela fatura), somando todos os cartões.
// Juros, atraso e créditos da fatura não são compra. limiteCartoes vem do arquivo; é só alerta, nunca bloqueia.
const NAO_E_COMPRA = ["Juros e multas", "Fatura anterior em atraso", "Créditos na fatura"];
export function cartoesNoMes(f, mes) {
  const compras = f.compras.filter((c) => c.data?.startsWith(mes) && c.valor > 0 && !NAO_E_COMPRA.includes(c.categoria) && f.cartoes.some((k) => k.nome === c.cartao))
    .sort((a, b) => b.data.localeCompare(a.data));
  const total = cent(compras.reduce((s, c) => s + c.valor, 0)), limite = f.limiteCartoes ?? null;
  return { compras, total, limite, chegou: limite !== null && total >= limite,
    porCartao: f.cartoes.map((k) => ({ nome: k.nome, total: cent(compras.filter((c) => c.cartao === k.nome).reduce((s, c) => s + c.valor, 0)) })) };
}

const criarMes = (f, mes) => contasPrevistas(f, mes).map((c) => ({ id: `${mes}-${slug(c.nome)}`, detalhe: null, ...c }));

// Para olhar um mês que ainda não chegou, sem gravar nada.
export function comPrevistas(f, ate) {
  const contas = [...f.contas];
  for (let m = mesSeguinte(ultimoMes(f)); m <= ate; m = mesSeguinte(m)) contas.push(...criarMes(f, m));
  return { ...f, contas };
}

// Chegou mês novo: cria as contas dele e leva as que ficaram sem pagar.
export function virarMes(f, mesHoje) {
  let mudou = false;
  for (let m = mesSeguinte(ultimoMes(f)); m <= mesHoje; m = mesSeguinte(m)) {
    const levadas = f.contas.filter((c) => c.status === "A pagar" && c.mes < m).map((c) => {
      const nova = { ...c, id: `${c.id}-levada-${m}`, mes: m, outraJaContada: true, atrasadaDe: c.atrasadaDe ?? c.mes };
      Object.assign(c, { status: "Levada", levadaPara: m });
      return nova;
    });
    f.contas.push(...levadas, ...criarMes(f, m));
    for (const e of f.entradasRecorrentes) if (e.inicio <= m) f.entradas.push({ id: novoId(), data: quintoDiaUtil(m), descricao: e.descricao, valor: e.valor, recebido: false, aConfirmar: true });
    mudou = true;
  }
  return mudou;
}

// As duas previsões. Se você já pagou a parte da outra pessoa (ou ela já adiantou), a diferença
// ainda vai voltar (ou deixar de vir), e entra no cenário em que ela está em dia.
export function previsoes(f, ate, hoje) {
  const base = { ...f, saldo: { ...f.saldo, data: hoje > f.saldo.data ? hoje : f.saldo.data } };
  const adiantado = f.contas.filter((c) => c.baixa).reduce((s, c) => s + c.valor * (1 - c.minhaParte), 0)
    - f.outra.repasses.filter((r) => r.app).reduce((s, r) => s + r.valor, 0);
  const emDia = projetar(base, ate);
  if (Math.abs(adiantado) > 0.004) {
    const data = fimDoMes(base.saldo.data.slice(0, 7));
    const linhas = [...emDia.linhas, { data, nome: `Acerto com ${f.pessoas.outra}`, valor: adiantado }].sort((a, b) => a.data.localeCompare(b.data));
    let s = base.saldo.valor;
    let menor = { data: base.saldo.data, valor: s };
    for (const l of linhas) { l.saldo = s += l.valor; if (s < menor.valor) menor = { data: l.data, valor: s }; }
    Object.assign(emDia, { linhas, saldoFinal: s, menorSaldo: menor });
  }
  const sozinho = projetar(base, ate, { outraEmDia: false });
  const acaba = (p) => p.linhas.find((l) => l.saldo < -0.004)?.data ?? null;
  return { inicio: base.saldo.data, emDia: { ...emDia, acaba: acaba(emDia) }, sozinho: { ...sozinho, acaba: acaba(sozinho) } };
}

// Igual ao Painel de Gastos: sua parte das contas, com a fatura aberta nas compras de cada categoria.
export function gastosDoMes(f, mes) {
  const t = {};
  const soma = (cat, v) => { if (v) t[cat] = (t[cat] ?? 0) + v; };
  const compras = f.compras.filter((c) => c.fatura === mes);
  let fatura = 0;
  for (const c of f.contas.filter((x) => x.mes === mes && x.status !== "Levada")) {
    const v = (c.valor ?? 0) * c.minhaParte;
    if (c.categoria === "Cartão") fatura += v; else soma(c.categoria, v);
  }
  for (const c of compras) soma(c.categoria, c.valor);
  const listado = compras.filter((c) => f.cartoes.some((k) => k.nome === c.cartao)).reduce((s, c) => s + c.valor, 0);
  if (fatura - listado > 0.004) soma("Cartão, sem detalhe", fatura - listado);
  const categorias = Object.entries(t).map(([nome, valor]) => ({ nome, valor })).filter((c) => c.valor > 0.004).sort((a, b) => b.valor - a.valor);
  return { total: Object.values(t).reduce((s, v) => s + v, 0), categorias, compras,
    entrou: f.entradas.filter((e) => e.data.startsWith(mes)).reduce((s, e) => s + e.valor, 0) };
}

export const vencendo = (f, ate) => f.contas.filter((c) => c.status === "A pagar" && c.vencimento && c.vencimento <= ate);

// Repete uma entrada nos meses seguintes, até o mês escolhido (incluído). Se o mês já tem a mesma entrada, só acerta o valor.
export function repetirEntrada(f, e, ate) {
  const dia = Number(e.data.slice(8));
  for (let m = mesSeguinte(e.data.slice(0, 7)); m <= ate; m = mesSeguinte(m)) {
    const ultimo = Number(fimDoMes(m).slice(8));
    const data = `${m}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
    const ja = f.entradas.find((x) => x.descricao === e.descricao && x.data.startsWith(m));
    if (!ja) f.entradas.push({ id: novoId(), descricao: e.descricao, valor: e.valor, data, recebido: false, aConfirmar: false });
    else if (!ja.recebido) Object.assign(ja, { valor: e.valor, data });
  }
}

// Distribui o que a outra pessoa mandou, item por item, na ordem da lista. Item negativo é crédito e soma ao que ela mandou.
export function abaterPix(itens, mandou) {
  let resto = mandou - itens.reduce((s, i) => s + Math.min(0, i.valor), 0);
  return itens.map((i) => {
    const pago = Math.min(Math.max(0, i.valor), Math.max(0, resto));
    resto -= pago;
    const falta = Math.max(0, i.valor) - pago;
    return { ...i, pago, falta, situacao: falta < 0.005 ? "quitado" : pago > 0.004 ? "parcial" : "aberto" };
  });
}

// Finanças em ordem no mês, de 0 a 1: contas pagas entre as que já venceram ou foram pagas, e gastos dentro do que entra.
export function saudeFinanceira(f, hoje) {
  const mes = hoje.slice(0, 7), l = f.contas.filter((c) => c.mes === mes && c.status !== "Levada");
  const pagas = l.filter((c) => c.status === "Pago").length;
  const vencidas = l.filter((c) => c.status === "A pagar" && c.vencimento && c.vencimento < hoje).length;
  const g = gastosDoMes(f, mes);
  return { contas: pagas + vencidas ? pagas / (pagas + vencidas) : null, gastos: g.entrou && g.total ? Math.min(1, g.entrou / g.total) : null };
}

// Entradas novas do arquivo que ainda não estão no app. Mesmo nome no mesmo mês é a mesma entrada, mesmo que ele a tenha lançado à mão.
export const entradasQueFaltam = (f, arquivo) => arquivo.entradas.filter((n) => n.nova && !f.entradas.some((e) => e.id === n.id
  || (e.data.slice(0, 7) === n.data.slice(0, 7) && e.descricao.trim().toLowerCase() === n.descricao.toLowerCase())));
