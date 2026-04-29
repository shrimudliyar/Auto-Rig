const { getAllComponents, createUserBuild, listUserBuilds } = require('../database');
// Native fetch is available in Node 18+
// Alternatively we can just use the DB methods.

class ChatbotService {
  async fetchComponents(category = null) {
    const components = await getAllComponents();
    if (category) {
      return components.filter(c => c.category_name.toLowerCase() === category.toLowerCase());
    }
    return components;
  }

  async getRecommendations(budget, purpose, req) {
    // Call the internal API
    const url = `http://localhost:${process.env.PORT || 3001}/api/build/suggest`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Cookie': req ? (req.headers.cookie || '') : ''
        },
        body: JSON.stringify({ budget, purpose })
      });
      if (response.ok) {
        return await response.json();
      }
      return null;
    } catch (e) {
      console.error('Error fetching recommendations from internal API:', e);
      return null;
    }
  }

  async createBuild(userId, name, selected, budget, totalPrice, purpose) {
    if (!userId) throw new Error("User must be logged in to save builds.");
    return await createUserBuild({ userId, name, selected, budget, totalPrice, purpose });
  }

  async getUserBuilds(userId) {
    if (!userId) return [];
    return await listUserBuilds(userId);
  }
}

module.exports = new ChatbotService();
