import { useTranslation } from 'react-i18next'
import { EditionMark as EgovMark, EditionWordmark as EgovWordmark } from '../brand/EditionMark'
import { PageSection } from '../ui/controls'
import { UpdateSection } from './UpdateSection'

const prose = 'max-w-[68ch] text-[13px] leading-relaxed text-muted'

export function AboutPage(): React.JSX.Element {
  const { t } = useTranslation()

  return (
    <article className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[720px] px-4 py-6 @xl:px-6 @xl:py-8">
        <div className="mb-8">
          <div className="flex items-center gap-3">
            <EgovMark size={48} />
            <div>
              <h2 className="m-0 leading-none">
                <EgovWordmark className="text-[24px]" />
              </h2>
              <p className="mt-1 text-[12px] text-muted">{t('app.subtitle')}</p>
            </div>
          </div>
          <p className={`mt-4 ${prose}`}>{t('settings.about.description')}</p>
        </div>

        {/* Mục đầu cũng cần đường kẻ vì đứng sau phần giới thiệu. */}
        <div className="border-t border-line pt-8">
          <PageSection title={t('settings.about.missionTitle')}>
            <p className={prose}>{t('settings.about.mission')}</p>
          </PageSection>
          <PageSection title={t('settings.about.goalsTitle')}>
            <ul className={`list-disc space-y-1 pl-5 ${prose}`}>
              <li>{t('settings.about.documentGoal')}</li>
              <li>{t('settings.about.workflowGoal')}</li>
              <li>{t('settings.about.reviewGoal')}</li>
            </ul>
          </PageSection>
          <UpdateSection />
          <PageSection title={t('settings.about.developers')}>
            <dl className="text-[13px]">
              <div className="py-3">
                <dt className="font-medium text-ink">Trịnh Văn Thành</dt>
                <dd className="mt-0.5 text-muted">{t('settings.about.thanhRole')}</dd>
              </div>
              <div className="border-t border-line py-3">
                <dt className="font-medium text-ink">Trịnh Quang Trung</dt>
                <dd className="mt-0.5 text-muted">{t('settings.about.trungRole')}</dd>
              </div>
            </dl>
          </PageSection>
        </div>
        <footer className="border-t border-line pt-4 text-[12px] leading-5 text-muted">
          <p>{t('settings.about.copyright')}</p>
          <p>{t('settings.about.license')}</p>
        </footer>
      </div>
    </article>
  )
}
