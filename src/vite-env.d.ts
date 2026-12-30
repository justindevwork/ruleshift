/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_EDITION?: 'portfolio' | 'company';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare const __RULESHIFT_COMPANY_SCORM_CSS__: string | undefined;

declare module 'virtual:ruleshift-theme';
