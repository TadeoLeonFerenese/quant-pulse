import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const ALLOWED_ANDROID_PERMISSIONS = ['android.permission.INTERNET'] as const;

export type AllowedAndroidPermission = (typeof ALLOWED_ANDROID_PERMISSIONS)[number];

export interface AndroidVersionMetadata {
  readonly versionCode: number;
  readonly versionName: string;
}

export interface AndroidSecurityAuditResult {
  readonly ok: boolean;
  readonly violations: readonly string[];
}

export interface HardenedProjectSummary {
  readonly manifestPath: string;
  readonly networkSecurityConfigPath: string;
  readonly appBuildGradlePath: string;
  readonly versionCode: number;
  readonly versionName: string;
  readonly permissions: readonly AllowedAndroidPermission[];
}

export class AndroidSecurityError extends Error {
  public readonly violations: readonly string[];

  public constructor(message: string, violations: readonly string[]) {
    super(message);
    this.name = 'AndroidSecurityError';
    this.violations = violations;
  }
}

const ALLOWED_PERMISSION_SET: ReadonlySet<string> = new Set<string>(ALLOWED_ANDROID_PERMISSIONS);
const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const XML_COMMENT_PATTERN = /<!--[\s\S]*?-->/g;
const APPLICATION_OPEN_TAG_PATTERN = /<application\b[^>]*>/;
const COMMENT_OR_APPLICATION_TAG_PATTERN = /<!--[\s\S]*?-->|<application\b[^>]*>/g;
const USES_PERMISSION_TAG_PATTERN = /<uses-permission\b[^>]*>/g;
const CERTIFICATES_TAG_PATTERN = /<certificates\b[^>]*>/g;
const ANDROID_NAME_ATTR_PATTERN = /\bandroid:name\s*=\s*["']([^"']+)["']/;
const SRC_ATTR_PATTERN = /\bsrc\s*=\s*["']([^"']+)["']/;

const SIGNING_START_MARKER = '// QUANT_PULSE_ENV_SIGNING_START';
const SIGNING_END_MARKER = '// QUANT_PULSE_ENV_SIGNING_END';

const ENV_SIGNING_BLOCK = `${SIGNING_START_MARKER}
android {
    signingConfigs {
        release {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (ksPath != null && !ksPath.trim().isEmpty()) {
                storeFile file(ksPath)
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH") != null && !System.getenv("ANDROID_KEYSTORE_PATH").trim().isEmpty()) {
                signingConfig signingConfigs.release
            }
        }
    }
}
${SIGNING_END_MARKER}
`;

function stripXmlComments(xml: string): string {
  return xml.replace(XML_COMMENT_PATTERN, '');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function upsertApplicationAttribute(openTag: string, attrName: string, attrValue: string): string {
  const attrPattern = new RegExp(`\\b${escapeRegExp(attrName)}\\s*=\\s*["'][^"']*["']`, 'g');
  if (attrPattern.test(openTag)) {
    return openTag.replace(attrPattern, `${attrName}="${attrValue}"`);
  }

  return openTag.replace(/^<application\b/, `<application\n        ${attrName}="${attrValue}"`);
}

function isAllowedPermission(permission: string): permission is AllowedAndroidPermission {
  return ALLOWED_PERMISSION_SET.has(permission);
}

export function buildNetworkSecurityConfigXml(): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors>
      <certificates src="system" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;
}

export function buildLauncherIconBackgroundXml(): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
  <gradient
      android:type="linear"
      android:angle="135"
      android:startColor="#020617"
      android:centerColor="#0F172A"
      android:endColor="#0A2426" />
</shape>
`;
}

export function buildLauncherIconForegroundXml(): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
  <path
      android:pathData="M54,23 A31,31 0 1,1 53.99,23 Z"
      android:strokeColor="#1E293B"
      android:strokeAlpha="0.85"
      android:strokeWidth="1.8" />
  <path
      android:pathData="M30,55 L41,55 L46.5,41 L54.5,69 L61,48 L66,55 L78,55"
      android:strokeColor="#10B981"
      android:strokeAlpha="0.28"
      android:strokeWidth="8"
      android:strokeLineCap="round"
      android:strokeLineJoin="round" />
  <path
      android:pathData="M30,55 L41,55 L46.5,41 L54.5,69 L61,48 L66,55 L78,55"
      android:strokeColor="#34D399"
      android:strokeWidth="4.2"
      android:strokeLineCap="round"
      android:strokeLineJoin="round" />
</vector>
`;
}

