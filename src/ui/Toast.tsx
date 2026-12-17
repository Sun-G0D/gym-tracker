import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

interface Toast {
  text: string;
  undo?: () => void;
}
interface Api {
  show: (text: string, undo?: () => void) => void;
  clear: () => void;
}

const Context = createContext<Api>({ show: () => undefined, clear: () => undefined });
export const useToast = () => useContext(Context);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const clear = useCallback(() => setToast(null), []);
  const api = useMemo<Api>(() => ({ show: (text, undo) => setToast(undo ? { text, undo } : { text }), clear }), [clear]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(clear, toast.undo ? 7000 : 4000);
    return () => clearTimeout(id);
  }, [toast, clear]);

  return (
    <Context.Provider value={api}>
      {children}
      <div className="toast-area" role="status">
        {toast && (
          <div className="toast">
            <span>{toast.text}</span>
            {toast.undo && (
              <button
                onClick={() => {
                  toast.undo?.();
                  clear();
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </Context.Provider>
  );
}
