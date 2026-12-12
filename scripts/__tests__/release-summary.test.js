/**
 * 044 T003: release-summary.mjs, run through its contract (jest cannot import .mjs).
 */
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.join(__dirname, '..', 'release-summary.mjs');

function run(mode, inputs = {}) {
  const args = mode === undefined ? [script] : [script, mode];
  const r = spawnSync(process.execPath, args, {
    env: { PATH: process.env.PATH, ...inputs },
    encoding: 'utf8',
  });
  return { out: r.stdout, err: r.stderr, status: r.status };
}

const base = {
  PLATFORM: 'android',
  PROFILE: 'preview',
  SUBMIT: 'false',
  BRANCH: 'feature/x',
  COMMIT: 'abcdef1234567890',
  COMMIT_SUBJECT: 'Fix the thing',
};

// Built at runtime so no key-shaped literal sits in the repo.
const fakeGoogleKey = 'AIza' + 'x'.repeat(35);
const fakeGithubToken = 'ghp_' + 'a'.repeat(30);
const fakePem = '-----BEGIN ' + 'PRIVATE KEY-----';
const fakeLong = 'Ab1' + 'Cd2'.repeat(15);

describe('CLI shape', () => {
  test('unknown mode prints usage on stderr and exits 2', () => {
    const r = run('nonsense', base);
    expect(r.status).toBe(2);
    expect(r.err).toMatch(/usage/i);
    expect(r.out).toBe('');
  });
  test('missing mode prints usage on stderr and exits 2', () => {
    const r = run(undefined, base);
    expect(r.status).toBe(2);
    expect(r.err).toMatch(/usage/i);
  });
});

describe('building', () => {
  test('prints a table with branch, short commit and subject, platform, profile', () => {
    const r = run('building', base);
    expect(r.status).toBe(0);
    for (const h of ['Branch', 'Commit', 'Platform', 'Profile', 'Where it lands']) {
      expect(r.out).toContain(h);
    }
    expect(r.out).toContain('feature/x');
    expect(r.out).toContain('abcdef1');
    expect(r.out).not.toContain('abcdef1234567890');
    expect(r.out).toContain('Fix the thing');
    expect(r.out).toContain('Android');
    expect(r.out).toContain('preview');
  });

  test('android never mentions TestFlight or iPhone', () => {
    for (const profile of ['preview', 'development-device', 'production']) {
      const r = run('building', { ...base, PROFILE: profile });
      expect(r.out).not.toMatch(/testflight|iphone/i);
    }
  });

  test('preview and development-device are install links from the build page', () => {
    expect(run('building', base).out).toMatch(/install link/i);
    const dev = run('building', { ...base, PROFILE: 'development-device' }).out;
    expect(dev).toMatch(/install link/i);
    expect(dev).toMatch(/development/i);
  });

  test('android production without upload is a build artifact only, no Play claim', () => {
    const r = run('building', { ...base, PROFILE: 'production' });
    expect(r.out).toMatch(/build artifact/i);
    expect(r.out).not.toMatch(/google play|play store/i);
  });

  test('all names each platform', () => {
    const r = run('building', { ...base, PLATFORM: 'all' });
    expect(r.out).toContain('Android');
    expect(r.out).toContain('iPhone');
  });

  test('pipes and backticks in free text cannot break the table', () => {
    const r = run('building', { ...base, COMMIT_SUBJECT: 'a | b `c`' });
    expect(r.out).toContain('a \\| b \\`c\\`');
  });
});

describe('build page link helper', () => {
  const link = (id) =>
    `https://expo.dev/accounts/hamid.naser/projects/footprint-mobile-app/builds/${id}`;

  test('result links a well-formed id', () => {
    const r = run('result', { ...base, JOB_STATUS: 'success', ANDROID_BUILD_STATUS: 'FINISHED', ANDROID_BUILD_ID: 'fake-build-id' });
    expect(r.out).toContain(link('fake-build-id'));
  });
  test('malformed ids give no link', () => {
    for (const id of ['bad id', 'a/b', 'x'.repeat(65), '../../etc', 'id?x=1']) {
      const r = run('result', { ...base, JOB_STATUS: 'success', ANDROID_BUILD_ID: id });
      expect(r.out).not.toContain('/builds/');
    }
  });
});

