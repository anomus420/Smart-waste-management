const express = require('express');
const router  = express.Router();
const { optionalAuth } = require('../middlewares/auth.middleware');
const { chat }         = require('../controllers/chatController');

// Allow both logged-in users and guests to interact with the support chatbot
router.post('/', optionalAuth, chat);

module.exports = router;