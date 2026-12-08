"use client";

import { useEffect } from "react";

interface UseStudioKeyboardOptions {
  enabled?: boolean;
  hasSelection: boolean;
  isSelectedLocked?: boolean;
  onNudge: (dx: number, dy: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDeselect: () => void;
}

/**
 * Figma/Canva-grade keyboard shortcut controller for Ticket Studio v2 & Certificate Studio v2.
 * Automatically ignores keystrokes while typing inside inputs, textareas, or contentEditable nodes.
 */
export function useStudioKeyboard({
  enabled = true,
  hasSelection,
  isSelectedLocked = false,
  onNudge,
  onUndo,
  onRedo,
  onDuplicate,
  onDelete,
  onDeselect,
}: UseStudioKeyboardOptions) {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const mod = e.metaKey || e.ctrlKey;

      // Undo / Redo
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          onRedo();
        } else {
          onUndo();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        onRedo();
        return;
      }

      if (!hasSelection) return;

      // Duplicate
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        onDuplicate();
        return;
      }

      // Deselect
      if (e.key === "Escape") {
        e.preventDefault();
        onDeselect();
        return;
      }

      if (isSelectedLocked) return;

      // Delete
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        onDelete();
        return;
      }

      // Arrow-key nudging (1px default, 10px with Shift)
      const step = e.shiftKey ? 10 : 1;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onNudge(-step, 0);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onNudge(step, 0);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        onNudge(0, -step);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        onNudge(0, step);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    enabled,
    hasSelection,
    isSelectedLocked,
    onNudge,
    onUndo,
    onRedo,
    onDuplicate,
    onDelete,
    onDeselect,
  ]);
}
