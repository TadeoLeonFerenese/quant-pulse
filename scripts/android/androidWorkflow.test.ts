// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');
const WORKFLOW_PATH = resolve(REPO_ROOT, '.github', 'workflows', 'android-apk.yml');

function readWorkflow(): string {
  expect(existsSync(WORKFLOW_PATH)).toBe(true);
  return readFileSync(WORKFLOW_PATH, 'utf8');
}

function extractRunScriptBodies(yamlContent: string): readonly string[] {
  const lines = yamlContent.split(/\r?\n/);
  const runBodies: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const inlineMatch = /^(\s*)(?:-\s+)?run:\s*(.*)$/.exec(line);
    if (inlineMatch === null) {
      continue;
    }

    const baseIndent = (inlineMatch[1] ?? '').length;
    const remainder = (inlineMatch[2] ?? '').trim();

    if (remainder === '|' || remainder === '|-' || remainder === '>' || remainder === '>-') {
      const blockLines: string[] = [];
      for (let j = i + 1; j < lines.length; j += 1) {
        const nextLine = lines[j] ?? '';
        if (nextLine.trim().length === 0) {
          blockLines.push('');
          continue;
        }
        const indentMatch = /^(\s*)/.exec(nextLine);
        const nextIndent = (indentMatch?.[1] ?? '').length;
        if (nextIndent <= baseIndent) {
          break;
        }
        blockLines.push(nextLine);
        i = j;
      }
      runBodies.push(blockLines.join('\n'));
    } else {
      runBodies.push(remainder);
    }
  }

  return runBodies;
}

