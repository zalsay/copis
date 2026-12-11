import { chmod, copyFile, lstat, mkdir, open, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { createHash } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { createGunzip } from 'node:zlib'
import type { FunctionalModuleFormat } from '@copis/shared'

const ARCHIVE_PAYLOAD_FILE = '.artifact.tar.gz'
const MAX_ARCHIVE_UNPACKED_BYTES = 512 * 1024 * 1024

/** DSH 和助理运行时包含完整的 Node 依赖，分别使用较大的解包预算。 */
export function getFunctionalModuleArchiveLimit(name: string): number {
  if (name === 'bot-runtime') return 3 * 1024 * 1024 * 1024
  return name === 'dsh' ? 1536 * 1024 * 1024 : MAX_ARCHIVE_UNPACKED_BYTES
}
const TAR_TYPE_PAX_GLOBAL_EXTENDED_HEADER = 'g'.charCodeAt(0)
const TAR_TYPE_PAX_EXTENDED_HEADER = 'x'.charCodeAt(0)
const TAR_TYPE_SYMLINK = '2'.charCodeAt(0)

export interface FunctionalModulePackage {
  name: string
  version: string
  sha256: string
  size: number
  format: FunctionalModuleFormat
  entrypoint: string
  required: boolean
}

interface FunctionalModuleCacheMetadata {
  package: FunctionalModulePackage
  files: string[]
}

interface ActiveFunctionalModuleMetadata extends FunctionalModulePackage {
  versionDir: string
}

interface ActiveFunctionalModulesFile {
  modules: Record<string, ActiveFunctionalModuleMetadata>
}

export interface ActiveFunctionalModule extends FunctionalModulePackage {
  path: string
}

export interface FunctionalModulePaths {
  rootDir: string
  cacheDir: string
  versionsDir: string
  downloadsDir: string
  activeFile: string
}

export function getFunctionalModulePaths(rootDir: string): FunctionalModulePaths {
  const normalizedRoot = resolve(rootDir)
  return {
    rootDir: normalizedRoot,
    cacheDir: join(normalizedRoot, 'cache'),
    versionsDir: join(normalizedRoot, 'versions'),
    downloadsDir: join(normalizedRoot, 'downloads'),
    activeFile: join(normalizedRoot, 'active.json'),
  }
}

export function moduleCacheComplete(
  paths: FunctionalModulePaths,
  packageInfo: FunctionalModulePackage,
): boolean {
  try {
    validateModulePackage(packageInfo)
    const dir = moduleCacheDir(paths, packageInfo)
    if (!existsSync(join(dir, '.complete')) || !existsSync(join(dir, 'payload'))) return false

    const metadata = JSON.parse(readFileSync(join(dir, 'module.json'), 'utf-8')) as FunctionalModuleCacheMetadata
    return metadata.package.name === packageInfo.name
      && metadata.package.version === packageInfo.version
      && metadata.package.sha256.toLowerCase() === packageInfo.sha256.toLowerCase()
      && metadata.package.size === packageInfo.size
      && metadata.package.format === packageInfo.format
      && metadata.package.entrypoint === packageInfo.entrypoint
      && metadata.package.required === packageInfo.required
      && metadata.files.includes(moduleCachePayloadName(packageInfo))
      && existsSync(join(dir, 'payload', moduleCachePayloadName(packageInfo)))
  } catch {
    return false
  }
}

export async function cacheFunctionalModule(
  paths: FunctionalModulePaths,
  packageInfo: FunctionalModulePackage,
  sourcePath: string,
): Promise<string> {
  validateModulePackage(packageInfo)
  const source = resolve(sourcePath)
  const sourceStats = await stat(source).catch(() => undefined)
  if (!sourceStats?.isFile()) throw new Error(`模块源文件不存在: ${source}`)

  const targetDir = moduleCacheDir(paths, packageInfo)
  const payloadPath = join(targetDir, 'payload', moduleCachePayloadName(packageInfo))
  if (moduleCacheComplete(paths, packageInfo)) return payloadPath

  const temporaryDir = join(
    dirname(targetDir),
    `.${packageInfo.sha256}.${process.pid}.${Date.now()}.tmp`,
  )
  await rm(temporaryDir, { recursive: true, force: true })

  try {
    const temporaryPayloadPath = join(temporaryDir, 'payload', moduleCachePayloadName(packageInfo))
    await mkdir(dirname(temporaryPayloadPath), { recursive: true })
    await copyFile(source, temporaryPayloadPath)
    if (packageInfo.format === 'binary') await markExecutable(temporaryPayloadPath)
    await writeFile(
      join(temporaryDir, 'module.json'),
      JSON.stringify({ package: packageInfo, files: [moduleCachePayloadName(packageInfo)] } satisfies FunctionalModuleCacheMetadata, null, 2),
      'utf-8',
    )
    await writeFile(join(temporaryDir, '.complete'), 'complete\n', 'utf-8')
    await mkdir(dirname(targetDir), { recursive: true })

    if (existsSync(targetDir)) {
      if (moduleCacheComplete(paths, packageInfo)) return payloadPath
      await rm(targetDir, { recursive: true, force: true })
    }
    await rename(temporaryDir, targetDir)
  } catch (error) {
    if (moduleCacheComplete(paths, packageInfo)) return payloadPath
    throw new Error(`写入功能模块缓存失败: ${packageInfo.name}`, { cause: error })
  } finally {
    await rm(temporaryDir, { recursive: true, force: true })
  }

  return payloadPath
}

export async function assembleFunctionalModule(
  paths: FunctionalModulePaths,
  packageInfo: FunctionalModulePackage,
  onExtractProgress?: (fraction: number) => void,
  validateContents?: (dir: string) => boolean,
): Promise<string> {
  validateModulePackage(packageInfo)
  if (!moduleCacheComplete(paths, packageInfo)) {
    throw new Error(`功能模块缓存不完整: ${packageInfo.name}`)
  }

  const sourcePath = join(moduleCacheDir(paths, packageInfo), 'payload', moduleCachePayloadName(packageInfo))
  const versionDir = moduleVersionDir(paths, packageInfo)
  const complete = () => moduleVersionComplete(versionDir, packageInfo) && (!validateContents || validateContents(versionDir))
  if (complete()) return versionDir

  const temporaryDir = join(
    dirname(versionDir),
    `.${packageInfo.version}-${packageInfo.sha256}.${process.pid}.${Date.now()}.tmp`,
  )
  await rm(temporaryDir, { recursive: true, force: true })

  try {
    const temporaryPath = join(temporaryDir, packageInfo.entrypoint)
    if (packageInfo.format === 'binary') {
      await mkdir(dirname(temporaryPath), { recursive: true })
      await copyFile(sourcePath, temporaryPath)
    } else {
      await extractTarGz(sourcePath, temporaryDir, getFunctionalModuleArchiveLimit(packageInfo.name), onExtractProgress, validateContents ? packageInfo : undefined)
    }
    if (!existsSync(temporaryPath)) {
      throw new Error(`归档模块缺少入口文件: ${packageInfo.entrypoint}`)
    }
    if (validateContents && !validateContents(temporaryDir)) throw new Error('模块内容与运行时版本不匹配')
    await markExecutable(temporaryPath)
    await writeFile(
      join(temporaryDir, 'module-lock.json'),
      JSON.stringify({ package: packageInfo }, null, 2),
      'utf-8',
    )
    await writeFile(join(temporaryDir, '.complete'), 'complete\n', 'utf-8')
    await mkdir(dirname(versionDir), { recursive: true })

    if (existsSync(versionDir)) {
      if (complete()) return versionDir
      await rm(versionDir, { recursive: true, force: true })
    }
    await rename(temporaryDir, versionDir)
  } catch (error) {
    if (complete()) return versionDir
    const detail = error instanceof Error ? `: ${error.message}` : `: ${String(error)}`
    throw new Error(`组装功能模块版本失败: ${packageInfo.name}${detail}`, { cause: error })
  } finally {
    await rm(temporaryDir, { recursive: true, force: true })
  }

  return versionDir
}

export async function activateFunctionalModule(
  paths: FunctionalModulePaths,
  packageInfo: FunctionalModulePackage,
  versionDir: string,
): Promise<void> {
  validateModulePackage(packageInfo)
  const normalizedVersionDir = resolve(versionDir)
  if (!isPathWithin(paths.versionsDir, normalizedVersionDir)) {
    throw new Error(`功能模块版本目录不在受管路径内: ${versionDir}`)
  }
  if (!moduleVersionComplete(normalizedVersionDir, packageInfo)) {
    throw new Error(`不能激活未完成的功能模块版本: ${packageInfo.name}`)
  }

  const current = readActiveFile(paths)
  const versionDirRelative = relative(paths.rootDir, normalizedVersionDir).split(sep).join('/')
  const next: ActiveFunctionalModulesFile = {
    modules: {
      ...current.modules,
      [packageInfo.name]: {
        ...packageInfo,
        versionDir: versionDirRelative,
      },
    },
  }
  writeJsonAtomically(paths.activeFile, next)
}

/** 将一个已经完成的旧版本重新写回 active 指针，用于更新失败后的恢复。 */
export async function restoreFunctionalModule(
  paths: FunctionalModulePaths,
  active: ActiveFunctionalModule,
): Promise<void> {
  const packageInfo: FunctionalModulePackage = {
    name: active.name,
    version: active.version,
    sha256: active.sha256,
    size: active.size,
    format: active.format,
    entrypoint: active.entrypoint,
    required: active.required,
  }
  await activateFunctionalModule(paths, packageInfo, moduleVersionDir(paths, packageInfo))
}

export async function deactivateFunctionalModule(
  paths: FunctionalModulePaths,
  name: string,
): Promise<void> {
  const current = readActiveFile(paths)
  if (!(name in current.modules)) return
  const modules = { ...current.modules }
  delete modules[name]
  writeJsonAtomically(paths.activeFile, { modules } satisfies ActiveFunctionalModulesFile)
}

/** 只判断 active 中是否有记录，用于区分未安装与无法通过完整性检查的安装。 */
export function hasActiveFunctionalModuleRecord(paths: FunctionalModulePaths, name: string): boolean {
  return Boolean(readActiveFile(paths).modules[name])
}

export function readActiveFunctionalModule(
  paths: FunctionalModulePaths,
  name: string,
): ActiveFunctionalModule | undefined {
  const record = readActiveFile(paths).modules[name]
  if (!record) return undefined

  try {
    validateModulePackage(record)
    if (record.name !== name) return undefined
    const versionDir = resolve(paths.rootDir, record.versionDir)
    if (!isPathWithin(paths.rootDir, versionDir) || !isPathWithin(paths.versionsDir, versionDir)) return undefined
    if (!moduleVersionComplete(versionDir, record)) return undefined
    return {
      ...record,
      path: join(versionDir, record.entrypoint),
    }
  } catch {
    return undefined
  }
}

export function readActiveFunctionalModules(
  rootDir: string,
): Record<string, ActiveFunctionalModule> {
  const paths = getFunctionalModulePaths(rootDir)
  const active: Record<string, ActiveFunctionalModule> = {}
  for (const name of Object.keys(readActiveFile(paths).modules)) {
    const item = readActiveFunctionalModule(paths, name)
    if (item) active[name] = item
  }
  return active
}

export function moduleCacheDir(
  paths: FunctionalModulePaths,
  packageInfo: FunctionalModulePackage,
): string {
  return join(paths.cacheDir, packageInfo.name, packageInfo.sha256.toLowerCase())
}

export function moduleVersionDir(
  paths: FunctionalModulePaths,
  packageInfo: FunctionalModulePackage,
): string {
  return join(paths.versionsDir, packageInfo.name, `${packageInfo.version}-${packageInfo.sha256.toLowerCase()}`)
}

function moduleVersionComplete(versionDir: string, packageInfo: FunctionalModulePackage): boolean {
  if (!existsSync(join(versionDir, '.complete')) || !existsSync(join(versionDir, 'module-lock.json'))) return false
  try {
    const lock = JSON.parse(readFileSync(join(versionDir, 'module-lock.json'), 'utf-8')) as { package?: FunctionalModulePackage }
    return lock.package?.name === packageInfo.name
      && lock.package.version === packageInfo.version
      && lock.package.sha256.toLowerCase() === packageInfo.sha256.toLowerCase()
      && lock.package.size === packageInfo.size
      && lock.package.format === packageInfo.format
      && lock.package.entrypoint === packageInfo.entrypoint
      && lock.package.required === packageInfo.required
      && existsSync(join(versionDir, packageInfo.entrypoint))
  } catch {
    return false
  }
}

function readActiveFile(paths: FunctionalModulePaths): ActiveFunctionalModulesFile {
  if (!existsSync(paths.activeFile)) return { modules: {} }
  try {
    const value = JSON.parse(readFileSync(paths.activeFile, 'utf-8')) as Partial<ActiveFunctionalModulesFile>
    return value.modules && typeof value.modules === 'object' ? { modules: value.modules } : { modules: {} }
  } catch {
    return { modules: {} }
  }
}

/** 主进程中同步完成 active 指针的读改写，避免同时安装不同组件时丢失记录。 */
function writeJsonAtomically(path: string, value: unknown): void {
  const temporaryPath = `${path}.${process.pid}.${Date.now()}.tmp`
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(temporaryPath, JSON.stringify(value, null, 2), 'utf-8')
  try {
    renameSync(temporaryPath, path)
  } catch (error) {
    const backupPath = `${path}.${process.pid}.backup`
    try {
      if (existsSync(path)) renameSync(path, backupPath)
      renameSync(temporaryPath, path)
      rmSync(backupPath, { force: true })
    } catch (replaceError) {
      if (existsSync(backupPath) && !existsSync(path)) renameSync(backupPath, path)
      throw new Error(`写入功能模块 active 文件失败: ${path}`, { cause: replaceError })
    } finally {
      rmSync(temporaryPath, { force: true })
    }
  }
}

function validateModulePackage(packageInfo: FunctionalModulePackage): void {
  for (const [label, value] of [
    ['模块名称', packageInfo.name],
    ['模块版本', packageInfo.version],
    ['模块 sha256', packageInfo.sha256],
  ] as const) {
    if (!value || value === '.' || value === '..' || value.includes('/') || value.includes('\\')) {
      throw new Error(`${label}不合法: ${value}`)
    }
  }
  if (!/^[a-f0-9]{64}$/i.test(packageInfo.sha256)) {
    throw new Error(`模块 sha256 不合法: ${packageInfo.sha256}`)
  }
  if (!Number.isSafeInteger(packageInfo.size) || packageInfo.size < 0) {
    throw new Error(`模块 size 不合法: ${packageInfo.size}`)
  }
  if (packageInfo.format !== 'binary' && packageInfo.format !== 'tar.gz') {
    throw new Error(`模块 format 不支持: ${packageInfo.format}`)
  }
  if (typeof packageInfo.required !== 'boolean') {
    throw new Error(`模块 required 不合法: ${packageInfo.required}`)
  }
  if (!isSafeRelativePath(packageInfo.entrypoint)) {
    throw new Error(`模块入口路径不安全: ${packageInfo.entrypoint}`)
  }
}

function isSafeRelativePath(value: string): boolean {
  if (!value || value.includes('\0') || isAbsolute(value)) return false
  const normalized = value.replaceAll('\\', '/')
  return normalized !== '.' && normalized !== '..' && !normalized.startsWith('../') && !normalized.includes('/../')
}

function isPathWithin(root: string, target: string): boolean {
  const relativePath = relative(resolve(root), resolve(target))
  return relativePath === '' || (!relativePath.startsWith('..') && !isAbsolute(relativePath))
}

async function markExecutable(path: string): Promise<void> {
  if (process.platform === 'win32') return
  await chmod(path, 0o755)
}

function moduleCachePayloadName(packageInfo: FunctionalModulePackage): string {
  return packageInfo.format === 'binary' ? packageInfo.entrypoint : ARCHIVE_PAYLOAD_FILE
}

async function extractTarGz(
  sourcePath: string,
  targetDir: string,
  maxOutputLength: number,
  onProgress?: (fraction: number) => void,
  expected?: FunctionalModulePackage,
): Promise<void> {
  const archiveSize = (await stat(sourcePath)).size
  if (expected && archiveSize !== expected.size) throw new Error('模块归档校验失败')
  await mkdir(targetDir, { recursive: true })
  const input = createReadStream(sourcePath)
  const gunzip = createGunzip({ chunkSize: 64 * 1024 })
  const decompressed = gunzip[Symbol.asyncIterator]()
  const hash = expected ? createHash('sha256') : undefined
  const completion = pipeline(input, async function* (source) {
    for await (const bytes of source) {
      hash?.update(bytes)
      yield bytes
    }
  }, gunzip).catch((error: unknown) => ({ error }))
  const symlinks: Array<{ path: string; target: string }> = []
  let chunk = Buffer.alloc(0)
  let unpackedBytes = 0
  let lastReportedPercent = 0

  function reportProgress(): void {
    if (!onProgress) return
    const percent = Math.min(99, Math.floor(gunzip.bytesWritten / archiveSize * 100))
    if (percent <= lastReportedPercent) return
    lastReportedPercent = percent
    onProgress(percent / 100)
  }

  async function readChunk(): Promise<boolean> {
    const next = await decompressed.next()
    if (next.done) return false
    chunk = next.value
    unpackedBytes += chunk.length
    if (unpackedBytes > maxOutputLength) throw new Error('tar.gz 功能模块解压大小超出上限')
    return true
  }

  // 按条目消费解压流，大文件也只保留当前数据块。
  async function* readBytes(size: number): AsyncGenerator<Buffer> {
    while (size > 0) {
      if (chunk.length === 0 && !await readChunk()) {
        throw new Error('tar.gz 功能模块内容不完整或缺少结束标记')
      }
      const length = Math.min(size, chunk.length)
      const part = chunk.subarray(0, length)
      chunk = chunk.subarray(length)
      size -= length
      yield part
    }
  }

  try {
    while (true) {
      const header = Buffer.allocUnsafe(512)
      let offset = 0
      for await (const part of readBytes(header.length)) {
        offset += part.copy(header, offset)
      }
      if (header.every((byte) => byte === 0)) break

      const name = readTarString(header, 0, 100)
      const prefix = readTarString(header, 345, 155)
      const path = [prefix, name].filter(Boolean).join('/')
      const size = readTarSize(header)
      const type = header[156] ?? 0
      const paddedSize = Math.ceil(size / 512) * 512
      const normalizedPath = path.replace(/^\.\//, '')
      // 跳过 PAX 元数据和归档根目录条目。
      const skipEntry = type === TAR_TYPE_PAX_GLOBAL_EXTENDED_HEADER || type === TAR_TYPE_PAX_EXTENDED_HEADER
        || ((path === '.' || normalizedPath === '') && type === 53 && size === 0)

      if (skipEntry) {
        for await (const _part of readBytes(paddedSize)) reportProgress()
        continue
      }
      if (!isSafeRelativePath(normalizedPath)) {
        throw new Error(`tar.gz 功能模块包含不安全路径: ${path}`)
      }
      const targetPath = resolve(targetDir, normalizedPath)
      if (!isPathWithin(targetDir, targetPath)) {
        throw new Error(`tar.gz 功能模块路径超出目标目录: ${path}`)
      }

      await ensureArchiveParentInside(targetDir, targetPath)
      await rejectExistingSymlink(targetPath, path)
      let remaining = paddedSize
      if (type === 0 || type === 48) {
        const file = await open(targetPath, 'w')
        try {
          for await (const part of readBytes(size)) {
            await file.writeFile(part)
            reportProgress()
          }
        } finally {
          await file.close()
        }
        remaining -= size
        const executable = expected?.name === 'bot-runtime' && (parseInt(readTarString(header, 100, 8), 8) & 0o111) !== 0
        if (normalizedPath.startsWith('bin/') || executable) await markExecutable(targetPath)
      } else if (type === 53) {
        await mkdir(targetPath, { recursive: true })
      } else if (type === TAR_TYPE_SYMLINK) {
        const linkName = readTarString(header, 157, 100).replaceAll('\\', '/')
        const linkTargetPath = validateArchiveSymlinkTarget(targetDir, targetPath, linkName, path)
        if (await pathExists(targetPath)) {
          throw new Error(`tar.gz 功能模块符号链接路径重复: ${path}`)
        }
        await symlink(linkName, targetPath)
        symlinks.push({ path: targetPath, target: linkTargetPath })
      } else {
        throw new Error(`tar.gz 功能模块不支持的条目类型: ${String.fromCharCode(type)}`)
      }

      for await (const _part of readBytes(remaining)) reportProgress()
      reportProgress()
    }

    // 读到 gzip 末尾，确保校验压缩流尾部和累计解压大小。
    while (await readChunk()) reportProgress()
    const failure = await completion
    if (failure) throw failure.error
    if (expected && hash?.digest('hex') !== expected.sha256) throw new Error('模块归档校验失败')
    await validateArchiveSymlinks(targetDir, symlinks)
    onProgress?.(1)
  } finally {
    input.destroy()
    gunzip.destroy()
    await completion
  }
}

async function ensureArchiveParentInside(root: string, targetPath: string): Promise<void> {
  const parent = dirname(targetPath)
  if (!isPathWithin(root, parent)) {
    throw new Error(`tar.gz 功能模块父目录超出目标目录: ${parent}`)
  }
  const relativeParent = relative(resolve(root), resolve(parent))
  let current = resolve(root)
  for (const part of relativeParent.split(sep)) {
    if (!part || part === '.') continue
    current = join(current, part)
    const existing = await lstat(current).catch(() => undefined)
    if (existing?.isSymbolicLink()) {
      throw new Error(`tar.gz 功能模块父目录不能是符号链接: ${current}`)
    }
    if (existing) {
      if (!existing.isDirectory()) throw new Error(`tar.gz 功能模块父路径不是目录: ${current}`)
      continue
    }
    await mkdir(current)
  }
}

async function rejectExistingSymlink(targetPath: string, archivePath: string): Promise<void> {
  const existing = await lstat(targetPath).catch(() => undefined)
  if (existing?.isSymbolicLink()) {
    throw new Error(`tar.gz 功能模块路径经过符号链接: ${archivePath}`)
  }
}

function validateArchiveSymlinkTarget(
  root: string,
  linkPath: string,
  linkName: string,
  archivePath: string,
): string {
  if (!linkName || linkName.includes('\0') || isAbsolute(linkName) || /^[a-zA-Z]:[\\/]/.test(linkName)) {
    throw new Error(`tar.gz 功能模块符号链接目标不安全: ${archivePath}`)
  }
  const resolvedTarget = resolve(dirname(linkPath), linkName)
  if (!isPathWithin(root, resolvedTarget)) {
    throw new Error(`tar.gz 功能模块符号链接目标超出目标目录: ${archivePath}`)
  }
  return resolvedTarget
}

async function pathExists(path: string): Promise<boolean> {
  return lstat(path).then(() => true).catch(() => false)
}

async function validateArchiveSymlinks(
  root: string,
  symlinks: ReadonlyArray<{ path: string; target: string }>,
): Promise<void> {
  const realRoot = await realpath(root).catch(() => resolve(root))
  for (const link of symlinks) {
    const targetRealPath = await realpath(link.target).catch(() => undefined)
    if (!targetRealPath) {
      throw new Error(`tar.gz 功能模块符号链接目标不存在: ${link.path}`)
    }
    if (!isPathWithin(realRoot, targetRealPath)) {
      throw new Error(`tar.gz 功能模块符号链接目标超出目标目录: ${link.path}`)
    }
    const linkRealPath = await realpath(link.path).catch(() => undefined)
    if (!linkRealPath) {
      throw new Error(`tar.gz 功能模块符号链接目标不存在: ${link.path}`)
    }
    if (!isPathWithin(realRoot, linkRealPath)) {
      throw new Error(`tar.gz 功能模块符号链接目标超出目标目录: ${link.path}`)
    }
  }
}

function readTarString(header: Buffer, start: number, length: number): string {
  const value = header.subarray(start, start + length)
  const end = value.indexOf(0)
  return value.subarray(0, end < 0 ? value.length : end).toString('utf-8')
}

function readTarSize(header: Buffer): number {
  const value = readTarString(header, 124, 12).trim()
  if (!value) return 0
  if (!/^[0-7]+$/.test(value)) throw new Error('tar.gz 功能模块条目大小不合法')
  const size = Number.parseInt(value, 8)
  if (!Number.isSafeInteger(size) || size < 0 || size > MAX_ARCHIVE_UNPACKED_BYTES) {
    throw new Error('tar.gz 功能模块条目过大')
  }
  return size
}
