-- ============================================================
-- اسکریپت پایگاه داده D1 برای ربات چت ناشناس Faceless
-- کاملاً سازگار با SQLite و بدون ذخیره هیچ محتوای متنی یا چندرسانه‌ای
-- ============================================================

-- ۱. جدول مشخصات کاربران
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id_hash TEXT NOT NULL UNIQUE,          -- هش امن شناسه تلگرام
    encrypted_tg_id TEXT NOT NULL,              -- شناسه تلگرام رمزنگاری‌شده با AES
    nickname TEXT NOT NULL,                     -- لقب انتخابی کاربر
    link_token TEXT NOT NULL UNIQUE,            -- توکن رندوم لینک اختصاصی
    is_link_active INTEGER NOT NULL DEFAULT 1,  -- وضعیت فعال بودن لینک
    is_vacation INTEGER NOT NULL DEFAULT 0,     -- حالت استراحت و صف پیام
    delivery_mode TEXT NOT NULL DEFAULT 'direct', -- 'direct' (مستقیم) یا 'peek' (با پیش‌نمایش و رسید)
    is_banned INTEGER NOT NULL DEFAULT 0,       -- وضعیت بن سراسری
    is_bot_blocked INTEGER NOT NULL DEFAULT 0,  -- وضعیت بلاک بودن ربات توسط کاربر
    protect_content INTEGER NOT NULL DEFAULT 0, -- ارسال ضد فوروارد و ضد ذخیره
    private_topics_enabled INTEGER NOT NULL DEFAULT 0, -- تاپیک‌بندی خودکار در پی‌وی ربات
    personal_rate_limit INTEGER NOT NULL DEFAULT 0, -- سقف مجاز پیام در دقیقه برای این فرد (0 = خاموش)
    delivery_destination TEXT NOT NULL DEFAULT 'pv', -- مقصد پیام: 'pv' یا 'group'
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_active DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_link_token ON users(link_token);
CREATE INDEX IF NOT EXISTS idx_users_user_id_hash ON users(user_id_hash);

-- ۲. جدول فیلترهای رسانه کاربر
CREATE TABLE IF NOT EXISTS media_filters (
    user_id_hash TEXT PRIMARY KEY,
    allow_photo INTEGER NOT NULL DEFAULT 1,
    allow_video INTEGER NOT NULL DEFAULT 1,
    allow_voice INTEGER NOT NULL DEFAULT 1,
    allow_video_note INTEGER NOT NULL DEFAULT 1,
    allow_audio INTEGER NOT NULL DEFAULT 1,
    allow_document INTEGER NOT NULL DEFAULT 1,
    allow_sticker INTEGER NOT NULL DEFAULT 1,
    allow_web_preview INTEGER NOT NULL DEFAULT 1,
    allow_links INTEGER NOT NULL DEFAULT 1,
    allow_forward INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY(user_id_hash) REFERENCES users(user_id_hash) ON DELETE CASCADE
);

-- ۳. جدول تاریخچه مکالمات ناشناس (فقط شناسه‌های هش‌شده دو طرف)
CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user1_hash TEXT NOT NULL,
    user2_hash TEXT NOT NULL,
    last_message_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    is_active_for_user1 INTEGER NOT NULL DEFAULT 1,
    is_active_for_user2 INTEGER NOT NULL DEFAULT 1,
    UNIQUE(user1_hash, user2_hash)
);

CREATE INDEX IF NOT EXISTS idx_conv_u1 ON conversations(user1_hash);
CREATE INDEX IF NOT EXISTS idx_conv_u2 ON conversations(user2_hash);

-- ۴. جدول یادداشت‌های خصوصی و نام‌گذاری اختصاصی ادمین
CREATE TABLE IF NOT EXISTS user_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_hash TEXT NOT NULL,
    target_hash TEXT NOT NULL,
    note_text TEXT,
    admin_alias TEXT,                           -- نام ثابت ادمین برای این کاربر (اگر صاحب نوت ادمین باشد)
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(owner_hash, target_hash)
);

-- ۵. جدول مسدودسازی (بلاک دوجانبه ناشناس)
CREATE TABLE IF NOT EXISTS blocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    blocker_hash TEXT NOT NULL,
    blocked_hash TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(blocker_hash, blocked_hash)
);

CREATE INDEX IF NOT EXISTS idx_blocks_pair ON blocks(blocker_hash, blocked_hash);

-- ۶. جدول نگاشت پیام‌ها (جهت ویرایش، حذف و ری‌اکشن بدون ذخیره محتوا)
CREATE TABLE IF NOT EXISTS message_mappings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    src_chat_hash TEXT NOT NULL,
    src_msg_id INTEGER NOT NULL,
    dest_chat_hash TEXT NOT NULL,
    dest_msg_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_msg_map_src ON message_mappings(src_chat_hash, src_msg_id);
CREATE INDEX IF NOT EXISTS idx_msg_map_dest ON message_mappings(dest_chat_hash, dest_msg_id);

-- ۷. جدول گروه‌های متصل‌شده کاربران (Multi-Tenant Forum Groups)
CREATE TABLE IF NOT EXISTS user_groups (
    user_hash TEXT PRIMARY KEY,
    group_id INTEGER NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ۸. جدول تاپیک‌های گروه تلگرام (Forum Topics)
CREATE TABLE IF NOT EXISTS forum_topics (
    recipient_hash TEXT NOT NULL,
    sender_hash TEXT NOT NULL,
    topic_id INTEGER NOT NULL,                  -- message_thread_id
    group_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(recipient_hash, sender_hash, group_id)
);

-- ۹. جدول صف پیام‌ها در زمان حالت استراحت
CREATE TABLE IF NOT EXISTS message_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipient_hash TEXT NOT NULL,
    sender_hash TEXT NOT NULL,
    from_chat_id INTEGER NOT NULL,
    message_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ۱۰. جدول پیام‌های در انتظار مشاهده (پیش‌نمایش چندتایی در حالت Peek)
CREATE TABLE IF NOT EXISTS pending_peek_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipient_hash TEXT NOT NULL,
    sender_hash TEXT NOT NULL,
    sender_tg_id INTEGER NOT NULL,
    message_id INTEGER NOT NULL,
    sender_token TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_peek_target ON pending_peek_messages(recipient_hash, sender_hash);

-- ۱۱. جدول تنظیمات سیستمی و سراسری
CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

-- ۱۱. جدول ردیابی نرخ ارسال پیام (ضد اسپم و سپر محافظتی)
CREATE TABLE IF NOT EXISTS rate_limits (
    sender_hash TEXT NOT NULL,
    target_hash TEXT NOT NULL,
    window_minute INTEGER NOT NULL,
    count INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY(sender_hash, target_hash, window_minute)
);
