// 沙盤的著色器。所有東西（地、樓、樹、地標、海）共用同一套光：太陽 / 月亮、天光、天光遮擋、影子、海面上的霧。
export const COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2DShadow;
uniform vec3 uSun, uSunCol, uSky, uBounce, uFog, uHaze, uEye, uFocus;
uniform float uNight, uTime, uReach, uShadowSoft, uRise;
uniform vec2 uLook;
uniform sampler2DShadow uShadow;
uniform mat4 uShadowMat;
uniform sampler2D uRelief, uMask, uLit;
const vec2 MAP = vec2(1000., 733.);
vec2 mapUv(vec2 xz) { return (xz + MAP * .5) / MAP; }
float slot(sampler2D t, vec2 uv, float k) { return texture(t, vec2(clamp(uv.x, .001, .999), (clamp(uv.y, .0015, .9985) + k) / 3.)).r; }
float inMap(vec2 uv) { vec2 e = min(uv, 1. - uv); return smoothstep(0., .01, min(e.x, e.y)); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return vnoise(p) * .5 + vnoise(p * 2.03 + 7.1) * .3 + vnoise(p * 4.1 + 3.7) * .2; }
`

/** 只有片段著色器用：影子、上光、霧 */
export const LIGHT = /* glsl */ `
const vec2 DISK[12] = vec2[](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
float shadow(vec3 p, vec3 n) {
  vec4 q = uShadowMat * vec4(p + n * .10, 1.);
  vec3 c = q.xyz / q.w * .5 + .5;
  vec2 e = min(c.xy, 1. - c.xy);
  if (min(e.x, e.y) < .002 || c.z > 1.) return 1.;
  float s = 0.;
  for (int i = 0; i < 12; i++) s += texture(uShadow, vec3(c.xy + DISK[i] * uShadowSoft, c.z - .0006));
  return mix(1., s / 12., smoothstep(.002, .05, min(e.x, e.y)));
}
vec3 lightAt(vec3 p, vec3 n, float ao, float wrap) {
  float ndl = dot(n, uSun);
  float d = clamp((ndl + wrap) / (1. + wrap), 0., 1.);
  float s = d > 0. ? shadow(p, n) : 0.; ao = mix(ao, ao * ao, .45);
  vec3 sky = mix(uBounce, uSky, n.y * .5 + .5);
  return uSunCol * d * s + sky * mix(ao, 1., .06);
}
vec3 fogged(vec3 c, vec3 p) {
  float along = dot(p.xz - uFocus.xz, uLook) / uReach, side = length(p.xz - uFocus.xz) / uReach;
  float f = smoothstep(.9, 4.2, along) * .94 + smoothstep(2.6, 5.5, side) * .5;
  return mix(clamp(c, 0., 24.), mix(uFog, uHaze, smoothstep(2.2, 7., along)), clamp(f, 0., 1.));
}
`

/** 地面的顏色：去過 = 真的顏色，沒去過 = 石膏 */
const GROUND = /* glsl */ `
vec3 plasterCol() { return mix(vec3(.735, .71, .665), vec3(.075, .11, .17), uNight); }
// 樹冠：一團團圓頂疊起來（柔和的最大值，樹與樹之間沒有硬邊），回傳高度和一個隨機色
vec2 crowns(vec2 p) {
  vec2 i = floor(p); float s = 0., k = 0., w = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = i + vec2(x, y), h = vec2(hash(c), hash(c + 31.7)), d = p - c - h; float r = .75 + .45 * hash(c + 9.1), v = max(0., 1. - dot(d, d) / (r * r)); v = sqrt(v) * r; float e = exp(v * 7.); s += v * e; w += e; k += hash(c + 71.) * e; }
  return vec2(s, k) / w;
}
vec3 landCol(vec3 p, inout vec3 n, vec2 uv, float town, float wood, inout float ao) {
  float n1 = fbm(p.xz * .22), n2 = vnoise(p.xz * 1.9);
  float h = (p.y - .35) / 2.3 * 62.7;
  vec3 forest = mix(vec3(.105, .215, .095), vec3(.19, .31, .125), n1);
  vec3 grass = mix(vec3(.235, .325, .135), vec3(.36, .395, .205), n1) * (.9 + .2 * n2);
  float trees = smoothstep(.10, .5, wood + (n2 - .5) * .3) * (1. - smoothstep(.75, .95, length(n.xz)) * .6);
  vec2 w = fwidth(p.xz); float px = max(w.x, w.y);
  float f1 = smoothstep(.30, .08, px), f2 = smoothstep(.9, .3, px); vec2 bump = vec2(0.); float dip = 0.;
  if (trees > .02) {
    vec2 q = p.xz + (vec2(vnoise(p.xz * 2.7), vnoise(p.xz * 2.7 + 9.)) - .5) * .35;
    if (f1 > .01) { vec2 a = crowns(q * 2.9); float e = .05, ax = crowns((q + vec2(e, 0.)) * 2.9).x, az = crowns((q + vec2(0., e)) * 2.9).x; bump += vec2(a.x - ax, a.x - az) / e * .27 * f1; dip += (1. - smoothstep(.25, .95, a.x)) * f1; forest *= mix(1., .74 + .5 * a.y, f1); }
    if (f2 > .01) { vec2 a = crowns(q * .95 + 4.); float e = .12, ax = crowns((q + vec2(e, 0.)) * .95 + 4.).x, az = crowns((q + vec2(0., e)) * .95 + 4.).x; bump += vec2(a.x - ax, a.x - az) / e * .42 * f2; dip += (1. - smoothstep(.3, .95, a.x)) * f2 * .6; forest *= mix(1., .80 + .4 * a.y, f2); }
    bump *= trees; dip *= trees;
  }
  vec3 c = mix(grass, forest, trees);
  n = normalize(vec3(n.x + bump.x, n.y, n.z + bump.y)); ao *= 1. - clamp(dip, 0., 1.) * .42;
  c = mix(c, vec3(.52, .48, .38), smoothstep(.62, .86, length(n.xz)) * .55);          // 石坡
  vec3 street = mix(vec3(.60, .565, .50), vec3(.70, .665, .60), n2);
  street *= .92 + .10 * step(.5, vnoise(p.xz * 5.3)) * smoothstep(.3, .1, px);
  c = mix(c, street, smoothstep(.015, .13, town + (n2 - .5) * .03));
  c = mix(c, vec3(.58, .56, .47), smoothstep(12., 4., h) * smoothstep(.55, .3, wood) * .72);                         // 填海地、岸邊：淺灰的地
  return c;
}
`

export const TERRAIN_VERT = /* glsl */ `
out vec3 vP; out float vWall;
uniform float uWall;
void main() {
  vec3 p = position;
  float up = max(p.y - .35, 0.);
  p.y = min(p.y, .35) + up * uRise;
  vP = p; vWall = uWall;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`

/** 深圳那邊：淡淡的平地 */
export const NORTH_VERT = /* glsl */ `out vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`
export const NORTH_FRAG = COMMON + LIGHT + GROUND + /* glsl */ `
in vec3 vP; out vec4 o;
void main() {
  float e = .6, h = fbm(vP.xz * .035); vec2 g = vec2(fbm((vP.xz + vec2(e, 0.)) * .035) - h, fbm((vP.xz + vec2(0., e)) * .035) - h) / e * 5.;
  vec3 c = plasterCol() * lightAt(vP, normalize(vec3(-g.x, 1., -g.y)), 1., .06);
  o = vec4(fogged(mix(c, uFog, .38), vP), 1.);
}`

export const TERRAIN_FRAG = COMMON + LIGHT + GROUND + /* glsl */ `
in vec3 vP; in float vWall; out vec4 o;
void main() {
  vec2 uv = mapUv(vP.xz);
  vec3 col;
  if (vWall > .5) {
    vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
    if (dot(n, uEye - vP) < 0.) n = -n;
    float lit = texture(uLit, uv).r;
    vec3 a = mix(plasterCol(), mix(vec3(.55, .50, .42), vec3(.55, .5, .42) * .3, uNight), lit * .8);
    float wet = smoothstep(.16, .0, vP.y);
    col = a * mix(1., .62, wet) * lightAt(vP, n, .55 + .4 * clamp(vP.y / .6, 0., 1.), .1);
  } else {
    vec2 g = vec2(slot(uRelief, uv, 0.), slot(uRelief, uv, 1.)) * 2. - 1.;
    g *= uRise * 1.02;
    vec3 n = normalize(vec3(g.x, sqrt(max(.03, 1. - dot(g, g))), g.y));
    float ao = slot(uRelief, uv, 2.), town = slot(uMask, uv, 0.), wood = slot(uMask, uv, 2.), sea = slot(uMask, uv, 1.);
    town *= town;
    vec4 L = texture(uLit, uv);
    float lake = smoothstep(.72, .9, sea);
    vec3 a = plasterCol();
    // 石膏上刻着的等高線：每 100 米一條，像真的建築模型
    float hm = (vP.y - .35) / 2.3 * 62.7 / max(uRise, .01), w = fwidth(hm) * .8 + .001;
    float line = (1. - smoothstep(w * .5, w * 1.6, abs(fract(hm / 100. + .5) - .5) * 100.)) * smoothstep(40., 90., hm) * smoothstep(60., 12., w);
    a *= 1. - line * .13 * (1. - L.r);
    vec3 real = a; if (L.r > .004) { vec3 n2 = n; float a2 = ao; real = landCol(vP, n2, uv, town, wood, a2); n = normalize(mix(n, n2, L.r)); ao = mix(ao, a2, L.r); }
    a = mix(a, mix(real, real * vec3(.20, .24, .36), uNight), L.r);
    vec3 water = mix(mix(vec3(.55, .62, .63), vec3(.10, .34, .42), L.r), vec3(.02, .05, .1), uNight);
    a = mix(a, water, lake);
    ao = mix(1., ao, .96);
    col = a * lightAt(vP, n, ao * ao * (1.55 - .55 * ao), .06);
    // 夜晚：街燈由樓腳往外漫
    vec3 lamp = vec3(1., .56, .22);
    col += uNight * lamp * a * L.g * 9. * (1. - lake);
    col += uNight * lamp * L.r * smoothstep(.12, .6, town) * (.05 + .22 * smoothstep(.62, .9, vnoise(vP.xz * 3.1)));
    if (lake > .01) { vec3 v = normalize(uEye - vP); float f = pow(clamp(1. - v.y, 0., 1.), 4.); col = mix(col, mix(uSky, uFog, .5), lake * f * .7); }
  }
  o = vec4(fogged(col, vP), 1.);
}`

/** 樓：每座是同一個形狀放大縮小。uPlace：每個地方亮了多少（0–1） */
export const RISE = /* glsl */ `
uniform sampler2D uPlace;
uniform vec4 uWave; // x、z、半徑、地方編號：蓋章之後顏色由那一點往外漫
float placeLit(float id, vec2 xz) {
  float v = texelFetch(uPlace, ivec2(int(id + .5), 0), 0).r;
  if (abs(uWave.w - id) < .5) v *= smoothstep(uWave.z, uWave.z - 5., distance(xz, uWave.xy));
  return v;
}
float wavePop(float id, vec2 xz) {
  if (abs(uWave.w - id) > .5) return 1.;
  float t = (uWave.z - distance(xz, uWave.xy)) / 14.;
  return t <= 0. || t >= 1. ? 1. : 1. + sin(t * 9.4) * .22 * (1. - t);
}
float grow(vec2 xz) { float d = distance(xz, uFocus.xz) / uReach; float t = clamp(uRise * 1.9 - min(d, 1.6) * .5, 0., 1.); float s = 1. - t; return 1. - s * s * s * (1. - 2.2 * t * s * 2.); }
`

export const BLD_VERT = COMMON + RISE + /* glsl */ `
in vec4 iA; // x、底、z、方向
in vec4 iB; // 闊、高、深、地方
in float part; // 1 = 天台上的機房（不跟高度拉長）
uniform float uKind;
out vec3 vP, vN, vL; out vec4 vI; out vec2 vF;
void main() {
  float lit = placeLit(iB.w, iA.xz), g = max(grow(iA.xz) * wavePop(iB.w, iA.xz), .001);
  float h = iB.y * g;
  vec3 q = position;
  vec3 s = vec3(q.x * iB.x, part > .5 ? h + q.y * min(.9, .22 + iB.y * .03) : q.y * h, q.z * iB.z);
  float c = cos(iA.w), k = sin(iA.w);
  vec3 n = normalize(vec3(normal.x / iB.x, normal.y, normal.z / iB.z));
  vP = vec3(iA.x + s.x * c - s.z * k, iA.y * 1. + s.y, iA.z + s.x * k + s.z * c);
  vP.y = .35 + (iA.y - .35) * uRise + s.y - (q.y < .01 && part < .5 ? .5 : 0.);
  vN = vec3(n.x * c - n.z * k, n.y, n.x * k + n.z * c);
  // 牆上的格：沿牆走多遠、離地多高
  float u = abs(normal.x) > abs(normal.z) ? s.z : s.x;
  vL = vec3(u, s.y, abs(normal.x) > abs(normal.z) ? iB.z : iB.x);
  vI = vec4(hash(iA.xz * 1.7), lit, h, part);
  vF = vec2(q.y, normal.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`

/** 牆：窗、玻璃反映天空、夜晚一格格亮（樓和地標共用） */
const WALL = /* glsl */ `
// 一條一條的窗：遠看自動變成平均的灰，不會閃
float stripe(float x, float duty) { float w = fwidth(x) + 1e-4; float a = fract(x); float s = smoothstep(0., w, a) * (1. - smoothstep(duty, duty + w, a)); return mix(s, duty, smoothstep(.35, .9, w)); }
vec3 glassSky(vec3 n, vec3 v, out float f) {
  f = .10 + .75 * pow(clamp(1. - dot(n, v), 0., 1.), 3.); vec3 rd = reflect(-v, n);
  return mix(uFog, uSky * 1.35, clamp(rd.y * 1.4 + .25, 0., 1.)) * mix(1., .5, uNight) + uSunCol * pow(max(dot(rd, uSun), 0.), 90.) * 3. * (1. - uNight);
}
// 近看一格一格亮；遠看幾格當一格，再遠就只剩柔和的一片光。每座樓有自己的疏密和光暗
vec3 nightWin(vec2 c, float r, vec2 nn, float office) {
  float w = max(fwidth(c.x), fwidth(c.y)), l0 = floor(max(0., log2(w * 2.4))), sz = exp2(l0), far = clamp(l0 * .42 + smoothstep(.2, .5, w) * .2, 0., .92);
  float own = fract(r * 37.7), duty = mix(.16, .56, own) * mix(1., 1.15, office), power = mix(.45, 1.25, fract(r * 91.3));
  vec2 id = floor(c / sz) + floor(r * 911.) + floor(nn * 3.) * 17.;
  if (office > .5) id.x = floor(id.x / 3.);                      // 寫字樓：一整段燈一齊開
  float q = hash(id), warm = hash(id + 41.3);
  vec2 f = fract(c / sz); float cellw = clamp(w / sz, 0., 1.), cw = min(cellw, .3);
  float shape = smoothstep(.10, .10 + cw, f.x) * (1. - smoothstep(.90 - cw, .90, f.x)) * smoothstep(.16, .16 + cw, f.y) * (1. - smoothstep(.86 - cw, .86, f.y));
  shape = mix(shape, .62, smoothstep(.34, .6, cellw));
  float on = mix(step(q, duty) * (.4 + 1.5 * hash(id + 7.7) * hash(id + 3.1)), duty * (.45 + .5 * q), far);
  vec3 home = warm < .66 ? vec3(1., .57, .24) : warm < .9 ? vec3(1., .80, .52) : vec3(.70, .86, 1.);
  vec3 desk = warm < .5 ? vec3(1., .84, .60) : warm < .85 ? vec3(.86, .93, 1.) : vec3(.55, .80, 1.);
  vec3 tint = mix(mix(home, desk, office), mix(vec3(1., .66, .36), vec3(.98, .88, .74), office), far * .8);
  return tint * on * shape * power;
}`

export const BLD_FRAG = COMMON + LIGHT + WALL + /* glsl */ `
uniform float uKind;
in vec3 vP, vN, vL; in vec4 vI; in vec2 vF; out vec4 o;
vec3 wallCol(float k, float r) {
  float s = fract(r * 7.31), t = fract(r * 19.7);
  if (uKind < 1.5) { // 住宅：香港的粉色、米色、淡綠、磚紅
    vec3 a = r < .20 ? vec3(.86, .80, .70) : r < .38 ? vec3(.84, .62, .53) : r < .52 ? vec3(.62, .74, .68) : r < .64 ? vec3(.90, .87, .82) : r < .75 ? vec3(.88, .74, .48) : r < .85 ? vec3(.66, .30, .22) : r < .93 ? vec3(.62, .70, .78) : vec3(.86, .56, .46);
    return a * (.88 + .2 * s);
  }
  if (uKind < 2.5) return t < .16 ? mix(vec3(.52, .42, .30), vec3(.66, .56, .42), s) : t < .34 ? mix(vec3(.24, .46, .45), vec3(.40, .60, .56), s) : t < .55 ? mix(vec3(.58, .62, .63), vec3(.74, .76, .75), s) : mix(vec3(.28, .43, .56), vec3(.44, .58, .68), s); // 玻璃商廈
  if (uKind < 3.5) { vec3 a = r < .3 ? vec3(.80, .74, .64) : r < .5 ? vec3(.74, .53, .43) : r < .66 ? vec3(.62, .69, .62) : r < .82 ? vec3(.86, .83, .78) : vec3(.70, .68, .66); return a * (.84 + .22 * s); }
  if (uKind < 4.5) return mix(vec3(.72, .71, .68), vec3(.84, .82, .78), s);
  return r < .6 ? vec3(.88, .84, .77) : r < .8 ? vec3(.84, .68, .56) : vec3(.76, .79, .76);
}
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vP);
  float r = vI.x, lit = vI.y, roof = step(.7, vF.y), side = 1. - roof;
  bool glass = uKind > 1.5 && uKind < 2.5;
  // 窗：一層 = 真的 3.3 米
  float fy = vL.y / .158, fx = (vL.x + vL.z * .5) / (glass ? .15 : .19);
  float rows = stripe(fy + .2, glass ? .80 : .5), cols = stripe(fx, glass ? .86 : .58);
  float win = rows * cols * side * step(vI.w, .5);
  if (uKind > 3.5) win *= .5;
  vec2 uv = mapUv(vP.xz);
  float g = slot(uRelief, uv, 2.);
  float up = clamp(vL.y / 7., 0., 1.);
  float ao = mix(mix(g * .85, .95, up), mix(.72, 1., clamp(vI.z / 9., 0., 1.)), roof);
  vec3 paper = mix(vec3(.80, .775, .73), vec3(.095, .13, .20), uNight);
  vec3 real = wallCol(uKind, r);
  vec3 roofC = mix(real * .9 + .06, vec3(.62, .61, .58), .55);
  vec3 a = mix(real, roofC, roof);
  vec3 pane = glass ? real * .55 : vec3(.20, .27, .33);
  a = mix(a, pane, win * (glass ? .75 : .72));
  a = mix(a, a * vec3(.17, .21, .30), uNight);
  a = mix(paper * (1. - win * .16), a, lit);
  // 邊邊受光：像真的模型一樣有一條亮線
  float edge = (1. - smoothstep(.0, .05, (vL.z * .5 - abs(vL.x)))) * side + (1. - smoothstep(.0, .06, vI.z - vL.y)) * side;
  a *= 1. + .10 * clamp(edge, 0., 1.) * (1. - uNight);
  vec3 col = a * lightAt(vP, n, ao, .04);
  if (glass) { float f; vec3 sky = glassSky(n, v, f); col = mix(col, sky, f * side * lit * mix(.75, .25, uNight)); }
  if (uNight > .01) {
    vec3 win = nightWin(vec2(fx, fy), r, n.xz, glass ? 1. : 0.) * side * step(vI.w, .5);
    if (r > .93 && glass) win *= fract(r * 57.) < .4 ? vec3(.35, .9, 1.7) : fract(r * 57.) < .7 ? vec3(1.2, .5, 1.) : vec3(.35, 1.2, 1.4);
    vec3 glow = win * 3.4 * lit + win * .05 * (1. - lit);
    // 有些商廈頂上有一圈燈
    if (glass && fract(r * 13.3) < .42) { vec3 h = fract(r * 57.) < .4 ? vec3(.25, .62, 1.) : fract(r * 57.) < .65 ? vec3(1., .82, .55) : fract(r * 57.) < .85 ? vec3(.95, .25, .45) : vec3(.25, 1., .75); glow += h * side * lit * smoothstep(.55, .0, vI.z - vL.y) * 1.5 * step(vI.w, .5); }
    glow += vec3(1., .55, .22) * lit * side * exp(-vL.y * .9) * .30;               // 樓腳的街燈
    // 高樓頂的紅燈
    if (vI.z > 8.2 && r > .45 && uKind < 2.5) glow += vec3(1., .12, .08) * roof * step(.5, vI.w) * (.4 + .6 * step(.5, fract(uTime * .35 + r * 9.))) * 1.6 * lit;
    col += glow * uNight;
  }
  o = vec4(fogged(col, vP), 1.);
}`

export const TREE_VERT = COMMON + RISE + /* glsl */ `
in vec4 iA; in vec4 blob; in float iP;
out vec3 vP, vN; out float vR, vH;
void main() {
  float lit = placeLit(iP, iA.xz), g = lit * wavePop(iP, iA.xz) * clamp(uRise * 2. - .9, 0., 1.);
  float a = hash(iA.xz) * 6.28, r = hash(iA.xz + blob.xy * 7.); mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a));
  vec2 at = m * blob.xy * iA.w * 1.25; vec2 uv = mapUv(iA.xz + at);
  vec2 sl = vec2(textureLod(uRelief, vec2(uv.x, uv.y / 3.), 0.).r, textureLod(uRelief, vec2(uv.x, (uv.y + 1.) / 3.), 0.).r) * 2. - 1.;
  float drop = -dot(sl, at) / sqrt(max(.12, 1. - dot(sl, sl))), s = blob.w * (.7 + .6 * r) * iA.w * g;
  vec3 q = position * vec3(1., .85 + r * .45, 1.) * s; q.xz = m * q.xz;
  vP = vec3(iA.x + at.x, .35 + (iA.y - .35 + drop) * uRise + s * .62, iA.z + at.y) + q;
  vN = normal; vN.xz = m * vN.xz; vR = r; vH = position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
