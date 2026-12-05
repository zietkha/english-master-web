
function formatTimeAgo(ts) {
  if (!ts) return 'Chưa ghi nhận';
  const time = typeof ts === 'number' ? ts : new Date(ts).getTime();
  if (isNaN(time)) return String(ts);
  const diffSec = Math.floor((Date.now() - time) / 1000);
  if (diffSec < 60) return '🟢 Vừa xong';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;
  const d = new Date(time);
  return `${d.toLocaleDateString('vi-VN')}, ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
}

/**
 * ==============================================================================
 * 🌟 ENGLISH KHA MASTER — BỘ ĐIỀU HÀNH BẢNG QUẢN TRỊ ADMIN (ADMIN.JS)
 * ==============================================================================
 * Tác giả: Nguyễn Viết Kha (English Kha Master)
 * File này quản lý toàn bộ hệ thống Admin:
 *   [1] CẤU HÌNH ADMIN DỄ DÀNG (Thêm/bớt Email quản trị viên tại đây)
 *   [2] PHÂN QUYỀN TRUY CẬP (Bảo mật, chặn người lạ vào trang quản trị)
 *   [3] CẤU HÌNH GEMINI AI HỆ THỐNG (Lưu API Key 1 lần cho mọi học viên)
 *   [4] CHẾ ĐỘ BẢO TRÌ WEBSITE (Bật/tắt bảo trì theo thời gian thực)
 *   [5] THÔNG TIN & ẢNH ĐẠI DIỆN FOUNDER (Đổi ảnh và chữ ở trang chủ)
 *   [6] QUẢN LÝ HỌC VIÊN (Xem lịch sử đăng ký, đăng nhập, cấp lại mật khẩu)
 *   [7] HÒM THƯ PHẢN HỒI & NHẮN TIN 1-1 (Nhắn tin trực tiếp với học viên)
 *   [8] CÔNG CỤ TẠO BÀI HỌC MỚI (Thêm bài học vào hệ thống)
 * ==============================================================================
 */

/* ==============================================================================
   👉 KHU VỰC 1: CẤU HÌNH DỄ DÀNG CHO CHỦ WEB (BẠN CHỈNH TẠI ĐÂY)
   ============================================================================== */
const ADMIN_CONFIG = {
  // 1. Danh sách Email có toàn quyền vào Bảng Quản Trị (Admin):
  //    👉 Bạn muốn thêm người quản trị khác, chỉ cần thêm dấu phẩy và ghi email vào danh sách dưới:
  ADMIN_EMAILS: [
    'khasnlh@gmail.com'
    // 'admin_phu@gmail.com', // <- Thêm email admin mới vào đây nếu muốn
  ],

  // 2. Tên hiển thị mặc định của Quản Trị Viên:
  DEFAULT_ADMIN_NAME: 'Nguyễn Viết Kha (Chủ Web)',

  // 3. Tên bảng dữ liệu trên Cloud Firebase Firestore:
  COLLECTIONS: {
    SYSTEM: 'system',           // Bảng chứa cấu hình chung (doc: 'config')
    USERS: 'users',             // Bảng danh sách học viên
    FEEDBACK: 'feedback',       // Bảng thư phản hồi & nhắn tin 1-1
    LOGIN_LOGS: 'login_logs',   // Bảng ghi nhật ký đăng nhập thời gian thực
    LESSONS: 'lessons'          // Bảng kho bài học
  }
};

/**
 * Hàm kiểm tra xem 1 email có thuộc danh sách Admin hay không
 * @param {string} email - Email cần kiểm tra
 * @returns {boolean} - true nếu là Admin, false nếu là người dùng thường
 */
function isAdminEmail(email) {
  if (!email || typeof email !== 'string') return false;
  return ADMIN_CONFIG.ADMIN_EMAILS.map(e => e.toLowerCase()).includes(email.trim().toLowerCase());
}

/* ==============================================================================
   👉 KHU VỰC 2: KHỞI TẠO BIẾN TRẠNG THÁI & KẾT NỐI DATABASE (FIREBASE)
   ============================================================================== */
const adminState = {
  authenticatedUser: null,
  maintenanceMode: localStorage.getItem('english_master_maintenance_mode') === 'true', // cache tạm — Firestore là nguồn thật (BUG-003)
  aiUsageCount: parseInt(localStorage.getItem('english_master_ai_calls') || '0', 10),
  users: [],
  feedback: []
};

// Cấu hình kết nối Firebase Cloud
const firebaseConfig = {
  apiKey: "AIzaSyBOJe78VT2g6K4gGwduK8Jh8ON7eWuyWzI",
  authDomain: "english-kha-master.firebaseapp.com",
  databaseURL: "https://english-kha-master-default-rtdb.firebaseio.com",
  projectId: "english-kha-master",
  storageBucket: "english-kha-master.firebasestorage.app",
  messagingSenderId: "1084095345720",
  appId: "1:1084095345720:web:f53ff47c5a41a52f0362cd",
  measurementId: "G-P3MVK7EQ0P"
};

let auth = null, db = null;
try {
  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }
  auth = firebase.auth();
  db = firebase.firestore();
} catch(e) {
  console.warn('Firebase init error in admin portal:', e);
}

// Khi trang Admin tải xong -> Kiểm tra quyền Admin ngay lập tức
document.addEventListener('DOMContentLoaded', () => {
  initAdminTheme();
  verifyAdminAccess();
});

/* ==============================================================================
   👉 KHU VỰC 3: PHÂN QUYỀN TRUY CẬP (ROLE-BASED ACCESS CONTROL)
   Chỉ cho phép tài khoản Admin trong ADMIN_CONFIG hoặc role === 'admin' vào xem
   ============================================================================== */
function verifyAdminAccess() {
  // Luôn khóa mặc định, CHỈ mở khóa khi Firebase Auth xác thực đúng email chủ sở hữu
  denyAccess();

  if (!auth) {
    return;
  }

  auth.onAuthStateChanged(async (user) => {
    if (!user || !isAdminEmail(user.email)) {
      adminState.authenticatedUser = null;
      denyAccess();
      return;
    }

    adminState.authenticatedUser = {
      uid: user.uid,
      email: user.email,
      name: user.displayName || ADMIN_CONFIG.DEFAULT_ADMIN_NAME,
      role: 'admin'
    };
    localStorage.setItem('english_master_current_user', JSON.stringify(adminState.authenticatedUser));
    grantAccess();
  });
}

// Mở khóa giao diện Admin
function grantAccess() {
  const deniedEl = document.getElementById('adminAccessDenied');
  const mainEl = document.getElementById('adminMainContent');
  if (deniedEl) deniedEl.style.display = 'none';
  if (mainEl) mainEl.style.display = 'block';
  initAdminDashboard();
}

// Chặn truy cập nếu không phải Admin
function denyAccess() {
  const deniedEl = document.getElementById('adminAccessDenied');
  const mainEl = document.getElementById('adminMainContent');
  if (deniedEl) deniedEl.style.display = 'block';
  if (mainEl) mainEl.style.display = 'none';
}

// Xử lý Form đăng nhập Email & Mật khẩu dành cho Admin
window.handleAdminEmailPasswordLogin = async function(e) {
  if (e) e.preventDefault();
  const emailInput = document.getElementById('adminLoginEmail');
  const passInput = document.getElementById('adminLoginPass');
  const errEl = document.getElementById('adminLoginErr');
  const btn = document.getElementById('adminEmailLoginBtn');

  const email = emailInput ? emailInput.value.trim() : '';
  const pass = passInput ? passInput.value : '';

  if (!email || !pass) {
    if (errEl) errEl.textContent = 'Vui lòng nhập đầy đủ Email và Mật khẩu.';
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span style="display:inline-flex; align-items:center; gap:8px;"><i class="fa-solid fa-spinner fa-spin"></i> Đang xác thực...</span>';
  }
  if (errEl) errEl.textContent = '';

  if (auth) {
    if (!isAdminEmail(email)) {
      if (errEl) errEl.textContent = 'Email này không có quyền Quản trị viên.';
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Đăng nhập Quản trị viên';
      }
      return;
    }

    try {
      const cred = await auth.signInWithEmailAndPassword(email, pass);
      if (cred && cred.user && isAdminEmail(cred.user.email)) {
        verifyAdminAccess();
        return;
      }
    } catch(err) {
      console.warn('Admin email sign-in check:', err.code);
      if (errEl) {
        if (err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
          errEl.textContent = 'Sai email hoặc mật khẩu quản trị.';
        } else {
          errEl.textContent = 'Lỗi đăng nhập: ' + (err.message || err.code);
        }
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Đăng nhập Quản trị viên';
      }
    }
  } else {
    if (errEl) errEl.textContent = 'Dịch vụ Firebase Auth chưa sẵn sàng.';
  }
};

window.handleAdminDirectGoogleLogin = async function() {
  if (window.location.protocol === 'file:') {
    // BUG-007 FIX: Không hardcode cổng 3000
    alert('Google OAuth không thể chạy trên giao thức file:// cục bộ.\nVui lòng chạy qua địa chỉ http:// hoặc https:// (ví dụ: dùng live-server, vite, hoặc serve).');
    return;
  }

  const btn = document.getElementById('adminDirectGoogleBtn');
  if (btn) {
    btn.innerHTML = '<span style="display:inline-flex; align-items:center; gap:8px;"><i class="fa-solid fa-spinner fa-spin"></i> Đang mở Google...</span>';
    btn.style.opacity = '0.75';
    btn.style.pointerEvents = 'none';
  }

  if (!auth) {
    alert('Firebase Auth chưa sẵn sàng. Vui lòng tải lại trang!');
    if (btn) { btn.innerHTML = '<span>Đăng nhập với Google Admin</span>'; btn.style.opacity = '1'; btn.style.pointerEvents = 'auto'; }
    return;
  }

  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.addScope('email');
    provider.addScope('profile');
    provider.setCustomParameters({ prompt: 'select_account' });

    let result;
    try {
      result = await auth.signInWithPopup(provider);
    } catch(err) {
      if (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request') {
        alert('Trình duyệt chặn popup, đang chuyển hướng sang trang Google...');
        await auth.signInWithRedirect(provider);
        return;
      }
      throw err;
    }

    if (result && result.user) {
      if (!isAdminEmail(result.user.email)) {
        await auth.signOut();
        denyAccess();
        alert('Tài khoản Google này không có quyền Quản trị viên.');
        return;
      }
      verifyAdminAccess();
    }
  } catch(e) {
    console.error('Admin Google sign-in error:', e);
    if (btn) {
      btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.8 32.6 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 8 3l6-6C34.6 5.1 29.6 3 24 3c-7.4 0-13.8 4.1-17.1 10.1z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.9 18.9 13 24 13c3.1 0 5.8 1.1 8 3l6-6C34.6 5.1 29.6 3 24 3c-7.4 0-13.8 4.1-17.1 10.1z"/><path fill="#4CAF50" d="M24 45c5.5 0 10.4-1.9 14.2-5.1l-6.6-5.6C29.5 35.9 26.9 37 24 37c-5.3 0-9.7-3.4-11.3-8.1l-6.6 5.1C9.9 40.5 16.4 45 24 45z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-1 2.9-2.9 5.3-5.4 6.9l6.6 5.6C39.9 38.1 43 32.6 43 24c0-1.4-.1-2.7-.4-3.5z"/></svg> <span>Đăng nhập với Google Admin</span>';
      btn.style.opacity = '1';
      btn.style.pointerEvents = 'auto';
    }

    if (e.code === 'auth/unauthorized-domain') {
      alert('Tên miền "' + window.location.hostname + '" chưa được ủy quyền trên Firebase.\n\n👉 Bạn hãy sử dụng form "Đăng nhập bằng Email & Mật khẩu" ngay bên trên để vào trang Admin ngay lập tức!');
      const passInput = document.getElementById('adminLoginPass');
      if (passInput) passInput.focus();
    } else {
      alert('Lỗi đăng nhập Google: ' + (e.message || e.code));
    }
  }
};

/* ==============================================================================
   👉 KHU VỰC 4: KHỞI TẠO BẢNG ĐIỀU KHIỂN & TẢI DỮ LIỆU HỆ THỐNG
   ============================================================================== */
function initAdminDashboard() {
  const toggle = document.getElementById('maintenanceToggle');
  if (toggle) toggle.checked = adminState.maintenanceMode;
  updateMaintenanceTitleText();

  // Tải đồng bộ tất cả các module
  loadMetricsAndUsers();          // Tải danh sách học viên & lịch sử
  initAdminFeedbackRealtimeSync(); // Tải hòm thư phản hồi & chat 1-1
  initAdminLessonTool();           // Tải công cụ tạo bài học
  loadFounderConfig();             // Tải thông tin & ảnh người sáng lập
  loadHeroBgConfig();              // Tải cấu hình nền 4 slide Hero Banner
  loadSystemGeminiKey();           // Tải cấu hình Gemini AI hệ thống
}

/* ==============================================================================
   👉 KHU VỰC 5: CẤU HÌNH GEMINI AI TOÀN HỆ THỐNG (DÙNG CHUNG CHO MỌI HỌC VIÊN)
   Admin chỉ cần dán API Key vào đây 1 lần, toàn bộ học viên sẽ dùng được trợ lý AI
   ============================================================================== */
// Tải Key Gemini AI từ Cloud Firestore hoặc bộ nhớ máy
async function loadSystemGeminiKey() {
  const input = document.getElementById('adminSystemGeminiKeyInput');
  const badge = document.getElementById('adminAiKeyStatusBadge');
  if (!input) return;

  let key = localStorage.getItem('english_master_system_gemini_key') || '';
  if (db) {
    try {
      const doc = await db.collection(ADMIN_CONFIG.COLLECTIONS.SYSTEM).doc('config').get();
      if (doc.exists && doc.data().geminiApiKey) {
        key = doc.data().geminiApiKey;
        localStorage.setItem('english_master_system_gemini_key', key);
      }
    } catch(e) {
      console.warn('Load system gemini key error:', e);
    }
  }

  if (key) {
    input.value = key;
    if (badge) {
      badge.className = 'mode-badge ielts';
      badge.style.background = '#dcfce7';
      badge.style.color = '#15803d';
      badge.innerHTML = '<i class="fa-solid fa-circle-check"></i> Đã kích hoạt Key dùng chung';
    }
  } else {
    if (badge) {
      badge.className = 'mode-badge tieuhoc';
      badge.style.background = '#fef3c7';
      badge.style.color = '#b45309';
      badge.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Chưa cấu hình Key';
    }
  }
}

// Lưu Key Gemini AI lên Cloud Firestore và đồng bộ cho tất cả tab / học viên
async function saveSystemGeminiKey() {
  const input = document.getElementById('adminSystemGeminiKeyInput');
  const badge = document.getElementById('adminAiKeyStatusBadge');
  const key = input ? input.value.trim() : '';

  if (!key) {
    showToast('⚠️ Vui lòng nhập mã Gemini API Key (bắt đầu bằng AIzaSy...)', 'warning');
    return;
  }

  localStorage.setItem('english_master_system_gemini_key', key);

  let cloudSaved = false;
  if (db) {
    try {
      await Promise.all([
        db.collection(ADMIN_CONFIG.COLLECTIONS.SYSTEM).doc('config').set({ geminiApiKey: key }, { merge: true }),
        db.collection('settings').doc('ai_config').set({ geminiApiKey: key, updatedAt: Date.now() }, { merge: true })
      ]);
      cloudSaved = true;
    } catch(e) {
      console.error('Error saving system Gemini key:', e);
      showToast('⚠️ Lỗi lưu Firestore: ' + (e.message || e), 'danger');
    }
  }

  try {
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel('english_master_realtime_sync');
      channel.postMessage({ type: 'SYSTEM_GEMINI_KEY_UPDATED', key: key });
    }
  } catch(e) {}

  if (badge) {
    badge.className = 'mode-badge ielts';
    badge.style.background = '#dcfce7';
    badge.style.color = '#15803d';
    badge.innerHTML = '<i class="fa-solid fa-circle-check"></i> Đã kích hoạt toàn hệ thống';
  }

  showToast('🎉 Đã cấu hình Gemini API Key cho toàn bộ học viên thành công!');
}

// Ẩn / hiện mã API Key dạng mật khẩu
function toggleAdminAiKeyVisibility() {
  const input = document.getElementById('adminSystemGeminiKeyInput');
  const icon = document.getElementById('adminAiKeyEyeIcon');
  if (!input) return;
  if (input.type === 'password') {
    input.type = 'text';
    if (icon) icon.className = 'fa-solid fa-eye-slash';
  } else {
    input.type = 'password';
    if (icon) icon.className = 'fa-solid fa-eye';
  }
}

/* ==============================================================================
   👉 KHU VỰC 6: CHẾ ĐỘ BẢO TRÌ WEBSITE (THEO THỜI GIAN THỰC)
   Bật công tắc -> Toàn bộ học viên truy cập web sẽ thấy bảng thông báo nâng cấp
   ============================================================================== */
async function toggleMaintenanceMode() {
  const toggle = document.getElementById('maintenanceToggle');
  adminState.maintenanceMode = toggle.checked;
  // Lưu localStorage làm cache tạm
  localStorage.setItem('english_master_maintenance_mode', adminState.maintenanceMode ? 'true' : 'false');

  // Ghi trạng thái lên Firestore để đồng bộ thật sự cho mọi người dùng
  if (db) {
    try {
      await db.collection(ADMIN_CONFIG.COLLECTIONS.SYSTEM).doc('config').set(
        { maintenanceMode: adminState.maintenanceMode },
        { merge: true }
      );
    } catch (fsErr) {
      console.warn('Firestore maintenance write warning:', fsErr);
    }
  }

  // BroadcastChannel để đồng bộ nhanh giữa các tab cùng máy
  try {
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel('english_master_realtime_sync');
      channel.postMessage({ type: 'MAINTENANCE_CHANGE', mode: adminState.maintenanceMode });
    }
  } catch (e) {}

  updateMaintenanceTitleText();

  if (adminState.maintenanceMode) {
    showToast('🔧 Đã BẬT Chế độ Bảo trì! Trang học viên đang hiển thị thông báo nâng cấp.', 'danger');
  } else {
    showToast('🚀 Đã TẮT Bảo trì! Trang web đã mở lại bình thường.');
  }
}

function updateMaintenanceTitleText() {
  const title = document.getElementById('maintenanceStatusTitle');
  if (title) {
    if (adminState.maintenanceMode) {
      title.textContent = '🔒 Web đang BẢO TRÌ (Học viên tạm thời không truy cập được)';
      title.style.color = 'var(--danger)';
    } else {
      title.textContent = '🟢 Web đang HOẠT ĐỘNG bình thường (Công khai)';
      title.style.color = 'var(--success)';
    }
  }
}

/* ==============================================================================
   👉 KHU VỰC 7: QUẢN LÝ HỌC VIÊN, LỊCH SỬ ĐĂNG NHẬP & CẤP MẬT KHẨU
   Hiển thị danh sách học viên, tìm kiếm, lọc trạng thái, cấp mật khẩu tạm
   ============================================================================== */
adminState.allUsers = [];
adminState.userSearchQuery = '';
adminState.userStatusFilter = 'all';

let usersUnsubscribe = null;
let realtimeSyncChannel = null;

// Tải và lưu danh sách người dùng lưu trữ cục bộ
function getLocalRegisteredUsers() {
  try {
    const raw = localStorage.getItem('english_master_registered_users_list');
    return raw ? JSON.parse(raw) : [];
  } catch(e) {
    return [];
  }
}

function saveLocalRegisteredUsers(users) {
  try {
    localStorage.setItem('english_master_registered_users_list', JSON.stringify(users));
  } catch(e) {}
}

// Khởi tạo kênh Real-time Broadcast giữa các tab (Login <-> Admin)
function setupRealtimeUserSyncListener() {
  if (realtimeSyncChannel) return;
  if ('BroadcastChannel' in window) {
    try {
      realtimeSyncChannel = new BroadcastChannel('english_master_realtime_sync');
      realtimeSyncChannel.onmessage = (event) => {
        const data = event.data;
        if (!data) return;
        if (data.type === 'USER_SYNC_EVENT' && data.user) {
          const u = data.user;
          const idx = adminState.allUsers.findIndex(item => (item.email && item.email.toLowerCase() === u.email.toLowerCase()) || item.uid === u.uid);
          if (idx >= 0) {
            adminState.allUsers[idx] = { ...adminState.allUsers[idx], ...u };
          } else {
            adminState.allUsers.unshift(u);
          }
          renderAdminUserTable();

          if (data.log) {
            prependLiveLogEntry(data.log);
          }

          showToast(`⚡ Học viên "${u.name || u.email}" vừa ${data.isSignup ? 'đăng ký tài khoản' : 'đăng nhập'}!`, 'info');
        }
      };
    } catch(e) {
      console.warn('BroadcastChannel init error:', e);
    }
  }
}

async function loadMetricsAndUsers() {
  setupRealtimeUserSyncListener();

  // 1. Tải ngay lập tức từ Local Storage để Admin thấy dữ liệu ngay không bị trễ
  const localUsers = getLocalRegisteredUsers();
  const rootAdmin = {
    id: (adminState.authenticatedUser && adminState.authenticatedUser.uid) || 'u_admin',
    uid: (adminState.authenticatedUser && adminState.authenticatedUser.uid) || 'u_admin',
    name: (adminState.authenticatedUser && adminState.authenticatedUser.name) || ADMIN_CONFIG.DEFAULT_ADMIN_NAME,
    email: (adminState.authenticatedUser && adminState.authenticatedUser.email) || 'khasnlh@gmail.com',
    role: 'admin',
    status: 'active',
    xp: 1200,
    streak: 12,
    loginCount: 1,
    authProvider: 'Email & Mật khẩu (Admin)',
    passwordSecurity: 'Google-Encrypted-Scrypt',
    forcePasswordChange: false,
    registeredAtExact: '2024 · TP. Hồ Chí Minh',
    createdAtAgo: 'Chủ hệ thống',
    lastLoginAtExact: new Date().toLocaleString('vi-VN'),
    lastLoginAtAgo: '🟢 Đang online'
  };

  const initialList = [...localUsers];
  if (!initialList.some(u => u.email === rootAdmin.email)) {
    initialList.unshift(rootAdmin);
  }
  adminState.allUsers = initialList;
  try {
    renderAdminUserTable();
  } catch (err) {
    console.error('renderAdminUserTable initial error:', err);
  }

  initAdminLiveLoginLogs();

  // 2. Đồng bộ Firestore nếu có kết nối
  if (db) {
    try {
      if (usersUnsubscribe) usersUnsubscribe();
      usersUnsubscribe = db.collection(ADMIN_CONFIG.COLLECTIONS.USERS).onSnapshot(async snap => {
        const firestoreMap = new Map();
        snap.forEach(doc => {
          const d = doc.data();
          const createdTime = d.createdAt || 0;
          const lastLoginTime = d.lastLoginAt || 0;
          firestoreMap.set(doc.id, {
            id: doc.id,
            uid: doc.id,
            username: d.username || '',
            email: d.email || 'N/A',
            name: d.name || 'Học viên',
            role: d.role || 'learner',
            status: d.status || 'active',
            xp: d.xp || 0,
            streak: d.streak || 1,
            loginCount: d.loginCount || 1,
            authProvider: d.authProvider === 'google' ? 'Google OAuth' : 'Email & Mật khẩu',
            passwordSecurity: d.passwordSecurity || 'Google-Encrypted-Scrypt',
            forcePasswordChange: d.forcePasswordChange || false,
            registeredAtExact: d.registeredAtFormatted || (createdTime ? new Date(createdTime).toLocaleString('vi-VN') : 'Chưa ghi nhận'),
            createdAtAgo: createdTime ? formatTimeAgo(createdTime) : 'Mới tạo',
            lastLoginAtExact: lastLoginTime ? new Date(lastLoginTime).toLocaleString('vi-VN') : 'Chưa ghi nhận',
            lastLoginAtAgo: lastLoginTime ? formatTimeAgo(lastLoginTime) : 'Chưa ghi nhận'
          });
        });

        // Hợp nhất Firestore và Local Storage
        const currentLocals = getLocalRegisteredUsers();
        const mergedList = [];
        const seenEmails = new Set();

        for (const [uid, u] of firestoreMap.entries()) {
          mergedList.push(u);
          if (u.email && u.email !== 'N/A') seenEmails.add(u.email.toLowerCase());
        }

        for (const loc of currentLocals) {
          if (loc.email && !seenEmails.has(loc.email.toLowerCase())) {
            mergedList.push(loc);
            seenEmails.add(loc.email.toLowerCase());
          }
        }

        // Hydrate any legacy accounts found in login_logs or feedback if missing from users collection
        try {
          const [logSnap, fbSnap] = await Promise.all([
            db.collection('login_logs').orderBy('timestamp', 'desc').limit(100).get().catch(() => null),
            db.collection('feedback').limit(100).get().catch(() => null)
          ]);
          const hydrateLegacy = (uid, name, email, ts, providerLabel) => {
            if (!email || email === 'N/A' || !email.includes('@')) return;
            const lower = email.toLowerCase();
            if (seenEmails.has(lower)) return;
            seenEmails.add(lower);
            mergedList.push({
              id: uid || ('legacy_' + lower),
              uid: uid || ('legacy_' + lower),
              email,
              name: name || email.split('@')[0],
              role: isAdminEmail(email) ? 'admin' : 'learner',
              status: 'active',
              xp: 0,
              streak: 1,
              loginCount: 1,
              authProvider: providerLabel || 'Tài khoản cũ',
              passwordSecurity: 'Google-Encrypted-Scrypt',
              forcePasswordChange: false,
              registeredAtExact: ts ? new Date(ts).toLocaleString('vi-VN') : 'Lịch sử cũ',
              createdAtAgo: ts ? formatTimeAgo(ts) : 'Từ lịch sử cũ',
              lastLoginAtExact: ts ? new Date(ts).toLocaleString('vi-VN') : 'Lịch sử cũ',
              lastLoginAtAgo: ts ? formatTimeAgo(ts) : 'Từ lịch sử cũ'
            });
          };
          if (logSnap && !logSnap.empty) {
            logSnap.forEach(d => {
              const ld = d.data();
              hydrateLegacy(ld.uid, ld.name, ld.email, ld.timestamp, (ld.type && ld.type.includes('google')) ? 'Google OAuth (Cũ)' : 'Email (Cũ)');
            });
          }
          if (fbSnap && !fbSnap.empty) {
            fbSnap.forEach(d => {
              const fd = d.data();
              hydrateLegacy(fd.userId, fd.userName, fd.userEmail || fd.contact, fd.createdAt, 'Từ phản hồi cũ');
            });
          }
        } catch (legErr) {
          console.warn('Legacy account hydration note:', legErr);
        }

        if (!mergedList.some(u => u.email === rootAdmin.email)) {
          mergedList.unshift(rootAdmin);
        }

        adminState.allUsers = mergedList;
        saveLocalRegisteredUsers(mergedList.filter(u => u.email !== rootAdmin.email));
        renderAdminUserTable();
      }, err => {
        console.warn('Users realtime snapshot error, continuing with local persistence:', err);
      });
    } catch(e) {
      console.warn('Firestore load users warning:', e);
    }
  }

  try {
    initAdminLiveLoginLogs();
  } catch (err) {
    console.warn('initAdminLiveLoginLogs error:', err);
  }
}

let logsUnsubscribe = null;

function renderLiveLogsList(logs) {
  const container = document.getElementById('adminLiveLogsList');
  if (!container) return;
  if (!logs || logs.length === 0) {
    container.innerHTML = '<div style="color:var(--text-muted); text-align:center; padding:12px;">Chưa có lịch sử đăng nhập nào được ghi nhận.</div>';
    return;
  }
  container.innerHTML = logs.map(l => {
    const isSignup = l.type && l.type.includes('signup');
    const badgeColor = isSignup ? '#10b981' : '#3b82f6';
    const typeLabel = isSignup ? '🎉 ĐĂNG KÝ MỚI' : '🔑 ĐĂNG NHẬP';
    const timeStr = l.timestamp ? new Date(l.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + new Date(l.timestamp).toLocaleDateString('vi-VN') : '';
    return `
      <div style="padding: 6px 10px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; gap: 8px;">
        <div>
          <span style="background:${badgeColor}22; color:${badgeColor}; font-weight:700; padding:2px 6px; border-radius:4px; font-size:0.7rem; margin-right:6px;">${typeLabel}</span>
          <strong style="color:var(--text-1); font-size:0.82rem;">${escapeHtml(l.name || 'Học viên')}</strong>
          <span style="color:var(--text-muted); font-size:0.75rem;">(${escapeHtml(l.email || '')})</span>
        </div>
        <span style="color:var(--text-muted); font-size:0.72rem; white-space:nowrap;">${timeStr}</span>
      </div>
    `;
  }).join('');
}

function prependLiveLogEntry(newLog) {
  const container = document.getElementById('adminLiveLogsList');
  if (!container || !newLog) return;
  const isSignup = newLog.type && newLog.type.includes('signup');
  const badgeColor = isSignup ? '#10b981' : '#3b82f6';
  const typeLabel = isSignup ? '🎉 ĐĂNG KÝ MỚI' : '🔑 ĐĂNG NHẬP';
  const timeStr = newLog.timestamp ? new Date(newLog.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + new Date(newLog.timestamp).toLocaleDateString('vi-VN') : '';

  const div = document.createElement('div');
  div.style.cssText = 'padding: 6px 10px; border-bottom: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; gap: 8px;';
  div.innerHTML = `
    <div>
      <span style="background:${badgeColor}22; color:${badgeColor}; font-weight:700; padding:2px 6px; border-radius:4px; font-size:0.7rem; margin-right:6px;">${typeLabel}</span>
      <strong style="color:var(--text-1); font-size:0.82rem;">${escapeHtml(newLog.name || 'Học viên')}</strong>
      <span style="color:var(--text-muted); font-size:0.75rem;">(${escapeHtml(newLog.email || '')})</span>
    </div>
    <span style="color:var(--text-muted); font-size:0.72rem; white-space:nowrap;">${timeStr}</span>
  `;
  if (container.firstElementChild && container.firstElementChild.textContent.includes('Chưa có lịch sử')) {
    container.innerHTML = '';
  }
  container.insertBefore(div, container.firstChild);
}

function initAdminLiveLoginLogs() {
  const container = document.getElementById('adminLiveLogsList');
  if (!container) return;

  let localLogs = [];
  try {
    localLogs = JSON.parse(localStorage.getItem('english_master_live_logs') || '[]');
  } catch(e) {}
  renderLiveLogsList(localLogs);

  if (db) {
    try {
      if (logsUnsubscribe) logsUnsubscribe();
      logsUnsubscribe = db.collection('login_logs').orderBy('timestamp', 'desc').limit(25).onSnapshot(snap => {
        if (!snap.empty) {
          const fsLogs = [];
          snap.forEach(doc => fsLogs.push({ id: doc.id, ...doc.data() }));
          const combined = [...fsLogs];
          const seenTimestamps = new Set(fsLogs.map(l => l.timestamp));
          for (const ll of localLogs) {
            if (!seenTimestamps.has(ll.timestamp)) combined.push(ll);
          }
          combined.sort((a,b) => (b.timestamp || 0) - (a.timestamp || 0));
          renderLiveLogsList(combined.slice(0, 30));
        }
      }, err => {
        console.warn('Live logs listener warning, using local logs:', err);
      });
    } catch(e) {}
  }
}

function handleAdminUserSearch(e) {
  adminState.userSearchQuery = (e.target.value || '').trim().toLowerCase();
  renderAdminUserTable();
}

function handleAdminUserStatusFilter(e) {
  adminState.userStatusFilter = e.target.value || 'all';
  renderAdminUserTable();
}

function renderAdminUserTable() {
  const tbody = document.getElementById('adminUserTable');
  if (!tbody) return;

  const totalEl = document.getElementById('statTotalUsers');
  const aiEl = document.getElementById('statAiCalls');
  const suspendedEl = document.getElementById('statSuspendedUsers');

  if (totalEl) totalEl.textContent = adminState.allUsers.length;
  if (aiEl) aiEl.textContent = adminState.aiUsageCount;
  if (suspendedEl) {
    suspendedEl.textContent = adminState.allUsers.filter(u => u.status === 'suspended').length;
  }

  const filtered = adminState.allUsers.filter(u => {
    // 1. Text filter
    if (adminState.userSearchQuery) {
      const query = adminState.userSearchQuery;
      const matchName = (u.name || '').toLowerCase().includes(query);
      const matchEmail = (u.email || '').toLowerCase().includes(query);
      if (!matchName && !matchEmail) return false;
    }
    // 2. Status filter
    if (adminState.userStatusFilter !== 'all') {
      if (adminState.userStatusFilter === 'active' && u.status === 'suspended') return false;
      if (adminState.userStatusFilter === 'suspended' && u.status !== 'suspended') return false;
    }
    return true;
  });

  // BUG-005 FIX: Phân biệt "chưa có dữ liệu" với "lọc không ra kết quả"
  if (filtered.length === 0) {
    if (adminState.allUsers.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 32px;">
        <i class="fa-solid fa-users-slash" style="font-size:2rem; margin-bottom:8px; display:block; opacity:0.4;"></i>
        Chưa có dữ liệu người dùng nào trong hệ thống.
      </td></tr>`;
    } else {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-muted); padding: 24px;">Không tìm thấy học viên nào khớp với bộ lọc.</td></tr>`;
    }
    return;
  }

  tbody.innerHTML = filtered.map(u => {
    const safeUid = String(u.uid || u.id || 'unknown');
    const safeName = String(u.name || 'Học viên');
    const safeEmail = String(u.email || 'N/A');
    const safeProvider = String(u.authProvider || 'Email & Mật khẩu');
    const safeRegExact = String(u.registeredAtExact || 'Chưa ghi nhận');
    const safeCreatedAgo = String(u.createdAtAgo || 'Mới tạo');
    const safeLastLogin = String(u.lastLoginAtExact || 'Chưa ghi nhận');

    let statusBadge = `<span class="mode-badge" style="background:#dcfce7; color:#15803d; font-weight:700;"><i class="fa-solid fa-circle-check"></i> Hoạt động</span>`;
    if (u.status === 'suspended') {
      statusBadge = `<span class="mode-badge" style="background:#fee2e2; color:#dc2626; font-weight:700;"><i class="fa-solid fa-lock"></i> Đã khóa</span>`;
    } else if (u.forcePasswordChange) {
      statusBadge = `<span class="mode-badge" style="background:#fef3c7; color:#d97706; font-weight:700;"><i class="fa-solid fa-key"></i> Chờ đổi MK</span>`;
    }

    const isSelf = adminState.authenticatedUser && adminState.authenticatedUser.email === safeEmail;

    return `
      <tr>
        <td>
          <div style="font-weight: 700; color: var(--text-1); font-size: 0.88rem; display: flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-circle-user" style="color: var(--blue);"></i> ${escapeHtml(safeName)}
            ${u.username ? `<span style="font-size:0.72rem;color:var(--text-3);font-family:monospace;">@${escapeHtml(u.username)}</span>` : ''}
          </div>
          <div style="font-size: 0.78rem; color: var(--primary); font-family: monospace; margin-top: 2px;">
            <i class="fa-solid fa-envelope" style="font-size: 0.7rem; color: var(--text-muted);"></i> ${escapeHtml(safeEmail)}
          </div>
          <div style="font-size: 0.68rem; color: var(--text-muted); font-family: monospace;">UID: ${escapeHtml(safeUid.substring(0, 12))}...</div>
        </td>
        <td>
          <span class="mode-badge ${u.role === 'admin' ? 'ielts' : 'tieuhoc'}" style="font-size: 0.72rem; margin-bottom: 4px; display: inline-block;">
            ${u.role === 'admin' ? '🛡️ Quản trị' : '🎓 Học viên'}
          </span>
          <div>${statusBadge}</div>
          <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 3px;">
            <i class="${safeProvider.includes('Google') ? 'fa-brands fa-google' : 'fa-solid fa-key'}"></i> ${escapeHtml(safeProvider)}
          </div>
        </td>
        <td>
          <div style="font-size: 0.8rem; color: var(--text-1); font-weight: 700;">
            <i class="fa-solid fa-calendar-plus" style="color: var(--success); font-size: 0.78rem;"></i> ĐK: ${escapeHtml(safeRegExact)}
          </div>
          <div style="font-size: 0.72rem; color: var(--text-muted); margin-bottom: 4px;">
            &rarr; (${escapeHtml(safeCreatedAgo)})
          </div>
          <div style="font-size: 0.78rem; color: var(--text-2);">
            <i class="fa-solid fa-clock" style="color: var(--blue); font-size: 0.75rem;"></i> Vào gần nhất: <span style="font-weight:600;">${escapeHtml(safeLastLogin)}</span>
          </div>
        </td>
        <td>
          <div style="display: inline-block; margin-bottom: 4px;">
            <span class="mode-badge" style="background: rgba(37,99,235,0.08); color: var(--blue); font-size: 0.7rem; font-weight: 700; border: 1px solid rgba(37,99,235,0.2);">
              <i class="fa-solid fa-shield-halved"></i> Mã hóa Scrypt (Chống hack)
            </span>
          </div>
          <div style="font-size: 0.8rem; font-weight: 700; color: var(--blue);">
            ⚡ ${u.xp || 0} XP &middot; 🔥 Streak ${u.streak || 1} ngày
          </div>
          <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 2px;">
            🚪 Đã đăng nhập <strong>${u.loginCount || 1}</strong> lần
          </div>
        </td>
        <td style="text-align: right;">
          <div class="row" style="gap: 5px; justify-content: flex-end; flex-wrap: wrap;">
            <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.75rem;" title="Gửi email link đặt lại mật khẩu" onclick="handleAdminSendResetEmail('${escapeJs(safeEmail)}')">
              <i class="fa-solid fa-envelope"></i> Reset
            </button>
            <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.75rem;" title="Cấp mật khẩu tạm thời" onclick="handleAdminIssueTempPassword('${escapeJs(safeUid)}', '${escapeJs(safeEmail)}')">
              <i class="fa-solid fa-key"></i> MK tạm
            </button>
            ${!isSelf ? `
              <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.75rem; color: ${u.status === 'suspended' ? 'var(--success)' : 'var(--danger)'};" title="${u.status === 'suspended' ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}" onclick="handleAdminToggleUserStatus('${escapeJs(safeUid)}', '${u.status || 'active'}')">
                <i class="fa-solid ${u.status === 'suspended' ? 'fa-lock-open' : 'fa-lock'}"></i> ${u.status === 'suspended' ? 'Mở' : 'Khóa'}
              </button>
              <button class="btn-secondary" style="padding: 4px 8px; font-size: 0.75rem; color: var(--danger);" title="Xóa tài khoản này khỏi hệ thống" onclick="handleAdminDeleteUser('${escapeJs(safeUid)}', '${escapeJs(safeEmail)}')">
                <i class="fa-solid fa-trash"></i> Xóa
              </button>
            ` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// 1. Send Password Reset Email (Admin-assisted)
async function handleAdminSendResetEmail(email) {
  if (!email || email === 'N/A') {
    showToast('⚠️ Học viên chưa có địa chỉ email hợp lệ!', 'danger');
    return;
  }

  if (!confirm(`Bạn có chắc muốn gửi email liên kết đặt lại mật khẩu tới "${email}"?`)) return;

  try {
    if (auth) {
      await auth.sendPasswordResetEmail(email);
    }
    showToast(`📧 Đã gửi email đặt lại mật khẩu thành công tới ${email}!`);
  } catch (err) {
    console.warn('Send password reset error:', err);
    showToast('❌ Lỗi khi gửi email: ' + (err.message || 'Thử lại sau'), 'danger');
  }
}

// 2. Issue Temporary Password (Admin-assisted with forcePasswordChange)
let currentGeneratedTempPass = '';

async function handleAdminIssueTempPassword(uid, email) {
  if (!uid) {
    showToast('⚠️ Không tìm thấy định danh học viên!', 'danger');
    return;
  }

  if (!confirm(`Cấp mật khẩu tạm thời cho học viên "${email}"?\nHọc viên sẽ đăng nhập bằng mật khẩu này và bắt buộc đổi mật khẩu mới.`)) return;

  // Generate safe temporary password
  const randomChars = Math.random().toString(36).substring(2, 6).toUpperCase();
  const tempPass = `EKM@2026!${randomChars}`;
  currentGeneratedTempPass = tempPass;

  try {
    // BUG-001 FIX: Gửi Firebase ID token thật, không gửi adminEmail trong body
    let idToken = null;
    try {
      if (auth && auth.currentUser) {
        idToken = await auth.currentUser.getIdToken(true);
      }
    } catch (tokenErr) {
      console.warn('Could not get ID token:', tokenErr);
    }

    // Call serverless manage-user endpoint if online
    if (idToken) {
      try {
        await fetch('/api/admin/manage-user', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${idToken}`
          },
          body: JSON.stringify({
            action: 'issue-temp-password',
            targetUid: uid,
            email: email,
            temporaryPassword: tempPass
          })
        });
      } catch(apiErr) {
        console.warn('API manage-user note, applying direct Firestore update:', apiErr);
      }
    }

    // Direct Firestore update for instant persistence
    if (db) {
      await db.collection('users').doc(uid).set({
        forcePasswordChange: true,
        tempPasswordIssuedAt: Date.now()
      }, { merge: true });
    }

    // Update in-memory and local storage state
    const user = adminState.allUsers.find(u => u.uid === uid);
    if (user) {
      user.forcePasswordChange = true;
      const localUsers = getLocalRegisteredUsers();
      const lIdx = localUsers.findIndex(item => item.uid === uid || item.email === user.email);
      if (lIdx >= 0) {
        localUsers[lIdx].forcePasswordChange = true;
        saveLocalRegisteredUsers(localUsers);
      }
    }
    renderAdminUserTable();

    // Show result modal with copy button
    const displayEl = document.getElementById('tempPasswordDisplay');
    if (displayEl) displayEl.textContent = tempPass;
    const modal = document.getElementById('tempPasswordModal');
    if (modal) modal.style.display = 'flex';

    showToast(`🔑 Đã cấp mật khẩu tạm thành công cho ${email}!`);
  } catch (err) {
    console.error('Issue temp password error:', err);
    showToast('❌ Lỗi cấp mật khẩu tạm: ' + err.message, 'danger');
  }
}

