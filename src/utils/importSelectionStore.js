// The shared chosen set for "Choose photos to import" (feature 080, T023): one in-memory
// selection read by the chooser's screens and the Import screen, kept while the person moves
// between them (FR-006). Cleared by clear(): on import finish or stop, on sign-out (AuthContext)
// and when the person leaves Import with nothing started. Memory only; never reads the library.
import { useSyncExternalStore } from 'react';
import { createSelection } from './importSelection';

let selection = createSelection();
const listeners = new Set();
const cancels = new Map(); // group id -> function that stops that group's id collection

function emit() {
  for (const l of [...listeners]) l();
}

function runCancel(groupId) {
  const cancel = cancels.get(groupId);
  cancels.delete(groupId);
  if (cancel) cancel();
}

export function getSelection() {
  return selection;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Applies a pure model operation: update((s) => tick(s, id)). A group the operation removed has
// its running collection cancelled. Nothing is emitted when the operation changed nothing.
export function update(fn) {
  const next = fn(selection);
  if (next === selection) return;
  const previous = selection;
  selection = next;
  for (const id of previous.groups.keys()) {
    if (!next.groups.has(id)) runCancel(id);
  }
  emit();
}

// Registers how to stop a group's collection, so unselecting or clear() can cancel it.
export function setGroupCancel(groupId, cancel) {
  cancels.set(groupId, cancel);
}

export function clear() {
  for (const id of [...cancels.keys()]) runCancel(id);
  selection = createSelection();
  emit();
}

export function useImportSelection() {
  return useSyncExternalStore(subscribe, getSelection, getSelection);
}
