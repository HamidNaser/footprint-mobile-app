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

describe('T007 all: one labelled section per phone', () => {
  const LIST = 'https://expo.dev/accounts/hamid.naser/projects/footprint-mobile-app/builds';
  const link = (id) => `${LIST}/${id}`;
  const both = (o = {}) => ({
    ...base,
    PLATFORM: 'all',
    JOB_STATUS: 'success',
    SHA: 'abc',
    ACTOR: 'octocat',
    IOS_BUILD_STATUS: 'FINISHED',
    IOS_BUILD_ID: 'fake-ios-id',
    IOS_BUILD_NUMBER: '11',
    ANDROID_BUILD_STATUS: 'FINISHED',
    ANDROID_BUILD_ID: 'fake-droid-id',
    ANDROID_BUILD_NUMBER: '22',
    ...o,
  });
  const split = (out) => {
    const i = out.indexOf('### iPhone');
    const a = out.indexOf('### Android');
    return { iphone: out.slice(i, a), android: out.slice(a), i, a };
  };
  const links = (s) => (s.match(/https:\/\/expo\.dev\S*/g) || []).length;

  test('both succeed: two labelled sections, own link and number each', () => {
    const r = run('result', both());
    expect(r.status).toBe(0);
    const { iphone, android, i, a } = split(r.out);
    expect(i).toBeGreaterThan(-1);
    expect(a).toBeGreaterThan(i);
    expect(iphone).toContain(link('fake-ios-id'));
    expect(iphone).not.toContain('fake-droid-id');
    expect(links(iphone)).toBe(1);
    expect(iphone).toMatch(/build number: 11/i);
    expect(iphone).toMatch(/open it on the iphone/i);
    expect(android).toContain(link('fake-droid-id'));
    expect(android).not.toContain('fake-ios-id');
    expect(links(android)).toBe(1);
    expect(android).toMatch(/build number: 22/i);
  });

  test('iPhone fails, Android succeeds', () => {
    const r = run('result', both({ JOB_STATUS: 'failure', IOS_BUILD_STATUS: 'ERRORED' }));
    const { iphone, android } = split(r.out);
    expect(iphone).toMatch(/iphone build failed/i);
    expect(iphone).not.toContain('/builds/');
    expect(android).toContain(link('fake-droid-id'));
    expect(android).not.toMatch(/failed/i);
  });

  test('Android fails, iPhone succeeds', () => {
    const r = run('result', both({ JOB_STATUS: 'failure', ANDROID_BUILD_STATUS: 'CANCELED' }));
    const { iphone, android } = split(r.out);
    expect(android).toMatch(/android build failed/i);
    expect(android).not.toContain('/builds/');
    expect(iphone).toContain(link('fake-ios-id'));
    expect(iphone).not.toMatch(/failed/i);
  });

  test('both unreadable: each says so, no links', () => {
    const r = run('result', both({ IOS_BUILD_ID: '', ANDROID_BUILD_ID: 'bad id' }));
    const { iphone, android } = split(r.out);
    expect(iphone).toMatch(/iphone build looks finished.*could not be read/i);
    expect(android).toMatch(/android build looks finished.*could not be read/i);
    expect(r.out).not.toContain('/builds/');
  });

  test('upload off: no section claims an upload, over every profile', () => {
    for (const profile of ['preview', 'development-device', 'production']) {
      const r = run('result', both({ PROFILE: profile, SUBMIT: 'false' }));
      expect(r.out).not.toMatch(/uploaded|submitted to|sent to/i);
    }
    const prod = split(run('result', both({ PROFILE: 'production' })).out).iphone;
    expect(prod).toMatch(/build artifact only/i);
    expect(prod).toMatch(/nothing (was sent|reached) .*testflight/i);
  });

  test('all with production and upload on still claims no upload', () => {
    const r = run('result', both({ PROFILE: 'production', SUBMIT: 'true' }));
    expect(r.out).not.toMatch(/uploaded|submitted to|sent to/i);
  });

  test('iPhone development-device is for a person with a development setup', () => {
    const { iphone } = split(run('result', both({ PROFILE: 'development-device' })).out);
    expect(iphone).toMatch(/development setup/i);
  });

  test('Android slice never mentions TestFlight, iPhone or delete the existing', () => {
    for (const profile of ['preview', 'development-device', 'production']) {
      for (const o of [{}, { IOS_BUILD_STATUS: 'ERRORED', JOB_STATUS: 'failure' }, { IOS_BUILD_ID: '' }]) {
        const { android } = split(run('result', both({ PROFILE: profile, ...o })).out);
        expect(android).not.toMatch(/testflight|iphone|delete the existing/i);
      }
    }
  });

  test('platform android output has no iPhone section', () => {
    const r = run('result', both({ PLATFORM: 'android' }));
    expect(r.out).not.toMatch(/iphone/i);
  });
});