export const TREE_FRAG = COMMON + LIGHT + /* glsl */ `
in vec3 vP, vN; in float vR, vH; out vec4 o;
void main() {
  vec3 n = normalize(vN);
  vec3 a = mix(vec3(.085, .195, .075), vec3(.235, .36, .125), vR * vR);
  a = mix(a, vec3(.40, .38, .13), step(.96, vR) * .55);
  a = mix(a, a * vec3(.24, .30, .46), uNight);
  float ao = slot(uRelief, mapUv(vP.xz), 2.) * (.5 + .5 * smoothstep(-.8, .6, vH));
  vec3 col = a * lightAt(vP, normalize(n + vec3(0., .25, 0.)), ao, .35);
  col += uNight * vec3(1., .56, .22) * a * texture(uLit, mapUv(vP.xz)).g * 7.;
  o = vec4(fogged(col, vP), 1.);
}`

/** 地標、船、橋：顏色寫在頂點上（a = 夜晚自己發多少光） */
export const SOLID_VERT = COMMON + RISE + /* glsl */ `
in vec4 color; in float place;
uniform float uFree;
out vec3 vP, vN; out vec4 vC; out float vLitAmt, vHgt;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vP = w.xyz;
  vLitAmt = uFree > .5 ? 1. : placeLit(place, w.xz);
  if (uFree < .5) vP.y = .35 + (vP.y - .35) * mix(.0, 1., clamp(grow(w.xz), 0., 1.2));
  vN = mat3(modelMatrix) * normal; vC = color; vHgt = position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
export const SOLID_FRAG = COMMON + LIGHT + WALL + /* glsl */ `
in vec3 vP, vN; in vec4 vC; in float vLitAmt, vHgt; out vec4 o;
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vP);
  float lit = vLitAmt, side = 1. - step(.75, abs(n.y)), fac = step(1.5, vC.a), neon = step(2.5, vC.a);
  vec2 c = vec2(dot(vP.xz, normalize(vec2(n.z, -n.x) + 1e-5)) / .17, vHgt / .158);
  float win = stripe(c.y + .2, .8) * stripe(c.x, .84) * fac * side;
  vec3 paper = mix(vec3(.82, .795, .75), vec3(.105, .145, .22), uNight) * (1. - win * .14);
  vec3 a = vC.rgb * mix(1., .52, win);
  a = mix(paper, mix(a, a * vec3(.20, .24, .34), uNight), lit);
  float ao = mix(slot(uRelief, mapUv(vP.xz), 2.), 1., clamp((vP.y - .4) / 6., .35, 1.));
  vec3 col = a * lightAt(vP, n, ao, .05);
  if (fac > .5) { float f; vec3 sky = glassSky(n, v, f); col = mix(col, sky, f * side * lit * mix(.8, .25, uNight)); }
  if (uNight > .01) {
    vec3 g = vC.rgb * vC.a * 1.9 * (1. - fac);
    if (fac > .5) {
      g = nightWin(c, .02 + .9 * step(.5, fract(vC.r * 97.)), n.xz, 1.) * side * 2.4;
      if (neon > .5) { float b = vHgt * .55 - uTime * .12; vec3 h = .55 + .45 * cos(6.283 * (b * .16 + vec3(0., .33, .67))); g = g * .25 + h * h * side * stripe(vHgt * 1.35, .42) * 1.7; }
    }
    col += uNight * g * lit;
  }
  o = vec4(fogged(col, vP), 1.);
}`

export const SEA_VERT = /* glsl */ `
out vec3 vP;
void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`
export const SEA_FRAG = COMMON + LIGHT + /* glsl */ `
uniform sampler2D uMirror, uWaves; uniform mat4 uMirrorMat; uniform float uMirrorOn; uniform vec4 uBoat[8]; uniform vec2 uBoatK[8];
in vec3 vP; out vec4 o;
void main() {
  vec2 uv = mapUv(vP.xz); float inside = inMap(uv);
  float shore = slot(uMask, uv, 1.) / .48 * inside;            // 0 = 大海，1 = 岸邊
  float dist = length(uEye - vP), t = uTime;
  vec2 q = vP.xz;
  vec3 w1 = texture(uWaves, q * .045 + vec2(t * .006, t * .004)).xyz * 2. - 1.;
  vec3 w2 = texture(uWaves, q * .017 - vec2(t * .003, -t * .0035)).xyz * 2. - 1.;
  vec3 w3 = texture(uWaves, q * .16 + vec2(-t * .012, t * .010)).xyz * 2. - 1.;
  vec2 s = (w1.xy * .5 + w2.xy * .5 + w3.xy * .35);
  vec3 n = normalize(vec3(s.x * .085, 1., s.y * .085));
  vec3 v = normalize(uEye - vP);
  vec3 deep = vec3(.022, .205, .275), mid = vec3(.05, .36, .42), pale = vec3(.42, .72, .70);
  float soft = fbm(q * .02);
  vec3 c = mix(deep * (.85 + .4 * soft), mid, smoothstep(.05, .55, shore));
  c = mix(c, pale, smoothstep(.55, 1.05, shore) * .85);
  c = mix(c, vec3(.004, .016, .040) + vec3(.004, .014, .022) * shore, uNight);
  float ao = mix(1., slot(uRelief, uv, 2.), inside);
  vec3 col = c * lightAt(vP, n, ao, .3);
  // 倒影
  float fres = .035 + .965 * pow(clamp(1. - dot(n, v), 0., 1.), 5.);
  vec3 sky = mix(mix(uSky * .9, uFog, .55), vec3(.012, .03, .075), uNight);
  vec4 m = uMirrorMat * vec4(vP, 1.); vec2 mq = m.xy / m.w * .5 + .5; float rough = clamp(9. / dist, .03, .16);
  vec2 e = vec2(s.x * .10, s.y * .55 + w3.y * .25) * rough;   // 倒影已經上下拉長過（engine 的 reflect），這裏只加波紋
  vec3 mir = (texture(uMirror, clamp(mq + e, .002, .998)).rgb * 2. + texture(uMirror, clamp(mq + e * 1.9 + vec2(0., .012), .002, .998)).rgb + texture(uMirror, clamp(mq - e * .8 - vec2(0., .012), .002, .998)).rgb) * .25;
  vec3 re = mix(sky, mir, uMirrorOn);
  float k = clamp(fres * 1.9 + mix(.055, .30, uNight), 0., .9);
  col = mix(col, re, k);
  // 碎浪反光
  // 一層柔光，加上很細的閃點（以前只有一層粗的，逆光時像一地碎紙）
  vec3 hv = normalize(v + uSun), gn = normalize(vec3(s.x * .14, 1., s.y * .14));
  vec3 w4 = texture(uWaves, q * vec2(.62, .74) + vec2(t * .020, -t * .017)).xyz * 2. - 1., w5 = texture(uWaves, q * .37 - vec2(t * .013, t * .011)).xyz * 2. - 1.;
  vec3 fn = normalize(vec3(s.x * .16 + w4.x * .20 + w5.x * .14, 1., s.y * .16 + w4.y * .20 + w5.y * .14));
  float glint = pow(clamp(dot(gn, hv), 0., 1.), 46.) * .16 + pow(clamp(dot(fn, hv), 0., 1.), 620.) * .85 * smoothstep(420., 60., dist);
  col += uSunCol * glint * mix(1., .10, uNight) * shadow(vP, vec3(0., 1., 0.));
  // 岸邊一圈圈的浪
  float ring = sin(shore * 34. - t * .55 + w1.x * 1.6) * .5 + .5;
  col += (1. - uNight * .85) * vec3(.9, .96, .95) * pow(ring, 9.) * smoothstep(.55, .92, shore) * .16;
  col += (1. - uNight * .9) * vec3(1.) * smoothstep(.93, 1.02, shore + w1.y * .03) * .28;
  // 船尾的浪
  float foam = 0.;
  for (int i = 0; i < 8; i++) {
    vec2 r = q - uBoat[i].xy; float L = uBoatK[i].x, back = -dot(r, uBoat[i].zw) - L * .3, side = abs(r.x * uBoat[i].w - r.y * uBoat[i].z);
    if (back < 0. || back > L * 5. || side > L * 2.) continue;
    float fade = (1. - back / (L * 5.)) * smoothstep(0., .15 * L, back) * uBoatK[i].y;
    foam += fade * fade * (smoothstep(.10 * L, .0, abs(side - back * .24 - .05 * L)) * .8 + smoothstep(.16 * L + back * .05, 0., side) * .55) * (.7 + .5 * w3.x);
  }
  col += clamp(foam, 0., 1.) * mix(vec3(.62, .70, .70), vec3(.05, .08, .13), uNight);
  // 夜晚：岸邊的燈光化在水裏
  vec3 g = texture(uLit, uv + s * .004).rgb;
  col += uNight * vec3(1., .52, .2) * g.g * inside * (.35 + 1.5 * smoothstep(.0, .5, w3.x + w1.x)) * .55;
  o = vec4(fogged(col, vP), 1.);
}`

export const CLOUD_VERT = COMMON + /* glsl */ `
in vec4 iA; in vec2 iB;
uniform float uCloud; out vec3 vP, vN;
void main() {
  vec3 c = iA.xyz; c.x += sin(uTime * .012 + iB.x) * 6.;
  // 推近、拉遠時雲慢慢縮細到沒有（不用網點淡出：看得出一格格）
  float k = uCloud * iB.y; k = k * (2. - k);
  vP = c + position * vec3(1., .78, 1.) * iA.w * k; vN = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`
export const CLOUD_FRAG = COMMON + /* glsl */ `
in vec3 vP, vN; out vec4 o;
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vP);
  float d = dot(n, uSun) * .5 + .5;
  vec3 col = mix(vec3(.70, .78, .86), vec3(1.06, 1.03, .98), smoothstep(.25, .85, d * .7 + n.y * .3 + .1));
  col = mix(col, vec3(.030, .050, .095) * (.6 + .8 * d), uNight);
  o = vec4(col, smoothstep(.05, .75, dot(n, v)) * .92);
}`

/** 影子圖：只要深度 */
export const DEPTH_FRAG = /* glsl */ `precision highp float; out vec4 o; void main() { o = vec4(1.); }`

export const QUAD_VERT = /* glsl */ `out vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`

/** 哪裏亮了（r）、街燈往外漫（g） */
export const LIT_FRAG = /* glsl */ `
precision highp float; precision highp int;
uniform sampler2D uId, uPlace, uMask; uniform vec4 uWave; uniform vec2 uIdSize;
in vec2 vUv; out vec4 o;
float one(ivec2 p) {
  p = clamp(p, ivec2(0), ivec2(uIdSize) - 1);
  int id = int(texelFetch(uId, p, 0).r * 255. + .5);
  if (id == 0) return -1.;
  float v = texelFetch(uPlace, ivec2(id, 0), 0).r;
  if (abs(uWave.w - float(id)) < .5) { vec2 xz = (vec2(p) + .5) / uIdSize * vec2(1000., 733.) - vec2(500., 366.5); v *= smoothstep(uWave.z, uWave.z - 5., distance(xz, uWave.xy)); }
  return v;
}
void main() {
  vec2 uv = vec2(vUv.x, vUv.y), q = uv * uIdSize; ivec2 c = ivec2(q);
  float s = 0., n = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { float v = one(c + ivec2(i, j)); if (v >= 0.) { s += v; n += 1.; } }
  float lit = n > 0. ? s / n : 0.;
  float town = texture(uMask, vec2(uv.x, (clamp(uv.y, .0015, .9985)) / 3.)).r;
  o = vec4(lit, lit * town * town, 0., 1.);
}`

export const BLUR_FRAG = /* glsl */ `
precision highp float; uniform sampler2D uTex; uniform vec2 uStep; uniform vec4 uKeep; in vec2 vUv; out vec4 o;
void main() {
  vec4 s = texture(uTex, vUv) * .1964;
  s += (texture(uTex, vUv + uStep * 1.411) + texture(uTex, vUv - uStep * 1.411)) * .2969;
  s += (texture(uTex, vUv + uStep * 3.294) + texture(uTex, vUv - uStep * 3.294)) * .0945;
  s += (texture(uTex, vUv + uStep * 5.176) + texture(uTex, vUv - uStep * 5.176)) * .0104;
  o = mix(s, texture(uTex, vUv), uKeep);
}`

export const BRIGHT_FRAG = /* glsl */ `
precision highp float; uniform sampler2D uTex; uniform float uCut; in vec2 vUv; out vec4 o;
void main() { vec3 c = min(texture(uTex, vUv).rgb, vec3(6.)); float l = max(c.r, max(c.g, c.b)); o = vec4(c * smoothstep(uCut, uCut * 2., l), 1.); }`

export const FINAL_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uTex, uHalf, uQuarter, uBloom; uniform float uNight, uTilt, uShow, uFocusY; uniform vec3 uPaper;
in vec2 vUv; out vec4 o;
vec3 neutral(vec3 c) { float x = min(c.r, min(c.g, c.b)), off = x < .08 ? x - 6.25 * x * x : .04; c -= off; float p = max(c.r, max(c.g, c.b)); const float s = .76; if (p < s) return c; float d = 1. - s, np = 1. - d * d / (p + d - s); c *= np / p; float g = 1. - 1. / (.15 * (p - np) + 1.); return mix(c, vec3(np), g); }
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float d = vUv.y - uFocusY, t = (d > 0. ? smoothstep(.17, .52, d) : smoothstep(.22, .62, -d)) * uTilt;
  c = mix(c, texture(uHalf, vUv).rgb, smoothstep(0., .5, t));
  c = mix(c, texture(uQuarter, vUv).rgb, smoothstep(.45, 1., t));
  c += texture(uBloom, vUv).rgb * mix(.10, .62, uNight);
  vec2 q = vUv - .5; c *= 1. - dot(q, q) * mix(.16, .55, uNight);
  c = neutral(c * mix(1.06, 1.25, uNight));
  c = mix(uPaper, c, uShow);
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
  o = vec4(c, 1.);
}`

