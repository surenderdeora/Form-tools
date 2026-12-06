/**
 * Drizzle schema (drizzle-kit input). Tables that drizzle-kit cannot model — the monthly
 * partitioned analytics `events` table — are created by custom SQL migrations instead (ADR-0010).
 */
export { loginEvents, recoveryCodes, sessions, users } from './auth';
export { contactMessages } from './contact';
export {
  contentOverrides,
  guides,
  media,
  presetRevisions,
  presets,
  redirects,
  type PresetData,
} from './content';
export { auditLog, integrationSecrets, settings } from './settings';
