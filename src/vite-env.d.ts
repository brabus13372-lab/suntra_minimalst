/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PORTAL_DEMO_SWITCHER?: string
  readonly VITE_PORTAL_API_MODE?: string
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