// 044 T011: the Maps key line, Android section only.
describe('T011 Maps key line', () => {
  const droid = (o = {}) => ({
    ...base, JOB_STATUS: 'success', SHA: 'abc', ACTOR: 'octocat',
    ANDROID_BUILD_STATUS: 'FINISHED', ANDROID_BUILD_ID: 'fake-build-id', ...o,
  });
  const allRun = (o = {}) => droid({ PLATFORM: 'all', IOS_BUILD_STATUS: 'FINISHED', IOS_BUILD_ID: 'fake-ios-id', ...o });
  const androidSlice = (out) => out.split('### Android')[1] || '';
  const iphoneSlice = (out) => (out.split('### iPhone')[1] || '').split('### Android')[0];

  test('missing: says the map will be blank until the key is set in Expo', () => {
    const r = run('result', droid({ MAPS_KEY: 'missing' }));
    expect(r.out).toMatch(/map will be blank/i);
    expect(r.out).toContain('GOOGLE_MAPS_ANDROID_API_KEY');
    expect(r.out).toMatch(/expo/i);
  });

  test.each(['unknown', '', 'banana'])('%j: a general reminder that this run could not check', (v) => {
    const r = run('result', droid({ MAPS_KEY: v }));
    expect(r.out).toContain('GOOGLE_MAPS_ANDROID_API_KEY');
    expect(r.out).toMatch(/could not check/i);
    expect(r.out).not.toMatch(/map will be blank/i);
  });

  test('absent MAPS_KEY behaves like unknown', () => {
    expect(run('result', droid()).out).toMatch(/could not check/i);
  });

  test('set: adds nothing about the map', () => {
    const r = run('result', droid({ MAPS_KEY: 'set' }));
    expect(r.out).not.toMatch(/GOOGLE_MAPS|blank|map/i);
  });

  test('also shows on a failed Android build', () => {
    const r = run('result', droid({ MAPS_KEY: 'missing', ANDROID_BUILD_STATUS: 'ERRORED', JOB_STATUS: 'failure' }));
    expect(r.out).toMatch(/map will be blank/i);
  });

  test('all run: only the Android section carries it, never the iPhone one', () => {
    const r = run('result', allRun({ MAPS_KEY: 'missing' }));
    expect(androidSlice(r.out)).toMatch(/map will be blank/i);
    expect(iphoneSlice(r.out)).not.toMatch(/map|GOOGLE_MAPS/i);
  });

  test('iPhone-only run never mentions the map', () => {
    const r = run('result', allRun({ PLATFORM: 'ios', MAPS_KEY: 'missing' }));
    expect(r.out).not.toMatch(/map|GOOGLE_MAPS/i);
  });

  test('banned words never appear in the Android section', () => {
    for (const v of ['missing', 'unknown', 'set'])
      for (const profile of ['preview', 'development-device', 'production']) {
        const r = run('result', allRun({ MAPS_KEY: v, PROFILE: profile }));
        expect(androidSlice(r.out)).not.toMatch(/testflight|iphone|delete the existing/i);
      }
  });
});

