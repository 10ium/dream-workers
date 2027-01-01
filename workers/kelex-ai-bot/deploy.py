import argparse
import json
import os
import pathlib
import secrets
import socket
import sys
import urllib.error
import urllib.request
import uuid


def build_opener():
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("HTTP_PROXY")
    if not proxy:
        s = socket.socket()
        s.settimeout(0.4)
        try:
            s.connect(("127.0.0.1", 7890))
            s.close()
            proxy = "http://127.0.0.1:7890"
        except Exception:
            try:
                s.close()
            except Exception:
                pass
    if proxy:
        print(f"[*] Using proxy: {proxy}")
        return urllib.request.build_opener(urllib.request.ProxyHandler({"http": proxy, "https": proxy}))
    return urllib.request.build_opener()


OPENER = build_opener()


import time

def http_json(url, method="GET", headers=None, payload=None, retries=3):
    hdrs = {"User-Agent": "KelexDeploy/1.0", **(headers or {})}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")

    last_err = None
    for attempt in range(retries):
        req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
        try:
            with OPENER.open(req, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")
            if e.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise RuntimeError(f"HTTP {e.code} on {url}: {body}")
        except Exception as e:
            last_err = e
            if attempt < retries - 1:
                time.sleep(1.2 * (attempt + 1))
                continue
    raise RuntimeError(f"Request failed after {retries} attempts on {url}: {last_err}")


def cf_headers(token):
    return {"Authorization": f"Bearer {token}", "User-Agent": "KelexDeploy/1.0"}


def ensure_d1_database(acc_id, cf_token, db_name):
    list_url = f"https://api.cloudflare.com/client/v4/accounts/{acc_id}/d1/database?per_page=100"
    res = http_json(list_url, headers=cf_headers(cf_token))
    for db in res.get("result", []):
        if db.get("name") == db_name:
            print(f"[+] Found existing D1 database '{db_name}': {db['uuid']}")
            return db["uuid"]

    create_url = f"https://api.cloudflare.com/client/v4/accounts/{acc_id}/d1/database"
    created = http_json(create_url, method="POST", headers=cf_headers(cf_token), payload={"name": db_name})
    db_uuid = created["result"]["uuid"]
    print(f"[+] Created D1 database '{db_name}': {db_uuid}")
    return db_uuid


def apply_d1_schema(acc_id, cf_token, db_uuid, schema_path):
    raw_sql = pathlib.Path(schema_path).read_text(encoding="utf-8")
    lines = [ln for ln in raw_sql.splitlines() if not ln.strip().startswith("--")]
    cleaned_sql = "\n".join(lines).strip()
    query_url = f"https://api.cloudflare.com/client/v4/accounts/{acc_id}/d1/database/{db_uuid}/query"
    try:
        http_json(query_url, method="POST", headers=cf_headers(cf_token), payload={"sql": cleaned_sql})
        print("[+] Applied schema.sql to D1 in single batch.")
    except Exception:
        statements = [s.strip() for s in cleaned_sql.split(";") if s.strip()]
        for stmt in statements:
            http_json(query_url, method="POST", headers=cf_headers(cf_token), payload={"sql": stmt + ";"})
        print(f"[+] Applied {len(statements)} SQL statements to D1.")

    # Idempotent schema migrations for existing D1 databases
    migrations = [
        "ALTER TABLE chat_sessions ADD COLUMN session_type TEXT NOT NULL DEFAULT 'chat';",
        "ALTER TABLE users ADD COLUMN audio_model TEXT NOT NULL DEFAULT 'g36';",
        """CREATE TABLE IF NOT EXISTS miniapp_jobs (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          chat_id TEXT NOT NULL,
          thread_id INTEGER DEFAULT NULL,
          reply_to_msg_id INTEGER DEFAULT NULL,
          file_id TEXT NOT NULL,
          file_size INTEGER NOT NULL DEFAULT 0,
          duration INTEGER NOT NULL DEFAULT 0,
          mime_type TEXT NOT NULL DEFAULT 'audio/ogg',
          media_kind TEXT NOT NULL DEFAULT 'voice',
          status TEXT NOT NULL DEFAULT 'pending',
          created_at INTEGER NOT NULL
        );""",
    ]
    for mig in migrations:
        try:
            http_json(query_url, method="POST", headers=cf_headers(cf_token), payload={"sql": mig})
        except Exception as e:
            if "duplicate column name" not in str(e).lower():
                print(f"[!] Migration note: {e}")


def get_cf_subdomain(acc_id, cf_token):
    url = f"https://api.cloudflare.com/client/v4/accounts/{acc_id}/workers/subdomain"
    res = http_json(url, headers=cf_headers(cf_token))
    sub = res.get("result", {}).get("subdomain")
    if not sub:
        raise RuntimeError("No workers.dev subdomain found on this Cloudflare account.")
    return sub


def get_existing_secret_names(acc_id, cf_token, worker_name):
    url = f"https://api.cloudflare.com/client/v4/accounts/{acc_id}/workers/scripts/{worker_name}/secrets"
    try:
        res = http_json(url, headers=cf_headers(cf_token))
        return {s["name"] for s in res.get("result", []) if "name" in s}
    except Exception:
        return set()


def put_worker_secret(acc_id, cf_token, worker_name, name, value):
    url = f"https://api.cloudflare.com/client/v4/accounts/{acc_id}/workers/scripts/{worker_name}/secrets"
    http_json(
        url,
        method="PUT",
        headers=cf_headers(cf_token),
        payload={"name": name, "text": str(value), "type": "secret_text"},
    )


def upload_multi_module_worker(acc_id, cf_token, worker_name, root_dir, db_uuid, bot_username):
    src_dir = pathlib.Path(root_dir) / "src"
    js_files = sorted(src_dir.rglob("*.js"))
    if not js_files:
        raise RuntimeError("No .js files found under src/")

    boundary = "----KelexBoundary" + uuid.uuid4().hex
    metadata = {
        "main_module": "src/index.js",
        "compatibility_date": "2026-11-29",
        "compatibility_flags": ["nodejs_compat"],
        "observability": {"enabled": True, "traces": {"enabled": True}},
        "bindings": [
            {"name": "AI", "type": "ai"},
            {"name": "DB", "type": "d1", "database_id": db_uuid},
            {"name": "BOT_USERNAME", "type": "plain_text", "text": bot_username},
        ],
        "keep_bindings": ["secret_text"],
    }

    body_parts = [
        f"--{boundary}".encode("utf-8"),
        b'Content-Disposition: form-data; name="metadata"',
        b"Content-Type: application/json",
        b"",
        json.dumps(metadata).encode("utf-8"),
    ]

    for path in js_files:
        rel = path.relative_to(root_dir).as_posix()
        code = path.read_bytes()
        body_parts.extend(
            [
                f"--{boundary}".encode("utf-8"),
                f'Content-Disposition: form-data; name="{rel}"; filename="{rel}"'.encode("utf-8"),
                b"Content-Type: application/javascript+module",
                b"",
                code,
            ]
        )

    body_parts.append(f"--{boundary}--".encode("utf-8"))
    body_parts.append(b"")
    payload = b"\r\n".join(body_parts)

    url = f"https://api.cloudflare.com/client/v4/accounts/{acc_id}/workers/scripts/{worker_name}"
    for attempt in range(3):
        req = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Authorization": f"Bearer {cf_token}",
                "Content-Type": f"multipart/form-data; boundary={boundary}",
                "User-Agent": "KelexDeploy/1.0",
            },
            method="PUT",
        )
        try:
            with OPENER.open(req, timeout=45) as resp:
                json.loads(resp.read().decode("utf-8"))
            break
        except urllib.error.HTTPError as e:
            raise RuntimeError(f"Worker upload HTTP {e.code}: {e.read().decode('utf-8', 'replace')}")
        except Exception as e:
            if attempt == 2:
                raise
            time.sleep(1.5 * (attempt + 1))

    # Ensure workers.dev subdomain route is active
    sub_url = f"https://api.cloudflare.com/client/v4/accounts/{acc_id}/workers/scripts/{worker_name}/subdomain"
    http_json(sub_url, method="POST", headers=cf_headers(cf_token), payload={"enabled": True})
    print(f"[+] Uploaded {len(js_files)} modules to worker '{worker_name}' and enabled workers.dev route.")


