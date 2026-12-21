import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AuthContext } from "./AuthContext.js";
import { ChatContext } from "./ChatContext.js";
import toast from "react-hot-toast";

export const ChatProvider = ({ children }) => {
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [unseenMessages, setUnseenMessages] = useState({});
  const [typingUsers, setTypingUsers] = useState({});
  const [notificationPermission, setNotificationPermission] = useState(() =>
    typeof Notification === "undefined"
      ? "unsupported"
      : Notification.permission,
  );
  const getMessagesRequestRef = useRef(0);
  const seenMessageIdsRef = useRef(new Set());

  const { socket, axios } = useContext(AuthContext);

  const moveUserToTop = useCallback((userId, messageTimestamp) => {
    setUsers((previousUsers) => {
      const timestamp = new Date(messageTimestamp).getTime();

      return previousUsers
        .map((user) => {
          if (String(user._id) !== String(userId)) return user;

          const currentTimestamp = new Date(user.lastMessageAt || 0).getTime();
          return {
            ...user,
            lastMessageAt:
              timestamp > currentTimestamp
                ? messageTimestamp
                : user.lastMessageAt,
          };
        })
        .sort(
          (a, b) =>
            new Date(b.lastMessageAt || 0).getTime() -
            new Date(a.lastMessageAt || 0).getTime(),
        );
    });
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof Notification === "undefined") {
      toast.error("Desktop notifications are not supported by this browser");
      return;
    }

    if (Notification.permission === "denied") {
      toast.error("Notifications are blocked in your browser settings");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);

      if (permission === "granted") {
        toast.success("Desktop notifications enabled");
      } else {
        toast.error("Desktop notifications were not enabled");
      }
    } catch (error) {
      console.error("Failed to request notification permission:", error);
      toast.error("Could not enable desktop notifications");
    }
  }, []);

  // Function to get all users for sidebar
  const getUsers = useCallback(async () => {
    try {
      const { data } = await axios.get("/api/messages/users");

      if (data.success) {
        setUsers(data.users);
        setUnseenMessages(data.unseenMessages);
      }
    } catch (error) {
      toast.error(error.message);
    }
  }, [axios]);

  // Function to get messages for selected user
  const getMessages = useCallback(async (userId) => {
    const requestId = ++getMessagesRequestRef.current;
    setMessages([]);

    try {
      const { data } = await axios.get(`/api/messages/${userId}`);

      if (data.success && requestId === getMessagesRequestRef.current) {
        setMessages((previousMessages) => {
          const messagesById = new Map(
            data.messages.map((message) => [message._id, message]),
          );

          previousMessages.forEach((message) => {
            if (!messagesById.has(message._id)) {
              messagesById.set(message._id, message);
            }
          });

          return Array.from(messagesById.values()).sort(
            (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
          );
        });
      }
    } catch (error) {
      toast.error(error.message);
    }
  }, [axios]);

  // Function to send message to selected user
  const sendMessage = async (messageData) => {
    try {
      const { data } = await axios.post(
        `/api/messages/send/${selectedUser._id}`,
        messageData,
      );

      if (data.success) {
        setMessages((prevMessages) => {
          const message = seenMessageIdsRef.current.has(data.newMessage._id)
            ? { ...data.newMessage, seen: true }
            : data.newMessage;

          return [...prevMessages, message];
        });
        moveUserToTop(selectedUser._id, data.newMessage.createdAt);
        return true;
      } else {
        toast.error(data.message);
      }
    } catch (error) {
      toast.error(error.message);
    }

    return false;
  };

  const editMessage = async (messageId, text) => {
    try {
      const { data } = await axios.put(`/api/messages/edit/${messageId}`, {
        text,
      });

      if (data.success) {
        setMessages((prevMessages) =>
          prevMessages.map((message) =>
            message._id === messageId ? data.message : message,
          ),
        );
        return true;
      }

      toast.error(data.message);
    } catch (error) {
      toast.error(error.message);
    }

    return false;
  };

  const deleteMessage = async (messageId) => {
    try {
      const { data } = await axios.delete(`/api/messages/delete/${messageId}`);

      if (data.success) {
        setMessages((prevMessages) =>
          prevMessages.filter((message) => message._id !== messageId),
        );
        toast.success("Message deleted");
        return true;
      }

      toast.error(data.message);
    } catch (error) {
      toast.error(error.message);
    }

    return false;
  };

  const emitTyping = useCallback(
    (isTyping) => {
      if (!socket?.connected || !selectedUser) return;

      socket.emit("typing", {
        receiverId: selectedUser._id,
        isTyping,
      });
    },
    [selectedUser, socket],
  );

  const showDesktopNotification = useCallback(
    (newMessage) => {
      const isViewingChat =
        document.visibilityState === "visible" &&
        selectedUser?._id === newMessage.senderId;

      if (notificationPermission !== "granted" || isViewingChat) {
        return;
      }

      const sender = users.find(
        (user) => String(user._id) === String(newMessage.senderId),
      );

      try {
        const notification = new Notification(
          sender?.fullName || "New QuickChat message",
          {
            body: newMessage.text || "Sent an image",
            icon: sender?.profilePic || "/favicon.svg",
            badge: "/favicon.svg",
            tag: `quickchat-${newMessage.senderId}`,
            renotify: true,
          },
        );

        notification.onclick = () => {
          window.focus();
          if (sender) {
            setSelectedUser(sender);
          }
          notification.close();
        };
      } catch (error) {
        console.error("Failed to show desktop notification:", error);
      }
    },
    [notificationPermission, selectedUser, users],
  );

  // Function to subscribe to messages for selected user
  const subscribeToMessages = useCallback(() => {
    if (!socket) return;

    const handleNewMessage = (newMessage) => {
      setTypingUsers((prevTypingUsers) => ({
        ...prevTypingUsers,
        [newMessage.senderId]: false,
      }));

      showDesktopNotification(newMessage);
      moveUserToTop(newMessage.senderId, newMessage.createdAt);

      if (selectedUser && newMessage.senderId === selectedUser._id) {
        const seenMessage = { ...newMessage, seen: true };
        setMessages((prevMessages) => [...prevMessages, seenMessage]);
        axios.put(`/api/messages/mark/${newMessage._id}`);
      } else {
        setUnseenMessages((prevUnseenMessages) => ({
          ...prevUnseenMessages,
          [newMessage.senderId]: prevUnseenMessages[newMessage.senderId]
            ? prevUnseenMessages[newMessage.senderId] + 1
            : 1,
        }));
      }
    };

    const handleMessageUpdated = (updatedMessage) => {
      if (selectedUser && updatedMessage.senderId === selectedUser._id) {
        setMessages((prevMessages) =>
          prevMessages.map((message) =>
            message._id === updatedMessage._id ? updatedMessage : message,
          ),
        );
      }
    };

    const handleMessageDeleted = (deletedMessage) => {
      if (selectedUser && deletedMessage.senderId === selectedUser._id) {
        setMessages((prevMessages) =>
          prevMessages.filter((message) => message._id !== deletedMessage._id),
        );
      }
    };

    const handleMessageSeen = ({ _id }) => {
      seenMessageIdsRef.current.add(_id);
      setMessages((prevMessages) =>
        prevMessages.map((message) =>
          message._id === _id ? { ...message, seen: true } : message,
        ),
      );
    };

    const handleTyping = ({ senderId, isTyping }) => {
      setTypingUsers((prevTypingUsers) => ({
        ...prevTypingUsers,
        [senderId]: Boolean(isTyping),
      }));
    };

    const handleDisconnect = () => {
      setTypingUsers({});
    };

    socket.on("newMessage", handleNewMessage);
    socket.on("messageUpdated", handleMessageUpdated);
    socket.on("messageDeleted", handleMessageDeleted);
    socket.on("messageSeen", handleMessageSeen);
    socket.on("typing", handleTyping);
    socket.on("disconnect", handleDisconnect);

    return () => {
      socket.off("newMessage", handleNewMessage);
      socket.off("messageUpdated", handleMessageUpdated);
      socket.off("messageDeleted", handleMessageDeleted);
      socket.off("messageSeen", handleMessageSeen);
      socket.off("typing", handleTyping);
      socket.off("disconnect", handleDisconnect);
    };
  }, [axios, moveUserToTop, selectedUser, showDesktopNotification, socket]);

  useEffect(() => {
    return subscribeToMessages();
  }, [subscribeToMessages]);

  const value = {
    messages,
    users,
    selectedUser,
    getUsers,
    getMessages,
    sendMessage,
    editMessage,
    deleteMessage,
    emitTyping,
    typingUsers,
    setSelectedUser,
    notificationPermission,
    requestNotificationPermission,
    unseenMessages,
    setUnseenMessages,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
};
