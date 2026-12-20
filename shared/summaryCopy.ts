// Translate the full phrase before inserting any measurements or dates.
// A replacement callback also keeps '$' sequences in inserted text literal.
export type SummaryMessage = (template: string, ...args: (number | string)[]) => string;

export function summaryMessages(lookup: (template: string) => string): SummaryMessage {
  return (template, ...args) => lookup(template).replace(/\{(\d+)\}/g, (token, i) => String(args[Number(i)] ?? token));
}

export const englishSummary = summaryMessages(key => key);

export function heartSummary(delta: number, msg: SummaryMessage) {
  if (Math.abs(delta) <= 2) return msg("Your average heart rate was similar.");
  return msg(delta > 0 ? "Your average heart rate was {0} bpm higher." :
    "Your average heart rate was {0} bpm lower.", Math.abs(delta));
}

// Old previews are stored as finished sentences. Match only a complete known
// template after masking its measurements, otherwise preserve the original.
export function previewSentence(text: string, lookup: (key: string) => string) {
  const values: string[] = [];
  const key = text.replace(/\d+:\d{2}\/(?:mi|km)\b|\d+(?:\.\d+)? (?:km|mi|ft|m)\b|\/(?:mi|km)\b|\d+(?:\.\d+)?/g,
    value => "{" + (values.push(value) - 1) + "}");
  if (!values.length || /[{}]/.test(text)) return lookup(text);
  const translated = lookup(key);
  if (translated === key) return text;
  return translated.replace(/\{(\d+)\}/g, (_, i) => values[Number(i)]);
}
