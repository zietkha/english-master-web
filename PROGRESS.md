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

## Phase 1 — Bảo mật Firestore (🔴 #1 #2 #3 #6 #7)
- [ ] 1.1 Cập nhật `firestore.rules`
- [ ] 1.2 Cập nhật `app.js`, `login.html`, `admin.js` khớp rules (`public_profiles`, `usernames`, batch XP/streak, bỏ user tự ghi `role`/`status`, `login_logs` chỉ ghi sau khi đăng nhập)
- [ ] 1.3 Tạo `scripts/migrate-usernames.mjs` (`[PENDING-MANUAL]` chạy cần service account)
- [ ] 1.4 Deploy rules (`[PENDING-MANUAL]` do thiếu `firebase` CLI)

## Phase 2 — Lỗi logic đăng nhập/đăng ký (🔴 #4 #5, 🟠 #8–#21)
- [ ] #4 #5 #8 #9 #10 #11 #12 #13 #14 #15 #16 #17 #18 #19 #20 #21

## Phase 3 — UI/UX & Accessibility trang auth
- [ ] Tabs ARIA + keyboard ←/→, semantic buttons/links, password toggle SVG, password strength meter, per-field errors + on-blur/live validation, required `*`, modal ESC/backdrop/focus, button loading `aria-busy`, `.auth-pending`, touch targets 44px & 16px inputs

## Phase 4 — Design system dịu mắt & Font
- [ ] Cập nhật token màu `:root` & `[data-theme="dark"]`, `.auth-showcase`, contrast ratio audit, shadow/radius mềm, tối ưu Google Fonts

## Phase 5 — Tối ưu hiệu năng FE & BE
- [ ] Inline SVG ở `login.html`, `defer` Firebase scripts, `founder.jpg` WebP check, dọn `localStorage` cũ, thêm `limit()` cho `onSnapshot`
- [ ] Hardening `api/` & `netlify/functions/` (verify ID token, `rate_limits/{uid_yyyymmdd}`, `ALLOWED_ORIGIN`, cached `firebase-admin`, generic errors, check no client Gemini key)

## Phase 6 — Kiểm thử & bàn giao
- [ ] Kiểm thử các kịch bản trên `localhost:3000` & báo cáo PR branch
