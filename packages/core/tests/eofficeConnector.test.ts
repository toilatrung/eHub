import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  EOFFICE_LOCAL_TOOLS,
  EOFFICE_MCP_SERVER_NAME,
  buildEOfficeMcpAddArgs,
  describeEOfficeTools,
  detectEOffice,
  syncEOfficeMcpRegistration
} from '@ehub/eoffice/eofficeConnector'
import {
  EXTERNAL_CLI,
  EXTERNAL_EXE,
  EXTERNAL_INSTALL_DIR_NAME,
  LEGACY_MCP_SERVER_NAME
} from '@ehub/eoffice/externalBackend'
import { buildAgyCliArgs, buildComposedPrompt } from '../src/main/services/agent/agyAdapter'

let root: string

function fakeInstall(dir: string): void {
  mkdirSync(join(dir, 'resources', 'cli'), { recursive: true })
  writeFileSync(join(dir, EXTERNAL_EXE), '')
  writeFileSync(join(dir, EXTERNAL_CLI), '')
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'ehub-eoffice-'))
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('detectEOffice', () => {
  it('ưu tiên bản đóng kèm app, rồi phần phụ trợ cài cho người dùng', () => {
    const local = join(root, 'local')
    fakeInstall(join(local, 'Programs', EXTERNAL_INSTALL_DIR_NAME))
    const home = join(root, 'home')
    mkdirSync(home, { recursive: true })
    const env = { LOCALAPPDATA: local }

    expect(detectEOffice({ env, home })).toMatchObject({ source: 'installed' })

    const res = join(root, 'res')
    fakeInstall(join(res, 'eoffice'))
    expect(detectEOffice({ env, home, resourcesPath: res })).toMatchObject({
      source: 'bundled',
      exe: join(res, 'eoffice', EXTERNAL_EXE)
    })
  })
  it('EOFFICE_DIR trỏ tới thư mục cài', () => {
    const dir = join(root, 'custom')
    fakeInstall(dir)
    expect(detectEOffice({ env: { EOFFICE_DIR: dir }, home: join(root, 'nohome') })).toMatchObject({
      exe: join(dir, EXTERNAL_EXE)
    })
  })
  it('không có máy chủ eOffice → null', () => {
    expect(detectEOffice({ env: {}, home: join(root, 'nohome') })).toBeNull()
  })
})

describe('syncEOfficeMcpRegistration', () => {
  const install = { exe: 'C:\\EO\\server.exe', cli: 'C:\\EO\\resources\\cli\\server.cjs', source: 'installed' as const }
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

  it('chưa đăng ký → thêm máy chủ stdio `eoffice` kèm ELECTRON_RUN_AS_NODE', async () => {
    const r = runner('')
    expect(await syncEOfficeMcpRegistration(install, r)).toMatchObject({ ok: true, registered: true, changed: true })
    expect(r.calls[1]).toEqual(buildEOfficeMcpAddArgs(install))
    expect(r.calls[1]).toContain('ELECTRON_RUN_AS_NODE=1')
    expect(r.calls[1]).toContain(EOFFICE_MCP_SERVER_NAME)
    expect(EOFFICE_MCP_SERVER_NAME).toBe('eoffice')
  })
  it('đã khớp → không gọi lại agy mcp add', async () => {
    const r = runner(`eoffice         stdio  enabled  ${install.exe} ${install.cli} mcp\n`)
    expect(await syncEOfficeMcpRegistration(install, r)).toMatchObject({ changed: false, registered: true })
    expect(r.calls).toHaveLength(1)
  })
  it('lệch đường dẫn → gỡ rồi đăng ký lại', async () => {
    const r = runner('eoffice         stdio  enabled  D:\\old\\server.exe D:\\old\\server.cjs mcp\n')
    await syncEOfficeMcpRegistration(install, r)
    expect(r.calls.map((c) => c[1])).toEqual(['list', 'remove', 'add'])
  })
  it('máy không còn máy chủ eOffice → gỡ đăng ký cũ', async () => {
    const r = runner('eoffice         stdio  enabled  D:\\old\\server.exe x mcp\n')
    expect(await syncEOfficeMcpRegistration(null, r)).toMatchObject({ registered: false, changed: true })
    expect(r.calls[1]).toEqual(['mcp', 'remove', 'eoffice'])
  })
  it('gỡ đăng ký tên cũ của bản trước khi đăng ký `eoffice`', async () => {
    const r = runner(`${LEGACY_MCP_SERVER_NAME}       stdio  enabled  ${install.exe} ${install.cli} mcp\n`)
    expect(await syncEOfficeMcpRegistration(install, r)).toMatchObject({ registered: true, changed: true })
    expect(r.calls[1]).toEqual(['mcp', 'remove', LEGACY_MCP_SERVER_NAME])
    expect(r.calls[2]).toEqual(buildEOfficeMcpAddArgs(install))
  })
})

describe('tích hợp prompt / quyền', () => {
  it('chỉ cho phép sẵn công cụ chạy cục bộ, không gồm search/image/media', () => {
    const args = buildAgyCliArgs({ prompt: 'x', projectPath: root, eofficeAvailable: true } as never)
    const settings = args[args.indexOf('--settings') + 1]
    expect(settings).toContain('mcp(eoffice/docs_apply)')
    expect(settings).toContain('mcp(eoffice/sheet_apply)')
    for (const bad of ['search', 'image', 'media', 'selection']) {
      expect(settings).not.toContain(`mcp(eoffice/${bad})`)
      expect(EOFFICE_LOCAL_TOOLS as readonly string[]).not.toContain(bad)
    }
    const off = buildAgyCliArgs({ prompt: 'x', projectPath: root } as never)
    expect(off[off.indexOf('--settings') + 1]).not.toContain('mcp(eoffice/')
  })
  it('nhắc AI dùng eOffice khi có, theo loại tệp đính kèm', () => {
    const p = buildComposedPrompt({
      prompt: 'Sửa giúp',
      projectPath: root,
      eofficeAvailable: true,
      attachments: [{ path: join(root, 'cong-van.docx'), type: 'file', name: 'cong-van.docx' }]
    } as never)
    expect(p).toContain('máy chủ MCP `eoffice`')
    expect(p).toContain('`docs_apply`')
    expect(p).not.toContain(`máy chủ MCP \`${LEGACY_MCP_SERVER_NAME}\``)
    expect(describeEOfficeTools([join(root, 'a.pdf')], true)).toContain('`pdf_read`')
    expect(describeEOfficeTools([join(root, 'a.pdf')], false)).toBeNull()
    const without = buildComposedPrompt({ prompt: 'x', projectPath: root } as never)
    expect(without).not.toContain('máy chủ MCP `eoffice`')
  })
})
