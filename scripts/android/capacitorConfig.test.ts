// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import capacitorConfig from '../../capacitor.config.ts';

interface PackageJsonManifest {
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
}

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');

describe('capacitor.config.ts — Android production security contract', () => {
  it('declares canonical Quant-Pulse identity and hardened base WebView flags', () => {
    expect(capacitorConfig.appId).toBe('com.quantpulse.app');
    expect(capacitorConfig.appName).toBe('Quant-Pulse');
    expect(capacitorConfig.webDir).toBe('dist');
    expect(capacitorConfig.backgroundColor).toBe('#020617');
    expect(capacitorConfig.zoomEnabled).toBe(false);
    expect(capacitorConfig.loggingBehavior).toBe('none');
  });

  it('enforces strict HTTPS local scheme, zero cleartext, no live-reload url, and empty allowNavigation', () => {
    expect(capacitorConfig.server).toBeDefined();
    expect(capacitorConfig.server?.hostname).toBe('localhost');
    expect(capacitorConfig.server?.androidScheme).toBe('https');
    expect(capacitorConfig.server?.cleartext).toBe(false);
    expect(capacitorConfig.server?.url).toBeUndefined();
    expect(capacitorConfig.server?.allowNavigation).toEqual([]);
  });

  it('hardens Android WebView security flags and disables legacy JS bridge & mixed content', () => {
    expect(capacitorConfig.android).toBeDefined();
    expect(capacitorConfig.android?.backgroundColor).toBe('#020617');
    expect(capacitorConfig.android?.allowMixedContent).toBe(false);
    expect(capacitorConfig.android?.webContentsDebuggingEnabled).toBe(false);
    expect(capacitorConfig.android?.useLegacyBridge).toBe(false);
  });

  it('keeps CapacitorHttp disabled and enables SystemBars CSS edge-to-edge handling for Android 15/16', () => {
    expect(capacitorConfig.plugins?.CapacitorHttp?.enabled).toBe(false);
    expect(capacitorConfig.plugins?.SystemBars).toEqual({
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    });
  });

  it('contains zero hardcoded keystore paths, passwords, or API credentials', () => {
    expect(capacitorConfig.android?.buildOptions?.keystorePath).toBeUndefined();
    expect(capacitorConfig.android?.buildOptions?.keystorePassword).toBeUndefined();
    expect(capacitorConfig.android?.buildOptions?.keystoreAlias).toBeUndefined();
    expect(capacitorConfig.android?.buildOptions?.keystoreAliasPassword).toBeUndefined();

    const rawConfig = readFileSync(resolve(REPO_ROOT, 'capacitor.config.ts'), 'utf8');
    expect(rawConfig).not.toMatch(/keystorePassword\s*:/i);
    expect(rawConfig).not.toMatch(/keystoreAliasPassword\s*:/i);
    expect(rawConfig).not.toMatch(/keystorePath\s*:/i);
    expect(rawConfig).not.toMatch(/api[_-]?key\s*[:=]\s*['"][^'"]+['"]/i);
    expect(rawConfig).not.toMatch(/BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY/i);
  });

  it('aligns @capacitor/core, @capacitor/cli, and @capacitor/android on ^8.6.3 in package.json', () => {
    const rawPkg = readFileSync(resolve(REPO_ROOT, 'package.json'), 'utf8');
    const pkg = JSON.parse(rawPkg) as PackageJsonManifest;

    const coreVersion = pkg.dependencies?.['@capacitor/core'];
    const androidVersion = pkg.dependencies?.['@capacitor/android'];
    const cliVersion = pkg.devDependencies?.['@capacitor/cli'];

    expect(coreVersion).toBe('^8.6.3');
    expect(androidVersion).toBe('^8.6.3');
    expect(cliVersion).toBe('^8.6.3');
  });
});
