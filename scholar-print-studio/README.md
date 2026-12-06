# Scholar Print Studio

Online ordering portal for a conference/academic poster printing business —
customer accounts, poster order form with file upload, and an order-status
dashboard. Built with Next.js + Supabase (auth, database, file storage).

## What's here

- `/` — marketing homepage
- `/signup`, `/login` — customer accounts
- `/order` — dedicated order form + poster file upload (also available on `/`)
- `/faq` — academic and conference poster printing FAQs
- `/contact` — order support, conference pricing, and onsite printing inquiries
- `/dashboard` — a logged-in customer's own orders and their status
- `supabase/schema.sql` — the database tables, security rules, and storage
  bucket, meant to be run once in Supabase

## One-time setup

### 1. Run the database schema
In your Supabase project, go to **SQL Editor > New query**, paste in the
entire contents of `supabase/schema.sql`, and run it. This creates:
- a `profiles` table (auto-filled when someone signs up)
- an `orders` table
- an `order_files` table
- a private `poster-files` storage bucket for uploaded posters
- security rules so customers can only ever see their own orders/files

### 2. Add your environment variables
Copy `.env.example` to `.env.local` and fill in your Supabase project's URL
and anon key (found in **Settings > API** in the Supabase dashboard). Keep
real credentials in `.env.local` or your deployment's environment settings,
not in `.env.example`.

### 3. Install and run locally
```bash
npm install
npm run dev
```
Visit http://localhost:3000, sign up, and place a test order to confirm it
all works end to end.

### 4. Push to GitHub
```bash
git init
git add .
git commit -m "Initial Scholar Print Studio site"
git branch -M main
git remote add origin https://github.com/<your-username>/scholar-print-studio.git
git push -u origin main
```

### 5. Deploy on Vercel
- Go to vercel.com, click **New Project**, and import the GitHub repo
- In the project's **Environment Variables** settings, add the required
  variables from your `.env.local`
- Set `NEXT_PUBLIC_SITE_URL` to your public production domain (for example,
  `https://your-domain.ca`), not a Vercel deployment URL
- Deploy — you'll get a live URL immediately (e.g.
  `scholar-print-studio.vercel.app`)
- Every time you `git push`, Vercel redeploys automatically

### Configure confirmation links and email sender
- In Supabase **Authentication > URL Configuration**, set the Site URL to the
  same public domain and allow the `/auth/callback` redirect on that domain.
- To send auth emails from your own address, configure custom SMTP in Supabase
  Authentication settings. Use your email provider's SMTP details, set the
  sender to `support@scholarprint.ca`, and verify the domain's SPF/DKIM records
  with that provider.

### Configure order emails
- Apply `supabase/migrations/20261201140000_promo_confirmation_email.sql` to
  the Supabase database before deploying.
- Add `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` to
  Vercel. For Namecheap Private Email, use `mail.privateemail.com` on port
  `465` (or `587`); use the complete mailbox address for both username and
  sender, with `SMTP_FROM` set to the bare address (no display name).
  For cPanel email, use the outgoing server settings shown in **Connect Devices**.
- These SMTP variables are separate from Supabase Auth's SMTP settings. They
  send confirmation emails for legacy `UWPsych389` orders and order progress
  notifications to customers. New uses of `UWPsych389` are disabled.

### Manage order progress
- Apply `supabase/migrations/20261203000000_order_status_tracking.sql` to an
  existing Supabase database before deploying.
- Apply `supabase/migrations/20261203223000_create_paid_orders_after_payment.sql`
  after the status-tracking migration. Existing databases need both migrations;
  fresh databases created from `supabase/schema.sql` already include them.
- Apply `supabase/migrations/20261204110000_add_print_resolution_preflight.sql`
  after the paid-order migration to store each order's low-resolution warning
  count and customer acknowledgment.
- Sign in with an admin account and open `/admin/orders` to update paid orders.
  Customers see a timestamped progress history in **My Orders** and receive
  an email after each status change. If an email fails, the admin page shows
  the error and offers a retry button.

### Order creation after payment
- Checkout details and the uploaded file are staged until Stripe confirms
  payment. The order and its file record are created atomically from the
  verified Stripe session; abandoned sessions' temporary uploads are removed
  when Stripe expires the session.
- Ensure the Stripe webhook is configured for `checkout.session.completed` and
  `checkout.session.expired`, with `STRIPE_WEBHOOK_SECRET` set in the app.

### Print-resolution preflight
- The order form checks embedded raster images in the first PDF page or PPTX
  slide, overlays images below 100 effective DPI, and requires acknowledgment
  before payment when warnings are present. Vector artwork is not flagged.
- A warning count and acknowledgment are saved on paid orders. The proof
  viewer includes a 1:1 print-scale zoom control for inspecting image sharpness.

### 6. Make yourself an admin
Sign up on the live site once with your own email, then in the Supabase
**SQL Editor**, run:
```sql
update public.profiles set is_admin = true where email = 'you@example.com';
```
This enables the admin-only order management page at `/admin/orders`.

### Conference and class pricing
- Apply `supabase/migrations/20261205143000_conference_promo_codes.sql` to
  existing databases before using conference codes. Fresh databases created
  from `supabase/schema.sql` already include the conference promotion table.
- From **My Orders**, open **Conference codes** to create and manage private
  attendee codes using the pledged-volume tiers. Student pricing for class
  conferences and onsite printing are available by request through `/contact`.
