import { createContext, useContext } from "react";

export const SheetKeyboardContext = createContext(0);

export function useSheetKeyboardInset() {
  return useContext(SheetKeyboardContext);
}
