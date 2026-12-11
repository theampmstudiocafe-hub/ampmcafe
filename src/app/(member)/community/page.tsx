"use client";

import React, { useState, useEffect, useRef } from "react";
import { useToast } from "@/components/ui/Toast";
import Link from "next/link";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import {
  Sparkles,
  Send,
  Pin,
  Flag,
  Trash2,
  Megaphone,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  VolumeX,
} from "lucide-react";

interface Message {
  id: string;
  sender_display_name: string;
  content: string;
  is_announcement: boolean;
  is_pinned: boolean;
  created_at: string;
  isOwn?: boolean;
}

interface CurrentUser {
  id: string;
  displayName: string;
  role: string;
  isMuted: boolean;
  mutedUntil: string | null;
  canModerate: boolean;
  canAnnounce: boolean;
}

export default function CommunityPage() {
  const { confirm: confirmDialog } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [pinnedAnnouncements, setPinnedAnnouncements] = useState<Message[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Composer state
  const [inputText, setInputText] = useState("");
  const [isAnnouncement, setIsAnnouncement] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; isError: boolean } | null>(
    null
  );

  // Report Modal
  const [reportModalMessage, setReportModalMessage] = useState<Message | null>(null);
  const [reportReason, setReportReason] = useState("Spam or promotional advertising");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);

  // Moderation Modal (Mute/Ban)
  const [modModalMessage, setModModalMessage] = useState<Message | null>(null);
  const [modActionType, setModActionType] = useState<"mute" | "ban">("mute");
  const [muteMinutes, setMuteMinutes] = useState(60);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const loadMessages = async () => {
    try {
      const res = await fetch("/api/community/messages");
      const data = await res.json();
      if (data.success) {
        setMessages(data.messages || []);
        setPinnedAnnouncements(data.pinnedAnnouncements || []);
        if (data.currentUser) {
          setCurrentUser(data.currentUser);
        }
      }
    } catch (err) {
      console.error("Failed to fetch community messages", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMessages();
    const interval = setInterval(loadMessages, 5000); // 5s realtime poll
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!loading) {
      scrollToBottom();
    }
  }, [messages.length, loading]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || sending) return;

    setSending(true);
    setFeedbackMsg(null);

    try {
      const res = await fetch("/api/community/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: inputText.trim(),
          is_announcement: isAnnouncement,
          is_pinned: isPinned,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setFeedbackMsg({ text: data.error || "Failed to send message", isError: true });
      } else {
        setInputText("");
        setIsAnnouncement(false);
        setIsPinned(false);
        setMessages((prev) => [...prev, data.message]);
        if (data.message.is_pinned) {
          setPinnedAnnouncements((prev) => [...prev, data.message]);
        }
        setTimeout(scrollToBottom, 100);
      }
    } catch (err: any) {
      setFeedbackMsg({ text: "Network error sending message", isError: true });
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    const ok = await confirmDialog({
      title: "Delete Message?",
      message: "Remove this message from the community chat?",
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;

    try {
      const res = await fetch("/api/community/moderate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", messageId }),
      });

      if (res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
        setPinnedAnnouncements((prev) => prev.filter((m) => m.id !== messageId));
      }
    } catch (err) {
      console.error("Failed to delete message", err);
    }
  };

  const handleTogglePin = async (messageId: string) => {
    try {
      const res = await fetch("/api/community/moderate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_pin", messageId }),
      });
      const data = await res.json();
      if (res.ok) {
        loadMessages();
      }
    } catch (err) {
      console.error("Failed to toggle pin", err);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportModalMessage) return;

    setReportSubmitting(true);
    try {
      const res = await fetch("/api/community/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: reportModalMessage.id,
          reason: reportReason,
        }),
      });
      if (res.ok) {
        setReportSuccess(true);
      }
    } catch (err) {
      console.error("Failed to submit report", err);
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleModerationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modModalMessage) return;

    try {
      await fetch("/api/community/moderate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: modActionType,
          messageId: modModalMessage.id,
          durationMinutes: muteMinutes,
          reason: `Moderation ${modActionType} applied by staff`,
        }),
      });
      setModModalMessage(null);
      loadMessages();
    } catch (err) {
      console.error("Failed to apply moderation", err);
    }
  };

  return (
    <div className="min-h-dvh bg-background text-text pt-8 sm:pt-12 pb-16 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header Bar */}
        <div className="bg-surface rounded-brand-xl p-6 md:p-8 border border-border-subtle shadow-brand-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-brand-pill bg-accent-soft text-primary text-[11px] font-semibold uppercase tracking-wider border border-accent/30">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              Member Satsang &amp; Circle
            </div>
            <h1 className="text-2xl md:text-3xl font-heading font-bold text-text">
              THE AM:PM Community Circle
            </h1>
            <p className="text-xs text-muted">
              One shared sanctuary room for all members of THE AM:PM STUDIO. Connect with fellow
              practitioners and view live teacher updates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-brand-pill bg-success-soft text-success text-xs font-semibold border border-success/25">
              <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
              Live Room
            </div>
            <div className="text-[11px] text-muted flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-secondary" />
              Strict Display Name Privacy
            </div>
          </div>
        </div>

        {/* Pinned Announcements Carousel / Banner */}
        {pinnedAnnouncements.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
              <Megaphone className="w-3.5 h-3.5 text-accent" />
              Pinned Shala Announcements
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pinnedAnnouncements.map((ann) => (
                <div
                  key={ann.id}
                  className="bg-accent-soft/60 border border-accent/35 rounded-brand-lg p-4 shadow-brand-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-heading font-semibold text-text flex items-center gap-1.5">
                      <Pin className="w-3.5 h-3.5 text-primary fill-primary" />
                      {ann.sender_display_name}
                    </span>
                    <span className="text-[10px] text-muted">
                      {new Date(ann.created_at).toLocaleDateString("en-IN", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-text/90 leading-relaxed">
                    {ann.content}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Main Chat Feed Container */}
        <div className="bg-surface rounded-brand-xl border border-border-subtle shadow-brand-sm flex flex-col h-[580px] overflow-hidden">
          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {loading ? (
              <div className="h-full flex items-center justify-center">
                <div className="text-center">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
                  <p className="mt-2 text-xs text-muted">
                    Connecting to shala circle...
                  </p>
                </div>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center p-8">
                <div>
                  <p className="text-sm font-heading font-semibold text-text">The circle is quiet.</p>
                  <p className="text-xs text-muted mt-1">
                    Be the first to share an insight or greeting with the community.
                  </p>
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isAnnouncementMsg = msg.is_announcement;
                const formattedTime = new Date(msg.created_at).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                });

                return (
                  <div
                    key={msg.id}
                    className={`group flex flex-col ${
                      msg.isOwn ? "items-end" : "items-start"
                    }`}
                  >
                    {/* Header info */}
                    <div className="flex items-center gap-2 mb-1 px-1">
                      <span
                        className={`text-xs font-semibold ${
                          isAnnouncementMsg
                            ? "text-primary font-heading"
                            : "text-text"
                        }`}
                      >
                        {msg.sender_display_name}
                      </span>
                      {isAnnouncementMsg && (
                        <span className="px-1.5 py-0.5 rounded-brand-xs text-[9px] font-semibold uppercase tracking-wider bg-accent-soft text-primary border border-accent/40">
                          Teacher Announcement
                        </span>
                      )}
                      <span className="text-[10px] text-muted">
                        {formattedTime}
                      </span>
                    </div>

                    {/* Bubble */}
                    <div className="relative max-w-lg">
                      <div
                        className={`p-3.5 sm:p-4 rounded-brand-lg text-xs sm:text-sm leading-relaxed ${
                          isAnnouncementMsg
                            ? "bg-accent-soft text-text border border-accent/40 shadow-brand-xs"
                            : msg.isOwn
                            ? "bg-primary text-primary-foreground rounded-tr-none shadow-brand-xs"
                            : "bg-background text-text rounded-tl-none border border-border-subtle"
                        }`}
                      >
                        {msg.content}
                      </div>

                      {/* Hover action toolbar */}
                      <div
                        className={`absolute top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 bg-surface/95 backdrop-blur-sm border border-border-subtle rounded-brand-pill px-2 py-1 shadow-brand-sm ${
                          msg.isOwn ? "-left-24" : "-right-24"
                        }`}
                      >
                        {/* Report Button */}
                        <button
                          type="button"
                          onClick={() => {
                            setReportModalMessage(msg);
                            setReportSuccess(false);
                          }}
                          className="p-1 text-muted hover:text-error transition-colors"
                          title="Report message"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>

                        {/* Admin / Trainer Moderation Tools */}
                        {currentUser?.canModerate && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDeleteMessage(msg.id)}
                              className="p-1 text-muted hover:text-error transition-colors"
                              title="1-Click Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTogglePin(msg.id)}
                              className="p-1 text-muted hover:text-primary transition-colors"
                              title="Pin / Unpin"
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                            {!msg.isOwn && (
                              <button
                                type="button"
                                onClick={() => setModModalMessage(msg)}
                                className="p-1 text-muted hover:text-primary transition-colors"
                                title="Mute / Ban Member"
                              >
                                <VolumeX className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer Footer */}
          <div className="p-4 bg-background border-t border-border-subtle">
            {currentUser?.isMuted ? (
              <div className="p-3 bg-error-soft text-error rounded-brand-lg border border-error/30 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-error shrink-0" />
                <span>
                  Your messaging privileges are paused until{" "}
                  {new Date(currentUser.mutedUntil!).toLocaleTimeString()} for community
                  guidelines review.
                </span>
              </div>
            ) : !currentUser ? (
              <div className="p-4 bg-surface rounded-brand-lg border border-border-subtle text-center space-y-2">
                <p className="text-xs text-muted">
                  You must be signed into a verified member account to post in the community
                  chat.
                </p>
                <Link
                  href="/login?redirect=/community"
                  className="min-h-[44px] inline-flex items-center px-5 py-2 bg-primary hover:bg-primary-hover text-primary-foreground rounded-brand-pill text-xs uppercase tracking-wider font-semibold transition-colors"
                >
                  Sign In to Join Circle
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSendMessage} className="space-y-2">
                {feedbackMsg && (
                  <div
                    className={`text-xs p-2.5 rounded-brand-md flex items-center gap-1.5 ${
                      feedbackMsg.isError
                        ? "bg-error-soft text-error border border-error/30"
                        : "bg-success-soft text-success border border-success/30"
                    }`}
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    {feedbackMsg.text}
                  </div>
                )}

                {/* Trainer Announcement Controls */}
                {currentUser?.canAnnounce && (
                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted pb-1">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isAnnouncement}
                        onChange={(e) => setIsAnnouncement(e.target.checked)}
                        className="rounded-brand-xs border-border text-primary focus:ring-primary"
                      />
                      <span className="font-semibold text-primary">
                        Post as Official Announcement
                      </span>
                    </label>

                    {isAnnouncement && (
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isPinned}
                          onChange={(e) => setIsPinned(e.target.checked)}
                          className="rounded-brand-xs border-border text-primary focus:ring-primary"
                        />
                        <span>Pin to top banner</span>
                      </label>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Share a thought, ask a practice question, or greet the sangha..."
                    maxLength={1000}
                    className="flex-1 min-h-[44px] px-4 py-2.5 text-xs sm:text-sm bg-surface text-text border border-border rounded-brand-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary placeholder:text-muted/70"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={!inputText.trim() || sending}
                    className="px-4 rounded-brand-lg"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </div>

                <div className="flex items-center justify-between text-[10px] text-muted px-1">
                  <span>Press Enter to send</span>
                  <span>{inputText.length} / 1000</span>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Community Guidelines Card */}
        <div className="bg-surface-muted/60 rounded-brand-xl p-6 border border-border-subtle text-xs text-muted grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-1">
            <h4 className="font-heading font-bold text-text text-sm">
              1. Sacred Satsang
            </h4>
            <p>
              Treat every practitioner with compassion. We honor non-violence (Ahimsa) in
              words and tone.
            </p>
          </div>
          <div className="space-y-1">
            <h4 className="font-heading font-bold text-text text-sm">
              2. Strict Privacy
            </h4>
            <p>
              Do not share phone numbers or personal contacts in the main circle. Members
              appear by display name only.
            </p>
          </div>
          <div className="space-y-1">
            <h4 className="font-heading font-bold text-text text-sm">
              3. Zero Commercial Spam
            </h4>
            <p>
              This circle is strictly for yoga and café wellness. Any unverified promotions
              will be removed immediately.
            </p>
          </div>
        </div>
      </div>

      {/* REPORT MODAL */}
      <Modal
        open={Boolean(reportModalMessage)}
        onClose={() => setReportModalMessage(null)}
        title="Report Chat Message"
      >
        {reportModalMessage && (
          reportSuccess ? (
            <div className="text-center py-4 space-y-3">
              <CheckCircle2 className="w-10 h-10 text-success mx-auto" />
              <h3 className="text-xl font-heading font-bold text-text">Report Received</h3>
              <p className="text-xs text-muted max-w-xs mx-auto">
                Thank you for keeping our community safe. Our shala moderation team has
                been notified to review this message.
              </p>
              <Button
                type="button"
                variant="primary"
                onClick={() => setReportModalMessage(null)}
                className="mt-2 rounded-brand-pill text-xs uppercase tracking-wider"
              >
                Close
              </Button>
            </div>
          ) : (
            <form onSubmit={handleReportSubmit} className="space-y-4">
              <div className="space-y-1 pr-8">
                <span className="text-overline text-error">
                  Community Moderation
                </span>
                <h3 className="text-lg font-heading font-bold text-text">
                  Report Chat Message
                </h3>
                <div className="p-3 bg-background rounded-brand-md border border-border-subtle text-xs text-muted italic">
                  &ldquo;{reportModalMessage.content}&rdquo;
                </div>
              </div>

              <Select
                label="Reason for Reporting *"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
              >
                <option value="Spam or promotional advertising">
                  Spam or promotional advertising
                </option>
                <option value="Harassment or disrespectful behavior">
                  Harassment or disrespectful behavior
                </option>
                <option value="Inappropriate or offensive content">
                  Inappropriate or offensive content
                </option>
                <option value="Privacy violation (sharing phone/email)">
                  Privacy violation (sharing phone/email)
                </option>
                <option value="Other policy concern">Other policy concern</option>
              </Select>

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="danger"
                  fullWidth
                  loading={reportSubmitting}
                  className="rounded-brand-pill text-xs uppercase tracking-widest"
                >
                  Submit Report to Moderation
                </Button>
              </div>
            </form>
          )
        )}
      </Modal>

      {/* MODERATION ACTION MODAL (Mute/Ban) */}
      <Modal
        open={Boolean(modModalMessage)}
        onClose={() => setModModalMessage(null)}
        title="Moderate Member"
      >
        {modModalMessage && (
          <form onSubmit={handleModerationSubmit} className="space-y-4">
            <div className="space-y-1 pr-8">
              <span className="text-overline text-primary">
                Staff Moderation Tool
              </span>
              <h3 className="text-lg font-heading font-bold text-text">
                Moderate Member: {modModalMessage.sender_display_name}
              </h3>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
                Action
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModActionType("mute")}
                  className={`min-h-[44px] py-2 px-3 rounded-brand-md text-xs font-semibold border transition-colors ${
                    modActionType === "mute"
                      ? "bg-primary-soft text-primary border-primary"
                      : "bg-surface text-muted border-border-subtle"
                  }`}
                >
                  Temporary Mute
                </button>
                <button
                  type="button"
                  onClick={() => setModActionType("ban")}
                  className={`min-h-[44px] py-2 px-3 rounded-brand-md text-xs font-semibold border transition-colors ${
                    modActionType === "ban"
                      ? "bg-error-soft text-error border-error"
                      : "bg-surface text-muted border-border-subtle"
                  }`}
                >
                  Permanent Ban
                </button>
              </div>
            </div>

            {modActionType === "mute" && (
              <Select
                label="Mute Duration"
                value={muteMinutes}
                onChange={(e) => setMuteMinutes(Number(e.target.value))}
              >
                <option value={60}>1 Hour</option>
                <option value={1440}>24 Hours (1 Day)</option>
                <option value={10080}>7 Days (1 Week)</option>
              </Select>
            )}

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                fullWidth
                className="rounded-brand-pill text-xs uppercase tracking-widest"
              >
                Apply {modActionType === "mute" ? "Mute" : "Permanent Ban"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
