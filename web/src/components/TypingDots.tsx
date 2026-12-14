export function TypingDots() {
  return (
    <div className="flex items-center gap-1 self-start rounded-2xl rounded-bl-sm bg-white px-4 py-3 shadow-sm dark:bg-slate-800" aria-label="typing" role="status">
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="typing-dot size-2 rounded-full bg-slate-400" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </div>
  );
}
