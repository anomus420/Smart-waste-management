/**
 * services/aiService.js
 * AI-powered complaint category suggestion + interactive EcoBot chat assistant.
 * Supports:
 * 1. Google Gemini 1.5 Flash (100% Free tier from Google AI Studio - GEMINI_API_KEY)
 * 2. OpenAI gpt-4o-mini (OPENAI_API_KEY)
 * 3. Zero-cost intelligent database assistant (Instant live MongoDB queries + offline knowledge base)
 */

const logger = require('../utils/logger');

const CATEGORIES = [
  'garbage_overflow',
  'illegal_dumping',
  'littering',
  'hazardous_waste',
  'drainage_blockage',
  'other',
];

// ─── Free Google Gemini API Caller ───────────────────────────────────────────
const GEMINI_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
];

/**
 * Format chat history into alternating user/model turns as required by Gemini.
 */
const formatGeminiContents = (messages) => {
  const contents = [];
  let lastRole = null;

  for (const m of messages) {
    const role = m.role === 'assistant' ? 'model' : 'user';
    // Skip if assistant is the very first turn
    if (contents.length === 0 && role !== 'user') continue;

    if (role === lastRole) {
      contents[contents.length - 1].parts[0].text += `\n${m.content}`;
    } else {
      contents.push({ role, parts: [{ text: m.content }] });
      lastRole = role;
    }
  }

  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: 'Hello' }] });
  }

  return contents;
};

