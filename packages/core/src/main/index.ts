// Đặt thư mục dữ liệu theo ấn bản trước khi bất kỳ service nào đọc userData.
import './userDataPath'
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  nativeTheme,
  Notification,
  safeStorage,
  session,
  shell
} from 'electron'
import { basename, join } from 'path'
import edition from '@ehub/edition'
import { randomUUID } from 'crypto'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { detectEOfficeCached, syncEOfficeMcpRegistration } from '@ehub/eoffice/eofficeConnector'

const execFileAsync = promisify(execFile)
import type {
  AppSettings,
  Conversation,
  ExcelSheetData,
  WorkbookModel,
  GlobalSkillSource,
  InteractionResponse,
  ScheduledTask,
  SendPromptPayload
} from '@ehub/shared/types'
import { DEFAULT_AGENCY_PROFILE } from '@ehub/shared/types'
import { profileFromClaims } from '@ehub/shared/ehubProfile'
import { DEFAULT_AGENT_PROTOCOL, DEFAULT_MAX_PARALLEL_CONVERSATIONS } from '@ehub/shared/types'
import { AgyCliAdapter } from './services/agent/agyAdapter'
import { AcpAgyAdapter } from './services/agent/acpAdapter'
import { AgentRouter } from './services/agent/agentRouter'
import {
  checkAgyStatus,
  fetchAgyQuota,
  getAgyBinaryPath,
  GoogleOAuthManager
} from './services/agent/agyBinary'
import { createEhubIdService } from './services/ehubid/electronEhubId'
import { ensureLatestAgy } from './services/agent/installAgy'
import { configureAiWorkDir, getAiWorkDirInfo } from './services/document/aiWorkDirService'
import {
  loadAntigravityCustomizations,
  saveCustomizationFile
} from './services/workspace/configSyncService'
import {
  checkComputerUseStatus,
  listDesktopWindows
} from './services/desktop/computerUseService'
import { DESKTOP_MCP_SERVER_NAME, DesktopMcpServer } from './services/desktop/desktopMcpServer'
import {
  IN_APP_BROWSER_PARTITION,
  InAppBrowserService,
  toStandardChromeUserAgent
} from './services/browser/inAppBrowserService'
import { InteractionManager } from './services/desktop/interactionManager'
import {
  createBlankDocument,
  exportMarkdownToDocx,
  openDocumentFile,
  saveExcelDocumentFile,
  saveTextDocumentFile
} from './services/document/documentService'
import { saveWorkbookModel } from '@ehub/eoffice/workbookModel'
import { onOfficeWritten } from '@ehub/eoffice/officeMcpTools'
import { buildDraftDocxPath } from './services/document/draftFiles'
import { getGitChanges, getGitFileDiff } from './services/workspace/gitDiffService'
import { SchedulerService } from './services/scheduler/schedulerService'
import { checkOpenPathAllowed } from './services/security/openPathGuard'
import { stat } from 'fs/promises'
import {
  discoverAllSkills,
  discoverSkillsInDirectory,
  syncGlobalSkillsToOfficialDir
} from './services/workspace/skillDiscovery'
import { StorageService } from './services/workspace/storageService'
import { registerReviewIpc } from './services/review/reviewIpc'
import type { ReviewOrchestrator } from './services/review/reviewOrchestrator'
import { withSanitizedReview } from './services/review/savedReview'
import { AgentAuditTracker, AuditLogService } from './services/security/auditLogService'
import {
  formatClassificationBlockMessage,
  scanAttachmentsForClassification
} from './services/security/classificationGuard'
import { TerminalService } from './services/workspace/terminalService'
import { readSkillPreview, searchWorkspaceEntries } from './services/workspace/workspaceService'
import { UpdateService } from './services/update/updateService'

