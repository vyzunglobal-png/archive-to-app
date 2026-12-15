import { describe, expect, it } from "vitest";
import { buildItunesSearchUrl, formatTrackLabel, mapItunesResults, upgradeArtworkUrl } from "@/lib/studio/music-search";

describe("Live iTunes song search engine", () => {
  it("builds the free public iTunes Search API URL with limit=25", () => {
    expect(buildItunesSearchUrl("Kesariya Arijit")).toBe(
      "https://itunes.apple.com/search?term=Kesariya%20Arijit&media=music&entity=song&limit=25",
    );
  });

  it("upgrades 100x100 artwork URLs to 300x300 HTTPS covers", () => {
    expect(upgradeArtworkUrl("http://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg")).toBe(
      "https://is1-ssl.mzstatic.com/image/thumb/300x300bb.jpg",
    );
  });

  it("maps valid songs with previewUrl and filters out entries without audio preview", () => {
    const songs = mapItunesResults([
      {
        trackId: 101,
        trackName: "Blinding Lights",
        artistName: "The Weeknd",
        artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg",
        previewUrl: "https://audio-ssl.itunes.apple.com/preview.m4a",
        trackTimeMillis: 200000,
      },
      {
        trackId: 102,
        trackName: "No Preview Track",
        artistName: "Unknown",
      },
    ]);
    expect(songs).toEqual([
      {
        id: "101",
        title: "Blinding Lights",
        artist: "The Weeknd",
        coverArt: "https://is1-ssl.mzstatic.com/image/thumb/300x300bb.jpg",
        previewUrl: "https://audio-ssl.itunes.apple.com/preview.m4a",
        durationSec: 200,
      },
    ]);
  });

  it("formats marquee track labels with title and artist", () => {
    expect(formatTrackLabel("Kesariya", "Arijit Singh")).toBe("Kesariya · Arijit Singh");
    expect(formatTrackLabel("Original Audio", null)).toBe("Original Audio");
  });
});