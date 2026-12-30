// 白模的夜晚：港片的夜（Chris 2026-12-29 選的 C；樓身的小店招牌 12-30 拿走了，只留地名大招牌）。
// 天和海全黑；沒去過的地方是黑石，樓是月光下的深藍石頭、一格格整齊的窗，零星幾盞暖黃小燈（2026-12-30 選的「燈適中」和樓身「微亮」：有人住，不是廢城；樓不可以全黑，會像蝙蝠）；去過的地方，樓由腳下染上不同的顏色，海面拉出長長的倒影。海會動、船走真的航線（fleet.ts）、山有一點月光：2026-12-30 選的「A 風平浪靜」。
// 石紋、粗糙度都是為了不像塑膠：均勻的面一打彩色光就廉價。形狀、影子、天光遮擋跟白天（paper.ts）共用。
import { RISE, COMMON } from './shaders'
import { shared } from './paper'

export type Hue = readonly [number, number, number]
export const RED: Hue = [1, 0.018, 0.022], AMBER: Hue = [1, 0.28, 0.008], JADE: Hue = [0.01, 0.85, 0.24], BLUE: Hue = [0.02, 0.36, 1.25], PINK: Hue = [1, 0.03, 0.36]
export const HUES = [RED, AMBER, PINK, BLUE, JADE] as const
/** 每座樓抽一個數，落在哪一段就是哪種顏色；最後一段是暖白 */
const NEON = /* glsl */ `
const vec3 WARM = vec3(1., .66, .34);
vec3 neonOf(float r) { return r < .28 ? vec3(1., .012, .020) : r < .42 ? vec3(1., .24, .006) : r < .56 ? vec3(1., .02, .32) : r < .70 ? vec3(.012, .30, 1.25) : r < .80 ? vec3(.008, .80, .22) : WARM; }`

