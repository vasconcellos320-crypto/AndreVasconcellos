// Gladiador em holograma, animado na placa de vídeo do aparelho.
// A imagem tem três partes lado a lado: o desenho, a profundidade (claro = perto) e a máscara da capa.
const VERTICE = `attribute vec2 p; varying vec2 uv; void main() { uv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
const DESENHO = `
precision highp float;
varying vec2 uv;
uniform sampler2D img;
uniform float t, nivel, giro;
uniform vec3 cor;
float parte(vec2 p, float n) { p = clamp(p, vec2(.003), vec2(.997)); return texture2D(img, vec2((p.x + n) / 3., p.y)).r; }
float sorte(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  vec2 p = uv;
  float corpo = smoothstep(.90, .55, uv.y);          // pés e chão ficam firmes
  float fundo = smoothstep(.93, .84, uv.y);
  // giro leve: o que está perto anda mais do que o que está longe
  float prof = parte(uv, 1.) - .43;
  p.x -= prof * giro * .115 * fundo;
  // peso do corpo de um lado para o outro
  p.x -= sin(t * .8) * .012 * corpo * corpo;
  // respiração: o peito abre, os ombros e a cabeça sobem
  float ar = sin(t * 1.7) * .5 + .5;
  vec2 peito = (uv - vec2(.47, .33)) * vec2(1., 1.9);
  p -= (uv - vec2(.47, .36)) * ar * .042 * exp(-dot(peito, peito) * 14.);
  p.y += ar * .0075 * smoothstep(.48, .22, uv.y);
  // capa ao vento: a onda desce e cresce para a ponta
  float capa = parte(uv, 2.);
  float ponta = smoothstep(.34, .85, uv.y);
  float onda = sin(uv.y * 17. - t * 2.7 + uv.x * 7.) + .5 * sin(uv.y * 31. - t * 4.1);
  p.x -= capa * ponta * onda * .023;
  p.y -= capa * ponta * cos(uv.x * 15. - t * 2.3) * .010;
  // penacho
  float penacho = smoothstep(.20, .09, uv.y) * smoothstep(.34, .44, uv.x) * smoothstep(.70, .60, uv.x);
  p.x -= penacho * sin(t * 2.4 - uv.x * 16. - uv.y * 24.) * .0095;

  float luz = parte(p, 0.);
  float halo = (parte(p + vec2(.012, 0.), 0.) + parte(p - vec2(.012, 0.), 0.) + parte(p + vec2(0., .007), 0.) + parte(p - vec2(0., .007), 0.)) * .25;
  // o nível acende o corpo de baixo para cima; a linha de energia marca até onde chegou
  float altura = mix(.90, .07, nivel);
  float aceso = smoothstep(altura - .012, altura + .012, uv.y);
  float forca = mix(.50, 1.18, aceso);
  float linha = exp(-pow((uv.y - altura) * 95., 2.)) * step(.005, nivel) * step(nivel, .995);
  float brilho = luz * forca + halo * .30 * forca + linha * (luz + halo) * 1.7;
  // varredura que sobe pelo corpo
  float v = 1.12 - fract(t * .19) * 1.35;
  float faixa = exp(-pow((uv.y - v) * 17., 2.));
  brilho += luz * faixa * .85 + halo * faixa * .25;
  // anéis do chão: a luz corre em volta
  vec2 c = (uv - vec2(.492, .925)) * vec2(1., 1. / .155 * .48);
  float ang = atan(c.y, c.x), raio = length(c);
  float chao = smoothstep(.865, .90, uv.y);
  brilho *= mix(1., .62 + .95 * pow(.5 + .5 * sin(ang * 2. - t * 1.5), 3.), chao);
  float pulso = fract(t * .38) * .52;
  brilho += chao * exp(-pow((raio - pulso) * 34., 2.)) * (1. - pulso / .52) * .5;
  // faíscas subindo
  for (int i = 0; i < 16; i++) {
    float n = float(i), vida = fract(t * (.05 + .05 * sorte(n)) + sorte(n + 9.));
    vec2 q = vec2(.06 + .88 * sorte(n + 3.) + sin(t * .7 + n) * .012, .93 - vida * .85);
    vec2 dif = (uv - q) * vec2(.51, 1.);
    brilho += exp(-dot(dif, dif) * 90000.) * sin(vida * 3.1416) * .9;
  }
  // linhas finas do holograma e um tremor quase invisível
  brilho *= .93 + .07 * sin(uv.y * 640. + t * 5.);
  brilho *= .975 + .025 * sin(t * 13.) * sin(t * 7.3);
  brilho *= smoothstep(1., .965, uv.y) * smoothstep(0., .02, uv.x) * smoothstep(1., .98, uv.x);
  vec3 tom = mix(cor, vec3(1.), clamp(brilho - .72, 0., .7));
  float a = clamp(brilho, 0., 1.);
  gl_FragColor = vec4(tom * a, a);
}`;

const calmo = matchMedia("(prefers-reduced-motion: reduce)");
const imagem = new Image();
imagem.src = "./imagens/gladiador.webp";
const pronta = imagem.decode();
const CORES = { alto: [.13, .92, .94], medio: [1, .68, .13], baixo: [1, .27, .30] };
let peca = null; // uma tela só, reaproveitada, para não acumular memória de vídeo
let rodada = 0;

function criar() {
  const tela = document.createElement("canvas");
  tela.width = 480;
  tela.height = 944;
  const gl = tela.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const programa = gl.createProgram();
  for (const [tipo, texto] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, DESENHO]]) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, texto);
    gl.compileShader(s);
    gl.attachShader(programa, s);
  }
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) { console.error("gladiador:", gl.getProgramInfoLog(programa)); return null; }
  gl.useProgram(programa);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(programa, "p"));
  gl.vertexAttribPointer(gl.getAttribLocation(programa, "p"), 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, imagem);
  const u = Object.fromEntries(["t", "nivel", "giro", "cor"].map((n) => [n, gl.getUniformLocation(programa, n)]));
  tela.addEventListener("webglcontextlost", () => { peca = null; });
  return { tela, gl, u };
}

// Aparelho sem placa de vídeo disponível: o mesmo desenho, parado.
function parado(cor) {
  const tela = document.createElement("canvas");
  tela.width = 480;
  tela.height = 944;
  const c = tela.getContext("2d");
  c.drawImage(imagem, 0, 0, 480, 944, 0, 0, 480, 944);
  c.globalCompositeOperation = "multiply";
  c.fillStyle = `rgb(${cor.map((v) => Math.round(v * 255)).join()})`;
  c.fillRect(0, 0, 480, 944);
  tela.className = "parado";
  return tela;
}

// nivel: 0 a 1, ou null quando ainda não há dados (aparece inteiro aceso).
export async function montarGladiador(lugar, nivel, tom) {
  const minha = ++rodada;
  try { await pronta; } catch { return; }
  if (minha !== rodada || !lugar.isConnected) return;
  const cor = CORES[tom] ?? CORES.alto;
  peca ??= criar();
  if (!peca) { lugar.replaceChildren(parado(cor)); return; }
  const { tela, gl, u } = peca;
  lugar.replaceChildren(tela);
  gl.uniform3fv(u.cor, cor);
  const alvo = nivel ?? 1;
  let dedo = 0, giro = 0, antes = 0;
  const inicio = performance.now();
  lugar.onpointermove = (e) => { const r = lugar.getBoundingClientRect(); dedo = ((e.clientX - r.left) / r.width - .5) * 1.6; };
  lugar.onpointerleave = lugar.onpointerup = () => { dedo = 0; };
  const quadro = (agora) => {
    if (minha !== rodada || !tela.isConnected || peca?.tela !== tela) return;
    if (!calmo.matches) requestAnimationFrame(quadro);
    if (agora - antes < 30 && antes) return; // cerca de 30 quadros por segundo, para poupar bateria
    antes = agora;
    const s = calmo.matches ? 2 : (agora - inicio) / 1000;
    const sobe = calmo.matches ? 1 : 1 - (1 - Math.min(1, s / 1.6)) ** 3;
    giro += (Math.sin(s * .55) * .8 + dedo - giro) * (calmo.matches ? 0 : .12);
    gl.uniform1f(u.t, s);
    gl.uniform1f(u.giro, giro);
    gl.uniform1f(u.nivel, alvo * sobe);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  requestAnimationFrame(quadro);
}
