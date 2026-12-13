/**
 * Minimal semantic-version matcher used by the in-app updater.
 *
 * Parses versions such as "0.1.2", "v0.1.2", and "1.0.0-beta.1" into a
 * numeric core plus prerelease identifiers, then compares them following
 * semver precedence rules:
 *  - compare major/minor/patch numerically (missing parts count as 0)
 *  - a release version outranks the same version with a prerelease
 *  - prerelease identifiers compare numerically when both are numeric,
 *    numeric identifiers rank below alphanumeric ones, and a shorter
 *    prerelease list ranks below a longer one with an equal prefix
 */

export interface ParsedVersion {
  core: [number, number, number];
  prerelease: Array<number | string>;
}

export function parseVersion(input: string): ParsedVersion {
  const trimmed = input.trim().replace(/^v/i, '');
  const dashIndex = trimmed.indexOf('-');
  const corePart = dashIndex >= 0 ? trimmed.slice(0, dashIndex) : trimmed;
  const prePart = dashIndex >= 0 ? trimmed.slice(dashIndex + 1) : '';

  const nums = corePart.split('.').map((part) => {
    const n = Number.parseInt(part, 10);
    return Number.isFinite(n) ? n : 0;
  });
  const core: [number, number, number] = [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];

  const prerelease = prePart
    ? prePart.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part))
    : [];

  return { core, prerelease };
}

/**
 * Returns a negative number when `a` is older than `b`, zero when they are
 * equal, and a positive number when `a` is newer than `b`.
 */
export function compareVersions(a: string, b: string): number {
  const va = parseVersion(a);
  const vb = parseVersion(b);

  for (let i = 0; i < 3; i += 1) {
    if (va.core[i] !== vb.core[i]) {
      return va.core[i] - vb.core[i];
    }
  }

  if (va.prerelease.length === 0 && vb.prerelease.length === 0) return 0;
  if (va.prerelease.length === 0) return 1;
  if (vb.prerelease.length === 0) return -1;

  const len = Math.max(va.prerelease.length, vb.prerelease.length);
  for (let i = 0; i < len; i += 1) {
    const pa = va.prerelease[i];
    const pb = vb.prerelease[i];
    if (pa === undefined) return -1;
    if (pb === undefined) return 1;
    if (pa === pb) continue;
    if (typeof pa === 'number' && typeof pb === 'number') return pa - pb;
    if (typeof pa === 'number') return -1;
    if (typeof pb === 'number') return 1;
    return pa < pb ? -1 : 1;
  }
  return 0;
}

export function isNewerVersion(candidate: string, current: string): boolean {
  return compareVersions(candidate, current) > 0;
}
