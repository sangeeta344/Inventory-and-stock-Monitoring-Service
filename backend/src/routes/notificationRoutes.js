const express = require('express');
const { z } = require('zod');
const notificationController = require('../controllers/notificationController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

const idParamSchema = z.object({
  id: z.coerce.number().int().positive()
});

router.use(authenticate);

router.get('/', notificationController.list);
router.patch('/:id/read', validate({ params: idParamSchema }), notificationController.markRead);
router.patch('/read-all', notificationController.markAllRead);

module.exports = router;