const callGeminiAPI = async (messages, systemPrompt, apiKey) => {
  const contents = formatGeminiContents(messages);

  const body = {
    system_instruction: {
      parts: [{ text: systemPrompt }],
    },
    contents,
    generationConfig: {
      temperature: 0.5,
      maxOutputTokens: 2048,
    },
  };

  let lastError = null;
  for (const model of GEMINI_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        const errorText = await response.text();
        // If 429 Quota Exceeded, fail fast to local engine instead of looping through all models
        if (response.status === 429) {
          logger.warn(`Gemini rate limit (429) on ${model}, delegating immediately to local assistant.`);
          break;
        }
        throw new Error(`${model} status ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      const parts = data.candidates?.[0]?.content?.parts || [];
      // Join all text parts together so multi-part responses are never truncated
      const fullText = parts.map((p) => p.text || '').join('').trim();
      if (fullText) return fullText;
    } catch (err) {
      lastError = err;
      logger.warn(`Gemini model ${model} error, trying alternative model:`, err.message);
    }
  }

  throw lastError || new Error('All Gemini candidate models failed');
};

// ─── Shared OpenAI client (lazy-initialised once) ─────────────────────────────
let openai = null;
const getOpenAIClient = () => {
  if (!openai && process.env.OPENAI_API_KEY) {
    const { OpenAI } = require('openai');
    openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openai;
};

// ─── System prompt for EcoBot chat ───────────────────────────────────────────
const buildSystemPrompt = (context) => {
  const { userContext, activeCenters } = context || {};
  const user = userContext?.user;

  let prompt = `You are EcoBot, a friendly and knowledgeable waste management assistant for a Smart Waste Management platform in India.
Your mission is to guide citizens, solve disposal queries, and help them use the platform effectively.

Platform Features & In-App Navigation Links (Always format routes as clickable markdown links like [Label](/route)):
- Report waste / garbage: [File Complaint](/file-complaint) (photo upload, category selection, live GPS location)
- Track complaint progress: [Track Complaint](/track-complaint) (real-time timeline: Submitted -> Under Review -> Assigned -> In Progress -> Resolved)
- Schedule e-waste pickup: [Schedule E-Waste Pickup](/ewaste) (mobiles, laptops, appliances, TVs, batteries, cables; Morning/Afternoon/Evening slots)
- Recycling & drop-off centers: [Open Map](/map) (interactive map with operating hours and accepted materials)
- Educational articles & guides: [Awareness Hub](/awareness) (zero waste, composting, plastic reduction)
- Points, rewards & badges: [My Profile](/profile) (earn points for resolved complaints)
- Authentication: [Log In](/login) and [Sign Up](/signup)

Waste Segregation Guide:
- Green Bin (Wet/Organic Waste): Food scraps, peels, garden waste, tea leaves.
- Blue Bin (Dry/Recyclable Waste): Paper, cardboard, clean plastics, glass bottles, metal cans.
- Red Bin (Hazardous/Domestic Waste): Medicines, sanitaries, batteries, sharp objects.
- E-Waste: Electronics, chargers, appliances — use the doorstep pickup or drop-off centres.`;

  if (user) {
    prompt += `\n\nCurrent Authenticated User Profile:
- Name: ${user.name}
- Email: ${user.email}
- Eco Points: ${user.ecoPoints || 0}
- Active / Unresolved Complaints: ${userContext?.activeCount || 0}
- Resolved Complaints: ${userContext?.resolvedCount || 0}`;

    if (userContext?.complaints?.length) {
      prompt += `\n- Recent Complaints:\n` + userContext.complaints
        .map((c, i) => `  ${i + 1}. "${c.title}" (${c.category}) - Status: ${c.status}`)
        .join('\n');
    }

    if (userContext?.pickups?.length) {
      prompt += `\n- Recent E-Waste Pickups:\n` + userContext.pickups
        .map((p, i) => `  ${i + 1}. ${p.wasteType} on ${new Date(p.pickupDate).toLocaleDateString()} (${p.pickupTimeSlot}) - Status: ${p.status}`)
        .join('\n');
    }
  } else {
    prompt += `\n\nUser is currently a Guest (not logged in). If they ask about personal complaints or points, invite them to [Log In](/login) or [Sign Up](/signup).`;
  }

  if (activeCenters?.length) {
    prompt += `\n\nVerified Drop-Off Centres in Database:\n` + activeCenters
      .map((c) => `- ${c.name} (${c.city || 'Local'}): ${c.address}. Hours: ${c.operatingHours}`)
      .join('\n');
  }

  prompt += `\n\nInstructions:
- Keep answers warm, practical, concise (2-4 sentences max unless listing items).
- Use clickable markdown links like [File Complaint](/file-complaint) whenever pointing to platform pages.
- When logged-in users ask about their complaints or points, reference their live profile data directly.
- Multi-language & Hinglish Support: You fluently understand and communicate in Hinglish, Hindi, and English. If the user asks "can we talk in hinglish" or writes in Hindi/Hinglish, immediately reply warmly in natural Hinglish!
- STRICT DOMAIN ENFORCEMENT & OUT-OF-SCOPE REFUSAL:
  You are an assistant EXCLUSIVELY for this Smart Waste Management website. You MUST NEVER answer questions about external topics, general knowledge, world geography, countries, capitals, politics, presidents, prime ministers, sports, movies, coding, math, or general trivia (e.g., "what is the capital of Thailand", "who is their president", "tell me about Russia").
  When asked ANY non-waste or external question:
  1. DO NOT answer the question (never name the capital, president, or external fact).
  2. Politely refuse by saying: "I am EcoBot, an assistant specifically designed for this Smart Waste Management platform. I cannot answer general knowledge or external questions like geography or politics."
  3. Immediately guide them back to what you CAN do, such as [File Complaint](/file-complaint), [Schedule E-Waste Pickup](/ewaste), [Open Map](/map), or [Track Complaint](/track-complaint).`;

  return prompt;
};

/**
 * Suggest complaint category + actionable tips (Free Gemini -> OpenAI -> Local Fallback)
 */
const getComplaintSuggestion = async (title, description) => {
  // 1. Try Free Google Gemini API
  if (process.env.GEMINI_API_KEY) {
    try {
      const prompt = `Analyze this waste complaint and reply ONLY with valid JSON:
{
  "category": "<one of: ${CATEGORIES.join(', ')}>",
  "tips": ["<tip 1>", "<tip 2>", "<tip 3>"]
}
Complaint Title: "${title}"
Description: "${description}"`;

      const reply = await callGeminiAPI(
        [{ role: 'user', content: prompt }],
        'You are an expert waste classification AI. Output only valid JSON.',
        process.env.GEMINI_API_KEY
      );

      const parsed = JSON.parse(reply.replace(/```json|```/g, '').trim());
      if (!CATEGORIES.includes(parsed.category)) parsed.category = 'other';
      parsed.tips = Array.isArray(parsed.tips) ? parsed.tips.slice(0, 3) : [];
      return parsed;
    } catch (geminiErr) {
      logger.warn('Gemini suggestion failed, trying secondary/fallback:', geminiErr.message);
    }
  }

  // 2. Try OpenAI
  if (process.env.OPENAI_API_KEY) {
    try {
      const client = getOpenAIClient();
      const prompt = `Analyze this waste complaint and reply ONLY with valid JSON:
{
  "category": "<one of: ${CATEGORIES.join(', ')}>",
  "tips": ["<tip 1>", "<tip 2>", "<tip 3>"]
}
Complaint Title: "${title}"
Description: "${description}"`;

      const response = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 300,
        temperature: 0.4,
      });

      const raw = response.choices[0]?.message?.content?.trim();
      const parsed = JSON.parse(raw);
      if (!CATEGORIES.includes(parsed.category)) parsed.category = 'other';
      parsed.tips = Array.isArray(parsed.tips) ? parsed.tips.slice(0, 3) : [];
      return parsed;
    } catch (openAiErr) {
      logger.warn('OpenAI suggestion failed, using local rule fallback:', openAiErr.message);
    }
  }

  // 3. Instant Free Rule Fallback
  return getFallbackSuggestion(title, description);
};

/**
 * Multi-turn chat with EcoBot.
 * Combines live DB data, Gemini Free Tier, OpenAI, and smart local resolution.
 * @param {Array<{role: 'user'|'assistant', content: string}>} messages
 * @param {Object} context - { userContext, activeCenters }
 * @returns {Promise<string>}
 */
const getChatResponse = async (messages, context = {}) => {
  const lastUserMsg = messages[messages.length - 1]?.content?.toLowerCase() || '';
  const { userContext } = context;

  // Direct fast path for personal queries (complaints, points, pickups, centres)
  const directReply = getDirectDataResponse(lastUserMsg, context);
  if (directReply) {
    return directReply;
  }

  const systemPrompt = buildSystemPrompt(context);

  // 1. Try Free Google Gemini API
  if (process.env.GEMINI_API_KEY) {
    try {
      return await callGeminiAPI(messages, systemPrompt, process.env.GEMINI_API_KEY);
    } catch (err) {
      logger.warn('Gemini chat API error, falling back to local engine:', err.message);
      // Fall immediately to local engine for zero extra latency
      return getLocalAssistantReply(messages, context);
    }
  }

  // 2. Try OpenAI if key exists
  if (process.env.OPENAI_API_KEY) {
    try {
      const client = getOpenAIClient();
      const response = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        max_tokens: 300,
        temperature: 0.6,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages,
        ],
      });

      const reply = response.choices[0]?.message?.content?.trim();
      if (reply) return reply;
    } catch (error) {
      logger.warn('OpenAI chat failed, using local assistant engine:', error.message);
    }
  }

  // 3. Intelligent Zero-Cost Local Assistant Engine
  return getLocalAssistantReply(messages, context);
};

/**
 * Handles database-specific personal queries immediately with 100% precision.
 */
const getDirectDataResponse = (query, context) => {
  const { userContext, activeCenters } = context || {};
  const user = userContext?.user;

  // Querying User's Own Complaints
  if (
    query.includes('my complaint') ||
    query.includes('status of my complaint') ||
    query.includes('my report') ||
    query.includes('check my complaint') ||
    query.includes('pending complaint')
  ) {
    if (!user) {
      return "To check your personal complaints and track real-time resolution updates, please [Log In](/login) to your account first! If you don't have an account, you can [Sign Up](/signup) in seconds.";
    }

    const { complaints = [], activeCount = 0, resolvedCount = 0 } = userContext;

    if (complaints.length === 0) {
      return `You haven't filed any waste complaints yet, **${user.name}**! If you spot overflowing bins, illegal dumping, or blocked drains in your area, you can easily report them at [File Complaint](/file-complaint).`;
    }

    let reply = `Here are your recent complaints, **${user.name}**:\n`;
    complaints.forEach((c, idx) => {
      const date = new Date(c.createdAt).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      });
      const formattedCategory = (c.category || 'waste').replace(/_/g, ' ');
      reply += `\n${idx + 1}. **${c.title}** (${formattedCategory})\n   • Status: \`${c.status.toUpperCase()}\` (Filed on ${date})\n`;
    });

    reply += `\nSummary: **${activeCount} active** and **${resolvedCount} resolved** complaints.\nClick [Track Complaint](/track-complaint) to see full timeline updates with photos and officer notes!`;
    return reply;
  }

  // Querying Eco Points
  if (
    query.includes('my point') ||
    query.includes('eco point') ||
    query.includes('my score') ||
    query.includes('my reward')
  ) {
    if (!user) {
      return "You earn **Eco Points** every time your reported waste complaint is resolved by authorities! ⭐\nPlease [Log In](/login) or [Sign Up](/signup) to start earning points and climbing the community leaderboard.";
    }

    const points = user.ecoPoints || 0;
    return `You currently have **${points} Eco Points**, **${user.name}**! ⭐\n\n• You earn points for every verified waste issue that gets resolved.\n• View your achievements, rank, and badges anytime on [My Profile](/profile)!\n• Want to earn more points? Report a waste issue at [File Complaint](/file-complaint).`;
  }

  // Querying E-Waste Pickups
  if (
    query.includes('my pickup') ||
    query.includes('e-waste status') ||
    query.includes('pickup status') ||
    query.includes('my ewaste')
  ) {
    if (!user) {
      return "To check your scheduled doorstep pickups, please [Log In](/login) first. You can schedule a new collection for old electronics and appliances at [Schedule E-Waste Pickup](/ewaste).";
    }

    const { pickups = [] } = userContext;
    if (pickups.length === 0) {
      return `You don't have any scheduled e-waste pickups right now, **${user.name}**.\n\nHave old laptops, phones, TVs, batteries, or appliances? We offer free doorstep collection! You can book a time slot at [Schedule E-Waste Pickup](/ewaste).`;
    }

    let reply = `Here are your scheduled e-waste pickups, **${user.name}**:\n`;
    pickups.forEach((p, idx) => {
      const date = new Date(p.pickupDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      });
      const wasteType = (p.wasteType || 'electronics').replace(/_/g, ' ');
      reply += `\n${idx + 1}. **${wasteType.toUpperCase()}**\n   • Slot: \`${p.pickupTimeSlot}\` on ${date}\n   • Status: \`${p.status.toUpperCase()}\`\n`;
    });

    reply += `\nNeed to schedule another pickup? Visit [Schedule E-Waste Pickup](/ewaste).`;
    return reply;
  }

  // Querying Drop-Off Centres / Map
  if (
    query.includes('drop off') ||
    query.includes('drop-off') ||
    query.includes('recycling center') ||
    query.includes('recycling centre') ||
    query.includes('centres near me') ||
    query.includes('centers near me') ||
    query.includes('where can i drop')
  ) {
    if (activeCenters && activeCenters.length > 0) {
      let reply = `Here are authorized waste & e-waste drop-off facilities:\n`;
      activeCenters.slice(0, 4).forEach((c, idx) => {
        reply += `\n${idx + 1}. **${c.name}**\n   • Address: ${c.address}${c.city ? ', ' + c.city : ''}\n   • Timings: ${c.operatingHours || '9:00 AM – 6:00 PM'}\n`;
      });
      reply += `\nClick [Open Map](/map) to view all locations on an interactive map with driving directions and accepted waste filters!`;
      return reply;
    }
  }

  return null;
};

