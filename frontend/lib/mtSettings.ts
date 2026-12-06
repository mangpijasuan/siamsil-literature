"use client";

import { useEffect, useSyncExternalStore } from "react";

import { getExperimentalTranslationStatus, type ExperimentalTranslationStatus } from "@/lib/api";
import { modelLabel, pickDefaultSystem } from "@/lib/mtModel";

/**
 * The experimental model the reader chose, shared by the model menu in the source card and the output card. The first
 * choice is "Everyday (experimental)" when it is mounted; an explicit pick is remembered on this device only.
 */
const KEY = "siamsil.mt.system";

type Snapshot = { status: ExperimentalTranslationStatus | null; system: string | null; loaded: boolean };

let snapshot: Snapshot = { status: null, system: null, loaded: false };
let started = false;
const listeners = new Set<() => void>();

function publish(next: Snapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function remembered(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function load() {
  if (started) return;
  started = true;
  getExperimentalTranslationStatus()
    .then((status) => {
      const names = status.systems?.map((item) => item.name) ?? [];
      publish({ status, system: pickDefaultSystem(names, remembered(), status.system), loaded: true });
    })
    .catch(() => publish({ status: null, system: null, loaded: true }));
}

function setSystem(name: string) {
  try {
    window.localStorage.setItem(KEY, name);
  } catch {
    /* storage blocked: the choice lasts for this visit */
  }
  publish({ ...snapshot, system: name });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const server: Snapshot = { status: null, system: null, loaded: false };

export function useMtSettings() {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => server);
  useEffect(load, []);
  const systems = state.status?.systems?.length ? state.status.systems
    : state.status?.system ? [{ name: state.status.system, version: state.status.system_version ?? "" }] : [];
  return { status: state.status, system: state.system, systems, setSystem, loaded: state.loaded };
}

export { modelLabel };
