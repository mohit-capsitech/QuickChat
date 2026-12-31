import { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import assets from "../assets/assets";
import { AuthContext } from "../../context/AuthContext.js";
import ProfilePictureViewer from "../components/ProfilePictureViewer";

const ProfilePage = () => {
  const { authUser, updateProfile, deleteAccount } = useContext(AuthContext);

  const [selectedImg, setSelectedImg] = useState(null);
  const navigate = useNavigate();
  const [name, setName] = useState(authUser.fullName);
  const [bio, setBio] = useState(authUser.bio);
  const [profilePictureUrl, setProfilePictureUrl] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteAccount = async (event) => {
    event.preventDefault();
    if (!deletePassword || isDeleting) return;

    setIsDeleting(true);
    const deleted = await deleteAccount(deletePassword);
    setIsDeleting(false);

    if (deleted) {
      setShowDeleteConfirm(false);
      setDeletePassword("");
      navigate("/login");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedImg) {
      const updated = await updateProfile({ fullName: name, bio });
      if (updated) {
        navigate("/");
      }
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(selectedImg);
    reader.onload = async () => {
      const base64Image = reader.result;
      const updated = await updateProfile({
        profilePic: base64Image,
        fullName: name,
        bio,
      });
      if (updated) {
        navigate("/");
      }
    };
  };

  return (
    <div className="min-h-dvh bg-cover bg-no-repeat flex items-center justify-center">
      <button
        type="button"
        onClick={() => navigate(-1)}
        aria-label="Go back"
        className="fixed left-4 top-4 rounded-full border border-gray-500 bg-black/40 px-4 py-2 text-white hover:bg-black/60"
      >
        ← Back
      </button>
      <div className="w-5/6 max-w-2xl backdrop-blur-2xl text-gray-300 border-2 border-gray-600 flex items-center justify-between max-sm:flex-col-reverse rounded-lg">
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-5 p-10 flex-1"
        >
          <h3 className="text-lg">Profile details</h3>
          <label
            htmlFor="avatar"
            className="flex items-center gap-3 cursor-pointer"
          >
            <input
              onChange={(e) => setSelectedImg(e.target.files[0])}
              type="file"
              id="avatar"
              accept=".png, .jpg, .jpeg"
              hidden
            />
            <img
              src={
                selectedImg
                  ? URL.createObjectURL(selectedImg)
                  : assets.avatar_icon
              }
              alt="profile"
              className="w-12 h-12 rounded-full object-cover"
            />
            upload profile image
          </label>
          <input
            onChange={(e) => setName(e.target.value)}
            value={name}
            type="text"
            required
            placeholder="Your name"
            className="p-2 border border-gray-500 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
          <textarea
            onChange={(e) => setBio(e.target.value)}
            value={bio}
            placeholder="Write profile bio"
            required
            className="p-2 border border-gray-500 rounded-md focus:outline-none focus:ring-2 focus:ring-violet-500"
            rows={4}
          ></textarea>
          <button
            type="submit"
            className="bg-linear-to-r from-purple-400 to-violet-600 text-white p-2 rounded-full text-lg cursor-pointer"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="border border-red-400/60 text-red-300 p-2 rounded-full text-sm cursor-pointer hover:bg-red-500/10"
          >
            Delete account
          </button>
        </form>
        <button
          type="button"
          onClick={() =>
            setProfilePictureUrl(authUser?.profilePic || assets.logo_icon)
          }
          aria-label="View your profile picture"
          className="mx-10 shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 max-sm:mt-10"
        >
          <img
            className="h-44 w-44 max-w-[70vw] rounded-full object-cover"
            src={authUser?.profilePic || assets.logo_icon}
            alt=""
          />
        </button>
      </div>
      {showDeleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm account deletion"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => {
            if (!isDeleting) setShowDeleteConfirm(false);
          }}
        >
          <form
            onSubmit={handleDeleteAccount}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm rounded-xl border border-gray-600 bg-[#282142] p-5 text-white shadow-xl"
          >
            <h2 className="text-lg font-medium">Delete your account?</h2>
            <p className="mt-2 text-sm text-gray-300">
              This permanently deletes your account, messages, and groups.
            </p>
            <input
              value={deletePassword}
              onChange={(event) => setDeletePassword(event.target.value)}
              type="password"
              required
              autoFocus
              placeholder="Enter password"
              className="mt-4 w-full rounded-md border border-gray-500 bg-white/10 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-violet-500"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isDeleting}
                className="rounded-full px-4 py-2 text-sm text-gray-300 hover:bg-white/10 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isDeleting}
                className="rounded-full bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isDeleting ? "Deleting..." : "Delete account"}
              </button>
            </div>
          </form>
        </div>
      )}
      <ProfilePictureViewer
        imageUrl={profilePictureUrl}
        alt="Your"
        onClose={() => setProfilePictureUrl(null)}
      />
    </div>
  );
};

export default ProfilePage;
