// Curated videos from two independent YouTube channels. We only LINK to their
// work (thumbnail + youtube.com link / privacy-enhanced embed); all rights stay
// with the creators. Titles and durations were taken from each channel's public
// video list on 2026-12-13. Please support the creators directly.

export interface Channel { id: string; name: string; url: string; blurb: string }
export interface Video { id: string; title: string; channel: "bygone" | "aperture"; minutes: number }

export const CHANNELS: Record<Video["channel"], Channel> = {
  bygone: {
    id: "bygone",
    name: "Bygone Philosophy",
    url: "https://www.youtube.com/@BygonePhilosophy",
    blurb: "Short, cinematic essays on Stoicism, discipline and the psychology of great figures.",
  },
  aperture: {
    id: "aperture",
    name: "Aperture",
    url: "https://www.youtube.com/@ApertureThinking",
    blurb: "Long-form philosophy and science documentaries, including several deep dives on Stoicism.",
  },
};

export const VIDEOS: Record<string, Video> = {
  // Bygone Philosophy
  NGUQIxf09rQ: { id: "NGUQIxf09rQ", title: "The ENTIRE Philosophy of Marcus Aurelius", channel: "bygone", minutes: 26 },
  "5yoSUQIMyZk": { id: "5yoSUQIMyZk", title: "Stoicism: The Complete Philosophy", channel: "bygone", minutes: 16 },
  Ao0ERzFBHqg: { id: "Ao0ERzFBHqg", title: "The Stoic Man", channel: "bygone", minutes: 9 },
  Hg0Q0OBotAc: { id: "Hg0Q0OBotAc", title: "To Live Without Being Ruled by Fear", channel: "bygone", minutes: 12 },
  U9nZzSXf__s: { id: "U9nZzSXf__s", title: "To Control Reality", channel: "bygone", minutes: 8 },
  JWSBU4u5mCI: { id: "JWSBU4u5mCI", title: "The Resilient Mind", channel: "bygone", minutes: 11 },
  CWRhAmGiHFg: { id: "CWRhAmGiHFg", title: "The Man Who Endures Pain With Discipline", channel: "bygone", minutes: 8 },
  iFWNOgiygUQ: { id: "iFWNOgiygUQ", title: "What Happens When the Ego Dies", channel: "bygone", minutes: 8 },
  _tXv4OpF1xY: { id: "_tXv4OpF1xY", title: "The Philosophy of Solitude: Why the World Fears Stillness", channel: "bygone", minutes: 9 },
  wt2_mgk7ttM: { id: "wt2-mgk7ttM", title: "How Intelligent People Deal With Stupid People — Marcus Aurelius", channel: "bygone", minutes: 9 },
  O9ThmTnAYWI: { id: "O9ThmTnAYWI", title: "Most People Never Become Themselves (Stoic Philosophy)", channel: "bygone", minutes: 8 },
  RgOlva117OM: { id: "RgOlva117OM", title: "How to Be Disciplined | A Philosophical & Meditative Reflection", channel: "bygone", minutes: 4 },
  PxIeA_6iUCM: { id: "PxIeA_6iUCM", title: "Your Idea of Happiness Is Backwards", channel: "bygone", minutes: 8 },
  "_-P5y04-bJY": { id: "_-P5y04-bJY", title: "The Man Playing Against Death", channel: "bygone", minutes: 13 },
  // Aperture
  EFkyxzJtiv4: { id: "EFkyxzJtiv4", title: "Stoicism: Become Undefeatable", channel: "aperture", minutes: 13 },
  U6a8BzKj5Gw: { id: "U6a8BzKj5Gw", title: "Marcus Aurelius and the Guiding Principles of Stoicism", channel: "aperture", minutes: 12 },
  oSz_sCq82yM: { id: "oSz_sCq82yM", title: "Path of Stoicism: How to Become a Stoic in the Modern World", channel: "aperture", minutes: 13 },
  SQFPozID_AU: { id: "SQFPozID-AU", title: "Master Stoicism in 60 Minutes", channel: "aperture", minutes: 62 },
  L8_C5T8czGw: { id: "L8_C5T8czGw", title: "I Lived Like a Stoic for 7 Days", channel: "aperture", minutes: 52 },
  z3WQ4mQjxIc: { id: "z3WQ4mQjxIc", title: "Stoicism: Conquer Your Resolutions", channel: "aperture", minutes: 8 },
  xRUqHfyW0iE: { id: "xRUqHfyW0iE", title: "The Fear of Death", channel: "aperture", minutes: 13 },
  KYwVU_XQss8: { id: "KYwVU-XQss8", title: "Stoic Secrets to Financial Freedom", channel: "aperture", minutes: 11 },
  h8REOHfdVZQ: { id: "h8REOHfdVZQ", title: "How Stoicism Became The World's Greatest Scam (a critical view)", channel: "aperture", minutes: 53 },
  vPWnNG5FQvo: { id: "vPWnNG5FQvo", title: "The Dangerous Myth of Self-Improvement", channel: "aperture", minutes: 34 },
};

export const thumb = (v: Video) => `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`;
export const watchUrl = (v: Video) => `https://www.youtube.com/watch?v=${v.id}`;
export const embedUrl = (v: Video) => `https://www.youtube-nocookie.com/embed/${v.id}`;
