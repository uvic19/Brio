/**
 * Extracts a subtle dominant RGB tint from an album artwork URL using an offscreen
 * 24x24 canvas. Falls back to null if the image blocks CORS or fails to load.
 */
export function extractPosterTint(imageUrl) {
  return new Promise((resolve) => {
    if (!imageUrl) {
      resolve(null);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, 24, 24);
        const { data: pixels } = ctx.getImageData(0, 0, 24, 24);
        let redSum = 0;
        let greenSum = 0;
        let blueSum = 0;
        let count = 0;

        for (let i = 0; i < pixels.length; i += 16) {
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          if (r + g + b < 45) continue;
          redSum += r;
          greenSum += g;
          blueSum += b;
          count += 1;
        }

        if (count === 0) {
          resolve(null);
          return;
        }
        const r = Math.round(redSum / count);
        const g = Math.round(greenSum / count);
        const b = Math.round(blueSum / count);
        resolve(`rgba(${r}, ${g}, ${b}, 0.28)`);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}
