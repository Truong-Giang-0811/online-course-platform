import { loadScript } from "./loadScript";

let apiPromise;

export function loadYouTubePlayerAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      let timeout;
      const cleanup = () => {
        clearTimeout(timeout);
        if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = previous;
      };
      const ready = () => {
        try { previous?.(); } finally {
          if (window.YT?.Player) { cleanup(); resolve(window.YT); }
        }
      };
      const fail = (error) => { cleanup(); reject(error); };
      window.onYouTubeIframeAPIReady = ready;
      timeout = setTimeout(() => fail(new Error("Không tải được trình phát YouTube. Vui lòng thử lại.")), 15000);
      loadScript("https://www.youtube.com/iframe_api")
        .then(() => { if (window.YT?.Player) { cleanup(); resolve(window.YT); } })
        .catch(fail);
    }).catch((error) => { apiPromise = null; throw error; });
  }
  return apiPromise;
}
