import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// 发布一致性校验：防止“升了版本号但 APK 里还是旧前端”的问题再次发生。
// 1) package.json 的 version 必须与 android/app/build.gradle 的 versionName 一致；
// 2) 当前 dist 的前端产物里必须已经包含这个版本号（即打包 APK 之前确实重新 build 过）。

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const version = String(pkg.version || '').trim()
if (!version) {
  console.error('[version-check] package.json 缺少 version')
  process.exit(1)
}

const gradlePath = join(root, 'android', 'app', 'build.gradle')
const gradle = readFileSync(gradlePath, 'utf8')
const match = gradle.match(/versionName\s+["']([^"']+)["']/)
const gradleVersion = match ? match[1] : ''
if (gradleVersion !== version) {
  console.error(`[version-check] 版本不一致：package.json=${version}，android/app/build.gradle=${gradleVersion || '(未找到)'}`)
  console.error('[version-check] 请同步升级两处版本号后再构建。')
  process.exit(1)
}

const distDir = join(root, 'dist')
if (!existsSync(distDir)) {
  console.error('[version-check] 未找到 dist，请先执行 npm run build')
  process.exit(1)
}

const assetsDir = join(distDir, 'assets')
const bundles = existsSync(assetsDir)
  ? readdirSync(assetsDir).filter((name) => /^index-.*\.js$/.test(name))
  : []
if (bundles.length === 0) {
  console.error('[version-check] dist/assets 下没有找到入口 bundle')
  process.exit(1)
}

// Vite 压缩后版本字符串可能用单引号、双引号或反引号包裹，三种都认。
const quoted = (value) => [`"${value}"`, `'${value}'`, '`' + value + '`']
const embedded = bundles.some((name) => {
  const code = readFileSync(join(assetsDir, name), 'utf8')
  return quoted(version).some((needle) => code.includes(needle))
})
if (!embedded) {
  console.error(`[version-check] dist 的前端产物中没有找到当前版本号 ${version}（很可能是没重新 build 就打包了，APK 里的“关于”会显示旧版本）。`)
  console.error('[version-check] 请先执行 npm run build（或 npm run android:sync）再打包 APK。')
  process.exit(1)
}

console.log(`[version-check] OK：package.json / build.gradle / dist 前端产物均为 ${version}`)
