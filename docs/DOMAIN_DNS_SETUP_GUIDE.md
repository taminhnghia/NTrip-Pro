# Domain & DNS Setup Guide

1. In **Vercel → Project Settings → Domains**, add your apex domain (e.g., `ntrippro.example`) and `www` subdomain.
2. Add the exact DNS records shown by Vercel at your registrar:
   - Apex (`@`): `A` record pointing to the Vercel IP displayed in the dashboard.
   - `www`: `CNAME` pointing to `cname.vercel-dns.com`.
3. Wait for DNS propagation and verify Vercel provisions automatic TLS/HTTPS certificates.
4. Set canonical redirect (`www` → apex or apex → `www`) inside Vercel Domains.
5. Update environment variables after cutover:
   - `VITE_PUBLIC_APP_URL=https://<your-domain>`
   - `VITE_API_BASE_URL=https://<your-domain>`
   - `APP_URL=https://<your-domain>`
6. Update callback/redirect URLs in **Supabase Auth**, **payOS Merchant Portal** (`https://<your-domain>/api/payments/payos/webhook`), and **Resend** DNS (SPF, DKIM, DMARC).
