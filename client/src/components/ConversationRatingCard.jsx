import { useState } from "react";
import { API_ORIGIN } from "../api/client";

// بطاقة "قيّم المحادثة" داخل حساب العميل بشات الويب: ٣ تقييمات من ١ إلى ٥
// (تجربة المحادثة، خدمة الموظف، سرعة الرد) + تعليق اختياري. إعادة الإرسال
// بتحدّث نفس التقييم (تقييم واحد لكل محادثة). بتاخد ألوان الشات عبر theme.
const FIELDS = [
  { key: "chatExperienceScore", label: "تجربة المحادثة" },
  { key: "staffServiceScore", label: "خدمة الموظف" },
  { key: "responseSpeedScore", label: "سرعة الرد" },
];

export default function ConversationRatingCard({ slug, chatId, theme }) {
  const [scores, setScores] = useState({});
  const [comment, setComment] = useState("");
  const [state, setState] = useState("idle"); // idle | sending | done | error
  const [error, setError] = useState("");

  if (!chatId) return null;
  const ready = FIELDS.every((f) => scores[f.key]);

  const submit = async () => {
    setState("sending");
    setError("");
    try {
      const res = await fetch(`${API_ORIGIN}/api/public/conversation-rating/${encodeURIComponent(slug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ waId: chatId, ...scores, comment: comment.trim() }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.message || "تعذّر إرسال التقييم");
      setState("done");
    } catch (err) {
      setError(err.message);
      setState("error");
    }
  };

  return (
    <div style={{ background: "#fff", borderRadius: 16, padding: 16, border: `1px solid ${theme.border}`, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ fontWeight: 700, fontSize: 14 }}>قيّم محادثتك</div>
      {state === "done" ? (
        <div style={{ color: theme.textSecondary, fontSize: 13.5 }}>شكراً لتقييمك! يمكنك تعديله بإرساله من جديد.</div>
      ) : null}
      {FIELDS.map((f) => (
        <div key={f.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: 13.5 }}>{f.label}</span>
          <span style={{ display: "flex", gap: 2 }} role="radiogroup" aria-label={f.label}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={scores[f.key] === n}
                aria-label={`${n} من 5`}
                onClick={() => setScores((s) => ({ ...s, [f.key]: n }))}
                style={{ background: "none", border: "none", cursor: "pointer", fontSize: 24, lineHeight: 1, padding: 2, color: (scores[f.key] || 0) >= n ? theme.headerBg : "#c9c9c9" }}
              >
                ★
              </button>
            ))}
          </span>
        </div>
      ))}
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={500}
        rows={2}
        placeholder="تعليق (اختياري)"
        style={{ border: `1px solid ${theme.border}`, borderRadius: 10, padding: 8, fontFamily: "inherit", fontSize: 13.5, resize: "none" }}
      />
      {state === "error" ? <div style={{ color: theme.danger, fontSize: 13 }}>{error}</div> : null}
      <button
        type="button"
        disabled={!ready || state === "sending"}
        onClick={submit}
        style={{ padding: "10px 14px", borderRadius: 12, border: "none", background: theme.headerBg, color: "#fff", fontFamily: "inherit", fontWeight: 600, cursor: ready ? "pointer" : "default", opacity: ready ? 1 : 0.5 }}
      >
        {state === "sending" ? "جاري الإرسال…" : "إرسال التقييم"}
      </button>
    </div>
  );
}
