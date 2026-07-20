export default function LoadingState({ message = "Loading..." }: { message?: string }) {
  return (
    <div className="loading-state" role="status">
      <div className="typing" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <span>{message}</span>
    </div>
  );
}
