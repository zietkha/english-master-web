// Netlify serverless function — Dedicated AI Chat Tutor endpoint
// Separate from generate-lesson to avoid mixing limits/prompts (Roadmap 10.10A)
// FIX BUG-004: Rate limiting — max 30 lần/ngày/user, xác thực bằng Firebase ID token

const AI_DAILY_LIMIT = 30;

async function verifyTokenAndCheckRateLimit(headers) {
  const authHeader = (headers.authorization || headers.Authorization) || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!idToken) return { error: 'Không có token xác thực.', status: 401 };

  if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    return { uid: 'anonymous', skipRateLimit: true };
  }

  let admin, decodedToken;
  try {
    admin = require('firebase-admin');
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))
      });
    }
    decodedToken = await admin.auth().verifyIdToken(idToken);
  } catch (e) {
    return { error: 'Token không hợp lệ: ' + e.message, status: 401 };
  }

  const uid = decodedToken.uid;
  const today = new Date().toISOString().slice(0, 10);

  try {
    const userRef = admin.firestore().collection('users').doc(uid);
    const doc = await userRef.get();
    const data = doc.exists ? doc.data() : {};

    const lastCallDate = data.aiLastCallDate || '';
    const callsToday = lastCallDate === today ? (data.aiCallsToday || 0) : 0;

    if (callsToday >= AI_DAILY_LIMIT) {
      return { error: `Bạn đã dùng hết ${AI_DAILY_LIMIT} lượt AI hôm nay. Vui lòng thử lại vào ngày mai.`, status: 429 };
    }

    await userRef.set({
      aiCallsToday: callsToday + 1,
      aiLastCallDate: today
    }, { merge: true });
  } catch (e) {
    console.warn('Rate limit check error:', e.message);
  }

  return { uid };
}

exports.handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  // BUG-004 FIX: Rate limiting
  const rateLimitResult = await verifyTokenAndCheckRateLimit(event.headers || {});
  if (rateLimitResult.error && !rateLimitResult.skipRateLimit) {
    return {
      statusCode: rateLimitResult.status || 400,
      headers,
      body: JSON.stringify({ error: rateLimitResult.error })
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: 'Invalid JSON body' })
    };
  }

  const { message, history = [], context = {} } = body;
  if (!message || typeof message !== 'string') {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: 'Thiếu tin nhắn người dùng (message).' })
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Server chưa cấu hình GEMINI_API_KEY.' })
    };
  }

  const mode = context.mode || 'ielts';
  const level = context.level || (mode === 'tieuhoc' ? 'Tiểu học' : 'IELTS');
  const persona = mode === 'tieuhoc'
    ? 'Bạn là trợ lý gia sư tiếng Anh thân thiện, kiên nhẫn dành cho học sinh Tiểu học Việt Nam. Hãy giải thích ngắn gọn, dùng từ ngữ dễ hiểu, có ví dụ gần gũi, khích lệ các em học tập.'
    : 'Bạn là trợ lý luyện thi IELTS thông minh mang tên English Kha Master AI. Hãy giải thích súc tích, chỉ ra lỗi ngữ pháp/từ vựng (nếu có), gợi ý collocation, idiom hoặc cách diễn đạt band cao (6.5 - 8.0).';

  const systemInstruction = `${persona} Luôn trả lời bằng tiếng Việt kết hợp tiếng Anh chuẩn xác, trình bày có gạch đầu dòng rõ ràng, không dài dòng. Ngữ cảnh học tập hiện tại: [Chế độ: ${mode}, Cấp độ/Lớp: ${level}].`;

  const contents = [
    { role: 'user', parts: [{ text: `[HƯỚNG DẪN HỆ THỐNG]: ${systemInstruction}` }] },
    { role: 'model', parts: [{ text: 'Dạ, tôi đã hiểu. Tôi sẵn sàng hỗ trợ bạn học và ôn luyện tiếng Anh!' }] }
  ];

  if (Array.isArray(history)) {
    const recent = history.slice(-6);
    for (const h of recent) {
      if (h.sender === 'user' || h.role === 'user') {
        contents.push({ role: 'user', parts: [{ text: String(h.text || h.content || '') }] });
      } else if (h.sender === 'ai' || h.role === 'model') {
        contents.push({ role: 'model', parts: [{ text: String(h.text || h.content || '') }] });
      }
    }
  }

  contents.push({ role: 'user', parts: [{ text: message }] });

  try {
    const modelsToTry = [
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash',
      'gemini-flash-lite-latest',
      'gemini-3.8-flash',
      'gemini-3.7-flash',
      'gemini-flash-latest'
    ];
    let geminiData = null;
    let lastError = '';

    for (const model of modelsToTry) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const geminiRes = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            contents,
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 800
            }
          })
        });

        if (geminiRes.ok) {
          geminiData = await geminiRes.json();
          break;
        } else {
          lastError = await geminiRes.text();
        }
      } catch (err) {
        lastError = err.message;
      }
    }

    if (!geminiData) {
      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({ error: 'Gemini API lỗi: ' + lastError.slice(0, 300) })
      };
    }

    const reply = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || 'Xin lỗi, tôi chưa thể trả lời câu hỏi này ngay lúc này.';

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ reply })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Lỗi server AI Chat: ' + err.message })
    };
  }
};