const STONE = shared(4) + NEON + /* glsl */ `
uniform sampler2D uStone, uGlowA, uGlowB, uHue; uniform float uLamp;
uniform vec4 uSignP[8]; uniform vec3 uSignC[8]; uniform int uSignN;
vec3 fogged(vec3 c, vec3 p) {
  float along = dot(p.xz - uFocus.xz, uLook) / uReach, side = length(p.xz - uFocus.xz) / uReach;
  return mix(clamp(c, 0., 24.), uFog, clamp(smoothstep(1.1, 4.6, along) * .92 + smoothstep(3., 7., side) * .4, 0., 1.));
}
/** x = 去過、y = 有多新；正在漫開的那一塊，漫到哪裏才算到哪裏 */
vec2 lampAt(vec2 xz) {
  vec4 t = texture(uTint, muv(xz)); float w = clamp(fwidth(t.r) * .9, .06, .45), wn = clamp(fwidth(t.a) * .9, .06, .45);
  float full = smoothstep(.5 - wn, .5 + wn, t.a), some = smoothstep(.5 - w, .5 + w, t.r); vec2 k = vec2(max(some, full), max(full, some * clamp(t.g / max(t.r, .01), 0., 1.)));
  if (uWave.w > .5) k *= mix(1., smoothstep(uWave.z, uWave.z - 1.2, distance(xz, uWave.xy)), smoothstep(.3, .7, t.b / max(t.r, .02)));
  return k;
}
/** 石：r = 主脈、g = 雲、b = 幼脈、a = 磨得多滑 */
vec4 stone(vec3 p, vec3 n) {
  vec3 a = abs(n); vec2 u = a.y > .6 ? p.xz : (a.x > a.z ? p.zy : p.xy) * vec2(1., .8) + vec2(p.y * .35, 0.);
  vec4 big = texture(uStone, u / 58.), sm = texture(uStone, u * mat2(.8, .6, -.6, .8) / 15.);
  return vec4(max(big.r, sm.r * .62), big.g * .6 + sm.g * .4, max(big.b * .8, sm.b * .7), sm.a);
}
vec3 marble(vec4 t) {
  vec3 c = mix(vec3(.845, .835, .815), vec3(.945, .935, .915), t.g);
  c = mix(c, vec3(.27, .285, .32), t.r * .80); return mix(c, vec3(.47, .465, .46), t.b * .42);
}
/** 表面的細微起伏：斜光之下才看得出是石 */
vec3 rough(vec3 n, vec3 p, float k, float lod) {
  vec3 a = abs(n); vec2 u = (a.y > .6 ? p.xz : a.x > a.z ? p.zy : p.xy) / 5.2; const float e = .004;
  float h = textureLod(uStone, u, lod).a; vec2 g = vec2(textureLod(uStone, u + vec2(e, 0.), lod).a - h, textureLod(uStone, u + vec2(0., e), lod).a - h) * k;
  return normalize(n + (a.y > .6 ? vec3(g.x, 0., g.y) : a.x > a.z ? vec3(0., g.y, g.x) : vec3(g.x, g.y, 0.)));
}
/** 地名大招牌照在四周的光 */
vec3 signs(vec3 p, vec3 n) {
  vec3 c = vec3(0.);
  for (int i = 0; i < uSignN; i++) { vec3 l = uSignP[i].xyz - p; l.y -= clamp(l.y, -uSignP[i].w, uSignP[i].w) * .8; float d2 = dot(l, l); if (d2 > 900.) continue; c += uSignC[i] * (max(dot(n, l / sqrt(d2)), 0.) * .85 + .15) / pow(1. + d2 * .085, 1.7) * smoothstep(900., 500., d2); }
  return c;
}
/** 光打在石上：很淡的月光、四周的暗光、霓虹灑出來的顏色；最後是打磨過的反光。bump = 表面有多不平：沒有燈照着看不出來，就不算 */
float gSoft = 0.; vec3 gMoon = vec3(0.);
vec3 lit(vec4 t, vec3 a, vec3 p, vec3 n, float ao, vec3 neon, float bump) {
  float r = length(p.xz - uFocus.xz) / uReach, pool = mix(.26, 1., exp(-r * r * .5));
  float w = dot(n, uSun), s = w > -.2 ? mix(shadow(p, n), 1., gSoft) : 0.;
  vec3 d = max((vec3(w) + vec3(.21, .185, .17)) / vec3(1.21, 1.185, 1.17), 0.) * mix(s, 1., .05);
  vec3 sky = mix(uBounce * 1.9, uSky, n.y * .5 + .5) * ao * mix(ao, 1., .3);
  vec3 g = textureLod(uGlowA, muv(p.xz + n.xz * 1.6), 0.).rgb * exp(-max(p.y - 3., 0.) * .16) * (n.y > .6 ? .75 : 1.), g2 = textureLod(uGlowB, muv(p.xz + n.xz * 3.), 0.).rgb;
  vec3 px = fwidth(p); float lod = log2(max(max(px.x, max(px.y, px.z)) * 197., 1.));
  vec3 spill = neon + g * mix(.55, 1., ao) * .60 + g2 * .07; bool near = dot(spill, vec3(1.)) > .012;
  for (int i = 0; i < uSignN; i++) if (dot(uSignP[i].xyz - p, uSignP[i].xyz - p) < 260.) near = true;
  if (near) n = rough(n, p, bump, lod);
  neon = (spill + signs(p, n)) * uLamp;
  vec3 c = a * (uSunCol * d * pool + gMoon * (max(w, 0.) * s + .20 * ao) + sky * mix(.6, 1., pool) + neon);
  float f = .04 + .96 * pow(1. - max(dot(n, normalize(uEye - p)), 0.), 5.);
  return c + neon * .35 * f * mix(1.1, .5, t.a) * ao;
}
/** 藏在石階邊下面的一條燈管：離牆 o、離這一點 s，照到牆上有多亮 */
float wash(float s, float o) { return o / (o * o + s * s) * .16 + exp(-s / 1.5) * .20; }`

/** 暖黃小燈的顏色；多少個窗亮着、窗有多亮、路燈有多亮 */
const HOME = `const vec3 HOME = vec3(1., .50, .17); const float SHARE = .13, WINDOW = 2.5, STREET = 1.9;`
/** 沒去過的樓：月光照得見的石樓，牆上一格格整齊的窗，有些亮着。每盞大約四分鐘重抽一次，慢慢亮起或熄滅，同一刻只有一兩盞在變。
    u = 牆上的位置（橫的中間為 0、直的由腳數起）、size = 牆的闊高、cell = 一個窗佔多大、id = 每面牆一個數、much = 這座樓有多少人在家、px = 畫面一點在牆上有多大
    回傳 x = 窗裏的燈、y = 這一點有多少是窗玻璃、z = 燈映在窗邊牆上的光 */