def tg_call(bot_token, method, payload=None):
    url = f"https://api.telegram.org/bot{bot_token}/{method}"
    return http_json(url, method="POST" if payload is not None else "GET", payload=payload)


def configure_telegram(bot_token, worker_url, webhook_secret, owner_id=None):
    wh = tg_call(
        bot_token,
        "setWebhook",
        {
            "url": f"{worker_url}/webhook",
            "secret_token": webhook_secret,
            "allowed_updates": ["message", "edited_message", "callback_query", "inline_query", "my_chat_member"],
            "drop_pending_updates": False,
        },
    )
    print(f"[+] setWebhook: {wh.get('ok')} ({wh.get('description', '')})")

    base_commands = [
        {"command": "start", "description": "منوی اصلی و دکمه‌های سریع Kelex"},
        {"command": "fa", "description": "ترجمه پیام ریپلای‌شده به فارسی"},
        {"command": "en", "description": "ترجمه پیام ریپلای‌شده به انگلیسی"},
        {"command": "auto", "description": "ترجمه هوشمند دوطرفه (فارسی ⇄ انگلیسی)"},
        {"command": "to", "description": "ترجمه به زبان دلخواه با کد دوحرفی (مثلاً /to de)"},
        {"command": "ask", "description": "پرسش از هوش مصنوعی در گروه یا پیوی"},
        {"command": "chat", "description": "تغییر حالت پیوی به چت‌بات هوشمند"},
        {"command": "translate", "description": "تغییر حالت پیوی به مترجم"},
        {"command": "chats", "description": "مدیریت فضاهای مترجم و چت‌بات"},
        {"command": "newchat", "description": "ساخت چت یا تاپیک جدید با اسم دلخواه"},
        {"command": "text", "description": "استخراج متن ویس، موزیک و ویدیومسیج"},
        {"command": "settings", "description": "تنظیمات زبان، مدل، لحن و کلید شخصی"},
        {"command": "id", "description": "نمایش آیدی عددی شما (و آیدی گروه)"},
        {"command": "help", "description": "راهنمای کامل دستورات Kelex"},
    ]
    tg_call(bot_token, "setMyCommands", {"commands": base_commands})

    if owner_id:
        for oid in str(owner_id).split(","):
            oid = oid.strip()
            if oid.isdigit():
                tg_call(
                    bot_token,
                    "setMyCommands",
                    {
                        "commands": base_commands + [{"command": "admin", "description": "پنل مدیریت دسترسی‌ها (مالک)"}],
                        "scope": {"type": "chat", "chat_id": int(oid)},
                    },
                )

    try:
        ms = tg_call(
            bot_token,
            "setMySettings",
            {
                "supports_inline_queries": True,
                "inline_query_placeholder": "متن برای ترجمه سریع (یا en: متن)...",
                "has_topics_enabled": True,
                "allows_users_to_create_topics": False,
                "has_topic_sidebar": True,
                "can_join_groups": True,
                "can_read_all_group_messages": False,
            },
        )
        print(f"[+] setMySettings (Inline + Bot-Controlled Topics + Privacy): {ms.get('ok')}")
    except Exception as e:
        print(f"[!] setMySettings note: {e}")

    tg_call(
        bot_token,
        "setMyShortDescription",
        {"short_description": "Kelex — مترجم هوشمند ۱۰۰+ زبان و دستیار چت هوش مصنوعی"},
    )
    tg_call(
        bot_token,
        "setMyDescription",
        {
            "description": (
                "🤖 سلام! من Kelex هستم؛ مترجم هوشمند ۱۰۰+ زبان و دستیار گفتگوی هوش مصنوعی.\n"
                "• ترجمه دقیق فارسی ⇄ انگلیسی و زبان‌های دیگر در پیوی و گروه‌های تاپیک‌دار\n"
                "• حالت چت‌بات با حافظه چندپنجره‌ای، آب‌وهوا، نقشه، اخبار زنده، آشپزی و خواندن لینک\n"
                "برای شروع /start را بزن!"
            )
        },
    )


