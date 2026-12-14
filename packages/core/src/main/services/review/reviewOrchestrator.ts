/** Điều phối tổ thẩm định: cổng độ mật, hàng đợi tác nhân, gộp kết quả, huỷ. */
import { randomUUID } from 'crypto'
import { basename } from 'path'
import {
  mergeFindings,
  REVIEWERS_BY_DEPTH,
  type RawFinding,
  type ReviewerId,
  type ReviewEvent,
  type ReviewRequest
} from '@ehub/shared/review'
import { formatVietnameseDate } from '../agent/agyAdapter'
import { isOverloadError } from '../agent/overloadFallback'
import type { AuditLogService } from '../security/auditLogService'
import {
  detectSecretStamp,
  extractTextForClassification,
  formatClassificationBlockMessage,
  scanAttachmentsForClassification,
  type ClassificationHit
} from '../security/classificationGuard'
import { buildReviewerPrompt, type ReviewMaterial } from './reviewerPrompts'
import { runReviewer, type RunReviewerOptions } from './runReviewer'

export interface ReviewOrchestratorDeps {
  resolveBinary: () => Promise<string | null>
  audit: Pick<AuditLogService, 'log'>
  /** Mô hình khác để thử một lần khi máy chủ quá tải. */
  pickFallbackModel?: (binaryPath: string, current?: string) => Promise<string | undefined>
  run?: (options: RunReviewerOptions) => Promise<RawFinding[]>
  maxConcurrent?: number
  timeoutMs?: number
}

export class ReviewOrchestrator {
  private readonly controllers = new Map<string, AbortController>()
  private readonly waiting: (() => void)[] = []
  private running = 0

  constructor(private readonly deps: ReviewOrchestratorDeps) {}

  /** Giải quyết khi đợt thẩm định kết thúc; mọi kết quả và lỗi đều báo qua `emit`. */
  async start(request: ReviewRequest, emit: (event: ReviewEvent) => void): Promise<void> {
    const { reviewId } = request
    if (this.controllers.has(reviewId)) return
    const controller = new AbortController()
    this.controllers.set(reviewId, controller)
    try {
      await this.review(request, controller.signal, emit)
    } catch (err) {
      emit({ type: 'error', reviewId, message: err instanceof Error ? err.message : String(err) })
    } finally {
      this.controllers.delete(reviewId)
    }
  }

  abort(reviewId: string): boolean {
    const controller = this.controllers.get(reviewId)
    controller?.abort()
    return Boolean(controller)
  }

  abortAll(): void {
    for (const controller of this.controllers.values()) controller.abort()
  }

