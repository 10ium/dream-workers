<div dir="rtl">

# ChainSazBot v2 (کاملاً رایگان روی Cloudflare Workers + SQLite Durable Objects)

این نسخه **هیچ نیازی به KV، کارت بانکی یا دامنه شخصی ندارد** و روی پلن رایگان کلودفلر (`workers.dev`) اجرا می‌شود.

## متغیرهای امنیتی (Secrets)
قبل یا بعد از دیپلوی، این موارد را در تنظیمات ورکر (`Settings → Variables and Secrets`) اضافه کنید:

</div>

```bash
wrangler secret put BOT_TOKEN
wrangler secret put SETUP_SECRET
wrangler secret put WEBHOOK_SECRET
```

<div dir="rtl">

* `BOT_TOKEN`: توکن بات از `@BotFather`
* `SETUP_SECRET`: یک رمز دلخواه برای محافظت از مسیر `/setup?key=رمز`
* `WEBHOOK_SECRET`: یک رمز دلخواه (فقط حروف انگلیسی، عدد، `-` و `_`) برای جلوگیری از پیام‌های جعلی روی `/webhook`

## دیپلوی با Wrangler

</div>

```bash
cd "G:\Ai project\ChainSazBot"
npx wrangler deploy
```

<div dir="rtl">

بعد از دیپلوی، یک بار این آدرس را باز کنید تا وبهوک و منوی دستورات بات تنظیم شود:

</div>

```text
https://chainsaz-bot.<subdomain>.workers.dev/setup?key=<SETUP_SECRET>
```