let mainWindow: BrowserWindow | null = null
let storageService: StorageService
let schedulerService: SchedulerService
let desktopMcpServer: DesktopMcpServer | null = null
let inAppBrowserService: InAppBrowserService | null = null
let interactionManager: InteractionManager | null = null
let auditLog: AuditLogService
let auditTracker: AgentAuditTracker
let updateService: UpdateService | null = null
let reviewOrchestrator: ReviewOrchestrator | null = null
// Hai đường nói chuyện với lõi agy: stream-json (dự phòng) và ACP; cờ trong Cài đặt chọn đường dùng.
const streamJsonAdapter = new AgyCliAdapter()
const acpAdapter = new AcpAgyAdapter({
  getMaxParallel: () =>
    storageService?.getState().settings.maxParallelConversations ?? DEFAULT_MAX_PARALLEL_CONVERSATIONS,
  requestPermission: async (ask) => {
    if (!interactionManager) return { allow: false }
    const label =
      ask.kind === 'execute'
        ? 'chạy lệnh trên máy'
        : ask.kind === 'edit' || ask.kind === 'delete' || ask.kind === 'move'
          ? 'ghi hoặc sửa tệp'
          : ask.kind === 'fetch'
            ? 'truy cập một đường dẫn mạng'
            : 'dùng một công cụ'
    const convTitle = storageService
      ?.getState()
      .conversations.find((c) => c.id === ask.conversationId)?.title
    const res = await interactionManager.requestApproval({
      title: 'Trợ lý xin phép thực hiện thao tác',
      message: `${convTitle ? `Hội thoại "${convTitle}": ` : ''}Trợ lý muốn ${label}: ${ask.title}`,
      toolName: ask.toolName,
      details: { summary: [ask.title], ...(ask.input ? { args: ask.input } : {}) },
      risk: 'high',
      conversationId: ask.conversationId,
      perAction: true
    })
    return { allow: res.approved, always: res.alwaysAllowSession }
  }
})
const agyAdapter = new AgentRouter(
  streamJsonAdapter,
  acpAdapter,
  () => storageService?.getState().settings.agentProtocol ?? DEFAULT_AGENT_PROTOCOL
)
const terminalService = new TerminalService()
const oauthManager = new GoogleOAuthManager()

function applyWindowTheme(win: BrowserWindow, theme: 'dark' | 'light'): void {
  const isLight = theme === 'light'
  nativeTheme.themeSource = isLight ? 'light' : 'dark'
  win.setBackgroundColor(isLight ? '#fafbfc' : '#0f1116')
  if (typeof win.setTitleBarOverlay === 'function') {
    win.setTitleBarOverlay({
      color: isLight ? '#ffffff' : '#161920',
      symbolColor: isLight ? '#5d6678' : '#a0a7b6',
      height: 44
    })
  }
}

function createWindow(): void {
  const initialTheme = storageService.getState().settings.theme
  const isLight = initialTheme === 'light'
  nativeTheme.themeSource = isLight ? 'light' : 'dark'

  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1020,
    minHeight: 660,
    title: edition.productName,
    backgroundColor: isLight ? '#fafbfc' : '#0f1116',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: isLight ? '#ffffff' : '#161920',
      symbolColor: isLight ? '#5d6678' : '#a0a7b6',
      height: 44
    },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: true
    }
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

const ehubId = createEhubIdService({
  serverUrl: () => storageService.getState().settings.ehubIdUrl || edition.ehubIdUrl || '',
  parent: () => mainWindow,
  onCredentialChanged: (googleEmail) => {
    oauthManager.cancel()
    agyAdapter.abortAll()
    // Bản bắt buộc eHub ID không lưu hay hiển thị địa chỉ Google được cấp.
    storageService.updateSettings({ accountEmail: edition.requiresEhubId ? '' : googleEmail })
  },
  // Thông tin cơ quan, cán bộ do quản trị viên đặt trên eHub ID điền vào hồ sơ đơn vị.
  onProfileChanged: (claims, previous) => {
    const patch = profileFromClaims(claims, previous)
    if (Object.keys(patch).length === 0) return
    const current = storageService.getState().settings.agencyProfile
    storageService.updateSettings({
      agencyProfile: { ...DEFAULT_AGENCY_PROFILE, ...(current ?? {}), ...patch }
    })
  }
})

/** Đường dẫn máy chủ eOffice đã đăng ký thành công với agy trong phiên chạy này (tránh gọi agy mỗi lượt). */
let eofficeSyncedFor: string | null = null