  private async review(
    request: ReviewRequest,
    signal: AbortSignal,
    emit: (event: ReviewEvent) => void
  ): Promise<void> {
    const { reviewId } = request
    const base = { project: request.projectPath, conversationId: request.conversationId }

    // Quét độ mật cả nội dung dự thảo lẫn tệp kèm trước khi khởi chạy bất kỳ tác nhân nào.
    const scan = await scanAttachmentsForClassification(request.attachments)
    const hits: ClassificationHit[] = [...scan.hits]
    const stamp = detectSecretStamp(`${request.title}\n${request.content}`)
    if (stamp) hits.unshift({ path: '', name: request.title || 'Dự thảo', ...stamp })

    const attachments: ReviewMaterial['attachments'][number][] = []
    const skipped: string[] = []
    if (hits.length === 0) {
      for (const path of request.attachments) {
        const text = await extractTextForClassification(path).catch(() => null)
        if (!text?.trim()) {
          skipped.push(path)
          continue
        }
        // Quét lại đúng phần chữ sẽ gửi đi (tệp có thể vừa đổi sau lần quét đầu).
        const found = detectSecretStamp(text)
        if (found) hits.push({ path, name: basename(path), ...found })
        else attachments.push({ name: basename(path), text })
      }
    }

    if (hits.length > 0) {
      this.deps.audit.log({
        ...base,
        event: 'classified_blocked',
        summary: `Chặn thẩm định ${hits.length} tài liệu có dấu độ mật: ${hits.map((h) => h.level).join(', ')}`,
        files: hits.map((h) => h.path).filter(Boolean)
      })
      emit({ type: 'blocked', reviewId, message: formatClassificationBlockMessage(hits) })
      return
    }
    if (signal.aborted) return emit({ type: 'aborted', reviewId })

    const binaryPath = await this.deps.resolveBinary()
    if (!binaryPath) throw new Error('Chưa cài đặt lõi AI (agy.exe).')

    const reviewers = REVIEWERS_BY_DEPTH[request.depth]
    this.deps.audit.log({
      ...base,
      event: 'review_started',
      summary: `Thẩm định “${request.title}” với ${reviewers.length} tác nhân`,
      files: request.attachments,
      details: { depth: request.depth, reviewers: reviewers.join(',') }
    })

    const material: ReviewMaterial = {
      title: request.title,
      content: request.content,
      attachments,
      today: formatVietnameseDate(new Date()),
      nonce: randomUUID()
    }
    const results: { reviewer: ReviewerId; findings: RawFinding[] }[] = []
    const failed: ReviewerId[] = []

    for (const reviewer of reviewers) emit({ type: 'reviewer', reviewId, reviewer, state: 'queued' })
    await Promise.all(
      reviewers.map(async (reviewer) => {
        await this.acquire()
        try {
          if (signal.aborted) return
          emit({ type: 'reviewer', reviewId, reviewer, state: 'running' })
          const findings = await this.runWithFallback(
            binaryPath,
            buildReviewerPrompt(reviewer, material),
            request.modelId,
            signal
          )
          results.push({ reviewer, findings })
          emit({ type: 'reviewer', reviewId, reviewer, state: 'done' })
        } catch (err) {
          if (signal.aborted) return
          failed.push(reviewer)
          const error = err instanceof Error ? err.message : String(err)
          emit({ type: 'reviewer', reviewId, reviewer, state: 'error', error })
        } finally {
          this.release()
        }
      })
    )

    if (signal.aborted) return emit({ type: 'aborted', reviewId })

    // Thứ tự cố định theo vai, không theo tác nhân nào xong trước.
    results.sort((a, b) => reviewers.indexOf(a.reviewer) - reviewers.indexOf(b.reviewer))
    const merged = mergeFindings(request.content, results)
    this.deps.audit.log({
      ...base,
      event: 'review_finished',
      summary: `Thẩm định xong: ${merged.findings.length} góp ý, ${failed.length} tác nhân lỗi`,
      details: { findings: merged.findings.length, failed: failed.join(',') }
    })
    emit({ type: 'done', reviewId, ...merged, failed, skippedAttachments: skipped })
  }

  private async runWithFallback(
    binaryPath: string,
    prompt: string,
    modelId: string | undefined,
    signal: AbortSignal
  ): Promise<RawFinding[]> {
    const run = this.deps.run ?? runReviewer
    const options = { binaryPath, prompt, modelId, signal, timeoutMs: this.deps.timeoutMs ?? 240_000 }
    try {
      return await run(options)
    } catch (err) {
      if (signal.aborted || !isOverloadError(err instanceof Error ? err.message : String(err))) throw err
      const fallback = await this.deps.pickFallbackModel?.(binaryPath, modelId)
      if (!fallback) throw err
      return run({ ...options, modelId: fallback })
    }
  }

  /** Giới hạn tiến trình chung cho mọi đợt thẩm định. */
  private acquire(): Promise<void> {
    if (this.running < (this.deps.maxConcurrent ?? 2)) {
      this.running++
      return Promise.resolve()
    }
    return new Promise((resolve) => this.waiting.push(resolve))
  }

  private release(): void {
    const next = this.waiting.shift()
    if (next) next()
    else this.running--
  }
}
