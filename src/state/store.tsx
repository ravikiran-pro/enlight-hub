import { useSQLiteContext } from 'expo-sqlite';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as repo from '../data/repo';
import { emptyProfile } from '../domain/onboarding';
import { sampleJourney } from '../domain/sample';
import type { Consent, CueEvent, DayCheck, Entry, PatternDecision, PracticeSession, Profile, ReminderSettings, LinkStatus } from '../domain/types';

/**
 * App-wide data. Everything is read from SQLite and kept in memory for rendering.
 * Each write goes through the repository and then reloads, so screens always
 * show what is on disk.
 */
export interface StoreState {
  ready: boolean;
  profile: Profile;
  reminders: ReminderSettings;
  consent: Consent;
  entries: Entry[];
  sessions: PracticeSession[];
  decisions: PatternDecision[];
  dayChecks: DayCheck[];
  cues: CueEvent[];
  sampleCount: number;
}

export interface StoreActions {
  reload(): Promise<void>;
  saveProfile(p: Profile): Promise<void>;
  saveReminders(r: ReminderSettings): Promise<void>;
  saveConsent(c: Consent): Promise<void>;
  addEntry(e: Entry): Promise<void>;
  updateEntry(e: Entry): Promise<void>;
  saveDayCheck(d: DayCheck): Promise<void>;
  removeEntry(id: string): Promise<void>;
  addSession(s: PracticeSession): Promise<void>;
  decide(key: string, status: LinkStatus): Promise<void>;
  setSample(on: boolean): Promise<void>;
  wipe(): Promise<void>;
}

type Store = StoreState & StoreActions;

const Ctx = createContext<Store | null>(null);

const EMPTY: StoreState = {
  ready: false,
  profile: emptyProfile(),
  reminders: repo.DEFAULT_REMINDERS,
  consent: repo.DEFAULT_CONSENT,
  entries: [],
  sessions: [],
  decisions: [],
  dayChecks: [],
  cues: [],
  sampleCount: 0,
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const [state, setState] = useState<StoreState>(EMPTY);

  const reload = useCallback(async () => {
    const [profile, reminders, consent, entries, sessions, decisions, dayChecks, cues, sampleCount] = await Promise.all([
      repo.loadProfile(db),
      repo.loadReminders(db),
      repo.loadConsent(db),
      repo.listEntries(db),
      repo.listSessions(db),
      repo.listDecisions(db),
      repo.listDayChecks(db),
      repo.listCueEvents(db),
      repo.loadSampleMode(db),
    ]);
    setState({ ready: true, profile, reminders, consent, entries, sessions, decisions, dayChecks, cues, sampleCount });
  }, [db]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo<Store>(() => {
    const run = (fn: () => Promise<void>) => async () => {
      await fn();
      await reload();
    };
    return {
      ...state,
      reload,
      saveProfile: (p) => run(() => repo.saveProfile(db, p))(),
      saveReminders: (r) => run(() => repo.saveReminders(db, r))(),
      saveConsent: (c) => run(() => repo.saveConsent(db, c))(),
      addEntry: (e) => run(() => repo.insertEntry(db, e))(),
      updateEntry: (e) => run(() => repo.updateEntry(db, e))(),
      saveDayCheck: (d) => run(() => repo.saveDayCheck(db, d))(),
      removeEntry: (id) => run(() => repo.deleteEntry(db, id))(),
      addSession: (s) => run(() => repo.insertSession(db, s))(),
      decide: (key, status) => run(() => repo.setDecision(db, key, status))(),
      setSample: (on) =>
        run(async () => {
          if (on) {
            const start = state.reminders.window.startMinute;
            for (const e of sampleJourney(Date.now(), start)) {
              await repo.insertEntry(db, e);
            }
          } else {
            await repo.removeSampleEntries(db);
          }
        })(),
      wipe: () => run(() => repo.deleteEverything(db))(),
    };
  }, [db, reload, state]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}
