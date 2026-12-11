/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PORTAL_DEMO_SWITCHER?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
