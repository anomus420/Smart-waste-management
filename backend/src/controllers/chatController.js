const { getChatResponse } = require('../services/aiService');
const { sendSuccess, sendError } = require('../utils/helpers');
const User = require('../models/User');
const Complaint = require('../models/Complaint');
const EWastePickup = require('../models/EWastePickup');
const WasteCenter = require('../models/WasteCenter');
const logger = require('../utils/logger');

const chat = async (req, res, next) => {
  try {
    const { messages } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return sendError(res, 'messages array is required.', 400);
    }

    // Limit history to last 10 exchanges to control token usage
    const trimmed = messages.slice(-10);

    // Assemble rich context from database (User profile, complaints, pickups, centres)
    let userContext = null;
    if (req.user) {
      try {
        const [complaints, activeCount, resolvedCount, pickups, userDoc] = await Promise.all([
          Complaint.find({ userId: req.user._id })
            .sort({ createdAt: -1 })
            .limit(5)
            .select('title status category createdAt location'),
          Complaint.countDocuments({
            userId: req.user._id,
            status: { $in: ['pending', 'in_progress'] },
          }),
          Complaint.countDocuments({
            userId: req.user._id,
            status: 'resolved',
          }),
          EWastePickup.find({ userId: req.user._id })
            .sort({ createdAt: -1 })
            .limit(3)
            .select('wasteType status pickupDate pickupTimeSlot address'),
          User.findById(req.user._id).select('name email role ecoPoints phone address'),
        ]);

        userContext = {
          user: userDoc || req.user,
          complaints,
          activeCount,
          resolvedCount,
          pickups,
        };
      } catch (dbErr) {
        logger.warn('Failed to fetch user context for chat:', dbErr.message);
      }
    }

    // Fetch verified active centres for centre/map lookups
    let activeCenters = [];
    try {
      activeCenters = await WasteCenter.find({ isActive: true })
        .limit(6)
        .select('name address city operatingHours acceptedWasteTypes phone');
    } catch (centerErr) {
      logger.warn('Failed to fetch waste centers for chat:', centerErr.message);
    }

    const reply = await getChatResponse(trimmed, { userContext, activeCenters });
    return sendSuccess(res, { reply });
  } catch (error) {
    next(error);
  }
};

module.exports = { chat };