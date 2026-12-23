const express = require('express');
const controller = require('../controllers/gameController');

const router = express.Router();

router.get('/:playerId', controller.getPlayerProgress);
router.post('/progress', controller.saveLevelProgress);

module.exports = router;
