// Vercel Serverless Function — Admin User Management (hardened Phase 5)
import admin from 'firebase-admin';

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

function resolveCorsOrigin(reqOrigin) {
  const allowed = (process.env.ALLOWED_ORIGIN || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  if (allowed.length === 0) return '';
  if (reqOrigin && allowed.includes(reqOrigin)) return reqOrigin;
  return allowed[0];
}

export default async function handler(req, res) {
  const corsOrigin = resolveCorsOrigin(req.headers.origin);
  if (corsOrigin) {
    res.setHeader('Access-Control-Allow-Origin', corsOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Phương thức không được hỗ trợ.' });

  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) return res.status(401).json({ error: 'Vui lòng đăng nhập lại.' });

  const adminSdk = getAdmin();
  if (!adminSdk) {
    console.error('Missing FIREBASE_SERVICE_ACCOUNT env');
    return res.status(500).json({ error: 'Hệ thống quản trị máy chủ chưa được cấu hình.' });
  }

  let decodedToken;
  try {
    decodedToken = await adminSdk.auth().verifyIdToken(idToken);
  } catch (err) {
    console.warn('Admin verifyIdToken failed:', err.code || err.message);
    return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
  }

  if (decodedToken.email !== 'khasnlh@gmail.com') {
    return res.status(403).json({ error: 'Không có quyền thực hiện thao tác này.' });
  }

  const { action, targetUid, email, temporaryPassword, newStatus } = req.body || {};

  try {
    if (action === 'issue-temp-password') {
      if (!targetUid || !temporaryPassword) {
        return res.status(400).json({ error: 'Thiếu thông tin tài khoản hoặc mật khẩu tạm.' });
      }
      await adminSdk.auth().updateUser(targetUid, { password: temporaryPassword });
      await adminSdk.firestore().collection('users').doc(targetUid).update({
        forcePasswordChange: true,
        tempPasswordIssuedAt: Date.now()
      });
      return res.status(200).json({ success: true, message: 'Mật khẩu tạm thời đã được thiết lập.', forcePasswordChange: true });
    }

    if (action === 'toggle-status') {
      if (!targetUid || !newStatus) {
        return res.status(400).json({ error: 'Thiếu thông tin trạng thái tài khoản.' });
      }
      await adminSdk.auth().updateUser(targetUid, { disabled: newStatus === 'suspended' });
      await adminSdk.firestore().collection('users').doc(targetUid).update({ status: newStatus });
      return res.status(200).json({ success: true, status: newStatus, message: 'Đã cập nhật trạng thái tài khoản.' });
    }

    if (action === 'send-reset-link') {
      if (!email) return res.status(400).json({ error: 'Thiếu địa chỉ email.' });
      return res.status(200).json({ success: true, message: 'Yêu cầu gửi liên kết đặt lại mật khẩu đã được chấp thuận.' });
    }

    if (action === 'delete-user') {
      if (!targetUid) return res.status(400).json({ error: 'Thiếu mã tài khoản.' });
      if (email === 'khasnlh@gmail.com') {
        return res.status(403).json({ error: 'Không thể xóa tài khoản Quản trị viên gốc.' });
      }
      await adminSdk.auth().deleteUser(targetUid).catch(() => {});
      const userSnap = await adminSdk.firestore().collection('users').doc(targetUid).get();
      const batch = adminSdk.firestore().batch();
      if (userSnap.exists && userSnap.data()?.username) {
        batch.delete(adminSdk.firestore().doc('usernames/' + userSnap.data().username));
      }
      batch.delete(adminSdk.firestore().collection('users').doc(targetUid));
      batch.delete(adminSdk.firestore().collection('public_profiles').doc(targetUid));
      await batch.commit();
      return res.status(200).json({ success: true, message: 'Đã xóa tài khoản khỏi hệ thống.' });
    }

    return res.status(400).json({ error: 'Thao tác quản trị không hợp lệ.' });
  } catch (err) {
    console.error('Admin manage-user error:', err);
    return res.status(500).json({ error: 'Không thể thực hiện thao tác quản trị lúc này.' });
  }
}
