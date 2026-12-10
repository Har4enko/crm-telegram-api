# CRM API emulator

Dependency-free Node.js 22+ HTTP service forwarding validated leads to a single Telegram chat. No web framework or npm installation required.

## Setup (Windows PowerShell)

1. Install Node.js 22 or newer. Create a bot using @BotFather and send it `/start` in a private chat. Obtain the chat ID from the `message.chat.id` field in `https://api.telegram.org/bot<TOKEN>/getUpdates` (replace `<TOKEN>` locally; do not share the URL or token). If using a group, add the bot and send a command in that group.
2. Run `Copy-Item .env.example .env` and edit `.env` with the real bot token, chat ID, a random API key and port.
3. Run `npm test`, then `npm start`. Keep the server terminal open.

## API

`POST http://127.0.0.1:3000/leads`, headers `Content-Type: application/json` and `X-API-Key: <API_KEY>`.

```json
{"name":"Demo Customer","phone":"+447700900123","email":"demo@example.com","country":"GB","product":"Kaito 2-seater sofa, charcoal","quantity":1,"comment":"Test submission only"}
```

All seven fields are required; comment may be empty. Country is ISO 3166-1 alpha-2, quantity is a positive safe integer, phone is international format, email is syntactically checked. Contact ownership, country/phone matching and deliverability are not verified. The sample product comes from supplied lead 5; customer details are synthetic.

PowerShell example (replace the key locally):

```powershell
$body = @{name='Demo Customer';phone='+447700900123';email='demo@example.com';country='GB';product='Kaito 2-seater sofa, charcoal';quantity=1;comment='Test submission only'} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/leads -Headers @{'X-API-Key'='YOUR_KEY'} -ContentType 'application/json' -Body $body
```

## Acceptance tests and screenshots

In a second PowerShell terminal in the project directory:

| Command / action | Expected |
|---|---|
| `npm run demo -- valid` | 201 and a Telegram message (capture both) |
| `npm run demo -- invalid` | 400 |
| `npm run demo -- unauthorized` | 401 |
| `npm run demo -- valid` | 409 |
| Stop server with Ctrl+C, run `npm start` again, repeat valid | 409 after restart |
| Stop server, temporarily set TELEGRAM_BOT_TOKEN=123456:invalid in .env, restart, run `npm run demo -- failure` | 502 (real Telegram rejection mapped to upstream failure) |
| Restore real token, restart, repeat failure | 201 (failed delivery was not stored) |

Use a fresh store for the first run. To reset only local test data, stop server and run `Remove-Item data/accepted.jsonl -ErrorAction SilentlyContinue`. Never reset production data. Do not capture credentials in screenshots.

## Duplicate policy and limitations

A duplicate is a repeat of all seven normalized fields (case-insensitive text, trimmed strings, normalized phone formatting). Different products or comments are distinct submissions. SHA-256 fingerprints of successful deliveries are appended to `data/accepted.jsonl` and loaded at startup. Concurrent identical requests are rejected while delivery is pending. Failed Telegram requests can be retried. This is a single-process local service, not a distributed transactional system: a crash after Telegram accepts a message but before local persistence, or an ambiguous network timeout, can cause a repeated message. The service binds to loopback; use TLS and appropriate access controls before external deployment. No real Telegram calls are made by `npm test`; tests inject a fake sender.

## GitHub

Create an empty repository named `crm-telegram-api`, then run:

```powershell
git init
git add .
git commit -m "Implement CRM Telegram API emulator"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/crm-telegram-api.git
git push -u origin main
```

Never commit `.env`, local data or screenshots containing secrets. Add sanitized screenshots to the repository if required.
