const express = require('express');
const storeController = require('../controllers/storeController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
const MANAGER_ROLES = ['OWNER', 'ADMIN', 'STORE_MANAGER'];

router.use(authenticate);
router.get('/dashboard', storeController.dashboard);
router.get('/reports', authorize(...MANAGER_ROLES), storeController.reports);

module.exports = router;
