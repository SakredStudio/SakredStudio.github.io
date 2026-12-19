/// <reference types="vite/client" />

// No key belongs here: every VITE_ value is published with the site (review of 2026-12-18, finding C2).
interface ImportMetaEnv {
  readonly VITE_GO_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
