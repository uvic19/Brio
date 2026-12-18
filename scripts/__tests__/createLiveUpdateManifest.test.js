import { describe, expect, it } from 'vitest';
import { createLiveUpdateManifest } from '../create-live-update-manifest';

describe('createLiveUpdateManifest', () => {
  const validInput = {
    tagName: 'v1.1.0',
    bundleUrl: 'https://github.com/uvic19/Brio/releases/download/v1.1.0/Brio-live-update.zip',
    checksum: 'a'.repeat(43) + '=',
    nativeVersionCode: 4,
  };

  it('creates a release-scoped OTA manifest tied to the native version', () => {
    expect(createLiveUpdateManifest(validInput)).toEqual({
      bundleId: 'v1.1.0',
      nativeVersionCode: 4,
      url: validInput.bundleUrl,
      checksum: validInput.checksum,
    });
  });

  it('rejects malformed or untrusted release metadata', () => {
    expect(() => createLiveUpdateManifest({ ...validInput, tagName: 'latest' })).toThrow(/semantic release tag/);
    expect(() => createLiveUpdateManifest({ ...validInput, bundleUrl: 'https://attacker.invalid/bundle.zip' })).toThrow(
      /Brio GitHub release asset/
    );
    expect(() =>
      createLiveUpdateManifest({
        ...validInput,
        bundleUrl: 'https://github.com/uvic19/Brio/releases/download/v1.0.2/Brio-live-update.zip',
      })
    ).toThrow(/Brio GitHub release asset/);
    expect(() => createLiveUpdateManifest({ ...validInput, nativeVersionCode: 0 })).toThrow(/version code/);
  });
});
