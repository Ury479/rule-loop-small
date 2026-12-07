"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { reportActionError } from "@/components/action-feedback";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  saveBirthDate,
  removeBirthDate,
  saveModelTreeUrl,
} from "@/app/actions/lifespan";
import { calendarToday } from "@/lib/calendar";

export function EntropySettings({
  initialBirthDate,
  initialHasStoredBirthDate,
  initialModelTreeUrl,
}: {
  initialBirthDate: string | null;
  initialHasStoredBirthDate: boolean;
  initialModelTreeUrl: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [birthDate, setBirthDate] = useState(initialBirthDate ?? "");
  const [savedBirthDate, setSavedBirthDate] = useState(initialBirthDate);
  const [hasStoredBirthDate, setHasStoredBirthDate] = useState(
    initialHasStoredBirthDate,
  );
  const [modelTreeUrl, setModelTreeUrl] = useState(
    initialModelTreeUrl ?? "https://www.moxingshu.cn/article",
  );
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const buttonClass =
    "min-h-11 rounded-md bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50";

  function updateBirth(remove: boolean) {
    if (lock.current) return;
    lock.current = true;
    setMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const result = remove
          ? await removeBirthDate(savedBirthDate)
          : await saveBirthDate(birthDate, savedBirthDate);
        if (!result.ok) {
          setError(result.error);
          if (result.current) {
            setSavedBirthDate(result.current.birthDate);
            setHasStoredBirthDate(result.current.hasStoredBirthDate);
          }
          return;
        }
        setSavedBirthDate(remove ? null : birthDate);
        setHasStoredBirthDate(!remove);
        if (remove) {
          setBirthDate("");
          setConfirmRemove(false);
        }
        setMessage(
          remove ? "出生日期已移除，质量分记录保留。" : "出生日期已保存。",
        );
        router.refresh();
      } catch {
        reportActionError();
      } finally {
        lock.current = false;
      }
    });
  }

  function updateModelTree(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const result = await saveModelTreeUrl(modelTreeUrl);
        if (!result.ok) {
          setError(result.error ?? "链接保存失败");
          return;
        }
        setMessage("模型树链接已保存。");
        router.refresh();
      } catch {
        reportActionError();
      } finally {
        lock.current = false;
      }
    });
  }

  return (
    <section
      id="lifespan-preferences"
      aria-labelledby="entropy-settings-title"
      className="scroll-mt-6 rounded-lg border border-border bg-card p-5 shadow-card"
    >
      <h2 id="entropy-settings-title" className="font-serif text-lg">
        熵减系统
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        寿命倒计时与夜间供给渠道的基础配置。
      </p>
      <form
        className="mt-4 grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          updateBirth(false);
        }}
      >
        <label htmlFor="entropy-birth" className="text-sm font-medium">
          出生日期(寿命倒计时基准)
        </label>
        <input
          id="entropy-birth"
          type="date"
          required
          min="1900-01-01"
          max={calendarToday()}
          value={birthDate}
          disabled={isPending}
          onChange={(event) => setBirthDate(event.target.value)}
          className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
        />
        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={isPending || !birthDate}
            className={buttonClass}
          >
            保存出生日期
          </button>
          {hasStoredBirthDate && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => setConfirmRemove(true)}
              className="min-h-11 rounded-md border border-border px-4 py-2 text-sm"
            >
              移除出生日期
            </button>
          )}
        </div>
      </form>
      <form
        className="mt-6 grid gap-3 border-t border-border pt-5"
        onSubmit={updateModelTree}
      >
        <label htmlFor="entropy-model-tree" className="text-sm font-medium">
          模型树链接(夜间供给渠道)
        </label>
        <input
          id="entropy-model-tree"
          type="url"
          maxLength={500}
          placeholder="https://…"
          value={modelTreeUrl}
          disabled={isPending}
          onChange={(event) => setModelTreeUrl(event.target.value)}
          className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
        />
        <button
          type="submit"
          disabled={isPending}
          className={`${buttonClass} justify-self-start`}
        >
          保存模型树链接
        </button>
      </form>
      {message && (
        <p role="status" className="mt-3 text-sm text-success">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <Dialog
        open={confirmRemove}
        onOpenChange={(open) => {
          if (!isPending) setConfirmRemove(open);
        }}
      >
        <DialogContent>
          <DialogTitle>移除出生日期？</DialogTitle>
          <DialogDescription>
            停止显示寿命倒计时，已保存的质量分与打卡记录会保留。
          </DialogDescription>
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={isPending}
              onClick={() => setConfirmRemove(false)}
              className="min-h-11 rounded-md border border-border px-4 py-2"
            >
              取消
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => updateBirth(true)}
              className={buttonClass}
            >
              确认移除
            </button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