const HOMES = HOME + /* glsl */ `
uniform float uFar;   // 拉到很遠時由 0 去到 1（engine-model.ts）
const float WALL = .65, GLASS = .5, NEARBY = .45, STREETS = .019;   // 牆有多亮、沒亮燈的窗有多深、燈映在牆上多少、腳下的街燈：Chris 2026-12-30 選的「A 微亮」
vec3 homes(vec2 u, vec2 size, vec2 cell, float id, float much, vec2 px) {
  vec2 n = max(floor(size / cell), 1.); cell = size / n; vec2 g = vec2(u.x + size.x * .5, u.y) / cell, i = floor(g), f = (fract(g) - .5) * cell;
  if (i.x < 0. || i.x >= n.x || i.y >= n.y) return vec3(0.);
  // 樓梯那一條：每層都有一盞，暗一點，把整座樓的高度串起來
  float stair = n.x > 2.5 && fract(id * 7.7) < .4 ? 1. - step(.5, abs(i.x - floor(hash(vec2(id * 57.3, 4.1)) * n.x))) : 0.;
  vec2 k = i + floor(id * vec2(911., 577.)); float den = mix(SHARE * much, .75, stair);
  float t = uTime / 260. + hash(k + 71.3) + 1., e = floor(t);
  float on = mix(step(1. - den, hash(k + (e - 1.) * 19.7)), step(1. - den, hash(k + e * 19.7)), smoothstep(0., .008, fract(t))) * mix(mix(.4, 1., hash(k + 5.7)), .20, stair);
  vec2 w = mix(vec2(.115, .085), vec2(.05, .075), stair), h = max(w, px * .6), a = clamp((h - abs(f)) / px + .5, 0., 1.), r = px / cell;
  float glass = a.x * a.y * pow(w.x * w.y / (h.x * h.y), .55), avg = w.x * w.y * 4. / (cell.x * cell.y), far = smoothstep(.45, .8, max(r.x, r.y));
  vec2 q = f / (cell * .5); float halo = max(1. - q.x * q.x, 0.) * max(1. - q.y * q.y, 0.);
  return vec3(mix(glass * on, SHARE * much * .72 * avg * .4, far) * WINDOW, mix(glass, avg, smoothstep(.3, .6, max(r.x, r.y))), mix(halo * on, SHARE * much * .10, far)) * vec3(uLamp, 1., uLamp);
}
/** 牆本身：正面、側面、樓頂深淺不同，一看就是一座樓；腳下有一點街燈的暖光。win = 上面 homes() 的結果 */
vec3 block(vec3 a, vec3 n, float ao, float foot, vec3 win) {
  vec2 s = normalize(uSun.xz); float k = dot(n, normalize(vec3(-s.x * .72 - s.y * .7, .42, -s.y * .72 + s.x * .7))) * .5 + .5;
  vec3 moon = vec3(.0120, .0250, .060) * WALL * (1. - .65 * uFar) * mix(.30, 1., k * k) * mix(ao, 1., .35);
  return a * (moon * (1. - win.y * GLASS) + vec3(1., .56, .26) * (win.z * NEARBY + exp(-max(foot, 0.) / 1.1) * STREETS)) * uLamp + HOME * win.x;
}
/** 牆上橫、直兩個方向，一點各有多大（斜着看的牆，橫的那邊會擠得很窄） */
vec2 wallPx(vec3 p, vec3 n) { vec2 s = normalize(vec2(-n.z, n.x) + 1e-5); vec3 a = dFdx(p), b = dFdy(p); return vec2(length(vec2(dot(a.xz, s), dot(b.xz, s))), length(vec2(a.y, b.y))) + 1e-4; }`

