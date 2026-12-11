# 🌿 Smart Waste Management System

Built a full-stack Smart Waste Management System (MERN + PWA) that enables citizens to report geo-tagged waste complaints with photo uploads, schedule doorstep e-waste pickups, locate nearby recycling centers on an interactive Leaflet map, and earn Eco Points. Integrated EcoBot, a 24/7 AI assistant powered by the Google Gemini API (with a zero-cost local MongoDB fallback) supporting English and Hinglish, alongside a full Admin Dashboard with real-time Socket.io, Email (Nodemailer), and SMS (Twilio) notifications, JWT + Google OAuth 2.0 security, and Light/Dark mode support.


---

## 📖 What Is This Project?

**Smart Waste Management System** is an end-to-end web application (and installable Progressive Web App) designed to modernize urban waste reporting and municipal response. It connects citizens, waste collection centers, and city administrators on a single real-time platform.

### 🎯 Why Was It Built?
Traditional municipal waste reporting suffers from slow manual processes, lack of transparency, unverified dumping locations, and poor citizen awareness around waste segregation and e-waste disposal. This project solves those gaps by providing:
- **Instant digital reporting** with photo evidence and GPS/location tagging.
- **Transparent live tracking** so citizens always know the status of their complaint.
- **Dedicated e-waste logistics** to keep hazardous electronics out of general landfills.
- **24/7 AI assistance (EcoBot)** so anyone can get instant disposal tips or check their account status in plain English or Hinglish.

---

## 🔄 How It Works (Short Flow)

```text
1. Citizen / Guest
   ├── Browse Map View (Leaflet) for nearby verified Waste & Recycling Centers
   ├── Read Awareness Hub articles on waste segregation & sustainability
   └── Chat with EcoBot (AI + Live DB) for disposal tips or platform help

2. Authenticated Citizen
   ├── File Complaint (Photo + Location + Description) ──▶ AI auto-suggests waste category
   ├── Schedule E-Waste Pickup (Item type, quantity, address, preferred date)
   └── Track status in real time & earn Eco Points when issues are resolved

3. Municipal Admin
   ├── Monitor KPIs & analytics on the Admin Dashboard
   ├── Update complaint/pickup statuses & add officer resolution notes
   └── Trigger automated In-App (Socket.io), Email (Nodemailer), & SMS (Twilio) alerts
```

---

## ✨ Key Features

- **📸 Smart Complaint System**: File waste complaints with Multer image uploads (up to 5 MB), location details, and real-time status tracking (`pending` → `in_progress` → `resolved` / `rejected`).
- **🤖 AI Category Detection & EcoBot Assistant**:
  - Automatic waste category classification (`garbage_overflow`, `illegal_dumping`, `littering`, `hazardous_waste`, `drainage_blockage`, `other`).
  - **EcoBot** floating assistant powered by **Google Gemini API (free tier)** with a **zero-cost local MongoDB + knowledge-base fallback**. Supports English & Hinglish, fetches live user complaints/eco-points/pickups, renders clickable in-app navigation pills, and features a draggable, resizable, dark-mode-aware UI.
- **🔌 Doorstep E-Waste Pickup**: Schedule collection for electronics and hazardous e-waste with status updates.
- **🗺️ Interactive Waste Center Map**: Powered by **Leaflet & React-Leaflet** to locate nearby collection/recycling hubs, operating hours, ratings, and accepted waste types.
- **📚 Awareness Hub**: Educational articles on recycling, composting, and proper disposal practices.
- **🏆 Eco Points Gamification**: Citizens earn Eco Points for civic participation and resolved reports.
- **📊 Admin Command Center**: Full analytics, complaint lifecycle management, e-waste pickup management, and user moderation (block/unblock).
- **🔔 Multi-Channel Notifications**: Real-time in-app notifications via **Socket.io**, email alerts via **Nodemailer**, and SMS alerts via **Twilio**.
- **🌗 Dark Mode & PWA Ready**: Full light/dark theme switching (`ThemeContext`), offline status banner, and installable PWA (`manifest.json` + service worker `sw.js`).

---

## 💡 Benefits

- **For Citizens**: Faster issue resolution, full visibility into municipal action, easy e-waste disposal, and instant guidance on what goes in which bin.
- **For Municipalities & Admins**: Structured, geo-located, pre-categorized complaints with photo proof — reducing inspection overhead and improving response times.
- **For the Environment**: Higher recycling rates, safer e-waste handling, and cleaner neighborhoods through community participation.