async function ensureEOfficeRegistered(override?: string): Promise<boolean> {
  const install = detectEOfficeCached({ resourcesPath: process.resourcesPath })
  const key = install ? `${install.exe}|${install.cli}` : 'none'
  if (eofficeSyncedFor === key) return Boolean(install)
  const agyBinary = await getAgyBinaryPath(override)
  if (!agyBinary) return false
  const res = await syncEOfficeMcpRegistration(install, {
    execAgy: async (args) => {
      const r = await execFileAsync(agyBinary, args, { timeout: 15000, windowsHide: true })
      return { stdout: String(r.stdout), stderr: String(r.stderr) }
    }
  })
  if (res.ok) eofficeSyncedFor = key
  return res.ok && res.registered
}

function registerIpcHandlers(): void {
  // ---- Antigravity Core (agy) ----
  // Bản bắt buộc eHub ID: chưa được cấp phiên thì không chạy agy (agy có thể tự mở đăng nhập Google).
  const agyBlocked = (): boolean => Boolean(edition.requiresEhubId) && !ehubId.activated()

  ipcMain.handle('agy:status', async () => {
    if (agyBlocked()) {
      const binaryPath = await getAgyBinaryPath()
      return { installed: Boolean(binaryPath), binaryPath, version: null, authenticated: false, models: [], account: null }
    }
    const s = storageService.getState().settings
    const status = await checkAgyStatus(undefined, s.accountDisplayName, s.accountEmail)
    return edition.requiresEhubId ? { ...status, account: null } : status
  })

  ipcMain.handle('agy:quota', async () => {
    return agyBlocked() ? null : await fetchAgyQuota()
  })

  // ---- Computer Use (vercel-labs/agent-desktop) ----
  ipcMain.handle('computerUse:status', async () => {
    return await checkComputerUseStatus()
  })

  ipcMain.handle('computerUse:windows', async () => {
    return await listDesktopWindows()
  })

  // Tải gói tài nguyên: cài hoặc cập nhật lõi agy. Lời gọi trùng dùng chung một lần tải.
  let preparingAgy: Promise<{ ok: boolean; error?: string }> | null = null
  ipcMain.handle('agy:install', () => {
    preparingAgy ??= ensureLatestAgy((received, total) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('agy:installProgress', { received, total })
      }
    })
      .then(() => {
        void desktopMcpServer?.registerWithAgy().catch(() => {})
        return { ok: true }
      })
      .catch((error) => ({ ok: false, error: error instanceof Error ? error.message : String(error) }))
      .finally(() => {
        preparingAgy = null
      })
    return preparingAgy
  })

  ipcMain.handle('agy:login', async () => {
    if (edition.requiresEhubId) return false
    const binary = await getAgyBinaryPath()
    if (!binary) return false
    oauthManager.start(
      binary,
      (evt) => {
        if (evt.stage === 'success' && evt.email) {
          storageService.updateSettings({ accountEmail: evt.email })
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('agy:oauthEvent', evt)
        }
      },
      (url) => {
        void shell.openExternal(url)
      }
    )
    return true
  })

  ipcMain.handle('agy:oauthSubmit', (_event, code: string) => {
    return oauthManager.submitInput(code)
  })

  ipcMain.handle('agy:oauthCancel', () => {
    oauthManager.cancel()
    return true
  })

  // ---- eHub ID ----
  ipcMain.handle('ehubid:status', () => ehubId.status())
  ipcMain.handle('ehubid:login', () => ehubId.login())
  ipcMain.handle('ehubid:logout', () => ehubId.logout())

  ipcMain.handle('agy:openExternalUrl', async (_event, url: string) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      await shell.openExternal(url)
      return true
    }
    return false
  })

  reviewOrchestrator = registerReviewIpc({
    storage: () => storageService,
    audit: auditLog,
    send: (event) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('review:event', event)
    }
  })

  ipcMain.handle('browser:register', (_event, webContentsId: number | null) => {
    inAppBrowserService?.registerWebContents(
      typeof webContentsId === 'number' ? webContentsId : null
    )
    return true
  })

  ipcMain.handle('browser:setControl', (_event, control: unknown) => {
    inAppBrowserService?.setControl(control === 'user' ? 'user' : 'ai', 'user-button')
    return true
  })
  ipcMain.handle('browser:setEffects', (_event, enabled: unknown) => {
    inAppBrowserService?.setEffects(enabled !== false)
    return true
  })

  ipcMain.handle('agy:send', async (_event, payload: SendPromptPayload) => {
    // Classified-document gate: never forward state-secret documents to the cloud AI.
    const attachmentPaths = (payload.attachments ?? []).map((a) => a.path).filter(Boolean)
    if (attachmentPaths.length > 0) {
      const scan = await scanAttachmentsForClassification(attachmentPaths)
      if (scan.blocked) {
        auditTracker.classifiedBlocked(payload, scan.hits)
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('agy:stream', {
            type: 'error',
            conversationId: payload.conversationId,
            messageId: payload.messageId,
            error: formatClassificationBlockMessage(scan.hits)
          })
        }
        return true
      }
    }
    auditTracker.promptSent(payload)
    const override = undefined

    // Công cụ văn phòng (xlsx_*) nằm trên cùng máy chủ egovai-desktop → luôn kiểm tra kết nối
    // (lối tắt <1ms khi đã khớp). Khi tắt Điều khiển máy, lỗi kết nối không chặn lượt chat.
    if (!payload.computerUseEnabled && desktopMcpServer) {
      await desktopMcpServer.ensureConnectedWithAgy(override).catch(() => undefined)
    }
    // eOffice (nếu có trên máy hoặc đóng kèm): đăng ký máy chủ MCP `eoffice` với agy.
    payload = { ...payload, eofficeAvailable: await ensureEOfficeRegistered(override) }

    // Trước mỗi lượt bật Điều khiển máy: xác minh máy chủ MCP còn sống và agy trỏ đúng cổng/mã xác thực.
    if (payload.computerUseEnabled && desktopMcpServer) {
      let mcpCheck = await desktopMcpServer.ensureConnectedWithAgy(override)
      if (!mcpCheck.ok) {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('agy:stream', {
            type: 'text_delta',
            conversationId: payload.conversationId,
            messageId: payload.messageId,
            delta: 'Không kết nối được bộ điều khiển máy, đang thử kết nối lại…\n',
            stepIndex: 0
          })
        }
        mcpCheck = await desktopMcpServer.ensureConnectedWithAgy(override)
        if (!mcpCheck.ok) {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('agy:stream', {
              type: 'error',
              conversationId: payload.conversationId,
              messageId: payload.messageId,
              error: `Không kết nối được bộ điều khiển máy (MCP ${DESKTOP_MCP_SERVER_NAME})${mcpCheck.reason ? `: ${mcpCheck.reason}` : ''}. Vui lòng kiểm tra cấu hình MCP trong Cài đặt hoặc khởi động lại ứng dụng.`
            })
          }
          return true
        }
      }
    }

    void agyAdapter.sendPrompt(payload, override, (streamEvent) => {
      auditTracker.onStreamEvent(streamEvent)
      if (
        streamEvent.type === 'result' ||
        streamEvent.type === 'error' ||
        streamEvent.type === 'aborted'
      ) {
        // Phạm vi điều khiển theo việc tự hết hạn ngay khi lượt trả lời kết thúc.
        interactionManager?.clearTaskScope()
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('agy:stream', streamEvent)
      }
    })
    return true
  })

  ipcMain.handle('agy:abort', (_event, conversationId: string) => {
    // Chỉ huỷ yêu cầu của hội thoại này; còn hội thoại khác đang chạy thì giữ nguyên yêu cầu của chúng.
    const othersRunning = acpAdapter.runningCount() - (acpAdapter.isRunning(conversationId) ? 1 : 0)
    interactionManager?.cancelConversation(conversationId)
    const aborted = agyAdapter.abort(conversationId)
    if (othersRunning <= 0) interactionManager?.cancelAll('Người dùng đã dừng phản hồi của trợ lý.')
    return aborted
  })

  // Thông báo Windows khi một hội thoại chạy nền hoàn thành.
  ipcMain.handle('notify:done', (_event, title: string, body: string) => {
    if (storageService.getState().settings.notifyOnDone === false) return false
    if (!Notification.isSupported()) return false
    const n = new Notification({ title: String(title).slice(0, 80), body: String(body).slice(0, 200) })
    n.on('click', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore()
        mainWindow.show()
        mainWindow.focus()
      }
    })
    n.show()
    return true
  })

  // ---- Interactive Approval & Context Popups ----
  ipcMain.handle('interaction:respond', (_event, response: InteractionResponse) => {
    auditTracker.interactionResponded(response)
    return interactionManager?.respond(response) ?? false
  })

  ipcMain.handle('interaction:resetApprovals', () => {
    interactionManager?.resetSessionAutoApprove()
    return true
  })

  // ---- Persistent App State ----
  ipcMain.handle('state:load', () => {
    const state = storageService.getState()
    if (mainWindow && !mainWindow.isDestroyed()) {
      applyWindowTheme(mainWindow, state.settings.theme)
    }
    return state
  })

  ipcMain.handle('project:pick', async () => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Chọn thư mục dự án / bộ kỹ năng',
      properties: ['openDirectory']
    })
    if (res.canceled || res.filePaths.length === 0) return null
    return storageService.addOrSelectProject(res.filePaths[0])
  })

  ipcMain.handle('project:addPath', (_event, folderPath: string) => {
    return storageService.addOrSelectProject(folderPath)
  })

  ipcMain.handle('project:remove', (_event, projectId: string) => {
    storageService.removeProject(projectId)
    return true
  })

  ipcMain.handle('conversation:save', (_event, conversation: Conversation) => {
    if (!storageService.getState().projects.some((p) => p.id === conversation.projectId)) return false
    storageService.upsertConversation(withSanitizedReview(conversation))
    return true
  })

  ipcMain.handle('conversation:delete', (_event, conversationId: string) => {
    agyAdapter.abort(conversationId)
    storageService.deleteConversation(conversationId)
    return true
  })

  // ---- Data protection: history wipe, storage status, audit export ----
  ipcMain.handle('history:clearAll', () => {
    reviewOrchestrator?.abortAll()
    agyAdapter.abortAll()
    const count = storageService.clearAllConversations()
    auditTracker.historyCleared(count)
    return count
  })

  ipcMain.handle('security:status', () => {
    return storageService.getSecurityStatus(auditLog.getFilePath())
  })

  ipcMain.handle('audit:exportXlsx', async () => {
    if (!mainWindow) return null
    const stamp = new Date().toISOString().slice(0, 10)
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Xuất nhật ký hoạt động (Excel)',
      defaultPath: join(app.getPath('documents'), `nhat-ky-${edition.productName}-${stamp}.xlsx`),
      filters: [{ name: 'Excel (*.xlsx)', extensions: ['xlsx'] }]
    })
    if (res.canceled || !res.filePath) return null
    const result = auditLog.exportToXlsx(res.filePath)
    auditLog.log({
      project: '',
      conversationId: '',
      event: 'audit_exported',
      summary: `Xuất ${result.rows} dòng nhật ký ra Excel`,
      files: [res.filePath]
    })
    return { path: res.filePath, ...result }
  })

  // ---- App updates (GitHub Releases) ----
  ipcMain.handle('update:getState', () => updateService?.getState() ?? null)
  ipcMain.handle('update:check', () => updateService?.check(true) ?? null)
  ipcMain.handle('update:install', () => updateService?.downloadAndInstall() ?? null)
  ipcMain.handle('update:skip', (_event, version: string) =>
    typeof version === 'string' ? (updateService?.skipVersion(version) ?? null) : null
  )
  ipcMain.handle('update:setAutoCheck', (_event, enabled: boolean) =>
    updateService?.setAutoCheck(enabled === true) ?? null
  )

  ipcMain.handle('settings:update', (_event, partial: Partial<AppSettings>) => {
    const updated = storageService.updateSettings(partial)
    if (mainWindow && !mainWindow.isDestroyed() && partial.theme) {
      applyWindowTheme(mainWindow, updated.theme)
    }
    return updated
  })

  // ---- Workspace & Skills (Project + Global) ----
  ipcMain.handle('skills:list', (_event, projectPath?: string | null) => {
    const globalSources = storageService.getState().settings.globalSkillSources ?? []
    return discoverAllSkills(projectPath, globalSources)
  })

  ipcMain.handle('skills:importGlobal', async () => {
    if (!mainWindow) return { canceled: true }
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Import thư mục kỹ năng vào Kỹ năng chung (Global — áp dụng mọi phiên)',
      properties: ['openDirectory']
    })
    if (res.canceled || res.filePaths.length === 0) return { canceled: true }

    const folderPath = res.filePaths[0]
    const found = discoverSkillsInDirectory(folderPath, 'global')
    if (found.length === 0) {
      return {
        canceled: false,
        error:
          'Thư mục này chưa có tệp SKILL.md, INDEX.md hoặc .agents/skills/. Vui lòng chọn đúng thư mục chứa bộ kỹ năng.'
      }
    }

    const current = storageService.getState().settings.globalSkillSources ?? []
    const existing = current.find((s) => s.path.toLowerCase() === folderPath.toLowerCase())
    const nextSources: GlobalSkillSource[] = existing
      ? current.map((s) =>
          s.id === existing.id
            ? { ...s, name: basename(folderPath) || folderPath, skillCount: found.length }
            : s
        )
      : [
          {
            id: randomUUID(),
            name: basename(folderPath) || folderPath,
            path: folderPath,
            addedAt: Date.now(),
            skillCount: found.length
          },
          ...current
        ]

    storageService.updateSettings({ globalSkillSources: nextSources })
    syncGlobalSkillsToOfficialDir(nextSources)
    return {
      canceled: false,
      sources: nextSources,
      importedCount: found.length
    }
  })

  ipcMain.handle('skills:removeGlobal', (_event, sourceId: string) => {
    const current = storageService.getState().settings.globalSkillSources ?? []
    const nextSources = current.filter((s) => s.id !== sourceId)
    storageService.updateSettings({ globalSkillSources: nextSources })
    syncGlobalSkillsToOfficialDir(nextSources)
    return nextSources
  })

  ipcMain.handle('skills:readSop', (_event, projectPath: string, sopPathOrFull: string) => {
    return readSkillPreview(projectPath, sopPathOrFull)
  })

  ipcMain.handle('workspace:search', (_event, projectPath: string, query: string) => {
    return searchWorkspaceEntries(projectPath, query, 80)
  })

  ipcMain.handle('workspace:pickFiles', async (_event, projectPath?: string) => {
    if (!mainWindow) return []
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Chọn tài liệu hoặc hình ảnh đính kèm',
      defaultPath: projectPath,
      properties: ['openFile', 'multiSelections']
    })
    if (res.canceled) return []
    return res.filePaths
  })

  ipcMain.handle('workspace:openPath', async (event, targetPath: string) => {
    // Only directories and office/document/image files may be opened with the OS default app —
    // never executables/scripts (an AI-generated link to a .bat/.exe/.lnk would run it).
    let isDirectory: boolean | undefined
    try {
      isDirectory = (await stat(targetPath)).isDirectory()
    } catch {
      isDirectory = undefined
    }
    const check = checkOpenPathAllowed(targetPath, isDirectory)
    const failMessage = check.allowed ? await shell.openPath(targetPath) : check.error
    if (!failMessage) return true
    const win = BrowserWindow.fromWebContents(event.sender)
    const box = {
      type: 'warning' as const,
      title: edition.productName,
      message: 'Không mở được tệp',
      detail: failMessage
    }
    void (win ? dialog.showMessageBox(win, box) : dialog.showMessageBox(box))
    return false
  })

  ipcMain.handle('workspace:revealInExplorer', (_event, targetPath: string) => {
    shell.showItemInFolder(targetPath)
    return true
  })

  // ---- Phase 4: Document, Word (.docx) & Excel (.xlsx/.csv) Studio ----
  ipcMain.handle('doc:open', async (_event, filePath: string) => {
    return await openDocumentFile(filePath)
  })

  ipcMain.handle('doc:pickOpen', async (_event, defaultDir?: string) => {
    if (!mainWindow) return []
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Mở tệp Word, Excel, PDF hoặc Văn bản',
      defaultPath: defaultDir,
      filters: [
        {
          name: 'Tài liệu, Bảng tính & PDF',
          extensions: ['docx', 'xlsx', 'xls', 'xlsm', 'csv', 'pdf', 'md', 'txt', 'json', 'png', 'jpg', 'jpeg', 'webp']
        },
        { name: 'Word (.docx)', extensions: ['docx', 'doc'] },
        { name: 'Excel (.xlsx, .xls, .csv)', extensions: ['xlsx', 'xls', 'xlsm', 'csv'] },
        { name: 'PDF & Hình ảnh', extensions: ['pdf', 'png', 'jpg', 'jpeg', 'webp'] },
        { name: 'Văn bản & Mã', extensions: ['md', 'txt', 'json', 'py', 'ts', 'js', 'html'] },
        { name: 'Tất cả tệp', extensions: ['*'] }
      ],
      properties: ['openFile', 'multiSelections']
    })
    if (res.canceled || res.filePaths.length === 0) return []
    const opened = []
    for (const filePath of res.filePaths) {
      opened.push(await openDocumentFile(filePath))
    }
    return opened
  })

  ipcMain.handle('doc:saveText', (_event, filePath: string, content: string) => {
    return saveTextDocumentFile(filePath, content)
  })

  ipcMain.handle('doc:saveExcel', (_event, filePath: string, sheets: ExcelSheetData[]) => {
    return saveExcelDocumentFile(filePath, sheets)
  })

  // Trình bảng tính Univer: lưu đủ công thức, kiểu số, gộp ô.
  ipcMain.handle('doc:saveWorkbook', (_event, filePath: string, model: WorkbookModel) => {
    return saveWorkbookModel(filePath, model)
  })

  // AI ghi bảng tính qua công cụ xlsx_* → báo giao diện mở tệp và tô sáng ô vừa đổi.
  onOfficeWritten((evt) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('office:written', evt)
    }
  })

  ipcMain.handle(
    'doc:saveDraftDocx',
    async (_event, projectDir: string, title: string, markdownText: string, subfolder?: string) => {
      const norm = (p: string): string => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
      const known = storageService.getState().projects.some((p) => norm(p.path) === norm(projectDir))
      if (!known) throw new Error('Thư mục dự án không hợp lệ.')
      const target = buildDraftDocxPath(projectDir, title, subfolder)
      const exported = await exportMarkdownToDocx(target, markdownText)
      auditTracker.documentExported(exported.path, 'docx')
      return exported
    }
  )

  ipcMain.handle(
    'doc:exportDocx',
    async (_event, defaultName: string, defaultDir: string, markdownText: string) => {
      if (!mainWindow) return null
      const res = await dialog.showSaveDialog(mainWindow, {
        title: 'Xuất văn bản chuẩn Word (.docx — Times New Roman 14pt, lề NĐ 30)',
        defaultPath: join(defaultDir, defaultName.endsWith('.docx') ? defaultName : `${defaultName}.docx`),
        filters: [{ name: 'Word Document (*.docx)', extensions: ['docx'] }]
      })
      if (res.canceled || !res.filePath) return null
      const exported = await exportMarkdownToDocx(res.filePath, markdownText)
      auditTracker.documentExported(exported.path, 'docx')
      return exported
    }
  )

  ipcMain.handle(
    'doc:create',
    async (_event, dirPath: string, fileName: string, kind: 'markdown' | 'docx' | 'excel') => {
      const createdPath = await createBlankDocument(dirPath, fileName, kind)
      return await openDocumentFile(createdPath)
    }
  )

  // ---- Phase 4: Git Diff ----
  ipcMain.handle('git:changes', async (_event, projectPath: string) => {
    return await getGitChanges(projectPath)
  })

  ipcMain.handle('git:diff', async (_event, projectPath: string, relativePath: string) => {
    return await getGitFileDiff(projectPath, relativePath)
  })

  // ---- Phase 4: AI Work Directory (UBND Thiệu Toán) ----
  ipcMain.handle('aiworkdir:info', (_event, projectPath: string) => {
    return getAiWorkDirInfo(projectPath)
  })

  ipcMain.handle('aiworkdir:pick', async (_event, projectPath: string) => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Chọn Thư mục làm việc AI (nên đặt tên "Thư mục làm việc AI")',
      properties: ['openDirectory', 'createDirectory']
    })
    if (res.canceled || res.filePaths.length === 0) return null
    return configureAiWorkDir(projectPath, res.filePaths[0])
  })

  // ---- Phase 4: Integrated Terminal ----
  ipcMain.handle('terminal:run', (_event, commandId: string, command: string, cwd: string) => {
    terminalService.runCommand(commandId, command, cwd, (evt) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('terminal:output', evt)
      }
    })
    return true
  })

  ipcMain.handle('terminal:kill', () => {
    return terminalService.killActive()
  })

  ipcMain.handle('terminal:openExternal', (_event, cwd: string) => {
    terminalService.openExternalPowerShell(cwd)
    return true
  })

  // ---- Phase 4: Scheduled Tasks ----
  ipcMain.handle('scheduler:upsert', (_event, task: ScheduledTask) => {
    return storageService.upsertScheduledTask(task)
  })

  ipcMain.handle('scheduler:delete', (_event, taskId: string) => {
    return storageService.deleteScheduledTask(taskId)
  })

  ipcMain.handle('scheduler:runNow', (_event, taskId: string) => {
    void schedulerService.runTaskNow(taskId)
    return true
  })

  // ---- Phase 4: Antigravity Customizations Sync ----
  ipcMain.handle('customizations:load', (_event, projectPath?: string) => {
    return loadAntigravityCustomizations(projectPath)
  })

  ipcMain.handle(
    'customizations:save',
    (_event, filePath: string, content: string, validateJson: boolean) => {
      saveCustomizationFile(filePath, content, validateJson)
      return true
    }
  )
}

