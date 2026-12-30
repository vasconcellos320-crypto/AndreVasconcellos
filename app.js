// Telas do app. As contas ficam em agenda.js e motor.js; os dados, em banco.js.
import { hojeLocal } from "./motor.js";
import * as A from "./agenda.js";
import * as banco from "./banco.js";
import { criarFinancas } from "./telas-financas.js";
import { virarMes, saudeFinanceira, entradasQueFaltam } from "./financas.js";
import { montarGladiador } from "./gladiador.js";
import { FRASES } from "./frases.js";
import { emReais } from "./motor-financas.js";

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
let area = "rotina"; // a rotina (Estudos, Treinos e Casa) e as Finanças têm barras diferentes
const GRUPOS = {
  estudos: { nome: "Estudos", vazio: "Nenhum estudo neste dia.", feitos: "feitos" },
  treinos: { nome: "Treinos", vazio: "Nenhum treino neste dia.", feitos: "feitos", novo: "Adicionar treino", tipo: "Treino" },
  casa: { nome: "Tarefas de casa", vazio: "Nenhuma tarefa neste dia.", feitos: "feitas", novo: "Adicionar tarefa", tipo: "Casa" },
};
const doGrupo = (data, grupo) => (agenda.porDia.get(data) ?? []).filter((i) => !i.livre && A.grupoDe(i) === grupo);
let dia = hoje;
let mes = hoje.slice(0, 7);
let agenda = null;
let recemFeito = null; // o que acabou de ser ticado, para animar só ele
const CAIXA = `<span class="caixa" aria-hidden="true"><svg viewBox="0 0 24 24"><path pathLength="1" d="M5 12.5l5 5L19.5 7"/></svg></span>`;
let aoEnviar = null; // o que fazer quando o formulário da janela for salvo