// Final review fix 1: a build still running is neither "failed" nor "unreadable".
describe('final review: a build that did not finish during this run', () => {
  const LIST = 'https://expo.dev/accounts/hamid.naser/projects/footprint-mobile-app/builds';
  const common = { ...base, SHA: 'abc', ACTOR: 'octocat' };
  const UNFINISHED = ['IN_QUEUE', 'IN_PROGRESS', 'NEW', 'PENDING', 'in_progress'];
  const section = (out, from, to) => {
    const i = out.indexOf(from);
    const j = to ? out.indexOf(to, i + 1) : -1;
    return out.slice(i, j === -1 ? undefined : j);
  };

  test.each(UNFINISHED.flatMap((s) => ['success', 'failure', 'cancelled'].map((j) => [s, j])))(
    'android %s with job %s: did not finish, no link, not failed',
    (status, job) => {
      const r = run('result', { ...common, PLATFORM: 'android', JOB_STATUS: job, ANDROID_BUILD_STATUS: status, ANDROID_BUILD_ID: 'fake-build-id' });
      expect(r.out).toMatch(/android build did not finish during this run/i);
      expect(r.out).toMatch(/check the \[?list of builds/i);
      expect(r.out).toContain(LIST);
      expect(r.out).not.toContain('/builds/');
      expect(r.out).not.toMatch(/android build failed/i);
      expect(r.out).not.toMatch(/could not be read/i);
      expect(r.out).not.toMatch(/testflight|iphone|delete the existing/i);
    },
  );

  test.each(['success', 'failure'])('all, job %s: each section says its own unfinished build, no links', (job) => {
    const r = run('result', {
      ...common, PLATFORM: 'all', JOB_STATUS: job,
      IOS_BUILD_STATUS: 'IN_PROGRESS', IOS_BUILD_ID: 'fake-ios-id',
      ANDROID_BUILD_STATUS: 'IN_QUEUE', ANDROID_BUILD_ID: 'fake-droid-id',
    });
    const iphone = section(r.out, '### iPhone', '### Android');
    const android = section(r.out, '### Android');
    expect(iphone).toMatch(/iphone build did not finish during this run/i);
    expect(android).toMatch(/android build did not finish during this run/i);
    expect(r.out).not.toContain('/builds/');
    expect(r.out).not.toMatch(/build failed/i);
  });

  test('all: one unfinished phone does not touch the other finished phone', () => {
    const r = run('result', {
      ...common, PLATFORM: 'all', JOB_STATUS: 'success',
      IOS_BUILD_STATUS: 'FINISHED', IOS_BUILD_ID: 'fake-ios-id',
      ANDROID_BUILD_STATUS: 'IN_PROGRESS', ANDROID_BUILD_ID: 'fake-droid-id',
    });
    expect(section(r.out, '### iPhone', '### Android')).toContain('/builds/fake-ios-id');
    expect(section(r.out, '### Android')).toMatch(/did not finish/i);
  });

  test('empty status is unchanged: failed when the job failed, unreadable when it succeeded', () => {
    const f = run('result', { ...common, PLATFORM: 'android', JOB_STATUS: 'failure' });
    expect(f.out).toMatch(/android build failed/i);
    const s = run('result', { ...common, PLATFORM: 'android', JOB_STATUS: 'success' });
    expect(s.out).toMatch(/could not be read/i);
  });
});

// Final review fix 4: for `all`, the build-time table names each phone's own landing, with no
// pointer to a section that does not exist yet and no claim of an upload.
describe('final review: building table for all', () => {
  test.each(['preview', 'development-device', 'production'])('%s: both phones named, no "own section", no TestFlight', (profile) => {
    const r = run('building', { ...base, PLATFORM: 'all', PROFILE: profile, SUBMIT: 'false' });
    const row = r.out.split('\n').find((l) => l.startsWith('| Where it lands'));
    expect(row).toMatch(/Android: .+; iPhone: .+/);
    expect(r.out).not.toMatch(/own section/i);
    expect(r.out).not.toMatch(/testflight|upload/i);
  });
});
