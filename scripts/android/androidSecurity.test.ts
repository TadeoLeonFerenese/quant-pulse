// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ALLOWED_ANDROID_PERMISSIONS,
  AndroidSecurityError,
  auditHardenedAndroidProject,
  buildNetworkSecurityConfigXml,
  extractAndroidPermissions,
  hardenAndroidManifestXml,
  hardenAndroidProjectDirectory,
  patchAppBuildGradle,
} from './androidSecurity.ts';

const CAPACITOR_8_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/AppTheme">

        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>

    <!-- Permissions -->

    <uses-permission android:name="android.permission.INTERNET" />
</manifest>
`;

const CAPACITOR_8_BUILD_GRADLE = `apply plugin: 'com.android.application'

android {
    namespace = "com.quantpulse.app"
    compileSdk = rootProject.ext.compileSdkVersion
    defaultConfig {
        applicationId "com.quantpulse.app"
        minSdkVersion rootProject.ext.minSdkVersion
        targetSdkVersion rootProject.ext.targetSdkVersion
        versionCode 1
        versionName "1.0"
        testInstrumentationRunner "androidx.test.runner.AndroidJUnitRunner"
    }
    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }
}
`;

const tempDirs: string[] = [];

function createTempAndroidScaffold(manifestXml: string, buildGradle: string): string {
  const rootDir = mkdtempSync(join(tmpdir(), 'quant-pulse-android-test-'));
  tempDirs.push(rootDir);
  mkdirSync(join(rootDir, 'app', 'src', 'main'), { recursive: true });
  writeFileSync(join(rootDir, 'app', 'src', 'main', 'AndroidManifest.xml'), manifestXml, 'utf8');
  writeFileSync(join(rootDir, 'app', 'build.gradle'), buildGradle, 'utf8');
  return rootDir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('androidSecurity — deterministic Android hardening & fail-closed audit', () => {
  describe('buildNetworkSecurityConfigXml', () => {
    it('forbids cleartext traffic and trusts only system root CAs', () => {
      const xml = buildNetworkSecurityConfigXml();
      expect(xml).toContain('cleartextTrafficPermitted="false"');
      expect(xml).toContain('<certificates src="system" />');
      expect(xml).not.toContain('cleartextTrafficPermitted="true"');
      expect(xml).not.toContain('src="user"');
      expect(xml).not.toContain('<domain-config');
    });
  });

  describe('extractAndroidPermissions', () => {
    it('extracts declared uses-permission entries, ignores commented permissions, and deduplicates repeats', () => {
      const xml = `
        <manifest>
          <!-- <uses-permission android:name="android.permission.CAMERA" /> -->
          <uses-permission android:name="android.permission.INTERNET" />
          <uses-permission android:name="android.permission.INTERNET" />
        </manifest>
      `;
      expect(extractAndroidPermissions(xml)).toEqual(['android.permission.INTERNET']);
    });
  });

  describe('hardenAndroidManifestXml', () => {
    it('injects anti-MitM cleartext/networkSecurityConfig flags and forces allowBackup="false"', () => {
      const hardened = hardenAndroidManifestXml(CAPACITOR_8_MANIFEST);

      expect(hardened).toContain('android:usesCleartextTraffic="false"');
      expect(hardened).toContain('android:networkSecurityConfig="@xml/network_security_config"');
      expect(hardened).toContain('android:allowBackup="false"');
      expect(hardened).not.toContain('android:allowBackup="true"');
      expect(hardened).not.toContain('android:usesCleartextTraffic="true"');
    });

    it('overrides pre-existing insecure cleartext="true" and allowBackup="true" to false', () => {
      const insecureManifest = CAPACITOR_8_MANIFEST.replace(
        'android:allowBackup="true"',
        'android:allowBackup="true"\n        android:usesCleartextTraffic="true"\n        android:networkSecurityConfig="@xml/legacy"',
      );

      const hardened = hardenAndroidManifestXml(insecureManifest);

      expect(hardened).toContain('android:usesCleartextTraffic="false"');
      expect(hardened).toContain('android:allowBackup="false"');
      expect(hardened).toContain('android:networkSecurityConfig="@xml/network_security_config"');
      expect(hardened).not.toContain('usesCleartextTraffic="true"');
      expect(hardened).not.toContain('allowBackup="true"');
      expect(hardened).not.toContain('@xml/legacy');
    });

    it('is strictly idempotent across repeated invocations', () => {
      const firstPass = hardenAndroidManifestXml(CAPACITOR_8_MANIFEST);
      const secondPass = hardenAndroidManifestXml(firstPass);

      expect(secondPass).toBe(firstPass);
      expect(secondPass.match(/android:usesCleartextTraffic=/g)?.length).toBe(1);
      expect(secondPass.match(/android:networkSecurityConfig=/g)?.length).toBe(1);
      expect(secondPass.match(/android:allowBackup=/g)?.length).toBe(1);
    });

    it('ignores commented-out <application> tags and hardens only the live <application> element', () => {
      const manifestWithCommentedApp = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <!-- <application android:allowBackup="true" android:label="old"> -->
    <application
        android:allowBackup="true"
        android:label="@string/app_name">
    </application>
    <uses-permission android:name="android.permission.INTERNET" />
</manifest>
`;

      const hardened = hardenAndroidManifestXml(manifestWithCommentedApp);
      const withoutComments = hardened.replace(/<!--[\s\S]*?-->/g, '');

      expect(withoutComments).toContain('android:allowBackup="false"');
      expect(withoutComments).toContain('android:usesCleartextTraffic="false"');
      expect(withoutComments).toContain(
        'android:networkSecurityConfig="@xml/network_security_config"',
      );
      expect(withoutComments).not.toContain('android:allowBackup="true"');
      expect(hardened).toContain(
        '<!-- <application android:allowBackup="true" android:label="old"> -->',
      );
    });

    it('rejects manifests missing the <application> element', () => {
      const broken = `<manifest><uses-permission android:name="android.permission.INTERNET" /></manifest>`;
      expect(() => hardenAndroidManifestXml(broken)).toThrow(AndroidSecurityError);
    });

    it('rejects manifests missing android.permission.INTERNET', () => {
      const noInternet = CAPACITOR_8_MANIFEST.replace(
        '<uses-permission android:name="android.permission.INTERNET" />',
        '',
      );
      expect(() => hardenAndroidManifestXml(noInternet)).toThrow(AndroidSecurityError);
    });

    it.each([
      'android.permission.CAMERA',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.READ_CONTACTS',
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.READ_SMS',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ])('fails closed when invasive permission %s is declared', (invasivePermission) => {
      const tampered = CAPACITOR_8_MANIFEST.replace(
        '</manifest>',
        `    <uses-permission android:name="${invasivePermission}" />\n</manifest>`,
      );

      expect(() => hardenAndroidManifestXml(tampered)).toThrow(AndroidSecurityError);
    });
  });

  describe('patchAppBuildGradle', () => {
    it('updates versionCode and versionName and injects env-only release signing block', () => {
      const patched = patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, {
        versionCode: 42,
        versionName: '0.1.0',
      });

      expect(patched).toContain('versionCode 42');
      expect(patched).toContain('versionName "0.1.0"');
      expect(patched).toContain('QUANT_PULSE_ENV_SIGNING_START');
      expect(patched).toContain('QUANT_PULSE_ENV_SIGNING_END');
      expect(patched).toContain('System.getenv("ANDROID_KEYSTORE_PATH")');
      expect(patched).toContain('System.getenv("ANDROID_KEYSTORE_PASSWORD")');
      expect(patched).toContain('System.getenv("ANDROID_KEY_ALIAS")');
      expect(patched).toContain('System.getenv("ANDROID_KEY_PASSWORD")');
    });

    it('is strictly idempotent on repeated invocations without duplicating signing blocks', () => {
      const first = patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, {
        versionCode: 7,
        versionName: '0.1.0',
      });
      const second = patchAppBuildGradle(first, {
        versionCode: 7,
        versionName: '0.1.0',
      });

      expect(second).toBe(first);
      expect(second.match(/QUANT_PULSE_ENV_SIGNING_START/g)?.length).toBe(1);
    });

    it('rejects invalid versionCode or versionName values', () => {
      expect(() =>
        patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, { versionCode: 0, versionName: '0.1.0' }),
      ).toThrow(AndroidSecurityError);
      expect(() =>
        patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, { versionCode: -3, versionName: '0.1.0' }),
      ).toThrow(AndroidSecurityError);
      expect(() =>
        patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, { versionCode: 1.5, versionName: '0.1.0' }),
      ).toThrow(AndroidSecurityError);
      expect(() =>
        patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, {
          versionCode: 1,
          versionName: '0.1.0"; exec("bad")',
        }),
      ).toThrow(AndroidSecurityError);
      expect(() =>
        patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, { versionCode: 1, versionName: '' }),
      ).toThrow(AndroidSecurityError);
    });

    it('rejects build.gradle missing versionCode or versionName declarations', () => {
      expect(() =>
        patchAppBuildGradle('android { defaultConfig {} }', {
          versionCode: 1,
          versionName: '0.1.0',
        }),
      ).toThrow(AndroidSecurityError);
    });
  });

  describe('auditHardenedAndroidProject', () => {
    it('returns ok: true with zero violations on properly hardened files', () => {
      const manifestXml = hardenAndroidManifestXml(CAPACITOR_8_MANIFEST);
      const networkSecurityConfigXml = buildNetworkSecurityConfigXml();
      const appBuildGradle = patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, {
        versionCode: 12,
        versionName: '0.1.0',
      });

      const result = auditHardenedAndroidProject({
        manifestXml,
        networkSecurityConfigXml,
        appBuildGradle,
      });

      expect(result).toEqual({ ok: true, violations: [] });
    });

    it('detects tampered cleartext traffic, user CA anchors, allowBackup, invasive permissions, and hardcoded secrets', () => {
      const manifestXml = hardenAndroidManifestXml(CAPACITOR_8_MANIFEST)
        .replace('android:allowBackup="false"', 'android:allowBackup="true"')
        .replace('android:usesCleartextTraffic="false"', 'android:usesCleartextTraffic="true"')
        .replace(
          '</manifest>',
          '    <uses-permission android:name="android.permission.CAMERA" />\n</manifest>',
        );

      const networkSecurityConfigXml = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="true">
    <trust-anchors>
      <certificates src="system" />
      <certificates src="user" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;

      const appBuildGradle = `${patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, {
        versionCode: 1,
        versionName: '0.1.0',
      })}\nstorePassword "secret123"\n`;

      const result = auditHardenedAndroidProject({
        manifestXml,
        networkSecurityConfigXml,
        appBuildGradle,
      });

      expect(result.ok).toBe(false);
      expect(result.violations.some((v) => v.includes('usesCleartextTraffic'))).toBe(true);
      expect(result.violations.some((v) => v.includes('allowBackup'))).toBe(true);
      expect(result.violations.some((v) => v.includes('android.permission.CAMERA'))).toBe(true);
      expect(result.violations.some((v) => v.includes('src="user"'))).toBe(true);
      expect(result.violations.some((v) => v.includes('cleartextTrafficPermitted'))).toBe(true);
      expect(result.violations.some((v) => v.includes('storePassword'))).toBe(true);
    });

    it('rejects single-quoted XML bypasses, <debug-overrides>, and non-system <certificates> anchors', () => {
      const singleQuotedManifest = hardenAndroidManifestXml(CAPACITOR_8_MANIFEST)
        .replace('android:usesCleartextTraffic="false"', "android:usesCleartextTraffic='true'")
        .replace('android:allowBackup="false"', "android:allowBackup='true'");

      const rogueNetSec = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted='false'>
    <trust-anchors>
      <certificates src='system' />
      <certificates src='user' />
      <certificates src="@raw/rogue_ca" />
      <certificates />
    </trust-anchors>
  </base-config>
  <debug-overrides>
    <trust-anchors>
      <certificates src='user' />
    </trust-anchors>
  </debug-overrides>
</network-security-config>
`;

      const validGradle = patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, {
        versionCode: 1,
        versionName: '0.1.0',
      });

      const result = auditHardenedAndroidProject({
        manifestXml: singleQuotedManifest,
        networkSecurityConfigXml: rogueNetSec,
        appBuildGradle: validGradle,
      });

      expect(result.ok).toBe(false);
      expect(result.violations.some((v) => v.includes('usesCleartextTraffic'))).toBe(true);
      expect(result.violations.some((v) => v.includes('allowBackup'))).toBe(true);
      expect(result.violations.some((v) => v.includes('debug-overrides'))).toBe(true);
      expect(result.violations.some((v) => v.includes('@raw/rogue_ca'))).toBe(true);
      expect(result.violations.some((v) => v.includes('user'))).toBe(true);
      expect(result.violations.some((v) => v.includes('missing src'))).toBe(true);
    });

    it('accepts valid single-quoted XML attributes when all security invariants hold', () => {
      const singleQuotedManifest = hardenAndroidManifestXml(CAPACITOR_8_MANIFEST)
        .replace('android:usesCleartextTraffic="false"', "android:usesCleartextTraffic='false'")
        .replace(
          'android:networkSecurityConfig="@xml/network_security_config"',
          "android:networkSecurityConfig='@xml/network_security_config'",
        )
        .replace('android:allowBackup="false"', "android:allowBackup='false'");

      const singleQuotedNetSec = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted='false'>
    <trust-anchors>
      <certificates src='system' />
    </trust-anchors>
  </base-config>
</network-security-config>
`;

      const validGradle = patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, {
        versionCode: 1,
        versionName: '0.1.0',
      });

      const result = auditHardenedAndroidProject({
        manifestXml: singleQuotedManifest,
        networkSecurityConfigXml: singleQuotedNetSec,
        appBuildGradle: validGradle,
      });

      expect(result).toEqual({ ok: true, violations: [] });
    });

    it.each([
      'storePassword("secret123")',
      'storePassword = "secret123"',
      "keyPassword('secret456')",
      'keyPassword = "secret456"',
      'keyAlias("prod-key")',
      'keyAlias = "prod-key"',
      'storeFile = file("release.jks")',
      "storeFile(file('release.jks'))",
      'storeFile = new File("release.jks")',
    ])('detects hardcoded Groovy/Gradle secret syntax: %s', (secretSnippet) => {
      const manifestXml = hardenAndroidManifestXml(CAPACITOR_8_MANIFEST);
      const networkSecurityConfigXml = buildNetworkSecurityConfigXml();
      const baseGradle = patchAppBuildGradle(CAPACITOR_8_BUILD_GRADLE, {
        versionCode: 1,
        versionName: '0.1.0',
      });

      const result = auditHardenedAndroidProject({
        manifestXml,
        networkSecurityConfigXml,
        appBuildGradle: `${baseGradle}\n${secretSnippet}\n`,
      });

      expect(result.ok).toBe(false);
      expect(result.violations.length).toBeGreaterThan(0);
    });
  });

  describe('hardenAndroidProjectDirectory (end-to-end filesystem orchestration)', () => {
    it('hardens a Capacitor 8 scaffold in place, passes post-audit, and is strictly idempotent', () => {
      const projectDir = createTempAndroidScaffold(CAPACITOR_8_MANIFEST, CAPACITOR_8_BUILD_GRADLE);

      const firstSummary = hardenAndroidProjectDirectory(projectDir, {
        versionCode: 42,
        versionName: '0.1.0',
      });

      expect(firstSummary.versionCode).toBe(42);
      expect(firstSummary.versionName).toBe('0.1.0');
      expect(firstSummary.permissions).toEqual([...ALLOWED_ANDROID_PERMISSIONS]);

      const firstManifest = readFileSync(firstSummary.manifestPath, 'utf8');
      const firstNetSec = readFileSync(firstSummary.networkSecurityConfigPath, 'utf8');
      const firstGradle = readFileSync(firstSummary.appBuildGradlePath, 'utf8');

      // Dark gradient adaptive launcher icon resources are generated without colliding with drawable-v24
      const resDir = join(projectDir, 'app', 'src', 'main', 'res');
      const iconBgXml = readFileSync(join(resDir, 'drawable', 'quant_pulse_icon_bg.xml'), 'utf8');
      const iconFgXml = readFileSync(join(resDir, 'drawable', 'quant_pulse_icon_fg.xml'), 'utf8');
      const icLauncherXml = readFileSync(
        join(resDir, 'mipmap-anydpi-v26', 'ic_launcher.xml'),
        'utf8',
      );
      const icLauncherRoundXml = readFileSync(
        join(resDir, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'),
        'utf8',
      );

      expect(iconBgXml).toContain('android:type="linear"');
      expect(iconBgXml).toContain('#020617');
      expect(iconBgXml).toContain('#0F172A');
      expect(iconFgXml).toContain('android:width="108dp"');
      expect(iconFgXml).toContain('#34D399');
      expect(icLauncherXml).toContain('@drawable/quant_pulse_icon_bg');
      expect(icLauncherXml).toContain('@drawable/quant_pulse_icon_fg');
      expect(icLauncherRoundXml).toBe(icLauncherXml);

      const audit = auditHardenedAndroidProject({
        manifestXml: firstManifest,
        networkSecurityConfigXml: firstNetSec,
        appBuildGradle: firstGradle,
      });
      expect(audit).toEqual({ ok: true, violations: [] });

      const secondSummary = hardenAndroidProjectDirectory(projectDir, {
        versionCode: 42,
        versionName: '0.1.0',
      });

      expect(readFileSync(secondSummary.manifestPath, 'utf8')).toBe(firstManifest);
      expect(readFileSync(secondSummary.networkSecurityConfigPath, 'utf8')).toBe(firstNetSec);
      expect(readFileSync(secondSummary.appBuildGradlePath, 'utf8')).toBe(firstGradle);
    });

    it('aborts fail-closed when scaffold manifest includes a disallowed permission', () => {
      const tamperedManifest = CAPACITOR_8_MANIFEST.replace(
        '</manifest>',
        '    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n</manifest>',
      );
      const projectDir = createTempAndroidScaffold(tamperedManifest, CAPACITOR_8_BUILD_GRADLE);

      expect(() =>
        hardenAndroidProjectDirectory(projectDir, { versionCode: 1, versionName: '0.1.0' }),
      ).toThrow(AndroidSecurityError);
    });

    it('CLI rejects non-numeric GITHUB_RUN_NUMBER (e.g. "42abc") fail-closed and accepts strictly numeric values', () => {
      const cliPath = resolve(import.meta.dirname, 'hardenAndroidCli.ts');
      const projectDir = createTempAndroidScaffold(CAPACITOR_8_MANIFEST, CAPACITOR_8_BUILD_GRADLE);

      const invalidRun = spawnSync(process.execPath, [cliPath, '--project-dir', projectDir], {
        env: { ...process.env, GITHUB_RUN_NUMBER: '42abc' },
        encoding: 'utf8',
      });
      expect(invalidRun.status).toBe(1);
      expect(invalidRun.stderr).toContain('Invalid GITHUB_RUN_NUMBER');

      const validRun = spawnSync(process.execPath, [cliPath, '--project-dir', projectDir], {
        env: { ...process.env, GITHUB_RUN_NUMBER: '42' },
        encoding: 'utf8',
      });
      expect(validRun.status).toBe(0);
      expect(validRun.stdout).toContain('versionCode=42');
    });
  });
});
