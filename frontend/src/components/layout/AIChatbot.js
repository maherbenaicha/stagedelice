import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, Bot } from 'lucide-react';
import api from '../../utils/api';

export default function AIChatbot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: 'assistant', content: 'Bonjour ! Je suis votre assistant RH. Comment puis-je vous aider ?' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    const history = messages.map(m => ({ role: m.role, content: m.content }));
    setMessages(prev => [...prev, { role: 'user', content: text }]);
    setInput('');
    setLoading(true);
    try {
      const res = await api.post('/ai/chat', { message: text, history });
      setMessages(prev => [...prev, { role: 'assistant', content: res.data.reply }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: "Désolé, une erreur s'est produite. Vérifiez que la clé GROQ_API_KEY est configurée." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Bouton flottant */}
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 1000,
          width: 56, height: 56, borderRadius: '50%',
          background: 'linear-gradient(135deg, #0b3fa6, #5f7faf)',
          border: 'none', cursor: 'pointer', boxShadow: '0 4px 16px rgba(11,63,166,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white'
        }}>
        {open ? <X size={24} /> : <MessageCircle size={24} />}
      </button>

      {/* Fenêtre chat */}
      {open && (
        <div style={{
          position: 'fixed', bottom: 92, right: 24, zIndex: 1000,
          width: 360, height: 500, background: 'white',
          borderRadius: 16, boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
          display: 'flex', flexDirection: 'column', overflow: 'hidden'
        }}>
          {/* Header */}
          <div style={{
            padding: '14px 18px', background: 'linear-gradient(135deg, #0b3fa6, #5f7faf)',
            color: 'white', display: 'flex', alignItems: 'center', gap: 10
          }}>
            <Bot size={20} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Assistant RH</div>
              <div style={{ fontSize: '0.75rem', opacity: 0.85 }}>Posez vos questions</div>
            </div>
          </div>

          {/* Messages */}
          <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {messages.map((m, i) => (
              <div key={i} style={{
                display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start'
              }}>
                <div style={{
                  maxWidth: '80%', padding: '8px 12px', borderRadius: 12,
                  background: m.role === 'user' ? '#0b3fa6' : '#f0f4ff',
                  color: m.role === 'user' ? 'white' : '#1a1a2e',
                  fontSize: '0.88rem', lineHeight: 1.5,
                  borderBottomRightRadius: m.role === 'user' ? 4 : 12,
                  borderBottomLeftRadius: m.role === 'assistant' ? 4 : 12,
                  whiteSpace: 'pre-wrap'
                }}>
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                <div style={{ padding: '8px 14px', background: '#f0f4ff', borderRadius: 12, borderBottomLeftRadius: 4, fontSize: '0.88rem', color: '#5f7faf' }}>
                  ✦ Réflexion en cours...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div style={{ padding: '10px 12px', borderTop: '1px solid #dce9fb', display: 'flex', gap: 8 }}>
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
              placeholder="Votre message..."
              disabled={loading}
              style={{
                flex: 1, padding: '8px 12px', border: '1px solid #dce9fb',
                borderRadius: 8, fontSize: '0.9rem', outline: 'none'
              }}
            />
            <button
              onClick={send}
              disabled={loading || !input.trim()}
              style={{
                padding: '8px 12px', background: '#0b3fa6', color: 'white',
                border: 'none', borderRadius: 8, cursor: 'pointer',
                opacity: loading || !input.trim() ? 0.5 : 1
              }}>
              <Send size={16} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}