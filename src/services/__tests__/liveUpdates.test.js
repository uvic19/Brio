import { describe, expect, it } from 'vitest';
import { validateLiveUpdateManifest } from '../liveUpdates';

describe('validateLiveUpdateManifest', () => {
  const manifest = {
    bundleId: 'v1.1.0',
    nativeVersionCode: 4,
    url: 'https://github.com/uvic19/Brio/releases/download/v1.1.0/Brio-live-update.zip',
    checksum: 'a'.repeat(43) + '=',
  };

  it('accepts a matching release bundle for the installed Android version', () => {
    expect(validateLiveUpdateManifest(manifest, '4')).toEqual(manifest);
  });

  it('rejects mismatched native versions and untrusted bundle URLs', () => {
    expect(() => validateLiveUpdateManifest(manifest, '3')).toThrow(/matching APK/);
    expect(() =>
      validateLiveUpdateManifest({ ...manifest, url: 'https://attacker.invalid/update.zip' }, '4')
    ).toThrow(/Brio GitHub releases/);
  });
});
