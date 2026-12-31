import { describe, expect, it } from 'vitest';
import {
  isOriginalAudioFormat,
  parseAlbumResponse,
  parseArtistResponse,
  parseExploreResponse,
  parseHomeResponse,
  parseNextVideoCounterpart,
} from '../ytmParser';

describe('ytmParser', () => {
  it('parses Home chips and Speed Dial shelf', () => {
    const sample = {
      contents: {
        singleColumnBrowseResultsRenderer: {
          tabs: [
            {
              tabRenderer: {
                content: {
                  sectionListRenderer: {
                    header: {
                      chipCloudRenderer: {
                        chips: [
                          {
                            chipCloudChipRenderer: {
                              text: { runs: [{ text: 'Energize' }] },
                              isSelected: true,
                              navigationEndpoint: { browseEndpoint: { params: 'chip-1' } },
                            },
                          },
                        ],
                      },
                    },
                    contents: [
                      {
                        musicCarouselShelfRenderer: {
                          header: {
                            musicCarouselShelfBasicHeaderRenderer: {
                              title: { runs: [{ text: 'Listen again' }] },
                            },
                          },
                          contents: [
                            {
                              musicTwoRowItemRenderer: {
                                title: { runs: [{ text: 'Blinding Lights' }] },
                                subtitle: { runs: [{ text: 'The Weeknd' }] },
                                navigationEndpoint: { watchEndpoint: { videoId: 'vid-1' } },
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    };

    const parsed = parseHomeResponse(sample);
    expect(parsed.chips).toEqual([{ label: 'Energize', params: 'chip-1', selected: true }]);
    expect(parsed.shelves).toHaveLength(1);
    expect(parsed.shelves[0].speedDial).toBe(true);
    expect(parsed.shelves[0].items[0].videoId).toBe('vid-1');
  });

  it('parses Explore new releases and mood stripe colors', () => {
    const sample = {
      contents: {
        singleColumnBrowseResultsRenderer: {
          tabs: [
            {
              tabRenderer: {
                content: {
                  sectionListRenderer: {
                    contents: [
                      {
                        musicCarouselShelfRenderer: {
                          header: {
                            musicCarouselShelfBasicHeaderRenderer: {
                              title: { runs: [{ text: 'New releases' }] },
                            },
                          },
                          contents: [
                            {
                              musicTwoRowItemRenderer: {
                                title: { runs: [{ text: 'Hurry Up Tomorrow' }] },
                                subtitle: { runs: [{ text: 'Album • The Weeknd' }] },
                                navigationEndpoint: { browseEndpoint: { browseId: 'MPREb_123' } },
                              },
                            },
                          ],
                        },
                      },
                      {
                        gridRenderer: {
                          header: { gridHeaderRenderer: { title: { runs: [{ text: 'Moods & moments' }] } } },
                          items: [
                            {
                              musicNavigationButtonRenderer: {
                                buttonText: { runs: [{ text: 'Chill' }] },
                                solid: { leftStripeColor: 0xff6ee7b7 },
                                clickCommand: { browseEndpoint: { params: 'mood-chill' } },
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    };

    const parsed = parseExploreResponse(sample);
    expect(parsed.newReleases[0]).toMatchObject({ kind: 'album', browseId: 'MPREb_123' });
    expect(parsed.moodGroups[0].moods[0]).toEqual({
      title: 'Chill',
      color: '#6ee7b7',
      params: 'mood-chill',
    });
  });

  it('parses Artist and Album metadata cleanly', () => {
    const artist = parseArtistResponse(
      {
        header: {
          musicImmersiveHeaderRenderer: {
            title: { runs: [{ text: 'Arijit Singh' }] },
            subscriptionButton: {
              subscribeButtonRenderer: {
                channelId: 'UC_arijit',
                subscribed: true,
                subscriberCountText: { runs: [{ text: '12M subscribers' }] },
              },
            },
          },
        },
      },
      'UC_arijit',
    );
    expect(artist).toMatchObject({
      id: 'UC_arijit',
      name: 'Arijit Singh',
      channelId: 'UC_arijit',
      subscribed: true,
      subscribers: '12M subscribers',
    });

    const album = parseAlbumResponse(
      {
        header: {
          musicResponsiveHeaderRenderer: {
            title: { runs: [{ text: 'Rockstar' }] },
            subtitle: { runs: [{ text: 'Album • 2011' }] },
            straplineTextOne: { runs: [{ text: 'A.R. Rahman', navigationEndpoint: { browseEndpoint: { browseId: 'UC_arr' } } }] },
          },
        },
      },
      'MPREb_rockstar',
    );
    expect(album.title).toBe('Rockstar');
    expect(album.artists[0]).toEqual({ name: 'A.R. Rahman', id: 'UC_arr' });
  });

  it('extracts video counterpart and filters dubbed xtags', () => {
    const counterpart = parseNextVideoCounterpart({
      contents: {
        singleColumnMusicWatchNextResultsRenderer: {
          tabbedRenderer: {
            watchNextTabbedResultsRenderer: {
              tabs: [
                {
                  tabRenderer: {
                    content: {
                      musicQueueRenderer: {
                        content: {
                          playlistPanelRenderer: {
                            contents: [
                              {
                                playlistPanelVideoWrapperRenderer: {
                                  counterpart: [
                                    {
                                      counterpartRenderer: {
                                        playlistPanelVideoRenderer: { videoId: 'mv-999' },
                                      },
                                    },
                                  ],
                                },
                              },
                            ],
                          },
                        },
                      },
                    },
                  },
                },
              ],
            },
          },
        },
      },
    });
    expect(counterpart).toBe('mv-999');

    const dubbed = btoa('\x05acont\x12\x06dubbed');
    const original = btoa('\x05acont\x12\x08original');
    expect(isOriginalAudioFormat({ xtags: dubbed })).toBe(false);
    expect(isOriginalAudioFormat({ xtags: original })).toBe(true);
  });
});
