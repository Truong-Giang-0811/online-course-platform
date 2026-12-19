export const isDirectVideo = (lesson) => {
  const url = lesson?.videoUrl?.trim();
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return ["http:", "https:"].includes(parsed.protocol) &&
      (lesson.videoProvider === "cloudinary" || /\.(mp4|webm|ogg|m4v)$/i.test(parsed.pathname));
  } catch { return false; }
};
