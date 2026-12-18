import { describe, expect, it } from 'vitest';
import { selectMatchingYouTubeVideo } from '../ytPlaylistServer';

describe('selectMatchingYouTubeVideo', () => {
  const track = {
    videoId: 'original-audio',
    title: 'Jhoom (R&B Mix)',
    artist: 'Ali Zafar',
    durationSec: 240,
  };

  it('prefers a matching music video over the original Topic upload and lyric results', () => {
    const result = selectMatchingYouTubeVideo([
      {
        id: 'original-audio',
        title: 'Jhoom (R&B Mix) Official Audio',
        author: { name: 'Ali Zafar - Topic' },
        duration: { seconds: 240 },
      },
      {
        id: 'lyrics-video',
        title: 'Jhoom Lyrics',
        author: { name: 'Ali Zafar' },
        duration: { seconds: 240 },
      },
      {
        id: 'official-video',
        title: 'Jhoom Official Music Video',
        author: { name: 'Sony Music India' },
        duration: { seconds: 245 },
      },
    ], track);

    expect(result).toMatchObject({ videoId: 'official-video', durationSec: 245 });
  });

  it('rejects candidates with unrelated artists or durations', () => {
    const result = selectMatchingYouTubeVideo([
      {
        id: 'wrong-artist',
        title: 'Jhoom Official Music Video',
        author: { name: 'Another Artist' },
        duration: { seconds: 240 },
      },
      {
        id: 'wrong-duration',
        title: 'Jhoom Official Music Video',
        author: { name: 'Ali Zafar' },
        duration: { seconds: 900 },
      },
    ], track);

    expect(result).toBeNull();
  });
});
