export const SUPPORTED_LANGUAGES = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    speechLang: 'en-US',
    altSpeechLangs: ['en-IN', 'en-GB', 'en'],
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    speechLang: 'hi-IN',
    altSpeechLangs: ['hi'],
  },
  {
    code: 'es',
    label: 'Spanish',
    nativeLabel: 'Español',
    speechLang: 'es-ES',
    altSpeechLangs: ['es-MX', 'es-US', 'es'],
  },
]

export const LANGUAGE_MAP = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((item) => [item.code, item])
)

export function getLanguageMeta(code) {
  return LANGUAGE_MAP[code] || LANGUAGE_MAP.en
}
