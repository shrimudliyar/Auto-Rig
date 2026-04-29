const chatbotService = require('../services/chatbot.service');
const { getComponentById } = require('../database');

class ChatbotController {
  async handleMessage(req, res) {
    try {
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

      switch (intent) {
        case 'recommend_pc':
          if (!budget) {
            return res.json({ reply: "I can help with that! What is your budget? For example, say 'under 80k'." });
          }
          const recs = await chatbotService.getRecommendations(budget, purpose, req);
          if (recs && recs.success) {
            // Build a structured response
            const selectedArray = Object.entries(recs.selected || {}).map(([cat, id]) => ({ cat, id }));
            const replyText = `Here is a great **${purpose}** build for under ₹${budget.toLocaleString()}:`;
            return res.json({ 
              reply: replyText,
              data: {
                type: 'build_recommendation',
                components: selectedArray,
                totalPrice: recs.totalPrice,
                budgetExceeded: recs.budgetExceeded
              }
            });
          } else {
            return res.json({ reply: "I couldn't generate a complete build right now. You might need to adjust your budget or try again later, or login if you haven't!" });
          }

        case 'recommend_component':
          // Identify category
          const categories = ['CPU', 'GPU', 'Motherboard', 'RAM', 'Storage', 'PSU', 'Case'];
          let targetCat = null;
          for (const c of categories) {
            if (msgLower.includes(c.toLowerCase()) || (c === 'GPU' && msgLower.includes('graphics'))) {
              targetCat = c; break;
            }
          }
          if (targetCat) {
            const comps = await chatbotService.fetchComponents(targetCat);
            if (!comps || comps.length === 0) return res.json({ reply: `I couldn't find any ${targetCat}s.` });
            
            // Apply budget if found
            let filtered = comps;
            if (budget) filtered = comps.filter(c => Number(c.price) <= budget);
            
            // Sort by descending price to give "best" or by id
            filtered.sort((a,b) => Number(b.price) - Number(a.price));
            const top3 = filtered.slice(0, 3);
            
            return res.json({
              reply: `Here are the top ${targetCat}s${budget ? ` under ₹${budget.toLocaleString()}` : ''}:`,
              data: {
                type: 'component_list',
                components: top3
              }
            });
          } else {
            return res.json({ reply: "Which component are you looking for? (e.g. GPU, CPU, RAM)" });
          }

        case 'show_build':
          if (!req.session || !req.session.userId) {
            return res.json({ reply: "You need to be logged in to see your builds! Please log in." });
          }
          const builds = await chatbotService.getUserBuilds(req.session.userId);
          if (builds.length === 0) return res.json({ reply: "You haven't saved any builds yet." });
          
          return res.json({
            reply: `You have ${builds.length} saved build(s):`,
            data: {
              type: 'user_builds',
              builds: builds.slice(0, 5) // top 5
            }
          });
          
        case 'compatibility_check':
          return res.json({ reply: "Our main builder checks compatibility automatically! Head over to the manual builder to put components together." });

        default:
          return res.json({ 
            reply: "I am your AUTORIG Assistant! 🤖 I can suggest PC builds, recommend parts, or show your saved builds. Try asking: *'Suggest a gaming PC under 60k'* or *'Show me top GPUs'*." 
          });
      }

    } catch (e) {
      console.error('Chatbot error:', e);
      res.status(500).json({ reply: "Oops, my circuits are acting up! Please try again later." });
    }
  }
}

module.exports = new ChatbotController();