export const landFrag = (lh: number) => COMMON + STONE + /* glsl */ `
in vec3 vP, vN; out vec4 o;
void main() {
  float lh = ${lh.toFixed(4)} * max(uRise, .01);
  vec3 n = normalize(vN); float side = 1. - step(.5, n.y), hill = smoothstep(.36, .40, vP.y), ao = aoAt(vP.xz + n.xz * .45), f = side < .5 ? 1. : fract((vP.y - .351) / lh), s = (1. - f) * lh;
  vec2 at = vP.xz - vN.xz * .3, k = lampAt(at); vec4 t = stone(vP, n); vec3 neon = vec3(0.);
  if (side > .5) {
    if (hill > .5) { ao = mix(ao, 1., f * .45) * (.80 + .20 * f); if (s < .16) n = normalize(n + vec3(0., 1. - s / .16, 0.)); } else ao *= .75 + .25 * smoothstep(-.4, .35, vP.y);
  }
  float hot = k.x * mix(.50, 1., k.y) * mix(1., .55, hill);
  if (hot > .01) { vec3 pal = texture(uHue, muv(at)).rgb; neon = pal * pal * 1.3 * hot * (side > .5 ? (hill > .5 ? wash(s, .10) * 1.15 + .05 : wash(.35 - vP.y, .12) * 1.15) : pow(1. - ao, 1.5) * mix(.38, 1.2, hill) + .014); }
  gSoft = .10 * hill * (1. - side);
  // 月光：山越高照得越清楚，每一層的邊勾一條銀線；去過的地方有自己的燈，月光讓開
  float r = length(vP.xz - uFocus.xz) / uReach, high = hill * (.45 + .55 * smoothstep(.6, 9., vP.y)) * (1. - k.x * .75) * mix(.35, 1., exp(-r * r * .16)) * .6 * uLamp;
  gMoon = vec3(.013, .026, .058) * high;
  vec3 c = lit(t, marble(t), vP, n, ao, neon, .55);
  if (side > .5 && hill > .5) { float e = max(fwidth(vP.y), .001), lip = clamp((.07 - s) / e + .5, 0., 1.) * min(1., .16 / e); c += vec3(.050, .085, .150) * high * lip * (.55 + .45 * max(dot(normalize(vN.xz), normalize(uSun.xz)), 0.)); }
  o = vec4(fogged(c, vP), 1.);
}`

export const COL_VERT = COMMON + RISE + /* glsl */ `
in vec4 iA, iB; in float iC; uniform sampler2D uNew; out vec3 vP, vQ; flat out vec3 vI, vD; flat out vec2 vR;
void main() {
  float c = cos(iA.w), s = sin(iA.w), h = iB.y * max(grow(iA.xz) * wavePop(iB.w, iA.xz), .001);
  vec3 q = vec3(position.x * iB.x, position.y * h - (position.y < .01 ? .3 : 0.), position.z * iB.z);
  vP = vec3(iA.x + q.x * c - q.z * s, .35 + (iA.y - .35) * uRise + q.y, iA.z + q.x * s + q.z * c); vQ = q; vD = vec3(iB.x, h, iB.z); vR = vec2(c, s);
  vI = vec3(placeLit(iB.w, iA.xz), iC, texelFetch(uNew, ivec2(int(iB.w + .5), 0), 0).r); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
export const COL_FRAG = COMMON + STONE + HOMES + /* glsl */ `
in vec3 vP, vQ; flat in vec3 vI, vD; flat in vec2 vR; out vec4 o;
void main() {
  // 磨圓的邊：斜光在邊上走一道
  vec3 fw = fwidth(vP); float px = max(fw.x, max(fw.y, fw.z)), bev = clamp(px * 1.1, .07, .13);
  vec3 q = vQ - vec3(0., vD.y * .5, 0.), e = vD * .5 - abs(q); if (vQ.y < vD.y * .5) e.y = 9.;
  vec3 m = clamp(1. - e / bev, 0., 1.), nl = normalize(m * sign(q) + 1e-5); float roof = step(e.y, min(e.x, e.z) - .0001) * step(e.y, .001);
  vec3 face = roof > .5 ? vec3(0., 1., 0.) : e.x < e.z ? vec3(sign(q.x), 0., 0.) : vec3(0., 0., sign(q.z));
  vec3 n = vec3(nl.x * vR.x - nl.z * vR.y, nl.y, nl.x * vR.y + nl.z * vR.x), fn = vec3(face.x * vR.x - face.z * vR.y, face.y, face.x * vR.y + face.z * vR.x);
  float up = clamp(vQ.y / 5., 0., 1.), ao = mix(mix(aoAt(vP.xz + fn.xz * .9), 1., up * .72) * mix(.72, 1., up), 1., roof), hot = vI.x * mix(.62, 1., vI.z);
  vec4 t = stone(vP + vec3(vI.y * 37., vI.y * 11., vI.y * 23.), fn); vec3 neon = vec3(0.);
  // 由腳下往上照，越高越淡：看得出是光打在石上，不是塗了色
  if (hot > .01) neon = neonOf(fract(vI.y * 7.31)) * hot * (roof > .5 ? .07 : exp(-max(vQ.y, 0.) / 2.) * 1.15 + .10) + vec3(1., .80, .60) * hot * (roof > .5 ? .03 : .025);
  vec3 a = marble(t) * (.94 + .08 * vI.y), c = lit(t, a, vP, n, ao, neon, .45), win = vec3(0.);
  if (vI.x < .99) {
    if (roof < .5) { bool sx = e.x < e.z; win = homes(vec2((sx ? q.z : q.x), vQ.y), vec2(sx ? vD.z : vD.x, vD.y), vec2(.40, .38), fract(vI.y * 5.17 + vD.x * 3.1 + (sx ? .37 : 0.) + (sx ? sign(q.x) : sign(q.z)) * .11), mix(.3, 1.7, hash(vec2(vI.y * 313., vD.x * 71.))), wallPx(vP, fn)); }
    c += block(a, n, ao, roof > .5 ? 9. : vQ.y, win) * (1. - vI.x);
  }
  o = vec4(fogged(c, vP), 1.);
}`

export const MARK_VERT = COMMON + RISE + /* glsl */ `
in float place; in vec4 color; uniform float uFree; out vec3 vP, vN; out float vL, vG;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz;
  if (uFree < .5) vP.y = .35 + (vP.y - .35) * clamp(grow(w.xz), 0., 1.2);
  vN = mat3(modelMatrix) * normal; vL = uFree > .5 ? 0. : placeLit(place, w.xz); vG = uFree > .5 ? 0. : color.a; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
