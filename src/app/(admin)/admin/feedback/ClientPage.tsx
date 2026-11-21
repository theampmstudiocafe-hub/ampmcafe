"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  MessageSquareHeart,
  Star,
  Search,
  CheckCircle2,
  Clock,
  Plus,
  X,
  Eye,
  RotateCcw,
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";

interface FeedbackItem {
  id: string;
  user_name: string;
  user_email: string;
  target_type: "booking" | "trainer" | "cafe_order" | "overall";
  target_title: string;
  rating: number;
  sentiment: "positive" | "neutral" | "negative";
  tags: string[];
  comments: string;
  source: string;
  status: "pending" | "reviewed" | "resolved";
  created_at: string;
  resolution_notes?: string;
  resolved_by?: string;
  resolved_at?: string;
}

export default function AdminFeedbackPage() {
  const { toast } = useToast();
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [targetFilter, setTargetFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Resolve Modal State
  const [selectedFeedback, setSelectedFeedback] = useState<FeedbackItem | null>(null);
  const [resolutionText, setResolutionText] = useState("");
  const [resolving, setResolving] = useState(false);

  // Log New Feedback Modal State
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logForm, setLogForm] = useState({
    target_type: "overall" as "booking" | "trainer" | "cafe_order" | "overall",
    rating: 5,
    comments: "",
    tagsText: "",
    source: "web",
    submitting: false,
  });

  const fetchFeedback = useCallback(() => {
    setLoading(true);
    fetch(
      `/api/admin/feedback?target_type=${encodeURIComponent(targetFilter)}&status=${encodeURIComponent(statusFilter)}`
    )
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setFeedback(res.feedback || []);
          setMetrics(res.metrics || null);
        } else {
          toast(res.error || "Failed to load feedback.", "error");
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [targetFilter, statusFilter, toast]);

  useEffect(() => {
    fetchFeedback();
  }, [fetchFeedback]);

  const handleQuickStatus = async (
    item: FeedbackItem,
    nextStatus: "pending" | "reviewed" | "resolved"
  ) => {
    try {
      const res = await fetch("/api/admin/feedback", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast(data.error || "Could not update status.", "error");
        return;
      }
      toast(data.message || "Status updated.", "success");
      fetchFeedback();
    } catch {
      toast("Failed to update feedback status.", "error");
    }
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFeedback) return;
    setResolving(true);

    try {
      const res = await fetch("/api/admin/feedback", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedFeedback.id,
          status: "resolved",
          resolution_notes: resolutionText.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        toast(data.error || "Could not resolve feedback.", "error");
        return;
      }

      toast("Resolution notes persisted to Postgres.", "success");
      setSelectedFeedback(null);
      setResolutionText("");
      fetchFeedback();
    } catch {
      toast("Failed to resolve feedback.", "error");
    } finally {
      setResolving(false);
    }
  };

  const handleLogFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setLogForm((prev) => ({ ...prev, submitting: true }));
    try {
      const tags = logForm.tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await fetch("/api/admin/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_type: logForm.target_type,
          rating: logForm.rating,
          comments: logForm.comments.trim(),
          tags,
          source: logForm.source,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast(data.error || "Could not save feedback.", "error");
        return;
      }
      toast(data.message || "Feedback saved to database.", "success");
      setLogModalOpen(false);
      setLogForm({
        target_type: "overall",
        rating: 5,
        comments: "",
        tagsText: "",
        source: "web",
        submitting: false,
      });
      fetchFeedback();
    } catch {
      toast("Failed to save feedback.", "error");
    } finally {
      setLogForm((prev) => ({ ...prev, submitting: false }));
    }
  };

  const filteredFeedback = feedback.filter((f) => {
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      f.user_name.toLowerCase().includes(q) ||
      f.comments.toLowerCase().includes(q) ||
      f.target_title.toLowerCase().includes(q) ||
      f.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-stone-200">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 text-rose-900 text-[11px] font-semibold uppercase tracking-wider border border-rose-200 mb-2">
            <MessageSquareHeart className="w-3.5 h-3.5 text-rose-600" />
            Member Sentiment &amp; Voice
          </div>
          <h1 className="text-3xl font-serif text-stone-900">
            Customer Feedback &amp; CSAT
          </h1>
          <p className="text-xs text-stone-500 font-light mt-1">
            Live member ratings, comments, and studio management resolution tracking.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLogModalOpen(true)}
          className="min-h-[44px] px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 shadow-sm transition self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> Log Feedback
        </button>
      </div>

      {/* Metrics Cards */}
      {metrics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm text-xs space-y-1">
            <span className="text-[10px] text-stone-400 uppercase font-mono block">Average Rating</span>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-serif font-medium text-stone-900">
                {metrics.average_rating}
              </span>
              <div className="flex text-amber-500">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    className={`w-3.5 h-3.5 ${
                      i < Math.round(metrics.average_rating)
                        ? "fill-amber-400 text-amber-400"
                        : "text-stone-300"
                    }`}
                  />
                ))}
              </div>
            </div>
            <span className="text-[10px] text-stone-400">Out of 5.0 scale</span>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm text-xs space-y-1">
            <span className="text-[10px] text-stone-400 uppercase font-mono block">CSAT Satisfaction</span>
            <div className="text-2xl font-serif font-medium text-emerald-700">
              {metrics.csat_score_pct}%
            </div>
            <span className="text-[10px] text-emerald-800">4 &amp; 5-star positive ratings</span>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm text-xs space-y-1">
            <span className="text-[10px] text-stone-400 uppercase font-mono block">Total Responses</span>
            <div className="text-2xl font-serif font-medium text-stone-900">
              {metrics.total_feedback_count}
            </div>
            <span className="text-[10px] text-stone-400">Stored in Postgres</span>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm text-xs space-y-1">
            <span className="text-[10px] text-stone-400 uppercase font-mono block">Pending Action</span>
            <div
              className={`text-2xl font-serif font-medium ${
                metrics.pending_review_count > 0 ? "text-amber-700" : "text-emerald-700"
              }`}
            >
              {metrics.pending_review_count}
            </div>
            <span className="text-[10px] text-stone-400">Requiring staff review</span>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search comments, member, or tags..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-[44px] w-full pl-10 pr-4 py-2 bg-stone-50 border border-stone-200 rounded-xl text-sm md:text-xs text-stone-800 placeholder-stone-400 focus:outline-none focus:ring-1 focus:ring-stone-400"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {[
              { id: "all", label: "All Status" },
              { id: "pending", label: "Pending" },
              { id: "reviewed", label: "Reviewed" },
              { id: "resolved", label: "Resolved" },
            ].map((st) => (
              <button
                type="button"
                key={st.id}
                onClick={() => setStatusFilter(st.id)}
                className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  statusFilter === st.id
                    ? "bg-amber-500 text-stone-950 font-semibold"
                    : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: "all", label: "All Categories" },
            { id: "booking", label: "Classes" },
            { id: "trainer", label: "Teachers" },
            { id: "cafe_order", label: "Nourish Café" },
            { id: "overall", label: "Overall Studio" },
          ].map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => setTargetFilter(tab.id)}
              className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                targetFilter === tab.id
                  ? "bg-stone-900 text-stone-100"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Feedback Feed / Grid */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center text-xs text-stone-500">
          Loading member feedback...
        </div>
      ) : filteredFeedback.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center space-y-2">
          <p className="font-serif text-base text-stone-800">No feedback matches your filter</p>
          <p className="text-xs text-stone-500">
            Feedback submitted by members or logged by management will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredFeedback.map((item) => (
            <div
              key={item.id}
              className="p-5 rounded-2xl bg-white border border-stone-200/80 shadow-sm space-y-3.5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-stone-900 text-sm">{item.user_name}</span>
                      <span className="text-[10px] text-stone-400 font-mono">
                        via {item.source.replace("_", " ")}
                      </span>
                    </div>
                    <div className="text-xs text-stone-500 font-medium mt-0.5">
                      {item.target_title}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="flex text-amber-500">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3 h-3 ${
                            i < item.rating
                              ? "fill-amber-400 text-amber-400"
                              : "text-stone-200"
                          }`}
                        />
                      ))}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wide border ${
                        item.sentiment === "positive"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : item.sentiment === "negative"
                          ? "bg-rose-50 text-rose-800 border-rose-200"
                          : "bg-stone-100 text-stone-600 border-stone-200"
                      }`}
                    >
                      {item.sentiment}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-stone-700 leading-relaxed bg-stone-50 p-3 rounded-xl border border-stone-100">
                  &ldquo;{item.comments}&rdquo;
                </p>

                {item.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-600 text-[10px] font-medium border border-stone-200"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Resolution Section */}
              <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  {item.status === "resolved" ? (
                    <div className="space-y-0.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Resolved
                        {item.resolved_by ? ` by ${item.resolved_by}` : ""}
                      </span>
                      {item.resolution_notes && (
                        <div className="text-[10px] text-stone-500 italic max-w-xs truncate">
                          &ldquo;{item.resolution_notes}&rdquo;
                        </div>
                      )}
                    </div>
                  ) : item.status === "reviewed" ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700">
                      <Eye className="w-3.5 h-3.5" /> Reviewed
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                      <Clock className="w-3.5 h-3.5" /> Pending Review
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {item.status === "pending" && (
                    <button
                      type="button"
                      onClick={() => handleQuickStatus(item, "reviewed")}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg border border-stone-200 text-stone-700 text-[11px] font-medium hover:bg-stone-50 transition-colors"
                    >
                      Mark Reviewed
                    </button>
                  )}
                  {item.status !== "resolved" ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFeedback(item);
                        setResolutionText(item.resolution_notes || "");
                      }}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-stone-900 text-stone-50 text-[11px] font-medium hover:bg-stone-800 transition-colors shadow-sm"
                    >
                      Resolve
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleQuickStatus(item, "pending")}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg border border-stone-200 text-stone-500 text-[11px] font-medium hover:bg-stone-50 inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> Reopen
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* RESOLUTION MODAL */}
      {selectedFeedback && (
        <div className="fixed inset-0 bg-stone-900/45 backdrop-blur-[2px] z-modal flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-white rounded-studio-xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6 shadow-studio-lg space-y-4 studio-pop-in">
            <div className="flex items-start justify-between pb-3 border-b border-stone-200">
              <div>
                <h3 className="text-lg font-serif font-medium text-stone-900">
                  Resolve Customer Feedback
                </h3>
                <p className="text-xs text-stone-500">
                  Record corrective operational actions or member outreach
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFeedback(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleResolve} className="space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-stone-50 border border-stone-100 space-y-1">
                <div className="font-medium text-stone-900">{selectedFeedback.user_name}</div>
                <div className="text-stone-500">{selectedFeedback.target_title}</div>
                <p className="text-stone-700 italic pt-1">
                  &ldquo;{selectedFeedback.comments}&rdquo;
                </p>
              </div>

              <div>
                <label className="block text-stone-600 mb-1 font-medium">
                  Internal Resolution &amp; Corrective Action Notes *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  placeholder="e.g., Adjusted shala airflow and reached out to member..."
                  value={resolutionText}
                  onChange={(e) => setResolutionText(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-sm md:text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setSelectedFeedback(null)}
                  disabled={resolving}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs text-stone-600 hover:bg-stone-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resolving}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 transition-colors shadow-sm disabled:opacity-50"
                >
                  {resolving ? "Saving..." : "Mark as Resolved"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LOG FEEDBACK MODAL */}
      {logModalOpen && (
        <div className="fixed inset-0 bg-stone-900/45 backdrop-blur-[2px] z-modal flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-white rounded-studio-xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6 shadow-studio-lg space-y-4 studio-pop-in">
            <div className="flex items-start justify-between pb-3 border-b border-stone-200">
              <div>
                <h3 className="text-lg font-serif font-medium text-stone-900">
                  Log Studio Feedback
                </h3>
                <p className="text-xs text-stone-500">
                  Record in-person rating &amp; comments directly to Postgres
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLogModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleLogFeedback} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-600 mb-1 font-medium">Category</label>
                  <select
                    value={logForm.target_type}
                    onChange={(e) =>
                      setLogForm((prev) => ({
                        ...prev,
                        target_type: e.target.value as any,
                      }))
                    }
                    className="min-h-[44px] w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-sm md:text-xs"
                  >
                    <option value="booking">Yoga Class</option>
                    <option value="trainer">Teacher</option>
                    <option value="cafe_order">Nourish Café</option>
                    <option value="overall">Overall Studio</option>
                  </select>
                </div>

                <div>
                  <label className="block text-stone-600 mb-1 font-medium">Rating (1–5)</label>
                  <select
                    value={logForm.rating}
                    onChange={(e) =>
                      setLogForm((prev) => ({ ...prev, rating: Number(e.target.value) }))
                    }
                    className="min-h-[44px] w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-sm md:text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} Star{n > 1 ? "s" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-stone-600 mb-1 font-medium">Comments *</label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  placeholder="Member comment or review..."
                  value={logForm.comments}
                  onChange={(e) =>
                    setLogForm((prev) => ({ ...prev, comments: e.target.value }))
                  }
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-sm md:text-xs"
                />
              </div>

              <div>
                <label className="block text-stone-600 mb-1 font-medium">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  placeholder="e.g., Vinyasa, Ambiance, Airflow"
                  value={logForm.tagsText}
                  onChange={(e) =>
                    setLogForm((prev) => ({ ...prev, tagsText: e.target.value }))
                  }
                  className="min-h-[44px] w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-lg text-sm md:text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setLogModalOpen(false)}
                  disabled={logForm.submitting}
                  className="min-h-[44px] px-4 py-2 rounded-xl text-xs text-stone-600 hover:bg-stone-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={logForm.submitting}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 disabled:opacity-50"
                >
                  {logForm.submitting ? "Saving..." : "Save Feedback"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
