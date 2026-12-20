// The one list of files that record the version, shared by set-version and check-version-sync.
export const PACKAGES = [
  'application/package.json',
  'application/apps/api/package.json',
  'application/apps/frontend/package.json',
  'application/packages/shared/package.json',
]
export const LOCK = 'application/package-lock.json'
// Workspace entries inside the lockfile ('' is the root package).
export const LOCK_ENTRIES = ['', 'apps/api', 'apps/frontend', 'packages/shared']
