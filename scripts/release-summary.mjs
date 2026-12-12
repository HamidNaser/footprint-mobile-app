#!/usr/bin/env node
/**
 * 044: writes the Release workflow's step-summary Markdown on stdout.
 *
 *   node scripts/release-summary.mjs building|result
 *
 * Inputs come from the environment (see specs/044-android-install-link/contracts/release-summary.md).
 * Everything printed passes through `guard`, so no key or secret-looking value can reach the
 * summary (FR-012), whatever free text (branch, commit subject, actor) was passed in.
 */

const BUILDS_URL = 'https://expo.dev/accounts/hamid.naser/projects/footprint-mobile-app/builds';
const BUILD_ID = /^[A-Za-z0-9-]{1,64}$/;

const PLATFORM_LABELS = { android: 'Android', ios: 'iPhone' };

export const platformLabel = (p) => PLATFORM_LABELS[p] ?? p;

/** Build-page link, only for an id that looks like a build id. */
export function buildLink(id) {
  return typeof id === 'string' && BUILD_ID.test(id) ? `${BUILDS_URL}/${id}` : null;
}

// Free text goes into table cells: neutralise what would break the table or open code spans.
const cell = (v) =>
  String(v ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/`/g, '\\`');

const SECRET_PATTERNS = [
  /AIza[0-9A-Za-z_-]{35}/g,
  /-----BEGIN [A-Z ]*KEY-----/g,
  /gh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bexp(?:o)?[_-]?(?:token|access)[A-Za-z0-9_=-]*[A-Za-z0-9]{20,}/gi,
];
// 40+ characters of key alphabet that mix upper, lower and digits (a plain hyphenated branch
// name or a lowercase uuid/sha does not).
const LONG_RUN = /[A-Za-z0-9+=_-]{40,}/g;
const looksRandom = (s) => /[A-Z]/.test(s) && /[a-z]/.test(s) && /[0-9]/.test(s);

export function guard(text) {
  let out = text;
  for (const re of SECRET_PATTERNS) out = out.replace(re, '[redacted]');
  return out.replace(LONG_RUN, (m) => (looksRandom(m) ? '[redacted]' : m));
}

const env = (name) => process.env[name] ?? '';

function whereItLands(platform, profile, submit) {
  const android = () => {
    if (profile === 'preview') return 'an install link on the build page';
    if (profile === 'development-device')
      return 'an install link on the build page, for a person with a development setup';
    if (profile === 'production') return 'a build artifact only';
    return 'the build page';
  };
  if (platform === 'android') return android();
  if (platform === 'all') return `Android: ${android()}; iPhone: see its own section`;
  return submit === 'true' ? 'TestFlight' : 'a build on the build page';
}

function platformLabelFor(platform) {
  return platform === 'all' ? `${platformLabel('android')} and ${platformLabel('ios')}` : platformLabel(platform);
}

function commitCell() {
  const short = env('COMMIT').slice(0, 7);
  return [short, env('COMMIT_SUBJECT')].filter(Boolean).join(' ');
}

function building() {
  const platform = env('PLATFORM');
  return [
    '### What is building',
    '',
    '| | |',
    '|---|---|',
    `| Branch | ${cell(env('BRANCH'))} |`,
    `| Commit | ${cell(commitCell())} |`,
    `| Platform | ${cell(platformLabelFor(platform))} |`,
    `| Profile | ${cell(env('PROFILE'))} |`,
    `| Where it lands | ${cell(whereItLands(platform, env('PROFILE'), env('SUBMIT')))} |`,
    '',
  ].join('\n');
}

// Per-platform sections: T004 (Android), T007 (all) and T011 (Maps key) fill these out.
function platformSection(platform) {
  const id = env(platform === 'android' ? 'ANDROID_BUILD_ID' : 'IOS_BUILD_ID');
  const url = buildLink(id);
  return url ? [`### ${platformLabel(platform)}`, '', `[Open the build page](${url})`, ''] : [];
}

function result() {
  const platform = env('PLATFORM');
  const lines = [
    '### Result',
    '',
    '| | |',
    '|---|---|',
    `| Result | ${cell(env('JOB_STATUS'))} |`,
    `| Branch | ${cell(env('BRANCH'))} |`,
    `| Commit SHA | ${cell(env('SHA'))} |`,
    `| Submitted | ${cell(env('SUBMIT'))} |`,
    `| Triggered by | @${cell(env('ACTOR'))} |`,
    '',
  ];
  const platforms = platform === 'all' ? ['android', 'ios'] : platform === 'android' ? ['android'] : [];
  for (const p of platforms) lines.push(...platformSection(p));
  return lines.join('\n');
}

const MODES = { building, result };
const mode = process.argv[2];

if (!Object.hasOwn(MODES, mode)) {
  process.stderr.write('Usage: node scripts/release-summary.mjs <building|result>\n');
  process.exit(2);
}
process.stdout.write(guard(MODES[mode]()) + '\n');
