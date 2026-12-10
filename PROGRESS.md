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

## Phase 4 — Design system dịu mắt & Font — ✅ XONG
- [x] Đổi token màu `:root` (Light giấy ấm `#F7F5F0/#FFFDF8/#F0EDE6/#1F2933/#1E3A5F/#F2B544/#2F7D6D/#C2453D`) và `[data-theme="dark"]` (Dark xám than `#16181D/#1F2229/#272B33/#E4E0D6/#8FB3E0/#E8B04B/#5FB8A5/#E5736B`), giữ nguyên toàn bộ tên biến cũ
- [x] `.auth-showcase` chuyển sang dùng `var(--yellow)` & `#1F2933`; shadow mềm (`0 1px 2px rgb(0 0 0/.06), 0 4px 12px rgb(0 0 0/.06)`); radius thống nhất `12px` card / `10px` input; `.passage-box` thêm `max-width: 68ch`
- [x] Tối ưu Google Fonts: chỉ tải `Be Vietnam Pro:wght@400;600;700` (bỏ `@import` trùng trong `styles.css`, bỏ `JetBrains Mono` ở `login.html`)
- [x] Kiểm tra tương phản WCAG AA (16/16 cặp **PASS ≥ 4.5:1**):
  - Light: `text-1/bg` 13.54:1, `text-1/surface` 14.51:1, `muted/bg` 5.50:1, `primary/surface` 11.32:1, `danger/surface` 4.90:1, `teal/surface` 4.83:1, `showcase/yellow` 8.06:1
  - Dark: `text-1/bg` 13.47:1, `text-1/surface` 12.08:1, `muted/bg` 7.43:1, `primary/surface` 7.35:1, `danger/surface` 5.30:1, `teal/surface` 6.74:1, `showcase/yellow` 7.55:1

## Phase 5 — Tối ưu hiệu năng FE & BE — ✅ XONG
- [x] Frontend: bỏ Font Awesome ở `login.html` (inline SVG), `defer` cho Firebase SDK trên cả `login.html` / `index.html` / `admin.html`, thêm `loading="lazy"` + `width`/`height` cho ảnh founder, thêm `.limit()` cho toàn bộ `onSnapshot` collection lớn (`app.js` & `admin.js`), **xóa bỏ `BUILTIN_GEMINI_KEY` cứng khỏi client `app.js`**
- [ ] `[PENDING-MANUAL]` Chuyển `founder.jpg` (661 KB) → `founder.webp` ≤ 120 KB (thiếu `cwebp` và Pillow lỗi slot trên Python 3.15 alpha)
- [x] Backend (cập nhật đồng bộ cả `api/` và `netlify/functions/`):
  - Khởi tạo `firebase-admin` 1 lần ngoài handler (module-level cache)
  - Bắt buộc verify Firebase ID token trong `ai-chat`, `generate-lesson`, `manage-user`
  - Rate limit 30 lượt/ngày/uid qua transaction tại `rate_limits/{uid_yyyymmdd}` (chặn client bằng `firestore.rules`)
  - CORS dùng `process.env.ALLOWED_ORIGIN` (bỏ `*`)
  - Trả lỗi tiếng Việt chung, không lộ `verifyErr.message` hay stack trace
  - `delete-user` xóa đồng bộ cả `users/{uid}`, `usernames/{u}`, `public_profiles/{uid}`
- [ ] `[PENDING-MANUAL]` Thêm biến môi trường `ALLOWED_ORIGIN` trên Vercel/Netlify và chốt host thật để xóa thư mục trùng (`api/` hoặc `netlify/functions/`)

## Phase 6 — Kiểm thử & bàn giao — ✅ HOÀN TẤT PHẦN TỰ ĐỘNG (`[PENDING-MANUAL]` cho test live trên Chrome & rules deploy)
- [x] `node --check` toàn bộ 10 file JS (`app.js`, `admin.js`, `login.html` inline script, `scripts/migrate-usernames.mjs`, `api/*`, `netlify/functions/*`): **PASS**
- [x] `http://localhost:3000/` (`index.html`, `login.html`, `admin.html`, `styles.css`, `app.js`, `admin.js`): **HTTP 200**
- [x] Kiểm tra tương phản màu WCAG AA (16/16 cặp Light & Dark): **PASS ≥ 4.5:1**
- [ ] `[PENDING-MANUAL]` Test trực tiếp trên Chrome (kịch bản 1–11 & Lighthouse): trình duyệt Chrome trên máy chưa bật `DevToolsActivePort` (`chrome://inspect/#remote-debugging`) nên browser subagent không kết nối được; các bài test quyền Firestore (#8, #9) cũng cần deploy `firestore.rules` lên Firebase Console trước.

## Danh sách `[PENDING-MANUAL]` cần anh Kha thao tác
1. **Deploy `firestore.rules` lên Firebase Console:** Cài `npm i -g firebase-tools` → `firebase login` → `firebase deploy --only firestore:rules` (hoặc dán nội dung file `firestore.rules` vào Firebase Console → Firestore Database → Rules → Publish).
2. **Chạy migration dữ liệu cũ (`scripts/migrate-usernames.mjs`):** Xuất file Service Account JSON từ Firebase Console → chạy `$env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\serviceAccount.json"; node scripts/migrate-usernames.mjs`.
3. **Firebase Console → Authentication → Settings:** Giữ **One account per email address** và bật **Email Enumeration Protection**.
4. **Biến môi trường trên Vercel/Netlify:** Thêm `ALLOWED_ORIGIN` (ví dụ `https://masterbrainenglish.netlify.app`), `GEMINI_API_KEY`, và `FIREBASE_SERVICE_ACCOUNT`.
5. **Chốt host đang chạy thật (Vercel hay Netlify):** Báo lại để xóa bản serverless trùng (`api/` hoặc `netlify/functions/`).
6. **Nén `founder.jpg` → `founder.webp` (≤ 120 KB):** Chạy `npx sharp-cli -i founder.jpg -o founder.webp resize 600` (hoặc cài `cwebp`), rồi đổi `src="founder.webp"` ở `index.html` & `admin.html`.
7. **Duyệt & merge PR branch `fix/auth-hardening` → `main`** trên GitHub sau khi test trực tiếp trên `http://localhost:3000/login.html`.
