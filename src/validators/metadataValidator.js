const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const ajv = new Ajv({ allErrors: true });
addFormats(ajv);

const metadataSchema = {
  type: 'object',
  required: ['speakers', 'proceeding_type', 'audio_duration_ms', 'created_at'],
  properties: {
    speakers: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['full_name', 'role', 'real_time_asr_label'],
        properties: {
          full_name: { type: 'string', minLength: 1 },
          role: { type: 'string', enum: ['WITNESS', 'PLAINTIFF ATTORNEY', 'COURT REPORTER', 'DEFENSE ATTORNEY'] },
          real_time_asr_label: { type: 'string', minLength: 1 },
          first_name: { type: 'string' },
          last_name: { type: 'string' }
        }
      }
    },
    proceeding_type: { type: 'string', minLength: 1 },
    audio_duration_ms: { type: 'integer', minimum: 1 },
    created_at: { type: 'string', format: 'date-time' },
    error: { type: ['string', 'null'] }
  }
};

const validateMetadata = ajv.compile(metadataSchema);

module.exports = { validateMetadata, metadataSchema };