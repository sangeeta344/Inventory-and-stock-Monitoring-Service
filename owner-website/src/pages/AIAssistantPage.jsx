import { useEffect, useState } from 'react';
import { Bot, Send, Trash2, Sparkles, Loader2, ShieldCheck, Lightbulb } from 'lucide-react';
import { ownerApi } from '../api/ownerApi';
import DateRangeFilter from '../components/common/DateRangeFilter';
import StatusBadge from '../components/common/StatusBadge';

const SUGGESTED_QUESTIONS = [
  "Analyse today's sales.",
  'Show top profitable products.',
  'Which products should I reorder?',
  'Analyse wastage.',
  'Give me business suggestions.'
];

export default function AIAssistantPage() {
  const [tab, setTab] = useState('chat');
  const [dateFilter, setDateFilter] = useState({
    preset: 'thisMonth',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10)
  });

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [insightsData, setInsightsData] = useState(null);

  useEffect(() => {
    ownerApi
      .getAiHistory()
      .then((res) => {
        if (res?.messages) setMessages(res.messages);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === 'insights') {
      ownerApi.getAiInsights(dateFilter).then(setInsightsData).catch(() => {});
    }
  }, [tab, dateFilter]);

  async function sendQuestion(questionText) {
    const q = (questionText || input).trim();
    if (!q || loading) return;

    const userMsg = { id: `u-${Date.now()}`, role: 'user', content: q };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const historyPayload = messages.slice(-8).map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content
      }));
      const reply = await ownerApi.aiChat({
        question: q,
        history: historyPayload,
        ...dateFilter
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: reply.answer,
          mode: reply.mode,
          model: reply.model,
          disclaimer: reply.disclaimer
        }
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: err?.response?.data?.message || 'Unable to analyze business data right now.'
        }
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function handleClearChat() {
    await ownerApi.clearAiHistory().catch(() => {});
    setMessages([]);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">AI Business Assistant</h2>
          <p className="text-sm text-slate-500">
            Data-driven supermarket analyst grounded exclusively in verified MySQL data
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} />
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
              tab === 'chat' ? 'bg-brand-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
            }`}
          >
            AI Analyst Chat
          </button>
          <button
            type="button"
            onClick={() => setTab('insights')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
              tab === 'insights' ? 'bg-brand-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
            }`}
          >
            Business Recommendations
          </button>
        </div>
      </div>

      <div className="rounded-xl bg-slate-100 border border-slate-200 px-4 py-2.5 text-xs text-slate-600 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-brand-600 shrink-0" />
        <span>
          Read-only AI security active: the assistant never executes raw SQL or modifies store records. Recommendations are advisory.
        </span>
      </div>

      {tab === 'chat' ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col h-[580px]">
          {/* Suggested Questions + Clear */}
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.map((sq) => (
                <button
                  key={sq}
                  type="button"
                  onClick={() => sendQuestion(sq)}
                  disabled={loading}
                  className="px-2.5 py-1 rounded-full bg-brand-50 hover:bg-brand-100 text-brand-800 text-[11px] font-medium border border-brand-100"
                >
                  {sq}
                </button>
              ))}
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Chat</span>
              </button>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 max-w-md mx-auto">
                <Bot className="w-10 h-10 text-brand-600 mb-2" />
                <p className="text-sm font-medium text-slate-800">Ask about your supermarket performance</p>
                <p className="text-xs mt-1">
                  Try asking about today&apos;s sales, net profit, reorder priorities, expiring stock, or wastage losses.
                </p>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div key={m.id || idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-brand-600 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    <pre className="whitespace-pre-wrap font-sans">{m.content}</pre>
                    {m.role === 'assistant' && m.mode && (
                      <div className="mt-2 pt-1.5 border-t border-slate-200 text-[10px] text-slate-500 flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3 text-brand-600" />
                        <span>{m.mode === 'GEMINI_LIVE' ? `Gemini (${m.model})` : 'Deterministic Data Fallback'}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs text-slate-600 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-brand-600" />
                  <span>Analyzing MySQL business metrics...</span>
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="p-3 border-t border-slate-200 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question about sales, profit, inventory, expiry, or wastage..."
              className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-medium disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(insightsData?.insights || []).length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-xs text-slate-500 md:col-span-2">
                No urgent recommendations generated for this period.
              </div>
            ) : (
              insightsData.insights.map((ins) => (
                <div key={ins.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                      <Lightbulb className="w-4 h-4 text-brand-600" />
                      {ins.category.replace(/_/g, ' ')}
                    </span>
                    <StatusBadge status={ins.priority} />
                  </div>
                  <p className="font-medium text-slate-800">{ins.finding}</p>
                  <p className="text-slate-600"><strong>Reason:</strong> {ins.reason}</p>
                  <p className="text-brand-700 font-medium">Recommended Action: {ins.recommendedAction}</p>
                  <p className="text-[11px] text-slate-400">Advisory recommendation derived from current MySQL records.</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
