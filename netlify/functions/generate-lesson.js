// Netlify Serverless Function — Generate Lesson (hardened Phase 5)
const admin = require('firebase-admin');

const AI_DAILY_LIMIT = 30;
let adminInitialized = false;

function getAdmin() {
  if (!adminInitialized) {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT) return null;
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))
      });
    }
    adminInitialized = true;
  }
  return admin;
}

function makeHeaders(reqOrigin) {
  const allowed = (process.env.ALLOWED_ORIGIN || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin'
  };
  if (allowed.length > 0) {
    headers['Access-Control-Allow-Origin'] = (reqOrigin && allowed.includes(reqOrigin)) ? reqOrigin : allowed[0];
  }
  return headers;
}

async function verifyAndRateLimit(eventHeaders) {
  const authHeader = (eventHeaders.authorization || eventHeaders.Authorization) || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) return { status: 401, error: 'Vui lòng đăng nhập để tạo bài học bằng AI.' };

  const adminSdk = getAdmin();
  if (!adminSdk) {
    console.error('Missing FIREBASE_SERVICE_ACCOUNT env');
    return { status: 500, error: 'Hệ thống xác thực máy chủ chưa được cấu hình.' };
  }

  let uid;
  try {
    const decoded = await adminSdk.auth().verifyIdToken(idToken);
    uid = decoded.uid;
  } catch (err) {
    console.warn('verifyIdToken failed:', err.code || err.message);
    return { status: 401, error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' };
  }

  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const limitRef = adminSdk.firestore().collection('rate_limits').doc(`${uid}_${today}`);

  try {
    const allowed = await adminSdk.firestore().runTransaction(async (tx) => {
      const snap = await tx.get(limitRef);
      const count = snap.exists ? (snap.data().count || 0) : 0;
      if (count >= AI_DAILY_LIMIT) return false;
      tx.set(limitRef, { uid, date: today, count: count + 1, updatedAt: Date.now() }, { merge: true });
      return true;
    });
    if (!allowed) {
      return { status: 429, error: `Bạn đã dùng hết ${AI_DAILY_LIMIT} lượt AI hôm nay. Vui lòng thử lại vào ngày mai.` };
    }
  } catch (err) {
    console.error('Rate limit transaction error:', err);
    return { status: 500, error: 'Không thể kiểm tra giới hạn sử dụng. Vui lòng thử lại.' };
  }

  return { uid };
}

exports.handler = async (event) => {
  const reqOrigin = (event.headers && (event.headers.origin || event.headers.Origin)) || '';
  const headers = makeHeaders(reqOrigin);

  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'Phương thức không được hỗ trợ.' }) };

  const authCheck = await verifyAndRateLimit(event.headers || {});
  if (authCheck.error) return { statusCode: authCheck.status, headers, body: JSON.stringify({ error: authCheck.error }) };

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Dữ liệu gửi lên không hợp lệ.' }) };
  }

  const { material, mode = 'ielts', grade, level, skill = 'reading' } = body;
  if (!material || typeof material !== 'string') {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Thiếu nội dung tài liệu hoặc chủ đề.' }) };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('Missing GEMINI_API_KEY env');
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Dịch vụ AI tạm thời chưa sẵn sàng.' }) };
  }

  const levelDesc = mode === 'tieuhoc'
    ? `dành cho học sinh Tiểu học Việt Nam (${grade ? `Lớp ${grade}` : 'Lớp 1-5'}), kỹ năng ${String(skill).toUpperCase()}`
    : `dành cho học viên luyện thi IELTS (${level ? `Band ${level}` : 'B1-C1'}), kỹ năng ${String(skill).toUpperCase()}`;

  const prompt = `Bạn là chuyên gia giảng dạy tiếng Anh của nền tảng English Kha Master.
Dựa trên tài liệu/chủ đề sau, hãy biên soạn một bài học chuẩn theo yêu cầu: ${levelDesc}.

TÀI LIỆU / CHỦ ĐỀ:
"""
${material.slice(0, 6000)}
"""

Trả về DUY NHẤT một JSON object hợp lệ (không markdown backticks, không giải thích ngoài JSON):
{
  "title": "Tiêu đề bài học ngắn gọn súc tích",
  "originalContent": "Đoạn văn tiếng Anh hoàn chỉnh",
  "summary": "Tóm tắt nội dung bằng tiếng Việt (3-5 câu)",
  "vocab": [{ "word": "...", "pos": "n/v/adj/adv", "phonetics": "/.../", "meaning": "...", "example": "..." }],
  "quiz": [{ "question": "...", "options": ["A", "B", "C", "D"], "answer": 0, "explanation": "..." }]
}
(Yêu cầu: 5 mục vocab chất lượng và 4-5 câu quiz; answer từ 0 đến 3)`;

  try {
    const modelsToTry = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest', 'gemini-2.0-flash-lite'];
    let geminiData = null;

    for (const model of modelsToTry) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const geminiRes = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.5 }
          })
        });
        if (geminiRes.ok) {
          geminiData = await geminiRes.json();
          break;
        }
      } catch (err) {
        console.warn(`Gemini model ${model} failed:`, err.message);
      }
    }

    if (!geminiData) {
      return { statusCode: 502, headers, body: JSON.stringify({ error: 'Dịch vụ AI đang bận. Vui lòng thử lại sau.' }) };
    }

    const text = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return { statusCode: 502, headers, body: JSON.stringify({ error: 'Không nhận được nội dung bài học hợp lệ.' }) };

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      console.error('JSON parse error from Gemini:', e);
      return { statusCode: 502, headers, body: JSON.stringify({ error: 'Không thể xử lý dữ liệu bài học từ AI.' }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify(parsed) };
  } catch (err) {
    console.error('Generate lesson server error:', err);
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Có lỗi xảy ra khi tạo bài học.' }) };
  }
};
