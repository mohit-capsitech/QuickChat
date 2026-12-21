# 💬 QuickChat

<div align="center">

**A modern, full-stack real-time chat application**

[Features](#-features) • [Tech Stack](#-tech-stack) • [Requirements](#-requirements) • [Installation](#-installation) • [Run Locally](#-run-locally) • [Environment Variables](#-environment-variables) • [Deployment](#-deployment)

</div>

---

## 📖 About

**QuickChat** is a responsive real-time messaging application built with React, Express, MongoDB, and Socket.IO. It supports secure account authentication, live online presence, instant messages, typing indicators, image sharing, message editing/deletion, unseen-message counts, and profile customization.

The project is divided into two independent applications:

- **`client`** - React + Vite frontend
- **`server`** - Express + Socket.IO backend
- start from - https://github.com/jagdishsuthar-capsitech/QuickChat.git and end very beautiful

---

## ✨ Features

- 🔐 Secure signup, login, logout, and JWT authentication
- 💬 Real-time one-to-one messaging with Socket.IO
- 🟢 Live online-user status
- ✍️ Real-time typing indicators
- 🖼️ Image and media sharing through Cloudinary
- ✏️ Edit and delete sent messages
- 👀 Seen-message status and unseen-message counters
- 👤 Profile updates with name, bio, and profile image
- 📱 Responsive chat interface for desktop and mobile
- 🔔 Toast notifications for success and error feedback
- 🔄 Multiple-tab/device socket support

---

## 🛠️ Tech Stack

### Frontend

- React 19
- Vite 8
- React Router
- Tailwind CSS 4
- Axios
- Socket.IO Client
- Emoji Mart
- React Hot Toast

### Backend

- Node.js
- Express 5
- MongoDB with Mongoose
- Socket.IO
- JSON Web Tokens (JWT)
- bcryptjs
- Cloudinary
- dotenv
- CORS

---

## ✅ Requirements

Before starting, install:

- **Node.js 20.19+** or **22.12+**
- **npm** (included with Node.js)
- A **MongoDB database** — MongoDB Atlas or local MongoDB
- A **Cloudinary account** for image uploads
- A code editor such as **VS Code** (recommended)

> The frontend and backend are separate npm projects, so dependencies must be installed in both folders.

---

## 📁 Project Structure

```text
QuickChat/
├── client/                 # React frontend
│   ├── context/            # Authentication and chat contexts
│   ├── public/             # Public static files
│   ├── src/
│   │   ├── components/     # Chat UI components
│   │   ├── pages/          # Login, home, and profile pages
│   │   └── App.jsx
│   ├── package.json
│   └── vercel.json
├── server/                 # Express and Socket.IO backend
│   ├── controllers/        # Authentication and message logic
│   ├── lib/                # Database, Cloudinary, and utilities
│   ├── middleware/         # JWT authentication middleware
│   ├── models/             # Mongoose schemas
│   ├── routes/             # API routes
│   ├── server.js
│   ├── package.json
│   └── vercel.json
└── README.md               # Project documentation
```

---

## 🚀 Installation

### 1. Clone the repository

```bash
git clone https://github.com/mohit-capsitech/QuickChat.git
cd QuickChat
```

### 2. Install frontend dependencies

```bash
cd client
npm install
```

### 3. Install backend dependencies

```bash
cd ../server
npm install
```

---

## 🔐 Environment Variables

Create a `.env` file inside the **`server`** folder:

```env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
PORT=5000
```

Create a `.env` file inside the **`client`** folder:

```env
VITE_BACKEND_URL=http://localhost:5000
```

### Variable Details

| Variable                | Required | Description                                            |
| ----------------------- | -------: | ------------------------------------------------------ |
| `MONGODB_URI`           |      Yes | MongoDB Atlas or local MongoDB connection string       |
| `JWT_SECRET`            |      Yes | Long, random secret used to sign authentication tokens |
| `CLOUDINARY_CLOUD_NAME` |      Yes | Cloudinary cloud name                                  |
| `CLOUDINARY_API_KEY`    |      Yes | Cloudinary API key                                     |
| `CLOUDINARY_API_SECRET` |      Yes | Cloudinary API secret                                  |
| `PORT`                  |       No | Backend port; defaults to `5000`                       |
| `VITE_BACKEND_URL`      |      Yes | Full backend URL used by the frontend                  |

> Never commit `.env` files or secrets to Git.

---

## ▶️ Run Locally

Open **two terminals** from the QuickChat project folder.

### Terminal 1 — Start the backend

```bash
cd server
npm run server
```

The backend will run at:

```text
http://localhost:5000
```

You can verify it at:

```text
http://localhost:5000/api/status
```

### Terminal 2 — Start the frontend

```bash
cd client
npm run dev
```

Vite will display the frontend URL, normally:

```text
http://localhost:5173
```

Open that URL in your browser and create an account to begin chatting.

---

## 📜 Available Commands

### Frontend (`client`)

| Command           | Description                       |
| ----------------- | --------------------------------- |
| `npm run dev`     | Start the Vite development server |
| `npm run build`   | Build the frontend for production |
| `npm run preview` | Preview the production build      |
| `npm run lint`    | Run Oxlint                        |

### Backend (`server`)

| Command          | Description                   |
| ---------------- | ----------------------------- |
| `npm run server` | Start the server with Nodemon |
| `npm start`      | Start the server with Node.js |

---

## 🌐 API Overview

The backend exposes these main route groups:

| Route             | Purpose                                                             |
| ----------------- | ------------------------------------------------------------------- |
| `/api/status`     | Check whether the server is running                                 |
| `/api/auth/*`     | Signup, login, authentication check, and profile updates            |
| `/api/messages/*` | Users, message history, sending, editing, deleting, and seen status |

Socket.IO handles live events such as:

- `getOnlineUsers`
- `newMessage`
- `messageUpdated`
- `messageDeleted`
- `messageSeen`
- `typing`

---

## ☁️ Deployment

The repository includes Vercel configuration for both applications.

### Frontend

1. Import the `client` folder as a Vercel project.
2. Set `VITE_BACKEND_URL` to your deployed backend URL.
3. Build command: `npm run build`
4. Output directory: `dist`

### Backend

1. Import the `server` folder as a Vercel project.
2. Add all server environment variables in Vercel.
3. Set `NODE_ENV` to `production`.
4. Deploy the project.

> For production, update `VITE_BACKEND_URL` to the deployed backend URL and restart/rebuild the frontend.

---

## 🧰 Troubleshooting

### Frontend cannot connect to the backend

- Confirm the backend is running.
- Check `VITE_BACKEND_URL` in `client/.env`.
- Restart the frontend after changing `.env`.
- Ensure the URL does not include a trailing `/`.

### MongoDB connection fails

- Confirm `MONGODB_URI` is correct.
- Allow your IP address in MongoDB Atlas.
- Check that the database username and password are valid.

### Image upload fails

- Confirm all three Cloudinary variables are present.
- Verify the Cloudinary credentials in the Cloudinary dashboard.

### Socket connection is unauthorized

- Log out and log in again.
- Confirm `JWT_SECRET` is the same secret used by the backend.
- Clear the browser's local storage if an old token remains.

---

## 👥 Credits

- **Made by:** [Jagdish Suthar ツ](https://github.com/jagdishsuthar-capsitech)
- **Published by:** Mohit

---

<div align="center">

### QuickChat — Chat faster. Stay connected.

</div>
