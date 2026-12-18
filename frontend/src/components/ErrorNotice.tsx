// Error notice for failed loads or failed actions.

interface ErrorNoticeProps {
    message: string;
}

export function ErrorNotice({ message }: ErrorNoticeProps) {
    return (
        <div className="error-notice" role="alert">
            <p>{message}</p>
        </div>
    );
}
