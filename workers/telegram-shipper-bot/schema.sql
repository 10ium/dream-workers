-- ============================================================================
-- JoftChin Cupid Bot - Database Schema (Cloudflare D1 / SQLite)
-- ============================================================================

CREATE TABLE IF NOT EXISTS groups (
    chat_id INTEGER PRIMARY KEY,
    title TEXT,
    username TEXT,
    is_forum BOOLEAN DEFAULT 0,
    is_active BOOLEAN DEFAULT 1,
    mode_override TEXT DEFAULT 'default',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS group_members (
    chat_id INTEGER,
    user_id INTEGER,
    first_name TEXT,
    username TEXT,
    is_opted_out BOOLEAN DEFAULT 0,
    last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (chat_id, user_id)
);

CREATE TABLE IF NOT EXISTS user_profiles (
    user_id INTEGER PRIMARY KEY,
    first_name TEXT,
    username TEXT,
    birth_year INTEGER,
    birth_month INTEGER,
    birth_day INTEGER,
    birth_date_gregorian TEXT,
    last_birthday_year INTEGER DEFAULT 0,
    province TEXT,
    city TEXT,
    city_lat REAL,
    city_lon REAL,
    gender_identity TEXT,
    target_genders TEXT,
    relationship_goal TEXT,
    relationship_structure TEXT,
    relationship_status TEXT,
    religion TEXT,
    religion_importance TEXT,
    max_distance_km INTEGER DEFAULT 500,
    distance_importance TEXT,
    age_min_diff INTEGER DEFAULT -5,
    age_max_diff INTEGER DEFAULT 5,
    bdsm_interest TEXT,
    bdsm_roles TEXT,
    is_global_opted_out BOOLEAN DEFAULT 0,
    onboarding_step TEXT DEFAULT 'done',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_ship_blocks (
    user_id INTEGER,
    blocked_user_id INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, blocked_user_id)
);

CREATE TABLE IF NOT EXISTS daily_couples (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER,
    topic_id INTEGER DEFAULT 0,
    message_id INTEGER,
    ship_date TEXT,
    user1_id INTEGER,
    user2_id INTEGER,
    user3_id INTEGER DEFAULT NULL,
    compatibility_score INTEGER,
    reason TEXT,
    reroll_count INTEGER DEFAULT 0,
    community_recharge_used INTEGER DEFAULT 0,
    celebration_sent INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS couple_reactions (
    chat_id INTEGER,
    message_id INTEGER,
    user_id INTEGER,
    reaction_val INTEGER,
    PRIMARY KEY (chat_id, message_id, user_id)
);

CREATE TABLE IF NOT EXISTS direct_ship_pool (
    user_id INTEGER PRIMARY KEY,
    is_active BOOLEAN DEFAULT 0,
    share_username BOOLEAN DEFAULT 0,
    shared_group_chat_id INTEGER DEFAULT NULL,
    shared_group_link TEXT DEFAULT NULL,
    last_matched_at TIMESTAMP DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS group_directory (
    chat_id INTEGER PRIMARY KEY,
    title TEXT,
    description TEXT,
    invite_link TEXT,
    member_count INTEGER DEFAULT 0,
    is_public_listed BOOLEAN DEFAULT 0,
    last_verified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bot_settings (
    key TEXT PRIMARY KEY,
    value TEXT
);

CREATE TABLE IF NOT EXISTS iran_cities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    province TEXT,
    city TEXT,
    lat REAL,
    lon REAL
);

-- Indices for high performance queries
CREATE INDEX IF NOT EXISTS idx_group_members_chat ON group_members(chat_id);
CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_daily_couples_chat_date ON daily_couples(chat_id, ship_date);
CREATE INDEX IF NOT EXISTS idx_daily_couples_chat_msg ON daily_couples(chat_id, message_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_couples_active_unique ON daily_couples(chat_id, topic_id, ship_date) WHERE reroll_count = 0;
CREATE INDEX IF NOT EXISTS idx_iran_cities_prov_city ON iran_cities(province, city);
CREATE INDEX IF NOT EXISTS idx_iran_cities_city ON iran_cities(city);
CREATE INDEX IF NOT EXISTS idx_direct_pool_active ON direct_ship_pool(is_active, user_id);
CREATE INDEX IF NOT EXISTS idx_user_ship_blocks_blocked ON user_ship_blocks(blocked_user_id);

-- Default Settings
INSERT OR IGNORE INTO bot_settings (key, value) VALUES ('mode', 'public'), ('owner_id', '0');
