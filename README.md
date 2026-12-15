# Lottery Management System

A comprehensive web application built for managing lottery operations, designed specifically for lottery vendors and shop owners. The system streamlines lottery business management through secure user authentication, shop management, daily transaction recording, and multi-day order planning for both NLB (National Lottery Board) and DLB (Development Lottery Board) lotteries.

## 🔧 Technologies Used

```javascript
technologies: [
  'Next.js', 
  'React', 
  'JavaScript', 
  'PostgreSQL',
  'PostgreSQL-backed Sessions',
  'Tailwind CSS',
  'Node.js',
  'REST APIs',
  'Argon2id and Bcrypt',
  'Nodemailer'
]
```

## 🎯 Project Highlights

- **Shared workspace:** Database-provisioned operators can be given read-only or read-and-write access to the lottery workspace.
- **Real-time Analytics:** Live dashboard with financial summaries and unbalanced record alerts
- **Data Integrity:** Automatic balance validation and error detection
- **User Experience:** Intuitive dashboard with quick access navigation
- **Scalability:** Built with Next.js for easy deployment and scaling

A robust web application built with **Next.js** and **PostgreSQL** to manage lottery operations. This system lets you track shops, record daily lottery transactions, manage orders for the next three days, and handle user authentication—all wrapped in a user-friendly, secure, and responsive interface.

---

## 📋 Overview

The **Lottery Management System** is your go-to tool for streamlining lottery-related tasks. Whether you're adding or removing shops, keeping daily records of lottery sales, or planning orders for NLB and DLB lotteries, this app has you covered. It’s built for vendors who need an efficient way to manage their operations.

### Key Features
- **🔐 Authentication System**
  - Email and password login for accounts provisioned by a database administrator
  - PostgreSQL-backed sessions with HTTP-only cookies and automatic renewal
  - Email password recovery with expiring, single-use links

- **🏪 Shop Management**
  - Add, edit, and manage multiple lottery shops with contact details
  - Store comprehensive business information including name, contact, and address
  - CRUD operations with data validation

- **📊 Daily Lottery Records**
  - Comprehensive daily transaction logging with financial analytics
  - Record specifics like price per lottery, quantity, total worth, cash given, tickets returned, and special notes
  - Real-time balance checking and error detection
  - Support for both NLB and DLB lottery types with separate tracking

- **📋 Order Management**
  - Plan lottery orders for the next three days in advance
  - Separate tables for NLB (National Lottery Board) and DLB (Development Lottery Board)
  - Edit orders with save and cancel options
  - Automatic date progression for seamless planning

- **💰 Financial Analytics**
  - Real-time calculation of profits, losses, and unbalanced records
  - Comprehensive reporting with ticket counts and revenue tracking
  - Balance verification and discrepancy alerts
  - Loan tracking and financial summaries

- **🎫 Dual Lottery Support**
  - Complete management for both NLB and DLB lottery systems
  - Category-specific data handling and reporting
  - Separate analytics and order management

- **📱 Database Integration**
  - PostgreSQL-powered with optimized database schema
  - Connection pooling for reliable performance
  - API routes to fetch and update data smoothly
  - Automated backup and data integrity checks

- **🎨 UI/UX**
  - Responsive layout with modern Tailwind CSS styling
  - Side-by-side NLB and DLB tables for easy comparison
  - Loading indicators and error messages for seamless experience
  - Mobile-friendly interface with intuitive navigation
  - Real-time dashboard with personalized greetings

- **🔒 Security**
  - Read and write permissions checked against the current account on every business API request
  - Argon2id for new passwords, with existing bcrypt passwords supported at sign-in
  - Environment-based configuration for sensitive data protection
  - SSL certificate integration for secure connections

## 🏗️ Technical Implementation

### **Frontend Architecture**
- **Next.js 15** with React 19 for server-side rendering and optimal performance
- **Tailwind CSS** for responsive and modern design system
- **Component-based architecture** with reusable UI components
- **Client-side state management** with React hooks

### **Backend Infrastructure**
- **Next.js API routes** with serverless architecture
- **RESTful API design** for clean data operations
- **Server-side checks** on protected pages and API routes
- **Error handling** with comprehensive logging

### **Database Design**
- **PostgreSQL** with optimized schema design
- **Connection pooling** for reliable data storage and performance
- **Relational data modeling** with proper foreign key constraints
- **Data validation** at both client and server levels

### **Security Implementation**
- **PostgreSQL-backed session tokens** with HTTP-only cookies, background rotation, and server-side revocation
- **Argon2id password hashing** with support for legacy bcrypt hashes
- **Environment-based configuration** for sensitive data
- **SSL certificate integration** for secure connections

