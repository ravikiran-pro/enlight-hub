# Return — Teacher Lessons Review README

> **Status**: All **22 lessons** below are **drafts (`approvedBy: null`)**. They stay separate from Return's 14 original lessons and are stored in the backend **PostgreSQL + `pgvector`** knowledge base with `approved = false` until you verify each paraphrase beside its source and approve it.
>
> **Core rule from Return's handbook**: Keep each tradition distinct. Never blend teachers into one philosophy, never present a spiritual claim as a scientific finding, and never invent quotations.

---

## Summary by Tradition

| Tradition / Source | Count | Status | Linked Focus |
| --- | --- | --- | --- |
| **Ouspensky** (*In Search of the Miraculous*) | 6 | Draft (`approvedBy: null`) | Divided attention, self-remembering while acting |
| **Krishnamurti** (*Urgency of Change* extracts) | 6 | Draft (`approvedBy: null`) | Effort vs. contradiction, observation without control |
| **Ramana Maharshi** (*Who Am I?*) | 2 | Draft (`approvedBy: null`) | Self-enquiry, breath control as aid |
| **Satipatthana Sutta** (*MN 10*) | 2 | Draft (`approvedBy: null`) | Clear comprehension in daily activity, feeling tone |
| **S. N. Goenka** (*dhamma.org* intro) | 1 | Draft (`approvedBy: null`) | Observing bodily sensations without reacting |
| **Soto Zen** (*How to do Zazen*) | 1 | Draft (`approvedBy: null`) | Posture, neither chasing nor fighting thoughts |
| **Advaita Vedanta** (*IEP overview*) | 1 | Draft (`approvedBy: null`) | Non-duality (*not two*) |
| **Patanjali** (*Yoga Sutras*, Book 1) | 1 | Draft (`approvedBy: null`) | Steady practice and letting go |
| **Daoism** (*IEP overview*) | 1 | Draft (`approvedBy: null`) | *Wu-wei* / acting without forcing |
| **NCCIH** (*US health research summary*) | 1 | Draft (`approvedBy: null`) | What research says and does not say |
| **Total** | **22** | **0 approved / 22 pending review** | |

---

## How Review & Database Sync Works

