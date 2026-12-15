import { createContext, useContext } from "react";

export const ChatContext = createContext(null);

export const useChat = () => {
  const context = useContext(ChatContext);

  if (!context) {
    throw new Error("useChat phải được dùng bên trong ChatProvider.");
  }

  return context;
};