// ---------- Ajudas ----------
function calcularHoje() {
  const teste = new URLSearchParams(location.search).get("hoje");
  return location.hostname === "localhost" && /^\d{4}-\d{2}-\d{2}$/.test(teste ?? "") ? teste : hojeLocal();
}
const h = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const dataBR = (iso) => iso.split("-").reverse().join("/");
const num = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
const classe = (area) => "a-" + area.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]+/g, "-");
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const tempo = (horas) => {
  const min = Math.round(horas * 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, "0") : ""}`;
};
const porExtenso = (iso) => `${SEMANA[A.diaSemana(iso)]}, ${Number(iso.slice(8))} de ${MESES[iso.slice(5, 7) - 1]}`;
const mudarMes = (m, n) => new Date(Date.UTC(+m.slice(0, 4), m.slice(5) - 1 + n, 1)).toISOString().slice(0, 7);
const opcoes = (lista, atual) => lista.map(([v, t]) => `<option value="${h(v)}"${v === atual ? " selected" : ""}>${h(t)}</option>`).join("");

let relogio;
function recado(texto) {
  const r = document.querySelector("#recado");
  r.textContent = texto;
  clearTimeout(relogio);
  relogio = setTimeout(() => { r.textContent = ""; }, 4000);
}

function mudou() {
  if (estado.financas) virarMes(estado.financas, hoje.slice(0, 7));
  agenda = A.montarAgenda(estado, hoje);
  desenhar();
  banco.gravar(estado).catch(() => recado("Não consegui salvar neste aparelho. Faça um backup agora."));
}

// ---------- Telas ----------
function desenhar() {
  const capa = aba === "entrada" || (estado && aba === "inicio");
  document.body.classList.toggle("capa", capa);
  abas.hidden = !estado || capa;
  tela.className = capa ? aba : "";
  document.body.dataset.area = capa ? "" : area;
  if (aba === "entrada") { tela.innerHTML = telaEntrada(); return; }
  if (!estado) { tela.innerHTML = instalado || semInstalar ? telaImportar() : telaInstalar(); return; }
  for (const b of abas.children) {
    b.toggleAttribute("aria-current", b.dataset.aba === (aba === "cursos" ? "estudos" : aba));
    b.hidden = !!b.dataset.area && b.dataset.area !== area;
    if (b.dataset.aba === "outra" && estado.financas) b.querySelector("span").textContent = estado.financas.pessoas.outra;
  }
  tela.innerHTML = { inicio: telaInicio, estudos: telaDia, treinos: telaDia, casa: telaDia, quadro: telaQuadro, cursos: telaCursos, ...financas.telas, ajustes: telaAjustes }[aba]();
  const g = tela.querySelector(".gladiador");
  if (g) montarGladiador(g, g.dataset.nivel === "" ? null : g.dataset.nivel / 100, ["medio", "baixo"].find((c) => g.parentElement.classList.contains(c)) ?? "alto");
  if (recemFeito) {
    tela.querySelector(`[data-id="${CSS.escape(recemFeito)}"]`)?.closest("li")?.classList.add("agora");
    if (GRUPOS[aba]) tela.querySelector(".anel.completo")?.classList.add("festa");
    recemFeito = null;
  }
}

// ---------- Movimento ----------
const calmo = matchMedia("(prefers-reduced-motion: reduce)");
// Troca de tela deslizando para o lado certo. Sem suporte, ou com movimento reduzido, troca direto.
function trocar(direcao, fazer) {
  if (calmo.matches || !document.startViewTransition) { fazer(); contarValores(); return; }
  document.documentElement.dataset.direcao = direcao;
  const v = document.startViewTransition(fazer);
  v.updateCallbackDone.then(contarValores, () => {});
  v.ready.catch(() => {});
  v.finished.catch(() => {});
}
// O número principal da tela sobe até o valor.
function contarValores() {
  if (calmo.matches) return;
  for (const el of tela.querySelectorAll(".valor[data-valor]")) {
    const fim = Number(el.dataset.valor), final = el.textContent, t0 = performance.now();
    const passo = (t) => {
      const p = Math.min(1, (t - t0) / 600);
      if (!el.isConnected) return;
      el.textContent = p < 1 ? emReais(fim * (1 - (1 - p) ** 3)) : final;
      if (p < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }
}
let entrando = false;
async function entrar() {
  if (entrando) return;
  entrando = true;
  if (!calmo.matches) {
    tela.classList.add("abrindo");
    await Promise.allSettled(tela.getAnimations({ subtree: true }).map((a) => a.finished));
  }
  aba = "inicio";
  desenhar();
  entrando = false;
}

const telaEntrada = () => `
  <div class="logo" role="img" aria-label="AV, Andre Vasconcellos">${["soldado", "letra-a", "letra-v", "nome-logo"].map((c) => `<img class="${c}" src="./imagens/logo.webp" alt="">`).join("")}</div>
  <p class="frase">${h(A.fraseDoDia(FRASES, hoje))}</p>
  <button class="entrar" data-acao="entrar">Entrar</button>`;

// Imagens com movimento, todas da Grécia antiga: pergaminhos, Hércules, templo; e a nota que corre por dentro de MONEY.
const palavra = (p, y) => `<svg viewBox="0 0 320 180" aria-hidden="true"><text x="160" y="${y}">${p}</text></svg>`;
const chama = (x) => `<g class="tocha"><path class="fogo-vivo" d="M${x} 132c-9-6-7-14-1-21 1 5 4 5 4 9 3-2 3-5 2-8 6 7 6 15-5 20z"/><path class="traco" d="M${x - 9} 134h18l-4 8h-10zM${x} 142v20"/></g>`;
const CENAS = {
  estudos: palavra("FOCUS", 40) + '<img class="rolo" src="./imagens/pergaminho.webp" alt=""><i class="vela"></i><i class="fumo"></i>',
  treinos: '<i class="brasa"></i>' + palavra("DISCIPLINE", 78) + '<img class="hercules" src="./imagens/hercules.webp" alt="">',
  casa: `<svg viewBox="0 0 320 180" aria-hidden="true"><text x="160" y="38">HOME</text><ellipse class="brilho" cx="160" cy="128" rx="88" ry="38"/>
    <path class="traco" d="M98 76l62-24 62 24v9H98zM114 76l46-17 46 17zM102 90h116M102 154h116M94 158h132v8H94z"/>
    ${[112, 140, 168, 196].map((x) => `<path class="traco" d="M${x - 3} 95h18v4l-3 3v42l3 3v4h-18v-4l3-3v-42l-3-3z"/><path class="friso" d="M${x + 3.500} 103v40M${x + 8.500} 103v40"/>`).join("")}${chama(70)}${chama(250)}</svg>`,
  financas: '<img src="./imagens/financas.webp" alt=""><i class="nota"></i>',
};
const foto = (nome) => `<i class="foto cena ${nome}">${CENAS[nome]}<i class="luz-passa"></i></i>`;
const porta = (destino, imagem, nome, nota) => `<button class="porta" data-acao="aba" data-aba="${destino}">
  ${foto(imagem)}<span>${nome}<small>${nota}</small></span></button>`;
// Painel de nível: o gladiador (gladiador.js) acende de baixo para cima conforme você cumpre a rotina e as finanças.
function painelNivel() {
  const c = A.cumprimento(agenda.itens, hoje), d = estado.financas ? saudeFinanceira(estado.financas, hoje) : { contas: null, gastos: null };
  const barras = [["Estudos", c.estudos], ["Treinos", c.treinos], ["Casa", c.casa], ["Contas em dia", d.contas], ["Gastos no limite", d.gastos]];
  const nivel = A.nivelGeral([c.estudos, c.treinos, c.casa], [d.contas, d.gastos]);
  const pior = barras.filter(([, v]) => v != null && v < 1).sort((a, b) => a[1] - b[1])[0];
  const frase = nivel === null ? "Marque sua primeira tarefa para começar." : nivel >= 85 ? "Campeão da arena." : nivel >= 60 ? "Gladiador em treino." : "Recruta. Hora de reagir.";
  return `<section class="nivel ${nivel === null ? "sem" : nivel >= 85 ? "alto" : nivel >= 60 ? "medio" : "baixo"}"><h1>Seu nível</h1>
    <ul>${barras.map(([n, v]) => `<li><span>${n}</span><b>${v == null ? "sem dados" : `${Math.round(v * 100)}%`}</b><progress max="1" value="${v ?? 0}" aria-label="${n}"></progress></li>`).join("")}</ul>
    <div class="gladiador" data-nivel="${nivel ?? ""}" aria-hidden="true"></div>
    <div class="total"><span>Nível geral</span><strong>${nivel ?? "--"}</strong><small>${frase}${pior && nivel !== null ? ` Mais atrasado: ${pior[0].toLowerCase()}.` : ""}</small></div></section>`;
}
function notaDoGrupo(grupo) {
  const l = doGrupo(hoje, grupo);
  return l.length ? `${l.filter((i) => i.feito).length} de ${l.length} ${GRUPOS[grupo].feitos} hoje` : "Nada para hoje";
}
function notaFinancas() {
  const contas = estado.financas?.contas.filter((c) => c.status === "A pagar").length;
  return contas == null ? "Envie seu arquivo para começar" : contas ? `${contas} ${contas === 1 ? "conta" : "contas"} para pagar` : "Tudo pago";
}
const telaInicio = () => painelNivel() + financas.aviso() + avisoBackup() + `<div class="portas">` + porta("estudos", "estudos", "Estudos", notaDoGrupo("estudos")) + porta("treinos", "treinos", "Treinos", notaDoGrupo("treinos"))
  + porta("casa", "casa", "Tarefas de casa", notaDoGrupo("casa")) + porta("resumo", "financas", "Finanças", notaFinancas()) + `</div>`
  + `<button class="enviar" data-acao="importar">Enviar arquivo</button><div class="rodape"><button class="leve" data-acao="aba" data-aba="ajustes">Ajustes e backup</button><button class="leve" data-acao="aba" data-aba="entrada">Sair</button></div>`;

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
  <p>Para começar, escolha o arquivo <strong>meus-dados.json</strong> ou um backup seu. Ele fica só neste aparelho.</p>
  <div class="botoes"><button class="forte" data-acao="importar">Enviar arquivo</button></div>`;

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
  const [inicio, fim] = (i.horario ?? "").split(" às ");
  const partes = [i.tipo === "habito" || i.area === GRUPOS[aba]?.tipo ? "" : `<b>${h(i.area)}</b>`, h(i.detalhe), i.desde ? `<span class="alerta">desde ${dataBR(i.desde)}</span>` : ""];
  return `<li class="item ${classe(i.area)}${i.feito ? " feito" : ""}">
    <button class="tique" data-acao="ticar" data-id="${h(i.id)}" aria-pressed="${i.feito}"${futuro ? " disabled" : ""}>
      <span class="hora">${h(inicio)}${fim ? `<small>até ${h(fim)}</small>` : ""}</span>
      <span class="corpo"><span class="nome">${h(i.titulo)}</span><span class="sub">${partes.filter(Boolean).join(", ")}</span></span>${CAIXA}
    </button>
    ${i.tarefaId ? `<button class="lapis" data-acao="tarefa" data-id="${h(i.tarefaId)}" aria-label="Editar ${h(i.titulo)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19zM14 6.500l3.500 3.500"/></svg></button>` : ""}
  </li>`;
}