export function buildAdaptiveLauncherIconXml(): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@drawable/quant_pulse_icon_bg" />
  <foreground android:drawable="@drawable/quant_pulse_icon_fg" />
  <monochrome android:drawable="@drawable/quant_pulse_icon_fg" />
</adaptive-icon>
`;
}

interface LiveTagSpan {
  readonly tag: string;
  readonly start: number;
  readonly end: number;
}

function findFirstLiveApplicationTag(manifestXml: string): LiveTagSpan | null {
  for (const match of manifestXml.matchAll(COMMENT_OR_APPLICATION_TAG_PATTERN)) {
    const token = match[0];
    if (token.startsWith('<!--')) {
      continue;
    }
    return {
      tag: token,
      start: match.index,
      end: match.index + token.length,
    };
  }
  return null;
}

export function extractAndroidPermissions(manifestXml: string): readonly string[] {
  const cleanedXml = stripXmlComments(manifestXml);
  const tags = cleanedXml.match(USES_PERMISSION_TAG_PATTERN) ?? [];
  const seen = new Set<string>();
  const permissions: string[] = [];

  for (const tag of tags) {
    const nameMatch = ANDROID_NAME_ATTR_PATTERN.exec(tag);
    const permissionName = nameMatch?.[1];
    if (permissionName !== undefined && !seen.has(permissionName)) {
      seen.add(permissionName);
      permissions.push(permissionName);
    }
  }

  return permissions;
}

export function hardenAndroidManifestXml(manifestXml: string): string {
  const violations: string[] = [];
  const permissions = extractAndroidPermissions(manifestXml);

  if (!permissions.includes('android.permission.INTERNET')) {
    violations.push(
      'AndroidManifest.xml is missing required permission android.permission.INTERNET',
    );
  }

  for (const permission of permissions) {
    if (!isAllowedPermission(permission)) {
      violations.push(`Disallowed Android permission detected: ${permission}`);
    }
  }

  const liveApplicationTag = findFirstLiveApplicationTag(manifestXml);
  if (liveApplicationTag === null) {
    violations.push('AndroidManifest.xml is missing the <application> element');
  }

  if (violations.length > 0 || liveApplicationTag === null) {
    throw new AndroidSecurityError(
      `AndroidManifest.xml failed fail-closed security validation: ${violations.join('; ')}`,
      violations,
    );
  }

  let hardenedTag = upsertApplicationAttribute(
    liveApplicationTag.tag,
    'android:allowBackup',
    'false',
  );
  hardenedTag = upsertApplicationAttribute(
    hardenedTag,
    'android:networkSecurityConfig',
    '@xml/network_security_config',
  );
  hardenedTag = upsertApplicationAttribute(hardenedTag, 'android:usesCleartextTraffic', 'false');

  return `${manifestXml.slice(0, liveApplicationTag.start)}${hardenedTag}${manifestXml.slice(liveApplicationTag.end)}`;
}

export function patchAppBuildGradle(
  gradleContent: string,
  version: AndroidVersionMetadata,
): string {
  const violations: string[] = [];

  if (!Number.isInteger(version.versionCode) || version.versionCode < 1) {
    violations.push(
      `Invalid Android versionCode "${String(version.versionCode)}": must be a positive integer >= 1`,
    );
  }

  if (!SEMVER_PATTERN.test(version.versionName)) {
    violations.push(
      `Invalid Android versionName "${version.versionName}": must match strict semantic versioning (X.Y.Z)`,
    );
  }

  const versionCodePattern = /^(\s*versionCode(?:\s*=\s*|\s+))\d+(\s*)$/m;
  const versionNamePattern = /^(\s*versionName(?:\s*=\s*|\s+))["'][^"']*["'](\s*)$/m;

  if (!versionCodePattern.test(gradleContent)) {
    violations.push('app/build.gradle is missing a versionCode declaration');
  }

  if (!versionNamePattern.test(gradleContent)) {
    violations.push('app/build.gradle is missing a versionName declaration');
  }

  if (violations.length > 0) {
    throw new AndroidSecurityError(
      `app/build.gradle patching rejected: ${violations.join('; ')}`,
      violations,
    );
  }

  const signingBlockPattern = new RegExp(
    `\\n*${escapeRegExp(SIGNING_START_MARKER)}[\\s\\S]*?${escapeRegExp(SIGNING_END_MARKER)}\\s*`,
    'g',
  );

  const withoutExistingSigning = gradleContent.replace(signingBlockPattern, '').trimEnd();

  const updatedVersion = withoutExistingSigning
    .replace(versionCodePattern, `$1${String(version.versionCode)}$2`)
    .replace(versionNamePattern, `$1"${version.versionName}"$2`);

  return `${updatedVersion}\n\n${ENV_SIGNING_BLOCK}`;
}

export function auditHardenedAndroidProject(params: {
  readonly manifestXml: string;
  readonly networkSecurityConfigXml: string;
  readonly appBuildGradle: string;
}): AndroidSecurityAuditResult {
  const violations: string[] = [];

  const cleanedManifest = stripXmlComments(params.manifestXml);
  const applicationMatch = APPLICATION_OPEN_TAG_PATTERN.exec(cleanedManifest);

  if (applicationMatch === null) {
    violations.push('AndroidManifest.xml is missing <application>');
  } else {
    const appTag = applicationMatch[0];
    if (!/\bandroid:usesCleartextTraffic\s*=\s*["']false["']/.test(appTag)) {
      violations.push('AndroidManifest.xml must set android:usesCleartextTraffic="false"');
    }
    if (/\bandroid:usesCleartextTraffic\s*=\s*["']true["']/.test(appTag)) {
      violations.push('AndroidManifest.xml must not enable android:usesCleartextTraffic="true"');
    }
    if (
      !/\bandroid:networkSecurityConfig\s*=\s*["']@xml\/network_security_config["']/.test(appTag)
    ) {
      violations.push(
        'AndroidManifest.xml must set android:networkSecurityConfig="@xml/network_security_config"',
      );
    }
    if (!/\bandroid:allowBackup\s*=\s*["']false["']/.test(appTag)) {
      violations.push('AndroidManifest.xml must set android:allowBackup="false"');
    }
    if (/\bandroid:allowBackup\s*=\s*["']true["']/.test(appTag)) {
      violations.push('AndroidManifest.xml must not enable android:allowBackup="true"');
    }
  }

  const permissions = extractAndroidPermissions(cleanedManifest);
  if (!permissions.includes('android.permission.INTERNET')) {
    violations.push('AndroidManifest.xml must declare android.permission.INTERNET');
  }
  for (const permission of permissions) {
    if (!isAllowedPermission(permission)) {
      violations.push(`Disallowed Android permission detected in audit: ${permission}`);
    }
  }

  const cleanedNetSec = stripXmlComments(params.networkSecurityConfigXml);
  if (!/<base-config\b[^>]*\bcleartextTrafficPermitted\s*=\s*["']false["']/.test(cleanedNetSec)) {
    violations.push('network_security_config.xml must declare cleartextTrafficPermitted="false"');
  }
  if (/\bcleartextTrafficPermitted\s*=\s*["']true["']/.test(cleanedNetSec)) {
    violations.push('network_security_config.xml must not permit cleartext traffic');
  }
  if (/<domain-config\b/.test(cleanedNetSec)) {
    violations.push('network_security_config.xml must not declare <domain-config> exceptions');
  }
  if (/<debug-overrides\b/.test(cleanedNetSec)) {
    violations.push(
      'network_security_config.xml must not declare <debug-overrides> trust exceptions',
    );
  }

  const certificateTags = cleanedNetSec.match(CERTIFICATES_TAG_PATTERN) ?? [];
  let hasSystemCertificateTrust = false;
  for (const certTag of certificateTags) {
    const srcMatch = SRC_ATTR_PATTERN.exec(certTag);
    const srcValue = srcMatch?.[1];
    if (srcValue === undefined) {
      violations.push(
        'network_security_config.xml contains a <certificates> entry missing src="system"',
      );
    } else if (srcValue === 'system') {
      hasSystemCertificateTrust = true;
    } else {
      violations.push(
        `network_security_config.xml must trust only system CAs (disallowed src="${srcValue}")`,
      );
    }
  }
  if (!hasSystemCertificateTrust) {
    violations.push(
      'network_security_config.xml must trust system CAs (<certificates src="system" />)',
    );
  }

  const requiredEnvCalls = [
    'System.getenv("ANDROID_KEYSTORE_PATH")',
    'System.getenv("ANDROID_KEYSTORE_PASSWORD")',
    'System.getenv("ANDROID_KEY_ALIAS")',
    'System.getenv("ANDROID_KEY_PASSWORD")',
  ] as const;

  for (const envCall of requiredEnvCalls) {
    if (!params.appBuildGradle.includes(envCall)) {
      violations.push(`app/build.gradle is missing env-driven signing reference: ${envCall}`);
    }
  }

  if (
    /\b(?:storePassword|keyPassword|keyAlias|keystorePassword|keystoreAliasPassword)\s*(?:=\s*|\(\s*|\s+)["'][^"']+["']/i.test(
      params.appBuildGradle,
    )
  ) {
    violations.push(
      'app/build.gradle contains a hardcoded signing credential literal (storePassword/keyPassword/keyAlias)',
    );
  }

  if (
    /\bstoreFile\s*(?:=\s*|\(\s*|\s+)(?:file|new\s+File)\s*\(\s*["'][^"']+["']\s*\)/i.test(
      params.appBuildGradle,
    )
  ) {
    violations.push('app/build.gradle contains a hardcoded keystore storeFile path literal');
  }

  return {
    ok: violations.length === 0,
    violations,
  };
}

export function hardenAndroidProjectDirectory(
  projectDir: string,
  version: AndroidVersionMetadata,
): HardenedProjectSummary {
  const manifestPath = join(projectDir, 'app', 'src', 'main', 'AndroidManifest.xml');
  const networkSecurityConfigPath = join(
    projectDir,
    'app',
    'src',
    'main',
    'res',
    'xml',
    'network_security_config.xml',
  );
  const appBuildGradlePath = join(projectDir, 'app', 'build.gradle');

  const missingFiles: string[] = [];
  if (!existsSync(manifestPath)) {
    missingFiles.push(`Missing AndroidManifest.xml at ${manifestPath}`);
  }
  if (!existsSync(appBuildGradlePath)) {
    missingFiles.push(`Missing app/build.gradle at ${appBuildGradlePath}`);
  }
  if (missingFiles.length > 0) {
    throw new AndroidSecurityError(
      `Android scaffold incomplete: ${missingFiles.join('; ')}`,
      missingFiles,
    );
  }

  const rawManifest = readFileSync(manifestPath, 'utf8');
  const rawBuildGradle = readFileSync(appBuildGradlePath, 'utf8');

  const hardenedManifest = hardenAndroidManifestXml(rawManifest);
  const networkSecurityConfigXml = buildNetworkSecurityConfigXml();
  const patchedBuildGradle = patchAppBuildGradle(rawBuildGradle, version);

  mkdirSync(dirname(networkSecurityConfigPath), { recursive: true });
  writeFileSync(networkSecurityConfigPath, networkSecurityConfigXml, 'utf8');
  writeFileSync(manifestPath, hardenedManifest, 'utf8');
  writeFileSync(appBuildGradlePath, patchedBuildGradle, 'utf8');

  const resDir = join(projectDir, 'app', 'src', 'main', 'res');
  const iconBgPath = join(resDir, 'drawable', 'quant_pulse_icon_bg.xml');
  const iconFgPath = join(resDir, 'drawable', 'quant_pulse_icon_fg.xml');
  const adaptiveIconPath = join(resDir, 'mipmap-anydpi-v26', 'ic_launcher.xml');
  const adaptiveRoundIconPath = join(resDir, 'mipmap-anydpi-v26', 'ic_launcher_round.xml');
  const adaptiveIconXml = buildAdaptiveLauncherIconXml();

  mkdirSync(dirname(iconBgPath), { recursive: true });
  mkdirSync(dirname(adaptiveIconPath), { recursive: true });
  writeFileSync(iconBgPath, buildLauncherIconBackgroundXml(), 'utf8');
  writeFileSync(iconFgPath, buildLauncherIconForegroundXml(), 'utf8');
  writeFileSync(adaptiveIconPath, adaptiveIconXml, 'utf8');
  writeFileSync(adaptiveRoundIconPath, adaptiveIconXml, 'utf8');

  // Fail-closed post-write verification by re-reading actual files from disk
  const writtenManifest = readFileSync(manifestPath, 'utf8');
  const writtenNetSec = readFileSync(networkSecurityConfigPath, 'utf8');
  const writtenGradle = readFileSync(appBuildGradlePath, 'utf8');

  const auditResult = auditHardenedAndroidProject({
    manifestXml: writtenManifest,
    networkSecurityConfigXml: writtenNetSec,
    appBuildGradle: writtenGradle,
  });

  if (!auditResult.ok) {
    throw new AndroidSecurityError(
      `Post-hardening Android security audit failed: ${auditResult.violations.join('; ')}`,
      auditResult.violations,
    );
  }

  const verifiedPermissions =
    extractAndroidPermissions(writtenManifest).filter(isAllowedPermission);

  return {
    manifestPath,
    networkSecurityConfigPath,
    appBuildGradlePath,
    versionCode: version.versionCode,
    versionName: version.versionName,
    permissions: verifiedPermissions,
  };
}
