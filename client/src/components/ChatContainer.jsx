import { useContext, useEffect, useRef, useState } from "react";
import assets from "../assets/assets";
import { formatMessageTime } from "../lib/utils";
import { ChatContext } from "../../context/ChatContext.js";
import { AuthContext } from "../../context/AuthContext.js";
import toast from "react-hot-toast";
import emojiData from "@emoji-mart/data";
import Picker from "@emoji-mart/react";
import ProfilePictureViewer from "./ProfilePictureViewer";

const EMOJI_GRAPHEME_PATTERN =
  /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Presentation}\u20E3]/u;
const graphemeSegmenter =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

const getGraphemeSegments = (text) =>
  graphemeSegmenter
    ? Array.from(graphemeSegmenter.segment(text), ({ segment }) => segment)
    : text.split("");

const isEmojiGrapheme = (grapheme) =>
  EMOJI_GRAPHEME_PATTERN.test(grapheme);

const isEmojiOnlyMessage = (text) => {
  if (typeof text !== "string" || !text.trim()) return false;

  const segments = getGraphemeSegments(text);
  return (
    segments.length > 0 &&
    segments.every(
      (segment) => /^\s+$/.test(segment) || isEmojiGrapheme(segment),
    )
  );
};

const handleGifButtonClick = () => {
  setGifMenuOpen((open) => !open);
};

const handleChooseGif = () => {
  setGifMenuOpen(false);
  gifInputRef.current?.click();
};

const handleGifFile = async (event) => {
  try {
    await sendImageFile(event.target.files[0]);
  } catch (error) {
    console.error("Failed to choose GIF:", error);
    toast.error("Could not open the GIF");
  } finally {
    event.target.value = "";
  }
};

const AnimatedEmojiText = ({ text }) =>
  getGraphemeSegments(text).map((part, index) =>
    isEmojiGrapheme(part) ? (
      <span
        key={`${part}-${index}`}
        className="animated-emoji"
        style={{ animationDelay: `${Math.min(index * 80, 320)}ms` }}
      >
        {part}
      </span>
    ) : (
      part
    ),
  );

const formatLastSeen = (date) => {
  if (!date) return "Offline";
  const minutes = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
  if (minutes < 1) return "Last seen just now";
  if (minutes < 60) return `Last seen ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Last seen ${hours}h ago`;
  return `Last seen ${Math.floor(hours / 24)}d ago`;
};