// Anel de progresso (parte de 0 a 1) dentro de uma coroa de louros: as folhas acendem conforme o dia avança.
const FOLHAS = Array.from({ length: 20 }, (_, n) => { const lado = n % 2 ? 1 : -1, g = 14 + Math.floor(n / 2) * 15.500; return `rotate(${-lado * g} 50 50) translate(50 104) rotate(${lado * -62})`; });
const anel = (parte) => `<svg class="anel${parte === 1 ? " completo" : ""}" viewBox="-20 -20 140 140" role="img" aria-label="${Math.round(parte * 100)}% feito">
  ${FOLHAS.map((f, n) => `<path class="folha${n < Math.round(parte * 20) ? " acesa" : ""}" transform="${f}" d="M0 0C3-8 12-10 21-4 14 5 5 6 0 0z"/>`).join("")}
  <circle cx="50" cy="50" r="42"/><circle class="cheio" cx="50" cy="50" r="42" transform="rotate(-90 50 50)" pathLength="100" stroke-dasharray="${parte * 100} 100"${parte ? "" : ' visibility="hidden"'}/><text x="50" y="58">${Math.round(parte * 100)}%</text></svg>`;
function barrasDaSemana(porDia) {
  const seg = A.segundaDe(hoje);
  return `<svg class="colunas" viewBox="0 0 280 104" role="img" aria-label="Quanto você cumpriu em cada dia da semana">${Array.from({ length: 7 }, (_, n) => {
    const d = A.somarDias(seg, n), f = A.feitoNoDia(porDia, d), alt = (f ?? 0) * 76, x = n * 40 + 9;
    return `<rect class="trilho" x="${x}" y="6" width="22" height="76" rx="7"/>${alt ? `<rect class="cheia" x="${x}" y="${82 - alt}" width="22" height="${alt}" rx="7"/>` : ""}<text x="${x + 11}" y="99"${d === hoje ? ' class="agora-dia"' : ""}>${A.diaSemana(d)}</text>`;
  }).join("")}</svg>`;
}
// Mapa de 14 semanas, uma coluna por semana, começando na primeira semana do plano.
function constancia(porDia) {
  const primeiro = [...porDia.keys()].sort()[0] ?? hoje;
  const limite = A.somarDias(A.segundaDe(hoje), -13 * 7), inicio = A.segundaDe(primeiro > limite ? primeiro : limite);
  let q = "", cumpridos = 0, contam = 0;
  for (let n = 0; n < 98; n++) {
    const d = A.somarDias(inicio, n), f = A.feitoNoDia(porDia, d);
    if (d <= hoje && f !== null) { contam++; if (f === 1) cumpridos++; }
    q += `<rect class="n${d > hoje || f === null ? "x" : f === 0 ? 0 : f < 0.5 ? 1 : f < 1 ? 2 : 3}" x="${Math.floor(n / 7) * 20}" y="${(n % 7) * 20}" width="17" height="17" rx="4"${d === hoje ? ' id="q-hoje"' : ""}/>`;
  }
  return `<svg class="constancia" viewBox="-1 -1 279 139" role="img" aria-label="${cumpridos} de ${contam} dias completos">${q}</svg>`;
}

