import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function createLiveUpdateManifest({ tagName, bundleUrl, checksum, nativeVersionCode }) {
  if (!/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(tagName || '')) {
    throw new Error('A semantic release tag is required to create a live-update manifest.');
  }
  const expectedBundleUrl =
    `https://github.com/uvic19/Brio/releases/download/${encodeURIComponent(tagName)}/Brio-live-update.zip`;
  if (bundleUrl !== expectedBundleUrl) {
    throw new Error('The live-update bundle URL must point to a Brio GitHub release asset.');
  }
  if (!/^[a-f0-9]{64}$/i.test(checksum || '')) {
    throw new Error('The live-update bundle checksum must be a SHA-256 digest in hex.');
  }
  if (!Number.isSafeInteger(nativeVersionCode) || nativeVersionCode < 1) {
    throw new Error('A valid Android native version code is required.');
  }

  return {
    bundleId: tagName,
    nativeVersionCode,
    url: bundleUrl,
    checksum: checksum.toLowerCase(),
  };
}

async function main() {
  const tagName = process.env.GITHUB_REF_NAME;
  const bundlePath = path.resolve('Brio-live-update.zip');
  const buildGradlePath = path.resolve('android/app/build.gradle');
  const bundle = await readFile(bundlePath);
  const gradle = await readFile(buildGradlePath, 'utf8');
  const versionCodeMatch = gradle.match(/^\s*versionCode\s+(\d+)\s*$/m);
  if (!versionCodeMatch) throw new Error('Could not read Android versionCode from build.gradle.');

  const bundleUrl =
    `https://github.com/uvic19/Brio/releases/download/${encodeURIComponent(tagName)}/Brio-live-update.zip`;
  const manifest = createLiveUpdateManifest({
    tagName,
    bundleUrl,
    checksum: createHash('sha256').update(bundle).digest('hex'),
    nativeVersionCode: Number(versionCodeMatch[1]),
  });
  await writeFile(path.resolve('Brio-live-update.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