export const MARK_FRAG = COMMON + STONE + HOMES + /* glsl */ `
in vec3 vP, vN; in float vL, vG; uniform float uFree; out vec4 o;
void main() {
  vec3 n = normalize(vN); if (dot(n, uEye - vP) < 0.) n = -n;
  float up = clamp((vP.y - .4) / 6., 0., 1.), ao = mix(aoAt(vP.xz + n.xz * .9), 1., .25 + .7 * up); vec4 t = stone(vP, n);
  vec3 a = marble(t), c = lit(t, a, vP, n, ao, WARM * 1.2 * vL * (exp(-max(vP.y - .5, 0.) / 7.) * .95 + .14), .3), win = vec3(0.);
  if (vG > 1.5 && vG < 2.5 && abs(n.y) < .5 && vL < .99) { vec2 s = normalize(vec2(-n.z, n.x)); win = homes(vec2(dot(vP.xz, s), vP.y), vec2(2000., 100.), vec2(.30, .36), .31, 1.7, wallPx(vP, n)); }
  if (uFree < .5 && vL < .99) c += block(a, n, ao, 9., win) * (1. - vL);
  o = vec4(fogged(c, vP), 1.);
}`

/** 海：黑色的水。大小幾層浪順着風慢慢走，每一點按浪面的斜度去找它照見甚麼：岸上的燈被浪拉長、打碎、晃動；
    月光在浪尖上閃；船走過，把倒影劃開。浪的大小跟着遠近走，拉近拉遠都看得出是水 */
