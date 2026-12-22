# Momo Store — Complete Starter Project

A responsive digital-goods storefront with custom quantity orders, USD/KHR display, manual KHQR payment review, manual fulfillment, and a protected admin dashboard.

## Requirements
- Node.js 20+
- MySQL 8+
- A domain and HTTPS for production

## 1. Install
```bash
npm install
```

## 2. Create database
Create a MySQL database/user, then import:
```bash
mysql -u root -p < schema.sql
```
Set the matching credentials in `.env`:
```bash
cp .env.example .env
```
Edit `.env`. `SESSION_SECRET` must be a long random secret (32+ characters).

## 3. Create your first admin
```bash
npm run admin:create
```
Use a unique username and a strong password of at least 12 characters. Do not share admin credentials.

## 4. Run locally
```bash
npm start
```
Open:
- Store: http://localhost:3000
- Admin: http://localhost:3000/admin.html

## 5. Configure the shop
1. Sign in to Admin.
2. Set store name, USD price per Robux, and USD-to-KHR display rate.
3. Upload your own genuine ABA, ACLEDA, and Wing KHQR images.
4. Set your Telegram support link.
5. Create a test order and verify the full workflow before launch.

## Telegram order alerts (optional)
Create a Telegram bot with `@BotFather`, add it to your private chat or group, and set
`TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in `.env`. New custom orders will then be
sent to that chat. Keep the bot token server-side and never put it in `public/`.

## Order workflow
1. Customer enters Roblox username, custom Robux quantity, currency, and payment method.
2. Server calculates the price using the admin-configured unit price.
3. Customer sees the correct KHQR image and uploads a payment screenshot.
4. Admin verifies the payment in the bank app and updates order status.
5. Admin fulfills the order manually using a method permitted by Roblox, then marks it completed.
6. Customer can check the status using the order code.

## Important production checklist
- Deploy behind HTTPS. Set `NODE_ENV=production`, use a secure `SESSION_SECRET`, and configure a reverse proxy.
- Restrict database access to the application host; use a dedicated least-privilege DB user.
- Back up the database, `uploads/` directory, and `private-proofs/` directory regularly.
- Keep Node.js and dependencies patched.
- Add a privacy policy, terms, refund policy, and contact details before accepting real orders.
- Confirm that your product, pricing, payment, and delivery workflow comply with Roblox terms and local law.
- Never request Roblox passwords, 2FA codes, recovery codes, or session cookies.
- Do not treat a screenshot as proof of settled funds. Verify each transaction directly in the official banking app.
- This starter does not integrate a bank payment API, automatic KHQR verification, automatic Robux delivery, or email/SMS. Telegram alerts are available when configured in `.env`.
- QR images are stored in `uploads/`; payment proofs are stored in `private-proofs/` and can only be viewed by an authenticated admin. For larger production deployments, use private object storage and malware scanning.
- Consider adding CSRF protection and an audit log before a high-volume public launch.

## Security notes
- Admin passwords are stored as bcrypt hashes.
- Admin sessions use HTTP-only, SameSite cookies and MySQL session storage.
- Login and order endpoints are rate-limited.
- Server-side validation is applied to order inputs and admin updates.
- Uploads are limited to JPG/PNG/WEBP and 4 MB.
- Do not expose the MySQL port publicly.
