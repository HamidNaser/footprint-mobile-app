// Feature 044 T002: the four iPhone steps of the Release workflow are frozen, and the iPhone
// run-name tail is unchanged. Plain text comparison, no YAML library.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const WORKFLOW = path.join(ROOT, '.github', 'workflows', 'release.yml');
const FIXTURE = path.join(__dirname, 'fixtures', 'release-ios-steps.frozen.yml');

const NAME_LINE = /^ {6}- name: /;
const IF_IOS = "        if: ${{ inputs.platform == 'ios' }}";
const IF_ALWAYS = '        if: always()';
const IF_ALWAYS_IOS = "        if: ${{ always() && inputs.platform == 'ios' }}";

const STEPS = ['What is building', 'Find the build', 'Read build number', 'Summary'];

// FR-005: the shared build and upload steps, frozen with no allowed difference, in workflow order.
const BUILD_STEP = "Build${{ inputs.submit && ' and submit' || '' }}";
const SHARED_STEPS = [
  'Checkout code',
  'Setup Node.js',
  'Setup EAS',
  'Install dependencies',
  'Guard against submitting a preview build',
  BUILD_STEP,
];

const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

// Block = from its exact "      - name: <name>" line to the line before the next name line (or EOF),
// trailing blank/comment lines stripped. Returns null if absent; throws if the name occurs twice.
function extractBlock(lines, name) {
  const starts = lines.reduce((a, l, i) => (l === `      - name: ${name}` ? [...a, i] : a), []);
  if (starts.length !== 1) {
    throw new Error(`step "${name}" occurs ${starts.length} times (expected exactly 1)`);
  }
  let end = starts[0] + 1;
  while (end < lines.length && !NAME_LINE.test(lines[end])) end++;
  const block = lines.slice(starts[0], end);
  while (block.length && (block[block.length - 1].trim() === '' || block[block.length - 1].trim().startsWith('#'))) {
    block.pop();
  }
  return block.join('\n');
}

const fixtureLines = () => read(FIXTURE).split('\n').filter((l) => !l.startsWith('#'));

// Undo the one allowed difference for this step, so the result can be compared to the frozen block.
function normalise(name, block) {
  const lines = block.split('\n');
  if (name === 'What is building') {
    const i = lines.indexOf(IF_IOS);
    if (i !== -1) lines.splice(i, 1);
  } else if (name === 'Find the build' || name === 'Summary') {
    const i = lines.indexOf(IF_ALWAYS_IOS);
    if (i !== -1) lines[i] = IF_ALWAYS;
  }
  return lines.join('\n');
}

// Returns the normalised live block for a step in the given workflow text.
const liveStep = (workflowText, name) => normalise(name, extractBlock(workflowText.split('\n'), name));
const frozenStep = (name) => extractBlock(fixtureLines(), name);

describe('Release workflow: the four iPhone steps are frozen', () => {
  const workflow = read(WORKFLOW);

  test.each(STEPS)('step "%s" matches the frozen copy', (name) => {
    expect(liveStep(workflow, name)).toBe(frozenStep(name));
  });

  test('the fixture holds all four steps, non-empty', () => {
    for (const name of STEPS) expect(frozenStep(name).length).toBeGreaterThan(50);
  });

  describe('the comparison can fail', () => {
    const mutate = (text, from, to) => {
      expect(text).toContain(from);
      return text.replace(from, to);
    };

    test('one changed character in an iPhone step is caught', () => {
      const bad = mutate(workflow, '"**TestFlight.** Same binary', '"**TestFlight!** Same binary');
      expect(liveStep(bad, 'What is building')).not.toBe(frozenStep('What is building'));
    });

    test('an added if: on Read build number is caught', () => {
      const bad = mutate(workflow, '      - name: Read build number\n', `      - name: Read build number\n${IF_IOS}\n`);
      expect(liveStep(bad, 'Read build number')).not.toBe(frozenStep('Read build number'));
    });

    test('a different if: on Summary is caught', () => {
      const bad = mutate(workflow, `      - name: Summary\n${IF_ALWAYS_IOS}`, '      - name: Summary\n        if: failure()');
      expect(liveStep(bad, 'Summary')).not.toBe(frozenStep('Summary'));
    });

    test('a doubled added if: on What is building is caught', () => {
      const bad = mutate(workflow, '      - name: What is building\n', `      - name: What is building\n${IF_IOS}\n${IF_IOS}\n`);
      expect(liveStep(bad, 'What is building')).not.toBe(frozenStep('What is building'));
    });

    test('the allowed differences are accepted', () => {
      const ok = workflow;
      expect(liveStep(ok, 'What is building')).toBe(frozenStep('What is building'));
      expect(liveStep(ok, 'Summary')).toBe(frozenStep('Summary'));
    });

    test('a step name occurring twice is rejected', () => {
      const bad = workflow + '\n      - name: Summary\n        run: echo hi\n';
      expect(() => liveStep(bad, 'Summary')).toThrow(/2 times/);
    });
  });
});

