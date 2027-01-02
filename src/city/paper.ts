// 白模的著色器：全部東西都是同一種暖白卡紙，只有去過的地方是硃砂紅（Chris 2026-12-28 確認的配色）。
// 白去黃留暖、影子偏冷；剛蓋的地方整塊紅，日子久了地面褪到很淡、樓一直紅。這裏只管白天，夜晚見 neon.ts。
import { COMMON, FINAL_FRAG, RISE } from './shaders'

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
/** 網頁色號 → 線性的三個數 */
export const rgb = (h: number) => [16, 8, 0].map((s) => lin(((h >> s) & 255) / 255)) as [number, number, number]
const c3 = (h: number) => `vec3(${rgb(h).map((x) => x.toFixed(4)).join(',')})`

const LAND = c3(0xfaf5ec), PEAK = c3(0xfffdf8), SEA = c3(0xe2dace), WALL = c3(0xfffcf5)
/** 剛蓋的地面（低、高）、舊的地面（低、高）、紅樓（深、淺）、紅樓的頂 */
const NEW_LO = c3(0xc23a2b), NEW_HI = c3(0xcc4c3a), OLD_LO = c3(0xf5e6dc), OLD_HI = c3(0xe2bfb1), RED_0 = c3(0xc43a2c), RED_1 = c3(0xd14f3d), RED_TOP = c3(0xdb6a55)

/** 日夜共用：影子、天光遮擋（uAO：載入時由正上方算好，見 engine-model 的 bake）、哪裏去過（uTint：見 TINT_FRAG） */
/** taps = 影子邊取幾點：夜晚的月光很淡，取少一些就夠 */
export const shared = (taps: number) => /* glsl */ `
uniform sampler2D uAO, uAOP, uTint; uniform vec4 uWave; uniform float uMorph;
const vec2 DISK[12] = vec2[](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
float shadow(vec3 p, vec3 n) {
  vec4 q = uShadowMat * vec4(p + n * .10, 1.);
  vec3 c = q.xyz / q.w * .5 + .5;
  vec2 e = min(c.xy, 1. - c.xy);
  if (min(e.x, e.y) < .002 || c.z > 1.) return 1.;
  float s = 0.;
  for (int i = 0; i < ${taps}; i++) s += texture(uShadow, vec3(c.xy + DISK[i] * uShadowSoft, c.z - .0009));
  return mix(1., s / ${taps}., smoothstep(.002, .05, min(e.x, e.y)));
}
vec2 muv(vec2 xz) { return clamp(mapUv(xz), .001, .999); }
/** 18 塊紙（uAOP）和城市（uAO）各有一張，飛下去時慢慢換過去 */
float aoAt(vec2 xz) {
  vec2 u = muv(xz), m = mapUv(xz), e = min(m, 1. - m); u.y = 1. - u.y; float k = smoothstep(0., .03, min(e.x, e.y));
  return mix(mix(1., texture(uAOP, u).r, k), mix(1., texture(uAO, u).r, uRise * uRise * k), smoothstep(.15, .8, uMorph));
}`

