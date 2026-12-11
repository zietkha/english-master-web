/**
 * One-time idempotent migration script for English Kha Master:
 * - For each document in `users/{uid}`:
 *   1. If `username` exists -> creates `usernames/{username}` = { uid, email } (if missing)
 *   2. Creates/updates `public_profiles/{uid}` = { name, xp, streak, updatedAt }
 *
 * Usage:
 *   set GOOGLE_APPLICATION_CREDENTIALS=C:\path\to\service-account.json
 *   node scripts/migrate-usernames.mjs
 */

import fs from 'node:fs';
import admin from 'firebase-admin';

const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!credPath || !fs.existsSync(credPath)) {
  console.error('❌ Thiếu biến môi trường GOOGLE_APPLICATION_CREDENTIALS trỏ tới file service account JSON.');
  console.error('   Ví dụ PowerShell: $env:GOOGLE_APPLICATION_CREDENTIALS="C:\\path\\serviceAccount.json"; node scripts/migrate-usernames.mjs');
  process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(credPath, 'utf8'));
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

const db = admin.firestore();

async function run() {
  const usersSnap = await db.collection('users').get();
  let migratedProfiles = 0;
  let migratedUsernames = 0;
  let skippedUsernames = 0;

  let batch = db.batch();
  let ops = 0;

  const commitIfNeeded = async (force = false) => {
    if (ops >= 400 || (force && ops > 0)) {
      await batch.commit();
      batch = db.batch();
      ops = 0;
    }
  };

  for (const doc of usersSnap.docs) {
    const uid = doc.id;
    const d = doc.data() || {};

    // 1. Public profile (no email)
    const pubRef = db.collection('public_profiles').doc(uid);
    batch.set(pubRef, {
      name: d.name || (d.email ? String(d.email).split('@')[0] : 'Học viên'),
      xp: typeof d.xp === 'number' ? d.xp : 0,
      streak: typeof d.streak === 'number' ? d.streak : 1,
      updatedAt: Date.now()
    }, { merge: true });
    ops++;
    migratedProfiles++;

    // 2. Username index (idempotent)
    if (d.username && typeof d.username === 'string' && d.email) {
      const uname = d.username.trim().toLowerCase();
      if (/^[a-z0-9._-]{3,24}$/.test(uname)) {
        const unameRef = db.collection('usernames').doc(uname);
        const existing = await unameRef.get();
        if (!existing.exists) {
          batch.set(unameRef, { uid, email: String(d.email).trim() });
          ops++;
          migratedUsernames++;
        } else {
          skippedUsernames++;
        }
      }
    }

    await commitIfNeeded(false);
  }

  await commitIfNeeded(true);

  console.log(`✅ Migration hoàn tất!`);
  console.log(`   - Tổng users đã quét: ${usersSnap.size}`);
  console.log(`   - public_profiles đã tạo/cập nhật: ${migratedProfiles}`);
  console.log(`   - usernames mới tạo: ${migratedUsernames} (bỏ qua đã tồn tại: ${skippedUsernames})`);
}

run().catch((err) => {
  console.error('❌ Lỗi migration:', err);
  process.exit(1);
});
