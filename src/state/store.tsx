import { useSQLiteContext } from 'expo-sqlite';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { deleteEverything, restore, type Backup } from '../data/backup';
import * as repo from '../data/repo';
import { needsCare } from '../domain/care';
import type { Experiment } from '../domain/experiments';
import { emptyProfile } from '../domain/onboarding';
import type { Routine } from '../domain/routines';
import type { MemoryFact } from '../domain/ai-request';
import { leaveService } from '../services/companion-client';
import { deleteAllVoice, deleteVoice } from '../services/voice';
import type { Retreat } from '../domain/retreat';
import type { UsageTotal } from '../domain/usage';
import { sampleJourney } from '../domain/sample';
import type { Consent, CueEvent, DayCheck, Entry, PatternDecision, PracticeSession, Profile, ReminderSettings, ReviewView, Revisit, VoiceNote } from '../domain/types';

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
  routines: Routine[];
  usage: UsageTotal[];
  facts: MemoryFact[];
  retreat: Retreat | null;
  voices: VoiceNote[];
  sampleCount: number;
}

export interface StoreActions {
  reload(): Promise<void>;
  /** True while the care page is open. Never stored. */
  care: boolean;
  /** Check some words on this phone. Opens the care page and returns true when they sound like danger. */
  checkCare(...words: Array<string | null | undefined>): boolean;
  openCare(): void;
  closeCare(): void;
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
  saveVoice(v: VoiceNote): Promise<void>;
  removeVoice(v: VoiceNote): Promise<void>;
  saveRetreat(r: Retreat | null): Promise<void>;
  saveFact(f: MemoryFact): Promise<void>;
  removeFact(id: string): Promise<void>;
  saveUsage(rows: UsageTotal[]): Promise<void>;
  clearUsage(): Promise<void>;
  saveRoutine(r: Routine): Promise<void>;
  removeRoutine(id: string): Promise<void>;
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
  routines: [],
  usage: [],
  facts: [],
  retreat: null,
  voices: [],
  sampleCount: 0,
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const [state, setState] = useState<StoreState>(EMPTY);

  const reload = useCallback(async () => {
    const [profile, reminders, consent, entries, all, decisions, dayChecks, cues, experiments, reviews, revisits, routines, usage, facts, retreat, voices, sampleCount] = await Promise.all([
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
      repo.listRoutines(db),
      repo.listUsage(db),
      repo.listFacts(db),
      repo.loadRetreat(db),
      repo.listVoices(db),
      repo.loadSampleMode(db),
    ]);
    setState({ ready: true, profile, reminders, consent, entries, sessions: all.filter((s) => s.status !== 'active'), activeSession: all.find((s) => s.status === 'active') ?? null, decisions, dayChecks, cues, experiments, experiment: experiments.find((x) => x.status === 'running' || x.status === 'paused') ?? null, reviews, revisits, routines, usage, facts, retreat, voices, sampleCount });
  }, [db]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const [care, setCare] = useState(false);
  const checkCare = useCallback((...words: Array<string | null | undefined>) => {
    const yes = needsCare(...words);
    if (yes) setCare(true);
    return yes;
  }, []);
  const openCare = useCallback(() => setCare(true), []);
  const closeCare = useCallback(() => setCare(false), []);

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
      care,
      checkCare,
      openCare,
      closeCare,
      addEntry: (e) => run(async () => { await repo.insertEntry(db, e); checkCare(...wordsOf(e)); })(),
      updateEntry: (e) => run(async () => { await repo.updateEntry(db, e); checkCare(...wordsOf(e)); })(),
      saveDayCheck: (d) => run(async () => { await repo.saveDayCheck(db, d); checkCare(d.did, d.intended); })(),
      saveExperiment: (x) => run(() => repo.saveExperiment(db, x))(),
      removeEntry: (id) => run(async () => { await repo.deleteEntry(db, id); state.voices.filter((v) => v.entryId === id).forEach((v) => deleteVoice(v.file)); })(),
      saveSession: (s) => run(async () => { await repo.saveSession(db, s); if (s.status !== 'active') checkCare(s.note); })(),
      removeSession: (id) => run(() => repo.deleteSession(db, id))(),
      decide: (key, change) => {
        const now = state.decisions.find((d) => d.key === key) ?? { key, status: 'suggested', wording: '', exceptionIds: [], firstMoment: null, updatedAt: 0 };
        return run(() => repo.saveDecision(db, { ...now, ...change, updatedAt: Date.now() }))();
      },
      saveVoice: (v) => run(() => repo.saveVoice(db, v))(),
      removeVoice: (v) => run(async () => { await repo.deleteVoiceNote(db, v.id); deleteVoice(v.file); })(),
      saveRetreat: (r) => run(() => repo.saveRetreat(db, r))(),
      saveFact: (f) => run(async () => { await repo.saveFact(db, f); checkCare(f.text); })(),
      removeFact: (id) => run(() => repo.deleteFact(db, id))(),
      saveUsage: (rows) => run(() => repo.saveUsage(db, rows))(),
      clearUsage: () => run(() => repo.clearUsage(db))(),
      saveRoutine: (r) => run(() => repo.saveRoutine(db, r))(),
      removeRoutine: (id) => run(() => repo.deleteRoutine(db, id))(),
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
      wipe: () => run(async () => { await leaveService(db); await deleteEverything(db); deleteAllVoice(); })(),
      restore: (b) => run(async () => { await restore(db, b); deleteAllVoice(); })(),
    };
  }, [db, reload, state, care, checkCare, openCare, closeCare]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const wordsOf = (e: Entry) => [e.situation, e.feeling, e.thought, e.action, e.consequence, e.intention];

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}
