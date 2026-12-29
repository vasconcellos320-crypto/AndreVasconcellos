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

  const semDados = () => `<h1>Finanças</h1><p>Suas contas ainda não estão neste aparelho.</p>
    <p class="fraco">Envie o arquivo <strong>meus-dados.json</strong>, que traz a rotina e as finanças juntas. Ele fica só aqui.</p>
    <div class="botoes"><button class="forte" data-acao="importar">Enviar arquivo</button></div>`;

  // ---------- Mês ----------
  const semana = (iso) => new Date(iso + "T12:00").toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "");
  function linhaConta(c) {
    const gravada = f().contas.includes(c);
    const paga = c.status === "Pago";
    const vencida = !paga && !!c.vencimento && c.vencimento < u.hoje;
    const quando = !c.vencimento ? "sem data" : paga ? "" : vencida ? `<span class="alerta">venceu em ${dm(c.vencimento)}</span>` : `vence dia ${Number(c.vencimento.slice(8))}, ${semana(c.vencimento)}`;
    const extra = [parcela(c), c.atrasadaDe ? `veio de ${mesNome(c.atrasadaDe)}` : "", c.estimado && !paga && c.valor != null ? "valor pode mudar" : ""].filter(Boolean).join(", ");
    return `<li class="conta">
      <button class="conta-corpo" data-acao="conta" data-id="${h(c.id)}"${gravada ? "" : " disabled"}>
        <span class="corpo"><span class="nome">${h(c.nome)}</span>${quando ? `<span class="sub">${quando}</span>` : ""}${extra ? `<span class="sub">${extra}</span>` : ""}</span>
        <span class="preco">${emReais(c.valor)}</span>
      </button>
      ${!gravada ? "" : paga ? `<button class="leve" data-acao="pagar" data-id="${h(c.id)}" aria-label="Desfazer pagamento de ${h(c.nome)}">Desfazer</button>`
        : `<button class="pagar" data-acao="pagar" data-id="${h(c.id)}" aria-label="Pagar ${h(c.nome)}">Pagar</button>`}</li>`;
  }

  const linhaEntrada = (e) => `<li class="conta"><button class="conta-corpo" data-acao="entrada" data-id="${h(e.id)}">
        <span class="corpo"><span class="nome">${h(e.descricao)}</span><span class="sub">${e.recebido ? "recebido" : `previsto para ${dm(e.data)}`}${e.aConfirmar && !e.recebido ? ", valor pode mudar" : ""}</span></span><span class="preco">${emReais(e.valor)}</span></button>
        <button class="${e.recebido ? "leve" : "pagar"}" data-acao="receber" data-id="${h(e.id)}" aria-label="${e.recebido ? "Desfazer recebimento de" : "Recebi"} ${h(e.descricao)}">${e.recebido ? "Desfazer" : "Recebi"}</button></li>`;

  // Tenho + vai entrar + a outra pessoa manda - contas = sobra. Sai das mesmas linhas da previsão, então sempre fecha.
  function contaDoMes(mes) {
    const p = F.previsoes(f(), mes, u.hoje);
    // Enquanto não há conta ou entrada antes deste mês, o ponto de partida é o saldo real do banco.
    const antes = p.sozinho.linhas.some((l) => l.data < `${mes}-01`) ? p.emDia.linhas.filter((l) => l.data < `${mes}-01`) : [];
    const doMes = p.sozinho.linhas.filter((l) => l.data.startsWith(mes));
    const soma = (l) => l.reduce((s, x) => s + x.valor, 0);
    const tenho = antes.length ? antes.at(-1).saldo : f().saldo.valor;
    const entra = soma(doMes.filter((l) => l.valor > 0)), contas = -soma(doMes.filter((l) => l.valor < 0));
    const sobra = p.emDia.saldoFinal;
    return { tenho, real: !antes.length, entra, contas, sobra, manda: sobra - tenho - entra + contas, semEla: p.sozinho.saldoFinal };
  }

  function telaMes() {
    const mes = u.mes, nomeMes = mesNome(mes);
    const v = F.comPrevistas(f(), mes);
    const contas = v.contas.filter((c) => c.mes === mes).sort((a, b) => (a.vencimento ?? "9").localeCompare(b.vencimento ?? "9"));
    const abertas = contas.filter((c) => c.status === "A pagar");
    const pagas = contas.filter((c) => c.status === "Pago");
    const levadas = contas.filter((c) => c.status === "Levada");
    const atrasadas = abertas.filter((c) => c.vencimento && c.vencimento < u.hoje);
    const logo = abertas.filter((c) => !atrasadas.includes(c) && c.vencimento && c.vencimento <= u.somarDias(u.hoje, 7));
    const resto = abertas.filter((c) => !atrasadas.includes(c) && !logo.includes(c));
    const lista = (titulo, l) => (l.length ? `<h2>${titulo}</h2><ul class="contas">${l.map(linhaConta).join("")}</ul>` : "");
    const entradas = f().entradas.filter((e) => e.data.startsWith(mes)).sort((a, b) => a.data.localeCompare(b.data));
    let topo;
    if (mes >= u.hoje.slice(0, 7)) {
      const c = contaDoMes(mes), r = resumoMes(v, mes, u.hoje), d = contaDaOutra(v, mes);
      const linha = (sinal, texto, valor) => `<div><dt><b>${sinal}</b>${texto}</dt><dd>${emReais(valor)}</dd></div>`;
      topo = `<section class="heroi"><p>${c.sobra < -0.004 ? "Vai faltar" : "Deve sobrar"} no fim de ${nomeMes}</p>${numero(Math.abs(c.sobra))}</section>
        <dl class="soma">
          ${linha("", c.real ? `Tenho na conta <button class="leve" data-acao="saldo">Corrigir</button>` : "Sobrou do mês anterior", c.tenho)}
          ${c.entra ? linha("+", "Vou receber", c.entra) : ""}
          ${Math.abs(c.manda) > 0.004 ? linha(c.manda < 0 ? "−" : "+", c.manda < 0 ? `${nome()} já adiantou` : `${nome()} ainda manda`, Math.abs(c.manda)) : ""}
          ${linha("−", "Contas para pagar", c.contas)}
          <div class="total"><dt><b>=</b>${c.sobra < -0.004 ? "Falta" : "Sobra"}</dt><dd>${emReais(Math.abs(c.sobra))}</dd></div>
        </dl>
        ${c.semEla < c.sobra - 0.004 ? `<p class="${c.semEla < -0.004 ? "alerta" : "fraco"}">Se ${nome()} não mandar nada, ${c.semEla < -0.004 ? "faltam" : "sobram"} ${emReais(Math.abs(c.semEla))}.</p>` : ""}
        <details><summary>Entenda os valores</summary>
          <p class="fraco">As contas aparecem com o valor inteiro do boleto. Tirando a parte de ${nome()}, a sua é ${emReais(r.faltaPagar)}.</p>
          <p class="fraco">Contando tudo, ${nome()} ${d.falta < -0.004 ? "adiantou" : "deve"} ${emReais(Math.abs(d.falta))}.${Math.abs(d.saldoAnterior) > 0.004 ? ` Desse valor, ${emReais(d.saldoAnterior)} vêm do mês anterior e ficam fora da soma acima, por segurança.` : ""}</p></details>`;
    } else topo = `<section class="heroi"><p>Contas de ${nomeMes}</p>${numero(resumoMes(v, mes, u.hoje).total)}</section>`;
    return `${u.topoMes()}${topo}
      ${lista(`Atrasadas (${atrasadas.length})`, atrasadas)}${lista("Vencem nos próximos 7 dias", logo)}${lista(atrasadas.length || logo.length ? "Depois" : "Contas para pagar", resto)}
      ${!abertas.length ? `<p class="fraco">${pagas.length ? "Todas as contas deste mês estão pagas." : "Nenhuma conta para pagar neste mês."}</p>` : ""}
      <div class="botoes"><button data-acao="conta">Adicionar conta</button></div>
      ${entradas.length ? `<h2>Dinheiro para receber</h2><ul class="contas">${entradas.map(linhaEntrada).join("")}</ul>` : ""}
      <div class="botoes"><button data-acao="entrada">Adicionar entrada</button></div>
      ${pagas.length ? `<details><summary>Já pagas (${pagas.length})</summary><ul class="contas">${pagas.map(linhaConta).join("")}</ul></details>` : ""}
      ${levadas.length ? `<p class="fraco">Passaram para o mês seguinte: ${levadas.map((c) => h(c.nome)).join(", ")}.</p>` : ""}
      ${f().quandoPuder.length ? `<details><summary>Para pagar quando puder (${f().quandoPuder.filter((q) => !q.pago).length})</summary><p class="fraco">Não entram na soma do mês.</p><ul class="contas">${f().quandoPuder.map((q) => `<li class="conta${q.pago ? " feito" : ""}">
        <div class="conta-corpo"><span class="corpo"><span class="nome">${h(q.nome)}</span></span><span class="preco">${emReais(q.valor)}</span></div>
        <button class="marcar" data-acao="quando-puder" data-id="${h(q.id)}" aria-pressed="${q.pago}" aria-label="${h(q.nome)} pago">${u.CAIXA}</button></li>`).join("")}</ul></details>` : ""}`;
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
      <dl class="resumo">${linha("Devia do mês anterior", c.saldoAnterior)}${linha(`Parte das contas de ${mesNome(mes)}`, c.parte)}${c.acertos ? linha("Acertos combinados", c.acertos) : ""}${linha("Já mandou", -c.mandou)}</dl>
      <div class="botoes"><button class="forte" data-acao="pix">Lançar Pix</button><button data-acao="acerto">Lançar acerto</button></div>
      <h2>Pix recebidos</h2>${pix.length ? `<ul class="contas">${pix.map((r) => `<li class="conta"><button class="conta-corpo" data-acao="excluir-pix" data-id="${h(r.id)}">
        <span class="quando">${r.data ? r.data.slice(8) : "?"}</span><span class="corpo"><span class="nome">${r.data ? dataBR(r.data) : "Sem data"}</span></span><span class="preco">${emReais(r.valor)}</span></button></li>`).join("")}</ul>` : `<p class="fraco">Nenhum Pix em ${mesNome(mes)}. Lance aqui cada valor que chegar.</p>`}
      ${acertos.length ? `<h2>Acertos</h2><ul class="contas">${acertos.map((a) => `<li class="conta"><button class="conta-corpo" data-acao="excluir-acerto" data-id="${h(a.id)}"><span class="corpo"><span class="nome">${h(a.descricao)}</span></span><span class="preco">${emReais(a.valor)}</span></button></li>`).join("")}</ul>` : ""}
      <details><summary>Ver as contas divididas (${contas.length})</summary><ul class="contas">${contas.map((x) => `<li class="conta"><div class="conta-corpo"><span class="quando">${x.vencimento?.slice(8) ?? "?"}</span><span class="corpo"><span class="nome">${h(x.nome)}</span><span class="sub">${emReais(x.valor)} no total</span></span><span class="preco">${emReais(parteDaOutra(x))}</span></div></li>`).join("")}</ul></details>`;
  }

  // ---------- Gastos ----------
  function telaGastos() {
    const g = F.gastosDoMes(F.comPrevistas(f(), u.mes), u.mes);
    const maior = g.categorias[0]?.valor ?? 1;
    const barra = (c) => `<li><span>${h(c.nome)}</span><span class="preco">${emReais(c.valor)}</span><progress max="${maior}" value="${c.valor}" aria-label="${h(c.nome)}: ${Math.round((c.valor / g.total) * 100)}% do total"></progress></li>`;
    const x = f();
    return `${u.topoMes()}
      <section class="heroi"><p>Você gastou em ${mesNome(u.mes)}</p>${numero(g.total)}
        <p class="fraco">${g.entrou ? `É ${Math.round((g.total / g.entrou) * 100)}% dos ${emReais(g.entrou)} que entram no mês.` : "Sua parte das contas mais as compras."}</p></section>
      <div class="botoes"><button class="forte" data-acao="gasto">Adicionar gasto</button></div>
      ${g.categorias.length ? `<h2>Onde você mais gasta</h2><ul class="barras">${g.categorias.slice(0, 5).map(barra).join("")}</ul>${g.categorias.length > 5 ? `<details><summary>Ver as outras ${g.categorias.length - 5}</summary><ul class="barras">${g.categorias.slice(5).map(barra).join("")}</ul></details>` : ""}` : ""}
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
    telas: { financas: com(telaMes), outra: com(telaOutra), gastos: com(telaGastos) },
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
      "quando-puder": (d) => { const q = f().quandoPuder.find((x) => x.id === d.id); q.pago = !q.pago; if (q.pago) u.marcou(d.id); u.mudou(); },
      "excluir-pix": (d) => excluir("Excluir este Pix?", () => F.removerPix(f(), d.id, u.hoje)),
      "excluir-acerto": (d) => excluir("Excluir este acerto?", () => { f().outra.acertos = f().outra.acertos.filter((a) => a.id !== d.id); }),
      "excluir-gasto": (d) => excluir("Excluir esta compra?", () => F.removerGasto(f(), d.id, u.hoje)),
    },
  };
}
