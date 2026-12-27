import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, CircleAlert, CircleCheck, Loader2, Trash2 } from 'lucide-react'
import { useAppStore } from '../../stores/useAppStore'
import { usePlanStore } from '../../stores/usePlanStore'
import { ActionMenu, BarButton, IconButton, OutlineButton, PaneBar, PaneEmpty, PrimaryButton } from '../ui/controls'
import { Select } from '../ui/Select'
import { DOC_PLAN_TEMPLATES, type DocPlan, type DocPlanStep } from '@ehub/shared/docPlan'

const DOC_TYPES = [
  'Kế hoạch',
  'Công văn',
  'Tờ trình',
  'Báo cáo',
  'Quyết định',
  'Thông báo',
  'Giấy mời',
  'Biên bản',
  'Chương trình',
  'Văn bản'
]

/** Trước mỗi văn bản là số thứ tự; khi chạy, số đổi thành trạng thái. */
function StepMark({ step, index }: { step: DocPlanStep; index: number }): React.JSX.Element {
  if (step.status === 'running') return <Loader2 aria-label="Đang soạn" className="h-4 w-4 animate-spin text-brand" />
  if (step.status === 'done') return <CircleCheck aria-label="Đã xong" className="h-4 w-4 text-ok" />
  if (step.status === 'error') return <CircleAlert aria-label="Bị lỗi" className="h-4 w-4 text-danger" />
  return <span className="tabular text-[13px] text-muted">{index + 1}</span>
}

function NewPlanMenu({ onDone }: { onDone?: () => void }): React.JSX.Element {
  const createPlan = usePlanStore((s) => s.createPlan)
  const row = 'press block w-full rounded-md px-3 py-2.5 text-left hover:bg-sunken'
  return (
    <div className="-mx-3 w-[calc(100%+24px)]">
      {DOC_PLAN_TEMPLATES.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => {
            createPlan({ templateId: t.id })
            onDone?.()
          }}
          className={row}
        >
          <span className="block text-[13px] font-medium text-ink">{t.name}</span>
          <span className="block text-[12px] text-muted">{t.description}</span>
        </button>
      ))}
      <button
        type="button"
        onClick={() => {
          createPlan()
          onDone?.()
        }}
        className={row}
      >
        <span className="block text-[13px] font-medium text-ink">Kế hoạch trống</span>
        <span className="block text-[12px] text-muted">Tự thêm từng văn bản</span>
      </button>
    </div>
  )
}

