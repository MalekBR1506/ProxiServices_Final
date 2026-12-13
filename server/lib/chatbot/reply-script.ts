// The script check of the assistant's answers: a client who writes in Arabic letters must get Arabic
// letters back, and a client who writes in Latin letters must get Latin letters back. The models
// sometimes answer in the wrong script (the Latin derja of the examples, for instance), so the server
// checks the answer and does not trust the prompt alone.

export type LetterScript = 'arabic' | 'latin';

const ARABIC_LETTER = /[؀-ۿݐ-ݿ]/g;
const LATIN_LETTER = /[A-Za-zÀ-ÖØ-öø-ÿ]/g;

// The script that has the most letters. A message with no letter at all (digits, emojis) has none: it
// can not be wrong. Same rule as detectScript of the fallback: a tie goes to the Arabic letters.
export function dominantScript(text: string): LetterScript | null {
  const arabic = text.match(ARABIC_LETTER)?.length ?? 0;
  const latin = text.match(LATIN_LETTER)?.length ?? 0;
  if (arabic === 0 && latin === 0) return null;
  return arabic >= latin ? 'arabic' : 'latin';
}

// Is the reply in the script of the client's message? True when either has no letter to judge by.
export function replyMatchesScript(message: string, reply: string): boolean {
  const wanted = dominantScript(message);
  const written = dominantScript(reply);
  return wanted === null || written === null || wanted === written;
}

// The hint added to the last message of the client for the second try, in English like the prompt.
export function scriptHint(message: string): string {
  const arabic = dominantScript(message) === 'arabic';
  return arabic
    ? "\n\n[Correction: your last reply used Latin letters. The client's last message is in Arabic letters, so write the WHOLE reply, every quick reply and the summary in Arabic letters (derja in Arabic letters if the client wrote derja). No Latin letters.]"
    : "\n\n[Correction: your last reply used Arabic letters. The client's last message is in Latin letters, so write the WHOLE reply, every quick reply and the summary in Latin letters, in the language of that message (French, English or derja in Latin letters). No Arabic letters.]";
}
