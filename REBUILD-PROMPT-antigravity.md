# TASK: Rebuild the UI of `english-master-web` from scratch (new design, same logic)

Role: senior frontend engineer + UI designer. Vanilla HTML/CSS/JS, no build step.
Goal: brand-new look (colors, background, layout, hero intro). Zero behavior regressions.
Output language of UI copy: Vietnamese. Keep instructions below as-is.

---

## 0. HARD RULES

1. **DO NOT edit:** `app.js`, `admin.js`, `curriculum.js`, `firestore.rules`, `api/**`, `netlify/**`, `_redirects`, `vercel.json`, `netlify.toml`, Firebase config. If a JS change is truly unavoidable, make the smallest change and list it at the end.
2. **REWRITE from scratch:** `styles.css`, `index.html`, `login.html`. Restyle `admin.html` through the new tokens only (low priority, markup unchanged).
3. **Keep every contract the JS depends on:** all `id`, `name`, `data-*`, inline `onclick`, and every class that JS reads, toggles, or injects (see Phase 1).
4. Keep: `#view-*` views, `.app-view` / `.active` switching, `#nav*` and `#bnav-*` ids, hash routing, theme toggle via `[data-theme="dark"]`, responsive 360px → desktop.
5. No frameworks or libraries. Only Google Fonts allowed externally. No raster images needed: use CSS/SVG.
6. No invented numbers, titles, or claims. Stats come from the existing Firestore-backed ids (`statUsersText`, `statLessonsText`, `statTracksText`) with the existing loading/fallback text.
7. Copy tone: short, concrete, friendly. Banned words: "hàng đầu", "hiện đại", "sức mạnh của AI", "vượt trội", "unlock". Author is an IT student at HUTECH, not a company.

## TOKEN RULES (for the agent)

- Never read `app.js` or old `styles.css` in full. Use `grep -n`, `grep -o`, and `sed -n 'a,bp'` ranges only.
- The old `styles.css` is replaced, not patched. Do not read it beyond `grep` for class names.
- Work in the phases below. After each phase print **≤ 5 lines** (files changed + check result). No re-printing of files, no long explanations.
- Write large files in chunks of ≤ 300 lines.
- Verify with shell scripts (grep/diff/node), not by reading files back.
- Browser screenshots: only in the final phase, 3 widths × light/dark max.

---

## PHASE 1: CONTRACT (no design yet)

Run and save:

```bash
grep -ohE "getElementById\(['\"][^'\"]+['\"]\)" app.js admin.js | sed -E "s/.*\(['\"]([^'\"]+).*/\1/" | sort -u > ids.txt
grep -ohE "class(Name)?=\\\\?[\"'][^\"']+[\"']" app.js admin.js | grep -oE "[\"'][^\"']+[\"']$" | tr -d "\"'\\\\" | tr ' ' '\n' | sort -u > classes.txt
grep -ohE "classList\.(add|remove|toggle|contains)\(['\"][^'\"]+" app.js admin.js | sed -E "s/.*\(['\"]//" | sort -u >> classes.txt
grep -ohE "querySelector(All)?\(['\"][^'\"]+" app.js admin.js | sed -E "s/.*\(['\"]//" | sort -u > selectors.txt
```

- `ids.txt` = ids that must exist in the new HTML (some are injected by JS: mark those and skip).
- `classes.txt` = classes JS injects into templates (lesson cards, leaderboard rows, modals, toasts, flashcards, quiz). **Every one must be styled in the new CSS.**
- Output a 3-line summary: counts only.

## PHASE 2: DESIGN SYSTEM (`styles.css`, part 1)

Keep all existing `:root` token **names**; change **values**. Add new tokens. Style identity: **"playful sticker"**: 2px navy borders, hard offset shadows, big friendly radii, bold type. Orderly: one grid, one border style, one radius scale.

### Palette (replace ALL old zinc / emerald / cobalt values)

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#FFF8E7` | `#071A33` |
| `--surface` | `#FFFFFF` | `#0D2A4F` |
| `--surface-2` | `#FFEFC2` | `#123562` |
| `--surface-3` | `#FFE19A` | `#1A4478` |
| `--border` / `--border-hover` | `#0B2A52` | `rgba(255,253,245,.22)` / `rgba(255,253,245,.45)` |
| `--text-1` | `#0B2A52` | `#FFFDF5` |
| `--text-2` | `#2F4B73` | `#D5DEEC` |
| `--text-3` | `#5E7391` | `#98A9C4` |
| `--blue` (primary action) | `#0B3A6E` | `#FFC72C` |
| `--blue-hover` | `#0B2A52` | `#FFD65C` |
| `--blue-light/mid/border` | primary at 8% / 16% / 30% alpha | same on yellow |
| NEW `--yellow` | `#FFC72C` | `#FFC72C` |
| NEW `--coral` | `#FF6B57` | `#FF8A79` |
| NEW `--teal` | `#19A58B` | `#34C4A8` |
| `--accent-purple` (IELTS tag) | `#1D5FB4` | `#6FA8FF` |
| `--accent-teal` (Tiểu học tag) | `#FF6B57` | `#FF8A79` |
| `--success` | `#19A58B` | `#34C4A8` |
| `--danger` | `#D7263D` | `#FF6B7A` |
| `--warning` | `#E8A100` | `#FFC72C` |

