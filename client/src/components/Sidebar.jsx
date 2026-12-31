import { useContext, useEffect, useRef, useState } from "react";
import assets from "../assets/assets";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext.js";
import { ChatContext } from "../../context/ChatContext.js";
import ProfilePictureViewer from "./ProfilePictureViewer";

const Sidebar = () => {
  const {
    getUsers,
    getAllUsers,
    allUsers,
    reopenConversation,
    users,
    getGroups,
    groups,
    createGroup,
    selectedUser,
    setSelectedUser,
    unseenMessages,
    setUnseenMessages,
    notificationPermission,
    requestNotificationPermission,
  } = useContext(ChatContext);

  const { logout, onlineUsers } = useContext(AuthContext);

  const [input, setInput] = useState("");
  const [theme, setTheme] = useState(
    () => localStorage.getItem("quickchat-theme") || "default",
  );
  const [notificationSound, setNotificationSound] = useState(
    () => localStorage.getItem("quickchat-notification-sound") !== "off",
  );
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupMemberIds, setGroupMemberIds] = useState([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profilePictureUrl, setProfilePictureUrl] = useState(null);
  const [showAllUsers, setShowAllUsers] = useState(false);
  const menuRef = useRef(null);
  const isCreatingGroupRef = useRef(false);
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [groupCreationKey, setGroupCreationKey] = useState("");

  const navigate = useNavigate();

  const filteredUsers = input
    ? users.filter((user) =>
        user.fullName.toLowerCase().includes(input.toLowerCase()),
      )
    : users;

  useEffect(() => {
    getUsers();
    getGroups();
    getAllUsers();
  }, [getAllUsers, getGroups, getUsers]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("quickchat-theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(
      "quickchat-notification-sound",
      notificationSound ? "on" : "off",
    );
  }, [notificationSound]);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleCreateGroup = async (event) => {
    event.preventDefault();
    if (isCreatingGroupRef.current) return;
    isCreatingGroupRef.current = true;
    setIsCreatingGroup(true);

    const group = await createGroup({
      name: groupName,
      memberIds: groupMemberIds,
      creationKey: groupCreationKey,
    });

    if (group) {
      setSelectedUser(group);
      setShowCreateGroup(false);
      setGroupName("");
      setGroupMemberIds([]);
      setGroupCreationKey("");
    }

    isCreatingGroupRef.current = false;
    setIsCreatingGroup(false);
  };

  return (
    <div
      className={`bg-[#8185B2]/10 h-full p-5 rounded-r-xl overflow-y-scroll text-white relative ${
        selectedUser ? "max-md:hidden" : ""
      }`}
    >
      <div className="pb-5">
        <div className="flex justify-between items-center">
          <img src={assets.logo} alt="logo" className="w-40 max-w-[70%]" />
          <div ref={menuRef} className="relative py-2">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label="Open home menu"
              aria-expanded={menuOpen}
              className="rounded p-1"
            >
              <img
                src={assets.menu_icon}
                alt="menu"
                className="max-h-5 cursor-pointer"
              />
            </button>
            {menuOpen && (
              <div className="absolute top-full right-0 z-20 w-44 p-5 rounded-md bg-[#282142] border border-gray-600 text-gray-100">
              <p
                onClick={() => navigate("/profile")}
                className="cursor-pointer text-sm"
              >
                Edit Profile
              </p>
              <hr className="my-2 border-t border-gray-500" />
              <button
                type="button"
                onClick={() =>
                  setTheme((current) =>
                    current === "default" ? "midnight" : "default",
                  )
                }
                className="cursor-pointer text-left text-sm"
              >
                Theme: {theme === "default" ? "Default" : "Midnight"}
              </button>
              <hr className="my-2 border-t border-gray-500" />
              <button
                type="button"
                onClick={() => setNotificationSound((enabled) => !enabled)}
                className="cursor-pointer text-left text-sm"
              >
                Notification sound: {notificationSound ? "On" : "Off"}
              </button>
              <hr className="my-2 border-t border-gray-500" />
              <button
                type="button"
                onClick={requestNotificationPermission}
                disabled={
                  notificationPermission === "granted" ||
                  notificationPermission === "denied" ||
                  notificationPermission === "unsupported"
                }
                className="cursor-pointer text-left text-sm disabled:cursor-not-allowed disabled:text-neutral-400"
              >
                {notificationPermission === "granted"
                  ? "Notifications enabled"
                  : notificationPermission === "denied"
                    ? "Notifications blocked"
                    : notificationPermission === "unsupported"
                      ? "Notifications unsupported"
                      : "Enable notifications"}
              </button>
              <hr className="my-2 border-t border-gray-500" />
              <p onClick={() => logout()} className="cursor-pointer text-sm">
                Logout
              </p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-[#282142] rounded-full flex items-center gap-2 py-3 px-4 mt-5">
          <img src={assets.search_icon} alt="Search" className="w-3" />
          <input
            onChange={(e) => setInput(e.target.value)}
            type="text"
            className="bg-transparent border-none outline-none text-white text-xs placeholder-[#c8c8c8] flex-1"
            placeholder="Search User..."
          />
        </div>
      </div>

      <div className="mb-4">
        <button
          type="button"
          onClick={() => {
            setShowCreateGroup((show) => {
              const next = !show;
              if (next) {
                setGroupCreationKey(
                  globalThis.crypto?.randomUUID?.() ||
                    `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                );
              } else {
                setGroupCreationKey("");
              }
              return next;
            });
          }}
          className="w-full rounded-full bg-violet-500/30 px-4 py-2 text-sm"
        >
          {showCreateGroup ? "Cancel group" : "Create group"}
        </button>
        {showCreateGroup && (
          <form
            onSubmit={handleCreateGroup}
            className="mt-3 rounded-lg bg-[#282142] p-3"
          >
            <input
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              placeholder="Group name"
              className="w-full rounded-md bg-white/10 px-3 py-2 text-sm outline-none"
            />
            <div className="my-3 max-h-28 overflow-y-auto">
              {users.map((user) => (
                <label
                  key={user._id}
                  className="flex items-center gap-2 py-1 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={groupMemberIds.includes(user._id)}
                    onChange={(event) =>
                      setGroupMemberIds((ids) =>
                        event.target.checked
                          ? [...ids, user._id]
                          : ids.filter((id) => id !== user._id),
                      )
                    }
                  />
                  {user.fullName}
                </label>
              ))}
            </div>
            <button
              type="submit"
              disabled={isCreatingGroup}
              className="w-full rounded-md bg-violet-500 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isCreatingGroup ? "Creating..." : "Create"}
            </button>
          </form>
        )}
      </div>

      {groups.length > 0 && (
        <div className="mb-4">
          <p className="mb-2 text-xs text-gray-400">Groups</p>
          {groups.map((group) => (
            <div
              key={group._id}
              onClick={() => setSelectedUser(group)}
              className={`cursor-pointer rounded p-2 pl-4 ${
                selectedUser?._id === group._id ? "bg-[#282142]/50" : ""
              }`}
            >
              {group.name}
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col">
        {filteredUsers.map((user) => (
          <div
            onClick={() => {
              setSelectedUser(user);
              setUnseenMessages((prev) => ({ ...prev, [user._id]: 0 }));
            }}
            key={user._id}
            className={`relative flex items-center gap-2 p-2 pl-4 rounded cursor-pointer max-sm:text-sm ${
              selectedUser?._id === user._id && "bg-[#282142]/50"
            }`}
          >
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setProfilePictureUrl(user?.profilePic || assets.avatar_icon);
              }}
              aria-label={`View ${user.fullName}'s profile picture`}
              className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
            >
              <img
                src={user?.profilePic || assets.avatar_icon}
                alt=""
                className="w-9 h-9 rounded-full object-cover"
              />
            </button>
            <div className="flex flex-col leading-5">
              <p>{user.fullName}</p>
              {onlineUsers.includes(user._id) ? (
                <span className="text-green-400 text-xs">Online</span>
              ) : (
                <span className="text-neutral-400 text-xs">Offline</span>
              )}
            </div>
            {unseenMessages[user._id] > 0 && (
              <p className="absolute top-4 right-4 text-xs h-5 w-5 flex justify-center items-center rounded-full bg-violet-500/50">
                {unseenMessages[user._id]}
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="sticky bottom-0 z-10 h-14 pointer-events-none">
        <button
          type="button"
          onClick={() => setShowAllUsers(true)}
          aria-label="View all users"
          title="View all users"
          className="pointer-events-auto mt-0 flex h-14 w-14 items-center justify-center rounded-full bg-violet-500 text-3xl text-white shadow-lg shadow-violet-950/40 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
        >
          +
        </button>
      </div>

      {showAllUsers && (
        <div className="absolute inset-0 z-30 flex flex-col bg-[#17132b]/95 p-5 backdrop-blur-md">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">All users</h2>
            <button
              type="button"
              onClick={() => setShowAllUsers(false)}
              aria-label="Close all users"
              className="rounded-full px-3 py-1 text-xl text-gray-300 hover:bg-white/10"
            >
              x
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            {allUsers.map((user) => (
              <button
                type="button"
                key={user._id}
                onClick={() => {
                  reopenConversation(user);
                  setShowAllUsers(false);
                  setUnseenMessages((previous) => ({
                    ...previous,
                    [user._id]: 0,
                  }));
                }}
                className="flex w-full items-center gap-3 rounded-lg p-3 text-left hover:bg-white/10"
              >
                <img
                  src={user.profilePic || assets.avatar_icon}
                  alt=""
                  className="h-10 w-10 rounded-full object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate">{user.fullName}</p>
                  {onlineUsers.includes(user._id) ? (
                    <span className="text-xs text-green-400">Online</span>
                  ) : (
                    <span className="text-xs text-neutral-400">Offline</span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <ProfilePictureViewer
        imageUrl={profilePictureUrl}
        alt="User"
        onClose={() => setProfilePictureUrl(null)}
      />
    </div>
  );
};

export default Sidebar;