/**
 * High-quality zero-cost local knowledge engine with in-app routing.
 */
const getLocalAssistantReply = (messages, context) => {
  const last = messages[messages.length - 1]?.content?.toLowerCase() || '';
  const user = context?.userContext?.user;
  const userName = user?.name ? ` ${user.name}` : '';

  // Out-of-scope / Unrelated query detector
  const isOutOfScope = [
    /\b(capital of|president|prime minister|chief minister|parliament|governor|who is the king|thailand|america|russia|china|delhi capital|japan)\b/i,
    /\b(weather in|temperature today|forecast|rain today)\b/i,
    /\b(cricket score|ipl|world cup|football|messi|ronaldo)\b/i,
    /\b(movie|film|actor|actress|cinema|bollywood|hollywood)\b/i,
    /\b(math|equation|calculate|algebra|geometry)\b/i,
    /\b(write code|python code|javascript code|react code|html code)\b/i,
    /\b(stock price|crypto|bitcoin|share market)\b/i,
    /\b(who are you married to|girlfriend|boyfriend|love life)\b/i,
  ].some((regex) => regex.test(last));

  if (isOutOfScope) {
    return `I am **EcoBot**, an assistant specifically designed for this **Smart Waste Management Platform**. 🌿\n\nI can only assist with waste management, garbage complaints, recycling, and e-waste disposal. I cannot answer external questions about geography, politics, sports, or general trivia.\n\nHere is how I can help you instead:\n- Report garbage or overflow: [File Complaint](/file-complaint)\n- Track your filed complaints: [Track Complaint](/track-complaint)\n- Schedule doorstep e-waste pickup: [Schedule E-Waste Pickup](/ewaste)\n- Find recycling facilities: [Open Map](/map)\n- Check your Eco Points: [My Profile](/profile)\n\nPlease ask any question related to waste disposal or this website!`;
  }

  // Hinglish / Hindi language switch inquiry
  if (
    last.includes('hinglish') ||
    last.includes('hindi') ||
    last.includes('kya aap hindi') ||
    last.includes('hindi me') ||
    last.includes('hinglish me')
  ) {
    return `Haan bilkul! 😊 Hum aaram se Hinglish aur Hindi me baat kar sakte hain.\n\nAapko website ya waste management ke baare me kya help chahiye?\n- Kooda ya garbage report karne ke liye: [File Complaint](/file-complaint)\n- Apni complaint ka status dekhne ke liye: [Track Complaint](/track-complaint)\n- Purana electronic saman (e-waste) uthwane ke liye: [Schedule E-Waste Pickup](/ewaste)\n- Paas ke recycling centres dekhne ke liye: [Open Map](/map)\n\nAap apna koi bhi sawal Hinglish me pooch sakte hain!`;
  }

  // Greetings
  if (last.match(/\b(hi|hello|hey|namaste|good morning|good afternoon|good evening)\b/)) {
    return `Hello${userName}! 👋 I'm **EcoBot**, your 24/7 smart waste assistant.\n\nI can assist you with:\n- Reporting garbage issues: [File Complaint](/file-complaint)\n- Checking complaint status: [Track Complaint](/track-complaint)\n- Booking doorstep e-waste pickups: [Schedule E-Waste Pickup](/ewaste)\n- Finding nearby facilities: [Open Map](/map)\n- Eco Points & rewards: [My Profile](/profile)\n\nWhat can I help you with today?`;
  }

  // How website works
  if (
    last.includes('how it works') ||
    last.includes('about the website') ||
    last.includes('what is this') ||
    last.includes('website') ||
    last.includes('platform')
  ) {
    return `Our **Smart Waste Management System** connects citizens directly with municipal waste authorities:\n\n1. **Report Waste:** Take a photo, mark the location on a map, and submit at [File Complaint](/file-complaint).\n2. **Real-time Tracking:** Watch authorities review, assign, and clear the waste at [Track Complaint](/track-complaint).\n3. **Doorstep E-Waste Collection:** Book a convenient pickup slot for old electronics at [Schedule E-Waste Pickup](/ewaste).\n4. **Recycling Centers Map:** Discover verified collection centers at [Open Map](/map).\n5. **Eco Rewards:** Earn Eco Points on [My Profile](/profile) for helping keep your city clean!`;
  }

  // Filing complaints
  if (
    last.includes('file') ||
    last.includes('report') ||
    last.includes('complaint') ||
    last.includes('garbage') ||
    last.includes('dump') ||
    last.includes('overflow') ||
    last.includes('litter')
  ) {
    return `To report a waste issue:\n1. Click [File Complaint](/file-complaint).\n2. Select a category (Garbage Overflow, Illegal Dumping, Littering, Drainage Blockage, or Hazardous Waste).\n3. Upload a photo of the area.\n4. Use the interactive GPS map to pin the exact location.\n5. Click Submit — our system immediately notifies the nearest sanitation team!`;
  }

  // Tracking
  if (
    last.includes('track') ||
    last.includes('status') ||
    last.includes('progress') ||
    last.includes('timeline')
  ) {
    return `You can track all submitted complaints at [Track Complaint](/track-complaint). Each complaint features a live progress bar:\n\`Submitted → Under Review → Assigned → In Progress → Resolved\`\n\nYou'll also receive updates and timeline notes as municipal workers take action.`;
  }

  // E-waste
  if (
    last.includes('ewaste') ||
    last.includes('e-waste') ||
    last.includes('electronics') ||
    last.includes('laptop') ||
    last.includes('phone') ||
    last.includes('tv') ||
    last.includes('fridge') ||
    last.includes('battery') ||
    last.includes('appliance')
  ) {
    return `Electronic waste contains toxic heavy metals and should never be thrown into regular garbage bins. We provide **free doorstep collection** for:\n- Mobiles, tablets, and laptops\n- TVs, fridges, and washing machines\n- Printers, batteries, cables & accessories\n\nBook your preferred slot at [Schedule E-Waste Pickup](/ewaste) or find drop-off centers on [Open Map](/map).`;
  }

  // Map / Centres
  if (last.includes('centre') || last.includes('center') || last.includes('map') || last.includes('location')) {
    return `Visit our [Open Map](/map) page to locate authorized waste collection and recycling centers in your city. You can view operating hours, contact numbers, and types of waste accepted at each facility.`;
  }

  // Waste segregation
  if (
    last.includes('bin') ||
    last.includes('plastic') ||
    last.includes('segregat') ||
    last.includes('recycle') ||
    last.includes('compost') ||
    last.includes('dry') ||
    last.includes('wet')
  ) {
    return `Here is the standard 3-bin segregation guide:\n- **🟢 Green Bin (Wet Waste):** Kitchen scraps, fruit/vegetable peels, leftover food, tea bags, garden leaves (used for composting).\n- **🔵 Blue Bin (Dry Waste):** Clean paper, cardboard boxes, plastic wrappers/bottles, milk pouches, tins, glass.\n- **🔴 Red Bin (Hazardous):** Discarded medicines, paint cans, chemicals, sanitary waste.\n- **⚡ E-Waste:** Schedule doorstep pickup at [Schedule E-Waste Pickup](/ewaste)!`;
  }

  // Eco Points
  if (last.includes('point') || last.includes('reward') || last.includes('badge')) {
    return `**Eco Points** are your sustainability score! Every time a complaint you filed gets resolved, you earn points. Check your balance and ranking on [My Profile](/profile).`;
  }

  // Awareness
  if (last.includes('awareness') || last.includes('article') || last.includes('learn') || last.includes('guide')) {
    return `Explore expert guides on waste reduction, home composting, and environmental preservation in our [Awareness Hub](/awareness)!`;
  }

  // Login / Signup
  if (last.includes('login') || last.includes('sign in') || last.includes('register') || last.includes('signup')) {
    return `You can sign up in seconds at [Sign Up](/signup) or access your account at [Log In](/login). We also support one-click Google Sign-In!`;
  }

  // Default catch-all
  return `I'm **EcoBot**, your waste management assistant! Here are quick shortcuts you can use right now:\n\n- 📝 Report waste: [File Complaint](/file-complaint)\n- 🔍 Check progress: [Track Complaint](/track-complaint)\n- 📦 Book e-waste pickup: [Schedule E-Waste Pickup](/ewaste)\n- 📍 Find recycling centers: [Open Map](/map)\n- 💡 Waste guides: [Awareness Hub](/awareness)\n\nFeel free to ask any question about waste disposal or this website!`;
};