function StepRow({
  plan,
  step,
  index,
  locked
}: {
  plan: DocPlan
  step: DocPlanStep
  index: number
  locked: boolean
}): React.JSX.Element {
  const { updateStep, removeStep, moveStep, resetStep, runSingleStep } = usePlanStore()
  const openMessageDocument = useAppStore((s) => s.openMessageDocument)
  const selectConversation = useAppStore((s) => s.selectConversation)
  const [open, setOpen] = useState(step.status !== 'done')
  const editable = !locked && step.status !== 'running'

  return (
    <li className="border-t border-line first:border-t-0">
      <div className="flex min-h-11 items-center gap-2 py-1">
        <span className="flex w-6 shrink-0 justify-center">
          <StepMark step={step} index={index} />
        </span>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-1 text-left"
          title={step.title}
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] text-ink">{step.title || 'Chưa đặt tên'}</span>
            <span className="block text-[12px] text-muted">{step.docType}</span>
          </span>
          <ChevronRight className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${open ? 'rotate-90' : ''}`} />
        </button>
        {step.status === 'done' && plan.conversationId && step.messageId && (
          <BarButton
            onClick={() => {
              selectConversation(plan.conversationId!)
              openMessageDocument(plan.conversationId!, step.messageId!)
            }}
            title="Xem văn bản trong tab Tài liệu"
          >
            Xem
          </BarButton>
        )}
      </div>

      {step.error && <p className="mb-2 ml-8 text-[12px] text-danger">{step.error}</p>}

      {open && (
        <div className="space-y-2 pb-4 pl-8">
          <div className="flex min-w-0 gap-2">
            <Select
              aria-label="Loại văn bản"
              value={DOC_TYPES.includes(step.docType) ? step.docType : 'Văn bản'}
              disabled={!editable}
              onChange={(docType) => updateStep(plan.id, step.id, { docType })}
              options={DOC_TYPES.map((t) => ({ value: t, label: t }))}
              className="w-32 shrink-0"
            />
            <input
              value={step.title}
              disabled={!editable}
              onChange={(e) => updateStep(plan.id, step.id, { title: e.target.value })}
              className="pane-input min-w-0 flex-1"
              aria-label="Tên văn bản"
              placeholder="Tên văn bản"
            />
          </div>
          <textarea
            value={step.instructions}
            disabled={!editable}
            onChange={(e) => updateStep(plan.id, step.id, { instructions: e.target.value })}
            rows={3}
            className="pane-input h-auto resize-y py-1.5 leading-relaxed"
            placeholder="Thời gian, đối tượng, số liệu cần có trong văn bản này"
            aria-label="Yêu cầu nội dung"
          />
          <div className="flex items-center gap-1">
            <OutlineButton disabled={locked} onClick={() => void runSingleStep(plan.id, step.id)}>
              {step.status === 'done' || step.status === 'error' ? 'Soạn lại' : 'Chỉ soạn văn bản này'}
            </OutlineButton>
            {step.outputPath && (
              <BarButton
                onClick={() => void window.googleAI.openPath(step.outputPath!)}
                title={`Mở bằng Word: ${step.outputPath}`}
              >
                Mở bằng Word
              </BarButton>
            )}
            {step.status === 'done' && (
              <BarButton
                disabled={locked}
                onClick={() => resetStep(plan.id, step.id)}
                title="Đánh dấu chưa soạn để lần chạy sau soạn lại"
              >
                Đánh dấu chưa soạn
              </BarButton>
            )}
            <span className="flex-1" />
            <IconButton label="Đưa lên trên" disabled={!editable} onClick={() => moveStep(plan.id, step.id, -1)}>
              <ArrowUp className="h-4 w-4" />
            </IconButton>
            <IconButton label="Đưa xuống dưới" disabled={!editable} onClick={() => moveStep(plan.id, step.id, 1)}>
              <ArrowDown className="h-4 w-4" />
            </IconButton>
            <IconButton label="Xóa văn bản này" disabled={!editable} onClick={() => removeStep(plan.id, step.id)}>
              <Trash2 className="h-4 w-4" />
            </IconButton>
          </div>
        </div>
      )}
    </li>
  )
}

export function PlanTab(): React.JSX.Element {
  const activeProjectId = useAppStore((s) => s.activeProjectId)
  const { plans, activePlanId, runningPlanId, setActivePlan, updatePlan, deletePlan, addStep, runPlan, pause } =
    usePlanStore()
  const [showNew, setShowNew] = useState(false)

  const projectPlans = useMemo(
    () => plans.filter((p) => p.projectId === activeProjectId),
    [plans, activeProjectId]
  )
  const plan = projectPlans.find((p) => p.id === activePlanId) ?? projectPlans[0]
  const running = runningPlanId !== null
  const thisRunning = plan !== undefined && runningPlanId === plan.id
  const doneCount = plan?.steps.filter((s) => s.status === 'done').length ?? 0
  const total = plan?.steps.length ?? 0

  if (!activeProjectId) {
    return <PaneEmpty title="Chưa chọn dự án">Chọn một dự án ở thanh bên trái để lập kế hoạch soạn văn bản.</PaneEmpty>
  }

  if (!plan || showNew) {
    return (
      <PaneEmpty
        title="Soạn nhiều văn bản theo kế hoạch"
        actions={
          <>
            <NewPlanMenu onDone={() => setShowNew(false)} />
            {plan && (
              <BarButton className="-ml-2.5" onClick={() => setShowNew(false)}>
                Quay lại kế hoạch đang mở
              </BarButton>
            )}
          </>
        }
      >
        AI soạn lần lượt, văn bản sau dùng thông tin của văn bản trước. Mỗi văn bản được lưu thành tệp Word trong thư
        mục Ke-hoach của dự án. Bạn cũng có thể chọn cách làm “Theo kế hoạch” ở ô chat để AI tự lập danh sách.
      </PaneEmpty>
    )
  }

  const locked = running

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PaneBar label="Kế hoạch">
        <Select
          aria-label="Chọn kế hoạch"
          value={plan.id}
          onChange={setActivePlan}
          options={projectPlans.map((p) => ({ value: p.id, label: p.name }))}
          className="max-w-72 flex-1"
        />
        <span className="flex-1" />
        <ActionMenu
          label="Việc khác với kế hoạch"
          items={[
            { label: 'Lập kế hoạch mới', disabled: running, onSelect: () => setShowNew(true) },
            {
              label: 'Xóa kế hoạch này',
              danger: true,
              disabled: thisRunning,
              onSelect: () => {
                if (window.confirm(`Xóa kế hoạch "${plan.name}"? Các tệp Word đã lưu vẫn được giữ.`)) deletePlan(plan.id)
              }
            }
          ]}
        />
      </PaneBar>

      <div className="min-h-0 flex-1 overflow-y-auto bg-surface px-4 py-4">
        <input
          value={plan.name}
          disabled={locked}
          onChange={(e) => updatePlan(plan.id, { name: e.target.value })}
          className="mb-3 w-full bg-transparent text-[17px] font-semibold text-ink outline-none"
          aria-label="Tên kế hoạch"
        />
        <label className="block text-[13px]">
          <span className="mb-1.5 block text-ink">Bối cảnh chung</span>
          <textarea
            value={plan.goal}
            disabled={locked}
            onChange={(e) => updatePlan(plan.id, { goal: e.target.value })}
            rows={2}
            placeholder="Đơn vị, thời gian, căn cứ, số liệu dùng cho mọi văn bản"
            className="pane-input h-auto resize-y py-1.5 leading-relaxed"
          />
        </label>

        {plan.status === 'drafting' ? (
          <p className="mt-5 flex items-center gap-2 text-[13px] text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-brand" />
            AI đang lập danh sách văn bản, tiến trình hiện ở khung chat.
          </p>
        ) : (
          <>
            <h3 className="mb-1 mt-6 text-[13px] font-medium text-ink">Văn bản cần soạn</h3>
            <ol>
              {plan.steps.map((step, i) => (
                <StepRow key={step.id} plan={plan} step={step} index={i} locked={locked} />
              ))}
            </ol>
            <BarButton className="-ml-2.5 mt-1" disabled={locked} onClick={() => addStep(plan.id)}>
              Thêm văn bản
            </BarButton>
          </>
        )}
      </div>

      <div className="flex h-12 shrink-0 items-center gap-3 border-t border-line bg-surface px-3">
        <span className="tabular min-w-0 flex-1 truncate text-[13px] text-muted">
          {thisRunning
            ? `Đang soạn, xong ${doneCount} trong ${total} văn bản`
            : running
              ? 'Một kế hoạch khác đang chạy.'
              : total > 0
                ? `Xong ${doneCount} trong ${total} văn bản`
                : 'Chưa có văn bản nào trong danh sách.'}
        </span>
        {thisRunning ? (
          <OutlineButton onClick={pause}>Tạm dừng</OutlineButton>
        ) : (
          <PrimaryButton
            disabled={running || plan.status === 'drafting' || total === 0 || doneCount === total}
            onClick={() => void runPlan(plan.id)}
          >
            {doneCount > 0 ? 'Soạn tiếp' : 'Soạn tất cả'}
          </PrimaryButton>
        )}
      </div>
    </div>
  )
}