describe('.github/workflows/android-apk.yml — fail-closed CI/CD contract', () => {
  it('restricts top-level permissions to contents: read and configures ref-scoped concurrency', () => {
    const workflow = readWorkflow();

    expect(workflow).toMatch(/^permissions:\s*\r?\n\s+contents:\s*read\s*$/m);
    expect(workflow).toMatch(/^concurrency:/m);
    expect(workflow).toContain('github.ref');
    expect(workflow).toMatch(/cancel-in-progress:\s*true/);
  });

  it('triggers on push to main, pull_request to main, and manual workflow_dispatch', () => {
    const workflow = readWorkflow();

    expect(workflow).toMatch(/^on:/m);
    expect(workflow).toMatch(/^\s+push:/m);
    expect(workflow).toMatch(/^\s+pull_request:/m);
    expect(workflow).toMatch(/^\s+workflow_dispatch:/m);
    expect(workflow).toMatch(/branches:\s*\[?\s*['"]?main['"]?\s*\]?/);
  });

  it('defines fail-closed quality-gates job on Node 24 running all mandatory checks', () => {
    const workflow = readWorkflow();

    expect(workflow).toMatch(/^\s{2}quality-gates:/m);
    expect(workflow).toContain('runs-on: ubuntu-latest');
    expect(workflow).toMatch(/node-version:\s*['"]?24['"]?/);
    expect(workflow).toContain('npm ci');
    expect(workflow).toContain('npm run typecheck');
    expect(workflow).toContain('npm run lint');
    expect(workflow).toContain('npm run format:check');
    expect(workflow).toContain('npm run test:coverage');
  });

  it('gates build-android-apk behind needs: quality-gates and skips pull_request events', () => {
    const workflow = readWorkflow();
    const buildJobSection = workflow.slice(workflow.indexOf('  build-android-apk:'));

    expect(buildJobSection.startsWith('  build-android-apk:')).toBe(true);
    expect(buildJobSection).toMatch(/^\s+needs:\s*quality-gates\s*$/m);
    expect(buildJobSection).toMatch(/^\s+if:\s*github\.event_name\s*!=\s*'pull_request'\s*$/m);
  });

  it('provisions Node 24, Java 21 temurin, Android SDK, Gradle cache, hardening gate, and debug APK upload', () => {
    const workflow = readWorkflow();
    const buildJobSection = workflow.slice(workflow.indexOf('  build-android-apk:'));

    expect(buildJobSection).toContain('actions/setup-node@v4');
    expect(buildJobSection).toMatch(/node-version:\s*['"]?24['"]?/);
    expect(buildJobSection).toContain('actions/setup-java@v4');
    expect(buildJobSection).toMatch(/distribution:\s*['"]?temurin['"]?/);
    expect(buildJobSection).toMatch(/java-version:\s*['"]?21['"]?/);
    expect(buildJobSection).toContain('android-actions/setup-android@v3');
    expect(buildJobSection).toContain('actions/cache@v4');
    expect(buildJobSection).toContain('~/.gradle/caches');
    expect(buildJobSection).toContain('~/.gradle/wrapper');
    expect(buildJobSection).toContain('npx vite build');
    expect(buildJobSection).toContain('npx cap add android');
    expect(buildJobSection).toContain('node scripts/android/hardenAndroidCli.ts');
    expect(buildJobSection).toContain('./gradlew assembleDebug');
    expect(buildJobSection).toContain('actions/upload-artifact@v4');
    expect(buildJobSection).toContain('quant-pulse-debug.apk');
    expect(buildJobSection).toMatch(/retention-days:\s*\d+/);
    expect(buildJobSection).toMatch(/if-no-files-found:\s*error/);
  });

  it('handles optional signed release APK strictly via env-bound secrets and guaranteed /tmp cleanup', () => {
    const workflow = readWorkflow();
    const buildJobSection = workflow.slice(workflow.indexOf('  build-android-apk:'));

    expect(buildJobSection).toContain('ANDROID_KEYSTORE_BASE64');
    expect(buildJobSection).toContain('ANDROID_KEYSTORE_PASSWORD');
    expect(buildJobSection).toContain('ANDROID_KEY_ALIAS');
    expect(buildJobSection).toContain('ANDROID_KEY_PASSWORD');
    expect(buildJobSection).toContain('/tmp/quant-pulse-release.jks');
    expect(buildJobSection).toContain("tr -d '[:space:]' | base64 --decode");
    expect(buildJobSection).toContain('chmod 600 /tmp/quant-pulse-release.jks');
    expect(buildJobSection).toContain('./gradlew assembleRelease');
    expect(buildJobSection).toContain('quant-pulse-release.apk');
    expect(buildJobSection).toMatch(/if:\s*always\(\)/);
    expect(buildJobSection).toContain('rm -f /tmp/quant-pulse-release.jks');

    // Critical security invariant: NEVER interpolate ${{ secrets.* }} inside run: shell scripts
    const runBodies = extractRunScriptBodies(workflow);
    expect(runBodies.length).toBeGreaterThan(0);
    for (const body of runBodies) {
      expect(body).not.toMatch(/\$\{\{\s*secrets\./);
    }
  });

  it('contains zero hardcoded secret patterns across workflow, capacitor config, and android scripts', () => {
    const filesToScan = [
      WORKFLOW_PATH,
      resolve(REPO_ROOT, 'capacitor.config.ts'),
      resolve(REPO_ROOT, 'scripts', 'android', 'androidSecurity.ts'),
      resolve(REPO_ROOT, 'scripts', 'android', 'hardenAndroidCli.ts'),
    ];

    const forbiddenSecretPatterns = [
      /BEGIN\s+(?:RSA\s+|EC\s+|OPENSSH\s+)?PRIVATE\s+KEY/i,
      /ghp_[A-Za-z0-9]{20,}/,
      /github_pat_[A-Za-z0-9_]{20,}/,
      /AKIA[0-9A-Z]{16}/,
      /AIza[0-9A-Za-z_-]{30,}/,
      /keystorePassword\s*[:=]\s*['"][^'"]+['"]/i,
    ];

    for (const filePath of filesToScan) {
      const content = readFileSync(filePath, 'utf8');
      for (const pattern of forbiddenSecretPatterns) {
        expect(content, `Unexpected secret pattern ${String(pattern)} in ${filePath}`).not.toMatch(
          pattern,
        );
      }
    }
  });
});