/** 白天的光、影、紙 */
const PAPER = shared(12) + /* glsl */ `
vec3 fogged(vec3 c, vec3 p) {
  float along = dot(p.xz - uFocus.xz, uLook) / uReach, side = length(p.xz - uFocus.xz) / uReach;
  float f = smoothstep(1.5, 5.6, along) * .9 + smoothstep(3., 7., side) * .4;
  return mix(clamp(c, 0., 24.), uFog, clamp(f, 0., 1.));
}
/** 附近有多紅（往外化開）；正在漫開的那一塊，漫到哪裏才算到哪裏 */
float near(vec2 xz) { vec4 t = textureLod(uTint, muv(xz), 2.); return uWave.w > .5 ? t.r - min(t.r, t.b) * smoothstep(uWave.z - 4., uWave.z + 1., distance(xz, uWave.xy)) : t.r; }
/** x = 去過、y = 剛蓋的（像紙剪出來那樣清楚的邊；舊的褪了色，邊是軟的） */
vec2 inkAt(vec2 xz) {
  vec4 t = texture(uTint, muv(xz)), b = textureLod(uTint, muv(xz), 2.2);
  float w = clamp(fwidth(t.r) * .9, .06, .45), wn = clamp(fwidth(t.a) * .9, .06, .45);
  float full = smoothstep(.5 - wn, .5 + wn, t.a), some = smoothstep(.5 - w, .5 + w, t.r) * clamp(t.g / max(t.r, .01), 0., 1.), k = max(full, some);
  // 剛蓋完：紅由你站的地方往外漫
  if (uWave.w > .5) k *= mix(1., smoothstep(uWave.z, uWave.z - 1.2, distance(xz, uWave.xy)), smoothstep(.3, .7, t.b / max(t.r, .02)));
  return vec2(max(k, smoothstep(.22, .78, b.r - b.a)), k);
}
float gSoft = 0.;
vec3 paper(vec3 a, vec3 p, vec3 n, float ao) {
  float d = max(dot(n, uSun), 0.), s = d > 0. ? mix(shadow(p, n), 1., max(gSoft, .42 * smoothstep(500., 900., uReach))) : 0.;
  vec3 sky = mix(uBounce, uSky, n.y * .5 + .5) * mix(ao, ao * ao, .5);
  // 紅的樓把一點紅映到旁邊的白紙上
  float r = near(p.xz + n.xz * .6);
  return a * (uSunCol * d * s + sky + vec3(.33, .038, .016) * r * (1. - ao));
}
vec3 landCol(vec2 at, float y, out vec2 k) {
  k = inkAt(at);
  float t = clamp((y - .5) / 26., 0., 1.), u = clamp(t * 1.5, 0., 1.);
  return mix(mix(${LAND}, ${PEAK}, t), mix(mix(${OLD_LO}, ${OLD_HI}, u), mix(${NEW_LO}, ${NEW_HI}, u), k.y), k.x);
}`

export const LAND_VERT = COMMON + /* glsl */ `
in vec4 nrm; out vec3 vP, vN; uniform float uDip;
void main() { vP = position; vP.y = min(vP.y, .35) + max(vP.y - .35, 0.) * uRise + uDip; vN = nrm.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`
export const landFrag = (lh: number) => COMMON + PAPER + /* glsl */ `
in vec3 vP, vN; out vec4 o;
void main() {
  vec3 n = normalize(vN); float side = 1. - step(.5, n.y), hill = smoothstep(.36, .40, vP.y), ao = aoAt(vP.xz + n.xz * .45); vec2 k;
  if (side > .5) {
    if (hill > .5) { float f = fract((vP.y - .351) / (${lh.toFixed(4)} * max(uRise, .01))); ao = mix(ao, 1., f * .45) * (.86 + .14 * f); n = normalize(n + vec3(0., .4 + smoothstep(.72, 1., f) * .6, 0.)); }
    else ao *= .8 + .2 * smoothstep(-.4, .35, vP.y);
  }
  gSoft = .12 * hill; ao = mix(ao, 1., .2 * hill);
  vec3 a = landCol(vP.xz - vN.xz * .3, vP.y, k), c = paper(a, vP, n, ao);
  o = vec4(fogged(c, vP), 1.);
}`

