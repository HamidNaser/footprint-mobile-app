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
  // iPhone inside an `all` run: where the build can be found, never a claim of an upload.
  const iphoneInAll = (p) => {
    if (p === 'preview') return 'an install link on the build page';
    if (p === 'development-device') return 'an install link on the build page, for a person with a development setup';
    if (p === 'production') return 'a build artifact only';
    return 'the build page';
  };
  if (platform === 'android') return android();
  if (platform === 'all') return `Android: ${android()}; iPhone: ${iphoneInAll(profile)}`;
  if (platform === 'ios') return submit === 'true' ? 'TestFlight' : 'a build on the build page';
  return 'unknown platform';
}

function platformLabelFor(platform) {
  if (platform === 'all') return `${platformLabel('android')} and ${platformLabel('ios')}`;
  return Object.hasOwn(PLATFORM_LABELS, platform) ? platformLabel(platform) : 'unknown platform';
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

const FAILED_STATUSES = ['ERRORED', 'CANCELED', 'CANCELLED'];

/**
 * What happened to one phone's build: 'success' (finished, link readable), 'unreadable'
 * (looks successful but no usable build id), 'unfinished' (EAS still has it queued or running)
 * or 'failed'. `prefix` is ANDROID or IOS.
 */
function outcomeFor(prefix, url) {
  const status = env(`${prefix}_BUILD_STATUS`).trim().toUpperCase();
  if (status === 'FINISHED') return url ? 'success' : 'unreadable';
  if (FAILED_STATUSES.includes(status)) return 'failed';
  if (status !== '') return 'unfinished';
  return env('JOB_STATUS') === 'success' ? 'unreadable' : 'failed';
}

const PREFIXES = { android: 'ANDROID', ios: 'IOS' };

// The words that differ per phone, for a build that finished and has a link.
function readyLines(platform, profile, url) {
  if (platform === 'android') {
    if (profile === 'production')
      return [
        'This is a build artifact only, not an install link. It is an app bundle kept for Google Play later and cannot be installed straight onto a phone.',
        '',
        `[The build's page](${url})`,
      ];
    return [
      profile === 'development-device'
        ? 'This build is for a person with a development setup, not for family testers.'
        : 'The Android build is ready.',
      '',
      `[Open the build page](${url})`,
      '',
      'Open it on the Android phone and choose install.',
    ];
  }
  // iPhone: only ever written inside an `all` run (iPhone-only runs keep their own steps).
  if (profile === 'production')
    return [
      'This is a build artifact only. Nothing reached TestFlight.',
      '',
      `[The build's page](${url})`,
    ];
  if (profile === 'development-device')
    return [
      'This build is for a person with a development setup, not for family testers.',
      '',
      `[Open the build page](${url})`,
    ];
  return [
    'The iPhone build is ready. It is an ad-hoc build, so it will not appear in TestFlight.',
    '',
    `[Open the build page](${url})`,
    '',
    'Open it on the iPhone and press Install.',
    '',
    'Delete the existing FootPrint first. iOS will not replace an app signed a different way, and deleting takes the local database with it, so let sync finish before you do.',
  ];
}

// One phone's section (T004 Android, T007 iPhone). T011 adds the Maps-key line.
function phoneSection(platform) {
  const prefix = PREFIXES[platform];
  const label = platformLabel(platform);
  const url = buildLink(env(`${prefix}_BUILD_ID`));
  const outcome = outcomeFor(prefix, url);
  const lines = [`### ${label}`, ''];
  if (outcome === 'failed') {
    lines.push(
      `The ${label} build failed. There is no link to install.`,
      '',
      `Look in this run's log, and in the [list of builds](${BUILDS_URL}).`,
    );
  } else if (outcome === 'unfinished') {
    lines.push(
      `The ${label} build did not finish during this run. There is no link to install.`,
      '',
      `Check the [list of builds](${BUILDS_URL}) for it.`,
    );
  } else if (outcome === 'unreadable') {
    lines.push(
      `The ${label} build looks finished, but its link could not be read back.`,
      '',
      `Find it in the [list of builds](${BUILDS_URL}).`,
    );
  } else {
    lines.push(...readyLines(platform, env('PROFILE'), url));
  }
  lines.push('', `Build number: ${cell(env(`${prefix}_BUILD_NUMBER`).trim() || 'unknown')}`);
  if (platform === 'android') {
    // T011: the map needs the Android Maps key in Expo (FR-009). Shown whenever this section shows.
    const mapsKey = env('MAPS_KEY').trim();
    if (mapsKey === 'missing')
      lines.push('', 'The map will be blank until the Android Maps key is set in Expo (GOOGLE_MAPS_ANDROID_API_KEY).');
    else if (mapsKey !== 'set')
      lines.push('', 'Reminder: the map needs the Android Maps key (GOOGLE_MAPS_ANDROID_API_KEY) set in Expo. This run could not check it.');
  }
  lines.push('');
  return lines;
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
  const platforms = platform === 'all' ? ['ios', 'android'] : platform === 'android' ? ['android'] : platform === 'ios' ? ['ios'] : [];
  for (const p of platforms) lines.push(...phoneSection(p));
  if (!['android', 'ios', 'all'].includes(platform))
    lines.push('Unknown platform: the summary cannot say what was built or where to find it.', '');
  return lines.join('\n');
}

const MODES = { building, result };
const mode = process.argv[2];

if (!Object.hasOwn(MODES, mode)) {
  process.stderr.write('Usage: node scripts/release-summary.mjs <building|result>\n');
  process.exit(2);
}
process.stdout.write(guard(MODES[mode]()) + '\n');
