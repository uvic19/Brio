import { describe, expect, it } from 'vitest';
import { selectMatchingYouTubeVideo } from '../ytPlaylistServer';

describe('selectMatchingYouTubeVideo', () => {
  const track = {
    videoId: 'original-audio-upload',
    artist: 'Vishal Shekhar',
    title: 'Ishq Bulava',
    durationSec: 300,
  };

  it('selects a matching music video and rejects the original audio upload', () => {
    expect(selectMatchingYouTubeVideo([
      { id: 'original-audio-upload', title: { text: 'Ishq Bulava - Topic' }, author: { name: 'Vishal Shekhar' }, duration: { seconds: 300 } },
      { id: 'official-video', title: { text: 'Ishq Bulava Official Music Video' }, author: { name: 'Sony Music India' }, duration: { seconds: 296 } },
    ], track)).toEqual(expect.objectContaining({ videoId: 'official-video' }));
  });

  it('rejects lyric uploads and unrelated partial matches', () => {
    expect(selectMatchingYouTubeVideo([
      { id: 'lyrics', title: { text: 'Ishq Bulava Lyrical Video' }, author: { name: 'Sony Music India' }, duration: { seconds: 300 } },
      { id: 'random', title: { text: 'Ishq Bulava dance cover' }, author: { name: 'Random Channel' }, duration: { seconds: 300 } },
    ], track)).toBeNull();
  });

  it('accepts common spelling variants from official label uploads', () => {
    expect(selectMatchingYouTubeVideo([
      { id: 't-series-video', title: { text: 'Dilliwali Girlfriend Full Song Yeh Jawaani Hai Deewani Pritam' }, author: { name: 'T-Series' }, duration: { seconds: 261 } },
    ], { ...track, title: 'Dilliwaali Girlfriend', artist: 'Pritam, Arijit Singh, Sunidhi Chauhan, Kumaar', durationSec: 261 })).toEqual(
      expect.objectContaining({ videoId: 't-series-video' }),
    );
  });
});