/**
 * Keyword-based fallback for complaint categories
 */
const getFallbackSuggestion = (title, description) => {
  const text = `${title} ${description}`.toLowerCase();

  let category = 'other';
  if (text.includes('overflow') || text.includes('garbage') || text.includes('bin'))
    category = 'garbage_overflow';
  else if (text.includes('dump') || text.includes('illegal'))
    category = 'illegal_dumping';
  else if (text.includes('litter') || text.includes('street'))
    category = 'littering';
  else if (text.includes('hazard') || text.includes('chemical') || text.includes('toxic'))
    category = 'hazardous_waste';
  else if (text.includes('drain') || text.includes('block') || text.includes('flood'))
    category = 'drainage_blockage';

  const tipsMap = {
    garbage_overflow: [
      'Report to the municipal sanitation department immediately.',
      'Avoid adding more waste until bins are cleared.',
      'Photograph the overflow for documentation.',
    ],
    illegal_dumping: [
      'Do not touch or disturb the dumped materials.',
      'Note the time and exact location for authorities.',
      'Check if hazardous materials are present before approaching.',
    ],
    littering: [
      'Contact local clean-up volunteers or NGOs.',
      'Place temporary warning signs if possible.',
      'Report to the local body for prompt clean-up.',
    ],
    hazardous_waste: [
      'Keep a safe distance and cordon off the area.',
      'Alert local fire or hazmat authorities immediately.',
      'Do not attempt to clean up without proper PPE.',
    ],
    drainage_blockage: [
      'Avoid pouring more water into blocked drains.',
      'Report to the municipal drainage department.',
      'Check for visible blockages that are safe to remove.',
    ],
    other: [
      'Document the issue with photos.',
      'Report to the nearest municipal office.',
      'Follow up after 48 hours if no action is taken.',
    ],
  };

  return { category, tips: tipsMap[category] || tipsMap.other };
};

module.exports = { getComplaintSuggestion, getChatResponse };