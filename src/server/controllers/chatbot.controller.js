const chatbotService = require('../services/chatbot.service');
const { getComponentById } = require('../database');

class ChatbotController {
  async handleMessage(req, res) {
    try {
      if (!req.session || !req.session.userId) {
        return res.status(401).json({ reply: "You must be logged in to use the AI Assistant. Please log in or sign up first." });
      }

      const { message } = req.body;
      if (!message) return res.status(400).json({ reply: "Please say something!" });

      const msgLower = message.toLowerCase();
      let intent = 'general_help';
      
      // Intent detection (Regex/Keyword matching)
      if (msgLower.includes('suggest') || msgLower.includes('build') || msgLower.match(/(gaming|office|budget|coder|development) pc/)) {
        intent = 'recommend_pc';
      } else if (msgLower.includes('add') || msgLower.includes('best') || msgLower.includes('top')) {
        intent = 'recommend_component';
      } else if (msgLower.includes('my builds') || msgLower.includes('show build')) {
        intent = 'show_build';
      } else if (msgLower.includes('compatible') || msgLower.includes('compatibility')) {
        intent = 'compatibility_check';
      }

      // Budget extraction
      let budget = null;
      const budgetMatch = msgLower.match(/(?:under|around|budget of|for)\s*(?:rs\.?|₹|inr)?\s*(\d+(?:,\d+)*(?:k|lk|lakh|000)?)/i);
      if (budgetMatch) {
        let b = budgetMatch[1].replace(/,/g, '');
        if (b.endsWith('k')) budget = Number(b.replace('k', '')) * 1000;
        else if (b.endsWith('lakh') || b.endsWith('lk')) budget = Number(b.replace(/lakh|lk/g, '').trim()) * 100000;
        else budget = Number(b);
      }
      
      // Purpose extraction
      let purpose = 'balanced';
      if (msgLower.includes('gaming')) purpose = 'gaming';
      if (msgLower.includes('office')) purpose = 'office';
      if (msgLower.includes('develop') || msgLower.includes('code') || msgLower.includes('program')) purpose = 'coders';
      if (msgLower.includes('edit') || msgLower.includes('content') || msgLower.includes('render')) purpose = 'content';

      let replyText = "";
      let responseData = null;

      switch (intent) {
        case 'recommend_pc':
          if (!budget) {
            replyText = "I can help with that! What is your budget? For example, say 'under 80k'.";
          } else {
            const recs = await chatbotService.getRecommendations(budget, purpose, req);
            if (recs && recs.success) {
              const selectedArray = Object.entries(recs.selected || {}).map(([cat, id]) => ({ cat, id }));
              replyText = `Here is a great **${purpose}** build for under ₹${budget.toLocaleString()}:`;
              responseData = {
                type: 'build_recommendation',
                components: selectedArray,
                totalPrice: recs.totalPrice,
                budgetExceeded: recs.budgetExceeded
              };
            } else {
              replyText = "I couldn't generate a complete build right now. You might need to adjust your budget or try again later, or login if you haven't!";
            }
          }
          break;

        case 'recommend_component':
          const categories = ['CPU', 'GPU', 'Motherboard', 'RAM', 'Storage', 'PSU', 'Case'];
          let targetCat = null;
          for (const c of categories) {
            if (msgLower.includes(c.toLowerCase()) || (c === 'GPU' && msgLower.includes('graphics'))) {
              targetCat = c; break;
            }
          }
          if (targetCat) {
            const comps = await chatbotService.fetchComponents(targetCat);
            if (!comps || comps.length === 0) {
              replyText = `I couldn't find any ${targetCat}s.`;
            } else {
              let filtered = comps;
              if (budget) filtered = comps.filter(c => Number(c.price) <= budget);
              filtered.sort((a,b) => Number(b.price) - Number(a.price));
              const top3 = filtered.slice(0, 3);
              replyText = `Here are the top ${targetCat}s${budget ? ` under ₹${budget.toLocaleString()}` : ''}:`;
              responseData = { type: 'component_list', components: top3 };
            }
          } else {
            replyText = "Which component are you looking for? (e.g. GPU, CPU, RAM)";
          }
          break;

        case 'show_build':
          if (!req.session || !req.session.userId) {
            replyText = "You need to be logged in to see your builds! Please log in.";
          } else {
            const builds = await chatbotService.getUserBuilds(req.session.userId);
            if (builds.length === 0) {
              replyText = "You haven't saved any builds yet.";
            } else {
              replyText = `You have ${builds.length} saved build(s):`;
              responseData = { type: 'user_builds', builds: builds.slice(0, 5) };
            }
          }
          break;

        case 'compatibility_check':
          replyText = "Our main builder checks compatibility automatically! Head over to the manual builder to put components together.";
          break;

        default:
          replyText = "I am your AUTORIG Assistant! 🤖 I can suggest PC builds, recommend parts, or show your saved builds. Try asking: *'Suggest a gaming PC under 60k'* or *'Show me top GPUs'*.";
          break;
      }

      // OpenRouter Integration
      const openRouterKey = process.env.OPENROUTER_API_KEY;
      if (openRouterKey) {
        try {
          // Fetch some context from DB to ground the LLM
          const allComps = await chatbotService.fetchComponents();
          const contextComps = allComps.slice(0, 20).map(c => `${c.name} (${c.category_name}) - ₹${c.price}`).join(' | ');

          let systemPrompt = `You are the AUTORIG AI Assistant. You help users build PCs, understand components, and answer compatibility questions. Keep answers short, friendly, and formatted in Markdown. DO NOT output JSON. You have access to our database of PC parts. Here is a sample of our current inventory for context: ${contextComps}. `;
          
          if (intent !== 'general_help') {
            systemPrompt += `You have just executed a backend action for the intent '${intent}'. A structured UI card will be shown to the user below your message. Keep your reply extremely brief, just acknowledging the user's request and introducing the UI card. Do NOT list parts yourself.`;
          }
          
          const aiRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${openRouterKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': 'http://localhost:3001',
              'X-Title': 'AUTORIG PC Builder'
            },
            body: JSON.stringify({
              model: 'google/gemma-4-31b-it:free', // Using a currently active free model
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: message }
              ]
            })
          });
          const aiData = await aiRes.json();
          if (aiData.choices && aiData.choices.length > 0) {
            replyText = aiData.choices[0].message.content;
          } else if (aiData.error) {
            console.error('OpenRouter returned an error:', aiData.error);
            replyText = `*(OpenRouter AI is currently unavailable: ${aiData.error.message})*\n\n` + replyText;
          }
        } catch (e) {
          console.error('OpenRouter fetch failed:', e);
          replyText = `*(Error connecting to AI)*\n\n` + replyText;
        }
      }

      return res.json({ reply: replyText, data: responseData });

    } catch (e) {
      console.error('Chatbot error:', e);
      res.status(500).json({ reply: "Oops, my circuits are acting up! Please try again later." });
    }
  }
}

module.exports = new ChatbotController();
