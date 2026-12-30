// Telas de finanças. "u" traz o que é comum ao app (estado, datas, janelas).
import * as F from "./financas.js";
import { contaDaOutra, minhaParte, parteDaOutra, emReais, quintoDiaUtil } from "./motor-financas.js";

export function criarFinancas(u) {
  const { h, dataBR, opcoes, abrirJanela, recado } = u;
  const f = () => u.estado.financas;
  const nome = () => h(f().pessoas.outra);
  const dm = (iso) => dataBR(iso).slice(0, 5);
  const valorTexto = (v) => (v == null ? "" : v.toFixed(2).replace(".", ","));
  const bancos = (texto) => opcoes([...f().saldo.contas.map((c) => [c.nome, c.nome]), ["", texto]], f().saldo.contas[0]?.nome);
  const mesNome = (m) => u.MESES[m.slice(5) - 1];
  const numero = (v) => `<strong class="valor" data-valor="${v}">${emReais(v)}</strong>`;

  const semDados = () => `<h1>Finanças</h1><p>Suas contas ainda não estão neste aparelho.</p>
    <p class="fraco">Envie o arquivo <strong>meus-dados.json</strong>, que traz a rotina e as finanças juntas. Ele fica só aqui.</p>
    <div class="botoes"><button class="forte" data-acao="importar">Enviar arquivo</button></div>`;

  // ---------- Peças no formato da planilha ----------
  const num = (v) => (v == null ? "a confirmar" : emReais(v).replace("R$", "").trim());
  const soma = (l, fn = (x) => x.valor ?? 0) => l.reduce((s, x) => s + fn(x), 0);
  // Quadro do topo: título e valor, como as células de resumo da planilha.
  const quadro = (titulo, v, { nota = "", tom = "", botao = "" } = {}) => `<div class="celula ${tom}"><span>${titulo}</span>${typeof v === "number" ? numero(v) : `<strong class="valor">${v}</strong>`}${nota ? `<small>${nota}</small>` : ""}${botao}</div>`;
  // colunas: [título, "n" para número]; linhas: listas de células já em HTML; a primeira célula fica fixa ao rolar.
  function tabela(titulo, colunas, linhas, pe = []) {
    const cel = (l, tipo) => l.map((c, i) => (i ? `<td class="${colunas[i][1] ?? ""}">${c}</td>` : `<${tipo} scope="row">${c}</${tipo}>`)).join("");
    return `<div class="rolagem"><table class="planilha"><caption class="so-leitor">${titulo}</caption>
      <thead><tr>${colunas.map((c) => `<th scope="col" class="${c[1] ?? ""}">${c[0]}</th>`).join("")}</tr></thead>
      <tbody>${linhas.map((l) => `<tr class="${l.classe ?? ""}">${cel(l, "th")}</tr>`).join("")}</tbody>
      ${pe.length ? `<tfoot>${pe.map((l) => `<tr>${cel(l, "th")}</tr>`).join("")}</tfoot>` : ""}</table></div>`;
  }
  const com$ = (lista, classe) => Object.assign(lista, { classe });
  const abre = (acao, id, texto) => `<button class="texto" data-acao="${acao}" data-id="${h(id)}">${texto}</button>`;
  const gravada = (c) => f().contas.includes(c);
  const vencida = (c) => c.status === "A pagar" && !!c.vencimento && c.vencimento < u.hoje;
  const diasDe = (de, ate) => Math.round((Date.parse(ate) - Date.parse(de)) / 86400000);
  const falta = (c) => {
    const n = diasDe(u.hoje, c.vencimento);
    return n < 0 ? `há ${-n} ${n === -1 ? "dia" : "dias"}` : n === 0 ? "hoje" : n === 1 ? "amanhã" : `em ${n} dias`;
  };
  function status(c) {
    if (c.status === "Levada") return `<span class="fraco">Passou de mês</span>`;
    if (!gravada(c)) return `<span class="fraco">Previsto</span>`;
    const [texto, tom] = c.status === "Pago" ? ["Pago", "pago"] : vencida(c) ? ["Vencida", "vencida"] : ["A pagar", ""];
    return `<button class="status ${tom}" data-acao="pagar" data-id="${h(c.id)}" aria-label="${h(c.nome)}: ${texto}. ${c.status === "Pago" ? "Desfazer" : "Marcar como paga"}">${texto}</button>`;
  }
  function doMes(v, mes) {
    const todas = v.contas.filter((c) => c.mes === mes).sort((a, b) => (a.vencimento ?? "9").localeCompare(b.vencimento ?? "9"));
    const contas = todas.filter((c) => c.status !== "Levada");
    return { todas, contas, abertas: contas.filter((c) => c.status === "A pagar"), pagas: contas.filter((c) => c.status === "Pago") };
  }

  // Tenho + vai entrar + a outra pessoa manda - contas = sobra. Sai das mesmas linhas, então sempre fecha.
  function contaDoMes(mes) {
    const p = F.previsoes(f(), mes, u.hoje);
    // Enquanto não há conta ou entrada antes deste mês, o ponto de partida é o saldo real do banco.
    const antes = p.sozinho.linhas.some((l) => l.data < `${mes}-01`) ? p.emDia.linhas.filter((l) => l.data < `${mes}-01`) : [];
    const linhas = p.sozinho.linhas.filter((l) => l.data.startsWith(mes));
    const tenho = antes.length ? antes.at(-1).saldo : f().saldo.valor;
    const entra = soma(linhas.filter((l) => l.valor > 0)), contas = -soma(linhas.filter((l) => l.valor < 0));
    const sobra = p.emDia.saldoFinal;
    return { tenho, real: !antes.length, entra, contas, sobra, manda: sobra - tenho - entra + contas, semEla: p.sozinho.saldoFinal };
  }

  // Colunas por semana do mês: embaixo o que já foi pago, em cima o que falta.
  function porSemana(contas, mes) {
    const fim = Number(u.ultimoDiaDoMes(`${mes}-01`).slice(8));
    const faixas = [["1 a 7", 1, 7], ["8 a 14", 8, 14], ["15 a 21", 15, 21], [`22 a ${fim}`, 22, 31]].map(([nomeF, de, ate]) => [nomeF, contas.filter((c) => c.vencimento?.startsWith(mes) && Number(c.vencimento.slice(8)) >= de && Number(c.vencimento.slice(8)) <= ate)]);
    const antes = contas.filter((c) => c.vencimento && c.vencimento < `${mes}-01`);
    if (antes.length) faixas.unshift(["Antes", antes]);
    const maior = Math.max(1, ...faixas.map(([, l]) => soma(l))), passo = 320 / faixas.length, larg = 40;
    return `<svg class="colunas semanas" viewBox="0 0 320 150" role="img" aria-label="${faixas.map(([n, l]) => `${n}: ${emReais(soma(l))}`).join("; ")}">${faixas.map(([n, l], i) => {
      const x = i * passo + (passo - larg) / 2, total = soma(l), pago = soma(l.filter((c) => c.status === "Pago"));
      const alt = (total / maior) * 98, ap = total ? (pago / total) * alt : 0, topo = 124 - alt;
      return `${alt - ap > 1 ? `<rect class="aberta" x="${x}" y="${topo}" width="${larg}" height="${alt - ap - (ap > 1 ? 2 : 0)}" rx="6"/>` : ""}${ap > 1 ? `<rect class="paga" x="${x}" y="${124 - ap}" width="${larg}" height="${ap}" rx="6"/>` : ""}
        <text class="v" x="${x + larg / 2}" y="${topo - 7}">${Math.round(total).toLocaleString("pt-BR")}</text><text x="${x + larg / 2}" y="143">${n}</text>`;
    }).join("")}</svg><p class="chave"><span class="luz paga">Pago</span><span class="luz aberta">Falta pagar</span></p>`;
  }

  // ---------- Resumo ----------
  function telaResumo() {
    const mes = u.mes, v = F.comPrevistas(f(), mes), m = doMes(v, mes), limite = u.somarDias(u.hoje, 7);
    const venc = m.abertas.filter(vencida);
    const logo = m.abertas.filter((c) => !vencida(c) && c.vencimento && c.vencimento <= limite);
    const depois = m.abertas.filter((c) => !venc.includes(c) && !logo.includes(c));
    const grupos = [["Pagas", m.pagas, "g-pago"], ["Vencem em 7 dias", logo, "g-logo"], ["Vencem depois", depois, "g-depois"], ["Vencidas", venc, "g-vencida"]];
    const total = soma(m.contas), pago = soma(m.pagas), pct = total ? Math.round((pago / total) * 100) : 0;
    // Medidor: 40 traços em arco, cada um com a cor do grupo que ocupa aquele pedaço do valor.
    const tracos = Array.from({ length: 40 }, (_, i) => {
      let ate = 0;
      const g = total ? grupos.find(([, l]) => (ate += soma(l) / total) > (i + 0.5) / 40) : null;
      const ang = ((135 + (i * 270) / 39) * Math.PI) / 180, p = (raio) => [60 + raio * Math.cos(ang), 60 + raio * Math.sin(ang)].map((n) => n.toFixed(1));
      const [x1, y1] = p(44), [x2, y2] = p(56);
      return `<line class="${g?.[2] ?? ""}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    }).join("");
    const proximas = [...venc, ...logo, ...depois].slice(0, 6);
    const ultimas = [...m.pagas].sort((a, b) => (b.baixa?.data ?? b.vencimento ?? "").localeCompare(a.baixa?.data ?? a.vencimento ?? "")).slice(0, 6);
    const deve = contaDaOutra(v, mes).falta;
    const c = mes >= u.hoje.slice(0, 7) ? contaDoMes(mes) : null;
    return `${u.topoMes()}
      <section class="saldo"><span>Tenho na conta</span>${numero(f().saldo.valor)}<small>atualizado em ${dm(f().saldo.data)}</small><button class="leve" data-acao="saldo">Corrigir</button>
        <dl>${c ? `<div><dt>Vou receber</dt><dd>${emReais(c.entra)}</dd></div><div><dt>Vou pagar</dt><dd>${emReais(c.contas)}</dd></div>` : ""}
        <div><dt>${nome()} ${deve < -0.004 ? "adiantou" : "me deve"}</dt><dd>${emReais(Math.abs(deve))}</dd></div>
        ${c ? `<div><dt>${c.sobra < -0.004 ? "Vai faltar" : "Deve sobrar"}</dt><dd class="${c.sobra < -0.004 ? "alerta" : ""}">${emReais(Math.abs(c.sobra))}</dd></div>` : ""}</dl></section>
      ${m.contas.length ? `<section class="painel"><div class="medidor"><svg viewBox="0 0 120 112" role="img" aria-label="${pct}% do valor já foi pago">${tracos}<text x="60" y="66">${pct}%</text><text x="60" y="82" class="leg">pago</text></svg>
        <div><span>Falta pagar</span>${numero(soma(m.abertas))}<small>${m.pagas.length} de ${m.contas.length} contas pagas</small></div></div>
        <ul class="grupos">${grupos.map(([t, l, cor]) => `<li class="${cor}"><span>${t}</span><small>${l.length === 1 ? "1 conta" : `${l.length} contas`}</small><b>${emReais(soma(l))}</b></li>`).join("")}</ul></section>
      <section class="painel"><h2>Quanto vence em cada semana</h2>${porSemana(m.contas, mes)}</section>` : `<p>Nenhuma conta neste mês.</p>`}
      <div class="lado-a-lado"><section><h2>${venc.length ? "Contas vencidas e a vencer" : "Contas a vencer"}</h2>${proximas.length ? tabela("Contas a vencer", [["Conta"], ["Vence"], ["Valor", "n"], ["Status"]],
        proximas.map((k) => [h(k.nome), k.vencimento ? `${dm(k.vencimento)}<small>${falta(k)}</small>` : "sem data", num(k.valor), status(k)])) : `<p class="fraco">Nenhuma conta para pagar.</p>`}
        ${m.abertas.length > proximas.length ? `<button class="leve" data-acao="aba" data-aba="financas">Ver todas as ${m.abertas.length}</button>` : ""}</section>
      <section><h2>Contas pagas</h2>${ultimas.length ? tabela("Contas pagas", [["Conta"], ["Data"], ["Valor", "n"], ["Status"]],
        ultimas.map((k) => [h(k.nome), dm(k.baixa?.data ?? k.vencimento ?? "") || "sem data", num(k.valor), status(k)])) : `<p class="fraco">Nenhuma conta paga em ${mesNome(mes)} ainda.</p>`}</section></div>`;
  }

  // ---------- Contas do mês ----------
  function telaMes() {
    const mes = u.mes, v = F.comPrevistas(f(), mes), m = doMes(v, mes), deve = contaDaOutra(v, mes).falta;
    const minha = (l) => soma(l, minhaParte);
    const entradas = f().entradas.filter((e) => e.data.startsWith(mes)).sort((a, b) => a.data.localeCompare(b.data));
    // Mês que ainda não abriu: mostra também a entrada que se repete, como prevista.
    if (mes > F.ultimoMes(f())) entradas.push(...f().entradasRecorrentes.filter((e) => e.inicio <= mes).map((e) => ({ descricao: e.descricao, valor: e.valor, data: quintoDiaUtil(mes), prevista: true })));
    entradas.sort((a, b) => a.data.localeCompare(b.data));
    const c = mes >= u.hoje.slice(0, 7) ? contaDoMes(mes) : null;
    const linhas = m.todas.map((k) => {
      const vence = !k.vencimento ? "" : vencida(k) ? `<span class="alerta">venceu ${dm(k.vencimento)}</span>` : `vence ${dm(k.vencimento)}`;
      const nota = [vence, k.parcela && k.parcela.total > 1 ? `parcela ${k.parcela.n}/${k.parcela.total}` : ""].filter(Boolean).join(", ");
      const texto = h(k.nome) + (nota ? `<small>${nota}</small>` : "");
      return com$([gravada(k) ? abre("conta", k.id, texto) : texto,
        num(k.valor), k.valor == null ? "" : num(minhaParte(k)), status(k)], k.status === "Pago" ? "pago" : k.status === "Levada" ? "levada" : "");
    });
    const pe = (t, l) => [t, num(soma(l)), num(minha(l)), ""];
    const fecho = (sinal, t, val, extra = "") => `<div><dt><b>${sinal}</b>${t}${extra}</dt><dd>${emReais(val)}</dd></div>`;
    return `${u.topoMes()}
      <div class="quadros">
        ${quadro("Total das contas", soma(m.contas))}${quadro("Minha parte", minha(m.contas))}${quadro("Já pago", minha(m.pagas))}
        ${quadro("Falta pagar", minha(m.abertas), { tom: "vermelho", nota: "minha parte" })}${quadro("Vencido", minha(m.abertas.filter(vencida)))}
        ${quadro(deve < -0.004 ? `${nome()} adiantou` : `${nome()} me deve`, Math.abs(deve))}</div>
      <div class="titulo"><h2>Contas</h2><button class="forte" data-acao="conta">Adicionar conta</button></div>
      <p class="fraco">Toque em A pagar quando pagar. Toque no nome para ver e editar.</p>
      ${m.todas.length ? tabela("Contas do mês", [["Conta"], ["Total", "n"], ["Minha parte", "n"], ["Status"]],
        linhas, [pe("Total", m.contas), pe("Falta pagar", m.abertas)]) : `<p>Nenhuma conta neste mês.</p>`}
      <div class="lado-a-lado"><section><div class="titulo"><h2>Entradas</h2><button data-acao="entrada">Adicionar entrada</button></div>
      ${entradas.length ? tabela("Entradas", [["Entrada"], ["Data"], ["Valor", "n"], ["Status"]], entradas.map((e) => com$([e.prevista ? h(e.descricao) : abre("entrada", e.id, h(e.descricao)), dm(e.data), num(e.valor),
        e.prevista ? `<span class="fraco">Previsto</span>` : `<button class="status ${e.recebido ? "pago" : ""}" data-acao="receber" data-id="${h(e.id)}" aria-label="${h(e.descricao)}: ${e.recebido ? "Recebido. Desfazer" : "A receber. Marcar como recebido"}">${e.recebido ? "Recebido" : "A receber"}</button>`], e.recebido ? "pago" : ""))) : `<p class="fraco">Nenhuma entrada neste mês.</p>`}</section>
      ${c ? `<section><h2>Fechamento do mês</h2><dl class="soma">
        ${fecho("+", c.real ? "Tenho na conta" : "Sobra do mês anterior", c.tenho, c.real ? ` <button class="leve" data-acao="saldo">Corrigir</button>` : "")}
        ${fecho("+", "Entradas que faltam cair", c.entra)}
        ${fecho("−", "Contas que faltam pagar", c.contas)}
        ${Math.abs(c.manda) > 0.004 ? fecho(c.manda < 0 ? "−" : "+", c.manda < 0 ? `${nome()} já adiantou` : `${nome()} ainda manda`, Math.abs(c.manda)) : ""}
        <div class="total"><dt><b>=</b>Sobra com ${nome()}</dt><dd class="${c.sobra < -0.004 ? "alerta" : ""}">${emReais(c.sobra)}</dd></div>
        <div><dt><b>=</b>Sobra sem ${nome()}</dt><dd class="${c.semEla < -0.004 ? "alerta" : ""}">${emReais(c.semEla)}</dd></div></dl></section>` : ""}</div>`;
  }

  // ---------- Quem divide as contas ----------
  function telaOutra() {
    const mes = u.mes, v = F.comPrevistas(f(), mes), c = contaDaOutra(v, mes);
    const pix = f().outra.repasses.filter((r) => r.mes === mes);
    const acertos = f().outra.acertos.filter((a) => a.mes === mes);
    const contas = doMes(v, mes).contas.filter((k) => parteDaOutra(k));
    // Os Pix quitam na ordem: saldo do mês anterior, contas por vencimento e acertos.
    const itens = F.abaterPix([
      ...(Math.abs(c.saldoAnterior) > 0.004 ? [{ nome: "Saldo do mês anterior", valor: c.saldoAnterior }] : []),
      ...contas.map((k) => ({ nome: h(k.nome), nota: k.vencimento ? `vence ${dm(k.vencimento)}` : "", total: k.valor, valor: parteDaOutra(k) })),
      ...acertos.map((a) => ({ nome: abre("excluir-acerto", a.id, `Acerto: ${h(a.descricao)}`), valor: a.valor })),
    ], c.mandou);
    const linhas = itens.map((i) => [i.nome + (i.nota ? `<small>${i.nota}</small>` : ""), i.total == null ? "" : num(i.total), num(i.valor),
      i.valor < 0 ? "" : `<span class="luz ${i.situacao}">${i.situacao === "quitado" ? "Pago" : num(i.falta)}</span>`]);
    return `${u.topoMes()}
      <div class="quadros">${quadro(`Parte de ${nome()}`, c.total)}${quadro("Já mandou", c.mandou)}
        ${quadro(c.falta < -0.004 ? "Mandou a mais" : `Falta ${nome()} mandar`, Math.abs(c.falta), { tom: c.falta > 0.004 ? "vermelho" : "" })}</div>
      <div class="lado-a-lado"><section><div class="titulo"><h2>Pix de ${nome()}</h2><button class="forte" data-acao="pix">Lançar Pix</button></div>
      ${pix.length ? tabela("Pix recebidos", [["Data"], ["Valor", "n"], [""]], pix.map((r) => [r.data ? dataBR(r.data) : "Sem data", num(r.valor), `<button class="leve" data-acao="excluir-pix" data-id="${h(r.id)}">Excluir</button>`]), [["Total", num(c.mandou), ""]])
        : `<p class="fraco">Nenhum Pix em ${mesNome(mes)}. Lance aqui cada valor que chegar.</p>`}</section>
      <section><div class="titulo"><h2>Contas divididas</h2><button data-acao="acerto">Lançar acerto</button></div>
      <p class="chave"><span class="luz quitado">Pago</span><span class="luz parcial">Parte paga</span><span class="luz aberto">Não pago</span></p>
      ${tabela("Contas divididas", [["Conta"], ["Total", "n"], [`Parte ${nome()}`, "n"], ["Falta", "n"]], linhas, [["Total", "", num(c.total), num(Math.max(0, c.falta))]])}</section></div>`;
  }

  // ---------- Gastos ----------
  // Compras de todos os cartões no mês e o alerta. Só avisa: dá para lançar acima do limite.
  function painelCartoes() {
    const c = F.cartoesNoMes(f(), u.mes);
    const nota = c.limite === null ? "Sem alerta definido." : c.chegou ? `Atenção: você chegou ao limite de ${emReais(c.limite)}.${c.total > c.limite ? ` Passou ${emReais(c.total - c.limite)}.` : ""}` : `Faltam ${emReais(c.limite - c.total)} para o alerta de ${emReais(c.limite)}.`;
    return `<section class="painel cartoes${c.chegou ? " chegou" : ""}"><h2>Cartões em ${mesNome(u.mes)}</h2>${numero(c.total)}
      ${c.limite === null ? "" : `<progress max="${c.limite}" value="${Math.min(c.total, c.limite)}" aria-label="Gasto nos cartões"></progress>`}
      <p class="${c.chegou ? "alerta" : "fraco"}">${nota}</p>
      <ul>${c.porCartao.map((k) => `<li><span>${h(k.nome)}</span><b>${emReais(k.total)}</b></li>`).join("")}</ul>
      <div class="botoes"><button class="forte" data-acao="compra-cartao">Lançar compra</button><button class="leve" data-acao="limite-cartoes">Mudar alerta</button></div>
      ${c.compras.length ? `<details><summary>Ver as compras (${c.compras.length})</summary>${tabela("Compras nos cartões", [["Compra"], ["Data"], ["Valor", "n"]], c.compras.map((x) => [abre("excluir-gasto", x.id, `${h(x.descricao)}<small>${h(x.cartao)}</small>`), dm(x.data), num(x.valor)]), [["Total", "", num(c.total)]])}</details>` : ""}</section>`;
  }
  function janelaLimite() {
    abrirJanela("Alerta dos cartões", `<p class="fraco">O app avisa quando as compras do mês, somando todos os cartões, chegarem a este valor. Nada é bloqueado. Deixe vazio para não avisar.</p>${campoValor(f().limiteCartoes, "Avisar em", "")}`,
      (d) => {
        const valor = d.valor.trim() ? F.lerValor(d.valor) : null;
        if (d.valor.trim() && !valor) return ERRO;
        f().limiteCartoes = valor;
        u.mudou();
      });
  }
  function telaGastos() {
    const g = F.gastosDoMes(F.comPrevistas(f(), u.mes), u.mes), x = f();
    const pct = (n) => `${Math.round(n * 100)}%`;
    const comprasDe = (cat) => soma(g.compras.filter((c) => c.categoria === cat));
    const linhas = g.categorias.map((c) => { const k = comprasDe(c.nome); return [h(c.nome), num(c.valor - k), num(k), num(c.valor), pct(c.valor / g.total)]; });
    const creditos = g.total - soma(g.categorias);
    if (creditos < -0.004) linhas.push(["Créditos na fatura", num(0), num(creditos), num(creditos), ""]);
    const compras = soma(g.compras);
    return `${u.topoMes()}
      ${painelCartoes()}
      <div class="quadros">${quadro("Entrou no mês", g.entrou)}${quadro("Total de gastos", g.total, { tom: "vermelho" })}
        ${quadro("Quanto do que entrou", g.entrou ? pct(g.total / g.entrou) : "sem entrada")}${quadro("Onde mais gasto", h(g.categorias[0]?.nome ?? "nada ainda"), { nota: g.categorias[0] ? emReais(g.categorias[0].valor) : "" })}</div>
      <div class="titulo"><h2>Gastos por categoria</h2><button class="forte" data-acao="gasto">Adicionar gasto</button></div>
      ${g.categorias.length ? `<ul class="barras painel">${g.categorias.slice(0, 5).map((k) => `<li><span>${h(k.nome)}</span><b>${pct(k.valor / g.total)}</b><progress max="${g.categorias[0].valor}" value="${k.valor}" aria-label="${h(k.nome)}: ${emReais(k.valor)}"></progress></li>`).join("")}</ul>` : ""}
      ${linhas.length ? tabela("Gastos por categoria", [["Categoria"], ["Contas", "n"], ["Compras", "n"], ["Total", "n"], ["%", "n"]], linhas, [["Total", num(g.total - compras), num(compras), num(g.total), "100%"]]) : ""}
      <h2>Cartões</h2>${tabela("Cartões", [["Cartão"], ["Vence", "n"], ["Limite", "n"], ["Usado", "n"], ["Livre", "n"]], x.cartoes.map((k) => [abre("cartao", k.nome, h(k.nome)), `dia ${k.vencimento}`, num(k.limite), num(k.usado), num(Math.max(0, k.limite - k.usado))]))}
      ${g.compras.length ? `<h2>Compras (${g.compras.length})</h2>${tabela("Compras", [["Compra"], ["Data"], ["Valor", "n"], ["Categoria"], ["Pago com"], ["Parcela", "n"]],
        [...g.compras].sort((a, b) => (b.data ?? "").localeCompare(a.data ?? "")).map((c) => [abre("excluir-gasto", c.id, h(c.descricao)), c.data ? dm(c.data) : "", num(c.valor), h(c.categoria), h(c.cartao), c.parcela && c.parcela.total > 1 ? `${c.parcela.n}/${c.parcela.total}` : ""]), [["Total", "", num(compras), "", "", ""]])}` : `<p class="fraco">As compras de cartão deste mês ainda não foram lançadas uma a uma.</p>`}
      ${x.dividas?.length ? `<h2>Dívidas</h2>${tabela("Dívidas", [["Dívida"], ["Saldo devedor", "n"], ["Parcelas", "n"], ["Termina em"]], x.dividas.map((d) => [h(d.nome), num(d.saldoDevedor), d.totalParcelas, dataBR(d.fim)]))}` : ""}
      ${x.quitadas?.length ? `<details><summary>Já quitadas (${x.quitadas.length})</summary>${tabela("Já quitadas", [["Dívida"], ["Valor", "n"], ["Observação"]], x.quitadas.map((q) => [h(q.nome), q.valor == null ? "quitada" : num(q.valor), h(q.obs)]))}</details>` : ""}
      ${x.protestos?.length ? `<details><summary>Protestos em cartório (${x.protestos.filter((p) => p.pago).length} de ${x.protestos.length} pagos)</summary>${tabela("Protestos", [["Referente"], ["Título", "n"], ["Custas", "n"], ["Status"], ["Credor"]], x.protestos.map((p) => [h(p.referente), num(p.valorTitulo), num(p.custas), p.pago ? "Pago" : "Em aberto", h(p.credor)]))}</details>` : ""}`;
  }

  // ---------- Janelas ----------
  const campoValor = (v, rotulo = "Valor", extra = "required") => `<label>${rotulo}<input name="valor" inputmode="decimal" ${extra} value="${valorTexto(v)}" placeholder="Ex.: 150,00"></label>`;
  const campoData = (v, rotulo = "Data") => `<label>${rotulo}<input type="date" name="data" required value="${v}"></label>`;
  const ERRO = "Confira o valor. Exemplo: 150,00.";

  function janelaPagar(id) {
    const c = f().contas.find((x) => x.id === id);
    if (c.status === "Pago") {
      u.confirmar(`Desfazer pagamento de ${c.nome}?`, "A conta volta para a lista de contas a pagar. Se o valor saiu do saldo do app, ele volta.", "Desfazer", () => { F.desfazerPagamento(f(), id, u.hoje); u.mudou(); });
      return;
    }
    abrirJanela(`Pagar ${c.nome}`, `${campoValor(c.valor, "Valor pago")}${campoData(u.hoje, "Pago em")}
      <label>Saiu de qual conta?<select name="banco">${bancos("Não mexer no saldo, já atualizei")}</select></label>`,
    (d) => {
      const valor = F.lerValor(d.valor, { livre: true });
      if (valor === null || valor < 0) return ERRO;
      F.pagarConta(f(), id, { valor, data: d.data, banco: d.banco }, u.hoje);
      u.marcou(id); u.mudou(); recado("Conta paga.");
    }, { salvar: "Marcar como paga" });
  }

  function janelaConta(id) {
    const c = f().contas.find((x) => x.id === id);
    if (c && c.status !== "A pagar") { janelaPagar(id); return; }
    const rec = c && f().recorrentes.find((r) => r.nome === c.nome);
    const cats = [...new Set([...f().contas, ...f().recorrentes].map((x) => x.categoria))].sort();
    const partes = [["0.5", "Metade para cada um"], ["1", "Só minha"], ["0", `Só de ${f().pessoas.outra}`]];
    const padrao = u.mes === u.hoje.slice(0, 7) ? u.hoje : `${u.mes}-10`;
    abrirJanela(c ? "Editar conta" : "Nova conta", `${c ? `<p class="fraco">${[parteDaOutra(c) ? `Parte de ${nome()}: ${emReais(parteDaOutra(c))}` : "", h(c.detalhe)].filter(Boolean).join("<br>")}</p>` : ""}
      <label>Nome<input name="nome" required maxlength="80" value="${h(c?.nome)}"></label>
      <div class="dupla">${campoValor(c?.valor, "Valor (vazio: a confirmar)", "")}${campoData(c?.vencimento ?? padrao, "Vence em")}</div>
      <div class="dupla"><label>Quem paga<select name="parte">${opcoes(partes, String(c?.minhaParte ?? 0.5))}</select></label>
        <label>Categoria<select name="categoria">${opcoes(cats.map((x) => [x, x]), c?.categoria ?? "Casa")}</select></label></div>
      ${c ? (rec ? `<label>Vale para<select name="vale">${opcoes([["este", "Só este mês"], ["todos", "Este mês e os próximos"]], "este")}</select></label>` : "")
        : `<label>Repete?<select name="repete">${opcoes([["nao", "Só uma vez"], ["mes", "Todo mês"], ["parcela", "É parcelada"]], "nao")}</select></label>
      <div class="dupla"><label>Parcela atual<input name="n" inputmode="numeric" value="1"></label><label>Total de parcelas<input name="total" inputmode="numeric" placeholder="Só se for parcelada"></label></div>`}`,
    (d) => {
      const valor = d.valor.trim() ? F.lerValor(d.valor) : null;
      if (!d.nome.trim() || (d.valor.trim() && valor === null)) return "Confira o nome e o valor. Exemplo de valor: 150,00.";
      const dados = { nome: d.nome.trim(), categoria: d.categoria, valor, minhaParte: Number(d.parte) };
      if (c) {
        if (rec && d.vale === "todos") Object.assign(rec, dados, { dia: Math.min(28, Number(d.data.slice(8))) });
        Object.assign(c, dados, { vencimento: d.data, estimado: valor === null });
      } else {
        const n = Number(d.n), total = Number(d.total);
        if (d.repete === "parcela" && !(Number.isInteger(n) && Number.isInteger(total) && n >= 1 && total >= n)) return "Confira as parcelas. Exemplo: atual 1, total 12.";
        const mes = d.data.slice(0, 7), ultimo = F.ultimoMes(f()), parc = d.repete === "parcela" ? { n, total } : null;
        const futura = mes > ultimo; // mês ainda não aberto: a conta nasce quando ele chegar
        if (!futura) f().contas.push({ id: `${mes}-${F.novoId()}`, mes: mes < F.primeiroMes(f()) ? u.hoje.slice(0, 7) : mes, ...dados, vencimento: d.data, parcela: parc, status: "A pagar", estimado: valor === null, detalhe: null });
        if (futura || d.repete !== "nao") {
          const inicio = futura ? mes : F.mesSeguinte(mes);
          const prox = parc ? (futura ? n : n + 1) : d.repete === "nao" ? 1 : null;
          const fim = parc ? total : d.repete === "nao" ? 1 : null;
          if (!fim || prox <= fim) f().recorrentes.push({ ...dados, dia: Math.min(28, Number(d.data.slice(8))), inicio, proximaParcela: prox, totalParcelas: fim, estimado: valor === null });
        }
      }
      u.mudou();
    }, { excluir: c && ((d) => {
      f().contas = f().contas.filter((x) => x !== c);
      if (rec && d.vale === "todos") f().recorrentes = f().recorrentes.filter((x) => x !== rec);
      u.mudou();
    }) });
  }

  function janelaSaldo() {
    abrirJanela("Saldo em conta", `<p class="fraco">Copie o valor que aparece agora em cada banco.</p>${f().saldo.contas.map((c, i) => `<label>${h(c.nome)}<input name="s${i}" inputmode="decimal" required value="${valorTexto(c.valor)}"></label>`).join("")}`,
      (d) => {
        const novos = f().saldo.contas.map((_, i) => F.lerValor(d[`s${i}`], { livre: true }));
        if (novos.includes(null)) return ERRO;
        f().saldo.contas.forEach((c, i) => { c.valor = novos[i]; });
        f().saldo.valor = Math.round(novos.reduce((s, v) => s + v, 0) * 100) / 100;
        f().saldo.data = u.hoje;
        u.mudou(); recado("Saldo atualizado.");
      });
  }

  function janelaPix() {
    abrirJanela(`Pix de ${f().pessoas.outra}`, `${campoValor(null)}${campoData(u.hoje, "Recebido em")}
      <label>Entrou em qual conta?<select name="banco">${bancos("Não mexer no saldo, já atualizei")}</select></label><p class="fraco">Vai abater o que falta em ${mesNome(u.mes)}.</p>`,
    (d) => {
      const valor = F.lerValor(d.valor);
      if (!valor) return ERRO;
      F.lancarPix(f(), { valor, data: d.data, mes: u.mes, banco: d.banco }, u.hoje);
      u.mudou(); recado("Pix lançado.");
    }, { salvar: "Lançar Pix" });
  }

  function janelaAcerto() {
    abrirJanela("Acerto", `<label>O que foi combinado<input name="nome" required maxlength="80"></label>${campoValor(null)}
      <label>Quem fica devendo<select name="sinal">${opcoes([["1", f().pessoas.outra], ["-1", "Você"]], "1")}</select></label>`,
    (d) => {
      const valor = F.lerValor(d.valor);
      if (!d.nome.trim() || !valor) return ERRO;
      f().outra.acertos.push({ id: F.novoId(), mes: u.mes, descricao: d.nome.trim(), valor: valor * Number(d.sinal) });
      u.mudou();
    }, { salvar: "Lançar acerto" });
  }

  function janelaEntrada(id) {
    const e = f().entradas.find((x) => x.id === id);
    if (e?.recebido) { janelaReceber(id); return; }
    const rec = e && f().entradasRecorrentes.find((x) => x.descricao === e.descricao);
    const proximas = e ? f().entradas.filter((x) => x !== e && x.descricao === e.descricao && x.data > e.data && !x.recebido) : [];
    const meses = [["", "Não repetir"]];
    for (let i = 0, m = F.mesSeguinte((e?.data ?? `${u.mes}-01`).slice(0, 7)); i < 24; i++, m = F.mesSeguinte(m)) meses.push([m, `${mesNome(m)} de ${m.slice(0, 4)}`]);
    const padrao = u.mes === u.hoje.slice(0, 7) ? u.hoje : `${u.mes}-10`;
    abrirJanela(e ? "Editar entrada" : "Nova entrada", `<label>Descrição<input name="nome" required maxlength="80" value="${h(e?.descricao)}" placeholder="Ex.: salário"></label>
      <div class="dupla">${campoValor(e?.valor)}${campoData(e?.data ?? padrao, "Previsto para")}</div>
      ${rec ? "" : `<label>Repetir todo mês até<select name="ate">${opcoes(meses, proximas.map((x) => x.data.slice(0, 7)).sort().at(-1) ?? "")}</select></label>`}
      ${rec || proximas.length ? `<label>Mudar ou excluir<select name="vale">${opcoes([["este", "Só este mês"], ["todos", "Este mês e os próximos"]], "este")}</select></label>` : ""}`,
    (d) => {
      const valor = F.lerValor(d.valor);
      if (!d.nome.trim() || !valor) return ERRO;
      const dados = { descricao: d.nome.trim(), valor, data: d.data, aConfirmar: false };
      const nova = e ?? { id: F.novoId(), recebido: false };
      if (d.vale === "todos") {
        for (const x of proximas) Object.assign(x, { descricao: dados.descricao, valor });
        if (rec) Object.assign(rec, { descricao: dados.descricao, valor });
      }
      Object.assign(nova, dados);
      if (!e) f().entradas.push(nova);
      const jaVai = proximas.map((x) => x.data.slice(0, 7)).sort().at(-1) ?? "";
      if (d.ate && (d.vale === "todos" || d.ate !== jaVai)) {
        f().entradas = f().entradas.filter((x) => !(proximas.includes(x) && x.data.slice(0, 7) > d.ate));
        F.repetirEntrada(f(), nova, d.ate);
      } else if (d.ate === "" && jaVai) f().entradas = f().entradas.filter((x) => !proximas.includes(x));
      u.mudou();
    }, { excluir: e && ((d) => {
      const todos = d.vale === "todos";
      f().entradas = f().entradas.filter((x) => x !== e && !(todos && proximas.includes(x)));
      if (todos && rec) f().entradasRecorrentes = f().entradasRecorrentes.filter((x) => x !== rec);
      u.mudou();
    }) });
  }
  function janelaReceber(id) {
    const e = f().entradas.find((x) => x.id === id);
    if (e.recebido) { u.confirmar(`${e.descricao} não caiu?`, "A entrada volta a contar como prevista. Se ela somou no saldo do app, sai de lá.", "Desfazer", () => { F.desfazerRecebimento(f(), id, u.hoje); u.mudou(); }); return; }
    abrirJanela(`Recebi: ${e.descricao}`, `${campoValor(e.valor, "Valor que caiu")}<label>Entrou em qual conta?<select name="banco">${bancos("Não mexer no saldo, já atualizei")}</select></label>`,
      (d) => {
        const valor = F.lerValor(d.valor);
        if (!valor) return ERRO;
        F.receber(f(), id, { valor, banco: d.banco }, u.hoje);
        u.marcou(id); u.mudou();
      }, { salvar: "Recebi" });
  }

  function janelaGasto(soCartao = false) {
    const cats = [...new Set(["Alimentação", "Combustível", "Farmácia", "Casa", "Lazer", "Assinaturas", "Compras online", "Serviços", "Educação", ...f().compras.map((c) => c.categoria)])].sort();
    const cartoes = f().cartoes.map((k) => [`k:${k.nome}`, `Cartão ${k.nome}`]);
    const meios = soCartao ? cartoes : [...cartoes, ...f().saldo.contas.map((c) => [`b:${c.nome}`, `Pix ou débito, ${c.nome}`]), ["d:", "Dinheiro"]];
    const m = u.hoje.slice(0, 7), prox = F.mesSeguinte(m);
    abrirJanela(soCartao ? "Compra no cartão" : "Novo gasto", `<label>O que foi<input name="nome" required maxlength="80" placeholder="Ex.: mercado"></label>
      <div class="dupla">${campoValor(null)}${campoData(u.hoje)}</div>
      <div class="dupla"><label>Categoria<select name="categoria">${opcoes(cats.map((x) => [x, x]), "Alimentação")}</select></label><label>Pago com<select name="meio">${opcoes(meios, "")}</select></label></div>
      <label>${soCartao ? "Entra na fatura de" : "Se foi no cartão, entra na fatura de"}<select name="fatura">${opcoes([[prox, mesNome(prox)], [m, mesNome(m)]], prox)}</select></label>`,
    (d) => {
      const valor = F.lerValor(d.valor);
      if (!d.nome.trim() || !valor) return ERRO;
      const [tipo, onde] = [d.meio[0], d.meio.slice(2)];
      F.lancarGasto(f(), { descricao: d.nome.trim(), valor, data: d.data, categoria: d.categoria, cartao: tipo === "k" ? onde : tipo === "b" ? "Pix ou débito" : "Dinheiro",
        banco: tipo === "b" ? onde : "", fatura: tipo === "k" ? d.fatura : d.data.slice(0, 7) }, u.hoje);
      u.mudou();
      const c = F.cartoesNoMes(f(), d.data.slice(0, 7));
      recado(tipo === "k" && c.chegou ? `Atenção: os cartões estão em ${emReais(c.total)} em ${mesNome(d.data.slice(0, 7))}. Seu alerta é de ${emReais(c.limite)}.` : "Gasto lançado.");
    });
  }

  function janelaCartao(id) {
    const k = f().cartoes.find((x) => x.nome === id);
    abrirJanela(`Cartão ${k.nome}`, `<div class="dupla"><label>Limite<input name="limite" inputmode="decimal" required value="${valorTexto(k.limite)}"></label><label>Usado<input name="usado" inputmode="decimal" required value="${valorTexto(k.usado)}"></label></div>`,
      (d) => {
        const limite = F.lerValor(d.limite), usado = F.lerValor(d.usado, { livre: true });
        if (!limite || usado === null) return ERRO;
        Object.assign(k, { limite, usado, data: u.hoje });
        u.mudou();
      });
  }
  const excluir = (titulo, fazer) => u.confirmar(titulo, "Se ele mexeu no saldo do app, o saldo volta ao que era.", "Excluir", () => { fazer(); u.mudou(); });

  const com = (tela) => () => (f() ? tela() : semDados());
  return {
    telas: { resumo: com(telaResumo), financas: com(telaMes), outra: com(telaOutra), gastos: com(telaGastos) },
    // Na tela Início: conta vencida ou vencendo até amanhã, e cartões que chegaram ao alerta.
    aviso() {
      if (!f()) return "";
      const l = F.vencendo(f(), u.somarDias(u.hoje, 1)), k = F.cartoesNoMes(f(), u.hoje.slice(0, 7));
      const cartoes = k.chegou ? `<button class="linha-aviso" data-acao="aba" data-aba="gastos"><strong>Cartões em ${emReais(k.total)}</strong><span>Seu alerta em ${mesNome(u.hoje.slice(0, 7))} é de ${emReais(k.limite)}</span></button>` : "";
      if (!l.length) return cartoes;
      const nomes = l.slice(0, 2).map((c) => h(c.nome)).join(", ") + (l.length > 2 ? ` e mais ${l.length - 2}` : "");
      return `${cartoes}<button class="linha-aviso" data-acao="aba" data-aba="financas"><strong>${l.length === 1 ? "1 conta" : `${l.length} contas`} para pagar</strong><span>${nomes}</span></button>`;
    },
    acoes: {
      conta: (d) => janelaConta(d.id), pagar: (d) => janelaPagar(d.id), saldo: janelaSaldo, pix: janelaPix, acerto: janelaAcerto,
      entrada: (d) => janelaEntrada(d.id), receber: (d) => janelaReceber(d.id), gasto: () => janelaGasto(), "compra-cartao": () => janelaGasto(true), "limite-cartoes": janelaLimite, cartao: (d) => janelaCartao(d.id),
      "excluir-pix": (d) => excluir("Excluir este Pix?", () => F.removerPix(f(), d.id, u.hoje)),
      "excluir-acerto": (d) => excluir("Excluir este acerto?", () => { f().outra.acertos = f().outra.acertos.filter((a) => a.id !== d.id); }),
      "excluir-gasto": (d) => excluir("Excluir esta compra?", () => F.removerGasto(f(), d.id, u.hoje)),
    },
  };
}