def update_wrangler_db_id(root_dir, db_uuid):
    w_path = pathlib.Path(root_dir) / "wrangler.jsonc"
    if not w_path.exists():
        return
    txt = w_path.read_text(encoding="utf-8")
    if "REPLACE_WITH_D1_UUID" in txt:
        w_path.write_text(txt.replace("REPLACE_WITH_D1_UUID", db_uuid), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description="Deploy KelexAIBot to Cloudflare Workers + D1")
    parser.add_argument("--worker-name", default="kelex-ai-bot")
    parser.add_argument("--db-name", default="kelex-ai-db")
    parser.add_argument("--cf-account-id", default=os.environ.get("CLOUDFLARE_ACCOUNT_ID", ""))
    parser.add_argument("--cf-token", default=os.environ.get("CLOUDFLARE_API_TOKEN", ""))
    parser.add_argument("--bot-token", default=os.environ.get("TELEGRAM_BOT_TOKEN", ""))
    parser.add_argument("--owner-id", default=os.environ.get("OWNER_ID", ""))
    parser.add_argument("--gemini-key", default=os.environ.get("OWNER_GEMINI_KEY", ""))
    parser.add_argument("--openrouter-key", default=os.environ.get("OWNER_OPENROUTER_KEY", ""))
    parser.add_argument("--webhook-secret", default=os.environ.get("WEBHOOK_SECRET", ""))
    parser.add_argument("--encryption-secret", default=os.environ.get("ENCRYPTION_SECRET", ""))
    args = parser.parse_args()

    if not args.cf_account_id or not args.cf_token or not args.bot_token:
        print("Error: --cf-account-id, --cf-token, and --bot-token are required.", file=sys.stderr)
        sys.exit(1)

    root_dir = pathlib.Path(__file__).resolve().parent

    me = tg_call(args.bot_token, "getMe")
    if not me.get("ok"):
        raise RuntimeError(f"Invalid Telegram bot token: {me}")
    bot_username = me["result"]["username"]
    print(f"[+] Verified Telegram Bot: @{bot_username} (id={me['result']['id']})")

    db_uuid = ensure_d1_database(args.cf_account_id, args.cf_token, args.db_name)
    apply_d1_schema(args.cf_account_id, args.cf_token, db_uuid, root_dir / "schema.sql")
    update_wrangler_db_id(root_dir, db_uuid)

    upload_multi_module_worker(args.cf_account_id, args.cf_token, args.worker_name, root_dir, db_uuid, bot_username)

    existing_secrets = get_existing_secret_names(args.cf_account_id, args.cf_token, args.worker_name)
    webhook_secret = args.webhook_secret or secrets.token_urlsafe(32)
    encryption_secret = args.encryption_secret or (None if "ENCRYPTION_SECRET" in existing_secrets else secrets.token_urlsafe(32))

    secrets_to_put = {
        "TELEGRAM_BOT_TOKEN": args.bot_token,
        "WEBHOOK_SECRET": webhook_secret,
    }
    if encryption_secret:
        secrets_to_put["ENCRYPTION_SECRET"] = encryption_secret
    if args.owner_id:
        secrets_to_put["OWNER_ID"] = args.owner_id
    if args.gemini_key:
        secrets_to_put["OWNER_GEMINI_KEY"] = args.gemini_key
    if args.openrouter_key:
        secrets_to_put["OWNER_OPENROUTER_KEY"] = args.openrouter_key

    for k, v in secrets_to_put.items():
        put_worker_secret(args.cf_account_id, args.cf_token, args.worker_name, k, v)
        print(f"[+] Stored encrypted Cloudflare Secret: {k}")

    subdomain = get_cf_subdomain(args.cf_account_id, args.cf_token)
    live_url = f"https://{args.worker_name}.{subdomain}.workers.dev"
    configure_telegram(args.bot_token, live_url, webhook_secret, args.owner_id)

    health = http_json(f"{live_url}/health")
    print(f"[SUCCESS] Live URL: {live_url}")
    print(f"[HEALTH] {json.dumps(health, ensure_ascii=False)}")


if __name__ == "__main__":
    main()