function handleCopyTempPassword() {
  if (!currentGeneratedTempPass) return;
  navigator.clipboard.writeText(currentGeneratedTempPass).then(() => {
    const btn = document.getElementById('copyTempPassBtn');
    if (btn) {
      btn.innerHTML = '<i class="fa-solid fa-check"></i> Đã sao chép!';
      setTimeout(() => {
        btn.innerHTML = '<i class="fa-solid fa-copy"></i> Sao chép mật khẩu';
      }, 2000);
    }
    showToast('📋 Đã sao chép mật khẩu tạm vào bộ nhớ tạm.');
  }).catch(() => {
    showToast('⚠️ Hãy bôi đen và sao chép thủ công nhé.');
  });
}

async function handleAdminKickAllSessions() {
  if (!confirm('Đăng xuất (kick) toàn bộ phiên học viên đang mở web hoặc đã lưu trước đây để yêu cầu đăng nhập lại từ đầu?')) return;
  const epochTs = Date.now();
  try {
    if (db) {
      await Promise.all([
        db.collection('system').doc('config').set({ minSessionEpoch: epochTs }, { merge: true }),
        db.collection('settings').doc('config').set({ minSessionEpoch: epochTs }, { merge: true })
      ]);
    }
    if ('BroadcastChannel' in window) {
      new BroadcastChannel('english_master_realtime_sync').postMessage({ type: 'FORCE_KICK_SESSIONS', minSessionEpoch: epochTs });
    }
    showToast('⚡ Đã gửi lệnh kick toàn bộ phiên cũ! Tất cả học viên sẽ phải đăng nhập lại.');
  } catch (err) {
    showToast('❌ Lỗi khi kick phiên cũ: ' + (err.message || err), 'danger');
  }
}

