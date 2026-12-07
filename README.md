<div align="center">

# 💻 WebDev Playground

A full-stack online IDE and cloud compiler for writing, running, and saving code directly in the browser.  
Supports **Python, C, C++, Java, JavaScript, and HTML/CSS/JS** with an interactive terminal, cloud snippet management, OAuth authentication, and Docker deployment.

**🌐 Live Website:** [webdev-playground-945f4.web.app](https://webdev-playground-945f4.web.app)

<br />

<img src="./public/readme.png" alt="WebDev Playground Screenshot" width="720" />

</div>

---

## ✨ Features

| Feature                                    | Description                                                                                                                                                                                                                                  |
| :----------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **💻 6-Language Online Compiler**          | CodeMirror 6 editor (`@uiw/react-codemirror`) supporting Python, C, C++, Java, JavaScript, and HTML/CSS/JS with syntax highlighting, bracket matching, and persistent output per language.                                                   |
| **⚡ Interactive Terminal & Live Preview** | Multi-provider execution pipeline with automatic fallback (`Compiler Explorer`, `Wandbox`, `Codapi`) and runtime inline `stdin` prompt detection, plus a sandboxed `iframe` preview with a `postMessage` JS console bridge for web projects. |
| **☁️ Saved Programs Dashboard**            | Saves user programs in PostgreSQL (Supabase) so signed-in users can search, filter by language, reopen in the editor, download source files, or delete programs from `/saved`.                                                               |
| **🔐 Authentication & OAuth**              | Supports email/password signup and login with JWT + `bcryptjs`, plus popup **Google** and **GitHub OAuth** sign-in using signed CSRF `state`, one-time code exchange, and verified-email account linking.                                    |
| **📧 Forgot Password with Email OTP**      | Verifies account email existence and sends a 6-digit code via the Brevo API. OTPs are HMAC-SHA256 hashed in PostgreSQL, expire after 10 minutes, enforce a 60-second resend cooldown, and lock after 5 wrong attempts.                       |
| **👤 Account & Theme Controls**            | Dedicated `/account` page to update display name/email, change or set a password (for OAuth users), and delete accounts with cascading cleanup, plus Light (default) and Dark mode switching for both UI and CodeMirror.                     |
| **🛡️ Security & Reliability**              | Includes sliding-window rate limiters for auth, OTP, and compile routes, strict CORS origin allowlisting, security headers, PostgreSQL Row Level Security (RLS), and non-root Docker containers.                                             |

---

## 🛠️ Tech Stack

**🎨 Frontend**

- React 19, JavaScript, Vite
- Tailwind CSS, React Router, React Icons
- `@uiw/react-codemirror` (CodeMirror 6 language packs & Light/Dark themes)

**⚙️ Backend**

- Node.js, Express.js
- PostgreSQL (Supabase), `pg`
- Compiler Execution APIs (Compiler Explorer / Godbolt, Wandbox, Codapi)
- Google OAuth, GitHub OAuth, Brevo API (OTP emails)
- JWT (`jsonwebtoken`), BcryptJS, custom sliding-window rate limiting

**🚢 Deployment & DevOps**

- Frontend hosted on **Firebase Hosting**
- Containerized with **Docker** (multi-stage Nginx Alpine frontend) and **Docker Compose**
- Backend deployed via **Docker** on **Render** and images published to **Docker Hub**

---

## 🔌 API Overview

| Module             | Endpoints                                                                                        | Purpose                                                                                    |
| :----------------- | :----------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| **Health**         | `GET /api/health`                                                                                | Server health status                                                                       |
| **Auth & OAuth**   | `POST /api/auth/register`, `/login`, `GET /google`, `/github`, `POST /oauth/exchange`, `GET /me` | Email/password auth, Google & GitHub OAuth, and JWT session verification                   |
| **Password Reset** | `POST /api/auth/forgot-password`, `/verify-reset-otp`, `/reset-password`                         | 6-digit email OTP verification (Brevo API) and password reset                              |
| **Account**        | `PUT /api/auth/profile`, `PUT /password`, `DELETE /account`                                      | Profile updates, password change/setup, and account deletion                               |
| **Snippets**       | `GET /api/snippets`, `POST /`, `GET /:id`, `PUT /:id`, `DELETE /:id`                             | Create, list, open, update, and delete cloud-saved programs                                |
| **Compiler**       | `POST /api/compile`                                                                              | Multi-language code compilation and execution (`python`, `c`, `cpp`, `java`, `javascript`) |

---

## Start with Docker (Recommended)

Run the full stack (**React + Nginx**, **Express API**, and **PostgreSQL 16**) in one command without installing Node.js or PostgreSQL locally:

```bash
git clone https://github.com/Milind-Yadav07/WebDev-Playground.git
cd WebDev-Playground
docker compose up --build
```

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:5000/api/health`

To stop the containers:

```bash
docker compose down
```

---

## Local Development (Without Docker)

### Prerequisites

- Node.js 20+
- PostgreSQL database (local or Supabase)

### 1. Clone & Install

```bash
git clone https://github.com/Milind-Yadav07/WebDev-Playground.git
cd WebDev-Playground
npm install
```

### 2. Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```env
PORT=5000
DATABASE_URL=postgresql://<user>:<password>@<host>:5432/postgres
JWT_SECRET=your_strong_random_jwt_secret
ALLOWED_ORIGIN=http://localhost:5173
VITE_API_URL=http://localhost:5000

# Brevo API (required for Forgot Password OTP)
BREVO_API_KEY=your_brevo_api_key
BREVO_SENDER_EMAIL=your_verified_sender@example.com
BREVO_SENDER_NAME=WebDev Playground

# Google & GitHub OAuth
BACKEND_URL=http://localhost:5000
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret
```

### 3. Run Backend & Frontend

```bash
# Terminal 1 — Backend API (port 5000)
npm run server

# Terminal 2 — Vite Frontend (port 5173)
npm run dev
```

---

<div align="center">

**Designed & Developed by Milind Yadav**

**[LinkedIn](https://linkedin.com/in/milind-yadav-a89157326)**

⭐ If you find this project impressive, please consider giving it a star on GitHub! ⭐

</div>
