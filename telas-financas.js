// Telas de finanças. "u" traz o que é comum ao app (estado, datas, janelas).
import * as F from "./financas.js";
import { resumoMes, contaDaOutra, minhaParte, parteDaOutra, emReais } from "./motor-financas.js";

export function criarFinancas(u) {
  const { h, dataBR, opcoes, abrirJanela, recado } = u;
  const f = () => u.estado.financas;
  const nome = () => h(f().pessoas.outra);
  const dm = (iso) => dataBR(iso).slice(0, 5);
  const valorTexto = (v) => (v == null ? "" : v.toFixed(2).replace(".", ","));
  const bancos = (texto) => opcoes([...f().saldo.contas.map((c) => [c.nome, c.nome]), ["", texto]], f().saldo.contas[0]?.nome);
  const mesNome = (m) => u.MESES[m.slice(5) - 1];
  const parcela = (c) => (c.parcela && c.parcela.total > 1 ? `parcela ${c.parcela.n} de ${c.parcela.total}` : "");
  const numero = (v) => `<strong class="valor" data-valor="${v}">${emReais(v)}</strong>`;
  let alcance = 2;
  let series = null;

  const semDados = () => `<h1>Finanças</h1><p>Suas contas ainda não estão neste aparelho.</p>
    <p class="fraco">Importe o arquivo <strong>meus-dados.json</strong>, que traz a rotina e as finanças juntas. Ele fica só aqui.</p>
    <div class="botoes"><button class="forte" data-acao="importar">Importar meus dados</button></div>`;

  // ---------- Mês ----------
  function linhaConta(c) {
    const gravada = f().contas.includes(c);
    const paga = c.status === "Pago";
    const vencida = !paga && !!c.vencimento && c.vencimento < u.hoje;
    const sub = [parcela(c), c.minhaParte === 1 ? "só sua" : "", c.estimado && !paga ? "valor a confirmar" : "",
      c.atrasadaDe ? `veio de ${mesNome(c.atrasadaDe)}` : "", vencida ? `<span class="alerta">venceu em ${dm(c.vencimento)}</span>` : "", gravada ? "" : "previsto"].filter(Boolean).join(", ");
    return `<li class="conta${paga ? " feito" : ""}">
      <button class="conta-corpo" data-acao="conta" data-id="${h(c.id)}"${gravada ? "" : " disabled"}>
        <span class="quando">${c.vencimento?.slice(8) ?? "?"}</span>
        <span class="corpo"><span class="nome">${h(c.nome)}</span>${sub ? `<span class="sub">${sub}</span>` : ""}</span>
        <span class="preco">${emReais(c.valor)}${c.valor && c.minhaParte < 1 ? `<small>sua parte ${emReais(minhaParte(c))}</small>` : ""}</span>
      </button>
      ${gravada ? `<button class="marcar" data-acao="pagar" data-id="${h(c.id)}" aria-pressed="${paga}" aria-label="${paga ? "Desfazer pagamento de" : "Pagar"} ${h(c.nome)}">${u.CAIXA}</button>` : ""}</li>`;
  }

  function telaMes() {
    const mes = u.mes;
    const v = F.comPrevistas(f(), mes);
    const contas = v.contas.filter((c) => c.mes === mes).sort((a, b) => (a.vencimento ?? "9").localeCompare(b.vencimento ?? "9"));
    const r = resumoMes(v, mes, u.hoje);
    const abertas = contas.filter((c) => c.status === "A pagar");
    const atrasadas = abertas.filter((c) => c.vencimento && c.vencimento < u.hoje);
    const pagas = contas.filter((c) => c.status === "Pago");
    const levadas = contas.filter((c) => c.status === "Levada");
    const lista = (titulo, l) => (l.length ? `<h2>${titulo}</h2><ul class="contas">${l.map(linhaConta).join("")}</ul>` : "");
    const deve = contaDaOutra(v, mes).falta;
    let fecha = "";
    if (mes >= u.hoje.slice(0, 7)) {
      const p = F.previsoes(f(), mes, u.hoje);
      fecha = `<div><dt>Saldo no fim do mês, com ${nome()} em dia</dt><dd class="${p.emDia.saldoFinal < 0 ? "alerta" : ""}">${emReais(p.emDia.saldoFinal)}</dd></div>
        <div><dt>Saldo no fim do mês, se você pagar tudo</dt><dd class="${p.sozinho.saldoFinal < 0 ? "alerta" : ""}">${emReais(p.sozinho.saldoFinal)}</dd></div>`;
    }
    return `${u.topoMes()}
      ${contas.length ? `<section class="heroi"><p>${abertas.length ? "Falta pagar" : "Tudo pago. Sua parte foi"}</p>${numero(abertas.length ? r.faltaPagar : r.minhaParte)}
        <p class="fraco">${abertas.length ? `É a sua parte. As contas em aberto somam ${emReais(r.faltaPagarTudo)}.` : `As contas do mês somaram ${emReais(r.total)}.`}</p>
        <progress max="${r.minhaParte || 1}" value="${r.pago}" aria-label="Quanto da sua parte já foi pago"></progress></section>` : `<p class="fraco">Nenhuma conta neste mês.</p>`}
      <dl class="resumo">
        <div><dt>Saldo em conta <button class="leve" data-acao="saldo">Atualizar</button></dt><dd>${emReais(f().saldo.valor)}</dd></div>
        ${r.vencido ? `<div><dt>Já venceu (sua parte)</dt><dd class="alerta">${emReais(r.vencido)}</dd></div>` : ""}
        <div><dt>${nome()} ${deve < -0.004 ? "adiantou" : "te deve"}</dt><dd>${emReais(Math.abs(deve))}</dd></div>${fecha}
      </dl>
      <div class="botoes"><button class="forte" data-acao="conta">Nova conta</button></div>
      ${lista("Atrasadas", atrasadas)}${lista("A pagar", abertas.filter((c) => !atrasadas.includes(c)))}
      ${pagas.length ? `<details${abertas.length ? "" : " open"}><summary>Já pagas (${pagas.length})</summary><ul class="contas">${pagas.map(linhaConta).join("")}</ul></details>` : ""}
      ${levadas.length ? `<p class="fraco">Passaram para o mês seguinte: ${levadas.map((c) => h(c.nome)).join(", ")}.</p>` : ""}
      ${f().quandoPuder.length ? `<h2>Quando puder</h2><p class="fraco">Fora da conta do mês.</p><ul class="contas">${f().quandoPuder.map((q) => `<li class="conta${q.pago ? " feito" : ""}">
        <div class="conta-corpo"><span class="corpo"><span class="nome">${h(q.nome)}</span></span><span class="preco">${emReais(q.valor)}</span></div>
        <button class="marcar" data-acao="quando-puder" data-id="${h(q.id)}" aria-pressed="${q.pago}" aria-label="${h(q.nome)} pago">${u.CAIXA}</button></li>`).join("")}</ul>` : ""}`;
  }

  // ---------- Quem divide as contas ----------
  function telaOutra() {
    const mes = u.mes;
    const v = F.comPrevistas(f(), mes);
    const c = contaDaOutra(v, mes);
    const pix = f().outra.repasses.filter((r) => r.mes === mes);
    const acertos = f().outra.acertos.filter((a) => a.mes === mes);
    const contas = v.contas.filter((x) => x.mes === mes && parteDaOutra(x));
    const linha = (t, val) => `<div><dt>${t}</dt><dd>${emReais(val)}</dd></div>`;
    return `${u.topoMes()}
      <section class="heroi"><p>${c.falta > 0.004 ? `${nome()} ainda precisa mandar` : c.falta < -0.004 ? `${nome()} mandou a mais` : `${nome()} está em dia`}</p>${numero(Math.abs(c.falta))}
        <progress max="${Math.max(c.total, 1)}" value="${Math.min(c.mandou, Math.max(c.total, 1))}" aria-label="Quanto já foi mandado"></progress></section>
      <dl class="resumo">${linha("Ficou do mês anterior", c.saldoAnterior)}${linha("Metade das contas do mês", c.parte)}${c.acertos ? linha("Acertos combinados", c.acertos) : ""}${linha("Já mandou por Pix", -c.mandou)}</dl>
      <div class="botoes"><button class="forte" data-acao="pix">Lançar Pix</button><button data-acao="acerto">Lançar acerto</button></div>
      <h2>Pix recebidos</h2>${pix.length ? `<ul class="contas">${pix.map((r) => `<li class="conta"><button class="conta-corpo" data-acao="excluir-pix" data-id="${h(r.id)}">
        <span class="quando">${r.data ? r.data.slice(8) : "?"}</span><span class="corpo"><span class="nome">${r.data ? dataBR(r.data) : "Sem data"}</span></span><span class="preco">${emReais(r.valor)}</span></button></li>`).join("")}</ul>` : `<p class="fraco">Nenhum Pix em ${mesNome(mes)}. Lance aqui cada valor que chegar.</p>`}
      ${acertos.length ? `<h2>Acertos</h2><ul class="contas">${acertos.map((a) => `<li class="conta"><button class="conta-corpo" data-acao="excluir-acerto" data-id="${h(a.id)}"><span class="corpo"><span class="nome">${h(a.descricao)}</span></span><span class="preco">${emReais(a.valor)}</span></button></li>`).join("")}</ul>` : ""}
      <details><summary>De onde vem a metade (${contas.length} contas)</summary><ul class="contas">${contas.map((x) => `<li class="conta"><div class="conta-corpo"><span class="quando">${x.vencimento?.slice(8) ?? "?"}</span><span class="corpo"><span class="nome">${h(x.nome)}</span><span class="sub">${emReais(x.valor)} no total</span></span><span class="preco">${emReais(parteDaOutra(x))}</span></div></li>`).join("")}</ul></details>`;
  }

  // ---------- Previsão ----------
  const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  function pontos(p, inicio, fim) {
    const porDia = new Map([[inicio, f().saldo.valor]]);
    for (const l of p.linhas) porDia.set(l.data < inicio ? inicio : l.data, l.saldo);
    const l = [...porDia].sort((a, b) => a[0].localeCompare(b[0]));
    if (l.at(-1)[0] < fim) l.push([fim, l.at(-1)[1]]);
    return l;
  }
  const curto = (v) => (Math.abs(v) >= 1000 ? `${String(Math.round(v / 100) / 10).replace(".", ",")} mil` : String(Math.round(v)));

  function grafico(p, fim) {
    const L = 360, A = 210, esq = 44, dir = 8, topo = 10, base = 24;
    const a = pontos(p.emDia, p.inicio, fim), b = pontos(p.sozinho, p.inicio, fim);
    const vals = [...a, ...b].map((x) => x[1]).concat(0);
    const bruto = (Math.max(...vals) - Math.min(...vals)) / 4 || 1;
    const ordem = 10 ** Math.floor(Math.log10(bruto));
    const passo = [1, 2, 5, 10].map((n) => n * ordem).find((n) => n >= bruto);
    const min = Math.floor(Math.min(...vals) / passo) * passo, max = Math.ceil(Math.max(...vals) / passo) * passo;
    const total = Math.max(1, dias(p.inicio, fim));
    const x = (d) => esq + (dias(p.inicio, d) / total) * (L - esq - dir);
    const y = (v) => topo + ((max - v) / (max - min || 1)) * (A - topo - base);
    const linha = (l) => l.map(([d, v], i) => (i ? `H${x(d).toFixed(1)}V${y(v).toFixed(1)}` : `M${x(d).toFixed(1)} ${y(v).toFixed(1)}`)).join("");
    let grade = "";
    for (let v = min; v <= max + passo / 2; v += passo) grade += `<line x1="${esq}" x2="${L - dir}" y1="${y(v)}" y2="${y(v)}" class="${Math.abs(v) < 1e-6 ? "zero" : "grade"}"/><text x="${esq - 6}" y="${y(v) + 4}" text-anchor="end">${curto(v)}</text>`;
    const pular = Math.ceil(alcance / 6);
    let n = 0;
    for (let m = F.mesSeguinte(p.inicio.slice(0, 7)); `${m}-01` <= fim; m = F.mesSeguinte(m)) if (n++ % pular === 0) grade += `<text x="${x(`${m}-01`)}" y="${A - 6}">${mesNome(m).slice(0, 3)}</text>`;
    series = { a, b, inicio: p.inicio, total, esq, larg: L - esq - dir, L, x, y };
    return `<p id="leitura" class="fraco" aria-live="off">Toque no gráfico para ver o saldo de cada dia.</p>
      <svg class="grafico" viewBox="0 0 ${L} ${A}" role="img" aria-label="Saldo previsto dia a dia nos dois cenários. Os valores estão na lista abaixo.">${grade}
        <path class="serie s2" pathLength="1" d="${linha(b)}"/><path class="serie s1" pathLength="1" d="${linha(a)}"/>
        <g id="mira" visibility="hidden"><line y1="${topo}" y2="${A - base}"/><circle class="s2" r="5"/><circle class="s1" r="5"/></g></svg>
      <p class="chaves"><span class="s1">${nome()} em dia</span><span class="s2">Você paga tudo</span></p>`;
  }

  function lerGrafico(e) {
    const svg = e.target.closest?.(".grafico");
    if (!svg || !series) return;
    const s = series, r = svg.getBoundingClientRect();
    const n = Math.round(Math.min(1, Math.max(0, (((e.clientX - r.left) / r.width) * s.L - s.esq) / s.larg)) * s.total);
    const d = u.somarDias(s.inicio, n);
    const em = (l) => l.findLast((p) => p[0] <= d)[1];
    const mira = svg.querySelector("#mira");
    mira.setAttribute("visibility", "visible");
    const linha = mira.querySelector("line");
    linha.setAttribute("x1", s.x(d)); linha.setAttribute("x2", s.x(d));
    for (const [c, l] of [["s1", s.a], ["s2", s.b]]) { const o = mira.querySelector(`circle.${c}`); o.setAttribute("cx", s.x(d)); o.setAttribute("cy", s.y(em(l))); }
    document.querySelector("#leitura").innerHTML = `<strong>${dataBR(d)}</strong>: ${emReais(em(s.a))} com ${nome()} em dia, ${emReais(em(s.b))} pagando tudo`;
  }

  function telaPrevisao() {
    let ate = u.hoje.slice(0, 7);
    for (let i = 1; i < alcance; i++) ate = F.mesSeguinte(ate);
    const fim = u.ultimoDiaDoMes(`${ate}-01`);
    const p = F.previsoes(f(), ate, u.hoje);
    const aberto = p.emDia.acaba ?? p.sozinho.acaba;
    const faltando = [...Map.groupBy(p.emDia.semValor, (x) => x.nome)].map(([n, l]) => `${h(n)} (${l.map((x) => mesNome(x.mes).slice(0, 3)).join(", ")})`);
    const entradas = f().entradas.filter((e) => !e.recebido || e.data >= u.somarDias(u.hoje, -45)).sort((a, b) => b.data.localeCompare(a.data));
    return `<h1>Previsão</h1>
      <section class="heroi"><p>${p.emDia.acaba ? `Mesmo com ${nome()} em dia, o dinheiro acaba em` : p.sozinho.acaba ? "Se você pagar tudo, o dinheiro acaba em" : "Menor saldo até o fim do período"}</p>
        ${aberto ? `<strong class="valor">${dataBR(aberto)}</strong>` : numero(p.sozinho.menorSaldo.valor)}
        <p class="fraco">Com ${nome()} em dia, o menor saldo é ${emReais(p.emDia.menorSaldo.valor)}, em ${dataBR(p.emDia.menorSaldo.data)}. Pagando tudo, ${emReais(p.sozinho.menorSaldo.valor)}, em ${dataBR(p.sozinho.menorSaldo.data)}.</p></section>
      <div class="escolha" role="group" aria-label="Período">${[2, 3, 6, 12].map((n) => `<button data-acao="alcance" data-n="${n}" aria-pressed="${n === alcance}">${n} meses</button>`).join("")}</div>
      ${grafico(p, fim)}
      ${faltando.length ? `<p class="alerta">A previsão está melhor do que a realidade: falta o valor de ${faltando.join("; ")}.</p>` : ""}
      <h2>Entradas</h2><ul class="contas">${entradas.map((e) => `<li class="conta${e.recebido ? " feito" : ""}"><button class="conta-corpo" data-acao="entrada" data-id="${h(e.id)}"><span class="quando">${e.data.slice(8)}</span>
        <span class="corpo"><span class="nome">${h(e.descricao)}</span><span class="sub">${dataBR(e.data)}${e.aConfirmar && !e.recebido ? ", valor a confirmar" : ""}</span></span><span class="preco">${emReais(e.valor)}</span></button>
        <button class="marcar" data-acao="receber" data-id="${h(e.id)}" aria-pressed="${e.recebido}" aria-label="Recebi ${h(e.descricao)}">${u.CAIXA}</button></li>`).join("")}</ul>
      <div class="botoes"><button data-acao="entrada">Nova entrada</button></div>
      <details><summary>Ver dia a dia, com ${nome()} em dia</summary><ul class="contas">${p.emDia.linhas.map((l) => `<li class="conta"><div class="conta-corpo"><span class="quando">${dm(l.data)}</span><span class="corpo"><span class="nome">${h(l.nome)}</span><span class="sub">${l.valor > 0 ? "+" : ""}${emReais(l.valor)}</span></span><span class="preco${l.saldo < 0 ? " alerta" : ""}">${emReais(l.saldo)}</span></div></li>`).join("")}</ul></details>`;
  }

  // ---------- Gastos ----------
  function telaGastos() {
    const g = F.gastosDoMes(F.comPrevistas(f(), u.mes), u.mes);
    const maior = g.categorias[0]?.valor ?? 1;
    const x = f();
    return `${u.topoMes()}
      <section class="heroi"><p>Seus gastos do mês</p>${numero(g.total)}
        <p class="fraco">${g.entrou ? `É ${Math.round((g.total / g.entrou) * 100)}% dos ${emReais(g.entrou)} que entram no mês.` : "Sua parte das contas mais as compras."}</p></section>
      <div class="botoes"><button class="forte" data-acao="gasto">Novo gasto</button></div>
      ${g.categorias.length ? `<h2>Onde você mais gasta</h2><ul class="barras">${g.categorias.map((c) => `<li><span>${h(c.nome)}</span><span class="preco">${emReais(c.valor)}</span><progress max="${maior}" value="${c.valor}" aria-label="${h(c.nome)}: ${Math.round((c.valor / g.total) * 100)}% do total"></progress></li>`).join("")}</ul>` : ""}
      ${g.compras.length ? `<details><summary>Ver as compras (${g.compras.length})</summary><ul class="contas">${[...g.compras].sort((a, b) => (b.data ?? "").localeCompare(a.data ?? "")).map((c) => `<li class="conta"><button class="conta-corpo" data-acao="excluir-gasto" data-id="${h(c.id)}"><span class="quando">${c.data ? dm(c.data) : ""}</span><span class="corpo"><span class="nome">${h(c.descricao)}</span><span class="sub">${[h(c.categoria), h(c.cartao), parcela(c)].filter(Boolean).join(", ")}</span></span><span class="preco">${emReais(c.valor)}</span></button></li>`).join("")}</ul></details>` : `<p class="fraco">As compras de cartão deste mês ainda não foram lançadas uma a uma.</p>`}
      <h2>Cartões</h2><ul class="barras">${x.cartoes.map((k) => `<li><span>${h(k.nome)} <span class="fraco">vence dia ${k.vencimento}</span></span><span class="preco">${emReais(Math.max(0, k.limite - k.usado))} livres</span>
        <progress max="${k.limite}" value="${k.usado}" aria-label="Limite usado"></progress><span class="fraco">${emReais(k.usado)} usados de ${emReais(k.limite)}</span><button class="leve" data-acao="cartao" data-id="${h(k.nome)}">Atualizar</button></li>`).join("")}</ul>
      ${x.dividas?.length ? `<h2>Dívidas</h2><dl class="resumo">${x.dividas.map((d) => `<div><dt>${h(d.nome)}<br><span class="fraco">${d.totalParcelas} parcelas, até ${dataBR(d.fim)}. Saldo de ${dataBR(d.data)}</span></dt><dd>${emReais(d.saldoDevedor)}</dd></div>`).join("")}</dl>` : ""}
      ${x.quitadas?.length ? `<details><summary>Já quitadas (${x.quitadas.length})</summary><dl class="resumo">${x.quitadas.map((q) => `<div><dt>${h(q.nome)}${q.obs ? `<br><span class="fraco">${h(q.obs)}</span>` : ""}</dt><dd>${q.valor == null ? "quitada" : emReais(q.valor)}</dd></div>`).join("")}</dl></details>` : ""}
      ${x.protestos?.length ? `<details><summary>Protestos em cartório (${x.protestos.filter((p) => p.pago).length} de ${x.protestos.length} pagos)</summary><ul class="contas">${x.protestos.map((p) => `<li class="conta"><div class="conta-corpo"><span class="corpo"><span class="nome">${h(p.referente)}</span><span class="sub">${h(p.credor)}, custas ${emReais(p.custas)}, ${p.pago ? "pago" : "em aberto"}</span></span><span class="preco">${emReais(p.valorTitulo)}</span></div></li>`).join("")}</ul></details>` : ""}`;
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
    abrirJanela(c ? "Editar conta" : "Nova conta", `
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
    abrirJanela(e ? "Editar entrada" : "Nova entrada", `<label>Descrição<input name="nome" required maxlength="80" value="${h(e?.descricao)}" placeholder="Ex.: salário"></label>
      <div class="dupla">${campoValor(e?.valor)}${campoData(e?.data ?? u.hoje, "Previsto para")}</div>`,
    (d) => {
      const valor = F.lerValor(d.valor);
      if (!d.nome.trim() || !valor) return ERRO;
      const dados = { descricao: d.nome.trim(), valor, data: d.data, aConfirmar: false };
      if (e) Object.assign(e, dados); else f().entradas.push({ id: F.novoId(), recebido: false, ...dados });
      u.mudou();
    }, { excluir: e && (() => { f().entradas = f().entradas.filter((x) => x !== e); u.mudou(); }) });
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

  function janelaGasto() {
    const cats = [...new Set(["Alimentação", "Combustível", "Farmácia", "Casa", "Lazer", "Assinaturas", "Compras online", "Serviços", "Educação", ...f().compras.map((c) => c.categoria)])].sort();
    const meios = [...f().cartoes.map((k) => [`k:${k.nome}`, `Cartão ${k.nome}`]), ...f().saldo.contas.map((c) => [`b:${c.nome}`, `Pix ou débito, ${c.nome}`]), ["d:", "Dinheiro"]];
    const m = u.hoje.slice(0, 7), prox = F.mesSeguinte(m);
    abrirJanela("Novo gasto", `<label>O que foi<input name="nome" required maxlength="80" placeholder="Ex.: mercado"></label>
      <div class="dupla">${campoValor(null)}${campoData(u.hoje)}</div>
      <div class="dupla"><label>Categoria<select name="categoria">${opcoes(cats.map((x) => [x, x]), "Alimentação")}</select></label><label>Pago com<select name="meio">${opcoes(meios, "")}</select></label></div>
      <label>Se foi no cartão, entra na fatura de<select name="fatura">${opcoes([[prox, mesNome(prox)], [m, mesNome(m)]], prox)}</select></label>`,
    (d) => {
      const valor = F.lerValor(d.valor);
      if (!d.nome.trim() || !valor) return ERRO;
      const [tipo, onde] = [d.meio[0], d.meio.slice(2)];
      F.lancarGasto(f(), { descricao: d.nome.trim(), valor, data: d.data, categoria: d.categoria, cartao: tipo === "k" ? onde : tipo === "b" ? "Pix ou débito" : "Dinheiro",
        banco: tipo === "b" ? onde : "", fatura: tipo === "k" ? d.fatura : d.data.slice(0, 7) }, u.hoje);
      u.mudou(); recado("Gasto lançado.");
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
    telas: { financas: com(telaMes), outra: com(telaOutra), previsao: com(telaPrevisao), gastos: com(telaGastos) },
    lerGrafico,
    // Uma linha só na tela Hoje, quando há conta vencida ou vencendo até amanhã.
    aviso() {
      if (!f()) return "";
      const l = F.vencendo(f(), u.somarDias(u.hoje, 1));
      if (!l.length) return "";
      const nomes = l.slice(0, 2).map((c) => h(c.nome)).join(", ") + (l.length > 2 ? ` e mais ${l.length - 2}` : "");
      return `<button class="linha-aviso" data-acao="aba" data-aba="financas"><strong>${l.length === 1 ? "1 conta" : `${l.length} contas`} para pagar</strong><span>${nomes}</span></button>`;
    },
    acoes: {
      conta: (d) => janelaConta(d.id), pagar: (d) => janelaPagar(d.id), saldo: janelaSaldo, pix: janelaPix, acerto: janelaAcerto,
      entrada: (d) => janelaEntrada(d.id), receber: (d) => janelaReceber(d.id), gasto: janelaGasto, cartao: (d) => janelaCartao(d.id),
      alcance: (d) => { alcance = Number(d.n); u.desenhar(); },
      "quando-puder": (d) => { const q = f().quandoPuder.find((x) => x.id === d.id); q.pago = !q.pago; if (q.pago) u.marcou(d.id); u.mudou(); },
      "excluir-pix": (d) => excluir("Excluir este Pix?", () => F.removerPix(f(), d.id, u.hoje)),
      "excluir-acerto": (d) => excluir("Excluir este acerto?", () => { f().outra.acertos = f().outra.acertos.filter((a) => a.id !== d.id); }),
      "excluir-gasto": (d) => excluir("Excluir esta compra?", () => F.removerGasto(f(), d.id, u.hoje)),
    },
  };
}