async function handleAdminDeleteUser(uid, email) {
  if (!uid) return;
  if (isAdminEmail(email)) {
    showToast('⚠️ Không thể xóa tài khoản Quản trị viên gốc!', 'danger');
    return;
  }
  if (!confirm(`Xóa vĩnh viễn tài khoản "${email || uid}" khỏi hệ thống quản lý?`)) return;

  try {
    let idToken = null;
    try {
      if (auth && auth.currentUser) idToken = await auth.currentUser.getIdToken(true);
    } catch (e) {}

    if (idToken && !String(uid).startsWith('legacy_') && !String(uid).startsWith('u_')) {
      try {
        await fetch('/api/admin/manage-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
          body: JSON.stringify({ action: 'delete-user', targetUid: uid, email })
        });
      } catch (e) {}
    }

    if (db && !String(uid).startsWith('legacy_')) {
      await db.collection('users').doc(uid).delete().catch(() => {});
    }

    adminState.allUsers = adminState.allUsers.filter(u => u.uid !== uid && u.email !== email);
    saveLocalRegisteredUsers(adminState.allUsers.filter(u => !isAdminEmail(u.email)));
    renderAdminUserTable();
    showToast(`🗑️ Đã xóa tài khoản ${email || uid}!`);
  } catch (err) {
    showToast('❌ Lỗi xóa tài khoản: ' + (err.message || err), 'danger');
  }
}

