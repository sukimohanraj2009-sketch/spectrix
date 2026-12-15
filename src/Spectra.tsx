import { useState, useRef, useEffect, type ReactNode } from "react";
import SpectraLogo from "./SpectraLogo";
import "./Spectra.css";

type Message = { role: "user" | "assistant"; content: string };

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g).map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**"))
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*"))
      return <em key={key}>{part.slice(1, -1)}</em>;
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`"))
      return <code key={key}>{part.slice(1, -1)}</code>;
    return part;
  });
}

const BULLET = /^\s*[-*•]\s+/;
const NUMBER = /^\s*\d+[.)]\s+/;

function renderMarkdown(src: string): ReactNode[] {
  const lines = src.replace(/\r/g, "").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let k = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim().startsWith("```")) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        code.push(lines[i]);
        i++;
      }
      i++;
      out.push(
        <pre key={k++}>
          <code>{code.join("\n")}</code>
        </pre>
      );
      continue;
    }

    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      out.push(
        <p key={k++} className="spectra-h">
          {renderInline(h[2], `h${k}`)}
        </p>
      );
      i++;
      continue;
    }

    if (BULLET.test(line)) {
      const items: string[] = [];
      while (i < lines.length && BULLET.test(lines[i])) {
        items.push(lines[i].replace(BULLET, ""));
        i++;
      }
      out.push(
        <ul key={k++}>
          {items.map((t, j) => (
            <li key={j}>{renderInline(t, `u${k}-${j}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    if (NUMBER.test(line)) {
      const items: string[] = [];
      while (i < lines.length && NUMBER.test(lines[i])) {
        items.push(lines[i].replace(NUMBER, ""));
        i++;
      }
      out.push(
        <ol key={k++}>
          {items.map((t, j) => (
            <li key={j}>{renderInline(t, `o${k}-${j}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    if (line.trim() === "") {
      i++;
      continue;
    }

    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,6}\s|\s*```)/.test(lines[i]) &&
      !BULLET.test(lines[i]) &&
      !NUMBER.test(lines[i])
    ) {
      para.push(lines[i]);
      i++;
    }
    if (para.length === 0) {
      para.push(lines[i]);
      i++;
    }
    out.push(<p key={k++}>{renderInline(para.join(" "), `p${k}`)}</p>);
  }
  return out;
}

export default function Spectra({ ready = true }: { ready?: boolean }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [queued, setQueued] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Hi, I'm **Spectra**, your AI tutor. What would you like to learn today?",
    },
  ]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open, loading]);

  useEffect(() => {
    function onOpen(e: Event) {
      const detail = (e as CustomEvent<{ prompt?: string }>).detail;
      setOpen(true);
      if (detail?.prompt) setQueued(detail.prompt);
    }
    function onClick(e: MouseEvent) {
      const el = (e.target as Element | null)?.closest("[data-spectra-open]");
      if (el) {
        setOpen(true);
        const p = el.getAttribute("data-spectra-prompt");
        if (p) setQueued(p);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("spectra:open", onOpen);
    document.addEventListener("click", onClick);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("spectra:open", onOpen);
      document.removeEventListener("click", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (queued) {
      const text = queued;
      setQueued(null);
      void send(text);
    }
  }, [queued]);

  async function send(override?: string) {
    const text = (override ?? input).trim();
    if (!text || loading) return;

    const next: Message[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      const data = await res.json();
      setMessages([
        ...next,
        {
          role: "assistant",
          content: data.reply || "Sorry, something went wrong. Please try again.",
        },
      ]);
    } catch {
      setMessages([
        ...next,
        { role: "assistant", content: "Network error. Please try again." },
      ]);
    }
    setLoading(false);
  }
  if (!ready) return null;
  return (
    <>
      {open && (
        <div className="spectra-panel" role="dialog" aria-label="Spectra AI Tutor">
          <div className="spectra-header">
            <SpectraLogo size={34} />
            <div className="spectra-title">
              <strong>Spectra</strong>
              <small>AI Tutor · online</small>
            </div>
            <button className="spectra-close" onClick={() => setOpen(false)} aria-label="Close">
              ×
            </button>
          </div>

          <div className="spectra-messages">
            {messages.map((m, i) => (
              <div key={i} className={`spectra-msg ${m.role}`}>
                {m.role === "assistant" ? renderMarkdown(m.content) : m.content}
              </div>
            ))}
            {loading && <div className="spectra-msg assistant">Thinking…</div>}
            <div ref={endRef} />
          </div>

          <div className="spectra-input">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Ask Spectra anything…"
            />
            <button onClick={() => send()}>Send</button>
          </div>
        </div>
      )}

      <button
        className="spectra-fab"
        onClick={() => setOpen((o) => !o)}
        aria-label="Open Spectra AI Tutor"
      >
        <SpectraLogo size={28} />
        <span>Spectra</span>
      </button>
    </>
  );
}