describe('result stub', () => {
  test('prints result, branch, sha, submitted and actor', () => {
    const r = run('result', { ...base, JOB_STATUS: 'success', SHA: 'deadbeefcafe', ACTOR: 'octocat' });
    expect(r.status).toBe(0);
    expect(r.out).toContain('success');
    expect(r.out).toContain('feature/x');
    expect(r.out).toContain('deadbeefcafe');
    expect(r.out).toContain('@octocat');
    expect(r.out).toMatch(/Submitted/);
  });
});

describe('FR-012 secret guard', () => {
  test.each([
    ['google key', fakeGoogleKey],
    ['github token', fakeGithubToken],
    ['pem header', fakePem],
    ['long high-entropy run', fakeLong],
  ])('%s is redacted from BRANCH, COMMIT_SUBJECT and ACTOR', (_n, secret) => {
    const inputs = {
      ...base,
      BRANCH: `b-${secret}`,
      COMMIT_SUBJECT: `s ${secret} e`,
      ACTOR: secret,
      JOB_STATUS: 'success',
      SHA: 'abc',
    };
    for (const mode of ['building', 'result']) {
      const r = run(mode, inputs);
      expect(r.out).not.toContain(secret);
      expect(r.out).toContain('[redacted]');
    }
  });

  test('the builds url and ordinary text are not redacted', () => {
    const r = run('result', { ...base, JOB_STATUS: 'success', ANDROID_BUILD_ID: 'fake-build-id' });
    expect(r.out).not.toContain('[redacted]');
  });
});

