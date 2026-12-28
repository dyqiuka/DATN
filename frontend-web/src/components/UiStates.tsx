"use client";

import { AlertCircle, CheckCircle2, Inbox, RefreshCw } from "lucide-react";

export function LoadingSkeleton({ rows = 4, className = "" }: { rows?: number; className?: string }) {
  return (
    <div className={`bg-white border border-slate-200 rounded-xl p-5 space-y-3 animate-pulse ${className}`}>
      <div className="h-4 w-40 bg-slate-200 rounded" />
      <div className="space-y-2.5 pt-1">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-9 w-full bg-slate-100 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2.5">
      <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
        <Inbox className="w-5 h-5" />
      </div>
      <div className="font-display text-sm font-semibold text-slate-900">{title}</div>
      <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer"
          >
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}

export function ErrorRetry({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-800">
      <div className="flex items-center gap-2">
        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 font-semibold transition cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Thử lại
        </button>
      )}
    </div>
  );
}

export function ToastBanner({
  type,
  message,
  onClose,
}: {
  type: "success" | "error";
  message: string;
  onClose?: () => void;
}) {
  const isOk = type === "success";
  return (
    <div
      className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 ${
        isOk
          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
          : "bg-rose-50 border-rose-200 text-rose-800"
      }`}
    >
      <div className="flex items-center gap-2">
        {isOk ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
        ) : (
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
        )}
        <span>{message}</span>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="text-[11px] font-semibold opacity-75 hover:opacity-100 cursor-pointer shrink-0"
        >
          Đóng
        </button>
      )}
    </div>
  );
}