### **Core Functionalities**
1. **Dashboard:** Personalized greeting with system status and quick access cards
2. **Shop Management:** CRUD operations for lottery shop information
3. **Daily Records:** Transaction logging with NLB/DLB breakdown and financial tracking
4. **Order Planning:** 3-day advance ordering system with editable quantities
5. **Analytics:** Comprehensive reporting with ticket counts, revenue tracking, and balance verification

### **Database Schema**
- **Users table:** Authentication credentials and user profiles
- **Shops table:** Business information and contact details
- **Lottery types:** NLB/DLB categorization with pricing
- **Orders table:** Advance planning and quantity management
- **Daily records:** Transaction history and financial data
- **Loan records:** Financial tracking and credit management

## 💼 Business Value

This system digitizes traditional lottery business operations, reducing manual errors, providing real-time financial insights, and streamlining daily workflows for lottery vendors. It ensures accurate record-keeping and helps business owners make data-driven decisions through:

- **Automated Calculations:** Eliminates manual arithmetic errors
- **Real-time Monitoring:** Instant alerts for unbalanced transactions
- **Historical Data:** Comprehensive reporting for business analysis
- **Scalable Operations:** Support for multiple shops and lottery types
- **Financial Transparency:** Clear profit/loss tracking and audit trails

---

## 🚀 Getting Started

### Run locally against Supabase

