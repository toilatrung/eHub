/** Nối bộ điều phối thẩm định vào IPC. */
import { execFile } from 'child_process'
import { ipcMain } from 'electron'
import { promisify } from 'util'
import type { ReviewEvent, ReviewRequest } from '@ehub/shared/review'
import { getAgyBinaryPath, parseAgyModelsOutput } from '../agent/agyBinary'
import { pickStrongFallbackModel } from '../agent/overloadFallback'
import type { AuditLogService } from '../security/auditLogService'
import type { StorageService } from '../workspace/storageService'
import { ReviewOrchestrator } from './reviewOrchestrator'

const execFileAsync = promisify(execFile)

export function registerReviewIpc(deps: {
  storage: () => StorageService
  audit: AuditLogService
  send: (event: ReviewEvent) => void
}): ReviewOrchestrator {
  const orchestrator = new ReviewOrchestrator({
    resolveBinary: () => getAgyBinaryPath(),
    audit: deps.audit,
    pickFallbackModel: async (binaryPath, current) => {
      try {
        const { stdout } = await execFileAsync(binaryPath, ['models'], {
          timeout: 15_000,
          windowsHide: true
        })
        const models = parseAgyModelsOutput(stdout)
        return pickStrongFallbackModel(current, models, [current ?? '']) ?? undefined
      } catch {
        return undefined
      }
    }
  })

  ipcMain.handle('review:start', (_event, request: ReviewRequest) => {
    const modelId = request.modelId || deps.storage().getState().settings.defaultModelId || undefined
    void orchestrator.start({ ...request, modelId }, deps.send)
    return true
  })
  ipcMain.handle('review:abort', (_event, reviewId: string) => orchestrator.abort(reviewId))

  return orchestrator
}
