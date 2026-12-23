// Native bridge for the Capacitor build (Android APK / iOS).
// Gives the web app durable storage, file export via the share sheet,
// and German text-to-speech where the WebView has none (Android).
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

const PREFIX = 'dlsf.v1';
const native = Capacitor.isNativePlatform();
window.NATIVE = native ? Capacitor.getPlatform() : false;

async function restore() {
  // WebView localStorage can be cleared by the OS; Preferences (SharedPreferences /
  // UserDefaults) is not. Mirror every app key there and restore on start.
  try {
    const { keys } = await Preferences.keys();
    for (const k of keys) {
      if (!k.startsWith(PREFIX) || localStorage.getItem(k) !== null) continue;
      const { value } = await Preferences.get({ key: k });
      if (value !== null) localStorage.setItem(k, value);
    }
  } catch (e) { console.warn('restore', e); }
  const set = Storage.prototype.setItem, rm = Storage.prototype.removeItem;
  const timers = {};
  Storage.prototype.setItem = function (k, v) {
    set.call(this, k, v);
    if (this === localStorage && String(k).startsWith(PREFIX)) {
      clearTimeout(timers[k]);
      timers[k] = setTimeout(() => Preferences.set({ key: k, value: String(v) }).catch(() => {}), 300);
    }
  };
  Storage.prototype.removeItem = function (k) {
    rm.call(this, k);
    if (this === localStorage && String(k).startsWith(PREFIX)) {
      clearTimeout(timers[k]);
      Preferences.remove({ key: k }).catch(() => {});
    }
  };
  // Flush pending writes when the app goes to background.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    for (const k of Object.keys(timers)) {
      clearTimeout(timers[k]);
      const v = localStorage.getItem(k);
      if (v !== null) Preferences.set({ key: k, value: v }).catch(() => {});
    }
  });
}

async function ttsOk() {
  try {
    const { languages } = await TextToSpeech.getSupportedLanguages();
    return (languages || []).some((l) => /^de([-_]|$)/i.test(l));
  } catch (e) { return false; }
}

if (native) {
  window.NATIVE_READY = restore();
  window.claude = {
    async use(name) {
      if (name === 'downloads') {
        return {
          async save({ filename, data }) {
            const r = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache, encoding: Encoding.UTF8 });
            try {
              await Share.share({ title: filename, files: [r.uri], dialogTitle: filename });
            } catch (e) {
              if (/cancel/i.test(String(e && (e.message || e)))) { const x = new Error('declined'); x.code = 'declined'; throw x; }
              throw e;
            }
          },
        };
      }
      if (name === 'tts') {
        if (!(await ttsOk())) throw Object.assign(new Error('no German voice'), { code: 'not_granted' });
        return {
          async speak(text, o = {}) {
            await TextToSpeech.stop().catch(() => {});
            await TextToSpeech.speak({ text, lang: 'de-DE', rate: o.rate || 1, category: 'playback' });
          },
        };
      }
      return null; // no account storage in the app: progress stays on the device
    },
  };
} else {
  window.NATIVE_READY = Promise.resolve();
}
