import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { io } from "socket.io-client";
import { AuthContext } from "./AuthContext.js";

const backendUrl = import.meta.env.VITE_BACKEND_URL;
axios.defaults.baseURL = backendUrl;

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(localStorage.getItem("token"));
  const [authUser, setAuthUser] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [socket, setSocket] = useState(null);
  const socketRef = useRef(null);
  const hasCheckedAuthRef = useRef(false);

  const fetchOnlineUsers = useCallback(async () => {
    try {
      const { data } = await axios.get("/api/auth/online-users");
      if (data.success) {
        setOnlineUsers(data.onlineUsers);
      }
    } catch (error) {
      console.error("Failed to fetch online users:", error);
    }
  }, []);

  // Connect socket function to handle socket connection and online users updates
  const connectSocket = useCallback(
    (userData, socketToken) => {
      if (!userData || !socketToken) return;

      const existingSocket = socketRef.current;
      if (existingSocket?.auth?.token === socketToken) {
        if (!existingSocket.connected) {
          existingSocket.connect();
        }
        return;
      }

      if (existingSocket) {
        existingSocket.disconnect();
        existingSocket.removeAllListeners();
      }

      const newSocket = io(backendUrl, {
        auth: { token: socketToken },
        autoConnect: false,
        transports: ["websocket"],
      });

      socketRef.current = newSocket;
      setSocket(newSocket);

      let heartbeatInterval;

      newSocket.on("getOnlineUsers", fetchOnlineUsers);
      newSocket.on("connect", () => {
        fetchOnlineUsers();
        newSocket.emit("presenceHeartbeat");
        clearInterval(heartbeatInterval);
        heartbeatInterval = setInterval(() => {
          newSocket.emit("presenceHeartbeat");
        }, 10000);
      });
      newSocket.on("disconnect", () => {
        clearInterval(heartbeatInterval);
      });

      newSocket.on("connect_error", (error) => {
        toast.error(error.message);
      });

      newSocket.connect();
    },
    [fetchOnlineUsers],
  );

  // Check if user is authenticated and if so, set the user data and connect the socket
  const checkAuth = useCallback(async () => {
    try {
      const { data } = await axios.get("/api/auth/check");

      if (data.success) {
        setAuthUser(data.user);
        connectSocket(data.user, token);
      } else {
        localStorage.removeItem("token");
        setToken(null);
        setAuthUser(null);
        axios.defaults.headers.common.Authorization = null;
      }
    } catch (error) {
      toast.error(error.message);
    }
  }, [connectSocket, token]);

  // Login function to handle user authentication and socket connection
  const login = async (state, credentials) => {
    try {
      const { data } = await axios.post(`/api/auth/${state}`, credentials);

      if (data.success) {
        setAuthUser(data.userData);
        axios.defaults.headers.common.Authorization = `Bearer ${data.token}`;
        hasCheckedAuthRef.current = true;
        setToken(data.token);
        localStorage.setItem("token", data.token);
        connectSocket(data.userData, data.token);
        toast.success(data.message);
        return true;
      } else {
        if (data.accountDeleted) {
          toast.success(data.message);
        } else {
          toast.error(data.message);
        }
      }
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          error.message ||
          "Could not register or login",
      );
    }

    return false;
  };

  // Logout function to handle user logout and socket disconnection
  const logout = async () => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setSocket(null);
    localStorage.removeItem("token");
    setToken(null);
    setAuthUser(null);
    setOnlineUsers([]);
    axios.defaults.headers.common.Authorization = null;
    toast.success("Logged out successfully");
  };

  // Update profile function to handle user profile updates
  const updateProfile = async (body) => {
    try {
      const { data } = await axios.put("/api/auth/update-profile", body);
      if (data.success) {
        setAuthUser(data.user);
        toast.success("Profile updated successfully");
        return true;
      }
    } catch (error) {
      toast.error(error.message);
    }

    return false;
  };

  const deleteAccount = async (password) => {
    try {
      const { data } = await axios.delete("/api/auth/account", {
        data: { password },
      });

      if (data.success) {
        socketRef.current?.disconnect();
        socketRef.current = null;
        setSocket(null);
        localStorage.removeItem("token");
        setToken(null);
        setAuthUser(null);
        setOnlineUsers([]);
        axios.defaults.headers.common.Authorization = null;
        toast.success(data.message);
        return true;
      }

      toast.error(data.message);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          error.message ||
          "Could not delete account",
      );
    }

    return false;
  };

  useEffect(() => {
    if (token && !hasCheckedAuthRef.current) {
      hasCheckedAuthRef.current = true;
      axios.defaults.headers.common.Authorization = `Bearer ${token}`;
      const timeoutId = setTimeout(checkAuth, 0);

      return () => clearTimeout(timeoutId);
    }
  }, [checkAuth, token]);

  useEffect(() => {
    if (!token) return;

    const initialFetchTimeout = setTimeout(fetchOnlineUsers, 0);
    const interval = setInterval(fetchOnlineUsers, 15000);

    return () => {
      clearTimeout(initialFetchTimeout);
      clearInterval(interval);
    };
  }, [fetchOnlineUsers, token]);

  useEffect(() => {
    return () => {
      socketRef.current?.removeAllListeners();
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, []);

  const value = {
    axios,
    authUser,
    onlineUsers,
    socket,
    login,
    logout,
    updateProfile,
    deleteAccount,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
