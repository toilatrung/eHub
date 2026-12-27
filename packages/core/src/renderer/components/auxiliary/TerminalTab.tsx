import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../../stores/useAppStore'
import { ActionMenu, BarButton, OutlineButton, PaneBar, PrimaryButton } from '../ui/controls'

interface TerminalLine {
  id: string
  stream: 'cmd' | 'stdout' | 'stderr' | 'meta'
  text: string
}

export function TerminalTab(): React.JSX.Element {
  const { projects, activeProjectId } = useAppStore()
  const activeProject = projects.find((p) => p.id === activeProjectId)

  const [command, setCommand] = useState('')
  const [history, setHistory] = useState<string[]>([])
  const [historyIdx, setHistoryIdx] = useState(-1)
  const [lines, setLines] = useState<TerminalLine[]>([])
  const [running, setRunning] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const unsub = window.googleAI.onTerminalOutput((evt) => {
      if (evt.stream === 'meta') {
        setRunning(false)
        setLines((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random()}`,
            stream: 'meta',
            text: evt.exitCode ? `Kết thúc với mã lỗi ${evt.exitCode}` : 'Đã chạy xong'
          }
        ])
      } else {
        setLines((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random()}`,
            stream: evt.stream,
            text: evt.data
          }
        ])
      }
    })
    return () => unsub()
  }, [])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [lines.length])

  const execute = (cmdText: string): void => {
    const trimmed = cmdText.trim()
    if (!trimmed || !activeProject) return

    setHistory((prev) => [trimmed, ...prev.slice(0, 30)])
    setHistoryIdx(-1)
    setCommand('')
    setRunning(true)
    setLines((prev) => [
      ...prev,
      { id: `${Date.now()}-cmd`, stream: 'cmd', text: `PS ${activeProject.name}> ${trimmed}` }
    ])
    void window.googleAI.runTerminalCommand(`cmd-${Date.now()}`, trimmed, activeProject.path)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') {
      e.preventDefault()
      execute(command)
    } else if (e.key === 'ArrowUp' && history.length > 0) {
      e.preventDefault()
      const next = Math.min(historyIdx + 1, history.length - 1)
      setHistoryIdx(next)
      setCommand(history[next])
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (historyIdx <= 0) {
        setHistoryIdx(-1)
        setCommand('')
      } else {
        const next = historyIdx - 1
        setHistoryIdx(next)
        setCommand(history[next])
      }
    }
  }

  const quickCommands = activeProject?.hasIndexRouter
    ? [
        { label: 'Thư mục AI', cmd: 'python -m workflow.workspace' },
        { label: 'Kiểm tra skill', cmd: 'python integrations/vhxh-gemini-antigravity/install.py --check' },
        { label: 'Kiểm thử hệ thống', cmd: 'python -B -m unittest discover -s tests' }
      ]
    : [
        { label: 'Danh sách tệp', cmd: 'Get-ChildItem' },
        { label: 'Trạng thái Git', cmd: 'git status -s' }
      ]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PaneBar label="Lệnh nhanh">
        <div className="-ml-2.5 flex min-w-0 flex-1 items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {quickCommands.map((qc) => (
            <BarButton key={qc.label} disabled={!activeProject || running} title={qc.cmd} onClick={() => execute(qc.cmd)}>
              {qc.label}
            </BarButton>
          ))}
        </div>
        <ActionMenu
          label="Tùy chọn khác"
          items={[
            { label: 'Xóa màn hình', disabled: lines.length === 0, onSelect: () => setLines([]) },
            {
              label: 'Mở cửa sổ PowerShell',
              hint: 'Mở PowerShell riêng tại thư mục dự án',
              disabled: !activeProject,
              onSelect: () => activeProject && void window.googleAI.openExternalPowerShell(activeProject.path)
            }
          ]}
        />
      </PaneBar>

      <div className="min-h-0 flex-1 overflow-y-auto bg-canvas p-3 font-mono text-[12px] leading-relaxed text-ink">
        {lines.length === 0 ? (
          <p className="font-sans text-[13px] text-muted">
            {activeProject ? 'Lệnh chạy trong thư mục của dự án. Kết quả hiện ở đây.' : 'Chọn một dự án để chạy lệnh.'}
          </p>
        ) : (
          lines.map((l) => (
            <pre
              key={l.id}
              className={`whitespace-pre-wrap break-all ${
                l.stream === 'cmd'
                  ? 'mt-3 font-medium text-ink first:mt-0'
                  : l.stream === 'stderr'
                    ? 'text-danger'
                    : 'text-muted'
              }`}
            >
              {l.text}
            </pre>
          ))
        )}
        <div ref={endRef} />
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-line bg-surface px-3 py-2">
        <input
          type="text"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={!activeProject}
          placeholder="Lệnh PowerShell, ví dụ: dir"
          aria-label="Lệnh PowerShell"
          className="pane-input min-w-0 flex-1 font-mono"
        />
        {running ? (
          <OutlineButton onClick={() => void window.googleAI.killTerminalCommand()}>Dừng</OutlineButton>
        ) : (
          <PrimaryButton onClick={() => execute(command)} disabled={!command.trim() || !activeProject}>
            Chạy
          </PrimaryButton>
        )}
      </div>
    </div>
  )
}