describe('Release workflow: the shared build steps are frozen (FR-005)', () => {
  const workflow = read(WORKFLOW);
  const lines = workflow.split('\n');

  test.each(SHARED_STEPS)('step "%s" matches the frozen copy exactly', (name) => {
    expect(liveStep(workflow, name)).toBe(frozenStep(name));
    expect(frozenStep(name).length).toBeGreaterThan(20);
  });

  test('their relative order is unchanged', () => {
    const at = SHARED_STEPS.map((n) => lines.indexOf(`      - name: ${n}`));
    for (const i of at) expect(i).toBeGreaterThan(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  test('one changed character in the Build step is caught', () => {
    const from = '--profile ${{ inputs.profile }}';
    expect(workflow).toContain(from);
    const bad = workflow.replace(from, '--profile ${{ inputs.profil3 }}');
    expect(liveStep(bad, BUILD_STEP)).not.toBe(frozenStep(BUILD_STEP));
  });

  test('a changed order is caught', () => {
    const swapped = lines.slice();
    const a = swapped.indexOf('      - name: Setup Node.js');
    const b = swapped.indexOf('      - name: Setup EAS');
    [swapped[a], swapped[b]] = [swapped[b], swapped[a]];
    const at = SHARED_STEPS.map((n) => swapped.indexOf(`      - name: ${n}`));
    expect([...at].sort((x, y) => x - y)).not.toEqual(at);
  });
});

describe('Release workflow: the iPhone run-name is unchanged', () => {
  const text = read(WORKFLOW);
  const m = text.match(/^run-name: >-\n((?: {2}.*\n)+)/m);
  const runName = m ? m[1].replace(/\s+/g, ' ').trim() : '';

  test('run-name is found', () => {
    expect(runName).not.toBe('');
  });

  test('it still names profile, platform and branch', () => {
    expect(runName).toContain('${{ inputs.profile }} ${{ inputs.platform }} from ${{ github.ref_name }}');
  });

  const HEAD = '${{ inputs.profile }} ${{ inputs.platform }} from ${{ github.ref_name }}';
  const ORIGINAL = "inputs.profile == 'production' && inputs.submit && '-> TestFlight' || '(no upload)'";

  // Tiny evaluator for the GitHub expression subset used: strings, inputs.x, ==, !=, !, &&, ||, ().
  // && and || return an operand (not a boolean), as GitHub does; non-empty strings and true are truthy.
  function evaluate(expr, inputs) {
    const toks = expr.match(/'[^']*'|inputs\.\w+|==|!=|&&|\|\||[()!]|true|false/g) || [];
    let i = 0;
    const truthy = (v) => !(v === false || v === '' || v === null || v === 0);
    const primary = () => {
      const t = toks[i++];
      if (t === '(') { const v = or(); i++; return v; }
      if (t === '!') return !truthy(primary());
      if (t === 'true') return true;
      if (t === 'false') return false;
      if (t.startsWith("'")) return t.slice(1, -1);
      if (t.startsWith('inputs.')) return inputs[t.slice(7)];
      throw new Error(`unexpected token ${t}`);
    };
    const eq = () => {
      let v = primary();
      while (toks[i] === '==' || toks[i] === '!=') {
        const op = toks[i++];
        const r = primary();
        v = op === '==' ? v === r : v !== r;
      }
      return v;
    };
    const and = () => { let v = eq(); while (toks[i] === '&&') { i++; const r = eq(); v = truthy(v) ? r : v; } return v; };
    const or = () => { let v = and(); while (toks[i] === '||') { i++; const r = and(); v = truthy(v) ? v : r; } return v; };
    const out = or();
    if (i !== toks.length) throw new Error(`unparsed tokens in ${expr}`);
    return out;
  }

  const tailMatch = runName.startsWith(HEAD) ? runName.slice(HEAD.length).trim().match(/^\$\{\{ (.*) \}\}$/) : null;
  const tail = tailMatch ? tailMatch[1] : '';

  test('the head is unchanged and the tail is one expression', () => {
    expect(runName.startsWith(HEAD)).toBe(true);
    expect(tail).not.toBe('');
  });

  const cases = [];
  for (const platform of ['ios', 'android', 'all']) {
    for (const profile of ['production', 'preview', 'development']) {
      for (const submit of [true, false]) cases.push([platform, profile, submit]);
    }
  }

  test.each(cases)('tail for %s / %s / submit=%s', (platform, profile, submit) => {
    const inputs = { platform, profile, submit };
    const got = evaluate(tail, inputs);
    const guarded = profile === 'production' && submit;
    if (platform === 'ios') {
      expect(got).toBe(evaluate(ORIGINAL, inputs));
      expect(got).toBe(guarded ? '-> TestFlight' : '(no upload)');
    } else {
      expect(got).not.toContain('TestFlight');
      expect(got).toBe(guarded ? '-> blocked: Play not set up' : '(no upload)');
    }
  });

  test('the evaluator itself distinguishes the original from a naive tail', () => {
    expect(evaluate(ORIGINAL, { platform: 'android', profile: 'production', submit: true })).toBe('-> TestFlight');
  });
});

// Feature 044 T010: an Android (or "all") store upload stops before checkout, so no build starts.
describe('Release workflow: the Android store-upload guard', () => {
  const text = read(WORKFLOW);
  const lines = text.split('\n');
  const GUARD = 'Stop an Android upload (Google Play is not set up yet)';

  test('it is the first step of the release job, before Checkout code', () => {
    const stepsAt = lines.indexOf('    steps:');
    expect(stepsAt).toBeGreaterThan(-1);
    const firstName = lines.slice(stepsAt + 1).find((l) => NAME_LINE.test(l));
    expect(firstName).toBe(`      - name: ${GUARD}`);
    expect(lines.indexOf(`      - name: ${GUARD}`)).toBeLessThan(lines.indexOf('      - name: Checkout code'));
  });

  test('its if: is exactly the Android + production + submit condition', () => {
    const block = extractBlock(lines, GUARD).split('\n');
    expect(block[1]).toBe("        if: ${{ inputs.platform != 'ios' && inputs.profile == 'production' && inputs.submit }}");
  });

  test('it prints a plain ::error:: about Google Play, then exit 1, with no interpolation', () => {
    const block = extractBlock(lines, GUARD);
    expect(block).toMatch(/::error::.*Google Play.*not set up yet/);
    expect(block).toMatch(/iPhone upload on its own/);
    expect(block).toMatch(/Android without the upload/);
    expect(block.trimEnd().endsWith('exit 1')).toBe(true);
    expect(block.split('\n').slice(2).join('\n')).not.toContain('${{');
  });

  test('the preview-build guard is unchanged', () => {
    expect(extractBlock(lines, 'Guard against submitting a preview build')).toBe(frozenStep('Guard against submitting a preview build'));
  });
});

// Feature 044 T005: the iPhone-worded steps are gated to ios; Android / all have their own steps.
describe('Release workflow: ios gates and the Android / all steps', () => {
  const lines = read(WORKFLOW).split('\n');
  const block = (name) => extractBlock(lines, name).split('\n');
  const NOT_IOS = "inputs.platform != 'ios'";
  const NOT_GUARDED = "!(inputs.profile == 'production' && inputs.submit)";
  const ANDROID_STEPS = {
    'What is building (Android / all)': `        if: \${{ ${NOT_IOS} }}`,
    'Find the builds (Android / all)': `        if: \${{ always() && ${NOT_IOS} && ${NOT_GUARDED} }}`,
    'Summary (Android / all)': `        if: \${{ always() && ${NOT_IOS} && ${NOT_GUARDED} }}`,
  };

  test('the three iPhone-worded steps carry their exact ios gate', () => {
    expect(block('What is building')[1]).toBe(IF_IOS);
    expect(block('Find the build')).toContain(IF_ALWAYS_IOS);
    expect(block('Summary')).toContain(IF_ALWAYS_IOS);
  });

  test('Read build number has no ios gate', () => {
    expect(block('Read build number').join('\n')).not.toContain("inputs.platform == 'ios'");
  });

  test.each(Object.entries(ANDROID_STEPS))('step "%s" exists with its exact if:', (name, cond) => {
    expect(block(name)).toContain(cond);
    expect(block(name).filter((l) => l.startsWith('        if:'))).toEqual([cond]);
  });

  test('Find the builds is continue-on-error with id builds', () => {
    const b = block('Find the builds (Android / all)');
    expect(b).toContain('        id: builds');
    expect(b).toContain('        continue-on-error: true');
  });

  test.each(Object.keys(ANDROID_STEPS))('run body of "%s" has no ${{ (inputs go through env:)', (name) => {
    const b = block(name);
    const runAt = b.indexOf('        run: |');
    expect(runAt).toBeGreaterThan(-1);
    expect(b.slice(runAt).join('\n')).not.toContain('${{');
  });

  test('Summary (Android / all) passes ANDROID_BUILD_STATUS and runs the result mode', () => {
    const b = block('Summary (Android / all)').join('\n');
    expect(b).toContain('ANDROID_BUILD_STATUS: ${{ steps.builds.outputs.android_status }}');
    expect(b).toContain('node scripts/release-summary.mjs result >> "$GITHUB_STEP_SUMMARY"');
  });

  test('What is building (Android / all) runs the building mode after checkout', () => {
    expect(block('What is building (Android / all)').join('\n')).toContain('node scripts/release-summary.mjs building >> "$GITHUB_STEP_SUMMARY"');
    expect(lines.indexOf('      - name: What is building (Android / all)')).toBeGreaterThan(lines.indexOf('      - name: Checkout code'));
  });
});

// Feature 044 T008: both phones' builds and numbers for "all", only from this run.
describe('Release workflow: Find the builds reads this run only', () => {
  const lines = read(WORKFLOW).split('\n');
  const find = extractBlock(lines, 'Find the builds (Android / all)');
  const summary = extractBlock(lines, 'Summary (Android / all)');
  const building = extractBlock(lines, 'What is building (Android / all)');
  const pick = (find.match(/^\s*PICK='(.*)'$/m) || [])[1];
  const run = (json, started) =>
    require('child_process').execFileSync('node', ['-e', pick, json], { env: { ...process.env, RUN_STARTED: started }, encoding: 'utf8' }).trim();
  const started = '2026-12-11T10:00:00Z';

  test('it reads both platforms for all, and each platform number', () => {
    expect(find).toContain('find_one ios');
    expect(find).toContain('find_one android');
    expect(find).toContain('eas build:version:get --platform "$1" --non-interactive');
    expect(find).toContain("grep -oE '[0-9]+' | tail -1");
    expect(find).toContain('_number=');
    expect(find).toContain('_id=');
    expect(find).toContain('_status=');
  });

  test('the run start time is recorded before the build and passed in', () => {
    expect(building).toContain('id: started');
    expect(building).toContain('date -u +%Y-%m-%dT%H:%M:%SZ');
    expect(find).toContain('RUN_STARTED: ${{ steps.started.outputs.started }}');
    expect(find).toContain('createdAt');
  });

  test('Summary passes both build numbers from steps.builds.outputs', () => {
    expect(summary).toContain('ANDROID_BUILD_NUMBER: ${{ steps.builds.outputs.android_number }}');
    expect(summary).toContain('IOS_BUILD_NUMBER: ${{ steps.builds.outputs.ios_number }}');
    expect(summary).toContain('IOS_BUILD_ID: ${{ steps.builds.outputs.ios_id }}');
    expect(summary).toContain('IOS_BUILD_STATUS: ${{ steps.builds.outputs.ios_status }}');
  });

  test('the parsing snippet is found', () => {
    expect(pick).toBeTruthy();
  });

  test('a fresh build gives id and status', () => {
    expect(run('[{"id":"abc","status":"FINISHED","createdAt":"2026-12-11T10:05:00.000Z"}]', started)).toBe('abc FINISHED');
  });

  test('a build created exactly at the start is accepted', () => {
    expect(run('[{"id":"abc","status":"FINISHED","createdAt":"2026-12-11T10:00:00.000Z"}]', started)).toBe('abc FINISHED');
  });

  test.each([
    ['a stale build', '[{"id":"old","status":"FINISHED","createdAt":"2026-12-10T10:00:00.000Z"}]', started],
    ['no createdAt', '[{"id":"old","status":"FINISHED"}]', started],
    ['empty RUN_STARTED', '[{"id":"abc","status":"FINISHED","createdAt":"2026-12-11T10:05:00.000Z"}]', ''],
    ['an empty list', '[]', started],
    ['not JSON', 'oops', started],
  ])('%s gives nothing', (_n, json, st) => {
    expect(run(json, st)).toBe('');
  });

  test('Read build number is still frozen', () => {
    expect(liveStep(read(WORKFLOW), 'Read build number')).toBe(frozenStep('Read build number'));
  });
});

// Feature 044 T011: best-effort Maps key check. It must only ever learn whether a name is present.
describe('Release workflow: Check the Android Maps key', () => {
  const NAME = 'Check the Android Maps key (Android / all)';
  const lines = read(WORKFLOW).split('\n');
  const block = extractBlock(lines, NAME).split('\n');
  const text = block.join('\n');
  const runAt = block.indexOf('        run: |');
  const body = block.slice(runAt + 1).map((l) => l.replace(/^ {10}/, ''));
  const IF = "        if: ${{ always() && inputs.platform != 'ios' && !(inputs.profile == 'production' && inputs.submit) }}";

  test('exact if:, id, continue-on-error', () => {
    expect(block.filter((l) => l.startsWith('        if:'))).toEqual([IF]);
    expect(block).toContain('        id: mapskey');
    expect(block).toContain('        continue-on-error: true');
  });

  test('sits between Find the builds and Summary (Android / all)', () => {
    const at = (n) => lines.indexOf(`      - name: ${n}`);
    expect(at(NAME)).toBeGreaterThan(at('Find the builds (Android / all)'));
    expect(at(NAME)).toBeLessThan(at('Summary (Android / all)'));
  });

  test('no ${{ in the run body; profile arrives through env', () => {
    expect(body.join('\n')).not.toContain('${{');
    expect(text).toContain('PROFILE: ${{ inputs.profile }}');
  });

  test('the list is only ever held in OUT and grep -q-ed (FR-012)', () => {
    const refs = body.filter((l) => /\bOUT\b/.test(l));
    expect(refs.length).toBeGreaterThan(0);
    for (const l of refs) {
      const ok = /^\s*(if )?OUT="\$\(eas env:list /.test(l) || /^\s*unset OUT\s*$/.test(l) || /^\s*if grep -qE '[^']*' <<< "\$OUT"; then RESULT=set; else RESULT=missing; fi\s*$/.test(l);
      expect(ok).toBe(true);
    }
    expect(body.join('\n')).not.toMatch(/echo[^\n]*\$\{?OUT/);
    expect(body.join('\n')).toContain('2>/dev/null');
    expect(body.join('\n')).not.toMatch(/tee |>\s*[^&\s]*\.(txt|log|json)/);
  });

  test('writes only state= to GITHUB_OUTPUT', () => {
    const outs = body.filter((l) => l.includes('GITHUB_OUTPUT'));
    expect(outs).toEqual(['echo "state=$RESULT" >> "$GITHUB_OUTPUT"']);
  });

  test('Summary passes MAPS_KEY from the check, not an empty string', () => {
    const s = extractBlock(lines, 'Summary (Android / all)');
    expect(s).toContain('MAPS_KEY: ${{ steps.mapskey.outputs.state }}');
    expect(s).not.toContain("MAPS_KEY: ''");
  });

  // Run the real step body with a fake eas on PATH.
  const { spawnSync } = require('child_process');
  const os = require('os');
  const hasBash = spawnSync('bash', ['-c', 'true']).status === 0;
  const FAKE_VALUE = 'fake-secret-value-not-a-key';
  const exec = (profile, fakeEas) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fakeeas-'));
    const out = path.join(dir, 'gh_output');
    fs.writeFileSync(out, '');
    fs.writeFileSync(path.join(dir, 'eas'), `#!/usr/bin/env bash\n${fakeEas}\n`, { mode: 0o755 });
    const toPosix = (p) => p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, '/$1');
    const r = spawnSync('bash', ['-c', body.join('\n')], {
      env: { ...process.env, PATH: `${toPosix(dir)}:${process.env.PATH}`, PROFILE: profile, GITHUB_OUTPUT: toPosix(out) },
      encoding: 'utf8',
    });
    const written = fs.readFileSync(out, 'utf8');
    fs.rmSync(dir, { recursive: true, force: true });
    return { r, written };
  };
  const t = hasBash ? test : test.skip;

  t('name present gives set, and nothing leaks', () => {
    const { r, written } = exec('preview', `echo "GOOGLE_MAPS_ANDROID_API_KEY=${FAKE_VALUE}"; echo "OTHER=1"`);
    expect(written.trim()).toBe('state=set');
    expect(r.stdout + r.stderr).not.toContain(FAKE_VALUE);
  });

  t('name absent gives missing', () => {
    const { r, written } = exec('production', `echo "OTHER=${FAKE_VALUE}"`);
    expect(written.trim()).toBe('state=missing');
    expect(r.stdout + r.stderr).not.toContain(FAKE_VALUE);
  });

  t('a longer variable name that merely starts with the key name gives missing', () => {
    for (const listed of ['GOOGLE_MAPS_ANDROID_API_KEY_OLD', 'X_GOOGLE_MAPS_ANDROID_API_KEY', 'GOOGLE_MAPS_ANDROID_API_KEY2']) {
      const { r, written } = exec('preview', `echo "${listed}=${FAKE_VALUE}"`);
      expect(written.trim()).toBe('state=missing');
      expect(r.stdout + r.stderr).not.toContain(FAKE_VALUE);
    }
  });

  t('the exact name among others, on one line or many, gives set', () => {
    expect(exec('preview', `echo "A=1 GOOGLE_MAPS_ANDROID_API_KEY=${FAKE_VALUE} B=2"`).written.trim()).toBe('state=set');
    expect(exec('preview', `echo "GOOGLE_MAPS_ANDROID_API_KEY_OLD=1"; echo "GOOGLE_MAPS_ANDROID_API_KEY=2"`).written.trim()).toBe('state=set');
  });

  t('a long list does not turn set into missing under pipefail (no pipe is used)', () => {
    expect(body.join('\n')).not.toMatch(/\| *grep/);
    const many = `for i in $(seq 1 20000); do echo "VAR_$i=${FAKE_VALUE}"; done`;
    const { written } = exec('preview', `echo GOOGLE_MAPS_ANDROID_API_KEY; ${many}`);
    expect(written.trim()).toBe('state=set');
  });

  t('a failing eas gives unknown, and the profile maps to the environment', () => {
    const { written } = exec('development-device', `echo "env=$*" >&2; echo "GOOGLE_MAPS_ANDROID_API_KEY=${FAKE_VALUE}"; exit 1`);
    expect(written.trim()).toBe('state=unknown');
    const ok = (p) => exec(p, `case "$*" in *"--environment ${{ production: 'production', preview: 'preview', 'development-device': 'development' }[p]} "*) echo GOOGLE_MAPS_ANDROID_API_KEY;; *) echo nope;; esac`).written.trim();
    for (const p of ['production', 'preview', 'development-device']) expect(ok(p)).toBe('state=set');
  });
});
