import { describe, expect, it } from 'vitest';
import { serializeLibraryCsv, serializeLibraryJson } from '../wrappedExport';

describe('wrappedExport', () => {
  const sampleTracks = [
    {
      videoId: 'abc123',
      title: 'Tum Hi Ho, Acoustic',
      artist: 'Arijit "Live" Singh',
      album: 'Aashiqui 2',
      durationSec: 262,
      play_count: 14,
      last_played_at: 1700000000000,
      is_gym: false,
    },
  ];

  it('serializes library tracks to formatted JSON with metadata', () => {
    const parsed = JSON.parse(serializeLibraryJson(sampleTracks));
    expect(parsed.app).toBe('Brio');
    expect(parsed.trackCount).toBe(1);
    expect(parsed.tracks[0].videoId).toBe('abc123');
  });

  it('escapes commas and quotes in RFC-4180 CSV output', () => {
    const csv = serializeLibraryCsv(sampleTracks);
    const lines = csv.split('\r\n');
    expect(lines[0]).toContain('videoId,title,artist');
    expect(lines[1]).toContain('"Tum Hi Ho, Acoustic"');
    expect(lines[1]).toContain('"Arijit ""Live"" Singh"');
  });
});
