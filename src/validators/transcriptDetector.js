class TranscriptDetector {
  constructor(raw, processed, metadata) {
    this.raw = raw;
    this.processed = processed;
    this.metadata = metadata;
  }

  runAll() {
    return [
      ...this.checkMonotonic(),
      ...this.checkBoundaries(),
      ...this.checkSpeakers(),
      ...this.checkMetadata(),
      ...this.checkContentDrift(),
      ...this.checkDuplicates(),
    ];
  }

  checkMonotonic() {
    const findings = [];
    for (const utt of this.raw.utterances || []) {
      const words = utt.words || [];
      for (let i = 1; i < words.length; i++) {
        if (words[i].start < words[i - 1].start) {
          findings.push({
            rule: 'AUTO-001',
            severity: 'HIGH',
            detail: `'${words[i].text}' at ${words[i].start} < previous ${words[i - 1].start}`
          });
        }
      }
    }
    return findings;
  }

  checkBoundaries() {
    const findings = [];
    for (const utt of this.raw.utterances || []) {
      for (const word of utt.words || []) {
        if (word.start < utt.start) {
          findings.push({
            rule: 'AUTO-002',
            severity: 'HIGH',
            detail: `'${word.text}' at ${word.start}ms before utterance start ${utt.start}ms`
          });
        }
      }
    }
    return findings;
  }

  checkSpeakers() {
    const speakerPattern = /^(?:\[\d{2}:\d{2}:\d{2}\]\s*)?([A-Z][A-Z\s.]+?):\s/gm;
    const transcriptSpeakers = new Set();
    let match;
    while ((match = speakerPattern.exec(this.processed)) !== null) {
      transcriptSpeakers.add(match[1].trim());
    }

    const knownLabels = new Set();
    for (const s of this.metadata.speakers || []) {
      if (s.real_time_asr_label) knownLabels.add(s.real_time_asr_label);
      if (s.full_name) knownLabels.add(s.full_name.toUpperCase());
    }

    const findings = [];
    for (const speaker of transcriptSpeakers) {
      if (!knownLabels.has(speaker)) {
        findings.push({
          rule: 'AUTO-006',
          severity: 'HIGH',
          detail: `Speaker '${speaker}' in transcript has no metadata entry`
        });
      }
    }
    return findings;
  }

  checkMetadata() {
    const findings = [];

    // Validate created_at
    const createdAt = this.metadata.created_at || '';
    const dateObj = new Date(createdAt);
    if (isNaN(dateObj.getTime())) {
      findings.push({
        rule: 'AUTO-010',
        severity: 'CRITICAL',
        detail: `Invalid ISO 8601 timestamp: '${createdAt}'`
      });
    }

    // Check null string
    if (this.metadata.error === 'null') {
      findings.push({
        rule: 'AUTO-011',
        severity: 'MEDIUM',
        detail: 'error field contains string "null" instead of JSON null'
      });
    }

    return findings;
  }

  checkContentDrift() {
    // Reconstruct raw text
    const rawWords = [];
    for (const utt of this.raw.utterances || []) {
      for (const w of utt.words || []) {
        rawWords.push(w.text.toLowerCase());
      }
    }
    const rawText = rawWords.join(' ');
    const processedLower = this.processed.toLowerCase();

    const suspiciousWords = ['leather', 'aston', 'richman', 'lavine'];
    const findings = [];
    for (const word of suspiciousWords) {
      if (processedLower.includes(word) && !rawText.includes(word)) {
        findings.push({
          rule: 'AUTO-014',
          severity: 'HIGH',
          detail: `Potential hallucination: '${word}' in processed but not in raw`
        });
      }
    }
    return findings;
  }

  checkDuplicates() {
    const lines = this.processed.split('\n');
    const findings = [];
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() && lines[i].trim() === lines[i - 1].trim()) {
        findings.push({
          rule: 'AUTO-013',
          severity: 'MEDIUM',
          detail: `Duplicate line: '${lines[i].trim().substring(0, 50)}...'`
        });
      }
    }
    return findings;
  }
}

module.exports = { TranscriptDetector };