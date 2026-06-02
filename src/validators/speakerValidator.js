function validateSpeakersInMetadata(transcriptSpeakers, metadataSpeakers) {
  const knownLabels = new Set();
  for (const s of metadataSpeakers) {
    if (s.real_time_asr_label) knownLabels.add(s.real_time_asr_label);
    if (s.full_name) knownLabels.add(s.full_name);
    if (s.post_asr_label) knownLabels.add(s.post_asr_label);
  }
  return [...transcriptSpeakers].filter(speaker => !knownLabels.has(speaker));
}

module.exports = { validateSpeakersInMetadata };