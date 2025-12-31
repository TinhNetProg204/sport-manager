const mongoose = require('mongoose');

const ChatMessageSchema = new mongoose.Schema({
    matchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Match' }, // Chat trong trận nào
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },   // Ai chat
    username: String, // Lưu cứng tên để hiển thị nhanh
    message: String,
    timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('ChatMessage', ChatMessageSchema);