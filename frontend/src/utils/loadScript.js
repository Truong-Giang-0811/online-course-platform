// Nạp script bên ngoài (Turnstile, Google) đúng một lần.
const cache = new Map();

export const loadScript = (src) => {
  if (!cache.has(src)) {
    cache.set(
      src,
      new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = src;
        script.async = true;
        script.onload = resolve;
        script.onerror = () => {
          cache.delete(src);
          reject(new Error(`Không tải được ${src}`));
        };
        document.head.appendChild(script);
      })
    );
  }
  return cache.get(src);
};
