// 檢查代碼的分層有沒有被打亂（npm run check、npm run build 都會先跑它）。
// 目的：每個功能可以獨立修改，不會「牽一髮動全身」。規則：
//   1. src/lib（數據、規則、計算）不可以 import 畫面（src/components、src/pages）
//   2. src/components（共用的畫面零件）不可以 import 頁面（src/pages）
//   3. catalog.ts（靜態資料：景點、區、地方）只可以 import 數據檔和型別，不可以碰手機裏的章 / 點亮記錄 / 測試模式
//   4. 模塊之間不可以互相循環 import（A 用 B、B 又用 A）
// 分層和每個檔案管甚麼，見 docs/ENGINEERING.md「代碼分層」。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(root, 'src')
const rel = (f) => path.relative(root, f).split(path.sep).join('/')

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    return e.isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(e.name) && !e.name.endsWith('.d.ts') ? [p] : []
  })
}

function resolve(from, spec) {
  if (!spec.startsWith('.')) return null // 外部套件（react 等）不管
  const base = path.resolve(path.dirname(from), spec)
  for (const c of [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts'), path.join(base, 'index.tsx')])
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c
  return base // .json、.css 之類
}

const files = walk(SRC)
const graph = new Map()
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8')
  // 只看真的會載入的 import（import type 不算：型別不會造成循環載入）
  const specs = [...text.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1])
  graph.set(f, specs.map((s) => resolve(f, s)).filter(Boolean))
}

const errors = []
const layer = (f) => (rel(f).startsWith('src/lib/') ? 'lib' : rel(f).startsWith('src/components/') ? 'components' : rel(f).startsWith('src/pages/') ? 'pages' : 'app')
for (const [f, deps] of graph) {
  for (const d of deps) {
    const a = layer(f)
    const b = layer(d)
    if (a === 'lib' && (b === 'components' || b === 'pages')) errors.push(`${rel(f)} → ${rel(d)}：lib 不可以用畫面`)
    if (a === 'components' && b === 'pages') errors.push(`${rel(f)} → ${rel(d)}：共用零件不可以用頁面`)
    if (rel(f) === 'src/lib/catalog.ts' && /src\/lib\/(stamps|lit|testMode|db|progress)\.ts$/.test(rel(d)))
      errors.push(`${rel(f)} → ${rel(d)}：靜態資料不可以碰手機裏的數據`)
  }
}

// 循環 import
const seen = new Set()
const stack = []
const onStack = new Set()
function dfs(f) {
  seen.add(f)
  stack.push(f)
  onStack.add(f)
  for (const d of graph.get(f) ?? []) {
    if (!graph.has(d)) continue
    if (onStack.has(d)) errors.push('循環 import：' + [...stack.slice(stack.indexOf(d)), d].map(rel).join(' → '))
    else if (!seen.has(d)) dfs(d)
  }
  stack.pop()
  onStack.delete(f)
}
for (const f of graph.keys()) if (!seen.has(f)) dfs(f)

if (errors.length) {
  console.error(`代碼分層檢查失敗（${errors.length} 個問題）：\n- ` + errors.join('\n- '))
  process.exit(1)
}
console.log(`代碼分層檢查通過：${files.length} 個檔案`)
