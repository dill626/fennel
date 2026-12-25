/// <reference types="astro/client" />

interface ImportMetaEnv {
  /** Waline 服务端地址，例如 https://comments.example.com */
  readonly PUBLIC_WALINE_SERVER_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
