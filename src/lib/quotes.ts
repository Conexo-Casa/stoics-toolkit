// Shared with the edge functions; the file lives on the Deno side so both can
// bundle it (Deno can't reach into src/, Vite can reach into supabase/).
export { QUOTES, quoteForDate, type Quote } from "../../supabase/functions/_shared/quotes";
