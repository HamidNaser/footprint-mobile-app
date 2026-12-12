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
      const bad = mutate(workflow, '      - name: Summary\n        if: always()', '      - name: Summary\n        if: failure()');
      expect(liveStep(bad, 'Summary')).not.toBe(frozenStep('Summary'));
    });

    test('a doubled added if: on What is building is caught', () => {
      const bad = mutate(workflow, '      - name: What is building\n', `      - name: What is building\n${IF_IOS}\n${IF_IOS}\n`);
      expect(liveStep(bad, 'What is building')).not.toBe(frozenStep('What is building'));
    });

    test('the allowed differences are accepted', () => {
      let ok = mutate(workflow, '      - name: What is building\n', `      - name: What is building\n${IF_IOS}\n`);
      ok = mutate(ok, '      - name: Summary\n        if: always()', `      - name: Summary\n${IF_ALWAYS_IOS}`);
      expect(liveStep(ok, 'What is building')).toBe(frozenStep('What is building'));
      expect(liveStep(ok, 'Summary')).toBe(frozenStep('Summary'));
    });

    test('a step name occurring twice is rejected', () => {
      const bad = workflow + '\n      - name: Summary\n        run: echo hi\n';
      expect(() => liveStep(bad, 'Summary')).toThrow(/2 times/);
    });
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

  test('the TestFlight / no-upload tail keeps its conditions and outcome strings', () => {
    const original = "inputs.profile == 'production' && inputs.submit && '-> TestFlight' || '(no upload)'";
    const r7 = "inputs.platform == 'ios' && inputs.profile == 'production' && inputs.submit && '-> TestFlight'";
    expect(runName.includes(original) || runName.includes(r7)).toBe(true);
    expect(runName).toContain("'(no upload)'");
  });
});

// Feature 044 T010: an Android (or "all") store upload stops before checkout, so no build starts.
describe('Release workflow: the Android store-upload guard', () => {
  const text = read(WORKFLOW);
  const lines = text.split('\n');
  const GUARD = 'Stop an Android upload (Google Play is not set up yet)';

  // The existing preview guard, exactly as it is on origin/release/1.0.
  const PREVIEW_GUARD = [
    '      - name: Guard against submitting a preview build',
    "        if: ${{ inputs.submit && inputs.profile != 'production' }}",
    '        run: |',
    "          echo \"::error::The '${{ inputs.profile }}' profile is distribution:internal (ad-hoc) and cannot be submitted to a store. Re-run with profile=production, or with submit=false.\"",
    '          exit 1',
  ].join('\n');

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
    expect(extractBlock(lines, 'Guard against submitting a preview build')).toBe(PREVIEW_GUARD);
  });
});
