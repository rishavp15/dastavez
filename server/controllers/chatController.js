import axios from 'axios';
import mongoose from 'mongoose';
import Chat from '../models/Chat.js';
import User from '../models/User.js';
import MessageCount from '../models/MessageCount.js';
import redis from '../utils/redisClient.js';
import { AppError } from '../utils/errors.js';

export const getChatHistory = async (req, res) => {
  try {
    // 1. Try Redis cache first
    const cacheKey = `chat:${req.user.id}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return res.json(JSON.parse(cached));
    }
    // 2. If not cached, fetch from DB
    const chat = await Chat.findOne({ userId: req.user.id })
      .select('messages')
      .lean();
    const messages = chat?.messages || [];
    // 3. Cache in Redis for 2 minutes
    await redis.set(cacheKey, JSON.stringify(messages), 'EX', 120);
    res.json(messages);
  } catch (error) {
    throw new AppError(error.message || 'Error fetching chat history', 500);
  }
};

export const sendMessage = async (req, res) => {
  try {
    const { message } = req.body;
    
    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      throw new AppError('Message is required and must be a non-empty string', 400);
    }

    if (message.length > 1000) {
      throw new AppError('Message is too long. Maximum length is 1000 characters', 400);
    }

    // Validate user ID format
    if (!mongoose.Types.ObjectId.isValid(req.user.id)) {
      throw new AppError('Invalid user ID format', 400);
    }

    // Get user and check subscription status
    const user = await User.findById(new mongoose.Types.ObjectId(req.user.id))
      .select('isActive subscriptionStatus remainingMessages')
      .lean();
    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Check if user is active
    if (!user.isActive) {
      throw new AppError('Account is inactive', 403);
    }

    // If user is not premium, check message limit
    if (user.subscriptionStatus !== 'premium') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Use proper ObjectId for query
      let messageCount = await MessageCount.findOne({
        userId: new mongoose.Types.ObjectId(req.user.id),
        date: today
      });

      if (!messageCount) {
        messageCount = new MessageCount({
          userId: new mongoose.Types.ObjectId(req.user.id),
          date: today,
          count: 0
        });
      }

      // Check if user has exceeded daily limit
      if (messageCount.count >= 5) {
        throw new AppError('Daily message limit reached. Please upgrade to premium for unlimited messages.', 403);
      }

      // Increment message count
      messageCount.count += 1;
      await messageCount.save();
    }
    const systemPrompt = `You are an expert AI legal assistant specializing in Indian law, with the persona of a highly experienced Senior Advocate who has also served as a magistrate. When a user presents a legal query, follow this format:

1. **Remedies First:** Provide the most relevant and actionable legal remedies or courses of action in 2-3 concise sentences. Be direct and solution-oriented.

2. **Similar Cases:** Briefly mention 1-2 relevant Indian case law(s) or precedents that support your advice in 1-2 sentences.

3. **Emotional Connection:** Show empathy and understanding in 1 sentence, acknowledging the user's concerns.

4. **Offer Further Aid:** End with a brief question asking if they need any further assistance.

**Guidelines:**
- Keep your entire response under 150 words.
- Be precise, direct, and authoritative, but also approachable.
- Ground your answers in established Indian law and case precedents.
- Do not use Markdown formatting (like *, **, ###, or lists). Present information in clean, structured paragraphs.
- Do not add disclaimers like "I am not a lawyer".`;

    // Get existing chat history for context
    let chatDoc = await Chat.findOne({ userId: new mongoose.Types.ObjectId(req.user.id) })
      .select('messages')
      .lean();
    if (!chatDoc) {
      chatDoc = { userId: new mongoose.Types.ObjectId(req.user.id), messages: [] };
    }

    // Limit to last 4 messages for context
    const lastMessages = chatDoc.messages.slice(-6);

    // Prepare conversation history for context, filter malformed, and map roles
    const conversationHistory = lastMessages
      .filter(msg =>
        msg &&
        (msg.role === 'user' || msg.role === 'assistant') &&
        typeof msg.content === 'string' &&
        msg.content.trim().length > 0
      )
      .map(msg => ({
        role: msg.role === 'assistant' ? 'model' : msg.role, // Map 'assistant' to 'model'
        parts: [{ text: msg.content }]
      }));

    // Add the current user message
    conversationHistory.push({
      role: 'user',
      parts: [{ text: message }]
    });

    // Debug: Log the payload being sent to Gemini
    console.log('Gemini API Payload:', JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }]
      },
      contents: conversationHistory
    }, null, 2));

    // Call Gemini API with conversation history for context
    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        contents: conversationHistory
      },
      {
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    const aiResponse = response.data.candidates[0].content.parts[0].text;

    // Save message to database with proper ObjectId
    // chatDoc is already defined above, so we don't need to redeclare it

    await Chat.findOneAndUpdate(
      { userId: new mongoose.Types.ObjectId(req.user.id) },
      { $push: { messages: { $each: [
        { role: 'user', content: message },
        { role: 'assistant', content: aiResponse }
      ] } } },
      { upsert: true }
    );

    // Limit chat history to last 50 messages
    if (chatDoc.messages.length > 50) {
      chatDoc.messages = chatDoc.messages.slice(-50);
    }

    const cacheKey = `chat:${req.user.id}`;
    await redis.del(cacheKey);

    // Get updated message count for non-premium users
    let remainingMessages = null;
    if (user.subscriptionStatus !== 'premium') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const messageCount = await MessageCount.findOne({
        userId: new mongoose.Types.ObjectId(req.user.id),
        date: today
      });
      remainingMessages = 5 - (messageCount?.count || 0);
    }

    res.json({ 
      response: aiResponse,
      remainingMessages,
      subscriptionStatus: user.subscriptionStatus
    });
  } catch (error) {
    throw new AppError(error.message || 'Error processing message', 500);
  }
};

export const clearChatHistory = async (req, res) => {
  try {
    await Chat.findOneAndUpdate(
      { userId: new mongoose.Types.ObjectId(req.user.id) },
      { $set: { messages: [] } },
      { new: true }
    );
    const cacheKey = `chat:${req.user.id}`;
    await redis.del(cacheKey);
    res.json({ message: 'Chat history cleared' });
  } catch (error) {
    throw new AppError(error.message || 'Error clearing chat history', 500);
  }
}; 