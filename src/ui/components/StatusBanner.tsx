// Never show stale data silently. When Gmail auth lapses (token expired/revoked,
// design failure mode 3) we surface an inline banner with a reconnect action
// instead of a quietly frozen queue.
interface Props {
  onReconnect: () => void;
}

export function StatusBanner({ onReconnect }: Props) {
  return (
    <div className="banner" role="alert">
      <span className="banner__text">Reconnect Gmail to keep your queue current.</span>
      <button className="banner__btn" onClick={onReconnect}>
        Reconnect
      </button>
    </div>
  );
}
