// Account sync through Firebase (email + password, Cloud Firestore).
// Exposes window.SYNC with the small db interface that the store in app.js expects.
// Every write merges with the server copy inside a transaction, so a device that was
// offline for a while cannot overwrite newer progress made on another device.
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, connectAuthEmulator, onAuthStateChanged,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut,
} from 'firebase/auth';
import { createAI } from './ai.js';
import { getFirestore, connectFirestoreEmulator, collection, doc, getDocs, runTransaction } from 'firebase/firestore/lite';

const POLL = 120000;

// Newest entry wins, per card and per star. "ep" counts resets: a higher one replaces everything.
export function combine(id, old, next) {
  if (!old) return next;
  const a = old.ep || 1, b = next.ep || 1;
  if (a !== b) return a > b ? null : next;
  if (/^p\d+$/.test(id)) {
    const c = { ...next.c };
    for (const [k, r] of Object.entries(old.c || {})) if (!c[k] || (r.t || 0) > (c[k].t || 0)) c[k] = r;
    return { ...next, c };
  }
  if (id === 'fav') {
    const u = { ...next.u };
    for (const [k, t] of Object.entries(old.u || {})) if (u[k] === undefined || Math.abs(t) > Math.abs(u[k])) u[k] = t;
    return { ...next, u };
  }
  if (id === 'set' || id === 'plan') return (old.t || 0) > (next.t || 0) ? null : next;
  return next; // log-<device> is written by its own device only
}

const cfg = window.FIREBASE_CONFIG;
if (cfg && cfg.apiKey) {
  const app = initializeApp(cfg);
  // no popup resolver: it loads remote scripts and hangs inside native web views
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  const fs = getFirestore(app);
  if (window.FIREBASE_EMULATOR) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(fs, '127.0.0.1', 8080);
  }
  const offline = (e) => (navigator.onLine === false || /failed to fetch|network|load failed/i.test(String(e && e.message)) ? Object.assign(new Error('offline'), { code: 'unavailable' }) : e);
  const db = {
    doc: (path) => ({
      async set(data) {
        const ref = doc(fs, path);
        try {
          await runTransaction(fs, async (tx) => {
            const s = await tx.get(ref), v = combine(ref.id, s.exists() ? s.data() : null, data);
            if (v) tx.set(ref, v);
          });
        } catch (e) { throw offline(e); }
      },
    }),
    collection: (path) => ({
      // Reads the account when the app starts, returns to the front, goes online, and every two minutes.
      onSnapshot(cb, fail) {
        let stop = false, busy = false, last = 0;
        const pull = async () => {
          if (stop || busy || document.visibilityState === 'hidden') return;
          busy = true;
          try {
            const s = await getDocs(collection(fs, path));
            last = Date.now();
            if (!stop) cb({ docs: s.docs, metadata: { fromCache: false } });
          } catch (e) { if (!stop) fail(offline(e)); }
          busy = false;
        };
        const wake = () => { if (document.visibilityState === 'visible' && Date.now() - last > 10000) pull(); };
        const timer = setInterval(pull, POLL);
        document.addEventListener('visibilitychange', wake);
        window.addEventListener('online', pull);
        this.pull = pull;
        db.pull = pull;
        pull();
        return () => { stop = true; clearInterval(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', pull); };
      },
    }),
  };
  const TEXT = {
    'auth/invalid-email': 'Email không đúng định dạng.',
    'auth/missing-password': 'Hãy nhập mật khẩu.',
    'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.',
    'auth/wrong-password': 'Email hoặc mật khẩu không đúng.',
    'auth/user-not-found': 'Chưa có tài khoản với email này.',
    'auth/email-already-in-use': 'Email này đã có tài khoản. Hãy bấm Đăng nhập.',
    'auth/weak-password': 'Mật khẩu cần ít nhất 6 ký tự.',
    'auth/password-does-not-meet-requirements': 'Mật khẩu chưa đủ mạnh.',
    'auth/too-many-requests': 'Thử sai quá nhiều lần. Đợi vài phút rồi thử lại.',
    'auth/network-request-failed': 'Không có kết nối mạng.',
    'auth/operation-not-allowed': 'Firebase chưa bật đăng nhập bằng Email/Password.',
  };
  const say = (p) => p.catch((e) => { throw new Error(TEXT[e.code] || 'Không thực hiện được (' + (e.code || e.message) + ').'); });
  window.SYNC = {
    db,
    path: (uid) => `users/${uid}/data`,
    onUser: (f) => onAuthStateChanged(auth, f),
    signIn: (m, p) => say(signInWithEmailAndPassword(auth, m.trim(), p)),
    signUp: (m, p) => say(createUserWithEmailAndPassword(auth, m.trim(), p)),
    reset: (m) => say(sendPasswordResetEmail(auth, m.trim())),
    signOut: () => say(signOut(auth)),
  };
  if (window.RECAPTCHA_KEY && !window.NATIVE) window.AI = createAI(cfg, window.RECAPTCHA_KEY, auth);
}
