import { spawn } from 'node:child_process'
import { mkdir, rm, symlink, writeFile, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const root = resolve('.')
function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, stdio: 'inherit' })
    child.on('error', reject); child.on('exit', code => code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)))
  })
}
await run(process.execPath, ['scripts/create-icon.mjs'])
await run(process.execPath, ['node_modules/electron-builder/cli.js', '--mac', '--dir', '--publish', 'never'])
const architecture = process.arch, app = join(root, 'release', `mac${architecture === 'arm64' ? '-arm64' : ''}`, '像素工坊.app')
await stat(app)
const staging = join(root, 'release', '.dmg-source')
await rm(staging, { recursive: true, force: true }); await mkdir(staging, { recursive: true })
await run('ditto', [app, join(staging, '像素工坊.app')])
await symlink('/Applications', join(staging, 'Applications'))
await writeFile(join(staging, '安装说明.txt'), '将「像素工坊.app」拖入 Applications 文件夹即可安装。\n本地构建未经过 Apple 公证；首次打开可在 Finder 中右键应用，选择「打开」。\n')
const base = `像素工坊-1.0.0-${architecture}`
const zip = join(root, 'release', `${base}-mac.zip`), dmg = join(root, 'release', `${base}.dmg`)
await rm(zip, { force: true }); await rm(dmg, { force: true })
await run('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', app, zip])
// Build directly from the staged folder; no mounted volume customization.
await run('hdiutil', ['create', '-fs', 'HFS+', '-volname', '像素工坊', '-srcfolder', staging, '-format', 'UDZO', '-ov', dmg])
await rm(staging, { recursive: true, force: true })
console.log(`Ready: ${zip}\nReady: ${dmg}`)
