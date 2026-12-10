// Netlify Serverless Function — Admin User Management (hardened Phase 5)
const admin = require('firebase-admin');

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

exports.handler = async (event) => {
  const reqOrigin = (event.headers && (event.headers.origin || event.headers.Origin)) || '';
  const headers = makeHeaders(reqOrigin);

  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'Phương thức không được hỗ trợ.' }) };

  const authHeader = (event.headers && (event.headers.authorization || event.headers.Authorization)) || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) return { statusCode: 401, headers, body: JSON.stringify({ error: 'Vui lòng đăng nhập lại.' }) };

  const adminSdk = getAdmin();
  if (!adminSdk) {
    console.error('Missing FIREBASE_SERVICE_ACCOUNT env');
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Hệ thống quản trị máy chủ chưa được cấu hình.' }) };
  }

  let decodedToken;
  try {
    decodedToken = await adminSdk.auth().verifyIdToken(idToken);
  } catch (err) {
    console.warn('Admin verifyIdToken failed:', err.code || err.message);
    return { statusCode: 401, headers, body: JSON.stringify({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' }) };
  }

  if (decodedToken.email !== 'khasnlh@gmail.com') {
    return { statusCode: 403, headers, body: JSON.stringify({ error: 'Không có quyền thực hiện thao tác này.' }) };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Dữ liệu gửi lên không hợp lệ.' }) };
  }

  const { action, targetUid, email, temporaryPassword, newStatus } = body;

  try {
    if (action === 'issue-temp-password') {
      if (!targetUid || !temporaryPassword) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: 'Thiếu thông tin tài khoản hoặc mật khẩu tạm.' }) };
      }
      await adminSdk.auth().updateUser(targetUid, { password: temporaryPassword });
      await adminSdk.firestore().collection('users').doc(targetUid).update({
        forcePasswordChange: true,
        tempPasswordIssuedAt: Date.now()
      });
      return { statusCode: 200, headers, body: JSON.stringify({ success: true, message: 'Mật khẩu tạm thời đã được thiết lập.', forcePasswordChange: true }) };
    }

    if (action === 'toggle-status') {
      if (!targetUid || !newStatus) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: 'Thiếu thông tin trạng thái tài khoản.' }) };
      }
      await adminSdk.auth().updateUser(targetUid, { disabled: newStatus === 'suspended' });
      await adminSdk.firestore().collection('users').doc(targetUid).update({ status: newStatus });
      return { statusCode: 200, headers, body: JSON.stringify({ success: true, status: newStatus, message: 'Đã cập nhật trạng thái tài khoản.' }) };
    }

    if (action === 'send-reset-link') {
      if (!email) return { statusCode: 400, headers, body: JSON.stringify({ error: 'Thiếu địa chỉ email.' }) };
      return { statusCode: 200, headers, body: JSON.stringify({ success: true, message: 'Yêu cầu gửi liên kết đặt lại mật khẩu đã được chấp thuận.' }) };
    }

    if (action === 'delete-user') {
      if (!targetUid) return { statusCode: 400, headers, body: JSON.stringify({ error: 'Thiếu mã tài khoản.' }) };
      if (email === 'khasnlh@gmail.com') {
        return { statusCode: 403, headers, body: JSON.stringify({ error: 'Không thể xóa tài khoản Quản trị viên gốc.' }) };
      }
      await adminSdk.auth().deleteUser(targetUid).catch(() => {});
      const userSnap = await adminSdk.firestore().collection('users').doc(targetUid).get();
      const batch = adminSdk.firestore().batch();
      if (userSnap.exists && userSnap.data() && userSnap.data().username) {
        batch.delete(adminSdk.firestore().doc('usernames/' + userSnap.data().username));
      }
      batch.delete(adminSdk.firestore().collection('users').doc(targetUid));
      batch.delete(adminSdk.firestore().collection('public_profiles').doc(targetUid));
      await batch.commit();
      return { statusCode: 200, headers, body: JSON.stringify({ success: true, message: 'Đã xóa tài khoản khỏi hệ thống.' }) };
    }

    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Thao tác quản trị không hợp lệ.' }) };
  } catch (err) {
    console.error('Admin manage-user error:', err);
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Không thể thực hiện thao tác quản trị lúc này.' }) };
  }
};
