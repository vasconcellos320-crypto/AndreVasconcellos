// Telas do app. As contas ficam em agenda.js e motor.js; os dados, em banco.js.
import { hojeLocal } from "./motor.js";
import * as A from "./agenda.js";
import * as banco from "./banco.js";

const tela = document.querySelector("#tela");
const abas = document.querySelector("#abas");
const janela = document.querySelector("#janela");
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = { Dom: "Domingo", Seg: "Segunda", Ter: "Terça", Qua: "Quarta", Qui: "Quinta", Sex: "Sexta", "Sáb": "Sábado" };
const MATERIAS = ["Programação", "Inglês", "Matemática", "Investimentos", "Finanças", "Faculdade", "Curso curto", "Outro"];
const PRAZOS = [[0.5, "2 semanas"], [1, "1 mês"], [2, "2 meses"], [3, "3 meses"], [4, "4 meses"], [6, "6 meses"], [9, "9 meses"], [12, "1 ano"]];

const carregou = banco.ler();
let estado = null;
let hoje = calcularHoje();
let aba = "entrada"; // logo com o botão Entrar; depois, Início
let area = "rotina"; // Rotina e Finanças têm barras diferentes
let dia = hoje;
let mes = hoje.slice(0, 7);
let agenda = null;
let aoEnviar = null; // o que fazer quando o formulário da janela for salvo

