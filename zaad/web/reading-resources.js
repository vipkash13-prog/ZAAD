let tafseerPromise;
export function loadTafseer() {
  if (window.ZAAD_TAFSEER) return Promise.resolve(window.ZAAD_TAFSEER);
  if (!tafseerPromise) {
    tafseerPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './tafseer.js';
      script.onload = () => resolve(window.ZAAD_TAFSEER);
      script.onerror = () => {
        script.remove();
        tafseerPromise = undefined;
        reject(new Error('Tafseer unavailable'));
      };
      document.head.append(script);
    });
  }
  return tafseerPromise;
}

export const reciters = ZAAD_RECITERS;
export function recitationUrl(root, surah) {
  return root + String(surah).padStart(3, '0') + '.mp3';
}
