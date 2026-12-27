import edition from '@ehub/edition'
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { ScheduledTask } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { ActionMenu, BarButton, BarMeta, Field, PaneBar, PaneEmpty, PrimaryButton, Switch } from '../ui/controls'
import { Select } from '../ui/Select'

const INTERVALS = [
  [15, 'Mỗi 15 phút'],
  [60, 'Mỗi giờ'],
  [240, 'Mỗi 4 giờ'],
  [1440, 'Mỗi ngày'],
  [10080, 'Mỗi tuần']
] as const

function intervalText(minutes: number): string {
  const known = INTERVALS.find(([m]) => m === minutes)
  if (known) return known[1]
  return minutes >= 1440 ? `Mỗi ${minutes / 1440} ngày` : `Mỗi ${minutes} phút`
}

export function ScheduledTasksTab(): React.JSX.Element {
  const { projects, activeProjectId, scheduledTasks, setScheduledTasks } = useAppStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)

  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [prompt, setPrompt] = useState('')
  const [intervalMinutes, setIntervalMinutes] = useState(60)
  const [expandedOutputId, setExpandedOutputId] = useState<string | null>(null)

  const projectTasks = scheduledTasks.filter((t) => t.projectId === activeProjectId)

  const handleCreate = async (): Promise<void> => {
    if (!activeProject || !name.trim() || !prompt.trim()) return
    const now = Date.now()
    const task: ScheduledTask = {
      id: `task-${now.toString(36)}`,
      name: name.trim(),
      projectId: activeProject.id,
      projectPath: activeProject.path,
      prompt: prompt.trim(),
      intervalMinutes: Math.max(5, intervalMinutes),
      enabled: true,
      createdAt: now,
      nextRunAt: now + Math.max(5, intervalMinutes) * 60_000
    }
    const updated = await window.googleAI.upsertScheduledTask(task)
    setScheduledTasks(updated)
    setName('')
    setPrompt('')
    setShowForm(false)
  }

  const handleToggle = async (task: ScheduledTask): Promise<void> => {
    const updated = await window.googleAI.upsertScheduledTask({
      ...task,
      enabled: !task.enabled,
      nextRunAt: !task.enabled ? Date.now() + task.intervalMinutes * 60_000 : task.nextRunAt
    })
    setScheduledTasks(updated)
  }

  const handleDelete = async (taskId: string): Promise<void> => {
    const updated = await window.googleAI.deleteScheduledTask(taskId)
    setScheduledTasks(updated)
  }

  if (projectTasks.length === 0 && !showForm) {
    return (
      <PaneEmpty
        title="Chưa có lịch nào"
        actions={
          <PrimaryButton onClick={() => setShowForm(true)} disabled={!activeProject}>
            Thêm lịch
          </PrimaryButton>
        }
      >
        Đặt lịch để {edition.productName} tự rà tiến độ hoặc tổng hợp báo cáo theo chu kỳ.
      </PaneEmpty>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PaneBar label="Lịch chạy">
        <BarMeta>{projectTasks.length} lịch trong dự án này</BarMeta>
        <span className="flex-1" />
        {!showForm && (
          <PrimaryButton onClick={() => setShowForm(true)} disabled={!activeProject}>
            Thêm lịch
          </PrimaryButton>
        )}
      </PaneBar>

      <div className="min-h-0 flex-1 overflow-y-auto px-4">
        {showForm && (
          <form
            className="space-y-3 border-b border-line py-4"
            onSubmit={(e) => {
              e.preventDefault()
              void handleCreate()
            }}
          >
            <Field label="Tên việc">
              <input
                autoFocus
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ví dụ: Rà hạn việc hằng ngày"
                className="pane-input"
              />
            </Field>
            <Field label={`Yêu cầu giao cho ${edition.productName}`}>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                placeholder="Ví dụ: Kiểm tra các việc sắp đến hạn và tóm tắt"
                className="pane-input h-auto resize-y py-1.5 leading-relaxed"
              />
            </Field>
            <div className="flex items-end justify-between gap-3">
              <Field label="Chạy lại">
                <Select
                  value={intervalMinutes}
                  onChange={setIntervalMinutes}
                  options={INTERVALS.map(([m, label]) => ({ value: m, label }))}
                  className="w-40"
                />
              </Field>
              <div className="flex gap-1">
                <BarButton onClick={() => setShowForm(false)}>Hủy</BarButton>
                <PrimaryButton type="submit" disabled={!name.trim() || !prompt.trim()}>
                  Lưu lịch
                </PrimaryButton>
              </div>
            </div>
          </form>
        )}

        {projectTasks.map((task) => {
          const showOut = expandedOutputId === task.id
          const running = task.lastStatus === 'running'
          return (
            <article key={task.id} className="border-b border-line py-4 last:border-b-0">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-[13px] font-medium text-ink">{task.name}</h3>
                  <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{task.prompt}</p>
                </div>
                <Switch
                  label={`Tự chạy: ${task.name}`}
                  checked={task.enabled}
                  onChange={() => void handleToggle(task)}
                />
              </div>
              <div className="mt-1 flex items-center gap-1">
                <span className="tabular flex min-w-0 flex-1 items-center gap-1.5 text-[12px] text-muted">
                  {running && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brand" />}
                  <span className="truncate">
                    {intervalText(task.intervalMinutes)}
                    {running
                      ? ', đang chạy'
                      : task.lastRunAt
                        ? `, lần gần nhất ${new Date(task.lastRunAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' })}`
                        : ', chưa chạy lần nào'}
                    {!running && task.lastStatus === 'error' && <span className="text-danger">, bị lỗi</span>}
                  </span>
                </span>
                {task.lastOutput && (
                  <BarButton aria-expanded={showOut} onClick={() => setExpandedOutputId(showOut ? null : task.id)}>
                    {showOut ? 'Ẩn kết quả' : 'Xem kết quả'}
                  </BarButton>
                )}
                <ActionMenu
                  label={`Việc khác với ${task.name}`}
                  items={[
                    {
                      label: 'Chạy ngay',
                      disabled: running,
                      onSelect: () => void window.googleAI.runScheduledTaskNow(task.id)
                    },
                    { label: 'Xóa lịch', danger: true, onSelect: () => void handleDelete(task.id) }
                  ]}
                />
              </div>
              {showOut && task.lastOutput && (
                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-sunken p-3 font-sans text-[13px] leading-relaxed text-ink">
                  {task.lastOutput}
                </pre>
              )}
            </article>
          )
        })}
      </div>
    </div>
  )
}
