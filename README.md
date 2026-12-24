# HisabKitab — Smart Ledger, Lending & Expense Tracker

An offline-first, cross-platform (**Android, iOS, Windows, and Web**) general ledger, lending/borrowing tracker, and office/personal expense manager designed for all age groups.

**Live Web App**: https://hisab-kitab-navy-eight.vercel.app

---

## Key Features

- **Mobile Number + OTP Login**: Quick onboarding with country code support (defaults to `+91`) and 6-digit OTP verification.
- **Multi-Book Workspaces**: Separate books for *Personal & Lendings*, *Office Expenses*, *Business*, or custom ledgers without mixing balances, plus 1-click **Clear Book Data** in Settings.
- **Party-Wise Khata & Partial Repayments**:
  - Track **You Gave (Udhar)** and **You Got (Jama / Amount Received)** per person or vendor.
  - Automatic running net balance, overdue badges, and soft-delete audit history.
- **Indian Interest & Repayment Calculator**:
  - Specify **Interest Rate (%)** on **Daily**, **Monthly**, or **Yearly** basis, and **Repayment Frequency** (*Daily*, *Monthly*, or *One-time*).
  - Automatically computes **Per Day Interest** and **Per Month Interest**, updating dynamically as partial repayments are recorded.
- **UPI QR Payment Requests**:
  - Generate a scannable `upi://pay` QR code directly on any receivable party card for instant settlement.
- **Office & Personal Expense Tracking**:
  - Categorized expenses (*Office Supplies, Travel, Utilities, Food & Tea, Salaries, Rent, Maintenance, Misc*) with payment modes (*UPI, Cash, Bank, Card*).
  - Client-side compressed receipt photo attachments.
- **Homepage Forecasting & Analytics**:
  - Interactive **Recharts** **Cashflow & 3-Month Forecast** spline area chart comparing past 3 months' actuals against projected inflows, scheduled dues, and expenses.
  - **30-Day Projected Net**, **Expected Monthly Interest**, and **Expense Category Breakdown** donut chart.
  - 1-tap **Load Demo Data** on empty books to explore forecasts immediately.
- **Voice-First Entry**:
  - Tap the microphone and speak natural phrases (e.g., *"Gave 5000 to Ramesh due next Friday"* or *"Spent 350 on office tea"*) with a 1-tap confirmation card.
- **Due-Date Alerts & WhatsApp Reminders**:
  - Local mobile/desktop notifications (configurable in **Settings**) and 1-tap pre-filled WhatsApp payment reminders.
- **PDF & Excel Reports**:
  - Export **PDF Party Statements** and **Excel (`.xlsx`)** ledger & expense sheets.
- **Real-Time Firebase Sync & WhatsApp-Style Backup (in Settings)**:
  - **Firebase Firestore Sync**: Real-time multi-device sync across Android, iOS, and Windows keyed by your verified mobile number (`hisabkitab_users/{phone}`).
  - **Compact Local Backup**: Link a Google Account, choose auto-backup frequency (*Daily*, *Weekly*, or *Manual*), and export/restore Gzip-compressed `.hkb` backups.
- **Accessibility, Security & Localization**:
  - **Dark / Light Mode** toggle, **Senior-Friendly Simple Mode**, and **App PIN Lock**.
  - Defaults to **English** and **Indian Rupee (`₹`)**, with instant **Hindi (`हिन्दी`)** switching and multi-currency support (`INR`, `USD`, `EUR`, `GBP`, `AED`, `SGD`).

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, Lucide Icons, `qrcode.react`
- **Offline Storage & Cloud Sync**: Dexie.js (IndexedDB) + Firebase Firestore
- **Compression & Security**: `fflate` (Gzip), Web Crypto API (`AES-256-GCM`, `PBKDF2`, `SHA-256`)
- **Reports**: `jspdf`, `jspdf-autotable`, `xlsx`
- **Mobile (Android & iOS)**: Capacitor 7 (`@capacitor/core`, `@capacitor/local-notifications`)
- **Desktop (Windows)**: Electron (`electron/main.cjs`)
- **Testing & Hosting**: Vitest, Vercel

---

## Project Structure

```text
hisab-kitab/
├── capacitor.config.ts           # Android & iOS Capacitor configuration
├── electron/main.cjs             # Windows desktop wrapper
├── public/manifest.webmanifest   # PWA manifest
└── src/
    ├── App.tsx                   # Main app shell, hero dashboard, ledger & expenses views
    ├── components/               # MobileOtpLogin, DashboardCharts, TransactionModal, UpiQrModal, VoiceEntryModal, PinLockScreen
    ├── domain/                   # Types, ledger/interest/forecast math, and unit tests
    ├── i18n/                     # English & Hindi translations
    ├── pages/                    # SettingsPage (Backup & Sync, Firebase Sync, Alerts, PIN, Books, Clear Data)
    ├── security/                 # Crypto helpers (SHA-256, PBKDF2, AES-256-GCM)
    ├── services/
    │   ├── backup/               # Compact Gzip & encrypted .hkb backup engine
    │   ├── notifications/        # Local due-date notification & WhatsApp reminder service
    │   ├── reports/              # PDF & Excel exporters
    │   ├── sync/                 # Firebase Firestore real-time multi-device sync
    │   └── voice/                # Voice transcript NLP parser & tests
    ├── storage/                  # Dexie.js database, initialization & demo seeder
    └── utils/                    # Client-side receipt image compression
```

---

## Getting Started

```bash
# Install dependencies
npm install

# Run unit tests
npm test

# Start development server (Web)
npm run dev

# Build for production
npm run build
```

### Firebase Environment Variables (Optional for Custom Deployments)

Create `.env.local` (or configure in Vercel Environment Variables):

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

### Packaging for Mobile & Desktop

- **Android / iOS (Capacitor)**:
  ```bash
  npx cap add android   # or ios
  npm run cap:sync
  npx cap open android  # or ios
  ```
- **Windows Desktop (Electron)**:
  ```bash
  npm run build
  npm run electron:dev
  ```
