const youtubeHosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

export const getYouTubeId = (value) => {
  try {
    const url = new URL(String(value).trim());
    if (!["http:", "https:"].includes(url.protocol)) return null;
    let id = null;
    if (url.hostname === "youtu.be") id = url.pathname.split("/")[1];
    else if (youtubeHosts.has(url.hostname)) {
      const [, kind, videoId] = url.pathname.split("/");
      if (kind === "watch") id = url.searchParams.get("v");
      else if (["embed", "shorts", "live", "v"].includes(kind)) id = videoId;
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id || "") ? id : null;
  } catch { return null; }
};

export const isTrackableVideo = (lesson) => {
  const url = lesson.videoUrl?.trim();
  if (!url) return false;
  if (getYouTubeId(url)) return true;
  try {
    const parsed = new URL(url);
    return ["http:", "https:"].includes(parsed.protocol) &&
      (lesson.videoProvider === "cloudinary" || /\.(mp4|webm|ogg|m4v)$/i.test(parsed.pathname));
  } catch { return false; }
};
