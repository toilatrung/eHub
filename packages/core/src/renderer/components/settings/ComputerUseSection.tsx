import { useState } from 'react'
import edition from '@ehub/edition'
import { pickFastComputerUseModel, type DesktopWindowItem } from '@ehub/shared/types'
import { useAppStore } from '../../stores/useAppStore'
import { OutlineButton, PageSection, SettingRow, Switch } from '../ui/controls'
import { StatusText } from './parts'

export function ComputerUseSection({ id }: { id: string }): React.JSX.Element {
  const { agyStatus, computerUseStatus, refreshComputerUseStatus, settings, updateSettings } = useAppStore()
  const [windows, setWindows] = useState<DesktopWindowItem[] | null>(null)
  const [scanning, setScanning] = useState(false)
  const fastModel = pickFastComputerUseModel(agyStatus?.models ?? [])

  const handleScan = async (): Promise<void> => {
    setScanning(true)
    try {
      await refreshComputerUseStatus()
      setWindows(await window.googleAI.listDesktopWindows())
    } finally {
      setScanning(false)
    }
  }

  return (
    <PageSection
      id={id}
      title="Điều khiển máy tính"
      description={`Khi trợ lý cần mở trình duyệt hoặc điều khiển ứng dụng trên máy, ${edition.productName} hỏi bạn một lần cho lượt làm việc đó. Bạn đồng ý thì trợ lý làm trọn lượt.`}
    >
      <div>
        <SettingRow title="Trình duyệt" description="Điều khiển bằng Playwright.">
          {computerUseStatus?.browserAvailable ? (
            <StatusText>{computerUseStatus.browserName ?? 'Trình duyệt'} sẵn sàng</StatusText>
          ) : (
            <StatusText tone="warn">Chưa thấy Chrome hoặc Edge</StatusText>
          )}
        </SettingRow>
        <SettingRow
          title="Ứng dụng trên máy"
          description={
            <>
              Điều khiển bằng agent-desktop.
              {computerUseStatus?.binaryPath && (
                <span className="block font-mono [overflow-wrap:anywhere]">{computerUseStatus.binaryPath}</span>
              )}
            </>
          }
        >
          {computerUseStatus?.installed ? (
            <StatusText>
              {computerUseStatus.version ? `Bản ${computerUseStatus.version} sẵn sàng` : 'Sẵn sàng'}
            </StatusText>
          ) : (
            <StatusText tone="warn">Chưa phát hiện</StatusText>
          )}
        </SettingRow>
        {fastModel && (
          <SettingRow
            title="Dùng mô hình nhanh khi điều khiển máy"
            description={`Dùng ${fastModel.name} để rút ngắn thời gian giữa các thao tác. Tắt thì giữ mô hình bạn chọn.`}
          >
            <Switch
              label="Dùng mô hình nhanh khi điều khiển máy"
              checked={Boolean(settings.fastModelForComputerUse)}
              onChange={(fastModelForComputerUse) => void updateSettings({ fastModelForComputerUse })}
            />
          </SettingRow>
        )}
        <SettingRow title="Cửa sổ đang mở" description="Kiểm tra lại và liệt kê các cửa sổ trợ lý nhìn thấy.">
          <OutlineButton onClick={() => void handleScan()} disabled={scanning}>
            {scanning ? 'Đang quét…' : 'Quét cửa sổ'}
          </OutlineButton>
        </SettingRow>
      </div>
      {windows !== null && (
        <div role="status" className="text-[12px] text-muted">
          {windows.length === 0 ? (
            'Không thấy cửa sổ nào.'
          ) : (
            <>
              <p>Thấy {windows.length} cửa sổ:</p>
              <ul className="mt-1 max-h-40 overflow-y-auto">
                {windows.slice(0, 15).map((w) => (
                  <li key={w.id} className="flex h-7 items-center justify-between gap-4">
                    <span className="truncate text-ink">{w.title}</span>
                    <span className="shrink-0">{w.app}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </PageSection>
  )
}
