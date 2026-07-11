/**
 * seed-admin.js
 * Run once to create the admin user in Supabase AND in the local SQLite DB.
 *
 * Usage:  node tools/seed-admin.js
 */
require('dotenv').config();
const crypto = require('crypto');

const SUPABASE_URL        = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY; // needs service_role key
const SUPABASE_ANON_KEY   = process.env.SUPABASE_ANON_KEY;

const ADMIN_EMAIL    = 'affanmukri6007@gmail.com';
const ADMIN_PASSWORD = '123456789';

async function main() {
  // ── 1. Create / confirm user via Supabase Admin REST API ──────────────────
  //    Requires service_role key. If unavailable, we fall back to sign-up.
  const key = SUPABASE_SERVICE_KEY || SUPABASE_ANON_KEY;

  console.log('🔄 Attempting to create admin user in Supabase...');

  // Try admin endpoint first (needs service_role key)
  if (SUPABASE_SERVICE_KEY) {
    const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_SERVICE_KEY,
        'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`
      },
      body: JSON.stringify({
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        email_confirm: true   // skip confirmation email
      })
    });
    const data = await createRes.json();
    if (!createRes.ok && !data.msg?.includes('already')) {
      console.error('❌ Supabase admin create failed:', data);
    } else {
      console.log('✅ Supabase user ready (admin API):', ADMIN_EMAIL);
    }
  } else {
    // Fall back: regular sign-up (email confirm may be required)
    console.log('⚠️  No SUPABASE_SERVICE_KEY — using public sign-up API.');
    console.log('   If email confirmation is on, confirm manually in Supabase dashboard.');
    const signupRes = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_ANON_KEY
      },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD })
    });
    const data = await signupRes.json();
    if (!signupRes.ok) {
      if (data.error_description?.includes('already')) {
        console.log('ℹ️  User already exists in Supabase — skipping creation.');
      } else {
        console.error('❌ Supabase sign-up failed:', data);
      }
    } else {
      console.log('✅ Supabase sign-up done for:', ADMIN_EMAIL);
    }
  }

  // ── 2. Upsert admin user in local SQLite DB ───────────────────────────────
  const { getUserByEmail, createUser } = require('../src/server/database');
  const { ensureSchema } = require('../src/server/database');

  await ensureSchema();

  let user = await getUserByEmail(ADMIN_EMAIL);
  if (user) {
    console.log('ℹ️  SQLite user already exists with role:', user.role);
    if (user.role !== 'admin') {
      // Update to admin role via raw sqlite
      const sqlite3 = require('sqlite3').verbose();
      const path    = require('path');
      const db      = new sqlite3.Database(
        process.env.DB_FILE || path.join(__dirname, '../src/server/data/pcbuilder.db')
      );
      await new Promise((res, rej) =>
        db.run("UPDATE users SET role='admin' WHERE email=?", [ADMIN_EMAIL], err => err ? rej(err) : res())
      );
      db.close();
      console.log('✅ Role upgraded to admin in SQLite.');
    }
  } else {
    const hashed = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest('hex');
    user = await createUser({
      first_name: 'Affan',
      last_name:  'Mukri',
      email:      ADMIN_EMAIL,
      password:   hashed,
      role:       'admin'
    });
    console.log('✅ Admin user created in SQLite, id:', user.id);
  }

  console.log('\n🎉 Admin seeding complete!');
  console.log(`   Email:    ${ADMIN_EMAIL}`);
  console.log(`   Password: ${ADMIN_PASSWORD}`);
  console.log('   Login at: http://localhost:3001/login.html');
  process.exit(0);
}

main().catch(e => { console.error(e); process.exit(1); });
