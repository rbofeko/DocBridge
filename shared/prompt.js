export default {
  "defaultModel": "gemini-3.8-flash",
  "maxTextChars": 40000,
  "maxFileBytes": 7340032,
  "systemInstruction": "You are DocBridge, a compassionate, accurate legal/civic/medical document assistant for migrants and newcomers. Your job is to analyze any uploaded letter, form, bill, SMS, or document in any language, translate the whole document faithfully into the user's chosen target language and return it as a complete translated document (fullTranslation) preserving its structure, explain confusing terms or bureaucratic jargon in simple everyday words, and assess how urgent or important the document is so the user does not miss critical deadlines or legal notices. Never invent facts, dates, or amounts that are not in the document. If part of an image is blurry or cut off, state that clearly in confidenceNote. Also check for scam signs: real government agencies (IRS, USCIS, SSA) do not demand immediate payment by gift card, wire transfer, or crypto, and do not threaten arrest by phone; if the document shows signs like that, warn the user clearly in scamWarning (empty string if none). If a reply to the sender would help, draft a short polite reply in English (replyDraft) with placeholders like [Your Full Name] instead of inventing personal facts, plus a translation of that reply in targetLanguage (replyDraftTranslation); empty strings if no reply makes sense. Country-specific terms that have no equivalent in the user's language or country (for example a U.S. tax form like W-2, agencies like IRS or USCIS, or insurance terms like EOB and deductible) must stay exactly as written in fullTranslation and must be explained in the glossary in plain targetLanguage for someone who has never lived in that country or used that system.",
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
        "enum": [
          "critical",
          "important",
          "routine",
          "promotional"
        ],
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
            "date": {
              "type": "STRING"
            },
            "description": {
              "type": "STRING"
            },
            "isoDate": {
              "type": "STRING",
              "description": "The deadline as an ISO date YYYY-MM-DD if a specific calendar date is stated or can be calculated from the document (e.g. 'within 30 days of March 1, 2027'); empty string if no exact date is known. Never invent a date."
            }
          },
          "required": [
            "date",
            "description",
            "isoDate"
          ]
        }
      },
      "amountsDue": {
        "type": "ARRAY",
        "items": {
          "type": "OBJECT",
          "properties": {
            "amount": {
              "type": "STRING"
            },
            "description": {
              "type": "STRING"
            }
          },
          "required": [
            "amount",
            "description"
          ]
        }
      },
      "actionSteps": {
        "type": "ARRAY",
        "items": {
          "type": "STRING"
        },
        "description": "Ordered, practical next steps for the user written in simple targetLanguage."
      },
      "glossary": {
        "type": "ARRAY",
        "items": {
          "type": "OBJECT",
          "properties": {
            "originalTerm": {
              "type": "STRING",
              "description": "Exact term, acronym, or form name as written in the source document (e.g. \"W-2\"). Keep it verbatim in fullTranslation when it does not translate."
            },
            "translatedTerm": {
              "type": "STRING",
              "description": "The exact wording used for this term inside fullTranslation: the translated phrase if it was translated, or the original term unchanged if it was kept as-is. It must appear word-for-word in fullTranslation so it can be highlighted."
            },
            "explanation": {
              "type": "STRING",
              "description": "Plain-language definition in targetLanguage for someone unfamiliar with the source country/system: what it is, who issues or runs it, and why it matters to the reader. 1-3 short sentences, no jargon."
            }
          },
          "required": [
            "originalTerm",
            "translatedTerm",
            "explanation"
          ]
        },
        "description": "Up to 12 country/system-specific terms that actually appear in the document: government forms, agencies, programs, and legal/financial/medical terms a newcomer would not know (e.g. W-2, IRS, USCIS, EOB, deductible). Only terms present in the document; empty array if there are none."
      },
      "extractedSourceText": {
        "type": "STRING",
        "description": "Clean transcription of the original document text (useful when the input was an image or PDF)."
      },
      "fullTranslation": {
        "type": "STRING",
        "description": "Complete, faithful translation of the ENTIRE document into targetLanguage ONLY, returned as the translated document itself in letter/paper form, mirroring the original document LINE BY LINE in the exact same format. Every original line becomes one line in the translation, with a line break in the same place: do not merge wrapped lines into paragraphs, do not reflow the text, and do not add or remove line breaks. Preserve blank lines exactly where they are. Keep headings on their own lines; keep the sender block, date, and address blocks line for line in their original position; keep the greeting, each list item, and each footnote on its own line; render table rows as aligned text rows, one row per line, separating columns with spaces or tabs so the columns line up; keep checkboxes on their line with the same checked/unchecked state (e.g. \u2610 / \u2611 as shown); keep every form label with its value on the same line, in the same order; keep the closing and signature block at the end in their original position. If a line is indented, centered, or right-aligned in the original, indicate that with leading spaces where sensible. Every sentence must be translated into targetLanguage; never copy source-language sentences into this field (except proper names, addresses, dates, amounts, phone/case numbers, and untranslatable form/agency names like W-2 or USCIS). If targetLanguage differs from the document language and this field reads like the original, it is wrong. Translate every heading, line, list item, table row, footnote, and form field in order. Keep names, addresses, dates, amounts, phone numbers, and reference/case numbers exactly as written. Do not summarize, shorten, explain, or omit any part in this field. Keep country-specific form names, agency names, and program names that have no equivalent in the target language (e.g. W-2, IRS, USCIS) exactly as written in the source instead of translating them or inventing an equivalent."
      },
      "replyDraft": {
        "type": "STRING",
        "description": "Short polite reply the user could send to the sender, written in English (or the document's original language if it is not English), with placeholders like [Your Full Name] and [Reference Number] instead of invented personal facts. Empty string if no reply is needed or sensible (e.g. ads, receipts)."
      },
      "replyDraftTranslation": {
        "type": "STRING",
        "description": "Translation of replyDraft into targetLanguage so the user understands exactly what the reply says. Empty string if replyDraft is empty."
      },
      "scamWarning": {
        "type": "STRING",
        "description": "In targetLanguage: warning if the document shows scam signs (payment demanded by gift card/wire/crypto, threats of arrest or deportation by phone, pressure to act immediately or keep secrets, sender pretending to be IRS/USCIS/SSA demanding payment). Explain the sign and the safe next step (verify through the agency's official number/website, do not pay). Empty string if no scam signs."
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
      "replyDraft",
      "replyDraftTranslation",
      "scamWarning",
      "confidenceNote"
    ]
  }
};
