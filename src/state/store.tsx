import { useSQLiteContext } from 'expo-sqlite';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { deleteEverything, restore, type Backup } from '../data/backup';
import * as repo from '../data/repo';
import type { Experiment } from '../domain/experiments';
import { emptyProfile } from '../domain/onboarding';
import { sampleJourney } from '../domain/sample';
import type { Consent, CueEvent, DayCheck, Entry, PatternDecision, PracticeSession, Profile, ReminderSettings, ReviewView, Revisit } from '../domain/types';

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
  /** Finished practices, newest first. */
  sessions: PracticeSession[];
  /** A practice that was started and never finished. */
  activeSession: PracticeSession | null;
  decisions: PatternDecision[];
  dayChecks: DayCheck[];
  cues: CueEvent[];
  experiments: Experiment[];
  /** The experiment that is running or paused, if any. */
  experiment: Experiment | null;
  reviews: ReviewView[];
  revisits: Revisit[];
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
  saveExperiment(x: Experiment): Promise<void>;
  removeEntry(id: string): Promise<void>;
  saveSession(s: PracticeSession): Promise<void>;
  removeSession(id: string): Promise<void>;
  /** Change part of a decision about a pattern. The rest is kept. */
  decide(key: string, change: Partial<Omit<PatternDecision, 'key'>>): Promise<void>;
  saveReviewView(v: ReviewView): Promise<void>;
  saveRevisit(r: Revisit): Promise<void>;
  setSample(on: boolean): Promise<void>;
  wipe(): Promise<void>;
  /** Replace everything on this phone with a checked backup. */
  restore(b: Backup): Promise<void>;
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
  activeSession: null,
  decisions: [],
  dayChecks: [],
  cues: [],
  experiments: [],
  experiment: null,
  reviews: [],
  revisits: [],
  sampleCount: 0,
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const [state, setState] = useState<StoreState>(EMPTY);

  const reload = useCallback(async () => {
    const [profile, reminders, consent, entries, all, decisions, dayChecks, cues, experiments, reviews, revisits, sampleCount] = await Promise.all([
      repo.loadProfile(db),
      repo.loadReminders(db),
      repo.loadConsent(db),
      repo.listEntries(db),
      repo.listSessions(db),
      repo.listDecisions(db),
      repo.listDayChecks(db),
      repo.listCueEvents(db),
      repo.listExperiments(db),
      repo.listReviewViews(db),
      repo.listRevisits(db),
      repo.loadSampleMode(db),
    ]);
    setState({ ready: true, profile, reminders, consent, entries, sessions: all.filter((s) => s.status !== 'active'), activeSession: all.find((s) => s.status === 'active') ?? null, decisions, dayChecks, cues, experiments, experiment: experiments.find((x) => x.status === 'running' || x.status === 'paused') ?? null, reviews, revisits, sampleCount });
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
      saveExperiment: (x) => run(() => repo.saveExperiment(db, x))(),
      removeEntry: (id) => run(() => repo.deleteEntry(db, id))(),
      saveSession: (s) => run(() => repo.saveSession(db, s))(),
      removeSession: (id) => run(() => repo.deleteSession(db, id))(),
      decide: (key, change) => {
        const now = state.decisions.find((d) => d.key === key) ?? { key, status: 'suggested', wording: '', exceptionIds: [], firstMoment: null, updatedAt: 0 };
        return run(() => repo.saveDecision(db, { ...now, ...change, updatedAt: Date.now() }))();
      },
      saveRevisit: (r) => run(() => repo.saveRevisit(db, r))(),
      saveReviewView: (v) => run(() => repo.saveReviewView(db, v))(),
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
      wipe: () => run(() => deleteEverything(db))(),
      restore: (b) => run(() => restore(db, b))(),
    };
  }, [db, reload, state]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}
