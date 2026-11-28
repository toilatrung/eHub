import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  GENOFFICE_LOCAL_TOOLS,
  buildGenOfficeMcpAddArgs,
  describeGenOfficeTools,
  detectGenOffice,
  syncGenOfficeMcpRegistration
} from '../src/main/services/office/genofficeBridge'
import { buildAgyCliArgs, buildComposedPrompt } from '../src/main/services/agent/agyAdapter'

let root: string

function fakeInstall(dir: string): void {
  mkdirSync(join(dir, 'resources', 'cli'), { recursive: true })
  writeFileSync(join(dir, 'GenOffice.exe'), '')
  writeFileSync(join(dir, 'resources', 'cli', 'genoffice.cjs'), '')
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'egov-genoffice-'))
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('detectGenOffice', () => {
  it('ưu tiên bản đóng kèm eGovAI, rồi bản cài cho người dùng', () => {
    const local = join(root, 'local')
    fakeInstall(join(local, 'Programs', 'GenOffice'))
    const home = join(root, 'home')
    mkdirSync(home, { recursive: true })
    const env = { LOCALAPPDATA: local }

    expect(detectGenOffice({ env, home })).toMatchObject({ source: 'installed' })

    const res = join(root, 'res')
    fakeInstall(join(res, 'genoffice'))
    expect(detectGenOffice({ env, home, resourcesPath: res })).toMatchObject({
      source: 'bundled',
      exe: join(res, 'genoffice', 'GenOffice.exe')
    })
  })
  it('không có GenOffice → null', () => {
    expect(detectGenOffice({ env: {}, home: join(root, 'nohome') })).toBeNull()
  })
})

describe('syncGenOfficeMcpRegistration', () => {
  const install = { exe: 'C:\\GO\\GenOffice.exe', cli: 'C:\\GO\\resources\\cli\\genoffice.cjs', source: 'installed' as const }
  const header = 'NAME            TYPE   STATUS   COMMAND/URL\n'

  function runner(list: string): { calls: string[][]; execAgy: (a: string[]) => Promise<{ stdout: string; stderr: string }> } {
    const calls: string[][] = []
    return {
      calls,
      execAgy: async (a) => {
        calls.push(a)
        return { stdout: a[1] === 'list' ? header + list : '', stderr: '' }
      }
    }
  }

  it('chưa đăng ký → thêm máy chủ stdio kèm ELECTRON_RUN_AS_NODE', async () => {
    const r = runner('')
    expect(await syncGenOfficeMcpRegistration(install, r)).toMatchObject({ ok: true, registered: true, changed: true })
    expect(r.calls[1]).toEqual(buildGenOfficeMcpAddArgs(install))
    expect(r.calls[1]).toContain('ELECTRON_RUN_AS_NODE=1')
  })
  it('đã khớp → không gọi lại agy mcp add', async () => {
    const r = runner(`genoffice       stdio  enabled  ${install.exe} ${install.cli} mcp\n`)
    expect(await syncGenOfficeMcpRegistration(install, r)).toMatchObject({ changed: false, registered: true })
    expect(r.calls).toHaveLength(1)
  })
  it('lệch đường dẫn → gỡ rồi đăng ký lại', async () => {
    const r = runner('genoffice       stdio  enabled  D:\\old\\GenOffice.exe D:\\old\\genoffice.cjs mcp\n')
    await syncGenOfficeMcpRegistration(install, r)
    expect(r.calls.map((c) => c[1])).toEqual(['list', 'remove', 'add'])
  })
  it('máy không còn GenOffice → gỡ đăng ký cũ', async () => {
    const r = runner('genoffice       stdio  enabled  D:\\old\\GenOffice.exe x mcp\n')
    expect(await syncGenOfficeMcpRegistration(null, r)).toMatchObject({ registered: false, changed: true })
    expect(r.calls[1]).toEqual(['mcp', 'remove', 'genoffice'])
  })
})

describe('tích hợp prompt / quyền', () => {
  it('chỉ cho phép sẵn công cụ chạy cục bộ, không gồm search/image/media', () => {
    const args = buildAgyCliArgs({ prompt: 'x', projectPath: root, genofficeAvailable: true } as never)
    const settings = args[args.indexOf('--settings') + 1]
    expect(settings).toContain('mcp(genoffice/docs_apply)')
    expect(settings).toContain('mcp(genoffice/sheet_apply)')
    for (const bad of ['search', 'image', 'media', 'selection']) {
      expect(settings).not.toContain(`mcp(genoffice/${bad})`)
      expect(GENOFFICE_LOCAL_TOOLS as readonly string[]).not.toContain(bad)
    }
    const off = buildAgyCliArgs({ prompt: 'x', projectPath: root } as never)
    expect(off[off.indexOf('--settings') + 1]).not.toContain('genoffice')
  })
  it('nhắc AI dùng GenOffice khi có, theo loại tệp đính kèm', () => {
    const p = buildComposedPrompt({
      prompt: 'Sửa giúp',
      projectPath: root,
      genofficeAvailable: true,
      attachments: [{ path: join(root, 'cong-van.docx'), type: 'file', name: 'cong-van.docx' }]
    } as never)
    expect(p).toContain('máy chủ MCP `genoffice`')
    expect(p).toContain('`docs_apply`')
    expect(describeGenOfficeTools([join(root, 'a.pdf')], true)).toContain('`pdf_read`')
    expect(describeGenOfficeTools([join(root, 'a.pdf')], false)).toBeNull()
    const without = buildComposedPrompt({ prompt: 'x', projectPath: root } as never)
    expect(without).not.toContain('genoffice')
  })
})
