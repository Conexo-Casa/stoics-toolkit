// Library: public-domain Stoic texts bundled as JSON under public/library/.
export interface Passage { n: number; text: string }
export interface Section { id: string; title: string; passages: Passage[] }
export interface Work { id: string; title: string; author: string; translator: string; source: string; license: string; sections: Section[] }

export const WORKS: { id: string; title: string; author: string; blurb: string }[] = [
  { id: "meditations", title: "Meditations", author: "Marcus Aurelius", blurb: "The emperor's private notebook, in twelve books. Translated by George Long." },
  { id: "enchiridion", title: "The Enchiridion", author: "Epictetus", blurb: "The Handbook: 50 short chapters of Stoic practice. Translated by T. W. Higginson." },
  { id: "seneca", title: "Of a Happy Life & Of Anger", author: "Seneca", blurb: "Seneca on what a happy life is and how to master anger. Translated by Sir Roger L'Estrange." },
];

const cache = new Map<string, Promise<Work>>();
export function loadWork(id: string): Promise<Work> {
  if (!cache.has(id)) {
    cache.set(id, fetch(`${import.meta.env.BASE_URL}library/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`Couldn't load ${id} (${r.status})`);
      return r.json();
    }));
  }
  return cache.get(id)!;
}

export interface Hit { work: string; workTitle: string; section: string; sectionTitle: string; n: number; text: string }
export async function searchLibrary(q: string, limit = 60): Promise<Hit[]> {
  const terms = q.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
  if (!terms.length) return [];
  const works = await Promise.all(WORKS.map((w) => loadWork(w.id)));
  const out: Hit[] = [];
  for (const w of works) for (const s of w.sections) for (const p of s.passages) {
    const t = p.text.toLowerCase();
    if (terms.every((x) => t.includes(x))) {
      out.push({ work: w.id, workTitle: w.title, section: s.id, sectionTitle: s.title, n: p.n, text: p.text });
      if (out.length >= limit) return out;
    }
  }
  return out;
}
