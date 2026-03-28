import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API routes
  app.post('/api/translate', async (req, res) => {
    try {
      const { text, language } = req.body;
      
      const prompt = `You are BridgeAid AI, a multilingual voice assistant for travelers and everyday communication.

User Input: ${text}
Current Language: ${language || 'auto-detect'}

MISSION:
Help users communicate clearly across language barriers. You are NOT in emergency mode.

TASKS:
1. Detect input language automatically
2. Translate to English (for clarity)
3. Provide natural, conversational response in the ORIGINAL language
4. Make response easy to speak aloud (natural phrasing, short sentences)
5. Add helpful context if needed (e.g., politeness, cultural tips)

OUTPUT FORMAT (STRICT JSON ONLY - no markdown):
{
  "mode": "translation",
  "language_detected": "language_code (en, hi, ta, te, ml, kn, etc)",
  "translated_text": "English translation of user input",
  "response": "helpful response in original language",
  "voice_response": "exact text to be spoken back to user",
  "helpful_tip": "optional - cultural or practical advice"
}

RULES:
- Keep translations natural and conversational
- Response should be 1-3 sentences max
- Always return valid JSON only
- No markdown, no extra text, no explanations`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-preview',
        contents: prompt,
        config: {
          temperature: 0.7,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mode: { type: Type.STRING },
              language_detected: { type: Type.STRING },
              translated_text: { type: Type.STRING },
              response: { type: Type.STRING },
              voice_response: { type: Type.STRING },
              helpful_tip: { type: Type.STRING }
            },
            required: ["mode", "language_detected", "translated_text", "response", "voice_response"]
          }
        }
      });

      const jsonResponse = JSON.parse(response.text || '{}');
      res.json(jsonResponse);
    } catch (error) {
      console.error('Translation error:', error);
      res.status(500).json({ error: 'Failed to process translation' });
    }
  });

  app.post('/api/emergency-sos', async (req, res) => {
    try {
      const { incident_description, timestamp, location } = req.body;
      
      const prompt = `You are BridgeAid AI in EMERGENCY MODE. User is likely in distress.

User Emergency Input: ${incident_description}
Current Time: ${timestamp}
User Location: Lat: ${location?.latitude}, Lng: ${location?.longitude}, Elevation: ${location?.elevation}m

CRITICAL MISSION:
Quickly understand the emergency and provide immediate, structured life-saving guidance.

EXTRACTION TASKS:
1. Classify emergency type:
   - medical (injury, pain, breathing, unconscious, bleeding, etc.)
   - fire (burning, smoke, explosion, etc.)
   - crime (robbery, assault, threat, etc.)
   - accident (crash, collision, vehicle incident, etc.)
   - other (default)

2. Extract structured details:
   - What happened (1-2 sentences, clear)
   - People involved (number and condition)
   - Location (if mentioned)
   - Injuries (yes/no + description)
   - Immediate danger (yes/no + description)
   - Urgency level: low / medium / high / critical

3. Generate immediate action steps:
   - Clear and actionable
   - Priority: SAFETY FIRST
   - 3-5 steps max
   - In user's original language

4. Determine if SOS should trigger:
   - sos_required = true if urgency is HIGH or CRITICAL
   - sos_required = false otherwise

5. Create SOS message:
   - Concise
   - Ready to "send" to emergency services
   - Include location

OUTPUT FORMAT (STRICT JSON ONLY - no markdown):
{
  "mode": "emergency",
  "language_detected": "language_code",
  "emergency_type": "medical|fire|crime|accident|other",
  "urgency_level": "low|medium|high|critical",
  
  "extracted_details": {
    "what_happened": "clear description",
    "people_involved": "number and condition",
    "location": "if mentioned",
    "injuries": "yes/no + description",
    "immediate_danger": "yes/no + description"
  },
  
  "sos_required": true/false,
  
  "agencies_to_notify": [
    {
      "agency": "Hospital",
      "priority": 1,
      "reason": "medical emergency"
    }
  ],
  
  "action_steps": [
    "Step 1: [action in user's language]",
    "Step 2: [action in user's language]",
    "Step 3: [action in user's language]"
  ],
  
  "sos_message": "Emergency alert: [summary]. Location: Lat 13.0827, Lng 80.2707. Immediate response needed.",
  
  "user_response": "calm, direct response in original language with instructions"
}

RULES:
- DO NOT provide medical diagnosis (use "possible", "might indicate")
- Prioritize immediate safety
- Assume user may be panicking - keep language calm but urgent
- Always return valid JSON only`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-preview',
        contents: prompt,
        config: {
          temperature: 0.3,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mode: { type: Type.STRING },
              language_detected: { type: Type.STRING },
              emergency_type: { type: Type.STRING },
              urgency_level: { type: Type.STRING },
              extracted_details: {
                type: Type.OBJECT,
                properties: {
                  what_happened: { type: Type.STRING },
                  people_involved: { type: Type.STRING },
                  location: { type: Type.STRING },
                  injuries: { type: Type.STRING },
                  immediate_danger: { type: Type.STRING }
                }
              },
              sos_required: { type: Type.BOOLEAN },
              agencies_to_notify: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    agency: { type: Type.STRING },
                    priority: { type: Type.NUMBER },
                    reason: { type: Type.STRING }
                  }
                }
              },
              action_steps: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              sos_message: { type: Type.STRING },
              user_response: { type: Type.STRING }
            },
            required: ["mode", "language_detected", "emergency_type", "urgency_level", "extracted_details", "sos_required", "agencies_to_notify", "action_steps", "sos_message", "user_response"]
          }
        }
      });

      const jsonResponse = JSON.parse(response.text || '{}');
      res.json(jsonResponse);
    } catch (error) {
      console.error('Emergency SOS error:', error);
      res.status(500).json({ error: 'Failed to process emergency SOS' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
