import { EventEmitter } from 'events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { PassThrough } from 'stream'
import { afterAll, describe, expect, it } from 'vitest'
import { REVIEWER_IDS, type RawFinding } from '@ehub/shared/review'
import {
  agentIdsFor,
  buildSingleAgentPrompt,
  hits,
  incidentExpectations,
  incidentTexts,
  loadIncidents,
  loadRunFile,
  referenceMentioned,
  runEval,
  scoreCase,
  SINGLE_ID,
  type RunEvalOptions
} from './capstoneEval'
import { loadScoredRuns, renderReport, scoreRun } from './capstoneReport'
import {
  applyCleanEdits,
  cleanVariant,
  loadCapstoneCases,
  stripSimulationNote,
  validateCapstoneCases
} from './fixtures/capstoneCases'
import { buildReviewerPrompt } from '../src/main/services/review/reviewerPrompts'
import { runReviewer } from '../src/main/services/review/runReviewer'

const tmp = mkdtempSync(join(tmpdir(), 'capstone-test-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

type Reply = { findings?: RawFinding[]; fail?: string; minutes?: unknown; usage?: Record<string, number> } | undefined

/** `spawn` giả: đọc lời nhắc ở stdin, nhờ `reply` quyết định trả gì. */
function fakeAgy(reply: (prompt: string) => Reply, calls: string[] = []) {
  return ((_bin: string, _args: string[]) => {
    const child = new EventEmitter() as EventEmitter & Record<string, unknown>
    const stdin = new PassThrough()
    const stdout = new PassThrough()
    let input = ''
    stdin.on('data', (d) => (input += d))
    stdin.on('end', () => {
      const prompt = (JSON.parse(input.split('\n')[0]) as { message: { content: string } }).message.content
      calls.push(prompt)
      const r = reply(prompt)
      const result = r?.fail
        ? { status: 'ERROR', error: r.fail }
        : {
            status: 'SUCCESS',
            structured_output: r?.minutes ?? { findings: r?.findings ?? [] },
            duration_seconds: 1.5,
            num_turns: 2,
            usage: r?.usage ?? { input_tokens: 1000, output_tokens: 50, thinking_tokens: 10, cache_read_tokens: 200, total_tokens: 1050 }
          }
      setImmediate(() => {
        stdout.write(JSON.stringify({ event: 'result', result }) + '\n')
        stdout.end()
        setImmediate(() => child.emit('close', 0))
      })
    })
    Object.assign(child, { stdin, stdout, stderr: new PassThrough(), kill: () => stdout.end() })
    return child
  }) as unknown as RunEvalOptions['spawnFn']
}

const cases = loadCapstoneCases()

describe('bộ nạp 5 kịch bản', () => {
  it('nạp đủ 5 kịch bản, 30 lỗi, regex biên dịch được, anchor đúng một lần', () => {
    expect(cases.map((c) => c.id)).toEqual([
      'kb01-hoi-nghi-tong-ket',
      'kb02-le-ky-niem',
      'kb03-hoi-thi',
      'kb04-tap-huan',
      'kb05-ngay-hoi'
    ])
    expect(cases.reduce((n, c) => n + c.errors.length, 0)).toBe(30)
    expect(validateCapstoneCases(cases)).toEqual([])
    // dòng chú thích mô phỏng bị bỏ
    for (const c of cases) expect(c.content).not.toMatch(/MÔ PHỎNG/)
  })

  it('đọc được từ thư mục cấu hình khác (CAPSTONE_DIR / tham số)', () => {
    const dir = mkdtempSync(join(tmp, 'kb-'))
    writeFileSync(join(dir, 'a.md'), '<!-- ghi chú -->\n\nNội dung A có Sai số.')
    writeFileSync(
      join(dir, 'kb99-thu.json'),
      JSON.stringify({
        id: 'kb99-thu',
        title: 'Thử',
        kind: 'ke-hoach',
        draft: 'a.md',
        errors: [{ id: 'e1', type: 'loi-the-thuc', anchored: true, anchor: 'Sai số', problem: 'sai', flags: 'i' }]
      })
    )
    const [c] = loadCapstoneCases(dir)
    expect(c.content).toBe('Nội dung A có Sai số.')
    expect(c.errors[0].problem.test('SAI')).toBe(true)
    expect(c.clean).toBeUndefined()
    expect(() => cleanVariant(c)).toThrow(/chưa có bản sạch/)
  })

  it('stripSimulationNote chỉ bỏ chú thích ở đầu tệp', () => {
    expect(stripSimulationNote('<!-- a -->\n\nX <!-- b -->')).toBe('X <!-- b -->')
  })
})

describe('bản đối chứng sạch', () => {
  it('có đủ 5 bản, mỗi lỗi có ít nhất một phép sửa, anchor của lỗi có chữ đã bị thay', () => {
    for (const c of cases) {
      expect(c.clean, c.id).toBeDefined()
      expect(c.clean).not.toBe(c.content)
      const edits = JSON.parse(readFileSync(join(__dirname, '../../../docs/capstone/kich-ban/ban-sach.json'), 'utf8')).cases[c.id]
      for (const e of c.errors) {
        expect(edits.some((x: { error: string }) => x.error === e.id), `${c.id}/${e.id}`).toBe(true)
        // lỗi có anchor: không còn nguyên văn anchor trong bản sạch, trừ lỗi thiếu thành phần (bổ sung, giữ lại dòng cũ)
        // ngoại lệ: lỗi sửa ở chỗ khác (đổi người điều hành lễ) hoặc bằng cách bổ sung (thêm 2 giám khảo), anchor còn nguyên
        if (e.anchored && !['phu-tich-hai-viec', 'giam-khao-thieu-nguoi'].includes(e.id)) expect(c.clean!.includes(e.rawAnchor), `${c.id}/${e.id}`).toBe(false)
      }
    }
  })

  it('bản sạch tự nhất quán về số: các tổng đã cập nhật', () => {
    const byId = Object.fromEntries(cases.map((c) => [c.id, c.clean!]))
    expect(byId['kb01-hoi-nghi-tong-ket']).toContain('Tổng kinh phí dự kiến: 15.950.000 đồng')
    expect(byId['kb02-le-ky-niem']).toContain('Tổng kinh phí dự kiến: 28.980.000 đồng')
    expect(byId['kb03-hoi-thi']).toContain('Tổng kinh phí dự kiến: 15.500.000 đồng')
    expect(byId['kb04-tap-huan']).toContain('Tổng kinh phí dự kiến: 18.680.000 đồng')
    expect(byId['kb05-ngay-hoi']).toContain('Tổng kinh phí dự kiến: 18.200.000 đồng')
    // 10.920.000 + 7.280.000 = 18.200.000
    expect(10_920_000 + 7_280_000).toBe(18_200_000)
    expect(2_750_000 + 2_200_000 + 4_200_000 + 3_500_000 + 2_500_000 + 800_000).toBe(15_950_000)
    expect(13_500_000 + 2_880_000 + 4_400_000 + 4_000_000 + 3_000_000 + 1_200_000).toBe(28_980_000)
    expect(10_000_000 + 2_000_000 + 2_500_000 + 1_000_000).toBe(15_500_000)
    expect(8_000_000 + 2_760_000 + 5_520_000 + 2_400_000).toBe(18_680_000)
    expect(4_000_000 + 3_000_000 + 4_000_000 + 6_000_000 + 1_200_000).toBe(18_200_000)
  })

  it('báo lỗi khi phép thay thế không khớp đúng một lần', () => {
    expect(() => applyCleanEdits('x', 'ab ab', [{ error: 'e', find: 'ab', replace: 'c' }])).toThrow(/2 lần/)
    expect(() => applyCleanEdits('x', 'ab', [{ error: 'e', find: 'zz', replace: 'c' }])).toThrow(/0 lần/)
    expect(applyCleanEdits('x', 'ab cd', [{ error: 'e', find: 'cd', replace: '$&' }])).toBe('ab $&')
  })

  it('cleanVariant không còn lỗi cài sẵn', () => {
    const v = cleanVariant(cases[0])
    expect(v.id).toBe('kb01-hoi-nghi-tong-ket-sach')
    expect(v.errors).toEqual([])
  })
})

describe('tác nhân đơn đối chứng', () => {
  const material = { title: 'T', content: 'Nội dung dự thảo.', attachments: [], today: 'ngày 14 tháng 12 năm 2026', nonce: 'n1' }

  it('gộp nhiệm vụ của mọi vai, giữ nguyên khối tài liệu và quy tắc trả lời, dùng công cụ của vai pháp lý', () => {
    const p = buildSingleAgentPrompt(material)
    expect(p.match(/^Nhiệm vụ: /gm)).toHaveLength(1)
    for (const t of ['THỂ THỨC', 'CĂN CỨ PHÁP LÝ', 'NỘI DUNG và SỐ LIỆU', 'CHÍNH TẢ', 'NGÂN SÁCH', 'RỦI RO']) expect(p).toContain(t)
    expect(p).not.toContain('MÔ PHỎNG SỰ CỐ')
    expect(p).toContain('Chỉ dùng search_web')
    expect(p).toContain('<<<DỰ THẢO (quote chỉ được chép từ khối này) n1>>>')
    expect(p).toContain('quote: chép NGUYÊN VĂN')
    // phần còn lại giống lời nhắc của một vai thường
    const normal = buildReviewerPrompt('content', material)
    expect(p.split('\n\n').filter((x) => !/^(Nhiệm vụ|Công cụ|\(\d\))/.test(x) && !/^\(\d\)/.test(x)).length).toBeGreaterThan(5)
    expect(normal).toContain('<<<DỰ THẢO')
  })

  it('có thể giới hạn vai', () => {
    const p = buildSingleAgentPrompt(material, ['format', 'style'])
    expect(p).toContain('rà đủ 2 phần')
    expect(p).not.toContain('NGÂN SÁCH')
  })

  it('agentIdsFor khớp cấu hình sản phẩm', () => {
    expect(agentIdsFor('single')).toEqual([SINGLE_ID])
    expect(agentIdsFor('event')).toEqual(['format', 'budget', 'risk', 'content'])
    expect(agentIdsFor('incident')).toEqual(['incident'])
    expect(REVIEWER_IDS).toContain('incident')
  })
})

describe('onUsage của runReviewer', () => {
  it('trả token và thời gian agy báo; không gọi khi không có dòng result', async () => {
    const seen: unknown[] = []
    await runReviewer({
      binaryPath: 'agy',
      prompt: 'x',
      timeoutMs: 1000,
      signal: new AbortController().signal,
      spawnFn: fakeAgy(() => ({ findings: [] })) as never,
      onUsage: (u) => seen.push(u)
    })
    expect(seen).toEqual([
      { inputTokens: 1000, outputTokens: 50, thinkingTokens: 10, cacheReadTokens: 200, totalTokens: 1050, durationSeconds: 1.5, numTurns: 2 }
    ])
  })

  it('vẫn báo usage khi kết quả sai khuôn và lỗi của onUsage không làm hỏng lượt chạy', async () => {
    let called = 0
    await expect(
      runReviewer({
        binaryPath: 'agy',
        prompt: 'x',
        timeoutMs: 1000,
        signal: new AbortController().signal,
        spawnFn: fakeAgy(() => ({ minutes: { sai: 'khuôn' } })) as never,
        onUsage: () => {
          called++
          throw new Error('bộ đo lỗi')
        }
      })
    ).rejects.toThrow()
    expect(called).toBe(1)
  })
})

describe('chạy cấu hình bằng spawn giả', () => {
  const finding = (quote: string, problem: string): RawFinding => ({ severity: 'must_fix', quote, problem })
  const kb01 = cases[0]
  const sumPrompt = 'Tổng kinh phí dự kiến: 16.750.000 đồng'

  it('event: ghi từng tác nhân, Chủ tọa, thời gian, token; chạy lại thì không gọi lại', async () => {
    const out = join(tmp, 'event.json')
    const calls: string[] = []
    const reply = (prompt: string): Reply => {
      if (prompt.includes('CHỦ TỌA')) {
        return { minutes: { verdict: 'approved_with_changes', reason: 'Cần sửa.', priorities: [{ findingId: 'budget-1', action: 'Sửa tổng.' }, { findingId: 'khong-co-1', action: 'Ma.' }] } }
      }
      if (prompt.includes('Rà NGÂN SÁCH')) return { findings: [finding(sumPrompt, 'Các khoản cộng lại là 17.050.000 đồng, tổng sai.')] }
      if (prompt.includes('Rà NỘI DUNG')) return { fail: 'hết hạn' }
      return { findings: [] }
    }
    const opts: RunEvalOptions = {
      config: 'event',
      variant: 'draft',
      cases,
      outFile: out,
      binaryPath: 'agy',
      today: 'ngày 14 tháng 12 năm 2026',
      only: [kb01.id],
      spawnFn: fakeAgy(reply, calls)
    }
    const run = await runEval(opts)
    const rec = run.cases[kb01.id]
    expect(Object.keys(rec.agents).sort()).toEqual(['budget', 'content', 'format', 'risk'])
    expect(rec.agents.budget.usage?.totalTokens).toBe(1050)
    expect(rec.agents.content.error).toMatch(/hết hạn/)
    expect(rec.chair?.minutes?.verdict).toBe('approved_with_changes')
    expect(rec.chair?.usage?.totalTokens).toBe(1050)
    expect(rec.seconds).toBeGreaterThanOrEqual(0)
    expect(calls).toHaveLength(5)

    const score = scoreCase(kb01, rec, 'event')
    expect(score.caught).toEqual(['tong-du-toan'])
    expect(score.missed).toHaveLength(5)
    expect(score.failedAgents).toEqual(['content'])
    expect(score.hitBy['tong-du-toan']).toEqual(['budget'])
    expect(score.chairUnknownIds).toBe(1)
    expect(score.tokens).toMatchObject({ total: 1050 * 4, calls: 5, measured: 4 })

    // chạy lại cùng tệp: chỉ gọi lại tác nhân bị lỗi
    calls.length = 0
    await runEval({ ...opts, spawnFn: fakeAgy(() => ({ findings: [] }), calls) })
    expect(calls).toHaveLength(1)
    expect(loadRunFile(out)?.cases[kb01.id].agents.content.findings).toEqual([])
  })

  it('từ chối ghi đè tệp của cấu hình khác', async () => {
    const out = join(tmp, 'event.json')
    await expect(
      runEval({ config: 'single', variant: 'draft', cases, outFile: out, binaryPath: 'agy', today: 'x', spawnFn: fakeAgy(() => ({ findings: [] })) })
    ).rejects.toThrow(/cấu hình event/)
  })

  it('single + both: một lượt mỗi bản, bản sạch không có lỗi cài sẵn nên mọi góp ý là ngoài đáp án', async () => {
    const out = join(tmp, 'single.json')
    const calls: string[] = []
    const run = await runEval({
      config: 'single',
      variant: 'both',
      cases,
      outFile: out,
      binaryPath: 'agy',
      today: 'x',
      only: [kb01.id],
      spawnFn: fakeAgy((p) => ({ findings: [finding('Căn cứ Chương trình công tác năm 2026', p.includes('15.950.000') ? 'Không rõ.' : 'Thiếu ngày.')] }), calls)
    })
    expect(Object.keys(run.cases)).toEqual([kb01.id, `${kb01.id}-sach`])
    expect(calls).toHaveLength(2)
    expect(calls[0]).toContain('Bạn làm MỘT MÌNH')
    expect(calls[1]).toContain('15.950.000')
    const clean = scoreCase({ ...cleanVariant(kb01) }, run.cases[`${kb01.id}-sach`], 'single')
    expect(clean.planted).toBe(0)
    expect(clean.extras).toHaveLength(1)
    expect(clean.mustFixExtras).toBe(1)
    // tác nhân đơn không có Chủ tọa
    expect(run.cases[kb01.id].chair).toBeUndefined()
  })

  it('incident: áp sự cố lên dự thảo gốc, ghi chuỗi sự cố đã qua normalizeIncidents, chấm theo expect', async () => {
    const out = join(tmp, 'incident.json')
    const calls: string[] = []
    const incidents = loadIncidents()
    const run = await runEval({
      config: 'incident',
      variant: 'draft',
      cases,
      incidents,
      outFile: out,
      binaryPath: 'agy',
      today: 'x',
      only: ['sc03-cat-kinh-phi-them-doan'],
      spawnFn: fakeAgy((p) => ({ findings: [finding('Tổng kinh phí dự kiến: 16.750.000 đồng', `Sự cố 1: kinh phí còn 80%, chưa có phương án cắt giảm; phải cắt 3.550.000 đồng.`)] }), calls)
    })
    const rec = run.cases['sc03-cat-kinh-phi-them-doan']
    expect(rec.variant).toBe('incident')
    expect(calls).toHaveLength(1)
    expect(calls[0]).toContain('SỰ CỐ CẦN MÔ PHỎNG')
    expect(calls[0]).toContain('16.750.000') // dự thảo gốc (có lỗi) của kb01
    expect(calls[0]).toContain('Kinh phí hội nghị chỉ còn 80%')
    const spec = incidents.find((i) => i.id === 'sc03-cat-kinh-phi-them-doan')!
    expect(rec.incidentTexts).toEqual(incidentTexts(spec))
    expect(rec.incidentTexts!.every((t) => t.length <= 200)).toBe(true)
    expect(incidentExpectations(spec)).toHaveLength(2)
    const sc = scoreRun('x.json', run, cases, incidents).scores[0]
    expect(sc.key).toBe(spec.id)
    expect(sc.caught).toEqual(['sc03-cat-kinh-phi-them-doan/expect-1'])
    expect(rec.agents.incident.findings).toHaveLength(1)
    expect(rec.chair).toBeUndefined()
  })
})

describe('chấm và tổng hợp', () => {
  it('hits khớp lời nêu vấn đề và anchor', () => {
    const e = cases[0].errors[0]
    expect(hits(cases[0].content, e, { severity: 'must_fix', quote: 'Tổng kinh phí dự kiến: 16.750.000 đồng', problem: 'tổng là 17.050.000' })).toBe(true)
    expect(hits(cases[0].content, e, { severity: 'must_fix', quote: 'Căn cứ Chương trình công tác', problem: 'tổng là 17.050.000' })).toBe(false)
    expect(hits(cases[0].content, e, { severity: 'must_fix', quote: 'Tổng kinh phí dự kiến: 16.750.000 đồng', problem: 'chính tả' })).toBe(false)
  })

  it('referenceMentioned nhận các dạng viết số tiền', () => {
    expect(referenceMentioned(18_200_000, 'tổng 18.200.000 đồng')).toBe(true)
    expect(referenceMentioned(18_200_000, 'tổng 18,2 triệu')).toBe(true)
    expect(referenceMentioned(18_200_000, 'tổng 19.200.000 đồng')).toBe(false)
    expect(referenceMentioned(12, 'có 12 gian')).toBe(true)
  })

  it('renderReport tổng hợp thư mục kết quả giả mà không lỗi', async () => {
    const dir = mkdtempSync(join(tmp, 'res-'))
    for (const n of [1, 2]) {
      await runEval({
        config: 'single',
        variant: 'both',
        cases,
        outFile: join(dir, `A-lan${n}.json`),
        binaryPath: 'agy',
        today: 'x',
        only: [cases[0].id],
        spawnFn: fakeAgy(() => ({ findings: n === 1 ? [{ severity: 'must_fix', quote: 'Tổng kinh phí dự kiến: 16.750.000 đồng', problem: 'cộng sai 17.050.000' }] : [] }))
      })
    }
    const md = renderReport(loadScoredRuns(dir, cases), cases)
    expect(md).toContain('| A-lan1.json | single | both |')
    expect(md).toContain('Ổn định, cấu hình single (2 lần)')
    expect(md).toMatch(/kb01-hoi-nghi-tong-ket\/tong-du-toan \| có \| sót \| 1\/2/)
    expect(md).toContain('Bản đối chứng sạch')
  })
})
