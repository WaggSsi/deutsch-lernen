// Gemini through Firebase AI Logic. Web version only: requests need an App Check token from reCAPTCHA.
// It runs in a Firebase app of its own, started at the first question, so that a blocked or slow
// reCAPTCHA can never hold up sign-in or the sync of the learning progress.
import { initializeApp } from 'firebase/app';
import { initializeAuth, inMemoryPersistence, connectAuthEmulator } from 'firebase/auth';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, ThinkingLevel } from 'firebase/ai';

const MODEL = 'gemini-3.5-flash-lite';
const err = (m) => Object.assign(new Error(m), { shown: true });
const limit = (p, ms, m) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(err(m)), ms); })]).finally(() => clearTimeout(t)); };

const BLOCKED = 'Google chưa xác minh được trang web này. Nếu bạn dùng Brave hoặc tiện ích chặn quảng cáo, hãy tắt chặn cho trang này, tải lại trang rồi thử lại.';
export function explain(e) {
  if (e.shown) return e.message;
  const s = e.customErrorData && e.customErrorData.status, m = String(e.message || e);
  if (navigator.onLine === false) return 'Đang không có mạng. Phần AI cần có mạng.';
  if (s === 429 || /quota|RESOURCE_EXHAUSTED/i.test(m)) return 'Đã hết lượt AI miễn phí lúc này. Đợi một phút rồi thử lại. Nếu vẫn báo lỗi này thì lượt của hôm nay đã hết.';
  if (/^appCheck\//.test(e.code) || /app ?check/i.test(m)) return BLOCKED;
  if (s === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại trong Cài đặt.';
  if (e.code === 'AI/api-not-enabled' || /api-not-enabled/.test(m)) return 'Firebase chưa bật AI Logic cho app này.';
  if (s >= 500) return 'Máy chủ AI đang bận. Hãy thử lại sau một lát.';
  return 'AI không trả lời được' + (s ? ' (lỗi ' + s + ')' : '') + '. Hãy thử lại.';
}

export function createAI(cfg, siteKey, mainAuth) {
  let ready;
  const start = () => {
    const app = initializeApp(cfg, 'ai');
    const auth = initializeAuth(app, { persistence: inMemoryPersistence });
    if (window.FIREBASE_EMULATOR) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    const check = initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: false });
    return { auth, check, ai: getAI(app, { backend: new GoogleAIBackend() }) };
  };
  // contents: [{ role: 'user' | 'model', text }]
  async function run({ system, contents, schema, onText }) {
    if (navigator.onLine === false) throw err('Đang không có mạng. Phần AI cần có mạng.');
    const user = mainAuth.currentUser;
    if (!user) throw err('Hãy đăng nhập trong Cài đặt để dùng AI.');
    try {
      ready = ready || start();
      const { auth, check, ai } = ready;
      if (!auth.currentUser || auth.currentUser.uid !== user.uid) await auth.updateCurrentUser(user);
      // the reCAPTCHA script gives no error when a browser shield blocks it, it just never answers
      await limit(getToken(check), 20000, BLOCKED);
      const model = getGenerativeModel(ai, {
        model: MODEL, systemInstruction: system,
        generationConfig: { maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }, ...(schema ? { responseMimeType: 'application/json', responseSchema: schema } : {}) },
      }, { timeout: 60000 });
      const req = { contents: contents.map((c) => ({ role: c.role, parts: [{ text: c.text }] })) };
      if (schema) return JSON.parse((await model.generateContent(req)).response.text());
      const { stream } = await model.generateContentStream(req);
      let out = '';
      for await (const part of stream) { out += part.text(); if (onText) onText(out); }
      if (!out.trim()) throw err('AI không trả lời câu này. Hãy thử hỏi cách khác.');
      return out;
    } catch (e) {
      if (!e.shown) console.warn('AI', e.code || '', e.message);
      throw err(explain(e));
    }
  }
  return { run };
}