async function handleAdminDeleteAllOldUsers() {
  const targets = adminState.allUsers.filter(u => !isAdminEmail(u.email));
  if (targets.length === 0) {
    showToast('Hiện không có tài khoản học viên nào để xóa.');
    return;
  }
  if (!confirm(`Bạn có chắc muốn XÓA TOÀN BỘ ${targets.length} tài khoản học viên cũ (chỉ giữ lại Admin) và ép mọi người đăng nhập lại phiên mới?`)) return;

  let idToken = null;
  try {
    if (auth && auth.currentUser) idToken = await auth.currentUser.getIdToken(true);
  } catch (e) {}

  for (const u of targets) {
    if (idToken && u.uid && !String(u.uid).startsWith('legacy_') && !String(u.uid).startsWith('u_')) {
      try {
        await fetch('/api/admin/manage-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
          body: JSON.stringify({ action: 'delete-user', targetUid: u.uid, email: u.email })
        });
      } catch (e) {}
    }
    if (db && u.uid && !String(u.uid).startsWith('legacy_')) {
      await db.collection('users').doc(u.uid).delete().catch(() => {});
    }
  }

  localStorage.removeItem('english_master_registered_users_list');
  localStorage.removeItem('english_master_live_logs');
  if (db) {
    const epochTs = Date.now();
    await Promise.all([
      db.collection('system').doc('config').set({ minSessionEpoch: epochTs }, { merge: true }),
      db.collection('settings').doc('config').set({ minSessionEpoch: epochTs }, { merge: true })
    ]).catch(() => {});
  }
  if ('BroadcastChannel' in window) {
    try { new BroadcastChannel('english_master_realtime_sync').postMessage({ type: 'FORCE_KICK_SESSIONS' }); } catch (e) {}
  }

  adminState.allUsers = adminState.allUsers.filter(u => isAdminEmail(u.email));
  renderAdminUserTable();
  renderLiveLogsList([]);
  showToast(`🧹 Đã xóa ${targets.length} tài khoản cũ và kick toàn bộ phiên để đăng nhập lại!`);
}

function closeTempPasswordModal() {
  const modal = document.getElementById('tempPasswordModal');
  if (modal) modal.style.display = 'none';
}