app.whenReady().then(async () => {
  // Tên nội bộ (User-Agent mặc định). Thư mục dữ liệu được ghim riêng trong ./userDataPath.
  app.setName(edition.appName)
  // Trình duyệt tích hợp dùng User-Agent Chrome chuẩn (bỏ "GoogleAI/…", "Electron/…")
  // để các cổng thông tin nhà nước không từ chối truy cập.
  {
    const browserSession = session.fromPartition(IN_APP_BROWSER_PARTITION)
    browserSession.setUserAgent(toStandardChromeUserAgent(browserSession.getUserAgent()))
  }
  storageService = new StorageService()
  auditLog = new AuditLogService(
    app.getPath('userData'),
    safeStorage.isEncryptionAvailable() ? safeStorage : null
  )
  auditTracker = new AgentAuditTracker(auditLog)
  syncGlobalSkillsToOfficialDir(storageService.getState().settings.globalSkillSources ?? [])

  // Start interactive Approval/Context Manager + Desktop MCP bridge in Electron's real desktop session
  interactionManager = new InteractionManager((req) => {
    auditTracker.interactionRequested(req)
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
      mainWindow.flashFrame(true)
      mainWindow.webContents.send('interaction:request', req)
    }
  })

  inAppBrowserService = new InAppBrowserService({
    onRequestOpen: (url) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('browser:open', url ?? '')
      }
    },
    onTimeline: (step) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('browser:timeline', step)
      }
    },
    onControlChange: (control, reason) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('browser:control', { control, reason })
      }
    }
  })

  desktopMcpServer = new DesktopMcpServer(
    () => true,
    interactionManager,
    inAppBrowserService
  )
  try {
    await desktopMcpServer.start()
    void desktopMcpServer.registerWithAgy()
  } catch {
    // non-fatal
  }

  schedulerService = new SchedulerService(storageService, (tasks) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('scheduler:updated', tasks)
    }
  })
  schedulerService.start()
  updateService = new UpdateService({
    getSettings: () => storageService.getState().settings,
    updateSettings: (partial) => {
      storageService.updateSettings(partial)
    },
    audit: auditLog,
    onState: (state) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('update:state', state)
      }
    }
  })
  registerIpcHandlers()
  createWindow()
  updateService.start()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('before-quit', () => {
  updateService?.stop()
  oauthManager.cancel()
  interactionManager?.cancelAll('Ứng dụng đã đóng.')
  desktopMcpServer?.stop()
  schedulerService?.stop()
  terminalService.killActive()
  agyAdapter.abortAll()
  reviewOrchestrator?.abortAll()
})

app.on('window-all-closed', () => {
  oauthManager.cancel()
  interactionManager?.cancelAll('Ứng dụng đã đóng.')
  desktopMcpServer?.stop()
  schedulerService?.stop()
  terminalService.killActive()
  agyAdapter.abortAll()
  reviewOrchestrator?.abortAll()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