const ChatContainer = () => {
  const {
    messages,
    users,
    selectedUser,
    setSelectedUser,
    sendMessage,
    getMessages,
    editMessage,
    deleteMessage,
    reactToMessage,
    retryMessage,
    clearChat,
    deleteChat,
    forwardMessage,
    emitTyping,
    typingUsers,
    isOffline,
    toggleBlockedUser,
  } = useContext(ChatContext);

  const { authUser, onlineUsers } = useContext(AuthContext);

  const scrollEnd = useRef();
  const chatAreaRef = useRef();
  const inputRef = useRef();
  const emojiPickerRef = useRef();
  const gifMenuRef = useRef();
  const gifInputRef = useRef();
  const mobileMenuRef = useRef();
  const editTextareaRef = useRef();
  const inputSelectionRef = useRef({ start: 0, end: 0 });
  const isSendingRef = useRef(false);
  const typingTimeoutRef = useRef(null);

  const [input, setInput] = useState("");
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [gifMenuOpen, setGifMenuOpen] = useState(false);
  const [frozenMenuId, setFrozenMenuId] = useState(null);
  const [hoverMenuPlacement, setHoverMenuPlacement] = useState("above");
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editText, setEditText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingMedia, setPendingMedia] = useState(null);
  const [mediaViewerUrl, setMediaViewerUrl] = useState(null);
  const [forwardingMessage, setForwardingMessage] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profilePictureUrl, setProfilePictureUrl] = useState(null);
  const [blockedState, setBlockedState] = useState({
    targetId: null,
    blocked: false,
  });
  const [confirmAction, setConfirmAction] = useState(null);

  const blocked =
    blockedState.targetId === selectedUser?._id
      ? blockedState.blocked
      : Boolean(
          selectedUser &&
            !selectedUser.isGroup &&
            authUser?.blockedUsers?.some(
              (id) => String(id) === String(selectedUser._id),
            ),
        );

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handlePointerDown = (event) => {
      if (!mobileMenuRef.current?.contains(event.target)) {
        setMobileMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;

    textarea.style.height = "0";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 96)}px`;
  }, [input]);

  const resizeEditTextarea = () => {
    const textarea = editTextareaRef.current;
    if (!textarea) return;

    textarea.style.height = "0";
    textarea.style.height = `${textarea.scrollHeight}px`;
  };

  const stopTyping = () => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    emitTyping(false);
  };

  const handleTyping = (value) => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (!value.trim()) {
      typingTimeoutRef.current = null;
      emitTyping(false);
      return;
    }

    emitTyping(true);
    typingTimeoutRef.current = setTimeout(() => {
      typingTimeoutRef.current = null;
      emitTyping(false);
    }, 1000);
  };

  // Handle sending a message
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (isSendingRef.current || input.trim() === "") return;

    isSendingRef.current = true;
    const text = input;
    stopTyping();
    setInput("");

    try {
      if (!(await sendMessage({ text, replyTo: replyTo?._id }))) {
        setInput(text);
      } else {
        setReplyTo(null);
      }
    } finally {
      isSendingRef.current = false;
    }
  };

  const handleInputKeyDown = (e) => {
    if (e.key !== "Enter" || e.shiftKey) return;

    e.preventDefault();
    if (input.trim()) {
      handleSendMessage(e);
    } else {
      handleGifButtonClick();
    }
  };

  const handleInsertEmoji = (emoji) => {
    const inputElement = inputRef.current;
    const { start, end } = inputSelectionRef.current;
    const nextInput = `${input.slice(0, start)}${emoji}${input.slice(end)}`;
    const cursor = start + emoji.length;

    setInput(nextInput);
    handleTyping(nextInput);
    inputSelectionRef.current = { start: cursor, end: cursor };
    setEmojiPickerOpen(false);
    window.requestAnimationFrame(() => {
      inputElement?.focus();
      inputElement?.setSelectionRange(cursor, cursor);
    });
  };

  const handleEmojiPickerToggle = () => {
    const inputElement = inputRef.current;
    if (inputElement) {
      inputSelectionRef.current = {
        start: inputElement.selectionStart,
        end: inputElement.selectionEnd,
      };
    }

    setEmojiPickerOpen((open) => !open);
  };

  const sendImageFile = async (file) => {
    if (!file || !file.type.startsWith("image/")) {
      toast.error("select an image file");
      return;
    }

    const image = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () =>
        reject(reader.error || new Error("Could not read the image"));
      reader.readAsDataURL(file);
    });

    setPendingMedia({ image, fileName: file.name });
  };

  const confirmPendingMedia = async () => {
    if (!pendingMedia) return;
    const sent = await sendMessage({
      image: pendingMedia.image,
      replyTo: replyTo?._id,
    });
    if (sent) {
      setPendingMedia(null);
      setReplyTo(null);
    }
  };

  // Handle sending an image selected from the gallery
  const handleSendImage = async (e) => {
    try {
      await sendImageFile(e.target.files[0]);
    } catch (error) {
      console.error("Failed to send image:", error);
      toast.error("Could not send the image");
    } finally {
      e.target.value = "";
    }
  };

  const handlePaste = async (e) => {
    const clipboardItems = Array.from(e.clipboardData?.items || []);
    const clipboardFiles = Array.from(e.clipboardData?.files || []);
    const imageItem = clipboardItems.find(
      (item) => item.kind === "file" && item.type.startsWith("image/"),
    );
    const imageFile =
      imageItem?.getAsFile() ||
      clipboardFiles.find((file) => file.type.startsWith("image/"));

    if (!imageFile) return;

    e.preventDefault();
    try {
      await sendImageFile(imageFile);
    } catch (error) {
      console.error("Failed to paste image:", error);
      toast.error("Could not send the pasted image");
    }
  };

  const handlePasteGif = async () => {
    if (typeof navigator.clipboard?.read !== "function") {
      toast.error("Clipboard image reading is not supported by this browser");
      return;
    }

    try {
      const clipboardItems = await navigator.clipboard.read();
      const clipboardItem = clipboardItems.find((item) =>
        item.types.some((type) => type.startsWith("image/")),
      );

      if (!clipboardItem) {
        toast.error("Copy a GIF to the clipboard first");
        return;
      }

      const imageType =
        clipboardItem.types.find((type) => type === "image/gif") ||
        clipboardItem.types.find((type) => type.startsWith("image/"));
      const blob = await clipboardItem.getType(imageType);
      const extension = imageType === "image/gif" ? "gif" : "png";
      const file = new File([blob], `clipboard-gif.${extension}`, {
        type: imageType,
      });

      await sendImageFile(file);
    } catch (error) {
      console.error("Failed to read clipboard GIF:", error);
      toast.error("Could not read the GIF from the clipboard");
    }
  };

  const handleBlockUser = async () => {
    if (!selectedUser || selectedUser.isGroup) return;

    const isBlocked = await toggleBlockedUser(selectedUser._id);
    if (isBlocked !== null) {
      setBlockedState({
        targetId: selectedUser._id,
        blocked: isBlocked,
      });
    }
  };

  const handleConfirmAction = async () => {
    const success =
      confirmAction === "clear" ? await clearChat() : await deleteChat();
    if (success) setConfirmAction(null);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    const text = editText;

    if (!text.trim()) {
      toast.error("Message cannot be empty");
      return;
    }

    if (await editMessage(editingMessageId, text)) {
      setEditingMessageId(null);
      setEditText("");
    }
  };

  const handleEditKeyDown = (e) => {
    if (e.key !== "Enter" || e.shiftKey) return;

    e.preventDefault();
    handleSaveEdit(e);
  };

  const handleDeleteMessage = async (messageId) => {
    setFrozenMenuId(null);
    await deleteMessage(messageId);
  };

  const handleCopyMessage = async (message) => {
    try {
      await navigator.clipboard.writeText(message.text || "");
      toast.success("Message copied");
    } catch {
      toast.error("Could not copy the message");
    }
  };

  const handleForward = async (targetUserId) => {
    if (!forwardingMessage) return;
    const sent = await forwardMessage(targetUserId, {
      text: forwardingMessage.text,
      image: forwardingMessage.image,
    });
    if (sent) setForwardingMessage(null);
  };

  const updateMenuPlacement = (messageElement) => {
    const chatRect = chatAreaRef.current?.getBoundingClientRect();
    const messageRect = messageElement?.getBoundingClientRect();
    if (!chatRect || !messageRect) return;

    const spaceAbove = messageRect.top - chatRect.top;
    const spaceBelow = chatRect.bottom - messageRect.bottom;
    setHoverMenuPlacement(
      spaceAbove < 80 && spaceBelow > spaceAbove ? "below" : "above",
    );
  };

  const handleMessageClick = (event, messageId) => {
    updateMenuPlacement(event.currentTarget);
    setFrozenMenuId((currentId) =>
      currentId === messageId ? null : messageId,
    );
  };

  useEffect(() => {
    if (selectedUser) {
      getMessages(selectedUser._id);
    }
  }, [getMessages, selectedUser]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      emitTyping(false);
    };
  }, [emitTyping, selectedUser]);

  useEffect(() => {
    if (scrollEnd.current && messages) {
      scrollEnd.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  useEffect(() => {
    if (editingMessageId) {
      resizeEditTextarea();
    }
  }, [editingMessageId, editText]);

  useEffect(() => {
    if (!emojiPickerOpen) return;

    const handlePointerDown = (event) => {
      if (!emojiPickerRef.current?.contains(event.target)) {
        setEmojiPickerOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setEmojiPickerOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [emojiPickerOpen]);

  useEffect(() => {
    if (!gifMenuOpen) return;

    const handlePointerDown = (event) => {
      if (!gifMenuRef.current?.contains(event.target)) {
        setGifMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setGifMenuOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [gifMenuOpen]);

  useEffect(() => {
    if (!frozenMenuId) return;

    const handlePointerDown = (event) => {
      const messageElement = event.target.closest("[data-message-id]");
      if (messageElement?.dataset.messageId !== frozenMenuId) {
        setFrozenMenuId(null);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [frozenMenuId]);

  return selectedUser ? (
    <div className="h-full overflow-scroll relative backdrop-blur-lg">
      {/* --------- header --------- */}
      <div className="flex min-w-0 items-center gap-2 border-b border-stone-500 px-3 py-2 sm:gap-3 sm:px-4">
        <button
          type="button"
          onClick={() => setSelectedUser(null)}
          aria-label="Back to conversations"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10 md:hidden"
        >
          <img src={assets.arrow_icon} alt="" className="w-5" />
        </button>
        <button
          type="button"
          onClick={() =>
            setProfilePictureUrl(
              selectedUser.profilePic || assets.avatar_icon,
            )
          }
          aria-label="View profile picture"
          className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
        >
          <img
            src={selectedUser.profilePic || assets.avatar_icon}
            alt=""
            className="w-9 h-9 rounded-full object-cover"
          />
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate text-base text-white sm:text-lg">
            <span className="truncate">
              {selectedUser.fullName || selectedUser.name}
            </span>
            {!selectedUser.isGroup &&
              onlineUsers.includes(selectedUser._id) && (
                <span className="w-2 h-2 shrink-0 rounded-full bg-green-500"></span>
              )}
          </p>
          <span className="block truncate text-[10px] text-gray-400 sm:text-xs">
            {selectedUser.isGroup
              ? "Group"
              : onlineUsers.includes(selectedUser._id)
              ? "Online"
              : formatLastSeen(selectedUser.lastSeenAt)}
          </span>
          <ProfilePictureViewer
            imageUrl={profilePictureUrl}
            alt={selectedUser.fullName || selectedUser.name || "User"}
            onClose={() => setProfilePictureUrl(null)}
          />
        </div>
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search messages"
          aria-label="Search messages"
          className="hidden w-36 shrink-0 rounded-full bg-white/10 px-3 py-1 text-xs text-white outline-none placeholder:text-gray-400 md:block"
        />
        <div ref={mobileMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-label="Open chat menu"
            aria-expanded={mobileMenuOpen}
            className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/10"
          >
            <img src={assets.menu_icon} alt="" className="h-5 w-5" />
          </button>
          {mobileMenuOpen && (
            <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-lg border border-gray-600 bg-[#282142] p-3 text-sm text-gray-100 shadow-xl">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setConfirmAction("clear");
                }}
                className="w-full rounded px-2 py-2 text-left hover:bg-white/10"
              >
                Clear chat
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setConfirmAction("delete");
                }}
                className="w-full rounded px-2 py-2 text-left text-red-300 hover:bg-white/10"
              >
                {selectedUser.isGroup ? "Delete group" : "Delete user"}
              </button>
              {!selectedUser.isGroup && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleBlockUser();
                  }}
                  className="w-full rounded px-2 py-2 text-left text-red-300 hover:bg-white/10"
                >
                  {blocked ? "Unblock user" : "Block user"}
                </button>
              )}
            </div>
          )}
        </div>
        <img
          src={assets.help_icon}
          alt="icon"
          className="max-md:hidden max-w-5"
        />
      </div>
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            confirmAction === "clear"
              ? "Confirm clear chat"
              : "Confirm delete chat"
          }
          className="fixed inset-0 z-110 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmAction(null)}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-xl bg-[#282142] p-5 text-white shadow-xl"
          >
            <h2 className="text-lg font-medium">
              {confirmAction === "clear"
                ? "Clear this chat?"
                : selectedUser.isGroup
                  ? "Delete this group?"
                  : "Delete this user chat?"}
            </h2>
            <p className="mt-2 text-sm text-gray-300">
              {confirmAction === "clear"
                ? "Your message history for this chat will be cleared."
                : selectedUser.isGroup
                  ? "You will leave this group and remove it from your chat list."
                  : "This conversation will be removed from your chat list."}
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-full px-4 py-2 text-sm text-gray-300 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAction}
                className="rounded-full bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-400"
              >
                {confirmAction === "clear" ? "Clear" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* --------- chat area --------- */}
      <div
        ref={chatAreaRef}
        className="flex flex-col h-[calc(100%-120px)] overflow-y-scroll p-3 pb-6"
      >
        {isOffline && (
          <p
            role="status"
            className="mb-3 rounded-lg bg-amber-500/20 px-3 py-2 text-center text-xs text-amber-200"
          >
            Offline — messages will send automatically when connected
          </p>
        )}
        {messages
          .filter(
            (message) =>
              !searchQuery ||
              message.text?.toLowerCase().includes(searchQuery.toLowerCase()),
          )
          .map((msg, index) => {
          const isOwnMessage =
            String(msg.senderId?._id || msg.senderId) ===
            String(authUser._id);
          const isEditing = editingMessageId === msg._id;
          const isEmojiOnly = isEmojiOnlyMessage(msg.text);
          const visibleMenuId = frozenMenuId;

          return (
            <div
              key={msg._id || index}
              className={`flex items-end gap-2 justify-end ${
                !isOwnMessage && "flex-row-reverse"
              }`}
            >
              {msg.image ? (
                <div
                  data-message-id={msg._id}
                  className="relative mb-8"
                  onClick={(event) =>
                    handleMessageClick(event, msg._id)
                  }
                >
                  <img
                    src={msg.image}
                    alt="image"
                    onClick={() => setMediaViewerUrl(msg.image)}
                    className="h-58 w-58 max-w-[70vw] max-h-[70vw] rounded-lg border border-gray-700 object-cover"
                  />
                  {!selectedUser.isGroup && visibleMenuId === msg._id && (
                    <div
                      onClick={(event) => event.stopPropagation()}
                      className={`absolute left-0 z-20 min-w-24 rounded-md border border-gray-600 bg-gray-900 py-1 shadow-lg ${
                        hoverMenuPlacement === "above"
                          ? "bottom-full mb-1"
                          : "top-full mt-1"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo(msg);
                          setFrozenMenuId(null);
                        }}
                        className="block w-full px-3 py-1.5 text-left text-sm text-white hover:bg-white/10"
                      >
                        Reply
                      </button>
                      <div className="flex gap-1 px-2 py-1">
                        {["❤️", "😂", "🔥"].map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => reactToMessage(msg._id, emoji)}
                            className="rounded px-1 hover:bg-white/10"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                      {isOwnMessage && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg._id)}
                          className="block w-full px-3 py-1.5 text-left text-sm text-red-300 hover:bg-white/10"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : isEditing ? (
                <form
                  onSubmit={handleSaveEdit}
                  className="mb-8 flex items-end gap-2"
                >
                  <textarea
                    ref={editTextareaRef}
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    onKeyDown={handleEditKeyDown}
                    aria-label="Edit message"
                    rows={1}
                    wrap="soft"
                    className="block max-w-50 resize-none overflow-hidden whitespace-pre-wrap wrap-break-words rounded-lg bg-violet-500/30 p-2 text-sm font-light text-white outline-none"
                    autoFocus
                  />
                  <button
                    type="submit"
                    aria-label="Save changes"
                    title="Save"
                    className="mb-2 text-xl leading-none text-green-400 hover:text-green-300"
                  >
                    ✓
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMessageId(null);
                      setEditText("");
                    }}
                    aria-label="Cancel editing"
                    title="Cancel"
                    className="mb-2 text-xl leading-none text-gray-300 hover:text-white"
                  >
                    ✕
                  </button>
                </form>
              ) : (
                <div
                  data-message-id={msg._id}
                  className="relative mb-8"
                  onClick={(event) =>
                    handleMessageClick(event, msg._id)
                  }
                >
                  {isEmojiOnly ? (
                    <div className="emoji-only-message">
                      {msg.senderName && !isOwnMessage && (
                        <p className="mb-1 text-xs font-medium text-violet-200">
                          {msg.senderName}
                        </p>
                      )}
                      <AnimatedEmojiText text={msg.text} />
                    </div>
                  ) : (
                    <div
                      className={`p-2 max-w-50 md:text-sm font-light rounded-lg whitespace-pre-wrap wrap-break-words bg-violet-500/30 text-white ${
                        isOwnMessage ? "rounded-br-none" : "rounded-bl-none"
                      }`}
                    >
                      {msg.replyTo && (
                        <div className="mb-1 border-l-2 border-violet-300/70 pl-2 text-xs text-gray-300">
                          {msg.replyTo.text ||
                            (msg.replyTo.image ? "Image" : "Message")}
                        </div>
                      )}
                      {msg.senderName && !isOwnMessage && (
                        <p className="mb-1 text-xs font-medium text-violet-200">
                          {msg.senderName}
                        </p>
                      )}
                      <AnimatedEmojiText text={msg.text} />
                      {msg.reactions?.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {msg.reactions.map((reaction, reactionIndex) => (
                            <span
                              key={`${reaction.userId}-${reaction.emoji}-${reactionIndex}`}
                              className="rounded-full bg-black/20 px-1.5"
                            >
                              {reaction.emoji}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {!selectedUser.isGroup && visibleMenuId === msg._id && (
                    <div
                      onClick={(event) => event.stopPropagation()}
                      className={`absolute left-0 z-20 min-w-24 rounded-md border border-gray-600 bg-gray-900 py-1 shadow-lg ${
                        hoverMenuPlacement === "above"
                          ? "bottom-full mb-1"
                          : "top-full mt-1"
                      }`}
                    >
                      {isOwnMessage && msg.text && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMessageId(msg._id);
                            setEditText(msg.text);
                            setFrozenMenuId(null);
                          }}
                          className="block w-full px-3 py-1.5 text-left text-sm text-white hover:bg-white/10"
                        >
                          Edit
                        </button>
                      )}
                      {isOwnMessage && msg.text && (
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg)}
                          className="block w-full px-3 py-1.5 text-left text-sm text-white hover:bg-white/10"
                        >
                          Copy
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo(msg);
                          setFrozenMenuId(null);
                        }}
                        className="block w-full px-3 py-1.5 text-left text-sm text-white hover:bg-white/10"
                      >
                        Reply
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setForwardingMessage(msg);
                          setFrozenMenuId(null);
                        }}
                        className="block w-full px-3 py-1.5 text-left text-sm text-white hover:bg-white/10"
                      >
                        Forward
                      </button>
                      <div className="flex gap-1 px-2 py-1">
                        {["❤️", "😂", "🔥"].map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => reactToMessage(msg._id, emoji)}
                            className="rounded px-1 hover:bg-white/10"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                      {isOwnMessage && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg._id)}
                          className="block w-full px-3 py-1.5 text-left text-sm text-red-300 hover:bg-white/10"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {isOwnMessage && !isEditing && (
                msg.deliveryStatus === "failed" ? (
                  <button
                    type="button"
                    onClick={() => retryMessage(msg._id)}
                    className="mb-8 shrink-0 rounded-full border border-red-400/50 px-2 py-1 text-[10px] text-red-300"
                  >
                    Retry
                  </button>
                ) : msg.deliveryStatus === "queued" ? (
                  <span className="mb-8 shrink-0 text-[10px] text-amber-300">
                    Queued
                  </span>
                ) : (
                  <svg
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`mb-8 h-4 w-4 shrink-0 ${
                      msg.deliveryStatus === "read"
                        ? "text-blue-400"
                        : msg.deliveryStatus === "delivered"
                          ? "text-green-400"
                          : "text-gray-300"
                    }`}
                    aria-label={
                      msg.deliveryStatus === "read"
                        ? "Read"
                        : msg.deliveryStatus === "delivered"
                          ? "Delivered"
                          : "Sent"
                    }
                  >
                    <circle cx="8" cy="8" r="6.25" />
                    <path d="m5.4 8.1 1.7 1.7 3.5-3.6" />
                  </svg>
                )
              )}

              {isOwnMessage && msg.seenAt && (
                <span className="mb-8 text-[10px] text-blue-400">
                  Seen {formatMessageTime(msg.seenAt)}
                </span>
              )}

              <div className="text-center text-xs">
                <p className="text-gray-500">
                  {formatMessageTime(msg.createdAt)}
                </p>
              </div>
            </div>
          );
          })}
        {typingUsers[selectedUser._id] && (
          <p
            role="status"
            aria-live="polite"
            className="mb-8 text-xs text-gray-300"
          >
            {selectedUser.fullName} is typing
            <span className="typing-dots ml-1" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </p>
        )}
        <div ref={scrollEnd}></div>
      </div>

      {/* --------- bottom area --------- */}
      {replyTo && (
        <div className="absolute bottom-20 left-3 right-3 rounded-lg bg-gray-900/95 px-3 py-2 text-xs text-gray-300">
          Replying to: {replyTo.text || "image"}
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            className="ml-2 text-white"
          >
            ✕
          </button>
        </div>
      )}
      <div className="absolute bottom-0 left-0 right-0 flex items-center gap-2 p-2 sm:gap-3 sm:p-3">
        <div className="relative flex min-w-0 flex-1 items-center rounded-full bg-gray-100/12 px-2 sm:px-3">
          <div ref={emojiPickerRef}>
            <button
              type="button"
              onClick={handleEmojiPickerToggle}
              aria-label="Toggle emoji picker"
              aria-expanded={emojiPickerOpen}
              aria-haspopup="dialog"
              className="mr-2 rounded-full p-1.5 text-xl leading-none text-gray-300 transition hover:scale-110 hover:bg-violet-400/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
            >
              😀
            </button>

            {emojiPickerOpen && (
              <div
                role="dialog"
                aria-label="Choose an emoji"
                className="emoji-picker-panel absolute bottom-full left-0 z-50 mb-3 overflow-hidden rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.7)]"
                style={{
                  width: "200px",
                  maxHeight: "calc(100dvh - 7rem)",
                  backgroundColor: "#151515",
                  isolation: "isolate",
                }}
              >
                <Picker
                  data={emojiData}
                  onEmojiSelect={(emoji) => handleInsertEmoji(emoji.native)}
                  dynamicWidth
                  emojiButtonColors={["rgba(139, 92, 246, 0.22)"]}
                  emojiButtonSize={38}
                  emojiSize={24}
                  maxFrequentRows={3}
                  previewPosition="none"
                  searchPosition="sticky"
                  skinTonePosition="search"
                  theme="dark"
                />
              </div>
            )}
            {pendingMedia && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Preview image"
                className="fixed inset-0 z-100 flex items-center justify-center bg-black/80 p-4"
              >
                <div className="rounded-xl bg-gray-900 p-4">
                  <img
                    src={pendingMedia.image}
                    alt="Preview"
                    className="max-h-[70vh] max-w-[70vw] rounded-lg"
                  />
                  <div className="mt-3 flex justify-end gap-3">
                    <button type="button" onClick={() => setPendingMedia(null)}>
                      Cancel
                    </button>
                    <button type="button" onClick={confirmPendingMedia}>
                      Send
                    </button>
                  </div>
                </div>
              </div>
            )}
            {mediaViewerUrl && (
              <button
                type="button"
                onClick={() => setMediaViewerUrl(null)}
                aria-label="Close media viewer"
                className="fixed inset-0 z-100 flex items-center justify-center bg-black/90 p-4"
              >
                <img
                  src={mediaViewerUrl}
                  alt="Media viewer"
                  className="max-h-[90vh] max-w-[90vw]"
                />
              </button>
            )}
            {forwardingMessage && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Forward message"
                className="fixed inset-0 z-100 flex items-center justify-center bg-black/80 p-4"
              >
                <div className="rounded-xl bg-gray-900 p-4">
                  <p className="mb-3 text-white">Forward to</p>
                  {users.map((user) => (
                    <button
                      key={user._id}
                      type="button"
                      onClick={() => handleForward(user._id)}
                      className="block w-full p-2 text-left text-white hover:bg-white/10"
                    >
                      {user.fullName}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setForwardingMessage(null)}
                    className="mt-3 text-gray-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
          <textarea
            ref={inputRef}
            onPaste={handlePaste}
            onSelect={(e) => {
              inputSelectionRef.current = {
                start: e.target.selectionStart,
                end: e.target.selectionEnd,
              };
            }}
            onChange={(e) => {
              setInput(e.target.value);
              handleTyping(e.target.value);
              inputSelectionRef.current = {
                start: e.target.selectionStart,
                end: e.target.selectionEnd,
              };
            }}
            value={input}
            onKeyDown={handleInputKeyDown}
            rows={1}
            placeholder="Send a message"
            className="min-w-0 flex-1 resize-none overflow-y-auto rounded-lg border-none p-3 text-sm text-white outline-none placeholder-gray-400"
          />
          <input
            onChange={handleSendImage}
            type="file"
            id="image"
            accept="image/*"
            hidden
          />
          <div ref={gifMenuRef} className="relative">
            <button
              type="button"
              onClick={handleGifButtonClick}
              aria-label="Open GIF options"
              aria-expanded={gifMenuOpen}
              className="mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-xs font-semibold text-gray-300 transition hover:bg-violet-400/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
            >
              GIF
            </button>
            {gifMenuOpen && (
              <div className="absolute bottom-full left-0 z-50 mb-2 w-40 rounded-lg border border-gray-600 bg-[#282142] p-2 text-sm text-white shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setGifMenuOpen(false);
                    handlePasteGif();
                  }}
                  className="w-full rounded px-3 py-2 text-left hover:bg-white/10"
                >
                  Paste from clipboard
                </button>
                <button
                  type="button"
                  onClick={handleChooseGif}
                  className="w-full rounded px-3 py-2 text-left hover:bg-white/10"
                >
                  Choose GIF file
                </button>
              </div>
            )}
          </div>
          <input
            ref={gifInputRef}
            onChange={handleGifFile}
            type="file"
            accept="image/gif"
            hidden
          />
          <label
            htmlFor="image"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-violet-400/20"
          >
            <img
              src={assets.gallery_icon}
              alt="gallery"
              className="w-5"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={handleSendMessage}
          aria-label="Send message"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-violet-400/20"
        >
          <img src={assets.send_button} alt="" className="w-7" />
        </button>
      </div>
    </div>
  ) : (
    <div className="flex flex-col items-center justify-center gap-2 text-gray-500 bg-white/10 max-md:hidden">
      <img src={assets.logo_icon} alt="logo" className="max-w-16" />
      <p className="text-lg font-medium text-white">Chat anytime, anywhere</p>
    </div>
  );
};

export default ChatContainer;