export const SEA_FRAG = COMMON + STONE + /* glsl */ `
const float WAVE = .06, DEEP = .7, GLINT = .3;   // 浪有多斜、暗處那一點深藍、月光的閃：Chris 2026-12-30 選的「A 風平浪靜」
uniform sampler2D uMirror, uWaves; uniform mat4 uMirrorMat; uniform vec4 uBoat[8]; uniform vec2 uBoatK[8]; in vec3 vP; out vec4 o;
/** 一層浪：L = 圖案多大、dir = 往哪邊走。越大的浪走得越快（真的水也是） */
vec3 layer(vec2 q, float L, vec2 dir) { return texture(uWaves, (q - dir * uTime * .16 * sqrt(L)) / L).xyz * 2. - 1.; }
vec3 both(vec2 q, float L, float f, vec2 dir) { return mix(layer(q, L, dir), layer(q + 3.7, L * 2., dir), f); }
void main() {
  vec2 q = vP.xz; float ao = aoAt(q); vec3 v = normalize(uEye - vP);
  float z = log2(max(uReach, 9.) * .13), L = exp2(floor(z)), f = smoothstep(0., 1., fract(z));
  vec3 a = both(q, L, f, vec2(-.86, .50)), b = both(q * mat2(.8, .6, -.6, .8), L * .57, f, vec2(-.98, -.2)), c = both(q * mat2(.6, -.8, .8, .6), L * 3.1, f, vec2(-.7, .71));
  float gust = .72 + .5 * smoothstep(-.6, .7, c.z);               // 一陣陣的風：有些地方皺、有些地方平
  vec2 s = (a.xy * .62 + b.xy * .46) * gust + c.xy * .30; float calm = 1.;
  // 船尾：兩道斜開去的浪，中間一條攪過的水
  float foam = 0.;
  for (int i = 0; i < 8; i++) {
    vec2 r = q - uBoat[i].xy, d = uBoat[i].zw; float K = uBoatK[i].x, len = K * 9.; if (uBoatK[i].y <= 0. || dot(r, r) > len * len) continue;
    float back = K * .42 - dot(r, d), sd = r.x * d.y - r.y * d.x, side = abs(sd); if (back < 0.) continue;
    float fade = pow(max(1. - back / len, 0.), 1.5) * uBoatK[i].y, arm = side - back * .30 - K * .10, w = K * (.10 + back / len * .9);
    float ridge = exp(-arm * arm / (w * w)) * fade; vec2 out2 = normalize(vec2(d.y, -d.x) * sign(sd) - d * .45);
    s += out2 * ridge * sin((side * .85 + back * .42) * 11. / K) * 1.1;
    float mid = exp(-side * side / (K * K * (.018 + back / len * .05))) * fade * smoothstep(0., K * .2, back);
    foam += mid * (.35 + .65 * smoothstep(-.2, .7, b.z + a.x * .5)) + ridge * .55 * smoothstep(-.1, .8, a.z + b.x * .4) * smoothstep(len * .7, 0., back);
    calm *= 1. - mid * .6;
  }
  s *= WAVE * calm; float px = length(fwidth(q)) / L, blurred = smoothstep(.04, .35, px);
  vec3 n = normalize(vec3(-s.x, 1., -s.y));
  // 倒影：浪面朝哪裏，就照見哪裏；再沿着望過去的方向散開一點
  vec2 look = normalize(v.xz); vec3 mir = vec3(0.); float wt = 0., far = max(uReach * .085, 3.), spread = mix(.035, .10, blurred) + WAVE * .16;
  for (int i = 0; i < 6; i++) {
    float k = float(i) / 5., w = 1. - k * .72; vec2 e = s * (.55 + k * .9) + look * spread * (k * 1.5 - .25);
    vec3 r = reflect(-v, normalize(vec3(-e.x, 1., -e.y))); r.y = max(r.y, .05); vec4 m = uMirrorMat * vec4(vP + r * far, 1.);
    mir += min(textureLod(uMirror, clamp(m.xy / m.w * .5 + .5, .002, .998), 0.).rgb, vec3(5.)) * w; wt += w;
  }
  float nv = max(dot(n, v), 0.), fres = .02 + .98 * pow(1. - nv, 5.); vec3 R = reflect(-v, n);
  vec3 col = mir / wt * clamp(.66 + fres * 3.2, 0., 1.25);
  // 天：頭頂全黑，貼近天邊有一點深藍；浪面一斜就照見它，暗處的水也看得出在動
  float up = clamp(R.y, 0., 1.), r0 = length(q - uFocus.xz) / uReach, pool = mix(.30, 1., exp(-r0 * r0 * .5));
  col += vec3(.010, .026, .052) * DEEP * pow(1. - up, 2.4) * (.35 + fres * 9.) * mix(ao, 1., .35) * pool * (1. - .85 * smoothstep(.5, 2.4, dot(q - uFocus.xz, uLook) / uReach));
  // 岸上霓虹灑在水面的一層淡光
  col += (textureLod(uGlowA, muv(q), 0.).rgb * .10 + textureLod(uGlowB, muv(q), 0.).rgb * .05) * uLamp * (.5 + .9 * smoothstep(-.4, .8, a.x + b.y));
  // 月光：浪尖上細細碎碎的閃
  vec3 h = normalize(v + uSun), fn = normalize(vec3(-s.x * 1.25 - b.y * .10, 1., -s.y * 1.25 - a.x * .10));
  float glint = pow(max(dot(n, h), 0.), 60.) * .10 + pow(max(dot(fn, h), 0.), 700.) * 1.9 * (1. - blurred * .8);
  col += vec3(.62, .78, 1.) * glint * GLINT * pool * mix(shadow(vP, vec3(0., 1., 0.)), 1., .15);
  col += foam * (vec3(.070, .092, .120) + textureLod(uGlowB, muv(q), 0.).rgb * .6 * uLamp) * mix(1., .55, blurred) * pool;
  o = vec4(fogged(col, vP), 1.);
}`
/** 船：船身照着自己的燈，窗是一排暖黃 */
export const BOAT_VERT = COMMON + /* glsl */ `
in vec4 color; out vec3 vP, vN, vL; out vec4 vC;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = mat3(modelMatrix) * normal; vL = position; vC = color; gl_Position = projectionMatrix * viewMatrix * w; }`
export const BOAT_FRAG = COMMON + STONE + HOME + /* glsl */ `
in vec3 vP, vN, vL; in vec4 vC; out vec4 o;
void main() {
  vec3 n = normalize(vN); if (dot(n, uEye - vP) < 0.) n = -n;
  vec3 a = vC.rgb, c = a * (uSunCol * (max(dot(n, uSun), 0.) * 2. + .5) + textureLod(uGlowB, muv(vP.xz), 0.).rgb * .5 * uLamp + HOME * uLamp * (.09 + .10 * max(n.y, 0.) + min(vC.a, 1.) * step(vC.a, 1.) * .55));
  if (vC.a > 1.5 && abs(n.y) < .6) { float x = abs(n.x) > .9 ? vL.z : vL.x, w = fwidth(x), f = abs(fract(x / .11) - .5) * .11; c = mix(vec3(1., .62, .28) * 1.5, vec3(1., .55, .22) * .25, clamp((f - .040) / max(w, .006) + .5, 0., 1.) * smoothstep(.10, .04, w)) * uLamp; }
  o = vec4(fogged(c, vP), 1.);
}`
export const NORTH_FRAG = COMMON + STONE + /* glsl */ `in vec3 vP; out vec4 o; void main() { vec4 t = stone(vP, vec3(0., 1., 0.)); o = vec4(mix(fogged(lit(t, marble(t), vP, vec3(0., 1., 0.), 1., vec3(0.), .5), vP), uFog, .55 + .45 * smoothstep(-300., -430., vP.z)), 1.); }`

