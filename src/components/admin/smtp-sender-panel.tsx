"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Loader2,
  MailCheck,
  Server,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  EmailProviderStatus,
  SmtpSenderOverride,
} from "@/lib/documents/attachment-helpers";

export interface SmtpSenderPanelProps {
  providerStatus: EmailProviderStatus | null;
  smtpOverride: SmtpSenderOverride | null;
  onSmtpOverrideChange: (val: SmtpSenderOverride | null) => void;
  onProviderStatusChange?: (status: EmailProviderStatus) => void;
  placeholderCount?: number;
  compact?: boolean;
}

export function SmtpSenderPanel({
  providerStatus,
  smtpOverride,
  onSmtpOverrideChange,
  onProviderStatusChange,
  placeholderCount = 0,
  compact = false,
}: SmtpSenderPanelProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [host, setHost] = useState(smtpOverride?.host || "smtp.gmail.com");
  const [port, setPort] = useState(String(smtpOverride?.port || 465));
  const [user, setUser] = useState(smtpOverride?.user || "");
  const [pass, setPass] = useState(smtpOverride?.pass || "");
  const [fromName, setFromName] = useState(
    smtpOverride?.fromName || "Akash Technolabs"
  );
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");

  const hasActiveOverride = Boolean(
    smtpOverride?.user?.trim() && smtpOverride?.pass?.trim()
  );

  const validateInputs = () => {
    setFormError("");
    setSavedNotice("");
    const cleanUser = user.trim();
    const cleanPass = pass.trim();
    if (!cleanUser || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanUser)) {
      setFormError("Enter a valid sender email address (e.g. yourname@gmail.com).");
      return null;
    }
    if (!cleanPass || cleanPass.replace(/\s+/g, "").length < 6) {
      setFormError("Enter your 16-character Google App Password or SMTP password.");
      return null;
    }
    return {
      host: host.trim() || "smtp.gmail.com",
      port: Number(port) || 465,
      user: cleanUser,
      pass: cleanPass,
      fromName: fromName.trim() || "Akash Technolabs",
    };
  };

  const handleApplyOverride = () => {
    const validated = validateInputs();
    if (!validated) return;
    onSmtpOverrideChange(validated);
    setIsExpanded(false);
  };

  const handleVerifyAndSavePermanent = async () => {
    const validated = validateInputs();
    if (!validated) return;

    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/documents/smtp-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Failed to save SMTP settings (HTTP ${res.status}).`);
      }
      if (data.providerStatus && onProviderStatusChange) {
        onProviderStatusChange(data.providerStatus);
      }
      onSmtpOverrideChange(null);
      setPass("");
      setSavedNotice("Verified & saved! All admins can now send emails directly without re-entering credentials.");
      setIsExpanded(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to verify SMTP login.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearSaved = async () => {
    try {
      const res = await fetch("/api/admin/documents/smtp-settings", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.providerStatus && onProviderStatusChange) {
        onProviderStatusChange(data.providerStatus);
      }
      setSavedNotice("");
    } catch {
      // Non-blocking
    }
  };

  return (
    <div className="space-y-2 text-left">
      {hasActiveOverride ? (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 text-emerald-900 font-semibold">
            <MailCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Custom SMTP Sender Active:{" "}
              <strong className="font-bold">{smtpOverride?.user}</strong> (sends PDF &amp; attachments directly to any student email)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              className="text-emerald-800 hover:underline font-bold cursor-pointer"
            >
              {isExpanded ? "Hide" : "Edit"}
            </button>
            <button
              type="button"
              onClick={() => {
                onSmtpOverrideChange(null);
                setPass("");
              }}
              className="text-red-600 hover:underline font-bold cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      ) : providerStatus?.canSendToExternalRecipients ? (
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              {`Free Gmail / SMTP Active (${providerStatus.smtpUserMasked}) — External student emails ready.`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              className="text-[11px] font-bold text-slate-600 hover:text-[#0F4C81] hover:underline cursor-pointer"
            >
              {isExpanded ? "Hide Custom SMTP" : "Use Different Sender"}
            </button>
            {providerStatus.source === "SAVED" && (
              <button
                type="button"
                onClick={handleClearSaved}
                className="text-[11px] font-bold text-red-600 hover:underline cursor-pointer"
              >
                Disconnect
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`bg-amber-50 border border-amber-200 rounded-xl ${
            compact ? "p-2.5" : "p-3"
          } space-y-2 text-[11px] text-amber-950`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold text-amber-900">
                  Server Gmail / SMTP Not Connected Yet
                </p>
                <p className="text-amber-800 leading-snug">
                  To email official PDFs to any student address for free (up to 500/day), connect a Gmail account + 16-char Google App Password below (or set{" "}
                  <code className="bg-amber-100 px-1 rounded font-mono">SMTP_USER</code> &amp;{" "}
                  <code className="bg-amber-100 px-1 rounded font-mono">SMTP_PASS</code> in Vercel).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              className="inline-flex items-center gap-1 bg-amber-600 hover:bg-amber-700 text-white font-bold px-2.5 py-1 rounded-lg text-[11px] cursor-pointer shrink-0"
            >
              <KeyRound className="w-3 h-3" />
              <span>{isExpanded ? "Hide SMTP Setup" : "Connect Gmail SMTP"}</span>
              {isExpanded ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>
      )}

      {placeholderCount > 0 && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-xl px-3 py-1.5 text-[11px] text-amber-900 font-medium flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>
            <strong>{placeholderCount}</strong> candidate row(s) still contain placeholder{" "}
            <code className="bg-amber-100 px-1 rounded font-mono">@example.com</code> emails from the sample file. Replace those with real student emails before mailing.
          </span>
        </div>
      )}

      {isExpanded && (
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5 shadow-2xs text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-slate-800 text-[11px]">
              <Server className="w-3.5 h-3.5 text-[#0F4C81]" />
              <span>Session Gmail / SMTP Credentials (Never Stored in Database)</span>
            </div>
            <a
              href="https://myaccount.google.com/apppasswords"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-bold text-[#0F4C81] hover:underline"
            >
              Get Google App Password &rarr;
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                Sender Gmail / SMTP User *
              </label>
              <input
                type="email"
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="e.g. huntking002@gmail.com"
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#0F4C81]/30"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                Google App Password (16 chars) *
              </label>
              <input
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                placeholder="xxxx xxxx xxxx xxxx"
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#0F4C81]/30"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                Sender Display Name
              </label>
              <input
                type="text"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="Akash Technolabs"
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#0F4C81]/30"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                SMTP Host
              </label>
              <input
                type="text"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="smtp.gmail.com"
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#0F4C81]/30"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                Port
              </label>
              <input
                type="number"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="465"
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#0F4C81]/30"
              />
            </div>
          </div>

          {savedNotice && (
            <p className="text-[11px] font-semibold text-emerald-700">{savedNotice}</p>
          )}

          {formError && (
            <p className="text-[11px] font-semibold text-red-600">{formError}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-slate-500">
              Spaces in Gmail App Passwords are stripped automatically and encrypted at rest on your server.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isSaving}
                onClick={handleApplyOverride}
                className="text-xs font-bold rounded-lg cursor-pointer px-2.5 py-1.5"
              >
                Session Only
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isSaving}
                onClick={handleVerifyAndSavePermanent}
                className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-bold text-xs rounded-lg cursor-pointer px-3 py-1.5 flex items-center gap-1.5"
              >
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSaving ? "Verifying..." : "Verify & Save Permanently"}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
