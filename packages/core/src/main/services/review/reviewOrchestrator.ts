/** Điều phối tổ thẩm định: cổng độ mật, hàng đợi tác nhân, gộp kết quả, huỷ. */
import { randomUUID } from 'crypto'
import { basename } from 'path'
import {
  agentsForDepth,
  CHAIR_DEPTHS,
  CHAIR_ID,
  isReviewDepth,
  mergeFindings,
  MINUTES_SCHEMA,
  normalizeIncidents,
  parseMinutes,
  REVIEWERS_BY_DEPTH,
  type AgentId,
  type RawFinding,
  type ReviewerId,
  type ReviewEvent,
  type ReviewMinutes,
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
import { buildChairPrompt, buildReviewerPrompt, type ReviewMaterial } from './reviewerPrompts'
import { resolveLegalSources } from './resolveSources'
import { runReviewer, runStructured, type RunReviewerOptions } from './runReviewer'

export interface ReviewOrchestratorDeps {
  resolveBinary: () => Promise<string | null>
  audit: Pick<AuditLogService, 'log'>
  /** Mô hình khác để thử một lần khi máy chủ quá tải. */
  pickFallbackModel?: (binaryPath: string, current?: string) => Promise<string | undefined>
  run?: (options: RunReviewerOptions) => Promise<RawFinding[]>
  /** Chạy Chủ tọa; trả `structured_output` thô, bộ điều phối tự kiểm tra bằng `parseMinutes`. */
  runChair?: (options: RunReviewerOptions) => Promise<unknown>
  /** Giải link chuyển hướng của tìm kiếm trong góp ý pháp lý; mặc định đọc `Location` qua mạng. */
  resolveSources?: (findings: RawFinding[]) => Promise<RawFinding[]>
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
    // Yêu cầu đến từ renderer qua IPC: kiểm tra lại thay vì tin kiểu TypeScript.
    if (!isReviewDepth(request.depth)) throw new Error('Chế độ thẩm định không hợp lệ.')
    const incidents = request.depth === 'incident' ? normalizeIncidents(request.incidents) : []
    if (request.depth === 'incident' && incidents.length === 0) {
      throw new Error('Chế độ mô phỏng sự cố cần ít nhất một sự cố.')
    }

    // Quét độ mật cả nội dung dự thảo lẫn tệp kèm trước khi khởi chạy bất kỳ tác nhân nào.
    const scan = await scanAttachmentsForClassification(request.attachments)
    const hits: ClassificationHit[] = [...scan.hits]
    // Quét sự cố ở dạng người dùng gõ (chưa làm sạch): dấu độ mật thường nằm đầu dòng.
    const rawIncidents = request.depth === 'incident' ? (request.incidents ?? []).filter((x) => typeof x === 'string') : []
    const stamp = detectSecretStamp(`${request.title}\n${request.content}\n${rawIncidents.join('\n')}`)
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
    const withChair = CHAIR_DEPTHS.includes(request.depth)
    this.deps.audit.log({
      ...base,
      event: 'review_started',
      summary: `Thẩm định “${request.title}” với ${reviewers.length + (withChair ? 1 : 0)} tác nhân`,
      files: request.attachments,
      details: {
        depth: request.depth,
        reviewers: agentsForDepth(request.depth).join(','),
        ...(incidents.length ? { incidents: incidents.length } : {})
      }
    })

    const material: ReviewMaterial = {
      title: request.title,
      content: request.content,
      attachments,
      today: formatVietnameseDate(new Date()),
      nonce: randomUUID(),
      incidents
    }
    const results: { reviewer: ReviewerId; findings: RawFinding[] }[] = []
    const failed: ReviewerId[] = []

    for (const agent of agentsForDepth(request.depth)) {
      emit({ type: 'reviewer', reviewId, reviewer: agent, state: 'queued' })
    }
    await Promise.all(
      reviewers.map(async (reviewer) => {
        await this.acquire()
        try {
          if (signal.aborted) return
          emit({ type: 'reviewer', reviewId, reviewer, state: 'running' })
          let findings = await this.runWithFallback(
            this.deps.run ?? runReviewer,
            binaryPath,
            buildReviewerPrompt(reviewer, material),
            request.modelId,
            signal
          )
          if (reviewer === 'legal') findings = await (this.deps.resolveSources ?? resolveLegalSources)(findings)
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

    // Chủ tọa chạy sau cùng, chỉ khi có ít nhất một tác nhân xong để có gì mà tổng hợp.
    let minutes: ReviewMinutes | undefined
    let chairError: string | undefined
    if (withChair && results.length > 0) {
      const outcome = await this.runChair(
        { binaryPath, request, material, merged: merged.findings, failed, signal },
        emit
      )
      if (signal.aborted) return emit({ type: 'aborted', reviewId })
      minutes = outcome.minutes
      chairError = outcome.error
    } else if (withChair) {
      chairError = 'Không có tác nhân nào chạy xong nên không lập được biên bản.'
      emit({ type: 'reviewer', reviewId, reviewer: CHAIR_ID, state: 'error', error: chairError })
    }

    this.deps.audit.log({
      ...base,
      event: 'review_finished',
      summary: `Thẩm định xong: ${merged.findings.length} góp ý, ${failed.length} tác nhân lỗi`,
      details: {
        findings: merged.findings.length,
        failed: failed.join(','),
        ...(minutes ? { verdict: minutes.verdict } : {}),
        ...(chairError ? { chairFailed: true } : {})
      }
    })
    emit({
      type: 'done',
      reviewId,
      ...merged,
      failed,
      skippedAttachments: skipped,
      ...(minutes ? { minutes } : {}),
      ...(chairError ? { chairError } : {})
    })
  }

  private async runChair(
    ctx: {
      binaryPath: string
      request: ReviewRequest
      material: ReviewMaterial
      merged: Parameters<typeof buildChairPrompt>[1]
      failed: ReviewerId[]
      signal: AbortSignal
    },
    emit: (event: ReviewEvent) => void
  ): Promise<{ minutes?: ReviewMinutes; error?: string }> {
    const { reviewId } = ctx.request
    const agent: AgentId = CHAIR_ID
    await this.acquire()
    try {
      if (ctx.signal.aborted) return {}
      emit({ type: 'reviewer', reviewId, reviewer: agent, state: 'running' })
      const run =
        this.deps.runChair ??
        ((o: RunReviewerOptions) =>
          runStructured<unknown>({ ...o, schema: MINUTES_SCHEMA, parse: (x) => x ?? null }))
      const raw = await this.runWithFallback(
        run,
        ctx.binaryPath,
        buildChairPrompt(ctx.material, ctx.merged, ctx.failed),
        ctx.request.modelId,
        ctx.signal
      )
      const minutes = parseMinutes(raw, ctx.merged, ctx.failed)
      if (!minutes) throw new Error('Chủ tọa không trả biên bản đúng khuôn.')
      emit({ type: 'reviewer', reviewId, reviewer: agent, state: 'done' })
      return { minutes }
    } catch (err) {
      if (ctx.signal.aborted) return {}
      const error = err instanceof Error ? err.message : String(err)
      emit({ type: 'reviewer', reviewId, reviewer: agent, state: 'error', error })
      return { error }
    } finally {
      this.release()
    }
  }

  private async runWithFallback<T>(
    run: (options: RunReviewerOptions) => Promise<T>,
    binaryPath: string,
    prompt: string,
    modelId: string | undefined,
    signal: AbortSignal
  ): Promise<T> {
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