// A tela do dia de uma das três áreas: Estudos, Treinos ou Tarefas de casa.
function telaDia() {
  const g = GRUPOS[aba], l = doGrupo(dia, aba);
  const itens = agenda.itens.filter((i) => !i.livre && A.grupoDe(i) === aba), porDia = Map.groupBy(itens, (i) => i.data);
  const secao = l.find((i) => i.quando) ?? l.find((i) => i.secao); // nome do treino do dia
  const feitas = l.filter((i) => i.feito).length;
  const s = A.resumoSemana(itens, hoje);
  const seq = A.sequencia(porDia, hoje);
  return `
    <header class="dia-topo">${foto(aba)}
      <span class="numero" aria-hidden="true">${Number(dia.slice(8))}</span>
      <h1>${g.nome}<small><span class="so-leitor">${porExtenso(dia)}</span><span aria-hidden="true">${SEMANA[A.diaSemana(dia)]}, ${MESES[dia.slice(5, 7) - 1]}</span></small></h1>
      <button class="seta" data-acao="dia" data-n="-1" aria-label="Dia anterior">‹</button>
      <button class="seta" data-acao="dia" data-n="1" aria-label="Próximo dia">›</button>
    </header>
    <section class="painel progresso">${anel(l.length ? feitas / l.length : 0)}
      <div><strong>${l.length && feitas === l.length ? "Dia completo." : `${feitas} de ${l.length} ${g.feitos}`}</strong>
      <span class="chama"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c1 4 5 5.500 5 10.500a5 5 0 01-10 0c0-2 1-3.500 2-4.500.3 1.500 1 2 1.500 2C10 8 10.500 5.500 12 3z"/></svg>${seq === 1 ? "1 dia completo seguido" : `${seq} dias completos seguidos`}</span></div></section>
    ${dia !== hoje ? `<div class="botoes"><button data-acao="ir-hoje">Voltar para hoje</button></div>` : (aba === "estudos" ? avisosHTML() : "")}
    ${dia > hoje ? `<p class="fraco">Este dia ainda não chegou. Você poderá ticar quando for a data.</p>` : ""}
    ${l.length ? `<section class="painel lista">${secao ? `<h2>${h(secao.secao)}${secao.quando ? `<small>${h(secao.quando)}</small>` : ""}</h2>` : ""}<ul class="lista${l.some((i) => i.horario) ? "" : " sem-hora"}${aba === "treinos" ? " esquerda" : ""}">${l.map(itemHTML).join("")}</ul></section>` : aba !== "estudos" && !itens.length ? `<section class="painel"><h2>Sua lista ainda não está aqui</h2><p class="fraco">Escolha o arquivo <strong>meus-dados.json</strong>. As tarefas entram na hora e o resto continua igual.</p><div class="botoes"><button class="forte" data-acao="importar">Enviar minha lista</button></div></section>` : `<p class="fraco">${g.vazio}</p>`}
    <div class="botoes">${g.novo ? `<button class="forte" data-acao="tarefa">${g.novo}</button>` : `<button class="forte" data-acao="aba" data-aba="cursos">Meus cursos</button>`}</div>
    ${dia === hoje && s.total ? `<section class="painel"><h2>Esta semana</h2><p class="fraco">${s.feitas} de ${s.total} ${g.feitos}.${s.fraca && aba === "estudos" ? ` O que mais ficou para trás: <strong>${h(s.fraca.area)}</strong> (${s.fraca.feitas} de ${s.fraca.total}).` : ""}</p>${barrasDaSemana(porDia)}</section>` : ""}
    ${dia === hoje && itens.length ? `<section class="painel"><h2>Constância</h2>${constancia(porDia)}<p class="fraco">Cada quadrado é um dia. Quanto mais forte a cor, mais você cumpriu.</p></section>` : ""}`;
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
    // várias tarefas da mesma área viram uma linha só
    const juntas = [["treinos", "Treino"], ["casa", "Casa"]].map(([g, nome]) => ({ nome, l: doGrupo(d, g).filter((i) => i.tipo === "tarefa") })).filter((x) => x.l.length > 1);
    const feitas = contam.filter((i) => i.feito).length;
    celulas += `<button class="dia${d === hoje ? " hoje" : ""}" data-acao="abrir-dia" data-dia="${d}">
      <span class="num">${Number(d.slice(8))}${d <= hoje && contam.length ? `<small>${feitas} de ${contam.length}</small>` : ""}</span>
      ${l.filter((i) => i.tipo !== "habito" && !juntas.some((x) => x.l.includes(i))).map((i) => `<span class="bloco ${classe(i.area)}"><b>${i.feito ? "✓ " : ""}${h(i.horario === "Almoço" ? `Almoço, ${tempo(i.horas)}` : i.horario || (i.tipo === "estudo" ? tempo(i.horas) : i.area))}</b><span>${h(i.titulo.replace(/^OBMEP [^,]+, |^OBMEP /, ""))}</span></span>`).join("")}${juntas.map((x) => `<span class="bloco ${classe(x.nome)}"><b>${x.nome}</b><span>${x.l.find((i) => i.secao) ? `${h(x.l.find((i) => i.secao).secao)}, ` : ""}${x.l.filter((i) => i.feito).length} de ${x.l.length}</span></span>`).join("")}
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
  return `<button class="leve voltar" data-acao="aba" data-aba="estudos">‹ Estudos</button><h1>Cursos</h1>
    <div class="botoes"><button class="forte" data-acao="curso">Novo curso</button></div>
    ${avisosHTML()}
    ${grupo("Próximos cursos", (x) => !x.pronto && !x.c.naRotina)}
    ${grupo("Cursos novos na rotina", (x) => !x.pronto && x.c.naRotina)}
    <h2>Em andamento no plano</h2>${plano}
    ${grupo("Concluídos", (x) => x.pronto)}`;
}

function telaAjustes() {
  const f = estado.plano.ajustes.faculdadeInicio;
  return `<h1>Ajustes</h1>
    <h2>Faculdade</h2>
    <p>${f ? `Começa em ${dataBR(f)}.` : "Fora do plano."}</p>
    <div class="botoes"><button data-acao="faculdade">Mudar</button></div>
    <h2>Backup</h2>
    <p>Suas marcações e finanças ficam só neste aparelho. Faça um backup por semana.</p>
    <p class="fraco">Último backup: ${estado.ultimoBackup ? dataBR(estado.ultimoBackup) : "nenhum"}</p>
    <div class="botoes"><button class="forte" data-acao="backup">Fazer backup</button><button data-acao="importar">Enviar arquivo</button></div>
    <p class="fraco">Versão 1.0</p>`;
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

const caixasDeDias = (marcados) => `<div class="dias">${[...A.DIAS.slice(1), "Dom"].map((d) =>
  `<label><input type="checkbox" name="d-${d}" aria-label="${SEMANA[d]}"${marcados.includes(d) ? " checked" : ""}><span>${d}</span></label>`).join("")}</div>`;
function janelaTarefa(id) {
  const t = estado.tarefas.find((x) => x.id === id);
  const repete = [["nao", "Não repete"], ["dia", "Todo dia"], ["uteis", "Segunda a sexta"], ["dias", "Alguns dias da semana"], ["semana", "Toda semana, neste dia"], ["mes", "Todo mês, neste dia"]];
  const fixa = t && t.repete !== "nao"; // mudar a repetição bagunçaria as marcas antigas
  const treino = (t?.grupo ?? GRUPOS[aba]?.tipo) === "Treino";
  abrirJanela(treino ? (t ? "Editar treino" : "Novo treino") : t ? "Editar tarefa" : "Nova tarefa", `
    <label>O que é?<input name="nome" required maxlength="80" value="${h(t?.nome)}" placeholder="${treino ? "Ex.: corrida" : "Ex.: lavar roupa"}"></label>
    ${treino ? `<label>Séries ou tempo (se quiser)<input name="momento" maxlength="40" value="${h(t?.momento)}" placeholder="Ex.: 3x12"></label>` : ""}
    <label>Tipo<select name="grupo">${opcoes(["Casa", "Treino", "Pessoal", "Trabalho"].map((x) => [x, x]), t?.grupo ?? GRUPOS[aba]?.tipo ?? "Casa")}</select></label>
    ${fixa ? `<p class="fraco">${t.repete === "dias" ? t.dias.join(", ") : repete.find((r) => r[0] === t.repete)[1]}, desde ${dataBR(t.inicio)}. Para mudar a repetição, exclua e crie de novo.</p>` : `
    <div class="dupla"><label>Dia<input type="date" name="inicio" required value="${t?.inicio ?? (dia < hoje ? hoje : dia)}"></label>
    <label>Repete?<select name="repete">${opcoes(repete, t?.repete ?? "nao")}</select></label></div>
    <fieldset class="so-dias"><legend>Quais dias?</legend>${caixasDeDias([])}</fieldset>`}
    <label>Horário (se quiser)<input type="time" name="horario" value="${h(t?.horario?.replace("h", ":").padStart(t?.horario ? 5 : 0, "0"))}"></label>`,
  (d) => {
    const nome = d.nome.trim();
    if (!nome) return "Escreva o nome da tarefa.";
    const horario = d.horario ? d.horario.replace(/^0/, "").replace(":", "h") : "";
    const { grupo, inicio, repete } = d, dias = A.DIAS.filter((x) => d[`d-${x}`]);
    if (repete === "dias" && !dias.length) return "Escolha pelo menos um dia.";
    const campos = { nome, grupo, horario, ...(d.momento !== undefined && { momento: d.momento.trim() }), ...(!fixa && { inicio, repete, ...(repete === "dias" && { dias }) }) };
    if (t) Object.assign(t, campos);
    else estado.tarefas.push({ id: novoId(), ...campos });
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
    <fieldset><legend>Dias da semana</legend>${caixasDeDias(v.dias)}</fieldset>
    <div class="dupla"><label>Horas por dia<input name="horasDia" inputmode="decimal" value="${v.horasDia ? num(v.horasDia) : ""}"></label>
      <label>Horário (se quiser)<input type="time" name="horario" value="${h(v.horario ? v.horario.replace("h", ":").padStart(5, "0") : "")}"></label></div>
    <p id="previsao" class="fraco" aria-live="polite"></p>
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
    horario: e.horario.value ? e.horario.value.replace(/^0/, "").replace(":", "h") : "" };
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
  const arquivo = new File([JSON.stringify({ versao: 3, ...dados })], nome, { type: "application/json" });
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
  const texto = await f.text().catch(() => null);
  seletor.value = "";
  if (texto === null) { recado("Não consegui abrir o arquivo. Se ele está no iCloud, baixe em Arquivos e tente de novo."); return; }
  const lido = A.lerArquivo(texto);
  if (!lido) { recado("Este arquivo não é um plano nem um backup válido. Nada mudou."); return; }
  const vazio = { marcacoes: {}, tarefas: [], meusCursos: [], avisosVistos: [], financas: null };
  const aplicar = () => {
    if (lido.tipo === "backup") estado = lido.estado;
    else {
      const { contas, lancamentos, ...atual } = estado ?? {}; // campos da versão antiga
      estado = { ...vazio, ...atual, plano: lido.plano, ...(lido.financas && { financas: lido.financas }) };
      estado.tarefas = A.juntarTarefas(estado.tarefas, lido.tarefas);
    }
    estado.primeiroUso ??= hoje;
    navigator.storage?.persist?.();
    mudou();
    recado("Arquivo importado.");
  };
  if (!estado) { aplicar(); return; }
  if (lido.tipo === "dados") {
    const { novo, juntar } = oQueFalta(lido);
    abrirJanela("Atualizar o app", `<p>${novo ? `Entra no app: <strong>${novo}</strong>. O que você já marcou, mudou ou pagou continua igual.` : "O app já tem tudo o que está neste arquivo."}</p>
      <details><summary>Quero trocar tudo pelo arquivo</summary><p class="alerta">Estudos e finanças voltam a ser os do arquivo. Pagamentos, Pix, gastos e entradas que você lançou no app se perdem.</p>
      <div class="botoes"><button value="trocar">Trocar tudo</button></div></details>`, (_, form, valor) => {
      if (valor === "trocar") { aplicar(); return; }
      if (!novo) return;
      juntar();
      mudou();
      recado("App atualizado.");
    }, { salvar: novo ? "Atualizar" : "Entendi" });
    return;
  }
  confirmar("Importar arquivo", lido.tipo === "plano" ? "O plano de estudos será trocado pelo do arquivo. Suas marcações, tarefas e finanças continuam."
    : `Tudo o que está no app será trocado pelo backup: ${Object.keys(lido.estado.marcacoes).length} marcações, ${lido.estado.tarefas.length} tarefas, ${lido.estado.meusCursos.length} cursos novos e ${lido.estado.financas ? "as finanças" : "nenhuma finança"}.`, "Substituir", aplicar);
});

// O mesmo arquivo serve para atualizar: entra só o que falta. "novo" descreve; "juntar" aplica.
function oQueFalta(lido) {
  const juntas = A.juntarTarefas(estado.tarefas, lido.tarefas), n = juntas.length - estado.tarefas.length;
  const antes = juntas.some((x, i) => i < estado.tarefas.length && x !== estado.tarefas[i]), semFinancas = !estado.financas && lido.financas;
  const entradas = estado.financas && lido.financas ? entradasQueFaltam(estado.financas, lido.financas) : [];
  const correcoes = lido.financas ? A.correcoesQueFaltam(estado.financas, lido.correcoes) : [];
  const treinos = juntas.slice(estado.tarefas.length).filter((x) => x.grupo === "Treino").length, outras = n - treinos;
  const novo = [treinos && (treinos === 1 ? "1 item de treino" : `${treinos} itens de treino`), outras && (outras === 1 ? "1 tarefa" : `${outras} tarefas`), antes && "datas das tarefas", semFinancas && "suas finanças",
    entradas.length && (entradas.length === 1 ? "1 entrada de dinheiro" : `${entradas.length} entradas de dinheiro`), ...correcoes.map((c) => c.texto)].filter(Boolean).join(", ");
  return { novo, juntar() {
    estado.tarefas = juntas;
    if (semFinancas) estado.financas = lido.financas; // já vêm corrigidas
    estado.financas?.entradas.push(...entradas);
    estado.plano = A.corrigirPlano(estado.plano, correcoes);
    if (estado.financas && !semFinancas) A.corrigirFinancas(estado.financas, correcoes);
  } };
}
// No computador, o app busca o meus-dados.json sozinho (servidor.mjs). O que já veio uma vez não volta, para respeitar o que ele excluiu.
async function buscarNoComputador() {
  const resposta = await fetch("./meus-dados.json").catch(() => null);
  const lido = resposta?.ok ? A.lerArquivo(await resposta.text()) : null;
  if (lido?.tipo !== "dados" || !estado) return;
  const ids = [...lido.tarefas, ...(lido.financas?.entradas.filter((e) => e.nova) ?? [])].map((x) => x.id);
  const jaVieram = new Set(estado.jaVieram);
  if (ids.every((id) => jaVieram.has(id)) && !A.correcoesQueFaltam(estado.financas, lido.correcoes).length) return;
  lido.tarefas = lido.tarefas.filter((x) => !jaVieram.has(x.id));
  if (lido.financas) lido.financas.entradas = lido.financas.entradas.filter((e) => !jaVieram.has(e.id));
  const { novo, juntar } = oQueFalta(lido);
  juntar();
  estado.jaVieram = [...new Set([...jaVieram, ...ids])];
  mudou();
  if (novo) recado(`Entrou no app: ${novo}.`);
}

// ---------- Toques ----------
function ticar(id) {
  const m = estado.marcacoes;
  if (m[id]) { delete m[id]; mudou(); return; }
  const i = agenda.itens.find((x) => x.id === id);
  if (!i || i.data > hoje) return;
  m[id] = { status: "Feito", area: i.area, atividade: i.atividade ?? i.titulo, horas: i.horas,
    data: i.data, marcadoEm: new Date().toISOString() };
  recemFeito = id;
  mudou();
}

// Ordem das telas, para saber para que lado deslizar.
const ORDEM = ["entrada", "inicio", "estudos", "cursos", "treinos", "casa", "quadro", "resumo", "financas", "outra", "gastos", "ajustes"];
const DE_FINANCAS = ["resumo", "financas", "outra", "gastos"];
function irPara(nova) {
  if (nova === aba && !GRUPOS[nova]) { scrollTo({ top: 0, behavior: "smooth" }); return; }
  trocar(ORDEM.indexOf(nova) >= ORDEM.indexOf(aba) ? "frente" : "volta", () => {
    if (DE_FINANCAS.includes(nova)) {
      if (!DE_FINANCAS.includes(aba)) mes = mesDasFinancas();
      area = "financas";
    } else if (GRUPOS[nova] || ["quadro", "cursos"].includes(nova)) area = "rotina";
    if (GRUPOS[nova] && (nova === aba || !GRUPOS[aba])) dia = hoje; // entre as três áreas, continua no mesmo dia
    if (nova === "quadro") mes = hoje.slice(0, 7);
    aba = nova;
    desenhar();
    scrollTo(0, 0);
    if (nova === "quadro") mostrarHojeNoQuadro();
  });
}
// Abre no primeiro mês que ainda tem conta para pagar.
function mesDasFinancas() {
  const abertas = estado?.financas?.contas.filter((c) => c.status === "A pagar").map((c) => c.mes).sort() ?? [];
  return abertas[0] ?? hoje.slice(0, 7);
}

const financas = criarFinancas({
  get estado() { return estado; }, get hoje() { return hoje; }, get mes() { return mes; },
  h, dataBR, opcoes, abrirJanela, recado, mudou, desenhar, topoMes, MESES, CAIXA,
  somarDias: A.somarDias, ultimoDiaDoMes: A.ultimoDiaDoMes, marcou: (id) => { recemFeito = id; }, confirmar,
});

const acoes = {
  entrar,
  aba: (d) => irPara(d.aba),
  dia: (d) => trocar(Number(d.n) > 0 ? "frente" : "volta", () => { dia = A.somarDias(dia, Number(d.n)); desenhar(); }),
  "ir-hoje": () => trocar(dia > hoje ? "volta" : "frente", () => { dia = hoje; desenhar(); }),
  "abrir-dia": (d) => trocar("volta", () => { dia = d.dia; aba = Object.keys(GRUPOS).find((g) => doGrupo(dia, g).length) ?? "estudos"; desenhar(); scrollTo(0, 0); }),
  mes: (d) => trocar(Number(d.n) > 0 ? "frente" : "volta", () => { mes = mudarMes(mes, Number(d.n)); desenhar(); }),
  ticar: (d) => ticar(d.id),
  tarefa: (d) => janelaTarefa(d.id),
  curso: (d) => janelaCurso(d.id, { ativar: !!d.ativar }),
  "escolher-proximo": (d) => janelaProximo(d.id),
  "aviso-ok": (d) => { estado.avisosVistos.push(d.id); mudou(); },
  faculdade: janelaFaculdade,
  backup,
  importar: () => seletor.click(),
  "sem-instalar": () => { semInstalar = true; desenhar(); },
  "adiar-backup": () => { estado.backupAdiado = hoje; mudou(); },
  fechar: () => janela.close(),
  excluir: () => { const f = janela.excluir, campos = Object.fromEntries(new FormData(janela.querySelector("form"))); confirmar("Excluir?", "Isso não pode ser desfeito.", "Excluir", () => { f(campos); }); },
  ...financas.acoes,
};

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
  if (estado) mudou();
});

try {
  estado = await carregou;
  if (estado) {
    const { contas, lancamentos, ...atual } = estado; // campos da versão antiga
    estado = { financas: null, ...atual };
    mudou();
    if (local && new URLSearchParams(location.search).get("auto") !== "0") buscarNoComputador();
  } else desenhar();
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
