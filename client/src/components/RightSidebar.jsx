import { useContext, useMemo, useState } from "react";
import assets from "../assets/assets";
import { ChatContext } from "../../context/ChatContext.js";
import { AuthContext } from "../../context/AuthContext.js";
import ProfilePictureViewer from "./ProfilePictureViewer";

const RightSidebar = () => {
  const { selectedUser, messages, toggleBlockedUser } =
    useContext(ChatContext);
  const { logout, onlineUsers } = useContext(AuthContext);
  const [blocked, setBlocked] = useState(false);
  const [profilePictureUrl, setProfilePictureUrl] = useState(null);
  const msgImages = useMemo(
    () => messages.filter((msg) => msg.image).map((msg) => msg.image),
    [messages],
  );

  return (
    selectedUser && (
      <div
        className={`bg-[#8185B2]/10 text-white w-full relative overflow-y-scroll ${
          selectedUser ? "max-md:hidden" : ""
        }`}
      >
        <div className="pt-16 flex flex-col items-center gap-2 text-xs font-light mx-auto">
          <button
            type="button"
            onClick={() =>
              setProfilePictureUrl(
                selectedUser?.profilePic || assets.avatar_icon,
              )
            }
            aria-label="View profile picture"
            className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <img
              src={selectedUser?.profilePic || assets.avatar_icon}
              alt=""
              className="w-20 h-20 rounded-full object-cover"
            />
          </button>
          <h1 className="px-10 text-xl font-medium mx-auto flex items-center gap-2">
            {!selectedUser.isGroup && onlineUsers.includes(selectedUser._id) && (
              <p className="w-2 h-2 rounded-full bg-green-500"></p>
            )}
            {selectedUser.fullName || selectedUser.name}
          </h1>
          <p className="px-10 mx-auto">{selectedUser.bio}</p>
        </div>

        <hr className="border-[#ffffff50] my-4" />

        <div className="px-5 text-xs">
          <p>Media</p>
          <div className="mt-2 max-h-50 overflow-y-scroll grid grid-cols-2 gap-4 opacity-80">
            {msgImages.map((url, index) => (
              <div
                key={index}
                onClick={() => window.open(url)}
                className="cursor-pointer rounded"
              >
                <img src={url} alt="image" className="h-full rounded-md" />
              </div>
            ))}
          </div>
        </div>

        {!selectedUser.isGroup && (
          <button
            onClick={async () => {
              const isBlocked = await toggleBlockedUser(selectedUser._id);
              if (isBlocked !== null) setBlocked(isBlocked);
            }}
            className="absolute bottom-18 left-1/2 transform -translate-x-1/2 border border-red-400/50 text-red-300 text-sm py-2 px-10 rounded-full cursor-pointer"
          >
            {blocked ? "Unblock User" : "Block User"}
          </button>
        )}
        <button
          onClick={logout}
          className="absolute bottom-5 left-1/2 transform -translate-x-1/2 bg-linear-to-r from-purple-400 to-violet-600 text-white border-none text-sm font-light py-2 px-20 rounded-full cursor-pointer"
        >
          Logout
        </button>
        <ProfilePictureViewer
          imageUrl={profilePictureUrl}
          alt={selectedUser.fullName || selectedUser.name || "User"}
          onClose={() => setProfilePictureUrl(null)}
        />
      </div>
    )
  );
};

export default RightSidebar;
