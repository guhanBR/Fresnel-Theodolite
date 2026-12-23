const express = require('express');
const controller = require('../controllers/gameController');

const router = express.Router();

router.post('/', controller.createOrGetPlayer);
router.get('/:id', controller.getPlayer);

module.exports = router;
