// Stoic's Mentor — the training path. Summaries are original text written for
// this app; quotations are from George Long's public-domain translation of the
// Meditations and Higginson's Enchiridion (both bundled in the Library).

export interface LibRef { work: "meditations" | "enchiridion" | "seneca"; section: string; n: number; label: string }
export interface Lesson {
  id: string;
  title: string;
  tagline: string;
  quote: { text: string; ref: LibRef };
  summary: string[];
  practice: string;
  videos: string[]; // keys into VIDEOS
  read: LibRef[];
}

const med = (b: number, n: number): LibRef => ({ work: "meditations", section: `b${b}`, n, label: `Meditations ${b}.${n}` });
const ench = (n: number): LibRef => ({ work: "enchiridion", section: "all", n, label: `Enchiridion ${n}` });

export const LESSONS: Lesson[] = [
  {
    id: "who-was-marcus",
    title: "Who was Marcus Aurelius?",
    tagline: "An emperor's private notebook",
    quote: { text: "No longer talk at all about the kind of man that a good man ought to be, but be such.", ref: med(10, 16) },
    summary: [
      "Marcus Aurelius ruled Rome from 161 to 180 AD, through war, plague and betrayal. The Meditations was never meant to be published: it is a private journal, written mostly at night in army camps, in which the most powerful man in the world reminds himself how to be a decent one.",
      "That is why it still works as a manual. Marcus is not lecturing anyone. He is coaching himself through irritation, fatigue, grief and fear of death — the same things we deal with.",
      "Stoicism, the school he followed, was founded in Athens around 300 BC by Zeno and taught by Epictetus, a freed slave whose lessons shaped Marcus. Its core claim is simple: a good life comes from good judgment and good character, which are always within our reach, not from circumstances, which are not.",
    ],
    practice: "Tonight, write three lines in the style of Book 1: one thing you learned from someone you admire, and what it taught you about how to live.",
    videos: ["NGUQIxf09rQ", "U6a8BzKj5Gw", "5yoSUQIMyZk"],
    read: [med(1, 1), med(10, 16)],
  },
  {
    id: "dichotomy-of-control",
    title: "The dichotomy of control",
    tagline: "Sort what is yours from what is not",
    quote: { text: "There are things which are within our power, and there are things which are beyond our power.", ref: ench(1) },
    summary: [
      "Epictetus opens his Handbook with the idea everything else rests on. Your judgments, intentions, choices and responses are yours. Your body, reputation, money, other people and outcomes are only partly yours, or not at all.",
      "Most suffering comes from mixing up the two columns: demanding control of outcomes, or giving up on the choices that really are ours. A modern refinement is the 'trichotomy': for the things you partly influence, own the effort and let go of the result. An archer controls the aim, not the wind.",
      "This is the engine of Stoic's Checklist. Before you plan a day, sort your goals and worries into what you control, what you influence, and what you must accept.",
    ],
    practice: "Pick one thing worrying you. Write down which part is fully yours, which part you only influence, and which part you must accept. Act only on the first two.",
    videos: ["U9nZzSXf__s", "EFkyxzJtiv4", "oSz_sCq82yM"],
    read: [ench(1), ench(5), med(8, 47)],
  },
  {
    id: "perception",
    title: "The discipline of perception",
    tagline: "It is your judgment that hurts you",
    quote: { text: "If thou art pained by any external thing, it is not this thing that disturbs thee, but thy own judgment about it. And it is in thy power to wipe out this judgment now.", ref: med(8, 47) },
    summary: [
      "The Stoics saw a gap between what happens and the story we tell about it. 'He insulted me' is an event; 'and that ruins my day' is a judgment we add. The skill is to notice that gap and examine our first impressions before we agree with them.",
      "This is not pretending bad things are good. It is refusing to add extra harm on top. Cognitive Behavioural Therapy was built directly on this Stoic idea.",
      "A useful tool is objective description: name things in plain, value-free terms (Marcus describes fine wine as 'grape juice', and purple robes as 'sheep's wool dyed with shellfish blood') until the emotional charge drops.",
    ],
    practice: "When something upsets you today, say to yourself: 'You are but a semblance and by no means the real thing.' Then describe it in plain, neutral words.",
    videos: ["JWSBU4u5mCI", "Hg0Q0OBotAc"],
    read: [med(4, 7), med(5, 16), ench(5)],
  },
  {
    id: "action",
    title: "The discipline of action",
    tagline: "Work for the common good, with a reserve clause",
    quote: { text: "In the morning when thou risest unwillingly, let this thought be present — I am rising to the work of a human being.", ref: med(5, 1) },
    summary: [
      "Stoics are not passive. Marcus gets up and does his duty for others: we are made, he says, 'for co-operation, like feet, like hands'. Good action is just, aimed at the common good, and fitted to your role, whether parent, worker, neighbour or citizen.",
      "The Stoic adds a 'reserve clause' to every plan: 'I will do this, if nothing prevents me.' You commit fully to the effort and hold the outcome lightly.",
      "And obstacles become material: 'that which is a hindrance is made a furtherance to an act; and that which is an obstacle on the road helps us on this road' (5.20), often summarised as 'what stands in the way becomes the way'.",
    ],
    practice: "For your most important task today, write: 'I will … , fate permitting.' When an obstacle appears, ask what virtue it lets you practise.",
    videos: ["RgOlva117OM", "z3WQ4mQjxIc", "O9ThmTnAYWI"],
    read: [med(5, 1), med(5, 20), med(2, 1)],
  },
  {
    id: "will",
    title: "The discipline of assent (amor fati)",
    tagline: "Want what happens",
    quote: { text: "Be like the promontory against which the waves continually break, but it stands firm and tames the fury of the water around it.", ref: med(4, 49) },
    summary: [
      "Once you have done your part, the rest is the world's part. The Stoics practised accepting events as they come, and even welcoming them. Later writers called this amor fati, love of fate.",
      "Acceptance does not mean approval or giving up. It means not wasting energy fighting what has already happened, so all of it can go into the next right action.",
      "Marcus's promontory is the image: waves keep coming, the rock stays, and the water around it calms.",
    ],
    practice: "Recall something today you could not change. Say: 'This has happened. What is the best I can do with it?'",
    videos: ["CWRhAmGiHFg", "Ao0ERzFBHqg"],
    read: [med(4, 49), ench(8)],
  },
  {
    id: "virtues",
    title: "The four virtues",
    tagline: "Wisdom, justice, courage, temperance",
    quote: { text: "Keep thyself then simple, good, pure, serious, free from affectation, a friend of justice … kind, affectionate, strenuous in all proper acts.", ref: med(6, 30) },
    summary: [
      "For the Stoics, virtue is the only true good. Health, wealth and reputation are 'preferred indifferents': worth choosing, but not worth losing your character over.",
      "Wisdom is seeing clearly what is good, bad and indifferent. Justice is treating others fairly and working for the common good. Courage is doing what is right despite fear or pain. Temperance is self-control and moderation.",
      "Stoic's Assistant uses these four as a lens on every task: which virtue does this ask of you?",
    ],
    practice: "Choose one virtue to practise today. Notice one moment when you lived it and one when you didn't. No guilt, just data.",
    videos: ["SQFPozID_AU", "PxIeA_6iUCM"],
    read: [med(6, 30), med(3, 6)],
  },
  {
    id: "memento-mori",
    title: "Memento mori",
    tagline: "Remember you will die, so live now",
    quote: { text: "Do not act as if thou wert going to live ten thousand years. Death hangs over thee. While thou livest, while it is in thy power, be good.", ref: med(4, 17) },
    summary: [
      "Marcus returns to death again and again. Not out of gloom: it is a tool for clarity. Remembering that time is limited strips away trivial worries and puts kindness, honesty and good work first.",
      "'The perfection of moral character consists in this, in passing every day as the last.' Not frantically, but fully present and doing what matters.",
      "For anyone facing illness, or caring for someone who is, this idea is a comfort, not a threat. Each day still holds every good the Stoics cared about.",
    ],
    practice: "Ask yourself: if this were my last ordinary day, what one thing would I make sure to do, and what would I stop worrying about?",
    videos: ["xRUqHfyW0iE", "_-P5y04-bJY"],
    read: [med(4, 17), med(7, 69), med(2, 11)],
  },
  {
    id: "view-from-above",
    title: "The view from above",
    tagline: "Keep the world in perspective",
    quote: { text: "Look down from above on the countless herds of men and their countless solemnities, and the infinitely varied voyagings in storms and calms …", ref: med(9, 30) },
    summary: [
      "In this exercise Marcus imagines himself rising high above the earth: cities, armies, weddings, funerals, all at once and all very small, across centuries.",
      "From there, today's irritations shrink to their real size, and so does our ego. At the same time we see ourselves as part of a vast, connected whole, which was the Stoic idea of cosmopolitanism, being a citizen of the world.",
      "It is a fast reset when you feel overwhelmed or self-important.",
    ],
    practice: "Close your eyes for one minute. Rise above your house, your city, the planet. Look back at today's problem from there.",
    videos: ["iFWNOgiygUQ", "_tXv4OpF1xY"],
    read: [med(9, 30), med(4, 3)],
  },
  {
    id: "premeditatio",
    title: "Premeditatio malorum",
    tagline: "Rehearse difficulty, then let it go",
    quote: { text: "Let not future things disturb thee, for thou wilt come to them, if it shall be necessary, having with thee the same reason which now thou usest for present things.", ref: med(7, 8) },
    summary: [
      "Marcus's Book 2 opens with a morning rehearsal: today I will meet difficult people. Expect it, understand why they act that way, and decide in advance not to be harmed.",
      "Seneca recommended imagining setbacks calmly so they lose their power to shock. Done briefly and with a plan, this is preparation, not anxiety.",
      "Then return to the present: 'Do not disturb thyself by thinking of the whole of thy life.' Take today's load, not a lifetime's.",
    ],
    practice: "Each morning: name one thing that could go wrong today, how you would respond with virtue, and then let it go.",
    videos: ["wt2_mgk7ttM", "Hg0Q0OBotAc"],
    read: [med(2, 1), med(8, 36), med(7, 8)],
  },
  {
    id: "evening-review",
    title: "The evening review",
    tagline: "Seneca's nightly audit",
    quote: { text: "Such as are thy habitual thoughts, such also will be the character of thy mind; for the soul is dyed by the thoughts.", ref: med(5, 16) },
    summary: [
      "Seneca describes reviewing each day before sleep: what did I do well, where did I fall short, what will I do better tomorrow? Then he sleeps soundly, 'praised or admonished' by himself.",
      "The point is learning, not self-punishment. The Meditations is itself the result of this habit.",
      "Your Stoic's Assistant plan includes an evening reflection prompt to close the loop on the morning's intentions.",
    ],
    practice: "Tonight, answer three questions in a sentence each: What went well? What could I have done better? What will I do tomorrow?",
    videos: ["L8_C5T8czGw", "JWSBU4u5mCI"],
    read: [med(5, 16), med(4, 3)],
  },
  {
    id: "others",
    title: "Dealing with difficult people",
    tagline: "We were made for one another",
    quote: { text: "Take away thy opinion, and then there is taken away the complaint, \"I have been harmed.\" Take away the complaint, \"I have been harmed,\" and the harm is taken away.", ref: med(4, 7) },
    summary: [
      "A large part of the Meditations is Marcus coaching himself on other people: flatterers, critics, rivals, people who simply annoy him.",
      "His tools are to remember that people act from what they believe is good, even when they're wrong; to recall that you have faults too; to see that anger hurts the angry person most; and to remember that we are made to work together, 'like the rows of the upper and lower teeth.'",
      "Book 11 gives a list of reminders to work through whenever someone offends you. Kindness, he says, is invincible when it is sincere.",
    ],
    practice: "Think of someone who frustrates you. Write one reason they might believe they are acting rightly, and one way you could be kind to them this week.",
    videos: ["wt2_mgk7ttM", "Ao0ERzFBHqg"],
    read: [med(11, 18), med(2, 1), med(12, 4)],
  },
  {
    id: "critics",
    title: "Thinking critically about Stoicism",
    tagline: "Rationality includes questioning your own philosophy",
    quote: { text: "I have often wondered how it is that every man loves himself more than all the rest of men, but yet sets less value on his own opinion of himself than on the opinion of others.", ref: med(12, 4) },
    summary: [
      "Modern 'Stoicism' is sometimes sold as emotional suppression, hustle culture or a path to wealth. The ancient Stoics would have disagreed: they valued feelings rightly formed, justice towards others, and indifference to money and status.",
      "Look for these differences. Stoicism does not ask you to feel nothing; it asks you to judge well. It is not 'every man for himself'; justice and community are at its heart.",
      "These videos take a sceptical look. Watching them is itself a Stoic exercise in testing your impressions.",
    ],
    practice: "Write down one Stoic idea you disagree with or find hard, and why. Revisit it in a month.",
    videos: ["h8REOHfdVZQ", "vPWnNG5FQvo", "KYwVU_XQss8"],
    read: [med(12, 4), med(6, 2)],
  },
];

