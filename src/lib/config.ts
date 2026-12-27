export const PRODUCT_NAME = 'NIGHTFINDER';
export const APP_VERSION = '1.0.0';
export const REPO_URL = 'https://github.com/robinhossainraaj/nightfinder';

/** Evidence older than this (days) is shown as stale and should be re-checked. */
export const STALE_EVIDENCE_DAYS = 90;
/** Activity filter: "recent" means checked/seen within this many days. */
export const RECENT_ACTIVITY_DAYS = 30;

export const LIMITS = {
  MAX_TERMS_PER_JOB: 50,
  MAX_TERM_LENGTH: 120,
  MAX_URL_LENGTH: 2048,
  MAX_IMPORT_ROWS: 5000,
  MAX_IMPORT_CHARS: 1_000_000,
  MAX_EXPORT_ROWS: 10000,
  MAX_NOTE_LENGTH: 1000,
  MAX_TAG_LENGTH: 40,
} as const;
