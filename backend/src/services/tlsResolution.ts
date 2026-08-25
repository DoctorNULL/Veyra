/**
 * TLS-verification precedence (Phase 12, enhancement spec Section 2):
 * Request > Environment > Project. "Global" (`config.security.verifyTlsDefault`)
 * is not a fourth live tier consulted here — it only seeds a brand-new
 * project's `settings.verifyTls` at creation time (`ProjectService#create`).
 * Once a project exists its own setting is always a concrete boolean, so the
 * chain only ever needs to look past a `null` (explicit "inherit") at the
 * environment and request levels.
 */
export function resolveEffectiveVerifyTls(
  projectSetting: boolean,
  environmentSetting: boolean | null | undefined,
  requestSetting: boolean | null | undefined
): boolean {
  if (requestSetting !== null && requestSetting !== undefined) {
    return requestSetting;
  }
  if (environmentSetting !== null && environmentSetting !== undefined) {
    return environmentSetting;
  }
  return projectSetting;
}
