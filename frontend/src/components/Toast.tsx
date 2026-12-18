// Toast notifications announced politely to screen readers.

import {
    createContext,
    useCallback,
    useContext,
    useRef,
    useState,
} from 'react';
import type { ReactNode } from 'react';

export type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
    id: number;
    kind: ToastKind;
    message: string;
}

interface ToastContextValue {
    notify: (kind: ToastKind, message: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
    notify: () => undefined,
});

export function useToast(): ToastContextValue {
    return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const nextId = useRef(1);

    const notify = useCallback((kind: ToastKind, message: string) => {
        const id = nextId.current++;
        setToasts((current) => [...current.slice(-2), { id, kind, message }]);
        window.setTimeout(() => {
            setToasts((current) => current.filter((toast) => toast.id !== id));
        }, 5000);
    }, []);

    return (
        <ToastContext.Provider value={{ notify }}>
            {children}
            <div className="toast-region" aria-live="polite">
                {toasts.map((toast) => (
                    <div key={toast.id} className={`toast toast-${toast.kind}`}>
                        {toast.message}
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}