/** 樓：一根根素方柱。iA = x、底、z、方向；iB = 闊、高、深、地方；iC = 隨機數 */
export const COL_VERT = COMMON + RISE + /* glsl */ `
in vec4 iA, iB; in float iC; out vec3 vP, vN, vE; flat out vec3 vI; uniform float uDip;
void main() {
  float c = cos(iA.w), s = sin(iA.w), h = iB.y * max(grow(iA.xz) * wavePop(iB.w, iA.xz), .001);
  vec3 q = vec3(position.x * iB.x, position.y * h - (position.y < .01 ? .3 : 0.), position.z * iB.z), n = normal;
  vP = vec3(iA.x + q.x * c - q.z * s, .35 + (iA.y - .35) * uRise + q.y + uDip, iA.z + q.x * s + q.z * c); vN = vec3(n.x * c - n.z * s, n.y, n.x * s + n.z * c);
  vE = vec3(abs(n.x) > .5 ? q.z : q.x, q.y, abs(n.x) > .5 ? iB.z : iB.x); vI = vec3(placeLit(iB.w, iA.xz), iC, h);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
export const COL_FRAG = COMMON + PAPER + /* glsl */ `
in vec3 vP, vN, vE; flat in vec3 vI; out vec4 o;
void main() {
  vec3 n = normalize(vN); float roof = step(.5, n.y), up = clamp(vE.y / 5., 0., 1.), ao = mix(mix(aoAt(vP.xz + n.xz * .9), 1., up * .72) * mix(.86, 1., up), 1., roof);
  vec3 a = mix(${WALL} * (.965 + .035 * vI.y), mix(mix(${RED_0}, ${RED_1}, vI.y), ${RED_TOP}, roof), vI.x);
  // 邊角受光：像真的切出來的木塊
  float e = max(1. - (vE.z * .5 - abs(vE.x)) / .05, 1. - (vI.z - vE.y) / .06);
  a *= 1. + .07 * clamp(e, 0., 1.) * (1. - roof);
  vec3 c = paper(a, vP, n, ao);
  o = vec4(fogged(c, vP), 1.);
}`

/** 地標、橋、船：同一種紙，沒有顏色和窗 */
export const MARK_VERT = COMMON + RISE + /* glsl */ `
in float place; uniform float uFree, uDip, uMorph; out vec3 vP, vN; out float vL;
void main() {
  vec4 w = modelMatrix * vec4(position * mix(1., smoothstep(.55, .95, uMorph), uFree), 1.); vP = w.xyz;
  if (uFree < .5) vP.y = .35 + (vP.y - .35) * clamp(grow(w.xz), 0., 1.2) + uDip;
  vN = mat3(modelMatrix) * normal; vL = uFree > .5 ? 0. : placeLit(place, w.xz); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
export const MARK_FRAG = COMMON + PAPER + /* glsl */ `
in vec3 vP, vN; in float vL; uniform float uFree; out vec4 o;
void main() {
  gSoft = uFree * .35;
  vec3 n = normalize(vN); if (dot(n, uEye - vP) < 0.) n = -n;
  float up = clamp((vP.y - .4) / 6., 0., 1.), ao = mix(aoAt(vP.xz + n.xz * .9), 1., .25 + .7 * up), roof = smoothstep(.6, 1., n.y);
  vec3 c = paper(mix(${WALL}, mix(${RED_0}, ${RED_TOP}, roof), vL), vP, n, ao);
  o = vec4(fogged(c, vP), 1.);
}`

export const FLAT_VERT = /* glsl */ `out vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`
/** 海：一張張同色的紙疊着，紙邊剪成波浪，慢慢滑（Chris 2026-12-30 揀的 C「層層紙浪」）。浪釘死在海面上：推近只會變大，不會變多
 *（他說「近看的話……波紋的數量就增加了，有點醜」），只有拉到比一打開更遠才合併成更大的浪。船尾有白色的水痕；船的影子另外畫（SHADE_FRAG） */
export const SEA_FRAG = COMMON + PAPER + /* glsl */ `
uniform float uDrift; uniform vec4 uBoat[8]; uniform vec2 uBoatK[8]; in vec3 vP; out vec4 o;
const vec3 SEA = ${SEA}, FOAM = ${WALL};
/** 一打開的闊度（約 118）那時的浪：一張紙有多闊 */
const float SHEET = 18.4;
/** 一張向左、一張向右。uDrift = 走了多久（近看會走慢些，由引擎累積）。回傳 x = 離上面那張紙的邊多遠（影子）、y = 離自己的邊多遠、z = 哪一張 */
float edge(float k, float x) { float h = hash(vec2(k, 3.7)), s = mod(k, 2.) * 2. - 1., v = x * (1. + h * .35) + s * uDrift * .15 + h * 40.; return k + (sin(v * 1.55) + .32 * sin(v * 3.1 + 1.1) + .35 * sin(v * .47 + h * 9.)) * .21 + sin(uDrift * .6 + h * 6.28) * .07; }
vec3 sheet(vec2 q, float D) {
  float x = q.x / D, y = q.y / D, k = floor(y) + 1.; for (int i = 0; i < 2; i++) if (y < edge(k, x)) k -= 1.;
  return vec3(edge(k + 1., x) - y, y - edge(k, x), k);
}
vec3 tier(vec3 a, vec2 q, float D, vec3 p, float ao) {
  float near = smoothstep(80., 28., uReach);
  float calm = 1. - .62 * smoothstep(300., 800., uReach); // 拉到最遠：浪淡一點，不跟 18 塊紙搶
  vec3 t = sheet(q, D); float e = fwidth(q.y / D) + .001, far = smoothstep(.5, .15, e);
  float under = exp(-max(t.x, 0.) / (mix(.075, .05, near) + e * .5)), lip = smoothstep(.07 + e, .02, t.y);
  vec3 c = paper(a * (1. - .05 * smoothstep(0., 1., t.y)), p, vec3(0., 1., 0.), ao);
  return mix(c, a * uSky * 1.4, under * mix(.85, .6, near) * far * calm) * (1. + lip * .045 * far * calm);
}
void main() {
  vec2 q = vP.xz; float ao = aoAt(q); ao *= ao; ao = max(ao, .62 * smoothstep(300., 700., uReach));
  // 船尾：兩條細細的浪斜開去，中間一條攪過的水
  float foam = 0., dip = 0.;
  for (int i = 0; i < 8; i++) {
    vec2 r = q - uBoat[i].xy, d = uBoat[i].zw; float K = uBoatK[i].x, len = K * 4.; if (uBoatK[i].y <= 0. || dot(r, r) > len * len) continue;
    float back = K * .46 - dot(r, d), sd = r.x * d.y - r.y * d.x, side = abs(sd); if (back < 0.) continue;
    float fade = max(1. - back / len, 0.) * uBoatK[i].y, t = back / len, arm = side - back * .24 * (1. - t * .35) - K * .08, w = K * (.03 + .07 * t) + fwidth(side) * .6, mw = K * (.075 + t * .07), chop = .55 + .45 * sin(back * 9. / K + side * 14. / K + uTime * 2.);
    float ridge = smoothstep(w, 0., abs(arm)) * fade * smoothstep(0., K * .25, back) * mix(1., chop, t); dip = max(dip, smoothstep(w * 3., 0., abs(arm + w * 1.8)) * fade * smoothstep(0., K * .3, back));
    foam = max(foam, max(smoothstep(mw, mw * .35, side) * fade * fade * smoothstep(0., K * .12, back) * mix(1., chop, .5), ridge * .8));
  }
  vec3 a = SEA, c; gSoft = 0.;
  float z = max(log2(uReach / 141.), 0.), k = smoothstep(.40, .60, fract(z)), D = SHEET * exp2(floor(z));
  c = tier(a, q, D, vP, ao); if (k > 0.) c = mix(c, tier(a, q, D * 2., vP, ao), k);
  c = mix(c * (1. - dip * .16), paper(FOAM, vP, vec3(0., 1., 0.), ao) * 1.08, clamp(foam, 0., 1.));
  o = vec4(fogged(c, vP), 1.);
}`
/** 船的影子：順着陽光把整條船壓平在海面上 */
export const SHADE_VERT = COMMON + /* glsl */ `
uniform float uMorph; out vec3 vP; void main() { vec4 w = modelMatrix * vec4(position * smoothstep(.55, .95, uMorph), 1.); vP = w.xyz - uSun * max(w.y + .3, 0.) / uSun.y; vP.y = -.298; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`
export const SHADE_FRAG = COMMON + PAPER + /* glsl */ `in vec3 vP; out vec4 o; void main() { o = vec4(fogged(${SEA} * uSky * 1.12, vP), 1.); }`
/** 深圳那邊：淡淡一片，沒入霧裏 */
export const NORTH_FRAG = COMMON + PAPER + /* glsl */ `in vec3 vP; out vec4 o; void main() { o = vec4(fogged(mix(paper(${LAND}, vP, vec3(0., 1., 0.), 1.), uFog, .3), vP), smoothstep(.6, .95, uMorph)); }`
export const SKY_FRAG = /* glsl */ `precision highp float; uniform vec3 uFog; out vec4 o; void main() { o = vec4(uFog, 1.); }`

/** 一打開的 18 塊紙（Chris 2027-01-02 定）：沒去過的區白、去過的淺紅升高一點，真正去過的地方是上面一片硃砂紅。
 * uMorph 0 = 18 塊紙，1 = 城市：紙沉下去，底下的山和樓升上來，顏色先換成地面的顏色才碰到 */
export const PIECE_VERT = COMMON + /* glsl */ `
in vec4 nrm; in vec2 own; out vec3 vP, vN; flat out float vT; uniform float uMorph; uniform sampler2D uPlace, uDist;
void main() {
  ivec2 at = ivec2(int(own.y + .5), 0); float y = -1.2, lit = own.x > .5 ? texelFetch(uPlace, at, 0).r : 0.;
  if (own.x < .5) { vec2 d = texelFetch(uDist, at, 0).rg; vT = d.g > .5 ? 2. : step(.01, d.r); if (position.y > .5) y = 6. + 2.2 * d.r; }
  else { vT = 2.; if (lit > .01) y = 8. + position.y * 1.8 * lit; }
  if (y > 0.) y = mix(y, -.9, smoothstep(.1, .72, uMorph));
  vP = vec3(position.x, y, position.z); vN = nrm.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
export const PIECE_FRAG = COMMON + PAPER + /* glsl */ `
in vec3 vP, vN; flat in float vT; out vec4 o;
void main() {
  vec3 n = normalize(vN); float roof = step(.5, n.y), ao = mix(aoAt(vP.xz + n.xz * 1.4) * (.8 + .2 * smoothstep(-.3, 7., vP.y)), aoAt(vP.xz), roof); ao = max(ao, mix(.8, .9, roof)); vec2 k;
  vec3 a = vT > 1.5 ? ${c3(0xcb4433)} : vT > .5 ? ${c3(0xf4cfc2)} : ${c3(0xfffdf8)};
  a = mix(a, landCol(vP.xz, 1., k), vT > 1.5 ? smoothstep(.3, .68, uMorph) : smoothstep(.06, .34, uMorph));
  o = vec4(fogged(paper(a, vP, n, ao), vP), 1.);
}`

/** 由正上方看下去的高度（海面 = 0） */
export const TOP_FRAG = /* glsl */ `precision highp float; in vec3 vP; out vec4 o; void main() { o = vec4(max(vP.y + .3, 0.), 0., 0., 1.); }`
/** 天光遮擋：每一點往十六個方向望，看看被多高的東西擋着 */
export const AO_FRAG = /* glsl */ `
precision highp float; uniform sampler2D uTop; in vec2 vUv; out vec4 o;
void main() {
  float h0 = texture(uTop, vUv).r, s = 0.;
  const float R[9] = float[](.5, 1., 1.6, 2.4, 3.6, 5.5, 8.5, 13., 20.);
  for (int a = 0; a < 16; a++) {
    float t = (float(a) + .5) * .3927, m = 0.; vec2 e = vec2(cos(t), sin(t)) / vec2(1000., 733.);
    for (int k = 0; k < 9; k++) m = max(m, (texture(uTop, vUv + e * R[k]).r - h0) / R[k]);
    s += 1. / (1. + m * m);
  }
  o = vec4(vec3(s / 16.), 1.);
}`

/** 哪裏是紅的：r = 去過、g = 半新的有多新、b = 正在漫開的那一塊、a = 剛蓋的。邊界用高斯抹一抹，畫的時候再切出清楚的邊 */
export const TINT_FRAG = /* glsl */ `
precision highp float; precision highp int;
uniform sampler2D uId, uPlace, uNew; uniform vec4 uWave; uniform vec2 uIdSize; in vec2 vUv; out vec4 o;
int idAt(ivec2 p) { return int(texelFetch(uId, clamp(p, ivec2(0), ivec2(uIdSize) - 1), 0).r * 255. + .5); }
vec4 one(int id) {
  float v = texelFetch(uPlace, ivec2(id, 0), 0).r, f = texelFetch(uNew, ivec2(id, 0), 0).r;
  return vec4(v, f < .97 ? v * f : 0., abs(uWave.w - float(id)) < .5 ? 1. : 0., f < .97 ? 0. : v);
}
void main() {
  ivec2 c = ivec2(vUv * uIdSize); int m = idAt(c);
  if (m == idAt(c + ivec2(2, 2)) && m == idAt(c - ivec2(2, 2)) && m == idAt(c + ivec2(2, -2)) && m == idAt(c + ivec2(-2, 2)) && m == idAt(c + ivec2(2, 0)) && m == idAt(c - ivec2(2, 0)) && m == idAt(c + ivec2(0, 2)) && m == idAt(c - ivec2(0, 2))) { o = m == 0 ? vec4(0.) : one(m); return; }
  vec4 s = vec4(0.); float n = 0.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { int id = idAt(c + ivec2(i, j)); if (id == 0) continue; float w = exp(-float(i * i + j * j) * .42); s += one(id) * w; n += w; }
  o = n > 0. ? s / n : vec4(0.);
}`

/** 調色跟實景那份一樣，只是不減底色：那一步會令硃砂紅偏橙。夜晚的光暈收細、亮的顏色不發白：霓虹要又亮又濃 */
export const FINAL_PAPER = [['c -= off;', ''], ['1. / (.15 *', '1. / (mix(.15, .045, uNight) *'], ['mix(.10, .62, uNight)', 'mix(.10, .40, uNight)'], ['mix(.16, .55, uNight)', 'mix(.16, .35, uNight)'], ['mix(1.06, 1.25, uNight)', 'mix(1.06, 1.12, uNight)']].reduce((s, [a, b]) => s.replace(a, b), FINAL_FRAG)
