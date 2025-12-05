import { useState } from "preact/hooks";

const ADMIN_PASSWORD = "admin";

export function useAdminLock(isAdmin: boolean) {
  const [isLocked, setIsLocked] = useState(true);

  const toggleLock = () => {
    if (isLocked) {
      const password = prompt("Enter password to unlock:");
      if (password === ADMIN_PASSWORD) {
        setIsLocked(false);
      } else if (password !== null) {
        alert("Incorrect password");
      }
    } else {
      setIsLocked(true);
    }
  };

  return { isLocked, toggleLock };
}