1. Install Node.js 24 LTS. Open the `lottery/` application directory and run `npm ci`.
2. Import the snapshot if your Supabase project is empty. Then run the PostgreSQL [auth migration](lottery/sql/supabase/auth.sql) once in the project's SQL Editor. It adds the auth tables and grants the existing owner read and write access while preserving the password hash.
3. Create `lottery/.env.local` using [the example](lottery/.env.example). Set `DATABASE_URL` to your Session pooler URL from Supabase Connect. Replace the password placeholder with the URL-encoded password and remove the brackets. Set `DATABASE_CA_FILE` to the path to the Supabase root certificate, relative to the app directory or as an absolute path. [Supabase SSL guide](https://supabase.com/docs/guides/database/psql)
4. Set `APP_ORIGIN=http://localhost:3000`, run `npm run dev`, and open exactly that origin. Sign in using your existing password. Local tests against Supabase will use that project's data.

### Deploy with Supabase

- Set `DATABASE_URL` to a Supabase PostgreSQL connection URL. The Session pooler on port `5432` works for local development and long-lived servers. For a serverless deployment, copy the Transaction pooler URL from Connect. The app uses unnamed parameterized queries and qualifies tables with `lottery.`, so it works with either pooler mode. [Supabase pooler guidance](https://supabase.com/docs/guides/database/connecting-to-postgres)
- Set `DATABASE_CA` to the full PEM contents of your Supabase root certificate. The app verifies the remote certificate and hostname. `DATABASE_CA_FILE` can be used where the host has the certificate file available.
- Set `APP_ORIGIN` to the exact live HTTPS origin. Keep `EMAIL_USER` and `EMAIL_PASS` configured to enable Gmail password recovery. Redis is optional. Set `REDIS_URL` or retain your existing `REDIS_HOST` settings if you use a cache. Set `AUTH_CLIENT_IP_HEADER` only when your trusted proxy overwrites it with one IP address.
- Verify the owner can sign in, view records, and save a test change before routing users to the deployment. Reconcile any changes made on Aiven after the imported snapshot before switching production traffic.

### Database-managed accounts and sessions

- Use [`manage_accounts.sql`](lottery/sql/supabase/manage_accounts.sql) to create accounts, change permissions, disable accounts, or set passwords. Use `read` for viewing data and `read_write` for viewing and modifying it. Both permissions apply to the shared workspace. New accounts must have a verified email address for recovery.
- From the `lottery` directory, run `node scripts/hash-password.mjs` and enter a password at the hidden prompt. Copy the resulting Argon2id hash into the admin SQL. Existing bcrypt passwords still work.
- Users sign in once after the upgrade to establish a new session. The session lasts 180 days from its last renewal. While the app is visible, it checks for renewal in the background and rotates the session token once a day. Logout, password reset, and account disablement revoke access server-side.
- Run [`auth_cleanup.sql`](lottery/sql/supabase/auth_cleanup.sql) periodically, such as daily, to remove expired auth data.

### Daily draw results

Apply [the draw results migration](lottery/sql/supabase/draw_results.sql) after the auth migration. Accounts with `read_write` access can open **Publish Draw Results** from the dashboard and enter results for any DLB or NLB lottery on the selected date. Anyone can open **/results** directly without signing in. Both pages show all lotteries for the selected date and support finding published results by draw number across dates.

Use **Fetch official results** to read draws from the [DLB](https://dlb.lk/result/en) and [NLB](https://www.nlb.lk/results) sites. The fetch date defaults to yesterday before 6 p.m. Sri Lanka time and today from 6 p.m. Choose a different date in **Date to fetch** to load it directly. The publisher page opens that date after fetching. The importer checks the latest listings and the first archive page when a lottery has a newer draw. Open **Review official draw** to load the published values and the source link into the existing form. Results become public only after a publisher clicks **Publish result**.

The scraper uses the shared [draw format validator](lottery/src/lib/draw-results.mjs) before offering any result. DLB is fetched directly. NLB is loaded in Chromium because its results page requires a browser load. The deployment bundles Chromium for Linux. For local development, the app can use the installed Chrome or Edge at the standard path, or you can set `LOTTERY_CHROME_PATH` to the browser executable. Run the parser checks from `lottery/` with `node --test test/official-result-parsers.test.mjs`.

### Moving an Aiven MySQL dump to Supabase

The dump converter creates a PostgreSQL import for the current Lottery schema. Run it from the repository root with a fresh output filename.

```powershell
node lottery/scripts/convert-mysql-dump.mjs .\dump-defaultdb-202611302129.sql .\.migration-local\defaultdb-postgres.sql
```

Keep the source dump and the generated SQL private. Both contain account hashes and business records. The import creates a new `lottery` schema in one transaction and verifies the row count of each table before committing. Keep `lottery` out of the Supabase Data API's exposed schemas. [Supabase guide to custom schemas](https://supabase.com/docs/guides/api/using-custom-schemas)

In the Supabase dashboard, open **Connect → Session pooler** and copy the host and username. Download the database root certificate from **Database Settings**. The import command prompts for the project database password without displaying it. [Supabase connection and SSL guide](https://supabase.com/docs/guides/database/psql)

```powershell
npm install --prefix .migration-local --no-save --package-lock=false pg
node lottery/scripts/import-supabase.mjs .\.migration-local\defaultdb-postgres.sql 'YOUR_POOLER_HOST' 'postgres.YOUR_PROJECT_REF' 'C:/path/to/prod-supabase.cer'
```

After the import, select the `lottery` schema in Supabase Table Editor. Use a fresh Aiven dump for the final data transfer if the source has received writes since the export. Apply the PostgreSQL [auth setup](lottery/sql/supabase/auth.sql) once after importing the final snapshot.

---

## 🖥️ Usage
<img width="1890" height="934" alt="image" src="https://github.com/user-attachments/assets/e78fcb7e-73b9-48a6-8885-776278218788" />

### 1. **Login**
- Sign in with your Gmail and password. Use the “Forgot Password” link to reset via email if needed.
![image](https://github.com/user-attachments/assets/425207aa-c3d6-400e-b2ae-759ddad97176)

### 2. **Manage Shops**
- Head to the dashboard to add, edit, or remove shops. Fill in details like name, contact, and address.
![image](https://github.com/user-attachments/assets/575bb735-e28b-438d-9700-4b14c6c62504)

### 3. **Daily Records**
- Go to “Lottery Records” to log daily transactions for each shop—price, quantity, cash, returns, and notes.
![2025-04-15 02 06 04](https://github.com/user-attachments/assets/1aea94c9-e6db-4560-afd9-b362ac1def6a)

- records
![image](https://github.com/user-attachments/assets/233878c0-d019-41c1-ab55-a680adfc9122)

### 4. **Order Management**
- Visit “Orders” to schedule lottery orders for the next three days.
![image](https://github.com/user-attachments/assets/9746b72b-d0e9-4b95-b411-1af3153d7355)

- Edit NLB and DLB quantities in their respective tables, then save or cancel your changes.
![image](https://github.com/user-attachments/assets/924541db-1567-4708-8574-07c461b78df6)

---

## 🛠️ Tech Stack
- **Frontend**: Next.js 15, React 19, Tailwind CSS
- **Backend**: Next.js API Routes, Node.js
- **Database**: PostgreSQL with connection pooling
- **Authentication**: PostgreSQL-backed sessions, HTTP-only cookies, Argon2id, and legacy bcrypt
- **Additional**: Nodemailer, React Icons, ESLint

## 🚀 Deployment & Performance
- **Optimized Build:** Next.js production build with Turbopack
- **SSL Integration:** Secure certificate management
- **Environment Configuration:** Development and production settings
- **Database Optimization:** Connection pooling for efficiency
- **Performance Monitoring:** Real-time system status tracking

---

## 🤝 Contributing
Want to help out? Here’s how:
1. Fork the repo.
2. Create a branch (`git checkout -b feature/your-feature`).
3. Commit your changes (`git commit -m "Add your feature"`).
4. Push it (`git push origin feature/your-feature`).
5. Open a Pull Request.

---


---

## 📬 Contact
Got questions? Hit me up:
- **GitHub**: [IllangasingheIMDP](https://github.com/IllangasingheIMDP)
- **Email**: dasunpramodya616@gmail.com

---

![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=next.js&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)

⭐ **Give this repo a star** if it’s useful to you! ⭐
