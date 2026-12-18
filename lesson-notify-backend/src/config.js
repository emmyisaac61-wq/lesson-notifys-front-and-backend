require('dotenv').config();

module.exports = {
  port: Number(process.env.PORT || 3000),
  dbPath: process.env.DB_PATH || './data/lex.sqlite',
  aiMode: process.env.AI_MODE || 'mock',
  openAiKey: process.env.OPENAI_API_KEY || '',
};
