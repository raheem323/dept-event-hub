# DeptEventHub — Real-Time College Department Event Management Web App

A formal dark-theme web platform for college departments to run multi-event fests (e.g., *Neural Tornado*) and internal/external hackathons—replacing Google Forms and paper registration desks.

## Architecture (₹0 Free Stack — Zero Sleep Delay)
- **Frontend + Python Backend**: **Vercel** (Free Hobby Plan — React + Vite + Tailwind CSS at `/` and Python FastAPI Serverless Functions at `/api/*`)
- **Auth, Live DB & Push Alerts**: **Firebase** (Free Spark Plan — Email/Password Auth, Cloud Firestore real-time listeners, Firebase Cloud Messaging)
- **Admin Assets**: **Cloudinary** (Free Tier — Department PhonePe QR image & blank Canva Certificate PNG templates)
- **Batch Email Alerts**: **Brevo** (Free Tier — 300 emails/day via fast HTTP API)

---

## Step-by-Step Setup & Deployment Guide

### 1. Firebase Setup (Spark Free Plan — No Credit Card Needed)
1. Go to [Firebase Console](https://console.firebase.google.com/) and create a project.
2. Enable **Authentication → Sign-in method → Email/Password** (do not enable Google Sign-In).
3. Create **Cloud Firestore** in Production mode and deploy `firestore.rules` & `firestore.indexes.json` from this repo.
4. Go to **Project Settings → General → Your Apps → Web App** and copy the Firebase config values into `.env`.
5. Go to **Project Settings → Cloud Messaging → Web Push certificates** and generate a **Key pair (VAPID key)** for `VITE_FIREBASE_VAPID_KEY`. Also paste your web config into `public/firebase-messaging-sw.js`.
6. Go to **Project Settings → Service Accounts → Generate new private key**, download `serviceAccountKey.json`, and base64-encode it:
   ```bash
   base64 -w 0 serviceAccountKey.json
   ```
   Paste the output into `FIREBASE_SERVICE_ACCOUNT_B64`.

### 2. Cloudinary Setup (Admin PhonePe QR & Canva Certificate Templates)
1. Create a free account at [Cloudinary](https://cloudinary.com/).
2. Copy your **Cloud Name** into `VITE_CLOUDINARY_CLOUD_NAME`.
3. Go to **Settings → Upload → Upload presets → Add upload preset**, set **Signing Mode = Unsigned**, and copy the preset name into `VITE_CLOUDINARY_UPLOAD_PRESET`.

### 3. Brevo Email Setup (Live Schedule Change Alerts)
1. Create a free account at [Brevo](https://www.brevo.com/).
2. Verify your sender email and generate an API key under **SMTP & API → API Keys**.
3. Add `BREVO_API_KEY` and `SENDER_EMAIL` to your environment variables.

### 4. Create Your First Admin Account
1. Run the app locally or on Vercel and register once as a Student using your Admin email.
2. In **Firebase Console → Firestore → `users` → `<your-uid>`**, change `role` from `"student"` to `"admin"`.
3. Sign out and sign back in—you now have full **Admin Command Dashboard** access and can assign Faculty Coordinators and Volunteers right from the UI.

### 5. Local Development
```bash
# Terminal 1: Python FastAPI backend
cd dept-event-hub
python3 -m venv .venv && source .venv/bin/activate
pip install -r api/requirements.txt
uvicorn api.index:app --reload --port 8000

# Terminal 2: React Vite frontend
npm install
cp .env.example .env   # Fill in your keys
npm run dev
```

### 6. Deploy to Vercel (One Command or GitHub Import)
1. Push this folder to a GitHub repository.
2. Go to [Vercel](https://vercel.com/) → **Add New Project** → Import your repo.
3. Add all environment variables from `.env.example` in **Vercel Project Settings → Environment Variables**.
4. Click **Deploy** — Vercel automatically builds React (`dist/`) and deploys `/api/*` as zero-sleep Python FastAPI serverless functions.
