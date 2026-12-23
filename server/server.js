import express from "express";
import "dotenv/config";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import http from "http";
import { connectDB } from "./lib/db.js";
import userRouter from "./routes/userRoutes.js";
import messageRouter from "./routes/messageRoutes.js";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import Presence from "./models/Presence.js";
import Group from "./models/Group.js";
import groupRouter from "./routes/groupRoutes.js";

// Create Express app and HTTP server
const app = express();
const server = http.createServer(app);
app.set("trust proxy", 1);

const allowedOrigins = new Set(
  (
    process.env.CORS_ORIGIN ||
    "http://localhost:5173,https://quicklychatt.vercel.app"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

const corsOrigin = (origin, callback) => {
  if (!origin || allowedOrigins.has(origin)) {
    callback(null, true);
  } else {
    callback(new Error("Origin is not allowed by CORS"));
  }
};

app.use((req, res, next) => {
  if (req.method === "OPTIONS") {
    const origin = req.headers.origin;
    if (!origin || !allowedOrigins.has(origin)) {
      return res.sendStatus(403);
    }

    res.header(
      "Access-Control-Allow-Origin",
      origin,
    );
    res.header("Access-Control-Allow-Credentials", "true");
    res.header(
      "Access-Control-Allow-Headers",
      req.headers["access-control-request-headers"] ||
        "Authorization, Content-Type",
    );
    res.header(
      "Access-Control-Allow-Methods",
      "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
    );
    return res.sendStatus(204);
  }
  next();
});

// Initialize socket.io server
export const io = new Server(server, {
  cors: { origin: corsOrigin, credentials: true },
});

// Store every active socket for a user so multiple tabs/devices stay online.
export const userSocketMap = new Map(); // { userId: Set<socketId> }

export const emitToUser = (userId, event, payload) => {
  const socketIds = userSocketMap.get(String(userId));
  if (!socketIds) return;

  socketIds.forEach((socketId) => {
    io.to(socketId).emit(event, payload);
  });
};

export const emitToGroup = (groupId, event, payload) => {
  io.to(String(groupId)).emit(event, payload);
};

const updatePresence = async (userId) => {
  await Presence.findOneAndUpdate(
    { userId },
    { $set: { lastSeenAt: new Date() } },
    { upsert: true },
  );
};

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) {
      throw new Error("Socket authentication required");
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId = String(decoded.userId);
    next();
  } catch {
    next(new Error("Unauthorized socket connection"));
  }
});

// Socket.io connection handler
io.on("connection", (socket) => {
  const userId = socket.userId;
  console.log("User Connected", userId);

  const socketIds = userSocketMap.get(userId) || new Set();
  socketIds.add(socket.id);
  userSocketMap.set(userId, socketIds);
  void updatePresence(userId).catch((error) =>
    console.error("Failed to update presence:", error),
  );

  // Emit online users to all connected clients
  io.emit("getOnlineUsers", Array.from(userSocketMap.keys()));

  void Group.find({ members: userId })
    .select("_id")
    .lean()
    .then((groups) => {
      groups.forEach(({ _id }) => socket.join(String(_id)));
    })
    .catch((error) =>
      console.error("Failed to join group rooms:", error),
    );

  socket.on("disconnect", () => {
    console.log("User Disconnected", userId);
    const activeSocketIds = userSocketMap.get(userId);
    activeSocketIds?.delete(socket.id);

    if (!activeSocketIds || activeSocketIds.size === 0) {
      userSocketMap.delete(userId);
    }
    io.emit("getOnlineUsers", Array.from(userSocketMap.keys()));
  });

  socket.on("typing", ({ receiverId, isTyping }) => {
    if (!receiverId) return;

    emitToUser(receiverId, "typing", {
      senderId: userId,
      isTyping: Boolean(isTyping),
    });
  });

  socket.on("presenceHeartbeat", () => {
    void updatePresence(userId).catch((error) =>
      console.error("Failed to update presence:", error),
    );
  });

  socket.on("joinGroup", async (groupId) => {
    if (!groupId) return;

    try {
      const group = await Group.exists({
        _id: groupId,
        members: userId,
      });
      if (group) {
        await socket.join(String(groupId));
      }
    } catch (error) {
      console.error("Failed to join group room:", error);
    }
  });

  socket.on("leaveGroup", (groupId) => {
    if (groupId) socket.leave(String(groupId));
  });
});

// Middleware setup
app.use(express.json({ limit: "4mb" }));
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: corsOrigin, credentials: true }));

const messageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

// Routes setup
app.get("/", (req, res) => {
  res.send("Welcome to Quick Chat API");
});
app.use("/api/status", (req, res) => res.send("Server is live"));

app.use("/api/auth", userRouter);
app.use("/api/messages", messageLimiter, messageRouter);
app.use("/api/groups", groupRouter);

// Connect to MongoDB
await connectDB();

if (process.env.NODE_ENV !== "production") {
  const PORT = process.env.PORT || 5000;
  server.listen(PORT, () =>
    console.log(
      `Server is running on PORT: ${PORT} => http://localhost:${PORT}/api/status`,
    ),
  );
}

// Export server for Vercel
export default server;