/** 一點點路燈：海邊、橋上、船上。遠到不夠一點大就畫一點、收暗些 */
export const DOT_VERT = COMMON + /* glsl */ `
in float k; uniform float uPxH, uSize; out float vA;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.); w.y = .35 + (w.y - .35) * uRise; gl_Position = projectionMatrix * viewMatrix * w;
  float want = projectionMatrix[1][1] * uPxH * uSize / gl_Position.w, s = clamp(want, 2.2, 14.); vA = pow(min(want / s, 1.), 1.1) * k;
  float along = dot(w.xz - uFocus.xz, uLook) / uReach; vA *= 1. - smoothstep(1.1, 4.6, along) * .92; gl_PointSize = s; gl_Position.z -= .0004 * gl_Position.w;
}`
export const DOT_FRAG = /* glsl */ `precision highp float; ${HOME} uniform float uLamp; in float vA; out vec4 o; void main() { vec2 q = gl_PointCoord * 2. - 1.; float d = dot(q, q); o = vec4(HOME * STREET * uLamp * vA * smoothstep(1., .1, d), 1.); }`

// ---------- 招牌 ----------
/** 地名大招牌：每格由 signs.ts 擺好位置（一直向着你）。uv.y < 0 的是招牌的邊和支架 */
export const SIGN_VERT = /* glsl */ `
uniform vec3 uEye; uniform float uReach; out vec2 vU;
void main() {
  vU = uv; mat4 m = projectionMatrix * viewMatrix; vec3 d = uEye - position; vec4 q = m * vec4(position + normalize(d) * min(uReach * .28, length(d) * .45), 1.);
  // 遠近當作近一點來算：旁邊的樓不會切走半個字，隔着山的照樣擋住
  gl_Position = m * vec4(position, 1.); gl_Position.z = q.z / q.w * gl_Position.w;
}`
export const SIGN_FRAG = /* glsl */ `precision highp float; uniform sampler2D uSign; uniform float uOn, uLamp; in vec2 vU; out vec4 o; void main() { o = vec4(vU.y < -.5 ? vec3(.012, .011, .013) * uLamp : texture(uSign, vU).rgb * 2.5 * uOn * uLamp, 1.); }`