- Primary button: light = navy bg + cream text; dark = yellow bg + navy text. Secondary: surface bg + 2px `--border`.
- Contrast: body text ≥ 4.5:1 on its background (use navy text on yellow, coral, and teal; never cream on coral/teal).
- Radii: `--r-sm 10px`, `--r-md 16px`, `--r-lg 24px`, `--r-full 9999px`. Cards use `--r-md`, big hero cards `--r-lg`, buttons `--r-full`.
- Shadows: `--shadow-sm: 3px 3px 0 var(--border)`, `--shadow-md: 5px 5px 0 var(--border)`. Dark mode uses `rgba(0,0,0,.45)`. Remove all blurred glass shadows and `backdrop-filter` except sticky header and modals.
- Fonts: Be Vietnam Pro (400/600/800/900) for everything; JetBrains Mono only for small tags/code. Scale: h1 `clamp(32px,5vw,68px)` weight 900, h2 `clamp(26px,3.4vw,40px)` weight 800, body 16px/1.6.
- Background: `body` = `--bg` plus a fixed dotted pattern `radial-gradient(var(--border) 1px, transparent 1.5px)` at 28px spacing and 8% opacity. Page sections alternate: cream, yellow band, navy band, to create rhythm.
- Layout system: container `max-width:1200px`, side padding `clamp(20px,5vw,48px)`, 12-col grid, gap 24px, section vertical padding `clamp(56px,8vw,96px)`.
- Motion: one easing `cubic-bezier(.2,.8,.2,1)`. Respect `prefers-reduced-motion`. Max 5 `@keyframes` total.
- Cover every class in `classes.txt` and every component: header, nav, bottom-nav, buttons, inputs, tabs, cards, lesson list, quiz, flashcard, leaderboard rows, profile, modal, toast, loader, badges.

## PHASE 3: SHELL (`index.html` header / nav / footer)

- Sticky header: solid `--bg`, 2px bottom border, logo (use `favicon.svg`, recolor it to navy + yellow), `#nav*` links, theme toggle, login/profile area. Keep all existing ids.
- Mobile: bottom nav (`#bnav-*`), 56px, same border style, active item = yellow pill.
- Footer: navy band, 1 line of text, author credit "Nguyễn Viết Kha · HUTECH, TP.HCM".

## PHASE 4: LANDING (`#view-landing`): rearranged, intro first

New section order (replace the old bento grid and the dark console box):

**A. HERO BANNER: the standout first screen** (see section 5)

**B. Stats strip** (navy band, directly under hero): 3 equal chips in a row using ids `statUsersChip/Text`, `statLessonsChip/Text`, `statTracksChip/Text`. Mobile: stack.

**C. "Chọn lộ trình"**: 2 equal big cards side by side (replaces the old table).
- IELTS card: blue (`--accent-purple`) header, badge "A1 – C2", 3 short bullets (đọc hiểu, từ vựng học thuật, quiz), button keeps the old onclick: `navigateTo('learn');setTimeout(()=>switchMode('ielts'),100)`.
- Tiểu học card: coral header, badge "Lớp 1 – 5", 3 bullets (từ vựng cơ bản, nghe mẫu, đố vui), button keeps `switchMode('tieuhoc')`.

**D. "Học như thế nào"**: 4 numbered steps in one row joined by a line (mobile: vertical): 1 Dán bài đọc → 2 AI tách từ vựng + 5 quiz → 3 Flashcard lặp lại ngắt quãng → 4 Chấm phát âm. Real features only.

**E. Features grid**: uniform 3-column grid of equal cards, max 6. Read the old landing sections once (`sed -n '169,397p' index.html`), keep only features that actually exist, drop the rest. Keep any widget whose id is in `ids.txt` (e.g. `userStatsWidget`).

**F. About the author** (compact, keep every `landingFounder*` id so admin editing still works). Tag "Về dự án", title "Người xây dựng", badge "Tác giả & lập trình viên", line "Sinh viên CNTT · HUTECH, TP.HCM". Max 3 info cells (mục đích, công nghệ, trạng thái).

**G. Final CTA band** (yellow): one headline + 2 buttons (Bắt đầu học, Kho bài học).

## PHASE 5: OTHER VIEWS

`#view-learn`, `#view-explore`, `#view-leaderboard`, `#view-mylessons`, `#view-profile`, `#view-login`, plus `login.html`: keep markup and ids, apply the new system. Consistent page header on every view (h1 + one-line description), same container, same card style, same empty/loading states. Do not redesign flows or logic. `admin.html`: tokens only.

---

## 5. HERO BANNER SPEC (the intro must stand out)

Height `calc(100svh - header)`, min 560px. 4 layers (z-index bottom → top):