export interface Book { title: string; author: string; note: string; url?: string; free?: boolean }

export const READING_LIST: { heading: string; books: Book[] }[] = [
  {
    heading: "Start with the sources",
    books: [
      { title: "Meditations (Gregory Hays translation)", author: "Marcus Aurelius", note: "The most readable modern translation. Start here." },
      { title: "Meditations (George Long translation)", author: "Marcus Aurelius", note: "Public domain. Free in the Library tab.", free: true },
      { title: "Enchiridion / Handbook", author: "Epictetus", note: "A short manual of Stoic practice, 50 brief chapters. Free in the Library tab.", free: true },
      { title: "Discourses (Robin Hard translation)", author: "Epictetus", note: "The full lectures behind the Handbook." },
      { title: "Letters from a Stoic", author: "Seneca", note: "Warm, practical letters on friendship, time, grief and fear." },
      { title: "On the Shortness of Life", author: "Seneca", note: "A short essay on time. Life is long if you know how to use it." },
    ],
  },
  {
    heading: "Modern guides",
    books: [
      { title: "How to Think Like a Roman Emperor", author: "Donald Robertson", note: "Marcus's life and Stoic psychology, by a CBT therapist." },
      { title: "The Inner Citadel", author: "Pierre Hadot", note: "The scholarly classic on the three disciplines in the Meditations." },
      { title: "A Guide to the Good Life", author: "William B. Irvine", note: "A practical introduction to Stoic joy." },
      { title: "How to Be a Stoic", author: "Massimo Pigliucci", note: "A philosopher works through Epictetus for modern life." },
      { title: "Lessons in Stoicism", author: "John Sellars", note: "A short, clear and balanced introduction." },
      { title: "The Daily Stoic", author: "Ryan Holiday & Stephen Hanselman", note: "366 daily meditations with commentary." },
      { title: "The Obstacle Is the Way", author: "Ryan Holiday", note: "Marcus's 'what stands in the way becomes the way', applied." },
    ],
  },
];

/** In-app link to a passage in the Library reader. */
export const refLink = (r: { work: string; section: string; n: number }) => `/library/${r.work}?s=${r.section}&p=${r.n}`;
