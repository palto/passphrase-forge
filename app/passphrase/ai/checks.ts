export const MIN_WORD_COUNT = 4;
export const MAX_WORD_COUNT = 7;

export const countWords = (passphrase: string) =>
  passphrase.split(/[-_\s]/).length;

/** Checks that a passphrase follows the rules set in the prompt. */
export function checkPassphrase(passphrase: string, number: string) {
  const wordCount = countWords(passphrase);
  return {
    number: passphrase.includes(number),
    capital: /[A-ZÅÄÖ]/.test(passphrase),
    length: wordCount >= MIN_WORD_COUNT && wordCount <= MAX_WORD_COUNT,
  };
}
