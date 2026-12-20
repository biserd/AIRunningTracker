// Only allowlisted language names may enter provider instructions.
// Older clients, WhatsApp and web use the previous conversational default.
const languages = new Map([
  ['en','English'], ['es','Spanish'], ['pt-BR','Brazilian Portuguese'],
  ['de','German'], ['it','Italian'], ['ja','Japanese'], ['fr','French'],
  ['nl','Dutch'], ['ko','Korean'], ['pl','Polish'], ['sv','Swedish'],
  ['zh-Hans','Simplified Chinese']
]);

export function languageInstructions(code?: string | null): string {
  const name = languages.get(code ?? '');
  if (!name) return '';
  return '\nThe runner selected ' + name + ' in this app. Use ' + name +
    ' for every user-facing response, including speech, greetings, coaching, plan explanations, clarifications, research summaries and replies after tool or delegation results. ' +
    'Previous messages and tool output may be in another language. Translate the explanation, not names, URLs, units, times, distances or targets. ' +
    'Keep tool names, argument keys, enum values, IDs and machine-readable dates unchanged. Do not change the runner’s unit preferences.\n';
}