// ---------- 載入時算好的圖 ----------
/** 由正上方看：每座亮着的樓放出多少光（之後抹開，就是灑在街上的顏色） */
export const GLOW_VERT = COMMON + RISE + NEON + /* glsl */ `
in vec4 iA, iB; in float iC; uniform sampler2D uNew; flat out vec3 vC;
void main() {
  float c = cos(iA.w), s = sin(iA.w), on = placeLit(iB.w, iA.xz) * mix(.62, 1., texelFetch(uNew, ivec2(int(iB.w + .5), 0), 0).r); vec3 q = vec3(position.x * (iB.x + .5), position.y * iB.y, position.z * (iB.z + .5));
  vC = neonOf(fract(iC * 7.31)) * 1.25 * on; gl_Position = projectionMatrix * viewMatrix * vec4(iA.x + q.x * c - q.z * s, iA.y + q.y, iA.z + q.x * s + q.z * c, 1.);
}`
export const GLOW_FRAG = /* glsl */ `precision highp float; flat in vec3 vC; out vec4 o; void main() { o = vec4(vC, 1.); }`
/** 每一點屬於哪個地方的顏色（開了方根存，暗的顏色才不會斷層） */
export const HUE_FRAG = /* glsl */ `
precision highp float; precision highp int; uniform sampler2D uId, uPal; uniform vec2 uIdSize; in vec2 vUv; out vec4 o;
void main() { ivec2 c = ivec2(vUv * uIdSize); vec4 s = vec4(0.); for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { int id = int(texelFetch(uId, clamp(c + ivec2(i, j), ivec2(0), ivec2(uIdSize) - 1), 0).r * 255. + .5); if (id == 0) continue; float w = exp(-float(i * i + j * j) * .9); s += vec4(texelFetch(uPal, ivec2(id, 0), 0).rgb, 1.) * w; } o = s.a > 0. ? vec4(sqrt(s.rgb / s.a / 1.3), 1.) : vec4(0.); }`
/** 一塊可以無限重複的大理石：r = 主脈（斜斜地走、時有時無）、g = 雲、b = 幼脈、a = 打磨的深淺。用顯示卡算，手機不用下載也不會卡 */
export const STONE_FRAG = /* glsl */ `
precision highp float; precision highp int; uniform sampler2D uGrad; in vec2 vUv; out vec4 o;
float noise(vec2 p, int P, int k) {
  ivec2 i = ivec2(floor(p)); vec2 f = p - floor(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float v[4];
  for (int c = 0; c < 4; c++) { ivec2 e = ivec2(c & 1, c >> 1), q = (((i + e) % P) + P) % P; v[c] = dot(texelFetch(uGrad, (q + ivec2(k * 17, k * 31)) % 256, 0).rg, f - vec2(e)); }
  return mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y) * 1.4;
}
float fbm(vec2 p, int f, int n, int k) { float r = 0., a = 1., t = 0.; for (int j = 0; j < n; j++) { r += noise(p * float(f), f, k + j) * a; t += a; a *= .5; f *= 2; } return r / t; }
void main() {
  vec2 p = vUv, w = vec2(fbm(p, 3, 5, 1), fbm(p, 3, 5, 9)), u = p + w * .20;
  float m = abs(fbm(u, 2, 4, 20)), keep = clamp(.5 + fbm(p, 3, 2, 30) * 2.2, 0., 1.);
  float vein = pow(1. - clamp(m * 24., 0., 1.), 1.8) * .95 * keep + exp(-m * 11.) * .26 * keep;
  float m2 = abs(fbm(p + w.yx * .13, 5, 4, 40)), thin = pow(1. - clamp(m2 * 30., 0., 1.), 1.6) * clamp(.35 + fbm(p, 4, 2, 50) * 2.4, 0., 1.);
  o = vec4(vein, .5 + fbm(u, 3, 5, 60), thin, .5 + fbm(p, 14, 4, 70) * .9);
}`
