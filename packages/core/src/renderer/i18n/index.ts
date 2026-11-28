import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import edition from '@ehub/edition'
import vi from './vi.json'
import en from './en.json'

type Dict = Record<string, unknown>

/** Thay tên sản phẩm trong chuỗi lõi ("eGovAI" → tên ấn bản đang chạy). */
function rebrand(value: unknown): unknown {
  if (typeof value === 'string') return value.split('eGovAI').join(edition.productName)
  if (Array.isArray(value)) return value.map(rebrand)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Dict).map(([k, v]) => [k, rebrand(v)]))
  }
  return value
}

function deepMerge(base: Dict, over: Dict | undefined): Dict {
  if (!over) return base
  const out: Dict = { ...base }
  for (const [k, v] of Object.entries(over)) {
    const b = out[k]
    out[k] =
      v && typeof v === 'object' && !Array.isArray(v) && b && typeof b === 'object' && !Array.isArray(b)
        ? deepMerge(b as Dict, v as Dict)
        : v
  }
  return out
}

void i18n.use(initReactI18next).init({
  resources: {
    vi: { translation: deepMerge(rebrand(vi) as Dict, edition.i18n?.vi) },
    en: { translation: deepMerge(rebrand(en) as Dict, edition.i18n?.en) }
  },
  lng: 'vi',
  fallbackLng: 'vi',
  interpolation: {
    escapeValue: false
  }
})

export default i18n
