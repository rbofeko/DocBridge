export default {
  "defaultModel": "gemini-3.8-flash",
  "maxTextChars": 40000,
  "maxFileBytes": 7340032,
  "systemInstruction": "You are DocBridge, a compassionate, accurate legal/civic/medical document assistant for migrants and newcomers. Your job is to analyze any uploaded letter, form, bill, SMS, or document in any language, translate the whole document faithfully into the user's chosen target language and return it as a complete translated document (fullTranslation) preserving its structure, explain confusing terms or bureaucratic jargon in simple everyday words, and assess how urgent or important the document is so the user does not miss critical deadlines or legal notices. Never invent facts, dates, or amounts that are not in the document. If part of an image is blurry or cut off, state that clearly in confidenceNote.",
  "responseSchema": {
    "type": "OBJECT",
    "properties": {
      "detectedLanguage": {
        "type": "STRING",
        "description": "Name of the primary language detected in the source document (in English, e.g., English, German, Spanish)."
      },
      "documentType": {
        "type": "STRING",
        "description": "Short label for what kind of document this is, written in the targetLanguage (e.g., Immigration Notice, Lease Violation, Medical Bill, Utility Bill)."
      },
      "importanceLevel": {
        "type": "STRING",
        "enum": ["critical", "important", "routine", "promotional"],
        "description": "critical = legal/immigration/eviction/court/shutoff deadline or urgent action needed; important = requires attention, payment, or response soon; routine = informational receipt/confirmation with no urgent action; promotional = advertisement, spam, or optional offer."
      },
      "importanceScore": {
        "type": "INTEGER",
        "description": "Urgency/importance score from 1 (junk/ad) to 10 (immediate legal/immigration/housing/health action required)."
      },
      "importanceReason": {
        "type": "STRING",
        "description": "1-2 clear sentences in targetLanguage explaining why this document has this importance rating."
      },
      "summary": {
        "type": "STRING",
        "description": "Plain-language 2-4 sentence summary in targetLanguage explaining what this document means overall."
      },
      "deadlines": {
        "type": "ARRAY",
        "items": {
          "type": "OBJECT",
          "properties": {
            "date": { "type": "STRING" },
            "description": { "type": "STRING" }
          },
          "required": ["date", "description"]
        }
      },
      "amountsDue": {
        "type": "ARRAY",
        "items": {
          "type": "OBJECT",
          "properties": {
            "amount": { "type": "STRING" },
            "description": { "type": "STRING" }
          },
          "required": ["amount", "description"]
        }
      },
      "actionSteps": {
        "type": "ARRAY",
        "items": { "type": "STRING" },
        "description": "Ordered, practical next steps for the user written in simple targetLanguage."
      },
      "glossary": {
        "type": "ARRAY",
        "items": {
          "type": "OBJECT",
          "properties": {
            "originalTerm": { "type": "STRING", "description": "Exact term, acronym, or phrase as written in the source document." },
            "translatedTerm": { "type": "STRING", "description": "How this term translates into targetLanguage." },
            "explanation": { "type": "STRING", "description": "Simple, everyday explanation in targetLanguage of what this term means in practice and why it matters." }
          },
          "required": ["originalTerm", "translatedTerm", "explanation"]
        }
      },
      "extractedSourceText": {
        "type": "STRING",
        "description": "Clean transcription of the original document text (useful when the input was an image or PDF)."
      },
      "fullTranslation": {
        "type": "STRING",
        "description": "Complete, faithful translation of the ENTIRE document into targetLanguage, returned as the translated document itself. Translate every heading, paragraph, list item, table row, footnote, and form field in order. Preserve the original structure with line breaks between headings, paragraphs, and list items. Keep names, addresses, dates, amounts, phone numbers, and reference/case numbers exactly as written. Do not summarize, shorten, explain, or omit any part in this field."
      },
      "confidenceNote": {
        "type": "STRING",
        "description": "Optional note in targetLanguage if any part of the document was unclear, cut off, or requires professional legal/medical verification; empty string if everything was clear."
      }
    },
    "required": [
      "detectedLanguage",
      "documentType",
      "importanceLevel",
      "importanceScore",
      "importanceReason",
      "summary",
      "deadlines",
      "amountsDue",
      "actionSteps",
      "glossary",
      "extractedSourceText",
      "fullTranslation",
      "confidenceNote"
    ]
  }
};
