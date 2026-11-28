import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AndroidSecurityError, hardenAndroidProjectDirectory } from './androidSecurity.ts';

interface CliOptions {
  readonly projectDir: string;
  readonly versionCode: number;
  readonly versionName: string;
}

interface RootPackageJson {
  readonly version?: string;
}

function readDefaultVersionName(): string {
  const pkgPath = resolve(import.meta.dirname, '..', '..', 'package.json');
  const raw = readFileSync(pkgPath, 'utf8');
  const parsed = JSON.parse(raw) as RootPackageJson;
  if (typeof parsed.version !== 'string' || parsed.version.trim().length === 0) {
    throw new AndroidSecurityError('package.json is missing a valid version string', [
      'package.json version field missing or empty',
    ]);
  }
  return parsed.version.trim();
}

function readDefaultVersionCode(): number {
  const rawRunNumber = process.env['GITHUB_RUN_NUMBER'];
  if (rawRunNumber === undefined || rawRunNumber.trim().length === 0) {
    return 1;
  }
  const trimmed = rawRunNumber.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new AndroidSecurityError(`Invalid GITHUB_RUN_NUMBER="${rawRunNumber}"`, [
      `GITHUB_RUN_NUMBER must be a positive integer, received "${rawRunNumber}"`,
    ]);
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new AndroidSecurityError(`Invalid GITHUB_RUN_NUMBER="${rawRunNumber}"`, [
      `GITHUB_RUN_NUMBER must be a positive integer, received "${rawRunNumber}"`,
    ]);
  }
  return parsed;
}

function parseCliArgs(argv: readonly string[]): CliOptions {
  let projectDir = resolve(process.cwd(), 'android');
  let versionCode = readDefaultVersionCode();
  let versionName = readDefaultVersionName();

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const nextValue = argv[index + 1];

    if (arg === '--project-dir') {
      if (nextValue === undefined || nextValue.startsWith('--')) {
        throw new AndroidSecurityError('Missing value for --project-dir', [
          '--project-dir requires a directory path',
        ]);
      }
      projectDir = resolve(process.cwd(), nextValue);
      index += 1;
    } else if (arg === '--version-code') {
      if (nextValue === undefined || !/^\d+$/.test(nextValue)) {
        throw new AndroidSecurityError(`Invalid value for --version-code: "${String(nextValue)}"`, [
          '--version-code must be a positive integer',
        ]);
      }
      versionCode = Number.parseInt(nextValue, 10);
      index += 1;
    } else if (arg === '--version-name') {
      if (nextValue === undefined || nextValue.startsWith('--')) {
        throw new AndroidSecurityError('Missing value for --version-name', [
          '--version-name requires a semantic version string',
        ]);
      }
      versionName = nextValue;
      index += 1;
    } else if (arg !== undefined) {
      throw new AndroidSecurityError(`Unknown CLI argument: ${arg}`, [
        `Unsupported argument: ${arg}`,
      ]);
    }
  }

  return { projectDir, versionCode, versionName };
}

function main(): void {
  try {
    const options = parseCliArgs(process.argv.slice(2));
    const summary = hardenAndroidProjectDirectory(options.projectDir, {
      versionCode: options.versionCode,
      versionName: options.versionName,
    });

    process.stdout.write(
      `[quant-pulse:android-hardening] OK — versionCode=${String(summary.versionCode)} versionName=${summary.versionName} permissions=[${summary.permissions.join(', ')}]\n`,
    );
  } catch (error: unknown) {
    if (error instanceof AndroidSecurityError) {
      process.stderr.write(`[quant-pulse:android-hardening] FAIL-CLOSED: ${error.message}\n`);
      for (const violation of error.violations) {
        process.stderr.write(`  - ${violation}\n`);
      }
    } else {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`[quant-pulse:android-hardening] FATAL: ${message}\n`);
    }
    process.exit(1);
  }
}

main();