1. Read each paraphrase beside its linked **Source** page.
2. Check that the **Contrary view** and **Limits** are fair and clear.
3. Confirm the **Rights** note (only Return's own paraphrase is used).
4. Once approved, we set `approved = true`, `approved_by = "<your name>"`, and `approved_at = <date>` in the PostgreSQL `lessons` table (and generate its `pgvector` embedding so the AI Guide can retrieve it accurately for `comparative` and topic-matched replies).

### Target PostgreSQL Schema (`lessons` table)

```sql
CREATE TABLE lessons (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  attribution TEXT NOT NULL,       -- 'Return' or named teacher/source
  source_url TEXT,
  source_note TEXT,
  rights TEXT,
  contrary_view TEXT,
  limits TEXT,
  topics TEXT[] NOT NULL DEFAULT '{}',
  practice_ids TEXT[] NOT NULL DEFAULT '{}',
  compared_on DATE,
  approved_by TEXT,                -- NULL keeps it hidden from users & AI Guide
  approved_at TIMESTAMPTZ,
  embedding vector(1536)           -- pgvector for semantic retrieval
);
```

---

## 1. Ouspensky (6 Drafts)

**Source**: [In Search of the Miraculous (excerpt)](https://www.gurdjieff.org/ouspensky-collin.htm) · pages 117–120
**Rights**: Page is © 2013 Gurdjieff Electronic Publishing. Only Return's own paraphrase is used.

### [ ] `ouspensky-two-directions` — Attention that goes two ways
- **Paraphrase**: Ouspensky describes ordinary attention as an arrow pointing only at the thing you look at. In remembering yourself the arrow has two heads. Part of the attention stays on the thing, and part rests on the one who is looking.
- **Contrary view**: Krishnamurti would ask who is doing the dividing, and whether that adds one more observer.
- **Limits**: This is one person's account of his own attempts. It is not a measure of anything.
- **Topics**: `attention`, `hands`, `read`, `two`, `divide`, `work` · **Practices**: `divided-attention`, `door-anchor`

### [ ] `ouspensky-not-noticed` — We do not notice that we forget
- **Paraphrase**: In this account, people rarely see that they are not aware of themselves, and most would say that they are. Seeing that you cannot hold it for long is treated as a beginning, not as a failure.
- **Contrary view**: You may find you are aware of yourself more often than this suggests. Trust what you see.
- **Limits**: It cannot tell you how aware you "should" be.
- **Topics**: `forget`, `aware`, `remember`, `drift`, `automatic` · **Practices**: `first-reading`, `door-anchor`

### [ ] `ouspensky-short` — It lasts a very short time
- **Paraphrase**: Ouspensky writes that at first he could remember himself only for moments. The attempts felt a little like his earlier efforts to stop thinking, with one difference: here the attention was shared, not used up in pushing thoughts away.
- **Contrary view**: If a short attempt feels strained, watching without trying may suit you better.
- **Limits**: A longer moment is not a better person.
- **Topics**: `short`, `moment`, `thought`, `stop`, `effort` · **Practices**: `effort-non-forcing`, `thought-observation`

### [ ] `ouspensky-not-thinking` — Not the same as thinking about yourself
- **Paraphrase**: Remembering yourself, as he uses the words, is not analysing yourself or dwelling on your feelings. It is a plain sense of being here while something else is also being noticed.
- **Contrary view**: Some people do need to think about what they feel. That is a different and useful activity.
- **Limits**: The words are hard to pin down, and he says so in his own way too.
- **Topics**: `myself`, `think`, `analyse`, `feeling`, `self` · **Practices**: `divided-attention`, `first-reading`

### [ ] `ouspensky-by-itself` — Moments when it happens by itself
- **Paraphrase**: He notes that such moments also come without trying: in an unfamiliar place while travelling, in strong emotion, in danger. They are rare, and they feel both new and familiar.
- **Contrary view**: Strong moments are not a goal. Quiet ones count as much.
- **Limits**: Do not look for danger or intensity in order to feel awake.
- **Topics**: `travel`, `new`, `strong`, `emotion`, `memory`, `moment` · **Practices**: `walking`, `door-anchor`

### [ ] `ouspensky-keep-both` — Without losing what you were doing
- **Paraphrase**: The difficulty he points to is keeping attention on yourself without letting go of the thing in front of you. If the task disappears, the attention has only changed direction.
- **Contrary view**: For demanding or risky work, give the task all of your attention.
- **Limits**: Never practise this while driving or using machines.
- **Topics**: `task`, `work`, `both`, `lose`, `focus` · **Practices**: `divided-attention`, `effort-non-forcing`

---

## 2. Krishnamurti (6 Drafts)

**Source**: [Urgency of Change — Krishnamurti on Effort](https://kfoundation.org/urgency-of-change-podcast-episode-138-krishnamurti-on-effort/) · Madras & New Delhi (1964), Saanen (1965, 1981)
**Rights**: Page is © Krishnamurti Foundation Trust Ltd. Only Return's own paraphrase is used.

### [ ] `krishnamurti-contradiction` — Effort begins with a contradiction
- **Paraphrase**: In these talks Krishnamurti links effort to a split: what I am on one side, and what I think I should be on the other. He suggests that without the split there would be no struggle.
- **Contrary view**: Ouspensky's account asks for a deliberate attempt. Many people find that a small, clear effort helps.
- **Limits**: He is raising a question to look at. He does not offer a method.
- **Topics**: `effort`, `struggle`, `should`, `ideal`, `strain`, `conflict` · **Practices**: `effort-non-forcing`, `silent-sitting`

### [ ] `krishnamurti-controller` — Who is controlling whom?
- **Paraphrase**: He observes that control needs two: the one who controls and the thing controlled. He suggests that the controller is itself made of past knowledge and thought, so it is not as separate as it seems.
- **Contrary view**: In daily life, a simple rule such as leaving the phone in another room can still be useful.
- **Limits**: This is an observation to test. It does not say that limits are wrong.
- **Topics**: `control`, `urge`, `force`, `thought`, `stop` · **Practices**: `urge-observation`, `silent-sitting`

### [ ] `krishnamurti-concentration` — Concentration and attention
- **Paraphrase**: He separates the two. Concentration has a centre that aims at something and shuts out the rest. Attention, as he uses the word, has no such centre and leaves nothing out.
- **Contrary view**: Concentrating on one thing is a skill many traditions value, and work often needs it.
- **Limits**: The difference may not be clear at once. You do not have to agree with it.
- **Topics**: `concentrate`, `focus`, `attention`, `listen`, `sound` · **Practices**: `sound-silence`, `silent-sitting`

### [ ] `krishnamurti-inattention` — Forcing yourself to be attentive
- **Paraphrase**: Trying to make yourself attentive, he says, already shows that you are not. He turns the interest towards noticing inattention itself.
- **Contrary view**: Bringing attention back again and again is a respected practice too. Compare the two for yourself.
- **Limits**: Noticing that you were elsewhere is enough. There is nothing to win.
- **Topics**: `attention`, `force`, `drift`, `distracted`, `return` · **Practices**: `effort-non-forcing`, `thought-observation`

### [ ] `krishnamurti-liking` — Looking without liking or disliking
- **Paraphrase**: He points out that liking or disliking what we see sets up resistance at once. Looking or listening without that judgement is described as the end of the resistance.
- **Contrary view**: Your likes and dislikes also tell you what matters to you.
- **Limits**: This is not advice to accept harm or to stay where you are treated badly.
- **Topics**: `judge`, `dislike`, `resist`, `listen`, `friend`, `angry` · **Practices**: `urge-to-interrupt`, `sound-silence`

### [ ] `krishnamurti-stillness` — Stillness cannot be made
- **Paraphrase**: He holds that a quiet mind does not come from determination, desire or a motive, and he is critical of systems and teachers that promise it through control.
- **Contrary view**: Many people have been helped by a teacher or a steady method.
- **Limits**: If a practice or a teacher helps you, this lesson is no reason to stop.
- **Topics**: `quiet`, `stillness`, `meditation`, `silence`, `goal`, `teacher` · **Practices**: `silent-sitting`, `stillness`

---

## 3. Ramana Maharshi (2 Drafts)

**Source**: [Who Am I? (tr. Arthur Osborne)](https://realization.org/p/ramana/nan-yar/osborne.nan-yar.html)
**Rights**: Page is © Realization.org. Only Return's own paraphrase is used.

### [ ] `ramana-to-whom` — To whom does this thought come? *(para. 6)*
- **Paraphrase**: In this short text the reader is asked not to follow a thought that appears, but to ask to whom it came. The answer is: to me. Then the question turns round and asks who that is. The text treats this turning as the practice, not the words of the question.
- **Contrary view**: Someone who practises mindfulness might simply know the thought as a thought, without asking about its owner.
- **Limits**: It belongs to a teaching about the nature of the self. It is not a technique for removing worries.
- **Topics**: `who`, `self`, `thought`, `question`, `identity` · **Practices**: `self-enquiry`, `contemplation`

### [ ] `ramana-breath-aid` — Quiet that lasts as long as the breath *(para. 8)*
- **Paraphrase**: The text allows that controlling the breath can quieten the mind, and adds that the quiet lasts only as long as the control does. So it is treated as a help on the way, while enquiry is meant to go to the root.
- **Contrary view**: Many schools treat attention to the breath as a complete practice, not as a preparation.
- **Limits**: It speaks of breath control. It does not say that noticing the breath is of no use.
- **Topics**: `breath`, `mind`, `quiet`, `stillness`, `calm` · **Practices**: `breathing`, `self-enquiry`

---

## 4. Satipatthana Sutta (2 Drafts)

**Source**: [Majjhima Nikaya 10 (tr. Nyanasatta Thera)](https://accesstoinsight.org/tipitaka/mn/mn.010.nysa.html)
**Rights**: Translation is © 1993 Buddhist Publication Society. Only Return's own paraphrase is used.

### [ ] `sutta-daily-activity` — Knowing what you are doing while you do it
- **Paraphrase**: This early Buddhist discourse does not keep practice for the cushion. It names walking, bending, eating, speaking and keeping silent as things to do with clear understanding of what one is doing.
- **Contrary view**: Self-remembering asks for something more: to include the one who acts, not only the action.
- **Limits**: The discourse was given to monks and has an aim beyond a calmer day. Here only one part is described.
- **Topics**: `walk`, `eat`, `speak`, `daily`, `body`, `ordinary` · **Practices**: `present-sensations`, `walking`, `eating`

### [ ] `sutta-feeling-tone` — Pleasant, painful, or neither
- **Paraphrase**: In the part on feelings, a person knows a feeling simply as pleasant, as painful, or as neither, and sees that it arises and passes away. Nothing in this part asks for the feeling to be improved.
- **Contrary view**: In daily life it can matter why a feeling is there, and what needs to be done about it.
- **Limits**: It describes a way of observing. It is not a treatment for distress.
- **Topics**: `feeling`, `emotion`, `pleasant`, `pain`, `pass` · **Practices**: `feeling-place`, `impermanence`

---

## 5. S. N. Goenka (1 Draft)

**Source**: [dhamma.org — Introduction to Vipassana](https://www.dhamma.org/en/about/vipassana)
**Rights**: No licence stated on the page. Only Return's own paraphrase is used.

### [ ] `goenka-sensations` — Observing sensations without reacting
- **Paraphrase**: In the tradition taught by S. N. Goenka, vipassana means seeing things as they are. The way in is the body: sensations are observed as they come, without reacting to them with wanting or refusing.
- **Contrary view**: Other teachers use the word vipassana more widely, and do not put bodily sensations first.
- **Limits**: It is taught in residential courses, and this app does not teach it. The organisation says its courses do not replace medical or psychiatric treatment and advises people with serious mental health difficulties not to take them.
- **Topics**: `body`, `sensation`, `react`, `vipassana`, `observe` · **Practices**: `body-scan`, `impermanence`

---

## 6. Soto Zen (1 Draft)

**Source**: [sotozen.com — How to do Zazen](https://www.sotozen.com/eng/practice/zazen/howto/index.html)
**Rights**: All rights reserved by Sotoshu Shumucho. Only Return's own paraphrase is used.

### [ ] `zen-sitting` — Sitting without chasing or fighting
- **Paraphrase**: The Soto Zen guide to sitting gives much care to posture and asks for no control of the breath. Thoughts are neither followed nor fought nor escaped. When attention is gone or dull, one returns to the posture, again and again.
- **Contrary view**: Practices that investigate thoughts, or ask who has them, take another road.
- **Limits**: It is one school's guide for beginners. Zen has other forms, and is usually learned with a teacher.
- **Topics**: `sit`, `posture`, `thought`, `zen`, `return`, `dull` · **Practices**: `silent-sitting`, `open-awareness`

---

## 7. Advaita Vedanta (1 Draft)

**Source**: [Internet Encyclopedia of Philosophy — Advaita Vedanta](https://iep.utm.edu/advaita-vedanta/)
**Rights**: © its author and IEP. Only Return's own paraphrase is used.

### [ ] `advaita-not-two` — Not two
- **Paraphrase**: Advaita Vedanta teaches that the self, looked at truly, is not different from Brahman, the one reality. Consciousness is not something this self has. It is what the self is.
- **Contrary view**: Most Buddhist schools do not accept a lasting self, and people without a religious view may read this as a metaphor.
- **Limits**: This is a philosophical and religious teaching, not a finding of science. You can explore the question without accepting the answer.
- **Topics**: `self`, `consciousness`, `awareness`, `who`, `reality` · **Practices**: `self-enquiry`, `contemplation`

---

## 8. Patanjali (1 Draft)

**Source**: [The Yoga Sutras (tr. Charles Johnston, Gutenberg)](https://www.gutenberg.org/files/2526/2526-h/2526-h.htm) · Book 1, sutras 2 & 12–14
**Rights**: Public domain in the United States.

### [ ] `patanjali-settling` — Practice, and letting go
- **Paraphrase**: The Yoga Sutras describe yoga as the stilling of the movements of the mind. Two things are named together as the way there: steady practice over a long time, and freedom from craving for results.
- **Contrary view**: Krishnamurti questioned whether any practised method can lead to a mind that is free.
- **Limits**: The text describes a whole path with ethical and physical sides. Posture classes are only a small part of it.
- **Topics**: `practice`, `effort`, `mind`, `yoga`, `steady` · **Practices**: `attention-anchor`, `breathing`

---

## 9. Daoism (1 Draft)

**Source**: [Internet Encyclopedia of Philosophy — Daoist Philosophy](https://iep.utm.edu/daoismdaoist-philosophy/) · sections 5 & 7
**Rights**: © its author and IEP. Only Return's own paraphrase is used.

### [ ] `daoism-without-forcing` — Doing without forcing
- **Paraphrase**: Wu-wei is often translated as not doing, yet it does not mean doing nothing. It points to action that goes along with how things are, without strain and without pushing an outcome.
- **Contrary view**: In the Fourth Way, conscious effort is needed because things left alone go on mechanically.
- **Limits**: It comes from classical Chinese texts with several layers and many readings. This is a short summary of one idea.
- **Topics**: `effort`, `force`, `control`, `surrender`, `ease` · **Practices**: `effort-non-forcing`, `walking`

---

## 10. NCCIH (1 Draft)

**Source**: [NCCIH — Meditation and Mindfulness: Effectiveness and Safety](https://www.nccih.nih.gov/health/meditation-and-mindfulness-effectiveness-and-safety) (June 2022)
**Rights**: Public domain in the United States.

### [ ] `nccih-what-is-known` — What research says, and does not say
- **Paraphrase**: A United States health research centre describes mindfulness as keeping attention on the present moment without judging it. It finds possible benefits for some people, says that many studies are early or weak, and reports that about 8 in 100 participants in one review had an unwanted effect.
- **Contrary view**: Many people practise for reasons that no study measures.
- **Limits**: It is about health, not about awareness or meaning. Meditation should not take the place of medical care.
- **Topics**: `research`, `science`, `mindfulness`, `safe`, `health` · **Practices**: `present-sensations`, `breathing`

---

## Approval Checklist

When you finish reviewing any card, mark it approved (e.g., reply with the IDs to approve and your name for `approvedBy`), and we will:
1. Update the PostgreSQL `lessons` table (`approved_by`, `approved_at`).
2. Keep `src/domain/teachings.ts` in sync (or move single-source-of-truth cleanly to `backend/app/data/knowledge_base.json`).
3. Index approved lessons into `pgvector` for semantic retrieval inside the AI Guide.