/** 天：地平線跟霧同色，往上漸深；夜晚有星和月 */
export const SKY_VERT = /* glsl */ `
uniform mat4 uRay; out vec3 vD;
void main() { vec4 a = uRay * vec4(position.xy, 1., 1.); vD = a.xyz / a.w; gl_Position = vec4(position.xy, 1., 1.); }`
export const SKY_FRAG = COMMON + /* glsl */ `
in vec3 vD; out vec4 o;
void main() {
  vec3 d = normalize(vD - uEye); float h = max(d.y, 0.);
  vec3 top = mix(vec3(.16, .42, .66), vec3(.004, .012, .04), uNight);
  vec3 c = mix(uHaze, top, 1. - exp(-h * 3.2));
  if (d.y > 0.) {
    vec2 q = d.xz / (d.y + .09);
    float cl = smoothstep(.50, .78, fbm(q * 1.1 + uTime * .004)) * smoothstep(0., .10, d.y);
    c = mix(c, mix(vec3(.98, .97, .95), vec3(.03, .05, .10), uNight), cl * .75);
    if (uNight > .01) {
      vec2 g = q * 34.; vec2 i = floor(g), f = fract(g) - .5; float s = hash(i);
      c += uNight * step(.955, s) * smoothstep(.16, .0, length(f - (vec2(hash(i + 3.), hash(i + 5.)) - .5) * .6)) * (.35 + .65 * hash(i + 9.)) * smoothstep(.03, .2, d.y) * (1. - cl) * vec3(.8, .88, 1.);
      vec3 md = normalize(vec3(.42, .20, -.88)); float m = dot(d, md);
      c += uNight * (smoothstep(.99955, .9997, m) * vec3(1.5, 1.42, 1.2) + pow(max(m, 0.), 900.) * .25 * vec3(.7, .8, 1.));
    }
  }
  o = vec4(c, 1.);
}`