// ---------- Ajudas ----------
function calcularHoje() {
  const teste = new URLSearchParams(location.search).get("hoje");
  return location.hostname === "localhost" && /^\d{4}-\d{2}-\d{2}$/.test(teste ?? "") ? teste : hojeLocal();
}
const h = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const dataBR = (iso) => iso.split("-").reverse().join("/");
const num = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
const reais = (c) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const classe = (area) => "a-" + area.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]+/g, "-");
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const tempo = (horas) => {
  const min = Math.round(horas * 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, "0") : ""}`;
};
const porExtenso = (iso) => `${SEMANA[A.diaSemana(iso)]}, ${Number(iso.slice(8))} de ${MESES[iso.slice(5, 7) - 1]}`;
const mudarMes = (m, n) => new Date(Date.UTC(+m.slice(0, 4), m.slice(5) - 1 + n, 1)).toISOString().slice(0, 7);
const linkSeguro = (l) => (/^https?:\/\//i.test(l ?? "") ? l : null);
const opcoes = (lista, atual) => lista.map(([v, t]) => `<option value="${h(v)}"${v === atual ? " selected" : ""}>${h(t)}</option>`).join("");

let relogio;
function recado(texto) {
  const r = document.querySelector("#recado");
  r.textContent = texto;
  clearTimeout(relogio);
  relogio = setTimeout(() => { r.textContent = ""; }, 4000);
}

function mudou() {
  agenda = A.montarAgenda(estado, hoje);
  desenhar();
  banco.gravar(estado).catch(() => recado("Não consegui salvar neste aparelho. Faça um backup agora."));
}

// ---------- Telas ----------
function desenhar() {
  const capa = aba === "entrada" || (estado && aba === "inicio");
  document.body.classList.toggle("capa", capa);
  abas.hidden = !estado || capa;
  tela.className = capa ? aba : estado && aba === "quadro" ? "largo" : "";
  if (aba === "entrada") { tela.innerHTML = telaEntrada(); return; }
  if (!estado) { tela.innerHTML = instalado || semInstalar ? telaImportar() : telaInstalar(); return; }
  for (const b of abas.children) {
    b.toggleAttribute("aria-current", b.dataset.aba === aba);
    b.hidden = !!b.dataset.area && b.dataset.area !== area;
  }
  tela.innerHTML = { inicio: telaInicio, hoje: telaHoje, quadro: telaQuadro, cursos: telaCursos, financas: telaFinancas, ajustes: telaAjustes }[aba]();
}

const telaEntrada = () => `
  <img src="./imagens/logo.webp" alt="AV, Andre Vasconcellos" width="819" height="1456">
  <button class="entrar" data-acao="aba" data-aba="inicio">Entrar</button>`;

const porta = (destino, imagem, nome) => `<button class="porta" data-acao="aba" data-aba="${destino}">
  <img src="./imagens/${imagem}.webp" alt=""><span>${nome}</span></button>`;
const telaInicio = () => porta("hoje", "rotina", "Rotina") + porta("financas", "financas", "Finanças");

// O app da Tela de Início não enxerga o que foi salvo no Safari: primeiro instala, depois importa.
const local = location.hostname === "localhost";
const instalado = local || navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
let semInstalar = false;
const telaInstalar = () => `
  <h1>Coloque o app na Tela de Início</h1>
  <ol class="passos"><li>Abra este endereço no <strong>Safari</strong>.</li><li>Toque em <strong>Compartilhar</strong>.</li>
    <li>Toque em <strong>Adicionar à Tela de Início</strong>.</li><li>Abra pelo ícone novo e importe o seu plano lá.</li></ol>
  <p class="fraco">O que for salvo aqui no navegador não aparece no app do ícone.</p>
  <div class="botoes"><button data-acao="sem-instalar">Usar no navegador mesmo assim</button></div>`;

const telaImportar = () => `
  <h1>Minha rotina</h1>
  <p>Para começar, escolha o arquivo <strong>plano.json</strong> ou um backup seu. Ele fica só neste aparelho.</p>
  <div class="botoes"><button class="forte" data-acao="importar">Importar plano</button></div>`;

function avisosHTML() {
  return A.avisosDeTermino(estado, agenda, hoje).map((a) => `
    <div class="aviso ${classe(a.area)}">
      <strong>${h(a.nome)}</strong> termina em ${dataBR(a.termina)}.
      <p class="fraco">${a.proximo ? `Depois entra: ${h(a.proximo.nome)}.` : "Escolha o que entra no lugar."}</p>
      <div class="botoes">
        <button data-acao="escolher-proximo" data-id="${h(a.id)}">Escolher outro</button>
        <button class="leve" data-acao="aviso-ok" data-id="${h(a.id)}">${a.proximo ? "Manter" : "Agora não"}</button>
      </div>
    </div>`).join("");
}

function avisoBackup() {
  const ultimo = [estado.ultimoBackup, estado.backupAdiado, estado.primeiroUso].filter(Boolean).sort().at(-1);
  if (!ultimo || hoje < A.somarDias(ultimo, 7)) return "";
  return `<div class="aviso">Faz 7 dias ou mais que você não faz backup.
    <div class="botoes"><button data-acao="backup">Fazer agora</button><button class="leve" data-acao="adiar-backup">Depois</button></div></div>`;
}

function itemHTML(i) {
  const futuro = i.data > hoje;
  const link = linkSeguro(i.link);
  const partes = [i.horario, i.tipo === "estudo" || i.tipo === "tarefa" || i.tipo === "conta" ? `<b>${h(i.area)}</b>` : "",
    i.valor ? reais(i.valor) : "", h(i.detalhe), i.desde ? `<span class="alerta">${i.tipo === "conta" ? "venceu em" : "desde"} ${dataBR(i.desde)}</span>` : ""];
  return `<li class="item ${classe(i.area)}${i.feito ? " feito" : ""}">
    <button class="tique" data-acao="ticar" data-id="${h(i.id)}" aria-pressed="${i.feito}"${futuro ? " disabled" : ""}>
      <span class="caixa" aria-hidden="true">${i.feito ? "✓" : ""}</span>
      <span class="corpo"><span class="nome">${h(i.titulo)}</span><span class="sub">${partes.filter(Boolean).join(" · ")}</span></span>
    </button>
    ${link || i.tarefaId ? `<div class="lado">
      ${link ? `<a href="${h(link)}" target="_blank" rel="noopener noreferrer" aria-label="Abrir o curso ${h(i.titulo)}">Abrir</a>` : ""}
      ${i.tarefaId ? `<button data-acao="tarefa" data-id="${h(i.tarefaId)}" aria-label="Editar ${h(i.titulo)}">Editar</button>` : ""}</div>` : ""}
  </li>`;
}

function telaHoje() {
  const l = (agenda.porDia.get(dia) ?? []).filter((i) => !i.livre);
  const feitas = l.filter((i) => i.feito).length;
  const s = A.resumoSemana(agenda.itens, hoje);
  return `
    <div class="topo">
      <button class="seta" data-acao="dia" data-n="-1" aria-label="Dia anterior">‹</button>
      <div><h1>${porExtenso(dia)}</h1><span class="fraco">${dia === hoje ? "Hoje" : dataBR(dia)} · ${feitas} de ${l.length} feitas</span></div>
      <button class="seta" data-acao="dia" data-n="1" aria-label="Próximo dia">›</button>
    </div>
    <progress max="${l.length || 1}" value="${feitas}" aria-label="Progresso do dia"></progress>
    ${dia !== hoje ? `<div class="botoes"><button data-acao="ir-hoje">Voltar para hoje</button></div>` : avisoBackup() + avisosHTML()}
    ${dia > hoje ? `<p class="fraco">Este dia ainda não chegou. Você poderá ticar quando for a data.</p>` : ""}
    <ul class="lista">${l.map(itemHTML).join("")}</ul>
    ${l.length ? "" : `<p class="fraco">Nada marcado para este dia.</p>`}
    <div class="botoes"><button class="forte" data-acao="tarefa">+ Adicionar tarefa</button></div>
    ${dia === hoje && s.total ? `<h2>Esta semana</h2><p>${s.feitas} de ${s.total} feitas.${s.fraca ? ` O que mais ficou para trás: <strong>${h(s.fraca.area)}</strong> (${s.fraca.feitas} de ${s.fraca.total}).` : ""}</p>` : ""}`;
}

const topoMes = () => `<div class="topo">
  <button class="seta" data-acao="mes" data-n="-1" aria-label="Mês anterior">‹</button>
  <div><h1>${MESES[mes.slice(5) - 1][0].toUpperCase() + MESES[mes.slice(5) - 1].slice(1)} de ${mes.slice(0, 4)}</h1></div>
  <button class="seta" data-acao="mes" data-n="1" aria-label="Próximo mês">›</button></div>`;

function telaQuadro() {
  const doMes = agenda.itens.filter((i) => i.data.startsWith(mes));
  const horas = {};
  for (const i of doMes) if (i.tipo === "estudo" && !i.livre) horas[i.area] = (horas[i.area] ?? 0) + i.horas;
  const colunas = [...A.DIAS.slice(1), "Dom"];
  let celulas = colunas.map((d) => `<div class="cab">${d}</div>`).join("");
  const fim = A.ultimoDiaDoMes(`${mes}-01`);
  for (let d = A.segundaDe(`${mes}-01`); d <= fim; d = A.somarDias(d, 1)) {
    if (!d.startsWith(mes)) { celulas += "<div></div>"; continue; }
    const l = agenda.porDia.get(d) ?? [];
    const contam = l.filter((i) => !i.livre);
    const feitas = contam.filter((i) => i.feito).length;
    celulas += `<button class="dia${d === hoje ? " hoje" : ""}" data-acao="abrir-dia" data-dia="${d}">
      <span class="num">${Number(d.slice(8))}${d <= hoje && contam.length ? `<small>${feitas} de ${contam.length}</small>` : ""}</span>
      ${l.filter((i) => i.tipo !== "habito").map((i) => `<span class="bloco ${classe(i.area)}"><b>${i.feito ? "✓ " : ""}${h(i.horario === "Almoço" ? `Almoço, ${tempo(i.horas)}` : i.horario || (i.tipo === "estudo" ? tempo(i.horas) : i.area))}</b><span>${h(i.titulo.replace(/^OBMEP [^,]+, |^OBMEP /, ""))}</span></span>`).join("")}
    </button>`;
  }
  return `${topoMes()}
    <div class="legenda">${Object.entries(horas).sort((a, b) => b[1] - a[1]).map(([a, n]) => `<span class="etiqueta ${classe(a)}">${h(a)} ${num(n)}h</span>`).join("")}</div>
    <div class="rolagem"><div class="quadro">${celulas}</div></div>
    <p class="fraco">Toque em um dia para abrir a lista dele.</p>`;
}

const ritmo = (c) => `${c.dias.join(", ")} · ${tempo(c.horasDia)} por dia`;

function telaCursos() {
  const cartoes = estado.meusCursos.map((c) => {
    const s = A.sessoesDoCurso(c, estado.marcacoes, hoje);
    const feitas = s.filter((x) => x.feito).reduce((t, x) => t + x.horas, 0);
    const pronto = feitas >= c.horas - 1e-6;
    return { c, pronto, html: `<div class="cartao ${classe(c.area)}">
      <strong class="materia">${h(c.area)}</strong><br><strong>${h(c.nome)}</strong>
      <progress max="${c.horas}" value="${Math.min(feitas, c.horas)}" aria-label="Progresso do curso"></progress>
      <p class="fraco">${num(feitas)}h de ${num(c.horas)}h${pronto ? " · Concluído" : c.naRotina ? ` · termina em ${dataBR(s.at(-1).data)}` : ""}</p>
      ${pronto ? "" : `<p class="fraco">Início: ${dataBR(c.inicio)} · ${ritmo(c)}${c.substitui ? ` · no lugar de ${h(c.substitui)}` : ""}</p>`}
      <div class="botoes">${!pronto && !c.naRotina ? `<button class="forte" data-acao="curso" data-id="${h(c.id)}" data-ativar="1">Colocar na rotina</button>` : ""}
        <button data-acao="curso" data-id="${h(c.id)}">Editar</button></div></div>` };
  });
  const grupo = (titulo, f) => { const l = cartoes.filter(f); return l.length ? `<h2>${titulo}</h2>${l.map((x) => x.html).join("")}` : ""; };
  const plano = A.filas(estado.plano, agenda.itensMotor, hoje).filter((f) => f.atual).map((f) => `
    <div class="cartao ${classe(f.area)}"><strong class="materia">${h(f.area)}</strong><br><strong>${h(f.atual.nome)}</strong>
      ${f.atual.horas ? `<progress max="${f.atual.horas}" value="${f.feitasNoAtual}" aria-label="Progresso do curso"></progress>` : ""}
      <p class="fraco">${f.atual.horas ? `${num(f.feitasNoAtual)}h de ${num(f.atual.horas)}h · ` : ""}${f.atual.previsao ? `termina em ${dataBR(f.atual.previsao)}` : "termina depois de 2027"}</p>
      ${f.depois.length ? `<p>Depois: ${h(f.depois[0].nome)}</p>
        ${f.area === "Finanças" ? "" : `<div class="botoes"><button data-acao="escolher-proximo" data-id="${h(f.atual.id)}">Trocar o próximo</button></div>`}
        <details><summary>Ver a fila (${f.depois.length})</summary><ol>${f.depois.map((c) => `<li>${h(c.nome)}${c.horas ? ` <span class="fraco">${num(c.horas)}h</span>` : ""}</li>`).join("")}</ol></details>` : ""}
    </div>`).join("");
  return `<h1>Cursos</h1>
    <div class="botoes"><button class="forte" data-acao="curso">+ Novo curso</button></div>
    ${avisosHTML()}
    ${grupo("Próximos cursos", (x) => !x.pronto && !x.c.naRotina)}
    ${grupo("Cursos novos na rotina", (x) => !x.pronto && x.c.naRotina)}
    <h2>Em andamento no plano</h2>${plano}
    ${grupo("Concluídos", (x) => x.pronto)}`;
}

function telaFinancas() {
  const r = A.resumoDoMes(estado, mes, hoje);
  return `${topoMes()}
    <div class="numeros">
      <div class="cartao"><span class="fraco">Entrou</span><strong>${reais(r.entrou)}</strong></div>
      <div class="cartao"><span class="fraco">Saiu</span><strong>${reais(r.saiu)}</strong></div>
      <div class="cartao"><span class="fraco">Falta pagar</span><strong>${reais(r.aPagar)}</strong></div>
      <div class="cartao"><span class="fraco">Deve sobrar</span><strong class="${r.sobra < 0 ? "alerta" : ""}">${reais(r.sobra)}</strong></div>
    </div>
    <div class="botoes">
      <button class="forte" data-acao="lancamento" data-tipo="saida">+ Gasto</button>
      <button data-acao="lancamento" data-tipo="entrada">+ Entrada</button>
      <button data-acao="conta">+ Conta a pagar</button>
    </div>
    <h2>Contas a pagar</h2>
    <ul class="lista">${[...r.abertas, ...r.pagas].map((v) => `<li class="item a-conta${v.paga ? " feito" : ""}">
      <button class="tique" data-acao="pagar" data-id="${h(v.id)}" aria-pressed="${v.paga}"><span class="caixa" aria-hidden="true">${v.paga ? "✓" : ""}</span>
        <span class="corpo"><span class="nome">${h(v.nome)}</span><span class="sub">${reais(v.valor)} · ${v.paga ? `paga em ${dataBR(v.pagaEm)}` : v.vence < hoje ? `<span class="alerta">venceu em ${dataBR(v.vence)}</span>` : `vence em ${dataBR(v.vence)}`}</span></span></button>
      <div class="lado"><button data-acao="conta" data-id="${h(v.conta.id)}" aria-label="Editar ${h(v.nome)}">Editar</button></div></li>`).join("")}</ul>
    ${r.abertas.length + r.pagas.length ? "" : `<p class="fraco">Nenhuma conta neste mês. As contas que você cadastrar aparecem também na lista do dia.</p>`}
    <h2>Entradas e gastos</h2>
    <ul class="lista">${r.lancamentos.map((l) => `<li class="item"><button class="tique" data-acao="lancamento" data-id="${h(l.id)}">
      <span class="corpo"><span class="nome">${h(l.nome)}</span><span class="sub">${l.tipo === "entrada" ? "Entrada" : "Gasto"} · ${reais(l.valor)} · ${dataBR(l.data)}</span></span></button></li>`).join("")}</ul>
    ${r.lancamentos.length ? "" : `<p class="fraco">Nenhum lançamento neste mês.</p>`}`;
}

function telaAjustes() {
  const f = estado.plano.ajustes.faculdadeInicio;
  return `<h1>Ajustes</h1>
    <h2>Faculdade</h2>
    <p>${f ? `Começa em ${dataBR(f)}.` : "Fora do plano."}</p>
    <div class="botoes"><button data-acao="faculdade">Mudar</button></div>
    <h2>Backup</h2>
    <p>Suas marcações ficam só neste aparelho. Faça um backup por semana.</p>
    <p class="fraco">Último backup: ${estado.ultimoBackup ? dataBR(estado.ultimoBackup) : "nenhum"}</p>
    <div class="botoes"><button class="forte" data-acao="backup">Fazer backup</button><button data-acao="importar">Importar arquivo</button></div>
    <p class="fraco">Versão 0.2</p>`;
}

// ---------- Janelas ----------
function abrirJanela(titulo, html, enviar, { salvar = "Salvar", excluir = null } = {}) {
  aoEnviar = enviar;
  janela.innerHTML = `<form method="dialog"><h1>${h(titulo)}</h1>${html}
    <p class="alerta" id="erro" role="alert"></p>
    <div class="botoes">${salvar ? `<button class="forte" value="salvar">${h(salvar)}</button>` : ""}
      <button type="button" data-acao="fechar">Cancelar</button>
      ${excluir ? `<button type="button" class="leve perigo" data-acao="excluir">Excluir</button>` : ""}</div></form>`;
  janela.excluir = excluir;
  if (!janela.open) janela.showModal();
}
const confirmar = (titulo, texto, botao, fazer) => abrirJanela(titulo, `<p>${h(texto)}</p>`, fazer, { salvar: botao });

// Um campo "enviar" devolve um texto quando há erro; aí a janela fica aberta.
janela.addEventListener("submit", (e) => {
  e.preventDefault();
  const erro = aoEnviar(Object.fromEntries(new FormData(e.target)), e.target, e.submitter?.value);
  if (erro) janela.querySelector("#erro").textContent = erro;
  else janela.close();
});

function janelaTarefa(id) {
  const t = estado.tarefas.find((x) => x.id === id);
  const repete = [["nao", "Não repete"], ["dia", "Todo dia"], ["uteis", "Segunda a sexta"], ["semana", "Toda semana, neste dia"], ["mes", "Todo mês, neste dia"]];
  const fixa = t && t.repete !== "nao"; // mudar a repetição bagunçaria as marcas antigas
  abrirJanela(t ? "Editar tarefa" : "Nova tarefa", `
    <label>O que é?<input name="nome" required maxlength="80" value="${h(t?.nome)}" placeholder="Ex.: lavar roupa"></label>
    <label>Tipo<select name="grupo">${opcoes(["Casa", "Pessoal", "Trabalho"].map((x) => [x, x]), t?.grupo ?? "Casa")}</select></label>
    ${fixa ? `<p class="fraco">${repete.find((r) => r[0] === t.repete)[1]}, desde ${dataBR(t.inicio)}. Para mudar a repetição, exclua e crie de novo.</p>` : `
    <div class="dupla"><label>Dia<input type="date" name="inicio" required value="${t?.inicio ?? (dia < hoje ? hoje : dia)}"></label>
    <label>Repete?<select name="repete">${opcoes(repete, t?.repete ?? "nao")}</select></label></div>`}
    <label>Horário (se quiser)<input type="time" name="horario" value="${h(t?.horario?.replace("h", ":").padStart(t?.horario ? 5 : 0, "0"))}"></label>`,
  (d) => {
    const nome = d.nome.trim();
    if (!nome) return "Escreva o nome da tarefa.";
    const horario = d.horario ? d.horario.replace(/^0/, "").replace(":", "h") : "";
    if (t) Object.assign(t, { ...d, nome, horario });
    else estado.tarefas.push({ id: novoId(), ...d, nome, horario });
    mudou();
  }, { excluir: t && (() => {
    // Repetida: para de aparecer a partir de hoje, mas o que já passou continua.
    if (fixa && t.inicio < hoje) t.fim = A.somarDias(hoje, -1);
    else {
      estado.tarefas = estado.tarefas.filter((x) => x !== t);
      for (const k of Object.keys(estado.marcacoes)) if (k === `t-${t.id}` || k.startsWith(`t-${t.id}-`)) delete estado.marcacoes[k];
    }
    mudou();
  }) });
}

function janelaCurso(id, { ativar = false, base = {} } = {}) {
  const c = estado.meusCursos.find((x) => x.id === id);
  const v = { nome: "", horas: "", area: "Programação", inicio: hoje, semanas: (2 * 52) / 12, dias: [], horasDia: "", horario: "", link: "", substitui: "", ...base, ...c };
  const semCurso = c ? A.montarAgenda({ ...estado, meusCursos: estado.meusCursos.filter((x) => x !== c) }, hoje) : agenda;
  const meses = PRAZOS.map(([m, t]) => [String(m), t]);
  const mesAtual = String(PRAZOS.find(([m]) => Math.abs((m * 52) / 12 - v.semanas) < 0.01)?.[0] ?? 2);
  const materias = MATERIAS.slice(0, -1).filter((a) => agenda.itensMotor.some((i) => i.area === a && i.data >= hoje));
  abrirJanela(c ? "Editar curso" : "Novo curso", `
    <label>Nome do curso<input name="nome" required maxlength="100" value="${h(v.nome)}"></label>
    <div class="dupla"><label>Carga horária<input name="horas" inputmode="decimal" required value="${v.horas ? num(v.horas) : ""}" placeholder="Ex.: 40"></label>
      <label>Matéria<select name="area">${opcoes(MATERIAS.map((x) => [x, x]), v.area)}</select></label></div>
    <div class="dupla"><label>Quero começar em<input type="date" name="inicio" required value="${v.inicio}"></label>
      <label>Terminar em até<select name="prazo">${opcoes(meses, mesAtual)}</select></label></div>
    <label>Onde encaixar<select name="substitui">${opcoes([["", "Horário extra"], ...materias.map((a) => [a, `No lugar de ${a}`])], v.substitui ?? "")}</select></label>
    <div id="sugestao" aria-live="polite"></div>
    <fieldset><legend>Dias da semana</legend><div class="dias">${[...A.DIAS.slice(1), "Dom"].map((d) =>
      `<label><input type="checkbox" name="d-${d}" aria-label="${SEMANA[d]}"${v.dias.includes(d) ? " checked" : ""}><span>${d}</span></label>`).join("")}</div></fieldset>
    <div class="dupla"><label>Horas por dia<input name="horasDia" inputmode="decimal" value="${v.horasDia ? num(v.horasDia) : ""}"></label>
      <label>Horário (se quiser)<input type="time" name="horario" value="${h(v.horario ? v.horario.replace("h", ":").padStart(5, "0") : "")}"></label></div>
    <p id="previsao" class="fraco" aria-live="polite"></p>
    <label>Link (se quiser)<input type="url" name="link" value="${h(v.link)}" placeholder="https://"></label>
    <div class="botoes"><button value="depois">Guardar para depois</button></div>`,
  (_, form, botao) => {
    const n = lerCurso(form);
    if (!n.nome) return "Escreva o nome do curso.";
    if (!(n.horas > 0 && n.horas <= 2000)) return "A carga horária precisa ser um número entre 1 e 2000.";
    if (!n.dias.length || !(n.horasDia >= 0.25 && n.horasDia <= 12)) return "Escolha os dias e as horas por dia.";
    n.naRotina = botao !== "depois";
    if (c) Object.assign(c, n); else estado.meusCursos.push({ id: novoId(), ...n });
    mudou();
    recado(n.naRotina ? "Curso colocado na rotina." : "Curso guardado em Próximos cursos.");
  }, { salvar: c?.naRotina ? "Salvar" : "Colocar na rotina", excluir: c && (() => {
    estado.meusCursos = estado.meusCursos.filter((x) => x !== c);
    for (const k of Object.keys(estado.marcacoes)) if (k.startsWith(`c-${c.id}-`)) delete estado.marcacoes[k];
    mudou();
  }) });

  const form = janela.querySelector("form");
  let tocou = !!v.dias.length && !ativar; // se ele já escolheu os dias, a sugestão não troca sozinha
  const aplicar = (o) => {
    for (const d of A.DIAS) form.elements[`d-${d}`].checked = o.dias.includes(d);
    form.elements.horasDia.value = num(o.horasDia);
  };
  const atualizar = (sugerirDeNovo) => {
    const n = lerCurso(form);
    const caixa = form.querySelector("#sugestao");
    const previsao = form.querySelector("#previsao");
    caixa.innerHTML = previsao.textContent = "";
    if (!(n.horas > 0 && n.horas <= 2000) || !n.inicio) return;
    const itens = n.substitui ? semCurso.itens.filter((i) => i.area !== n.substitui) : semCurso.itens;
    const carga = A.cargaPorDia(itens, n.inicio, n.semanas);
    const fim = A.somarDias(n.inicio, Math.ceil(n.semanas) * 7);
    const vezes = Map.groupBy(semCurso.itens.filter((i) => n.substitui && i.area === n.substitui && i.data >= n.inicio && i.data < fim), (i) => A.diaSemana(i.data));
    // Só conta o dia em que a matéria aparece em pelo menos metade das semanas.
    const preferidos = [...vezes].filter(([, l]) => l.length >= n.semanas / 2).map(([d]) => d);
    const s = A.sugerirRitmo({ horas: n.horas, semanas: n.semanas, carga, preferidos });
    if (sugerirDeNovo && !tocou && s.melhor) aplicar(s.melhor);
    const m = lerCurso(form);
    const igual = (o) => o.horasDia === m.horasDia && o.dias.join() === m.dias.join();
    caixa.innerHTML = s.melhor
      ? `<p><strong>Sugestão</strong> <span class="fraco">(dá ${num(s.porSemana)}h por semana)</span></p><div class="opcoes">${s.opcoes.map((o, i) =>
        `<button type="button" data-opcao="${i}" aria-pressed="${igual(o)}"><strong>${o.dias.length} ${o.dias.length > 1 ? "dias" : "dia"} por semana, ${tempo(o.horasDia)} por dia</strong>${o === s.melhor ? " (recomendado)" : ""}<br><span class="fraco">${o.dias.join(", ")}</span></button>`).join("")}</div>`
      : `<p class="alerta">Esse prazo é curto demais: seriam ${num(Math.round(s.porSemana))}h por semana. Com 2h por dia, 5 dias por semana, leva cerca de ${s.semanasMinimas} semanas.</p>`;
    caixa.querySelectorAll("[data-opcao]").forEach((b) => b.addEventListener("click", () => { tocou = true; aplicar(s.opcoes[b.dataset.opcao]); atualizar(false); }));
    if (m.dias.length && m.horasDia >= 0.25) {
      const ultima = A.sessoesDoCurso({ ...m, id: c?.id ?? "novo", naRotina: true }, estado.marcacoes, hoje).at(-1);
      const pico = Math.max(...m.dias.map((d) => (carga[d] ?? 0) + m.horasDia));
      if (ultima) previsao.textContent = `Termina em ${dataBR(ultima.data)}.${pico > 4 ? ` Atenção: há dia chegando a ${tempo(pico)} de estudo.` : ""}`;
    }
  };
  form.addEventListener("input", (e) => {
    const manual = e.target.name === "horasDia" || e.target.name.startsWith("d-");
    if (manual) tocou = true;
    else if (["horas", "prazo", "substitui", "inicio"].includes(e.target.name)) tocou = false;
    atualizar(!manual);
  });
  atualizar(true);
}

function lerCurso(form) {
  const e = form.elements;
  const n = (t) => Number(String(t).trim().replace(",", ".")) || 0;
  return { nome: e.nome.value.trim(), horas: n(e.horas.value), area: e.area.value, inicio: e.inicio.value,
    semanas: (Number(e.prazo.value) * 52) / 12, substitui: e.substitui.value || null,
    dias: A.DIAS.filter((d) => e[`d-${d}`].checked), horasDia: n(e.horasDia.value),
    horario: e.horario.value ? e.horario.value.replace(/^0/, "").replace(":", "h") : "", link: linkSeguro(e.link.value.trim()) ?? "" };
}

function janelaProximo(id) {
  const meu = estado.meusCursos.find((c) => c.id === id);
  const atual = meu ?? estado.plano.cursos.find((c) => c.id === id);
  const fila = A.filas(estado.plano, agenda.itensMotor, hoje).find((f) => f.atual?.id === id);
  const guardados = estado.meusCursos.filter((c) => !c.naRotina && c.id !== id);
  const termina = meu ? A.sessoesDoCurso(meu, estado.marcacoes, hoje).at(-1)?.data : fila?.atual.previsao;
  const inicio = A.somarDias(termina ?? hoje, 1);
  const substitui = meu ? meu.substitui : atual.area;
  abrirJanela("O que entra no lugar?", `
    <p>Depois de <strong>${h(atual.nome)}</strong>:</p>
    ${guardados.length ? `<h2>Seus próximos cursos</h2><div class="opcoes">${guardados.map((c) => `<button type="button" data-meu="${h(c.id)}">${h(c.nome)} <span class="fraco">${num(c.horas)}h</span></button>`).join("")}</div>` : ""}
    <div class="opcoes"><button type="button" data-meu="">+ Cadastrar outro curso</button></div>
    ${fila?.depois.length ? `<h2>Da fila de ${h(atual.area)}</h2><div class="opcoes">${fila.depois.map((c, i) => `<button type="button" data-fila="${h(c.id)}">${h(c.nome)} <span class="fraco">${num(c.horas)}h${i === 0 ? " · é o próximo hoje" : ""}</span></button>`).join("")}</div>` : ""}`,
  () => {}, { salvar: null });
  const visto = () => { estado.avisosVistos = [...new Set([...estado.avisosVistos, id])]; };
  janela.querySelectorAll("[data-fila]").forEach((b) => b.addEventListener("click", () => {
    estado.plano = A.porComoProximo(estado.plano, id, b.dataset.fila);
    visto(); janela.close(); mudou(); recado("Próximo curso trocado.");
  }));
  janela.querySelectorAll("[data-meu]").forEach((b) => b.addEventListener("click", () => {
    const g = estado.meusCursos.find((c) => c.id === b.dataset.meu);
    janelaCurso(null, { base: { ...(g ?? { area: atual.area }), inicio, substitui: substitui ?? "", dias: [], horasDia: "" } });
    const salvar = aoEnviar;
    aoEnviar = (...x) => {
      const antes = estado.meusCursos;
      if (g) estado.meusCursos = antes.filter((c) => c !== g);
      visto();
      const erro = salvar(...x);
      if (erro) { estado.meusCursos = antes; estado.avisosVistos = estado.avisosVistos.filter((v) => v !== id); }
      return erro;
    };
  }));
}

function janelaConta(id) {
  const c = estado.contas.find((x) => x.id === id);
  abrirJanela(c ? "Editar conta" : "Nova conta a pagar", `
    <label>Nome<input name="nome" required maxlength="80" value="${h(c?.nome)}" placeholder="Ex.: conta de luz"></label>
    <label>Valor<input name="valor" inputmode="decimal" required value="${c ? (c.valor / 100).toFixed(2).replace(".", ",") : ""}" placeholder="Ex.: 150,00"></label>
    ${c ? `<p class="fraco">${c.repete === "mes" ? "Todo mês" : "Uma vez"}, vencimento a partir de ${dataBR(c.inicio)}. O novo valor vale para o que ainda não foi pago.</p>` : `
    <div class="dupla"><label>Vence em<input type="date" name="inicio" required value="${hoje}"></label>
    <label>Repete?<select name="repete">${opcoes([["mes", "Todo mês"], ["nao", "Só uma vez"]], "mes")}</select></label></div>`}`,
  (d) => {
    const valor = A.lerValor(d.valor);
    if (!d.nome.trim() || !valor) return "Confira o nome e o valor. Exemplo de valor: 150,00.";
    if (c) Object.assign(c, { nome: d.nome.trim(), valor });
    else estado.contas.push({ id: novoId(), ...d, nome: d.nome.trim(), valor });
    mudou();
  }, { excluir: c && (() => {
    const pagas = Object.keys(estado.marcacoes).filter((k) => k.startsWith(`f-${c.id}-`)).map((k) => k.slice(-7)).sort();
    // Se já houve pagamento, mantém o histórico e para de cobrar depois do último mês pago.
    if (pagas.length) c.fim = A.ultimoDiaDoMes(`${pagas.at(-1)}-01`);
    else estado.contas = estado.contas.filter((x) => x !== c);
    mudou();
  }) });
}

function janelaLancamento(id, tipo) {
  const l = estado.lancamentos.find((x) => x.id === id);
  tipo = l?.tipo ?? tipo;
  abrirJanela(tipo === "entrada" ? "Entrada" : "Gasto", `
    <label>Valor<input name="valor" inputmode="decimal" required value="${l ? (l.valor / 100).toFixed(2).replace(".", ",") : ""}" placeholder="Ex.: 50,00"></label>
    <label>Descrição<input name="nome" required maxlength="80" value="${h(l?.nome)}" placeholder="${tipo === "entrada" ? "Ex.: salário" : "Ex.: mercado"}"></label>
    <label>Data<input type="date" name="data" required value="${l?.data ?? hoje}"></label>`,
  (d) => {
    const valor = A.lerValor(d.valor);
    if (!d.nome.trim() || !valor) return "Confira a descrição e o valor. Exemplo de valor: 50,00.";
    const novo = { tipo, nome: d.nome.trim(), valor, data: d.data };
    if (l) Object.assign(l, novo); else estado.lancamentos.push({ id: novoId(), ...novo });
    mudou();
  }, { excluir: l && (() => { estado.lancamentos = estado.lancamentos.filter((x) => x !== l); mudou(); }) });
}

function janelaFaculdade() {
  const f = estado.plano.ajustes.faculdadeInicio;
  abrirJanela("Faculdade", `<label>Começa em<input type="date" name="data" value="${f ?? ""}"></label>
    <p class="fraco">Deixe em branco se não for fazer. A sexta volta para Programação e o sábado das 11h fica livre. O que você já ticou não muda.</p>`,
  (d) => { estado.plano.ajustes.faculdadeInicio = d.data || null; mudou(); });
}

// ---------- Arquivos ----------
async function backup() {
  const { ultimoBackup, backupAdiado, primeiroUso, ...dados } = estado;
  const nome = `rotina-backup-${hoje}.json`;
  const arquivo = new File([JSON.stringify({ versao: 2, ...dados })], nome, { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [arquivo] }) && matchMedia("(pointer: coarse)").matches) await navigator.share({ files: [arquivo] });
    else {
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(arquivo), download: nome });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    estado.ultimoBackup = hoje;
    mudou();
  } catch (e) { if (e.name !== "AbortError") recado("Não consegui criar o backup."); }
}

const seletor = Object.assign(document.createElement("input"), { type: "file", accept: ".json,application/json", id: "arquivo", hidden: true });
document.body.append(seletor);
seletor.addEventListener("change", async () => {
  const f = seletor.files[0];
  if (!f) return;
  await carregou.catch(() => {}); // a leitura inicial não pode passar por cima da importação
  const lido = A.lerArquivo(await f.text());
  seletor.value = "";
  if (!lido) { recado("Este arquivo não é um plano nem um backup válido. Nada mudou."); return; }
  const vazio = { marcacoes: {}, tarefas: [], meusCursos: [], avisosVistos: [], contas: [], lancamentos: [] };
  const aplicar = () => {
    estado = lido.tipo === "plano" ? { ...vazio, ...estado, plano: lido.plano } : lido.estado;
    estado.primeiroUso ??= hoje;
    navigator.storage?.persist?.();
    mudou();
    recado("Arquivo importado.");
  };
  if (!estado) { aplicar(); return; }
  confirmar("Importar arquivo", lido.tipo === "plano"
    ? "O plano de estudos será trocado pelo do arquivo. Suas marcações, tarefas e finanças continuam."
    : `Tudo o que está no app será trocado pelo backup: ${Object.keys(lido.estado.marcacoes).length} marcações, ${lido.estado.tarefas.length} tarefas, ${lido.estado.meusCursos.length} cursos novos e ${lido.estado.contas.length} contas.`, "Substituir", aplicar);
});

// ---------- Toques ----------
function ticar(id) {
  const m = estado.marcacoes;
  if (m[id]) { delete m[id]; mudou(); return; }
  const i = agenda.itens.find((x) => x.id === id);
  if (!i || (i.data > hoje && i.tipo !== "conta")) return;
  m[id] = { status: "Feito", area: i.area, atividade: i.atividade ?? i.titulo, horas: i.horas,
    data: i.data > hoje ? hoje : i.data, marcadoEm: new Date().toISOString(), ...(i.tipo === "conta" && { valor: i.valor }) };
  mudou();
}

const acoes = {
  aba: (d) => { aba = d.aba; if (aba === "hoje") area = "rotina"; if (aba === "financas") area = "financas"; if (aba === "hoje") dia = hoje; if (aba === "quadro" || aba === "financas") mes = hoje.slice(0, 7); desenhar(); scrollTo(0, 0); if (aba === "quadro") mostrarHojeNoQuadro(); },
  dia: (d) => { dia = A.somarDias(dia, Number(d.n)); desenhar(); },
  "ir-hoje": () => { dia = hoje; desenhar(); },
  "abrir-dia": (d) => { dia = d.dia; aba = "hoje"; desenhar(); scrollTo(0, 0); },
  mes: (d) => { mes = mudarMes(mes, Number(d.n)); desenhar(); },
  ticar: (d) => ticar(d.id),
  pagar: (d) => pagar(d.id),
  tarefa: (d) => janelaTarefa(d.id),
  curso: (d) => janelaCurso(d.id, { ativar: !!d.ativar }),
  conta: (d) => janelaConta(d.id),
  lancamento: (d) => janelaLancamento(d.id, d.tipo),
  "escolher-proximo": (d) => janelaProximo(d.id),
  "aviso-ok": (d) => { estado.avisosVistos.push(d.id); mudou(); },
  faculdade: janelaFaculdade,
  backup,
  importar: () => seletor.click(),
  "sem-instalar": () => { semInstalar = true; desenhar(); },
  "adiar-backup": () => { estado.backupAdiado = hoje; mudou(); },
  fechar: () => janela.close(),
  excluir: () => { const f = janela.excluir; confirmar("Excluir?", "Isso não pode ser desfeito.", "Excluir", () => { f(); }); },
};

// Na tela Finanças dá para ver meses distantes, que não estão na agenda.
function pagar(id) {
  if (estado.marcacoes[id]) { delete estado.marcacoes[id]; mudou(); return; }
  const v = A.vencimentos(estado.contas, estado.marcacoes, A.ultimoDiaDoMes(`${mes}-01`)).find((x) => x.id === id);
  if (!v) return;
  estado.marcacoes[id] = { status: "Feito", area: "Conta", atividade: v.nome, horas: null, data: hoje, valor: v.valor, marcadoEm: new Date().toISOString() };
  mudou();
}

function mostrarHojeNoQuadro() {
  const alvo = tela.querySelector(".dia.hoje");
  const caixa = tela.querySelector(".rolagem");
  if (alvo && caixa) caixa.scrollLeft = alvo.offsetLeft - caixa.offsetLeft - 16;
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-acao]");
  if (!b) return;
  const foco = b.dataset.id && `[data-acao="${b.dataset.acao}"][data-id="${CSS.escape(b.dataset.id)}"]`;
  acoes[b.dataset.acao](b.dataset);
  if (foco && !janela.open) tela.querySelector(foco)?.focus({ preventScroll: true });
});

// O app pode ficar aberto de um dia para o outro.
document.addEventListener("visibilitychange", () => {
  if (document.hidden || calcularHoje() === hoje) return;
  if (dia === hoje) dia = calcularHoje();
  hoje = calcularHoje();
  if (estado) { agenda = A.montarAgenda(estado, hoje); desenhar(); }
});

try {
  estado = await carregou;
  if (estado) agenda = A.montarAgenda(estado, hoje);
  desenhar();
} catch {
  tela.innerHTML = `<h1>Minha rotina</h1><p class="alerta">Não consegui abrir os dados deste aparelho. Feche e abra o app de novo.</p>`;
}

// Uso sem internet. No computador fica desligado, para as mudanças aparecerem na hora (?sw=1 liga).
if ("serviceWorker" in navigator && (!local || new URLSearchParams(location.search).has("sw"))) {
  const botao = document.querySelector("#atualizar");
  let pediu = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (pediu) location.reload(); });
  navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((reg) => {
    const avisar = () => { if (reg.waiting && navigator.serviceWorker.controller) botao.hidden = false; };
    avisar();
    reg.addEventListener("updatefound", () => reg.installing?.addEventListener("statechange", avisar));
    botao.addEventListener("click", () => { pediu = true; reg.waiting?.postMessage("atualizar"); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {}); // sem ele o app funciona, só não abre sem internet
}
