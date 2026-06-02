function validateTimestampMonotonicity(words) {
  const violations = [];
  for (let i = 1; i < words.length; i++) {
    if (words[i].start < words[i - 1].start) {
      violations.push({
        index: i,
        word: words[i].text,
        current: words[i].start,
        previous: words[i - 1].start
      });
    }
  }
  return violations;
}

/**
 * Check all words start at or after utterance start.
 */
function validateWordWithinUtterance(utterance) {
  return utterance.words
    .filter(word => word.start < utterance.start)
    .map(word => ({
      word: word.text,
      wordStart: word.start,
      utteranceStart: utterance.start
    }));
}

module.exports = { validateTimestampMonotonicity, validateWordWithinUtterance };