const CSV_HEADERS = [
  'videoId',
  'title',
  'artist',
  'album',
  'durationSec',
  'play_count',
  'last_played_at',
  'is_gym',
  'spotlight_until',
  'snooze_until',
];

function escapeCsvCell(value) {
  const raw = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function serializeLibraryJson(tracks = []) {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'Brio',
      trackCount: tracks.length,
      tracks,
    },
    null,
    2,
  );
}

export function serializeLibraryCsv(tracks = []) {
  const lines = [CSV_HEADERS.join(',')];
  for (const track of tracks) {
    const row = CSV_HEADERS.map((key) => {
      if (key === 'videoId') return escapeCsvCell(track.videoId || track.youtube_id || track.id || '');
      return escapeCsvCell(track[key]);
    });
    lines.push(row.join(','));
  }
  return lines.join('\r\n');
}

export function downloadTextFile(filename, content, mimeType) {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
