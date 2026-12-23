const express = require('express');
const controller = require('../controllers/gameController');

const router = express.Router();

router.post('/', controller.saveScore);
router.get('/leaderboard', controller.leaderboard);

module.exports = router;
