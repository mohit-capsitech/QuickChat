import { useEffect, useRef } from "react";

const ProfilePictureViewer = ({
  imageUrl,
  alt,
  onClose,
  label,
  closeLabel = "Close image",
}) => {
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!imageUrl) return;

    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [imageUrl, onClose]);

  if (!imageUrl) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label || `${alt} profile picture`}
      onClick={onClose}
      className="fixed inset-0 z-100 flex items-center justify-center bg-black/90 p-5"
    >
      <button
        ref={closeButtonRef}
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-2xl text-white hover:bg-black/80"
      >
        ×
      </button>
      <img
        src={imageUrl}
        alt={alt}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[85dvh] max-w-[90vw] rounded-xl object-contain shadow-2xl"
      />
    </div>
  );
};

export default ProfilePictureViewer;