describe('T004 Android section', () => {
  const LIST = 'https://expo.dev/accounts/hamid.naser/projects/footprint-mobile-app/builds';
  const link = (id) => `${LIST}/${id}`;
  const droid = (o = {}) => ({ ...base, JOB_STATUS: 'success', SHA: 'abc', ACTOR: 'octocat', ...o });
  const links = (out) => (out.match(/https:\/\/expo\.dev\S*/g) || []).length;
  const BANNED = /testflight|iphone|delete the existing/i;

  test('success: one build link, open on the Android phone, build number', () => {
    const r = run('result', droid({ ANDROID_BUILD_STATUS: 'FINISHED', ANDROID_BUILD_ID: 'fake-build-id', ANDROID_BUILD_NUMBER: '7' }));
    expect(r.status).toBe(0);
    expect(r.out).toContain(link('fake-build-id'));
    expect(links(r.out)).toBe(1);
    expect(r.out).toMatch(/open (it|this link|the link).*android phone/i);
    expect(r.out).toMatch(/install/i);
    expect(r.out).toMatch(/build number.*7/i);
  });

  test('status is compared case-insensitively', () => {
    const r = run('result', droid({ ANDROID_BUILD_STATUS: 'finished', ANDROID_BUILD_ID: 'fake-build-id' }));
    expect(r.out).toContain(link('fake-build-id'));
  });

  test('empty build number shows unknown', () => {
    const r = run('result', droid({ ANDROID_BUILD_STATUS: 'FINISHED', ANDROID_BUILD_ID: 'fake-build-id' }));
    expect(r.out).toMatch(/build number.*unknown/i);
  });

  test.each(['ERRORED', 'CANCELED'])('%s: failed, no build link, says where to look', (st) => {
    const r = run('result', droid({ JOB_STATUS: 'failure', ANDROID_BUILD_STATUS: st, ANDROID_BUILD_ID: 'fake-build-id' }));
    expect(r.out).toMatch(/android build failed/i);
    expect(r.out).not.toContain('/builds/');
    expect(r.out).toContain(LIST);
    expect(r.out).toMatch(/log/i);
    expect(r.out).not.toMatch(/open it on the android phone/i);
  });

  test('job not success and no finished status: failed, no link', () => {
    const r = run('result', droid({ JOB_STATUS: 'failure', ANDROID_BUILD_ID: 'fake-build-id' }));
    expect(r.out).toMatch(/android build failed/i);
    expect(r.out).not.toContain('/builds/');
  });

  test('success but id not read: says so and points to the builds list', () => {
    for (const o of [
      { ANDROID_BUILD_STATUS: '' },
      { ANDROID_BUILD_STATUS: 'FINISHED', ANDROID_BUILD_ID: '' },
      { ANDROID_BUILD_STATUS: 'FINISHED', ANDROID_BUILD_ID: 'bad id' },
    ]) {
      const r = run('result', droid(o));
      expect(r.out).toMatch(/could not be read/i);
      expect(r.out).toContain(LIST);
      expect(r.out).not.toContain('/builds/');
      expect(r.out).not.toMatch(/android build failed/i);
    }
  });

  test('development-device: for a person with a development setup, not family testers', () => {
    const r = run('result', droid({ PROFILE: 'development-device', ANDROID_BUILD_STATUS: 'FINISHED', ANDROID_BUILD_ID: 'fake-build-id' }));
    expect(r.out).toMatch(/development setup/i);
    expect(r.out).toMatch(/not for family testers/i);
    expect(r.out).toContain(link('fake-build-id'));
  });

  test('production: build artifact only, not an install link, no install instruction', () => {
    const r = run('result', droid({ PROFILE: 'production', ANDROID_BUILD_STATUS: 'FINISHED', ANDROID_BUILD_ID: 'fake-build-id' }));
    expect(r.out).toMatch(/build artifact only/i);
    expect(r.out).toMatch(/not an install link/i);
    expect(r.out).not.toMatch(/open it on the android phone/i);
    expect(links(r.out)).toBe(1);
  });

  test('preview does not carry the development wording', () => {
    const r = run('result', droid({ ANDROID_BUILD_STATUS: 'FINISHED', ANDROID_BUILD_ID: 'fake-build-id' }));
    expect(r.out).not.toMatch(/development setup/i);
  });

  test('banned words never appear, over every profile and status, both modes', () => {
    const profiles = ['preview', 'development-device', 'production'];
    const cases = [
      { ANDROID_BUILD_STATUS: 'FINISHED', ANDROID_BUILD_ID: 'fake-build-id', ANDROID_BUILD_NUMBER: '3' },
      { ANDROID_BUILD_STATUS: 'FINISHED', ANDROID_BUILD_ID: '' },
      { ANDROID_BUILD_STATUS: 'ERRORED', JOB_STATUS: 'failure' },
      { ANDROID_BUILD_STATUS: 'CANCELED', JOB_STATUS: 'cancelled' },
      { ANDROID_BUILD_STATUS: '' },
      { JOB_STATUS: 'failure' },
    ];
    for (const profile of profiles) {
      for (const c of cases) {
        for (const mode of ['building', 'result']) {
          const r = run(mode, droid({ PROFILE: profile, ...c }));
          expect(r.status).toBe(0);
          expect(r.out).not.toMatch(BANNED);
        }
      }
    }
  });

  test('unknown or empty platform: plain unknown-platform line, no iPhone or TestFlight', () => {
    for (const platform of ['', 'windows']) {
      for (const mode of ['building', 'result']) {
        const r = run(mode, droid({ PLATFORM: platform }));
        expect(r.status).toBe(0);
        expect(r.out).not.toMatch(/testflight|iphone/i);
      }
      expect(run('result', droid({ PLATFORM: platform })).out).toMatch(/unknown platform/i);
    }
  });
});
