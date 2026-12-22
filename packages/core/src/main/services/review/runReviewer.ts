/**
 * Một lượt `agy` cho một tác nhân thẩm định. Tách khỏi AgyCliAdapter vì tác nhân không được
 * mang lời mở đầu của chat, quyền công cụ MCP hay phiên lâu dài.
 */
import { spawn } from 'child_process'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { parseFindings, REVIEW_SCHEMA, type RawFinding } from '@ehub/shared/review'
import { buildAgyStdinMessage } from '../agent/agyAdapter'
import { NdjsonLineBuffer } from '../agent/ndjsonParser'

/**
 * Hàng rào quyền của tác nhân. Chế độ mặc định không người duyệt vẫn tự chạy lệnh và ghi tệp
 * trong thư mục làm việc, nên danh sách cấm này là bắt buộc.
 */
export const REVIEWER_DENY = [
  'write_file(*)',
  'command(*)',
  'read_file(*)',
  'mcp(*)',
  'unsandboxed(*)',
  'execute_url(*)'
]

/**
 * Công cụ mà danh sách cấm KHÔNG chặn được (đo 22/12/2026, `agy` 1.6.2): `mcp(*)` chặn `call_mcp_tool` nhưng
 * `list_resources` và `read_resource` vẫn đọc được tài nguyên của máy chủ MCP đang bật. Thấy tác nhân gọi một
 * trong các công cụ này thì dừng lượt và báo lỗi (phát hiện, không phải hàng rào: lệnh gọi đã đi qua một lần).
 */
export const FORBIDDEN_TOOLS: ReadonlySet<string> = new Set(['list_resources', 'read_resource'])

export function buildReviewerArgs(modelId?: string, schema: object = REVIEW_SCHEMA): string[] {
  return [
    '--input-format',
    'stream-json',
    '--output-format',
    'stream-json',
    '--settings',
    JSON.stringify({ permissions: { deny: REVIEWER_DENY } }),
    '--json-schema',
    JSON.stringify(schema),
    ...(modelId ? ['--model', modelId] : [])
  ]
}

export interface RunReviewerOptions {
  binaryPath: string
  prompt: string
  modelId?: string
  timeoutMs: number
  signal: AbortSignal
  spawnFn?: typeof spawn
  /** Gọi khi `agy` đã trả dòng `result` (kể cả khi kết quả sai khuôn); dùng cho bộ đo, không ảnh hưởng kết quả. */
  onUsage?: (info: AgyUsage) => void
}

/** Số liệu sử dụng `agy` ghi ở dòng `result`; trường nào `agy` không trả thì để trống. */
export interface AgyUsage {
  inputTokens?: number
  outputTokens?: number
  thinkingTokens?: number
  cacheReadTokens?: number
  totalTokens?: number
  /** Thời gian `agy` tự báo (giây). */
  durationSeconds?: number
  numTurns?: number
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

export function readAgyUsage(result: ResultLine['result']): AgyUsage {
  const u = result?.usage
  return {
    inputTokens: num(u?.input_tokens),
    outputTokens: num(u?.output_tokens),
    thinkingTokens: num(u?.thinking_tokens),
    cacheReadTokens: num(u?.cache_read_tokens),
    totalTokens: num(u?.total_tokens),
    durationSeconds: num(result?.duration_seconds),
    numTurns: num(result?.num_turns)
  }
}

/** Một lượt `agy` với khuôn và bộ đọc kết quả riêng (Chủ tọa dùng khuôn biên bản). */
export interface RunStructuredOptions<T> extends RunReviewerOptions {
  schema: object
  /** Trả null khi `structured_output` sai khuôn. */
  parse: (output: unknown) => T | null
}

interface ResultLine {
  event?: string
  step_update?: { step_type?: string; tool_name?: string }
  result?: {
    status?: string
    response?: string
    error?: string
    structured_output?: unknown
    duration_seconds?: number
    num_turns?: number
    usage?: Record<string, unknown>
  }
}

/** Ném lỗi khi bị dừng, quá giờ hoặc không có `structured_output` đúng khuôn. */
export function runReviewer(options: RunReviewerOptions): Promise<RawFinding[]> {
  return runStructured({ ...options, schema: REVIEW_SCHEMA, parse: parseFindings })
}

/** Cùng hàng rào quyền và thư mục tạm rỗng cho mọi loại tác nhân. */
export async function runStructured<T>(options: RunStructuredOptions<T>): Promise<T> {
  const { signal, timeoutMs } = options
  if (signal.aborted) throw new Error('Đã dừng.')
  // Thư mục rỗng, không phải thư mục dự án.
  const cwd = mkdtempSync(join(tmpdir(), 'ehub-review-'))
  try {
    return await new Promise<T>((resolve, reject) => {
      const child = (options.spawnFn ?? spawn)(options.binaryPath, buildReviewerArgs(options.modelId, options.schema), {
        cwd,
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
      })
      const buffer = new NdjsonLineBuffer()
      let result: ResultLine['result']
      let stderr = ''
      let failure: string | undefined

      const stop = (reason: string): void => {
        failure ??= reason
        child.kill()
      }
      const onAbort = (): void => stop('Đã dừng.')
      signal.addEventListener('abort', onAbort, { once: true })
      const timer = setTimeout(() => stop('Tác nhân chạy quá thời gian cho phép.'), timeoutMs)

      const read = (lines: string[]): void => {
        for (const line of lines) {
          try {
            const parsed = JSON.parse(line) as ResultLine
            if (parsed.event === 'result') result = parsed.result
            const step = parsed.event === 'step_update' ? parsed.step_update : undefined
            if (step?.step_type === 'tool' && step.tool_name && FORBIDDEN_TOOLS.has(step.tool_name)) {
              stop(`Tác nhân gọi công cụ không được phép: ${step.tool_name}.`)
            }
          } catch {
            // dòng không phải JSON (thông báo của CLI)
          }
        }
      }

      const finish = (): void => {
        clearTimeout(timer)
        signal.removeEventListener('abort', onAbort)
        read(buffer.flush())
        if (result && options.onUsage) {
          try {
            options.onUsage(readAgyUsage(result))
          } catch {
            // bộ đo lỗi không được làm hỏng lượt chạy
          }
        }
        if (failure) return reject(new Error(failure))
        if (result?.status === 'SUCCESS') {
          const parsed = options.parse(result.structured_output)
          if (parsed !== null) return resolve(parsed)
        }
        reject(
          new Error(
            result?.error ||
              stderr.trim().slice(-500) ||
              'Lõi AI không trả về kết quả đúng khuôn.'
          )
        )
      }

      child.stdout.setEncoding('utf8')
      child.stderr.setEncoding('utf8')
      child.stdout.on('data', (chunk: string) => read(buffer.push(chunk)))
      child.stderr.on('data', (chunk: string) => (stderr = (stderr + chunk).slice(-2000)))
      child.on('error', (err) => {
        failure ??= err.message
        finish()
      })
      child.on('close', finish)
      child.stdin.on('error', () => {
        // tiến trình thoát trước khi nhận hết lời nhắc — `close` sẽ báo lỗi
      })
      child.stdin.end(buildAgyStdinMessage(options.prompt), 'utf8')
    })
  } finally {
    try {
      rmSync(cwd, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
    } catch {
      // Windows có thể còn giữ thư mục một lúc; thư mục rỗng trong %TEMP% không gây hại.
    }
  }
}
