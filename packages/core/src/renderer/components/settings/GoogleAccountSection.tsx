import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../stores/useAppStore'
import { Field, OutlineButton, PageSection, PrimaryButton, SettingRow } from '../ui/controls'

/** Tài khoản Google của lõi AI: chỉ có ở ấn bản không dùng eHub ID. */
export function GoogleAccountSection({ id }: { id: string }): React.JSX.Element {
  const { t } = useTranslation()
  const { agyStatus, settings, updateSettings, refreshAgyStatus, startGoogleOAuth } = useAppStore()
  const account = agyStatus?.account
  const savedName = settings.accountDisplayName || account?.displayName || ''
  const savedEmail = settings.accountEmail || account?.email || ''
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(savedName)
  const [email, setEmail] = useState(savedEmail)

  useEffect(() => {
    setName(savedName)
    setEmail(savedEmail)
  }, [savedName, savedEmail])

  const handleSave = async (): Promise<void> => {
    await updateSettings({ accountDisplayName: name.trim(), accountEmail: email.trim() })
    await refreshAgyStatus()
    setEditing(false)
  }

  return (
    <PageSection id={id} title="Tài khoản Google">
      {!agyStatus?.authenticated ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-[13px] text-warn">{t('settings.unauthenticated')}</p>
          {agyStatus?.installed && (
            <PrimaryButton onClick={() => void startGoogleOAuth()}>Đăng nhập bằng Google</PrimaryButton>
          )}
        </div>
      ) : editing ? (
        <form
          className="max-w-md space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void handleSave()
          }}
        >
          <Field label="Tên hiển thị">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nguyễn Văn A"
              className="pane-input"
            />
          </Field>
          <Field label="Email Google">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ten@gmail.com"
              className="pane-input"
            />
          </Field>
          <div className="flex gap-2">
            <PrimaryButton type="submit">Lưu</PrimaryButton>
            <OutlineButton onClick={() => setEditing(false)}>Huỷ</OutlineButton>
          </div>
        </form>
      ) : (
        <div>
          <SettingRow
            title={account?.displayName || 'Tài khoản Google'}
            description={account?.email || `${agyStatus.models.length} mô hình sẵn sàng`}
          >
            <OutlineButton onClick={() => setEditing(true)}>Sửa</OutlineButton>
          </SettingRow>
          {agyStatus.installed && (
            <SettingRow title="Dùng tài khoản khác">
              <OutlineButton onClick={() => void startGoogleOAuth()}>Đổi tài khoản</OutlineButton>
            </SettingRow>
          )}
        </div>
      )}
    </PageSection>
  )
}
