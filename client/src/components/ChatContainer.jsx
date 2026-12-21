import { useContext, useEffect, useRef, useState } from "react";
import assets from "../assets/assets";
import { formatMessageTime } from "../lib/utils";
import { ChatContext } from "../../context/ChatContext.js";
import { AuthContext } from "../../context/AuthContext.js";
import toast from "react-hot-toast";
import emojiData from "@emoji-mart/data";
import Picker from "@emoji-mart/react";

const ChatContainer = () => {
  const {
    messages,
    selectedUser,
    setSelectedUser,
    sendMessage,
    getMessages,
    editMessage,
    deleteMessage,
    emitTyping,
    typingUsers,
  } = useContext(ChatContext);

  const { authUser, onlineUsers } = useContext(AuthContext);

  const scrollEnd = useRef();
  const inputRef = useRef();
  const emojiPickerRef = useRef();
  const editTextareaRef = useRef();
  const inputSelectionRef = useRef({ start: 0, end: 0 });
  const isSendingRef = useRef(false);
  const typingTimeoutRef = useRef(null);

  const [input, setInput] = useState("");
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [hoverMenuId, setHoverMenuId] = useState(null);
  const [hoverMenuPlacement, setHoverMenuPlacement] = useState("above");
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editText, setEditText] = useState("");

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
    const text = input.trim();
    stopTyping();
    setInput("");

    try {
      if (!(await sendMessage({ text }))) {
        setInput(text);
      }
    } finally {
      isSendingRef.current = false;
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

  // Handle sending an image
  const handleSendImage = async (e) => {
    const file = e.target.files[0];
    if (!file || !file.type.startsWith("image/")) {
      toast.error("select an image file");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = async () => {
      await sendMessage({ image: reader.result });
      e.target.value = "";
    };

    reader.readAsDataURL(file);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    const text = editText.trim();

    if (!text) {
      toast.error("Message cannot be empty");
      return;
    }

    if (await editMessage(editingMessageId, text)) {
      setEditingMessageId(null);
      setEditText("");
    }
  };

  const handleDeleteMessage = async (messageId) => {
    await deleteMessage(messageId);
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

  return selectedUser ? (
    <div className="h-full overflow-scroll relative backdrop-blur-lg">
      {/* --------- header --------- */}
      <div className="flex items-center gap-3 py-3 mx-4 border-b border-stone-500">
        <img
          src={selectedUser.profilePic || assets.avatar_icon}
          alt="profile"
          className="w-8 rounded-full"
        />
        <p className="flex-1 text-lg text-white flex items-center gap-2">
          {selectedUser.fullName}
          {onlineUsers.includes(selectedUser._id) && (
            <span className="w-2 h-2 rounded-full bg-green-500"></span>
          )}
        </p>
        <img
          onClick={() => setSelectedUser(null)}
          src={assets.arrow_icon}
          alt="arrow"
          className="md:hidden max-w-7"
        />
        <img
          src={assets.help_icon}
          alt="icon"
          className="max-md:hidden max-w-5"
        />
      </div>
      {/* --------- chat area --------- */}
      <div className="flex flex-col h-[calc(100%-120px)] overflow-y-scroll p-3 pb-6">
        {messages.map((msg, index) => {
          const isOwnMessage = msg.senderId === authUser._id;
          const isEditing = editingMessageId === msg._id;

          return (
            <div
              key={msg._id || index}
              className={`flex items-end gap-2 justify-end ${
                !isOwnMessage && "flex-row-reverse"
              }`}
            >
              {msg.image ? (
                <div
                  className="relative mb-8"
                  onMouseEnter={() => isOwnMessage && setHoverMenuId(msg._id)}
                  onMouseMove={(event) => {
                    if (!isOwnMessage) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    setHoverMenuPlacement(
                      event.clientY < rect.top + rect.height / 2
                        ? "above"
                        : "below",
                    );
                  }}
                  onMouseLeave={() => setHoverMenuId(null)}
                >
                  <img
                    src={msg.image}
                    alt="image"
                    className="max-w-58 border border-gray-700 rounded-lg overflow-hidden"
                  />
                  {isOwnMessage && hoverMenuId === msg._id && (
                    <div
                      className={`absolute left-0 z-20 min-w-24 rounded-md border border-gray-600 bg-gray-900 py-1 shadow-lg ${
                        hoverMenuPlacement === "above"
                          ? "bottom-full mb-1"
                          : "top-full mt-1"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleDeleteMessage(msg._id)}
                        className="block w-full px-3 py-1.5 text-left text-sm text-red-300 hover:bg-white/10"
                      >
                        Delete
                      </button>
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
                    aria-label="Edit message"
                    rows={1}
                    wrap="soft"
                    className="block max-w-50 resize-none overflow-hidden break-normal rounded-lg bg-violet-500/30 p-2 text-sm font-light text-white outline-none"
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
                  className="relative mb-8"
                  onMouseEnter={() => isOwnMessage && setHoverMenuId(msg._id)}
                  onMouseMove={(event) => {
                    if (!isOwnMessage) return;
                    const rect = event.currentTarget.getBoundingClientRect();
                    setHoverMenuPlacement(
                      event.clientY < rect.top + rect.height / 2
                        ? "above"
                        : "below",
                    );
                  }}
                  onMouseLeave={() => setHoverMenuId(null)}
                >
                  <p
                    className={`p-2 max-w-50 md:text-sm font-light rounded-lg break-normal bg-violet-500/30 text-white ${
                      isOwnMessage ? "rounded-br-none" : "rounded-bl-none"
                    }`}
                  >
                    {msg.text}
                  </p>
                  {isOwnMessage && hoverMenuId === msg._id && (
                    <div
                      className={`absolute left-0 z-20 min-w-24 rounded-md border border-gray-600 bg-gray-900 py-1 shadow-lg ${
                        hoverMenuPlacement === "above"
                          ? "bottom-full mb-1"
                          : "top-full mt-1"
                      }`}
                    >
                      {msg.text && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMessageId(msg._id);
                            setEditText(msg.text);
                            setHoverMenuId(null);
                          }}
                          className="block w-full px-3 py-1.5 text-left text-sm text-white hover:bg-white/10"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteMessage(msg._id)}
                        className="block w-full px-3 py-1.5 text-left text-sm text-red-300 hover:bg-white/10"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              )}

              {isOwnMessage && !isEditing && msg.text && (
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`mb-8 h-4 w-4 shrink-0 ${
                    msg.seen ? "text-blue-400" : "text-gray-300"
                  }`}
                  aria-label={msg.seen ? "Read" : "Sent"}
                >
                  <circle cx="8" cy="8" r="6.25" />
                  <path d="m5.4 8.1 1.7 1.7 3.5-3.6" />
                </svg>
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
            {selectedUser.fullName} is typing...
          </p>
        )}
        <div ref={scrollEnd}></div>
      </div>

      {/* --------- bottom area --------- */}
      <div className="absolute bottom-0 left-0 right-0 flex items-center gap-3 p-3">
        <div className="relative flex-1 flex items-center bg-gray-100/12 px-3 rounded-full">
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
          </div>
          <input
            ref={inputRef}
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
            onKeyDown={(e) => (e.key === "Enter" ? handleSendMessage(e) : null)}
            type="text"
            placeholder="Send a message"
            className="flex-1 text-sm p-3 border-none rounded-lg outline-none text-white placeholder-gray-400"
          />
          <input
            onChange={handleSendImage}
            type="file"
            id="image"
            accept="image/png, image/jpeg"
            hidden
          />
          <label htmlFor="image">
            <img
              src={assets.gallery_icon}
              alt="gallery"
              className="w-5 mr-2 cursor-pointer"
            />
          </label>
        </div>
        <img
          onClick={handleSendMessage}
          src={assets.send_button}
          alt="send"
          className="w-7 cursor-pointer"
        />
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