// 3. Toggle User Account Status (Ban / Unban)
async function handleAdminToggleUserStatus(uid, currentStatus) {
  const newStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
  const actionName = newStatus === 'suspended' ? 'KHÓA' : 'MỞ KHÓA';

  if (!confirm(`Bạn có chắc muốn ${actionName} tài khoản học viên này?`)) return;

  try {
    // BUG-001 FIX: Gửi Firebase ID token thật, không gửi adminEmail trong body
    let idToken2 = null;
    try {
      if (auth && auth.currentUser) {
        idToken2 = await auth.currentUser.getIdToken(true);
      }
    } catch (tokenErr) {
      console.warn('Could not get ID token:', tokenErr);
    }

    // Call serverless manage-user endpoint
    if (idToken2) {
      try {
        await fetch('/api/admin/manage-user', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${idToken2}`
          },
          body: JSON.stringify({
            action: 'toggle-status',
            targetUid: uid,
            newStatus: newStatus
          })
        });
      } catch(apiErr) {
        console.warn('API toggle status note, applying direct Firestore update:', apiErr);
      }
    }

    // Direct Firestore update
    if (db) {
      await db.collection('users').doc(uid).set({
        status: newStatus
      }, { merge: true });
    }

    // Update in-memory and local storage state
    const user = adminState.allUsers.find(u => u.uid === uid);
    if (user) {
      user.status = newStatus;
      const localUsers = getLocalRegisteredUsers();
      const lIdx = localUsers.findIndex(item => item.uid === uid || item.email === user.email);
      if (lIdx >= 0) {
        localUsers[lIdx].status = newStatus;
        saveLocalRegisteredUsers(localUsers);
      }
    }
    renderAdminUserTable();

    showToast(`✅ Đã ${actionName.toLowerCase()} tài khoản học viên thành công.`);
  } catch (err) {
    console.error('Toggle status error:', err);
    showToast('❌ Lỗi cập nhật trạng thái: ' + err.message, 'danger');
  }
}

let feedbackUnsubscribe = null;
let commentsUnsubscribe = null;
adminState.allFeedbacks = [];
adminState.allComments = [];
adminState.activeFeedbackTab = 'feedback';

function switchAdminFeedbackTab(tab) {
  adminState.activeFeedbackTab = tab;
  const tabFb = document.getElementById('tabBtnFeedback');
  const tabCm = document.getElementById('tabBtnComments');
  const contentFb = document.getElementById('adminTabFeedbackContent');
  const contentCm = document.getElementById('adminTabCommentsContent');

  if (tab === 'feedback') {
    if (tabFb) { tabFb.className = 'btn-primary'; }
    if (tabCm) { tabCm.className = 'btn-secondary'; }
    if (contentFb) contentFb.style.display = 'block';
    if (contentCm) contentCm.style.display = 'none';
  } else {
    if (tabFb) { tabFb.className = 'btn-secondary'; }
    if (tabCm) { tabCm.className = 'btn-primary'; }
    if (contentFb) contentFb.style.display = 'none';
    if (contentCm) contentCm.style.display = 'block';
  }
}

/* ==============================================================================
   👉 KHU VỰC 8: HÒM THƯ PHẢN HỒI, BÁO CÁO LỖI & NHẮN TIN 1-1 VỚI HỌC VIÊN
   Admin có thể xem các tin nhắn trợ giúp, bình luận bài học và trả lời trực tiếp
   ============================================================================== */
function refreshAdminFeedbackAndComments() {
  initAdminFeedbackRealtimeSync();
  showToast('🔄 Đã tải lại hòm thư phản hồi & bình luận!');
}

function initAdminFeedbackRealtimeSync() {
  const container = document.getElementById('adminFeedbackList');
  const commentsContainer = document.getElementById('adminCommentsList');
  const badgeEl = document.getElementById('adminFeedbackBadge');
  const countFbEl = document.getElementById('countFeedback');
  const countCmEl = document.getElementById('countComments');

  // 1. Listen to Realtime Feedback Collection
  if (db) {
    try {
      if (feedbackUnsubscribe) feedbackUnsubscribe();
      feedbackUnsubscribe = db.collection('feedback').orderBy('createdAt', 'desc').onSnapshot(snap => {
        const feedbacks = [];
        snap.forEach(doc => feedbacks.push({ id: doc.id, ...doc.data() }));
        adminState.allFeedbacks = feedbacks;

        if (countFbEl) countFbEl.textContent = feedbacks.length;
        if (badgeEl) {
          const unreplied = feedbacks.filter(f => !f.replies || f.replies.length === 0).length;
          badgeEl.textContent = unreplied > 0 ? `${unreplied} tin chờ trả lời` : 'Đã phản hồi hết';
          badgeEl.className = unreplied > 0 ? 'mode-badge ielts' : 'mode-badge tieuhoc';
        }

        renderFeedbackList(feedbacks);
      }, err => {
        console.warn('Feedback realtime listener error:', err);
      });
    } catch(e) {}

    // 2. Listen to Realtime Lesson Comments Collection
    try {
      if (commentsUnsubscribe) commentsUnsubscribe();
      commentsUnsubscribe = db.collection('comments').orderBy('createdAt', 'desc').onSnapshot(snap => {
        const comments = [];
        snap.forEach(doc => comments.push({ id: doc.id, ...doc.data() }));
        adminState.allComments = comments;
        if (countCmEl) countCmEl.textContent = comments.length;
        renderCommentsList(comments);
      }, err => {
        console.warn('Comments realtime listener error:', err);
      });
    } catch(e) {}
  }
}

function renderFeedbackList(feedbacks) {
  const container = document.getElementById('adminFeedbackList');
  if (!container) return;

  if (feedbacks.length === 0) {
    container.innerHTML = `<div style="text-align:center; padding:24px; color:var(--text-muted);">
      <i class="fa-solid fa-inbox" style="font-size:2rem; opacity:0.3; display:block; margin-bottom:8px;"></i>
      Chưa có tin nhắn phản hồi nào từ học viên.
    </div>`;
    return;
  }

  container.innerHTML = feedbacks.map(fb => {
    const hasReplies = fb.replies && fb.replies.length > 0;
    const timeDisplay = formatTimeAgo(fb.createdAt);
    return `
      <div class="feedback-thread-card" style="background: var(--surface-2); border: 1px solid var(--border); border-radius: 14px; padding: 14px 16px; margin-bottom: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; flex-wrap: wrap; gap: 6px;">
          <div>
            <strong style="color: var(--text-1); font-size: 0.92rem;"><i class="fa-solid fa-user-circle" style="color:var(--blue);"></i> ${escapeHtml(fb.userName || 'Học viên')}</strong>
            <span style="font-size: 0.78rem; color: var(--text-muted); margin-left: 6px;">(${escapeHtml(fb.contact || fb.userEmail || 'Ẩn danh')})</span>
          </div>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span class="mode-badge ${hasReplies ? 'tieuhoc' : 'ielts'}" style="font-size: 0.72rem; font-weight: 700;">
              ${hasReplies ? '✓ Đã phản hồi' : '⚡ Chờ phản hồi'}
            </span>
            <span style="font-size: 0.75rem; color: var(--text-muted);">${timeDisplay}</span>
            <button class="btn-secondary" style="padding: 2px 7px; font-size: 0.72rem; color: var(--danger);" onclick="deleteAdminFeedback('${fb.id}')" title="Xóa">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </div>

        <div style="background: var(--surface); padding: 10px 14px; border-radius: 10px; border-left: 3px solid var(--primary); margin-bottom: 10px; font-size: 0.88rem; color: var(--text-1); line-height: 1.5;">
          ${escapeHtml(fb.message)}
        </div>

        <!-- Replies History Thread -->
        ${hasReplies ? `
          <div style="margin-left: 12px; padding-left: 12px; border-left: 2px dashed rgba(88,166,255,0.4); margin-bottom: 10px; display: flex; flex-direction: column; gap: 6px;">
            ${fb.replies.map(r => `
              <div style="background: ${r.sender === 'admin' ? 'rgba(37,99,235,0.08)' : 'var(--surface)'}; padding: 7px 12px; border-radius: 8px; font-size: 0.84rem; border: 1px solid var(--border);">
                <div style="display: flex; justify-content: space-between; font-size: 0.72rem; font-weight: 700; color: ${r.sender === 'admin' ? 'var(--blue)' : 'var(--text-1)'}; margin-bottom: 2px;">
                  <span>${escapeHtml(r.author || (r.sender === 'admin' ? 'Nguyễn Viết Kha (Chủ Web)' : 'Học viên'))}</span>
                  <span style="font-weight: normal; color: var(--text-muted);">${formatTimeAgo(r.createdAt || r.timestamp)}</span>
                </div>
                <div style="color: var(--text-1); line-height: 1.45;">${escapeHtml(r.text)}</div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <!-- 1-on-1 Reply Form -->
        <form onsubmit="handleAdminSubmitReply(event, '${fb.id}')" style="display: flex; gap: 8px; align-items: center; margin-top: 6px;">
          <input type="text" id="adminReplyInput_${fb.id}" class="input-field" placeholder="Nhập tin nhắn trả lời 1-1 cho ${escapeHtml(fb.userName || 'học viên')}..." style="flex: 1; font-size: 0.82rem; padding: 7px 12px;" required autocomplete="off" />
          <button type="submit" class="btn-primary" style="padding: 7px 14px; font-size: 0.82rem; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-paper-plane"></i> Gửi 1-1
          </button>
        </form>
      </div>
    `;
  }).join('');
}

function renderCommentsList(comments) {
  const container = document.getElementById('adminCommentsList');
  if (!container) return;

  if (comments.length === 0) {
    container.innerHTML = `<div style="text-align:center; padding:24px; color:var(--text-muted);">
      <i class="fa-solid fa-comments" style="font-size:2rem; opacity:0.3; display:block; margin-bottom:8px;"></i>
      Chưa có bình luận nào trên các thẻ bài học.
    </div>`;
    return;
  }

  container.innerHTML = comments.map(c => {
    return `
      <div class="comment-thread-card" style="background: var(--surface-2); border: 1px solid var(--border); border-radius: 14px; padding: 14px; margin-bottom: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; flex-wrap: wrap; gap: 6px;">
          <div>
            <span class="mode-badge ielts" style="font-size: 0.72rem; margin-right: 6px;"><i class="fa-solid fa-book"></i> ${escapeHtml(c.lessonTitle || 'Thẻ bài học')}</span>
            <strong style="color: var(--text-1); font-size: 0.88rem;">${escapeHtml(c.author || c.userName || 'Học viên')}</strong>
          </div>
          <span style="font-size: 0.74rem; color: var(--text-muted);">${formatTimeAgo(c.createdAt)}</span>
        </div>
        <div style="background: var(--surface); padding: 8px 12px; border-radius: 8px; font-size: 0.86rem; color: var(--text-1); margin-bottom: 8px; line-height: 1.5;">
          ${escapeHtml(c.text)}
        </div>

        ${(c.replies && c.replies.length > 0) ? `
          <div style="margin-left: 10px; padding-left: 10px; border-left: 2px solid var(--blue); margin-bottom: 8px;">
            ${c.replies.map(r => `
              <div style="font-size: 0.82rem; color: var(--text-1); margin-bottom: 4px;">
                <strong style="color: var(--blue);">${escapeHtml(r.author || 'Nguyễn Viết Kha')}:</strong> ${escapeHtml(r.text)}
              </div>
            `).join('')}
          </div>
        ` : ''}

        <form onsubmit="handleAdminSubmitCommentReply(event, '${c.id}', '${c.lessonId}')" style="display: flex; gap: 6px;">
          <input type="text" id="adminCommentReply_${c.id}" class="input-field" placeholder="Trả lời bình luận này..." style="flex: 1; font-size: 0.8rem; padding: 6px 10px;" required autocomplete="off" />
          <button type="submit" class="btn-primary" style="padding: 6px 12px; font-size: 0.8rem; white-space: nowrap;">
            <i class="fa-solid fa-reply"></i> Trả lời
          </button>
        </form>
      </div>
    `;
  }).join('');
}

async function handleAdminSubmitReply(e, feedbackId) {
  if (e) e.preventDefault();
  const input = document.getElementById(`adminReplyInput_${feedbackId}`);
  const text = input ? input.value.trim() : '';
  if (!text) return;

  const replyObj = {
    sender: 'admin',
    author: adminState.authenticatedUser?.name || 'Nguyễn Viết Kha (Chủ Web)',
    text: text,
    createdAt: Date.now()
  };

  input.value = '';
  input.placeholder = 'Đang gửi phản hồi...';

  if (db) {
    try {
      const fbRef = db.collection('feedback').doc(feedbackId);
      await fbRef.update({
        status: 'replied',
        lastReplyAt: Date.now(),
        replies: firebase.firestore.FieldValue.arrayUnion(replyObj)
      });
      showToast('💌 Đã gửi tin nhắn phản hồi 1-1 tới học viên thành công!');
    } catch(err) {
      console.error('Send reply error:', err);
      showToast('❌ Lỗi gửi phản hồi: ' + err.message, 'danger');
    }
  }
}

async function handleAdminSubmitCommentReply(e, commentId, lessonId) {
  if (e) e.preventDefault();
  const input = document.getElementById(`adminCommentReply_${commentId}`);
  const text = input ? input.value.trim() : '';
  if (!text) return;

  const replyObj = {
    author: adminState.authenticatedUser?.name || 'Nguyễn Viết Kha (Chủ Web)',
    text: text,
    createdAt: Date.now()
  };

  input.value = '';

  if (db) {
    try {
      await db.collection('comments').doc(commentId).update({
        replies: firebase.firestore.FieldValue.arrayUnion(replyObj)
      });
      showToast('💬 Đã trả lời bình luận trong thẻ bài học thành công!');
    } catch(err) {
      console.error('Comment reply error:', err);
      showToast('❌ Lỗi: ' + err.message, 'danger');
    }
  }
}

async function deleteAdminFeedback(id) {
  if (!confirm('Bạn có chắc chắn muốn xóa tin nhắn góp ý này?')) return;
  if (db) {
    try {
      await db.collection('feedback').doc(id).delete();
      showToast('🗑️ Đã xóa tin nhắn.');
    } catch(e) {
      showToast('❌ Lỗi khi xóa: ' + e.message, 'danger');
    }
  }
}

/* ==============================================================================
   👉 KHU VỰC 9: CÔNG CỤ TẠO BÀI HỌC MỚI VÀ ĐỒNG BỘ NỘI DUNG (LESSON BUILDER)
   Thêm bài học IELTS hoặc Tiểu học, hỗ trợ soạn thảo bài học tự động
   ============================================================================== */
adminState.lessons = { ielts: [], tieuhoc: [] };

function initAdminLessonTool() {
  handleAdminModeChange();
  loadAdminLessons();
}

function handleAdminModeChange() {
  const modeSelect = document.getElementById('adminLessonMode');
  const levelSelect = document.getElementById('adminLessonLevel');
  const levelLabel = document.getElementById('adminLevelLabel');
  if (!modeSelect || !levelSelect) return;

  const mode = modeSelect.value;
  if (mode === 'tieuhoc') {
    levelLabel.textContent = '2. Chọn Lớp Tiểu học:';
    levelSelect.innerHTML = `
      <option value="1">🎒 Lớp 1 (Làm quen & Chữ cái)</option>
      <option value="2">🎨 Lớp 2 (Từ vựng & Màu sắc)</option>
      <option value="3">🌟 Lớp 3 (Giao tiếp đơn giản)</option>
      <option value="4">🚀 Lớp 4 (Ngữ pháp cơ bản)</option>
      <option value="5">🏆 Lớp 5 (Luyện thi chuyển cấp)</option>
    `;
  } else {
    levelLabel.textContent = '2. Chọn Band CEFR IELTS:';
    levelSelect.innerHTML = `
      <option value="A1">🌱 Band A1 — Sơ cấp (IELTS 1.0 – 2.5)</option>
      <option value="A2">🌿 Band A2 — Cơ bản (IELTS 3.0 – 3.5)</option>
      <option value="B1">⭐ Band B1 — Trung cấp (IELTS 4.0 – 5.0)</option>
      <option value="B2" selected>🚀 Band B2 — Trung cao cấp (IELTS 5.5 – 6.5)</option>
      <option value="C1">🏆 Band C1 — Cao cấp (IELTS 7.0 – 8.0)</option>
      <option value="C2">👑 Band C2 — Thành thạo (IELTS 8.5 – 9.0)</option>
    `;
  }
}

function toggleAddLessonForm() {
  const container = document.getElementById('adminAddLessonFormContainer');
  const text = document.getElementById('toggleFormBtnText');
  if (!container) return;
  const isHidden = window.getComputedStyle(container).display === 'none';
  container.style.display = isHidden ? 'block' : 'none';
  if (text) text.textContent = isHidden ? 'Đóng form soạn bài' : 'Mở form soạn bài mới';
}

async function handleAdminAiDraft() {
  const mode = document.getElementById('adminLessonMode').value;
  const levelOrGrade = document.getElementById('adminLessonLevel').value;
  const skill = document.getElementById('adminLessonSkill').value;
  const title = document.getElementById('adminLessonTitle').value.trim();
  const prompt = document.getElementById('adminLessonPrompt').value.trim();

  if (!prompt && !title) {
    showToast('⚠️ Vui lòng nhập tiêu đề hoặc chủ đề/tài liệu để AI soạn thảo!', 'danger');
    return;
  }

  const btn = document.getElementById('adminAiDraftBtn');
  const origHtml = btn.innerHTML;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Đang kết nối Gemini AI soạn thảo...</span>';
  btn.style.pointerEvents = 'none';

  try {
    const payload = {
      material: prompt || title,
      mode,
      skill,
      grade: mode === 'tieuhoc' ? parseInt(levelOrGrade, 10) : undefined,
      level: mode === 'ielts' ? levelOrGrade : undefined
    };

    let idToken = null;
    try {
      if (typeof firebase !== 'undefined' && firebase.auth && firebase.auth().currentUser) {
        idToken = await firebase.auth().currentUser.getIdToken(false);
      }
    } catch (te) {}

    const res = await fetch('/api/generate-lesson', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { 'Authorization': `Bearer ${idToken}` } : {})
      },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Lỗi serverless function');
    }

    const data = await res.json();

    if (data.title && !title) {
      document.getElementById('adminLessonTitle').value = data.title;
    }
    document.getElementById('adminDraftSummary').value = data.summary || '';
    document.getElementById('adminDraftContent').value = data.originalContent || prompt || '';
    document.getElementById('adminDraftVocab').value = JSON.stringify(data.vocab || [], null, 2);
    document.getElementById('adminDraftQuiz').value = JSON.stringify(data.quiz || [], null, 2);

    document.getElementById('adminDraftContainer').style.display = 'block';
    showToast('✨ AI đã biên soạn xong bản nháp! Bạn hãy kiểm tra lại và nhấn Xuất bản.');
  } catch (err) {
    console.error('AI Draft Error:', err);
    showToast('Lỗi AI: ' + err.message, 'danger');
    handleAdminManualDraft();
  } finally {
    btn.innerHTML = origHtml;
    btn.style.pointerEvents = 'auto';
  }
}

function handleAdminManualDraft() {
  document.getElementById('adminDraftContainer').style.display = 'block';
  if (!document.getElementById('adminDraftVocab').value.trim()) {
    document.getElementById('adminDraftVocab').value = JSON.stringify([
      { "word": "example", "pos": "noun", "phonetics": "/ɪɡˈzæmpəl/", "meaning": "ví dụ mẫu", "example": "This is an example." }
    ], null, 2);
  }
  if (!document.getElementById('adminDraftQuiz').value.trim()) {
    document.getElementById('adminDraftQuiz').value = JSON.stringify([
      { "question": "Câu hỏi đọc hiểu kiểm tra?", "options": ["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"], "answer": 0, "explanation": "Giải thích vì sao đúng..." }
    ], null, 2);
  }
}

async function handleAdminPublishLesson(e) {
  e.preventDefault();
  const mode = document.getElementById('adminLessonMode').value;
  const levelOrGrade = document.getElementById('adminLessonLevel').value;
  const skill = document.getElementById('adminLessonSkill').value;
  const title = document.getElementById('adminLessonTitle').value.trim();
  const summary = document.getElementById('adminDraftSummary').value.trim();
  const originalContent = document.getElementById('adminDraftContent').value.trim();
  const vocabRaw = document.getElementById('adminDraftVocab').value.trim();
  const quizRaw = document.getElementById('adminDraftQuiz').value.trim();

  if (!title || !summary) {
    showToast('⚠️ Vui lòng nhập đầy đủ Tiêu đề và Tóm tắt bài học!', 'danger');
    return;
  }

  let vocab = [], quiz = [];
  try {
    vocab = vocabRaw ? JSON.parse(vocabRaw) : [];
    quiz = quizRaw ? JSON.parse(quizRaw) : [];
  } catch(e) {
    showToast('⚠️ Định dạng JSON từ vựng hoặc Quiz bị lỗi cú pháp!', 'danger');
    return;
  }

  const lessonId = `${mode}-${levelOrGrade}-${skill}-${Date.now().toString().slice(-6)}`;
  const newLesson = {
    id: lessonId,
    mode,
    grade: mode === 'tieuhoc' ? parseInt(levelOrGrade, 10) : null,
    level: mode === 'ielts' ? levelOrGrade : null,
    skill,
    title,
    summary,
    originalContent: originalContent || summary,
    vocab,
    quiz,
    authorId: adminState.authenticatedUser?.uid || 'admin-root',
    authorType: 'admin',
    creator: 'Ban Quản Trị English Kha Master',
    createdAt: Date.now(),
    likes: 5,
    comments: []
  };

  const publishBtn = document.getElementById('adminPublishBtn');
  const origText = publishBtn.innerHTML;
  publishBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang lưu vào Firestore...';
  publishBtn.style.pointerEvents = 'none';

  try {
    // 1. Save to Firestore if available
    if (db) {
      const collectionName = mode === 'tieuhoc' ? 'lessons_tieuhoc' : 'lessons_ielts';
      await db.collection(collectionName).doc(lessonId).set(newLesson);
    }

    // 2. Save to local storage & broadcast to user app
    adminState.lessons[mode].unshift(newLesson);
    saveAdminLessonsToStorage();

    showToast('🎉 Đã xuất bản bài học mới vào thẻ thành công!');
    document.getElementById('adminLessonForm').reset();
    document.getElementById('adminDraftContainer').style.display = 'none';
    renderAdminLessonsTable();
  } catch(err) {
    console.error('Publish error:', err);
    showToast('Lỗi lưu bài học: ' + err.message, 'danger');
  } finally {
    publishBtn.innerHTML = origText;
    publishBtn.style.pointerEvents = 'auto';
  }
}

async function loadAdminLessons() {
  // Load from Firestore first
  if (db) {
    try {
      const ieltsSnap = await db.collection('lessons_ielts').get();
      if (!ieltsSnap.empty) {
        adminState.lessons.ielts = ieltsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      }
      const tieuhocSnap = await db.collection('lessons_tieuhoc').get();
      if (!tieuhocSnap.empty) {
        adminState.lessons.tieuhoc = tieuhocSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      }
    } catch(e) {
      console.warn('Firestore load lessons in admin:', e);
    }
  }

  // Fallback to CURRICULUM_DATA / localStorage if empty
  if (adminState.lessons.ielts.length === 0 && typeof CURRICULUM_DATA !== 'undefined') {
    adminState.lessons.ielts = [...(CURRICULUM_DATA.ielts || [])];
    adminState.lessons.tieuhoc = [...(CURRICULUM_DATA.tieuhoc || [])];
  } else {
    const cached = localStorage.getItem('english_master_lessons_v3');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (adminState.lessons.ielts.length === 0) adminState.lessons.ielts = parsed.ielts || [];
        if (adminState.lessons.tieuhoc.length === 0) adminState.lessons.tieuhoc = parsed.tieuhoc || [];
      } catch(e) {}
    }
  }

  renderAdminLessonsTable();
}

function saveAdminLessonsToStorage() {
  try {
    localStorage.setItem('english_master_lessons_v3', JSON.stringify(adminState.lessons));
    localStorage.setItem('english_master_lessons_v1', JSON.stringify(adminState.lessons));
    if ('BroadcastChannel' in window) {
      const bc = new BroadcastChannel('english_master_realtime_sync');
      bc.postMessage({ type: 'SYNC_LESSONS', lessons: adminState.lessons });
    }
  } catch(e) {}
}

function renderAdminLessonsTable() {
  const tbody = document.getElementById('adminLessonsTableBody');
  const filterMode = document.getElementById('adminFilterMode')?.value || 'all';
  const filterSkill = document.getElementById('adminFilterSkill')?.value || 'all';
  if (!tbody) return;

  let all = [];
  if (filterMode === 'all' || filterMode === 'ielts') {
    all = all.concat((adminState.lessons.ielts || []).map(l => ({ ...l, mode: 'ielts' })));
  }
  if (filterMode === 'all' || filterMode === 'tieuhoc') {
    all = all.concat((adminState.lessons.tieuhoc || []).map(l => ({ ...l, mode: 'tieuhoc' })));
  }

  if (filterSkill !== 'all') {
    all = all.filter(l => l.skill === filterSkill);
  }

  if (all.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding:24px;">Chưa có bài học nào khớp với bộ lọc.</td></tr>`;
    return;
  }

  tbody.innerHTML = all.map(l => {
    const badgeLabel = l.grade ? `Lớp ${l.grade}` : (l.level ? `Band ${l.level}` : (l.mode === 'tieuhoc' ? 'Tiểu học' : 'IELTS'));
    const badgeCls = l.mode === 'ielts' ? 'ielts' : 'tieuhoc';
    const skillLabel = l.skill === 'listening' ? '🎧 Listening' : '📖 Reading';

    return `
      <tr>
        <td style="font-size:0.88rem; font-weight:700; color:var(--text-1); max-width:240px;">
          ${escapeHtml(l.title)}
        </td>
        <td><span class="mode-badge ${badgeCls}">${escapeHtml(badgeLabel)}</span></td>
        <td><span style="font-size:0.82rem; font-weight:600;">${skillLabel}</span></td>
        <td style="font-size:0.82rem; color:var(--text-2);">${escapeHtml(l.creator || 'Admin')}</td>
        <td style="font-size:0.82rem;">${(l.vocab || []).length} từ · ${(l.quiz || []).length} quiz</td>
        <td>
          <button class="btn-secondary" style="padding:4px 8px; font-size:0.75rem; color:var(--danger);" onclick="deleteAdminLesson('${l.mode}', '${l.id}')">
            <i class="fa-solid fa-trash-can"></i> Xoá
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

async function deleteAdminLesson(mode, id) {
  if (!confirm('Bạn có chắc chắn muốn xóa bài học này khỏi thẻ và hệ thống?')) return;

  if (db) {
    try {
      const collectionName = mode === 'tieuhoc' ? 'lessons_tieuhoc' : 'lessons_ielts';
      await db.collection(collectionName).doc(id).delete();
    } catch(e) {
      console.warn('Firestore delete error:', e);
    }
  }

  adminState.lessons[mode] = (adminState.lessons[mode] || []).filter(l => l.id !== id);
  saveAdminLessonsToStorage();
  renderAdminLessonsTable();
  showToast('🗑️ Đã xóa bài học thành công.');
}

function showToast(message, type = 'success') {
  const toast = document.getElementById('toast');
  const toastMessage = document.getElementById('toastMessage');
  const toastIcon = document.getElementById('toastIcon');
  if (!toast || !toastMessage) return;

  toastMessage.textContent = message;
  toastIcon.className = type === 'danger' ? 'fa-solid fa-circle-exclamation' : 'fa-solid fa-circle-check';
  toastIcon.style.color = type === 'danger' ? 'var(--danger)' : 'var(--success)';
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3500);
}

function initAdminTheme() {
  const theme = localStorage.getItem('english_master_theme') || 'light';
  document.documentElement.setAttribute('data-theme', theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  localStorage.setItem('english_master_theme', current);
  document.documentElement.setAttribute('data-theme', current);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

/* ==============================================================================
   👉 KHU VỰC 10: THÔNG TIN & ẢNH ĐẠI DIỆN FOUNDER (NGƯỜI SÁNG LẬP)
   Đổi ảnh đại diện, danh xưng, tiểu sử và đồng bộ tức thì lên trang chủ học viên
   ============================================================================== */
const DEFAULT_FOUNDER_CONFIG = {
  photoUrl: 'founder.jpg',
  name: 'Nguyễn Viết Kha',
  roleBadge: 'Tác giả & lập trình viên',
  title: 'Sinh viên CNTT · HUTECH, TP.HCM',
  bio: 'Mình là sinh viên CNTT tại HUTECH, tự làm English Kha Master như một dự án cá nhân với mong muốn có một nơi ôn đọc hiểu IELTS và tiếng Anh tiểu học gọn nhẹ, dễ dùng và miễn phí cho mọi người.',
  quote: 'Mình xây dựng trang web này từ chính nhu cầu tự học mỗi ngày: dán đoạn văn tiếng Anh để lọc từ mới, lật flashcard ôn lại từ hay quên và làm vài câu quiz kiểm tra nhanh.',
  quoteAuthor: '— Nguyễn Viết Kha, Sinh viên CNTT HUTECH',
  established: '2024 · Dự án cá nhân tại TP.HCM',
  createdFrom: 'Dự án cá nhân sinh viên',
  purpose: 'Hỗ trợ tự ôn IELTS & Tiếng Anh Tiểu học miễn phí',
  vision: 'Đang hoàn thiện & bổ sung bài học thường xuyên',
  techStack: 'HTML/CSS/JS · Firebase · Gemini API · Web Speech',
  mission: 'Chia sẻ công cụ tự học tiếng Anh miễn phí',
  githubUrl: 'https://github.com/zietkha',
  facebookUrl: '',
  linkedinUrl: ''
};

let currentFounderPhotoBase64 = null;
let currentFounderPhoto = 'founder.jpg';

async function loadFounderConfig() {
  let config = { ...DEFAULT_FOUNDER_CONFIG };
  const cached = localStorage.getItem('english_master_founder_config');
  if (cached) {
    try { config = { ...config, ...JSON.parse(cached) }; } catch(e) {}
  }

  if (db) {
    try {
      let doc = await db.collection('system').doc('founder_info').get();
      if (!doc.exists) {
        doc = await db.collection('settings').doc('founder_info').get();
      }
      if (doc.exists) {
        config = { ...config, ...doc.data() };
        localStorage.setItem('english_master_founder_config', JSON.stringify(config));
      }
    } catch(e) {
      console.warn('Firestore load founder config error:', e);
    }
  }

  currentFounderPhoto = config.photoUrl || 'founder.jpg';
  populateFounderForm(config);
}

function populateFounderForm(config) {
  const photoPreview = document.getElementById('adminFounderPhotoPreview');
  const photoUrlInput = document.getElementById('adminFounderPhotoUrlInput');
  const nameInput = document.getElementById('adminFounderName');
  const roleInput = document.getElementById('adminFounderRoleBadge');
  const titleInput = document.getElementById('adminFounderTitle');
  const bioInput = document.getElementById('adminFounderBio');
  const quoteInput = document.getElementById('adminFounderQuoteText');
  const estInput = document.getElementById('adminFounderEstablished');
  const createdInput = document.getElementById('adminFounderCreatedFrom');
  const purpInput = document.getElementById('adminFounderPurpose');
  const visInput = document.getElementById('adminFounderVision');
  const techInput = document.getElementById('adminFounderTech');
  const misInput = document.getElementById('adminFounderMission');
  const ghInput = document.getElementById('adminFounderGithub');
  const fbInput = document.getElementById('adminFounderFacebook');
  const liInput = document.getElementById('adminFounderLinkedin');

  if (photoPreview) photoPreview.src = config.photoUrl || 'founder.jpg';
  if (photoUrlInput) photoUrlInput.value = (config.photoUrl && !config.photoUrl.startsWith('data:')) ? config.photoUrl : '';
  if (nameInput) nameInput.value = config.name || '';
  if (roleInput) roleInput.value = config.roleBadge || '';
  if (titleInput) titleInput.value = config.title || '';
  if (bioInput) bioInput.value = config.bio || '';
  if (quoteInput) quoteInput.value = config.quote || '';
  if (estInput) estInput.value = config.established || '';
  if (createdInput) createdInput.value = config.createdFrom || '';
  if (purpInput) purpInput.value = config.purpose || '';
  if (visInput) visInput.value = config.vision || '';
  if (techInput) techInput.value = config.techStack || '';
  if (misInput) misInput.value = config.mission || '';
  if (ghInput) ghInput.value = config.githubUrl || '';
  if (fbInput) fbInput.value = config.facebookUrl || '';
  if (liInput) liInput.value = config.linkedinUrl || '';

  if (config.photoUrl) {
    currentFounderPhoto = config.photoUrl;
    if (config.photoUrl.startsWith('data:')) {
      currentFounderPhotoBase64 = config.photoUrl;
    }
  }
}

function handleAdminFounderFileSelect(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  event.target.value = '';
  const reader = new FileReader();
  reader.onload = function(e) {
    openImageCropper({
      src: e.target.result,
      targetType: 'founder',
      ratio: '1:1',
      outW: 500,
      outH: 500,
      title: 'Cắt & chỉnh ảnh đại diện Tác giả'
    });
  };
  reader.readAsDataURL(file);
}

function openFounderPhotoCropper() {
  const urlInput = document.getElementById('adminFounderPhotoUrlInput');
  const src = currentFounderPhotoBase64 || (urlInput && urlInput.value.trim()) || currentFounderPhoto || 'founder.jpg';
  if (!src) {
    showToast('Chưa có ảnh tác giả để cắt. Hãy chọn ảnh từ máy trước!', 'danger');
    return;
  }
  openImageCropper({
    src,
    targetType: 'founder',
    ratio: '1:1',
    outW: 500,
    outH: 500,
    title: 'Cắt & chỉnh ảnh đại diện Tác giả'
  });
}

function handleAdminFounderUrlInput(event) {
  const url = event.target.value.trim();
  const photoPreview = document.getElementById('adminFounderPhotoPreview');
  if (url) {
    currentFounderPhotoBase64 = null;
    currentFounderPhoto = url;
    if (photoPreview) photoPreview.src = url;
  } else {
    if (photoPreview) photoPreview.src = currentFounderPhoto || 'founder.jpg';
  }
}

async function saveFounderConfig() {
  const photoUrlInput = document.getElementById('adminFounderPhotoUrlInput');
  const customUrl = photoUrlInput ? photoUrlInput.value.trim() : '';
  const finalPhoto = customUrl || currentFounderPhotoBase64 || currentFounderPhoto || 'founder.jpg';

  const name = (document.getElementById('adminFounderName')?.value || 'Nguyễn Viết Kha').trim();
  const roleBadge = (document.getElementById('adminFounderRoleBadge')?.value || 'Tác giả & lập trình viên').trim();
  const title = (document.getElementById('adminFounderTitle')?.value || '').trim();
  const bio = (document.getElementById('adminFounderBio')?.value || '').trim();
  const quote = (document.getElementById('adminFounderQuoteText')?.value || '').trim();
  const established = (document.getElementById('adminFounderEstablished')?.value || '').trim();
  const createdFrom = (document.getElementById('adminFounderCreatedFrom')?.value || '').trim();
  const purpose = (document.getElementById('adminFounderPurpose')?.value || '').trim();
  const vision = (document.getElementById('adminFounderVision')?.value || '').trim();
  const techStack = (document.getElementById('adminFounderTech')?.value || '').trim();
  const mission = (document.getElementById('adminFounderMission')?.value || '').trim();
  const githubUrl = (document.getElementById('adminFounderGithub')?.value || '').trim();
  const facebookUrl = (document.getElementById('adminFounderFacebook')?.value || '').trim();
  const linkedinUrl = (document.getElementById('adminFounderLinkedin')?.value || '').trim();

  const configData = {
    photoUrl: finalPhoto,
    name,
    roleBadge,
    title,
    bio,
    quote,
    quoteAuthor: `— ${name}, ${roleBadge}`,
    established,
    createdFrom,
    purpose,
    vision,
    techStack,
    mission,
    githubUrl,
    facebookUrl,
    linkedinUrl,
    updatedAt: Date.now()
  };

  localStorage.setItem('english_master_founder_config', JSON.stringify(configData));

  let savedToFirestore = false;
  if (db) {
    try {
      await Promise.all([
        db.collection('system').doc('founder_info').set(configData, { merge: true }),
        db.collection('settings').doc('founder_info').set(configData, { merge: true })
      ]);
      savedToFirestore = true;
    } catch(e) {
      console.error('Firestore save founder config error:', e);
      showToast('⚠️ Lỗi khi lưu lên máy chủ: ' + (e.message || e), 'danger');
    }
  }

  try {
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel('english_master_realtime_sync');
      channel.postMessage({ type: 'FOUNDER_CONFIG_UPDATED', data: configData });
    }
  } catch(e) {}

  if (savedToFirestore) {
    showToast('Đã đồng bộ thông tin & ảnh tác giả lên toàn bộ hệ thống!');
  } else {
    showToast('Đã lưu cấu hình vào bộ nhớ máy!');
  }
}

async function resetFounderConfig() {
  if (!confirm('Bạn có chắc chắn muốn khôi phục thông tin Người xây dựng về mặc định mới?')) return;
  currentFounderPhotoBase64 = null;
  populateFounderForm(DEFAULT_FOUNDER_CONFIG);
  await saveFounderConfig();
  showToast('🔄 Đã khôi phục cài đặt mặc định!');
}



/* ==============================================================================
   KHU VỰC 11: QUẢN LÝ NỀN HERO BANNER (ẢNH, LIVE PHOTO & VIDEO LẶP)
   ============================================================================== */
const DEFAULT_HERO_BG_CONFIG = {
  slides: [
    { type: 'default', url: '' },
    { type: 'default', url: '' },
    { type: 'default', url: '' },
    { type: 'default', url: '' }
  ]
};

let currentHeroBgSlides = JSON.parse(JSON.stringify(DEFAULT_HERO_BG_CONFIG.slides));

function detectHeroMediaType(url, fallbackType) {
  if (fallbackType === 'video') return 'video';
  if (!url) return 'default';
  if (/^data:video\//i.test(url) || /\.(mp4|mov|webm|m4v|ogg)(\?.*)?$/i.test(url)) return 'video';
  return 'image';
}

async function loadHeroBgConfig() {
  let cfg = JSON.parse(JSON.stringify(DEFAULT_HERO_BG_CONFIG));
  try {
    const cached = localStorage.getItem('english_master_hero_bg_config');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && Array.isArray(parsed.slides)) cfg = parsed;
    }
  } catch(e) {}

  if (db) {
    try {
      let doc = await db.collection('system').doc('hero_backgrounds').get();
      if (!doc.exists) doc = await db.collection('settings').doc('hero_backgrounds').get();
      if (doc.exists && doc.data() && Array.isArray(doc.data().slides)) {
        cfg = doc.data();
        localStorage.setItem('english_master_hero_bg_config', JSON.stringify(cfg));
      }
    } catch(e) {
      console.warn('Firestore loadHeroBgConfig error:', e);
    }
  }

  currentHeroBgSlides = [0, 1, 2, 3].map(i => (cfg.slides[i] ? { ...cfg.slides[i] } : { type: 'default', url: '' }));
  currentHeroBgSlides.forEach((slide, i) => {
    const urlInput = document.getElementById(`adminHeroUrl${i}`);
    if (urlInput) urlInput.value = (slide.url && !slide.url.startsWith('data:')) ? slide.url : '';
    renderAdminHeroSlidePreview(i);
  });
}

function renderAdminHeroSlidePreview(idx) {
  const box = document.getElementById(`adminHeroPreview${idx}`);
  if (!box) return;
  const slide = currentHeroBgSlides[idx] || { type: 'default', url: '' };
  const defaults = ['Nền mặc định (Vàng)', 'Nền mặc định (Xanh Navy)', 'Nền mặc định (San hô)', 'Nền mặc định (Ngọc lam)'];

  if (!slide.url || slide.type === 'default') {
    box.innerHTML = `<span>${defaults[idx] || 'Nền mặc định'}</span>`;
    return;
  }

  const mType = detectHeroMediaType(slide.url, slide.type);
  if (mType === 'video') {
    box.innerHTML = `<video src="${escapeHtml(slide.url)}" autoplay muted loop playsinline></video><span class="admin-slide-preview-tag">VIDEO LẶP</span>`;
  } else {
    box.innerHTML = `<img src="${escapeHtml(slide.url)}" alt="Slide ${idx + 1}"><span class="admin-slide-preview-tag">ẢNH / LIVE</span>`;
  }
}

function handleAdminHeroUrlInput(idx, event) {
  const url = (event.target.value || '').trim();
  if (!url) {
    currentHeroBgSlides[idx] = { type: 'default', url: '' };
  } else {
    currentHeroBgSlides[idx] = { type: detectHeroMediaType(url), url };
  }
  renderAdminHeroSlidePreview(idx);
}

function handleAdminHeroFileSelect(idx, event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  if (file.type.startsWith('video/')) {
    if (file.size > 720 * 1024) {
      showToast('Video/Live Photo quá nặng (>700KB). Hãy upload lên cloud và dán URL trực tiếp vào ô bên cạnh!', 'danger');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      currentHeroBgSlides[idx] = { type: 'video', url: e.target.result };
      const urlInput = document.getElementById(`adminHeroUrl${idx}`);
      if (urlInput) urlInput.value = '';
      renderAdminHeroSlidePreview(idx);
      showToast(`Đã nạp video lặp cho Slide ${idx + 1}. Nhớ bấm "Lưu nền Hero"!`);
    };
    reader.readAsDataURL(file);
    return;
  }

  if (file.type === 'image/gif') {
    if (file.size <= 750 * 1024) {
      const reader = new FileReader();
      reader.onload = (e) => {
        currentHeroBgSlides[idx] = { type: 'image', url: e.target.result };
        const urlInput = document.getElementById(`adminHeroUrl${idx}`);
        if (urlInput) urlInput.value = '';
        renderAdminHeroSlidePreview(idx);
        showToast(`Đã nạp GIF động cho Slide ${idx + 1}. Nhớ bấm "Lưu nền Hero"!`);
      };
      reader.readAsDataURL(file);
      event.target.value = '';
      return;
    }
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    openImageCropper({
      src: e.target.result,
      targetType: 'hero',
      slideIndex: idx,
      ratio: '16:9',
      outW: 1600,
      outH: 900,
      title: `Cắt & chỉnh nền Slide ${idx + 1}`
    });
  };
  reader.readAsDataURL(file);
  event.target.value = '';
}

function openHeroSlideCropper(idx) {
  const slide = currentHeroBgSlides[idx];
  if (!slide || !slide.url || slide.type === 'default') {
    showToast(`Slide ${idx + 1} đang dùng nền mặc định. Hãy chọn ảnh từ máy trước khi cắt!`, 'danger');
    return;
  }
  if (detectHeroMediaType(slide.url, slide.type) === 'video') {
    showToast('Video không hỗ trợ cắt bằng trình ảnh tĩnh.', 'danger');
    return;
  }
  openImageCropper({
    src: slide.url,
    targetType: 'hero',
    slideIndex: idx,
    ratio: '16:9',
    outW: 1600,
    outH: 900,
    title: `Cắt & chỉnh nền Slide ${idx + 1}`
  });
}

function clearAdminHeroSlide(idx) {
  currentHeroBgSlides[idx] = { type: 'default', url: '' };
  const urlInput = document.getElementById(`adminHeroUrl${idx}`);
  if (urlInput) urlInput.value = '';
  renderAdminHeroSlidePreview(idx);
}

async function saveHeroBgConfig() {
  const payload = {
    slides: currentHeroBgSlides.map(s => ({ type: s.type || 'default', url: s.url || '' })),
    updatedAt: Date.now()
  };

  try {
    localStorage.setItem('english_master_hero_bg_config', JSON.stringify(payload));
  } catch(e) {
    showToast('Dữ liệu quá lớn cho bộ nhớ trình duyệt, hãy dùng URL trực tiếp cho file nặng!', 'danger');
    return;
  }

  let savedToFirestore = false;
  if (db) {
    try {
      await Promise.all([
        db.collection('system').doc('hero_backgrounds').set(payload, { merge: true }),
        db.collection('settings').doc('hero_backgrounds').set(payload, { merge: true })
      ]);
      savedToFirestore = true;
    } catch(e) {
      console.error('Firestore saveHeroBgConfig error:', e);
      showToast('Lỗi lưu lên Firestore (có thể file vượt quá 1MB): ' + (e.message || e), 'danger');
    }
  }

  try {
    if ('BroadcastChannel' in window) {
      new BroadcastChannel('english_master_realtime_sync').postMessage({ type: 'HERO_BG_UPDATED', data: payload });
    }
  } catch(e) {}

  if (savedToFirestore) {
    showToast('Đã lưu & đồng bộ nền Hero Banner lên toàn bộ trang chủ!');
  } else {
    showToast('Đã lưu cấu hình nền Hero vào bộ nhớ máy!');
  }
}

async function resetHeroBgConfig() {
  if (!confirm('Khôi phục toàn bộ nền 4 slide Hero về mặc định?')) return;
  currentHeroBgSlides = JSON.parse(JSON.stringify(DEFAULT_HERO_BG_CONFIG.slides));
  [0, 1, 2, 3].forEach(i => clearAdminHeroSlide(i));
  await saveHeroBgConfig();
}

/* ==========================================================================
   9. Interactive Image Cropper & Resizer (Hero Slides & Founder Photo)
   ========================================================================== */
const cropperState = {
  img: null,
  targetType: 'hero',
  slideIndex: 0,
  ratioKey: '16:9',
  outW: 1600,
  outH: 900,
  quality: 0.85,
  zoom: 1,
  rotation: 0,
  flipX: 1,
  offsetX: 0,
  offsetY: 0,
  dragging: false,
  lastX: 0,
  lastY: 0,
  eventsBound: false
};

const CROPPER_RATIOS = {
  '16:9': { w: 16, h: 9, presetW: 1600, presetH: 900 },
  '21:9': { w: 21, h: 9, presetW: 1680, presetH: 720 },
  '16:10': { w: 16, h: 10, presetW: 1440, presetH: 900 },
  '4:3': { w: 4, h: 3, presetW: 1200, presetH: 900 },
  '1:1': { w: 1, h: 1, presetW: 500, presetH: 500 },
  'custom': null
};

function openImageCropper({ src, targetType = 'hero', slideIndex = 0, ratio = '16:9', outW = 1600, outH = 900, title = 'Chỉnh sửa & Cắt ảnh' }) {
  const modal = document.getElementById('imageCropperModal');
  if (!modal) return;

  const img = new Image();
  if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
  img.onload = () => {
    cropperState.img = img;
    cropperState.targetType = targetType;
    cropperState.slideIndex = slideIndex;
    cropperState.ratioKey = ratio;
    cropperState.outW = outW;
    cropperState.outH = outH;
    cropperState.quality = 0.85;
    cropperState.rotation = 0;
    cropperState.flipX = 1;
    cropperState.offsetX = 0;
    cropperState.offsetY = 0;

    const titleEl = document.getElementById('cropperModalTitle');
    if (titleEl) titleEl.textContent = title;
    const wEl = document.getElementById('cropperOutW');
    const hEl = document.getElementById('cropperOutH');
    if (wEl) wEl.value = outW;
    if (hEl) hEl.value = outH;
    const qRange = document.getElementById('cropperQualityRange');
    const qVal = document.getElementById('cropperQualityVal');
    if (qRange) qRange.value = 0.85;
    if (qVal) qVal.textContent = '85%';

    syncCropperRatioPills();
    fitImageToCropBox();
    bindCropperCanvasEvents();
    modal.classList.add('active');
    renderImageCropper();
  };
  img.onerror = () => {
    showToast('Không thể tải ảnh này để cắt (có thể do chặn CORS từ link ngoài). Hãy tải ảnh về máy rồi chọn trực tiếp!', 'danger');
  };
  img.src = src;
}

function closeImageCropper() {
  const modal = document.getElementById('imageCropperModal');
  if (modal) modal.classList.remove('active');
  cropperState.dragging = false;
}

function getCropBoxRect(canvas) {
  const pad = 22;
  const availW = canvas.width - pad * 2;
  const availH = canvas.height - pad * 2;
  const targetRatio = Math.max(0.2, (cropperState.outW || 1600) / Math.max(1, cropperState.outH || 900));
  let boxW = availW;
  let boxH = boxW / targetRatio;
  if (boxH > availH) {
    boxH = availH;
    boxW = boxH * targetRatio;
  }
  return {
    x: (canvas.width - boxW) / 2,
    y: (canvas.height - boxH) / 2,
    w: boxW,
    h: boxH
  };
}

function fitImageToCropBox() {
  const canvas = document.getElementById('cropperCanvas');
  if (!canvas || !cropperState.img) return;
  const box = getCropBoxRect(canvas);
  const rotRad = Math.abs(cropperState.rotation % 180) === 90;
  const imgW = rotRad ? cropperState.img.height : cropperState.img.width;
  const imgH = rotRad ? cropperState.img.width : cropperState.img.height;
  const coverScale = Math.max(box.w / imgW, box.h / imgH);
  cropperState.zoom = Number(Math.max(0.4, Math.min(3.5, coverScale)).toFixed(2));
  cropperState.offsetX = 0;
  cropperState.offsetY = 0;

  const zoomRange = document.getElementById('cropperZoomRange');
  const zoomVal = document.getElementById('cropperZoomVal');
  if (zoomRange) zoomRange.value = cropperState.zoom;
  if (zoomVal) zoomVal.textContent = `${cropperState.zoom.toFixed(2)}x`;
}

function renderImageCropper() {
  const canvas = document.getElementById('cropperCanvas');
  if (!canvas || !cropperState.img) return;
  const ctx = canvas.getContext('2d');
  const cw = canvas.width;
  const ch = canvas.height;
  const box = getCropBoxRect(canvas);

  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#071A33';
  ctx.fillRect(0, 0, cw, ch);

  ctx.save();
  ctx.translate(cw / 2 + cropperState.offsetX, ch / 2 + cropperState.offsetY);
  ctx.rotate((cropperState.rotation * Math.PI) / 180);
  ctx.scale(cropperState.zoom * cropperState.flipX, cropperState.zoom);
  ctx.drawImage(cropperState.img, -cropperState.img.width / 2, -cropperState.img.height / 2);
  ctx.restore();

  // Dim outside crop box
  ctx.fillStyle = 'rgba(4, 15, 30, 0.65)';
  ctx.fillRect(0, 0, cw, box.y);
  ctx.fillRect(0, box.y + box.h, cw, ch - (box.y + box.h));
  ctx.fillRect(0, box.y, box.x, box.h);
  ctx.fillRect(box.x + box.w, box.y, cw - (box.x + box.w), box.h);

  // Rule-of-thirds gridlines
  ctx.strokeStyle = 'rgba(255, 253, 245, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i <= 2; i++) {
    const gx = box.x + (box.w * i) / 3;
    const gy = box.y + (box.h * i) / 3;
    ctx.moveTo(gx, box.y);
    ctx.lineTo(gx, box.y + box.h);
    ctx.moveTo(box.x, gy);
    ctx.lineTo(box.x + box.w, gy);
  }
  ctx.stroke();

  // Crop frame border
  ctx.strokeStyle = '#FFC72C';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(box.x, box.y, box.w, box.h);

  const metaBadge = document.getElementById('cropperMetaBadge');
  if (metaBadge) {
    metaBadge.textContent = `${cropperState.outW} × ${cropperState.outH} px`;
  }
}

function bindCropperCanvasEvents() {
  if (cropperState.eventsBound) return;
  const canvas = document.getElementById('cropperCanvas');
  if (!canvas) return;
  cropperState.eventsBound = true;

  const getPt = (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  canvas.addEventListener('pointerdown', (e) => {
    cropperState.dragging = true;
    const pt = getPt(e);
    cropperState.lastX = pt.x;
    cropperState.lastY = pt.y;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!cropperState.dragging) return;
    const pt = getPt(e);
    cropperState.offsetX += pt.x - cropperState.lastX;
    cropperState.offsetY += pt.y - cropperState.lastY;
    cropperState.lastX = pt.x;
    cropperState.lastY = pt.y;
    renderImageCropper();
  });

  const endDrag = () => { cropperState.dragging = false; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    const nextZoom = Math.max(0.4, Math.min(3.5, cropperState.zoom + delta));
    handleCropperZoomInput(nextZoom);
  }, { passive: false });
}

function handleCropperZoomInput(val) {
  cropperState.zoom = Math.max(0.4, Math.min(3.5, parseFloat(val) || 1));
  const zoomRange = document.getElementById('cropperZoomRange');
  const zoomVal = document.getElementById('cropperZoomVal');
  if (zoomRange) zoomRange.value = cropperState.zoom;
  if (zoomVal) zoomVal.textContent = `${cropperState.zoom.toFixed(2)}x`;
  renderImageCropper();
}

function rotateImageCropper(deg) {
  cropperState.rotation = (cropperState.rotation + deg + 360) % 360;
  fitImageToCropBox();
  renderImageCropper();
}

function flipImageCropper() {
  cropperState.flipX *= -1;
  renderImageCropper();
}

function resetImageCropper() {
  cropperState.rotation = 0;
  cropperState.flipX = 1;
  fitImageToCropBox();
  renderImageCropper();
}

function syncCropperRatioPills() {
  document.querySelectorAll('#cropperRatioPills .cropper-pill-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.ratio === cropperState.ratioKey);
  });
}

function setCropperRatio(key) {
  cropperState.ratioKey = key;
  syncCropperRatioPills();
  const preset = CROPPER_RATIOS[key];
  if (preset) {
    cropperState.outW = cropperState.targetType === 'founder' && key === '1:1' ? 500 : preset.presetW;
    cropperState.outH = cropperState.targetType === 'founder' && key === '1:1' ? 500 : preset.presetH;
    const wEl = document.getElementById('cropperOutW');
    const hEl = document.getElementById('cropperOutH');
    if (wEl) wEl.value = cropperState.outW;
    if (hEl) hEl.value = cropperState.outH;
  }
  fitImageToCropBox();
  renderImageCropper();
}

function handleCropperDimChange(changed) {
  const wEl = document.getElementById('cropperOutW');
  const hEl = document.getElementById('cropperOutH');
  let w = Math.max(120, Math.min(2400, parseInt(wEl?.value, 10) || 1200));
  let h = Math.max(120, Math.min(2400, parseInt(hEl?.value, 10) || 675));

  const preset = CROPPER_RATIOS[cropperState.ratioKey];
  if (preset) {
    if (changed === 'w') {
      h = Math.max(120, Math.min(2400, Math.round((w * preset.h) / preset.w)));
      if (hEl) hEl.value = h;
    } else {
      w = Math.max(120, Math.min(2400, Math.round((h * preset.w) / preset.h)));
      if (wEl) wEl.value = w;
    }
  }
  cropperState.outW = w;
  cropperState.outH = h;
  renderImageCropper();
}

function handleCropperQualityInput(val) {
  cropperState.quality = Math.max(0.55, Math.min(0.95, parseFloat(val) || 0.85));
  const qVal = document.getElementById('cropperQualityVal');
  if (qVal) qVal.textContent = `${Math.round(cropperState.quality * 100)}%`;
}

function applyCroppedImage() {
  const stageCanvas = document.getElementById('cropperCanvas');
  if (!stageCanvas || !cropperState.img) return;

  const box = getCropBoxRect(stageCanvas);
  const outW = Math.max(120, Math.min(2400, cropperState.outW || 1600));
  const outH = Math.max(120, Math.min(2400, cropperState.outH || 900));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d');

  // Fill navy/white background for transparent PNGs or zoomed-out borders
  ctx.fillStyle = cropperState.targetType === 'founder' ? '#FFFFFF' : '#0B2A52';
  ctx.fillRect(0, 0, outW, outH);

  const scaleToOut = outW / box.w;
  const centerXInStage = stageCanvas.width / 2 + cropperState.offsetX - box.x;
  const centerYInStage = stageCanvas.height / 2 + cropperState.offsetY - box.y;

  ctx.save();
  ctx.translate(centerXInStage * scaleToOut, centerYInStage * scaleToOut);
  ctx.rotate((cropperState.rotation * Math.PI) / 180);
  ctx.scale(cropperState.zoom * scaleToOut * cropperState.flipX, cropperState.zoom * scaleToOut);
  ctx.drawImage(cropperState.img, -cropperState.img.width / 2, -cropperState.img.height / 2);
  ctx.restore();

  let q = cropperState.quality;
  let dataUrl = '';
  try {
    dataUrl = outCanvas.toDataURL('image/jpeg', q);
    while (dataUrl.length > 680 * 1024 && q > 0.5) {
      q -= 0.08;
      dataUrl = outCanvas.toDataURL('image/jpeg', q);
    }
  } catch (err) {
    showToast('Không thể xuất ảnh từ nguồn ngoài do CORS. Hãy tải ảnh về máy rồi chọn trực tiếp!', 'danger');
    return;
  }

  const approxKb = Math.round((dataUrl.length * 3) / 4 / 1024);

  if (cropperState.targetType === 'founder') {
    currentFounderPhotoBase64 = dataUrl;
    currentFounderPhoto = dataUrl;
    const photoPreview = document.getElementById('adminFounderPhotoPreview');
    if (photoPreview) photoPreview.src = dataUrl;
    const photoUrlInput = document.getElementById('adminFounderPhotoUrlInput');
    if (photoUrlInput) photoUrlInput.value = '';
    closeImageCropper();
    showToast(`Đã cắt ảnh Tác giả (${outW}×${outH}px · ~${approxKb}KB). Nhớ bấm "Lưu Thay Đổi"!`);
    return;
  }

  const idx = cropperState.slideIndex;
  currentHeroBgSlides[idx] = { type: 'image', url: dataUrl };
  const urlInput = document.getElementById(`adminHeroUrl${idx}`);
  if (urlInput) urlInput.value = '';
  renderAdminHeroSlidePreview(idx);
  closeImageCropper();
  showToast(`Đã cắt nền Slide ${idx + 1} (${outW}×${outH}px · ~${approxKb}KB). Nhớ bấm "Lưu nền Hero"!`);
}