---

## 🛠️ Technical Architecture & Stack

| Layer | Technologies |
|-------|-------------|
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, React Router v6, Context API, Axios |
| **Maps & Real-Time UI** | Leaflet, `react-leaflet`, `socket.io-client` |
| **Backend** | Node.js, Express.js, Socket.io |
| **Database** | MongoDB + Mongoose ODM (6 core schemas) |
| **Authentication & Security** | JWT (`jsonwebtoken`), Google OAuth 2.0 (`passport-google-oauth20`), `bcryptjs`, `helmet`, `cors`, `express-rate-limit`, `express-validator` |
| **AI & NLP** | Google Gemini API (`gemini-flash-lite-latest`, `gemini-3.5-flash-lite`), OpenAI fallback, Local DB + Rule-based fallback |
| **File Uploads & Logging** | Multer (local `/uploads` static serving), Winston, Morgan |
| **Notifications** | Socket.io (Real-time), Nodemailer (SMTP Email), Twilio (SMS) |

### 📁 Project Structure

```text
Smart-waste-management/
├── backend/
│   ├── server.js                  # HTTP server + Socket.io bootstrap
│   ├── src/
│   │   ├── app.js                 # Express app, Helmet, CORS, Rate Limiter, Routes
│   │   ├── config/                # DB connection & Passport Google OAuth config
│   │   ├── controllers/           # Route handlers (auth, complaints, ewaste, admin, chat, etc.)
│   │   ├── middlewares/           # Auth (protect, optionalAuth, adminOnly), errorHandler, rateLimiter
│   │   ├── models/                # User, Complaint, EWastePickup, WasteCenter, AwarenessArticle, Notification
│   │   ├── routes/                # /api/auth, /api/complaints, /api/ewaste, /api/admin, /api/users, /api/awareness, /api/chat
│   │   ├── services/              # aiService, emailService, smsService, notificationService
│   │   └── utils/                 # seeder.js, logger.js
├── frontend/
│   ├── public/                    # manifest.json, sw.js, icons
│   ├── src/
│   │   ├── context/               # AuthContext, ThemeContext, NotificationContext, ComplaintContext, ToastContext
│   │   ├── components/            # Navbar, Footer, WasteAssistant (EcoBot), OfflineBanner, InstallPwaPrompt
│   │   ├── pages/                 # Home, FileComplaint, TrackComplaint, EWasteRequest, MapView, AwarenessHub, AdminDashboard, Profile, Auth pages
│   │   ├── services/              # Axios API service modules
│   │   └── routes.jsx             # Application routing
└── docs/                          # API, Schema, Deployment, User Guide, & Interview docs
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** (v18+ recommended)
- **MongoDB** (local instance or MongoDB Atlas URI)

### 1. Backend Setup
```bash
cd backend
cp .env.example .env
# Update .env with your MONGO_URI, JWT_SECRET, and optional GEMINI_API_KEY / OAuth / SMTP / Twilio keys
npm install
npm run seed    # Seeds sample users, waste centers, complaints, and awareness articles
npm run dev     # Starts server on http://localhost:5000
```

### 2. Frontend Setup
```bash
# Open a new terminal
cd frontend
cp .env.example .env
npm install
npm run dev     # Starts Vite dev server on http://localhost:5173
```

### 3. Visit the App
- **Frontend**: `http://localhost:5173`
- **Backend Health Check**: `http://localhost:5000/health`

---

## 🔑 Seeded Demo Accounts

| Role | Email | Password |
|------|-------|----------|
| **Admin** | `admin@smartwaste.com` | `Admin@123` |
| **Citizen** | `jane@example.com` | `User@123` |

---

## ⚙️ Environment Variables

### Backend (`backend/.env`)
- **Core**: `NODE_ENV`, `PORT`, `FRONTEND_URL`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRE`
- **AI (Free Tier)**: `GEMINI_API_KEY` (optional `OPENAI_API_KEY`) — *works with local fallback even without an API key*
- **Google OAuth**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`
- **Email & SMS**: `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`
- **Uploads**: `MAX_FILE_SIZE` (default `5242880` bytes / 5 MB)

### Frontend (`frontend/.env`)
- `VITE_API_URL=http://localhost:5000/api`

---

## 📚 Documentation

- [API Documentation](docs/API_DOCUMENTATION.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [User Guide](docs/USER_GUIDE.md)
- [Interview Prep & Architecture Notes](docs/INTERVIEW_PREP.md)
