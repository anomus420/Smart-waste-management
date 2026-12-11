import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { chatService } from '../../services/chatService';
import useAuth from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';

const WELCOME = {
  role: 'assistant',
  content: "Hi! I'm **EcoBot** — your waste management assistant. I can help you with:\n- Filing & tracking complaints\n- E-waste pickup scheduling\n- Recycling & disposal tips\n- Finding drop-off centres\n\nWhat can I help you with?",
};

const AUTH_SUGGESTIONS = [
  'My complaints status',
  'Check my Eco Points',
  'Schedule e-waste pickup',
  'Where are drop-off centres?',
];

const GUEST_SUGGESTIONS = [
  'How does this website work?',
  'How do I report garbage?',
  'What is e-waste pickup?',
  'Where are drop-off centres?',
];

// Rich markdown renderer with in-app deep links, bold text, and code spans (supports dark mode)
const renderContent = (text, navigate, isDark) => {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g);

  return parts.map((part, i) => {
    // Check for [Label](/route)
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const [, label, to] = linkMatch;
      return (
        <button
          key={i}
          type="button"
          onClick={() => {
            if (to.startsWith('/')) {
              navigate(to);
            } else {
              window.open(to, '_blank', 'noopener,noreferrer');
            }
          }}
          title={`Go to ${label}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            margin: '2px 3px 2px 0',
            padding: '2px 8px',
            borderRadius: '6px',
            background: isDark ? '#064e3b' : '#ecfdf5',
            border: isDark ? '1px solid #059669' : '1px solid #a7f3d0',
            color: isDark ? '#a7f3d0' : '#065f46',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            verticalAlign: 'baseline',
            lineHeight: '1.25',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = isDark ? '#047857' : '#d1fae5';
            e.currentTarget.style.borderColor = isDark ? '#10b981' : '#6ee7b7';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = isDark ? '#064e3b' : '#ecfdf5';
            e.currentTarget.style.borderColor = isDark ? '#059669' : '#a7f3d0';
          }}
        >
          <span>{label}</span>
          <span style={{ fontSize: '10px', color: isDark ? '#34d399' : '#059669' }}>↗</span>
        </button>
      );
    }

    // Bold text (**bold**)
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} style={{ fontWeight: 600, color: isDark ? '#f8fafc' : '#0f172a' }}>
          {part.slice(2, -2)}
        </strong>
      );
    }

    // Code span (`code`)
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          style={{
            background: isDark ? '#334155' : '#f3f4f6',
            color: isDark ? '#86efac' : '#166534',
            padding: '1px 5px',
            borderRadius: '4px',
            fontSize: '11.5px',
            fontFamily: 'monospace',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return part;
  });
};

// Render line breaks + rich inline elements
const MessageText = ({ content, navigate, isDark }) => (
  <span>
    {content.split('\n').map((line, i, arr) => (
      <span key={i}>
        {renderContent(line, navigate, isDark)}
        {i < arr.length - 1 && <br />}
      </span>
    ))}
  </span>
);

export default function WasteAssistant() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const themeContext = useTheme();
  
  // Detect dark mode from ThemeContext or html.dark
  const isDark =
    themeContext?.theme === 'dark' ||
    (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));

  const [open, setOpen]         = useState(false);
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [unread, setUnread]     = useState(0);

  // Position and Size for draggable & resizable window
  const [size, setSize]         = useState({ width: 380, height: 540 });
  const [position, setPosition] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);

  const panelRef  = useRef(null);
  const bottomRef = useRef(null);
  const inputRef  = useRef(null);
  const dragRef   = useRef({ startX: 0, startY: 0, startPosX: 0, startPosY: 0 });
  const resizeRef = useRef({ handle: '', startX: 0, startY: 0, startW: 0, startH: 0, startPosX: 0, startPosY: 0 });

  const suggestions = isAuthenticated ? AUTH_SUGGESTIONS : GUEST_SUGGESTIONS;

  const scrollToBottom = () =>
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });

  // Close and reset position & size to default
  const handleClose = useCallback(() => {
    setOpen(false);
    setPosition(null);
    setSize({
      width: Math.min(380, window.innerWidth - 32),
      height: Math.min(540, window.innerHeight - 100),
    });
  }, []);

  // Initialize position and dimensions when opened
  useEffect(() => {
    if (open) {
      if (!position) {
        const defaultW = Math.min(380, window.innerWidth - 32);
        const defaultH = Math.min(540, window.innerHeight - 100);
        const defaultX = Math.max(16, window.innerWidth - defaultW - 24);
        const defaultY = Math.max(16, window.innerHeight - defaultH - 88);
        setSize({ width: defaultW, height: defaultH });
        setPosition({ x: defaultX, y: defaultY });
      }
      scrollToBottom();
      setUnread(0);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open, messages, position]);

  // Personalized initial greeting
  useEffect(() => {
    if (user?.name && messages.length === 1 && messages[0].content === WELCOME.content) {
      setMessages([
        {
          role: 'assistant',
          content: `Hi **${user.name}**! I'm **EcoBot** — your waste management assistant. I can help you with:\n- Filing & tracking complaints\n- E-waste pickup scheduling\n- Finding drop-off centres\n- Checking your Eco Points\n\nWhat can I help you with today?`,
        },
      ]);
    }
  }, [user?.name, messages]);

  // Dragging from top header
  const handleHeaderMouseDown = (e) => {
    if (e.button !== 0 || e.target.closest('button')) return;
    e.preventDefault();

    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startPosX: position?.x ?? (window.innerWidth - size.width - 24),
      startPosY: position?.y ?? (window.innerHeight - size.height - 88),
    };
  };

  // Resizing from edges and corners
  const handleResizeMouseDown = (e, handle) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    setIsResizing(true);
    resizeRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startW: size.width,
      startH: size.height,
      startPosX: position?.x ?? (window.innerWidth - size.width - 24),
      startPosY: position?.y ?? (window.innerHeight - size.height - 88),
    };
  };

  // Global mousemove / mouseup listener for smooth drag & resize
  useEffect(() => {
    if (!isDragging && !isResizing) return;

    const handleMouseMove = (e) => {
      if (isDragging) {
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        const newX = Math.max(8, Math.min(window.innerWidth - size.width - 8, dragRef.current.startPosX + dx));
        const newY = Math.max(8, Math.min(window.innerHeight - size.height - 8, dragRef.current.startPosY + dy));
        setPosition({ x: newX, y: newY });
      } else if (isResizing) {
        const { handle, startX, startY, startW, startH, startPosX, startPosY } = resizeRef.current;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        const MIN_W = 320;
        const MIN_H = 400;
        const MAX_W = Math.min(850, window.innerWidth - 16);
        const MAX_H = Math.min(920, window.innerHeight - 16);

        let newW = startW;
        let newH = startH;
        let newX = startPosX;
        let newY = startPosY;

        // Horizontal stretching
        if (handle.includes('e')) {
          newW = Math.max(MIN_W, Math.min(MAX_W, startW + dx));
        } else if (handle.includes('w')) {
          const potentialW = Math.max(MIN_W, Math.min(MAX_W, startW - dx));
          newX = startPosX + (startW - potentialW);
          newW = potentialW;
        }

        // Vertical stretching
        if (handle.includes('s')) {
          newH = Math.max(MIN_H, Math.min(MAX_H, startH + dy));
        } else if (handle.includes('n')) {
          const potentialH = Math.max(MIN_H, Math.min(MAX_H, startH - dy));
          newY = startPosY + (startH - potentialH);
          newH = potentialH;
        }

        // Viewport bounds
        newX = Math.max(8, Math.min(window.innerWidth - newW - 8, newX));
        newY = Math.max(8, Math.min(window.innerHeight - newH - 8, newY));

        setSize({ width: newW, height: newH });
        setPosition({ x: newX, y: newY });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setIsResizing(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, isResizing, size]);

  // Prevent scroll chaining and prevent scrolling the background website when hovering/scrolling inside chatbox
  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;

    const handleWheel = (e) => {
      // Find the messages scroll container inside the panel
      const scrollContainer = panel.querySelector('.wa-messages-container');
      
      // If cursor is outside the messages container (e.g. header, input, borders), never scroll the background page
      if (!scrollContainer || !scrollContainer.contains(e.target)) {
        e.preventDefault();
        return;
      }

      const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
      // Is the content scrollable? (If stretched enough, scrollHeight <= clientHeight)
      const canScroll = scrollHeight > clientHeight + 2;

      if (!canScroll) {
        // Content fits completely, prevent mouse wheel from leaking to the background website
        e.preventDefault();
        return;
      }

      // If at top or bottom boundary, prevent scroll chaining to the background website
      const delta = e.deltaY;
      const isAtTop = scrollTop <= 1 && delta < 0;
      const isAtBottom = Math.ceil(scrollTop + clientHeight) >= scrollHeight - 2 && delta > 0;

      if (isAtTop || isAtBottom) {
        e.preventDefault();
      }
    };

    panel.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      panel.removeEventListener('wheel', handleWheel);
    };
  }, [open, size]);

  const sendMessage = useCallback(async (text) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg = { role: 'user', content: trimmed };
    const history = [...messages, userMsg];

    setMessages(history);
    setInput('');
    setLoading(true);

    try {
      const apiHistory = history
        .slice(1) // skip welcome
        .map(({ role, content }) => ({ role, content }));

      const res = await chatService.sendMessage(apiHistory);
      const botMsg = { role: 'assistant', content: res.data.reply };
      setMessages((prev) => [...prev, botMsg]);
      if (!open) setUnread((n) => n + 1);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: "Sorry, I couldn't connect right now. Please try again in a moment." },
      ]);
    } finally {
      setLoading(false);
    }
  }, [messages, loading, open]);

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleReset = () => {
    setMessages([
      user?.name
        ? {
            role: 'assistant',
            content: `Hi **${user.name}**! I'm **EcoBot** — your waste management assistant. I can help you with:\n- Filing & tracking complaints\n- E-waste pickup scheduling\n- Finding drop-off centres\n- Checking your Eco Points\n\nWhat can I help you with today?`,
          }
        : WELCOME,
    ]);
    setInput('');
  };

  return (
    <>
      {/* Inject animation once */}
      <style>{`
        @keyframes wa-ping { 75%,100%{transform:scale(2);opacity:0} }
        @keyframes wa-slide-up { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
        @keyframes wa-dot { 0%,80%,100%{transform:scale(0.6);opacity:0.4} 40%{transform:scale(1);opacity:1} }
        .wa-msg { animation: wa-slide-up 0.22s ease both; }
        .wa-dot:nth-child(1){animation:wa-dot 1.2s ease infinite 0s}
        .wa-dot:nth-child(2){animation:wa-dot 1.2s ease infinite 0.2s}
        .wa-dot:nth-child(3){animation:wa-dot 1.2s ease infinite 0.4s}
      `}</style>

      {/* Chat panel */}
      {open && (
        <div
          ref={panelRef}
          style={{
            position: 'fixed',
            left: position ? `${position.x}px` : undefined,
            top: position ? `${position.y}px` : undefined,
            bottom: position ? undefined : '88px',
            right: position ? undefined : '24px',
            width: `${size.width}px`,
            maxWidth: 'calc(100vw - 16px)',
            height: `${size.height}px`,
            maxHeight: 'calc(100vh - 16px)',
            background: isDark ? '#0f172a' : '#ffffff',
            borderRadius: '20px',
            boxShadow: isDark
              ? '0 12px 48px rgba(0,0,0,0.65), 0 4px 16px rgba(0,0,0,0.4)'
              : '0 8px 40px rgba(0,0,0,0.14), 0 2px 8px rgba(0,0,0,0.08)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            overscrollBehavior: 'contain',
            zIndex: 9998,
            animation: !position ? 'wa-slide-up 0.24s ease both' : 'none',
            border: isDark ? '1px solid #334155' : '1px solid #e5e7eb',
            transition: isDragging || isResizing ? 'none' : 'background 0.2s, border-color 0.2s',
          }}
        >
          {/* Edge Resize Handles */}
          <div
            onMouseDown={(e) => handleResizeMouseDown(e, 'n')}
            title="Drag edge to resize height"
            style={{ position: 'absolute', top: 0, left: 14, right: 14, height: 7, cursor: 'ns-resize', zIndex: 60 }}
          />
          <div
            onMouseDown={(e) => handleResizeMouseDown(e, 's')}
            title="Drag edge to resize height"
            style={{ position: 'absolute', bottom: 0, left: 14, right: 14, height: 7, cursor: 'ns-resize', zIndex: 60 }}
          />
          <div
            onMouseDown={(e) => handleResizeMouseDown(e, 'w')}
            title="Drag edge to resize width"
            style={{ position: 'absolute', top: 14, bottom: 14, left: 0, width: 7, cursor: 'ew-resize', zIndex: 60 }}
          />
          <div
            onMouseDown={(e) => handleResizeMouseDown(e, 'e')}
            title="Drag edge to resize width"
            style={{ position: 'absolute', top: 14, bottom: 14, right: 0, width: 7, cursor: 'ew-resize', zIndex: 60 }}
          />

          {/* Corner Resize Handles */}
          <div
            onMouseDown={(e) => handleResizeMouseDown(e, 'nw')}
            title="Drag corner to resize"
            style={{ position: 'absolute', top: 0, left: 0, width: 14, height: 14, cursor: 'nwse-resize', zIndex: 61 }}
          />
          <div
            onMouseDown={(e) => handleResizeMouseDown(e, 'ne')}
            title="Drag corner to resize"
            style={{ position: 'absolute', top: 0, right: 0, width: 14, height: 14, cursor: 'nesw-resize', zIndex: 61 }}
          />
          <div
            onMouseDown={(e) => handleResizeMouseDown(e, 'sw')}
            title="Drag corner to resize"
            style={{ position: 'absolute', bottom: 0, left: 0, width: 14, height: 14, cursor: 'nesw-resize', zIndex: 61 }}
          />
          <div
            onMouseDown={(e) => handleResizeMouseDown(e, 'se')}
            title="Drag corner to resize"
            style={{
              position: 'absolute',
              bottom: 0,
              right: 0,
              width: 16,
              height: 16,
              cursor: 'nwse-resize',
              zIndex: 61,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {/* Visual resize grip indicator */}
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
              <path d="M9 1L1 9M9 5L5 9M9 9L9 9" stroke={isDark ? '#64748b' : '#94a3b8'} strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>

          {/* Draggable Header (Top Green Area) */}
          <div
            onMouseDown={handleHeaderMouseDown}
            style={{
              background: '#16a34a',
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexShrink: 0,
              cursor: isDragging ? 'grabbing' : 'grab',
              userSelect: 'none',
              touchAction: 'none',
              borderBottom: isDark ? '1px solid #14532d' : 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', pointerEvents: 'none' }}>
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '50%',
                  background: 'rgba(255,255,255,0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '17px',
                }}
              >
                ♻
              </div>
              <div>
                <p style={{ color: 'white', fontWeight: 600, fontSize: '14px', margin: 0, fontFamily: 'Syne, sans-serif' }}>
                  EcoBot
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      background: '#86efac',
                      display: 'inline-block',
                    }}
                  />
                  <span style={{ color: 'rgba(255,255,255,0.85)', fontSize: '11.5px' }}>Online</span>
                </div>
              </div>
            </div>

            {/* Header Action Buttons */}
            <div style={{ display: 'flex', gap: '4px' }}>
              <button
                onClick={handleReset}
                title="Reset chat"
                style={{
                  background: 'rgba(255,255,255,0.18)',
                  border: 'none',
                  borderRadius: '8px',
                  width: '30px',
                  height: '30px',
                  color: 'white',
                  cursor: 'pointer',
                  fontSize: '13px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.3)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.18)')}
              >
                ↺
              </button>
              <button
                onClick={handleClose}
                title="Close"
                style={{
                  background: 'rgba(255,255,255,0.18)',
                  border: 'none',
                  borderRadius: '8px',
                  width: '30px',
                  height: '30px',
                  color: 'white',
                  cursor: 'pointer',
                  fontSize: '15px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.3)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.18)')}
              >
                ✕
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div
            className="wa-messages-container"
            style={{
              flex: 1,
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              background: isDark ? '#020617' : '#f8fafc',
              transition: 'background 0.2s',
            }}
          >
            {messages.map((msg, i) => (
              <div
                key={i}
                className="wa-msg"
                style={{
                  display: 'flex',
                  justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
                }}
              >
                {msg.role === 'assistant' && (
                  <div
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '50%',
                      background: isDark ? '#064e3b' : '#dcfce7',
                      border: isDark ? '1.5px solid #059669' : '1.5px solid #bbf7d0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '12px',
                      flexShrink: 0,
                      marginRight: '8px',
                      alignSelf: 'flex-end',
                    }}
                  >
                    ♻
                  </div>
                )}
                <div
                  style={{
                    maxWidth: '82%',
                    padding: '10px 13px',
                    borderRadius:
                      msg.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                    background: msg.role === 'user' ? '#16a34a' : isDark ? '#1e293b' : '#ffffff',
                    color: msg.role === 'user' ? '#ffffff' : isDark ? '#f1f5f9' : '#0f172a',
                    fontSize: '13.5px',
                    lineHeight: '1.55',
                    boxShadow: isDark ? '0 1px 3px rgba(0,0,0,0.3)' : '0 1px 3px rgba(0,0,0,0.07)',
                    border: msg.role === 'assistant' ? (isDark ? '1px solid #334155' : '1px solid #e2e8f0') : 'none',
                    transition: 'background 0.2s, color 0.2s, border-color 0.2s',
                  }}
                >
                  <MessageText content={msg.content} navigate={navigate} isDark={isDark} />
                </div>
              </div>
            ))}

            {/* Typing indicator */}
            {loading && (
              <div className="wa-msg" style={{ display: 'flex', alignItems: 'flex-end', gap: '8px' }}>
                <div
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '50%',
                    background: isDark ? '#064e3b' : '#dcfce7',
                    border: isDark ? '1.5px solid #059669' : '1.5px solid #bbf7d0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px',
                    flexShrink: 0,
                  }}
                >
                  ♻
                </div>
                <div
                  style={{
                    padding: '12px 16px',
                    background: isDark ? '#1e293b' : '#ffffff',
                    borderRadius: '16px 16px 16px 4px',
                    border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
                    boxShadow: isDark ? '0 1px 3px rgba(0,0,0,0.3)' : '0 1px 3px rgba(0,0,0,0.07)',
                    display: 'flex',
                    gap: '4px',
                    alignItems: 'center',
                  }}
                >
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="wa-dot"
                      style={{
                        width: '7px',
                        height: '7px',
                        borderRadius: '50%',
                        background: isDark ? '#64748b' : '#9ca3af',
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Suggestion Chips */}
          {messages.length === 1 && !loading && (
            <div
              style={{
                padding: '0 12px 10px',
                background: isDark ? '#020617' : '#f8fafc',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
                transition: 'background 0.2s',
              }}
            >
              {suggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => sendMessage(s)}
                  style={{
                    background: isDark ? '#1e293b' : '#ffffff',
                    border: isDark ? '1px solid #065f46' : '1px solid #d1fae5',
                    borderRadius: '20px',
                    padding: '5px 11px',
                    fontSize: '12px',
                    color: isDark ? '#86efac' : '#15803d',
                    cursor: 'pointer',
                    fontWeight: 500,
                    transition: 'all 0.15s',
                  }}
                  onMouseEnter={(e) => (e.target.style.background = isDark ? '#064e3b' : '#f0fdf4')}
                  onMouseLeave={(e) => (e.target.style.background = isDark ? '#1e293b' : '#ffffff')}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Bottom Input */}
          <div
            style={{
              padding: '12px',
              background: isDark ? '#0f172a' : '#ffffff',
              borderTop: isDark ? '1px solid #1e293b' : '1px solid #f1f5f9',
              flexShrink: 0,
              display: 'flex',
              gap: '8px',
              alignItems: 'flex-end',
              transition: 'background 0.2s, border-color 0.2s',
            }}
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Ask about waste disposal..."
              rows={1}
              disabled={loading}
              style={{
                flex: 1,
                border: isDark ? '1.5px solid #334155' : '1.5px solid #e2e8f0',
                borderRadius: '12px',
                padding: '9px 12px',
                fontSize: '13.5px',
                outline: 'none',
                resize: 'none',
                fontFamily: 'DM Sans, sans-serif',
                color: isDark ? '#f8fafc' : '#0f172a',
                background: isDark ? '#1e293b' : '#f8fafc',
                transition: 'border-color 0.15s, background 0.2s, color 0.2s',
                lineHeight: '1.4',
              }}
              onFocus={(e) => (e.target.style.borderColor = '#16a34a')}
              onBlur={(e) => (e.target.style.borderColor = isDark ? '#334155' : '#e2e8f0')}
            />
            <button
              onClick={() => sendMessage(input)}
              disabled={!input.trim() || loading}
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '12px',
                background: input.trim() && !loading ? '#16a34a' : isDark ? '#1e293b' : '#e2e8f0',
                border: 'none',
                cursor: input.trim() && !loading ? 'pointer' : 'default',
                color: input.trim() && !loading ? '#ffffff' : isDark ? '#475569' : '#94a3b8',
                fontSize: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.15s',
                flexShrink: 0,
              }}
            >
              ↑
            </button>
          </div>
        </div>
      )}

      {/* FAB trigger button */}
      <button
        onClick={() => {
          if (open) {
            handleClose();
          } else {
            const defaultW = Math.min(380, window.innerWidth - 32);
            const defaultH = Math.min(540, window.innerHeight - 100);
            const defaultX = Math.max(16, window.innerWidth - defaultW - 24);
            const defaultY = Math.max(16, window.innerHeight - defaultH - 88);
            setSize({ width: defaultW, height: defaultH });
            setPosition({ x: defaultX, y: defaultY });
            setOpen(true);
          }
        }}
        title="Chat with EcoBot"
        style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          width: '56px',
          height: '56px',
          borderRadius: '50%',
          background: open ? '#15803d' : '#16a34a',
          border: 'none',
          cursor: 'pointer',
          zIndex: 9999,
          boxShadow: '0 4px 20px rgba(22,163,74,0.4), 0 2px 8px rgba(0,0,0,0.12)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '22px',
          color: '#ffffff',
          transition: 'all 0.2s',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.08)')}
        onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
      >
        {open ? '✕' : '♻'}

        {/* Unread badge */}
        {!open && unread > 0 && (
          <div
            style={{
              position: 'absolute',
              top: '-2px',
              right: '-2px',
              width: '18px',
              height: '18px',
              borderRadius: '50%',
              background: '#ef4444',
              border: '2px solid white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '10px',
              color: 'white',
              fontWeight: 700,
            }}
          >
            {unread}
          </div>
        )}

        {/* Pulse ring */}
        {!open && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background: '#16a34a',
              opacity: 0.35,
              animation: 'wa-ping 2s cubic-bezier(0,0,0.2,1) infinite',
            }}
          />
        )}
      </button>
    </>
  );
}