1. **Slides (background):** 4 full-bleed layers, crossfade 0.9s. Each has diagonal stripes `repeating-linear-gradient(135deg, rgba(255,255,255,.14) 0 22px, transparent 22px 56px)` drifting 14s linear infinite, plus a large circle `.burst` expanding from the top-right corner (`scale .2 → 1`, 1.1s) on slide enter.
2. **Waves:** 2 inline SVG paths (viewBox `0 0 1440 320`, `preserveAspectRatio="none"`), height 34%, swaying ±3% on 9s / 12s, opposite directions.
3. **Floating word bubbles (3):** speech-bubble chips, bob 12px / 3s, parallax follows the mouse (depths 26, -18, 40), text swaps per slide (hide 350ms, then show).
4. **Content:** h1, paragraph, CTA, left aligned, vertically centered.

Slides (colors: bg / text / wave):

| # | bg | text | wave | h1 | p | CTA |
|---|---|---|---|---|---|---|
| 1 | `#FFC72C` | navy | `#0B3A6E` | Ôn IELTS A1–C2, mỗi ngày một ít | Bài học theo khung CEFR, quiz và flashcard giúp bạn nhớ từ lâu hơn. | Bắt đầu học → `navigateTo('learn')` |
| 2 | `#0B3A6E` | cream | `#FFC72C` | Tiếng Anh tiểu học, học mà chơi | Lớp 1–5 với từ vựng cơ bản, nghe mẫu và đố vui. | Xem lộ trình → section C |
| 3 | `#FF6B57` | navy | `#0B3A6E` | Dán bài đọc, nhận ngay từ vựng và quiz | AI tách từ vựng, tóm tắt và tạo 5 câu hỏi từ văn bản của bạn. | Thử ngay → `navigateTo('learn')` |
| 4 | `#19A58B` | navy | `#0B2A52` | Nhớ lâu hơn, nói chuẩn hơn | Flashcard lặp lại ngắt quãng và chấm phát âm ngay trên trình duyệt. | Kho bài học → `navigateTo('explore')` |

Bubble words per slide: ["Hello!","Speak up!","Xin chào → Hi"], ["Lớp 1–5","Play & learn","Well done!"], ["Paste text","5 quiz","Auto vocab"], ["Flashcard","Say it!","Streak 🔥"].

**Behavior (exact):**
- Auto-advance every **4s**, loop forever. Use a CSS progress bar per slide (46×8px pills, bottom-left, fill `scaleX(0→1)` over 4s linear) and advance on its `animationend` event, **not** `setInterval`.
- Click a progress pill to jump. Hover/focus on hero pauses (`animation-play-state: paused`).
- Text enters staggered: h1, then p (+0.15s), then CTA (+0.3s), each `translateY(34px)→0` over 0.8s.
- On first page load: header drops in (0.5s), then slide 1 text staggers. No separate splash screen.
- Keep id `landingWelcomeBadge` as the small eyebrow above the h1 (JS updates it).

**Anti-overlap layout (mandatory):**
- Desktop: text column `max-width:min(760px,56vw)`, `padding-bottom:70px`. Bubbles only in the right zone: `left:68%/top:16%`, `left:78%/top:42%`, `left:66%/top:62%`.
- `<900px`: text full width, starts ~16vh from top; keep 1 bubble bottom-right (`bottom:20%`), hide the other two.
- `max-height:620px`: hide all bubbles.
- Bubbles `z-index` below content, `pointer-events:none`.
- A11y: `role="tablist"` on the pills, visible `:focus-visible`, `prefers-reduced-motion` disables stripes, waves, and bobbing.

---

## PHASE 6: VERIFY (scripts first)

```bash
# every id in ids.txt must exist in HTML or be JS-injected
for i in $(cat ids.txt); do grep -q "id=\"$i\"" index.html login.html admin.html || echo "MISSING $i"; done
# every injected class must exist in the CSS
for c in $(cat classes.txt); do grep -q "\.$c\b" styles.css || echo "UNSTYLED $c"; done
```

Then: `python -m http.server 3000`, open each view, check console has **no** `null` / `undefined` errors. Screenshot only: landing at 360 / 768 / 1280, light + dark.

## ACCEPTANCE CHECKLIST (report as ✓/✗, one line each)

- [ ] No file in the "DO NOT edit" list changed (`git diff --stat`).
- [ ] 0 MISSING ids, 0 UNSTYLED classes.
- [ ] Old palette fully gone (grep `#059669`, `#0284c7`, `#f7f8fa`, `#09090b` → 0 hits).
- [ ] Hero: 4 slides, 4s auto-advance, progress pills, pause on hover, no text overlap at 360/768/1280.
- [ ] Landing order is A→G as specified; no console box, no bento table.
- [ ] Light + dark both readable, contrast ≥ 4.5:1.
- [ ] All views navigate, login works, admin loads.
- [ ] Final report ≤ 15 lines: files changed, any JS change (should be none), anything skipped.
