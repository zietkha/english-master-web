# PROGRESS — AUTH-FIX-PLAN (`fix/auth-hardening`)

## Phase 0 — Kiểm tra công cụ
- Branch: `fix/auth-hardening` (tạo từ `main` `45e8aa0`)
- Công cụ:
  - `node`: `v24.22.0` ✅
  - `npm`: `11.19.1` ✅
  - `git`: `2.53.0.windows.2` ✅
  - `python`: `3.15.0a7` ✅
  - `firebase`: ❌ chưa cài (`[PENDING-MANUAL]` cho `firebase deploy --only firestore:rules`)
  - `cwebp`: ❌ chưa cài (`[PENDING-MANUAL]` nếu không chuyển WebP được ở Phase 5)
- Host sản phẩm: chưa chốt Vercel hay Netlify → tạm thời đồng bộ sửa cả `api/` và `netlify/functions/`.

## Phase 1 — Bảo mật Firestore (🔴 #1 #2 #3 #6 #7) — ✅ XONG
- [x] 1.1 Cập nhật `firestore.rules` (chặn dump `users`, khóa `role/status/email/username/createdAt`, giới hạn `xp <= 100`, `streak <= 1`, thêm `usernames`, `public_profiles`, khóa `login_logs` đọc chỉ Admin, khóa `rate_limits` phía client)
- [x] 1.2 Cập nhật `app.js` & `login.html` (`public_profiles` cho BXH, `batch` ghi `users` + `public_profiles`, `usernames/{u}` lookup, bỏ user tự ghi `role/status`, xóa hàm `addXp` trùng lặp ở `app.js`)
- [x] 1.3 Tạo `scripts/migrate-usernames.mjs` (`[PENDING-MANUAL]` chạy cần `GOOGLE_APPLICATION_CREDENTIALS`)
- [ ] 1.4 Deploy rules (`[PENDING-MANUAL]` do thiếu `firebase` CLI — dán `firestore.rules` vào Firebase Console → Firestore → Rules)

## Phase 2 — Lỗi logic đăng nhập/đăng ký (🔴 #4 #5, 🟠 #8–#21) — ✅ XONG
- [x] #4 #5: Đọc đủ `xp/streak/badges/bookmarks/name/role` từ `users`, `setSecureSession` dùng `??`, `addXp` chỉ ghi Firestore sau khi `state.userSynced === true`, dời `lastLoginAt` xuống sau kiểm tra `suspended`
- [x] #8: Bọc `<form novalidate>` + `type="submit"` cho cả Đăng nhập, Đăng ký và Quên mật khẩu (phím Enter hoạt động)
- [x] #9 #10: Đăng ký kiểm tra `usernames/{u}` sớm → `createUserWithEmailAndPassword` → batch `users/usernames/public_profiles` → rollback `cred.user.delete()` nếu batch lỗi
- [x] #11 #12 #13: Label/regex email chuẩn, Google không ghi đè tên user cũ, thông báo liên kết khi trùng email password
- [x] #14 #15 #16 #17: Quên MK nhận username/email + disable nút + thông báo chung; gộp lỗi đăng nhập; map `AUTH_ERR` + `authMsg` không lộ `err.message` thô; mật khẩu ≥8 ký tự gồm chữ & số (cả signup và force-password-change)
- [x] #18 #19 #20 #21: `getRedirectResult` báo lỗi đúng panel; thống nhất thưởng 100 XP cả 2 cách đăng ký; `onAuthStateChanged` tự về `index.html`; xóa `recordUserLocally` & bỏ lưu `english_master_registered_users_list` / `english_master_live_logs` ở `login.html` và `admin.js`
- [ ] `[PENDING-MANUAL]` Firebase Console: bật **Email Enumeration Protection** và giữ **One account per email address** (#13)

## Phase 3 — UI/UX & Accessibility trang auth — ✅ XONG
- [x] Tabs chuẩn ARIA (`role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`, `role="tabpanel"`) + phím ←/→ đổi tab
- [x] Semantic `<button class="link-btn">` cho Quên mật khẩu, `<a href="index.html">` cho logo, bỏ `#tabHighlight`, ẩn footer trùng trên desktop
- [x] Nút 👁 hiện/ẩn mật khẩu (inline SVG, `aria-label`) + thanh độ mạnh mật khẩu 3 mức (Yếu / Vừa / Mạnh)
- [x] Lỗi riêng từng ô (`<small class="field-error">` + `aria-describedby` + `aria-invalid="true"`), dấu `*` bắt buộc, validate on-blur & live cho username/confirm password
- [x] Modal A11y (`role="dialog"`, `aria-modal="true"`, đóng bằng ESC + click nền, focus input đầu & trả focus khi đóng)
- [x] Loading spinner + `aria-busy` không nhảy layout; touch target ≥44px; input `font-size: 16px`
- [x] Chống nháy trang `index.html`: `<html class="auth-pending">` + `.auth-pending body{visibility:hidden}` + bỏ delay 1200ms (kèm safety timeout 3s)
- [x] `login.html`: bỏ Font Awesome (dùng inline SVG), thêm `defer` cho Firebase SDK, bọc `DOMContentLoaded`

## Phase 4 — Design system dịu mắt & Font
- [ ] Cập nhật token màu `:root` & `[data-theme="dark"]`, `.auth-showcase`, contrast ratio audit, shadow/radius mềm, tối ưu Google Fonts

## Phase 5 — Tối ưu hiệu năng FE & BE
- [ ] Inline SVG ở `login.html`, `defer` Firebase scripts, `founder.jpg` WebP check, dọn `localStorage` cũ, thêm `limit()` cho `onSnapshot`
- [ ] Hardening `api/` & `netlify/functions/` (verify ID token, `rate_limits/{uid_yyyymmdd}`, `ALLOWED_ORIGIN`, cached `firebase-admin`, generic errors, check no client Gemini key)

## Phase 6 — Kiểm thử & bàn giao
- [ ] Kiểm thử các kịch bản trên `localhost:3000` & báo cáo PR branch
